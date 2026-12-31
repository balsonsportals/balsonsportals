/* Phase 3: HR and contract rules, payroll, registrations and the public card check, with the Google stand-in. */
import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createGoogle, readyGoogle, code } from './google-emulator.mjs';

const Y = createRequire(import.meta.url)('../shared/payroll.js'), D = createRequire(import.meta.url)('../shared/dictionary.js'), C = createRequire(import.meta.url)('../shared/checks.js');
const now = () => new Date().toISOString(), day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
const entry = (table, operation, data, more = {}) => ({ code: code(), table, operation, data, at: now(), ...more });
const send = (g, seat, ...list) => { const r = g.as(seat, 'save', { entries: list }); assert.ok(r.ok, r.error); return r.results; };
const one = (g, seat, ...a) => send(g, seat, entry(...a))[0];
const saved = r => { assert.equal(r.state, 'saved', r.error); return r; };
const no = (r, re) => { assert.equal(r.state, 'refused', JSON.stringify(r)); assert.match(r.error, re); };
const row = (g, table, value) => g.table(table).find(r => r[D.TABLES[table].key] === value);
const change = (g, seat, table, id, data, more) => { const rec = row(g, table, id); return one(g, seat, table, 'update', data, { recordId: rec.recordId, base: rec.version, ...more }); };
const cancel = (g, seat, table, id, reason = 'Test reason') => { const rec = row(g, table, id); return one(g, seat, table, 'cancel', {}, { recordId: rec.recordId, base: rec.version, reason }); };
const ask = (g, action, body = {}, seat = 'hr') => g.as(seat, action, { code: code(), at: now(), ...body });
const fine = r => { assert.ok(r.ok, r.error); return r; };
const bad = (r, re) => { assert.ok(!r.ok); assert.match(r.error, re); };
const ENGINEER = 'BHLS-OR-M-001', FITTER = 'BHLS-OR-D-001', HELPER = 'BHLS-OR-C-002';
const MONTH = Y.addMonths(day(0).slice(0, 7), -1), BEFORE = Y.addMonths(MONTH, -1), END = Y.monthEnd(MONTH);
const audit = (g, action) => g.table('Audit_Log').filter(a => a.action === action);
/** Every day of a month: weekly off on Sundays, present on the others, with exceptions by day number. */
const month = (empId, m, except = {}) => Y.dates(m + '-01', Y.monthEnd(m)).map((date, i) => ({ empId, date, mark: Y.isSunday(date) ? 'WO' : 'P', ...(except[i + 1] || {}) }));
const mark = (g, marks, more = {}) => fine(ask(g, 'markDays', { marks, ...more }));
const decide = (g, table, id, decision, comment = '') => { const rec = row(g, table, id); return ask(g, 'decide', { table, recordId: rec.recordId, version: rec.version, decision, comment }, 'admin'); };
const workdays = Y.dates(MONTH + '-01', END).map((d, i) => [i + 1, d]).filter(x => !Y.isSunday(x[1])).map(x => x[0]);
/* Joined here, so that the release check does not take them for real numbers. */
const MOBILE = ['98765', '43210'].join(''), AADHAAR = ['2341', '2341', '2346'].join(''), JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==', PNG = 'data:image/png;base64,iVBORw0KGgoAAAA=';
const form = (more = {}) => ({ code: code(), language: 'or', consentVersion: '2027-1', consent: true, personal: { name: 'Rakesh Example', father: 'Father Example', dob: '1995-05-05', phone: MOBILE, emergency: 'Wife ' + MOBILE, address: 'Sample village', blood: 'O+', gender: 'Male' },
  trade: { trade: 'Fitter', dept: 'Mechanical & Erection', site: 'Sample site', certName: 'Rigging certificate', certExpiry: day(200) }, identity: { aadhaar: AADHAAR, bank: 'Sample Bank', account: '001234567890', ifsc: 'TEST0123456' }, files: { photo: JPG, aadhaar: JPG, bank: PNG, signature: PNG, cert: JPG }, ...more });

/** Invented Aadhaar numbers with a right check digit. */
const other = n => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(x => ['2341', '2341', '23' + n].join('') + x).find(x => !C.problem({ t: 's', label: 'Aadhaar', check: 'aadhaar' }, x));

