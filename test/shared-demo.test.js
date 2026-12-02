import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createSharedDemo} from '../lib/shared-demo.js';
const password='test-demo-password-123',secret='test-secret-for-isolation-at-least-32-chars';
const auth='Basic '+Buffer.from('demo:'+password).toString('base64');
function response(){return {output:{title:'A useful connection',summary:'A small light might cue a memory.',observations:[{text:'Light is noted.',source_ids:['F1']}],suggestions:[{text:'Try a light.',source_ids:['F1']}],question:'Which memory?',uncertainty:'A possibility only.',next_fragment_id:null},meta:{model:'TEST DOUBLE'}};}
async function fixture(options={}){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'fold-shared-'));let calls=0;
 const shared=createSharedDemo({runStructured:async()=>{calls++;return response();}},directory,{password,secret,secureCookies:true,...options});
 const app=express();app.use(shared.auth);app.use(express.json());app.use('/api/studio',shared.studio);app.get('/',(_q,r)=>r.send('demo'));
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});const base='http://127.0.0.1:'+server.address().port;
 async function req(route,body,cookie,method=body===undefined?'GET':'POST',authorized=true,extraHeaders={}){const r=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(authorized?{Authorization:auth}:{}),...(cookie?{Cookie:cookie}:{}),...extraHeaders},...(body===undefined?{}:{body:JSON.stringify(body)})});const t=await r.text();return{status:r.status,data:t.startsWith('{')||t.startsWith('[')?JSON.parse(t):t,cookie:r.headers.get('set-cookie')?.split(';')[0],headers:r.headers};}
 return{req,get calls(){return calls;},close:async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));fs.rmSync(directory,{recursive:true,force:true});}};
}
test('shared demo fails closed without strong credentials',()=>{
 assert.throws(()=>createSharedDemo({},'/tmp/no-demo-write',{}),/requires/);
});
test('authentication gates assets and API; signed browser sessions cannot read each other',async()=>{
 const f=await fixture();try{
  assert.equal((await f.req('/',undefined,undefined,'GET',false)).status,401);
  assert.equal((await f.req('/api/studio/records',undefined,undefined,'GET',false)).status,401);
  const a=await f.req('/'),b=await f.req('/');assert.notEqual(a.cookie,b.cookie);assert.match(a.headers.get('set-cookie'),/HttpOnly.*SameSite=Lax.*Secure/);
  const paper=await f.req('/api/studio/records',{demo:true},a.cookie);
  await f.req('/api/studio/records/'+paper.data.id,{autoAi:false},a.cookie,'PATCH');
  const record='/api/studio/records/'+paper.data.id;
  assert.equal((await f.req(record,undefined,a.cookie)).status,200);
  assert.equal((await f.req('/api/studio/records',undefined,b.cookie)).data.length,0);
  for(const suffix of ['', '/export','/stream'])assert.equal((await f.req(record+suffix,undefined,b.cookie)).status,404);
  assert.equal((await f.req(record,{title:'steal'},b.cookie,'PATCH')).status,404);
  const tampered=a.cookie.slice(0,-1)+(a.cookie.endsWith('0')?'1':'0');
  const forged=await f.req(record,undefined,tampered);assert.equal(forged.status,404);assert.notEqual(forged.cookie,a.cookie);
 }finally{await f.close();}
});
test('AI quota is applied at the provider boundary and record creation is bounded',async()=>{
 const f=await fixture({visitorCalls:1,totalCalls:2,maxRecords:1});try{
  const a=await f.req('/');const s=(await f.req('/api/studio/records',{demo:true},a.cookie)).data;
  await f.req('/api/studio/records/'+s.id,{autoAi:false},a.cookie,'PATCH');
  assert.equal((await f.req('/api/studio/records',{demo:true},a.cookie)).status,429);
  const route='/api/studio/records/'+s.id+'/ai/abstract';
  assert.equal((await f.req(route,{},a.cookie)).status,200);
  assert.equal((await f.req(route,{},a.cookie)).status,429);assert.equal(f.calls,1);
  await f.req('/api/studio/records/'+s.id,{autoAi:true,fragments:s.fragments.map(v=>({...v,front:v.front+' new'}))},a.cookie,'PATCH');
  await new Promise(r=>setTimeout(r,1150));
  const updated=(await f.req('/api/studio/records/'+s.id,undefined,a.cookie)).data;
  assert.equal(updated.ai.status,'error');assert.match(updated.ai.error,/limit/);assert.equal(f.calls,1);
 }finally{await f.close();}
});

test('final preset routes inherit visitor isolation and record limits',async()=>{
 const f=await fixture({maxRecords:1});try{
  const a=await f.req('/'),b=await f.req('/');const paper=(await f.req('/api/studio/records',{finalDemo:{preset:'creativity',notes:'example'}},a.cookie)).data;
  assert.equal((await f.req('/api/studio/records',{finalDemo:{preset:'abstraction',notes:'blank'}},a.cookie)).status,429);
  assert.equal((await f.req('/api/studio/records/'+paper.id+'/final-input',{action:'bookmark-hinge'},b.cookie)).status,404);
  assert.equal((await f.req('/api/studio/records',undefined,b.cookie)).data.length,0);assert.equal(f.calls,0);
 }finally{await f.close();}
});

test('photo drafts are visitor-scoped and transcription consumes the same AI quota',async()=>{
 const f=await fixture({visitorCalls:1});try{
  const a=await f.req('/'),b=await f.req('/');const s=(await f.req('/api/studio/records',{template:'grid-4x3'},a.cookie)).data;
  const route='/api/studio/records/'+s.id,headers={'X-Fold-Token':s.eventToken},jpeg=Buffer.from([255,216,255,217]).toString('base64');
  const photo=(await f.req(route+'/photos',{stage:'S1',mime:'image/jpeg',data:jpeg},a.cookie)).data.photos[0];
  const body={photoId:photo.id,confirmFront:true,registeredImage:jpeg,registration:{corners:[[0,0],[1,0],[1,1],[0,1]],columns:[0,.25,.5,.75,1],rows:[0,1/3,2/3,1]}};
  assert.equal((await f.req(route+'/photo-drafts',body,b.cookie,'POST',true,headers)).status,404);
  const d=(await f.req(route+'/photo-drafts',body,a.cookie,'POST',true,headers)).data.draft;
  const endpoint=route+'/photo-drafts/'+d.id+'/transcribe';
  assert.equal((await f.req(endpoint,{},b.cookie,'POST',true,headers)).status,404);
  // The generic test double intentionally returns an invalid transcription: it
  // still counts as a provider call and cannot bypass the visitor budget.
  assert.equal((await f.req(endpoint,{},a.cookie,'POST',true,headers)).status,502);
  assert.equal((await f.req(endpoint,{},a.cookie,'POST',true,headers)).status,429);assert.equal(f.calls,1);
  assert.equal((await f.req(route,undefined,a.cookie)).data.fragments.every(v=>!v.front),true);
 }finally{await f.close();}
});
