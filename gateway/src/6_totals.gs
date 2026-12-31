// ===========================================================================
// PART 6b. Month totals: the muster of a month as totals, for a month that was not marked day by day
// ===========================================================================
Object.assign(RULES, { Month_Totals: { check: checkMonthTotal_ } });
const TOTAL_FIGURES = ['monthDays', 'present', 'weekOff', 'leave', 'otHours'];

/** empId: the totals of a month that count, for all workers or for one. */
function totalsOf_(month, empId) {
  const out = {};
  rowsWhere_('Month_Totals', 'month', function (v) { return v === month; }).forEach(function (t) { if (Y.totalled(t) && (!empId || t.empId === empId)) out[t.empId] = t; });
  return out;
}
/** Everything that the checks of a total need, read once for one request. */
function totalContext_(months) {
  const x = { workers: {}, runs: {}, marked: {} };
  rows_('Employees').forEach(function (e) { if (e.status !== 'Cancelled') x.workers[e.empId] = e; });
  rows_('Pay_Runs').forEach(function (r) { x.runs[r.payRunId] = r; });
  rowsWhere_('Attendance', 'date', function (v) { return months.indexOf(String(v).slice(0, 7)) !== -1; }).forEach(function (a) { if (a.mark && a.status !== 'Cancelled') x.marked[a.date.slice(0, 7) + '|' + a.empId] = true; });
  return x;
}
/** Refuses totals that may not be kept. t: the record as it will be. */
function totalOk_(t, x) {
  const w = x.workers[t.empId], given = TOTAL_FIGURES.slice(1).some(function (n) { return typeof t[n] === 'number'; });
  if (!w) refuse_('Worker ' + text_(t.empId, 60) + ' was not found.', 'BAD_INPUT');
  if (w.category === 'Contract') refuse_(w.empId + ' is a contract worker. Mark the days in the Contract Employees tab.', 'BAD_INPUT');
  openRun_(x.runs[t.month + '|' + w.category]);
  if (!given) return;
  if (t.month > C.todayIndia().slice(0, 7)) refuse_('That month has not started.', 'BAD_INPUT');
  if (typeof t.present !== 'number') refuse_('Enter the days present of ' + w.empId + ', also when they are 0.', 'BAD_INPUT');
  if (!Y.inRun(w, w.category, t.month)) refuse_(w.empId + ' was not in service in ' + t.month + '. Check the join and exit dates.', 'BAD_INPUT');
  if (x.marked[t.month + '|' + w.empId]) refuse_(w.empId + ' already has daily marks in ' + t.month + '. A month has daily marks or totals, not both. Clear the marks first.', 'IN_USE');
}
function checkMonthTotal_(c) {
  if (c.operation === 'cancel') refuse_('Totals are not cancelled. Empty the figures instead.');
  fixed_(c, ['month', 'empId']);
  const t = next_(c); totalOk_(t, totalContext_([t.month]));
}
/** Totals of many workers in one step. An empty figure stays empty and never becomes 0. */
function monthTotals_(b, me) {
  onlyHr_(me);
  const month = text_(b.month, 7), code = codeOf_(b), list = Array.isArray(b.list) ? b.list : [], have = {}, add = [], change = [], refused = [], seen = {};
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw fail_('BAD_INPUT', 'Choose the month.');
  if (!list.length || list.length > 500) throw fail_('BAD_INPUT', 'Send 1 to 500 workers at a time.');
  rowsWhere_('Month_Totals', 'month', function (v) { return v === month; }).forEach(function (t) { have[t.empId] = t; });
  const x = totalContext_([month]);
  list.forEach(function (m, i) {
    const empId = text_(m && m.empId, 60), rec = have[empId];
    if (seen[empId]) return;
    seen[empId] = true;
    try {
      const data = {}; TOTAL_FIGURES.forEach(function (n) { if (m[n] !== undefined) data[n] = C.clean(D.field('Month_Totals', n), m[n]); });
      const full = Object.assign({ month: month, empId: empId, status: 'Active' }, rec || {}, data);
      refuseBad_(C.validate('Month_Totals', full, rec ? TOTAL_FIGURES : undefined)); totalOk_(full, x);
      if (rec) change.push({ rec: rec, data: data }); else if (typeof full.present === 'number') add.push({ data: Object.assign({ month: month, empId: empId }, data), code: code + '-' + i });
    } catch (err) { if (!err.code) throw err; refused.push({ empId: empId, error: err.message }); }
  });
  const saved = insertMany_('Month_Totals', add, me, '', b.at).concat(storeMany_('Month_Totals', change, code, me, ''));
  if (saved.length) audit_(me, 'MONTH_TOTALS_ENTERED', month, saved.length + ' workers', code);
  return { saved: saved.length, refused: refused.slice(0, 50), rows: shown_('Month_Totals', saved, me) };
}
