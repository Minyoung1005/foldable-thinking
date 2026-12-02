import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession,applyEvent,updateSession,replayState,allowedAi,autoKind,snapshot} from '../lib/studio-state.js';
import {buildStudioRequest,validateStudio} from '../lib/studio-ai.js';
const make=()=>createSession({demo:true});
test('simulated fold records original notes, order and stable provenance',()=>{
 const s=make();applyEvent(s,{type:'fold',fragmentId:'F2',eventId:'a',source:'arduino'});
 assert.deepEqual(s.foldedIds,['F2']);assert.deepEqual(s.recordedSequence,['F2']);assert.equal(s.original.fragments[1].front,s.fragments[1].front);assert.equal(s.events[0].source,'arduino');
 assert.equal(applyEvent(s,{type:'fold',fragmentId:'F2',eventId:'a'}).duplicate,true);assert.equal(s.events.length,1);
});
test('sensor noise does not repeatedly trigger AI and hysteresis holds a folded state',()=>{
 const s=make();assert.equal(applyEvent(s,{type:'angle',fragmentId:'F1',angle:90}).trigger,false);
 assert.equal(s.revision,0);assert.equal(applyEvent(s,{type:'angle',fragmentId:'F1',angle:30}).trigger,true);
 for(const angle of [34,36,40,80,140])assert.equal(applyEvent(s,{type:'angle',fragmentId:'F1',angle}).trigger,false);
 assert.deepEqual(s.foldedIds,['F1']);assert.equal(applyEvent(s,{type:'angle',fragmentId:'F1',angle:150}).trigger,true);assert.deepEqual(s.foldedIds,[]);
});
test('unknown panels and nonfinite angles are rejected without events',()=>{
 const s=make();for(const angle of [-1,181,NaN,Infinity,'20'])assert.throws(()=>applyEvent(s,{type:'angle',fragmentId:'F1',angle}));
 assert.throws(()=>applyEvent(s,{type:'fold',fragmentId:'F99'}));assert.equal(s.events.length,0);
});
test('record locks original front but permits present back thoughts',()=>{
 const s=make();applyEvent(s,{type:'fold',fragmentId:'F1'});
 assert.throws(()=>updateSession(s,{fragments:s.fragments.map(f=>({...f,front:'changed'}))}));
 updateSession(s,{fragments:s.fragments.map(f=>({...f,back:'Now I think differently.'}))});
 assert.notEqual(s.original.fragments[0].back,s.fragments[0].back);
});
test('replay checks sequence deterministically including a wrong fold and recovery',()=>{
 const s=make();for(const id of ['F2','F3'])applyEvent(s,{type:'fold',fragmentId:id});
 updateSession(s,{mode:'replay'});assert.equal(replayState(s).expected,'F2');
 applyEvent(s,{type:'fold',fragmentId:'F1'});assert.equal(replayState(s).mismatch,true);
 applyEvent(s,{type:'unfold',fragmentId:'F1'});applyEvent(s,{type:'fold',fragmentId:'F2'});assert.equal(replayState(s).expected,'F3');
 applyEvent(s,{type:'fold',fragmentId:'F3'});assert.equal(replayState(s).complete,true);assert.deepEqual(s.recordedSequence,['F2','F3']);
});
test('new combinations require actual confirmed groups; movement invalidates them',()=>{
 const s=make();updateSession(s,{mode:'combine'});assert.throws(()=>allowedAi(s,'combine'));
 applyEvent(s,{type:'contact',fragmentIds:['F3','F4']});assert.equal(autoKind(s),'combine');allowedAi(s,'combine');
 applyEvent(s,{type:'fold',fragmentId:'F2'});assert.equal(s.groups.length,0);assert.equal(autoKind(s),null);
});
test('partial reading has provenance and cannot replace original text',()=>{
 const s=make();applyEvent(s,{type:'reading',text:'A newly visible sentence',fragmentIds:['F1','F3']});
 assert.equal(s.reading,'A newly visible sentence');assert.notEqual(s.fragments[0].front,s.reading);
 assert.throws(()=>applyEvent(s,{type:'reading',text:'text',fragmentIds:[]}));
});
test('study cannot call AI in paper stages, escape the protocol, or silently skip waiting',()=>{
 const s=createSession({mode:'study',question:'What next?',fragments:[{id:'F1',front:'One thought',back:''},{id:'F2',front:'Another',back:''}]});
 assert.throws(()=>allowedAi(s,'abstract'));assert.throws(()=>updateSession(s,{mode:'fold'}));
 assert.throws(()=>updateSession(s,{stage:'S6'}));updateSession(s,{stage:'S2'});
 applyEvent(s,{type:'fold',fragmentId:'F1'});assert.throws(()=>applyEvent(s,{type:'unfold',fragmentId:'F1'}));
 updateSession(s,{stage:'WAIT'});assert.throws(()=>updateSession(s,{stage:'S4'}));
 updateSession(s,{stage:'S4',skipWait:true});assert.equal(s.study.deviations.length,1);
 assert.throws(()=>applyEvent(s,{type:'fold',fragmentId:'F2'}));
 updateSession(s,{stage:'S5'});updateSession(s,{stage:'S6'});allowedAi(s,'study');assert.throws(()=>allowedAi(s,'chat'));
 updateSession(s,{stage:'S7'});allowedAi(s,'chat');assert.throws(()=>allowedAi(s,'study'));
});
test('optimistic concurrency rejects a stale edit',()=>{
 const s=make();const revision=s.revision;applyEvent(s,{type:'fold',fragmentId:'F1'});assert.throws(()=>updateSession(s,{revision,title:'stale'}));
});
test('AI snapshots isolate their original fragment content from later edits',()=>{
 const s=make();const snap=snapshot(s);s.fragments[0].front='later';assert.notEqual(snap.fragments[0].front,'later');
});
test('AI outputs must cite real panels and a replay cue must use the deterministic next panel',()=>{
 const s=make();applyEvent(s,{type:'fold',fragmentId:'F2'});updateSession(s,{mode:'replay'});const req=buildStudioRequest(s,'cue');
 const out={title:'Remember the base',summary:'Consider the change you tried.',observations:[{text:'You changed the base.',source_ids:['F2']}],suggestions:[{text:'Think about the trade-off.',source_ids:['F2']}],question:'What did that change?',uncertainty:'The effect is not isolated.',next_fragment_id:'F2'};
 assert.deepEqual(validateStudio(out,req.snapshot,'cue'),[]);out.next_fragment_id='F1';assert.ok(validateStudio(out,req.snapshot,'cue').length);out.observations[0].source_ids=['F99'];assert.ok(validateStudio(out,req.snapshot,'cue').length>1);
});
test('24 panels and both sides are supported without four-fragment restriction',()=>{
 const s=createSession({fragments:Array.from({length:24},(_,i)=>({id:'F'+(i+1),front:'A',back:'B'}))});applyEvent(s,{type:'fold',fragmentId:'F24'});assert.deepEqual(s.foldedIds,['F24']);
});

