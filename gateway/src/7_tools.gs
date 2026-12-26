// ===========================================================================
// PART 7b. Tool Inventory & Procurement: what must be bought, and every movement of the stock
// ===========================================================================
/* Store works out and writes the requirement. Its status is moved by the server alone: Open, then Enquiry (a request to vendors was made),
 * Ordered (the order was sent. Before the Purchase seat is open: the quote was marked as ordered), Part received and Received (Store accepted the goods of a Gate entry). */
const NEED_BY_SERVER = ['status', 'uom', 'needed', 'inStock', 'rfqId', 'quoteId', 'orderId', 'received', 'receivedAt'];

/** These steps belong to the Store seat and to Admin. */
function storeOrAdmin_(b, me) { return me.seat === 'store' || me.seat === 'admin' ? null : refused_(me, b.action, ACTIONS[b.action][2]); }
/** The stock, what is out and what is asked for, read once. */
function needContext_() {
  const list = rows_('Purchase_Requirements').filter(function (r) { return r.status !== 'Cancelled'; }), live = function (t) { return rows_(t).filter(function (r) { return r.status !== 'Cancelled'; }); };
  return { list: list, out: K.outside(live('Loans'), live('Tool_Passes')) };
}
/** Refuses a quantity that the stock does not explain. own: the requirement that is being changed. */
function needOk_(tool, d, x, own) {
  const n = K.requirement(tool, x.out, K.asked(x.list.filter(function (r) { return r.recordId !== (own || {}).recordId; }))), id = tool.itemId;
  if (!(d.qty > 0)) refuse_('Enter how many to buy.', 'BAD_INPUT');
  fullUnits_(tool, d.qty);
  if (d.reason === 'Job need') { if (text_(d.note, 500).length < 3) refuse_('Write for which job ' + id + ' is needed.', 'BAD_INPUT'); return n; }
  if (n.why === 'count') refuse_(id + (n.state === 'tbd' ? ' has no confirmed count (TBD)' : ' has no stock entered yet') + '. Enter it first. Then the portal can work out what is missing.');
  if (n.why === 'need') refuse_('Nobody has entered how many of ' + id + ' are needed.');
  if (d.qty > n.buy) refuse_((n.buy ? 'Only ' + n.buy + ' ' + tool.uom + ' of ' : 'Nothing of ') + id + ' is missing. For more choose Job need and write why.', 'BAD_INPUT');
  return n;
}
function checkRequirement_(c) {
  const r = c.rec;
  if (r && r.status === 'Received') refuse_(r.requirementId + ' is finished.');
  if (c.operation === 'cancel') { if (r.received > 0) refuse_('A part of ' + r.requirementId + ' has arrived. Change the quantity to what has come instead.'); const on = orderedOf_(r); if (on.qty) refuse_(r.requirementId + ' stands on order ' + on.orders.join(', ') + '. Ask Purchase to cancel the order first.'); return; }
  serverOnly_(c, NEED_BY_SERVER);
  fixed_(c, ['itemId', 'date']);
  const d = next_(c), x = needContext_(), tool = known_('Tools', d.itemId, 'Item');
  if (!r) {
    if (tool.status !== 'Active') refuse_(tool.itemId + ' is not in use.');
    oneOpen_(c, tool.itemId, 'Open', 'an open purchase requirement');
    Object.assign(c.data, needNow_(tool, needOk_(tool, d, x)), { date: d.date || C.todayIndia() });
    return;
  }
  if (c.data.qty === undefined && c.data.reason === undefined) return;
  if (r.status !== 'Open' && d.qty > r.qty) refuse_(r.requirementId + ' is already with the vendors. Make a new requirement for more.');
  if (d.qty < (r.received || 0)) refuse_('Already ' + r.received + ' have arrived.', 'BAD_INPUT');
  const on = orderedOf_(r); if (d.qty < on.qty) refuse_(on.qty + ' ' + r.uom + ' stand on order ' + on.orders.join(', ') + '. Ask Purchase to change the order first.', 'BAD_INPUT');
  if (d.qty > r.qty || c.data.reason !== undefined) needOk_(tool, d, x, r); else { if (!(d.qty > 0)) refuse_('Enter how many to buy.', 'BAD_INPUT'); fullUnits_(tool, d.qty); }
  if (r.received > 0 && d.qty <= r.received) c.data.status = 'Received';
}
function needNow_(tool, n) { return { status: 'Open', uom: tool.uom, needed: tool.needQty, inStock: n.have, received: 0 }; }

