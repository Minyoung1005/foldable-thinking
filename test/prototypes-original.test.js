import test from 'node:test';
import assert from 'node:assert/strict';
import {paperCatalog,originalTemplates,toyTemplates} from '../public/paper-catalog.js';
import {paperModel} from '../public/paper-models.js';
import {haoranAmount,haoranPoint} from '../public/original-kinematics.js';
import {createSession,applyEvent} from '../lib/studio-state.js';
const area=p=>Math.abs(p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length];return sum+a[0]*b[1]-b[0]*a[1];},0)/2);
const near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-8);
const contains=(poly,p)=>{let sign=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],c=(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);if(Math.abs(c)<1e-8)return false;const s=Math.sign(c);if(sign&&sign!==s)return false;sign=s;}return true;};
test('original photo models tile full sheets without replacing toy model identifiers',()=>{
 assert.deepEqual(toyTemplates,['eleanor','rebecca','haoran','linda','fortune']);
 for(const key of originalTemplates){
  const spec=paperCatalog[key],m=paperModel(key,spec.count),b=m.sourceBounds,s=createSession({template:key});
  assert.equal(m.panels.length,s.fragments.length,key);assert.equal(m.panels.length,spec.count,key);
  assert.ok(Math.abs(m.panels.reduce((sum,p)=>sum+area(p.points),0)-(b.maxX-b.minX)*(b.maxY-b.minY))<1e-8,key);
  const seen=new Map();for(const p of m.panels){
   assert.ok(area(p.points)>0,key);for(const q of p.points)assert.ok(q[0]>=b.minX-1e-8&&q[0]<=b.maxX+1e-8&&q[1]>=b.minY-1e-8&&q[1]<=b.maxY+1e-8,key);
   for(const h of p.hinge)assert.ok(p.points.some(q=>near(h,q)),key+p.id);
   if(p.parent){const parent=seen.get(p.parent);assert.ok(parent,key+p.id);for(const h of p.hinge)assert.ok(parent.points.some((a,i)=>{const c=parent.points[(i+1)%parent.points.length];return Math.abs((c[0]-a[0])*(h[1]-a[1])-(c[1]-a[1])*(h[0]-a[0]))<1e-8&&h[0]>=Math.min(a[0],c[0])-1e-8&&h[0]<=Math.max(a[0],c[0])+1e-8&&h[1]>=Math.min(a[1],c[1])-1e-8&&h[1]<=Math.max(a[1],c[1])+1e-8;}),key+p.id);}
   seen.set(p.id,p);
  }
  // Sample interiors to catch a tiling that has an equal-sized overlap and hole.
  for(let i=0;i<37;i++)for(let j=0;j<41;j++){
   const q=[b.minX+(i+.314159)/37*(b.maxX-b.minX),b.minY+(j+.271828)/41*(b.maxY-b.minY)];
   assert.equal(m.panels.filter(p=>contains(p.points,q)).length,1,`${key}: ${q}`);
  }
  for(const id of spec.fixed??[])assert.throws(()=>applyEvent(s,{type:'angle',fragmentId:id,angle:90}));
 }
});
test('the Haoran crease network has no tearing at shared vertices while folding',()=>{
 const m=paperModel('haoran-original');
 for(const amount of [0,.1,.35,.65,1]){
  const seen=new Map();for(const p of m.panels)for(const q of p.points){const mapped=haoranPoint(q,amount),key=q.join(',');assert.ok(mapped.every(Number.isFinite));if(amount===0)assert.ok(near(mapped,[...q,0]));if(seen.has(key))assert.deepEqual(mapped,seen.get(key));seen.set(key,mapped);}
 }
 assert.equal(haoranAmount({}),0);assert.equal(haoranAmount({F1:180,F2:180}),0);assert.equal(haoranAmount({F1:22}),1);assert.equal(haoranAmount({F1:NaN}),0);
 assert.notDeepEqual(haoranPoint([1.65,0],1),haoranPoint([1.65,0],0));
});
