/* Steps of a purchase for the tests, from the need to the goods. Every vendor, price and item here is invented. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { code } from './google-emulator.mjs';
import { day, entry, send, make } from './known-dates.mjs';

const C = createRequire(import.meta.url)('../shared/checks.js');
/** An invented GSTIN of a state, with its correct last character. */
export const gstin = (state, middle = 'ABCDE' + '1234' + 'F') => [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(x => state + middle + '1Z' + x).find(C.gstinOk);
export const ODISHA = gstin('21'), PUNE = gstin('27'), ALPHA = { name: 'Alpha Sample Tools', gstin: ODISHA, phone: '90000' + '00003', email: 'alpha@example.com', address: 'Sample Market 1' };
export const row = (g, table, key, value) => g.table(table).find(r => r[key] === value), order = (g, id) => row(g, 'Purchase_Orders', 'orderId', id), lines = (g, id) => g.table('Purchase_Order_Lines').filter(l => l.orderId === id && l.status !== 'Cancelled');
/** Sends one change of a record, with the version that is on the server now. */
export const change = (g, seat, table, rec, data, more = {}) => { const r = g.as(seat, 'save', { entries: [entry(table, more.operation || 'update', data, { recordId: rec.recordId, base: rec.version, ...more, operation: more.operation || 'update' })] }); assert.ok(r.ok, r.error); return r.results[0]; };
export const cancel = (g, seat, table, rec, reason = 'Entered by mistake') => change(g, seat, table, rec, {}, { operation: 'cancel', reason });
export const tool = (g, data = {}) => make(g, 'store', 'Tools', { category: 'Hardware & Fasteners', name: 'Test wrench', spec: '32 mm', uom: 'EA', qty: 0, needQty: 10, hsn: '8204', ...data }).key;
export const need = (g, itemId, qty, data = {}) => make(g, 'store', 'Purchase_Requirements', { itemId, qty, date: day(0), neededBy: day(9), reason: 'Zero stock', ...data }).key;
/** Goods or a service outside the Store list, and a request for it. */
export const other = (g, data = {}) => make(g, 'purchase', 'Buy_Items', { category: 'Construction material', name: 'Test cement', spec: 'PPC, 50 kg bag', uom: 'BAG', hsn: '2523', ...data }).key;
export const request = (g, itemId, qty, data = {}) => make(g, 'purchase', 'Site_Requests', { itemId, qty, date: day(0), neededBy: day(9), department: 'Site work', person: 'A. Sample', ...data }).key;
export const vendor = (g, data = {}) => make(g, 'purchase', 'Vendors', { ...ALPHA, ...data }).key;
/** Three quotes for one item: the first vendor at the given rate, and two others above it. */
export const quotes = (g, itemId, rates) => make(g, 'purchase', 'Quotes', { itemId, vendorRates: rates.map((rate, i) => ({ name: ['Alpha Sample Tools', 'Beta Sample Traders', 'Gamma Sample Store'][i], rate, date: day(0) })) }).key;
/** A draft with its lines. items: [{ itemId, qty, rate, … }] */
export function draft(g, vendorId, items, data = {}) {
  const o = entry('Purchase_Orders', 'create', { date: day(0), kind: 'Goods', vendorId, requiredBy: day(9), ...data });
  return send(g, 'purchase', [o].concat(items.map(l => entry('Purchase_Order_Lines', 'create', { orderId: '@' + o.code, gst: 18, ...l }))))[0].key;
}
export const step = (g, id, name, more = {}, seat = 'purchase') => { const o = order(g, id); return g.as(seat, 'orderStep', { code: code(), step: name, recordId: o.recordId, version: o.version, ...more }); };
export const decide = (g, id, decision = 'approve', comment = '', seat = 'admin') => { const o = order(g, id); return g.as(seat, 'decide', { code: code(), table: 'Purchase_Orders', recordId: o.recordId, version: o.version, decision, comment }); };
export const fine = r => { assert.ok(r.ok, r.error); return r; };
export const approved = (g, id) => { fine(step(g, id, 'submit')); fine(decide(g, id)); return id; };
export const sent = (g, id) => { approved(g, id); fine(step(g, id, 'sent', { how: 'WhatsApp' })); return id; };
/** An order for one item with its requirement, three quotes and its vendor, sent to the vendor. */
export function whole(g, { qty = 10, rate = 100, days, vendorId, item = {}, ...data } = {}) {
  const itemId = tool(g, { needQty: qty, ...item }), requirementId = need(g, itemId, qty); quotes(g, itemId, [rate, rate + 1, rate + 2]);
  const v = vendorId || (row(g, 'Vendors', 'name', ALPHA.name) || {}).vendorId || vendor(g), id = sent(g, draft(g, v, [{ itemId, requirementId, qty, rate }], data));
  return { id, itemId, requirementId, vendorId: v, line: lines(g, id)[0].lineId };
}
export const arrive = (g, lineId, qty, more = {}) => make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Truck of the vendor', orderLineId: lineId, qty, ...more }).key;
export const accept = (g, gateRef, data = {}) => make(g, 'store', 'Gate_Acceptance', { gateRef, ...data }).key;
export const bill = (g, orderId, list, more = {}) => make(g, 'purchase', 'Vendor_Bills', { orderId, billNo: 'A-' + code().slice(0, 6), billDate: day(0), lines: list, ...more }).key;
/** Findings that Purchase itself may decide (no picture, billed too much) are decided here with a reason, unless the test asks for { strict: true }. */
export const billStep = (g, id, name = 'pass', more = {}, seat = 'purchase') => {
  const { strict, ...rest } = more, b = row(g, 'Vendor_Bills', 'billId', id), ask = x => g.as(seat, 'billStep', { code: code(), step: name, recordId: b.recordId, version: b.version, ...rest, ...x }), r = ask({});
  return strict || r.code !== 'FINDINGS' || r.findings.some(f => f.level === 'critical') ? r : ask({ decisions: r.findings.map(f => [f.key, 'Seen in the test']) });
};
/** Admin decides about the critical findings of a bill. Then Purchase passes it. */
export const billSeen = (g, id, reason = 'Admin has compared the papers') => { const r = billStep(g, id, 'pass', { strict: true }); assert.equal(r.code, 'FINDINGS', r.error); return billStep(g, id, 'review', { decisions: r.findings.filter(f => f.level === 'critical').map(f => [f.key, reason]) }, 'admin'); };
export { day, entry, send, make };
