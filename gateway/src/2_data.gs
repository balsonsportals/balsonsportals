// ===========================================================================
// PART 2. Script settings, databases and records
// ===========================================================================
const SYSTEM_ = { seat: 'system', username: '', operator: 'Setup', deviceId: '' };
let PROPS_ = null, BOOKS_ = {}, SHEETS_ = {};                  // kept for one request only
let HELD_ = null, ENDS_ = {};                                   // only while entries are saved, see withLock_
let PLACE_ = null;                                              // the row in which a person typed the new record, see newRow_
let REVS_ = null;                                               // the change numbers of any other request that writes, see withLock_

function props_() { if (!PROPS_) PROPS_ = PropertiesService.getScriptProperties().getProperties(); return PROPS_; }
function prop_(k) { return props_()[k] || ''; }
function setProp_(k, v) { v = String(v); if (HELD_) HELD_[k] = v; else if (REVS_ && k.indexOf('REV_') === 0) REVS_[k] = v; else PropertiesService.getScriptProperties().setProperty(k, v); props_()[k] = v; }
function delProp_(k) { if (HELD_) delete HELD_[k]; if (props_()[k] === undefined) return; PropertiesService.getScriptProperties().deleteProperty(k); delete props_()[k]; }
function json_(k, fallback) { try { return prop_(k) ? JSON.parse(prop_(k)) : fallback; } catch (err) { return fallback; } }
function setJson_(k, v) { setProp_(k, JSON.stringify(v)); }

function now_() { return new Date().toISOString(); }
function indiaTime_() { return Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd HH:mm'); }
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function sha256_(text) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8)); }
function hmac_(text, key) { return hex_(Utilities.computeHmacSha256Signature(String(text), String(key), Utilities.Charset.UTF_8)); }
function randomHex_() { return sha256_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()); }
function same_(a, b) {
  a = String(a); b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return diff === 0;
}
/** Plain text for the audit log and other server-side fields. */
function text_(v, max) { return C.clean({ type: 's' }, v).slice(0, max || 300); }

/** Leaves the step in Google's own list of executions while entries are saved, never any data. When Google stands still and ends a request after 6 minutes, the last step shows where. */
function step_(name) { if (HELD_) console.log(name); }
/**
 * One request at a time writes. saving: entries are being saved or a seat signs in, and every call to Google that is not needed is left out, because each costs a tenth of a second:
 * the settings are written once at the end (HELD_), and the end of a table is asked for once, before the first writing (ENDS_). A question after a writing makes Google finish that writing first.
 * The change numbers are written last by every request (REVS_). A device that asks for news in the same moment would otherwise take the new number for its own before
 * the rows are there, and would never get those rows.
 */
function withLock_(fn, saving) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw fail_('BUSY', 'The server is busy. The entry stays on this device and is sent again shortly.');
  try {
    PROPS_ = null;                                              // another request may have changed them while this one waited
    HELD_ = saving ? {} : null; REVS_ = saving ? null : {}; ENDS_ = {};
    step_('checking');
    try { return fn(); }
    finally { step_('finishing the rows'); SpreadsheetApp.flush(); step_('writing the settings'); writeHeld_(); }             // in this order: when Google cannot write the rows, the change numbers and the audit log do not go on without them
  } finally { HELD_ = null; REVS_ = null; ENDS_ = {}; lock.releaseLock(); }
}
/** The change numbers and the head of the audit log belong to rows that are written already. A short fault of Google must not lose them. */
function writeHeld_() {
  const held = HELD_ || REVS_;
  HELD_ = null; REVS_ = null;
  if (!held || !Object.keys(held).length) return;
  for (let n = 1; ; n++) {
    try { PropertiesService.getScriptProperties().setProperties(held); return; }
    catch (err) { if (n === 3) throw err; Utilities.sleep(300 * n); }
  }
}

function folder_(key) {
  const id = json_('FOLDERS', {})[key];
  if (!id) throw fail_('SETUP_NEEDED', 'A vault folder is missing. Run setupFreshEnvironment() again.');
  return DriveApp.getFolderById(id);
}
function tablesOf_(db) { return Object.keys(D.TABLES).filter(function (t) { return D.TABLES[t].db === db; }); }
function book_(db) {
  const id = prop_('DB_' + db);
  if (!id) throw fail_('SETUP_NEEDED', 'The databases are not ready. Run setupFreshEnvironment() first.');
  if (!BOOKS_[db]) BOOKS_[db] = SpreadsheetApp.openById(id);
  return BOOKS_[db];
}
function sheet_(table) {
  if (!SHEETS_[table]) {
    SHEETS_[table] = book_(D.TABLES[table].db).getSheetByName(table);
    if (!SHEETS_[table]) throw fail_('SETUP_NEEDED', 'The table ' + table + ' is missing. Run setupFreshEnvironment() again.');
  }
  return SHEETS_[table];
}

