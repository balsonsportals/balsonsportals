/* ONE TIME ONLY. This file is not part of the gateway and the build never takes it. It is added to the script project as a file of its own, run by hand once, and taken out again.
 *
 * Owner's order of 1 January 2027: every portal starts at number 1 from that day. His choices: orders, bills and payments of Purchase keep their numbers and go on; the trial worker of HR is cancelled.
 *
 * What it does, in one step while nobody else can write, after a backup of every database:
 *  - HR: the same as Clear All. Old records are cancelled and marked -OLD1, every series of HR starts at 1.
 *  - Main Gate, Store and Expense: the papers that exist already stay as they are, their number gets the ending -OLD1, here and everywhere else where it stands, and their series start at 1.
 *  - The numbers that devices of the Gate had put aside for work without internet are not valid any more. On each of these devices "Return the unused numbers" is pressed once afterwards.
 * It changes no list (tools, kits, safety items, vendors, rates, wallets, files) and nothing of Purchase.
 * It stops before the first change when something stands there that was not expected, see RESTART_EXPECTS. */
const RESTART_TABLES = ['Material_Inward', 'Material_Outward', 'Challans', 'Challan_Items', 'Visitors', 'Vehicles', 'Worker_Movements', 'Agency_Drafts',
  'Loans', 'Loan_Returns', 'Tool_Passes', 'Gate_Acceptance', 'Stock_Counts', 'Rentals', 'Money_Moves', 'Advances', 'Expenses', 'Expense_Lines', 'Reimbursements', 'Cash_Counts'];
/* How many records may stand in these tables, counted just before. A table that is not named must be empty. null: no limit, and a device of TEST that still holds an invented entry does not matter. */
const RESTART_EXPECTS = { LIVE: { Challans: 1, Challan_Items: 1, Money_Moves: 1, Employees: 1, Compliance: 4, Registrations: 1 }, TEST: null };

