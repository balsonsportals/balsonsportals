// ===========================================================================
// PART 8f. Expense: the site fund, wallets, advances, expenses and own money. Only for Admin
// ===========================================================================
/* No seat owns these tables, so readable_ and mayWrite_ give them to Admin only. Every sum comes from shared/expense.js, which the page runs too.
 * Entries are ordinary entries and may wait on the device. Closing a day and a reversal are requests of their own (expenseStep). */
const E = BALSONS_EXPENSE;
Object.assign(RULES, {
  Wallets: { check: checkWallet_ }, Money_Moves: { check: checkMove_, after: afterMove_ }, Advances: { check: checkSiteAdvance_ }, Expenses: { check: checkExpense_, after: afterExpense_ }, Reimbursements: { check: checkBack_ },
  Regular_Payments: { check: checkRegular_ }, Expense_Limits: { check: checkLimit_ }, Cash_Counts: { check: checkCashCount_ }
});
const XPARTS = { wallets: 'Wallets', moves: 'Money_Moves', advances: 'Advances', expenses: 'Expenses', back: 'Reimbursements', counts: 'Cash_Counts', closed: 'Closed_Days', limits: 'Expense_Limits', regular: 'Regular_Payments', docs: 'Vault_Documents', bills: 'Vendor_Bills', vendors: 'Vendors', workers: 'Employees' };
const XNOTES = [500, 200, 100, 50, 20, 10, 5, 2, 1];
let XKEPT_ = null;                                              // tables that were read already, for one request only
/** The books for shared/expense.js. A part is read when it is asked for. */
function books_() {
  if (!XKEPT_ || XKEPT_.of !== props_()) XKEPT_ = { of: props_(), rows: {} };
  const kept = XKEPT_.rows, book = {};
  Object.keys(XPARTS).forEach(function (k) { Object.defineProperty(book, k, { enumerable: true, configurable: true, get: function () { return kept[k] || (kept[k] = rows_(XPARTS[k])); } }); });
  return book;
}
/** The tables will be written: they are read again when they are needed next. */
function changed_(names) { if (XKEPT_) names.forEach(function (n) { Object.keys(XPARTS).forEach(function (k) { if (XPARTS[k] === n) delete XKEPT_.rows[k]; }); }); }
/** The books as they will be with this record. */
function booksWith_(part, rec) {
  const now = books_(), list = now[part].filter(function (r) { return r.recordId !== rec.recordId; }).concat(rec), next = {};
  Object.keys(XPARTS).forEach(function (k) { if (k === part) next[k] = list; else Object.defineProperty(next, k, { enumerable: true, get: function () { return now[k]; } }); });
  return next;
}
/** The record as it will be, with a code of its own also when it is new. */
function coming_(c) { const r = Object.assign({ recordId: c.code, createdAt: '' }, c.rec || {}, c.data); if (!c.rec) D.TABLES[c.table].fields.forEach(function (f) { if (f.start !== undefined && (r[f.name] === undefined || r[f.name] === '')) r[f.name] = f.start; }); if (c.operation === 'cancel') r.status = 'Cancelled'; else if (!r.status) r.status = D.field(c.table, 'status').one[0]; return r; }
function wallet_(book, id, what) { const w = E.wallets(book)[id]; if (!id || !w || w.status === 'Cancelled') refuse_((what || 'The wallet') + ' ' + text_(id, 40) + ' was not found.', 'BAD_INPUT'); if (w.status !== 'Active') refuse_('The wallet of ' + w.name + ' is closed. Open it again first.'); return w; }
/** An entry of a closed day stands for ever. today: a new day must be free too. */
function dayFree_(book, day, reason) {
  const last = E.closedUntil(book); if (day <= last) refuse_('The days up to ' + last + ' are closed. Use the date of today. The day of the bill has a field of its own.', 'DAY_CLOSED');
  if (E.daysFrom(day, C.todayIndia()) > E.OLD_DAYS && text_(reason, 500).length < 3) refuse_('This entry is older than ' + E.OLD_DAYS + ' days. Write why it comes so late.', 'BAD_INPUT');
}
function rowFree_(book, rec) {
  if (rec.reversalOf || rec.reversedBy) refuse_('This entry was taken back with a reversal. Both stay as they are.');
  if (rec.date <= E.closedUntil(book)) refuse_('The day ' + rec.date + ' is closed. The entry cannot be changed any more. Take it back with a reversal and enter it again.', 'DAY_CLOSED');
}
/** Neither the fund nor a wallet goes below zero, on no evening since the day of the entry. */
function holds_(book, ids, day) {
  const list = E.flows(book), w = E.wallets(book);
  ids.filter(function (x, i) { return x && ids.indexOf(x) === i; }).forEach(function (id) {
    const low = E.lowest(list, id, day); if (low.paise >= 0) return;
    const x = w[id], short = E.rupees(-low.paise);
    refuse_(x.name + ' does not hold enough on ' + low.date + ': ' + short + ' is missing.' + (E.isFund(x) ? '' : ' Was the rest the own money of this person? Then write it so.'), 'NOT_ENOUGH');
  });
}
const X_BY_SERVER = ['reversalOf', 'reversedBy'];