/**
 * Sheets runs text that starts with = + or - as a formula and turns 2027-01-05 into a date object.
 * Every text column is therefore written as plain text, and risky text gets a leading apostrophe that Sheets or fromCell_ removes.
 */
function toCell_(col, v) {
  if (v === null || v === undefined) return '';
  if (col.type === 'b') return v ? 'YES' : 'NO';
  if (col.type === 'j') v = v === '' ? '' : JSON.stringify(v);
  if (typeof v === 'number') return v;
  v = String(v);
  return /^[=+\-@']/.test(v) ? "'" + v : v;
}
function fromCell_(col, v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return Utilities.formatDate(v, ZONE, 'yyyy-MM-dd');
  if (col.type === 'b') return v === true || v === 'YES' || v === 'TRUE';
  if (typeof v === 'string' && /^'[=+\-@']/.test(v)) v = v.slice(1);
  if (col.type === 'n' || col.type === 'm' || col.type === 'q') return v === '' || v === C.TBD || typeof v === 'number' ? v : (isFinite(Number(v)) ? Number(v) : v);
  if (col.type === 'j') { try { return v === '' ? '' : JSON.parse(v); } catch (err) { return ''; } }
  return String(v);
}
function isNumberCol_(c) { return c.type === 'n' || c.type === 'm' || c.type === 'q'; }
/**
 * The last record of a table and the last row that the sheet has. A person may be typing a new record in the free rows below the table (PART 8f). The setting OPEN_<table> says so. Such a row has no
 * record code yet. It does not count, so that no portal, sum or number ever sees half a record.
 */
function end_(table) {
  if (HELD_ && ENDS_[table]) return ENDS_[table];
  const sh = sheet_(table), end = { last: sh.getLastRow(), most: 0, below: false };
  if (end.last > 1 && prop_('OPEN_' + table)) {
    const ids = sh.getRange(2, D.columns(table).map(function (c) { return c.name; }).indexOf('recordId') + 1, end.last - 1, 1).getValues(); let n = ids.length; while (n && ids[n - 1][0] === '') n--;
    end.below = n < ids.length; end.last = n + 1;
  }
  if (HELD_) ENDS_[table] = end;
  return end;
}
function writeRange_(sh, row, cols, lines) {
  const range = sh.getRange(row, 1, lines.length, cols.length);
  range.setNumberFormats(lines.map(function () { return cols.map(function (c) { return isNumberCol_(c) ? '0.###' : '@'; }); }));
  range.setValues(lines.map(function (l) { return l.map(function (v, i) { return toCell_(cols[i], v); }); }));
}
function toObject_(cols, line, row) {
  const rec = { _row: row };
  cols.forEach(function (c, i) { rec[c.name] = fromCell_(c, line[i]); });
  return rec;
}
function rows_(table) {
  const sh = sheet_(table), cols = D.columns(table), last = end_(table).last;
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, cols.length).getValues().map(function (l, i) { return toObject_(cols, l, i + 2); });
}
function rowAt_(table, row) { const cols = D.columns(table); return toObject_(cols, sheet_(table).getRange(row, 1, 1, cols.length).getValues()[0], row); }
function column_(table, name) {
  const sh = sheet_(table), last = end_(table).last, cols = D.columns(table);
  const at = cols.map(function (c) { return c.name; }).indexOf(name);
  if (last < 2) return [];
  return sh.getRange(2, at + 1, last - 1, 1).getValues().map(function (l) { return fromCell_(cols[at], l[0]); });
}
function findRow_(table, name, value) {
  const i = column_(table, name).indexOf(value);
  return i === -1 ? null : rowAt_(table, i + 2);
}
/** Many rows with few calls. Rows that stand near each other are read as one block, but never the whole table for two rows that stand far apart. */
function rowsAt_(table, rows) {
  const cols = D.columns(table), sh = sheet_(table), list = rows.slice().sort(function (a, b) { return a - b; }), out = [];
  for (let i = 0; i < list.length;) {
    let k = i;
    while (k + 1 < list.length && list[k + 1] - list[k] <= 200) k++;
    const block = sh.getRange(list[i], 1, list[k] - list[i] + 1, cols.length).getValues();
    for (let n = i; n <= k; n++) out.push(toObject_(cols, block[list[n] - list[i]], list[n]));
    i = k + 1;
  }
  return out;
}
/** The records whose value in one column fits. Only that column and the fitting rows are read, so that one month or one worker stays quick in a table of many years. */
function rowsWhere_(table, name, fits) { const at = []; column_(table, name).forEach(function (v, i) { if (fits(v)) at.push(i + 2); }); return rowsAt_(table, at); }
/** Everything that must be asked before rows are added to this table. */
function ready_(table) { const end = end_(table); if (!end.most) end.most = sheet_(table).getMaxRows(); return end; }
/** Adds rows at the end and returns the number of the first one. Asking the sheet for its last row after writing would cost a quarter of a second. */
function append_(table, recs) {
  if (!recs.length) return 0;
  if (table === 'Seats') delProp_('SEATS');
  const cols = D.columns(table), sh = sheet_(table), end = ready_(table), at = end.last + 1, last = end.last + recs.length, typed = PLACE_ && PLACE_.table === table && PLACE_.row === at && recs.length === 1;
  if (typed) PLACE_ = null;                                       // the record takes the row in which it was typed
  else if (end.below) { sh.insertRowsBefore(at, recs.length); end.most += recs.length; }      // the row that a person is typing moves down and stays below the records
  if (last > end.most) { const more = Math.max(200, last - end.most); sh.insertRowsAfter(end.most, more); end.most += more; }
  writeRange_(sh, at, cols, recs.map(function (r) { return cols.map(function (c) { return r[c.name]; }); }));
  end.last = last;
  return at;
}
function updateRow_(table, rec) {
  if (table === 'Seats') delProp_('SEATS');
  const cols = D.columns(table);
  writeRange_(sheet_(table), rec._row, cols, [cols.map(function (c) { return rec[c.name]; })]);
}

