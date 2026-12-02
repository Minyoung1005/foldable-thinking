import test from 'node:test';
import assert from 'node:assert/strict';
import {projectionView,inputLabel} from '../public/projection-model.js';
const record=()=>({id:'paper',title:'Demo',revision:2,mode:'combine',paper:{template:'grid-4x3'},fragments:[{id:'F2',front:'Current front',back:'Current back'},{id:'F7',front:'A hinge',back:''}],surfaces:{F2:'front',F7:'front'},foldedIds:[],events:[],results:[],ai:{status:'idle'}});
const result=()=>({id:'answer',kind:'combine',at:new Date().toISOString(),snapshot:{revision:1,mode:'combine',paper:{template:'grid-4x3'},fragments:[{id:'F2',front:'Original front',back:'Original back'},{id:'F7',front:'A hinge',back:''}],surfaces:{F2:'back',F7:'front'},sensorContacts:[{source:'recorded',panels:[{panelId:'F2',side:'back'},{panelId:'F7',side:'front'}]}],events:[{type:'sensor-contact',wireIds:['A','B'],previous:false,contact:true,source:'recorded'}]},output:{title:'A possibility',summary:'An AI proposal.',question:'What might you try?',uncertainty:'Not tested.',observations:[{source_ids:['F2','F7'],text:'Two notes.'}],suggestions:[]},meta:{live:true,model:'real model'}});
test('projection separates synthetic, recorded, simulator and live-labelled input from saved output',()=>{
 const s=record();s.results=[result()];s.events=[{type:'sensor-contact',source:'synthetic',wireIds:['A','B'],previous:false,contact:true}];
 let v=projectionView(s);assert.equal(v.input,'Synthetic contact input');assert.equal(v.provenance,'Saved model output');assert.equal(v.current,false);assert.match(v.status,/Earlier arrangement/);
 s.events[0].source='recorded';assert.equal(inputLabel(s),'Recorded sensor playback');s.events[0].source='live';assert.match(inputLabel(s),/unverified/);
 s.events=[{type:'angle',source:'scenario:fortune',angle:0,fragmentId:'F2'}];assert.equal(inputLabel(s),'Scripted simulator input');
 s.results[0].meta={live:false,model:'TEST DOUBLE'};assert.match(projectionView(s).provenance,/not live AI/);
});
test('pinned output uses its snapshot and specified back side instead of current notes',()=>{
 const s=record();s.results=[result()];const before=structuredClone(s);const v=projectionView(s,{resultId:'answer'});
 assert.equal(v.scope,'Recorded snapshot');assert.equal(v.sources.cards[0].side,'back');assert.equal(v.sources.cards[0].text,'Original back');assert.equal(v.input,'Recorded sensor playback');assert.match(v.status,/does not follow/);assert.deepEqual(s,before);
 assert.throws(()=>projectionView(s,{resultId:'missing'}),/not found/);
});
test('offline view never claims a pending model is currently generating',()=>{
 const s=record();s.ai={status:'running',kind:'combine'};assert.equal(projectionView(s).aiState,'Generating now…');
 assert.equal(projectionView(s,{connected:false}).aiState,'Connection lost');assert.match(projectionView(s,{connected:false}).scope,/Last received/);
});
test('human edits and uncertain photo text retain provenance, and live-evidence expiry marks output old',()=>{
 const s=record();const r=result();r.snapshot.revision=2;r.editedText='My edited reading';s.results=[r];s.activeSensorContacts=[{panels:[{panelId:'F2',side:'front'},{panelId:'F7',side:'front'}]}];s.photoDrafts=[{commit:{cells:[{id:'F2',text:'Current front',status:'uncertain'}]}}];
 assert.equal(projectionView(s).sources.cards[0].status,'uncertain');assert.match(projectionView(s).provenance,/human-edited/);r.stale=true;assert.equal(projectionView(s).current,false);
 s.fragments[0].front='Changed text';assert.equal(projectionView(s).sources.cards[0].status,'edited after photo review');
});
test('historical handwriting uses metadata rather than substituting a newer drawing',()=>{
 const s=record();s.results=[result()];s.results[0].snapshot.fragments[0].back='';s.results[0].snapshot.ink={F2:{back:{strokes:2}}};s.ink={F2:{back:{image:'newer-image',strokes:[{}]}}};
 const v=projectionView(s,{resultId:'answer'});assert.equal(v.sources.cards[0].image,null);assert.match(v.sources.cards[0].emptyLabel,/recorded/);
});
