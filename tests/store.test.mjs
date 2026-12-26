/* Phase 4: the rules of the store, with the Google stand-in. Every item, person and vendor here is invented. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';

const require = createRequire(import.meta.url), D = require('../shared/dictionary.js'), K = require('../shared/stock.js'), C = require('../shared/checks.js');
const now = () => new Date().toISOString(), day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
const entry = (table, operation, data, more = {}) => ({ code: code(), table, operation, data, at: now(), ...more });
const send = (g, seat, ...list) => { const r = g.as(seat, 'save', { entries: list }); assert.ok(r.ok, r.error); return r.results; };
const one = (g, seat, ...a) => send(g, seat, entry(...a))[0];
const saved = r => { assert.equal(r.state, 'saved', r.error); return r; };
const no = (r, re) => { assert.equal(r.state, 'refused', 'it was saved'); assert.match(r.error, re); return r; };
const row = (g, table, key, value) => g.table(table).find(r => r[key] === value);
const change = (g, seat, table, rec, data, more) => one(g, seat, table, 'update', data, { recordId: rec.recordId, base: rec.version, ...more });
const cancel = (g, seat, table, rec, reason = 'Entered by mistake') => one(g, seat, table, 'cancel', {}, { recordId: rec.recordId, base: rec.version, reason });
const FITTER = 'BHLS-OR-D-001', ENGINEER = 'BHLS-OR-M-001';
const qty = (g, id) => row(g, 'Tools', 'itemId', id).qty, item = (g, id) => row(g, 'Tools', 'itemId', id);
const add = (g, data, seat = 'store') => saved(one(g, seat, 'Tools', 'create', { category: 'Hardware & Fasteners', name: 'Test spanner', uom: 'EA', qty: 5, ...data })).key;
const loan = (g, id, n = 1, more = {}) => one(g, 'store', 'Loans', 'create', { itemId: id, qty: n, empId: FITTER, site: 'Bay 1', due: day(7), ...more });
const stock = (g, id, n) => saved(change(g, 'store', 'Tools', item(g, id), { qty: n }));
const mode = (g, m) => assert.ok(g.as('store', 'changeMode', { mode: m, pin: g.pins.store }).ok);
/** A catalogue in the form of the older portal, with two blank counts and one item each of rent, certificate and pair. */
const CATALOGUE = () => ({ tools: [
  { id: 'HF-001', cat: 'Hardware & Fasteners', name: 'Test wrench', spec: '10 mm', uom: 'EA', qty: 3, specStatus: 'Complete', buyRent: 'Buy', certReq: false, notes: '', kw: 'wrench' },
  { id: 'HF-010', cat: 'Hardware & Fasteners', name: 'Test key long', spec: '', uom: 'SET', qty: null, specStatus: 'Partial - Verify', buyRent: 'Buy', certReq: false, notes: 'Confirm', kw: '' },
  { id: 'HF-079', cat: 'Hardware & Fasteners', name: 'Test key nut', spec: '', uom: 'SET', qty: '', specStatus: 'ACTION: Spec Needed', buyRent: 'Buy', certReq: false },
  { id: 'LR-001', cat: 'Lifting & Rigging Equipment', name: 'Test shackle', spec: '5 T', uom: 'PR', qty: 8, specStatus: 'Complete', buyRent: 'Evaluate Rent', certReq: true, vendorA: 100, vendorB: 90, gstPct: 12 },
  { id: 'CH-001', cat: 'Consumables & Chemicals', name: 'Test grease', spec: '', uom: 'KG', qty: 2.5, specStatus: 'Complete', buyRent: 'Buy', certReq: false }],
hseGaps: [{ area: 'PPE', item: 'Test helmet', spec: 'EN', uom: 'EA', trigger: 'Welding', priority: 'High' }], loans: [{ loanId: 'X1', toolId: 'HF-001', qty: 1, person: 'Somebody', site: 'Bay', due: day(-1), returned: false }, { loanId: 'X2', toolId: 'HF-001', qty: 1, person: 'Else', returned: true }] });
const bring = (g, file, more = {}) => g.as('store', 'storeImport', { code: code(), confirm: 'IMPORT', pin: g.pins.store, file, ...more });

test('ST-14 a loan comes back in parts, with its condition, and only what is good goes back on the shelf', () => {
  const g = readyGoogle(), id = add(g, { qty: 10 }), l = saved(loan(g, id, 6)); assert.equal(qty(g, id), 4);
  const back = (n, condition, more) => one(g, 'store', 'Loan_Returns', 'create', { loanId: l.key, qty: n, condition, ...more });
  const r1 = saved(back(2, 'Good')); assert.equal(qty(g, id), 6); let x = row(g, 'Loans', 'loanId', l.key); assert.deepEqual([x.back, x.status, C.held(x)], [2, 'Open', 4]);
  no(back(5, 'Good'), /at most 4/); no(back(1.5, 'Good'), /decimals/); no(back(1, 'Lost'), /what happened/); no(back(1, 'Lost', { stocked: true, note: 'Fell into the river' }), /lost item/);
  saved(back(1, 'Lost', { note: 'Fell into the river' })); assert.equal(qty(g, id), 6, 'a lost item is not put back');
  no(cancel(g, 'store', 'Loans', row(g, 'Loans', 'loanId', l.key)), /already returned/);
  saved(back(3, 'Good')); x = row(g, 'Loans', 'loanId', l.key); assert.deepEqual([x.back, x.status, qty(g, id)], [6, 'Returned', 9]); assert.ok(x.returned); no(back(1, 'Good'), /already returned/);
  saved(cancel(g, 'store', 'Loan_Returns', row(g, 'Loan_Returns', 'returnId', r1.key))); x = row(g, 'Loans', 'loanId', l.key); assert.deepEqual([x.back, x.status, x.returned, qty(g, id)], [4, 'Open', '', 7]);
  // the short way takes back only what is still out
  saved(change(g, 'store', 'Loans', x, { status: 'Returned', condition: 'Good' })); assert.equal(qty(g, id), 9); assert.equal(row(g, 'Loans', 'loanId', l.key).back, 6);
  no(one(g, 'store', 'Loan_Returns', 'update', { qty: 1 }, { recordId: r1.recordId, base: 2 }), /cancelled/);
});

test('ST-14 a return is counted once, also when it is sent twice or stopped in the middle', () => {
  const g = readyGoogle(), id = add(g, { qty: 5 }), l = saved(loan(g, id, 3));
  for (const stop of [1, 2, 3, 4, 5]) {
    const e = entry('Loan_Returns', 'create', { loanId: l.key, qty: 0.5 * 2, condition: 'Good' }); g.failAfterWrites = g.writes + stop; g.as('store', 'save', { entries: [e] }); g.failAfterWrites = Infinity;
    const r = send(g, 'store', e)[0]; assert.ok(['saved', 'already'].includes(r.state), r.error); send(g, 'store', e);
    const x = row(g, 'Loans', 'loanId', l.key); assert.deepEqual([x.back, qty(g, id)], [1, 3], 'stopped after ' + stop); saved(cancel(g, 'store', 'Loan_Returns', g.table('Loan_Returns').at(-1))); assert.deepEqual([row(g, 'Loans', 'loanId', l.key).back, qty(g, id)], [0, 2]);
  }
});

