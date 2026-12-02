import {confirmedGroups,sensorContacts} from './sensor-input.js';
import {observeGuidance,guidanceState} from './guided-replay.js';
import { randomUUID } from 'node:crypto';
import {paperCatalog,validatePaperPanels,fortuneAngles,hasSourceInk} from '../public/paper-catalog.js';

export class InputError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
export const MODES = ['fold', 'revisit', 'replay', 'combine', 'study'];
export const STAGES = ['S1', 'S2', 'WAIT', 'S4', 'S5', 'S6', 'S7', 'DONE'];
export const DEMO = [
  ['Stand tips over when upright.', 'Stability matters while I use the phone.'],
  ['A wider base works, but looks bulky.', 'Bulk only matters when I carry it.'],
  ['Users want it to fold flat.', 'Could it have different shapes for use and transport?'],
  ['A paper hinge held 200 g in one test.', 'Repeat the load test before relying on it.'],
];
export function text(value, name, max = 2000) {
  if (typeof value !== 'string' || value.length > max) throw new InputError(`${name} must be text under ${max} characters.`);
  return value.trim();
}
export function cleanFragments(value) {
  if (!Array.isArray(value) || value.length < 2 || value.length > 24) throw new InputError('Use 2–24 panels.');
  const ids = new Set();
  return value.map((f, i) => {
    if (!f || !/^F([1-9]|1\d|2[0-4])$/.test(f.id) || ids.has(f.id)) throw new InputError('Panel IDs must be unique, F1–F24.');
    ids.add(f.id);
    return { id: f.id, front: text(f.front ?? '', `Panel ${i + 1} front`), back: text(f.back ?? '', `Panel ${i + 1} back`) };
  });
}
export function createSession(body = {}) {
  const demo = body.demo === true && !paperCatalog[body.template]?.source;
  const requested=body.template;
  const count=paperCatalog[requested]?.count??4;
  const fragments = cleanFragments(body.fragments ?? Array.from({length:count},(_,i)=>({id:`F${i+1}`,front:demo?DEMO[i%4][0]:'',back:demo?DEMO[i%4][1]:''})));
  const template=requested??(fragments.length===4?'diagonal':'accordion');
  try{validatePaperPanels(template,fragments);}catch(e){throw new InputError(e.message);}
  return {
    id: randomUUID(), eventToken: randomUUID(), title: text(body.title ?? (demo ? 'A phone stand, reconsidered' : 'My foldable thinking'), 'title', 150),
    question: text(body.question ?? (demo ? 'How could a phone stand be stable in use and easy to carry?' : ''), 'question', 1000),
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), revision: 0,
    mode: body.mode === 'study' ? 'study' : 'fold', autoAi: body.mode !== 'study', stage: 'S1',
    fragments, paper:{template,...(template==='fortune'?{pose:'flat',rigVersion:2}:template==='eleanor-original'?{geometryVersion:2}:{})}, ink:{}, directions:Object.fromEntries(fragments.map((f,i)=>[f.id,template==='haoran'?(i%2?1:-1):template==='accordion'&&i%2?-1:1])), original: null, foldedIds: [], foldOrder: [], recordedSequence: [], sequenceLocked: false, replaySequence: [],
    angles: {}, surfaces: Object.fromEntries(fragments.map(f=>[f.id,'front'])), groups: [], reading: '', readingIds: [],
    recollection: '', reflection: '', ideas: [], events: [], results: [], photos: [], study: { ratings: [], survey: {}, deviations: [] },
    chat: [], ai: { status: 'idle', error: null }, lastRevealedId: null,
  };
}
export function assertId(s, id) { if (!s.fragments.some(f=>f.id===id)) throw new InputError(`Unknown panel: ${String(id).slice(0,30)}`); }
export function cleanIds(s, ids, min=1) {
  if (!Array.isArray(ids) || ids.length<min || ids.length>24 || new Set(ids).size!==ids.length) throw new InputError(`Choose ${min}–24 distinct panels.`);
  ids.forEach(id=>assertId(s,id)); return [...ids];
}
export function replayState(s) {
  const guide=guidanceState(s);
  if(guide)return {matched:guide.index,expected:guide.nextAction?.panelId??null,mismatch:guide.phase==='recovery',complete:guide.complete};
  let i=0;
  while(i<s.replaySequence.length && i<s.recordedSequence.length && s.replaySequence[i]===s.recordedSequence[i]) i++;
  return { matched:i, expected:s.recordedSequence[i]??null, mismatch:i<s.replaySequence.length,
    complete:s.recordedSequence.length>0 && i===s.recordedSequence.length && i===s.replaySequence.length };
}
export function snapshot(s) {
  return { revision:s.revision, mode:s.mode, stage:s.stage, question:s.question, fragments:structuredClone(s.fragments),
    original:s.original?{...s.original,ink:inkMetadata(s.original.ink)}:null, paper:s.paper, ink:inkMetadata(s.ink), angles:{...s.angles}, directions:{...s.directions}, visibleIds:s.fragments.map(f=>f.id).filter(id=>!s.foldedIds.includes(id)), hiddenIds:[...s.foldedIds],
    foldOrder:[...s.foldOrder], recordedSequence:[...s.recordedSequence], replay:replayState(s), guidance:guidanceState(s), finalDemo:s.finalDemo?structuredClone(s.finalDemo):null,
    surfaces:{...s.surfaces}, groups:structuredClone(confirmedGroups(s)), sensorContacts:structuredClone(sensorContacts(s)), reading:s.reading, readingIds:[...s.readingIds],
    recollection:s.recollection, reflection:s.reflection, lastRevealedId:s.lastRevealedId,
    accepted:s.results.filter(r=>r.review==='accepted').map(r=>({kind:r.kind,text:r.editedText??r.output.summary,revision:r.snapshot.revision})).slice(-8),
    ideas:s.ideas, events:s.events.slice(-150).map(({id,...e})=>e), photos:s.photos.map(({data,...p})=>p),
    frontPhotoReviews:(s.photoDrafts??[]).filter(d=>d.commit).map(d=>({photoId:d.photoId,at:d.commit.at,source:d.commit.source,cells:d.commit.cells})) };
}
export function touch(s) { s.revision++; s.updatedAt=new Date().toISOString(); }
export function lockOriginal(s) { if (!s.original) s.original={at:new Date().toISOString(),question:s.question,fragments:structuredClone(s.fragments),ink:structuredClone(s.ink??{})}; }
function inkMetadata(ink={}){return Object.fromEntries(Object.entries(ink).map(([id,sides])=>[id,Object.fromEntries(Object.entries(sides).map(([side,v])=>[side,{strokes:v.strokes.length}]))]));}
export function updateInk(s,b){
  if(!b||typeof b!=='object')throw new InputError('Provide a panel drawing.');
  assertId(s,b.fragmentId);
  if(!['front','back'].includes(b.side))throw new InputError('Choose a paper side.');
  if(b.side==='front'&&s.original)throw new InputError('The original front is preserved. Write on the back, or start a new paper.');
  if(s.mode==='study'&&((b.side==='front'&&s.stage!=='S1')||(b.side==='back'&&s.stage!=='S4')))throw new InputError('Write on the front in S1 or on the back in S4.');
  if(!Array.isArray(b.strokes)||b.strokes.length>300)throw new InputError('Use at most 300 strokes per side.');
  const strokes=b.strokes.map(stroke=>{
    if(!stroke||!['#29352f','#315fbb','#b45b40'].includes(stroke.color)||!Number.isFinite(stroke.width)||stroke.width<1||stroke.width>12||!Array.isArray(stroke.points)||stroke.points.length<1||stroke.points.length>600)throw new InputError('Invalid pen stroke.');
    const points=stroke.points.map(p=>{if(!Array.isArray(p)||p.length!==2||p.some(n=>!Number.isFinite(n)||n<0||n>1))throw new InputError('Pen points must lie on the paper.');return [...p];});
    return {color:stroke.color,width:stroke.width,points};
  });
  let image='';
  if(strokes.length){
    if(typeof b.image!=='string'||b.image.length>700000||!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(b.image))throw new InputError('Provide the PNG of this drawing.');
    const bytes=Buffer.from(b.image.split(',')[1],'base64');
    if(!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new InputError('Invalid drawing image.');
    image=b.image;
  }
  s.ink??={};s.ink[b.fragmentId]??={};s.ink[b.fragmentId][b.side]={strokes,image};touch(s);
}
export function applyEvent(s, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new InputError('Event must be an object.');
  if (s.events.length>=10000) throw new InputError('This record has reached 10,000 events. Export it and begin a new record.');
  const eventId = body.eventId === undefined ? randomUUID() : text(body.eventId,'eventId',100);
  if (s.events.some(e=>e.id===eventId)) return {duplicate:true,trigger:false};
  let type=body.type;
  if (!['fold','unfold','angle','contact','separate','surface','reading','form'].includes(type)) throw new InputError('Unknown event type.');
  if (s.mode==='study' && !['S2','S4','S5'].includes(s.stage)) throw new InputError('Record folds in S2, unfolds in S4, or combinations in S5.');
  if (s.mode==='study' && s.stage==='S2' && !['fold','angle','surface','form'].includes(type)) throw new InputError('Stage S2 records folding only.');
  if (s.mode==='study' && s.stage==='S4' && !['unfold','angle','surface','reading','form'].includes(type)) throw new InputError('Stage S4 records unfolding and responses.');
  if(['fold','unfold','angle'].includes(type)&&paperCatalog[s.paper?.template]?.fixed?.includes(body.fragmentId))throw new InputError('This is the writable center of the sheet; choose a flap to fold.');
  if(type==='form'){
    if(s.paper?.template!=='fortune')throw new InputError('Pocket poses are only available on the fortune teller.');
    let angles;try{angles=fortuneAngles(body.pose);}catch(e){throw new InputError(e.message);}
    if(s.paper.pose===body.pose)return {duplicate:true,trigger:false};
    // Work on a copy so a failed study transition never leaves half a pose applied.
    const next=structuredClone(s);
    for(let i=0;i<8;i++)applyEvent(next,{type:'angle',fragmentId:`F${i+1}`,angle:angles[i],source:body.source??'paper-form',eventId:`${eventId.slice(0,80)}:${i}`});
    if(body.pose!=='flat')lockOriginal(next);
    if(body.pose==='pockets')next.foldedIds=[];
    next.paper.pose=body.pose;next.groups=[];next.reading='';next.readingIds=[];
    const event={id:eventId,at:new Date().toISOString(),type:'form',pose:body.pose,source:text(body.source??'manual','source',50)};
    next.events.push(event);touch(next);Object.assign(s,next);return {duplicate:false,trigger:true,semantic:true,event};
  }
  const event={id:eventId,at:new Date().toISOString(),type,source:text(body.source??'manual','source',50)};
  let semantic=true, trigger=true;
  if (['fold','unfold','angle','surface'].includes(type)) { assertId(s,body.fragmentId); event.fragmentId=body.fragmentId; }
  if (type==='angle') {
    if (typeof body.angle!=='number' || !Number.isFinite(body.angle) || body.angle<0 || body.angle>180) throw new InputError('Angle must be 0–180 degrees (180 = flat, 0 = closed).');
    event.angle=body.angle;
    const was=s.foldedIds.includes(body.fragmentId);
    type=body.angle<=35&&!was?'fold':body.angle>=145&&was?'unfold':null;
    if (type && s.mode==='study' && ((s.stage==='S2'&&type==='unfold')||(s.stage==='S4'&&type==='fold'))) throw new InputError('Angle transition is not allowed in this study stage.');
    if(body.direction!==undefined&&![1,-1].includes(body.direction))throw new InputError('Fold direction must be 1 or -1.');
    const direction=body.direction??s.directions?.[body.fragmentId]??1;
    if (!type && Math.abs((s.angles[body.fragmentId]??180)-body.angle)<2&&direction===(s.directions?.[body.fragmentId]??1)) return {duplicate:true,trigger:false};
    s.directions??={};s.directions[body.fragmentId]=direction;event.direction=direction;
    // Even a small movement invalidates a user-confirmed contact/reading.
    const hadContact=!!(s.groups.length||s.reading);s.groups=[];s.reading='';s.readingIds=[];
    s.angles[body.fragmentId]=body.angle; event.transition=type;
    semantic=Boolean(type)||hadContact; trigger=Boolean(type);
  }
  if (type==='fold' || type==='unfold') {
    const id=body.fragmentId, was=s.foldedIds.includes(id);
    if ((type==='fold')===was) return {duplicate:true,trigger:false};
    lockOriginal(s);
    if(body.type!=='angle')s.angles[id]=type==='fold'?0:180;
    if (type==='fold') {
      s.foldedIds.push(id); s.foldOrder.push(id);
      if (!s.sequenceLocked && (s.mode==='fold'||(s.mode==='study'&&s.stage==='S2'))) s.recordedSequence.push(id);
      if (s.mode==='replay') s.replaySequence.push(id);
    } else {
      s.foldedIds=s.foldedIds.filter(x=>x!==id); s.lastRevealedId=id;
      if (s.mode==='replay') { const last=s.replaySequence.lastIndexOf(id); if(last>=0)s.replaySequence.splice(last,1); }
    }
    // A physical change invalidates manually confirmed adjacency and partial readings.
    s.groups=[]; s.reading=''; s.readingIds=[];
    observeGuidance(s,{kind:'hinge',panelId:id,closed:type==='fold',previous:was,source:event.source});
  } else if (type==='contact') {
    const ids=cleanIds(s,body.fragmentIds,2); lockOriginal(s);
    if(s.groups.some(g=>g.length===ids.length&&g.every((id,i)=>id===ids[i]))) return {duplicate:true,trigger:false};
    s.groups.push(ids); event.fragmentIds=ids;
  } else if (type==='separate') { s.groups=[]; event.fragmentIds=[]; }
  else if (type==='surface') {
    if(!['front','back'].includes(body.side))throw new InputError('side must be front or back.');
    s.surfaces[body.fragmentId]=body.side; event.side=body.side;
  } else if (type==='reading') {
    const reading=text(body.text??'','reading',2000);
    const ids=cleanIds(s,body.fragmentIds??[],reading?1:0);
    s.reading=reading; s.readingIds=ids; event.text=reading; event.fragmentIds=ids;
  }
  if(s.paper?.template==='fortune'&&['fold','unfold','angle'].includes(body.type))s.paper.pose=s.fragments.every(f=>(s.angles[f.id]??180)===180)?'flat':'custom';
  s.events.push(event); if(semantic)touch(s);
  return {duplicate:false,trigger,semantic,event};
}
export function updateSession(s,b) {
  if (!b || typeof b!=='object'||Array.isArray(b))throw new InputError('Update must be an object.');
  if(b.revision!==undefined&&b.revision!==s.revision)throw new InputError('The record changed. Reload before saving.',409);
  // The caller applies this to a copy, so validation failures never partially mutate the live record.
  if(b.title!==undefined)s.title=text(b.title,'title',150);
  if(b.question!==undefined){if(s.original&&b.question!==s.question)throw new InputError('The original question is locked. Start a new record to change it.');s.question=text(b.question,'question',1000);}
  if(b.fragments!==undefined){
    const fs=cleanFragments(b.fragments);
    if(s.original && (fs.length!==s.fragments.length||fs.some((f,i)=>f.id!==s.fragments[i].id||f.front!==s.fragments[i].front)))throw new InputError('Original front notes and panel IDs are locked after folding.');
    if(s.mode==='study'&&s.stage!=='S4'&&fs.some(f=>f.back!==(s.fragments.find(x=>x.id===f.id)?.back??'')))throw new InputError('Write back responses in Stage S4.');
    try{validatePaperPanels(s.paper?.template??(fs.length===4?'diagonal':'accordion'),fs);}catch(e){throw new InputError(e.message);}
    s.fragments=fs;
    s.surfaces=Object.fromEntries(fs.map(f=>[f.id,s.surfaces[f.id]??'front']));
  }
  for(const k of ['recollection','reflection'])if(b[k]!==undefined)s[k]=text(b[k],k,4000);
  if(b.mode!==undefined){
    if(!MODES.includes(b.mode))throw new InputError('Unknown mode.');
    if(s.mode==='study'&&b.mode!=='study')throw new InputError('Keep this study record separate; create a live record to try other modes.');
    if(b.mode==='study'&&s.mode!=='study')throw new InputError('Create a new study record to preserve the study protocol.');
    if(s.mode==='fold'&&b.mode!=='fold'&&(s.recordedSequence.length||s.guidanceRecording?.actions.length))s.sequenceLocked=true;
    if(s.guidance){s.guidanceHistory??=[];if(s.guidanceHistory.length>=100)throw new InputError('Export before starting more guide attempts.');s.guidanceHistory.push(structuredClone(s.guidance));delete s.guidance;}
    s.mode=b.mode;
    if(b.mode==='replay'){
      if(!s.recordedSequence.length)throw new InputError('Record a fold sequence first.');
      if(s.paper?.template==='fortune')s.paper.pose='flat';
      s.foldedIds=[];s.angles=Object.fromEntries(s.fragments.map(f=>[f.id,180]));s.foldOrder=[];s.replaySequence=[];s.groups=[];s.reading='';s.readingIds=[];
    }
  }
  if(b.autoAi!==undefined){if(typeof b.autoAi!=='boolean')throw new InputError('autoAi must be boolean.');s.autoAi=b.autoAi&&s.mode!=='study';}
  if(b.stage!==undefined){
    if(s.mode!=='study'||STAGES.indexOf(b.stage)!==STAGES.indexOf(s.stage)+1)throw new InputError('Advance one study stage at a time.');
    if(s.stage==='S1') { if(!s.question.trim()||(!s.fragments.some(f=>f.front.trim())&&!Object.values(s.ink??{}).some(sides=>sides.front?.strokes.length)))throw new InputError('Write your question and front notes first.');lockOriginal(s); }
    if(b.stage==='WAIT'){s.study.waitStartedAt=new Date().toISOString();s.sequenceLocked=true;}
    if(s.stage==='WAIT'&&Date.now()-Date.parse(s.study.waitStartedAt)<2*86400000){
      if(b.skipWait!==true)throw new InputError('Wait at least two days, or explicitly record an early continuation.',409);
      s.study.deviations.push({at:new Date().toISOString(),reason:'Continued before the two-day waiting period ended.'});
    }
    if(b.stage==='S4')s.surfaces=Object.fromEntries(s.fragments.map(f=>[f.id,'back']));
    s.stage=b.stage;
  }
  // Turning automation on/off changes execution policy, not the paper evidence.
  if(Object.keys(b).every(k=>['autoAi','revision'].includes(k)))s.updatedAt=new Date().toISOString();
  else touch(s);
}
export function allowedAi(s,kind) {
  if(!['abstract','compare','cue','combine','reflect','study','chat'].includes(kind))throw new InputError('Unknown AI function.');
  if(s.mode==='study'&&!((s.stage==='S6'&&kind==='study')||(s.stage==='S7'&&kind==='chat')))throw new InputError('AI is available only in Stage S6 (analysis) and S7 (chatbot).',409);
  if(!hasSourceInk(s.paper?.template)&&!s.fragments.some(f=>f.front.trim()||f.back.trim())&&!Object.values(s.ink??{}).some(sides=>Object.values(sides).some(v=>v.strokes.length)))throw new InputError('Write or draw on at least one panel before asking AI.');
  if(kind==='cue'&&!s.recordedSequence.length&&!guidanceState(s))throw new InputError('Record an original folding sequence first.');
  if(kind==='combine'&&!confirmedGroups(s).length&&s.readingIds.length<2)throw new InputError('Confirm a pair or group of panels before asking for a new connection.');
}
export function autoKind(s) {
  if(!s.autoAi||s.mode==='study')return null;
  if(s.finalDemo?.preset==='reexperience'&&s.mode!=='replay')return null;
  if(s.mode==='fold')return 'abstract';
  if(s.mode==='revisit')return 'compare';
  if(s.mode==='replay')return 'cue';
  if(s.mode==='combine'&&(confirmedGroups(s).length||s.readingIds.length>=2))return 'combine';
  return null;
}

// Geometry correction changes which inner faces are exposed. Keep prior results
// as historical evidence, but never label their earlier calibration as current.
export function upgradeFortuneRig(s){
 if(s.paper?.template!=='fortune'||s.paper.rigVersion===2)return false;
 s.paper.rigVersion=2;
 if(['flat','pockets','open-x','open-y'].includes(s.paper.pose)){
  const angles=fortuneAngles(s.paper.pose);s.angles=Object.fromEntries(angles.map((v,i)=>['F'+(i+1),v]));
  s.foldedIds=s.paper.pose==='pockets'?[]:s.fragments.filter((f,i)=>angles[i]<=35).map(f=>f.id);
 }
 s.groups=[];s.reading='';s.readingIds=[];s.results.forEach(r=>r.stale=true);touch(s);return true;
}

// Preserve a full pre-correction record before replacing the incorrect cut topology.
export function upgradeEleanorGeometry(s){
 if(s.paper?.template!=='eleanor-original'||s.paper.geometryVersion===2)return false;
 s.geometryArchive=structuredClone({...s,geometryArchive:undefined});
 s.paper.geometryVersion=2;
 for(let n=6;n<=9;n++)if(!s.fragments.some(f=>f.id==='F'+n))s.fragments.push({id:'F'+n,front:'',back:''});
 s.angles=Object.fromEntries(s.fragments.map(f=>[f.id,180]));
 s.directions=Object.fromEntries(s.fragments.map(f=>[f.id,1]));
 s.surfaces={...Object.fromEntries(s.fragments.map(f=>[f.id,'front'])),...s.surfaces};
 s.groups=[];s.reading='';s.readingIds=[];s.foldedIds=[];s.foldOrder=[];s.recordedSequence=[];s.replaySequence=[];s.sequenceLocked=false;
 s.results.forEach(r=>r.stale=true);touch(s);return true;
}
