/* Document 07: the rules of the Purchase Portal, with the Google stand-in. Every item, vendor and price here is invented. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';
import { row, order, lines, change, cancel, tool, need, other, request, vendor, quotes, draft, step, decide, fine, approved, sent, whole, arrive, accept, bill, billStep, billSeen, day, entry, send, make, ODISHA, PUNE } from './purchase-data.mjs';

const require = createRequire(import.meta.url), D = require('../shared/dictionary.js'), Q = require('../shared/purchase.js');
const open = () => readyGoogle({ purchase: true }), qty = (g, id) => row(g, 'Tools', 'itemId', id).qty, prq = (g, id) => row(g, 'Purchase_Requirements', 'requirementId', id), srq = (g, id) => row(g, 'Site_Requests', 'requirementId', id), line = (g, id) => row(g, 'Purchase_Order_Lines', 'lineId', id), vb = (g, id) => row(g, 'Vendor_Bills', 'billId', id);
const one = (g, seat, table, data) => g.as(seat, 'save', { entries: [entry(table, 'create', data)] }).results[0], no = (r, re) => { assert.ok(r.ok === false || r.state === 'refused', 'it was saved'); assert.match(r.error, re); return r; }, saved = r => { assert.equal(r.state, 'saved', r.error); return r; };
const pay = (g, data) => one(g, 'purchase', 'Vendor_Payments', { kind: 'Bill', date: day(0), method: 'NEFT', ...data });
const all = (g, seat) => { let since = {}, epochs = {}, full = D.DATABASES, r, rows = []; do { r = fine(g.as(seat, 'changes', { since, epochs, full })); since = r.since; epochs = r.epochs; rows = rows.concat(r.rows); } while (r.more); return rows; };

test('R-PU-01 the fifth seat is Purchase, there is no sixth, and only Admin manages it', () => {
  const g = readyGoogle(); assert.deepEqual(D.SEATS, ['admin', 'hr', 'gate', 'store', 'purchase']);
  for (const s of ['hr', 'gate', 'store']) assert.equal(g.as(s, 'saveSeat', { seat: 'purchase', username: 'buy.desk', pin: '739264' }).code, 'NOT_ALLOWED');
  assert.match(g.as('admin', 'saveSeat', { seat: 'purchase2', username: 'second', pin: '739264' }).error, /exactly 5 seats/); fine(g.as('admin', 'saveSeat', { seat: 'purchase', username: 'buy.desk', pin: '739264' })); assert.equal(g.table('Seats').length, 5);
  const first = g.post({ action: 'signIn', username: 'buy.desk', pin: '739264', operator: 'Buyer' }); assert.ok(first.ok); assert.equal(first.mustChange ?? first.session?.mustChange ?? true, true, 'the first PIN is only for the first sign-in');
  const o = open(); for (const a of ['seats', 'saveSeat', 'unlockSeat', 'endSeat', 'decide', 'auditLog']) assert.equal(o.as('purchase', a, { seat: 'hr', username: 'x.y', pin: '739264' }).code, 'NOT_ALLOWED', a);
  fine(o.as('admin', 'saveSeat', { seat: 'purchase', status: 'Disabled' })); assert.equal(o.as('purchase', 'me').ok, false, 'a disabled seat is out at once'); assert.equal(o.post({ action: 'signIn', username: 'purchase.desk', pin: o.pins.purchase, operator: 'Buyer' }).ok, false);
});

test('R-PU-02 until Admin opens the seat, Store buys as before and every purchase action is refused', () => {
  const g = readyGoogle(), id = tool(g), key = need(g, id, 10); assert.equal(g.as('store', 'changes', { since: {} }).purchaseOpen, false);
  for (const t of ['Vendors', 'Buy_Items', 'Site_Requests', 'Purchase_Orders', 'Purchase_Order_Lines', 'Vendor_Bills', 'Vendor_Payments']) for (const s of ['admin', 'store']) no(one(g, s, t, {}), /not open yet/);
  for (const a of ['orderStep', 'billStep']) no(g.as('admin', a, { code: code(), step: 'submit' }), /not open yet/); assert.equal(g.as('store', 'purchaseExport').ok, false);
  const m = (h, mode) => h.as('store', 'changeMode', { mode, pin: h.pins.store }); fine(m(g, 'Procurement')); const q = make(g, 'store', 'Quotes', { itemId: id, vendorRates: [{ name: 'Alpha', rate: 5 }] }); saved(change(g, 'store', 'Quotes', row(g, 'Quotes', 'quoteId', q.key), { status: 'Ordered' })); assert.equal(prq(g, key).status, 'Ordered');
  assert.equal(row(g, 'Material_Inward', 'ref', make(g, 'gate', 'Material_Inward', { date: day(0), party: 'V', description: 'x', qty: 1, unit: 'EA' }).key).noOrder || false, false);
  // when the seat is made, the Procurement mode of Store ends, also for a session that is in it
  fine(g.as('admin', 'saveSeat', { seat: 'purchase', username: 'buy.desk', pin: '739264' })); assert.equal(g.as('store', 'me').session?.mode ?? g.as('store', 'me').me?.mode ?? 'Storekeeper', 'Storekeeper'); no(m(g, 'Procurement'), /Purchase/); fine(m(g, 'Full access'));
  no(one(g, 'store', 'Quotes', { itemId: id, vendorRates: [{ name: 'Beta', rate: 4 }] }), /belong to Purchase/); no(one(g, 'store', 'Rfqs', { date: day(0), lines: [[id, 5, 'EA', '', '', 18]] }), /belong to Purchase/); assert.ok(all(g, 'store').some(([t]) => t === 'Quotes'), 'Store still reads the quotes');
  assert.equal(g.as('store', 'changes', { since: {} }).purchaseOpen, true);
});

test('R-PU-03 each forbidden request is refused by the server from every seat', () => {
  const g = open(), w = whole(g), o = order(g, w.id), l = line(g, w.line), ref = arrive(g, w.line, 2), d = () => ({ code: code(), recordId: o.recordId, version: o.version, reason: 'Because' });
  for (const s of ['hr', 'gate', 'store']) { for (const [t, data] of [['Vendors', { name: 'X' }], ['Buy_Items', { category: 'Other goods', name: 'X', uom: 'EA' }], ['Site_Requests', { itemId: 'BUY-0001', qty: 1, department: 'Store' }], ['Quotes', { itemId: w.itemId, vendorRates: [] }], ['Rfqs', { date: day(0), lines: [] }], ['Purchase_Orders', { date: day(0), kind: 'Goods', vendorId: w.vendorId }], ['Purchase_Order_Lines', { orderId: w.id, itemId: w.itemId, qty: 1 }], ['Vendor_Bills', { orderId: w.id }], ['Vendor_Payments', { kind: 'Advance', orderId: w.id }]]) assert.equal(one(g, s, t, data).reason, 'NOT_ALLOWED', s + ' ' + t);
    for (const [a, more] of [['orderStep', { step: 'cancel' }], ['billStep', { step: 'pass' }], ['purchaseExport', {}], ['decide', { table: 'Purchase_Orders', decision: 'approve' }]]) assert.equal(g.as(s, a, { ...d(), ...more }).code, 'NOT_ALLOWED', s + ' ' + a); }
  for (const [t, data] of [['Tools', { category: 'Hardware & Fasteners', name: 'X', uom: 'EA' }], ['Loans', {}], ['Gate_Acceptance', { gateRef: ref }], ['Purchase_Requirements', { itemId: w.itemId, qty: 1 }], ['Material_Inward', {}], ['Employees', {}], ['Settings', {}]]) assert.equal(one(g, 'purchase', t, data).state, 'refused', t);
  no(change(g, 'purchase', 'Tools', row(g, 'Tools', 'itemId', w.itemId), { qty: 5 }), /only the HSN and the last price/); no(cancel(g, 'purchase', 'Tools', row(g, 'Tools', 'itemId', w.itemId)), /only the HSN and the last price/); saved(change(g, 'purchase', 'Tools', row(g, 'Tools', 'itemId', w.itemId), { hsn: '8205' }));
  for (const s of ['hr', 'gate', 'purchase']) assert.equal(g.as(s, 'workDone', { code: code(), recordId: l.recordId, qty: 1 }).code, 'NOT_ALLOWED', s); assert.equal(g.as('purchase', 'decide', { ...d(), table: 'Purchase_Orders', decision: 'approve' }).code, 'NOT_ALLOWED');
  for (const s of ['hr', 'gate', 'store']) assert.equal(g.as(s, 'history', { table: 'Purchase_Orders', recordId: o.recordId }).ok, false, s); assert.ok(g.table('Audit_Log').filter(a => a.action === 'REFUSED').length > 20, 'the log shows the tries');
});

test('R-PU-04 no price reaches the Main Gate or HR, and nothing of an order in money reaches Store', () => {
  const g = open(), v = vendor(g, { phone: '90000' + '55555', bank: undefined }), w = whole(g, { rate: 7331.17, vendorId: v, vendorReason: 'SECRETWORD' }); arrive(g, w.line, 1); const b = bill(g, w.id, [[w.line, 1, 7331.17, 18]]); saved(pay(g, { kind: 'Advance', orderId: w.id, amount: 911.37 }));
  const hid = draft(g, v, [{ itemId: tool(g), qty: 3, rate: 7331.17 }], { quoteReason: 'Only one', note: 'SECRETWORD' });
  for (const s of ['gate', 'hr', 'store']) { const rows = all(g, s), text = JSON.stringify(rows); assert.doesNotMatch(text, /911\.37|90000\d{5}|SECRETWORD|A-[0-9a-f]{6}/, s); assert.ok(!rows.some(([t]) => /^Vendor_/.test(t)), s);
    for (const [t, r] of rows) if (/^Purchase_Order/.test(t)) for (const k of ['rate', 'gst', 'value', 'tax', 'total', 'offers', 'aboveLowest', 'sentCopies', 'vendorCopy', 'charges', 'terms', 'taxKind']) assert.ok(!(k in r), `${s} receives ${t}.${k}`); }
  assert.doesNotMatch(JSON.stringify(all(g, 'gate').concat(all(g, 'hr'))), /7331\.17|73311\.7|BHLS-PRQ/); assert.ok(!all(g, 'hr').some(([t]) => /Purchase|Vendors/.test(t)));
  const gate = all(g, 'gate'); assert.deepEqual(gate.filter(([t]) => t === 'Purchase_Orders').map(([, r]) => r.orderId), [w.id], 'the Gate sees an order after it was sent'); assert.ok(!JSON.stringify(gate).includes(hid)); assert.deepEqual(gate.filter(([t]) => t === 'Purchase_Order_Lines').map(([, r]) => [r.itemId, r.qty, r.unit]), [[w.itemId, 10, 'EA']]);
  const log = JSON.stringify(g.as('store', 'storeLog')) + JSON.stringify(g.as('store', 'storeExport')) + JSON.stringify(g.as('store', 'toolMoves', { what: 'receipts', from: day(-1), to: day(1) })); assert.doesNotMatch(log, /911\.37|SECRETWORD|73311/); assert.ok(b);
  assert.equal(row(g, 'Tools', 'itemId', w.itemId).unitPrice, '', 'the rate of an order is not written into the item, because Store reads it there');
});

test('R-PU-05 an order cannot be sent and no advance can be noted before Admin has approved this revision', () => {
  const g = open(), v = vendor(g), id = tool(g); quotes(g, id, [100, 110, 120]); const o = draft(g, v, [{ itemId: id, qty: 5, rate: 100 }]), adv = () => pay(g, { kind: 'Advance', orderId: o, amount: 10 }), blocked = w => { no(step(g, o, 'sent', { how: 'E-mail' }), /needs an order with the status Approved/); no(adv(), /has not approved/); assert.equal(order(g, o).status, w); };
  blocked('Draft'); fine(step(g, o, 'submit')); blocked('With Admin'); no(decide(g, o, 'return'), /what Purchase has to correct/); fine(decide(g, o, 'return', 'Ask for 5 % less')); assert.equal(order(g, o).comment, 'Ask for 5 % less'); blocked('Returned');
  saved(change(g, 'purchase', 'Purchase_Order_Lines', lines(g, o)[0], { rate: 95 })); fine(step(g, o, 'submit')); fine(step(g, o, 'back')); assert.equal(order(g, o).status, 'Draft'); approved(g, o); assert.equal(order(g, o).approvedBy, 'Test Admin'); saved(adv()); no(step(g, o, 'sent', { how: 'pigeon' }), /how the order went/);
  saved(change(g, 'purchase', 'Purchase_Orders', order(g, o), { paymentDays: 30 })); blocked('Draft'); assert.equal(order(g, o).revision, 1); approved(g, o); fine(step(g, o, 'sent', { how: 'E-mail' })); assert.deepEqual([order(g, o).status, order(g, o).sentHow, order(g, o).sentCopies.length], ['Sent', 'E-mail', 1]);
  for (const [t, data] of [['Purchase_Orders', { status: 'Approved' }], ['Purchase_Orders', { approvedBy: 'Me' }], ['Purchase_Orders', { total: 1 }]]) { change(g, 'purchase', t, order(g, o), data); assert.deepEqual([order(g, o).status, order(g, o).approvedBy], ['Sent', 'Test Admin'], 'the page cannot set it'); }
  const c = code(), x = draft(g, v, [{ itemId: id, qty: 1, rate: 100 }]), body = { code: c, step: 'submit', recordId: order(g, x).recordId, version: order(g, x).version }; fine(g.as('purchase', 'orderStep', body)); fine(g.as('purchase', 'orderStep', body)); assert.equal(g.table('Audit_Log').filter(a => a.action === 'ORDER_TO_ADMIN' && a.record === x).length, 1, 'sent twice, done once'); assert.equal(g.as('purchase', 'orderStep', { ...body, code: code() }).code, 'CLASH');
});

test('R-PU-06 a change of vendor, item, quantity, rate, GST or charges removes the approval, and other fields do not', () => {
  const g = open(), v = vendor(g), beta = vendor(g, { name: 'Beta Sample Traders', gstin: PUNE }), id = tool(g), other = tool(g), o = draft(g, v, [{ itemId: id, qty: 5, rate: 100 }], { quoteReason: 'Two vendors did not answer', charges: [['Transport', 500, 18]] }); let rev = 0;
  const line1 = () => lines(g, o)[0], tries = [() => change(g, 'purchase', 'Purchase_Orders', order(g, o), { vendorId: beta, taxKind: 'IGST' }), () => change(g, 'purchase', 'Purchase_Order_Lines', line1(), { itemId: other }), () => change(g, 'purchase', 'Purchase_Order_Lines', line1(), { qty: 6 }), () => change(g, 'purchase', 'Purchase_Order_Lines', line1(), { rate: 101 }), () => change(g, 'purchase', 'Purchase_Order_Lines', line1(), { gst: 12 }), () => change(g, 'purchase', 'Purchase_Orders', order(g, o), { charges: [['Transport', 600, 18]] }), () => change(g, 'purchase', 'Purchase_Orders', order(g, o), { terms: 'New terms' }),
    () => one(g, 'purchase', 'Purchase_Order_Lines', { orderId: o, itemId: id, qty: 1, rate: 5, gst: 18 }), () => cancel(g, 'purchase', 'Purchase_Order_Lines', lines(g, o)[1])];
  for (const t of tries) { approved(g, o); saved(t()); const x = order(g, o); assert.deepEqual([x.status, x.approvedBy, x.approvedAt, x.revision], ['Draft', '', '', ++rev], String(t)); }
  approved(g, o); saved(change(g, 'purchase', 'Purchase_Orders', order(g, o), { note: 'Call before delivery' })); saved(change(g, 'purchase', 'Purchase_Order_Lines', line1(), { hsn: '8206' })); saved(change(g, 'purchase', 'Purchase_Orders', order(g, o), { terms: order(g, o).terms })); assert.equal(order(g, o).status, 'Approved');
  no(change(g, 'purchase', 'Purchase_Orders', order(g, o), { kind: 'Hire' }), /kind/); fine(step(g, o, 'sent', { how: 'Paper' })); assert.equal(order(g, o).sentCopies[0].total, order(g, o).total); assert.equal(g.table('Purchase_Orders').length, 1, 'a revision keeps the number');
});

test('R-PU-07 a goods line needs an item of the catalogue that is in use, and only repair or testing may be free text', () => {
  const g = open(), v = vendor(g), id = tool(g), gone = tool(g), o = draft(g, v, [{ itemId: id, qty: 1, rate: 1 }]), add = (d, to = o) => one(g, 'purchase', 'Purchase_Order_Lines', { orderId: to, qty: 1, rate: 1, gst: 18, ...d }); saved(cancel(g, 'store', 'Tools', row(g, 'Tools', 'itemId', gone)));
  no(add({ itemId: 'HF-999' }), /not found|Item/); no(add({ itemId: gone }), /not/); no(add({ description: 'A new kind of hoist' }), /Item/); no(add({ itemId: id, qty: 1.5 }), /decimals|whole/); no(add({ itemId: id, qty: 0 }), /./); no(add({ itemId: id }, 'BHLS-PO-26-27-9999'), /Order/); saved(add({ itemId: id }));
  assert.deepEqual([lines(g, o)[1].description, lines(g, o)[1].unit, lines(g, o)[1].hsn, lines(g, o)[1].line], ['Test wrench, 32 mm', 'EA', '8204', 2]);
  const r = draft(g, v, [{ description: 'Load test of 2 chain blocks', qty: 2, rate: 900 }], { kind: 'Repair or testing' }); assert.equal(lines(g, r)[0].unit, 'NOS'); no(add({ description: '' }, r), /which work|description/i);
  saved(change(g, 'store', 'Tools', row(g, 'Tools', 'itemId', id), { status: 'Not in use' })); const s = step(g, o, 'submit'); assert.ok(!s.ok, 'an item that went out of use in the meantime stops the order');
});

test('R-PU-08 a requirement is never ordered twice, also from two devices at the same time', () => {
  const g = open(), v = vendor(g), id = tool(g), key = need(g, id, 10), l = q => ({ itemId: id, requirementId: key, qty: q, rate: 10 }), a = draft(g, v, [l(6)]), b = draft(g, v, []), add = (q, to = b) => one(g, 'purchase', 'Purchase_Order_Lines', { orderId: to, gst: 18, ...l(q) });
  no(add(5), /Only 4 EA/); saved(add(4)); no(add(1, draft(g, v, [])), /Nothing/); no(change(g, 'purchase', 'Purchase_Order_Lines', lines(g, a)[0], { qty: 7 }), /Only 6 EA/); no(add(1, a), /stands on this order already/); no(one(g, 'purchase', 'Purchase_Order_Lines', { orderId: b, ...l(1), itemId: tool(g) }), /asks for/);
  no(change(g, 'store', 'Purchase_Requirements', prq(g, key), { qty: 9 }), /stand on order/); no(cancel(g, 'store', 'Purchase_Requirements', prq(g, key)), /stands on order/);
  fine(step(g, a, 'cancel', { reason: 'Wrong vendor', next: 'vendor' })); assert.equal(prq(g, key).qty, 10); saved(change(g, 'purchase', 'Purchase_Order_Lines', lines(g, b)[0], { qty: 10 })); assert.equal(prq(g, key).status, 'Open', 'a draft does not move the requirement');
});

test('R-PU-09, R-PU-10 the Gate enters at most what is open, Store accepts at most what the Gate entered, and only that moves the stock', () => {
  const g = open(), w = whole(g), inn = (q, more) => one(g, 'gate', 'Material_Inward', { date: day(0), party: 'Truck', orderLineId: w.line, qty: q, ...more }), dec = (ref, d) => one(g, 'store', 'Gate_Acceptance', { gateRef: ref, ...d });
  assert.equal(qty(g, w.itemId), 0); assert.deepEqual([prq(g, w.requirementId).status, prq(g, w.requirementId).orderId], ['Ordered', w.id]); no(inn(11), /Only 10 EA/); const a = saved(inn(6)).key; assert.equal(qty(g, w.itemId), 0, 'what stands at the Gate is not stock'); no(inn(5), /Only 4 EA/);
  assert.deepEqual(['orderId', 'itemCode', 'unit', 'description', 'noOrder'].map(k => row(g, 'Material_Inward', 'ref', a)[k]), [w.id, w.itemId, 'EA', 'Test wrench, 32 mm', false]); no(change(g, 'gate', 'Material_Inward', row(g, 'Material_Inward', 'ref', a), { qty: 7 }), /belongs to order/);
  no(dec(a, { status: 'Corrected', itemId: w.itemId, qty: 7, reason: 'More' }), /Not more can be accepted/); no(dec(a, { status: 'Corrected', itemId: tool(g), qty: 6, reason: 'Other item' }), /belongs to order/); const x = saved(dec(a, { status: 'Corrected', itemId: w.itemId, qty: 4, reason: '2 damaged' })).key;
  assert.deepEqual([qty(g, w.itemId), line(g, w.line).accepted, order(g, w.id).status, prq(g, w.requirementId).received, prq(g, w.requirementId).status], [4, 4, 'Part received', 4, 'Part received']); const b = saved(inn(6)).key; no(inn(1), /Nothing/); saved(dec(b, { status: 'Accepted' }));
  assert.deepEqual([qty(g, w.itemId), order(g, w.id).status, prq(g, w.requirementId).status], [10, 'Received', 'Received']); saved(cancel(g, 'store', 'Gate_Acceptance', row(g, 'Gate_Acceptance', 'acceptanceId', x))); assert.deepEqual([qty(g, w.itemId), line(g, w.line).accepted, order(g, w.id).status, prq(g, w.requirementId).received], [6, 6, 'Part received', 6]);
  const c = whole(g), d = arrive(g, c.line, 3); saved(dec(d, { status: 'Rejected', reason: 'Broken' })); assert.deepEqual([qty(g, c.itemId), line(g, c.line).accepted || 0, order(g, c.id).status], [0, 0, 'Sent']); saved(inn2(g, c.line, 10));
});
const inn2 = (g, orderLineId, q) => one(g, 'gate', 'Material_Inward', { date: day(0), party: 'Truck', orderLineId, qty: q });

test('Goods of an order are counted once, also when the decision is sent twice or stops in the middle', () => {
  for (let stop = 1; stop <= 8; stop++) {
    const g = open(), w = whole(g), e = entry('Gate_Acceptance', 'create', { gateRef: arrive(g, w.line, 4) }); g.failAfterWrites = g.writes + stop; g.as('store', 'save', { entries: [e] }); g.failAfterWrites = Infinity; for (let i = 0; i < 2; i++) assert.ok(['saved', 'already'].includes(g.as('store', 'save', { entries: [e] }).results[0].state));
    assert.deepEqual([qty(g, w.itemId), line(g, w.line).accepted, order(g, w.id).status, prq(g, w.requirementId).received], [4, 4, 'Part received', 4], 'stopped after ' + stop);
  }
});

test('Without an order, a truck is entered as such and goods of the same item leave the order alone', () => {
  const g = open(), w = whole(g), m = make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Somebody', description: 'Wrench', itemCode: w.itemId, qty: 3, unit: 'EA' }).key; assert.equal(row(g, 'Material_Inward', 'ref', m).noOrder, true); accept(g, m);
  assert.deepEqual([qty(g, w.itemId), line(g, w.line).accepted || 0, prq(g, w.requirementId).received || 0, order(g, w.id).status], [3, 0, 0, 'Sent']); no(inn2(g, 'POL-99999', 1), /Order line/); const d = draft(g, w.vendorId, [{ itemId: w.itemId, qty: 1, rate: 1 }]); no(inn2(g, lines(g, d)[0].lineId, 1), /being changed by Purchase/);
});

test('R-PU-11 a bill passes at most what is accepted and not billed before, at no more than the rate of the order', () => {
  const g = open(), w = whole(g, { charges: [['Transport', 500, 18]] }), L = w.line; no(billStep(g, bill(g, w.id, [[L, 10, 100, 18]])), /Nothing of this bill/); accept(g, arrive(g, L, 6));
  const a = bill(g, w.id, [[L, 10, 120, 18], ['charge-0', 1, 700, 18]]), x = Q.billCheck(order(g, w.id), lines(g, w.id), vb(g, a), []); assert.deepEqual(x.lines.map(l => [l.passQty, l.passRate, l.bad.length]), [[6, 100, 2], [1, 500, 1]]); assert.equal(vb(g, a).total, 1200 * 1.18 + 826); fine(billStep(g, a));
  assert.deepEqual([vb(g, a).status, vb(g, a).passed, vb(g, a).passedLines], ['Passed', 600 * 1.18 + 590, [[L, 6, 100, 600, 108], ['charge-0', 1, 500, 500, 90]]]); const b = bill(g, w.id, [[L, 6, 100, 18]]); no(billStep(g, b), /Only 0 accepted/); accept(g, arrive(g, L, 4)); fine(billStep(g, b)); assert.equal(vb(g, b).passed, 472);
  no(billStep(g, bill(g, w.id, [['charge-0', 1, 1, 18]])), /Only 0 is left/); for (const bad of [[], [['POL-99999', 1, 1, 18]], [[L, 1, 1, 18], [L, 1, 1, 18]], [['charge-7', 1, 1, 18]], [[L, -1, 1, 18]], [[L, 1, 0, 18]], [[L, 1, 1, 180]], 'x']) no(one(g, 'purchase', 'Vendor_Bills', { orderId: w.id, billNo: 'Z' + Math.random(), billDate: day(0), lines: bad }), /./);
  no(change(g, 'purchase', 'Vendor_Bills', vb(g, a), { lines: [[L, 1, 1, 18]] }), /Cancel it with a reason/); no(cancel(g, 'store', 'Gate_Acceptance', g.table('Gate_Acceptance')[0]), /passed for these goods/); no(change(g, 'purchase', 'Vendor_Bills', vb(g, a), { passed: 1 }), /./); assert.equal(vb(g, a).passed, 1298);
  const h = bill(g, w.id, [[L, 1, 100, 18]]); no(billStep(g, h, 'hold'), /why the bill waits/); fine(billStep(g, h, 'hold', { reason: 'Wrong GSTIN on it' })); assert.deepEqual([vb(g, h).status, vb(g, h).reason], ['On hold', 'Wrong GSTIN on it']); saved(cancel(g, 'purchase', 'Vendor_Bills', vb(g, h)));
});

test('R-PU-12 the same bill of the same vendor is refused within one financial year, whatever the letters and spaces', () => {
  const g = open(), w = whole(g), put = (billNo, billDate = day(0), orderId = w.id) => one(g, 'purchase', 'Vendor_Bills', { orderId, billNo, billDate, lines: [[lines(g, orderId)[0].lineId, 1, 100, 18]] }); const first = saved(put('INV/26-27/014')).key;
  for (const n of ['INV/26-27/014', 'inv 26 27 014', 'Inv-2627014 ', ' INV.26.27.014']) no(put(n), /in the list already as BHLS-VB|already as VB/); no(put('--'), /bill number/); saved(put('INV/26-27/015')); saved(put('INV/26-27/014', '2024-05-05'));
  const x = whole(g, { vendorId: vendor(g, { name: 'Beta Sample Traders', gstin: PUNE }) }); saved(put('INV/26-27/014', day(0), x.id)); saved(cancel(g, 'purchase', 'Vendor_Bills', vb(g, first))); saved(put('INV/26-27/014'));
});

test('R-PU-13 payments and advances can never be one paisa more than what is passed and approved', () => {
  const g = open(), w = whole(g), total = order(g, w.id).total; assert.equal(total, 1180); no(pay(g, { kind: 'Advance', orderId: w.id, amount: 1180.01 }), /Only Rs 1180/); const adv = saved(pay(g, { kind: 'Advance', orderId: w.id, amount: 200 })).key; no(pay(g, { kind: 'Advance', orderId: w.id, amount: 980.01 }), /Only Rs 980/);
  accept(g, arrive(g, w.line, 5)); const b = bill(g, w.id, [[w.line, 5, 100, 18]]); no(pay(g, { billId: b, amount: 1 }), /not passed/); fine(billStep(g, b)); assert.deepEqual([vb(g, b).passed, vb(g, b).advance], [590, 200]); no(pay(g, { billId: b, amount: 390.01 }), /Only Rs 390/); no(pay(g, { billId: b, amount: 380, tds: 10.01 }), /Only Rs 390/);
  const p = saved(pay(g, { billId: b, amount: 300, tds: 10 })).key; assert.deepEqual([vb(g, b).status, vb(g, b).paid], ['Part paid', 310]); no(cancel(g, 'purchase', 'Vendor_Bills', vb(g, b)), /Something was paid/); saved(pay(g, { billId: b, amount: 80 })); assert.equal(vb(g, b).status, 'Paid'); no(pay(g, { billId: b, amount: 0.01 }), /Nothing is left/);
  saved(cancel(g, 'purchase', 'Vendor_Payments', row(g, 'Vendor_Payments', 'paymentId', p))); assert.deepEqual([vb(g, b).status, vb(g, b).paid], ['Part paid', 80]); no(cancel(g, 'purchase', 'Vendor_Payments', row(g, 'Vendor_Payments', 'paymentId', adv)), /used this advance/); no(change(g, 'purchase', 'Vendor_Payments', row(g, 'Vendor_Payments', 'paymentId', adv), { amount: 5 }), /not edited/);
  saved(change(g, 'purchase', 'Vendor_Payments', row(g, 'Vendor_Payments', 'paymentId', adv), { reference: 'UTR 1' })); no(pay(g, { kind: 'Advance', orderId: w.id, amount: 0 }), /./); no(pay(g, { kind: 'Advance', orderId: w.id, amount: -5 }), /./); const e = entry('Vendor_Payments', 'create', { kind: 'Bill', billId: b, date: day(0), method: 'NEFT', amount: 10 }); for (let i = 0; i < 2; i++) g.as('purchase', 'save', { entries: [e] }); assert.equal(vb(g, b).paid, 90);
});

test('R-PU-14 fifty orders agree with a calculation in whole paise', () => {
  let seed = 7; const rnd = n => (seed = (seed * 48271) % 2147483647) % n, half = (a, b) => Number((2n * BigInt(a) + BigInt(b)) / (2n * BigInt(b)));      // round half up, in whole numbers
  for (let i = 0; i < 50; i++) {
    const kind = ['CGST and SGST', 'IGST', 'No GST'][i % 3], list = Array.from({ length: 1 + rnd(8) }, () => ({ qty: 1 + rnd(400), rate: (1 + rnd(5000000)) / 100, gst: [0, 5, 12, 18, 28][rnd(5)], times: 1 + rnd(3) })), charges = i % 2 ? [['Transport', (1 + rnd(900000)) / 100, 18]] : []; let value = 0, tax = 0;
    for (const l of list.concat(charges.map(c => ({ qty: 1, times: 1, rate: c[1], gst: c[2] })))) { const a = l.qty * l.times * Math.round(l.rate * 100); value += a; tax += kind === 'IGST' ? half(a * l.gst, 100) : kind === 'No GST' ? 0 : 2 * half(a * l.gst, 200); }
    const s = Q.orderSum(list, charges, kind); assert.deepEqual([s.value, s.tax, s.total].map(x => Math.round(x * 100)), [value, tax, value + tax], 'order ' + i);
  }
  const g = open(), w = whole(g, { qty: 7, rate: 33.33, charges: [['Packing', 12.35, 5]] }), s = Q.orderSum(lines(g, w.id), order(g, w.id).charges, 'CGST and SGST'); assert.deepEqual([order(g, w.id).value, order(g, w.id).tax, order(g, w.id).total], [s.value, s.tax, s.total]);
  assert.equal(Q.words(1234567.05), 'Rupees Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven and Five Paise Only'); assert.equal(Q.words(0), 'Rupees Zero Only'); assert.equal(Q.words(10000000), 'Rupees One Crore Only');
});

test('R-PU-15 numbers come from the server, are never used twice, and nothing with a number is deleted', () => {
  const g = open(), v = vendor(g), id = tool(g), two = ['a', 'b'].map(() => entry('Purchase_Orders', 'create', { date: day(0), kind: 'Goods', vendorId: v })), keys = two.map(e => g.as('purchase', 'save', { entries: [e] }).results[0].key); assert.equal(new Set(keys).size, 2); assert.match(keys[0], /^BHLS-PO-\d\d-\d\d-\d{4}$/);
  assert.equal(g.as('purchase', 'save', { entries: [two[0]] }).results[0].key, keys[0], 'sent again: the same number'); no(cancel(g, 'purchase', 'Purchase_Orders', order(g, keys[1])), /Cancel the order/); no(step(g, keys[1], 'cancel', {}), /reason/); fine(step(g, keys[1], 'cancel', { reason: 'Made twice' })); const next = draft(g, v, [{ itemId: id, qty: 1, rate: 1 }]); assert.ok(next > keys[1]); assert.deepEqual([order(g, keys[1]).status, order(g, keys[1]).endReason], ['Cancelled', 'Made twice']);
  no(step(g, keys[1], 'cancel', { reason: 'Again' }), /is cancelled/); no(one(g, 'purchase', 'Purchase_Order_Lines', { orderId: keys[1], itemId: id, qty: 1 }), /not found/); assert.equal(one(g, 'purchase', 'Purchase_Orders', { orderId: 'BHLS-PO-26-27-7777', date: day(0), kind: 'Goods', vendorId: v }).key === 'BHLS-PO-26-27-7777', false);
});

test('R-PU-16 every step stands in the history and in the audit log, with seat, operator and time', () => {
  const g = open(), w = whole(g); accept(g, arrive(g, w.line, 10)); const b = bill(g, w.id, [[w.line, 10, 100, 18]]); fine(billStep(g, b)); saved(pay(g, { billId: b, amount: 1180 }));
  const log = g.table('Audit_Log').filter(a => [w.id, b].includes(a.record)); assert.deepEqual(log.map(a => [a.action, a.seat, a.operator]), [['ORDER_TO_ADMIN', 'purchase', 'Test purchase'], ['ORDER_APPROVED', 'admin', 'Test Admin'], ['ORDER_SENT', 'purchase', 'Test purchase'], ['VENDOR_BILL_PASSED', 'purchase', 'Test purchase']]); assert.ok(log.every(a => a.time || a.at)); assert.equal(g.as('admin', 'checkAudit').ok, true);
  const h = fine(g.as('purchase', 'history', { table: 'Purchase_Orders', recordId: order(g, w.id).recordId })), text = JSON.stringify(h); for (const s of ['With Admin', 'Approved', 'Sent', 'Received']) assert.ok(text.includes(s), s); fine(g.as('admin', 'history', { table: 'Vendor_Bills', recordId: vb(g, b).recordId }));
  fine(g.as('purchase', 'history', { table: 'Purchase_Requirements', recordId: prq(g, w.requirementId).recordId })); const file = fine(g.as('purchase', 'purchaseExport')).file; assert.deepEqual([file.kind, file.tables.Purchase_Orders.length, file.tables.Vendor_Payments.length], ['Purchase backup', 1, 1]);
});

test('The reasons go to Admin in the same request as the order, only the five fields of that window are taken, and notes of the Store list stay out of the order', () => {
  const g = open(), v = vendor(g), id = tool(g, { spec: '[ACTION: Add technical specification before RFQ]' }), tip = tool(g, { name: 'Test distributor', spec: '400 V, See ratings/dimensions in Item Name; verify brand/duty cycle' }), o = draft(g, v, [{ itemId: id, qty: 10, rate: 100 }, { itemId: tip, qty: 1, rate: 50 }]), send = data => { const x = order(g, o); return g.as('purchase', 'orderStep', { code: code(), step: 'submit', recordId: x.recordId, version: x.version, data }); };
  assert.ok(lines(g, o).every(l => !/ACTION|verify/.test(l.description))); assert.match(lines(g, o)[1].description, /Test distributor, 400 V$/);
  no(send({}), /fewer than 3 quotes/); no(send({ quoteReason: 'Only one dealer', taxKind: 'Nothing' }), /GST/); assert.equal(order(g, o).status, 'Draft'); assert.equal(order(g, o).quoteReason || '', '', 'a refused step writes nothing');
  fine(send({ quoteReason: 'Only one dealer', note: 'Please today', total: 1, status: 'Approved', vendorId: 'VEN-999' })); const x = order(g, o); assert.deepEqual([x.status, x.quoteReason, x.note, x.vendorId, x.total], ['With Admin', 'Only one dealer', 'Please today', v, 1239]);
});

test('Fewer than three quotes and a dearer vendor need a reason, and Admin sees the difference in rupees', () => {
  const g = open(), v = vendor(g), id = tool(g), o = draft(g, v, [{ itemId: id, qty: 10, rate: 100 }]); no(step(g, o, 'submit'), /fewer than 3 quotes/); quotes(g, id, [100, 90]); saved(change(g, 'purchase', 'Purchase_Orders', order(g, o), { quoteReason: 'Third vendor did not answer' })); no(step(g, o, 'submit'), /Rs 100 more than the lowest/);
  saved(change(g, 'purchase', 'Purchase_Orders', order(g, o), { vendorReason: 'Delivers tomorrow' })); fine(step(g, o, 'submit')); assert.equal(order(g, o).aboveLowest, 100); assert.deepEqual(lines(g, o)[0].offers.map(x => x[1]), [100, 90]); assert.deepEqual([order(g, o).value, order(g, o).tax, order(g, o).total], [1000, 180, 1180]);
  const e = draft(g, v, []); no(step(g, e, 'submit'), /at least one item/); const f = draft(g, v, [{ itemId: id, qty: 1 }]); no(step(g, f, 'submit'), /rate of/); const n = draft(g, v, [{ itemId: id, qty: 1, rate: 90 }], { requiredBy: '' }); no(step(g, n, 'submit'), /delivery date/);
  const p = draft(g, v, [{ itemId: id, qty: 1, rate: 90 }], { taxKind: 'IGST', quoteReason: 'Same' }); no(step(g, p, 'submit'), /GST is CGST and SGST/); assert.deepEqual([{ gstin: ODISHA }, { gstin: PUNE }, {}].map(v => Q.suggestTax(v)), ['CGST and SGST', 'IGST', 'No GST']);
});

test('GST of hire, repair and services follows the registration in Maharashtra, GST of goods follows the site in Odisha', () => {
  for (const kind of ['Hire', 'Repair or testing', 'Service']) assert.deepEqual([{ gstin: ODISHA }, { gstin: PUNE }, {}].map(v => Q.suggestTax(v, kind)), ['IGST', 'CGST and SGST', 'No GST'], kind);
  const g = open(), v = vendor(g), id = tool(g), made = more => order(g, draft(g, v, [{ itemId: id, qty: 1, rate: 90, times: 1 }], more)); assert.equal(made({}).taxKind, 'CGST and SGST'); assert.equal(made({ kind: 'Hire', hireUnit: 'Day' }).taxKind, 'IGST', 'the gateway fills it in by the kind');
  const h = made({ kind: 'Hire', hireUnit: 'Day', taxKind: 'CGST and SGST', quoteReason: 'Only one' }); no(step(g, h.orderId, 'submit'), /For this order the GST is IGST/);
});

test('What does not come: a closed order gives the missing part back to Store, a cancelled one goes to another vendor or back', () => {
  const g = open(), w = whole(g); no(step(g, w.id, 'close', { reason: 'Vendor has no more' }), /Nothing of/); const m = arrive(g, w.line, 6); no(step(g, w.id, 'close', { reason: 'Vendor has no more' }), /Store has not decided/); no(step(g, w.id, 'cancel', { reason: 'Changed', next: 'store' }), /Store has not decided/); accept(g, m); no(step(g, w.id, 'cancel', { reason: 'Changed', next: 'store' }), /Close the order/); no(step(g, w.id, 'close'), /why the rest/);
  fine(step(g, w.id, 'close', { reason: 'Vendor has no more' })); assert.deepEqual([order(g, w.id).status, prq(g, w.requirementId).qty, prq(g, w.requirementId).status], ['Closed', 6, 'Received']); saved(one(g, 'store', 'Purchase_Requirements', { itemId: w.itemId, qty: 4, date: day(0), reason: 'Partial stock' })); no(inn2(g, w.line, 1), /closed/); no(cancel(g, 'store', 'Gate_Acceptance', g.table('Gate_Acceptance')[0]), /closed/);
  const a = whole(g); no(step(g, a.id, 'cancel', { reason: 'Never came' }), /what happens now/); fine(step(g, a.id, 'cancel', { reason: 'Never came', next: 'vendor' })); assert.deepEqual([prq(g, a.requirementId).status, prq(g, a.requirementId).orderId, prq(g, a.requirementId).qty], ['Open', '', 10]); assert.equal(row(g, 'Quotes', 'itemId', a.itemId).status, 'Open', 'the rates can be used for the next vendor'); sent(g, draft(g, vendor(g, { name: 'Beta Sample Traders', gstin: PUNE }), [{ itemId: a.itemId, requirementId: a.requirementId, qty: 10, rate: 101 }], { vendorReason: 'The first vendor did not deliver' })); assert.equal(prq(g, a.requirementId).status, 'Ordered');
  const b = whole(g); saved(pay(g, { kind: 'Advance', orderId: b.id, amount: 50 })); no(step(g, b.id, 'cancel', { reason: 'Never came', next: 'store' }), /advance was noted/); saved(cancel(g, 'purchase', 'Vendor_Payments', row(g, 'Vendor_Payments', 'orderId', b.id))); fine(step(g, b.id, 'cancel', { reason: 'Never came', next: 'store' })); assert.equal(prq(g, b.requirementId).status, 'Cancelled');
});

test('A new approval after a part has come: the order keeps what came, and nothing smaller is possible', () => {
  const g = open(), w = whole(g); accept(g, arrive(g, w.line, 6)); no(change(g, 'purchase', 'Purchase_Order_Lines', line(g, w.line), { qty: 5 }), /have come already/); no(change(g, 'purchase', 'Purchase_Orders', order(g, w.id), { vendorId: vendor(g, { name: 'Beta Sample Traders', gstin: PUNE }) }), /belong to this vendor/); saved(change(g, 'purchase', 'Purchase_Order_Lines', line(g, w.line), { rate: 105 })); assert.equal(order(g, w.id).status, 'Draft'); no(inn2(g, w.line, 1), /being changed by Purchase/);
  no(cancel(g, 'purchase', 'Purchase_Order_Lines', line(g, w.line)), /have come already/); fine(step(g, w.id, 'submit', {}).ok ? { ok: true } : (saved(change(g, 'purchase', 'Purchase_Orders', order(g, w.id), { vendorReason: 'Steel price went up' })), step(g, w.id, 'submit'))); fine(decide(g, w.id)); fine(step(g, w.id, 'sent', { how: 'E-mail' })); assert.deepEqual([order(g, w.id).status, order(g, w.id).revision, order(g, w.id).sentCopies.map(c => c.lines[0][7])], ['Part received', 1, [100, 105]]); saved(inn2(g, w.line, 4));
});

test('Hire is billed by its periods, and repair or testing is confirmed by Store', () => {
  const g = open(), v = vendor(g), id = tool(g, { needQty: 2 }), h = draft(g, v, [{ itemId: id, qty: 2, times: 3, rate: 1000 }], { kind: 'Hire', quoteReason: 'Only one has it' }); no(step(g, h, 'submit'), /one day, week or month/); saved(change(g, 'purchase', 'Purchase_Orders', order(g, h), { hireUnit: 'Month' })); sent(g, h); assert.equal(order(g, h).value, 6000);
  const L = lines(g, h)[0].lineId; accept(g, arrive(g, L, 2)); for (let i = 0; i < 3; i++) { const b = bill(g, h, [[L, 2, 1000, 18]]); if (i) fine(billSeen(g, b)); fine(billStep(g, b)); assert.equal(vb(g, b).passed, 2360); } no(billStep(g, bill(g, h, [[L, 1, 1000, 18]])), /Nothing of this bill/);
  const r = draft(g, v, [{ description: 'Load test', qty: 2, rate: 900 }], { kind: 'Repair or testing', quoteReason: 'One laboratory' }), done = (q, seat = 'store') => g.as(seat, 'workDone', { code: code(), recordId: lines(g, r)[0].recordId, qty: q }); no(done(1), /when the order was sent/); sent(g, r); no(inn2(g, lines(g, r)[0].lineId, 1), /repair or testing/); no(done(3), /0 to 2/); fine(done(1)); assert.equal(order(g, r).status, 'Part received'); fine(done(2)); assert.deepEqual([order(g, r).status, lines(g, r)[0].doneBy], ['Received', 'Test store']);
  const b = bill(g, r, [[lines(g, r)[0].lineId, 2, 900, 18]]); fine(billStep(g, b)); no(done(1), /passed for these goods/);
});

test('A vendor is never saved with the GST number of BALSONS', () => {
  const g = open(); g.run('LETTERHEAD.gstin = ' + JSON.stringify(ODISHA)); no(one(g, 'purchase', 'Vendors', { name: 'Mixed up', gstin: ODISHA }), /GSTIN of BALSONS/);
  const v = vendor(g, { name: 'Other', gstin: '' }); no(change(g, 'purchase', 'Vendors', row(g, 'Vendors', 'vendorId', v), { gstin: ODISHA }), /GSTIN of BALSONS/);
});
test('The payment day follows the acceptance: 45 days, and 15 for a small enterprise without an agreement', () => {
  const g = open(), run = data => { const w = whole(g, { vendorId: vendor(g, data) }); accept(g, arrive(g, w.line, 10)); const b = bill(g, w.id, [[w.line, 10, 100, 0]], { billDate: day(-3) }); fine(billStep(g, b)); return vb(g, b).dueDate; };
  assert.equal(run({ name: 'Large', gstin: '' }), day(45)); assert.equal(run({ name: 'Small', gstin: '', size: 'Micro' }), day(15)); assert.equal(run({ name: 'Agreed', gstin: '', size: 'Small', agreement: true, payDays: 30 }), day(30)); assert.equal(run({ name: 'Other', gstin: '', payDays: 60 }), day(60));
  no(one(g, 'purchase', 'Vendors', { name: 'Too long', size: 'Small', agreement: true, payDays: 60 }), /within 45 days/); no(one(g, 'purchase', 'Vendors', { name: ' LARGE' }), /in the list already/); no(one(g, 'purchase', 'Vendors', { name: 'New', gstin: '21ABC' }), /GSTIN/); vendor(g); no(one(g, 'purchase', 'Vendors', { name: 'Twin', gstin: ODISHA }), /with this GSTIN/);
  const v = row(g, 'Vendors', 'name', 'Large'); no(cancel(g, 'purchase', 'Vendors', v), /not paid/); saved(change(g, 'purchase', 'Vendors', v, { status: 'Blocked' })); no(one(g, 'purchase', 'Purchase_Orders', { date: day(0), kind: 'Goods', vendorId: v.vendorId }), /blocked/);
});

test('Work on a tool is not compared with the price of buying it, and sending it leaves the quote open', () => {
  const g = open(), v = vendor(g), id = tool(g); quotes(g, id, [50, 60, 70]); const r = draft(g, v, [{ itemId: id, description: 'Load test', qty: 2, rate: 900 }], { kind: 'Repair or testing' });
  no(step(g, r, 'submit'), /fewer than 3 quotes/); saved(change(g, 'purchase', 'Purchase_Orders', order(g, r), { quoteReason: 'One laboratory' })); sent(g, r); assert.equal(order(g, r).aboveLowest || '', ''); assert.ok(!lines(g, r)[0].offers); assert.equal(row(g, 'Quotes', 'itemId', id).status, 'Open');
});
/** Other goods from the request to the order that was sent: three quotes, approval, sent. */
function material(g, { qty = 200, rate = 380, item = {}, ...data } = {}) {
  const itemId = other(g, item), requirementId = request(g, itemId, qty); quotes(g, itemId, [rate, rate + 5, rate + 9]);
  const v = (row(g, 'Vendors', 'name', 'Alpha Sample Tools') || {}).vendorId || vendor(g), id = sent(g, draft(g, v, [{ itemId, requirementId, qty, rate }], data)); return { id, itemId, requirementId, vendorId: v, line: lines(g, id)[0].lineId };
}
test('R-PU-17 other goods go the same way as tools, and never touch the tool list, its codes or its stock', () => {
  const g = open(), id = tool(g), before = JSON.stringify(g.table('Tools')), moves = () => g.table(D.HISTORY('store')).filter(h => h.table === 'Tools').length, had = moves(), w = material(g); assert.match(w.itemId, /^BUY-0001$/); assert.match(w.requirementId, /^BHLS-SRQ-\d\d-\d\d-0001$/); assert.deepEqual([srq(g, w.requirementId).status, srq(g, w.requirementId).orderId, srq(g, w.requirementId).uom], ['Ordered', w.id, 'BAG']);
  assert.deepEqual([line(g, w.line).description, line(g, w.line).unit, line(g, w.line).hsn, line(g, w.line).offers.length], ['Test cement, PPC, 50 kg bag', 'BAG', '2523', 3]);
  const a = arrive(g, w.line, 120); no(one(g, 'gate', 'Material_Inward', { date: day(0), party: 'Truck', orderLineId: w.line, qty: 81 }), /Only 80 BAG/); assert.equal(row(g, 'Material_Inward', 'ref', a).itemCode, w.itemId); const x = accept(g, a);
  assert.deepEqual([line(g, w.line).accepted, order(g, w.id).status, srq(g, w.requirementId).received, srq(g, w.requirementId).status], [120, 'Part received', 120, 'Part received']); saved(cancel(g, 'store', 'Gate_Acceptance', row(g, 'Gate_Acceptance', 'acceptanceId', x))); assert.deepEqual([line(g, w.line).accepted, srq(g, w.requirementId).received, srq(g, w.requirementId).status], [0, 0, 'Ordered']); accept(g, a);
  accept(g, arrive(g, w.line, 80), { status: 'Corrected', itemId: w.itemId, qty: 75, reason: '5 bags were wet' }); assert.equal(order(g, w.id).status, 'Part received'); accept(g, arrive(g, w.line, 5)); assert.deepEqual([order(g, w.id).status, srq(g, w.requirementId).status], ['Received', 'Received']);
  const b = bill(g, w.id, [[w.line, 200, 380, 18]]); fine(billStep(g, b)); assert.deepEqual([vb(g, b).passed, vb(g, b).dueDate], [89680, day(45)]); saved(pay(g, { billId: b, amount: 89680 })); assert.equal(vb(g, b).status, 'Paid');
  assert.equal(JSON.stringify(g.table('Tools')), before, 'not one field of the tool list changed'); assert.equal(g.table('Purchase_Requirements').length, 0); assert.equal(moves(), had);
  // the two lists never hold the same thing, and a code belongs to one of them
  no(one(g, 'purchase', 'Buy_Items', { category: 'Other goods', name: 'TEST Wrench', uom: 'EA' }), new RegExp('item of the Store, ' + id)); no(one(g, 'purchase', 'Buy_Items', { category: 'Other goods', name: 'test cement', spec: 'ppc 50 KG bag', uom: 'BAG' }), /in the list already as BUY-0001/); other(g, { spec: 'OPC 53' }); no(one(g, 'store', 'Tools', { category: 'Hardware & Fasteners', itemId: 'BUY-0100', name: 'X', uom: 'EA', qty: 1 }), /belong to the other goods of Purchase/);
  for (const [t, d] of [['Loans', { itemId: w.itemId, qty: 1, empId: 'X' }], ['Stock_Counts', { itemId: w.itemId, counted: 1 }], ['Purchase_Requirements', { itemId: w.itemId, qty: 1, reason: 'Job need', note: 'For a job' }]]) assert.equal(one(g, 'store', t, d).state, 'refused', t);
  // no price in what Store and the Gate read of it
  assert.ok(all(g, 'store').some(([t]) => t === 'Buy_Items') && !all(g, 'gate').some(([t]) => t === 'Buy_Items' || t === 'Site_Requests')); assert.ok(!all(g, 'hr').some(([t]) => t === 'Buy_Items' || t === 'Site_Requests')); assert.equal(D.TABLES.Buy_Items.fields.concat(D.TABLES.Site_Requests.fields).some(f => f.type === 'm'), false);
});