test('SHR-09, R-ST-06 an expired certificate stops the issue, the tool pass and the crew kit, and a renewal opens them again', () => {
  const g = readyGoogle(), id = add(g, { category: 'Lifting & Rigging Equipment', certRequired: true, certDueDate: day(-1) }), kit = () => one(g, 'store', 'Kits', 'create', { name: 'Kit ' + code().slice(0, 4), kitItems: [id] });
  const pass = () => one(g, 'store', 'Tool_Passes', 'create', { itemId: id, qty: 1, issuedTo: 'Sample Works', due: day(5) });
  no(loan(g, id), /expired/); no(pass(), /expired/); no(kit(), /expired.*cannot be put into a kit/); assert.equal(qty(g, id), 5);
  // an item that expires inside a kit stays listed, but cannot be issued from there
  mode(g, 'Storekeeper'); no(change(g, 'store', 'Tools', item(g, id), { certRequired: false }), /Full access/); saved(change(g, 'store', 'Tools', item(g, id), { certDueDate: day(200), certNo: 'T-2' })); mode(g, 'Full access');
  saved(loan(g, id)); saved(pass()); saved(kit()); assert.equal(qty(g, id), 3);
});

test('SHR-09, R-ST-02 TBD cannot be issued, sent out or put in a kit, and a count opens it', () => {
  const g = readyGoogle(), id = add(g, { qty: 'TBD' });
  no(loan(g, id), /TBD/); no(one(g, 'store', 'Tool_Passes', 'create', { itemId: id, qty: 1, issuedTo: 'X', due: day(5) }), /TBD/); no(one(g, 'store', 'Kits', 'create', { name: 'K', kitItems: [id] }), /TBD/);
  mode(g, 'Storekeeper'); saved(change(g, 'store', 'Tools', item(g, id), { qty: 4 })); const t = item(g, id); assert.equal(t.qtyConfirmedBy, 'Test store'); assert.ok(t.qtyConfirmedAt);
  no(change(g, 'store', 'Tools', t, { qty: 9 }), /Full access/); mode(g, 'Full access'); no(change(g, 'store', 'Tools', t, { qty: 'TBD' }), /reason/); saved(change(g, 'store', 'Tools', t, { qty: 'TBD' }, { reason: 'Count is in doubt' })); assert.equal(item(g, id).qtyConfirmedBy, '');
});

test('SHR-09, SHR-10, NEW-29 a tool pass goes out with its challan, comes back with it, and is accepted into the stock once', () => {
  const g = readyGoogle(), id = add(g, { qty: 5 });
  const pass = (more = {}) => one(g, 'store', 'Tool_Passes', 'create', { itemId: id, qty: 2, issuedTo: 'Sample Works', due: day(5), ...more });
  no(pass({ due: '' }), /expected back/); no(pass({ due: day(-1) }), /past/); no(pass({ qty: 9 }), /Only 5/);
  const p = saved(pass()); assert.match(p.key, /^BHLS-GP-\d\d-\d\d-0001$/); assert.equal(qty(g, id), 3); const now = () => row(g, 'Tool_Passes', 'passId', p.key);
  no(change(g, 'store', 'Tool_Passes', now(), { status: 'Accepted' }), /not left yet/); no(change(g, 'store', 'Tool_Passes', now(), { status: 'Out' }), /The Gate/);
  const send1 = () => { const ch = entry('Challans', 'create', { date: day(0), type: 'Returnable', expectedBack: day(5), passId: p.key }); return [ch, send(g, 'gate', ch, entry('Challan_Items', 'create', { ref: '@' + ch.code, itemCode: id, description: 'Test spanner', qty: 2, unit: 'EA' }))]; };
  no(one(g, 'gate', 'Challans', 'create', { date: day(0), type: 'Non-Returnable', passId: p.key }), /returnable/);
  const [c1, r1] = send1(); r1.forEach(saved); assert.deepEqual([now().status, now().challanNo], ['Out', r1[0].key]);
  no(cancel(g, 'store', 'Tool_Passes', now()), /has not left/); no(send1()[1][0], /is out/);
  // a challan that is cancelled frees the pass, and a repeated old entry does not take it out again
  saved(cancel(g, 'gate', 'Challans', row(g, 'Challans', 'ref', r1[0].key))); assert.deepEqual([now().status, now().challanNo], ['At gate', '']); assert.equal(send(g, 'gate', c1)[0].state, 'already'); assert.equal(now().status, 'At gate');
  const [, r2] = send1(); r2.forEach(saved); assert.equal(now().challanNo, r2[0].key);
  const inn = (n, d = 0) => one(g, 'gate', 'Material_Inward', 'create', { date: day(d), party: 'Sample Works', itemCode: id, description: 'Test spanner', qty: n, unit: 'EA', challan: r2[0].key });
  const half = saved(inn(1)); assert.equal(now().status, 'Out'); saved(inn(1)); assert.equal(now().status, 'Returned'); assert.ok(now().returned); assert.equal(qty(g, id), 3, 'not before Store accepts');
  no(one(g, 'store', 'Gate_Acceptance', 'create', { gateRef: half.key }), /tool pass.*counted once/);
  no(change(g, 'store', 'Tool_Passes', now(), { status: 'Accepted', acceptedQty: 1 }), /did not come back/); saved(change(g, 'store', 'Tool_Passes', now(), { status: 'Accepted', acceptedQty: 1, note: 'One was broken', condition: 'Damaged' })); assert.equal(qty(g, id), 4); assert.equal(now().status, 'Accepted');
  no(change(g, 'store', 'Tool_Passes', now(), { note: 'x' }), /closed/);
  // back without the Gate, and a pass that never left
  const q = saved(pass({ qty: 1 })), at = () => row(g, 'Tool_Passes', 'passId', q.key); saved(cancel(g, 'store', 'Tool_Passes', at())); assert.equal(qty(g, id), 4);
  const gate = g.as('gate', 'changes', { since: {}, epochs: {} }).rows.filter(r => r[0] === 'Tool_Passes').map(r => r[1]); assert.ok(gate.length >= 2); assert.ok(gate.every(x => x.note === undefined && x.condition === undefined && x.due));
});

