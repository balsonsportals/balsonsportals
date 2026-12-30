/* BALSONS v2027 Expense Portal: the parts that every screen uses. Only Admin opens this portal (Document 09).
 * No figure is worked out here: every balance and sum comes from shared/expense.js, which the gateway runs too. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, E = root.BALSONS_EXPENSE;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, num = S.num;
  const T = B.site = {}, today = () => C.todayIndia(), day = t => t ? new Date(Date.parse(t) + 19800000).toISOString().slice(0, 10) : '';
  /** An amount in paise as it is read: ₹ 1,250 or ₹ 1,250.50. Below zero it has a minus. */
  const rs = p => (p < 0 ? '\u2212' : '') + '\u20b9\u00a0' + W.money(Math.abs(p) / 100), whole = p => (p < 0 ? '\u2212' : '') + '\u20b9\u00a0' + Math.round(Math.abs(p) / 100).toLocaleString('en-IN');

  // ---------------------------------------------------------------- What is known, worked out once for each change
  let memo = null; X.on('records', () => { memo = null; });
  /** What the calculations read. An entry that waits on this device points to its wallet with '@' and a code until the wallet has a number. */
  function book() {
    if (memo) return memo.book;
    const known = {}, list = t => R.list(t).filter(r => !r._refused), wallets = list('Wallets'); wallets.forEach(w => { if (w.walletId) known['@' + w.recordId] = w.walletId; });
    const real = t => { const l = list(t); if (Object.keys(known).length) l.forEach(r => ['from', 'to', 'walletId'].forEach(k => { if (known[r[k]]) r[k] = known[r[k]]; })); return l; }, files = R.unsent().filter(q => q.kind === 'upload' && q.state !== 'refused' && q.info.department === 'expense');
    const b = { wallets: wallets, moves: real('Money_Moves'), advances: list('Advances'), expenses: real('Expenses'), back: real('Reimbursements'), counts: list('Cash_Counts'), closed: list('Closed_Days'), limits: list('Expense_Limits'), regular: list('Regular_Payments'), bills: list('Vendor_Bills'), vendors: list('Vendors'), workers: list('Employees'),
      docs: list('Vault_Documents').filter(d => d.department === 'expense').concat(files.filter(q => q.info.kind !== 'signOff').map(q => ({ recordId: q.code, status: 'Active', department: 'expense', reference: q.info.reference, title: q.info.title, folder: q.info.folder, createdAt: q.at, _waiting: true }))) };
    memo = { book: b, signs: list('Sign_Offs').filter(s => s.department === 'expense' && s.status !== 'Cancelled').map(s => s.reference).concat(files.filter(q => q.info.kind === 'signOff').map(q => q.info.reference)) }; return b;
  }
  const once = (name, make) => { book(); return name in memo ? memo[name] : (memo[name] = make()); };
  const sums = () => once('sums', () => E.sums(book())), wallets = () => once('wallets', () => E.wallets(book())), closed = () => once('closed', () => E.closedUntil(book())), alerts = () => once('alerts', () => E.alerts(book(), today()));
  const wallet = id => wallets()[id], walletName = id => (wallet(id) || {}).name || id || '', balance = id => sums().balance[id] || 0, idOf = E.idOf;
  /** Open wallets: the cash box and the bank first, then the people by name. what: fund, person or all. */
  const active = what => book().wallets.filter(w => w.status === 'Active' && (what === 'fund' ? E.isFund(w) : what === 'person' ? !E.isFund(w) : true)).sort((a, b) => E.isFund(b) - E.isFund(a) || (E.isFund(a) ? a.kind < b.kind ? 1 : -1 : a.name.localeCompare(b.name))).map(w => Object.assign({ id: idOf('Wallets', w) }, w));
  const walletPick = (id, label, what, value, first) => S.pick(id, label, (first ? [['', first]] : []).concat(active(what).map(w => [w.id, w.name + ', ' + rs(balance(w.id))])), value);
  /** Shops that were typed before, the last one first. */
  const shops = () => once('shops', () => { const m = new Map(); real().slice().reverse().forEach(e => { if (e.shop && !m.has(E.tight(e.shop))) m.set(E.tight(e.shop), e.shop); }); return Array.from(m.values()); });
  /** Expenses that count, the oldest first. */
  const real = () => once('real', () => book().expenses.filter(e => E.counted(e) && !e.before && !e.reversalOf && !e.reversedBy).sort(E.byTime));
  /** The most used items of the last weeks, then the usual ones of a site. */
  const often = () => once('often', () => { const n = {}, from = E.addDays(today(), -60); real().filter(e => e.date >= from).forEach(e => E.linesOf(e).forEach(l => { n[l.item] = (n[l.item] || 0) + 1; })); return Object.keys(n).sort((a, b) => n[b] - n[a]).concat(['Lunch', 'Tea & Snacks', 'Drinking Water Jars', 'Auto/Taxi', 'Petrol/Diesel', 'Breakfast', 'Dinner/Mess', 'Local Market Purchases', 'Stationery', 'Mobile Recharge']).filter((x, i, l) => l.indexOf(x) === i); });
  /** Workers whom HR has marked present on a day, or 0 when nothing is marked yet. */
  const present = d => ['Attendance', 'Contract_Muster'].reduce((n, t) => n + R.list(t).filter(r => r.date === d && r.status !== 'Cancelled' && (r.mark === 'P' || r.mark === 'HD')).length, 0);

  // ---------------------------------------------------------------- Words about an entry
  const short = id => String(id || '').replace(/^BHLS-/, '').replace(/-\d\d-\d\d-/, '-'), numberOf = (t, r) => r[D.TABLES[t].key] || 'No number yet', byRec = (t, id) => R.list(t).find(r => r.recordId === id), byKey = (t, id) => book()[t].find(r => idOf({ expenses: 'Expenses', moves: 'Money_Moves', back: 'Reimbursements', regular: 'Regular_Payments' }[t], r) === id);
  const isClosed = r => !r.before && r.date <= closed(), isOpen = r => r.before ? r.status !== 'Cancelled' : r.status !== 'Cancelled' && !r._refused && !r.reversalOf && !r.reversedBy && r.date > closed();
  const contents = e => { const l = E.linesOf(e); return l.length > 1 ? l[0].item + ' and ' + S.plural(l.length - 1, 'more item') : l[0].item; };
  const open = e => E.open(book(), e), files = e => E.filesOf(book(), e), bill = e => E.billState(book(), e);
  const BILL = { here: ['ok', 'Bill here'], 'not needed': ['done', 'No bill needed'], 'no bill': ['warn', 'No bill, reason given'], unreadable: ['warn', 'Bill unreadable'], missing: ['warn', 'Bill missing'] };
  const billTag = e => { const k = bill(e); return tag(...BILL[k]); };
  /** Where an entry stands: [kind of the mark, word] */
  function stateOf(r) {
    if (r.status === 'Cancelled') return ['done', 'Cancelled']; if (r.reversalOf) return ['done', 'Reversal']; if (r.reversedBy) return ['done', 'Taken back']; if (r.before) return ['done', 'Before the portal']; if (r.status === 'Not accepted') return ['bad', 'Not accepted'];
    if (r.total !== undefined && open(r).length) return ['warn', 'Question open']; return isClosed(r) ? ['ok', 'Day closed'] : ['run', 'Day open'];
  }
  const expenseCell = e => '<button type="button" class="bp-link st-code" data-go="expense:' + esc(e.recordId) + '">' + esc(short(e.expenseId) || 'No number yet') + '</button><br><span class="bp-muted">' + esc(P.dmy(e.date)) + '</span>', walletCell = id => wallet(id) ? '<button type="button" class="bp-link st-code" data-go="wallet:' + esc(id) + '">' + esc(walletName(id)) + '</button>' : esc(id || '');
  /** Who paid, and how much of it came from the own pocket. */
  const paidFrom = e => { const own = E.P(e.own); return e.before ? '' : walletName(e.walletId) + (!own ? '' : own === E.P(e.total) ? ', own money' : ', ' + rs(own) + ' own money'); };
  /** The words of a movement of money: what, and between whom. */
  const WAY = { 'Money received': m => 'From the company to ' + walletName(m.to), 'Money given': m => walletName(m.from) + ' to ' + walletName(m.to), Transfer: m => walletName(m.from) + ' to ' + walletName(m.to), 'Money returned': m => walletName(m.from) + ' to ' + walletName(m.to), 'Money sent back': m => walletName(m.from) + ' to the company', 'Moved to HR': m => walletName(m.from) + ', as an advance on wages', 'Opening balance': m => 'In hand at the start, ' + walletName(m.to) };
  const way = m => WAY[m.kind] ? WAY[m.kind](m) : '';
  const signed = ref => { book(); return memo.signs.includes(ref); };

  // ---------------------------------------------------------------- Taking back, cancelling
  /** An entry of an open day is cancelled. After the day was closed only a reversal takes it back. */
  function takeBack(table, r) {
    const id = numberOf(table, r), sum = E.P(table === 'Expenses' ? r.total : r.amount);
    if (!isClosed(r)) { W.cancel(table, r, 'The day is still open, so the entry is cancelled. It stays in the log with your reason.'); return; }
    W.ask('Take ' + id + ' back?', 'The day ' + P.dmy(r.date) + ' is closed. A reversal of ' + rs(sum) + ' is made with the date of today. Both entries stay visible for ever. Enter it again afterwards if only a figure was wrong.', 'Make the reversal', async why => { const a = await S.direct('expenseStep', { step: 'reverse', table: table, recordId: r.recordId, reason: why }); return id + ' was taken back with ' + a.rows[0].rec[D.TABLES[table].key] + '.'; });
  }
  /** Choosing days: from and to, with the usual spans. o: { value } */
  const SPANS = [['month', 'This month'], ['week', 'Last 7 days'], ['last', 'Last month'], ['all', 'Whole project'], ['', 'Own days']];
  function span(kind) { const t = today(), m = t.slice(0, 7); return kind === 'month' ? [m + '-01', t] : kind === 'week' ? [E.addDays(t, -6), t] : kind === 'last' ? [E.addMonths(m, -1) + '-01', E.monthEnd(E.addMonths(m, -1))] : kind === 'all' ? [firstDay(), t] : null; }
  const firstDay = () => once('first', () => ['moves', 'expenses', 'back'].flatMap(k => book()[k].filter(r => !r.before && r.status !== 'Cancelled').map(r => r.date)).sort()[0] || today());
  const spanHtml = (id, value) => S.pick(id, 'Time', SPANS, value) + U.field(id + '-a', 'From', { type: 'date' }) + U.field(id + '-b', 'To', { type: 'date' });
  /** Connects the three fields. read() gives [from, to]. */
  function spanOf(id, redraw) {
    const a = $(id + '-a'), b = $(id + '-b'), set = () => { const s = span($(id).value); if (s) { a.value = s[0]; b.value = s[1]; } }; set();
    $(id).onchange = () => { set(); redraw(); }; [a, b].forEach(i => { i.onchange = () => { if (!i.value) return; $(id).value = ''; if (a.value > b.value) (i === a ? b : a).value = i.value; redraw(); }; });
    return () => [a.value, b.value];
  }
  /** Bars that stand under each other: [[name, paise, target, more]]. The length is the share of the largest. */
  const bars = (rows, all, none) => { const top = Math.max(1, ...rows.map(r => r[1])); return rows.length ? '<ul class="bu-bars">' + rows.map(r => '<li><span class="n">' + (r[2] ? '<button type="button" class="bp-link" data-go="' + esc(r[2]) + '">' + esc(r[0]) + '</button>' : esc(r[0])) + '</span><span class="b" aria-hidden="true">' + (r[1] > 0 ? '<i style="width:' + Math.max(0.5, r[1] / top * 100).toFixed(1) + '%"></i>' : '') + '</span><span class="v">' + whole(r[1]) + (r[3] || all ? '<small>' + (r[3] ? esc(r[3]) : Math.round(r[1] / all * 100) + ' %') + '</small>' : '') + '</span></li>').join('') + '</ul>' : '<p class="bp-empty">' + esc(none || 'Nothing was spent in this time.') + '</p>'; };
  /** Places for signatures under a paper. */
  const places = list => '<div style="display:grid;grid-template-columns:repeat(' + list.length + ',1fr);gap:24px;margin-top:54px;page-break-inside:avoid">' + list.map(x => '<div style="border-top:1px solid #334155;padding-top:4px;font-size:10px;color:#334155">' + esc(x) + '</div>').join('') + '</div>';

  Object.assign(T, { places: places, today: today, day: day, rs: rs, whole: whole, book: book, once: once, sums: sums, wallets: wallets, wallet: wallet, walletName: walletName, balance: balance, active: active, walletPick: walletPick, closed: closed, alerts: alerts, shops: shops, real: real, often: often, present: present, short: short, numberOf: numberOf, byRec: byRec, byKey: byKey, isClosed: isClosed, isOpen: isOpen, contents: contents, open: open, files: files, bill: bill, BILL: BILL, billTag: billTag, stateOf: stateOf, expenseCell: expenseCell, walletCell: walletCell, paidFrom: paidFrom, way: way, signed: signed, takeBack: takeBack, spanHtml: spanHtml, spanOf: spanOf, span: span, firstDay: firstDay, bars: bars });
})(self);
