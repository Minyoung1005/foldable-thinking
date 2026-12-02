// Fold / Recall — minimal backend. Serves the static frontend from ./public and
// exposes three inference endpoints that call a real Claude model server-side.
import 'dotenv/config';
import express from 'express';
import { createStudioRouter } from './lib/studio-router.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProvider, ProviderError } from './lib/provider.js';
import { createSharedDemo } from './lib/shared-demo.js';
import {
  abstractionSchema, reconnectSchema, applySchema,
  validateAbstraction, validateReconnect, validateApply,
  parseFragments, parseIdList, parseText,
} from './lib/schemas.js';
import {
  abstractionSystem, reconnectSystem, applySystem,
  abstractionUser, reconnectUser, applyUser,
} from './lib/prompts.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const provider = createProvider();

const app = express();
app.disable('x-powered-by');
const sharedMode=process.env.FOLD_RECALL_SHARED==='true';
const shared=sharedMode?createSharedDemo(provider,process.env.FOLD_RECALL_DATA_DIR||path.join(here,'data'),{
 password:process.env.DEMO_PASSWORD,secret:process.env.DEMO_SESSION_SECRET,
 secureCookies:process.env.DEMO_SECURE_COOKIES!=='false',
 visitorCalls:Number(process.env.DEMO_VISITOR_CALLS)||20,totalCalls:Number(process.env.DEMO_TOTAL_CALLS)||100,
}):null;
if(shared)app.use(shared.auth);
app.use((req,res,next)=>{
  const origin=req.get('Origin');
  if(origin && origin!==`http://${req.get('Host')}` && origin!==`https://${req.get('Host')}`) return res.status(403).json({error:'origin',message:'Cross-origin requests are not allowed.'});
  next();
});
app.use(express.json({ limit: '4mb' }));
app.use('/api/studio', shared?shared.studio:createStudioRouter(provider, process.env.FOLD_RECALL_DATA_DIR || path.join(here, 'data')));
if(shared)app.use('/api',(req,res,next)=>req.path==='/status'?next():res.status(404).json({message:'Use the shared paper studio.'}));
app.use(express.static(path.join(here, 'public'), { index: 'index.html', extensions: ['html'] }));

app.get('/favicon.ico', (_req, res) => res.status(204).end());

app.get('/api/status', (_req, res) => {
  res.json(provider.status());
});

function sendProviderError(res, error, echo) {
  if (error instanceof ProviderError) {
    return res.status(error.status).json({ ...echo, error: error.code, message: error.message, retryable: error.retryable });
  }
  console.error(error);
  return res.status(500).json({ ...echo, error: 'server_error', message: 'Unexpected server error.' });
}

// Runs inference, validates against the schema-independent rules, retries once
// with the validator's feedback, and reports a visible error if it still fails.
async function inferValidated({ system, buildUser, schema, validate, knownIds }) {
  let feedback = '';
  let lastProblems = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const { output, meta } = await provider.runStructured({ system, user: buildUser(feedback), schema });
    const problems = validate(output, knownIds);
    if (!problems.length) return { output, meta: { ...meta, attempts: attempt + 1 } };
    lastProblems = problems;
    feedback = problems.join('; ');
  }
  throw new ProviderError('validation_failed', `The model output failed server-side validation: ${lastProblems.join('; ')}`, { status: 502, retryable: true });
}

function echoOf(body) {
  return {
    requestId: typeof body?.requestId === 'string' ? body.requestId.slice(0, 64) : null,
    snapshotId: typeof body?.snapshotId === 'string' ? body.snapshotId.slice(0, 64) : null,
  };
}

app.post('/api/abstract', async (req, res) => {
  const echo = echoOf(req.body);
  const parsed = parseFragments(req.body);
  const problems = [...parsed.problems];
  if (problems.length) return res.status(400).json({ ...echo, error: 'bad_request', message: problems.join('; ') });
  const { fragments, ids } = parsed;
  const visibleIds = parseIdList(req.body.visibleIds, 'visibleIds', ids, problems, { allowEmpty: false });
  const hiddenIds = parseIdList(req.body.hiddenIds, 'hiddenIds', ids, problems);
  const foldOrder = parseIdList(req.body.foldOrder, 'foldOrder', ids, problems);
  const focus = parseText(req.body.focus, 'focus', problems, { max: 300 });
  if (visibleIds.some(id => hiddenIds.includes(id))) problems.push('a fragment cannot be both visible and hidden');
  if (visibleIds.length + hiddenIds.length !== fragments.length) problems.push('every fragment must be either visible or hidden');
  if (problems.length) return res.status(400).json({ ...echo, error: 'bad_request', message: problems.join('; ') });
  try {
    const { output, meta } = await inferValidated({
      system: abstractionSystem,
      buildUser: feedback => abstractionUser({ fragments, visibleIds, hiddenIds, foldOrder, focus, feedback }),
      schema: abstractionSchema,
      validate: validateAbstraction,
      knownIds: ids,
    });
    res.json({ ...echo, result: output, meta });
  } catch (error) { sendProviderError(res, error, echo); }
});

