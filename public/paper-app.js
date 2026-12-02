import {finalPresets,finalPreset} from './final-presets.js';
import {watchRecord} from './record-sync.js';
import {sourceFor} from './source-artwork.js';
import {loadSourceTextures} from './source-textures.js';
import {actorActivity} from './activity.js';
import {scenarios} from './scenarios.js';
import {Playback} from './playback.js';
import {PaperScene,inkImage} from './paper-scene.js';
import {modelNames,paperModel,bounds} from './paper-models.js';
import {paperCatalog,prototypeTemplates,hasSourceInk} from './paper-catalog.js';
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={play:'M7 4l14 8-14 8z',folder:'M3 7h7l2 2h9v11H3z M3 7V4h7l2 3',plus:'M12 5v14M5 12h14',more:'M5 12h.01M12 12h.01M19 12h.01',orbit:'M4 12c0-5 16-5 16 0s-16 5-16 0 M12 3c-5 0-5 18 0 18s5-18 0-18',type:'M4 5h16M12 5v15M8 20h8',pen:'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',fold:'M3 5h18v14H3zM3 5l10 7L21 5M13 12v7',connect:'M8 8h-2a4 4 0 0 0 0 8h4M16 8h2a4 4 0 0 1 0 8h-4M8 12h8',top:'M4 4h16v16H4zM4 4l8 8 8-8M12 12v8',flip:'M4 8c3-5 13-5 16 0M20 4v4h-4M20 16c-3 5-13 5-16 0M4 20v-4h4',reset:'M4 9a8 8 0 1 1 0 6M4 4v5h5',undo:'M4 9h10a6 6 0 0 1 0 12M4 9l5-5M4 9l5 5',spark:'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z',download:'M12 3v12M7 10l5 5 5-5M4 16v5h16v-5',camera:'M3 7h5l2-3h4l2 3h5v14H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0'};
function icon(name){return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]??paths.spark}"/></svg>`;}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
let state,scene,stream,provider,selected='F1',side='front',tool='move',chosen=new Set(),chosenSides=new Map(),queue=Promise.resolve(),template='eleanor',toastTimer,writeRevision,writeId,writeSide,flip=false,editingResultId,aiSignature='',recordGeneration=0,player=null,story=null,playbackPhase='',scenarioGeneration=0;
const playbackActive=()=>!!player?.active;
let manualActivity=null,manualActivityTimer,scenarioAction=null,transportReady=true;
function showHuman(title,detail='',duration=1800){manualActivity={title,detail};clearTimeout(manualActivityTimer);renderActors();manualActivityTimer=setTimeout(()=>{manualActivity=null;renderActors();},duration);}
function renderActors(){
 const latest=state?.results?.at(-1),result=latest?{...latest,stale:latest.stale||latest.snapshot.revision!==state.revision}:null;
 const actors=actorActivity({ai:state?.ai,connected:!!provider?.connected,transportReady,result,manual:manualActivity,playback:player?.status,action:scenarioAction});
 for(const [key,value] of Object.entries(actors)){const el=$(key+'-actor');el.dataset.state=value.state;el.querySelector('.actor-label').textContent=value.label;el.querySelector('.actor-status').textContent=value.status;el.querySelector('.actor-detail').textContent=value.detail;}
}
function trackHumanInput(){
 // Capture at the container so paper gestures that stop propagation still report activity.
 $('scene').addEventListener('pointerdown',e=>{if(e.button!==0||playbackActive()||!scene)return;const hit=scene.pick(e);if(!hit)return;const {id,side:which}=hit.object.userData;
  if(tool==='pen'&&canWrite(id,which))showHuman('Drawing',id+' · '+which,6000);
  if(tool==='fold'&&canEvent('angle')&&!scene.nodes.get(id)?.fixed)showHuman('Folding',id+' · move along the crease',6000);
  if(tool==='connect')showHuman('Choosing fragments',id+' · connect thoughts');
 },true);
 $('scene').addEventListener('pointermove',e=>{if(!e.buttons||playbackActive()||!scene.gesture)return;showHuman(scene.gesture.stroke?'Drawing':'Folding',scene.gesture.id+' · on the paper',1800);},true);
 scene.controls.addEventListener('start',()=>showHuman('Looking around','Rotate or zoom the paper',6000));
 scene.controls.addEventListener('end',()=>{if(manualActivity?.title==='Looking around')showHuman('Looking around','Rotate or zoom the paper');});
 document.addEventListener('click',e=>{if(playbackActive())return;const el=e.target.closest('button');if(!el)return;
  if(el.matches('[data-orbit],#top-view,#flip-view,#reset-view,#zoom-in,#zoom-out'))showHuman('Looking around','Inspect the paper from another angle');
  if(el.matches('#unfold-all,#fold-selected,#fold-direction,[data-shape]'))showHuman('Folding','Change which thoughts are visible');
  if(el.matches('#join'))showHuman('Connecting thoughts',[...chosen].join(' + '));
  if(el.matches('[data-review],#edit-ai,#save-ai-edit'))showHuman('Reviewing AI','You choose what to keep');
  if(el.matches('#save-idea'))showHuman('Keeping an idea','Your own thought, saved separately');
  if(el.matches('#ask-ai,#next-question'))showHuman('Inviting AI','Sending this arrangement for a reading');
 },true);
 for(const id of ['idea-text','edit-ai-text','question-text'])$(id).addEventListener('input',()=>showHuman('Writing',id==='edit-ai-text'?'Making the reading your own':'A thought in your own words'));
}

