/* Gateway tests with the Google stand-in. Each name starts with the requirement it covers (Document 02). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGoogle, readyGoogle, code, OWNER } from './google-emulator.mjs';

const visitor = (extra = {}) => ({ name: 'Test Visitor', host: 'Test Host', timeIn: new Date().toISOString(), ...extra });
const entry = (table, operation, data, more = {}) => ({ code: code(), table, operation, data, at: new Date().toISOString(), ...more });
const saveOne = (g, seat, e) => { const r = g.as(seat, 'save', { entries: [e] }); assert.ok(r.ok, r.error); return r.results[0]; };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('R-CL-01 setup creates 5 databases, 6 vaults and the daily jobs, and every line passes', () => {
  const g = createGoogle(), report = g.run('setupFreshEnvironment()');
  assert.match(report, /EVERY LINE PASSED/);
  assert.doesNotMatch(report, /FAIL/);
  assert.equal(Object.values(g.files).filter(f => f.sheets).length, 5);
  assert.equal(Object.values(g.folders).filter(f => /^0\d_/.test(f.name)).length, 27);
  assert.deepEqual(g.triggers.map(t => [t.fn, t.hour, t.zone]), [['dailyBackup', 1, 'Asia/Kolkata'], ['dailyDigest', 7, 'Asia/Kolkata']]);
  for (const f of Object.values(g.files)) assert.equal(f.parent.name, 'Databases');
  assert.ok(!Object.values(g.files).some(f => f.sheets.some(s => ['Sheet1', 'Setup_Check'].includes(s.name))));
});

test('R-CL-01 setup stops at once in the wrong Google account', () => {
  const g = createGoogle({ user: 'someone@example.com' });
  assert.throws(() => g.run('setupFreshEnvironment()'), /STOPPED/);
  assert.equal(Object.keys(g.files).length, 0);
});

test('R-CL-02 a second run creates nothing, and keeps the data', () => {
  const g = createGoogle();
  g.run('setupFreshEnvironment()');
  const files = Object.keys(g.files).length, folders = Object.keys(g.folders).length, rows = g.table('Employees').length;
  assert.match(g.run('setupFreshEnvironment()'), /Newly created in this run: 0\n/);
  assert.equal(Object.keys(g.files).length, files);
  assert.equal(Object.keys(g.folders).length, folders);
  assert.equal(g.table('Employees').length, rows);
  assert.equal(g.triggers.length, 2);
});

test('R-CL-02 a run that is stopped anywhere continues without a second copy', () => {
  for (const stop of [1, 9, 23, 41, 60, 70, 80, 95, 110, 130, 150]) {
    const g = createGoogle();
    g.failAfterWrites = stop;
    try { g.run('setupFreshEnvironment()'); } catch { /* stopped by Google */ }
    g.failAfterWrites = Infinity;
    assert.match(g.run('setupFreshEnvironment()'), /EVERY LINE PASSED/, 'stopped after ' + stop);
    const books = Object.values(g.files).filter(f => f.sheets && !f.trashed);
    assert.equal(books.length, 5, 'stopped after ' + stop);
    assert.equal(new Set(g.table('Employees').map(r => r.recordId)).size, g.table('Employees').length);
    assert.equal(g.table('Employees').length, 4); assert.ok(g.table('Employees').every(e => e.cardCode));
  }
});

test('R-CL-03 LIVE gets no sample record and refuses the TEST restore', () => {
  const g = createGoogle({ environment: 'LIVE' });
  assert.match(g.run('setupFreshEnvironment()'), /EVERY LINE PASSED/);
  assert.equal(g.table('Employees').length + g.table('Tools').length + g.table('Visitors').length, 0);
  assert.throws(() => g.run('restoreOneBackup()'), /LIVE/);
});

test('A heading changed by hand is reported and nothing is overwritten', () => {
  const g = createGoogle();
  g.run('setupFreshEnvironment()');
  g.sheet('hr', 'Employees').cells[0][3] = 'Something else';
  assert.match(g.run('setupFreshEnvironment()'), /FAIL \| 4. HR database.*Something else/);
});

test('An older version of the script goes on working after a newer one has added a column, and leaves that column alone', () => {
  const g = readyGoogle(), sh = g.sheet('hr', 'Employees'), width = sh.cells[0].length, old = g.table('Employees').length;
  sh.maxCols++; sh.cells[0].push('Column of a newer version'); sh.cells[1][width] = 'its value'; g.run("setProp_('SCHEMA', '2099.1')");      // as a newer version leaves the database
  assert.equal(g.post({ action: 'ping' }).ok, true); assert.equal(g.run("prop_('SCHEMA')"), g.run('D.VERSION')); assert.equal(g.table('Employees').length, old);
  const r = g.as('hr', 'save', { entries: [{ code: code(), table: 'Employees', operation: 'create', data: { category: 'Daily', name: 'After the return', trade: 'Rigger' }, at: new Date().toISOString() }] }); assert.equal(r.results[0].state, 'saved', r.results[0].error);
  assert.equal(sh.cells[0][width], 'Column of a newer version'); assert.equal(sh.cells[1][width], 'its value'); assert.match(g.run('setupFreshEnvironment()'), /EVERY LINE PASSED/);
});

