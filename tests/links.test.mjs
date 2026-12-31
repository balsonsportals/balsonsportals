/* Phase 6: the links between the departments, the dates that run out, and long work without internet. Rules only, with the Google stand-in.
 * Every person, company and number here is invented. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';
import { day, entry, send, make, upload, now, knownDates } from './known-dates.mjs';

const require = createRequire(import.meta.url), D = require('../shared/dictionary.js'), C = require('../shared/checks.js');
const FITTER = 'BHLS-OR-D-001';
const row = (g, table, key, value) => g.table(table).find(r => r[key] === value);
const change = (g, seat, table, rec, data, more = {}) => g.as(seat, 'save', { entries: [entry(table, 'update', data, { recordId: rec.recordId, base: rec.version, ...more })] }).results[0];
/** Everything that a seat receives on a new device, as { table: [records] }. */
function receive(g, seat, state = {}) {
  const out = {}; let since = state.since || {}, epochs = state.epochs || {}, full = state.since ? [] : D.DATABASES, r;
  do { r = g.as(seat, 'changes', { since, epochs, full }); assert.ok(r.ok, r.error); since = r.since; epochs = r.epochs; r.rows.forEach(([t, x]) => { (out[t] ||= []).push(x); }); } while (r.more);
  return Object.defineProperties(out, { state: { value: { since, epochs } }, last: { value: r } });
}

test('R-LK-01, R-GT-07 every link carries exactly the agreed fields, and no other table crosses', () => {
  const g = readyGoogle(), worker = make(g, 'hr', 'Employees', { category: 'Contract', name: 'Test Welder', contractorId: 'CON-001', workOrderId: 'WO-001', dept: 'Welding & Fabrication', phone: '90000' + '00001', address: 'Test street' }).key;
  make(g, 'store', 'Tools', { itemId: 'HF-001', category: 'Hardware & Fasteners', name: 'Test wrench', uom: 'EA', qty: 10, unitPrice: 50, bin: 'A1', notes: 'Note' });
  make(g, 'store', 'Loans', { itemId: 'HF-001', empId: worker, qty: 2, due: day(3) }); const pass = make(g, 'store', 'Tool_Passes', { itemId: 'HF-001', qty: 1, issuedTo: 'Sample Works', due: day(9), note: 'Store only' }).key;
  make(g, 'gate', 'Challans', { date: day(0), type: 'Returnable', expectedBack: day(9), passId: pass, vehicle: 'OD02ZT4455' }); const other = make(g, 'gate', 'Challans', { date: day(0), type: 'Returnable', expectedBack: day(9), note: 'No tool pass' }).key;
  const inn = make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Secret vendor', description: 'Test wrench', itemCode: 'HF-001', qty: 1, unit: 'EA', gross: 10, tare: 7 }).key; make(g, 'gate', 'Material_Outward', { date: day(0), party: 'Secret client', description: 'Rags', qty: 1, unit: 'EA' });
  make(g, 'store', 'Gate_Acceptance', { gateRef: inn }); make(g, 'gate', 'Worker_Movements', { empId: worker, timeIn: now(), note: 'Gate only' }); make(g, 'gate', 'Agency_Drafts', { agency: 'New Test Agency' });
  // Document 01, section 4.1, with the additions that the owner was told about. Written out here on purpose: a change of the dictionary must be a decision.
  const all = t => D.TABLES[t].fields.filter(f => !f.secret).map(f => f.name), LINKS = {
    gate: { Employees: ['empId', 'name', 'dept', 'status', 'contractorId', 'papersUntil', 'cardCode'], Contractors: ['contractorId', 'agency', 'headcountLimit', 'status', 'licenceExpiry', 'insuranceExpiry'], Work_Orders: ['workOrderId', 'contractorId', 'number', 'start', 'end', 'status'],
      Tools: ['itemId', 'name', 'category', 'uom', 'qty', 'status'], Tool_Passes: ['passId', 'itemId', 'qty', 'issuedTo', 'status', 'challanNo', 'returned', 'due', 'purpose'], Loans: ['loanId', 'itemId', 'qty', 'empId', 'site', 'due', 'status', 'back'], Gate_Acceptance: ['gateRef', 'status'] },
    store: { Employees: ['empId', 'name', 'dept', 'status', 'cardCode'], Material_Inward: ['ref', 'date', 'itemCode', 'description', 'qty', 'unit', 'status', 'challan', 'orderId', 'orderLineId', 'noOrder'], Material_Outward: ['ref', 'date', 'itemCode', 'description', 'qty', 'unit', 'status', 'challan', 'passId'], Challans: ['ref', 'status', 'passId'] },
    hr: { Rate_Table: all('Rate_Table'), Worker_Movements: ['movementId', 'empId', 'timeIn', 'timeOut', 'status'], Agency_Drafts: all('Agency_Drafts') }
  };
  for (const [seat, links] of Object.entries(LINKS)) {
    const got = receive(g, seat), foreign = Object.keys(got).filter(t => D.TABLES[t].db !== seat && !D.TABLES[t].rowSeat);
    assert.deepEqual(foreign.sort(), Object.keys(links).sort(), 'tables that ' + seat + ' receives from others');
    for (const [t, names] of Object.entries(links)) for (const r of got[t]) for (const k of Object.keys(r)) assert.ok(names.concat('recordId', 'version', 'updatedAt', 'createdAt', 'entryCode', 'rev', 'seat', 'operator').includes(k) && (names.includes(k) || ['recordId', 'version', 'updatedAt'].includes(k) || links[t].length === all(t).length), `${seat} receives ${t}.${k}`);
    for (const [t, names] of Object.entries(links)) names.forEach(n => assert.ok(got[t].some(r => n in r), `${seat} should receive ${t}.${n}`));
    assert.doesNotMatch(JSON.stringify(foreign.map(t => got[t])), /Secret|Store only|Gate only|Test street/);
  }
  assert.deepEqual(receive(g, 'store').Challans.map(c => c.ref).includes(other), false, 'Store sees a challan only when a tool pass is on it');
  assert.deepEqual(receive(g, 'hr').last.openTools, { [worker]: 2 }); for (const s of ['gate', 'store']) assert.equal(receive(g, s).last.openTools, undefined);
  for (const [seat, table] of [['gate', 'Employees'], ['gate', 'Tools'], ['store', 'Employees'], ['store', 'Material_Inward'], ['hr', 'Loans'], ['hr', 'Worker_Movements']]) assert.equal(g.as(seat, 'save', { entries: [entry(table, 'create', {})] }).results[0].reason, 'NOT_ALLOWED', seat + ' cannot write ' + table);
});