/** Makes the requirements of many items in one step. b.items: [[item code, quantity]]. The quantity is checked against the stock of this moment. */
function askPurchase_(b, me) {
  const no = storeOrAdmin_(b, me); if (no) return no;
  mayWrite_('Purchase_Requirements', 'create', me);
  const code = codeOf_(b), items = Array.isArray(b.items) ? b.items.slice(0, 600) : [], by = C.clean({ type: 'd' }, b.neededBy), x = needContext_(), tools = {}, open = {}, add = [], refused = [];
  const mine = function (r) { return r.recordId.indexOf(code + '-') === 0; }, before = x.list.filter(mine), answer = function (recs, bad) { return { made: recs.length, refused: bad, rows: shown_('Purchase_Requirements', recs, me) }; };
  if (before.length) return answer(before, []);                     // the same request once more, because its answer was lost
  if (!items.length) throw fail_('BAD_INPUT', 'Choose the items.');
  rows_('Tools').forEach(function (t) { tools[t.itemId] = t; }); x.list.forEach(function (r) { if (r.status === 'Open') open[r.itemId] = r.requirementId; });
  items.forEach(function (i, n) {
    const id = text_((i || [])[0], 40), tool = tools[id];
    try {
      if (!tool || tool.status !== 'Active') refuse_(id + ' is not in use.');
      if (open[id]) refuse_(id + ' already stands on ' + open[id] + '. Change that one.');
      const d = { itemId: id, qty: C.clean({ type: 'n' }, i[1]), reason: K.requirement(tool, x.out, K.asked(x.list)).reason || 'Low stock', date: C.todayIndia(), neededBy: by, note: text_(b.note, 500) };
      add.push({ data: Object.assign(d, needNow_(tool, needOk_(tool, d, x))), code: code + '-' + n }); open[id] = 'this list';
    } catch (err) { if (!err.code) throw err; refused.push({ itemId: id, error: err.message }); }
  });
  const recs = insertMany_('Purchase_Requirements', add, me, '', b.at);
  if (recs.length) audit_(me, 'PURCHASE_ASKED', recs[0].requirementId + ' to ' + recs[recs.length - 1].requirementId, recs.length + ' items', code);
  return answer(recs, refused);
}
/** Copies the quantities of the first catalogue file to "needed", where nothing is entered yet. The stock is not touched, and TBD stays TBD. */
function fillNeeded_(b, me) {
  const no = storeOrAdmin_(b, me); if (no) return no;
  mayWrite_('Tools', 'update', me); onlyWhole_(me, 'Changing how many are needed');
  const code = codeOf_(b), base = json_('STORE_BASELINE', null), want = {};
  if (!base) refuse_('No list is kept yet. Import the catalogue file first.');
  storeFile_(JSON.parse(DriveApp.getFileById(base.fileId).getBlob().getDataAsString())).tables.Tools.forEach(function (t) { want[t.itemId] = t.needQty; });
  const list = rows_('Tools').filter(function (t) { return t.status !== 'Cancelled' && t.needQty === '' && want[t.itemId] !== undefined && want[t.itemId] !== ''; });
  const recs = storeMany_('Tools', list.map(function (t) { return { rec: t, data: { needQty: want[t.itemId] } }; }), code, me, 'Needed quantity taken from the list');
  if (recs.length) audit_(me, 'NEEDED_FILLED', recs.length + ' items', 'Needed quantity taken from the list', code);
  return { changed: recs.length, rows: shown_('Tools', recs, me) };
}