test('R-AC-02 the first run needs the one-time code and then closes', () => {
  const g = createGoogle();
  g.run('setupFreshEnvironment()');
  assert.equal(g.post({ action: 'ping' }).firstRun, true);
  const body = { action: 'firstRun', username: 'chief', pin: '482915', operator: 'Test Admin' };
  assert.equal(g.post({ ...body, setupCode: 'AAAA-AAAA-AAAA' }).ok, false);
  assert.equal(g.post(body).ok, false);
  const setupCode = g.setupCode();
  assert.equal(g.post({ ...body, setupCode, pin: '123456' }).ok, false);
  assert.equal(g.post({ ...body, setupCode }).ok, true);
  assert.equal(g.post({ ...body, setupCode }).ok, false);
  assert.equal(g.post({ action: 'ping' }).firstRun, false);
});

test('R-AC-02 the setup code runs out after 24 hours', () => {
  const g = createGoogle();
  g.run('setupFreshEnvironment()');
  const setupCode = g.setupCode();
  g.clock = 24 * 3600000 + 1000;
  assert.match(g.post({ action: 'firstRun', setupCode, username: 'chief', pin: '482915', operator: 'Test Admin' }).error, /run out/);
});

test('R-AC-01, R-PU-01 exactly 5 seats, managed only by Admin', () => {
  const g = readyGoogle();
  assert.match(g.as('admin', 'saveSeat', { seat: 'finance', username: 'finance', pin: '739264' }).error, /exactly 5 seats/);
  for (const seat of ['hr', 'gate', 'store']) for (const a of ['seats', 'saveSeat', 'unlockSeat', 'endSeat']) assert.equal(g.as(seat, a, { seat: 'hr', username: 'x.y', pin: '739264' }).code, 'NOT_ALLOWED');
  assert.equal(g.table('Seats').length, 4);
});

test('R-AC-04 a PIN has 6 digits and is not a simple one', () => {
  const g = readyGoogle();
  for (const pin of ['1234', '12345', '1234567', 'abcdef', '111111', '123456', '654321', '987654', '121212', '123123', '']) {
    const r = g.as('admin', 'saveSeat', { seat: 'hr', pin: pin || '000000' });
    assert.equal(r.ok, false, pin);
  }
});

test('R-AC-05 the first PIN must be changed before any record opens, and a lost Admin PIN needs the Google account', () => {
  const g = readyGoogle();
  g.as('admin', 'saveSeat', { seat: 'hr', pin: '739264' });
  const s = g.post({ action: 'signIn', username: 'hr.desk', pin: '739264', operator: 'Test hr' });
  assert.equal(s.session.mustChange, true);
  assert.equal(s.deviceLock, undefined);
  for (const a of ['changes', 'save', 'me', 'reveal', 'upload']) assert.equal(g.post({ action: a, token: s.session.token }).code, 'CHANGE_PIN');
  assert.equal(g.post({ action: 'changePin', token: s.session.token, oldPin: '739264', newPin: '739264' }).ok, false);
  assert.equal(g.post({ action: 'changePin', token: s.session.token, oldPin: '739264', newPin: '826153' }).ok, true);
  g.run('resetAdminPin()');
  assert.equal(g.signIn('admin').ok, false);
  assert.equal(g.post({ action: 'firstRun', setupCode: g.setupCode(), username: 'chief', pin: '915372', operator: 'Test Admin' }).ok, true);
  assert.equal(g.table('Seats').length, 4);
});

test('R-AC-06 no hash, salt or secret leaves the server, and equal PINs have different hashes', () => {
  const g = readyGoogle(), seats = g.table('Seats');
  assert.equal(new Set(seats.map(s => s.salt)).size, 4);
  assert.ok(seats.every(s => /^[0-9a-f]{64}$/.test(s.pinHash)));
  const secrets = [...seats.flatMap(s => [s.pinHash, s.salt]), g.props.PIN_SECRET, g.props.AUDIT_KEY, g.props.DEVICE_SECRET];
  const replies = ['seats', 'health', 'auditLog', 'me', 'changes', 'clashes'].map(a => JSON.stringify(g.as('admin', a))).join() + JSON.stringify(g.signIn('gate')) + JSON.stringify(g.post({ action: 'ping' }));
  for (const x of secrets) assert.ok(!replies.includes(x));
  const cells = JSON.stringify(Object.values(g.files).filter(f => f.sheets).map(f => f.sheets.map(s => s.cells)));
  for (const pin of Object.values(g.pins)) assert.ok(!cells.includes('"' + pin + '"'));
});

test('R-AC-07 five wrong PINs lock for 1, 5, 15 and 60 minutes, then up to a day on a new device, and a known device is counted separately', () => {
  const g = readyGoogle(), known = { devices: [g.seats.hr.device, g.seats.gate.device] };
  const wrong = () => g.post({ action: 'signIn', username: 'gate.desk', pin: '700000', operator: 'Stranger' });
  for (const minutes of [1, 5, 15, 60, 240, 1440, 1440]) {
    for (let i = 0; i < 4; i++) assert.equal(wrong().code, 'BAD_SIGN_IN');
    const r = wrong();
    assert.equal(r.code, 'LOCKED');
    assert.equal(r.retryInSeconds, minutes * 60);
    assert.equal(g.post({ action: 'signIn', username: 'gate.desk', pin: g.pins.gate, operator: 'Test gate' }).code, 'LOCKED');
    g.clock += minutes * 60000 + 1000;
  }
  for (let i = 0; i < 5; i++) wrong();
  const own = g.post({ action: 'signIn', username: 'gate.desk', pin: g.pins.gate, operator: 'Test gate', ...known });
  assert.equal(own.ok, true, 'the own device still works');
  assert.equal(g.signIn('admin').ok, true);                                              // two days have passed
  assert.equal(g.as('admin', 'seats').seats.find(s => s.seat === 'gate').locked, true);
  g.as('admin', 'unlockSeat', { seat: 'gate' });
  assert.equal(g.signIn('gate').ok, true);
  assert.ok(g.table('Audit_Log').some(a => a.action === 'SIGN_IN_LOCKED' && a.seat === 'gate'));
});

