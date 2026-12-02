// Provider layer. Two ways to reach a real Claude model, selected at startup:
//   "api"         - Claude API via @anthropic-ai/sdk, needs ANTHROPIC_API_KEY.
//   "claude-code" - Claude Agent SDK, which runs the local Claude Code runtime
//                   and uses the Claude Code login already on this machine.
// Credentials never leave the server process; nothing here is sent to the browser
// except the provider name, the model name, and token counts.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export class ProviderError extends Error {
  constructor(code, message, { status = 502, retryable = false, cause } = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.retryable = retryable;
    if (cause) this.cause = cause;
  }
}

const REQUEST_TIMEOUT_MS = Number(process.env.FOLD_RECALL_TIMEOUT_MS) || 120_000;
const MAX_CONCURRENT = Number(process.env.FOLD_RECALL_MAX_CONCURRENT) || 2;

function claudeCodeLoginPresent() {
  if (process.env.CLAUDE_CODE_OAUTH_TOKEN) return true;
  try {
    const file = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), '.credentials.json');
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Boolean(data?.claudeAiOauth?.accessToken);
  } catch {
    return false;
  }
}

export function detectProvider() {
  const requested = (process.env.FOLD_RECALL_PROVIDER || 'auto').toLowerCase();
  const hasApiKey = Boolean(process.env.ANTHROPIC_API_KEY);
  const hasLogin = claudeCodeLoginPresent();

  if (requested === 'api' || (requested === 'auto' && hasApiKey)) {
    if (!hasApiKey) return { name: null, reason: 'FOLD_RECALL_PROVIDER=api but ANTHROPIC_API_KEY is not set.' };
    return { name: 'api', model: process.env.FOLD_RECALL_MODEL || 'claude-opus-5-5', auth: 'ANTHROPIC_API_KEY' };
  }
  if (requested === 'claude-code' || requested === 'auto') {
    if (!hasLogin) {
      return { name: null, reason: 'No ANTHROPIC_API_KEY and no Claude Code login found (~/.claude/.credentials.json). Run `claude login` or set ANTHROPIC_API_KEY in .env.' };
    }
    return { name: 'claude-code', model: process.env.FOLD_RECALL_MODEL || null, auth: 'Claude Code login' };
  }
  return { name: null, reason: `Unknown FOLD_RECALL_PROVIDER "${requested}". Use auto, api, or claude-code.` };
}

// ---- simple concurrency gate so a demo laptop is not flooded with subprocesses ----
let inFlight = 0;
async function withSlot(fn) {
  if (inFlight >= MAX_CONCURRENT) {
    throw new ProviderError('busy', `The server is already handling ${inFlight} inference requests. Try again in a moment.`, { status: 429, retryable: true });
  }
  inFlight++;
  try { return await fn(); } finally { inFlight--; }
}


function contentWithImages(user, images) {
  if (!images.length) return user;
  return [{type:'text',text:user}, ...images.flatMap(p=>[
    {type:'text',text:`Reference photo: ${p.label}`},
    {type:'image',source:{type:'base64',media_type:p.media_type,data:p.data}},
  ])];
}
async function* imagePrompt(user, images) {
  yield {type:'user',message:{role:'user',content:contentWithImages(user,images)},parent_tool_use_id:null};
}

// ---- Claude API provider ----
let apiClient = null;
async function runViaApi({ system, user, schema, model, signal, images = [] }) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  apiClient ??= new Anthropic({ timeout: REQUEST_TIMEOUT_MS, maxRetries: 1 });
  let response;
  try {
    response = await apiClient.messages.create({
      model,
      max_tokens: 4000,
      system,
      messages: [{ role: 'user', content: contentWithImages(user, images) }],
      output_config: { format: { type: 'json_schema', schema } },
    }, { signal });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new ProviderError('auth', 'The Claude API rejected the API key.', { status: 502, cause: error });
    if (error instanceof Anthropic.RateLimitError) throw new ProviderError('rate_limited', 'The Claude API rate limit was hit. Wait a moment and try again.', { status: 429, retryable: true, cause: error });
    if (error instanceof Anthropic.APIConnectionTimeoutError || error?.name === 'AbortError') throw new ProviderError('timeout', 'The model request timed out.', { status: 504, retryable: true, cause: error });
    if (error instanceof Anthropic.APIError) throw new ProviderError('upstream', `Claude API error ${error.status}: ${error.message}`, { status: 502, cause: error });
    throw new ProviderError('upstream', error?.message || 'Unknown provider failure.', { cause: error });
  }
  if (response.stop_reason === 'refusal') throw new ProviderError('refusal', 'The model declined this request.', { status: 502 });
  if (response.stop_reason === 'max_tokens') throw new ProviderError('malformed', 'The model response was cut off before it finished.', { status: 502, retryable: true });
  const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
  let output;
  try { output = JSON.parse(text); } catch (error) {
    throw new ProviderError('malformed', 'The model returned output that is not valid JSON.', { status: 502, retryable: true, cause: error });
  }
  return {
    output,
    meta: {
      provider: 'Claude API',
      model: response.model || model,
      usage: { input_tokens: response.usage?.input_tokens, output_tokens: response.usage?.output_tokens },
    },
  };
}