test('NEW-32 a stock count: the difference moves the stock after approval, and a movement in between is kept', () => {
  const g = readyGoogle(), id = add(g, { qty: 10 }), tbd = add(g, { qty: 'TBD', name: 'Uncounted' }), count = (i, n, more) => one(g, 'store', 'Stock_Counts', 'create', { itemId: i, counted: n, sheet: 'Bin A', ...more }), at = r => row(g, 'Stock_Counts', 'countId', r.key);
  mode(g, 'Storekeeper'); const a = saved(count(id, 8, { status: 'Approved' })), b = saved(count(tbd, 7)); assert.deepEqual([at(a).status, at(a).expected, at(a).difference, at(b).expected, at(b).difference], ['Draft', 10, -2, 'TBD', '']); assert.equal(qty(g, id), 10);
  no(count(id, 8), /already been counted/); no(change(g, 'store', 'Stock_Counts', at(a), { status: 'Approved', reason: 'Two missing' }), /Full access/); mode(g, 'Full access');
  no(change(g, 'store', 'Stock_Counts', at(a), { status: 'Approved' }), /reason/); no(change(g, 'store', 'Stock_Counts', at(a), { difference: 5 }), /filled by the system/);
  saved(loan(g, id, 3)); saved(change(g, 'store', 'Stock_Counts', at(a), { status: 'Approved', reason: 'Two missing' })); assert.equal(qty(g, id), 5, '10 less 3 on loan less 2 missing'); assert.ok(item(g, id).qtyConfirmedBy);
  saved(change(g, 'store', 'Stock_Counts', at(b), { status: 'Approved' })); assert.equal(qty(g, tbd), 7); assert.equal(item(g, tbd).qtyConfirmedBy, 'Test store'); no(change(g, 'store', 'Stock_Counts', at(b), { counted: 9 }), /approved/); no(cancel(g, 'store', 'Stock_Counts', at(b)), /approved/);
});

test('ST-18, ST-19, ST-20 quotes with 3 vendors, one open quote and one hire for an item, and a numbered RFQ', () => {
  const g = readyGoogle(), id = add(g, { qty: 4, unitPrice: 500 }), rates = [{ name: 'North Tools', rate: 120.5, date: day(-2) }, { name: 'South Tools', rate: '99' }];
  mode(g, 'Procurement'); no(one(g, 'store', 'Quotes', 'create', { itemId: id, vendorRates: [{ rate: 'ten' }] }), /rate of vendor A/); no(one(g, 'store', 'Quotes', 'create', { itemId: id, gst: 200 }), /0 to 100/);
  const q = saved(one(g, 'store', 'Quotes', 'create', { itemId: id, vendorRates: rates })), rec = row(g, 'Quotes', 'quoteId', q.key); assert.equal(rec.gst, 18); assert.deepEqual(rec.vendorRates[1], { name: 'South Tools', rate: 99, date: '' }); assert.equal(rec.vendorRates.length, 3);
  no(one(g, 'store', 'Quotes', 'create', { itemId: id }), /open quote/); saved(change(g, 'store', 'Quotes', rec, { status: 'Ordered' })); saved(one(g, 'store', 'Quotes', 'create', { itemId: id }));
  const l = K.quoteLine(item(g, id), rec, {}); assert.deepEqual([l.qty, l.low, l.amount, l.tax, l.landed], [4, { rate: 99, vendor: 1 }, 396, 71.28, 467.28]);
  const r = saved(one(g, 'store', 'Rfqs', 'create', { vendor: 'North Tools', lines: [[id, 4, 'EA', '', '', 18]] })); assert.match(r.key, /^BHLS-RFQ-\d\d-\d\d-0001$/); no(one(g, 'store', 'Rfqs', 'create', { lines: [['HF-999', 4, 'EA', '', '', 18]] }), /Choose the items/); no(one(g, 'store', 'Rfqs', 'create', { lines: [] }), /Choose the items/);
  const h = saved(one(g, 'store', 'Rentals', 'create', { itemId: id, hireRate: 50, hireStart: day(-9), qty: 1 })); no(one(g, 'store', 'Rentals', 'create', { itemId: id }), /running/); no(cancel(g, 'store', 'Tools', item(g, id)), /Procurement mode/);
  saved(change(g, 'store', 'Rentals', row(g, 'Rentals', 'rentalId', h.key), { status: 'Ended' })); assert.equal(row(g, 'Rentals', 'rentalId', h.key).hireEnd, day(0));
  // Procurement changes the buying fields of an item and nothing else
  saved(change(g, 'store', 'Tools', item(g, id), { hsn: '8204', unitPrice: 450, buyOrRent: 'Rent' })); no(change(g, 'store', 'Tools', item(g, id), { bin: 'A1' }), /Procurement mode/); no(change(g, 'store', 'Tools', item(g, id), { hsn: '1', qty: 9 }), /Procurement mode/); no(loan(g, id), /Procurement mode/); no(one(g, 'store', 'Tools', 'create', { category: 'Safety & PPE', name: 'X', uom: 'EA' }), /Procurement mode/);
});

test('ST-18 the hire sums: first and last day count, and the advice changes at the level that Admin sets', () => {
  const r = { hireRate: 100, hireStart: '2026-12-01', qty: 2 }, h = d => K.hire(r, 1000, 70, d);
  assert.deepEqual(h('2026-12-01'), { days: 1, cost: 200, buy: 2000, share: 10, advice: 'RENT OK' }); assert.equal(h('2026-12-06').advice, 'RENT OK'); assert.deepEqual([h('2026-12-07').days, h('2026-12-07').cost, h('2026-12-07').advice], [7, 1400, 'BUY NOW']);
  assert.equal(K.hire({ ...r, hireEnd: '2026-12-03' }, 1000, 70, '2026-12-20').days, 3); assert.equal(K.hire({ ...r, hireStart: '2027-01-01' }, 1000, 70, '2026-12-20').cost, 0); assert.equal(K.hire(r, null, 70, '2026-12-07').advice, '');
  const g = readyGoogle(); assert.equal(g.seats.store.config.rentPercent, 70); const s = row(g, 'Settings', 'name', 'rentPercent'); no(change(g, 'admin', 'Settings', s, { value: '5' }), /10 to 200/); saved(change(g, 'admin', 'Settings', s, { value: '60' })); assert.equal(g.as('store', 'me').config.rentPercent, 60); assert.equal(g.as('store', 'me').config.idleMinutes, 15);
});

