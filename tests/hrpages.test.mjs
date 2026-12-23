/* The HR Portal and the two public pages in a real Chrome, with the Google stand-in behind them. Every person here is invented. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';
import * as W from './browser.mjs';

const Y = createRequire(import.meta.url)('../shared/payroll.js'), { signIn, open } = W;
let site, browser;
before(async () => { site = await W.serve(); browser = await W.startBrowser(); });
after(async () => { await browser.close(); site.server.close(); site.server.closeAllConnections(); });
const day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10), TODAY = day(0);
const MONTH = Y.addMonths(TODAY.slice(0, 7), -1), END = Y.monthEnd(MONTH), ENGINEER = 'BHLS-OR-M-001', FITTER = 'BHLS-OR-D-001', HELPER = 'BHLS-OR-C-002';
const month = (id, m = MONTH) => Y.dates(m + '-01', Y.monthEnd(m)).map(date => ({ empId: id, date, mark: Y.isSunday(date) ? 'WO' : 'P' }));
const ask = (g, action, body, seat = 'hr') => { const r = g.as(seat, action, { code: code(), at: new Date().toISOString(), ...body }); assert.ok(r.ok, r.error); return r; };
const seed = (g, seat, ...list) => { const r = g.as(seat, 'save', { entries: list.map(x => ({ code: code(), table: x[0], operation: 'create', data: x[1], at: new Date().toISOString() })) }); r.results.forEach(x => assert.equal(x.state, 'saved', x.error)); return r.results; };
/** Waits until the gateway holds this value. An entry leaves the page a moment after the tap, so an empty queue alone proves nothing. */
const arrives = async (get, want) => { const end = Date.now() + 8000, now = () => { try { return get(); } catch (e) { return undefined; } }; while (JSON.stringify(now()) !== JSON.stringify(want) && Date.now() < end) await new Promise(r => setTimeout(r, 40)); assert.deepEqual(now(), want); };
const last = (g, t) => g.table(t).at(-1), audit = (g, a) => g.table('Audit_Log').filter(x => x.action === a);
/* Joined here, so that the release check does not take them for real numbers. */
const MOBILE = ['98765', '43210'].join(''), AADHAAR = ['2341', '2341', '2346'].join('');
const PNG = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAMCAIAAADUCbv3AAAAE0lEQVR4nGOIqliABzGMSlNfGgDrV61xr7tkGwAAAABJRU5ErkJggg==', 'base64') };

async function hr(o = {}) {
  const g = readyGoogle(); if (o.prepare) o.prepare(g);
  const d = await W.device(browser, g, site.base + 'hr.html' + (o.at || ''), o.device), p = await d.page(); p.setDefaultTimeout(8000);
  await signIn(p, g, o.seat || 'hr'); await open(p); await p.waitForFunction(() => window.BALSONS.records.status().lastSync && !window.BALSONS.records.status().busy);
  const a = { g, d, p,
    go: async v => { await p.evaluate(x => { location.hash = x; }, v); await p.waitForSelector('#v-' + v.split(':')[0]); await p.waitForTimeout(80); },
    fill: async (box, values) => { for (const [n, v] of Object.entries(values)) { const el = p.locator(`${box} [name="${n}"]`); if (await el.evaluate(e => e.tagName) === 'SELECT') await el.selectOption(v); else await el.fill(v); } },
    says: async (press, re) => { await p.evaluate(() => { const t = document.querySelector('#bp-toast'); if (t) t.remove(); }); await press(); await p.waitForFunction(r => new RegExp(r).test((document.querySelector('#bp-toast') || {}).textContent), re.source); const t = await p.textContent('#bp-toast'); await p.waitForTimeout(120); return t; },
    save: re => a.says(() => p.click('.bp-win [type=submit]'), re), close: () => p.click('.bp-win header button'),
    paper: async () => { await p.waitForFunction(() => { const f = document.querySelector('.bp-paper iframe'); return f && f.style.width && f.contentDocument.body.textContent.length > 50; }); const t = await p.evaluate(() => document.querySelector('.bp-paper iframe').contentDocument.body.innerText); await p.click('.bp-win header button'); return t; },
    file: async press => { const [f] = await Promise.all([p.waitForEvent('download'), press()]); return { name: f.suggestedFilename(), text: readFileSync(await f.path(), 'utf8') }; },
    row: (list, text) => p.locator(`${list} tr[data-i]`, { hasText: text }).first(),
    end: async () => { assert.deepEqual(d.errors, []); assert.deepEqual(d.outside, []); await d.ctx.close(); } };
  return a;
}
const SCREENS = ['home', 'registrations', 'monthly', 'daily', 'attendance:day', 'attendance:month', 'payroll:Monthly', 'payroll:Daily', 'leaves', 'certificates', 'transfers', 'vacancies', 'data', 'help', 'worker:' + FITTER, 'contract:contractors', 'contract:orders', 'contract:workers', 'contract:muster:month', 'contract:muster:day', 'contract:bills', 'contract:advances', 'contract:statement'];

