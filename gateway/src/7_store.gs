// ===========================================================================
// PART 7. Store: items, loans, tool passes, counts, quotes, hire, kits and the catalogue file
// ===========================================================================
Object.assign(RULES, {
  Tools: { check: checkTool_, after: afterTool_ }, Loans: { check: checkLoan_, after: afterLoan_ }, Loan_Returns: { check: checkReturn_, after: afterReturn_ },
  Tool_Passes: { check: checkPass_, after: afterPass_ }, Gate_Acceptance: { check: checkAcceptance_, after: afterAcceptance_ }, Stock_Counts: { check: checkCount_, after: afterCount_ },
  Quotes: { check: checkQuote_, after: afterQuote_ }, Rfqs: { check: checkRfq_, after: afterRfq_ }, Purchase_Requirements: { check: checkRequirement_ }, Rentals: { check: checkRental_ }, Kits: { check: checkKit_ }, HSE_Gaps: { check: checkGap_ }
});
const BUYER_FIELDS = ['hsn', 'unitPrice', 'buyOrRent'], PRICE_FIELDS = ['hsn', 'unitPrice'];      // what the Procurement mode, and what the Purchase seat may change

/** Is this seat in its full working mode? */
function whole_(me) { return me.mode === D.MODES[me.seat][0]; }
function onlyWhole_(me, what) { if (!whole_(me)) refuse_(what + ' needs the Full access mode.'); }
function fullUnits_(tool, qty) { if (qty % 1 !== 0 && C.DECIMAL_UNITS.indexOf(tool.uom) === -1) refuse_('Quantity can have decimals only for ' + C.DECIMAL_UNITS.join(', ') + '.', 'BAD_INPUT'); }
function reason_(c) { return text_(c.reason || c.data.reason || c.data.note, 500); }

