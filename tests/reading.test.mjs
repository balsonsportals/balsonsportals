/* Bills of vendors: reading a paper, and orders that are made after the purchase. With the Google stand-in. Every vendor, number and price here is invented. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';
import { row, order, lines, change, cancel, tool, vendor, step, decide, fine, whole, arrive, accept, bill, billStep, day, entry, PUNE } from './purchase-data.mjs';

const require = createRequire(import.meta.url), Q = require('../shared/purchase.js');
const open = () => readyGoogle({ purchase: true }), JPEG = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 224, 1, 2, 3]).toString('base64'), vb = (g, id) => row(g, 'Vendor_Bills', 'billId', id);
const no = (r, re) => { assert.ok(r.ok === false || r.state === 'refused', 'it was accepted'); assert.match(r.error, re); return r; }, saved = r => { assert.equal(r.state, 'saved', r.error); return r; };
const ITEMS = [{ name: 'Sample ring spanner 30 mm', hsn: '8204', qty: 3, unit: 'NOS', rate: 266.4, gst: 18 }, { name: 'Sample hammer 450 g', hsn: '8205', qty: 2, unit: 'PCS', rate: 99.99, gst: 18 }];
const paper = (vendorId, more = {}) => ({ vendorId, kind: 'Goods', billNo: 'SMP/12/26-27', billDate: day(-20), paper: 'Tax invoice', taxKind: 'CGST and SGST', total: 1179, lines: ITEMS, note: '', paid: true, came: true, ...more });
const after = (g, data, c = code(), seat = 'purchase') => g.as(seat, 'boughtBefore', { code: c, data });
const pay = (g, data) => g.as('purchase', 'save', { entries: [entry('Vendor_Payments', 'create', { kind: 'Bill', date: day(0), method: 'UPI', ...data })] }).results[0];

test('A photo is read by Google, the document is deleted at once, and its text never stands in a log', () => {
  const g = open(), secret = 'Sample Traders 27 lines of a bill, ₹ 1,250.00 – ' + 'one more line '.repeat(400) + 'THE END', before = Object.keys(g.files).length; g.readingOn(() => secret); assert.equal(fine(g.as('purchase', 'readPaper', { file: JPEG })).text, secret, 'the whole text, not only the first 1,000 letters'); assert.equal(Object.keys(g.files).length, before, 'the document is gone');
  for (const [text, how] of [[null, ''], [secret, 'no permission']]) { g.readingOn(() => text, how); assert.equal(no(g.as('purchase', 'readPaper', { file: JPEG }), /could not read this photo/).code, 'NO_READING'); assert.equal(Object.keys(g.files).length, before); }
  assert.doesNotMatch(g.logs.join('\n') + JSON.stringify(g.table('Audit_Log')), /Sample Traders|text of the paper/);
  for (const s of ['hr', 'gate', 'store']) assert.equal(g.as(s, 'readPaper', { file: JPEG }).code, 'NOT_ALLOWED', s); assert.equal(g.locked, false);
  for (const file of ['', 'data:image/png;base64,iVBORw0KGgo=', 'data:image/jpeg;base64,AAAA', 'data:image/jpeg;base64,' + 'A'.repeat(4e6)]) no(g.as('purchase', 'readPaper', { file }), /JPG of at most 2 MB/);
});
test('Without the Google service the portal says so, and the bill can be typed', () => {
  const g = open(); assert.equal(no(g.as('purchase', 'readPaper', { file: JPEG }), /not switched on/).code, 'NO_READING'); assert.match(g.run('tryReading()'), /does not work yet/); g.readingOn(() => 'BALSONS 2027', 'no permission'); assert.match(g.run('tryReading()'), /does not work yet/); g.readingOn(() => ''); assert.match(g.run('tryReading()'), /gave back no words/); g.readingOn(() => 'BALSONS 2027'); assert.match(g.run('tryReading()'), /works/);
  no(readyGoogle().as('admin', 'readPaper', { file: JPEG }), /not open yet/);
});

test('Goods that were bought before: order, items and bill in one step, then Admin, and nothing else moves', () => {
  const g = open(), v = vendor(g, { gstin: PUNE }), id = tool(g), c = code(), stock = JSON.stringify(g.table('Tools')), data = paper(v, { lines: [{ ...ITEMS[0], itemId: id }, ITEMS[1]] }), r = fine(after(g, data, c)), again = fine(after(g, data, c));
  assert.deepEqual([again.key, again.bill, g.table('Purchase_Orders').length, g.table('Purchase_Order_Lines').length, g.table('Vendor_Bills').length], [r.key, r.bill, 1, 2, 1], 'sent twice, done once');
  let o = order(g, r.key), b = vb(g, r.bill); assert.deepEqual([o.status, o.date, o.after, o.sentAt, o.value, o.tax, o.total], ['With Admin', day(0), { billNo: 'SMP/12/26-27', billDate: day(-20) }, '', 999.18, 179.86, 1179.04], 'the order has the day on which it was made');
  assert.deepEqual([b.status, b.total, b.round, b.paidBefore, b.paper], ['To check', 1179, -0.04, true, 'Tax invoice']); assert.deepEqual(lines(g, r.key).map(l => [l.description, l.itemId, l.unit, l.rate, l.accepted]), [['Sample ring spanner 30 mm', id, 'NOS', 266.4, 0], ['Sample hammer 450 g', '', 'PCS', 99.99, 0]]);
  no(billStep(g, r.bill), /Admin has not approved/); no(step(g, r.key, 'sent', { how: 'E-mail' }), /needs an order with the status Approved/); no(pay(g, { billId: r.bill, amount: 5 }), /not passed/);
  fine(decide(g, r.key)); o = order(g, r.key); b = vb(g, r.bill); assert.deepEqual([o.status, o.sentAt, o.approvedBy], ['Received', '', 'Test Admin']); assert.deepEqual(lines(g, r.key).map(l => l.accepted), [3, 2]); assert.deepEqual([b.status, b.passed, b.dueDate, Q.paidUnnoted(b)], ['Passed', 1179, Q.addDays(day(-20), 45), true]);
  assert.equal(JSON.stringify(g.table('Tools')), stock, 'the stock stays as it is'); for (const t of ['Material_Inward', 'Gate_Acceptance', 'Purchase_Requirements', 'Site_Requests', 'Quotes']) assert.equal(g.table(t).length, 0, t); assert.ok(!JSON.stringify(g.as('gate', 'changes', { since: {} })).includes(r.key), 'the Gate does not wait for it');
  assert.equal(Q.spentOn(o), day(-20)); saved(pay(g, { billId: r.bill, amount: 1179, method: 'QR', date: day(-19) })); assert.equal(vb(g, r.bill).status, 'Paid'); assert.ok(g.table('Audit_Log').some(a => a.action === 'ORDER_AFTER_PURCHASE'));
  assert.doesNotMatch(JSON.stringify(g.as('store', 'changes', { since: {} })), /266\.4|1179/, 'Store sees no price');
});
test('An old purchase is refused when its sums are wrong, when it is in the list already, and when nobody confirms that it came', () => {
  const g = open(), v = vendor(g), bad = (more, re) => no(after(g, paper(v, more)), re);
  bad({ total: 1190 }, /come to Rs 1179.04 with GST, but the paper says Rs 1190/); bad({ total: '' }, /total that stands on the paper/); bad({ came: false }, /have come/); bad({ billDate: day(2) }, /future/); bad({ billNo: ' / ' }, /bill number/); bad({ paper: 'Letter' }, /must be one of/); bad({ paper: '' }, /kind of the paper/);
  bad({ lines: [] }, /1 to 150/); bad({ lines: [{ ...ITEMS[0], name: '' }] }, /Item 1: Description is needed/); bad({ lines: [ITEMS[0], { ...ITEMS[1], qty: 0 }] }, /Item 2: Quantity/); bad({ lines: [{ ...ITEMS[0], qty: 1.5 }] }, /decimals only/); bad({ lines: [{ ...ITEMS[0], gst: '' }] }, /enter the GST/); bad({ lines: [{ ...ITEMS[0], itemId: 'BHLS-X' }] }, /was not found/); bad({ vendorId: 'VEN-999' }, /was not found/); bad({ taxKind: 'VAT' }, /kind of GST/);
  assert.equal(g.table('Purchase_Orders').length + g.table('Purchase_Order_Lines').length + g.table('Vendor_Bills').length, 0, 'nothing is left behind'); fine(after(g, paper(v))); bad({ billNo: 'smp 12 2627' }, /in the list already/);
  for (const s of ['hr', 'gate', 'store']) assert.equal(after(g, paper(v, { billNo: '2' }), code(), s).code, 'NOT_ALLOWED', s);
});
test('An interrupted entry is finished by the same request', () => {
  for (let n = 1; n < 12; n++) { const g = open(), v = vendor(g), c = code(); g.failAfterWrites = g.writes + n; let r = null; try { r = after(g, paper(v), c); } catch (e) { r = null; } g.failAfterWrites = Infinity; const x = fine(after(g, paper(v), c)); assert.deepEqual([g.table('Purchase_Orders').length, g.table('Purchase_Order_Lines').length, g.table('Vendor_Bills').length], [1, 2, 1], 'stopped after ' + n); fine(decide(g, x.key)); assert.equal(vb(g, x.bill).status, 'Passed'); }
});
test('Admin returns it, Purchase corrects it, and it can be taken back as long as nothing is paid', () => {
  const g = open(), v = vendor(g), r = fine(after(g, paper(v))); fine(decide(g, r.key, 'return', 'The hammer was cheaper')); saved(change(g, 'purchase', 'Purchase_Order_Lines', lines(g, r.key)[1], { rate: 90 })); no(step(g, r.key, 'submit'), /come to Rs 1155.46 with GST, but the paper says Rs 1179/); no(change(g, 'purchase', 'Vendor_Bills', vb(g, r.bill), { lines: [] }), /corrected on its order/); no(cancel(g, 'purchase', 'Vendor_Bills', vb(g, r.bill)), /belong together/); no(change(g, 'purchase', 'Purchase_Orders', order(g, r.key), { vendorId: vendor(g, { name: 'Other Sample Traders', gstin: PUNE }) }), /belongs to this vendor/);
  fine(step(g, r.key, 'submit', { data: { total: 1155, billNo: 'SMP/13', billDate: day(-21) } })); assert.deepEqual([vb(g, r.bill).total, vb(g, r.bill).round, vb(g, r.bill).lines[1][2], order(g, r.key).after], [1155, -0.46, 90, { billNo: 'SMP/13', billDate: day(-21) }]);
  fine(decide(g, r.key)); assert.equal(vb(g, r.bill).passed, 1155); const p = saved(pay(g, { billId: r.bill, amount: 1155 })); no(step(g, r.key, 'cancel', { reason: 'Typed twice' }), /payment is noted/);
  saved(cancel(g, 'purchase', 'Vendor_Payments', row(g, 'Vendor_Payments', 'paymentId', p.key))); fine(step(g, r.key, 'cancel', { reason: 'Typed twice' })); assert.deepEqual([order(g, r.key).status, vb(g, r.bill).status], ['Cancelled', 'Cancelled']); fine(after(g, paper(v)));
});
test('A quotation counts as the bill when the goods were bought, and keeps the mark that the tax invoice is missing', () => {
  const g = open(), v = vendor(g), r = fine(after(g, paper(v, { paper: 'Quotation' }))); fine(decide(g, r.key)); assert.ok(Q.noTaxInvoice(vb(g, r.bill))); saved(change(g, 'purchase', 'Vendor_Bills', vb(g, r.bill), { paper: 'Tax invoice' })); assert.equal(Q.noTaxInvoice(vb(g, r.bill)), false);
});
test('A bill of 120 items is one order, and nobody can make such an order in the ordinary way', () => {
  const g = open(), v = vendor(g), list = Array.from({ length: 120 }, (x, i) => ({ name: 'Sample tool ' + (i + 1), hsn: '82041110', qty: 2, unit: 'NOS', rate: 444 * 0.6, gst: 18 })), sum = Q.orderSum(list, [], 'CGST and SGST'), r = fine(after(g, paper(v, { lines: list, total: Math.round(sum.total) }))); fine(decide(g, r.key)); assert.equal(vb(g, r.bill).status, 'Passed'); assert.equal(vb(g, r.bill).passed, Math.round(sum.total)); assert.equal(lines(g, r.key).length, 120);
  no(g.as('purchase', 'save', { entries: [entry('Purchase_Orders', 'create', { date: day(0), kind: 'Goods', vendorId: v, after: { billNo: '1', billDate: day(-1) } })] }).results[0], /filled by the system/);
});

test('The round-off of an ordinary bill is paid only with the whole bill, and it can never hide a difference', () => {
  const g = open(), w = whole(g, { qty: 10, rate: 33.33 }); accept(g, arrive(g, w.line, 10)); const x = Q.orderSum(lines(g, w.id), [], order(g, w.id).taxKind).total, b = bill(g, w.id, [[w.line, 10, 33.33, 18]], { round: Q.paiseSum(Math.round(x), -x) }); fine(billStep(g, b)); assert.equal(vb(g, b).passed, Math.round(x));
  const o = whole(g, { qty: 10, rate: 50 }); accept(g, arrive(g, o.line, 6)); const e = () => g.as('purchase', 'save', { entries: [entry('Vendor_Bills', 'create', { orderId: o.id, billNo: 'R1', billDate: day(0), round: 60, lines: [[o.line, 10, 50, 18]] })] }).results[0]; no(e(), /away from its lines/); const c = bill(g, o.id, [[o.line, 10, 50, 18]], { round: 0.5 }); fine(billStep(g, c)); assert.equal(vb(g, c).passed, 354);
});
test('Reference, day and way of a payment can be typed later, the amount cannot be changed', () => {
  const g = open(), v = vendor(g), r = fine(after(g, paper(v))); fine(decide(g, r.key)); const p = saved(pay(g, { billId: r.bill, amount: 1000 })), rec = () => row(g, 'Vendor_Payments', 'paymentId', p.key);
  saved(change(g, 'purchase', 'Vendor_Payments', rec(), { reference: 'SAMPLE-REF-1', method: 'NEFT', date: day(-18) })); assert.deepEqual([rec().reference, rec().method, rec().date], ['SAMPLE-REF-1', 'NEFT', day(-18)]); no(change(g, 'purchase', 'Vendor_Payments', rec(), { amount: 900 }), /amount of a payment is not edited/); assert.equal(vb(g, r.bill).status, 'Part paid');
});

test('The check of the audit log looks twice before it says that something is wrong', () => {
  const g = open(); assert.equal(fine(g.as('admin', 'checkAudit', {})).intact, true); const total = g.table('Audit_Log').length;
  // a row is written between reading the head and reading the rows
  g.run("var look = auditLook_, first = true; auditLook_ = function (b) { const r = look(b); if (first) { first = false; return { intact: false, rows: r.rows, brokenAt: 3, next: null }; } return r; };"); assert.equal(fine(g.as('admin', 'checkAudit', {})).intact, true); g.run('auditLook_ = look;');
  const s = g.sheet('admin', 'Audit_Log'), at = 3; const cells = s.cells[at]; const i = cells.findIndex((x, k) => k > 0 && typeof x === 'string' && x.length > 3 && s.cells[0][k] === 'Operator'); cells[i] = 'Somebody else'; const r = fine(g.as('admin', 'checkAudit', {})); assert.deepEqual([r.intact, r.brokenAt], [false, at]); assert.ok(total > 3);
});
