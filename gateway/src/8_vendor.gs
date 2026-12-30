// ===========================================================================
// PART 8d. What the portal finds on a bill, and what it has learned about a vendor
// ===========================================================================
/* The findings come from shared/vendor.js. The page shows them, and here they are worked out again from the records on the server.
 * Nothing in this file changes a price, a quantity or a vendor by itself. A rule only fills a form, and a decision is noted with its name, time and reason. */
const V = BALSONS_VENDOR;
Object.assign(RULES, { Learned_Rules: { check: checkLearned_ } });
Object.assign(DECISIONS, { Learned_Rules: { from: 'Proposed', who: 'Purchase', action: 'RULE_APPROVED', approve: function (r, me, why) { return { status: 'Approved', approvedBy: me.operator, approvedAt: now_(), comment: why }; }, back: function (r, me, why) { return { status: 'Off', approvedBy: '', approvedAt: '', comment: why }; } } });

/** The GST number under which BALSONS buys, as the order paper prints it. */
function ourGstins_() { const l = LETTERHEAD || {}; return [l.gstin || (l.from || {}).gstin].filter(Boolean); }
/** All purchase records that count, for the questions of shared/vendor.js. */
function vendorBook_() {
  const get = function (t) { return rows_(t).filter(function (r) { return r.status !== 'Cancelled'; }); };
  return { vendors: get('Vendors'), orders: get('Purchase_Orders'), lines: get('Purchase_Order_Lines'), bills: get('Vendor_Bills'), pays: [], ours: ourGstins_() };
}
/**
 * The decisions that came with a step of a bill. list: [[key of the finding, reason]]. all: Admin has approved the order with everything that its card showed, and this is the reason.
 * Returns { review: the new list for the record, left: findings that nobody has decided, added: how many }.
 */
function reviewOf_(bill, list, me, all) {
  const book = vendorBook_(), mine = book.bills.filter(function (b) { return b.recordId === bill.recordId; })[0] || bill, open = V.undecided(book, Object.assign(mine, { status: 'To check' })), given = {}, at = now_(), out = Array.isArray(bill.review) ? bill.review.slice() : [], before = out.length;
  if (list !== undefined && (!Array.isArray(list) || list.length > V.MOST_REVIEW)) refuse_('The decisions could not be read.', 'BAD_INPUT');
  (list || []).forEach(function (x) { if (Array.isArray(x)) given[String(x[0])] = text_(x[1], 300); });
  const left = open.filter(function (f) {
    const why = all || given[f.key];
    if (why === undefined) return true;
    if (f.level === V.CRITICAL && me.seat !== 'admin') refuse_('Only Admin decides about this: ' + f.title + '. ' + f.text);
    if (why.length < 3) refuse_('Write a reason for: ' + f.title + '.', 'BAD_INPUT');
    out.push([f.key, f.title, why, me.operator, me.seat, at]);
    return false;
  });
  return { review: out.slice(-V.MOST_REVIEW), left: left, added: out.length - before };
}
/** Stops the passing of a bill as long as a finding is open. The answer names them, so that a page with older records can show them too. */
function refuseOpen_(bill, left) {
  if (!left.length) return;
  const admin = left.filter(function (f) { return f.level === V.CRITICAL; });
  throw fail_('FINDINGS', bill.billId + ' has ' + C.many(left.length, 'open finding') + '. ' + (admin.length ? 'Admin decides first: ' : 'Decide first: ') + (admin.length ? admin : left).slice(0, 3).map(function (f) { return f.title; }).join(', ') + '.', { findings: left });
}
/** Before Admin approves an order that was made after the purchase: a critical point needs a written reason. */
function seenByAdmin_(order, why) {
  const bill = whereIs_('Vendor_Bills', 'orderId', order.orderId)[0]; if (!bill || why.length >= 3) return;
  const book = vendorBook_(), critical = V.undecided(book, book.bills.filter(function (b) { return b.recordId === bill.recordId; })[0]).filter(function (f) { return f.level === V.CRITICAL; });
  if (critical.length) refuse_('Write why this is approved: ' + critical.map(function (f) { return f.title; }).join(', ') + '.', 'CRITICAL');
}
/** One e-invoice is entered once, whatever number and vendor were typed. */
function irnOnce_(facts, but) {
  if (!facts || !facts.irn) return;
  const twin = rows_('Vendor_Bills').filter(function (b) { return b.recordId !== but && b.status !== 'Cancelled' && b.facts && b.facts.irn === facts.irn; })[0];
  if (twin) refuse_('This e-invoice is in the list already as ' + twin.billId + ', bill ' + twin.billNo + '.', 'IN_USE');
}

// ---- Learned rules
const RULE_WORDS = ['kind', 'vendorId', 'words', 'itemId', 'name', 'unit', 'hsn', 'taxKind', 'paper'];
/** Purchase proposes a rule and may change it or switch it off. It works only after Admin has approved it as it stands. */
function checkLearned_(c) {
  serverOnly_(c, ['approvedBy', 'approvedAt', 'comment']);
  if (c.operation === 'cancel') return;
  const r = c.rec, d = next_(c);
  if (c.data.status !== undefined && (r || {}).status !== c.data.status) {
    if (c.data.status === 'Approved') refuse_('Only Admin approves a rule.');
    if (!r && c.data.status !== 'Proposed') refuse_('A new rule starts as Proposed.', 'BAD_INPUT');
  }
  if (r) fixed_(c, ['kind', 'vendorId', 'source']);
  if (d.kind !== 'Bill' && V.tight(d.words).length < 3) refuse_('Write the words that stand on the bill.', 'BAD_INPUT');
  known_('Vendors', d.vendorId, 'Vendor');
  if (d.kind === 'Item') { if (!d.itemId && !d.name) refuse_('Choose the item, or write its right name.', 'BAD_INPUT'); if (d.itemId) bought_(d.itemId); }
  if (d.kind === 'Bill' && !d.taxKind && !d.paper) refuse_('Say what is usual for this vendor.', 'BAD_INPUT');
  const twin = rows_('Learned_Rules').filter(function (x) { return x.status !== 'Cancelled' && x.recordId !== (r || {}).recordId && x.kind === d.kind && (d.kind === 'Vendor' || x.vendorId === d.vendorId) && (d.kind === 'Bill' || V.tight(x.words) === V.tight(d.words)); })[0];
  if (twin) refuse_(twin.ruleId + ' is a rule for the same words already. Change that one.', 'IN_USE');
  if (!r) { c.data.status = 'Proposed'; return; }
  const changed = RULE_WORDS.some(function (n) { return c.data[n] !== undefined && c.data[n] !== r[n]; });
  if (changed || c.data.status === 'Proposed') Object.assign(c.data, { status: 'Proposed', approvedBy: '', approvedAt: '' });
}
/** Lines for the morning e-mail: what Admin has to decide about bills and rules. */
function vendorDigest_() {
  if (!purchaseOpen_()) return { bills: [], rules: 0 };
  const book = vendorBook_(), name = {}; book.vendors.forEach(function (v) { name[v.vendorId] = v.name; });
  return { bills: V.forAdmin(book).map(function (x) { return '  ' + x.bill.billId + '  ' + (name[x.bill.vendorId] || x.bill.vendorId) + ', bill ' + x.bill.billNo + ', Rs ' + Number(x.bill.total).toLocaleString('en-IN') + ': ' + x.findings.map(function (f) { return f.title; }).join(', '); }), rules: column_('Learned_Rules', 'status').filter(function (s) { return s === 'Proposed'; }).length };
}