test('R-AC-07 a made-up username gets the same answers and leaves no script setting', () => {
  const g = readyGoogle(), before = Object.keys(g.props).length;
  for (const left of [4, 3, 2, 1]) assert.match(g.post({ action: 'signIn', username: 'nobody', pin: '700000', operator: 'Stranger' }).error, new RegExp(left + ' tries left'));
  assert.equal(g.post({ action: 'signIn', username: 'nobody', pin: '700000', operator: 'Stranger' }).code, 'LOCKED');
  assert.equal(Object.keys(g.props).length, before);
});

test('R-OF-04 the key that opens waiting entries stays the same for a device, and differs between seats and devices', () => {
  const g = readyGoogle(), first = g.seats.gate, again = g.signIn('gate', { devices: [first.device] }), other = g.signIn('gate');
  assert.equal(again.deviceLock, first.deviceLock);
  assert.notEqual(other.deviceLock, first.deviceLock);
  const thief = g.signIn('gate', { devices: [{ id: first.device.id, key: '0'.repeat(64) }] });
  assert.notEqual(thief.device.id, first.device.id);
});

test('R-DP-04, R-AC-08 a session ends after 12 hours, at sign-out, when disabled, and at a new sign-in', () => {
  const g = readyGoogle();
  g.clock = 12 * 3600000 + 1000;
  assert.equal(g.as('gate', 'me').code, 'SIGN_IN_REQUIRED');
  g.signIn('gate'); assert.equal(g.as('gate', 'me').ok, true);
  g.as('gate', 'signOut'); assert.equal(g.as('gate', 'me').code, 'SIGN_IN_REQUIRED');
  g.signIn('admin'); g.signIn('gate');
  g.as('admin', 'saveSeat', { seat: 'gate', status: 'Disabled' });
  assert.equal(g.as('gate', 'me').code, 'SIGN_IN_REQUIRED');
  assert.equal(g.signIn('gate').code, 'NOT_ALLOWED');
});

test('R-AC-08 the older device may still send what was waiting, but reads nothing and sends nothing new', () => {
  const g = readyGoogle(), older = g.seats.gate.session.token, waiting = entry('Visitors', 'create', visitor());
  g.signIn('gate');
  const r = g.post({ action: 'save', token: older, entries: [waiting] });
  assert.equal(r.results[0].state, 'saved');
  assert.equal(g.post({ action: 'changes', token: older }).code, 'SIGN_IN_REQUIRED');
  const late = entry('Visitors', 'create', visitor(), { at: new Date(Date.now() + 3600000).toISOString() });
  assert.equal(g.post({ action: 'save', token: older, entries: [late] }).results[0].state, 'retry');
  g.as('admin', 'saveSeat', { seat: 'gate', status: 'Disabled' });
  assert.equal(g.post({ action: 'save', token: older, entries: [entry('Visitors', 'create', visitor())] }).code, 'SIGN_IN_REQUIRED');
});

test('R-AC-11 a made-up session gets no data', () => {
  const g = readyGoogle();
  for (const token of ['', 'admin', 'admin.' + '0'.repeat(64), 'system.x', '__proto__.x', null, 5]) for (const a of ['me', 'changes', 'seats', 'save', 'health', 'openFile']) {
    const r = g.post({ action: a, token });
    assert.equal(r.code, 'SIGN_IN_REQUIRED', a + ' ' + token);
    assert.equal(r.rows, undefined);
  }
  for (const a of ['', 'constructor', '__proto__', 'toString', 'rows_']) assert.equal(g.post({ action: a }).ok, false);
  assert.equal(g.post('not json').ok, false);
  assert.equal(g.post('null').ok, false);
});

test('R-AC-12 the audit log names the seat and the person on duty', () => {
  const g = readyGoogle();
  saveOne(g, 'gate', entry('Visitors', 'create', visitor()));
  g.as('gate', 'changeOperator', { operator: 'Second Guard' });
  saveOne(g, 'gate', entry('Visitors', 'create', visitor()));
  const sync = g.table('Audit_Log').filter(a => a.action === 'SYNC');
  assert.deepEqual(sync.map(a => [a.seat, a.username, a.operator]), [['gate', 'gate.desk', 'Test gate'], ['gate', 'gate.desk', 'Second Guard']]);
  assert.equal(g.table('Shifts').filter(s => s.seat === 'gate').length, 2);
});

test('R-AC-13 a changed, removed or cut-off audit row is found and named', () => {
  const g = readyGoogle();
  assert.deepEqual(['intact', 'next'].map(k => g.as('admin', 'checkAudit')[k]), [true, null]);
  const sh = g.sheet('admin', 'Audit_Log'), keep = sh.cells.map(r => r.slice());
  sh.cells[4][5] = 'NOTHING_HAPPENED';
  assert.equal(g.as('admin', 'checkAudit').brokenAt, 4);
  sh.cells = keep.map(r => r.slice()); sh.cells.splice(4, 1);
  assert.equal(g.as('admin', 'checkAudit').brokenAt, 4);
  sh.cells = keep.slice(0, -1).map(r => r.slice());
  assert.equal(g.as('admin', 'checkAudit').intact, false);
  sh.cells = keep.map(r => r.slice());
  assert.equal(g.as('admin', 'checkAudit').intact, true);
  assert.equal(g.as('admin', 'checkAudit', { from: 3 }).intact, true);
});