// ---- Claude Agent SDK provider (uses the Claude Code login) ----
const agentCwd = path.join(os.tmpdir(), 'fold-recall-agent-cwd');
function childEnv() {
  // Drop markers of a parent Claude Code session so the runtime starts cleanly,
  // and identify this app in the SDK User-Agent.
  const env = { ...process.env, CLAUDE_AGENT_SDK_CLIENT_APP: 'fold-recall/0.1.0' };
  for (const key of Object.keys(env)) {
    if (key === 'CLAUDECODE' || key === 'CLAUDE_PID' || key.startsWith('CLAUDE_CODE_')) {
      if (key !== 'CLAUDE_CODE_OAUTH_TOKEN') delete env[key];
    }
  }
  return env;
}

async function runViaClaudeCode({ system, user, schema, model, signal, images = [] }) {
  const { query } = await import('@anthropic-ai/claude-agent-sdk');
  fs.mkdirSync(agentCwd, { recursive: true });
  const abortController = new AbortController();
  const onAbort = () => abortController.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  let result = null;
  let seenModel = null;
  let rateLimited = false;
  const stderrLines = [];
  try {
    const stream = query({
      prompt: images.length ? imagePrompt(user, images) : user,
      options: {
        systemPrompt: { type: 'custom', prompt: system },
        tools: [],               // no built-in tools: this is a single structured answer
        settingSources: [],      // ignore user/project settings and CLAUDE.md files
        permissionMode: 'dontAsk',
        maxTurns: 4,             // leaves room for the structured-output retry loop
        persistSession: false,
        outputFormat: { type: 'json_schema', schema },
        ...(model ? { model } : {}),
        effort: process.env.FOLD_RECALL_EFFORT || 'medium',
        cwd: agentCwd,
        env: childEnv(),
        abortController,
        stderr: line => { if (stderrLines.length < 20) stderrLines.push(String(line).slice(0, 300)); },
      },
    });
    for await (const message of stream) {
      if (message.type === 'assistant' && message.message?.model) seenModel = message.message.model;
      if (message.type === 'rate_limit_event') rateLimited = true;
      if (message.type === 'result') result = message;
    }
  } catch (error) {
    if (abortController.signal.aborted || signal?.aborted) throw new ProviderError('timeout', 'The model request timed out.', { status: 504, retryable: true, cause: error });
    if (result) {
      // A single-shot query() throws after yielding an error result; the result carries the detail.
    } else {
      const detail = stderrLines.join(' | ');
      throw new ProviderError('upstream', `The Claude Code runtime failed: ${error?.message || error}${detail ? ' — ' + detail : ''}`, { cause: error });
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }

  if (!result) throw new ProviderError('upstream', 'The Claude Code runtime ended without a result.');
  const modelName = seenModel || Object.keys(result.modelUsage || {})[0] || model || 'unknown';
  if (result.subtype !== 'success' || result.is_error) {
    const status = result.api_error_status;
    const errors = Array.isArray(result.errors) ? result.errors.join('; ') : (result.result || '');
    if (status === 429 || rateLimited) throw new ProviderError('rate_limited', 'The model rate limit was hit. Wait a moment and try again.', { status: 429, retryable: true });
    if (status === 401 || status === 403) throw new ProviderError('auth', 'The Claude Code login was rejected. Run `claude login` again.', { status: 502 });
    if (result.subtype === 'error_max_structured_output_retries') throw new ProviderError('malformed', 'The model could not produce output matching the required structure.', { status: 502, retryable: true });
    throw new ProviderError('upstream', `Model run failed (${result.subtype}${status ? ', HTTP ' + status : ''})${errors ? ': ' + errors.slice(0, 300) : ''}`, { status: 502, retryable: true });
  }
  if (result.structured_output === undefined || result.structured_output === null) {
    throw new ProviderError('malformed', 'The model finished without returning structured output.', { status: 502, retryable: true });
  }
  const usage = result.modelUsage?.[modelName];
  return {
    output: result.structured_output,
    meta: {
      provider: 'Claude Agent SDK (Claude Code login)',
      model: modelName,
      usage: usage ? { input_tokens: usage.inputTokens, output_tokens: usage.outputTokens, cache_read_input_tokens: usage.cacheReadInputTokens } : undefined,
      durationApiMs: result.duration_api_ms,
    },
  };
}

export function createProvider() {
  const detected = detectProvider();
  const state = { ...detected, lastLiveCall: null, calls: 0 };

  async function runStructured({ system, user, schema, images = [] }) {
    if (!state.name) throw new ProviderError('not_connected', `AI not connected. ${state.reason}`, { status: 503 });
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const run = state.name === 'api' ? runViaApi : runViaClaudeCode;
      const { output, meta } = await withSlot(() => run({ system, user, schema, images, model: state.model, signal: controller.signal }));
      const durationMs = Date.now() - started;
      state.calls++;
      state.lastLiveCall = { at: new Date().toISOString(), model: meta.model, durationMs };
      return { output, meta: { ...meta, live: true, durationMs } };
    } finally {
      clearTimeout(timer);
    }
  }

  function status() {
    return {
      connected: Boolean(state.name),
      provider: state.name === 'api' ? 'Claude API' : state.name === 'claude-code' ? 'Claude Agent SDK (Claude Code login)' : null,
      auth: state.auth || null,
      model: state.model || state.lastLiveCall?.model || (state.name === 'claude-code' ? 'Claude Code default (reported after first call)' : null),
      reason: state.name ? null : state.reason,
      lastLiveCall: state.lastLiveCall,
      calls: state.calls,
      timeoutMs: REQUEST_TIMEOUT_MS,
    };
  }

  return { runStructured, status };
}
