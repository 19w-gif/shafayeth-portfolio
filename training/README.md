# Creative agent knowledge and evaluation pack

## What this is

A versioned, retrievable instruction pack plus a small evaluation set for creative assistant/agent work. It makes the supplied preferences portable with the repository and gives a future runtime an explicit source to load. It is **not** model weights, a fine-tuning dataset, or proof that any external agent automatically reads these files. No model has been fine-tuned or benchmarked here.

## Runtime context to load

For a creative or video task, assemble context in this order:

1. `AGENTS.md` — repo-level operating rules.
2. `brand-kit/CREATIVE_DIRECTION.md` — references, quality bar, source-verification notes, and project constraints.
3. The current project brief and only the source assets relevant to that task.
4. The matching cases in `creative_eval.jsonl` as checks before delivery.

For an immediate provider-independent handoff, run `npm run creative:prompt -- --type video_edit --task "Describe the task here"`. Supported types: `video_edit`, `reference_review`, `website_design`, `agent_training`, and `general`. The command reads the relevant source files and quality gates, then prints a complete prompt bundle to standard output. Copy that bundle into the system/developer context of the model you choose. It makes no network calls, uses no API key, and does not generate the model's answer.

A future runtime with retrieval can index these small text files and retrieve by task type. Keep the files as the source of truth; do not bake inaccessible URLs or unverified interpretations into model memory. If the agent platform cannot load repo files, use the prompt builder or install these instructions in its approved knowledge store. Do not put secrets or personal identifiers in this pack.

## Evaluation set

`creative_eval.jsonl` contains scenarios and observable pass criteria. It is a **behavioral evaluation set**, not positive/negative examples for training. The current cases are only a smoke suite; add owner-reviewed holdout cases before treating scores as representative. An evaluator should record the prompt version, runtime/model, date, raw output, each criterion pass/fail, and any unresolved uncertainty. Do not self-report a score as independent validation.

## Fine-tuning draft workflow

`sft_drafts.jsonl` contains assistant-authored bootstrap pairs derived from the owner's explicit constraints. Every record is marked `review_status: "draft"`; these targets are not owner-approved and must not be used for training until the owner reviews them. The pack intentionally does not silently turn draft advice into model training data.

- Validate and count: `npm run prepare:sft`
- After owner review, change only approved records to `review_status: "approved"`.
- Export the approved messages: `npm run prepare:sft -- --export training/out.jsonl`
- The exporter strips internal IDs and notes, refuses an empty approved set, and never overwrites an existing file. Validate the resulting JSONL with the selected provider before training.

These are a small bootstrap set for a **text creative assistant**, not data to train a video-generation model. Keep evaluation/holdout prompts separate from training examples.

## When actual fine-tuning may be worthwhile

Start with retrieval + instructions because the desired behavior is a changing creative brief and explicit constraints. Fine-tuning may be worth a pilot only if a named model/runtime exists and repeated evaluations show the instructions are insufficient. First curate a set of owner-authorized tasks paired with the owner's approved ideal responses; include varied website/video/copy tasks, edge cases, rejected outputs with reasons, and explicit permissions for every training asset. Keep a held-out set that is never used for training. Never use the supplied creators' videos as training media unless the user has rights/permission; use high-level written principles instead. Compare the tuned model against the same baseline and holdout set before deployment, and roll back if constraint-following, truthfulness, originality, or task performance regresses.

## Current blockers for a real training/deployment run

- No fine-tuning provider/model, deployed A2A runtime, or training endpoint has been identified in this repository or connected project inventory.
- The Facebook reference was inaccessible in review (HTTP 403); no visual conclusions may be drawn from it.
- The references do not constitute owner-approved prompt/ideal-answer training pairs. No weights or dataset were created from them.

To move from this pack to a real model run, identify the actual engine/provider and provide or select a set of user-owned, approved examples and a test/holdout set. Never paste API keys into chat or source control; configure them in the provider's secure settings.
