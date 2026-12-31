/* Phase 8: the help in the portals, the offline manual, the PDFs and the quick-cards. */
import test, { after, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readyGoogle } from './google-emulator.mjs';
import * as W from './browser.mjs';
import { HOME } from '../tools/assemble.mjs';
import { CHAPTERS, HELP, MANUAL, chapters, manualHtml, pictures } from '../tools/manual/page.mjs';
import { CARDS } from '../tools/manual/cards.mjs';
import { BOOKS, sources } from '../tools/manual/books.mjs';
import { outsideLinks, scanText } from '../tools/scan.mjs';

const require = createRequire(import.meta.url), D = require('../shared/dictionary.js'), P = pictures(), SEATS = ['admin', 'hr', 'gate', 'store', 'purchase', 'expense'], PAGE = { admin: 'index.html', hr: 'hr.html', gate: 'gate.html', store: 'store.html', purchase: 'purchase.html', expense: 'expense.html' };
const HINDI = /[\u0900-\u097f]/, topics = CHAPTERS.flatMap(c => Object.entries(HELP[c].topics).map(([k, x]) => ({ c, k, x, name: c + ':' + k }))), help = f => join(HOME, 'help', f);

test('R-MN-02 every topic and every question is complete in English and Hindi, with the same steps', () => {
  for (const { x, name } of topics) { assert.equal(x.length, 4, name); assert.equal(x[1].length, x[3].length, name + ' has the same number of steps'); assert.ok(x[1].length >= 2, name); assert.ok(HINDI.test(x[2]) || /[A-Z]/.test(x[2]), name); assert.ok(HINDI.test(x[3].join(' ')), name); assert.ok(!HINDI.test(x[0] + x[1].join('')), name); }
  for (const c of CHAPTERS) for (const f of HELP[c].faq) { assert.equal(f.length, 5, f[0]); assert.ok(HINDI.test(f[2] + f[3]), f[0]); assert.ok(!HINDI.test(f[0] + f[1]), f[0]); assert.ok(HELP[c].groups[f[4]], f[0] + ' has a group'); }
});

test('R-MN-01 the help is the same version as the portals, and every button name in Hindi stands in English too', () => {
  // A name in capitals such as "Submit to Admin" must be written in both languages exactly as on the screen.
  const quoted = s => Array.from(s.matchAll(/"([A-Z][^"]+)"/g), m => m[1]).sort();
  for (const { x, name } of topics) assert.deepEqual(quoted(x[3].join(' ')), quoted(x[1].join(' ')), name);
});

test('R-MN-05 every topic has a sharp picture with numbered marks, and no picture is left over', async () => {
  const { SHOTS } = await import('../tools/manual/shots.mjs'), named = new Set();
  for (const { c, k, x, name } of topics) {
    const list = (P.files[c] || {})[k] || []; assert.ok(list.length, name + ' has a picture'); assert.equal(list.length, SHOTS[c][k].length, name + ' has all its pictures');
    for (const s of SHOTS[c][k]) for (const m of s.mark) assert.ok(m[0] >= 1 && m[0] <= x[1].length, `${name}: the number ${m[0]} is a step`);
    for (const p of list) { named.add(p.file); const b = readFileSync(help('pictures/' + p.file)); assert.equal(b.toString('latin1', 8, 12), 'WEBP', p.file); const w = b.toString('latin1', 12, 16) === 'VP8X' ? 1 + b.readUIntLE(24, 3) : b.readUInt16LE(26) & 0x3fff; assert.ok(Math.abs(w - 2 * p.w) <= 2, p.file + ' is taken at twice its size'); }
  }
  assert.deepEqual(readdirSync(help('pictures')).filter(f => !named.has(f)), []);
  const made = readFileSync(join(HOME, 'tools', 'manual', 'data.mjs'), 'utf8'); for (const m of made.matchAll(/\b(?:name|driver|contact): '([^']+)'/g)) assert.match(m[1], /Example|Sample|BALSONS|photo\.png/, 'an invented name: ' + m[1]);
});

