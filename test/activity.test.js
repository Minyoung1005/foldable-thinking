import test from 'node:test';
import assert from 'node:assert/strict';
import {actorActivity} from '../public/activity.js';
test('scripted AI step does not claim inference before backend reports running',()=>{
 const s=actorActivity({playback:'running',action:{type:'ai'},ai:{status:'idle'}});
 assert.equal(s.human.label,'DEMO AUTHOR');assert.equal(s.human.status,'Waiting for AI');assert.equal(s.ai.state,'waiting');
});
test('a paused example can still have a genuine in-flight request',()=>{
 const s=actorActivity({playback:'paused',action:{type:'ai'},ai:{status:'running'}});
 assert.equal(s.human.state,'waiting');assert.equal(s.human.status,'Example paused');assert.equal(s.ai.state,'active');
});
test('manual writing and live AI may be active at the same time',()=>{
 const s=actorActivity({manual:{title:'Writing',detail:'F1'},ai:{status:'running'}});
 assert.equal(s.human.label,'YOU');assert.equal(s.human.state,'active');assert.equal(s.ai.state,'active');
});
test('lost transport does not report stale running status as live',()=>{
 assert.equal(actorActivity({transportReady:false,ai:{status:'running'}}).ai.status,'Reconnecting');
});
test('results and errors stop the AI animation; stale readings are identified',()=>{
 assert.equal(actorActivity({result:{stale:true}}).ai.status,'Earlier reading');
 assert.equal(actorActivity({ai:{status:'error'},result:{}}).ai.state,'error');
 assert.equal(actorActivity({result:{}}).ai.state,'ready');
});
test('example gestures identify the author and panel without inventing a user',()=>{
 const s=actorActivity({playback:'running',action:{type:'write',id:'F3',side:'back'}});
 assert.equal(s.human.label,'DEMO AUTHOR');assert.equal(s.human.detail,'F3 · back · scripted note');assert.equal(s.human.state,'active');
});
