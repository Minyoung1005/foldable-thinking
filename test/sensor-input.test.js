import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession,applyEvent,snapshot,autoKind} from '../lib/studio-state.js';
import {configureSensor,ingestSensorBatch,sensorContacts,sensorEvidenceCurrent} from '../lib/sensor-input.js';
import {exampleWiring,parseSensorCSV,syntheticReadings} from '../public/sensor-formats.js';
import {paperModel} from '../public/paper-models.js';
import {buildStudioRequest} from '../lib/studio-ai.js';
const fresh=()=>{const s=createSession({template:'grid-4x3',demo:true});configureSensor(s,exampleWiring);return s;};
const send=(s,pair,touch,t,prefix)=>ingestSensorBatch(s,{samples:syntheticReadings(pair,touch,t,prefix)});
test('conductivity establishes a sourced contact, never a measured angle or visibility',()=>{
 const s=fresh(),r=send(s,['W2','W1'],true,0,'a');assert.equal(r.transitions.length,1);assert.equal(sensorContacts(s).length,1);
 assert.deepEqual(s.angles,{});assert.deepEqual(s.foldedIds,[]);assert.deepEqual(s.recordedSequence,[]);
 assert.deepEqual(snapshot(s).groups,[['F2','F3']]);assert.equal(snapshot(s).sensorContacts[0].source,'synthetic');
 s.mode='combine';assert.equal(autoKind(s),'combine');assert.equal(s.sensor.samples.length,3);
 assert.equal(send(s,['W1','W2'],true,0,'a').duplicates,3);
});
test('noise, hysteresis and time debounce do not repeatedly trigger AI; other contacts survive release',()=>{
 const s=fresh();send(s,['W1','W2'],true,0,'a');send(s,['W1','W3'],true,0,'b');
 const r=ingestSensorBatch(s,{samples:[{sampleId:'noise',wireIds:['W1','W2'],value:450,atMs:150}]});assert.equal(r.transitions.length,0);assert.equal(sensorContacts(s).length,2);
 const quick=ingestSensorBatch(s,{samples:[{sampleId:'q1',wireIds:['W1','W2'],value:50,atMs:151},{sampleId:'q2',wireIds:['W1','W2'],value:50,atMs:152},{sampleId:'q3',wireIds:['W1','W2'],value:50,atMs:153}]});assert.equal(quick.transitions.length,0);
 send(s,['W1','W2'],false,200,'c');assert.deepEqual(snapshot(s).groups,[['F2','F6']]);
});
test('opposite calibration polarity works and real streams become unknown when stale',()=>{
 const s=createSession({template:'grid-4x3'});const config=structuredClone(exampleWiring);config.source='live';config.pairs[0]={wireIds:['W1','W2'],closedWhen:'lower',closeThreshold:100,openThreshold:500};configureSensor(s,config);
 send(s,['W1','W2'],false,0,'a');assert.equal(sensorContacts(s).length,1);
 const snap=snapshot(s);assert.equal(sensorEvidenceCurrent(s,snap),true);
 s.sensor.pairs['W1|W2'].receivedAt='2020-01-01T00:00:00Z';assert.equal(sensorContacts(s).length,0);assert.equal(s.sensor.pairs['W1|W2'].contact,true);assert.equal(sensorEvidenceCurrent(s,snap),false);
});
test('reject unmapped wires, bad time, altered duplicate, study input and reconfiguration of evidence',()=>{
 const s=fresh();assert.throws(()=>send(s,['W1','missing'],true,0,'a'));
 send(s,['W1','W2'],true,0,'b');assert.throws(()=>send(s,['W1','W2'],false,0,'b'));assert.throws(()=>send(s,['W1','W2'],true,0,'c'));assert.throws(()=>configureSensor(s,exampleWiring));
 const study=createSession({template:'grid-4x3',mode:'study'});assert.throws(()=>configureSensor(study,exampleWiring));
 const bad=structuredClone(exampleWiring);bad.pairs[0].closeThreshold=bad.pairs[0].openThreshold;assert.throws(()=>configureSensor(createSession({template:'grid-4x3'}),bad));
});
test('AI receives explicit sensor side text and preserves input provenance',()=>{
 const s=fresh();send(s,['W1','W3'],true,0,'a');const request=buildStudioRequest(s,'combine');const data=JSON.parse(request.user.split('\n')[1]);
 assert.equal(data.sensorContacts[0].panels[1].text,s.fragments[5].back);assert.equal(data.sensorContacts[0].source,'synthetic');assert.equal(data.angles.F6,undefined);
});
test('4x3 provisional rig tiles a rectangle and every child hinge belongs to its parent',()=>{
 const m=paperModel('grid-4x3',12);assert.equal(m.panels.length,12);assert.deepEqual(m.panels.map(p=>p.id),Array.from({length:12},(_,i)=>'F'+(i+1)));
 for(const p of m.panels.filter(p=>!p.fixed)){const parent=m.panels.find(q=>q.id===p.parent);for(const h of p.hinge)assert.ok(parent.points.some(v=>v[0]===h[0]&&v[1]===h[1]));}
 assert.throws(()=>applyEvent(createSession({template:'grid-4x3'}),{type:'fold',fragmentId:'F1'}));
});
test('CSV parses Excel-export values without silently reordering evidence',()=>{
 const rows=parseSensorCSV('\ufeffat_ms,wire_1,wire_2,conductivity\r\n0,W1,W2,20\r\n50,W1,W2,700\r\n');assert.equal(rows.length,2);assert.equal(rows[1].value,700);
 for(const csv of ['t,a,b,c\n0,W1,W2,20','at_ms,wire_1,wire_2,conductivity\n0,W1,W2,NaN','at_ms,wire_1,wire_2,conductivity\n2,W1,W2,20\n1,W1,W2,20'])assert.throws(()=>parseSensorCSV(csv));
});