test('R-AC-14 Guard mode adds but never edits or cancels, and leaving it needs the PIN', () => {
  const g = readyGoogle(), made = saveOne(g, 'gate', entry('Visitors', 'create', visitor()));
  g.as('gate', 'changeMode', { mode: 'Guard' });
  const again = saveOne(g, 'gate', entry('Visitors', 'create', visitor()));
  assert.equal(again.state, 'saved');
  const change = (data, operation = 'update') => saveOne(g, 'gate', entry('Visitors', operation, data, { recordId: made.recordId, base: 1, reason: 'Testing' }));
  assert.equal(change({ name: 'Other name' }).state, 'refused');
  assert.equal(change({}, 'cancel').state, 'refused');
  assert.equal(change({ timeOut: new Date().toISOString(), status: 'Left' }).state, 'saved', 'a visitor can still be checked out');
  assert.equal(saveOne(g, 'gate', entry('Visitors', 'update', { timeOut: new Date().toISOString() }, { recordId: made.recordId, base: 2 })).state, 'refused');
  assert.equal(g.as('gate', 'changeMode', { mode: 'Full access' }).ok, false);
  assert.equal(g.as('gate', 'changeMode', { mode: 'Full access', pin: '700000' }).ok, false);
  assert.equal(g.as('gate', 'changeMode', { mode: 'Full access', pin: g.pins.gate }).ok, true);
  assert.equal(g.as('hr', 'changeMode', { mode: 'Guard' }).ok, false);
});

test('R-LK-01 each seat gets only its own fields', () => {
  const g = readyGoogle();
  const read = seat => { const out = {}; for (const [t, r] of g.as(seat, 'changes').rows) (out[t] ||= []).push(r); return out; };
  const base = ['recordId', 'updatedAt', 'version'];
  assert.deepEqual(Object.keys(read('store').Employees[0]).sort(), ['cardCode', 'dept', 'empId', 'name', 'status', ...base].sort());
  assert.deepEqual(Object.keys(read('gate').Employees[0]).sort(), ['cardCode', 'contractorId', 'dept', 'empId', 'name', 'papersUntil', 'status', ...base].sort(), 'the contractor number and the day of the papers let the Gate warn offline');
  assert.deepEqual(Object.keys(read('gate').Contractors[0]).sort(), ['agency', 'contractorId', 'headcountLimit', 'insuranceExpiry', 'licenceExpiry', 'status', ...base].sort());
  assert.deepEqual(Object.keys(read('gate').Tools[0]).sort(), ['category', 'itemId', 'name', 'qty', 'status', 'uom', ...base].sort());
  assert.deepEqual(Object.keys(read('hr')).filter(t => ['Tools', 'Visitors', 'Loans'].includes(t)), []);
  assert.equal(read('store').Visitors, undefined);
  for (const seat of ['admin', 'hr', 'gate', 'store']) for (const t of ['Seats', 'Sessions', 'Devices', 'Audit_Log', 'Change_History_HR', 'Counters']) assert.equal(read(seat)[t], undefined);
});

test('R-AC-13, R-DP-02 private data: masked for HR, hidden from Admin, and every opening is logged', () => {
  const g = readyGoogle({ openTables: ['Employees'] });
  const e = entry('Employees', 'create', { category: 'Daily', name: 'Test Worker', aadhaar: '2345 6789 0124', account: '001234567890', ifsc: 'test0123456', basic: 100 });
  assert.equal(saveOne(g, 'hr', e).state, 'saved');
  const row = seat => g.as(seat, 'changes').rows.filter(r => r[1].name === 'Test Worker')[0][1];
  assert.equal(row('hr').aadhaar, '\u2022\u2022\u2022\u20220124');
  assert.equal(row('hr').account, '\u2022\u2022\u2022\u20227890');
  assert.equal(row('admin').basic, undefined);
  assert.ok(row('admin')._hidden.includes('basic'));
  const open = g.as('admin', 'reveal', { table: 'Employees', recordId: e.code });
  assert.equal(open.fields.aadhaar, '234567890124');
  assert.equal(open.fields.account, '001234567890', 'leading zeros are kept');
  assert.equal(g.as('gate', 'reveal', { table: 'Employees', recordId: e.code }).code, 'NOT_ALLOWED');
  assert.ok(g.table('Audit_Log').some(a => a.action === 'PRIVATE_DATA_OPENED' && a.seat === 'admin'));
  assert.ok(!JSON.stringify(g.table('Change_History_HR')).includes('234567890124'));
  assert.equal(saveOne(g, 'hr', entry('Employees', 'update', { aadhaar: row('hr').aadhaar }, { recordId: e.code, base: 1 })).state, 'refused', 'a masked number cannot overwrite the real one');
});

test('R-LK-04 the same entry sent 5 times makes one record and one history line', () => {
  const g = readyGoogle(), e = entry('Visitors', 'create', visitor());
  const r = Array.from({ length: 5 }, () => saveOne(g, 'gate', e));
  assert.deepEqual(r.map(x => x.state), ['saved', 'already', 'already', 'already', 'already']);
  assert.equal(new Set(r.map(x => x.key)).size, 1);
  assert.equal(g.table('Visitors').filter(v => v.recordId === e.code).length, 1);
  assert.equal(g.table('Change_History_GATE').filter(h => h.entryCode === e.code).length, 1);
});

