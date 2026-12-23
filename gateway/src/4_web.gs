// ===========================================================================
// PART 4. What the portals can ask for
// ===========================================================================

/* Tables that the portals may write now. A table is opened in the phase that builds its rules (stock, payroll lock, billing),
 * so that no rule can be passed by before it exists. */
const OPEN_TABLES = ['Settings', 'Visitors', 'Vehicles', 'Requisitions'];
const MAX_ENTRIES = 25, PAGE_ROWS = 400, MAX_FILE = 10 * 1024 * 1024;

const ACTIONS = {
  // action: [who may ask, function, needs the lock because it writes]
  ping: ['public', ping_, false], firstRun: ['public', firstRun_, true], signIn: ['public', signIn_, true],
  signOut: ['any', signOut_, true], changePin: ['any', changePin_, true], changeOperator: ['any', changeOperator_, true], changeMode: ['any', changeMode_, true],
  me: ['any', function (b, me) { return { operator: me.operator, mode: me.mode, until: me.until, config: config_(me.seat) }; }, false],
  changes: ['any', changes_, false], save: ['any', save_, true], history: ['any', historyOf_, false], reveal: ['any', reveal_, true],
  clashes: ['any', clashes_, false], settleClash: ['any', settleClash_, true],
  reserveNumbers: ['any', reserveNumbers_, true], returnNumbers: ['any', returnNumbers_, true],
  upload: ['any', upload_, true], openFile: ['any', openFile_, true], logEvents: ['any', logEvents_, true],
  seats: ['admin', seatList_, false], saveSeat: ['admin', saveSeat_, true], unlockSeat: ['admin', unlockSeat_, true], endSeat: ['admin', endSeat_, true],
  health: ['admin', health_, false], auditLog: ['admin', auditLog_, false], checkAudit: ['admin', checkAudit_, false],
  runBackup: ['admin', function (b, me) { const r = dailyBackup(); withLock_(function () { audit_(me, 'BACKUP_RUN', '', r.detail); }); return r; }, false],
  runDigest: ['admin', function (b, me) { const r = dailyDigest(); withLock_(function () { audit_(me, 'DIGEST_RUN', '', r.detail); }); return r; }, false]
};
const WITH_FIRST_PIN = ['changePin', 'signOut'];                  // all that a seat may do before it has chosen its own PIN

/** The address alone gives nothing but a sign of life. */
function doGet() { return reply_({ ok: true, app: 'BALSONS v2027 gateway', message: 'Please use the BALSONS portal. This address gives no records.' }); }

function doPost(e) {
  try {
    PROPS_ = null; BOOKS_ = {}; SHEETS_ = {};
    let b;
    try { b = JSON.parse(e.postData.contents); } catch (err) { throw fail_('BAD_INPUT', 'The request could not be read.'); }
    if (!b || typeof b !== 'object') throw fail_('BAD_INPUT', 'The request could not be read.');
    const spec = Object.prototype.hasOwnProperty.call(ACTIONS, b.action) ? ACTIONS[b.action] : null;
    if (!spec) throw fail_('BAD_INPUT', 'Unknown request.');
    const run = function () {
      let me = null;
      if (spec[0] !== 'public') {
        me = session_(b, b.action);
        if (me.mustChange && WITH_FIRST_PIN.indexOf(b.action) === -1) throw fail_('CHANGE_PIN', 'Choose your own PIN before you continue.');
        if (spec[0] !== 'any' && spec[0] !== me.seat) throw fail_('NOT_ALLOWED', 'Your seat is not allowed to do this.');
      }
      return Object.assign({ ok: true }, spec[1](b, me));
    };
    const out = spec[2] ? withLock_(run) : run();
    return reply_(Object.assign(out, { time: Date.now() }));
  } catch (err) {
    if (err && err.code) return reply_(Object.assign({ ok: false, code: err.code, error: err.message, time: Date.now() }, err.extra));
    console.error(err && err.stack ? err.stack : String(err));
    return reply_({ ok: false, code: 'SERVER', error: 'The server could not finish this. Nothing was confirmed as saved.', time: Date.now() });
  }
}
function reply_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
/** An error whose words are safe to show. */
function fail_(code, message, extra) { const e = new Error(message); e.code = code; e.extra = extra || {}; return e; }
/** The same as an answer, for cases where something was written (a wrong try) and must stay written. */
function reject_(code, message, extra) { return Object.assign({ ok: false, code: code, error: message }, extra || {}); }

