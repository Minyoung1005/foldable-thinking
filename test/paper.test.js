import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession,updateInk,applyEvent,snapshot,updateSession} from '../lib/studio-state.js';
import {buildStudioRequest} from '../lib/studio-ai.js';
import {paperModel} from '../public/paper-models.js';
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7x8AAAAASUVORK5CYII=';
const drawing={fragmentId:'F1',side:'front',strokes:[{color:'#29352f',width:2,points:[[.2,.3],[.4,.6]]}],image};
test('ink survives original locking; later back drawings keep separate provenance',()=>{
 const s=createSession();updateInk(s,drawing);applyEvent(s,{type:'fold',fragmentId:'F1'});
 assert.deepEqual(s.original.ink.F1.front.strokes,drawing.strokes);
 assert.throws(()=>updateInk(s,drawing));updateInk(s,{...drawing,side:'back'});
 assert.equal(s.original.ink.F1.back,undefined);assert.equal(s.ink.F1.back.image,image);
 const snap=snapshot(s);assert.equal(snap.ink.F1.front.strokes,1);assert.equal(JSON.stringify(snap).includes('base64'),false);
});
test('drawing-only paper supplies actual images to AI without leaking the other side',()=>{
 const s=createSession();updateInk(s,drawing);updateInk(s,{...drawing,side:'back'});
 const req=buildStudioRequest(s,'abstract');assert.equal(req.images.length,1);assert.ok(req.images[0].label.includes('F1 front'));
 assert.equal(req.images[0].data,image.split(',')[1]);
 const comparison=buildStudioRequest(s,'compare');assert.equal(comparison.images.length,2);
});
test('ink rejects invalid coordinates, unknown panels, forged images and study violations',()=>{
 for(const bad of [{fragmentId:'F99'},{side:'x'},{image:'data:image/png;base64,QUFB'},{strokes:[{color:'#29352f',width:2,points:[[2,.3]]}]}])assert.throws(()=>updateInk(createSession(),{...drawing,...bad}));
 const s=createSession({mode:'study',demo:true});assert.throws(()=>updateInk(s,{...drawing,side:'back'}));updateInk(s,drawing);updateSession(s,{stage:'S2'});assert.throws(()=>updateInk(s,drawing));
});
test('each prototype panel has a hinge shared with its parent polygon',()=>{
 for(const template of ['diagonal','tabs','accordion']){
  const model=paperModel(template,4);assert.equal(model.panels.length,4);
  for(const p of model.panels){const parent=p.parent?model.panels.find(x=>x.id===p.parent).points:model.base;
   for(const point of p.hinge){assert.ok(p.points.some(q=>Math.abs(q[0]-point[0])<1e-10&&Math.abs(q[1]-point[1])<1e-10));assert.ok(parent.some(q=>Math.abs(q[0]-point[0])<1e-10&&Math.abs(q[1]-point[1])<1e-10));}
  }
 }
});
