/* BALSONS v2027 Purchase Portal: goods and services outside the Store list, and what the site needs of them. They are bought in the same way as the tools and never get a stock. */
(function (root) {
  'use strict';
  const B = root.BALSONS, C = root.BALSONS_CHECKS, X = B.session, U = B.ui, W = B.work, P = B.docs, S = B.shell, O = B.orders, T = B.buy, D = root.BALSONS_DICTIONARY, K = root.BALSONS_STOCK, Q = root.BALSONS_PURCHASE;
  const esc = B.paper.esc, $ = U.$, tag = W.tag, card = S.card, button = S.button, num = S.num, rupees = T.rupees, now = T.now;
  const LONG = { NOS: 'number', EA: 'each', PKT: 'packet', PCS: 'pieces', MTR: 'metre', L: 'litre', LTR: 'litre', CUM: 'cubic metre', CFT: 'cubic feet', SQM: 'square metre', RFT: 'running feet' }, UNITS = [['', 'Choose the unit']].concat(D.BUY_UNITS.map(u => [u, u + (LONG[u] ? ', ' + LONG[u] : '')]));
  const CATEGORIES = [['', 'Choose the category']].concat(D.BUY_CATEGORIES.map(c => [c, (Q.isService(c) ? 'Service: ' : '') + c]));
  const OPTIONS = { category: { options: CATEGORIES, required: true }, uom: { options: UNITS, required: true }, spec: { hint: 'Size, grade or make. It is printed on the order.' }, hsn: { label: 'HSN or SAC', hint: 'SAC is the number for a service. You can leave it empty.' }, name: { hint: 'For example Cement, Safety shoes, Diesel, Water tanker.' } };

  // ---------------------------------------------------------------- One item
  /** done(answer): called when a new item was saved. data: what is known of it already. */
  function editItem(t, done, data) {
    W.record({ table: 'Buy_Items', rec: t, data: data || {}, title: t ? t.name : 'Add goods or a service', what: 'The item', done: done, options: OPTIONS, groups: [['Item', ['name', 'category', 'uom', 'spec', 'hsn']], ['More', ['note']]] });
  }
  /** The last time an order for this item went out: [line, order] */
  const lastOrder = t => (now().bought[t.itemId] || [])[0], openFor = t => now().needs.filter(r => r.itemId === t.itemId && T.free(r) > 0);
  const stop = t => W.ask(t.status === 'Active' ? 'Take ' + t.name + ' out of use?' : 'Use ' + t.name + ' again?', t.status === 'Active' ? 'It cannot be asked for or ordered any more. Old orders keep it.' : 'It can be asked for and ordered again.', t.status === 'Active' ? 'Take it out of use' : 'Use it again', async () => U.outcome((await W.send([['Buy_Items', 'update', { status: t.status === 'Active' ? 'Not in use' : 'Active' }, { recordId: t.recordId }]]))[0], 'The item'), { noReason: true, calm: true });
  const SHOW = { goods: t => t.status === 'Active' && !Q.isService(t.category), service: t => t.status === 'Active' && Q.isService(t.category), off: t => t.status !== 'Active', '': () => true };
  const rows = k => now().others.filter(t => SHOW[k === undefined ? $('ot-show').value : k](t) && (!$('ot-cat').value || t.category === $('ot-cat').value) && W.matches($('ot-find').value, t.itemId, t.name, t.spec, t.category, t.hsn));
  S.add('others', 'Other goods and services', {
    open: el => {
      el.innerHTML = card('Everything that is not a tool', '<p class="bp-muted">Material, safety wear, electrical goods, fuel, office and camp needs, and services. They have codes of their own and never mix with the tools or the stock of Store.</p>' + S.choice('ot-show', 'Show', [['', 'All'], ['goods', 'Goods'], ['service', 'Services'], ['off', 'Not in use']], S.arg() in SHOW ? S.arg() : '') + S.search('ot-find', 'Search name, code or HSN', S.pick('ot-cat', 'Category', [['', 'All categories']].concat(D.BUY_CATEGORIES))) + '<div class="bp-row">' + button('ot-ask', 'New request', '') + button('ot-new', 'Add an item') + button('ot-csv', 'Export CSV') + '</div><div id="ot-list"></div>', '', 'others');
      S.redraw('ot-show', 'ot-find', 'ot-cat'); $('ot-ask').onclick = () => newRequest(); $('ot-new').onclick = () => editItem(null, () => S.draw());
      $('ot-csv').onclick = () => W.csv('Other_goods_and_services', [['Code', t => t.itemId], ['Name', t => t.name], ['Specification', t => t.spec], ['Category', t => t.category], ['Goods or service', t => Q.isService(t.category) ? 'Service' : 'Goods'], ['Unit', t => t.uom], ['HSN or SAC', t => t.hsn], ['Last rate', t => (lastOrder(t) || [{}])[0].rate], ['Last vendor', t => lastOrder(t) ? T.vendorName(lastOrder(t)[1].vendorId) : ''], ['Status', t => t.status]], rows());
    },
    draw: () => {
      S.count('ot-show', Object.fromEntries(['goods', 'service', 'off'].map(k => [k, rows(k).length])));
      W.grid($('ot-list'), { table: 'Buy_Items', rows: rows(), page: 30, empty: 'Nothing here yet. Press New request: a new name goes into this list by itself.', cols: [{ name: 'name', label: 'Item', html: t => '<b>' + esc(t.name) + '</b><br><span class="bp-num">' + esc(t.itemId || 'No code yet') + '</span>' + (t.spec ? ' <span class="bp-muted">' + esc(t.spec) + '</span>' : '') + W.state(t) }, { name: 'category', html: t => esc(t.category) + (Q.isService(t.category) ? '<br>' + tag('run', 'Service') : '') }, { name: 'uom' }, { name: 'hsn', label: 'HSN or SAC' },
        { name: 'last', label: 'Last bought', num: true, html: t => { const l = lastOrder(t); return l ? rupees(l[0].rate) + '<br><span class="bp-muted">' + esc(T.vendorName(l[1].vendorId) + ', ' + P.dmy(l[1].date)) + '</span>' : '<span class="bp-muted">Not yet</span>'; } }, { name: 'open', label: 'To order', num: true, html: t => { const n = K.paise(openFor(t).reduce((s, r) => s + T.free(r), 0)); return n ? '<b>' + num(n) + '</b> ' + esc(t.uom) : ''; } }].concat($('ot-show').value ? [] : [{ name: 'status', html: t => tag(t.status === 'Active' ? 'ok' : 'done', t.status) }]),
        actions: t => !t.itemId ? [] : (t.status === 'Active' ? [['Ask for it', x => newRequest({ itemId: x.itemId })], ['Order', x => T.newOrder({ items: openFor(x).length ? openFor(x).map(r => ({ itemId: x.itemId, requirementId: r.requirementId, qty: T.free(r) })) : [{ itemId: x.itemId }] })], ['Quotes', x => S.run('quotes:' + x.itemId)]] : []).concat([['Edit', x => editItem(x)], [t.status === 'Active' ? 'Take out of use' : 'Use again', stop], ['Remove', x => W.cancel('Buy_Items', x, 'Only an item that was never ordered can be removed. Take the others out of use.')], ['History', x => W.history('Buy_Items', x)]]) });
    }
  });

  // ---------------------------------------------------------------- A request of the site
  const line = t => t.itemId + ' ' + t.name + (t.spec ? ', ' + t.spec : '');
  /** The item that these words mean, or nothing when it is a new one. */
  function meant(text) {
    const s = text.trim().toLowerCase(), code = s.split(' ')[0].toUpperCase(), list = now().others.filter(t => t.status === 'Active' && t.itemId), same = list.filter(t => t.name.toLowerCase() === s);
    return list.find(t => t.itemId === code) || (same.length === 1 ? same[0] : null);
  }
  /** o: { itemId, department, person, neededBy } */
  function newRequest(o) {
    o = o || {}; const have = o.itemId && T.item(o.itemId), list = now().others.filter(t => t.status === 'Active' && t.itemId);
    U.openWindow('New request', '<form><p class="bp-muted">For everything that is not a tool. Tools come from Store by themselves.</p><div class="bp-field"><label for="nq-name">What is needed? <span class="bp-need" aria-hidden="true">*</span></label><input id="nq-name" list="nq-list" maxlength="120" autocomplete="off" required value="' + esc(have ? line(have) : '') + '"><datalist id="nq-list">' + list.map(t => '<option value="' + esc(line(t)) + '">').join('') + '</datalist><small id="nq-known">Choose from the list, or type a new name.</small></div>' +
      '<div class="bp-two" id="nq-new">' + W.input('Buy_Items', 'category', Object.assign({ id: 'nq-cat' }, OPTIONS.category, { required: false })) + W.input('Buy_Items', 'uom', Object.assign({ id: 'nq-uom' }, OPTIONS.uom, { required: false })) + W.input('Buy_Items', 'spec', Object.assign({ id: 'nq-spec' }, OPTIONS.spec)) + W.input('Buy_Items', 'hsn', { id: 'nq-hsn', label: 'HSN or SAC', hint: 'You can leave it empty.' }) + '</div>' +
      '<div class="bp-two">' + W.input('Site_Requests', 'qty', { id: 'nq-qty', label: 'Quantity' }) + W.input('Site_Requests', 'neededBy', { id: 'nq-by', value: o.neededBy || '' }) + W.input('Site_Requests', 'department', { id: 'nq-for', value: o.department || '', options: [['', 'Choose who needs it']].concat(D.BUY_FOR) }) + W.input('Site_Requests', 'person', { id: 'nq-who', value: o.person || '', hint: 'The person who asked for it.' }) + '</div>' + W.input('Site_Requests', 'note', { id: 'nq-note', hint: 'For example the place or the work it is for.' }) +
      '<div class="bp-msg" role="alert"></div><div class="bp-row"><button class="bp-btn" type="submit">Save</button>' + button('nq-more', 'Save and add the next') + '</div></form>', box => {
      const f = box.querySelector('form'), msg = f.querySelector('.bp-msg'); let next = false;
      const look = () => { const t = meant($('nq-name').value), tool = !t && $('nq-name').value.trim() && now().stock.find(x => x.name.toLowerCase() === $('nq-name').value.trim().toLowerCase()); $('nq-new').hidden = !!t; ['nq-cat', 'nq-uom'].forEach(i => { $(i).required = !t; }); $('nq-known').textContent = t ? 'In the list as ' + t.itemId + ', ' + t.category + ', counted in ' + t.uom + '.' : tool ? 'This is a tool of Store, ' + tool.itemId + '. Ask Store for it, or order it with that code.' : 'Choose from the list, or type a new name.'; };
      $('nq-name').oninput = look; look(); $('nq-more').onclick = () => { next = true; f.requestSubmit(); };
      U.onSubmit(f, msg, async () => {
        const again = next; next = false; W.mark(f); const t = meant($('nq-name').value), v = W.read(f, 'Site_Requests', ['qty', 'neededBy', 'department', 'person', 'note']), code = X.uid(), name = $('nq-name').value.trim();
        if (/^BUY-/i.test(name) && !t) throw X.fail('BAD_INPUT', 'This code is not in the list. Type the name.');
        const uom = t ? t.uom : U.val('nq-uom'); if (uom && v.qty % 1 !== 0 && !C.DECIMAL_UNITS.includes(uom)) throw X.fail('BAD_INPUT', uom + ' is counted in whole numbers. Quantity can have decimals only for ' + C.DECIMAL_UNITS.join(', ') + '.');
        Object.keys(v).forEach(k => { if (v[k] === '') delete v[k]; }); const ask = ['Site_Requests', 'create', Object.assign({ date: T.today(), itemId: t ? t.itemId : '@' + code }, v)];
        try {
          const a = await W.send((t ? [] : [['Buy_Items', 'create', Object.assign({ name: name }, W.read(f, 'Buy_Items', ['category', 'uom', 'spec', 'hsn'])), { code: code }]]).concat([ask])); U.closeWindow(true); U.toast(U.outcome(a[a.length - 1], 'The request')); S.draw();
          if (again) setTimeout(() => newRequest({ department: v.department, person: v.person, neededBy: v.neededBy }), 50);
        } catch (e) { W.mark(f, e.fields); throw e; }
      });
    });
  }
  S.add('newrequest', 'New request', { open: el => { el.innerHTML = '<div class="bp-note">Enter in the window what is needed. <button type="button" class="bp-link" data-go="needs">All requirements</button></div>'; setTimeout(() => newRequest(), 0); }, draw: () => {} });
  const editRequest = r => W.record({ table: 'Site_Requests', rec: r, title: r.requirementId, what: 'The request', groups: [[T.itemName(r.itemId), ['qty', 'neededBy', 'department', 'person', 'note']]], options: { qty: { label: 'Quantity in ' + r.uom, hint: r.received ? num(r.received) + ' have come already.' : '' } } });
  Object.assign(T, { editItem: editItem, newRequest: newRequest, editRequest: editRequest, isTool: id => !!id && !C.isOther(id) });
})(self);