function ping_() {
  const ready = D.DEPARTMENTS.every(function (d) { return prop_('DB_' + d); });
  const admin = ready ? seatRow_('admin') : null;
  return { app: 'BALSONS v2027 gateway', environment: ENVIRONMENT, version: D.VERSION, ready: ready, firstRun: ready && !(admin && admin.pinHash) };
}

// ---------------------------------------------------------------------------
// Reading. Each seat gets only its own fields.
// ---------------------------------------------------------------------------
/** The fields of a table that a seat may read, or null. */
function readable_(table, seat) {
  const t = D.TABLES[table], own = t.db === seat || seat === 'admin' || t.rowSeat;
  if (t.internal) return null;
  const names = D.columns(table).filter(function (c) { return !c.secret; }).map(function (c) { return c.name; });
  if (own) return names;
  const s = t.share && t.share[seat];
  if (!s) return null;
  const base = ['recordId', 'version', 'updatedAt'];
  return s === '*' ? names : names.filter(function (n) { return s.indexOf(n) !== -1 || base.indexOf(n) !== -1; });
}
function view_(table, rec, seat, names) {
  const t = D.TABLES[table], out = {};
  if (t.rowSeat && seat !== 'admin' && rec[t.rowSeat] !== seat) return null;
  if (t.share && t.share.storeOnlyWith && seat === 'store' && !rec[t.share.storeOnlyWith]) return null;
  D.columns(table).forEach(function (c) {
    if (names.indexOf(c.name) === -1) return;
    if (c.mask) out[c.name] = C.mask(rec[c.name]);
    else if (c.private && seat === 'admin') { if (rec[c.name] !== '') (out._hidden = out._hidden || []).push(c.name); }
    else out[c.name] = rec[c.name];
  });
  return out;
}

/**
 * Sends what changed since the last call. b.since = { hr: 12, ... } holds the change numbers that the device already has,
 * b.epochs shows whether a database was restored in the meantime, in which case the device loads everything again.
 */
function changes_(b, me) {
  const since = b.since || {}, epochs = b.epochs || {}, out = { rows: [], since: {}, epochs: {}, reset: [], more: false };
  let room = PAGE_ROWS;
  D.DEPARTMENTS.forEach(function (db) {
    const head = Number(prop_('REV_' + db) || 0), epoch = prop_('EPOCH_' + db);
    let from = Number(since[db]) || 0;
    if (epochs[db] !== undefined && String(epochs[db]) !== epoch) { from = 0; out.reset.push(db); }
    out.epochs[db] = epoch; out.since[db] = from;
    const tables = tablesOf_(db).filter(function (t) { return readable_(t, me.seat); });
    if (from >= head || !tables.length) { out.since[db] = head; return; }
    if (room <= 0) { out.more = true; return; }
    let list = [];
    tables.forEach(function (t) { column_(t, 'rev').forEach(function (r, i) { if (r > from) list.push([r, t, i + 2]); }); });
    list.sort(function (x, y) { return x[0] - y[0]; });
    const cut = list.length > room;
    if (cut) list = list.slice(0, room);
    const byTable = {};
    list.forEach(function (x) { (byTable[x[1]] = byTable[x[1]] || []).push(x[2]); });
    Object.keys(byTable).forEach(function (t) {
      const names = readable_(t, me.seat), rows = byTable[t], cols = D.columns(t);
      const first = Math.min.apply(null, rows), last = Math.max.apply(null, rows);
      const block = sheet_(t).getRange(first, 1, last - first + 1, cols.length).getValues();
      const limit = D.TABLES[t].days ? Date.now() - D.TABLES[t].days * 86400000 : 0;
      rows.forEach(function (r) {
        const rec = toObject_(cols, block[r - first], r);
        if (limit && from === 0 && Date.parse(rec.updatedAt) < limit && ['Open', 'Partially Returned', 'Inside'].indexOf(rec.status) === -1) return;
        const v = view_(t, rec, me.seat, names);
        if (v) out.rows.push([t, v]);
      });
    });
    room -= list.length;
    out.since[db] = cut ? list[list.length - 1][0] : head;
    if (cut) out.more = true;
  });
  out.clashes = clashCount_(me.seat);
  return out;
}

