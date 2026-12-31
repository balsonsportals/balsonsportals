// ===========================================================================
// PART 1. Functions that you run by hand in the Apps Script editor
// ===========================================================================
const D = BALSONS_DICTIONARY, C = BALSONS_CHECKS, Y = BALSONS_PAYROLL, K = BALSONS_STOCK, Q = BALSONS_PURCHASE;
const ZONE = 'Asia/Kolkata';
const IS_TEST = ENVIRONMENT !== 'LIVE';
const TAG = IS_TEST ? ' (TEST)' : '';
const SETUP_CODE_HOURS = 24;
const DB_NAME = { admin: 'Admin', hr: 'HR', gate: 'Gate', store: 'Store', expense: 'Expense' };
/* A script of 2027.26 or older has these four. The first request of a newer one makes the others. */
const FIRST_DBS = ['admin', 'hr', 'gate', 'store'];

/** Creates everything this environment needs. Safe to run again: it finds what exists and continues from the first unfinished step. */
function setupFreshEnvironment() {
  checkOwner_();
  const report = [], made = [];
  const step = function (label, fn) {
    try { report.push(['PASS', label, fn() || 'done']); return true; } catch (err) { report.push(['FAIL', label, err.message]); return false; }
  };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('Another run is still busy. Wait one minute and run it again.');
  try {
    step('1. Google account and environment', function () { return OWNER_EMAIL + ', ' + ENVIRONMENT; });
    step('2. Security keys', function () {
      ['PIN_SECRET', 'AUDIT_KEY', 'DEVICE_SECRET'].forEach(function (k) {
        if (prop_(k)) return;
        setProp_(k, randomHex_() + randomHex_());
        made.push(k);
      });
      return 'kept in the private script settings, never shown';
    });
    step('3. Private vault folders', function () {
      const root = ensureFolder_('root', null, 'BALSONS v2027 Vault' + TAG, made), n = vaultFolders_(root, made);
      ensureFolder_('databases', root, 'Databases', made);
      checkPrivate_(root);
      return D.DEPARTMENTS.length + ' vaults with ' + n + ' folders, private to this account. ' + root.getUrl();
    });
    D.DATABASES.forEach(function (db) {
      step('4. ' + DB_NAME[db] + ' database', function () {
        const tables = ensureDatabase_(db, made);
        return tables + ' tables, headings match the dictionary';
      });
    });
    step('4. Write and read check in Google Sheets', sheetSelfTest_);
    step('5. Starting settings', function () { return startingSettings_(made); });
    step('5. Site fund of the Expense Portal', function () { return fundWallets_() + ' new, the cash box and the bank'; });
    if (IS_TEST) step('5. Invented sample records (TEST only)', function () { return sampleRecords_(made); });
    step('5. Check codes of the ID cards', function () { return cardCodes_() + ' added'; });
    step('5. Papers of the workers for the Gate', function () { return allPapers_('papers-' + D.VERSION, SYSTEM_) + ' noted'; });
    step('5. First numbers', function () { return firstNumbers_(made); });
    step('5. Version of the databases', function () { setProp_('SCHEMA', D.VERSION); return D.VERSION; });
    step('6. Daily jobs', function () {
      dailyJob_('dailyBackup', 1, made);
      dailyJob_('dailyDigest', 7, made);
      const jobs = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
      ['dailyBackup', 'dailyDigest'].forEach(function (j) { if (jobs.filter(function (x) { return x === j; }).length !== 1) throw new Error(j + ' should be listed once.'); });
      return 'backup at about 1 AM and digest e-mail at about 7 AM, India time';
    });
    step('7. One-time setup code', function () {
      const admin = seatRow_('admin');
      if (admin && admin.pinHash) return 'not needed, the Admin seat already exists';
      return 'SETUP CODE: ' + newSetupCode_() + '   (valid for ' + SETUP_CODE_HOURS + ' hours, for one use)';
    });
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }

  const failed = report.filter(function (r) { return r[0] === 'FAIL'; }).length;
  const text = ['BALSONS v2027 SETUP REPORT, ' + ENVIRONMENT + ', gateway ' + D.VERSION + ', ' + indiaTime_()]
    .concat(report.map(function (r) { return r.join(' | '); }))
    .concat(['Newly created in this run: ' + made.length, failed ? 'RESULT: ' + failed + ' LINE(S) FAILED. Run it again. If a line fails twice, send this report to Claude without the setup code.' : 'RESULT: EVERY LINE PASSED']).join('\n');
  console.log(text);
  return text;
}