test('R-LK-04 an entry that was cut off after the record was written is completed, not repeated', () => {
  for (let stop = 1; stop < 7; stop++) {
    const g = readyGoogle(), e = entry('Visitors', 'create', visitor());
    g.failAfterWrites = g.writes + stop;
    g.as('gate', 'save', { entries: [e] });
    g.failAfterWrites = Infinity;
    assert.ok(['saved', 'already'].includes(saveOne(g, 'gate', e).state));
    assert.equal(g.table('Visitors').filter(v => v.recordId === e.code).length, 1);
    assert.equal(g.table('Change_History_GATE').filter(h => h.entryCode === e.code).length, 1);
    const keys = g.table('Visitors').map(v => v.passNo);
    assert.equal(new Set(keys).size, keys.length);
  }
});

test('R-LK-03 a clash keeps both versions, and the owner chooses', () => {
  const g = readyGoogle(), made = saveOne(g, 'gate', entry('Visitors', 'create', visitor()));
  const one = entry('Visitors', 'update', { company: 'Company A' }, { recordId: made.recordId, base: 1 }), two = entry('Visitors', 'update', { company: 'Company B' }, { recordId: made.recordId, base: 1 });
  assert.equal(saveOne(g, 'gate', one).state, 'saved');
  assert.equal(saveOne(g, 'gate', two).state, 'clash');
  assert.equal(saveOne(g, 'gate', two).state, 'clash', 'sending it again adds nothing');
  const list = g.as('gate', 'clashes').clashes;
  assert.equal(list.length, 1);
  assert.equal(list[0].now.company, 'Company A'); assert.equal(list[0].other.company, 'Company B');
  assert.equal(g.as('store', 'settleClash', { code: two.code, keep: 'other' }).ok, false);
  assert.equal(g.as('gate', 'settleClash', { code: two.code, keep: 'other' }).ok, true);
  assert.equal(g.table('Visitors').find(v => v.recordId === made.recordId).company, 'Company B');
  assert.equal(g.as('gate', 'clashes').clashes.length, 0);
});

test('R-LK-04 a new record is saved without reading the long history, and an older change behind it in the same request is still known', () => {
  const g = readyGoogle(), made = entry('Visitors', 'create', visitor()), first = entry('Visitors', 'update', { company: 'A' }, { recordId: made.code, base: 1 }), second = entry('Visitors', 'update', { company: 'B' }, { recordId: made.code, base: 2 });
  for (const e of [made, first, second]) assert.equal(saveOne(g, 'gate', e).state, 'saved');
  g.run(`READ_ = []; const real = column_; column_ = function (t, n) { READ_.push(t); return real(t, n); };`);
  const lone = saveOne(g, 'gate', entry('Visitors', 'create', visitor())); assert.equal(lone.state, 'saved'); assert.ok(!g.run('READ_.join()').includes('Change_History'), g.run('READ_.join()'));
  const next = entry('Visitors', 'create', visitor()), r = g.as('gate', 'save', { entries: [next, first, next, second, made] }).results;
  assert.deepEqual(r.map(x => x.state), ['saved', 'already', 'already', 'already', 'already']);
  assert.equal(g.table('Visitors').find(v => v.recordId === made.code).company, 'B'); assert.equal(g.table('Change_History_GATE').filter(h => h.recordId === next.code).length, 1);
});

test('A lone save asks Google everything before it writes, writes the settings once, and a change reads no long history', () => {
  const g = readyGoogle(), [no1, no2] = g.as('gate', 'reserveNumbers', { series: 'VIS', count: 2 }).numbers, first = entry('Visitors', 'create', visitor({ passNo: no1 })); saveOne(g, 'gate', first);
  for (const e of [entry('Visitors', 'create', visitor({ passNo: no2 })), entry('Visitors', 'update', { timeOut: new Date().toISOString(), status: 'Left' }, { recordId: first.code, base: 1 })]) {
    const calls = []; g.onCall = (table, k) => calls.push(table + ' ' + k);
    assert.equal(saveOne(g, 'gate', e).state, 'saved'); g.onCall = null;
    const at = calls.findIndex(c => / setValues$/.test(c)), after = calls.slice(at);
    assert.deepEqual(after.filter(c => !/ set\w+$/.test(c)), [], 'asked after the first writing');
    assert.equal(calls.filter(c => c === 'settings setProperties').length, 1); assert.equal(calls[calls.length - 1], 'settings setProperties');
    assert.ok(!calls.some(c => /^(Change_History|Clashing).* getValues$/.test(c)), calls.join());
    assert.ok(!calls.some(c => /^(Seats|Number_Blocks|Audit_Log) get(Values|LastRow)$/.test(c)), 'the Admin database is only written to: ' + calls.join());
    assert.ok(calls.length <= 13, calls.length + ' calls: ' + calls.join());
  }
  assert.equal(g.as('admin', 'checkAudit').intact, true);
});

test('A save follows the seat at once: disabled, a PIN that must be changed, and a number of another seat', () => {
  const g = readyGoogle(), [no1, no2] = g.as('gate', 'reserveNumbers', { series: 'VIS', count: 2 }).numbers, make = passNo => g.as('gate', 'save', { entries: [entry('Visitors', 'create', visitor({ passNo }))] });
  assert.equal(make(no1).results[0].state, 'saved'); assert.equal(make(no1).results[0].state, 'refused'); assert.match(make(no2.replace(/\d+$/, '900')).results[0].error, /not reserved/);
  assert.equal(g.as('admin', 'save', { entries: [entry('Visitors', 'create', visitor({ passNo: no2 }))] }).results[0].state, 'refused');
  g.run("SEATS_ = seatRow_('gate'); SEATS_.status = 'Disabled'; updateRow_('Seats', SEATS_)"); assert.equal(make(no2).code, 'SIGN_IN_REQUIRED');
  g.run("SEATS_.status = 'Active'; SEATS_.mustChange = true; updateRow_('Seats', SEATS_)"); assert.equal(make(no2).code, 'CHANGE_PIN');
  g.run("SEATS_.mustChange = false; updateRow_('Seats', SEATS_)"); assert.equal(make(no2).results[0].state, 'saved');
  assert.doesNotMatch(g.props.SEATS, /pin|salt/i);
});

