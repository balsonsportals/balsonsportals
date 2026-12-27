/* Phase 5: the rules of the Main Gate, with the Google stand-in. Every person, vehicle and company here is invented. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';

const require = createRequire(import.meta.url), D = require('../shared/dictionary.js'), C = require('../shared/checks.js');
const at = min => new Date(Date.now() + min * 60000).toISOString(), now = () => at(0), day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
const entry = (table, operation, data, more = {}) => ({ code: code(), table, operation, data, at: now(), ...more });
const send = (g, seat, ...list) => { const r = g.as(seat, 'save', { entries: list }); assert.ok(r.ok, r.error); return r.results; };
const one = (g, seat, ...a) => send(g, seat, entry(...a))[0], make = (g, table, data, more) => one(g, 'gate', table, 'create', data, more);
const saved = r => { assert.equal(r.state, 'saved', r.error); return r; };
const no = (r, re) => { assert.equal(r.state, 'refused', 'it was saved'); assert.match(r.error, re); return r; };
const row = (g, table, key, value) => g.table(table).find(r => r[key] === value), byId = (g, table, r) => g.table(table).find(x => x.recordId === r.recordId);
const change = (g, table, rec, data, more) => one(g, 'gate', table, 'update', data, { recordId: rec.recordId, base: rec.version, ...more });
const cancel = (g, table, rec, reason = 'Entered by mistake') => one(g, 'gate', table, 'cancel', {}, { recordId: rec.recordId, base: rec.version, reason });
const FITTER = 'BHLS-OR-D-001', RIGGER = 'BHLS-OR-C-001', JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const audit = (g, action) => g.table('Audit_Log').filter(a => a.action === action);
/** A challan with its lines: [[description, quantity, unit]]. */
const challan = (g, items, more = {}) => { const c = entry('Challans', 'create', { date: day(0), type: 'Returnable', expectedBack: day(20), vehicle: 'OD 02 ZT 4455', ...more }); const r = send(g, 'gate', c, ...items.map(i => entry('Challan_Items', 'create', { ref: '@' + c.code, description: i[0], qty: i[1], unit: i[2] || 'NOS' }))); r.forEach(saved); return row(g, 'Challans', 'recordId', c.code); };
const lines = (g, ch) => g.table('Challan_Items').filter(l => l.ref === ch.ref), again = (g, ch) => row(g, 'Challans', 'ref', ch.ref);
const inward = d => ({ date: day(0), party: 'Client', description: 'Jack', qty: 1, unit: 'NOS', ...d });
const tool = (g, data) => saved(one(g, 'store', 'Tools', 'create', { category: 'Hardware & Fasteners', name: 'Test spanner', uom: 'EA', qty: 5, ...data })).key, qty = (g, id) => row(g, 'Tools', 'itemId', id).qty;

test('NEW-27, R-GT-02 worker check-in: known workers only, once at a time, with every warning kept and logged', () => {
  const g = readyGoogle(), into = (empId, more) => make(g, 'Worker_Movements', { empId, timeIn: now(), ...more });
  no(into('BHLS-OR-D-999'), /was not found/);
  const a = saved(into(FITTER)); assert.match(a.key, /^MOV-\d{5}$/); assert.equal(byId(g, 'Worker_Movements', a).warning, 'A paper of Sample Fitter is not valid. Ask HR.', 'the medical paper of the sample worker has expired'); no(into(FITTER), /inside already/);
  saved(change(g, 'Worker_Movements', byId(g, 'Worker_Movements', a), { timeOut: now(), status: 'Left' })); saved(into(FITTER));
  const con = row(g, 'Employees', 'empId', RIGGER).contractorId, c = row(g, 'Contractors', 'contractorId', con); assert.ok(con);
  saved(one(g, 'hr', 'Contractors', 'update', { headcountLimit: 0, licenceExpiry: day(-1) }, { recordId: c.recordId, base: c.version }));
  const w = saved(into(RIGGER, { note: 'Allowed by the site manager', warning: 'typed on the device' })), m = byId(g, 'Worker_Movements', w);
  assert.match(m.warning, /labour licence .* has expired.*headcount of .* is full: 0 of 0 are inside/); assert.doesNotMatch(m.warning, /typed on the device/);
  assert.match(audit(g, 'LET_IN_WITH_WARNING').at(-1).detail, /Reason: Allowed by the site manager/);
  const f = row(g, 'Employees', 'empId', FITTER); saved(change(g, 'Worker_Movements', g.table('Worker_Movements')[1], { timeOut: now() })); saved(one(g, 'hr', 'Employees', 'update', { status: 'Exited' }, { recordId: f.recordId, base: f.version }));
  assert.match(byId(g, 'Worker_Movements', saved(into(FITTER))).warning, /marked as exited by HR/);
});

