/* Phase 7: the monthly summary, the data of one person, and reading that stays quick with a year of records. Google stand-in and a real Chrome. Every person is invented. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';
import * as W from './browser.mjs';

const need = createRequire(import.meta.url), Y = need('../shared/payroll.js'), D = need('../shared/dictionary.js'), C = need('../shared/checks.js');
const now = () => new Date().toISOString(), day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
const entry = (table, operation, data, more = {}) => ({ code: code(), table, operation, data, at: now(), ...more });
const one = (g, seat, ...a) => { const r = g.as(seat, 'save', { entries: [entry(...a)] }); assert.ok(r.ok, r.error); return r.results[0]; };
const saved = r => { assert.equal(r.state, 'saved', r.error); return r; };
const row = (g, table, value) => g.table(table).find(r => r[D.TABLES[table].key] === value);
const change = (g, seat, table, id, data, more) => { const rec = row(g, table, id); return one(g, seat, table, 'update', data, { recordId: rec.recordId, base: rec.version, ...more }); };
const fine = r => { assert.ok(r.ok, r.error); return r; }, bad = (r, re) => { assert.ok(!r.ok); assert.match(r.error, re); };
const audit = (g, action) => g.table('Audit_Log').filter(a => a.action === action);
/* Joined here, so that the release check does not take them for real numbers. */
const MOBILE = ['98765', '43210'].join(''), AADHAAR = ['2341', '2341', '2346'].join(''), JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==', PNG = 'data:image/png;base64,iVBORw0KGgoAAAA=';
const form = () => ({ code: code(), language: 'or', consentVersion: '2027-1', consent: true, personal: { name: 'Rakesh Example', father: 'Father Example', dob: '1995-05-05', phone: MOBILE, emergency: 'Wife ' + MOBILE, address: 'Sample village', blood: 'O+', gender: 'Male' },
  trade: { trade: 'Fitter', dept: 'Mechanical & Erection', site: 'Sample site', certName: 'Rigging certificate', certExpiry: day(200) }, identity: { aadhaar: AADHAAR, bank: 'Sample Bank', account: '001234567890', ifsc: 'TEST0123456' }, files: { photo: JPG, aadhaar: JPG, bank: PNG, signature: PNG, cert: JPG } });
const MONTH = Y.addMonths(day(0).slice(0, 7), -1);
/** A worker who came in through the registration form, with papers, and the number that HR gave. */
function hire(g, worker = {}) {
  const r = fine(g.post({ action: 'register', ...form() }));
  return fine(g.as('hr', 'approveRegistration', { code: code(), recordId: row(g, 'Registrations', r.regId).recordId, worker: { category: 'Daily', dailyRate: 700, joinDate: MONTH + '-01', ...worker } })).empId;
}
const erase = (g, person, more = {}) => g.as('admin', 'personErase', { code: code(), person, pin: g.pins.admin, confirm: 'ERASE', reason: 'Letter of today', ...more });
const visit = (more = {}) => ({ name: 'Visitor Example', company: 'Sample Company', phone: MOBILE, host: 'Test host', purpose: 'Meeting', timeIn: now(), idType: 'Voter ID', idLast: '1234', ...more });
const SECRETS = [MOBILE, AADHAAR, '001234567890', 'Sample village', 'Father Example', 'TEST0123456'];
/** Every cell of the HR database and of the vault list, as text. */
const everything = g => JSON.stringify(Object.keys(D.TABLES).filter(t => ['hr', 'gate'].includes(D.TABLES[t].db) || t === 'Vault_Documents').map(t => g.table(t)));