function checkWallet_(c) {
  const book = books_(), rec = c.rec, r = coming_(c), used = function () { const id = rec.walletId; return E.flows(book).some(function (f) { return f.from === id || f.to === id; }) || book.moves.concat(book.expenses, book.back, book.counts).some(function (x) { return x.from === id || x.to === id || x.walletId === id; }); };
  if (rec && E.isFund(rec)) { if (c.operation === 'cancel') refuse_('The site fund always stays.'); fixed_(c, ['kind', 'status', 'empId'], 'The site fund always stays as it is. Only its name, limit and note can change.'); }
  else if (r.kind !== 'Person') refuse_('The site fund has its two parts already: the cash box and the bank. A new wallet is for a person.', 'BAD_INPUT');
  if (c.operation === 'cancel') { if (used()) refuse_('This wallet has entries. Close it instead, so that they can still be read.'); changed_(['Wallets']); return; }
  fixed_(c, ['kind']);
  const others = book.wallets.filter(function (w) { return w.recordId !== r.recordId && w.status !== 'Cancelled'; });
  if (others.some(function (w) { return sameText_(w.name) === sameText_(r.name); })) refuse_('There is a wallet with the name "' + r.name + '" already.', 'IN_USE');
  if (r.empId && (!rec || c.data.empId !== undefined)) { known_('Employees', r.empId, 'Worker'); if (others.some(function (w) { return w.empId === r.empId; })) refuse_('This worker has a wallet already.', 'IN_USE'); }
  if (rec && r.status === 'Closed' && rec.status !== 'Closed') {
    const left = E.sums(book).balance[rec.walletId] || 0, owed = E.owedList(book, rec.walletId).length;
    if (left) refuse_(rec.name + ' still holds ' + E.rupees(left) + '. The money goes back first.'); if (owed) refuse_(rec.name + ' still gets own money back. Pay it first.');
  }
  changed_(['Wallets']);
}