test('ST-21 a safety item enters the catalogue once, and is free again when that item is cancelled', () => {
  const g = readyGoogle(); mode(g, 'Procurement'); const gap = saved(one(g, 'store', 'HSE_Gaps', 'create', { gapItem: 'Test helmet', qty: 10, area: 'PPE', uom: 'EA' })), put = () => one(g, 'store', 'Tools', 'create', { gapId: gap.key, category: 'Safety & PPE', name: 'Test helmet', uom: 'EA', qty: 10, minPar: 5, certRequired: true, bin: 'HSE-NEW' });
  const e = entry('Tools', 'create', { gapId: gap.key, category: 'Safety & PPE', name: 'Test helmet', uom: 'EA', qty: 10 }), r = saved(send(g, 'store', e)[0]); assert.equal(r.key, 'SP-001'); assert.equal(send(g, 'store', e)[0].state, 'already'); let x = row(g, 'HSE_Gaps', 'gapId', gap.key); assert.deepEqual([x.status, x.promoted, x.version], ['Added', 'SP-001', 2]);
  no(put(), /already in the catalogue/); no(change(g, 'store', 'HSE_Gaps', x, { qty: 4 }), /SP-001/); mode(g, 'Full access'); saved(cancel(g, 'store', 'Tools', item(g, 'SP-001'))); x = row(g, 'HSE_Gaps', 'gapId', gap.key); assert.deepEqual([x.status, x.promoted], ['Open', '']); assert.equal(saved(put()).key, 'SP-002');
});

test('ST-24 the modes of the Store seat', () => {
  const g = readyGoogle(), id = add(g); mode(g, 'Storekeeper');
  saved(change(g, 'store', 'Tools', item(g, id), { bin: 'B2', spec: '12 mm' })); no(cancel(g, 'store', 'Tools', item(g, id)), /Full access/); no(one(g, 'store', 'Quotes', 'create', { itemId: id }), /Storekeeper mode/); saved(loan(g, id));
  const h = g.table('Change_History_STORE').at(-1); assert.equal(h.mode, 'Storekeeper'); assert.equal(g.as('store', 'storeImport', { code: code(), confirm: 'IMPORT', pin: g.pins.store, file: CATALOGUE() }).code, 'NOT_ALLOWED');
  assert.equal(g.as('store', 'changeMode', { mode: 'Full access', pin: '111222' }).code, 'BAD_SIGN_IN');
});

test('ST-12 one signature stands for the whole issue and gets the number of the loan', () => {
  const g = readyGoogle(), id = add(g), sign = code(), l = entry('Loans', 'create', { itemId: id, qty: 1, empId: FITTER, signature: sign }), PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAMCAIAAADUCbv3AAAAE0lEQVR4nGOIqliABzGMSlNfGgDrV61xr7tkGwAAAABJRU5ErkJggg==';
  const up = ref => g.as('store', 'upload', { kind: 'signOff', code: sign, reference: ref, signer: 'Sample Fitter', documentType: 'Tool issue slip', file: PNG, at: now() });
  assert.equal(up('@' + l.code).code, 'BAD_INPUT'); const r = saved(send(g, 'store', l)[0]); assert.equal(up('@' + l.code).state, 'saved'); assert.equal(row(g, 'Sign_Offs', 'recordId', sign).reference, r.key); mode(g, 'Storekeeper'); assert.ok(g.as('store', 'openFile', { kind: 'signOff', recordId: sign }).ok);
  assert.ok(g.as('store', 'upload', { code: code(), folder: 'labels', category: 'Item photo', title: 'Photo', reference: id, file: PNG, at: now() }).ok); assert.match(g.as('store', 'photos', { table: 'Tools', ids: [id] }).photos[id], /^data:image/); assert.equal(g.as('hr', 'photos', { table: 'Tools', ids: [id] }).code, 'NOT_ALLOWED'); assert.equal(g.as('store', 'photos', { ids: [FITTER] }).code, 'NOT_ALLOWED');
});

test('ST-04, R-ST-04 the catalogue file: a blank quantity becomes TBD, the stock starts at 0, a second import changes nothing, and nothing in use is overwritten', () => {
  const g = readyGoogle(), first = bring(g, CATALOGUE()); assert.ok(first.ok, first.error); assert.equal(first.added, 5 + 1 + 1 + 1); assert.deepEqual(first.baseline && [first.baseline.items, first.baseline.units, first.baseline.tbd], [5, 13.5, 2]);
  assert.equal(first.needed, 13.5); assert.deepEqual(['HF-001', 'HF-010', 'HF-079'].map(i => [qty(g, i), item(g, i).needQty]), [[0, 3], [0, 'TBD'], [0, 'TBD']]); const s = item(g, 'LR-001'); assert.deepEqual([s.uom, s.buyOrRent, s.certRequired, C.certState(s)], ['PAIR', 'Rent', true, 'missing']); assert.equal(item(g, 'CH-001').minPar, 10);
  const q = g.table('Quotes')[0]; assert.deepEqual([q.itemId, q.gst, K.lowest(q).rate], ['LR-001', 12, 90]); assert.deepEqual(first.loans.map(l => [l.itemId, l.person]), [['HF-001', 'Somebody']]); assert.deepEqual(g.table('Kits').map(k => [k.name, k.kitItems]), [['Rigging Crew Kit', ['LR-001']]]);
  saved(change(g, 'store', 'Tools', item(g, 'HF-010'), { qty: 6, needQty: 4 })); const again = bring(g, CATALOGUE()); assert.deepEqual([again.added, again.changed, again.cancelled, again.different], [0, 0, 0, 1]); assert.match(again.differences[0], /HF-010: Quantity Needed is 4, in the file TBD/); assert.equal(qty(g, 'HF-010'), 6);
  assert.equal(add(g), 'HF-080', 'the next code follows the highest one'); assert.equal(g.as('store', 'storeImport', { code: code(), confirm: 'IMPORT', pin: '111222', file: CATALOGUE() }).code, 'BAD_SIGN_IN'); assert.equal(bring(g, CATALOGUE(), { confirm: 'yes' }).code, 'BAD_INPUT'); assert.equal(bring(g, { tables: {} }).code, 'BAD_INPUT'); assert.equal(g.as('hr', 'storeImport', {}).code, 'NOT_ALLOWED');
  const bad = CATALOGUE(); bad.tools[1].uom = 'BUCKET'; bad.tools[1].id = 'HF-200'; const n = g.table('Tools').length; assert.match(bring(g, bad).error, /HF-200: Unit/); assert.equal(g.table('Tools').length, n); const twice = CATALOGUE(); twice.tools.push(twice.tools[0]); assert.match(bring(g, twice).error, /twice/);
});

