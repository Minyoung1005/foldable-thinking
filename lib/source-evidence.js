import {hasSourceInk} from '../public/paper-catalog.js';
import {readFileSync} from 'node:fs';
import {sourceFor} from '../public/source-artwork.js';
import {paperModel} from '../public/paper-models.js';
const cache=new Map();
// Only compile-time allowlisted source paths are read, never user-supplied paths.
export function sourceEvidence(template){
 const source=sourceFor(template);if(!source||!hasSourceInk(template))return {images:[],record:null};
 const model=paperModel(template),bounds=model.sourceBounds;
 const images=['front','back'].filter(side=>source[side]).map(side=>{
  const spec=source[side];if(!cache.has(spec.url))cache.set(spec.url,readFileSync(new URL('../public'+spec.url,import.meta.url)).toString('base64'));
  return {media_type:spec.url.endsWith('.png')?'image/png':'image/jpeg',data:cache.get(spec.url),label:`Original ${template} ${side} source photograph. Rotate ${spec.rotation??0} degrees clockwise to read upright. This is reference evidence, not a current camera frame.`};
 });
 for(const url of new Set(Object.values(source.backFragments??{}).map(f=>f.url))){if(!cache.has(url))cache.set(url,readFileSync(new URL('../public'+url,import.meta.url)).toString('base64'));images.push({media_type:'image/jpeg',data:cache.get(url),label:'Original reverse-side fragments from '+url+'; use backFragments registration and partial reading metadata, not imagined missing text.'});}
 return {images,record:{description:source.description,backFragments:source.backFragments,provenance:'User-supplied original paper photographs; pixel artwork is separate from later typed notes.',registration:Object.fromEntries(['front','back'].map(side=>[side,source[side]??{unobserved:true}])),bounds,panels:model.panels.map(p=>({id:p.id,polygon:p.points})),mapping:'Panel coordinates use the upright front sheet, +Y up. Back images mirror global X. Source quad gives normalized corners in the rotated photo. Local panel text may cross a crease. Cite a panel only when spatially supported; mark uncertainty rather than assigning unreadable text.',limits:'Unphotographed back and hatched occlusions are unobserved. Kinematic geometry and source registration are estimates. Photographed folds are not the current simulator state. Later typed notes and pen strokes are additions, not transcriptions. The source photos do not establish new contact groups.'}};
}