/** Use this only when the Admin PIN is lost. It makes a new one-time code. The other seats are not changed. */
function resetAdminPin() {
  checkOwner_();
  withLock_(function () {
    const seat = seatRow_('admin');
    if (!seat) throw new Error('There is no Admin seat yet. Run setupFreshEnvironment() and use its code.');
    seat.pinHash = ''; seat.updatedAt = now_();
    updateRow_('Seats', seat);
    endSession_('admin', 'PIN reset');
    delProp_('LOCK_admin');
    audit_({ seat: 'system', operator: 'Google account owner' }, 'ADMIN_PIN_RESET', 'admin', 'New setup code made in the script editor');
  });
  const code = newSetupCode_();
  console.log('SETUP CODE: ' + code + '   (valid for ' + SETUP_CODE_HOURS + ' hours, for one use)');
}

/**
 * Puts a backup of one database back in use, and compares every table with the counts noted when the backup was made.
 * TEST: the newest one of the Gate database, unless the script property RESTORE_DB says admin, hr, store or expense, and RESTORE_FILE names another backup.
 * LIVE: only when the owner has named the database and the backup and typed the words of the day, see chosenBackup_.
 * The database that was in use is kept in the Databases folder under the name "Before restore".
 */
function restoreOneBackup() {
  checkOwner_();
  const db = prop_('RESTORE_DB') || 'gate';
  if (D.DATABASES.indexOf(db) === -1) throw new Error('RESTORE_DB must be admin, hr, gate, store or expense.');
  const text = withLock_(function () {
    const backup = chosenBackup_(db);
    const keep = db === 'admin' ? rows_('Counters') : [];
    const old = DriveApp.getFileById(prop_('DB_' + db));
    const copy = backup.makeCopy('BALSONS v2027 ' + DB_NAME[db] + ' DB' + TAG, folder_('databases'));
    const book = SpreadsheetApp.openById(copy.getId());
    const x = compareBackup_(db, backup, book), lines = x.lines;
    if (!x.good) { copy.setTrashed(true); return 'RESTORE STOPPED. The database in use was not changed.\n' + lines.join('\n'); }
    tablesOf_(db).forEach(function (t) { ensureTable_(book, t); });      // a backup of an older version gets the newer columns
    old.setName('Before restore ' + indiaTime_() + ' ' + DB_NAME[db]);
    setProp_('DB_' + db, copy.getId());
    BOOKS_ = {}; SHEETS_ = {};
    // Devices drop their copy and load again. Waiting entries on them stay and are sent.
    setProp_('EPOCH_' + db, String(Number(prop_('EPOCH_' + db) || 1) + 1));
    setProp_('RESTORED_' + db, Date.now());                      // older backups say nothing about the records that are in use now
    if (prop_('SHEETS_ON')) { sheetTriggers_(db); addTab_(db); }
    if (db === 'admin') {
      keep.forEach(function (c) {                              // a number given out after the backup is never given out again
        const now = rows_('Counters').filter(function (x) { return x.series === c.series; })[0];
        if (!now) append_('Counters', [c]); else if (now.nextNumber < c.nextNumber) { now.nextNumber = c.nextNumber; updateRow_('Counters', now); }
      });
      const end = sheet_('Audit_Log').getLastRow(), last = end > 1 ? rowAt_('Audit_Log', end) : null;
      setJson_('AUDIT_HEAD', last ? { seq: last.seq, hash: last.hash } : { seq: 0, hash: 'START' });
      D.SEATS.forEach(function (s) { delProp_('SESSION_' + s); });
      delProp_('SEATS');
    }
    audit_({ seat: 'system', operator: 'Google account owner' }, 'BACKUP_RESTORED', DB_NAME[db], backup.getName());
    return 'RESTORED: ' + backup.getName() + '\n' + lines.join('\n') + '\nRESULT: EVERY TABLE MATCHES THE BACKUP';
  });
  console.log(text);
  return text;
}

