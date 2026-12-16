#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = path.join(ROOT, 'training', 'sft_drafts.jsonl');
const args = process.argv.slice(2);
const exportAt = args.indexOf('--export');
const outputPath = exportAt === -1 ? null : args[exportAt + 1];

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function readRecords() {
  const rows = fs
    .readFileSync(sourcePath, 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`Invalid JSON on line ${index + 1}: ${error.message}`);
      }
    });

  const ids = new Set();
  for (const row of rows) {
    if (!row.id || ids.has(row.id)) throw new Error(`Missing or duplicate example id: ${row.id}`);
    ids.add(row.id);
    if (!['draft', 'approved'].includes(row.review_status)) {
      throw new Error(`${row.id}: review_status must be draft or approved`);
    }
    if (!Array.isArray(row.messages) || row.messages.length < 2) {
      throw new Error(`${row.id}: expected a user/assistant message pair`);
    }
    if (!row.messages.some((message) => message.role === 'user')) {
      throw new Error(`${row.id}: missing user message`);
    }
    if (!row.messages.some((message) => message.role === 'assistant')) {
      throw new Error(`${row.id}: missing assistant target`);
    }
    if (
      row.messages.some(
        (message) => !message.content || !['system', 'user', 'assistant'].includes(message.role)
      )
    ) {
      throw new Error(`${row.id}: each message needs supported role and non-empty content`);
    }
    if (!Array.isArray(row.sources) || row.sources.length === 0) {
      throw new Error(`${row.id}: cite at least one source-of-truth file`);
    }
  }
  return rows;
}

try {
  const records = readRecords();
  const approved = records.filter((record) => record.review_status === 'approved');

  if (!outputPath) {
    console.log(`${records.length} draft examples; ${approved.length} approved for export.`);
    console.log(
      'Review each assistant target, set review_status to "approved", then export for provider-specific validation.'
    );
  } else if (args.filter((arg) => arg === '--export').length !== 1 || !outputPath) {
    fail('Usage: node scripts/prepare-sft.mjs [--export <output.jsonl>]');
  } else if (approved.length === 0) {
    fail(
      'No approved examples. Review and approve targets before exporting; drafts are never silently used for training.'
    );
  } else {
    const destination = path.resolve(process.cwd(), outputPath);
    if (destination === sourcePath)
      throw new Error('Output cannot overwrite the draft source file.');
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(
      destination,
      approved.map(({ messages }) => JSON.stringify({ messages })).join('\n') + '\n',
      { flag: 'wx' }
    );
    console.log(`Exported ${approved.length} approved examples to ${destination}`);
    console.log(
      'Validate the output format against the chosen model provider before any training run.'
    );
  }
} catch (error) {
  fail(error.message);
}
