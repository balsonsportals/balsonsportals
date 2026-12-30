/* BALSONS v2027 Purchase Portal: the parts that every screen uses, the dashboard and the requirements of Store. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, O = B.orders, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK, Q = root.BALSONS_PURCHASE, V = root.BALSONS_VENDOR;
  const esc = B.paper.esc, $ = U.$, tag = W.tag, live = S.live, card = S.card, button = S.button, num = S.num;
  const T = B.buy = {}, today = () => C.todayIndia(), rupees = n => n === null || n === undefined || n === '' ? '' : '\u20b9\u00a0' + O.money(n), CATS = Object.keys(D.SERIES.ITEM.letters).concat(D.BUY_CATEGORIES);
  const isBuyer = () => (X.me() || {}).seat === 'purchase';

  // ---------------------------------------------------------------- What is known, worked out once for each change
  let memo = null; X.on('records', () => { memo = null; });
  function now() {
    if (memo) return memo;
    const by = (list, key) => { const m = {}; list.forEach(x => { m[x[key]] = x; }); return m; }, group = (list, key) => { const m = {}; list.forEach(x => { (m[x[key]] = m[x[key]] || []).push(x); }); return m; };
    /* What can be bought: the items of Store and, after them, the other goods and services. Both have the same fields. A request for those is treated like a requirement of Store. */
    const code = (a, b) => String(a.itemId || '~').localeCompare(String(b.itemId || '~')), others = live('Buy_Items').sort(code), stock = live('Tools').sort(code), tools = stock.concat(others), asks = live('Site_Requests').map(r => Object.assign({ _other: true, reason: 'For ' + (/^[A-Z][a-z]/.test(r.department) && r.department !== 'Main Gate' && r.department !== 'Store' && r.department !== 'Admin' ? r.department.toLowerCase() : r.department) }, r)), vendors = live('Vendors').sort((a, b) => a.name.localeCompare(b.name)), orders = live('Purchase_Orders'), needs = live('Purchase_Requirements').filter(r => r.requirementId).concat(asks), accepted = live('Gate_Acceptance'), inward = live('Material_Inward'), bills = live('Vendor_Bills'), pays = live('Vendor_Payments');
    const decided = {}; accepted.forEach(a => { decided[a.gateRef] = a; }); const open = by(live('Quotes').filter(q => q.status === 'Open'), 'itemId');
    const lines = live('Purchase_Order_Lines'), bought = {}, made = by(orders.filter(o => o.sentAt || o.after && o.approvedAt), 'orderId'); lines.filter(l => l.itemId && made[l.orderId]).sort((a, b) => a.lineId < b.lineId ? 1 : -1).forEach(l => { (bought[l.itemId] = bought[l.itemId] || []).push([l, made[l.orderId]]); });
    memo = { tools: tools, stock: stock, others: others, bought: bought, item: Object.assign(by(tools.filter(t => t.itemId), 'itemId'), Object.fromEntries(others.map(t => ['@' + t.recordId, t]))), vendors: vendors, vendor: by(vendors.filter(v => v.vendorId), 'vendorId'), orders: orders, order: by(orders.filter(o => o.orderId), 'orderId'), needs: needs, need: by(needs.filter(r => r.requirementId), 'requirementId'), onNeed: group(live('Purchase_Order_Lines').filter(l => l.requirementId), 'requirementId'), orderBy: Object.assign(by(orders.filter(o => o.orderId), 'orderId'), Object.fromEntries(orders.map(o => ['@' + o.recordId, o]))), lines: group(live('Purchase_Order_Lines').sort((a, b) => (a.line || 99) - (b.line || 99) || String(a.createdAt || 'z').localeCompare(String(b.createdAt || 'z'))), 'orderId'), bills: bills, billsOf: group(bills, 'orderId'), pays: pays, paysOf: group(pays, 'orderId'), quote: open, inward: inward, inwardOf: by(inward, 'ref'), accepted: group(accepted.filter(a => a.orderLineId), 'orderLineId'), decided: decided, gate: Q.atGate(inward, decided), check: {}, open: {}, rules: live('Learned_Rules'), score: {} };
    memo.book = { vendors: vendors, orders: orders, lines: lines, bills: bills, pays: pays, ours: [O.buyer().gstin].filter(Boolean) };
    return memo;
  }
  /** Lines that were made on this device a moment ago point to their order with '@' and its code. */
  const item = id => now().item[id], vendor = id => now().vendor[id], vendorName = id => (vendor(id) || {}).name || id || '', order = id => now().order[id], itemName = id => (item(id) || {}).name || id;
  const linesOf = o => (now().lines[o.orderId] || []).concat(now().lines['@' + o.recordId] || []), billsOf = o => now().billsOf[o.orderId] || [], paysOf = o => now().paysOf[o.orderId] || [];
  const byRec = (t, id) => live(t).find(r => r.recordId === id);

  // ---------------------------------------------------------------- Words about an order or a bill
  /** Compares a bill once for each change of the records. */
  function check(b) { const m = now().check; if (!m[b.recordId]) { const o = order(b.orderId); m[b.recordId] = o ? Q.billCheck(o, linesOf(o), b, billsOf(o).filter(x => x.recordId !== b.recordId)) : null; } return m[b.recordId]; }
  /** The findings of a bill that nobody has decided yet, and those that only Admin may decide. */
  const undecided = b => { const m = now().open; if (!m[b.recordId]) m[b.recordId] = V.undecided(now().book, b); return m[b.recordId]; }, critical = b => undecided(b).filter(f => f.level === V.CRITICAL);
  /** An order that was made after the purchase and that Admin has not approved yet. Its bill waits with it. */
  const waits = b => { const o = order(b.orderId); return !!o && !!o.after && O.UNSENT.includes(o.status) && b.status !== 'Cancelled'; };
  const unchecked = b => (b.status === 'To check' || b.status === 'On hold') && !waits(b), unlike = b => unchecked(b) && !!check(b) && check(b).lines.some(l => l.bad.length), trouble = o => billsOf(o).some(unlike);
  const about = o => ({ lines: linesOf(o), gate: now().gate, bills: billsOf(o), trouble: trouble(o) }), way = o => O.way(o, about(o)), state = o => O.mark(o, trouble(o));
  const short = id => String(id || '').replace(/^BHLS-/, '').replace(/-\d\d-\d\d-/, '-'), numberOf = o => o.orderId || 'No number yet';
  /** What an order holds, in a few words. */
  const contents = o => { const l = linesOf(o); return !l.length ? 'No item yet' : (l[0].description || '').split(',')[0] + (l.length > 1 ? ' and ' + (l.length - 1) + ' more' : ''); };
  /** What the vendor still has to bring: [[line, quantity]]. Goods that stand at the Gate are not missing. */
  const missing = o => linesOf(o).map(l => [l, Q.open(l, now().gate[l.lineId])]).filter(x => x[1] > 0);
  const orderCell = o => '<button type="button" class="bp-link st-code" data-go="order:' + esc(o.recordId) + '">' + esc(numberOf(o)) + '</button>' + (o.revision ? ' <span class="bp-muted">R' + o.revision + '</span>' : '') + '<br><span class="bp-muted">' + esc(P.dmy(o.date)) + '</span>';
  const vendorCell = id => id ? '<button type="button" class="bp-link st-code" data-go="vendor:' + esc(id) + '">' + esc(vendorName(id)) + '</button>' : '';
  /** A note for the items whose specification Store still has to write: the vendor could offer the wrong thing. */
  const specNote = ids => { const l = [...new Set(ids)].map(item).filter(Q.noSpec); return l.length ? '<div class="bp-note warn">' + S.plural(l.length, 'item has', 'items have') + ' no specification yet: ' + esc(l.slice(0, 4).map(t => t.name).join(', ') + (l.length > 4 ? ' and more' : '')) + '. Ask Store to write it, so that the vendor offers the right thing.</div>' : ''; };
  const itemCell = id => { const t = item(id); return '<b>' + esc(t ? t.name : id) + '</b><br><span class="bp-num">' + esc(id && id[0] === '@' ? 'No code yet' : id) + '</span>' + (t && t.spec ? ' <span class="bp-muted">' + esc(t.spec.length > 60 ? t.spec.slice(0, 57) + '\u2026' : t.spec) + '</span>' : ''); };
  const totalOf = o => typeof o.total === 'number' && !['Draft', 'Returned'].includes(o.status) ? o.total : Q.orderSum(linesOf(o), o.charges || [], o.taxKind).total;

  // ---------------------------------------------------------------- Choosing an item, a vendor, and sending a message
  const active = () => now().tools.filter(t => t.status === 'Active' && t.itemId), isService = id => Q.isService((item(id) || {}).category), itemList = fits => '<datalist id="all-items">' + active().filter(fits || (() => true)).map(t => '<option value="' + esc(t.itemId + ' ' + t.name) + '">').join('') + '</datalist>';
  function needItem(id) { const t = $(id).value.trim(), hit = item(t.split(' ')[0].toUpperCase()) || active().filter(x => x.name.toLowerCase() === t.toLowerCase())[0]; if (!hit) throw X.fail('BAD_INPUT', 'Choose an item from the list. A new tool is added by Store, everything else under Other goods and services.'); return hit; }
  const buyable = () => now().vendors.filter(v => v.status === 'Active' && v.vendorId), vendorPick = (id, value, first) => S.pick(id, 'Vendor', (first ? [['', first]] : []).concat(buyable().map(v => [v.vendorId, v.name])), value);
  const VENDOR_GROUPS = [['Vendor', ['name', 'contact', 'phone', 'email', 'address', 'gstin', 'goods']], ['Payment', ['size', 'udyam', 'agreement', 'payDays']], ['More', ['note']]];
  /** done: called with the answer when a new vendor was saved. */
  function editVendor(v, done, data) {
    W.record({ table: 'Vendors', rec: v, data: data || {}, title: v ? v.name : 'Add a vendor', what: 'The vendor', done: done, groups: VENDOR_GROUPS,
      options: { goods: { hint: 'What this vendor sells or does.' }, gstin: { hint: 'Leave it empty when the vendor has no GST registration.' }, size: { hint: 'Micro and small enterprises must be paid sooner.' }, agreement: { label: 'Written agreement about the payment days' }, payDays: { hint: 'Days after the goods are accepted. Empty means ' + Q.PAY_DAYS + '.' }, udyam: { hint: 'UDYAM-XX-00-0000000' } } });
  }
  const dial = v => { const n = String((v || {}).phone || '').replace(/\D/g, ''); return n.length === 10 ? '91' + n : n; };
  /** A message that the person sends from the own phone or e-mail. The portal only prepares it. about: the number of the record, for the log. */
  function message(title, v, subject, text, about, then) {
    text = text.split('\n').map(l => /\[ACTION:|See ratings\//i.test(l) ? Q.forVendor(l) : l).join('\n');
    const phone = dial(v), mail = (v || {}).email || '';
    U.openWindow(title, '<p>' + esc((v || {}).name || '') + (phone ? ', ' + esc(v.phone) : '') + (mail ? ', ' + esc(mail) : '') + '</p><div class="bp-field"><label for="ms-text">Message. You can change it.</label><textarea id="ms-text" rows="9" maxlength="3000">' + esc(text) + '</textarea></div><div class="bp-row"><a class="bp-btn" id="ms-wa" target="_blank" rel="noopener noreferrer">WhatsApp</a><a class="bp-btn soft" id="ms-mail">E-mail</a>' + button('ms-copy', 'Copy the text') + (navigator.share ? button('ms-share', 'Share') : '') + '</div><p class="bp-muted">The message opens in WhatsApp or in your e-mail. You press Send there.</p>', box => {
      const t = $('ms-text'), set = () => { const x = encodeURIComponent(t.value); $('ms-wa').href = 'https://wa.me/' + phone + '?text=' + x; $('ms-mail').href = 'mailto:' + encodeURIComponent(mail).replace('%40', '@') + '?subject=' + encodeURIComponent(subject) + '&body=' + x; };
      const noted = how => { U.clean(); X.note({ action: 'MESSAGE_TO_VENDOR', record: about, detail: how + ', ' + title }); if (then) then(how); }; set(); t.oninput = set;
      $('ms-wa').addEventListener('click', () => noted('WhatsApp')); $('ms-mail').addEventListener('click', () => noted('E-mail'));
      $('ms-copy').onclick = async () => { try { await navigator.clipboard.writeText(t.value); U.toast('The text was copied.'); } catch (e) { t.select(); U.toast('Press Ctrl and C to copy the text.'); } noted('Copied'); };
      if ($('ms-share')) $('ms-share').onclick = () => navigator.share({ title: subject, text: t.value }).then(() => noted('Shared'), () => {});
    });
  }
  const signed = () => '\n\n' + X.me().operator + '\n' + O.buyer().name + ', ' + P.letterhead().site;
  function remind(o) {
    const l = missing(o), n = O.lateDays(o.requiredBy || today()); if (!l.length) { U.toast('Everything of ' + numberOf(o) + ' is at the Gate. Store must accept it.'); return; }
    message('Remind ' + vendorName(o.vendorId), vendor(o.vendorId), 'Purchase order ' + numberOf(o), 'Dear ' + ((vendor(o.vendorId) || {}).contact || 'Sir or Madam') + ',\n\nour purchase order ' + numberOf(o) + ' of ' + P.dmy(o.date) + (O.isWork(o) ? ' is not finished yet' : ' has not come in full yet') + (o.requiredBy ? '. It was due on ' + P.dmy(o.requiredBy) + (n > 0 ? ', ' + n + (n === 1 ? ' day' : ' days') + ' ago' : '') : '') + '.\n\nStill open:\n' + l.map(x => '- ' + x[0].description + ': ' + num(x[1]) + ' ' + x[0].unit).join('\n') + '\n\nPlease tell us today on which day it will be here.' + signed(), numberOf(o));
  }

  // ---------------------------------------------------------------- Steps that go to the server at once
  /** One step of an order. It takes the newest version that this device knows. */
  async function orderStep(id, step, more) { await R.send(); const o = byRec('Purchase_Orders', id); return S.direct('orderStep', Object.assign({ step: step, recordId: id, version: o.version }, more)); }
  async function billStep(id, step, more) { await R.send(); const b = byRec('Vendor_Bills', id); return S.direct('billStep', Object.assign({ step: step, recordId: id, version: b.version }, more)); }

  // ---------------------------------------------------------------- Requirements. Store makes them, Purchase buys them
  const NEEDS = { Open: ['warn', 'New'], Enquiry: ['run', 'Vendors asked'], Ordered: ['run', 'Ordered'], 'Part received': ['run', 'Part received'], Received: ['ok', 'Received'], Cancelled: ['done', 'Cancelled'] };
  /** The order that a requirement stands on and that was not sent yet, if there is one. */
  const linesFor = r => (now().onNeed[r.requirementId] || []).map(l => [l, now().orderBy[l.orderId]]).filter(x => x[1]), draftOf = r => (linesFor(r).find(x => O.UNSENT.includes(x[1].status) || x[1].status === 'Approved') || [])[1] || null;
  const onOrders = r => Math.round(linesFor(r).reduce((n, [l, o]) => n + (o.status === 'Closed' ? l.accepted || 0 : l.qty), 0) * 1000) / 1000;
  /** What of a requirement does not stand on an order yet. */
  const free = r => K.ASKED.includes(r.status) && r.requirementId ? Math.max(0, Math.round((r.qty - onOrders(r) - Math.max(0, (r.received || 0) - linesFor(r).reduce((n, x) => n + (x[0].accepted || 0), 0))) * 1000) / 1000) : 0;
  const lateNeed = r => K.ASKED.includes(r.status) && r.neededBy && r.neededBy < today(), SHOW = { open: r => K.ASKED.includes(r.status), todo: r => r.status === 'Open' && free(r) > 0, Enquiry: r => r.status === 'Enquiry' && free(r) > 0, way: r => ['Ordered', 'Part received'].includes(r.status) || (K.ASKED.includes(r.status) && !!r.requirementId && !free(r)), Received: r => r.status === 'Received', '': () => true };
  const WHAT = { '': () => true, tools: r => !r._other, goods: r => r._other && !isService(r.itemId), service: r => r._other && isService(r.itemId) };
  const ticked = new Set(), found = all => S.newest(now().needs.filter(r => (all || SHOW[$('nd-show').value](r)) && WHAT[$('nd-what').value](r) && W.matches($('nd-find').value, r.requirementId, r.itemId, itemName(r.itemId), r.reason, r.person, r.note, r.orderId)), 'createdAt');
  const chosen = say => { const l = now().needs.filter(r => ticked.has(r.recordId) && free(r) > 0); if (!l.length && say) U.toast(say); return l; };
  S.add('needs', 'Requirements', {
    open: (el, a) => {
      ticked.clear();
      el.innerHTML = card('Purchase requirements', '<p class="bp-muted">Store works out the tools from the stock and sends them here. Everything else is entered with New request. The state changes by itself when vendors are asked, when the order is sent and when Store accepts the goods.</p>' + S.choice('nd-show', 'Show', [['open', 'Running'], ['todo', 'New'], ['Enquiry', 'Vendors asked'], ['way', 'On an order'], ['Received', 'Received'], ['', 'All']], a in SHOW && a ? a : 'open') + S.search('nd-find', 'Search number, item or note', S.pick('nd-what', 'What', [['', 'Everything'], ['tools', 'Tools of Store'], ['goods', 'Other goods'], ['service', 'Services']], a in WHAT ? a : '')) + '<div class="bp-row">' + button('nd-rfq', 'Ask vendors', '') + button('nd-order', 'Make an order') + button('nd-new', 'New request') + button('nd-print', 'Print') + button('nd-csv', 'Export CSV') + '<span class="bp-muted" id="nd-n"></span></div><div id="nd-list"></div>', '', 'needs');
      S.redraw('nd-find', 'nd-show', 'nd-what'); $('nd-new').onclick = () => T.newRequest();
      $('nd-rfq').onclick = () => { const l = ticked.size ? chosen('Everything that you ticked stands on an order already.') : found(true).filter(SHOW.todo); if (l.length) T.request(needItems(l)); else if (!ticked.size) U.toast('No new requirement. Tick one to ask vendors again.'); };
      $('nd-order').onclick = () => { const l = chosen('Tick the requirements that go on the order first.'); if (l.length && l.some(r => isService(r.itemId)) && !l.every(r => isService(r.itemId))) { U.toast('Goods and services go on separate orders. Tick only one of the two.'); return; } if (l.length) T.newOrder({ items: l.map(r => ({ itemId: r.itemId, requirementId: r.requirementId, qty: free(r) })), by: l.map(r => r.neededBy).filter(Boolean).sort()[0] }); };
      $('nd-print').onclick = () => P.show(P.sheet({ title: 'Purchase requirements', reference: 'REQUIREMENTS-' + today(), sub: P.letterhead().site + ' \u00b7 ' + P.dmy(today()), sections: [[found().length + ' requirements', { heads: ['No', 'Date', 'Code', 'Item', 'To buy', 'Unit', 'Why', 'Needed by', 'State'], rows: found().map(r => [r.requirementId, P.dmy(r.date), r.itemId, itemName(r.itemId), num(r.qty), r.uom, r.reason, P.dmy(r.neededBy), needState(r)[1]]) }]] }));
      $('nd-csv').onclick = () => W.csv('Requirements', [['Requirement', r => r.requirementId], ['Date', r => r.date], ['Item ID', r => r.itemId], ['Item', r => itemName(r.itemId)], ['Category', r => (item(r.itemId) || {}).category], ['Needed', r => r.needed], ['Owned', r => r.inStock], ['To buy', r => r.qty], ['Unit', r => r.uom], ['Received', r => r.received || 0], ['Not on an order', free], ['Reason', r => r.reason], ['Asked by', r => r.person], ['Needed by', r => r.neededBy], ['State', r => needState(r)[1]], ['Enquiry', r => r.rfqId], ['Order', r => r.orderId], ['Note', r => r.note]], found());
    },
    draw: () => {
      const some = found(true); S.count('nd-show', Object.fromEntries(['open', 'todo', 'Enquiry', 'way', 'Received'].map(k => [k, some.filter(SHOW[k]).length])));
      const said = () => { $('nd-n').textContent = ticked.size ? ticked.size + ' ticked' : 'Tick rows, or ask vendors for all new ones at once.'; }; said();
      const quantity = (r, v) => v === '' || v === undefined ? '' : v === C.TBD ? tag('tbd', 'TBD') : num(v);
      W.grid($('nd-list'), { table: 'Purchase_Requirements', rows: found(), pick: ticked, picked: said, page: 30, empty: 'No requirement here. Store sends the tools from Tools To Buy. For anything else press New request.', cols: [{ name: 'requirementId', label: 'No', html: r => '<span class="bp-num">' + esc(short(r.requirementId) || 'No number yet') + '</span>' + W.state(r) + '<br><span class="bp-muted">' + esc(P.dmy(r.date)) + '</span>' }, { name: 'itemId', label: 'Item', html: r => itemCell(r.itemId) + (r._other ? '<br><span class="bp-muted">' + esc((item(r.itemId) || {}).category || '') + '</span>' : '') }, { name: 'needed', label: 'Needed', num: true, html: r => quantity(r, r.needed) }, { name: 'inStock', label: 'Owned', num: true, html: r => quantity(r, r.inStock) }, { name: 'qty', label: 'To buy', num: true, html: r => '<b>' + num(r.qty) + '</b> ' + esc(r.uom) + (r.received ? '<br><span class="bp-muted">' + num(r.received) + ' came</span>' : '') }, { name: 'reason', label: 'Why', html: r => esc(r.reason) + (r.person ? '<br><span class="bp-muted">Asked by ' + esc(r.person) + '</span>' : '') + (r.note ? '<br><span class="bp-muted">' + esc(r.note) + '</span>' : '') }, { name: 'neededBy', label: 'Needed by', html: r => !r.neededBy ? '' : lateNeed(r) ? tag('bad', 'Late, ' + P.dmy(r.neededBy).slice(0, 6)) : esc(P.dmy(r.neededBy)) }, { name: 'status', label: 'State', html: r => { const o = draftOf(r) || order(r.orderId); return tag(...needState(r)) + (o ? '<br><button type="button" class="bp-link st-code" data-go="order:' + esc(o.recordId) + '">' + esc(short(numberOf(o))) + '</button>' : r.rfqId ? '<br><span class="bp-num">' + esc(short(r.rfqId)) + '</span>' : ''); } }],
        actions: r => (free(r) > 0 ? [[r.status === 'Open' ? 'Ask vendors' : 'Ask again', x => T.request(needItems([x]))], ['Quotes', x => S.run('quotes:' + x.itemId)], ['Order', x => T.newOrder({ items: [{ itemId: x.itemId, requirementId: x.requirementId, qty: free(x) }], by: x.neededBy })]] : []).concat(!r.requirementId ? [] : r._other ? (K.ASKED.includes(r.status) ? [['Edit', x => T.editRequest(live('Site_Requests').find(y => y.recordId === x.recordId))]].concat(r.received ? [] : [['Cancel', x => W.cancel('Site_Requests', x, 'The site does not need it any more. An order for it must be cancelled first.')]]) : []).concat([['History', x => W.history('Site_Requests', x)]]) : [['History', x => W.history('Purchase_Requirements', x)]]) });
    }
  });
  const needState = r => { const o = K.ASKED.includes(r.status) && !['Ordered', 'Part received'].includes(r.status) ? draftOf(r) : null; return o && !free(r) ? O.state(o) : NEEDS[r.status] || ['done', r.status]; };
  /** Several requirements of one item are asked for once: [[item, quantity]] */
  const needItems = list => { const m = {}; list.forEach(r => { m[r.itemId] = Math.round(((m[r.itemId] || 0) + free(r)) * 1000) / 1000; }); return Object.keys(m).filter(item).map(id => [item(id), m[id]]); };

  // ---------------------------------------------------------------- Dashboard
  const month = () => today().slice(0, 7), MONTH = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'UTC' }), monthName = m => MONTH.format(new Date(m + '-01T00:00:00Z'));
  const orderedIn = m => Q.paiseSum(...now().orders.filter(o => Q.COUNTED.includes(o.status) && Q.spentOn(o).slice(0, 7) === m).map(o => Q.orderValue(o, linesOf(o))));
  const payDue = () => now().bills.filter(b => Q.owed(b) > 0).sort((a, b) => a.dueDate < b.dueDate ? -1 : 1), toNote = () => now().bills.filter(Q.paidUnnoted).sort((a, b) => a.billDate < b.billDate ? -1 : 1), noOrder = () => now().inward.filter(g => g.noOrder && g.ref && !now().decided[g.ref]);
  /** Everything that waits for Purchase, one group after the other: [[kind, word, what, more, target, button]] */
  function todo() {
    const list = [], most = 3, put = (rows, make, rest) => { rows.slice(0, most).forEach(x => list.push(make(x))); if (rows.length > most) list.push(rest(rows.length - most)); }, n = S.plural, all = now().orders, name = o => 'Order ' + short(numberOf(o)) + ', ' + vendorName(o.vendorId);
    const late = all.filter(o => Q.isLate(o)).sort((a, b) => a.requiredBy < b.requiredBy ? -1 : 1), wrong = now().bills.filter(unlike), grave = now().bills.filter(b => unchecked(b) && critical(b).length), due = payDue(), over = due.filter(b => b.dueDate < today()), soon = due.filter(b => b.dueDate >= today() && b.dueDate <= Q.addDays(today(), Q.WARN_DAYS));
    put(late, o => ['bad', O.state(o)[1], name(o), ...(missing(o).length ? [missing(o).map(x => num(x[1]) + ' ' + x[0].unit + ' ' + x[0].description.split(',')[0]).slice(0, 2).join(', ') + ' still to come', 'deliveries:' + o.recordId, 'Remind'] : ['Everything is at the Gate. Store must accept it.', 'order:' + o.recordId, 'Open'])], k => ['bad', 'Late', k + ' more late ' + (k === 1 ? 'order' : 'orders'), '', 'orders:late', 'Look']);
    put(over, b => ['bad', 'Overdue', 'Bill ' + b.billNo + ', ' + vendorName(b.vendorId), rupees(Q.payable(b)) + ' was due on ' + P.dmy(b.dueDate), 'pay', 'Pay'], k => ['bad', 'Overdue', k + ' more to pay', '', 'pay', 'Look']);
    put(grave, b => ['bad', isBuyer() ? 'For Admin' : 'Decide', 'Bill ' + b.billNo + ', ' + vendorName(b.vendorId), critical(b)[0].title + '. ' + (isBuyer() ? 'Admin decides before it is paid.' : 'Purchase waits for you.'), 'bill:' + b.recordId, 'Look'], k => ['bad', 'For Admin', k + ' more bills', '', 'bills:grave', 'Look']);
    put(wrong.filter(b => !grave.includes(b)), b => ['bad', 'No match', 'Bill ' + b.billNo + ', ' + vendorName(b.vendorId), (check(b).lines.find(l => l.bad.length) || { bad: [''] }).bad[0] + '. Do not pay it in full.', 'bill:' + b.recordId, 'Check'], k => ['bad', 'No match', k + ' more bills', '', 'bills:wrong', 'Look']);
    put(all.filter(o => o.status === 'Returned'), o => ['warn', 'Returned', name(o), 'Admin: ' + (o.comment || 'no comment'), 'order:' + o.recordId, 'Change'], k => ['warn', 'Returned', k + ' more', '', 'orders', 'Look']);
    put(all.filter(o => o.status === 'Approved'), o => ['warn', 'To send', name(o), 'Approved by ' + o.approvedBy + ', ' + rupees(o.total), 'order:' + o.recordId, 'Send'], k => ['warn', 'To send', k + ' more', '', 'orders', 'Look']);
    const fresh = S.newest(now().needs.filter(SHOW.todo), 'requirementId'); if (fresh.length) list.push(['warn', 'New', n(fresh.length, 'new requirement') + (fresh.some(r => r._other) ? '' : ' from Store'), 'Newest: ' + fresh.slice(0, 2).map(r => itemName(r.itemId)).join(', '), 'needs:todo', 'Get quotes']);
    const quoted = now().needs.filter(r => r.status === 'Enquiry' && free(r) > 0 && Q.offersOf(now().quote[r.itemId]).length); if (quoted.length) list.push(['warn', 'To order', n(quoted.length, 'item') + ' with quotes', 'Compare the vendors and make the order.', 'quotes', 'Compare']);
    put(now().bills.filter(b => unchecked(b) && !unlike(b) && !grave.includes(b)), b => ['warn', b.status, 'Bill ' + b.billNo + ', ' + vendorName(b.vendorId), rupees(b.total) + ', matches the order' + (undecided(b).length ? ', ' + n(undecided(b).length, 'point') + ' to decide' : ''), 'bill:' + b.recordId, 'Check'], k => ['warn', 'To check', k + ' more bills', '', 'bills', 'Look']);
    put(soon, b => ['warn', 'Due ' + P.dmy(b.dueDate).slice(0, 6), 'Bill ' + b.billNo + ', ' + vendorName(b.vendorId), rupees(Q.payable(b)), 'pay', 'Pay'], k => ['warn', 'Due soon', k + ' more to pay', '', 'pay', 'Look']);
    const note = toNote(); if (note.length) list.push(['warn', 'To add', n(note.length, 'bill') + (note.length === 1 ? ' is' : ' are') + ' paid, details to add', rupees(Q.paiseSum(...note.map(Q.payable))) + '. Type how and when each one was paid.', 'pay:note', 'Add']);
    put(noOrder(), g => ['warn', 'No order', g.ref + ' from ' + g.party, num(g.qty) + ' ' + g.unit + ' ' + g.description + ' came without an order', 'deliveries:none', 'Look'], k => ['warn', 'No order', k + ' more', '', 'deliveries:none', 'Look']);
    const learned = now().rules.filter(r => r.status === 'Proposed'); if (learned.length && !isBuyer()) list.push(['warn', 'Decide', n(learned.length, 'learned rule') + ' to approve', 'A rule works only after your approval.', 'rules:Proposed', 'Look']);
    const drafts = all.filter(o => o.status === 'Draft'); if (drafts.length) list.push(['warn', 'Draft', n(drafts.length, 'order') + ' to finish', 'Admin has not received ' + (drafts.length === 1 ? 'it' : 'them') + ' yet.', drafts.length === 1 ? 'order:' + drafts[0].recordId : 'orders:draft', 'Finish']);
    if (R.clashCount) list.push(['warn', 'Decide', R.clashCount + ' changed in two places', 'Both versions are kept until you choose.', '!links', 'Choose']);
    return list;
  }
  S.add('home', 'Purchase dashboard', {
    open: el => {
      el.innerHTML = S.syncRow(button('h-quotes', 'Compare quotes') + button('h-ask', 'New request') + button('h-new', 'New order', '')) + S.keys([['Needs', '\u091c\u093c\u0930\u0942\u0930\u0924', 'needs', 'paper', true], ['New request', '\u0928\u0908 \u092e\u093e\u0901\u0917', 'newrequest', 'box', true], ['Quotes', '\u0930\u0947\u091f \u0924\u0941\u0932\u0928\u093e', 'quotes', 'chart'], ['Check a bill', '\u092c\u093f\u0932 \u091c\u093e\u0901\u091a', 'bills', 'check']], 'phone') + '<div id="h-do"></div><div id="h-tiles"></div><div id="h-way"></div><div id="h-month"></div>';
      $('h-quotes').onclick = () => S.run('quotes'); $('h-ask').onclick = () => T.newRequest(); $('h-new').onclick = () => T.newOrder();
    },
    draw: () => {
      const needs = now().needs.filter(SHOW.open), fresh = needs.filter(SHOW.todo).length, wait = needs.filter(r => r.status === 'Enquiry' && free(r) > 0 && Q.offersOf(now().quote[r.itemId]).length < Q.QUOTES), open = now().orders.filter(o => !Q.FINAL.includes(o.status)), late = open.filter(o => Q.isLate(o)).length, due = payDue(), pay = Q.paiseSum(...due.map(Q.payable));
      const next = due[0] ? O.lateDays(due[0].dueDate) : 0;
      $('h-do').innerHTML = S.waiting(todo());
      $('h-tiles').innerHTML = S.tiles([['Open requirements', num(needs.length), fresh ? S.plural(fresh, 'is', 'are') + ' new' : 'None is new', 'needs'], ['Quotes awaited', num(wait.length), wait.length ? 'Fewer than ' + Q.QUOTES + ' rates so far' : 'None', 'needs:Enquiry'], ['Open orders', num(open.length), late ? S.plural(late, 'is', 'are') + ' late' : 'None is late', 'orders'], ['Bills to pay', S.rupees(Math.round(pay)), !due.length ? 'Nothing is due' : next > 0 ? 'The first is overdue' : next === 0 ? 'The first is due today' : 'The first is due in ' + S.plural(-next, 'day'), 'pay'], ['Ordered in ' + monthName(month()), S.rupees(Math.round(orderedIn(month()))), 'Approved by Admin, with GST', 'spending']]);
      const run = S.newest(open, 'orderId'); $('h-way').innerHTML = card('Orders on the way', '<div id="h-orders"></div>', '<button type="button" class="bp-link" data-go="orders">All orders</button>', 'orders');
      W.grid($('h-orders'), { table: 'Purchase_Orders', rows: run.slice(0, 8), page: 8, empty: 'No open order. Start from the requirements or with New order.', cols: T.ORDER_COLS });
    }
  });
  const ORDER_COLS = [{ name: 'orderId', label: 'Order', html: orderCell }, { name: 'vendorId', label: 'Vendor', html: o => vendorCell(o.vendorId) + '<br><span class="bp-muted">' + esc(contents(o)) + '</span>' }, { name: 'total', label: 'Amount', num: true, html: o => rupees(totalOf(o)) }, { name: 'way', label: 'Where it is now', html: way }, { name: 'status', label: 'Status', html: state }];

  Object.assign(T, { now: now, today: today, rupees: rupees, CATS: CATS, isBuyer: isBuyer, isService: isService, item: item, itemName: itemName, itemCell: itemCell, specNote: specNote, active: active, itemList: itemList, needItem: needItem, vendor: vendor, vendorName: vendorName, vendorCell: vendorCell, vendorPick: vendorPick, buyable: buyable, editVendor: editVendor, order: order, orderCell: orderCell, linesOf: linesOf, billsOf: billsOf, paysOf: paysOf, byRec: byRec, check: check, undecided: undecided, critical: critical, waits: waits, unchecked: unchecked, unlike: unlike, trouble: trouble, way: way, state: state, short: short, numberOf: numberOf, contents: contents, missing: missing, totalOf: totalOf, message: message, signed: signed, remind: remind, orderStep: orderStep, billStep: billStep, free: free, needItems: needItems, SHOW: SHOW, payDue: payDue, toNote: toNote, noOrder: noOrder, monthName: monthName, ORDER_COLS: ORDER_COLS });
})(self);
