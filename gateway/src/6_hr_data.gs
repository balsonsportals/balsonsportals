// ===========================================================================
// PART 6b. Backup file, import and Clear All of the HR workspace, and the numbers that start again
// ===========================================================================
const HR_ORDER = ['Employees', 'Compliance', 'Registrations', 'Attendance', 'Leaves', 'Daily_Advances', 'Pay_Runs', 'Pay_Lines', 'Contractors', 'Work_Orders', 'Work_Order_Rates', 'Contract_Muster', 'Contract_Bills', 'Bill_Lines', 'Contract_Advances', 'Site_Transfers', 'Requisitions'];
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
  const toolsBack = function () { const n = live_('Loans', 'status', 'Open').length; if (n) refuse_('Store still has ' + C.many(n, 'tool issue') + ' open to workers. Take the tools back first.', 'HOLD_EXIT'); };
  withLock_(function () { pinAgain_(b, me); toolsBack(); });
  const backup = dailyBackup();
  return withLock_(function () {
    toolsBack();                                                  // Store may have issued one while the backup was made
    const read = {}, all = function (t) { return read[t] || (read[t] = rows_(t)); }, kept = keptFor_(all), x = oldNumbers_(all, kept);
    let n = 0;
    elsewhere_(x.map, code, me);
    HR_ORDER.forEach(function (t) {
      const list = all(t).filter(function (r) { return !kept(t, r); });
      n += list.filter(function (r) { return r.status !== 'Cancelled'; }).length;
      putNumbers_(t, list.map(function (r) { return { rec: r, data: Object.assign({ status: 'Cancelled' }, renamed_(t, r, x.map)) }; }), code, me, 'Clear All', 'cancel');
    });
    workerFolders_(x.map);
    startAgain_(all);
    newList_(x.n);
    setJson_('HR_CLEARS', json_('HR_CLEARS', []).concat([[x.n, Date.now()]]).slice(-50));
    audit_(me, 'HR_CLEARED', n + ' records', 'The numbers of HR start again, the old ones end in -OLD' + x.n + '. Numbers that stay in use: ' + x.held.length + '. Backup made before: ' + backup.files.join(', '), code);
    return { cleared: n, held: x.held.length, backup: backup.files };
  });
}

// ---- Numbers of HR that start again after Clear All
/* The old records stay in the database. Their numbers get the ending -OLD1 (after the second Clear All -OLD2), here and everywhere else where they stand, so that a new worker with the
 * number BHLS-OR-M-001 never gets the Gate entries, the tools or the files of the person who had it before. A number that stands in a kept record (approved pay, an agreed bill, closed man-days)
 * or in the books of Expense is never given to anybody else: it stays, and that series goes on after it. */
const HR_LINKS = { Employees: ['contractorId', 'workOrderId', 'regId'], Compliance: ['empId'], Registrations: ['empId', 'duplicate'], Attendance: ['empId'], Leaves: ['empId'], Daily_Advances: ['empId'], Pay_Lines: ['empId'], Work_Orders: ['contractorId'], Work_Order_Rates: ['workOrderId'],
  Contract_Muster: ['empId', 'workOrderId'], Contract_Bills: ['workOrderId', 'contractorId'], Bill_Lines: ['billId'], Contract_Advances: ['contractorId'], Site_Transfers: ['empId'] };
