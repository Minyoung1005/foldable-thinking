import {sourceFor,quadPoint} from './source-artwork.js';
const sheets=new Map();
function canvas(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function triangle(ctx,image,src,dst){
 const [s0,s1,s2]=src,[d0,d1,d2]=dst,det=s0[0]*(s1[1]-s2[1])+s1[0]*(s2[1]-s0[1])+s2[0]*(s0[1]-s1[1]);if(Math.abs(det)<1e-6)return;
 const coeff=values=>[(values[0]*(s1[1]-s2[1])+values[1]*(s2[1]-s0[1])+values[2]*(s0[1]-s1[1]))/det,(values[0]*(s2[0]-s1[0])+values[1]*(s0[0]-s2[0])+values[2]*(s1[0]-s0[0]))/det,(values[0]*(s1[0]*s2[1]-s2[0]*s1[1])+values[1]*(s2[0]*s0[1]-s0[0]*s2[1])+values[2]*(s0[0]*s1[1]-s1[0]*s0[1]))/det];
 const [a,c,e]=coeff([d0[0],d1[0],d2[0]]),[b,d,f]=coeff([d0[1],d1[1],d2[1]]);
 ctx.save();ctx.beginPath();ctx.moveTo(...d0);ctx.lineTo(...d1);ctx.lineTo(...d2);ctx.closePath();ctx.clip();ctx.transform(a,b,c,d,e,f);ctx.drawImage(image,0,0);ctx.restore();
}
async function register(spec){
 const image=new Image();image.src=spec.url;await image.decode();const turn=Math.abs(spec.rotation??0)===90,up=canvas(turn?image.height:image.width,turn?image.width:image.height),u=up.getContext('2d');u.translate(up.width/2,up.height/2);u.rotate((spec.rotation??0)*Math.PI/180);u.drawImage(image,-image.width/2,-image.height/2);
 const out=canvas(3072),ctx=out.getContext('2d');ctx.scale(2,2);ctx.filter=`contrast(${spec.contrast??1.2})`;const quad=spec.quad??[[0,0],[1,0],[1,1],[0,1]],steps=24;
 ctx.fillStyle='#faf8f1';ctx.fillRect(0,0,1536,1536);
 if(!spec.quad)ctx.drawImage(up,0,0,1536,1536);
 else for(let y=0;y<steps;y++)for(let x=0;x<steps;x++){
  const points=[[x/steps,y/steps],[(x+1)/steps,y/steps],[(x+1)/steps,(y+1)/steps],[x/steps,(y+1)/steps]];
  const src=points.map(([u,v])=>quadPoint(quad,u,v).map((n,i)=>n*(i?up.height:up.width))),dst=points.map(p=>p.map(n=>n*1536));
  for(const ids of [[0,1,2],[0,2,3]])triangle(ctx,up,ids.map(i=>src[i]),ids.map(i=>dst[i]));
 }
 for(const poly of spec.unobserved??[]){ctx.save();ctx.beginPath();poly.forEach((p,i)=>i?ctx.lineTo(p[0]*1536,p[1]*1536):ctx.moveTo(p[0]*1536,p[1]*1536));ctx.closePath();ctx.clip();ctx.fillStyle='#efebe5';ctx.fillRect(0,0,1536,1536);ctx.strokeStyle='#c7c0b9';ctx.lineWidth=1;for(let y=-1536;y<1536;y+=24){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(1536,y+1536);ctx.stroke();}ctx.restore();}
 return out;
}
export async function loadSourceTextures(template){const source=sourceFor(template);if(!source)return null;if(!sheets.has(template))sheets.set(template,Promise.all([...['front','back'].map(side=>[side,source[side]]),...Object.entries(source.backFragments??{}).map(([id,spec])=>['back:'+id,spec])].map(async ([key,spec])=>[key,spec?await register(spec):null])).then(Object.fromEntries).catch(error=>{sheets.delete(template);throw error;}));return sheets.get(template);}
export function paintSourcePanel(ctx,sheet,panelBounds,sourceBounds,back=false){
 if(!sheet){ctx.fillStyle='#f0ece7';ctx.fillRect(0,0,768,768);ctx.strokeStyle='#c9c1b62b';for(let y=-768;y<768;y+=30){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(768,y+768);ctx.stroke();}return;}
 const b=panelBounds,s=sourceBounds,sw=s.maxX-s.minX,sh=s.maxY-s.minY;
 // Back photographs are viewed from behind: reverse global sheet X, while
 // the mesh's existing back UV already reverses local panel X.
 const u=back?(s.maxX-b.maxX)/sw:(b.minX-s.minX)/sw,v=(s.maxY-b.maxY)/sh;
 ctx.drawImage(sheet,u*sheet.width,v*sheet.height,(b.maxX-b.minX)/sw*sheet.width,(b.maxY-b.minY)/sh*sheet.height,0,0,768,768);
}

export function paintSourceFragment(ctx,fragment,region){if(!fragment)return;ctx.drawImage(fragment,region.x*768,(region.y+region.h*.28)*768,region.w*768,region.h*.44*768);}
