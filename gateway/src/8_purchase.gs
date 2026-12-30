// ===========================================================================
// PART 8b. Purchase: vendors, orders with the approval of Admin, bills and payments
// ===========================================================================
/* The records stand in the Store database. The seat purchase writes them, Admin approves every order, and the Gate and Store see an order without a price.
 * Draft orders, bills and payments are ordinary entries and may wait on the device. Every step that others rely on is a request of its own (orderStep, billStep, workDone). */
Object.assign(RULES, {
  Vendors: { check: checkVendor_ }, Buy_Items: { check: checkBuyItem_ }, Site_Requests: { check: checkRequest_ }, Purchase_Orders: { check: checkOrder_ }, Purchase_Order_Lines: { check: checkOrderLine_, after: afterOrderLine_ },
  Vendor_Bills: { check: checkVendorBill_ }, Vendor_Payments: { check: checkVendorPayment_, after: afterVendorPayment_ }
});
const ORDER_BY_SERVER = ['after', 'revision', 'value', 'tax', 'total', 'aboveLowest', 'vendorCopy', 'comment', 'approvedBy', 'approvedAt', 'sentAt', 'sentHow', 'sentCopies', 'endReason', 'status'];
/* A change of one of these needs a new approval, like every change of a line. */
const ORDER_TERMS = ['vendorId', 'taxKind', 'charges', 'paymentDays', 'terms', 'hireUnit'];
const BILL_BY_SERVER = ['vendorId', 'amount', 'tax', 'total', 'passedLines', 'passed', 'advance', 'paid', 'dueDate', 'reason', 'passedBy', 'passedAt', 'review', 'status'];
const PURCHASE_TABLES = ['Vendors', 'Buy_Items', 'Site_Requests', 'Quotes', 'Rfqs', 'Purchase_Requirements', 'Purchase_Orders', 'Purchase_Order_Lines', 'Vendor_Bills', 'Vendor_Payments', 'Learned_Rules'];

function purchaseOrAdmin_(b, me) {
  if (me.seat !== 'purchase' && me.seat !== 'admin') return refused_(me, b.action, true);
  if (!purchaseOpen_()) refuse_('The Purchase Portal is not open yet. Admin opens it under Seats and PINs.');
  return null;
}
function whole0_(n) { return typeof n === 'number' ? n : 0; }
function sameText_(v) { return String(v || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, ''); }
function whereIs_(table, name, value) { return rowsWhere_(table, name, function (v) { return v === value; }).filter(function (r) { return r.status !== 'Cancelled'; }); }
function linesOf_(orderId) { return whereIs_('Purchase_Order_Lines', 'orderId', orderId).sort(function (a, b) { return a.line - b.line; }); }
/** What stands at the Gate for these order lines without a decision of Store: { line number: quantity }. */
function atGate_(lines) {
  const mine = {}, decided = {}; lines.forEach(function (l) { mine[l.lineId] = true; });
  const inward = rowsWhere_('Material_Inward', 'orderLineId', function (v) { return mine[v]; });
  if (inward.length) { const s = column_('Gate_Acceptance', 'status'); column_('Gate_Acceptance', 'gateRef').forEach(function (r, i) { if (s[i] !== 'Cancelled') decided[r] = true; }); }
  return Q.atGate(inward, decided);
}
/** Refuses a step while goods of these lines wait at the Gate. */
function gateFree_(o, lines) {
  const m = atGate_(lines), n = Object.keys(m).length;
  if (n) refuse_('Goods of ' + o.orderId + ' are at the Gate and Store has not decided about them yet. Store does that first.');
}
/** The change that takes the approval off an order, because something in it was changed. */
function reopen_(o) { return o.status === 'With Admin' ? { status: 'Draft' } : ['Approved'].concat(Q.ON_THE_WAY).indexOf(o.status) !== -1 ? { status: 'Draft', revision: whole0_(o.revision) + 1, approvedBy: '', approvedAt: '' } : {}; }
/** How much of a requirement stands on orders. except: the record code of a line that is being changed. A closed order counts with what came. */
function orderedOf_(r, except) {
  const out = { qty: 0, accepted: 0, orders: [] }, order = {};
  const lines = whereIs_('Purchase_Order_Lines', 'requirementId', r.requirementId).filter(function (l) { return l.recordId !== except; });
  if (lines.length) rows_('Purchase_Orders').forEach(function (o) { order[o.orderId] = o; });
  lines.forEach(function (l) {
    const o = order[l.orderId]; if (!o || o.status === 'Cancelled') return;
    out.qty = round_(out.qty + (o.status === 'Closed' ? whole0_(l.accepted) : l.qty)); out.accepted = round_(out.accepted + whole0_(l.accepted));
    if (o.status !== 'Closed' && out.orders.indexOf(o.orderId) === -1) out.orders.push(o.orderId);
  });
  return out;
}
function ordersOpen_(why) {
  const n = column_('Purchase_Orders', 'status').filter(function (s) { return Q.FINAL.indexOf(s) === -1; }).length;
  if (n) refuse_('Purchase has ' + C.many(n, 'order') + ' that ' + (n === 1 ? 'is' : 'are') + ' not finished. ' + why);
}

// ---- Vendors
function checkVendor_(c) {
  if (c.operation === 'cancel') {
    if (whereIs_('Purchase_Orders', 'vendorId', c.rec.vendorId).some(function (o) { return Q.FINAL.indexOf(o.status) === -1; })) refuse_(c.rec.name + ' has an order that is not finished. Block the vendor instead.');
    if (whereIs_('Vendor_Bills', 'vendorId', c.rec.vendorId).some(function (b) { return b.status !== 'Paid'; })) refuse_(c.rec.name + ' has a bill that is not paid. Block the vendor instead.');
    return;
  }
  if (c.data.gstin && ourGstins_().indexOf(c.data.gstin) !== -1) refuse_(c.data.gstin + ' is the GSTIN of BALSONS. Enter the number of the vendor.', 'BAD_INPUT');
  const v = next_(c), others = rows_('Vendors').filter(function (x) { return x.status !== 'Cancelled' && x.recordId !== (c.rec || {}).recordId; });
  const twin = others.filter(function (x) { return sameText_(x.name) === sameText_(v.name) || (v.gstin && x.gstin === v.gstin); })[0];
  if (twin) refuse_(twin.name + ' is in the list already as ' + twin.vendorId + (v.gstin && twin.gstin === v.gstin ? ' with this GSTIN' : '') + '.', 'IN_USE');
  if (Q.SMALL.indexOf(v.size) !== -1 && v.agreement && v.payDays > Q.AGREEMENT_DAYS) refuse_('A micro or small enterprise must be paid within ' + Q.AGREEMENT_DAYS + ' days, also with an agreement.', 'BAD_INPUT');
}