test('no page, help text or manual speaks of how the portals are built: script, server, database, gateway or version numbers', () => {
  const pages = readdirSync(HOME).filter(f => /\.(js|html)$/.test(f)).concat(readdirSync(join(HOME, 'shared')).map(f => 'shared/' + f), ['page', 'words', 'cards'].map(f => 'tools/manual/' + f + '.mjs')).filter(f => !['shared/session.js', 'shared/dictionary.js', 'config.js', 'sw.js'].includes(f));
  const words = /\b(the|this|another) (google script|server|gateway|database)s?\b|\bevery database|older portal|setupFreshEnvironment|dictionary\.'|execution log|सर्वर|डेटाबेस|स्क्रिप्ट/i;
  for (const f of pages) readFileSync(join(HOME, f), 'utf8').replace(/\/\*[^]*?\*\/|<!--[^]*?-->/g, '').split('\n').map(l => l.replace(/(^|\s)\/\/ .*$/, '')).forEach((l, n) => { const hit = l.match(words); assert.ok(!hit, f + ' line ' + (n + 1) + ': ' + (hit && l.slice(Math.max(0, hit.index - 60), hit.index + 80))); });
});
test('R-MN-08 pictures, manual and PDFs describe the present version, and no PDF is older than its texts and pictures', () => {
  assert.equal(P.version, D.VERSION, 'run tools/manual/shots.mjs again'); assert.deepEqual(JSON.parse(readFileSync(join(HOME, 'tools', 'manual', 'made.json'), 'utf8')), sources(), 'run tools/manual/books.mjs again');
});