function checkMove_(c) {
  const book = books_(), rec = c.rec, r = coming_(c);
  serverOnly_(c, X_BY_SERVER); fixed_(c, ['kind']);
  if (rec) rowFree_(book, rec);
  if (c.operation !== 'cancel') {
    if (!(r.amount > 0)) refuse_('The amount must be more than 0.', 'BAD_INPUT');
    if (!r.date || C.problem(D.field('Money_Moves', 'date'), r.date)) refuse_('Date must be a day that is not in the future.', 'BAD_INPUT');
    dayFree_(book, r.date, r.lateReason);
    const ends = Object.prototype.hasOwnProperty.call(E.ENDS, r.kind) ? E.ENDS[r.kind] : null; if (!ends) refuse_('Choose what kind of entry this is.', 'BAD_INPUT');
    const side = function (want, id, what) {
      if (!want) { if (id) refuse_('"' + r.kind + '" has no wallet at "' + what + '".', 'BAD_INPUT'); return null; }
      const w = wallet_(book, id, what), fund = E.isFund(w);
      if (want === 'fund' && !fund) refuse_(what + ' must be the cash box or the bank.', 'BAD_INPUT'); if (want === 'person' && fund) refuse_(what + ' must be the wallet of a person.', 'BAD_INPUT'); return w;
    };
    const from = side(ends[0], r.from, 'From'), to = side(ends[1], r.to, 'To');
    if (from && to && r.from === r.to) refuse_('The money must go to another wallet.', 'BAD_INPUT');
    if (r.kind === 'Transfer' && E.isFund(from) !== E.isFund(to)) refuse_(E.isFund(from) ? 'Money for a person is entered as "Money given".' : 'Money that comes back is entered as "Money returned".', 'BAD_INPUT');
    if (r.kind === 'Money given' && !r.purpose) refuse_('Write what the money is for.', 'BAD_INPUT');
    if (r.kind === 'Opening balance' && book.moves.some(function (m) { return m.recordId !== r.recordId && m.kind === r.kind && m.to === r.to && E.counted(m) && !m.reversalOf && !m.reversedBy; })) refuse_('This wallet has its opening balance already. Change that entry.', 'IN_USE');
    if (to && !E.isFund(to)) { if (!r.dueDate) r.dueDate = c.data.dueDate = E.addDays(r.date, E.limit(book, 'Days to settle an advance', r.date)); if (r.dueDate < r.date) refuse_('The day to settle cannot be before the day of the entry.', 'BAD_INPUT'); }
    else if (r.dueDate) r.dueDate = c.data.dueDate = '';
  } else [r.from, r.to].filter(Boolean).forEach(function (id) { wallet_(book, id); });
  holds_(booksWith_('moves', r), [r.from, r.to, rec && rec.from, rec && rec.to], rec && rec.date < r.date ? rec.date : r.date);
  changed_(['Money_Moves']);
}
/** Money in the hands of a person is an advance. Its row follows the entry. */
function afterMove_(c) {
  const m = c.rec, w = m.to && E.wallets(books_())[m.to], id = m.recordId + '-adv', have = findRow_('Advances', 'recordId', id); changed_(['Money_Moves', 'Advances']);
  if (!have && (!w || E.isFund(w) || m.reversalOf || m.status === 'Cancelled')) return;
  const data = { walletId: m.to, date: m.date, amount: m.amount, status: m.status === 'Cancelled' || m.reversedBy ? 'Cancelled' : 'Noted' };
  if (!have) { const r = insert_('Advances', Object.assign(data, { moveId: m.moveId, purpose: m.purpose || m.kind, dueDate: m.dueDate }), id, c.me, c.at); c.also.push({ table: 'Advances', recordId: id, from: 0, version: r.version, record: r }); return; }
  if (c.data.purpose !== undefined) data.purpose = m.purpose || m.kind; if (c.data.dueDate !== undefined) data.dueDate = m.dueDate;
  storeMany_('Advances', [{ rec: have, data: data }], c.code, c.me, 'Because of ' + m.moveId).forEach(function (r) { c.also.push({ table: 'Advances', recordId: id, from: r.version - 1, version: r.version, record: r }); });
}
function checkSiteAdvance_(c) {
  if (c.operation !== 'update') refuse_('An advance is made and cancelled with its entry under Funds.');
  if (c.rec.status === 'Cancelled') refuse_('This advance was cancelled.');
  Object.keys(c.data).forEach(function (k) { if (['purpose', 'dueDate', 'note'].indexOf(k) === -1 && c.data[k] !== c.rec[k]) refuse_('Only the purpose, the day to settle and the note can change here.'); });
  if (c.data.dueDate !== undefined && (!c.data.dueDate || c.data.dueDate < c.rec.date)) refuse_('The day to settle cannot be before the day of the advance.', 'BAD_INPUT');
  changed_(['Advances']);
}

