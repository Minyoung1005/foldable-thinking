import test from 'node:test';import assert from 'node:assert/strict';
import {blankTemplates,paperCatalog,hasSourceInk} from '../public/paper-catalog.js';import {paperModel} from '../public/paper-models.js';import {createSession,allowedAi} from '../lib/studio-state.js';import {sourceEvidence} from '../lib/source-evidence.js';
test('fresh reconstructions preserve the traced geometry without inheriting source ink or AI evidence',()=>{
 for(const key of blankTemplates){const spec=paperCatalog[key],m=paperModel(key),s=createSession({template:key});assert.deepEqual(m.panels,paperModel(spec.sourceTemplate).panels);assert.equal(m.cleanSurface,true);assert.equal(hasSourceInk(key),false);assert.equal(s.fragments.length,spec.count);assert.ok(s.fragments.every(f=>f.front===''&&f.back===''));assert.deepEqual(s.ink,{});assert.equal(sourceEvidence(key).images.length,0);assert.throws(()=>allowedAi(s,'abstract'),/Write or draw/);}
});
