/* The numbers of HR start again after Clear All, and an old number never leads to a new person. With the Google stand-in; every person is invented. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';
import * as W from './browser.mjs';

const D = createRequire(import.meta.url)('../shared/dictionary.js'), Y = createRequire(import.meta.url)('../shared/payroll.js');
const day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10), now = () => new Date().toISOString(), PNG = 'data:image/png;base64,iVBORw0KGgoAAAA=';
const send = (g, seat, table, operation, data, more = {}) => { const r = g.as(seat, 'save', { entries: [{ code: code(), table, operation, data, at: now(), ...more }] }); assert.ok(r.ok, r.error); return r.results[0]; };
const make = (g, seat, table, data, more) => { const r = send(g, seat, table, 'create', data, more); assert.equal(r.state, 'saved', r.error); return r.key; };
const row = (g, table, id) => g.table(table).find(r => r[D.TABLES[table].key] === id);
const change = (g, seat, table, id, data) => { const r = row(g, table, id), x = send(g, seat, table, 'update', data, { recordId: r.recordId, base: r.version }); assert.equal(x.state, 'saved', x.error); };
const ask = (g, action, body = {}, seat = 'hr') => g.as(seat, action, { code: code(), at: now(), ...body }), fine = r => { assert.ok(r.ok, r.error); return r; };
const clear = g => fine(ask(g, 'clearHr', { pin: g.pins.hr, confirm: 'CLEAR ALL' })), hired = (g, category, name, more = {}) => make(g, 'hr', 'Employees', { category, name, joinDate: day(-200), ...more });
const passes = g => { g.run('dailyBackup()'); assert.match(g.run('checkEverything()'), /EVERY LINE PASSED/); };
const FITTER = 'BHLS-OR-D-001', ENGINEER = 'BHLS-OR-M-001';
/** The sample workers with entries in every department. */
const used = () => {
  const g = readyGoogle(); fine(ask(g, 'markDays', { marks: [{ empId: FITTER, date: day(-1), mark: 'P' }] })); make(g, 'hr', 'Requisitions', { role: 'Welder' }); make(g, 'hr', 'Leaves', { empId: FITTER, leaveType: 'Casual Leave', from: day(3), to: day(3) });
  make(g, 'gate', 'Worker_Movements', { empId: FITTER, timeIn: now() }); fine(ask(g, 'upload', { file: PNG, folder: 'daily', category: 'Medical certificate', title: 'Paper of the old fitter', reference: FITTER }));
  const l = make(g, 'store', 'Loans', { itemId: 'SAMPLE-001', empId: FITTER, qty: 1, due: day(3) }); make(g, 'store', 'Loan_Returns', { loanId: l, qty: 1, condition: 'Good' }); return g;
};