// ---- Goods and services that are not in the Store list, and what the site needs of them
/** What can be bought: an item of the Store list, or one of the other goods and services. */
function bought_(itemId) { return C.isOther(itemId) ? known_('Buy_Items', itemId, 'Item') : known_('Tools', itemId, 'Item'); }
function checkBuyItem_(c) {
  const b = c.rec, d = next_(c), id = (b || {}).itemId;
  serverOnly_(c, ['itemId']);
  if (c.operation === 'cancel' || (b && d.status === 'Not in use' && b.status === 'Active')) {
    const open = live_('Site_Requests', 'itemId', id).filter(function (r) { return K.ASKED.indexOf(r.status) !== -1; })[0];
    if (open) refuse_(b.name + ' is still asked for on ' + open.requirementId + '. Finish or cancel that first.');
  }
  if (c.operation === 'cancel') { if (whereIs_('Purchase_Order_Lines', 'itemId', id).length) refuse_(b.name + ' stands on an order. Take it out of use instead.'); return; }
  const same = function (x) { return x.status !== 'Cancelled' && sameText_(x.name) === sameText_(d.name); };
  if (!b || c.data.name !== undefined || c.data.spec !== undefined) {
    const tool = !b || c.data.name !== undefined ? rows_('Tools').filter(same)[0] : null, twin = rows_('Buy_Items').filter(function (x) { return x.recordId !== (b || {}).recordId && same(x) && sameText_(x.spec) === sameText_(d.spec); })[0];
    if (tool) refuse_(tool.name + ' is an item of the Store, ' + tool.itemId + '. Order it with that code, so that it is counted in the stock.', 'IN_USE');
    if (twin) refuse_(twin.name + ' is in the list already as ' + twin.itemId + '.', 'IN_USE');
  }
  /* Quotes, orders and requests count in this unit, and a service is confirmed in another way than goods. */
  if (b && ((c.data.uom !== undefined && c.data.uom !== b.uom) || (c.data.category !== undefined && Q.isService(c.data.category) !== Q.isService(b.category))) && ['Site_Requests', 'Quotes', 'Purchase_Order_Lines'].some(function (t) { return whereIs_(t, 'itemId', id).length; }))
    refuse_(b.name + ' was asked for or ordered already. Its unit, and whether it is goods or a service, stay as they are. Add a new item instead.');
}
function checkRequest_(c) {
  const r = c.rec;
  if (r && r.status === 'Received') refuse_(r.requirementId + ' is finished.');
  const on = r ? orderedOf_(r) : null;
  if (c.operation === 'cancel') { if (r.received > 0) refuse_('A part of ' + r.requirementId + ' has arrived. Change the quantity to what has come instead.'); if (on.qty) refuse_(r.requirementId + ' stands on order ' + on.orders.join(', ') + '. Cancel the order first, or take the item off it.'); return; }
  serverOnly_(c, ['status', 'uom', 'rfqId', 'quoteId', 'orderId', 'received', 'receivedAt']);
  fixed_(c, ['itemId', 'date']);
  const d = next_(c);
  if (!r) {
    const item = known_('Buy_Items', d.itemId, 'Item');
    if (item.status !== 'Active') refuse_(item.name + ' is not in use.');
    fullUnits_(item, d.qty);
    Object.assign(c.data, { uom: item.uom, status: 'Open', received: 0, date: d.date || C.todayIndia() });
    return;
  }
  if (c.data.qty === undefined) return;
  fullUnits_(r, d.qty);
  if (d.qty < whole0_(r.received)) refuse_('Already ' + r.received + ' have arrived.', 'BAD_INPUT');
  if (d.qty < on.qty) refuse_(on.qty + ' ' + r.uom + ' stand on order ' + on.orders.join(', ') + '. Change the order first.', 'BAD_INPUT');
  if (r.received > 0) c.data.status = d.qty <= r.received ? 'Received' : 'Part received';
}

