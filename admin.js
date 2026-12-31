/* BALSONS v2027 Admin Portal: menu, command centre, quick screens of the departments, vault, approvals, seats, audit log and system health.
 * Every screen works on the real records of the departments. Admin keeps no copy. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, F = B.frame, P = B.docs, Y = B.adminBuy, Z = B.adminSpend, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, cfg = root.BALSONS_CONFIG;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, num = n => Number(n).toLocaleString('en-IN');
  const live = t => R.list(t).filter(r => r.status !== 'Cancelled' && !r._refused);
  const newest = (list, by) => list.sort((a, b) => String(b[by] || b.createdAt || 'z').localeCompare(String(a[by] || a.createdAt || 'z')));
  const today = () => C.todayIndia(), days = d => Math.round((Date.parse(d) - Date.parse(today())) / 86400000);
  const mb = n => n > 1e9 ? (n / 1073741824).toFixed(1) + ' GB' : (n / 1048576).toFixed(1) + ' MB';
  const expiry = d => !d ? '' : days(d) < 0 ? tag('bad', 'Expired ' + P.dmy(d)) : days(d) <= 30 ? tag('warn', 'Due ' + P.dmy(d)) : tag('ok', P.dmy(d));
  const qty = t => t.qty === C.TBD || t.qty === '' || t.qty === undefined ? tag('tbd', 'TBD') : num(t.qty);
  const CATS = Object.keys(D.SERIES.ITEM.letters), GATE_CATS = D.GATE_CATEGORIES;
  const DEPTS = ['Site Engineering', 'Mechanical', 'Rigging', 'Electrical', 'Safety', 'Store', 'Administration'];
  const names = (t, f) => Array.from(new Set(live(t).map(r => r[f]).filter(Boolean))).sort();
  const employee = id => R.find('Employees', 'empId', id);
  let view = 'home', health = null, events = null, readAt = 0;

  // ---------------------------------------------------------------- Menu
  const MENU = [
    ['', [['Command centre', 'home', 'home'], ['360° Dossier', 'dossier', 'search'], ['Monthly summary', 'summary', 'chart'], ['Approvals', 'approvals', 'check']]],
    ['Portals', [['HR', 'hr', 'people'], ['Main Gate', 'gate', 'truck'], ['Challan v4', 'challan', 'paper'], ['Store', 'store', 'box'], ['Purchase', 'purchase', 'cart'], ['Expense', 'expense.html', 'money']]],
    ['Watch and protect', [['Expiry Radar', 'radar', 'bell'], ['Document vault', 'vault', 'vault'], ['Seats and PINs', 'seats', 'badge'], ['Audit log', 'audit', 'clock'], ['Data of one person', 'person', 'person']]],
    ['Rates and system', [['Statutory rate table', 'rates', 'money'], ['System health', 'system', 'shield'], ['Device check', 'check.html', 'check']], 'gear'],
    ['', [['Manual & Help/FAQ', 'help', 'ask']]]
  ];
  const QUICK = [['Home', 'home', 'home'], ['Approvals', 'approvals', 'check'], ['Scan', '!scan', 'qr'], ['Radar', 'radar', 'bell']];
  const HEADS = { home: 'Command centre', dossier: '360° Dossier', hr: 'HR quick screen', gate: 'Main Gate quick screen', challan: 'Challan v4', store: 'Store quick screen', purchase: 'Purchase quick screen', report: 'Reports of the buying', approvals: 'Approvals', rates: 'Statutory rate table', vault: 'Document vault', radar: 'Expiry Radar', seats: 'Seats', audit: 'Audit log', summary: 'Monthly summary', person: 'Data of one person', system: 'System health and connection', help: 'Manual & Help/FAQ' };
  const run = F.run;

  // ---------------------------------------------------------------- Parts used by several screens
  /** The question mark beside a title opens this topic of the help. */
  const MARKS = Object.fromEntries(Object.entries({ home: ['What passes between the departments'], system: ['System health', 'Health of each department', 'Automatic lock', 'Rent or buy'], hr: ['Register an employee'], gate: ['Daily A4 report'], challan: ['New challan'], store: ['Issue to an employee', 'Add an item', 'Gate entries to accept'], purchase: ['Purchase orders'], expense: ['Expense'], orders: ['Orders of Purchase'], findings: ['Bills with a critical finding', 'Learned rules'], approvals: ['Payroll months', 'Contractor bills'], rates: ['Rates and limits'], vault: ['Documents'], radar: ['Dates to act on'], seats: ['Six portals, five seats', 'My PIN'], audit: ['Events'], summary: ['Choose the month'], person: ['Give a copy', 'Erase the details'] }).flatMap(([topic, titles]) => titles.map(t => [t, topic])));
  const mark = (title, topic) => topic ? ' <button type="button" class="hr-q" data-go="help:' + topic + '" aria-label="Help about ' + esc(title) + '">?</button>' : '';
  const card = (title, html, extra) => '<section class="bp-card"><div class="ad-cardhead"><h2>' + esc(title) + mark(title, MARKS[title]) + '</h2>' + (extra || '') + '</div>' + html + '</section>';
  const button = (id, text, kind) => '<button type="button" class="bp-btn' + (kind === undefined ? ' soft' : kind ? ' ' + kind : '') + '" id="' + id + '">' + esc(text) + '</button>';
  const formHtml = (id, fields, text) => '<form id="' + id + '"><div class="ad-fields">' + fields + '</div><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">' + esc(text) + '</button></form>';
  const tiles = F.tiles;
  /** Sync now, Reload from server and the time of the last exchange. */
  const syncRow = (id, more) => '<div class="bp-row ad-sync">' + button(id + '-sync', 'Sync now') + button(id + '-reload', 'Reload from server') + (more || '') + '<span class="bp-muted" data-synced></span></div>';
  function wireSync(id) { $(id + '-sync').onclick = syncNow; $(id + '-reload').onclick = U.reload; }
  const syncNow = async () => U.toast(await U.syncNow());
  const search = (id, label, extra) => '<div class="ad-filter"><div class="bp-field"><label for="' + id + '">' + esc(label || 'Search') + '</label><input id="' + id + '" type="search" autocomplete="off"></div>' + (extra || '') + '</div>';
  const pick = (id, label, options, value) => '<div class="bp-field"><label for="' + id + '">' + esc(label) + '</label><select id="' + id + '">' + options.map(o => { const x = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(x[0]) + '"' + (value !== undefined && String(x[0]) === String(value) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></div>';
  const redraw = (...ids) => ids.forEach(id => { $(id).oninput = () => { draw(); }; });
  async function reveal(rec, table) { return Object.assign({}, rec, (await X.call('reveal', { table: table, recordId: rec.recordId })).fields); }
  const VIEWS = {};

  // ---------------------------------------------------------------- Command centre
  VIEWS.home = {
    open: el => {
      el.innerHTML = '<div class="bp-row ad-sync">' + button('k-refresh', 'Refresh') + '<span class="bp-muted" id="k-time"></span></div><div id="k-do"></div><div id="k-tiles"></div>' +
        '<div id="k-money"></div><div class="ad-launch" id="k-launch"></div>' +
        '<div class="ad-two">' + card('System health', '<div id="k-health"></div>', '<button type="button" class="bp-link" data-go="system">Details</button>') + card('Last 8 events', '<div id="k-events"></div>', '<button type="button" class="bp-link" data-go="audit">Full audit log</button>') + '</div>' +
        card('What passes between the departments', '<p class="bp-muted">The server removes every other field before it sends a record. HR pay, bank and identity details go to no other department.</p><details class="ad-fold-list"' + (root.matchMedia('(max-width: 720px)').matches ? '' : ' open') + '><summary>The list</summary><div id="k-rules"></div></details>');
      $('k-refresh').onclick = async () => { await syncNow(); await refresh(); };
      $('k-rules').innerHTML = '<div class="bp-grid-wrap"><table class="bp-grid"><thead><tr><th>From</th><th>Record</th><th>To</th><th>Fields</th></tr></thead><tbody>' + Object.entries(D.TABLES).filter(([, t]) => t.share).flatMap(([n, t]) => Object.entries(t.share).filter(([k]) => D.SEATS.includes(k)).map(([to, f]) => '<tr><td data-label="From">' + esc(D.LABEL[t.owner || t.db]) + '</td><td data-label="Record">' + esc(n.replace(/_/g, ' ')) + '</td><td data-label="To">' + esc(D.LABEL[to]) + '</td><td data-label="Fields">' + esc(f === '*' ? 'All fields' : f.map(x => D.field(n, x).heading).join(', ')) + '</td></tr>')).join('') + '</tbody></table></div>';
      refresh();
    },
    draw: () => {
      const emp = live('Employees').filter(e => e.status === 'Active'), by = c => emp.filter(e => e.category === c).length, ch = live('Challans').filter(c => c.status === 'Open' || c.status === 'Partially Returned'), late = ch.filter(c => c.type === 'Returnable' && c.expectedBack && days(c.expectedBack) < 0).length;
      const items = live('Tools').filter(t => t.status === 'Active'), counted = items.filter(C.entered), tbd = items.filter(t => t.qty === C.TBD).length, open = items.length - counted.length - tbd, docs = live('Vault_Documents'), due = docs.filter(d => d.expiry && days(d.expiry) <= 30).length;
      const st = R.status();
      $('k-time').textContent = st.lastSync ? 'Figures read from the server on ' + when(st.lastSync) + (st.error ? '. Not connected now.' : '') : 'No exchange with the server yet on this device.';
      $('k-tiles').innerHTML = tiles([['Active workforce', num(emp.length), 'Monthly ' + by('Monthly') + ', Daily ' + by('Daily') + ', Contract ' + by('Contract'), 'hr'], ['Open challans', num(ch.length), late ? tag('bad', late + ' overdue') : 'None overdue', 'challan'],
        ['Store stock, all units', num(Math.round(counted.reduce((n, t) => n + t.qty, 0) * 1000) / 1000), counted.length + ' items with a stock' + (open ? ', ' + open + ' not entered yet' : '') + (tbd ? ', ' + tag('tbd', tbd + ' TBD') : ''), 'store'], ['Vault documents', num(docs.length), due ? tag('warn', due + ' expired or due in 30 days') : 'None due in 30 days', 'vault']]);
      $('k-money').innerHTML = card('Expense', Z.open() ? tiles(Z.tiles()) : '<p class="bp-muted">Money for the site, daily expenses and bills. Only Admin can open this portal. Nothing is entered yet.</p>', '<a class="bp-btn soft" href="expense.html">Expense Portal</a>');
      const gate = waitingGate().length, inside = live('Visitors').concat(live('Vehicles')).filter(v => v.status === 'Inside').length;
      const L = [['hr', 'HR', 'Workforce of all three categories, police and medical status, ID cards and slips.', num(emp.length) + ' active workers', 'The HR Portal holds payroll, muster, leave and contract employees.'], ['gate', 'Main Gate', 'Material in and out, Challan v4, vehicles, visitors and contractors.', num(ch.length) + ' open challans, ' + inside + ' inside', 'The Main Gate Portal holds the entries, challans with their returns, worker check-in, visitors, vehicles and reports.'], ['store', 'Store', 'Stock, issues to workers, certificates, and Gate entries to accept.', num(items.length) + ' items, ' + gate + ' Gate entries waiting', 'The Store Portal holds returns, crew kits, certificates, counts and hire.'], ['purchase', 'Purchase', 'Enquiries, quotes, orders, vendor bills and payments.', Y.open() ? num(Y.waiting().length) + ' waiting for you, ' + num(Y.late().length) + ' late' : 'Not open yet', 'The Purchase Portal holds vendors, quotes, orders, bills and spending.']];
      const vaults = X.me().config.vaults || {};
      $('k-launch').innerHTML = L.map(l => '<section class="bp-card"><h2>' + l[1] + '</h2><p>' + l[2] + '</p><p><b>' + esc(l[3]) + '</b></p><div class="bp-row"><button type="button" class="bp-btn" data-go="' + l[0] + '">Open</button>' + (vaults[l[0]] ? '<a class="bp-btn soft" href="' + esc(vaults[l[0]]) + '" target="_blank" rel="noopener">Vault in Drive</a>' : '') + ({ hr: '<a class="bp-btn soft" href="hr.html">HR Portal</a>', gate: '<a class="bp-btn soft" href="gate.html">Main Gate Portal</a>', store: '<a class="bp-btn soft" href="store.html">Store Portal</a>', purchase: '<a class="bp-btn soft" href="purchase.html">Purchase Portal</a>' }[l[0]] || '') + '</div><small class="bp-muted">' + l[4] + '</small></section>').join('');
      const todo = [], pay = toApprove(), exp = expiries().filter(x => x.days < 0).length;
      const missing = health ? health.list.filter(s => s.status === 'Not created').length : 0, failed = health ? health.jobs.filter(j => j.result === 'FAILED').length : 0;
      const n = F.plural;
      if (Y.grave().length) todo.push(['bad', 'Critical', n(Y.grave().length, 'vendor bill needs', 'vendor bills need') + ' your decision', Y.grave().slice(0, 2).map(z => Y.vendorName(z.bill.vendorId) + ': ' + z.findings[0].title).join('. ') + '.', 'approvals', 'Look']);
      todo.push(...Z.todo()); if (missing) todo.push(['warn', 'To do', n(missing, 'seat is', 'seats are') + ' not created yet', 'Each department needs its own seat.', 'seats', 'Create']); if (pay) todo.push(['warn', 'Decide', pay + ' waiting for your approval', (Y.waiting().length ? 'Orders of Purchase, payroll' : 'Payroll') + ' months and contractor bills', 'approvals', 'Look']); if (gate) todo.push(['warn', 'To do', n(gate, 'Gate entry', 'Gate entries') + ' to accept', 'Store can accept them too. The stock changes only then.', 'store']);
      if (exp) todo.push(['bad', 'Expired', exp === 1 ? '1 date has expired' : exp + ' dates have expired', 'Certificates, documents, contracts and tests', 'radar', 'Look']); if (late) todo.push(['bad', 'Late', n(late, 'challan') + ' overdue', 'Material that should be back by now', 'challan', 'Look']); if (Y.late().length) todo.push(['bad', 'Late', n(Y.late().length, 'purchase order') + ' late', 'The delivery date has passed.', 'purchase:late', 'Look']); if (failed) todo.push(['bad', 'Failed', n(failed, 'job') + ' failed', 'The backup, the digest e-mail or another job of the night', 'system', 'Look']);
      if (R.clashCount) todo.push(['warn', 'Decide', n(R.clashCount, 'record was', 'records were') + ' changed in two places', 'Both versions are kept until you choose.', '!links', 'Choose']);
      F.badge('store', gate); F.badge('challan', late, true); F.badge('purchase', Y.late().length, true); F.badge('expense.html', Z.alerts().length, Z.alerts().some(a => a.level === 'bad')); F.badge('seats', missing); F.badge('system', failed, true);
      $('k-do').innerHTML = F.waiting(todo);
      drawHealth($('k-health'), true);
      $('k-events').innerHTML = events ? eventList(events.slice(0, 8)) : '<p class="bp-muted">The events are shown when the server can be reached.</p>';
    }
  };
  async function refresh() {
    if (!X.connected()) { draw(); return; }
    try {
      const [h, s, a] = await Promise.all([X.call('health'), X.call('seats'), X.call('auditLog', { size: 8 })]);
      health = Object.assign(h, { list: s.seats }); events = a.rows; readAt = X.now();
    } catch (e) { if (e.code !== 'OFFLINE') U.toast(e.message); }
    draw();
  }
  const toApprove = () => live('Pay_Runs').filter(p => p.status === 'Submitted').length + live('Contract_Bills').filter(b => b.status === 'Checked').length + Y.waiting().length + Y.grave().length + Y.proposed().length;
  const eventList = list => '<ul class="bp-list ad-events">' + list.map(e => '<li><b>' + esc(e.action.replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase())) + '</b> ' + esc(e.record) + '<br><span class="bp-muted">' + esc(when(e.time)) + ', ' + esc(D.LABEL[e.seat] || 'System') + (e.operator ? ', ' + esc(e.operator) : '') + (e.detail ? ': ' + esc(e.detail.slice(0, 140)) : '') + '</span></li>').join('') + '</ul>';

  function drawHealth(el, short) {
    if (!health) { el.innerHTML = '<p class="bp-muted">System health is shown when the server can be reached.</p>'; return; }
    const size = d => live('Vault_Documents').filter(x => x.department === d).reduce((n, x) => n + (x.fileSize || 0), 0), job = n => health.jobs.find(j => j.job === n), jobText = j => !j ? 'Not run yet' : (j.result === 'OK' ? 'Done ' : 'FAILED ') + when(j.lastRun);
    el.innerHTML = '<div class="bp-grid-wrap"><table class="bp-grid"><thead><tr><th>Department</th><th>Last sync</th><th class="num">Waiting</th><th class="num">Changes saved</th><th class="num">Vault files</th></tr></thead><tbody>' + health.seats.map(s => '<tr><td data-label="Department"><b>' + esc(D.LABEL[s.seat]) + '</b></td><td data-label="Last sync">' + (s.lastSync ? esc(when(s.lastSync)) : '<span class="bp-muted">Not yet</span>') + '</td><td data-label="Waiting" class="num">' + (s.waiting ? tag('warn', s.waiting) : '0') + '</td><td data-label="Changes saved" class="num">' + (rec => rec ? num(rec.changes) : '<span class="bp-muted">In Store</span>')(health.records.find(x => x.department === s.seat)) + '</td><td data-label="Vault files" class="num">' + mb(size(s.seat)) + '</td></tr>').join('') +
      '<tr><td data-label="Department"><b>Expense Manager</b></td><td data-label="Last sync"><span class="bp-muted">With Admin</span></td><td data-label="Waiting" class="num"><span class="bp-muted">With Admin</span></td><td data-label="Changes saved" class="num">' + num((health.records.find(x => x.department === 'expense') || {}).changes || 0) + '</td><td data-label="Vault files" class="num">' + mb(size('expense')) + '</td></tr></tbody></table></div>' +
      '<dl class="ad-dl"><dt>Last backup</dt><dd>' + esc(jobText(job('Backup'))) + '</dd><dt>Google storage</dt><dd>' + mb(health.storageUsed) + ' of ' + mb(health.storageLimit) + (health.storageWarning ? ' ' + tag('bad', 'More than 80% used') : '') + '</dd>' +
      (short ? '' : '<dt>Digest e-mail</dt><dd>' + esc(jobText(job('Digest'))) + '</dd><dt>Failed jobs</dt><dd>' + (health.jobs.filter(j => j.result === 'FAILED').map(j => tag('bad', j.job) + ' ' + esc(j.detail)).join('<br>') || 'None') + '</dd><dt>Versions</dt><dd>Gateway ' + esc(health.gateway) + ', page ' + esc(cfg.version) + (health.gateway !== D.VERSION ? ' ' + tag('bad', 'The Google script must be updated') : '') + '</dd><dt>Audit log</dt><dd>' + num(health.auditRows) + ' rows</dd><dt>Changed in two places</dt><dd>' + health.openClashes + ' open</dd><dt>Environment</dt><dd>' + esc(health.environment) + '</dd>') + '</dl>' + (readAt ? '<p class="bp-muted">Read on ' + esc(when(readAt)) + '</p>' : '');
  }

  // ---------------------------------------------------------------- HR quick screen
  const cert = (id, type) => live('Compliance').find(c => c.empId === id && c.type === type);
  const certTag = (id, type) => { const c = cert(id, type); return !c ? tag('warn', 'No record') : c.expiry && days(c.expiry) < 0 ? tag('bad', 'Expired') : tag(c.status === 'Verified' ? (c.expiry && days(c.expiry) <= 30 ? 'warn' : 'ok') : c.status === 'Rejected' ? 'bad' : 'warn', c.status === 'Verified' && type === 'Medical' ? 'Fit' : c.status); };
  const contractors = () => [['', 'Choose']].concat(live('Contractors').filter(c => c.status !== 'Ended').map(c => [c.contractorId, c.contractorId + ' ' + c.agency]));
  const orders = () => [['', 'Not set']].concat(live('Work_Orders').filter(w => w.status === 'Active').map(w => [w.workOrderId, w.number]));
  VIEWS.hr = {
    open: el => {
      el.innerHTML = syncRow('hr', button('hr-csv', 'Export CSV')) + '<div class="ad-side">' + card('Register an employee', '<p class="bp-muted">This makes the real HR record. The log shows that Admin entered it.</p>' + formHtml('hr-form',
        W.input('Employees', 'category', { wide: true, options: [['Monthly', 'Monthly Basis (M)'], ['Daily', 'Daily Wages Basis (D)'], ['Contract', 'Contract Employee (C)']] }) + W.input('Employees', 'name', { label: 'Full name' }) + '<div id="hr-con" class="ad-fields" hidden>' + W.input('Employees', 'contractorId', { options: contractors(), hint: contractors().length > 1 ? '' : 'No contractor is recorded yet. Contractors are added in the HR Portal.' }) + W.input('Employees', 'workOrderId', { options: orders() }) + '</div>' +
        W.input('Employees', 'trade', { label: 'Role or trade', list: names('Employees', 'trade') }) + W.input('Employees', 'dept', { list: Array.from(new Set(DEPTS.concat(names('Employees', 'dept')))) }) + W.input('Employees', 'site', { value: P.letterhead().site, list: names('Employees', 'site') }) + W.input('Employees', 'phone') + W.input('Employees', 'blood', { options: [['', 'Not set'], 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] }) + W.input('Employees', 'joinDate', { value: today() }) +
        '<div data-own>' + W.input('Employees', 'account') + '</div>' + W.input('Employees', 'aadhaar', { hint: 'All 12 digits. Only the last 4 are shown afterwards.' }) + U.field('hr-police', 'Police verification', { options: ['Pending', 'Verified'] }) + U.field('hr-medical', 'Medical status', { options: [['Pending', 'Pending'], ['Verified', 'Fit']] }), 'Register')) +
        card('Employees', search('hr-find', 'Search', pick('hr-cat', 'Category', [['', 'All'], ['Monthly', 'Monthly Basis'], ['Daily', 'Daily Wages Basis'], ['Contract', 'Contract Employees']]) + pick('hr-status', 'Status', [['Active', 'Active'], ['', 'All'], ['Hold', 'Hold'], ['Exited', 'Exited']])) + '<div id="hr-list"></div>') + '</div>';
      wireSync('hr'); redraw('hr-find', 'hr-cat', 'hr-status');
      const f = $('hr-form'), kind = () => { const c = f.elements.category.value === 'Contract'; $('hr-con').hidden = !c; f.querySelector('[data-own]').hidden = c; };
      f.elements.category.onchange = kind;
      W.form(f, { what: 'The employee', after: () => { kind(); f.elements.site.value = P.letterhead().site; f.elements.joinDate.value = today(); }, build: () => {
        const v = W.read(f, 'Employees', ['category', 'name', 'contractorId', 'workOrderId', 'trade', 'dept', 'site', 'phone', 'blood', 'joinDate', 'account', 'aadhaar']), code = X.uid();
        if (v.category === 'Contract') { delete v.account; if (!v.contractorId) throw X.fail('BAD_INPUT', 'Choose the contractor of this worker.', { fields: { contractorId: 'Choose the contractor.' } }); } else { delete v.contractorId; delete v.workOrderId; }
        return [['Employees', 'create', v, { code: code }]].concat([['Police', U.val('hr-police')], ['Medical', U.val('hr-medical')]].map(x => ['Compliance', 'create', { empId: '@' + code, type: x[0], status: x[1], issue: x[1] === 'Verified' ? today() : '' }]));
      } });
      $('hr-csv').onclick = () => W.csv('Employees', W.csvCols('Employees', ['empId', 'category', 'name', 'trade', 'dept', 'site', 'status', 'joinDate', 'exitDate', 'contractorId', 'workOrderId']).concat(['Police', 'Medical', 'Safety'].map(t => [t, e => (cert(e.empId, t) || {}).status || 'No record'])), staff());
    },
    draw: () => W.grid($('hr-list'), { table: 'Employees', rows: staff(), empty: 'No employee matches.', cols: [{ name: 'empId', label: 'ID', html: e => '<span class="bp-num">' + esc(e.empId || 'No number yet') + '</span>' }, { name: 'name', html: e => '<b>' + esc(e.name) + '</b><br><span class="bp-muted">' + esc([P.CATEGORY[e.category], e.trade].filter(Boolean).join(', ')) + '</span>' }, { name: 'dept' }, { name: 'police', label: 'Police', html: e => certTag(e.empId, 'Police') }, { name: 'medical', label: 'Medical', html: e => certTag(e.empId, 'Medical') }, { name: 'status', html: e => tag(e.status === 'Active' ? 'ok' : e.status === 'Hold' ? 'warn' : 'done', e.status) }],
      actions: e => e.empId ? [['ID Card', idCard]].concat(e.category === 'Contract' ? [] : [['Slip', slip]]).concat([['Edit', editEmployee], ['Certificates', certificates], ['History', r => W.history('Employees', r)]]) : [] })
  };
  const staff = () => newest(live('Employees').filter(e => (!$('hr-cat').value || e.category === $('hr-cat').value) && (!$('hr-status').value || e.status === $('hr-status').value) && W.matches($('hr-find').value, e.empId, e.name, e.trade, e.dept, e.site, e.contractorId)), 'createdAt');
  async function idCard(e, b) { b.disabled = true; try { const w = await reveal(e, 'Employees'), photo = (await X.call('photos', { ids: [e.empId] }).catch(() => ({ photos: {} }))).photos[e.empId]; P.show(P.idCard(w, live('Compliance').filter(c => c.empId === e.empId), photo, (live('Contractors').find(c => w.contractorId && c.contractorId === w.contractorId) || {}).agency)); } catch (x) { U.toast(x.code === 'OFFLINE' || x.code === 'SIGN_IN_REQUIRED' ? 'The card holds private details, so it opens only with a connection.' : x.message); } b.disabled = false; }
  async function slip(e, b) { b.disabled = true; try { P.show(P.slipPreview(await reveal(e, 'Employees'))); } catch (x) { U.toast(x.code === 'OFFLINE' || x.code === 'SIGN_IN_REQUIRED' ? 'The slip holds private details, so it opens only with a connection.' : x.message); } b.disabled = false; }
  function editEmployee(e) {
    const own = e.category !== 'Contract';
    W.record({ table: 'Employees', rec: e, title: e.empId + ' ' + e.name, what: 'The employee', options: { contractorId: { options: contractors() }, workOrderId: { options: orders() }, blood: { options: [['', 'Not set'], 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] }, dailyRate: { hint: 'A number, or TBD when it is not known yet.' }, otRate: { hint: 'A number or TBD.' } },
      reason: d => d.status === 'Exited' && live('Loans').some(l => l.empId === e.empId && l.status === 'Open') ? 'This worker still has tools on loan. Why do you allow the exit?' : '',
      groups: [['Work', ['name', 'trade', 'dept', 'site', 'status', 'joinDate', 'exitDate']]].concat(own ? [] : [['Contract', ['contractorId', 'workOrderId']]], [['Contact', ['phone', 'emergency', 'blood']], ['Identity', ['aadhaar', 'pan', 'uan', 'esic']]], own ? [['Bank', ['bank', 'account', 'ifsc']], ['Pay', e.category === 'Monthly' ? ['basic', 'da', 'hra', 'conveyance', 'allowance', 'tds', 'otRate'] : ['dailyRate', 'bata', 'otRate']]] : []) });
  }
  function certificates(e) {
    const list = live('Compliance').filter(c => c.empId === e.empId), types = ['Police', 'Medical', 'Safety', 'Trade'];
    U.openWindow('Certificates of ' + e.name, '<div id="ce-list"></div><div class="bp-row" style="margin-top:12px">' + types.filter(t => t === 'Trade' || !list.some(c => c.type === t)).map(t => '<button type="button" class="bp-btn soft" data-type="' + t + '">Add ' + t.toLowerCase() + '</button>').join('') + '</div>', box => {
      const edit = (rec, type) => W.record({ table: 'Compliance', rec: rec, data: rec ? null : { empId: e.empId, type: type }, title: (rec ? rec.type : type) + ' certificate of ' + e.name, what: 'The certificate', groups: [['Certificate', ['status', 'reference', 'issue', 'expiry', 'remarks']]] });
      W.grid($('ce-list'), { table: 'Compliance', rows: list, empty: 'No certificate is recorded for this worker.', cols: [{ name: 'type' }, { name: 'status' }, { name: 'reference' }, { name: 'expiry', html: c => expiry(c.expiry) }], actions: c => [['Edit', r => edit(r)], ['Cancel', r => W.cancel('Compliance', r)]] });
      box.querySelectorAll('[data-type]').forEach(b => { b.onclick = () => edit(null, b.dataset.type); });
    });
  }

  // ---------------------------------------------------------------- Main Gate quick screen
  const openChallans = () => live('Challans').filter(c => c.type === 'Returnable' && (c.status === 'Open' || c.status === 'Partially Returned') && c.ref);
  const itemsOf = ref => live('Challan_Items').filter(i => i.ref === ref).sort((a, b) => a.line - b.line);
  const itemNames = () => live('Tools').filter(t => t.status === 'Active').map(t => t.itemId + ' ' + t.name);
  /** "HF-010 Allen key" typed from the suggestions gives the item code and the name. */
  function itemOf(text) { const t = String(text || '').trim(), hit = live('Tools').find(x => x.itemId === t.split(' ')[0].toUpperCase() || x.name.toLowerCase() === t.toLowerCase()); return hit ? { itemCode: hit.itemId, description: hit.name, unit: hit.uom } : { itemCode: '', description: t }; }
  const GATE = {
    inward: ['Inward', 'Material_Inward', 'party'], outward: ['Outward', 'Material_Outward', 'party'], vehicles: ['Vehicles', 'Vehicles', 'vehicle'], visitors: ['Visitors', 'Visitors', 'name'], contractors: ['Contractors', 'Agency_Drafts', 'agency']
  };
  let gateTab = 'inward', noted = '';
  VIEWS.gate = {
    open: el => {
      el.innerHTML = syncRow('gt', button('gt-scan', 'Scan with camera') + button('gt-csv', 'Export CSV')) + '<div id="gt-tiles"></div><div class="ad-tabrow" role="tablist">' + Object.entries(GATE).map(([k, g]) => '<button type="button" role="tab" data-tab="' + k + '">' + g[0] + '</button>').join('') + '</div><div class="ad-side"><section class="bp-card" id="gt-form"></section><section class="bp-card"><div class="ad-cardhead"><h2 id="gt-h"></h2></div>' + search('gt-find') + '<div id="gt-list"></div></section></div>' +
        card('Daily A4 report', '<div class="bp-row"><div class="bp-field"><label for="gt-day">Day</label><input type="date" id="gt-day" value="' + today() + '" max="' + today() + '"></div>' + button('gt-report', 'Preview and print') + '</div>');
      wireSync('gt'); redraw('gt-find'); $('gt-scan').onclick = () => U.scan();
      el.querySelector('[role=tablist]').onclick = e => { const b = e.target.closest('button'); if (b) { gateTab = b.dataset.tab; $('gt-list').dataset.max = ''; gateForm(); draw(); } };
      $('gt-csv').onclick = () => { const t = GATE[gateTab][1]; W.csv(t, W.csvCols(t, D.TABLES[t].fields.filter(f => !f.private && !f.secret).map(f => f.name)), gateRows()); };
      $('gt-report').onclick = () => { const day = $('gt-day').value || today(); P.show(P.dailyReport(day, { inward: live('Material_Inward'), outward: live('Material_Outward'), vehicles: live('Vehicles'), visitors: live('Visitors'), challans: live('Challans'), items: live('Challan_Items'), made: live('Challans').filter(c => c.date === day && c.status !== 'Cancelled') })); };
      gateForm();
    },
    draw: () => {
      const inside = t => live(t).filter(v => v.status === 'Inside').length, on = t => live(t).filter(m => m.date === today()).length, open = openChallans();
      $('gt-tiles').innerHTML = tiles([['Inward entries', num(live('Material_Inward').length), on('Material_Inward') + ' today'], ['Outward entries', num(live('Material_Outward').length), on('Material_Outward') + ' today'], ['Open challans', num(open.length), open.filter(c => days(c.expectedBack) < 0).length + ' overdue', 'challan'], ['Inside now', num(inside('Vehicles') + inside('Visitors')), inside('Vehicles') + ' vehicles, ' + inside('Visitors') + ' visitors']]);
      document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === gateTab)));
      $('gt-h').textContent = GATE[gateTab][0]; const ch = $('gt-form').querySelector('[name=challan]'); if (ch && ch.options.length !== open.length + 1) fillChallans(ch);
      const out = ['Mark out', async r => { try { U.toast(U.outcome((await W.send([[GATE[gateTab][1], 'update', { timeOut: new Date(X.now()).toISOString(), status: 'Left' }, { recordId: r.recordId }]]))[0], 'The time out')); } catch (e) { U.toast(e.message); } }], drop = t => ['Cancel', r => W.cancel(t, r)], time = n => ({ name: n, html: r => r[n] ? esc(when(r[n])) : tag('run', 'Inside') });
      const move = t => ({ table: t, cols: [{ name: 'ref', label: 'Ref', html: r => '<span class="bp-num">' + esc(r.ref || 'No number yet') + '</span><br><span class="bp-muted">' + esc(P.dmy(r.date)) + '</span>' }, { name: 'description', label: 'Item', html: r => '<b>' + esc(r.description) + '</b>' + (r.itemCode ? '<br><span class="bp-num">' + esc(r.itemCode) + '</span>' : '') }, { name: 'qty', num: true, html: r => num(r.qty) + ' ' + esc(r.unit) }, { name: 'party' }, { name: 'vehicle' }, { name: 'challan', html: r => esc(r.challan) }, { name: 'tpiDue', html: r => expiry(r.tpiDue) }], actions: () => [['Edit', r => W.record({ table: t, rec: r, title: r.ref, what: 'The entry', groups: [['Entry', ['party', 'vehicle', 'category', 'condition', 'eway', 'gross', 'tare', 'tpiDue']].concat()] })], drop(t)] });
      const G = { inward: move('Material_Inward'), outward: move('Material_Outward'),
        vehicles: { table: 'Vehicles', cols: [{ name: 'vehicle', html: r => '<b>' + esc(r.vehicle) + '</b>' }, { name: 'driver' }, { name: 'purpose' }, time('timeIn'), time('timeOut')], actions: r => (r.status === 'Inside' ? [out] : []).concat([drop('Vehicles')]) },
        visitors: { table: 'Visitors', cols: [{ name: 'passNo', html: r => '<span class="bp-num">' + esc(r.passNo || 'No number yet') + '</span>' }, { name: 'name', html: r => '<b>' + esc(r.name) + '</b><br><span class="bp-muted">' + esc(r.company) + '</span>' }, { name: 'host' }, time('timeIn'), time('timeOut')], actions: r => (r.status === 'Inside' ? [out] : []).concat([drop('Visitors')]) },
        contractors: { table: 'Agency_Drafts', cols: [{ name: 'agency', html: r => '<b>' + esc(r.agency) + '</b><br><span class="bp-num">' + esc(r.contractorId || r.agencyDraftId || 'No number yet') + '</span>' }, { name: 'contact' }, { name: 'workOrder' }, { name: 'status' }], actions: r => r.contractorId ? [] : [drop('Agency_Drafts')] } }[gateTab];
      W.grid($('gt-list'), Object.assign(G, { rows: gateRows(), empty: 'No entry yet.' }));
    }
  };
  function gateRows() {
    const t = GATE[gateTab][1], find = $('gt-find').value, list = newest(live(t), 'createdAt');
    if (gateTab === 'contractors') live('Contractors').forEach(c => { const wo = live('Work_Orders').filter(w => w.contractorId === c.contractorId && w.status === 'Active'); list.push({ recordId: c.recordId, contractorId: c.contractorId, agency: c.agency, contact: c.contact, workOrder: wo.map(w => w.number).join(', '), status: c.status }); });
    return list.filter(r => W.matches(find, ...D.TABLES[t].fields.filter(f => !f.private).map(f => r[f.name])));
  }
  function fillChallans(el) { const v = el.value; el.innerHTML = '<option value="">None</option>' + openChallans().map(c => '<option value="' + esc(c.ref) + '">' + esc(c.ref + ' (' + (c.vehicle || 'no vehicle') + ')') + '</option>').join(''); el.value = v; }
  function gateForm() {
    const el = $('gt-form'), t = GATE[gateTab][1], f = (n, o) => W.input(t, n, o), text = { inward: 'Save inward', outward: 'Save outward', vehicles: 'Log vehicle in', visitors: 'Issue visitor pass', contractors: 'Add contractor' }[gateTab]; let html, build;
    if (gateTab === 'inward' || gateTab === 'outward') {
      html = f('date', { value: today() }) + f('category', { options: GATE_CATS }) + f('party', { list: names(t, 'party') }) + f('vehicle', { placeholder: 'OD02ZT4455' }) + (gateTab === 'inward' ? f('challan', { options: [['', 'None']], label: 'Returned against challan', hint: 'The pending quantity of the challan goes down.' }) : '') + f('description', { label: 'Item', list: itemNames(), hint: 'Choose from the Store list, or type a description.' }) + f('qty', { placeholder: 'More than 0' }) + f('unit', { options: D.BUY_UNITS, value: 'NOS' }) + f('tpiDue', { label: 'TPI date' });
      build = box => {
        const v = W.read(box, t, ['date', 'category', 'party', 'vehicle', 'challan', 'description', 'qty', 'unit', 'tpiDue']), item = itemOf(v.description), odd = C.vehicleWarning(v.vehicle), line = v.challan && itemsOf(v.challan).find(i => i.description.toLowerCase() === v.description.toLowerCase() || i.itemCode && i.itemCode === item.itemCode);
        if (odd && noted !== v.vehicle) { noted = v.vehicle; throw X.fail('BAD_INPUT', odd, { fields: { vehicle: odd } }); }
        return [[t, 'create', Object.assign(v, line ? { itemCode: line.itemCode || '', description: line.description } : { itemCode: item.itemCode, description: item.description })]];
      };
    } else if (gateTab === 'contractors') { html = f('agency', { label: 'Contractor name', list: names('Contractors', 'agency') }) + f('contact') + f('workOrder', { list: names('Work_Orders', 'number') }); build = box => [[t, 'create', W.read(box, t, ['agency', 'contact', 'workOrder'])]]; } else {
      const v = gateTab === 'vehicles', list = v ? ['vehicle', 'vehicleType', 'driver', 'phone', 'purpose', 'timeIn'] : ['name', 'company', 'phone', 'host', 'purpose', 'vehicle', 'timeIn'];
      html = list.map(n => f(n, { value: n === 'timeIn' ? new Date(X.now()).toISOString() : '', list: n === 'host' ? live('Employees').filter(e => e.status === 'Active').map(e => e.name) : n === 'vehicle' ? names('Vehicles', 'vehicle') : null })).join('');
      build = box => [[t, 'create', W.read(box, t, list)]];
    }
    el.innerHTML = '<h2>' + esc(text) + mark(text, 'gate') + '</h2>' + (gateTab === 'contractors' ? '<p class="bp-muted">HR completes the licence, insurance and work order details.</p>' : '') + formHtml('gt-new', html, text);
    const form = $('gt-new'), ch = form.querySelector('[name=challan]'), desc = form.querySelector('[name=description]'); if (ch) { fillChallans(ch); ch.onchange = () => lines(); }
    // With a challan chosen, only its pending lines are suggested, with their unit.
    const lines = () => { const l = ch.value ? itemsOf(ch.value).filter(i => C.pending(i) > 0) : null; $('f-description-l').innerHTML = (l ? l.map(i => i.description) : itemNames()).map(x => '<option value="' + esc(x) + '">').join(''); if (l && l.length === 1) { desc.value = l[0].description; unit(); } };
    const unit = () => { const l = ch && ch.value && itemsOf(ch.value).find(i => i.description.toLowerCase() === desc.value.trim().toLowerCase()), i = l || itemOf(desc.value); if (i.unit) form.elements.unit.value = i.unit; };
    if (desc) desc.onchange = unit;
    W.form(form, { what: { inward: 'The inward entry', outward: 'The outward entry', vehicles: 'The vehicle', visitors: 'The visitor pass', contractors: 'The contractor' }[gateTab], build: () => build(form), after: gateForm });
  }

  // ---------------------------------------------------------------- Challan v4
  let chosen = '', rowsShown = 1;
  VIEWS.challan = {
    open: el => {
      const L = P.letterhead();
      el.innerHTML = '<div class="ad-side">' + card('New challan', '<form id="ch-form"><div class="bp-field" id="ch-pass-box" hidden><label for="ch-pass">Tool pass from Store</label><select id="ch-pass"></select><small>Choose it when a Store item leaves on this challan. The return then goes back to Store.</small></div><div class="ad-fields">' + W.input('Challans', 'date', { value: today() }) + W.input('Challans', 'type', { required: true }) + W.input('Challans', 'vehicle', { placeholder: 'OD02ZT4455' }) + W.input('Challans', 'expectedBack', { value: new Date(Date.parse(today()) + 30 * 86400000).toISOString().slice(0, 10) }) + '</div>' +
        ['receiver', 'sender'].map(k => { const x = k === 'receiver' ? L.to : L.from; return '<fieldset><legend>' + (k === 'receiver' ? 'To' : 'From') + '</legend>' + U.field('ch-' + k + '-name', 'Name', { value: x.name, max: 200 }) + '<div class="bp-field"><label for="ch-' + k + '-address">Address</label><textarea id="ch-' + k + '-address" rows="2" maxlength="400">' + esc(x.address || '') + '</textarea></div>' + U.field('ch-' + k + '-gstin', 'GSTIN', { value: x.gstin, required: false, max: 15, plain: true }) + '</fieldset>'; }).join('') +
        '<fieldset><legend>Items, up to 12</legend><datalist id="ch-items">' + itemNames().map(x => '<option value="' + esc(x) + '">').join('') + '</datalist><div id="ch-rows"></div><div class="bp-row">' + button('ch-more', 'Add a line') + '<span class="bp-muted" id="ch-total"></span></div></fieldset>' + W.input('Challans', 'note', { value: L.note }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save challan</button></form>') +
        '<div>' + card('Saved challans', search('ch-find', 'Search', pick('ch-status', 'Status', [['open', 'Open'], ['', 'All'], ['Returned', 'Returned'], ['Closed', 'Closed']])) + '<div id="ch-list"></div>') + '<section class="bp-card" id="ch-one" hidden></section></div></div>';
      redraw('ch-find', 'ch-status'); rowsShown = 0; addRow(); addRow(); addRow();
      const f = $('ch-form'); $('ch-more').onclick = addRow; f.elements.type.onchange = () => { f.elements.expectedBack.closest('.bp-field').hidden = f.elements.type.value !== 'Returnable'; };
      $('ch-pass').onchange = () => {
        const x = passes().find(p => p.passId === $('ch-pass').value), row = $('ch-rows').firstElementChild; if (!x) return; const t = tool(x.itemId) || {};
        f.elements.type.value = 'Returnable'; f.elements.type.onchange(); f.elements.expectedBack.value = x.due || ''; $('ch-receiver-name').value = x.issuedTo;
        row.querySelector('[data-d]').value = x.itemId + ' ' + t.name; row.querySelector('[data-q]').value = x.qty; if (t.uom) row.querySelector('[data-u]').value = t.uom; $('ch-total').textContent = 'Total ' + P.unitTotals(typedItems());
      };
      f.addEventListener('input', () => { $('ch-total').textContent = 'Total ' + P.unitTotals(typedItems()); });
      W.form(f, { what: 'The challan', build: () => {
        const v = W.read(f, 'Challans', ['date', 'type', 'vehicle', 'expectedBack', 'note']), code = X.uid(), items = typedItems(), party = k => { const g = U.val('ch-' + k + '-gstin').toUpperCase(); if (g && !C.gstinOk(g)) throw X.fail('BAD_INPUT', 'The GSTIN under ' + (k === 'receiver' ? 'To' : 'From') + ' is not correct.'); return { name: U.val('ch-' + k + '-name'), address: U.val('ch-' + k + '-address'), gstin: g }; };
        if (v.type !== 'Returnable') v.expectedBack = '';
        if (!items.length) throw X.fail('BAD_INPUT', 'Add at least one item.');
        const bad = items.find(i => !(i.qty > 0)); if (bad) throw X.fail('BAD_INPUT', 'Enter the quantity of "' + bad.description + '".');
        return [['Challans', 'create', Object.assign(v, { passId: $('ch-pass').value, sender: party('sender'), receiver: party('receiver') }), { code: code }]].concat(items.map(i => ['Challan_Items', 'create', Object.assign({ ref: '@' + code }, i)]));
      }, done: a => { chosen = a[0].record ? a[0].record.recordId : ''; f.reset(); $('ch-rows').innerHTML = ''; rowsShown = 0; addRow(); addRow(); addRow(); draw(); $('ch-one').scrollIntoView({ block: 'center' }); } });
    },
    draw: () => {
      const wait = passes(), was = $('ch-pass').value; $('ch-pass-box').hidden = !wait.length; $('ch-pass').innerHTML = '<option value="">None</option>' + wait.map(x => '<option value="' + esc(x.passId) + '"' + (x.passId === was ? ' selected' : '') + '>' + esc(x.passId + ', ' + num(x.qty) + ' x ' + ((tool(x.itemId) || {}).name || x.itemId) + ' to ' + x.issuedTo) + '</option>').join('');
      const s = $('ch-status').value, list = newest(live('Challans').filter(c => (!s || (s === 'open' ? c.status === 'Open' || c.status === 'Partially Returned' : c.status === s)) && W.matches($('ch-find').value, c.ref, c.vehicle, c.type, (c.receiver || {}).name)), 'createdAt');
      W.grid($('ch-list'), { table: 'Challans', rows: list, page: 10, empty: 'No challan here.', cols: [{ name: 'ref', html: c => '<span class="bp-num">' + esc(c.ref || 'No number yet') + '</span><br><span class="bp-muted">' + esc(P.dmy(c.date)) + '</span>' }, { name: 'vehicle' }, { name: 'expectedBack', html: c => c.type === 'Returnable' ? (c.status === 'Returned' || c.status === 'Closed' ? esc(P.dmy(c.expectedBack)) : expiry(c.expectedBack)) : 'Not returnable' }, { name: 'status', html: c => tag(c.status === 'Open' || c.status === 'Partially Returned' ? 'run' : 'done', c.status) }], actions: c => c.ref ? [['Open', r => { chosen = r.recordId; draw(); $('ch-one').scrollIntoView({ block: 'nearest' }); }]] : [] });
      const c = live('Challans').find(x => x.recordId === chosen && x.ref), box = $('ch-one'); box.hidden = !c;
      if (!c || box.querySelector('.bp-editing')) return;
      const items = itemsOf(c.ref), open = c.status !== 'Closed' && c.status !== 'Returned';
      box.innerHTML = '<div class="ad-cardhead"><h2>' + esc(c.ref) + ' ' + tag(open ? 'run' : 'done', c.status) + '</h2></div><div class="bp-row">' + button('co-print', 'Preview and print', '') + (c.status === 'Closed' ? '' : button('co-edit', 'Edit')) + (open && items.length < 12 ? button('co-add', 'Add item') : '') + (c.status === 'Closed' ? '' : button('co-close', 'Mark closed')) + (open && !items.some(i => i.receivedBack > 0) ? button('co-cancel', 'Cancel') : '') + button('co-hist', 'History') + '</div><div id="co-items"></div><p class="bp-muted">Total ' + esc(P.unitTotals(items)) + (c.type === 'Returnable' ? '. Still to come back ' + esc(P.unitTotals(items.map(i => ({ qty: C.pending(i), unit: i.unit })))) : '') + '</p>';
      W.grid($('co-items'), { table: 'Challan_Items', rows: items, cols: [{ name: 'line' }, { name: 'description', edit: open && true }, { name: 'qty', num: true, edit: open && true }, { name: 'unit' }, { name: 'receivedBack', num: true }], actions: i => open && !i.receivedBack ? [['Remove', r => W.cancel('Challan_Items', r, 'The line is taken off the challan. It stays in the log.')]] : [] });
      const pend = c.type === 'Returnable' ? items.filter(i => C.pending(i) > 0) : [], on = (id, fn) => { if ($(id)) $(id).onclick = fn; };
      on('co-print', () => P.show(P.challan(c, items))); on('co-hist', () => W.history('Challans', c)); on('co-cancel', () => W.cancel('Challans', c));
      on('co-edit', () => W.record({ table: 'Challans', rec: c, title: c.ref, what: 'The challan', groups: [['Challan', ['vehicle', 'expectedBack', 'note']]] }));
      on('co-add', () => W.record({ table: 'Challan_Items', data: { ref: c.ref }, title: 'Add an item to ' + c.ref, what: 'The item', options: { unit: { value: 'NOS', required: true } }, groups: [['Item', ['description', 'qty', 'unit']]] }));
      on('co-close', () => W.ask('Close ' + c.ref, pend.length ? C.many(pend.length, 'line is', 'lines are') + ' still pending: ' + pend.map(i => i.description + ' ' + C.pending(i) + ' ' + i.unit).join(', ') + '. Close it only if they will not come back, and give the reason.' : 'Everything is settled. The challan is closed and can no longer be changed.', 'Close the challan', async why => U.outcome((await W.send([['Challans', 'update', { status: 'Closed' }, { recordId: c.recordId, reason: why }]]))[0], 'The challan'), { noReason: !pend.length, calm: !pend.length }));
    }
  };
  const passes = () => live('Tool_Passes').filter(x => x.passId && x.status === 'At gate');
  function addRow() {
    if (rowsShown >= 12) { U.toast('Challan v4 has 12 lines. Use a second challan for more items.'); return; }
    const n = ++rowsShown; $('ch-more').hidden = n >= 12;
    $('ch-rows').insertAdjacentHTML('beforeend', '<div class="ad-line"><span>' + n + '</span><input aria-label="Description of line ' + n + '" list="ch-items" maxlength="200" placeholder="Description" data-d><input aria-label="Quantity of line ' + n + '" inputmode="decimal" placeholder="Qty" data-q><select aria-label="Unit of line ' + n + '" data-u>' + D.UNITS.map(u => '<option' + (u === 'NOS' ? ' selected' : '') + '>' + u + '</option>').join('') + '</select></div>');
    const row = $('ch-rows').lastElementChild, d = row.querySelector('[data-d]'); d.onchange = () => { const i = itemOf(d.value); if (i.unit) row.querySelector('[data-u]').value = i.unit; };
  }
  const typedItems = () => Array.from($('ch-rows').children).map(r => { const i = itemOf(r.querySelector('[data-d]').value); return { itemCode: i.itemCode, description: i.description, qty: C.clean({ type: 'n' }, r.querySelector('[data-q]').value), unit: r.querySelector('[data-u]').value }; }).filter(i => i.description);

  // ---------------------------------------------------------------- Store quick screen
  const waitingGate = () => { const done = new Set(live('Gate_Acceptance').map(a => a.gateRef)), onPass = new Set(live('Challans').filter(c => c.passId).map(c => c.ref)); return live('Material_Inward').map(m => Object.assign({ way: 'In' }, m)).concat(live('Material_Outward').map(m => Object.assign({ way: 'Out' }, m))).filter(m => m.ref && !m.passId && !done.has(m.ref) && !(m.challan && onPass.has(m.challan))); };
  const tool = id => { const t = id && R.find('Tools', 'itemId', id); return t && t.status !== 'Cancelled' && !t._refused ? t : null; }, same = C.sameUnit;
  /** An item of the Store list, or goods outside it that Purchase has ordered. Those have no stock. */
  const goods = id => tool(id) || (C.isOther(id) ? live('Buy_Items').find(t => t.itemId === id) || null : null);
  const fits = m => { const t = goods(m.itemCode); return !!t && same(m.unit, t.uom) && (m.way === 'In' || t.qty === C.TBD || t.qty >= m.qty); };
  const labels = new Set();
  VIEWS.store = {
    open: el => {
      el.innerHTML = syncRow('st', button('st-csv', 'Export CSV')) + '<div id="st-tiles"></div><div class="ad-two">' + card('Add an item', formHtml('st-add', W.input('Tools', 'category', { options: CATS, wide: true }) + W.input('Tools', 'itemId', { label: 'Item code', required: false, hint: 'Leave empty for the next free code.' }) + W.input('Tools', 'name') + W.input('Tools', 'qty', { value: 'TBD', hint: 'A counted number, or TBD.' }) + W.input('Tools', 'uom', { options: D.UNITS }) + W.input('Tools', 'certRequired') + W.input('Tools', 'certDueDate', { label: 'TPI or certificate date' }) + W.input('Tools', 'bin'), 'Add item')) +
        card('Issue to an employee', formHtml('st-issue', '<div class="bp-field"><label for="is-item">Item</label><input id="is-item" name="itemId" list="is-items" required autocomplete="off"><datalist id="is-items"></datalist><small id="is-info"></small></div><div class="bp-field"><label for="is-emp">Employee</label><input id="is-emp" name="empId" list="is-emps" required autocomplete="off"><datalist id="is-emps"></datalist></div>' + W.input('Loans', 'qty', { value: 1 }) + W.input('Loans', 'site') + W.input('Loans', 'due'), 'Issue and reduce the stock')) + '</div>' +
        card('Gate entries to accept', '<p class="bp-muted">Stock changes only when an entry is accepted here. Entries are matched by item code.</p><div class="bp-row">' + button('ga-all', 'Accept all matched', '') + '</div><div id="ga-list"></div>') +
        card('Stock', search('st-find', 'Search', pick('st-cat', 'Category', [['', 'All']].concat(CATS)) + pick('st-flag', 'Show', [['', 'All items'], ['tbd', 'TBD only'], ['low', 'At or below reorder level'], ['cert', 'Certificate expired or due']])) + '<div class="bp-row">' + button('st-lab', 'Print QR labels') + '<span class="bp-muted" id="st-picked"></span></div><div id="st-list"></div>') + card('Issues and Gate movements', '<div id="st-moves"></div>');
      wireSync('st'); redraw('st-find', 'st-cat', 'st-flag');
      W.form($('st-add'), { what: 'The item', build: () => { const v = W.read($('st-add'), 'Tools', ['category', 'itemId', 'name', 'qty', 'uom', 'certRequired', 'certDueDate', 'bin']); if (v.certDueDate) v.certRequired = true; return [['Tools', 'create', v]]; } });
      const f = $('st-issue'), item = () => tool($('is-item').value.trim().split(' ')[0].toUpperCase());
      $('is-item').oninput = () => { const t = item(); $('is-info').innerHTML = t ? 'In stock: ' + qty(t) + ' ' + esc(t.uom) + (t.certRequired ? ', certificate ' + (expiry(t.certDueDate) || tag('warn', 'has no date')) : '') : ''; };
      W.form(f, { what: 'The issue', after: () => { $('is-info').textContent = ''; }, build: () => {
        const t = item(), w = employee($('is-emp').value.trim().split(' ')[0].toUpperCase()), v = W.read(f, 'Loans', ['qty', 'site', 'due']);
        if (!t) throw X.fail('BAD_INPUT', 'Choose an item from the Store list.'); if (!w) throw X.fail('BAD_INPUT', 'Choose an employee from the HR list.');
        const bad = C.issueProblem(t, w, v.qty); if (bad) throw X.fail('BAD_INPUT', bad);
        return [['Loans', 'create', Object.assign(v, { itemId: t.itemId, empId: w.empId, issued: new Date(X.now()).toISOString() })]];
      } });
      $('ga-all').onclick = async () => { const list = waitingGate().filter(fits); if (!list.length) { U.toast('No entry matches the Store list by item code, unit and stock.'); return; } $('ga-all').disabled = true;
        const a = await R.saveAll(list.map(m => ['Gate_Acceptance', 'create', { gateRef: m.ref }])), bad = a.filter(x => x.state === 'refused'); for (const x of bad) await R.remove(x.code, true); $('ga-all').disabled = false; U.toast((a.length - bad.length) + ' accepted' + (a.some(x => x.state === 'waiting') ? ', waiting to send' : '') + (bad.length ? ', ' + bad.length + ' not accepted: ' + bad[0].error : '') + '.'); };
      $('st-lab').onclick = () => { const l = live('Tools').filter(t => labels.has(t.recordId)); if (!l.length) { U.toast('Tick the items first.'); return; } if (l.length > 48) { U.toast('Print at most 48 labels at a time.'); return; } P.toolLabels(l).then(P.show); };
      $('st-csv').onclick = () => W.csv('Store_stock', W.csvCols('Tools', ['itemId', 'category', 'name', 'spec', 'uom', 'qty', 'bin', 'minPar', 'certRequired', 'certNo', 'agency', 'certDueDate', 'status']), stock());
    },
    draw: () => {
      const all = live('Tools').filter(t => t.status === 'Active'), counted = all.filter(C.entered), certs = all.filter(t => ['expired', 'soon'].includes(C.certState(t))), wait = newest(waitingGate(), 'createdAt');
      $('st-tiles').innerHTML = tiles([['Items', num(all.length), CATS.filter(c => all.some(t => t.category === c)).length + ' categories'], ['Counted units', num(Math.round(counted.reduce((n, t) => n + t.qty, 0) * 1000) / 1000), 'Items without an entered stock are left out'], ['Stock not confirmed', num(all.length - counted.length), num(all.filter(t => t.qty === C.TBD).length) + ' are TBD, the others start at 0'], ['Certificates', num(certs.length), 'expired or due in 30 days']]);
      const list = (id, l) => { $(id).innerHTML = l.map(x => '<option value="' + esc(x) + '">').join(''); }; list('is-items', all.map(t => t.itemId + ' ' + t.name)); list('is-emps', live('Employees').filter(e => e.status === 'Active' && e.empId).map(e => e.empId + ' ' + e.name));
      $('ga-all').textContent = 'Accept all matched (' + wait.filter(fits).length + ')';
      W.grid($('ga-list'), { table: 'Material_Inward', rows: wait, page: 10, empty: 'No Gate entry is waiting.', cols: [{ name: 'ref', html: m => '<span class="bp-num">' + esc(m.ref) + '</span><br>' + tag('', m.way === 'In' ? 'Inward' : 'Outward') }, { name: 'description', html: m => '<b>' + esc(m.description) + '</b><br><span class="bp-muted">' + esc(m.party) + '</span>' }, { name: 'qty', num: true, html: m => num(m.qty) + ' ' + esc(m.unit) }, { name: 'itemCode', label: 'Match', html: m => !goods(m.itemCode) ? tag('warn', 'No item code') : fits(m) ? tag('ok', m.itemCode) + (C.isOther(m.itemCode) ? '<br><span class="bp-muted">Not kept in the stock</span>' : '') : tag('bad', m.itemCode + (same(m.unit, goods(m.itemCode).uom) ? ': not enough stock' : ': unit differs')) }],
        actions: m => (fits(m) ? [['Accept', async r => { try { U.toast(U.outcome((await W.send([['Gate_Acceptance', 'create', { gateRef: r.ref }]]))[0], 'The decision')); } catch (e) { U.toast(e.message); } }]] : []).concat([['Correct', correct], ['Reject', r => W.ask('Reject ' + r.ref, 'The stock stays as it is. The Gate sees that Store rejected the entry.', 'Reject', async why => U.outcome((await W.send([['Gate_Acceptance', 'create', { gateRef: r.ref, status: 'Rejected', reason: why }]]))[0], 'The decision'))]]) });
      W.grid($('st-list'), { table: 'Tools', rows: stock(), pick: labels, picked: () => { $('st-picked').textContent = labels.size + ' chosen'; }, empty: 'No item matches.', cols: [{ name: 'itemId', label: 'Code', html: t => '<span class="bp-num">' + esc(t.itemId || 'No code yet') + '</span>' }, { name: 'name', html: t => '<b>' + esc(t.name) + '</b><br><span class="bp-muted">' + esc(t.category) + '</span>' }, { name: 'qty', num: true, edit: true, html: qty, reason: (t, v) => v === C.TBD && typeof t.qty === 'number' ? 'A confirmed count goes back to TBD only with a reason.' : '' }, { name: 'uom' }, { name: 'bin', edit: true }, { name: 'certDueDate', label: 'TPI due', edit: true, html: t => expiry(t.certDueDate) || (t.certRequired ? tag('warn', 'No date') : '') }, { name: 'minPar', num: true, edit: true }],
        actions: t => [['Edit', editTool], ['History', r => W.history('Tools', r)], ['Cancel', r => W.cancel('Tools', r)]] });
      const moves = W.loans().map(l => ({ recordId: l.recordId, at: l.issued, kind: l.status === 'Open' ? 'On loan' : 'Returned', ref: l.loanId, itemId: l.itemId, qty: l.qty, who: (employee(l.empId) || {}).name || l.empId, loan: l, _waiting: l._waiting })).concat(live('Gate_Acceptance').map(a => ({ recordId: a.recordId, at: a.createdAt, kind: 'Gate ' + a.status.toLowerCase(), ref: a.gateRef, itemId: a.itemId, qty: a.qty, who: a.reason || '', acc: a, _waiting: a._waiting })));
      W.grid($('st-moves'), { table: 'Loans', rows: newest(moves, 'at'), page: 15, empty: 'No issue or accepted Gate entry yet.', cols: [{ name: 'at', label: 'Time', html: m => m.at ? esc(when(m.at)) : '' }, { name: 'kind', label: 'Type', html: m => tag(m.kind === 'On loan' ? 'run' : m.kind === 'Returned' ? 'done' : /rejected/.test(m.kind) ? 'bad' : 'ok', m.kind) }, { name: 'itemId', html: m => '<span class="bp-num">' + esc(m.itemId) + '</span> ' + esc((goods(m.itemId) || {}).name || '') }, { name: 'qty', num: true, html: m => m.qty === '' ? '' : num(m.qty) }, { name: 'who', label: 'Employee or Gate reference', html: m => esc(m.who) + '<br><span class="bp-num">' + esc(m.ref || '') + '</span>' }],
        actions: m => m.loan ? (m.loan.status === 'Open' && m.loan.loanId ? [['Return', () => giveBack(m.loan)], ['Cancel', () => W.cancel('Loans', m.loan, 'The stock goes back to what it was before this issue.')]] : []) : [['Undo', () => W.cancel('Gate_Acceptance', m.acc, 'The stock goes back, and the Gate entry returns to the list.')]] });
    }
  };
  const stock = () => live('Tools').filter(t => (!$('st-cat').value || t.category === $('st-cat').value) && W.matches($('st-find').value, t.itemId, t.name, t.spec, t.bin, t.category) && ({ '': () => true, tbd: () => t.qty === C.TBD, low: () => C.lowStock(t), cert: () => ['expired', 'soon'].includes(C.certState(t)) })[$('st-flag').value]()).sort((a, b) => String(a.itemId).localeCompare(String(b.itemId)));
  function editTool(t) {
    W.record({ table: 'Tools', rec: t, title: t.itemId + ' ' + t.name, what: 'The item', options: { category: { options: Array.from(new Set(CATS.concat(t.category))) }, qty: { hint: 'A counted number, or TBD.', required: true } }, reason: d => d.qty === C.TBD && C.entered(t) ? 'Why does the count go back to TBD?' : '',
      groups: [['Item', ['name', 'category', 'spec', 'uom', 'qty', 'bin', 'minPar', 'hsn', 'unitPrice', 'buyOrRent', 'status']], ['Certificate', ['certRequired', 'certNo', 'agency', 'certDueDate']], ['Notes', ['notes']]] });
  }
  const giveBack = l => W.record({ table: 'Loan_Returns', data: { loanId: l.loanId, qty: C.held(l) }, title: 'Return of ' + l.loanId, what: 'The return', options: { qty: { hint: 'Still out: ' + num(C.held(l)) }, note: { hint: 'Needed when the item is damaged or lost.' } }, groups: [['Return', ['qty', 'condition', 'note']]] });
  function correct(m) {
    U.openWindow('Correct ' + m.ref, '<p>The Gate entered <b>' + esc(m.description) + ', ' + esc(num(m.qty) + ' ' + m.unit) + '</b>.</p><form>' + U.field('gc-item', 'Item of the Store list', { value: m.itemCode || '', plain: true }) + W.input('Gate_Acceptance', 'qty', { id: 'gc-qty', value: m.qty, required: true }) + U.field('gc-why', 'Reason', { max: 300 }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Accept with this correction</button></form>', box => {
      $('gc-item').setAttribute('list', 'is-items');
      U.onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => { const t = goods(U.val('gc-item').split(' ')[0].toUpperCase()); if (!t) throw X.fail('BAD_INPUT', 'Choose an item from the Store list.'); const a = await W.send([['Gate_Acceptance', 'create', { gateRef: m.ref, status: 'Corrected', itemId: t.itemId, qty: U.val('gc-qty'), reason: U.val('gc-why') }]]); U.closeWindow(true); U.toast(U.outcome(a[0], 'The decision')); });
    });
  }

  // ---------------------------------------------------------------- Approvals and rates
  VIEWS.approvals = {
    open: el => { el.innerHTML = syncRow('ap') + (Y.open() ? card('Orders of Purchase', '<p class="bp-muted">Every order needs your approval before it goes to the vendor. If it changes later, it comes here again.</p><div class="ad-asks" id="ap-buy"></div>') + '<div id="ap-more" class="ad-view"></div>' : '') + card('Payroll months', '<p class="bp-muted">HR submits a month. When you approve it, the month is locked and nobody can edit it.</p><div id="ap-pay"><div class="ad-asks"></div><div></div></div>') + card('Contractor bills', '<p class="bp-muted">HR checks a bill against the man-days. A bill above the work order value needs your reason.</p><div id="ap-bill"><div class="ad-asks"></div><div></div></div>'); wireSync('ap'); if (X.connected()) R.sync().catch(() => {}); },
    draw: () => {
      if ($('ap-buy')) { Y.drawAsks($('ap-buy')); Y.drawMore($('ap-more'), card); }
      const sort = l => l.sort((a, b) => String(b.month || b.period).localeCompare(String(a.month || a.period))), st = r => tag(r.status === 'Approved' || r.status === 'Paid' ? 'ok' : r.status === 'Returned' ? 'run' : 'warn', r.status);
      const before = p => { const m = new Date(p.month + '-01T00:00:00Z'); m.setUTCMonth(m.getUTCMonth() - 1); return live('Pay_Runs').find(x => x.category === p.category && x.month === m.toISOString().slice(0, 7)); };
      const change = p => { const b = before(p); return b && typeof p.totalNet === 'number' ? esc((p.totalNet >= b.totalNet ? '+' : '') + W.money(p.totalNet - b.totalNet)) : '<span class="bp-muted">No earlier month</span>'; };
      const held = p => String(live('Pay_Lines').filter(l => l.payRunId === p.payRunId && l.status === 'Held').length), left = b => { const w = R.find('Work_Orders', 'workOrderId', b.workOrderId); return w && typeof w.value === 'number' ? num(w.value - live('Contract_Bills').filter(x => x.workOrderId === b.workOrderId && x.recordId !== b.recordId && ['Approved', 'Part paid', 'Paid'].includes(x.status)).reduce((n, x) => n + (x.amount || 0), 0)) : ''; };
      asks($('ap-pay').firstElementChild, sort(live('Pay_Runs').filter(p => p.status === 'Submitted')), 'HR has not sent a payroll month that waits for you.', p => [esc(p.category + ' payroll, ' + B.docs.monthName(p.month)), st(p), [['Net total', typeof p.totalNet === 'number' ? Y.rupees(p.totalNet) : 'TBD'], ['Change from last month', change(p)], ['Workers', num(p.workers || 0)], ['Held', held(p)]], [['Approve and lock', () => decide('Pay_Runs', p, 'approve')], ['Details', () => runDetails(p, before(p))], ['Return', () => decide('Pay_Runs', p, 'return')]]]);
      W.grid($('ap-pay').lastElementChild, { table: 'Pay_Runs', rows: sort(live('Pay_Runs').filter(p => p.status !== 'Submitted')), empty: 'No other payroll month.', cols: [{ name: 'month' }, { name: 'category' }, { name: 'workers', num: true }, { name: 'held', label: 'Held', html: held }, { name: 'totalNet', num: true }, { name: 'last', label: 'Change from last month', html: change }, { name: 'status', html: st }], actions: p => [['Details', r => runDetails(r, before(r))]].concat(p.status === 'Approved' ? [['Open again', r => decide('Pay_Runs', r, 'reopen')]] : []) });
      asks($('ap-bill').firstElementChild, sort(live('Contract_Bills').filter(b => b.status === 'Checked')), 'No contractor bill is waiting.', b => [esc((R.find('Contractors', 'contractorId', b.contractorId) || {}).agency || b.contractorId) + ' <span class="bp-num">' + esc(b.billId) + '</span>', st(b), [['Amount', Y.rupees(b.amount || 0)], ['To be paid', Y.rupees(b.net || 0)], ['Man-days', num(b.manDays || 0)], ['Work order left', left(b) || 'TBD']], [['Approve', () => decide('Contract_Bills', b, 'approve')], ['Details', () => billDetails(b)], ['Return', () => decide('Contract_Bills', b, 'return')]]]);
      W.grid($('ap-bill').lastElementChild, { table: 'Contract_Bills', rows: sort(live('Contract_Bills').filter(b => !['Draft', 'Checked'].includes(b.status))), empty: 'No other contractor bill.', cols: [{ name: 'billId' }, { name: 'contractorId', html: b => esc((R.find('Contractors', 'contractorId', b.contractorId) || {}).agency || b.contractorId) }, { name: 'period' }, { name: 'manDays', num: true }, { name: 'amount', num: true }, { name: 'net', num: true }, { name: 'left', label: 'Work order left before this bill', html: left }, { name: 'status', html: st }], actions: b => [['Details', billDetails]] });
    }
  };
  /** One card for each thing that waits for a decision: its name, its mark, the figures to decide by, and the three steps. */
  function asks(box, list, none, read) {
    const l = list.map(read);
    box.innerHTML = l.map((x, i) => '<section class="ad-ask"><div class="ad-cardhead"><h3>' + x[0] + '</h3>' + x[1] + '</div><dl class="ad-figs">' + x[2].map(d => '<div><dt>' + d[0] + '</dt><dd>' + d[1] + '</dd></div>').join('') + '</dl><div class="bp-row">' + x[3].map((a, k) => '<button type="button" class="bp-btn' + ['', ' soft', ' danger'][k] + '" data-i="' + i + '" data-k="' + k + '">' + a[0] + '</button>').join('') + '</div></section>').join('') || '<p class="bp-empty">' + none + '</p>';
    box.onclick = e => { const b = e.target.closest('[data-k]'); if (b) l[b.dataset.i][3][b.dataset.k][1](); };
  }
  /** What stands behind a payroll month: who is held and why, and who is new or gone since the month before. */
  function runDetails(p, b) {
    const lines = r => live('Pay_Lines').filter(l => r && l.payRunId === r.payRunId), now = lines(p), old = lines(b), held = now.filter(l => l.status === 'Held'), who = l => { const e = employee(l.empId); return '<b>' + esc(e ? e.name : l.empId) + '</b> <span class="bp-num">' + esc(l.empId) + '</span>'; }, list = (title, l, more) => '<h3>' + title + ' (' + l.length + ')</h3>' + (l.length ? '<ul class="bp-list">' + l.map(x => '<li>' + who(x) + (more ? '<br>' + esc(more(x)) : '') + '</li>').join('') + '</ul>' : '<p class="bp-muted">None</p>');
    U.openWindow('Payroll ' + p.month + ', ' + p.category, '<dl class="ad-dl"><dt>Status</dt><dd>' + esc(p.status) + '</dd><dt>Workers paid</dt><dd>' + num(p.workers || 0) + (b ? ' (month before: ' + num(b.workers || 0) + ')' : '') + '</dd><dt>Net total</dt><dd>' + Y.rupees(p.totalNet || 0) + (b && typeof b.totalNet === 'number' ? ' (month before: ' + Y.rupees(b.totalNet) + ')' : '') + '</dd></dl>' + list('Held, not paid with this month', held, l => String(l.note || '').replace(/^HR: /, '').replace(/ \| /g, ' ')) + (b ? list('New since the month before', now.filter(l => !old.some(o => o.empId === l.empId))) + list('No longer in the month', old.filter(l => !now.some(o => o.empId === l.empId))) : ''));
  }
  /** The man-days and the sums behind a contractor bill. */
  function billDetails(b) {
    const w = R.find('Work_Orders', 'workOrderId', b.workOrderId) || {}, l = live('Bill_Lines').filter(x => x.billId === b.billId), sums = [['Amount of the work', b.amount], ['GST (' + b.gstPercent + '%)', b.gst], ['Tax deducted (' + b.tdsPercent + '%)', -b.tds], ['Retention (' + (b.retentionPercent || 0) + '%)', -b.retention], ['Advance recovery', -(b.recovery || 0)], ['Other deductions', -(b.otherDeductions || 0)], ['To be paid', b.net]];
    U.openWindow('Bill ' + b.billId, '<p>Work order <b>' + esc(w.number || b.workOrderId) + '</b>, ' + esc(b.period) + '. ' + (typeof w.value === 'number' ? 'Its value is ' + Y.rupees(w.value) + '.' : 'Its value is TBD.') + '</p><div id="bd"></div><dl class="ad-dl">' + sums.map(x => '<dt>' + esc(x[0]) + '</dt><dd>' + Y.rupees(x[1] || 0) + '</dd>').join('') + '</dl>' + (b.note ? '<p>Note: ' + esc(b.note) + '</p>' : ''), () => W.grid($('bd'), { table: 'Bill_Lines', rows: l, empty: 'No line.', cols: ['trade', 'manDays', 'rate', 'otHours', 'otRate', 'amount'].map((n, i) => ({ name: n, num: i > 0 })) }), { wide: true });
  }
  function decide(table, r, decision) {
    const id = table === 'Pay_Runs' ? 'the ' + r.category.toLowerCase() + ' payroll of ' + B.docs.monthName(r.month) : 'bill ' + r.billId, back = decision !== 'approve', code = X.uid(), again = decision === 'reopen';
    W.ask((again ? 'Open again ' : back ? 'Return ' : 'Approve ') + id, again ? 'HR can change the month again and must submit it once more. Workers who were already paid keep their figures.' : back ? 'HR gets it back with your comment.' : table === 'Pay_Runs' ? 'The month is locked. Net total ' + num(r.totalNet) + ' for ' + r.workers + ' workers.' : 'Amount ' + num(r.amount) + '. A comment is needed only when the bill goes above the work order value.', again ? 'Open the month again' : back ? 'Return to HR' : 'Approve', async why => { await X.call('decide', { code: code, table: table, recordId: r.recordId, version: r.version, decision: decision, comment: why }); await R.sync(); return id[0].toUpperCase() + id.slice(1) + (again ? ' is open for HR again.' : back ? ' was returned to HR.' : ' is approved.'); }, { optional: !back, calm: !back });
  }
  VIEWS.rates = {
    open: el => { el.innerHTML = card('Rates and limits', '<div class="bp-note">Payroll uses only confirmed rates. A past month keeps the rate that applied then. Ask your accountant to confirm each one before the first payroll.</div><div class="bp-row">' + button('rt-add', 'Add a rate', '') + '</div><div id="rt-list"></div>'); $('rt-add').onclick = () => rate(); },
    draw: () => W.grid($('rt-list'), { table: 'Rate_Table', rows: live('Rate_Table').sort((a, b) => a.name.localeCompare(b.name) || b.startDate.localeCompare(a.startDate)), empty: 'No rate is entered yet.', cols: [{ name: 'name' }, { name: 'value', num: true }, { name: 'startDate' }, { name: 'source' }, { name: 'confirmedBy' }, { name: 'status', html: r => tag(r.status === 'Confirmed' ? 'ok' : 'warn', r.status) }], actions: r => (r.status === 'Draft' ? [['Edit', rate]] : []).concat([['Cancel', x => W.cancel('Rate_Table', x)]]) })
  };
  const RATES = Object.values(D.RATES);
  const rate = r => W.record({ table: 'Rate_Table', rec: r && r.recordId ? r : null, title: r && r.recordId ? 'Edit rate' : 'Add a rate', what: 'The rate', options: { name: { list: RATES }, source: { label: 'Source, for example the notification' } }, groups: [['Rate', ['name', 'value', 'startDate', 'source', 'confirmedBy', 'status']]] });

  // ---------------------------------------------------------------- Document vault
  const folderName = d => ((D.VAULTS[d.department] || { folders: {} }).folders[d.folder] || '').slice(3).replace(/_/g, ' ');
  VIEWS.vault = {
    open: el => {
      const c = X.me().config;
      el.innerHTML = '<div class="bp-row ad-sync">' + button('va-add', 'Add a document', '') + (c.vaultLink ? '<a class="bp-btn soft" href="' + esc(c.vaultLink) + '" target="_blank" rel="noopener">Open the main folder in Drive</a>' : '') + button('va-test', 'Test the vault') + button('va-csv', 'Export CSV') + '</div><div id="va-lines"></div>' +
        card('Documents', search('va-find', 'Search by title, reference or category', pick('va-dep', 'Vault', [['', 'All vaults']].concat(D.DEPARTMENTS.map(d => [d, D.LABEL[d]]))) + pick('va-exp', 'Validity', [['', 'All'], ['expired', 'Expired'], ['soon', 'Due in 30 days'], ['valid', 'Valid'], ['none', 'No date'], ['archive', 'Archive']])) + '<div id="va-list"></div>');
      redraw('va-find', 'va-dep', 'va-exp'); $('va-add').onclick = () => U.camera({ department: $('va-dep').value || 'admin' });
      $('va-test').onclick = async () => { $('va-lines').innerHTML = '<p class="bp-muted">Opening every folder\u2026</p>'; try { $('va-lines').innerHTML = '<ul class="bp-list ad-check">' + (await X.call('testVault', {}, 120000)).lines.map(l => '<li>' + tag(l.ok ? 'ok' : 'bad', l.ok ? 'Passed' : 'Failed') + ' <b>' + esc(D.LABEL[l.department] || 'Main folder') + '</b> ' + esc(l.detail) + '</li>').join('') + '</ul>'; } catch (e) { $('va-lines').innerHTML = '<div class="bp-note warn">' + esc(e.message) + '</div>'; } };
      $('va-csv').onclick = () => W.csv('Vault', W.csvCols('Vault_Documents', ['documentId', 'department', 'title', 'category', 'reference', 'expiry', 'note', 'fileName', 'operator', 'createdAt', 'status']), vaultRows());
    },
    draw: () => W.grid($('va-list'), { table: 'Vault_Documents', rows: vaultRows(), empty: 'No document matches.', cols: [{ name: 'title', edit: true, html: d => '<b>' + esc(d.title) + '</b><br><span class="bp-num">' + esc(d.documentId) + '</span>' }, { name: 'department', label: 'Vault and folder', html: d => esc(D.LABEL[d.department]) + '<br><span class="bp-muted">' + esc(folderName(d)) + '</span>' }, { name: 'category', edit: { options: U.CATEGORIES } }, { name: 'reference', edit: true }, { name: 'expiry', edit: true, html: d => expiry(d.expiry) || '<span class="bp-muted">No date</span>' }, { name: 'operator', label: 'Added by' }],
      actions: d => [['Open', (r, b) => U.openFile(b, r.recordId)]].concat(d.status === 'Cancelled' ? [] : [['Edit', editDoc], ['Delete', r => W.cancel('Vault_Documents', r, 'The document moves to the archive. The file stays in Drive, and the log keeps your reason.')]]).concat([['History', r => W.history('Vault_Documents', r)]]) })
  };
  const vaultRows = () => { const x = $('va-exp').value, state = d => !d.expiry ? 'none' : days(d.expiry) < 0 ? 'expired' : days(d.expiry) <= 30 ? 'soon' : 'valid'; return newest(R.list('Vault_Documents').filter(d => (x === 'archive' ? d.status === 'Cancelled' : d.status !== 'Cancelled' && (!x || state(d) === x)) && (!$('va-dep').value || d.department === $('va-dep').value) && W.matches($('va-find').value, d.documentId, d.title, d.reference, d.category)), 'createdAt'); };
  const editDoc = d => W.record({ table: 'Vault_Documents', rec: d, title: d.documentId, what: 'The document', options: { folder: { options: Object.entries(D.VAULTS[d.department].folders).map(f => [f[0], f[1].slice(3).replace(/_/g, ' ')]) }, category: { options: U.CATEGORIES } }, groups: [['Document', ['title', 'folder', 'category', 'reference', 'expiry', 'note']]] });

  // ---------------------------------------------------------------- Expiry Radar
  /** Every watched date that has passed or comes within 30 days, by the rule that the e-mail and the departments use too. */
  function expiries() {
    const name = { empId: employee, itemId: tool };
    return C.watchList(live).map(x => Object.assign(x, { recordId: x.table + x.rec.recordId + x.field, label: x.label.map(([n, v]) => { const r = name[n] && name[n](v); return r ? r.name : v; }).filter(Boolean).join(', ') }));
  }
  const GROUPS = C.DATE_GROUPS;
  VIEWS.radar = {
    open: el => {
      el.innerHTML = '<div class="bp-row ad-sync">' + button('ra-mail', 'Send the digest e-mail now') + button('ra-csv', 'Export CSV') + '<span class="bp-muted">The same list is sent by e-mail each morning at about 7.</span></div><div id="ra-tiles"></div>' + card('Dates to act on', search('ra-find', 'Search', pick('ra-group', 'Group', [['', 'All']].concat(GROUPS.map(g => [g[0], g[1]]))) + pick('ra-kind', 'Kind', [['', 'All']].concat(C.WATCHED_KINDS))) + '<div id="ra-list"></div>');
      redraw('ra-find', 'ra-group', 'ra-kind'); $('ra-csv').onclick = () => W.csv('Expiry_Radar', [['Kind', r => r.kind], ['Number', r => r.id], ['What', r => r.label], ['Date', r => r.date], ['Days left', r => r.days]], radar());
      $('ra-mail').onclick = async () => { $('ra-mail').disabled = true; try { const r = await X.call('runDigest', {}, 300000); U.toast(r.emailed ? 'The digest was sent to the owner account with ' + r.items + ' dates.' : 'There is nothing to report, so no e-mail was sent.'); } catch (e) { U.toast(e.message); } $('ra-mail').disabled = false; };
    },
    draw: () => {
      const all = expiries(); $('ra-tiles').innerHTML = tiles(GROUPS.map(g => [g[1], num(all.filter(x => x.days >= g[2] && x.days <= g[3]).length), '']));
      W.grid($('ra-list'), { table: 'Tools', rows: radar(), empty: 'No date matches. Nothing to act on here.', cols: [{ name: 'kind', label: 'Kind', html: x => esc(x.kind) }, { name: 'what', label: 'What', html: x => '<b>' + esc(x.label) + '</b><br><span class="bp-num">' + esc(x.id || '') + '</span>' }, { name: 'date', label: 'Date', html: x => expiry(x.date) }, { name: 'left', label: 'Days', num: true, html: x => String(x.days) }], actions: () => [['Open', x => B.dossier.open(x.table, x.rec.recordId)]] });
    }
  };
  const radar = () => { const g = GROUPS.find(x => x[0] === $('ra-group').value); return expiries().filter(x => (!g || (x.days >= g[2] && x.days <= g[3])) && (!$('ra-kind').value || x.kind === $('ra-kind').value) && W.matches($('ra-find').value, x.kind, x.id, x.label)); };

  // ---------------------------------------------------------------- Seats
  const SEAT_TEXT = { admin: 'All departments, approvals, seats and settings', hr: 'Workforce, payroll and contract employees', gate: 'Material, challans, visitors and vehicles', store: 'Stock, issues and certificates', purchase: 'Enquiries, quotes, orders and vendor bills. Creating this seat opens the Purchase Portal' };
  VIEWS.seats = {
    open: el => { el.innerHTML = card('Six portals, five seats', '<p class="bp-muted">One seat for each department, and never a second one. The Expense Manager is a portal of its own that opens only with the Admin seat. The first PIN that you give works once: the department must replace it before it can open any record.</p><div id="se-list"><p class="bp-muted">Loading\u2026</p></div>') + card('My PIN', '<p class="bp-muted">Only you know your PIN. If it is lost, it can be reset only inside the Google account.</p>' + button('se-pin', 'Change my PIN')); $('se-pin').onclick = changePin; loadSeats(); },
    draw: () => {}
  };
  async function loadSeats(fresh) {
    try {
      const list = fresh || (await X.call('seats')).seats; if (health) health.list = list; if (!$('se-list')) return;
      $('se-list').innerHTML = '<div class="ad-seats">' + list.map(s => '<section data-seat="' + s.seat + '"><h3>' + esc(D.LABEL[s.seat]) + ' ' + tag(s.status === 'Active' ? 'ok' : 'warn', s.status) + (s.locked ? ' ' + tag('bad', 'Locked by wrong PINs') : '') + '</h3><p class="bp-muted">' + SEAT_TEXT[s.seat] + '</p>' + (s.status === 'Not created' ? '' : '<dl class="ad-dl"><dt>Username</dt><dd class="bp-num">' + esc(s.username) + '</dd><dt>Last sign-in</dt><dd>' + (s.lastSignIn ? esc(when(s.lastSignIn)) + ', ' + esc(s.lastOperator) : 'Never') + '</dd><dt>Now</dt><dd>' + (s.signedIn ? 'Signed in' + (s.mode && s.mode !== D.MODES[s.seat][0] ? ', ' + esc(s.mode) + ' mode' : '') : 'Signed out') + (s.mustChange ? '. Must choose its own PIN' : '') + '</dd><dt>Persons on duty</dt><dd>' + ((s.people || []).length ? esc(s.people.join(', ')) : 'Not set yet') + '</dd></dl>') +
        '<div class="bp-row">' + (s.status === 'Not created' ? '<button type="button" class="bp-btn" data-do="create">Create this seat</button>' : '<button type="button" class="bp-btn soft" data-do="name">Change username</button><button type="button" class="bp-btn soft" data-do="people">Persons on duty</button>' + (s.seat === 'admin' ? '' : '<button type="button" class="bp-btn soft" data-do="pin">Set a new first PIN</button><button type="button" class="bp-btn soft" data-do="' + (s.status === 'Active' ? 'off">Disable' : 'on">Enable') + '</button>') + (s.locked ? '<button type="button" class="bp-btn soft" data-do="unlock">Unlock</button>' : '') + (s.signedIn && s.seat !== 'admin' ? '<button type="button" class="bp-btn soft" data-do="end">End session</button>' : '')) + '</div></section>').join('') + expenseSeat(list.find(s => s.seat === 'admin')) + '</div>';
      $('se-list').onclick = e => { const b = e.target.closest('[data-do]'); if (!b) return; const own = b.closest('[data-seat]'), seat = own ? own.dataset.seat : 'admin'; seatStep(list.find(s => s.seat === seat), b.dataset.do); };
    } catch (e) { if ($('se-list')) $('se-list').innerHTML = '<div class="bp-note warn">' + esc(e.code === 'OFFLINE' ? 'Seats are managed only with internet.' : e.message) + '</div>'; }
  }
  /** The Expense Manager is a portal without a seat of its own, so it stands here with the sign-in of Admin. */
  const expenseSeat = a => '<section data-portal-card="expense"><h3>Expense Manager ' + tag('ok', 'Only Admin seat') + '</h3><p class="bp-muted">Money for the site, daily expenses, bills and wallets. A separate portal without a seat or PIN of its own. No other seat can open it.</p><dl class="ad-dl"><dt>Username</dt><dd class="bp-num">' + esc(a.username) + '</dd><dt>PIN</dt><dd>The PIN of Admin</dd><dt>Persons on duty</dt><dd>' + ((a.people || []).length ? esc(a.people.join(', ')) : 'Not set yet') + ' <span class="bp-muted">(same list as Admin)</span></dd></dl><div class="bp-row"><a class="bp-btn" href="expense.html">Open the Expense Manager</a><button type="button" class="bp-btn soft" data-do="people">Persons on duty</button></div></section>';
  function seatStep(s, what) {
    const name = D.LABEL[s.seat], calm = { calm: true, noReason: true }, call = (a, b) => async () => { await loadSeats((await X.call(a, Object.assign({ seat: s.seat }, b))).seats); return 'The ' + name + ' seat was updated.'; };
    if (what === 'off') return W.ask('Disable ' + name, 'The seat is signed out at once. Entries that wait on its device can be sent after you enable it again.', 'Disable the seat', call('saveSeat', { status: 'Disabled' }), { noReason: true });
    if (what === 'on') return W.ask('Enable ' + name, 'The seat can sign in again with its PIN.', 'Enable the seat', call('saveSeat', { status: 'Active' }), calm);
    if (what === 'unlock') return W.ask('Unlock ' + name, 'The count of wrong PINs starts again from 0. The PIN stays the same.', 'Unlock', call('unlockSeat'), calm);
    if (what === 'end') return W.ask('End the session of ' + name, 'The seat must sign in again. Entries that wait on its device stay there.', 'End the session', call('endSeat'), { noReason: true });
    if (what === 'people') return peopleOf(s, call);
    const pin = what !== 'name';
    return U.openWindow(what === 'create' ? 'Create the ' + name + ' seat' : what === 'pin' ? 'New first PIN for ' + name : 'Username of ' + name, '<form>' + (what === 'pin' ? '<p>The present PIN of this seat stops working and the seat is signed out.</p>' : U.field('se-user', 'Username', { plain: true, max: 24, value: s.username || '', hint: 'Small letters and numbers, 3 to 24, starting with a letter.' })) + (pin ? U.field('se-p1', 'First PIN', { pin: true, hint: 'Do not use 123456, repeated digits or a birthday.' }) + U.field('se-p2', 'First PIN again', { pin: true }) + '<p class="bp-muted">Tell this PIN only to the person of this department, in person. Do not send it in a chat or e-mail.</p>' : '') + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save</button></form>', box => {
      U.onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => {
        const b = {}; if ($('se-user')) b.username = U.val('se-user');
        if (pin) { b.pin = U.val('se-p1'); const bad = C.pinProblem(b.pin); if (bad) throw X.fail('BAD_INPUT', bad); if (b.pin !== U.val('se-p2')) throw X.fail('BAD_INPUT', 'The two PINs are not the same.'); }
        const m = await call('saveSeat', b)(); U.closeWindow(true); U.toast(m);
      });
    });
  }
  /** The names that the sign-in page of this seat offers. Nothing is saved before Save is pressed. */
  function peopleOf(s, call) {
    let names = (s.people || []).slice(); const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
    const staff = R.list('Employees').filter(e => e.status === 'Active' && e.name).map(e => e.name).sort();
    U.openWindow('Persons on duty: ' + D.LABEL[s.seat], '<form><p>The sign-in page of ' + esc(D.LABEL[s.seat]) + ' offers these names under Person on duty' + (s.seat === 'admin' ? ', also in the Expense Portal' : '') + '. A device gets this list after its first sign-in. Later changes reach it by themselves.</p><ul class="bp-list" id="sp-list"></ul><div class="bp-field"><label for="sp-new">Name</label><input id="sp-new" name="sp-new" type="text" list="sp-all" maxlength="60" autocomplete="off"><datalist id="sp-all">' + Array.from(new Set(staff)).map(n => '<option value="' + esc(n) + '">').join('') + '</datalist></div><div class="bp-row"><button type="button" class="bp-btn soft" id="sp-add">Add the name</button></div><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save</button></form>', box => {
      const f = box.querySelector('form'), msg = f.querySelector('.bp-msg'), field = $('sp-new'), say = t => { msg.className = 'bp-msg'; msg.textContent = t; };
      const draw = () => { $('sp-list').innerHTML = names.map((n, i) => '<li style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b>' + esc(n) + '</b> <button type="button" class="bp-btn soft" data-i="' + i + '" aria-label="Remove ' + esc(n) + '">Remove</button></li>').join('') || '<li class="bp-muted">No name yet.</li>'; };
      const add = () => { const n = field.value.replace(/\s+/g, ' ').trim(); if (!n) return true; if (n.length < 2) { say('Type the full name.'); return false; } if (!names.some(x => same(x, n))) names.push(n); field.value = ''; say(''); draw(); return true; };
      draw(); $('sp-add').onclick = () => { add(); field.focus(); }; field.onkeydown = e => { if (e.key === 'Enter' && field.value.trim()) { e.preventDefault(); add(); } };
      $('sp-list').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; names.splice(b.dataset.i, 1); draw(); box.dispatchEvent(new Event('input', { bubbles: true })); field.focus(); };
      U.onSubmit(f, msg, async () => { if (!add()) throw X.fail('BAD_INPUT', 'Type the full name.'); await call('saveSeat', { people: names })(); X.ping().catch(() => {}); U.closeWindow(true); U.toast('The persons on duty of ' + D.LABEL[s.seat] + ' are saved.'); });
    });
  }
  function changePin() {
    U.openWindow('Change my PIN', '<form>' + U.field('cp-old', 'Present PIN', { pin: true }) + U.field('cp-1', 'New PIN', { pin: true, hint: 'Do not use 123456, repeated digits or a birthday.' }) + U.field('cp-2', 'New PIN again', { pin: true }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save new PIN</button></form>', box => {
      U.onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => { const n = U.val('cp-1'), bad = C.pinProblem(n); if (bad) throw X.fail('BAD_INPUT', bad); if (n !== U.val('cp-2')) throw X.fail('BAD_INPUT', 'The two PINs are not the same.'); await X.changePin(U.val('cp-old'), n); U.closeWindow(true); U.toast('Your new PIN is saved.'); });
    });
  }

  // ---------------------------------------------------------------- Audit log
  let log = [], next = null, total = 0, looked = 0, actions = null;
  const auditWish = () => ({ seat: $('au-seat').value, username: U.val('au-user'), eventType: $('au-action').value, from: $('au-from').value, to: $('au-to').value, find: U.val('au-find') });
  async function loadAudit(more) {
    const b = Object.assign(auditWish(), { size: 100, before: more ? next : undefined, withActions: !actions });
    $('au-note').textContent = 'Loading\u2026';
    try {
      const r = await X.call('auditLog', b, 120000); if (!$('au-list')) return;
      if (r.actions) { actions = r.actions; } log = more ? log.concat(r.rows) : r.rows; next = r.next; total = r.total;
      if (actions && $('au-action').options.length < 2) $('au-action').insertAdjacentHTML('beforeend', actions.map(a => '<option>' + esc(a) + '</option>').join(''));
      looked = (more ? looked : 0) + r.seen; $('au-note').textContent = num(log.length) + ' events shown, newest first. ' + (next ? num(looked) + ' of ' + num(total) + ' events were searched so far.' : 'Every event in this range was searched.'); $('au-more').hidden = !next;
      W.grid($('au-list'), { table: 'Audit_Log', rows: log, page: 1e6, empty: 'No event matches.', cols: [{ name: 'time' }, { name: 'seat', html: e => esc(D.LABEL[e.seat] || e.seat) + '<br><span class="bp-muted">' + esc(e.username) + '</span>' }, { name: 'operator' }, { name: 'action', html: e => '<b>' + esc(e.action.replace(/_/g, ' ')) + '</b>' }, { name: 'record' }, { name: 'detail' }] });
    } catch (e) { if ($('au-note')) $('au-note').textContent = e.code === 'OFFLINE' ? 'The audit log opens only with internet.' : e.message; }
  }
  VIEWS.audit = {
    open: el => {
      actions = null;
      el.innerHTML = '<div class="bp-row ad-sync">' + button('au-check', 'Verify the audit log', '') + button('au-csv', 'Export CSV') + button('au-json', 'Download Admin backup') + '</div><p class="bp-msg calm" id="au-msg" role="status"></p>' + card('Events', '<form id="au-form" class="ad-filter">' + pick('au-seat', 'Seat', [['', 'All']].concat(D.SEATS.map(d => [d, D.LABEL[d]]), [['system', 'System']])) + U.field('au-user', 'Username', { required: false, plain: true }) + pick('au-action', 'Action', [['', 'All']]) + U.field('au-from', 'From', { type: 'date', required: false }) + U.field('au-to', 'To', { type: 'date', required: false }) + U.field('au-find', 'Person, record or detail', { required: false }) + '<button class="bp-btn soft" type="submit">Show</button></form><p class="bp-muted" id="au-note"></p><div id="au-list"></div>' + button('au-more', 'Load older events'));
      $('au-more').hidden = true; $('au-form').onsubmit = e => { e.preventDefault(); loadAudit(); }; $('au-more').onclick = () => loadAudit(true); loadAudit();
      const say = (id, fn) => { $(id).onclick = async () => { $(id).disabled = true; $('au-msg').textContent = 'Working\u2026'; let m; try { m = await fn(); } catch (e) { m = e.message; } if ($('au-msg')) { $('au-msg').textContent = m; $(id).disabled = false; } }; };
      say('au-check', verifyAudit);
      say('au-csv', async () => { const rows = await allAudit(auditWish()); W.csv('Audit_log', [['No', r => r.seq], ['Time (India)', r => when(r.time)], ['Seat', r => r.seat], ['Username', r => r.username], ['Operator', r => r.operator], ['Action', r => r.action], ['Record', r => r.record], ['Detail', r => r.detail]], rows.reverse()); return rows.length + ' events exported.'; });
      say('au-json', async () => { const d = await X.call('adminExport', {}, 120000), rows = await allAudit({}); B.paper.download('BALSONS_Admin_backup_' + today() + '.json', JSON.stringify({ system: 'BALSONS v2027', environment: d.environment, savedAt: d.savedAt, tables: Object.assign(d.tables, { Audit_Log: rows.reverse() }) }, null, 1), 'application/json'); return 'The Admin database was saved to a file. PIN codes are never in it. Keep the file private.'; });
    },
    draw: () => {}
  };
  async function allAudit(wish) { const out = []; let before; do { const r = await X.call('auditLog', Object.assign({}, wish, { size: 1000, before: before }), 120000); out.push(...r.rows); before = r.next; } while (before); return out; }
  async function verifyAudit() { let r = { next: 1 }; while (r.next) { r = await X.call('checkAudit', { from: r.next }, 300000); if (!r.intact) return 'The audit log is broken at row ' + r.brokenAt + ' of ' + r.rows + '. A row was changed or removed.'; } return 'The audit log is complete: ' + num(r.rows) + ' rows checked, none changed or removed.'; }

  // ---------------------------------------------------------------- System health, connection and settings
  VIEWS.system = {
    open: el => {
      el.innerHTML = '<div class="bp-row ad-sync">' + button('sy-refresh', 'Read again', '') + button('sy-sync', 'Sync now') + button('sy-reload', 'Reload from server') + button('sy-backup', 'Back up now') + button('sy-audit', 'Verify the audit log') + '</div><p class="bp-msg calm" id="sy-msg" role="status"></p>' + card('Health of each department', '<div id="sy-health"></div>') + '<div class="ad-two">' +
        card('Automatic lock', '<p class="bp-muted">Every portal locks by itself after this time without activity. Open portals follow at their next exchange.</p><form id="sy-idle"><div class="bp-field"><label for="sy-min">Minutes, 2 to 120</label><input id="sy-min" inputmode="numeric" maxlength="3" required></div><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save</button></form>') +
        card('Rent or buy', '<p class="bp-muted">When the hire cost reaches this share of the purchase price, the Store Portal advises to buy.</p><form id="sy-rent"><div class="bp-field"><label for="sy-pct">Percent, 10 to 200</label><input id="sy-pct" inputmode="numeric" maxlength="3" required></div><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save</button></form>') +
        card('Connection', '<dl class="ad-dl"><dt>Gateway address</dt><dd class="ad-break bp-num">' + esc(cfg.gateway) + '</dd><dt>Databases</dt><dd>Admin, HR, Main Gate, Store and Expense, all through this one address</dd><dt>Secrets</dt><dd>Kept in the private settings of the Google script, never on this page</dd></dl><p class="bp-muted">The address is part of the published site, so nobody can point this portal to another database.</p>' + button('sy-test', 'Test the connection')) + '</div>';
      wireSync('sy'); $('sy-refresh').onclick = refresh; const set = name => R.find('Settings', 'name', name); $('sy-min').value = (set('idleMinutes') || {}).value || ''; $('sy-pct').value = (set('rentPercent') || {}).value || '';
      const setting = (id, input, name, least, most, text, done) => U.onSubmit($(id), $(id).querySelector('.bp-msg'), async () => { const s = set(name), v = U.val(input); if (!s) throw X.fail('BAD_INPUT', 'The settings are not on this device yet. Press Sync now.'); if (!/^\d+$/.test(v) || v < least || v > most) throw X.fail('BAD_INPUT', 'Enter ' + least + ' to ' + most + '.'); const a = await W.send([['Settings', 'update', { value: v }, { recordId: s.recordId }]]); if (a[0].state === 'saved' && done) done(Number(v)); U.toast(U.outcome({ state: a[0].state, error: a[0].error }, text)); });
      setting('sy-idle', 'sy-min', 'idleMinutes', 2, 120, 'The idle time', X.setIdle); setting('sy-rent', 'sy-pct', 'rentPercent', 10, 200, 'The level');
      const say = (id, fn) => { $(id).onclick = async () => { $(id).disabled = true; $('sy-msg').textContent = 'Working\u2026'; let m; try { m = await fn(); } catch (e) { m = e.message; } if ($('sy-msg')) { $('sy-msg').textContent = m; $(id).disabled = false; } refresh(); }; };
      say('sy-audit', verifyAudit); say('sy-backup', async () => { const r = await X.call('runBackup', {}, 360000); return 'Backup finished: ' + r.files.length + ' databases copied to the vault.'; });
      say('sy-test', async () => { const t = performance.now(), r = await X.post({ action: 'ping' }, 30000); return 'The ' + r.environment + ' gateway answered in ' + ((performance.now() - t) / 1000).toFixed(1) + ' seconds.'; });
      refresh();
    },
    draw: () => drawHealth($('sy-health'))
  };

  // ---------------------------------------------------------------- Monthly summary
  const paperOf = (title, reference, a) => P.sheet({ title: title, sub: 'Made on ' + a.madeAt + ' India time', reference: reference, sections: a.sections });
  VIEWS.summary = {
    open: el => {
      const now = today().slice(0, 7), before = new Date(Date.UTC(+now.slice(0, 4), +now.slice(5) - 2, 1)).toISOString().slice(0, 7); let shown = null, code = '';
      el.innerHTML = '<div class="bp-note">Workforce, Main Gate, Store and dates to watch, for one month. The figures come from the records on the server.</div>' + card('Choose the month', '<form id="ms-form"><div class="bp-field"><label for="ms-month">Month</label><input id="ms-month" type="month" max="' + now + '" value="' + before + '" required></div><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Show the summary</button></form>') + '<div id="ms-out"></div>' + card('Saved summaries', '<div id="ms-list"></div>');
      U.onSubmit($('ms-form'), $('ms-form').querySelector('.bp-msg'), async () => {
        const a = shown = await X.call('monthlySummary', { month: U.val('ms-month') }, 3 * 60000), title = 'Monthly summary ' + P.monthName(a.month); code = X.uid();
        $('ms-out').innerHTML = card(title + (a.complete ? '' : ', month not finished'), a.sections.map(([h, x]) => '<h3>' + esc(h) + '</h3>' + (Array.isArray(x) ? '<dl class="ad-kv">' + x.map(p => '<div><dt>' + esc(p[0]) + '</dt><dd>' + esc(p[1]) + '</dd></div>').join('') + '</dl>' : '<div class="ad-plain">' + P.table(x.heads, x.rows, x.none) + '</div>')).join('') + '<div class="bp-row">' + button('ms-save', 'Save as PDF in Executive Summaries', '') + button('ms-print', 'Print') + '</div><p class="bp-msg calm" id="ms-msg" role="status"></p>');
        $('ms-print').onclick = () => P.show(paperOf(title, a.month, a));
        $('ms-save').onclick = async () => { $('ms-save').disabled = true; $('ms-msg').textContent = 'Saving\u2026'; try { const s = await X.call('monthlySummary', { month: shown.month, save: true, code: code }, 3 * 60000); if (s.rows) await R.take(s.rows); $('ms-msg').textContent = 'Saved as ' + s.saved + ' in the Admin vault, folder Executive Summaries.'; draw(); } catch (e) { $('ms-msg').textContent = e.message; $('ms-save').disabled = false; } };
      });
    },
    draw: () => W.grid($('ms-list'), { table: 'Vault_Documents', rows: newest(live('Vault_Documents').filter(d => d.department === 'admin' && d.folder === 'executive'), 'createdAt'), page: 12, empty: 'No summary is saved yet.', cols: [{ name: 'title', html: d => '<b>' + esc(d.title) + '</b><br><span class="bp-num">' + esc(d.documentId) + '</span>' }, { name: 'operator', label: 'Saved by' }, { name: 'createdAt', label: 'Saved on', html: d => esc(when(d.createdAt)) }], actions: () => [['Open', (r, b) => U.openFile(b, r.recordId)]] })
  };

  // ---------------------------------------------------------------- Data of one person
  const personFields = (id, why) => '<div class="bp-field"><label for="' + id + '-who">Worker, visitor pass or vehicle entry number</label><input id="' + id + '-who" autocomplete="off" maxlength="40" required></div><div class="bp-field"><label for="' + id + '-why">' + why + '</label><input id="' + id + '-why" maxlength="300" required></div>' + U.field(id + '-pin', 'PIN of the Admin seat', { pin: true });
  VIEWS.person = {
    open: el => {
      el.innerHTML = '<div class="bp-note">Use this when a person asks for a copy of their data, or asks to have it removed. Both steps are written to the audit log. Wrong details are corrected in the HR or Main Gate Portal.</div><div class="ad-two">' +
        card('Give a copy', '<p>The copy shows full identity and bank numbers. Give it only to the person it is about.</p><form id="pe-copy">' + personFields('pc', 'Who asked for it, and when') + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Show the copy</button></form>') +
        card('Erase the details', '<p>For a worker who has left and is fully paid, a visitor or a driver. Contact, identity and bank details, papers and photos go. Pay and muster records of the last 8 financial years stay, with the name and the PAN, UAN and ESIC numbers. This cannot be undone.</p><form id="pe-erase">' + personFields('px', 'Who asked for it, and when') + '<div class="bp-field"><label for="px-word">Type ERASE to confirm</label><input id="px-word" autocomplete="off" maxlength="10" required></div><div class="bp-msg" role="alert"></div><button class="bp-btn danger" type="submit">Erase</button></form><p class="bp-msg calm" id="pe-done" role="status"></p>') + '</div>';
      U.onSubmit($('pe-copy'), $('pe-copy').querySelector('.bp-msg'), async () => { const a = await X.call('personExport', { person: U.val('pc-who'), reason: U.val('pc-why'), pin: U.val('pc-pin') }, 3 * 60000); $('pe-copy').reset(); P.show(paperOf('Data of ' + (a.name || a.person), a.person, a)); });
      let code = '', last = '';
      U.onSubmit($('pe-erase'), $('pe-erase').querySelector('.bp-msg'), async () => { const who = U.val('px-who'); if (who !== last) { last = who; code = X.uid(); } const a = await X.call('personErase', { person: who, reason: U.val('px-why'), pin: U.val('px-pin'), confirm: U.val('px-word'), code: code }, 3 * 60000); await R.take(a.rows); $('pe-erase').reset(); last = ''; $('pe-done').textContent = a.done; });
    },
    draw: () => {}
  };

  // ---------------------------------------------------------------- Start
  function draw() { if (!X.me() || document.documentElement.classList.contains('bp-locked')) return; const v = VIEWS[view]; if (v) v.draw(); F.badge('approvals', toApprove()); F.badge('radar', expiries().filter(x => x.days < 0).length, true); document.querySelectorAll('[data-synced]').forEach(el => { const s = R.status(); el.textContent = s.busy ? 'Exchanging\u2026' : s.lastSync ? 'Last exchange ' + when(s.lastSync) + (s.error ? '. ' + s.error : '') : ''; }); }
  function go() {
    const want = decodeURIComponent(location.hash.slice(1)).split(':');
    view = VIEWS[want[0]] ? want[0] : 'home';
    const el = F.screen(view, esc(HEADS[view]) + mark(HEADS[view], root.BALSONS_HELP.admin.topics[view] && view));
    VIEWS[view].open(el, want.slice(1).join(':')); draw(); F.settle();
  }
  function who() { const me = X.me(); if (me) { $('seat').textContent = D.LABEL[me.seat]; $('who').textContent = me.operator + ' on duty'; } }
  const PARTS = { card: card, button: button, search: search, pick: pick, redraw: redraw, tiles: tiles, newest: newest, syncRow: syncRow, wireSync: wireSync, draw: () => draw(), again: () => go() };
  VIEWS.purchase = Y.view(PARTS); VIEWS.report = Y.report(PARTS);
  VIEWS.help = B.help.view('admin');
  VIEWS.dossier = B.dossier.view({ expiry: expiry, qty: qty, days: days, draw: () => draw(), idCard: idCard });

  B.start({ portal: 'admin', scan: c => B.dossier.byCode(c), ready: () => {
    const old = () => { const g = X.me() && X.me().config.gateway; $('old').hidden = !g || g === D.VERSION; $('old').textContent = 'The Google script is older than this page (' + g + ', needed: ' + D.VERSION + '). Update the script first, then press Lock and sign in again. Until then some buttons will not work.'; };
    X.on('entered', old); X.on('changed', old); old();
    X.on('changed', who); X.on('entered', who); who();
    F.start({ portal: 'admin', menu: MENU, quick: QUICK, parents: { report: 'purchase' }, head: v => HEADS[v], view: () => view, find: { text: 'Search workers, tools, challans\u2026', run: t => B.dossier.search(t).map(h => ({ title: h.title, text: h.type + ', ' + (h.id || 'no number yet'), open: () => B.dossier.open(h.table, h.rec.recordId) })) } });
    $('main').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; run(b.dataset.go); });
    let queued = false; X.on('records', () => { if (queued) return; queued = true; setTimeout(() => { queued = false; draw(); }, 60); });
    root.addEventListener('hashchange', go); go(); B.help.prepare('admin');
    // After the first-run setup the department seats are still missing.
    if (X.connected()) X.call('seats').then(r => { if (view === 'home' && r.seats.filter(s => s.status === 'Not created').length === 4) { location.hash = 'seats'; U.toast('Create the seats of the departments now.'); } }, () => {});
  } });
})(self);
