/* Reading a bill of a vendor: shared/invoice.js with the texts that Google makes of a photo. Every firm, number and price here is invented. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { gstin } from './purchase-data.mjs';
import { signedCode } from './paper-data.mjs';

const I = createRequire(import.meta.url)('../shared/invoice.js'), US = gstin('27', 'SMPLE' + '1234' + 'K'), ALPHA = gstin('27'), BETA = gstin('21', 'SMPLB' + '4821' + 'M');
const read = (texts, more = {}) => I.read({ ours: [US], vendors: [], today: '2026-12-27', texts: [].concat(texts), ...more }), got = r => r.items.map(x => [x.name, x.qty, x.unit, x.rate, x.disc, x.amount, x.gst]), head = r => [r.gstin.v, r.buyer.v, r.billNo.v, r.billDate.v, r.amount.v, r.tax.v, r.total.v];
const MOBILE = '98765' + ' 43210', MAIL = 'Sales' + '@Example.com';                       // joined here, so that the release check does not take them for real ones
const TOP = (no, day, by = ALPHA, title = 'TAX INVOICE') => `${title}\nALPHA SAMPLE TOOLS\nSample Market Road, Pune 411037\nGSTIN: ${by}\nMob: ${MOBILE} E-Mail: ${MAIL}\nInvoice No: ${no}\nDate: ${day}\nBill To\nSAMPLE HEAVY LIFT\nGSTIN: ${US}\n`;
/** The table as Google often writes it: one cell on each line. */
const ROWS = 'SN\nDescription of Goods\nHSN\nQty\nRate\nAmount\n1\nSample Hammer 450 G\n82052000\n2 NOS\n100.00\n200.00\n2\nSample Rope 12 MM\n56074900\n10 MTR\n25.50\n255.00\n', END = 'Taxable Value\n455.00\nCGST 9 %\n40.95\nSGST 9 %\n40.95\nRound Off\n0.10\nGrand Total\n537.00\nRupees Five Hundred Thirty Seven Only\n';

