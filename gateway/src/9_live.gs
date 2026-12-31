// ===========================================================================
// PART 10. The daily check, a trial of the backups, and the first numbers of a new environment
// ===========================================================================
/** Runs every morning before the digest. A problem stands in System health and in the digest e-mail. The lines hold counts and numbers of records only, never a name or a detail of a person. */
function dailyCheck_() {
  const lines = checkLines_(), bad = lines.filter(function (l) { return l[0] === 'FAIL'; });
  if (bad.length) throw new Error(bad.map(function (l) { return l[1] + ': ' + l[2]; }).join(' | ').slice(0, 900));
  return { detail: lines.length + ' checks passed' };
}
/** The same check by hand, with every line. It reads only. */
function checkEverything() {
  checkOwner_();
  const lines = checkLines_(), bad = lines.filter(function (l) { return l[0] === 'FAIL'; }).length;
  const text = ['BALSONS v2027 CHECK, ' + ENVIRONMENT + ', gateway ' + D.VERSION + ', ' + indiaTime_()].concat(lines.map(function (l) { return l.join(' | '); }), bad ? 'RESULT: ' + bad + ' LINE(S) NEED A LOOK' : 'RESULT: EVERY LINE PASSED').join('\n');
  console.log(text);
  return text;
}
const FEW_ = function (list) { return list.slice(0, 5).join(', ') + (list.length > 5 ? ' and ' + (list.length - 5) + ' more' : ''); };
function checkLines_() {
  const out = [], kept = {}, HOUR = 3600000;
  const line = function (label, fn) { try { const r = fn(); out.push([r[0] ? 'PASS' : 'FAIL', label, r[1]]); } catch (err) { out.push(['FAIL', label, err.message]); } };
  const col = function (t, name) { const k = t + '.' + name; return kept[k] || (kept[k] = column_(t, name)); };
  const tables = Object.keys(D.TABLES).filter(function (t) { return D.TABLES[t].key; });
  line('Seats', function () {
    const s = rows_('Seats'), names = s.map(function (x) { return x.seat; }), twice = names.filter(function (n, i) { return names.indexOf(n) !== i || D.SEATS.indexOf(n) === -1; });
    const first = s.filter(function (x) { return x.mustChange; }).map(function (x) { return x.seat; });
    return [!twice.length, s.length + ' of ' + D.SEATS.length + ' made' + (first.length ? '. Still with the first PIN of Admin: ' + first.join(', ') : '') + (twice.length ? '. Not expected: ' + twice.join(', ') : '')];
  });
  if (!IS_TEST) line('No sample or test record', function () {
    const found = [];
    tables.forEach(function (t) { const keys = col(t, D.TABLES[t].key); col(t, 'recordId').forEach(function (id, i) { if (/^sample-/.test(id) || /^SAMPLE/.test(keys[i])) found.push(keys[i]); }); });
    col('Rate_Table', 'source').forEach(function (s, i) { if (/TEST ONLY/.test(s)) found.push(col('Rate_Table', 'rateId')[i]); });
    return [!found.length, found.length ? 'found ' + FEW_(found) : 'none found'];
  });
  line('Every number used once', function () {
    const twice = [];
    let n = 0;
    tables.forEach(function (t) {
      [D.TABLES[t].key, 'recordId'].forEach(function (name) { const seen = {}; col(t, name).forEach(function (k) { if (seen['k' + k]) twice.push(k || t + ' without a number'); seen['k' + k] = true; }); });
      n += col(t, 'recordId').length;
    });
    return [!twice.length, twice.length ? 'used twice: ' + FEW_(twice) : n + ' records'];
  });
  line('Next numbers are free', function () {
    const next = {}, late = [];
    rows_('Counters').forEach(function (r) { next[r.series] = r.nextNumber; });
    tables.forEach(function (t) {
      const code = D.TABLES[t].series, most = {};
      if (!code || code === 'ITEM') return;
      col(t, D.TABLES[t].key).forEach(function (k) { const m = /-OLD\d+$/.test(k) ? null : String(k).match(/^(.*?)(\d+)$/); if (m) most[m[1]] = Math.max(most[m[1]] || 0, Number(m[2])); });
      Object.keys(most).forEach(function (p) { if (!(next[p] > most[p])) late.push(p + most[p]); });
    });
    return [!late.length, late.length ? 'the counter stands behind ' + FEW_(late) : Object.keys(next).length + ' series'];
  });
  line('Every link leads to a record', function () {
    const lost = [], known = {};
    let n = 0;
    tables.forEach(function (t) {
      D.TABLES[t].fields.filter(function (c) { return c.link; }).forEach(function (c) {
        const state = D.field(t, 'status') ? col(t, 'status') : [];
        [c.link, c.or].filter(Boolean).forEach(function (to) { if (!known[to]) { known[to] = {}; col(to, D.TABLES[to].key).forEach(function (k) { known[to][k] = true; }); } });
        col(t, c.name).forEach(function (v, i) { if (v === '' || state[i] === 'Cancelled') return; n++; if (!known[c.link][v] && !(c.or && known[c.or][v])) lost.push(col(t, D.TABLES[t].key)[i] + ' to ' + v); });
      });
    });
    return [!lost.length, lost.length ? 'not found: ' + FEW_(lost) : n + ' links'];
  });
  line('Stock', function () {
    const status = col('Tools', 'status'), code = col('Tools', 'itemId'), qty = col('Tools', 'qty'), on = qty.filter(function (q, i) { return status[i] === 'Active'; }), counted = on.filter(function (q) { return q !== C.TBD; });
    const low = code.filter(function (x, i) { return status[i] !== 'Cancelled' && qty[i] !== C.TBD && !(qty[i] >= 0); });
    return [!low.length, low.length ? 'below 0 or empty: ' + FEW_(low) : on.length + ' items, ' + round_(counted.reduce(function (s, q) { return s + q; }, 0)) + ' counted units, ' + (on.length - counted.length) + ' TBD'];
  });
  line('Expense', expenseCheck_);
  line('Audit log', function () {
    const total = Math.max(0, sheet_('Audit_Log').getLastRow() - 1), r = checkAudit_({ from: Math.max(1, total - 9999) });
    return [r.intact, r.intact ? total + ' rows, the last ' + Math.min(total, 10000) + ' are complete' : 'row ' + r.brokenAt + ' was changed or is missing'];
  });
  line('Backup', function () {
    const old = D.DATABASES.filter(function (db) { const f = backupsOf_(db)[0]; return !f || Date.now() - f.getDateCreated().getTime() > 30 * HOUR; });
    const newest = backupsOf_('admin')[0];
    return [!old.length, old.length ? 'no copy from the last 30 hours of ' + old.map(function (d) { return DB_NAME[d]; }).join(', ') : newest.getName().replace('Backup_Admin_', 'the last ' + D.DATABASES.length + ' copies are of ')];
  });
  line('Records as the portals wrote them', sheetsAgree_);
  line('Typing in Google Sheets', sheetsState_);
  line('Waiting entries', function () {
    const on = [], late = [];
    D.SEATS.forEach(function (d) { const s = json_('SYNC_' + d, null); if (!s || !s.waiting) return; on.push(d + ' ' + s.waiting); if (Date.now() - s.at > 24 * HOUR) late.push(d + ' has ' + s.waiting + ', last contact ' + Utilities.formatDate(new Date(s.at), ZONE, 'yyyy-MM-dd HH:mm')); });
    return [!late.length, late.length ? late.join(', ') : on.length ? 'on their way: ' + on.join(', ') : 'none'];
  });
  line('Folders private', function () { checkPrivate_(folder_('root')); return [true, 'not shared with anyone']; });
  line('Storage', function () { const used = DriveApp.getStorageUsed(), limit = DriveApp.getStorageLimit(), p = limit > 0 ? Math.round(used / limit * 100) : 0; return [p < 80, p + '% used']; });
  return out;
}