test('ST-04 reset goes back to the baseline: open loans end, what is not in the file is cancelled, and the log stays', () => {
  const g = readyGoogle(); assert.match(g.as('store', 'storeImport', { code: code(), confirm: 'RESET', pin: g.pins.store }).error, /No baseline/); bring(g, CATALOGUE()); stock(g, 'HF-001', 3); stock(g, 'LR-001', 8);
  const extra = add(g), l = saved(loan(g, 'HF-001', 2)); saved(change(g, 'store', 'Tools', item(g, 'HF-010'), { qty: 6 })); saved(cancel(g, 'store', 'Tools', item(g, 'CH-001')));
  const done = saved(one(g, 'gate', 'Material_Inward', 'create', { date: day(0), party: 'Sample', itemCode: 'LR-001', description: 'Test', qty: 1, unit: 'PAIR' })); saved(one(g, 'store', 'Gate_Acceptance', 'create', { gateRef: done.key })); assert.equal(qty(g, 'LR-001'), 9);
  const files = Object.keys(g.files).length, r = g.as('store', 'storeImport', { code: code(), confirm: 'RESET', pin: g.pins.store }); assert.ok(r.ok, r.error); assert.deepEqual([r.items, r.units, r.needed, r.tbd, r.open], [5, 0, 13.5, 2, 5]); assert.equal(r.backup.length, 4); assert.ok(Object.keys(g.files).length >= files + 4);
  assert.deepEqual([qty(g, 'HF-001'), qty(g, 'HF-010'), qty(g, 'LR-001'), item(g, 'CH-001').status, item(g, extra).status, row(g, 'Loans', 'loanId', l.key).status, item(g, 'SAMPLE-001').status], [0, 0, 0, 'Active', 'Cancelled', 'Cancelled', 'Cancelled']); assert.equal(g.table('Gate_Acceptance')[0].status, 'Accepted', 'the Gate entry does not come back to the list');
  assert.equal(g.table('Audit_Log').filter(a => a.action === 'STORE_RESET').length, 1); assert.equal(row(g, 'Loans', 'loanId', l.key).version, 2); assert.ok(g.table('Change_History_STORE').length > 15);
});

test('ST-04 a Store backup brings back what is missing, together with its loans, and never numbers a second time', () => {
  const g = readyGoogle(); bring(g, CATALOGUE()); stock(g, 'HF-001', 3); stock(g, 'LR-001', 8); const a = saved(loan(g, 'HF-001', 2)), file = g.as('store', 'storeExport').file; assert.equal(file.kind, 'Store backup'); assert.ok(file.tables.Tools.length >= 5);
  saved(change(g, 'store', 'Loans', row(g, 'Loans', 'loanId', a.key), { status: 'Returned' })); saved(cancel(g, 'store', 'Tools', item(g, 'HF-001')));
  const r = bring(g, file); assert.ok(r.ok, r.error); assert.equal(item(g, 'HF-001').status, 'Active'); assert.equal(qty(g, 'HF-001'), 1); assert.equal(row(g, 'Loans', 'loanId', a.key).status, 'Returned', 'a loan in use is not overwritten');
  assert.match(bring(g, { ...file, environment: 'LIVE' }).error, /cannot be imported into TEST/);
  const h = readyGoogle(); assert.ok(bring(h, file).ok); assert.deepEqual([qty(h, 'HF-001'), row(h, 'Loans', 'loanId', a.key).status], [1, 'Open']); assert.equal(saved(loan(h, 'LR-001', 1)).key, 'LN-00002'); assert.equal(saved(one(h, 'store', 'Kits', 'create', { name: 'Next', kitItems: ['HF-001'] })).key, 'KIT-002');
});

test('ST-23 the activity log names the person, the mode, the action and the item', () => {
  const g = readyGoogle(), id = add(g); mode(g, 'Storekeeper'); const l = saved(loan(g, id, 2)); saved(one(g, 'store', 'Loan_Returns', 'create', { loanId: l.key, qty: 1, condition: 'Good' })); const r = g.as('store', 'storeLog').rows;
  for (const a of ['Added loan returns', 'Added loans', 'mode changed', 'Added tools']) assert.ok(r.some(x => x.action === a), a); const x = r.find(y => y.action === 'Added loans'); assert.deepEqual([x.operator, x.mode, x.item], ['Test store', 'Storekeeper', id]); assert.match(x.detail, /LN-00001.*Quantity: 2/); assert.ok(!r.some(y => /Because of/.test(y.detail))); assert.equal(g.as('gate', 'storeLog').code, 'NOT_ALLOWED');
});

test('ST-25 dates of the store keep their day through the sheet, and no request can replace a whole table', () => {
  const g = readyGoogle(), id = add(g, { certRequired: true, certDueDate: '2027-03-01' }), l = saved(loan(g, id, 1, { due: '2027-01-01' })), h = saved(one(g, 'store', 'Rentals', 'create', { itemId: id, hireStart: '2026-12-31' }));
  for (let i = 0; i < 3; i++) { const t = item(g, id); saved(change(g, 'store', 'Tools', t, { notes: 'Round ' + i, certDueDate: t.certDueDate })); }
  const seen = g.as('store', 'changes', { since: {}, epochs: {} }).rows, get = (t, k) => seen.find(r => r[0] === t && Object.values(r[1]).includes(k))[1]; assert.equal(get('Tools', id).certDueDate, '2027-03-01'); assert.equal(get('Loans', l.key).due, '2027-01-01'); assert.equal(get('Rentals', h.key).hireStart, '2026-12-31');
  for (const a of ['push', 'pushAll', 'replace', 'sync']) assert.equal(g.as('admin', a, { tools: [] }).code, 'BAD_INPUT'); assert.equal(g.as('admin', 'save', { entries: [] }).code, 'BAD_INPUT'); assert.equal(qty(g, id), 4);
});

test('ST-26 the daily digest: a level of 0 with nothing left counts as low, and tool passes that are due are named', () => {
  const g = readyGoogle(); add(g, { name: 'Empty shelf', qty: 0, minPar: 0 }); add(g, { name: 'No level', qty: 0 }); add(g, { name: 'Unknown count', qty: 'TBD', minPar: 5 }); const id = add(g); saved(one(g, 'store', 'Tool_Passes', 'create', { itemId: id, qty: 1, issuedTo: 'Sample Works', due: day(2) })); saved(loan(g, id, 1, { due: day(-1) }));
  g.run('dailyDigest()'); const m = g.mails.at(-1).body; assert.match(m, /REORDER LEVEL[^]*Empty shelf/); assert.ok(!/No level|Unknown count: /.test(m)); assert.match(m, /TBD[^]*Unknown count/); assert.match(m, /OVERDUE[^]*Tool on loan/); assert.match(m, /Tool pass: BHLS-GP/);
});

test('An older database gets the new tables, columns and settings at the first request, and keeps its data', () => {
  const g = readyGoogle(), id = add(g); g.run("var b = book_('store'); b.deleteSheet(b.getSheetByName('Rfqs')); b.deleteSheet(b.getSheetByName('Loan_Returns')); setProp_('SCHEMA', '2027.5'); delProp_('RENT_PERCENT')");
  const cols = D.columns('Tools').length, sh = g.sheet('store', 'Tools'); sh.cells = sh.cells.map(r => r.slice(0, cols - 4)); g.sheet('admin', 'Settings').cells.splice(2, 1);
  assert.equal(g.as('store', 'me').config.rentPercent, 70); assert.ok(row(g, 'Settings', 'name', 'rentPercent')); assert.equal(qty(g, id), 5); const l = saved(loan(g, id, 2)); saved(one(g, 'store', 'Loan_Returns', 'create', { loanId: l.key, qty: 1, condition: 'Good' })); assert.equal(qty(g, id), 4);
});