// ---- What moves a requirement on
/* A requirement of Store is for an item of the stock. A request of the site is for goods or a service outside it. Orders treat both alike. */
const NEEDS_IN = ['Purchase_Requirements', 'Site_Requests'];
function needTable_(requirementId) { return /-SRQ-/.test(String(requirementId)) ? 'Site_Requests' : 'Purchase_Requirements'; }
/** Changes several requirements because of this entry. A second try finds nothing left to change. */
function moveNeeds_(c, fits, data) {
  NEEDS_IN.forEach(function (t) {
    const list = rows_(t).filter(fits).map(function (r) { return { rec: r, data: data(r) }; });
    storeMany_(t, list, c.code, c.me, 'Because of ' + c.key).forEach(function (r) { c.also.push({ table: t, recordId: r.recordId, from: r.version - 1, version: r.version, record: r }); });
  });
}
function rfqWith_(itemId) { const r = rows_('Rfqs').filter(function (x) { return x.status === 'Sent' && x.lines.some(function (l) { return l[0] === itemId; }); }); return r.length ? r[r.length - 1].rfqId : ''; }
function afterRfq_(c) {
  const id = c.rec.rfqId, on = {}; c.rec.lines.forEach(function (l) { on[l[0]] = true; });
  if (c.operation === 'create') moveNeeds_(c, function (r) { return r.status === 'Open' && on[r.itemId]; }, function () { return { status: 'Enquiry', rfqId: id }; });
  if (c.operation === 'cancel') moveNeeds_(c, function (r) { return r.status === 'Enquiry' && r.rfqId === id; }, function (r) { const other = rfqWith_(r.itemId); return { status: other ? 'Enquiry' : 'Open', rfqId: other }; });
}
function afterQuote_(c) {
  const q = c.rec; if ((c.data.status === undefined && c.operation !== 'cancel') || purchaseOpen_()) return;      // with the Purchase Portal the order moves the requirement
  if (q.status === 'Ordered') moveNeeds_(c, function (r) { return r.itemId === q.itemId && (r.status === 'Open' || r.status === 'Enquiry'); }, function () { return { status: 'Ordered', quoteId: q.quoteId }; });
  else moveNeeds_(c, function (r) { return r.quoteId === q.quoteId && r.status === 'Ordered'; }, function (r) { return { status: r.rfqId ? 'Enquiry' : 'Open', quoteId: '' }; });
}
/** The requirement that goods of this item belong to: an ordered one first, then the oldest. loose: goods without an order leave alone what stands on an order. */
function requirementFor_(itemId, loose) {
  const rank = function (r) { return ['Part received', 'Ordered', 'Enquiry', 'Open'].indexOf(r.status); };
  const l = live_(C.isOther(itemId) ? 'Site_Requests' : 'Purchase_Requirements', 'itemId', itemId).filter(function (r) { return K.toCome(r) && !(loose && r.orderId); }).sort(function (a, b) { return rank(a) - rank(b) || (a.requirementId < b.requirementId ? -1 : 1); });
  return l.length ? l[0].requirementId : '';
}
function receive_(c, sign) {
  const t = needTable_(c.rec.requirementId), p = c.rec.requirementId ? findRow_(t, 'requirementId', c.rec.requirementId) : null;
  if (p) effect_(c, 1, t, p.recordId, function (r) {
    if (r.status === 'Cancelled') return {};
    const n = Math.max(0, round_((r.received || 0) + sign * c.rec.qty));
    return { received: n, receivedAt: n ? now_() : '', status: n >= r.qty ? 'Received' : n ? 'Part received' : r.orderId || r.quoteId ? 'Ordered' : r.rfqId ? 'Enquiry' : 'Open' };
  });
}
/** The lines of the log for one table in the days that fit, each with some fields of the record it belongs to: [{ row, of }]. */
function changesOf_(table, fields, fits) {
  const h = D.HISTORY('store'), when = column_(h, 'savedAt'), at = [], of = {}, cols = fields.map(function (f) { return column_(table, f); });
  column_(table, 'recordId').forEach(function (r, i) { of[r] = {}; fields.forEach(function (f, n) { of[r][f] = cols[n][i]; }); });
  column_(h, 'table').forEach(function (t, i) { if (t === table && fits(when[i])) at.push(i + 2); });
  return rowsAt_(h, at).map(function (x) { return { row: x, of: of[x.recordId] || {} }; });
}