describe('HR', { concurrency: 4 }, () => {
test('An older TEST database gets the new columns, card codes and samples at the first request', () => {
  const g = createGoogle(); g.run('setupFreshEnvironment()');
  // as the version before had left it: no late columns, no newer samples, no version note
  for (const t of Object.keys(D.TABLES)) { const n = D.columns(t).filter(c => c.late).length; if (n) g.sheet(D.TABLES[t].db, t).cells.forEach(r => r && r.splice(D.columns(t).length - n)); }
  g.sheet('hr', 'Employees').cells.splice(4); g.sheet('hr', 'Work_Order_Rates').cells.splice(1); g.sheet('admin', 'Rate_Table').cells.splice(1); delete g.props.SCHEMA;
  assert.equal(fine(g.post({ action: 'ping' })).version, D.VERSION); assert.equal(g.props.SCHEMA, D.VERSION);
  const list = g.table('Employees'); assert.equal(list.length, 4); assert.ok(list.every(e => /^[2-9A-Z]{6}$/.test(e.cardCode))); assert.equal(new Set(list.map(e => e.cardCode)).size, 4); assert.equal(g.table('Rate_Table').length, 14);
  const n = audit(g, 'DATABASES_UPDATED').length; fine(g.post({ action: 'ping' })); assert.equal(audit(g, 'DATABASES_UPDATED').length, n);
  assert.match(g.run('setupFreshEnvironment()'), /EVERY LINE PASSED/);
});

test('Sample workers that were removed stay away after an update, once other workers are entered', () => {
  const g = readyGoogle(); g.sheet('hr', 'Employees').cells.splice(1); g.sheet('hr', 'Compliance').cells.splice(1);
  saved(one(g, 'hr', 'Employees', 'create', { category: 'Monthly', name: 'Real List One', trade: 'Rigger' }));
  delete g.props.SCHEMA; fine(g.post({ action: 'ping' })); assert.equal(g.props.SCHEMA, D.VERSION);
  assert.deepEqual(g.table('Employees').map(e => e.name), ['Real List One']); assert.equal(g.table('Compliance').length, 0);
  assert.match(g.run('setupFreshEnvironment()'), /EVERY LINE PASSED/); assert.equal(g.table('Employees').length, 1);
});

test('R-HR-04 a whole month is marked in one step, and wrong days are named', () => {
  const g = readyGoogle(), r = mark(g, month(FITTER, MONTH).concat([{ empId: HELPER, date: day(-1), mark: 'P' }, { empId: FITTER, date: day(1), mark: 'P' }, { empId: FITTER, date: day(-200), mark: 'P' }, { empId: 'BHLS-OR-D-099', date: day(-1), mark: 'P' }]));
  assert.equal(r.saved, Y.monthLength(MONTH)); assert.equal(r.refused.length, 4); assert.match(r.refused.map(x => x.error).join(), /Contract Employees tab.*future.*not in service.*not found/);
  assert.equal(r.rows.length, r.saved); assert.equal(g.table('Attendance').length, r.saved);
  // only the empty days, and a change of single days
  assert.equal(mark(g, [{ empId: FITTER, date: MONTH + '-03', mark: 'A' }], { onlyEmpty: true }).saved, 0);
  assert.equal(mark(g, [{ empId: FITTER, date: MONTH + '-03', mark: 'A' }]).saved, 1); assert.equal(row(g, 'Attendance', MONTH + '-03|' + FITTER).version, 2);
  assert.match(mark(g, [{ empId: FITTER, date: MONTH + '-03', mark: 'A', otHours: 2 }]).refused[0].error, /no overtime/); assert.match(mark(g, [{ empId: FITTER, date: MONTH + '-04', mark: 'P', otHours: 1.3 }]).refused[0].error, /steps of 0.5/);
  const same = { code: code(), marks: [{ empId: ENGINEER, date: day(-1), mark: 'P' }] }; mark(g, same.marks, same); assert.equal(mark(g, same.marks, same).saved, 0, 'a repeated send');
  // the same rules for single entries from the waiting list
  saved(one(g, 'hr', 'Attendance', 'create', { empId: FITTER, date: day(0), mark: 'P', otHours: 2 })); no(one(g, 'hr', 'Attendance', 'create', { empId: HELPER, date: day(0), mark: 'P' }), /Contract Employees tab/);
  no(cancel(g, 'hr', 'Attendance', day(0) + '|' + FITTER), /Clear the mark/); saved(change(g, 'hr', 'Attendance', day(0) + '|' + FITTER, { mark: '' })); assert.equal(row(g, 'Attendance', day(0) + '|' + FITTER).otHours, '');
  assert.ok(!g.as('gate', 'markDays', { code: code(), marks: same.marks }).ok);
});

test('R-HR-05 leave: the days must fit, approval fills the muster, and cancelling clears it', () => {
  const g = readyGoogle(), leave = d => ({ empId: ENGINEER, leaveType: 'Casual Leave', from: day(3), to: day(5), reason: 'Family', ...d });
  no(one(g, 'hr', 'Leaves', 'create', leave({ days: 4 })), /are 3 day/); no(one(g, 'hr', 'Leaves', 'create', leave({ to: day(1) })), /before the start/); no(one(g, 'hr', 'Leaves', 'create', leave({ leaveType: 'Holiday' })), /type of leave/); no(one(g, 'hr', 'Leaves', 'create', leave({ empId: HELPER })), /contractor/);
  const id = saved(one(g, 'hr', 'Leaves', 'create', leave())).key; no(one(g, 'hr', 'Leaves', 'create', leave({ from: day(5), to: day(6) })), /already in request/);
  mark(g, [{ empId: ENGINEER, date: day(4), mark: 'WO' }]); const r = saved(change(g, 'hr', 'Leaves', id, { status: 'Approved' }));
  assert.equal(r.also.length, 2); assert.equal(row(g, 'Leaves', id).decidedBy, 'Test hr'); assert.deepEqual([3, 4, 5].map(n => row(g, 'Attendance', day(n) + '|' + ENGINEER).mark), ['L', 'WO', 'L']);
  no(change(g, 'hr', 'Leaves', id, { status: 'Rejected' }), /already approved/); saved(cancel(g, 'hr', 'Leaves', id)); assert.deepEqual([3, 5].map(n => row(g, 'Attendance', day(n) + '|' + ENGINEER).mark), ['', '']);
  mark(g, [{ empId: ENGINEER, date: day(-3), mark: 'P' }]); const late = saved(one(g, 'hr', 'Leaves', 'create', leave({ from: day(-3), to: day(-2) }))).key; no(change(g, 'hr', 'Leaves', late, { status: 'Approved' }), /already marked present/);
  saved(change(g, 'hr', 'Leaves', late, { from: day(-2), days: 1 })); saved(change(g, 'hr', 'Leaves', late, { status: 'Rejected' })); assert.equal(row(g, 'Attendance', day(-2) + '|' + ENGINEER), undefined);
});

test('R-HR-06 monthly payroll: worked out by the server, locked by Admin, paid, and opened again', () => {
  const g = readyGoogle(), w = workdays; saved(change(g, 'hr', 'Employees', ENGINEER, { otRate: 100, tds: 250, da: 2000 }));
  const running = day(1).slice(0, 7);                       // on the last day of a month pay may be submitted already, so then the next month is asked for
  bad(ask(g, 'submitPay', { month: running, category: 'Monthly' }), /month ends on/);
  mark(g, month(ENGINEER, MONTH, { [w[0]]: { mark: 'A' }, [w[1]]: { mark: 'HD' }, [w[2]]: { otHours: 3 } })); const id = MONTH + '|Monthly';
  const r = fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' })), l = g.table('Pay_Lines')[0], n = Y.monthLength(MONTH), part = x => Math.round(x * (n - 1.5) / n + 1e-7);
  assert.equal(r.run.status, 'Submitted'); assert.equal(r.run.workers, 1); assert.equal(l.status, 'Active');
  const basic = part(20000), da = part(2000), hra = part(5000), gross = basic + da + hra + 300; assert.equal(l.earnings.gross, gross); assert.equal(l.earnings.days.lossOfPay, 1.5);
  const cut = Object.fromEntries(l.deductions.items.map(x => [x[0].split(' (')[0], x[1]])); assert.equal(cut['Provident fund'], 1800); assert.equal(cut['ESIC'], 0, 'wages above the limit'); assert.equal(cut['Professional tax'], 200); assert.equal(l.net, gross - 1800 - 200 - 250); assert.equal(r.run.totalNet, l.net);
  assert.equal(l.deductions.employer[0][1] + l.deductions.employer[1][1], 1800); assert.equal(l.deductions.employer[0][1], Math.round(15000 * 0.0833));
  // with Admin nothing can be changed
  assert.match(mark(g, [{ empId: ENGINEER, date: END, mark: 'A' }]).refused[0].error, /with Admin/); no(change(g, 'hr', 'Pay_Lines', l.slipNo, { other: 5 }), /with Admin/); fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' }));
  fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly', takeBack: true })); saved(change(g, 'hr', 'Pay_Lines', l.slipNo, { other: 50 })); no(change(g, 'hr', 'Pay_Lines', l.slipNo, { net: 1 }), /filled by the system/); fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly', pfCap: false }));
  const m = row(g, 'Pay_Lines', l.slipNo); assert.equal(m.net, gross - Math.round((basic + da) * 0.12 + 1e-7) - 200 - 250 - 50); assert.equal(row(g, 'Pay_Runs', id).pfCap, false); assert.equal(g.table('Pay_Lines').length, 1);
  bad(ask(g, 'payWages', { payRunId: id, date: day(0), method: 'NEFT', lines: [{ slipNo: l.slipNo, amount: 1 }] }), /after Admin/); fine(decide(g, 'Pay_Runs', id, 'approve'));
  assert.match(mark(g, [{ empId: ENGINEER, date: END, mark: 'A' }]).refused[0].error, /approved and locked/); bad(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' }), /approved and locked/);
  const pay = { payRunId: id, date: day(0), method: 'NEFT', reference: 'UTR1', lines: [{ slipNo: l.slipNo, amount: m.net }] }, c = { code: code() }; bad(ask(g, 'payWages', { ...pay, lines: [{ slipNo: l.slipNo, amount: m.net + 1 }] }), /still due/); fine(ask(g, 'payWages', { ...pay, ...c })); fine(ask(g, 'payWages', { ...pay, ...c })); assert.equal(Y.due(row(g, 'Pay_Lines', l.slipNo)), 0);
  bad(decide(g, 'Pay_Runs', id, 'reopen'), /what HR/); fine(decide(g, 'Pay_Runs', id, 'reopen', 'Release a held worker')); fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' })); assert.equal(row(g, 'Pay_Lines', l.slipNo).net, m.net, 'a paid line keeps its figures'); assert.equal(row(g, 'Pay_Runs', id).totalNet, m.net);
  assert.equal(audit(g, 'PAYROLL_REOPENED').length, 1);
});

test('R-HR-06, R-HR-08 the two rules of the rate table: Labour Code wages, and PF and ESIC for daily workers', () => {
  // The expected figures come from formulas in a workbook that was written apart from this program ("Recommended_pay_and_bill_figures.xlsx").
  const M = '2026-11', value = { pfWorker: 12, pfPension: 8.33, pfLimit: 25000, edli: 0.5, esicWorker: 0.75, esicEmployer: 3.25, esicLimit: 21000, professionalTax: 0, paidHoliday: 1, wageRule: 1, dailyCover: 1 };
  const rates = v => Object.entries(v).map(([k, x]) => ({ name: D.RATES[k], value: x, status: 'Confirmed', startDate: '2026-01-01' })), marks = (ex = {}, ot = {}) => Y.dates(M + '-01', M + '-30').map((date, i) => ({ empId: 'E', date, mark: ex[i + 1] || (Y.isSunday(date) ? 'WO' : 'P'), otHours: ot[i + 1] || '' }));
  const pay = (kind, w, m, o, v = value) => { const r = Y[kind]({ empId: 'E', ...w }, M, m || marks(), { rates: rates(v), ...o }); assert.deepEqual(r.missing, []); return { r, all: [r.basis ? r.basis.wages : null, r.deductions[0][1], r.deductions[1][1], r.net].concat(r.employer ? r.employer.map(x => x[1]) : []) }; };
  assert.deepEqual(pay('monthly', { basic: 9000, da: 2000, hra: 2500, conveyance: 800, allowance: 700 }).all, [11700, 1404, 88, 13508, 975, 429, 59, 381]);
  const high = { basic: 20000, da: 4000, hra: 8000, conveyance: 1600, allowance: 2400 }, none = 'Not applicable \u2013 wages above 21,000';
  assert.deepEqual(pay('monthly', high).all, [26400, 3000, 0, 33000, 2083, 917, 125, none]); assert.deepEqual(pay('monthly', high, null, { pfCap: false }).all, [26400, 3168, 0, 32832, 2083, 1085, 125, none]);
  assert.deepEqual(pay('monthly', { basic: 12000, da: 2900, hra: 3500, conveyance: 1500, allowance: 1000, otRate: 152.88 }, marks({ 12: 'PH' }, { 10: 4, 11: 4 })).all, [15900, 1908, 120, 20095, 1324, 584, 80, 517], 'overtime does not end the ESIC of a worker');
  // house rent above half of the pay: the part above it counts
  assert.equal(pay('monthly', { basic: 8000, hra: 12000 }).r.basis.wages, 10000);
  assert.deepEqual(pay('daily', { dailyRate: 650 }).all, [16250, 1950, 122, 14178, 1354, 596, 81, 529]);
  const mixed = [{ dailyRate: 720, bata: 60, otRate: 180 }, marks({ 6: 'HD', 19: 'HD', 12: 'PH' }, { 3: 2, 24: 4 })]; assert.deepEqual(pay('daily', ...mixed).all.slice(0, 4), [17280, 2074, 130, 17536]);
  const off = pay('daily', ...mixed, {}, { ...value, dailyCover: 0 }).r; assert.equal(off.employer, null); assert.equal(off.net, off.gross); assert.equal(off.deductions.length, 3);
  const open = { ...value }; delete open.dailyCover; assert.deepEqual(Y.daily({ empId: 'E', dailyRate: 650 }, M, marks(), { rates: rates(open) }).missing, [D.RATES.dailyCover], 'the rule is never guessed');
});

