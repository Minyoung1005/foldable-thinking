// Actor labels are derived from recorded backend status and actual UI actions.
// Scripted gestures never masquerade as a live participant or a model response.
export function actorActivity({ai={},connected=true,transportReady=true,result=null,manual=null,playback=null,action=null}={}) {
 const guided=['running','paused','error'].includes(playback);
 const labels={write:'Writing',pen:'Drawing',angle:'Folding',form:'Reshaping',view:'Looking around',contact:'Connecting thoughts',mode:'Choosing a reading',idea:'Keeping an idea',review:'Reading the response'};
 let human={state:'waiting',label:'YOU',status:'Your move',detail:'Write, draw or fold the paper'};
 if(manual)human={state:'active',label:'YOU',status:manual.title,detail:manual.detail||'Your action on the paper'};
 else if(guided){
  human={state:'waiting',label:'DEMO AUTHOR',status:'Following the example',detail:'Scripted gestures · live AI'};
  if(playback==='paused')human={...human,status:'Example paused',detail:'Resume or take over'};
  else if(playback==='error')human={...human,state:'error',status:'Example needs attention',detail:'Retry this step or take over'};
  else if(action?.type==='ai')human={...human,status:'Waiting for AI',detail:'The paper is held in this arrangement'};
  else if(action)human={...human,state:'active',status:labels[action.type]||'Working with the paper',detail:action.type==='write'?`${action.id} · ${action.side||'front'} · scripted note`:action.type==='angle'?`${action.id} · ${action.angle===180?'unfold':'fold'} · scripted gesture`:action.type==='review'?'Read the live interpretation':'Scripted example action'};
 }
 let model={state:'waiting',label:'AI PARTNER',status:'Waiting for a request',detail:'A fold can invite a new reading'};
 if(!transportReady)model={...model,state:'error',status:'Reconnecting',detail:'Live activity is temporarily unavailable'};
 else if(ai.status==='running')model={...model,state:'active',status:'Reading this paper',detail:'Live AI · generating a response'};
 else if(ai.status==='error')model={...model,state:'error',status:'Could not finish',detail:'Your paper is saved · try again'};
 else if(!connected)model={...model,state:'error',status:'AI unavailable',detail:'You can still work with the paper'};
 else if(result)model={...model,state:'ready',status:result.stale?'Earlier reading':'Reading ready',detail:result.stale?'The paper has changed since this response':'Your turn to keep, edit or pass'};
 return {human,ai:model};
}