// ---------------------------------------------------------------------------
// Daily jobs. They also run from the Admin portal.
// ---------------------------------------------------------------------------
function dailyBackup() {
  try { job_('Old registrations', eraseOld_); } catch (err) { /* noted as a failed job; the backup is made all the same */ }
  try { job_('Sheets and portals', sheetsBeforeBackup_); } catch (err) { /* the same */ }
  return job_('Backup', backupAll_);
}
function dailyDigest() {
  try { job_('Daily check', dailyCheck_); } catch (err) { /* noted as a failed job, which stands in the digest */ }
  return job_('Digest', digest_);
}

function job_(name, fn) {
  try {
    const out = fn();
    jobResult_(name, 'OK', out.detail);
    return out;
  } catch (err) {
    jobResult_(name, 'FAILED', err.message);
    throw err;
  }
}
function jobResult_(name, result, detail) {
  try {
    withLock_(function () {
      const row = rows_('Jobs').filter(function (j) { return j.job === name; })[0];
      const rec = Object.assign(row || {}, { job: name, lastRun: now_(), result: result, detail: String(detail || '').slice(0, 1000) });
      if (row) updateRow_('Jobs', rec); else append_('Jobs', [rec]);
      if (result !== 'OK') audit_({ seat: 'system' }, 'JOB_FAILED', name, detail);
    });
  } catch (err) { console.error('The result of ' + name + ' could not be noted: ' + err.message); }
}

function backupAll_() {
  const stamp = Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd_HHmm');
  const folder = folder_('admin.backups');
  // The lock keeps entries out while the copies are made, so that they belong together.
  const names = withLock_(function () {
    return D.DATABASES.map(function (db) {
      const counts = {};
      tablesOf_(db).forEach(function (t) { counts[t] = sheet_(t).getLastRow() - 1; });
      const copy = DriveApp.getFileById(prop_('DB_' + db)).makeCopy('Backup_' + DB_NAME[db] + '_' + stamp, folder);
      copy.setDescription(JSON.stringify({ environment: ENVIRONMENT, database: db, at: now_(), counts: counts }));
      return copy.getName();
    });
  });
  D.DATABASES.forEach(removeOldBackups_);
  return { detail: names.join(', '), files: names };
}
function backupsOf_(db) {
  const it = folder_('admin.backups').getFiles(), list = [];
  while (it.hasNext()) { const f = it.next(); if (f.getName().indexOf('Backup_' + DB_NAME[db] + '_') === 0) list.push(f); }
  return list.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
}
/** Keeps the newest 3 copies of each of the last 30 backup days, and the first copy of each of the last 12 months. */
function removeOldBackups_(db) {
  const list = backupsOf_(db), prefix = ('Backup_' + DB_NAME[db] + '_').length;
  const day = function (f) { return f.getName().substr(prefix, 10); };
  const keep = keepBackups_(list.map(day));
  list.forEach(function (f, i) { if (!keep[i]) f.setTrashed(true); });
}
/** days: the day of each backup, newest first. Returns true for each one to keep. */
function keepBackups_(days) {
  const recent = days.filter(function (d, i) { return days.indexOf(d) === i; }).slice(0, 30);
  const months = {}, seen = {};
  days.forEach(function (d, i) { months[d.slice(0, 7)] = i; });                    // the last index is the oldest one of that month
  const lastMonths = Object.keys(months).sort().slice(-12);
  return days.map(function (d, i) {
    seen[d] = (seen[d] || 0) + 1;
    return (recent.indexOf(d) !== -1 && seen[d] <= 3) || (lastMonths.indexOf(d.slice(0, 7)) !== -1 && months[d.slice(0, 7)] === i);
  });
}

