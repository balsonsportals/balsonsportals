/* Phase 2: the rules behind the quick screens of the Admin Portal, with the Google stand-in. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readyGoogle, code } from './google-emulator.mjs';

const now = () => new Date().toISOString(), day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
const entry = (table, operation, data, more = {}) => ({ code: code(), table, operation, data, at: now(), ...more });
const send = (g, seat, ...list) => { const r = g.as(seat, 'save', { entries: list }); assert.ok(r.ok, r.error); return r.results; };
const one = (g, seat, ...a) => send(g, seat, entry(...a))[0];
const saved = r => { assert.equal(r.state, 'saved', r.error); return r; };
const no = (r, re) => { assert.equal(r.state, 'refused'); assert.match(r.error, re); return r; };
const row = (g, table, key, value) => g.table(table).find(r => r[key] === value);
const change = (g, seat, table, rec, data, more) => one(g, seat, table, 'update', data, { recordId: rec.recordId, base: rec.version, ...more });
const cancel = (g, seat, table, rec, reason) => one(g, seat, table, 'cancel', {}, { recordId: rec.recordId, base: rec.version, reason });
const FITTER = 'BHLS-OR-D-001', RIGGER = 'BHLS-OR-C-001';
const audit = (g, action) => g.table('Audit_Log').filter(a => a.action === action);

test('ADM-05, ADM-22 a refused request of another seat is written to the audit log', () => {
  const g = readyGoogle();
  assert.equal(g.as('gate', 'seats').code, 'NOT_ALLOWED');
  assert.equal(g.as('store', 'saveSeat', { seat: 'hr', pin: '739264' }).code, 'NOT_ALLOWED');
  no(one(g, 'gate', 'Tools', 'create', { category: 'Safety & PPE', name: 'X', uom: 'EA' }), /belong to Store/);
  for (const a of ['decide', 'auditLog', 'health', 'adminExport', 'testVault', 'runBackup']) assert.equal(g.as('hr', a).code, 'NOT_ALLOWED', a);
  assert.deepEqual(audit(g, 'REFUSED').map(a => a.seat), ['gate', 'store', 'gate', 'hr', 'hr', 'hr', 'hr', 'hr', 'hr']);
});

test('ADM-23 Admin registers a worker in the real HR record, with police and medical status, in one go', () => {
  const g = readyGoogle(), e = entry('Employees', 'create', { category: 'Monthly', name: 'New Worker', trade: 'Rigger', joinDate: day(0), aadhaar: '2345 6789 0124' });
  const r = send(g, 'admin', e, entry('Compliance', 'create', { empId: '@' + e.code, type: 'Police', status: 'Pending' }), entry('Compliance', 'create', { empId: '@' + e.code, type: 'Medical', status: 'Verified', expiry: day(300) }));
  r.forEach(saved);
  assert.equal(r[0].key, 'BHLS-OR-M-002');
  assert.deepEqual(g.table('Compliance').filter(c => c.empId === 'BHLS-OR-M-002').map(c => c.type), ['Police', 'Medical']);
  assert.equal(g.as('hr', 'changes').rows.filter(x => x[0] === 'Employees' && x[1].name === 'New Worker').length, 1, 'R-AD-01 HR sees the same record');
  assert.equal(audit(g, 'ENTERED_BY_ADMIN').length, 3); assert.equal(audit(g, 'ENTERED_BY_ADMIN')[0].operator, 'Test Admin');
  no(one(g, 'hr', 'Employees', 'create', { category: 'Daily', name: 'Again', aadhaar: '234567890124' }), /already registered for BHLS-OR-M-002/);
  no(one(g, 'hr', 'Compliance', 'create', { empId: 'BHLS-OR-M-002', type: 'Medical' }), /already has a Medical record/);
  no(one(g, 'hr', 'Compliance', 'create', { empId: 'BHLS-OR-M-999', type: 'Medical' }), /not found/);
});

test('An entry that belongs to a record that has not arrived waits, and is not lost', () => {
  const g = readyGoogle();
  assert.equal(one(g, 'admin', 'Compliance', 'create', { empId: '@' + code(), type: 'Police' }).state, 'retry');
});

test('ADM-23 a contract worker needs a contractor and has no salary or bank details', () => {
  const g = readyGoogle(), w = { category: 'Contract', name: 'Contract Worker' };
  no(one(g, 'admin', 'Employees', 'create', w), /Choose the contractor/);
  no(one(g, 'admin', 'Employees', 'create', { ...w, contractorId: 'CON-009' }), /not found/);
  no(one(g, 'admin', 'Employees', 'create', { ...w, contractorId: 'CON-001', basic: 100 }), /paid by the contractor/);
  assert.equal(saved(one(g, 'admin', 'Employees', 'create', { ...w, contractorId: 'CON-001', workOrderId: 'WO-001' })).key, 'BHLS-OR-C-003');
  no(change(g, 'hr', 'Employees', row(g, 'Employees', 'empId', FITTER), { category: 'Monthly' }), /category cannot be changed/);
});

test('ADM-33 item codes follow the category, typed codes are accepted, and TBD stays TBD', () => {
  const g = readyGoogle(), item = (d = {}) => ({ category: 'Hardware & Fasteners', name: 'Allen key', uom: 'EA', ...d });
  assert.equal(saved(one(g, 'admin', 'Tools', 'create', item({ itemId: 'hf-010', qty: 'TBD' }))).key, 'HF-010');
  assert.equal(row(g, 'Tools', 'itemId', 'HF-010').qty, 'TBD');
  assert.equal(saved(one(g, 'admin', 'Tools', 'create', item())).key, 'HF-011', 'the next number comes after the highest one in use');
  assert.equal(saved(one(g, 'store', 'Tools', 'create', item({ category: 'Safety & PPE', qty: 3 }))).key, 'SP-001');
  no(one(g, 'admin', 'Tools', 'create', item({ itemId: 'HF-010' })), /already in use/);
  no(one(g, 'admin', 'Tools', 'create', item({ category: 'Other' })), /7 Store categories/);
  no(one(g, 'admin', 'Tools', 'create', item({ qtyConfirmedBy: 'Somebody' })), /filled by the system/);
});

test('R-ST-03 a count is confirmed with name and time, and going back to TBD needs a reason', () => {
  const g = readyGoogle(), t = () => row(g, 'Tools', 'itemId', 'SAMPLE-002');
  saved(change(g, 'store', 'Tools', t(), { qty: 7 }));
  assert.equal(t().qty, 7); assert.equal(t().qtyConfirmedBy, 'Test store'); assert.ok(t().qtyConfirmedAt);
  no(change(g, 'store', 'Tools', t(), { qty: 'TBD' }), /Give a reason/);
  saved(change(g, 'store', 'Tools', t(), { qty: 'TBD' }, { reason: 'Count was wrong' }));
  assert.equal(t().qty, 'TBD'); assert.equal(t().qtyConfirmedBy, '');
});

test('ADM-34, R-ST-05 to R-ST-07 issue and return: stock, TBD, certificate and worker rules', () => {
  const g = readyGoogle(), stock = () => row(g, 'Tools', 'itemId', 'SAMPLE-001').qty, issue = (d = {}) => one(g, 'admin', 'Loans', 'create', { itemId: 'SAMPLE-001', empId: FITTER, qty: 3, ...d });
  no(issue({ itemId: 'SAMPLE-002', qty: 1 }), /TBD/); no(issue({ empId: RIGGER }), /only an active worker/i); no(issue({ qty: 5 }), /Only 4 EA/); no(issue({ qty: 0 }), /more than 0/);
  const r = saved(issue());
  assert.equal(r.key, 'LN-00001'); assert.equal(stock(), 1); assert.equal(r.also[0].record.qty, 1, 'the device gets the new stock at once');
  no(issue({ qty: 2 }), /Only 1 EA/);
  const loan = () => row(g, 'Loans', 'loanId', 'LN-00001');
  no(change(g, 'store', 'Loans', loan(), { qty: 1 }), /cannot be changed/);
  no(cancel(g, 'store', 'Tools', row(g, 'Tools', 'itemId', 'SAMPLE-001'), 'Wrong item'), /still on loan/);
  saved(change(g, 'store', 'Loans', loan(), { status: 'Returned', condition: 'Good' }));
  assert.equal(stock(), 4); assert.ok(loan().returned);
  no(change(g, 'store', 'Loans', loan(), { status: 'Returned' }), /already returned/);
  saved(cancel(g, 'store', 'Loans', loan(), 'Entered twice')); assert.equal(stock(), 4, 'a returned issue does not add stock again');
  saved(issue({ qty: 1 })); saved(cancel(g, 'store', 'Loans', row(g, 'Loans', 'loanId', 'LN-00002'), 'Wrong worker')); assert.equal(stock(), 4);
  saved(change(g, 'store', 'Tools', row(g, 'Tools', 'itemId', 'SAMPLE-001'), { certDueDate: day(-1) }));
  no(issue({ qty: 1 }), /certificate .* expired/);
});

test('R-ST-07, R-LK-04 the last unit goes out once, and a repeated or interrupted issue takes the stock once', () => {
  const g = readyGoogle(), stock = () => row(g, 'Tools', 'itemId', 'SAMPLE-001').qty, e = q => entry('Loans', 'create', { itemId: 'SAMPLE-001', empId: FITTER, qty: q });
  const a = e(4), b = e(4); saved(send(g, 'store', a)[0]); no(send(g, 'admin', b)[0], /Only 0 EA/);
  for (let i = 0; i < 3; i++) assert.equal(send(g, 'store', a)[0].state, 'already');
  assert.equal(stock(), 0); assert.equal(g.table('Loans').length, 1);
  // Google stops the script after each possible write. The device sends the same entry again.
  for (let stop = 1; stop <= 7; stop++) {
    const h = readyGoogle(), x = e(3); h.writes = 0; h.failAfterWrites = stop; h.as('store', 'save', { entries: [x] }); h.failAfterWrites = Infinity;
    const r = send(h, 'store', x)[0]; assert.ok(['saved', 'already'].includes(r.state), r.error);
    assert.equal(row(h, 'Tools', 'itemId', 'SAMPLE-001').qty, 1, 'stopped after write ' + stop); assert.equal(h.table('Loans').length, 1);
    assert.equal(h.table('Change_History_STORE').filter(l => l.entryCode.startsWith(x.code)).length, 2);
  }
});

test('Offline work in one go: issue a tool and then edit the same tool, without a false clash', () => {
  const g = readyGoogle(), t = row(g, 'Tools', 'itemId', 'SAMPLE-001');
  const r = send(g, 'store', entry('Loans', 'create', { itemId: 'SAMPLE-001', empId: FITTER, qty: 1 }), entry('Tools', 'update', { bin: 'B-7' }, { recordId: t.recordId, base: t.version }));
  r.forEach(saved); assert.equal(row(g, 'Tools', 'itemId', 'SAMPLE-001').bin, 'B-7'); assert.equal(row(g, 'Tools', 'itemId', 'SAMPLE-001').qty, 3);
});

test('R-HR-12 Hold Exit: a worker with open tools leaves only with an exception by Admin', () => {
  const g = readyGoogle(); saved(one(g, 'store', 'Loans', 'create', { itemId: 'SAMPLE-001', empId: FITTER, qty: 1 }));
  const w = () => row(g, 'Employees', 'empId', FITTER);
  assert.match(change(g, 'hr', 'Employees', w(), { status: 'Exited' }, { reason: 'Left the site' }).error, /Hold Exit/);
  assert.match(change(g, 'admin', 'Employees', w(), { status: 'Exited' }).error, /Hold Exit/);
  saved(change(g, 'admin', 'Employees', w(), { status: 'Exited' }, { reason: 'Tool reported lost' }));
  assert.equal(w().exitDate, day(0)); assert.equal(audit(g, 'EXIT_EXCEPTION').length, 1);
});

const challan = (g, items, more = {}) => { const c = entry('Challans', 'create', { date: day(0), type: 'Returnable', expectedBack: day(20), vehicle: 'OD 02 ZT 4455', ...more }); send(g, 'admin', c, ...items.map(i => entry('Challan_Items', 'create', { ref: '@' + c.code, unit: 'NOS', ...i }))).forEach(saved); return row(g, 'Challans', 'recordId', c.code); };
const inward = d => ({ date: day(0), party: 'Client', description: 'Jack', qty: 1, unit: 'NOS', ...d });

test('ADM-31, ADM-29 challan: 12 lines, part return, full return, and a check before closing', () => {
  const g = readyGoogle(), c = challan(g, [{ description: 'Jack', qty: 4 }, { description: 'Sling', qty: 2, itemCode: 'LR-001' }]), get = () => row(g, 'Challans', 'ref', c.ref);
  assert.match(c.ref, /^BHLS-CHL-\d\d-\d\d-0001$/); assert.deepEqual(g.table('Challan_Items').map(l => l.line), [1, 2]);
  no(one(g, 'admin', 'Material_Inward', 'create', inward({ challan: c.ref, qty: 5 })), /Only 4 NOS/); no(one(g, 'admin', 'Material_Inward', 'create', inward({ challan: c.ref, description: 'Rope' })), /not on/); no(one(g, 'admin', 'Material_Inward', 'create', inward({ challan: c.ref, unit: 'SET' })), /not on/);
  const r = saved(one(g, 'admin', 'Material_Inward', 'create', inward({ challan: c.ref, qty: 3, description: ' jack' })));
  assert.equal(get().status, 'Partially Returned'); assert.equal(g.table('Challan_Items')[0].receivedBack, 3); assert.equal(r.also.length, 2);
  assert.match(change(g, 'gate', 'Challans', get(), { status: 'Closed' }).error, /2 line\(s\).*Jack 1 NOS, Sling 2 NOS/);
  no(change(g, 'gate', 'Challans', get(), { status: 'Returned' }), /only close/); no(cancel(g, 'gate', 'Challans', get(), 'Not needed'), /already received back/);
  no(change(g, 'gate', 'Challan_Items', g.table('Challan_Items')[0], { qty: 2 }), /already received back/); no(change(g, 'gate', 'Challan_Items', g.table('Challan_Items')[0], { receivedBack: 4 }), /filled by the system/);
  saved(cancel(g, 'gate', 'Material_Inward', row(g, 'Material_Inward', 'ref', r.key), 'Wrong count')); assert.equal(get().status, 'Open'); assert.equal(g.table('Challan_Items')[0].receivedBack, 0);
  saved(one(g, 'gate', 'Material_Inward', 'create', inward({ challan: c.ref, qty: 4 }))); saved(one(g, 'gate', 'Material_Inward', 'create', inward({ challan: c.ref, qty: 2, itemCode: 'LR-001', description: 'Sling' })));
  assert.equal(get().status, 'Returned'); saved(change(g, 'gate', 'Challans', get(), { status: 'Closed' })); no(change(g, 'gate', 'Challans', get(), { note: 'x' }), /closed/);
  const big = challan(g, Array.from({ length: 12 }, (_, i) => ({ description: 'Item ' + i, qty: 1 }))); no(one(g, 'admin', 'Challan_Items', 'create', { ref: big.ref, description: 'More', qty: 1, unit: 'NOS' }), /12 lines/);
  assert.match(change(g, 'admin', 'Challans', big, { status: 'Closed' }).error, /pending/); saved(change(g, 'admin', 'Challans', big, { status: 'Closed' }, { reason: 'Client kept the rest' })); assert.equal(audit(g, 'CHALLAN_CLOSED_PENDING').length, 1);
});

test('An interrupted return updates the challan once', () => {
  for (let stop = 1; stop <= 9; stop++) {
    const g = readyGoogle(), c = challan(g, [{ description: 'Jack', qty: 4 }]), e = entry('Material_Inward', 'create', inward({ challan: c.ref, qty: 3 }));
    g.writes = 0; g.failAfterWrites = stop; g.as('gate', 'save', { entries: [e] }); g.failAfterWrites = Infinity;
    assert.ok(['saved', 'already'].includes(send(g, 'gate', e)[0].state));
    assert.equal(g.table('Challan_Items')[0].receivedBack, 3, 'stopped after write ' + stop); assert.equal(g.table('Challans')[0].status, 'Partially Returned'); assert.equal(g.table('Material_Inward').length, 1);
  }
});

test('ADM-29 the net weight is calculated from gross and tare', () => {
  const g = readyGoogle(), r = saved(one(g, 'admin', 'Material_Inward', 'create', inward({ gross: 1200.5, tare: 200, net: 5 }))); assert.equal(r.record.net, 1000.5); assert.equal(r.key, 'IN-0001');
});

test('ADM-36, R-ST-08 gate entries change stock only when accepted, matched by item code', () => {
  const g = readyGoogle(), stock = () => row(g, 'Tools', 'itemId', 'SAMPLE-001').qty, dec = d => one(g, 'admin', 'Gate_Acceptance', 'create', d);
  saved(one(g, 'gate', 'Material_Inward', 'create', inward({ itemCode: 'SAMPLE-001', qty: 6 }))); saved(one(g, 'gate', 'Material_Inward', 'create', inward({ description: 'Unknown thing', qty: 1 })));
  saved(one(g, 'gate', 'Material_Outward', 'create', inward({ itemCode: 'SAMPLE-001', qty: 50 }))); assert.equal(stock(), 4);
  no(dec({ gateRef: 'IN-0002' }), /no item code/); no(dec({ gateRef: 'IN-0001', qty: 5 }), /correct the entry/); no(dec({ gateRef: 'OUT-0001' }), /Only 4 EA/); no(dec({ gateRef: 'IN-0099' }), /not found/);
  const r = saved(dec({ gateRef: 'IN-0001' })); assert.equal(stock(), 10); no(dec({ gateRef: 'IN-0001' }), /already decided/);
  no(cancel(g, 'gate', 'Material_Inward', row(g, 'Material_Inward', 'ref', 'IN-0001'), 'Wrong'), /already decided/);
  no(dec({ gateRef: 'IN-0002', status: 'Corrected', itemId: 'SAMPLE-001', qty: 2 }), /Give a reason/); saved(dec({ gateRef: 'IN-0002', status: 'Corrected', itemId: 'SAMPLE-001', qty: 2, reason: 'Counted again' })); assert.equal(stock(), 12);
  saved(dec({ gateRef: 'OUT-0001', status: 'Rejected', reason: 'Never left the store' })); assert.equal(stock(), 12);
  saved(cancel(g, 'store', 'Gate_Acceptance', row(g, 'Gate_Acceptance', 'acceptanceId', r.key), 'Wrong item')); assert.equal(stock(), 6);
  no(change(g, 'store', 'Gate_Acceptance', row(g, 'Gate_Acceptance', 'gateRef', 'IN-0002'), { qty: 9 }), /cannot be edited/);
});

test('ADM-19, ADM-21, ADM-22 a vault record: Drive link, edit, archive with a reason, and only the own department', () => {
  const g = readyGoogle(), add = (seat, link, more = {}) => g.as(seat, 'upload', { code: code(), at: now(), department: 'store', folder: 'tpi', title: 'Crane TPI', category: 'TPI certificate', expiry: day(9), link, ...more });
  const good = g.driveFile('tpi.pdf', 'application/pdf', [37, 80, 68, 70]);
  assert.match(add('admin', g.driveFile('open.pdf', 'application/pdf', [1], 'ANYONE_WITH_LINK')).error, /Restricted/); assert.match(add('admin', 'https://example.com/x').error, /Google Drive/); assert.match(add('admin', g.driveFile('x.exe', 'application/octet-stream')).error, /JPG, PNG and PDF/);
  assert.match(add('admin', 'https://drive.google.com/file/d/' + 'x'.repeat(30) + '/view').error, /cannot open/); assert.equal(add('store', good).code, 'NOT_ALLOWED');
  const r = add('admin', good + '/view?usp=sharing'); assert.ok(r.ok, r.error); const d = () => row(g, 'Vault_Documents', 'documentId', r.key);
  assert.ok(!JSON.stringify(r).includes(d().fileId), 'the file address stays on the server'); assert.match(g.as('store', 'openFile', { recordId: d().recordId }).file, /^data:application\/pdf/); assert.equal(g.as('gate', 'openFile', { recordId: d().recordId }).ok, false);
  saved(change(g, 'admin', 'Vault_Documents', d(), { title: 'Crane TPI 2027', expiry: day(300) })); saved(change(g, 'store', 'Vault_Documents', d(), { note: 'Checked' }));
  no(change(g, 'gate', 'Vault_Documents', d(), { note: 'x' }), /another department/); no(change(g, 'admin', 'Vault_Documents', d(), { department: 'hr' }), /stays in the vault/); no(one(g, 'admin', 'Vault_Documents', 'create', { department: 'hr', title: 'x' }), /with its file/);
  no(cancel(g, 'admin', 'Vault_Documents', d(), ''), /reason/); saved(cancel(g, 'admin', 'Vault_Documents', d(), 'Replaced')); assert.equal(d().status, 'Cancelled');
});

test('ADM-03 the idle time is 2 to 120 minutes and reaches open sessions', () => {
  const g = readyGoogle(), s = () => g.table('Settings').find(x => x.name === 'idleMinutes');
  for (const v of ['1', '121', 'abc', '']) no(change(g, 'admin', 'Settings', s(), { value: v }), /2 to 120/);
  no(one(g, 'admin', 'Settings', 'create', { name: 'other', value: '1' }), /not known/); assert.equal(change(g, 'hr', 'Settings', s(), { value: '5' }).state, 'refused');
  assert.equal(g.as('gate', 'changes').idleMinutes, 15); saved(change(g, 'admin', 'Settings', s(), { value: '30' })); assert.equal(g.as('gate', 'changes').idleMinutes, 30); assert.equal(g.as('store', 'me').config.idleMinutes, 30);
});

test('NEW-35 a confirmed rate needs its source and is not edited afterwards', () => {
  const g = readyGoogle(), r = { name: 'Provident fund, worker %', value: 12, startDate: '2026-04-01' }, had = g.table('Rate_Table').length;
  no(one(g, 'admin', 'Rate_Table', 'create', { ...r, status: 'Confirmed' }), /source/); assert.equal(one(g, 'hr', 'Rate_Table', 'create', r).state, 'refused');
  saved(one(g, 'admin', 'Rate_Table', 'create', { ...r, status: 'Confirmed', source: 'Notification', confirmedBy: 'Accountant' }));
  no(change(g, 'admin', 'Rate_Table', g.table('Rate_Table').at(-1), { value: 10 }), /not edited/); assert.equal(g.as('hr', 'changes').rows.filter(x => x[0] === 'Rate_Table').length, had + 1);
});

test('R-AD-04, NEW-33, NEW-34 Admin approves or returns a payroll month and a contractor bill', () => {
  const g = readyGoogle(), put = (t, d) => { const c = code(); g.run(`insert_('${t}', ${JSON.stringify(d)}, '${c}', SYSTEM_)`); return row(g, t, 'recordId', c); };
  const run = put('Pay_Runs', { month: '2026-12', category: 'Monthly', status: 'Submitted', workers: 3, totalNet: 1000 });
  const ask = (rec, table, decision, comment, more = {}) => g.as('admin', 'decide', { code: code(), table, recordId: rec.recordId, version: rec.version, decision, comment, ...more });
  assert.match(ask(run, 'Pay_Runs', 'return', '').error, /what HR has to correct/); assert.equal(ask({ ...run, version: 9 }, 'Pay_Runs', 'approve').code, 'CLASH');
  const same = { code: code() }; assert.ok(ask(run, 'Pay_Runs', 'approve', '', same).ok); assert.ok(ask(run, 'Pay_Runs', 'approve', '', same).ok, 'a repeated tap');
  const done = g.table('Pay_Runs')[0]; assert.equal(done.status, 'Approved'); assert.equal(done.approvedBy, 'Test Admin'); assert.ok(done.lockedAt); assert.equal(done.version, 2); assert.match(ask(done, 'Pay_Runs', 'return', 'Late').error, /is Approved/); assert.equal(audit(g, 'PAYROLL_LOCKED').length, 1);
  no(change(g, 'hr', 'Pay_Runs', done, { comment: 'x' }), /filled by the system/); no(change(g, 'hr', 'Pay_Runs', done, { pfCap: false }), /approved and locked/);
  const bill = n => put('Contract_Bills', { workOrderId: 'WO-001', contractorId: 'CON-001', period: '2026-12', amount: n, status: 'Checked' });
  assert.ok(ask(bill(200000), 'Contract_Bills', 'approve').ok); const big = bill(60000); assert.equal(ask(big, 'Contract_Bills', 'approve').code, 'OVER_VALUE'); assert.ok(ask(big, 'Contract_Bills', 'approve', 'Extra work agreed').ok);
});

test('ADM-16, ADM-17 the audit log comes in pages and filters by seat, username, action, person and India date', () => {
  const g = readyGoogle(); let before, n = 0, first; do { const r = g.as('admin', 'auditLog', { size: 4, before, withActions: !before }); assert.ok(r.rows.length <= 4); if (!first) first = r; n += r.rows.length; before = r.next; } while (before);
  assert.equal(n, first.total); assert.ok(first.actions.includes('FIRST_RUN_SETUP'));
  assert.ok(g.as('admin', 'auditLog', { username: 'hr.desk' }).rows.every(r => r.username === 'hr.desk')); assert.equal(g.as('admin', 'auditLog', { from: day(0), to: day(0), size: 500 }).rows.length, first.total); assert.equal(g.as('admin', 'auditLog', { to: day(-1) }).rows.length, 0); assert.ok(g.as('admin', 'auditLog', { find: 'test GATE' }).rows.length > 0);
});

test('ADM-09, NEW-36 System health shows the last sync and the waiting entries of each seat', () => {
  const g = readyGoogle(); g.as('gate', 'changes', { waiting: 3, page: '2027.2.abc' }); const s = g.as('admin', 'health').seats; assert.deepEqual(s.map(x => [x.seat, x.waiting]), [['admin', 0], ['hr', 0], ['gate', 3], ['store', 0], ['purchase', 0]]); assert.ok(s[2].lastSync); assert.equal(s[2].page, '2027.2.abc');
});

test('ADM-15, ADM-18 vault test, and an Admin backup without PIN hashes or file addresses', () => {
  const g = readyGoogle(); assert.ok(g.as('admin', 'testVault').lines.every(l => l.ok)); Object.values(g.folders).find(f => f.name === '01_TPI_Certificates').trashed = true; assert.deepEqual(g.as('admin', 'testVault').lines.filter(l => !l.ok).map(l => l.department), ['store']);
  const text = JSON.stringify(g.as('admin', 'adminExport')); assert.ok(/"Seats"/.test(text)); for (const s of g.table('Seats')) { assert.ok(!text.includes(s.pinHash)); assert.ok(!text.includes(s.salt)); } assert.doesNotMatch(text, /fileId|pinHash|salt/); assert.equal(audit(g, 'EXPORT').length, 1);
  const c = g.as('admin', 'me').config; assert.match(c.vaults.hr, /^https:\/\/drive/); assert.equal(g.as('hr', 'me').config.vaults, undefined); assert.equal(c.letterhead.signatory, 'SAMPLE SIGNATORY');
});

test('A chosen version from a clash follows the same rules as a normal entry', () => {
  const g = readyGoogle(), t = row(g, 'Tools', 'itemId', 'SAMPLE-002'); saved(change(g, 'store', 'Tools', t, { bin: 'A' })); assert.equal(change(g, 'admin', 'Tools', t, { qty: 5 }).state, 'clash');
  const c = g.as('store', 'clashes').clashes[0]; assert.ok(g.as('store', 'settleClash', { code: c.code, keep: 'other' }).ok); const x = row(g, 'Tools', 'itemId', 'SAMPLE-002'); assert.equal(x.qty, 5); assert.equal(x.qtyConfirmedBy, 'Test store'); assert.equal(x.bin, 'A');
});
