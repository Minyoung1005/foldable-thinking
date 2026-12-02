import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createStudioRouter} from '../lib/studio-router.js';

async function fixture(provider){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fold-test-'));
 const app=express();app.use(express.json({limit:'4mb'}));app.use('/api/studio',createStudioRouter(provider,dir));
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 const url=`http://127.0.0.1:${server.address().port}/api/studio`;
 async function req(route,body,headers={}){const r=await fetch(url+route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});return{status:r.status,data:await r.json()};}
 async function patch(id,body){const r=await fetch(url+'/records/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return{status:r.status,data:await r.json()};}
 return{req,patch,dir,url,close:async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}};
}
function good(){return{output:{title:'One variable at a time',summary:'Separate the effects of each change before choosing a design.',observations:[{text:'The design has several constraints.',source_ids:['F1']}],suggestions:[{text:'Try one change.',source_ids:['F1']}],question:'Which change helps?',uncertainty:'A single test cannot isolate the cause.',next_fragment_id:null},meta:{model:'TEST DOUBLE',live:false,durationMs:1}};}
test('event authentication, deduplication, immutable export and atomic failed edits',async()=>{
 const f=await fixture({runStructured:async()=>good()});
 try{
  let {data:s}=await f.req('/records',{demo:true});await f.patch(s.id,{autoAi:false});
  const route='/records/'+s.id,headers={'X-Fold-Token':s.eventToken};
  assert.equal((await f.req(route+'/events',{type:'fold',fragmentId:'F1'})).status,403);
  assert.equal((await f.req(route+'/events',{type:'fold',fragmentId:'F99'},headers)).status,400);
  await f.req(route+'/events',{eventId:'same-event',type:'fold',fragmentId:'F1'},headers);
  const duplicate=await f.req(route+'/events',{eventId:'same-event',type:'fold',fragmentId:'F1'},headers);assert.equal(duplicate.data.receipt.duplicate,true);
  assert.equal((await f.patch(s.id,{title:'must not save',question:'changed locked question'})).status,400);
  s=(await f.req(route)).data;assert.notEqual(s.title,'must not save');
  const exported=(await f.req(route+'/export')).data;assert.equal(exported.eventToken,undefined);assert.equal(exported.original.fragments[0].front,s.fragments[0].front);
  const fromDisk=JSON.parse(fs.readFileSync(path.join(f.dir,s.id+'.json'),'utf8'));assert.equal(fromDisk.events.length,1);
 }finally{await f.close();}
});
test('late model output is marked stale and cannot be accepted',async()=>{
 let finish;const f=await fixture({runStructured:()=>new Promise(r=>finish=r)});
 try{
  const {data:s}=await f.req('/records',{demo:true});await f.patch(s.id,{autoAi:false});const route='/records/'+s.id;
  const pending=f.req(route+'/ai/abstract',{});
  while(!finish)await new Promise(r=>setTimeout(r,10));
  assert.equal((await f.req(route+'/ai/abstract',{})).status,409);
  await f.req(route+'/events',{type:'fold',fragmentId:'F1'},{'X-Fold-Token':s.eventToken});finish(good());
  const r=await pending;assert.equal(r.data.stale,true);
  assert.equal((await f.req(route+'/results/'+r.data.id+'/review',{review:'accepted'})).status,409);
 }finally{await f.close();}
});
test('study stage guard is enforced by the backend even for direct calls',async()=>{
 let calls=0;const f=await fixture({runStructured:async()=>{calls++;return good();}});
 try{
  const {data:s}=await f.req('/records',{demo:true,mode:'study'});const route='/records/'+s.id;
  for(const kind of ['abstract','compare','cue','combine','reflect','study','chat'])assert.equal((await f.req(route+'/ai/'+kind,{})).status,409);
  assert.equal(calls,0);assert.equal((await f.patch(s.id,{mode:'fold'})).status,400);
 }finally{await f.close();}
});
test('photo validation rejects forged mime bytes',async()=>{
 const f=await fixture({runStructured:async()=>good()});try{
  const {data:s}=await f.req('/records',{demo:true});const r=await f.req('/records/'+s.id+'/photos',{name:'bad.jpg',stage:'S1',mime:'image/jpeg',data:Buffer.from('not a jpeg').toString('base64')});assert.equal(r.status,400);
 }finally{await f.close();}
});

