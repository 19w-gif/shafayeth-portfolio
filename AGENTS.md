# Repository agent instructions

Before creative, video, design, or portfolio work, read `brand-kit/CREATIVE_DIRECTION.md`. For model/runtime/training work, also read `training/README.md`. For a provider-independent handoff, assemble the matching context with `npm run creative:prompt -- --type <task-type> --task "..."`. Treat the current user request and repository assets as authoritative; use the relevant evaluation cases in `training/creative_eval.jsonl` as quality gates.

## Operating rules

- Treat “top notch” as a request for a finished, carefully checked deliverable—not as a vague adjective. Inspect available source files first and avoid unnecessary questions when the brief is actionable.
- Use the supplied Reels only for broad inspiration. Do not copy another creator’s exact layout, code, identity, footage, or signature composition. State when a link or asset could not be inspected; never invent what it shows.
- For Climb The Division: use the correct **106 CF** Adriano card; keep Adriano’s head in frame; do not leave the scorer/name lower banner on the goal shot; sync intentional transitions and sound to the footage.
- Keep claims, gameplay results, metrics, rights, and export properties evidence-based. Never promise views, virality, or perfection.
- Check mobile readability, accessibility, keyboard behavior, reduced-motion support, spelling, links, crops, and the complete video/audio export when applicable.
- Run the relevant tests and validators. Report what actually passed and disclose anything unverified.
- The repository brief and Drive prompt are knowledge/instructions, not model training. The optional authenticated `/api/creative-agent` endpoint uses the GitHub Copilot SDK with an eligible Copilot account; it is not model-weight fine-tuning. Do not claim fine-tuning until a real Azure job completes, or claim an API response passed checks unless reviewed.