const kind={fold:'abstract',revisit:'compare',replay:'cue',combine:'combine',study:'study'};
async function api(path,method='GET',body,headers={},signal){const r=await fetch(path,{method,signal,headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});const d=await r.json();if(!r.ok)throw new Error(d.message??'The request could not be completed.');return d;}
const base=()=>'/api/studio/records/'+state.id;
function toast(message,error=false){$('toast').textContent=message;$('toast').hidden=false;$('toast').classList.toggle('error',error);clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,error?9000:4500);}
function work(fn){$('save-state').textContent='Saving…';const p=queue.then(fn);queue=p.catch(e=>{toast(e.message,true);const dialog=document.querySelector('dialog[open]');if(dialog){let warning=dialog.querySelector('.dialog-error');if(!warning){warning=document.createElement('p');warning.className='dialog-error muted';warning.setAttribute('role','alert');dialog.append(warning);}warning.textContent=e.message;}$('save-state').textContent='Not saved';if(state)scene?.update(state,selected,chosen);}).then(()=>{if($('save-state').textContent!=='Not saved')$('save-state').textContent='Saved';});return queue;}
function setState(s){if(state&&s.id!==state.id)return;state=s;render();}
async function patch(body){const s=await api(base(),'PATCH',{revision:state.revision,...body});setState(s);return s;}
async function beginGuide(direction){setState(await api(base()+'/guidance','POST',{direction},{'X-Fold-Token':state.eventToken}));setTool('fold');}
async function emit(event){const d=await api(base()+'/events','POST',{eventId:crypto.randomUUID(),source:'paper-3d',...event},{'X-Fold-Token':state.eventToken});setState(d.record);return d.receipt;}
function canEvent(type){return state&&(state.mode!=='study'||(state.stage==='S2'&&['fold','angle','surface'].includes(type))||(state.stage==='S4'&&['unfold','angle','surface','reading'].includes(type))||state.stage==='S5');}
function canWrite(id,which){return state&&(which!=='front'||!state.original)&&(state.mode!=='study'||(which==='front'&&state.stage==='S1')||(which==='back'&&state.stage==='S4'));}
function writeBlocked(){toast(state.original?'The front keeps your original thought. Flip to the back to add a new one, or start a new paper.':'Writing is not available at this study stage.',true);}
function select(id,which=side,edit=false){selected=id;side=which;if(tool==='connect'){if(chosen.has(id)){chosen.delete(id);chosenSides.delete(id);}else{chosen.add(id);chosenSides.set(id,which);}}render();if(edit)openWriter(id,which);}
function setTool(value){tool=value;scene.setTool(tool);document.querySelectorAll('[data-tool]').forEach(b=>{b.classList.toggle('active',b.dataset.tool===tool);b.setAttribute('aria-pressed',b.dataset.tool===tool);});$('pen-tools').hidden=tool!=='pen';if(tool!=='write')$('write-popover').hidden=true;render();}
async function angleEvent(id,angle,direction){
 if(paperCatalog[state.paper?.template]?.fixed?.includes(id))throw new Error('Choose a flap to fold; this is the writable center.');
 if(!canEvent('angle'))throw new Error('Folding is paused in this study stage. Open Study & details to continue.');
 await emit({type:'angle',fragmentId:id,angle,direction:direction??state.directions?.[id]??scene.nodes.get(id).direction});
}
function liveAngle(id,a){if(!playbackActive())showHuman(a===180?'Unfolding':'Folding',id+' · '+a+'°');if(id===selected){$('fold-angle').value=a;$('angle-value').textContent=a+'°';}}
function initScene(){
 try{scene=new PaperScene($('scene'),{
 select:(id,which,edit)=>{if(!playbackActive())select(id,which,edit);},
 canInteract:(action,id,which)=>!playbackActive()&&(action==='pen'?canWrite(id,which):canEvent('angle')),
 blocked:action=>action==='pen'?writeBlocked():toast('Folding is paused in this study stage.',true),
 previewAngle:liveAngle,
 angle:(id,a,d)=>work(()=>angleEvent(id,a,d)),
 ink:(id,which,stroke)=>work(async()=>{const strokes=[...(state.ink?.[id]?.[which]?.strokes??[]),stroke];setState(await api(base()+'/ink','POST',{fragmentId:id,side:which,strokes,image:inkImage(strokes),revision:state.revision}));if(canEvent('surface')&&state.surfaces[id]!==which)await emit({type:'surface',fragmentId:id,side:which});})
 });trackHumanInput();$('loading').hidden=true;}
 catch(e){$('loading').innerHTML='3D needs WebGL in your browser. <a href="/advanced.html">Open the accessible panel studio</a>';throw e;}
}
async function openRecord(id){
 if(player&&state?.id!==id){player.stop();player=null;playbackPhase='';}
 const generation=++recordGeneration;manualActivity=null;clearTimeout(manualActivityTimer);transportReady=true;stream?.close();scene.cancel();$('write-popover').hidden=true;chosen.clear();chosenSides.clear();const s=await api('/api/studio/records/'+id);if(generation!==recordGeneration)return;
 state=s;selected=s.fragments[0].id;side=s.surfaces[selected]??'front';aiSignature='';localStorage.setItem('foldable-thinking-record',id);history.replaceState(null,'','#'+id);render();for(const n of scene.nodes.values())n.angle=n.target;scene.view('perspective');
 stream=watchRecord(base(),{getState:()=>state,onRecord:s=>{if(generation===recordGeneration)setState(s);},onConnection:ready=>{if(generation!==recordGeneration)return;transportReady=ready;renderActors();}});
}
function render(){
 if(!state)return;const highlights=new Set(chosen);if(tool!=='connect')for(const contact of state.activeSensorContacts??[])for(const panel of contact.panels)highlights.add(panel.panelId);$('read-source').hidden=!hasSourceInk(state.paper?.template);scene.update(state,selected,highlights);$('record-name').textContent=state.title;
 const pattern=state.paper?.template??(state.fragments.length===4?'diagonal':'accordion');$('template-name').textContent=modelNames[pattern];
 $('question-button').textContent=state.question||'What are you thinking about?';$('question-button').title=state.question||'Add your open question';
 $('advanced').href='/advanced.html#'+state.id;$('project-link').href='/project.html#'+state.id;$('project-settings').href='/project.html#'+state.id;$('input-link').href='/inputs.html#'+state.id;$('photo-link').href='/photo.html#'+state.id;$('history-link').href='/advanced.html#'+state.id;
 $('panel-strip').innerHTML=state.fragments.map(f=>`<button data-panel="${f.id}" class="${f.id===selected?'active':''} ${highlights.has(f.id)?'chosen':''}" aria-label="Select panel ${f.id}" aria-pressed="${f.id===selected}">${f.id}${state.foldedIds.includes(f.id)?'<span class="folded-indicator"></span>':''}</button>`).join('');
 $('selected-label').textContent=selected;$('selection-bar').hidden=tool==='connect';$('connect-bar').hidden=tool!=='connect';$('connect-count').textContent=chosen.size?Array.from(chosen).join(' + '):'Choose two panels';$('join').disabled=chosen.size<2||!canEvent('contact');
 const a=state.angles[selected]??(state.foldedIds.includes(selected)?0:180);$('fold-angle').value=a;$('angle-value').textContent=a+'°';$('fold-angle').disabled=!canEvent('angle');$('fold-selected').textContent=a<90?'Unfold':'Fold';$('fold-selected').disabled=!canEvent(a<90?'unfold':'fold');$('fold-direction').disabled=!canEvent('angle');
 const fixed=scene.nodes.get(selected)?.fixed;$('fold-angle').disabled||=fixed;$('fold-selected').disabled||=fixed;$('fold-direction').disabled||=fixed;$('fold-direction').hidden=pattern==='fortune';
 renderShapeActions(pattern);
 $('fold-direction').title=(state.directions?.[selected]??scene.nodes.get(selected).direction)===1?'Fold to the other side':'Fold toward the front';
 const hints={move:'Drag to rotate · Scroll to zoom',write:'Click a panel to leave a thought',pen:'Draw directly on the paper · Drag empty space to rotate',fold:'Click to fold · Drag up to close, down to open',connect:'Choose the panels you want to think about together'};
 $('context-hint').textContent=playbackActive()?(playbackPhase||'Drag empty space to look around'):state.mode==='study'?`Study ${state.stage} · ${hints[tool]}`:hints[tool];
 renderFinalMode();renderGuide();$('mode').value=state.mode;$('mode').disabled=state.mode==='study';$('toggle-ai').setAttribute('aria-pressed',state.autoAi);$('toggle-ai').disabled=state.mode==='study';$('auto-label').textContent=playbackActive()?'Guided':state.mode==='study'?'Study':state.autoAi?'Auto':'Paused';
 $('unfold-all').disabled=!canEvent('unfold')||!state.fragments.some(f=>(state.angles[f.id]??180)<180);
 let matched=0;while(state.replaySequence[matched]&&state.replaySequence[matched]===state.recordedSequence[matched])matched++;
 $('sequence').innerHTML=state.recordedSequence.length?state.recordedSequence.map((id,i)=>`<span class="${state.mode==='replay'&&i<matched?'replayed':''}">${id}</span>`).join(''):'<small>Your first fold starts a path.</small>';
 if(state.mode==='replay'&&matched<state.replaySequence.length)$('sequence').innerHTML+='<span class="wrong">Different path</span>';
 const busy=state.ai.status==='running',hasWords=hasSourceInk(pattern)||state.fragments.some(f=>f.front||f.back)||Object.values(state.ink??{}).some(s=>Object.values(s).some(i=>i.strokes.length));
 $('ask-ai').disabled=busy||!provider?.connected||!hasWords||(state.mode==='combine'&&!state.groups.length&&!state.activeSensorContacts?.length)||(state.mode==='study'&&state.stage!=='S6')||(state.finalDemo?.preset==='reexperience'&&!state.guideView);$('next-question').disabled=busy||state.mode==='study'||!provider?.connected||!hasWords;
 document.body.classList.toggle('ai-operating',busy);
 $('context-hint').classList.toggle('ai-message',busy||(playbackActive()&&['AI is reading this paper…','AI response ready','Read the live interpretation'].includes(playbackPhase)));
 if(busy)$('context-hint').textContent='AI · Reading this arrangement…';
 $('ai-status').classList.toggle('loading',busy);
 $('ai-status').textContent=busy?'Reading your paper…':state.ai.status==='error'?state.ai.error:state.mode==='study'?'AI joins at Stage S6.':!provider?.connected?'AI connection unavailable. Your paper still works.':'';
 const r=state.results.at(-1),signature=JSON.stringify([r?.id,r?.review,r?.editedText,r?.stale,state.revision,state.mode,playbackActive()]);
 $('ai-content').classList.toggle('has-result',!!r);
 $('ai-content').setAttribute('aria-busy',String(busy));
 if(signature!==aiSignature){aiSignature=signature;renderAI(r);}
 $('idea-preview').innerHTML=state.ideas.length?`<p>${esc(state.ideas.at(-1).text)}</p>`:'';
 renderPlayback();renderActors();
}
function renderAI(r){
 if(!r&&playbackActive()){$('ai-content').innerHTML='<p class="muted">A live AI reading will appear here.</p>';return;}
 if(!r){const original=hasSourceInk(state.paper?.template);$('ai-content').innerHTML=`<div class="ai-placeholder">${icon('fold')}<h2>${original?'An original thought.<br>A different reading.':'A little space<br>for a new thought.'}</h2><p>${original?'Explore the original notes, make a fold, then invite AI to read this arrangement.':'Write on your paper, then make a fold. A different reading begins here.'}</p></div>`;return;}
 const o=r.output,old=r.stale||r.snapshot.revision!==state.revision;
 const points=items=>items.map(p=>`<p>${esc(p.text)}<br>${p.source_ids.map(id=>`<button class="source-chip" data-source="${id}">${id}</button>`).join('')}</p>`).join('');
 $('ai-content').innerHTML=`<div class="ai-kind">${esc(r.kind)}${old?' · earlier arrangement':r.review==='accepted'?' · kept':r.review==='declined'?' · passed':''}</div><p class="ai-summary">${esc(r.editedText??o.summary)}</p><p class="ai-question">${esc(o.question)}</p><details class="ai-details"><summary>Explore this reading</summary><h3>What the paper shows</h3>${points(o.observations)}<h3>Possible directions</h3>${points(o.suggestions)}<p class="muted">${esc(o.uncertainty)}</p><p class="muted">${esc(r.meta.model)} · ${new Date(r.at).toLocaleTimeString()}</p></details><div class="ai-reviews"><button data-review="accepted" ${old?'disabled':''}>${r.review==='accepted'?'Kept':'Keep'}</button><button id="edit-ai" ${old?'disabled':''}>Edit</button><button data-review="declined">Pass</button></div>`;
}
function openWriter(id,which){writeId=id;writeSide=which;writeRevision=state.revision;const f=state.fragments.find(f=>f.id===id);$('write-label').textContent=`Write on ${id}`;$('note-text').value=f[which];$('note-text').disabled=!canWrite(id,which);$('save-note').disabled=!canWrite(id,which);$('write-lock').hidden=canWrite(id,which);$('write-lock').textContent=state.original&&which==='front'?'Your original stays here. Add your new thought on the back.':'Writing is paused at this study stage.';document.querySelectorAll('[data-write-side]').forEach(b=>b.classList.toggle('active',b.dataset.writeSide===which));$('note-count').textContent=f[which].length+' / 2000';$('write-popover').hidden=false;if(canWrite(id,which))setTimeout(()=>$('note-text').focus(),50);}
async function ask(which){await queue;try{await api(base()+'/ai/'+which,'POST',{});}catch(e){toast(e.message,true);}}
async function listRecords(){const rs=await api('/api/studio/records');$('records').innerHTML=rs.map(r=>`<button data-record="${r.id}"><span>${esc(r.title)}</span><small>${new Date(r.updatedAt).toLocaleDateString()}</small></button>`).join('');$('library-dialog').showModal();}
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));
$('panel-strip').onclick=e=>{const b=e.target.closest('[data-panel]');if(b)select(b.dataset.panel,side,tool==='write');};
$('write-selected').onclick=()=>{setTool('write');openWriter(selected,side);};
$('fold-selected').onclick=()=>{const id=selected,a=state.angles[id]??180;work(()=>angleEvent(id,a<90?180:0));};
$('fold-angle').oninput=e=>{showHuman('Folding',selected+' · '+e.target.value+'°');scene.preview(selected,Number(e.target.value));$('angle-value').textContent=e.target.value+'°';};
$('fold-angle').onchange=e=>{const id=selected,a=Number(e.target.value);work(()=>angleEvent(id,a));};
$('fold-direction').onclick=()=>{const id=selected;work(()=>angleEvent(id,state.angles[id]??180,-scene.nodes.get(id).direction));};
$('unfold-all').onclick=()=>work(async()=>{if(state.paper?.template==='fortune')return emit({type:'form',pose:'flat'});for(const f of [...state.fragments].reverse())if((state.angles[f.id]??180)<180)await angleEvent(f.id,180);});
$('top-view').onclick=()=>{scene.view('top');flip=false;side='front';};$('flip-view').onclick=()=>{flip=!flip;side=flip?'back':'front';scene.view(flip?'back':'top');if(tool==='write'&&!$('write-popover').hidden)openWriter(selected,side);};$('reset-view').onclick=()=>{scene.view('perspective');flip=false;};
const orbits={up:[0,-.25],down:[0,.25],left:[-.3,0],right:[.3,0]};document.querySelectorAll('[data-orbit]').forEach(b=>b.onclick=()=>scene.orbit(...orbits[b.dataset.orbit]));$('zoom-in').onclick=()=>scene.zoom(.85);$('zoom-out').onclick=()=>scene.zoom(1.18);
$('close-write').onclick=()=>$('write-popover').hidden=true;
document.querySelectorAll('[data-write-side]').forEach(b=>b.onclick=()=>{side=b.dataset.writeSide;openWriter(writeId,side);scene.view(side==='back'?'back':'top');flip=side==='back';});
$('note-text').oninput=()=>{showHuman('Writing',writeId+' · '+writeSide);$('note-count').textContent=$('note-text').value.length+' / 2000';};
$('save-note').onclick=()=>{showHuman('Writing on paper',writeId+' · '+writeSide);const id=writeId,which=writeSide,value=$('note-text').value,revision=writeRevision;work(async()=>{
 const fragments=state.fragments.map(f=>f.id===id?{...f,[which]:value}:f);setState(await api(base(),'PATCH',{revision,fragments}));
 if(canEvent('surface')&&state.surfaces[id]!==which)await emit({type:'surface',fragmentId:id,side:which});$('write-popover').hidden=true;toast('Your thought is on the paper.');
 });};
