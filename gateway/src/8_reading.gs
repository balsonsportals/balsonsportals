// ===========================================================================
// PART 8c. The papers of vendors: reading a photo, and goods that were bought before the order was made
// ===========================================================================
const MAX_PAPER = 2 * 1024 * 1024;                                // Google reads a photo of up to 2 MB
/**
 * Reads the text of one photo of a bill with Google Drive. b.file: a JPEG. { text }
 * Drive makes a document from the photo. Its text is taken over and the document is deleted at once, also when something goes wrong. The text is never written into a log.
 * It needs the service "Drive API", which is added once in the script editor. Without it the person types the bill.
 */
function readPaper_(b, me) {
  if (me.seat !== 'purchase' && me.seat !== 'admin') return refused_(me, b.action, false);
  if (!purchaseOpen_()) throw fail_('NOT_ALLOWED', 'The Purchase Portal is not open yet. Admin opens it under Seats and PINs.');
  const m = String(b.file || '').match(/^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/);
  if (!m || m[1].length > MAX_PAPER * 1.4) throw fail_('BAD_INPUT', 'The photo could not be read. It must be a JPG of at most 2 MB.');
  const bytes = Utilities.base64Decode(m[1]);
  if (bytes.length > MAX_PAPER || hex_(bytes.slice(0, 3)) !== 'ffd8ff') throw fail_('BAD_INPUT', 'The photo could not be read. It must be a JPG of at most 2 MB.');
  return { text: paperText_(bytes) };
}
function paperText_(bytes) {
  if (typeof Drive === 'undefined' || !Drive.Files || !Drive.Files.create) throw fail_('NO_READING', 'The reading is not switched on in the Google script yet. Type the bill, or ask Admin.');
  let id = '', text = '';
  try {
    id = Drive.Files.create({ name: 'Reading, is deleted at once', mimeType: 'application/vnd.google-apps.document', parents: [folder_('root').getId()] }, Utilities.newBlob(bytes, 'image/jpeg', 'paper.jpg'), { ocrLanguage: 'en', fields: 'id' }).id;
    text = exported_(id);
  } catch (err) {
    console.error('A paper could not be read: ' + String(err && err.name || 'error'));             // the message could hold a part of the paper
    throw fail_('NO_READING', 'Google could not read this photo. Try once more, or type the bill.');
  } finally {
    if (id) try { Drive.Files.remove(id); } catch (err) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { console.error('A reading could not be deleted.'); } }
  }
  return text.replace(/^\ufeff/, '').slice(0, 60000);
}
/** Google gives an exported text as a blob, as an answer or as plain text. */
function exported_(id) {
  const x = Drive.Files.export(id, 'text/plain', { alt: 'media' });
  if (typeof x === 'string') return x;
  if (x && x.getDataAsString) return x.getDataAsString('UTF-8');
  if (x && x.getContentText) return x.getContentText('UTF-8');
  if (x && x.getBlob) return x.getBlob().getDataAsString('UTF-8');
  return String(x || '');
}
/** Run once by hand after the service "Drive API" was added. It reads an empty photo and says whether the reading works. */
function tryReading() {
  const dot = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVP/Z';
  let say;
  try { paperText_(Utilities.base64Decode(dot)); say = 'The reading of bills works.'; } catch (err) { say = 'The reading of bills does not work yet: ' + err.message; }
  console.log(say); return say;
}

// ---- Goods that were bought before the order was made
/**
 * Makes the order, its lines and the bill from a checked paper in one step, and gives them to Admin. The order has the day on which it is really made. Its field "after" names the bill.
 * Nothing is sent to the vendor, the Gate and Store do nothing, and no stock and no requirement changes.
 * b.data: { vendorId, kind, billNo, billDate, paper, taxKind, total, lines: [{ name, hsn, qty, unit, rate, gst, itemId }], charges, file, note, paid, came }
 */
