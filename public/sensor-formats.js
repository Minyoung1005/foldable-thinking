// This fixture is deliberately synthetic. It is not Eleanor's wiring/calibration.
export const exampleWiring={source:'synthetic',debounceMs:100,minSamples:3,wires:[{id:'W1',panelId:'F2',side:'front'},{id:'W2',panelId:'F3',side:'front'},{id:'W3',panelId:'F6',side:'back'}],pairs:[{wireIds:['W1','W2'],closedWhen:'higher',closeThreshold:600,openThreshold:300},{wireIds:['W1','W3'],closedWhen:'higher',closeThreshold:600,openThreshold:300}]};
export function parseSensorCSV(text,prefix='csv'){
 if(typeof text!=='string'||text.length>1000000)throw Error('Use a CSV under 1 MB.');
 const rows=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
 const header=rows.shift()?.trim();if(header!=='at_ms,wire_1,wire_2,conductivity')throw Error('CSV header must be: at_ms,wire_1,wire_2,conductivity');
 if(!rows.length||rows.length>1000)throw Error('Use 1–1000 data rows.');
 let previous=-1;
 return rows.map((row,i)=>{
  const fields=row.split(',').map(v=>v.trim());
  if(fields.length!==4||fields.some(v=>!v)||!fields.filter((_,n)=>n===0||n===3).every(v=>Number.isFinite(Number(v)))||!fields.slice(1,3).every(v=>/^[A-Za-z0-9_-]{1,24}$/.test(v)))throw Error(`Invalid row ${i+2}. Export a plain four-column CSV.`);
  const [at,a,b,value]=fields;if(Number(at)<previous)throw Error(`Timestamps must be sorted (row ${i+2}).`);previous=Number(at);if(Number(at)<0||Number(value)<0)throw Error(`Negative value at row ${i+2}.`);
  return {sampleId:`${prefix}_${i}`,atMs:Number(at),wireIds:[a,b],value:Number(value)};
 });
}
export function syntheticReadings(wireIds,contact,atMs,prefix){return [0,50,100].map((dt,i)=>({sampleId:`${prefix}_${i}`,atMs:atMs+dt,wireIds,value:contact?750:50}));}
