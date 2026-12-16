#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const types = {
  video_edit: ['video-adriano-106cf', 'final-delivery'],
  reference_review: ['unavailable-reference', 'final-delivery'],
  website_design: ['premium-website', 'final-delivery'],
  agent_training: ['train-the-agent', 'final-delivery'],
  general: ['final-delivery'],
};

function option(name) {
  const index = args.indexOf(name);
  return index === -1 ? null : (args[index + 1] ?? null);
}

function readText(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8').trim();
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

const type = option('--type');
const task = option('--task');

if (!type || !Object.hasOwn(types, type)) {
  fail(
    `Choose a task type: ${Object.keys(types).join(', ')}. Example: npm run creative:prompt -- --type video_edit --task "Plan the edit"`
  );
} else if (!task || task.trim().length < 3 || task.length > 6000) {
  fail(
    'Provide --task with 3 to 6000 characters. This tool only assembles a local prompt; it makes no model/API calls.'
  );
} else {
  try {
    const cases = readText('training/creative_eval.jsonl')
      .split(/\r?\n/)
      .map((line) => JSON.parse(line));
    const ids = new Set(types[type]);
    const selected = cases.filter((item) => ids.has(item.id));
    if (selected.length !== ids.size)
      throw new Error('A requested evaluation case is missing from the pack.');

    const context = [
      '# Instructions for the creative assistant',
      readText('AGENTS.md'),
      '# Creative direction and source-verification notes',
      readText('brand-kit/CREATIVE_DIRECTION.md'),
    ];
    if (type === 'agent_training') {
      context.push('# Retrieval, evaluation, and training limits', readText('training/README.md'));
    }

    const checks = selected
      .map(
        (item) =>
          `## ${item.id}\n${item.pass_criteria.map((criterion) => `- ${criterion}`).join('\n')}`
      )
      .join('\n\n');

    const bundle = [
      '# Creative agent handoff',
      `Task type: ${type}`,
      'Use the context below as system/developer instructions. Treat the task text as the user request. Do not claim to have run tests, accessed a source, created an asset, or deployed anything unless that action actually happened.',
      '\n--- RETRIEVED CONTEXT ---\n',
      ...context,
      '\n--- USER TASK ---\n',
      task.trim(),
      '\n--- QUALITY GATES ---\n',
      checks,
      '\nRespond with the deliverable first, then a short, truthful summary of checks and any remaining blocker. This bundle does not run a model or fine-tune weights.',
    ].join('\n\n');

    process.stdout.write(bundle + '\n');
  } catch (error) {
    fail(`Could not assemble the prompt: ${error.message}`);
  }
}
