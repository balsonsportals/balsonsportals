/* One date of every watched kind on both sides of every limit, for the tests of the Expiry Radar. Everything here is invented. */
import assert from 'node:assert/strict';
import { code } from './google-emulator.mjs';

const PDF = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 test').toString('base64');
export const day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10), now = () => new Date().toISOString();
export const entry = (table, operation, data, more = {}) => ({ code: code(), table, operation, data, at: now(), ...more });
export const send = (g, seat, list) => { const out = []; for (let i = 0; i < list.length; i += 25) { const r = g.as(seat, 'save', { entries: list.slice(i, i + 25) }); assert.ok(r.ok, r.error); out.push(...r.results); } out.forEach(r => assert.equal(r.state, 'saved', r.error)); return out; };
export const make = (g, seat, table, data) => send(g, seat, [entry(table, 'create', data)])[0];
export const upload = (g, seat, more) => { const r = g.as(seat, 'upload', { code: code(), at: now(), file: PDF, ...more }); assert.ok(r.ok, r.error); return r; };

/* Every kind of watched date, on both sides of every limit. */
export const DAYS = [-40, -1, 0, 7, 8, 15, 16, 30, 31];
export function knownDates(g) {
  const cons = DAYS.map(n => ({ n, c: entry('Contractors', 'create', { agency: 'Agency ' + n, licenceExpiry: day(n), insuranceExpiry: day(n), status: 'Active' }) })), people = DAYS.map(n => ({ n, c: entry('Employees', 'create', { category: 'Monthly', name: 'Worker ' + n }) }));
  send(g, 'hr', cons.map(x => x.c).concat(people.map(x => x.c), people.flatMap(x => ['Police', 'Medical', 'Safety', 'Trade'].map(type => entry('Compliance', 'create', { empId: '@' + x.c.code, type, status: 'Verified', expiry: day(x.n) }))), cons.map(x => entry('Work_Orders', 'create', { contractorId: '@' + x.c.code, number: 'WO ' + x.n, start: day(-60), end: day(x.n) }))));
  send(g, 'store', DAYS.flatMap((n, i) => [entry('Tools', 'create', { itemId: 'LR-90' + i, category: 'Lifting & Rigging Equipment', name: 'Hoist ' + n, uom: 'EA', qty: 9, certRequired: true, certDueDate: day(n) }), entry('Tools', 'create', { itemId: 'MT-90' + i, category: 'Measuring & Testing Instruments', name: 'Gauge ' + n, uom: 'EA', qty: 9, certRequired: true, certDueDate: day(n) })]).concat(entry('Tools', 'create', { itemId: 'HF-900', category: 'Hardware & Fasteners', name: 'Wrench', uom: 'EA', qty: 99 })));
  g.clock = -50 * 86400000; for (const s of ['store', 'gate']) assert.ok(g.signIn(s).ok);      // lent and sent out 50 days ago: a new return date cannot lie in the past
  send(g, 'store', DAYS.flatMap(n => [entry('Loans', 'create', { itemId: 'HF-900', empId: 'BHLS-OR-D-001', qty: 1, due: day(n) }), entry('Tool_Passes', 'create', { itemId: 'HF-900', qty: 1, issuedTo: 'Party ' + n, due: day(n) })]));
  send(g, 'gate', DAYS.flatMap(n => [entry('Material_Inward', 'create', { date: day(-50), party: 'Vendor', description: 'Sling ' + n, qty: 1, unit: 'EA', tpiDue: day(n) }), entry('Challans', 'create', { date: day(-50), type: 'Returnable', vehicle: 'OD02ZT4455', expectedBack: day(n) })]));
  if (g.seats.purchase) buys(g);
  g.clock = 0; for (const s of Object.keys(g.seats)) assert.ok(g.signIn(s).ok);
  DAYS.forEach(n => upload(g, 'admin', { department: 'admin', folder: 'policy', title: 'Policy ' + n, category: 'Other', expiry: day(n) }));
}
/* Two orders for each day: one that has not come yet, and one whose bill must be paid on that day. */
function buys(g) {
  for (const s of ['admin', 'purchase']) assert.ok(g.signIn(s).ok);
  const vendorId = make(g, 'purchase', 'Vendors', { name: 'Sample Traders' }).key, all = t => g.table(t), step = (seat, action, table, key, more) => { const r = all(table).find(x => Object.values(x).includes(key)), a = g.as(seat, action, { code: code(), recordId: r.recordId, version: r.version, ...more }); assert.ok(a.ok, a.error); };
  const list = DAYS.flatMap(n => [day(n), ''].map(late => ({ n, late, o: entry('Purchase_Orders', 'create', { date: day(-50), kind: 'Goods', vendorId, requiredBy: late || day(-50), paymentDays: 50 + n, quoteReason: 'Only one vendor' }) })));
  const keys = send(g, 'purchase', list.flatMap(x => [x.o, entry('Purchase_Order_Lines', 'create', { orderId: '@' + x.o.code, itemId: 'HF-900', qty: 1, rate: 100 + x.n, gst: 0 })])).filter((r, i) => i % 2 === 0).map(r => r.key);
  list.forEach((x, i) => {
    const id = keys[i]; step('purchase', 'orderStep', 'Purchase_Orders', x.o.code, { step: 'submit' }); step('admin', 'decide', 'Purchase_Orders', x.o.code, { table: 'Purchase_Orders', decision: 'approve' }); step('purchase', 'orderStep', 'Purchase_Orders', x.o.code, { step: 'sent', how: 'Paper' }); if (x.late) return;
    const line = all('Purchase_Order_Lines').find(l => l.orderId === id).lineId; make(g, 'store', 'Gate_Acceptance', { gateRef: make(g, 'gate', 'Material_Inward', { date: day(-50), party: 'Vendor', orderLineId: line, qty: 1 }).key });
    const bill = entry('Vendor_Bills', 'create', { orderId: id, billNo: 'V-' + i, billDate: day(-50), lines: [[line, 1, 100 + x.n, 0]], file: 'sample-file-of-a-bill' }); send(g, 'purchase', [bill]); step('purchase', 'billStep', 'Vendor_Bills', bill.code, { step: 'pass' });
  });
}