test('sensor API authenticates, persists raw evidence, rejects an invalid batch atomically and scopes readings',async()=>{
 const f=await fixture({runStructured:async()=>good()});try{
  const {data:s}=await f.req('/records',{template:'grid-4x3',demo:true});await f.patch(s.id,{autoAi:false});const route='/records/'+s.id,headers={'X-Fold-Token':s.eventToken};
  const config={source:'synthetic',wires:[{id:'A',panelId:'F2',side:'front'},{id:'B',panelId:'F3',side:'back'}],pairs:[{wireIds:['A','B'],closedWhen:'higher',closeThreshold:600,openThreshold:300}],minSamples:3,debounceMs:100};
  assert.equal((await f.req(route+'/sensor/config',config)).status,403);assert.equal((await f.req(route+'/sensor/config',config,headers)).status,200);
  const samples=[0,50,100].map((atMs,i)=>({sampleId:'sample-'+i,wireIds:['A','B'],value:750,atMs}));
  assert.equal((await f.req(route+'/sensor/samples',{samples:[samples[0],{...samples[1],wireIds:['A','X']}]},headers)).status,400);
  assert.equal((await f.req(route)).data.sensor.sampleCount,0);
  const accepted=await f.req(route+'/sensor/samples',{samples},headers);assert.equal(accepted.status,200);assert.equal(accepted.data.receipt.transitions.length,1);assert.equal(accepted.data.record.sensor.samples,undefined);assert.deepEqual(accepted.data.record.activeSensorContacts[0].panels.map(p=>p.panelId),['F2','F3']);assert.equal(accepted.data.record.original.fragments.length,12);
  assert.equal((await f.req(route+'/sensor/samples',{samples},headers)).data.receipt.duplicates,3);
  const exported=(await f.req(route+'/export')).data;assert.equal(exported.sensor.samples.length,3);assert.equal(exported.sensor.config.source,'synthetic');assert.equal(exported.eventToken,undefined);
  assert.equal((await f.req(route+'/sensor/config',config,headers)).status,400);
 }finally{await f.close();}
});

test('guide endpoint is authenticated and atomic; records persist setup, recovery and original history',async()=>{
 const f=await fixture({runStructured:async request=>{const r=good();r.output.next_fragment_id=request.snapshot.replay.expected;return r;}});try{
  const {data:s}=await f.req('/records',{template:'grid-4x3',demo:true});await f.patch(s.id,{autoAi:false});
  const route='/records/'+s.id,headers={'X-Fold-Token':s.eventToken};
  await f.req(route+'/events',{type:'fold',fragmentId:'F2'},headers);
  const original=(await f.req(route)).data.guidanceRecording;
  assert.equal((await f.req(route+'/guidance',{direction:'refold'})).status,403);
  assert.equal((await f.req(route+'/guidance',{direction:'wrong'},headers)).status,400);
  assert.equal((await f.req(route)).data.mode,'fold');
  const started=await f.req(route+'/guidance',{direction:'refold'},headers);
  assert.equal(started.data.guideView.phase,'setup');assert.deepEqual(started.data.foldedIds,['F2']);
  await f.req(route+'/events',{type:'unfold',fragmentId:'F2'},headers);
  await f.req(route+'/events',{type:'fold',fragmentId:'F3'},headers);
  assert.equal((await f.req(route)).data.guideView.nextAction.label,'Unfold F3');
  const ai=await f.req(route+'/ai/cue',{});assert.equal(ai.status,200);assert.equal(ai.data.output.next_fragment_id,'F3');
  await f.req(route+'/events',{type:'unfold',fragmentId:'F3'},headers);
  await f.req(route+'/events',{type:'fold',fragmentId:'F2'},headers);
  const exported=(await f.req(route+'/export')).data;
  assert.deepEqual(exported.guidanceRecording,original);assert.equal(exported.guidance.index,1);
  assert.equal(exported.guidance.attempts.filter(a=>a.accepted).length,1);
  assert.equal((await f.req(route+'/results/'+ai.data.id+'/review',{review:'accepted'})).status,409);
 }finally{await f.close();}
});

test('final-mode API creates separate papers, authenticates input and rejects mismatched presets atomically',async()=>{
 let calls=0;const f=await fixture({runStructured:async()=>{calls++;return good();}});try{
  assert.equal((await f.req('/records',{finalDemo:{preset:'bad',notes:'example'}})).status,400);
  const a=(await f.req('/records',{finalDemo:{preset:'abstraction',notes:'example'}})).data;
  const b=(await f.req('/records',{finalDemo:{preset:'creativity',notes:'example'}})).data;
  assert.notEqual(a.id,b.id);const route='/records/'+a.id,headers={'X-Fold-Token':a.eventToken};
  assert.equal((await f.req(route+'/final-input',{action:'focus'})).status,403);
  assert.equal((await f.req(route+'/final-input',{action:'bookmark-hinge'},headers)).status,400);
  assert.equal((await f.req(route)).data.events.length,0);
  const result=await f.req(route+'/final-input',{action:'focus'},headers);assert.equal(result.status,200);assert.deepEqual(result.data.foldedIds,['F2','F4','F8']);assert.equal(calls,0);
  assert.deepEqual((await f.req('/records/'+b.id)).data.foldedIds,[]);
  const exported=(await f.req(route+'/export')).data;assert.equal(exported.finalDemo.history[0].source,'synthetic-final-preset');assert.equal(exported.eventToken,undefined);
 }finally{await f.close();}
});