// ---- Items
function checkTool_(c) {
  serverOnly_(c, ['qtyConfirmedBy', 'qtyConfirmedAt']);
  const is = c.rec || {}, promoted = c.operation === 'create' && !!c.data.gapId;
  if (c.me.seat === 'purchase' && (c.operation !== 'update' || Object.keys(c.data).some(function (k) { return PRICE_FIELDS.indexOf(k) === -1; }))) refuse_('Purchase can change only the HSN and the last price of an item. The rest belongs to Store.');
  if (c.me.mode === 'Procurement' && !promoted && (c.operation !== 'update' || Object.keys(c.data).some(function (k) { return BUYER_FIELDS.indexOf(k) === -1; }))) refuse_('In Procurement mode only the HSN, the unit price and buy or rent can be changed.');
  if (c.operation === 'cancel') {
    onlyWhole_(c.me, 'Cancelling an item');
    if (live_('Loans', 'itemId', is.itemId).some(function (l) { return l.status === 'Open'; })) refuse_(is.itemId + ' is still on loan. Take it back first.');
    if (live_('Tool_Passes', 'itemId', is.itemId).some(function (p) { return K.ON_THE_WAY.indexOf(p.status) !== -1; })) refuse_(is.itemId + ' is still out on a tool pass. Accept it back first.');
    if (live_('Rentals', 'itemId', is.itemId).some(function (r) { return r.status === 'Active'; })) refuse_(is.itemId + ' is still on hire. End the hire first.');
    const need = live_('Purchase_Requirements', 'itemId', is.itemId).filter(function (r) { return K.ASKED.indexOf(r.status) !== -1; })[0], orders = {};
    if (need) refuse_(is.itemId + ' is still asked for on ' + need.requirementId + '. Finish or cancel that first.');
    live_('Purchase_Order_Lines', 'itemId', is.itemId).forEach(function (l) { orders[l.orderId] = true; });      // its goods could not be accepted any more
    const order = Object.keys(orders).map(function (o) { return findRow_('Purchase_Orders', 'orderId', o); }).filter(function (o) { return o && Q.FINAL.indexOf(o.status) === -1; })[0];
    if (order) refuse_(is.itemId + ' stands on ' + order.orderId + ', which is not finished. Purchase closes or cancels that order first.');
    return;
  }
  if (c.operation === 'create' && c.data.itemId) c.data.itemId = c.data.itemId.toUpperCase();
  if (c.data.itemId && !/^[A-Z]{2,6}-\d{3,}$/.test(c.data.itemId)) refuse_('An item code has 2 to 6 letters, a dash and at least 3 digits, for example HF-262.', 'BAD_INPUT');
  if (C.isOther(c.data.itemId)) refuse_('Codes with BUY belong to the other goods of Purchase. Take another code.', 'BAD_INPUT');
  if (c.data.category !== undefined && c.data.category !== is.category && !D.SERIES.ITEM.letters[c.data.category]) refuse_('Choose one of the 7 Store categories.', 'BAD_INPUT');
  if (is.certRequired && c.data.certRequired === false) onlyWhole_(c.me, 'Taking the certificate off an item');
  fixed_(c, ['gapId'], 'The link to the safety list cannot be changed.');
  if (promoted && known_('HSE_Gaps', c.data.gapId, 'Safety item').status !== 'Open') refuse_('This safety item is already in the catalogue.', 'IN_USE');
  if (c.data.needQty !== undefined && c.data.needQty !== (c.rec ? is.needQty : '')) { onlyWhole_(c.me, 'Changing how many are needed'); if (typeof c.data.needQty === 'number') fullUnits_(next_(c), c.data.needQty); }
  if (c.data.qty === undefined || (c.rec && c.data.qty === is.qty && !(is.qty === 0 && !C.entered(is)))) return;      // 0 typed on an item without an entered stock says: nothing is there
  if (c.data.qty === '') c.data.qty = C.TBD;
  if (c.rec && typeof is.qty === 'number') onlyWhole_(c.me, 'Changing a confirmed quantity by hand');
  if (typeof c.data.qty === 'number' && promoted) return;             // a safety item that is needed. Nobody has entered its stock yet
  if (typeof c.data.qty === 'number') { c.data.qtyConfirmedBy = c.me.operator; c.data.qtyConfirmedAt = now_(); return; }
  if (c.data.qty !== C.TBD || !c.rec) return;
  if (C.entered(is) && text_(c.reason, 500).length < 3) refuse_('Give a reason for setting a confirmed count back to TBD.', 'BAD_INPUT');
  c.data.qtyConfirmedBy = ''; c.data.qtyConfirmedAt = '';
}
/** An item from the list of safety additions marks its line there, and frees it again when the item is cancelled. */
function afterTool_(c) {
  const gap = c.rec.gapId && c.operation !== 'update' ? findRow_('HSE_Gaps', 'gapId', c.rec.gapId) : null, id = c.rec.itemId;
  if (gap) effect_(c, 0, 'HSE_Gaps', gap.recordId, function (g) { return c.operation === 'create' ? { status: 'Added', promoted: id } : g.promoted === id ? { status: 'Open', promoted: '' } : {}; });
}
function checkGap_(c) {
  serverOnly_(c, ['promoted']);
  if (c.data.status === 'Added' && (c.rec || {}).status !== 'Added') refuse_('A safety item is added with the button Add to the catalogue.', 'BAD_INPUT');
  if (c.rec && c.rec.status === 'Added') refuse_('This safety item is in the catalogue as ' + c.rec.promoted + '. Change it there.');
}
function moveStock_(c, n, itemId, by) {
  const tool = findRow_('Tools', 'itemId', itemId);
  if (tool) effect_(c, n, 'Tools', tool.recordId, function (t) { return t.qty === C.TBD || !by ? {} : { qty: Math.max(0, round_(t.qty + by)) }; });
}
function enough_(itemId, qty, what) { const t = findRow_('Tools', 'itemId', itemId); if (t && t.qty !== C.TBD && t.qty < qty) refuse_(!C.entered(t) ? 'The stock of ' + itemId + ' is not entered yet. Enter it on Tools We Have first.' : 'Only ' + t.qty + ' ' + t.uom + ' of ' + itemId + ' in stock. ' + what); }

