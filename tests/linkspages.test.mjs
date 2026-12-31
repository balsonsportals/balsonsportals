/* Phase 6 in a real Chrome: links that arrive by themselves, known dates on the screens, and long work without internet in all four portals.
 * The Google stand-in is behind it. Every person, vehicle and company here is invented. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readyGoogle } from './google-emulator.mjs';
import { day, entry, make, send, now, knownDates, DAYS } from './known-dates.mjs';
import * as W from './browser.mjs';

let site, browser;
before(async () => { site = await W.serve(); browser = await W.startBrowser(); });
after(async () => { await browser.close(); site.server.close(); site.server.closeAllConnections(); });
const PAGE = { admin: 'index.html', hr: 'hr.html', gate: 'gate.html', store: 'store.html' }, FITTER = 'BHLS-OR-D-001', CAR = 'OD02ZT4455';
const row = (g, table, key, value) => g.table(table).find(r => r[key] === value);
const change = (g, seat, table, rec, data) => { const r = g.as(seat, 'save', { entries: [entry(table, 'update', data, { recordId: rec.recordId, base: rec.version })] }).results[0]; assert.equal(r.state, 'saved', r.error); };
const go = async (p, v) => { await p.evaluate(x => { location.hash = x; }, v); await p.waitForSelector('#v-' + v.split(':')[0]); await p.waitForTimeout(100); };
const status = p => p.evaluate(() => window.BALSONS.records.status());
const waitReady = async p => { await W.until(p, async () => (await window.BALSONS.ui.ready()).ok, null, 15000); return (await p.evaluate(() => window.BALSONS.ui.ready())).text; };
/** A device on the page of its seat, signed in. */
async function on(g, seat, o = {}) {
  const d = await W.device(browser, g, site.base + PAGE[seat], o.device); if (o.fast) await d.ctx.addInitScript(() => { const real = window.setInterval; window.setInterval = (f, ms, ...a) => real(f, ms === 30000 ? 400 : ms, ...a); });
  const p = await d.page(); p.setDefaultTimeout(10000); await W.signIn(p, g, seat); await W.open(p); await W.settled(p); return { d, p };
}
const restart = async (d, g, seat) => { const p = await d.page(); p.setDefaultTimeout(10000); await W.signIn(p, g, seat); await W.open(p); return p; };
const end = async (...list) => { for (const d of list) { assert.deepEqual(d.errors, []); assert.deepEqual(d.outside, []); await d.ctx.close(); } };

