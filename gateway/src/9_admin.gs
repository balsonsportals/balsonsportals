// ===========================================================================
// PART 9. Admin only: the monthly summary, and the data of one person
// ===========================================================================
/** What happened in one month, with the open points of today. Every figure comes from the records of the departments. */
function monthFigures_(month) {
  const inMonth = function (v) { return String(v).slice(0, 7) === month; }, timeIn = function (v) { return indiaDay_(v).slice(0, 7) === month; }, valid = function (r) { return r.status !== 'Cancelled'; };
  const kept = {}, all = function (t) { return kept[t] || (kept[t] = rows_(t)); };
  const first = month + '-01', last = Y.monthEnd(month), sum = function (list, f) { return Y.paise(list.reduce(function (n, r) { return n + (Number(f(r)) || 0); }, 0)); }, rupees = function (n) { return 'Rs ' + Number(n).toLocaleString('en-IN'); };
  const workers = all('Employees').filter(valid), there = workers.filter(function (w) { return (w.joinDate || indiaDay_(w.createdAt)) <= last && (w.status !== 'Exited' || !w.exitDate || w.exitDate > last); });
  const marks = rowsWhere_('Attendance', 'date', inMonth).filter(valid), muster = rowsWhere_('Contract_Muster', 'date', inMonth).filter(valid), mark = function (list, m) { return list.filter(function (a) { return a.mark === m; }).length; };
  const typed = totalsOf_(month), totals = function (f) { return sum(Object.keys(typed), function (k) { return f(Y.days({ empId: k }, month, [], typed[k])); }); };
  const runs = all('Pay_Runs').filter(function (r) { return r.month === month && valid(r); }), bills = all('Contract_Bills').filter(function (b) { return valid(b) && ((String(b.period).match(/(\d{4}-\d{2})-\d{2}$/) || [])[1] || indiaDay_(b.createdAt).slice(0, 7)) === month; });
  const run = function (category) { const r = runs.filter(function (x) { return x.category === category; })[0]; return r ? r.status + ', ' + (r.workers || 0) + ' workers' + (r.held ? ', ' + r.held + ' held' : '') + (r.totalNet === '' ? '' : ', net ' + rupees(r.totalNet)) : 'Not started'; };
  const inward = rowsWhere_('Material_Inward', 'date', inMonth).filter(valid), outward = rowsWhere_('Material_Outward', 'date', inMonth).filter(valid), challans = all('Challans').filter(valid), made = challans.filter(function (c) { return inMonth(c.date); });
  const open = challans.filter(function (c) { return c.type === 'Returnable' && (c.status === 'Open' || c.status === 'Partially Returned'); }), today = C.todayIndia();
  const loans = all('Loans').filter(valid), out = loans.filter(function (l) { return C.held(l) > 0; }), items = all('Tools').filter(function (t) { return t.status === 'Active'; }), accepted = rowsWhere_('Gate_Acceptance', 'createdAt', timeIn).filter(function (a) { return a.status === 'Accepted'; });
  const dates = C.watchList(all), kinds = {};
  dates.forEach(function (d) { const k = kinds[d.kind] = kinds[d.kind] || [0, 0]; k[d.days < 0 ? 0 : 1]++; });
  const count = function (table) { return rowsWhere_(table, 'timeIn', timeIn).filter(valid).length; };
  const buying = function () {
    const lines = {}; all('Purchase_Order_Lines').filter(valid).forEach(function (l) { (lines[l.orderId] = lines[l.orderId] || []).push(l); });
    const orders = all('Purchase_Orders'), mine = orders.filter(function (o) { return Q.COUNTED.indexOf(o.status) !== -1 && inMonth(Q.spentOn(o)); }), passed = all('Vendor_Bills').filter(function (v) { return Q.PASSED.indexOf(v.status) !== -1; }), inIt = passed.filter(function (v) { return timeIn(v.passedAt); }), paid = all('Vendor_Payments').filter(function (p) { return valid(p) && inMonth(p.date); }), left = passed.filter(function (v) { return Q.owed(v) > 0; }), noted = passed.filter(Q.paidUnnoted);
    return [['Orders approved', mine.length + (mine.length ? ', ' + rupees(sum(mine, function (o) { return Q.orderValue(o, lines[o.orderId] || []); })) + ' with GST' : '')], ['Vendor bills passed', inIt.length + (inIt.length ? ', ' + rupees(sum(inIt, function (v) { return v.passed; })) : '')], ['Payments and advances', paid.length + (paid.length ? ', ' + rupees(sum(paid, Q.paid)) + ' with TDS' : '')],
      ['Orders waiting for Admin today', orders.filter(function (o) { return o.status === 'With Admin'; }).length], ['Orders on the way today', orders.filter(function (o) { return Q.ON_THE_WAY.indexOf(o.status) !== -1; }).length], ['Orders late today', orders.filter(function (o) { return Q.isLate(o, today); }).length], ['Vendor bills left to pay today', left.length + (left.length ? ', ' + rupees(sum(left, Q.payable)) : '')], ['Vendor bills overdue today', left.filter(function (v) { return v.dueDate && v.dueDate < today; }).length], ['Bills paid already, details to add', noted.length + (noted.length ? ', ' + rupees(sum(noted, Q.payable)) : '')]];
  };
  return [
    ['Workforce in the month', [
      ['Workers on ' + last, there.length]].concat(['Monthly', 'Daily', 'Contract'].map(function (c) { return [c + ' workers', there.filter(function (w) { return w.category === c; }).length]; }), [
      ['Joined', workers.filter(function (w) { return w.joinDate >= first && w.joinDate <= last; }).length], ['Left', workers.filter(function (w) { return w.status === 'Exited' && w.exitDate >= first && w.exitDate <= last; }).length],
      ['Days present', mark(marks, 'P') + mark(marks, 'HD') / 2 + totals(function (d) { return d.present; })], ['Days absent', mark(marks, 'A') + mark(marks, 'HD') / 2 + totals(function (d) { return d.absent; })], ['Days on leave', mark(marks, 'L') + totals(function (d) { return d.leave; })], ['Overtime hours', sum(marks, function (a) { return a.otHours; }) + totals(function (d) { return d.overtime; })],
      ['Contract man-days', sum(muster, function (m) { return m.manDay; })], ['Contractor bills', bills.length + (bills.length ? ', net ' + rupees(sum(bills, function (b) { return b.net; })) : '')], ['Monthly payroll', run('Monthly')], ['Daily payroll', run('Daily')]])],
    ['Main Gate in the month', [
      ['Material inward entries', inward.length], ['Material outward entries', outward.length], ['Challans made', made.length], ['Returnable challans made', made.filter(function (c) { return c.type === 'Returnable'; }).length],
      ['Visitors', count('Visitors')], ['Vehicles', count('Vehicles')], ['Worker gate passes', count('Worker_Movements')], ['Returnable challans open today', open.length], ['Returnable challans overdue today', open.filter(function (c) { return c.expectedBack && c.expectedBack < today; }).length]]],
    ['Store', [
      ['Tools issued in the month', loans.filter(function (l) { return timeIn(l.issued); }).length], ['Gate entries accepted in the month', accepted.length], ['Items on the list today', items.length], ['Count not confirmed (TBD)', items.filter(function (t) { return t.qty === C.TBD; }).length],
      ['At or below the reorder level', items.filter(C.lowStock).length], ['Loans open today', out.length], ['Loans overdue today', out.filter(function (l) { return l.due && l.due < today; }).length]]]
    ].concat(purchaseOpen_() || all('Purchase_Orders').length ? [['Purchase in the month', buying()]] : [], [
    ['Dates to watch on ' + today, { heads: ['Kind', 'Expired or overdue', 'Due in 30 days'], rows: Object.keys(kinds).sort().map(function (k) { return [k, kinds[k][0], kinds[k][1]]; }), none: 'No date has passed or comes within 30 days.' }]
  ]);
}
/** Admin reads the summary of a month, or saves it as a PDF in the folder Executive Summaries. */
function monthlySummary_(b, me) {
  const month = text_(b.month, 7), now = C.todayIndia().slice(0, 7);
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month) || month > now) throw fail_('BAD_INPUT', 'Choose a month that has started.');
  const code = b.save ? codeOf_(b) : '', before = code && findRow_('Vault_Documents', 'recordId', code);
  if (before) return { saved: before.documentId };
  const sections = monthFigures_(month), at = indiaTime_(), out = { month: month, madeAt: at, complete: month < now, sections: sections };
  if (!b.save) return out;
  const esc = function (v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }, row = function (tag) { return function (r) { return '<tr>' + r.map(function (x) { return '<' + tag + '>' + esc(x) + '</' + tag + '>'; }).join('') + '</tr>'; }; };
  const title = 'Monthly summary ' + month + (out.complete ? '' : ' (month not finished)');
  const html = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:11pt;color:#0f172a}h1{font-size:17pt;color:#003B47;margin:0}h2{font-size:12pt;margin:16pt 0 4pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #94a3b8;padding:4pt 6pt;text-align:left}th{background:#e2e8f0}</style></head><body><h1>BALSONS ' + esc(title) + '</h1><p>Made on ' + esc(at) + ' India time by ' + esc(me.operator) + '</p>' +
    sections.map(function (s) { const x = s[1], list = Array.isArray(x) ? x : x.rows; return '<h2>' + esc(s[0]) + '</h2>' + (list.length ? '<table>' + (Array.isArray(x) ? '' : row('th')(x.heads)) + list.map(row('td')).join('') + '</table>' : '<p>' + esc(x.none) + '</p>'); }).join('') + '</body></html>';
  const pdf = Utilities.newBlob(html, 'text/html', 'summary.html').getAs('application/pdf');
  pdf.setName('Monthly_Summary_' + month + '_' + at.replace(/[^\d]/g, '').slice(0, 12) + '.pdf');
  return withLock_(function () {
    const saved = keepFile_(folder_('admin.executive').createFile(pdf), { department: 'admin', folder: 'executive', title: title, category: 'Monthly summary', reference: month }, code, me, me);
    return Object.assign(out, { saved: saved.key, rows: shown_('Vault_Documents', [findRow_('Vault_Documents', 'recordId', code)], me) });
  });
}

