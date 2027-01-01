/* BALSONS v2027 Purchase Portal: enquiries to vendors and the comparison of their quotes. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, U = B.ui, W = B.work, P = B.docs, S = B.shell, O = B.orders, T = B.buy, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK, Q = root.BALSONS_PURCHASE;
  const esc = B.paper.esc, $ = U.$, tag = W.tag, live = S.live, card = S.card, button = S.button, num = S.num, rupees = T.rupees, now = T.now, same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

  // ---------------------------------------------------------------- A quote: up to three vendors for one item
  const quoteOf = t => now().quote[t.itemId], rates = t => [0, 1, 2].map(i => Object.assign({ name: '', rate: '', date: '', vendorId: '' }, ((quoteOf(t) || {}).vendorRates || [])[i])), gstOf = t => { const q = quoteOf(t); return q && typeof q.gst === 'number' ? q.gst : K.GST; };
  /** The vendor record of a rate. Older rates hold only a name. */
  const vendorOf = v => T.vendor(v.vendorId) || now().vendors.find(x => same(x.name, v.name)), keyOf = v => { const r = vendorOf(v); return r && r.vendorId || 'name:' + String(v.name).trim().toLowerCase(); };
  const rateOf = (t, key) => rates(t).find(v => v.rate !== '' && keyOf(v) === key), lowest = t => rates(t).filter(v => v.rate > 0).reduce((m, v) => !m || v.rate < m.rate ? v : m, null);
  /** The last rate of a vendor for each item, also from a quote that has become an order: [{ item fields, _rate, _low }]. */
  function lastRates(vendorId) {
    const seen = {}; root.BALSONS.records.list('Quotes').filter(q => q.status !== 'Cancelled' && T.item(q.itemId)).sort((a, b) => String(b.quoteId || 'z').localeCompare(String(a.quoteId || 'z'))).forEach(q => {
      const all = (q.vendorRates || []).filter(v => v.rate > 0), mine = all.find(v => keyOf(v) === vendorId);
      if (mine && !seen[q.itemId]) seen[q.itemId] = Object.assign({}, T.item(q.itemId), { _rate: mine, _low: Math.min(...all.map(v => v.rate)) });
    }); return Object.values(seen).sort((a, b) => a.itemId < b.itemId ? -1 : 1);
  }
  const saveQuote = (t, data) => { const q = quoteOf(t); return q ? ['Quotes', 'update', data, { recordId: q.recordId }] : ['Quotes', 'create', Object.assign({ itemId: t.itemId, gst: K.GST }, data)]; };
  /** The three places of a quote with the rate of this vendor in them. An empty rate takes the vendor out. */
  function withRate(t, v, rate, date) {
    const list = rates(t), have = list.findIndex(x => (x.name || x.rate !== '') && keyOf(x) === keyOf(v)), at = have >= 0 ? have : list.findIndex(x => x.rate === '');
    if (at < 0) throw X.fail('BAD_INPUT', t.itemId + ' has the rates of three vendors already. Take one out first: three dots, Take a rate out.');
    list[at] = rate === '' ? { name: '', rate: '', date: '' } : Object.assign({ name: v.name, rate: rate, date: date || T.today() }, v.vendorId ? { vendorId: v.vendorId } : {});
    return list;
  }

  // ---------------------------------------------------------------- Enquiries
  const lineOf = (t, qty) => { const low = lowest(t); return [t.itemId, qty, t.uom, t.hsn || '', low ? low.rate : '', gstOf(t)]; }, rfqPaper = (r, own) => O.rfqPaper(r, own, T.item);
  /** list: [[item, quantity]] */
  function request(list) {
    if (!list.length) { U.toast('Choose the items first.'); return; }
    const vendors = T.buyable();
    U.openWindow('Ask vendors for quotes', '<form><p>' + S.plural(list.length, 'item goes', 'items go') + ' into the enquiry. Each vendor gets a paper of its own, without any rate on it.</p><ul class="bp-list hr-short">' + list.map(x => '<li><b>' + esc(x[0].itemId) + '</b> ' + esc(x[0].name) + ': ' + esc(x[1] === C.TBD ? 'TBD' : num(x[1]) + ' ' + x[0].uom) + '</li>').join('') + '</ul>' + T.specNote(list.map(x => x[0].itemId)) + '<fieldset class="bu-ticks"><legend>Vendors</legend>' + (vendors.length ? (vendors.length > 1 ? '<label class="all"><input type="checkbox" id="rq-all"><b>Select all ' + vendors.length + '</b></label>' : '') + vendors.map(v => '<label><input type="checkbox" value="' + esc(v.vendorId) + '"><span><b>' + esc(v.name) + '</b>' + (v.goods ? '<br><small>' + esc(v.goods) + '</small>' : '') + '</span></label>').join('') : '<p class="bp-muted">No vendor is in the list yet. Add one, or leave this empty for one paper that goes to several vendors.</p>') + '</fieldset><div class="bp-row" style="margin-bottom:14px">' + button('rq-new', 'Add a vendor') + '</div>' + W.input('Rfqs', 'note', { id: 'rq-note', hint: 'For example the day by which you need the answer.' }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save and print</button></form>', box => {
      const f = box.querySelector('form'), ticks = () => Array.from(f.querySelectorAll('.bu-ticks input:not(#rq-all)')); if ($('rq-all')) W.allTicks($('rq-all'), ticks); $('rq-new').onclick = () => T.editVendor(null, () => setTimeout(() => request(list), 50));
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        const to = ticks().filter(i => i.checked).map(i => T.vendor(i.value)), note = U.val('rq-note'), lines = list.map(x => lineOf(...x)), codes = [];
        const a = await W.send((to.length ? to : [null]).map(v => { const c = X.uid(); codes.push(c); return ['Rfqs', 'create', Object.assign({ date: T.today(), lines: lines, note: note, vendor: '' }, v ? { vendor: v.name, vendorId: v.vendorId } : {}), { code: c }]; }));
        U.closeWindow(true); U.toast(a.length > 1 ? a.length + ' enquiries were saved. Print or send each one.' : U.outcome(a[0], 'The enquiry')); S.run('rfqs'); S.draw();
        if (codes.length === 1) P.show(rfqPaper(T.byRec('Rfqs', codes[0]), false));
      });
    });
  }
  function sendRfq(r) {
    T.message('Send the enquiry to ' + (r.vendor || 'a vendor'), T.vendor(r.vendorId) || { name: r.vendor }, 'Request for quotation ' + (r.rfqId || ''), 'Dear ' + ((T.vendor(r.vendorId) || {}).contact || 'Sir or Madam') + ',\n\nplease send us your best rates with GST, delivery time and validity for our request ' + (r.rfqId || '') + ':\n\n' + r.lines.map((x, i) => (i + 1) + '. ' + [T.itemName(x[0]), Q.forVendor((T.item(x[0]) || {}).spec)].filter(Boolean).join(', ') + ': ' + (x[1] === C.TBD ? 'quantity to be confirmed' : num(x[1]) + ' ' + x[2])).join('\n') + (r.note ? '\n\n' + r.note : '') + T.signed(), r.rfqId);
  }
  /** How many items of an enquiry have a rate of its vendor. A quote that has become an order still counts, when its rate is not older than the enquiry. */
  const answered = r => {
    const key = r.vendorId || 'name:' + String(r.vendor || '').trim().toLowerCase(), closed = id => root.BALSONS.records.list('Quotes').some(q => q.itemId === id && q.status === 'Ordered' && (q.vendorRates || []).some(v => v.rate > 0 && v.date >= r.date && keyOf(v) === key));
    return r.vendor ? r.lines.filter(x => T.item(x[0]) && (rateOf(T.item(x[0]), key) || closed(x[0]))).length : null;
  };
  S.add('rfqs', 'Enquiries', {
    open: el => { el.innerHTML = card('Requests for quotation', '<p class="bp-muted">The copy for a vendor holds no rate. The copy for us holds the lowest rates of that day.</p>' + S.search('rq-find', 'Search number, vendor or item') + '<div class="bp-row">' + button('rq-make', 'New enquiry', '') + button('rq-csv', 'Export CSV') + '</div><div id="rq-list"></div>', '', 'rfqs'); S.redraw('rq-find'); $('rq-make').onclick = chooseItems; $('rq-csv').onclick = () => W.csv('Enquiries', [['Enquiry', r => r.rfqId], ['Date', r => r.date], ['Vendor', r => r.vendor || 'Several vendors'], ['Items', r => r.lines.length], ['Item codes', r => r.lines.map(x => x[0]).join(' ')], ['Note', r => r.note]], rfqRows()); },
    draw: () => W.grid($('rq-list'), { table: 'Rfqs', rows: rfqRows(), page: 25, empty: 'No enquiry was made yet. Start from the requirements.', cols: [{ name: 'rfqId', label: 'Enquiry', html: r => '<span class="bp-num">' + esc(r.rfqId || 'No number yet') + '</span><br><span class="bp-muted">' + esc(P.dmy(r.date)) + '</span>' }, { name: 'vendor', html: r => r.vendorId ? T.vendorCell(r.vendorId) : esc(r.vendor || 'Several vendors') }, { name: 'lines', label: 'Items', html: r => '<b>' + num(r.lines.length) + '</b> ' + esc(r.lines.slice(0, 2).map(x => T.itemName(x[0])).join(', ') + (r.lines.length > 2 ? ' and more' : '')) + (r.note ? '<br><span class="bp-muted">' + esc(r.note) + '</span>' : '') }, { name: 'came', label: 'Rates typed in', html: r => { const n = answered(r); return n === null ? '' : tag(n >= r.lines.length ? 'ok' : n ? 'run' : 'warn', n + ' of ' + r.lines.length); } }],
      actions: r => [['Type in rates', x => ratesWindow(x.lines.map(l => T.item(l[0])).filter(Boolean), x.vendorId)], ['Send', sendRfq], ['For the vendor', x => P.show(rfqPaper(x, false))], ['For us', x => P.show(rfqPaper(x, true))]].concat(r.rfqId ? [['Compare', x => S.run('quotes:' + x.rfqId)], ['Cancel', x => W.cancel('Rfqs', x, 'The requirements of this enquiry go back to New, if no other vendor was asked.')]] : []) })
  });
  const rfqRows = () => S.newest(live('Rfqs').filter(r => W.matches($('rq-find').value, r.rfqId, r.vendor, r.note, r.lines.map(x => x[0] + ' ' + T.itemName(x[0])).join(' '))), 'rfqId');
  /** An enquiry for items that Store has not asked for, for example to learn a price. */
  function chooseItems() {
    const list = [];
    U.openWindow('New enquiry', '<form><p>What Store or the site needs stands under Requirements. Here you can ask for any other item or service, for example to learn its price.</p>' + T.itemList() + '<div class="bp-two"><div class="bp-field"><label for="ci-item">Item</label><input id="ci-item" list="all-items" autocomplete="off" placeholder="Code or name"></div><div class="bp-field"><label for="ci-qty">Quantity</label><input id="ci-qty" inputmode="decimal" autocomplete="off"></div></div><div class="bp-row">' + button('ci-add', 'Add to the list') + '</div><ul class="bp-list" id="ci-list"></ul><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Choose the vendors</button></form>', box => {
      const f = box.querySelector('form'), msg = f.querySelector('.bp-msg'), add = () => { const t = T.needItem('ci-item'), n = C.clean({ type: 'n' }, U.val('ci-qty')); if (!(n > 0)) throw X.fail('BAD_INPUT', 'Enter the quantity.'); list.push([t, n]); $('ci-item').value = $('ci-qty').value = ''; $('ci-list').innerHTML = list.map(x => '<li><b>' + esc(x[0].itemId) + '</b> ' + esc(x[0].name) + ': ' + num(x[1]) + ' ' + esc(x[0].uom) + '</li>').join(''); $('ci-item').focus(); };
      $('ci-add').onclick = () => { msg.textContent = ''; try { add(); } catch (e) { msg.className = 'bp-msg'; msg.textContent = X.say(e); } };
      U.onSubmit(f, msg, async () => { if ($('ci-item').value.trim()) add(); if (!list.length) throw X.fail('BAD_INPUT', 'Add at least one item.'); setTimeout(() => request(list), 0); });
    });
  }

  // ---------------------------------------------------------------- Typing in what one vendor quotes
  function ratesWindow(items, vendorId) {
    if (!T.buyable().length) { U.toast('Add the vendor first.'); T.editVendor(null, a => setTimeout(() => ratesWindow(items, a.key), 50)); return; }
    U.openWindow('Type in a quotation', '<form><div class="bp-two">' + T.vendorPick('rt-v', vendorId || '', 'Choose the vendor') + U.field('rt-d', 'Date of the quotation', { type: 'date', value: T.today() }) + '</div><div class="bp-row" style="margin-bottom:12px">' + button('rt-new', 'Add a vendor') + '</div><div class="bu-rates" id="rt-list"></div><p class="bp-muted">Rate for one unit, without GST. Leave a rate empty when the vendor does not have the item.</p><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save the quotation</button></form>', box => {
      const f = box.querySelector('form'), fill = () => { const v = $('rt-v').value; $('rt-list').innerHTML = '<div class="head"><span>Item</span><span>Rate (\u20b9)</span><span>GST %</span></div>' + items.map((t, i) => { const x = v && rateOf(t, v); return '<div><label for="rt-r' + i + '"><b>' + esc(t.name) + '</b><br><small>' + esc(t.itemId + ', for one ' + t.uom) + '</small></label><input id="rt-r' + i + '" inputmode="decimal" autocomplete="off" value="' + esc(x ? x.rate : '') + '"><input id="rt-g' + i + '" inputmode="decimal" autocomplete="off" aria-label="GST % of ' + esc(t.name) + '" value="' + esc(gstOf(t)) + '"></div>'; }).join(''); }; fill();
      $('rt-v').onchange = fill; $('rt-new').onclick = () => T.editVendor(null, a => setTimeout(() => ratesWindow(items, a.key), 50));
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        const v = T.vendor($('rt-v').value); if (!v) throw X.fail('BAD_INPUT', 'Choose the vendor.');
        const list = [], date = U.val('rt-d'); items.forEach((t, i) => { const rate = C.clean({ type: 'm' }, U.val('rt-r' + i)), gst = C.clean({ type: 'n' }, U.val('rt-g' + i)), was = rateOf(t, v.vendorId); if (rate !== '' && !(rate > 0)) throw X.fail('BAD_INPUT', 'The rate of ' + t.name + ' must be a number above 0.'); if (rate === '' && !was || was && was.rate === rate && was.date === date && gst === gstOf(t)) return; list.push(saveQuote(t, { vendorRates: withRate(t, v, rate, date), gst: gst === '' ? K.GST : gst })); });
        if (!list.length) throw X.fail('BAD_INPUT', 'Type in at least one rate.');
        const a = await W.send(list); U.closeWindow(true); U.toast(S.plural(a.length, 'rate') + ' of ' + v.name + (a[0].state === 'saved' ? ' saved.' : ' waiting to send.')); S.draw();
      });
    });
  }

  // ---------------------------------------------------------------- Compare quotes
  const chosen = new Set(); let only = '';
  /** Enquiries with the same items of one day stand together. */
  const sets = () => { const m = {}; S.newest(live('Rfqs').filter(r => r.rfqId), 'rfqId').forEach(r => { const k = r.date + r.lines.map(x => x[0]).join(); (m[k] = m[k] || []).push(r); }); return Object.values(m).slice(0, 12); };
  const views = () => [['', 'Requirements to order'], ['rate', 'Items with a rate'], ['other', 'Other goods and services'], ['all', 'All items']].concat(only && T.item(only) ? [['item', 'Only ' + T.itemName(only)]] : [], sets().map(l => ['rfq:' + l[0].rfqId, 'Enquiry of ' + P.dmy(l[0].date) + ', ' + S.plural(l[0].lines.length, 'item')]));
  /** The rows of the comparison: the item with the quantity that is to be ordered now (_qty) and its requirements (_needs). */
  function rows() {
    const v = $('q-show').value, needs = {}, qty = {}; now().needs.filter(r => T.free(r) > 0).forEach(r => { (needs[r.itemId] = needs[r.itemId] || []).push(r); });
    let list; const set = v.startsWith('rfq:') && sets().find(l => l[0].rfqId === v.slice(4));
    if (set) { set[0].lines.forEach(x => { qty[x[0]] = x[1]; }); list = set[0].lines.map(x => T.item(x[0])).filter(Boolean); } else list = v === 'item' ? [T.item(only)].filter(Boolean) : T.active().filter(t => v === 'all' || v === 'other' && !T.isTool(t.itemId) || (v === 'rate' ? !!lowest(t) : !!needs[t.itemId]));
    return list.filter(t => W.matches($('q-find').value, t.itemId, t.name, t.spec, t.hsn, rates(t).map(x => x.name).join(' '))).map(t => { const n = needs[t.itemId] || [], sum = K.paise(n.reduce((s, r) => s + T.free(r), 0)); return Object.assign({}, t, { _needs: n, _qty: sum || (typeof (quoteOf(t) || {}).qty === 'number' ? quoteOf(t).qty : qty[t.itemId] || '') }); });
  }
  const inPlan = list => { const l = list.filter(t => chosen.has(t.recordId)); return (l.length ? l : list).filter(t => typeof t._qty === 'number' && t._qty > 0 && lowest(t)); };
  const MOST = 6, columns = list => { const m = {}; list.forEach(t => rates(t).forEach(v => { if (v.rate === '') return; const k = keyOf(v), x = m[k] = m[k] || { key: k, vendorId: (vendorOf(v) || {}).vendorId || '', name: (vendorOf(v) || v).name || 'Without a name', n: 0 }; x.n++; })); return Object.values(m).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)); };
  /** The value of these items at this vendor: { goods, tax, total, n } */
  const worth = (list, col) => { const got = list.filter(t => rateOf(t, col.key)), kind = Q.suggestTax(T.vendor(col.vendorId), got.length && got.every(t => T.isService(t.itemId)) ? 'Service' : 'Goods'), s = Q.orderSum(got.map(t => ({ qty: t._qty, rate: rateOf(t, col.key).rate, gst: gstOf(t) })), [], kind); return { goods: s.goods, tax: s.tax, total: s.total, n: got.length }; };
  /** What the portal suggests: everything from the vendor with the lowest total, or each item from its cheapest vendor. It compares without GST, like the rates above it. */
  function plan(list, cols) {
    if (!list.length) return null;
    const one = cols.map(c => ({ col: c, sum: worth(list, c), items: list })).filter(x => x.sum.n === list.length).sort((a, b) => a.sum.goods - b.sum.goods)[0] || null, by = {};
    list.forEach(t => { const k = keyOf(lowest(t)); (by[k] = by[k] || []).push(t); });
    const many = Object.keys(by).map(k => { const c = cols.find(x => x.key === k); return { col: c, items: by[k], sum: worth(by[k], c) }; }), total = Q.paiseSum(...many.map(x => x.sum.total)), goods = Q.paiseSum(...many.map(x => x.sum.goods)), save = one ? K.paise(one.sum.goods - goods) : 0;
    return { one: one, many: many, total: total, goods: goods, tax: Q.paiseSum(...many.map(x => x.sum.tax)), save: save, better: one && (many.length === 1 || save <= one.sum.goods * 0.02) ? 'one' : 'many' };
  }
  const facts = l => '<dl class="bu-sum">' + l.map((x, i) => '<div' + (i === l.length - 1 ? ' class="all"' : '') + '><dt>' + esc(x[0]) + '</dt><dd>' + esc(rupees(x[1])) + '</dd></div>').join('') + '</dl>';
  function order(part) {
    const v = T.vendor(part.col.vendorId); if (!v) { U.toast('Add ' + part.col.name + ' to the vendor list first. Then press the button again.'); T.editVendor(null, () => S.draw(), { name: part.col.name }); return null; }
    if (v.status !== 'Active') { U.toast(v.name + ' is blocked and gets no new order.'); return null; }
    /* One requirement is one line, so that Store sees how far each one has come. */
    const items = part.items.flatMap(t => { const x = { itemId: t.itemId, rate: rateOf(t, part.col.key).rate, gst: gstOf(t) }; return t._needs.length ? t._needs.map(r => Object.assign({ requirementId: r.requirementId, qty: T.free(r) }, x)) : [Object.assign({ qty: t._qty }, x)]; });
    return { vendorId: v.vendorId, items: items, by: part.items.flatMap(t => t._needs.map(r => r.neededBy)).filter(Boolean).sort()[0] };
  }
  S.add('quotes', 'Compare quotes', {
    open: (el, a) => {
      chosen.clear(); only = ''; const r = live('Rfqs').find(x => x.rfqId === a), set = r && sets().find(l => l.includes(r)); let want = a === 'rate' || a === 'all' || a === 'other' ? a : set ? 'rfq:' + set[0].rfqId : ''; if (a && T.item(a)) { only = a; want = 'item'; }
      el.innerHTML = card('The rates of the vendors side by side', '<p class="bp-muted">The lowest rate of each item is green. Rates are for one unit, without GST. Press a rate to correct it.</p>' + S.search('q-find', 'Search item, HSN or vendor', S.pick('q-show', 'Compare', views(), want)) + '<div class="bp-row">' + button('q-rates', 'Type in a quotation', '') + button('q-ask', 'Ask another vendor') + button('q-print', 'Print') + button('q-csv', 'Export CSV') + '</div><div id="q-list" class="bu-matrix"></div>', '', 'quotes') + '<div id="q-plan"></div>';
      S.redraw('q-find', 'q-show'); const some = () => { const l = rows(); return l.some(t => chosen.has(t.recordId)) ? l.filter(t => chosen.has(t.recordId)) : l; }, tooMany = (l, first) => l.some(t => chosen.has(t.recordId)) ? l.length + ' items are ticked. Tick at most 60 at a time.' : first;
      $('q-rates').onclick = () => { const l = some(); if (l.length > 60) { U.toast(tooMany(l, 'Tick the items of the quotation first.')); return; } if (l.length) ratesWindow(l.map(t => T.item(t.itemId))); else U.toast('No item is in this list. Choose another list under Compare.'); };
      $('q-ask').onclick = () => { const l = some(); if (l.length > 60) { U.toast(tooMany(l, 'Tick the items first.')); return; } request(l.map(t => [T.item(t.itemId), typeof t._qty === 'number' ? t._qty : C.TBD])); };
      $('q-print').onclick = () => { const l = rows(), cols = columns(l).slice(0, MOST); P.show(Object.assign(P.sheet({ title: 'Comparison of quotes', reference: 'QUOTES-' + T.today(), sub: P.letterhead().site + ' \u00b7 ' + P.dmy(T.today()), sections: [['Rates for one unit without GST', { heads: ['Code', 'Item', 'Quantity', 'Unit'].concat(cols.map(c => c.name), ['Lowest from']), rows: l.map(t => [t.itemId, t.name, t._qty === '' ? '' : num(t._qty), t.uom].concat(cols.map(c => { const x = rateOf(t, c.key); return x ? O.money(x.rate) : ''; }), [lowest(t) ? lowest(t).name : ''])) }]] }), { page: 'A4 landscape' })); };
      $('q-csv').onclick = () => { const l = rows(), cols = columns(l); W.csv('Quotes', [['Item ID', t => t.itemId], ['Item', t => t.name], ['Quantity', t => t._qty], ['Unit', t => t.uom], ['HSN', t => t.hsn], ['GST %', gstOf]].concat(cols.map(c => [c.name, t => (rateOf(t, c.key) || {}).rate || '']), [['Lowest rate', t => (lowest(t) || {}).rate || ''], ['Lowest from', t => (lowest(t) || {}).name || '']]), l); };
    },
    draw: () => {
      const list = rows(), all = columns(list), cols = all.slice(0, MOST), big = inPlan(list), extra = big.length > 1 && cols.length ? [{ recordId: 'sum', _sum: true }] : [];
      const cell = (t, c) => { const v = rateOf(t, c.key), low = lowest(t); return v ? '<span class="' + (low.rate === v.rate ? 'st-low' : '') + '">' + rupees(v.rate) + '</span>' + (typeof t._qty === 'number' && t._qty ? '<br><span class="bp-muted">' + rupees(K.paise(t._qty * v.rate)) + '</span>' : '') : ''; };
      W.grid($('q-list'), { table: 'Tools', rows: list.concat(extra), page: 30 + extra.length, pick: chosen, only: true, picked: () => S.draw(), empty: 'Nothing to compare here. Ask vendors from the requirements, then type in what they quote.', cols: [{ name: 'itemId', label: 'Item', html: t => t._sum ? '<b>' + (big.length === list.length ? 'All ' : '') + big.length + ' items</b><br><span class="bp-muted">without GST</span>' : T.itemCell(t.itemId) }, { name: 'qty', table: 'Quotes', label: 'Quantity', num: true, value: t => t._qty, edit: t => !t._sum && !t._needs.length, html: t => t._sum ? '' : t._qty === C.TBD ? tag('tbd', 'TBD') : t._qty === '' ? '' : '<b>' + num(t._qty) + '</b> ' + esc(t.uom), entries: (t, v) => [saveQuote(t, { qty: v })] }]
        .concat(cols.map(c => ({ name: 'unitPrice', label: c.name, num: true, value: t => (rateOf(t, c.key) || {}).rate || '', edit: t => !t._sum, html: t => { if (!t._sum) return cell(t, c); const s = worth(big, c); return s.n ? '<b>' + rupees(s.goods) + '</b>' + (s.n < big.length ? '<br><span class="bp-muted">only ' + s.n + ' of ' + big.length + '</span>' : '') : ''; }, entries: (t, v) => [saveQuote(t, { vendorRates: withRate(t, c, v) })] })))
        .concat([{ name: 'gst', table: 'Quotes', label: 'GST', num: true, value: gstOf, edit: t => !t._sum, html: t => t._sum ? '' : num(gstOf(t)) + ' %', entries: (t, v) => [saveQuote(t, { gst: v })] }]),
        actions: t => t._sum ? [] : [['Rates', x => ratesWindow([T.item(x.itemId)])], ['Order', x => T.newOrder({ items: x._needs.length ? x._needs.map(r => ({ itemId: x.itemId, requirementId: r.requirementId, qty: T.free(r) })) : [{ itemId: x.itemId, qty: typeof x._qty === 'number' ? x._qty : '' }] })], ['Take a rate out', takeOut], T.isTool(t.itemId) ? ['HSN and price', x => W.record({ table: 'Tools', rec: T.item(x.itemId), title: x.itemId + ' ' + x.name, what: 'The item', options: { unitPrice: { label: 'Last price', hint: 'It is used in the estimates of Store when no vendor has quoted.' } }, groups: [['Buying', ['hsn', 'unitPrice']]] })] : ['Edit the item', x => T.editItem(T.item(x.itemId))]] });
      const p = plan(big, all), box = $('q-plan'); if (!p) { box.innerHTML = ''; return; }
      const n = p.many.length, few = big.filter(t => Q.offersOf(quoteOf(t)).length < Q.QUOTES).length, mixed = big.some(t => T.isService(t.itemId)) && !big.every(t => T.isService(t.itemId)), good = tag('ok', 'Suggested');
      box.innerHTML = '<div class="bu-two">' + (p.one ? '<section class="bp-card' + (p.better === 'one' ? ' best' : '') + '"><div class="ad-cardhead"><h2>One order</h2>' + (p.better === 'one' ? good : '') + '</div><p>Everything from <b>' + esc(p.one.col.name) + '</b></p>' + facts([['Goods', p.one.sum.goods], ['GST', p.one.sum.tax], ['Order total', p.one.sum.total]]) + button('q-one', 'Make the order', p.better === 'one' ? 'wide' : 'soft wide') + '</section>' : '') +
        (n > 1 || !p.one ? '<section class="bp-card' + (p.better === 'many' ? ' best' : '') + '"><div class="ad-cardhead"><h2>' + (n === 1 ? 'One order' : n === 2 ? 'Two orders' : n + ' orders') + '</h2>' + (p.better === 'many' ? good : '') + '</div><p>Each item from its cheapest vendor: ' + p.many.map(x => '<b>' + esc(x.col.name) + '</b> ' + S.plural(x.items.length, 'item')).join(', ') + '</p>' + facts([['Goods', p.goods], ['GST', p.tax], [n === 1 ? 'Order total' : 'All orders', p.total]]) + button('q-many', n === 1 ? 'Make the order' : 'Make ' + (n === 2 ? 'two' : n) + ' orders', p.better === 'many' ? 'wide' : 'soft wide') + '</section>' : '') + '</div>' +
        '<div class="bp-note warn">' + (p.one && n > 1 ? (n === 2 ? 'Two' : n) + ' orders save ' + (p.better === 'one' ? 'only ' : '') + '<b>' + rupees(p.save) + '</b> without GST. ' : '') + (few ? S.plural(few, 'item has', 'items have') + ' fewer than ' + Q.QUOTES + ' quotes, so the portal will ask why. ' : '') + (mixed ? 'Goods and services go on separate orders, so the portal makes one of each. ' : '') + 'If you take a vendor who is not the cheapest, the portal asks for the reason, and Admin sees it.</div>';
      const make = l => { const all = l.flatMap(T.apart); if (all.length === 1) T.newOrder(all[0]); else T.newOrders(all); };
      if ($('q-one')) $('q-one').onclick = () => { const o = order(p.one); if (o) make([o]); };
      if ($('q-many')) $('q-many').onclick = () => { const l = []; for (const x of p.many) { const o = order(x); if (!o) return; l.push(o); } make(l); };
    }
  });
  function takeOut(t) {
    const list = rates(t).filter(v => v.rate !== ''); if (!list.length) { U.toast('This item has no rate yet.'); return; }
    U.openWindow('Take a rate out of ' + t.itemId, '<p>The rate leaves the comparison. It stays in the history.</p><ul class="bp-list">' + list.map((v, i) => '<li class="bp-row"><span style="flex:1"><b>' + esc(v.name) + '</b><br>' + rupees(v.rate) + '</span><button type="button" class="bp-btn danger" data-n="' + i + '">Take out</button></li>').join('') + '</ul>', box => box.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => S.busy(b, async () => { const a = await W.send([saveQuote(t, { vendorRates: withRate(t, list[b.dataset.n], '') })]); U.closeWindow(true); return U.outcome(a[0], 'The quote'); }); }));
  }
  Object.assign(T, { request: request, quoteOf: quoteOf, rates: rates, rateOf: rateOf, lastRates: lastRates, gstOf: gstOf });
})(self);
