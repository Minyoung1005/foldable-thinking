import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession,applyEvent,snapshot} from '../lib/studio-state.js';
import {createPhotoDraft,photoRequest,validateTranscription,commitPhotoReview} from '../lib/photo-review.js';
import {defaultRegistration,validateRegistration,sheetPoint,cellPoint} from '../public/photo-grid.js';
const jpeg=Buffer.from([255,216,255,217]).toString('base64');
const fresh=()=>{const s=createSession({template:'grid-4x3'});s.photos.push({id:'original',stage:'S1',mime:'image/jpeg',data:jpeg});return s;};
const draft=s=>createPhotoDraft(s,{photoId:'original',registeredImage:jpeg,registration:defaultRegistration(),confirmFront:true});
const cells=()=>Array.from({length:12},(_,i)=>({id:'F'+(i+1),text:i===0?'a visible word':'',status:i===0?'readable':'blank',reason:'',reviewed:true}));
test('projective registration maps corners and unequal grid boundaries exactly, rejects crossed/degenerate geometry',()=>{
 const r=defaultRegistration();r.corners=[[.1,.2],[.9,.05],[.75,.95],[.2,.85]];r.columns=[0,.1,.4,.7,1];validateRegistration(r);
 for(const [uv,i] of [[[0,0],0],[[1,0],1],[[1,1],2],[[0,1],3]])sheetPoint(r.corners,...uv).forEach((n,j)=>assert.ok(Math.abs(n-r.corners[i][j])<1e-9));
 assert.deepEqual(cellPoint(r,1,0,0),sheetPoint(r.corners,.1,0));
 assert.throws(()=>validateRegistration({...r,corners:[r.corners[0],r.corners[2],r.corners[1],r.corners[3]]}),/convex/);
 assert.throws(()=>validateRegistration({...r,columns:[0,.01,.5,.75,1]}),/4%/);
});
test('registration retains original bytes and does not modify front or back notes',()=>{
 const s=fresh();s.fragments[0].front='Existing note';s.fragments[0].back='Private back note';const before=structuredClone(s.fragments),d=draft(s);
 assert.equal(s.photos[0].data,jpeg);assert.deepEqual(s.fragments,before);assert.equal(s.original,null);assert.equal(d.baseRevision,s.revision);
 const request=photoRequest(s,d);assert.equal(request.images.length,1);assert.match(request.system,/no.*infer anything on the back/);assert.equal(request.user.includes('Private back note'),false);
});
test('review requires every distinct cell and preserves uncertainty, source proposal, before notes and back',()=>{
 const s=fresh();s.fragments[0].front='Before';s.fragments[0].back='Keep back';const d=draft(s),review=cells();d.attempts.push({cells:cells(),meta:{model:'TEST DOUBLE'}});
 review[0].text='corrected [?]';review[0].status='uncertain';
 assert.throws(()=>commitPhotoReview(s,d,{revision:s.revision,cells:review.slice(1)}),/12 cells/);
 assert.throws(()=>commitPhotoReview(s,d,{revision:s.revision,cells:review.map((c,i)=>({...c,reviewed:i!==2}))}),/Confirm/);
 commitPhotoReview(s,d,{revision:s.revision,cells:review});assert.equal(s.fragments[0].front,'corrected [?]');assert.equal(s.fragments[0].back,'Keep back');assert.equal(d.commit.before[0].front,'Before');assert.equal(d.attempts[0].cells[0].text,'a visible word');assert.equal(snapshot(s).frontPhotoReviews[0].cells[0].status,'uncertain');
 assert.throws(()=>commitPhotoReview(s,d,{revision:s.revision,cells:review}),/changed/);
});
test('locked or stale fronts and all Study records cannot receive a photo transcription',()=>{
 const s=fresh(),d=draft(s);s.revision++;assert.throws(()=>photoRequest(s,d),/changed/);assert.throws(()=>commitPhotoReview(s,d,{revision:s.revision,cells:cells()}),/changed/);
 const locked=fresh(),ld=draft(locked);applyEvent(locked,{type:'fold',fragmentId:'F2'});assert.throws(()=>commitPhotoReview(locked,ld,{revision:locked.revision,cells:cells()}),/preserved/);
 assert.throws(()=>draft({...fresh(),mode:'study'}),/Study|study/);assert.throws(()=>draft({...fresh(),paper:{template:'linda'}}),/4×3/);
});
test('transcription output must be complete and cannot invent text in blank/unreadable cells',()=>{
 assert.equal(validateTranscription({cells:cells()}).length,12);
 assert.throws(()=>validateTranscription({cells:cells().map(c=>({...c,id:'F1'}))}),/validation/);
 assert.throws(()=>validateTranscription({cells:cells().map(c=>({...c,status:'unreadable'}))}),/validation/);
 assert.throws(()=>createPhotoDraft(fresh(),{photoId:'original',registration:defaultRegistration(),registeredImage:jpeg}),/Confirm/);
});
