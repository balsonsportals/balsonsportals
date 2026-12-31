// ===========================================================================
// PART 6. HR: muster, payroll, contract employees, registrations and the two public pages
// ===========================================================================
Object.assign(RULES, {
  Registrations: { check: checkRegistration_ }, Attendance: { check: checkAttendance_ }, Contract_Muster: { check: checkMuster_ },
  Leaves: { check: checkLeave_, after: afterLeave_ }, Site_Transfers: { check: checkTransfer_, after: afterTransfer_ },
  Daily_Advances: { check: checkDailyAdvance_ }, Pay_Runs: { check: checkPayRun_ }, Pay_Lines: { check: checkPayLine_ },
  Contractors: { check: checkContractor_, after: afterContractor_ }, Work_Orders: { check: checkWorkOrder_ }, Work_Order_Rates: { check: checkTradeRate_ },
  Contract_Bills: { check: checkBill_ }, Bill_Lines: { check: checkBillLine_, after: afterBillLine_ }, Contract_Advances: { check: checkAdvance_ }
});
const IN_ADMIN = ['Submitted', 'Approved'], BILL_OPEN = ['Draft', 'Returned'], BILL_AGREED = ['Approved', 'Part paid', 'Paid'];

/** The device asked for something that only the full HR seat may do. */
function onlyHr_(me) { if (me.seat !== 'hr') refuse_('Only the HR seat can do this.'); }
function codeOf_(b) { const c = String(b.code || ''); if (!/^[\w-]{16,60}$/.test(c)) throw fail_('BAD_INPUT', 'The request has no valid code of its own.'); return c; }
function date_(v, what) { const s = C.clean({ type: 'd' }, v); if (!s || C.problem({ type: 'd', heading: what }, s)) throw fail_('BAD_INPUT', what + ' must be a date.'); return s; }
/** Records as the pages see them, so that the device does not have to wait for its next exchange. */
function shown_(table, recs, me) { const names = readable_(table, me.seat); return recs.map(function (r) { return [table, view_(table, r, me.seat, names)]; }); }
/** The PIN of the seat, asked again before a step that touches the whole workspace. */
function pinAgain_(b, me) {
  const seat = seatRow_(me.seat), tries = tries_(me.seat + '_' + me.deviceId);
  tries.check();
  if (same_(hashPin_(seat.salt, String(b.pin || '')), seat.pinHash)) { tries.clear(); return; }
  tries.wrong();
  audit_(me, 'PIN_WRONG', me.seat, 'Asked again before a large change');
  throw fail_('BAD_SIGN_IN', 'The PIN is not correct. Nothing was changed.');
}