/** Opens the hidden values of one record. Every use is written to the audit log. */
function reveal_(b, me) {
  const t = D.TABLES[b.table];
  if (!t || t.internal || (t.db !== me.seat && me.seat !== 'admin')) throw fail_('NOT_ALLOWED', 'Your seat cannot open these details.');
  if (me.mode !== D.MODES[me.seat][0]) throw fail_('NOT_ALLOWED', 'This is not available in ' + me.mode + ' mode.');
  const rec = findRow_(b.table, 'recordId', String(b.recordId));
  if (!rec) throw fail_('NOT_FOUND', 'That record was not found.');
  const out = {};
  t.fields.forEach(function (c) { if ((c.mask || c.private) && !c.secret && rec[c.name] !== '') out[c.name] = rec[c.name]; });
  audit_(me, 'PRIVATE_DATA_OPENED', rec[t.key], b.table + ': ' + Object.keys(out).join(', '));
  return { fields: out };
}
function historyOf_(b, me) {
  const t = D.TABLES[b.table];
  if (!t || t.internal || (t.db !== me.seat && me.seat !== 'admin' && !t.rowSeat)) throw fail_('NOT_ALLOWED', 'Your seat cannot see this history.');
  if (t.rowSeat && me.seat !== 'admin') { const r = findRow_(b.table, 'recordId', String(b.recordId)); if (!r || r[t.rowSeat] !== me.seat) throw fail_('NOT_ALLOWED', 'Your seat cannot see this history.'); }
  const list = rows_(D.HISTORY(t.db)).filter(function (h) { return h.recordId === b.recordId && h.table === b.table; }).slice(-100);
  return { history: list.map(function (h) {
    const ch = {};
    Object.keys(h.changes || {}).forEach(function (k) { const c = D.field(b.table, k); if (!c || !c.secret) ch[k] = c && c.private && me.seat === 'admin' ? '(private)' : h.changes[k]; });
    return { version: h.version, operation: h.operation, changes: ch, reason: h.reason, madeAt: h.madeAt, savedAt: h.savedAt, seat: h.seat, operator: h.operator };
  }) };
}

// ---------------------------------------------------------------------------
// Saving. Every entry has its own code, so a repeated send never makes a second record.
// ---------------------------------------------------------------------------
function mayWrite_(table, operation, me) {
  const t = Object.prototype.hasOwnProperty.call(D.TABLES, table) ? D.TABLES[table] : null;
  if (!t || t.internal || OPEN_TABLES.indexOf(table) === -1) throw fail_('NOT_ALLOWED', 'This kind of record cannot be saved here.');
  if (t.db !== me.seat && me.seat !== 'admin') throw fail_('NOT_ALLOWED', 'These records belong to ' + D.LABEL[t.db] + '. Your seat cannot change them.');
  if (me.mode !== D.MODES[me.seat][0]) {
    if ((D.MODE_TABLES[me.mode] || []).indexOf(table) === -1) throw fail_('NOT_ALLOWED', 'This is not available in ' + me.mode + ' mode.');
    if (me.mode === 'Guard' && operation === 'cancel') throw fail_('NOT_ALLOWED', 'In Guard mode a record cannot be cancelled.');
  }
  return t;
}