test('Time in and out: the status follows the time, wrong times are refused, and a forgotten check-out gets no invented time', () => {
  const g = readyGoogle(), visitor = d => make(g, 'Visitors', { name: 'Visitor Example', host: 'Test Host', timeIn: now(), ...d });
  no(visitor({ timeIn: at(60) }), /time in cannot be in the future/); no(visitor({ timeOut: at(-60) }), /before the time in/);
  const v = byId(g, 'Visitors', saved(visitor({ timeIn: at(-5) }))); no(change(g, 'Visitors', v, { timeOut: at(-60) }), /before the time in/); no(change(g, 'Visitors', v, { timeOut: at(60) }), /in the future/);
  saved(change(g, 'Visitors', v, { status: 'Left' })); let x = byId(g, 'Visitors', v); assert.equal(x.status, 'Left'); assert.ok(x.timeOut, 'today the time of the entry is used');
  no(change(g, 'Visitors', x, { status: 'Inside' }), /marked out already/);
  const old = byId(g, 'Visitors', saved(visitor({ timeIn: at(-1500) }))); saved(change(g, 'Visitors', old, { status: 'Left' })); x = byId(g, 'Visitors', old); assert.deepEqual([x.status, x.timeOut], ['Left', '']);
  const car = make(g, 'Vehicles', { vehicle: 'od 02 zt 4455', timeIn: now(), licence: 'TEST-LICENCE-1' }); saved(car); no(make(g, 'Vehicles', { vehicle: 'OD02ZT4455', timeIn: now() }), /inside already/);
  saved(change(g, 'Vehicles', byId(g, 'Vehicles', car), { timeOut: now() })); assert.equal(byId(g, 'Vehicles', car).status, 'Left'); saved(make(g, 'Vehicles', { vehicle: 'OD02ZT4455', timeIn: now() }));
});

test('R-GT-07 the ID proof of a visitor is its kind and the last 4 characters, never the whole number', () => {
  const g = readyGoogle(), v = d => make(g, 'Visitors', { name: 'Visitor Example', host: 'Test Host', timeIn: now(), idType: 'Aadhaar card', ...d });
  no(v({ idLast: '2345 6789 0124' }), /last 4 characters only/); saved(v({ idLast: '0124' })); assert.equal(g.table('Visitors').some(x => JSON.stringify(x).includes('23456789')), false);
});

test('R-GT-07, R-CE-10 the Gate receives no pay, bank, identity or medical field', () => {
  const g = readyGoogle(), rows = g.as('gate', 'changes', { since: {} }).rows, tables = new Set(rows.map(r => r[0]));
  for (const t of ['Compliance', 'Attendance', 'Pay_Runs', 'Pay_Lines', 'Daily_Advances', 'Registrations', 'Contract_Bills', 'Contract_Advances', 'Work_Order_Rates', 'Leaves']) assert.equal(tables.has(t), false, t);
  const keys = new Set(rows.filter(r => D.TABLES[r[0]].db === 'hr').flatMap(r => Object.keys(r[1])));
  for (const t of ['Employees', 'Contractors', 'Work_Orders']) D.TABLES[t].fields.filter(f => f.private || f.mask || f.secret).forEach(f => assert.equal(keys.has(f.name), false, f.name));
  assert.equal(keys.has('value'), false); assert.equal(g.as('gate', 'reveal', { table: 'Employees', recordId: rows.find(r => r[0] === 'Employees')[1].recordId }).ok, false);
});

test('GT-10, R-GT-04 the chosen line of a challan is the one that gets the material, in two parts, and the challan closes', () => {
  const g = readyGoogle(), ch = challan(g, [['Chain block', 3], ['Chain block', 5], ['Wire rope', 20.5, 'MTR']]), [a, b, r] = lines(g, ch), back = (l, n, more) => make(g, 'Material_Inward', inward({ challan: ch.ref, lineId: l.lineId, description: 'typed differently', qty: n, unit: l.unit, ...more }));
  const first = saved(back(b, 2)); assert.deepEqual(lines(g, ch).map(l => l.receivedBack), [0, 2, 0], 'the second line, not the first with the same name'); assert.equal(byId(g, 'Material_Inward', first).description, 'Chain block'); assert.equal(again(g, ch).status, 'Partially Returned');
  no(back(b, 4), /Only 3 NOS/); no(back(b, 1, { unit: 'MTR' }), /counted in NOS/); const other = challan(g, [['Jack', 1]]); no(make(g, 'Material_Inward', inward({ challan: other.ref, lineId: a.lineId })), /not on/); no(make(g, 'Material_Inward', inward({ lineId: a.lineId })), /Choose the challan/);
  no(change(g, 'Challans', again(g, ch), { status: 'Closed' }), /still pending/); saved(back(b, 3)); saved(back(a, 3)); saved(back(r, 20.5)); assert.equal(again(g, ch).status, 'Returned'); saved(change(g, 'Challans', again(g, ch), { status: 'Closed' })); assert.equal(again(g, ch).status, 'Closed');
});