// ---- Loans to workers, and what comes back
function checkLoan_(c) {
  serverOnly_(c, ['back']);
  if (c.operation === 'cancel') { if (backBefore_(c.rec.loanId)) refuse_('Something of ' + c.rec.loanId + ' was already returned. Take that return back first.'); return; }
  if (c.data.signature && !/^[\w-]{16,60}$/.test(c.data.signature)) refuse_('The signature could not be read.', 'BAD_INPUT');
  if (c.operation === 'update') {
    fixed_(c, ['itemId', 'empId', 'qty', 'issued']);
    if (c.rec.status === 'Returned') refuse_('This issue was already returned.');
    if (c.data.status === 'Returned') { c.data.back = c.rec.qty; if (!c.data.returned) c.data.returned = C.clean({ type: 't' }, c.at) || now_(); }
    return;
  }
  const tool = known_('Tools', c.data.itemId, 'Item'), worker = known_('Employees', c.data.empId, 'Worker');
  const bad = C.issueProblem(tool, worker, c.data.qty);
  if (bad) refuse_(bad);
  c.data.status = 'Open'; c.data.returned = '';
  if (!c.data.issued) c.data.issued = C.clean({ type: 't' }, c.at) || now_();
}
/** What came back in parts before. */
function backBefore_(loanId) { return round_(live_('Loan_Returns', 'loanId', loanId).reduce(function (n, r) { return n + r.qty; }, 0)); }
function afterLoan_(c) {
  if (c.operation === 'create') moveStock_(c, 0, c.rec.itemId, -c.rec.qty);
  else if (c.operation === 'cancel') { if (!c.rec.returned) moveStock_(c, 0, c.rec.itemId, c.rec.qty); }
  else if (c.data.status === 'Returned') moveStock_(c, 0, c.rec.itemId, round_(c.rec.qty - backBefore_(c.rec.loanId)));
}
function checkReturn_(c) {
  if (c.operation === 'update') refuse_('A return cannot be edited. Cancel it with a reason and enter it again.');
  const loan = known_('Loans', (c.rec || c.data).loanId, 'Loan');
  if (c.operation === 'cancel') {
    const w = findRow_('Employees', 'empId', loan.empId);
    if (w && w.status === 'Exited') refuse_(w.name + ' has left. This return can no longer be taken back.');
    if (effectOf_('store', c.rec.recordId, 1)) enough_(loan.itemId, c.rec.qty, 'The return can no longer be taken back.');
    return;
  }
  if (loan.status !== 'Open') refuse_(loan.loanId + ' was already returned.');
  const open = C.held(loan), good = c.data.condition === 'Good';
  if (!(c.data.qty > 0) || c.data.qty > open) refuse_('Enter more than 0 and at most ' + open + ', which is still on ' + loan.loanId + '.', 'BAD_INPUT');
  fullUnits_(known_('Tools', loan.itemId, 'Item'), c.data.qty);
  if (c.data.stocked === undefined) c.data.stocked = good;
  if (c.data.condition === 'Lost' && c.data.stocked) refuse_('A lost item cannot go back into the stock.', 'BAD_INPUT');
  if ((c.data.condition === 'Lost' || c.data.condition === 'Damaged') && text_(c.data.note, 500).length < 3) refuse_('Write what happened to the item.', 'BAD_INPUT');
  c.data.status = 'Active';
  if (!c.data.at) c.data.at = C.clean({ type: 't' }, c.at) || now_();
}
function afterReturn_(c) {
  const loan = findRow_('Loans', 'loanId', c.rec.loanId), sign = c.operation === 'cancel' ? -1 : 1, r = c.rec;
  effect_(c, 0, 'Loans', loan.recordId, function (l) {
    const back = Math.max(0, round_((l.back || 0) + sign * r.qty)), all = back >= l.qty;
    return { back: back, status: all ? 'Returned' : 'Open', returned: all ? r.at : '', condition: sign > 0 ? r.condition : '' };
  });
  if (sign > 0 ? r.stocked : effectOf_('store', r.recordId, 1)) moveStock_(c, 1, loan.itemId, sign * r.qty);
}

// ---- Tool passes for an outside party. The Gate sends them out with a returnable challan.
function checkPass_(c) {
  const p = c.rec, today = C.todayIndia();
  if (c.operation === 'cancel') { if (p.status !== 'At gate') refuse_(p.passId + ' is ' + p.status.toLowerCase() + '. Only a pass that has not left can be cancelled.'); return; }
  serverOnly_(c, ['challanNo', 'returned', 'accepted']);
  if (c.data.due && c.data.due < today && c.data.due !== (p || {}).due) refuse_('The return date cannot be in the past.', 'BAD_INPUT');
  if (!p) {
    const bad = C.issueProblem(known_('Tools', c.data.itemId, 'Item'), null, c.data.qty);
    if (bad) refuse_(bad);
    if (!c.data.due) refuse_('Enter the date on which the item is expected back.', 'BAD_INPUT');
    c.data.status = 'At gate'; c.data.acceptedQty = ''; c.data.condition = '';
    return;
  }
  fixed_(c, ['itemId', 'qty']);
  if (p.status === 'Accepted') refuse_(p.passId + ' is closed.');
  if (c.data.issuedTo !== undefined && p.status !== 'At gate') fixed_(c, ['issuedTo'], p.passId + ' has already left with this name.');
  if (c.data.status === undefined || c.data.status === p.status) { delete c.data.acceptedQty; delete c.data.condition; return; }
  if (c.data.status !== 'Accepted') refuse_('The Gate sends a pass out and takes it back. Store only accepts it.', 'BAD_INPUT');
  if (p.status === 'At gate') refuse_(p.passId + ' has not left yet. Cancel it instead.');
  if (c.data.acceptedQty === undefined || c.data.acceptedQty === '') c.data.acceptedQty = p.qty;
  if (typeof c.data.acceptedQty !== 'number' || c.data.acceptedQty < 0 || c.data.acceptedQty > p.qty) refuse_('Enter 0 to ' + p.qty + '.', 'BAD_INPUT');
  fullUnits_(known_('Tools', p.itemId, 'Item'), c.data.acceptedQty);
  if (reason_(c).length < 3) {
    if (p.status === 'Out') refuse_('The Gate has not recorded the return of ' + p.passId + '. Give a reason to accept it anyway.', 'BAD_INPUT');
    if (c.data.acceptedQty < p.qty) refuse_('Give a reason for the quantity that did not come back.', 'BAD_INPUT');
  }
  if (!c.data.condition) c.data.condition = 'Good';
  c.data.accepted = now_();
}
function afterPass_(c) {
  if (c.operation === 'create') moveStock_(c, 0, c.rec.itemId, -c.rec.qty);
  else if (c.operation === 'cancel') moveStock_(c, 0, c.rec.itemId, c.rec.qty);
  else if (c.data.status === 'Accepted') moveStock_(c, 0, c.rec.itemId, c.rec.acceptedQty);
}