function save_(b, me) {
  const entries = Array.isArray(b.entries) ? b.entries : [];
  if (!entries.length || entries.length > MAX_ENTRIES) throw fail_('BAD_INPUT', 'Send 1 to ' + MAX_ENTRIES + ' entries at a time.');
  const codes = {}, chain = {}, saved = [];
  const results = entries.map(function (e) {
    const code = String((e && e.code) || '');
    try {
      if (!/^[\w-]{16,60}$/.test(code)) throw fail_('BAD_INPUT', 'The entry has no valid code of its own.');
      const who = Object.assign({}, me, e.operator ? { operator: text_(e.operator, 60) } : {});
      if (me.onlyWaiting && !(Date.parse(e.at) <= me.endedAt + 60000)) throw fail_('SIGN_IN_REQUIRED', 'This entry was made after another device signed in. Sign in here to send it.');
      const r = saveOne_(e, code, who, codes, chain);
      if (r.state === 'saved') saved.push(r.key);
      return Object.assign({ code: code }, r);
    } catch (err) {
      if (!err.code) { console.error(err.stack || String(err)); return { code: code, state: 'retry', error: 'The server could not finish this entry.' }; }
      return Object.assign({ code: code, state: err.code === 'BUSY' || err.code === 'SIGN_IN_REQUIRED' ? 'retry' : 'refused', reason: err.code, error: err.message }, err.extra);
    }
  });
  if (saved.length) audit_(me, me.onlyWaiting ? 'SYNC_FROM_OLDER_DEVICE' : 'SYNC', saved.length + ' saved', saved.join(', '));
  return { results: results };
}