// ---- Orders and their lines
function charges_(list) {
  if (!Array.isArray(list) || list.length > Q.MOST_CHARGES) refuse_('An order has at most ' + Q.MOST_CHARGES + ' other charges.', 'BAD_INPUT');
  return list.map(function (x) {
    const l = Array.isArray(x) ? x : [], text = text_(l[0], 80), amount = C.clean({ type: 'm' }, l[1]), gst = C.clean({ type: 'n' }, l[2]);
    const bad = !text ? 'Write what the other charge is for.' : C.problem({ type: 'm', heading: 'The amount of ' + text, req: true, check: 'moreThan0' }, amount) || C.problem({ type: 'n', heading: 'The GST of ' + text, req: true, check: 'percent' }, gst);
    if (bad) refuse_(bad, 'BAD_INPUT');
    return [text, amount, gst];
  });
}
function checkOrder_(c) {
  if (c.operation === 'cancel') refuse_('Use the button Cancel the order and say what happens with the requirement.');
  serverOnly_(c, ORDER_BY_SERVER);
  const o = c.rec, d = next_(c);
  if (o && Q.FINAL.indexOf(o.status) !== -1) refuse_(o.orderId + ' is ' + o.status.toLowerCase() + ' and cannot be changed.');
  fixed_(c, ['kind'], 'The kind of an order cannot be changed. Cancel this order and make a new one.');
  if (o && o.after) fixed_(c, ['vendorId'], 'The bill belongs to this vendor. Cancel the order and enter the bill again.');
  const vendor = !o || (c.data.vendorId !== undefined && c.data.vendorId !== o.vendorId) ? known_('Vendors', d.vendorId, 'Vendor') : null;
  if (vendor) {
    if (vendor.status !== 'Active') refuse_(vendor.name + ' is blocked and gets no new order.');
    if (o) { const lines = linesOf_(o.orderId); gateFree_(o, lines); if (lines.some(function (l) { return l.accepted > 0; }) || moneyFor_(o.orderId)) refuse_('Goods or money of ' + o.orderId + ' belong to this vendor already. Close the order and make a new one for the other vendor.'); }
  }
  if (c.data.charges !== undefined && c.data.charges !== '') {
    c.data.charges = charges_(c.data.charges);
  }
  if (!o) {
    if (!c.data.date) c.data.date = C.todayIndia();
    if (!c.data.taxKind) c.data.taxKind = Q.suggestTax(vendor, c.data.kind);
    if (c.data.paymentDays === undefined || c.data.paymentDays === '') c.data.paymentDays = Q.payDays(vendor);
    if (!c.data.terms) c.data.terms = Q.TERMS;
    if (!c.data.place) c.data.place = Q.PLACE;
    return;
  }
  if (o.charges && c.data.charges !== undefined && (whereIs_('Vendor_Bills', 'orderId', o.orderId).some(function (b) { return (b.passedLines || []).some(function (p) { const m = /^charge-(\d+)$/.exec(p[0]), x = m && (c.data.charges || [])[m[1]]; return m && (!x || x[0] !== o.charges[m[1]][0] || x[1] < p[3]); }); }))) refuse_('A bill with these other charges was passed already. They cannot be made smaller.');
  if (ORDER_TERMS.some(function (n) { return c.data[n] !== undefined && JSON.stringify(c.data[n]) !== JSON.stringify(o[n]); })) Object.assign(c.data, reopen_(o));
}
function checkOrderLine_(c) {
  serverOnly_(c, ['line', 'offers', 'accepted', 'acceptedAt', 'released', 'doneBy']);
  fixed_(c, ['orderId']);
  const l = c.rec, d = next_(c), o = known_('Purchase_Orders', d.orderId, 'Order');
  if (Q.FINAL.indexOf(o.status) !== -1) refuse_(o.orderId + ' is ' + o.status.toLowerCase() + '. Its items cannot be changed.');
  const waits = l ? whole0_(atGate_([l])[l.lineId]) : 0, came = l ? round_(whole0_(l.accepted) + waits) : 0;
  if (c.operation === 'cancel') {
    if (came) refuse_(came + ' ' + l.unit + ' of ' + l.description + ' have come already. Change the quantity to what has come instead.');
    return;
  }
  const others = linesOf_(o.orderId).filter(function (x) { return x.recordId !== (l || {}).recordId; }), work = o.kind === 'Repair or testing', service = o.kind === 'Service', most = o.after ? Q.MOST_AFTER : Q.MOST_LINES;
  if (!l && others.length >= most) refuse_('An order has at most ' + most + ' items. Use a second order for more.');
  if (came && (d.itemId !== l.itemId || d.qty < came)) refuse_(came + ' ' + l.unit + ' of ' + l.description + ' have come already.', 'BAD_INPUT');
  if (o.after) { if (d.itemId && (!l || d.itemId !== l.itemId)) bought_(d.itemId); }        // the words and the unit stay as they stand on the bill
  else if (d.itemId || !work) {
    const tool = bought_(d.itemId), is = !l || d.itemId !== l.itemId;
    if (is && tool.status !== 'Active') refuse_(tool.itemId + ' is not in use.');
    if (is && !work && service !== Q.isService(tool.category)) refuse_(service ? tool.name + ' is not a service. Make an order for goods.' : tool.name + ' is a service. Make an order of the kind Service.', 'BAD_INPUT');
    if (is || c.data.unit !== undefined) c.data.unit = tool.uom;
    if (is && !(work && c.data.description)) c.data.description = [tool.name, Q.forVendor(tool.spec)].filter(String).join(', ').slice(0, 300);
    if (is && !c.data.hsn) c.data.hsn = tool.hsn;
  } else if (!text_(d.description, 300)) refuse_('Write which work is to be done.', 'BAD_INPUT');
  if (work && !d.unit && !c.data.unit) c.data.unit = 'NOS';
  fullUnits_({ uom: c.data.unit || d.unit }, d.qty);
  if (o.kind !== 'Hire') { if (d.times !== '' && d.times !== undefined) c.data.times = ''; } else if (!(d.times > 0)) c.data.times = 1;
  if (d.requirementId && (!l || c.data.requirementId !== undefined || c.data.qty !== undefined || c.data.itemId !== undefined)) {
    const r = known_(needTable_(d.requirementId), d.requirementId, 'Requirement');
    if (r.itemId !== d.itemId) refuse_(r.requirementId + ' asks for ' + r.itemId + '.', 'BAD_INPUT');
    if (others.some(function (x) { return x.requirementId === r.requirementId; })) refuse_(r.requirementId + ' stands on this order already. Change that line.', 'IN_USE');
    const on = orderedOf_(r, (l || {}).recordId), free = Math.max(0, round_(r.qty - on.qty - Math.max(0, whole0_(r.received) - on.accepted - whole0_((l || {}).accepted))));
    if (d.qty > free) refuse_((free ? 'Only ' + free + ' ' + r.uom : 'Nothing') + ' of ' + r.requirementId + ' can still be ordered.' + (on.orders.length ? ' The rest stands on ' + on.orders.join(', ') + '.' : ''), 'BAD_INPUT');
  }
  if (!l) c.data.line = others.reduce(function (n, x) { return Math.max(n, x.line || 0); }, 0) + 1;
  else c.same = !Object.keys(c.data).some(function (k) { return k !== 'hsn' && JSON.stringify(c.data[k]) !== JSON.stringify(l[k]); });
}
function afterOrderLine_(c) {
  if (c.same) return;                                                    // only the HSN was corrected
  const o = findRow_('Purchase_Orders', 'orderId', c.rec.orderId);
  effect_(c, 0, 'Purchase_Orders', o.recordId, reopen_);
}
/** The newest quote of each item. */
function quotesFor_(items) { const m = {}; rowsWhere_('Quotes', 'itemId', function (v) { return items[v]; }).forEach(function (q) { if (q.status !== 'Cancelled' && Q.offersOf(q).length) m[q.itemId] = q; }); return m; }
function moneyFor_(orderId) { return Q.moneyOut(orderId, whereIs_('Vendor_Payments', 'orderId', orderId)); }

/**
 * One step of an order. b.step: submit (to Admin), back (taken back from Admin), sent (b.how), close (b.reason), cancel (b.reason, b.next: vendor or store).
 * b.version is the version that the person has seen. The same request sent twice is answered twice and done once.
 */