/** Proves that the newest backup of each database can be opened and is complete. It opens copies and throws them away. Nothing in use is touched. */
function tryBackups() {
  checkOwner_();
  let good = true;
  const lines = D.DATABASES.map(function (db) {
    const backup = backupsOf_(db)[0];
    if (!backup) { good = false; return 'FAIL | ' + DB_NAME[db] + ' | there is no backup yet'; }
    const copy = backup.makeCopy('Trial of ' + backup.getName(), folder_('databases'));
    try {
      const x = compareBackup_(db, backup, SpreadsheetApp.openById(copy.getId()));
      if (!x.good) good = false;
      return (x.good ? 'PASS' : 'FAIL') + ' | ' + backup.getName() + ' | ' + (x.good ? x.lines.length + ' tables, ' + x.rows + ' rows, all as noted when it was made' : x.lines.filter(function (l) { return l.indexOf('FAIL') === 0; }).join('; '));
    } finally { copy.setTrashed(true); }
  });
  const text = ['TRIAL OF THE BACKUPS, ' + ENVIRONMENT + ', ' + indiaTime_()].concat(lines, good ? 'RESULT: EVERY BACKUP CAN BE USED' : 'RESULT: LOOK AT THE LINES WITH FAIL').join('\n');
  console.log(text);
  return text;
}
/** Compares every table of an opened copy with the counts noted when the backup was made. */
function compareBackup_(db, backup, book) {
  const noted = JSON.parse(backup.getDescription() || '{}'), out = { good: true, rows: 0, lines: [] };
  tablesOf_(db).forEach(function (t) {
    const sh = book.getSheetByName(t), n = sh ? sh.getLastRow() - 1 : -1, ok = !!noted.counts && n === noted.counts[t];
    if (!ok) out.good = false; else out.rows += n;
    out.lines.push((ok ? 'PASS' : 'FAIL') + ' | ' + t + ' | in the backup ' + (noted.counts ? noted.counts[t] : '?') + ', restored ' + n);
  });
  return out;
}

