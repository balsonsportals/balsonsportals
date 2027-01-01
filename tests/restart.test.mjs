/* The one-time restart of the document numbers on 1 January 2027, gateway/once/restart_numbers.gs. With the Google stand-in; every person is invented. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';
import { CASH, BANK, move, person, pay } from './expense-data.mjs';

const D = createRequire(import.meta.url)('../shared/dictionary.js'), ONCE = readFileSync(new URL('../gateway/once/restart_numbers.gs', import.meta.url), 'utf8');
const day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10), now = () => new Date().toISOString(), PNG = 'data:image/png;base64,iVBORw0KGgoAAAA=', fine = r => { assert.ok(r.ok, r.error); return r; };
const send = (g, seat, table, operation, data, more = {}) => fine(g.as(seat, 'save', { entries: [{ code: code(), table, operation, data, at: now(), ...more }] })).results[0];
const make = (g, seat, table, data, more) => { const r = send(g, seat, table, 'create', data, more); assert.equal(r.state, 'saved', r.error); return r.key; };
const row = (g, table, id) => g.table(table).find(r => r[D.TABLES[table].key] === id), FY = make => make.match(/\d\d-\d\d/)[0];
const ready = options => { const g = readyGoogle({ purchase: true, ...options }); vm.runInContext(ONCE, g.context); return g; }, stopped = g => { const was = JSON.stringify(D.DATABASES.map(d => g.files[g.props['DB_' + d]].sheets.map(s => s.cells))); try { g.run('restartNumbers()'); } catch (e) { assert.equal(JSON.stringify(D.DATABASES.map(d => g.files[g.props['DB_' + d]].sheets.map(s => s.cells))), was, 'nothing was changed'); return e.message; } assert.fail('it ran'); };
const reserve = (g, series) => fine(g.as('gate', 'reserveNumbers', { series, count: 20 })).numbers;
const used = g => {
  for (const s of ['CHL', 'IN', 'OUT', 'VIS']) reserve(g, s);
  const c = make(g, 'admin', 'Challans', { date: day(0), type: 'Returnable', expectedBack: day(5) }); make(g, 'admin', 'Challan_Items', { ref: c, description: 'Chain block', qty: 2, unit: 'NOS' });
  make(g, 'gate', 'Visitors', { name: 'Sample Visitor', host: 'Sample Host', timeIn: now() }); fine(g.as('gate', 'upload', { code: code(), at: now(), file: PNG, folder: 'challans', title: 'Challan photo', reference: c }));
  const vendor = make(g, 'purchase', 'Vendors', { name: 'Sample Traders' }), order = make(g, 'purchase', 'Purchase_Orders', { vendorId: vendor, kind: 'Goods' });
  const m = move(g, 'Money received', '', BANK, 50000); move(g, 'Transfer', BANK, CASH, 20000); const w = person(g, 'Sample Holder'); move(g, 'Money given', CASH, w, 5000, { dueDate: day(3) }); const e = pay(g, w, [{ item: 'Lunch', amount: 300 }], { shop: 'Sample Mess' });
  fine(g.as('admin', 'upload', { code: code(), at: now(), department: 'expense', folder: 'bills', title: 'Bill of lunch', reference: e, file: PNG }));
  return { c, vendor, order, m, e, w };
};

test('Every paper of HR, Gate, Store and Expense starts at 1, Purchase goes on, and no record or link is lost', () => {
  const g = ready(), u = used(g), fy = FY(u.c), before = Object.fromEntries(Object.keys(D.TABLES).filter(t => D.TABLES[t].key).map(t => [t, g.table(t).length]));
  assert.match(g.run('restartNumbers()'), /NUMBERS STARTED AGAIN/); assert.match(g.run('restartCheck()'), /NEXT NUMBERS .*IN-1 /);
  for (const t in before) assert.equal(g.table(t).length, before[t], t);
  const c = row(g, 'Challans', u.c + '-OLD1'); assert.equal(c.status, 'Open'); assert.equal(g.table('Challan_Items')[0].ref, c.ref); assert.equal(g.table('Vault_Documents').find(d => d.title === 'Challan photo').reference, c.ref);
  assert.equal(g.table('Advances')[0].moveId, `BHLS-MNY-${fy}-0003-OLD1`); assert.equal(g.table('Expense_Lines')[0].expenseId, u.e + '-OLD1'); assert.equal(g.table('Vault_Documents').find(d => d.title === 'Bill of lunch').reference, u.e + '-OLD1');
  assert.equal(row(g, 'Purchase_Orders', u.order).vendorId, u.vendor); assert.ok(row(g, 'Wallets', u.w)); assert.ok(g.table('Employees').every(e => e.status === 'Cancelled' && /-OLD1$/.test(e.empId)));
  // the next ones
  assert.equal(make(g, 'hr', 'Employees', { category: 'Monthly', name: 'New Engineer', joinDate: day(0) }), 'BHLS-OR-M-001'); assert.deepEqual(reserve(g, 'CHL').slice(0, 1), [`BHLS-CHL-${fy}-0001`]); assert.equal(reserve(g, 'IN')[0], 'IN-0001'); assert.equal(reserve(g, 'VIS')[0], 'VIS-001');
  assert.equal(make(g, 'gate', 'Challans', { ref: `BHLS-CHL-${fy}-0001`, date: day(0), type: 'Non-Returnable' }), `BHLS-CHL-${fy}-0001`);
  assert.equal(move(g, 'Money received', '', BANK, 100), `BHLS-MNY-${fy}-0001`); assert.equal(pay(g, u.w, [{ item: 'Lunch', amount: 100 }], { shop: 'Sample Mess' }), `BHLS-EXP-${fy}-0001`); assert.equal(make(g, 'purchase', 'Purchase_Orders', { vendorId: u.vendor, kind: 'Goods' }), `BHLS-PO-${fy}-0002`, 'orders go on');
  g.run('dailyBackup()'); assert.match(g.run('checkEverything()'), /EVERY LINE PASSED/);
});
test('With the Google Sheets switched on the check still finds every row as the portal wrote it', () => {
  const g = ready({ sheets: true }); used(g); g.run('restartNumbers()'); g.run('dailyBackup()'); assert.match(g.run('checkEverything()'), /EVERY LINE PASSED/);
});
test('A number that a device had put aside before is refused, also when it is handed back late', () => {
  const g = ready(), old = reserve(g, 'IN'); g.run('restartNumbers()');
  const r = send(g, 'gate', 'Material_Inward', 'create', { ref: old[4], date: day(0), party: 'Sample', description: 'Rope', qty: 1, unit: 'NOS' }); assert.equal(r.state, 'refused'); assert.match(r.error, /was not reserved/);
  assert.equal(fine(g.as('gate', 'returnNumbers', { numbers: old })).noted, 0); assert.equal(reserve(g, 'IN')[0], 'IN-0001');
});
test('A second run is safe and marks with the next ending', () => {
  const g = ready(), u = used(g); g.run('restartNumbers()'); const c = make(g, 'admin', 'Challans', { date: day(0), type: 'Non-Returnable' }); assert.match(c, /-0001$/); g.run('restartNumbers()');
  assert.ok(row(g, 'Challans', u.c + '-OLD1')); assert.ok(row(g, 'Challans', c + '-OLD2') || row(g, 'Challans', c + '-OLD1')); assert.equal(new Set(g.table('Challans').map(x => x.ref)).size, 2); g.run('dailyBackup()'); assert.match(g.run('checkEverything()'), /EVERY LINE PASSED/);
});
test('In LIVE it runs only when exactly the counted records stand there, and stops before any change otherwise', () => {
  const expects = x => `RESTART_EXPECTS.TEST = ${JSON.stringify(x)}`, g = ready();
  g.run(expects({})); assert.match(stopped(g), /Employees has \d+ records, not 0/);
  g.run("setJson_('SYNC_gate', { at: 1, waiting: 2 })"); assert.match(stopped(g), /gate has 2 entries waiting/); g.run("delProp_('SYNC_gate')"); g.run('RESTART_EXPECTS.TEST = null');
  const emp = g.table('Employees').find(e => e.category === 'Daily').empId; make(g, 'store', 'Loans', { itemId: 'SAMPLE-001', empId: emp, qty: 1, due: day(3) }); assert.match(stopped(g), /tools on loan/);
});