// ---------------------------------------------------------------------------
// Numbers. Given out here only, and never used twice.
// ---------------------------------------------------------------------------
function seriesPrefix_(code, rec) {
  const s = D.SERIES[code];
  let text = s.text.replace('{FY}', C.financialYear(C.todayIndia()));
  if (s.by) {
    const letter = s.letters[rec[s.by]];
    if (!letter) throw fail_('BAD_INPUT', 'No number series is set for the category "' + text_(rec[s.by], 60) + '".');
    text = text.replace('{CAT}', letter);
  }
  return text;
}
/** Item codes can also be typed or imported. The next number starts after the highest one in use. */
function highest_(table, key, prefix) { return column_(table, key).reduce(function (n, k) { const x = k.indexOf(prefix) === 0 ? Number(k.slice(prefix.length)) : 0; return x > n ? x : n; }, 0); }
function takeNumbers_(code, rec, count, least) {
  const prefix = seriesPrefix_(code, rec || {});
  const row = rows_('Counters').filter(function (r) { return r.series === prefix; })[0] || { series: prefix, nextNumber: 1 };
  const from = Math.max(row.nextNumber, least || 1);
  row.nextNumber = from + count;
  if (row._row) updateRow_('Counters', row); else append_('Counters', [row]);
  return { prefix: prefix, from: from, to: from + count - 1 };
}
function numberText_(prefix, n, digits) { return prefix + ('00000000' + n).slice(-Math.max(digits, String(n).length)); }

/** A number printed offline is accepted only from a block that this seat had reserved. */
function reservedNumberOk_(code, value, me) {
  const m = String(value).match(/^(.*?)(\d+)$/);
  if (!m || numberText_(m[1], Number(m[2]), D.SERIES[code].digits) !== value) return false;
  const n = Number(m[2]), fits = function (b) { return b.series === m[1] && b.seat === me.seat && n >= b.from && n <= b.to; };
  if (json_('BLOCKS_' + me.seat, []).some(fits)) return true;
  const block = rows_('Number_Blocks').filter(fits)[0];
  if (block) keepBlock_(block);
  return !!block;
}
/** The newest blocks of a seat also stand in the settings, so that a save need not ask the Admin database for them. */
function keepBlock_(b) { setJson_('BLOCKS_' + b.seat, json_('BLOCKS_' + b.seat, []).concat({ series: b.series, from: b.from, to: b.to, seat: b.seat }).slice(-40)); }
function newBlock_(block) { append_('Number_Blocks', [block]); keepBlock_(block); }

