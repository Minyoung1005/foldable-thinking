// Electrical contact evidence is separate from geometric angles and visibility.
import {randomUUID} from 'node:crypto';
import {observeGuidance,refreshGuidance} from './guided-replay.js';
const fail=message=>{throw Object.assign(new Error(message),{status:400});};
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const pairKey=(a,b)=>[a,b].sort().join('|');
const sources=['synthetic','recorded','live'];
export function sensorContacts(s){
 const sensor=s.sensor;if(!sensor)return [];
 return Object.values(sensor.pairs).filter(p=>p.contact===true&&(sensor.config.source!=='live'||Date.now()-Date.parse(p.receivedAt)<5000)).sort((a,b)=>a.changedAtMs-b.changedAtMs).map(p=>({
  wireIds:p.wireIds,panels:p.wireIds.map(id=>sensor.config.wires.find(w=>w.id===id)),
  conductivity:p.value,source:sensor.config.source,atMs:p.atMs,
 }));
}
export function sensorEvidenceCurrent(s,snap){
 const current=sensorContacts(s);
 return (snap.sensorContacts??[]).filter(c=>c.source==='live').every(c=>current.some(p=>p.source==='live'&&pairKey(...p.wireIds)===pairKey(...c.wireIds)));
}
export function confirmedGroups(s){
 const groups=[...s.groups,...sensorContacts(s).map(p=>p.panels.map(w=>w.panelId))];
 return groups.filter((g,i)=>groups.findIndex(h=>[...h].sort().join(',')===[...g].sort().join(','))===i);
}
export function configureSensor(s,body){
 if(s.mode==='study')fail('Sensor input is not enabled for the study protocol. Use a separate demo record.');
 if(s.sensor?.samples.length)fail('Start a new paper to change a recorded wiring configuration; existing evidence is preserved.');
 if(!body||!sources.includes(body.source))fail('Choose synthetic, recorded or live input.');
 if(!Array.isArray(body.wires)||body.wires.length<2||body.wires.length>48)fail('Provide 2–48 wire mappings.');
 const seen=new Set();
 const wires=body.wires.map(w=>{
  if(!w||typeof w.id!=='string'||! /^[A-Za-z0-9_-]{1,24}$/.test(w.id)||seen.has(w.id))fail('Wire IDs must be unique short letters/numbers.');
  if(!s.fragments.some(f=>f.id===w.panelId)||!['front','back'].includes(w.side))fail('Map each wire to a known panel and front/back side.');
  seen.add(w.id);return {id:w.id,panelId:w.panelId,side:w.side};
 });
 if(!Array.isArray(body.pairs)||!body.pairs.length||body.pairs.length>100)fail('Provide 1–100 explicitly observable wire pairs.');
 const used=new Set();
 const pairs=body.pairs.map(p=>{
  if(!p||!Array.isArray(p.wireIds)||p.wireIds.length!==2||p.wireIds[0]===p.wireIds[1]||p.wireIds.some(id=>!seen.has(id)))fail('Each pair needs two mapped wires.');
  if(wires.find(w=>w.id===p.wireIds[0]).panelId===wires.find(w=>w.id===p.wireIds[1]).panelId)fail('A contact must connect two different panels.');
  const key=pairKey(...p.wireIds);if(used.has(key))fail('Duplicate wire pair.');used.add(key);
  if(!['higher','lower'].includes(p.closedWhen)||!finite(p.closeThreshold)||!finite(p.openThreshold)||p.closeThreshold<0||p.openThreshold<0||p.closeThreshold>1e6||p.openThreshold>1e6)fail('Provide finite thresholds and higher/lower contact polarity.');
  if(p.closedWhen==='higher'?p.closeThreshold<=p.openThreshold:p.closeThreshold>=p.openThreshold)fail('Thresholds must leave a hysteresis band.');
  return {wireIds:[...p.wireIds].sort(),closedWhen:p.closedWhen,closeThreshold:p.closeThreshold,openThreshold:p.openThreshold};
 });
 const debounceMs=body.debounceMs??100,minSamples=body.minSamples??3;
 if(!finite(debounceMs)||debounceMs<20||debounceMs>5000||!Number.isInteger(minSamples)||minSamples<2||minSamples>20)fail('Use 20–5000 ms and 2–20 samples for debounce.');
 s.sensor={config:{source:body.source,wires,pairs,debounceMs,minSamples,calibration:'user-supplied; not independently verified'},pairs:{},samples:[]};
 return s.sensor.config;
}
export function ingestSensorBatch(s,body){
 if(s.mode==='study')fail('Use a separate demo record for sensor input.');
 if(!s.sensor)fail('Configure the wiring and thresholds first.');
 if(!Array.isArray(body?.samples)||!body.samples.length||body.samples.length>100)fail('Send 1–100 readings per batch.');
 const {config}=s.sensor;const transitions=[];let accepted=0,duplicates=0;
 for(const raw of body.samples){
  if(!raw||typeof raw.sampleId!=='string'||! /^[A-Za-z0-9_-]{1,100}$/.test(raw.sampleId)||!Array.isArray(raw.wireIds)||raw.wireIds.length!==2||raw.wireIds.some(id=>typeof id!=='string')||!finite(raw.value)||raw.value<0||raw.value>1e6||!finite(raw.atMs)||raw.atMs<0||raw.atMs>Number.MAX_SAFE_INTEGER)fail('Each reading needs sampleId, two wireIds, finite value and nonnegative atMs.');
  const key=pairKey(...raw.wireIds),rule=config.pairs.find(p=>pairKey(...p.wireIds)===key);
  if(!rule)fail('This wire pair is not in the configured observable pairs.');
  const previous=s.sensor.samples.find(p=>p.sampleId===raw.sampleId);
  if(previous){if(previous.value!==raw.value||previous.atMs!==raw.atMs||pairKey(...previous.wireIds)!==key)fail('A sample ID cannot be reused with different data.');duplicates++;continue;}
  if(s.sensor.samples.length>=5000)fail('This demo record reached 5,000 raw readings. Export and start a new paper.');
  const p=s.sensor.pairs[key]??{wireIds:rule.wireIds,contact:null,atMs:-1,candidate:null,count:0,since:0};
  if(raw.atMs<=p.atMs)fail('Readings for a wire pair must have strictly increasing atMs.');
  // After a gap the last contact is unknown. One new byte must not resurrect
  // stale evidence; require a complete stable window before confirming again.
  if(config.source==='live'&&p.receivedAt&&Date.now()-Date.parse(p.receivedAt)>=5000){p.contact=null;p.candidate=null;p.count=0;}
  const closed=rule.closedWhen==='higher'?raw.value>=rule.closeThreshold:raw.value<=rule.closeThreshold;
  const open=rule.closedWhen==='higher'?raw.value<=rule.openThreshold:raw.value>=rule.openThreshold;
  const candidate=closed?true:open?false:null;
  if(candidate===null||candidate===p.contact){p.candidate=null;p.count=0;}
  else if(candidate!==p.candidate){p.candidate=candidate;p.count=1;p.since=raw.atMs;}
  else p.count++;
  p.value=raw.value;p.atMs=raw.atMs;p.receivedAt=new Date().toISOString();
  let action=null;
  if(p.candidate!==null&&p.count>=config.minSamples&&raw.atMs-p.since>=config.debounceMs){
   const was=p.contact;p.contact=p.candidate;p.changedAtMs=raw.atMs;p.candidate=null;p.count=0;
   transitions.push({wireIds:rule.wireIds,contact:p.contact,previous:was,atMs:raw.atMs,value:raw.value});
   action={kind:'contact',wireIds:rule.wireIds,closed:p.contact,previous:was,source:config.source};
  }
  s.sensor.pairs[key]=p;s.sensor.samples.push({sampleId:raw.sampleId,wireIds:rule.wireIds,value:raw.value,atMs:raw.atMs,receivedAt:new Date().toISOString()});accepted++;
  if(action)observeGuidance(s,action);else refreshGuidance(s);
 }
 for(const t of transitions){
  if(s.events.length>=10000)fail('Export this paper before recording more events.');
  s.events.push({id:randomUUID(),type:'sensor-contact',at:new Date().toISOString(),source:config.source,...t});
 }
 return {accepted,duplicates,transitions,source:config.source,sampleCount:s.sensor.samples.length};
}