// ---------------------------------------------------------------- Tool Inventory & Procurement
const count = (g, id, n) => { const c = saved(one(g, 'store', 'Stock_Counts', 'create', { itemId: id, counted: n })); saved(one(g, 'store', 'Stock_Counts', 'update', { status: 'Approved', reason: 'First count' }, { recordId: c.recordId, base: 1 })); };
const want = (g, id, n, more = {}, seat = 'store') => one(g, seat, 'Purchase_Requirements', 'create', { itemId: id, qty: n, date: day(0), reason: 'Partial stock', ...more });
const prq = (g, key) => row(g, 'Purchase_Requirements', 'requirementId', key), ask = (g, items, more = {}, seat = 'store') => g.as(seat, 'askPurchase', { code: code(), items, ...more });
const arrive = (g, id, n, more = {}) => { const m = saved(one(g, 'gate', 'Material_Inward', 'create', { date: day(0), party: 'Sample Vendor', description: 'Goods', itemCode: id, qty: n, unit: 'EA', ...more })).key; return saved(one(g, 'store', 'Gate_Acceptance', 'create', { gateRef: m })); };

test('what must be bought is needed, less owned, less asked for, and is never guessed', () => {
  const t = x => ({ itemId: 'A', qty: 4, needQty: 10, minPar: '', status: 'Active', qtyConfirmedAt: now(), ...x }), n = (x, out = {}, on = {}) => { const r = K.requirement(t(x), out, on); return [r.buy, r.state, r.why, r.reason]; };
  assert.deepEqual(n({}), [6, 'part', '', 'Partial stock']); assert.deepEqual(n({}, { A: { loans: 2, passes: 1 } }), [3, 'part', '', 'Partial stock'], 'a tool on loan is owned'); assert.deepEqual(n({}, {}, { A: 4 }), [2, 'part', '', 'Partial stock']); assert.deepEqual(n({}, {}, { A: 9 }), [0, 'part', '', ''], 'never below 0');
  assert.deepEqual(n({ qty: 0 }), [10, 'none', '', 'Zero stock']); assert.deepEqual(n({ qty: 12 }), [0, 'full', '', '']);
  assert.deepEqual(n({ qty: 'TBD' }), [null, 'tbd', 'count', '']); assert.deepEqual(n({ qtyConfirmedAt: '' }), [null, 'list', 'count', ''], 'a number of the list is not a count'); assert.deepEqual(n({ needQty: '' }), [null, 'have', 'need', '']); assert.deepEqual(n({ needQty: 'TBD', qty: 0 }), [null, 'none', 'need', '']);
  assert.deepEqual(n({ needQty: '', minPar: 5 }), [6, 'have', '', 'Low stock'], 'without a need the reorder level decides'); assert.deepEqual(n({ needQty: 0 }), [0, 'full', '', '']);
  const r = (status, qty, received) => ({ itemId: 'A', status, qty, received }); assert.deepEqual(K.asked([r('Open', 3, 0), r('Part received', 5, 2), r('Received', 4, 4), r('Cancelled', 9, 0)]), { A: 6 });
});

test('the list says what is needed: an import fills Needed, TBD stays TBD, and a list without it is filled in one step', () => {
  const g = readyGoogle(); assert.ok(bring(g, CATALOGUE()).ok); assert.deepEqual(['HF-001', 'HF-010', 'HF-079', 'CH-001'].map(i => [item(g, i).qty, item(g, i).needQty, item(g, i).qtyConfirmedAt]), [[0, 3, ''], [0, 'TBD', ''], [0, 'TBD', ''], [0, 2.5, '']]);
  saved(change(g, 'store', 'Tools', item(g, 'HF-001'), { needQty: '' })); saved(change(g, 'store', 'Tools', item(g, 'HF-010'), { needQty: '' })); saved(change(g, 'store', 'Tools', item(g, 'LR-001'), { needQty: 20 })); count(g, 'HF-001', 1);
  const fill = seat => g.as(seat, 'fillNeeded', { code: code() }); for (const s of ['hr', 'gate']) assert.equal(fill(s).code, 'NOT_ALLOWED'); mode(g, 'Storekeeper'); assert.match(fill('store').error, /Full access/); no(change(g, 'store', 'Tools', item(g, 'HF-001'), { needQty: 9 }), /Full access/); mode(g, 'Full access');
  const r = fill('store'); assert.ok(r.ok, r.error); assert.equal(r.changed, 2); assert.deepEqual(['HF-001', 'HF-010', 'LR-001'].map(i => [item(g, i).qty, item(g, i).needQty]), [[1, 3], [0, 'TBD'], [0, 20]], 'the stock and an entered need stay'); assert.equal(fill('store').changed, 0);
  no(change(g, 'store', 'Tools', item(g, 'HF-001'), { needQty: 2.5 }), /decimals|whole/); const empty = readyGoogle(); assert.match(empty.as('store', 'fillNeeded', { code: code() }).error, /Import the catalogue/);
});

test('every item starts with stock 0: it is no shortage before the real stock is entered, 0 can be entered too, and goods that came in meanwhile are kept', () => {
  const g = readyGoogle(); assert.ok(bring(g, CATALOGUE()).ok); const n = id => { const r = K.requirement(item(g, id), {}, {}); return [r.buy, r.state, r.why, C.lowStock(item(g, id))]; };
  assert.deepEqual([n('HF-001'), n('CH-001'), n('HF-010')], [[null, 'list', 'count', false], [null, 'list', 'count', false], [null, 'list', 'count', false]], 'neither missing nor at the reorder level');
  no(want(g, 'HF-001', 1), /no stock entered yet/); no(loan(g, 'HF-001', 1), /not entered yet/);
  // straight into the list, the 0 as well
  mode(g, 'Storekeeper'); no(change(g, 'store', 'Tools', item(g, 'HF-001'), { qty: 2 }), /Full access/); mode(g, 'Full access'); stock(g, 'HF-001', 0); assert.equal(item(g, 'HF-001').qtyConfirmedBy, 'Test store'); assert.deepEqual(n('HF-001'), [3, 'none', '', false]); stock(g, 'CH-001', 2); assert.deepEqual(n('CH-001'), [0.5, 'part', '', true]);
  saved(change(g, 'store', 'Tools', item(g, 'CH-001'), { bin: 'B 2' })); stock(g, 'HF-079', 'TBD'); assert.equal(qty(g, 'HF-079'), 'TBD'); no(change(g, 'store', 'Tools', item(g, 'HF-001'), { qty: 'TBD' }), /reason/);
  // with a count: the first one is no difference that needs a reason, and what the Gate brought after it is added
  const c = saved(one(g, 'store', 'Stock_Counts', 'create', { itemId: 'LR-001', counted: 5 })), at = () => row(g, 'Stock_Counts', 'countId', c.key), m = saved(one(g, 'gate', 'Material_Inward', 'create', { date: day(0), party: 'Sample', itemCode: 'LR-001', description: 'Test', qty: 2, unit: 'PAIR' })); assert.equal(at().first, true); saved(one(g, 'store', 'Gate_Acceptance', 'create', { gateRef: m.key })); assert.equal(n('LR-001')[1], 'list', 'goods alone do not say what was there before');
  saved(change(g, 'store', 'Stock_Counts', at(), { status: 'Approved' })); assert.deepEqual([qty(g, 'LR-001'), !!item(g, 'LR-001').qtyConfirmedAt], [7, true]);
  const d = saved(one(g, 'store', 'Stock_Counts', 'create', { itemId: 'HF-010', counted: 4 })); stock(g, 'HF-010', 4); no(change(g, 'store', 'Stock_Counts', row(g, 'Stock_Counts', 'countId', d.key), { status: 'Approved' }), /changed since the count/); assert.equal(qty(g, 'HF-010'), 4, 'never added twice');
});