// ---------------------------------------------------------------------------
// Records. Every change gets a change number and a line in the history.
// ---------------------------------------------------------------------------
function nextRev_(db) { return nextRevs_(db, 1); }
/** Takes several change numbers at once and returns the first. */
function nextRevs_(db, count) { const n = Number(prop_('REV_' + db) || 0) + 1; setProp_('REV_' + db, n + count - 1); return n; }

function giveKey_(table, rec, me) {
  const t = D.TABLES[table], given = rec[t.key];
  if (t.natural) { rec[t.key] = t.natural.map(function (n) { return rec[n]; }).join('|'); }
  else if (!given && t.series) {
    const n = takeNumbers_(t.series, rec, 1, t.series === 'ITEM' ? highest_(table, t.key, seriesPrefix_(t.series, rec)) + 1 : 1);
    rec[t.key] = numberText_(n.prefix, n.from, D.SERIES[t.series].digits);
    return;
  } else if (given && t.series && (D.SERIES[t.series].reserve || []).length && !reservedNumberOk_(t.series, given, me)) {
    throw fail_('BAD_NUMBER', 'The number ' + text_(given, 60) + ' was not reserved for this seat. It was not saved.');
  } else if (given && t.series && !(D.SERIES[t.series].reserve || []).length && t.series !== 'ITEM') {
    throw fail_('BAD_NUMBER', 'Numbers of this kind are given by the server.');
  }
  if (!rec[t.key]) throw fail_('BAD_INPUT', D.field(table, t.key).heading + ' is needed.');
  if (column_(table, t.key).indexOf(rec[t.key]) !== -1) throw fail_('IN_USE', D.field(table, t.key).heading + ' ' + text_(rec[t.key], 80) + ' is already in use.');
}
/** The number that the server gave stands in the history too, so that a row can be made again from it. */
function withKey_(table, rec, data) { const x = Object.assign({}, data), t = D.TABLES[table]; if (!t.natural) x[t.key] = rec[t.key]; return x; }
/** Adds a record after its checks. Returns the stored record. */
function insert_(table, data, code, me, madeAt) {
  const rec = {};
  D.TABLES[table].fields.forEach(function (c) { rec[c.name] = c.start !== undefined && (data[c.name] === undefined || data[c.name] === '') ? c.start : C.clean(c, data[c.name]); });
  refuseBad_(C.validate(table, rec));
  giveKey_(table, rec, me);
  return store_(table, rec, withKey_(table, rec, data), 'create', code, me, '', madeAt);
}
/** Writes the record first and the history second. If the script stops in between, the entry code in the record shows that it was saved. */
function store_(table, rec, changes, operation, code, me, reason, madeAt) {
  const db = D.TABLES[table].db, t = now_();
  Object.assign(rec, { recordId: rec.recordId || code, version: (rec.version || 0) + 1, rev: nextRev_(db), entryCode: code, createdAt: rec.createdAt || t, updatedAt: t, seat: me.seat, operator: me.operator });
  if (HELD_) (rec._row ? [] : [table]).concat(D.HISTORY(db)).forEach(ready_);      // asked now, before the first writing
  if (HELD_ && json_('AUDIT_HEAD', { seq: 0 }).seq) auditEnd_();
  step_('writing the entry');
  if (rec._row) updateRow_(table, rec); else rec._row = append_(table, [rec]);
  history_(table, rec, changes, operation, code, me, reason, madeAt);
  return rec;
}
function history_(table, rec, changes, operation, code, me, reason, madeAt) { append_(D.HISTORY(D.TABLES[table].db), [historyLine_(table, rec, changes, operation, code, me, reason, madeAt)]); }
function historyLine_(table, rec, changes, operation, code, me, reason, madeAt) {
  const safe = {};
  Object.keys(changes).forEach(function (k) {                    // identity and bank numbers are not repeated in the history
    const c = D.field(table, k);
    safe[k] = c && c.type === 'j' && (c.secret || table === 'Registrations') ? '(private)' : c && (c.mask || c.secret) ? (operation === 'create' ? C.mask(rec[k]) : ['(changed)', C.mask(rec[k])]) : changes[k];
  });
  return { entryCode: code, table: table, recordId: rec.recordId, version: rec.version, operation: operation, changes: safe, reason: text_(reason, 500), madeAt: C.clean({ type: 't' }, madeAt) || rec.updatedAt, savedAt: rec.updatedAt, seat: me.seat, operator: me.operator, mode: me.mode || '' };
}

