// ===========================================================================
// PART 4. What the portals can ask for
// ===========================================================================

/* Tables that the portals may write now. A table is opened in the phase that builds its rules (stock, payroll lock, billing),
 * so that no rule can be passed by before it exists. */
const OPEN_TABLES = ['Settings', 'Rate_Table', 'Vault_Documents', 'Employees', 'Compliance', 'Requisitions',
  'Registrations', 'Attendance', 'Leaves', 'Daily_Advances', 'Pay_Runs', 'Pay_Lines', 'Contractors', 'Work_Orders', 'Work_Order_Rates', 'Contract_Muster', 'Contract_Bills', 'Bill_Lines', 'Contract_Advances', 'Site_Transfers',
  'Material_Inward', 'Material_Outward', 'Challans', 'Challan_Items', 'Visitors', 'Vehicles', 'Worker_Movements', 'Agency_Drafts', 'Parties',
  'Tools', 'Loans', 'Loan_Returns', 'Tool_Passes', 'Gate_Acceptance', 'Stock_Counts', 'Quotes', 'Rfqs', 'Purchase_Requirements', 'Rentals', 'Kits', 'HSE_Gaps',
  'Vendors', 'Buy_Items', 'Site_Requests', 'Purchase_Orders', 'Purchase_Order_Lines', 'Vendor_Bills', 'Vendor_Payments', 'Learned_Rules',
  'Wallets', 'Money_Moves', 'Advances', 'Expenses', 'Reimbursements', 'Regular_Payments', 'Expense_Limits', 'Cash_Counts'];
const MAX_ENTRIES = 25, PAGE_ROWS = 1000, SCAN_ROWS = 6000,       // records sent, and records looked at, in one answer
  MAX_FILE = 10 * 1024 * 1024;
const SAVE_MS = 15000;                                          // after this time a request answers with what is saved, so that other seats get their turn