test('a purchase requirement must fit the stock, and the number, the state and the figures come from the server', () => {
  const g = readyGoogle(), id = add(g, { qty: 4, needQty: 10 }), tbd = add(g, { qty: 'TBD', needQty: 3 }), free = add(g, { qty: 1 });
  no(want(g, id, 7), /Only 6 EA/); no(want(g, tbd, 3), /TBD.*Enter it first/); no(want(g, free, 1), /how many of .* are needed/); no(want(g, id, 0), /./); no(want(g, id, 1.5), /decimals|whole/); no(want(g, id, 2, { status: 'Ordered' }), /./); no(want(g, 'HF-999', 1), /./); no(want(g, free, 2, { reason: 'Job need' }), /which job/);
  const key = saved(want(g, id, 6)).key, r = prq(g, key); assert.match(key, /^BHLS-PRQ-\d{2}-\d{2}-0001$/); assert.deepEqual([r.status, r.needed, r.inStock, r.uom, r.received], ['Open', 10, 4, 'EA', 0]); no(want(g, id, 1), /open purchase requirement/); assert.deepEqual([qty(g, id), item(g, id).needQty], [4, 10], 'nothing in the stock moves');
  no(change(g, 'store', 'Purchase_Requirements', prq(g, key), { qty: 8 }), /Only 6/); no(change(g, 'store', 'Purchase_Requirements', prq(g, key), { status: 'Received' }), /./); no(change(g, 'store', 'Purchase_Requirements', prq(g, key), { itemId: free }), /./); saved(change(g, 'store', 'Purchase_Requirements', prq(g, key), { qty: 5, neededBy: day(9) }));
  saved(want(g, free, 2, { reason: 'Job need', note: 'Lifting at Bay 4' })); saved(want(g, tbd, 2, { reason: 'Job need', note: 'Lifting at Bay 4' }, 'admin')); saved(cancel(g, 'store', 'Purchase_Requirements', prq(g, key))); saved(want(g, id, 6));
});

test('who may ask: Store in Full access and Admin. Other seats and modes are refused by the server and logged, and Gate and HR never see a requirement', () => {
  const g = readyGoogle(), id = add(g, { qty: 0, needQty: 5 }), refused = () => g.as('admin', 'auditLog').rows.filter(x => x.action === 'REFUSED').length, before = refused();
  for (const s of ['hr', 'gate']) { assert.equal(want(g, id, 5, {}, s).state, 'refused'); assert.equal(ask(g, [[id, 5]], {}, s).code, 'NOT_ALLOWED'); assert.equal(g.as(s, 'toolMoves', { what: 'moves', from: day(-1), to: day(0) }).code, 'NOT_ALLOWED'); } assert.ok(refused() > before, 'the log shows the tries');
  for (const m of ['Storekeeper', 'Procurement']) { mode(g, m); assert.equal(want(g, id, 5).state, 'refused', m); assert.ok(!ask(g, [[id, 5]]).ok, m); } mode(g, 'Full access'); assert.equal(g.table('Purchase_Requirements').length, 0);
  saved(want(g, id, 3)); assert.ok(ask(g, [[add(g, { qty: 0, needQty: 2 }), 2]], {}, 'admin').ok); for (const s of ['hr', 'gate']) assert.ok(!JSON.stringify(g.as(s, 'changes', { since: {} }).rows).includes('BHLS-PRQ'), s); assert.ok(!JSON.stringify(g.as('gate', 'changes', { since: {} }).rows).includes('needQty')); assert.ok(JSON.stringify(g.as('admin', 'changes', { since: {} }).rows).includes('BHLS-PRQ'));
});

test('many requirements in one step: the wrong ones are named, and the same request twice or a broken one makes nothing twice', () => {
  const g = readyGoogle(), a = add(g, { qty: 0, needQty: 5 }), b = add(g, { qty: 2, needQty: 5 }), t = add(g, { qty: 'TBD', needQty: 5 }), body = { code: code(), items: [[a, 5], [b, 9], [t, 1], [b, 3], ['HF-999', 1]], neededBy: day(5), note: 'First order' };
  const r = g.as('store', 'askPurchase', body); assert.ok(r.ok, r.error); assert.equal(r.made, 2); assert.deepEqual(r.refused.map(x => x.itemId), [b, t, 'HF-999']); assert.deepEqual(g.table('Purchase_Requirements').map(x => [x.itemId, x.qty, x.reason, x.neededBy, x.note]), [[a, 5, 'Zero stock', day(5), 'First order'], [b, 3, 'Partial stock', day(5), 'First order']]);
  assert.equal(g.as('store', 'askPurchase', body).made, 2); assert.equal(g.table('Purchase_Requirements').length, 2); assert.match(ask(g, [[a, 1]]).refused[0].error, /already stands on BHLS-PRQ/); assert.ok(!ask(g, []).ok);
  const many = Array.from({ length: 5 }, () => add(g, { qty: 0, needQty: 2 })), again = { code: code(), items: many.map(i => [i, 2]) }; g.failAfterWrites = g.writes + 1; g.as('store', 'askPurchase', again); g.failAfterWrites = Infinity; g.as('store', 'askPurchase', again); const made = g.table('Purchase_Requirements').filter(x => many.includes(x.itemId)); assert.equal(made.length, 5); assert.equal(new Set(made.map(x => x.requirementId)).size, 5);
});

