/* BALSONS v2027 Store Portal: quotes of three vendors, requests for quotation, hire and the reorder list. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, T = B.store, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK;
  const esc = B.paper.esc, $ = U.$, tag = W.tag, live = S.live, card = S.card, button = S.button, num = S.num, rupees = n => n === null || n === undefined || n === '' ? '' : '\u20b9 ' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const TABS = [['Quotes', 'quotes'], ['Requests sent', 'rfqs'], ['Rent or buy', 'rentals'], ['Reorder list', 'reorder']], VENDORS = [0, 1, 2], letter = i => 'ABC'[i];
  const note = el => { if (!T.may('Quotes')) el.insertAdjacentHTML('beforeend', '<div class="bp-note">' + (R.purchaseOpen ? 'The Purchase Portal asks the vendors and compares the quotes now. You can look at everything here.' : 'You can look at this screen. Changes need the Full access or the Procurement mode.') + '</div>'); };

  // ---------------------------------------------------------------- Quotes. The lowest rate is found by the page and marked.
  const chosen = new Set(), quoteOf = t => T.now().quote[t.itemId], line = t => K.quoteLine(t, quoteOf(t), T.now().out), rates = t => VENDORS.map(i => Object.assign({ name: '', rate: '', date: '' }, ((quoteOf(t) || {}).vendorRates || [])[i]));
  /** Changes one part of the quote of an item. The first change makes the quote. */
  const save = (t, data) => { const q = quoteOf(t); return [q ? ['Quotes', 'update', data, { recordId: q.recordId }] : ['Quotes', 'create', Object.assign({ itemId: t.itemId, gst: K.GST }, data)]]; };
  const vendorEntry = i => (t, v) => save(t, { vendorRates: rates(t).map((x, k) => k !== i ? x : { name: x.name || 'Vendor ' + letter(i), rate: v, date: v === '' ? '' : T.today() }) });
  const quoteRows = () => { const s = $('q-show').value, c = $('q-cat').value; return T.active().filter(t => t.itemId && (!c || t.category === c) && (s !== 'rate' || (line(t).low || {}).vendor >= 0) && (s !== 'none' || !line(t).low) && (s !== 'Buy' && s !== 'Rent' || t.buyOrRent === s) && (s !== 'low' || C.lowStock(t)) && W.matches($('q-find').value, t.itemId, t.name, t.spec, t.hsn, rates(t).map(r => r.name).join(' '))); };
  S.add('quotes', 'Quotes', {
    open: (el, a) => {
      chosen.clear(); el.innerHTML = S.tabs(TABS, 'quotes'); note(el);
      el.insertAdjacentHTML('beforeend', '<div id="q-sum"></div>' + card('Compare three vendors', S.search('q-find', 'Search item, HSN or vendor', S.pick('q-show', 'Show', [['', 'All items'], ['Buy', 'Buy'], ['Rent', 'Evaluate rent'], ['low', 'At or below the reorder level'], ['rate', 'With a vendor rate'], ['none', 'Without any rate']]) + S.pick('q-cat', 'Category', [['', 'All']].concat(T.CATS))) + '<div class="bp-row">' + (T.may('Rfqs') ? button('q-rfq', 'Ask vendors for quotes', '') : '') + button('q-csv', 'Export CSV') + '<span class="bp-muted" id="q-n"></span></div><div id="q-list" class="st-quotes"></div>', '', 'quotes'));
      if (a) $('q-find').value = a; S.redraw('q-find', 'q-show', 'q-cat'); $('q-csv').onclick = () => T.stockCsv(quoteRows());
      if ($('q-rfq')) $('q-rfq').onclick = () => { const l = T.active().filter(t => chosen.has(t.recordId)); if (l.length) request(l.map(t => [t, line(t).qty])); else U.toast('Tick the items first.'); };
    },
    draw: () => {
      const rows = quoteRows(), sum = K.quoteTotals(rows.map(line)), can = T.may('Quotes'), said = () => { $('q-n').textContent = chosen.size ? chosen.size + ' items are ticked.' : T.may('Rfqs') ? 'Tick items to ask vendors for quotes.' : ''; };
      $('q-sum').innerHTML = S.tiles([['Subtotal at the lowest rates', rupees(sum.amount), num(rows.length - sum.tbd - sum.noRate) + ' of ' + num(rows.length) + ' items have a rate'], ['GST', rupees(sum.tax), 'By the percentage of each item'], ['Landed total', rupees(sum.landed), 'With GST'], ['Left out', num(sum.tbd + sum.noRate), sum.tbd + ' with the quantity TBD, ' + sum.noRate + ' without a rate']]); said();
      W.grid($('q-list'), { table: 'Tools', rows: rows, pick: T.may('Rfqs') ? chosen : null, picked: said, page: 25, empty: 'No item here.', cols: [{ name: 'itemId', label: 'Item', html: t => T.itemCell(t.itemId) }, { name: 'hsn', edit: T.may('Tools') }, { name: 'qty', table: 'Quotes', label: 'Quantity', num: true, value: t => line(t).qty, edit: t => can && t.qty !== C.TBD, html: t => { const q = line(t).qty; return q === C.TBD ? tag('tbd', 'TBD') : num(q) + ' ' + esc(t.uom); }, entries: (t, v) => save(t, { qty: v }) }]
        .concat(VENDORS.map(i => ({ name: 'unitPrice', label: 'Vendor ' + letter(i), num: true, value: t => rates(t)[i].rate, edit: can, html: t => { const x = rates(t)[i], low = line(t).low; return x.rate === '' ? '' : '<span class="' + (low && low.vendor === i ? 'st-low' : '') + '">' + rupees(x.rate) + '</span>' + (x.name && x.name !== 'Vendor ' + letter(i) ? '<br><span class="bp-muted">' + esc(x.name) + '</span>' : ''); }, entries: vendorEntry(i) })))
        .concat([{ name: 'unitPrice', label: 'Lowest rate', num: true, html: t => { const l = line(t).low; return l ? '<b>' + rupees(l.rate) + '</b><br><span class="bp-muted">' + (l.vendor < 0 ? 'Unit price' : 'Vendor ' + letter(l.vendor)) + '</span>' : ''; } }, { name: 'gst', table: 'Quotes', num: true, value: t => line(t).gst, edit: can, html: t => line(t).gst + ' %', entries: (t, v) => save(t, { gst: v }) }, { name: 'landed', label: 'Landed, with GST', num: true, html: t => { const l = line(t); return l.qty === C.TBD ? tag('tbd', 'TBD') : rupees(l.landed); } }]),
        actions: t => can ? [['Quote', quoteWindow]].concat(quoteOf(t) && quoteOf(t).quoteId ? [['Ordered', x => W.ask('Mark as ordered', 'The quote of ' + x.itemId + ' is closed. A new quote can start after this.', 'Mark as ordered', async () => U.outcome((await W.send(save(x, { status: 'Ordered' })))[0], 'The quote'), { noReason: true, calm: true })]] : []) : [] });
    }
  });
  function quoteWindow(t) {
    const was = rates(t), l = line(t);
    U.openWindow('Quote for ' + t.itemId, '<form><p><b>' + esc(t.name) + '</b><br><span class="bp-muted">' + esc(t.spec) + '</span></p>' + VENDORS.map(i => '<fieldset><legend>Vendor ' + letter(i) + '</legend><div class="ad-fields"><div class="bp-field"><label for="v-n' + i + '">Name</label><input id="v-n' + i + '" maxlength="80" autocomplete="off" value="' + esc(was[i].name) + '"></div><div class="bp-field"><label for="v-r' + i + '">Rate (\u20b9)</label><input id="v-r' + i + '" inputmode="decimal" autocomplete="off" value="' + esc(was[i].rate) + '"></div><div class="bp-field"><label for="v-d' + i + '">Date of the quote</label><input type="date" id="v-d' + i + '" value="' + esc(was[i].date) + '"></div></div></fieldset>').join('') + '<div class="bp-two">' + W.input('Quotes', 'qty', { id: 'v-qty', value: l.qty === C.TBD ? '' : l.qty, hint: l.qty === C.TBD ? 'TBD: confirm the count first. No amount is shown until then.' : '' }) + W.input('Quotes', 'gst', { id: 'v-gst', value: l.gst }) + '</div><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save the quote</button></form>', box => {
      const f = box.querySelector('form'); U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        const v = W.read(f, 'Quotes', ['qty', 'gst']); if (l.qty === C.TBD) delete v.qty; v.vendorRates = VENDORS.map(i => ({ name: U.val('v-n' + i), rate: C.clean({ type: 'm' }, U.val('v-r' + i)), date: U.val('v-d' + i) }));
        const a = await W.send(save(t, v)); U.closeWindow(true); U.toast(U.outcome(a[0], 'The quote'));
      });
    });
  }

  // ---------------------------------------------------------------- Requests for quotation
  /** list: [[item, quantity]] */
  function request(list) {
    U.openWindow('Ask vendors for quotes', '<form><p>' + list.length + ' item' + (list.length === 1 ? '' : 's') + ' go into the request.</p><ul class="bp-list hr-short">' + list.map(x => '<li><b>' + esc(x[0].itemId) + '</b> ' + esc(x[0].name) + ': ' + esc(x[1] === C.TBD ? 'TBD' : num(x[1]) + ' ' + x[0].uom) + '</li>').join('') + '</ul>' + W.input('Rfqs', 'vendor', { id: 'rq-to', list: S.names('Rfqs', 'vendor'), hint: 'Leave it empty for one paper that goes to several vendors.' }) + W.input('Rfqs', 'note', { id: 'rq-note' }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save and print</button></form>', box => {
      const f = box.querySelector('form'); U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        const v = Object.assign(W.read(f, 'Rfqs', ['vendor', 'note']), { date: T.today(), lines: list.map(x => { const l = line(x[0]); return [x[0].itemId, x[1], x[0].uom, x[0].hsn || '', l.low ? l.low.rate : '', l.gst]; }) }), code = X.uid(), a = await W.send([['Rfqs', 'create', v, { code: code }]]);
        U.closeWindow(true); chosen.clear(); U.toast(U.outcome(a[0], 'The request')); P.show(T.rfqPaper(live('Rfqs').find(r => r.recordId === code) || v, false)); S.draw();
      });
    });
  }
  S.add('rfqs', 'Requests sent', {
    open: el => { el.innerHTML = S.tabs(TABS, 'rfqs'); note(el); el.insertAdjacentHTML('beforeend', card('Requests for quotation', '<p class="bp-muted">The copy for a vendor holds no rate. The copy for us holds the lowest rates of that day.</p><div id="rq-list"></div>', '', 'quotes')); },
    draw: () => W.grid($('rq-list'), { table: 'Rfqs', rows: S.newest(live('Rfqs'), 'date'), page: 20, empty: 'No request was made yet.' + (T.may('Rfqs') ? ' Tick items on Quotes to make one.' : ''), cols: [{ name: 'rfqId' }, { name: 'date' }, { name: 'vendor', html: r => esc(r.vendor || 'Several vendors') }, { name: 'lines', label: 'Items', num: true, html: r => num(r.lines.length) }, { name: 'note' }], actions: r => [['For the vendor', x => P.show(T.rfqPaper(x, false))], ['For us', x => P.show(T.rfqPaper(x, true))]].concat(T.may('Rfqs') && r.rfqId ? [['Cancel', x => W.cancel('Rfqs', x)]] : []) })
  });

  // ---------------------------------------------------------------- Rent or buy
  const percent = () => ((X.me() || {}).config || {}).rentPercent || K.RENT_PERCENT, hireOf = t => T.now().hire[t.itemId];
  const sum = (t, r) => K.hire(r || {}, (K.lowest(quoteOf(t), t) || {}).rate, percent(), T.today());
  const hired = (t, data) => { const r = hireOf(t); return [r ? ['Rentals', 'update', data, { recordId: r.recordId }] : ['Rentals', 'create', Object.assign({ itemId: t.itemId, qty: 1 }, data)]]; };
  S.add('rentals', 'Rent or buy', {
    open: el => {
      el.innerHTML = S.tabs(TABS, 'rentals'); note(el);
      el.insertAdjacentHTML('beforeend', '<div id="rn-sum"></div>' + card('Items on rent', '<p class="bp-muted">Click a rate, a date or a quantity to change it. From ' + percent() + ' % of the purchase price the advice is to buy. Admin can change this level.</p>' + (T.may('Rentals') ? '<form id="rn-add" class="st-add">' + T.itemList(T.active()) + T.choose('rn-item', 'Another item to compare', 'all-items') + '<button class="bp-btn soft" type="submit">Add</button><div class="bp-msg" role="alert"></div></form>' : '') + '<div id="rn-list"></div>', '', 'rentals') + card('Ended hires', '<div id="rn-old"></div>'));
      if ($('rn-add')) W.form($('rn-add'), { what: 'The hire', build: () => { const t = T.needItem('rn-item'); if (hireOf(t)) throw X.fail('BAD_INPUT', t.itemId + ' is already in the list.'); return hired(t, { hireStart: T.today() }); } });
    },
    draw: () => {
      const can = T.may('Rentals'), rows = T.active().filter(t => t.itemId && (t.buyOrRent === 'Rent' || hireOf(t))), sums = rows.map(t => sum(t, hireOf(t))), buy = sums.filter(x => x.advice === 'BUY NOW').length, col = (name, more) => Object.assign({ name: name, table: 'Rentals', value: t => (hireOf(t) || {})[name] === undefined ? '' : hireOf(t)[name], edit: can, entries: (t, v) => hired(t, { [name]: v }) }, more);
      $('rn-sum').innerHTML = S.tiles([['Hire cost to date', rupees(K.paise(sums.reduce((n, x) => n + x.cost, 0))), sums.filter(x => x.days).length + ' running'], ['Better to buy', num(buy), buy ? 'The hire reached ' + percent() + ' % of the price' : 'None'], ['Items to evaluate', num(rows.length), 'Marked Evaluate rent, or on hire']]);
      W.grid($('rn-list'), { table: 'Tools', rows: rows, page: 30, empty: 'No item is marked Evaluate rent.', cols: [{ name: 'itemId', label: 'Item', html: t => T.itemCell(t.itemId) }, col('hireRate', { label: 'Rate for a day (\u20b9)', num: true, html: t => { const r = hireOf(t); return r && r.hireRate !== undefined && r.hireRate !== '' ? rupees(r.hireRate) : ''; } }), col('qty', { label: 'Units', num: true }), col('hireStart', { label: 'Hired from' }), { name: 'days', label: 'Days', num: true, html: t => hireOf(t) ? num(sum(t, hireOf(t)).days) : '' }, { name: 'cost', label: 'Hire cost', num: true, html: t => hireOf(t) ? rupees(sum(t, hireOf(t)).cost) : '' }, { name: 'buy', label: 'Price to buy', num: true, html: t => rupees(sum(t, hireOf(t)).buy) }, { name: 'advice', label: 'Advice', html: t => { const x = sum(t, hireOf(t)); return !hireOf(t) || !x.cost ? '' : x.share === null ? '<span class="bp-muted">Enter a price or a quote</span>' : tag(x.advice === 'BUY NOW' ? 'bad' : 'ok', x.advice === 'BUY NOW' ? 'Buy now' : 'Rent is fine') + '<br><span class="bp-muted">' + Math.round(x.share) + ' % of the price</span>'; } }],
        actions: t => can && hireOf(t) && hireOf(t).rentalId ? [['End the hire', end], ['Cancel', x => W.cancel('Rentals', hireOf(x), 'Use this only for a hire entered by mistake.')]] : [] });
      W.grid($('rn-old'), { table: 'Rentals', rows: S.newest(live('Rentals').filter(r => r.status === 'Ended'), 'hireEnd'), page: 10, empty: 'No hire has ended.', cols: [{ name: 'rentalId' }, { name: 'itemId', label: 'Item', html: r => T.itemCell(r.itemId) }, { name: 'hireStart' }, { name: 'hireEnd' }, { name: 'days', label: 'Days', num: true, html: r => num(K.hire(r, null, percent(), T.today()).days) }, { name: 'cost', label: 'Hire cost', num: true, html: r => rupees(K.hire(r, null, percent(), T.today()).cost) }] });
    }
  });
  function end(t) {
    const r = hireOf(t); U.openWindow('End the hire of ' + t.itemId, '<form>' + W.input('Rentals', 'hireEnd', { id: 're-end', value: T.today(), required: true, label: 'Last day of the hire' }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">End the hire</button></form>', box => {
      const f = box.querySelector('form'); U.onSubmit(f, f.querySelector('.bp-msg'), async () => { const d = U.val('re-end'); if (r.hireStart && d < r.hireStart) throw X.fail('BAD_INPUT', 'The last day cannot be before the first day.'); const a = await W.send([['Rentals', 'update', { status: 'Ended', hireEnd: d }, { recordId: r.recordId }]]); U.closeWindow(true); U.toast(U.outcome(a[0], 'The hire')); });
    });
  }

  Object.assign(T, { request: request, line: line, rupees: rupees });

  // ---------------------------------------------------------------- Reorder list
  const low = () => T.active().filter(C.lowStock);
  S.add('reorder', 'Reorder list', {
    open: el => {
      el.innerHTML = S.tabs(TABS, 'reorder') + card('Items at or below their reorder level', '<p class="bp-muted">The suggested order brings the stock to twice its level. An item with the quantity TBD is not here, because nobody knows its stock.</p><div class="bp-row">' + button('ro-print', 'Print') + button('ro-csv', 'Export CSV') + (T.may('Rfqs') ? button('ro-rfq', 'Ask vendors for quotes', '') : '') + '</div><div id="ro-list"></div>', '', 'reorder');
      $('ro-print').onclick = () => P.show(T.reorderPaper(low())); $('ro-csv').onclick = () => W.csv('Reorder_list', [['Item ID', t => t.itemId], ['Item', t => t.name], ['Specification', t => t.spec], ['Unit', t => t.uom], ['In store', t => t.qty], ['Reorder level', t => t.minPar], ['Suggested order', t => K.toOrder(t)], ['Lowest rate', t => (line(t).low || {}).rate || '']], low());
      if ($('ro-rfq')) $('ro-rfq').onclick = () => { const l = low().map(t => [t, K.toOrder(t)]); if (l.length) request(l); else U.toast('No item needs an order.'); };
    },
    draw: () => W.grid($('ro-list'), { table: 'Tools', rows: low(), page: 40, empty: 'Every item is above its level.', cols: [{ name: 'itemId', label: 'Item', html: t => T.itemCell(t.itemId) }, { name: 'qty', label: 'In store', num: true, html: T.count }, { name: 'minPar', num: true, edit: T.may('Tools') && T.mode() !== 'Procurement' }, { name: 'order', label: 'Suggested order', num: true, html: t => '<b>' + num(K.toOrder(t)) + '</b> ' + esc(t.uom) }, { name: 'rate', label: 'Lowest rate', num: true, html: t => rupees((line(t).low || {}).rate) }] })
  });
})(self);
