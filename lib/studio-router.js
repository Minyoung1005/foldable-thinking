import express from 'express';
import {startGuidance,guidanceState} from './guided-replay.js';
import {createFinalSession,applyFinalInput} from './final-demo.js';
import {createPhotoDraft,getPhotoDraft,photoRequest,validateTranscription,commitPhotoReview} from './photo-review.js';
import {configureSensor,ingestSensorBatch,sensorEvidenceCurrent,sensorContacts} from './sensor-input.js';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createSession, lockOriginal, updateSession, updateInk, applyEvent, snapshot, autoKind, allowedAi, InputError, text, cleanIds, touch, upgradeFortuneRig, upgradeEleanorGeometry } from './studio-state.js';
import { buildStudioRequest, validateStudio, chatSchema, chatSystem } from './studio-ai.js';

export function createStudioRouter(provider, directory) {
 fs.mkdirSync(directory,{recursive:true,mode:0o700});
 const router=express.Router(), records=new Map(), streams=new Map(), timers=new Map(), running=new Set();
 const evidenceCurrent=(s,snap)=>sensorEvidenceCurrent(s,snap)&&(!snap.guidance||JSON.stringify(snap.guidance)===JSON.stringify(guidanceState(s)));
 const publicRecord=s=>({...s,guideView:guidanceState(s),activeSensorContacts:sensorContacts(s),results:s.results.map(r=>evidenceCurrent(s,r.snapshot)?r:{...r,stale:true}),photos:s.photos.map(({data,...p})=>p),...(s.sensor?{sensor:{...s.sensor,samples:undefined,sampleCount:s.sensor.samples.length}}:{})});
 function get(id){
  if(!/^[a-f\d-]{36}$/.test(id))throw new InputError('Unknown record.',404);
  if(!records.has(id)){
   try{const s=JSON.parse(fs.readFileSync(path.join(directory,id+'.json'),'utf8'));s.ai={status:'idle',error:null};if(upgradeFortuneRig(s)|upgradeEleanorGeometry(s))save(s);else records.set(id,s);}
   catch{throw new InputError('Record not found.',404);}
  }
  return records.get(id);
 }
 function save(s){
  const file=path.join(directory,s.id+'.json'),tmp=file+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(s),{mode:0o600});fs.renameSync(tmp,file);records.set(s.id,s);
 }
 function broadcast(s){ for(const res of streams.get(s.id)??[])res.write(`data: ${JSON.stringify(publicRecord(s))}\n\n`); }
 function commit(s){save(s);broadcast(s);}
 const wrap=fn=>(req,res,next)=>Promise.resolve().then(()=>fn(req,res)).catch(next);
 function schedule(id){
  clearTimeout(timers.get(id));
  timers.set(id,setTimeout(()=>{
   timers.delete(id);const s=get(id),kind=autoKind(s);
   if(!kind)return;
   if(running.has(id)){schedule(id);return;}
   run(id,kind).catch(()=>{});
  },900));
 }
 async function run(id,kind){
  const s=get(id);allowedAi(s,kind);
  if(running.has(id))throw new InputError('An AI request is already running for this record.',409);
  if(s.results.length>=500)throw new InputError('Export this record and begin a new one before generating more results.');
  clearTimeout(timers.get(id));timers.delete(id);
  const request=buildStudioRequest(s,kind), jobId=randomUUID();
  running.add(id);s.ai={status:'running',kind,jobId,revision:s.revision,startedAt:new Date().toISOString(),error:null};commit(s);
  try{
   let response,feedback='';
   for(let attempt=0;attempt<2;attempt++){
    response=await provider.runStructured({...request,user:request.user+(feedback?'\nValidation feedback: '+feedback:'')});
    const problems=validateStudio(response.output,request.snapshot,kind);
    if(!problems.length)break;
    feedback=problems.join('; ');if(attempt===1)throw new InputError('AI output could not be validated: '+feedback,502);
   }
   const current=get(id),stale=current.revision!==request.snapshot.revision;
   const result={id:randomUUID(),kind,at:new Date().toISOString(),snapshot:request.snapshot,output:response.output,meta:{...response.meta,promptVersion:request.promptVersion},prompt:{system:request.system,user:request.user,schema:request.schema},stale,review:'proposed',edits:[]};
   current.results.push(result);current.ai={status:'idle',error:null,lastResultId:result.id};commit(current);
   return result;
  }catch(e){
   const current=get(id);current.ai={status:'error',kind,error:e.message??'AI request failed',code:e.code??'model_error'};commit(current);throw e;
  }finally{running.delete(id);}
 }
 router.get('/records',wrap((_req,res)=>{
  const list=fs.readdirSync(directory).filter(f=>/^[a-f\d-]{36}\.json$/.test(f)).map(f=>{try{const s=get(f.slice(0,-5));return{id:s.id,title:s.title,mode:s.mode,updatedAt:s.updatedAt};}catch{return null;}}).filter(Boolean).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  res.json(list);
 }));
 router.post('/records',wrap((req,res)=>{const s=req.body.finalDemo?createFinalSession(req.body):createSession(req.body);save(s);res.status(201).json(publicRecord(s));}));
 router.get('/records/:id',wrap((req,res)=>res.json(publicRecord(get(req.params.id)))));
 router.post('/records/:id/ink',wrap((req,res)=>{
  const s=structuredClone(get(req.params.id));
  if(req.body.revision!==undefined&&req.body.revision!==s.revision)throw new InputError('The paper changed. Try saving the drawing again.',409);
  updateInk(s,req.body);commit(s);res.json(publicRecord(s));
 }));
 router.patch('/records/:id',wrap((req,res)=>{
  const s=structuredClone(get(req.params.id));updateSession(s,req.body);commit(s);
  if(req.body.fragments!==undefined&&autoKind(s))schedule(s.id);
  res.json(publicRecord(s));
 }));
 router.get('/records/:id/stream',wrap((req,res)=>{
  const s=get(req.params.id);res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});res.flushHeaders();
  if(!streams.has(s.id))streams.set(s.id,new Set());streams.get(s.id).add(res);
  res.write(`data: ${JSON.stringify(publicRecord(s))}\n\n`);
  const timer=setInterval(()=>res.write(': heartbeat\n\n'),20000);
  req.on('close',()=>{clearInterval(timer);streams.get(s.id)?.delete(res);});
 }));
 router.post('/records/:id/events',wrap((req,res)=>{
  const current=get(req.params.id);
  if(req.get('X-Fold-Token')!==current.eventToken)throw new InputError('A valid X-Fold-Token is required for event input.',403);
  const s=structuredClone(current),receipt=applyEvent(s,req.body);
  if(!receipt.duplicate){commit(s);if(receipt.trigger&&autoKind(s))schedule(s.id);}
  res.json({receipt,record:publicRecord(s)});
 }));
 router.post('/records/:id/sensor/config',wrap((req,res)=>{
  const current=get(req.params.id);
  if(req.get('X-Fold-Token')!==current.eventToken)throw new InputError('A valid X-Fold-Token is required.',403);
  const s=structuredClone(current);configureSensor(s,req.body);touch(s);commit(s);res.json(publicRecord(s));
 }));
 router.post('/records/:id/guidance',wrap((req,res)=>{
  const current=get(req.params.id);
  if(req.get('X-Fold-Token')!==current.eventToken)throw new InputError('A valid X-Fold-Token is required.',403);
  const s=structuredClone(current);startGuidance(s,req.body);touch(s);commit(s);
  if(autoKind(s))schedule(s.id);res.json(publicRecord(s));
 }));
 router.post('/records/:id/final-input',wrap((req,res)=>{
  const current=get(req.params.id);
  if(req.get('X-Fold-Token')!==current.eventToken)throw new InputError('A valid X-Fold-Token is required.',403);
  const s=structuredClone(current);applyFinalInput(s,req.body);commit(s);
  if(autoKind(s))schedule(s.id);res.json(publicRecord(s));
 }));
 router.post('/records/:id/sensor/samples',wrap((req,res)=>{
  const current=get(req.params.id);
  if(req.get('X-Fold-Token')!==current.eventToken)throw new InputError('A valid X-Fold-Token is required.',403);
  const s=structuredClone(current),receipt=ingestSensorBatch(s,req.body);
  if(receipt.accepted){
   if(receipt.transitions.length){if(receipt.transitions.some(t=>t.contact))lockOriginal(s);touch(s);}
   commit(s);if(receipt.transitions.length&&autoKind(s))schedule(s.id);
  }
  res.json({receipt,record:publicRecord(s)});
 }));
 router.post('/records/:id/ai/:kind',wrap(async(req,res)=>res.json(await run(req.params.id,req.params.kind))));
 router.post('/records/:id/results/:resultId/review',wrap((req,res)=>{
  const s=structuredClone(get(req.params.id)),r=s.results.find(r=>r.id===req.params.resultId);
  if(!r)throw new InputError('Result not found.',404);
  if(!['accepted','declined','proposed'].includes(req.body.review))throw new InputError('Unknown review action.');
  if(req.body.review==='accepted'&&(r.stale||r.snapshot.revision!==s.revision||!evidenceCurrent(s,r.snapshot)))throw new InputError('This result belongs to an earlier paper state. Regenerate before accepting it.',409);
  r.review=req.body.review;
  if(req.body.editedText!==undefined){r.editedText=text(req.body.editedText,'edited interpretation',3000);if(!r.editedText)throw new InputError('Edited interpretation cannot be blank.');r.edits.push({at:new Date().toISOString(),text:r.editedText});}
  // Acceptance changes AI context; pending output from the previous context must not become current.
  touch(s);commit(s);res.json(publicRecord(s));
 }));
 router.post('/records/:id/ideas',wrap((req,res)=>{
  const s=structuredClone(get(req.params.id));const value=text(req.body.text,'idea',3000);if(!value)throw new InputError('Write an idea first.');
  const sourceIds=cleanIds(s,req.body.sourceIds??[],0);
  s.ideas.push({id:randomUUID(),at:new Date().toISOString(),stage:s.mode==='study'?s.stage:s.mode,text:value,sourceIds,author:'human'});touch(s);commit(s);res.json(publicRecord(s));
 }));
 router.post('/records/:id/photos',wrap((req,res)=>{
  const s=structuredClone(get(req.params.id));
  if(s.photos.length>=24)throw new InputError('Maximum 24 reference photos per record. Export and start another record for more.');
  const mime=req.body.mime,data=req.body.data;
  if(!['image/jpeg','image/png','image/webp'].includes(mime)||typeof data!=='string'||data.length>2800000||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw new InputError('Upload a JPG, PNG or WebP under 2 MB.');
  if(s.photos.reduce((n,p)=>n+p.data.length,0)+data.length>22000000)throw new InputError('Photo collection is too large. Use smaller images.');
  const bytes=Buffer.from(data,'base64');
  const valid=mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216:mime==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
  if(!valid)throw new InputError('The file contents do not match the image type.');
  const stage=req.body.stage;if(!['S1','S2','S4','S5'].includes(stage))throw new InputError('Choose the photo stage.');
  s.photos.push({id:randomUUID(),at:new Date().toISOString(),name:text(req.body.name??'photo','filename',150),stage,mime,data});touch(s);commit(s);res.json(publicRecord(s));
 }));
 router.get('/records/:id/photos/:photoId',wrap((req,res)=>{
  const p=get(req.params.id).photos.find(p=>p.id===req.params.photoId);if(!p)throw new InputError('Photo not found.',404);
  res.type(p.mime).send(Buffer.from(p.data,'base64'));
 }));
 router.post('/records/:id/photo-drafts',wrap((req,res)=>{
  const current=get(req.params.id);
  if(req.get('X-Fold-Token')!==current.eventToken)throw new InputError('A valid X-Fold-Token is required.',403);
  const s=structuredClone(current);const draft=createPhotoDraft(s,req.body);commit(s);res.json({draft,record:publicRecord(s)});
 }));
 router.post('/records/:id/photo-drafts/:draftId/transcribe',wrap(async(req,res)=>{
  const s=get(req.params.id);
  if(req.get('X-Fold-Token')!==s.eventToken)throw new InputError('A valid X-Fold-Token is required.',403);
  if(running.has(s.id))throw new InputError('An AI request is already running.',409);
  const draft=getPhotoDraft(s,req.params.draftId);
  if(draft.attempts.length>=5)throw new InputError('Review this draft manually or create a new registration before requesting more transcriptions.');
  const request=photoRequest(s,draft),revision=s.revision;
  clearTimeout(timers.get(s.id));timers.delete(s.id);running.add(s.id);s.ai={status:'running',kind:'transcribe',revision,startedAt:new Date().toISOString(),error:null};commit(s);
  try{
   const response=await provider.runStructured(request),cells=validateTranscription(response.output);
   const current=get(s.id),d=getPhotoDraft(current,draft.id);
   d.attempts.push({at:new Date().toISOString(),cells,meta:response.meta,promptVersion:request.promptVersion,stale:current.revision!==revision,prompt:{system:request.system,user:request.user}});
   current.ai={status:'idle',error:null};commit(current);res.json(publicRecord(current));
  }catch(e){
   const current=get(s.id),d=getPhotoDraft(current,draft.id);d.attempts.push({at:new Date().toISOString(),error:e.message});current.ai={status:'error',kind:'transcribe',error:e.message};commit(current);throw e;
  }finally{running.delete(s.id);}
 }));
 router.post('/records/:id/photo-drafts/:draftId/commit',wrap((req,res)=>{
  const current=get(req.params.id);
  if(req.get('X-Fold-Token')!==current.eventToken)throw new InputError('A valid X-Fold-Token is required.',403);
  const s=structuredClone(current);commitPhotoReview(s,getPhotoDraft(s,req.params.draftId),req.body);commit(s);res.json(publicRecord(s));
 }));
 router.post('/records/:id/ratings',wrap((req,res)=>{
  const s=structuredClone(get(req.params.id));
  const {unexpected,helpful}=req.body;
  if(![unexpected,helpful].every(n=>Number.isInteger(n)&&n>=1&&n<=7))throw new InputError('Ratings must be integers from 1 to 7.');
  s.study.ratings.push({at:new Date().toISOString(),stage:s.stage,idea:text(req.body.idea??'','response',3000),unexpected,helpful});commit(s);res.json(publicRecord(s));
 }));
 router.post('/records/:id/survey',wrap((req,res)=>{
  const s=structuredClone(get(req.params.id)),answers=req.body.answers;
  if(!Array.isArray(answers)||answers.length!==10||answers.some(x=>typeof x!=='string'||x.length>3000))throw new InputError('Provide ten survey answers.');
  s.study.survey={at:new Date().toISOString(),answers};commit(s);res.json(publicRecord(s));
 }));
 router.post('/records/:id/chat',wrap(async(req,res)=>{
  const s=get(req.params.id);allowedAi(s,'chat');
  if(s.mode!=='study'||s.stage!=='S7')throw new InputError('Separate chatbot is available at Study S7.');
  if(running.has(s.id))throw new InputError('An AI request is already running.',409);
  const message=s.chat.length?text(req.body.message,'message',3000):`${s.question}\nSuggest 3–5 ideas or directions for this question.`;
  if(!message)throw new InputError('Write a message.');
  const prior=structuredClone(s.chat),revision=s.revision;
  running.add(s.id);s.ai={status:'running',kind:'chat',startedAt:new Date().toISOString(),error:null};commit(s);
  try{
   const {output,meta}=await provider.runStructured({system:chatSystem,schema:chatSchema,user:JSON.stringify([...prior.map(({role,content})=>({role,content})),{role:'user',content:message}])});
   if(typeof output.reply!=='string'||!output.reply.trim())throw new InputError('The chatbot returned an empty answer.',502);
   const c=get(s.id);c.chat.push({role:'user',content:message,at:new Date().toISOString()},{role:'assistant',content:output.reply,meta,at:new Date().toISOString(),stale:c.revision!==revision});c.ai={status:'idle',error:null};commit(c);res.json(publicRecord(c));
  }catch(e){const c=get(s.id);c.ai={status:'error',error:e.message};commit(c);throw e;}finally{running.delete(s.id);}
 }));
 router.get('/records/:id/export',wrap((req,res)=>{
  const {eventToken,ai,...s}=get(req.params.id);
  res.attachment(`foldable-thinking-${s.id}.json`).json({format:'foldable-thinking/v2',...s});
 }));
 router.use((e,_req,res,_next)=>{if(!res.headersSent)res.status(e.status??500).json({error:e.code??'request_failed',message:e.message??'Unexpected error.'});});
 return router;
}