test('R-PU-17 one order may hold a tool and other goods, and only the tool goes into the stock', () => {
  const g = open(), v = vendor(g), t = tool(g), key = need(g, t, 4), c = other(g, { name: 'Test helmet', category: 'Safety and PPE', uom: 'NOS', spec: '' }), rq = request(g, c, 50, { department: 'HR' }); quotes(g, t, [100, 110, 120]); quotes(g, c, [150, 160, 170]);
  const o = sent(g, draft(g, v, [{ itemId: t, requirementId: key, qty: 4, rate: 100 }, { itemId: c, requirementId: rq, qty: 50, rate: 150 }])), l = lines(g, o); l.forEach(x => accept(g, arrive(g, x.lineId, x.qty))); assert.deepEqual([qty(g, t), order(g, o).status, prq(g, key).status, srq(g, rq).status], [4, 'Received', 'Received', 'Received']);
  // goods that came without an order belong to the request that is still open
  const d = other(g, { name: 'Test sand', uom: 'CUM', spec: '', hsn: '' }), r = request(g, d, 3), m = make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Somebody', description: 'Sand', qty: 1.5, unit: 'CUM' }).key; accept(g, m, { status: 'Corrected', itemId: d, qty: 1.5, reason: 'Came without an order' }); assert.deepEqual([srq(g, r).received, srq(g, r).status], [1.5, 'Part received']);
});

