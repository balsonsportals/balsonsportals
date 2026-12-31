/* The card that opens after the QR code of a tool was scanned: the public page, the server behind it, the labels, and the Scan window of each portal. Every item is invented. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';
import * as W from './browser.mjs';

const require = createRequire(import.meta.url), K = require('../shared/toolcard.js'), QR = require('../shared/qr.js');
let site, browser;
before(async () => { site = await W.serve(); browser = await W.startBrowser(); });
after(async () => { await browser.close(); site.server.close(); site.server.closeAllConnections(); });
const day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10), PHONE = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true };
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAMCAIAAADUCbv3AAAAE0lEQVR4nGOIqliABzGMSlNfGgDrV61xr7tkGwAAAABJRU5ErkJggg==';
const save = (g, table, data, operation = 'create', recordId) => { const r = g.as('store', 'save', { entries: [{ code: code(), table, operation, data, recordId, base: recordId ? g.table(table).find(t => t.recordId === recordId).version : undefined, reason: 'Test reason', at: new Date().toISOString() }] }).results[0]; assert.equal(r.state, 'saved', r.error); return r; };
const row = (g, id) => g.table('Tools').filter(t => t.itemId === id).at(-1);
/** The check code, worked out here once more on its own. */
const check = t => Array.from(createHash('sha256').update('tool|' + t.recordId).digest().subarray(0, 8), b => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[b % 32]).join('');
const link = t => 'tool.html?t=' + t.itemId + '.' + check(t);
function shelf() {
  const g = readyGoogle(), tool = (name, more) => save(g, 'Tools', { category: 'Lifting & Rigging Equipment', name, uom: 'EA', qty: 4, bin: 'SECRET-BIN', unitPrice: 4321, notes: 'Asked for by SECRET SUPPLIER', ...more });
  tool('Test shackle', { itemId: 'LR-901', spec: '8.5 t, bow type [ACTION: ask the maker]', certRequired: true, certNo: 'TPI-55', agency: 'Sample Test House', certDueDate: day(200) });
  tool('Test chain block', { itemId: 'LR-902', certRequired: true, certNo: 'TPI-56', certDueDate: day(-1) }); tool('Test sling', { itemId: 'LR-903', certRequired: true, certDueDate: day(10) }); tool('Test hook', { itemId: 'LR-904', certRequired: true });
  tool('Test spanner', { itemId: 'HF-901', category: 'Hardware & Fasteners' }); tool('Test old jack', { itemId: 'HF-902', category: 'Hardware & Fasteners' }); save(g, 'Tools', {}, 'cancel', row(g, 'HF-902').recordId); tool('Test resting jack', { itemId: 'HF-903', category: 'Hardware & Fasteners', status: 'Not in use' });
  return g;
}
async function see(g, address, device = PHONE) { const d = await W.device(browser, g, site.base + address, device), p = await d.page(); await p.waitForFunction(() => document.querySelector('.tc-photo, .tc-act button') || /not a tool code|not known/.test(document.querySelector('main').innerText)); return { d, p, text: await p.innerText('main'), end: async () => { assert.deepEqual(d.errors, []); assert.deepEqual(d.outside, []); await d.ctx.close(); } }; }

