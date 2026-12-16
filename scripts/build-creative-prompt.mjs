#!/usr/bin/env node

import { formatCreativePrompt, TASK_TYPES } from '../lib/creative-prompt.mjs';

const args = process.argv.slice(2);

function option(name) {
  const index = args.indexOf(name);
  return index === -1 ? null : (args[index + 1] ?? null);
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

const type = option('--type');
const task = option('--task');

if (!type || !Object.hasOwn(TASK_TYPES, type)) {
  fail(
    `Choose a task type: ${Object.keys(TASK_TYPES).join(', ')}. Example: npm run creative:prompt -- --type video_edit --task "Plan the edit"`
  );
} else if (!task || task.trim().length < 3 || task.length > 6000) {
  fail('Provide --task with 3 to 6000 characters. This tool only assembles a local prompt.');
} else {
  try {
    process.stdout.write(formatCreativePrompt(type, task) + '\n');
  } catch (error) {
    fail(`Could not assemble the prompt: ${error.message}`);
  }
}