test('R-HR-06 fixed PF, professional tax and ESIC of one worker replace the rates, and only for this worker', () => {
  const M = '2026-11', value = { pfWorker: 12, pfPension: 8.33, pfLimit: 25000, edli: 0.5, esicWorker: 0.75, esicEmployer: 3.25, esicLimit: 21000, professionalTax: 0, wageRule: 1 }, rates = Object.entries(value).map(([k, x]) => ({ name: D.RATES[k], value: x, status: 'Confirmed', startDate: '2026-01-01' }));
  const marks = (ex = {}) => Y.dates(M + '-01', M + '-30').map((date, i) => ({ empId: 'E', date, mark: ex[i + 1] || 'P' })), pay = (w, m = marks(), o = {}) => Y.monthly({ empId: 'E', ...w }, M, m, { rates, ...o }), cuts = r => r.deductions.slice(0, 3).map(x => x[1]);
  const w = { basic: 9000, da: 3000, hra: 3000, conveyance: 4400, allowance: 600 }, fixed = { fixedPf: 1800, fixedPt: 200, fixedEsic: 200 };
  const plain = pay(w), r = pay({ ...w, ...fixed }); assert.deepEqual(cuts(plain), [1512, 95, 0]); assert.equal(plain.basis.fixed, undefined);
  assert.deepEqual(cuts(r), [1800, 200, 200]); assert.equal(r.net, 17800); assert.deepEqual(r.employer.slice(0, 3).map(x => x[1]), [1250, 550, 75], 'BALSONS pays the same 1800, for wages of 15,000'); assert.deepEqual(r.basis.fixed, ['PF', 'professional tax', 'ESIC']);
  assert.deepEqual(r.deductions.slice(0, 3).map(x => x[0]), ['Provident fund (fixed amount)', 'ESIC (fixed amount)', 'Professional tax (fixed amount)']);
  assert.deepEqual(cuts(pay({ ...w, ...fixed }, marks({ 3: 'A', 4: 'A' }))), [1800, 200, 200], 'absent days do not change a fixed amount'); assert.deepEqual(cuts(pay({ ...w, ...fixed }, marks(), { pfCap: false })), [1800, 200, 200]);
  assert.deepEqual(cuts(pay({ ...w, ...fixed }, Y.dates(M + '-01', M + '-30').map(date => ({ empId: 'E', date, mark: 'A' })))), [0, 0, 0], 'no paid day, no deduction');
  assert.deepEqual(cuts(pay({ ...w, fixedPt: 200 })), [1512, 95, 200], 'one of them alone'); assert.deepEqual(cuts(pay({ ...w, fixedPf: 0 })), [0, 95, 0], '0 is an amount, empty is not'); assert.deepEqual(cuts(pay({ ...w, fixedPf: '', fixedPt: '', fixedEsic: '' })), cuts(plain));
  const noTax = rates.filter(x => x.name !== D.RATES.professionalTax); assert.deepEqual(Y.monthly({ empId: 'E', ...w, ...fixed }, M, marks(), { rates: noTax }).missing, []); assert.deepEqual(Y.monthly({ empId: 'E', ...w }, M, marks(), { rates: noTax }).missing.sort(), [D.RATES.professionalTax, D.RATES.professionalTaxFrom].sort());
  // through the portal: HR types the amounts, the pay run and the kept line have them, another worker keeps the rates
  const g = readyGoogle(); saved(change(g, 'hr', 'Employees', ENGINEER, fixed)); mark(g, month(ENGINEER, MONTH)); fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' }));
  const l = g.table('Pay_Lines')[0]; assert.deepEqual(cuts({ deductions: l.deductions.items }), [1800, 200, 200]); assert.deepEqual(l.earnings.basis.fixed, ['PF', 'professional tax', 'ESIC']); assert.equal(l.net, l.earnings.gross - 2200);
  no(change(g, 'hr', 'Employees', HELPER, { fixedPf: 1800 }), /./);
});

test('HR-17, R-HR-06 month totals: a month as present, weekly off, paid leave and overtime, and never beside daily marks', () => {
  const g = readyGoogle(), put = (list, m = MONTH, seat = 'hr') => ask(g, 'monthTotals', { month: m, list }, seat), all = Y.monthLength(MONTH), basic = row(g, 'Employees', ENGINEER).basic, full = e => ['basic', 'da', 'hra', 'conveyance', 'allowance'].reduce((n, k) => n + (e[k] || 0), 0);
  bad(put([{ empId: ENGINEER, present: 20 }], MONTH, 'store'), /./); bad(put([], MONTH), /1 to 500/); bad(put([{ empId: ENGINEER, present: 1 }], '2026-13'), /Choose the month/);
  const r = fine(put([{ empId: ENGINEER, present: all - 4, weekOff: 4, leave: 1, otHours: 39 }, { empId: FITTER, present: 0, weekOff: 0, leave: 0, otHours: 0 }, { empId: HELPER, present: 5 }, { empId: 'BHLS-OR-M-999', present: 5 }]));
  assert.equal(r.saved, 2); assert.deepEqual(r.refused.map(x => x.empId), [HELPER, 'BHLS-OR-M-999']); assert.equal(row(g, 'Month_Totals', MONTH + '|' + ENGINEER).otHours, 39); assert.equal(audit(g, 'MONTH_TOTALS_ENTERED').length, 1);
  for (const [x, re] of [[{ present: 63 }, /0 to 62 days/], [{ present: 1.3 }, /steps of 0.5/], [{ present: -1 }, /negative/], [{ present: '', leave: 2 }, /also when they are 0/], [{ otHours: 'many' }, /must be a number/]]) assert.match(fine(put([{ empId: ENGINEER, ...x }])).refused[0].error, re);
  assert.match(fine(put([{ empId: ENGINEER, present: 3 }], Y.addMonths(MONTH, 2))).refused[0].error, /not started/);
  // the same way through single entries
  no(one(g, 'hr', 'Month_Totals', 'create', { month: BEFORE, empId: HELPER, present: 3 }), /contract worker/); no(cancel(g, 'hr', 'Month_Totals', MONTH + '|' + ENGINEER), /Empty the figures/); no(one(g, 'store', 'Month_Totals', 'create', { month: BEFORE, empId: ENGINEER, present: 3 }), /./);
  // no daily mark beside them, and no leave that would change the month
  assert.match(mark(g, [{ empId: ENGINEER, date: END, mark: 'P' }]).refused[0].error, /has month totals/); no(one(g, 'hr', 'Attendance', 'create', { empId: ENGINEER, date: END, mark: 'P' }), /has month totals/);
  const lv = saved(one(g, 'hr', 'Leaves', 'create', { empId: ENGINEER, leaveType: D.LEAVE_TYPES[0], from: END, to: END })); no(change(g, 'hr', 'Leaves', lv.key || g.table('Leaves').at(-1).leaveId, { status: 'Approved' }), /month totals/);
  // the pay: every day that was typed is paid, also one more than the month has. Overtime needs a rate, and 0 is a rate.
  saved(change(g, 'hr', 'Employees', ENGINEER, { otRate: 'TBD' })); fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' })); let l = g.table('Pay_Lines').find(x => x.empId === ENGINEER); assert.equal(l.status, 'Held'); assert.match(l.note, /39 overtime hours/); fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly', takeBack: true }));
  saved(change(g, 'hr', 'Employees', ENGINEER, { otRate: 0 })); fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' })); l = g.table('Pay_Lines').find(x => x.empId === ENGINEER);
  assert.equal(l.status, 'Active'); assert.deepEqual([l.earnings.days.paid, l.earnings.days.month, l.earnings.days.lossOfPay, l.earnings.days.totals], [all + 1, all, 0, true]); assert.equal(l.earnings.items[0][1], Math.round(basic * (all + 1) / all)); assert.ok(l.earnings.gross > full(row(g, 'Employees', ENGINEER)));
  assert.match(fine(put([{ empId: ENGINEER, present: 3 }])).refused[0].error, /with Admin/); fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly', takeBack: true }));
  // Admin sees the days in the summary of the month
  const s = JSON.stringify(fine(ask(g, 'monthlySummary', { month: MONTH }, 'admin'))); assert.match(s, new RegExp('Days present",' + (all - 4)));
  // emptied totals give the month back to the daily muster, and daily marks keep totals away
  fine(put([{ empId: ENGINEER, present: '', weekOff: '', leave: '', otHours: '' }])); assert.equal(mark(g, [{ empId: ENGINEER, date: END, mark: 'P' }]).saved, 1); assert.match(fine(put([{ empId: ENGINEER, present: 3 }])).refused[0].error, /already has daily marks/);
  const w = { empId: 'E', basic: 3000 }, o = { rates: [] }; assert.equal(Y.monthly(w, '2026-11', [], { ...o, totals: { present: 0, weekOff: 0, leave: 0 } }).gross, 0); assert.equal(Y.monthly(w, '2026-11', [], { ...o, totals: { present: '', leave: 1 } }).days.notMarked, 30, 'an empty total is no total'); assert.equal(Y.days(w, '2026-11', [], { present: 14, weekOff: 2, leave: '' }).lossOfPay, 14);
  // the total month days divide the pay of the month. Empty means the calendar, and the total alone is no entry
  assert.equal(Y.monthly(w, '2026-11', [], { ...o, totals: { monthDays: 25, present: 20 } }).gross, 2400); assert.equal(Y.monthly(w, '2026-11', [], { ...o, totals: { monthDays: '', present: 20 } }).gross, 2000);
  assert.equal(fine(put([{ empId: ENGINEER, monthDays: 26 }], BEFORE)).refused.length, 0); assert.equal(g.table('Month_Totals').filter(x => x.month === BEFORE).length, 0); for (const n of [0, 32, 25.5]) assert.match(fine(put([{ empId: ENGINEER, monthDays: n, present: 3 }], BEFORE)).refused[0].error, /1 to 31 whole days/);
  assert.equal(fine(put([{ empId: ENGINEER, monthDays: 26, present: 3 }], BEFORE)).saved, 1); assert.equal(row(g, 'Month_Totals', BEFORE + '|' + ENGINEER).monthDays, 26);
});