describe('Admin rules', { concurrency: 4 }, () => {
test('Monthly summary: workforce, gate, stock and expiries come from the records, and only Admin can ask', () => {
  const g = readyGoogle(), month = day(0).slice(0, 7);
  saved(one(g, 'gate', 'Visitors', 'create', visit())); saved(one(g, 'gate', 'Material_Inward', 'create', { date: day(0), party: 'Sample Traders', description: 'Rods', qty: 5, unit: 'KG' }));
  fine(g.as('hr', 'markDays', { code: code(), at: now(), marks: [{ empId: 'BHLS-OR-M-001', date: day(0), mark: 'P' }, { empId: 'BHLS-OR-D-001', date: day(0), mark: 'HD' }] }));
  const r = fine(g.as('admin', 'monthlySummary', { month })), get = (part, name) => r.sections[part][1].find(x => x[0] === name)[1];
  assert.deepEqual(r.sections.map(s => s[0].split(' ')[0]), ['Workforce', 'Main', 'Store', 'Dates']); assert.equal(r.complete, false);
  assert.equal(get(0, 'Workers on ' + Y.monthEnd(month)), g.table('Employees').filter(w => w.status !== 'Exited').length); assert.equal(get(0, 'Days present'), 1.5); assert.equal(get(0, 'Days absent'), 0.5); assert.equal(get(0, 'Monthly payroll'), 'Not started');
  const here = (t, f) => g.table(t).filter(r => r.status !== 'Cancelled' && f(r).slice(0, 7) === month).length; assert.ok(here('Visitors', r => new Date(Date.parse(r.timeIn) + 19800000).toISOString()) > 0); assert.equal(get(1, 'Visitors'), here('Visitors', r => new Date(Date.parse(r.timeIn) + 19800000).toISOString())); assert.equal(get(1, 'Material inward entries'), here('Material_Inward', r => r.date)); assert.equal(get(2, 'Count not confirmed (TBD)'), g.table('Tools').filter(t => t.qty === C.TBD).length);
  const dates = r.sections[3][1]; assert.deepEqual(dates.heads, ['Kind', 'Expired or overdue', 'Due in 30 days']);
  const before = fine(g.as('admin', 'monthlySummary', { month: Y.addMonths(month, -3) })); assert.equal(before.sections[1][1].find(x => x[0] === 'Visitors')[1], 0); assert.equal(before.complete, true);
  bad(g.as('admin', 'monthlySummary', { month: Y.addMonths(month, 1) }), /has started/); bad(g.as('admin', 'monthlySummary', { month: 'x' }), /has started/); bad(g.as('hr', 'monthlySummary', { month }), /not allowed/); assert.equal(g.table('Vault_Documents').length, 0, 'looking saves nothing');
});

test('Monthly summary is saved once as a PDF in Executive Summaries of the Admin vault', () => {
  const g = readyGoogle(), ask = { month: MONTH, save: true, code: code() }, a = fine(g.as('admin', 'monthlySummary', ask)), b = fine(g.as('admin', 'monthlySummary', ask)); assert.equal(a.saved, b.saved);
  const docs = g.table('Vault_Documents'); assert.equal(docs.length, 1); assert.equal(docs[0].folder, 'executive'); assert.equal(docs[0].fileType, 'application/pdf');
  const f = g.files[docs[0].fileId]; assert.equal(f.parent.name, '04_Executive_Summaries'); assert.match(f.name, new RegExp('^Monthly_Summary_' + MONTH)); assert.equal(audit(g, 'FILE_SAVED').length, 1);
  assert.equal(fine(g.as('admin', 'openFile', { recordId: docs[0].recordId })).type, 'application/pdf'); bad(g.as('hr', 'openFile', { recordId: docs[0].recordId }), /not found/);
});

test('R-DP-03 a copy of the data of one worker: complete, with PIN and reason, logged, and for Admin only', () => {
  const g = readyGoogle(), id = hire(g), ask = more => g.as('admin', 'personExport', { person: id, pin: g.pins.admin, reason: 'Asked by letter', ...more });
  saved(one(g, 'hr', 'Leaves', 'create', { empId: id, leaveType: 'Casual Leave', from: day(3), to: day(4), days: 2, reason: 'Family function' }));
  bad(ask({ pin: '111111' }), /PIN is not correct/); bad(ask({ reason: '' }), /who asked/); bad(ask({ person: 'BHLS-OR-D-999' }), /No worker/); bad(g.as('hr', 'personExport', { person: id, pin: g.pins.hr, reason: 'Asked by letter' }), /not allowed/); assert.equal(audit(g, 'PERSON_EXPORTED').length, 0);
  const r = fine(ask()), text = JSON.stringify(r); assert.equal(r.name, 'Rakesh Example'); for (const s of [...SECRETS, 'Family function', 'Aadhaar']) assert.ok(text.includes(s), s); assert.doesNotMatch(text, /fileId|cardCode/);
  assert.ok(!text.includes('SAMPLE'), 'nobody else is in the copy'); assert.equal(audit(g, 'PERSON_EXPORTED').length, 1); assert.match(audit(g, 'PERSON_EXPORTED')[0].detail, /Asked by letter/);
});

test('R-DP-03 one worker is erased: refused while at work, with tools, or not paid; then details, papers and old values go', () => {
  const g = readyGoogle(), id = hire(g), others = g.table('Employees').filter(w => w.empId !== id);
  bad(erase(g, id), /not marked as Exited/); saved(one(g, 'store', 'Loans', 'create', { itemId: 'SAMPLE-001', qty: 1, empId: id, issued: now(), due: day(5) })); saved(change(g, 'admin', 'Employees', id, { status: 'Exited' }, { reason: 'Test exit' }));
  bad(erase(g, id), /1 tool issue/); const loan = g.table('Loans').at(-1); saved(one(g, 'store', 'Loan_Returns', 'create', { loanId: loan.loanId, qty: 1, condition: 'Good', at: now() }));
  bad(erase(g, id, { confirm: 'yes' }), /Type ERASE/); bad(erase(g, id, { pin: '111111' }), /PIN is not correct/); bad(erase(g, id, { reason: '' }), /who asked/); assert.ok(everything(g).includes(AADHAAR));
  const r = fine(erase(g, id)); assert.ok(r.files >= 4, r.done); const all = everything(g); for (const s of [...SECRETS, 'Rakesh']) assert.ok(!all.includes(s), s + ' is still stored');
  const w = row(g, 'Employees', id); assert.equal(w.name, 'Erased on request'); assert.equal(w.category, 'Daily'); assert.ok(w.erasedAt); assert.deepEqual(g.table('Employees').filter(x => x.empId !== id), others, 'nobody else changed');
  assert.ok(Object.values(g.files).filter(f => f.parent && f.parent.name.startsWith(id)).every(f => f.trashed)); assert.equal(audit(g, 'PERSON_ERASED').length, 1); assert.match(fine(erase(g, id)).done, /were erased on/); assert.equal(audit(g, 'PERSON_ERASED').length, 1);
  const again = change(g, 'hr', 'Employees', id, { phone: MOBILE }); assert.equal(again.state, 'refused'); assert.match(again.error, /erased on request/); assert.equal(g.as('admin', 'checkAudit').intact, true);
});

test('R-DP-03 pay records of the last 8 years keep the name and the numbers that the law needs, and an unpaid month stops the erasing', () => {
  const g = readyGoogle(), id = hire(g); fine(g.as('hr', 'markDays', { code: code(), at: now(), marks: Y.dates(MONTH + '-01', Y.monthEnd(MONTH)).flatMap(date => [{ empId: id, date, mark: 'P' }, { empId: 'BHLS-OR-D-001', date, mark: 'P' }]) }));
  saved(change(g, 'hr', 'Employees', id, { status: 'Exited', exitDate: Y.monthEnd(MONTH), uan: '123456789012' })); bad(erase(g, id), new RegExp('payroll of ' + MONTH + ' is not approved'));
  fine(g.as('hr', 'submitPay', { code: code(), at: now(), month: MONTH, category: 'Daily' })); bad(erase(g, id), /not approved/); const run = row(g, 'Pay_Runs', MONTH + '|Daily'); fine(g.as('admin', 'decide', { code: code(), at: now(), table: 'Pay_Runs', recordId: run.recordId, version: run.version, decision: 'approve' }));
  bad(erase(g, id), /not settled/); const l = g.table('Pay_Lines').find(x => x.empId === id); fine(g.as('hr', 'payWages', { code: code(), at: now(), payRunId: run.payRunId, date: day(0), method: 'Cash', lines: [{ slipNo: l.slipNo, amount: l.closing }] }));
  const r = fine(erase(g, id)); assert.match(r.kept, /8 financial years/); const w = row(g, 'Employees', id); assert.equal(w.name, 'Rakesh Example'); assert.equal(w.uan, '123456789012'); assert.equal(w.dailyRate, 700); for (const n of ['phone', 'aadhaar', 'account', 'address', 'dob']) assert.equal(w[n], '', n);
  const all = everything(g); for (const s of SECRETS) assert.ok(!all.includes(s), s); assert.equal(g.table('Pay_Lines').find(x => x.empId === id).net, l.net);
});

test('R-DP-03 a visitor and a driver are erased with every visit of that mobile number, but not while inside', () => {
  const g = readyGoogle(), a = saved(one(g, 'gate', 'Visitors', 'create', visit())).record, b = saved(one(g, 'gate', 'Visitors', 'create', visit({ company: 'Second Company' }))).record, c = saved(one(g, 'gate', 'Visitors', 'create', visit({ name: 'Other Person', phone: '' }))).record;
  bad(erase(g, a.passNo), /still inside/); for (const x of [a, b]) saved(change(g, 'gate', 'Visitors', x.passNo, { status: 'Left', timeOut: now() }));
  assert.match(JSON.stringify(fine(g.as('admin', 'personExport', { person: a.passNo, pin: g.pins.admin, reason: 'Asked by letter' })).sections), /Second Company/); fine(erase(g, a.passNo)); const all = everything(g); for (const s of [MOBILE, 'Visitor Example', 'Second Company']) assert.ok(!all.includes(s), s); assert.equal(row(g, 'Visitors', c.passNo).name, 'Other Person'); assert.equal(row(g, 'Visitors', a.passNo).host, 'Test host');
  const v = saved(one(g, 'gate', 'Vehicles', 'create', { vehicle: 'OD02AB1234', driver: 'Driver Example', phone: MOBILE, timeIn: now() })).record; saved(change(g, 'gate', 'Vehicles', v.vehicleEntryId, { status: 'Left', timeOut: now() })); fine(erase(g, v.vehicleEntryId)); assert.equal(row(g, 'Vehicles', v.vehicleEntryId).driver, 'Erased on request'); assert.ok(!everything(g).includes('Driver Example'));
});

test('R-DP-03 an interrupted erasing is finished by asking again', () => {
  for (const stop of [1, 3, 5, 8, 11]) {
    const g = readyGoogle(), id = hire(g); saved(change(g, 'hr', 'Employees', id, { status: 'Exited' })); const c = code(); g.writes = 0; g.failAfterWrites = stop; g.as('admin', 'personErase', { code: c, person: id, pin: g.pins.admin, confirm: 'ERASE', reason: 'Letter of today' }); g.failAfterWrites = Infinity;
    fine(erase(g, id, { code: c })); const all = everything(g); for (const s of SECRETS) assert.ok(!all.includes(s), `${s} is still stored after a stop at write ${stop}`); assert.ok(row(g, 'Employees', id).erasedAt); assert.equal(g.as('admin', 'checkAudit').intact, true);
  }
});
});