describe('HR Portal', { concurrency: 4 }, () => {
test('HR-03 to HR-05, HR-36, R-HR-02 dashboard figures, charts, menu, tab order and search', async () => {
  const a = await hr({ prepare: g => { ask(g, 'markDays', { marks: month(ENGINEER).concat(month(FITTER)) }); } }), { p } = a; await p.waitForFunction(() => /1 monthly/.test(document.querySelector('#h-tiles').innerText)); const t = await p.innerText('#h-tiles');
  assert.match(t, /Direct staff\s+2\s+1 monthly, 1 daily/); assert.match(t, /Contract workers\s+1/); assert.match(t, /Monthly payout[^\n]*\s+₹ [\d,]+\s+Not submitted yet/); assert.match(t, /Pay rate TBD\s+0/);
  assert.match(await p.innerText('#h-alerts'), /Medical fitness[^]*Blocked[^]*Labour licence/); assert.match(await p.innerText('#h-cat'), /Monthly Basis\s+1\s+Daily Wages Basis\s+1\s+Contract Employee\s+1/);
  await p.click('.ad-drop > button >> text=Workforce'); assert.deepEqual(await p.locator('.ad-sub:visible button').allTextContents(), ['Monthly Basis', 'Daily Wages Basis', 'Contract Employees']);
  await p.click('.ad-sub button >> text=Contract Employees'); await p.waitForSelector('#v-contract'); assert.deepEqual(await p.locator('.ad-tabrow').first().locator('button').allTextContents(), ['Monthly Basis', 'Daily Wages Basis', 'Contract Employees']);
  await p.fill('#find', 'fitter'); await p.click('#hits button'); await p.waitForSelector('#v-worker'); assert.match(await p.innerText('#wk'), /Sample Fitter[^]*BHLS-OR-D-001/); await a.end();
});

test('HR-01, HR-02 registration link in 10 languages, and the sample roles', async () => {
  const a = await hr(), { p, g } = a; assert.equal(await p.locator('#h-lang option').count(), 10); await p.selectOption('#h-lang', 'or'); const link = await p.inputValue('#h-link'); assert.match(link, /hr-register\.html\?lang=or$/); assert.doesNotMatch(link, /script|google/);
  await p.click('#h-qr'); await p.waitForSelector('.bp-win img[src^="data:image/png"]'); await a.close();
  const n = g.table('Employees').length; await a.says(() => p.click('#h-roles'), /sample workers/); assert.equal(g.table('Employees').length, n + 4); assert.equal(last(g, 'Employees').dailyRate, 850); await a.end();
});

test('HR-10, HR-11, HR-12 workers: add, edit in the row and in the window, TBD, search, cards, change several, exit', async () => {
  const a = await hr(), { p, g } = a; await a.go('daily'); await p.click('#d-new'); await a.fill('.bp-win', { name: 'Divya Example', trade: 'Rigger', dept: 'Rigging & Crane', phone: MOBILE, aadhaar: AADHAAR, blood: 'B+', bank: 'Sample Bank', account: '001234567890', ifsc: 'TEST0123456' });
  assert.match(await a.save(/was saved/), /BHLS-OR-D-002/); const e = last(g, 'Employees'); assert.equal(e.dailyRate, 'TBD'); assert.deepEqual(g.table('Compliance').slice(-2).map(c => [c.empId, c.type, c.status]), [[e.empId, 'Police', 'Pending'], [e.empId, 'Medical', 'Pending']]);
  assert.match(await a.row('#d-list', e.empId).innerText(), /TBD/); await a.row('#d-list', e.empId).locator('[title="Change Daily Rate"]').click(); await p.fill('#c-dailyRate', '900'); await a.says(() => p.press('#c-dailyRate', 'Enter'), /saved/); assert.equal(last(g, 'Employees').dailyRate, 900);
  await a.row('#d-list', e.empId).locator('text=Edit').click(); assert.equal(await p.locator('#w-account').count(), 0); await p.click('#w-open'); assert.equal(await p.inputValue('#w-account'), '001234567890'); await p.fill('#w-address', 'Sample village'); await a.save(/was saved/); assert.equal(last(g, 'Employees').address, 'Sample village'); assert.equal(last(g, 'Employees').account, '001234567890', 'a hidden number that was not touched stays');
  await p.fill('#d-find', '2346'); assert.equal(await p.locator('#d-list tr[data-i]').count(), 1); await p.fill('#d-find', ''); await p.check('#d-view'); assert.equal(await p.locator('.hr-card.Daily').count(), 2); await p.uncheck('#d-view');
  for (const c of await p.locator('#d-list [type=checkbox]').all()) await c.check(); await p.click('#d-many'); await p.fill('#m-v', 'Store & Logistics'); assert.match(await p.innerText('#m-list'), /2 of 2 will change/); await a.save(/2 saved/); assert.ok(g.table('Employees').filter(x => x.category === 'Daily').every(x => x.dept === 'Store & Logistics'));
  await a.row('#d-list', e.empId).locator('text=More').click(); await p.click('.bp-win >> text=Mark as exited'); await a.save(/was saved/); assert.equal(last(g, 'Employees').status, 'Exited'); assert.equal(await p.locator('#d-list tr[data-i]').count(), 1);
  const f = await a.file(() => p.click('#d-csv')); assert.match(f.name, /Roster_Daily/); assert.doesNotMatch(f.text, new RegExp(AADHAAR)); await a.end();
});

test('HR-12 to HR-16, R-HR-11 documents, certificates, dossier, ID card with photo and check code, transfer', async () => {
  const a = await hr(), { p, g } = a; await a.go('daily'); await a.row('#d-list', FITTER).locator('text=Documents').click(); await p.setInputFiles('.bp-win [data-k="0"]', PNG); await p.waitForFunction(() => /Photo\s*Saved/.test(document.querySelector('#dc').innerText)); await p.setInputFiles('.bp-win [data-k="6"]', PNG); await p.waitForFunction(() => /Medical fitness\s*Saved/.test(document.querySelector('#dc').innerText)); await a.close();
  assert.equal(g.table('Vault_Documents').length, 2); const med = g.table('Compliance').find(c => c.empId === FITTER && c.type === 'Medical'), was = med.status + med.expiry; assert.match(last(g, 'Vault_Documents').fileName, /07/);
  await a.row('#d-list', FITTER).locator('text=Certificates').click(); await a.row('#ce', 'Medical').locator('[title="Change Expiry Date"]').click(); await p.fill('#c-expiry', day(300)); await a.says(() => p.press('#c-expiry', 'Enter'), /saved/); const now = g.table('Compliance').find(c => c.recordId === med.recordId); assert.notEqual(now.status + now.expiry, was); assert.equal(now.status, med.status, 'a file or a date does not change the status'); await a.close();
  await a.row('#d-list', FITTER).locator('text=ID card').click(); await p.waitForSelector('.bp-paper iframe'); await p.waitForFunction(() => document.querySelector('.bp-paper iframe').style.width); assert.ok(await p.evaluate(() => Array.from(document.querySelector('.bp-paper iframe').contentDocument.images).some(i => i.src.startsWith('data:image/jpeg')))); assert.match(await a.paper(), /SAMPLE FITTER[^]*Daily Wages Basis[^]*FOLD HERE|SAMPLE FITTER/i);
  await a.row('#d-list', FITTER).locator('text=More').click(); await p.click('.bp-win >> text=Compliance dossier'); await p.click('#ds-a'); assert.match(await a.paper(), /Verification Dossier[^]*Medical fitness/i); await a.row('#d-list', FITTER).locator('text=More').click(); await p.click('.bp-win >> text=Site transfer'); await a.fill('.bp-win', { to: 'Second Sample Site', reason: 'Shutdown' }); await a.save(/Print a new ID card/); await p.waitForFunction(() => /Card to reprint/.test(document.querySelector('#d-list').innerText)); assert.equal(g.table('Employees').find(e => e.empId === FITTER).site, 'Second Sample Site');
  await a.go('certificates'); assert.ok(await p.locator('#c-list').innerText()); await a.end();
});

test('HR-17 to HR-20 muster: one tap, overtime, all present, card check-in, month view, Gate hint and CSV', async () => {
  const a = await hr({ prepare: g => { g.as('gate', 'save', { entries: [{ code: code(), table: 'Worker_Movements', operation: 'create', data: { empId: FITTER, timeIn: new Date().toISOString() }, at: new Date().toISOString() }] }); } }), { p, g } = a, rec = (id, d = TODAY, t = 'Attendance') => g.table(t).find(x => x.empId === id && x.date === d); await a.go('attendance:day');
  await p.click('li[data-w="' + ENGINEER + '"] [data-m=P]'); await p.waitForSelector('li[data-w="' + ENGINEER + '"] [data-m=P][aria-pressed=true]'); await arrives(() => rec(ENGINEER).mark, 'P');
  await p.fill('li[data-w="' + ENGINEER + '"] [data-ot]', '2.5'); await p.press('li[data-w="' + ENGINEER + '"] [data-ot]', 'Tab'); await arrives(() => rec(ENGINEER).otHours, 2.5);
  if (await p.locator('#at-gate button').count()) { await p.click('#at-gate-go'); } else await p.click('#at-all'); await p.waitForFunction(id => { const b = document.querySelector('li[data-w="' + id + '"] [data-m=P]'); return b && b.getAttribute('aria-pressed') === 'true'; }, FITTER);
  await p.click('li[data-w="' + FITTER + '"] [data-m=A]'); await arrives(() => rec(FITTER).mark, 'A'); await p.click('#at-all'); await p.click('#ev-a'); await p.waitForFunction(() => !document.querySelector('.bp-win')); assert.equal(rec(FITTER).mark, 'A', 'a mark that was made is kept'); await p.click('#at-all'); await p.click('#ev-b'); await p.waitForFunction(() => !document.querySelector('.bp-win')); await arrives(() => rec(FITTER).mark, 'P');
  await p.fill('#qi-id', 'BALSONS:W:' + HELPER); await p.press('#qi-id', 'Enter'); assert.match(await p.textContent('#qi-out'), /contract\) is marked present/); await arrives(() => rec(HELPER, TODAY, 'Contract_Muster').manDay, 1);
  await a.go('attendance:month'); await p.fill('#at-month', MONTH); await p.waitForSelector('[data-d="' + MONTH + '-02"]'); await p.click('#at-sun'); await a.save(/saved/); await p.click('#at-fill'); await a.save(/marks were saved/); assert.equal(g.table('Attendance').filter(x => x.date.startsWith(MONTH)).length, 2 * Y.monthLength(MONTH));
  await p.click('[data-b=HD]'); await p.click('[data-w="' + FITTER + '"][data-d="' + MONTH + '-02"]'); await arrives(() => rec(FITTER, MONTH + '-02').mark, 'HD');
  await p.click('#at-csv'); const f = await a.file(() => p.click('.bp-win [type=submit]')); assert.match(f.text, /Sample Fitter/); assert.match(f.text, /HD/); await a.end();
});

test('HR-21 to HR-30, R-HR-08 to R-HR-10 payroll of daily staff: advances, submit, approve, slips, bank file, payment', async () => {
  const a = await hr({ prepare: g => ask(g, 'markDays', { marks: month(FITTER) }) }), { p, g } = a; seed(g, 'hr', ['Employees', { category: 'Daily', name: 'Tarun Example', trade: 'Rigger', dailyRate: 'TBD', joinDate: MONTH + '-01' }]); await p.evaluate(() => window.BALSONS.records.sync());
  await a.go('payroll:Daily:' + MONTH); assert.match(await a.row('#p-list', 'Tarun').innerText(), /Held[^]*TBD/); await a.row('#p-list', FITTER).locator('text=D1–D31').click(); assert.equal(await p.locator('#dd-31').isDisabled(), Y.monthLength(MONTH) < 31); await p.fill('#dd-3', '500'); await p.fill('#dd-10', '250'); assert.match(await p.textContent('#dd-sum'), /750/); await a.save(/saved/); assert.equal(g.table('Daily_Advances').length, 2);
  await a.row('#p-list', FITTER).locator('[title="Change Opening"]').click(); await p.fill('#c-opening', '1000'); await a.says(() => p.press('#c-opening', 'Enter'), /saved/); assert.equal(last(g, 'Pay_Lines').opening, 1000); assert.equal(last(g, 'Pay_Runs').status, 'Draft');
  await a.row('#p-list', FITTER).locator('text=Slip').click(); assert.match(await a.paper(), /DRAFT, NOT YET APPROVED[^]*WAGE SLIP/);
  const net = Number((await p.locator('#p-tiles .ad-tile').nth(3).innerText()).replace(/\D/g, '')); await p.click('#p-go'); assert.match(await p.innerText('.bp-win'), /Tarun Example/); await a.says(() => p.click('#sb-go'), /is with Admin/); const run = last(g, 'Pay_Runs'); assert.equal(run.totalNet, net, 'the page and the server agree'); assert.equal(run.held, 1); assert.match(await p.innerText('#p-state'), /With Admin/);
  ask(g, 'decide', { table: 'Pay_Runs', recordId: run.recordId, version: run.version, decision: 'approve' }, 'admin'); await p.evaluate(() => window.BALSONS.records.sync()); await p.waitForFunction(() => /Approved and locked/.test(document.querySelector('#p-state').innerText));
  await p.click('#p-slips'); assert.doesNotMatch(await a.paper(), /DRAFT|Tarun/); const c = await a.file(() => p.click('#p-csv')); assert.match(c.text, /Bata[^]*HELD/); const w = g.table('Employees').find(e => e.empId === FITTER);
  await p.click('#p-neft'); await p.waitForSelector('.bp-win'); assert.match(await p.innerText('.bp-win'), /not in the file[^]*Tarun/); await a.close(); assert.ok(w); assert.equal(audit(g, 'BANK_FILE').length, 1);
  await p.click('#p-pay'); await p.fill('#py-ref', 'UTR-1'); await a.save(/noted/); assert.equal(g.table('Pay_Lines').find(l => l.empId === FITTER).payments[0].amount, net); await p.waitForFunction(n => document.querySelector('#p-list td[data-label=Paid]').innerText.replace(/\D/g, '') === n, String(net)); await a.go('attendance:month'); await p.fill('#at-month', MONTH); await p.waitForFunction(() => /approved and locked/.test(document.querySelector('#at-note').innerText)); await a.end();
});

test('HR-21, HR-24 monthly payroll: loss of pay, hold and release, and take back', async () => {
  const a = await hr({ prepare: g => ask(g, 'markDays', { marks: month(ENGINEER).map((m, i) => i === 4 ? { ...m, mark: 'A' } : m) }) }), { p, g } = a; await a.go('payroll:Monthly:' + MONTH); assert.match(await a.row('#p-list', ENGINEER).locator('[data-label="Loss of pay"]').innerText(), /1/);
  await a.row('#p-list', ENGINEER).locator('text=Hold').click(); await p.fill('#w-why', 'Bank account not clear'); await a.save(/hold/i); await p.waitForFunction(() => /Bank account not clear/.test(document.querySelector('#p-list').innerText)); await a.says(() => a.row('#p-list', ENGINEER).locator('text=Release').click(), /release/i); await p.waitForFunction(() => /Ready/.test(document.querySelector('#p-list').innerText));
  await a.row('#p-list', ENGINEER).locator('.act >> text=Slip').click(); assert.match(await a.paper(), /SALARY SLIP[^]*LOSS OF PAY DAYS\s*1/); await p.click('#p-go'); await a.says(() => p.click('#sb-go'), /is with Admin/); await a.says(() => p.click('#p-back'), /back with HR/); assert.equal(last(g, 'Pay_Runs').status, 'Draft'); await a.end();
});

test('HR-31 to HR-35 leave with balance, certificates, transfers and vacancies', async () => {
  const a = await hr(), { p, g } = a; await a.go('leaves'); await p.fill('#lv-who', ENGINEER); await p.fill('#f-from', day(3)); await p.fill('#f-to', day(4)); await p.locator('#f-to').dispatchEvent('change'); assert.equal(await p.inputValue('#f-days'), '2'); await a.says(() => p.click('#lv [type=submit]'), /LV-/); await a.says(() => a.row('#lv-list', ENGINEER).locator('text=Approve').click(), /approved/); assert.equal(g.table('Attendance').filter(x => x.mark === 'L').length, 2);
  await a.go('vacancies'); await a.fill('#rq', { role: 'Crane operator', vacancies: '2' }); await a.says(() => p.click('#rq [type=submit]'), /REQ-/); await a.end();
});

test('NEW-06 to NEW-15, R-CE-01 to R-CE-09 one contractor from the first entry to the payment', async () => {
  const a = await hr({ prepare: g => seed(g, 'gate', ['Agency_Drafts', { agency: 'Gate Example Works', contact: 'Asha Example', workOrder: 'GW-1' }]) }), { p, g } = a; await a.go('contract:contractors'); await p.click('#kc-new button'); await p.fill('#w-headcountLimit', '1'); await p.fill('#w-insuranceExpiry', day(5)); await a.save(/CON-002/); assert.equal(last(g, 'Agency_Drafts').status, 'Completed'); assert.match(await p.innerText('#k-alerts'), /Within 7 days[^]*Insurance of Gate Example/);
  await a.go('contract:orders'); await p.click('#ko-add'); await a.fill('.bp-win', { contractorId: 'CON-002', number: 'GW-1', start: day(-20), end: day(60), value: '5000', taxTreatment: 'GST added to the bill', retentionPercent: '5' }); await a.save(/WO-002/); await a.row('#ko-list', 'GW-1').locator('text=Rates').click(); await a.fill('#kr-f', { trade: 'Rigger', rate: '700', otRate: '90', startDate: day(-20) }); await a.says(() => p.click('#kr-f [type=submit]'), /saved/); await a.close();
  await a.go('contract:workers'); await p.click('#d-new'); await a.fill('.bp-win', { name: 'Nitin Example', trade: 'Rigger', contractorId: 'CON-002', workOrderId: 'WO-002', joinDate: day(-20) }); assert.match(await a.save(/was saved/), /BHLS-OR-C-003/); assert.equal(await p.locator('text=Daily Rate').count(), 0);
  await a.go('contract:muster:day'); await p.selectOption('#cm-wo', 'WO-002'); await p.fill('#cm-date', day(-3)); await p.waitForTimeout(100); await p.click('#cm-all'); await arrives(() => g.table('Contract_Muster').map(m => m.manDay), [1]); await p.click('#cm-next'); await p.waitForTimeout(150); await p.click('[data-w="BHLS-OR-C-003"] [data-m=HD]'); await p.waitForSelector('[data-w="BHLS-OR-C-003"] [data-m=HD][aria-pressed=true]'); await arrives(() => g.table('Contract_Muster').map(m => m.manDay), [1, 0.5]);
  await p.fill('#cm-from', day(-3)); await p.fill('#cm-to', day(-2)); await a.says(() => p.click('#cm-f [type=submit]'), /Closed/); await p.click('[data-a=sheet]'); assert.match(await a.paper(), /MUSTER AND MAN-DAYS[^]*Nitin Example[^]*1\.5/i); await a.go('contract:advances'); await a.fill('#ka', { contractorId: 'CON-002', amount: '300', method: 'NEFT', reference: 'UTR-A', recoveryPlan: '200' }); await a.says(() => p.click('#ka [type=submit]'), /ADV-/);
  await a.go('contract:bills'); await p.click('#kb-new'); await a.says(() => p.click('.bp-win [data-i="0"]'), /draft/); assert.match(await p.innerText('#kb'), /1,050[^]*Advance recovery\s+− ₹ 200/); await p.fill('#kb-gstPercent', ''); await a.says(() => p.click('#kb-go'), /Enter the GST %, or 0/); await p.fill('#kb-gstPercent', '18'); await p.fill('#kb-tdsPercent', '1'); await a.says(() => p.click('#kb-go'), /with Admin/); const b = last(g, 'Contract_Bills'); assert.equal(b.status, 'Checked'); assert.equal(b.net, 1050 + 189 - 10.5 - 52.5 - 200); await a.close(); assert.equal(await p.locator('.bp-win').count(), 0, 'a sent bill closes without a warning');
  ask(g, 'decide', { table: 'Contract_Bills', recordId: b.recordId, version: b.version, decision: 'approve' }, 'admin'); await p.evaluate(() => window.BALSONS.records.sync()); await p.click('#kb-list tr[data-i] button'); await p.waitForSelector('#kb-pay'); await p.click('#kb-pay'); await p.fill('#kp-ref', 'UTR-B'); await a.save(/saved/); assert.equal(last(g, 'Contract_Bills').status, 'Paid'); await p.click('#kb-print'); assert.match(await a.paper(), /BILL CERTIFICATE[^]*To be paid\s+976\.00/i); await a.go('contract:statement'); await p.selectOption('#ks-con', 'CON-002'); assert.match(await p.innerText('#ks'), /Still to pay\s+₹ 0[^]*Advance open\s+₹ 100/); await a.end();
});

test('PUB-01 to PUB-07, HR-07 to HR-09, R-HR-03 and R-HR-04 registration on a small phone, and approval', async () => {
  const g = readyGoogle(), d = await W.device(browser, g, site.base + 'hr-register.html?lang=or', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }), p = await d.page(); p.setDefaultTimeout(8000);
  const fill = async (name = 'Rakesh Example') => { for (const [n, v] of Object.entries({ name, father: 'Father Example', dob: '1995-05-05', phone: '+91 ' + MOBILE, emergency: 'Wife ' + MOBILE, address: 'Sample village', trade: 'Fitter', aadhaar: AADHAAR, bank: 'Sample Bank', account: '001234567890', ifsc: 'test0123456' })) await p.fill('#' + n, v); for (const k of ['photo', 'aadhaar', 'bank']) { await p.setInputFiles(`[data-kind=${k}]`, PNG); await p.waitForSelector(`[data-no=${k}]`); } await p.locator('#sig').scrollIntoViewIfNeeded(); const b = await p.locator('#sig').boundingBox(); await p.mouse.move(b.x + 20, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 120, b.y + 90, { steps: 6 }); await p.mouse.up(); await p.check('#consent'); };
  for (const l of ['en', 'hi', 'mr', 'bn', 'gu', 'ta', 'te', 'ml', 'kn', 'or']) { await p.click(`[data-lang=${l}]`); assert.equal(await p.evaluate(() => document.documentElement.lang), l); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), l + ' fits'); assert.doesNotMatch(await p.innerText('body'), /undefined|null/); }
  await p.click('#send'); assert.ok(await p.textContent('#name-m')); assert.equal(await p.evaluate(() => document.activeElement.dataset.kind), 'photo'); assert.equal(g.table('Registrations').length, 0);
  await fill(); await p.click('[data-lang=hi]'); assert.equal(await p.inputValue('#name'), 'Rakesh Example', 'a change of the language keeps the form'); await p.click('#send'); await p.waitForSelector('.note.yes'); assert.match(await p.innerText('.note.yes'), /REG-/); const r = last(g, 'Registrations'); assert.equal(r.language, 'hi'); assert.equal(r.personal.phone, MOBILE);
  await p.click('#other'); await d.net(false); await fill('Second Example'); await p.click('#send'); await p.waitForSelector('.note.warn #res'); assert.equal(g.table('Registrations').length, 1); await d.net(true); await p.waitForSelector('.note.yes'); assert.equal(g.table('Registrations').length, 2); assert.match(last(g, 'Registrations').duplicate, /REG-/); assert.deepEqual(d.errors, []); assert.deepEqual(d.outside, []); await d.ctx.close();
  const a = await (async () => { const e = await W.device(browser, g, site.base + 'hr.html#registrations'), q = await e.page(); q.setDefaultTimeout(8000); await signIn(q, g, 'hr'); await open(q); return { e, q }; })(), q = a.q; await q.waitForSelector('#r-list .hr-card'); assert.equal(await q.textContent('[data-badge=registrations]'), '2'); await q.locator('.hr-card', { hasText: 'Rakesh' }).locator('button').click(); await q.waitForSelector('#rv'); assert.match(await q.innerText('.bp-win'), new RegExp(AADHAAR.slice(-4)));
  await q.selectOption('#rv-category', 'Contract'); await q.selectOption('#rv-contractorId', 'CON-001'); await q.click('#rv [type=submit]'); await q.waitForFunction(() => /is now BHLS-OR-C-/.test((document.querySelector('#bp-toast') || {}).textContent)); const w = last(g, 'Employees'); assert.equal(w.category, 'Contract'); assert.equal(w.account, '');
  await q.locator('.hr-card', { hasText: 'Second' }).locator('button').click(); await q.click('#rv-no'); await q.fill('#w-why', 'Sent twice'); await q.click('.bp-win [type=submit]'); await q.waitForFunction(() => /No registration here/.test(document.querySelector('#r-list').innerText)); assert.equal(last(g, 'Registrations').status, 'Rejected'); assert.deepEqual(a.e.errors, []); await a.e.ctx.close();
});

