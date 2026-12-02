import test from 'node:test';
import assert from 'node:assert/strict';
import {Playback} from '../public/playback.js';
import {scenarios} from '../public/scenarios.js';
import {createSession,updateSession,applyEvent,allowedAi} from '../lib/studio-state.js';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('pause prevents a following action even when an in-flight request finishes',async()=>{
 let finish,started;const ready=new Promise(r=>started=r),done=[];
 const p=new Playback({steps:[1,2],execute:async(step,c)=>{if(step===1){started();await new Promise(r=>finish=r);}await c.checkpoint();done.push(step);}});
 const run=p.play();await ready;p.pause();finish();await sleep(30);assert.deepEqual(done,[]);assert.equal(p.status,'paused');p.resume();await run;assert.deepEqual(done,[1,2]);assert.equal(p.status,'complete');
});
test('stop cancels paused work and prevents later mutations',async()=>{
 let started;const ready=new Promise(r=>started=r);const done=[];
 const p=new Playback({steps:[1,2],execute:async(step,c)=>{started();await c.wait(100);done.push(step);}});
 const run=p.play();await ready;p.pause();p.stop();await run;assert.deepEqual(done,[]);assert.equal(p.status,'stopped');
});
test('a failed model step retries at its own position and never silently advances',async()=>{
 const calls=[];let fail=true;
 const p=new Playback({steps:['write','ai','unfold'],execute:async(step)=>{calls.push(step);if(step==='ai'&&fail)throw Error('Model unavailable');}});
 await p.play();assert.equal(p.status,'error');assert.equal(p.index,1);assert.deepEqual(calls,['write','ai']);fail=false;await p.play();assert.equal(p.status,'complete');assert.deepEqual(calls,['write','ai','ai','unfold']);
});
test('all scenario action sequences obey original locks, contact and replay requirements',()=>{
 for(const story of scenarios){
  const s=createSession({template:story.template,question:story.question});updateSession(s,{autoAi:false});
  assert.equal(s.foldedIds.length,0);assert.deepEqual(s.angles,{});
  let calls=0;
  for(const step of story.steps)for(const a of step.actions){
   if(a.type==='write'){updateSession(s,{fragments:s.fragments.map(f=>f.id===a.id?{...f,[a.side]:a.text}:f)});if(s.surfaces[a.id]!==a.side)applyEvent(s,{type:'surface',fragmentId:a.id,side:a.side});}
   if(a.type==='angle')applyEvent(s,{type:'angle',fragmentId:a.id,angle:a.angle});
   if(a.type==='form')applyEvent(s,{type:'form',pose:a.pose});
   if(a.type==='mode')updateSession(s,{mode:a.value});
   if(a.type==='contact')applyEvent(s,{type:'contact',fragmentIds:a.ids});
   if(a.type==='ai'){allowedAi(s,a.kind);calls++;}
  }
  assert.ok(calls>=2,story.id+' should show live AI at multiple moments');
 }
});
test('automation toggles preserve the revision of the paper evidence',()=>{
 const s=createSession({demo:true});applyEvent(s,{type:'fold',fragmentId:'F1'});const revision=s.revision;
 updateSession(s,{autoAi:false});updateSession(s,{autoAi:true,revision});assert.equal(s.revision,revision);
 updateSession(s,{reflection:'A new human thought'});assert.equal(s.revision,revision+1);
});