function saveOne_(e, code, me, codes, chain) {
  const operation = String(e.operation), t = mayWrite_(e.table, operation, me), db = t.db, table = e.table;
  if (['create', 'update', 'cancel'].indexOf(operation) === -1) throw fail_('BAD_INPUT', 'Unknown kind of change.');

  // Was this entry already handled? The history knows, and so does the record itself if the script stopped in between.
  if (!codes[db]) {
    codes[db] = {};
    column_(D.HISTORY(db), 'entryCode').forEach(function (c, i) { codes[db][c] = i + 2; });
    column_(D.CLASHES(db), 'entryCode').forEach(function (c) { codes[db]['clash ' + c] = true; });
  }
  if (codes[db]['clash ' + code]) return { state: 'clash', recordId: String(e.recordId) };
  const recordId = operation === 'create' ? code : String(e.recordId || '');
  let rec = findRow_(table, 'recordId', recordId);
  if (codes[db][code] || (rec && rec.entryCode === code)) {
    if (!codes[db][code]) { history_(table, rec, { note: 'completed after an interruption' }, operation, code, me, e.reason, e.at); codes[db][code] = -1; }
    if (!rec) throw fail_('NOT_FOUND', 'That record was not found.');
    chain[recordId] = { base: Number(e.base) || 0, version: codes[db][code] > 0 ? rowAt_(D.HISTORY(db), codes[db][code]).version : rec.version };
    return { state: 'already', recordId: recordId, key: rec[t.key], version: chain[recordId].version, record: view_(table, rec, me.seat, readable_(table, me.seat)) };
  }

  const data = {};
  Object.keys(e.data || {}).forEach(function (k) {
    const c = t.fields.filter(function (x) { return x.name === k; })[0];
    if (!c || c.secret) throw fail_('BAD_INPUT', 'The field "' + text_(k, 40) + '" is not in the dictionary.');
    data[k] = C.clean(c, e.data[k]);
    if (c.mask && String(data[k]).indexOf('\u2022') !== -1) throw fail_('BAD_INPUT', c.heading + ' must be typed in full.');
  });
  if (data.status === 'Cancelled') throw fail_('BAD_INPUT', 'Use Cancel record and give a reason.');

  if (operation === 'create') {
    if (t.rowSeat && me.seat !== 'admin') data[t.rowSeat] = me.seat;
    rec = insert_(table, data, code, me, e.at);
    chain[recordId] = { base: 0, version: rec.version };
  } else {
    if (!rec) throw fail_('NOT_FOUND', 'That record was not found.');
    if (t.rowSeat && me.seat !== 'admin' && rec[t.rowSeat] !== me.seat) throw fail_('NOT_ALLOWED', 'This record belongs to another department.');
    if (rec.status === 'Cancelled') throw fail_('NOT_ALLOWED', rec[t.key] + ' was cancelled and cannot be changed.');
    if (data[t.key] !== undefined && data[t.key] !== rec[t.key]) throw fail_('BAD_INPUT', D.field(table, t.key).heading + ' cannot be changed.');
    if (me.mode === 'Guard') Object.keys(data).forEach(function (k) {
      const closing = (t.guardMay || []).indexOf(k) !== -1 && (k === 'status' ? rec.status === 'Inside' && data.status === 'Left' : rec[k] === '');
      if (!closing) throw fail_('NOT_ALLOWED', 'In Guard mode a saved record cannot be edited.');
    });
    // Several offline changes to one record are all based on the same version. The chain lets them follow each other.
    const base = Number(e.base) || 0, link = chain[recordId];
    const follows = base === rec.version || (link && link.base === base && link.version === rec.version);
    if (!follows) {
      append_(D.CLASHES(db), [{ entryCode: code, table: table, recordId: recordId, baseVersion: base, data: operation === 'cancel' ? { cancel: text_(e.reason, 500) } : data, madeAt: C.clean({ type: 't' }, e.at), savedAt: now_(), seat: me.seat, operator: me.operator, status: 'Open' }]);
      codes[db]['clash ' + code] = true;
      audit_(me, 'CLASHING_EDIT', rec[t.key], table + ': both versions kept');
      return { state: 'clash', recordId: recordId, key: rec[t.key], record: view_(table, rec, me.seat, readable_(table, me.seat)) };
    }
    rec = operation === 'cancel' ? cancelRecord_(table, rec, code, me, e.reason, e.at) : applyChange_(table, rec, data, code, me, e.reason, e.at);
    chain[recordId] = { base: base, version: rec.version };
  }
  codes[db][code] = -1;
  if (table === 'Settings') audit_(me, 'SETTING_CHANGED', rec.name, rec.name + ' = ' + rec.value, code);
  return { state: 'saved', recordId: recordId, key: rec[t.key], version: rec.version, record: view_(table, rec, me.seat, readable_(table, me.seat)) };
}
function applyChange_(table, rec, data, code, me, reason, at) {
  const changes = {};
  Object.keys(data).forEach(function (k) {
    if (JSON.stringify(rec[k]) === JSON.stringify(data[k])) return;
    changes[k] = [rec[k], data[k]];
    rec[k] = data[k];
  });
  refuseBad_(C.validate(table, rec, Object.keys(changes)));
  return store_(table, rec, changes, 'update', code, me, reason, at);
}
function cancelRecord_(table, rec, code, me, reason, at) {
  if (text_(reason, 500).length < 3) throw fail_('BAD_INPUT', 'Give a reason for cancelling this record.');
  if (!D.field(table, 'status')) throw fail_('NOT_ALLOWED', 'This kind of record cannot be cancelled.');
  const was = rec.status;
  rec.status = 'Cancelled';
  store_(table, rec, { status: [was, 'Cancelled'] }, 'cancel', code, me, reason, at);
  audit_(me, 'RECORD_CANCELLED', rec[D.TABLES[table].key], table + ': ' + reason, code);
  return rec;
}