// ---- Many records in one step, for example a whole pay run. The rules are checked by the caller.
/** list: [{ data, code }]. Returns the stored records. Every record gets its own number, version, change number and history line, as with single entries. */
function insertMany_(table, list, me, reason, madeAt) {
  if (!list.length) return [];
  const t = D.TABLES[table], time = now_(), used = {}, recs = list.map(function (x) {
    const rec = {};
    t.fields.forEach(function (c) { rec[c.name] = c.start !== undefined && (x.data[c.name] === undefined || x.data[c.name] === '') ? c.start : C.clean(c, x.data[c.name]); });
    refuseBad_(C.validate(table, rec));
    return rec;
  });
  column_(table, t.key).forEach(function (k) { used[k] = true; });
  const bare = t.natural ? [] : recs.filter(function (r) { return !r[t.key]; });                     // item codes of a file are kept
  if (bare.length) { const n = takeNumbers_(t.series, bare[0], bare.length); bare.forEach(function (r, i) { r[t.key] = numberText_(n.prefix, n.from + i, D.SERIES[t.series].digits); }); }
  const rev = nextRevs_(t.db, recs.length);
  recs.forEach(function (r, i) {
    if (t.natural) r[t.key] = t.natural.map(function (n) { return r[n]; }).join('|');
    if (used[r[t.key]]) throw fail_('IN_USE', D.field(table, t.key).heading + ' ' + text_(r[t.key], 80) + ' is already in use.');
    used[r[t.key]] = true;
    Object.assign(r, { recordId: list[i].code, version: 1, rev: rev + i, entryCode: list[i].code, createdAt: time, updatedAt: time, seat: me.seat, operator: me.operator });
  });
  const first = append_(table, recs);
  recs.forEach(function (r, i) { r._row = first + i; });
  append_(D.HISTORY(t.db), recs.map(function (r, i) { return historyLine_(table, r, withKey_(table, r, list[i].data), 'create', r.entryCode, me, reason, madeAt); }));
  return recs;
}
/** list: [{ rec, data }]. Records without a real change are left alone. Returns the changed records. quiet: the record goes on showing who made it and when, only the history names this change (operation "number"). */
function storeMany_(table, list, code, me, reason, operation, quiet, only) {
  const db = D.TABLES[table].db, time = now_(), todo = [];
  list.forEach(function (x) {
    const changes = {};
    Object.keys(x.data).forEach(function (k) { if (JSON.stringify(x.rec[k]) === JSON.stringify(x.data[k])) return; changes[k] = [x.rec[k], x.data[k]]; x.rec[k] = x.data[k]; });
    if (!Object.keys(changes).length) return;
    const bad = C.validate(table, x.rec, Object.keys(changes));
    if (only) Object.keys(bad).forEach(function (k) { if (!changes[k]) delete bad[k]; });
    refuseBad_(bad);
    todo.push({ rec: x.rec, changes: changes });
  });
  if (!todo.length) return [];
  const rev = nextRevs_(db, todo.length);
  todo.forEach(function (x, i) { Object.assign(x.rec, { version: x.rec.version + 1, rev: rev + i, entryCode: code + '~' + x.rec.recordId }, quiet ? {} : { updatedAt: time, seat: me.seat, operator: me.operator }); });
  updateRows_(table, todo.map(function (x) { return x.rec; }));
  append_(D.HISTORY(db), todo.map(function (x) { return Object.assign(historyLine_(table, x.rec, x.changes, quiet ? 'number' : operation || 'update', x.rec.entryCode, me, reason, ''), quiet ? { madeAt: time, savedAt: time } : {}); }));
  return todo.map(function (x) { return x.rec; });
}
/** Writes many rows with few calls: rows that stand near each other are written as one block, together with the unchanged rows between them. */
function updateRows_(table, recs) {
  const cols = D.columns(table), sh = sheet_(table), list = recs.slice().sort(function (a, b) { return a._row - b._row; });
  for (let i = 0; i < list.length;) {
    let k = i;
    while (k + 1 < list.length && list[k + 1]._row - list[k]._row <= 40) k++;
    const first = list[i]._row, last = list[k]._row, block = last - first + 1 === k - i + 1 ? null : sh.getRange(first, 1, last - first + 1, cols.length).getValues().map(function (l) { return toObject_(cols, l, 0); });
    const lines = block || [];
    for (let n = i; n <= k; n++) lines[list[n]._row - first] = list[n];
    writeRange_(sh, first, cols, lines.map(function (r) { return cols.map(function (c) { return r[c.name]; }); }));
    i = k + 1;
  }
}
function refuseBad_(bad) {
  const keys = Object.keys(bad);
  if (keys.length) throw fail_('BAD_INPUT', bad[keys[0]], { fields: bad });
}