const ORDER_STEPS = { submit: submitOrder_, back: function (o) { onlyFrom_(o, ['With Admin']); return { status: 'Draft' }; }, sent: sentOrder_, close: closeOrder_, cancel: cancelOrder_ };
function onlyFrom_(o, states) { if (states.indexOf(o.status) === -1) refuse_(o.orderId + ' is ' + o.status + '. This step needs an order with the status ' + states.join(' or ') + '.'); }
function orderStep_(b, me) {
  const no = purchaseOrAdmin_(b, me); if (no) return no;
  const code = codeOf_(b), step = Object.prototype.hasOwnProperty.call(ORDER_STEPS, b.step) ? ORDER_STEPS[b.step] : null, o = findRow_('Purchase_Orders', 'recordId', String(b.recordId || ''));
  if (!step) throw fail_('BAD_INPUT', 'Unknown step.');
  if (!o) throw fail_('NOT_FOUND', 'That order was not found.');
  const changed = [], why = text_(b.reason, 500), answer = function () { return { key: o.orderId, status: o.status, rows: changed.concat(shown_('Purchase_Order_Lines', linesOf_(o.orderId), me), shown_('Purchase_Orders', [o], me)) }; };
  if (o.entryCode === code) return answer();
  if (Number(b.version) !== o.version) throw fail_('CLASH', o.orderId + ' was changed in the meantime. Look at it again.');
  const lines = linesOf_(o.orderId), many = function (table, list, reason) { storeMany_(table, list, code, me, reason || 'Because of ' + o.orderId).forEach(function (r) { shown_(table, [r], me).forEach(function (x) { changed.push(x); }); }); };
  const data = step(o, lines, { b: b, me: me, why: why, many: many });
  applyChange_('Purchase_Orders', o, data, code, me, why, b.at);
  audit_(me, { submit: 'ORDER_TO_ADMIN', back: 'ORDER_TAKEN_BACK', sent: 'ORDER_SENT', close: 'ORDER_CLOSED', cancel: 'ORDER_CANCELLED' }[b.step], o.orderId, (o.revision ? 'Revision ' + o.revision + '. ' : '') + (why || text_(b.how, 40)), code);
  return answer();
}
/** What Purchase may write in the same step in which it sends an order to Admin. One request instead of two. */
const WITH_SUBMIT = ['quoteReason', 'vendorReason', 'taxKind', 'taxReason', 'note'];
function submitOrder_(was, lines, x) {
  onlyFrom_(was, ['Draft', 'Returned']);
  if (was.after) return resubmit_(was, lines, x);
  const typed = {}, sent = x.b.data || {};
  WITH_SUBMIT.forEach(function (n) { if (sent[n] !== undefined) typed[n] = C.clean(D.field('Purchase_Orders', n), sent[n]); });
  const o = Object.assign({}, was, typed); refuseBad_(C.validate('Purchase_Orders', o, Object.keys(typed)));
  const vendor = known_('Vendors', o.vendorId, 'Vendor'), items = {};
  if (vendor.status !== 'Active') refuse_(vendor.name + ' is blocked and gets no new order.');
  if (!lines.length) refuse_('Add at least one item.', 'BAD_INPUT');
  if (!o.requiredBy) refuse_('Enter the delivery date.', 'BAD_INPUT');
  if (o.kind === 'Hire' && !o.hireUnit) refuse_('Choose whether the hire rate is for one day, week or month.', 'BAD_INPUT');
  lines.forEach(function (l) {
    if (!(l.rate > 0)) refuse_('Enter the rate of ' + l.description + '.', 'BAD_INPUT');
    if (l.itemId) { items[l.itemId] = true; const t = findRow_(C.isOther(l.itemId) ? 'Buy_Items' : 'Tools', 'itemId', l.itemId); if (!t || t.status !== 'Active') refuse_(l.itemId + ' is not in use.'); }
    if (l.requirementId) {
      const r = known_(needTable_(l.requirementId), l.requirementId, 'Requirement'), on = orderedOf_(r), free = round_(r.qty - Math.max(0, whole0_(r.received) - on.accepted));
      if (on.qty > free) refuse_(r.requirementId + ' asks for ' + r.qty + ' ' + r.uom + ', but ' + on.qty + ' stand on orders. Correct the quantity.');
    }
  });
  const tax = Q.suggestTax(vendor, o.kind);
  if (o.taxKind !== tax && text_(o.taxReason, 500).length < 3) refuse_('For this order the GST is ' + (tax === 'No GST' ? 'not charged, because it has no GSTIN' : tax) + '. Write why the order says ' + (o.taxKind || 'nothing') + '.', 'BAD_INPUT');
  const quotes = o.kind === 'Repair or testing' ? {} : quotesFor_(items);    // a quote is for buying the item, so work on it is not compared with it
  x.many('Purchase_Order_Lines', lines.map(function (l) { const seen = quotes[l.itemId] ? Q.offersOf(quotes[l.itemId]) : []; return { rec: l, data: { offers: seen.length ? seen : '' } }; }), 'Quotes as Admin sees them');
  const seen = lines.map(Q.offers), above = seen.reduce(function (n, s) { return Q.paiseSum(n, s.above); }, 0), few = seen.filter(function (s) { return s.count < Q.QUOTES; }).length;
  if (few && text_(o.quoteReason, 500).length < 3) refuse_('Write why ' + C.many(few, 'item has', 'items have') + ' fewer than ' + Q.QUOTES + ' quotes.', 'FEW_QUOTES');
  if (above && text_(o.vendorReason, 500).length < 3) refuse_('This order costs Rs ' + above + ' more than the lowest quotes. Write why this vendor was chosen.', 'NOT_LOWEST');
  const sum = Q.orderSum(lines, o.charges, o.taxKind);
  return Object.assign(typed, { status: 'With Admin', value: sum.value, tax: sum.tax, total: sum.total, aboveLowest: above || '', comment: '', vendorCopy: vendorCopy_(vendor) });
}
/** The vendor as it stands on the order. Later changes of the vendor do not change it. */
function vendorCopy_(v) { return { name: v.name, contact: v.contact, phone: v.phone, email: v.email, address: v.address, gstin: v.gstin }; }
function sentOrder_(o, lines, x) {
  onlyFrom_(o, ['Approved']);
  const how = text_(x.b.how, 40);
  if (['E-mail', 'WhatsApp', 'Paper', 'Other'].indexOf(how) === -1) refuse_('Choose how the order went to the vendor.', 'BAD_INPUT');
  if (known_('Vendors', o.vendorId, 'Vendor').status !== 'Active') refuse_('This vendor was blocked in the meantime. Cancel the order.');
  const need = {}, items = {}, at = now_();
  lines.forEach(function (l) { if (l.requirementId) need[l.requirementId] = true; if (l.itemId) items[l.itemId] = true; });
  NEEDS_IN.forEach(function (t) {
    x.many(t, rows_(t).filter(function (r) { return need[r.requirementId] && K.ASKED.indexOf(r.status) !== -1; }).map(function (r) { return { rec: r, data: { orderId: o.orderId, status: r.received > 0 ? 'Part received' : 'Ordered' } }; }));
  });
  if (o.kind !== 'Repair or testing') x.many('Quotes', rowsWhere_('Quotes', 'itemId', function (v) { return items[v]; }).filter(function (q) { return q.status === 'Open' && Q.offersOf(q).length; }).map(function (q) { return { rec: q, data: { status: 'Ordered' } }; }));
  x.many('Purchase_Order_Lines', lines.map(function (l) { return { rec: l, data: { released: true } }; }));
  // The paper as it went out. Later revisions do not change it.
  const paper = { revision: whole0_(o.revision), at: at, how: how, approvedBy: o.approvedBy, approvedAt: o.approvedAt, date: o.date, requiredBy: o.requiredBy, place: o.place, hireUnit: o.hireUnit, taxKind: o.taxKind, charges: o.charges || [], paymentDays: o.paymentDays, terms: o.terms, vendor: o.vendorCopy, total: o.total,
    lines: lines.map(function (l) { return [l.line, l.itemId, l.description, l.hsn, l.qty, l.unit, l.times, l.rate, l.gst]; }) };
  const copies = (o.sentCopies || []).concat(paper);
  while (copies.length > 1 && JSON.stringify(copies).length > 19000) copies.shift();
  return { status: Q.goodsState(lines), sentAt: at, sentHow: how, sentCopies: copies };
}
/** What happens to the requirements when goods of an order will not come.
 * give: all or rest: the missing quantity goes back to Store, which finds it under Tools To Buy again.
 * Nobody works out a request of the site again. So with rest (the order is closed) it stays open for another vendor, and with all it ends, because Purchase said that the site needs nothing more. */
