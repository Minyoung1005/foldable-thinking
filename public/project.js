import {watchRecord} from './record-sync.js';
import {projectionView} from './projection-model.js';
const $=id=>document.getElementById(id);let record,watch,resultId='',connected=true,lastSync=null,scale=1,reading='summary',readingResult=null;
async function get(path){const r=await fetch(path,{cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.message||'Unable to open this paper.');return d;}
function render(){
 if(!record)return;const v=projectionView(record,{resultId,connected});$('projection').hidden=false;$('picker').hidden=true;
 $('record-title').textContent=record.title;$('mode').textContent=v.mode;$('scope').textContent=v.scope;$('input').textContent=v.input;$('action').textContent=v.action;
 $('connection').textContent=v.status;$('connection').classList.toggle('warning',!connected||(!v.current&&!!v.result)||v.pinned);
 $('ai-state').textContent=v.aiState;$('provenance').textContent=v.provenance;$('arrangement').textContent=record.ai?.status==='running'&&!v.pinned&&v.result?'Previous result · new response pending':v.result?(v.current?'Matches current arrangement':'Recorded arrangement'):'No AI response yet';
 const r=v.result;$('result-title').textContent=r?.output.title??'';$('ai-error').hidden=!v.error;$('ai-error').textContent=v.error??'';$('summary').textContent=r?.editedText??r?.output.summary??(record.ai?.status==='running'?'Waiting for the model response.':'Your next AI reading will appear here.');
 if(readingResult!==r?.id){reading='summary';readingResult=r?.id;}
 const parts=[{value:'summary',text:'Summary'},...(r?.output.observations??[]).map((_,i)=>({value:'observations:'+i,text:'Observation '+(i+1)})),...(r?.output.suggestions??[]).map((_,i)=>({value:'suggestions:'+i,text:'Possibility '+(i+1)}))];
 const partSignature=JSON.stringify(parts);if($('reading').dataset.options!==partSignature){$('reading').replaceChildren(...parts.map(o=>new Option(o.text,o.value)));$('reading').dataset.options=partSignature;}$('reading').value=reading;$('reading').disabled=!r;
 const [section,index]=reading.split(':'),point=r?.output?.[section]?.[Number(index)];
 $('reading-label').textContent=point?`${section==='suggestions'?'AI possibility':'AI observation'} ${Number(index)+1} · sources ${point.source_ids.join(' + ')}`:'';
 if(point)$('summary').textContent=point.text;
 $('question').textContent=r?.output.question??'';$('question').hidden=!r;$('uncertainty').textContent=r?.output.uncertainty??'';$('uncertainty').hidden=!r;
 $('model').textContent=r?`${r.meta?.model??'Unspecified model'} · saved ${new Date(r.at).toLocaleString()} · revision ${r.snapshot.revision}`:'Request AI from the studio. This projection view does not call the model.';
 document.body.classList.toggle('generating',connected&&!v.pinned&&record.ai?.status==='running');
 $('guide').hidden=!v.guide;if(v.guide){$('guide-progress').textContent=`${v.guide.direction} · ${v.guide.index}/${v.guide.total} · ${v.guide.phase}`;$('next-action').textContent=v.guide.nextAction?.label??'Path complete';$('guide-detail').textContent=v.guide.detail+(v.guide.waitingForReading?' Awaiting fresh stable readings.':'');}
 $('source-cards').replaceChildren();for(const card of v.sources.cards){const el=document.createElement('div');el.className='source-card';const heading=document.createElement('strong');heading.textContent=`${card.id} · ${card.side}${card.status?' · '+card.status:''}${card.excerpt?' · excerpt':''}`;const p=document.createElement('p');p.textContent=card.text||(!card.image?card.emptyLabel:'');el.append(heading,p);if(card.image){const img=document.createElement('img');img.alt=card.id+' '+card.side+' drawing';img.src=card.image;el.append(img);}$('source-cards').append(el);}
 $('source-count').textContent=v.sources.total>4?`Showing 4 of ${v.sources.total} source panels. Full notes remain in the studio.`:'';$('geometry').textContent=v.geometry;$('notes').textContent='Notes: '+v.notes;
 $('sync').textContent=lastSync?'Last sync '+new Date(lastSync).toLocaleTimeString():'Connecting…';$('studio').href='/#'+record.id;
 const options=[{value:'',text:'Follow latest'},...record.results.slice().reverse().map(r=>({value:r.id,text:`Saved ${r.kind} · ${new Date(r.at).toLocaleTimeString()}`}))];
 const signature=JSON.stringify(options);if($('history').dataset.options!==signature){$('history').replaceChildren(...options.map(o=>new Option(o.text,o.value)));$('history').dataset.options=signature;}$('history').value=resultId;
}
async function open(id){watch?.close();record=await get('/api/studio/records/'+id);resultId='';connected=true;lastSync=Date.now();history.replaceState(null,'','#'+id);$('error').textContent='';render();watch=watchRecord('/api/studio/records/'+id,{getState:()=>record,onRecord:s=>{record=s;render();},onConnection:ok=>{connected=ok;if(ok)lastSync=Date.now();render();}});}
async function choose(){const records=await get('/api/studio/records');$('picker').hidden=false;$('projection').hidden=true;for(const s of records){const button=document.createElement('button');button.textContent=s.title;button.onclick=()=>open(s.id).catch(fail);$('papers').append(button);}if(!records.length)$('papers').textContent='No papers in this browser session. Open the studio and create one first.';}
function fail(e){$('error').textContent=e.message+' Open projection from the same browser profile as your studio; records are private to each session.';}
$('reading').onchange=()=>{reading=$('reading').value;render();};
$('history').onchange=()=>{resultId=$('history').value;render();};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{$('error').textContent='Use the browser’s full-screen command if this browser does not support the button.';}};
function resize(delta){scale=Math.max(.8,Math.min(1.4,Math.round((scale+delta)*10)/10));document.documentElement.style.setProperty('--scale',scale);}
$('smaller').onclick=()=>resize(-.1);$('larger').onclick=()=>resize(.1);
function focus(hide){$('controls').hidden=hide;$('show-controls').hidden=!hide;}$('focus').onclick=()=>focus(true);$('show-controls').onclick=()=>focus(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape')focus(false);if(e.key.toLowerCase()==='h'&&!['SELECT','INPUT','TEXTAREA'].includes(e.target.tagName))focus(!$('controls').hidden);});
(location.hash?open(location.hash.slice(1)):choose()).catch(fail);
