/* The Admin Portal in a real Chrome, with the Google stand-in behind it. Every person and item here is invented. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createGoogle, readyGoogle, code } from './google-emulator.mjs';
import * as W from './browser.mjs';

const { signIn, open, msg } = W;
let main, browser;
before(async () => { main = await W.serve(); browser = await W.startBrowser(); });
after(async () => { await browser.close(); main.server.close(); main.server.closeAllConnections(); });
const day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
const VIEWS = ['home', 'dossier', 'hr', 'gate', 'challan', 'store', 'approvals', 'rates', 'vault', 'radar', 'seats', 'audit', 'summary', 'person', 'system'];

/** An Admin who has signed in, with short helpers. */
async function admin(options, prepare) {
  const g = readyGoogle(); if (prepare) prepare(g);
  const d = await W.device(browser, g, main.base, options), p = await d.page(); p.setDefaultTimeout(8000);
  await signIn(p, g, 'admin'); await open(p); await W.settled(p);
  const a = {
    g, d, p, go: async v => { await p.evaluate(x => { location.hash = x; }, v); await p.waitForSelector('#v-' + v); },
    fill: async (box, values) => { for (const [n, v] of Object.entries(values)) { const el = p.locator(`${box} [name="${n}"]`); if (await el.evaluate(e => e.tagName) === 'SELECT') await el.selectOption(v); else await el.fill(v); } },
    /** Presses, and waits for a new message at the bottom that matches. */
    says: async (press, re) => { await p.evaluate(() => { const t = document.querySelector('#bp-toast'); if (t) t.remove(); }); await press(); await p.waitForFunction(r => new RegExp(r).test((document.querySelector('#bp-toast') || {}).textContent), re.source); const t = await p.textContent('#bp-toast'); await p.waitForTimeout(120); return t; },   // the lists follow a moment later
    win: () => p.locator('.bp-win'), save: re => a.says(() => p.click('.bp-win [type=submit]'), re),
    paper: async () => { await p.waitForFunction(() => { const f = document.querySelector('.bp-paper iframe'); return f && f.style.width && f.contentDocument.body.textContent.length > 50; }); const t = await p.evaluate(() => document.querySelector('.bp-paper iframe').contentDocument.body.innerText); await p.click('.bp-win header button'); return t; },
    row: (list, text) => p.locator(`${list} tr[data-i]`, { hasText: text }).first(),
    end: async () => { assert.deepEqual(d.errors, []); assert.deepEqual(d.outside, []); await d.ctx.close(); }
  };
  return a;
}
const last = (g, t) => g.table(t).at(-1), stock = (g, id) => g.table('Tools').find(t => t.itemId === id).qty, audit = (g, action) => g.table('Audit_Log').filter(x => x.action === action);
const seed = (g, seat, ...list) => { const r = g.as(seat, 'save', { entries: list.map(x => ({ code: code(), table: x[0], operation: 'create', data: x[1], at: new Date().toISOString() })) }); r.results.forEach(x => assert.equal(x.state, 'saved', x.error)); };
/* Joined here, so that the release check does not take them for real numbers. */
const MOBILE = ['98765', '43210'].join(''), AADHAAR = ['2341', '2341', '2346'].join(''), WRONG = ['1234', '1234', '1234'].join('');
const HELMET = ['Tools', { category: 'Safety & PPE', name: 'Test helmet', uom: 'NOS', qty: 20 }];

