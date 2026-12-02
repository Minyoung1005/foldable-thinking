import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession,applyEvent,updateSession,snapshot,replayState} from '../lib/studio-state.js';
import {startGuidance,guidanceState} from '../lib/guided-replay.js';
import {configureSensor,ingestSensorBatch} from '../lib/sensor-input.js';
import {buildStudioRequest,validateStudio} from '../lib/studio-ai.js';
const fresh=()=>{const s=createSession({template:'grid-4x3',demo:true});s.autoAi=false;return s;};
const fold=(s,id,closed=true)=>applyEvent(s,{type:closed?'fold':'unfold',fragmentId:id,source:'test gesture'});
function sample(s,value,start){return ingestSensorBatch(s,{samples:[0,50,100].map(t=>({sampleId:`s${start+t}`,wireIds:['A','B'],value,atMs:start+t}))});}
function wire(s,source='synthetic'){configureSensor(s,{source,wires:[{id:'A',panelId:'F2',side:'front'},{id:'B',panelId:'F3',side:'back'}],pairs:[{wireIds:['A','B'],closedWhen:'higher',closeThreshold:600,openThreshold:300}],minSamples:3,debounceMs:100});}
test('refold waits for manual preparation; a wrong action requires recovery without advancing',()=>{
 const s=fresh();fold(s,'F2');fold(s,'F3');const original=structuredClone(s.guidanceRecording);
 startGuidance(s,{direction:'refold'});assert.deepEqual(s.foldedIds,['F2','F3']);assert.equal(guidanceState(s).phase,'setup');
 fold(s,'F2',false);fold(s,'F3',false);assert.equal(guidanceState(s).phase,'active');assert.equal(s.guidance.index,0);
 fold(s,'F4');assert.equal(guidanceState(s).phase,'recovery');assert.equal(guidanceState(s).nextAction.label,'Unfold F4');
 fold(s,'F2');assert.equal(s.guidance.index,0); // Correct-next step while deviated cannot skip recovery.
 fold(s,'F4',false);fold(s,'F2',false);assert.equal(guidanceState(s).phase,'active');
 fold(s,'F2');fold(s,'F2');assert.equal(s.guidance.index,1);fold(s,'F3');assert.equal(guidanceState(s).complete,true);
 assert.deepEqual(s.guidanceRecording,original);assert.deepEqual(s.recordedSequence,['F2','F3']);
});
test('inverse path preserves intervening unfolds and repeated folds, and archives attempts',()=>{
 const s=fresh();fold(s,'F2');fold(s,'F2',false);fold(s,'F3');fold(s,'F2');
 startGuidance(s,{direction:'unfold'});assert.equal(guidanceState(s).phase,'active');
 assert.deepEqual(s.guidance.steps.map(a=>[a.panelId,a.closed]),[['F2',false],['F3',false],['F2',true],['F2',false]]);
 for(const [id,closed] of [['F2',false],['F3',false],['F2',true],['F2',false]])fold(s,id,closed);
 assert.equal(guidanceState(s).complete,true);assert.deepEqual(s.foldedIds,[]);
 startGuidance(s,{direction:'refold'});assert.equal(s.guidanceHistory[0].index,4);assert.equal(s.guidance.index,0);
});
test('sensor guide records known contact changes and never synthesizes hinge geometry',()=>{
 const s=fresh();wire(s);sample(s,100,0);assert.equal(s.guidanceRecording,undefined);
 sample(s,800,200);sample(s,100,400);assert.equal(s.guidanceRecording.actions.length,2);
 startGuidance(s,{direction:'refold'});assert.equal(guidanceState(s).nextAction.label,'Connect A + B');
 sample(s,800,600);assert.equal(s.guidance.index,1);sample(s,100,800);assert.equal(guidanceState(s).complete,true);
 assert.deepEqual(s.angles,{});assert.deepEqual(s.foldedIds,[]);assert.deepEqual(s.recordedSequence,[]);
 assert.equal(s.guidance.steps[0].source,'synthetic');
});
test('two sensor transitions in one batch each advance exactly one step; duplicate samples do not',()=>{
 const s=fresh();wire(s);sample(s,100,0);sample(s,800,200);sample(s,100,400);startGuidance(s,{direction:'refold'});
 const samples=[600,650,700,800,850,900].map((atMs,i)=>({sampleId:`batch${i}`,wireIds:['A','B'],value:i<3?800:100,atMs}));
 ingestSensorBatch(s,{samples});assert.equal(s.guidance.index,2);assert.equal(ingestSensorBatch(s,{samples}).duplicates,6);assert.equal(s.guidance.index,2);
});
test('live stale or unknown contact is missing evidence, never an inferred release',()=>{
 const s=fresh();wire(s,'live');sample(s,100,0);sample(s,800,200);startGuidance(s,{direction:'unfold'});
 s.sensor.pairs['A|B'].receivedAt=new Date(Date.now()-6000).toISOString();
 const g=guidanceState(s);assert.equal(g.waitingForReading,true);assert.equal(g.nextAction.closed,true);assert.equal(g.phase,'recovery');assert.equal(s.guidance.index,0);
 sample(s,800,400);assert.equal(guidanceState(s).phase,'active');sample(s,100,600);assert.equal(guidanceState(s).complete,true);
});
test('guide cue points to recovery action; inverse action is supplied to AI deterministically',()=>{
 const s=fresh();fold(s,'F2');startGuidance(s,{direction:'unfold'});
 const req=buildStudioRequest(s,'cue');assert.equal(req.snapshot.guidance.nextAction.label,'Unfold F2');assert.equal(req.snapshot.replay.expected,'F2');
 fold(s,'F4');assert.equal(replayState(s).expected,'F4');assert.equal(snapshot(s).guidance.phase,'recovery');
 const r=buildStudioRequest(s,'cue');assert.deepEqual(r.schema.properties.next_fragment_id.enum,['F4']);
 assert.match(r.system,/setup prepares the starting state/);
 assert.ok(validateStudio({next_fragment_id:'F2'},r.snapshot,'cue').some(x=>x.includes('next_fragment_id')));
});
test('legacy toy replay is preserved and ambiguous old recordings are not guessed',()=>{
 const s=fresh();fold(s,'F2');updateSession(s,{mode:'replay'});assert.equal(s.guidance,undefined);assert.deepEqual(s.foldedIds,[]);fold(s,'F2');assert.equal(replayState(s).complete,true);
 delete s.guidanceRecording;startGuidance(s,{direction:'unfold'});assert.match(s.guidance.source,/legacy/);
 delete s.guidanceRecording;s.recordedSequence=['F2','F2'];assert.throws(()=>startGuidance(s,{direction:'refold'}),/omits intervening/);
 assert.throws(()=>startGuidance(createSession({mode:'study'}),{direction:'refold'}),/separate demo/);
 assert.throws(()=>startGuidance(fresh(),{direction:'sideways'}),/Choose/);
});

test('a single live reading after a gap cannot restore stale contact evidence or advance a guide',()=>{
 const s=fresh();wire(s,'live');sample(s,100,0);sample(s,800,200);startGuidance(s,{direction:'unfold'});
 s.sensor.pairs['A|B'].receivedAt=new Date(Date.now()-6000).toISOString();
 ingestSensorBatch(s,{samples:[{sampleId:'after-gap',wireIds:['A','B'],value:100,atMs:400}]});
 assert.equal(s.sensor.pairs['A|B'].contact,null);assert.equal(guidanceState(s).waitingForReading,true);assert.equal(s.guidance.index,0);
 sample(s,100,500);assert.equal(guidanceState(s).phase,'recovery');assert.equal(s.guidance.index,0);
 sample(s,800,700);assert.equal(guidanceState(s).phase,'active');sample(s,100,900);assert.equal(guidanceState(s).complete,true);
});