test('R-GT-04 the same offline: challan, two part returns and the closing are sent in one go, and a repeat changes nothing', () => {
  const g = readyGoogle(), n = g.as('gate', 'reserveNumbers', { series: 'CHL', count: 3 }).numbers[1], c = code(), l = code();
  const list = [entry('Challans', 'create', { ref: n, date: day(0), type: 'Returnable', expectedBack: day(5) }, { code: c }), entry('Challan_Items', 'create', { ref: '@' + c, description: 'Jack', qty: 4, unit: 'NOS' }, { code: l }),
    entry('Material_Inward', 'create', inward({ challan: '@' + c, lineId: '@' + l, qty: 3 })), entry('Material_Inward', 'create', inward({ challan: '@' + c, lineId: '@' + l, qty: 1 })), entry('Challans', 'update', { status: 'Closed' }, { recordId: c, base: 0 })];
  send(g, 'gate', ...list).forEach(saved); const ch = row(g, 'Challans', 'ref', n); assert.deepEqual([ch.status, lines(g, ch)[0].receivedBack], ['Closed', 4]);
  assert.ok(send(g, 'gate', ...list).every(r => r.state === 'already')); assert.deepEqual([g.table('Challans').length, lines(g, ch)[0].receivedBack, g.table('Material_Inward').length], [1, 4, 2]); assert.equal(g.table('Clashing_Edits_GATE').length, 0);
});

test('GT-14 a challan made from an outward entry and the entry name each other', () => {
  const g = readyGoogle(), o = saved(make(g, 'Material_Outward', inward({ category: 'Tools', expectedBack: day(9) }))); no(make(g, 'Material_Outward', inward({ challan: 'BHLS-CHL-26-27-0001' })), /Only an inward entry/);
  const ch = challan(g, [['Jack', 1]], { outwardRef: o.key }); assert.equal(row(g, 'Material_Outward', 'ref', o.key).challan, ch.ref);
  no(make(g, 'Challans', { date: day(0), type: 'Returnable', expectedBack: day(5), outwardRef: o.key }), /already stands on challan/); no(cancel(g, 'Material_Outward', row(g, 'Material_Outward', 'ref', o.key)), /Cancel that challan first/); no(change(g, 'Material_Outward', row(g, 'Material_Outward', 'ref', o.key), { qty: 5 }), /Cancel that challan first/);
  saved(cancel(g, 'Challans', again(g, ch))); assert.equal(row(g, 'Material_Outward', 'ref', o.key).challan, ''); saved(cancel(g, 'Material_Outward', row(g, 'Material_Outward', 'ref', o.key)));
  // both made offline
  const a = code(), b = code(); send(g, 'gate', entry('Material_Outward', 'create', inward(), { code: a }), entry('Challans', 'create', { date: day(0), type: 'Non-Returnable', outwardRef: '@' + a }, { code: b })).forEach(saved); assert.equal(row(g, 'Material_Outward', 'recordId', a).challan, row(g, 'Challans', 'recordId', b).ref);
});