test('R-LK-02 each change is in the very next answer of the other department, without a button', () => {
  const g = readyGoogle(), at = {}; for (const s of ['hr', 'gate', 'store']) at[s] = receive(g, s).state;
  const next = seat => { const r = receive(g, seat, at[seat]); at[seat] = r.state; return r; };
  make(g, 'store', 'Tools', { itemId: 'HF-001', category: 'Hardware & Fasteners', name: 'Test wrench', uom: 'EA', qty: 10 }); assert.equal(next('gate').Tools[0].itemId, 'HF-001');
  const pass = make(g, 'store', 'Tool_Passes', { itemId: 'HF-001', qty: 2, issuedTo: 'Sample Works', due: day(9) }).key; assert.equal(next('gate').Tool_Passes[0].status, 'At gate');
  const c = entry('Challans', 'create', { date: day(0), type: 'Returnable', expectedBack: day(9), passId: pass }); send(g, 'gate', [c, entry('Challan_Items', 'create', { ref: '@' + c.code, itemCode: 'HF-001', description: 'Test wrench', qty: 2, unit: 'EA' })]);
  let s = next('store'); assert.equal(s.Tool_Passes[0].status, 'Out'); assert.equal(s.Tool_Passes[0].challanNo, s.Challans[0].ref);
  make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Sample Works', description: 'Test wrench', itemCode: 'HF-001', qty: 2, unit: 'EA', challan: s.Challans[0].ref }); s = next('store'); assert.equal(s.Tool_Passes[0].status, 'Returned'); assert.equal(s.Challans[0].status, 'Returned');
  const inn = make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Sample Vendor', description: 'Test wrench', itemCode: 'HF-001', qty: 3, unit: 'EA' }).key; assert.ok(next('store').Material_Inward.some(m => m.ref === inn));
  make(g, 'store', 'Gate_Acceptance', { gateRef: inn }); assert.equal(next('gate').Gate_Acceptance[0].status, 'Accepted');
  make(g, 'gate', 'Agency_Drafts', { agency: 'New Test Agency' }); assert.equal(next('hr').Agency_Drafts[0].agency, 'New Test Agency');
  const f = row(g, 'Employees', 'empId', FITTER); assert.equal(change(g, 'hr', 'Employees', f, { status: 'Exited' }).state, 'saved'); for (const x of ['gate', 'store']) assert.equal(next(x).Employees[0].status, 'Exited');
});

