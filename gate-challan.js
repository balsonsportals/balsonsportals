/* BALSONS v2027 Main Gate Portal: Challan v4, from the first line to the closing. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, U = B.ui, W = B.work, P = B.docs, S = B.shell, G = B.gate, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS;
  const esc = B.paper.esc, $ = U.$, tag = W.tag, card = S.card, button = S.button, num = S.num, days = S.days, live = S.live;
  const state = c => tag(c.status === 'Open' || c.status === 'Partially Returned' ? 'run' : 'done', c.status), name = p => (p || {}).name || '';
  const due = c => c.type !== 'Returnable' ? 'Not returnable' : !G.isOpen(c) ? esc(P.dmy(c.expectedBack)) : days(c.expectedBack) < 0 ? tag('bad', -days(c.expectedBack) + ' day' + (days(c.expectedBack) === -1 ? '' : 's') + ' late') + '<br><span class="bp-muted">' + esc(P.dmy(c.expectedBack)) + '</span>' : S.expiry(c.expectedBack);
  const print = c => P.show(P.challan(c, c.items)), find = id => G.now().challans.find(c => c.recordId === id);

  // ---------------------------------------------------------------- All challans
  S.add('challans', 'Material challans', {
    open: (el, arg) => {
      el.innerHTML = '<div class="bp-row">' + button('c-new', 'New challan', '') + (G.whole() ? button('c-csv', 'Export CSV') + button('c-parties', 'Saved senders and receivers') : '') + '</div><div id="c-passes"></div>' + card('Challans', S.choice('c-state', 'Status', [['open', 'Open'], ['late', 'Late'], ['Returned', 'Returned'], ['Closed', 'Closed'], ['', 'All']], arg === 'all' ? '' : arg === 'late' ? 'late' : 'open') + S.search('c-find', 'Search', G.between('c')) + '<div id="c-list"></div>', '', 'challan');
      S.redraw('c-find', 'c-state', 'c-from', 'c-to'); $('c-new').onclick = () => S.run('newchallan'); if ($('c-csv')) { $('c-csv').onclick = () => G.exportCsv('Challans', shown()); $('c-parties').onclick = parties; }
    },
    draw: () => {
      const p = G.now().passes.filter(x => x.status === 'At gate'), every = G.now().challans;
      S.count('c-state', { open: every.filter(c => fits(c, 'open')).length, late: every.filter(c => fits(c, 'late')).length });
      $('c-passes').innerHTML = p.length ? card('Tool passes from Store, waiting for a challan (' + p.length + ')', '<ul class="bp-list">' + p.map(x => '<li class="bp-row gt-line"><span><b>' + esc(x.passId) + '</b><br><span class="bp-muted">' + esc(G.passText(x).slice(x.passId.length + 2) + (x.due ? ', back ' + P.dmy(x.due) : '')) + '</span></span><button type="button" class="bp-btn soft" data-go="newchallan:pass=' + esc(x.passId) + '">Make the challan</button></li>').join('') + '</ul>') : '';
      W.grid($('c-list'), { table: 'Challans', rows: shown(), page: 20, empty: 'No challan here.', cols: [{ name: 'ref', html: c => G.ref('Challans', c) + '<br><span class="bp-muted">' + esc(P.dmy(c.date)) + '</span>' }, { name: 'receiver', label: 'To', html: c => esc(name(c.receiver)) }, { name: 'vehicle' }, { name: 'items', label: 'Items', html: c => esc(P.unitTotals(c.items)) + came(c) }, { name: 'expectedBack', html: due }, { name: 'status', html: state }],
        actions: c => (G.isOpen(c) ? [['Take back', () => S.run('challan:' + c.recordId)]] : [['Open', () => S.run('challan:' + c.recordId)]]).concat([['Print', () => print(c)]]) });
    }
  });
  const fits = (c, s) => !s || (s === 'open' ? G.isOpen(c) || (c.type !== 'Returnable' && c.status === 'Open') : s === 'late' ? G.isOpen(c) && days(c.expectedBack) < 0 : c.status === s);
  /** How much of a returnable challan is back, as a bar and in words. */
  function came(c) {
    if (c.type !== 'Returnable' || !c.items.length) return '';
    const sum = f => Math.round(c.items.reduce((n, i) => n + f(i), 0) * 1000) / 1000, one = new Set(c.items.map(i => i.unit)).size === 1, all = one ? sum(i => i.qty) : c.items.length, back = one ? sum(i => i.receivedBack || 0) : c.items.length - c.open.length;
    return '<div class="gt-came"><i><b style="width:' + Math.min(100, Math.round(back / all * 100)) + '%"></b></i><span>' + esc(num(back) + ' of ' + num(all) + (one ? '' : ' items')) + ' back</span></div>';
  }
  const shown = () => { const s = $('c-state').value; return S.newest(G.now().challans.filter(c => fits(c, s) && G.within('c', c.date) && W.matches($('c-find').value, c.ref, c.vehicle, c.type, name(c.receiver), name(c.sender), c.passId, c.items.map(i => i.description).join(' '))), 'createdAt'); };

  // ---------------------------------------------------------------- Senders and receivers that are kept
  const saved = () => live('Parties').sort((a, b) => a.name.localeCompare(b.name));
  function parties() {
    U.openWindow('Saved senders and receivers', '<div id="p-list"></div><p>' + button('p-add', 'Add one') + '</p>', () => {
      const edit = r => W.record({ table: 'Parties', rec: r, title: r ? 'Change ' + r.name : 'Add a sender or receiver', what: 'The address', groups: [['Company', ['name', 'gstin', 'address']]] });
      W.grid($('p-list'), { table: 'Parties', rows: saved(), empty: 'Nothing is saved yet. Tick "Save for the next challan" on a new challan.', cols: [{ name: 'name', html: p => '<b>' + esc(p.name) + '</b>' }, { name: 'address' }, { name: 'gstin' }], actions: p => [['Edit', () => edit(p)], ['Remove', () => W.cancel('Parties', p, 'It is no longer offered on a new challan. Challans that were made with it do not change.')]] });
      $('p-add').onclick = () => edit(null);
    });
  }
  const PARTY = { receiver: 'To', sender: 'From' };
  /** The fields of one side. id: the start of the field names, x: what stands in them. */
  const partyHtml = (id, k, x, keep) => '<fieldset><legend>' + PARTY[k] + '</legend>' + (keep ? '<div class="bp-field"><label for="' + id + k + '-pick">Saved address</label><select id="' + id + k + '-pick"></select></div>' : '') + U.field(id + k + '-name', 'Name', { value: x.name, max: 200 }) + '<div class="bp-field"><label for="' + id + k + '-address">Address</label><textarea id="' + id + k + '-address" rows="2" maxlength="400">' + esc(x.address || '') + '</textarea></div>' + U.field(id + k + '-gstin', 'GSTIN', { value: x.gstin, required: false, max: 15, plain: true }) + (keep ? '<label class="gt-check"><input type="checkbox" id="' + id + k + '-keep"> Save for the next challan</label>' : '') + '</fieldset>';
  const readParty = (id, k) => { const g = U.val(id + k + '-gstin').toUpperCase(); if (g && !C.gstinOk(g)) throw X.fail('BAD_INPUT', 'The GSTIN under ' + PARTY[k] + ' is not correct.'); return { name: U.val(id + k + '-name'), address: U.val(id + k + '-address'), gstin: g }; };

  // ---------------------------------------------------------------- A new challan
  let rows = 0, from = null;                                            // from: the outward entry that this challan is made of
  S.add('newchallan', 'New challan', {
    open: (el, arg) => {
      const L = P.letterhead(), f = (n, o) => W.input('Challans', n, o); from = null;
      el.innerHTML = '<div id="n-from"></div>' + card('Challan v4', '<form id="n-form" class="gt-form"><div class="bp-field" id="n-pass-box" hidden><label for="n-pass">Tool pass from Store</label><select id="n-pass"></select><small>Choose it when a Store item leaves on this challan. The return then goes back to Store.</small></div><div class="ad-fields">' + f('type', { required: true }) + f('vehicle', { placeholder: 'OD02ZT4455', list: S.names('Challans', 'vehicle', G.now().vehicles.map(v => v.vehicle)) }) + f('expectedBack', { value: G.plusDays(30) }) + f('date', { value: G.today() }) + '</div>' +
        '<fieldset><legend>Items, up to 12</legend><datalist id="n-items"></datalist><div id="n-rows"></div><div class="bp-row">' + button('n-more', 'Add a line') + '<span class="bp-muted" id="n-total"></span></div></fieldset><div class="gt-sides">' + partyHtml('n-', 'receiver', L.to || {}, true) + partyHtml('n-', 'sender', L.from || {}, true) + '</div>' + f('note', { value: L.note }) + '<p class="bp-muted">The number is given when you save. It cannot be typed.</p><div class="bp-msg" role="alert"></div><button class="bp-btn wide" type="submit">Save the challan</button></form>', '', 'challan');
      rows = 0; addRow(); addRow(); addRow();
      const form = $('n-form'), e = form.elements; $('n-more').onclick = addRow;
      e.type.onchange = () => { e.expectedBack.closest('.bp-field').hidden = e.type.value !== 'Returnable'; };
      form.addEventListener('input', total);
      ['receiver', 'sender'].forEach(k => { const el2 = $('n-' + k + '-pick'); el2.onchange = () => { const v = el2.value, x = v ? saved().find(p => p.recordId === v) : (k === 'receiver' ? L.to : L.from) || {}; if (!x) return; ['name', 'address', 'gstin'].forEach(n => { $('n-' + k + '-' + n).value = x[n] || ''; }); $('n-' + k + '-keep').checked = false; }; });
      $('n-pass').onchange = () => { const p = G.now().passes.find(x => x.passId === $('n-pass').value); if (p) usePass(p); };
      let code = '', odd = '';
      W.form(form, { what: 'The challan', keep: true, send: G.save, build: () => {
        const v = W.read(form, 'Challans', ['date', 'type', 'vehicle', 'expectedBack', 'note']), items = typed(), warn = v.vehicle ? C.vehicleWarning(v.vehicle) : 'No vehicle number. Type it, or save again if the material leaves by hand.';
        if (v.type !== 'Returnable') v.expectedBack = ''; else if (!v.expectedBack) throw X.fail('BAD_INPUT', 'Enter the expected return date.', { fields: { expectedBack: 'Enter the expected return date.' } });
        if (!items.length) throw X.fail('BAD_INPUT', 'Add at least one item.'); const bad = items.find(i => !(i.qty > 0)); if (bad) throw X.fail('BAD_INPUT', 'Enter the quantity of "' + bad.description + '".');
        const pass = $('n-pass').value && G.now().passes.find(p => p.passId === $('n-pass').value), out = pass ? items.reduce((n, i) => n + (i.itemCode === pass.itemId ? i.qty : 0), 0) : 0; if (pass && out > pass.qty) throw X.fail('BAD_INPUT', 'Store released only ' + pass.qty + ' of ' + pass.itemId + ' with ' + pass.passId + '. Ask Store for another pass.');
        if (warn && odd !== 'x' + v.vehicle) { odd = 'x' + v.vehicle; throw X.fail('BAD_INPUT', warn, { fields: { vehicle: warn } }); }
        code = X.uid(); const keep = [], sides = {};
        ['receiver', 'sender'].forEach(k => { const x = sides[k] = readParty('n-', k); if (!x.name) throw X.fail('BAD_INPUT', 'Enter the name under ' + PARTY[k] + '.'); if ($('n-' + k + '-keep').checked && !keep.some(y => y[2].name.toLowerCase() === x.name.toLowerCase())) { const was = saved().find(p => p.name.toLowerCase() === x.name.toLowerCase()); if (!was) keep.push(['Parties', 'create', Object.assign({}, x)]); else if (G.whole()) keep.push(['Parties', 'update', { address: x.address, gstin: x.gstin }, { recordId: was.recordId }]); } });
        return [['Challans', 'create', Object.assign(v, { passId: $('n-pass').value, outwardRef: from ? G.link(from, 'ref') : '' }, sides), { code: code }]].concat(items.map(i => ['Challan_Items', 'create', Object.assign({ ref: '@' + code }, i)]), keep);
      }, done: () => { S.run('challan:' + code); } });
      if (arg) { const at = arg.indexOf('='), id = arg.slice(at + 1); if (arg.slice(0, at) === 'pass') { const p = G.now().passes.find(x => x.passId === id && x.status === 'At gate'); if (p) usePass(p); else U.toast(id + ' is not waiting at the Gate.'); } else { const o = G.now().outward.find(x => x.recordId === id); if (o) useEntry(o); } } else e.type.onchange();
    },
    draw: () => {
      const used = $('n-pass').value, wait = G.now().passes.filter(p => p.status === 'At gate' && (p.passId === used || from || !G.now().outward.some(o => o.passId === p.passId))); $('n-pass-box').hidden = !wait.length && !used;
      G.refill($('n-pass'), '<option value="">None</option>' + wait.map(p => '<option value="' + esc(p.passId) + '">' + esc(G.passText(p)) + '</option>').join('')); G.refill($('n-items'), G.itemOptions());
      ['receiver', 'sender'].forEach(k => G.refill($('n-' + k + '-pick'), '<option value="">Usual address</option>' + saved().map(p => '<option value="' + esc(p.recordId) + '">' + esc(p.name) + '</option>').join('')));
    }
  });
  function addRow() {
    if (rows >= 12) return; const n = ++rows; $('n-more').hidden = n >= 12;
    $('n-rows').insertAdjacentHTML('beforeend', '<div class="ad-line"><span>' + n + '</span><input aria-label="Description of line ' + n + '" list="n-items" maxlength="200" placeholder="Description" data-d><input aria-label="Quantity of line ' + n + '" inputmode="decimal" placeholder="Qty" data-q><select aria-label="Unit of line ' + n + '" data-u>' + D.UNITS.map(u => '<option' + (u === 'NOS' ? ' selected' : '') + '>' + u + '</option>').join('') + '</select></div>');
    const r = $('n-rows').lastElementChild, d = r.querySelector('[data-d]'); d.onchange = () => { const i = G.itemOf(d.value); if (i.unit) { r.querySelector('[data-u]').value = i.unit; total(); } };
  }
  const typed = () => Array.from($('n-rows').children).map(r => { const i = G.itemOf(r.querySelector('[data-d]').value); return { itemCode: i.itemCode, description: i.description, qty: C.clean({ type: 'n' }, r.querySelector('[data-q]').value), unit: r.querySelector('[data-u]').value }; }).filter(i => i.description);
  const total = () => { const l = typed(); $('n-total').textContent = l.length ? l.length + ' line' + (l.length === 1 ? '' : 's') + ', total ' + P.unitTotals(l) : ''; };
  const firstRow = (d, q, u) => { const r = $('n-rows').firstElementChild; r.querySelector('[data-d]').value = d; r.querySelector('[data-q]').value = q; if (u) r.querySelector('[data-u]').value = u; total(); };
  function useSide(k, to) { if (!to) return; const x = saved().find(p => p.name.toLowerCase() === to.toLowerCase()), usual = P.letterhead().to || {}; if (!x && String(usual.name || '').toLowerCase() === to.toLowerCase()) return; $('n-' + k + '-name').value = to; $('n-' + k + '-address').value = x ? x.address : ''; $('n-' + k + '-gstin').value = x ? x.gstin : ''; }
  function usePass(p) {
    const e = $('n-form').elements, t = G.now().tool[p.itemId] || {}; S.draw(); if (!Array.from($('n-pass').options).some(o => o.value === p.passId)) $('n-pass').insertAdjacentHTML('beforeend', '<option value="' + esc(p.passId) + '">' + esc(G.passText(p)) + '</option>');
    $('n-pass').value = p.passId; $('n-pass-box').hidden = false; e.type.value = 'Returnable'; e.type.onchange(); e.expectedBack.value = p.due || e.expectedBack.value; useSide('receiver', p.issuedTo); firstRow(p.itemId + ' ' + (t.name || ''), p.qty, t.uom);
  }
  /** One tap on an outward entry fills the whole challan. Consumables do not come back. */
  function useEntry(o) {
    if (o.challan) { U.toast('This entry already stands on ' + G.numberOf('Challans', o.challan) + '.'); return; }
    const e = $('n-form').elements, p = o.passId && G.now().passes.find(x => x.passId === o.passId); from = o; if (p) usePass(p);
    e.type.value = o.category === 'Consumables' ? 'Non-Returnable' : 'Returnable'; e.type.onchange(); e.vehicle.value = o.vehicle || ''; e.date.value = o.date > G.today() ? G.today() : o.date; if (o.expectedBack) e.expectedBack.value = o.expectedBack; useSide('receiver', o.party); firstRow((o.itemCode ? o.itemCode + ' ' : '') + o.description, o.qty, o.unit);
    $('n-from').innerHTML = '<div class="bp-note">This challan is made from the outward entry ' + G.ref('Material_Outward', o) + '. Check it and save.</div>';
  }

  // ---------------------------------------------------------------- One challan
  let shownId = '';
  S.add('challan', 'Challan', {
    open: (el, id) => { shownId = id; el.innerHTML = '<div id="o-head"></div><div id="o-back"></div><div id="o-items"></div><div id="o-moves"></div>'; },
    draw: () => {
      const c = find(shownId), head = $('o-head'); if (!c) { const gone = B.records.find('Challans', 'recordId', shownId); head.innerHTML = '<div class="bp-note warn">' + (gone ? '<b>' + esc(gone.ref || 'This challan') + ' was cancelled.</b> Nothing may leave with it.' : 'This challan is not on this device.') + ' <button type="button" class="bp-link" data-go="challans:all">All challans</button></div>'; ['o-back', 'o-items', 'o-moves'].forEach(i => { $(i).innerHTML = ''; }); return; }
      const may = G.whole(), closed = c.status === 'Closed', open = !closed && c.status !== 'Returned', none = !c.items.some(i => i.receivedBack > 0);
      head.innerHTML = card(c.ref || 'No number yet', '<p>' + state(c) + W.state(c) + ' ' + esc(c.type || '') + '</p><dl class="ad-dl">' + [['Date', esc(P.dmy(c.date))], ['Vehicle', esc(c.vehicle)], ['Expected back', due(c)], ['To', esc(name(c.receiver))], ['From', esc(name(c.sender))], ['Tool pass', esc(c.passId)], ['Outward entry', esc(G.numberOf('Material_Outward', c.outwardRef))]].filter(x => x[1]).map(x => '<dt>' + x[0] + '</dt><dd>' + x[1] + '</dd>').join('') + '</dl><div class="bp-row" style="margin-top:16px">' + button('o-print', 'Preview and print', '') + button('o-wa', 'Send by WhatsApp') + (G.isOpen(c) && days(c.expectedBack) < 0 ? button('o-remind', 'Remind') : '') + (may && !closed ? button('o-edit', 'Edit') + button('o-close', 'Close the challan') : '') + (may && open && none ? button('o-cancel', 'Cancel') : '') + (may ? button('o-hist', 'History') : '') + '</div>' + (may ? '' : '<p class="bp-muted">Closing, changing and cancelling need the Full access mode.</p>'));
      const on = (i, fn) => { if ($(i)) $(i).onclick = fn; }; on('o-print', () => print(find(shownId))); on('o-wa', () => G.whatsApp(G.challanText(c))); on('o-remind', () => G.remind(c)); on('o-edit', () => edit(c)); on('o-close', () => close(c)); on('o-cancel', () => W.cancel('Challans', c)); on('o-hist', () => W.history('Challans', c));
      backForm(c);
      if (!$('o-items').querySelector('.bp-editing')) {
        if (!$('oi-list')) $('o-items').innerHTML = card('Items', '<div id="oi-list"></div><p class="bp-muted" id="oi-sum"></p><div id="oi-add"></div>');
        W.grid($('oi-list'), { table: 'Challan_Items', rows: c.items, cols: [{ name: 'line', html: i => esc(i.line || c.items.indexOf(i) + 1) }, { name: 'description', edit: may && open }, { name: 'qty', num: true, edit: may && open, html: i => esc(num(i.qty) + ' ' + i.unit) }, { name: 'receivedBack', num: true, html: i => esc(num(i.receivedBack || 0)) }, { name: 'pending', label: 'Pending', num: true, html: i => c.type !== 'Returnable' ? '\u2014' : C.pending(i) > 0 ? '<b>' + esc(num(C.pending(i))) + '</b>' : tag('ok', 'Complete') }], actions: i => may && open && !i.receivedBack && c.items.length > 1 ? [['Remove', r => W.cancel('Challan_Items', r, 'The line is taken off the challan. It stays in the log.')]] : [] });
        $('oi-sum').textContent = 'Total ' + P.unitTotals(c.items) + (c.type === 'Returnable' ? '. Still to come back ' + P.unitTotals(c.open.map(i => ({ qty: C.pending(i), unit: i.unit }))) + '.' : '');
        $('oi-add').innerHTML = may && open && c.items.length < 12 ? button('oi-new', 'Add an item') : ''; on('oi-new', () => W.record({ table: 'Challan_Items', data: { ref: G.link(c, 'ref') }, title: 'Add an item', what: 'The item', options: { description: { list: G.itemNames() }, unit: { value: 'NOS', required: true, options: D.UNITS } }, groups: [['Item', ['description', 'qty', 'unit']]] }));
      }
      const moves = S.newest(G.now().inward.filter(m => m.challan && (m.challan === c.ref || m.challan === '@' + c.recordId)), 'createdAt');
      $('o-moves').innerHTML = moves.length ? card('What came back (' + moves.length + ')', '<ul class="bp-list">' + moves.map(m => '<li>' + G.ref('Material_Inward', m) + W.state(m) + ' <b>' + esc(m.description) + '</b>, ' + esc(num(m.qty) + ' ' + m.unit) + '<br><span class="bp-muted">' + esc([P.dmy(m.date), m.vehicle, m.operator].filter(Boolean).join(', ')) + '</span></li>').join('') + '</ul>') : '';
    }
  });
  /** All pending lines at once. Each one with a quantity becomes its own inward entry. */
  function backForm(c) {
    const box = $('o-back'), about = c.recordId + '|' + c.open.map(i => i.recordId + ':' + C.pending(i)).join('|'); if (!G.isOpen(c) || !c.open.length) { box.innerHTML = ''; box.dataset.about = ''; return; }
    if (box.dataset.about === about) return; box.dataset.about = about;
    box.innerHTML = card('Material came back', '<form id="b-form" class="gt-form"><p class="bp-muted">Write how much came back today. Leave a line empty when nothing came.</p>' + c.open.map((i, k) => '<div class="gt-back"><label for="b-' + k + '"><b>' + esc(i.description) + '</b><br><span class="bp-muted">' + esc(num(C.pending(i)) + ' ' + i.unit) + ' pending</span></label><input id="b-' + k + '" inputmode="decimal" autocomplete="off" placeholder="0"><button type="button" class="bp-btn soft" data-all="' + k + '" aria-label="All of ' + esc(i.description) + ' came back">All</button></div>').join('') + '<div class="gt-two">' + W.input('Material_Inward', 'vehicle', { id: 'b-vehicle', list: S.names('Vehicles', 'vehicle'), placeholder: 'OD02ZT4455' }) + W.input('Material_Inward', 'condition', { id: 'b-condition', options: D.GATE_CONDITIONS }) + '</div><div class="bp-msg" role="alert"></div><button class="bp-btn wide" type="submit">Save what came back</button></form>', '', 'back');
    box.querySelectorAll('[data-all]').forEach(b => { b.onclick = () => { $('b-' + b.dataset.all).value = C.pending(c.open[b.dataset.all]); }; });
    let odd = '';
    W.form($('b-form'), { what: 'What came back', keep: true, send: G.save, build: () => {
      const v = W.read($('b-form'), 'Material_Inward', ['vehicle', 'condition']), now = find(c.recordId), l = c.open.map((i, k) => [i, C.clean({ type: 'n' }, $('b-' + k).value)]).filter(x => x[1] !== '' && x[1] !== 0);
      if (!l.length) throw X.fail('BAD_INPUT', 'Write a quantity on at least one line.');
      l.forEach(x => { const p = C.pending(now.items.find(i => i.recordId === x[0].recordId) || x[0]); if (!(x[1] > 0)) throw X.fail('BAD_INPUT', 'The quantity of "' + x[0].description + '" must be a number above 0.'); if (x[1] > p) throw X.fail('BAD_INPUT', 'Only ' + p + ' ' + x[0].unit + ' of "' + x[0].description + '" is pending.'); });
      const warn = v.vehicle && C.vehicleWarning(v.vehicle); if (warn && odd !== v.vehicle) { odd = v.vehicle; throw X.fail('BAD_INPUT', warn, { fields: { vehicle: warn } }); }
      return l.map(x => ['Material_Inward', 'create', { date: G.today(), party: name(c.receiver) || 'Not noted', vehicle: v.vehicle, condition: v.condition, category: 'Returnable', itemCode: x[0].itemCode || '', description: x[0].description, qty: x[1], unit: x[0].unit, challan: G.link(c, 'ref'), lineId: G.link(x[0], 'lineId') }]);
    }, done: () => { box.dataset.about = ''; S.draw(); } });
  }
  function edit(c) {
    U.openWindow('Change ' + (c.ref || 'the challan'), '<form><div class="bp-two">' + ['vehicle'].concat(c.type === 'Returnable' ? ['expectedBack'] : []).map(n => W.input('Challans', n, { id: 'w-' + n, value: c[n] })).join('') + '</div>' + partyHtml('w-', 'receiver', c.receiver || {}) + partyHtml('w-', 'sender', c.sender || {}) + W.input('Challans', 'note', { id: 'w-note', value: c.note }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save</button></form>', box => {
      const f = box.querySelector('form');
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        W.mark(f); const v = Object.assign(W.read(f, 'Challans', ['vehicle', 'expectedBack', 'note']), { receiver: readParty('w-', 'receiver'), sender: readParty('w-', 'sender') }), data = {}, same = (a, b) => ['name', 'address', 'gstin'].every(n => ((a || {})[n] || '') === ((b || {})[n] || ''));
        Object.keys(v).forEach(n => { if (PARTY[n] ? !same(v[n], c[n]) : v[n] !== (c[n] || '')) data[n] = v[n]; }); if (!Object.keys(data).length) { U.closeWindow(true); return; }
        try { const a = await W.send([['Challans', 'update', data, { recordId: c.recordId }]]); U.closeWindow(true); U.toast(U.outcome(a[0], 'The challan')); } catch (e) { W.mark(f, e.fields); throw e; }
      });
    });
  }
  const close = c => W.ask('Close ' + (c.ref || 'the challan'), c.open.length ? C.many(c.open.length, 'line is', 'lines are') + ' still pending: ' + c.open.map(i => i.description + ' ' + C.pending(i) + ' ' + i.unit).join(', ') + '. Close it only if they will not come back, and give the reason.' : 'Everything is settled. The challan is closed and can no longer be changed.', 'Close the challan', async why => U.outcome((await W.send([['Challans', 'update', { status: 'Closed' }, { recordId: c.recordId, reason: why }]]))[0], 'The challan'), { noReason: !c.open.length, calm: !c.open.length });
})(self);
