/* BALSONS v2027 Main Gate Portal: the parts that every screen uses, the dashboard, the reports and the backup. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, live = S.live, card = S.card, button = S.button, num = S.num, days = S.days;
  const G = B.gate = {}, today = () => C.todayIndia(), mode = () => (X.me() || {}).mode, whole = () => mode() === 'Full access', isGate = () => (X.me() || {}).seat === 'gate';
  const RESERVED = ['CHL', 'IN', 'OUT', 'VIS'], LEAST = 20, OUT_DAYS = 30;
  const indiaDay = t => t ? new Date(Date.parse(t) + 19800000).toISOString().slice(0, 10) : '', nowIso = () => new Date(X.now()).toISOString(), plusDays = n => new Date(Date.parse(today()) + n * 86400000).toISOString().slice(0, 10), clock = t => when(t).split(', ').pop();
  const round = n => Math.round(n * 1000) / 1000, by = (list, key) => { const m = {}; list.forEach(x => { m[x[key]] = x; }); return m; };

  // ---------------------------------------------------------------- What is known, worked out once for each change
  let memo = null; X.on('records', () => { memo = null; });
  function now() {
    if (memo) return memo;
    const m = memo = { worker: by(live('Employees').filter(e => e.empId), 'empId'), con: by(live('Contractors'), 'contractorId'), orders: live('Work_Orders'), tools: live('Tools').filter(t => t.itemId && t.status === 'Active'), passes: live('Tool_Passes'), moves: live('Worker_Movements'), visitors: live('Visitors'), vehicles: live('Vehicles'), inward: live('Material_Inward'), outward: live('Material_Outward'), store: by(live('Gate_Acceptance'), 'gateRef'), vendor: by(live('Vendors'), 'vendorId') };
    m.tool = by(m.tools, 'itemId'); m.challans = challans(); m.buys = buys(m);
    return m;
  }
  /** Purchase orders that may still bring goods, with what is open on each line. The Gate gets no price. Work without a delivery is left out. */
  function buys(m) {
    const waiting = C.atGate(m.inward, m.store), lines = live('Purchase_Order_Lines');
    return live('Purchase_Orders').filter(o => (o.status === 'Sent' || o.status === 'Part received') && !C.isWork(o)).map(o => { const own = lines.filter(l => l.orderId === o.orderId).sort((a, b) => a.line - b.line); return Object.assign({}, o, { name: (m.vendor[o.vendorId] || {}).name || o.vendorId, part: own.some(l => C.stillOpen(l, waiting[l.lineId]) < l.qty), open: own.map(l => Object.assign({}, l, { left: C.stillOpen(l, waiting[l.lineId]) })).filter(l => l.left > 0) }); }).filter(o => o.open.length).sort((a, b) => String(a.requiredBy || '9').localeCompare(String(b.requiredBy || '9')));
  }
  /** Challans with their lines. Material that came back and still waits to be sent is counted already, so that nothing is taken back twice. */
  function challans() {
    const back = {}, add = (id, n) => { if (id) back[id] = round((back[id] || 0) + n); }, lines = live('Challan_Items');
    R.list('Material_Inward').filter(m => m._waiting && !m._refused && m.challan).forEach(m => { if (!m.version && m.status !== 'Cancelled') add(m.lineId, m.qty); if (m.version && m.status === 'Cancelled') add(m.lineId, -m.qty); });
    return live('Challans').map(c => {
      const own = lines.filter(l => (c.ref && l.ref === c.ref) || l.ref === '@' + c.recordId).sort((a, b) => (a.line || 99) - (b.line || 99)).map(l => { const n = round((back[l.lineId] || 0) + (back['@' + l.recordId] || 0)); return n ? Object.assign({}, l, { receivedBack: round((l.receivedBack || 0) + n), _waiting: true }) : l; });
      const some = own.some(l => l.receivedBack > 0), all = own.length > 0 && own.every(l => C.pending(l) <= 0), changed = own.some(l => back[l.lineId] || back['@' + l.recordId]);
      return Object.assign({}, c, { items: own, open: c.type === 'Returnable' ? own.filter(l => C.pending(l) > 0) : [] }, changed && ['Open', 'Partially Returned', 'Returned'].includes(c.status) ? { status: all ? 'Returned' : some ? 'Partially Returned' : 'Open', _waiting: true } : {});
    });
  }
  const isOpen = c => c.type === 'Returnable' && (c.status === 'Open' || c.status === 'Partially Returned'), late = () => now().challans.filter(c => isOpen(c) && days(c.expectedBack) < 0).sort((a, b) => a.expectedBack < b.expectedBack ? -1 : 1);
  /** How another record names this one: by its number, or by its code until the server has it. */
  const link = (r, key) => r.version ? r[key] : '@' + r.recordId, linked = (table, value) => !value ? null : R.list(table).find(r => value[0] === '@' ? r.recordId === value.slice(1) : r[D.TABLES[table].key] === value) || null;
  const numberOf = (table, value) => { const r = linked(table, value), k = r && r[D.TABLES[table].key]; return k || (/^@/.test(value || '') ? 'No number yet' : value || ''); };
  const itemNames = () => now().tools.map(t => t.itemId + ' ' + t.name);
  const itemOptions = () => itemNames().map(x => '<option value="' + esc(x) + '">').join('');
  /** "HF-010 Allen key" from the suggestions gives the item code, the name and the unit. */
  const itemOf = text => { const t = String(text || '').trim(), hit = now().tool[t.split(' ')[0].toUpperCase()] || now().tools.find(x => x.name.toLowerCase() === t.toLowerCase()); return hit ? { itemCode: hit.itemId, description: hit.name, unit: hit.uom } : { itemCode: '', description: t, unit: '' }; };
  const ref = (table, r) => '<span class="bp-num">' + esc(r[D.TABLES[table].key] || 'No number yet') + '</span>';
  const inside = list => list.filter(x => x.status === 'Inside'), stale = x => x.status === 'Inside' && indiaDay(x.timeIn) < today();
  const since = x => x.status !== 'Inside' ? (x.timeOut ? esc(when(x.timeOut)) : tag('warn', 'Not marked out')) : stale(x) ? tag('bad', 'Since ' + when(x.timeIn)) : tag('run', 'Inside');
  const guardNote = '<div class="bp-note">Guard mode: you can add entries and mark people and vehicles out. Changing, cancelling and exporting need the PIN of the Gate seat. <button type="button" class="bp-link" data-go="!mode">Leave Guard mode</button></div>';

  // ---------------------------------------------------------------- Saving, with a number that was reserved for this device
  /** list: entries as for W.send. Material, visitors and challans get their final number here, so that a paper printed offline is right. */
  async function save(list, again) {
    const taken = [];
    if (isGate() && !again) for (const e of list) { const t = D.TABLES[e[0]]; if (e[1] === 'create' && RESERVED.includes(t.series) && !e[2][t.key]) { const n = await R.takeNumber(t.series); if (n) { e[2][t.key] = n; taken.push([t.series, n, e]); } } }
    try { return await W.send(list); } catch (e) {
      const bad = /was not reserved|is already in use/.test(e.message);
      for (const [series, n, x] of taken) { if (R.list(x[0]).some(r => r[D.TABLES[x[0]].key] === n)) continue; delete x[2][D.TABLES[x[0]].key]; if (!bad) await R.giveBack(series, n); }
      if (bad && taken.length && !again && !list.some(x => R.list(x[0]).some(r => x[3] && r.recordId === x[3].code))) return save(list, true);      // the server has other numbers now, and gives one itself
      throw e;
    } finally { fillUp(); }
  }
  let filling = false, lastFill = 0;
  /** Keeps at least 20 numbers of each kind on this device. */
  async function fillUp() {
    if (filling || !isGate() || !X.connected() || navigator.onLine === false) return;
    filling = true;
    try { for (const s of RESERVED) await R.topUp(s, LEAST); lastFill = Date.now(); } catch (e) { lastFill = Date.now() - 45000; setTimeout(fillUp, 15000); } finally { filling = false; readiness(); if (X.me() && $('d-nums')) numbers(); }      // an answer that was lost is asked for again soon
  }
  const noNumbers = async () => (await Promise.all(RESERVED.map(s => R.numbersLeft(s)))).some(l => !l.length);
  U.offlineNeeds.push(async () => isGate() && await noNumbers() ? 'The numbers for papers have not arrived yet.' : '');
  /** Says on the dashboard if this device can go offline now: a number of each kind, and the page files. */
  let waits = false;
  async function readiness() {
    if (!$('h-offline') || !isGate()) return;
    const empty = await noNumbers(), files = await U.pageFiles(), box = $('h-offline');
    if (!box) return;
    if (!files && !waits && 'serviceWorker' in navigator) { waits = true; navigator.serviceWorker.ready.then(readiness); }      // on a slow connection the files come after the numbers
    box.innerHTML = empty ? '<div class="bp-note warn">Not ready for work without internet yet. ' + (X.connected() && navigator.onLine !== false ? 'Stay connected for a minute, this device is still getting its numbers.' : 'This device has no numbers. A paper gets its number when the connection is back.') + '</div>'
      : !files ? '<div class="bp-note warn">You can enter without internet as long as this page stays open. The page files are not kept yet, so do not close it.</div>' : '<p class="bp-muted gt-ready">' + tag('ok', 'Ready for work without internet') + '</p>';
  }
  X.on('records', () => { if (X.me() && R.status().lastSync && !R.status().busy && Date.now() - lastFill > 60000) fillUp(); });

  /** Marks a person or a vehicle out. One from an earlier day is closed without a time, because nobody knows when it left. */
  async function markOut(table, r, what) {
    const old = stale(r), go = async () => U.outcome((await W.send([[table, 'update', old ? { status: 'Left' } : { status: 'Left', timeOut: nowIso() }, { recordId: r.recordId }]]))[0], what + ', time out');
    if (!old) return go();
    W.ask('Mark out ' + what, 'This entry is from ' + when(r.timeIn) + '. If ' + what + ' leaves only now, press "Leaves now". If the check-out was forgotten that day, close it without a time.', 'Close without a time', go, { noReason: true, calm: true });
    $('w-no').insertAdjacentHTML('beforebegin', button('w-now', 'Leaves now')); S.act('w-now', async () => { const a = await W.send([[table, 'update', { status: 'Left', timeOut: nowIso() }, { recordId: r.recordId }]]); U.closeWindow(true); return U.outcome(a[0], what + ', time out'); });
  }

  // ---------------------------------------------------------------- Photos
  const taken = {};                                                    // pictures of this visit, for a pass that is printed at once
  const photoField = (id, text) => '<div class="bp-field"><label for="' + id + '">' + esc(text) + '</label><input type="file" id="' + id + '" accept="image/*" capture="environment"><small>The photo is made smaller and kept in the Gate vault.</small></div>';
  /** The picture of the field, already small: { code, file } or null. The record gets the code first, and the picture follows. */
  async function photoOf(id) { const f = $(id) && $(id).files[0]; if (!f) return null; if (!/^image\//.test(f.type)) throw X.fail('BAD_INPUT', 'Choose a photo.'); return { code: X.uid(), file: await U.shrink(f) }; }
  async function keepPhoto(p, entryCode, title) { taken[p.code] = p.file; return R.upload(p.file, { department: 'gate', folder: 'eway', category: 'Gate photo', title: title, reference: '@' + entryCode }, p.code); }
  async function getPhoto(code) { if (!taken[code]) taken[code] = (await X.call('openFile', { recordId: code }, 120000)).file; return taken[code]; }
  const showPhoto = r => async () => { try { const f = await getPhoto(r.photo); U.openWindow('Photo of ' + (r.ref || r.passNo || 'this entry'), '<img class="gt-photo" src="' + esc(f) + '" alt="Photo made at the Gate">'); } catch (e) { return e.code === 'OFFLINE' || e.code === 'SIGN_IN_REQUIRED' ? 'Photos open only with internet.' : e.message; } };

  const whatsApp = text => root.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  const remind = c => whatsApp('BALSONS Main Gate reminder: challan ' + (c.ref || '') + ' was due back on ' + P.dmy(c.expectedBack) + ' (' + -days(c.expectedBack) + ' days late). Still pending: ' + c.open.map(i => i.description + ' ' + num(C.pending(i)) + ' ' + i.unit).join(', ') + '. Vehicle ' + (c.vehicle || 'not noted') + '. To: ' + ((c.receiver || {}).name || '') + '.');

  // ---------------------------------------------------------------- Dashboard
  S.add('home', 'Main Gate', {
    open: el => {
      el.innerHTML = S.syncRow(whole() ? button('h-guard', 'Start Guard mode') : '') + (whole() ? '' : guardNote) +
        S.keys([['Inward', 'सामान अंदर', 'inward', 'in', true], ['Outward', 'सामान बाहर', 'outward', 'out', true], ['Worker check-in', 'कर्मचारी', 'workers', 'badge'], ['Visitor', 'आगंतुक', 'visitors', 'person'], ['Vehicle', 'वाहन', 'vehicles', 'truck'], ['New challan', 'चालान', 'newchallan', 'paper']]) + '<div id="h-offline" aria-live="polite"></div><div id="h-do"></div><div id="h-tiles"></div><div id="h-late"></div><div id="h-tpi"></div><div class="ad-two">' +
        card('Material in the last ' + OUT_DAYS + ' days', '<div id="h-chart"></div>') + card('Latest entries', '<ul class="bp-list" id="h-last"></ul>') + '</div>';
      if ($('h-guard')) $('h-guard').onclick = () => U.mode();
    },
    draw: () => {
      const m = now(), all = m.inward.concat(m.outward), cat = (...c) => all.filter(x => c.includes(x.category)).length, on = list => list.filter(x => x.date === today()).length, open = m.challans.filter(isOpen), over = late(), st = R.status(), todo = [];
      const tpi = m.inward.filter(x => x.tpiDue && days(x.tpiDue) <= 30).sort((a, b) => a.tpiDue < b.tpiDue ? -1 : 1), old = [m.moves, m.visitors, m.vehicles].reduce((n, l) => n + l.filter(stale).length, 0), pass = m.passes.filter(p => p.status === 'At gate').length, draft = m.outward.filter(o => o.category === 'Returnable' && !o.challan).length;
      const n = S.plural;
      if (st.refused) todo.push(['bad', 'Not accepted', n(st.refused, 'entry', 'entries') + ' not accepted', 'The server gave the reason. Correct the entry or remove it.', '!links', 'Look']); if (over.length) todo.push(['bad', 'Late', n(over.length, 'challan') + ' overdue', 'Material that should be back by now', 'challans:late', 'Look']); if (old) todo.push(['bad', 'Check', old + ' not marked out on an earlier day', 'A worker, a visitor or a vehicle still stands as inside.', 'inside', 'Check']);
      if (pass) todo.push(['warn', 'To do', n(pass, 'tool pass', 'tool passes') + ' from Store', 'Make the challan before the tool leaves.', 'challans:passes']); if (draft) todo.push(['warn', 'To do', draft + ' returnable without a challan', 'Material that must come back needs a challan.', 'outward']); if (R.clashCount) todo.push(['warn', 'Decide', R.clashCount + ' changed in two places', 'Both versions are kept until you choose.', '!links', 'Choose']);
      if (st.waiting) todo.push(['send', 'Not sent', st.waiting + ' waiting to be sent', 'Safe on this device. They go by themselves when the internet is back.', '!links', 'Look']);
      readiness();
      $('h-do').innerHTML = S.waiting(todo);
      const conIn = new Set(inside(m.moves).map(x => (m.worker[x.empId] || {}).contractorId).filter(Boolean)).size;
      $('h-tiles').innerHTML = S.tiles([['Workers inside', num(inside(m.moves).length), 'Check in or out', 'workers'], ['Visitors inside', num(inside(m.visitors).length), '', 'visitors'], ['Vehicles inside', num(inside(m.vehicles).length), '', 'vehicles'], ['Active contractors', num(Object.values(m.con).filter(c => c.status === 'Active').length), conIn + ' with workers inside', 'contractors'],
        ['Inward entries', num(m.inward.length), on(m.inward) + ' today', 'inward'], ['Outward entries', num(m.outward.length), on(m.outward) + ' today', 'outward'], ['Open challans', num(open.length), over.length ? over.length + ' overdue' : 'None overdue', 'challans'], ['Waiting to send', num(st.waiting), st.waiting ? 'Safe on this device' : 'Everything is sent', '!links'],
        ['Tools and equipment', num(cat('Tools', 'Equipment')), 'entries in and out', 'inward'], ['Returnables', num(cat('Returnable')), 'entries in and out', 'inward'], ['Consumables', num(cat('Consumables')), 'entries in and out', 'inward']]);
      $('h-late').innerHTML = over.length ? card('Overdue challans (' + over.length + ')', '<ul class="bp-list">' + over.slice(0, 8).map((c, i) => '<li class="bp-row gt-line"><span><b>' + esc(c.ref || 'No number yet') + '</b> ' + tag('bad', -days(c.expectedBack) + ' day' + (days(c.expectedBack) === -1 ? '' : 's') + ' late') + '<br><span class="bp-muted">' + esc([(c.receiver || {}).name, c.vehicle, c.open.map(l => l.description + ' ' + num(C.pending(l)) + ' ' + l.unit).join(', ')].filter(Boolean).join(' \u00b7 ')) + '</span></span><span class="bp-row"><button type="button" class="bp-btn soft" data-go="challan:' + esc(c.recordId) + '">Open</button><button type="button" class="bp-btn soft" data-wa="' + i + '">Remind</button></span></li>').join('') + '</ul>') : '';
      $('h-late').querySelectorAll('[data-wa]').forEach(b => { b.onclick = () => remind(over[b.dataset.wa]); });
      $('h-tpi').innerHTML = tpi.length ? card('Certificates expired or due in 30 days (' + tpi.length + ')', '<div class="hr-alert">' + tpi.slice(0, 9).map(x => '<button type="button" data-rec="' + esc(x.recordId) + '"><span><b>' + esc(x.description) + '</b> <span class="bp-num">' + esc(x.ref || '') + '</span><br>' + (x.itemCode ? 'Store item ' + esc(x.itemCode + (m.tool[x.itemCode] ? ' ' + m.tool[x.itemCode].name : '')) : 'No Store item') + '</span>' + S.expiry(x.tpiDue) + '</button>').join('') + '</div>') : '';
      $('h-tpi').querySelectorAll('[data-rec]').forEach(b => { b.onclick = () => G.openEntry('Material_Inward', b.dataset.rec); });
      const from = plusDays(-OUT_DAYS), near = l => l.filter(x => x.date >= from), rows = D.GATE_CATEGORIES.map(c => [c, near(m.inward).filter(x => x.category === c).length, near(m.outward).filter(x => x.category === c).length]), most = Math.max(1, ...rows.flatMap(r => [r[1], r[2]]));
      $('h-chart').innerHTML = '<p class="gt-key"><i class="in"></i> Inward <i class="out"></i> Outward</p><div class="gt-chart">' + rows.map(r => '<div><span>' + esc(r[0]) + '</span><div>' + [['in', r[1], 'inward'], ['out', r[2], 'outward']].map(b => '<p><i class="' + b[0] + '" style="width:' + Math.round(b[1] / most * 100) + '%"></i><b aria-label="' + b[2] + '">' + num(b[1]) + '</b></p>').join('') + '</div></div>').join('') + '</div>';
      const last = m.inward.map(x => ['In', x, x.description + ', ' + num(x.qty) + ' ' + x.unit, x.party]).concat(m.outward.map(x => ['Out', x, x.description + ', ' + num(x.qty) + ' ' + x.unit, x.party]), m.visitors.map(x => ['Visitor', x, x.name, 'to see ' + x.host]), m.vehicles.map(x => ['Vehicle', x, x.vehicle, x.driver || x.purpose]), m.moves.map(x => ['Worker', x, (m.worker[x.empId] || {}).name || x.empId, x.status])).sort((a, b) => String(b[1].createdAt).localeCompare(String(a[1].createdAt))).slice(0, 8);
      $('h-last').innerHTML = last.map(x => '<li><span class="bp-tag">' + x[0] + '</span> <b>' + esc(x[2]) + '</b>' + W.state(x[1]) + '<br><span class="bp-muted">' + esc([x[3], when(x[1].createdAt)].filter(Boolean).join(', ')) + '</span></li>').join('') || '<li class="bp-muted">Nothing is entered yet.</li>';
    }
  });

  // ---------------------------------------------------------------- Reports
  const CSVS = [
    ['Inward', () => now().inward, 'Material_Inward', ['ref', 'date', 'party', 'vehicle', 'category', 'itemCode', 'description', 'qty', 'unit', 'condition', 'eway', 'gross', 'tare', 'net', 'tpiDue', 'challan']],
    ['Outward', () => now().outward, 'Material_Outward', ['ref', 'date', 'party', 'vehicle', 'category', 'itemCode', 'description', 'qty', 'unit', 'expectedBack', 'eway', 'gross', 'tare', 'net', 'passId', 'challan']],
    ['Challans', () => now().challans, 'Challans', ['ref', 'date', 'type', 'status', 'vehicle', 'expectedBack', 'passId', 'note'], [['Sender', c => (c.sender || {}).name], ['Receiver', c => (c.receiver || {}).name], ['Items', c => c.items.map(i => i.description + ' ' + i.qty + ' ' + i.unit).join('; ')], ['Received Back', c => c.items.filter(i => i.receivedBack).map(i => i.description + ' ' + i.receivedBack + ' ' + i.unit).join('; ')], ['Pending', c => c.open.map(i => i.description + ' ' + C.pending(i) + ' ' + i.unit).join('; ')]]],
    ['Visitors', () => now().visitors, 'Visitors', ['passNo', 'name', 'company', 'phone', 'host', 'purpose', 'vehicle', 'idType', 'idLast', 'status'], 'time'],
    ['Vehicles', () => now().vehicles, 'Vehicles', ['vehicleEntryId', 'vehicle', 'vehicleType', 'driver', 'phone', 'licence', 'purpose', 'status'], 'time'],
    ['Workers', () => now().moves, 'Worker_Movements', ['movementId', 'empId', 'status', 'warning', 'note'], 'time', [['Name', x => (now().worker[x.empId] || {}).name], ['Department', x => (now().worker[x.empId] || {}).dept]]]
  ], TIMES = [['In', x => x.timeIn ? when(x.timeIn) : ''], ['Out', x => x.timeOut ? when(x.timeOut) : '']];
  /** name: one of the lists above. list: the rows to export, or empty for every row between the two dates. */
  function exportCsv(name, list, from, to) {
    const x = CSVS.find(c => c[0] === name), dayOf = r => r.date || indiaDay(r.timeIn), rows = list || S.newest(x[1]().filter(r => (!from || dayOf(r) >= from) && (!to || dayOf(r) <= to)), 'createdAt');
    const cols = W.csvCols(x[2], x[3]).map(c => c[0] === 'Linked Challan' ? [c[0], r => numberOf('Challans', r.challan)] : c);
    W.csv('Gate_' + name, cols.concat(x[4] === 'time' ? TIMES : x[4] || [], x[5] || []), rows);
  }
  const workerRows = day => now().moves.filter(m => indiaDay(m.timeIn) === day).map(m => { const w = now().worker[m.empId] || {}; return [m.movementId || 'Waiting', m.empId, w.name || '', w.dept || '', when(m.timeIn), m.timeOut ? when(m.timeOut) : m.status === 'Inside' ? 'Inside' : 'Not marked out']; });
  async function dailyReport(day) {
    const m = now(); let g = { inward: m.inward, outward: m.outward, vehicles: m.vehicles, visitors: m.visitors };
    if (days(day) < -25) { const r = (await S.direct('gateDay', { date: day })).day; g = { inward: r.Material_Inward, outward: r.Material_Outward, vehicles: r.Vehicles, visitors: r.Visitors }; }
    P.show(P.dailyReport(day, Object.assign(g, { challans: m.challans, items: m.challans.flatMap(c => c.items.map(i => Object.assign({}, i, { ref: c.ref }))), workers: days(day) < -25 ? null : workerRows(day), made: days(day) < -25 ? null : m.challans.filter(c => c.date === day && c.status !== 'Cancelled') })));
  }
  S.add('reports', 'Reports', {
    open: el => {
      el.innerHTML = '<div class="ad-two">' + card('Daily gate report', '<div class="ad-filter"><div class="bp-field"><label for="r-day">Day</label><input type="date" id="r-day" value="' + today() + '" max="' + today() + '"></div>' + button('r-go', 'Preview and print', '') + '</div><p class="bp-muted">A day more than 25 days ago is loaded from the server and needs the internet.</p>', '', 'reports') +
        card('Closing time list', '<p>Workers, visitors and vehicles that are still inside.</p>' + button('r-close', 'Preview and print', '')) + '</div>' +
        (whole() ? card('Lists for Excel (CSV)', '<div class="ad-filter"><div class="bp-field"><label for="r-from">From</label><input type="date" id="r-from"></div><div class="bp-field"><label for="r-to">To</label><input type="date" id="r-to"></div></div><div class="bp-row">' + CSVS.map((c, i) => '<button type="button" class="bp-btn soft" data-csv="' + i + '">' + c[0] + '</button>').join('') + '</div><p class="bp-muted">The files hold the entries that are on this device. Each challan stands on one line.</p>') : guardNote);
      S.act('r-go', async () => { const d = $('r-day').value; if (!d || d > today()) return 'Choose a day that is not in the future.'; await dailyReport(d); }); $('r-close').onclick = () => P.show(G.closingPaper());
      el.querySelectorAll('[data-csv]').forEach(b => { b.onclick = () => exportCsv(CSVS[b.dataset.csv][0], null, $('r-from').value, $('r-to').value); });
    },
    draw: () => {}
  });

  // ---------------------------------------------------------------- Backup and reserved numbers
  S.add('data', 'Backup and reserved numbers', {
    open: el => {
      if (!whole() || !isGate()) { el.innerHTML = isGate() ? guardNote : '<div class="bp-note">Only the Main Gate seat can save its backup. Admin has its own backup under System health.</div>'; return; }
      el.innerHTML = '<div class="bp-note">Entries are sent to the server by themselves. Every database is also copied to the vault each night.</div><div class="ad-two">' + card('Save a backup file', '<p>One file with every record of the Main Gate. It holds names and phone numbers, so keep it private.</p>' + button('d-save', 'Save the backup', ''), '', 'backup') +
        card('Numbers for offline work', '<p>These numbers are kept on this device, so that a paper printed without internet has its final number.</p><dl class="ad-dl" id="d-nums"></dl><p>' + button('d-return', 'Return the unused numbers') + '</p><p class="bp-muted">Do this only before the device is given away. Returned numbers are logged and never used again.</p>', '', 'numbers') + '</div>';
      S.act('d-save', async () => { const f = (await S.direct('gateExport')).file; B.paper.download('BALSONS_Gate_backup_' + today() + '.json', JSON.stringify(f, null, 1), 'application/json'); return 'The backup file was saved.'; });
      S.act('d-return', async () => { lastFill = Date.now(); const n = await R.returnNumbers(RESERVED); numbers(); return n + ' unused numbers were returned.'; });
    },
    draw: () => { if ($('d-nums')) numbers(); }
  });
  async function numbers() { const l = await Promise.all(RESERVED.map(s => R.numbersLeft(s))); if ($('d-nums')) $('d-nums').innerHTML = [['Challans', l[0]], ['Inward', l[1]], ['Outward', l[2]], ['Visitor passes', l[3]]].map(x => '<dt>' + x[0] + '</dt><dd>' + (x[1].length ? x[1].length + ', next ' + esc(x[1][0]) : 'none') + '</dd>').join(''); }

  /** The From and To fields of a list. */
  const between = id => '<div class="gt-dates"><div class="bp-field"><label for="' + id + '-from">From</label><input type="date" id="' + id + '-from"></div><div class="bp-field"><label for="' + id + '-to">To</label><input type="date" id="' + id + '-to"></div></div>', within = (id, day) => (!$(id + '-from').value || day >= $(id + '-from').value) && (!$(id + '-to').value || day <= $(id + '-to').value);
  /** What to say about a scanned number that stands in no list: it was cancelled, or this device does not know it. */
  const missing = (table, field, no) => no + (R.find(table, field, no) ? ' was cancelled.' : ' is not on this device.');
  Object.assign(G, { missing: missing, now: now, today: today, whole: whole, isGate: isGate, indiaDay: indiaDay, nowIso: nowIso, plusDays: plusDays, clock: clock, isOpen: isOpen, late: late, link: link, linked: linked, numberOf: numberOf, itemNames: itemNames, itemOptions: itemOptions, itemOf: itemOf, ref: ref, inside: inside, stale: stale, since: since, guardNote: guardNote, save: save, fillUp: fillUp, markOut: markOut, photoField: photoField, photoOf: photoOf, keepPhoto: keepPhoto, getPhoto: getPhoto, showPhoto: showPhoto, whatsApp: whatsApp, remind: remind, exportCsv: exportCsv, between: between, within: within });
})(self);