test('photo API keeps proposals separate, enforces token/review and rejects a stale commit atomically',async()=>{
 let calls=0;const cells=Array.from({length:12},(_,i)=>({id:'F'+(i+1),text:i===0?'Read me':'',status:i===0?'readable':'blank',reason:''}));
 const f=await fixture({runStructured:async request=>{calls++;assert.equal(request.images.length,1);return {output:{cells},meta:{model:'TEST DOUBLE',live:false}};}});try{
  const {data:s}=await f.req('/records',{template:'grid-4x3'});await f.patch(s.id,{autoAi:false});const route='/records/'+s.id,headers={'X-Fold-Token':s.eventToken};
  const jpeg=Buffer.from([255,216,255,217]).toString('base64');
  let paper=(await f.req(route+'/photos',{stage:'S1',name:'original.jpg',mime:'image/jpeg',data:jpeg})).data;
  const body={photoId:paper.photos[0].id,confirmFront:true,registration:{corners:[[0,0],[1,0],[1,1],[0,1]],columns:[0,.25,.5,.75,1],rows:[0,1/3,2/3,1]},registeredImage:jpeg};
  assert.equal((await f.req(route+'/photo-drafts',body)).status,403);const created=await f.req(route+'/photo-drafts',body,headers);assert.equal(created.status,200);const d=created.data.draft,dr=route+'/photo-drafts/'+d.id;
  const proposal=await f.req(dr+'/transcribe',{},headers);assert.equal(proposal.status,200);assert.equal(calls,1);assert.equal(proposal.data.fragments[0].front,'');assert.equal(proposal.data.photoDrafts[0].attempts[0].cells[0].text,'Read me');
  const reviewed=cells.map(c=>({...c,reviewed:true}));reviewed[0].text='Human correction';
  assert.equal((await f.req(dr+'/commit',{revision:d.baseRevision,cells:reviewed.slice(0,11)},headers)).status,400);assert.equal((await f.req(route)).data.fragments[0].front,'');
  await f.patch(s.id,{fragments:s.fragments.map(f=>({...f,front:f.id==='F2'?'Newer typed note':''}))});
  assert.equal((await f.req(dr+'/commit',{revision:d.baseRevision,cells:reviewed},headers)).status,409);assert.equal((await f.req(route)).data.fragments[1].front,'Newer typed note');
  const newer=(await f.req(route+'/photo-drafts',body,headers)).data.draft;
  const committed=await f.req(route+'/photo-drafts/'+newer.id+'/commit',{revision:newer.baseRevision,cells:reviewed},headers);assert.equal(committed.status,200);assert.equal(committed.data.fragments[0].front,'Human correction');assert.equal(committed.data.fragments.every(f=>f.back===''),true);
  const exported=(await f.req(route+'/export')).data;assert.equal(exported.photos[0].data,jpeg);assert.equal(exported.photoDrafts[0].attempts[0].cells[0].text,'Read me');assert.equal(exported.photoDrafts[1].commit.before[1].front,'Newer typed note');
 }finally{await f.close();}
});

test('late transcription preserves newer front notes and is stored only as a stale proposal',async()=>{
 let finish;const f=await fixture({runStructured:()=>new Promise(r=>finish=r)});try{
  const {data:s}=await f.req('/records',{template:'grid-4x3'});await f.patch(s.id,{autoAi:false});const route='/records/'+s.id,headers={'X-Fold-Token':s.eventToken},jpeg=Buffer.from([255,216,255,217]).toString('base64');
  const photo=(await f.req(route+'/photos',{stage:'S1',mime:'image/jpeg',data:jpeg})).data.photos[0];
  const d=(await f.req(route+'/photo-drafts',{photoId:photo.id,confirmFront:true,registeredImage:jpeg,registration:{corners:[[0,0],[1,0],[1,1],[0,1]],columns:[0,.25,.5,.75,1],rows:[0,1/3,2/3,1]}},headers)).data.draft;
  const pending=f.req(route+'/photo-drafts/'+d.id+'/transcribe',{},headers);while(!finish)await new Promise(r=>setTimeout(r,10));
  await f.patch(s.id,{fragments:s.fragments.map(f=>({...f,front:f.id==='F1'?'Newer human thought':''}))});
  finish({output:{cells:s.fragments.map(f=>({id:f.id,text:'',status:'blank',reason:''}))},meta:{model:'TEST DOUBLE'}});
  const result=await pending;assert.equal(result.data.fragments[0].front,'Newer human thought');assert.equal(result.data.photoDrafts[0].attempts[0].stale,true);
 }finally{await f.close();}
});