describe('Admin Portal', { concurrency: 4 }, () => {
test('NEW-01, NEW-02, R-AC-02, R-AC-05 first run opens the Seats screen, and each new seat signs in with its own PIN', async () => {
  const g = createGoogle(); g.run('setupFreshEnvironment()');
  const d = await W.device(browser, g, main.base), p = await d.page();
  await p.waitForSelector('#in-code'); await p.fill('#in-code', g.setupCode()); await p.fill('#in-user', 'chief'); await p.fill('#in-pin', '482915'); await p.fill('#in-pin2', '482915'); await p.fill('#in-name', 'Test Admin'); await p.click('#bp-gate [type=submit]');
  await p.waitForSelector('[data-seat=store] [data-do=create]'); assert.equal(await p.locator('[data-do=create]').count(), 4);
  const first = { hr: '573826', gate: '264917', store: '918264', purchase: '604731' }, own = { hr: '740318', gate: '630417', store: '851093', purchase: '392746' };
  for (const seat of ['hr', 'gate', 'store', 'purchase']) {
    await p.click(`[data-seat=${seat}] [data-do=create]`); await p.fill('#se-user', seat + '.desk'); await p.fill('#se-p1', '123456'); await p.fill('#se-p2', '123456'); await p.click('.bp-win [type=submit]'); await p.waitForFunction(() => /too easy/.test(document.querySelector('.bp-win .bp-msg').textContent));
    await p.fill('#se-p1', first[seat]); await p.fill('#se-p2', first[seat]); await p.click('.bp-win [type=submit]'); await p.waitForSelector(`[data-seat=${seat}] [data-do=off]`);
  }
  assert.equal(await p.locator('[data-do=create]').count(), 0); assert.equal(g.table('Seats').length, 5); assert.ok(!JSON.stringify(g.table('Audit_Log')).includes(first.hr), 'no PIN in the log');
  for (const seat of ['hr', 'gate', 'store', 'purchase']) {
    const e = await W.device(browser, g, main.base), q = await e.page(); await signIn(q, g, seat, first[seat]); await q.waitForSelector('#in-old');
    await q.fill('#in-old', first[seat]); await q.fill('#in-pin', own[seat]); await q.fill('#in-pin2', own[seat]); await q.click('#bp-gate [type=submit]'); await open(q);
    assert.match(q.url(), { hr: /hr\.html$/, gate: /gate\.html$/, store: /store\.html$/, purchase: /purchase\.html$/ }[seat], 'R-AC-01 a department never stays on the Admin page'); assert.deepEqual(e.errors, []); await e.ctx.close();
  }
  await d.ctx.close();
});

test('ADM-01, ADM-02, ADM-04 keypad, dots, wrong PIN, name on duty and Lock', async () => {
  const g = readyGoogle(), d = await W.device(browser, g, main.base), p = await d.page();
  await p.fill('#in-user', 'chief'); await p.fill('#in-name', 'Test Admin'); for (const k of '4829') await p.click(`[data-key="${k}"]`);
  assert.equal(await p.locator('.bp-dots .on').count(), 4); await p.click('[data-key=Delete]'); assert.equal(await p.locator('.bp-dots .on').count(), 3); await p.click('[data-key=Clear]'); assert.equal(await p.locator('.bp-dots .on').count(), 0);
  for (const k of '482916') await p.click(`[data-key="${k}"]`); await p.click('#bp-gate [type=submit]'); assert.match(await msg(p), /not correct|wrong/i); assert.equal(await p.locator('.bp-dots .on').count(), 0);
  for (const k of '482915') await p.click(`[data-key="${k}"]`); await p.click('#bp-gate [type=submit]'); await open(p);
  assert.match(await p.textContent('.ad-who'), /Admin.*Test Admin on duty/); assert.match(await p.textContent('#bp-idle'), /^\d+:\d\d$/);
  await p.click('#lock'); await p.waitForSelector('#in-pin'); assert.equal(await p.isVisible('#main'), false);
  await signIn(p, g, 'admin', undefined, 'Second Person'); await open(p); assert.match(await p.textContent('#who'), /Second Person/); await d.ctx.close();
});

test('ADM-06 to ADM-11, DOS-01 command centre: true figures, TBD apart, cards, tools, health, rules and events', async () => {
  const a = await admin(), { p, g } = a; await p.waitForSelector('#k-events li');
  const tile = n => p.locator('#k-tiles .ad-tile').nth(n).innerText();
  assert.match(await tile(0), /Active workforce\s+3\b/); assert.match(await tile(1), /Open challans\s+0\b/); assert.match(await tile(2), /Store stock, all units\s+4\b[^]*1 items with a stock, 1 TBD/); assert.match(await tile(3), /Vault documents\s+0\b/);
  assert.match(await p.textContent('#k-time'), /read from the server on/); assert.equal(await p.locator('#k-launch a[href^="https://drive.google.com/"]').count(), 4);
  assert.match(await p.innerText('#k-health'), /Main Gate[^]*Last backup[^]*Google storage/); assert.equal(await p.locator('#k-events li').count(), 8); assert.match(await p.innerText('#k-events'), /Test Admin/);
  assert.match(await p.innerText('#k-rules'), /HR\s+Employees\s+Main Gate\s+Employee ID, Name, Department, Status/); assert.doesNotMatch(await p.innerText('#k-rules'), /Aadhaar|Basic|Bank/);
  seed(g, 'store', HELMET); await p.click('#k-refresh'); await p.waitForFunction(() => /24/.test(document.querySelectorAll('#k-tiles .ad-tile')[2].innerText));
  await p.click('.ad-menu >> text=Expiry Radar'); await p.waitForSelector('#v-radar'); assert.equal(await p.textContent('.ad-menu [aria-current] span'), 'Expiry Radar'); assert.ok(await p.isHidden('.ad-menu >> text=System health')); await p.click('.ad-fold'); await p.click('.ad-menu >> text=System health'); await p.waitForSelector('#v-system');
  await a.go('home'); await p.click('#bp-qr'); await p.waitForSelector('#q-text'); await a.end();
});

test('ADM-23, ADM-24, ADM-26, R-SH-02 register, edit in a window, private details logged, history and CSV', async () => {
  const a = await admin(), { p, g } = a; await a.go('hr');
  await a.fill('#hr-form', { name: 'Divya Example', trade: 'Rigger', dept: 'Rigging', phone: MOBILE, blood: 'B+', aadhaar: AADHAAR }); await p.selectOption('#hr-medical', 'Verified');
  assert.match(await a.says(() => p.click('#hr-form [type=submit]'), /was saved/), /BHLS-OR-M-002/);
  const e = last(g, 'Employees'); assert.equal(e.name, 'Divya Example'); assert.deepEqual(g.table('Compliance').slice(-2).map(c => [c.empId, c.type, c.status]), [[e.empId, 'Police', 'Pending'], [e.empId, 'Medical', 'Verified']]); assert.ok(audit(g, 'ENTERED_BY_ADMIN').length);
  assert.ok(!(await p.evaluate(() => document.body.innerHTML)).includes(AADHAAR), 'the full Aadhaar is not on the page');
  await a.fill('#hr-form', { name: 'Wrong Number', aadhaar: WRONG }); await p.click('#hr-form [type=submit]'); await p.waitForFunction(() => /real 12-digit/.test(document.querySelector('#f-aadhaar-m').textContent));
  await W.step(a.row('#hr-list', e.empId), 'text=Edit'); assert.equal(await p.locator('#w-basic').count(), 0); await p.click('#w-open'); await p.fill('#w-basic', '21000'); await p.fill('#w-trade', 'Senior rigger'); await a.save(/was saved/);
  assert.equal(last(g, 'Employees').basic, 21000); assert.ok(g.table('Audit_Log').some(x => /PRIVATE/.test(x.action) && x.record.includes(e.empId)));
  await W.step(a.row('#hr-list', e.empId), 'text=History'); await p.waitForSelector('.bp-win li'); const h = await a.win().innerText(); assert.match(h, /Trade: Rigger . Senior rigger/); assert.doesNotMatch(h, /21,?000/); await p.click('.bp-win header button');
  const [f] = await Promise.all([p.waitForEvent('download'), p.click('#hr-csv')]), csv = readFileSync(await f.path(), 'utf8'); assert.match(csv, /Divya Example/); assert.doesNotMatch(csv, new RegExp(MOBILE + '|2346|21000')); await a.end();
});

test('ADM-23, R-HR-12 a contract worker needs a contractor, and Hold Exit asks for the reason', async () => {
  const a = await admin({}, g => seed(g, 'store', HELMET, ['Loans', { itemId: 'SP-001', qty: 1, empId: 'BHLS-OR-D-001', issued: new Date().toISOString() }])), { p, g } = a; await a.go('hr');
  await a.fill('#hr-form', { category: 'Contract', name: 'Contract Example' }); assert.ok(await p.isHidden('#f-account')); await p.click('#hr-form [type=submit]'); await p.waitForFunction(() => /Choose the contractor/.test(document.querySelector('#hr-form .bp-msg').textContent));
  await a.fill('#hr-form', { contractorId: 'CON-001' }); assert.match(await a.says(() => p.click('#hr-form [type=submit]'), /was saved/), /BHLS-OR-C-003/);
  await W.step(a.row('#hr-list', 'BHLS-OR-D-001'), 'text=Edit'); await p.selectOption('#w-status', 'Exited'); await p.fill('#w-exitDate', day(0)); await p.click('.bp-win [type=submit]'); await p.waitForSelector('#w-reason:visible'); assert.match(await p.textContent('#w-reason-box'), /tools on loan/);
  await p.fill('#w-reason', 'Tool lost, recovered from wages'); await a.save(/was saved/); assert.equal(g.table('Employees').find(x => x.empId === 'BHLS-OR-D-001').status, 'Exited'); await a.end();
});

test('ADM-25 one ID card and one slip layout, and the slip preview is not a payslip', async () => {
  const a = await admin(), { p, g } = a; await a.go('hr');
  await W.step(a.row('#hr-list', 'BHLS-OR-M-001'), 'text=ID Card'); const card = await a.paper(); assert.match(card, /BHLS-OR-M-001/); assert.match(card, /AUTHORISED SIGNATORY/i); assert.match(card, /HEAVY LIFT/);
  await W.step(a.row('#hr-list', 'BHLS-OR-D-001'), 'text=Slip'); const slip = await a.paper(); assert.match(slip, /WAGE SLIP/); assert.match(slip, /PREVIEW, NOT A PAYSLIP/); assert.match(slip, /D31/);
  assert.equal(await a.row('#hr-list', 'BHLS-OR-M-001').locator('text=Slip').count(), 1); assert.ok(g.table('Audit_Log').some(x => /PRIVATE/.test(x.action))); await a.end();
});

test('ADM-27 to ADM-30, ADM-32 Main Gate: movements, visitors, vehicles, contractors, scanner and daily report', async () => {
  const a = await admin({}, g => seed(g, 'store', HELMET)), { p, g } = a, save = re => a.says(() => p.click('#gt-new [type=submit]'), re); await a.go('gate');
  await a.fill('#gt-new', { party: 'Sample Vendor', description: 'SP-001 Test helmet', qty: '5', vehicle: 'OD02ZT4455', tpiDue: day(40) }); assert.match(await save(/was saved/), /IN-0001/); const m = last(g, 'Material_Inward'); assert.equal(m.itemCode, 'SP-001'); assert.equal(m.description, 'Test helmet'); assert.equal(stock(g, 'SP-001'), 20, 'not accepted yet');
  await a.fill('#gt-new', { party: 'Sample Vendor', description: 'Loose bolts', qty: '0' }); await p.click('#gt-new [type=submit]'); await p.waitForFunction(() => /more than 0/i.test(document.querySelector('#f-qty-m').textContent));
  await a.fill('#gt-new', { qty: '2.5' }); await p.click('#gt-new [type=submit]'); await p.waitForFunction(() => /decimals/.test(document.querySelector('#f-qty-m').textContent)); await a.fill('#gt-new', { unit: 'KG' }); assert.match(await save(/was saved/), /IN-0002/);
  await p.click('[data-tab=visitors]'); await a.fill('#gt-new', { name: 'Visitor Example', host: 'Test Host' }); assert.match(await save(/was saved/), /VIS-002/); await a.says(() => a.row('#gt-list', 'Visitor Example').locator('text=Mark out').click(), /time out was saved/); assert.equal(last(g, 'Visitors').status, 'Left');
  await p.click('[data-tab=vehicles]'); await a.fill('#gt-new', { vehicle: 'od 02 zt 4455', driver: 'Test Driver' }); await save(/was saved/); assert.equal(last(g, 'Vehicles').vehicle, 'OD02ZT4455');
  await p.click('[data-tab=contractors]'); await a.fill('#gt-new', { agency: 'New Agency', workOrder: 'WO/7' }); await save(/was saved/); assert.equal(last(g, 'Agency_Drafts').status, 'Sent to HR'); assert.match(await p.innerText('#gt-list'), /CON-001/);
  assert.match(await p.innerText('#gt-tiles'), /Inward entries\s+2[^]*Inside now\s+2/);
  await p.click('#gt-report'); assert.match(await a.paper(), /DAILY MAIN GATE REPORT[^]*Material Inward \(2\)[^]*Vehicles \(1\)[^]*Visitors \(2\)/i);
  await p.click('#gt-scan'); await p.fill('#q-text', 'IN-0001'); await p.click('.bp-win [type=submit]'); await p.click('[data-open]'); await p.waitForSelector('#do-print'); assert.match(await a.win().innerText(), /Test helmet/); await a.end();
});

test('ADM-29, ADM-31 Challan v4: items, print, part return, and a check before closing', async () => {
  const a = await admin(), { p, g } = a; await a.go('challan');
  const line = async (n, d, q, u) => { const r = p.locator('.ad-line').nth(n - 1); await r.locator('[data-d]').fill(d); await r.locator('[data-q]').fill(q); if (u) await r.locator('[data-u]').selectOption(u); };
  await p.click('#ch-form [type=submit]'); await p.waitForFunction(() => /at least one item/.test(document.querySelector('#ch-form .bp-msg').textContent));
  for (let i = 0; i < 9; i++) await p.click('#ch-more'); assert.equal(await p.locator('.ad-line').count(), 12); assert.ok(await p.isHidden('#ch-more'));
  await a.fill('#ch-form', { vehicle: 'OD02ZT4455' }); await line(1, 'Chain block', '3'); await line(2, 'Wire rope', '20.5', 'MTR'); assert.match(await p.textContent('#ch-total'), /3 NOS \+ 20.5 MTR/);
  const ref = (await a.says(() => p.click('#ch-form [type=submit]'), /challan was saved/)).match(/BHLS-CHL-\d\d-\d\d-\d{4}/)[0]; assert.deepEqual(g.table('Challan_Items').map(i => [i.ref, i.line, i.qty, i.unit]), [[ref, 1, 3, 'NOS'], [ref, 2, 20.5, 'MTR']]);
  await p.click('#co-print'); const paper = await a.paper(); assert.match(paper, /MATERIAL CHALLAN/); assert.ok(paper.includes(ref)); assert.match(paper, /TO\s+Sample Client[^]*FROM\s+Sample Sender/); assert.match(paper, /Not for sale - Returnable Material/i);
  await a.go('gate'); await a.fill('#gt-new', { challan: ref, description: 'Chain block', qty: '2', party: 'Sample Client' }); await a.says(() => p.click('#gt-new [type=submit]'), /was saved/); assert.equal(g.table('Challan_Items')[0].receivedBack, 2); assert.equal(g.table('Challans')[0].status, 'Partially Returned');
  await a.fill('#gt-new', { challan: ref, description: 'Chain block', qty: '2', party: 'Sample Client' }); await p.click('#gt-new [type=submit]'); await p.waitForFunction(() => /Only 1 NOS/.test(document.querySelector('#gt-new .bp-msg').textContent)); assert.equal(await p.evaluate(() => window.BALSONS.records.unsent().length), 0, 'a refused entry does not stay behind');
  await a.go('challan'); await a.row('#ch-list', ref).locator('.act button').click(); await p.click('#co-close'); assert.match(await a.win().innerText(), /2 lines are still pending: Chain block 1 NOS, Wire rope 20.5 MTR/); await p.fill('#w-why', 'Used up at the site'); await a.save(/was saved/); assert.equal(g.table('Challans')[0].status, 'Closed'); await a.end();
});

test('R-AD-01, ADM-33 to ADM-37, R-ST-02 Store: add, edit in the row, issue, accept Gate entries, labels and CSV', async () => {
  const a = await admin({}, g => { seed(g, 'store', HELMET); seed(g, 'gate', ['Material_Inward', { date: day(0), party: 'Vendor', itemCode: 'SP-001', description: 'Test helmet', qty: 5, unit: 'NOS' }], ['Material_Inward', { date: day(0), party: 'Vendor', description: 'No code', qty: 1, unit: 'NOS' }], ['Material_Outward', { date: day(0), party: 'Site', itemCode: 'SP-001', description: 'Test helmet', qty: 2, unit: 'NOS' }]); }), { p, g } = a; await a.go('store');
  assert.match(await p.textContent('#ga-all'), /\(2\)/); await a.says(() => p.click('#ga-all'), /2 accepted/); assert.equal(stock(g, 'SP-001'), 23); assert.equal(await p.locator('#ga-list tr[data-i]').count(), 1, 'the unmatched entry stays');
  await W.step(a.row('#ga-list', 'No code'), 'text=Correct'); await p.fill('#gc-item', 'SP-001'); await p.fill('#gc-why', 'Code was missing'); await a.save(/was saved/); assert.equal(stock(g, 'SP-001'), 24);
  await a.fill('#st-add', { category: 'Hardware & Fasteners', name: 'Test key', uom: 'SET' }); assert.match(await a.says(() => p.click('#st-add [type=submit]'), /was saved/), /HF-001/); assert.equal(stock(g, 'HF-001'), 'TBD');
  const issue = async (item, qty) => { await p.fill('#is-item', item); await p.fill('#is-emp', 'BHLS-OR-M-001'); await p.fill('#st-issue [name=qty]', qty); await p.click('#st-issue [type=submit]'); }, why = re => p.waitForFunction(r => new RegExp(r).test(document.querySelector('#st-issue .bp-msg').textContent), re.source);
  await issue('HF-001', '1'); await why(/no confirmed count/); await issue('SP-001', '500'); await why(/Only 24 NOS/); await a.says(() => issue('SP-001', '4'), /issue was saved/); assert.equal(stock(g, 'SP-001'), 20);
  await a.says(async () => { await a.row('#st-list', 'HF-001').locator('.bp-cell').first().click(); await p.fill('#c-qty', '12'); await p.keyboard.press('Enter'); }, /was saved/); let t = g.table('Tools').find(x => x.itemId === 'HF-001'); assert.equal(t.qty, 12); assert.equal(t.qtyConfirmedBy, 'Test admin');
  await a.row('#st-list', 'HF-001').locator('.bp-cell').first().click(); await p.fill('#c-qty', 'TBD'); await p.keyboard.press('Enter'); await p.fill('#w-why', 'Counted the wrong box'); await a.save(/was saved/); assert.equal(stock(g, 'HF-001'), 'TBD');
  await a.row('#st-list', 'HF-001').locator('.bp-cell').first().click(); await p.fill('#c-qty', '99'); await p.keyboard.press('Escape'); assert.equal(stock(g, 'HF-001'), 'TBD');
  await W.step(a.row('#st-moves', 'On loan'), 'text=Return'); await p.selectOption('#w-condition', 'Good'); await a.save(/return was saved/); assert.equal(stock(g, 'SP-001'), 24);
  await a.row('#st-list', 'HF-001').locator('input').check(); await p.click('#st-lab'); assert.match(await a.paper(), /HF-001/);
  const [f] = await Promise.all([p.waitForEvent('download'), p.click('#st-csv')]); assert.match(readFileSync(await f.path(), 'utf8'), /HF-001.*TBD/); await a.end();
});

test('NEW-33, NEW-34, NEW-35 approvals and the rate table', async () => {
  const a = await admin({}, g => { const put = (t, d) => g.run(`insert_('${t}', ${JSON.stringify(d)}, '${code()}', SYSTEM_)`); put('Pay_Runs', { month: '2026-11', category: 'Monthly', status: 'Submitted', workers: 3, totalNet: 90000 }); put('Contract_Bills', { workOrderId: 'WO-001', contractorId: 'CON-001', period: '2026-11', amount: 1000, status: 'Checked' }); }), { p, g } = a;
  await p.waitForSelector('#k-do >> text=2 waiting for your approval'); await p.click('#k-do >> text=2 waiting'); await p.waitForSelector('#v-approvals'); await p.waitForFunction(() => /Sync now[^]*Last exchange/.test(document.querySelector('#main').innerText)); await p.click('#ap-pay >> text=Approve and lock'); assert.match(await a.win().innerText(), /Approve the monthly payroll of November 2026/); await a.save(/is approved/); assert.equal(g.table('Pay_Runs')[0].status, 'Approved');
  await p.click('#ap-pay >> text=Details'); assert.match(await a.win().innerText(), /Workers paid\s+3[^]*90,000/); await p.click('.bp-win header button'); await p.click('#ap-bill >> text=Details'); assert.match(await a.win().innerText(), /To be paid/); await p.click('.bp-win header button');
  await p.click('#ap-pay >> text=Open again'); await p.fill('#w-why', 'Release a held worker'); await a.save(/open for HR again/); assert.equal(g.table('Pay_Runs')[0].status, 'Returned');
  await p.click('#ap-bill >> text=Return'); await p.fill('#w-why', 'Man-days are wrong'); await a.save(/returned to HR/); assert.equal(g.table('Contract_Bills')[0].status, 'Returned');
  await a.go('rates'); await p.click('#rt-add'); await p.fill('#w-name', 'Test rate'); await p.fill('#w-value', '12'); await p.fill('#w-startDate', '2026-04-01'); await a.save(/was saved/); assert.equal(last(g, 'Rate_Table').status, 'Draft'); await a.end();
});

test('ADM-15, ADM-19 to ADM-21 vault: add, filter, edit in the row, archive with a reason, and test', async () => {
  const a = await admin(), { p, g } = a, box = () => p.locator('#va-list'); await a.go('vault');
  for (const [title, expiry] of [['Old permit', day(-2)], ['New permit', day(200)]]) { await p.click('#va-add'); await p.setInputFiles('#u-file', join(main.dir, 'icons/icon-192.png')); await p.fill('#u-title', title); await p.fill('#u-exp', expiry); await a.save(/was saved/); }
  assert.equal(g.table('Vault_Documents').length, 2); await p.selectOption('#va-exp', 'expired'); assert.match(await box().innerText(), /Old permit/); assert.doesNotMatch(await box().innerText(), /New permit/); await p.selectOption('#va-exp', '');
  await a.says(async () => { await a.row('#va-list', 'New permit').locator('.bp-cell').first().click(); await p.fill('#c-title', 'Better permit'); await p.keyboard.press('Enter'); }, /was saved/); assert.equal(last(g, 'Vault_Documents').title, 'Better permit');
  await W.step(a.row('#va-list', 'Old permit'), 'text=Delete'); await p.fill('#w-why', 'Replaced'); await a.save(/was saved/); assert.doesNotMatch(await box().innerText(), /Old permit/); await p.selectOption('#va-exp', 'archive'); assert.match(await box().innerText(), /Old permit/);
  await p.click('#va-test'); await p.waitForSelector('.ad-check'); assert.equal(await p.locator('.ad-check .bad').count(), 0); assert.equal(await p.locator('.ad-check .ok').count(), 7); await a.end();
});

test('NEW-02, ADM-14, R-AC-01, R-AC-07 seats: disable, unlock, new first PIN and own PIN', async () => {
  const a = await admin({}, g => { for (let i = 0; i < 5; i++) g.post({ action: 'signIn', username: 'store.desk', pin: '700000', operator: 'X' }); }), { p, g } = a; await a.go('seats'); await p.waitForSelector('[data-seat=gate] [data-do=off]');
  assert.equal(await p.locator('[data-seat=admin] [data-do=off], [data-seat=admin] [data-do=pin]').count(), 0, 'Admin cannot shut itself out');
  // The Expense Manager is a sixth portal without a seat: it shows the sign-in of Admin, and nothing can be created or disabled for it.
  const own = p.locator('[data-portal-card=expense]'); assert.equal(await p.locator('.ad-seats > section').count(), 6); assert.match(await own.innerText(), /Expense Manager\s+Only Admin seat[^]*Username\s+chief\s+PIN\s+The PIN of Admin/); assert.equal(await own.locator('a').getAttribute('href'), 'expense.html'); assert.deepEqual(await own.locator('[data-do]').evaluateAll(l => l.map(b => b.dataset.do)), ['people']);
  await own.locator('[data-do=people]').click(); await p.fill('#sp-new', 'Test Owner'); await a.save(/persons on duty of Admin are saved/); await p.waitForFunction(() => /Test Owner/.test(document.querySelector('[data-portal-card=expense] dl').textContent)); assert.deepEqual(g.table('Seats').find(s => s.seat === 'admin').people, ['Test Owner']);
  await p.click('[data-seat=gate] [data-do=off]'); await a.save(/Main Gate seat was updated/); assert.equal(g.as('gate', 'changes', { since: {} }).ok, false); await p.click('[data-seat=gate] [data-do=on]'); await a.save(/updated/); assert.ok(g.signIn('gate').ok);
  await p.click('[data-seat=hr] [data-do=pin]'); await p.fill('#se-p1', '739264'); await p.fill('#se-p2', '739264'); await a.save(/updated/); assert.equal(g.post({ action: 'signIn', username: 'hr.desk', pin: g.pins.hr, operator: 'X' }).ok, false); assert.match(await p.textContent('[data-seat=hr]'), /Must choose its own PIN/);
  await p.click('#se-pin'); await p.fill('#cp-old', g.pins.admin); await p.fill('#cp-1', '605182'); await p.fill('#cp-2', '605182'); await a.save(/new PIN is saved/); await p.click('#lock'); await signIn(p, g, 'admin', '605182'); await open(p); await a.end();
});

test('R-AD-07, SHR-14, ADM-16 to ADM-18, R-AC-13 audit log: filters, check, CSV and Admin backup without secrets', async () => {
  const a = await admin(), { p, g } = a; await a.go('audit'); await p.waitForSelector('#au-list tr[data-i]');
  await p.fill('#au-user', 'gate.desk'); await p.click('#au-form [type=submit]'); await p.waitForFunction(() => { const r = [...document.querySelectorAll('#au-list tr[data-i]')]; return r.length && r.every(x => /gate\.desk/.test(x.textContent)); });
  const [f] = await Promise.all([p.waitForEvent('download'), p.click('#au-csv')]), csv = readFileSync(await f.path(), 'utf8'); assert.match(csv, /gate\.desk/); assert.doesNotMatch(csv, /store\.desk/);
  const said = re => p.waitForFunction(r => new RegExp(r).test(document.querySelector('#au-msg').textContent), re.source);
  await p.click('#au-check'); await said(/log is complete/); const [b] = await Promise.all([p.waitForEvent('download'), p.click('#au-json')]), json = readFileSync(await b.path(), 'utf8'); assert.ok(JSON.parse(json).tables.Audit_Log.length > 5); for (const s of g.table('Seats')) assert.ok(!json.includes(s.pinHash) && !json.includes(s.salt));
  const sh = g.sheet('admin', 'Audit_Log'); sh.cells[4][6] = 'changed by hand'; await p.click('#au-check'); await said(/broken at row/); await a.end();
});

test('NEW-29, ST-14 a tool pass of Store leaves on a challan that Admin makes, and a loan comes back in parts', async () => {
  const a = await admin({}, g => seed(g, 'store', HELMET, ['Tool_Passes', { itemId: 'SP-001', qty: 4, issuedTo: 'Sample Works', due: day(9) }], ['Loans', { itemId: 'SP-001', qty: 3, empId: 'BHLS-OR-D-001' }])), { p, g } = a, id = last(g, 'Tool_Passes').passId; await a.go('challan'); await p.selectOption('#ch-pass', id); assert.equal(await p.inputValue('#ch-receiver-name'), 'Sample Works'); assert.equal(await p.inputValue('[name=expectedBack]'), day(9));
  await p.fill('#ch-sender-name', 'Sample Sender'); await a.says(() => p.click('#ch-form [type=submit]'), /challan was saved/); assert.deepEqual([last(g, 'Challans').passId, last(g, 'Challan_Items').itemCode, last(g, 'Challan_Items').qty], [id, 'SP-001', 4]); assert.deepEqual([last(g, 'Tool_Passes').status, last(g, 'Tool_Passes').challanNo], ['Out', last(g, 'Challans').ref]); await p.waitForFunction(() => document.querySelector('#ch-pass-box').hidden);
  seed(g, 'gate', ['Material_Inward', { date: day(0), party: 'Sample Works', itemCode: 'SP-001', description: 'SP-001 Test helmet', qty: 4, unit: 'NOS', challan: last(g, 'Challans').ref }]); await p.evaluate(() => window.BALSONS.records.sync()); await a.go('store'); assert.match(await p.innerText('#ga-list'), /[Nn]o|Nothing/); assert.equal(last(g, 'Tool_Passes').status, 'Returned');
  await W.step(a.row('#st-moves', 'On loan'), 'text="Return"'); await p.fill('#w-qty', '1'); await p.selectOption('#w-condition', 'Good'); await a.save(/return was saved/); assert.deepEqual([last(g, 'Loans').back, last(g, 'Loans').status, stock(g, 'SP-001')], [1, 'Open', 14]); await a.go('dossier'); await p.fill('#do-find', 'BHLS-OR-D-001'); assert.match(await p.innerText('#do-list'), /2 tools not returned/); await a.end();
});

test('ADM-03, ADM-09, ADM-12, ADM-13, NEW-36 system: idle time, backup, connection, sync and reload', async () => {
  const a = await admin(), { p, g } = a, said = re => p.waitForFunction(r => new RegExp(r).test(document.querySelector('#sy-msg').textContent), re.source); await a.go('system'); await p.waitForSelector('#sy-health table');
  await p.fill('#sy-min', '1'); await p.click('#sy-idle [type=submit]'); await p.waitForFunction(() => /2 to 120/.test(document.querySelector('#sy-idle .bp-msg').textContent)); await p.fill('#sy-min', '30'); await a.says(() => p.click('#sy-idle [type=submit]'), /idle time was saved/); await p.waitForFunction(() => /^(29|30):/.test(document.querySelector('#bp-idle').textContent)); assert.equal(await p.inputValue('#sy-pct'), '70'); await p.fill('#sy-pct', '60'); await a.says(() => p.click('#sy-rent [type=submit]'), /level was saved/); assert.equal(String(g.table('Settings').find(x => x.name === 'rentPercent').value), '60');
  await p.click('#sy-backup'); await said(/5 databases copied/); assert.match(await p.innerText('#sy-health'), /Expense Manager\s+With Admin\s+With Admin\s+\d+/); await p.waitForFunction(() => /Last backup\s*Done/.test(document.querySelector('#sy-health').textContent)); await p.click('#sy-test'); await said(/TEST gateway answered/);
  seed(g, 'store', HELMET); await a.says(() => p.click('#sy-sync'), /Up to date/); assert.equal(await p.evaluate(() => window.BALSONS.records.list('Tools').length), 3); await a.says(() => p.click('#sy-reload'), /loaded again/); assert.equal(await p.evaluate(() => window.BALSONS.records.list('Tools').length), 3); await a.end();
});

test('R-AD-03, DOS-02 to DOS-06, NEW-37 search, combined list, filters, detail, print and Expiry Radar', async () => {
  const a = await admin({}, g => seed(g, 'gate', ['Vehicles', { vehicle: 'OD02ZT4455', timeIn: new Date().toISOString() }])), { p, g } = a;
  await p.fill('#find', 'BHLS-OR-D-001'); await p.waitForSelector('#hits button'); assert.match(await p.textContent('#hits button >> nth=0'), /BHLS-OR-D-001/); await p.fill('#find', 'zt4455'); await p.waitForFunction(() => /Vehicle/.test(document.querySelector('#hits').textContent)); await p.keyboard.press('Escape'); assert.ok(await p.isHidden('#hits'));
  await a.go('dossier'); const count = k => p.textContent(`#do-chips [data-k="${k}"] b`); assert.equal(await count('all'), String(4 + 1 + 2 + 0 + 6)); assert.equal(await count('tbd'), '1');
  await p.click('#do-chips [data-k=tbd]'); const tbd = await p.innerText('#do-list'); assert.match(tbd, /SAMPLE-002[^]*TBD/); assert.doesNotMatch(tbd, /No stock/); await p.click('#do-chips [data-k=Employees]'); await W.step(a.row('#do-list', 'BHLS-OR-D-001'), 'button'); await p.waitForSelector('#do-print');
  const n = () => g.table('Audit_Log').filter(x => /PRIVATE/.test(x.action)).length, had = n(); await p.click('#do-reveal'); await p.waitForFunction(() => !document.querySelector('#do-reveal')); assert.equal(n(), had + 1); await p.click('#do-print'); assert.match(await a.paper(), /360° DOSSIER[^]*Reference DOS-BHLS-OR-D-001Printed|360° DOSSIER[^]*Reference DOS-BHLS-OR-D-001\s+Printed/i);
  const [f] = await Promise.all([p.waitForEvent('download'), p.click('#do-csv')]); assert.match(readFileSync(await f.path(), 'utf8'), /BHLS-OR-D-001/);
  await a.go('radar'); assert.match(await p.innerText('#ra-list'), /Expired/); const all = await p.locator('#ra-list tr[data-i]').count(); await p.selectOption('#ra-group', 'expired'); assert.ok(await p.locator('#ra-list tr[data-i]').count() < all); await a.says(() => p.click('#ra-mail'), /digest was sent/); assert.equal(g.mails.length, 1); await a.end();
});

test('Before the Google script is updated, the Admin Portal says so and still opens', async () => {
  const a = await admin({}, g => g.run("D.VERSION = '2027.2';")), { p } = a; assert.match(await p.innerText('#old'), /Google script is older than this page/); for (const v of VIEWS) await a.go(v);
  // after the update a reload is enough, without a new sign-in
  const newest = await p.evaluate(() => window.BALSONS_DICTIONARY.VERSION); a.g.run(`D.VERSION = '${newest}';`); await p.reload(); await p.waitForSelector('#bp-bar'); await p.waitForFunction(() => document.querySelector('#old').hidden && window.BALSONS.session.me().config.gateway === window.BALSONS_DICTIONARY.VERSION); await a.end();
});

test('R-SH-11 tag-like text stays text on every screen and on paper', async () => {
  const bad = '<img src=x onerror=window.bad=1>', a = await admin({}, g => { seed(g, 'admin', ['Employees', { category: 'Daily', name: bad, trade: bad, dept: bad }], ['Tools', { category: 'Safety & PPE', name: bad, uom: 'NOS', qty: 1, bin: bad }]); seed(g, 'gate', ['Material_Inward', { date: day(0), party: bad, description: bad, qty: 1, unit: 'NOS' }], ['Visitors', { name: bad, host: bad, timeIn: new Date().toISOString() }], ['Agency_Drafts', { agency: bad }]); }), { p } = a;
  for (const v of VIEWS) { await a.go(v); await p.waitForTimeout(80); } await a.go('gate'); for (const t of ['visitors', 'contractors']) await p.click(`[data-tab=${t}]`);
  await p.click('#gt-report'); assert.ok((await a.paper()).includes('onerror')); await p.fill('#find', 'onerror'); await p.waitForSelector('#hits button'); await p.click('#hits button'); await p.waitForSelector('#do-print'); await p.click('#do-print'); await a.paper();
  assert.equal(await p.evaluate(() => window.bad), undefined); await a.end();
});

test('R-OF-01, R-SH-03 Admin works offline: linked entries wait, show it, and arrive in order', async () => {
  const a = await admin(), { d, g } = a; let p = a.p; await p.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true)); await p.waitForFunction(async () => (await caches.keys()).length > 0); await p.close(); await d.net(false);
  p = await d.page(); p.setDefaultTimeout(8000); await signIn(p, g, 'admin'); await open(p); const go = async v => { await p.evaluate(x => { location.hash = x; }, v); await p.waitForSelector('#v-' + v); };
  for (const v of VIEWS) await go(v); await go('hr'); await p.fill('#hr-form [name=name]', 'Offline Example'); await p.click('#hr-form [type=submit]'); await p.waitForFunction(() => /waiting to send/.test((document.querySelector('#bp-toast') || {}).textContent)); await p.waitForFunction(() => /No number yet[^]*Waiting to send[^]*Offline Example/.test(document.querySelector('#hr-list').innerText));
  await go('challan'); await p.fill('.ad-line [data-d]', 'Offline rope'); await p.fill('.ad-line [data-q]', '2'); await p.click('#ch-form [type=submit]'); await p.waitForFunction(() => window.BALSONS.records.status().waiting === 5);
  await d.net(true); await p.evaluate(() => window.BALSONS.ui.reconnect()); await p.fill('#re-pin', g.pins.admin); await p.click('.bp-win [type=submit]'); await p.waitForFunction(() => window.BALSONS.records.status().waiting === 0);
  assert.equal(last(g, 'Employees').name, 'Offline Example'); assert.deepEqual(g.table('Compliance').slice(-2).map(c => c.empId), ['BHLS-OR-M-002', 'BHLS-OR-M-002']); assert.equal(last(g, 'Challan_Items').ref, last(g, 'Challans').ref); await a.end();
});