/** Afterwards: the daily check by hand, and the next number of every series. Reads only. */
function restartCheck() {
  const l = checkEverything() + '\nNEXT NUMBERS | ' + rows_('Counters').map(function (c) { return c.series + c.nextNumber; }).join(' | ') + '\nRESERVED NOW | ' + rows_('Number_Blocks').map(function (b) { return b.series + ' ' + b.from + '-' + b.to; }).join(' | ');
  console.log(l); return l;
}
/** Looks and reports only. */
function restartLook() { checkOwner_(); const l = restartPlan_().lines.join('\n'); console.log(l); return l; }
function restartNumbers() {
  checkOwner_();
  const who = { seat: 'system', username: '', operator: 'Google account owner', deviceId: '' }, code = 'restart-' + Utilities.getUuid();
  restartPlan_();                                                  // a wrong state is found before the backup is made
  const backup = dailyBackup();
  const text = withLock_(function () {
    const p = restartPlan_(), out = ['NUMBERS STARTED AGAIN, ' + ENVIRONMENT + ', ' + indiaTime_()];
    // HR, as clearHr_ does it
    const read = {}, all = function (t) { return read[t] || (read[t] = rows_(t)); }, kept = keptFor_(all), x = oldNumbers_(all, kept);
    let n = 0;
    elsewhere_(x.map, code, who);
    HR_ORDER.forEach(function (t) {
      const list = all(t).filter(function (r) { return !kept(t, r); });
      n += list.filter(function (r) { return r.status !== 'Cancelled'; }).length;
      putNumbers_(t, list.map(function (r) { return { rec: r, data: Object.assign({ status: 'Cancelled' }, renamed_(t, r, x.map)) }; }), code, who, 'The numbers start again', 'cancel');
    });
    workerFolders_(x.map); startAgain_(all); newList_(x.n);
    setJson_('HR_CLEARS', json_('HR_CLEARS', []).concat([[x.n, Date.now()]]).slice(-50));
    out.push('HR | ' + n + ' records cancelled | ' + Object.keys(x.map).length + ' numbers marked -OLD' + x.n + ' | ' + x.held.length + ' numbers stay in use');
    // Main Gate, Store and Expense. Every field that holds exactly one of these numbers gets the other number. Free text stays as it was written.
    const swap = function (v) { return typeof v === 'string' ? (Object.prototype.hasOwnProperty.call(p.map, v) ? p.map[v] : v) : Array.isArray(v) ? v.map(swap) : v && typeof v === 'object' ? Object.keys(v).reduce(function (o, k) { o[k] = swap(v[k]); return o; }, {}) : v; };
    let changed = 0;
    if (Object.keys(p.map).length) Object.keys(D.TABLES).filter(function (t) { return D.TABLES[t].key; }).forEach(function (t) {
      const names = D.TABLES[t].fields.filter(function (c) { return c.type === 's' || c.type === 'j'; }).map(function (c) { return c.name; });
      const list = rows_(t).map(function (r) { const d = {}; names.forEach(function (k) { const v = swap(r[k]); if (JSON.stringify(v) !== JSON.stringify(r[k])) d[k] = v; }); return { rec: r, data: d }; }).filter(function (e) { return Object.keys(e.data).length; });
      changed += list.length; putNumbers_(t, list, code, who, 'The numbers start again', '', true);
    });
    out.push('GATE, STORE, EXPENSE | ' + Object.keys(p.map).length + ' numbers marked -OLD' + p.n + ' in ' + changed + ' records');
    // The counters, and the numbers that devices had put aside
    const fits = new RegExp('^(' + RESTART_TABLES.map(startOf_).join('|') + ')$'), today = C.todayIndia(), counters = rows_('Counters').filter(function (c) { return fits.test(c.series) && c.nextNumber !== 1; });
    counters.forEach(function (c) { c.nextNumber = FIRST_NUMBERS[c.series] || 1; updateRow_('Counters', c); });
    const blocks = rows_('Number_Blocks').filter(function (b) { return fits.test(b.series); });
    blocks.forEach(function (b) { b.series += ' before ' + today; updateRow_('Number_Blocks', b); });
    D.SEATS.forEach(function (s) { const l = json_('BLOCKS_' + s, []), l2 = l.filter(function (b) { return !fits.test(b.series); }); if (l.length !== l2.length) setJson_('BLOCKS_' + s, l2); });
    out.push('COUNTERS | ' + counters.length + ' start at 1 | ' + blocks.length + ' reserved blocks ended');
    audit_(who, 'NUMBERS_RESTARTED', 'HR, Main Gate, Store, Expense', 'On the order of the owner. ' + out.slice(1).join('. ') + '. Purchase keeps its numbers. Backup made before: ' + backup.files.join(', '), code);
    return out.join('\n');
  });
  console.log(text);
  return text;
}
/** What would be changed. Throws when something stands in the way. */
function restartPlan_() {
  const want = RESTART_EXPECTS[ENVIRONMENT], lines = ['BEFORE, ' + ENVIRONMENT + ', ' + indiaTime_()], map = {}, known = {}, wrong = [];
  if (live_('Loans', 'status', 'Open').length) wrong.push('Store has tools on loan');
  D.SEATS.forEach(function (s) { const w = json_('SYNC_' + s, null); if (want && w && w.waiting) wrong.push(s + ' has ' + w.waiting + ' entries waiting on a device'); });
  HR_ORDER.concat(RESTART_TABLES).forEach(function (t) {
    const keys = column_(t, D.TABLES[t].key), open = keys.filter(function (k) { return !isOld_(k); });
    keys.forEach(function (k) { known[k] = true; });
    if (RESTART_TABLES.indexOf(t) !== -1) open.forEach(function (k) { map[k] = ''; });
    if (open.length) lines.push(t + ' | ' + open.length);
    if (want && open.length !== (want[t] || 0)) wrong.push(t + ' has ' + open.length + ' records, not ' + (want[t] || 0));
  });
  let n = 1; while (Object.keys(map).some(function (k) { return known[k + '-OLD' + n]; })) n++;
  Object.keys(map).forEach(function (k) { map[k] = k + '-OLD' + n; });
  if (wrong.length) throw new Error('STOPPED. Nothing was changed. ' + wrong.join('; ') + '.');
  return { map: map, n: n, lines: lines };
}