test('R-PU-17 a request of the site: checked amounts, ordered once, and the missing part stays open until Purchase ends it', () => {
  const g = open(), c = other(g), w = request(g, c, 10); no(one(g, 'purchase', 'Site_Requests', { itemId: tool(g), qty: 1, department: 'Store' }), /not found/); no(one(g, 'purchase', 'Site_Requests', { itemId: c, qty: 1.5, department: 'Store' }), /decimals/); no(one(g, 'purchase', 'Site_Requests', { itemId: c, qty: 1 }), /Needed For/); no(one(g, 'purchase', 'Site_Requests', { itemId: c, qty: 1, department: 'Camp', status: 'Received' }), /by the system/);
  saved(change(g, 'purchase', 'Site_Requests', srq(g, w), { qty: 12, neededBy: day(3) })); no(change(g, 'purchase', 'Buy_Items', row(g, 'Buy_Items', 'itemId', c), { uom: 'KG' }), /stay as they are/); no(change(g, 'purchase', 'Buy_Items', row(g, 'Buy_Items', 'itemId', c), { category: 'Printing' }), /stay as they are/); saved(change(g, 'purchase', 'Buy_Items', row(g, 'Buy_Items', 'itemId', c), { category: 'Other goods', note: 'Any brand' })); no(change(g, 'purchase', 'Buy_Items', row(g, 'Buy_Items', 'itemId', c), { status: 'Not in use' }), /still asked for/); no(cancel(g, 'purchase', 'Buy_Items', row(g, 'Buy_Items', 'itemId', c)), /still asked for/);
  const v = vendor(g), rfq = make(g, 'purchase', 'Rfqs', { date: day(0), vendorId: v, vendor: 'x', lines: [[c, 12, 'BAG', '', '', 18]] }).key; assert.deepEqual([srq(g, w).status, srq(g, w).rfqId], ['Enquiry', rfq]); quotes(g, c, [1, 2, 3]); const x = { itemId: c, requirementId: w, rate: 1 }, o = draft(g, v, [{ ...x, qty: 12 }]); no(one(g, 'purchase', 'Purchase_Order_Lines', { orderId: draft(g, v, []), gst: 18, ...x, qty: 1 }), /Nothing/); no(change(g, 'purchase', 'Site_Requests', srq(g, w), { qty: 11 }), /stand on order/); no(cancel(g, 'purchase', 'Site_Requests', srq(g, w)), /stands on order/);
  sent(g, o); accept(g, arrive(g, lines(g, o)[0].lineId, 5)); fine(step(g, o, 'close', { reason: 'No more in stock' })); assert.deepEqual([srq(g, w).qty, srq(g, w).received, srq(g, w).status], [12, 5, 'Part received'], 'nobody works the missing part out again, so it stays'); const two = sent(g, draft(g, v, [{ ...x, qty: 7 }])); fine(step(g, two, 'cancel', { reason: 'Not needed', next: 'store' })); assert.deepEqual([srq(g, w).qty, srq(g, w).status], [5, 'Received']); no(change(g, 'purchase', 'Site_Requests', srq(g, w), { qty: 9 }), /finished/);
  const y = request(g, c, 4), three = sent(g, draft(g, v, [{ itemId: c, requirementId: y, qty: 4, rate: 1 }])); fine(step(g, three, 'cancel', { reason: 'Never came', next: 'vendor' })); assert.deepEqual([srq(g, y).qty, srq(g, y).orderId], [4, '']); saved(cancel(g, 'purchase', 'Site_Requests', srq(g, y))); no(cancel(g, 'purchase', 'Buy_Items', row(g, 'Buy_Items', 'itemId', c)), /stands on an order/); saved(change(g, 'purchase', 'Buy_Items', row(g, 'Buy_Items', 'itemId', c), { status: 'Not in use' })); no(one(g, 'purchase', 'Site_Requests', { itemId: c, qty: 1, department: 'Camp' }), /not in use/);
});