for (const width of [360, 768]) test(`R-NF-08 at ${width} pixels every screen fits, and buttons are large enough`, async () => {
  const a = await admin({ viewport: { width, height: 740 }, isMobile: true, hasTouch: true }, g => seed(g, 'gate', ['Challans', { date: day(0), type: 'Returnable', expectedBack: day(3) }], ['Material_Inward', { date: day(0), party: 'Vendor', description: 'A long description of an item that came in', qty: 1, unit: 'NOS' }])), { p } = a;
  for (const v of VIEWS) {
    await a.go(v); await p.waitForTimeout(150); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= width, v + ' is too wide');
    if (width < 700) assert.deepEqual(await p.$$eval('#main button, #main input:not([type=checkbox]), #main select, .ad-tabs button, .ad-top button, .ad-top a', x => x.filter(e => e.offsetParent && e.getBoundingClientRect().height - 2 * (e.classList.contains('hr-q') ? parseFloat(getComputedStyle(e, '::after').top) : 0) < 43.5).map(e => e.id || e.className || e.textContent)), [], v);
  }
  if (width < 1100) await p.click('#tabs [data-v="!menu"]'); await p.click('.ad-menu >> text="Store"'); await p.waitForSelector('#v-store'); if (width < 700) { await p.click('#tabs [data-v=radar]'); await p.waitForSelector('#v-radar'); } await a.end();
});
});