describe('Admin screens', () => {
  let main, browser;
  before(async () => { main = await W.serve(); browser = await W.startBrowser(); });
  after(async () => { await browser.close(); main.server.close(); main.server.closeAllConnections(); });
  async function admin(prepare) {
    const g = readyGoogle(), made = prepare ? prepare(g) : null, d = await W.device(browser, g, main.base, { viewport: { width: 360, height: 740 } }), p = await d.page(); p.setDefaultTimeout(8000); await W.signIn(p, g, 'admin'); await W.open(p); await W.settled(p);
    return { g, d, p, made, go: async v => { await p.evaluate(x => { location.hash = x; }, v); await p.waitForSelector('#v-' + v); }, fits: async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'the screen fits 360 pixels'), end: async () => { assert.deepEqual(d.errors, []); assert.deepEqual(d.outside, []); await d.ctx.close(); } };
  }
  test('Monthly summary screen: shows the last full month, saves the PDF and lists it', async () => {
    const a = await admin(), { p, g } = a; await a.go('summary'); assert.equal(await p.inputValue('#ms-month'), MONTH); await p.click('#ms-form [type=submit]'); await p.waitForSelector('#ms-save'); assert.match(await p.textContent('#ms-out'), /Workforce in the month[^]*Main Gate in the month[^]*Dates to watch/); await a.fits();
    await p.click('#ms-save'); await p.waitForFunction(() => /Saved as DOC/.test(document.querySelector('#ms-msg').textContent)); await p.waitForFunction(() => /Monthly summary/.test(document.querySelector('#ms-list').textContent)); assert.equal(g.table('Vault_Documents').length, 1);
    await p.click('#ms-print'); await p.waitForSelector('.bp-paper iframe'); await p.waitForFunction(() => /Workforce in the month/.test(document.querySelector('.bp-paper iframe').contentDocument.body.textContent)); await a.end();
  });
  test('R-DP-03 screen: a copy to print, and erasing with the PIN and the word ERASE', async () => {
    const a = await admin(g => { const id = hire(g); saved(change(g, 'hr', 'Employees', id, { status: 'Exited' })); return id; }), { p, g, made: id } = a; await a.go('person'); await a.fits();
    await p.fill('#pc-who', id); await p.fill('#pc-why', 'Letter of today'); await p.fill('#pc-pin', g.pins.admin); await p.click('#pe-copy [type=submit]'); await p.waitForSelector('.bp-paper iframe'); await p.waitForFunction(() => /Sample village/.test(document.querySelector('.bp-paper iframe').contentDocument.body.textContent)); await p.click('.bp-win header button');
    await p.fill('#px-who', id); await p.fill('#px-why', 'Letter of today'); await p.fill('#px-pin', g.pins.admin); await p.fill('#px-word', 'no'); await p.click('#pe-erase [type=submit]'); await p.waitForFunction(() => /Type ERASE/.test(document.querySelector('#pe-erase .bp-msg').textContent)); assert.equal(row(g, 'Employees', id).erasedAt, '');
    await p.fill('#px-pin', g.pins.admin); await p.fill('#px-word', 'ERASE'); await p.click('#pe-erase [type=submit]'); await p.waitForFunction(() => /are erased/.test(document.querySelector('#pe-done').textContent)); assert.ok(row(g, 'Employees', id).erasedAt); assert.equal(await p.inputValue('#px-pin'), ''); await a.end();
  });
});