function boughtBefore_(b, me) {
  const no = purchaseOrAdmin_(b, me); if (no) return no;
  const code = codeOf_(b), d = b.data && typeof b.data === 'object' ? b.data : {}, billCode = code + '-b';
  let o = findRow_('Purchase_Orders', 'recordId', code), bill = findRow_('Vendor_Bills', 'recordId', billCode);
  const answer = function () { return { key: o.orderId, bill: bill.billId, billRecord: bill.recordId, rows: shown_('Purchase_Order_Lines', linesOf_(o.orderId), me).concat(shown_('Vendor_Bills', [bill], me), shown_('Purchase_Orders', [o], me)) }; };
  if (o && bill) return answer();
  const vendor = known_('Vendors', d.vendorId, 'Vendor'), day = C.clean({ type: 'd' }, d.billDate), number = text_(d.billNo, 60), paper = String(d.paper || ''), total = C.clean({ type: 'm' }, d.total), list = Array.isArray(d.lines) ? d.lines : [];
  refuseBad_(C.validate('Vendor_Bills', { orderId: 'new', lines: [1], billNo: number, billDate: day, paper: paper }, ['billNo', 'billDate', 'paper']));
  if (!paper) refuse_('Choose the kind of the paper.', 'BAD_INPUT');
  billOnce_(vendor.vendorId, number, day, billCode);
  if (d.came !== true) refuse_('Confirm that these goods were bought and have come.', 'BAD_INPUT');
  if (['Goods', 'Service'].indexOf(d.kind) === -1) refuse_('Choose goods or service.', 'BAD_INPUT');
  if (D.TAX_KINDS.indexOf(d.taxKind) === -1) refuse_('Choose the kind of GST that stands on the paper.', 'BAD_INPUT');
  if (!list.length || list.length > Q.MOST_AFTER) refuse_('Enter 1 to ' + Q.MOST_AFTER + ' items.', 'BAD_INPUT');
  const lines = list.map(function (x, i) {
    x = x && typeof x === 'object' ? x : {};
    const l = { line: i + 1, description: text_(x.name, 300), itemId: text_(x.itemId, 40), hsn: text_(x.hsn, 20), qty: C.clean({ type: 'n' }, x.qty), unit: text_(x.unit, 20), rate: C.clean({ type: 'm' }, x.rate), gst: C.clean({ type: 'n' }, x.gst) }, what = 'Item ' + (i + 1) + ': ';
    const bad = C.validate('Purchase_Order_Lines', Object.assign({ orderId: 'new' }, l), ['description', 'qty', 'unit', 'rate', 'gst', 'hsn']), first = Object.keys(bad)[0];
    if (first) refuse_(what + bad[first], 'BAD_INPUT');
    if (!(l.rate > 0)) refuse_(what + 'enter the rate.', 'BAD_INPUT');
    if (l.gst === '') refuse_(what + 'enter the GST.', 'BAD_INPUT');
    if (l.itemId) bought_(l.itemId);
    fullUnits_({ uom: l.unit }, l.qty);
    return l;
  });
  const charges = d.charges && d.charges.length ? charges_(d.charges) : '', sum = Q.orderSum(lines, charges, d.taxKind);
  const round = roundOff_(total, sum.total, lines);
  if (!o) o = insert_('Purchase_Orders', { date: C.todayIndia(), kind: d.kind, vendorId: vendor.vendorId, place: Q.PLACE, taxKind: d.taxKind, charges: charges, paymentDays: Q.payDays(vendor), note: d.note, revision: 0, value: sum.value, tax: sum.tax, total: sum.total,
    vendorCopy: vendorCopy_(vendor), status: 'With Admin', after: { billNo: number, billDate: day } }, code, me, b.at);
  let mine = linesOf_(o.orderId);
  if (!mine.length) mine = insertMany_('Purchase_Order_Lines', lines.map(function (l, i) { return { code: code + '-' + (i + 1), data: Object.assign({ orderId: o.orderId, accepted: 0, status: 'Active' }, l) }; }), me, 'From bill ' + number, b.at);
  bill = insert_('Vendor_Bills', { orderId: o.orderId, vendorId: vendor.vendorId, billNo: number, billDate: day, file: /^[\w-]{16,60}$/.test(d.file) ? d.file : '', note: d.note, paper: paper, paidBefore: d.paid === true, round: round, amount: sum.value, tax: sum.tax, total: total, paid: 0, status: 'To check',
    lines: mine.map(function (l) { return [l.lineId, l.qty, l.rate, l.gst]; }).concat((charges || []).map(function (c, i) { return ['charge-' + i, 1, c[1], c[2]]; })) }, billCode, me, b.at);
  audit_(me, 'ORDER_AFTER_PURCHASE', o.orderId, 'Bill ' + number + ' of ' + vendor.name + ', ' + day + ', Rs ' + total + (paper === D.BILL_PAPERS[0] ? '' : '. Paper: ' + paper), code);
  return answer();
}
/** An order that Admin returned goes back to Admin, and its bill gets the same lines, because both stand for one paper.
 * x.b.data may hold what was typed wrongly on the bill: billNo, billDate, total. Quotes and a delivery day are not asked for, because the goods are here. */
