/* The Store Portal in a real Chrome, with the Google stand-in behind it. Every item, person and vendor here is invented. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { readyGoogle, code } from './google-emulator.mjs';
import { HOME } from '../tools/assemble.mjs';
import { photoList } from '../tools/photos.mjs';
import * as W from './browser.mjs';

let site, browser;
before(async () => { site = await W.serve(); browser = await W.startBrowser(); });
after(async () => { await browser.close(); site.server.close(); site.server.closeAllConnections(); });
const day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10), FITTER = 'BHLS-OR-D-001', ENGINEER = 'BHLS-OR-M-001';
const PNG = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAMCAIAAADUCbv3AAAAE0lEQVR4nGOIqliABzGMSlNfGgDrV61xr7tkGwAAAABJRU5ErkJggg==', 'base64') };
const t = (id, cat, name, qty, more) => ({ id, cat, name, spec: 'Test specification', uom: 'EA', qty, specStatus: 'Complete', buyRent: 'Buy', certReq: false, ...more });
/** A small catalogue in the form of the older portal. HF-010 and HF-079 have no count, as in the real one. */
const FILE = () => ({ tools: [t('HF-001', 'Hardware & Fasteners', 'Test wrench', 10), t('HF-002', 'Hardware & Fasteners', 'Test torque key', 4, { spec: '[ACTION: add size]', specStatus: 'ACTION: Spec Needed' }), t('HF-010', 'Hardware & Fasteners', 'Test key long', null, { uom: 'SET' }), t('HF-079', 'Hardware & Fasteners', 'Test key nut', null, { uom: 'SET' }),
  t('LR-001', 'Lifting & Rigging Equipment', 'Test shackle', 8, { certReq: true, certNo: 'C-1', certDueDate: day(200) }), t('LR-002', 'Lifting & Rigging Equipment', 'Test sling', 5, { certReq: true, certNo: 'C-2', certDueDate: day(-2) }), t('LR-003', 'Lifting & Rigging Equipment', 'Test chain block', 2, { certReq: true, certDueDate: day(10) }),
  t('PT-001', 'Power Tools & Equipment', 'Test compressor', 1, { buyRent: 'Evaluate Rent' }), t('CH-001', 'Consumables & Chemicals', 'Test grease', 2.5, { uom: 'KG', minPar: 10 }), t('CC-001', 'Cables & Connectivity', 'Test cable', 0, { uom: 'MTR', minPar: 5 })],
hseGaps: [{ area: 'PPE', item: 'Test welding helmet', spec: 'EN 1', uom: 'EA', trigger: 'Welding', priority: 'High' }] });
const save = (g, seat, ...list) => { const r = g.as(seat, 'save', { entries: list.map(x => ({ code: code(), table: x[0], operation: x[2] ? 'update' : 'create', data: x[1], recordId: x[2], base: x[2] ? row(g, x[0], 'recordId', x[2]).version : undefined, at: new Date().toISOString() })) }); r.results.forEach(x => assert.equal(x.state, 'saved', x.error)); return r.results; };
const row = (g, table, key, value) => g.table(table).find(r => r[key] === value), qty = (g, id) => row(g, 'Tools', 'itemId', id).qty, last = (g, x) => g.table(x).at(-1);
const loan = (id, n = 1, more = {}) => ['Loans', { itemId: id, qty: n, empId: FITTER, site: 'Bay 1', due: day(7), ...more }];

async function store(o = {}) {
  const g = readyGoogle(), r = o.empty ? null : g.as('store', 'storeImport', { code: code(), pin: g.pins.store, confirm: 'IMPORT', file: FILE() }); if (r) assert.ok(r.ok, r.error); if (o.prepare) o.prepare(g);
  const d = await W.device(browser, g, site.base + 'store.html' + (o.at || ''), o.device); if (o.photos) await d.ctx.route('**/photos/photos.js', r => r.fulfill({ contentType: 'text/javascript', body: o.photos })); const p = await d.page(); p.setDefaultTimeout(8000);
  await W.signIn(p, g, o.seat || 'store'); await W.open(p); await W.settled(p);
  const a = { g, d, p,
    go: async v => { await p.evaluate(x => { location.hash = x; }, v); await p.waitForSelector('#v-' + v.split(':')[0]); await p.waitForTimeout(100); },
    says: async (press, re) => { await p.evaluate(() => { const x = document.querySelector('#bp-toast'); if (x) x.remove(); }); await press(); await p.waitForFunction(x => new RegExp(x).test((document.querySelector('#bp-toast') || {}).textContent), re.source); const x = await p.textContent('#bp-toast'); await p.waitForTimeout(130); return x; },
    save: re => a.says(() => p.click('.bp-win [type=submit]'), re), close: () => p.click('.bp-win header button'),
    refuses: async re => { await p.click('.bp-win [type=submit]'); await p.waitForFunction(x => new RegExp(x).test((document.querySelector('.bp-win .bp-msg') || {}).textContent), re.source); },
    paper: async () => { await p.waitForFunction(() => { const f = document.querySelector('.bp-paper iframe'); return f && f.style.width && f.contentDocument.body.textContent.length > 50; }); const x = await p.evaluate(() => { const b = document.querySelector('.bp-paper iframe').contentDocument; return { text: b.body.innerText, images: Array.from(b.images).filter(i => i.src.startsWith('data:')).length }; }); await a.close(); return x; },
    file: async press => { const [f] = await Promise.all([p.waitForEvent('download'), press()]); return { name: f.suggestedFilename(), text: readFileSync(await f.path(), 'utf8') }; },
    row: (list, text) => p.locator(`${list} tr[data-i]`, { hasText: text }).first(),
    cell: async (list, text, title, value, re = /saved/, pick) => { await a.row(list, text).locator(`[title="Change ${title}"]`).click(); const i = p.locator(list + ' .bp-editing').locator('input, select, textarea').first(); if (pick) await i.selectOption(value); else await i.fill(value); return a.says(async () => { if (await i.evaluate(e => e.tagName) === 'TEXTAREA') await i.blur(); else await i.press('Enter'); }, re); },
    issue: async (item, who, n = '1') => { await p.fill('#is-item', item); await p.fill('#is-qty', n); await p.fill('#is-emp', who); await p.fill('#is-site', 'Bay 9'); },
    sign: async () => { const b = await p.locator('#is-pad').boundingBox(); await p.mouse.move(b.x + 30, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 150, b.y + 90, { steps: 8 }); await p.mouse.move(b.x + 260, b.y + 40, { steps: 8 }); await p.mouse.up(); },
    end: async () => { assert.deepEqual(d.errors, []); assert.deepEqual(d.outside, []); await d.ctx.close(); } };
  return a;
}
const SCREENS = ['home', 'items', 'item:HF-010', 'item:LR-002', 'issue', 'kits', 'loans', 'passes', 'gate', 'certs', 'sites', 'count', 'safety', 'quotes', 'rfqs', 'rentals', 'reorder', 'log', 'data', 'help'];

