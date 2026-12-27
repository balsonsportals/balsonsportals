/* BALSONS v2027 Store Portal: Tool Inventory & Procurement. What the store owns, what must be bought, the check of the shelf and the purchase requirements. The reports stand in store-reports.js. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, T = B.store, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK;
  const esc = B.paper.esc, $ = U.$, tag = W.tag, live = S.live, card = S.card, button = S.button, num = S.num, rupees = T.rupees;
  const TABS = [['Tools we have', 'have'], ['Tools to buy', 'tobuy'], ['Stock verification', 'verify'], ['Purchase requirements', 'needs'], ['Tool reports', 'reports']];
  const categories = () => [['', 'All']].concat(T.CATS), coded = () => T.active().filter(t => t.itemId), fits = (t, cat, text) => (!cat || t.category === cat) && W.matches(text, t.itemId, t.name, t.spec, t.bin);
  const unit = t => ' ' + esc(t.uom), closed = el => { if (!T.may('Purchase_Requirements')) el.insertAdjacentHTML('beforeend', '<div class="bp-note">You can look at this screen. Making a requirement needs the Full access mode.' + (T.mode() === 'Procurement' ? ' Asking vendors and marking an order is open to you.' : '') + '</div>'); };

  // ---------------------------------------------------------------- What is known about one item
  const need = T.need = t => K.requirement(t, T.now().out, T.now().asked);
  /** buy, asked (all that is missing is asked for), full, tbd, list (stock not entered yet) or need (nobody has entered how many are needed) */
  const kind = T.kind = t => { const n = need(t); return n.why === 'count' ? n.state : n.why ? 'need' : n.buy ? 'buy' : n.asked ? 'asked' : 'full'; };
  /** Has somebody entered the real stock of this item? Every item starts with 0, and that 0 alone says nothing. */
  T.checkState = t => t.qty === C.TBD ? 'tbd' : C.entered(t) ? 'ok' : 'list';
  T.checked = t => ({ tbd: () => tag('tbd', 'TBD'), list: () => tag('warn', 'Not entered yet'), ok: () => tag('ok', 'Entered') + '<br><span class="bp-muted">' + esc(T.day(t.qtyConfirmedAt)) + (t.qtyConfirmedBy ? ', ' + esc(t.qtyConfirmedBy) : '') + '</span>' })[T.checkState(t)]();
  const needed = t => t.needQty === C.TBD ? tag('tbd', 'TBD') : typeof t.needQty === 'number' ? num(t.needQty) + unit(t) : '';
  const shelf = t => t.qty === C.TBD ? tag('tbd', 'TBD') : T.checkState(t) === 'list' ? '<span class="bp-muted">Not entered yet' + (t.qty ? ', book ' + num(t.qty) + unit(t) : '') + '</span>' : num(t.qty) + unit(t);
  T.shelf = shelf;
  /** The first stock of an item is typed straight into the list. Later corrections go through a count. */
  const editShelf = { name: 'qty', label: 'On the shelf', num: true, next: true, value: t => T.checkState(t) === 'ok' ? t.qty : '', edit: t => T.whole() && T.checkState(t) !== 'ok' && { hint: 'Enter goes to the next item.' }, html: t => T.whole() && T.checkState(t) !== 'ok' ? 'Enter' + (t.qty === C.TBD ? ' ' + tag('tbd', 'TBD') : t.qty ? '<br><span class="bp-muted">Book ' + num(t.qty) + unit(t) + '</span>' : '') : shelf(t) };
  const editNeeded = { name: 'needQty', label: 'Needed', num: true, edit: () => T.whole(), html: needed };

  // ---------------------------------------------------------------- Tools We Have
  const HAVE = { have: t => T.checkState(t) === 'ok' && T.total(t) > 0, none: t => T.checkState(t) === 'ok' && t.qty === 0, list: t => T.checkState(t) === 'list', tbd: t => t.qty === C.TBD, '': () => true };
  const haveRows = skip => coded().filter(t => (skip || HAVE[$('hv-show').value](t)) && fits(t, $('hv-cat').value, $('hv-find').value));
  S.add('have', 'Tools We Have', {
    open: (el, a) => {
      const first = a in HAVE && a ? a : coded().some(HAVE.have) || !coded().length ? 'have' : 'list';
      el.innerHTML = S.tabs(TABS, 'have') + '<div id="hv-tiles"></div>' + card('Tools in the store', '<div id="hv-note"></div>' + S.choice('hv-show', 'Show', [['have', 'In stock'], ['none', 'Nothing on the shelf'], ['list', 'Not entered yet'], ['tbd', 'TBD'], ['', 'All']], first) + S.search('hv-find', 'Search code, name, specification or bin', S.pick('hv-cat', 'Category', categories())) + '<div class="bp-row">' + button('hv-report', 'Open the report') + button('hv-csv', 'Export CSV') + '</div><div id="hv-list"></div>', '', 'have');
      S.redraw('hv-find', 'hv-cat', 'hv-show'); $('hv-csv').onclick = () => T.stockCsv(haveRows()); $('hv-report').onclick = () => S.run('reports:inventory');
    },
    draw: () => {
      const all = coded(), n = k => all.filter(HAVE[k]).length, keep = T.keeps(), some = haveRows(true), left = n('list') + n('tbd');
      S.count('hv-show', Object.fromEntries(['have', 'none', 'list', 'tbd'].map(k => [k, some.filter(HAVE[k]).length])));
      $('hv-tiles').innerHTML = S.tiles([['In stock', num(n('have')), 'of ' + num(all.length) + ' items', 'have:have'], ['Nothing on the shelf', num(n('none')), 'Entered, and 0 left', 'have:none'], ['Out of the store', num(all.filter(t => T.away(t)).length), 'items on loan or on a pass', 'sites'], ['Not entered yet', num(left), left ? 'Enter the real stock' : 'Every item has its stock', 'have:list']]);
      $('hv-note').innerHTML = $('hv-show').value !== 'list' || !n('list') ? '' : '<div class="bp-note warn">Every item starts with stock 0. ' + (T.whole() ? 'Click <b>Enter</b>, type how many lie on the shelf and press Enter. The next item opens by itself. If nothing is there, type 0.' : 'Entering the first stock needs the Full access mode.') + ' Until then the item is not taken as missing. <button type="button" class="bp-link" data-go="verify">Count with a printed sheet</button></div>';
      W.grid($('hv-list'), { table: 'Tools', rows: haveRows(), page: 30, empty: 'No item here.', cols: [{ name: 'itemId', label: 'Item', html: t => T.itemCell(t.itemId) }, editShelf, { name: 'out', label: 'Out', num: true, html: t => T.away(t) ? num(T.away(t)) + unit(t) : '' }, { name: 'total', label: 'In all', num: true, html: t => T.checkState(t) === 'ok' ? '<b>' + num(T.total(t)) + '</b>' + unit(t) : '' }, Object.assign({}, editNeeded), { name: 'bin' }, { name: 'state', label: 'Stock', html: T.checked }],
        actions: t => [['Details', x => S.run('item:' + x.itemId)]].concat(keep ? [['Issue', x => S.run('issue:' + x.itemId)]] : []) });
    }
  });

  // ---------------------------------------------------------------- Tools To Buy
  const chosen = new Set(), KINDS = [['buy', 'To buy'], ['asked', 'Asked for'], ['count', 'Stock not entered'], ['need', 'Need not entered'], ['full', 'Enough'], ['', 'All']];
  const isKind = (t, k) => !k || (k === 'count' ? ['tbd', 'list'].includes(kind(t)) : kind(t) === k), buyRows = all => coded().filter(t => (all || isKind(t, $('tb-show').value)) && fits(t, $('tb-cat').value, $('tb-find').value));
  /** The lowest known rate and what the missing pieces would cost. */
  const cost = T.cost = t => { const low = T.line(t).low, n = need(t); return { rate: low ? low.rate : null, sum: low && n.buy ? K.paise(low.rate * n.buy) : null }; };
  const WHY = T.WHY = { tbd: 'The count is TBD', list: 'Stock not entered yet', need: 'Nobody has entered how many are needed' };
  const reason = t => { const n = need(t), k = kind(t); return k === 'buy' ? tag('warn', n.reason) + (t.buyOrRent === 'Rent' ? ' ' + tag('run', 'Evaluate rent') : '') : k === 'asked' ? tag('run', 'Asked for') : k === 'full' ? tag('ok', 'Enough') : k === 'need' ? tag('warn', 'Enter the need') : T.checked(t); };
  S.add('tobuy', 'Tools To Buy', {
    open: (el, a) => {
      chosen.clear(); el.innerHTML = S.tabs(TABS, 'tobuy'); closed(el);
      el.insertAdjacentHTML('beforeend', '<div id="tb-tiles"></div>' + card('What is missing', '<p class="bp-muted">To buy = needed, less what the store owns, less what is asked for already. Tools on loan count as owned. An item without an entered stock is not worked out: the 0 it starts with is not a shortage, and TBD is never taken as 0.</p>' + S.choice('tb-show', 'Show', KINDS, a && KINDS.some(k => k[0] === a) ? a : 'buy') + S.search('tb-find', 'Search code, name, specification or bin', S.pick('tb-cat', 'Category', categories())) +
        '<div class="bp-row">' + (T.may('Purchase_Requirements') ? button('tb-ask', 'Make purchase requirements', '') + button('tb-job', 'Ask for a job') : '') + (T.whole() ? button('tb-fill', 'Fill needed from the list') : '') + button('tb-report', 'Open the report') + button('tb-csv', 'Export CSV') + '<span class="bp-muted" id="tb-n"></span></div><div id="tb-list"></div>', '', 'tobuy'));
      S.redraw('tb-find', 'tb-cat', 'tb-show'); $('tb-report').onclick = () => S.run('reports:purchase');
      $('tb-csv').onclick = () => W.csv('Tools_to_buy', [['Item ID', t => t.itemId], ['Category', t => t.category], ['Item', t => t.name], ['Specification', t => t.spec], ['Unit', t => t.uom], ['Needed', t => t.needQty], ['Owned', t => T.checkState(t) === 'list' ? 'Not entered yet' : need(t).have], ['Asked for', t => need(t).asked], ['To buy', t => need(t).buy === null ? '' : need(t).buy], ['Reason', t => need(t).reason || WHY[kind(t)] || ''], ['Lowest rate', t => cost(t).rate === null ? '' : cost(t).rate], ['Estimated cost', t => cost(t).sum === null ? '' : cost(t).sum]], buyRows());
      if ($('tb-ask')) { $('tb-ask').onclick = () => { const l = (chosen.size ? coded().filter(t => chosen.has(t.recordId)) : buyRows()).filter(t => kind(t) === 'buy'); if (l.length) ask(l); else U.toast('No item here has something to buy.'); }; $('tb-job').onclick = forJob; }
      if ($('tb-fill')) $('tb-fill').onclick = () => W.ask('Fill needed from the list', 'Items without a needed quantity get the quantity of the first catalogue file. What is entered already stays, TBD stays TBD, and the stock is not touched.', 'Fill them in', async () => { const r = await S.direct('fillNeeded', {}); return r.changed ? r.changed + ' items now have a needed quantity.' : 'Every item of the list has its needed quantity already.'; }, { noReason: true, calm: true });
    },
    draw: () => {
      const all = coded(), of = k => all.filter(t => isKind(t, k)), buy = of('buy'), sums = buy.map(t => cost(t).sum), some = buyRows(true), can = T.may('Purchase_Requirements');
      S.count('tb-show', Object.fromEntries(KINDS.filter(k => k[0]).map(k => [k[0], some.filter(t => isKind(t, k[0])).length])));
      $('tb-tiles').innerHTML = S.tiles([['Items to buy', num(buy.length), num(buy.filter(t => need(t).reason === 'Zero stock').length) + ' with nothing on the shelf', 'tobuy:buy'], ['Estimated cost', sums.length && sums.every(x => x === null) ? 'No rate yet' : rupees(K.paise(sums.reduce((n, x) => n + (x || 0), 0))), (sums.includes(null) ? S.plural(sums.filter(x => x === null).length, 'item') + ' without a rate. ' : '') + 'Without GST'], ['Stock not entered', num(of('count').length), 'Not known until you enter the stock', 'have:list'], ['Need not entered', num(of('need').length), 'Enter how many the site needs', 'tobuy:need']]);
      const said = () => { if ($('tb-n')) $('tb-n').textContent = !can ? '' : chosen.size ? chosen.size + ' ticked' : 'The steps use this list, or the items that you tick.'; }; said();
      W.grid($('tb-list'), { table: 'Tools', rows: buyRows(), pick: can ? chosen : null, picked: said, page: 30, empty: 'No item here.', cols: [{ name: 'itemId', label: 'Item', html: t => T.itemCell(t.itemId) }, Object.assign({}, editNeeded), { name: 'have', label: 'Owned', num: true, html: t => T.checkState(t) === 'ok' ? num(need(t).have) + unit(t) + (T.away(t) ? '<br><span class="bp-muted">' + num(T.away(t)) + ' out</span>' : '') : shelf(t) }, { name: 'asked', label: 'Asked for', num: true, html: t => need(t).asked ? num(need(t).asked) : '' }, { name: 'buy', label: 'To buy', num: true, html: t => need(t).buy === null ? '' : '<b>' + num(need(t).buy) + '</b>' + unit(t) }, { name: 'reason', label: 'Why', html: reason }, { name: 'cost', label: 'Estimated cost', num: true, html: t => cost(t).sum === null ? '' : rupees(cost(t).sum) + '<br><span class="bp-muted">at ' + rupees(cost(t).rate) + '</span>' }] });
    }
  });
  /** Makes a requirement for each of these items in one step. The server checks every quantity against the stock of that moment. */
  function ask(list) {
    const code = X.uid();                                             // a second press sends the same request, so that nothing is asked for twice
    U.openWindow('Make purchase requirements', '<form><p>' + S.plural(list.length, 'item') + '. You can lower a quantity. 0 leaves the item out.</p><div class="st-ask">' + list.map((t, i) => '<label for="ak-' + i + '"><span><b>' + esc(t.name) + '</b><br><span class="bp-num">' + esc(t.itemId) + '</span></span><input id="ak-' + i + '" inputmode="decimal" autocomplete="off" value="' + esc(need(t).buy) + '"><span>' + esc(t.uom) + '</span></label>').join('') + '</div><div class="bp-two">' + W.input('Purchase_Requirements', 'neededBy', { id: 'ak-by' }) + W.input('Purchase_Requirements', 'note', { id: 'ak-note' }) + '</div><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Make the requirements</button></form>', box => {
      const f = box.querySelector('form'); U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        const items = list.map((t, i) => { const v = C.clean({ type: 'n' }, $('ak-' + i).value); if (v === '' || v < 0) throw X.fail('BAD_INPUT', 'Enter a number for ' + t.itemId + ', or 0.'); return [t.itemId, v]; }).filter(x => x[1]); if (!items.length) throw X.fail('BAD_INPUT', 'Enter at least one quantity.');
        let r; try { r = await S.direct('askPurchase', { code: code, items: items, neededBy: U.val('ak-by'), note: U.val('ak-note') }); } catch (e) { throw e.code === 'OFFLINE' ? X.fail('OFFLINE', S.problem(e)) : e; }
        U.closeWindow(true); chosen.clear(); U.toast(S.plural(r.made, 'requirement') + ' made.' + (r.refused.length ? ' ' + r.refused.length + ' not accepted: ' + r.refused[0].error : '')); if (r.made) S.run('needs'); else S.draw();
      });
    });
  }
  /** One item that a job needs on top of the stock. The reason must be written. */
  function forJob() {
    U.openWindow('Ask for a job', '<form><p>For an item that a job needs on top of the normal stock. Write for which job.</p>' + T.itemList() + T.choose('jb-item', 'Item', 'all-items') + '<div class="bp-two">' + W.input('Purchase_Requirements', 'qty', { id: 'jb-qty' }) + W.input('Purchase_Requirements', 'neededBy', { id: 'jb-by' }) + '</div>' + W.input('Purchase_Requirements', 'note', { id: 'jb-note', label: 'For which job', required: true }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Make the requirement</button></form>', box => {
      const f = box.querySelector('form'); $('jb-item').oninput = () => { const t = T.typedItem('jb-item'); $('jb-item-i').innerHTML = t ? '<b>' + esc(t.name) + '</b>, ' + (t.qty === C.TBD ? 'TBD' : num(t.qty) + unit(t) + ' in the list') : ''; };
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => { W.mark(f); const t = T.needItem('jb-item'), v = W.read(f, 'Purchase_Requirements', ['qty', 'neededBy', 'note']); try { const a = await W.send([['Purchase_Requirements', 'create', Object.assign(v, { itemId: t.itemId, date: T.today(), reason: 'Job need' })]]); U.closeWindow(true); U.toast(U.outcome(a[0], 'The requirement')); } catch (e) { W.mark(f, e.fields); throw e; } });
    });
  }

  // ---------------------------------------------------------------- Stock Verification: every item, entered or not. A count is the same record as on Stock Reconciliation.
  const isWaiting = t => !!T.counting.drafts()[t.itemId], CHECK = { left: t => T.checkState(t) !== 'ok' && !isWaiting(t), wait: isWaiting, ok: t => T.checkState(t) === 'ok' && !isWaiting(t), '': () => true };
  const checkRows = all => coded().filter(t => (all || CHECK[$('vf-show').value](t)) && fits(t, $('vf-cat').value, $('vf-find').value));
  S.add('verify', 'Stock Verification', {
    open: (el, a) => {
      el.innerHTML = S.tabs(TABS, 'verify') + '<div id="vf-tiles"></div>' + card('Is the tool really on the shelf?', '<ol class="st-steps"><li>Choose a category and print the sheet.</li><li>Count the shelf. Leave out what is on loan.</li><li>Click <b>Counted</b> and type the number. Nothing there is 0.</li><li>Approve it here or on Stock Reconciliation. Only then the stock changes.</li></ol>' + S.choice('vf-show', 'Show', [['left', 'To count'], ['wait', 'To approve'], ['ok', 'Counted'], ['', 'All']], a in CHECK && a ? a : 'left') + S.search('vf-find', 'Search code, name, specification or bin', S.pick('vf-cat', 'Category', categories())) + '<div class="bp-row">' + button('vf-print', 'Print the count sheet') + button('vf-report', 'Open the report') + (T.whole() ? button('vf-all', 'Approve all without a difference') : '') + '</div><div id="vf-list"></div>', '', 'verify');
      S.redraw('vf-find', 'vf-cat', 'vf-show'); $('vf-print').onclick = () => P.show(T.countPaper($('vf-cat').value || 'All categories', checkRows())); $('vf-report').onclick = () => S.run('reports:condition'); if ($('vf-all')) S.act('vf-all', T.counting.approveSame);
    },
    draw: () => {
      const all = coded(), n = k => all.filter(CHECK[k]).length, some = checkRows(true); S.count('vf-show', Object.fromEntries(['left', 'wait', 'ok'].map(k => [k, some.filter(CHECK[k]).length])));
      $('vf-tiles').innerHTML = S.tiles([['Counted', num(n('ok')), 'of ' + num(all.length) + ' items', 'verify:ok'], ['To count', num(n('left')), num(all.filter(t => t.qty === C.TBD).length) + ' of them TBD', 'verify:left'], ['To approve', num(n('wait')), n('wait') ? 'The stock has not changed yet' : 'None', 'verify:wait']]);
      W.grid($('vf-list'), { table: 'Tools', rows: checkRows(), page: 50, empty: 'No item here.', cols: [{ name: 'itemId', label: 'Item', html: t => T.itemCell(t.itemId) }, { name: 'bin' }, { name: 'qty', label: 'In the book', num: true, html: shelf }, T.counting.column(() => 'Stock verification'), { name: 'difference', label: 'Difference', num: true, html: T.counting.difference }, { name: 'state', label: 'State', html: t => isWaiting(t) ? tag('warn', 'To approve') : T.checked(t) }], actions: T.counting.steps });
    }
  });

  // ---------------------------------------------------------------- Purchase Requirements
  const STEP = T.STEP = { Open: ['warn', 'Open'], Enquiry: ['run', 'Vendors asked'], Ordered: ['run', 'Ordered'], 'Part received': ['run', 'Part received'], Received: ['done', 'Received'] }, open = r => K.ASKED.includes(r.status), ticked = new Set();
  const all = () => S.newest(live('Purchase_Requirements'), 'requirementId'), SHOW = { open: open, todo: r => r.status === 'Open', Enquiry: r => r.status === 'Enquiry', way: r => r.status === 'Ordered' || r.status === 'Part received', Received: r => r.status === 'Received', '': () => true };
  const needRows = every => all().filter(r => (every || SHOW[$('nd-show').value](r)) && W.matches($('nd-find').value, r.requirementId, r.itemId, (T.item(r.itemId) || {}).name, r.reason, r.note, r.rfqId));
  const late = r => open(r) && r.neededBy && r.neededBy < T.today();
  /** What the vendors are asked for: each item once, with all that is still to come. */
  const toAsk = list => Object.entries(K.asked(list)).map(([id, n]) => [T.item(id), n]).filter(x => x[0]);
  function change(r) {
    W.record({ table: 'Purchase_Requirements', rec: r, title: r.requirementId, what: 'The requirement', options: { qty: { hint: r.received ? num(r.received) + ' have arrived already.' : r.status === 'Open' ? '' : 'The vendors are asked already. You can only lower it.' } }, groups: [[(T.item(r.itemId) || {}).name || r.itemId, ['qty', 'neededBy', 'note']]] });
  }
  S.add('needs', 'Purchase Requirements', {
    open: (el, a) => {
      ticked.clear(); el.innerHTML = S.tabs(TABS, 'needs'); closed(el);
      el.insertAdjacentHTML('beforeend', '<div id="nd-tiles"></div>' + card('Purchase requirements', '<p class="bp-muted">Store works out the quantity. The state changes by itself: ' + (R.purchaseOpen ? 'the Purchase Portal asks vendors and sends the order, and Store accepts the goods from the Gate.' : 'a request to vendors, a quote marked as ordered, and goods that Store accepts from the Gate.') + '</p>' + S.choice('nd-show', 'Show', [['open', 'Running'], ['todo', 'Not asked yet'], ['Enquiry', 'Vendors asked'], ['way', 'Ordered'], ['Received', 'Received'], ['', 'All']], a in SHOW && a ? a : 'open') + S.search('nd-find', 'Search number, item or note') + '<div class="bp-row">' + (T.may('Rfqs') ? button('nd-rfq', 'Ask vendors for quotes', '') : '') + (T.may('Purchase_Requirements') ? button('nd-job', 'Ask for a job') : '') + button('nd-report', 'Open the report') + button('nd-csv', 'Export CSV') + '</div><div id="nd-list"></div>', '', 'needs'));
      S.redraw('nd-find', 'nd-show'); $('nd-report').onclick = () => S.run('reports:procurement'); if ($('nd-job')) $('nd-job').onclick = forJob;
      $('nd-csv').onclick = () => W.csv('Purchase_requirements', [['Requirement', r => r.requirementId], ['Date', r => r.date], ['Item ID', r => r.itemId], ['Item', r => (T.item(r.itemId) || {}).name || ''], ['Quantity to buy', r => r.qty], ['Unit', r => r.uom], ['Received', r => r.received || 0], ['Still to come', r => K.toCome(r)], ['Reason', r => r.reason], ['Needed by', r => r.neededBy], ['Status', r => r.status], ['Request to vendors', r => r.rfqId], ['Note', r => r.note]], needRows());
      if ($('nd-rfq')) $('nd-rfq').onclick = () => { const l = toAsk(ticked.size ? all().filter(r => ticked.has(r.recordId) && open(r)) : needRows().filter(SHOW.todo)); if (l.length) T.request(l); else U.toast('No requirement here still waits for a request to vendors. Tick one to ask again.'); };
    },
    draw: () => {
      const every = all(), n = k => every.filter(SHOW[k]).length, some = needRows(true), store = T.may('Purchase_Requirements'), buyer = T.may('Rfqs'), over = every.filter(late).length;
      S.count('nd-show', Object.fromEntries(['open', 'todo', 'Enquiry', 'way', 'Received'].map(k => [k, some.filter(SHOW[k]).length])));
      $('nd-tiles').innerHTML = S.tiles([['Not asked yet', num(n('todo')), 'Vendors do not know yet', 'needs:todo'], ['Vendors asked', num(n('Enquiry')), 'Waiting for quotes', 'needs:Enquiry'], ['Ordered', num(n('way')), 'Waiting for the goods', 'needs:way'], ['Past the date', num(over), over ? 'Needed by a day that has passed' : 'None']]);
      W.grid($('nd-list'), { table: 'Purchase_Requirements', rows: needRows(), pick: buyer ? ticked : null, page: 30, empty: 'No requirement here. Make one on Tools To Buy.', cols: [{ name: 'requirementId', label: 'Requirement', html: r => '<span class="bp-num">' + esc(r.requirementId || 'No number yet') + '</span><br><span class="bp-muted">' + esc(P.dmy(r.date)) + '</span>' }, { name: 'itemId', label: 'Item', html: r => T.itemCell(r.itemId) }, { name: 'qty', label: 'To buy', num: true, edit: r => store && r.status === 'Open', html: r => '<b>' + num(r.qty) + '</b> ' + esc(r.uom) }, { name: 'received', label: 'Arrived', num: true, html: r => r.received ? num(r.received) + ' of ' + num(r.qty) : '' }, { name: 'reason', html: r => esc(r.reason) + (r.note ? '<br><span class="bp-muted">' + esc(r.note) + '</span>' : '') }, { name: 'neededBy', edit: r => store && open(r), html: r => !r.neededBy ? '' : late(r) ? tag('bad', 'Late, ' + P.dmy(r.neededBy)) : esc(P.dmy(r.neededBy)) }, { name: 'status', label: 'State', html: r => tag(...(STEP[r.status] || ['done', r.status])) + (r.rfqId ? '<br><span class="bp-num">' + esc(r.rfqId) + '</span>' : '') }],
        actions: r => !r.requirementId ? [] : (store && open(r) ? [['Edit', change]] : []).concat(buyer && ['Open', 'Enquiry'].includes(r.status) ? [['Quotes', x => S.run('quotes:' + x.itemId)]] : [], store && open(r) && !r.received ? [['Cancel', x => W.cancel('Purchase_Requirements', x, 'The item is counted as missing again. Vendors that were asked must be told by you.')]] : [], [['History', x => W.history('Purchase_Requirements', x)]]) });
    }
  });
  T.TOOL_TABS = TABS;
})(self);
