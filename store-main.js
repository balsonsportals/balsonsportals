/* BALSONS v2027 Store Portal: the menu, the search and the start of the page. */
(function (root) {
  'use strict';
  const B = root.BALSONS, R = B.records, U = B.ui, W = B.work, S = B.shell, T = B.store, live = S.live;
  /** Opens a list with the search already filled in. */
  const look = (view, field, text, show) => { S.run(view); setTimeout(() => { const f = U.$(field); if (!f) return; f.value = text; if (show) U.$(show).value = ''; S.draw(); }, 80); };
  S.start({
    portal: 'store', keep: root.BALSONS_TYPICAL.files(),
    menu: [['', [['Dashboard', 'home', 'home'], ['Catalogue', 'items', 'box'], ['Gate entries', 'gate', 'in']]], ['Issue and return', [['Issue a tool', 'issue', 'out'], ['Crew kits', 'kits', 'wrench'], ['Loans and returns', 'loans', 'sync'], ['Tool passes', 'passes', 'paper']]],
      ['Control', [['Certificates', 'certs', 'shield'], ['Tools at each site', 'sites', 'sites'], ['Stock count', 'count', 'check'], ['Safety items', 'safety', 'bell']]], ['Buying', [['Quotes', 'quotes', 'money'], ['Requests sent', 'rfqs', 'paper'], ['Rent or buy', 'rentals', 'chart'], ['Reorder list', 'reorder', 'cart']]],
      ['Set-up and log', [['Working mode', '!mode', 'gear', 'store'], ['Activity log', 'log', 'clock', 'store'], ['Backup, import and reset', 'data', 'vault', 'store'], ['Admin Portal', 'index.html', 'home', 'admin'], ['Device check', 'check.html', 'check']], 'gear'], ['', [['Manual & Help/FAQ', 'help', 'ask']]]],
    quick: [['Home', 'home', 'home'], ['Items', 'items', 'box'], ['Scan', '!scan', 'qr'], ['Loans', 'loans', 'sync']], parents: { item: 'items' },
    find: { text: 'Search item, loan, pass, quote', run: t => {
      const has = (...v) => W.matches(t, ...v), name = id => (T.item(id) || {}).name || id;
      return T.now().tools.filter(x => x.itemId && has(x.itemId, x.name, x.spec, x.certNo)).map(x => ({ title: x.name, text: x.itemId + ', ' + x.category + ', ' + T.plain(x.qty) + ' ' + x.uom, open: () => S.run('item:' + x.itemId) })).slice(0, 7).concat(
        T.now().loans.filter(l => l.loanId && has(l.loanId, T.nameOf(l.empId))).map(l => ({ title: l.loanId, text: name(l.itemId) + ', ' + T.nameOf(l.empId) + ', ' + l.status, open: () => look('loans', 'l-find', l.loanId, 'l-show') })),
        T.now().passes.filter(p => p.passId && has(p.passId, p.issuedTo)).map(p => ({ title: p.passId, text: name(p.itemId) + ', ' + p.issuedTo + ', ' + p.status, open: () => look('passes', 'p-find', p.passId, 'p-show') })),
        live('Rfqs').filter(r => r.rfqId && has(r.rfqId, r.vendor)).map(r => ({ title: r.rfqId, text: 'Request for quotation, ' + r.lines.length + ' items', open: () => S.run('rfqs') })),
        live('Quotes').filter(q => q.quoteId && has(q.quoteId)).map(q => ({ title: q.quoteId, text: 'Quote for ' + name(q.itemId), open: () => look('quotes', 'q-find', q.itemId) })));
    } },
    scan: T.scanned,
    everyDraw: () => { const c = T.active().map(t => root.BALSONS_CHECKS.certState(t)), dead = c.filter(x => x === 'expired').length; S.badge('gate', T.waiting().length); S.badge('loans', T.overdue().length, true); S.badge('certs', dead || c.filter(x => x === 'soon').length, dead > 0); S.badge('passes', T.now().passes.filter(p => p.status === 'Returned').length); }
  });
})(self);
