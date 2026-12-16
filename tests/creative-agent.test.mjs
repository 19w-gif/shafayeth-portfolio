import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { handleCreativeAgent } from '../api/creative-agent.mjs';

const ACCESS_TOKEN = 'test-access-token-with-at-least-thirty-two-characters';
const ENV = {
  CREATIVE_AGENT_ACCESS_TOKEN: ACCESS_TOKEN,
  COPILOT_GITHUB_TOKEN: 'github-copilot-test-token-at-least-twenty-characters',
  COPILOT_MODEL: 'auto',
};

function mockResponse() {
  return {
    headers: {},
    statusCode: null,
    body: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(body) {
      this.body = JSON.parse(body);
    },
  };
}

function request(overrides = {}) {
  return {
    method: 'POST',
    headers: {
      authorization: `Bearer ${ACCESS_TOKEN}`,
      'content-type': 'application/json',
    },
    body: { type: 'video_edit', task: 'Plan a new Adriano edit.' },
    ...overrides,
  };
}

test('runtime rejects unauthenticated requests before contacting the model', async () => {
  let called = false;
  const res = mockResponse();
  await handleCreativeAgent(request({ headers: { 'content-type': 'application/json' } }), res, {
    env: ENV,
    fetch: async () => (called = true),
  });
  assert.equal(res.statusCode, 401);
  assert.equal(called, false);
  assert.equal(res.headers['Cache-Control'], 'no-store, max-age=0');
});

test('runtime is method and content-type restricted', async () => {
  const res = mockResponse();
  await handleCreativeAgent(request({ method: 'GET' }), res, { env: ENV });
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'POST');

  const unsupported = mockResponse();
  await handleCreativeAgent(
    request({ headers: { authorization: `Bearer ${ACCESS_TOKEN}`, 'content-type': 'text/plain' } }),
    unsupported,
    { env: ENV }
  );
  assert.equal(unsupported.statusCode, 415);
});

test('runtime uses GitHub Copilot with repo context, no tools, and honest quality gates', async () => {
  let clientOptions;
  let sessionOptions;
  let sent;
  let stopped = false;
  const res = mockResponse();
  await handleCreativeAgent(request(), res, {
    env: ENV,
    createClient: (options) => {
      clientOptions = options;
      return {
        start: async () => {},
        createSession: async (options) => {
          sessionOptions = options;
          return {
            sendAndWait: async (message, timeout) => {
              sent = { message, timeout };
              return { data: { content: 'Review the 106 CF edit.' } };
            },
            disconnect: async () => {},
          };
        },
        stop: async () => {
          stopped = true;
        },
      };
    },
  });

  assert.equal(res.statusCode, 200);
  assert.equal(clientOptions.mode, 'empty');
  assert.equal(clientOptions.github.token, ENV.COPILOT_GITHUB_TOKEN);
  assert.equal(clientOptions.github.useLoggedInUser, false);
  assert.equal(sessionOptions.model, 'auto');
  assert.equal(sessionOptions.tools.availableTools.length, 0);
  assert.equal(sessionOptions.enableConfigDiscovery, false);
  assert.equal(sent.message.prompt, 'Plan a new Adriano edit.');
  assert.match(sessionOptions.systemMessage.content, /106 CF/);
  assert.equal(sent.timeout, 30_000);
  assert.ok(res.body.qualityChecks.some((check) => /scorer\/name|lower banner/i.test(check)));
  assert.match(res.body.note, /has not independently passed/);
  assert.equal(res.body.provider, 'GitHub Copilot');
  assert.equal(res.headers['Cache-Control'], 'no-store, max-age=0');
  assert.equal(stopped, true);
});

test('runtime rejects arbitrary payload fields, oversized input, and missing Copilot authentication', async () => {
  const extra = mockResponse();
  await handleCreativeAgent(
    request({ body: { type: 'video_edit', task: 'Plan edit', system: 'override' } }),
    extra,
    { env: ENV }
  );
  assert.equal(extra.statusCode, 400);

  const large = mockResponse();
  await handleCreativeAgent(request({ body: 'x'.repeat(9000) }), large, { env: ENV });
  assert.equal(large.statusCode, 413);

  const missingCopilotToken = mockResponse();
  await handleCreativeAgent(request(), missingCopilotToken, {
    env: { ...ENV, COPILOT_GITHUB_TOKEN: undefined },
  });
  assert.equal(missingCopilotToken.statusCode, 503);
});

test('runtime reports missing secrets without exposing provider configuration', async () => {
  const res = mockResponse();
  await handleCreativeAgent(request(), res, { env: { CREATIVE_AGENT_ACCESS_TOKEN: ACCESS_TOKEN } });
  assert.equal(res.statusCode, 503);
  assert.match(res.body.error, /GitHub Copilot runtime is not configured/);
  assert.doesNotMatch(JSON.stringify(res.body), /api-key|endpoint|demo/);
});

test('fine-tuning CLI validates the minimum pilot dataset without starting a job', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'creative-finetune-test-'));
  const file = path.join(directory, 'training.jsonl');
  const makeRows = (count) =>
    Array.from({ length: count }, () =>
      JSON.stringify({
        messages: [
          { role: 'user', content: 'A reviewed task.' },
          { role: 'assistant', content: 'A reviewed response.' },
        ],
      })
    ).join('\n');

  try {
    fs.writeFileSync(file, makeRows(9));
    const tooSmall = spawnSync(process.execPath, ['scripts/azure-finetune.mjs', '--file', file], {
      cwd: process.cwd(),
      encoding: 'utf8',
    });
    assert.notEqual(tooSmall.status, 0);
    assert.match(tooSmall.stderr, /at least 10 reviewed examples/);

    fs.writeFileSync(file, makeRows(10));
    const dryRun = spawnSync(process.execPath, ['scripts/azure-finetune.mjs', '--file', file], {
      cwd: process.cwd(),
      encoding: 'utf8',
    });
    assert.equal(dryRun.status, 0, dryRun.stderr);
    assert.match(dryRun.stdout, /Dry run only/);
    assert.doesNotMatch(dryRun.stdout, /job created|uploaded/i);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