function releaseNeeds_(o, lines, x, give) {
  const all = rows_('Purchase_Requirements').concat(rows_('Site_Requests')), change = { Purchase_Requirements: [], Site_Requests: [] };
  lines.forEach(function (l) {
    const r = l.requirementId ? all.filter(function (y) { return y.requirementId === l.requirementId && y.status !== 'Cancelled' && y.status !== 'Received'; })[0] : null;
    if (!r) return;
    const list = change[needTable_(r.requirementId)], back = give === 'all' || (give === 'rest' && list === change.Purchase_Requirements), rest = round_(l.qty - whole0_(l.accepted)), qty = back ? round_(r.qty - rest) : r.qty, got = whole0_(r.received);
    const other = whereIs_('Purchase_Order_Lines', 'requirementId', r.requirementId).filter(function (y) { return y.orderId !== o.orderId && y.released; }).map(function (y) { return findRow_('Purchase_Orders', 'orderId', y.orderId); }).filter(function (y) { return y && Q.ON_THE_WAY.indexOf(y.status) !== -1; })[0];
    if (qty <= 0) { list.push({ rec: r, data: { status: 'Cancelled', orderId: '' } }); return; }
    list.push({ rec: r, data: { qty: qty, orderId: other ? other.orderId : got ? r.orderId : '', quoteId: other ? r.quoteId : '', status: got >= qty ? 'Received' : got ? 'Part received' : other ? 'Ordered' : r.rfqId ? 'Enquiry' : 'Open' } });
  });
  NEEDS_IN.forEach(function (t) { x.many(t, change[t], 'Because of ' + o.orderId + ': ' + x.why); });
}
function closeOrder_(o, lines, x) {
  if (Q.FINAL.indexOf(o.status) !== -1 || !o.sentAt) refuse_(o.orderId + ' was not sent or is finished. ' + (o.sentAt ? '' : 'Cancel it instead.'));
  if (x.why.length < 3) refuse_('Write why the rest does not come.', 'BAD_INPUT');
  gateFree_(o, lines);
  if (!lines.some(function (l) { return l.accepted > 0; })) refuse_('Nothing of ' + o.orderId + ' has come. Cancel the order instead.');
  releaseNeeds_(o, lines, x, 'rest');
  return { status: 'Closed', endReason: x.why };
}
function cancelOrder_(o, lines, x) {
  if (Q.FINAL.indexOf(o.status) !== -1 && !(o.after && o.status === 'Received')) refuse_(o.orderId + ' is ' + o.status.toLowerCase() + '.');
  if (x.why.length < 3) refuse_('Give a reason for cancelling this order.', 'BAD_INPUT');
  if (o.after) return cancelAfter_(o, x);
  if (lines.some(function (l) { return l.accepted > 0; })) refuse_('A part of ' + o.orderId + ' has come. Close the order instead.');
  gateFree_(o, lines);
  if (moneyFor_(o.orderId)) refuse_('An advance was noted for ' + o.orderId + '. Note its return first by cancelling that payment.');
  if (whereIs_('Vendor_Bills', 'orderId', o.orderId).length) refuse_('A bill was entered for ' + o.orderId + '. Cancel that bill first.');
  const next = String(x.b.next || ''), needs = lines.some(function (l) { return l.requirementId; });
  if (needs && next !== 'vendor' && next !== 'store') refuse_('Say what happens now: ask another vendor, or give the requirement back.', 'BAD_INPUT');
  releaseNeeds_(o, lines, x, next === 'store' ? 'all' : '');
  if (next === 'vendor' && o.sentAt) {                                   // the rates are open again, so that another vendor can be chosen
    const items = {}, open = {}; lines.forEach(function (l) { if (l.itemId) items[l.itemId] = true; });
    const all = rowsWhere_('Quotes', 'itemId', function (v) { return items[v]; }), last = {};
    all.forEach(function (q) { if (q.status === 'Open') open[q.itemId] = true; if (q.status === 'Ordered') last[q.itemId] = q; });
    x.many('Quotes', Object.keys(last).filter(function (i) { return !open[i]; }).map(function (i) { return { rec: last[i], data: { status: 'Open' } }; }));
  }
  return { status: 'Cancelled', endReason: x.why };
}

