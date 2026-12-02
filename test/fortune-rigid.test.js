import test from 'node:test';
import assert from 'node:assert/strict';
import {fortuneTriangles,fortuneFoldPoint,fortuneRigidPoint} from '../public/fortune-rigid.js';
const ring=[[0,2],[2,2],[2,0],[2,-2],[0,-2],[-2,-2],[-2,0],[-2,2]],sectors=ring.map((p,i)=>[[0,0],ring[(i+1)%8],p]);
const triangles=sectors.flatMap(fortuneTriangles);
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const same=(a,b)=>distance(a,b)<1e-10;
test('fortune crease fans tile all eight note sectors with 32 unit right triangles',()=>{
 assert.equal(triangles.length,32);
 for(const tri of triangles){const lengths=tri.map((p,i)=>distance(p,tri[(i+1)%3])).sort((a,b)=>a-b);assert.ok(Math.abs(lengths[0]-1)<1e-12);assert.ok(Math.abs(lengths[1]-1)<1e-12);assert.ok(Math.abs(lengths[2]-Math.SQRT2)<1e-12);}
});
test('every rigid face preserves every edge through both blintz folds, pocket formation and opening',()=>{
 for(const formation of [0,.05,.15,.25,.3,.35,.45,.55,.6,.65,.75,.9,1])for(const opening of [-1,-.5,0,.5,1])for(const tri of triangles){
  const mapped=tri.map(p=>fortuneFoldPoint(p,formation,opening));
  for(let i=0;i<3;i++)assert.ok(Math.abs(distance(mapped[i],mapped[(i+1)%3])-distance(tri[i],tri[(i+1)%3]))<1e-10,JSON.stringify({formation,opening,tri}));
 }
});
test('square corners and edge midpoints meet the center after two blintz folds',()=>{
 for(const p of ring)assert.ok(same(fortuneFoldPoint(p,.6),[0,0,0]));
 for(const p of [[1,1],[-1,1],[-1,-1],[1,-1]])assert.ok(same(fortuneFoldPoint(p,.6),[...p,0]));
});
test('closed tips meet exactly and each opening closes the opposite pair of entire triangular faces',()=>{
 const corners=[[1,1],[-1,1],[-1,-1],[1,-1]];
 const closed=corners.map(p=>fortuneRigidPoint(p,1,0));assert.ok(closed.every(p=>same(p,closed[0])));
 for(const opening of [.2,.5,1]){
  assert.ok(same(fortuneRigidPoint([1,1],1,opening),fortuneRigidPoint([1,-1],1,opening)));
  assert.ok(same(fortuneRigidPoint([-1,1],1,opening),fortuneRigidPoint([-1,-1],1,opening)));
  assert.ok(same(fortuneRigidPoint([1,1],1,-opening),fortuneRigidPoint([-1,1],1,-opening)));
  // These pairs share C and Ex/Ey, so equality of the third vertex establishes
  // coincidence of whole rigid triangles, not merely approximate tip contact.
 }
});
test('pocket lips open away from the inner face and the flat source stays planar',()=>{
 assert.ok(distance(fortuneRigidPoint([2,2],1,0),fortuneRigidPoint([0,0],1,0))>.5);
 for(const tri of triangles)for(const p of tri)assert.ok(same(fortuneFoldPoint(p,0),[...p,0]));
});
