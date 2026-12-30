/* BALSONS v2027 sums of the site money: fund, wallets, advances, expenses, own money, questions and alerts. The page and the gateway run this same file, to the paisa.
 * A balance is never stored. It follows from the entries: only an expense is spending, everything else moves money.
 * book: { wallets, moves, advances, expenses, back: reimbursements, counts, closed, limits, regular, docs: files of the vault, bills and vendors: of Purchase, workers: of HR }. Every part may be left out. */
(function (root) {
  'use strict';
  const D = root.BALSONS_DICTIONARY || require('./dictionary.js'), C = root.BALSONS_CHECKS || require('./checks.js');
  const FUND = ['Cash box', 'Bank / UPI'], MOST_LINES = 40, OLD_DAYS = 7, UNCLOSED_DAYS = 2, DUE_DAYS = 3, FEW = 5, FORECAST_DAYS = 7, BACK_DAYS = 28;
  /* What counts until Admin sets another value. 0: no limit is set. */
  const LIMITS = { 'Bill needed from': 500, 'Local market bill up to': 10000, 'Days to settle an advance': 7, 'Low balance of the site fund': 0, 'Low balance of a wallet': 0, 'Price rise in percent': 25, 'Cash to one person on one day': 10000, 'Budget for a month': 0 };
  /* Where the money of each kind comes from and goes to. '' is outside: the company, the old register or HR. */
  const ENDS = { 'Money received': ['', 'fund'], 'Money given': ['fund', 'person'], 'Transfer': ['any', 'same'], 'Money returned': ['person', 'fund'], 'Money sent back': ['fund', ''], 'Moved to HR': ['person', ''], 'Opening balance': ['', 'any'] };
  /* What the portal asks for an item, besides quantity and rate. */
  const MEAL = ['persons'], TRIP = ['from', 'to', 'vehicle'], ASKS = { Breakfast: MEAL, Lunch: MEAL, 'Dinner/Mess': MEAL, 'Tea & Snacks': MEAL, 'Room Rent': ['month', 'room', 'persons'], 'Electricity Charges': ['month', 'room', 'meterFrom', 'meterTo'], 'Accommodation Maintenance': ['room'],
    'Local Travel': TRIP, 'Auto/Taxi': TRIP, 'Bus/Train Tickets': ['from', 'to', 'persons'], 'Employee Transportation': ['from', 'to', 'vehicle', 'persons'], 'Petrol/Diesel': ['litres', 'vehicle'], 'Toll Charges': ['vehicle'], 'Vehicle Maintenance': ['vehicle'], 'Mobile Recharge': ['month'], 'Internet Charges': ['month'], 'Police Verification': ['empId'] };
  const LINE = { item: 's', qty: 'n', unit: 's', rate: 'm', amount: 'm', persons: 'n', vehicle: 's', litres: 'n', room: 's', month: 's', meterFrom: 'n', meterTo: 'n', from: 's', to: 's', empId: 's', note: 's' },
    WORDS = { item: 'Item', qty: 'Quantity', unit: 'Unit', rate: 'Rate', amount: 'Amount', persons: 'Persons', vehicle: 'Vehicle', litres: 'Litres', room: 'Room', month: 'For the month', meterFrom: 'Meter before', meterTo: 'Meter now', from: 'From', to: 'To', empId: 'Worker', note: 'Note' };
  const CATEGORY = {}; Object.keys(D.EXPENSE_LIST).forEach(function (c) { D.EXPENSE_LIST[c].forEach(function (i) { CATEGORY[i] = c; }); });

  // ---------------------------------------------------------------- Small parts
  const P = function (n) { return Math.round((Number(n) || 0) * 100); }, R = function (p) { return p / 100; };      // rupees to paise and back: every sum is made in whole paise
  const all = function (book, name) { return book[name] || []; }, idOf = function (table, r) { return r[D.TABLES[table].key] || '@' + r.recordId; };
  const counted = function (r) { return r.status === 'Noted' && !r._refused; };
  const addDays = function (day, n) { return new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }, daysFrom = function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); };
  const monthEnd = function (month) { return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10); }, addMonths = function (month, n) { return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7); };
  const tight = function (s) { return String(s || '').toUpperCase().replace(/^\s*M\/?S\.?\s+/, '').replace(/[^A-Z0-9\u0900-\u097f]/g, ''); };
  const sameShop = function (a, b) { return a.gstin && b.gstin ? a.gstin === b.gstin : !!tight(a.shop) && tight(a.shop) === tight(b.shop); };
  const rupees = function (p) { return 'Rs ' + R(p).toLocaleString('en-IN', { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 }); };
  const byTime = function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.createdAt || '~') < String(b.createdAt || '~') ? -1 : String(a.createdAt || '~') > String(b.createdAt || '~') ? 1 : 0; };
  const isFund = function (w) { return !!w && FUND.indexOf(w.kind) !== -1; };
  function wallets(book) { const m = {}; all(book, 'wallets').forEach(function (w) { m[idOf('Wallets', w)] = w; if (w.recordId) m['@' + w.recordId] = m['@' + w.recordId] || w; }); return m; }
  /** The last day that is closed. Every day up to it is closed too. */
  function closedUntil(book) { return all(book, 'closed').reduce(function (m, d) { return d.day > m ? d.day : m; }, ''); }

  // ---------------------------------------------------------------- Limits
  /** The value of a limit on a day. forWhat: only for a budget. */
  function limit(book, kind, day, forWhat) {
    const hit = all(book, 'limits').filter(function (l) { return l.status === 'Active' && !l._refused && l.kind === kind && l.startDate <= day && (kind !== 'Budget for a month' || (l.forWhat || 'All expenses') === (forWhat || 'All expenses')); })
      .sort(function (a, b) { return a.startDate < b.startDate ? 1 : a.startDate > b.startDate ? -1 : String(a.createdAt || '~') < String(b.createdAt || '~') ? 1 : -1; })[0];
    return hit ? hit.value : LIMITS[kind];
  }

  // ---------------------------------------------------------------- Lines of a bill
  /** { lines, total, bad }: the lines in their stored form, their sum in rupees, and the first thing that is wrong. */
  function cleanLines(list) {
    if (!Array.isArray(list) || !list.length) return { lines: [], total: 0, bad: 'Choose the item and enter the amount.' };
    if (list.length > MOST_LINES) return { lines: [], total: 0, bad: 'One bill can have ' + MOST_LINES + ' lines.' };
    let bad = '', sum = 0;
    const lines = list.map(function (x, i) {
      const l = {}, say = function (t) { if (!bad) bad = (list.length > 1 ? 'Line ' + (i + 1) + ': ' : '') + t; };
      x = x && typeof x === 'object' ? x : {};
      Object.keys(x).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(LINE, k)) say('The field "' + String(k).slice(0, 40) + '" is not known.'); });
      Object.keys(LINE).forEach(function (k) {
        const v = C.clean({ type: LINE[k], check: k === 'vehicle' ? 'vehicle' : undefined }, x[k]); if (v === '') return;
        const p = C.problem({ type: LINE[k], heading: WORDS[k], check: k === 'month' ? 'month' : undefined }, v); if (p) say(p);
        l[k] = v;
      });
      if (D.EXPENSE_ITEMS.indexOf(l.item) === -1) say(l.item ? '"' + String(l.item).slice(0, 60) + '" is not one of the 23 items. Other costs do not belong in this portal.' : 'Choose the item.');
      if (l.amount === undefined && l.qty > 0 && l.rate > 0) l.amount = R(Math.round(l.qty * l.rate * 100));
      if (!(l.amount > 0)) say('Enter the amount.');
      else if (l.qty > 0 && l.rate > 0 && Math.abs(P(l.amount) - l.qty * l.rate * 100) > 100) say('Quantity and rate come to ' + rupees(Math.round(l.qty * l.rate * 100)) + ', but the amount is ' + rupees(P(l.amount)) + '.');
      if (l.persons !== undefined && !(l.persons > 0 && l.persons % 1 === 0)) say('Persons must be a whole number.');
      if (l.meterFrom !== undefined && l.meterTo !== undefined && l.meterTo < l.meterFrom) say('The meter now cannot be below the meter before.');
      sum += P(l.amount); return l;
    });
    return { lines: lines, total: R(sum), bad: bad };
  }
  const itemOf = function (lines) { const first = lines[0].item; return lines.every(function (l) { return l.item === first; }) ? first : 'Several items'; };
  /** The lines of an expense. An entry that waits on the device and an old total have one line too. */
  const linesOf = function (e) { return Array.isArray(e.lines) && e.lines.length ? e.lines : [{ item: e.item, amount: e.total }]; };
  /** The opposite of a line, for a reversal. Added to the first one nothing is left, neither money nor units. */
  function turned(l) { const x = Object.assign({}, l); ['amount', 'qty', 'persons', 'litres'].forEach(function (k) { if (typeof x[k] === 'number') x[k] = -x[k]; }); if (l.meterTo !== undefined && l.meterFrom !== undefined) { x.meterFrom = l.meterTo; x.meterTo = l.meterFrom; } return x; }
  /** Words about a line: 24 persons, 12 litres, OD 02 AB 1234. */
  function details(l) {
    return [l.qty ? l.qty + (l.unit ? ' ' + l.unit : '') + (l.rate ? ' at ' + rupees(P(l.rate)) : '') : '', l.persons ? C.many(l.persons, 'person') : '', l.litres ? l.litres + ' litres' : '', l.vehicle, l.room ? 'Room ' + String(l.room).replace(/^room\s+/i, '') : '', l.month, l.meterTo !== undefined ? 'Meter ' + (l.meterFrom === undefined ? '' : l.meterFrom + ' to ') + l.meterTo : '', l.from || l.to ? [l.from, l.to].filter(Boolean).join(' to ') : '', l.empId, l.note].filter(Boolean).join(', ');
  }
  /** What one unit of a line costs: [price in paise, unit], or null when the line has no quantity. */
  function unitPrice(l) {
    const a = P(l.amount);
    if (l.persons && MEAL === ASKS[l.item]) return [a / l.persons, 'person']; if (l.litres) return [a / l.litres, 'litre'];
    if (l.item === 'Electricity Charges' && l.meterTo - l.meterFrom) return [a / (l.meterTo - l.meterFrom), 'unit of electricity'];      // in a reversal both are below zero
    if (l.qty) return [a / l.qty, l.unit || 'piece']; return l.persons ? [a / l.persons, 'person'] : null;
  }

  // ---------------------------------------------------------------- Where the money is
  /** Every movement in paise: [{ date, createdAt, kind, from, to, paise, table, rec }]. '' is outside. Own money moves nothing until it is paid back. */
  function flows(book, until) {
    if (!until && book._flows) return book._flows;
    const out = [], put = function (table, rec, kind, from, to, paise) { if (paise && (!until || rec.date <= until)) out.push({ date: rec.date, createdAt: rec.createdAt, kind: kind, from: from || '', to: to || '', paise: paise, table: table, rec: rec }); };
    all(book, 'moves').forEach(function (m) { if (counted(m)) put('Money_Moves', m, m.kind, m.from, m.to, P(m.amount)); });
    all(book, 'expenses').forEach(function (e) { if (counted(e) && !e.before) put('Expenses', e, 'Expense', e.walletId, '', P(e.total) - P(e.own)); });
    all(book, 'back').forEach(function (b) { if (counted(b)) put('Reimbursements', b, 'Reimbursement', b.from, '', P(b.amount)); });
    if (!until) Object.defineProperty(book, '_flows', { value: out, enumerable: false }); return out;
  }
  /** { wallet: paise } */
  function balances(list) { const m = {}; list.forEach(function (f) { if (f.from) m[f.from] = (m[f.from] || 0) - f.paise; if (f.to) m[f.to] = (m[f.to] || 0) + f.paise; }); return m; }
  /** The lowest evening balance of a wallet from a day on, and today's: { paise, date }. An entry of an earlier day must not take money that was not there on that day. */
  function lowest(list, wallet, from) {
    const day = {}; let sum = 0, low = null;
    list.forEach(function (f) { if (f.from === wallet) day[f.date] = (day[f.date] || 0) - f.paise; if (f.to === wallet) day[f.date] = (day[f.date] || 0) + f.paise; });
    const days = Object.keys(day).sort(); if (!days.length || days[0] > from) low = { paise: 0, date: from };      // before the first entry there was nothing
    days.forEach(function (d, i) { sum += day[d]; if ((d >= from || i === days.length - 1 || days[i + 1] > from) && (!low || sum < low.paise)) low = { paise: sum, date: d < from ? from : d }; });
    return low || { paise: 0, date: from };
  }
  /** Received = spent company money + paid back + sent back + moved to HR + fund + wallets. Every part in paise. */
  function sums(book, until) {
    const list = flows(book, until), w = wallets(book), s = { received: 0, opening: 0, given: 0, returned: 0, transferred: 0, sentBack: 0, movedHr: 0, spentCompany: 0, spentOwn: 0, before: 0, paidBack: 0, fund: 0, cash: 0, bank: 0, wallets: 0, unknown: 0 }, bal = balances(list);
    const NAME = { 'Money received': 'received', 'Opening balance': 'opening', 'Money given': 'given', 'Money returned': 'returned', 'Transfer': 'transferred', 'Money sent back': 'sentBack', 'Moved to HR': 'movedHr', 'Expense': 'spentCompany', 'Reimbursement': 'paidBack' };
    list.forEach(function (f) { s[NAME[f.kind]] += f.paise; });
    all(book, 'expenses').forEach(function (e) { if (!counted(e) || (until && e.date > until)) return; if (e.before) s.before += P(e.total); else s.spentOwn += P(e.own); });
    Object.keys(bal).forEach(function (id) { const x = w[id]; if (!x) s.unknown += Math.abs(bal[id]); else if (isFund(x)) { s.fund += bal[id]; s[x.kind === FUND[0] ? 'cash' : 'bank'] += bal[id]; } else s.wallets += bal[id]; });
    s.spent = s.spentCompany + s.spentOwn; s.owed = s.spentOwn - s.paidBack; s.available = s.fund + s.wallets; s.balance = bal;
    s.difference = s.received + s.opening - s.spentCompany - s.paidBack - s.sentBack - s.movedHr - s.fund - s.wallets;
    return s;
  }
  /** The open advances of a wallet, oldest first: [{ move, advance, amount, settled, open, dueDate, late: days }]. What goes out settles the oldest one first, so the open ones together are the balance. */
  function lots(book, wallet, today) {
    const adv = {}, less = {}; let out = 0; today = today || C.todayIndia();
    all(book, 'advances').forEach(function (a) { if (a.status !== 'Cancelled') adv[a.moveId] = a; });
    const list = flows(book), mine = list.filter(function (f) { return f.to === wallet && !f.rec.reversalOf; }).sort(byTime);
    list.forEach(function (f) { if (f.from === wallet) out += f.paise; if (f.to === wallet && f.rec.reversalOf) less[f.rec.reversalOf] = (less[f.rec.reversalOf] || 0) - f.paise; });
    return mine.map(function (f) {
      const m = f.rec, amount = f.paise - (less[m.moveId] || 0), settled = Math.max(0, Math.min(amount, out)), a = adv[m.moveId], due = (a ? a.dueDate : m.dueDate) || ''; out -= settled;
      return { move: m, advance: a || null, purpose: (a ? a.purpose : m.purpose) || m.kind, amount: amount, settled: settled, open: amount - settled, dueDate: due, late: amount > settled && due && due < today ? daysFrom(due, today) : 0 };
    });
  }
  /** Which own-money expense was paid back with which reimbursement: { expense: number }. */
  function paidBack(book) { const m = {}; all(book, 'back').forEach(function (b) { if (counted(b) && !b.reversalOf && !b.reversedBy) (b.expenses || []).forEach(function (id) { m[id] = b.reimbursementId || '@' + b.recordId; }); }); return m; }
  /** Expenses with own money that the company still owes. wallet: of one person. */
  function owedList(book, wallet) { const done = paidBack(book); return all(book, 'expenses').filter(function (e) { return counted(e) && !e.before && P(e.own) > 0 && !e.reversalOf && !e.reversedBy && !done[e.expenseId] && (!wallet || e.walletId === wallet); }).sort(byTime); }

  // ---------------------------------------------------------------- Bills and questions
  /** What several questions need, worked out once for a book. */
  function look(book) {
    if (book._look) return book._look;
    const files = {}, prints = {}, days = {}, cash = {}, numbers = {}, regular = {}, price = {}, real = all(book, 'expenses').filter(function (e) { return counted(e) && !e.before && !e.reversalOf && !e.reversedBy; }).sort(byTime), push = function (m, k, v) { (m[k] = m[k] || []).push(v); };
    all(book, 'docs').forEach(function (d) { if (d.status !== 'Active' || d.department !== 'expense' || !d.reference) return; push(files, d.reference, d); if (d.fingerprint) push(prints, d.fingerprint, d); });
    real.forEach(function (e) {
      push(days, e.date + ' ' + P(e.total), e); if (e.billNo) push(numbers, tight(e.billNo), e); if ((e.method || 'Cash') === 'Cash' && e.shop) push(cash, e.date + ' ' + tight(e.shop), e); if (e.regularId) push(regular, e.regularId + ' ' + e.regularMonth, e);
      linesOf(e).forEach(function (l) { const u = unitPrice(l); if (u) push(price, l.item + ' ' + u[1], [e.date, u[0], e]); });
    });
    const v = {}; all(book, 'vendors').forEach(function (x) { v[x.vendorId] = x; });
    const bills = all(book, 'bills').filter(function (b) { return b.status !== 'Cancelled'; }).map(function (b) { const x = v[b.vendorId] || {}; return { rec: b, shop: x.name, gstin: x.gstin, billNo: b.billNo, date: b.billDate, total: b.total }; }), billOf = {}, byId = {};
    bills.forEach(function (b) { push(billOf, 'n' + tight(b.billNo), b); push(billOf, 'd' + b.date, b); }); real.forEach(function (e) { if (e.expenseId) byId[e.expenseId] = e; });
    const look = { billOf: billOf, byId: byId, files: files, prints: prints, days: days, cash: cash, numbers: numbers, regular: regular, price: price, real: real };
    Object.defineProperty(book, '_look', { value: look, enumerable: false }); return look;
  }
  const filesOf = function (book, e) { const f = look(book).files; return (f[e.expenseId] || []).concat(e.recordId ? f['@' + e.recordId] || [] : []); };
  /** here, not needed, no bill (a reason is given), unreadable or missing. */
  function billState(book, e) { return e.badBill ? 'unreadable' : filesOf(book, e).length ? 'here' : e.before || e.reversalOf || e.total < limit(book, 'Bill needed from', e.date) ? 'not needed' : e.noBill ? 'no bill' : 'missing'; }
  /** The average price of an item in the four weeks before a day: { average, count }, or null with fewer than five entries. */
  function usual(book, item, unit, day, but) { const from = addDays(day, -BACK_DAYS), l = [], all = look(book).price[item + ' ' + unit] || []; let low = 0, high = all.length;
    while (low < high) { const mid = (low + high) >> 1; if (all[mid][0] < from) low = mid + 1; else high = mid; }      // the list stands in the order of the days
    for (; low < all.length && all[low][0] < day; low++) if (all[low][2] !== but) l.push(all[low]);
    return l.length < FEW ? null : { average: l.reduce(function (n, x) { return n + x[1]; }, 0) / l.length, count: l.length }; }
  /** What Admin should look at in one expense: [{ key, kind, title, text }]. The key names the other record, so that an answer is only about that one. */
  function questions(book, e) {
    if (!counted(e) || e.before || e.reversalOf || e.reversedBy) return [];
    const L = look(book), out = [], mine = e.recordId, put = function (key, kind, title, text) { out.push({ key: key, kind: kind, title: title, text: text }); }, earlier = function (x) { return x.recordId !== mine && byTime(x, e) < 0 || x.recordId !== mine && byTime(x, e) === 0 && String(x.expenseId || '~' + x.recordId) < String(e.expenseId || '~' + mine); }, name = function (x) { return x.expenseId || 'an entry that waits to be sent'; };
    if (billState(book, e) === 'missing') put('bill', 'bill', 'The bill is missing', 'From ' + rupees(P(limit(book, 'Bill needed from', e.date))) + ' on a bill is needed. Add its photo, or write why there is none.');
    const seen = {};
    (L.days[e.date + ' ' + P(e.total)] || []).filter(earlier).forEach(function (x) { if (!(sameShop(x, e) || (!tight(x.shop) && !tight(e.shop) && x.item === e.item && x.walletId === e.walletId))) return; seen[x.recordId] = 1; put('same:' + x.recordId, 'same', 'Looks like the same bill', name(x) + ' has the same shop, day and amount.'); });
    if (e.billNo) (L.numbers[tight(e.billNo)] || []).filter(earlier).forEach(function (x) { if (!seen[x.recordId] && P(x.total) === P(e.total)) { seen[x.recordId] = 1; put('same:' + x.recordId, 'same', 'Looks like the same bill', name(x) + ' has the same bill number and amount.'); } });
    filesOf(book, e).forEach(function (d) { if (d.fingerprint) L.prints[d.fingerprint].forEach(function (o) { const x = o.reference !== d.reference && L.byId[o.reference]; if (x && !seen[x.recordId] && earlier(x)) { seen[x.recordId] = 1; put('same:' + x.recordId, 'same', 'The same photo', 'The same photo stands at ' + name(x) + '.'); } }); });
    // Only a bill with the same number or of the same day can be the same one.
    const near = []; [e.billNo ? 'n' + tight(e.billNo) : '', 'd' + e.date, 'd' + (e.billDate || e.date)].forEach(function (k) { (k && L.billOf[k] || []).forEach(function (b) { if (near.indexOf(b) === -1) near.push(b); }); });
    near.forEach(function (b) {
      const no = !!e.billNo && tight(b.billNo) === tight(e.billNo), shop = sameShop(b, e), day = b.date === (e.billDate || e.date) || b.date === e.date, sum = P(b.total) === P(e.total);
      if (shop && no && C.financialYear(b.date) === C.financialYear(e.billDate || e.date) || shop && day && sum || no && day && sum) put('purchase:' + b.rec.recordId, 'purchase', 'This bill may stand in Purchase too', 'Purchase has bill ' + b.billNo + ' of ' + (b.shop || 'a vendor') + ', ' + rupees(P(b.total)) + ', as ' + b.rec.billId + '. One bill must count once only.');
    });
    linesOf(e).forEach(function (l, i) { const u = unitPrice(l), was = u && usual(book, l.item, u[1], e.date, e), most = limit(book, 'Price rise in percent', e.date); if (was && u[0] > was.average * (1 + most / 100)) put('price:' + i, 'price', 'Dearer than usual', l.item + ': ' + rupees(Math.round(u[0])) + ' for one ' + u[1] + '. The average of the 4 weeks before is ' + rupees(Math.round(was.average)) + '.'); });
    const cash = (e.method || 'Cash') === 'Cash' ? (e.shop ? L.cash[e.date + ' ' + tight(e.shop)] || [e] : [e]) : [], paid = cash.reduce(function (n, x) { return n + P(x.total); }, 0), most = P(limit(book, 'Cash to one person on one day', e.date));
    if (most && paid > most && !cash.some(function (x) { return x !== e && !earlier(x) && x.recordId !== mine; })) put('cash', 'cash', 'Large cash payment', rupees(paid) + ' in cash to ' + (e.shop || 'one person') + ' on one day. Above ' + rupees(most) + ' the cost may not count for income tax.');
    if (e.regularId) (L.regular[e.regularId + ' ' + e.regularMonth] || []).filter(earlier).slice(0, 1).forEach(function (x) { put('regular:' + x.recordId, 'regular', 'Paid already for this month', name(x) + ' is for the same month.'); });
    return out;
  }
  /** An answer counts for the amount that it was given for. */
  const answerOf = function (e, q) { const a = e.answers && e.answers[q.key]; return a && String(a.why || '').length >= 3 && P(a.of) === P(e.total) ? a : null; };
  const open = function (book, e) { return questions(book, e).filter(function (q) { return !answerOf(e, q); }); };

  // ---------------------------------------------------------------- Days
  /** Every entry of one day: [{ table, rec }]. */
  function entriesOf(book, day) {
    const out = []; [['Money_Moves', 'moves'], ['Expenses', 'expenses'], ['Reimbursements', 'back']].forEach(function (t) { all(book, t[1]).forEach(function (r) { if (r.date === day && !r.before && r.status !== 'Cancelled' && !r._refused) out.push({ table: t[0], rec: r }); }); });
    return out.sort(function (a, b) { return byTime(a.rec, b.rec); });
  }
  /** Days with entries that are not closed, oldest first. */
  /** Why nothing can be entered for a day up to this one. */
  function closedText(last, today) { return last >= today ? 'Today is closed already. Enter it tomorrow with the date of tomorrow. The day of the bill has a field of its own.' : 'The days up to ' + last.split('-').reverse().join('-') + ' are closed. Use the date of today. The day of the bill has a field of its own.'; }
  function openDays(book) { const last = closedUntil(book), m = {}; ['moves', 'expenses', 'back'].forEach(function (n) { all(book, n).forEach(function (r) { if (r.date > last && !r.before && r.status !== 'Cancelled' && !r._refused) m[r.date] = 1; }); }); return Object.keys(m).sort(); }
  /** Why this day cannot be closed now, or ''. */
  function closeProblem(book, day, today) {
    const list = openDays(book), last = closedUntil(book);
    if (day > (today || C.todayIndia())) return 'A day in the future cannot be closed.'; if (last && day <= last) return 'This day is closed already.'; if (list.indexOf(day) === -1) return 'This day has no entries.';
    if (list[0] < day) return 'Close the earlier days first, starting with ' + list[0] + '.';
    const wait = entriesOf(book, day).filter(function (x) { return x.table === 'Expenses' && open(book, x.rec).length; }).length;
    return wait ? C.many(wait, 'entry has', 'entries have') + ' an open question. Answer it first.' : '';
  }

  // ---------------------------------------------------------------- Regular payments
  const STEP = { Month: 1, '2 months': 2, '3 months': 3, '6 months': 6, Year: 12 };
  /** What is due up to a day: [{ regular, month, due, paid: the expense or null }]. */
  function dueList(book, until) {
    const out = [], paid = {}; all(book, 'expenses').forEach(function (e) { if (counted(e) && e.regularId && !e.reversalOf && !e.reversedBy) paid[e.regularId + ' ' + e.regularMonth] = e; });
    all(book, 'regular').forEach(function (r) {
      if (r.status !== 'Active' || r._refused || !r.startMonth) return;
      for (let m = r.startMonth, n = 0; m <= until.slice(0, 7) && (!r.endMonth || m <= r.endMonth) && n < 240; m = addMonths(m, STEP[r.every] || 1), n++) { const end = monthEnd(m), due = m + '-' + ('0' + Math.min(r.dueDay, Number(end.slice(8)))).slice(-2); if (due <= until) out.push({ regular: r, month: m, due: due, paid: paid[idOf('Regular_Payments', r) + ' ' + m] || null }); }
    });
    return out.sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
  }

  // ---------------------------------------------------------------- What was spent
  /** Every counted line: [{ e, l, i, date, item, category, paise }]. o: { from, to, category, item, wallet, shop, vehicle, room, before: with the old totals }. A reversal counts below zero. */
  function spending(book, o) {
    o = o || {}; const out = [];
    all(book, 'expenses').forEach(function (e) {
      if (!counted(e) || (e.before && !o.before) || (o.from && e.date < o.from) || (o.to && e.date > o.to) || (o.wallet && e.walletId !== o.wallet) || (o.shop && tight(e.shop) !== tight(o.shop))) return;
      linesOf(e).forEach(function (l, i) { const c = CATEGORY[l.item] || ''; if ((o.category && c !== o.category) || (o.item && l.item !== o.item) || (o.vehicle && l.vehicle !== o.vehicle) || (o.room && l.room !== o.room)) return; out.push({ e: e, l: l, i: i, date: e.date, item: l.item, category: c, paise: P(l.amount) }); });
    });
    return out;
  }
  const total = function (list) { return list.reduce(function (n, x) { return n + x.paise; }, 0); };
  /** [[name, { paise, count, list }]], the largest first. by: a field of a line, or a function. */
  function group(list, by) { const m = {}; list.forEach(function (x) { const k = typeof by === 'function' ? by(x) : x[by]; if (k === '' || k === undefined || k === null) return; const g = m[k] = m[k] || { paise: 0, count: 0, list: [] }; g.paise += x.paise; g.count++; g.list.push(x); }); return Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (a, b) { return b[1].paise - a[1].paise; }); }
  /** What a month will cost: spent so far, the usual spending of a day for the days that are left, and the regular payments that are still due. null before there are seven days of entries. */
  function forecast(book, today) {
    const month = today.slice(0, 7), first = month + '-01', last = monthEnd(month), recent = spending(book, { from: addDays(today, -BACK_DAYS), to: addDays(today, -1) }).filter(function (x) { return !x.e.regularId; }), days = {}; recent.forEach(function (x) { days[x.date] = 1; });
    const have = Object.keys(days).sort(); if (have.length < FORECAST_DAYS) return null;
    const daily = total(recent) / (daysFrom(have[0], addDays(today, -1)) + 1), soFar = total(spending(book, { from: first, to: today })), left = daysFrom(today, last), due = dueList(book, last).filter(function (d) { return !d.paid && d.due >= first; }).reduce(function (n, d) { return n + P(d.regular.amount); }, 0);
    return { paise: Math.round(soFar + daily * left + due), soFar: soFar, daily: Math.round(daily), left: left, due: due, days: have.length };
  }
  /** Budgets of the month of a day: [{ forWhat, paise, spent, percent }]. */
  function budgets(book, today) {
    const names = {}, month = today.slice(0, 7), out = []; all(book, 'limits').forEach(function (l) { if (l.kind === 'Budget for a month' && l.status === 'Active') names[l.forWhat || 'All expenses'] = 1; });
    Object.keys(names).forEach(function (n) { const most = P(limit(book, 'Budget for a month', monthEnd(month) < today ? monthEnd(month) : today, n)); if (!most) return; const o = { from: month + '-01', to: today }; if (n !== 'All expenses') o[D.EXPENSE_LIST[n] ? 'category' : 'item'] = n; const s = total(spending(book, o)); out.push({ forWhat: n, paise: most, spent: s, percent: Math.floor(s / most * 100) }); });
    return out;
  }
  /** The cost of one unit in a list of lines: [[item, unit, paise for one, units, entries, lowest, highest]]. */
  function unitCosts(list) {
    const m = {}; list.forEach(function (x) { const u = unitPrice(x.l); if (!u) return; const k = x.item + '|' + u[1], g = m[k] = m[k] || { item: x.item, unit: u[1], paise: 0, units: 0, count: 0, low: Infinity, high: 0 }; g.paise += x.paise; g.units += x.paise / u[0]; g.count++; if (x.paise > 0) { g.low = Math.min(g.low, u[0]); g.high = Math.max(g.high, u[0]); } });
    return Object.keys(m).map(function (k) { return m[k]; }).filter(function (g) { return g.units > 0.0001; }).map(function (g) { return { item: g.item, unit: g.unit, one: Math.round(g.paise / g.units), units: Math.round(g.units * 1000) / 1000, count: g.count, low: Math.round(g.low), high: Math.round(g.high) }; });
  }
  /** Entries of more than twice the average of the entries of the same item before, when there are at least five of them. */
  function unusual(book, from, to) {
    const seen = {}, out = []; spending(book).filter(function (x) { return !x.e.reversalOf && !x.e.reversedBy; }).sort(function (a, b) { return byTime(a.e, b.e); }).forEach(function (x) { const s = seen[x.item] = seen[x.item] || [0, 0], avg = s[1] ? s[0] / s[1] : 0; if (s[1] >= FEW && x.paise > 2 * avg && x.date >= from && x.date <= to) out.push({ x: x, average: Math.round(avg) }); s[0] += x.paise; s[1]++; });
    return out.sort(function (a, b) { return b.x.paise - a.x.paise; });
  }
  /** Where money can be saved: the same item for the same unit costs less at another shop, or costs more than in the four weeks before. */
  function savings(book, today) {
    const from = addDays(today, -2 * BACK_DAYS), out = [], by = {};
    spending(book, { from: from, to: today }).forEach(function (x) { const u = unitPrice(x.l); if (!u || !(x.paise > 0) || x.e.reversedBy) return; const k = x.item + '|' + u[1], s = tight(x.e.shop); if (!s) return; const g = by[k] = by[k] || {}, h = g[s] = g[s] || { shop: x.e.shop, paise: 0, units: 0, count: 0 }; h.paise += x.paise; h.units += x.paise / u[0]; h.count++; });
    Object.keys(by).forEach(function (k) {
      const l = Object.keys(by[k]).map(function (s) { return by[k][s]; }).filter(function (h) { return h.count >= 3; }).map(function (h) { return Object.assign({ one: h.paise / h.units }, h); }).sort(function (a, b) { return a.one - b.one; }), low = l[0], p = k.split('|');
      l.slice(1).forEach(function (h) { const save = Math.round((h.one - low.one) * h.units); if (h.one > low.one * 1.05 && save >= 100) out.push({ item: p[0], unit: p[1], paise: save, text: low.shop + ' took ' + rupees(Math.round(low.one)) + ' for one ' + p[1] + ', ' + h.shop + ' took ' + rupees(Math.round(h.one)) + '.' }); });
    });
    return out.sort(function (a, b) { return b.paise - a.paise; });
  }

  // ---------------------------------------------------------------- Do the books fit?
  /** What does not fit, in words. An empty list is right. */
  function check(book) {
    const out = [], w = wallets(book), s = sums(book), kind = function (id) { return !id ? '' : isFund(w[id]) ? 'fund' : w[id] ? 'person' : '?'; };
    if (s.difference || s.unknown) out.push(rupees(Math.abs(s.difference) || s.unknown) + ' of the money received stands nowhere');
    all(book, 'moves').forEach(function (m) { const e = ENDS[m.kind]; if (!counted(m)) return; const a = kind(m.from), b = kind(m.to), good = e && (e[0] === '' ? a === '' : e[0] === 'any' ? a === 'fund' || a === 'person' : a === e[0]) && (e[1] === '' ? b === '' : e[1] === 'any' ? b === 'fund' || b === 'person' : e[1] === 'same' ? b === a && m.from !== m.to : b === e[1]); if (!good) out.push((m.moveId || 'an entry') + ' goes the wrong way'); });
    all(book, 'expenses').forEach(function (e) { if (counted(e) && Array.isArray(e.lines) && e.lines.reduce(function (n, l) { return n + P(l.amount); }, 0) !== P(e.total)) out.push((e.expenseId || 'an expense') + ': the lines do not add up to the total'); });
    Object.keys(s.balance).forEach(function (id) { if (s.balance[id] < 0) out.push((w[id] ? w[id].name : id) + ' is below zero'); });
    all(book, 'closed').forEach(function (d) { const now = balances(flows(book, d.day)), was = d.balances || {}; if (Object.keys(now).concat(Object.keys(was)).some(function (id) { return (now[id] || 0) !== P(was[id]); })) out.push('The balances of the closed day ' + d.day + ' are not what they were'); });
    return out;
  }
  /** The last count of a wallet that did not fit, when no later count did: [{ count, wallet }]. */
  /** What a count and the books differ by. Less than one rupee is no difference, because there is no coin for it. */
  function gap(counted, should) { return Math.abs(counted - should) < 100 ? 0 : counted - should; }
  function countsOff(book) { const last = {}, w = wallets(book); all(book, 'counts').filter(function (c) { return c.status !== 'Cancelled' && !c._refused; }).sort(byTime).forEach(function (c) { last[c.walletId] = c; }); return Object.keys(last).filter(function (k) { return gap(P(last[k].difference), 0); }).map(function (k) { return { count: last[k], wallet: w[k] || {} }; }); }

  /** What needs a look, the most urgent first: [{ key, level: bad or warn, title, text, count, go }]. go: the screen that shows it. */
  function alerts(book, today) {
    today = today || C.todayIndia(); const out = [], put = function (key, level, title, text, count, go) { out.push({ key: key, level: level, title: title, text: text, count: count, go: go }); }, w = wallets(book), s = sums(book), n = C.many;
    const wrong = check(book); if (wrong.length) put('books', 'bad', 'The books do not fit', wrong.slice(0, 3).join('. ') + '.', wrong.length, 'funds');
    countsOff(book).forEach(function (x) { put('count', 'bad', 'A cash count does not fit', x.wallet.name + ': ' + rupees(Math.abs(P(x.count.difference))) + (x.count.difference > 0 ? ' too much' : ' missing') + ' on ' + x.count.date + '. Reason: ' + x.count.reason, 1, 'count'); });
    const real = look(book).real, late = [], left = [], low = [];
    all(book, 'wallets').forEach(function (x) {
      const id = idOf('Wallets', x), b = s.balance[id] || 0; if (isFund(x) || x.status !== 'Active') return;
      lots(book, id, today).forEach(function (l) { if (l.late) late.push([x, l]); });
      const worker = x.empId && all(book, 'workers').filter(function (y) { return y.empId === x.empId; })[0], own = owedList(book, id).reduce(function (m, e) { return m + P(e.own); }, 0); if (worker && worker.status === 'Exited' && (b || own)) left.push([x, b, own]);
      const most = P(x.lowLimit || limit(book, 'Low balance of a wallet', today)); if (most && b < most && s.balance[id] !== undefined) low.push(x.name + ' ' + rupees(b));
    });
    if (left.length) put('left', 'bad', 'A person left the site with an open wallet', left.map(function (x) { return x[0].name + (x[1] ? ' holds ' + rupees(x[1]) : '') + (x[2] ? ' and gets back ' + rupees(x[2]) : ''); }).join(', '), left.length, 'wallets');
    if (late.length) put('late', 'bad', 'Settlement late', late.slice(0, 4).map(function (x) { return x[0].name + ' ' + rupees(x[1].open) + ', ' + n(x[1].late, 'day'); }).join('; ') + (late.length > 4 ? ' and ' + (late.length - 4) + ' more' : ''), late.length, 'advances:late');
    const fund = P(limit(book, 'Low balance of the site fund', today)); if (fund && s.fund < fund) put('lowfund', 'bad', 'Low balance of the site fund', rupees(s.fund) + ' is left. Your limit is ' + rupees(fund) + '.', 1, 'funds');
    if (low.length) put('low', 'warn', 'Low balance of a wallet', low.slice(0, 5).join(', '), low.length, 'wallets');
    const soon = dueList(book, addDays(today, DUE_DAYS)).filter(function (d) { return !d.paid; }), over = soon.filter(function (d) { return d.due < today; }).length;
    if (soon.length) put('due', over ? 'bad' : 'warn', over ? 'A regular payment is overdue' : 'A regular payment is due', soon.slice(0, 4).map(function (d) { return d.regular.item + ', ' + d.regular.place + ': ' + d.due; }).join('; '), soon.length, 'regular');
    const old = openDays(book).filter(function (d) { return daysFrom(d, today) > UNCLOSED_DAYS; }); if (old.length) put('days', 'bad', 'A day is not closed', old.slice(0, 5).join(', '), old.length, 'approve');
    const kinds = {}, asked = []; real.forEach(function (e) { const q = open(book, e); if (q.length) asked.push(e); q.forEach(function (x) { (kinds[x.kind] = kinds[x.kind] || []).push(e); }); });
    [['bill', 'warn', 'Bill missing', 'bills:missing'], ['same', 'bad', 'Looks like the same bill', 'approve'], ['purchase', 'bad', 'A bill may stand in Purchase too', 'approve'], ['price', 'warn', 'Costs are rising', 'approve'], ['cash', 'warn', 'Large cash payment', 'approve'], ['regular', 'warn', 'A regular payment was entered twice', 'approve']]
      .forEach(function (k) { const l = kinds[k[0]]; if (l) put(k[0], k[1], k[2], l.slice(0, 3).map(function (e) { return (e.expenseId || 'Waiting') + ' ' + (e.shop || e.item) + ' ' + rupees(P(e.total)); }).join('; ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : ''), l.length, k[3]); });
    budgets(book, today).forEach(function (b) { if (b.percent >= 80) put('budget', b.percent >= 100 ? 'bad' : 'warn', b.percent >= 100 ? 'The budget is used up' : 'The budget is nearly used', b.forWhat + ': ' + rupees(b.spent) + ' of ' + rupees(b.paise) + ', ' + b.percent + ' %', 1, 'costs'); });
    return out.sort(function (a, b) { return a.level === b.level ? 0 : a.level === 'bad' ? -1 : 1; });
  }

  const E = { FUND: FUND, LIMITS: LIMITS, ENDS: ENDS, ASKS: ASKS, WORDS: WORDS, CATEGORY: CATEGORY, MOST_LINES: MOST_LINES, OLD_DAYS: OLD_DAYS, UNCLOSED_DAYS: UNCLOSED_DAYS, FEW: FEW, FORECAST_DAYS: FORECAST_DAYS, P: P, R: R, idOf: idOf, counted: counted, addDays: addDays, daysFrom: daysFrom, monthEnd: monthEnd, addMonths: addMonths, tight: tight, sameShop: sameShop, rupees: rupees, byTime: byTime, isFund: isFund,
    wallets: wallets, closedUntil: closedUntil, limit: limit, cleanLines: cleanLines, itemOf: itemOf, linesOf: linesOf, turned: turned, details: details, unitPrice: unitPrice, flows: flows, balances: balances, lowest: lowest, sums: sums, lots: lots, paidBack: paidBack, owedList: owedList, look: look, filesOf: filesOf, billState: billState, usual: usual, questions: questions, answerOf: answerOf, open: open, entriesOf: entriesOf, openDays: openDays, closeProblem: closeProblem, dueList: dueList,
    spending: spending, total: total, group: group, forecast: forecast, budgets: budgets, unitCosts: unitCosts, unusual: unusual, savings: savings, check: check, countsOff: countsOff, gap: gap, closedText: closedText, alerts: alerts };
  if (typeof module === 'object' && module.exports) module.exports = E;
  root.BALSONS_EXPENSE = E;
})(typeof globalThis === 'object' ? globalThis : this);