test('When Google fails at the very end of a save, the entry can be sent again, no device misses it, and the audit log stays whole', () => {
  const g = readyGoogle(), e = entry('Visitors', 'create', visitor()), next = entry('Visitors', 'create', visitor()), start = g.as('gate', 'changes', { since: {}, epochs: {} });
  const seen = r => r.rows.filter(x => x[0] === 'Visitors').map(x => x[1].recordId);
  g.failFlush = true; assert.equal(g.as('gate', 'save', { entries: [e] }).ok, false);
  assert.equal(saveOne(g, 'gate', e).state, 'already'); assert.equal(saveOne(g, 'gate', next).state, 'saved');
  const got = seen(g.as('gate', 'changes', { since: start.since, epochs: start.epochs })); assert.ok(got.includes(e.code) && got.includes(next.code), got.join());
  assert.equal(g.table('Visitors').filter(v => v.recordId === e.code).length, 1); assert.equal(g.as('admin', 'checkAudit').intact, true);
  const log = g.sheet('admin', 'Audit_Log'), last = log.cells[log.getLastRow() - 1].slice(); last[0]++; log.cells[log.getLastRow()] = last;       // a row that somebody typed does not become a part of the log
  assert.equal(g.as('admin', 'checkAudit').intact, false); saveOne(g, 'gate', entry('Visitors', 'create', visitor())); assert.equal(g.as('admin', 'checkAudit').intact, true);
  log.cells[log.getLastRow() - 2][5] = 'CHANGED'; assert.equal(g.as('admin', 'checkAudit').intact, false);
});

test('Several offline changes to one record follow each other without a clash, also after a lost reply', () => {
  const g = readyGoogle(), made = entry('Visitors', 'create', visitor());
  const change = (data, base) => entry('Visitors', 'update', data, { recordId: made.code, base });
  const batch = [made, change({ company: 'A' }, 0), change({ purpose: 'B' }, 0), change({ company: 'C' }, 0)];
  const first = g.as('gate', 'save', { entries: batch.slice(0, 2) }).results.map(r => r.state);
  assert.deepEqual(first, ['saved', 'saved']);
  assert.deepEqual(g.as('gate', 'save', { entries: batch }).results.map(r => r.state), ['already', 'already', 'saved', 'saved']);
  const v = g.table('Visitors').find(x => x.recordId === made.code);
  assert.deepEqual([v.company, v.purpose, v.version], ['C', 'B', 4]);
});

test('NEW-21, R-SH-05 numbers are never used twice, and a numbered record is cancelled with a reason', () => {
  const g = readyGoogle(), a = saveOne(g, 'gate', entry('Visitors', 'create', visitor()));
  const cancel = reason => saveOne(g, 'gate', entry('Visitors', 'cancel', {}, { recordId: a.recordId, base: 1, reason }));
  assert.equal(cancel('').state, 'refused');
  assert.equal(cancel('Entered twice').state, 'saved');
  const b = saveOne(g, 'gate', entry('Visitors', 'create', visitor()));
  assert.deepEqual([a.key, b.key], ['VIS-002', 'VIS-003']);
  assert.equal(saveOne(g, 'gate', entry('Visitors', 'update', { name: 'X' }, { recordId: a.recordId, base: 2 })).state, 'refused');
  assert.equal(saveOne(g, 'gate', entry('Visitors', 'update', { status: 'Cancelled' }, { recordId: b.recordId, base: 1 })).state, 'refused');
});

test('R-GT-05, R-GT-06 challan numbers follow the April to March year and can be reserved for offline use', () => {
  const g = readyGoogle({ openTables: ['Challans'] });
  g.run("C.todayIndia = function () { return '2027-03-31'; }");
  const r = g.as('gate', 'reserveNumbers', { series: 'CHL', count: 20 });
  assert.equal(r.numbers.length, 20); assert.equal(r.numbers[0], 'BHLS-CHL-26-27-0001');
  const challan = ref => entry('Challans', 'create', { ref, date: '2027-03-31', type: 'Returnable', expectedBack: '2027-05-31' });
  assert.equal(saveOne(g, 'gate', challan('BHLS-CHL-26-27-0003')).key, 'BHLS-CHL-26-27-0003');
  assert.equal(saveOne(g, 'gate', challan('BHLS-CHL-26-27-0003')).reason, 'IN_USE');
  assert.equal(saveOne(g, 'gate', challan('BHLS-CHL-26-27-0099')).reason, 'BAD_NUMBER');
  assert.equal(saveOne(g, 'gate', challan('')).key, 'BHLS-CHL-26-27-0021');
  g.run("C.todayIndia = function () { return '2027-04-01'; }");
  assert.equal(saveOne(g, 'gate', challan('')).key, 'BHLS-CHL-27-28-0001');
  assert.equal(g.as('gate', 'returnNumbers', { numbers: ['BHLS-CHL-26-27-0020', 'BHLS-CHL-26-27-0500'] }).noted, 1);
  assert.equal(g.as('store', 'reserveNumbers', { series: 'CHL', count: 5 }).ok, false);
});