// ---- What the Gate has entered
function gateEntry_(ref) { return findRow_('Material_Inward', 'ref', ref) || findRow_('Material_Outward', 'ref', ref); }
/** Stock changes only here: when Store accepts what the Gate has entered. */
function checkAcceptance_(c) {
  serverOnly_(c, ['requirementId', 'orderLineId']);
  if (c.operation === 'update') refuse_('A decision cannot be edited. Cancel it with a reason and decide again.');
  if (c.operation === 'cancel') { if (!/^OUT-/.test(c.rec.gateRef) && effectOf_('store', c.rec.recordId, 0)) enough_(c.rec.itemId, c.rec.qty, 'This decision can no longer be taken back.'); orderBack_(c); return; }
  const g = gateEntry_(c.data.gateRef), status = c.data.status || 'Accepted';
  if (!g || g.status === 'Cancelled') refuse_('The Gate entry ' + text_(c.data.gateRef, 40) + ' was not found.', 'BAD_INPUT');
  const ch = g.challan ? findRow_('Challans', 'ref', g.challan) : null, pass = g.passId || (ch && ch.passId);
  if (pass) refuse_(g.ref + ' belongs to tool pass ' + pass + '. Accept the item on the pass, so that it is counted once.');
  if (live_('Gate_Acceptance', 'gateRef', g.ref).length) refuse_('The Gate entry ' + g.ref + ' was already decided.', 'IN_USE');
  if (status !== 'Accepted' && text_(c.data.reason, 500).length < 3) refuse_('Give a reason.', 'BAD_INPUT');
  if (g.orderLineId) c.data.orderLineId = g.orderLineId;
  if (status === 'Rejected') return;
  if (status === 'Accepted') {
    if (!g.itemCode) refuse_(g.ref + ' has no item code. Correct it by choosing the item.', 'BAD_INPUT');
    if ((c.data.itemId && c.data.itemId !== g.itemCode) || (c.data.qty !== undefined && c.data.qty !== '' && c.data.qty !== g.qty)) refuse_('To change the item or the quantity, correct the entry and give a reason.', 'BAD_INPUT');
    c.data.itemId = g.itemCode; c.data.qty = g.qty;
  }
  const tool = bought_(c.data.itemId), other = C.isOther(c.data.itemId);
  if (other && /^OUT-/.test(g.ref)) refuse_(tool.name + ' is not kept in the stock, so nothing can leave the stock.', 'BAD_INPUT');
  if (!(c.data.qty > 0)) refuse_('Quantity must be more than 0.', 'BAD_INPUT');
  fullUnits_(tool, c.data.qty);
  if (status === 'Accepted' && !C.sameUnit(g.unit, tool.uom)) refuse_('The Gate entered ' + g.unit + ' and the ' + (other ? 'Purchase' : 'Store') + ' list has ' + tool.uom + '. Correct the quantity and give a reason.', 'BAD_INPUT');
  if (/^OUT-/.test(g.ref) && tool.qty !== C.TBD && c.data.qty > tool.qty) refuse_('Only ' + tool.qty + ' ' + tool.uom + ' of ' + tool.itemId + ' in stock. The entry stays in the list.');
  c.data.requirementId = g.orderLineId ? orderAccept_(c, g) : /^IN-/.test(g.ref) && !g.challan ? requirementFor_(tool.itemId, g.noOrder) : '';      // material that comes back on a challan was not bought
}
function afterAcceptance_(c) {
  const sign = /^OUT-/.test(c.rec.gateRef) ? -1 : 1;
  if (c.operation === 'create' && c.rec.status !== 'Rejected' && !C.isOther(c.rec.itemId)) moveStock_(c, 0, c.rec.itemId, sign * c.rec.qty);
  if (c.operation === 'cancel' && effectOf_('store', c.rec.recordId, 0)) moveStock_(c, 0, c.rec.itemId, -sign * c.rec.qty);
  if (c.operation !== 'update') receive_(c, c.operation === 'cancel' ? -1 : 1);
  if (c.rec.orderLineId) orderAccepted_(c);
}