const ACTIONS = {
  // action: [who may ask, function, needs the lock because it writes]
  ping: ['public', ping_, false], register: ['public', register_, false], verify: ['public', verify_, false], toolCard: ['public', toolCard_, false], firstRun: ['public', firstRun_, true], signIn: ['public', signIn_, true],
  signOut: ['any', signOut_, true], changePin: ['any', changePin_, true], changeOperator: ['any', changeOperator_, true], changeMode: ['any', changeMode_, true],
  me: ['any', function (b, me) { return { operator: me.operator, mode: me.mode, until: me.until, config: config_(me.seat) }; }, false],
  changes: ['any', changes_, false], save: ['any', save_, true], history: ['any', historyOf_, false], reveal: ['any', reveal_, true],
  clashes: ['any', clashes_, false], settleClash: ['any', settleClash_, true],
  reserveNumbers: ['any', reserveNumbers_, true], returnNumbers: ['any', returnNumbers_, true],
  upload: ['any', upload_, true], openFile: ['any', openFile_, true], logEvents: ['any', logEvents_, true],
  photos: ['any', photos_, false], markDays: ['any', markDays_, true], submitPay: ['hr', submitPay_, true], payWages: ['hr', payWages_, true], payBank: ['hr', payBank_, true],
  closeMuster: ['hr', closeMuster_, true], reopenMuster: ['hr', reopenMuster_, true], makeBill: ['hr', makeBill_, true],
  openRegistration: ['hr', openRegistration_, true], openRegistrationFile: ['hr', openRegistrationFile_, true], approveRegistration: ['hr', approveRegistration_, true], eraseRegistration: ['hr', eraseRegistration_, true],
  hrExport: ['hr', hrExport_, true], hrImport: ['hr', hrImport_, false], clearHr: ['hr', clearHr_, false],
  storeLog: ['store', storeLog_, false], storeExport: ['store', storeExport_, true], storeImport: ['store', storeImport_, false],
  askPurchase: ['any', askPurchase_, true], fillNeeded: ['any', fillNeeded_, true], toolMoves: ['any', toolMoves_, false],
  orderStep: ['any', orderStep_, true], workDone: ['any', workDone_, true], billStep: ['any', billStep_, true], readPaper: ['any', readPaper_, false], boughtBefore: ['any', boughtBefore_, true], purchaseLog: ['purchase', storeLog_, false], purchaseExport: ['purchase', purchaseExport_, true],
  gateDay: ['any', gateDay_, false], gateExport: ['gate', gateExport_, true],
  expenseStep: ['admin', expenseStep_, true], expenseLog: ['admin', expenseLog_, false], expenseExport: ['admin', expenseExport_, true],
  seats: ['admin', seatList_, false], saveSeat: ['admin', saveSeat_, true], unlockSeat: ['admin', unlockSeat_, true], endSeat: ['admin', endSeat_, true],
  health: ['admin', health_, false], auditLog: ['admin', auditLog_, false], checkAudit: ['admin', checkAudit_, false],
  decide: ['admin', decide_, true], testVault: ['admin', testVault_, false], monthlySummary: ['admin', monthlySummary_, false], personExport: ['admin', personExport_, true], personErase: ['admin', personErase_, true], adminExport: ['admin', adminExport_, true],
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
    if (String(e.postData.contents).length > 40 * 1024 * 1024) throw fail_('BAD_INPUT', 'The request is too large.');
    try { b = JSON.parse(e.postData.contents); } catch (err) { throw fail_('BAD_INPUT', 'The request could not be read.'); }
    if (!b || typeof b !== 'object') throw fail_('BAD_INPUT', 'The request could not be read.');
    const spec = Object.prototype.hasOwnProperty.call(ACTIONS, b.action) ? ACTIONS[b.action] : null;
    if (!spec) throw fail_('BAD_INPUT', 'Unknown request.');
    const run = function () {
      let me = null;
      if (spec[0] !== 'public') {
        me = session_(b, b.action);
        if (me.mustChange && WITH_FIRST_PIN.indexOf(b.action) === -1) throw fail_('CHANGE_PIN', 'Choose your own PIN before you continue.');
        if (spec[0] !== 'any' && spec[0] !== me.seat) return refused_(me, b.action, spec[2]);
      }
      return Object.assign({ ok: true }, spec[1](b, me));
    };
    // A request that writes looks for old tables inside its lock, where the settings are read anyway.
    const locked = function () { return withLock_(function () { return oldTables_() ? null : run(); }, b.action === 'save' || b.action === 'signIn'); };
    if (!spec[2]) upgrade_();
    let out = spec[2] ? locked() : run();
    if (!out) { upgrade_(); out = locked(); }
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
/** A signed-in seat asked for something that is not its own. It is refused and written to the audit log. */
function refused_(me, action, locked) {
  const note = function () { audit_(me, 'REFUSED', me.seat, 'Asked for: ' + action); };
  try { if (locked) note(); else withLock_(note); } catch (err) { console.error('A refused request could not be logged: ' + err.message); }
  return reject_('NOT_ALLOWED', 'Your seat is not allowed to do this.');
}
/** The same as an answer, for cases where something was written (a wrong try) and must stay written. */
function reject_(code, message, extra) { return Object.assign({ ok: false, code: code, error: message }, extra || {}); }

/** The sign-in page asks this first. A device that can prove an earlier sign-in also gets the lists of its page. */
function ping_(b) {
  const ready = FIRST_DBS.every(function (d) { return prop_('DB_' + d); });
  const admin = ready ? seatRow_('admin') : null;
  return Object.assign({ app: 'BALSONS v2027 gateway', environment: ENVIRONMENT, version: D.VERSION, ready: ready, firstRun: ready && !(admin && admin.pinHash) }, ready && Array.isArray((b || {}).devices) ? { lists: signInLists_(b) } : {});
}

// ---------------------------------------------------------------------------
// Reading. Each seat gets only its own fields.
// ---------------------------------------------------------------------------
/** The fields of a table that a seat may read, or null. */
function readable_(table, seat) {
  const t = D.TABLES[table], own = (t.owner || t.db) === seat || seat === 'admin' || t.rowSeat;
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
  if (t.onlyWith && t.onlyWith[seat] && !t.onlyWith[seat].some(function (n) { return rec[n]; })) return null;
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
 * b.full names the databases that the device is loading from the start, over several calls. Old finished records are left out only then.
 */
function changes_(b, me) {
  const since = b.since || {}, epochs = b.epochs || {}, full = Array.isArray(b.full) ? b.full : [], out = { rows: [], since: {}, epochs: {}, reset: [], more: false };
  const needed = {};
  let room = PAGE_ROWS, scan = SCAN_ROWS;
  D.DATABASES.forEach(function (db) {
    if (db === 'expense' && me.seat !== 'admin') return;        // no other seat learns that there is a database of this name
    const head = Number(prop_('REV_' + db) || 0), epoch = prop_('EPOCH_' + db);
    let from = Number(since[db]) || 0;
    if (epochs[db] !== undefined && String(epochs[db]) !== epoch) { from = 0; out.reset.push(db); }
    out.epochs[db] = epoch; out.since[db] = from;
    const tables = tablesOf_(db).filter(function (t) { return readable_(t, me.seat); });
    if (from >= head || !tables.length) { out.since[db] = head; return; }
    if (room <= 0 || scan <= 0) { out.more = true; return; }
    let list = [];
    tables.forEach(function (t) { column_(t, 'rev').forEach(function (r, i) { if (r > from) list.push([r, t, i + 2]); }); });
    list.sort(function (x, y) { return x[0] - y[0]; });
    // A device that loads from the start gets no old finished records. They do not count as sent, so that a year of them costs a few requests and not hundreds.
    const fresh = from === 0 || full.indexOf(db) !== -1, most = fresh ? scan : Math.min(scan, room);
    let cut = list.length > most;
    if (cut) list = list.slice(0, most);
    const byTable = {}, found = [];
    list.forEach(function (x) { (byTable[x[1]] = byTable[x[1]] || []).push(x[2]); });
    Object.keys(byTable).forEach(function (t) {
      const names = readable_(t, me.seat), limit = fresh && D.TABLES[t].days ? Date.now() - D.TABLES[t].days * 86400000 : 0;
      rowsAt_(t, byTable[t]).forEach(function (rec) {
        if (limit && Date.parse(rec.updatedAt) < limit && !stillNeeded_(t, rec, needed)) return;
        const v = view_(t, rec, me.seat, names);
        if (v) found.push([rec.rev, [t, v]]);
      });
    });
    found.sort(function (x, y) { return x[0] - y[0]; });
    let last = cut ? list[list.length - 1][0] : head;
    if (found.length > room) { found.length = room; last = found[room - 1][0]; cut = true; }
    found.forEach(function (x) { out.rows.push(x[1]); });
    room -= found.length; scan -= list.length;
    out.since[db] = last;
    if (cut) out.more = true;
  });
  if (me.seat === 'hr' && String(b.toolsRev) !== prop_('REV_store')) { out.openTools = openTools_(); out.toolsRev = prop_('REV_store'); }
  out.clashes = clashCount_(me.seat); out.purchaseOpen = purchaseOpen_(); out.hrList = prop_('REV_HR_LIST');
  out.idleMinutes = idleMinutes_();
  noteDevice_(b, me);
  return out;
}

/** An old record that still matters: it is open, its date is watched, it belongs to an open challan, or Store has not decided about it. seen: what was read already in this request. */
function stillNeeded_(table, rec, seen) {
  if (['Open', 'Partially Returned', 'Inside'].indexOf(rec.status) !== -1 || C.isWatched(table, rec)) return true;
  if (['Challan_Items', 'Material_Inward', 'Material_Outward', 'Gate_Acceptance'].indexOf(table) === -1 || rec.status === 'Cancelled') return false;
  if (table === 'Gate_Acceptance') {                              // it goes with its Gate entry, so that a decided entry never looks open again
    if (!seen.moved) {
      seen.moved = {};
      ['Material_Inward', 'Material_Outward'].forEach(function (t) { const ref = column_(t, 'ref'), from = Date.now() - D.TABLES[t].days * 86400000; column_(t, 'updatedAt').forEach(function (u, i) { if (Date.parse(u) >= from) seen.moved[ref[i]] = true; }); });
    }
    return !!seen.moved[rec.gateRef];
  }
  if (!seen.open) {
    const ref = column_('Challans', 'ref'), decided = column_('Gate_Acceptance', 'status');
    seen.open = {}; seen.decided = {};
    column_('Challans', 'status').forEach(function (s, i) { if (s === 'Open' || s === 'Partially Returned') seen.open[ref[i]] = true; });
    column_('Gate_Acceptance', 'gateRef').forEach(function (g, i) { if (decided[i] !== 'Cancelled') seen.decided[g] = true; });
  }
  return !!seen.open[table === 'Challan_Items' ? rec.ref : rec.challan] || (table !== 'Challan_Items' && !rec.passId && !rec.challan && !seen.decided[rec.ref]);
}

/** What the device says about itself, for System health. It is written at most every 5 minutes, or when the number of waiting entries changes. */
function noteDevice_(b, me) {
  if (b.waiting === undefined) return;
  const was = json_('SYNC_' + me.seat, {}), n = Math.max(0, Math.floor(Number(b.waiting)) || 0);
  if (was.waiting === n && was.device === me.deviceId && Date.now() - was.at < 300000) return;
  setJson_('SYNC_' + me.seat, { at: Date.now(), waiting: n, page: text_(b.page, 40), operator: me.operator, device: me.deviceId });
}

/** Opens the hidden values of one record. Every use is written to the audit log. */
function reveal_(b, me) {
  const t = D.TABLES[b.table];
  if (!t || t.internal || ((t.owner || t.db) !== me.seat && me.seat !== 'admin')) throw fail_('NOT_ALLOWED', 'Your seat cannot open these details.');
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
  if (!t || t.internal || ((t.owner || t.db) !== me.seat && me.seat !== 'admin' && !t.rowSeat && !(me.seat === 'purchase' && (t.share || {}).purchase === '*'))) throw fail_('NOT_ALLOWED', 'Your seat cannot see this history.');
  if (t.rowSeat && me.seat !== 'admin') { const r = findRow_(b.table, 'recordId', String(b.recordId)); if (!r || r[t.rowSeat] !== me.seat) throw fail_('NOT_ALLOWED', 'Your seat cannot see this history.'); }
  const at = [];
  column_(D.HISTORY(t.db), 'recordId').forEach(function (r, i) { if (r === b.recordId) at.push(i + 2); });
  const list = rowsAt_(D.HISTORY(t.db), at.slice(-100)).filter(function (h) { return h.table === b.table; });
  return { history: list.map(function (h) {
    const ch = {};
    Object.keys(h.changes || {}).forEach(function (k) { const c = D.field(b.table, k); if (!c || !c.secret) ch[k] = c && c.private && me.seat === 'admin' ? '(private)' : h.changes[k]; });
    return { version: h.version, operation: h.operation === 'number' ? 'update' : h.operation, changes: ch, reason: h.reason, madeAt: h.madeAt, savedAt: h.savedAt, seat: h.seat, operator: h.operator };
  }) };
}

// ---------------------------------------------------------------------------
// Saving. Every entry has its own code, so a repeated send never makes a second record.
// ---------------------------------------------------------------------------
/** The seat that writes the records of a table. Quotes and requests to vendors go from Store to Purchase when Admin opens that seat. */
function ownerOf_(t) { return t.then && seatNow_(t.then) ? t.then : t.owner || t.db; }
/** Has Admin opened the Purchase seat? Until then Store buys as before and nothing of the Purchase Portal can be written. */
function purchaseOpen_() { return !!seatNow_('purchase'); }
function mayWrite_(table, operation, me) {
  const t = Object.prototype.hasOwnProperty.call(D.TABLES, table) ? D.TABLES[table] : null;
  if (!t || t.internal || OPEN_TABLES.indexOf(table) === -1) throw fail_('NOT_ALLOWED', 'This kind of record cannot be saved here.');
  if (t.owner === 'purchase' && !purchaseOpen_()) throw fail_('NOT_ALLOWED', 'The Purchase Portal is not open yet. Admin opens it under Seats and PINs.');
  const owner = ownerOf_(t), price = table === 'Tools' && me.seat === 'purchase';      // Purchase keeps the last price and the HSN of an item, see checkTool_
  if (owner !== me.seat && me.seat !== 'admin' && !t.rowSeat && !price) throw fail_('NOT_ALLOWED', 'These records belong to ' + D.LABEL[owner] + '. Your seat cannot change them.');
  if (me.mode !== D.MODES[me.seat][0]) {
    if ((D.MODE_TABLES[me.mode] || []).indexOf(table) === -1) throw fail_('NOT_ALLOWED', 'This is not available in ' + me.mode + ' mode.');
    if (me.mode === 'Guard' && operation === 'cancel') throw fail_('NOT_ALLOWED', 'In Guard mode a record cannot be cancelled.');
  }
  return t;
}

function save_(b, me) {
  const entries = Array.isArray(b.entries) ? b.entries : [];
  if (!entries.length || entries.length > MAX_ENTRIES) throw fail_('BAD_INPUT', 'Send 1 to ' + MAX_ENTRIES + ' entries at a time.');
  const codes = {}, chain = {}, saved = [], started = Date.now(), results = [];
  entries.forEach(function (e) {
    if (results.length && Date.now() - started > SAVE_MS) return;       // the device sends the rest in its next request
    results.push(one(e));
  });
  function one(e) {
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
      if (err.code === 'NOT_ALLOWED') audit_(me, 'REFUSED', text_(e && e.table, 40), text_(e && e.operation, 20) + ': ' + err.message, code);
      return Object.assign({ code: code, state: ['BUSY', 'SIGN_IN_REQUIRED', 'WAIT'].indexOf(err.code) !== -1 ? 'retry' : 'refused', reason: err.code, error: err.message }, err.extra);
    }
  }
  if (saved.length) audit_(me, me.onlyWaiting ? 'SYNC_FROM_OLDER_DEVICE' : 'SYNC', saved.length + ' saved', saved.join(', '));
  return { results: results };
}

function saveOne_(e, code, me, codes, chain) {
  const operation = String(e.operation), t = mayWrite_(e.table, operation, me), db = t.db, table = e.table;
  if (['create', 'update', 'cancel'].indexOf(operation) === -1) throw fail_('BAD_INPUT', 'Unknown kind of change.');

  // Was this entry already handled? The history knows, and so does the record itself if the script stopped in between.
  // The long history is not read for an entry that cannot have been handled: a new record whose code stands nowhere in its table,
  // and a change of the version that the record still has, because every handled change raises the version.
  const recordId = operation === 'create' ? code : String(e.recordId || '');
  let rec = findRow_(table, 'recordId', recordId);
  if (!codes[db]) codes[db] = {};
  const fresh = operation === 'create' ? !rec : !!rec && rec.entryCode !== code && Number(e.base) === rec.version;
  if (!fresh && !codes[db][' read']) {
    codes[db][' read'] = true;
    column_(D.HISTORY(db), 'entryCode').forEach(function (c, i) { codes[db][c] = i + 2; });
    column_(D.CLASHES(db), 'entryCode').forEach(function (c) { codes[db]['clash ' + c] = true; });
  }
  if (codes[db]['clash ' + code]) return { state: 'clash', recordId: String(e.recordId) };
  const data = {};
  Object.keys(e.data || {}).forEach(function (k) {
    const c = t.fields.filter(function (x) { return x.name === k; })[0];
    if (!c || c.secret) throw fail_('BAD_INPUT', 'The field "' + text_(k, 40) + '" is not in the dictionary.');
    data[k] = C.clean(c, e.data[k]);
    if (c.mask && String(data[k]).indexOf('\u2022') !== -1) throw fail_('BAD_INPUT', c.heading + ' must be typed in full.');
  });
  if (data.status === 'Cancelled') throw fail_('BAD_INPUT', 'Use Cancel record and give a reason.');
  const c = { table: table, operation: operation, rec: rec, data: data, code: code, me: me, reason: e.reason, at: e.at, codes: codes[db], also: [], key: rec ? rec[t.key] : '' };
  const answer = function (state) {
    // Records that this entry changed as well: later waiting entries of the device build on their new version.
    c.also.forEach(function (x) { const link = chain[x.recordId]; chain[x.recordId] = { base: link && link.version === x.from ? link.base : x.from, version: x.version }; });
    const names = readable_(table, me.seat);
    return { state: state, recordId: recordId, key: c.rec[t.key], version: chain[recordId].version, record: view_(table, c.rec, me.seat, names),
      also: c.also.filter(function (x) { return readable_(x.table, me.seat); }).map(function (x) { return { table: x.table, recordId: x.recordId, from: x.from, record: view_(x.table, x.record, me.seat, readable_(x.table, me.seat)) }; }) };
  };
  if (codes[db][code] || (rec && rec.entryCode === code)) {
    if (!codes[db][code]) { history_(table, rec, { note: 'completed after an interruption' }, operation, code, me, e.reason, e.at); codes[db][code] = -1; }
    if (!rec) throw fail_('NOT_FOUND', 'That record was not found.');
    if (RULES[table] && RULES[table].after) RULES[table].after(c);
    chain[recordId] = { base: Number(e.base) || 0, version: codes[db][code] > 0 ? rowAt_(D.HISTORY(db), codes[db][code]).version : rec.version };
    return answer('already');
  }

  if (operation === 'create') {
    resolveLinks_(t, data, e);
    if (t.rowSeat && me.seat !== 'admin') data[t.rowSeat] = me.seat;
    commit_(c);
    chain[recordId] = { base: 0, version: c.rec.version };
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
    resolveLinks_(t, data, e);
    commit_(c);
    chain[recordId] = { base: base, version: c.rec.version };
  }
  if (me.seat === 'admin' && db !== 'admin' && db !== 'expense') audit_(me, 'ENTERED_BY_ADMIN', c.rec[t.key], table + ' ' + operation, code);
  if (table === 'Settings') audit_(me, 'SETTING_CHANGED', c.rec.name, c.rec.name + ' = ' + c.rec.value, code);
  return answer('saved');
}
/** Checks an entry, writes it, and then changes what depends on it. The order lets an interrupted entry be finished later. */
function commit_(c) {
  const rule = RULES[c.table] || {};
  if (rule.check) rule.check(c);
  if (c.operation === 'create') c.rec = insert_(c.table, c.data, c.code, c.me, c.at);
  else if (c.operation === 'cancel') { c.was = Object.assign({}, c.rec); c.rec = cancelRecord_(c.table, c.rec, c.code, c.me, c.reason, c.at); }
  else c.rec = applyChange_(c.table, c.rec, c.data, c.code, c.me, c.reason, c.at);
  c.codes[c.code] = -1;
  c.key = c.rec[D.TABLES[c.table].key];
  if (rule.after) rule.after(c);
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
function clashDbs_(seat) { return seat === 'admin' ? D.DATABASES : [seat === 'purchase' ? 'store' : seat]; }
/** Store and Purchase share a database. Each decides only about the records that it writes. */
function clashMine_(seat, table) { return seat === 'admin' || (!!D.TABLES[table] && ownerOf_(D.TABLES[table]) === seat); }
function clashCount_(seat) {
  return clashDbs_(seat).reduce(function (n, db) {
    const open = column_(D.CLASHES(db), 'status').map(function (s) { return s === 'Open'; });
    if (db !== 'store' || seat === 'admin' || open.indexOf(true) === -1) return n + open.filter(Boolean).length;
    return n + column_(D.CLASHES(db), 'table').filter(function (t, i) { return open[i] && clashMine_(seat, t); }).length;
  }, 0);
}
function clashes_(b, me) {
  const out = [];
  clashDbs_(me.seat).forEach(function (db) {
    rows_(D.CLASHES(db)).forEach(function (c) {
      if (c.status !== 'Open' || !clashMine_(me.seat, c.table)) return;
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
    const cancel = row.data.cancel !== undefined, codes = {};
    column_(D.HISTORY(db), 'entryCode').forEach(function (x, i) { codes[x] = i + 2; });
    commit_({ table: row.table, operation: cancel ? 'cancel' : 'update', rec: rec, data: cancel ? {} : row.data, code: code, me: me, reason: cancel ? row.data.cancel : 'Chosen from two versions', at: row.madeAt, codes: codes, also: [], key: rec[D.TABLES[row.table].key] });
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
  newBlock_({ series: n.prefix, from: n.from, to: n.to, seat: me.seat, deviceId: me.deviceId, reservedAt: now_(), returned: [] });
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
  if (b.link && me.seat !== 'admin') throw fail_('NOT_ALLOWED', 'Upload the file here. Only Admin can add a Drive link.');
  const code = String(b.code || '');
  if (!/^[\w-]{16,60}$/.test(code)) throw fail_('BAD_INPUT', 'The file has no valid code of its own.');
  const sign = b.kind === 'signOff', table = sign ? 'Sign_Offs' : 'Vault_Documents', key = D.TABLES[table].key;
  if (me.onlyWaiting && !(Date.parse(b.at) <= me.endedAt + 60000)) throw fail_('SIGN_IN_REQUIRED', 'This file was added after another device signed in. Sign in here to send it.');
  const who = Object.assign({}, me, b.operator ? { operator: text_(b.operator, 60) } : {});
  const done = findRow_(table, 'recordId', code);
  if (done) return { state: 'already', key: done[key], record: view_(table, done, me.seat, readable_(table, me.seat)) };
  const dep = me.seat === 'admin' && Object.prototype.hasOwnProperty.call(D.VAULTS, b.department) ? b.department : me.seat;
  const folderKey = sign ? { gate: 'challans', store: 'slips', hr: 'compliance', admin: 'executive', purchase: 'orders', expense: 'vouchers' }[dep] : String(b.folder || '');
  if (!Object.prototype.hasOwnProperty.call(D.VAULTS[dep].folders, folderKey)) throw fail_('BAD_INPUT', 'Choose a vault folder.');
  if (String(b.reference || '')[0] === '@') {                         // a signature or a photo for an entry that got its number only now
    const owner = (sign ? ['Loans', 'Money_Moves', 'Reimbursements'] : ['Material_Inward', 'Material_Outward', 'Visitors', 'Vendor_Bills', 'Expenses']).filter(function (t) { return (D.TABLES[t].owner || D.TABLES[t].db) === me.seat || me.seat === 'admin'; })
      .map(function (t) { const r = findRow_(t, 'recordId', String(b.reference).slice(1)); return r && r[D.TABLES[t].key]; }).filter(Boolean)[0];
    if (!owner) throw fail_('BAD_INPUT', 'The entry that this ' + (sign ? 'signature' : 'photo') + ' belongs to was not saved.');
    b.reference = owner;
  }
  freshHr_(b, b);
  const ref = text_(b.reference, 80), title = text_(b.title, 120) || ref || 'Document';
  const data = sign
    ? { department: dep, documentType: b.documentType, reference: ref, signer: b.signer, signerRole: b.signerRole, summary: b.summary, signedAt: C.clean({ type: 't' }, b.at) || now_() }
    : { department: dep, folder: folderKey, title: title, category: b.category, reference: ref, expiry: b.expiry, note: b.note };
  Object.keys(data).forEach(function (k) { data[k] = C.clean(D.field(table, k), data[k]); });
  refuseBad_(C.validate(table, data));
  if (b.link) return keepFile_(linkedFile_(b.link), data, code, who, me, b.at);
  const own = dep === 'hr' && !sign ? personFolder_(folderKey, ref) : null;
  const file = own ? saveFile_(own, fileNumber_(data.category) + '_' + (data.category || title).replace(/ /g, '_'), b.file, MAX_FILE, code) : saveFile_(folder_(dep + '.' + folderKey), [ref, sign ? 'Signature ' + data.signer : title, C.todayIndia()].filter(String).join('_'), b.file, sign ? 2 * 1024 * 1024 : MAX_FILE, code);
  return keepFile_(file, data, code, who, me, b.at, sign);
}
function keepFile_(file, data, code, who, me, at, sign) {
  const table = sign ? 'Sign_Offs' : 'Vault_Documents', key = D.TABLES[table].key;
  data.fileId = file.getId();
  if (!sign) Object.assign(data, { fileName: text_(file.getName(), 300), fileType: text_(file.getMimeType(), 100), fileSize: file.getSize() }, data.department === 'expense' ? { fingerprint: hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, file.getBlob().getBytes())) } : {});      // the same photo at two expenses is found by it
  const rec = insert_(table, data, code, who, at);
  if (!sign && data.department === 'hr' && data.category === D.WORKER_FILES.photo) {        // a new photo needs a new card
    const w = findRow_('Employees', 'empId', data.reference);
    if (w && !w.cardReprint) storeMany_('Employees', [{ rec: w, data: { cardReprint: true } }], code, who, 'New photo ' + rec[key]);
  }
  audit_(who, sign ? 'SIGN_OFF' : 'FILE_SAVED', rec[key], D.VAULTS[data.department].name + ' vault: ' + file.getName(), code);
  return { state: 'saved', key: rec[key], record: view_(table, rec, me.seat, readable_(table, me.seat)) };
}
/** Only Admin can add a file that is already in Drive, because the portal then opens that file with the rights of the owner account. */
function linkedFile_(link) {
  const m = String(link).match(/^https:\/\/(?:drive|docs)\.google\.com\/(?:[^?#]*\/d\/|[^#]*[?&]id=)([\w-]{20,})/);
  if (!m) throw fail_('BAD_INPUT', 'Paste the link of one file from Google Drive, not of a folder.');
  let file;
  try { file = DriveApp.getFileById(m[1]); } catch (err) { throw fail_('BAD_INPUT', 'The portal account cannot open that file. Share it with the portal account first, or upload the file here.'); }
  if (file.isTrashed()) throw fail_('BAD_INPUT', 'That file is in the Drive bin.');
  if (['image/jpeg', 'image/png', 'application/pdf'].indexOf(file.getMimeType()) === -1) throw fail_('BAD_INPUT', 'Only JPG, PNG and PDF files can be added.');
  if (file.getSize() > MAX_FILE) throw fail_('BAD_INPUT', 'The file is larger than 10 MB.');
  if ([DriveApp.Access.ANYONE, DriveApp.Access.ANYONE_WITH_LINK].indexOf(file.getSharingAccess()) !== -1) throw fail_('BAD_INPUT', 'That file is open to anyone who has the link. Set its sharing to Restricted in Google Drive first.');
  return file;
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
  if (me.seat !== 'store' && me.mode !== D.MODES[me.seat][0]) throw fail_('NOT_ALLOWED', 'This is not available in ' + me.mode + ' mode.');      // a storekeeper needs the certificates
  const blob = DriveApp.getFileById(rec.fileId).getBlob();
  if (rec.department === 'hr') audit_(me, 'HR_FILE_OPENED', rec[D.TABLES[table].key], blob.getName());
  return { name: blob.getName(), type: blob.getContentType(), file: 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
}

// ---------------------------------------------------------------------------
// Log and health
// ---------------------------------------------------------------------------
const PAGE_EVENTS = ['LOCKED_IDLE', 'OFFLINE_UNLOCK', 'OFFLINE_ACCESS_REMOVED', 'EXPORT', 'PRINT', 'WAITING_SAVED_TO_FILE', 'WAITING_ENTRY_REMOVED', 'MESSAGE_TO_VENDOR'];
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
/**
 * Newest first, one page at a time. b.before is the last number of the page before. Dates are days in India.
 * The log grows by about 100,000 rows a year, so it is read from the end in steps, and one request looks at 20,000 rows at most.
 * next: where the next request continues. seen: how many events were looked at so far in this request. total: the size of the whole log.
 */
const LOG_STEP = 2500, LOG_MOST = 20000;
function auditLog_(b) {
  const find = text_(b.find, 60).toLowerCase(), cols = D.columns('Audit_Log'), sh = sheet_('Audit_Log'), total = Math.max(0, sh.getLastRow() - 1), size = Math.max(1, Math.min(1000, Number(b.size) || 200));
  const day = function (t) { return new Date(Date.parse(t) + 19800000).toISOString().slice(0, 10); };
  const wanted = function (r) {
    return (!b.seat || r.seat === b.seat) && (!b.username || r.username === b.username) && (!b.eventType || r.action === b.eventType) && (!b.from || day(r.time) >= b.from) && (!b.to || day(r.time) <= b.to) &&
      (!find || [r.operator, r.record, r.detail].join(' ').toLowerCase().indexOf(find) !== -1);
  };
  const page = [], start = Math.min(total, Number(b.before) > 0 ? Number(b.before) - 1 : total);
  let at = start, early = false;                                    // sheet row n + 1 holds event n
  while (at > 0 && page.length < size && start - at < LOG_MOST && !early) {
    const from = Math.max(1, at - LOG_STEP + 1), lines = sh.getRange(from + 1, 1, at - from + 1, cols.length).getValues();
    for (let i = lines.length - 1; i >= 0 && page.length < size; i--) {
      const r = toObject_(cols, lines[i], 0);
      if (b.from && day(r.time) < b.from) { early = true; break; }    // events stand in the order of time, so nothing older can match
      if (wanted(r)) page.push(r);
      at = from + i - 1;
    }
  }
  return { total: total, seen: start - at, next: at > 0 && !early ? at + 1 : null, actions: b.withActions ? column_('Audit_Log', 'action').filter(function (x, i, l) { return l.indexOf(x) === i; }).sort() : undefined,
    rows: page.map(function (r) { return { seq: r.seq, time: r.time, seat: r.seat, username: r.username, operator: r.operator, action: r.action, record: r.record, detail: r.detail }; }) };
}
function health_() {
  const used = DriveApp.getStorageUsed(), limit = DriveApp.getStorageLimit(), backup = backupsOf_('admin')[0];
  return { environment: ENVIRONMENT, gateway: D.VERSION, storageUsed: used, storageLimit: limit, storageWarning: limit > 0 && used / limit >= 0.8,
    jobs: rows_('Jobs').map(function (j) { return { job: j.job, lastRun: j.lastRun, result: j.result, detail: j.detail }; }), lastBackup: backup ? backup.getName() : '',
    records: D.DATABASES.map(function (db) { return { department: db, changes: Number(prop_('REV_' + db) || 0) }; }), openClashes: clashCount_('admin'), auditRows: json_('AUDIT_HEAD', { seq: 0 }).seq,
    seats: D.SEATS.map(function (d) { const s = json_('SYNC_' + d, null); return { seat: d, lastSync: s ? s.at : 0, waiting: s ? s.waiting : 0, page: s ? s.page : '', operator: s ? s.operator : '' }; }) };
}
/** Opens every vault folder once and checks that the main folder is still private. */
function testVault_() {
  const lines = D.DEPARTMENTS.map(function (dep) {
    let bad = '';
    try { [dep].concat(Object.keys(D.VAULTS[dep].folders).map(function (k) { return dep + '.' + k; })).forEach(function (k) { if (folder_(k).isTrashed()) throw fail_('X', 'A folder is in the Drive bin.'); }); } catch (err) { bad = err.code ? err.message : 'A folder cannot be opened.'; }
    return { department: dep, ok: !bad, detail: bad || 'All ' + Object.keys(D.VAULTS[dep].folders).length + ' folders open' };
  });
  try { checkPrivate_(folder_('root')); lines.push({ department: '', ok: true, detail: 'The main folder is private' }); } catch (err) { lines.push({ department: '', ok: false, detail: err.message }); }
  return { lines: lines };
}
/** The tables of the Admin database for a file on the computer of Admin. PIN hashes and file addresses are left out. The audit log has its own export. */
function adminExport_(b, me) {
  const out = {};
  tablesOf_('admin').filter(function (t) { return ['Audit_Log', D.HISTORY('admin'), D.CLASHES('admin'), 'Sessions'].indexOf(t) === -1; }).forEach(function (t) {
    const names = D.columns(t).filter(function (c) { return !c.secret; }).map(function (c) { return c.name; });
    out[t] = rows_(t).map(function (r) { const x = {}; names.forEach(function (n) { x[n] = r[n]; }); return x; });
  });
  audit_(me, 'EXPORT', 'Admin backup', Object.keys(out).length + ' tables');
  return { environment: ENVIRONMENT, savedAt: now_(), tables: out };
}
