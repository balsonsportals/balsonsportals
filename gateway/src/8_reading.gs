// ===========================================================================
// PART 8c. The papers of vendors: reading a photo, and goods that were bought before the order was made
// ===========================================================================
const MAX_PAPER = 2 * 1024 * 1024;                                // Google reads a photo of up to 2 MB
/**
 * Reads the text of one photo of a bill with Google Drive. b.file: a JPEG. { text }
 * Drive makes a document from the photo. Its text is taken over and the document is deleted at once, also when something goes wrong. The text is never written into a log.
 * It needs the service "Drive API" and the permission to fetch the text, both given once in the script editor (see README.md, "Reading of bills"). Without them the person types the bill.
 */
function readPaper_(b, me) {
  if (me.seat !== 'purchase' && me.seat !== 'admin') return refused_(me, b.action, false);
  if (!purchaseOpen_() && !(me.seat === 'admin' && b.use === 'expense')) throw fail_('NOT_ALLOWED', 'The Purchase Portal is not open yet. Admin opens it under Seats and PINs.');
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
/** The whole text of the document. Drive.Files.export of the service gives only the first 1,000 letters, inside an error message, so the text is fetched from the same address by hand. This needs the permission "Connect to an external service". */
function exported_(id) {
  const x = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '/export?mimeType=text%2Fplain', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (x.getResponseCode() !== 200) throw new Error('Google answered ' + x.getResponseCode() + ' to the request for the text');
  return x.getContentText('UTF-8');
}
/** Run once by hand after the service and the permission were given. It reads a small photo with the words "BALSONS 2027" and says whether the reading works. */
function tryReading() {
  const words = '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';
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);                                               // Google asks for the permission here; it does not ask by itself when only one is missing
  let say;
  try { const text = paperText_(Utilities.base64Decode(words)); say = /2027/.test(text) ? 'The reading of bills works.' : 'The reading of bills does not work yet: Google gave back no words.'; } catch (err) { say = 'The reading of bills does not work yet: ' + err.message; }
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
  const facts = V.facts(d.facts); irnOnce_(facts, billCode);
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
  bill = insert_('Vendor_Bills', { orderId: o.orderId, vendorId: vendor.vendorId, billNo: number, billDate: day, file: /^[\w-]{16,60}$/.test(d.file) ? d.file : '', note: d.note, paper: paper, paidBefore: d.paid === true, facts: facts, round: round, amount: sum.value, tax: sum.tax, total: total, paid: 0, status: 'To check',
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
  whereIs_('Vendor_Bills', 'orderId', o.orderId).filter(function (b) { return b.status === 'To check'; }).forEach(function (b) { passBill_(b, code + '~' + b.recordId, me, why, '', text_(o.comment, 300).length >= 3 ? text_(o.comment, 300) : 'Seen by Admin when ' + o.orderId + ' was approved'); });
}
/** Takes back the order and its bill together, as long as no payment is noted. */
function cancelAfter_(o, x) {
  if (moneyFor_(o.orderId)) refuse_('A payment is noted for ' + o.orderId + '. Cancel that payment first.');
  x.many('Vendor_Bills', whereIs_('Vendor_Bills', 'orderId', o.orderId).map(function (b) { return { rec: b, data: { status: 'Cancelled' } }; }), x.why);
  return { status: 'Cancelled', endReason: x.why };
}