test('R-HR-06 overtime paid as food allowance: another name, the same sum, the same PF and ESIC', () => {
  const M = '2026-11', value = { pfWorker: 12, pfPension: 8.33, pfLimit: 25000, edli: 0.5, esicWorker: 0.75, esicEmployer: 3.25, esicLimit: 21000, professionalTax: 0, paidHoliday: 1, wageRule: 1, dailyCover: 1 }, rates = Object.entries(value).map(([k, x]) => ({ name: D.RATES[k], value: x, status: 'Confirmed', startDate: '2026-01-01' }));
  const totals = { present: 25, weekOff: 4, leave: 1, otHours: 39 }, pay = (kind, w, t = totals) => Y[kind]({ empId: 'E', ...w }, M, [], { rates, totals: t }), rest = r => [r.deductions, r.employer, r.gross, r.net, r.basis];
  for (const [kind, w] of [['monthly', { basic: 5000, hra: 9000, otRate: 83.33 }], ['daily', { dailyRate: 700, bata: 60, otRate: 87.5 }]]) {
    const a = pay(kind, w), b = pay(kind, { ...w, otFood: true }), name = r => r.earnings.filter(x => /OT hours|Overtime/.test(x[0]));
    assert.deepEqual(name(a), [['Overtime (39 hours)', Math.round(39 * w.otRate)]]); assert.deepEqual(name(b), [['Food allowance (39 OT hours)', Math.round(39 * w.otRate)]]); assert.deepEqual(rest(b), rest(a));
    assert.deepEqual(name(pay(kind, { ...w, otFood: true }, { ...totals, otHours: 0 })), [], 'no hours, no line'); assert.match(pay(kind, { ...w, otRate: 'TBD', otFood: true }).hold[0], /overtime rate is TBD/); assert.deepEqual(name(pay(kind, { ...w, otFood: false })), name(a));
  }
  // the owner's formula for a monthly worker without an own rate: (Basic + HRA + DA) / days of the month / 8, in whole rupees before the hours
  const f = { category: 'Monthly', basic: 7650, hra: 2550, da: 2550, conveyance: 999, allowance: 999, otFood: true }, ot = (w, hours, m = M) => Y.monthly({ empId: 'E', ...w }, m, [], { rates, totals: { ...totals, otHours: hours } }).earnings.at(-1);
  assert.deepEqual(ot(f, 39), ['Food allowance (39 OT hours)', 53 * 39]); assert.deepEqual(ot({ ...f, otRate: '' }, 100, '2026-12'), ['Food allowance (100 OT hours)', 5100]); assert.equal(ot(f, 10, '2026-02')[1], 570); assert.equal(Y.monthly({ empId: 'E', ...f }, M, [], { rates, totals: { ...totals, monthDays: 26, otHours: 10 } }).earnings.at(-1)[1], 610, 'the typed total month days count'); assert.deepEqual(ot({ ...f, otRate: 60 }, 10)[1], 600); assert.deepEqual(ot({ ...f, otRate: 0 }, 10)[1], 0);
  assert.match(pay('daily', { category: 'Daily', dailyRate: 700 }).hold[0], /overtime rate is TBD/, 'a daily worker has no formula');
  const g = readyGoogle(); saved(change(g, 'hr', 'Employees', ENGINEER, { otRate: 100, otFood: true })); assert.equal(row(g, 'Employees', ENGINEER).otFood, true); fine(ask(g, 'monthTotals', { month: MONTH, list: [{ empId: ENGINEER, present: 20, otHours: 5 }] })); fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' }));
  assert.deepEqual(g.table('Pay_Lines').find(x => x.empId === ENGINEER).earnings.items.at(-1), ['Food allowance (5 OT hours)', 500]); saved(change(g, 'hr', 'Employees', FITTER, { otFood: true })); saved(change(g, 'hr', 'Employees', FITTER, { otFood: false })); assert.equal(row(g, 'Employees', FITTER).otFood, false);
});

