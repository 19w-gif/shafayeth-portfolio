import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const html = read('index.html');
const css = read('styles.css');
const appJs = read('app.js');
const dataJs = read('data.js');
const initJs = read('init.js');
const readme = read('README.md');
const vercel = JSON.parse(read('vercel.json'));

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function normalizeText(str) {
  return decodeEntities(str).replace(/\s+/g, ' ').trim();
}

function parseHex(hex) {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
}

function luminance(hex) {
  const [r, g, b] = parseHex(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const [l1, l2] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
}

function extractThemeVars(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`));
  assert.ok(match, `Missing CSS block for ${selector}`);
  const vars = {};
  for (const [, name, value] of match[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    vars[name] = value.trim();
  }
  return vars;
}

function loadPortfolioData() {
  const sandbox = { window: {}, globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(dataJs, sandbox, { filename: 'data.js' });
  return sandbox.window.PORTFOLIO_DATA;
}

test('no duplicate HTML files exist at repository root', () => {
  const rootFiles = fs.readdirSync(ROOT);
  const htmlFiles = rootFiles.filter((f) => f.toLowerCase().endsWith('.html'));
  assert.deepEqual(htmlFiles, ['index.html']);
});

test('index.html stays lightweight with no inline base64 images, JS, styles, or event handlers', () => {
  const bytes = Buffer.byteLength(html, 'utf8');
  assert.ok(bytes < 50_000, `Expected index.html < 50 KB, got ${bytes} bytes`);
  assert.doesNotMatch(html, /data:image\/(?:jpeg|png|webp);base64,/i);
  assert.doesNotMatch(html, /\sstyle="/i, 'Avoid inline style attributes for strict CSP');
  assert.doesNotMatch(html, /\son[a-z]+="/i, 'Avoid inline DOM event handlers');

  const scripts = Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi));
  for (const [, attrs, body] of scripts) {
    if (/type="application\/ld\+json"/i.test(attrs)) {
      assert.doesNotThrow(() => JSON.parse(body), 'JSON-LD block must be valid JSON');
    } else {
      assert.match(attrs, /\bsrc="[^"]+"/i, 'Executable scripts must be external files');
      assert.equal(body.trim(), '', 'External script tags must not contain inline code');
    }
  }
});

test('all referenced local assets and scripts exist and are non-empty', () => {
  const refs = new Set();
  for (const [, ref] of html.matchAll(/(?:src|href|srcset)="([^"]+)"/gi)) {
    if (/^(?:https?:|mailto:|tel:|#|data:)/i.test(ref)) continue;
    refs.add(ref.split('?')[0].split('#')[0]);
  }
  assert.ok(refs.size >= 8, `Expected local asset references, found ${refs.size}`);
  for (const rel of refs) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `Missing referenced asset: ${rel}`);
    assert.ok(fs.statSync(full).size > 0, `Empty asset file: ${rel}`);
  }
});

test('HTML landmarks, IDs, anchors, buttons, images, links, and ARIA references are valid', () => {
  const mains = html.match(/<main\b/gi) || [];
  assert.equal(mains.length, 1, 'Document must have exactly one <main> landmark');

  const ids = Array.from(html.matchAll(/\bid="([^"]+)"/g), (m) => m[1]);
  const seen = new Set();
  const duplicates = [];
  for (const id of ids) {
    if (seen.has(id)) duplicates.push(id);
    seen.add(id);
  }
  assert.deepEqual(duplicates, [], `Duplicate IDs found: ${duplicates.join(', ')}`);

  for (const [, target] of html.matchAll(/\bhref="#([^"]+)"/g)) {
    assert.ok(seen.has(target), `Broken internal anchor #${target}`);
  }

  for (const attr of ['aria-controls', 'aria-labelledby', 'for']) {
    for (const [, val] of html.matchAll(new RegExp(`\\b${attr}="([^"]+)"`, 'g'))) {
      for (const refId of val.split(/\s+/)) {
        assert.ok(seen.has(refId), `${attr} references missing ID "${refId}"`);
      }
    }
  }

  for (const [tag] of html.matchAll(/<button\b[^>]*>/gi)) {
    assert.match(tag, /\btype="(?:button|submit|reset)"/, `Button missing explicit type: ${tag}`);
  }

  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    assert.match(tag, /\balt="[^"]*"/, `Image missing alt attribute: ${tag}`);
    assert.match(tag, /\bwidth="\d+"/, `Image missing width attribute: ${tag}`);
    assert.match(tag, /\bheight="\d+"/, `Image missing height attribute: ${tag}`);
  }

  for (const [tag] of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/gi)) {
    assert.match(tag, /\brel="[^"]*noopener[^"]*"/, `External link missing noopener: ${tag}`);
    assert.match(tag, /\brel="[^"]*noreferrer[^"]*"/, `External link missing noreferrer: ${tag}`);
  }

  for (const meta of [
    'og:title',
    'og:description',
    'og:type',
    'og:url',
    'og:image',
    'twitter:card',
    'twitter:image',
  ]) {
    assert.ok(html.includes(meta), `Missing metadata tag: ${meta}`);
  }
  assert.match(html, /<link rel="canonical" href="https:\/\//);
  assert.match(html, /<link rel="apple-touch-icon"[^>]+href="assets\/apple-touch-icon\.png"/);
});

