const names={fold:'Abstraction',replay:'Re-experience',combine:'New combinations',revisit:'Revisit',study:'Study'};
export function inputLabel(s){
 const e=s.events?.at(-1);
 if(e?.type==='sensor-contact')return e.source==='synthetic'?'Synthetic contact input':e.source==='recorded'?'Recorded sensor playback':'Live-labelled sensor input · unverified';
 if(e?.source?.startsWith('synthetic'))return 'Synthetic preset input';
 if(e?.source?.startsWith('scenario:')||e?.source==='scenario')return 'Scripted simulator input';
 if(e?.source==='paper-3d')return 'Simulator gesture';
 if(s.sensor?.config?.source==='recorded')return 'Recorded sensor playback';
 if(s.sensor?.config?.source==='synthetic')return 'Synthetic contact setup';
 if(s.sensor?.config?.source==='live')return 'Live-labelled sensor setup · unverified';
 return e?'Recorded manual input':'No action received yet';
}
export function actionLabel(s){
 const e=s.events?.at(-1);if(!e)return 'Write a thought. Make a move.';
 if(e.type==='sensor-contact')return e.previous===null?`Baseline: ${e.wireIds.join(' + ')} ${e.contact?'connected':'separate'}`:`${e.contact?'Connected':'Separated'} ${e.wireIds.join(' + ')}`;
 if(e.type==='fold'||e.type==='unfold')return `${e.type==='fold'?'Folded':'Unfolded'} ${e.fragmentId}`;
 if(e.type==='angle')return `${e.fragmentId} · ${e.angle}° in the simulator`;
 if(e.type==='contact')return 'Selected connection: '+e.fragmentIds.join(' + ');
 if(e.type==='separate')return 'Released the selected connection';
 if(e.type==='form')return 'Selected form: '+e.pose;
 if(e.type==='reading')return 'Confirmed a partial reading';
 if(e.type==='surface')return `${e.fragmentId} · ${e.side} side selected`;
 return 'Paper updated';
}
function sources(s,result,historical){
 const contacts=s.activeSensorContacts??s.sensorContacts??[];
 let refs=contacts.flatMap(c=>c.panels.map(p=>({id:p.panelId,side:p.side})));
 const guide=s.guideView??s.guidance;
 if(!refs.length&&guide?.nextAction?.panelId)refs=[{id:guide.nextAction.panelId,side:'front'}];
 if(!refs.length&&result)refs=[...new Set([...(result.output.observations??[]),...(result.output.suggestions??[])].flatMap(p=>p.source_ids))].map(id=>({id,side:s.surfaces?.[id]??'front'}));
 if(!refs.length)refs=(s.fragments??[]).filter(f=>!(s.hiddenIds??s.foldedIds??[]).includes(f.id)).map(f=>({id:f.id,side:s.surfaces?.[f.id]??'front'}));
 refs=refs.filter((r,i)=>refs.findIndex(p=>p.id===r.id&&p.side===r.side)===i);
 return {total:refs.length,cards:refs.slice(0,4).map(r=>{
  const f=s.fragments?.find(f=>f.id===r.id),value=f?.[r.side]??'',image=!historical?s.ink?.[r.id]?.[r.side]?.image:null;
  const reviews=s.frontPhotoReviews??(s.photoDrafts??[]).filter(d=>d.commit).map(d=>d.commit);
  const transcribed=r.side==='front'?reviews.flatMap(d=>d.cells??[]).filter(c=>c.id===r.id).at(-1):null;
  return {...r,text:value.length>240?value.slice(0,240)+'…':value,excerpt:value.length>240,image,
   status:transcribed?(transcribed.text===value?transcribed.status:'edited after photo review'):null,
   emptyLabel:(Array.isArray(s.ink?.[r.id]?.[r.side]?.strokes)?s.ink[r.id][r.side].strokes.length>0:Number(s.ink?.[r.id]?.[r.side]?.strokes)>0)?'Handwriting/sketch recorded; open the studio to inspect it.':'No typed note on this side.'};
 })};
}
export function projectionView(record,{resultId=null,connected=true}={}){
 const pinned=!!resultId,result=pinned?record.results.find(r=>r.id===resultId):record.results.at(-1);
 const missingPinned=pinned&&!result;if(missingPinned)throw Error('Saved result not found. Choose another result.');
 const current=!!result&&!result.stale&&result.snapshot.revision===record.revision;
 const paper=pinned&&result?result.snapshot:record;
 const guide=paper.guideView??paper.guidance;
 const kind=record.ai?.kind;
 const generating=!pinned&&connected&&record.ai?.status==='running';
 const provenance=result?(result.meta?.live===true?'Saved model output':result.meta?.live===false||/test double/i.test(result.meta?.model??'')?'TEST DOUBLE · not live AI':'Saved output · generation source unverified'):'No generated output';
 return {mode:names[paper.mode]??'Paper studio',input:inputLabel(paper),action:actionLabel(paper),
  scope:pinned?'Recorded snapshot':connected?'Current paper':'Last received paper',
  aiState:missingPinned?'Saved result unavailable':generating?(kind==='transcribe'?'Transcribing a photo…':'Generating now…'):!connected?'Connection lost':record.ai?.status==='error'&&!pinned?'AI request failed':result?(pinned?'Pinned saved result':'Latest saved result'):'Waiting for a request',
  status:!connected?'Connection lost · showing the last received state':pinned?'History view · does not follow new results':result&&!current?'Earlier arrangement · ask again in the studio':'Following the current paper',
  provenance:provenance+(result?.editedText?' · human-edited':''),result,current,pinned,guide:guide?{...guide}:null,sources:sources(paper,current||pinned?result:null,pinned),
  error:!pinned&&record.ai?.status==='error'?record.ai.error:null,
  geometry:paper.paper?.template==='grid-4x3'?'Provisional 4×3 · final sculpture pending':paper.paper?.template??'Paper',
  notes:paper.finalDemo?.notes??'User record'};
}