/* What may still change after its day was closed: only what is said about the paper and the questions. No figure is touched. */
const X_AFTER_CLOSING = ['answers', 'noBill', 'badBill'];
function checkExpense_(c) {
  const book = books_(), rec = c.rec, r = coming_(c), today = C.todayIndia(), names = Object.keys(c.data).filter(function (k) { return !rec || JSON.stringify(c.data[k]) !== JSON.stringify(rec[k]); });
  serverOnly_(c, X_BY_SERVER);
  const talk = rec && c.operation === 'update' && names.every(function (k) { return X_AFTER_CLOSING.indexOf(k) !== -1; });
  if (rec && (rec.reversalOf || rec.reversedBy || (!talk && !rec.before))) rowFree_(book, rec);
  if (rec && !talk && E.paidBack(book)[rec.expenseId]) refuse_('The own money in ' + rec.expenseId + ' was paid back with ' + E.paidBack(book)[rec.expenseId] + '. Take that payment back first.');
  if (c.operation !== 'cancel' && !talk) {
    fixed_(c, ['before']);
    // The lines are the truth. An entry without lines, for example from Google Sheets, gets one from its item and total.
    let lines = r.lines;
    if (!c.data.lines) {
      const old = rec ? E.linesOf(rec) : [{}];
      if (old.length > 1 && (names.indexOf('item') !== -1 || names.indexOf('total') !== -1)) refuse_('This bill has ' + old.length + ' lines. Change them in the Expense Portal.', 'BAD_INPUT');
      lines = rec && old.length > 1 ? old : [Object.assign({}, old[0], { item: r.item, amount: r.total })]; if (rec && old.length === 1 && old[0].amount !== r.total) delete lines[0].rate;
    }
    const x = E.cleanLines(lines); if (x.bad) refuse_(x.bad, 'BAD_INPUT');
    if (c.data.total !== undefined && c.data.total !== '' && E.P(c.data.total) !== E.P(x.total)) refuse_('The lines come to ' + E.rupees(E.P(x.total)) + ', but the bill says ' + E.rupees(E.P(c.data.total)) + '.', 'BAD_INPUT');
    c.data.lines = r.lines = x.lines; c.data.total = r.total = x.total; c.data.item = r.item = E.itemOf(x.lines);
    x.lines.forEach(function (l) { if (l.empId && (!rec || c.data.lines)) known_('Employees', l.empId, 'Worker'); });
    if (!r.date || C.problem(D.field('Expenses', 'date'), r.date)) refuse_('Date must be a day that is not in the future.', 'BAD_INPUT');
    if (r.before) {
      if (r.walletId || r.own) refuse_('An old total belongs to no wallet. The money in hand is entered as opening balance.', 'BAD_INPUT');
      const first = book.expenses.concat(book.moves).filter(function (e) { return !e.before && E.counted(e) && e.recordId !== r.recordId; }).map(function (e) { return e.date; }).sort()[0]; if (first && r.date >= first) refuse_('An old total must have a day before the first entry of the portal, ' + first + '.', 'BAD_INPUT');
    } else {
      dayFree_(book, r.date, r.lateReason);
      const w = wallet_(book, r.walletId, 'Paid from'); r.own = r.own || 0;
      if (r.own < 0 || E.P(r.own) > E.P(r.total)) refuse_('The own money cannot be more than the total.', 'BAD_INPUT'); if (r.own && E.isFund(w)) refuse_('Own money needs the wallet of the person who paid.', 'BAD_INPUT');
      const market = x.lines.reduce(function (n, l) { return n + (l.item === 'Local Market Purchases' ? E.P(l.amount) : 0); }, 0), most = E.P(E.limit(book, 'Local market bill up to', r.date)); if (most && market > most) refuse_('A local market bill can be ' + E.rupees(most) + ' at most. A larger one goes through Purchase.');
      if (r.billNo) sameBill_(book, r);
      if (r.regularId) {
        const g = known_('Regular_Payments', r.regularId, 'Regular payment'); if (!r.regularMonth) refuse_('Write for which month this payment is.', 'BAD_INPUT');
        if (!x.lines.some(function (l) { return l.item === g.item; })) refuse_(g.regularId + ' is for ' + g.item + '.', 'BAD_INPUT');
      }
    }
    if (r.status === 'Not accepted' && (!rec || rec.status !== r.status) && text_(c.reason, 500).length < 3) refuse_('Write why this expense is not accepted.', 'BAD_INPUT');
  }
  if (c.operation === 'cancel' && !rec.before) wallet_(book, rec.walletId);
  if (c.data.answers !== undefined && names.indexOf('answers') !== -1) c.data.answers = answers_(book, c, r);
  if (!talk && !r.before) holds_(booksWith_('expenses', r), [r.walletId, rec && rec.walletId], rec && rec.date < r.date ? rec.date : r.date);
  changed_(['Expenses']);
}
/** The bill of a closed day stays. */
function billFree_(doc) { const book = books_(), e = book.expenses.filter(function (x) { return x.expenseId === doc.reference; })[0]; if (e && !e.before && e.date <= E.closedUntil(book)) refuse_('The day of ' + e.expenseId + ' is closed, so its bill stays. You can add another file.'); }
/** The same bill of a shop stands once only, here and in Purchase. */
function sameBill_(book, r) {
  if (!r.shop && !r.gstin) refuse_('Write the shop that belongs to this bill number.', 'BAD_INPUT');
  const year = C.financialYear(r.billDate || r.date), no = E.tight(r.billNo), say = function (key, where) { refuse_('Bill ' + r.billNo + ' of ' + (r.shop || r.gstin) + ' stands in ' + where + ' already, as ' + key + '.', 'IN_USE'); };
  if (!no) refuse_('The bill number needs a letter or a digit.', 'BAD_INPUT');
  const here = book.expenses.filter(function (e) { return e.recordId !== r.recordId && E.counted(e) && !e.reversalOf && !e.reversedBy && E.tight(e.billNo) === no && C.financialYear(e.billDate || e.date) === year && E.sameShop(e, r); })[0]; if (here) say(here.expenseId, 'Expense');
  const there = book.bills.filter(function (b) { return b.status !== 'Cancelled' && E.tight(b.billNo) === no && C.financialYear(b.billDate) === year; }); if (!there.length) return;
  const v = {}; book.vendors.forEach(function (x) { v[x.vendorId] = x; });
  const hit = there.filter(function (b) { const x = v[b.vendorId] || {}; return E.sameShop({ shop: x.name, gstin: x.gstin }, r); })[0]; if (hit) say(hit.billId, 'Purchase');
}
/** Every answer has a reason. Who gave it, when, and for which amount is written here. */
function answers_(book, c, r) {
  const was = c.rec && c.rec.answers || {}, sent = c.data.answers && typeof c.data.answers === 'object' && !Array.isArray(c.data.answers) ? c.data.answers : {}, out = Object.assign({}, was);
  Object.keys(sent).slice(0, 40).forEach(function (k) {
    const a = sent[k] || {}, why = text_(a.why, 500), old = was[k]; if (old && old.why === why && E.P(old.of) === E.P(r.total)) return;
    if (!/^(bill|cash|price:\d+|(same|purchase|regular):[\w-]{1,80})$/.test(k)) refuse_('This question is not known.', 'BAD_INPUT'); if (why.length < 3) refuse_('Write a reason for the answer.', 'BAD_INPUT');
    out[k] = { how: text_(a.how, 40) || 'It is right', why: why, by: c.me.operator || 'Admin', at: now_(), of: r.total };
  });
  return out;
}
function afterExpense_(c) { changed_(['Expenses']); expenseLines_(c.rec, c.code, c.me, c.at); }
/** One row for each line, for reading in Google Sheets. */
function expenseLines_(e, code, me, at) {
  const have = {}, make = [], put = []; rowsWhere_('Expense_Lines', 'expenseId', function (v) { return v === e.expenseId; }).forEach(function (r) { have[r.line] = r; });
  E.linesOf(e).forEach(function (l, i) {
    const n = i + 1, d = { expenseId: e.expenseId, line: n, date: e.date, category: E.CATEGORY[l.item] || '', item: l.item, status: e.status }; ['qty', 'unit', 'rate', 'amount', 'persons', 'vehicle', 'room', 'month'].forEach(function (k) { d[k] = l[k] === undefined ? '' : l[k]; }); d.details = E.details(l);
    if (have[n]) { put.push({ rec: have[n], data: d }); delete have[n]; } else make.push({ data: d, code: e.recordId + '-line' + n });
  });
  Object.keys(have).forEach(function (n) { put.push({ rec: have[n], data: { status: 'Cancelled' } }); });
  insertMany_('Expense_Lines', make, me, 'Line of ' + e.expenseId, at); storeMany_('Expense_Lines', put, code, me, 'Because of ' + e.expenseId);
}