// ---------------------------------------------------------------------------
// Audit log. Each row carries a keyed hash of itself and of the row before it.
// ---------------------------------------------------------------------------
function auditHash_(r) {
  return hmac_([r.seq, r.time, r.seat, r.username, r.operator, r.action, r.record, r.detail, r.entryCode, r.previousHash].join('\u241f'), prop_('AUDIT_KEY'));
}
/** Must run inside withLock_ (or setup), because two rows cannot follow the same row. */
function audit_(me, action, record, detail, code, time) {
  auditMany_([{ seat: me.seat, username: me.username, operator: me.operator, action: action, record: record, detail: detail, entryCode: code, time: time }]);
}
function auditEnd_() { return ENDS_.Audit_Log || (ENDS_.Audit_Log = { last: 0, most: sheet_('Audit_Log').getMaxRows() }); }
function auditMany_(events) {
  if (!events.length) return;
  const head = json_('AUDIT_HEAD', { seq: 0, hash: 'START' });
  // The first question to a database costs up to half a second. While entries are saved the place of the next row is known from the head: row 1 holds the headings.
  // Otherwise rows are looked for that were written just before an interruption, when the head was not kept any more. Only a row with the right keyed hash is taken over.
  if (HELD_ && head.seq) auditEnd_().last = head.seq + 1;
  else for (let row = head.seq + 2, last = end_('Audit_Log').last; row <= last; row++) {
    const r = rowAt_('Audit_Log', row);
    if (r.seq !== head.seq + 1 || r.previousHash !== head.hash || !same_(r.hash, auditHash_(r))) break;
    head.seq = r.seq; head.hash = r.hash;
  }
  const rows = events.map(function (e) {
    const r = { seq: head.seq + 1, time: e.time || now_(), seat: e.seat || '', username: e.username || '', operator: text_(e.operator, 80), action: text_(e.action, 40), record: text_(e.record, 120), detail: text_(e.detail, 900), entryCode: text_(e.entryCode, 80), previousHash: head.hash };
    r.hash = auditHash_(r);
    head.seq = r.seq; head.hash = r.hash;
    return r;
  });
  append_('Audit_Log', rows);
  setJson_('AUDIT_HEAD', head);
}
/** Checks up to 20,000 rows in one call. The page calls again with "next" until it is null.
 * A row that is written during the first look makes the log seem broken. So a bad result is looked at once more while nobody can write. Nobody who holds the lock may call this. */
function checkAudit_(b) {
  const r = auditLook_(b);
  return r.intact ? r : withLock_(function () { return auditLook_(b); });
}
function auditLook_(b) {
  const cols = D.columns('Audit_Log'), sh = sheet_('Audit_Log'), total = Math.max(0, sh.getLastRow() - 1), head = json_('AUDIT_HEAD', { seq: 0, hash: 'START' });
  const from = Math.max(1, Math.floor(Number(b.from)) || 1), size = Math.min(20000, total - from + 1);
  let prev = 'START';
  if (from > 1) prev = rowAt_('Audit_Log', from).hash;            // sheet row "from" holds number from - 1
  if (size > 0) {
    const lines = sh.getRange(from + 1, 1, size, cols.length).getValues();
    for (let i = 0; i < lines.length; i++) {
      const r = toObject_(cols, lines[i], 0);
      if (r.seq !== from + i || r.previousHash !== prev || !same_(r.hash, auditHash_(r))) return { intact: false, rows: total, brokenAt: from + i, next: null };
      prev = r.hash;
    }
  }
  const end = from + Math.max(size, 0);
  if (end <= total) return { intact: true, rows: total, next: end };
  if (total !== head.seq || prev !== head.hash) return { intact: false, rows: total, brokenAt: total + 1, next: null };
  return { intact: true, rows: total, next: null };
}