test('R-SH-07 the server repeats the field checks and refuses unknown fields', () => {
  const g = readyGoogle();
  const state = d => saveOne(g, 'gate', entry('Visitors', 'create', visitor(d)));
  assert.match(state({ name: '' }).error, /Name is needed/);
  assert.match(state({ phone: '12345' }).error, /10 digits/);
  assert.match(state({ timeOut: '2020-01-01T00:00:00Z' }).error, /before the time in/);
  assert.match(state({ salary: 5 }).error, /not in the dictionary/);
  assert.match(state({ rev: 5 }).error, /not in the dictionary/);
  assert.equal(saveOne(g, 'gate', entry('Seats', 'create', { seat: 'x' })).state, 'refused');
  assert.equal(saveOne(g, 'gate', entry('Loans', 'create', {})).state, 'refused');
  assert.equal(saveOne(g, 'gate', entry('constructor', 'create', {})).state, 'refused');
  assert.equal(saveOne(g, 'gate', entry('Requisitions', 'create', { role: 'Fitter' })).state, 'refused', 'HR owns this table');
  assert.equal(saveOne(g, 'store', entry('Settings', 'create', { name: 'x', value: 'y' })).state, 'refused');
});

test('R-SH-11 formula-like and tag-like text stays plain text', () => {
  const g = readyGoogle();
  for (const name of ['=HYPERLINK("http://x")', '+919999', '-5', '@SUM(A1)', "'quoted", '<img src=x onerror=1>', '2027-01-05', '007', 'TRUE']) {
    const r = saveOne(g, 'gate', entry('Visitors', 'create', visitor({ name })));
    assert.equal(r.state, 'saved');
    assert.equal(g.table('Visitors').find(v => v.recordId === r.recordId).name, name);
  }
});

test('R-ST-02 TBD is kept as TBD and is never 0', () => {
  const g = readyGoogle({ openTables: ['Tools'] });
  const tool = qty => ({ category: 'Safety & PPE', name: 'Item', uom: 'EA', qty });
  const make = q => saveOne(g, 'store', entry('Tools', 'create', tool(q)));
  assert.equal(make('tbd').record.qty, 'TBD'); assert.equal(make('').record.qty, 'TBD'); assert.equal(make(0).record.qty, 0); assert.equal(make('12').record.qty, 12);
  assert.equal(make(-1).state, 'refused'); assert.equal(make('many').state, 'refused'); assert.equal(make(1.5).state, 'refused');
});

test('Changes arrive in pages, once each, and start again after a restore', () => {
  const g = readyGoogle();
  for (let i = 0; i < 84; i++) g.as('gate', 'save', { entries: Array.from({ length: 25 }, () => entry('Visitors', 'create', visitor())) });
  let since = {}, epochs = {}, seen = [], calls = 0, r;
  do { r = g.as('gate', 'changes', { since, epochs }); since = r.since; epochs = r.epochs; seen.push(...r.rows.filter(x => x[0] === 'Visitors').map(x => x[1].recordId)); calls++; } while (r.more && calls < 20);
  assert.equal(seen.length, 2101); assert.equal(new Set(seen).size, 2101); assert.ok(calls >= 3);
  assert.equal(g.as('gate', 'changes', { since, epochs }).rows.length, 0);
  g.run('dailyBackup()');
  g.as('gate', 'save', { entries: [entry('Visitors', 'create', visitor())] });
  const text = g.run('restoreOneBackup()');
  assert.match(text, /EVERY TABLE MATCHES/);
  const after = g.as('gate', 'changes', { since, epochs });
  assert.deepEqual(after.reset, ['gate']); assert.ok(after.rows.length > 0);
});

test('SHR-16, R-CL-05 backup of all five databases with counts, restore of each one, and no number used again', () => {
  const g = readyGoogle();
  saveOne(g, 'gate', entry('Visitors', 'create', visitor()));
  g.run('dailyBackup()');
  const late = saveOne(g, 'gate', entry('Visitors', 'create', visitor()));
  for (const db of ['gate', 'hr', 'store', 'admin']) { g.props.RESTORE_DB = db; assert.match(g.run('restoreOneBackup()'), /EVERY TABLE MATCHES/); }
  const lock = g.seats.gate.deviceLock;
  g.signIn('admin'); g.signIn('gate', { devices: [g.seats.gate.device] });
  assert.equal(g.seats.gate.deviceLock, lock, 'the device can still open its waiting entries');
  assert.equal(g.as('admin', 'checkAudit').intact, true);
  const next = saveOne(g, 'gate', entry('Visitors', 'create', visitor()));
  assert.ok(next.key > late.key, next.key + ' follows ' + late.key);
  assert.match(g.run('setupFreshEnvironment()'), /Newly created in this run: 0\n/);
});

test('R-CL-05 a damaged backup is not used', () => {
  const g = readyGoogle();
  g.run('dailyBackup()');
  const backup = Object.values(g.files).find(f => f.name.startsWith('Backup_Gate'));
  backup.sheets.find(s => s.name === 'Visitors').cells.push(['extra']);
  const before = g.props.DB_gate;
  assert.match(g.run('restoreOneBackup()'), /RESTORE STOPPED/);
  assert.equal(g.props.DB_gate, before);
});