// ---------------------------------------------------------------------------
// Workers
// ---------------------------------------------------------------------------
const CODE_LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
/** Six signs on the card that nobody can work out from the employee ID. Without them the public page shows nothing. */
function cardCode_(recordId) { return hmac_('card|' + recordId, prop_('DEVICE_SECRET')).slice(0, 12).match(/../g).map(function (h) { return CODE_LETTERS[parseInt(h, 16) % 32]; }).join(''); }
const ON_CARD = ['name', 'trade', 'dept', 'site', 'blood', 'phone', 'emergency'];
function workerExtras_(c) {
  serverOnly_(c, ['cardCode', 'regId', 'erasedAt', 'papersUntil']);
  if (c.operation === 'create') { c.data.cardCode = cardCode_(c.code); return; }
  if (!c.rec.cardCode) c.data.cardCode = cardCode_(c.rec.recordId);
  if (c.data.cardReprint === undefined && ON_CARD.some(function (n) { return c.data[n] !== undefined && c.data[n] !== c.rec[n]; })) c.data.cardReprint = true;
}
function checkTransfer_(c) {
  if (c.operation !== 'create') { if (c.operation === 'update') fixed_(c, ['empId', 'from', 'to', 'date']); return; }
  const w = known_('Employees', c.data.empId, 'Worker');
  if (w.status === 'Exited') refuse_(w.name + ' has left.');
  if (c.data.date > C.todayIndia()) refuse_('Record the transfer on the day on which it starts.', 'BAD_INPUT');
  if (Y.same(w.site, c.data.to)) refuse_(w.name + ' is already at ' + w.site + '.', 'BAD_INPUT');
  c.data.from = w.site;
}
function afterTransfer_(c) {
  if (c.operation === 'update') return;
  const w = findRow_('Employees', 'empId', c.rec.empId), to = c.operation === 'cancel' ? c.rec.from : c.rec.to;
  if (w && (c.operation === 'create' || Y.same(w.site, c.rec.to))) effect_(c, 0, 'Employees', w.recordId, function () { return { site: to, cardReprint: true }; });
}
/** How many tools each worker still has. HR gets the number only, not the tools. */
function openTools_() {
  const who = column_('Loans', 'empId'), qty = column_('Loans', 'qty'), back = column_('Loans', 'back'), out = {};
  column_('Loans', 'status').forEach(function (s, i) { const n = C.held({ status: s, qty: qty[i], back: back[i] }); if (n > 0) out[who[i]] = round_((out[who[i]] || 0) + n); });
  return out;
}
/** Photos of up to 12 workers or registrations, for the cards and the ID card. */
function photos_(b, me) {
  const store = b.table === 'Tools';
  if (me.seat !== 'admin' && me.seat !== (store ? 'store' : 'hr')) throw fail_('NOT_ALLOWED', 'Your seat cannot open these photos.');
  const ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 12).map(String), files = {}, out = {};
  if (b.table === 'Registrations' && me.seat !== 'hr') throw fail_('NOT_ALLOWED', 'Your seat cannot open photos.');
  if (b.table === 'Registrations') rows_('Registrations').forEach(function (r) { if (ids.indexOf(r.regId) !== -1 && r.files && r.files.photo) files[r.regId] = r.files.photo.fileId; });
  else rows_('Vault_Documents').forEach(function (d) { if (d.department === (store ? 'store' : 'hr') && d.category === (store ? 'Item photo' : D.WORKER_FILES.photo) && d.status !== 'Cancelled' && ids.indexOf(d.reference) !== -1 && /^image\//.test(d.fileType)) files[d.reference] = d.fileId; });
  Object.keys(files).forEach(function (id) { try { out[id] = dataUrl_(DriveApp.getFileById(files[id]).getBlob()); } catch (err) { /* the file is gone: the card shows no photo */ } });
  return { photos: out };
}
function dataUrl_(blob) { return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes()); }

/** The own folder of a worker or contractor inside the vault folder of the category, and the number that the next file gets. */
function personFolder_(folderKey, reference) {
  if (['monthly', 'daily', 'contract'].indexOf(folderKey) === -1 || !reference) return null;
  const w = /^BHLS-OR-/.test(reference) ? findRow_('Employees', 'empId', reference) : /^CON-/.test(reference) ? findRow_('Contractors', 'contractorId', reference) : null;
  if (!w) return null;
  const home = folder_('hr.' + folderKey), name = (reference + '_' + String(w.name || w.agency).replace(/[^\w -]/g, '').trim().replace(/\s+/g, '_')).slice(0, 100), found = home.getFoldersByName(name);
  if (found.hasNext()) return found.next();
  const older = home.getFolders();                                 // the name was corrected since the folder was made
  while (older.hasNext()) { const f = older.next(); if (f.getName().indexOf(reference + '_') === 0) return f; }
  return home.createFolder(name);
}
/** 01 to 08 as in the vault of the older portal. Any other document gets 09. */
function fileNumber_(category) { const i = Object.keys(D.WORKER_FILES).map(function (k) { return D.WORKER_FILES[k]; }).indexOf(category); return '0' + (i === -1 ? 9 : i + 1); }

// ---------------------------------------------------------------------------
// Attendance and contract muster
// ---------------------------------------------------------------------------
/** Everything that the checks of a day need, read once for one request. */
function markContext_(table) {
  const x = { workers: {}, runs: {}, orders: {}, have: {}, closed: {} };
  rows_('Employees').forEach(function (e) { if (e.status !== 'Cancelled') x.workers[e.empId] = e; });
  if (table === 'Attendance') { rows_('Pay_Runs').forEach(function (r) { x.runs[r.payRunId] = r.status; }); x.totals = {}; rows_('Month_Totals').forEach(function (t) { if (Y.totalled(t)) x.totals[t.month + '|' + t.empId] = true; }); }
  else {
    rows_('Work_Orders').forEach(function (w) { if (w.status !== 'Cancelled') x.orders[w.workOrderId] = w; });
    const order = column_(table, 'workOrderId');
    column_(table, 'period').forEach(function (p, i) { if (p) (x.closed[order[i]] = x.closed[order[i]] || {})[p] = true; });
  }
  return x;
}
/** Refuses a day that may not be marked, and returns what is saved. m: the record as it will be. */
function markOf_(table, m, x) {
  const w = x.workers[m.empId], contract = table === 'Contract_Muster', out = { mark: m.mark || '', otHours: m.otHours === undefined ? '' : m.otHours };
  if (!w) refuse_('Worker ' + text_(m.empId, 60) + ' was not found.', 'BAD_INPUT');
  if (contract !== (w.category === 'Contract')) refuse_(contract ? w.empId + ' is not a contract worker.' : w.empId + ' is a contract worker. Mark the day in the Contract Employees tab.', 'BAD_INPUT');
  if (out.mark && !Y.inService(w, m.date)) refuse_(w.empId + ' was not in service on ' + m.date + '. Check the join and exit dates.', 'BAD_INPUT');
  if (!out.mark) out.otHours = '';
  if (out.otHours && ['A', 'L'].indexOf(out.mark) !== -1) refuse_('A worker who was absent or on leave has no overtime on that day.', 'BAD_INPUT');
  if (!contract) {
    const run = x.runs[m.date.slice(0, 7) + '|' + w.category];
    if (IN_ADMIN.indexOf(run) !== -1) refuse_('The payroll of ' + m.date.slice(0, 7) + ' is ' + (run === 'Approved' ? 'approved and locked' : 'with Admin') + '. The muster of that month cannot be changed.', 'LOCKED_MONTH');
    if (out.mark && x.totals[m.date.slice(0, 7) + '|' + w.empId]) refuse_(w.empId + ' has month totals for ' + m.date.slice(0, 7) + '. Empty them before you mark days.', 'IN_USE');
    if (out.mark && !m.site) out.site = w.site;
    return out;
  }
  out.workOrderId = m.workOrderId || w.workOrderId;
  const o = x.orders[out.workOrderId];
  if (!o) refuse_('Choose a work order for ' + w.empId + ' first.', 'BAD_INPUT');
  if (o.contractorId !== w.contractorId) refuse_('Work order ' + o.number + ' belongs to another contractor than ' + w.empId + '.', 'BAD_INPUT');
  if (out.mark && (o.status === 'Closed' || (o.start && m.date < o.start) || (o.end && m.date > o.end))) refuse_('Work order ' + o.number + ' does not cover ' + m.date + '.', 'BAD_INPUT');
  if (Object.keys(x.closed[o.workOrderId] || {}).some(function (p) { const d = p.split(' to '); return m.date >= d[0] && m.date <= d[1]; })) refuse_(m.date + ' is in a closed period of work order ' + o.number + '. Open the period again to change it.', 'LOCKED_MONTH');
  if (!m.trade) out.trade = w.trade;
  out.manDay = out.mark ? Y.MAN_DAY[out.mark] : '';
  return out;
}
function checkDay_(c, fixed) {
  if (c.operation === 'cancel') refuse_('A day is not cancelled. Clear the mark instead.');
  fixed_(c, fixed, 'The worker, the date and the work order of a day cannot be changed. Clear this mark and make a new one.');
  Object.assign(c.data, markOf_(c.table, next_(c), markContext_(c.table)));
}
function checkAttendance_(c) { checkDay_(c, ['date', 'empId']); }
function checkMuster_(c) { serverOnly_(c, ['manDay', 'period', 'closed']); checkDay_(c, c.rec && c.rec.mark ? ['date', 'empId', 'workOrderId'] : ['date', 'empId']); }

/** Many marks in one step: a whole day, or the empty days of a month. b.onlyEmpty leaves marks alone that were made before. */
function markDays_(b, me) {
  const table = b.table === 'Contract_Muster' ? 'Contract_Muster' : 'Attendance', key = D.TABLES[table].key, code = codeOf_(b), list = Array.isArray(b.marks) ? b.marks : [];
  mayWrite_(table, 'update', me);
  if (!list.length || list.length > 600) throw fail_('BAD_INPUT', 'Send 1 to 600 marks at a time.');
  const x = markContext_(table), have = {}, add = [], change = [], refused = [], seen = {};
  const asked = {}; list.forEach(function (m) { asked[C.clean({ type: 'd' }, (m || {}).date)] = true; });
  rowsWhere_(table, 'date', function (v) { return asked[v]; }).forEach(function (r) { have[r[key]] = r; });
  list.forEach(function (m, i) {
    try {
      const d = { empId: text_(m.empId, 60), date: date_(m.date, 'The date'), mark: text_(m.mark, 4) }, id = d.date + '|' + d.empId, rec = have[id];
      if (seen[id]) return;
      seen[id] = true;
      if (m.otHours !== undefined) d.otHours = C.clean({ type: 'n' }, m.otHours);
      if (rec && rec.mark && b.onlyEmpty) return;
      const full = Object.assign({}, rec || {}, rec && !rec.mark ? { workOrderId: '', trade: '' } : {}, d), data = Object.assign(d, markOf_(table, full, x));
      refuseBad_(C.validate(table, Object.assign({}, rec || {}, data), rec ? ['mark', 'otHours'] : undefined));
      if (rec) change.push({ rec: rec, data: data }); else if (data.mark) add.push({ data: data, code: code + '-' + i });
    } catch (err) { if (!err.code) throw err; refused.push({ empId: text_(m && m.empId, 60), date: text_(m && m.date, 10), error: err.message }); }
  });
  const saved = insertMany_(table, add, me, '', b.at).concat(storeMany_(table, change, code, me, ''));
  if (saved.length) audit_(me, 'MUSTER_MARKED', saved.length + ' days', table.replace(/_/g, ' '), code);
  return { saved: saved.length, refused: refused.slice(0, 50), rows: shown_(table, saved, me) };
}

// ---- Leave
function checkLeave_(c) {
  serverOnly_(c, ['decidedBy']);
  if (c.operation === 'create') { c.data.status = 'Pending'; }
  const l = next_(c), w = known_('Employees', l.empId, 'Worker');
  if (c.operation === 'cancel') { if (c.rec.status === 'Approved') leaveOpen_(l, w); return; }
  if (D.LEAVE_TYPES.indexOf(l.leaveType) === -1) refuse_('Choose the type of leave.', 'BAD_INPUT');
  if (w.category === 'Contract') refuse_('The leave of a contract worker is kept by the contractor.', 'BAD_INPUT');
  if (!l.from || !l.to || l.to < l.from) refuse_('The end date cannot be before the start date.', 'BAD_INPUT');
  const count = Y.dates(l.from, l.to).length;
  if (count > 62) refuse_('Enter at most two months in one request.', 'BAD_INPUT');
  if (typeof l.days !== 'number') l.days = c.data.days = count;
  if (!(l.days > 0) || l.days > count) refuse_('From ' + l.from + ' to ' + l.to + (count === 1 ? ' is ' : ' are ') + C.many(count, 'day') + '. Correct the number of days or the dates.', 'BAD_INPUT');
  if (c.operation === 'create' || ['empId', 'from', 'to'].some(function (n) { return c.data[n] !== undefined; })) {
    const other = live_('Leaves', 'empId', l.empId).filter(function (o) { return o.recordId !== (c.rec || {}).recordId && o.status !== 'Rejected' && o.from <= l.to && o.to >= l.from; })[0];
    if (other) refuse_('These dates are already in request ' + other.leaveId + ' (' + other.status.toLowerCase() + ').', 'IN_USE');
  }
  if (!c.rec) return;
  if (c.rec.status !== 'Pending') refuse_('This request was already ' + c.rec.status.toLowerCase() + '. Cancel it with a reason and enter it again.');
  if (c.data.status === 'Approved' || c.data.status === 'Rejected') c.data.decidedBy = c.me.operator;
  if (c.data.status !== 'Approved') return;
  leaveOpen_(l, w);
  const at = marksOf_(l), worked = Object.keys(at).filter(function (d) { return at[d].mark === 'P' || at[d].mark === 'HD'; }).sort();
  if (worked.length) refuse_(w.name + ' is already marked present on ' + worked.slice(0, 3).join(', ') + '. Correct the muster or the dates first.');
}
function leaveOpen_(l, w) {
  const runs = rows_('Pay_Runs');
  Y.dates(l.from, l.to).map(function (d) { return d.slice(0, 7); }).forEach(function (m) { if (runs.some(function (r) { return r.payRunId === m + '|' + w.category && IN_ADMIN.indexOf(r.status) !== -1; })) refuse_('The payroll of ' + m + ' is already with Admin or locked. The leave cannot change that month.', 'LOCKED_MONTH'); if (totalsOf_(m, l.empId)[l.empId]) refuse_(l.empId + ' has month totals for ' + m + '. Change the paid leave there.', 'IN_USE'); });
}
function marksOf_(l) { const out = {}; rowsWhere_('Attendance', 'empId', function (v) { return v === l.empId; }).forEach(function (a) { if (a.date >= l.from && a.date <= l.to) out[a.date] = a; }); return out; }
/** The status before the cancellation, also when the entry is finished after an interruption. */
function leaveWas_(c) {
  if (c.was) return c.was.status;
  const h = findRow_(D.HISTORY('hr'), 'entryCode', c.code), s = h && h.changes ? h.changes.status : null;
  return Array.isArray(s) ? s[0] : rows_(D.HISTORY('hr')).some(function (x) { return x.table === 'Attendance' && x.reason === 'Leave ' + c.rec.leaveId; }) ? 'Approved' : '';
}
/** Approved leave fills the muster. A weekly off or a holiday inside the leave stays what it is. */
function afterLeave_(c) {
  const l = c.rec, off = c.operation === 'cancel' && leaveWas_(c) === 'Approved';
  if (!off && !(c.operation === 'update' && c.data.status === 'Approved')) return;
  const at = marksOf_(l), word = l.leaveType === 'Leave without pay' ? 'A' : 'L', add = [], change = [];
  const w = findRow_('Employees', 'empId', l.empId);
  Y.dates(l.from, l.to).forEach(function (d) {
    const a = at[d];
    if (off) { if (a && a.mark === word) change.push({ rec: a, data: { mark: '', otHours: '' } }); return; }
    if (!Y.inService(w, d) || (word === 'A' && d > C.todayIndia())) return;
    if (!a) add.push({ data: { date: d, empId: l.empId, mark: word, site: w.site }, code: c.code + '~' + d }); else if (!a.mark || a.mark === 'A') change.push({ rec: a, data: { mark: word, otHours: '' } });
  });
  const why = (off ? 'Cancelled leave ' : 'Leave ') + l.leaveId, recs = insertMany_('Attendance', add, c.me, why, c.at).concat(storeMany_('Attendance', change, c.code, c.me, why));
  recs.forEach(function (r) { c.also.push({ table: 'Attendance', recordId: r.recordId, from: r.version - 1, version: r.version, record: r }); });
}

// ---------------------------------------------------------------------------
// Payroll. HR enters what only HR knows. The figures are worked out here, from the records of the server.
// ---------------------------------------------------------------------------
function runOf_(month, category) { return findRow_('Pay_Runs', 'payRunId', month + '|' + category); }
function openRun_(run) { if (run && IN_ADMIN.indexOf(run.status) !== -1) refuse_('The payroll of ' + run.month + ' is ' + (run.status === 'Approved' ? 'approved and locked' : 'with Admin') + '. It cannot be changed.', 'LOCKED_MONTH'); }
function checkDailyAdvance_(c) {
  if (c.operation === 'cancel') refuse_('Clear the amount instead.');
  fixed_(c, ['month', 'empId', 'day']);
  const a = next_(c), w = known_('Employees', a.empId, 'Worker');
  if (w.category !== 'Daily') refuse_('The D1 to D31 register is for daily wages. Use the advance instalment of the worker.', 'BAD_INPUT');
  if (!/^\d{4}-\d{2}$/.test(a.month) || !(a.day >= 1) || a.day % 1 || a.day > Y.monthLength(a.month)) refuse_('Day ' + a.day + ' does not exist in ' + a.month + '.', 'BAD_INPUT');
  if (a.amount && Y.dayOf(a.month, a.day) > C.todayIndia()) refuse_('An advance cannot be entered for a day that has not come yet.', 'BAD_INPUT');
  openRun_(runOf_(a.month, 'Daily'));
}
function checkPayRun_(c) {
  if (c.operation === 'cancel') refuse_('A pay run is not cancelled. HR can change it until it is submitted.');
  serverOnly_(c, ['workers', 'totalNet', 'held', 'comment', 'approvedBy', 'lockedAt']);
  fixed_(c, ['month', 'category']);
  if (c.data.status !== undefined && c.data.status !== (c.rec ? c.rec.status : 'Draft')) refuse_('Submit the month with the button. Admin approves it.', 'BAD_INPUT');
  if (!c.rec && c.data.month > C.todayIndia().slice(0, 7)) refuse_('That month has not started.', 'BAD_INPUT');
  openRun_(c.rec);
}
/** What HR may enter for one worker in one month: the first opening balance, what was already paid, another deduction, and a hold. */
function checkPayLine_(c) {
  if (c.operation === 'cancel') refuse_('A line leaves the pay run by itself when the worker does not belong in the month.');
  serverOnly_(c, ['earnings', 'deductions', 'net', 'closing', 'payments']);
  fixed_(c, ['payRunId', 'empId']);
  if (c.rec && Array.isArray(c.rec.payments) && c.rec.payments.length) refuse_('A payment is already noted on ' + c.rec.slipNo + '. Its figures stay as they are.');
  const l = next_(c), run = findRow_('Pay_Runs', 'payRunId', l.payRunId), w = known_('Employees', l.empId, 'Worker');
  if (!run) refuse_('The pay run ' + text_(l.payRunId, 40) + ' was not found.', 'BAD_INPUT');
  openRun_(run);
  if (!Y.inRun(w, run.category, run.month)) refuse_(w.empId + ' does not belong in the ' + run.category.toLowerCase() + ' payroll of ' + run.month + '.', 'BAD_INPUT');
  if (!c.rec && rows_('Pay_Lines').some(function (x) { return x.payRunId === l.payRunId && x.empId === l.empId && x.status !== 'Cancelled'; })) refuse_(w.empId + ' already has a line in this month.', 'IN_USE');
  if (c.data.opening !== undefined && c.data.opening !== '' && c.data.opening !== (c.rec || {}).opening) {
    if (run.category !== 'Daily') refuse_('Only daily wages have an opening balance.', 'BAD_INPUT');
    if (lastLine_(l.empId, run)) refuse_('The opening balance comes from the closing balance of the month before.', 'BAD_INPUT');
  }
  if (c.data.status === 'Held') { const why = text_(l.note, 300).replace(/^HR: /, ''); if (why.length < 3) refuse_('Write why this worker is held.', 'BAD_INPUT'); c.data.note = 'HR: ' + why; }
  else if (c.data.status === 'Active') c.data.note = '';
}
/** The newest approved line of this worker before the month of this run. */
function lastLine_(empId, run, lines, runs) {
  const by = {};
  (runs || rows_('Pay_Runs')).forEach(function (r) { if (r.category === run.category && r.status === 'Approved' && r.month < run.month) by[r.payRunId] = r.month; });
  return (lines || rows_('Pay_Lines')).filter(function (l) { return l.empId === empId && l.status !== 'Cancelled' && by[l.payRunId]; }).sort(function (a, b) { return by[a.payRunId] < by[b.payRunId] ? 1 : -1; })[0] || null;
}
/** HR sends the month to Admin, or takes it back before Admin has decided. */
function submitPay_(b, me) {
  onlyHr_(me);
  const month = text_(b.month, 7), category = text_(b.category, 10), code = codeOf_(b), id = month + '|' + category;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || ['Monthly', 'Daily'].indexOf(category) === -1) throw fail_('BAD_INPUT', 'Choose the month and the category.');
  const runs = rows_('Pay_Runs').filter(function (r) { return r.category === category; });
  let run = runs.filter(function (r) { return r.payRunId === id; })[0] || null;
  const answer = function (recs) { return { run: view_('Pay_Runs', run, me.seat, readable_('Pay_Runs', me.seat)), rows: shown_('Pay_Runs', [run], me).concat(shown_('Pay_Lines', recs || [], me)) }; };
  if (b.takeBack) {
    if (!run || run.status !== 'Submitted') refuse_('This month is not waiting for Admin.');
    storeMany_('Pay_Runs', [{ rec: run, data: { status: 'Draft' } }], code, me, 'Taken back by HR');
    audit_(me, 'PAYROLL_TAKEN_BACK', id, '', code);
    return answer();
  }
  if (run && run.status === 'Submitted') return answer();
  openRun_(run);
  if (Y.monthEnd(month) > C.todayIndia()) refuse_('The month ends on ' + Y.monthEnd(month) + '. Submit it on that day or later.', 'BAD_INPUT');
  const chain = category === 'Daily', early = chain && runs.filter(function (r) { return r.month < month && r.status !== 'Approved'; })[0], later = chain && runs.filter(function (r) { return r.month > month && IN_ADMIN.indexOf(r.status) !== -1; })[0];
  if (early) refuse_('First finish ' + early.month + ', which is ' + early.status.toLowerCase() + '. Its closing balances are the start of ' + month + '.');
  if (later) refuse_(later.month + ' is already with Admin or approved.');
  const pfCap = b.pfCap === undefined ? !(run && run.pfCap === false) : b.pfCap !== false, all = rows_('Pay_Lines'), have = {}, rates = rows_('Rate_Table'), marks = rowsWhere_('Attendance', 'date', function (v) { return v.slice(0, 7) === month; }), given = {}, totals = totalsOf_(month);
  all.forEach(function (l) { if (l.payRunId === id && l.status !== 'Cancelled') have[l.empId] = l; });
  rows_('Daily_Advances').forEach(function (a) { if (a.month === month && a.status !== 'Cancelled' && a.amount) (given[a.empId] = given[a.empId] || {})[a.day] = a.amount; });
  const paidLater = {}, settled = function (empId, l) { return (Array.isArray(l.payments) && l.payments.length > 0) || (chain && !!l.recordId && !!paidLater[empId]); };
  all.forEach(function (l) { if (l.status !== 'Cancelled' && l.payRunId.slice(-category.length - 1) === '|' + category && l.payRunId > id && Array.isArray(l.payments) && l.payments.length) paidLater[l.empId] = true; });
  const workers = rows_('Employees').filter(function (w) { return Y.inRun(w, category, month); }), missing = {}, add = [], change = [];
  if (!workers.length) refuse_('No ' + category.toLowerCase() + ' worker belongs in ' + month + '.');
  let total = 0, held = 0;
  workers.forEach(function (w, i) {
    const l = have[w.empId] || {};
    if (settled(w.empId, l)) { total += l.net || 0; delete have[w.empId]; return; }       // the money was paid on these figures
    const before = category === 'Daily' ? lastLine_(w.empId, { category: category, month: month }, all, runs) : null, opening = category !== 'Daily' ? '' : before ? Y.due(before) : l.opening || 0;
    const r = Y[category === 'Daily' ? 'daily' : 'monthly'](w, month, marks, { rates: rates, pfCap: pfCap, advances: given[w.empId], opening: opening || 0, other: l.other || 0, totals: totals[w.empId] });
    r.missing.forEach(function (n) { missing[n] = true; });
    const byHr = l.status === 'Held' && /^HR: /.test(l.note), hrNote = String(l.note || '').split(' | ')[0], why = (byHr ? [hrNote] : []).concat(w.status === 'Hold' ? ['The worker is on hold in the HR list.'] : [], before && before.status === 'Held' ? ['The month ' + before.payRunId.slice(0, 7) + ' is still held.'] : [], r.hold), hold = why.length > 0, paid = l.paid || 0;
    const data = { payRunId: id, empId: w.empId, opening: opening, earnings: { items: r.earnings, gross: r.gross, days: r.days, pfLimit: r.limit || '', basis: r.basis || '', site: w.site || '', trade: w.trade || '' }, deductions: { items: r.deductions, employer: r.employer || '', cut: r.cut, advances: given[w.empId] || '' },
      net: hold ? '' : r.net, paid: paid, closing: hold ? opening : Y.paise((r.net || 0) - paid), other: l.other === undefined ? '' : l.other, status: hold ? 'Held' : 'Active', note: why.join(' | ') };
    if (hold) held++; else total += r.net;
    if (l.recordId) change.push({ rec: l, data: data }); else add.push({ data: data, code: code + '-' + i });
    delete have[w.empId];
  });
  if (Object.keys(missing).length) refuse_('Admin has not confirmed these rates for ' + month + ': ' + Object.keys(missing).join('; ') + '.', 'RATES');
  Object.keys(have).forEach(function (k) { if (settled(k, have[k])) total += have[k].net || 0; else change.push({ rec: have[k], data: { status: 'Cancelled' } }); });
  const lines = insertMany_('Pay_Lines', add, me, '', '').concat(storeMany_('Pay_Lines', change, code, me, 'Month submitted'));
  const sum = { status: 'Submitted', workers: workers.length - held, held: held, totalNet: Y.paise(total), pfCap: pfCap };
  if (run) storeMany_('Pay_Runs', [{ rec: run, data: sum }], code, me, 'Submitted to Admin'); else run = insertMany_('Pay_Runs', [{ data: Object.assign({ month: month, category: category }, sum), code: code }], me, '', '')[0];
  audit_(me, 'PAYROLL_SUBMITTED', id, sum.workers + ' workers, net ' + sum.totalNet + ', ' + held + ' held', code);
  return answer(lines);
}
/** Notes what was paid after the month was locked. The figures of the month stay as they were approved. */
function payWages_(b, me) {
  onlyHr_(me);
  const code = codeOf_(b), run = findRow_('Pay_Runs', 'payRunId', text_(b.payRunId, 40)), day = date_(b.date, 'The payment date'), method = text_(b.method, 40), ref = text_(b.reference, 80), list = Array.isArray(b.lines) ? b.lines : [];
  if (!run || run.status !== 'Approved') refuse_('Payments are noted after Admin has approved the month.');
  if (day > C.todayIndia()) refuse_('The payment date cannot be in the future.', 'BAD_INPUT');
  if (!method) refuse_('Say how it was paid.', 'BAD_INPUT');
  if (run.category === 'Daily' && rows_('Pay_Runs').some(function (r) { return r.category === 'Daily' && r.month > run.month && IN_ADMIN.indexOf(r.status) !== -1; })) refuse_('A later month is already with Admin or approved. Its opening balances hold what was still due.');
  const rows = {}, todo = [];
  rows_('Pay_Lines').forEach(function (l) { if (l.payRunId === run.payRunId && l.status === 'Active') rows[l.slipNo] = l; });
  list.forEach(function (x) {
    const l = rows[x && x.slipNo], amount = C.clean({ type: 'm' }, x && x.amount), old = l && Array.isArray(l.payments) ? l.payments : [];
    if (!l) refuse_('Slip ' + text_(x && x.slipNo, 40) + ' is not in this month, or the worker is held.', 'BAD_INPUT');
    if (old.some(function (p) { return p.code === code; })) return;
    if (typeof amount !== 'number' || !(amount > 0) || amount > Y.due(l) + 0.001) refuse_('For ' + l.empId + ' ' + Y.due(l) + ' is still due. Enter an amount up to that.', 'BAD_INPUT');
    todo.push({ rec: l, data: { payments: old.concat([{ date: day, amount: amount, method: method, reference: ref, by: me.operator, code: code }]) } });
  });
  const done = storeMany_('Pay_Lines', todo, code, me, 'Payment noted');
  if (done.length) audit_(me, 'WAGES_PAID', run.payRunId, done.length + ' workers, ' + method + (ref ? ', ' + ref : ''), code);
  return { rows: shown_('Pay_Lines', done, me) };
}
/** Account numbers for the bank file of an approved month. Only what is still due, and every use is logged. */
function payBank_(b, me) {
  onlyHr_(me);
  const run = findRow_('Pay_Runs', 'payRunId', text_(b.payRunId, 40)), who = {};
  if (!run || run.status !== 'Approved') refuse_('The bank file is made after Admin has approved the month.');
  rows_('Employees').forEach(function (e) { who[e.empId] = e; });
  const list = rows_('Pay_Lines').filter(function (l) { return l.payRunId === run.payRunId && l.status === 'Active' && Y.due(l) > 0; }).map(function (l) { const w = who[l.empId] || {}; return { slipNo: l.slipNo, empId: l.empId, name: w.name || '', bank: w.bank || '', account: w.account || '', ifsc: w.ifsc || '', amount: Y.due(l) }; });
  audit_(me, 'BANK_FILE', run.payRunId, list.length + ' workers');
  return { list: list };
}
/** Admin opens a locked month again, for example to release a held worker. Lines with a payment keep their figures. Daily wages carry their balance from month to month, so there the later month is opened first. */
function reopenRun_(rec) {
  const later = rec.category === 'Daily' && rows_('Pay_Runs').filter(function (r) { return r.category === 'Daily' && r.month > rec.month && IN_ADMIN.indexOf(r.status) !== -1; })[0];
  if (later) refuse_('The closing balances of ' + rec.month + ' are already used in ' + later.month + '. Return or open that month first.');
}