describe('Numbers of HR', { concurrency: 4 }, () => {
let site, browser;
before(async () => { site = await W.serve(); browser = await W.startBrowser(); });
after(async () => { await browser.close(); site.server.close(); site.server.closeAllConnections(); });

test('After Clear All every number series of HR starts at the first number, and the other departments go on', () => {
  const g = used(), moved = g.table('Worker_Movements')[0], first = Object.keys(D.TABLES).filter(t => D.TABLES[t].db === 'hr' && D.TABLES[t].series), c = clear(g); assert.equal(c.held, 0); assert.ok(c.cleared > 5);
  for (const x of g.table('Counters').filter(x => first.some(t => x.series.startsWith(D.SERIES[D.TABLES[t].series].text.split('{')[0])))) assert.equal(x.nextNumber, 1, x.series);
  assert.equal(hired(g, 'Monthly', 'New Engineer'), ENGINEER); assert.equal(hired(g, 'Daily', 'New Fitter'), FITTER); assert.equal(make(g, 'hr', 'Contractors', { agency: 'New Works' }), 'CON-001'); assert.equal(make(g, 'hr', 'Requisitions', { role: 'Rigger' }), 'REQ-001'); assert.equal(make(g, 'hr', 'Leaves', { empId: FITTER, leaveType: 'Casual Leave', from: day(3), to: day(3) }), 'LV-0001');
  assert.equal(make(g, 'gate', 'Worker_Movements', { empId: FITTER, timeIn: now() }), 'MOV-00002', 'a number of the Gate goes on'); assert.equal(make(g, 'store', 'Loans', { itemId: 'SAMPLE-001', empId: FITTER, qty: 1, due: day(3) }), 'LN-00002');
  // what belongs to the person before stays with that person, and nothing of it reaches the new one
  const old = FITTER + '-OLD1', m = g.table('Worker_Movements')[0]; assert.equal(m.empId, old); assert.deepEqual([m.operator, m.seat, m.updatedAt], [moved.operator, moved.seat, moved.updatedAt], 'the guard who made the entry stays');
  assert.equal(row(g, 'Employees', old).name, 'Sample Fitter'); assert.equal(g.table('Loans')[0].empId, old); assert.equal(g.table('Vault_Documents').find(d => d.title === 'Paper of the old fitter').reference, old); assert.equal(g.table('Attendance')[0].attendanceId, day(-1) + '|' + old);
  fine(ask(g, 'markDays', { marks: [{ empId: FITTER, date: day(-1), mark: 'A' }] })); assert.deepEqual(g.table('Attendance').map(a => [a.empId, a.mark, a.status]), [[old, 'P', 'Cancelled'], [FITTER, 'A', 'Active']]);
  // the folder of the old papers is not the folder of the new worker
  fine(ask(g, 'upload', { file: PNG, folder: 'daily', category: 'Medical certificate', title: 'New paper', reference: FITTER })); const at = t => g.files[g.table('Vault_Documents').find(d => d.title === t).fileId].parent.name; assert.match(at('Paper of the old fitter'), /^BHLS-OR-D-001-OLD1_Sample/); assert.match(at('New paper'), /^BHLS-OR-D-001_New/);
  passes(g);
});

test('With the Google Sheets switched on the check finds every row as the portal wrote it, also right after Clear All and after an import', () => {
  const g = readyGoogle({ sheets: true }); fine(ask(g, 'markDays', { marks: [{ empId: FITTER, date: day(-1), mark: 'P' }] })); make(g, 'gate', 'Worker_Movements', { empId: FITTER, timeIn: now() }); fine(ask(g, 'upload', { file: PNG, folder: 'daily', category: 'Medical certificate', title: 'Paper', reference: FITTER }));
  const good = when => { const r = JSON.parse(g.run('JSON.stringify(sheetCheck_())')); assert.deepEqual(r.bad, [], when); assert.equal(r.from.length, 5); }, file = fine(ask(g, 'hrExport', { pin: g.pins.hr })).file; clear(g); good('after Clear All'); hired(g, 'Daily', 'New Fitter'); good('with a new worker');
  const h = g.as('admin', 'history', { table: 'Worker_Movements', recordId: g.table('Worker_Movements')[0].recordId }).history.at(-1); assert.deepEqual([h.operation, h.seat, h.changes.empId], ['update', 'hr', [FITTER, FITTER + '-OLD1']]);
  clear(g); fine(ask(g, 'hrImport', { pin: g.pins.hr, confirm: 'IMPORT', file })); good('after the import'); passes(g);
});

test('A worker row that was deleted by hand in the sheet leaves nothing for the next worker with that number', () => {
  const g = used(); make(g, 'hr', 'Compliance', { empId: FITTER, type: 'Trade', reference: 'T-1' }); const s = g.sheet('hr', 'Employees'); s.deleteRow(row(g, 'Employees', FITTER)._row); assert.match(g.run('checkEverything()'), /FAIL \| Every link leads to a record/);
  clear(g); assert.equal(hired(g, 'Daily', 'New Fitter'), FITTER); for (const [t, k] of [['Compliance', 'empId'], ['Attendance', 'empId'], ['Worker_Movements', 'empId'], ['Loans', 'empId'], ['Vault_Documents', 'reference']]) assert.ok(!g.table(t).some(r => r[k] === FITTER), t);
});

test('Rows that somebody typed by hand in the sheet, and records with an empty field, do not stop Clear All in the middle', () => {
  const g = used(), type = (db, t, vals, at) => { const sh = g.sheet(db, t), cols = D.columns(t).map(c => c.name), l = at || sh.getLastRow() + 1; for (const k in vals) sh.getRange(l, cols.indexOf(k) + 1).setValue(vals[k]); };
  make(g, 'hr', 'Compliance', { empId: FITTER, type: 'Trade', reference: 'T-1' }); type('hr', 'Compliance', { type: '' }, g.table('Compliance')[0]._row);
  type('hr', 'Leaves', { leaveId: 'LV-4' }); type('hr', 'Leaves', { empId: FITTER }); type('hr', 'Employees', { name: 'Typed by hand', empId: 'BHLS-OR-D-009' }); type('gate', 'Worker_Movements', { empId: FITTER });
  clear(g); for (const [t, k] of [['Employees', 'empId'], ['Leaves', 'empId'], ['Compliance', 'empId'], ['Worker_Movements', 'empId'], ['Loans', 'empId']]) assert.ok(!g.table(t).some(r => /^BHLS-OR-D-00\d$/.test(r[k])), t);
  assert.equal(g.table('Leaves').find(l => /^LV-4/.test(l.leaveId)).leaveId, 'LV-4-OLD1'); assert.equal(g.table('Compliance')[0].status, 'Cancelled');
  assert.equal(hired(g, 'Daily', 'New Fitter'), FITTER); assert.equal(make(g, 'hr', 'Leaves', { empId: FITTER, leaveType: 'Casual Leave', from: day(3), to: day(3) }), 'LV-0001');
  clear(g); assert.equal(hired(g, 'Daily', 'Next Fitter'), FITTER); const seen = g.run('checkEverything()'); assert.match(seen, /PASS \| Next numbers are free/); assert.match(seen, /used twice: Leaves without a number\n/, 'only the row that was typed without a number is named');
});

test('The old card is refused, the new card is good', () => {
  const g = readyGoogle(), was = row(g, 'Employees', FITTER).cardCode; clear(g); hired(g, 'Daily', 'New Fitter'); const see = check => g.post({ action: 'verify', id: FITTER, check });
  assert.equal(see(was).found, false); assert.equal(see(row(g, 'Employees', FITTER).cardCode).name, 'New Fitter'); assert.equal(g.post({ action: 'verify', id: FITTER + '-OLD1', check: was }).found, false);
});

test('A number with approved pay or money entries is never given to another person', () => {
  const g = readyGoogle(), MONTH = Y.addMonths(day(0).slice(0, 7), -1); fine(ask(g, 'markDays', { marks: Y.dates(MONTH + '-01', Y.monthEnd(MONTH)).map(date => ({ empId: ENGINEER, date, mark: Y.isSunday(date) ? 'WO' : 'P' })) })); fine(ask(g, 'submitPay', { month: MONTH, category: 'Monthly' }));
  const run = g.table('Pay_Runs')[0]; fine(ask(g, 'decide', { table: 'Pay_Runs', recordId: run.recordId, version: run.version, decision: 'approve' }, 'admin')); const slips = g.table('Pay_Lines'), c = clear(g); assert.equal(c.held, slips.length); assert.deepEqual(g.table('Pay_Lines'), slips, 'approved pay is not touched');
  assert.equal(row(g, 'Employees', ENGINEER).status, 'Cancelled'); const most = Math.max(...slips.map(l => Number(l.empId.slice(-3)))); assert.equal(hired(g, 'Monthly', 'New Engineer'), 'BHLS-OR-M-' + String(most + 1).padStart(3, '0')); assert.equal(hired(g, 'Daily', 'New Fitter'), FITTER, 'the other series starts again');
  make(g, 'admin', 'Wallets', { name: 'Holder', kind: 'Person', empId: FITTER }); assert.equal(clear(g).held, slips.length + 1); assert.equal(hired(g, 'Daily', 'Third Fitter'), 'BHLS-OR-D-002'); passes(g);
});

test('Clear All again, and a run that Google stopped half way, lose no person', () => {
  const g = used(); clear(g); hired(g, 'Daily', 'Second Fitter'); make(g, 'gate', 'Worker_Movements', { empId: FITTER, timeIn: now() }); clear(g); assert.equal(hired(g, 'Daily', 'Third Fitter'), FITTER);
  assert.deepEqual(g.table('Employees').filter(e => e.empId.startsWith(FITTER)).map(e => [e.empId, e.name]), [[FITTER + '-OLD1', 'Sample Fitter'], [FITTER + '-OLD2', 'Second Fitter'], [FITTER, 'Third Fitter']]); assert.deepEqual(g.table('Worker_Movements').map(m => m.empId), [FITTER + '-OLD1', FITTER + '-OLD2']); passes(g);
  for (let n = 1; n < 40; n += 3) {
    const h = used(); let left = n; h.run('dailyBackup = function () { return { files: [] }; }'); h.onCall = (t, what) => { if (['Employees', 'Loans', 'Worker_Movements', 'Attendance', 'Compliance', 'Counters', 'Vault_Documents'].includes(t) && --left === 0) throw new Error('Google stopped'); };
    const r = ask(h, 'clearHr', { pin: h.pins.hr, confirm: 'CLEAR ALL' }); h.onCall = null; if (r.ok) continue; clear(h); assert.equal(hired(h, 'Daily', 'New Fitter'), FITTER); assert.equal(h.table('Worker_Movements')[0].empId, FITTER + '-OLD1', 'stopped at ' + n); assert.equal(row(h, 'Employees', FITTER + '-OLD1').name, 'Sample Fitter'); assert.equal(h.table('Loans')[0].empId, FITTER + '-OLD1');
  }
});

test('The backup file brings the old numbers back, but never over a new person', () => {
  const g = used(), file = fine(ask(g, 'hrExport', { pin: g.pins.hr })).file, load = () => ask(g, 'hrImport', { pin: g.pins.hr, confirm: 'IMPORT', file: structuredClone(file) }); clear(g); hired(g, 'Daily', 'New Fitter');
  const no = load(); assert.equal(no.ok, false); assert.match(no.error, /BHLS-OR-D-001 belongs to another record now.*Clear All first/); assert.equal(row(g, 'Employees', FITTER).name, 'New Fitter');
  clear(g); assert.ok(fine(load()).imported > 5); assert.equal(row(g, 'Employees', FITTER).name, 'Sample Fitter'); assert.equal(row(g, 'Employees', FITTER + '-OLD2').name, 'New Fitter'); assert.equal(g.table('Worker_Movements')[0].empId, FITTER); assert.equal(g.table('Loans')[0].empId, FITTER); assert.equal(g.table('Attendance')[0].attendanceId, day(-1) + '|' + FITTER);
  assert.equal(hired(g, 'Daily', 'Next Fitter'), 'BHLS-OR-D-002'); assert.equal(fine(load()).imported, 0); passes(g);
});

test('An entry that was made with the old worker list is refused with a clear message', () => {
  const g = readyGoogle(), before = now(), had = g.as('gate', 'changes').hrList; assert.equal(had, ''); g.clock += 60000; clear(g); hired(g, 'Daily', 'New Fitter'); const list = g.as('gate', 'changes').hrList; assert.match(list, /^1\|/);
  const go = more => send(g, 'gate', 'Worker_Movements', 'create', { empId: FITTER, timeIn: now() }, more), r = go({ hr: had }); assert.equal(r.state, 'refused'); assert.match(r.error, /started its numbers again.*BHLS-OR-D-001 can be another person/);
  assert.equal(go({ at: before }).state, 'refused', 'a page from before this rule: the time counts'); assert.equal(g.table('Worker_Movements').length, 0); assert.equal(go({ hr: list }).state, 'saved');
  assert.equal(send(g, 'gate', 'Visitors', 'create', { name: 'Test Visitor', host: 'Test Host', timeIn: now() }, { hr: had }).state, 'saved', 'an entry without a worker is not held up');
  assert.match(ask(g, 'markDays', { hr: had, marks: [{ empId: FITTER, date: day(0), mark: 'P' }] }).error, /started its numbers again/); assert.match(ask(g, 'upload', { hr: had, file: PNG, folder: 'daily', title: 'x', reference: FITTER }).error, /started its numbers again/);
});

test('A database that is restored from before a Clear All still leads to the right person', () => {
  const g = used(); g.run('dailyBackup()'); g.clock += 3600000; const at = Object.fromEntries(['gate', 'hr'].map(d => [d, Object.values(g.files).filter(f => new RegExp('^Backup_' + (d === 'hr' ? 'HR' : 'Gate') + '_').test(f.name)).at(-1).name]));
  clear(g); hired(g, 'Daily', 'New Fitter'); g.props.RESTORE_DB = 'gate'; g.props.RESTORE_FILE = at.gate; assert.match(g.run('restoreOneBackup()'), /EVERY TABLE MATCHES/); assert.equal(g.table('Worker_Movements')[0].empId, FITTER + '-OLD1');
  const list = g.props.REV_HR_LIST; g.props.RESTORE_DB = 'hr'; g.props.RESTORE_FILE = at.hr; assert.match(g.run('restoreOneBackup()'), /EVERY TABLE MATCHES/); assert.equal(row(g, 'Employees', FITTER).name, 'Sample Fitter'); assert.equal(g.table('Worker_Movements')[0].empId, FITTER); assert.equal(g.table('Loans')[0].empId, FITTER); assert.notEqual(g.props.REV_HR_LIST, list); assert.equal(hired(g, 'Daily', 'Next Fitter'), 'BHLS-OR-D-002'); passes(g);
});

test('In the portals: the Gate and the Store do not open the new worker with the old card, and a waiting entry is refused', async () => {
  const g = readyGoogle(), was = row(g, 'Employees', FITTER).cardCode, card = check => 'https://example.com/hr-verify.html?c=' + FITTER + '.' + check;
  const d = await W.device(browser, g, site.base + 'gate.html'), p = await d.page(); await W.signIn(p, g, 'gate'); await W.open(p); await W.settled(p); assert.deepEqual(await p.evaluate(t => { const c = window.BALSONS.qr.read(t); return [c.type, c.id]; }, card(was)), ['worker', FITTER]);
  await d.net(false); await p.evaluate(e => window.BALSONS.records.save('Worker_Movements', 'create', { empId: e, timeIn: new Date().toISOString() }), FITTER); clear(g); hired(g, 'Daily', 'New Fitter'); await d.net(true); await p.evaluate(() => window.BALSONS.records.sync());
  await W.until(p, () => window.BALSONS.records.status().refused === 1); assert.match(await p.evaluate(() => window.BALSONS.records.unsent()[0].error), /started its numbers again/); assert.equal(g.table('Worker_Movements').length, 0);
  await p.evaluate(() => window.BALSONS.records.sync()); await W.settled(p); const read = c => p.evaluate(t => window.BALSONS.qr.read(t).id, card(c)); assert.equal(await read(was), FITTER + ' (OLD CARD)'); assert.equal(await read(row(g, 'Employees', FITTER).cardCode), FITTER);
  await p.evaluate(t => window.BALSONS.ui.scan(t), card(was)); await p.waitForFunction(() => /OLD CARD\) is not in the HR list/.test(document.body.innerText)); assert.doesNotMatch(await p.innerText('.bp-win'), /New Fitter/); await p.click('.bp-win header button');
  await p.evaluate(t => window.BALSONS.ui.scan(t), card(row(g, 'Employees', FITTER).cardCode)); await p.waitForFunction(() => /New Fitter/.test((document.querySelector('.bp-win') || {}).innerText));
  assert.equal(await p.evaluate(async e => (await window.BALSONS.records.save('Worker_Movements', 'create', { empId: e, timeIn: new Date().toISOString() })).state, FITTER), 'saved'); assert.deepEqual(d.outside, []); await d.ctx.close();
});
});
