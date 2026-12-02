import test from 'node:test';
import assert from 'node:assert/strict';
import {quadPoint,sourceFor} from '../public/source-artwork.js';
import {sourceEvidence} from '../lib/source-evidence.js';
import {createSession,allowedAi} from '../lib/studio-state.js';
import {buildStudioRequest} from '../lib/studio-ai.js';
test('projective artwork registration preserves source corners',()=>{
 const quad=[[.12,.08],[.95,.14],[.82,.91],[.02,.84]];
 for(const [i,p] of [[0,[0,0]],[1,[1,0]],[2,[1,1]],[3,[0,1]]])assert.ok(quadPoint(quad,...p).every((v,j)=>Math.abs(v-quad[i][j])<1e-9));
});
test('original sources are allowlisted and not inserted into toy papers',()=>{
 assert.equal(sourceFor('linda'),null);assert.equal(sourceFor('../../etc/passwd-original'),undefined);
 assert.deepEqual(sourceEvidence('linda').images,[]);
 for(const owner of ['eleanor','rebecca','linda']){const key=owner+'-original',s=createSession({template:key,demo:true});assert.ok(s.fragments.every(f=>!f.front&&!f.back));assert.doesNotThrow(()=>allowedAi(s,'abstract'));const request=buildStudioRequest(s,'abstract');assert.equal(request.images.length,owner==='eleanor'?2:owner==='rebecca'?3:1);assert.ok(request.images.every(i=>i.data.length>100));const input=JSON.parse(request.user.split('\n')[1]);assert.equal(input.originalSourceArtwork.panels.length,s.fragments.length);assert.match(input.originalSourceArtwork.limits,/unobserved/);}
 assert.throws(()=>allowedAi(createSession({template:'linda'}),'abstract'),/Write or draw/);
});

test('clean Haoran sheet has no photographic ink or inferred text in AI input',()=>{const s=createSession({template:'haoran-original'});assert.throws(()=>allowedAi(s,'abstract'),/Write or draw/);s.fragments[0].front='A new thought';const r=buildStudioRequest(s,'abstract');assert.equal(r.images.length,0);assert.ok(!r.user.includes('originalSourceArtwork'));});