// ---- Reports that need more than a device holds
/** b.what: moves (every change of a quantity, from the history that nobody can edit), transfers (a tool on loan that went to another site or work bay, from the same history) or receipts (goods that Store accepted at the Gate). b.from and b.to: days in India. */
function toolMoves_(b, me) {
  /* Purchase sees what Store accepted, and nothing else of the stock movements. */
  const no = me.seat === 'purchase' && b.what === 'receipts' ? null : storeOrAdmin_(b, me); if (no) return no;
  const MOST = 2000, from = date_(b.from, 'The first day'), to = date_(b.to, 'The last day'), day = function (t) { return new Date(Date.parse(t) + 19800000).toISOString().slice(0, 10); }, fits = function (t) { const d = t ? day(t) : ''; return d >= from && d <= to; };
  if (to < from) throw fail_('BAD_INPUT', 'The last day cannot be before the first day.');
  let list = [];
  if (b.what === 'receipts') {
    const gate = {}; rows_('Material_Inward').forEach(function (m) { gate[m.ref] = m; });
    list = rowsWhere_('Gate_Acceptance', 'createdAt', fits).filter(function (a) { return /^IN-/.test(a.gateRef) && (a.status === 'Accepted' || a.status === 'Corrected'); }).map(function (a) { const g = gate[a.gateRef] || {}; return { time: a.createdAt, acceptanceId: a.acceptanceId, gateRef: a.gateRef, date: g.date || '', itemId: a.itemId, qty: a.qty, status: a.status, requirementId: a.requirementId, orderLineId: a.orderLineId, challan: g.challan || '', reason: a.reason, operator: a.operator }; });
  } else if (b.what === 'transfers') {
    const has = function (v) { return v === undefined || v === null ? '' : v; };
    changesOf_('Loans', ['loanId', 'itemId', 'empId'], fits).forEach(function (x) {
      const c = x.row.changes || {}; if (x.row.operation !== 'update' || !(Array.isArray(c.site) || Array.isArray(c.zone))) return;
      const two = function (v) { return Array.isArray(v) ? [has(v[0]), has(v[1])] : ['', '']; }, site = two(c.site), zone = two(c.zone);
      list.push({ time: x.row.madeAt || x.row.savedAt, loanId: x.of.loanId, itemId: x.of.itemId, empId: x.of.empId, site: site, zone: zone, operator: x.row.operator });
    });
  } else {
    changesOf_('Tools', ['itemId'], fits).forEach(function (e) {
      const x = e.row, q = (x.changes || {}).qty; if (q === undefined || (x.operation === 'create' && q === '')) return;
      const two = Array.isArray(q), is = two ? q[1] : q, was = two ? q[0] : '', number = String(x.reason).match(/^Because of (\S+)$/);
      list.push({ time: x.madeAt || x.savedAt, itemId: e.of.itemId, was: was, now: is, change: typeof is === 'number' && typeof was === 'number' ? round_(is - was) : '', number: number ? number[1] : '', reason: number ? '' : x.operation === 'create' ? 'Added to the list' : x.reason, operator: x.operator });
    });
  }
  list.sort(function (a, b) { return a.time < b.time ? 1 : -1; });
  return { rows: list.slice(0, MOST), more: Math.max(0, list.length - MOST) };
}
