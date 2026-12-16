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

async function createCopilotClient(token, factory) {
  if (factory) {
    return factory({ mode: 'empty', github: { token, useLoggedInUser: false } });
  }
  const { CopilotClient } = await import('@microsoft/copilot-sdk');
  return new CopilotClient({
    mode: 'empty',
    github: { token, useLoggedInUser: false },
  });
}

async function generateWithCopilot({ token, model, prompt, factory }) {
  const client = await createCopilotClient(token, factory);
  let session;
  try {
    await client.start();
    session = await client.createSession({
      model,
      systemMessage: { mode: 'replace', content: prompt.system },
      tools: { availableTools: [] },
      enableConfigDiscovery: false,
    });
    const response = await session.sendAndWait({ prompt: prompt.user }, UPSTREAM_TIMEOUT_MS);
    const answer = response?.data?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      throw new Error('The configured Copilot model returned no usable answer.');
    }
    return answer.trim();
  } finally {
    if (session) await session.disconnect().catch(() => {});
    await client.stop().catch(() => {});
  }
}

export async function handleCreativeAgent(req, res, dependencies = {}) {
  const env = dependencies.env ?? process.env;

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

  const token = env.COPILOT_GITHUB_TOKEN;
  if (typeof token !== 'string' || token.length < 20) {
    return send(res, 503, { error: 'GitHub Copilot runtime is not configured.' });
  }
  const model = env.COPILOT_MODEL?.trim() || 'auto';

  let prompt;
  try {
    prompt = buildCreativePrompt(body.type, body.task);
  } catch {
    return send(res, 500, { error: 'Creative instructions could not be loaded.' });
  }

  try {
    const answer = await generateWithCopilot({
      token,
      model,
      prompt,
      factory: dependencies.createClient,
    });
    return send(res, 200, {
      answer,
      taskType: body.type,
      provider: 'GitHub Copilot',
      model,
      qualityChecks: prompt.qualityChecks,
      note: 'Quality checks are provided for review; this response has not independently passed them.',
    });
  } catch (error) {
    const timedOut = /timed? ?out|timeout/i.test(error?.message ?? '');
    return send(res, timedOut ? 504 : 502, {
      error: timedOut
        ? 'The model request timed out.'
        : 'GitHub Copilot could not complete the request.',
    });
  }
}

export default async function handler(req, res) {
  return handleCreativeAgent(req, res);
}