/** Which backup is put back. In LIVE the owner must have named the file and typed the words of the day, both in the script properties. The words work once. */
function chosenBackup_(db) {
  const name = prop_('RESTORE_FILE'), list = backupsOf_(db);
  if (!IS_TEST) {
    const words = 'RESTORE LIVE ' + db.toUpperCase() + ' ' + C.todayIndia(), typed = prop_('RESTORE_WORDS').trim();
    delProp_('RESTORE_WORDS');
    if (!prop_('RESTORE_DB') || !name || typed !== words) throw new Error('STOPPED. Nothing was changed. This puts an older copy over the LIVE records of ' + DB_NAME[db] + ', and every entry made after that copy is gone from the list. To do it, set three script properties: RESTORE_DB = admin, hr, gate, store or expense. RESTORE_FILE = the name of the backup. RESTORE_WORDS = ' + words);
  }
  const hit = name ? list.filter(function (f) { return f.getName() === name; })[0] : list[0];
  if (!hit) throw new Error(name ? 'There is no backup of the ' + DB_NAME[db] + ' database with the name ' + name + '.' : 'There is no backup of the ' + DB_NAME[db] + ' database yet. Run dailyBackup first.');
  return hit;
}

/** Numbers of papers that were already given out before this environment was made are never given out again. FIRST_NUMBERS stands at the top of Part 1. */
function firstNumbers_(made) {
  const want = Object.keys(FIRST_NUMBERS), rows = rows_('Counters');
  want.forEach(function (p) {
    const r = rows.filter(function (x) { return x.series === p; })[0], n = FIRST_NUMBERS[p];
    if (r && r.nextNumber >= n) return;
    if (r) { r.nextNumber = n; updateRow_('Counters', r); } else append_('Counters', [{ series: p, nextNumber: n }]);
    made.push('First number ' + p + n);
  });
  return want.length ? want.map(function (p) { return p + ' starts at ' + FIRST_NUMBERS[p]; }).join(', ') : 'every series starts at 1';
}