/** Own money is paid back out of the fund, for whole expenses, and each one once. */
function checkBack_(c) {
  const book = books_(), rec = c.rec, r = coming_(c); serverOnly_(c, X_BY_SERVER); if (rec) rowFree_(book, rec);
  if (c.operation !== 'cancel') {
    if (rec) { ['walletId', 'expenses', 'amount'].forEach(function (n) { if (c.data[n] !== undefined && JSON.stringify(c.data[n]) !== JSON.stringify(rec[n])) refuse_('The person and the expenses stay as they are. Cancel this payment and enter it again.'); }); }
    if (!r.date || C.problem(D.field('Reimbursements', 'date'), r.date)) refuse_('Date must be a day that is not in the future.', 'BAD_INPUT');
    dayFree_(book, r.date, r.note); if (!E.isFund(wallet_(book, r.from, 'Paid from'))) refuse_('Own money is paid back from the cash box or the bank.', 'BAD_INPUT');
    const w = wallet_(book, r.walletId, 'Person'); if (E.isFund(w)) refuse_('Choose the person who gets the money.', 'BAD_INPUT');
    if (!rec) {
      const ids = (Array.isArray(r.expenses) ? r.expenses : []).map(function (x) { x = text_(x, 80); const e = x[0] === '@' && book.expenses.filter(function (y) { return y.recordId === x.slice(1); })[0]; return e ? e.expenseId : x; }), owed = {}; if (!ids.length || ids.length > 200) refuse_('Choose the expenses that are paid back.', 'BAD_INPUT');
      E.owedList(book, r.walletId).forEach(function (e) { owed[e.expenseId] = e; }); let sum = 0;
      ids.forEach(function (id, i) { const e = owed[id]; if (!e || ids.indexOf(id) !== i) refuse_('For ' + id + ' no own money of ' + w.name + ' is open. It was paid back already, was not accepted, or belongs to somebody else.'); if (e.date > r.date) refuse_(id + ' was spent after this day.', 'BAD_INPUT'); sum += E.P(e.own); });
      if (r.amount !== undefined && r.amount !== '' && E.P(r.amount) !== sum) refuse_('These expenses come to ' + E.rupees(sum) + '.', 'BAD_INPUT');
      c.data.expenses = r.expenses = ids; c.data.amount = r.amount = E.R(sum);
    }
  }
  holds_(booksWith_('back', r), [r.from, rec && rec.from], rec && rec.date < r.date ? rec.date : r.date); changed_(['Reimbursements']);
}
function checkRegular_(c) {
  const used = c.rec && books_().expenses.some(function (e) { return e.regularId === c.rec.regularId && e.status !== 'Cancelled'; }), r = coming_(c);
  if (c.operation === 'cancel') { if (used) refuse_('This regular payment was paid before. Set it to Ended instead.'); changed_(['Regular_Payments']); return; }
  if (used) fixed_(c, ['item', 'every', 'startMonth'], 'This regular payment was paid before. Set it to Ended and add a new one.');
  if (!(r.dueDay >= 1 && r.dueDay <= 31 && r.dueDay % 1 === 0)) refuse_('The due day must be 1 to 31.', 'BAD_INPUT'); if (r.endMonth && r.endMonth < r.startMonth) refuse_('The last month cannot be before the first month.', 'BAD_INPUT');
  if (r.walletId) wallet_(books_(), r.walletId); changed_(['Regular_Payments']);
}
/** A limit counts from its day on, so that a closed day keeps the rules it was closed with. */
function checkLimit_(c) {
  const book = books_(), last = E.closedUntil(book), r = coming_(c);
  if (c.rec && c.rec.startDate <= last && (c.operation === 'cancel' || Object.keys(c.data).some(function (k) { return k !== 'note' && c.data[k] !== c.rec[k]; }))) refuse_('Closed days were checked with this limit. Add a new one that starts today.');
  if (c.operation !== 'cancel') {
    fixed_(c, ['kind']); if (r.startDate <= last) refuse_('The days up to ' + last + ' are closed. Let the limit start later.', 'BAD_INPUT');
    if (r.kind === 'Budget for a month') { if (!r.forWhat) c.data.forWhat = r.forWhat = 'All expenses'; } else if (r.forWhat) refuse_('Only a budget is for one category or item.', 'BAD_INPUT');
    if (['Days to settle an advance', 'Price rise in percent'].indexOf(r.kind) !== -1 && !(r.value >= 1 && r.value <= 1000 && r.value % 1 === 0)) refuse_(r.kind + ' must be a whole number.', 'BAD_INPUT');
    if (book.limits.some(function (l) { return l.recordId !== r.recordId && l.status === 'Active' && l.kind === r.kind && l.startDate === r.startDate && l.forWhat === (r.forWhat || ''); })) refuse_('There is a limit of this kind for this day already. Change that one.', 'IN_USE');
  }
  changed_(['Expense_Limits']);
}
/** The script works out what the notes come to and what the books say. The balance itself is never changed by a count. */
function checkCashCount_(c) {
  const book = books_(), r = coming_(c); if (c.rec) { if (c.rec.date <= E.closedUntil(book)) refuse_('The day of this count is closed.', 'DAY_CLOSED'); fixed_(c, ['date', 'walletId', 'counted', 'book', 'difference']); if (c.data.notes && JSON.stringify(c.data.notes) !== JSON.stringify(c.rec.notes)) refuse_('A count is not edited. Count again, or cancel this one.'); }
  else {
    serverOnly_(c, ['book', 'difference']); delete c.data.counted; const w = wallet_(book, r.walletId); if (w.kind === 'Bank / UPI') refuse_('Money in the bank cannot be counted.', 'BAD_INPUT'); if (r.date <= E.closedUntil(book)) refuse_('This day is closed. Count for today.', 'DAY_CLOSED');
    const n = r.notes && typeof r.notes === 'object' && !Array.isArray(r.notes) ? r.notes : {}, clean = {}; let sum = 0;
    Object.keys(n).forEach(function (k) { const v = C.clean({ type: 'n' }, n[k]); if (v === '' || v === 0) return; if (XNOTES.indexOf(Number(k)) === -1 || !(v > 0 && v % 1 === 0 && v < 100000)) refuse_('Write how many notes and coins of each kind there are.', 'BAD_INPUT'); clean[k] = v; sum += Number(k) * v * 100; });
    const should = E.balances(E.flows(book, r.date))[r.walletId] || 0; Object.assign(c.data, { notes: clean, counted: E.R(sum), book: E.R(should), difference: E.R(sum - should) });
    if (sum !== should && text_(r.reason, 500).length < 3) refuse_('The count and the books differ by ' + E.rupees(Math.abs(sum - should)) + '. Write the reason.', 'BAD_INPUT');
  }
  changed_(['Cash_Counts']);
}

