/* BALSONS v2027 Expense Portal: the menu, the search and the start of the page. */
(function (root) {
  'use strict';
  const B = root.BALSONS, U = B.ui, W = B.work, S = B.shell, P = B.docs, T = B.site, E = root.BALSONS_EXPENSE;
  S.start({
    portal: 'expense',
    menu: [['', [['Dashboard', 'home', 'home']]],
      ['Every day', [['New expense', 'quick', 'plus'], ['Scan a bill', 'scan', 'camera'], ['All expenses', 'expenses', 'paper'], ['Approval Centre', 'approve', 'check']]],
      ['Money', [['Site fund', 'funds', 'money'], ['Count cash', 'count', 'box'], ['Wallets', 'wallets', 'people'], ['Advances', 'advances', 'clock'], ['Own money', 'own', 'money'], ['Regular payments', 'regular', 'clock']]],
      ['Look and report', [['Bills', 'bills', 'paper'], ['Cost intelligence', 'costs', 'chart'], ['Reports', 'reports', 'print']]],
      ['Set-up and log', [['Limits and budgets', 'limits', 'gear'], ['Activity log', 'log', 'clock'], ['Backup', 'data', 'vault'], ['Admin Portal', 'index.html', 'home'], ['Device check', 'check.html', 'check']], 'gear'], ['', [['Manual & Help/FAQ', 'help', 'ask']]]],
    quick: [['Home', 'home', 'home'], ['Expense', 'quick', 'plus'], ['Scan', 'scan', 'camera'], ['Close day', 'approve', 'check']], parents: { expense: 'expenses', wallet: 'wallets' },
    find: { text: 'Search expense, shop, person, bill', run: t => {
      const has = (...v) => W.matches(t, ...v), b = T.book();
      return b.expenses.filter(e => e.status !== 'Cancelled' && has(e.expenseId, e.shop, e.billNo, e.total, E.linesOf(e).map(l => l.item + ' ' + (l.vehicle || '') + ' ' + (l.note || '')).join(' '))).sort(E.byTime).reverse().slice(0, 9).map(e => ({ title: (T.short(e.expenseId) || 'No number yet') + ', ' + T.contents(e), text: P.dmy(e.date) + (e.shop ? ', ' + e.shop : '') + ', ' + T.rs(E.P(e.total)), open: () => S.run('expense:' + e.recordId) })).concat(
        T.people().filter(w => has(w.name, w.walletId, w.role)).slice(0, 5).map(w => ({ title: w.name, text: 'Wallet, holds ' + T.rs(T.balance(w.id)), open: () => S.run('wallet:' + w.id) })),
        b.moves.filter(m => m.status !== 'Cancelled' && has(m.moveId, m.reference, m.purpose)).slice(0, 5).map(m => ({ title: T.short(m.moveId) || 'No number yet', text: m.kind + ', ' + T.way(m) + ', ' + T.rs(E.P(m.amount)), open: () => S.run(E.isFund(T.wallet(m.from)) || E.isFund(T.wallet(m.to)) ? 'funds' : 'wallet:' + (m.from || m.to)) })),
        b.regular.filter(r => r.status === 'Active' && has(r.item, r.place, r.shop)).slice(0, 3).map(r => ({ title: r.item + ', ' + r.place, text: 'Regular payment', open: () => S.run('regular') })),
        T.REPORTS.filter(r => has(r[1], r[2])).slice(0, 3).map(r => ({ title: r[2], text: 'Report ' + r[1], open: () => S.run('reports:' + r[0]) })));
    } },
    everyDraw: () => {
      const a = T.alerts(), of = (...k) => a.filter(x => k.includes(x.key)), n = l => l.reduce((s, x) => s + (x.count || 1), 0), bad = l => l.some(x => x.level === 'bad'), days = T.openDays().filter(d => d < T.today()).length, ask = T.real().filter(e => T.open(e).length).length;
      S.badge('approve', days + ask, bad(of('days', 'same', 'purchase'))); S.badge('bills', n(of('bill'))); S.badge('advances', n(of('late')), true); S.badge('regular', n(of('due')), bad(of('due'))); S.badge('scan', T.papersWaiting()); S.badge('funds', n(of('books')), true);
    }
  });
})(self);