test('GT-13, NEW-29 a tool pass on an outward entry: the item of the pass, one challan, and no second stock change', () => {
  const g = readyGoogle(), id = tool(g), p = saved(one(g, 'store', 'Tool_Passes', 'create', { itemId: id, qty: 2, issuedTo: 'Sample Works', due: day(9) })).key; assert.equal(qty(g, id), 3);
  const o = saved(make(g, 'Material_Outward', inward({ passId: p, description: 'something else', qty: 9 }))), x = row(g, 'Material_Outward', 'ref', o.key); assert.deepEqual([x.itemCode, x.description, x.qty, x.unit], [id, 'Test spanner', 2, 'EA']);
  no(make(g, 'Material_Outward', inward({ passId: p })), /already stands on OUT-/); no(one(g, 'store', 'Gate_Acceptance', 'create', { gateRef: o.key }), /belongs to tool pass/); assert.equal(qty(g, id), 3);
  no(make(g, 'Challans', { date: day(0), type: 'Returnable', expectedBack: day(9), outwardRef: o.key }), /belongs to tool pass/);
  const ch = challan(g, [['Test spanner', 2, 'EA']], { outwardRef: o.key, passId: p }); assert.equal(row(g, 'Tool_Passes', 'passId', p).status, 'Out');
  const back = saved(make(g, 'Material_Inward', inward({ challan: ch.ref, lineId: lines(g, ch)[0].lineId, qty: 2, unit: 'EA' }))); assert.equal(row(g, 'Tool_Passes', 'passId', p).status, 'Returned'); no(one(g, 'store', 'Gate_Acceptance', 'create', { gateRef: back.key }), /belongs to tool pass/);
  assert.equal(g.as('store', 'changes', { since: {} }).rows.find(r => r[0] === 'Material_Outward')[1].passId, p, 'Store can leave it out of its list');
});

test('NEW-28 a piece counted as PCS, NOS or EA is the same unit when Store accepts it', () => {
  const g = readyGoogle(), id = tool(g), m = saved(make(g, 'Material_Inward', inward({ itemCode: id, qty: 4, unit: 'PCS' }))); saved(one(g, 'store', 'Gate_Acceptance', 'create', { gateRef: m.key })); assert.equal(qty(g, id), 9);
  assert.equal(C.sameUnit('PCS', 'MTR'), false);
});

test('GT-08 the net weight follows gross and tare, and a tare above the gross is refused', () => {
  const g = readyGoogle(); no(make(g, 'Material_Inward', inward({ gross: 5, tare: 8 })), /tare/); assert.equal(byId(g, 'Material_Inward', saved(make(g, 'Material_Inward', inward({ gross: 12.5, tare: 8 })))).net, 4.5);
});

test('GT-21 an agency goes to HR once, and HR makes the one contractor record from it', () => {
  const g = readyGoogle(), a = saved(make(g, 'Agency_Drafts', { agency: 'New  Agency', phone: ['98765', '01234'].join(''), workOrder: 'WO/7', scope: 'Rigging', headcountLimit: 12, validUntil: day(90) }));
  no(make(g, 'Agency_Drafts', { agency: 'new agency' }), /sent to HR already/); no(make(g, 'Agency_Drafts', { agency: 'Other', headcountLimit: 2.5 }), /whole number/); no(make(g, 'Agency_Drafts', { agency: 'Other', status: 'Completed' }), /HR completes/);
  const seen = g.as('hr', 'changes', { since: {} }).rows.find(r => r[0] === 'Agency_Drafts')[1]; assert.deepEqual([seen.headcountLimit, seen.scope, seen.validUntil], [12, 'Rigging', day(90)]);
  saved(one(g, 'hr', 'Contractors', 'create', { agency: 'New Agency', agencyDraftId: a.key })); const d = row(g, 'Agency_Drafts', 'agencyDraftId', a.key); assert.equal(d.status, 'Completed');
  no(change(g, 'Agency_Drafts', d, { contact: 'X' }), /HR has completed/); no(cancel(g, 'Agency_Drafts', d), /HR has completed/); no(make(g, 'Agency_Drafts', { agency: 'NEW AGENCY' }), /in the contractor list already/);
});

test('GT-16 a sender or receiver is saved once for the next challan', () => {
  const g = readyGoogle(); saved(make(g, 'Parties', { name: 'Sample Works', address: 'Road 1' })); no(make(g, 'Parties', { name: 'sample works' }), /saved already/); no(make(g, 'Parties', { name: 'Other', gstin: '27ABC' }), /GSTIN/); assert.equal(one(g, 'store', 'Parties', 'create', { name: 'X' }).state, 'refused');
});