// ---------------------------------------------------------------------------
// Closing a day, and a reversal
// ---------------------------------------------------------------------------
/** step close: { day, note }. step reverse: { table, recordId, reason }. { rows: the changed records, as in changes } */
function expenseStep_(b, me) {
  const code = codeOf_(b), book = books_(), today = C.todayIndia(), give = function (table, list) { return shown_(table, list, me); };
  if (b.step === 'close') {
    const done = findRow_('Closed_Days', 'recordId', code); if (done) return { rows: give('Closed_Days', [done]) };
    const day = C.clean({ type: 'd' }, b.day), no = day && !C.problem({ type: 'd', heading: 'Day' }, day) ? E.closeProblem(book, day, today) : 'Choose a day.'; if (no) refuse_(no, 'BAD_INPUT');
    const wrong = E.check(book); if (wrong.length) refuse_('The books do not fit, so the day stays open: ' + wrong[0] + '.');
    const bal = E.balances(E.flows(book, day)), keep = {}; Object.keys(bal).forEach(function (w) { if (bal[w]) keep[w] = E.R(bal[w]); });
    const list = E.entriesOf(book, day), rec = insert_('Closed_Days', { day: day, entries: list.length, total: E.R(E.total(E.spending(book, { from: day, to: day }))), balances: keep, note: text_(b.note, 500), closedAt: now_() }, code, me, b.at);
    changed_(['Closed_Days']); audit_(me, 'DAY_CLOSED', day, C.many(list.length, 'entry', 'entries') + ', ' + E.rupees(E.P(rec.total)), code); return { rows: give('Closed_Days', [rec]) };
  }
  if (b.step !== 'reverse' || ['Money_Moves', 'Expenses', 'Reimbursements'].indexOf(b.table) === -1) refuse_('Choose what to do.', 'BAD_INPUT');
  const table = b.table, part = { Money_Moves: 'moves', Expenses: 'expenses', Reimbursements: 'back' }[table], key = D.TABLES[table].key, reason = text_(b.reason, 500), rec = findRow_(table, 'recordId', String(b.recordId || '')); if (!rec) throw fail_('NOT_FOUND', 'That entry was not found.');
  let turn = findRow_(table, 'recordId', code);
  if (!turn) {
    if (reason.length < 3) refuse_('Write a reason for the reversal.', 'BAD_INPUT');
    if (rec.reversalOf || rec.reversedBy) refuse_('This entry was taken back already.'); if (!E.counted(rec) || rec.before) refuse_('This entry does not count, so there is nothing to take back.');
    if (rec.date > E.closedUntil(book)) refuse_('The day ' + rec.date + ' is still open. Correct or cancel the entry itself.'); if (today <= E.closedUntil(book)) refuse_('Today is closed already. Do this tomorrow.', 'DAY_CLOSED');
    if (table === 'Expenses' && E.paidBack(book)[rec.expenseId]) refuse_('The own money in ' + rec.expenseId + ' was paid back with ' + E.paidBack(book)[rec.expenseId] + '. Take that payment back first.');
    const data = {}; D.TABLES[table].fields.forEach(function (f) { if ([key, 'answers', 'reversedBy', 'lateReason', 'dueDate'].indexOf(f.name) === -1 && rec[f.name] !== '') data[f.name] = rec[f.name]; });
    ['amount', 'total', 'own'].forEach(function (n) { if (typeof data[n] === 'number' && data[n]) data[n] = -data[n]; }); if (table === 'Expenses') data.lines = E.linesOf(rec).map(E.turned);
    Object.assign(data, { date: today, reversalOf: rec[key], note: reason });
    const ids = [rec.from, rec.to, rec.walletId].filter(Boolean); ids.forEach(function (id) { wallet_(book, id); }); holds_(booksWith_(part, Object.assign({ recordId: code, createdAt: '' }, data)), ids, today);
    turn = insert_(table, data, code, me, b.at); audit_(me, 'REVERSED', rec[key], turn[key] + ': ' + reason, code);
  } else if (turn.reversalOf !== rec[key]) refuse_('This code belongs to another entry.', 'BAD_INPUT');
  if (!rec.reversedBy) storeMany_(table, [{ rec: rec, data: { reversedBy: turn[key] } }], code, me, reason || 'Reversal');
  changed_([table]); if (table === 'Expenses') expenseLines_(turn, code, me, b.at);
  const rows = give(table, [turn, rec]), adv = table === 'Money_Moves' && findRow_('Advances', 'recordId', rec.recordId + '-adv');
  if (adv) { storeMany_('Advances', [{ rec: adv, data: { status: 'Cancelled' } }], code, me, 'Because of ' + turn[key]); changed_(['Advances']); rows.push.apply(rows, give('Advances', [adv])); }
  return { rows: rows };
}

