import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const FILES = ['index.html', 'README.md', 'data.js'];

const SKIP_PATTERNS = [
  /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::|\/|$)/i,
  /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/?$/i,
  /^https:\/\/schema\.org\/?$/i,
  /^https:\/\/(?:www\.)?linkedin\.com\//i,
  // Facebook share URLs require session/browser redirects and commonly reject automated probes.
  /^https:\/\/(?:www\.)?facebook\.com\/share\/v\//i,
];

const urls = new Set();
for (const rel of FILES) {
  const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const [match] of text.matchAll(/https?:\/\/[^\s"'`)><]+/g)) {
    const cleaned = match.replace(/[.,;]+$/, '');
    if (SKIP_PATTERNS.some((re) => re.test(cleaned))) continue;
    urls.add(cleaned);
  }
}

let failed = false;
for (const url of Array.from(urls).sort()) {
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; shafayeth-portfolio-link-check/1.0)',
        Accept: 'text/html,text/css,image/*,*/*;q=0.8',
      },
    });
    const ok = (res.status >= 200 && res.status < 400) || res.status === 429 || res.status === 999;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${res.status} ${url}`);
    if (!ok) failed = true;
    await res.body?.cancel();
  } catch (err) {
    console.log(`FAIL ERR ${url} — ${err.message}`);
    failed = true;
  }
}

if (failed) process.exit(1);