// ---- Stock counts. The difference is worked out here and moves the stock only after approval.
function checkCount_(c) {
  serverOnly_(c, ['expected', 'difference', 'first']);
  if (c.rec && c.rec.status === 'Approved') refuse_(c.rec.countId + ' is approved. Make a new count to correct the stock again.');
  if (c.operation === 'cancel') return;
  fixed_(c, ['itemId', 'sheet']);
  const x = next_(c), tool = known_('Tools', x.itemId, 'Item');
  if (typeof x.counted !== 'number') refuse_('Enter what was counted.', 'BAD_INPUT');
  if (!c.rec && live_('Stock_Counts', 'itemId', x.itemId).some(function (o) { return o.status === 'Draft'; })) refuse_(x.itemId + ' has already been counted. Change that count or approve it.', 'IN_USE');
  if (!c.rec || (c.data.counted !== undefined && c.data.counted !== c.rec.counted)) {
    fullUnits_(tool, x.counted);
    c.data.expected = tool.qty; c.data.first = !C.entered(tool); c.data.difference = tool.qty === C.TBD ? '' : round_(x.counted - tool.qty);
  }
  if (!c.rec) { c.data.status = 'Draft'; return; }
  if (c.data.status !== 'Approved') return;
  onlyWhole_(c.me, 'Approving a count');
  const now = next_(c), again = ' The stock of ' + tool.itemId + ' has changed since the count. Count it again.';
  if (now.expected === C.TBD ? tool.qty !== C.TBD : tool.qty === C.TBD || tool.qty + now.difference < 0 || !!now.first && C.entered(tool)) refuse_(again.trim());
  if (now.difference && !now.first && text_(now.reason, 500).length < 3) refuse_('Give a reason for the difference of ' + tool.itemId + '.', 'BAD_INPUT');
}
function afterCount_(c) {
  if (c.operation !== 'update' || c.data.status !== 'Approved') return;
  const x = c.rec, tool = findRow_('Tools', 'itemId', x.itemId);
  effect_(c, 0, 'Tools', tool.recordId, function (t) { return { qty: x.expected === C.TBD ? x.counted : Math.max(0, round_(t.qty + x.difference)), qtyConfirmedBy: c.me.operator, qtyConfirmedAt: now_() }; });
}

// ---- Buying: quotes, requests for quotation and hire
function oneOpen_(c, itemId, status, what) {
  if (live_(c.table, 'itemId', itemId).some(function (x) { return x.status === status && x.recordId !== (c.rec || {}).recordId; })) refuse_(itemId + ' already has ' + what + '. Change that one.', 'IN_USE');
}
function checkQuote_(c) {
  if (c.operation === 'cancel') return;
  fixed_(c, ['itemId']);
  const q = next_(c);
  if (!c.rec) bought_(q.itemId);
  if (c.data.status === 'Ordered' && (c.rec || {}).status !== 'Ordered' && purchaseOpen_()) refuse_('A quote is marked as ordered when its order is sent.', 'BAD_INPUT');
  if ((q.status || 'Open') === 'Open') oneOpen_(c, q.itemId, 'Open', 'an open quote');
  if (c.data.vendorRates === undefined || c.data.vendorRates === '') return;
  if (!Array.isArray(c.data.vendorRates) || c.data.vendorRates.length > 3) refuse_('A quote compares up to 3 vendors.', 'BAD_INPUT');
  c.data.vendorRates = [0, 1, 2].map(function (i) {
    const v = c.data.vendorRates[i] || {}, rate = C.clean({ type: 'm' }, v.rate), day = C.clean({ type: 'd' }, v.date);
    const bad = C.problem({ type: 'm', heading: 'The rate of vendor ' + 'ABC'[i] }, rate) || C.problem({ type: 'd', heading: 'The quote date of vendor ' + 'ABC'[i] }, day);
    if (bad) refuse_(bad, 'BAD_INPUT');
    const vendor = v.vendorId ? known_('Vendors', v.vendorId, 'Vendor') : null;
    return Object.assign({ name: vendor ? vendor.name : text_(v.name, 80), rate: rate, date: day }, vendor ? { vendorId: vendor.vendorId } : {});
  });
}
/** lines: [[item code, quantity or TBD, unit, HSN, lowest rate, GST %]] as they stood on that day. */
function checkRfq_(c) {
  if (c.operation === 'update') refuse_('A request for quotation is not edited. Cancel it and make a new one.');
  if (c.operation === 'cancel') return;
  const l = c.data.lines, known = {};
  column_('Tools', 'itemId').concat(column_('Buy_Items', 'itemId')).forEach(function (id) { known[id] = true; });
  if (!Array.isArray(l) || !l.length || l.length > 400 || l.some(function (x) { return !Array.isArray(x) || x.length !== 6 || !known[x[0]] || (x[1] !== C.TBD && typeof x[1] !== 'number'); })) refuse_('Choose the items of the request again.', 'BAD_INPUT');
  if (!c.data.date) c.data.date = C.todayIndia();
  if (c.data.vendorId) { const v = known_('Vendors', c.data.vendorId, 'Vendor'); if (v.status !== 'Active') refuse_(v.name + ' is blocked.'); c.data.vendor = v.name; }
  c.data.status = 'Sent';
}
function checkRental_(c) {
  if (c.operation === 'cancel') return;
  fixed_(c, ['itemId']);
  const r = next_(c);
  if (!c.rec) known_('Tools', r.itemId, 'Item');
  if ((r.status || 'Active') === 'Active') oneOpen_(c, r.itemId, 'Active', 'a hire that is running');
  if (c.data.status === 'Ended' && !r.hireEnd) c.data.hireEnd = C.todayIndia();
}