/** The days of DAYS that belong to each group. */
const IN = { expired: [-40, -1], 7: [0, 7], 15: [8, 15], 30: [16, 30] };
const count = (list, by) => list.reduce((o, x) => { const k = by(x); o[k] = (o[k] || 0) + 1; return o; }, {});

test('R-AD-02, SHR-13 every known date appears once, in the right group: radar, e-mail and HR agree', () => {
  const g = readyGoogle({ purchase: true }); g.run("rows_('Employees'); PROPS_ = null"); const before = C.watchList(t => receive(g, 'admin')[t] || []).length; assert.equal(before, 4, 'the samples: one certificate, one licence, one work order, one tool');
  knownDates(g);
  const admin = receive(g, 'admin'), list = C.watchList(t => admin[t] || []), mine = list.filter(x => !String(x.rec.recordId).startsWith('sample-'));
  assert.equal(C.WATCHED_KINDS.length, 16); assert.equal(mine.length, 16 * 8); assert.equal(list.length, mine.length + before); assert.deepEqual(count(mine, x => x.kind), Object.fromEntries(C.WATCHED_KINDS.map(k => [k, 8])));
  for (const [key, , from, to] of C.DATE_GROUPS) { const part = mine.filter(x => x.days >= from && x.days <= to); assert.deepEqual([...new Set(part.map(x => x.days))].sort((a, b) => a - b), IN[key]); assert.deepEqual(count(part, x => x.kind), Object.fromEntries(C.WATCHED_KINDS.map(k => [k, 2])), key); }
  assert.ok(mine.every(x => x.date === day(x.days))); assert.deepEqual(list.map(x => x.days), list.map(x => x.days).sort((a, b) => a - b), 'the most urgent first');
  // the morning e-mail, group by group
  g.run('dailyDigest()'); const body = g.mails[0].body.split('\n'); let group = ''; const mail = {}; body.forEach(l => { const h = l.match(/^([A-Z0-9 ]+)(?: \(TBD\))? \((\d+)\)$/); if (h) { group = h[1]; mail[group] = [Number(h[2]), 0]; } else if (/^ {2}/.test(l) && group) mail[group][1]++; });
  const n = ([a, b]) => list.filter(x => x.days >= a && x.days <= b).length; assert.deepEqual(Object.entries(mail).slice(0, 4), [['EXPIRED OR OVERDUE', [n([-99, -1]), n([-99, -1])]], ['DUE WITHIN 7 DAYS', [n([0, 7]), n([0, 7])]], ['DUE WITHIN 15 DAYS', [n([8, 15]), n([8, 15])]], ['DUE WITHIN 30 DAYS', [n([16, 30]), n([16, 30])]]]);
  // HR works out the same dates from what HR receives
  const hr = receive(g, 'hr'), key = x => x.table + x.rec.recordId + x.field + x.days, own = ['Compliance', 'Contractors', 'Work_Orders']; assert.deepEqual(C.watchList(t => hr[t] || []).filter(x => own.includes(x.table)).map(key).sort(), list.filter(x => own.includes(x.table)).map(key).sort());
});

