// A guide is an immutable action path plus a cursor. It never moves the paper.
// Electrical contacts remain independent of virtual hinge states.
const fail=message=>{throw Object.assign(new Error(message),{status:400});};
const keyOf=a=>a.kind==='hinge'?`hinge:${a.panelId}`:`contact:${[...a.wireIds].sort().join('|')}`;
const now=()=>new Date().toISOString();
function current(s,key){
 if(key.startsWith('hinge:'))return s.foldedIds.includes(key.slice(6));
 const p=s.sensor?.pairs[key.slice(8)];
 if(!p||(s.sensor.config.source==='live'&&Date.now()-Date.parse(p.receivedAt)>=5000))return null;
 return p.contact;
}
function differences(s,checkpoint,override){
 return Object.entries(checkpoint).filter(([key,value])=>(override?.key===key?override.closed:current(s,key))!==value);
}
function fromKey(s,key,closed){
 if(key.startsWith('hinge:'))return {kind:'hinge',panelId:key.slice(6),closed};
 const wireIds=key.slice(8).split('|');
 return {kind:'contact',wireIds,closed,source:s.sensor?.config.source,
  panelId:s.sensor?.config.wires.find(w=>w.id===wireIds[0])?.panelId??null};
}
function label(a){
 return a.kind==='hinge'?`${a.closed?'Fold':'Unfold'} ${a.panelId}`:
  `${a.closed?'Connect':'Separate'} ${a.wireIds.join(' + ')}`;
}
export function guidanceState(s){
 const g=s.guidance;if(!g||s.mode!=='replay')return null;
 const diff=differences(s,g.checkpoint),complete=!diff.length&&g.index===g.steps.length;
 const phase=diff.length?(g.preparing?'setup':'recovery'):complete?'complete':'active';
 const action=diff.length?fromKey(s,...diff[0]):g.steps[g.index]??null;
 return {direction:g.direction,phase,index:g.index,total:g.steps.length,complete,
  nextAction:action?{...action,panelId:action.panelId??(action.wireIds?s.sensor?.config.wires.find(w=>w.id===action.wireIds[0])?.panelId:null),label:label(action)}:null,
  waitingForReading:!!(diff.length&&current(s,diff[0][0])===null),
  source:g.source,detail:phase==='setup'?'Prepare the starting state. These actions do not advance the path.':phase==='recovery'?'Return to the last confirmed state, then continue.':complete?'Recorded path completed. This is not a memory score.':'Waiting for your action. AI can offer a cue.',
  evidence:g.steps.some(a=>a.kind==='contact')?'Contact states are not fold angles.':'Hinge steps use closed/open thresholds, not exact trajectories.'};
}
export function startGuidance(s,{direction}={}){
 if(s.mode==='study')fail('Use a separate demo record for guided re-experience.');
 if(!['refold','unfold'].includes(direction))fail('Choose refold or unfold direction.');
 let recording=s.guidanceRecording;
 if(!recording?.actions.length){
  // Historical records only retained fold IDs; explicitly identify that fallback.
  if(!s.recordedSequence.length)fail('Record a fold/unfold path or a known contact transition first.');
  if(new Set(s.recordedSequence).size!==s.recordedSequence.length)fail('This old record omits intervening unfolds. Record a new path for an accurate guide.');
  recording={source:'legacy fold IDs (intermediate movements unavailable)',initial:Object.fromEntries(s.fragments.map(f=>['hinge:'+f.id,false])),actions:s.recordedSequence.map(panelId=>({kind:'hinge',panelId,closed:true,previous:false,source:'legacy'}))};
 }
 if((s.guidanceHistory?.length??0)>=100)fail('Export this record before starting more guide attempts.');
 if(s.guidance){s.guidanceHistory??=[];s.guidanceHistory.push(structuredClone(s.guidance));}
 const steps=structuredClone(recording.actions),checkpoint={...recording.initial};
 if(direction==='unfold'){
  for(const a of steps)checkpoint[keyOf(a)]=a.closed;
  steps.reverse();for(const a of steps){const value=a.closed;a.closed=a.previous;a.previous=value;}
 }
 s.guidance={direction,source:recording.source??'recorded actions',steps,checkpoint,index:0,preparing:true,startedAt:now(),attempts:[]};
 s.mode='replay';s.sequenceLocked=true;
 refreshGuidance(s);
 return guidanceState(s);
}
export function refreshGuidance(s){
 if(s.guidance&&s.mode==='replay'&&!differences(s,s.guidance.checkpoint).length)s.guidance.preparing=false;
}
export function observeGuidance(s,action){
 const key=keyOf(action);
 if(s.mode==='fold'&&!s.sequenceLocked&&typeof action.previous==='boolean'){
  s.guidanceRecording??={source:'recorded actions',initial:Object.fromEntries(s.fragments.map(f=>['hinge:'+f.id,s.foldedIds.includes(f.id)])),actions:[]};
  const r=s.guidanceRecording;
  if(r.actions.length>=2000)fail('Export this paper before recording more than 2,000 guide actions.');
  if(!r.actions.some(a=>keyOf(a)===key))r.initial[key]=action.previous;
  r.actions.push({...structuredClone(action),at:now()});
 }
 const g=s.guidance;if(!g||s.mode!=='replay')return;
 const before=differences(s,g.checkpoint,{key,closed:action.previous});
 const expected=g.steps[g.index];
 const accepted=!g.preparing&&!before.length&&expected&&keyOf(expected)===key&&expected.closed===action.closed;
 if(accepted){g.checkpoint[key]=action.closed;g.index++;if(g.index===g.steps.length)g.completedAt=now();}
 g.attempts.push({...structuredClone(action),at:now(),accepted:!!accepted,index:g.index});
 // Keep bounded guidance diagnostics; original events remain in the record.
 if(g.attempts.length>2000)g.attempts.shift();
 refreshGuidance(s);
}