describe('Tool card', { concurrency: 4 }, () => {
test('the server gives only what stands on the tool, and only with the check code of the label', () => {
  const g = shelf(), t = row(g, 'LR-901'), ask = (id, c, more) => g.post({ action: 'toolCard', id, check: c, ...more }), r = ask('LR-901', check(t));
  assert.deepEqual(r.tool, { itemId: 'LR-901', name: 'Test shackle', category: 'Lifting & Rigging Equipment', spec: '8.5 t, bow type', status: 'Active', cert: 'valid', certNo: 'TPI-55', agency: 'Sample Test House', certDueDate: day(200) }); assert.equal(r.photo, false);
  assert.doesNotMatch(JSON.stringify(r), /SECRET|4321|qty|bin|notes|recordId/);
  for (const [id, c] of [['LR-901', 'AAAAAAAA'], ['LR-901', ''], ['LR-902', check(t)], ['LR-999', check(t)], ['=1', check(t)]]) { const x = ask(id, c); assert.equal(x.found, false); assert.equal(x.tool, undefined); }
  assert.equal(ask('LR-902', check(row(g, 'LR-902'))).tool.cert, 'expired'); assert.equal(ask('HF-902', check(row(g, 'HF-902'))).tool.status, 'Cancelled');
});
test('the public page shows the state of the certificate, plain to see, on a small phone', async () => {
  const g = shelf(), want = { 'LR-901': ['ok', /Certificate valid[^]*Valid until[^]*LR-901[^]*Test shackle[^]*8\.5 t, bow type[^]*TPI-55[^]*Sample Test House/], 'LR-902': ['no', /DO NOT USE\. Certificate expired[^]*इस्तेमाल न करें[^]*Expired on/], 'LR-903': ['warn', /Certificate ends soon/], 'LR-904': ['warn', /Certificate date not known[^]*Not entered/], 'HF-901': ['info', /No test certificate needed/], 'HF-902': ['no', /Not in the BALSONS list any more/], 'HF-903': ['no', /Out of use at the moment/] };
  for (const [id, [kind, re]] of Object.entries(want)) {
    const a = await see(g, link(row(g, id))); assert.match(a.text, re, id); assert.doesNotMatch(a.text, /SECRET|4,?321|undefined|NaN|ACTION/); assert.equal(await a.p.locator('.tc-' + kind).count(), 1, id); assert.match(a.text, /No picture yet/); assert.match(a.text, /return it to the Store/);
    assert.ok(await a.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.match(await a.p.getAttribute('.tc-act a', 'href'), new RegExp('^store\\.html#item:' + id + '$')); await a.end();
  }
});
test('a wrong code, a foreign code and a phone without internet get a clear answer', async () => {
  const g = shelf(); let a = await see(g, 'tool.html?t=LR-901.AAAAAAAA'); assert.match(a.text, /This tool is not known/); assert.doesNotMatch(a.text, /shackle/); await a.end(); a = await see(g, 'tool.html'); assert.match(a.text, /not a tool code/); await a.end();
  const d = await W.device(browser, g, site.base + link(row(g, 'LR-901')), PHONE); d.online = false; const p = await d.page(); await p.waitForSelector('.tc-act button'); assert.match(await p.innerText('main'), /No connection/); d.online = true; await p.click('.tc-act button'); await p.waitForSelector('.tc-photo'); assert.match(await p.innerText('main'), /Test shackle/); await d.ctx.close();
});
test('the photo of the store comes first, the typical picture says so and names its maker, and a name with tags stays text', async () => {
  const g = shelf(), mark = require('../store-photos.js').mark, give = d => d.ctx.route('**/photos/photos.js', r => r.fulfill({ contentType: 'text/javascript', body: 'self.BALSONS_PHOTOS = { kinds: { "bench-vice": ["Bench vice","Sample Maker","CC BY 4.0","https://commons.wikimedia.org/wiki/File:X.jpg"] }, items: { "' + mark('Test spanner') + '": "bench-vice" } };' }));
  let d = await W.device(browser, g, site.base + link(row(g, 'HF-901')), PHONE); await give(d); let p = await d.page(); await p.waitForSelector('.tc-photo img'); assert.match(await p.innerText('main'), /Typical picture[^]*Bench vice[^]*Sample Maker, CC BY 4\.0/); assert.match(await p.getAttribute('.tc-photo img', 'src'), /bench-vice\.webp/); await d.ctx.close();
  const up = g.as('store', 'upload', { code: code(), department: 'store', folder: 'audits', category: 'Item photo', reference: 'HF-901', title: 'Photo', file: 'data:image/png;base64,' + PIXEL }); assert.ok(up.ok, up.error);
  d = await W.device(browser, g, site.base + link(row(g, 'HF-901')), PHONE); await give(d); p = await d.page(); await p.waitForSelector('.tc-photo img[src^="data:image/png"]'); assert.doesNotMatch(await p.innerText('main'), /Typical picture/); assert.deepEqual(d.errors, []); await d.ctx.close();
  const bad = K.html({ itemId: 'HF-1', name: '<img src=x onerror=alert(1)>', status: 'Active', cert: 'none' }, {}); assert.doesNotMatch(bad, /<img src=x/);
});
test('the label holds the address of the card, a printed label can be read, and the portals still read old labels', async () => {
  assert.deepEqual([QR.read('https://example.com/test/tool.html?t=LR-901.ABCDEFGH')].map(c => [c.type, c.id]), [['tool', 'LR-901']]); assert.deepEqual([QR.read('BALSONS:T:HF-010').id, QR.read('STORE:HF-010').id, QR.read('HF-010').id], ['HF-010', 'HF-010', 'HF-010']); assert.equal(QR.read('https://example.com/other.html?t=LR-901.ABCDEFGH').type, '');
  const g = shelf(), d = await W.device(browser, g, site.base + 'store.html#item:LR-901'), p = await d.page(); await W.signIn(p, g, 'store'); await W.open(p); await W.settled(p); await p.click('#it-qr');
  await p.waitForFunction(() => { const f = document.querySelector('.bp-paper iframe'); return f && f.contentDocument.querySelector('.lab img'); });
  /* The label as a printer makes it, 18 mm at 300 dots for an inch, read back by the reader of the portal. Like a camera it gets more than one look. */
  const read = await p.evaluate(async () => { const i = document.querySelector('.bp-paper iframe').contentDocument.querySelector('.lab img'); await i.decode(); for (const n of [212, 230, 250]) { const c = document.createElement('canvas'); c.width = c.height = n + 48; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, n + 48, n + 48); x.drawImage(i, 24, 24, n, n); const t = await window.BALSONS.qr.fromImage(new File([await new Promise(ok => c.toBlob(ok))], 'l.png', { type: 'image/png' })); if (t) return t; } return ''; });
  assert.equal(read, site.base + link(row(g, 'LR-901'))); assert.deepEqual(d.errors, []); await d.ctx.close();
});
test('Scan in the portals shows the same card with what the seat may see, also without internet', async () => {
  const g = shelf(), on = async seat => { const d = await W.device(browser, g, site.base + ({ admin: 'index', store: 'store', gate: 'gate' })[seat] + '.html', PHONE), p = await d.page(); await W.signIn(p, g, seat); await W.open(p); await W.settled(p); return { d, p, scan: async t => { await p.evaluate(x => window.BALSONS.ui.scan(x), t); await p.waitForSelector('#q-out .tc'); return p.innerText('#q-out'); } }; };
  const s = await on('store'), t = await s.scan(site.base + link(row(g, 'LR-902'))); assert.match(t, /DO NOT USE[^]*Test chain block[^]*Only for signed-in staff[^]*4 EA in the store[^]*SECRET-BIN[^]*4,321\.00/); assert.ok(await s.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await s.p.click('#q-out [data-open]'); await s.p.waitForSelector('#v-item'); assert.deepEqual(s.d.errors, []); await s.d.ctx.close();
  const a = await on('admin'); assert.match(await a.scan('LR-901'), /Certificate valid[^]*Test shackle/); assert.deepEqual(a.d.errors, []); await a.d.ctx.close();
  const m = await on('gate'), x = await m.scan('LR-902'); assert.match(x, /Ask the Store about the certificate[^]*Test chain block/); assert.doesNotMatch(x, /No test certificate needed|Certificate valid|SECRET|4,321/); assert.deepEqual(m.d.errors, []); await m.d.ctx.close();
});
test('the card and its parts are stored for work without internet', () => { const src = readFileSync(site.dir + '/sw.js', 'utf8'); ['tool.html', 'tool.js', 'toolcard.css', 'shared/toolcard.js', 'photos/photos.js', 'store-photos.js'].forEach(f => assert.ok(src.includes('"' + f + '"'), f)); });
});