test('R-AD-02 what no longer matters is not listed: left workers, ended contractors, returned material and renewed files', () => {
  const g = readyGoogle(), watched = () => { const a = receive(g, 'admin'); return C.watchList(t => a[t] || []).map(x => x.kind + ' ' + x.id); };
  const w = make(g, 'hr', 'Employees', { category: 'Monthly', name: 'Test Leaver' }), cmp = make(g, 'hr', 'Compliance', { empId: w.key, type: 'Police', status: 'Verified', expiry: day(4) }).key, doc = upload(g, 'hr', { folder: 'monthly', title: 'Police verification of Test Leaver', category: 'Police verification', reference: w.key, expiry: day(4) }).key;
  assert.ok(watched().includes('Police of a worker ' + cmp)); assert.ok(!watched().includes('Vault document ' + doc), 'the certificate stands for its file');
  { const r = change(g, 'hr', 'Compliance', row(g, 'Compliance', 'complianceId', cmp), { expiry: day(300) }); assert.equal(r.state, 'saved', r.error); } assert.equal(watched().some(x => x.includes(cmp) || x.includes(doc)), false, 'renewed: the old file does not warn any more');
  { const r = change(g, 'hr', 'Compliance', row(g, 'Compliance', 'complianceId', cmp), { expiry: day(-2) }); assert.equal(r.state, 'saved', r.error); } assert.ok(watched().includes('Police of a worker ' + cmp)); assert.equal(change(g, 'hr', 'Employees', row(g, 'Employees', 'empId', w.key), { status: 'Exited' }).state, 'saved'); assert.ok(!watched().some(x => x.includes(cmp)), 'an exited worker');
  const con = row(g, 'Contractors', 'contractorId', 'CON-001'); assert.ok(watched().some(x => x.includes('CON-001')) && watched().some(x => x.includes('WO-001'))); g.table('Employees').filter(e => e.contractorId === 'CON-001').forEach(e => assert.equal(change(g, 'hr', 'Employees', e, { status: 'Exited' }).state, 'saved')); assert.equal(change(g, 'hr', 'Contractors', con, { status: 'Ended' }).state, 'saved'); assert.ok(!watched().some(x => /CON-001|WO-001/.test(x)), 'an ended contractor and its work orders');
  const t = row(g, 'Tools', 'itemId', 'SAMPLE-001'); assert.ok(watched().some(x => x.includes('SAMPLE-001'))); assert.equal(change(g, 'store', 'Tools', t, { certRequired: false }).state, 'saved'); assert.ok(!watched().some(x => x.includes('SAMPLE-001')));
  const old = upload(g, 'admin', { department: 'admin', folder: 'policy', title: 'Site insurance', category: 'Other', reference: 'SITE', expiry: day(-3) }).key, other = upload(g, 'admin', { department: 'admin', folder: 'policy', title: 'Crane insurance', category: 'Other', reference: 'SITE', expiry: day(-3) }).key; assert.ok(watched().includes('Vault document ' + old));
  upload(g, 'admin', { department: 'admin', folder: 'policy', title: 'Site insurance', category: 'Other', reference: 'SITE', expiry: day(360) }); assert.ok(!watched().includes('Vault document ' + old)); assert.ok(watched().includes('Vault document ' + other), 'another document with the same reference stays');
});

test('SHR-11, R-HR-12, NEW-31 the exit hold counts tools, falls with each return, and opens at 0', () => {
  const g = readyGoogle(), held = () => receive(g, 'hr').last.openTools[FITTER], w = () => row(g, 'Employees', 'empId', FITTER), leave = () => change(g, 'hr', 'Employees', w(), { status: 'Exited' });
  make(g, 'store', 'Tools', { itemId: 'HF-001', category: 'Hardware & Fasteners', name: 'Test wrench', uom: 'EA', qty: 10 }); const a = make(g, 'store', 'Loans', { itemId: 'HF-001', empId: FITTER, qty: 5 }).key, b = make(g, 'store', 'Loans', { itemId: 'SAMPLE-001', empId: FITTER, qty: 1 }).key;
  assert.equal(held(), 6); assert.match(leave().error, /Hold Exit: Sample Fitter still has 6 tools on loan/); const back = (loanId, qty) => make(g, 'store', 'Loan_Returns', { loanId, qty, condition: 'Good' });
  back(a, 3); assert.equal(held(), 3); assert.match(leave().error, /3 tools/); back(a, 2); assert.equal(held(), 1); assert.match(leave().error, /1 tool on loan/); assert.equal(w().status, 'Active'); back(b, 1); assert.equal(held(), undefined); assert.equal(leave().state, 'saved');
  assert.equal(receive(g, 'gate').Employees.find(e => e.empId === FITTER).status, 'Exited'); assert.equal(g.as('store', 'save', { entries: [entry('Loans', 'create', { itemId: 'HF-001', empId: FITTER, qty: 1 })] }).results[0].state, 'refused', 'no new tool for a worker who left');
});