// ---------------------------------------------------------------------------
// Set-up, the daily check and the morning e-mail
// ---------------------------------------------------------------------------
function expenseOpen_() { return !!prop_('DB_expense'); }
/** The two parts of the site fund. They are the same in TEST and LIVE. */
function fundWallets_() {
  let n = 0; [['wallet-cash', 'Cash box'], ['wallet-bank', 'Bank / UPI']].forEach(function (x) { if (findRow_('Wallets', 'recordId', x[0])) return; insert_('Wallets', { name: x[1], kind: x[1] }, x[0], SYSTEM_); n++; }); return n;
}
/** [good, words]: does all money that came in stand somewhere, and do the lists agree? */
function expenseCheck_() {
  const book = books_(), bad = E.check(book), sum = {}, s = E.sums(book); rows_('Expense_Lines').forEach(function (l) { if (l.status !== 'Cancelled') sum[l.expenseId] = (sum[l.expenseId] || 0) + E.P(l.amount); });
  book.expenses.forEach(function (e) { if (e.status !== 'Cancelled' && sum[e.expenseId] !== E.P(e.total)) bad.push(e.expenseId + ': its lines in the sheet differ'); });
  return [!bad.length, bad.length ? bad.slice(0, 5).join('; ') : book.expenses.length + ' expenses and ' + book.moves.length + ' movements of money fit to the paisa' + (s.received || s.opening ? '' : '. Nothing was received yet')];
}
/** Lines for the morning e-mail. */
function expenseDigest_() { return expenseOpen_() ? E.alerts(books_()).map(function (a) { return '  ' + a.title + ': ' + a.text; }) : []; }