test('R-CL-05 30 daily and 12 monthly copies are kept', () => {
  const g = createGoogle(), days = [];
  for (let d = Date.UTC(2027, 11, 31); d > Date.UTC(2026, 5, 1); d -= 86400000) days.push(new Date(d).toISOString().slice(0, 10));
  const kept = days.filter((_, i) => JSON.parse(g.run(`JSON.stringify(keepBackups_(${JSON.stringify(days)}))`))[i]);
  assert.deepEqual(kept.slice(0, 30), days.slice(0, 30));
  assert.deepEqual(kept.slice(30), ['2027-12-01', '2027-11-01', '2027-10-01', '2027-09-01', '2027-08-01', '2027-07-01', '2027-06-01', '2027-05-01', '2027-04-01', '2027-03-01', '2027-02-01', '2027-01-01'].filter(d => !days.slice(0, 30).includes(d)));
});

test('SHR-15, R-CL-06 one digest lists known dates in the right group, low stock, TBD and failed jobs', () => {
  const g = readyGoogle();
  g.run('dailyDigest()');
  assert.equal(g.mails.length, 1); assert.equal(g.mails[0].to, OWNER);
  const b = g.mails[0].body, at = s => b.indexOf(s);
  assert.ok(at('EXPIRED') < at('BHLS-OR-D-001 Medical') && at('BHLS-OR-D-001 Medical') < at('DUE WITHIN 7'));
  assert.ok(at('DUE WITHIN 7') < at('SAMPLE-001 Sample chain block') && at('SAMPLE-001 Sample chain block') < at('DUE WITHIN 15'));
  assert.ok(at('CON-001 Sample Rigging Works') > at('DUE WITHIN 15') && at('CON-001 Sample Rigging Works') < at('DUE WITHIN 30'));
  assert.ok(at('SAMPLE-WO-01') > at('DUE WITHIN 30'));
  assert.match(b, /REORDER LEVEL[^]*4 EA, reorder level 5/); assert.match(b, /TBD\) \(1\)[^]*SAMPLE-002/);
});

test('R-AD-05 a failed job is noted, logged and shown to Admin', () => {
  const g = readyGoogle();
  g.run("backupAll_ = function () { throw new Error('Drive is full'); }");
  assert.throws(() => g.run('dailyBackup()'));
  const h = g.as('admin', 'health');
  assert.deepEqual(h.jobs.map(j => [j.job, j.result, j.detail]), [['Old registrations', 'OK', '0 registrations erased, 0 loose files moved to the bin'], ['Sheets and portals', 'OK', h.jobs[1].detail], ['Backup', 'FAILED', 'Drive is full']]);
  assert.ok(g.table('Audit_Log').some(a => a.action === 'JOB_FAILED'));
  // erasing old registrations can fail without stopping the backup
  const k = readyGoogle(); k.run("eraseOld_ = function () { throw new Error('No folder'); }"); k.run('dailyBackup()');
  assert.deepEqual(k.as('admin', 'health').jobs.map(j => [j.job, j.result]), [['Old registrations', 'FAILED'], ['Sheets and portals', 'OK'], ['Backup', 'OK']]);
});

test('R-CL-04 files stay private, are checked by content, and open only for their department', () => {
  const g = readyGoogle(), up = { code: code(), folder: 'compliance', title: 'Test file', reference: 'REF-1', category: 'Police / Medical', file: PNG };
  const r = g.as('hr', 'upload', up);
  assert.equal(r.state, 'saved', r.error); assert.equal(r.record.fileId, undefined);
  assert.equal(g.as('hr', 'upload', up).state, 'already');
  assert.equal(g.as('hr', 'openFile', { recordId: up.code }).file, PNG.replace(/=*$/, '') + '==');
  assert.equal(g.as('gate', 'openFile', { recordId: up.code }).code, 'NOT_FOUND');
  assert.equal(g.as('gate', 'changes').rows.filter(x => x[0] === 'Vault_Documents').length, 0);
  assert.equal(g.as('admin', 'openFile', { recordId: up.code }).ok, true);
  assert.ok(g.table('Audit_Log').some(a => a.action === 'HR_FILE_OPENED' && a.seat === 'admin'));
  const bad = file => g.as('hr', 'upload', { ...up, code: code(), file });
  assert.match(bad('data:image/png;base64,' + Buffer.from('<html>').toString('base64')).error, /Only JPG/);
  assert.match(bad('data:application/pdf;base64,' + 'A'.repeat(15 * 1024 * 1024)).error, /larger than 10 MB/);
  assert.equal(g.as('hr', 'upload', { ...up, code: code(), folder: 'challans' }).ok, false);
  const sign = g.as('gate', 'upload', { code: code(), kind: 'signOff', reference: 'BHLS-CHL-26-27-0001', signer: 'Test Signer', file: PNG });
  assert.match(sign.key, /^BHLS-SGN-\d\d-\d\d-0001$/);
});

test('A busy server and a crash never look like a success', () => {
  const g = readyGoogle();
  g.locked = true;
  assert.equal(g.post({ action: 'save', token: g.seats.gate.session.token, entries: [entry('Visitors', 'create', visitor())] }).code, 'BUSY');
  g.run("function boom() {} rowsBefore = rows_; rows_ = function () { throw new Error('secret detail'); }");
  const r = g.post({ action: 'signIn', username: 'x', pin: '1', operator: 'Test' });
  assert.equal(r.code, 'SERVER'); assert.ok(!r.error.includes('secret'));
});

test('Page events are logged once, and only the known kinds', () => {
  const g = readyGoogle(), e = { code: code(), action: 'OFFLINE_UNLOCK', at: new Date().toISOString() };
  assert.equal(g.as('gate', 'logEvents', { events: [e, e, { code: code(), action: 'SEAT_CREATED' }] }).noted, 1);
  assert.equal(g.as('gate', 'logEvents', { events: [e] }).noted, 0);
});