describe('Links and offline work', { concurrency: 4 }, () => {
test('SHR-08, R-GT-03, R-LK-02 a change of one department shows in the others by itself, without a button', async () => {
  const g = readyGoogle(); make(g, 'store', 'Tools', { itemId: 'HF-001', category: 'Hardware & Fasteners', name: 'Test wrench', uom: 'EA', qty: 10 });
  const at = {}; for (const s of ['admin', 'hr', 'gate', 'store']) at[s] = await on(g, s, { fast: true });
  const has = (s, table, key, value, name, want) => at[s].p.waitForFunction(x => { const r = window.BALSONS.records.list(x[0]).find(y => y[x[1]] === x[2]); return r && r[x[3]] === x[4]; }, [table, key, value, name, want]);
  const loan = make(g, 'store', 'Loans', { itemId: 'HF-001', empId: FITTER, qty: 3, due: day(3) }).key; await has('admin', 'Loans', 'loanId', loan, 'qty', 3); await has('gate', 'Loans', 'loanId', loan, 'status', 'Open'); await at.hr.p.waitForFunction(id => window.BALSONS.records.openTools[id] === 3, FITTER);
  make(g, 'store', 'Loan_Returns', { loanId: loan, qty: 3, condition: 'Good' }); await at.hr.p.waitForFunction(id => !window.BALSONS.records.openTools[id], FITTER);
  change(g, 'hr', 'Employees', row(g, 'Employees', 'empId', FITTER), { status: 'Exited' }); for (const s of ['admin', 'gate', 'store']) await has(s, 'Employees', 'empId', FITTER, 'status', 'Exited');
  await at.gate.p.evaluate(id => window.BALSONS.ui.scan(id), FITTER); await at.gate.p.waitForFunction(() => /Exited|do not admit|left/i.test((document.querySelector('.bp-win') || {}).innerText));
  const inn = make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Sample Vendor', description: 'Test wrench', itemCode: 'HF-001', qty: 2, unit: 'EA' }).key; await has('store', 'Material_Inward', 'ref', inn, 'qty', 2); make(g, 'store', 'Gate_Acceptance', { gateRef: inn }); await has('gate', 'Gate_Acceptance', 'gateRef', inn, 'status', 'Accepted'); await has('admin', 'Tools', 'itemId', 'HF-001', 'qty', 12);
  await end(...Object.values(at).map(x => x.d));
});

test('R-AD-03, R-AD-02 known dates: the Radar puts each one in its group, and the Dossier marks the same records', async () => {
  const g = readyGoogle({ purchase: true }); knownDates(g); const { d, p } = await on(g, 'admin'); await go(p, 'radar');
  const kinds = await p.$$eval('#ra-kind option', x => x.map(e => e.value).filter(Boolean)), rows = () => p.locator('#ra-list tr[data-i]').count(), tiles = await p.innerText('#ra-tiles'); assert.equal(kinds.length, 16);
  for (const [group, head] of [['expired', 'Expired or overdue'], ['7', 'Within 7 days'], ['15', 'Within 15 days'], ['30', 'Within 30 days']]) {
    await p.selectOption('#ra-group', group); let sum = 0;
    for (const k of kinds) { await p.selectOption('#ra-kind', k); await p.waitForTimeout(20); sum += await rows(); assert.ok(await rows() >= 2 && await rows() <= 4, group + ' ' + k + ' ' + await rows()); }
    await p.selectOption('#ra-kind', ''); assert.match(tiles, new RegExp(head + '\\s+' + sum + '\\b')); await p.selectOption('#ra-group', '');
  }
  const flags = await p.evaluate(() => Object.fromEntries(window.BALSONS.dossier.buildUnifiedDossierRecords().filter(x => /^(Agency|Worker|Hoist|Gauge) /.test(x.title)).map(x => [x.title, x.flags.map(f => f[1])])));
  for (const n of DAYS) { const text = n < 0 ? new RegExp('expired ' + -n + ' day') : n ? new RegExp('due in ' + n + ' day') : /due today/, count = t => flags[t].filter(f => text.test(f)).length, on_ = n <= 30 ? 1 : 0; assert.deepEqual([count('Agency ' + n), count('Worker ' + n), count('Hoist ' + n), count('Gauge ' + n)], [3 * on_, 4 * on_, on_, on_], String(n)); }
  await end(d);
});

test('R-OF-03 50 entries of all kinds in the Gate portal: restart, a second device and a lost answer, and each arrives once', async () => {
  const g = readyGoogle(), { d, p: first } = await on(g, 'gate'); let p = first; await waitReady(p); await d.net(false); const before = Object.fromEntries(['Visitors', 'Vehicles', 'Material_Inward', 'Challans', 'Challan_Items', 'Worker_Movements'].map(t => [t, g.table(t).length]));
  await go(p, 'visitors'); await p.fill('#f-name', 'Visitor 1'); await p.fill('#f-host', 'Test Host'); await p.click('#v-form [type=submit]'); await p.waitForSelector('#v-pass');      // one through the form, and the rest the way the forms do it
  const sent = await p.evaluate(async ([today, later, car, worker]) => {
    const R = window.BALSONS.records, at = () => new Date().toISOString(), out = {};
    const add = async (table, series, key, data) => { const n = await R.takeNumber(series); await R.save(table, 'create', { [key]: n, ...data }); (out[table] ||= []).push(n); };
    for (let i = 2; i <= 16; i++) await add('Visitors', 'VIS', 'passNo', { name: 'Visitor ' + i, host: 'Test Host', timeIn: at() });
    for (let i = 1; i <= 14; i++) await add('Material_Inward', 'IN', 'ref', { date: today, party: 'Test Vendor', description: 'Load ' + i, qty: i, unit: 'NOS' });
    for (let i = 1; i <= 4; i++) await R.save('Vehicles', 'create', { vehicle: 'OD02ZT100' + i, vehicleType: 'Truck', timeIn: at() });
    await R.save('Worker_Movements', 'create', { empId: worker, timeIn: at() });
    for (let i = 1; i <= 5; i++) { const n = await R.takeNumber('CHL'), code = window.BALSONS.session.uid(); out.Challans = (out.Challans || []).concat(n); await R.saveAll([['Challans', 'create', { ref: n, date: today, type: 'Returnable', expectedBack: later, vehicle: car }, { code }], ['Challan_Items', 'create', { ref: '@' + code, description: 'Jack ' + i, qty: 2, unit: 'NOS' }], ['Challan_Items', 'create', { ref: '@' + code, description: 'Sling ' + i, qty: 1, unit: 'NOS' }]]); }
    return out;
  }, [day(0), day(9), CAR, FITTER]);
  assert.equal((await status(p)).waiting, 50); await p.close(); p = await restart(d, g, 'gate'); assert.equal((await status(p)).waiting, 50, 'the restart lost nothing'); assert.match(await p.textContent('#bp-state'), /50 waiting to send/); assert.equal(g.table('Visitors').length, before.Visitors);
  const other = await on(g, 'gate'); await other.p.evaluate(() => window.BALSONS.records.save('Visitors', 'create', { name: 'From the second device', host: 'Test Host', timeIn: new Date().toISOString() }));      // the seat is now open on another device
  d.dropReplies = 2; await d.net(true); await p.waitForFunction(() => { window.BALSONS.records.sync(); return !window.BALSONS.records.status().waiting || !window.BALSONS.session.connected(); }, null, { timeout: 30000, polling: 500 });
  if ((await status(p)).waiting) { await p.click('#bp-state'); await p.click('.bp-win [data-a=pin]'); assert.match(await p.innerText('.bp-win'), /sent after you enter the PIN/); await p.fill('#re-pin', g.pins.gate); await p.click('.bp-win [type=submit]'); await p.waitForFunction(() => { window.BALSONS.records.sync(); return !window.BALSONS.records.status().waiting; }, null, { timeout: 30000, polling: 500 }); }      // the other sign-in has ended this session, so the rest may need the PIN
  assert.equal((await status(p)).refused, 0);
  const added = t => g.table(t).length - before[t]; assert.deepEqual([added('Visitors'), added('Material_Inward'), added('Vehicles'), added('Worker_Movements'), added('Challans'), added('Challan_Items')], [17, 14, 4, 1, 5, 10]);
  for (const [t, key] of [['Visitors', 'passNo'], ['Material_Inward', 'ref'], ['Challans', 'ref']]) { const all = g.table(t).map(r => r[key]); assert.equal(new Set(all).size, all.length, t + ': no number twice'); sent[t].forEach(n => assert.equal(all.filter(x => x === n).length, 1, n)); }
  g.table('Challan_Items').forEach(l => assert.ok(row(g, 'Challans', 'ref', l.ref))); assert.equal(g.table('Clashing_Edits_GATE').length, 0); assert.equal((await status(other.p)).waiting, 0); await end(d, other.d);
});

test('NEW-20, R-OF-03 clashing edits: the first one stands, both are kept, and a person chooses in the Links window on a phone', async () => {
  const g = readyGoogle(); for (const n of ['One', 'Two', 'Three']) make(g, 'gate', 'Visitors', { name: 'Visitor ' + n, host: 'Test Host', timeIn: now(), company: 'Old firm' });
  const { d, p } = await on(g, 'gate', { device: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 } }), v = n => row(g, 'Visitors', 'name', 'Visitor ' + n); await d.net(false);
  for (const n of ['One', 'Two', 'Three']) await p.evaluate(([id, c]) => window.BALSONS.records.save('Visitors', 'update', { company: c }, { recordId: id }), [v(n).recordId, 'Gate firm ' + n]);
  change(g, 'admin', 'Visitors', v('One'), { company: 'Admin firm One' }); change(g, 'admin', 'Visitors', v('Two'), { company: 'Admin firm Two' });
  await d.net(true); await p.evaluate(() => window.BALSONS.records.sync()); assert.equal((await status(p)).waiting, 0); assert.deepEqual([v('One').company, v('Two').company, v('Three').company], ['Admin firm One', 'Admin firm Two', 'Gate firm Three']); assert.deepEqual(g.table('Clashing_Edits_GATE').map(c => c.status), ['Open', 'Open']);
  await p.click('#bp-state'); await p.waitForSelector('#bp-clash [data-c]'); const text = await p.innerText('#bp-clash'); assert.match(text, /Changed in two places \(2\)/); assert.match(text, /Admin firm One[^]*Gate firm One/); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#bp-clash').scrollWidth <= document.querySelector('#bp-clash').clientWidth + 1)); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/clash.png' });
  const press = async (who, k) => { const li = p.locator('#bp-clash li', { hasText: 'Gate firm ' + who }); await li.locator(`[data-k=${k}]`).click(); await li.waitFor({ state: 'detached' }); }; await press('One', 'other'); assert.equal(v('One').company, 'Gate firm One'); await press('Two', 'now'); assert.equal(v('Two').company, 'Admin firm Two');
  assert.ok(g.table('Clashing_Edits_GATE').every(c => c.status !== 'Open')); assert.equal(g.table('Audit_Log').filter(x => x.action === 'CLASH_SETTLED').length, 2); await p.waitForFunction(() => window.BALSONS.records.list('Visitors').find(x => x.name === 'Visitor One').company === 'Gate firm One'); await end(d);
});

const SCREENS = { admin: ['home', 'radar', 'dossier', 'store', 'approvals'], hr: ['home', 'certificates', 'monthly', 'contract:contractors', 'help'], gate: ['home', 'inward', 'newchallan', 'inside', 'help'], store: ['home', 'loans', 'help'] };
for (const seat of Object.keys(PAGE)) test('R-OF-01, R-OF-02 ' + seat + ': the portal opens without internet after it was closed, shows its records, and keeps new entries through an update', async () => {
  const g = readyGoogle(); knownDates(g); const a = await on(g, seat), { d } = a; let { p } = a; assert.match(await waitReady(p), /^Ready for work without internet until /); const known = await p.evaluate(() => window.BALSONS_CHECKS.watchList(t => window.BALSONS.records.list(t)).length); await p.close(); await d.net(false);
  p = await restart(d, g, seat); assert.equal(await p.evaluate(() => window.BALSONS_CHECKS.watchList(t => window.BALSONS.records.list(t)).length), known, 'the same dates without internet');
  for (const s of SCREENS[seat]) { await go(p, s); assert.ok((await p.innerText('#v-' + s.split(':')[0])).trim().length > 60, s); }
  if (seat === 'admin') { await go(p, 'radar'); assert.ok(await p.locator('#ra-list tr[data-i]').count() >= 20); await go(p, 'dossier'); await p.fill('#do-find', 'Hoist -1'); await p.waitForFunction(() => /expired 1 day ago/.test(document.querySelector('#do-list').innerText)); }
  await p.click('#bp-state'); await p.waitForFunction(() => /^Ready/.test(document.querySelector('#bp-ready').innerText)); assert.match(await p.innerText('.bp-win'), /There is no internet/);
  const [table, data] = { admin: ['Work_Orders', { contractorId: 'CON-001', number: 'WO offline', start: day(0), end: day(60) }], hr: ['Requisitions', { role: 'Fitter', vacancies: 1 }], gate: ['Visitors', { name: 'Offline entry', host: 'Test Host', timeIn: now() }], store: ['Loans', { itemId: 'HF-900', empId: FITTER, qty: 1 }] }[seat];
  const was = g.table(table).length, r = await p.evaluate(([t, x]) => window.BALSONS.records.save(t, 'create', x).catch(e => ({ error: e.message })), [table, data]); assert.equal(r.state, 'waiting', r.error); await p.reload(); await W.signIn(p, g, seat).catch(() => {}); await W.open(p); assert.equal((await status(p)).waiting, 1);
  await d.net(true); await p.evaluate(async () => { await caches.keys().then(k => Promise.all(k.map(x => caches.delete(x)))); }); await p.close(); p = await restart(d, g, seat); await W.settled(p); await p.waitForFunction(() => !window.BALSONS.records.status().waiting); assert.equal(g.table(table).length, was + 1, 'sent once, also with fresh page files'); await end(d);
});

test('R-OF-05 the device warns when its storage is nearly full and when an entry waits for more than a day', async () => {
  const g = readyGoogle(), d = await W.device(browser, g, site.base + 'gate.html'); let p = await d.page(); await W.signIn(p, g, 'gate'); await W.open(p); await W.settled(p); assert.doesNotMatch(await p.textContent('#bp-state'), /full|24 hours/); await waitReady(p); await d.net(false); await p.evaluate(() => window.BALSONS.records.save('Visitors', 'create', { name: 'Slow entry', host: 'Test Host', timeIn: new Date().toISOString() })); await p.close();
  p = await d.ctx.newPage(); await p.addInitScript(() => { const real = Date.now; Date.now = () => real() + 25 * 3600000; navigator.storage.estimate = async () => ({ usage: 95e6, quota: 1e8 }); }); await p.goto(site.base + 'gate.html'); await W.signIn(p, g, 'gate'); await W.open(p);
  await p.waitForFunction(() => /24 hours[^]*nearly full/.test((document.querySelector('#bp-toast') || {}).textContent)); assert.match(await p.textContent('#bp-state'), /1 waiting over 24 hours/); assert.ok(await p.$('#bp-state .dot.bad')); await p.click('#bp-state'); assert.match(await p.innerText('.bp-win'), /more than 24 hours[^]*nearly full/); await end(d);
});

test('SHR-05 the scanner tells each portal what the other departments know', async () => {
  const g = readyGoogle(); make(g, 'store', 'Tools', { itemId: 'HF-001', category: 'Hardware & Fasteners', name: 'Test wrench', uom: 'EA', qty: 10 }); make(g, 'store', 'Loans', { itemId: 'HF-001', empId: FITTER, qty: 4, due: day(3) }); make(g, 'gate', 'Worker_Movements', { empId: FITTER, timeIn: now() });
  const c = entry('Challans', 'create', { date: day(0), type: 'Returnable', expectedBack: day(9), vehicle: CAR }); send(g, 'gate', [c, entry('Challan_Items', 'create', { ref: '@' + c.code, description: 'Test jack', qty: 5, unit: 'NOS' })]); const ref = row(g, 'Challans', 'recordId', c.code).ref; make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Client', description: 'Test jack', qty: 2, unit: 'NOS', challan: ref });
  const ask = async (p, text, part) => { await p.evaluate(x => window.BALSONS.ui.scan(x), text); if (part) await p.waitForSelector('#q-out ' + part); const t = await p.waitForFunction(() => (document.querySelector('#q-out') || {}).innerText).then(h => h.jsonValue()); await p.click('.bp-win header button'); return t; };
  const { d, p } = await on(g, 'admin'); assert.match(await ask(p, FITTER), /4 tool/); assert.match(await ask(p, FITTER), /at the gate|inside/i); assert.match(await ask(p, 'HF-001', '.tc'), /Test wrench[^]*6 EA in the store[^]*4 EA with Sample Fitter/); assert.match(await ask(p, ref), /Partially Returned[^]*Still to come: 3 NOS Test jack/); await end(d);
  const h = await on(g, 'hr'); assert.match(await ask(h.p, FITTER), /4 tool/); await end(h.d);
});
// Found by the full-year test on a slow machine of GitHub: the clock of 30 seconds started a second loading beside a first one that still ran, and every record was asked for twice.
test('R-NF-03 while records are still being loaded, the clock does not start a second loading beside it', async () => {
  const g = readyGoogle(), { d, p } = await on(g, 'gate'); let asked = 0; const real = g.post; g.post = b => { if (JSON.parse(b).action === 'changes') asked++; return real(b); }; d.slow = { changes: 1200 };
  const back = () => p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  const first = p.evaluate(() => window.BALSONS.records.sync()); await p.waitForTimeout(400); await back(); await p.waitForTimeout(200); await back(); await first; await p.waitForTimeout(1500); assert.equal(asked, 1);
  await back(); await p.waitForTimeout(1500); assert.equal(asked, 2, 'afterwards it looks for changes as before'); g.post = real; await end(d);
});
// Found in the Phase 7 trial in real Google: an entry took 5 to 17 seconds, because the operator also waited for log events, files and the other seat of the same browser.
test('R-OF-02 a slow Google does not hold the operator up: quick answer at the Gate, nothing sent twice, and a late refusal is shown', async () => {
  const g = readyGoogle(), { d, p } = await on(g, 'gate'), visitor = async name => { await go(p, 'home'); await go(p, 'visitors'); await p.fill('#v-form [name=name]', name); await p.fill('#v-form [name=host]', 'Test Host'); await p.evaluate(() => { document.querySelector('#bp-toast') && document.querySelector('#bp-toast').remove(); }); const t = Date.now(); await p.click('#v-form [type=submit]'); const h = await p.waitForFunction(() => /safe|saved|accepted/.test((document.querySelector('#bp-toast') || {}).innerText || '') && document.querySelector('#bp-toast').innerText); return [await h.jsonValue(), Date.now() - t]; };
  d.slow = { save: 4000 }; const [text, ms] = await visitor('Slow visitor'); assert.match(text, /is safe on this device and is being sent: VIS-\d+\./); assert.ok(ms < 3000, ms + ' ms'); const ref = text.match(/VIS-\d+/)[0];
  assert.equal(await p.inputValue('#v-form [name=name]'), '', 'the form is free for the next person'); assert.equal((await status(p)).waiting, 1); await W.until(p, () => !window.BALSONS.records.status().waiting); assert.deepEqual(g.table('Visitors').filter(v => v.name === 'Slow visitor').map(v => v.passNo), [ref], 'once, with the number that was shown');
  d.slow = { save: 2500 }; const real = g.post; g.post = b => { const q = JSON.parse(b); if (q.action !== 'save') return real(b); return { ok: true, results: q.entries.map(e => ({ code: e.code, state: 'refused', error: 'Test refusal.' })) }; };
  await visitor('Late refusal'); await p.waitForFunction(() => /VIS-\d+ was not accepted: Test refusal\./.test(document.querySelector('#bp-toast').innerText)); assert.equal((await status(p)).refused, 1); await end(d);
});
// Found while 100 saves were timed in real Google: one save hung for 6 minutes, the page asked for news every 30 seconds behind it, and 13 requests then left in the same second.
test('R-OF-03 rounds that wait behind a slow save ask the server once, not all together', async () => {
  const g = readyGoogle(), { d, p } = await on(g, 'gate'), asked = []; const real = g.post; g.post = b => { if (typeof b === 'string') asked.push(JSON.parse(b).action); return real(b); };
  d.slow = { save: 1500 }; const done = await p.evaluate(async () => { const R = window.BALSONS.records, first = R.save('Visitors', 'create', { name: 'Behind a slow save', host: 'Test Host', timeIn: new Date().toISOString(), status: 'Inside' }), rounds = []; for (let i = 0; i < 12; i++) { rounds.push(R.sync()); await new Promise(ok => setTimeout(ok, 50)); } return [(await first).state, (await Promise.all(rounds)).every(x => x === true)]; });
  assert.deepEqual(done, ['saved', true]); assert.ok(asked.filter(x => x === 'changes').length <= 2, asked.join(' ')); assert.equal(asked.filter(x => x === 'save').length, 1); assert.equal((await status(p)).waiting, 0);
  assert.equal(g.as('gate', 'save', { entries: [entry('Visitors', 'create', { name: 'Made elsewhere', host: 'Test Host', timeIn: new Date().toISOString(), status: 'Inside' })] }).results[0].state, 'saved'); await p.evaluate(() => window.BALSONS.records.sync()); assert.ok(await p.evaluate(() => window.BALSONS.records.list('Visitors').some(v => v.name === 'Made elsewhere'))); await end(d);
});
test('A file that Admin adds on the page of a department goes into the vault of that department', async () => {
  const PNG = 'data:image/png;base64,' + readFileSync(new URL('../icons/icon-192.png', import.meta.url)).toString('base64'), PAGES = { 'hr.html': ['hr', 'daily'], 'gate.html': ['gate', 'eway'], 'store.html': ['store', 'labels'], 'purchase.html': ['purchase', 'bills'], 'index.html': ['admin', 'policy'] };
  for (const [page, [seat, folder]] of Object.entries(PAGES)) {
    const g = readyGoogle({ purchase: true }), d = await W.device(browser, g, site.base + page), p = await d.page(); await W.signIn(p, g, 'admin'); await W.open(p); await W.settled(p);
    const said = await p.evaluate(async ([file, folder, seat]) => { const R = window.BALSONS.records, a = await R.upload(file, { folder: folder, title: 'Paper', category: 'Other' }), b = await R.upload(file, { kind: 'signOff', signer: 'Test Signer', reference: 'X-1' }), c = await R.upload(file, { department: 'admin', folder: 'policy', title: 'Chosen', category: 'Other' }); return [a, b, c].map(x => x.state + (x.error || '')); }, [PNG, folder, seat]);
    assert.deepEqual(said, ['saved', 'saved', 'saved'], page); assert.deepEqual(g.table('Vault_Documents').map(x => x.department), [seat, 'admin'], page); assert.equal(g.table('Sign_Offs')[0].department, seat, page); await d.ctx.close();
  }
});
test('R-OF-02 log events and files that follow an entry do not delay its answer, and two seats of one browser do not wait for each other', async () => {
  // Both pages stand on the sign-in page before anyone signs in, as on the PC of the office.
  const g = readyGoogle(), d = await W.device(browser, g, site.base + 'store.html'), p = await d.page(), h = await d.ctx.newPage(), timed = (page, table, data) => page.evaluate(async ([t, x]) => { const at = Date.now(), r = await window.BALSONS.records.save(t, 'create', x); return [r.state, Date.now() - at]; }, [table, data]);
  await h.goto(site.base + 'hr.html'); await h.waitForSelector('#in-user'); for (const [page, seat] of [[p, 'store'], [h, 'hr']]) { await W.signIn(page, g, seat); await W.open(page); await W.settled(page); }
  d.slow = { logEvents: 4000, upload: 4000 }; await p.evaluate(() => { window.BALSONS.records.upload('data:image/png;base64,iVBORw0KGgo=', { department: 'store', folder: Object.keys(window.BALSONS_DICTIONARY.VAULTS.store.folders)[0], title: 'Slow file', category: 'Other' }).catch(() => {}); });
  const hr = await timed(h, 'Requisitions', { role: 'Fitter', vacancies: 1 }); assert.equal(hr[0], 'saved'); assert.ok(hr[1] < 3000, 'HR waited ' + hr[1] + ' ms for a file of the Store');
  await h.evaluate(() => { window.BALSONS.session.note('PRINT', 'Test'); }); const own = await timed(h, 'Requisitions', { role: 'Welder', vacancies: 1 }); assert.equal(own[0], 'saved'); assert.ok(own[1] < 3000, 'an entry waited ' + own[1] + ' ms for its log event'); await d.ctx.close();
});
});