// ---------------------------------------------------------------------------
// The data of one person: a copy on request, and removal of what no law keeps. For a worker, a visitor or a driver.
// ---------------------------------------------------------------------------
const GONE = 'Erased on request', KEEP_YEARS = 8;
/* What is cleared in the record of the person. "paid" goes too when no pay or muster record of the last 8 financial years needs it. */
const WORKER_PRIVATE = ['phone', 'blood', 'emergency', 'aadhaar', 'bank', 'account', 'ifsc', 'father', 'dob', 'gender', 'address', 'qualification'];
const WORKER_PAID = ['pan', 'uan', 'esic', 'basic', 'da', 'hra', 'conveyance', 'allowance', 'tds', 'dailyRate', 'bata', 'otRate', 'advance', 'otherCut', 'fixedPf', 'fixedPt', 'fixedEsic'];
const PASSER = { Visitors: { name: GONE, company: '', phone: '', vehicle: '', idType: '', idLast: '', photo: '' }, Vehicles: { driver: GONE, phone: '', licence: '' } };
const WORKER_TABLES = [['Registrations', 'empId'], ['Compliance', 'empId'], ['Leaves', 'empId'], ['Site_Transfers', 'empId'], ['Pay_Lines', 'empId'], ['Daily_Advances', 'empId'], ['Attendance', 'empId'], ['Month_Totals', 'empId'], ['Contract_Muster', 'empId'], ['Loans', 'empId'], ['Worker_Movements', 'empId']];
const is_ = function (x) { return function (v) { return v === x; }; };

