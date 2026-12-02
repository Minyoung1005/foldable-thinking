import {panelCuts} from './eleanor-pattern.js';
import * as THREE from 'three';
import {OrbitControls} from '/vendor/three/OrbitControls.js';
import {paperModel,bounds} from './paper-models.js';
import {loadSourceTextures,paintSourcePanel,paintSourceFragment} from './source-textures.js';
import {sourceFor} from './source-artwork.js';
import {haoranPoint} from './original-kinematics.js';
import {fortuneTriangles} from './fortune-rigid.js';
import {fortunePoint,fortunePose,splitTriangle} from './paper-kinematics.js';
const inkColors=['#29352f','#315fbb','#b45b40'];
// Seeded fiber height map: stable across frames and shared by every paper face.
function paperGrain(){
 const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d'),data=ctx.createImageData(512,512);let seed=834;
 for(let i=0;i<data.data.length;i+=4){seed=(Math.imul(1664525,seed)+1013904223)>>>0;const v=110+(seed%37);data.data[i]=data.data[i+1]=data.data[i+2]=v;data.data[i+3]=255;}
 ctx.putImageData(data,0,0);const texture=new THREE.CanvasTexture(c);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(3,3);return texture;
}
function workbenchTexture(){
 const c=document.createElement('canvas');c.width=c.height=2048;const ctx=c.getContext('2d');ctx.fillStyle='#252b36';ctx.fillRect(0,0,2048,2048);
 for(let x=0;x<=2048;x+=16){ctx.strokeStyle=x%64===0?'#ffffff06':'#ffffff03';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,2048);ctx.moveTo(0,x);ctx.lineTo(2048,x);ctx.stroke();}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;
}
const font='"Comic Sans MS", "Chalkboard SE", cursive';
function polyGeometry(points,origin=[0,0],back=false){
 const shape=new THREE.Shape();points.forEach((p,i)=>i?shape.lineTo(p[0]-origin[0],p[1]-origin[1]):shape.moveTo(p[0]-origin[0],p[1]-origin[1]));shape.closePath();
 const g=new THREE.ShapeGeometry(shape),pos=g.attributes.position,b=bounds(points);
 const uv=[];for(let i=0;i<pos.count;i++){let u=(pos.getX(i)+origin[0]-b.minX)/(b.maxX-b.minX);uv.push(back?1-u:u,(pos.getY(i)+origin[1]-b.minY)/(b.maxY-b.minY));}g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));return g;
}
function wrap(ctx,text,x,y,width,lineHeight,maxY){
 for(const paragraph of text.split('\n')){
  let line='';for(const word of paragraph.split(/\s+/)){const trial=line?line+' '+word:word;if(ctx.measureText(trial).width>width&&line){ctx.fillText(line,x,y);line=word;y+=lineHeight;}else line=trial;if(y>maxY)return;}
  ctx.fillText(line,x,y);y+=lineHeight;
 }
}
function textRegion(points,b,back){
 const ps=points.map(p=>[back?1-(p[0]-b.minX)/(b.maxX-b.minX):(p[0]-b.minX)/(b.maxX-b.minX),1-(p[1]-b.minY)/(b.maxY-b.minY)]);
 function span(y){const xs=[];for(let i=0;i<ps.length;i++){const a=ps[i],c=ps[(i+1)%ps.length];if((a[1]<=y&&c[1]>y)||(c[1]<=y&&a[1]>y))xs.push(a[0]+(y-a[1])*(c[0]-a[0])/(c[1]-a[1]));}return xs.length?[Math.min(...xs),Math.max(...xs)]:[1,0];}
 let best={x:.2,y:.2,w:.6,h:.6},score=0;
 for(let lo=1;lo<18;lo++){let left=0,right=1;for(let hi=lo;hi<20;hi++){const range=span(hi/20);left=Math.max(left,range[0]+.06);right=Math.min(right,range[1]-.06);const w=right-left,h=(hi-lo)/20-.04,v=w*h;if(w>.18&&h>.12&&v>score){score=v;best={x:left,y:lo/20+.02,w,h};}}}
 return best;
}
function writeInRegion(ctx,text,region,ratio){
 const x=region.x*768,y=region.y*768/ratio,w=region.w*768,h=region.h*768/ratio;
 let size=Math.min(52,Math.max(26,h/2.6));const words=text.split(/\s+/);let lines=[];
 while(size>=19){ctx.font=`${size}px ${font}`;lines=[''];for(const word of words){let last=lines.length-1,trial=lines[last]?lines[last]+' '+word:word;if(ctx.measureText(trial).width>w&&lines[last])lines.push(word);else lines[last]=trial;}if(lines.length*size*1.35<=h)break;size-=2;}
 const max=Math.max(1,Math.floor(h/(size*1.35)));ctx.textBaseline='top';for(let i=0;i<Math.min(lines.length,max);i++)ctx.fillText(i===max-1&&lines.length>max?lines[i].replace(/\s+\S*$/,'')+'…':lines[i],x,y+i*size*1.35,w);
}
function fortuneGeometry(points,back,rigid=false){
 const b=bounds(points),positions=(rigid?fortuneTriangles(points):splitTriangle(points)).flat(2),g=new THREE.BufferGeometry(),xyz=[],uv=[];
 for(let i=0;i<positions.length;i+=2){const x=positions[i],y=positions[i+1];xyz.push(x,y,0);const u=(x-b.minX)/(b.maxX-b.minX);uv.push(back?1-u:u,(y-b.minY)/(b.maxY-b.minY));}
 g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();g.userData.original=xyz;return g;
}
export function inkImage(strokes){const c=document.createElement('canvas');c.width=c.height=768;const ctx=c.getContext('2d');ctx.fillStyle='#fffdf6';ctx.fillRect(0,0,768,768);paintStrokes(ctx,strokes);return c.toDataURL('image/png');}
function paintStrokes(ctx,strokes){for(const stroke of strokes){ctx.strokeStyle=stroke.color;ctx.fillStyle=stroke.color;ctx.lineWidth=stroke.width*1.5;ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();stroke.points.forEach((p,i)=>i?ctx.lineTo(p[0]*768,p[1]*768):ctx.moveTo(p[0]*768,p[1]*768));if(stroke.points.length===1){const p=stroke.points[0];ctx.arc(p[0]*768,p[1]*768,ctx.lineWidth/2,0,Math.PI*2);ctx.fill();}else ctx.stroke();}}
export class PaperScene{
 constructor(container,callbacks){
  this.container=container;this.cb=callbacks;this.nodes=new Map();this.hitMeshes=[];this.tool='move';this.selected='F1';this.chosen=new Set();this.penColor=inkColors[0];this.penWidth=4;this.gesture=null;this.strokesPreview=null;
  this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#151923');this.scene.fog=new THREE.Fog('#151923',16,38);this.grain=paperGrain();
  this.camera=new THREE.PerspectiveCamera(36,1,.1,100);this.camera.position.set(4.8,6.3,6.3);
  this.renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.VSMShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.08;
  this.renderer.domElement.setAttribute('aria-label','Interactive 3D paper. Use the panel buttons and fold slider for keyboard access.');container.prepend(this.renderer.domElement);
  this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.dampingFactor=.09;this.controls.minDistance=.8;this.controls.maxDistance=35;this.controls.target.set(0,.15,0);this.controls.maxPolarAngle=Math.PI-.03;this.controls.minPolarAngle=.03;
  this.scene.add(new THREE.HemisphereLight(0xdde5ff,0x777080,.95));
  const key=new THREE.DirectionalLight(0xffedd5,3.1);key.position.set(-3,7,4);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.1,far:25});key.shadow.normalBias=.015;key.shadow.bias=-.0002;key.shadow.radius=7;key.shadow.blurSamples=8;key.shadow.intensity=.68;this.scene.add(key);
  const fill=new THREE.DirectionalLight(0xd6ceff,.85);fill.position.set(4,2,-4);this.scene.add(fill);
  const underside=new THREE.DirectionalLight(0xe8e5ff,1.8);underside.position.set(0,-6,2);this.scene.add(underside);
  this.root=new THREE.Group();this.root.rotation.x=-Math.PI/2;this.root.position.y=.45;this.scene.add(this.root);
  // Matte graphite workbench; hidden below the sheet so flipping remains unobstructed.
  this.floor=new THREE.Mesh(new THREE.PlaneGeometry(40,40),new THREE.MeshStandardMaterial({map:workbenchTexture(),roughness:.94,metalness:.05,emissive:0x151923,emissiveIntensity:.65,side:THREE.DoubleSide}));this.floor.rotation.x=-Math.PI/2;this.floor.position.y=-1.4;this.floor.receiveShadow=true;this.scene.add(this.floor);
  this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();
  this.labels=document.createElement('div');this.labels.className='scene-labels';container.append(this.labels);
  const c=this.renderer.domElement;
  c.addEventListener('pointerdown',e=>this.down(e),true);c.addEventListener('pointermove',e=>this.move(e),true);c.addEventListener('pointerup',e=>this.up(e),true);c.addEventListener('pointercancel',()=>this.cancel(),true);
  c.addEventListener('lostpointercapture',()=>{if(this.gesture)this.cancel();});
  this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);this.resize();this.animate();
 }
 resize(){const w=this.container.clientWidth,h=this.container.clientHeight;if(!w||!h)return;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h);this.camera.setViewOffset(w,h,w<700?-24:0,0,w,h);this.needsFit=true;}
 clear(){for(const n of this.nodes.values())for(const t of Object.values(n.textures))t.dispose();this.root.traverse(o=>{o.geometry?.dispose();if(o.material){const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>m.dispose());}});this.root.clear();this.nodes.clear();this.hitMeshes=[];this.labels.replaceChildren();}
 build(template,count){
  this.cancel();this.clear();this.template=template;this.model=paperModel(template,count);this.formation=0;this.opening=0;this.lastFortunePose=null;this.sourceSheets=null;
  if(sourceFor(template)&&!this.model.cleanSurface)loadSourceTextures(template).then(sheets=>{if(this.template!==template)return;this.sourceSheets=sheets;for(const n of this.nodes.values())for(const side of ['front','back'])this.texture(n.id,side);}).catch(error=>{console.error('Original image could not load',error);this.container.dataset.sourceError='Original photograph unavailable';});
  if(this.model.base.length){const base=new THREE.Mesh(polyGeometry(this.model.base),new THREE.MeshStandardMaterial({color:0xf8f0df,bumpMap:this.grain,bumpScale:.012,roughness:.94,side:THREE.DoubleSide}));base.castShadow=base.receiveShadow=true;this.root.add(base);}
  this.model.panels.forEach((p,i)=>{
   const origin=this.model.deform?[0,0]:p.hinge[0],parent=this.nodes.get(p.parent),g=new THREE.Group();
   g.position.set(origin[0]-(parent?.origin[0]??0),origin[1]-(parent?.origin[1]??0),0);(parent?.group??this.root).add(g);
   const node={id:p.id,fixed:p.fixed??false,group:g,origin,axis:new THREE.Vector3(p.hinge[1][0]-origin[0],p.hinge[1][1]-origin[1],0).normalize(),angle:180,target:180,direction:p.defaultDirection??1,textures:{},meshes:{},cache:{},points:p.points};
   for(const side of ['front','back']){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=sourceFor(template)&&!this.model.cleanSurface?1536:768;const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());node.textures[side]=texture;
    const mat=new THREE.MeshStandardMaterial({map:texture,bumpMap:this.grain,bumpScale:.012,roughness:.94,metalness:0,side:side==='front'?THREE.FrontSide:THREE.BackSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
    const mesh=new THREE.Mesh(this.model.deform?fortuneGeometry(p.points,side==='back',this.model.deform==='fortune'):polyGeometry(p.points,origin,side==='back'),mat);mesh.position.z=this.model.deform==='fortune'?0:side==='front'?.003:-.003;if(this.model.deform==='fortune'){mat.polygonOffsetFactor=-(i+1)*.3-(side==='front'?.1:0);mat.polygonOffsetUnits=mat.polygonOffsetFactor;}if(template==='eleanor-original'){mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\nfloat inkAmount=1.0-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)); diffuseColor.rgb *= mix(1.0,0.18,smoothstep(0.03,0.45,inkAmount));');};mat.customProgramCacheKey=()=>'legible-source-ink-v1';}mesh.castShadow=true;mesh.receiveShadow=this.model.deform!=='fortune';mesh.userData={id:p.id,side};g.add(mesh);this.hitMeshes.push(mesh);node.meshes[side]=mesh;
   }
   node.outlineSource=this.model.deform?[...p.points.flatMap((q,i)=>[q,q.map((v,d)=>(v+p.points[(i+1)%p.points.length][d])/2)]),p.points[0]]:[...p.points,p.points[0]];
   const pts=node.outlineSource.map(q=>new THREE.Vector3(q[0]-origin[0],q[1]-origin[1],.005));
   if(this.model.cuts){const segments=panelCuts(p.points,this.model.cuts).flat().map(q=>new THREE.Vector3(q[0]-origin[0],q[1]-origin[1],.01));g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(segments),new THREE.LineBasicMaterial({color:0x46394b})));}
   node.outline=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0xb8aa98,transparent:true,opacity:.7}));g.add(node.outline);
   node.creaseSource=this.model.deform?[p.hinge[0],p.hinge[0].map((v,d)=>(v+p.hinge[1][d])/2),p.hinge[1]]:p.hinge;
   if(this.model.deform==='fortune'){const edges=new Map();for(const t of fortuneTriangles(p.points))for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3],key=[a.join(','),b.join(',')].sort().join('|');edges.set(key,[a,b]);}node.creaseSource=[...edges.values()].flat();}
   const crease=new (this.model.deform==='fortune'?THREE.LineSegments:THREE.Line)(new THREE.BufferGeometry().setFromPoints(node.creaseSource.map(q=>new THREE.Vector3(q[0]-origin[0],q[1]-origin[1],.012))),new THREE.LineDashedMaterial({color:0x9c8d9e,dashSize:.065,gapSize:.045,transparent:true,opacity:.8}));crease.computeLineDistances();g.add(crease);node.crease=crease;
   if(p.guides){const guides=p.guides.flatMap(line=>line.map(q=>new THREE.Vector3(q[0]-origin[0],q[1]-origin[1],.014)));const guide=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(guides),new THREE.LineDashedMaterial({color:0xa69aaf,dashSize:.045,gapSize:.045,transparent:true,opacity:.5}));guide.computeLineDistances();g.add(guide);}
   const center=p.points.reduce((a,q)=>[a[0]+q[0]/p.points.length,a[1]+q[1]/p.points.length],[0,0]);node.center=new THREE.Vector3(center[0]-origin[0],center[1]-origin[1],.03);
   const label=document.createElement('button');label.className='panel-tag';label.textContent=p.id;label.setAttribute('aria-label','Select panel '+p.id);label.onclick=()=>{const which=node.visibleSide??this.state?.surfaces[p.id]??'front';if(!node.fixed&&this.tool==='fold'&&this.cb.canInteract('fold',p.id,which))this.cb.angle(p.id,node.target<90?180:0,node.direction);else this.cb.select(p.id,which,this.tool==='write');};this.labels.append(label);node.label=label;
   this.nodes.set(p.id,node);
  });this.needsFit=true;
 }
 update(state,selected,chosen){
  const template=state.paper?.template??(state.fragments.length===4?'diagonal':'accordion');
  if(template!==this.template||this.nodes.size!==state.fragments.length)this.build(template,state.fragments.length);
  this.fortunePreview=null;if(this.model.deform==='fortune'&&state.paper?.pose!==this.lastFortunePose){this.lastFortunePose=state.paper?.pose;this.refitFortune=true;}this.state=state;this.selected=selected;this.chosen=chosen;
  for(const f of state.fragments){const n=this.nodes.get(f.id);if(!n)continue;n.target=n.fixed?180:state.angles[f.id]??(state.foldedIds.includes(f.id)?0:180);n.direction=state.directions?.[f.id]??this.model.panels.find(p=>p.id===f.id)?.defaultDirection??1;
   for(const side of ['front','back']){const signature=JSON.stringify([f[side],state.ink?.[f.id]?.[side]?.strokes,selected===f.id,chosen.has(f.id)]);if(signature!==n.cache[side]){n.cache[side]=signature;this.texture(f.id,side);}}
   n.label.classList.toggle('active',selected===f.id);n.label.classList.toggle('chosen',chosen.has(f.id));n.outline.material.color.set(chosen.has(f.id)?'#c49656':selected===f.id?'#a883bd':'#b8aa98');n.crease.material.opacity=selected===f.id?1:.55;
  }
 }
 texture(id,side,extra){
  const n=this.nodes.get(id),f=this.state?.fragments.find(f=>f.id===id);if(!n||!f)return;
  const c=n.textures[side].image,ctx=c.getContext('2d');ctx.setTransform(c.width/768,0,0,c.height/768,0,0);ctx.fillStyle=side==='front'?'#fff8ea':'#f1eff6';ctx.fillRect(0,0,768,768);if(this.template==='fortune'&&side==='front'){const q=Math.floor((Number(id.slice(1))-1)/2);ctx.fillStyle=['#d9c8e9','#ceddbd','#edcfab','#bed6e3'][q];ctx.fillRect(q<2?384:0,q===0||q===3?0:384,384,384);}
  // Fine dot paper and a quiet crease tint keep the material legible in 3D.
  ctx.fillStyle='#a39a91';ctx.globalAlpha=this.model.cleanSurface?0:.17;for(let x=18;x<768;x+=28)for(let y=18;y<768;y+=28){ctx.beginPath();ctx.arc(x,y,.9,0,7);ctx.fill();}ctx.globalAlpha=1;
  if(this.model.paperStyle==='lined'){ctx.strokeStyle='#7797ba3b';ctx.lineWidth=1;for(let y=30;y<768;y+=36){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(768,y);ctx.stroke();}}
  const b=bounds(n.points);if(sourceFor(this.template)&&!this.model.cleanSurface)paintSourcePanel(ctx,this.sourceSheets?.[side],b,this.model.sourceBounds,side==='back');const isPrototype=Boolean(this.model.cleanSurface)||Boolean(sourceFor(this.template))||['eleanor','rebecca','haoran','linda','fortune'].includes(this.template);const diagonal=this.template==='diagonal';if(side==='back')paintSourceFragment(ctx,this.sourceSheets?.['back:'+id],textRegion(n.points,b,true));
  const lower=diagonal&&['F3','F4'].includes(id);
  let x=diagonal?115:56,y=diagonal?(lower?390:130):100,width=diagonal?535:656,maxY=diagonal?(lower?725:510):680;
  ctx.save();const ratio=(b.maxX-b.minX)/(b.maxY-b.minY);ctx.scale(1,ratio);ctx.fillStyle=side==='front'?'#37303c':'#315fbb';ctx.font=`${diagonal?57:50}px ${font}`;ctx.textBaseline='top';
  if(isPrototype)writeInRegion(ctx,f[side]||'',textRegion(n.points,b,side==='back'),ratio);else wrap(ctx,f[side]||'',x,y/ratio,width,70,maxY/ratio);ctx.restore();
  const strokes=extra??this.state.ink?.[id]?.[side]?.strokes??[];paintStrokes(ctx,strokes);
  if(!isPrototype&&!f[side]&&!strokes.length){ctx.fillStyle='#928899';ctx.font=`italic 26px Georgia`;ctx.fillText('a thought goes here',diagonal?190:65,diagonal?(lower?530:250):280);}
  n.textures[side].needsUpdate=true;
 }
 setTool(tool){this.tool=tool;this.container.dataset.tool=tool;}
 pick(e){const r=this.renderer.domElement.getBoundingClientRect();this.pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);return this.raycaster.intersectObjects(this.hitMeshes,false)[0];}
 down(e){
  if(e.button!==0)return;const hit=this.pick(e);this.startPointer={x:e.clientX,y:e.clientY};
  if(!hit)return;const {id,side}=hit.object.userData;
  if(this.tool==='fold'&&this.nodes.get(id)?.fixed){this.cb.select(id,side,false);return;}
  if(['fold','pen'].includes(this.tool)){
   if(!this.cb.canInteract(this.tool,id,side)){this.cb.blocked(this.tool,id,side);e.stopImmediatePropagation();return;}
   this.controls.enabled=false;e.stopImmediatePropagation();this.renderer.domElement.setPointerCapture(e.pointerId);
   this.cb.select(id,side,false);
   this.gesture={id,side,x:e.clientX,y:e.clientY,angle:this.nodes.get(id).target,direction:this.nodes.get(id).direction,pointerId:e.pointerId};
   if(this.tool==='pen'){
    this.gesture.stroke={color:this.penColor,width:this.penWidth,points:[[hit.uv.x,1-hit.uv.y]]};
    this.texture(id,side,[...(this.state.ink?.[id]?.[side]?.strokes??[]),this.gesture.stroke]);
   }
  }
 }
 move(e){
  if(!this.gesture)return;const g=this.gesture;e.stopImmediatePropagation();
  if(g.stroke){const hit=this.pick(e);if(hit&&hit.object.userData.id===g.id&&hit.object.userData.side===g.side&&g.stroke.points.length<600){g.stroke.points.push([Math.max(0,Math.min(1,hit.uv.x)),Math.max(0,Math.min(1,1-hit.uv.y))]);this.texture(g.id,g.side,[...(this.state.ink?.[g.id]?.[g.side]?.strokes??[]),g.stroke]);}}
  else {const amount=(g.y-e.clientY)*.75+(e.clientX-g.x)*.2;g.value=Math.round(Math.max(0,Math.min(180,g.angle-amount)));this.preview(g.id,g.value);this.cb.previewAngle(g.id,g.value);}
 }
 up(e){
  const g=this.gesture;
  if(g){e.stopImmediatePropagation();this.gesture=null;this.controls.enabled=true;
   if(g.stroke)this.cb.ink(g.id,g.side,g.stroke);
   else {const distance=Math.hypot(e.clientX-g.x,e.clientY-g.y);this.cb.angle(g.id,distance<5?(g.angle<90?180:0):g.value??g.angle,g.direction);}
  }else if(this.startPointer&&Math.hypot(e.clientX-this.startPointer.x,e.clientY-this.startPointer.y)<5){const hit=this.pick(e);if(hit){const {id,side}=hit.object.userData;this.cb.select(id,side,this.tool==='write');}}
  this.startPointer=null;
 }
 cancel(){if(this.gesture){const g=this.gesture;if(g.stroke)this.texture(g.id,g.side);else this.nodes.get(g.id).target=g.angle;}this.gesture=null;this.fortunePreview=null;if(this.controls)this.controls.enabled=true;}
 preview(id,angle){const n=this.nodes.get(id);if(n)n.target=angle;if(this.model.deform)this.fortunePreview={paper:{pose:'custom'},angles:{...this.state.angles,[id]:angle}};}
 view(name){const distance=name==='top'||name==='back'?9:10.8;this.controls.target.set(0,.15,0);const positions={top:[0,distance,.001],back:[0,-distance,.001],perspective:[4.8,6.3,6.3],front:[0,2,10],left:[-10,2,0],right:[10,2,0]};this.camera.position.set(...(positions[name]??positions.perspective));this.camera.up.set(0,1,0);this.controls.update();this.needsFit=true;}
 orbit(dx,dy){const offset=this.camera.position.clone().sub(this.controls.target),s=new THREE.Spherical().setFromVector3(offset);s.theta+=dx;s.phi=Math.max(.03,Math.min(Math.PI-.03,s.phi+dy));this.camera.position.copy(new THREE.Vector3().setFromSpherical(s).add(this.controls.target));this.controls.update();}
 zoom(amount){const v=this.camera.position.clone().sub(this.controls.target);v.multiplyScalar(amount);v.clampLength(.8,35);this.camera.position.copy(v.add(this.controls.target));this.controls.update();}
 animate(){this.frame=requestAnimationFrame(()=>this.animate());const now=performance.now(),dt=Math.min(100,now-(this.lastFrame??now-16));this.lastFrame=now;const easing=1-Math.exp(-dt/95);
  if(this.model?.deform==='fortune'){const pose=fortunePose(this.fortunePreview?.paper??this.state?.paper??{pose:'flat'},this.fortunePreview?.angles??this.state?.angles??{});this.formation+=(pose.formation-this.formation)*Math.min(1,easing*.4);this.opening+=(pose.opening-this.opening)*easing;if(this.refitFortune&&Math.abs(pose.formation-this.formation)<.001&&Math.abs(pose.opening-this.opening)<.01){this.needsFit=true;this.refitFortune=false;}}
  if(this.model?.deform==='haoran'){const target=Math.max(0,Math.min(1,(180-Math.min(...[...this.nodes.values()].map(n=>n.target)))/158));this.formation+=(target-this.formation)*easing;}
  const deformPoint=p=>this.model?.deform==='haoran'?haoranPoint(p,this.formation):fortunePoint(p,this.formation,this.opening);
  for(const n of this.nodes.values()){
   if(this.model.deform){
    n.angle=n.target;
    for(const mesh of Object.values(n.meshes)){const g=mesh.geometry,a=g.attributes.position,source=g.userData.original;for(let i=0;i<a.count;i++)a.setXYZ(i,...deformPoint([source[i*3],source[i*3+1]]));a.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();}
    for(const [line,points] of [[n.outline,n.outlineSource],[n.crease,n.creaseSource]]){const a=line.geometry.attributes.position;points.forEach((p,i)=>{const q=deformPoint(p);if(this.model.cleanSurface||this.model.deform==='fortune')q[2]+=.009;a.setXYZ(i,...q);});a.needsUpdate=true;line.geometry.computeBoundingSphere();line.geometry.computeBoundingBox();}
    const center=n.points.reduce((v,p)=>[v[0]+p[0]/3,v[1]+p[1]/3],[0,0]);n.center.set(...deformPoint(center));continue;
   }
   n.angle+=(n.target-n.angle)*easing;if(Math.abs(n.target-n.angle)<.02)n.angle=n.target;
   // Small layer separation avoids coincident sheets when fully closed.
   const depth=(['accordion','haoran','eleanor-original'].includes(this.template)||this.model.geometryVersion===2)?0:(180-n.angle)/180*.018*Number(n.id.slice(1));n.group.position.z=depth;
   n.group.quaternion.setFromAxisAngle(n.axis,(180-n.angle)*Math.PI/180*n.direction);
  }
  this.root.updateMatrixWorld(true);
  if(this.nodes.size){
   const box=new THREE.Box3().setFromObject(this.root),center=box.getCenter(new THREE.Vector3());
   this.root.position.sub(center.clone().sub(new THREE.Vector3(0,.15,0)));this.root.updateMatrixWorld(true);
   this.floor.position.y=box.min.y-center.y+.09;
   if(this.needsFit){
    const size=box.getSize(new THREE.Vector3()),radius=size.length()/2;
    const vfov=this.camera.fov*Math.PI/180,hfov=2*Math.atan(Math.tan(vfov/2)*this.camera.aspect);
    const distance=Math.max(5,radius/Math.sin(Math.min(vfov,hfov)/2)*1.12);
    this.controls.target.set(0,.15,0);this.camera.position.sub(this.controls.target).normalize().multiplyScalar(distance).add(this.controls.target);this.needsFit=false;
   }
  }
  this.controls.update();
  const r=this.container.getBoundingClientRect();
  for(const n of this.nodes.values()){
   const world=n.group.localToWorld(n.center.clone()),p=world.clone().project(this.camera);
   n.label.style.transform=`translate(${(p.x*.5+.5)*r.width}px,${(-p.y*.5+.5)*r.height}px) translate(-50%,-50%)`;
   // Only label the nearest visible surface; hidden paper should not have floating labels.
   const dir=world.clone().sub(this.camera.position).normalize();this.raycaster.set(this.camera.position,dir);const hit=this.raycaster.intersectObjects(this.hitMeshes)[0];
   n.visibleSide=hit?.object.userData.id===n.id?hit.object.userData.side:null;n.label.hidden=((this.model.cleanSurface||sourceFor(this.template))&&this.tool==='move'&&n.id!==this.selected)||p.z>1||p.z< -1||hit?.object.userData.id!==n.id||this.tool==='pen';
  }
  this.floor.visible=this.camera.position.y>0;this.renderer.render(this.scene,this.camera);
 }
 capture(){this.renderer.render(this.scene,this.camera);return this.renderer.domElement.toDataURL('image/png');}
 focusPanel(id){
  const n=this.nodes.get(id);this.root.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromPoints(n.points.map(p=>n.group.localToWorld(new THREE.Vector3(p[0]-n.origin[0],p[1]-n.origin[1],0))));
  const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),vfov=this.camera.fov*Math.PI/180;
  const distance=Math.max(.9,size.x/(2*Math.tan(vfov/2)*this.camera.aspect*.60),size.z/(2*Math.tan(vfov/2)*.56));
  this.controls.target.copy(center);this.camera.position.copy(center.clone().add(new THREE.Vector3(0,distance,.001)));this.camera.up.set(0,1,0);this.controls.update();this.needsFit=false;
 }
 projectInkPoint(id,u,v,side='front'){
  const n=this.nodes.get(id);if(!n)return null;const b=bounds(n.points);
  const original=[b.minX+(side==='back'?1-u:u)*(b.maxX-b.minX),b.maxY-v*(b.maxY-b.minY)];
  const p=this.model.deform?(this.model.deform==='haoran'?haoranPoint(original,this.formation):fortunePoint(original,this.formation,this.opening)):[original[0]-n.origin[0],original[1]-n.origin[1],0];
  const world=n.group.localToWorld(new THREE.Vector3(...p)),q=world.project(this.camera),r=this.container.getBoundingClientRect();
  return [r.left+(q.x*.5+.5)*r.width,r.top+(-q.y*.5+.5)*r.height];
 }
 writingRegion(id,side='front'){const n=this.nodes.get(id),b=bounds(n.points);return {...textRegion(n.points,b,side==='back'),aspect:(b.maxX-b.minX)/(b.maxY-b.minY)};}
 debug(){return {template:this.template,formation:this.formation,opening:this.opening,camera:this.camera.position.toArray(),panels:[...this.nodes.values()].map(n=>({id:n.id,angle:n.angle,target:n.target,direction:n.direction,worldCenter:n.group.localToWorld(n.center.clone()).toArray(),screenCenter:(()=>{const p=n.group.localToWorld(n.center.clone()).project(this.camera),r=this.container.getBoundingClientRect();return [r.left+(p.x*.5+.5)*r.width,r.top+(-p.y*.5+.5)*r.height];})()}))};}
}