test('button angles and replay reset stay consistent, original sequence freezes on mode exit',()=>{
 const s=make();applyEvent(s,{type:'fold',fragmentId:'F1'});assert.equal(s.angles.F1,0);
 updateSession(s,{mode:'replay'});assert.equal(s.angles.F1,180);assert.equal(s.sequenceLocked,true);
 updateSession(s,{mode:'fold'});applyEvent(s,{type:'fold',fragmentId:'F2'});assert.deepEqual(s.recordedSequence,['F1']);
 applyEvent(s,{type:'unfold',fragmentId:'F2'});assert.equal(s.angles.F2,180);
});

test('paper templates validate their panel count and old flexible records still work',()=>{
 assert.equal(createSession({template:'tabs'}).paper.template,'tabs');
 assert.throws(()=>createSession({template:'invented'}));
 assert.throws(()=>createSession({template:'diagonal',fragments:[{id:'F1'},{id:'F2'}]}));
});

test('small crease movements invalidate confirmed contact without spamming AI',()=>{
 const s=make();applyEvent(s,{type:'contact',fragmentIds:['F1','F2']});const rev=s.revision;
 const result=applyEvent(s,{type:'angle',fragmentId:'F1',angle:100,direction:-1});
 assert.equal(s.groups.length,0);assert.equal(s.directions.F1,-1);assert.equal(result.trigger,false);assert.equal(s.revision,rev+1);
 assert.throws(()=>applyEvent(s,{type:'angle',fragmentId:'F1',angle:100,direction:0}));
});
