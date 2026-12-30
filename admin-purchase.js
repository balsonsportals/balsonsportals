/* BALSONS v2027 Admin Portal: the orders of Purchase that wait for a decision, the bills with a critical finding, the learned rules, the quick screen of Purchase, and the reports.
 * No order goes to a vendor before Admin has approved it here. The records are written in the Purchase Portal. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, O = B.orders, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK, Q = root.BALSONS_PURCHASE, V = root.BALSONS_VENDOR, N = B.insight, D = root.BALSONS_DICTIONARY;
  const esc = B.paper.esc, $ = U.$, tag = W.tag, num = n => Number(n).toLocaleString('en-IN'), rupees = n => n === null || n === undefined || n === '' ? '' : '\u20b9\u00a0' + O.money(n), today = () => C.todayIndia();
  const live = t => R.list(t).filter(r => r.status !== 'Cancelled' && !r._refused), many = (n, one) => num(n) + ' ' + one + (n === 1 ? '' : 's');

  // ---------------------------------------------------------------- What is known, worked out once for each change
  let memo = null; X.on('records', () => { memo = null; });
  function now() {
    if (memo) return memo;
    const group = (list, key) => { const m = {}; list.forEach(x => { (m[x[key]] = m[x[key]] || []).push(x); }); return m; }, decided = {}, vendor = {}; live('Vendors').forEach(v => { vendor[v.vendorId] = v; }); live('Gate_Acceptance').forEach(a => { decided[a.gateRef] = true; });
    const inward = live('Material_Inward');
    return memo = { vendor: vendor, orders: live('Purchase_Orders'), lines: group(live('Purchase_Order_Lines').sort((a, b) => a.line - b.line), 'orderId'), bills: live('Vendor_Bills'), billsOf: group(live('Vendor_Bills'), 'orderId'), gate: Q.atGate(inward, decided), loose: inward.filter(m => m.noOrder && m.ref && !decided[m.ref]), rules: live('Learned_Rules'), accepted: group(live('Gate_Acceptance').filter(a => a.orderLineId), 'orderLineId'), inwardOf: Object.fromEntries(inward.map(m => [m.ref, m])), got: {},
      book: { vendors: live('Vendors'), orders: live('Purchase_Orders'), lines: live('Purchase_Order_Lines'), bills: live('Vendor_Bills'), pays: live('Vendor_Payments'), ours: [O.buyer().gstin].filter(Boolean) } };
  }
  // A draft that has no number yet has not reached this page, so the number is enough.
  const linesOf = o => now().lines[o.orderId] || [], billsOf = o => now().billsOf[o.orderId] || [], vendorName = id => (now().vendor[id] || {}).name || id || '', numberOf = o => o.orderId || 'No number yet';
  const unlike = (o, b) => (b.status === 'To check' || b.status === 'On hold') && !(o.after && O.UNSENT.includes(o.status)) && Q.billCheck(o, linesOf(o), b, billsOf(o).filter(x => x.recordId !== b.recordId)).lines.some(l => l.bad.length), trouble = o => billsOf(o).some(b => unlike(o, b));
  /** Bills with a critical finding, and the rules that Purchase has proposed. */
  const grave = () => V.forAdmin(now().book), proposed = () => now().rules.filter(r => r.status === 'Proposed');
  const totalOf = o => typeof o.total === 'number' && !['Draft', 'Returned'].includes(o.status) ? o.total : Q.orderSum(linesOf(o), o.charges || [], o.taxKind).total;
  const way = o => O.way(o, { lines: linesOf(o), gate: now().gate, bills: billsOf(o), trouble: trouble(o) }), state = o => O.state(o, trouble(o)), paper = o => P.show(O.orderPaper(o, linesOf(o), now().vendor[o.vendorId]));
  const waiting = () => now().orders.filter(o => o.status === 'With Admin').sort((a, b) => String(a.updatedAt).localeCompare(String(b.updatedAt))), late = () => now().orders.filter(o => Q.isLate(o)), due = () => now().bills.filter(b => Q.owed(b) > 0), toNote = () => now().bills.filter(Q.paidUnnoted).sort((a, b) => a.dueDate < b.dueDate ? -1 : 1);
  const MONTH = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'UTC' }), monthName = m => MONTH.format(new Date(m + '-01T00:00:00Z')), before = m => { const d = new Date(m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
  const orderedIn = (m, not) => Q.paiseSum(...now().orders.filter(o => o !== not && Q.COUNTED.includes(o.status) && Q.spentOn(o).slice(0, 7) === m).map(o => Q.orderValue(o, linesOf(o))));

  const buyable = id => live('Buy_Items').find(t => t.itemId === id);

  // ---------------------------------------------------------------- One card for each order that waits
  /** The other vendors that gave a rate for every item of the order: [[name, sum without GST]], the lowest first. */
  function others(o) {
    const m = {}, lines = linesOf(o); lines.forEach(l => (l.offers || []).forEach(x => { if (!(x[1] > 0)) return; const k = x[3] || x[0], v = m[k] = m[k] || { name: x[0], n: 0, sum: 0 }; v.n++; v.sum += K.paise(x[1] * l.qty * (l.times || 1)); }));
    return Object.entries(m).filter(([k, v]) => v.n === lines.length && k !== o.vendorId && v.name !== vendorName(o.vendorId)).map(x => [x[1].name, K.paise(x[1].sum)]).sort((a, b) => a[1] - b[1]);
  }
  /** What Admin should know about goods that were bought before the order was made. */
  function afterText(o) {
    const b = billsOf(o)[0], out = [['warn', '<b>These goods were bought before this order was made</b>, with bill ' + esc(o.after.billNo) + ' of ' + esc(P.dmy(o.after.billDate)) + (b ? ' over ' + rupees(b.total) + (b.round ? ', rounded ' + (b.round < 0 ? 'down' : 'up') + ' by ' + rupees(Math.abs(b.round)) : '') : '') + '. Purchase confirmed that they have come. There are no quotes to compare.']];
    if (b && b.paidBefore) out.push(['', 'It is <b>paid already</b>. Purchase types the details of the payment.']); if (b && Q.noTaxInvoice(b)) out.push(['warn', '<b>Tax invoice missing.</b> The paper is a ' + esc(b.paper.toLowerCase()) + '. The GST can normally be claimed only with a tax invoice.']); if (b && !b.file) out.push(['', 'No picture of the bill was kept.']);
    if (o.note) out.push(['', '<b>Note of Purchase:</b> ' + esc(o.note)]); return out;
  }
  /** What the portal found on the bill of such an order. That the tax invoice or the picture is missing stands above. */
  const pointsOf = o => { const b = o.after && billsOf(o)[0]; return b ? V.undecided(now().book, b).filter(x => x.code !== 'paper' && x.code !== 'file') : []; };
  function quoteText(o) {
    if (o.after) return afterText(o);
    const lines = linesOf(o), seen = lines.map(l => Q.offers(l)), above = Q.paiseSum(...seen.map(s => s.above)), rest = others(o), few = seen.filter(s => s.count < Q.QUOTES).length, none = seen.filter(s => !s.count).length, out = [];
    const ask = rest.length ? ' The ' + (rest.length === 1 ? 'other asks ' : 'others ask ') + rest.slice(0, 3).map(x => rupees(x[1])).join(' and ') + ' without GST.' : '';
    if (above > 0) out.push(['warn', '<b>' + rupees(above) + ' more than the lowest quotes, without GST.</b>' + ask + (o.vendorReason ? '<br>Reason: ' + esc(o.vendorReason) : '')]);
    else if (none < lines.length) out.push(['good', '<b>' + (none ? 'The items with a quote are at the lowest rate' : 'Cheapest of ' + (rest.length ? many(rest.length + 1, 'vendor') : 'the quotes that came')) + '.</b>' + ask]);
    if (few) out.push(['warn', '<b>' + (none === lines.length ? 'No quote.' : [none && many(none, 'item') + ' with no quote at all', few > none && (few === lines.length && !none ? 'Fewer' : many(few - none, 'item') + ' with fewer') + ' than ' + Q.QUOTES + ' quotes'].filter(Boolean).join(', ') + '.') + '</b>' + (o.quoteReason ? '<br>Reason: ' + esc(o.quoteReason) : '')]);
    if (o.taxReason) out.push(['warn', '<b>' + esc(o.taxKind) + ' was chosen by hand.</b><br>Reason: ' + esc(o.taxReason)]); if (o.note) out.push(['', '<b>Note of Purchase:</b> ' + esc(o.note)]);
    return out;
  }
  function cardOf(o, i) {
    const lines = linesOf(o), sum = Q.orderSum(lines, o.charges || [], o.taxKind), m = today().slice(0, 7), had = orderedIn(m, o), file = o.after && (billsOf(o)[0] || {}).file, hire = o.kind === 'Hire', old = (o.sentCopies || []).slice(-1)[0], was = old && Q.orderSum(old.lines.map(l => ({ qty: l[4], times: l[6] || 1, rate: l[7], gst: l[8] })), old.charges || [], old.taxKind).total;
    const row = l => '<tr><td>' + esc(Q.forVendor(l.description)) + '<br><span class="bp-muted">' + num(l.qty) + ' ' + esc(l.unit) + (hire ? ', ' + num(l.times || 1) + ' ' + esc(String(o.hireUnit || '').toLowerCase()) + ((l.times || 1) === 1 ? '' : 's') : '') + ' at ' + rupees(l.rate) + (C.isOther(l.itemId) ? ', ' + esc((buyable(l.itemId) || {}).category || '') : '') + '</span>' + N.priceNote(V.price(now().book, l, o, o.after ? o.after.billDate : today(), o.orderId), vendorName) + '</td><td>' + rupees(K.paise(l.qty * (l.times || 1) * l.rate)) + '</td></tr>', extra = (a, b, strong) => '<tr' + (strong ? ' class="all"' : '') + '><td>' + esc(a) + '</td><td>' + rupees(b) + '</td></tr>';
    return '<section class="ad-ask ad-order" data-i="' + i + '"><div class="ad-cardhead"><h3>' + esc(vendorName(o.vendorId)) + '</h3>' + tag('warn', o.after ? 'Made after purchase' : o.revision ? 'Changed order' : o.kind === D.ORDER_KINDS[0] ? 'New order' : o.kind) + '</div><p class="bp-muted"><span class="bp-num">' + esc(numberOf(o)) + '</span>' + (o.revision ? ' R' + o.revision : '') + ', made by ' + esc(o.operator || 'Purchase') + (o.requiredBy ? ', delivery by ' + esc(P.dmy(o.requiredBy)) : '') + '</p>' +
      '<table class="ad-lines">' + lines.map(row).join('') + (o.charges || []).map(c => extra(c[0], c[1])).join('') + extra(o.taxKind || 'GST', sum.tax) + extra('Total', sum.total, true) + '</table>' + (o.revision && typeof was === 'number' ? '<div class="bp-note"><b>The vendor has this order already</b>, over ' + rupees(was) + '. The change goes out only after your approval.</div>' : '') +
      quoteText(o).map(x => '<div class="bp-note ' + x[0] + '">' + x[1] + '</div>').join('') + N.findings(pointsOf(o), billsOf(o)[0] || {}) + (o.after ? '<p>It counts in ' + esc(monthName(o.after.billDate.slice(0, 7))) + ', the month of the bill. Nothing is sent to the vendor, and the stock does not change.</p>' : '<p>Ordered in ' + esc(monthName(m)) + ' so far: <b>' + rupees(had) + '</b>. With this order: <b>' + rupees(Q.paiseSum(had, sum.total)) + '</b>.</p>') + '<div class="bp-row"><button type="button" class="bp-btn" data-k="yes">Approve the order</button>' + (o.after ? file ? '<button type="button" class="bp-btn soft" data-k="bill">See the bill</button>' : '' : '<button type="button" class="bp-btn soft" data-k="quotes">See the quotes</button>') + '<button type="button" class="bp-btn soft" data-k="paper">See the paper</button><button type="button" class="bp-btn danger" data-k="no">Return</button></div></section>';
  }
  /** What every vendor asked for every item of this order, as Purchase saw it when it was sent here. */
  function quotes(o) {
    const lines = linesOf(o), names = []; lines.forEach(l => (l.offers || []).forEach(x => { if (x[1] > 0 && !names.includes(x[0])) names.push(x[0]); }));
    const cell = (l, n) => { const x = (l.offers || []).find(y => y[0] === n && y[1] > 0), low = Q.offers(l).low; return !x ? '<span class="bp-muted">\u2014</span>' : '<span class="' + (low && x[1] === low[1] ? 'ad-low' : '') + '">' + rupees(x[1]) + '</span>' + (x[2] ? '<br><span class="bp-muted">' + esc(P.dmy(x[2])) + '</span>' : ''); };
    U.openWindow('Quotes for ' + numberOf(o), '<p class="bp-muted">Rates for one, without GST. The lowest is green. The order goes to ' + esc(vendorName(o.vendorId)) + '.</p>' + (names.length ? '<div class="bp-grid-wrap"><table class="bp-grid"><thead><tr><th>Item</th><th class="num">Quantity</th><th class="num">On the order</th>' + names.map(n => '<th class="num">' + esc(n) + '</th>').join('') + '</tr></thead><tbody>' + lines.map(l => '<tr><td data-label="Item"><b>' + esc(l.description.split(',')[0]) + '</b></td><td class="num" data-label="Quantity">' + num(l.qty) + ' ' + esc(l.unit) + '</td><td class="num" data-label="On the order"><b>' + rupees(l.rate) + '</b></td>' + names.map(n => '<td class="num" data-label="' + esc(n) + '">' + cell(l, n) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' : '<p class="bp-empty">No quote is typed in for these items.</p>') + quoteText(o).map(x => '<div class="bp-note ' + x[0] + '" style="margin-top:12px">' + x[1] + '</div>').join(''), () => {}, { wide: true });
  }
  function decide(o, decision) {
    const code = X.uid(), yes = decision === 'approve', hard = yes ? pointsOf(o).filter(x => x.level === V.CRITICAL) : [], name = numberOf(o) + (o.revision ? ' R' + o.revision : '');
    W.ask((yes ? 'Approve ' : 'Return ') + name, yes ? vendorName(o.vendorId) + ', ' + rupees(totalOf(o)) + ' with GST. ' + (hard.length ? 'Critical: ' + hard.map(x => x.title).join('. ') + '. Write why the bill is right all the same. ' : '') + (o.after ? 'The bill is passed at the same time.' : 'Purchase can send it to the vendor after this.') : 'Purchase gets it back with your comment, corrects it and sends it to you again. The vendor sees nothing.', yes ? 'Approve the order' : 'Return to Purchase', async why => {
      const r = await X.call('decide', { code: code, table: 'Purchase_Orders', recordId: o.recordId, version: o.version, decision: decision, comment: why }); if (r.record) await R.take([['Purchase_Orders', r.record]]); R.sync(); return yes ? name + ' is approved. ' + (o.after ? 'Its bill is passed.' : 'Purchase sends it to the vendor.') : name + ' was returned to Purchase.';
    }, { optional: yes && !hard.length, calm: yes });
  }
  function drawAsks(el) {
    const list = waiting(), html = list.map(cardOf).join('') || '<p class="bp-empty">No order is waiting for you.</p>'; if (el.dataset.html === html) return; el.dataset.html = html; el.innerHTML = html;
    el.onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; const o = waiting()[b.closest('[data-i]').dataset.i]; ({ yes: () => decide(o, 'approve'), no: () => decide(o, 'return'), quotes: () => quotes(o), bill: () => U.openFile(b, (billsOf(o)[0] || {}).file), paper: () => paper(o) })[b.dataset.k](); };
  }

  // ---------------------------------------------------------------- Bills with a critical finding, and learned rules
  const billName = b => 'Bill ' + b.billNo + ' of ' + vendorName(b.vendorId);
  async function billStep(b, step, more) { const r = await X.call('billStep', Object.assign({ code: X.uid(), step: step, recordId: b.recordId, version: b.version }, more)); if (r.rows) await R.take(r.rows); R.sync(); }
  function drawBills(el) {
    const list = grave(), html = list.map(z => '<section class="ad-ask" data-id="' + esc(z.bill.recordId) + '"><div class="ad-cardhead"><h3>' + esc(vendorName(z.bill.vendorId)) + '</h3>' + tag('bad', 'Critical') + '</div><p class="bp-muted">Bill <b>' + esc(z.bill.billNo) + '</b> of ' + esc(P.dmy(z.bill.billDate)) + ' over <b>' + rupees(z.bill.total) + '</b>, order <span class="bp-num">' + esc(z.bill.orderId) + '</span>, ' + esc(z.bill.status.toLowerCase()) + '</p>' + N.findings(z.findings, z.bill) + '<div class="bp-row"><button type="button" class="bp-btn" data-k="ok">It is right</button>' + (z.bill.file ? '<button type="button" class="bp-btn soft" data-k="see">See the bill</button>' : '') + (z.bill.status === 'On hold' ? '' : '<button type="button" class="bp-btn danger" data-k="hold">Hold it</button>') + '</div></section>').join('');
    if (el.dataset.html === html) return; el.dataset.html = html; el.innerHTML = html;
    el.onclick = e => { const b = e.target.closest('[data-k]'), z = b && grave().find(y => y.bill.recordId === b.closest('[data-id]').dataset.id); if (z) ({ ok: () => right(z), see: () => U.openFile(b, z.bill.file), hold: () => W.ask('Hold ' + billName(z.bill) + '?', 'It is not paid until it was cleared. Purchase reads your reason.', 'Hold it', async why => { await billStep(z.bill, 'hold', { reason: why }); return 'The bill is on hold.'; }) })[b.dataset.k](); };
  }
  function right(z) {
    U.openWindow(billName(z.bill), '<form><p>Say for each point why the bill is right all the same. Your name and the reason stay with the bill. Purchase can pass it after that.</p>' + N.reasons(z.findings, 'gd-') + '<div class="bp-msg" role="alert"></div><div class="bp-row"><button class="bp-btn" type="submit">The bill is right</button><button type="button" class="bp-btn soft" id="gd-no">Go back</button></div></form>', box => {
      const f = box.querySelector('form'); $('gd-no').onclick = () => U.closeWindow(true); U.onSubmit(f, f.querySelector('.bp-msg'), async () => { await billStep(z.bill, 'review', { decisions: N.given(z.findings, 'gd-') }); U.closeWindow(true); U.toast('Your decision is noted. Purchase can go on with the bill.'); });
    });
  }
  const goodsOf = id => (C.isOther(id) ? buyable(id) : R.find('Tools', 'itemId', id)) || {}, says = t => '\u201c' + t + '\u201d';
  const ruleText = r => r.kind === 'Vendor' ? [says(r.words) + ' on a bill', 'It is a bill of ' + vendorName(r.vendorId)] : r.kind === 'Bill' ? ['A bill of ' + vendorName(r.vendorId), [r.taxKind && 'GST: ' + r.taxKind, r.paper && 'Paper: ' + r.paper].filter(Boolean).join(', ')] : [says(r.words) + ' on a bill of ' + vendorName(r.vendorId), [r.itemId && (goodsOf(r.itemId).name || '') + ' (' + r.itemId + ')', r.name, r.unit && 'unit ' + r.unit, r.hsn && 'HSN ' + r.hsn].filter(Boolean).join(', ')];
  function drawRules(el) {
    const html = proposed().map(r => { const s = ruleText(r); return '<section class="ad-ask" data-id="' + esc(r.recordId) + '"><div class="ad-cardhead"><h3>' + esc(r.ruleId || 'New rule') + '</h3>' + tag('warn', 'Proposed') + '</div><dl class="ad-dl"><dt>When this stands there</dt><dd>' + esc(s[0]) + '</dd><dt>The portal fills in</dt><dd><b>' + esc(s[1]) + '</b></dd><dt>Learned from</dt><dd>' + esc((r.operator || 'Purchase') + (r.source ? ', ' + r.source : '')) + '</dd></dl><div class="bp-row"><button type="button" class="bp-btn" data-k="yes">Approve</button><button type="button" class="bp-btn danger" data-k="no">Do not use it</button></div></section>'; }).join('');
    if (el.dataset.html === html) return; el.dataset.html = html; el.innerHTML = html;
    el.onclick = e => { const b = e.target.closest('[data-k]'), r = b && proposed().find(y => y.recordId === b.closest('[data-id]').dataset.id); if (!r) return; const yes = b.dataset.k === 'yes', code = X.uid(); W.ask((yes ? 'Approve ' : 'Do not use ') + r.ruleId + '?', yes ? 'It fills in the form of the next scanned bill. A person still checks and saves. It can be switched off at any time.' : 'It is switched off and stays in the list with your comment.', yes ? 'Approve' : 'Do not use it', async why => { const a = await X.call('decide', { code: code, table: 'Learned_Rules', recordId: r.recordId, version: r.version, decision: yes ? 'approve' : 'return', comment: why }); if (a.record) await R.take([['Learned_Rules', a.record]]); R.sync(); return r.ruleId + (yes ? ' works from now on.' : ' is switched off.'); }, { optional: yes, calm: yes }); };
  }
  /** Both lists on the page of the approvals. A list without anything to decide takes no room. */
  function drawMore(el, card) {
    const n = grave().length, m = proposed().length, want = (n ? 'b' : '') + (m ? 'r' : ''), block = (id, title, text) => card(title, '<p class="bp-muted">' + text + '</p><div class="ad-asks" id="' + id + '"></div>');
    if (el.dataset.want !== want) { el.dataset.want = want; el.innerHTML = (n ? block('ap-grave', 'Bills with a critical finding', 'Purchase cannot pass these bills before you have decided.') : '') + (m ? block('ap-rules', 'Learned rules', 'The portal learned these from corrections in Purchase. A rule fills in a form and does nothing else.') : ''); }
    if (n) drawBills($('ap-grave')); if (m) drawRules($('ap-rules'));
  }
  /** How a vendor has delivered, for the score in the reports. */
  const got = v => now().got[v.vendorId] || (now().got[v.vendorId] = N.deliveries({ orders: now().orders.filter(o => o.vendorId === v.vendorId), linesOf: linesOf, accepted: now().accepted, inwardOf: now().inwardOf }));

  // ---------------------------------------------------------------- The quick screen
  const open = () => !!R.purchaseOpen || now().orders.length > 0, OPENED = o => B.dossier.open('Purchase_Orders', o.recordId);
  const orderCols = [{ name: 'orderId', label: 'Order', html: o => '<span class="bp-num">' + esc(numberOf(o)) + '</span>' + (o.revision ? ' R' + o.revision : '') + '<br><span class="bp-muted">' + esc(P.dmy(o.date)) + '</span>' }, { name: 'vendorId', label: 'Vendor', html: o => { const l = linesOf(o); return '<b>' + esc(vendorName(o.vendorId)) + '</b><br><span class="bp-muted">' + esc(l.length ? l[0].description.split(',')[0] + (l.length > 1 ? ' and ' + (l.length - 1) + ' more' : '') : 'No item yet') + '</span>'; } }, { name: 'total', label: 'Total with GST', num: true, html: o => rupees(totalOf(o)) }, { name: 'way', label: 'How far', html: way }, { name: 'status', html: o => tag(...state(o)) }];
  const SHOW = { run: o => !Q.FINAL.includes(o.status) && !(o.status === 'Received' && !due().some(b => b.orderId === o.orderId) && billsOf(o).length), late: o => Q.isLate(o), wait: o => o.status === 'With Admin', '': () => true };
  /** h: the parts of the Admin screens. */
  function view(h) {
    const found = () => h.newest(now().orders.filter(o => SHOW[$('pu-show').value](o) && W.matches($('pu-find').value, o.orderId, vendorName(o.vendorId), linesOf(o).map(l => l.itemId + ' ' + l.description).join(' '))), 'orderId');
    return {
      open: (el, a) => {
        if (!open()) { el.innerHTML = '<div class="bp-note"><b>The Purchase Portal is not open yet.</b> It opens when you create the Purchase seat. Until then the Store Portal asks vendors for quotes. <button type="button" class="bp-link" data-go="seats">Seats and PINs</button></div>'; return; }
        el.innerHTML = h.syncRow('pu', h.button('pu-report', 'Reports') + '<a class="bp-btn soft" href="purchase.html">Purchase Portal</a>') + '<div id="pu-tiles"></div>' + h.card('Purchase orders', h.search('pu-find', 'Search order, vendor or item', h.pick('pu-show', 'Show', [['run', 'Running'], ['wait', 'Waiting for you'], ['late', 'Late'], ['', 'All']], a || 'run')) + '<div id="pu-list"></div>') + '<div class="ad-two">' + h.card('Vendor bills to pay', '<div id="pu-bills"></div>') + h.card('Came without an order', '<p class="bp-muted">Goods that the Main Gate has entered and nobody has ordered. Ask Purchase about them.</p><div id="pu-loose"></div>') + '</div>';
        h.wireSync('pu'); h.redraw('pu-find', 'pu-show'); $('pu-report').onclick = () => { location.hash = 'report'; };
      },
      draw: () => {
        if (!$('pu-tiles')) { if (open()) h.again(); return; }
        const m = today().slice(0, 7), pay = due(), over = pay.filter(b => b.dueDate < today()), run = now().orders.filter(o => Q.ON_THE_WAY.includes(o.status)), n = late().length, wait = waiting().length;
        $('pu-tiles').innerHTML = h.tiles([['Waiting for your approval', num(wait), wait ? rupees(Q.paiseSum(...waiting().map(totalOf))) : 'Nothing waits', 'approvals'], ['Orders on the way', num(run.length), n ? tag('bad', n + ' late') : 'None late'], ['Ordered in ' + monthName(m), rupees(orderedIn(m)), monthName(before(m)) + ': ' + rupees(orderedIn(before(m)))], ['Vendor bills to pay', rupees(Q.paiseSum(...pay.map(Q.payable))), (over.length ? tag('bad', over.length + ' overdue') : many(pay.length, 'bill')) + (toNote().length ? '<br>' + many(toNote().length, 'more bill') + ' paid, details to add' : '')]]);
        W.grid($('pu-list'), { table: 'Purchase_Orders', rows: found(), page: 15, empty: 'No order here.', cols: orderCols, actions: o => [['Open', OPENED], ['Paper', paper], ['History', x => W.history('Purchase_Orders', x)]] });
        W.grid($('pu-bills'), { table: 'Vendor_Bills', rows: pay, page: 8, empty: 'Every passed bill is paid.', cols: [{ name: 'vendorId', label: 'Vendor', html: b => '<b>' + esc(vendorName(b.vendorId)) + '</b><br><span class="bp-muted">Bill ' + esc(b.billNo) + '</span>' }, { name: 'left', label: 'Left to pay', num: true, html: b => rupees(Q.payable(b)) }, { name: 'dueDate', html: b => b.dueDate < today() ? tag('bad', 'Overdue, ' + P.dmy(b.dueDate)) : esc(P.dmy(b.dueDate)) }] });
        W.grid($('pu-loose'), { table: 'Material_Inward', rows: h.newest(now().loose, 'ref'), page: 8, empty: 'Nothing came without an order.', cols: [{ name: 'ref', html: m2 => '<span class="bp-num">' + esc(m2.ref) + '</span><br><span class="bp-muted">' + esc(P.dmy(m2.date)) + '</span>' }, { name: 'description', html: m2 => '<b>' + esc(m2.description) + '</b><br><span class="bp-muted">' + esc(m2.party || '') + '</span>' }, { name: 'qty', num: true, html: m2 => num(m2.qty) + ' ' + esc(m2.unit) }] });
      }
    };
  }
  /** Report R04 with prices and the vendor reports: the same that Purchase prints. */
  function report(h) {
    const E = B.reports.engine({ card: h.card, button: h.button, search: h.search, pick: h.pick, draw: h.draw, problem: e => e.message }, { item: id => C.isOther(id) ? buyable(id) : R.find('Tools', 'itemId', id), cats: Object.keys(D.SERIES.ITEM.letters), title: 'Reports of the buying', intro: 'Report R04, and the twelve vendor reports.', route: 'report' });
    return E.screen([B.reports.procurement(E, live, true)].concat(N.reports(E, { live: live, book: () => now().book, got: got, item: goodsOf })));
  }
  B.adminBuy = { grave: grave, proposed: proposed, drawMore: drawMore, waiting: waiting, late: late, due: due, orderedIn: orderedIn, monthName: monthName, open: open, drawAsks: drawAsks, view: view, report: report, rupees: rupees, vendorName: vendorName, linesOf: linesOf, billsOf: billsOf, totalOf: totalOf, state: state, way: way, paper: paper };
})(self);
