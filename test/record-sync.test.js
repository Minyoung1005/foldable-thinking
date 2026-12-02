import test from 'node:test';
import assert from 'node:assert/strict';
import {watchRecord} from '../public/record-sync.js';
const pause=()=>new Promise(r=>setTimeout(r,20));
test('AI updates arrive without an event stream',async()=>{
 let state={id:'paper',ai:{status:'running'}},connected=false;
 const w=watchRecord('/paper',{interval:1,getState:()=>state,onRecord:s=>state=s,onConnection:v=>connected=v,fetcher:async()=>({ok:true,json:async()=>({id:'paper',ai:{status:'idle'},results:['real response']})})});
 try{await pause();assert.equal(connected,true);assert.deepEqual(state.results,['real response']);}finally{w.close();}
});
test('an in-flight poll cannot overwrite a newer edit or a closed paper',async()=>{
 let state={id:'paper',revision:1},release,started;
 const pending=new Promise(r=>started=r);
 const w=watchRecord('/paper',{interval:1,getState:()=>state,onRecord:s=>state=s,fetcher:()=>{started();return new Promise(r=>release=r);}});
 await pending;state={id:'paper',revision:2};release({ok:true,json:async()=>({id:'paper',revision:1})});await Promise.resolve();await Promise.resolve();w.close();await pause();assert.equal(state.revision,2);
});
