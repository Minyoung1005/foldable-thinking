import {randomUUID} from 'node:crypto';
import {createSession,applyEvent,lockOriginal,touch,InputError} from './studio-state.js';
import {startGuidance} from './guided-replay.js';
import {configureSensor,ingestSensorBatch} from './sensor-input.js';
import {finalPreset,finalWiring} from '../public/final-presets.js';
import {syntheticReadings} from '../public/sensor-formats.js';
export function createFinalSession(body){
 const choice=body?.finalDemo,preset=finalPreset(choice?.preset);
 if(!preset||!['blank','example'].includes(choice?.notes))throw new InputError('Choose one of the three final modes and blank or example notes.');
 if(body.mode==='study')throw new InputError('Final examples use separate demo records, not study records.');
 const s=createSession({template:'grid-4x3',title:body.title??preset.title+' · '+(choice.notes==='example'?'synthetic example':'new paper'),question:choice.notes==='example'?preset.question:body.question??'',fragments:preset.notes.map((note,i)=>({id:'F'+(i+1),front:choice.notes==='example'?note:'',back:''}))});
 s.mode=preset.mode;s.autoAi=false;
 s.finalDemo={preset:preset.id,version:1,notes:choice.notes==='example'?'authored example notes':'user writing',geometry:'provisional 4×3; not the final team sculpture',inputPresets:'synthetic; not hardware measurements',history:[]};
 if(preset.id==='creativity')configureSensor(s,structuredClone(finalWiring));
 return s;
}
export function applyFinalInput(s,{action}={}){
 const preset=finalPreset(s.finalDemo?.preset),command=preset?.actions.find(a=>a.id===action);
 if(!command)throw new InputError('Choose an input belonging to this final-demo mode.');
 if(s.mode==='study')throw new InputError('Final presets are not part of the study protocol.');
 if(!s.fragments.some(f=>f.front.trim()||f.back.trim())&&!Object.values(s.ink??{}).some(sides=>Object.values(sides).some(v=>v.strokes.length)))throw new InputError('Write or draw a thought before applying example inputs.');
 if(s.finalDemo.history.length>=200)throw new InputError('Export this paper before applying more presets.');
 if(command.type==='record'&&(s.sequenceLocked||s.guidanceRecording?.actions.length||s.recordedSequence.length||s.fragments.some(f=>(s.angles[f.id]??180)!==180)))throw new InputError('The example path needs an untouched flat sheet. Your existing path is preserved; use guidance or start a new paper.');
 if(command.type==='contacts'&&(s.sensor?.config.source!=='synthetic'||s.sensor.config.debounceMs!==finalWiring.debounceMs||s.sensor.config.minSamples!==finalWiring.minSamples||JSON.stringify(s.sensor.config.wires)!==JSON.stringify(finalWiring.wires)||JSON.stringify(s.sensor.config.pairs)!==JSON.stringify(finalWiring.pairs)))throw new InputError('Example contacts require the original synthetic mapping. Use the input workbench for your own configuration.');
 if(command.type==='guide')startGuidance(s,{direction:command.direction});
 else if(command.type==='contacts'){
  // Deliberately simulated time/value pairs, never claimed as acquired data.
  const at=Math.max(Date.now(),...Object.values(s.sensor.pairs).map(p=>p.atMs+1));
  const readings=finalWiring.pairs.flatMap((p,i)=>syntheticReadings(p.wireIds,i===command.pair,at,randomUUID()));
  const receipt=ingestSensorBatch(s,{samples:readings});if(receipt.transitions.some(t=>t.contact))lockOriginal(s);
 }else{
  const states=command.type==='flat'?s.fragments.filter(f=>f.id!=='F1').map(f=>[f.id,180]):command.states;
  for(const [fragmentId,angle] of states)applyEvent(s,{type:'angle',fragmentId,angle,source:'synthetic-final-preset'});
 }
 s.finalDemo.history.push({action,at:new Date().toISOString(),source:command.type==='guide'?'guide selection':'synthetic-final-preset'});touch(s);
 return s;
}