// ---------------------------------------------------------------------------
// Contract employees
// ---------------------------------------------------------------------------
function checkContractor_(c) {
  if (c.operation === 'cancel' || c.data.status === 'Ended') {
    const n = live_('Employees', 'contractorId', c.rec ? c.rec.contractorId : '').filter(function (e) { return e.status === 'Active' || e.status === 'Hold'; }).length, o = live_('Work_Orders', 'contractorId', c.rec ? c.rec.contractorId : '');
    if (c.rec && n) refuse_(c.rec.agency + ' still has ' + C.many(n, 'active worker') + '. Mark ' + (n === 1 ? 'this worker' : 'them') + ' as exited first.');
    if (c.rec && c.operation === 'cancel' && o.length) refuse_(c.rec.agency + ' has work orders. Set the status to Ended instead.');
    if (c.operation === 'cancel') return;
  }
  const x = next_(c), same = rows_('Contractors').filter(function (k) { return k.status !== 'Cancelled' && k.recordId !== (c.rec || {}).recordId && Y.same(k.agency, x.agency); })[0];
  if (same && (c.operation === 'create' || c.data.agency !== undefined)) refuse_(x.agency + ' is already recorded as ' + same.contractorId + '.', 'IN_USE');
  if (c.data.headcountLimit && c.data.headcountLimit % 1) refuse_('The headcount limit is a whole number.', 'BAD_INPUT');
  if (c.operation === 'create' && c.data.agencyDraftId) known_('Agency_Drafts', c.data.agencyDraftId, 'Agency draft');
  if (c.rec) fixed_(c, ['agencyDraftId']);
}
/** An agency that the Gate had added is complete when HR has made the contractor from it. */
function afterContractor_(c) {
  if (c.operation !== 'create' || !c.rec.agencyDraftId) return;
  const d = findRow_('Agency_Drafts', 'agencyDraftId', c.rec.agencyDraftId);
  if (d) effect_(c, 0, 'Agency_Drafts', d.recordId, function (x) { return x.status === 'Sent to HR' ? { status: 'Completed' } : {}; });
}
/** The man-days of one work order. */
function musterOf_(workOrderId) { return rowsWhere_('Contract_Muster', 'workOrderId', function (v) { return v === workOrderId; }); }
function checkWorkOrder_(c) {
  const o = next_(c), id = (c.rec || {}).workOrderId;
  if (c.operation === 'cancel') {
    if (live_('Contract_Bills', 'workOrderId', id).length || musterOf_(id).some(function (m) { return m.mark; })) refuse_(c.rec.number + ' already has man-days or bills. Close it instead.');
    return;
  }
  const con = known_('Contractors', o.contractorId, 'Contractor');
  if (!c.rec && con.status === 'Ended') refuse_(con.agency + ' is marked as ended.');
  if (c.rec) fixed_(c, ['contractorId'], 'A work order stays with its contractor. Make a new one for another contractor.');
  if (rows_('Work_Orders').some(function (x) { return x.status !== 'Cancelled' && x.recordId !== (c.rec || {}).recordId && x.contractorId === o.contractorId && Y.same(x.number, o.number); })) refuse_('Work order ' + o.number + ' of ' + con.agency + ' is already recorded.', 'IN_USE');
}
function checkTradeRate_(c) {
  const r = next_(c), used = !c.rec ? false : musterOf_(c.rec.workOrderId).some(function (m) { return m.closed && Y.same(m.trade, c.rec.trade) && m.date >= c.rec.startDate; });
  if (used) refuse_('This rate already applies to a closed period. Add a new rate with its own start date.');
  if (c.operation === 'cancel') return;
  if (c.rec) fixed_(c, ['workOrderId']);
  known_('Work_Orders', r.workOrderId, 'Work order');
  if (!(r.rate > 0)) refuse_('The rate must be more than 0.', 'BAD_INPUT');
  if (live_('Work_Order_Rates', 'workOrderId', r.workOrderId).some(function (x) { return x.recordId !== (c.rec || {}).recordId && Y.same(x.trade, r.trade) && x.startDate === r.startDate; })) refuse_('A rate of ' + r.trade + ' from ' + r.startDate + ' is already recorded.', 'IN_USE');
}
/** HR closes the man-days of a period, so that they can be signed and billed. */
function closeMuster_(b, me) {
  onlyHr_(me);
  const code = codeOf_(b), o = known_('Work_Orders', text_(b.workOrderId, 40), 'Work order'), from = date_(b.from, 'The first day'), to = date_(b.to, 'The last day'), period = from + ' to ' + to;
  if (to < from) refuse_('The last day cannot be before the first day.', 'BAD_INPUT');
  if (to > C.todayIndia()) refuse_('A period can be closed when its last day has come.', 'BAD_INPUT');
  const all = musterOf_(o.workOrderId), rows = all.filter(function (m) { return m.mark && m.date >= from && m.date <= to; }), mine = rows.filter(function (m) { return m.period === period; }), open = rows.filter(function (m) { return !m.closed; });
  const over = all.filter(function (m) { if (!m.closed || m.period === period) return false; const d = m.period.split(' to '); return d[0] <= to && d[1] >= from; })[0];
  if (over) refuse_('A part of these days is already closed as ' + over.period + '.', 'IN_USE');
  if (!open.length) { if (mine.length) return { period: period, rows: shown_('Contract_Muster', mine, me) }; refuse_('No man-day is marked for ' + o.number + ' from ' + from + ' to ' + to + '.'); }
  const done = storeMany_('Contract_Muster', open.map(function (m) { return { rec: m, data: { closed: true, period: period } }; }), code, me, 'Period closed');
  audit_(me, 'MUSTER_CLOSED', o.workOrderId, period + ', ' + Y.paise(rows.reduce(function (n, m) { return n + (m.manDay || 0); }, 0)) + ' man-days', code);
  return { period: period, rows: shown_('Contract_Muster', done, me) };
}
function reopenMuster_(b, me) {
  onlyHr_(me);
  const code = codeOf_(b), id = text_(b.workOrderId, 40), period = text_(b.period, 40), why = text_(b.reason, 500);
  if (why.length < 3) throw fail_('BAD_INPUT', 'Give a reason for opening the period again.');
  const bill = live_('Contract_Bills', 'workOrderId', id).filter(function (x) { return x.period === period; })[0];
  if (bill) refuse_('Bill ' + bill.billId + ' was made from this period. Cancel that bill first.');
  const done = storeMany_('Contract_Muster', musterOf_(id).filter(function (m) { return m.period === period; }).map(function (m) { return { rec: m, data: { closed: false, period: '' } }; }), code, me, why);
  audit_(me, 'MUSTER_REOPENED', id, period + '. Reason: ' + why, code);
  return { rows: shown_('Contract_Muster', done, me) };
}