/** One e-mail with what has expired, what is due within 30 days, low stock and failed jobs. No e-mail when there is nothing to say. */
function digest_() {
  const items = C.watchList(rows_);
  const low = rows_('Tools').filter(C.lowStock);
  const tbd = rows_('Tools').filter(function (t) { return t.status === 'Active' && t.qty === C.TBD; });
  const failed = rows_('Jobs').filter(function (j) { return j.result === 'FAILED'; });
  const part = function (title, list) { return list.length ? [title + ' (' + list.length + ')'].concat(list, '') : []; };
  const line = function (i) { return '  ' + i.date + '  ' + i.kind + ': ' + i.id + ' ' + i.label.map(function (l) { return l[1]; }).join(' '); };
  let body = [];
  C.DATE_GROUPS.forEach(function (g) { body = body.concat(part((g[0] === 'expired' ? '' : 'due ').toUpperCase() + g[1].toUpperCase(), items.filter(function (i) { return i.days >= g[2] && i.days <= g[3]; }).map(line))); });
  const asked = rows_('Purchase_Orders').filter(function (o) { return o.status === 'With Admin'; }), vendor = {}; if (asked.length) rows_('Vendors').forEach(function (v) { vendor[v.vendorId] = v.name; });
  body = part('ORDERS THAT WAIT FOR YOUR APPROVAL', asked.map(function (o) { return '  ' + o.orderId + '  ' + (vendor[o.vendorId] || o.vendorId) + ', Rs ' + Number(o.total).toLocaleString('en-IN'); })).concat(body);
  const bought = vendorDigest_(); body = part('BILLS WITH A CRITICAL FINDING, FOR YOU TO DECIDE', bought.bills).concat(body);
  if (bought.rules) body = body.concat('LEARNED RULES THAT WAIT FOR YOUR APPROVAL: ' + bought.rules, '');
  body = body.concat(part('AT OR BELOW THE REORDER LEVEL', low.map(function (t) { return '  ' + t.itemId + ' ' + t.name + ': ' + t.qty + ' ' + t.uom + ', reorder level ' + t.minPar; })));
  body = body.concat(part('COUNT NOT CONFIRMED (TBD)', tbd.map(function (t) { return '  ' + t.itemId + ' ' + t.name; })));
  body = body.concat(part('FAILED JOBS', failed.map(function (j) { return '  ' + j.job + ': ' + j.detail; })));
  const money = expenseDigest_(); body = part('EXPENSE PORTAL', money).concat(body);
  if (!body.length) return { detail: 'Nothing to report, no e-mail sent', emailed: false, items: 0 };
  MailApp.sendEmail(OWNER_EMAIL, 'BALSONS' + TAG + ' daily digest ' + C.todayIndia(), body.join('\n') + '\nOpen the portal for details. This e-mail is sent by the BALSONS gateway.');
  return { detail: items.length + ' dates, ' + low.length + ' low stock, ' + failed.length + ' failed jobs' + (asked.length ? ', ' + asked.length + ' orders to approve' : '') + (bought.bills.length ? ', ' + bought.bills.length + ' bills to decide' : '') + (money.length ? ', ' + money.length + ' of Expense' : ''), emailed: true, items: items.length };
}
// ---------------------------------------------------------------------------
// Set-up helpers
// ---------------------------------------------------------------------------
function checkOwner_() {
  const who = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  if (who !== OWNER_EMAIL) throw new Error('STOPPED. Sign in to Google as ' + OWNER_EMAIL + ' only. This run was started by ' + (who || 'an unknown account') + '. Nothing was created.');
}
function ensureFolder_(key, parent, name, made) {
  const ids = json_('FOLDERS', {});
  if (ids[key]) {
    let f = null;
    try { f = DriveApp.getFolderById(ids[key]); } catch (err) { /* handled below */ }
    if (f && !f.isTrashed()) return f;
    if (key === 'root' || key === 'databases') throw new Error('The folder "' + name + '" was created before but is now in the Drive bin or cannot be opened. Restore it there. A second one was not created.');
  }
  // A run that stopped halfway may have made the folder without noting it.
  const found = parent ? parent.getFoldersByName(name) : null;
  const f = found && found.hasNext() ? found.next() : (made.push(name), parent ? parent.createFolder(name) : DriveApp.createFolder(name));
  ids[key] = f.getId();
  setJson_('FOLDERS', ids);
  return f;
}
/** The vault of every department with its folders. Returns the number of folders. */
function vaultFolders_(root, made) {
  let n = 0;
  Object.keys(D.VAULTS).forEach(function (dep) {
    const vault = ensureFolder_(dep, root, D.VAULTS[dep].name, made);
    Object.keys(D.VAULTS[dep].folders).forEach(function (k) { ensureFolder_(dep + '.' + k, vault, D.VAULTS[dep].folders[k], made); n++; });
  });
  return n;
}
function checkPrivate_(folder) {
  if (folder.getSharingAccess() !== DriveApp.Access.PRIVATE) throw new Error('The vault folder is shared by link. Open its sharing settings and choose Restricted.');
  if (folder.getEditors().length || folder.getViewers().length) throw new Error('The vault folder is shared with another person. Remove that person in its sharing settings.');
}
function ensureDatabase_(db, made) {
  const key = 'DB_' + db, name = 'BALSONS v2027 ' + DB_NAME[db] + ' DB' + TAG;
  let id = prop_(key);
  if (id) {
    let file = null;
    try { file = DriveApp.getFileById(id); } catch (err) { /* handled below */ }
    if (!file || file.isTrashed()) throw new Error(name + ' was created before but is now in the Drive bin or cannot be opened. Restore it there. A new empty one was not created.');
  } else {
    const found = folder_('databases').getFilesByName(name);
    if (found.hasNext()) id = found.next().getId();
    else {
      const book = SpreadsheetApp.create(name);
      id = book.getId();
      setProp_(key, id);
      book.setSpreadsheetTimeZone(ZONE);
      made.push(name);
    }
    setProp_(key, id);
  }
  const file = DriveApp.getFileById(id), home = folder_('databases').getId();
  const parents = file.getParents();
  if (!parents.hasNext() || parents.next().getId() !== home) file.moveTo(folder_('databases'));
  if (!prop_('EPOCH_' + db)) setProp_('EPOCH_' + db, '1');
  const names = tablesOf_(db), book = book_(db);
  names.forEach(function (t) {
    if (!book.getSheetByName(t)) made.push(name + ': ' + t);
    ensureTable_(book, t);
  });
  // The empty first sheet of a new file has a different name in each language.
  book.getSheets().forEach(function (s) { if (names.indexOf(s.getName()) === -1 && s.getLastRow() === 0) book.deleteSheet(s); });
  return names.length;
}
function oldTables_() { return prop_('SCHEMA') !== D.VERSION && FIRST_DBS.every(function (d) { return prop_('DB_' + d); }); }
/** After an update of this script the vaults and databases get their new folders, tables and columns at the first request, before anything is read or written. */
function upgrade_() {
  if (oldTables_()) withLock_(function () {
    if (!oldTables_()) return;
    vaultFolders_(ensureFolder_('root', null, 'BALSONS v2027 Vault' + TAG, []), []);
    D.DATABASES.forEach(function (db) { ensureDatabase_(db, []); });
    SpreadsheetApp.flush();
    startingSettings_([]); const fund = fundWallets_();
    const samples = IS_TEST ? sampleRecords_([]) : '', cards = cardCodes_();
    allPapers_('papers-' + D.VERSION, SYSTEM_);
    D.DATABASES.forEach(function (db) { setProp_('EPOCH_' + db, String(Number(prop_('EPOCH_' + db) || 1) + 1)); });      // a seat may now read other fields: every device loads its records once more
    let typing = '';
    if (prop_('SHEETS_ON') && fund) try { sheetTriggers_('expense'); addTab_('expense'); } catch (err) { console.error(err && err.stack || String(err)); typing = ', run sheetsOn once more for Expense'; }
    setProp_('SCHEMA', D.VERSION);
    audit_(SYSTEM_, 'DATABASES_UPDATED', D.VERSION, cards + ' card codes' + (fund ? ', Expense made' : '') + typing + (samples ? ', ' + samples : ''));
  });
}
/** Gives a check code to every worker who has none yet. */
function cardCodes_() { return storeMany_('Employees', rows_('Employees').filter(function (e) { return !e.cardCode; }).map(function (e) { return { rec: e, data: { cardCode: cardCode_(e.recordId) } }; }), 'card-codes-' + D.VERSION, SYSTEM_, 'Check code for the ID card').length; }
/**
 * Adds a missing table or a missing new column at the end. A heading that was changed by hand is an error, because values would land in the wrong column.
 * Columns further to the right are left alone: after a return to an older version of this script they belong to the newer one, and no value of this version lands there.
 */
