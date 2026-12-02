import test from 'node:test';
import assert from 'node:assert/strict';
import {createFinalSession,applyFinalInput} from '../lib/final-demo.js';
import {applyEvent,autoKind,snapshot,updateSession} from '../lib/studio-state.js';
import {guidanceState} from '../lib/guided-replay.js';
import {configureSensor,sensorContacts} from '../lib/sensor-input.js';
import {finalPresets,finalWiring} from '../public/final-presets.js';
import {buildStudioRequest} from '../lib/studio-ai.js';
const make=(preset,notes='example')=>createFinalSession({finalDemo:{preset,notes}});
test('each final mode creates an independent unfolded provisional 4x3 with optional authored notes',()=>{
 const ids=new Set();for(const preset of finalPresets){
  for(const notes of ['blank','example']){const s=make(preset.id,notes);ids.add(s.id);assert.equal(s.paper.template,'grid-4x3');assert.equal(s.fragments.length,12);assert.deepEqual(s.angles,{});assert.deepEqual(s.foldedIds,[]);assert.equal(s.original,null);assert.equal(s.autoAi,false);assert.equal(s.fragments.every(f=>f.back===''),true);assert.equal(s.fragments.some(f=>f.front!==''),notes==='example');assert.match(s.finalDemo.geometry,/provisional/);assert.match(s.finalDemo.inputPresets,/synthetic/);}
 }assert.equal(ids.size,6);
 assert.throws(()=>make('constructor'),/three final modes/);assert.throws(()=>make('abstraction','invent'),/blank or example/);
 assert.throws(()=>createFinalSession({mode:'study',finalDemo:{preset:'abstraction',notes:'example'}}),/separate demo/);
});
test('abstraction preserves original notes and changes only its authored input; blank writing is protected',()=>{
 const s=make('abstraction');const original=structuredClone(s.fragments);applyFinalInput(s,{action:'focus'});assert.deepEqual(s.foldedIds,['F2','F4','F8']);assert.deepEqual(s.original.fragments,original);
 applyFinalInput(s,{action:'reveal'});assert.deepEqual(s.foldedIds,['F2','F8']);applyFinalInput(s,{action:'flat'});assert.deepEqual(s.foldedIds,[]);assert.deepEqual(s.fragments,original);
 assert.equal(s.events.every(e=>e.source==='synthetic-final-preset'),true);assert.throws(()=>applyFinalInput(s,{action:'light-chair'}),/belonging/);
 const blank=make('abstraction','blank');assert.throws(()=>applyFinalInput(blank,{action:'focus'}),/Write or draw/);assert.equal(blank.original,null);
});
test('re-experience records a synthetic path once, then waits for manual actions without an automatic AI call while recording',()=>{
 const s=make('reexperience');s.autoAi=true;assert.equal(autoKind(s),null);applyFinalInput(s,{action:'record-path'});assert.deepEqual(s.recordedSequence,['F2','F3','F7']);
 assert.throws(()=>applyFinalInput(s,{action:'record-path'}),/existing path is preserved/);
 const recorded=structuredClone(s.guidanceRecording);applyFinalInput(s,{action:'unfold'});assert.equal(guidanceState(s).nextAction.label,'Unfold F7');assert.equal(autoKind(s),'cue');assert.deepEqual(s.foldedIds,['F2','F3','F7']);
 for(const id of ['F7','F3','F2'])applyEvent(s,{type:'unfold',fragmentId:id});assert.equal(guidanceState(s).complete,true);assert.deepEqual(s.guidanceRecording,recorded);
});
test('creativity uses sourced sensor contacts on specified sides and never sets pose or visibility',()=>{
 const s=make('creativity');applyFinalInput(s,{action:'bookmark-hinge'});assert.deepEqual(sensorContacts(s).map(c=>c.panels.map(p=>p.panelId)),[['F2','F7']]);assert.equal(s.sensor.samples.length,6);
 applyFinalInput(s,{action:'light-chair'});assert.deepEqual(sensorContacts(s).map(c=>c.panels.map(p=>p.panelId)),[['F4','F10']]);assert.equal(s.sensor.config.source,'synthetic');assert.deepEqual(s.angles,{});assert.deepEqual(s.foldedIds,[]);
 const request=buildStudioRequest(s,'combine');assert.equal(request.snapshot.finalDemo.preset,'creativity');assert.match(request.system,/authored demonstrations/);
 applyFinalInput(s,{action:'release'});assert.deepEqual(sensorContacts(s),[]);assert.equal(s.sensor.samples.length,18);
});
test('synthetic contact presets cannot silently write into a custom or live calibration',()=>{
 for(const altered of [{source:'live'},{minSamples:5},{debounceMs:300},{wires:finalWiring.wires.map((w,i)=>({...w,side:i===0?'back':w.side}))}]){
  const s=make('creativity');configureSensor(s,{...structuredClone(finalWiring),...altered});assert.throws(()=>applyFinalInput(s,{action:'bookmark-hinge'}),/original synthetic mapping/);assert.equal(s.sensor.samples.length,0);
 }
});
test('manual original paths and empty back sides remain intact when selecting final guidance',()=>{
 const s=make('reexperience');applyEvent(s,{type:'fold',fragmentId:'F5'});assert.throws(()=>applyFinalInput(s,{action:'record-path'}),/preserved/);applyFinalInput(s,{action:'refold'});assert.equal(s.guidance.steps[0].panelId,'F5');assert.equal(snapshot(s).finalDemo.notes,'authored example notes');
 updateSession(s,{fragments:s.fragments.map(f=>({...f,back:f.id==='F5'?'My later thought':''}))});assert.equal(s.original.fragments[4].back,'');
});