const LINKS_ELSEWHERE = [['Worker_Movements', 'empId'], ['Loans', 'empId'], ['Vault_Documents', 'reference'], ['Sign_Offs', 'reference']];
function isOld_(v) { return /-OLD\d+$/.test(v); }
function numbered_() { return HR_ORDER.filter(function (t) { return D.TABLES[t].series; }); }
/** What the numbers of a table start with, as a pattern. */
function startOf_(t) { return D.SERIES[D.TABLES[t].series].text.replace('{FY}', '\\d\\d-\\d\\d').replace('{CAT}', '[A-Z]'); }
let HR_FITS_ = null;
function isHrNumber_(v) { if (!HR_FITS_) HR_FITS_ = new RegExp('^(' + numbered_().map(startOf_).join('|') + ')\\d+$'); return typeof v === 'string' && HR_FITS_.test(v); }
/** map: the old number and its new form. held: the workers whose number stays. n: which Clear All this is. A run that Google stopped half way is finished with the same n. */
function oldNumbers_(all, kept) {
  const stays = {}, map = {}, held = {}, tables = numbered_(), keep = function (v) { if (v) stays[v] = true; };
  HR_ORDER.forEach(function (t) { all(t).forEach(function (r) { if (kept(t, r)) [D.TABLES[t].key].concat(HR_LINKS[t] || []).forEach(function (k) { keep(r[k]); }); }); });
  column_('Wallets', 'empId').forEach(keep);
  column_('Expenses', 'lines').forEach(function (l) { (Array.isArray(l) ? l : []).forEach(function (x) { keep(x && x.empId); }); });
  const known = {}; tables.forEach(function (t) { all(t).forEach(function (r) { known[r[D.TABLES[t].key]] = t; }); });
  // A number whose own row was deleted by hand in the sheet can still stand in other records. It gets the ending too, or those records would lead to the next person with that number.
  const stray = function (v) { if (isHrNumber_(v) && !known[v]) known[v] = 'stray'; };
  HR_ORDER.forEach(function (t) { all(t).forEach(function (r) { (HR_LINKS[t] || []).forEach(function (k) { stray(r[k]); }); }); });
  LINKS_ELSEWHERE.forEach(function (x) { column_(x[0], x[1]).forEach(stray); });
  const open = Object.keys(known).filter(function (k) { return !isOld_(k) && !stays[k]; });
  let n = (parseInt(prop_('REV_HR_LIST'), 10) || 0) + 1;
  while (open.some(function (k) { return known[k + '-OLD' + n]; })) n++;
  open.forEach(function (k) { map[k] = k + '-OLD' + n; });
  Object.keys(known).forEach(function (k) { const end = '-OLD' + n; if (k.slice(-end.length) === end) map[k.slice(0, -end.length)] = k; });
  all('Employees').forEach(function (e) { if (stays[e.empId]) held[e.empId] = true; });
  return { n: n, map: map, held: Object.keys(held) };
}
/** The fields of a record that hold one of these numbers, with the other number. A key that is made of the worker number changes with it. */
function renamed_(t, r, map) {
  const def = D.TABLES[t], out = {};
  (HR_LINKS[t] || []).concat(def.series ? def.key : []).forEach(function (k) { if (Object.prototype.hasOwnProperty.call(map, r[k])) out[k] = map[r[k]]; });
  if (def.natural && out.empId) out[def.key] = def.natural.map(function (k) { return out[k] || r[k]; }).join('|');
  return out;
}
/** Writes the new numbers. A row that somebody typed in the sheet by hand has no record, and another field of a row can be empty: neither may stop a Clear All in the middle. */
function putNumbers_(t, list, code, me, reason, operation, quiet) {
  const hand = list.filter(function (x) { return !x.rec.recordId; }).map(function (x) { return Object.assign(x.rec, x.data); });
  if (hand.length) updateRows_(t, hand);
  return storeMany_(t, list.filter(function (x) { return x.rec.recordId; }), code, me, reason, operation, quiet, true);
}
/** The same in the records of the Gate, the Store and the vaults. Only the number changes. Who made the entry, and when, stays. */
function elsewhere_(map, code, me) {
  if (!Object.keys(map).length) return;
  LINKS_ELSEWHERE.forEach(function (x) {
    const list = rowsWhere_(x[0], x[1], function (v) { return Object.prototype.hasOwnProperty.call(map, v); });
    putNumbers_(x[0], list.map(function (r) { const d = {}; d[x[1]] = map[r[x[1]]]; return { rec: r, data: d }; }), code, me, 'The numbers of HR started again', '', true);
  });
}
/** The folder of a worker or contractor in the vault begins with the number. Without this the papers of a new worker would go into the folder of the old one. */
function workerFolders_(map) {
  ['monthly', 'daily', 'contract'].forEach(function (k) {
    const it = folder_('hr.' + k).getFolders(), list = [];
    while (it.hasNext()) list.push(it.next());
    list.forEach(function (f) { const name = f.getName(), id = name.split('_')[0]; if (Object.prototype.hasOwnProperty.call(map, id)) f.setName(map[id] + name.slice(id.length)); });
  });
}
/** Every number series of HR goes on after the highest number that is still in use, or starts at 1. */
function startAgain_(all) {
  const rows = rows_('Counters');
  numbered_().forEach(function (t) {
    const fits = new RegExp('^' + startOf_(t) + '$'), key = D.TABLES[t].key;
    rows.forEach(function (c) {
      if (!fits.test(c.series)) return;
      const next = all(t).reduce(function (n, r) { const v = r[key]; return isOld_(v) || v.indexOf(c.series) !== 0 ? n : Math.max(n, Number(v.slice(c.series.length)) + 1 || 1); }, FIRST_NUMBERS[c.series] || 1);
      if (c.nextNumber !== next) { c.nextNumber = next; updateRow_('Counters', c); }
    });
  });
}
/** Every device learns with the news which list of numbers its workers are from, and writes it on each entry. It is saved together with the change numbers, never before the rows. */
function newList_(n) { setProp_('REV_HR_LIST', n + '|' + now_()); }
/** An entry that was made with the worker list from before a Clear All names a person who may have another number now. e.hr: the list of the device. A page that is older than this rule sends none, then the time counts. */
function freshHr_(data, e) {
  const list = prop_('REV_HR_LIST');
  if (!list || !e || (e.hr !== undefined ? e.hr === list : Date.parse(e.at) >= Date.parse(list.split('|')[1]))) return;
  const old = ['empId', 'contractorId', 'workOrderId', 'reference'].map(function (k) { return data[k]; }).concat((Array.isArray(data.lines) ? data.lines : []).map(function (l) { return l && l.empId; })).filter(isHrNumber_)[0];
  if (old) refuse_('HR has started its numbers again since this device got its list. ' + old + ' can be another person now. Remove this entry, choose the person from the new list and save again.', 'BAD_INPUT');
}
/** After a backup was put back in use: the numbers in the other databases follow the HR database again. made: when the backup was made. */
function numbersAfterRestore_(db, made, me) {
  if (!prop_('REV_HR_LIST') || ['hr', 'gate', 'store', 'admin'].indexOf(db) === -1) return;
  const known = {}, map = {}, n = parseInt(prop_('REV_HR_LIST'), 10), code = 'restore-' + Utilities.getUuid();
  numbered_().forEach(function (t) { column_(t, D.TABLES[t].key).forEach(function (k) { known[k] = true; }); });
  if (db === 'hr') {
    LINKS_ELSEWHERE.forEach(function (x) { column_(x[0], x[1]).forEach(function (v) { const was = String(v).replace(/-OLD\d+$/, ''); if (was !== v && !known[v] && known[was]) map[v] = was; }); });
    numbered_().forEach(function (t) { raiseCounters_(t, rows_(t).filter(function (r) { return !isOld_(r[D.TABLES[t].key]); }).map(function (r) { return { data: r }; })); });
    newList_(n + 1);
  } else {
    // The first Clear All after the backup gave these numbers their ending.
    const later = json_('HR_CLEARS', []).filter(function (c) { return c[1] > made; })[0], end = later && '-OLD' + later[0];
    if (end) Object.keys(known).forEach(function (k) { if (k.slice(-end.length) === end) map[k.slice(0, -end.length)] = k; });
  }
  elsewhere_(map, code, me);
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
    const plan = [], kept = keptFor_(rows_), back = {}, list = parseInt(prop_('REV_HR_LIST'), 10) || 0;
    HR_ORDER.forEach(function (t) {
      const key = D.TABLES[t].key, byCode = {}, byKey = {}, add = [], change = [];
      rows_(t).forEach(function (r) { byCode[r.recordId] = r; byKey[r[key]] = r; });
      (Array.isArray(tables[t]) ? tables[t] : []).forEach(function (x) {
        if (!x || typeof x !== 'object' || x.status === 'Cancelled' || !/^[\w~|. -]{1,90}$/.test(String(x.recordId)) || !x[key]) return;
        const series = !!D.TABLES[t].series, data = {}, cleared = function (r) { return !!r && /-OLD\d+$/.test(r[key]); };
        let now = byCode[x.recordId];
        if (file.opening && cleared(now)) { x.recordId += '~' + list; now = byCode[x.recordId]; }      // starting records after a Clear All are new people, also when the number is the same
        if (file.opening && (now ? WHO_[t] && !Y.same(now[WHO_[t]], x[WHO_[t]]) : byKey[x[key]])) throw fail_('IN_USE', 'The file was not imported. ' + text_(x[key], 60) + ' is in use for another record. A file with starting records needs an HR Portal without records.');
        const again = !file.opening && series && cleared(now) && now[key].replace(/-OLD\d+$/, '') === x[key], other = byKey[x[key]];
        if (series && other && other !== now) throw fail_('IN_USE', 'The file was not imported. ' + text_(x[key], 60) + ' belongs to another record now. To go back to this file, press Clear All first and then import it.');
        if (now ? now.status !== 'Cancelled' || now.erasedAt || kept(t, now) || (now[key] !== x[key] && !again && (series || other)) : other) return;
        D.TABLES[t].fields.forEach(function (c) { if (c.name === 'files') return; data[c.name] = C.clean(c, x[c.name]); });
        const bad = C.validate(t, data);
        if (Object.keys(bad).length) throw fail_('BAD_INPUT', 'The file was not imported. ' + text_(x[key], 60) + ': ' + bad[Object.keys(bad)[0]]);
        if (t === 'Employees' && String(data.empId).indexOf(seriesPrefix_('EMP', data)) !== 0) throw fail_('BAD_INPUT', 'The file was not imported. ' + text_(data.empId, 60) + ' does not fit the category ' + data.category + '.');
        if (t === 'Employees' && !data.cardCode) data.cardCode = cardCode_(String(x.recordId));
        if (t === 'Pay_Runs' && IN_ADMIN.indexOf(data.status) !== -1) data.status = 'Draft';
        if (now) { if (again) back[now[key]] = x[key]; change.push({ rec: now, data: data }); } else add.push(Object.assign(data, { recordId: String(x.recordId) }));
      });
      plan.push([t, add, change]);
    });
    let n = 0;
    plan.forEach(function (p) {
      const t = p[0], time = now_(), rev = p[1].length ? nextRevs_('hr', p[1].length) : 0;
      p[1].forEach(function (r, i) { Object.assign(r, { version: 1, rev: rev + i, entryCode: code + '~' + r.recordId, createdAt: time, updatedAt: time, seat: me.seat, operator: me.operator }); });
      raiseCounters_(t, p[1].map(function (r) { return { data: r }; }).concat(p[2]));
      append_(t, p[1]);
      append_(D.HISTORY('hr'), p[1].map(function (r) { return historyLine_(t, r, { status: r.status || 'imported' }, 'create', r.entryCode, me, 'Imported from a file', ''); }));
      n += p[1].length + storeMany_(t, p[2], code, me, 'Imported from a file').length;
    });
    if (Object.keys(back).length) {                               // the old numbers are in use again, also in the records that the file does not hold
      HR_ORDER.forEach(function (t) { putNumbers_(t, rows_(t).map(function (r) { return { rec: r, data: renamed_(t, r, back) }; }), code + '~back', me, 'Imported from a file'); });
      elsewhere_(back, code, me); workerFolders_(back); newList_(list + 1);
    }
    allPapers_(code + '~papers', me);
    audit_(me, 'HR_IMPORTED', n + ' records', 'File of ' + text_(file.savedAt, 30) + '. Backup made before: ' + backup.files.join(', '), code);
    return { imported: n, backup: backup.files };
  });
}