// ---- Crew kits
function checkKit_(c) {
  if (c.operation === 'cancel') return;
  const k = next_(c), had = (c.rec && c.rec.kitItems) || [];
  if (live_('Kits', 'name', k.name).some(function (x) { return x.recordId !== (c.rec || {}).recordId; })) refuse_('A kit with the name ' + k.name + ' exists already.', 'IN_USE');
  if (c.data.kitItems === undefined && c.rec) return;
  const list = c.data.kitItems;
  if (!Array.isArray(list) || !list.length || list.length > 60 || list.some(function (x, i) { return typeof x !== 'string' || list.indexOf(x) !== i; })) refuse_('Choose 1 to 60 different items for the kit.', 'BAD_INPUT');
  list.filter(function (x) { return had.indexOf(x) === -1; }).forEach(function (x) { const bad = C.lockedWhy(known_('Tools', x, 'Item')); if (bad) refuse_(bad.replace('It cannot be issued.', 'It cannot be put into a kit.')); });
}

// ---------------------------------------------------------------------------
// The whole Store workspace: activity, backup, import and reset
// ---------------------------------------------------------------------------
/** The last events of the Store or of Purchase, newest first: changes to records, and what else this seat did. */
function storeLog_(b, me) {
  const mine = me.seat === 'purchase' ? function (t) { return PURCHASE_TABLES.indexOf(t) !== -1; } : function (t) { return !(D.TABLES[t] || {}).owner; };      // orders, vendors and bills hold prices, which Store does not see
  const last = function (table, count) { const sh = sheet_(table), end = sh.getLastRow(), cols = D.columns(table); if (end < 2) return []; const from = Math.max(2, end - count + 1); return sh.getRange(from, 1, end - from + 1, cols.length).getValues().map(function (l) { return toObject_(cols, l, 0); }); };
  const words = { create: 'Added', update: 'Changed', number: 'Changed', cancel: 'Cancelled' }, names = {};
  const nameOf = function (t, id) {
    if (!D.TABLES[t]) return ['', ''];
    if (!names[t]) { names[t] = {}; const keys = column_(t, D.TABLES[t].key), items = D.field(t, 'itemId') ? column_(t, 'itemId') : keys; column_(t, 'recordId').forEach(function (r, i) { names[t][r] = [keys[i], items[i]]; }); }
    return names[t][id] || ['', ''];
  };
  const value = function (v) { return v === '' || v === undefined || v === null ? '(empty)' : typeof v === 'object' ? 'changed' : v === true ? 'Yes' : v === false ? 'No' : String(v); };
  const list = last(D.HISTORY('store'), 1500).filter(function (h) { return h.entryCode.indexOf('~') === -1 && mine(h.table); }).slice(-300).map(function (h) {
    const n = nameOf(h.table, h.recordId), what = Object.keys(h.changes || {}).filter(function (k) { return D.field(h.table, k) && k !== 'signature'; }).slice(0, 6).map(function (k) { const v = h.changes[k]; return D.field(h.table, k).heading + ': ' + (h.operation === 'update' && Array.isArray(v) ? value(v[0]) + ' to ' + value(v[1]) : value(v)); });
    return { time: h.madeAt || h.savedAt, operator: h.operator, mode: h.mode || (h.seat === 'admin' ? 'Admin' : ''), action: words[h.operation] + ' ' + h.table.replace(/_/g, ' ').toLowerCase(), item: n[1], detail: text_([n[0] === n[1] ? '' : n[0], what.join(', '), h.reason ? 'Reason: ' + h.reason : ''].filter(String).join('. '), 400) };
  });
  last('Audit_Log', 3000).filter(function (a) { return a.seat === me.seat && ['SYNC', 'SYNC_FROM_OLDER_DEVICE', 'RECORD_CANCELLED'].indexOf(a.action) === -1; }).forEach(function (a) { list.push({ time: a.time, operator: a.operator, mode: '', action: a.action.replace(/_/g, ' ').toLowerCase(), item: a.record, detail: a.detail }); });
  return { rows: list.sort(function (a, b) { return a.time < b.time ? 1 : -1; }).slice(0, 300) };
}