// ---- Bills
function openAdvances_(contractorId) { return live_('Contract_Advances', 'contractorId', contractorId).filter(function (a) { return a.status === 'Open' && a.balance > 0; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a._row - b._row; }); }
/** What can still be recovered: the open advances, less what other checked bills will take. */
function recoverable_(contractorId, billId) {
  return Y.paise(openAdvances_(contractorId).reduce(function (n, a) { return n + a.balance; }, 0) - live_('Contract_Bills', 'contractorId', contractorId).filter(function (x) { return x.status === 'Checked' && x.billId !== billId; }).reduce(function (n, x) { return n + (x.recovery || 0); }, 0));
}
/** What the plans of the open advances take from a bill of this amount: never more than is still open, and never more than the bill itself. */
function recoveryFor_(bill, amount) {
  const room = Y.billTotals([{ amount: amount }], Object.assign({}, bill, { recovery: 0 })).net;
  return Math.max(0, Y.paise(Math.min(Y.planned(openAdvances_(bill.contractorId), amount), recoverable_(bill.contractorId, bill.billId || ''), room)));
}
/** Builds a draft bill from a closed period, or an empty one for lump-sum work. */
function makeBill_(b, me) {
  onlyHr_(me);
  const code = codeOf_(b), done = findRow_('Contract_Bills', 'recordId', code), out = function (bill) { return { bill: bill.billId, rows: shown_('Contract_Bills', [bill], me).concat(shown_('Bill_Lines', live_('Bill_Lines', 'billId', bill.billId), me)) }; };
  if (done) return out(done);
  const o = known_('Work_Orders', text_(b.workOrderId, 40), 'Work order'), period = text_(b.period, 60), lump = !!b.lumpSum;
  if (period.length < 4) throw fail_('BAD_INPUT', 'Say which period the bill is for.');
  const twice = live_('Contract_Bills', 'workOrderId', o.workOrderId).filter(function (x) { return x.period === period; })[0];
  if (twice) refuse_('Bill ' + twice.billId + ' was already made for this period. A man-day cannot be billed twice.', 'IN_USE');
  const muster = lump ? [] : musterOf_(o.workOrderId).filter(function (m) { return m.closed && m.period === period; });
  if (!lump && !muster.length) refuse_('Close this period before you make its bill.');
  const r = Y.billLines(muster, live_('Work_Order_Rates', 'workOrderId', o.workOrderId));
  if (r.problems.length) refuse_('The bill cannot be made yet. ' + r.problems.slice(0, 6).join(' '), 'BAD_INPUT');
  const end = (period.match(/(\d{4}-\d{2}-\d{2})$/) || [])[1] || C.todayIndia(), rates = rows_('Rate_Table'), rate = function (k) { const x = Y.rateOn(rates, k, end); return x ? x.value : ''; };
  const data = { workOrderId: o.workOrderId, contractorId: o.contractorId, period: period, gstPercent: o.taxTreatment === 'GST added to the bill' ? rate('gst') : o.taxTreatment ? 0 : '', tdsPercent: rate('tds'), retentionPercent: o.retentionPercent === '' ? 0 : o.retentionPercent, otherDeductions: 0, payments: [] };
  data.recovery = recoveryFor_(data, Y.billTotals(r.lines, data).amount);
  const bill = insertMany_('Contract_Bills', [{ data: Object.assign(data, Y.billTotals(r.lines, data)), code: code }], me, '', '')[0];
  insertMany_('Bill_Lines', r.lines.map(function (l, i) { return { data: Object.assign({ billId: bill.billId }, l), code: code + '-' + i }; }), me, '', '');
  audit_(me, 'BILL_MADE', bill.billId, period + ', ' + bill.manDays + ' man-days, amount ' + bill.amount, code);
  return out(bill);
}
function checkBill_(c) {
  if (c.operation === 'create') refuse_('Make a bill with the button, from a closed period.', 'BAD_INPUT');
  serverOnly_(c, ['manDays', 'amount', 'gst', 'tds', 'retention', 'net', 'contractorId']);
  if (c.operation === 'cancel') { if (BILL_AGREED.indexOf(c.rec.status) !== -1) refuse_(c.rec.billId + ' was approved by Admin and cannot be cancelled.'); return; }
  fixed_(c, ['workOrderId', 'period']);
  const want = c.data.status === undefined ? c.rec.status : c.data.status, x = next_(c);
  if (BILL_AGREED.indexOf(c.rec.status) !== -1) {                  // after approval only payments are added
    if (Object.keys(c.data).some(function (n) { return n !== 'payments' && c.data[n] !== c.rec[n]; })) refuse_(c.rec.billId + ' was approved by Admin. Only payments can be added.');
    addPayments_(c);
    return;
  }
  if (c.data.payments !== undefined && c.data.payments !== '' && JSON.stringify(c.data.payments) !== '[]') refuse_('Payments are noted after Admin has approved the bill.');
  delete c.data.payments;
  const numbers = ['gstPercent', 'tdsPercent', 'retentionPercent', 'recovery', 'otherDeductions'];
  if (c.rec.status === 'Checked' && (want !== 'Draft' || numbers.some(function (n) { return c.data[n] !== undefined && c.data[n] !== c.rec[n]; }))) refuse_(c.rec.billId + ' is with Admin. Take it back to change it.');
  if (['Draft', 'Returned', 'Checked'].indexOf(want) === -1 || (want === 'Returned' && c.rec.status !== 'Returned')) refuse_('Admin approves the bill, and the payments set the status after that.', 'BAD_INPUT');
  const lines = live_('Bill_Lines', 'billId', c.rec.billId);
  Object.assign(c.data, Y.billTotals(lines, x));
  const max = recoverable_(c.rec.contractorId, c.rec.billId);
  if ((x.recovery || 0) > max + 0.001) refuse_('Only ' + Math.max(0, max) + ' of advances is still open. The recovery cannot be more.', 'BAD_INPUT');
  if (want !== 'Checked') return;
  if (!lines.length) refuse_('The bill has no line yet.', 'BAD_INPUT');
  if (typeof x.gstPercent !== 'number' || typeof x.tdsPercent !== 'number') refuse_('Enter the GST % and the tax deducted %, even when they are 0. The rate table has no confirmed rate for them.', 'BAD_INPUT');
  if (c.data.net < 0) refuse_('The deductions are more than the bill.', 'BAD_INPUT');
}
function addPayments_(c) {
  const old = Array.isArray(c.rec.payments) ? c.rec.payments : [], list = Array.isArray(c.data.payments) ? c.data.payments : old;
  if (JSON.stringify(list.slice(0, old.length)) !== JSON.stringify(old)) refuse_('A payment that was noted cannot be changed. Add a correcting entry in the note of the next bill.');
  const add = list.slice(old.length).map(function (p) {
    const amount = C.clean({ type: 'm' }, p && p.amount), day = date_(p && p.date, 'The payment date'), ref = text_(p && p.reference, 80);
    if (typeof amount !== 'number' || !(amount > 0)) refuse_('Enter the amount that was paid.', 'BAD_INPUT');
    if (day > C.todayIndia()) refuse_('The payment date cannot be in the future.', 'BAD_INPUT');
    if (ref.length < 2) refuse_('Enter the bank reference of the payment.', 'BAD_INPUT');
    return { date: day, amount: Y.paise(amount), reference: ref, method: text_(p.method, 40), by: c.me.operator };
  });
  const paid = Y.paise(old.concat(add).reduce(function (n, p) { return n + p.amount; }, 0));
  if (paid > c.rec.net + 0.001) refuse_('Only ' + Y.paise(c.rec.net - old.reduce(function (n, p) { return n + p.amount; }, 0)) + ' of ' + c.rec.billId + ' is still to be paid.', 'BAD_INPUT');
  c.data.payments = old.concat(add);
  if (add.length) c.data.status = paid >= c.rec.net - 0.001 ? 'Paid' : 'Part paid';
}
/** Lines from the muster are fixed. HR can add lines for lump-sum or measured work. */
function checkBillLine_(c) {
  serverOnly_(c, ['manDays', 'rate', 'otHours', 'otRate']);
  const l = next_(c), bill = known_('Contract_Bills', l.billId, 'Bill');
  if (BILL_OPEN.indexOf(bill.status) === -1) refuse_(bill.billId + ' is ' + bill.status.toLowerCase() + '. Its lines cannot be changed.');
  if (c.rec) { fixed_(c, ['billId']); if (typeof c.rec.manDays === 'number') refuse_('This line comes from the closed muster. Open the period again to change it.'); }
  if (c.operation === 'cancel') return;
  if (!l.trade) refuse_('Describe the work of this line.', 'BAD_INPUT');
  if (!(l.amount > 0)) refuse_('Enter the amount of this line.', 'BAD_INPUT');
}
function afterBillLine_(c) {
  const bill = findRow_('Contract_Bills', 'billId', c.rec.billId);
  if (bill) effect_(c, 0, 'Contract_Bills', bill.recordId, function (x) {
    const lines = live_('Bill_Lines', 'billId', x.billId), recovery = (x.recovery || 0) === recoveryFor_(x, x.amount || 0) ? recoveryFor_(x, Y.billTotals(lines, x).amount) : x.recovery;      // an amount that HR typed stays
    return Object.assign({ recovery: recovery }, Y.billTotals(lines, Object.assign({}, x, { recovery: recovery })));
  });
}
function checkAdvance_(c) {
  serverOnly_(c, ['balance']);
  if (c.operation === 'create') {
    const con = known_('Contractors', c.data.contractorId, 'Contractor');
    if (!(c.data.amount > 0)) refuse_('Enter the amount of the advance.', 'BAD_INPUT');
    if (c.data.date > C.todayIndia()) refuse_('The date of the advance cannot be in the future.', 'BAD_INPUT');
    if (con.status === 'Ended') refuse_(con.agency + ' is marked as ended.');
    c.data.status = 'Open'; c.data.balance = c.data.amount;
  } else {
    fixed_(c, ['contractorId']);
    const started = c.rec.balance !== c.rec.amount;
    if (c.operation === 'cancel') { if (started) refuse_('A part of this advance was already recovered.'); return; }
    if (c.data.status !== undefined && c.data.status !== c.rec.status) refuse_('The status follows the recovery from the bills.', 'BAD_INPUT');
    if (c.data.amount !== undefined && c.data.amount !== c.rec.amount) { if (started) refuse_('A part of this advance was already recovered, so its amount is fixed.'); if (!(c.data.amount > 0)) refuse_('Enter the amount of the advance.', 'BAD_INPUT'); c.data.balance = c.data.amount; }
  }
  if (!Y.planOk(next_(c).recoveryPlan)) refuse_('Write the recovery plan as an amount for each bill, for example 5000, or as a percentage, for example 10%.', 'BAD_INPUT');
}
/** Takes the recovery of an approved bill from the open advances, the oldest first. It is finished later if the script stopped in between. */
function recoverAdvances_(bill, code, me) {
  const mark = code + '~', old = rows_(D.HISTORY('hr')).filter(function (h) { return h.table === 'Contract_Advances' && h.entryCode.indexOf(mark) === 0; }), todo = [];
  let left = Y.paise((bill.recovery || 0) - old.reduce(function (n, h) { return n + (h.changes.balance ? h.changes.balance[0] - h.changes.balance[1] : 0); }, 0));
  openAdvances_(bill.contractorId).forEach(function (a) {
    const take = Math.min(left, a.balance);
    if (take <= 0) return;
    left = Y.paise(left - take);
    const rest = Y.paise(a.balance - take);
    todo.push({ rec: a, data: { balance: rest, status: rest > 0 ? 'Open' : 'Recovered' } });
  });
  storeMany_('Contract_Advances', todo, code, me, 'Recovered from ' + bill.billId);
}