// ---- Two versions of one record. The owner department chooses.
function clashDbs_(seat) { return seat === 'admin' ? D.DEPARTMENTS : [seat]; }
function clashCount_(seat) { return clashDbs_(seat).reduce(function (n, db) { return n + column_(D.CLASHES(db), 'status').filter(function (s) { return s === 'Open'; }).length; }, 0); }
function clashes_(b, me) {
  const out = [];
  clashDbs_(me.seat).forEach(function (db) {
    rows_(D.CLASHES(db)).forEach(function (c) {
      if (c.status !== 'Open') return;
      const rec = findRow_(c.table, 'recordId', c.recordId), names = readable_(c.table, me.seat);
      const other = {};
      Object.keys(c.data || {}).forEach(function (k) { const f = D.field(c.table, k); other[k] = f && f.mask ? C.mask(c.data[k]) : f && f.private && me.seat === 'admin' ? '(private)' : c.data[k]; });
      out.push({ code: c.entryCode, table: c.table, recordId: c.recordId, key: rec ? rec[D.TABLES[c.table].key] : '', now: rec ? view_(c.table, rec, me.seat, names) : null, other: other, madeAt: c.madeAt, seat: c.seat, operator: c.operator });
    });
  });
  return { clashes: out };
}
function settleClash_(b, me) {
  let row = null, db = '';
  clashDbs_(me.seat).forEach(function (d) { if (!row) { row = findRow_(D.CLASHES(d), 'entryCode', String(b.code)); db = d; } });
  if (!row) throw fail_('NOT_FOUND', 'That entry was not found.');
  if (row.status !== 'Open') return { already: true };
  mayWrite_(row.table, 'update', me);
  if (me.mode !== D.MODES[me.seat][0]) throw fail_('NOT_ALLOWED', 'This is not available in ' + me.mode + ' mode.');
  const useOther = b.keep === 'other';
  if (!useOther && b.keep !== 'now') throw fail_('BAD_INPUT', 'Choose which version to keep.');
  const rec = findRow_(row.table, 'recordId', row.recordId), code = 'settle-' + row.entryCode;
  if (useOther && rec.entryCode !== code) {
    if (rec.status === 'Cancelled') throw fail_('NOT_ALLOWED', 'The record was cancelled in the meantime and cannot be changed.');
    if (row.data.cancel !== undefined) cancelRecord_(row.table, rec, code, me, row.data.cancel, row.madeAt);
    else applyChange_(row.table, rec, row.data, code, me, 'Chosen from two versions', row.madeAt);
  }
  row.status = 'Settled'; row.decidedBy = me.operator;
  updateRow_(D.CLASHES(db), row);
  audit_(me, 'CLASH_SETTLED', rec[D.TABLES[row.table].key], useOther ? 'The other version was used' : 'The present version was kept');
  return {};
}

// ---------------------------------------------------------------------------
// Numbers for offline use
// ---------------------------------------------------------------------------
function reserveNumbers_(b, me) {
  const s = Object.prototype.hasOwnProperty.call(D.SERIES, b.series) ? D.SERIES[b.series] : null, count = Math.floor(Number(b.count));
  if (!s || (s.reserve || []).indexOf(me.seat) === -1) throw fail_('NOT_ALLOWED', 'Your seat cannot reserve these numbers.');
  if (!(count >= 1 && count <= 50)) throw fail_('BAD_INPUT', 'Reserve 1 to 50 numbers at a time.');
  const n = takeNumbers_(b.series, {}, count), numbers = [];
  append_('Number_Blocks', [{ series: n.prefix, from: n.from, to: n.to, seat: me.seat, deviceId: me.deviceId, reservedAt: now_(), returned: [] }]);
  for (let i = n.from; i <= n.to; i++) numbers.push(numberText_(n.prefix, i, s.digits));
  audit_(me, 'NUMBERS_RESERVED', b.series, numbers[0] + ' to ' + numbers[numbers.length - 1]);
  return { numbers: numbers };
}
/** Unused numbers are not given out again. They are logged, so that every gap in a series is explained. */
function returnNumbers_(b, me) {
  const list = (Array.isArray(b.numbers) ? b.numbers : []).slice(0, 100).map(function (x) { return text_(x, 40); });
  let n = 0;
  rows_('Number_Blocks').filter(function (r) { return r.seat === me.seat; }).forEach(function (r) {
    const add = list.filter(function (x) { const m = x.match(/^(.*?)(\d+)$/); return m && m[1] === r.series && Number(m[2]) >= r.from && Number(m[2]) <= r.to && (r.returned || []).indexOf(x) === -1; });
    if (!add.length) return;
    r.returned = (r.returned || []).concat(add); n += add.length;
    updateRow_('Number_Blocks', r);
    audit_(me, 'NUMBERS_NOT_USED', r.series, add.join(', '));
  });
  return { noted: n };
}

