// JSON Schemas (draft-07 compatible) for the three inference endpoints, plus
// server-side validators that are independent of which provider produced the
// output. Every property is required and additionalProperties is false so the
// same schema works for Claude API structured outputs and the Agent SDK validator.

export const FRAGMENT_ID = /^F[1-4]$/;
export const MAX_ABSTRACTION_WORDS = 25;
export const MAX_FRAGMENT_CHARS = 400;
export const MAX_FIELD_CHARS = 700;

const str = { type: 'string' };
const nullableStr = { type: ['string', 'null'] };
const idArray = { type: 'array', items: str };

export const abstractionSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'abstraction',
    'supporting_fragment_ids',
    'foregrounded_meaning',
    'omitted_context',
    'uncertainty',
    'reflection_question',
  ],
  properties: {
    abstraction: { ...str, description: 'One sentence, maximum 25 words. A short abstraction of the experience, not a list of the notes.' },
    supporting_fragment_ids: { ...idArray, description: 'IDs of the fragments that directly support the abstraction.' },
    foregrounded_meaning: { ...str, description: 'What the visible selection emphasizes.' },
    omitted_context: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['fragment_id', 'detail', 'why_it_matters'],
        properties: {
          fragment_id: str,
          detail: { ...str, description: 'A relevant detail left out of the short abstraction.' },
          why_it_matters: { ...str, description: 'How it limits the interpretation.' },
        },
      },
    },
    uncertainty: { ...str, description: 'What the record does not establish.' },
    reflection_question: { ...str, description: 'One evidence-grounded question.' },
  },
};

export const reconnectSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['what_it_adds', 'relation', 'revised_abstraction', 'source_ids'],
  properties: {
    what_it_adds: { ...str, description: 'What the newly revealed fragment adds to the record.' },
    relation: { type: 'string', enum: ['supports', 'qualifies', 'challenges', 'insufficient_evidence'] },
    revised_abstraction: { ...nullableStr, description: 'An optional revised abstraction (one sentence, max 25 words), or null if no revision is needed.' },
    source_ids: { ...idArray, description: 'Fragment IDs relevant to this assessment.' },
  },
};

export const applySchema = {
  type: 'object',
  additionalProperties: false,
  required: ['question', 'rationale', 'source_ids'],
  properties: {
    question: { ...str, description: 'One concrete question the next experiment should answer.' },
    rationale: { ...str, description: 'Why this question follows from the record, in one or two sentences.' },
    source_ids: { ...idArray, description: 'Fragment IDs this question is grounded in.' },
  },
};

export function wordCount(text) {
  return String(text).trim().split(/\s+/).filter(Boolean).length;
}

function checkString(value, name, problems, { max = MAX_FIELD_CHARS, allowEmpty = false } = {}) {
  if (typeof value !== 'string') { problems.push(`${name} must be a string`); return; }
  if (!allowEmpty && !value.trim()) problems.push(`${name} is empty`);
  if (value.length > max) problems.push(`${name} exceeds ${max} characters`);
}

function checkIds(ids, name, known, problems, { allowEmpty = false } = {}) {
  if (!Array.isArray(ids)) { problems.push(`${name} must be an array`); return; }
  if (!allowEmpty && ids.length === 0) problems.push(`${name} is empty`);
  const seen = new Set();
  for (const id of ids) {
    if (!known.has(id)) problems.push(`${name} contains unknown fragment id "${String(id).slice(0, 20)}"`);
    if (seen.has(id)) problems.push(`${name} repeats "${id}"`);
    seen.add(id);
  }
}

function checkSentence(text, name, problems) {
  checkString(text, name, problems, { max: 400 });
  if (typeof text !== 'string') return;
  const words = wordCount(text);
  if (words > MAX_ABSTRACTION_WORDS) problems.push(`${name} has ${words} words; the maximum is ${MAX_ABSTRACTION_WORDS}`);
}

