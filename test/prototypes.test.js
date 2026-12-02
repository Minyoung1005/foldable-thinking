import test from 'node:test';
import assert from 'node:assert/strict';
import {paperCatalog,toyTemplates} from '../public/paper-catalog.js';
import {paperModel} from '../public/paper-models.js';
import {fortunePoint,fortunePose,splitTriangle} from '../public/paper-kinematics.js';
import {createSession,applyEvent,updateSession,snapshot,upgradeFortuneRig} from '../lib/studio-state.js';
const area=p=>Math.abs(p.reduce((v,a,i)=>{const b=p[(i+1)%p.length];return v+a[0]*b[1]-b[0]*a[1];},0)/2);
const near=(a,b)=>a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<1e-7);
test('prototype meshes cover their full unfolded sheets, with nonzero writable regions',()=>{
 const expected={eleanor:4.4*3.4,rebecca:3.24*4.3,linda:4.4*3.3,haoran:3.3*4.4,fortune:16};
 for(const t of toyTemplates){const spec=paperCatalog[t],m=paperModel(t,spec.count),s=createSession({template:t});
  assert.equal(m.panels.length,s.fragments.length);assert.ok(Math.abs(area(m.base)+m.panels.reduce((n,p)=>n+area(p.points),0)-expected[t])<1e-8,t);
  for(const p of m.panels){assert.ok(area(p.points)>0);for(const h of p.hinge)assert.ok(p.points.some(q=>near(h,q)));}
 }
});
test('writable centers stay fixed and prototype counts cannot silently change',()=>{
 for(const t of ['rebecca','linda','haoran']){const s=createSession({template:t});for(const id of paperCatalog[t].fixed){assert.throws(()=>applyEvent(s,{type:'angle',fragmentId:id,angle:90}));updateSession(s,{fragments:s.fragments.map(f=>f.id===id?{...f,front:'A center note'}:f)});assert.equal(s.fragments.find(f=>f.id===id).front,'A center note');}}
 assert.throws(()=>createSession({template:'fortune',fragments:[{id:'F1'},{id:'F2'}]}));
 const s=createSession({template:'fortune'});assert.throws(()=>updateSession(s,{fragments:s.fragments.slice(0,4)}));
});
test('fortune poses persist, preserve originals, change foreground and invalidate contact',()=>{
 const s=createSession({template:'fortune',demo:true});applyEvent(s,{type:'form',pose:'pockets',eventId:'pocket'});assert.equal(s.paper.pose,'pockets');assert.ok(s.original);assert.equal(s.original.fragments.length,8);
 assert.equal(applyEvent(s,{type:'form',pose:'pockets',eventId:'pocket'}).duplicate,true);
 applyEvent(s,{type:'contact',fragmentIds:['F1','F3']});applyEvent(s,{type:'form',pose:'open-x'});assert.equal(s.groups.length,0);assert.deepEqual(snapshot(s).visibleIds,['F1','F4','F5','F8']);
 applyEvent(s,{type:'form',pose:'open-y'});assert.deepEqual(snapshot(s).visibleIds,['F2','F3','F6','F7']);
 applyEvent(s,{type:'form',pose:'pockets'});assert.equal(snapshot(s).visibleIds.length,8);
 applyEvent(s,{type:'form',pose:'flat'});assert.equal(s.foldedIds.length,0);assert.ok(Object.values(s.angles).every(a=>a===180));assert.equal(s.original.fragments[0].front,s.fragments[0].front);
 assert.throws(()=>applyEvent(createSession(),{type:'form',pose:'open-x'}));assert.throws(()=>applyEvent(s,{type:'form',pose:'unknown'}));
});
test('fortune surface remains joined at shared vertices in flat, assembly and both openings',()=>{
 const m=paperModel('fortune',8),flatPoints=m.panels.flatMap(p=>splitTriangle(p.points).flat());
 for(const formation of [0,.2,.4,.6,.8,1])for(const opening of [-1,0,1]){
  const seen=new Map();for(const p of flatPoints){const v=fortunePoint(p,formation,opening);assert.ok(v.every(Number.isFinite));if(formation===0)assert.ok(near(v,[...p,0]));const key=p.join(',');if(seen.has(key))assert.ok(near(v,seen.get(key)),key);seen.set(key,v);}
 }
 const x=fortunePoint([2,2],1,1),y=fortunePoint([2,2],1,-1);assert.ok(!near(x,y));
 assert.deepEqual(fortunePose({pose:'flat'},{}),{formation:0,opening:0});
 assert.equal(fortunePose({pose:'custom'},{F1:0}).formation,1);
});
test('study-stage rejection leaves a fortune pose unchanged',()=>{
 const s=createSession({template:'fortune',mode:'study',demo:true}),before=JSON.stringify(s);assert.throws(()=>applyEvent(s,{type:'form',pose:'open-x'}));assert.equal(JSON.stringify(s),before);
});

test('saved fortune calibrations migrate once without rewriting historical readings',()=>{
 const s=createSession({template:'fortune'});delete s.paper.rigVersion;s.paper.pose='open-x';
 const prior={snapshot:{hiddenIds:['F3']},output:{summary:'Earlier reading'}};s.results.push(prior);
 assert.equal(upgradeFortuneRig(s),true);assert.deepEqual(snapshot(s).visibleIds,['F1','F4','F5','F8']);
 assert.equal(s.results[0].stale,true);assert.deepEqual(prior.snapshot.hiddenIds,['F3']);
 const revision=s.revision;assert.equal(upgradeFortuneRig(s),false);assert.equal(s.revision,revision);
});