// ---------------------------------------------------------------------------
// Registrations. The public form can only send. Nothing that is stored can be read through it.
// ---------------------------------------------------------------------------
const REG_FIELDS = {
  personal: { name: 'name', father: 'father', dob: 'dob', gender: 'gender', blood: 'blood', phone: 'phone', emergency: 'emergency', address: 'address' },
  trade: { trade: 'trade', dept: 'dept', site: 'site', qualification: 'qualification' },
  identity: { aadhaar: 'aadhaar', pan: 'pan', uan: 'uan', esic: 'esic', bank: 'bank', account: 'account', ifsc: 'ifsc' }
};
const REG_NEEDED = ['name', 'father', 'dob', 'phone', 'emergency', 'address', 'trade', 'aadhaar', 'bank', 'account', 'ifsc'];
const REG_FILES = { photo: 1, aadhaar: 1.6, pan: 1.6, bank: 1.6, cert: 1.6, signature: 0.4 };                                                  // megabytes
const REG_LANGUAGES = ['en', 'hi', 'mr', 'or', 'bn', 'gu', 'ta', 'te', 'ml', 'kn'];
/** Counts the use of a public page. Google does not tell the script who is calling, so the count is for everyone together. */
function publicLimit_(name, most, seconds) {
  const cache = CacheService.getScriptCache(), key = 'PUBLIC_' + name + '_' + Math.floor(Date.now() / 1000 / seconds), n = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(n), Math.min(21600, seconds));
  if (n > most) throw fail_('BUSY', 'Too many requests at the moment. Please try again later.');
}
function register_(b) {
  const code = codeOf_(b), before = findRow_('Registrations', 'recordId', code);
  if (before) return { regId: before.regId };
  publicLimit_('register', 60, 3600);
  const bad = {}, data = { personal: {}, trade: {}, identity: {}, files: {} };
  Object.keys(REG_FIELDS).forEach(function (part) {
    const given = b[part] && typeof b[part] === 'object' ? b[part] : {};
    Object.keys(REG_FIELDS[part]).forEach(function (n) {
      const f = D.field('Employees', REG_FIELDS[part][n]), v = C.clean(f, typeof given[n] === 'object' ? '' : given[n]), p = v === '' && REG_NEEDED.indexOf(n) !== -1 ? f.heading + ' is needed.' : C.problem(f, v);
      if (p) bad[n] = p;
      data[part][n] = String(v).slice(0, 500);
    });
  });
  const cert = { certName: C.clean({ type: 's' }, (b.trade || {}).certName).slice(0, 120), certExpiry: C.clean({ type: 'd' }, (b.trade || {}).certExpiry), wanted: ['Monthly', 'Daily', 'Contract'].indexOf((b.trade || {}).wanted) === -1 ? '' : b.trade.wanted, agency: text_((b.trade || {}).agency, 120), workOrder: text_((b.trade || {}).workOrder, 80), supervisor: text_((b.trade || {}).supervisor, 40) };
  if (cert.certExpiry && C.problem({ type: 'd', heading: 'x' }, cert.certExpiry)) bad.certExpiry = 'The expiry date of the certificate must be a date.';
  Object.assign(data.trade, cert);
  if (!bad.dob && (data.personal.dob > Y.addDays(C.todayIndia(), -14 * 365) || data.personal.dob < '1930-01-01')) bad.dob = 'Check the date of birth.';
  if (b.consent !== true || !text_(b.consentVersion, 20)) bad.consent = 'The declaration must be accepted.';
  const files = b.files && typeof b.files === 'object' ? b.files : {};
  ['photo', 'aadhaar', 'bank', 'signature'].forEach(function (k) { if (!files[k]) bad[k] = 'The ' + D.WORKER_FILES[k].toLowerCase() + ' is needed.'; });
  refuseBad_(bad);
  publicLimit_('phone_' + sha256_(data.personal.phone).slice(0, 12), 5, 21600);
  const folder = folder_('hr.pending');                            // the slow part, before the lock, so that the portals are not held up
  Object.keys(REG_FILES).forEach(function (k) {
    if (!files[k]) return;
    const file = saveFile_(folder, fileNumber_(D.WORKER_FILES[k]) + '_' + D.WORKER_FILES[k].replace(/ /g, '_'), files[k], REG_FILES[k] * 1024 * 1024, code);
    data.files[k] = { fileId: file.getId(), type: file.getMimeType(), size: file.getSize() };
  });
  return withLock_(function () {
    const again = findRow_('Registrations', 'recordId', code);
    if (again) return { regId: again.regId };
    const rec = insert_('Registrations', { language: REG_LANGUAGES.indexOf(b.language) === -1 ? 'en' : b.language, personal: data.personal, trade: data.trade, identity: data.identity, files: data.files, consentVersion: text_(b.consentVersion, 20), duplicate: knownAs_(data, '') }, code, PUBLIC_, b.at);
    audit_(PUBLIC_, 'REGISTRATION_RECEIVED', rec.regId, 'Language ' + rec.language, code);
    return { regId: rec.regId };
  });
}
const PUBLIC_ = { seat: 'public', username: '', operator: 'Registration form', deviceId: '' };
/** Is the Aadhaar number or the mobile number already in the HR database? */
function knownAs_(r, own) {
  const out = [], phone = r.personal.phone, aadhaar = r.identity.aadhaar;
  rows_('Employees').forEach(function (e) { if (e.status === 'Cancelled') return; if (aadhaar && e.aadhaar === aadhaar) out.push(e.empId + ' (same Aadhaar' + (e.status === 'Exited' ? ', exited' : '') + ')'); else if (phone && e.phone === phone) out.push(e.empId + ' (same mobile' + (e.status === 'Exited' ? ', exited' : '') + ')'); });
  rows_('Registrations').forEach(function (x) { if (x.recordId === own || x.status !== 'New' || !x.identity) return; if (x.identity.aadhaar === aadhaar) out.push(x.regId + ' (same Aadhaar)'); else if (x.personal.phone === phone) out.push(x.regId + ' (same mobile)'); });
  return out.slice(0, 6).join(', ');
}
function checkRegistration_(c) {
  if (c.operation === 'create') refuse_('A registration comes from the form.', 'BAD_INPUT');
  if (c.operation === 'cancel') { if (c.rec.status === 'Approved') refuse_(c.rec.regId + ' was approved as ' + c.rec.empId + '. Change the employee instead.'); return; }
  if (c.rec.status !== 'New') refuse_(c.rec.regId + ' was already ' + c.rec.status.toLowerCase() + '.');
  const names = Object.keys(c.data);
  if (names.some(function (n) { return n !== 'status' && n !== 'reason'; }) || c.data.status !== 'Rejected') refuse_('Approve or reject the registration in its review window.', 'BAD_INPUT');
  if (text_(c.data.reason, 500).length < 3) refuse_('Give a reason for rejecting this registration.', 'BAD_INPUT');
  c.data.decidedBy = c.me.operator;
}
function regOf_(b) {
  const r = findRow_('Registrations', 'recordId', String(b.recordId || ''));
  if (!r || r.status === 'Cancelled') throw fail_('NOT_FOUND', 'That registration was not found.');
  return r;
}
/** The identity and bank details, the photo and the signature of one registration, for the review window. Each opening is logged. */
function openRegistration_(b, me) {
  onlyHr_(me);
  const r = regOf_(b), files = r.files || {}, out = {};
  ['photo', 'signature'].forEach(function (k) { if (files[k]) try { out[k] = dataUrl_(DriveApp.getFileById(files[k].fileId).getBlob()); } catch (err) { out[k] = ''; } });
  audit_(me, 'REGISTRATION_OPENED', r.regId, 'Identity and bank details');
  return { identity: r.identity, files: Object.keys(files).map(function (k) { return { kind: k, type: files[k].type, size: files[k].size }; }), photo: out.photo || '', signature: out.signature || '', duplicate: r.status === 'New' ? knownAs_(r, r.recordId) : r.duplicate };
}
function openRegistrationFile_(b, me) {
  onlyHr_(me);
  const r = regOf_(b), f = Object.prototype.hasOwnProperty.call(r.files || {}, b.kind) ? r.files[b.kind] : null;
  if (!f) throw fail_('NOT_FOUND', 'That file was not found.');
  const blob = DriveApp.getFileById(f.fileId).getBlob();
  audit_(me, 'HR_FILE_OPENED', r.regId, blob.getName());
  return { name: blob.getName(), type: blob.getContentType(), file: dataUrl_(blob) };
}
/** Makes the employee, the first certificates and the documents of the vault from one registration. If it stops in between, the same request finishes it. */
function approveRegistration_(b, me) {
  onlyHr_(me);
  const code = codeOf_(b), r = regOf_(b), given = b.worker && typeof b.worker === 'object' ? b.worker : {}, recs = [];
  let w = findRow_('Employees', 'recordId', code);
  if (r.status !== 'New' && !(w && r.empId === w.empId)) refuse_(r.regId + ' was already ' + r.status.toLowerCase() + '.');
  if (!w) {
    const data = {}, contract = given.category === 'Contract';
    Object.assign(data, r.personal, { trade: r.trade.trade, dept: r.trade.dept, site: r.trade.site, qualification: r.trade.qualification }, r.identity);
    ['category', 'name', 'trade', 'dept', 'site', 'joinDate', 'contractorId', 'workOrderId', 'basic', 'da', 'hra', 'conveyance', 'allowance', 'tds', 'dailyRate', 'bata', 'otRate', 'advance', 'leaveYear'].forEach(function (n) { if (given[n] !== undefined && given[n] !== '') data[n] = C.clean(D.field('Employees', n), given[n]); });
    if (contract) CONTRACT_BLANK.forEach(function (n) { delete data[n]; }); else { delete data.contractorId; delete data.workOrderId; }
    if (!data.joinDate) data.joinDate = C.todayIndia();
    const c = { table: 'Employees', operation: 'create', rec: null, data: data, code: code, me: me, codes: {}, also: [], key: '' };
    checkEmployee_(c);
    c.data.regId = r.regId;
    w = insert_('Employees', c.data, code, me, b.at);
  }
  recs.push(['Employees', w]);
  [['Police', {}], ['Medical', {}]].concat(r.trade.certName ? [['Trade', { reference: r.trade.certName, expiry: r.trade.certExpiry }]] : []).forEach(function (x) {
    const id = code + '-' + x[0], have = findRow_('Compliance', 'recordId', id);
    recs.push(['Compliance', have || insert_('Compliance', Object.assign({ empId: w.empId, type: x[0], status: 'Pending' }, x[1]), id, me, b.at)]);
  });
  const key = { Monthly: 'monthly', Daily: 'daily', Contract: 'contract' }[w.category], files = r.files || {}, home = personFolder_(key, w.empId);
  Object.keys(files).forEach(function (k) {
    const id = code + '-' + k, have = findRow_('Vault_Documents', 'recordId', id);
    if (have) { recs.push(['Vault_Documents', have]); return; }
    const file = DriveApp.getFileById(files[k].fileId);
    if (home) file.moveTo(home);
    recs.push(['Vault_Documents', insert_('Vault_Documents', { department: 'hr', folder: key, title: D.WORKER_FILES[k] + ' of ' + w.name, category: D.WORKER_FILES[k], reference: w.empId, expiry: k === 'cert' ? r.trade.certExpiry : '', fileId: file.getId(), fileName: text_(file.getName(), 300), fileType: file.getMimeType(), fileSize: file.getSize() }, id, me, b.at)]);
  });
  if (r.status === 'New') {
    storeMany_('Registrations', [{ rec: r, data: { status: 'Approved', empId: w.empId, decidedBy: me.operator } }], code, me, 'Approved');
    audit_(me, 'REGISTRATION_APPROVED', r.regId, 'As ' + w.empId, code);
  }
  recs.push(['Registrations', r]);
  return { empId: w.empId, rows: recs.reduce(function (l, x) { return l.concat(shown_(x[0], [x[1]], me)); }, []) };
}
// The details of a person who was not taken are not kept for ever: HR erases them at once, or the daily job does it after 90 days.
const REG_KEEP_DAYS = 90;
/** An approved registration belongs to a worker, and its files stand in the folder of that worker. */
function mayErase_(r) { return (r.status === 'Rejected' || r.status === 'Cancelled') && !r.empId && !r.erasedAt; }
/** Number, dates, decision and reason stay. Must run inside withLock_. The record is written last, so that an interrupted run can be repeated. */
function eraseDetails_(r, code, me, reason) {
  const pending = folder_('hr.pending').getId(), files = r.files || {}, table = D.HISTORY('hr'), lines = [];
  let n = 0;
  Object.keys(files).forEach(function (k) {
    let file = null;
    try { file = DriveApp.getFileById(files[k].fileId); } catch (err) { return; }          // it is gone already
    const home = file.getParents();
    if (!home.hasNext() || home.next().getId() !== pending) return;                         // it was moved to the folder of a worker
    file.setTrashed(true); n++;
  });
  column_(table, 'recordId').forEach(function (id, i) { if (id === r.recordId) lines.push(rowAt_(table, i + 2)); });
  const old = lines.filter(function (h) {
    let hit = false;
    if (h.table === 'Registrations' && h.changes) ['personal', 'trade', 'identity', 'files'].forEach(function (k) { if (h.changes[k] !== undefined && h.changes[k] !== '(private)') { h.changes[k] = '(private)'; hit = true; } });
    return hit;
  });
  if (old.length) updateRows_(table, old);
  storeMany_('Registrations', [{ rec: r, data: { personal: {}, trade: {}, identity: {}, files: {}, erasedAt: now_() } }], code, me, reason, 'erase');
  audit_(me, 'REGISTRATION_ERASED', r.regId, n + (n === 1 ? ' file' : ' files') + ' moved to the Drive bin', code);
}
function eraseRegistration_(b, me) {
  onlyHr_(me);
  const code = codeOf_(b), r = regOf_(b), reason = text_(b.reason, 500);
  if (!r.erasedAt) {
    if (!mayErase_(r)) refuse_('Only the details of a rejected registration can be erased.');
    if (reason.length < 3) refuse_('Give a reason for erasing these details.', 'BAD_INPUT');
    eraseDetails_(r, code, me, reason);
  }
  return { regId: r.regId, rows: shown_('Registrations', [r], me) };
}
/** Daily job: rejected registrations, and files of forms that never became a registration, after 90 days. One lock for each, so that entries can pass in between. */
function eraseOld_() {
  const before = Date.now() - REG_KEEP_DAYS * 86400000, due = function (r) { return mayErase_(r) && Date.parse(r.updatedAt) < before; };
  let n = 0, loose = 0;
  rows_('Registrations').filter(due).slice(0, 40).forEach(function (x) {
    withLock_(function () { const r = findRow_('Registrations', 'recordId', x.recordId); if (r && due(r)) { eraseDetails_(r, 'erase-' + r.recordId, SYSTEM_, REG_KEEP_DAYS + ' days after the decision'); n++; } });
  });
  const known = {}, it = folder_('hr.pending').getFiles();
  rows_('Registrations').forEach(function (r) { Object.keys(r.files || {}).forEach(function (k) { known[r.files[k].fileId] = true; }); });
  while (it.hasNext() && loose < 100) { const f = it.next(); if (!known[f.getId()] && f.getDateCreated().getTime() < before) { f.setTrashed(true); loose++; } }
  return { detail: n + ' registrations erased, ' + loose + ' loose files moved to the bin' };
}
/** The public check of an ID card. It needs the check code of the card, and answers with four facts only. */
function verify_(b) {
  publicLimit_('verify_minute', 60, 60); publicLimit_('verify', 900, 3600);
  const id = text_(b.id, 40).toUpperCase(), check = text_(b.check, 12).toUpperCase(), w = /^BHLS-OR-[MDC]-\d{3,}$/.test(id) && check.length === 6 ? findRow_('Employees', 'empId', id) : null;
  if (!w || w.status === 'Cancelled' || !w.cardCode || !same_(w.cardCode, check)) return { found: false };
  return { found: true, name: w.name, empId: w.empId, dept: w.dept, status: { Active: 'Valid', Hold: 'On hold', Exited: 'Not valid' }[w.status] || 'Not valid' };
}

