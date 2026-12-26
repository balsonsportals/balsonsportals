/* BALSONS v2027 Main Gate Portal: material that comes in and goes out. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, G = B.gate, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, card = S.card, button = S.button, num = S.num;
  const KIND = { inward: { table: 'Material_Inward', party: 'From', what: 'The inward entry', save: 'Save the inward entry' }, outward: { table: 'Material_Outward', party: 'To', what: 'The outward entry', save: 'Save the outward entry' } };
  const kindOf = table => table === 'Material_Inward' ? 'inward' : 'outward', rowsOf = kind => G.now()[kind];
  const FIELDS = ['date', 'party', 'vehicle', 'category', 'description', 'qty', 'unit', 'condition', 'eway', 'gross', 'tare', 'tpiDue', 'expectedBack', 'passId'];
  let seen = '', last = {};                                             // seen: an unusual or missing vehicle that the guard has confirmed

  // ---------------------------------------------------------------- The lines that can come back, and the passes that wait
  const lineOptions = () => { const l = G.now().challans.filter(c => G.isOpen(c) && c.open.length); return '<option value="">No, this is new material</option>' + l.map(c => '<optgroup label="' + esc((c.ref || 'No number yet') + ', ' + ((c.receiver || {}).name || 'no name') + (c.vehicle ? ', ' + c.vehicle : '')) + '">' + c.open.map(i => '<option value="' + esc(i.recordId) + '">' + esc((c.ref || 'No number yet') + ': ' + i.description + ', ' + num(C.pending(i)) + ' ' + i.unit + ' pending') + '</option>').join('') + '</optgroup>').join(''); };
  const lineOf = id => { for (const c of G.now().challans) { const i = c.items.find(x => x.recordId === id); if (i) return { challan: c, line: i }; } return null; };
  const freePasses = () => { const used = new Set(G.now().outward.map(o => o.passId).filter(Boolean)); return G.now().passes.filter(p => p.status === 'At gate' && !used.has(p.passId)); };
  const passText = p => p.passId + ', ' + num(p.qty) + ' x ' + ((G.now().tool[p.itemId] || {}).name || p.itemId) + ' to ' + p.issuedTo;
  const refill = (el, html) => { if (!el || el.dataset.html === html) return; const v = el.value; el.dataset.html = html; el.innerHTML = html; el.value = v; if (el.selectedIndex < 0) el.selectedIndex = 0; };

  // ---------------------------------------------------------------- Goods of a purchase order
  const buying = () => !!R.purchaseOpen || G.now().buys.length > 0, picked = () => { const i = document.querySelector('#m-orders input:checked'); return i ? i.value : ''; }, orderOf = id => G.now().buys.find(o => o.recordId === id);
  const dueText = o => !o.requiredBy ? '' : o.requiredBy < G.today() ? ', <b class="bp-bad">late since ' + esc(P.dmy(o.requiredBy).slice(0, 6)) + '</b>' : ', due ' + esc(P.dmy(o.requiredBy).slice(0, 6));
  const orderChoice = o => '<label><input type="radio" name="m-order" value="' + esc(o.recordId) + '"><span><b>' + esc(o.name) + '</b><br><span class="bp-num">' + esc(o.orderId) + '</span>, ' + (o.part ? 'rest of ' : '') + esc(o.open.length === 1 ? num(o.open[0].left) + ' ' + o.open[0].unit + ' ' + o.open[0].description.split(',')[0] : S.plural(o.open.length, 'item')) + dueText(o) + '</span></label>';
  const other = (v, a, b) => '<label><input type="radio" name="m-order" value="' + v + '"><span><b>' + a + '</b><br>' + b + '</span></label>';
  /** The list of orders is drawn again only when it has changed, and keeps the choice. */
  function drawOrders() {
    const box = $('m-orders'), on = buying(); $('m-order-box').hidden = !on; if (!on) { sides(); return; }
    const html = G.now().buys.map(orderChoice).join('') + other('none', 'It came without an order', 'Purchase and Admin see it at once.') + other('challan', 'It comes back on our challan', 'For material that we sent out before.');
    if (box.dataset.html !== html) { const v = picked(); box.dataset.html = html; box.innerHTML = html; const i = Array.from(box.querySelectorAll('input')).find(x => x.value === v); if (i) i.checked = true; }
    sides();
  }
  /** Shows only the fields that the choice needs. */
  function sides() {
    const v = buying() ? picked() : 'old', o = orderOf(v); $('m-line-box').hidden = v !== 'challan' && v !== 'old'; $('m-plain').hidden = !!o || !v; $('m-goods').hidden = !o; $('m-rest').hidden = !v; $('m-form').querySelector('[type=submit]').hidden = !v;
    ['description', 'qty', 'unit', 'party', 'category'].forEach(n => { const i = $('m-form').elements[n]; if (i.dataset.must === undefined) i.dataset.must = i.required ? '1' : ''; i.required = !o && !!i.dataset.must; });
    const key = o ? o.recordId + o.open.map(l => l.lineId + l.left).join() : ''; if ($('m-goods').dataset.key === key) return;
    $('m-goods').dataset.key = key; $('m-goods').innerHTML = o ? '<p class="bp-muted">Count the goods. Change the number when less came. Empty it when the item did not come.</p>' + o.open.map(l => '<div class="gt-back"><label for="mg-' + esc(l.lineId) + '"><b>' + esc(l.description.split(',')[0]) + '</b><br><small>' + esc((l.itemId ? l.itemId + ', ' : '') + num(l.left) + ' ' + l.unit + ' open') + '</small></label><input id="mg-' + esc(l.lineId) + '" data-line="' + esc(l.lineId) + '" inputmode="decimal" autocomplete="off" value="' + esc(l.left) + '"><span>' + esc(l.unit) + '</span></div>').join('') : '';
  }
  /** One inward entry for each item that came. */
  function goodsOf(o, v) {
    const list = o.open.map(l => { const el = $('mg-' + l.lineId), qty = C.clean({ type: 'n' }, el.value.trim()); if (qty === '' || qty === 0) return null; if (!(qty > 0)) throw X.fail('BAD_INPUT', 'The quantity of ' + l.description.split(',')[0] + ' must be a number.'); if (qty > l.left) throw X.fail('BAD_INPUT', 'Only ' + num(l.left) + ' ' + l.unit + ' of ' + l.description.split(',')[0] + ' is open. The rest stays on the truck, or Purchase changes the order.'); return Object.assign({}, v, { party: o.name, category: C.isOther(l.itemId) || /consumable/i.test((G.now().tool[l.itemId] || {}).category) ? 'Consumables' : 'Tools', orderId: o.orderId, orderLineId: l.lineId, itemCode: l.itemId || '', description: l.description, unit: l.unit, qty: qty }); }).filter(Boolean);
    if (!list.length) throw X.fail('BAD_INPUT', 'Enter how much came of at least one item.');
    return list;
  }

  // ---------------------------------------------------------------- Screens
  function screen(kind) {
    const K = KIND[kind], t = K.table, inn = kind === 'inward', f = (n, o) => W.input(t, n, o);
    S.add(kind, inn ? 'Material inward' : 'Material outward', {
      open: (el, arg) => {
        const known = key => Array.from(new Set(G.now().inward.concat(G.now().outward).map(r => r[key]).filter(Boolean))).slice(0, 60);
        el.innerHTML = (G.whole() ? '' : G.guardNote) + '<div class="ad-side">' + card(inn ? 'New inward entry' : 'New outward entry', '<form id="m-form" class="gt-form">' +
          (inn ? '<fieldset class="gt-orders" id="m-order-box" hidden><legend>Which order is on the truck?</legend><div id="m-orders"></div></fieldset><div class="bp-field" id="m-line-box"><label for="m-line">Is it coming back on a challan?</label><select id="m-line"></select></div><div id="m-goods" hidden></div><div id="m-plain">' : '<div class="bp-field" id="m-pass-box" hidden><label for="m-pass">Tool pass from Store</label><select id="m-pass"></select><small>Choose it when a Store item leaves with its pass.</small></div>') +
          f('description', { label: 'Item', list: G.itemNames(), hint: 'Choose from the Store list, or type a description.' }) + '<p class="gt-code" id="m-code"></p><div class="gt-two">' + f('qty', { placeholder: 'More than 0' }) + f('unit', { options: D.BUY_UNITS, value: 'NOS' }) + '</div>' + f('party', { label: inn ? 'Supplier or sender' : 'Destination', list: known('party') }) +
          (inn ? f('category', { label: 'Category', options: D.GATE_CATEGORIES, required: true }) + '</div><div id="m-rest">' : '') + '<div class="gt-two">' + f('vehicle', { placeholder: 'OD02ZT4455', list: Array.from(new Set(known('vehicle').concat(G.now().vehicles.map(v => v.vehicle)))) }) + (inn ? G.photoField('m-photo', 'Gate photo') : f('category', { label: 'Type', options: D.GATE_CATEGORIES, required: true })) + '</div>' + (inn ? '' : f('expectedBack', { label: 'Expected return', hint: 'Needed for returnable material.' }) + G.photoField('m-photo', 'Gate photo')) +
          '<details class="gt-more"><summary>Weights, e-way bill and other details</summary><div class="gt-two">' + f('date', { value: G.today() }) + (inn ? f('condition', { options: D.GATE_CONDITIONS }) : '') + f('gross', { label: 'Gross weight' }) + f('tare', { label: 'Tare weight' }) + '</div><p class="gt-code" id="m-net" aria-live="polite"></p>' + f('eway', { label: 'E-way bill or LR number' }) + (inn ? f('tpiDue', { label: 'TPI or load test valid until' }) : '') + '</details>' + (inn ? '</div>' : '') +
          '<div class="bp-msg" role="alert"></div><button class="bp-btn wide" type="submit">' + K.save + '</button></form><div id="m-last"></div>', '', kind) +
          card(inn ? 'Inward entries' : 'Outward entries', S.search('m-find', 'Search', S.pick('m-cat', inn ? 'Category' : 'Type', [['', 'All']].concat(D.GATE_CATEGORIES)) + G.between('m')) + '<div class="bp-row">' + button('m-tags', 'Print QR tags') + (G.whole() ? button('m-csv', 'Export CSV') : '') + '</div><div id="m-list"></div>') + '</div>';
        S.redraw('m-find', 'm-cat', 'm-from', 'm-to'); wire(kind, $('m-form')); if (arg) fill(kind, arg);
        $('m-tags').onclick = () => { const l = shown(kind).filter(r => r.ref); if (!l.length) return U.toast('No entry in this list has a number.'); P.show(G.tags(l.slice(0, 120))); if (l.length > 120) U.toast('The first 120 of ' + l.length + ' tags. Filter the list for the others.'); };
        if ($('m-csv')) $('m-csv').onclick = () => G.exportCsv(inn ? 'Inward' : 'Outward', shown(kind));
      },
      draw: () => {
        if (inn) { refill($('m-line'), lineOptions()); drawOrders(); } else { const l = freePasses(); $('m-pass-box').hidden = !l.length && !$('m-pass').value; refill($('m-pass'), '<option value="">None</option>' + l.map(p => '<option value="' + esc(p.passId) + '">' + esc(passText(p)) + '</option>').join('')); }
        refill($('f-description-l'), G.itemOptions()); drawLast(kind); drawList(kind);
      }
    });
  }
  /** What was entered a moment ago. An order can bring several items: they stand together, and all their tags are printed at once. */
  function drawLast(kind) {
    const l = (last[kind] || []).map(c => rowsOf(kind).find(x => x.recordId === c)).filter(Boolean), r = l[0], box = $('m-last'), tags = l.filter(x => x.ref);
    box.innerHTML = r ? '<div class="bp-note" style="margin-top:14px">' + l.map(x => G.ref(KIND[kind].table, x) + ' <b>' + esc(x.description) + '</b>, ' + esc(num(x.qty) + ' ' + x.unit) + W.state(x)).join('<br>') + '<div class="bp-row" style="margin-top:8px">' + (tags.length ? button('m-one', tags.length > 1 ? 'Print the ' + tags.length + ' tags' : 'Print the tag') : '') + (kind === 'outward' && !r.challan ? button('m-chl', 'Make the challan', '') : '') + '</div></div>' : '';
    if ($('m-one')) $('m-one').onclick = () => P.show(G.tags(tags)); if ($('m-chl')) $('m-chl').onclick = () => S.run('newchallan:out=' + r.recordId);
  }
  const shown = kind => S.newest(rowsOf(kind).filter(r => (!$('m-cat').value || r.category === $('m-cat').value) && G.within('m', r.date) && W.matches($('m-find').value, r.ref, r.party, r.vehicle, r.itemCode, r.description, r.eway, r.orderId, G.numberOf('Challans', r.challan), r.passId)), 'createdAt');
  const decision = r => { const a = r.ref && G.now().store[r.ref], c = r.challan && G.linked('Challans', r.challan), pass = r.passId || (c && c.passId); return pass ? tag('ok', 'On tool pass') : !a ? tag('warn', 'With Store') : tag(a.status === 'Rejected' ? 'bad' : 'ok', a.status); };
  const cancelText = 'The entry leaves the lists. It stays in the log with your reason, and its number is not used again.';
  function drawList(kind) {
    const t = KIND[kind].table, out = kind === 'outward';
    W.grid($('m-list'), { table: t, rows: shown(kind), page: 20, empty: 'No entry here.', cols: [{ name: 'ref', label: 'Entry', html: r => G.ref(t, r) + '<br><span class="bp-muted">' + esc(P.dmy(r.date)) + '</span>' }, { name: 'description', label: 'Item', html: r => '<b>' + esc(r.description) + '</b>' + (r.itemCode ? '<br><span class="bp-num">' + esc(r.itemCode) + '</span>' : '') }, { name: 'qty', num: true, html: r => esc(num(r.qty) + ' ' + r.unit) }, { name: 'party' }, { name: 'vehicle' }, { name: 'challan', label: out ? 'Challan' : 'Order or challan', html: r => r.orderId ? '<span class="bp-num">' + esc(r.orderId) + '</span>' : r.challan ? esc(G.numberOf('Challans', r.challan)) : r.noOrder ? tag('warn', 'No order') : '' }, { name: 'status', label: 'Store', html: decision }],
      actions: r => [['Open', () => openEntry(t, r.recordId)]].concat(out && !r.challan ? [['Make challan', () => S.run('newchallan:out=' + r.recordId)]] : [], G.whole() ? [['Edit', () => edit(t, r)], ['Cancel', () => W.cancel(t, r, cancelText)]] : []) });
  }
  const edit = (t, r) => W.record({ table: t, rec: r, title: 'Change ' + (r.ref || 'the entry'), what: 'The entry', options: { category: { options: D.GATE_CATEGORIES }, condition: { options: [['', 'Not set']].concat(D.GATE_CONDITIONS) }, unit: { options: D.BUY_UNITS } }, groups: [['Item', r.challan || r.passId || r.orderLineId || (G.now().store[r.ref]) ? [] : ['itemCode', 'description', 'qty', 'unit']], ['Entry', ['party', 'vehicle', 'category'].concat(t === 'Material_Inward' ? ['condition', 'tpiDue'] : ['expectedBack'], ['eway', 'gross', 'tare'])]].filter(g => g[1].length) });

  // ---------------------------------------------------------------- One form for both ways
  function wire(kind, form) {
    const e = form.elements, inn = kind === 'inward', chosen = () => inn && !$('m-line-box').hidden && $('m-line').value ? lineOf($('m-line').value) : null, pass = () => !inn && $('m-pass').value ? G.now().passes.find(p => p.passId === $('m-pass').value) : null;
    const show = () => {
      if (inn) sides(); const c = chosen(), p = pass(), i = c ? c.line : p ? { itemCode: p.itemId } : G.itemOf(e.description.value), tool = G.now().tool[i.itemCode];
      $('m-code').innerHTML = c ? 'Line of ' + esc(c.challan.ref || 'the challan') + ', ' + esc(num(C.pending(c.line)) + ' ' + c.line.unit) + ' still pending.' : tool ? 'Store item <b>' + esc(tool.itemId) + '</b>, counted in ' + esc(tool.uom) + '.' : e.description.value.trim() ? 'Not in the Store list. Store will match it.' : '';
      e.description.readOnly = !!(c || p); e.unit.disabled = !!(c || p); e.qty.readOnly = !!p;
      const g = Number(e.gross.value), w = Number(e.tare.value); $('m-net').innerHTML = e.gross.value.trim() && e.tare.value.trim() && isFinite(g) && isFinite(w) ? (g < w ? '<span class="bp-bad">The tare weight is above the gross weight.</span>' : 'Net weight <b>' + num(Math.round((g - w) * 1000) / 1000) + '</b>') : '';
    };
    const item = () => { if (chosen() || pass()) return; const i = G.itemOf(e.description.value); if (i.unit) e.unit.value = i.unit; };
    e.description.onchange = () => { item(); show(); };
    if (inn) $('m-line').onchange = () => { const c = chosen(); e.description.value = c ? c.line.description : ''; e.qty.value = c ? C.pending(c.line) : ''; if (c) { e.unit.value = c.line.unit; e.category.value = 'Returnable'; if (!e.party.value) e.party.value = (c.challan.receiver || {}).name || ''; } show(); };
    else $('m-pass').onchange = () => { const p = pass(), t = p && (G.now().tool[p.itemId] || {}); e.description.value = p ? p.itemId + ' ' + (t.name || '') : ''; e.qty.value = p ? p.qty : ''; if (p) { if (t.uom) e.unit.value = t.uom; e.party.value = p.issuedTo; e.expectedBack.value = p.due || ''; e.category.value = 'Returnable'; } show(); };
    form.addEventListener('input', show); if (inn) $('m-orders').addEventListener('change', () => { if (picked() !== 'challan') { $('m-line').value = ''; $('m-line').onchange(); } else show(); });
    let photo = null, code = '';
    /** The weights and the photo belong to the truck, so every entry of it gets them. */
    async function withPhoto(list) {
      code = X.uid(); photo = await G.photoOf('m-photo');
      return list.map((v, n) => { if (typeof v.gross === 'number' && typeof v.tare === 'number' && v.gross >= v.tare) v.net = Math.round((v.gross - v.tare) * 1000) / 1000; if (photo) v.photo = photo.code; return [KIND[kind].table, 'create', v, n ? {} : { code: code }]; });
    }
    W.form(form, { what: KIND[kind].what, send: G.save, build: async () => {
      const v = W.read(form, KIND[kind].table, FIELDS), c = chosen(), p = pass(), order = inn ? orderOf(picked()) : null, odd = v.vehicle ? C.vehicleWarning(v.vehicle) : 'No vehicle number. Type it, or save again if the material came by hand.';
      if (inn && buying() && !picked()) throw X.fail('BAD_INPUT', 'Choose the order that is on the truck, or that it came without an order.');
      if (inn && buying() && picked() === 'challan' && !c) throw X.fail('BAD_INPUT', 'Choose the line of the challan.', { fields: { } });
      const goods = order ? goodsOf(order, v) : null;
      if (!order && !(v.qty > 0)) throw X.fail('BAD_INPUT', 'Enter how much came. The quantity must be more than 0.', { fields: { qty: 'Quantity must be more than 0.' } });
      if (!inn && v.category === 'Returnable' && !v.expectedBack) throw X.fail('BAD_INPUT', 'Enter the expected return date.', { fields: { expectedBack: 'Enter the expected return date.' } });
      if (c && v.qty > C.pending(c.line)) throw X.fail('BAD_INPUT', 'Only ' + C.pending(c.line) + ' ' + c.line.unit + ' of this item is pending.', { fields: { qty: 'More than what is pending.' } });
      if (odd && seen !== kind + '|' + v.vehicle) { seen = kind + '|' + v.vehicle; throw X.fail('BAD_INPUT', odd, { fields: { vehicle: odd } }); }
      if (order) return withPhoto(goods);
      if (c) Object.assign(v, { challan: G.link(c.challan, 'ref'), lineId: G.link(c.line, 'lineId'), itemCode: c.line.itemCode || '', description: c.line.description, unit: c.line.unit });
      else { const i = p ? { itemCode: p.itemId, description: (G.now().tool[p.itemId] || {}).name || p.itemId } : G.itemOf(v.description); v.itemCode = i.itemCode; v.description = i.description; }
      if (p) v.passId = p.passId;
      return withPhoto([v]);
    }, after: () => { seen = ''; show(); }, done: a => {
      last[kind] = a.map(x => x.code); if (photo) G.keepPhoto(photo, code, 'Gate photo'); photo = null; if (a.length > 1) U.toast(a.length + ' items of the order were ' + (a[0].state === 'saved' ? 'saved.' : a[0].sending ? 'kept and are being sent.' : 'kept. They are sent when the internet is back.')); S.draw();
      if (a[0].state === 'saved' && kind === 'outward' && $('m-chl')) $('m-chl').focus();
    } });
  }
  /** Fills the open form. what: "line=code", "item=HF-010" or "tag=IN-0001". */
  function fill(kind, what) {
    const at = what.indexOf('='), key = what.slice(0, at), id = what.slice(at + 1), e = $('m-form').elements; S.draw();
    const choose = v => { const i = Array.from(document.querySelectorAll('#m-orders input')).find(x => x.value === v); if (i) { i.checked = true; sides(); } return !!i; };
    if (key === 'order') { const o = kind === 'inward' && G.now().buys.find(x => x.orderId === id); if (!o || !choose(o.recordId)) { U.toast('Nothing more is expected on ' + id + '.'); return false; } e.vehicle.focus(); return true; }
    if (key === 'line') { if (buying()) choose('challan'); $('m-line').value = id; $('m-line').onchange(); e.vehicle.focus(); return true; }
    const m = key === 'tag' ? G.now().inward.concat(G.now().outward).find(r => r.ref === id) : null, t = G.now().tool[id]; if (!m && !t) { U.toast(key === 'tag' ? G.missing(/^IN/.test(id) ? 'Material_Inward' : 'Material_Outward', 'ref', id) : id + ' is not on this device.'); return false; }
    if (kind === 'inward') { if (buying()) choose('none'); $('m-line').value = ''; $('m-line').onchange(); } else { $('m-pass').value = ''; $('m-pass').onchange(); }
    e.description.value = m ? (m.itemCode ? m.itemCode + ' ' : '') + m.description : t.itemId + ' ' + t.name; e.unit.value = m ? m.unit : t.uom; if (m) { e.qty.value = m.qty; if (m.category) e.category.value = m.category; }
    $('m-form').dispatchEvent(new Event('input')); e.qty.focus(); U.toast((m || t).name || m.description + ' is filled in. Check the quantity.'); return true;
  }

  // ---------------------------------------------------------------- One entry
  function openEntry(table, id) {
    const r = G.now()[kindOf(table)].find(x => x.recordId === id); if (!r) return;
    const c = r.challan && G.linked('Challans', r.challan), names = ['date', 'party', 'vehicle', 'category', 'itemCode', 'qty', 'unit', 'condition', 'eway', 'gross', 'tare', 'net', 'tpiDue', 'expectedBack', 'passId', 'orderId', 'noOrder', 'operator'].filter(n => D.field(table, n) && r[n] !== '' && r[n] !== undefined);
    const tool = G.now().tool[r.itemCode];
    U.openWindow(r.description, '<p>' + G.ref(table, r) + W.state(r) + ' ' + decision(r) + '</p><dl class="ad-dl">' + names.map(n => '<dt>' + esc(D.field(table, n).heading) + '</dt><dd>' + esc(W.show(table, n, r[n])) + '</dd>').join('') + (tool ? '<dt>Store item</dt><dd>' + esc(tool.itemId + ' ' + tool.name) + '</dd>' : '') + (r.challan ? '<dt>Challan</dt><dd>' + esc(G.numberOf('Challans', r.challan)) + '</dd>' : '') + '</dl><div class="bp-row" style="margin-top:16px">' +
      (r.ref ? button('e-tag', 'Print the QR tag', '') : '') + (c ? button('e-chl', 'Open the challan') : table === 'Material_Outward' ? button('e-new', 'Make the challan') : '') + (r.photo && G.whole() ? button('e-photo', 'View the photo') : '') + (r.ref ? button('e-in', 'Fill inward') + button('e-out', 'Fill outward') : '') + (G.whole() ? button('e-edit', 'Edit') + button('e-hist', 'History') : '') + '</div>', () => {
      const on = (n, fn) => { if ($(n)) $(n).onclick = fn; }, go = to => () => { U.closeWindow(true); S.run(to); };
      on('e-tag', () => P.show(G.tags([r]))); if (c) on('e-chl', go('challan:' + c.recordId)); on('e-new', go('newchallan:out=' + r.recordId)); on('e-in', go('inward:tag=' + r.ref)); on('e-out', go('outward:tag=' + r.ref)); on('e-edit', () => edit(table, r)); on('e-hist', () => W.history(table, r)); if ($('e-photo')) S.act('e-photo', G.showPhoto(r));
    });
  }
  Object.assign(G, { openEntry: openEntry, lineOf: lineOf, freePasses: freePasses, passText: passText, refill: refill,
    /** A scanned material or item code goes into the open form. Only these kinds may. */
    fillOpen: c => { const here = location.hash.slice(1).split(':')[0]; if (!KIND[here] || !['material', 'tool', 'order'].includes(c.type) || !$('m-form')) return false; fill(here, { tool: 'item=', order: 'order=', material: 'tag=' }[c.type] + c.id); return true; } });
  screen('inward'); screen('outward');
})(self);
