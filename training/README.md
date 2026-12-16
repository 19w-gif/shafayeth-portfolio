# Creative agent knowledge, runtime, and fine-tuning

## What this repository provides

The versioned instruction pack and evaluation cases are the source of truth for the Climb The Division creative assistant. The local prompt assembler and hosted endpoint load relevant instructions and checks on each task; they are not model weights and do not claim that a response has passed those checks.

## GitHub Copilot runtime and fine-tuning limits

GitHub Models has been retired. GitHub's current [Copilot SDK](https://github.com/microsoft/copilot-sdk) can run model-backed Copilot sessions for accounts with an eligible Copilot subscription and policy access. The SDK is transitioning to the Microsoft organization/package namespace; this repo uses the maintained `@microsoft/copilot-sdk` package. It is an agent runtime, not a model-weight fine-tuning service.

This repository uses the GitHub Copilot SDK for inference. Fine-tuning remains an explicitly user-triggered Azure OpenAI pilot because GitHub does not offer a general fine-tuning endpoint. See the [GitHub Models retirement notice](https://docs.github.com/en/github-models/quickstart). Check your Copilot entitlement/model access and Azure's current model, region, quota, pricing, and fine-tuning eligibility before use.

## Live text-agent runtime

The Vercel serverless endpoint is `POST /api/creative-agent`. It accepts only `type` and `task`, loads repo instructions and matching quality checks, and sends system and user messages separately to the configured GitHub Copilot SDK model. It is intentionally text-only: it does not edit video, access links, browse sources, or execute tools.

Set these in Vercel's **encrypted/sensitive** project environment settings (or a secure local environment):

- `COPILOT_GITHUB_TOKEN` — a supported GitHub Copilot SDK token with an eligible Copilot subscription and model access. Do not use or expose the token in browser JavaScript; do not commit, log, or send it in chat.
- `COPILOT_MODEL` — optional model ID available to the account; defaults to `auto`.
- `CREATIVE_AGENT_ACCESS_TOKEN` — a random secret of at least 32 characters, used as a bearer token for the endpoint. Create/store it directly in a secure secret manager; do not put it in browser JavaScript or a public page.

The endpoint is disabled until the Copilot token and access token are configured. It restricts requests to authenticated POST JSON, limits task/body size and output tokens, uses the Copilot SDK with an empty agent mode and no tools, applies a 30-second inference timeout, returns generic provider errors, and disables caching. Keep this private endpoint behind the access token; configure/monitor Copilot usage and policy in GitHub. Rotating the access token immediately revokes the previous one.

Example request from a trusted local machine (never paste a real key into shell history on a shared machine):

```sh
curl -sS https://YOUR-VERCEL-DOMAIN/api/creative-agent \
  -H "Authorization: Bearer $CREATIVE_AGENT_ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"type":"video_edit","task":"Plan a new Adriano Climb The Division edit."}'
```

Supported task types: `video_edit`, `reference_review`, `website_design`, `agent_training`, and `general`. For a local prompt handoff without a model call, run `npm run creative:prompt -- --type video_edit --task "Describe the task here"`.

## Review-gated fine-tuning

`training/sft_drafts.jsonl` currently contains **four draft examples and zero owner-approved examples**. They are not eligible for training. The currently listed project references do not constitute owner-approved ideal answers, and inaccessible social content must not be guessed or used as training data.

When at least ten diverse, owner-reviewed and rights-cleared examples have been approved—and a separate held-out set/evaluation is ready—export only approved pairs:

```sh
npm run prepare:sft -- --export training/approved-training.jsonl
npm run fine-tune:azure -- --file training/approved-training.jsonl
```

The second command validates locally and is a dry run; it uploads nothing. Azure minimums and eligible models can change, so ten is only this repo's minimum pilot safeguard, not a guarantee of provider acceptance. Keep validation/holdout records separate from training data.

Only after checking the active model/region's availability, pricing, data rights, and provider requirements, explicitly submit a training job:

```sh
npm run fine-tune:azure -- --file training/approved-training.jsonl \
  --base-model YOUR-AZURE-SUPPORTED-BASE-MODEL \
  --submit --confirm-reviewed-approved-data --confirm-provider-costs
```

Before running, set `AZURE_OPENAI_ENDPOINT` and load `AZURE_OPENAI_API_KEY` from your local secret manager into the process environment. Never put a real key in shell history, source control, or chat. Submission sends the selected JSONL to Azure and can incur provider charges. The command requires explicit acknowledgements, uploads the file, creates a two-epoch fine-tuning job, and reports its ID. It does not deploy the result or change the live runtime. Verify job status, inspect the trained model, compare the tuned model to the same untuned baseline on a held-out evaluation set, and only then make a separately reviewed deployment decision. Never train on unlicensed video, private user content without authorization, or draft assistant responses.

## Evaluation and rollout

`creative_eval.jsonl` contains behavioral checks, not training targets. Add owner-reviewed cases and keep holdout prompts/answers separate. Record provider, model/deployment, prompt revision, date, raw output, and each criterion's observed pass/fail. The API includes checks in its response but cannot independently verify that the model obeyed them.

For every release, run `npm test`, `npm run prepare:sft`, Prettier, and the HTML validator. Never claim fine-tuning until Azure confirms a completed job; never claim a response passed unless the output was actually reviewed against the checks.