// ---------------------------------------------------------------------------
// Backup file, import and Clear All of the HR workspace
// ---------------------------------------------------------------------------
const HR_ORDER = ['Employees', 'Compliance', 'Registrations', 'Attendance', 'Month_Totals', 'Leaves', 'Daily_Advances', 'Pay_Runs', 'Pay_Lines', 'Contractors', 'Work_Orders', 'Work_Order_Rates', 'Contract_Muster', 'Contract_Bills', 'Bill_Lines', 'Contract_Advances', 'Site_Transfers', 'Requisitions'];
/** Every record of HR with full numbers. The file is private, so the PIN is asked and the export is logged. */
function hrExport_(b, me) {
  onlyHr_(me); pinAgain_(b, me);
  const out = {};
  HR_ORDER.forEach(function (t) { const names = D.columns(t).map(function (c) { return c.name; }).filter(function (n) { return n !== 'files'; }); out[t] = rows_(t).map(function (r) { const x = {}; names.forEach(function (n) { if (r[n] !== '') x[n] = r[n]; }); return x; }); });
  audit_(me, 'EXPORT', 'HR backup', HR_ORDER.length + ' tables');
  return { file: { system: 'BALSONS v2027', kind: 'HR backup', environment: ENVIRONMENT, savedAt: now_(), tables: out } };
}
/** A figure that Admin has locked, or money that was paid, is never touched by an import or by Clear All. */
function keptFor_(tables) {
  const runs = {}, bills = {}, orders = {}, firms = {};
  tables('Pay_Runs').forEach(function (r) { if (IN_ADMIN.indexOf(r.status) !== -1) runs[r.payRunId] = true; });
  tables('Contract_Bills').forEach(function (x) { if (BILL_AGREED.indexOf(x.status) !== -1) bills[x.billId] = orders[x.workOrderId] = firms[x.contractorId] = true; });
  tables('Contract_Muster').forEach(function (m) { if (m.closed) orders[m.workOrderId] = true; });
  tables('Work_Orders').forEach(function (o) { if (orders[o.workOrderId]) firms[o.contractorId] = true; });
  tables('Contract_Advances').forEach(function (a) { if (a.balance !== a.amount) firms[a.contractorId] = true; });
  return function (t, r) { return t === 'Work_Orders' || t === 'Work_Order_Rates' ? !!orders[r.workOrderId] : t === 'Contractors' ? !!firms[r.contractorId] : t === 'Pay_Runs' || t === 'Pay_Lines' ? !!runs[r.payRunId] : t === 'Contract_Bills' || t === 'Bill_Lines' ? !!bills[r.billId] : t === 'Contract_Muster' ? !!r.closed : t === 'Contract_Advances' ? r.balance !== r.amount : false; };
}
function clearHr_(b, me) {
  onlyHr_(me);
  if (b.confirm !== 'CLEAR ALL') throw fail_('BAD_INPUT', 'Type CLEAR ALL to confirm.');
  const code = codeOf_(b);
  withLock_(function () { pinAgain_(b, me); const n = live_('Loans', 'status', 'Open').length; if (n) refuse_('Store still has ' + C.many(n, 'tool issue') + ' open to workers. Take the tools back first.', 'HOLD_EXIT'); });
  const backup = dailyBackup();
  return withLock_(function () {
    const kept = keptFor_(rows_), counts = {};
    HR_ORDER.forEach(function (t) {
      const list = rows_(t).filter(function (r) { return r.status !== 'Cancelled' && !kept(t, r); });
      counts[t] = storeMany_(t, list.map(function (r) { return { rec: r, data: { status: 'Cancelled' } }; }), code, me, 'Clear All', 'cancel').length;
    });
    const n = HR_ORDER.reduce(function (s, t) { return s + counts[t]; }, 0);
    audit_(me, 'HR_CLEARED', n + ' records', 'Backup made before: ' + backup.files.join(', '), code);
    return { cleared: n, backup: backup.files };
  });
}
/* What tells two records apart that got the same number in two files with starting records. */
const WHO_ = { Employees: 'name', Contractors: 'agency', Work_Orders: 'number' };
/** Brings back the records of an HR backup file that are missing or cancelled now. A record that is in use now is left as it is. */
function hrImport_(b, me) {
  onlyHr_(me);
  if (b.confirm !== 'IMPORT') throw fail_('BAD_INPUT', 'Type IMPORT to confirm.');
  const code = codeOf_(b), file = b.file || {}, tables = file.tables || {};
  if (file.system !== 'BALSONS v2027' || file.kind !== 'HR backup') throw fail_('BAD_INPUT', 'This is not a backup file of the HR Portal v2027.');
  if (file.environment !== ENVIRONMENT) throw fail_('BAD_INPUT', 'This backup was made in ' + text_(file.environment, 10) + '. It cannot be imported into ' + ENVIRONMENT + '.');
  withLock_(function () { pinAgain_(b, me); });
  const backup = dailyBackup();
  return withLock_(function () {
    const plan = [], kept = keptFor_(rows_);
    HR_ORDER.forEach(function (t) {
      const key = D.TABLES[t].key, byCode = {}, byKey = {}, add = [], change = [];
      rows_(t).forEach(function (r) { byCode[r.recordId] = r; byKey[r[key]] = r; });
      (Array.isArray(tables[t]) ? tables[t] : []).forEach(function (x) {
        if (!x || typeof x !== 'object' || x.status === 'Cancelled' || !/^[\w~|. -]{1,90}$/.test(String(x.recordId)) || !x[key]) return;
        const now = byCode[x.recordId], data = {};
        if (file.opening && (now ? now.status !== 'Cancelled' && WHO_[t] && !Y.same(now[WHO_[t]], x[WHO_[t]]) : byKey[x[key]])) throw fail_('IN_USE', 'The file was not imported. ' + text_(x[key], 60) + ' is in use for another record. A file with starting records needs an HR Portal without records.');
        if (now ? now.status !== 'Cancelled' || now.erasedAt || kept(t, now) || now[key] !== x[key] : byKey[x[key]]) return;
        D.TABLES[t].fields.forEach(function (c) { if (c.name === 'files') return; data[c.name] = C.clean(c, x[c.name]); });
        const bad = C.validate(t, data);
        if (Object.keys(bad).length) throw fail_('BAD_INPUT', 'The file was not imported. ' + text_(x[key], 60) + ': ' + bad[Object.keys(bad)[0]]);
        if (t === 'Employees' && String(data.empId).indexOf(seriesPrefix_('EMP', data)) !== 0) throw fail_('BAD_INPUT', 'The file was not imported. ' + text_(data.empId, 60) + ' does not fit the category ' + data.category + '.');
        if (t === 'Employees' && !data.cardCode) data.cardCode = cardCode_(String(x.recordId));
        if (t === 'Pay_Runs' && IN_ADMIN.indexOf(data.status) !== -1) data.status = 'Draft';
        if (now) change.push({ rec: now, data: data }); else add.push(Object.assign(data, { recordId: String(x.recordId) }));
      });
      plan.push([t, add, change]);
    });
    let n = 0;
    plan.forEach(function (p) {
      const t = p[0], time = now_(), rev = p[1].length ? nextRevs_('hr', p[1].length) : 0;
      p[1].forEach(function (r, i) { Object.assign(r, { version: 1, rev: rev + i, entryCode: code + '~' + r.recordId, createdAt: time, updatedAt: time, seat: me.seat, operator: me.operator }); });
      raiseCounters_(t, p[1].map(function (r) { return { data: r }; }));
      append_(t, p[1]);
      append_(D.HISTORY('hr'), p[1].map(function (r) { return historyLine_(t, r, { status: r.status || 'imported' }, 'create', r.entryCode, me, 'Imported from a file', ''); }));
      n += p[1].length + storeMany_(t, p[2], code, me, 'Imported from a file').length;
    });
    allPapers_(code + '~papers', me);
    audit_(me, 'HR_IMPORTED', n + ' records', 'File of ' + text_(file.savedAt, 30) + '. Backup made before: ' + backup.files.join(', '), code);
    return { imported: n, backup: backup.files };
  });
}
