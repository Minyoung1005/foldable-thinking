import {watchRecord} from './record-sync.js';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const modes={fold:{n:'1',label:'Fold & abstract',title:'Let the fold find a meaning.',description:'Write on your paper, then fold. AI reads the foreground while preserving the details you put away.',kind:'abstract',action:'Generate abstraction'},revisit:{n:'2',label:'Unfold & revisit',title:'Meet your earlier thinking.',description:'Recall first. Reveal a panel, add a thought on its back, and compare what you thought then with what you think now.',kind:'compare',action:'Compare past & present'},replay:{n:'3A',label:'Re-experience',title:'Follow the path you made.',description:'Replay your original sequence. AI gives contextual cues; you choose the next fold.',kind:'cue',action:'Ask for a memory cue'},combine:{n:'3B',label:'New combinations',title:'A new arrangement. A new possibility.',description:'Bring two or more panels together. AI synthesizes their meaning and offers new connections; write the inspiration that is yours.',kind:'combine',action:'Explore this combination'},study:{n:'S',label:'Study workflow',title:'A postcard to your future self.',description:'Record your paper practice first. AI analysis begins at Stage S6, after writing, waiting, revisiting and refolding.',kind:'study',action:'Analyze the study record'}};
const stageList=['S1','S2','WAIT','S4','S5','S6','S7','DONE'];
const stageHelp={S1:'Write your open question and front notes in black pen. Add a photo of the front. AI is off.',S2:'Fold along your creases. Record each fold and photograph each state. AI is off.',WAIT:'Keep your folded card for 2–3 days. Do not unfold it or work on the question with AI.',S4:'Unfold layer by layer. Add your present thoughts on the back in blue pen. Photograph and rate each response.',S5:'Refold into a new 2D or 3D form. Confirm which fragments meet, save your new ideas separately, and take 3–4 views.',S6:'Run the six-part AI analysis once you have saved the full paper record. Read and export the result.',S7:'A separate chatbot receives only your original question, then your conversation. The card and S6 analysis are not sent.',DONE:'Save your end-of-study survey and export the complete record for peer judging.'};
const surveyQuestions=['The ideas I wrote with the card (Steps 4 and 5) feel like my own.','The ideas I kept from the chatbot feel like my own.','The AI analysis (Step 6) showed me something new about my thinking.','The card helped me see how my thinking changed since Stage 1.','Folding the card helped me step away from my first idea.','Recombining fragments gave me ideas I would not have had otherwise.','Did refolding the card into a new 2D or 3D shape help you? How?','What was the most useful moment of the study, and why?','How did the AI analysis (Step 6) feel compared with the chatbot (Step 7)?','What got in the way?'];
let state=null,stream=null,selected=new Set(),tilt=false,sourceResult=null,editResult=null,mutationQueue=Promise.resolve(),provider=null,thoughtsDirty=false,notesRevision=null;
async function api(path,{method='GET',body,headers={}}={}){
 const response=await fetch(path,{method,headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await response.json();if(!response.ok)throw new Error(data.message||'Request failed.');return data;
}
function notice(message,error=false){const dialog=document.querySelector('dialog[open]');if(dialog&&error){let p=dialog.querySelector('.dialog-error');if(!p){p=document.createElement('p');p.className='error dialog-error';dialog.append(p);}p.textContent=message;}$('notice').textContent=message;$('notice').hidden=false;$('notice').className=error?'':'success';}
function work(fn){const p=mutationQueue.then(fn);mutationQueue=p.catch(e=>notice(e.message,true));return p;}
const base=()=>`/api/studio/records/${state.id}`;
async function patch(changes){const r=await api(base(),{method:'PATCH',body:{revision:state.revision,...changes}});setState(r);return r;}
async function emit(event){const r=await api(base()+'/events',{method:'POST',headers:{'X-Fold-Token':state.eventToken},body:{eventId:crypto.randomUUID(),source:'simulator',...event}});setState(r.record);return r.receipt;}
function setState(s){if(state&&s.id!==state.id)return;state=s;render();}
async function openRecord(id){
 stream?.close();selected.clear();thoughtsDirty=false;$('survey').replaceChildren();state=await api('/api/studio/records/'+id);
 localStorage.setItem('foldable-thinking-record',id);history.replaceState(null,'','#'+id);render();
 $('recollection').value=state.recollection;$('reflection').value=state.reflection;
 stream=watchRecord(base(),{getState:()=>state,onRecord:setState,onConnection:ready=>{if(!ready)$('ai-progress').textContent='Reconnecting to your paper…';}});
 await refreshRecords();
}
async function refreshRecords(){const records=await api('/api/studio/records');$('records').innerHTML=records.map(r=>`<button class="record-link ${r.id===state?.id?'current':''}" data-record="${r.id}">${esc(r.title)}<small>${r.mode==='study'?'Study':'Live studio'} · ${new Date(r.updatedAt).toLocaleDateString()}</small></button>`).join('');}
function canEvent(type){return state.mode!=='study'||(state.stage==='S2'&&['fold','angle','surface'].includes(type))||(state.stage==='S4'&&['unfold','angle','surface','reading'].includes(type))||state.stage==='S5';}
function render(){
 if(!state)return;for(const id of [...selected])if(!state.fragments.some(f=>f.id===id))selected.delete(id);const m=modes[state.mode],busy=state.ai.status==='running';
 $('mode-eyebrow').textContent=state.mode==='study'?'CREATED FOR THE CREASE STUDY':`LIVE INTERACTION · ${m.n}`;
 $('mode-title').textContent=m.title;$('mode-description').textContent=m.description;
 $('record-title').textContent=state.title;$('question').textContent=state.question||'Start by writing one open question and a few notes on your paper.';
 $('modes').innerHTML=Object.entries(modes).filter(([k])=>state.mode==='study'?k==='study':k!=='study').map(([k,v])=>`<button data-mode="${k}" class="${k===state.mode?'active':''}"><b>${v.n}</b>${v.label}</button>`).join('');
 $('auto-ai').checked=state.autoAi;$('auto-ai').disabled=state.mode==='study';
 $('panel-count').textContent=`${state.fragments.length-state.foldedIds.length} visible · ${state.foldedIds.length} folded`;
 $('paper').classList.toggle('tilt',tilt);
 $('paper').innerHTML=state.fragments.map(f=>{
  const folded=state.foldedIds.includes(f.id),side=state.surfaces[f.id]??'front',angle=state.angles[f.id]??(folded?0:180);
  return `<article class="panel ${folded?'folded':''} ${selected.has(f.id)?'selected':''}" id="panel-${f.id}"><div class="panel-head"><label><input type="checkbox" data-select="${f.id}" ${selected.has(f.id)?'checked':''}>${f.id}</label><span>${side==='back'?'PRESENT · BACK':'PAST · FRONT'}</span></div><div class="hinge-preview" aria-hidden="true"><span class="hinge-base"></span><span class="hinge-leaf" style="transform:rotateY(${180-angle}deg)"></span></div><div class="panel-face"><p class="panel-text">${folded?'Folded away':esc(f[side]||'A space for a thought.')}</p></div><div class="panel-controls"><button data-toggle="${f.id}" ${canEvent(folded?'unfold':'fold')?'':'disabled'}>${folded?'Unfold':'Fold'}</button><button data-side="${f.id}" ${canEvent('surface')?'':'disabled'}>Show ${side==='front'?'back':'front'}</button><button data-source="${f.id}">Read</button></div><label class="angle-label" for="angle-${f.id}">Crease angle <span id="angle-value-${f.id}">${angle}°</span></label><input id="angle-${f.id}" aria-label="${f.id} crease angle" type="range" min="0" max="180" step="5" value="${angle}" data-angle="${f.id}" ${canEvent('angle')?'':'disabled'}></article>`;
 }).join('');
 $('open-all').disabled=!canEvent('unfold')||!state.foldedIds.length;
 $('connect-panels').disabled=selected.size<2||!canEvent('contact');$('clear-contact').disabled=!state.groups.length||!canEvent('separate');
 $('selection-label').textContent=selected.size?`Selected: ${[...selected].join(' + ')}`:'Select two or more panels to combine.';
 $('groups').innerHTML=state.groups.map(g=>`<div class="contact">Confirmed contact: ${g.map(id=>`<button class="chip" data-source="${id}">${id} · ${state.surfaces[id]}</button>`).join(' + ')}</div>`).join('');
 $('fold-sequence').innerHTML=state.recordedSequence.length?state.recordedSequence.map((id,i)=>`<span class="chip">${i+1} · ${id}</span>`).join('<span class="sequence-arrow">›</span>'):'<span class="meta">Your first folds will record a path to revisit.</span>';
 if(state.mode==='replay'){
  let i=0;while(i<state.replaySequence.length&&i<state.recordedSequence.length&&state.replaySequence[i]===state.recordedSequence[i])i++;
  const mismatch=i<state.replaySequence.length,done=i===state.recordedSequence.length&&!mismatch;
  $('replay-progress').innerHTML=`<p class="${mismatch?'stale':'meta'}">${done?'Original sequence completed. What did it bring back?':mismatch?`Your path differs at step ${i+1}. Unfold the mismatching panel to try again. Expected ${state.recordedSequence[i]??'no further fold'}.`:`${i} of ${state.recordedSequence.length} original folds matched. Ask for a cue or choose your next fold.`}</p><button id="restart-replay">Restart replay</button>`;
 }else $('replay-progress').textContent='';
 $('saved-reading').textContent=state.reading?`Confirmed reading (${state.readingIds.join(' + ')}): ${state.reading}`:'';
 $('save-reading').disabled=!canEvent('reading')||!selected.size;
 if(!thoughtsDirty){$('recollection').value=state.recollection;$('reflection').value=state.reflection;}
 $('ideas').innerHTML=state.ideas.slice(-5).reverse().map(i=>`<div class="idea"><small>YOUR IDEA · ${esc(i.stage)}</small><div>${esc(i.text)}</div></div>`).join('');
 $('event-count').textContent=`(${state.events.length})`;
 $('event-log').innerHTML=state.events.slice(-20).reverse().map(e=>`<div class="event">${new Date(e.at).toLocaleTimeString()} · ${esc(e.source)} · ${esc(e.type)} ${esc(e.fragmentId??e.fragmentIds?.join('+')??'')} ${e.angle===undefined?'':e.angle+'°'}${e.transition?' → '+e.transition:''}</div>`).join('');
 $('ai-heading').textContent=state.mode==='study'?'Reflect on your practice':'Read this arrangement';
 $('ai-context').textContent=state.mode==='study'?'No automatic AI during the paper stages. S6 analyzes your record; S7 starts a separate chatbot.':state.autoAi?'A meaningful fold signal triggers live AI after you pause. You can also request a result below.':'Automatic AI is paused. Use the buttons when you want a response.';
 $('ask-ai').textContent=m.action;
 const allowed=state.mode!=='study'||state.stage==='S6';
 $('ask-ai').disabled=busy||!allowed||!provider?.connected||(state.mode==='combine'&&!state.groups.length&&state.readingIds.length<2)||(state.mode==='replay'&&!state.recordedSequence.length);
 $('ask-reflect').disabled=busy||state.mode==='study'||!provider?.connected;
 $('ai-progress').innerHTML=busy?`<div class="loading">${esc(state.ai.kind)} · waiting for the live model… You can keep folding; old-state results will be marked.</div>`:state.ai.status==='error'?`<div class="error">${esc(state.ai.error)}<br><button id="retry-ai">Retry request</button></div>`:'';
 const latest=state.results.at(-1);
 $('ai-result').innerHTML=latest?resultCard(latest):`<div class="empty">${state.mode==='study'?'Give your thoughts room to unfold.':'A physical choice becomes a different reading.'}<small>${state.mode==='study'?'Your notes, photos and fold history are saved. AI joins at Stage S6.':'Write a note, fold a panel, and this space will hold a live interpretation with its sources.'}</small></div>`;
 $('result-count').textContent=`(${state.results.length})`;
 $('history').innerHTML=state.results.slice().reverse().map(r=>`<div class="history-item"><span class="meta">${esc(r.kind)} · ${esc(r.review)} · ${esc(r.meta.model)} · revision ${r.snapshot.revision}${r.stale?' · old state':''}</span><p>${esc(r.editedText??r.output.summary)}</p><button data-history="${r.id}">Read full result</button></div>`).join('');
 renderStudy();
}
function resultCard(r){
 const o=r.output,old=r.stale||r.snapshot.revision!==state.revision;
 const points=(items)=>items.map(p=>`<div class="point"><p>${esc(p.text)}</p>${p.source_ids.map(id=>`<button class="chip" data-source="${id}" data-result="${r.id}">${id}</button>`).join('')}</div>`).join('');
 return `<article class="result-card ${r.review==='accepted'?'accepted':''}"><p class="eyebrow">${esc(r.kind)} · ${esc(r.review)}</p><h3>${esc(o.title)}</h3>${old?'<div class="stale">Saved interpretation of an earlier state. Its sources open the original snapshot.</div>':''}<p class="summary">${esc(r.editedText??o.summary)}</p>${r.editedText?'<p class="meta">Edited by you; the original AI output remains in the export.</p>':''}${o.next_fragment_id?`<p class="meta">Next panel: ${esc(o.next_fragment_id)}</p>`:''}<div class="section-label">WHAT THE RECORD SHOWS</div>${points(o.observations)}<div class="section-label">POSSIBILITIES FROM AI</div>${points(o.suggestions)}<p class="question-box">${esc(o.question)}</p><p class="uncertainty">${esc(o.uncertainty)}</p><div class="meta">Live · ${esc(r.meta.model)} · ${(r.meta.durationMs/1000).toFixed(1)}s · ${new Date(r.at).toLocaleTimeString()} · state ${r.snapshot.revision}</div><div class="review-actions"><button data-review="accepted" data-result="${r.id}" ${old?'disabled':''}>Keep interpretation</button><button data-edit="${r.id}" ${old?'disabled':''}>Edit &amp; keep</button><button data-review="declined" data-result="${r.id}">Decline</button></div></article>`;
}
function renderStudy(){
 const study=state.mode==='study';$('study-bar').hidden=!study;$('study-tools').hidden=!study;$('chat-panel').hidden=!(study&&state.stage==='S7');
 if(!study)return;
 const i=stageList.indexOf(state.stage);
 $('photo-stage').value=['S1','S2','S4','S5'].includes(state.stage)?state.stage:$('photo-stage').value;
 $('study-bar').innerHTML=`<div class="study-track">${stageList.map(x=>`<span class="${x===state.stage?'current':''}">${x}</span>`).join('')}${i<stageList.length-1?`<button id="next-stage">Continue to ${stageList[i+1]}</button>`:''}</div><p class="study-help">${stageHelp[state.stage]}${state.stage==='WAIT'?` Started ${new Date(state.study.waitStartedAt).toLocaleString()}.`:''}</p>`;
 $('photos').innerHTML=state.photos.map(p=>`<a class="photo" href="${base()}/photos/${p.id}" target="_blank" rel="noreferrer"><img alt="${esc(p.stage+' '+p.name)}" src="${base()}/photos/${p.id}">${esc(p.stage)}</a>`).join('');
 $('ratings').textContent=`${state.study.ratings.length} ratings saved.`;
 if(!$('survey').children.length){$('survey').innerHTML=surveyQuestions.map((q,i)=>`<div class="survey-row"><label for="survey-${i}">${i+1}. ${q}${i<6?' (1–7, or N/A)':''}</label><${i<6?'input':'textarea'} id="survey-${i}" ${i<6?'maxlength="3"':'rows="2"'}>${i<6?'':'</textarea>'}</div>`).join('');surveyQuestions.forEach((_,i)=>$('survey-'+i).value=state.study.survey.answers?.[i]??'');}
 if(state.stage==='S7'){
  const draft=$('chat-message')?.value??'';
  $('chat-panel').innerHTML=`<h3>Separate chatbot</h3><p class="meta">Same provider. New conversation. No card or prior analysis is included.</p>${state.chat.map(t=>`<div class="chat-turn ${t.role}"><small>${t.role==='user'?'YOU':esc(t.meta?.model??'AI')}</small>${esc(t.content)}</div>`).join('')}<label for="chat-message">${state.chat.length?'Continue the conversation':'Your first prompt is fixed by the study protocol'}</label><textarea id="chat-message" ${state.chat.length?'':'readonly'}>${esc(state.chat.length?draft:state.question+'\nSuggest 3–5 ideas or directions for this question.')}</textarea><button id="chat-send" class="primary" ${state.ai.status==='running'?'disabled':''}>${state.chat.length?'Send message':'Start chatbot comparison'}</button>`;
 }
}
async function ask(kind){try{await api(base()+'/ai/'+kind,{method:'POST',body:{}});await loadStatus();}catch(e){notice(e.message,true);}}
async function loadStatus(){provider=await api('/api/status');$('connection').textContent=provider.connected?`AI connected · ${provider.model}`:`AI not connected · ${provider.reason}`;render();}
function showSource(id,resultId){
 const r=resultId?state.results.find(r=>r.id===resultId):null,fs=r?.snapshot.fragments??state.fragments,f=fs.find(f=>f.id===id);
 if(!f)return;$('source-title').textContent=id+(r?` · state ${r.snapshot.revision}`:' · current record');
 $('source-body').innerHTML=`<h3>Original front</h3><p style="white-space:pre-wrap">${esc(f.front||'(blank)')}</p><h3>Present back</h3><p style="white-space:pre-wrap">${esc(f.back||'(blank)')}</p><p class="muted">${r?'These are the notes the model received for this result.':'Reading a source does not change its recorded folded state.'}</p>`;$('source-dialog').showModal();
}
$('new-record').onclick=()=>$('new-dialog').showModal();
$('create-record').onclick=()=>work(async()=>{
 const mode=$('new-mode').value,n=Number($('new-count').value);
 if(!Number.isInteger(n)||n<2||n>24)throw new Error('Choose 2–24 panels.');
 const body={title:$('new-title').value,mode:mode==='study'?'study':'fold',demo:mode==='demo',...(mode==='demo'?{}:{fragments:Array.from({length:n},(_,i)=>({id:'F'+(i+1),front:'',back:''}))})};
 const s=await api('/api/studio/records',{method:'POST',body});$('new-dialog').close();await openRecord(s.id);if(mode!=='demo')openNotes();
});
$('refresh-records').onclick=()=>work(refreshRecords);
$('records').onclick=e=>{const el=e.target.closest('[data-record]');if(el)work(()=>openRecord(el.dataset.record));};
$('modes').onclick=e=>{const el=e.target.closest('[data-mode]');if(el)work(()=>patch({mode:el.dataset.mode}));};
$('auto-ai').onchange=()=>work(()=>patch({autoAi:$('auto-ai').checked}));
$('view-angle').onclick=()=>{tilt=!tilt;$('view-angle').setAttribute('aria-pressed',tilt);render();};
$('paper').addEventListener('input',e=>{if(e.target.dataset.angle){$('angle-value-'+e.target.dataset.angle).textContent=e.target.value+'°';e.target.closest('.panel').querySelector('.hinge-leaf').style.transform=`rotateY(${180-Number(e.target.value)}deg)`;}});
$('paper').addEventListener('change',e=>{
 const id=e.target.dataset.select;if(id){e.target.checked?selected.add(id):selected.delete(id);render();}
 const angle=e.target.dataset.angle;if(angle)work(()=>emit({type:'angle',fragmentId:angle,angle:Number(e.target.value)}));
});
$('paper').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.toggle)work(()=>emit({type:state.foldedIds.includes(b.dataset.toggle)?'unfold':'fold',fragmentId:b.dataset.toggle}));
 if(b.dataset.side)work(()=>emit({type:'surface',fragmentId:b.dataset.side,side:state.surfaces[b.dataset.side]==='front'?'back':'front'}));
});
$('open-all').onclick=()=>work(async()=>{for(const id of [...state.foldedIds].reverse())await emit({type:'unfold',fragmentId:id});});
$('connect-panels').onclick=()=>work(()=>emit({type:'contact',fragmentIds:[...selected]}));
$('clear-contact').onclick=()=>work(()=>emit({type:'separate'}));
$('save-reading').onclick=()=>work(async()=>{await emit({type:'reading',text:$('reading-text').value,fragmentIds:[...selected]});notice('Reading saved with its source panels.');});
for(const k of ['recollection','reflection'])$(k).oninput=()=>{thoughtsDirty=true;};
$('save-reflection').onclick=()=>work(async()=>{const r=$('recollection').value,f=$('reflection').value;await patch({recollection:r,reflection:f});thoughtsDirty=false;notice('Your thoughts are saved.');});
$('save-idea').onclick=()=>work(async()=>{const r=await api(base()+'/ideas',{method:'POST',body:{text:$('idea-text').value,sourceIds:[...selected]}});$('idea-text').value='';setState(r);notice('Your idea is saved separately from AI suggestions.');});
$('ask-ai').onclick=()=>mutationQueue.then(()=>ask(modes[state.mode].kind));
$('ask-reflect').onclick=()=>mutationQueue.then(()=>ask('reflect'));
$('export').onclick=()=>{if(state)window.location.href=base()+'/export';};
function openNotes(){
 notesRevision=state.revision;$('notes-title').value=state.title;$('notes-question').value=state.question;$('notes-question').disabled=!!state.original;
 $('notes-lock').textContent=state.original?'Original front notes are locked. Add your present thinking on the back.':'Write, sketch on your real paper, and enter or transcribe each panel here.';
 $('notes-fields').innerHTML=state.fragments.map(f=>`<div class="note-row"><h3>${f.id}</h3><div><label for="front-${f.id}">Original front</label><textarea id="front-${f.id}" maxlength="2000" ${state.original?'disabled':''}>${esc(f.front)}</textarea></div><div><label for="back-${f.id}">Present back</label><textarea id="back-${f.id}" maxlength="2000" ${state.mode==='study'&&state.stage!=='S4'?'disabled':''}>${esc(f.back)}</textarea></div></div>`).join('');$('notes-dialog').showModal();
}
$('edit-notes').onclick=openNotes;
$('save-notes').onclick=()=>work(async()=>{
 const fragments=state.fragments.map(f=>({id:f.id,front:$('front-'+f.id).value,back:$('back-'+f.id).value}));
 const s=await api(base(),{method:'PATCH',body:{revision:notesRevision,title:$('notes-title').value,question:$('notes-question').value,fragments}});
 $('notes-dialog').close();setState(s);await refreshRecords();notice('Notes saved.');
});
$('hardware').onclick=()=>{
 $('event-json').value=JSON.stringify({type:'fold',fragmentId:'F1',source:'simulator-console'},null,2);
 $('connection-info').textContent=`POST ${location.origin}${base()}/events\nContent-Type: application/json\nX-Fold-Token: ${state.eventToken}\n\nBrowser adapter:\nawait window.FoldRecall.foldEvents.emit({\n  type: 'fold', fragmentId: 'F1', source: 'arduino'\n});\n\nRecord ID: ${state.id}`;$('hardware-dialog').showModal();
};
$('send-event').onclick=()=>work(async()=>{await emit(JSON.parse($('event-json').value));notice('Event received.');});
window.FoldRecall={foldEvents:{emit:event=>work(()=>emit(event))},getState:()=>structuredClone(state)};
$('save-result-edit').onclick=()=>work(async()=>{const s=await api(base()+`/results/${editResult}/review`,{method:'POST',body:{review:'accepted',editedText:$('edit-result-text').value}});$('edit-result-dialog').close();setState(s);});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.source)showSource(b.dataset.source,b.dataset.result);
 if(b.dataset.review)work(async()=>setState(await api(base()+`/results/${b.dataset.result}/review`,{method:'POST',body:{review:b.dataset.review}})));
 if(b.dataset.edit){editResult=b.dataset.edit;const r=state.results.find(r=>r.id===editResult);$('edit-result-text').value=r.editedText??r.output.summary;$('edit-result-dialog').showModal();}
 if(b.dataset.history){const r=state.results.find(r=>r.id===b.dataset.history);$('ai-result').innerHTML=resultCard(r);$('ai-result').scrollIntoView({behavior:'smooth',block:'start'});}
 if(b.id==='restart-replay')work(()=>patch({mode:'replay'}));
 if(b.id==='retry-ai')ask(state.ai.kind??modes[state.mode].kind);
 if(b.id==='next-stage')work(async()=>{
  const next=stageList[stageList.indexOf(state.stage)+1];let skipWait=false;
  if(state.stage==='WAIT'&&Date.now()-Date.parse(state.study.waitStartedAt)<172800000){
   if(!confirm('The two-day waiting period has not ended. Continue early and record this protocol deviation?'))return;skipWait=true;
  }
  await patch({stage:next,skipWait});if(next==='S4')openNotes();
 });
 if(b.id==='chat-send')work(async()=>{setState(await api(base()+'/chat',{method:'POST',body:{message:$('chat-message').value}}));});
});
$('photo-input').onchange=()=>work(async()=>{
 for(const file of $('photo-input').files){
  const bitmap=await createImageBitmap(file),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),c=document.createElement('canvas');c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
  const data=c.toDataURL('image/jpeg',.85).split(',')[1];const r=await api(base()+'/photos',{method:'POST',body:{name:file.name,stage:$('photo-stage').value,mime:'image/jpeg',data}});setState(r);
 }$('photo-input').value='';notice('Photos saved. They are included in Stage S6 analysis.');
});
$('save-rating').onclick=()=>work(async()=>{setState(await api(base()+'/ratings',{method:'POST',body:{idea:$('rating-idea').value,unexpected:Number($('rating-unexpected').value),helpful:Number($('rating-helpful').value)}}));notice('Rating saved.');});
$('save-survey').onclick=()=>work(async()=>{setState(await api(base()+'/survey',{method:'POST',body:{answers:surveyQuestions.map((_,i)=>$('survey-'+i).value)}}));notice('Survey saved.');});
async function start(){
 await loadStatus();const records=await api('/api/studio/records');let id=location.hash.slice(1)||localStorage.getItem('foldable-thinking-record');
 if(!records.some(r=>r.id===id))id=records[0]?.id;
 if(!id){const s=await api('/api/studio/records',{method:'POST',body:{demo:true}});id=s.id;}
 await openRecord(id);setInterval(()=>loadStatus().catch(()=>{}),30000);
}
start().catch(e=>notice(e.message,true));
