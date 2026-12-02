import test from 'node:test';import assert from 'node:assert/strict';
import {eleanorModel,panelCuts} from '../public/eleanor-pattern.js';
import {sourceFor} from '../public/source-artwork.js';
import {createSession,upgradeEleanorGeometry} from '../lib/studio-state.js';
const len=([a,b])=>Math.hypot(b[0]-a[0],b[1]-a[1]);
test('all six traced cuts have two full, independently moving paper edges',()=>{
 const m=eleanorModel();assert.equal(m.cuts.length,6);assert.equal(m.panels.length,9);
 for(const cut of m.cuts){const sides=m.panels.flatMap(p=>panelCuts(p.points,[cut]));assert.ok(Math.abs(sides.reduce((n,s)=>n+len(s),0)-2*len(cut))<1e-8);}
 const longest=m.cuts.toSorted((a,b)=>len(b)-len(a))[0];assert.ok(len(longest)>1.5);assert.equal(longest[0][1],1.7);
 // The lower-right crease must not become an independent hinge that tears its outer edge.
 assert.equal(m.panels.find(p=>p.id==='F9').parent,'F2');assert.equal(m.panels.find(p=>p.id==='F2').guides.length,1);
});
test('both high-resolution scans share the same rotation before back-side horizontal registration',()=>{
 const s=sourceFor('eleanor-original');assert.equal(s.front.rotation,90);assert.equal(s.back.rotation,90);assert.match(s.front.url,/-hd.jpg$/);assert.match(s.back.url,/-hd.jpg$/);assert.equal(s.transcript.front.length,7);
});
test('Eleanor correction archives prior placement and history while retaining notes and original snapshots',()=>{
 const s=createSession({template:'eleanor-original'});delete s.paper.geometryVersion;s.fragments=s.fragments.slice(0,5);s.fragments[0].front='Keep this note';s.angles={F1:40};s.foldedIds=['F1'];s.groups=[['F1','F2']];s.results=[{output:{summary:'Earlier'},stale:false}];s.original={fragments:structuredClone(s.fragments)};
 assert.equal(upgradeEleanorGeometry(s),true);assert.equal(s.fragments.length,9);assert.equal(s.fragments[0].front,'Keep this note');assert.equal(s.geometryArchive.angles.F1,40);assert.equal(s.geometryArchive.fragments.length,5);assert.equal(s.original.fragments.length,5);assert.ok(s.results[0].stale);assert.deepEqual(s.groups,[]);assert.equal(s.angles.F1,180);assert.equal(upgradeEleanorGeometry(s),false);
});