document.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>{scene.penColor=b.dataset.color;document.querySelectorAll('[data-color]').forEach(x=>x.classList.toggle('active',x===b));});
$('undo-ink').onclick=()=>{const id=selected,which=side;work(async()=>{if(!canWrite(id,which))return writeBlocked();const strokes=(state.ink?.[id]?.[which]?.strokes??[]).slice(0,-1);setState(await api(base()+'/ink','POST',{fragmentId:id,side:which,strokes,image:strokes.length?inkImage(strokes):'',revision:state.revision}));});};
$('join').onclick=()=>{const ids=[...chosen];work(async()=>{if(state.mode!=='study'&&state.mode!=='combine')await patch({mode:'combine'});for(const id of ids){const which=chosenSides.get(id)??state.surfaces[id];if(state.surfaces[id]!==which)await emit({type:'surface',fragmentId:id,side:which});}await emit({type:'contact',fragmentIds:ids});toast('These thoughts are connected.');});};$('clear-selection').onclick=()=>{chosen.clear();chosenSides.clear();render();if(state.groups.length&&canEvent('separate'))work(()=>emit({type:'separate'}));};
$('mode').onchange=e=>{const mode=e.target.value;work(async()=>{if(mode==='replay')await beginGuide('refold');else await patch({mode});if(mode==='combine')setTool('connect');else if(mode==='revisit'){setTool('move');toast('Unfold a panel, then write your present thought on its back.');}else if(mode==='replay'){setTool('fold');toast('Prepare the starting state, then follow one action at a time.');}});};
function renderFinalMode(){
 const preset=finalPreset(state.finalDemo?.preset),show=!!preset&&!playbackActive();$('final-panel').hidden=!show;
 $('mode').closest('.mode-picker').hidden=!!preset;
 if(!show)return;
 $('final-photo-link').href='/photo.html#'+state.id;$('final-photo-link').hidden=!!state.original;
 $('final-mode-number').textContent='MODE '+preset.number;$('final-mode-title').textContent=preset.title;$('final-mode-purpose').textContent=preset.summary;$('final-mode-ai').textContent=preset.ai;
 const written=state.fragments.some(f=>f.front||f.back)||Object.values(state.ink??{}).some(sides=>Object.values(sides).some(v=>v.strokes.length));
 if(!written)$('final-mode-purpose').textContent='Write, draw or import a front photo, then try the example inputs.';
 $('final-contact-label').hidden=preset.id!=='creativity';$('final-contact-label').textContent=state.activeSensorContacts?.length?state.activeSensorContacts.map(c=>c.panels.map(p=>p.panelId+' '+p.side).join(' + ')+' · '+c.source).join(' / '):'No active contact';
 $('final-provenance').textContent=`${state.finalDemo.geometry}. Input buttons are synthetic examples, not sensor measurements. Notes: ${state.finalDemo.notes}. AI is optional and uses the configured live provider.`;
 const markup=preset.actions.map(a=>`<button data-final-input="${a.id}" title="${esc(a.hint)}" ${!written||(a.type==='record'&&(state.sequenceLocked||state.guidanceRecording?.actions.length))?'disabled':''}>${esc(a.label)}</button>`).join('');
 if($('final-input-actions').innerHTML!==markup)$('final-input-actions').innerHTML=markup;
}
function finalIllustration(id){
 const cells=Array.from({length:12},(_,i)=>`<rect x="${12+(i%4)*37}" y="${12+Math.floor(i/4)*29}" width="33" height="25" rx="3" fill="${id==='abstraction'&&[1,3,7].includes(i)?'#8a6ba1':'#e7dfe9'}" opacity="${id==='abstraction'&&[1,3,7].includes(i)?'.32':'.85'}"/>`).join('');
 const route=id==='reexperience'?'<path d="M65 24H102V53" stroke="#78519a" stroke-width="3" fill="none"/><circle cx="65" cy="24" r="5" fill="#78519a"/><circle cx="102" cy="24" r="5" fill="#78519a"/><circle cx="102" cy="53" r="5" fill="#78519a"/>':id==='creativity'?'<path d="M65 24Q135 15 102 53" stroke="#78519a" stroke-width="3" fill="none"/><circle cx="65" cy="24" r="6" fill="#78519a"/><circle cx="102" cy="53" r="6" fill="#78519a"/>':'';
 return `<svg class="final-diagram" viewBox="0 0 168 106" aria-hidden="true">${cells}${route}</svg>`;
}
$('final-mode-cards').innerHTML=finalPresets.map(p=>`<button class="final-mode-card" data-final-preset="${p.id}"><span class="final-number">${p.number}</span>${finalIllustration(p.id)}<strong>${esc(p.title)}</strong><span>${esc(p.summary)}</span><b>Open this mode →</b></button>`).join('');
function showFinalModes(){if(playbackActive())stopPlayback();$('final-dialog').showModal();}
$('final-modes').onclick=showFinalModes;$('change-final-mode').onclick=showFinalModes;
$('final-mode-cards').onclick=e=>{const b=e.target.closest('[data-final-preset]');if(!b)return;const notes=document.querySelector('[name="final-notes"]:checked').value;work(async()=>{
 const s=await api('/api/studio/records','POST',{finalDemo:{preset:b.dataset.finalPreset,notes}});
 $('final-dialog').close();await openRecord(s.id);setTool(notes==='blank'?'write':'fold');toast('Unfolded 4×3 paper · provisional model. Input buttons are synthetic.');
});};
$('final-input-actions').onclick=e=>{const b=e.target.closest('[data-final-input]');if(!b)return;work(async()=>{setState(await api(base()+'/final-input','POST',{action:b.dataset.finalInput},{'X-Fold-Token':state.eventToken}));const guide=finalPreset(state.finalDemo.preset).actions.find(a=>a.id===b.dataset.finalInput)?.type==='guide';showHuman(guide?'Guide selected':'Example input',b.textContent);toast(guide?'Follow the next action yourself. Ask AI for an optional cue.':'Synthetic input applied. Ask AI when you are ready.');});};
function renderGuide(){
 const g=state.guideView;$('guide-panel').hidden=!g||playbackActive();if(!g)return;
 $('guide-progress').textContent=`${g.index} / ${g.total}`;
 $('guide-panel').dataset.phase=g.phase;
 $('guide-action').textContent=g.complete?'Path complete':`${g.waitingForReading?'Confirm with a fresh reading: ':''}${g.nextAction?.label??'Waiting'}`;
 $('guide-detail').textContent=g.detail;
 $('guide-evidence').textContent=g.evidence+(g.nextAction?.source?' Input: '+g.nextAction.source+'.':'');
 document.querySelectorAll('[data-guide]').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.guide===g.direction);b.disabled=playbackActive();});
 $('guide-select').hidden=!g.nextAction?.panelId||g.nextAction?.kind==='contact';
 $('guide-sensors').hidden=g.nextAction?.kind!=='contact';$('guide-sensors').href='/inputs.html#'+state.id;
}
document.querySelectorAll('[data-guide]').forEach(b=>b.onclick=()=>work(()=>beginGuide(b.dataset.guide)));
$('guide-select').onclick=()=>{const id=state.guideView?.nextAction?.panelId;if(id){select(id);setTool('fold');}};
$('toggle-ai').onclick=()=>work(()=>patch({autoAi:!state.autoAi}));$('ask-ai').onclick=()=>ask(kind[state.mode]);$('next-question').onclick=()=>ask('reflect');
$('ai-content').onclick=e=>{const b=e.target.closest('button');if(!b)return;const r=state.results.at(-1);if(b.dataset.source){selected=b.dataset.source;render();toast(`${selected}: ${r.snapshot.fragments.find(f=>f.id===selected)?.front??''}`);}if(b.dataset.review)work(async()=>setState(await api(base()+`/results/${r.id}/review`,'POST',{review:b.dataset.review})));if(b.id==='edit-ai'){editingResultId=r.id;$('edit-ai-text').value=r.editedText??r.output.summary;$('edit-ai-dialog').showModal();}};
$('save-ai-edit').onclick=()=>work(async()=>{setState(await api(base()+`/results/${editingResultId}/review`,'POST',{review:'accepted',editedText:$('edit-ai-text').value}));$('edit-ai-dialog').close();});
$('add-idea').onclick=()=>$('idea-dialog').showModal();$('save-idea').onclick=()=>work(async()=>{setState(await api(base()+'/ideas','POST',{text:$('idea-text').value,sourceIds:chosen.size?[...chosen]:[selected]}));$('idea-dialog').close();$('idea-text').value='';toast('Kept as your own idea.');});
function templateIcon(key){
 const m=paperModel(key,paperCatalog[key].count),b=bounds([...m.base,...m.panels.flatMap(p=>p.points)]),scale=70/Math.max(b.maxX-b.minX,b.maxY-b.minY),point=p=>`${50+p[0]*scale},${45-p[1]*scale}`;
 const polygon=points=>points.length?`<polygon class="sheet" points="${points.map(point).join(' ')}"/>`:'';
 return `<svg viewBox="0 0 100 90" aria-hidden="true">${polygon(m.base)}${m.panels.map(p=>polygon(p.points)+(!p.fixed?`<polyline class="crease" points="${p.hinge.map(point).join(' ')}"/>`:'')).join('')}</svg>`;
}
const templateCard=key=>{const spec=paperCatalog[key];return `<button data-template="${key}" aria-pressed="${key===template}" class="${key===template?'selected':''}">${spec.source&&!spec.cleanSurface?`<img class="prototype-thumbnail" src="${esc(spec.reference)}" alt="${esc(spec.owner)}’s original prototype">`:templateIcon(key)}<strong>${esc(spec.owner)}${key==='fortune'?' · Fortune teller':''}</strong><small>${esc(spec.subtitle)}</small><span class="prototype-badge">${spec.cleanSurface?'Reconstructed creases':spec.source?'Original handwriting':'Blank / toy model'}</span></button>`;};
const originalKeys=prototypeTemplates.filter(key=>paperCatalog[key].source),blankKeys=prototypeTemplates.filter(key=>!paperCatalog[key].source);
$('templates').innerHTML=(originalKeys.length?'<h3 class="template-group-label">Original prototypes</h3>'+originalKeys.map(templateCard).join(''):'')+'<h3 class="template-group-label">Blank sheets & toy models</h3>'+blankKeys.map(templateCard).join('');
function describeTemplate(){const spec=paperCatalog[template];$('template-description').textContent=spec.cleanSurface?'Clean paper · Photo-informed creases · Starts flat':spec.source?'Original handwriting & drawings · Reconstructed folds · Starts flat':`${spec.count} writable regions · Starts fully unfolded`;$('show-reference').textContent=`View ${spec.owner}’s references`;$('example-notes').disabled=!!spec.source;if(spec.source)$('example-notes').checked=false;}
function openNewPaper(){describeTemplate();$('new-dialog').showModal();}
$('new').onclick=openNewPaper;$('template-name').onclick=openNewPaper;
document.querySelectorAll('[data-template]').forEach(b=>b.onclick=()=>{template=b.dataset.template;document.querySelectorAll('[data-template]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',x===b);});describeTemplate();});
function showReference(key){const spec=paperCatalog[key],photos=spec.gallery?.length?spec.gallery:[spec.reference];$('reference-title').textContent=spec.name;$('reference-image').src=photos[0];$('reference-sources').innerHTML=(spec.sources??[]).map(s=>`<p><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)} ↗</a></p>`).join('');$('reference-description').textContent=spec.note+(spec.source&&!spec.cleanSurface?' Hatched areas have no visible source material; hidden geometry is estimated.':'');$('reference-gallery').innerHTML=photos.map((url,i)=>`<button data-reference-photo="${esc(url)}" aria-label="View reference ${i+1}" aria-pressed="${i===0}"><img src="${esc(url)}" alt="${esc(spec.owner)} reference ${i+1}"><span>${/front(?:-hd)?\./.test(url)?'Front scan':/back(?:-hd)?\./.test(url)?'Back scan':'Photo '+(i+1)}</span></button>`).join('');$('reference-dialog').showModal();}
$('reference-gallery').onclick=e=>{const b=e.target.closest('[data-reference-photo]');if(!b)return;$('reference-image').src=b.dataset.referencePhoto;document.querySelectorAll('[data-reference-photo]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));};
$('show-reference').onclick=()=>showReference(template);
function renderShapeActions(pattern){
 const spec=paperCatalog[pattern],bar=$('shape-actions');bar.hidden=!spec?.presets;
 if(!spec?.presets)return;
 const signature=JSON.stringify([pattern,playbackActive(),canEvent('angle'),state.paper.pose,state.angles]);if(bar.dataset.signature===signature)return;bar.dataset.signature=signature;
 bar.innerHTML=spec.presets.map((p,i)=>`<button data-shape="${i}" class="${p.pose&&state.paper.pose===p.pose?'active':''}" aria-pressed="${Boolean(p.pose&&state.paper.pose===p.pose)}" ${!canEvent('angle')||playbackActive()?'disabled':''}>${esc(p.name)}</button>`).join('')+`<button data-shape="flat" ${!canEvent('unfold')||playbackActive()?'disabled':''}>Flat sheet</button><button data-reference="${pattern}" title="View reference" aria-label="View prototype reference">ⓘ</button>`;
}
$('shape-actions').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.reference)return showReference(b.dataset.reference);if(b.dataset.shape===undefined)return;
 const pattern=state.paper.template,spec=paperCatalog[pattern],preset=b.dataset.shape==='flat'?{pose:'flat',angles:state.fragments.map(()=>180)}:spec.presets[Number(b.dataset.shape)];
 setTool('move');work(async()=>{const auto=state.autoAi;await patch({autoAi:false});try{
  if(pattern==='fortune')await emit({type:'form',pose:preset.pose});else for(let i=0;i<state.fragments.length;i++)if(!spec.fixed?.includes(state.fragments[i].id))await angleEvent(state.fragments[i].id,preset.angles[i]);
 }finally{await patch({autoAi:auto});}
 if(auto&&state.mode!=='study'&&state.mode!=='combine'&&(hasSourceInk(pattern)||state.fragments.some(f=>f.front||f.back)||Object.keys(state.ink??{}).length))ask(kind[state.mode]);
 });
};
$('create').onclick=()=>work(async()=>{const original=!!paperCatalog[template]?.source,demo=!original&&$('example-notes').checked;const s=await api('/api/studio/records','POST',{title:$('new-title').value||'An idea in the making',template,demo,...($('new-question').value?{question:$('new-question').value}:{})});$('new-dialog').close();await openRecord(s.id);setTool(original?'move':demo?'fold':'write');if(!original&&!demo)openWriter('F1','front');});
$('library').onclick=()=>work(listRecords);$('record-name').onclick=()=>work(listRecords);$('records').onclick=e=>{const b=e.target.closest('[data-record]');if(b)work(async()=>{await openRecord(b.dataset.record);$('library-dialog').close();});};
$('menu').onclick=()=>$('settings-dialog').showModal();$('help').onclick=()=>$('help-dialog').showModal();
$('question-button').onclick=()=>{$('question-text').value=state.question;$('question-text').disabled=!!state.original;$('save-question').disabled=!!state.original;$('question-lock').textContent=state.original?'Your original question is preserved. Start a new paper to explore another question.':'';$('question-dialog').showModal();};$('save-question').onclick=()=>work(async()=>{await patch({question:$('question-text').value});$('question-dialog').close();});
$('export').onclick=()=>{location.href=base()+'/export';};
$('screenshot').onclick=()=>{const a=document.createElement('a');a.href=scene.capture();a.download='foldable-thinking-'+state.id+'.png';a.click();};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
document.addEventListener('keydown',e=>{if(playbackActive())return;if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]'))return;const t={v:'move',t:'write',p:'pen',f:'fold',c:'connect'}[e.key.toLowerCase()];if(t){e.preventDefault();setTool(t);}if(e.key==='Escape'){$('write-popover').hidden=true;setTool('move');}});
window.addEventListener('hashchange',()=>{const id=location.hash.slice(1);if(state&&id&&id!==state.id){stopPlayback(false);work(()=>openRecord(id));}});
window.FoldRecall={foldEvents:{emit:event=>work(()=>emit(event))},getState:()=>structuredClone(state)};
window.PaperStudio={focusPanel:id=>scene.focusPanel(id),projectInkPoint:(...args)=>scene.projectInkPoint(...args),writingRegion:(...args)=>scene.writingRegion(...args),getScene:()=>scene.debug(),getState:()=>structuredClone(state),setTool,selectPanel:select,getActivity:()=>({human:$('human-actor').dataset.state,ai:$('ai-actor').dataset.state,action:scenarioAction}),getPlayback:()=>player?{status:player.status,index:player.index,total:player.steps.length,scenario:story?.id,error:player.error}:null};
function renderPlayback(){
 const active=playbackActive();document.body.classList.toggle('scenario-active',active);$('playback-panel').hidden=!player||player.status==='stopped';
 for(const id of ['new','library','record-name','question-button','write-selected','add-idea'])$(id).disabled=active;
 $('undo-ink').disabled=active;$('save-note').disabled=active||!writeId||!canWrite(writeId,writeSide);
 for(const id of ['mode','toggle-ai','fold-angle','fold-selected','fold-direction','unfold-all','ask-ai','next-question','join','undo-ink'])if(active)$(id).disabled=true;
 if(active)document.querySelectorAll('.ai-reviews button').forEach(b=>b.disabled=true);
 for(const el of document.querySelectorAll('.tool-rail,.selection-bar,.panel-strip'))el.inert=active;
 if(!player)return;
 const finished=player.status==='complete',s=player.steps[Math.min(player.index,player.steps.length-1)];
 $('playback-count').textContent=finished?'STORY COMPLETE':`${player.status==='paused'?'PAUSED · ':player.status==='error'?'NEEDS ATTENTION · ':''}STEP ${Math.min(player.index+1,player.steps.length)} / ${player.steps.length}`;
 $('playback-title').textContent=finished?'Now, make it yours.':s.title;
 $('playback-paper').textContent=finished?'Your example is saved. Take over here, or play another story on a fresh sheet.':s.paper;
 $('playback-ai').textContent=player.status==='error'?`AI or saving could not finish: ${player.error}. Retry this step or take over.`:finished?'The responses above were generated live. The notes and gestures were scripted examples.':s.aiRole+(state.ai.status==='running'?(player.status==='paused'?' The current request may finish; playback will wait.':' Waiting for the live response…'):'');
 $('playback-progress').innerHTML=player.steps.map((_,i)=>`<span class="${i<player.index?'done':i===player.index?'current':''}"></span>`).join('');
 $('pause-playback').textContent=finished?'Try it yourself':player.status==='paused'?'Resume':player.status==='error'?'Retry step':'Pause';
 $('stop-playback').title='Stop playback and take over';
}
function stopPlayback(restoreAuto=true){
 scenarioGeneration++;const id=state?.id,hadPlayer=!!player;player?.stop();playbackPhase='';scenarioAction=null;manualActivity=null;clearTimeout(manualActivityTimer);renderActors();if(scene&&state){scene.update(state,selected,chosen);setTool('move');}
 if(restoreAuto&&hadPlayer&&state&&state.mode!=='study')work(async()=>{if(state.id===id)await patch({autoAi:true});});
}
async function startScenario(id){
 const definition=scenarios.find(s=>s.id===id);if(!definition)return;
 stopPlayback(false);const generation=scenarioGeneration;story=definition;player=null;$('scenarios-dialog').close();$('write-popover').hidden=true;
 await queue;
 try{
  const record=await api('/api/studio/records','POST',{title:definition.title+' — guided example',question:definition.question,template:definition.template});
  if(generation!==scenarioGeneration)return;
  await openRecord(record.id);if(generation!==scenarioGeneration)return;await patch({autoAi:false});if(generation!==scenarioGeneration)return;setTool('move');chosen.clear();chosenSides.clear();
  const endpoint='/api/studio/records/'+record.id,token=record.eventToken;
  const apply=async(method,suffix,body,c)=>{await c.checkpoint();const data=await api(endpoint+suffix,method,body,suffix==='/events'?{'X-Fold-Token':token}:{},c.controller.signal);await c.checkpoint();if(state.id===record.id)setState(data.record??data);return data;};
  const change=async(body,c)=>apply('PATCH','',{revision:state.revision,...body},c);
  const event=async(body,c)=>apply('POST','/events',{eventId:crypto.randomUUID(),source:'scenario:'+definition.id,...body},c);
  player=new Playback({steps:definition.steps,onChange:()=>{if(state.id===record.id)render();},onComplete:async()=>{scenarioAction=null;await patch({autoAi:true});playbackPhase='';},execute:async(step,c)=>{
   scenarioAction=null;playbackPhase=step.title;render();await c.wait(900);
   for(const a of step.actions){
    await c.checkpoint();scenarioAction=a;renderActors();
    if(a.type==='view'){scene.view(a.value);side=a.value==='back'?'back':'front';flip=side==='back';await c.wait(650);}
    if(a.type==='write'){
     selected=a.id;side=a.side;playbackPhase=`Writing on ${a.id} · ${a.side}`;render();
     const current=state.fragments.find(f=>f.id===a.id)[a.side];
     // Retry resumes safely if the text had already been committed.
     if(current!==a.text){for(let n=0;n<=a.text.length;n+=2){await c.checkpoint();const preview={...state,fragments:state.fragments.map(f=>f.id===a.id?{...f,[a.side]:a.text.slice(0,n)}:f)};scene.update(preview,selected,chosen);await c.wait(32);}
      await change({fragments:state.fragments.map(f=>f.id===a.id?{...f,[a.side]:a.text}:f)},c);
     }
     if(state.surfaces[a.id]!==a.side)await event({type:'surface',fragmentId:a.id,side:a.side},c);
     await c.wait(1000);
    }
    if(a.type==='angle'){
     selected=a.id;playbackPhase=`${a.angle===180?'Unfolding':'Folding'} ${a.id}`;render();
     const from=state.angles[a.id]??180;
     for(let n=1;n<=20;n++){await c.checkpoint();const t=n/20,eased=t*t*(3-2*t);scene.preview(a.id,from+(a.angle-from)*eased);liveAngle(a.id,Math.round(from+(a.angle-from)*eased));await c.wait(55);}
     await event({type:'angle',fragmentId:a.id,angle:a.angle,direction:state.directions?.[a.id]??scene.nodes.get(a.id).direction},c);await c.wait(800);
    }
    if(a.type==='form'){playbackPhase='Reshaping the four pockets';render();await event({type:'form',pose:a.pose},c);await c.wait(2400);}
    if(a.type==='mode'){await change({mode:a.value},c);await c.wait(650);}
    if(a.type==='contact'){chosen=new Set(a.ids);chosenSides=new Map(a.ids.map(id=>[id,state.surfaces[id]]));render();await c.wait(900);await event({type:'contact',fragmentIds:a.ids},c);}
    if(a.type==='idea'){playbackPhase='Saving the example author’s own idea';await apply('POST','/ideas',{text:a.text,sourceIds:[...chosen]},c);toast('Example author’s idea saved separately.');await c.wait(1600);}
    if(a.type==='ai'){
     playbackPhase='AI is reading this paper…';render();
     // Await the real result; never substitute a scripted answer or advance on a timer.
     await api(endpoint+'/ai/'+a.kind,'POST',{}, {},c.controller.signal);c.abortCheck();playbackPhase='AI response ready';render();await c.checkpoint();
     scenarioAction={type:'review'};setState(await api(endpoint));playbackPhase='Read the live interpretation';render();await c.wait(6500);
    }
   }
   scenarioAction=null;renderActors();await c.wait(1200);
  }});
  await player.play();
 }catch(e){if(e.name!=='AbortError')toast(e.message,true);}
}
$('scenario-choices').innerHTML=scenarios.map(s=>`<button class="scenario-choice" data-scenario="${s.id}">${icon(s.id==='connect'?'connect':s.id==='replay'?'undo':s.id==='revisit'?'flip':'fold')}<strong>${esc(s.title)}</strong><small>${esc(s.short)}</small><span class="play-label">${icon('play')}Play scenario</span></button>`).join('');
$('scenarios').onclick=()=>{if(player?.status==='running')player.pause();$('scenarios-dialog').showModal();};
$('scenario-choices').onclick=e=>{const b=e.target.closest('[data-scenario]');if(b)startScenario(b.dataset.scenario);};
$('pause-playback').onclick=()=>{if(!player)return;if(player.status==='complete')stopPlayback();else if(player.status==='paused')player.resume();else if(player.status==='error')player.play();else player.pause();};
$('stop-playback').onclick=()=>stopPlayback();$('restart-playback').onclick=()=>{if(story)startScenario(story.id);};

async function start(){
 initScene();provider=await api('/api/status');$('provider').textContent=provider.connected?`AI connected · ${provider.model}`:'AI is not connected. Paper edits still save.';
 const rs=await api('/api/studio/records');let id=location.hash.slice(1);if(!rs.some(r=>r.id===id))id=null;if(!id){const saved=localStorage.getItem('foldable-thinking-start');if(rs.some(r=>r.id===saved)){const sheet=await api('/api/studio/records/'+saved);if(sheet.paper?.template==='eleanor'&&!sheet.original&&!sheet.events.length&&!sheet.fragments.some(f=>f.front||f.back)&&!Object.keys(sheet.ink??{}).length)id=saved;}if(!id){const s=await api('/api/studio/records','POST',{title:'Your next thought',template:'eleanor'});id=s.id;localStorage.setItem('foldable-thinking-start',id);}}await openRecord(id);setTool('move');$('save-state').textContent='Saved';
}
start().then(()=>{if(new URLSearchParams(location.search).has('final'))showFinalModes();}).catch(e=>{toast(e.message,true);$('save-state').textContent='Connection issue';});

let readerSide='front',readerGeneration=0;
async function showSourceReader(which='front'){
 const key=state.paper.template,source=sourceFor(key);if(!source)return;
 const generation=++readerGeneration;readerSide=which;
 $('source-reader-title').textContent=paperCatalog[key].owner+' · Read the original';
 $('reader-transcript').replaceChildren();
 if(!$('source-reader').open)$('source-reader').showModal();
 const sheets=await loadSourceTextures(key);if(generation!==readerGeneration)return;
 const c=$('reader-canvas'),sheet=sheets?.[which];c.width=sheet?.width??1;c.height=sheet?.height??1;
 if(sheet)c.getContext('2d').drawImage(sheet,0,0);
 // Match the physical sheet aspect, instead of stretching the registered square.
 const b=paperModel(key).sourceBounds;c.style.aspectRatio=(b.maxX-b.minX)+' / '+(b.maxY-b.minY);c.style.setProperty('--sheet-ratio',(b.maxX-b.minX)/(b.maxY-b.minY));
 document.querySelectorAll('[data-read-side]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.readSide===which)));
 const transcript=source.transcript?.[which];
 $('reader-transcript').innerHTML=transcript?'<h3>Readable transcription</h3><p class="muted">From the original scan · spelling preserved</p>'+transcript.map(t=>'<p class="source-quote">'+esc(t)+'</p>').join(''):'<p class="muted">'+(sheet?'Zoom to inspect the original handwriting.':'This side was not photographed.')+'</p>';
}
$('read-source').onclick=()=>showSourceReader(side).catch(e=>toast(e.message,true));
document.querySelectorAll('[data-read-side]').forEach(b=>b.onclick=()=>showSourceReader(b.dataset.readSide).catch(e=>toast(e.message,true)));
$('reader-zoom').onclick=()=>{const zoom=$('reader-zoom').getAttribute('aria-pressed')!=='true';$('reader-zoom').setAttribute('aria-pressed',String(zoom));$('reader-canvas').classList.toggle('enlarged',zoom);};