test('The head, the sums and every item are read, and the round-off is found', () => {
  const r = read(TOP('AST/26-27/118', '05-Oct-2026') + ROWS + END); assert.deepEqual(head(r), [ALPHA, US, 'AST/26-27/118', '2026-10-05', 455, 81.9, 537]); assert.deepEqual([r.kind, r.rate, r.total.is, r.paper, r.whole], ['CGST and SGST', 18, 'sure', 'Tax invoice', true]);
  assert.deepEqual(got(r), [['Sample Hammer 450 G', 2, 'NOS', 100, 0, 200, 18], ['Sample Rope 12 MM', 10, 'MTR', 25.5, 0, 255, 18]]); assert.deepEqual(r.items.map(x => x.hsn), ['82052000', '56074900']); assert.deepEqual(I.contact(r, ['98765' + ' 00000']), { email: MAIL.toLowerCase(), phone: '98765' + '43210' }); assert.equal(I.contact(r, [MOBILE + ' ' + MAIL]).phone, '');
});
test('A discount of each line is taken off, whether it stands as a percentage or as a plain figure', () => {
  for (const d of [['40 %', '10 %'], ['40.00', '10.00']]) {
    const r = read(TOP('77', '01/10/2026') + `S.No\nItem Name\nHSN\nQty\nRate\nDisc %\nAmount\n1\nSample Spanner 30 MM\n82041110\n3 NOS\n444.00\n${d[0]}\n799.20\n2\nSample Chisel 12 IN\n82055990\n4 NOS\n150.00\n${d[1]}\n540.00\nTaxable Value\n1,339.20\nIGST 18 %\n241.06\nRound Off\n-0.26\nGrand Total\n1,580.00\n`);
    assert.deepEqual(got(r).map(x => x.slice(1, 6)), [[3, 'NOS', 444, 40, 799.2], [4, 'NOS', 150, 10, 540]], d[0]); assert.deepEqual([r.kind, r.total.v, r.whole], ['IGST', 1580, true]);
  }
});
test('Quantities that are written like money, freight below the items, and a sum of quantities that is no item', () => {
  const r = read(TOP('INV-9', '20/12/2026') + '#\nItem & Description\nHSN/SAC\nQty\nRate\nAmount\n1\nSample Cement\n2523\n120.00\n385.00\n46,200.00\n2\nSample Wire\n7217\n50.00\n82.50\n4,125.00\nFreight Charges\n675.00\nSub Total\n51,000.00\nCGST 9 %\n4,590.00\nSGST 9 %\n4,590.00\nTotal\n60,180.00\n');
  assert.equal(r.whole, true); assert.deepEqual(got(r).map(x => x.slice(1, 6)), [[120, '', 385, 0, 46200], [50, '', 82.5, 0, 4125], [1, 'NOS', 675, 0, 675]]); assert.match(r.items[2].name, /Freight/);
  const t = read(TOP('INV-10', '20/12/2026') + 'Sl\nDescription of Goods\nQuantity\nRate\nAmount\n1\nSample Block 5 Ton\n2.00 NOS\n14,750.00\n29,500.00\n2\nSample Shackle 12 Ton\n10.00 NOS\n1,050.00\n10,500.00\nPacking and Forwarding\n1,500.00\nTotal\n12.00\nNOS\nTaxable Value\n41,500.00\nIGST 18%\n7,470.00\nGrand Total\n48,970.00\n'); assert.equal(t.whole, true); assert.deepEqual(got(t).map(x => [x[1], x[3], x[5]]), [[2, 14750, 29500], [10, 1050, 10500], [1, 1500, 1500]]);
});
test('Nothing is guessed: a paper that cannot be read stays empty, and figures that do not fit are not called sure', () => {
  const none = read('some words\nand no figures'); assert.deepEqual(head(none), ['', '', '', '', '', '', '']); assert.deepEqual(none.items, []); assert.deepEqual(read([]).items, []);
  const r = read(TOP('5', '2-10-26') + ROWS + END.replace('537.00', '587.00').replace('Thirty Seven', 'Nine')); assert.notEqual(r.total.is, 'sure'); assert.equal(read(TOP('5', '31/02/2026') + ROWS + END).billDate.v, '', 'a day that does not exist');
  assert.equal(read(TOP('5', '2-10-26').replace(ALPHA, ALPHA.slice(0, 14) + (ALPHA[14] === 'A' ? 'B' : 'A')) + ROWS).gstin.v, '', 'a GSTIN with a wrong last character');
});
test('The GST QR code goes before the printed text, a difference is said, and any other code is left alone', () => {
  const c = signedCode({ gstin: ALPHA, buyer: US, billNo: 'AST/118', day: '05/10/2026', total: 537, items: 2 }), text = TOP('AST/II8', '05-Oct-2026') + ROWS + END, r = read(text, { codes: ['upi://pay?pa=sample@bank&am=1', c] }); assert.deepEqual([r.code, r.billNo, r.total, r.clash], [true, { v: 'AST/118', is: 'sure' }, { v: 537, is: 'sure' }, '']); assert.equal(r.items.length, 2, 'the items come from the text, because the code holds none');
  assert.match(read(text, { codes: [signedCode({ gstin: ALPHA, buyer: US, billNo: 'AST/118', day: '05/10/2026', total: 500, items: 2 })] }).clash, /QR code says Rs 500, but the paper says Rs 537/); assert.deepEqual(head(read([''], { codes: [c] })), [ALPHA, US, 'AST/118', '2026-10-05', '', '', 537]);
  for (const x of ['upi://pay?pa=sample@bank', 'a.b.c', '', c.slice(0, 40), signedCode({ gstin: 'X', billNo: '1', day: '01/01/2026', total: 5 })]) assert.equal(I.fromCode(x), null);
});
test('Several pages: the totals stand on the last one, pages in the wrong order are put right, and a missing or foreign page is named', () => {
  const one = TOP('M/9', '05-Oct-2026') + ROWS + 'Page 1 of 2\n', two = TOP('M/9', '05-Oct-2026') + 'SN\nDescription of Goods\nHSN\nQty\nRate\nAmount\n3\nSample File 10 IN\n82031000\n5 NOS\n90.00\n450.00\nTaxable Value\n905.00\nCGST 9 %\n81.45\nSGST 9 %\n81.45\nRound Off\n0.10\nGrand Total\n1,068.00\nPage 2 of 2\n', other = TOP('Z/1', '06-Oct-2026') + ROWS + END;
  for (const l of [[one, two], [two, one]]) { const r = read(l); assert.equal(r.whole, true); assert.deepEqual(r.items.map(x => [x.name, x.amount]), [['Sample Hammer 450 G', 200], ['Sample Rope 12 MM', 255], ['Sample File 10 IN', 450]]); assert.equal(r.total.v, 1068); assert.deepEqual(r.pages.missing, []); }
  assert.deepEqual(read([one]).pages.missing, [2]); assert.deepEqual(read([one, two, two]).pages.twice, [2]); assert.deepEqual(read([one, two, other]).pages.strange, [{ at: 2, no: 'Z/1' }]); assert.equal(read([one, two, other]).items.length, 3);
  assert.deepEqual(I.group([two, other, one].map(text => ({ text }))), [[0, 2], [1]]); assert.deepEqual(I.group([]), []); assert.deepEqual(I.group([one, '', two, ''].map(text => ({ text }))), [[0, 2], [1], [3]], 'a page of which nothing was read stands alone');
});
test('A quotation, a bill without GST and a paper that is made out to somebody else', () => {
  assert.equal(read(TOP('Q-1', '05-Oct-2026', ALPHA, 'QUOTATION') + ROWS + END).paper, 'Quotation'); assert.equal(read(TOP('Q-1', '05-Oct-2026', BETA) + ROWS + END).gstin.v, BETA);
  assert.equal(read(TOP('Q-1', '05-Oct-2026', ALPHA, 'Proforma Invoice') + ROWS + END).paper, 'Proforma invoice'); assert.equal(read(TOP('Q-1', '05-Oct-2026', ALPHA, 'BILL OF SUPPLY') + ROWS + END).paper, 'Bill without GST'); assert.equal(read(TOP('Q-1', '05-Oct-2026', ALPHA, 'INVOICE') + ROWS + END).paper, '', 'a person chooses');
  const other = gstin('27', 'OTHER' + '1234' + 'K'); assert.equal(read((TOP('9', '05-Oct-2026') + ROWS + END).replace(US, other)).buyer.v, other); assert.equal(read(TOP('9', '05-Oct-2026') + ROWS + END, { vendors: [{ gstin: ALPHA }] }).gstin.v, ALPHA);
});
test('The number of BALSONS is never taken for the number of the vendor, wherever Google writes it', () => {
  // Google often reads the box of the buyer first, or both boxes side by side.
  const first = `TAX INVOICE\nGSTIN: ${US}\nSample Market Road, Pune 411037\nALPHA SAMPLE TOOLS\nBuyer\nGSTIN/UIN: ${ALPHA}\nInvoice No: 5\nDate: 05-Oct-2026\n` + ROWS + END;
  for (const ours of [[US], [US, US], ['', US], US]) { const r = read(first, { ours }); assert.deepEqual([r.gstin, r.buyer], [{ v: ALPHA, is: 'check' }, { v: US, is: 'sure' }]); }
  assert.equal(read(`TAX INVOICE\nGSTIN: ${US}\nInvoice No: 5\n` + ROWS + END).gstin.v, '', 'the only number on the paper is that of BALSONS');
  assert.deepEqual(read(first, { vendors: [{ gstin: ALPHA }, { gstin: '' }, {}] }).gstin, { v: ALPHA, is: 'sure' }, 'a vendor of the list'); assert.equal(read(first, { vendors: [{ gstin: US }] }).gstin.v, ALPHA, 'a vendor that was saved with the number of BALSONS');
});
test('An item of our list is offered only when the words and every size are the same', () => {
  const l = [{ itemId: 'A', name: 'Sample ring spanner 30 mm', spec: 'chrome' }, { itemId: 'B', name: 'Sample ring spanner 32 mm', spec: '' }, { itemId: 'C', name: 'Rope', spec: '' }]; assert.equal(I.like('SAMPLE RING SPANNER 32MM', l).itemId, 'B'); assert.equal(I.like('Sample Ring Spanner 41 MM', l), null); assert.equal(I.like('Rope', l), null, 'one word is too little'); assert.equal(I.like('Sample ring spanner', l), null); assert.equal(I.like('', l), null);
});
test('The lines of an order are found on its bill, and an order is recognised by its number', () => {
  const r = read(TOP('AST/1', '05-Oct-2026').replace('Bill To', 'Buyer Order No: BHLS-PO-26-27-0012\nBill To') + ROWS + END), row = (ref, name, qty, rate, hsn) => ({ ref, name, hsn, accepted: qty, ordered: qty, before: 0, orderRate: rate, orderGst: 18 });
  const f = I.fit(r, [row('L1', 'Sample hammer', 2, 100, '8205'), row('L2', 'Sample rope', 10, 24, '5607'), row('L3', 'Sample pump', 1, 9000, '8413')]); assert.deepEqual([f.L1.qty, f.L1.rate, f.L2.qty, f.L2.rate, f.L3.qty], [2, 100, 10, 25.5, ''], 'the rate of the paper, also when the order says another one');
  const o = [{ orderId: 'BHLS-PO-26-27-0012', vendorId: 'V1' }, { orderId: 'BHLS-PO-26-27-0013', vendorId: 'V1' }]; assert.deepEqual([I.orderOf(r, o, 'V1').order.orderId, I.orderOf(r, o, 'V1').how], ['BHLS-PO-26-27-0012', 'number']); assert.equal(I.orderOf(read(TOP('1', '05-Oct-2026')), o, 'V1').order, null);
});