describe('Store Portal', { concurrency: 4 }, () => {
test('ST-01, ST-02, ST-03, NEW-24 dashboard: figures, charts, the 2 TBD items apart, and the list of things to do', async () => {
  const a = await store({ prepare: g => { save(g, 'store', loan('HF-001', 2, { due: day(1) })); save(g, 'gate', ['Material_Inward', { date: day(0), party: 'Sample Vendor', itemCode: 'HF-001', description: 'Wrenches', qty: 3, unit: 'EA' }]); } }), { p } = a, tiles = await p.innerText('#h-tiles');
  assert.match(tiles, /Items\s+12\s/); assert.match(tiles, /Count not confirmed\s+3\s+Shown as TBD, never as 0/); assert.match(tiles, /3 TBD items are left out/); assert.match(tiles, /Units issued\s+2\s+at 1 site/); assert.match(tiles, /Specification needed\s+1\s/); assert.match(tiles, /Expired certificates\s+1\s/); assert.match(tiles, /At or below the reorder level\s+3\s/);
  const todo = await p.innerText('#h-do'); for (const x of [/1 Gate entry to accept/, /3 quantities to confirm/, /certificates? expired or due/, /1 to rent or buy/, /1 safety addition to decide/]) assert.match(todo, x);
  assert.match(await p.innerText('#h-cat'), /Hardware & Fasteners\s+4/); assert.match(await p.innerText('#h-spec'), /Specification needed\s+1/); assert.match(await p.innerText('#h-due'), /Test sling[^]*Expired/); assert.equal(await p.textContent('[data-badge=gate]'), '1');
  await p.click('#h-do >> text=quantities to confirm'); await p.waitForSelector('#v-items'); const list = await p.innerText('#i-list'); assert.match(list, /HF-010/); assert.match(list, /HF-079/); assert.doesNotMatch(list, /HF-001/); await a.end();
});

test('ST-05, ST-06 search, filters, saved filters, categories, cards and table', async () => {
  const a = await store({ at: '#items' }), { p } = a, n = () => p.locator('.st-card').count(); assert.equal(await n(), 12);
  await p.fill('#i-find', 'shackle c-1'); assert.equal(await n(), 1); await p.fill('#i-find', ''); await p.click('[data-cat="Lifting & Rigging Equipment"]'); assert.equal(await n(), 3); await p.selectOption('#i-flag', 'due'); assert.equal(await n(), 2);
  await p.click('#i-keep'); await p.fill('#sf-name', 'My rigging'); await a.save(/filter was saved/); await p.click('#i-clear'); assert.equal(await n(), 12); await p.selectOption('#i-saved', { label: 'My rigging' }); assert.equal(await n(), 2); await p.click('#i-clear');
  for (const [flag, want] of [['tbd', 3], ['low', 3], ['none', 1], ['rent', 1], ['cert', 4], ['spec', 1], ['out', 0]]) { await p.selectOption('#i-flag', flag); assert.equal(await n(), want, flag); }
  await p.selectOption('#i-flag', ''); await p.selectOption('#i-state', 'Complete'); assert.equal(await n(), 9); await p.click('#i-clear'); await p.click('[data-look=table]'); assert.equal(await p.locator('#i-list tr[data-i]').count(), 12); await p.reload(); await W.open(p); await p.waitForSelector('#i-list tr[data-i]'); await a.end();
});

test('every published picture of a tool is used, small, square, free to use and named with its maker', () => {
  const root = {}; new Function('self', readFileSync(join(HOME, 'photos/photos.js'), 'utf8'))(root); const { kinds, items } = root.BALSONS_PHOTOS, dir = readdirSync(join(HOME, 'photos')).filter(f => f !== 'photos.js').sort();
  assert.deepEqual(dir, Object.keys(kinds).map(k => k + '.webp').sort()); assert.deepEqual(Object.keys(kinds).filter(k => !Object.values(items).includes(k)), []); assert.deepEqual(Object.values(items).filter(k => !kinds[k]), []);
  for (const [k, x] of Object.entries(kinds)) { const b = readFileSync(join(HOME, 'photos', k + '.webp')); assert.ok(b.length < 40000, k + ' is small'); assert.equal(b.toString('latin1', 8, 15), 'WEBPVP8', k); assert.equal(x.length, 4); assert.ok(x.every(Boolean), k); assert.match(x[2], /^(CC0|CC BY(-SA)? \d\.\d( de)?|Public domain)$/); assert.match(x[3], /^https:\/\/commons\.wikimedia\.org\//); }
  for (const m of Object.keys(items)) assert.match(m, /^n[0-9a-z]{6,12}$/, 'only marks, no names');
  const { mark } = createRequire(import.meta.url)('../store-photos.js'); assert.equal(mark('  Test  WRENCH '), mark('test wrench')); assert.notEqual(mark('Test wrench'), mark('Test wrench 2'));
  const one = { title: 'Test', by: 'Nobody', licence: 'CC0', page: 'https://commons.wikimedia.org/wiki/File:Test.jpg' }, list = (x, more) => () => photoList({ kinds: { a: { ...one, ...x } }, items: { Test: 'a', ...more } }, k => k === 'a');
  assert.match(list({})(), /BALSONS_PHOTOS/); for (const bad of [list({ licence: 'CC BY-NC 4.0' }), list({ by: '' }), list({ page: 'https://example.com/' }), list({}, { Other: 'b' })]) assert.throws(bad);
});

test('ST-07 pictures: a typical one with its tag and source, the photo of the store before it, none for an unknown or renamed item, and all without internet', async () => {
  const link = { title: 'Bow shackle', by: 'A Maker', licence: 'CC BY 4.0', page: 'https://commons.wikimedia.org/wiki/File:Test.jpg' }, photos = photoList({ kinds: { shackle: link }, items: { 'Test shackle': 'shackle', 'Test wrench': 'shackle' } }, () => true);
  const a = await store({ at: '#items', photos }), { p } = a, face = id => p.locator('.st-card', { hasText: id }).locator('.st-face'), wide = l => l.locator('img').evaluate(async i => { await i.decode(); return i.naturalWidth; });
  assert.equal(await p.locator('.st-face img').count(), 2); assert.equal(await wide(face('LR-001')), 480); assert.match(await face('LR-001').innerText(), /Typical picture/); assert.equal(await face('LR-002').locator('img').count(), 0); assert.equal((await face('LR-002').textContent()).trim(), 'LR');
  await face('LR-001').click(); const win = await p.innerText('.bp-win'); for (const x of [/Typical picture: Bow shackle/, /read the plate or the tag/i, /A Maker, CC BY 4\.0/]) assert.match(win, x); assert.equal(await p.getAttribute('.bp-win a[target=_blank]', 'href'), link.page); await a.close();
  for (const [flag, n] of [['typical', 2], ['photo', 10]]) { await p.selectOption('#i-flag', flag); assert.equal(await p.locator('.st-card').count(), n, flag); } await p.click('#i-clear');
  await a.go('issue'); await p.fill('#is-item', 'LR-001'); await p.waitForSelector('#is-item-i .st-face img');
  await a.go('item:HF-001'); assert.match(await p.innerText('#it .st-face'), /Typical picture/); await p.click('#it-photo'); await p.setInputFiles('#a-file', PNG); await a.save(/picture was saved/i); await p.waitForSelector('#it .st-face img[src^="data:"]'); assert.doesNotMatch(await p.innerText('#it .st-face'), /Typical/);
  await p.click('#it .st-face'); assert.match(await p.innerText('.bp-win'), /taken by the store/); await a.close(); await a.go('items'); await p.selectOption('#i-flag', 'typical'); assert.equal(await p.locator('.st-card').count(), 1); await p.click('#i-clear');
  await a.go('item:LR-001'); await p.click('#it-edit'); await p.fill('#w-name', 'Test hook'); await a.save(/was saved/); await p.waitForFunction(() => /Test hook/.test(document.querySelector('#it').innerText)); assert.equal(await p.locator('#it .st-face img').count(), 0, 'a renamed item shows no picture');
  await a.end();
  const b = await store({ at: '#items' }), n = await b.p.evaluate(async () => { const r = await navigator.serviceWorker.ready, c = new MessageChannel(), f = self.BALSONS_TYPICAL.files(); return new Promise(ok => { c.port1.onmessage = e => ok([e.data, f.length]); r.active.postMessage({ keep: f }, [c.port2]); }); }); assert.ok(n[0] > 50); assert.equal(n[0], n[1]);
  await b.d.net(false); await b.p.reload(); assert.equal(await b.p.evaluate(async f => { const i = new Image(); i.src = f; await i.decode(); return i.naturalWidth; }, 'photos/shackle.webp'), 480); await b.d.ctx.close();
});

test('NEW-22, NEW-23, NEW-25, R-ST-02, R-ST-03 HF-010 is confirmed in the row and HF-079 in the window, and going back to TBD needs a reason', async () => {
  const a = await store({ at: '#items' }), { p, g } = a; await p.click('[data-look=table]'); assert.match(await a.row('#i-list', 'HF-010').innerText(), /TBD/); assert.doesNotMatch(await a.row('#i-list', 'HF-010').innerText(), /\b0 SET|Nothing in store|Reorder\b/);
  await a.cell('#i-list', 'HF-010', 'In store', '7'); let x = row(g, 'Tools', 'itemId', 'HF-010'); assert.equal(x.qty, 7); assert.equal(x.qtyConfirmedBy, 'Test store'); assert.ok(x.qtyConfirmedAt);
  await a.row('#i-list', 'HF-079').locator('text=Edit').click(); await p.fill('#w-qty', '9'); await a.save(/was saved/); assert.equal(qty(g, 'HF-079'), 9);
  await a.row('#i-list', 'HF-079').locator('[title="Change In store"]').click(); await p.fill('#c-qty', 'tbd'); await p.press('#c-qty', 'Enter'); await p.waitForSelector('#w-why'); await p.click('.bp-win [type=submit]'); assert.equal(qty(g, 'HF-079'), 9, 'not without a reason'); await p.fill('#w-why', 'The box was mixed up'); await a.save(/saved/); x = row(g, 'Tools', 'itemId', 'HF-079'); assert.equal(x.qty, 'TBD'); assert.equal(x.qtyConfirmedBy, '');
  const f = await a.file(() => p.click('#i-csv')); assert.match(f.text, /HF-079.*TBD/); assert.match(f.text, /Item ID.*Total Qty.*Issued.*Avail.*Landed INR/); await a.end();
});

test('ST-07, ST-08, R-ST-01 one item: edit every field, add with the next code, picture, certificate, history, change several, cancel', async () => {
  const a = await store({ at: '#items' }), { p, g } = a; await p.click('#i-add'); await p.selectOption('#w-category', 'Consumables & Chemicals'); await p.fill('#w-name', 'Test solvent'); await p.selectOption('#w-uom', 'LTR'); await p.fill('#w-qty', '12.5'); await a.save(/was saved/); assert.deepEqual([last(g, 'Tools').itemId, last(g, 'Tools').qty], ['CH-002', 12.5]);
  await p.click('#i-add'); await p.selectOption('#w-category', 'Safety & PPE'); assert.equal(await p.inputValue('#w-certRequired'), 'YES'); await p.fill('#w-name', 'Test goggles'); await a.save(/was saved/); assert.deepEqual([last(g, 'Tools').itemId, last(g, 'Tools').qty, last(g, 'Tools').certRequired], ['SP-001', 'TBD', true]);
  await a.go('item:HF-002'); await p.click('#it-edit'); await p.fill('#w-spec', '3/4 inch'); await p.fill('#w-bin', 'A-1'); await p.fill('#w-minPar', '4'); await p.fill('#w-hsn', '8204'); await p.fill('#w-unitPrice', '250.50'); await p.selectOption('#w-buyOrRent', 'Rent'); await p.fill('#w-certLink', 'http://bad'); await a.refuses(/./); await p.fill('#w-certLink', 'https://example.com/c.pdf'); await a.save(/was saved/);
  const x = row(g, 'Tools', 'itemId', 'HF-002'); assert.deepEqual([x.bin, x.minPar, x.hsn, x.unitPrice, x.buyOrRent, x.certLink], ['A-1', 4, '8204', 250.5, 'Rent', 'https://example.com/c.pdf']); const text = await p.innerText('#it'); assert.match(text, /Reorder/); assert.match(text, /A-1/); assert.match(await p.getAttribute('#it a[href*="google.com/search"]', 'href'), /Test%20torque%20key/);
  await p.click('#it-hist'); await p.waitForFunction(() => /Changed[^]*3\/4 inch/.test(document.querySelector('.bp-win').innerText)); await a.close();
  await p.click('#it-photo'); await p.setInputFiles('#a-file', PNG); await a.save(/picture was saved/i); assert.deepEqual([last(g, 'Vault_Documents').category, last(g, 'Vault_Documents').reference], ['Item photo', 'HF-002']); await p.waitForSelector('#it .st-face img[src^="data:"]');
  await p.click('#it-cert'); await p.setInputFiles('#a-file', PNG); await p.fill('#a-certNo', 'NEW-7'); await p.fill('#a-certDueDate', day(365)); await a.save(/certificate was saved/i); const y = row(g, 'Tools', 'itemId', 'HF-002'); assert.deepEqual([y.certNo, y.certDueDate, y.certRequired], ['NEW-7', day(365), true]); assert.match(await p.innerText('#it-files'), /TPI certificate NEW-7/);
  await a.go('items'); await p.click('[data-look=table]'); await a.cell('#i-list', 'HF-002', 'Specification', 'M20'); assert.equal(row(g, 'Tools', 'itemId', 'HF-002').specStatus, 'Complete', 'a typed specification counts as complete');
  for (const id of ['HF-001', 'HF-002']) await a.row('#i-list', id).locator('[type=checkbox]').check(); await p.click('#i-more'); await p.fill('#m-v', 'B-7'); assert.match(await p.innerText('#m-list'), /2 of 2 will change/); await a.save(/2 saved/); assert.equal(row(g, 'Tools', 'itemId', 'HF-001').bin, 'B-7');
  await a.go('item:CC-001'); await p.click('#it-stop'); await p.fill('#w-why', 'Bought twice'); await a.save(/cancellation/i); assert.equal(row(g, 'Tools', 'itemId', 'CC-001').status, 'Cancelled'); await a.end();
});

test('ST-09, ST-10 QR labels over all filtered items, and quick scan of an item and a worker card', async () => {
  const a = await store({ at: '#items' }), { p } = a; await p.click('[data-cat="Lifting & Rigging Equipment"]'); await p.click('#i-lab'); const x = await a.paper(); assert.match(x.text, /3 labels[^]*LR-001[^]*LR-003/); assert.equal(x.images, 3);
  await a.go('issue'); await p.fill('#qs-in', 'BALSONS:T:HF-001'); await p.press('#qs-in', 'Enter'); assert.equal(await p.inputValue('#is-item'), 'HF-001 Test wrench'); await p.fill('#qs-in', 'BALSONS:W:' + FITTER); await p.press('#qs-in', 'Enter'); assert.equal(await p.inputValue('#is-emp'), FITTER + ' Sample Fitter');
  await p.fill('#qs-in', 'HF-999'); await p.press('#qs-in', 'Enter'); assert.match(await p.textContent('#qs-msg'), /HF-999 is not in the list/); await p.click('#qs-cam'); await p.fill('#q-text', 'LR-001'); await p.click('.bp-win [type=submit]'); await p.click('.bp-win [data-open]'); assert.equal(await p.inputValue('#is-item'), 'LR-001 Test shackle'); await a.end();
});

test('NEW-30, ST-12, ST-15, R-ST-05 issue with a signature, the gate pass with its QR, and who cannot receive a tool', async () => {
  const a = await store({ at: '#issue:HF-001', prepare: g => save(g, 'hr', ['Employees', { status: 'Exited' }, row(g, 'Employees', 'empId', ENGINEER).recordId]) }), { p, g } = a;
  await a.issue('HF-001', ENGINEER); assert.match(await p.innerText('#is-lock'), /exited in the HR list/); assert.ok(await p.isDisabled('#is-go')); await p.fill('#is-emp', 'Somebody Unknown'); await p.click('#is-go'); await p.waitForFunction(() => /outside party gets a tool pass/.test(document.querySelector('#is-form .bp-msg').textContent));
  await p.fill('#is-emp', FITTER); await p.fill('#is-qty', '11'); assert.match(await p.innerText('#is-lock'), /Only 10 EA/); await p.fill('#is-qty', '3'); await p.fill('#is-zone', 'Bay C'); await a.sign(); await a.says(() => p.click('#is-go'), /issue was saved/); assert.equal(qty(g, 'HF-001'), 7);
  const l = last(g, 'Loans'); assert.deepEqual([l.qty, l.empId, l.site, l.zone, l.due], [3, FITTER, 'Bay 9', 'Bay C', day(7)]); await p.waitForFunction(() => !window.BALSONS.records.status().waiting); const s = last(g, 'Sign_Offs'); assert.equal(s.recordId, l.signature); assert.equal(s.reference, l.loanId);
  await p.click('#is-pass'); const x = await a.paper(); assert.match(x.text, /Tool issue gate pass[^]*Sample Fitter[^]*Bay 9[^]*Test wrench[^]*ISSUED/i); assert.equal(x.images, 2, 'the QR code and the signature'); assert.ok(x.text.includes(l.loanId)); await a.end();
});

test('ST-13, R-ST-06 the lock of an expired certificate on the issue, the pass and the kit, and the renewal that opens it', async () => {
  const a = await store({ at: '#issue:LR-002', prepare: g => { const k = row(g, 'Kits', 'name', 'Rigging Crew Kit'); assert.ok(k); save(g, 'store', ['Tools', { certDueDate: day(-1) }, row(g, 'Tools', 'itemId', 'LR-001').recordId]); } }), { p, g } = a; assert.match(await p.innerText('#is-lock'), /certificate of LR-002 has expired/); assert.ok(await p.isDisabled('#is-go'));
  await a.go('passes:LR-002'); await p.fill('#tp-to', 'Sample Works'); await p.click('#tp [type=submit]'); await p.waitForFunction(() => /has expired/.test(document.querySelector('#tp .bp-msg').textContent)); assert.equal(g.table('Tool_Passes').length, 0);
  await a.go('kits'); await p.click('#k-list >> text=Rigging Crew Kit'); assert.ok(await p.isDisabled('#k-rows [data-id="LR-001"]')); assert.match(await p.innerText('#k-rows'), /LR-001[^]*has expired/); await p.click('#k-edit'); await p.fill('#ke-item', 'LR-002'); await p.click('#ke-put'); assert.match(await p.innerText('.bp-win .bp-msg'), /cannot be put into a kit/); await p.evaluate(() => window.BALSONS.ui.closeWindow(true));
  await a.go('certs:expired'); assert.equal(await p.locator('#c-list tr[data-i]').count(), 2); await a.cell('#c-list', 'LR-002', 'Certificate Due', day(100)); assert.equal(row(g, 'Tools', 'itemId', 'LR-002').certDueDate, day(100)); await a.go('issue:LR-002'); assert.equal(await p.innerText('#is-lock'), ''); assert.ok(!await p.isDisabled('#is-go')); await a.end();
});

test('R-ST-10, ST-11, NEW-31 a crew kit is issued in one step, and Store edits what belongs to it', async () => {
  const a = await store({ at: '#kits' }), { p, g } = a; const before = g.table('Loans').length; assert.match(await p.innerText('#k-list'), /Rigging Crew Kit/); await p.click('#k-list >> text=Rigging Crew Kit'); assert.match(await p.textContent('#k-go'), /Issue 2 items/);
  await p.click('#k-edit'); await p.fill('#ke-item', 'HF-001'); await p.click('#ke-put'); await a.save(/was saved/); assert.ok(row(g, 'Kits', 'name', 'Rigging Crew Kit').kitItems.includes('HF-001')); await p.waitForFunction(() => /3 items/.test(document.querySelector('#k-go').textContent)); await p.uncheck('#k-rows [data-id="LR-003"]');
  await p.fill('#is-emp', FITTER); await p.fill('#k-site', 'Bay 2'); await a.sign(); await a.says(() => p.click('#k-go'), /2 items issued/); const l = g.table('Loans').slice(before); assert.deepEqual(l.map(x => [x.itemId, x.qty, x.zone, x.due]).sort(), [['HF-001', 1, 'Rigging Crew Kit', day(14)], ['LR-001', 1, 'Rigging Crew Kit', day(14)]]); assert.equal(l[0].signature, l[1].signature); assert.deepEqual([qty(g, 'HF-001'), qty(g, 'LR-001')], [9, 7]);
  await p.click('#k-add'); await p.fill('#ke-name', 'Small Kit'); await p.fill('#ke-item', 'Test grease'); await p.click('#ke-put'); await a.save(/was saved/); assert.deepEqual(last(g, 'Kits').kitItems, ['CH-001']); await a.end();
});

test('R-ST-10, ST-14, ST-17 loans: overdue, WhatsApp, a return in parts with its condition, undo, edit in the row, and tools at each site', async () => {
  const a = await store({ at: '#loans', prepare: g => { save(g, 'store', loan('HF-001', 5), loan('LR-001', 1, { empId: ENGINEER, site: 'Bay 2' })); } }), { p, g } = a; await a.cell('#l-list', 'Sample Fitter', 'Due Date', day(-3)); assert.match(await a.row('#l-list', 'Sample Fitter').innerText(), /Overdue 3 days/); assert.match(await p.innerText('#l-tiles'), /Overdue\s+1/); assert.equal(await p.textContent('[data-badge="Issue and return"]'), '1');
  await p.evaluate(() => { window.open = u => { window.opened = u; }; }); await a.row('#l-list', 'Sample Fitter').locator('text=WhatsApp').click(); assert.match(decodeURIComponent(await p.evaluate(() => window.opened)), /^https:\/\/wa\.me\/\?text=BALSONS Store reminder: Sample Fitter, please return 5 EA of Test wrench/);
  await a.row('#l-list', 'Sample Fitter').locator('text="Return"').click(); await p.fill('#r-qty', '2'); await a.save(/return was saved/); assert.equal(qty(g, 'HF-001'), 7); assert.match(await a.row('#l-list', 'Sample Fitter').innerText(), /3 of 5[^]*Partly returned/);
  await a.row('#l-list', 'Sample Fitter').locator('text="Return"').click(); await p.fill('#r-qty', '9'); await a.refuses(/at most 3/); await p.fill('#r-qty', '1'); await p.selectOption('#r-cond', 'Lost'); assert.ok(await p.isDisabled('#r-stock')); await a.refuses(/what happened/); await p.fill('#r-note', 'Fell into the pit'); await a.save(/return was saved/); assert.equal(qty(g, 'HF-001'), 7, 'a lost item is not in the stock');
  await a.row('#l-back', 'Lost').locator('text=Undo').click(); await p.fill('#w-why', 'It was found'); await a.save(/cancellation/i); await a.row('#l-list', 'Sample Fitter').locator('text="Return"').click(); await a.save(/return was saved/); assert.equal(qty(g, 'HF-001'), 10); assert.equal(row(g, 'Loans', 'itemId', 'HF-001').status, 'Returned'); assert.equal(await p.locator('#l-list tr[data-i]').count(), 1); await p.selectOption('#l-show', 'back'); assert.match(await p.innerText('#l-list'), /Returned/);
  await a.go('sites'); assert.match(await p.innerText('#s-list'), /Bay 2[^]*1 units, 1 items, 1 workers[^]*Test shackle/); assert.doesNotMatch(await p.innerText('#s-list'), /Bay 1/); await p.click('#s-print'); assert.match((await a.paper()).text, /Bay 2[^]*Test shackle/i); assert.match((await a.file(() => p.click('#s-csv'))).text, /Bay 2.*LR-001/); await a.end();
});

test('NEW-29 a tool pass goes out on the challan of the Gate, comes back, and is accepted once', async () => {
  const a = await store({ at: '#passes:HF-001' }), { p, g } = a; await p.fill('#tp-qty', '2'); await p.fill('#tp-to', 'Sample Works'); await p.fill('#tp-why', 'Repair'); await a.says(() => p.click('#tp [type=submit]'), /pass was saved/); assert.equal(qty(g, 'HF-001'), 8); const pass = last(g, 'Tool_Passes'); await a.row('#p-list', pass.passId).locator('text=Print').click(); const x = await a.paper(); assert.match(x.text, /Returnable tool pass[^]*Sample Works[^]*Repair/i); assert.equal(x.images, 1);
  const ch = save(g, 'gate', ['Challans', { date: day(0), type: 'Returnable', expectedBack: day(5), passId: pass.passId, receiver: { name: 'Sample Works' } }])[0]; save(g, 'gate', ['Challan_Items', { ref: ch.key, itemCode: 'HF-001', description: 'HF-001 Test wrench', qty: 2, unit: 'EA' }]); await p.evaluate(() => window.BALSONS.records.sync()); await p.waitForFunction(() => /\bOut\b/.test(document.querySelector('#p-list tbody').innerText));
  save(g, 'gate', ['Material_Inward', { date: day(0), party: 'Sample Works', itemCode: 'HF-001', description: 'HF-001 Test wrench', qty: 2, unit: 'EA', challan: ch.key }]); await p.evaluate(() => window.BALSONS.records.sync()); await p.waitForFunction(() => /Back: accept it/.test(document.querySelector('#p-list').innerText));
  await a.go('gate'); assert.match(await p.innerText('#g-list'), /No Gate entry is waiting/, 'counted once: on the pass'); await a.go('passes'); await a.row('#p-list', pass.passId).locator('text=Accept back').click(); await p.fill('#ap-qty', '1'); await a.refuses(/./); await p.fill('#ap-note', 'One is still in repair'); await a.save(/return was saved/); assert.equal(qty(g, 'HF-001'), 9); assert.equal(last(g, 'Tool_Passes').status, 'Accepted'); await a.end();
});

test('R-GT-03, R-ST-08, ST-27 Gate entries: accept, accept all that match, correct, reject and undo', async () => {
  const inn = (d, q, more) => ['Material_Inward', { date: day(0), party: 'Sample Vendor', description: d, qty: q, unit: 'EA', ...more }];
  const a = await store({ at: '#gate', prepare: g => { save(g, 'gate', inn('Wrenches', 3, { itemCode: 'HF-001' }), inn('Shackles', 2, { itemCode: 'LR-001' }), inn('Keys', 5), inn('Office paper', 1), ['Material_Outward', { date: day(0), party: 'Sample Site', description: 'Too many', itemCode: 'HF-002', qty: 99, unit: 'EA' }]); } }), { p, g } = a; assert.equal(qty(g, 'HF-001'), 10); assert.match(await a.row('#g-list', 'Too many').innerText(), /not enough stock/); assert.match(await p.textContent('#g-all'), /\(2\)/);
  await a.row('#g-list', 'Wrenches').locator('text="Accept"').click(); await p.waitForFunction(() => /IN-/.test(document.querySelector('#g-done').innerText)); assert.equal(qty(g, 'HF-001'), 13); await a.says(() => p.click('#g-all'), /1 entries accepted/); assert.equal(qty(g, 'LR-001'), 10);
  await a.row('#g-list', 'Keys').locator('text=Correct').click(); await p.fill('#gc-item', 'HF-002'); await p.fill('#gc-qty', '4'); await a.refuses(/./); await p.fill('#gc-why', 'Four arrived'); await a.save(/decision was saved/); assert.equal(qty(g, 'HF-002'), 8);
  await a.row('#g-list', 'Office paper').locator('text=Reject').click(); await p.fill('#w-why', 'Not for the Store'); await a.save(/decision was saved/); assert.equal(await p.locator('#g-list tr[data-i]').count(), 1); await a.row('#g-done', 'Corrected').locator('text=Undo').click(); await p.fill('#w-why', 'Wrong item'); await a.save(/cancellation/i); assert.equal(qty(g, 'HF-002'), 4); assert.equal(await p.textContent('[data-badge=gate]'), '2'); await a.end();
});

test('ST-16 certificates: counts, edit in the row, renewal with the file, older files and CSV', async () => {
  const a = await store({ at: '#certs' }), { p, g } = a; assert.match(await p.innerText('#c-tiles'), /Expired\s+1[^]*Due in 30 days\s+2[^]*Valid\s+1/); await a.cell('#c-list', 'LR-001', 'Certificate No', 'C-1b'); await a.cell('#c-list', 'LR-001', 'Testing Agency', 'Sample Test House'); const x = row(g, 'Tools', 'itemId', 'LR-001'); assert.deepEqual([x.certNo, x.agency], ['C-1b', 'Sample Test House']);
  await a.row('#c-list', 'LR-002').locator('text=Renew').click(); await p.setInputFiles('#a-file', PNG); await p.selectOption('#a-kind', 'calibration'); await p.fill('#a-certDueDate', day(300)); await a.save(/certificate was saved/i); await p.waitForFunction(() => !window.BALSONS.records.status().waiting); assert.equal(row(g, 'Tools', 'itemId', 'LR-002').certDueDate, day(300)); assert.match(await p.innerText('#c-tiles'), /Expired\s+0/);
  await a.row('#c-list', 'LR-002').locator('text=Files').click(); assert.match(await p.innerText('#cf'), /Calibration C-2/); await a.close(); assert.match((await a.file(() => p.click('#c-csv'))).text, /LR-001.*C-1b.*Sample Test House/); await a.end();
});

test('NEW-32 stock count: sheet, count in the row, a difference moves the stock only after approval', async () => {
  const a = await store({ at: '#count' }), { p, g } = a; await p.selectOption('#n-by', 'cat:Hardware & Fasteners'); await p.click('#n-print'); assert.match((await a.paper()).text, /Stock count sheet[^]*HF-001[^]*HF-079/i);
  await a.cell('#n-list', 'HF-001', 'Counted', '10'); await a.cell('#n-list', 'HF-002', 'Counted', '3'); await a.cell('#n-list', 'HF-010', 'Counted', '6'); assert.deepEqual([qty(g, 'HF-002'), qty(g, 'HF-010')], [4, 'TBD']); assert.match(await a.row('#n-list', 'HF-002').innerText(), /-1/); assert.match(await a.row('#n-list', 'HF-010').innerText(), /First count/);
  await a.says(() => p.click('#n-same'), /2 counts approved/); assert.equal(qty(g, 'HF-010'), 6); assert.equal(qty(g, 'HF-002'), 4); await p.click('#n-diff'); await p.fill('#w-why', 'One is broken'); await a.save(/1 counts approved/); assert.equal(qty(g, 'HF-002'), 3); assert.match(await p.innerText('#n-old'), /HF-002[^]*One is broken/); await a.end();
});

test('ST-19, ST-20, R-ST-09 three vendors, the lowest rate, GST and landed cost by hand calculation, and the RFQ in both copies', async () => {
  const a = await store({ at: '#quotes' }), { p, g } = a; await a.cell('#q-list', 'HF-001', 'Vendor A', '120'); await a.cell('#q-list', 'HF-001', 'Vendor B', '99.5'); await a.cell('#q-list', 'HF-001', 'Vendor C', '101'); assert.equal(await a.row('#q-list', 'HF-001').locator('.st-low').innerText(), '₹ 99.50'); assert.equal(g.table('Quotes').filter(q => q.itemId === 'HF-001').length, 1);
  // 10 x 99.50 = 995.00, GST 18 % = 179.10, landed 1,174.10
  assert.match(await a.row('#q-list', 'HF-001').innerText(), /1,174\.10/); assert.match(await p.innerText('#q-sum'), /₹ 995\.00[^]*₹ 179\.10[^]*₹ 1,174\.10[^]*3 with the quantity TBD/); assert.match(await a.row('#q-list', 'HF-010').innerText(), /TBD/); await a.cell('#q-list', 'HF-001', 'HSN', '8204'); assert.equal(row(g, 'Tools', 'itemId', 'HF-001').hsn, '8204');
  await a.row('#q-list', 'HF-001').locator('.bp-mini >> text=Quote').click(); await p.fill('#v-n1', 'Beta Sample'); await p.fill('#v-d1', day(-1)); await p.fill('#v-qty', '4'); await p.fill('#v-gst', '12'); await a.save(/quote was saved/); const q = row(g, 'Quotes', 'itemId', 'HF-001'); assert.deepEqual([q.vendorRates[1].name, q.vendorRates[1].rate, q.qty, q.gst], ['Beta Sample', 99.5, 4, 12]); assert.match(await a.row('#q-list', 'HF-001').innerText(), /445\.76/);
  for (const id of ['HF-001', 'HF-010']) await a.row('#q-list', id).locator('[type=checkbox]').check(); await p.click('#q-rfq'); await p.fill('#rq-to', 'Gamma Sample'); await a.save(/request was saved/); let x = await a.paper(); assert.match(x.text, /BHLS-RFQ-[^]*Gamma Sample[^]*HF-001[^]*HF-010[^]*TBD/); assert.doesNotMatch(x.text, /99\.50|HF-002/, 'a vendor never sees the rate of another');
  await a.go('rfqs'); await a.row('#rq-list', 'Gamma').locator('text=For us').click(); x = await a.paper(); assert.match(x.text, /Do not send it to a vendor[^]*99\.50[^]*445\.76/); await a.go('quotes'); await p.selectOption('#q-show', 'Rent'); assert.equal(await p.locator('#q-list tr[data-i]').count(), 1); await p.selectOption('#q-show', 'rate'); assert.match((await a.file(() => p.click('#q-csv'))).text, /HF-001.*99\.5.*445\.76/); await a.end();
});

test('R-ST-10, ST-18, ST-21, ST-22 hire advice at 70 percent, a safety item enters the catalogue, and the reorder list', async () => {
  const a = await store({ at: '#rentals', prepare: g => save(g, 'store', ['Tools', { unitPrice: 1000 }, row(g, 'Tools', 'itemId', 'PT-001').recordId]) }), { p, g } = a; await a.cell('#rn-list', 'PT-001', 'Rate for a day (₹)', '100'); await a.cell('#rn-list', 'PT-001', 'Hired from', day(-5)); assert.match(await a.row('#rn-list', 'PT-001').innerText(), /6\s[^]*₹ 600\.00[^]*Rent is fine[^]*60 %/); await a.cell('#rn-list', 'PT-001', 'Hired from', day(-6)); assert.match(await a.row('#rn-list', 'PT-001').innerText(), /₹ 700\.00[^]*Buy now[^]*70 %/);
  await p.fill('#rn-item', 'HF-001'); await a.says(() => p.click('#rn-add [type=submit]'), /was saved/); assert.equal(await p.locator('#rn-list tr[data-i]').count(), 2); await a.row('#rn-list', 'PT-001').locator('text=End the hire').click(); await a.save(/was saved/); assert.equal(row(g, 'Rentals', 'itemId', 'PT-001').status, 'Ended'); assert.match(await p.innerText('#rn-old'), /PT-001[^]*700\.00/);
  await a.go('safety'); await a.cell('#gp-list', 'Test welding helmet', 'Quantity', '6'); await a.says(() => a.row('#gp-list', 'Test welding helmet').locator('text=Add to the catalogue').click(), /item was saved/); const x = last(g, 'Tools'); assert.deepEqual([x.itemId, x.qty, x.bin, x.minPar, x.certRequired, x.category], ['SP-001', 6, 'HSE-NEW', 5, true, 'Safety & PPE']); await p.waitForFunction(() => /Added[^]*SP-001/.test(document.querySelector('#gp-list').innerText));
  await a.go('reorder'); const l = await p.innerText('#ro-list'); assert.match(l, /CC-001[^]*0 MTR[^]*10 MTR/); assert.match(l, /CH-001[^]*17\.5|CH-001[^]*18 KG/); assert.doesNotMatch(l, /HF-010/); assert.match((await a.file(() => p.click('#ro-csv'))).text, /CC-001.*,0,5,10/); await p.click('#ro-print'); assert.match((await a.paper()).text, /Reorder list[^]*CC-001/i); await a.end();
});

test('ST-04, ST-23, R-ST-04 import of the catalogue by hand, backup file, reset, and the activity log', async () => {
  const a = await store({ empty: true, at: '#home' }), { p, g } = a; await p.click('#h-empty button'); await p.waitForSelector('#v-data'); assert.match(await p.innerText('#d3-base'), /No baseline/);
  const file = { name: 'catalogue.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(FILE())) }, go = async (form, word) => { await p.fill(`#${form}-word`, word); await p.fill(`#${form}-pin`, g.pins.store); await p.click(`#${form} [type=submit]`); }; await p.setInputFiles('#d2-file', file); await go('d2', 'import please'); await p.waitForFunction(() => /Type IMPORT/.test(document.querySelector('#d2 .bp-msg').textContent)); assert.equal(g.table('Tools').length, 2);
  await a.says(() => go('d2', 'IMPORT'), /Finished/); assert.match(await p.innerText('#d-out'), /Items now\s+12[^]*Count not confirmed\s+3/); assert.match(await p.innerText('#d3-base'), /10 items, 32\.5 counted units, 2 TBD/); assert.equal(await p.inputValue('#d2-pin'), '');
  const f = await a.file(() => p.click('#d1')); assert.match(f.name, /Store_backup/); const b = JSON.parse(f.text); assert.equal(b.kind, 'Store backup'); assert.equal(b.tables.Tools.length, 12);
  save(g, 'store', ['Tools', { category: 'Safety & PPE', name: 'Not in the file', uom: 'EA' }], loan('HF-001', 2)); await a.says(() => go('d3', 'RESET'), /Finished/); assert.match(await p.innerText('#d-out'), /Items now\s+10[^]*32\.5 counted/); assert.equal(qty(g, 'HF-001'), 10); assert.equal(last(g, 'Loans').status, 'Cancelled');
  await a.go('log'); await p.waitForFunction(() => /store reset/i.test(document.querySelector('#lg-list').innerText)); await p.fill('#lg-find', 'Not in the file'); assert.match(await p.innerText('#lg-list'), /Test store[^]*Full access/); assert.match((await a.file(() => p.click('#lg-csv'))).name, /Store_activity/); await a.end();
});

test('ST-24 modes: Storekeeper and Procurement see only their buttons, and Full access asks for the PIN', async () => {
  const a = await store({ at: '#items' }), { p, g } = a, mode = async (m, pin) => { await p.evaluate(() => window.BALSONS.ui.mode()); await p.selectOption('#m-mode', m); if (pin) await p.fill('#m-pin', pin); await a.save(/Working mode/); };
  await mode('Storekeeper'); await p.waitForFunction(() => /Storekeeper/.test(document.querySelector('#seat').textContent)); assert.equal(await p.locator('#i-add').count(), 0); await a.go('data'); assert.match(await p.innerText('#v-data'), /needs the Store seat in the Full access mode/); await a.go('quotes'); assert.equal(await p.locator('#q-rfq').count(), 0); await a.go('count'); assert.equal(await p.locator('#n-same').count(), 0);
  await p.evaluate(() => window.BALSONS.ui.mode()); await p.selectOption('#m-mode', 'Procurement'); await p.fill('#m-pin', '000000'); await a.refuses(/./); await p.evaluate(() => window.BALSONS.ui.closeWindow(true));
  await mode('Full access', g.pins.store); await mode('Procurement'); await a.go('issue'); assert.equal(await p.locator('#is-form').count(), 0); await a.go('item:HF-001'); assert.equal(await p.locator('#it-issue').count(), 0); await p.click('#it-edit'); assert.equal(await p.locator('#w-qty').count(), 0); await p.fill('#w-unitPrice', '75'); await a.save(/was saved/); assert.equal(row(g, 'Tools', 'itemId', 'HF-001').unitPrice, 75); await a.go('quotes'); assert.ok(await p.locator('#q-rfq').count()); await a.end();
});

test('R-ST-07 the last unit on two devices, and an issue that is made offline', async () => {
  const g0 = {}, a = await store({ at: '#issue:PT-001' }), { p, g, d } = a; await a.issue('PT-001', FITTER); await d.net(false); await a.says(() => p.click('#is-go'), /waiting|sent when|device/i); assert.equal(g.table('Loans').length, 0); save(g, 'store', loan('PT-001')); assert.equal(qty(g, 'PT-001'), 0);
  await d.net(true); await p.evaluate(() => window.BALSONS.records.sync()); assert.equal(g.table('Loans').length, 1); assert.equal(qty(g, 'PT-001'), 0); await p.waitForFunction(() => window.BALSONS.records.status().refused || /not accepted|refused/i.test(document.body.innerText)); await a.end();
});

test('ST-14 a return that waits to be sent lowers what is still out, and the same tool cannot come back twice', async () => {
  const a = await store({ at: '#loans', prepare: g => save(g, 'store', loan('HF-001', 3)) }), { p, g, d } = a, out = () => a.row('#l-list', 'HF-001').innerText(), back = async n => { await a.row('#l-list', 'HF-001').locator('text="Return"').click(); await p.fill('#r-qty', n); await a.save(/device|waiting|sent when/i); };
  await d.net(false); await back('2'); assert.match(await out(), /1 of 3[^]*Partly returned/); assert.match(await out(), /Waiting to send/); await a.row('#l-list', 'HF-001').locator('text="Return"').click(); assert.equal(await p.inputValue('#r-qty'), '1'); await a.close();
  await back('1'); assert.equal(await p.locator('#l-list tr[data-i]').count(), 0); assert.equal(qty(g, 'HF-001'), 7); await d.net(true); await p.evaluate(() => window.BALSONS.records.sync()); await p.waitForFunction(() => !window.BALSONS.records.status().waiting); assert.equal(qty(g, 'HF-001'), 10); assert.equal(row(g, 'Loans', 'itemId', 'HF-001').status, 'Returned'); await a.end();
});

test('ST-10 while an issue with a signature is saved, the form does not call its own item locked, and the menu box names the open screen', async () => {
  const a = await store({ at: '#issue' }), { p, g } = a; await a.issue('PT-001', FITTER); await a.sign();
  await p.evaluate(() => { window.seen = []; const box = document.querySelector('#is-lock'); new MutationObserver(() => window.seen.push(box.textContent)).observe(box, { childList: true, subtree: true, characterData: true }); });
  await a.says(() => p.click('#is-go'), /issue was saved/); assert.equal(qty(g, 'PT-001'), 0); assert.deepEqual((await p.evaluate(() => window.seen)).filter(Boolean), []); assert.equal(await p.inputValue('#is-item'), '');
  const box = () => p.evaluate(() => { const j = document.querySelector('#jump'); return j.options[j.selectedIndex].textContent; }); assert.match(await box(), /Issue/); await a.go('item:HF-001'); assert.match(await box(), /item/i); await a.end();
});

test('Search opens an item, a loan and a quote, and every screen fits a phone', async () => {
  const a = await store({ device: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }, prepare: g => save(g, 'store', loan('HF-001', 2), ['Tool_Passes', { itemId: 'HF-001', qty: 1, issuedTo: 'Sample Works', due: day(3) }], ['Quotes', { itemId: 'HF-001', vendorRates: [{ name: 'Alpha Sample', rate: 12 }] }]) }), { p, g } = a;
  for (const v of SCREENS) { await a.go(v); await p.waitForTimeout(60); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), v + ' fits'); assert.doesNotMatch(await p.innerText('main'), /undefined|NaN|\[object/, v); }
  await p.fill('#find', 'wrench'); await p.click('#hits button'); await p.waitForSelector('#v-item'); assert.match(await p.innerText('#it'), /7 EA in store, 3 out, 10 in all/); await p.fill('#find', last(g, 'Loans').loanId); await p.click('#hits button'); await p.waitForSelector('#v-loans'); await p.waitForFunction(id => document.querySelector('#l-find').value === id, last(g, 'Loans').loanId);
  await a.go('help:kits'); assert.ok(await p.locator('details[data-t=kits][open]').count()); await p.click('[data-lang=hi]'); assert.match(await p.innerText('#hp'), /क्रू किट/); assert.ok(await p.locator('#hp details').count() >= 30); await a.end();
});

test('Admin opens the Store Portal without the backup page, and HR cannot open it', async () => {
  const a = await store({ seat: 'admin' }), { p } = a; assert.equal(await p.locator('#h-data').count(), 0); assert.ok(await p.locator('#h-tiles .ad-tile').count()); await a.go('data'); assert.match(await p.innerText('#v-data'), /needs the Store seat/); await a.go('issue'); assert.ok(await p.locator('#is-form').count()); await a.end();
});
});