test('GT-24, R-GT-08 Guard mode: everything can be added, a person or vehicle can leave, nothing is edited, cancelled or exported', () => {
  const g = readyGoogle(), recs = [['Material_Inward', inward(), { qty: 2 }], ['Material_Outward', inward(), { party: 'Other' }], ['Agency_Drafts', { agency: 'New Agency' }, { contact: 'X' }], ['Vehicles', { vehicle: 'OD02ZT4455', timeIn: now() }, { driver: 'X' }], ['Visitors', { name: 'V', host: 'H', timeIn: now() }, { host: 'X' }], ['Parties', { name: 'P' }, { address: 'X' }], ['Worker_Movements', { empId: FITTER, timeIn: now() }, { note: 'X' }]];
  const ch = challan(g, [['Jack', 2]]); assert.ok(g.as('gate', 'changeMode', { mode: 'Guard' }).ok);
  for (const [t, data, edit] of recs) { const r = byId(g, t, saved(make(g, t, data))); no(change(g, t, r, edit), /Guard mode/); no(cancel(g, t, r), /Guard mode/); }
  no(change(g, 'Challans', ch, { note: 'X' }), /Guard mode/); no(change(g, 'Challans', ch, { status: 'Closed' }, { reason: 'Testing' }), /Guard mode/); no(cancel(g, 'Challans', ch), /Guard mode/); no(change(g, 'Challan_Items', lines(g, ch)[0], { qty: 9 }), /Guard mode/); challan(g, [['Second', 1]]);
  for (const t of ['Vehicles', 'Visitors', 'Worker_Movements']) saved(change(g, t, g.table(t).at(-1), { timeOut: now(), status: 'Left' }));
  assert.equal(g.as('gate', 'gateExport').code, 'NOT_ALLOWED'); assert.ok(g.as('gate', 'changeMode', { mode: 'Full access', pin: g.pins.gate }).ok); assert.ok(g.as('gate', 'gateExport').ok);
});

test('GT-09, GT-20 a photo made with an entry gets the number of that entry, also for an entry made offline', () => {
  const g = readyGoogle(), c = code(), photo = code(); saved(make(g, 'Material_Inward', inward({ photo }), { code: c }));
  const up = (reference, id, more) => g.as('gate', 'upload', { code: id, folder: 'inward', category: 'Gate photo', title: 'Photo', reference, file: JPG, ...more }), r = up('@' + c, photo); assert.ok(r.ok, r.error); assert.equal(r.record.reference, 'IN-0001'); assert.equal(up('@' + c, photo).state, 'already');
  assert.equal(up('@' + code(), code()).ok, false); assert.ok(g.as('gate', 'openFile', { recordId: photo }).ok); assert.equal(g.as('store', 'openFile', { recordId: photo }).ok, false);
});

test('GT-25 the Gate backup holds every table of the Gate, and only the Gate can save it', () => {
  const g = readyGoogle(); challan(g, [['Jack', 1]]); const f = g.as('gate', 'gateExport').file; assert.deepEqual(Object.keys(f.tables).sort(), Object.keys(D.TABLES).filter(t => D.TABLES[t].db === 'gate' && !D.TABLES[t].internal).sort());
  assert.equal(f.tables.Challans.length, 1); assert.ok(audit(g, 'EXPORT').some(a => a.record === 'Gate backup')); for (const s of ['admin', 'hr', 'store']) assert.equal(g.as(s, 'gateExport').ok, false);
});

test('GT-06 a past day for the report comes from the server, for the Gate and Admin only', () => {
  const g = readyGoogle(); saved(make(g, 'Material_Inward', inward({ date: day(-40) }))); saved(make(g, 'Material_Inward', inward())); saved(make(g, 'Visitors', { name: 'V', host: 'H', timeIn: at(-40 * 1440) }));
  const r = g.as('gate', 'gateDay', { date: day(-40) }).day; assert.deepEqual([r.Material_Inward.length, r.Visitors.length, r.Vehicles.length], [1, 1, 0]); assert.ok(g.as('admin', 'gateDay', { date: day(-40) }).ok);
  for (const s of ['hr', 'store']) assert.equal(g.as(s, 'gateDay', { date: day(0) }).ok, false); for (const d of ['', 'x', day(2)]) assert.equal(g.as('gate', 'gateDay', { date: d }).ok, false);
});

test('R-GT-05 the financial year of a number changes on 1 April', () => {
  assert.deepEqual(['2027-03-31', '2027-04-01', '2026-12-24', '2099-12-31'].map(C.financialYear), ['26-27', '27-28', '26-27', '99-00']);
});

test('An update of the script lets every device load its records once more, because a seat may read other fields now', () => {
  const g = readyGoogle(), r = g.as('gate', 'changes', { since: {} }); assert.equal(g.as('gate', 'changes', { since: r.since, epochs: r.epochs }).rows.length, 0);
  delete g.props.SCHEMA; const x = g.as('gate', 'changes', { since: r.since, epochs: r.epochs }); assert.ok(x.reset.includes('hr')); assert.ok(x.rows.some(y => y[0] === 'Employees' && 'contractorId' in y[1]));
});