// ---------------------------------------------------------------------------
// What was done, and a copy of everything
// ---------------------------------------------------------------------------
const X_LOG_MOST = 1500;
/** A value of the history in words. */
function xWords_(table, name, v) {
  if (v === '' || v === undefined || v === null) return ''; if (v === true) return 'Yes'; if (v === false) return 'No'; if (typeof v !== 'object') return String(v);
  if (name === 'lines' && Array.isArray(v)) return v.map(function (l) { return [l.item, E.rupees(E.P(l.amount)), E.details(l)].filter(String).join(', '); }).join('; ');
  if (name === 'answers') return Object.keys(v).map(function (k) { return v[k].how + ': ' + v[k].why; }).join('; ');
  return Array.isArray(v) ? v.join(', ') : Object.keys(v).map(function (k) { return k + ': ' + v[k]; }).join(', ');
}
/** Every change of the days b.from to b.to, the newest first: { rows: [{ time, operator, table, operation, key, reason, changes: [[heading, old, new]] }], more }. What the script wrote as a follow-up is left out. */
function expenseLog_(b) {
  const from = C.clean({ type: 'd' }, b.from), to = C.clean({ type: 'd' }, b.to), day = function (t) { return new Date(Date.parse(t) + 19800000).toISOString().slice(0, 10); }, names = {}, tables = Object.keys(XPARTS).map(function (k) { return XPARTS[k]; }).filter(function (t) { return D.TABLES[t].db === 'expense'; });
  const keyOf = function (t, id) { if (!names[t]) { names[t] = {}; const keys = column_(t, D.TABLES[t].key); column_(t, 'recordId').forEach(function (r, i) { names[t][r] = keys[i]; }); } return names[t][id] || ''; };
  const all = rows_(D.HISTORY('expense')).filter(function (h) { const d = day(h.madeAt || h.savedAt); return tables.indexOf(h.table) !== -1 && String(h.reason).indexOf('Because of ') !== 0 && h.seat !== SYSTEM_.seat && (!from || d >= from) && (!to || d <= to); }).reverse();
  return { more: Math.max(0, all.length - X_LOG_MOST), rows: all.slice(0, X_LOG_MOST).map(function (h) {
    return { time: h.madeAt || h.savedAt, operator: h.operator, table: h.table, operation: h.operation, key: keyOf(h.table, h.recordId), reason: h.reason || '', changes: Object.keys(h.changes || {}).filter(function (k) { return D.field(h.table, k); }).slice(0, 30).map(function (k) { const v = h.changes[k], pair = h.operation !== 'create' && Array.isArray(v) && v.length === 2; return [D.field(h.table, k).heading, pair ? text_(xWords_(h.table, k, v[0]), 300) : '', text_(xWords_(h.table, k, pair ? v[1] : v), 300)]; }) };
  }) };
}
function expenseExport_(b, me) {
  const out = {}, list = Object.keys(D.TABLES).filter(function (t) { return D.TABLES[t].db === 'expense'; });
  list.forEach(function (t) { const names = D.TABLES[t].fields.map(function (f) { return f.name; }).concat('recordId', 'createdAt', 'operator'); out[t] = rows_(t).map(function (r) { const x = {}; names.forEach(function (n) { if (r[n] !== '') x[n] = r[n]; }); return x; }); });
  audit_(me, 'EXPORT', 'Expense backup', list.length + ' tables');
  return { file: { system: 'BALSONS v2027', kind: 'Expense backup', environment: ENVIRONMENT, savedAt: now_(), tables: out } };
}