function ensureTable_(book, table) {
  const heads = D.columns(table).map(function (c) { return c.heading; });
  let sh = book.getSheetByName(table);
  if (!sh) sh = book.insertSheet(table);
  if (sh.getMaxColumns() > heads.length && sh.getLastColumn() <= heads.length) sh.deleteColumns(heads.length + 1, sh.getMaxColumns() - heads.length);      // empty columns count against the 10 million cells of a Google Sheet
  if (sh.getMaxColumns() < heads.length) sh.insertColumnsAfter(sh.getMaxColumns(), heads.length - sh.getMaxColumns());
  const width = sh.getLastColumn();
  const have = width ? sh.getRange(1, 1, 1, width).getValues()[0].map(String).slice(0, heads.length) : [];
  const wrong = have.filter(function (h, i) { return h !== heads[i]; })[0];
  if (wrong !== undefined) throw new Error('Table ' + table + ' has the heading "' + wrong + '", which is not in the dictionary at that place. Undo the change made by hand in the sheet.');
  if (have.length < heads.length) {
    sh.getRange(1, 1, 1, heads.length).setValues([heads]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
}
/** Proves in the real Google Sheet that dates, leading zeros and formula-like text come back exactly as written. */
function sheetSelfTest_() {
  const book = book_('admin'), name = 'Setup_Check';
  const old = book.getSheetByName(name);
  if (old) book.deleteSheet(old);
  const sh = book.insertSheet(name);
  try {
    const cols = [{ type: 's' }, { type: 'd' }, { type: 's' }, { type: 's' }, { type: 's' }, { type: 'q' }, { type: 'q' }, { type: 'q' }, { type: 'b' }, { type: 'j' }, { type: 's' }];
    const values = ['=1+1', '2027-01-05', '000123456789', '+91 text', "'quoted", 'TBD', 0, '', true, { a: ['\u0939\u093f\u0902\u0926\u0940', 1] }, '-5'];
    writeRange_(sh, 2, cols, [values]);
    SpreadsheetApp.flush();
    const back = sh.getRange(2, 1, 1, cols.length).getValues()[0].map(function (v, i) { return fromCell_(cols[i], v); });
    values.forEach(function (v, i) { if (JSON.stringify(v) !== JSON.stringify(back[i])) throw new Error('Google Sheets changed the value ' + JSON.stringify(v) + ' to ' + JSON.stringify(back[i]) + '.'); });
    return values.length + ' difficult values came back unchanged';
  } finally { book.deleteSheet(sh); }
}
function startingSettings_(made) {
  const start = {};
  Object.keys(SETTINGS).forEach(function (k) { start[k] = String(SETTINGS[k][2]); });
  const have = rows_('Settings').map(function (r) { return r.name; });
  Object.keys(start).forEach(function (k) {
    if (have.indexOf(k) !== -1) return;
    insert_('Settings', { name: k, value: start[k] }, 'setting-' + k, SYSTEM_);
    made.push('Setting ' + k);
  });
  return rows_('Settings').map(function (r) { return r.name + ' = ' + r.value; }).join(', ') + '. The rate table starts empty until the accountant confirms the rates.';
}
function dailyJob_(fn, hour, made) {
  if (ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === fn; })) return;
  ScriptApp.newTrigger(fn).timeBased().everyDays(1).atHour(hour).inTimezone(ZONE).create();
  made.push('Daily job ' + fn);
}
function newSetupCode_() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', hex = randomHex_();
  let code = '';
  for (let i = 0; i < 12; i++) code += (i && i % 4 === 0 ? '-' : '') + abc[parseInt(hex.substr(i * 5, 5), 16) % abc.length];
  setJson_('SETUP_CODE', { hash: sha256_(code), until: Date.now() + SETUP_CODE_HOURS * 3600000 });
  delProp_('LOCK_setup');
  return code;
}