test('R-MN-04, R-MN-06 both PDFs and the quick-cards are A4 files with fonts inside, and the contents are links', () => {
  const pdf = f => readFileSync(help(f)).toString('latin1');
  for (const f of Object.values(BOOKS)) { const t = pdf(f); assert.match(t.slice(0, 8), /%PDF-1/); assert.ok((t.match(/\/Type \/Page\b/g) || []).length > 60, f); assert.ok((t.match(/\/Subtype \/Link/g) || []).length >= topics.length, f + ' has a link for each topic'); assert.match(t, /\/Outlines/); assert.ok(readFileSync(help(f)).length < 30e6, f); }
  for (const c of Object.values(CARDS)) { const t = pdf(c.file); assert.equal((t.match(/\/Type \/Page\b/g) || []).length, 2, c.file); assert.match(t, /\/MediaBox \[0 0 59[45]\.\d+ 84[12]/); }
  const en = chapters('en', () => ''), hi = chapters('hi', () => ''), ids = h => Array.from(h.body.matchAll(/ id="\w\w-([^"]+)"/g), m => m[1]); assert.deepEqual(ids(en), ids(hi), 'both languages have the same chapters in the same order');
});

test('R-MN-03 the manual is one file without a link to the outside and without a private figure', () => {
  const html = manualHtml(), text = html.replace(/data:[\w/+-]+;base64,[\w+/=]+/g, 'data:'); assert.deepEqual(outsideLinks('manual.html', text), []); assert.deepEqual(scanText('manual.html', text), []); assert.doesNotMatch(text, /https?:\/\//); assert.doesNotMatch(text, /undefined|NaN|\[object/); assert.ok(html.length < 25e6);
});

describe('Help on the pages', { concurrency: 2 }, () => {
  let site, browser;
  before(async () => { site = await W.serve(); browser = await W.startBrowser(); });
  after(async () => { await browser.close(); site.server.close(); });
  const on = async (g, seat, options) => { const d = await W.device(browser, g, site.base + PAGE[seat], options), p = await d.page(); p.setDefaultTimeout(8000); await W.signIn(p, g, seat === 'expense' ? 'admin' : seat); await W.open(p); await W.settled(p); return { d, p, go: async v => { await p.evaluate(x => { location.hash = x; }, v); await p.waitForSelector('#v-' + v.split(':')[0]); }, end: async () => { assert.deepEqual(d.errors, []); await d.ctx.close(); } }; };

  test('NEW-37, NEW-38, NEW-39 Admin has the help too: steps, 15 questions or more, search, Hindi, and question marks that open their topic', async () => {
    const a = await on(readyGoogle({ purchase: true }), 'admin'), { p } = a; await a.go('help'); assert.equal(await p.locator('#hp details[data-s=admin]').count(), Object.keys(HELP.admin.topics).length); assert.ok(HELP.admin.faq.length >= 15);
    let marks = 0; for (const v of Object.keys(HELP.admin.topics).filter(v => !['orders', 'findings', 'sheets', 'expense'].includes(v))) { // they have no screen of their own: orders and findings wait on the screen Approvals, expense is a page, sheets are in Google
      await a.go(v); for (const t of new Set(await p.$$eval('[data-go^="help:"]', x => x.map(e => e.dataset.go)))) { marks++; await a.go(t); assert.equal(await p.locator(`details[data-t="${t.slice(5)}"][open]`).count(), 1, v + ' opens ' + t); } }
    assert.ok(marks >= 15, marks + ' question marks'); await a.go('rates'); await p.click('#v-rates [data-go="help:rates"]'); await p.waitForSelector('details[data-t=rates][open] img'); await a.end();
  });

  test('NEW-40, R-MN-08 the help leads to the manual, both PDFs and the quick-card of the seat, all of them are published, and it shows no version number', async () => {
    for (const seat of SEATS) {
      const a = await on(readyGoogle({ purchase: true }), seat), { p } = a; await a.go('help'); const links = await p.$$eval('#hp-books a', x => x.map(e => e.getAttribute('href'))); assert.equal(links[0], `help/${MANUAL}#en-${seat}`); assert.ok(links.includes('help/' + BOOKS.en) && links.includes('help/' + BOOKS.hi)); assert.deepEqual(links.filter(l => /Card/.test(l)), (seat === 'admin' ? Object.values(CARDS) : [CARDS[seat]]).map(c => 'help/' + c.file));
      for (const l of links) assert.ok(existsSync(join(site.dir, l.split('#')[0])), l); assert.ok(!(await p.innerText('#hp-books')).includes(D.VERSION)); await p.click('[data-lang=hi]'); assert.match(await p.locator('#hp-books a').first().getAttribute('href'), /#hi-/); await a.end();
    }
  });

  test('R-MN-01, R-MN-02 help, pictures and the kept manual open without internet, on a phone too', async () => {
    const a = await on(readyGoogle(), 'gate', { viewport: { width: 360, height: 740 } }), { p, d } = a; await p.waitForFunction(() => navigator.serviceWorker.controller);
    await a.go('help'); await p.waitForFunction(() => /without internet/.test(document.querySelector('#hp-state').textContent), null, { timeout: 20000 });
    await p.click('#hp-keep'); await p.waitForFunction(() => /full manual is kept/.test(document.querySelector('#hp-state').textContent), null, { timeout: 20000 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await d.net(false); await a.go('home'); await a.go('help:challan'); await p.waitForFunction(() => { const i = document.querySelector('details[data-t=challan] img'); return i.complete && i.naturalWidth > 300; }); await p.click('[data-lang=hi]'); await p.fill('#hp-find', 'चालान'); assert.ok(await p.locator('#hp details').count() > 3);
    const q = await d.ctx.newPage(); await q.goto(site.base + 'help/' + MANUAL + '#hi-gate'); assert.equal(await q.evaluate(() => document.documentElement.lang), 'hi'); assert.ok(await q.locator('#hi-gate-challan img').first().evaluate(i => i.decode().then(() => i.naturalWidth > 300))); await q.close(); await a.end();
  });

  test('R-MN-03 the manual opens from a saved file with no connection, switches the language at the same place and can be searched', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'manual-')), MANUAL); writeFileSync(file, manualHtml()); const ctx = await browser.newContext({ offline: true, viewport: { width: 1200, height: 800 } }), p = await ctx.newPage(), errors = [], asked = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('request', r => { if (/^(https?|ftp):/.test(r.url())) asked.push(r.url()); });
    await p.goto('file://' + file); assert.ok(await p.isVisible('#en-common')); assert.ok(await p.isHidden('#hi')); await p.click('#en .contents a[href="#en-store-issue"]'); await p.click('[data-l=hi]'); assert.match(p.url(), /#hi-store-issue$/); await p.waitForFunction(() => { const r = document.getElementById('hi-store-issue').getBoundingClientRect(); return r.top >= 0 && r.top < 200; });
    assert.equal(await p.locator('#hi img').evaluateAll(l => l.filter(i => !i.src.startsWith('data:image/webp')).length), 0); assert.ok(await p.evaluate(() => document.fonts.load('16px "Noto Sans Devanagari"', 'क').then(f => f.length > 0)));
    await p.evaluate(() => { const f = document.getElementById('find'); document.querySelector('[data-l=en]').click(); f.value = 'certificate renew'; f.dispatchEvent(new Event('input')); }); await p.waitForTimeout(300); assert.equal(await p.inputValue('#find'), 'certificate renew', 'a search typed right after the change of language stays'); const n = await p.locator('#en .topic:visible').count(); assert.ok(n > 0 && n < 8, n + ' topics'); await p.fill('#find', 'zzzz'); assert.ok(await p.isVisible('#en .none')); await p.fill('#find', '');
    await p.setViewportSize({ width: 360, height: 740 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(errors, []); assert.deepEqual(asked, []); await ctx.close();
  });
});