test('NEW-26, R-HR-06 no unconfirmed rate and no unknown pay is ever taken as 0', () => {
  const g = readyGoogle(); mark(g, month(ENGINEER, MONTH, { [workdays[0]]: { mark: '' } }));
  saved(cancel(g, 'admin', 'Rate_Table', g.table('Rate_Table').find(r => r.name === D.RATES.esicLimit).rateId)); bad(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' }), /has not confirmed these rates.*ESIC, wage limit/); assert.equal(g.table('Pay_Lines').length, 0); assert.equal(g.table('Pay_Runs').length, 0);
  saved(one(g, 'admin', 'Rate_Table', 'create', { name: D.RATES.esicLimit, value: 21000, startDate: MONTH + '-02', source: 'Test', confirmedBy: 'Test', status: 'Confirmed' }));
  saved(one(g, 'hr', 'Employees', 'create', { category: 'Monthly', name: 'Basic Unknown', joinDate: MONTH + '-10' })); mark(g, month('BHLS-OR-M-002', MONTH).filter(x => x.date >= MONTH + '-10'));
  const r = fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' })), l = g.table('Pay_Lines'); assert.equal(r.run.held, 2); assert.equal(r.run.totalNet, 0); assert.deepEqual(l.map(x => x.net), ['', '']); assert.match(l[0].note, /1 day is not marked/); assert.match(l[1].note, /basic pay is not entered/);
});

test('R-HR-07, R-HR-08 daily wages: advances, holidays, opening and closing balance over two months', () => {
  const g = readyGoogle(); saved(change(g, 'hr', 'Employees', FITTER, { joinDate: BEFORE + '-01', otRate: 100 }));
  const count = (m, f) => month(FITTER, m).filter(f).length, p1 = count(BEFORE, x => x.mark === 'P'), first = Number(month(FITTER, MONTH).find(x => x.mark === 'P').date.slice(8));
  mark(g, month(FITTER, BEFORE)); mark(g, month(FITTER, MONTH, { [first]: { mark: 'PH' }, [workdays[3]]: { mark: 'HD', otHours: 2 } }));
  const adv = (m, day_, amount) => one(g, 'hr', 'Daily_Advances', 'create', { month: m, empId: FITTER, day: day_, amount }); saved(adv(BEFORE, 5, 1000)); saved(adv(BEFORE, 20, 500)); saved(adv(MONTH, 2, 300)); no(adv(BEFORE, 32, 5), /does not exist/); no(one(g, 'hr', 'Daily_Advances', 'create', { month: MONTH, empId: ENGINEER, day: 2, amount: 5 }), /daily wages/);
  const line = d => one(g, 'hr', 'Pay_Lines', 'create', d); no(line({ payRunId: BEFORE + '|Daily', empId: FITTER, opening: 200 }), /pay run .* was not found/); saved(one(g, 'hr', 'Pay_Runs', 'create', { month: BEFORE, category: 'Daily' })); saved(line({ payRunId: BEFORE + '|Daily', empId: FITTER, opening: 200, paid: 5000 }));
  fine(ask(g, 'submitPay', { month: BEFORE, category: 'Daily' })); bad(ask(g, 'submitPay', { month: MONTH, category: 'Daily' }), /First finish/); fine(decide(g, 'Pay_Runs', BEFORE + '|Daily', 'approve'));
  const a = g.table('Pay_Lines')[0]; assert.equal(a.net, 200 + p1 * 900 - 1500); assert.equal(a.closing, a.net - 5000);
  fine(ask(g, 'payWages', { payRunId: BEFORE + '|Daily', date: day(0), method: 'Cash', lines: [{ slipNo: a.slipNo, amount: 1000 }] }));
  fine(ask(g, 'submitPay', { month: MONTH, category: 'Daily' })); const b = g.table('Pay_Lines')[1], worked = month(FITTER, MONTH).filter(x => x.mark === 'P').length - 1.5; assert.equal(b.opening, a.closing - 1000); assert.equal(b.earnings.gross, worked * 900 + 200 + 800); assert.equal(b.net, b.opening + b.earnings.gross - 300);
  bad(ask(g, 'payWages', { payRunId: BEFORE + '|Daily', date: day(0), method: 'Cash', lines: [{ slipNo: a.slipNo, amount: 1 }] }), /later month/); bad(decide(g, 'Pay_Runs', BEFORE + '|Daily', 'reopen', 'Mistake'), /already used/);
  no(one(g, 'hr', 'Daily_Advances', 'update', { amount: 1 }, { recordId: g.table('Daily_Advances')[0].recordId, base: 1 }), /approved and locked/);
});

test('A held worker keeps the balance until the month is released', () => {
  const g = readyGoogle(); mark(g, month(FITTER, MONTH)); saved(one(g, 'hr', 'Pay_Runs', 'create', { month: MONTH, category: 'Daily' }));
  no(one(g, 'hr', 'Pay_Lines', 'create', { payRunId: MONTH + '|Daily', empId: FITTER, status: 'Held' }), /why/); saved(one(g, 'hr', 'Pay_Lines', 'create', { payRunId: MONTH + '|Daily', empId: FITTER, status: 'Held', note: 'Tool missing', opening: 400 }));
  fine(ask(g, 'submitPay', { month: MONTH, category: 'Daily' })); let l = g.table('Pay_Lines')[0]; assert.equal(l.status, 'Held'); assert.equal(l.net, ''); assert.equal(l.closing, 400); assert.equal(l.note, 'HR: Tool missing');
  fine(decide(g, 'Pay_Runs', MONTH + '|Daily', 'approve')); bad(ask(g, 'payWages', { payRunId: MONTH + '|Daily', date: day(0), method: 'Cash', lines: [{ slipNo: l.slipNo, amount: 1 }] }), /held/);
  fine(decide(g, 'Pay_Runs', MONTH + '|Daily', 'reopen', 'Tool came back')); saved(change(g, 'hr', 'Pay_Lines', l.slipNo, { status: 'Active' })); fine(ask(g, 'submitPay', { month: MONTH, category: 'Daily' })); l = g.table('Pay_Lines')[0]; assert.equal(l.status, 'Active'); assert.ok(l.net > 400); assert.equal(l.note, '');
});

test('R-CE-01 to R-CE-08 contractor, work order, man-days, bill, advance recovery and payment', () => {
  const g = readyGoogle(), con = saved(one(g, 'hr', 'Contractors', 'create', { agency: 'Test Scaffold Works', headcountLimit: 5 })).key; no(one(g, 'hr', 'Contractors', 'create', { agency: 'test scaffold works' }), /already recorded/);
  const from = day(-10), to = day(-4), wo = saved(one(g, 'hr', 'Work_Orders', 'create', { contractorId: con, number: 'T-1', start: day(-20), end: day(20), value: 8000, taxTreatment: 'GST added to the bill', retentionPercent: 5 })).key; no(one(g, 'hr', 'Work_Orders', 'create', { contractorId: con, number: 't-1' }), /already recorded/);
  saved(one(g, 'hr', 'Work_Order_Rates', 'create', { workOrderId: wo, trade: 'Scaffolder', rate: 1000, startDate: day(-20) })); saved(one(g, 'hr', 'Work_Order_Rates', 'create', { workOrderId: wo, trade: 'scaffolder', rate: 1100, otRate: 150, startDate: day(-6) })); no(one(g, 'hr', 'Work_Order_Rates', 'create', { workOrderId: wo, trade: 'Scaffolder', rate: 1, startDate: day(-6) }), /already recorded/);
  const who = saved(one(g, 'hr', 'Employees', 'create', { category: 'Contract', name: 'Contract One', trade: 'Scaffolder', contractorId: con, workOrderId: wo, joinDate: day(-20) })).key;
  const marks = Y.dates(from, to).map((date, i) => ({ empId: who, date, mark: i === 0 ? 'HD' : i === 1 ? 'A' : 'P', otHours: i === 6 ? 2 : undefined })), M = { table: 'Contract_Muster' }; assert.equal(mark(g, marks, M).saved, 7);
  assert.match(mark(g, [{ empId: who, date: day(-25), mark: 'P' }, { empId: FITTER, date: from, mark: 'P' }], M).refused.map(x => x.error).join(), /not in service.*not a contract worker/); no(one(g, 'hr', 'Contract_Muster', 'create', { empId: who, date: day(-1), workOrderId: 'WO-001', mark: 'P' }), /another contractor/);
  bad(ask(g, 'makeBill', { workOrderId: wo, period: from + ' to ' + to }), /Close this period/); const p = fine(ask(g, 'closeMuster', { workOrderId: wo, from, to })).period; assert.match(mark(g, [marks[1]].map(x => ({ ...x, mark: 'P' })), M).refused[0].error, /closed period/); bad(ask(g, 'closeMuster', { workOrderId: wo, from: day(-5), to: day(-1) }), /already closed/);
  no(change(g, 'hr', 'Work_Order_Rates', g.table('Work_Order_Rates').at(-1).rateLineId, { rate: 5 }), /closed period/);
  no(one(g, 'hr', 'Contract_Advances', 'create', { contractorId: con, date: day(-3), amount: 1000, recoveryPlan: 'soon' }), /recovery plan/); const adv = saved(one(g, 'hr', 'Contract_Advances', 'create', { contractorId: con, date: day(-3), amount: 1000, recoveryPlan: '10%' })).key;
  const c = { code: code(), workOrderId: wo, period: p }, made = fine(ask(g, 'makeBill', c)); assert.equal(fine(ask(g, 'makeBill', c)).bill, made.bill); bad(ask(g, 'makeBill', { workOrderId: wo, period: p }), /cannot be billed twice/);
  // 0.5 + 2 days at 1000 before the new rate, then 3 days at 1100 and 2 overtime hours at 150
  let b = row(g, 'Contract_Bills', made.bill); assert.equal(b.manDays, 5.5); assert.equal(b.amount, 2500 + 3300 + 300); assert.deepEqual([b.gst, b.tds, b.retention, b.recovery], [1098, 122, 305, 610]); assert.equal(b.net, 6100 + 1098 - 122 - 305 - 610);
  bad(ask(g, 'reopenMuster', { workOrderId: wo, period: p, reason: 'Mistake' }), /Cancel that bill/); no(change(g, 'hr', 'Contract_Bills', made.bill, { net: 1 }), /filled by the system/); no(change(g, 'hr', 'Contract_Bills', made.bill, { recovery: 1001 }), /Only 1000/); no(change(g, 'hr', 'Contract_Bills', made.bill, { status: 'Approved' }), /Admin approves/);
  const l = saved(one(g, 'hr', 'Bill_Lines', 'create', { billId: made.bill, trade: 'Lump sum work', amount: 900 })); assert.equal(l.also[0].record.amount, 7000); assert.equal(row(g, 'Contract_Bills', made.bill).gst, 1260); no(cancel(g, 'hr', 'Bill_Lines', g.table('Bill_Lines')[0].billLineId), /closed muster/);
  saved(change(g, 'hr', 'Contract_Bills', made.bill, { recovery: 700, status: 'Checked' })); no(change(g, 'hr', 'Contract_Bills', made.bill, { otherDeductions: 5 }), /Take it back/); no(cancel(g, 'hr', 'Bill_Lines', l.key), /is checked/);
  fine(decide(g, 'Contract_Bills', made.bill, 'approve')); assert.equal(row(g, 'Contract_Advances', adv).balance, 300); assert.equal(row(g, 'Contract_Advances', adv).status, 'Open'); no(cancel(g, 'hr', 'Contract_Bills', made.bill), /approved by Admin/); no(cancel(g, 'hr', 'Contract_Advances', adv), /already recovered/);
  b = row(g, 'Contract_Bills', made.bill); const pay = (list, more = {}) => change(g, 'hr', 'Contract_Bills', made.bill, { payments: list, ...more }); no(pay([{ date: day(0), amount: 100 }]), /bank reference/); no(pay([{ date: day(0), amount: b.net + 1, reference: 'UTR9' }]), /still to be paid/); saved(pay([{ date: day(0), amount: 1000, reference: 'UTR9' }])); assert.equal(row(g, 'Contract_Bills', made.bill).status, 'Part paid');
  const list = row(g, 'Contract_Bills', made.bill).payments; no(pay([{ ...list[0], amount: 5 }]), /cannot be changed/); saved(pay(list.concat({ date: day(0), amount: b.net - 1000, reference: 'UTR10' }))); assert.equal(row(g, 'Contract_Bills', made.bill).status, 'Paid');
  // a lump-sum bill above the value of the work order, and one that is returned
  const lump = fine(ask(g, 'makeBill', { workOrderId: wo, period: 'Final work', lumpSum: true })).bill; no(change(g, 'hr', 'Contract_Bills', lump, { status: 'Checked' }), /no line/); saved(one(g, 'hr', 'Bill_Lines', 'create', { billId: lump, trade: 'Dismantling', amount: 2000 })); saved(change(g, 'hr', 'Contract_Bills', lump, { status: 'Checked' })); assert.equal(decide(g, 'Contract_Bills', lump, 'approve').code, 'OVER_VALUE'); fine(decide(g, 'Contract_Bills', lump, 'return', 'Split it')); assert.equal(row(g, 'Contract_Bills', lump).note, 'Split it'); saved(change(g, 'hr', 'Contract_Bills', lump, { status: 'Draft' }));
  no(cancel(g, 'hr', 'Contractors', con), /1 active worker/); no(cancel(g, 'hr', 'Work_Orders', wo), /Close it instead/);
});

test('R-CE-06, R-CE-07 a bill for measured work of a contractor with an open advance: it starts at 0, follows the plan and keeps what HR typed', () => {
  const g = readyGoogle(), wo = g.table('Work_Orders')[0], con = wo.contractorId, bill = b => row(g, 'Contract_Bills', b), sums = b => [bill(b).amount, bill(b).recovery, bill(b).net];
  const line = (b, amount) => saved(one(g, 'hr', 'Bill_Lines', 'create', { billId: b, trade: 'Measured work', amount })).key, make = period => fine(ask(g, 'makeBill', { workOrderId: wo.workOrderId, period, lumpSum: true })).bill;
  saved(one(g, 'hr', 'Contract_Advances', 'create', { contractorId: con, date: day(-3), amount: 3000, recoveryPlan: '1000' }));
  const a = make('Stage one'); assert.deepEqual(sums(a), [0, 0, 0]); saved(change(g, 'hr', 'Contract_Bills', a, { gstPercent: 0, tdsPercent: 0, retentionPercent: 0 }));
  const first = line(a, 400); assert.deepEqual(sums(a), [400, 400, 0], 'never more than the bill'); const second = line(a, 1600); assert.deepEqual(sums(a), [2000, 1000, 1000], 'the plan');
  saved(change(g, 'hr', 'Contract_Bills', a, { recovery: 500 })); line(a, 100); assert.deepEqual(sums(a), [2100, 500, 1600], 'what HR typed stays');
  saved(cancel(g, 'hr', 'Bill_Lines', second)); assert.deepEqual(sums(a), [500, 500, 0]); saved(cancel(g, 'hr', 'Bill_Lines', first)); assert.deepEqual(sums(a), [100, 100, 0]);
  saved(change(g, 'hr', 'Contract_Bills', a, { otherDeductions: 50 })); assert.deepEqual(sums(a), [100, 100, -50], 'a draft may be below 0 for a moment'); no(change(g, 'hr', 'Contract_Bills', a, { status: 'Checked' }), /deductions are more than the bill/); saved(change(g, 'hr', 'Contract_Bills', a, { recovery: 50 })); assert.deepEqual(sums(a), [100, 50, 0]);
});

test('R-HO-07 an agency that the Gate added is completed by HR', () => {
  const g = readyGoogle(), d = saved(one(g, 'gate', 'Agency_Drafts', 'create', { agency: 'Gate Agency', workOrder: 'G-1' })).key;
  saved(one(g, 'hr', 'Contractors', 'create', { agency: 'Gate Agency', agencyDraftId: d })); assert.equal(row(g, 'Agency_Drafts', d).status, 'Completed');
});

test('R-HR-09 a transfer changes the site, and the card must be printed again', () => {
  const g = readyGoogle(); saved(change(g, 'hr', 'Employees', FITTER, { site: 'Site A', cardReprint: false }));
  no(one(g, 'hr', 'Site_Transfers', 'create', { empId: FITTER, to: 'site a', date: day(0) }), /already at/); const t = saved(one(g, 'hr', 'Site_Transfers', 'create', { empId: FITTER, to: 'Site B', date: day(0) })).key;
  const w = row(g, 'Employees', FITTER); assert.equal(w.site, 'Site B'); assert.equal(w.cardReprint, true); assert.equal(row(g, 'Site_Transfers', t).from, 'Site A'); saved(cancel(g, 'hr', 'Site_Transfers', t)); assert.equal(row(g, 'Employees', FITTER).site, 'Site A');
  no(change(g, 'hr', 'Employees', FITTER, { cardCode: 'AAAAAA' }), /filled by the system/);
});

test('PUB-01 to PUB-06 registration: only sends, never reads, and becomes a worker with documents', () => {
  const g = readyGoogle(), f = form(), r = fine(g.post({ action: 'register', ...f })); assert.deepEqual(Object.keys(r).sort(), ['ok', 'regId', 'time']); assert.equal(fine(g.post({ action: 'register', ...f })).regId, r.regId); assert.equal(g.table('Registrations').length, 1);
  bad(g.post({ action: 'register', ...form({ consent: false }) }), /declaration/); bad(g.post({ action: 'register', ...form({ identity: { ...f.identity, aadhaar: '1234' } }) }), /12-digit/); bad(g.post({ action: 'register', ...form({ files: { photo: JPG } }) }), /needed/); bad(g.post({ action: 'register', ...form({ files: { ...f.files, bank: 'data:text/html;base64,PGh0bWw+' } }) }), /JPG, PNG and PDF/);
  // the sync gives no identity number, and only HR opens it, with a line in the log
  const seen = JSON.stringify(g.as('hr', 'changes').rows); assert.ok(seen.includes('Rakesh Example')); assert.ok(!seen.includes(AADHAAR) && !seen.includes('001234567890')); assert.ok(!JSON.stringify(g.as('admin', 'changes').rows).includes('Rakesh')); assert.ok(!JSON.stringify(g.as('gate', 'changes').rows).includes('Rakesh')); assert.ok(!JSON.stringify(g.table('Change_History_HR')).includes(AADHAAR));
  const id = g.table('Registrations')[0].recordId, open = fine(ask(g, 'openRegistration', { recordId: id })); assert.equal(open.identity.aadhaar, AADHAAR); assert.match(open.photo, /^data:image\/jpeg/); assert.equal(open.files.length, 5); assert.equal(audit(g, 'REGISTRATION_OPENED').length, 1); assert.ok(!ask(g, 'openRegistration', { recordId: id }, 'admin').ok); assert.match(fine(ask(g, 'openRegistrationFile', { recordId: id, kind: 'bank' })).name, /^04_Bank/);
  const c = { code: code(), recordId: id, worker: { category: 'Daily', dailyRate: 700, bata: 50, joinDate: day(-1) } }, a = fine(ask(g, 'approveRegistration', c)); assert.equal(a.empId, 'BHLS-OR-D-002'); assert.equal(fine(ask(g, 'approveRegistration', c)).empId, a.empId); assert.equal(g.table('Employees').length, 5);
  const w = row(g, 'Employees', a.empId); assert.equal(w.father, 'Father Example'); assert.equal(w.dailyRate, 700); assert.equal(w.regId, r.regId); assert.equal(w.account, '001234567890'); assert.deepEqual(g.table('Compliance').filter(x => x.empId === a.empId).map(x => x.type + ' ' + x.status), ['Police Pending', 'Medical Pending', 'Trade Pending']);
  const docs = g.table('Vault_Documents').filter(x => x.reference === a.empId); assert.equal(docs.length, 5); const file = g.files[docs[0].fileId]; assert.equal(file.parent.name, a.empId + '_Rakesh_Example'); assert.equal(file.parent.parent.name, '02_Daily_Wages_Employees'); assert.match(file.name, /^01_Photo/);
  assert.equal(Object.keys(g.as('hr', 'photos', { ids: [a.empId, FITTER] }).photos).join(), a.empId);
  // the same person again
  const again = fine(g.post({ action: 'register', ...form() })); assert.match(row(g, 'Registrations', again.regId).duplicate, /BHLS-OR-D-002 \(same Aadhaar\)/); bad(ask(g, 'approveRegistration', { recordId: row(g, 'Registrations', again.regId).recordId, worker: { category: 'Daily' } }), /already registered/);
  no(change(g, 'hr', 'Registrations', again.regId, { status: 'Rejected' }), /reason/); no(change(g, 'hr', 'Registrations', again.regId, { status: 'Approved' }), /review window/); saved(change(g, 'hr', 'Registrations', again.regId, { status: 'Rejected', reason: 'Already here' })); assert.equal(row(g, 'Registrations', again.regId).decidedBy, 'Test hr');
  let last; for (let i = 0; i < 4; i++) last = g.post({ action: 'register', ...form() }); assert.equal(last.code, 'BUSY', 'one number cannot fill the list');
});

test('HR decides the category: a form without it is saved, a form of the old page too, and nobody is approved without a category', () => {
  const g = readyGoogle(), send_ = (last, wanted) => { const f = form({ personal: { ...form().personal, phone: MOBILE.slice(0, 9) + last }, identity: { ...form().identity, aadhaar: other(last) } }); f.trade = { ...f.trade }; delete f.trade.wanted; if (wanted) Object.assign(f.trade, wanted); return row(g, 'Registrations', fine(g.post({ action: 'register', ...f })).regId); };
  const now_ = send_('1'), old = send_('2', { wanted: 'Contract', agency: 'Test Works', workOrder: 'W-1' }); assert.equal(now_.trade.wanted, ''); assert.deepEqual([old.trade.wanted, old.trade.agency], ['Contract', 'Test Works']);
  const count = g.table('Employees').length; for (const r of [now_, old]) for (const worker of [{}, { category: '' }, { category: 'Other' }]) bad(ask(g, 'approveRegistration', { recordId: r.recordId, worker }), /./); assert.equal(g.table('Employees').length, count); assert.equal(row(g, 'Registrations', now_.regId).status, 'New');
  assert.match(fine(ask(g, 'approveRegistration', { recordId: now_.recordId, worker: { category: 'Monthly' } })).empId, /-M-/); assert.match(fine(ask(g, 'approveRegistration', { recordId: old.recordId, worker: { category: 'Daily' } })).empId, /-D-/, 'the choice of HR counts, not the old form');
});

test('A rejected registration is erased by HR at once, or by the daily job after 90 days', () => {
  const g = readyGoogle(), send_ = last => { const r = fine(g.post({ action: 'register', ...form({ personal: { ...form().personal, phone: MOBILE.slice(0, 9) + last }, identity: { ...form().identity, aadhaar: other(last) } }) })); return row(g, 'Registrations', r.regId); }, a = send_('1'), b = send_('2'), c = send_('3'), d = send_('4');
  assert.ok(!JSON.stringify(g.table('Change_History_HR')).includes('Rakesh'), 'new history lines hold no details');
  // a line as an older version had written it
  const cells = g.sheet('hr', 'Change_History_HR').cells, at = D.columns('Change_History_HR').findIndex(x => x.name === 'changes'), line = cells.find(l => l && l.includes(a.recordId)); line[at] = JSON.stringify({ language: 'or', personal: a.personal, trade: a.trade }); assert.ok(JSON.stringify(cells).includes('Rakesh'));
  const erase = (r, more = {}, seat = 'hr') => ask(g, 'eraseRegistration', { recordId: r.recordId, reason: 'Sent as a trial', ...more }, seat), files = r => Object.values(r.files).map(f => g.files[f.fileId]);
  bad(erase(a), /Only the details of a rejected/); for (const r of [a, b, d]) saved(change(g, 'hr', 'Registrations', r.regId, { status: 'Rejected', reason: 'Not needed' }));
  assert.ok(!erase(a, {}, 'admin').ok); assert.ok(!erase(a, {}, 'gate').ok); bad(erase(a, { reason: '' }), /reason/); const seen = g.as('hr', 'changes').since;
  const ap = fine(ask(g, 'approveRegistration', { recordId: c.recordId, worker: { category: 'Daily' } })); bad(erase(c), /Only the details of a rejected/);
  const same = { code: code() }, done = fine(erase(a, same)), after = row(g, 'Registrations', a.regId); assert.equal(fine(erase(a, same)).regId, a.regId, 'the same request again changes nothing'); assert.equal(audit(g, 'REGISTRATION_ERASED').length, 1);
  for (const k of ['personal', 'trade', 'identity', 'files']) assert.deepEqual(after[k], {}); assert.ok(after.erasedAt); assert.equal(after.status, 'Rejected'); assert.equal(after.reason, 'Not needed'); assert.ok(after.rev > a.rev); assert.ok(files(a).every(f => f.trashed)); assert.deepEqual(done.rows[0][1].personal, {});
  assert.ok(!JSON.stringify(cells.filter(l => l && l.includes(a.recordId))).includes('Rakesh')); assert.ok(g.table('Change_History_HR').some(h => h.recordId === a.recordId && h.operation === 'erase')); assert.ok(!JSON.stringify(audit(g, 'REGISTRATION_ERASED')).includes('Rakesh')); assert.deepEqual(g.as('hr', 'changes', { since: seen }).rows.filter(x => x[0] === 'Registrations' && x[1].regId === a.regId).map(x => x[1].personal), [{}]);
  fine(ask(g, 'openRegistration', { recordId: a.recordId })); fine(g.as('admin', 'checkAudit'));
  // the daily job: one is old enough, one is not, and a file that belongs to no registration
  const when_ = D.columns('Registrations').findIndex(x => x.name === 'updatedAt'), age = (r, n) => { g.sheet('hr', 'Registrations').cells.find(l => l && l.includes(r.regId))[when_] = new Date(Date.now() - n * 86400000).toISOString(); }; age(b, 91); age(d, 89);
  const folder = files(d)[0].parent, loose = [100, 10].map(n => { const f = folder.createFile({ name: 'left', bytes: [1], type: 'image/png' }); f.made = new Date(Date.now() - n * 86400000); return f; }); files(d)[0].made = new Date(0);
  g.run('dailyBackup()'); assert.ok(row(g, 'Registrations', b.regId).erasedAt); assert.ok(files(b).every(f => f.trashed)); assert.ok(!row(g, 'Registrations', d.regId).erasedAt); assert.ok(files(d).every(f => !f.trashed)); assert.deepEqual(loose.map(f => f.trashed), [true, false]);
  assert.equal(row(g, 'Employees', ap.empId).name, 'Rakesh Example'); assert.ok(files(c).every(f => !f.trashed)); assert.match(g.table('Jobs').find(j => j.job === 'Old registrations').detail, /^1 registrations erased, 1 loose/); assert.equal(g.table('Jobs').find(j => j.job === 'Backup').result, 'OK');
});
test('PUB-07 the card check needs the code of the card and shows four facts', () => {
  const g = readyGoogle(), w = row(g, 'Employees', FITTER), v = (id, check) => g.post({ action: 'verify', id, check }); assert.deepEqual({ ...v(FITTER, w.cardCode), time: 0 }, { ok: true, found: true, name: 'Sample Fitter', empId: FITTER, dept: 'Mechanical', status: 'Valid', time: 0 });
  for (const x of [v(FITTER, ''), v(FITTER, 'AAAAAA'), v('BHLS-OR-D-009', w.cardCode), v('', '')]) assert.deepEqual({ ...x, time: 0 }, { ok: true, found: false, time: 0 }); let r; for (let i = 0; i < 70; i++) r = v(FITTER, 'AAAAAA'); assert.equal(r.code, 'BUSY');
});

test('R-HR-03 HR sees how many tools a worker still has', () => {
  const g = readyGoogle(); saved(one(g, 'store', 'Loans', 'create', { itemId: 'SAMPLE-001', empId: FITTER, qty: 1, due: day(3) })); const r = g.as('hr', 'changes'); assert.deepEqual(r.openTools, { [FITTER]: 1 }); assert.equal(g.as('hr', 'changes', { toolsRev: r.toolsRev }).openTools, undefined); assert.equal(g.as('gate', 'changes').openTools, undefined);
});

test('HR-06 backup file, Clear All with PIN and words, and import', () => {
  const g = readyGoogle(), pin = g.pins.hr; mark(g, month(ENGINEER, MONTH)); fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' })); fine(decide(g, 'Pay_Runs', MONTH + '|Monthly', 'approve')); saved(one(g, 'hr', 'Requisitions', 'create', { role: 'Welder' }));
  bad(ask(g, 'hrExport', { pin: '000111' }), /PIN is not correct/); assert.equal(audit(g, 'PIN_WRONG').length, 1); const file = fine(ask(g, 'hrExport', { pin })).file; assert.equal(file.tables.Employees.length, 4); assert.ok(file.tables.Attendance.length > 27);
  bad(ask(g, 'clearHr', { pin, confirm: 'yes' }), /CLEAR ALL/); const files = Object.keys(g.files).length, c = fine(ask(g, 'clearHr', { pin, confirm: 'CLEAR ALL' })); assert.ok(c.cleared > 30); assert.equal(Object.keys(g.files).length, files + 5, 'a backup first'); assert.ok(g.table('Employees').every(e => e.status === 'Cancelled')); assert.equal(row(g, 'Pay_Runs', MONTH + '|Monthly').status, 'Approved'); assert.equal(g.table('Pay_Lines')[0].status, 'Active');
  bad(ask(g, 'hrImport', { pin, confirm: 'IMPORT', file: { ...file, environment: 'LIVE' } }), /made in LIVE/); const i = fine(ask(g, 'hrImport', { pin, confirm: 'IMPORT', file })); assert.equal(i.imported, c.cleared); assert.equal(row(g, 'Employees', FITTER).status, 'Active'); assert.equal(row(g, 'Requisitions', 'REQ-001').status, 'Open'); assert.equal(fine(ask(g, 'hrImport', { pin, confirm: 'IMPORT', file })).imported, 0);
  // into an empty database
  const h = readyGoogle(); h.sheet('hr', 'Employees').cells.splice(1); assert.ok(fine(ask(h, 'hrImport', { pin, confirm: 'IMPORT', file })).imported >= 4); assert.equal(row(h, 'Employees', FITTER).name, 'Sample Fitter');
});

test('Phase 3 done: one worker of each category goes from registration to payment', () => {
  const g = readyGoogle(), first = MONTH + '-01', join = (wanted, name, last, worker) => { const phone = MOBILE.slice(0, 9) + last, r = fine(g.post({ action: 'register', ...form({ personal: { ...form().personal, name, phone }, identity: { ...form().identity, aadhaar: other(last) }, trade: { ...form().trade, wanted } }) })), reg = row(g, 'Registrations', r.regId); assert.equal(reg.trade.wanted, wanted); return fine(ask(g, 'approveRegistration', { recordId: reg.recordId, worker: { category: wanted, joinDate: first, ...worker } })).empId; };
  const wo = saved(one(g, 'hr', 'Work_Orders', 'create', { contractorId: 'CON-001', number: 'LAST-MONTH', start: first, end: day(30), value: 100000, taxTreatment: 'GST added to the bill' })).key; saved(one(g, 'hr', 'Work_Order_Rates', 'create', { workOrderId: wo, trade: 'Fitter', rate: 900, startDate: first }));
  const m = join('Monthly', 'Mohan Example', 1, { basic: 18000, da: 0, hra: 4000 }), d = join('Daily', 'Deepa Example', 2, { dailyRate: 800, bata: 50 }), c = join('Contract', 'Chetan Example', 3, { contractorId: 'CON-001', workOrderId: wo });
  mark(g, month(m, MONTH).concat(month(d, MONTH))); const days = month(c, MONTH).filter(x => x.mark === 'P'); assert.equal(mark(g, days, { table: 'Contract_Muster' }).saved, days.length);
  for (const [category, who] of [['Monthly', m], ['Daily', d]]) {
    const id = fine(ask(g, 'submitPay', { month: MONTH, category })).run.payRunId; bad(ask(g, 'payBank', { payRunId: id }), /after Admin has approved/); fine(decide(g, 'Pay_Runs', id, 'approve'));
    assert.ok(!ask(g, 'payBank', { payRunId: id }, 'admin').ok, 'only HR'); const to = fine(ask(g, 'payBank', { payRunId: id })).list.find(x => x.empId === who), l = g.table('Pay_Lines').find(x => x.empId === who); assert.equal(to.account, '001234567890'); assert.ok(l.net > 0);
    fine(ask(g, 'payWages', { payRunId: id, date: day(0), method: 'NEFT', reference: 'UTR-' + who, lines: [{ slipNo: l.slipNo, amount: l.net }] })); assert.equal(Y.due(g.table('Pay_Lines').find(x => x.empId === who)), 0); assert.ok(!fine(ask(g, 'payBank', { payRunId: id })).list.some(x => x.empId === who), 'a paid worker is not in the next bank file');
  }
  assert.ok(!g.table('Pay_Lines').some(l => l.empId === c), 'R-CE-03 a contract worker is never on the payroll');
  const period = fine(ask(g, 'closeMuster', { workOrderId: wo, from: first, to: END })).period, bill = fine(ask(g, 'makeBill', { workOrderId: wo, period })).bill; assert.equal(row(g, 'Contract_Bills', bill).manDays, days.length); saved(change(g, 'hr', 'Contract_Bills', bill, { status: 'Checked' })); fine(decide(g, 'Contract_Bills', bill, 'approve'));
  saved(change(g, 'hr', 'Contract_Bills', bill, { payments: [{ date: day(0), amount: row(g, 'Contract_Bills', bill).net, reference: 'UTR-C' }] })); assert.equal(row(g, 'Contract_Bills', bill).status, 'Paid');
});

test('A man-day that was cleared can be marked again, and takes the work order of that time', () => {
  const g = readyGoogle(), M = { table: 'Contract_Muster' }, at = mark => ({ empId: HELPER, date: day(0), mark }), only = () => g.table('Contract_Muster'); mark(g, [at('P')], M); assert.equal(only()[0].manDay, 1);
  mark(g, [at('')], M); assert.ok(!only()[0].manDay); assert.equal(mark(g, [at('HD')], M).saved, 1); assert.equal(only().length, 1); assert.equal(only()[0].manDay, 0.5); assert.equal(only()[0].workOrderId, row(g, 'Employees', HELPER).workOrderId);
});

test('An interrupted approval, leave and bill are finished by the same request', () => {
  for (const stop of [1, 3, 5, 7, 9, 12, 15, 18, 22]) {
    const g = readyGoogle(), r = fine(g.post({ action: 'register', ...form() })), c = { code: code(), recordId: row(g, 'Registrations', r.regId).recordId, worker: { category: 'Monthly', basic: 10000 } }; g.writes = 0; g.failAfterWrites = stop; ask(g, 'approveRegistration', c); g.failAfterWrites = Infinity; const id = fine(ask(g, 'approveRegistration', c)).empId;
    assert.equal(g.table('Employees').filter(e => e.name === 'Rakesh Example').length, 1, 'stopped after ' + stop); assert.equal(g.table('Compliance').filter(e => e.empId === id).length, 3); assert.equal(g.table('Vault_Documents').length, 5); assert.equal(g.table('Registrations')[0].status, 'Approved');
  }
});
});
