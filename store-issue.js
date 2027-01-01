/* BALSONS v2027 Store Portal: issue, returns, crew kits, tool passes and the entries of the Main Gate. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, T = B.store, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, live = S.live, card = S.card, button = S.button, num = S.num, days = S.days;
  const TABS = [['Issue a tool', 'issue'], ['Crew kits', 'kits'], ['Loans and returns', 'loans'], ['Tool passes', 'passes'], ['Gate entries', 'gate']];
  const closed = el => { el.insertAdjacentHTML('beforeend', '<div class="bp-note">You can look at this screen. Changes need the Full access or the Storekeeper mode.</div>'); };

  // ---------------------------------------------------------------- Signature of the receiver, taken in the form
  const signHtml = '<div class="bp-field"><label for="is-pad">Signature of the receiver <span class="bp-muted">(can be left empty)</span></label><canvas class="bp-sign" id="is-pad" width="1000" height="300"></canvas><button type="button" class="bp-link" id="is-wipe">Clear the signature</button></div>';
  let pad = null; const startPad = () => { pad = U.signPad($('is-pad')); $('is-wipe').onclick = pad.wipe; };
  /** Saves the picture under the code that the loans already carry. first: the code of the first loan. */
  const keepSign = (sign, first, w, summary) => R.upload(pad.picture(w.name + '  |  ' + w.empId), { kind: 'signOff', signer: w.name, signerRole: 'Receiver', documentType: 'Tool issue slip', reference: '@' + first, summary: summary.slice(0, 1900) }, sign);
  async function printPass(l) {
    let picture = '';
    if (l.signature && X.connected()) { try { picture = (await X.call('openFile', { kind: 'signOff', recordId: l.signature }, 120000)).file; } catch (e) { /* printed with an empty line */ } }
    P.show(T.loanPass(l, picture));
  }

  // ---------------------------------------------------------------- Issue one tool
  let last = null, sending = false;                                    // sending: the stock may already be lower because of this very issue
  S.add('issue', 'Issue & Return', {
    open: (el, id) => {
      el.innerHTML = S.tabs(TABS, 'issue');
      if (!T.keeps()) { closed(el); return; }
      el.insertAdjacentHTML('beforeend', '<div class="ad-side st-issue">' + card('Quick scan', '<form id="qs"><div class="bp-field"><label for="qs-in">Scanner or typed code</label><input id="qs-in" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Item or worker card"><small>A USB scanner types here and presses Enter by itself.</small></div><div class="bp-row"><button class="bp-btn" type="submit">Look up</button>' + button('qs-cam', 'Use the camera') + '</div><p class="bp-msg calm" id="qs-msg" role="status"></p></form><div id="is-last"></div>', '', 'issue') +
        card('Issue a tool', '<form id="is-form">' + T.itemList() + T.peopleList() + '<div class="bp-two">' + T.choose('is-item', 'Item', 'all-items') + W.input('Loans', 'qty', { id: 'is-qty', value: 1 }) + '</div><div id="is-lock" role="alert"></div><div class="bp-two">' + T.choose('is-emp', 'Receiver', 'all-people') + W.input('Loans', 'due', { id: 'is-due', value: T.plusDays(7), required: true }) + W.input('Loans', 'site', { id: 'is-site', required: true, list: T.sites() }) + W.input('Loans', 'zone', { id: 'is-zone', label: 'Work bay', list: S.names('Loans', 'zone').slice(0, 40) }) + '</div>' + signHtml + '<div class="bp-msg" role="alert"></div><button class="bp-btn wide" type="submit" id="is-go">Issue the tool</button></form>') + '</div>');
      startPad(); const f = $('is-form');
      $('is-item').oninput = $('is-emp').oninput = $('is-qty').oninput = check; if (id) { const t = T.item(id); $('is-item').value = t ? t.itemId + ' ' + t.name : id; } check();
      $('qs').onsubmit = e => { e.preventDefault(); const v = $('qs-in').value.trim(); if (v) { scanned(B.qr.read(v), v); $('qs-in').value = ''; } }; $('qs-cam').onclick = () => U.scan();
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        W.mark(f);
        const t = T.needItem('is-item'), w = T.needPerson('is-emp'), v = W.read(f, 'Loans', ['qty', 'due', 'site', 'zone']), bad = C.issueProblem(t, w, v.qty); if (bad) throw X.fail('BAD_INPUT', bad);
        if (v.due && v.due < T.today()) throw X.fail('BAD_INPUT', 'The return date cannot be in the past.');
        const code = X.uid(), sign = pad.signed() ? X.uid() : ''; let a; sending = true;
        try {
          a = (await W.send([['Loans', 'create', Object.assign(v, { itemId: t.itemId, empId: w.empId, issued: new Date(X.now()).toISOString(), signature: sign }), { code: code }]]))[0];
          if (sign) await keepSign(sign, code, w, num(v.qty) + ' ' + t.uom + ' of ' + t.itemId + ' ' + t.name);
        } catch (e) { sending = false; if (f.isConnected) { W.mark(f, e.fields); check(); } throw e; }
        sending = false; last = code; U.clean(); U.toast(U.outcome(a, 'The issue'));
        if (f.isConnected) { $('is-item').value = ''; $('is-qty').value = 1; pad.wipe(); check(); $('qs-in').focus(); } S.draw();
      });
    },
    draw: () => {
      const box = $('is-last'); if (!box) return; check(); const l = last && live('Loans').find(x => x.recordId === last);
      box.innerHTML = l ? '<div class="bp-note" style="margin-top:14px"><b>' + esc(l.loanId || 'No number yet') + '</b><br>' + esc(num(l.qty) + ' x ' + ((T.item(l.itemId) || {}).name || l.itemId)) + ' to ' + esc(T.nameOf(l.empId)) + '</div>' + (l.loanId ? button('is-pass', 'Print the gate pass') : '') : '';
      if ($('is-pass')) S.act('is-pass', () => printPass(l));
    }
  });
  /** Says at once why this tool cannot go out. */
  function check() {
    if (sending) return;
    const t = T.typedItem('is-item'), w = T.typedPerson('is-emp'), box = $('is-lock'), lock = t && C.lockedWhy(t), qty = Number($('is-qty').value);
    $('is-item-i').innerHTML = t ? '<span class="st-thumb">' + T.face(t) + '</span><b>' + esc(t.name) + '</b>, ' + (t.qty === C.TBD ? 'in store TBD' : T.checkState(t) === 'list' ? (t.qty ? 'in the book ' + esc(num(t.qty) + ' ' + t.uom) + '. ' : '') + '<span class="bp-need">The stock is not entered yet. Look at the shelf first.</span>' : 'in store ' + esc(num(t.qty) + ' ' + t.uom)) : '';
    const pic = $('is-item-i').querySelector('button'); if (pic) pic.onclick = () => T.showPicture(t); T.showFaces($('is-item-i'));
    $('is-emp-i').innerHTML = w ? '<b>' + esc(w.name) + '</b>' + (w.dept ? ', ' + esc(w.dept) : '') + (w.status !== 'Active' ? ' ' + tag('bad', w.status) : '') : '';
    const more = t && !lock ? C.issueProblem(t, w || null, qty) : lock;
    box.innerHTML = more ? '<div class="bp-note bad"><b>Locked.</b> ' + esc(more) + (C.certState(t) === 'expired' ? ' <button type="button" class="bp-link" data-go="item:' + esc(t.itemId) + '">Renew the certificate</button>' : '') + '</div>' : t && C.certState(t) === 'missing' ? '<div class="bp-note warn">This item needs a certificate, and no date is entered yet.</div>' : '';
    $('is-go').disabled = !!more;
  }
  /** What a scan does: an item or a worker goes into the open form, a pass opens its record. */
  function scanned(c) {
    const here = location.hash.slice(1).split(':')[0], say = x => { if ($('qs-msg')) $('qs-msg').textContent = x; else U.toast(x); };
    if (c.type === 'tool' || c.type === 'worker') {
      const hit = c.type === 'tool' ? T.item(c.id) : T.person(c.id), field = { issue: ['is-item', 'is-emp'], kits: ['', 'is-emp'], passes: ['tp-item', ''] }[here], id = field && field[c.type === 'tool' ? 0 : 1];
      if (!hit) { say(c.id + ' is not in the list on this device.'); return; }
      if (id && $(id)) { $(id).value = (hit.itemId || hit.empId) + ' ' + hit.name; $(id).dispatchEvent(new Event('input', { bubbles: true })); say(hit.name + (c.type === 'tool' ? ' is chosen.' : ' receives it.')); return; }
      if (c.type === 'tool') S.run('item:' + c.id); else { S.run('loans'); setTimeout(() => { if ($('l-find')) { $('l-find').value = hit.name; $('l-show').value = 'open'; S.draw(); } }, 80); }
      return;
    }
    if (c.type === 'pass') { S.run(/^LN-/.test(c.id) ? 'loans' : 'passes'); setTimeout(() => { const f = $(/^LN-/.test(c.id) ? 'l-find' : 'p-find'); if (f) { f.value = c.id; S.draw(); } }, 80); return; }
    if (c.type === 'material') { S.run('gate'); return; }
    say('This is not an item, a worker card or a pass.');
  }

  // ---------------------------------------------------------------- Crew kits
  let kit = '', ticks = null, tally = () => {};                         // tally writes the number of ticks on the button
  const kits = () => live('Kits').sort((a, b) => a.name.localeCompare(b.name)), itemsOf = k => (k.kitItems || []).map(id => T.item(id) || { itemId: id, name: 'no longer in the list', status: 'Cancelled', qty: 0 });
  const whole = () => { if ($('k-all')) W.allTicks($('k-all'), () => Array.from($('k-rows').querySelectorAll('[data-id]'))); };
  const stopped = t => C.lockedWhy(t) || (t.qty < 1 ? 'Nothing in store.' : '');
  S.add('kits', 'Crew kits', {
    open: el => {
      ticks = null; el.innerHTML = S.tabs(TABS, 'kits') + (T.keeps() ? '<div class="bp-row">' + button('k-add', 'Add a kit') + '</div>' : '') + '<div class="ad-tiles" id="k-list"></div><div id="k-one"></div>'; if (!T.keeps()) closed(el);
      if ($('k-add')) $('k-add').onclick = () => editKit(null);
      $('k-list').onclick = e => { const b = e.target.closest('[data-kit]'); if (b) { kit = b.dataset.kit; ticks = null; $('k-one').dataset.for = ''; S.draw(); } };
    },
    draw: () => {
      const all = kits(), k = all.find(x => x.recordId === kit) || all[0], box = $('k-one'); kit = k ? k.recordId : '';
      $('k-list').innerHTML = all.map(x => '<button type="button" class="ad-tile" data-kit="' + esc(x.recordId) + '" aria-pressed="' + (x.recordId === kit) + '"><span>' + esc(x.kitId || 'No number yet') + '</span><strong>' + esc(x.name) + '</strong><small>' + itemsOf(x).filter(t => !stopped(t)).length + ' of ' + x.kitItems.length + ' items can be issued</small></button>').join('') || '<p class="bp-empty">No kit yet. The four standard kits come with the catalogue file.</p>';
      if (!k) { box.innerHTML = ''; return; }
      const list = itemsOf(k), good = list.filter(t => !stopped(t)); if (!ticks) ticks = new Set(good.slice(0, K.KIT_MOST).map(t => t.itemId)); list.forEach(t => { if (stopped(t)) ticks.delete(t.itemId); });
      const rows = '<ul class="st-ticks">' + (good.length > 1 ? '<li><label><input type="checkbox" id="k-all"><b>Select all ' + good.length + ' that can be issued</b></label></li>' : '') + list.map(t => { const bad = stopped(t); return '<li' + (bad ? ' class="off"' : '') + '><label><input type="checkbox" data-id="' + esc(t.itemId) + '"' + (ticks.has(t.itemId) ? ' checked' : '') + (bad ? ' disabled' : '') + '><span><b>' + esc(t.name) + '</b> <span class="bp-num">' + esc(t.itemId) + '</span><br><span class="bp-muted">' + esc(bad || num(t.qty) + ' ' + t.uom + ' in store') + '</span></span></label></li>'; }).join('') + '</ul>', head = '<p class="bp-muted">Up to ' + K.KIT_MOST + ' items that can be issued are ticked. Check them against what you hand over. One of each is issued.</p>';
      if (box.dataset.for === kit && $('k-rows')) { $('k-rows').innerHTML = rows; whole(); tally(); return; }
      box.dataset.for = kit;
      box.innerHTML = '<div class="ad-two">' + card(k.name, head + '<div id="k-rows">' + rows + '</div>', T.keeps() && k.kitId ? '<span class="bp-row">' + button('k-edit', 'Edit the kit') + button('k-stop', 'Cancel') + '</span>' : '', 'kits') + (T.keeps() ? card('Issue the kit', '<form id="k-form">' + T.peopleList() + T.choose('is-emp', 'Crew leader', 'all-people') + '<div class="bp-two">' + W.input('Loans', 'site', { id: 'k-site', required: true, list: T.sites() }) + W.input('Loans', 'due', { id: 'k-due', value: T.plusDays(14), required: true }) + '</div>' + W.input('Loans', 'zone', { id: 'k-zone', label: 'Work bay', value: k.name }) + signHtml + '<div class="bp-msg" role="alert"></div><button class="bp-btn wide" type="submit" id="k-go">Issue the kit</button></form>') : '') + '</div>';
      tally = () => { if ($('k-go')) { $('k-go').textContent = 'Issue ' + ticks.size + ' item' + (ticks.size === 1 ? '' : 's'); $('k-go').disabled = !ticks.size; } }; whole(); tally();
      $('k-rows').onchange = () => { ticks = new Set(Array.from($('k-rows').querySelectorAll('[data-id]')).filter(i => i.checked).map(i => i.dataset.id)); tally(); };
      if ($('k-edit')) { $('k-edit').onclick = () => editKit(kits().find(x => x.recordId === kit)); $('k-stop').onclick = () => W.cancel('Kits', k, 'The kit leaves the list. The items stay in the catalogue.'); }
      if (!$('k-form')) return; startPad(); const f = $('k-form'); $('is-emp').oninput = () => { const w = T.typedPerson('is-emp'); $('is-emp-i').textContent = w ? w.name + (w.dept ? ', ' + w.dept : '') : ''; };
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        const w = T.needPerson('is-emp'), v = W.read(f, 'Loans', ['site', 'due', 'zone']), ids = Array.from(ticks); if (!ids.length) throw X.fail('BAD_INPUT', 'Tick at least one item.');
        const wrong = ids.map(id => C.issueProblem(T.item(id), w, 1)).find(Boolean); if (wrong) throw X.fail('BAD_INPUT', wrong); if (v.due < T.today()) throw X.fail('BAD_INPUT', 'The return date cannot be in the past.');
        const sign = pad.signed() ? X.uid() : '', codes = ids.map(() => X.uid()), at = new Date(X.now()).toISOString(), r = await T.many(ids.map((id, i) => ['Loans', 'create', Object.assign({ itemId: id, qty: 1, empId: w.empId, issued: at, signature: sign }, v), { code: codes[i] }]), ['item issued', 'items issued']);
        const first = r.answers.find(a => a.state !== 'refused'); if (!first) throw X.fail('BAD_INPUT', r.bad[0].error);
        if (sign) await keepSign(sign, first.code, w, k.name + ': ' + ids.join(', ')); U.clean(); ticks = null; box.dataset.for = ''; U.toast(r.text); S.draw();
      });
    }
  });
  function editKit(k) {
    let list = k ? k.kitItems.slice() : [];
    U.openWindow(k ? 'Edit ' + k.name : 'Add a kit', '<form>' + W.input('Kits', 'name', { id: 'ke-name', value: k ? k.name : '' }) + T.itemList(T.active().filter(t => !C.lockedWhy(t))) + '<div class="st-add">' + T.choose('ke-item', 'Add an item', 'all-items', { optional: true }) + button('ke-put', 'Add') + '</div><p class="bp-muted">Items with an expired certificate or without a confirmed count cannot be put into a kit.</p><ul class="bp-list hr-short" id="ke-list"></ul><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save the kit</button></form>', box => {
      const f = box.querySelector('form'), msg = f.querySelector('.bp-msg'), show = () => { $('ke-list').innerHTML = list.map(id => '<li class="bp-row"><span style="flex:1"><b>' + esc((T.item(id) || {}).name || id) + '</b> <span class="bp-num">' + esc(id) + '</span></span><button type="button" class="bp-mini" data-off="' + esc(id) + '">Take out</button></li>').join('') || '<li class="bp-muted">No item yet.</li>'; };
      const put = () => { const t = T.typedItem('ke-item'); msg.className = 'bp-msg'; msg.textContent = !t ? 'Choose an item from the Store list.' : C.lockedWhy(t) ? C.lockedWhy(t).replace('It cannot be issued.', 'It cannot be put into a kit.') : list.includes(t.itemId) ? 'This item is already in the kit.' : ''; if (msg.textContent) return; list.push(t.itemId); $('ke-item').value = ''; show(); };
      show(); $('ke-put').onclick = put; $('ke-item').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); put(); } }; $('ke-list').onclick = e => { const b = e.target.closest('[data-off]'); if (b) { list = list.filter(x => x !== b.dataset.off); show(); } };
      U.onSubmit(f, msg, async () => { if (!list.length) throw X.fail('BAD_INPUT', 'Add at least one item.'); const v = { name: U.val('ke-name'), kitItems: list }, a = await W.send([k ? ['Kits', 'update', v, { recordId: k.recordId }] : ['Kits', 'create', v]]); U.closeWindow(true); ticks = null; $('k-one').dataset.for = ''; U.toast(U.outcome(a[0], 'The kit')); S.draw(); });
    });
  }

  // ---------------------------------------------------------------- Loans and returns
  /** Takes back all or a part of a loan. */
  function giveBack(l) {
    const t = T.item(l.itemId) || {}, open = C.held(l);
    U.openWindow('Return of ' + l.loanId, '<form><p><b>' + esc(t.name || l.itemId) + '</b>, with ' + esc(T.nameOf(l.empId)) + '. Still out: <b>' + esc(num(open) + ' ' + (t.uom || '')) + '</b></p><div class="bp-two">' + W.input('Loan_Returns', 'qty', { id: 'r-qty', value: open, label: 'Quantity that came back' }) + W.input('Loan_Returns', 'condition', { id: 'r-cond' }) + '</div><label class="st-check"><input type="checkbox" id="r-stock" checked> Put it back into the stock</label>' + W.input('Loan_Returns', 'note', { id: 'r-note' }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save the return</button></form>', box => {
      const f = box.querySelector('form'), c = $('r-cond'); c.onchange = () => { $('r-stock').checked = c.value === 'Good'; $('r-stock').disabled = c.value === 'Lost'; };
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        W.mark(f); const v = W.read(f, 'Loan_Returns', ['qty', 'condition', 'note']); if (!(v.qty > 0) || v.qty > open) throw X.fail('BAD_INPUT', 'Enter more than 0 and at most ' + num(open) + '.'); if (['Lost', 'Damaged'].includes(v.condition) && v.note.length < 3) throw X.fail('BAD_INPUT', 'Write what happened to the item.');
        const a = await W.send([['Loan_Returns', 'create', Object.assign(v, { loanId: l.loanId, stocked: $('r-stock').checked, at: new Date(X.now()).toISOString() })]]); U.closeWindow(true); U.toast(U.outcome(a[0], 'The return'));
      });
    });
  }
  const remind = l => { const t = T.item(l.itemId) || {}; root.open('https://wa.me/?text=' + encodeURIComponent('BALSONS Store reminder: ' + T.nameOf(l.empId) + ', please return ' + num(C.held(l)) + ' ' + (t.uom || '') + ' of ' + (t.name || l.itemId) + ' (' + l.itemId + ', loan ' + l.loanId + ')' + (l.due ? '. It was due on ' + P.dmy(l.due) : '') + '.'), '_blank', 'noopener'); };
  S.add('loans', 'Loans and returns', {
    open: (el, a) => {
      el.innerHTML = S.tabs(TABS, 'loans') + '<div id="l-tiles"></div>' + card('Loans', S.choice('l-show', 'Show', [['open', 'Open'], ['late', 'Late'], ['back', 'Returned'], ['', 'All']], a === 'late' ? 'late' : 'open') + S.search('l-find', 'Search item, worker, site or number') + '<div class="bp-row">' + button('l-csv', 'Export CSV') + '</div><div id="l-list"></div>', '', 'loans') + card('What came back', '<div id="l-back"></div>');
      S.redraw('l-find', 'l-show'); $('l-csv').onclick = () => W.csv('Tool_loans', [['Loan', l => l.loanId], ['Item ID', l => l.itemId], ['Item', l => (T.item(l.itemId) || {}).name || ''], ['Quantity', l => l.qty], ['Still out', l => C.held(l)], ['Employee ID', l => l.empId], ['Employee', l => T.nameOf(l.empId)], ['Site', l => l.site], ['Work bay', l => l.zone], ['Issued', l => l.issued ? when(l.issued) : ''], ['Due', l => l.due], ['Returned', l => l.returned ? when(l.returned) : ''], ['Status', l => l.status]], list());
    },
    draw: () => {
      const all = T.now().loans, open = all.filter(l => C.held(l)), late = T.overdue(), keep = T.keeps();
      S.count('l-show', { open: open.length, late: late.length });
      $('l-tiles').innerHTML = S.tiles([['Open loans', num(open.length), num(open.reduce((n, l) => n + C.held(l), 0)) + ' units are out'], ['Overdue', num(late.length), late.length ? 'Send a reminder' : 'None', 'loans:late'], ['Workers with tools', num(new Set(open.map(l => l.empId)).size), 'HR sees them as Hold Exit']]);
      W.grid($('l-list'), { table: 'Loans', rows: list(), page: 25, empty: 'No loan here.', cols: [{ name: 'loanId', label: 'Loan', html: l => '<span class="bp-num">' + esc(l.loanId || 'No number yet') + '</span><br><span class="bp-muted">' + esc(l.issued ? when(l.issued) : '') + '</span>' }, { name: 'itemId', label: 'Item', html: l => T.itemCell(l.itemId) }, { name: 'qty', num: true, html: l => l.status === 'Open' && l.back ? '<b>' + num(C.held(l)) + '</b> of ' + num(l.qty) : num(l.qty) }, { name: 'empId', label: 'Receiver', html: l => '<b>' + esc(T.nameOf(l.empId)) + '</b><br><span class="bp-num">' + esc(l.empId) + '</span>' }, { name: 'site', edit: l => keep && l.status === 'Open' }, { name: 'zone', label: 'Work bay', edit: l => keep && l.status === 'Open' }, { name: 'due', edit: l => keep && l.status === 'Open', html: T.due }, { name: 'status', html: l => l.status === 'Open' ? tag('run', l.back ? 'Partly returned' : 'Open') : tag('done', l.status) + (l.condition && l.condition !== 'Good' ? '<br>' + tag('bad', l.condition) : '') }],
        actions: l => !l.loanId ? [] : (keep && l.status === 'Open' ? [['Return', giveBack]] : []).concat(l.status === 'Open' ? [['WhatsApp', remind]] : [], [['Gate pass', (r, b) => S.busy(b, () => printPass(r))]], l.signature ? [['Signature', (r, b) => U.openFile(b, r.signature, 'signOff')]] : [], keep && l.status === 'Open' && !l.back ? [['Cancel', r => W.cancel('Loans', r, 'Use this only for an issue entered by mistake. The stock goes back to what it was.')]] : []) });
      W.grid($('l-back'), { table: 'Loan_Returns', rows: S.newest(live('Loan_Returns'), 'at'), page: 10, empty: 'Nothing was returned yet.', cols: [{ name: 'returnId', label: 'Return' }, { name: 'loanId' }, { name: 'qty', num: true }, { name: 'condition', html: r => tag(r.condition === 'Good' ? 'ok' : 'bad', r.condition) }, { name: 'stocked', html: r => r.stocked ? 'Yes' : 'No' }, { name: 'note' }, { name: 'at' }], actions: r => keep && r.returnId ? [['Undo', x => W.cancel('Loan_Returns', x, 'The loan is open again, and the stock goes back to what it was before this return.')]] : [] });
    }
  });
  const list = () => { const s = $('l-show').value, today = T.today(); return S.newest(T.now().loans.filter(l => (!s || (s === 'back' ? l.status === 'Returned' : C.held(l) && (s === 'open' || (l.due && l.due < today)))) && W.matches($('l-find').value, l.loanId, l.itemId, (T.item(l.itemId) || {}).name, l.empId, T.nameOf(l.empId), l.site, l.zone)), 'issued'); };

  // ---------------------------------------------------------------- Tool passes for an outside party
  S.add('passes', 'Tool passes', {
    open: (el, id) => {
      const t = id && T.item(id);
      el.innerHTML = S.tabs(TABS, 'passes') + (T.keeps() ? card('Send a tool to an outside party', '<p class="bp-muted">The pass goes to the Main Gate. The Gate sends the tool out on a returnable challan and records when it comes back. You then accept it here.</p><form id="tp"><div class="ad-fields">' + T.itemList() + T.choose('tp-item', 'Item', 'all-items', { value: t ? t.itemId + ' ' + t.name : id }) + W.input('Tool_Passes', 'qty', { id: 'tp-qty', value: 1 }) + W.input('Tool_Passes', 'issuedTo', { id: 'tp-to', label: 'Person or company', list: S.names('Tool_Passes', 'issuedTo').slice(0, 40) }) + W.input('Tool_Passes', 'due', { id: 'tp-due', required: true, value: T.plusDays(7) }) + '</div>' + W.input('Tool_Passes', 'purpose', { id: 'tp-why' }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Send the pass to the Gate</button></form>', '', 'passes') : '') + card('Tool passes', S.choice('p-show', 'Show', [['open', 'Open'], ['Accepted', 'Closed'], ['', 'All']]) + S.search('p-find', 'Search') + '<div id="p-list"></div>');
      S.redraw('p-find', 'p-show'); if (!T.keeps()) { closed(el); return; }
      const f = $('tp'), info = () => { const x = T.typedItem('tp-item'), bad = x && C.lockedWhy(x); $('tp-item-i').innerHTML = x ? (bad ? '<span class="bp-need">' + esc(bad) + '</span>' : 'In store: ' + esc(num(x.qty) + ' ' + x.uom)) : ''; }; $('tp-item').oninput = info; info();
      W.form(f, { what: 'The pass', after: info, build: () => { const x = T.needItem('tp-item'), v = W.read(f, 'Tool_Passes', ['qty', 'issuedTo', 'due', 'purpose']), bad = C.issueProblem(x, null, v.qty); if (bad) throw X.fail('BAD_INPUT', bad); return [['Tool_Passes', 'create', Object.assign(v, { itemId: x.itemId })]]; } });
    },
    draw: () => {
      S.count('p-show', {}); const s = $('p-show').value, keep = T.keeps(), rows = S.newest(T.now().passes.filter(p => (!s || (s === 'open' ? p.status !== 'Accepted' : p.status === s)) && W.matches($('p-find').value, p.passId, p.itemId, (T.item(p.itemId) || {}).name, p.issuedTo, p.challanNo)), 'createdAt');
      const words = { 'At gate': ['warn', 'Waits at the Gate'], Out: ['run', 'Out'], Returned: ['warn', 'Back: accept it'], Accepted: ['done', 'Closed'] };
      W.grid($('p-list'), { table: 'Tool_Passes', rows: rows, page: 20, empty: 'No tool pass here.', cols: [{ name: 'passId', html: p => '<span class="bp-num">' + esc(p.passId || 'No number yet') + '</span>' }, { name: 'itemId', label: 'Item', html: p => T.itemCell(p.itemId) }, { name: 'qty', num: true, html: p => p.status === 'Accepted' && p.acceptedQty < p.qty ? num(p.acceptedQty) + ' of ' + num(p.qty) : num(p.qty) }, { name: 'issuedTo', edit: p => keep && p.status === 'At gate' }, { name: 'due', edit: p => keep && p.status !== 'Accepted', html: T.due }, { name: 'challanNo', label: 'Challan' }, { name: 'status', html: p => tag(...words[p.status]) + (p.note ? '<br><span class="bp-muted">' + esc(p.note) + '</span>' : '') }],
        actions: p => !p.passId ? [] : (keep && (p.status === 'Returned' || p.status === 'Out') ? [[p.status === 'Out' ? 'Back without the Gate' : 'Accept back', acceptPass]] : []).concat([['Print', x => P.show(T.toolPass(x))]], keep && p.status === 'At gate' ? [['Cancel', x => W.cancel('Tool_Passes', x, 'The item has not left. It goes back into the stock.')]] : [], [['History', x => W.history('Tool_Passes', x)]]) });
    }
  });
  function acceptPass(p) {
    const t = T.item(p.itemId) || {}, early = p.status === 'Out';
    U.openWindow('Accept ' + p.passId, '<form><p><b>' + esc(t.name || p.itemId) + '</b> from ' + esc(p.issuedTo) + '. Sent out: <b>' + esc(num(p.qty) + ' ' + (t.uom || '')) + '</b></p>' + (early ? '<div class="bp-note warn">The Gate has not recorded the return. Write why you accept it anyway.</div>' : '') + '<div class="bp-two">' + W.input('Tool_Passes', 'acceptedQty', { id: 'ap-qty', value: p.qty, required: true, label: 'Quantity that goes back into the stock' }) + W.input('Tool_Passes', 'condition', { id: 'ap-cond', required: true }) + '</div>' + W.input('Tool_Passes', 'note', { id: 'ap-note', label: early ? 'Reason' : 'Note, needed when something is missing', required: early }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Accept into the stock</button></form>', box => {
      const f = box.querySelector('form'); U.onSubmit(f, f.querySelector('.bp-msg'), async () => { W.mark(f); const v = W.read(f, 'Tool_Passes', ['acceptedQty', 'condition', 'note']); if (!v.note) delete v.note; const a = await W.send([['Tool_Passes', 'update', Object.assign(v, { status: 'Accepted' }), { recordId: p.recordId, reason: v.note || '' }]]); U.closeWindow(true); U.toast(U.outcome(a[0], 'The return')); });
    });
  }

  // ---------------------------------------------------------------- What the Main Gate has entered. Stock changes only here.
  const same = C.sameUnit, fits = m => { const t = m.itemCode && T.item(m.itemCode); return !!t && same(m.unit, t.uom) && (m.way === 'In' || t.qty === C.TBD || t.qty >= m.qty); };
  /** Entries without a decision. Material that comes back on a tool pass is accepted on the pass. */
  function waiting() {
    const done = new Set(live('Gate_Acceptance').map(a => a.gateRef)), onPass = new Set(live('Challans').filter(c => c.passId).map(c => c.ref));
    return S.newest(live('Material_Inward').map(m => Object.assign({ way: 'In' }, m)).concat(live('Material_Outward').map(m => Object.assign({ way: 'Out' }, m))).filter(m => m.ref && !m.passId && !done.has(m.ref) && !(m.challan && onPass.has(m.challan))), 'updatedAt');
  }
  T.waiting = waiting; const here = () => waiting().filter(m => isWay(m.ref));
  const WAYS = { in: ['In', 'Stock Inward / GRN'], out: ['Out', 'Stock Outward'] }, way = () => WAYS[S.arg()], isWay = ref => !way() || (way()[0] === 'Out') === /^OUT-/.test(ref);
  S.add('gate', () => way() ? way()[1] : 'Gate entries', {
    open: el => {
      el.innerHTML = S.tabs(TABS, 'gate') + S.syncRow() + '<div id="g-ways"></div><div id="g-goods"></div>' + card('Gate entries to accept', '<p class="bp-muted">The stock changes only when you accept an entry. Entries are matched by the item code.</p>' + (T.keeps() ? '<div class="bp-row">' + button('g-all', 'Accept all matched', '') + '</div>' : '') + '<div id="g-list"></div>', '', 'gate') + '<div id="g-coming-box">' + card('On the way from vendors', '<p class="bp-muted">Orders that Purchase has sent. Goods appear above as soon as the Main Gate has entered them.</p><div id="g-coming"></div>', '', 'order') + '</div>' + card('Decided', '<div id="g-done"></div>'); if (!T.keeps()) closed(el);
      if ($('g-all')) S.act('g-all', async () => { const l = here().filter(m => !T.onOrder(m) && fits(m)); return l.length ? (await T.many(l.map(m => ['Gate_Acceptance', 'create', { gateRef: m.ref }]), ['entry accepted', 'entries accepted'])).text : 'No entry matches the Store list by item code, unit and stock.'; });
    },
    draw: () => {
      const every = here(), w = every.filter(m => !T.onOrder(m)), keep = T.keeps(), all = waiting(), n = x => all.filter(m => m.way === x).length; $('g-ways').innerHTML = S.tabs([['Stock inward / GRN', 'gate:in', n('In')], ['Stock outward', 'gate:out', n('Out')], ['Both', 'gate', all.length]], way() ? 'gate:' + S.arg() : 'gate'); if ($('g-all')) $('g-all').textContent = 'Accept all matched (' + w.filter(fits).length + ')';
      T.drawGoods($('g-goods'), every.filter(T.onOrder)); $('g-coming-box').hidden = S.arg() === 'out' || !(R.purchaseOpen || T.coming()); if (!$('g-coming-box').hidden) T.drawComing($('g-coming'));
      W.grid($('g-list'), { table: 'Material_Inward', rows: w, page: 20, empty: 'No Gate entry is waiting.', cols: [{ name: 'ref', html: m => '<span class="bp-num">' + esc(m.ref) + '</span><br>' + tag(m.way === 'In' ? 'ok' : 'warn', m.way === 'In' ? 'Inward' : 'Outward') }, { name: 'date' }, { name: 'description', html: m => '<b>' + esc(m.description) + '</b>' + (T.orderText(m) ? '<br>' + (m.noOrder ? tag('warn', T.orderText(m)) : '<span class="bp-muted">' + esc(T.orderText(m)) + '</span>') : '') }, { name: 'qty', num: true, html: m => num(m.qty) + ' ' + esc(m.unit) }, { name: 'itemCode', label: 'Match', html: m => { const t = m.itemCode && T.item(m.itemCode); return !t ? tag('warn', m.itemCode ? m.itemCode + ' is not in the list' : 'No item code') : fits(m) ? tag('ok', m.itemCode) + '<br><span class="bp-muted">' + esc(t.name) + '</span>' : tag('bad', m.itemCode + (same(m.unit, t.uom) ? ': not enough stock' : ': the unit differs')); } }],
        actions: m => !keep ? [] : (fits(m) ? [['Accept', async (r, b) => S.busy(b, async () => U.outcome((await W.send([['Gate_Acceptance', 'create', { gateRef: r.ref }]]))[0], 'The decision'))]] : []).concat([['Correct', correct], ['Reject', r => W.ask('Reject ' + r.ref, 'The stock stays as it is. The Gate sees that Store rejected the entry.', 'Reject', async why => U.outcome((await W.send([['Gate_Acceptance', 'create', { gateRef: r.ref, status: 'Rejected', reason: why }]]))[0], 'The decision'))]]) });
      W.grid($('g-done'), { table: 'Gate_Acceptance', rows: S.newest(live('Gate_Acceptance').filter(a => isWay(a.gateRef)), 'createdAt'), page: 15, empty: 'Nothing is decided yet.', cols: [{ name: 'gateRef', html: a => '<span class="bp-num">' + esc(a.gateRef) + '</span>' + (T.orderOf(a) ? '<br><span class="bp-muted">Order ' + esc(T.orderOf(a)) + '</span>' : a.requirementId ? '<br><span class="bp-muted">For ' + esc(a.requirementId) + '</span>' : '') }, { name: 'status', html: a => tag(a.status === 'Rejected' ? 'bad' : a.status === 'Corrected' ? 'warn' : 'ok', a.status) }, { name: 'itemId', label: 'Item', html: a => C.isOther(a.itemId) ? T.otherCell(a.itemId) + '<br><span class="bp-muted">Not kept in the stock</span>' : a.itemId ? T.itemCell(a.itemId) : '' }, { name: 'qty', num: true }, { name: 'reason' }, { name: 'createdAt', label: 'Decided' }], actions: a => keep && a.acceptanceId ? [['Undo', r => W.cancel('Gate_Acceptance', r, C.isOther(r.itemId) ? 'The Gate entry returns to the list.' : 'The stock goes back, and the Gate entry returns to the list.')]] : [] });
    }
  });
  function correct(m) {
    const t = m.itemCode && T.item(m.itemCode);
    U.openWindow('Correct ' + m.ref, '<form><p>The Gate entered <b>' + esc(m.description) + ', ' + esc(num(m.qty) + ' ' + m.unit) + '</b>.</p>' + T.itemList(m.way === 'Out' ? undefined : T.active().concat(T.others())) + T.choose('gc-item', T.others().length && m.way !== 'Out' ? 'Item of the Store list, or other goods of Purchase' : 'Item of the Store list', 'all-items', { value: t ? t.itemId + ' ' + t.name : '' }) + W.input('Gate_Acceptance', 'qty', { id: 'gc-qty', value: m.qty, required: true, label: 'Quantity in the unit of the list' }) + W.input('Gate_Acceptance', 'reason', { id: 'gc-why', required: true }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Accept with this correction</button></form>', box => {
      const f = box.querySelector('form'); U.onSubmit(f, f.querySelector('.bp-msg'), async () => { const x = m.way !== 'Out' && T.others().find(o => o.itemId === U.val('gc-item').split(' ')[0].toUpperCase()) || T.needItem('gc-item'), a = await W.send([['Gate_Acceptance', 'create', Object.assign(W.read(f, 'Gate_Acceptance', ['qty', 'reason']), { gateRef: m.ref, status: 'Corrected', itemId: x.itemId })]]); U.closeWindow(true); U.toast(U.outcome(a[0], 'The decision')); });
    });
  }
  Object.assign(T, { giveBack: giveBack, scanned: scanned, printPass: printPass });
})(self);