/** Figures for trying the payroll in TEST. LIVE starts with an empty rate table. */
const SAMPLE_RATES = { pfWorker: 12, pfPension: 8.33, pfLimit: 15000, edli: 0.5, esicWorker: 0.75, esicEmployer: 3.25, esicLimit: 21000, professionalTax: 200, professionalTaxFrom: 21000, paidHoliday: 1, gst: 18, tds: 2, wageRule: 0, dailyCover: 0 };
/** A few invented records, so that TEST has something to show. LIVE never gets them. */
function sampleRecords_(made) {
  const day = function (n) { return new Date(Date.parse(C.todayIndia() + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); };
  const list = [
    ['Contractors', { agency: 'Sample Rigging Works', contact: 'Sample Contact', headcountLimit: 12, licenceExpiry: day(12), insuranceExpiry: day(200), status: 'Active' }],
    ['Work_Orders', { contractorId: 'CON-001', number: 'SAMPLE-WO-01', scope: 'Sample rigging support', start: day(-30), end: day(25), value: 250000, status: 'Active' }],
    ['Employees', { category: 'Monthly', name: 'Sample Engineer', trade: 'Site Engineer', dept: 'Site Engineering', status: 'Active', joinDate: day(-300), basic: 20000, hra: 5000, dailyRate: C.TBD }],
    ['Employees', { category: 'Daily', name: 'Sample Fitter', trade: 'Fitter', dept: 'Mechanical', status: 'Active', joinDate: day(-90), dailyRate: 800, bata: 100 }],
    ['Employees', { category: 'Contract', name: 'Sample Rigger', trade: 'Rigger', dept: 'Rigging', status: 'Exited', joinDate: day(-60), exitDate: day(-2), contractorId: 'CON-001', workOrderId: 'WO-001', dailyRate: C.TBD }],
    ['Compliance', { empId: 'BHLS-OR-D-001', type: 'Medical', status: 'Verified', issue: day(-370), expiry: day(-5) }],
    ['Tools', { itemId: 'SAMPLE-001', category: 'Sample', name: 'Sample chain block', uom: 'EA', qty: 4, minPar: 5, qtyConfirmedBy: 'Sample', qtyConfirmedAt: now_(), certRequired: true, certDueDate: day(6), status: 'Active' }],
    ['Tools', { itemId: 'SAMPLE-002', category: 'Sample', name: 'Sample item without a count', uom: 'EA', qty: C.TBD, status: 'Active' }],
    ['Visitors', { name: 'Sample Visitor', company: 'Sample Company', host: 'Sample Engineer', purpose: 'Site visit', timeIn: now_(), status: 'Inside' }],
    ['Work_Order_Rates', { workOrderId: 'WO-001', trade: 'Rigger', rate: 900, otRate: 110, startDate: day(-30) }],
    ['Employees', { category: 'Contract', name: 'Sample Helper', trade: 'Rigger', dept: 'Rigging & Crane', status: 'Active', joinDate: day(-20), contractorId: 'CON-001', workOrderId: 'WO-001', dailyRate: C.TBD }]
  ].concat(Object.keys(SAMPLE_RATES).map(function (k) { return ['Rate_Table', { name: D.RATES[k], value: SAMPLE_RATES[k], startDate: '2026-01-01', source: 'TEST ONLY. Figure of the older portal, not checked by an accountant', confirmedBy: 'Sample for TEST', status: 'Confirmed' }]; }));
  // Once other workers are entered, a sample worker that was removed stays removed: an update must not put it back between them.
  const others = rows_('Employees').some(function (e) { return !/^sample-/.test(e.recordId); }), removed = function (t) { return others && (t === 'Employees' || t === 'Compliance'); };
  let n = 0;
  list.forEach(function (x, i) {
    const code = 'sample-' + (i + 1);
    if (findRow_(x[0], 'recordId', code) || removed(x[0])) return;
    insert_(x[0], x[1], code, SYSTEM_);
    made.push('Sample ' + x[0]); n++;
  });
  return list.length + ' records, ' + n + ' new';
}
