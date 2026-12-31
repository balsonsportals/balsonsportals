/* New records typed directly below a table in Google Sheets. The row waits, unseen by every portal, until it is complete. Every name and number here is invented. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readyGoogle } from './google-emulator.mjs';
import { tool, vendor, row, make, day, whole } from './purchase-data.mjs';

const D = createRequire(import.meta.url)('../shared/dictionary.js');
const col = (table, name) => D.columns(table).findIndex(c => c.name === name) + 1, db = t => D.TABLES[t].db, sheet = (g, t) => g.sheet(db(t), t), wide = t => D.columns(t).length;
const type = (g, t, r, name, value, o) => g.typeCells(db(t), t, r, col(t, name), [[value]], o), free = (g, t) => sheet(g, t).getLastRow() + 1, cell = (g, t, r, name) => sheet(g, t).getRange(r, col(t, name)).getValue();
const note = (g, t, r) => sheet(g, t).getRange(r, col(t, D.TABLES[t].key)).getNote(), line = (t, data) => D.columns(t).map(c => (data[c.name] === undefined ? '' : data[c.name]));
const paste = (g, t, r, list) => g.typeCells(db(t), t, r, 1, list.map(d => line(t, d))), state = g => JSON.parse(g.run('JSON.stringify(sheetCheck_())')), clean = g => assert.deepEqual([state(g).bad, g.run('checkAudit_({ from: 1 }).intact')], [[], true]);
const order = (g, t) => sheet(g, t).getRange(2, col(t, 'recordId'), Math.max(1, sheet(g, t).getLastRow() - 1), 1).getValues().map(l => l[0]);
const news = (g, seat) => JSON.stringify(g.as(seat, 'changes', { since: {}, epochs: {}, full: D.DATABASES }));
const PHONE = '90000' + '0000';
const START = readyGoogle({ purchase: true, sheets: true });

test('A row typed cell by cell below a table is saved in that row as soon as the needed cells are filled, with number, history and audit line, and the next cells are normal changes', () => {
  const g = START, r = free(g, 'Employees'), n = g.table('Employees').length, seen = () => g.table('Employees').length;
  assert.match(type(g, 'Employees', r, 'name', 'Sheet Row Worker'), new RegExp('^New row ' + r + ' is not saved yet\\. Still needed: Category')); assert.match(note(g, 'Employees', r), /Still needed: Category/);
  assert.equal(seen(), n); assert.ok(!news(g, 'hr').includes('Sheet Row Worker'), 'half a record reaches no portal'); assert.match(g.run('sheetsAgree_()[1]'), new RegExp('not finished and in no portal: Employees row ' + r)); assert.equal(g.run('sheetsAgree_()[0]'), true);
  assert.match(type(g, 'Employees', r, 'dept', 'Rigging'), /Still needed: Category/);
  assert.match(type(g, 'Employees', r, 'category', D.field('Employees', 'category').one[1]), /^Saved as BHLS-OR-/); assert.equal(note(g, 'Employees', r), '');
  const w = row(g, 'Employees', 'name', 'Sheet Row Worker'), h = g.table(D.HISTORY('hr')).filter(x => x.recordId === w.recordId);
  assert.deepEqual([w._row, w.dept, w.version, w.seat, w.operator, w.status, h.length, h[0].operation], [r, 'Rigging', 1, 'admin', 'Owner in Google Sheets', D.field('Employees', 'status').start || w.status, 1, 'create']);
  assert.ok(g.table('Audit_Log').some(a => a.action === 'ENTERED_BY_ADMIN' && a.record === w.empId)); assert.ok(news(g, 'hr').includes('Sheet Row Worker')); assert.equal(g.props.OPEN_Employees, undefined); clean(g);
  assert.match(type(g, 'Employees', r, 'phone', PHONE + '1'), /^Saved: BHLS/); assert.deepEqual([row(g, 'Employees', 'empId', w.empId).phone, row(g, 'Employees', 'empId', w.empId).version], [PHONE + '1', 2]); clean(g);
});

test('While a row is being typed, a portal that saves a new record puts it above that row, and the row can still be finished', () => {
  const g = START, r = free(g, 'Visitors'); type(g, 'Visitors', r, 'name', 'Sheet Visitor'); const key = make(g, 'gate', 'Visitors', { name: 'Portal Visitor', host: 'Office', timeIn: new Date().toISOString() }).key;
  assert.equal(row(g, 'Visitors', 'passNo', key)._row, r); assert.equal(cell(g, 'Visitors', r + 1, 'name'), 'Sheet Visitor'); clean(g);
  assert.match(type(g, 'Visitors', r + 1, 'host', 'Workshop'), /^Saved as /); assert.ok(Date.now() - Date.parse(row(g, 'Visitors', 'name', 'Sheet Visitor').timeIn) < 60000, 'the time of coming in is now'); assert.equal(row(g, 'Visitors', 'name', 'Sheet Visitor')._row, r + 1); clean(g);
  // Google tells the old row number, because a portal saved between the typing and the script.
  const k = free(g, 'Visitors'); type(g, 'Visitors', k, 'name', 'Second Sheet Visitor'); const late = type(g, 'Visitors', k, 'host', 'Canteen', { later: true }); make(g, 'gate', 'Visitors', { name: 'Third Visitor', host: 'Office', timeIn: new Date().toISOString() });
  assert.match(g.hear('gate', 'EDIT', late), /^Saved as /); assert.deepEqual([row(g, 'Visitors', 'name', 'Third Visitor').host, row(g, 'Visitors', 'name', 'Second Sheet Visitor').host], ['Office', 'Canteen']); clean(g);
  // The portal was even quicker than the first look at the row: it saved below it.
  const m = free(g, 'Visitors'), first = type(g, 'Visitors', m, 'name', 'Fourth Sheet Visitor', { later: true }); make(g, 'gate', 'Visitors', { name: 'Fifth Visitor', host: 'Office', timeIn: new Date().toISOString() });
  assert.match(g.hear('gate', 'EDIT', first), /Still needed: /); assert.deepEqual([cell(g, 'Visitors', m, 'name'), cell(g, 'Visitors', m + 1, 'name')], ['Fifth Visitor', 'Fourth Sheet Visitor']); clean(g);
  assert.match(type(g, 'Visitors', m + 1, 'host', 'Store'), /^Saved as /); clean(g);
});

test('A person who types faster than the script loses nothing and gets one record', () => {
  const g = START, r = free(g, 'Vendors'), n = g.table('Vendors').length, all = [['name', 'Quick Sample Traders'], ['phone', PHONE + '2'], ['contact', 'Q. Sample']].map(([k, v]) => type(g, 'Vendors', r, k, v, { later: true }));
  assert.match(g.hear('store', 'EDIT', all[0]), /^Saved as VEN/); assert.equal(g.hear('store', 'EDIT', all[1]), ''); assert.equal(g.hear('store', 'EDIT', all[2]), ''); assert.equal(g.hear('store', 'EDIT', all[0]), '', 'reported twice');
  let v = row(g, 'Vendors', 'name', 'Quick Sample Traders'); assert.deepEqual([g.table('Vendors').length, v.version, v.phone, v.contact], [n + 1, 1, PHONE + '2', 'Q. Sample']); clean(g);
  // This cell was typed after the script had read the row, and the saved row was written over it.
  const late = type(g, 'Vendors', r, 'address', 'Sample Lane 5', { later: true }); sheet(g, 'Vendors').getRange(r, col('Vendors', 'address')).setValue('');
  assert.match(g.hear('store', 'EDIT', late), /^Saved: VEN.*Address/); v = row(g, 'Vendors', 'name', 'Quick Sample Traders'); assert.deepEqual([v.address, v.version], ['Sample Lane 5', 2]); clean(g);
  assert.match(type(g, 'Vendors', r, 'contact', 'New Person'), /^Saved/); assert.match(type(g, 'Vendors', r, 'contact', ''), /^Saved/); assert.equal(row(g, 'Vendors', 'name', 'Quick Sample Traders').contact, ''); clean(g);
});

test('A wrong value keeps the row unsaved with a note, and the row is saved after the correction', () => {
  const g = START, r = free(g, 'Leaves'), n = g.table('Leaves').length, w = g.table('Employees')[0].empId; for (const [k, v] of [['empId', 'BHLS-OR-M-999'], ['leaveType', D.LEAVE_TYPES[0]], ['from', day(3)]]) assert.match(type(g, 'Leaves', r, k, v), /Still needed/);
  const said = type(g, 'Leaves', r, 'to', day(4)); assert.match(said, /^New row \d+ is not saved yet\. /); assert.doesNotMatch(said, /Still needed/); assert.match(note(g, 'Leaves', r), /^BALSONS: Not saved yet\. /); assert.equal(g.table('Leaves').length, n); clean(g);
  assert.match(type(g, 'Leaves', r, 'empId', w), /^Saved as LV-/); assert.equal(note(g, 'Leaves', r), ''); assert.equal(g.table('Leaves').length, n + 1); clean(g);
  const e = free(g, 'Leaves'); type(g, 'Leaves', e, 'empId', w); assert.match(note(g, 'Leaves', e), /Still needed/); g.typeCells('hr', 'Leaves', e, 1, [Array(8).fill('')]); assert.equal(note(g, 'Leaves', e), '', 'the note goes with an emptied row'); assert.equal(g.props.OPEN_Leaves, undefined); clean(g);
  const k = free(g, 'Leaves'); assert.match(type(g, 'Leaves', k, 'status', 'Approved'), /filled by the portal/); assert.equal(free(g, 'Leaves'), k, 'nothing stays'); type(g, 'Leaves', k, 'empId', w); assert.equal(type(g, 'Leaves', k, 'empId', ''), ''); assert.equal(free(g, 'Leaves'), k); assert.equal(g.props.OPEN_Leaves, undefined); clean(g);
});

test('Pasted rows: each is checked by itself, the wrong one waits, and an exact copy of a record is not saved twice', () => {
  const g = START, r = free(g, 'Vendors'), n = g.table('Vendors').length;
  const said = g.typeCells('store', 'Vendors', r, col('Vendors', 'name'), [['Paste One'], ['Paste Two'], ['Paste Three']]); assert.match(said, /^Saved: 3 new records, VEN-\d+ to VEN-\d+\.$/); assert.equal(g.table('Vendors').length, n + 3); clean(g);
  const mail = D.columns('Vendors').findIndex(c => c.name === 'email'), at = col('Vendors', 'name'), list = ['Paste Four', 'Paste Five', 'Paste Six'].map((x, i) => { const l = Array(mail + 2 - at).fill(''); l[0] = x; l[mail + 1 - at] = i === 1 ? 'no address' : 'a@example.com'; return l; }), k = free(g, 'Vendors');
  assert.match(g.typeCells('store', 'Vendors', k, at, list), /^Saved: 2 new records.*New row \d+ is not saved yet\. E-mail/); assert.equal(g.table('Vendors').length, n + 5); assert.equal(cell(g, 'Vendors', k + 2, 'name'), 'Paste Five'); assert.match(note(g, 'Vendors', k + 2), /E-mail/); clean(g);
  assert.match(type(g, 'Vendors', k + 2, 'email', 'five@example.com'), /^Saved as VEN/); clean(g);
  // The whole row of a record, copied to the free row: it is no second record, until something is changed.
  const old = row(g, 'Vendors', 'name', 'Paste One'), copy = sheet(g, 'Vendors').getRange(old._row, 1, 1, wide('Vendors')).getValues(), f = free(g, 'Vendors'); assert.match(g.typeCells('store', 'Vendors', f, 1, copy), new RegExp('same as ' + old.vendorId)); assert.equal(g.table('Vendors').length, n + 6);
  assert.deepEqual([cell(g, 'Vendors', f, 'recordId'), cell(g, 'Vendors', f, 'vendorId')], ['', '']); clean(g); assert.match(type(g, 'Vendors', f, 'name', 'Paste One B'), /^Saved as VEN/); assert.notEqual(row(g, 'Vendors', 'name', 'Paste One B').recordId, old.recordId); assert.equal(row(g, 'Vendors', 'name', 'Paste One').version, 1); clean(g);
});

test('A long paste is saved in steps, all of it', () => {
  const g = readyGoogle({ purchase: true, sheets: true }), n = g.table('Vendors').length; g.typeCells('store', 'Vendors', free(g, 'Vendors'), col('Vendors', 'name'), Array.from({ length: 70 }, (_, i) => ['Long Paste ' + (i + 1)]));
  const list = g.table('Vendors'); assert.equal(list.length, n + 70); assert.equal(new Set(list.map(v => v.vendorId)).size, n + 70); assert.equal(g.props.OPEN_Vendors, undefined); assert.deepEqual(list.slice(-70).map(v => v.name), Array.from({ length: 70 }, (_, i) => 'Long Paste ' + (i + 1))); clean(g);
});

test('Tables of the portals, payroll, files and lists take no new row, and another person can add none', () => {
  const g = START; for (const [t, name] of [['Pay_Runs', 'month'], ['Daily_Advances', 'empId'], ['Vault_Documents', 'title'], ['Registrations', 'name'], ['Rfqs', 'date'], ['Vendor_Bills', 'billNo'], ['Kits', 'name'], ['Challans', 'vehicle'], ['Advances', 'amount'], ['Settings', 'value'], ['Audit_Log', 'detail'], ['Seats', 'username']]) {
    const f = D.columns(t).find(c => c.name === name) ? name : D.columns(t)[1].name, was = free(g, t); assert.match(type(g, t, was, f, 'By hand'), /only|list of|not added|needs its sender|made by its entry/, t); assert.equal(free(g, t), was, t + ': nothing stays'); }
  const r = free(g, 'Vendors'), n = g.table('Vendors').length; assert.match(type(g, 'Vendors', r, 'name', 'By a stranger', { user: 'else@example.com' }), /Only the BALSONS account/); assert.equal(g.table('Vendors').length, n); assert.equal(free(g, 'Vendors'), r); clean(g);
  assert.deepEqual(g.run("JSON.stringify(D.DATABASES.map(addTables_).flat().filter(function (t) { return noNew_(t); }))"), '[]');
});

test('Half a record counts nowhere: no stock, no loan, no money, and a tool can still be issued beside it', () => {
  const g = START, id = tool(g, { qty: 5 }), w = g.table('Employees').find(e => e.status === 'Active').empId, r = free(g, 'Loans'); type(g, 'Loans', r, 'empId', w); assert.match(type(g, 'Loans', r, 'qty', 4), /Still needed: Item Code/); assert.equal(g.table('Loans').filter(l => !l.recordId).length, 0);
  make(g, 'store', 'Loans', { itemId: id, qty: 5, empId: w }); assert.equal(row(g, 'Loans', 'itemId', id)._row, r);
  assert.match(type(g, 'Loans', r + 1, 'itemId', id), /^New row .* not saved yet/, 'nothing is left to lend'); assert.match(type(g, 'Loans', r + 1, 'qty', ''), /Still needed/); clean(g);
  g.typeCells('store', 'Loans', r + 1, 1, [Array(wide('Loans')).fill('')]); assert.equal(g.table('Loans').length, r - 1); clean(g);
});

test('A row typed between the records goes to the end, and emptied rows come back as the right records, also below a row that was deleted', () => {
  const g = readyGoogle({ purchase: true, sheets: true }); ['A', 'B', 'C', 'D'].forEach(x => vendor(g, { name: 'Order ' + x, gstin: '' })); g.run('dailyBackup()'); const was = order(g, 'Vendors'), s = sheet(g, 'Vendors');
  s.insertRowsBefore(3, 1); assert.match(type(g, 'Vendors', 3, 'phone', PHONE + '4'), /Still needed: /); assert.deepEqual(order(g, 'Vendors').slice(0, 4), was); assert.match(type(g, 'Vendors', 6, 'name', 'Order E'), /^Saved as VEN/); clean(g);
  const all = order(g, 'Vendors'), b = row(g, 'Vendors', 'name', 'Order C'); g.typeCells('store', 'Vendors', b._row, 1, [Array(wide('Vendors')).fill('')]); assert.deepEqual(order(g, 'Vendors'), all); clean(g);
  s.deleteRow(row(g, 'Vendors', 'name', 'Order A')._row); const c = row(g, 'Vendors', 'name', 'Order C'); assert.match(g.typeCells('store', 'Vendors', c._row, 1, [Array(wide('Vendors')).fill('')]), /Not saved/); assert.deepEqual([row(g, 'Vendors', 'name', 'Order C')._row, g.table('Vendors').length], [c._row, 4]); assert.deepEqual(order(g, 'Vendors'), all.slice(1));
  assert.deepEqual(state(g).bad.length, 1, 'only the deleted row is missing');
});

test('Rows are finished in any order, stay after a backup and a second sheetsOn, and dates are not turned around', () => {
  const g = readyGoogle({ purchase: true, sheets: true }), r = free(g, 'Visitors'); type(g, 'Visitors', r, 'name', 'First Row'); type(g, 'Visitors', r + 1, 'name', 'Second Row'); assert.match(type(g, 'Visitors', r + 1, 'host', 'Office'), /^Saved as /);
  assert.deepEqual([cell(g, 'Visitors', r, 'name'), cell(g, 'Visitors', r + 1, 'name')], ['Second Row', 'First Row']); assert.match(note(g, 'Visitors', r + 1), /Still needed/); assert.equal(note(g, 'Visitors', r), ''); clean(g);
  g.run('dailyBackup()'); g.run('sheetsOn()'); assert.equal(g.props.OPEN_Visitors, '1'); assert.equal(g.table('Jobs').find(j => j.job === 'Backup').result, 'OK'); assert.equal(g.table('Jobs').find(j => j.job === 'Sheets and portals').result, 'OK');
  make(g, 'gate', 'Visitors', { name: 'Portal Row', host: 'Office', timeIn: new Date().toISOString() }); g.typeCells('gate', 'Visitors', r + 1, 1, [Array(wide('Visitors')).fill('')]); assert.ok(row(g, 'Visitors', 'name', 'Portal Row'), 'an emptied record comes back'); clean(g);
  assert.match(type(g, 'Visitors', r + 2, 'host', 'Gate'), /^Saved as /); clean(g); const k = free(g, 'Rate_Table'); assert.equal(sheet(g, 'Rate_Table').formats[k - 1][col('Rate_Table', 'startDate') - 1], '@');
  const v = free(g, 'Vendors'); type(g, 'Vendors', v, 'contact', 'Person One'); type(g, 'Vendors', v + 1, 'payDays', 'soon'); assert.match(type(g, 'Vendors', v + 1, 'name', 'Lower Row'), new RegExp('^New row ' + (v + 1) + ' is not saved')); assert.deepEqual([cell(g, 'Vendors', v, 'contact'), cell(g, 'Vendors', v + 1, 'name')], ['Person One', 'Lower Row'], 'a refused row stays where it was typed'); assert.match(note(g, 'Vendors', v), /Still needed/); assert.match(type(g, 'Vendors', v + 1, 'payDays', 30), /^Saved as /); g.typeCells('store', 'Vendors', v + 1, 1, [Array(wide('Vendors')).fill('')]); clean(g);
  const e = free(g, 'Expenses'); type(g, 'Expenses', e, 'date', '5/1/2026'); assert.equal(cell(g, 'Expenses', e, 'date'), '5/1/2026'); assert.match(note(g, 'Expenses', e), /Item: Breakfast, .*Tea & Snacks/s, 'the note names the choices'); type(g, 'Expenses', e, 'item', 'tea & snacks '); type(g, 'Expenses', e, 'walletId', g.table('Wallets')[0].walletId); make(g, 'admin', 'Money_Moves', { date: '2026-01-01', kind: 'Money received', to: g.table('Wallets')[0].walletId, amount: 900, lateReason: 'Paper came late' }); const x = type(g, 'Expenses', e, 'total', 40);
  if (/late/i.test(x)) type(g, 'Expenses', e, 'lateReason', 'Paper came late'); const y = g.table('Expenses')[0]; assert.ok(y, x); assert.deepEqual([y.date, y.item, y.total], ['2026-01-05', 'Tea & Snacks', 40]); assert.deepEqual(state(g).bad, []);
});

test('Every table that Admin may fill by hand makes a record of a typed row, cell by cell, and says what is missing', () => {
  const g = readyGoogle({ purchase: true, sheets: true }), done = [], say = {}, last = {};
  const put = (t, data) => { const r = free(g, t), n = g.table(t).length; let said = ''; Object.keys(data).forEach((k, i) => { assert.equal(g.table(t).length, n, t + ' was saved too early, before ' + k); said = type(g, t, r, k, typeof data[k] === 'function' ? data[k]() : data[k]); }); const rec = g.table(t).find(x => x._row === r); if (!rec) { say[t] = said; return ''; } assert.match(said, /^Saved as /, t); done.push(t); return last[t] = rec[D.TABLES[t].key]; };
  const today = day(0), rate = put('Rate_Table', { name: D.RATES.pfWorker, startDate: '2026-01-01', value: 12 }); assert.ok(rate);
  put('Contractors', { agency: 'Sheet Sample Works' }); put('Work_Orders', { contractorId: last.Contractors, number: 'WO-SHEET-1' }); put('Work_Order_Rates', { workOrderId: last.Work_Orders, trade: 'Rigger', startDate: day(-30), rate: 900 });
  const w = put('Employees', { category: 'Monthly', name: 'Sheet Monthly Worker' }); put('Compliance', { empId: w, type: 'Police' }); put('Attendance', { date: today, empId: w }); put('Leaves', { empId: w, leaveType: D.LEAVE_TYPES[0], from: day(1), to: day(1) }); const c = put('Employees', { trade: 'Rigger', dept: 'Rigging', contractorId: last.Contractors, workOrderId: last.Work_Orders, category: 'Contract', name: 'Sheet Contract Worker' }); put('Contract_Muster', { date: today, workOrderId: last.Work_Orders, empId: c }); put('Site_Transfers', { empId: w, date: today, to: 'Second site' }); put('Requisitions', { role: 'Rigger' });
  put('Material_Inward', { date: today, party: 'Sample Party', description: 'Sample rope', unit: 'EA', qty: 2 }); const s = tool(g, { qty: 9 }); put('Material_Outward', { date: today, party: 'Sample Party', description: 'Sample rope', unit: 'EA', qty: 1 }); put('Challan_Items', { ref: make(g, 'gate', 'Challans', { type: 'Non-Returnable', date: today }).key, unit: 'EA', description: 'Sample rope', qty: 1 }); put('Visitors', { name: 'V', host: 'Office' }); put('Vehicles', { vehicle: 'OD02AB1234' }); put('Worker_Movements', { empId: w }); put('Agency_Drafts', { agency: 'Sheet Agency' }); put('Parties', { name: 'Sheet Party' });
  const i = put('Tools', { category: 'Hardware & Fasteners', name: 'Sheet Wrench', uom: 'EA' }); put('Loans', { itemId: s, empId: w, qty: 2 }); put('Loan_Returns', { loanId: last.Loans, condition: 'Good', qty: 1 }); put('Tool_Passes', { due: day(3), itemId: s, issuedTo: 'A. Sample', qty: 1 }); put('Gate_Acceptance', { gateRef: make(g, 'gate', 'Material_Inward', { date: today, party: 'Sample Party', description: 'Sample item', unit: 'EA', itemCode: s, qty: 2 }).key }); put('Stock_Counts', { counted: 9, reason: 'Counted', itemId: s }); put('Quotes', { itemId: s }); put('Purchase_Requirements', { date: today, itemId: i && tool(g, { name: 'Second wrench' }), reason: 'Zero stock', qty: 3 });
  put('Vendors', { name: 'Sheet Vendor' }); put('Buy_Items', { category: 'Construction material', name: 'Sheet Cement', uom: 'BAG' }); put('Site_Requests', { date: today, itemId: last.Buy_Items, department: 'Site work', qty: 3 }); put('Purchase_Orders', { date: today, vendorId: last.Vendors }); put('Purchase_Order_Lines', { itemId: last.Buy_Items, rate: 100, orderId: last.Purchase_Orders, description: 'Sheet Cement', unit: 'BAG', qty: 3 }); put('Vendor_Payments', { orderId: whole(g).id, kind: 'Advance', date: today, method: 'NEFT', amount: 10 }); put('Learned_Rules', { words: 'SHEET CEM', itemId: last.Buy_Items, kind: 'Item', vendorId: last.Vendors }); put('Rentals', { itemId: s }); put('HSE_Gaps', { gapItem: 'Sheet Gap' });
  put('Wallets', { name: 'Sheet Person' }); const box = g.table('Wallets')[0].walletId; put('Money_Moves', { to: box, date: today, kind: 'Money received', amount: 500 }); put('Expenses', { walletId: box, date: today, item: 'Breakfast', total: 40 }); put('Regular_Payments', { item: 'Breakfast', place: 'Site', startMonth: today.slice(0, 7), dueDay: 5 }); put('Expense_Limits', { kind: 'Bill needed from', startDate: today, value: 500 });
  assert.deepEqual(say, {}); assert.deepEqual(done.filter((t, k) => done.indexOf(t) === k).sort(), JSON.parse(g.run('JSON.stringify(D.DATABASES.map(addTables_).flat())')).sort()); clean(g);
});

test('One paste over the last records and the free rows below changes the first and makes the others', () => {
  const g = readyGoogle({ purchase: true, sheets: true }), at = col('Vendors', 'name'); vendor(g, { name: 'Mixed A', gstin: '' }); vendor(g, { name: 'Mixed B', gstin: '' });
  const said = g.typeCells('store', 'Vendors', 3, at, [['Mixed B2'], ['Mixed C'], ['Mixed D']]); assert.match(said, /2 new records/);
  assert.deepEqual(g.table('Vendors').map(v => [v.name, v.version]), [['Mixed A', 1], ['Mixed B2', 2], ['Mixed C', 1], ['Mixed D', 1]]); clean(g);
  // A copied block of whole rows, laid over a record and the free rows, changes no record number.
  const s = sheet(g, 'Vendors'), ids = order(g, 'Vendors'), block = s.getRange(2, 1, 3, wide('Vendors')).getValues(); g.typeCells('store', 'Vendors', 5, 1, block); assert.deepEqual(order(g, 'Vendors').slice(0, 4), ids); assert.deepEqual(g.table('Vendors').map(v => v.recordId), ids); clean(g);
});