test('the state follows the request to vendors, the order and the goods, and goes back when a step is cancelled', () => {
  const g = readyGoogle(), id = add(g, { qty: 0, needQty: 5 }), other = add(g, { qty: 0, needQty: 5 }), key = saved(want(g, id, 5, { reason: 'Zero stock' })).key, two = saved(want(g, other, 5, { reason: 'Zero stock' })).key, st = k => prq(g, k || key).status;
  mode(g, 'Procurement'); const q = saved(one(g, 'store', 'Rfqs', 'create', { date: day(0), lines: [[id, 5, 'EA', '', '', 18]] })).key; assert.deepEqual([st(), prq(g, key).rfqId, st(two)], ['Enquiry', q, 'Open'], 'only the item of the request');
  saved(cancel(g, 'store', 'Rfqs', row(g, 'Rfqs', 'rfqId', q))); assert.deepEqual([st(), prq(g, key).rfqId], ['Open', '']); saved(one(g, 'store', 'Rfqs', 'create', { date: day(0), lines: [[id, 5, 'EA', '', '', 18]] })); assert.equal(st(), 'Enquiry');
  const quote = saved(one(g, 'store', 'Quotes', 'create', { itemId: id, vendorRates: [{ name: 'Alpha Sample', rate: 10 }] })); saved(change(g, 'store', 'Quotes', row(g, 'Quotes', 'quoteId', quote.key), { status: 'Ordered' })); assert.deepEqual([st(), prq(g, key).quoteId], ['Ordered', quote.key]); mode(g, 'Full access');
  const x = arrive(g, id, 2); assert.deepEqual([st(), prq(g, key).received, qty(g, id)], ['Part received', 2, 2]); assert.equal(row(g, 'Gate_Acceptance', 'acceptanceId', x.key).requirementId, key); no(cancel(g, 'store', 'Purchase_Requirements', prq(g, key)), /has arrived/); no(change(g, 'store', 'Purchase_Requirements', prq(g, key), { qty: 1 }), /have arrived/);
  const y = arrive(g, id, 3); assert.deepEqual([st(), prq(g, key).received, qty(g, id)], ['Received', 5, 5]); no(change(g, 'store', 'Purchase_Requirements', prq(g, key), { qty: 9 }), /finished/); saved(cancel(g, 'store', 'Gate_Acceptance', row(g, 'Gate_Acceptance', 'acceptanceId', y.key))); assert.deepEqual([st(), prq(g, key).received, qty(g, id)], ['Part received', 2, 2]); saved(cancel(g, 'store', 'Gate_Acceptance', row(g, 'Gate_Acceptance', 'acceptanceId', x.key))); assert.deepEqual([st(), prq(g, key).received, qty(g, id)], ['Ordered', 0, 0]);
  const plain = add(g, { qty: 1 }); assert.equal(row(g, 'Gate_Acceptance', 'acceptanceId', arrive(g, plain, 1).key).requirementId, '', 'goods that nobody asked for'); no(one(g, 'store', 'Gate_Acceptance', 'create', { gateRef: 'IN-9999', requirementId: key }), /./);
});

test('goods are counted once on the requirement, also when the acceptance is sent twice or stops in the middle', () => {
  for (const stop of [1, 2, 3, 4, 5]) {
    const g = readyGoogle(), id = add(g, { qty: 0, needQty: 5 }), key = saved(want(g, id, 5, { reason: 'Zero stock' })).key, m = saved(one(g, 'gate', 'Material_Inward', 'create', { date: day(0), party: 'Sample Vendor', description: 'Goods', itemCode: id, qty: 2, unit: 'EA' })).key, e = entry('Gate_Acceptance', 'create', { gateRef: m });
    g.failAfterWrites = g.writes + stop; g.as('store', 'save', { entries: [e] }); g.failAfterWrites = Infinity; const r = send(g, 'store', e)[0]; assert.ok(['saved', 'already'].includes(r.state), r.error); send(g, 'store', e); assert.deepEqual([prq(g, key).received, prq(g, key).status, qty(g, id)], [2, 'Part received', 2], 'stopped after ' + stop); }
});

test('the history of the stock and the goods receipts come from the server, by days', () => {
  const g = readyGoogle(), id = add(g, { qty: 4, needQty: 10 }), key = saved(want(g, id, 6)).key, l = saved(loan(g, id, 1)).key, a = arrive(g, id, 3).key, get = (what, from = day(0), to = day(0), seat = 'store') => g.as(seat, 'toolMoves', { what, from, to });
  const m = get('moves').rows.filter(r => r.itemId === id); assert.deepEqual(m.map(r => [r.was, r.now, r.change, r.number || r.reason]).sort(), [['', 4, '', 'Added to the list'], [3, 6, 3, a], [4, 3, -1, l]].sort()); assert.ok(m.every(r => r.operator && r.time));
  const r = get('receipts', day(0), day(0), 'admin').rows; assert.equal(r.length, 1); assert.deepEqual([r[0].acceptanceId, r[0].itemId, r[0].qty, r[0].requirementId], [a, id, 3, key]); assert.equal(get('moves', day(-9), day(-8)).rows.length, 0); const n = item(g, id).qty; saved(g.as('store', 'save', { entries: [{ code: code(), table: 'Loans', operation: 'update', data: { site: 'Bay 9', zone: 'North' }, recordId: g.table('Loans').find(x => x.loanId === l).recordId, base: g.table('Loans').find(x => x.loanId === l).version, at: new Date().toISOString() }] }).results[0]); const w = get('transfers').rows; assert.equal(w.length, 1); assert.deepEqual([w[0].loanId, w[0].itemId, w[0].site[1], w[0].zone[1], item(g, id).qty], [l, id, 'Bay 9', 'North', n]); assert.equal(get('transfers', day(-9), day(-8)).rows.length, 0); assert.ok(!get('moves', day(0), day(-1)).ok); assert.ok(!get('moves', '', 'x').ok);
});

test('the backup, the import and the reset carry the needed quantities and the requirements', () => {
  const g = readyGoogle(); assert.ok(bring(g, CATALOGUE()).ok); count(g, 'HF-001', 1); const key = saved(want(g, 'HF-001', 2)).key, file = g.as('store', 'storeExport').file; assert.equal(file.tables.Purchase_Requirements.length, 1);
  const h = readyGoogle(); assert.ok(bring(h, file).ok); assert.deepEqual([prq(h, key).qty, prq(h, key).status, item(h, 'HF-001').needQty, qty(h, 'HF-001')], [2, 'Open', 3, 1]);
  const r = g.as('store', 'storeImport', { code: code(), confirm: 'RESET', pin: g.pins.store }); assert.ok(r.ok, r.error); assert.equal(prq(g, key).status, 'Cancelled'); assert.deepEqual([qty(g, 'HF-001'), item(g, 'HF-001').needQty, item(g, 'HF-010').needQty, item(g, 'HF-001').qtyConfirmedAt], [0, 3, 'TBD', ''], 'after a reset every stock is 0 and not entered');
});
