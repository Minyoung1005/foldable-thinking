import {exampleWiring,parseSensorCSV,syntheticReadings} from './sensor-formats.js';
import {watchRecord} from './record-sync.js';
const $=id=>document.getElementById(id);let state,watch,rows=[],playing=false,cancel=false,stopTimer;const session=crypto.randomUUID();
const base=()=>'/api/studio/records/'+state.id;
function notice(message,error=false){$('notice').textContent=message;$('notice').classList.toggle('error',error);}
async function api(url,method='GET',body){const r=await fetch(url,{method,headers:{'Content-Type':'application/json',...(state?{'X-Fold-Token':state.eventToken}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const d=await r.json();if(!r.ok)throw Error(d.message||'Request failed');return d;}
function draw(){
 $('record-title').textContent=state.title;$('paper-link').href='/#'+state.id;$('export').href=base()+'/export';
 const sensor=state.sensor,config=sensor?.config;
 $('source').textContent=config?{synthetic:'SYNTHETIC · not hardware',recorded:'RECORDED DATA',live:'LIVE INPUT · unverified'}[config.source]:'Not configured';
 $('mapping-state').textContent=config?`${config.wires.length} wires · ${config.pairs.length} configured pairs · ${config.debounceMs} ms debounce`:'Configure your wire map first.';
 const choices=config?.pairs.map((p,i)=>({value:String(i),text:p.wireIds.join(' ↔ ')}))??[];
 if(JSON.stringify(choices)!==$ ('pair').dataset.choices){$('pair').replaceChildren(...choices.map(p=>new Option(p.text,p.value)));$('pair').dataset.choices=JSON.stringify(choices);}
 $('count').textContent=(sensor?.sampleCount??0)+' readings';$('save-config').disabled=Boolean(sensor?.sampleCount)||playing;
 $('synthetic-controls').hidden=config?.source!=='synthetic';$('recorded-controls').hidden=config?.source!=='recorded';$('live-help').hidden=config?.source!=='live';$('live-controls').hidden=config?.source!=='live';
 $('contacts').replaceChildren();const pairs=Object.values(sensor?.pairs??{});
 for(const pair of pairs){const li=document.createElement('li');const names=pair.wireIds.map(id=>{const w=config.wires.find(w=>w.id===id);return `${id} (${w.panelId} ${w.side})`;});li.textContent=`${names.join(' ↔ ')}: ${config.source==='live'&&Date.now()-Date.parse(pair.receivedAt)>5000?'STALE — awaiting readings':pair.contact===null?'not yet stable':pair.contact?'CONTACT':'separate'} · raw ${pair.value}`;$('contacts').append(li);}
 if(!pairs.length){const li=document.createElement('li');li.textContent='No readings yet.';$('contacts').append(li);}
 const g=state.guideView;$('guide-status').textContent=g?`${g.direction} · ${g.index}/${g.total} · ${g.phase}\n${g.nextAction?.label??'Path complete'}\n${g.detail}${g.waitingForReading?' Awaiting a fresh stable reading.':''}`:'Record an initial separate state, then touch and release to capture a contact path.';
 $('guide-cue').disabled=!g||state.ai.status==='running';for(const id of ['guide-refold','guide-unfold'])$(id).disabled=playing;
 const busy=state.ai.status==='running';$('ask').disabled=busy||!state.activeSensorContacts?.length;
 if(busy)$('ai').textContent='AI is reading the confirmed contacts…';else if(state.ai.error)$('ai').textContent=state.ai.error;else if(state.results.length){const r=state.results.at(-1);$('ai').textContent=((r.stale||r.snapshot.revision!==state.revision)?'Earlier contact state\n\n':'')+r.output.summary+'\n\n'+r.output.question;}
 for(const id of ['contact','separate','cycle','new-sensor','new-recording'])$(id).disabled=playing;
 $('replay').disabled=playing||!rows.length;$('stop').disabled=!playing;
}
function setState(s){state=s;draw();}
async function open(id){watch?.close();setState(await api('/api/studio/records/'+id));location.hash=id;$('config').value=JSON.stringify(state.sensor?.config??exampleWiring,null,2);watch=watchRecord(base(),{getState:()=>state,onRecord:setState});}
async function create(source){const s=await api('/api/studio/records','POST',{title:source==='synthetic'?'Synthetic contact test':'Recorded conductivity replay',template:'grid-4x3'});await open(s.id);setState(await api(base(),'PATCH',{autoAi:false}));$('config').value=JSON.stringify({...exampleWiring,source},null,2);rows=[];if(source==='synthetic')await configure();else{$('configuration').open=true;notice('Replace the example wiring and thresholds before applying. CSV readings must match your map.');}}
async function configure(){const config=JSON.parse($('config').value);setState(await api(base()+'/sensor/config','POST',config));$('configuration').open=false;notice('Configuration applied. It locks after the first reading.');}
async function samples(readings){const result=await api(base()+'/sensor/samples','POST',{samples:readings});setState(result.record);notice(`${result.receipt.accepted} readings accepted · ${result.receipt.transitions.length} stable transitions`);}
function at(){return Math.max(Date.now(),...Object.values(state.sensor?.pairs??{}).map(p=>p.atMs+1));}
async function simulate(contact){const rule=state.sensor.config.pairs[Number($('pair').value)];if(!rule)throw Error('This example control requires its default pair map. Use CSV or NDJSON for a custom map.');await samples(syntheticReadings(rule.wireIds,contact,at(),crypto.randomUUID()).map(s=>({...s,value:contact?rule.closeThreshold:rule.openThreshold})));}
async function play(){
 if(!rows.length)return;playing=true;cancel=false;draw();const started=performance.now(),first=rows[0].atMs;let previous=first;
 try{for(let i=0;i<rows.length&&!cancel;i++){const row=rows[i];const wait=Math.max(0,row.atMs-first-(performance.now()-started));if(row.atMs-previous>30000)throw Error('Gaps over 30 seconds require a shorter recording.');await new Promise(r=>{stopTimer=setTimeout(r,wait);window.stopReplayWait=r;});if(cancel)break;await samples([row]);previous=row.atMs;$('progress').value=(i+1)/rows.length;}}
 finally{playing=false;window.stopReplayWait=null;draw();}
}
function action(id,fn){$(id).onclick=()=>Promise.resolve().then(()=>{if(!state&&!['new-sensor','new-recording'].includes(id))throw Error('Start a new test paper first.');return fn();}).catch(e=>notice(e.message,true));}
action('new-sensor',()=>create('synthetic'));action('new-recording',()=>create('recorded'));action('save-config',configure);action('contact',()=>simulate(true));action('separate',()=>simulate(false));action('replay',play);
action('cycle',async()=>{playing=true;draw();try{await simulate(true);await new Promise(r=>setTimeout(r,1200));await simulate(false);}finally{playing=false;draw();}});
$('stop').onclick=()=>{cancel=true;clearTimeout(stopTimer);window.stopReplayWait?.();};
for(const direction of ['refold','unfold'])action('guide-'+direction,async()=>setState(await api(base()+'/guidance','POST',{direction})));
action('guide-cue',async()=>{await api(base()+'/ai/cue','POST',{});setState(await api(base()));});
action('ask',async()=>{await api(base()+'/ai/combine','POST',{});setState(await api(base()));});
$('csv').onchange=async()=>{try{const f=$('csv').files[0];if(!f)return;if(f.size>1000000)throw Error('Use a CSV under 1 MB.');rows=parseSensorCSV(await f.text(),session);$('progress').value=0;draw();notice(`${rows.length} recorded readings loaded.`);}catch(e){rows=[];draw();notice(e.message,true);}};
$('config').value=JSON.stringify(exampleWiring,null,2);
if(location.hash)open(location.hash.slice(1)).catch(e=>notice(e.message,true));

let port,reader;
action('serial-connect',async()=>{
 if(!navigator.serial)throw Error('Web Serial is available in supported Chrome/Edge browsers. Use the local Python bridge otherwise.');
 if(state.sensor?.config.source!=='live')throw Error('Configure live input first.');
 port=await navigator.serial.requestPort();await port.open({baudRate:115200});reader=port.readable.getReader();
 playing=true;draw();$('serial-connect').disabled=true;$('serial-stop').disabled=false;$('serial-status').textContent='Connected · waiting for raw readings';
 const decoder=new TextDecoder();let buffer='';
 try{while(reader){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});if(buffer.length>100000)throw Error('Serial input exceeds the 100 KB buffer limit.');
 const lines=buffer.split('\n');buffer=lines.pop();let batch=[];
 for(const line of lines){if(!line.trim())continue;const sample=JSON.parse(line);sample.sampleId??=crypto.randomUUID();batch.push(sample);if(batch.length===100){await samples(batch);batch=[];}}
 if(batch.length)await samples(batch);
 $('serial-status').textContent='Receiving readings · live source, not independently calibrated';
 }}finally{reader?.releaseLock();reader=null;await port?.close();port=null;playing=false;draw();$('serial-connect').disabled=false;$('serial-stop').disabled=true;$('serial-status').textContent='Disconnected · live contacts expire after 5 seconds';}
});
$('serial-stop').onclick=()=>reader?.cancel();
