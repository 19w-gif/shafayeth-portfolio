#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

const API_VERSION = '2024-10-21';
const MINIMUM_EXAMPLES = 10;
const args = process.argv.slice(2);

function option(name) {
  const index = args.indexOf(name);
  return index === -1 ? null : (args[index + 1] ?? null);
}

function hasFlag(name) {
  return args.includes(name);
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function readJsonl(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  if (!raw.trim()) throw new Error('Training file is empty.');
  const rows = raw
    .trim()
    .split(/\r?\n/)
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch {
        throw new Error(`Invalid JSON on line ${index + 1}.`);
      }
    });
  if (rows.length < MINIMUM_EXAMPLES) {
    throw new Error(
      `Need at least ${MINIMUM_EXAMPLES} reviewed examples for this guarded pilot; found ${rows.length}. Check current provider minimums before submission.`
    );
  }
  rows.forEach((row, index) => {
    if (!Array.isArray(row.messages) || row.messages.length < 2) {
      throw new Error(`Line ${index + 1} must contain a messages array.`);
    }
    if (
      row.messages.some(
        (message) =>
          !message ||
          !['system', 'user', 'assistant'].includes(message.role) ||
          typeof message.content !== 'string' ||
          !message.content.trim()
      )
    ) {
      throw new Error(`Line ${index + 1} has an unsupported or empty message.`);
    }
    if (!row.messages.some((message) => message.role === 'user')) {
      throw new Error(`Line ${index + 1} is missing a user message.`);
    }
    if (!row.messages.some((message) => message.role === 'assistant')) {
      throw new Error(`Line ${index + 1} is missing an assistant target.`);
    }
  });
  return { raw, count: rows.length };
}

function getAzureEndpoint(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Set AZURE_OPENAI_ENDPOINT to your Azure OpenAI resource URL.');
  }
  if (
    url.protocol !== 'https:' ||
    !url.hostname.endsWith('.openai.azure.com') ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.pathname !== '/' && url.pathname !== '')
  ) {
    throw new Error('AZURE_OPENAI_ENDPOINT must be an HTTPS Azure OpenAI resource root URL.');
  }
  return url.origin;
}

async function azureRequest(url, apiKey, init = {}) {
  const response = await fetch(url, {
    ...init,
    headers: { 'api-key': apiKey, ...init.headers },
  });
  if (!response.ok) {
    throw new Error(
      `Azure request failed with HTTP ${response.status}. Check Azure's deployment/model requirements without sharing secrets.`
    );
  }
  return response.json();
}

async function submit({ filePath, model, raw }) {
  const endpoint = getAzureEndpoint(process.env.AZURE_OPENAI_ENDPOINT);
  const apiKey = process.env.AZURE_OPENAI_API_KEY;
  if (!apiKey) throw new Error('Set AZURE_OPENAI_API_KEY in your local secret store.');

  const fileForm = new FormData();
  fileForm.append('purpose', 'fine-tune');
  fileForm.append('file', new Blob([raw], { type: 'application/jsonl' }), path.basename(filePath));
  const uploaded = await azureRequest(
    `${endpoint}/openai/files?api-version=${API_VERSION}`,
    apiKey,
    { method: 'POST', body: fileForm }
  );
  if (typeof uploaded.id !== 'string' || !uploaded.id) {
    throw new Error(
      'Azure accepted the upload but did not return a file ID; do not retry blindly.'
    );
  }
  console.log(`Uploaded approved data as Azure file ${uploaded.id}.`);

  const job = await azureRequest(
    `${endpoint}/openai/fine_tuning/jobs?api-version=${API_VERSION}`,
    apiKey,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        training_file: uploaded.id,
        hyperparameters: { n_epochs: 2 },
      }),
    }
  );
  if (typeof job.id !== 'string' || !job.id) {
    throw new Error('Azure returned no training job ID. Check the Azure portal before retrying.');
  }
  console.log(`Fine-tuning job created: ${job.id}`);
  console.log(`Status: ${job.status ?? 'unknown'}`);
  console.log(
    'No model deployment or production switch was made. Evaluate the result before any rollout.'
  );
}

try {
  if (hasFlag('--help')) {
    console.log(
      'Validate only: npm run fine-tune:azure -- --file training/approved-training.jsonl'
    );
    console.log(
      'Submit explicitly: add --base-model <supported-model> --submit --confirm-reviewed-approved-data --confirm-provider-costs'
    );
    process.exit(0);
  }
  const fileOption = option('--file');
  const model = option('--base-model');
  const submission = hasFlag('--submit');
  if (!fileOption)
    throw new Error(
      'Usage: npm run fine-tune:azure -- --file training/approved.jsonl [--base-model <supported-model>] [--submit --confirm-reviewed-approved-data --confirm-provider-costs]'
    );
  if (
    args.some(
      (argument) =>
        argument.startsWith('--') &&
        ![
          '--file',
          '--base-model',
          '--submit',
          '--confirm-reviewed-approved-data',
          '--confirm-provider-costs',
          '--help',
        ].includes(argument)
    )
  ) {
    throw new Error('Unknown option.');
  }
  const filePath = path.resolve(process.cwd(), fileOption);
  const { raw, count } = readJsonl(filePath);
  console.log(`Validated ${count} JSONL training examples.`);
  if (!submission) {
    console.log('Dry run only. No upload or training job was started.');
    console.log('Model/provider-specific availability and data rights still need review.');
  } else {
    if (!model || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,100}$/.test(model)) {
      throw new Error('Choose an explicit Azure-supported base model with --base-model.');
    }
    if (!hasFlag('--confirm-reviewed-approved-data') || !hasFlag('--confirm-provider-costs')) {
      throw new Error(
        'Submission requires --confirm-reviewed-approved-data and --confirm-provider-costs.'
      );
    }
    await submit({ filePath, model, raw });
  }
} catch (error) {
  fail(error.message);
}
