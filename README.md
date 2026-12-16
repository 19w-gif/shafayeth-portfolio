# Md Shafayeth Ullah — Personal Portfolio

![Md Shafayeth Ullah Portfolio Preview](assets/og-image.jpg)

Interactive, zero-build static portfolio built for **Md Shafayeth Ullah (Shafayeth Fahim)** — final-year BBA Finance undergraduate at Chittagong Independent University (CIU), former Certified Hult Prize Campus Director (2025–26), and digital builder.

**Live site:** [shafayeth-portfolio.vercel.app](https://shafayeth-portfolio.vercel.app)

## Features

- **Editorial dual themes:** Dark **Obsidian** and light **Stone** palettes with persisted theme preference, `prefers-color-scheme` detection, and WCAG AA contrast across every surface (including dark door cavities and the foil card).
- **Accessible interactions:** Keyboard-operable 3D skill doors, focus-trapped dossier drawer and printable CV modal, separated tilt/flip 3D credential card, progressive scroll reveals, `prefers-reduced-motion` support, and opt-in UI sound effects.
- **Direct inquiry builder:** Three-step inquiry wizard generating Gmail compose and `mailto:` drafts without a backend, plus honest async clipboard copy feedback.
- **Performance & security:** Zero build step, optimized WebP/JPEG imagery, downloadable single-page PDF resume, social preview metadata (`og:image`, Twitter card, canonical, JSON-LD, `robots.txt`, `sitemap.xml`), and strict CSP/security headers via `vercel.json`.
- **Creator project case study:** A polished Climb The Division feature with an optimized 9:16 cover, a reliable primary Drive watch link, a clearly qualified Facebook alternative, and production specs for the 106 CF Adriano edit.
- **Creative-agent runtime & training:** An authenticated, text-only [Azure OpenAI serverless endpoint](api/creative-agent.mjs) assembles the repo's task-specific instructions and checks before inference. An explicit, review-gated Azure fine-tuning CLI is available after owner-approved examples exist. GitHub Models has been retired; GitHub remains the code host, while Azure AI Foundry is the documented migration path. Runtime and fine-tuning are disabled until credentials, deployment, and approved data are configured. See [setup and safety details](training/README.md).

## Featured Creator Project

### Climb The Division — Adriano, Episode 03

A 9:16 match-highlight edit built around the **106 CF** in-game card. The final cut runs 23.5 seconds at 1080×1920/30 fps, with seven match moments, a clean goal frame, and transitions/sound effects shaped to the edit.

[![Watch Climb The Division — Adriano Episode 03](assets/projects/adriano-episode-03-preview.webp)](https://drive.google.com/file/d/1v6CWLOhUnNUZ10uVmv37HRZBnSxVqmT0/view?usp=drivesdk)

[Watch the edit on Drive ↗](https://drive.google.com/file/d/1v6CWLOhUnNUZ10uVmv37HRZBnSxVqmT0/view?usp=drivesdk) · [Facebook post (access may vary) ↗](https://www.facebook.com/share/v/1JqSGAk11N/)

## Project Structure

```text
.
├── index.html              # Semantic markup, metadata, JSON-LD, accessible dialogs
├── init.js                 # Pre-paint theme & gate state check (storage-safe)
├── data.js                 # Single source of truth for portfolio facts & copy
├── styles.css              # Design tokens, layout, responsive & print styles
├── app.js                  # Progressive interactivity (DOM-safe, no innerHTML)
├── robots.txt              # Crawler directive & sitemap pointer
├── sitemap.xml             # Canonical XML sitemap
├── assets/
│   ├── Md-Shafayeth-Ullah-CV.pdf  # Downloadable single-page ATS-friendly resume
│   ├── portrait.webp       # Optimized portrait (modern browsers)
│   ├── portrait.jpg        # Optimized JPEG fallback
│   ├── og-image.jpg        # 1200×630 Open Graph / Twitter preview card
│   ├── projects/            # Optimized Climb The Division case-study cover
│   ├── favicon.svg         # Vector monogram favicon
│   └── apple-touch-icon.png
├── AGENTS.md                 # Repository-level instructions for compatible coding agents
├── brand-kit/
│   └── CREATIVE_DIRECTION.md  # Supplied references, quality bar, and creative constraints
├── training/
│   ├── README.md              # Runtime setup, evaluation, and fine-tuning safeguards
│   ├── creative_eval.jsonl    # Scenarios with observable pass criteria
│   └── sft_drafts.jsonl       # Assistant-authored candidate pairs, pending owner review
├── api/
│   └── creative-agent.mjs     # Authenticated Vercel serverless inference endpoint
├── lib/
│   └── creative-prompt.mjs    # Shared context assembly and task-specific quality gates
├── scripts/
│   ├── build-creative-prompt.mjs # Local prompt handoff, no model call
│   ├── azure-finetune.mjs     # Explicit, review-gated Azure fine-tune submission
│   ├── check-links.mjs        # Zero-dependency external link checker
│   └── prepare-sft.mjs        # Validates and exports only approved training pairs
├── tests/
│   ├── portfolio.test.mjs     # Portfolio regression suite
│   └── creative-agent.test.mjs # Runtime security and provider-adapter tests
├── .github/workflows/ci.yml
├── vercel.json             # Clean URLs, security headers, asset caching
└── package.json
```

## Local Preview

Requires Python 3 (or any static HTTP server):

```bash
npm run serve
```

Then open `http://localhost:4173`.

## Editing Portfolio Content

1. Update the structured data in `data.js` (profile details, coursework, doors/dossiers, committee teams, community work, skills, timeline, and inquiry wizard options).
2. Mirror any static fallback changes in `index.html` (used before JavaScript runs and by crawlers).
3. Run `npm test` to confirm `data.js` and `index.html` stay in sync with no regressions.

## Tests & CI

Run the built-in test suite with Node.js 20+:

```bash
npm test
```

`tests/portfolio.test.mjs` verifies:

- No duplicate HTML files or inline base64 image payloads
- Zero inline executable JS, inline `style=` attributes, inline event handlers, or `innerHTML` sinks
- All local asset references exist and are non-empty
- HTML landmarks, unique IDs, internal anchors, ARIA references, button types, image dimensions/alt text, external link `rel` attributes, and SEO/OG metadata
- `init.js` resilience when `localStorage`/`sessionStorage` throw `SecurityError`
- Exact parity between `data.js` and `index.html` (including consistent copy and punctuation)
- WCAG AA (>= 4.5:1) contrast across both Obsidian and Stone themes
- `vercel.json` security and caching headers
- `robots.txt`, `sitemap.xml`, and downloadable `assets/Md-Shafayeth-Ullah-CV.pdf` integrity

GitHub Actions (`.github/workflows/ci.yml`) additionally runs Prettier formatting checks, `html-validate`, `npm run check:links`, and Playwright + `axe-core` browser smoke checks on pushes and pull requests to `main`.

## Deployment

- **Vercel:** Import the repository at [vercel.com/new](https://vercel.com/new) — static preset works out of the box with zero build step and applies `vercel.json` headers automatically.
- **GitHub Pages:** Enable **Settings → Pages → main / (root)**. `.nojekyll` is included for clean static serving.

## License

Source code is licensed under the [MIT License](LICENSE). Personal biography details, branding, and portrait photography in `assets/` remain copyright © 2026 Md Shafayeth Ullah and may not be reused to impersonate the author.