// ---------------------------------------------------------------------------
// Files. They stay private in Drive and are opened only through this script.
// ---------------------------------------------------------------------------
function upload_(b, me) {
  const code = String(b.code || '');
  if (!/^[\w-]{16,60}$/.test(code)) throw fail_('BAD_INPUT', 'The file has no valid code of its own.');
  const sign = b.kind === 'signOff', table = sign ? 'Sign_Offs' : 'Vault_Documents', key = D.TABLES[table].key;
  if (me.onlyWaiting && !(Date.parse(b.at) <= me.endedAt + 60000)) throw fail_('SIGN_IN_REQUIRED', 'This file was added after another device signed in. Sign in here to send it.');
  const who = Object.assign({}, me, b.operator ? { operator: text_(b.operator, 60) } : {});
  const done = findRow_(table, 'recordId', code);
  if (done) return { state: 'already', key: done[key], record: view_(table, done, me.seat, readable_(table, me.seat)) };
  const dep = me.seat === 'admin' && Object.prototype.hasOwnProperty.call(D.VAULTS, b.department) ? b.department : me.seat;
  const folderKey = sign ? { gate: 'challans', store: 'slips', hr: 'compliance', admin: 'executive' }[dep] : String(b.folder || '');
  if (!Object.prototype.hasOwnProperty.call(D.VAULTS[dep].folders, folderKey)) throw fail_('BAD_INPUT', 'Choose a vault folder.');
  const ref = text_(b.reference, 80), title = text_(b.title, 120) || ref || 'Document';
  const data = sign
    ? { department: dep, documentType: b.documentType, reference: ref, signer: b.signer, signerRole: b.signerRole, summary: b.summary, signedAt: C.clean({ type: 't' }, b.at) || now_() }
    : { department: dep, folder: folderKey, title: title, category: b.category, reference: ref, expiry: b.expiry, note: b.note };
  Object.keys(data).forEach(function (k) { data[k] = C.clean(D.field(table, k), data[k]); });
  refuseBad_(C.validate(table, data));
  const file = saveFile_(folder_(dep + '.' + folderKey), [ref, sign ? 'Signature ' + data.signer : title, C.todayIndia()].filter(String).join('_'), b.file, sign ? 2 * 1024 * 1024 : MAX_FILE, code);
  data.fileId = file.getId();
  if (!sign) Object.assign(data, { fileName: file.getName(), fileType: file.getMimeType(), fileSize: file.getSize() });
  const rec = insert_(table, data, code, who, b.at);
  audit_(who, sign ? 'SIGN_OFF' : 'FILE_SAVED', rec[key], D.VAULTS[dep].name + ' vault: ' + file.getName(), code);
  return { state: 'saved', key: rec[key], record: view_(table, rec, me.seat, readable_(table, me.seat)) };
}
/** Checks the size and the real type from the first bytes, not from the name. */
function saveFile_(folder, name, dataUrl, max, code) {
  const m = String(dataUrl || '').match(/^data:[^;,]*;base64,([A-Za-z0-9+\/=]+)$/);
  if (!m) throw fail_('BAD_INPUT', 'The file could not be read. Choose a JPG, PNG or PDF file.');
  if (m[1].length > max * 1.4) throw fail_('BAD_INPUT', 'The file is larger than ' + Math.round(max / 1048576) + ' MB.');
  const bytes = Utilities.base64Decode(m[1]);
  if (bytes.length > max) throw fail_('BAD_INPUT', 'The file is larger than ' + Math.round(max / 1048576) + ' MB.');
  const head = hex_(bytes.slice(0, 8));
  const kind = head.indexOf('ffd8ff') === 0 ? ['image/jpeg', 'jpg'] : head.indexOf('89504e47') === 0 ? ['image/png', 'png'] : head.indexOf('25504446') === 0 ? ['application/pdf', 'pdf'] : null;
  if (!kind) throw fail_('BAD_INPUT', 'Only JPG, PNG and PDF files can be saved.');
  const clean = name.replace(/[^\w .\-]/g, '_').slice(0, 120) + '_' + code.slice(0, 8) + '.' + kind[1];
  const before = folder.getFilesByName(clean);                    // left by a run that stopped before the record was written
  if (before.hasNext()) return before.next();
  return folder.createFile(Utilities.newBlob(bytes, kind[0], clean));
}
function openFile_(b, me) {
  const table = b.kind === 'signOff' ? 'Sign_Offs' : 'Vault_Documents', rec = findRow_(table, 'recordId', String(b.recordId || ''));
  if (!rec || !rec.fileId || (me.seat !== 'admin' && rec.department !== me.seat)) throw fail_('NOT_FOUND', 'That file was not found in your vault.');
  if (me.mode !== D.MODES[me.seat][0]) throw fail_('NOT_ALLOWED', 'This is not available in ' + me.mode + ' mode.');
  const blob = DriveApp.getFileById(rec.fileId).getBlob();
  if (rec.department === 'hr') audit_(me, 'HR_FILE_OPENED', rec[D.TABLES[table].key], blob.getName());
  return { name: blob.getName(), type: blob.getContentType(), file: 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
}

// ---------------------------------------------------------------------------
// Log and health
// ---------------------------------------------------------------------------
const PAGE_EVENTS = ['LOCKED_IDLE', 'OFFLINE_UNLOCK', 'OFFLINE_ACCESS_REMOVED', 'EXPORT', 'PRINT', 'WAITING_SAVED_TO_FILE', 'WAITING_ENTRY_REMOVED'];
function logEvents_(b, me) {
  const known = {};
  column_('Audit_Log', 'entryCode').forEach(function (c) { if (c) known[c] = true; });
  const list = (Array.isArray(b.events) ? b.events : []).slice(0, 50).filter(function (e) {
    const ok = e && /^[\w-]{16,60}$/.test(String(e.code)) && !known[e.code] && PAGE_EVENTS.indexOf(e.action) !== -1;
    if (ok) known[e.code] = true;
    return ok;
  });
  auditMany_(list.map(function (e) { return { seat: me.seat, username: me.username, operator: e.operator || me.operator, action: e.action, record: e.record, detail: text_(e.detail, 600) + ' (made on the device at ' + text_(e.at, 30) + ')', entryCode: e.code }; }));
  return { noted: list.length };
}
function auditLog_(b) {
  const want = function (r) { return (!b.seat || r.seat === b.seat) && (!b.eventType || r.action === b.eventType) && (!b.from || r.time.slice(0, 10) >= b.from) && (!b.to || r.time.slice(0, 10) <= b.to); };
  const all = rows_('Audit_Log').filter(want), size = Math.min(1000, Number(b.size) || 200);
  return { total: all.length, rows: all.slice(-size).reverse().map(function (r) { return { seq: r.seq, time: r.time, seat: r.seat, username: r.username, operator: r.operator, action: r.action, record: r.record, detail: r.detail }; }) };
}
function health_() {
  const used = DriveApp.getStorageUsed(), limit = DriveApp.getStorageLimit(), backup = backupsOf_('admin')[0];
  return { environment: ENVIRONMENT, gateway: D.VERSION, storageUsed: used, storageLimit: limit, storageWarning: limit > 0 && used / limit >= 0.8,
    jobs: rows_('Jobs').map(function (j) { return { job: j.job, lastRun: j.lastRun, result: j.result, detail: j.detail }; }), lastBackup: backup ? backup.getName() : '',
    records: D.DEPARTMENTS.map(function (db) { return { department: db, changes: Number(prop_('REV_' + db) || 0) }; }), openClashes: clashCount_('admin'), auditRows: json_('AUDIT_HEAD', { seq: 0 }).seq };
}