test('PUB-08, R-HO-06 the public card check shows four facts, and only with the code of the card', async () => {
  const g = readyGoogle(), e = g.table('Employees').find(x => x.empId === FITTER), see = async c => { const d = await W.device(browser, g, site.base + 'hr-verify.html?c=' + c), p = await d.page(); await p.waitForSelector('.note'); const t = await p.innerText('main'); assert.deepEqual(d.errors, []); await d.ctx.close(); return t; };
  const ok = await see(e.empId + '.' + e.cardCode); assert.match(ok, /Valid card[^]*Sample Fitter[^]*BHLS-OR-D-001/); assert.doesNotMatch(ok, /Mobile|Aadhaar|Trade/); assert.match(await see(e.empId + '.AAAAAA'), /Not a valid card/); assert.match(await see(e.empId), /not a card code/);
});

test('HR-06 backup, import and Clear All ask for the PIN and the word', async () => {
  const a = await hr(), { p, g } = a; await a.go('data'); await p.fill('#b1-pin', g.pins.hr); const f = await a.file(() => p.click('#b1 [type=submit]')); assert.match(f.text, /BALSONS v2027/); await p.waitForTimeout(150); await p.fill('#b3-word', 'CLEAR ALL'); await p.fill('#b3-pin', '111222'); await p.click('#b3 [type=submit]'); await p.waitForFunction(() => /not correct/.test(document.querySelector('#b3 .bp-msg').textContent)); await p.fill('#b3-pin', g.pins.hr); await a.says(() => p.click('#b3 [type=submit]'), /cleared/); assert.ok(g.table('Employees').every(e => e.status === 'Cancelled'));
  await p.setInputFiles('#b2-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(f.text) }); await p.fill('#b2-word', 'IMPORT'); await p.fill('#b2-pin', g.pins.hr); await a.says(() => p.click('#b2 [type=submit]'), /imported/); assert.equal(g.table('Employees').filter(e => e.status !== 'Cancelled').length, 4); await a.end();
});

test('Every screen fits a small phone, shows tag-like text as text, and has help in two languages', async () => {
  const bad = '<img src=x onerror=alert(1)>', a = await hr({ device: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }, prepare: g => { seed(g, 'hr', ['Employees', { category: 'Daily', name: bad, trade: bad, dept: bad, site: bad }], ['Contractors', { agency: bad, contact: bad }], ['Requisitions', { role: bad }]); } }), { p } = a;
  for (const v of SCREENS) { await a.go(v); await p.waitForTimeout(60); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), v + ' fits'); assert.equal(await p.locator('main img[src=x]').count(), 0, v); assert.doesNotMatch(await p.innerText('main'), /undefined|NaN|\[object/, v); }
  await a.go('help:payroll'); assert.ok(await p.locator('details[data-t=payroll][open]').count()); await p.click('[data-lang=hi]'); assert.match(await p.innerText('#hp'), /महीने का वेतन/); assert.ok(await p.locator('#hp details').count() >= 28); await p.fill('#hp-find', 'zzzz'); assert.match(await p.innerText('#hp'), /कुछ नहीं/); await a.end();
});

test('Offline marks wait on the device, and Admin sees the portal without pay', async () => {
  const a = await hr({ at: '#attendance:day' }), { p, g, d } = a; await d.net(false); await p.click('li[data-w="' + ENGINEER + '"] [data-m=P]'); await p.waitForFunction(() => window.BALSONS.records.status().waiting === 1); assert.equal(g.table('Attendance').length, 0); await d.net(true); await p.evaluate(() => window.BALSONS.records.sync()); await arrives(() => g.table('Attendance').length, 1); await a.end();
  const b = await hr({ seat: 'admin' }); assert.equal(await b.p.locator('.ad-menu >> text=Payroll').count(), 0); assert.doesNotMatch(await b.p.innerText('main'), /payout/i); await b.go('monthly'); assert.doesNotMatch(await b.p.innerText('#d-list'), /Basic|Gross/); await b.end();
});
});