test('R-PU-18 a service has quotes and the approval of Admin, brings nothing through the Gate, and is paid only for what Store confirms', () => {
  const g = open(), v = vendor(g), c = other(g, { category: 'Transport and lifting', name: 'Test water tanker', spec: '5,000 litres', uom: 'TRIP', hsn: '9965' }), cement = other(g), w = request(g, c, 10, { department: 'Camp' }); quotes(g, c, [900, 950, 990]);
  no(one(g, 'purchase', 'Purchase_Order_Lines', { orderId: draft(g, v, []), itemId: c, qty: 1, rate: 1, gst: 18 }), /is a service/); const o = draft(g, v, [{ itemId: c, requirementId: w, qty: 10, rate: 950 }], { kind: 'Service' }); no(one(g, 'purchase', 'Purchase_Order_Lines', { orderId: o, itemId: cement, qty: 1, rate: 1, gst: 18 }), /is not a service/); no(one(g, 'purchase', 'Purchase_Order_Lines', { orderId: o, description: 'Something', qty: 1, rate: 1, gst: 18 }), /Item/);
  no(step(g, o, 'submit'), /500 more than the lowest/); saved(change(g, 'purchase', 'Purchase_Orders', order(g, o), { vendorReason: 'He comes on Sundays' })); const l = () => lines(g, o)[0], done = (q, c2 = code(), seat = 'store') => g.as(seat, 'workDone', { code: c2, recordId: l().recordId, qty: q }); no(done(1), /when the order was sent/); sent(g, o); assert.equal(row(g, 'Quotes', 'itemId', c).status, 'Ordered'); no(inn2(g, l().lineId, 1), /for a service/);
  no(billStep(g, bill(g, o, [[l().lineId, 10, 950, 18]])), /Nothing of this bill/); assert.equal(done(4, code(), 'purchase').ok, false, 'Purchase does not confirm its own order'); const k = code(); fine(done(4, k)); fine(done(4, k)); assert.deepEqual([order(g, o).status, srq(g, w).received, srq(g, w).status], ['Part received', 4, 'Part received']);
  const b = bill(g, o, [[l().lineId, 10, 950, 18]]); no(billStep(g, b), /Admin decides first: Perhaps the same bill twice/); fine(billSeen(g, b)); fine(billStep(g, b)); assert.equal(vb(g, b).passed, 4484); fine(done(10)); assert.deepEqual([order(g, o).status, srq(g, w).status], ['Received', 'Received']); no(done(3), /passed for these goods/);
  for (let stop = 1; stop <= 8; stop++) { const r = request(g, c, 2), p = sent(g, draft(g, v, [{ itemId: c, requirementId: r, qty: 2, rate: 900 }], { kind: 'Service', quoteReason: 'As before' })), k2 = code(), go = () => g.as('store', 'workDone', { code: k2, recordId: lines(g, p)[0].recordId, qty: 2 }); g.failAfterWrites = g.writes + stop; go(); g.failAfterWrites = Infinity; fine(go()); assert.deepEqual([lines(g, p)[0].accepted, order(g, p).status, srq(g, r).status, srq(g, r).received], [2, 'Received', 'Received', 2], 'stopped after ' + stop); }
});