export function validateAbstraction(output, knownIds) {
  const problems = [];
  if (!output || typeof output !== 'object' || Array.isArray(output)) return ['output is not an object'];
  checkSentence(output.abstraction, 'abstraction', problems);
  checkIds(output.supporting_fragment_ids, 'supporting_fragment_ids', knownIds, problems);
  checkString(output.foregrounded_meaning, 'foregrounded_meaning', problems);
  if (!Array.isArray(output.omitted_context)) problems.push('omitted_context must be an array');
  else output.omitted_context.forEach((item, i) => {
    if (!item || typeof item !== 'object') { problems.push(`omitted_context[${i}] is not an object`); return; }
    if (!knownIds.has(item.fragment_id)) problems.push(`omitted_context[${i}].fragment_id is unknown`);
    checkString(item.detail, `omitted_context[${i}].detail`, problems);
    checkString(item.why_it_matters, `omitted_context[${i}].why_it_matters`, problems);
  });
  checkString(output.uncertainty, 'uncertainty', problems);
  checkString(output.reflection_question, 'reflection_question', problems);
  return problems;
}

export function validateReconnect(output, knownIds) {
  const problems = [];
  if (!output || typeof output !== 'object' || Array.isArray(output)) return ['output is not an object'];
  checkString(output.what_it_adds, 'what_it_adds', problems);
  if (!['supports', 'qualifies', 'challenges', 'insufficient_evidence'].includes(output.relation)) problems.push('relation is not one of supports | qualifies | challenges | insufficient_evidence');
  if (output.revised_abstraction !== null && output.revised_abstraction !== undefined && output.revised_abstraction !== '') checkSentence(output.revised_abstraction, 'revised_abstraction', problems);
  checkIds(output.source_ids, 'source_ids', knownIds, problems);
  return problems;
}

export function validateApply(output, knownIds) {
  const problems = [];
  if (!output || typeof output !== 'object' || Array.isArray(output)) return ['output is not an object'];
  checkString(output.question, 'question', problems, { max: 500 });
  if (typeof output.question === 'string' && !/\?\s*$/.test(output.question.trim())) problems.push('question must end with a question mark');
  checkString(output.rationale, 'rationale', problems);
  checkIds(output.source_ids, 'source_ids', knownIds, problems);
  return problems;
}

// ---- Request-body validation (user input is untrusted) ----

export function parseFragments(body) {
  const problems = [];
  const fragments = body?.fragments;
  if (!Array.isArray(fragments) || fragments.length < 2 || fragments.length > 4) problems.push('fragments must contain 2 to 4 items');
  else fragments.forEach((f, i) => {
    if (!f || typeof f !== 'object') { problems.push(`fragments[${i}] is not an object`); return; }
    if (!FRAGMENT_ID.test(String(f.id))) problems.push(`fragments[${i}].id must match F1..F4`);
    if (typeof f.text !== 'string') problems.push(`fragments[${i}].text must be a string`);
    else if (f.text.length > MAX_FRAGMENT_CHARS) problems.push(`fragments[${i}].text exceeds ${MAX_FRAGMENT_CHARS} characters`);
  });
  if (problems.length) return { problems };
  const ids = fragments.map(f => f.id);
  if (new Set(ids).size !== ids.length) return { problems: ['fragment ids must be unique'] };
  return { fragments: fragments.map(f => ({ id: f.id, text: f.text.trim() || '(blank fragment)' })), ids: new Set(ids), problems };
}

export function parseIdList(value, name, known, problems, { allowEmpty = true } = {}) {
  if (value === undefined) value = [];
  if (!Array.isArray(value)) { problems.push(`${name} must be an array`); return []; }
  const out = [];
  for (const id of value) {
    if (!known.has(id)) { problems.push(`${name} contains an unknown fragment id`); continue; }
    if (!out.includes(id)) out.push(id);
  }
  if (!allowEmpty && !out.length) problems.push(`${name} is empty`);
  return out;
}

export function parseText(value, name, problems, { max = MAX_FIELD_CHARS, required = false } = {}) {
  if (value === undefined || value === null) { if (required) problems.push(`${name} is required`); return ''; }
  if (typeof value !== 'string') { problems.push(`${name} must be a string`); return ''; }
  if (value.length > max) { problems.push(`${name} exceeds ${max} characters`); return ''; }
  if (required && !value.trim()) problems.push(`${name} is empty`);
  return value.trim();
}