app.post('/api/reconnect', async (req, res) => {
  const echo = echoOf(req.body);
  const parsed = parseFragments(req.body);
  const problems = [...parsed.problems];
  if (problems.length) return res.status(400).json({ ...echo, error: 'bad_request', message: problems.join('; ') });
  const { fragments, ids } = parsed;
  const acceptedAbstraction = parseText(req.body.acceptedAbstraction, 'acceptedAbstraction', problems, { max: 400, required: true });
  const revealedId = typeof req.body.revealedId === 'string' && ids.has(req.body.revealedId) ? req.body.revealedId : (problems.push('revealedId must be a known fragment id'), null);
  const visibleIds = parseIdList(req.body.visibleIds, 'visibleIds', ids, problems);
  const hiddenIds = parseIdList(req.body.hiddenIds, 'hiddenIds', ids, problems);
  const foldOrder = parseIdList(req.body.foldOrder, 'foldOrder', ids, problems);
  const recollection = parseText(req.body.recollection, 'recollection', problems);
  const focus = parseText(req.body.focus, 'focus', problems, { max: 300 });
  if (problems.length) return res.status(400).json({ ...echo, error: 'bad_request', message: problems.join('; ') });
  try {
    const { output, meta } = await inferValidated({
      system: reconnectSystem,
      buildUser: feedback => reconnectUser({ fragments, acceptedAbstraction, revealedId, visibleIds, hiddenIds, foldOrder, recollection, focus, feedback }),
      schema: reconnectSchema,
      validate: validateReconnect,
      knownIds: ids,
    });
    if (output.revised_abstraction === '') output.revised_abstraction = null;
    res.json({ ...echo, result: output, meta });
  } catch (error) { sendProviderError(res, error, echo); }
});

app.post('/api/apply', async (req, res) => {
  const echo = echoOf(req.body);
  const parsed = parseFragments(req.body);
  const problems = [...parsed.problems];
  if (problems.length) return res.status(400).json({ ...echo, error: 'bad_request', message: problems.join('; ') });
  const { fragments, ids } = parsed;
  const acceptedAbstraction = parseText(req.body.acceptedAbstraction, 'acceptedAbstraction', problems, { max: 400, required: true });
  const recollection = parseText(req.body.recollection, 'recollection', problems);
  const reflection = parseText(req.body.reflection, 'reflection', problems);
  const focus = parseText(req.body.focus, 'focus', problems, { max: 300 });
  let reconnections = [];
  if (req.body.reconnections !== undefined) {
    if (!Array.isArray(req.body.reconnections) || req.body.reconnections.length > 4) problems.push('reconnections must be an array of at most 4 items');
    else reconnections = req.body.reconnections.map((r, i) => ({
      fragment_id: ids.has(r?.fragment_id) ? r.fragment_id : (problems.push(`reconnections[${i}].fragment_id is unknown`), null),
      relation: parseText(r?.relation, `reconnections[${i}].relation`, problems, { max: 40 }),
      what_it_adds: parseText(r?.what_it_adds, `reconnections[${i}].what_it_adds`, problems),
    }));
  }
  if (problems.length) return res.status(400).json({ ...echo, error: 'bad_request', message: problems.join('; ') });
  try {
    const { output, meta } = await inferValidated({
      system: applySystem,
      buildUser: feedback => applyUser({ fragments, acceptedAbstraction, reconnections, recollection, reflection, focus, feedback }),
      schema: applySchema,
      validate: validateApply,
      knownIds: ids,
    });
    res.json({ ...echo, result: output, meta });
  } catch (error) { sendProviderError(res, error, echo); }
});

app.use((error, _req, res, _next) => {
  if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') {
    return res.status(400).json({ error: 'bad_request', message: 'Request body must be JSON under 4 MB.' });
  }
  console.error(error);
  res.status(500).json({ error: 'server_error', message: 'Unexpected server error.' });
});

app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
  const s = provider.status();
  console.log(`Fold / Recall running at http://localhost:${PORT}`);
  console.log(s.connected
    ? `AI connected via ${s.provider} (${s.auth}); model: ${s.model}`
    : `AI not connected: ${s.reason}`);
});