function resubmit_(o, lines, x) {
  if (!lines.length) refuse_('Add at least one item.', 'BAD_INPUT');
  lines.forEach(function (l) { if (!(l.rate > 0)) refuse_('Enter the rate of ' + l.description + '.', 'BAD_INPUT'); });
  const bill = whereIs_('Vendor_Bills', 'orderId', o.orderId)[0], d = x.b.data || {}, sum = Q.orderSum(lines, o.charges, o.taxKind), out = { status: 'With Admin', value: sum.value, tax: sum.tax, total: sum.total, comment: '', vendorCopy: vendorCopy_(known_('Vendors', o.vendorId, 'Vendor')) };
  if (!bill) refuse_('The bill of ' + o.orderId + ' was not found. Cancel the order and enter the bill again.');
  const now = Object.assign({}, bill, { billNo: d.billNo === undefined ? bill.billNo : text_(d.billNo, 60), billDate: d.billDate === undefined ? bill.billDate : C.clean({ type: 'd' }, d.billDate), total: d.total === undefined ? bill.total : C.clean({ type: 'm' }, d.total) });
  refuseBad_(C.validate('Vendor_Bills', now, ['billNo', 'billDate', 'total']));
  billOnce_(o.vendorId, now.billNo, now.billDate, bill.recordId);
  const lined = lines.map(function (l) { return [l.lineId, l.qty, l.rate, l.gst || 0]; }).concat((o.charges || []).map(function (c, i) { return ['charge-' + i, 1, c[1], c[2]]; }));
  x.many('Vendor_Bills', [{ rec: bill, data: { billNo: now.billNo, billDate: now.billDate, total: now.total, lines: lined, amount: sum.value, tax: sum.tax, round: roundOff_(now.total, sum.total, lines) } }]);
  return Object.assign(out, { after: { billNo: now.billNo, billDate: now.billDate } });
}
/** The difference between the total on the paper and the sum of its items, when it can come from rounding. */
function roundOff_(total, sum, lines) {
  if (!(total > 0)) refuse_('Enter the total that stands on the paper.', 'BAD_INPUT');
  const round = Q.paiseSum(total, -sum);
  if (Math.abs(round) > Q.roundMost(lines)) refuse_('The items come to Rs ' + sum + ' with GST, but the paper says Rs ' + total + '. Correct the items or the total.', 'BAD_INPUT');
  return round;
}
/** Admin has approved: the goods count as received, and a bill that matches in full is passed. A second try finds nothing left to change. */
function afterApproved_(o, code, me) {
  const at = now_(), why = 'Bought before ' + o.orderId + ' was made';
  storeMany_('Purchase_Order_Lines', linesOf_(o.orderId).filter(function (l) { return l.accepted !== l.qty; }).map(function (l) { return { rec: l, data: { accepted: l.qty, acceptedAt: at } }; }), code, me, why);
  whereIs_('Vendor_Bills', 'orderId', o.orderId).filter(function (b) { return b.status === 'To check'; }).forEach(function (b) { passBill_(b, code + '~' + b.recordId, me, why, '', true); });
}
/** Takes back the order and its bill together, as long as no payment is noted. */
function cancelAfter_(o, x) {
  if (moneyFor_(o.orderId)) refuse_('A payment is noted for ' + o.orderId + '. Cancel that payment first.');
  x.many('Vendor_Bills', whereIs_('Vendor_Bills', 'orderId', o.orderId).map(function (b) { return { rec: b, data: { status: 'Cancelled' } }; }), x.why);
  return { status: 'Cancelled', endReason: x.why };
}