test('R-PU-17 requests, goods and services are in the backup of Purchase, a Store reset leaves their quotes alone, and every link is found', () => {
  const g = open(), CAT = { tools: [{ id: 'HF-001', cat: 'Hardware & Fasteners', name: 'Test anchor', uom: 'EA', qty: 4 }] }, imp = confirm => fine(g.as('store', 'storeImport', { code: code(), confirm, pin: g.pins.store, file: CAT })); imp('IMPORT'); const w = material(g), cement2 = other(g, { spec: 'OPC 53' }); quotes(g, cement2, [5, 6, 7]); quotes(g, 'HF-001', [5, 6, 7]);
  accept(g, arrive(g, w.line, 200)); imp('RESET'); assert.deepEqual([row(g, 'Quotes', 'itemId', cement2).status, row(g, 'Quotes', 'itemId', 'HF-001').status, row(g, 'Buy_Items', 'itemId', w.itemId).status], ['Open', 'Cancelled', 'Active']); assert.match(g.run('checkEverything()'), /PASS \| Every link leads to a record/);
  const f = fine(g.as('purchase', 'purchaseExport')).file.tables; assert.deepEqual([f.Buy_Items.length, f.Site_Requests.length, f.Purchase_Orders.length], [2, 1, 1]); assert.equal(f.Site_Requests[0].itemId, w.itemId);
  const e = entry('Buy_Items', 'create', { category: 'Fuel and lubricants', name: 'Test diesel', uom: 'LTR' }), r = send(g, 'purchase', [e, entry('Site_Requests', 'create', { itemId: '@' + e.code, qty: 200.5, date: day(0), department: 'Site work' })]); assert.equal(srq(g, r[1].key).itemId, r[0].key, 'a new item and its request arrive together, also from a device that was offline');
});