test('JavaScript files parse cleanly and avoid unsafe HTML injection sinks', () => {
  for (const [name, code] of [
    ['init.js', initJs],
    ['data.js', dataJs],
    ['app.js', appJs],
  ]) {
    assert.doesNotThrow(() => new vm.Script(code, { filename: name }), `${name} syntax error`);
  }
  assert.doesNotMatch(appJs, /\binnerHTML\b|\bouterHTML\b|\bdocument\.write\b/);
  assert.doesNotMatch(appJs, /\beval\s*\(|\bnew Function\b/);
});

test('init.js degrades gracefully when sessionStorage and localStorage throw SecurityError', () => {
  const attrs = new Map();
  const classes = new Set();
  const sandbox = {
    document: {
      documentElement: {
        classList: { add: (c) => classes.add(c) },
        setAttribute: (k, v) => attrs.set(k, v),
      },
    },
    window: {
      matchMedia: () => ({ matches: true }),
      get localStorage() {
        throw new Error('SecurityError: blocked');
      },
      get sessionStorage() {
        throw new Error('SecurityError: blocked');
      },
    },
  };
  assert.doesNotThrow(() => vm.runInNewContext(initJs, sandbox, { filename: 'init.js' }));
  assert.ok(classes.has('js'), 'Expected root .js class to still be set');
  assert.equal(attrs.get('data-gate-entered'), undefined);
});

test('PORTFOLIO_DATA stays in sync with static HTML and avoids known copy drift', () => {
  const data = loadPortfolioData();
  const normHtml = normalizeText(html);

  assert.ok(normHtml.includes(data.profile.fullName));
  assert.ok(normHtml.includes(data.profile.email));
  assert.ok(normHtml.includes(data.profile.cgpa));
  assert.ok(normHtml.includes(data.profile.committeeSize));
  assert.ok(normHtml.includes(data.profile.creditsEarned));
  assert.ok(normHtml.includes(data.profile.outreachCount));

  for (const door of data.doors) {
    assert.ok(normHtml.includes(door.num), `Missing door number: ${door.num}`);
    assert.ok(normHtml.includes(door.title), `Missing door title: ${door.title}`);
    assert.ok(normHtml.includes(door.stat), `Missing door stat: ${door.stat}`);
  }
  for (const team of data.committeeTeams) {
    assert.ok(normHtml.includes(team.name), `Missing committee team: ${team.name}`);
  }
  for (const item of data.communityItems) {
    assert.ok(normHtml.includes(item), `Missing community item: ${item}`);
  }
  for (const skill of data.skills) {
    assert.ok(normHtml.includes(skill), `Missing skill chip: ${skill}`);
  }
  for (const chapter of data.timeline) {
    assert.ok(normHtml.includes(chapter.title), `Missing timeline chapter: ${chapter.title}`);
  }

  for (const [name, content] of [
    ['index.html', html],
    ['data.js', dataJs],
    ['README.md', readme],
  ]) {
    assert.doesNotMatch(content, /32\s*\+/, `${name} has inconsistent "32+" committee count`);
    assert.doesNotMatch(
      content,
      /Youth's Voice/,
      `${name} should use curly apostrophe in Youth’s Voice`
    );
    assert.doesNotMatch(content, /MENTORS'/, `${name} should use curly apostrophe in MENTORS’`);
  }
  assert.match(html, /former/i, 'index.html should note former Campus Director status');
  assert.match(readme, /former/i, 'README.md should note former Campus Director status');
});

test('featured Climb The Division case study links to the supplied source and ships an optimized cover', () => {
  const { featuredBuild } = loadPortfolioData();
  assert.equal(featuredBuild.brand, 'Climb The Division');
  assert.equal(featuredBuild.rating, '106 CF');
  assert.equal(featuredBuild.format, '1080×1920 · 30 fps');
  assert.equal(featuredBuild.runtime, '23.5 seconds');
  assert.equal(featuredBuild.moments, '7 match moments');
  assert.match(featuredBuild.videoUrl, /^https:\/\/drive\.google\.com\/file\/d\//);
  assert.match(featuredBuild.facebookUrl, /^https:\/\/www\.facebook\.com\/share\/v\//);
  assert.ok(fs.existsSync(path.join(ROOT, featuredBuild.image)));
  assert.match(html, /Watch the edit/);
  assert.match(html, /Facebook post \(access may vary\)/);
  assert.match(readme, /Watch the edit on Drive/);
  assert.match(readme, /Facebook post \(access may vary\)/);
  assert.match(html, /Climb The Division/);
  assert.match(html, /name-free goal frame/);
});

test('both obsidian and stone themes satisfy WCAG AA (>= 4.5:1) contrast requirements', () => {
  const obsidian = extractThemeVars("[data-theme='obsidian']");
  const stone = extractThemeVars("[data-theme='stone']");

  for (const [themeName, vars] of [
    ['obsidian', obsidian],
    ['stone', stone],
  ]) {
    const checks = [
      ['ink on bg', vars['--ink'], vars['--bg']],
      ['ink on surface', vars['--ink'], vars['--surface']],
      ['muted on bg', vars['--muted'], vars['--bg']],
      ['muted on bg-2', vars['--muted'], vars['--bg-2']],
      ['muted on surface', vars['--muted'], vars['--surface']],
      ['accent on bg', vars['--accent'], vars['--bg']],
      ['accent on bg-2', vars['--accent'], vars['--bg-2']],
      ['accent on surface', vars['--accent'], vars['--surface']],
      ['accent-ink on accent-fill', vars['--accent-ink'], vars['--accent-fill']],
      ['accent-on-dark on door-cavity', vars['--accent-on-dark'], vars['--door-cavity']],
      ['accent-on-dark on foil-front #121216', vars['--accent-on-dark'], '#121216'],
      ['accent-on-dark on foil-front #4d2c1d', vars['--accent-on-dark'], '#4d2c1d'],
    ];

    for (const [label, fg, bg] of checks) {
      const r = contrastRatio(fg, bg);
      assert.ok(r >= 4.5, `${themeName} ${label} contrast ${r.toFixed(2)}:1 is below 4.5:1`);
    }
  }
});

test('styles.css includes reduced-motion, print cleanup, desktop mob-nav guard, and clip overflow', () => {
  assert.match(css, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
  assert.match(css, /\.col-12\s*\{\s*grid-column:\s*span 12;/);
  assert.match(css, /body::before\s*\{\s*display:\s*none\s*!important;/);
  assert.match(css, /@media\s*\(\s*min-width:\s*821px\s*\)/);
  assert.match(css, /overflow-x:\s*clip;/);
});

test('vercel.json configures clean URLs, security headers, and asset caching', () => {
  assert.equal(vercel.cleanUrls, true);
  assert.equal(vercel.trailingSlash, false);
  assert.ok(Array.isArray(vercel.headers) && vercel.headers.length >= 2);

  const rootHeaders = vercel.headers.find((h) => h.source === '/(.*)');
  assert.ok(rootHeaders, 'Missing global header block');
  const keys = new Set(rootHeaders.headers.map((h) => h.key));
  for (const required of [
    'Content-Security-Policy',
    'X-Content-Type-Options',
    'Referrer-Policy',
    'Permissions-Policy',
  ]) {
    assert.ok(keys.has(required), `Missing security header: ${required}`);
  }

  const assetHeaders = vercel.headers.find((h) => h.source === '/assets/(.*)');
  assert.ok(assetHeaders, 'Missing /assets/* cache header block');
  assert.ok(
    assetHeaders.headers.some((h) => h.key === 'Cache-Control'),
    'Missing Cache-Control header for /assets/*'
  );
});

test('creative direction preserves supplied references and quality constraints', () => {
  const brief = read('brand-kit/CREATIVE_DIRECTION.md');
  for (const reelId of [
    'DfSNfcsIAlG',
    'DfOlH9biEBI',
    'DgnDmHxTlG_',
    'Dg77gY3vbgY',
    'Dc3jgy8Olgz',
    'Dew7qV-M5lN',
    'DewmsCTtljp',
    'Dfh6DZ3xe5Z',
    '1EGcgd5Sdn',
  ]) {
    assert.ok(brief.includes(reelId), `Missing supplied reference ${reelId}`);
  }
  assert.match(brief, /When the user says “top notch”/);
  assert.match(brief, /106 CF/);
  assert.match(brief, /do \*\*not\*\* automatically configure or synchronize/);
});

test('agent retrieval pack and creative evaluation cases are complete', () => {
  const instructions = read('AGENTS.md');
  const trainingGuide = read('training/README.md');
  const cases = read('training/creative_eval.jsonl')
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
  const drafts = read('training/sft_drafts.jsonl')
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));

  assert.match(instructions, /brand-kit\/CREATIVE_DIRECTION\.md/);
  assert.match(instructions, /106 CF/);
  assert.match(trainingGuide, /model weights/);
  assert.match(trainingGuide, /held-out set/);
  assert.ok(cases.length >= 5, 'Keep a useful minimum smoke-evaluation set');
  assert.equal(
    new Set(cases.map((item) => item.id)).size,
    cases.length,
    'Evaluation case IDs must be unique'
  );
  for (const item of cases) {
    assert.ok(item.task_type && item.prompt && item.source_of_truth, `Incomplete case ${item.id}`);
    assert.ok(item.pass_criteria.length >= 3, `Too few evaluation criteria for ${item.id}`);
  }
  assert.ok(drafts.length >= 4, 'Keep a starter set of reviewed creative-response candidates');
  assert.equal(
    new Set(drafts.map((item) => item.id)).size,
    drafts.length,
    'Draft IDs must be unique'
  );
  for (const draft of drafts) {
    assert.equal(
      draft.review_status,
      'draft',
      'Never treat assistant-authored candidates as owner-approved'
    );
    assert.ok(draft.messages.some((message) => message.role === 'user'));
    assert.ok(draft.messages.some((message) => message.role === 'assistant'));
    assert.ok(draft.sources.length > 0, `Missing source for ${draft.id}`);
  }

  const exportAttempt = spawnSync(
    process.execPath,
    [
      path.join(ROOT, 'scripts/prepare-sft.mjs'),
      '--export',
      path.join(ROOT, 'training/unapproved-test-export.jsonl'),
    ],
    { encoding: 'utf8' }
  );
  assert.notEqual(exportAttempt.status, 0, 'Unapproved drafts must never export for training');
  assert.match(exportAttempt.stderr, /No approved examples/);
  assert.ok(!fs.existsSync(path.join(ROOT, 'training/unapproved-test-export.jsonl')));

  const promptBundle = spawnSync(
    process.execPath,
    [
      path.join(ROOT, 'scripts/build-creative-prompt.mjs'),
      '--type',
      'video_edit',
      '--task',
      'Prepare a new Climb The Division edit',
    ],
    { encoding: 'utf8' }
  );
  assert.equal(promptBundle.status, 0, promptBundle.stderr);
  assert.match(promptBundle.stdout, /Prepare a new Climb The Division edit/);
  assert.match(promptBundle.stdout, /106 CF/);
  assert.match(promptBundle.stdout, /goal frame has no scorer\/name lower banner/);
  assert.match(promptBundle.stdout, /QUALITY GATES/);
});

test('SEO files and downloadable PDF resume are present and valid', () => {
  const robots = read('robots.txt');
  const sitemap = read('sitemap.xml');
  assert.match(robots, /User-agent:\s*\*/);
  assert.match(robots, /Sitemap:\s*https:\/\/shafayeth-portfolio\.vercel\.app\/sitemap\.xml/);
  assert.match(sitemap, /<urlset\b/);
  assert.match(sitemap, /<loc>https:\/\/shafayeth-portfolio\.vercel\.app\/<\/loc>/);

  const pdfPath = path.join(ROOT, 'assets', 'Md-Shafayeth-Ullah-CV.pdf');
  assert.ok(fs.existsSync(pdfPath), 'Missing downloadable CV PDF');
  const pdfBuf = fs.readFileSync(pdfPath);
  assert.ok(pdfBuf.length > 1000, 'CV PDF looks unexpectedly small');
  assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-', 'Invalid PDF header');
  assert.match(
    html,
    /href="assets\/Md-Shafayeth-Ullah-CV\.pdf"\s+download="Md-Shafayeth-Ullah-CV\.pdf"/
  );
});