test('An old challan that is still open reaches a new device with its lines and returns, and so do old dates that are watched', () => {
  const g = readyGoogle(), make2 = (more, item) => { const c = entry('Challans', 'create', { date: day(0), type: 'Returnable', expectedBack: day(20), ...more }); send(g, 'gate', [c, entry('Challan_Items', 'create', { ref: '@' + c.code, description: item, qty: 5, unit: 'EA' })]); return row(g, 'Challans', 'recordId', c.code).ref; };
  const open = make2({}, 'Old jack'), done = make2({}, 'Done jack'), back = (challan, description, qty) => make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Client', description, qty, unit: 'EA', challan }).key; const part = back(open, 'Old jack', 2), whole = back(done, 'Done jack', 5);
  const plain = d => make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Vendor', description: 'Test wrench', itemCode: 'HF-001', qty: 1, unit: 'EA', ...d }).key; make(g, 'store', 'Tools', { itemId: 'HF-001', category: 'Hardware & Fasteners', name: 'Test wrench', uom: 'EA', qty: 10 });
  const dated = plain({ tpiDue: day(110) }), accepted = plain(), waiting = plain(); for (const x of [dated, accepted]) make(g, 'store', 'Gate_Acceptance', { gateRef: x }); make(g, 'gate', 'Visitors', { name: 'Gone Visitor', host: 'Test Host', timeIn: now() }); assert.equal(change(g, 'gate', 'Visitors', row(g, 'Visitors', 'name', 'Gone Visitor'), { timeOut: now(), status: 'Left' }).state, 'saved');
  g.clock = 100 * 86400000; for (const s of ['gate', 'store']) assert.ok(g.signIn(s).ok);
  const d = receive(g, 'gate'), refs = d.Material_Inward.map(m => m.ref); assert.deepEqual(d.Challans.map(c => c.ref), [open]); assert.deepEqual(d.Challan_Items.map(l => [l.description, l.receivedBack]), [['Old jack', 2]]); assert.ok(refs.includes(part) && refs.includes(dated) && refs.includes(waiting)); assert.ok(!refs.includes(whole) && !refs.includes(accepted)); assert.equal((d.Visitors || []).some(v => v.name === 'Gone Visitor'), false);
  assert.ok(receive(g, 'store').Material_Inward.some(m => m.ref === waiting), 'Store still sees the entry that nobody has decided about');
  // the same when the first load needs several calls, and a device that was away still hears that an old challan was closed
  g.run('for (let i = 0; i < 450; i++) insert_("Parties", { name: "Party " + i }, "party-" + String(i).padStart(12, "0"), SYSTEM_);'); assert.ok(!receive(g, 'gate').Material_Inward.some(m => m.ref === accepted)); const state = d.state; assert.equal(receive(g, 'gate', state).Parties.length, 450);
});

test('R-OF-03 a long list is saved in parts, so that no seat waits for the whole of it', () => {
  const g = readyGoogle(), list = Array.from({ length: 25 }, (_, i) => entry('Visitors', 'create', { name: 'Visitor ' + i, host: 'Test Host', timeIn: now() }));
  g.run('var realSave = saveOne_, lost = 0, realNow = Date.now; Date.now = function () { return realNow() + lost; }; saveOne_ = function () { lost += 4000; return realSave.apply(null, arguments); };');      // each entry takes 4 seconds
  let left = list, rounds = 0; while (left.length && rounds < 20) { const r = g.as('gate', 'save', { entries: left }); assert.ok(r.ok, r.error); assert.ok(r.results.length > 0 && r.results.length <= 5); r.results.forEach(x => assert.equal(x.state, 'saved')); left = left.slice(r.results.length); rounds++; }
  assert.equal(left.length, 0); assert.equal(rounds, 7); const got = g.table('Visitors').filter(v => /^Visitor \d/.test(v.name)); assert.deepEqual(got.map(v => v.name), list.map(e => e.data.name)); assert.equal(new Set(got.map(v => v.passNo)).size, 25);
});