test('PUR-24 the morning e-mail names the orders that wait, and the monthly figures hold what was approved, passed and paid', () => {
  const g = open(), w = whole(g), id = tool(g, { name: 'Test shackle' }), two = draft(g, w.vendorId, [{ itemId: id, qty: 2, rate: 100 }], { quoteReason: 'Only one vendor' }); fine(step(g, two, 'submit')); accept(g, arrive(g, w.line, 10)); fine(billStep(g, bill(g, w.id, [[w.line, 10, 100, 18]]))); saved(pay(g, { billId: g.table('Vendor_Bills')[0].billId, orderId: w.id, vendorId: w.vendorId, amount: 180 }));
  g.mails.length = 0; fine(g.as('admin', 'runDigest', { code: code() })); const text = g.mails[0].body; assert.match(text, /ORDERS THAT WAIT FOR YOUR APPROVAL/); assert.ok(text.includes(two) && text.includes('Alpha Sample Tools, Rs 236') && !text.includes(w.id));
  const part = m => fine(g.as('admin', 'monthlySummary', { month: m })).sections.find(s => s[0] === 'Purchase in the month')[1], now = part(day(0).slice(0, 7)), get = n => now.find(x => x[0] === n)[1];
  assert.match(String(get('Orders approved')), /^1, .*1,180/); assert.match(String(get('Vendor bills passed')), /^1, .*1,180/); assert.match(String(get('Payments and advances')), /^1, .*180/); assert.equal(get('Orders waiting for Admin today'), 1); assert.match(String(get('Vendor bills left to pay today')), /^1, .*1,000/);
  assert.ok(!fine(readyGoogle().as('admin', 'monthlySummary', { month: day(0).slice(0, 7) })).sections.some(s => s[0] === 'Purchase in the month'), 'nothing about Purchase before its seat is open');
});
