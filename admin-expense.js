/* BALSONS v2027 Admin Portal: the main figures of the Expense Portal on the command centre. The entries are written in the Expense Portal. */
(function (root) {
  'use strict';
  const B = root.BALSONS, W = B.work, P = B.docs, M = B.money, C = root.BALSONS_CHECKS, E = root.BALSONS_EXPENSE;
  const rs = p => (p < 0 ? '\u2212' : '') + '\u20b9\u00a0' + Math.round(Math.abs(p) / 100).toLocaleString('en-IN'), today = () => C.todayIndia(), spent = o => E.total(E.spending(M.book(), o));
  const dates = t => String(t).replace(/\d{4}-\d\d-\d\d/g, x => P.dmy(x));
  /** Without a movement or an expense there is nothing to show yet. */
  const open = () => M.once('begun', () => M.book().moves.length + M.book().expenses.length > 0);
  /** What is worth a look: red alerts first. go: the screen of the Expense Portal. */
  const alerts = () => open() ? M.alerts() : [];
  /** The lines for "What needs you": every red alert, at most three, and one line for the rest. */
  function todo() {
    const bad = alerts().filter(a => a.level === 'bad'), rest = alerts().length - Math.min(3, bad.length), out = bad.slice(0, 3).map(a => ['bad', 'Expense', a.title, dates(a.text), 'expense.html#' + a.go, 'Look']);
    if (rest > 0 && out.length) out[out.length - 1][3] += '. ' + rest + (rest === 1 ? ' more point stands' : ' more points stand') + ' in the Expense Portal.'; return out;
  }
  function tiles() {
    const t = today(), m = t.slice(0, 7) + '-01', s = M.sums(), ask = M.once('askAdmin', () => M.book().expenses.filter(e => E.counted(e) && !e.before && !e.reversalOf && !e.reversedBy && E.open(M.book(), e).length).length), days = E.openDays(M.book()).filter(d => d < t).length;
    return [['Available', rs(s.available), 'Fund ' + rs(s.fund) + ', people ' + rs(s.wallets), 'expense.html#funds'], ['Spent today', rs(spent({ from: t, to: t })), 'This month ' + rs(spent({ from: m, to: t })), 'expense.html#costs'], ['Expenses with a question', String(ask), ask ? W.tag('warn', 'To answer') : 'Nothing waits', 'expense.html#approve'], ['Days to close', String(days), days ? W.tag('warn', 'To close') : 'All closed', 'expense.html#approve']];
  }
  B.adminSpend = { open: open, alerts: alerts, todo: todo, tiles: tiles };
})(self);
