import { timingSafeEqual } from 'node:crypto';
import { buildCreativePrompt, TASK_TYPES } from '../lib/creative-prompt.mjs';

const MAX_BODY_BYTES = 8 * 1024;
const MAX_OUTPUT_TOKENS = 1200;
const UPSTREAM_TIMEOUT_MS = 30_000;

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

function isAuthorized(req, configuredToken) {
  if (typeof configuredToken !== 'string' || configuredToken.length < 32) return false;
  const authorization = req.headers?.authorization;
  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) return false;
  const supplied = Buffer.from(authorization.slice(7));
  const expected = Buffer.from(configuredToken);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function getRequestBody(req) {
  if (req.body && typeof req.body === 'object') {
    const size = Buffer.byteLength(JSON.stringify(req.body));
    if (size > MAX_BODY_BYTES)
      throw Object.assign(new Error('Request too large.'), { status: 413 });
    return req.body;
  }
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body) > MAX_BODY_BYTES)
      throw Object.assign(new Error('Request too large.'), { status: 413 });
    try {
      return JSON.parse(req.body);
    } catch {
      throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 });
    }
  }
  throw Object.assign(new Error('A JSON request body is required.'), { status: 400 });
}

function configuredAzureEndpoint(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const allowedHost =
    url.protocol === 'https:' &&
    (url.hostname.endsWith('.openai.azure.com') || url.hostname.endsWith('.services.ai.azure.com'));
  if (!allowedHost || url.username || url.password || url.search || url.hash) return null;
  if (url.pathname !== '/' && url.pathname !== '') return null;
  return url.origin;
}

export async function handleCreativeAgent(req, res, dependencies = {}) {
  const env = dependencies.env ?? process.env;
  const doFetch = dependencies.fetch ?? fetch;

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { error: 'Method not allowed.' });
  }
  if (!isAuthorized(req, env.CREATIVE_AGENT_ACCESS_TOKEN)) {
    return send(res, env.CREATIVE_AGENT_ACCESS_TOKEN ? 401 : 503, {
      error: env.CREATIVE_AGENT_ACCESS_TOKEN
        ? 'Authentication required.'
        : 'Creative agent access is not configured.',
    });
  }
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers?.['content-type'] ?? '')) {
    return send(res, 415, { error: 'Use Content-Type: application/json.' });
  }

  let body;
  try {
    body = getRequestBody(req);
  } catch (error) {
    return send(res, error.status ?? 400, { error: error.message });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return send(res, 400, { error: 'Request body must be a JSON object.' });
  }
  if (Object.keys(body).some((key) => !['type', 'task'].includes(key))) {
    return send(res, 400, { error: 'Only type and task fields are accepted.' });
  }
  if (!Object.hasOwn(TASK_TYPES, body.type)) {
    return send(res, 400, { error: `type must be one of: ${Object.keys(TASK_TYPES).join(', ')}.` });
  }
  if (typeof body.task !== 'string' || body.task.trim().length < 3 || body.task.length > 6000) {
    return send(res, 400, { error: 'task must contain 3 to 6000 characters.' });
  }

  const endpoint = configuredAzureEndpoint(env.AZURE_OPENAI_ENDPOINT);
  const apiKey = env.AZURE_OPENAI_API_KEY;
  const deployment = env.AZURE_OPENAI_DEPLOYMENT;
  if (!endpoint || !apiKey || !deployment) {
    return send(res, 503, { error: 'Azure AI runtime is not configured.' });
  }

  let prompt;
  try {
    prompt = buildCreativePrompt(body.type, body.task);
  } catch {
    return send(res, 500, { error: 'Creative instructions could not be loaded.' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const upstream = await doFetch(`${endpoint}/openai/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        model: deployment,
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user },
        ],
        max_completion_tokens: MAX_OUTPUT_TOKENS,
        temperature: 0.5,
      }),
      signal: controller.signal,
    });
    if (!upstream.ok) {
      return send(res, 502, { error: 'The configured model provider returned an error.' });
    }

    const result = await upstream.json();
    const answer = result?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      return send(res, 502, { error: 'The configured model returned no usable answer.' });
    }
    return send(res, 200, {
      answer: answer.trim(),
      taskType: body.type,
      deployment,
      qualityChecks: prompt.qualityChecks,
      note: 'Quality checks are provided for review; this response has not independently passed them.',
    });
  } catch (error) {
    const timedOut = error?.name === 'AbortError';
    return send(res, timedOut ? 504 : 502, {
      error: timedOut ? 'The model request timed out.' : 'The model provider could not be reached.',
    });
  } finally {
    clearTimeout(timeout);
  }
}

export default async function handler(req, res) {
  return handleCreativeAgent(req, res);
}