const STORE_ORDER = ['HSE_Gaps', 'Tools', 'Loans', 'Loan_Returns', 'Tool_Passes', 'Gate_Acceptance', 'Stock_Counts', 'Quotes', 'Rfqs', 'Purchase_Requirements', 'Rentals', 'Kits'];
/* These belong to the stock of their item. An import brings them back only together with the item. */
const WITH_ITEM = ['Loans', 'Loan_Returns', 'Tool_Passes', 'Gate_Acceptance', 'Stock_Counts', 'Purchase_Requirements'];
/* What Reset ends. Finished movements stay, because they are the history. */
const STILL_OPEN = { HSE_Gaps: ['Open', 'Added'], Tools: ['Active', 'Not in use'], Loans: ['Open'], Tool_Passes: ['At gate', 'Out', 'Returned'], Stock_Counts: ['Draft'], Quotes: ['Open'], Purchase_Requirements: K.ASKED, Rentals: ['Active'], Kits: ['Active'] };

function storeExport_(b, me) {
  const out = {};
  STORE_ORDER.forEach(function (t) { const names = D.columns(t).map(function (c) { return c.name; }); out[t] = rows_(t).map(function (r) { const x = {}; names.forEach(function (n) { if (r[n] !== '') x[n] = r[n]; }); return x; }); });
  audit_(me, 'EXPORT', 'Store backup', STORE_ORDER.length + ' tables');
  return { file: { system: 'BALSONS v2027', kind: 'Store backup', environment: ENVIRONMENT, savedAt: now_(), tables: out } };
}
/** Reads a backup of this portal, or the catalogue file of the older one. Returns { tables, loans, catalogue } */
function storeFile_(file) {
  file = file || {};
  if (file.system === 'BALSONS v2027' && file.kind === 'Store backup') {
    if (file.environment !== ENVIRONMENT) throw fail_('BAD_INPUT', 'This backup was made in ' + text_(file.environment, 10) + '. It cannot be imported into ' + ENVIRONMENT + '.');
    return { tables: file.tables || {}, loans: [], catalogue: false };
  }
  if (!Array.isArray(file.tools) || !file.tools.length || file.tools.length > 5000 || !file.tools.every(function (t) { return t && t.id && t.cat; })) throw fail_('BAD_INPUT', 'This is not a catalogue file or a backup of the Store.');
  return Object.assign(K.fromCatalogue(file), { catalogue: true });
}
/** b.confirm: IMPORT adds what is missing and changes nothing that is in use. RESET makes the list the same as the baseline file. */
function storeImport_(b, me) {
  onlyWhole_(me, 'This step');
  const reset = b.confirm === 'RESET', code = codeOf_(b), base = json_('STORE_BASELINE', null);
  if (!reset && b.confirm !== 'IMPORT') throw fail_('BAD_INPUT', 'Type IMPORT to confirm.');
  if (reset) ordersOpen_('Reset would cancel the requirements that they were made for.');
  if (reset && !base) throw fail_('BAD_INPUT', 'No baseline is kept yet. Import the catalogue file first.');
  const source = reset ? JSON.parse(DriveApp.getFileById(base.fileId).getBlob().getDataAsString()) : b.file, file = storeFile_(source);
  withLock_(function () { pinAgain_(b, me); });
  const backup = dailyBackup();
  return withLock_(function () {
    const plan = storePlan_(file, reset, code), why = reset ? 'Reset to the baseline' : 'Imported from a file', n = { added: 0, changed: 0, cancelled: 0 };
    plan.steps.forEach(function (p) {
      raiseCounters_(p.table, p.add);
      n.added += insertMany_(p.table, p.add, me, why, '').length;
      n.changed += storeMany_(p.table, p.change, code, me, why).length;
      n.cancelled += storeMany_(p.table, p.cancel, code, me, why, 'cancel').length;
    });
    const items = rows_('Tools').filter(function (t) { return t.status === 'Active'; }), add = function (list, name) { return round_(list.reduce(function (s, t) { return s + (typeof t[name] === 'number' ? t[name] : 0); }, 0)); }, tbd = function (list) { return list.filter(function (t) { return t.qty === C.TBD || t.needQty === C.TBD; }).length; };
    const sum = { items: items.length, units: add(items, 'qty'), needed: add(items, 'needQty'), tbd: tbd(items), open: items.filter(function (t) { return !C.entered(t); }).length };
    if (file.catalogue && !reset && (!base || b.baseline === true)) {
      const name = 'Store_baseline_' + C.todayIndia() + '_' + code.slice(0, 8) + '.json', f = folder_('store.audits').createFile(Utilities.newBlob(JSON.stringify(b.file), 'application/json', name)), list = file.tables.Tools;
      setJson_('STORE_BASELINE', { fileId: f.getId(), items: list.length, units: add(list, 'needQty'), tbd: tbd(list), savedAt: now_() });
    }
    audit_(me, reset ? 'STORE_RESET' : 'STORE_IMPORTED', n.added + ' added, ' + n.changed + ' changed, ' + n.cancelled + ' cancelled', 'Now ' + sum.items + ' items, ' + sum.units + ' units in store, ' + sum.needed + ' needed, ' + sum.tbd + ' TBD. Backup made before: ' + backup.files.join(', '), code);
    return Object.assign(n, sum, { differences: plan.differences.slice(0, 60), different: plan.differences.length, loans: file.loans.slice(0, 200), backup: backup.files, baseline: baseline_() });
  });
}
function baseline_() { const x = json_('STORE_BASELINE', null); return x ? { items: x.items, units: x.units, tbd: x.tbd, savedAt: x.savedAt } : null; }
/** What an import would do, table by table. Everything is checked before anything is written. */
function storePlan_(file, reset, code) {
  const back = {}, differences = [], same = { HSE_Gaps: 'gapItem', Tools: 'itemId', Kits: 'name', Quotes: 'itemId' };
  const steps = STORE_ORDER.map(function (t) {
    const def = D.TABLES[t], key = def.key, byCode = {}, byName = {}, seen = {}, add = [], change = [], stay = {}, now = rows_(t), kept = {};
    now.forEach(function (r) {
      byCode[r.recordId] = r; kept[r[key]] = r;
      const name = file.catalogue ? r[same[t]] : r[key];
      if (!byName[name] || byName[name].status === 'Cancelled') byName[name] = r;
    });
    (Array.isArray(file.tables[t]) ? file.tables[t] : []).forEach(function (x, i) {
      if (!x || typeof x !== 'object' || x.status === 'Cancelled') return;
      const id = file.catalogue ? x[same[t]] : x[key], data = {};
      if (!id || seen[id] || (!file.catalogue && !/^[\w~|. -]{1,90}$/.test(String(x.recordId)))) { if (seen[id]) throw fail_('BAD_INPUT', 'The file was not imported. ' + text_(id, 60) + ' stands in it twice.'); return; }
      seen[id] = true;
      def.fields.forEach(function (c) { data[c.name] = x[c.name] === undefined && c.start !== undefined ? c.start : C.clean(c, x[c.name]); });
      const bad = C.validate(t, data), was = (!file.catalogue && byCode[x.recordId]) || byName[id];
      if (Object.keys(bad).length) throw fail_('BAD_INPUT', 'The file was not imported. ' + text_(id, 60) + ': ' + bad[Object.keys(bad)[0]]);
      if (was && was[key] !== data[key] && data[key]) return;
      if (was) { data[key] = was[key]; stay[was.recordId] = true; }
      if (was && was.status !== 'Cancelled' && !reset) {
        if (t === 'Tools') { const d = [file.catalogue ? 'needQty' : 'qty', 'name', 'spec', 'uom', 'certDueDate'].filter(function (f) { return was[f] !== data[f]; }); if (d.length) differences.push(id + ': ' + d.map(function (f) { return D.field(t, f).heading + ' is ' + (was[f] === '' ? '(empty)' : was[f]) + ', in the file ' + (data[f] === '' ? '(empty)' : data[f]); }).join('; ')); }
        return;
      }
      if (WITH_ITEM.indexOf(t) !== -1) {
        const item = t === 'Loan_Returns' ? (back['loan ' + data.loanId] ? data.loanId : '') : data.itemId, mine = t === 'Loan_Returns' ? !!item : !item || back[item];
        if (!mine && !reset) return;
      }
      if (!reset && (t === 'Quotes' || t === 'Rentals') && STILL_OPEN[t].indexOf(data.status) !== -1 && now.some(function (r) { return r.itemId === data.itemId && r.status === data.status; })) return;
      if (t === 'Tools') back[data.itemId] = true;
      if (t === 'Loans') back['loan ' + data.loanId] = true;
      if (was) change.push({ rec: was, data: data }); else add.push({ data: data, code: file.catalogue ? code + '-' + t.slice(0, 3).toLowerCase() + i : String(x.recordId) });
    });
    const cancel = !reset || !STILL_OPEN[t] ? [] : now.filter(function (r) { return !stay[r.recordId] && !C.isOther(r.itemId) && STILL_OPEN[t].indexOf(r.status) !== -1; }).map(function (r) { return { rec: r, data: { status: 'Cancelled' } }; });
    return { table: t, add: add, change: change, cancel: cancel };
  });
  return { steps: steps, differences: differences };
}
/** Numbers that come with a file are never given out a second time. */
function raiseCounters_(table, add) {
  const most = {}, t = D.TABLES[table];
  if (!t.series || t.series === 'ITEM') return;                       // item codes always start after the highest one in use
  add.forEach(function (x) { const m = String(x.data[t.key] || '').match(/^(.*?)(\d+)$/); if (m) most[m[1]] = Math.max(most[m[1]] || 0, Number(m[2]) + 1); });
  const rows = rows_('Counters');
  Object.keys(most).forEach(function (p) {
    const r = rows.filter(function (x) { return x.series === p; })[0];
    if (!r) append_('Counters', [{ series: p, nextNumber: most[p] }]); else if (r.nextNumber < most[p]) { r.nextNumber = most[p]; updateRow_('Counters', r); }
  });
}
