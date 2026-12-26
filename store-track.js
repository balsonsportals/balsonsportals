/* BALSONS v2027 Store Portal: certificates, sites, safety items, stock count, activity log, backup and reset. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, T = B.store, C = root.BALSONS_CHECKS;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, live = S.live, card = S.card, button = S.button, num = S.num;
  const TABS = [['Certificates', 'certs'], ['Tool allocation', 'sites'], ['Stock reconciliation', 'count'], ['Safety items', 'safety']];
  const store = () => T.may('Loans'), units = n => Math.round(n * 1000) / 1000;

  // ---------------------------------------------------------------- Certificates
  const STATES = [['', 'All'], ['expired', 'Expired'], ['soon', 'Due in 30 days'], ['due', 'Expired or due'], ['valid', 'Valid'], ['missing', 'Without a date']], certified = () => T.active().filter(t => t.certRequired);
  S.add('certs', 'Certificates', {
    open: (el, a) => {
      el.innerHTML = S.tabs(TABS, 'certs') + '<div id="c-tiles"></div>' + card('Test certificates and calibration', '<p class="bp-muted">An item with an expired certificate cannot be issued, passed out or put into a kit. A new date opens it again.</p>' + S.search('c-find', 'Search item, number or agency', S.pick('c-show', 'Show', STATES, STATES.some(s => s[0] === a) ? a : '')) + '<div class="bp-row">' + button('c-csv', 'Export CSV') + '</div><div id="c-list"></div>', '', 'certs');
      S.redraw('c-find', 'c-show'); $('c-csv').onclick = () => W.csv('Certificates', [['Item ID', t => t.itemId], ['Item', t => t.name], ['Certificate', t => t.certNo], ['Agency', t => t.agency], ['Due', t => t.certDueDate], ['State', t => STATES.find(s => s[0] === C.certState(t))[1]]], rows());
    },
    draw: () => {
      const all = certified(), n = s => all.filter(t => C.certState(t) === s).length, can = store();
      $('c-tiles').innerHTML = S.tiles([['Expired', num(n('expired')), 'Locked for every issue', 'certs:expired'], ['Due in 30 days', num(n('soon')), 'Plan the test now', 'certs:soon'], ['Valid', num(n('valid')), 'More than 30 days left', 'certs:valid'], ['Without a date', num(n('missing')), 'Enter the date of the certificate', 'certs:missing']]);
      W.grid($('c-list'), { table: 'Tools', rows: rows(), page: 30, empty: 'No certificate here.', cols: [{ name: 'itemId', label: 'Item', html: t => T.itemCell(t.itemId) }, { name: 'certNo', edit: can }, { name: 'agency', edit: can && { list: S.names('Tools', 'agency') } }, { name: 'certDueDate', edit: can, html: T.cert }, { name: 'certLink', label: 'Link', edit: can, html: t => t.certLink ? 'Saved' : '' }, { name: 'files', label: 'Files', num: true, html: t => num(T.files(t.itemId).filter(d => d.category !== 'Item photo').length) }],
        actions: t => (can ? [['Renew', x => T.addFile(x, 'cert')]] : []).concat([['Files', files], ['History', x => W.history('Tools', x)]], t.certLink ? [['Open the link', x => root.open(x.certLink, '_blank', 'noopener')]] : []) });
    }
  });
  const ORDER = { expired: 0, soon: 1, missing: 2, valid: 3 }, rows = () => { const s = $('c-show').value; return certified().filter(t => { const x = C.certState(t); return (!s || x === s || (s === 'due' && (x === 'expired' || x === 'soon'))) && W.matches($('c-find').value, t.itemId, t.name, t.certNo, t.agency); }).sort((a, b) => ORDER[C.certState(a)] - ORDER[C.certState(b)] || String(a.certDueDate).localeCompare(String(b.certDueDate))); };
  function files(t) {
    U.openWindow('Certificates of ' + t.itemId, '<div id="cf"></div>', () => W.grid($('cf'), { table: 'Vault_Documents', rows: T.files(t.itemId).filter(d => d.category !== 'Item photo'), empty: 'No certificate file is saved yet.', cols: [{ name: 'documentId', label: 'No' }, { name: 'title' }, { name: 'expiry', label: 'Valid until', html: d => S.expiry(d.expiry) }, { name: 'createdAt', label: 'Saved' }], actions: () => [['Open', (d, b) => U.openFile(b, d.recordId)]] }));
  }

  // ---------------------------------------------------------------- What is at which site
  const groups = () => { const m = {}; T.now().loans.filter(l => C.held(l) && W.matches($('s-find').value, l.site, l.itemId, (T.item(l.itemId) || {}).name, T.nameOf(l.empId), l.zone)).forEach(l => { const k = l.site || 'No site'; (m[k] = m[k] || []).push(l); }); return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0])); };
  S.add('sites', 'Tool Allocation', {
    open: el => {
      el.innerHTML = S.tabs(TABS, 'sites') + '<section class="bp-card">' + S.search('s-find', 'Search site, item or worker') + '<div class="bp-row">' + button('s-print', 'Print') + button('s-csv', 'Export CSV') + '</div></section><div id="s-list" class="ad-two"></div>'; S.redraw('s-find');
      $('s-print').onclick = () => P.show(T.sitesPaper(groups())); $('s-csv').onclick = () => W.csv('Tools_by_site', [['Site', l => l.site || 'No site'], ['Loan', l => l.loanId], ['Item ID', l => l.itemId], ['Item', l => (T.item(l.itemId) || {}).name || ''], ['Still out', l => C.held(l)], ['Unit', l => (T.item(l.itemId) || {}).uom || ''], ['Employee ID', l => l.empId], ['Employee', l => T.nameOf(l.empId)], ['Work bay', l => l.zone], ['Due', l => l.due]], groups().flatMap(g => g[1]));
    },
    draw: () => {
      const g = groups();
      $('s-list').innerHTML = g.map(([site, l]) => card(site, '<p><b>' + num(units(l.reduce((n, x) => n + C.held(x), 0))) + '</b> units, <b>' + num(new Set(l.map(x => x.itemId)).size) + '</b> items, <b>' + num(new Set(l.map(x => x.empId)).size) + '</b> workers</p><ul class="bp-list hr-short">' + l.map(x => '<li>' + T.code(x.itemId) + ' <b>' + esc((T.item(x.itemId) || {}).name || '') + '</b>, ' + num(C.held(x)) + ' ' + esc((T.item(x.itemId) || {}).uom || '') + '<br><span class="bp-muted">' + esc(T.nameOf(x.empId) + (x.zone ? ', ' + x.zone : '')) + '</span> ' + (x.due && x.due < T.today() ? tag('bad', 'Overdue') : '') + '</li>').join('') + '</ul>')).join('') || '<section class="bp-card"><p class="bp-empty">No tool is out now.</p></section>';
    }
  });

  // ---------------------------------------------------------------- Stock count: count, look at the difference, approve
  const drafts = () => { const m = {}; live('Stock_Counts').filter(c => c.status === 'Draft').forEach(c => { m[c.itemId] = c; }); return m; };
  const diff = c => !c ? '' : c.expected === C.TBD ? tag('warn', 'First count') : !c.difference ? tag('ok', 'Same') : tag('warn', (c.difference > 0 ? '+' : '') + num(c.difference));
  const sheet = () => { const [k, v] = [$('n-by').value.slice(0, 3), $('n-by').value.slice(4)], d = drafts(); return T.active().filter(t => t.itemId && (k === 'cat' ? t.category === v : k === 'bin' ? t.bin === v : k === 'tbd' ? t.qty === C.TBD || d[t.itemId] && d[t.itemId].expected === C.TBD : k === 'dra' ? d[t.itemId] : false) && W.matches($('n-find').value, t.itemId, t.name, t.bin)); }, sheetName = () => $('n-by').selectedOptions[0].textContent;
  async function approve(list, why) { const r = await T.many(list.map(c => ['Stock_Counts', 'update', Object.assign({ status: 'Approved' }, why ? { reason: why } : {}), { recordId: c.recordId, reason: why || '' }]), 'counts approved'); return r.text; }
  /** The parts of a count that Stock Verification uses as well. name(): what stands as the sheet on a new count. */
  const column = name => ({ name: 'counted', table: 'Stock_Counts', num: true, value: t => (drafts()[t.itemId] || {}).counted === undefined ? '' : drafts()[t.itemId].counted, edit: store, html: t => { const c = drafts()[t.itemId]; return c ? '<b>' + num(c.counted) + '</b>' : 'Enter'; }, entries: (t, v) => { if (v === '') throw X.fail('BAD_INPUT', 'Type the counted number. Nothing on the shelf is 0.'); const c = drafts()[t.itemId]; return [c ? ['Stock_Counts', 'update', { counted: v }, { recordId: c.recordId }] : ['Stock_Counts', 'create', { itemId: t.itemId, counted: v, sheet: name() }]]; } });
  const steps = t => { const c = drafts()[t.itemId]; return !c || !c.countId ? [] : (T.whole() ? [['Approve', () => c.difference ? W.ask('Approve the count of ' + t.itemId, 'The stock changes by ' + (c.difference > 0 ? '+' : '') + c.difference + '.', 'Approve', why => approve([c], why), { calm: true }) : approve([c]).then(U.toast, e => U.toast(e.message))]] : []).concat(store() ? [['Cancel', () => W.cancel('Stock_Counts', c, 'The count is dropped. The stock stays as it is.')]] : []); };
  const approveSame = async () => { const l = Object.values(drafts()).filter(c => !c.difference); return l.length ? approve(l) : 'No count is waiting without a difference.'; };
  T.counting = { drafts: drafts, difference: t => diff(drafts()[t.itemId]), column: column, steps: steps, approveSame: approveSame };
  S.add('count', 'Stock Reconciliation', {
    open: el => {
      const bins = S.names('Tools', 'bin');
      el.innerHTML = S.tabs(TABS, 'count') + card('Count and correct the stock', '<ol class="st-steps"><li>Choose a category or a bin and print the sheet.</li><li>Count what is on the shelf. Leave out what is on loan.</li><li>Click <b>Counted</b> in the row and type the number.</li><li>Approve. Only then the stock changes.</li></ol><div class="ad-filter"><div class="bp-field"><label for="n-by">Count</label><select id="n-by"><option value="dra">Counted, not approved yet</option><option value="tbd">Items with the quantity TBD</option><optgroup label="Category">' + T.CATS.map(c => '<option value="cat:' + esc(c) + '">' + esc(c) + '</option>').join('') + '</optgroup><optgroup label="Bin">' + bins.map(b => '<option value="bin:' + esc(b) + '">Bin ' + esc(b) + '</option>').join('') + '</optgroup></select></div><div class="bp-field"><label for="n-find">Search</label><input id="n-find" type="search"></div></div><div class="bp-row">' + button('n-print', 'Print the count sheet') + (T.whole() ? button('n-same', 'Approve all without a difference') + button('n-diff', 'Approve the differences') : '') + '</div><div id="n-list"></div>', '', 'count') + card('Approved counts', '<div id="n-old"></div>');
      if (!Object.keys(drafts()).length) $('n-by').value = 'cat:' + T.CATS[0]; S.redraw('n-by', 'n-find'); $('n-print').onclick = () => P.show(T.countPaper(sheetName(), sheet()));
      if (!T.whole()) return;
      S.act('n-same', approveSame);
      $('n-diff').onclick = () => { const l = Object.values(drafts()).filter(c => c.difference); if (!l.length) { U.toast('No difference is waiting.'); return; } W.ask('Approve ' + l.length + ' difference' + (l.length === 1 ? '' : 's'), l.slice(0, 12).map(c => c.itemId + ' ' + (c.difference > 0 ? '+' : '') + c.difference).join(', ') + (l.length > 12 ? ' and more' : '') + '. The stock is corrected by these numbers.', 'Approve', why => approve(l, why), { calm: true }); };
    },
    draw: () => {
      W.grid($('n-list'), { table: 'Tools', rows: sheet(), page: 50, empty: 'No item here. Choose a category or a bin.', cols: [{ name: 'itemId', label: 'Item', html: t => T.itemCell(t.itemId) }, { name: 'bin' }, { name: 'qty', label: 'In store', num: true, html: t => t.qty === C.TBD ? tag('tbd', 'TBD') : num(t.qty) + ' ' + esc(t.uom) }, column(sheetName), { name: 'difference', label: 'Difference', num: true, html: t => diff(drafts()[t.itemId]) }], actions: steps });
      W.grid($('n-old'), { table: 'Stock_Counts', rows: S.newest(live('Stock_Counts').filter(c => c.status === 'Approved'), 'updatedAt'), page: 15, empty: 'No count was approved yet.', cols: [{ name: 'countId' }, { name: 'itemId', label: 'Item', html: c => T.itemCell(c.itemId) }, { name: 'expected', label: 'Before', num: true, html: c => c.expected === C.TBD ? 'TBD' : num(c.expected) }, { name: 'counted', num: true }, { name: 'difference', html: diff }, { name: 'reason' }, { name: 'updatedAt', label: 'Approved' }, { name: 'operator' }] });
    }
  });

  // ---------------------------------------------------------------- Safety items that the catalogue still lacks
  S.add('safety', 'Safety items', {
    open: el => { el.innerHTML = S.tabs(TABS, 'safety') + card('Safety items to add', '<p class="bp-muted">These items are missing in the catalogue. Set the quantity and add the item. It goes to Safety & PPE and needs a certificate.</p>' + (T.may('HSE_Gaps') ? '<div class="bp-row">' + button('g-add', 'Add another safety item') + '</div>' : '') + '<div id="gp-list"></div>', '', 'safety'); if ($('g-add')) $('g-add').onclick = () => W.record({ table: 'HSE_Gaps', data: { qty: 10, uom: 'EA' }, title: 'Safety item', what: 'The safety item', groups: [['Item', ['gapItem', 'spec', 'uom', 'qty', 'area', 'trigger', 'priority']]] }); },
    draw: () => {
      const can = T.may('HSE_Gaps'), open = g => can && g.status === 'Open';
      W.grid($('gp-list'), { table: 'HSE_Gaps', rows: live('HSE_Gaps').sort((a, b) => (a.status === 'Open' ? 0 : 1) - (b.status === 'Open' ? 0 : 1) || String(a.gapId).localeCompare(String(b.gapId))), page: 30, empty: 'No safety item is missing.', cols: [{ name: 'gapItem', html: g => '<b>' + esc(g.gapItem) + '</b><br><span class="bp-muted">' + esc(g.spec) + '</span>' }, { name: 'area' }, { name: 'trigger', label: 'Why' }, { name: 'priority', html: g => g.priority ? tag(/high|critical/i.test(g.priority) ? 'bad' : 'warn', g.priority) : '' }, { name: 'qty', num: true, edit: open }, { name: 'uom', edit: open }, { name: 'status', html: g => g.status === 'Open' ? tag('warn', 'Open') : tag('ok', 'Added') + '<br>' + T.code(g.promoted) }],
        actions: g => open(g) && g.gapId ? [['Add to the catalogue', (r, b) => S.busy(b, async () => { const a = await W.send([['Tools', 'create', { gapId: r.gapId, category: 'Safety & PPE', name: r.gapItem, spec: r.spec, uom: r.uom || 'EA', qty: r.qty || C.TBD, needQty: r.qty || '', bin: 'HSE-NEW', minPar: 5, certRequired: true, buyOrRent: 'Buy', specStatus: 'Complete', notes: 'Promoted from HSE Gaps' }]]); return U.outcome(a[0], 'The item'); })], ['Cancel', x => W.cancel('HSE_Gaps', x)]] : [] });
    }
  });

  // ---------------------------------------------------------------- Activity log, read from the server
  let log = null;
  const logRows = () => (log || []).filter(x => W.matches($('lg-find').value, x.action, x.item, x.detail, x.operator, x.mode)), loadLog = async () => { let t; try { log = (await X.call('storeLog', {})).rows; t = 'The last ' + log.length + ' events.'; } catch (e) { t = S.problem(e, 'The log'); } if ($('lg-note')) { $('lg-note').textContent = t; S.draw(); } };
  S.add('log', 'Activity log', {
    open: el => { el.innerHTML = card('What was done in the Store', '<p class="bp-muted" id="lg-note" role="status">Loading\u2026</p>' + S.search('lg-find', 'Search item, action or person') + '<div class="bp-row">' + button('lg-new', 'Load again') + button('lg-csv', 'Export CSV') + '</div><div id="lg-list"></div>', '', 'log'); S.redraw('lg-find'); S.act('lg-new', loadLog); $('lg-csv').onclick = () => W.csv('Store_activity', [['Time', x => when(x.time)], ['Person', x => x.operator], ['Mode', x => x.mode], ['Action', x => x.action], ['Item', x => x.item], ['Details', x => x.detail]], logRows()); loadLog(); },
    draw: () => W.grid($('lg-list'), { table: 'Tools', rows: logRows(), page: 40, empty: 'No event here.', cols: [{ name: 'time', label: 'Time', html: x => esc(when(x.time)) }, { name: 'operator', label: 'Person', html: x => esc(x.operator) + (x.mode ? '<br><span class="bp-muted">' + esc(x.mode) + '</span>' : '') }, { name: 'action', label: 'Action', html: x => esc(x.action.charAt(0).toUpperCase() + x.action.slice(1)) }, { name: 'item', label: 'Item', html: x => esc(x.item) }, { name: 'detail', label: 'Details', html: x => esc(x.detail) }] })
  });

  // ---------------------------------------------------------------- Backup, catalogue import and reset
  const LONG = 6 * 60000; let result = null, kept = null;               // an import makes a backup first and can take minutes
  const pinForm = (id, html, text, kind) => '<form id="' + id + '">' + html + U.field(id + '-pin', 'PIN of the Store seat', { pin: true }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn ' + (kind || '') + '" type="submit">' + esc(text) + '</button></form>';
  const base = () => kept || ((X.me() || {}).config || {}).baseline, baseText = b => num(b.items) + ' items, ' + num(b.units) + ' counted units, ' + num(b.tbd) + ' TBD, kept on ' + when(b.savedAt);
  S.add('data', 'Backup, import and reset', {
    open: el => {
      result = null;
      if (!T.isStore() || !T.whole()) { el.innerHTML = '<div class="bp-note">This page needs the Store seat in the Full access mode.</div>'; return; }
      el.innerHTML = '<div class="bp-note">Every database is also copied to the vault each night. These buttons are for a copy of your own, for the first catalogue and for a fresh start.</div><div id="d-out"></div><div class="ad-two">' + card('Import the catalogue or a backup', '<p>Items that are missing are added. Items that are here already are not changed, and the differences are listed. The first catalogue file is kept as the baseline.</p>' + pinForm('d2', '<div class="bp-field"><label for="d2-file">Catalogue or backup file (.json)</label><input type="file" id="d2-file" accept=".json,application/json" required></div>' + U.field('d2-word', 'Type IMPORT to confirm', { plain: true }) + (base() ? '<label class="st-check"><input type="checkbox" id="d2-base"> Keep this catalogue file as the new baseline</label>' : ''), 'Import'), '', 'data') + card('Save a backup file', '<p>One file with every Store record.</p><div class="bp-row">' + button('d1', 'Save the backup', '') + button('d1-csv', 'Export the stock (CSV)') + '</div>') + card('Reset to the baseline', '<p id="d3-base"></p><p>The catalogue becomes the same as the baseline. Every open loan, tool pass, quote and hire is closed. Finished returns and approved counts stay in the history.</p>' + pinForm('d3', U.field('d3-word', 'Type RESET to confirm', { plain: true }), 'Reset the Store', 'danger')) + '</div>';
      S.act('d1', async () => { const r = await S.direct('storeExport', {}, LONG); B.paper.download('BALSONS_Store_backup_' + T.today() + '.json', JSON.stringify(r.file), 'application/json'); return 'The backup file was saved.'; }); $('d1-csv').onclick = () => T.stockCsv(T.now().tools);
      const on = (id, fn) => U.onSubmit($(id), $(id).querySelector('.bp-msg'), async () => { try { result = await fn(U.val(id + '-pin')); kept = result.baseline || kept; await R.sync(); $(id).reset(); U.clean(); U.toast('Finished. The result stands at the top.'); S.draw(); root.scrollTo(0, 0); } catch (e) { throw e.code === 'OFFLINE' ? X.fail('OFFLINE', 'This step needs the internet. ' + e.message) : e; } });
      on('d2', async pin => { if (U.val('d2-word') !== 'IMPORT') throw X.fail('BAD_INPUT', 'Type IMPORT to confirm.'); let o; try { o = JSON.parse(await $('d2-file').files[0].text()); } catch (e) { throw X.fail('BAD_INPUT', 'The file could not be read.'); } return S.direct('storeImport', { pin: pin, confirm: 'IMPORT', file: o, baseline: !!($('d2-base') || {}).checked }, LONG); });
      on('d3', async pin => { if (U.val('d3-word') !== 'RESET') throw X.fail('BAD_INPUT', 'Type RESET to confirm.'); return S.direct('storeImport', { pin: pin, confirm: 'RESET' }, LONG); });
    },
    draw: () => {
      if (!$('d-out')) return; const b = base(), r = result; $('d3-base').innerHTML = b ? 'Baseline: <b>' + esc(baseText(b)) + '</b>' : '<b>No baseline is kept yet.</b> Import the catalogue file first.';
      $('d-out').innerHTML = !r ? '' : card('Result', S.tiles([['Items now', num(r.items), num(r.units) + ' counted units in store'], ['Count not confirmed', num(r.tbd), 'TBD, never 0', 'items:tbd'], ['Added', num(r.added), num(r.changed) + ' changed, ' + num(r.cancelled) + ' closed'], ['Differences', num(r.different), r.different ? 'Not changed. See the list.' : 'None']]) + (r.differences.length ? '<h3>Here and in the file they differ</h3><ul class="bp-list hr-short">' + r.differences.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') + (r.loans.length ? '<h3>Open loans of the older portal</h3><p>They hold only a name. Issue them again to the worker of the HR list.</p><ul class="bp-list hr-short">' + r.loans.map(l => '<li><b>' + esc(l.itemId) + '</b> ' + esc(l.qty + ' to ' + l.person + (l.site ? ', ' + l.site : '') + (l.due ? ', due ' + P.dmy(l.due) : '')) + '</li>').join('') + '</ul>' : '') + '<p class="bp-muted">A backup was made before this step.</p>');
    }
  });
})(self);
