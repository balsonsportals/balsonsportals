/* BALSONS v2027 Store Portal: the parts that every screen uses, the dashboard and the catalogue. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK, F = root.BALSONS_TYPICAL;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, live = S.live, card = S.card, button = S.button, num = S.num, days = S.days;
  const T = B.store = {}, today = () => C.todayIndia(), CATS = Object.keys(D.SERIES.ITEM.letters), SHORT = { Complete: 'Complete', 'Partial - Verify': 'Partial, verify', 'ACTION: Spec Needed': 'Specification needed' };
  const mode = () => (X.me() || {}).mode, whole = () => mode() === 'Full access', isStore = () => (X.me() || {}).seat === 'store';
  /** Vendors, quotes and orders are the work of the Purchase Portal as soon as Admin has opened its seat. */
  const moved = () => !!R.purchaseOpen;
  /** May this seat change these records in its present mode? The gateway checks the same. */
  const may = table => !(moved() && (table === 'Quotes' || table === 'Rfqs')) && (whole() || (D.MODE_TABLES[mode()] || []).includes(table));
  const buying = () => mode() === 'Procurement', keeps = () => may('Loans');

  // ---------------------------------------------------------------- What is known, worked out once for each change
  let memo = null; X.on('records', () => { memo = null; });
  /** items by code, what is out, the open quote and the running hire of each item */
  function now() {
    if (memo) return memo;
    const by = (list, key) => { const m = {}; list.forEach(x => { m[x[key]] = x; }); return m; }, tools = live('Tools').sort((a, b) => String(a.itemId || '~').localeCompare(String(b.itemId || '~'))), loans = W.loans(), passes = live('Tool_Passes');
    memo = { tools: tools, item: by(tools.filter(t => t.itemId), 'itemId'), loans: loans, passes: passes, out: K.outside(live('Loans'), passes), quote: by(live('Quotes').filter(q => q.status === 'Open'), 'itemId'), asked: K.asked(live('Purchase_Requirements')), hire: by(live('Rentals').filter(r => r.status === 'Active'), 'itemId'), person: by(live('Employees'), 'empId'), photo: photoOf() };
    return memo;
  }
  const item = id => now().item[id], person = id => now().person[id], nameOf = id => (person(id) || {}).name || id, active = () => now().tools.filter(t => t.status === 'Active');
  const total = t => K.total(t, now().out), away = t => { const o = now().out[t.itemId]; return o ? o.loans + o.passes : 0; };
  const count = t => t.qty === C.TBD ? tag('tbd', 'TBD') : !C.entered(t) && !t.qty && !away(t) ? '<span class="bp-muted">Not entered yet</span>' : '<b>' + num(t.qty) + '</b> ' + esc(t.uom) + (away(t) ? '<br><span class="bp-muted">' + num(away(t)) + ' out, ' + num(total(t)) + ' in all</span>' : '');
  const plain = v => v === C.TBD ? 'TBD' : num(v);
  const cert = t => { const s = C.certState(t); return s === 'none' ? '' : s === 'missing' ? tag('warn', 'No date') : S.expiry(t.certDueDate); };
  /** The return date of a loan or a pass, and how late it is. */
  const dueTag = l => !l.due ? '' : !(l.passId ? ['At gate', 'Out'].includes(l.status) : C.held(l)) ? esc(P.dmy(l.due)) : days(l.due) < 0 ? tag('bad', 'Overdue ' + -days(l.due) + ' day' + (days(l.due) === -1 ? '' : 's')) + '<br><span class="bp-muted">' + esc(P.dmy(l.due)) + '</span>' : days(l.due) <= 1 ? tag('warn', days(l.due) ? 'Due tomorrow' : 'Due today') : esc(P.dmy(l.due));
  const spec = t => t.specStatus ? tag(t.specStatus === 'Complete' ? 'ok' : t.specStatus === 'Partial - Verify' ? 'warn' : 'bad', SHORT[t.specStatus]) : tag('warn', 'Not checked');
  const label = t => '<b>' + esc(t.name) + '</b><br><span class="bp-muted">' + esc(t.itemId ? t.category : t.category + ', no code yet') + '</span>', code = id => '<button type="button" class="bp-link st-code" data-go="item:' + esc(id) + '">' + esc(id) + '</button>';
  const itemCell = id => code(id) + '<br>' + esc((item(id) || {}).name || 'not in the list');
  const sites = more => S.names('Loans', 'site', more || []).slice(0, 40);

  // ---------------------------------------------------------------- Choosing an item or a person by typing
  const itemList = list => '<datalist id="all-items">' + (list || active()).map(t => '<option value="' + esc(t.itemId + ' ' + t.name) + '">').join('') + '</datalist>';
  const peopleList = () => '<datalist id="all-people">' + live('Employees').filter(e => e.status === 'Active' && e.empId).map(e => '<option value="' + esc(e.empId + ' ' + e.name) + '">').join('') + '</datalist>';
  const choose = (id, text, list, o) => '<div class="bp-field"><label for="' + id + '">' + esc(text) + ((o || {}).optional ? '' : ' <span class="bp-need" aria-hidden="true">*</span>') + '</label><input id="' + id + '" list="' + list + '"' + ((o || {}).optional ? '' : ' required') + ' autocomplete="off" value="' + esc((o || {}).value || '') + '" placeholder="' + (list === 'all-items' ? 'Code or name' : 'ID or name') + '"><small id="' + id + '-i"></small></div>';
  function typed(id, find, all, name) {
    const t = $(id).value.trim(); if (!t) return null;
    const c = B.qr.read(t), hit = find(t.split(' ')[0].toUpperCase()) || find(c.id); if (hit) return hit;
    const same = all.filter(x => x[name].toLowerCase() === t.toLowerCase()); return same.length === 1 ? same[0] : null;
  }
  const typedItem = id => typed(id, item, now().tools, 'name'), typedPerson = id => typed(id, person, live('Employees'), 'name');
  const needItem = id => { const t = typedItem(id); if (!t) throw X.fail('BAD_INPUT', 'Choose an item from the Store list.'); return t; };
  const needPerson = id => { const w = typedPerson(id); if (!w) throw X.fail('BAD_INPUT', 'Choose a worker from the HR list. An outside party gets a tool pass.'); return w; };

  /** Saves entries that do not depend on each other and says how many were accepted. The refused ones leave the waiting list. */
  async function many(list, what) {      // what: for one and for several, ['item issued', 'items issued']
    const a = await R.saveAll(list), bad = a.filter(x => x.state === 'refused'), ok = a.filter(x => x.state === 'saved').length;
    for (const x of bad) await R.remove(x.code, true);
    return { answers: a, ok: ok, bad: bad, text: C.many(ok, what[0], what[1]) + '.' + (a.length - ok - bad.length ? ' ' + (a.length - ok - bad.length) + ' waiting to send.' : '') + (bad.length ? ' ' + bad.length + ' not accepted: ' + bad[0].error : '') };
  }
  const plusDays = n => new Date(Date.parse(today()) + n * 86400000).toISOString().slice(0, 10);

  // ---------------------------------------------------------------- Pictures: the photo that the store took, from the vault, a few at a time and kept in memory only. Without one: the typical picture of the tool.
  const faces = {}; let asking = false, missed = null;
  const photoOf = () => { const m = {}; live('Vault_Documents').forEach(d => { if (d.department === 'store' && d.category === 'Item photo') m[d.reference] = d.recordId; }); return m; };
  const letters = t => esc(String(t.itemId || '').split('-')[0].slice(0, 3)), typicalTag = '<span class="st-typical">Typical picture</span>';
  /** The picture of an item, to press for a larger one. An item without a picture shows the letters of its code. */
  function face(t) {
    const x = F.of(t.name), any = x || now().photo[t.itemId], inside = x ? '<img src="' + x.file + '" alt="" loading="lazy" decoding="async">' + typicalTag : letters(t);
    return any ? '<button type="button" class="st-face" data-face="' + esc(t.itemId || '') + '" data-letters="' + letters(t) + '" data-do="picture" aria-label="Show the picture of ' + esc(t.name) + ' larger">' + inside + '</button>' : '<div class="st-face" data-face="' + esc(t.itemId || '') + '" aria-hidden="true">' + inside + '</div>';
  }
  function showPicture(t) {
    const own = faces[now().photo[t.itemId]], x = F.of(t.name); if (!own && !x) { U.toast('The picture is loaded when the internet is back.'); return; }
    U.openWindow(t.name, '<div class="st-large"><img src="' + esc(own || x.file) + '" alt="' + esc(own ? 'Photo of ' + t.itemId : 'Typical picture: ' + x.title) + '"></div>' + (own ? '<p>Photo of this item, taken by the store.</p>' : '<p><b>Typical picture: ' + esc(x.title) + '.</b> The size, the colour and the maker of your tool can differ. Always read the plate or the tag on the tool itself.</p><p class="bp-muted">' + (x.page ? 'Photo: ' + esc(x.by) + ', ' + esc(x.licence) + '. The background was removed. <a href="' + esc(x.page) + '" target="_blank" rel="noopener noreferrer">Source</a>' : 'This is a drawing, not a photo.') + '</p>'));
  }
  function showFaces(el) {
    el.querySelectorAll('.st-face > img').forEach(i => { i.onerror = () => { i.parentNode.textContent = i.parentNode.dataset.letters; }; });
    const have = now().photo, boxes = Array.from(el.querySelectorAll('[data-face]')).filter(b => have[b.dataset.face]), key = b => have[b.dataset.face];
    const fill = () => boxes.forEach(b => { if (faces[key(b)] && b.isConnected) b.innerHTML = '<img src="' + esc(faces[key(b)]) + '" alt="">'; }); fill();
    const want = boxes.filter(b => faces[key(b)] === undefined); if (!want.length || !X.connected()) return;
    if (asking) { missed = el; return; }                               // drawn again while pictures are on their way: it is filled when they are here
    asking = true; let ok = false;
    (async () => { for (let i = 0; i < want.length; i += 12) { const part = want.slice(i, i + 12), r = await X.call('photos', { table: 'Tools', ids: part.map(b => b.dataset.face) }); part.forEach(b => { faces[key(b)] = r.photos[b.dataset.face] || ''; }); fill(); } ok = true; })().catch(() => {}).finally(() => { const m = missed; asking = false; missed = null; if (ok && m && m.isConnected) showFaces(m); });
  }
  /** One file for an item: a picture, a certificate or another paper. */
  function addFile(t, kind) {
    const photo = kind === 'photo', FOLDERS = [['tpi', 'TPI certificate'], ['calibration', 'Calibration report']];
    U.openWindow((photo ? 'Picture of ' : 'Certificate of ') + t.itemId, '<form><div class="bp-field"><label for="a-file">' + (photo ? 'Photo' : 'Photo or PDF') + '</label><input type="file" id="a-file" accept="image/*' + (photo ? '' : ',application/pdf') + '" required></div>' + (photo ? '' : U.field('a-kind', 'Kind', { options: FOLDERS }) + '<div class="bp-two">' + ['certNo', 'agency', 'certDueDate'].map(n => W.input('Tools', n, { id: 'a-' + n, value: t[n], required: n === 'certDueDate', label: n === 'certDueDate' ? 'New due date' : '' })).join('') + '</div><p class="bp-muted">The number, the agency and the date of the item are changed as well. The older certificate stays in the list of files.</p>') + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save</button></form>', box => {
      const f = box.querySelector('form');
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        const file = await U.shrink($('a-file').files[0]);
        if (photo) { const r = await U.keepFile(file, { folder: 'labels', category: 'Item photo', title: 'Photo of ' + t.itemId, reference: t.itemId }); U.closeWindow(true); U.toast(U.outcome(r, 'The picture')); return; }
        const v = W.read(f, 'Tools', ['certNo', 'agency', 'certDueDate']), ch = {}; Object.keys(v).forEach(k => { if (v[k] !== t[k]) ch[k] = v[k]; }); if (!t.certRequired) ch.certRequired = true;
        if (Object.keys(ch).length) await W.send([['Tools', 'update', ch, { recordId: t.recordId }]]);
        const r = await U.keepFile(file, { folder: U.val('a-kind'), category: U.val('a-kind') === 'tpi' ? 'TPI certificate' : 'Calibration', title: (U.val('a-kind') === 'tpi' ? 'TPI certificate ' : 'Calibration ') + (v.certNo || t.itemId), reference: t.itemId, expiry: v.certDueDate });
        U.closeWindow(true); U.toast(U.outcome(r, 'The certificate'));
      });
    });
  }
  const files = id => live('Vault_Documents').filter(d => d.department === 'store' && d.reference === id).sort((a, b) => String(b.createdAt || 'z').localeCompare(String(a.createdAt || 'z')));

  // ---------------------------------------------------------------- Changing one item
  const noteQty = (t, v) => v === C.TBD && C.entered(t) ? 'A confirmed count goes back to TBD only with a reason.' : '';
  const toBuy = t => t.buyOrRent === 'Rent' ? tag('warn', 'Evaluate rent') : esc(t.buyOrRent || '');
  /** A typed specification counts as complete, unless it still says that something must be done. */
  const withSpec = (t, v) => Object.assign({ spec: v }, v && !/\[ACTION:/.test(v) && t.specStatus !== 'Complete' ? { specStatus: 'Complete' } : {});
  function edit(t) {
    const rent = [['', 'Not set'], ['Buy', 'Buy'], ['Rent', 'Evaluate rent']];
    if (buying()) { W.record({ table: 'Tools', rec: t, title: t.itemId + ' ' + t.name, what: 'The item', options: { buyOrRent: { options: rent } }, groups: [['Buying', ['hsn', 'unitPrice', 'buyOrRent']]] }); return; }
    const known = typeof t.qty === 'number';
    W.record({ table: 'Tools', rec: t, title: t.itemId + ' ' + t.name, what: 'The item', reason: d => d.qty !== undefined ? noteQty(t, d.qty) && 'Why does the count go back to TBD?' : '',
      options: { category: { options: Array.from(new Set(CATS.concat(t.category))) }, qty: { label: 'Quantity in store', required: true, hint: known && !whole() ? 'Use a stock count to correct a confirmed quantity.' : 'A counted number, or TBD.' + (away(t) ? ' ' + num(away(t)) + ' more are out.' : '') }, buyOrRent: { options: rent }, specStatus: { hint: 'Set to Complete when the specification is checked.' }, certLink: { placeholder: 'https://', hint: 'Only if the certificate is kept elsewhere.' }, minPar: { hint: 'Leave it empty when there is no level.' }, needQty: { hint: 'How many the site needs in all. Leave it empty when it is not known.' } },
      groups: [['Item', ['name', 'category', 'spec', 'specStatus', 'uom', 'qty'].concat(whole() ? ['needQty'] : [], ['bin', 'minPar', 'status'])], ['Buying', ['hsn', 'unitPrice', 'buyOrRent']], ['Certificate', ['certRequired', 'certNo', 'agency', 'certDueDate', 'certLink']], ['More', ['searchWords', 'notes']]] });
  }
  const NEEDS_CERT = ['Lifting & Rigging Equipment', 'Safety & PPE'];
  function addItem() {
    W.record({ table: 'Tools', data: { category: CATS[0], uom: 'EA', qty: C.TBD, status: 'Active' }, title: 'Add an item', what: 'The item',
      options: { category: { options: CATS, required: true }, itemId: { required: false, label: 'Item code', hint: 'Leave it empty for the next free code.' }, uom: { options: D.UNITS }, qty: { label: 'Quantity in store', hint: 'A counted number, or TBD.' }, needQty: { hint: 'How many the site needs in all.' }, buyOrRent: { options: [['Buy', 'Buy'], ['Rent', 'Evaluate rent']] } },
      groups: [['Item', ['category', 'itemId', 'name', 'spec', 'uom', 'qty', 'needQty', 'bin', 'minPar']], ['More', ['buyOrRent', 'hsn', 'unitPrice', 'certRequired', 'certNo', 'certDueDate', 'notes']]] });
    const c = $('w-category'), set = () => { $('w-certRequired').value = NEEDS_CERT.includes(c.value) ? 'YES' : ''; }; c.addEventListener('change', set); set();
  }
  const stop = t => W.cancel('Tools', t, (typeof t.qty === 'number' && t.qty > 0 ? 'The stock of ' + num(t.qty) + ' ' + t.uom + ' goes off the list with it. ' : '') + 'The item leaves the catalogue. It stays in the log with your reason, and its code is not used again.');
  const printLabels = all => { const list = all.filter(t => t.itemId); if (!list.length) { U.toast('No item is chosen.'); return; } P.toolLabels(list).then(P.show); };

  // ---------------------------------------------------------------- Dashboard
  const overdue = () => now().loans.filter(l => C.held(l) && l.due && l.due < today());
  const bars = (rows, go) => { const max = Math.max(1, ...rows.map(r => r[1])); return rows.map(r => '<button type="button" data-go="' + esc(go(r[0])) + '"><span>' + esc(r[0]) + '</span><i style="width:' + (r[1] / max * 100) + '%"></i><b>' + num(r[1]) + '</b></button>').join(''); };
  S.add('home', 'Store dashboard', {
    open: el => {
      el.innerHTML = S.syncRow(button('h-csv', 'Export the stock (CSV)') + (isStore() && whole() ? button('h-data', 'Backup, import and reset') : '')) + S.keys([['Issue a tool', 'औज़ार देना', 'issue', 'out', true], ['Take back', 'औज़ार वापस लेना', 'loans', 'sync'], ['From the Gate', 'गेट से सामान लेना', 'gate', 'in'], ['Count stock', 'स्टॉक गिनना', 'count', 'check']], 'phone') + '<div id="h-do"></div><div id="h-empty"></div><div id="h-tiles"></div><div id="h-tools"></div><div class="ad-two">' + card('Items by category', '<div class="hr-bars st-bars" id="h-cat"></div>') + card('Are the specifications ready?', '<div id="h-spec"></div>') + '</div><div id="h-due"></div>';
      $('h-csv').onclick = () => T.stockCsv(now().tools); if ($('h-data')) $('h-data').onclick = () => S.run('data');
    },
    draw: () => {
      const all = active(), counted = all.filter(t => T.checkState(t) === 'ok'), tbd = all.filter(t => t.qty === C.TBD).length, blank = all.filter(t => T.checkState(t) === 'list').length, units = Math.round(counted.reduce((n, t) => n + total(t), 0) * 1000) / 1000, open = now().loans.filter(l => C.held(l)), issued = Math.round(open.reduce((n, l) => n + C.held(l), 0) * 1000) / 1000, places = new Set(open.map(l => l.site || 'No site')).size;
      const certs = all.filter(t => t.certRequired), bad = certs.filter(t => C.certState(t) === 'expired').length, soon = certs.filter(t => C.certState(t) === 'soon').length, need = all.filter(t => t.specStatus === 'ACTION: Spec Needed').length, low = all.filter(C.lowStock).length, late = overdue().length;
      $('h-empty').innerHTML = all.length > 5 || !isStore() || !R.status().lastSync ? '' : '<div class="bp-note"><b>The catalogue is still empty.</b> Load the private catalogue file once. ' + (whole() ? '<button type="button" class="bp-link" data-go="data">Import the catalogue</button>' : 'This needs the Full access mode.') + '</div>';
      $('h-tiles').innerHTML = S.tiles([['Items', num(all.length), CATS.filter(c => all.some(t => t.category === c)).length + ' categories', 'items'], ['Units in the stock', num(units), blank ? S.plural(blank, 'item') + ' without an entered stock' : tbd ? 'TBD items are left out' : 'Every item has its stock', blank ? 'have:list' : 'items'], ['Count not confirmed', num(tbd), 'Shown as TBD, never as 0', 'items:tbd'], ['Units issued', num(issued), places ? 'at ' + places + ' site' + (places === 1 ? '' : 's') : 'Nothing is out', 'sites'],
        ['Specification needed', num(need), 'of ' + num(all.length) + ' items', 'items:spec'], ['Items with a certificate', num(certs.length), certs.filter(t => C.certState(t) === 'missing').length + ' without a date', 'certs'], ['Expired certificates', num(bad), soon + ' more due in 30 days', 'certs:expired'], ['At or below the reorder level', num(low), 'See the reorder list', 'reorder']]);
      const gate = T.waiting().length, back = now().passes.filter(p => p.status === 'Returned').length, rent = all.filter(t => t.buyOrRent === 'Rent').length, gaps = live('HSE_Gaps').filter(g => g.status === 'Open').length, todo = [];
      const n = S.plural;
      if (late) todo.push(['bad', 'Late', n(late, 'overdue loan'), 'Send a reminder, or take the tool back.', 'loans:late', 'Look']); if (bad + soon) todo.push([bad ? 'bad' : 'warn', bad ? 'Expired' : 'Due soon', n(bad + soon, 'certificate') + ' expired or due', 'An item with an expired certificate cannot be issued.', 'certs:due', 'Renew']);
      if (gate) todo.push(['warn', 'To do', n(gate, 'Gate entry', 'Gate entries') + ' to accept', 'The stock changes only when you accept.', 'gate', 'Accept']); if (back) todo.push(['warn', 'To do', n(back, 'tool pass', 'tool passes') + ' to accept back', 'The tool is back at the Gate.', 'passes', 'Accept']); if (tbd) todo.push(['tbd', 'TBD', n(tbd, 'quantity', 'quantities') + ' to confirm', 'Count the item and enter the number.', 'items:tbd', 'Count']);
      const miss = all.filter(t => t.itemId), buy = miss.filter(t => T.kind(t) === 'buy').length, list = miss.filter(t => T.kind(t) === 'list').length;
      if (list) todo.push(['warn', 'To do', n(list, 'item') + ' without an entered stock', 'Every item starts with 0. Enter what lies on the shelf.', 'have:list', 'Enter']); if (buy) todo.push(['warn', 'To buy', n(buy, 'item') + ' to buy', 'Needed, not owned and not asked for yet.', 'tobuy', 'Look']);
      if (rent) todo.push(['warn', 'Decide', rent + ' to rent or buy', 'Compare the hire with the price.', 'rentals', 'Look']); if (gaps) todo.push(['warn', 'Decide', n(gaps, 'safety addition') + ' to decide', 'Items that the safety list asks for', 'safety', 'Look']); if (R.clashCount) todo.push(['warn', 'Decide', R.clashCount + ' changed in two places', 'Both versions are kept until you choose.', '!links', 'Choose']);
      $('h-do').innerHTML = S.waiting(todo);
      $('h-tools').innerHTML = card('Tool reports in figures', T.quick(), '<button type="button" class="bp-link" data-go="reports">All tool reports</button>', 'reports');
      $('h-cat').innerHTML = bars(CATS.concat(all.some(t => !CATS.includes(t.category)) ? ['Other'] : []).map(c => [c, all.filter(t => c === 'Other' ? !CATS.includes(t.category) : t.category === c).length]), c => 'items:' + (c === 'Other' ? '' : 'cat=' + c));
      const st = D.SPEC_STATES.map(s => [s, all.filter(t => t.specStatus === s).length]), rest = all.length - st.reduce((n, x) => n + x[1], 0); if (rest) st.push(['', rest]);
      $('h-spec').innerHTML = '<div class="st-share" role="img" aria-label="' + esc(st.map(x => (SHORT[x[0]] || 'Not checked') + ' ' + x[1]).join(', ')) + '">' + st.filter(x => x[1]).map(x => '<i class="s' + D.SPEC_STATES.indexOf(x[0]) + '" style="flex:' + x[1] + '"></i>').join('') + '</div><ul class="st-key">' + st.map(x => '<li><i class="s' + D.SPEC_STATES.indexOf(x[0]) + '"></i><button type="button" class="bp-link" data-go="items:state=' + esc(x[0] || 'none') + '">' + esc(SHORT[x[0]] || 'Not checked') + '</button><b>' + num(x[1]) + '</b></li>').join('') + '</ul>';
      const next = all.filter(t => ['expired', 'soon'].includes(C.certState(t))).map(t => ({ date: t.certDueDate, title: t.name, id: t.itemId, what: 'Certificate', go: 'item:' + t.itemId })).concat(open.filter(l => l.due && days(l.due) <= 3).map(l => ({ date: l.due, title: (item(l.itemId) || {}).name || l.itemId, id: l.loanId || '', what: 'Loan of ' + nameOf(l.empId), go: 'loans', loan: l }))).sort((a, b) => a.date < b.date ? -1 : 1);
      $('h-due').innerHTML = next.length ? card('Dates that need you (' + next.length + ')', '<div class="hr-alert">' + next.slice(0, 9).map(x => '<button type="button" data-go="' + esc(x.go) + '"><span><b>' + esc(x.title) + '</b> <span class="bp-num">' + esc(x.id) + '</span><br>' + esc(x.what) + '</span>' + (x.loan ? '<span>' + dueTag(x.loan) + '</span>' : S.expiry(x.date)) + '</button>').join('') + '</div>') : '';
    }
  });

  // ---------------------------------------------------------------- Catalogue: search, filters, cards and table
  const FLAGS = [['', 'All items'], ['tbd', 'TBD: count not confirmed'], ['low', 'At or below the reorder level'], ['none', 'Nothing in store'], ['out', 'Something is out'], ['buy', 'Buy'], ['rent', 'Evaluate rent'], ['cert', 'Certificate needed'], ['due', 'Certificate expired or due'], ['spec', 'Specification needed'], ['photo', 'Without a picture'], ['typical', 'Only a typical picture'], ['off', 'Not in use']];
  const blank = () => ({ q: '', cat: '', flag: '', state: '' }), picked = new Set(); let f = blank(), look = 'cards';
  const store = { get: k => { try { return JSON.parse(localStorage.getItem('store:' + k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem('store:' + k, JSON.stringify(v)); } catch (e) { /* the browser keeps nothing: the choice lasts for this visit */ } } };
  function passes(t, x, photo) {
    const flag = { '': () => t.status === 'Active', tbd: () => t.qty === C.TBD, low: () => C.lowStock(t), none: () => t.qty === 0 && C.entered(t), out: () => away(t) > 0, buy: () => t.buyOrRent === 'Buy', rent: () => t.buyOrRent === 'Rent', cert: () => t.certRequired, due: () => ['expired', 'soon'].includes(C.certState(t)), spec: () => t.specStatus === 'ACTION: Spec Needed', photo: () => !photo[t.itemId] && !F.of(t.name), typical: () => !photo[t.itemId] && !!F.of(t.name), off: () => t.status !== 'Active' };
    return (x.flag === 'off' || t.status === 'Active') && (flag[x.flag] || flag[''])() && (!x.cat || t.category === x.cat) && (!x.state || (x.state === 'none' ? !t.specStatus : t.specStatus === x.state)) && (!x.q || W.matches(x.q, t.itemId, t.name, t.spec, t.bin, t.hsn, t.certNo, t.notes, t.category));
  }
  const shown = (x, skip) => { const ph = now().photo, y = Object.assign({}, x || f, skip); return now().tools.filter(t => passes(t, y, ph)); };
  S.add('items', 'Inventory Management', {
    open: (el, a) => {
      f = blank(); const m = String(a || '').match(/^(cat|state)=(.*)$/); if (m) f[m[1]] = m[2]; else if (a) f.flag = a; look = store.get('look') || 'cards'; picked.clear();
      el.innerHTML = '<div class="bp-row">' + (whole() ? button('i-add', 'Add an item', '') : '') + button('i-lab', 'Print QR labels') + button('i-csv', 'Export CSV') + (whole() ? button('i-more', 'Change the chosen items') : '') + '<span class="st-view" role="group" aria-label="View"><button type="button" class="bp-btn soft" data-look="cards">Cards</button><button type="button" class="bp-btn soft" data-look="table">Table</button></span></div>' +
        '<section class="bp-card">' + S.search('i-find', 'Search code, name, specification, HSN, bin or certificate', S.pick('i-flag', 'Show', FLAGS, f.flag) + S.pick('i-state', 'Specification', [['', 'All']].concat(D.SPEC_STATES.map(s => [s, SHORT[s]]), [['none', 'Not checked']]), f.state) + '<div class="bp-field"><label for="i-saved">Saved filters</label><select id="i-saved"></select></div>') + '<div class="st-pills" id="i-cats" role="group" aria-label="Category"></div><div class="bp-row"><b id="i-count" role="status"></b>' + button('i-clear', 'Clear the filters') + button('i-keep', 'Save this filter') + '<span class="bp-muted" id="i-picked"></span></div></section><div id="i-list"></div>';
      const saved = () => { $('i-saved').innerHTML = '<option value="">Choose</option>' + (store.get('filters') || []).map((x, i) => '<option value="' + i + '">' + esc(x.name) + '</option>').join('') + ((store.get('filters') || []).length ? '<option value="-">Delete a saved filter\u2026</option>' : ''); }, put = () => { $('i-find').value = f.q; $('i-flag').value = f.flag; $('i-state').value = f.state; fresh(); }, fresh = () => { delete $('i-list').dataset.max; more = 24; S.draw(); };
      saved(); $('i-find').oninput = () => { f.q = $('i-find').value; fresh(); }; $('i-flag').oninput = () => { f.flag = $('i-flag').value; fresh(); }; $('i-state').oninput = () => { f.state = $('i-state').value; fresh(); };
      $('i-cats').onclick = e => { const b = e.target.closest('button'); if (b) { f.cat = b.dataset.cat; fresh(); } }; $('i-clear').onclick = () => { f = blank(); put(); };
      $('i-keep').onclick = () => U.openWindow('Save this filter', '<form><p>It is kept on this device.</p>' + U.field('sf-name', 'Name', { max: 40 }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save</button></form>', box => U.onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => { const n = U.val('sf-name'); store.set('filters', (store.get('filters') || []).filter(x => x.name !== n).concat(Object.assign({ name: n }, f)).slice(-20)); U.closeWindow(true); saved(); U.toast('The filter was saved on this device.'); }));
      $('i-saved').onchange = () => { const v = $('i-saved').value, all = store.get('filters') || []; if (v === '-') { $('i-saved').value = ''; U.openWindow('Delete a saved filter', '<ul class="bp-list">' + all.map((x, i) => '<li class="bp-row"><b style="flex:1">' + esc(x.name) + '</b><button type="button" class="bp-btn soft" data-n="' + i + '">Delete</button></li>').join('') + '</ul>', box => box.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => { store.set('filters', all.filter((x, i) => i !== Number(b.dataset.n))); U.closeWindow(true); saved(); }; })); return; } if (all[v]) { f = Object.assign(blank(), all[v]); delete f.name; put(); } };
      el.querySelectorAll('[data-look]').forEach(b => { b.onclick = () => { look = b.dataset.look; store.set('look', look); $('i-list').innerHTML = ''; S.draw(); }; });
      const chosen = () => picked.size ? now().tools.filter(t => picked.has(t.recordId)) : shown().filter(t => t.itemId);
      if ($('i-add')) $('i-add').onclick = addItem; $('i-lab').onclick = () => printLabels(chosen()); $('i-csv').onclick = () => T.stockCsv(chosen());
      if ($('i-more')) $('i-more').onclick = () => { const l = now().tools.filter(t => picked.has(t.recordId)); if (!l.length) { U.toast('Tick the items first.'); return; } S.several('Tools', l, { bin: {}, minPar: {}, category: { options: CATS }, buyOrRent: { options: [['Buy', 'Buy'], ['Rent', 'Evaluate rent']] }, specStatus: {}, certRequired: {}, certDueDate: {}, agency: {}, hsn: {}, status: { options: ['Active', 'Not in use'] } }, () => { picked.clear(); S.draw(); }); };
      $('i-list').addEventListener('click', e => { const b = e.target.closest('button[data-do]'); if (!b) return; const t = now().tools.find(x => x.recordId === b.closest('[data-rec]').dataset.rec); if (b.dataset.do === 'more') { more += 48; S.draw(); } else if (t) ({ open: () => S.run('item:' + t.itemId), issue: () => S.run('issue:' + t.itemId), edit: () => edit(t), qr: () => printLabels([t]), picture: () => showPicture(t) })[b.dataset.do](); });
    },
    draw: () => {
      const list = shown(), box = $('i-list'), all = shown(f, { cat: '' });
      $('i-cats').innerHTML = [['', 'All', all.length]].concat(CATS.map(c => [c, c, all.filter(t => t.category === c).length])).map(c => '<button type="button" data-cat="' + esc(c[0]) + '" aria-pressed="' + (f.cat === c[0]) + '">' + esc(c[1]) + ' <b>' + num(c[2]) + '</b></button>').join('');
      $('i-count').textContent = num(list.length) + ' of ' + num(now().tools.length) + ' items'; note(); document.querySelectorAll('[data-look]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.look === look)));
      if (look === 'table') { grid(box, list); return; }
      if (!list.length) { box.innerHTML = W.PICK + '<section class="bp-card"><p class="bp-empty">No item matches. Clear the filters to see all items.</p></section>'; W.ticking(box, { rows: list, pick: picked, picked: note }, 0); return; }
      box.innerHTML = W.PICK + '<div class="st-cards">' + list.slice(0, more).map(t => '<article class="st-card" data-rec="' + esc(t.recordId) + '"><label class="st-tick"><input type="checkbox" data-tick="' + esc(t.recordId) + '" aria-label="Choose ' + esc(t.itemId) + '"></label>' + face(t) + '<div><span class="bp-num">' + esc(t.itemId || 'No code yet') + '</span>' + W.state(t) + '<h3>' + esc(t.name) + '</h3><p class="bp-muted">' + esc(t.spec || 'No specification') + '</p></div><div class="st-line">' + count(t) + '</div><div class="st-tags">' + (t.bin ? '<span class="bp-tag">Bin ' + esc(t.bin) + '</span>' : '') + (C.lowStock(t) ? tag('warn', 'Reorder') : '') + (t.certRequired ? cert(t) : '') + (t.specStatus && t.specStatus !== 'Complete' ? spec(t) : '') + (t.status !== 'Active' ? tag('warn', t.status) : '') + '</div><div class="bp-row"><button type="button" class="bp-mini" data-do="open">Details</button>' + (keeps() ? '<button type="button" class="bp-mini" data-do="issue">Issue</button>' : '') + (may('Tools') ? '<button type="button" class="bp-mini" data-do="edit">Edit</button>' : '') + '<button type="button" class="bp-mini" data-do="qr">QR label</button></div></article>').join('') + '</div>' + (list.length > more ? '<button type="button" class="bp-btn soft" data-do="more" data-rec="">Show more (' + more + ' of ' + list.length + ')</button>' : '');
      W.ticking(box, { rows: list, pick: picked, picked: note }, Math.min(more, list.length)); showFaces(box);
    }
  });
  let more = 24;
  const note = () => { if ($('i-picked')) $('i-picked').textContent = picked.size ? picked.size + ' chosen' : 'Labels and CSV use this list, or the items that you tick.'; };
  const inRow = () => may('Tools') && !buying(), qtyEdit = t => inRow() && (whole() || t.qty === C.TBD);
  /** The table of items, edited in the row. */
  function grid(box, list) {
    box.onchange = null;                                                // the cards had it
    if (box.querySelector('.st-cards') || !box.querySelector('.bp-card')) box.innerHTML = '<section class="bp-card"><div></div></section>';
    W.grid(box.querySelector('.bp-card > div'), { table: 'Tools', rows: list, pick: picked, picked: note, page: 30, empty: 'No item matches. Clear the filters to see all items.', cols: [
      { name: 'itemId', label: 'Code', html: t => t.itemId ? code(t.itemId) : 'No code yet' }, { name: 'name', edit: inRow(), html: label }, { name: 'spec', edit: inRow(), entries: (t, v, why) => [['Tools', 'update', withSpec(t, v), { recordId: t.recordId, reason: why }]] }, { name: 'specStatus', label: 'Ready?', edit: inRow(), html: spec }, { name: 'qty', label: 'In store', num: true, edit: qtyEdit, html: count, reason: noteQty }, { name: 'uom', edit: inRow() && { options: D.UNITS } }, { name: 'bin', edit: inRow() }, { name: 'minPar', num: true, edit: inRow(), html: t => t.minPar === '' || t.minPar === undefined ? '' : num(t.minPar) + (C.lowStock(t) ? ' ' + tag('warn', 'Reorder') : '') }, { name: 'buyOrRent', label: 'Buy or rent', edit: may('Tools') && { options: [['Buy', 'Buy'], ['Rent', 'Evaluate rent']] }, html: toBuy }, { name: 'certDueDate', label: 'Certificate', edit: t => inRow() && t.certRequired, html: cert }],
      actions: t => (may('Tools') ? [['Edit', edit]] : []).concat(keeps() && t.itemId ? [['Issue', x => S.run('issue:' + x.itemId)]] : [], t.itemId ? [['QR label', x => printLabels([x])]] : []) });
  }

  // ---------------------------------------------------------------- One item with everything about it. The scanner opens it too.
  let one = '';
  S.add('item', 'Item', {
    open: (el, id) => { one = id; el.innerHTML = '<div id="it"></div>'; },
    draw: () => {
      const t = item(one), box = $('it'); if (!t) { box.innerHTML = '<div class="bp-note warn">' + esc(one || 'This item') + ' is not in the Store list on this device.</div>'; return; }
      if (box.querySelector('.bp-editing')) return;
      const q = now().quote[t.itemId], low = K.lowest(q, t), loans = now().loans.filter(l => l.itemId === t.itemId), out = now().passes.filter(p => p.itemId === t.itemId && p.status !== 'Accepted'), papers = files(t.itemId).filter(d => d.category !== 'Item photo');
      const facts = [['Category', t.category], ['Specification', t.spec || 'Not known'], ['Quantity', t.qty === C.TBD ? 'TBD: the count is not confirmed' : num(t.qty) + ' ' + t.uom + ' in store' + (away(t) ? ', ' + num(away(t)) + ' out, ' + num(total(t)) + ' in all' : '')], ['Count confirmed by', t.qtyConfirmedBy ? t.qtyConfirmedBy + ', ' + when(t.qtyConfirmedAt) : t.qty === C.TBD ? '' : 'Nobody yet. Every item starts with 0'], ['Needed', t.needQty === '' || t.needQty === undefined ? '' : plain(t.needQty) + (t.needQty === C.TBD ? '' : ' ' + t.uom)], ['To buy', T.need(t).buy ? num(T.need(t).buy) + ' ' + t.uom + ' (' + T.need(t).reason.toLowerCase() + ')' : T.need(t).asked ? 'Asked for: ' + num(T.need(t).asked) : ''], ['Bin', t.bin], ['Reorder level', t.minPar === '' ? '' : t.minPar], ['HSN', t.hsn], ['Unit price', t.unitPrice === '' ? '' : S.rupees(t.unitPrice)], ['Lowest quote', low && low.vendor >= 0 ? S.rupees(low.rate) + (q.vendorRates[low.vendor].name ? ', ' + q.vendorRates[low.vendor].name : '') : ''], ['Buy or rent', t.buyOrRent === 'Rent' ? 'Evaluate rent' : t.buyOrRent], ['Certificate', t.certRequired ? [t.certNo, t.agency].filter(Boolean).join(', ') || 'Needed, no number yet' : 'Not needed'], ['Notes', t.notes]].filter(x => x[1] !== '' && x[1] !== undefined);
      const lock = C.lockedWhy(t);
      box.innerHTML = card(t.name, (lock ? '<div class="bp-note ' + (C.certState(t) === 'expired' ? 'bad' : 'warn') + '">' + esc(lock) + '</div>' : '') + '<div class="st-one">' + face(t) + '<div><p><span class="bp-num">' + esc(t.itemId) + '</span> ' + spec(t) + ' ' + cert(t) + (C.lowStock(t) ? ' ' + tag('warn', 'Reorder') : '') + (t.status !== 'Active' ? ' ' + tag('warn', t.status) : '') + '</p><dl class="ad-dl">' + facts.map(x => '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>').join('') + '</dl></div></div><div class="bp-row hr-gap">' + (keeps() ? button('it-issue', 'Issue', '') + button('it-pass', 'Tool pass') : '') + (may('Tools') ? button('it-edit', 'Edit') : '') + button('it-qr', 'QR label') + (keeps() ? button('it-photo', 'Add a picture') + button('it-cert', 'Add a certificate') : '') + '<a class="bp-btn soft" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?tbm=isch&amp;q=' + encodeURIComponent(t.searchWords || t.name) + '">Find a picture on Google</a>' + (t.certLink ? '<a class="bp-btn soft" target="_blank" rel="noopener noreferrer" href="' + esc(t.certLink) + '">Open the certificate link</a>' : '') + button('it-hist', 'History') + (whole() ? button('it-stop', 'Cancel the item') : '') + '</div>') +
        '<div class="ad-two">' + card('Who has it', '<div id="it-out"></div>') + card('Certificates and papers', '<div id="it-files"></div>') + '</div>' + card('Earlier issues', '<div id="it-old"></div>');
      W.grid($('it-out'), { table: 'Loans', rows: loans.filter(l => C.held(l)).concat(out.map(p => ({ recordId: p.recordId, pass: p, loanId: p.passId, qty: p.qty, due: p.due, status: p.status }))), empty: 'Everything is in the store.', cols: [{ name: 'loanId', label: 'Number' }, { name: 'empId', label: 'With', html: l => esc(l.pass ? l.pass.issuedTo : nameOf(l.empId)) + (l.site ? '<br><span class="bp-muted">' + esc(l.site) + '</span>' : '') }, { name: 'qty', num: true, html: l => num(l.pass ? l.qty : C.held(l)) }, { name: 'due', html: l => dueTag(l.pass || l) }], actions: l => l.pass ? [['Open', () => S.run('passes')]] : keeps() && l.loanId ? [['Return', () => T.giveBack(l)]] : [] });
      W.grid($('it-files'), { table: 'Vault_Documents', rows: papers, empty: 'No paper is saved for this item.', cols: [{ name: 'documentId', label: 'No' }, { name: 'title' }, { name: 'expiry', label: 'Valid until', html: d => S.expiry(d.expiry) }], actions: d => [['Open', (r, b) => U.openFile(b, r.recordId)]] });
      W.grid($('it-old'), { table: 'Loans', rows: S.newest(loans.filter(l => l.status === 'Returned'), 'issued'), page: 10, empty: 'Nothing was returned yet.', cols: [{ name: 'loanId' }, { name: 'empId', label: 'Worker', html: l => esc(nameOf(l.empId)) }, { name: 'qty', num: true }, { name: 'issued', html: l => esc(when(l.issued)) }, { name: 'returned', html: l => esc(when(l.returned)) }, { name: 'condition' }] });
      const on = (id, fn) => { if ($(id)) $(id).onclick = fn; };
      on('it-issue', () => S.run('issue:' + t.itemId)); on('it-pass', () => S.run('passes:' + t.itemId)); on('it-edit', () => edit(t)); on('it-qr', () => printLabels([t])); on('it-photo', () => addFile(t, 'photo')); on('it-cert', () => addFile(t, 'cert')); on('it-hist', () => W.history('Tools', t)); on('it-stop', () => stop(t));
      const pic = box.querySelector('button.st-face'); if (pic) pic.onclick = () => showPicture(t);
      showFaces(box);
    }
  });

  Object.assign(T, { now: now, due: dueTag, item: item, person: person, nameOf: nameOf, active: active, total: total, away: away, count: count, plain: plain, cert: cert, spec: spec, label: label, code: code, itemCell: itemCell, sites: sites, itemList: itemList, peopleList: peopleList, choose: choose, typedItem: typedItem, typedPerson: typedPerson, needItem: needItem, needPerson: needPerson,
    many: many, plusDays: plusDays, face: face, showFaces: showFaces, showPicture: showPicture, addFile: addFile, files: files, edit: edit, overdue: overdue, may: may, whole: whole, keeps: keeps, isStore: isStore, mode: mode, CATS: CATS, SHORT: SHORT, today: today });
})(self);