/** Finds the person by a worker, visitor pass or vehicle entry number. A visitor or driver who gave a mobile number has all visits with that number. */
function person_(b) {
  const id = text_(b.person, 40).toUpperCase(), w = id && findRow_('Employees', 'empId', id);
  if (w) return { id: id, table: 'Employees', recs: [w] };
  const table = /VIS-/.test(id) ? 'Visitors' : /VEH-/.test(id) ? 'Vehicles' : '', r = table && findRow_(table, D.TABLES[table].key, id);
  if (!r) throw fail_('NOT_FOUND', 'No worker, visitor pass or vehicle entry has the number ' + id + '.');
  return { id: id, table: table, recs: r.phone ? rowsWhere_(table, 'phone', is_(r.phone)) : [r] };
}
function personFiles_(p) {
  const key = D.TABLES[p.table].key, ids = {}, dep = p.table === 'Employees' ? 'hr' : 'gate';
  p.recs.forEach(function (r) { ids[r[key]] = true; });
  return ['Vault_Documents', 'Sign_Offs'].map(function (t) { return [t, rowsWhere_(t, 'reference', function (v) { return !!ids[v]; }).filter(function (d) { return d.department === dep; })]; });
}
/** Everything that the system holds about one person, in words. It shows full identity and bank numbers, so the PIN is asked again and the reason is logged. */
function personExport_(b, me) {
  pinAgain_(b, me);
  const reason = text_(b.reason, 500), p = person_(b);
  if (reason.length < 3) refuse_('Write who asked for this copy, and when.', 'BAD_INPUT');
  const sections = [], flat = function (v) { return v && typeof v === 'object' ? Object.keys(v).filter(function (k) { return k !== 'fileId' && v[k] !== ''; }).map(function (k) { return (Array.isArray(v) ? '' : k + ': ') + flat(v[k]); }).join('; ') : v === true ? 'Yes' : v === false ? 'No' : String(v); };
  const add = function (table, recs) {
    if (!recs.length) return;
    const cols = D.TABLES[table].fields.filter(function (c) { return !/fileId|^files$|cardCode/.test(c.name) && recs.some(function (r) { return r[c.name] !== '' && r[c.name] !== undefined; }); }), title = table.replace(/_/g, ' ');
    if (recs.length === 1) sections.push([title, cols.map(function (c) { return [c.heading, flat(recs[0][c.name])]; })]);
    else sections.push([title + ' (' + recs.length + ')', { heads: cols.map(function (c) { return c.heading; }), rows: recs.map(function (r) { return cols.map(function (c) { return flat(r[c.name]); }); }) }]);
  };
  add(p.table, p.recs);
  if (p.table === 'Employees') WORKER_TABLES.forEach(function (t) { add(t[0], rowsWhere_(t[0], t[1], is_(p.id))); });
  personFiles_(p).forEach(function (x) { add(x[0], x[1]); });
  audit_(me, 'PERSON_EXPORTED', p.id, 'Reason: ' + reason);
  return { person: p.id, name: p.recs[0].name || p.recs[0].driver || '', madeAt: indiaTime_(), sections: sections };
}
/** Why the details of this worker cannot go yet. */
function personHold_(w) {
  if (w.status !== 'Exited') return w.name + ' is not marked as Exited. HR does that first.';
  const n = rowsWhere_('Loans', 'empId', is_(w.empId)).filter(function (l) { return C.held(l) > 0; }).length;
  if (n) return 'Store still has ' + C.many(n, 'tool issue') + ' open for ' + w.name + '.';
  if (w.category === 'Contract') return '';
  const runs = {}, months = {};
  rows_('Pay_Runs').forEach(function (r) { if (r.category === w.category && r.status !== 'Cancelled') runs[r.month] = r; });
  const lines = rowsWhere_('Pay_Lines', 'empId', is_(w.empId)).filter(function (l) { return l.status !== 'Cancelled'; }).sort(function (a, b) { return a.payRunId < b.payRunId ? 1 : -1; }), newest = lines[0];
  lines.forEach(function (l) { months[l.payRunId.slice(0, 7)] = true; });
  const worked = rowsWhere_('Attendance', 'empId', is_(w.empId)).filter(function (a) { return a.status !== 'Cancelled' && (a.mark === 'P' || a.mark === 'HD'); }).map(function (a) { return a.date.slice(0, 7); }).concat(rowsWhere_('Month_Totals', 'empId', is_(w.empId)).filter(function (t) { return Y.totalled(t) && t.present > 0; }).map(function (t) { return t.month; })).sort().pop();
  if (worked && !(months[worked] && runs[worked] && runs[worked].status === 'Approved')) return 'The payroll of ' + worked + ' is not approved with ' + w.name + ' in it.';
  const owed = lines.filter(function (l) { return l.status === 'Held' || (Y.due(l) > 0 && (w.category === 'Monthly' || l === newest)); })[0];      // daily wages carry what is due into the next month
  return owed ? 'The slip ' + owed.slipNo + ' is not settled: it is held or not fully paid.' : '';
}
/** Takes old values of these fields out of the change history and the clashing edits of the records. names: the fields, or null for every value. */
function scrubHistory_(db, table, ids, names) {
  const hit = function (k) { return !names || names.indexOf(k) !== -1; };
  [[D.HISTORY(db), 'changes'], [D.CLASHES(db), 'data']].forEach(function (x) {
    updateRows_(x[0], rowsWhere_(x[0], 'recordId', function (v) { return ids[v]; }).filter(function (h) {
      if (h.table !== table || !h[x[1]] || typeof h[x[1]] !== 'object') return false;
      let any = false;
      Object.keys(h[x[1]]).forEach(function (k) { if (hit(k) && h[x[1]][k] !== '(erased)') { h[x[1]][k] = '(erased)'; any = true; } });
      return any;
    }));
  });
}
/** Clears fields in records and in their history. */
function clear_(table, recs, data, code, me, why) {
  const ids = {}, blank = function (r) { const x = {}; Object.keys(data).forEach(function (k) { if (r[k] !== '' && r[k] !== undefined) x[k] = data[k]; }); return x; };
  recs.forEach(function (r) { ids[r.recordId] = true; });
  if (!recs.length) return;
  storeMany_(table, recs.map(function (r) { return { rec: r, data: blank(r) }; }), code, me, why, 'erase');
  scrubHistory_(D.TABLES[table].db, table, ids, Object.keys(data));
}
/** Must run inside the lock. The mark that it is done comes last, so an interrupted run can be repeated. */
function personErase_(b, me) {
  pinAgain_(b, me);
  if (b.confirm !== 'ERASE') throw fail_('BAD_INPUT', 'Type ERASE to confirm.');
  const code = codeOf_(b), reason = text_(b.reason, 500), p = person_(b), worker = p.table === 'Employees', w = p.recs[0], rows = [];
  if (reason.length < 3) refuse_('Write who asked for this, and when.', 'BAD_INPUT');
  if (worker && w.erasedAt) return { person: p.id, done: 'The details of ' + p.id + ' were erased on ' + indiaDay_(w.erasedAt) + '.', rows: [] };
  const hold = worker ? personHold_(w) : p.recs.some(function (r) { return r.status === 'Inside'; }) ? 'This person is still inside. Check out first.' : '';
  if (hold) refuse_(hold, 'HOLD_ERASE');
  const why = 'Erased on request', empty = function (names) { const x = {}; names.forEach(function (n) { x[n] = ''; }); return x; }, seen = function (t, list) { shown_(t, list, me).forEach(function (r) { rows.push(r); }); };
  let files = 0, kept = '';
  const bin = function (id) { try { const f = id && DriveApp.getFileById(id); if (f && !f.isTrashed()) { f.setTrashed(true); files++; } } catch (err) { /* it is gone already */ } };
  personFiles_(p).forEach(function (x) {
    x[1].forEach(function (d) { bin(d.fileId); });
    clear_(x[0], x[1], x[0] === 'Sign_Offs' ? { signer: GONE, signerRole: '', summary: '', fileId: '', status: 'Cancelled' } : { title: GONE, note: '', fileName: '', fileId: '', status: 'Cancelled' }, code, me, why);
    seen(x[0], x[1]);
  });
  if (worker) {
    const from = Number(C.todayIndia().slice(0, 4)) - (C.todayIndia().slice(5) < '04-01' ? 1 : 0) - KEEP_YEARS + '-04', recent = function (t, name) { return rowsWhere_(t, 'empId', is_(p.id)).some(function (r) { return r.status !== 'Cancelled' && String(r[name]).slice(0, 7) >= from; }); };
    const paid = recent('Pay_Lines', 'payRunId') || recent('Daily_Advances', 'month') || recent('Attendance', 'date') || recent('Month_Totals', 'month') || recent('Contract_Muster', 'date'), names = paid ? WORKER_PRIVATE : WORKER_PRIVATE.concat(WORKER_PAID);
    kept = paid ? 'Name, category, dates of work, PAN, UAN, ESIC number and pay stay, because pay and muster records are kept for ' + KEEP_YEARS + ' financial years.' : '';
    rowsWhere_('Registrations', 'empId', is_(p.id)).forEach(function (r) { if (!r.erasedAt) { Object.keys(r.files || {}).forEach(function (k) { bin(r.files[k].fileId); }); eraseDetails_(r, code, me, why); } seen('Registrations', [r]); });
    [['Compliance', ['reference', 'remarks', 'documentId']], ['Leaves', ['reason']]].forEach(function (x) { const list = rowsWhere_(x[0], 'empId', is_(p.id)); clear_(x[0], list, empty(x[1]), code, me, why); seen(x[0], list); });
    const home = folder_('hr.' + { Monthly: 'monthly', Daily: 'daily', Contract: 'contract' }[w.category]).getFolders();
    while (home.hasNext()) { const f = home.next(); if (f.getName().indexOf(p.id + '_') === 0) f.setTrashed(true); }
    clear_('Employees', [w], Object.assign(empty(names), paid ? {} : { name: GONE }), code, me, why);
    storeMany_('Employees', [{ rec: w, data: { erasedAt: now_() } }], code + '-end', me, why, 'erase');
  } else {
    clear_(p.table, p.recs, PASSER[p.table], code, me, why);
  }
  seen(p.table, p.recs);
  audit_(me, 'PERSON_ERASED', p.id, files + (files === 1 ? ' file' : ' files') + ' moved to the Drive bin. Reason: ' + reason, code);
  return { person: p.id, files: files, kept: kept, rows: rows, done: 'The details of ' + p.id + ' are erased. ' + files + (files === 1 ? ' file is' : ' files are') + ' in the Drive bin for 30 days. ' + kept + ' Backups made before today still hold the old details until they are replaced.' };
}