// ---- What comes in at the Gate, and what Store accepts
/** An inward entry for an order. It takes the item from the order line, and never more than is still open. */
function orderEntry_(c) {
  const m = c.data;
  if (!m.orderLineId) { if (m.orderId) refuse_('Choose the item of ' + m.orderId + '.', 'BAD_INPUT'); m.noOrder = purchaseOpen_() && !m.challan; return; }
  if (m.challan) refuse_('Goods of an order do not come back on a challan.', 'BAD_INPUT');
  const l = known_('Purchase_Order_Lines', m.orderLineId, 'Order line'), o = known_('Purchase_Orders', l.orderId, 'Order'), left = Q.open(l, atGate_([l])[l.lineId]);
  if (m.orderId && m.orderId !== o.orderId) refuse_('That item is not on ' + m.orderId + '.', 'BAD_INPUT');
  if (Q.isWork(o)) refuse_(o.orderId + (o.kind === 'Service' ? ' is for a service. Nothing comes in for it, and Store confirms the work.' : ' is for repair or testing. A tool comes back on its challan, and Store confirms the work.'));
  if (Q.ON_THE_WAY.indexOf(o.status) === -1) refuse_(o.orderId + ' is ' + (Q.FINAL.indexOf(o.status) === -1 ? 'being changed by Purchase' : o.status.toLowerCase()) + '. Ask Purchase, or enter the goods as "It came without an order".');
  if (m.qty > left) refuse_((left ? 'Only ' + left + ' ' + l.unit : 'Nothing') + ' of ' + l.description + ' is open on ' + o.orderId + '. The rest stays on the truck, or Purchase changes the order.', 'BAD_INPUT');
  Object.assign(m, { orderId: o.orderId, itemCode: l.itemId, description: l.description, unit: l.unit, noOrder: false });
}
/** Store accepts goods of an order: the item of the order, and at most what the Gate has entered. Returns the requirement that they belong to. */
function orderAccept_(c, g) {
  const l = known_('Purchase_Order_Lines', g.orderLineId, 'Order line');
  if (c.data.itemId !== l.itemId) refuse_(g.ref + ' belongs to order ' + g.orderId + ' for ' + l.itemId + '. If something else came, do not accept it, and ask the Gate to enter it without an order.', 'BAD_INPUT');
  if (c.data.qty > g.qty) refuse_('The Gate entered ' + g.qty + ' ' + g.unit + '. Not more can be accepted.', 'BAD_INPUT');
  return l.requirementId;
}
/** May this acceptance still be taken back? */
function orderBack_(c) {
  if (!c.rec.orderLineId || !effectOf_('store', c.rec.recordId, 2)) return;
  const l = findRow_('Purchase_Order_Lines', 'lineId', c.rec.orderLineId), o = findRow_('Purchase_Orders', 'orderId', l.orderId);
  if (o.status === 'Closed') refuse_(o.orderId + ' is closed. This decision can no longer be taken back.');
  billedLess_(o, l, round_(l.accepted - c.rec.qty));
}
/** Refuses when passed bills already count on more than what would be left. */
function billedLess_(o, l, left) {
  const n = whereIs_('Vendor_Bills', 'orderId', o.orderId).reduce(function (s, b) { return s + (b.passedLines || []).reduce(function (t, p) { return p[0] === l.lineId ? t + p[1] : t; }, 0); }, 0);
  if (round_(n) > Q.units(l, left)) refuse_('A bill of ' + o.orderId + ' was passed for these goods. Purchase must cancel that bill first.');
}
function orderAccepted_(c) {
  const sign = c.operation === 'cancel' ? -1 : 1, l = findRow_('Purchase_Order_Lines', 'lineId', c.rec.orderLineId);
  if (sign > 0 ? c.rec.status === 'Rejected' : !effectOf_('store', c.rec.recordId, 2)) return;
  effect_(c, 2, 'Purchase_Order_Lines', l.recordId, function (x) { return { accepted: Math.max(0, round_(whole0_(x.accepted) + sign * c.rec.qty)), acceptedAt: sign > 0 ? now_() : x.acceptedAt }; });
  orderFollows_(c, 3, l.orderId);
}
/** Sent, Part received or Received. An order that is being changed keeps its status until it is sent again. */
function orderFollows_(c, n, orderId) {
  const o = findRow_('Purchase_Orders', 'orderId', orderId), lines = linesOf_(orderId);
  effect_(c, n, 'Purchase_Orders', o.recordId, function (x) { return Q.ON_THE_WAY.concat('Received').indexOf(x.status) === -1 ? {} : { status: Q.goodsState(lines) }; });
}
/** Store confirms that a repair, a test or a service is done. b.recordId: the order line, b.qty: how many are done in all. */
function workDone_(b, me) {
  const no = storeOrAdmin_(b, me); if (no) return no;
  const code = codeOf_(b), l = findRow_('Purchase_Order_Lines', 'recordId', String(b.recordId || '')), qty = C.clean({ type: 'n' }, b.qty);
  if (!l || l.status === 'Cancelled') throw fail_('NOT_FOUND', 'That line was not found.');
  const o = findRow_('Purchase_Orders', 'orderId', l.orderId), answer = function () { return { rows: shown_('Purchase_Order_Lines', [l], me).concat(shown_('Purchase_Orders', [findRow_('Purchase_Orders', 'orderId', l.orderId)], me)) }; };
  const c = { table: 'Purchase_Order_Lines', me: me, code: code, codes: {}, also: [], key: l.lineId, at: b.at };
  column_(D.HISTORY('store'), 'entryCode').forEach(function (x, i) { c.codes[x] = i + 2; });
  if (l.entryCode !== code) {
    if (me.mode !== D.MODES[me.seat][0] && me.mode !== 'Storekeeper') refuse_('This is not available in ' + me.mode + ' mode.');
    if (!Q.isWork(o)) refuse_('Goods are accepted from the Gate entry.');
    if (o.after) refuse_(o.orderId + ' was made after the purchase. There is nothing to confirm.');
    if (Q.ON_THE_WAY.concat('Received').indexOf(o.status) === -1) refuse_(o.orderId + ' is ' + o.status + '. The work can be confirmed when the order was sent.');
    if (typeof qty !== 'number' || qty < 0 || qty > l.qty) refuse_('Enter 0 to ' + l.qty + '.', 'BAD_INPUT');
    fullUnits_({ uom: l.unit }, qty);
    if (qty < whole0_(l.accepted)) billedLess_(o, l, qty);
    applyChange_('Purchase_Order_Lines', l, { accepted: qty, acceptedAt: qty ? now_() : '', doneBy: qty ? me.operator : '' }, code, me, text_(b.note, 300) || 'Work confirmed', b.at);
    audit_(me, 'WORK_CONFIRMED', o.orderId, l.description + ': ' + qty + ' of ' + l.qty + ' ' + l.unit, code);
  }
  orderFollows_(c, 0, l.orderId);
  /* A service never comes in at the Gate, so its request follows what is confirmed on the orders. */
  const r = l.requirementId ? findRow_('Site_Requests', 'requirementId', l.requirementId) : null;
  if (r && K.ASKED.concat('Received').indexOf(r.status) !== -1) { const n = orderedOf_(r).accepted; effect_(c, 1, 'Site_Requests', r.recordId, function () { return { received: n, receivedAt: n ? now_() : '', status: n >= r.qty ? 'Received' : n ? 'Part received' : 'Ordered' }; }); }
  return answer();
}

