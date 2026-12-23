/* The automatic checks of Document 05, section 5.3. A release stops when any line is printed. Use: node tools/scan.mjs */
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, posix } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { assemble, HOME } from './assemble.mjs';
const require = createRequire(import.meta.url);

const TEXT = /\.(html|css|js|mjs|gs|json|md|yml|yaml|txt|svg)$|^\.git/;
const OURS = f => !f.startsWith('libs/') && f !== 'package-lock.json';

// ---- What must never be in the public repository
const SECRETS = [
  [/\bAKfycb[\w-]{20,}/, 'a Google script address outside config/', f => !f.startsWith('config/')],
  [/\b1[A-Za-z0-9_-]{32,43}\b/, 'a Drive or Sheet ID'],
  [/(drive|docs)\.google\.com\/[^'"\s]*\/[A-Za-z0-9_-]{25,}/, 'a Drive or Docs link'],
  [/\bAIza[\w-]{30,}|\bgh[pousr]_\w{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/, 'a key'],
  [/(pin|passcode|password|token|secret)["']?\s*[:=]\s*["'][^"'\s]{4,}["']/i, 'a PIN, password or key written in a file', f => !f.startsWith('tests/')],
  [/\b(?:pin|PIN)[^\n]{0,20}\b(?!123456\b|111111\b)\d{6}\b/, 'a PIN', f => !f.startsWith('tests/')]
];
const PERSONAL = [
  [/(?<![\w.#-])(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?![\w-])/, 'a mobile number'],
  [/(?<![\w.-])[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}(?![\w-])/, 'an Aadhaar number'],
  [/\b[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]\b/, 'a PAN'],
  [/\b[A-Z]{4}0[A-Z0-9]{6}\b/, 'an IFSC'],
  [/[\w.+-]+@(?!example\.com|anthropic\.com)[\w-]+\.(com|in|org|net)\b/, 'an e-mail address']
];
/* Invented values that the tests need to prove the checks. They belong to nobody. */
const INVENTED = ['2345 6789 0124', '234567890124', 'test0123456', 'TEST0123456', 'AAAPA1234A', '001234567890'];

export function scanText(file, text) {
  const found = [];
  text.split('\n').forEach((line, i) => {
    let l = line;
    INVENTED.forEach(v => { l = l.split(v).join(''); });
    for (const [re, what, only] of SECRETS.concat(PERSONAL)) if ((!only || only(file)) && re.test(l)) found.push(`${file}:${i + 1} looks like ${what}`);
  });
  return found;
}
/** A page may load a library, font or picture only from this site. */
export function outsideLinks(file, text) {
  const found = [];
  const add = u => { if (/^(https?:)?\/\//i.test(u)) found.push(`${file} loads ${u}`); };
  if (/\.html$/.test(file)) for (const m of text.matchAll(/<(?:script|link|img|iframe|source|video|audio)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)/gi)) add(m[1]);
  if (/\.(css|html|js)$/.test(file)) for (const m of text.matchAll(/url\(\s*["']?([^"')]+)|@import\s+["']([^"']+)|importScripts\(\s*["']([^"']+)|\.src\s*=\s*["']([^"']+)/gi)) add(m[1] || m[2] || m[3] || m[4]);
  return found;
}
/** Field names written in the pages and the gateway must be in the dictionary. */
export function unknownFields(file, text) {
  const D = require('../shared/dictionary.js'), found = [];
  for (const m of text.matchAll(/(?:records|R)\.(?:save|find)\('(\w+)',\s*'(\w+)'(?:,\s*\{([^{}]*)\})?/g)) {
    if (!D.TABLES[m[1]]) { found.push(`${file}: the table ${m[1]} is not in the dictionary`); continue; }
    const names = /^(create|update|cancel)$/.test(m[2]) ? [...(m[3] || '').matchAll(/(?:^|,)\s*(\w+)\s*:/g)].map(x => x[1]) : [m[2]];
    names.filter(n => !D.field(m[1], n)).forEach(n => found.push(`${file}: the field ${m[1]}.${n} is not in the dictionary`));
  }
  return found;
}
/** Every file that a stored page asks for must be stored too. */
export function missingOffline(files, read) {
  const found = [];
  for (const f of files.filter(x => /\.(html|css|json)$/.test(x))) {
    const text = read(f), base = posix.dirname(f);
    const refs = /\.html$/.test(f) ? [...text.matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"'#?]+)/gi)] : /\.css$/.test(f) ? [...text.matchAll(/url\(\s*["']?([^"')]+)/g)] : [...text.matchAll(/"src":\s*"([^"]+)"/g)];
    refs.map(m => m[1]).filter(u => !/^(data|blob|https?):/.test(u)).forEach(u => { const p = posix.normalize(posix.join(base, u)); if (!files.includes(p)) found.push(`${f} needs ${p}, which is not stored for offline use`); });
  }
  for (const f of files.filter(x => x.endsWith('.js') && OURS(x))) for (const m of read(f).matchAll(/["'](?:\.\/)?((?:libs|icons|fonts|shared)\/[\w./-]+\.\w+)["']/g)) if (!files.includes(m[1])) found.push(`${f} needs ${m[1]}, which is not stored for offline use`);
  return found;
}

export function runAll() {
  const list = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: HOME, encoding: 'utf8' }).split('\n').filter(f => f && existsSync(join(HOME, f)));
  const read = f => readFileSync(join(HOME, f), 'utf8');
  const found = [];
  for (const f of list.filter(x => TEXT.test(x))) {
    if (OURS(f)) found.push(...scanText(f, read(f)), ...unknownFields(f, read(f)));
    if (!f.startsWith('tests/') && !f.startsWith('tools/')) found.push(...outsideLinks(f, read(f)));
  }
  list.filter(f => /\.(docx|xlsx|pdf|csv|zip)$/i.test(f) && !f.startsWith('help/')).forEach(f => found.push(`${f} must stay in the private project folder`));
  const out = mkdtempSync(join(tmpdir(), 'balsons-'));
  try {
    for (const env of ['TEST', 'LIVE']) { const r = assemble(env, out); found.push(...missingOffline(r.files, f => readFileSync(join(out, f), 'utf8'))); }
  } finally { rmSync(out, { recursive: true, force: true }); }
  return found;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = runAll();
  found.forEach(x => console.log('STOP  ' + x));
  console.log(found.length ? `${found.length} problem(s). This version cannot be published.` : 'No secret, personal data, outside link, unknown field or missing offline file was found.');
  process.exit(found.length ? 1 : 0);
}
