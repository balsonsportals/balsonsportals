/* BALSONS v2027: the records of the Expense Portal as the calculations read them, worked out once for each change.
 * The Expense Portal and the card in the Admin Portal use it, so both always show the same figures. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, C = root.BALSONS_CHECKS, E = root.BALSONS_EXPENSE;
  let memo = null; X.on('records', () => { memo = null; });
  /** An entry that waits on this device points to its wallet with '@' and a code until the wallet has a number. */
  function book() {
    if (memo) return memo.book;
    const known = {}, list = t => R.list(t).filter(r => !r._refused), wallets = list('Wallets'); wallets.forEach(w => { if (w.walletId) known['@' + w.recordId] = w.walletId; });
    const real = t => { const l = list(t); if (Object.keys(known).length) l.forEach(r => ['from', 'to', 'walletId'].forEach(k => { if (known[r[k]]) r[k] = known[r[k]]; })); return l; }, files = R.unsent().filter(q => q.kind === 'upload' && q.state !== 'refused' && q.info.department === 'expense');
    const b = { wallets: wallets, moves: real('Money_Moves'), advances: list('Advances'), expenses: real('Expenses'), back: real('Reimbursements'), counts: list('Cash_Counts'), closed: list('Closed_Days'), limits: list('Expense_Limits'), regular: list('Regular_Payments'), bills: list('Vendor_Bills'), vendors: list('Vendors'), workers: list('Employees'),
      docs: list('Vault_Documents').filter(d => d.department === 'expense').concat(files.filter(q => q.info.kind !== 'signOff').map(q => ({ recordId: q.code, status: 'Active', department: 'expense', reference: q.info.reference, title: q.info.title, folder: q.info.folder, createdAt: q.at, _waiting: true }))) };
    memo = { book: b, signs: list('Sign_Offs').filter(s => s.department === 'expense' && s.status !== 'Cancelled').map(s => s.reference).concat(files.filter(q => q.info.kind === 'signOff').map(q => q.info.reference)) }; return b;
  }
  const once = (name, make) => { book(); return name in memo ? memo[name] : (memo[name] = make()); };
  B.money = { book: book, once: once, signed: ref => { book(); return memo.signs.includes(ref); }, sums: () => once('sums', () => E.sums(book())), alerts: () => once('alerts', () => E.alerts(book(), C.todayIndia())) };
})(self);