// ---- Bills of vendors
/** The same bill of a vendor is entered once in a financial year. */
function billOnce_(vendorId, billNo, billDate, but) {
  const no = sameText_(billNo), year = C.financialYear(billDate);
  if (!no) refuse_('Enter the bill number of the vendor.', 'BAD_INPUT');
  const twin = whereIs_('Vendor_Bills', 'vendorId', vendorId).filter(function (x) { return x.recordId !== but && sameText_(x.billNo) === no && C.financialYear(x.billDate) === year; })[0];
  if (twin) refuse_('Bill ' + twin.billNo + ' of this vendor is in the list already as ' + twin.billId + '.', 'IN_USE');
}
function checkVendorBill_(c) {
  const b = c.rec;
  const after = (findRow_('Purchase_Orders', 'orderId', b ? b.orderId : c.data.orderId) || {}).after;
  if (after && (!b || c.operation === 'cancel')) refuse_(b ? 'This bill and its order belong together. Cancel the order ' + b.orderId + ', and both are taken back.' : c.data.orderId + ' was made from one bill and takes no other.');
  if (c.operation === 'cancel') { if (b.paid > 0) refuse_('Something was paid on ' + b.billId + '. Cancel that payment first.'); return; }
  serverOnly_(c, BILL_BY_SERVER);
  fixed_(c, ['orderId']);
  if (b && (after || (b.status !== 'To check' && b.status !== 'On hold'))) { if (Object.keys(c.data).some(function (k) { return ['note', 'file', 'paper', 'paidBefore'].indexOf(k) === -1 && JSON.stringify(c.data[k]) !== JSON.stringify(b[k]); })) refuse_(after ? 'The figures of this bill are corrected on its order, ' + b.orderId + '.' : b.billId + ' is ' + b.status.toLowerCase() + '. Cancel it with a reason and enter it again.'); return; }
  const d = next_(c), o = known_('Purchase_Orders', d.orderId, 'Order');
  if (!o.sentAt && !o.after) refuse_(o.orderId + ' was not sent to the vendor yet.');
  c.data.vendorId = o.vendorId;
  if (c.data.facts !== undefined) { if (b) fixed_(c, ['facts']); else { c.data.facts = V.facts(c.data.facts); irnOnce_(c.data.facts); } }
  if (d.file && !/^[\w-]{16,60}$/.test(d.file)) refuse_('The file of the bill could not be read.', 'BAD_INPUT');
  if (!b || c.data.billNo !== undefined || c.data.billDate !== undefined) {
    billOnce_(o.vendorId, d.billNo, d.billDate, (b || {}).recordId);
  }
  if (b && c.data.lines === undefined && c.data.round === undefined) return;
  const lines = linesOf_(o.orderId), seen = {};
  if (!Array.isArray(d.lines) || !d.lines.length || d.lines.length > (o.after ? Q.MOST_AFTER : Q.MOST_LINES) + Q.MOST_CHARGES) refuse_('Enter what stands on the bill.', 'BAD_INPUT');
  c.data.lines = d.lines.map(function (x) {
    const l = Array.isArray(x) ? x : [], ref = String(l[0]), m = /^charge-(\d+)$/.exec(ref), name = m ? ((o.charges || [])[m[1]] || [])[0] : (lines.filter(function (y) { return y.lineId === ref; })[0] || {}).description;
    if (!name || seen[ref]) refuse_('A line of the bill is not on ' + o.orderId + ', or stands there twice.', 'BAD_INPUT');
    seen[ref] = true;
    const qty = m ? 1 : C.clean({ type: 'n' }, l[1]), rate = C.clean({ type: 'm' }, l[2]), gst = C.clean({ type: 'n' }, l[3]);
    const bad = C.problem({ type: 'n', heading: 'The quantity of ' + name, req: true, check: 'moreThan0' }, qty) || C.problem({ type: 'm', heading: 'The rate of ' + name, req: true, check: 'moreThan0' }, rate) || C.problem({ type: 'n', heading: 'The GST of ' + name, req: true, check: 'percent' }, gst);
    if (bad) refuse_(bad, 'BAD_INPUT');
    return [ref, qty, rate, gst];
  });
  const most = Q.roundMost(c.data.lines.map(function (l) { return { qty: l[1], gst: l[3] }; }));
  if (Math.abs(whole0_(d.round)) > most) refuse_('The total on the paper is Rs ' + Math.abs(d.round) + ' away from its lines. Only Rs ' + most + ' can be rounding. Correct the lines or the total.', 'BAD_INPUT');
  const x = Q.billCheck(o, lines, { lines: c.data.lines, round: d.round }, []).billed;
  Object.assign(c.data, { amount: x.amount, tax: x.tax, total: x.total }, b ? {} : { status: 'To check', paid: 0 });
}
/** The days on which Store accepted goods of a line, in the order of time. */
function gotDays_(o, l) {
  if (Q.isWork(o)) return l.acceptedAt ? [{ day: indiaDay_(l.acceptedAt), qty: l.accepted }] : [];
  return rowsWhere_('Gate_Acceptance', 'orderLineId', function (v) { return v === l.lineId; }).filter(function (a) { return a.status === 'Accepted' || a.status === 'Corrected'; }).sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; }).map(function (a) { return { day: indiaDay_(a.createdAt), qty: a.qty }; });
}
/** b.step: pass (the allowed amount is worked out here, whatever the page shows), hold (b.reason) or review. b.decisions: [[finding, reason]], with pass or review. A bill with an open finding is not passed. */
function billStep_(b, me) {
  const no = purchaseOrAdmin_(b, me); if (no) return no;
  const code = codeOf_(b), bill = findRow_('Vendor_Bills', 'recordId', String(b.recordId || '')), why = text_(b.reason, 500);
  if (['pass', 'hold', 'review'].indexOf(b.step) === -1) throw fail_('BAD_INPUT', 'Unknown step.');
  if (!bill) throw fail_('NOT_FOUND', 'That bill was not found.');
  const answer = function () { return { key: bill.billId, status: bill.status, rows: shown_('Vendor_Bills', [bill], me) }; };
  if (bill.entryCode === code) return answer();
  if (Number(b.version) !== bill.version) throw fail_('CLASH', bill.billId + ' was changed in the meantime. Look at it again.');
  if (bill.status !== 'To check' && bill.status !== 'On hold') refuse_(bill.billId + ' is ' + bill.status.toLowerCase() + '.');
  if (b.step === 'hold') {
    if (why.length < 3) refuse_('Write why the bill waits.', 'BAD_INPUT');
    applyChange_('Vendor_Bills', bill, { status: 'On hold', reason: why }, code, me, why, b.at);
    audit_(me, 'VENDOR_BILL_HELD', bill.billId, why, code);
    return answer();
  }
  if (b.step === 'review') {
    const r = reviewOf_(bill, b.decisions || [], me);
    if (!r.added) refuse_('Write a reason for at least one finding.', 'BAD_INPUT');
    applyChange_('Vendor_Bills', bill, { review: r.review }, code, me, '', b.at);
    audit_(me, 'BILL_FINDING_DECIDED', bill.billId, r.review.slice(-r.added).map(function (x) { return x[1] + ': ' + x[2]; }).join('. '), code);
    return answer();
  }
  passBill_(bill, code, me, why, b.at, '', b.decisions);
  return answer();
}
/** Passes what is allowed. all: the reason of Admin, when a bill is passed together with its order. Then only a bill that matches to the paisa is passed, and otherwise nothing happens. */
function passBill_(bill, code, me, why, at, all, decisions) {
  const o = findRow_('Purchase_Orders', 'orderId', bill.orderId), lines = linesOf_(o.orderId), others = whereIs_('Vendor_Bills', 'orderId', o.orderId).filter(function (x) { return x.recordId !== bill.recordId; });
  if (o.after && !all && Q.WITH_GOODS.indexOf(o.status) === -1) refuse_('Admin has not approved ' + o.orderId + ' yet.');
  const x = Q.billCheck(o, lines, bill, others), vendor = findRow_('Vendors', 'vendorId', o.vendorId), today = C.todayIndia();
  if (all && x.lines.some(function (l) { return l.bad.length; })) return;
  if (!(x.pass.total > 0)) refuse_('Nothing of this bill can be passed yet. ' + x.lines.map(function (l) { return l.name + ': ' + (l.bad.join(', ') || 'nothing'); }).join('. ').slice(0, 300) + '.');
  const seen = reviewOf_(bill, decisions, me, all);
  refuseOpen_(bill, seen.left);
  const days = x.lines.map(function (l) { const line = lines.filter(function (y) { return y.lineId === l.ref; })[0]; return line && l.passQty ? Q.firstDay(gotDays_(o, line), l.before / (line.times || 1)) : ''; }).filter(String).sort();
  const from = o.after ? bill.billDate : o.kind === 'Hire' ? [days[0] || today, bill.billDate].sort()[1] : days[0] || today;                      // hire is paid for the time that has passed, so its bill counts
  const advance = Math.min(Math.max(0, Q.openAdvance(o.orderId, whereIs_('Vendor_Payments', 'orderId', o.orderId), others)), x.pass.total);
  applyChange_('Vendor_Bills', bill, { review: seen.review.length ? seen.review : '', status: advance >= x.pass.total ? 'Paid' : 'Passed', reason: '', passed: x.pass.total, advance: advance || '', paid: 0, dueDate: Q.addDays(from, Q.payDays(vendor, o)), passedBy: me.operator, passedAt: now_(),
    passedLines: x.lines.filter(function (l) { return l.passQty > 0 && l.passAmount > 0; }).map(function (l) { return [l.ref, l.passQty, l.passRate, l.passAmount, l.passTax]; }) }, code, me, why, at);
  audit_(me, 'VENDOR_BILL_PASSED', bill.billId, 'Rs ' + x.pass.total + ' of Rs ' + x.billed.total + (advance ? ', advance Rs ' + advance + ' taken off' : '') + (seen.added ? '. ' + seen.review.slice(-seen.added).map(function (r) { return r[1] + ': ' + r[2]; }).join('. ') : ''), code);
}

// ---- Payments and advances. The portal notes them and moves no money.
function checkVendorPayment_(c) {
  const p = c.rec;
  if (c.operation === 'cancel') {
    if (p.kind === 'Advance' && Q.openAdvance(p.orderId, whereIs_('Vendor_Payments', 'orderId', p.orderId), whereIs_('Vendor_Bills', 'orderId', p.orderId)) < Q.paid(p)) refuse_('A bill has used this advance already. Cancel that bill first.');
    return;
  }
  if (p) { fixed_(c, ['kind', 'orderId', 'billId', 'vendorId', 'amount', 'tds'], 'The amount of a payment is not edited. Cancel it with a reason and enter it again.'); return; }
  const d = c.data, sum = Q.paid(d);
  if (!(d.amount > 0)) refuse_('Enter the amount that was paid.', 'BAD_INPUT');
  if (d.kind === 'Bill') {
    const b = known_('Vendor_Bills', d.billId, 'Bill'), left = Q.payable(b);
    if (Q.PASSED.indexOf(b.status) === -1) refuse_(b.billId + ' is not passed for payment yet.');
    if (sum > left) refuse_((left ? 'Only Rs ' + left : 'Nothing') + ' is left to pay on ' + b.billId + '.', 'BAD_INPUT');
    Object.assign(d, { orderId: b.orderId, vendorId: b.vendorId });
    return;
  }
  const o = known_('Purchase_Orders', d.orderId, 'Order');
  if (d.billId) refuse_('An advance belongs to an order, not to a bill.', 'BAD_INPUT');
  if (['Approved'].concat(Q.ON_THE_WAY).indexOf(o.status) === -1) refuse_(Q.FINAL.indexOf(o.status) === -1 ? 'Admin has not approved ' + o.orderId + '. An advance needs an approved order.' : o.orderId + ' is ' + o.status.toLowerCase() + '. Pay its bill instead.');
  const left = Q.paiseSum(o.total, -moneyFor_(o.orderId));
  if (sum > left) refuse_((left > 0 ? 'Only Rs ' + left : 'Nothing') + ' of ' + o.orderId + ' is not paid yet. An advance can never be more than the order.', 'BAD_INPUT');
  d.vendorId = o.vendorId;
}
function afterVendorPayment_(c) {
  const b = c.rec.kind === 'Bill' && c.operation !== 'update' ? findRow_('Vendor_Bills', 'billId', c.rec.billId) : null, sign = c.operation === 'cancel' ? -1 : 1;
  if (b) effect_(c, 0, 'Vendor_Bills', b.recordId, function (x) {
    const paid = Math.max(0, Q.paiseSum(whole0_(x.paid), sign * Q.paid(c.rec)));
    return { paid: paid, status: Q.paiseSum(whole0_(x.passed), -whole0_(x.advance), -paid) <= 0 ? 'Paid' : paid ? 'Part paid' : 'Passed' };
  });
}

/** One file with the records of Purchase, for the computer of Purchase. */
function purchaseExport_(b, me) {
  const out = {};
  PURCHASE_TABLES.forEach(function (t) { const names = readable_(t, me.seat); out[t] = rows_(t).map(function (r) { const x = {}; names.forEach(function (n) { if (r[n] !== '') x[n] = r[n]; }); return x; }); });
  audit_(me, 'EXPORT', 'Purchase backup', PURCHASE_TABLES.length + ' tables');
  return { file: { system: 'BALSONS v2027', kind: 'Purchase backup', environment: ENVIRONMENT, savedAt: now_(), tables: out } };
}
