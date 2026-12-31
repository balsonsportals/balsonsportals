// ===========================================================================
// PART 8e. Typing in Google Sheets
// ===========================================================================
/* The owner of the Google account can always type in the databases, and Google cannot forbid it. So an edit is not a record yet:
 * the old value is put back, and what was typed goes through the same checks, history and audit log as an entry of Admin in the portal. Then every portal gets it.
 * A new record is typed in the first free row below a table. It stays there, and no portal sees it, until every needed cell is filled. Then it is saved with its number in that row.
 * What is refused leaves the old value and a note on the cell. Rows and columns that were deleted or moved cannot be repaired from here: an e-mail goes out at once, and every night the
 * sheets are compared with the last backup and the history. Nothing is corrected silently.
 * Google calls sheetEdit and sheetChange itself after sheetsOn was run once by hand. Google never calls them for what this script or a portal writes. */
const ADD_TAB = 'ADD A RECORD', SHEET_ROWS = 500, SHEET_SAVES = 25,      // rows that are put back at once, and rows that are saved from one paste
  ADD_AT = { table: 4, save: 5, result: 6, first: 9 };
/* Tables whose records can be changed in the sheet, but not made there, and why. */
const NOT_MADE_HERE = { Settings: 'A setting can be changed here, but not added.', Kits: 'A kit is a list of items. Make it in the Store Portal.', Challans: 'A challan needs its sender and receiver. Make it in the Main Gate Portal.', Advances: 'An advance is made by its entry in Money_Moves (Money given).' };
/* These figures follow from others or are locked. They are changed only in the portals. */
const NOT_IN_SHEETS = ['Pay_Runs', 'Pay_Lines', 'Daily_Advances', 'Contract_Bills', 'Bill_Lines', 'Contract_Advances', 'Vault_Documents', 'Registrations'];
function sheetSeat_() { return { seat: 'admin', username: '', operator: 'Owner in Google Sheets', deviceId: 'google-sheets', mode: D.MODES.admin[0] }; }

/** Run by hand: switches the typing in Google Sheets on for all databases. Safe to run again, for example after a backup was put back. */
function sheetsOn() {
  checkOwner_();
  const text = withLock_(function () {
    if (oldTables_()) throw new Error('The databases still belong to an older version. Open a portal once, then run this again.');
    D.DATABASES.forEach(function (db) { sheetTriggers_(db); addTab_(db); });
    setProp_('SHEETS_ON', '1');
    audit_({ seat: 'system', operator: 'Google account owner' }, 'SHEET_EDITING_ON', 'Google Sheets', D.DATABASES.length + ' databases');
    return 'Typing in Google Sheets is ON for ' + D.DATABASES.length + ' databases. Every edit is checked and saved like an entry of Admin.';
  });
  console.log(text); return text;
}
/** Run by hand: switches it off. An edit in a sheet then stays unchecked until the nightly comparison finds it. */
function sheetsOff() {
  checkOwner_();
  const text = withLock_(function () {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (isSheetTrigger_(t)) ScriptApp.deleteTrigger(t); });
    D.DATABASES.forEach(function (db) { const s = book_(db).getSheetByName(ADD_TAB); if (s) book_(db).deleteSheet(s); });
    delProp_('SHEETS_ON');
    audit_({ seat: 'system', operator: 'Google account owner' }, 'SHEET_EDITING_OFF', 'Google Sheets', '');
    return 'Typing in Google Sheets is OFF. Please change records only in the portals.';
  });
  console.log(text); return text;
}
function isSheetTrigger_(t) { return ['sheetEdit', 'sheetChange'].indexOf(t.getHandlerFunction()) !== -1; }
/** The two triggers of one database. Those of a file that is not in use any more go away. */
function sheetTriggers_(db) {
  addTables_(db).forEach(function (t) { delProp_('OPEN_' + t); delete ENDS_[t]; if (openRows_(t, true).length) setProp_('OPEN_' + t, '1'); delete ENDS_[t]; newFormats_(t); });      // also after a backup was put back
  const id = prop_('DB_' + db), used = D.DATABASES.map(function (d) { return prop_('DB_' + d); });
  ScriptApp.getProjectTriggers().filter(isSheetTrigger_).forEach(function (t) { if (t.getTriggerSourceId() === id || used.indexOf(t.getTriggerSourceId()) === -1) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sheetEdit').forSpreadsheet(id).onEdit().create();
  ScriptApp.newTrigger('sheetChange').forSpreadsheet(id).onChange().create();
}
/** [good, words] for the daily check. */
function sheetsState_() {
  if (!prop_('SHEETS_ON')) return [true, 'off. Records are changed only in the portals'];
  const have = ScriptApp.getProjectTriggers().filter(isSheetTrigger_).map(function (t) { return t.getHandlerFunction() + t.getTriggerSourceId(); });
  const lost = D.DATABASES.filter(function (db) { return ['sheetEdit', 'sheetChange'].some(function (f) { return have.indexOf(f + prop_('DB_' + db)) === -1; }); });
  return [!lost.length, lost.length ? 'not watched: ' + lost.map(function (d) { return DB_NAME[d]; }).join(', ') + '. Run sheetsOn once more' : 'on for ' + D.DATABASES.length + ' databases'];
}

// ---------------------------------------------------------------------------
// One edit
// ---------------------------------------------------------------------------
/** Google calls this after a person has changed cells. Returns what was said, for the tests. */
function sheetEdit(e) {
  PROPS_ = null; BOOKS_ = {}; SHEETS_ = {};
  const db = D.DATABASES.filter(function (d) { return prop_('DB_' + d) === e.source.getId(); })[0], name = e.range.getSheet().getName();
  if (!db || (name !== ADD_TAB && (!D.TABLES[name] || D.TABLES[name].db !== db))) return '';
  let said = '';
  try {
    const open = stillOpen_(e, name, db); if (open) { toast_(e.source, open); return open; }
    said = patiently_(function () {
      const sh = book_(db).getSheetByName(name);      // never the sheet of the event: Google keeps what is written there apart, and the rest of the script would still read what was typed
      const wrong = strangeEditor_(e, db);
      if (name === ADD_TAB) return wrong ? wrong : addEdit_(e, sh, db);
      return editedTable_(e, sh, name, db, wrong);
    });
    if (name !== ADD_TAB && prop_('OPEN_' + name) === 'more') said = moreRows_(name, db, said);
  } catch (err) {
    console.error(err && err.stack ? err.stack : String(err));
    said = 'This edit could not be checked. Press Ctrl+Z, wait a minute and type it again.';
    alarm_('An edit could not be checked', 'Database ' + DB_NAME[db] + ', sheet ' + name + ', ' + e.range.getA1Notation() + '. The reason stands in the executions of the script.');
  }
  if (said) toast_(e.source, said);
  return said;
}
/** The portals may be saving at this moment. An edit waits for them, because it must not get lost. */
function patiently_(fn) {
  for (let n = 1; ; n++) { try { return withLock_(fn, true); } catch (err) { if (err.code !== 'BUSY' || n === 4) throw err; Utilities.sleep(1500 * n); } }
}
/** The databases belong to one account and are shared with nobody. Google does not always name the person, so then the sharing is looked at. */
function strangeEditor_(e, db) {
  let who = '';
  try { who = String(e.user && e.user.getEmail ? e.user.getEmail() : '').toLowerCase(); } catch (err) { /* not told */ }
  if (who === OWNER_EMAIL) return '';
  if (!who) { const f = DriveApp.getFileById(prop_('DB_' + db)); if (f.getSharingAccess() === DriveApp.Access.PRIVATE && !f.getEditors().length) return ''; }
  alarm_('Somebody else typed in a database', 'Database ' + DB_NAME[db] + '. The file must be shared with nobody. Open it, press Share and remove every other person. Then look at the audit log.');
  return 'Only the BALSONS account may type here. The change was not saved.';
}
function toast_(book, text) { try { book.toast(text, 'BALSONS', 12); } catch (err) { /* nobody is looking at the sheet any more */ } }
/** An e-mail to the owner, at most one of a kind in ten minutes, because Google allows 100 a day. It never holds a value. */
function alarm_(title, text) {
  const cache = CacheService.getScriptCache(), key = 'alarm ' + title;
  if (cache.get(key)) return; cache.put(key, '1', 600);
  try { MailApp.sendEmail(OWNER_EMAIL, 'BALSONS' + TAG + ': ' + title, text + '\n\nPress Ctrl+Z in the sheet when it was a mistake. The last backup is of 1 AM.\nThis e-mail is sent by the BALSONS gateway.'); } catch (err) { console.error('No e-mail: ' + err.message); }
}

/** Why a cell of this table cannot be typed over, or ''. */
function lockedCell_(table, c) {
  const t = D.TABLES[table]; if (['reversalOf', 'reversedBy'].indexOf(c.name) !== -1) return 'A reversal is made in the Expense Portal.';
  if (t.internal || OPEN_TABLES.indexOf(table) === -1) return 'This sheet is written by the portal only.';
  if (NOT_IN_SHEETS.indexOf(table) !== -1) return 'These records are changed only in the portal.';
  if (!t.fields.some(function (f) { return f.name === c.name; })) return c.heading + ' is filled by the portal.';
  if (c.name === t.key || c.secret) return c.heading + ' cannot be changed.';
  if (c.type === 'j') return c.heading + ' holds a list. Change it in the portal.';
  return '';
}
/** What a person typed, in the form of the dictionary: 5/1/2027 is 2027-01-05, yes is true. */
function typed_(c, v) {
  if (v instanceof Date) return fromCell_(c, v);
  if (c.type === 'b') { const s = String(v).trim().toLowerCase(); return ['yes', 'true', '1'].indexOf(s) !== -1 ? true : ['no', 'false', '0', ''].indexOf(s) !== -1 ? false : String(v); }
  const m = c.type === 'd' && String(v).trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : fromCell_(c, v);
}
function alike_(c, a, b) { const plain = function (v) { return c.type === 'b' ? !!v : v === undefined || v === null ? '' : v; }; return JSON.stringify(plain(a)) === JSON.stringify(plain(b)); }
function writeCell_(sh, row, cols, i, v) { sh.getRange(row, i + 1).setNumberFormat(isNumberCol_(cols[i]) ? '0.###' : '@').setValue(toCell_(cols[i], v)); }
function note_(sh, row, col, text) { try { const r = sh.getRange(row, col); if (text) r.setNote('BALSONS: ' + text); else if (String(r.getNote()).indexOf('BALSONS: ') === 0) r.clearNote(); } catch (err) { /* only a help */ } }
/** Rows without a number are no records. In the middle of a table they would stand in the way, so they leave; below the table their cells are emptied. */
function dropRows_(sh, table, rows) {
  const width = D.columns(table).length;
  rows.slice().sort(function (a, b) { return b - a; }).forEach(function (r) { sh.getRange(r, 1, 1, width).clearContent(); if (D.TABLES[table].key) note_(sh, r, keyAt_(table), ''); if (r < sh.getLastRow()) sh.deleteRow(r); });
  delete ENDS_[table];
}

function editedTable_(e, sh, table, db, wrong) {
  if (oldTables_()) { alarm_('An edit was made during an update', 'Database ' + DB_NAME[db] + ', sheet ' + table + ', ' + e.range.getA1Notation() + '. The new version of the portal is being put in. The edit was not checked.'); return 'The portal is being updated. Press Ctrl+Z and type it again in ten minutes.'; }
  const cols = D.columns(table), top = e.range.getRow(), left = e.range.getColumn(), high = e.range.getNumRows(), wide = e.range.getNumColumns(), single = high === 1 && wide === 1;
  if (left + wide - 1 > cols.length && String(sh.getRange(1, left + wide - 1).getValue()) === '') { const from = Math.max(left, cols.length + 1); sh.getRange(top, from, high, left + wide - from).clearContent(); }      // beside the table
  if (left > cols.length) return 'Nothing is kept beside a table. The cell was emptied.';
  const right = Math.min(cols.length, left + wide - 1);
  if (top === 1) {
    sh.getRange(1, left, 1, right - left + 1).setValues([cols.slice(left - 1, right).map(function (c) { return c.heading; })]);
    if (high === 1) return 'A heading cannot be changed. It was put back.';
  }
  if (single) return oneCell_(e, sh, table, db, cols, typedAt_(e, sh, table, cols[left - 1], top, left), left - 1, wrong);
  const total = sh.getLastRow(), idAt = cols.map(function (c) { return c.name; }).indexOf('recordId');
  if (!D.TABLES[table].internal && (left - 1 > idAt || right - 1 < idAt) && Math.max(2, top) <= total) {      // only new rows: they need no backup to compare with
    const from = Math.max(2, top), list = sh.getRange(from, idAt + 1, Math.min(high - (from - top), total - from + 1), 1).getValues().map(function (v, i) { return v[0] === '' ? from + i : 0; });
    if (list.every(Boolean)) return list.length > SHEET_ROWS ? 'Press Ctrl+Z now. At most ' + SHEET_ROWS + ' rows can be checked at once.' : newRows_(sh, table, db, list, wrong, true);
  }
  // The last rows of a table may have been cleared, so its end is not where the sheet ends now.
  const past = D.TABLES[table].internal ? null : past_(db), end = Math.max(sh.getLastRow(), past ? past.ids(table).length + 1 : 0), rows = []; for (let r = Math.max(2, top); r <= Math.min(top + high - 1, end); r++) rows.push(r);
  return rows.length ? manyCells_(e, sh, table, db, cols, rows, left - 1, right - 1, wrong, past) : '';
}

/** One cell. Google gives the value that stood there before. A person who types quickly makes a second edit before the first one was looked at, so the last value that counted is kept for some hours. */
function oneCell_(e, sh, table, db, cols, row, i, wrong) {
  const c = cols[i], t = D.TABLES[table], old = fromCell_(c, e.oldValue === undefined ? '' : e.oldValue), rec = rowAt_(table, row), cur = typed_(c, sh.getRange(row, i + 1).getValue());
  const others = cols.some(function (x, k) { return k !== i && x.type !== 'b' && rec[x.name] !== ''; });
  if (t.internal && !others && old === '') { dropRows_(sh, table, [row]); return 'This sheet is written by the portal only. The cell was emptied.'; }
  if (!t.internal && ((c.name !== 'recordId' && rec.recordId === '') || (c.name === 'recordId' && old === ''))) return newRows_(sh, table, db, [row], wrong, false);
  const cache = CacheService.getScriptCache(), key = 'cell ' + [table, t.internal ? row : c.name === 'recordId' ? row : rec.recordId, c.name].join(' '), kept = c.mask || c.secret ? null : JSON.parse(cache.get(key) || 'null');
  const made = t.internal ? null : JSON.parse(cache.get('made ' + rec.recordId) || 'null'), late = made && !kept && made[c.name] === print_(c, cur) ? told_(c, e) : undefined;      // a record that was typed in this sheet a moment ago
  if (made && !kept && made[c.name] === print_(c, cur)) {
    if (late === undefined || alike_(c, late, cur) || alike_(c, C.clean(c, late), cur)) return '';                                   // the record was saved with this value already
    return lateCell_(sh, table, rec, c, i, late, wrong, made, cache);
  }
  const was = kept && (t.internal || c.name === 'version' || kept.version === rec.version) ? kept.value : old;
  const keep = function (v, version) { if (!c.mask && !c.secret) cache.put(key, JSON.stringify({ value: v, version: version }), 21600); };
  if (alike_(c, cur, was)) { writeCell_(sh, row, cols, i, was); return e.value !== undefined && !alike_(c, typed_(c, e.value), cur) ? 'This cell was written again in the same moment. Look at it, and type the value once more if it is needed.' : ''; }      // typed back, or looked at already
  const back = function (why) {
    writeCell_(sh, row, cols, i, was); keep(was, c.name === 'version' ? was : rec.version); note_(sh, row, i + 1, why);
    audit_(sheetSeat_(), 'SHEET_EDIT_REFUSED', t.internal ? table : rec[t.key] || table, table + ', ' + c.heading + (c.mask || c.secret ? '' : ': ' + why.slice(0, 300)));
    return 'Not saved. ' + why;
  };
  const no = wrong || lockedCell_(table, c); if (no) return back(no);
  if (newerInPortal_(db, table, rec, c, cur, e)) return 'A portal has changed this cell in the same moment. The value of the portal counts.';
  if (cur === was || (c.type === 'b' && typeof cur !== 'boolean')) return back('Write YES or NO.');
  writeCell_(sh, row, cols, i, was); SpreadsheetApp.flush(); step_('checking the sheet edit');
  if (!alike_(c, rowAt_(table, row)[c.name], was)) throw new Error('The old value does not stand in the sheet again, so the new one cannot be checked.');
  const data = {}; data[c.name] = cur;
  try {
    const r = saveSheet_(table, rec, data);
    if (r.state !== 'saved') return back('Another change is waiting for a decision. Look under Two versions in the portal.');
    keep(r.record[c.name], r.version); note_(sh, row, i + 1, ''); if (made) { delete made[c.name]; cache.put('made ' + rec.recordId, JSON.stringify(made), 600); }
    return 'Saved: ' + r.key + ', ' + c.heading + '.';
  } catch (err) { if (!err.code) throw err; return back(err.message); }
}
/** An edit of a record as an entry of Admin. rec: as it was read; its cell stands with the old value again. */
function saveSheet_(table, rec, data) {
  const code = 'sheet-' + Utilities.getUuid();
  return saveOne_({ table: table, operation: 'update', recordId: rec.recordId, base: rec.version, data: data, reason: 'Typed in Google Sheets', at: now_() }, code, sheetSeat_(), {}, {});
}
/** Has a portal written this value after the person typed? Then the cell does not hold what was typed, and the history names the value. */
function newerInPortal_(db, table, rec, c, cur, e) {
  if (e.value === undefined || alike_(c, typed_(c, e.value), cur) || c.mask) return false;
  const at = []; column_(D.HISTORY(db), 'recordId').forEach(function (r, i) { if (r === rec.recordId) at.push(i + 2); });
  const last = rowsAt_(D.HISTORY(db), at.slice(-20)).filter(function (h) { return h.table === table && h.changes && h.changes[c.name] !== undefined; }).pop();
  if (!last) return false;
  const v = last.changes[c.name]; return alike_(c, last.operation === 'create' ? v : Array.isArray(v) ? v[1] : v, cur);
}

/** A paste, a fill or a cleared area. What stood there comes from the last backup and the history after it. */
function manyCells_(e, sh, table, db, cols, rows, a, b, wrong, past) {
  const t = D.TABLES[table], where = 'Database ' + DB_NAME[db] + ', sheet ' + table + ', ' + e.range.getA1Notation(), whole = a <= cols.map(function (c) { return c.name; }).indexOf('recordId') && b >= cols.map(function (c) { return c.name; }).indexOf('recordId');
  if (t.internal || rows.length > SHEET_ROWS) {
    alarm_(t.internal ? 'A protected sheet was changed' : 'Very many cells were changed at once', where + '. The portal cannot put this back by itself.');
    audit_(sheetSeat_(), 'SHEET_EDIT_REFUSED', table, 'Several cells at once, not put back');
    return 'Press Ctrl+Z now. ' + (t.internal ? 'This sheet is written by the portal only.' : 'At most ' + SHEET_ROWS + ' rows can be checked at once.');
  }
  if (!past) { alarm_('Several cells were changed', where + '. There is no backup yet to compare with.'); return 'Press Ctrl+Z now. Without a backup several cells cannot be checked. Change one cell at a time.'; }
  const now = rowsAt_(table, rows), ids = whole ? idsOf_(table, now, past) : null, extra = [], put = [], moved = [], ask = [], lost = [];
  now.forEach(function (rec) {
    const id = whole ? ids[rec._row] : rec.recordId, truth = id ? past.record(table, id) : null;
    if (!id) { extra.push(rec._row); return; }
    if (!truth) { lost.push(rec._row); return; }
    const data = {}, unknown = []; let differs = false, renew = false;
    for (let i = a; i <= b; i++) {
      const c = cols[i], cur = typed_(c, sh.getRange(rec._row, i + 1).getValue());
      if (c.name === 'rev') { renew = true; continue; }
      if (truth.unknown[c.name]) { unknown.push(c.name); continue; }
      if (alike_(c, cur, truth.rec[c.name])) { rec[c.name] = truth.rec[c.name]; continue; }
      data[c.name] = cur; rec[c.name] = truth.rec[c.name]; differs = true;
    }
    if (unknown.length && (whole || differs)) { lost.push(rec._row); if (whole) return; }
    if (whole || renew) rec.rev = nextRev_(db);                  // the change number itself is not in the history, so the record gets a new one and goes to its portals once more
    if (differs || whole || renew) put.push(rec);
    if (differs && !whole) ask.push({ rec: rec, data: data }); else if (differs) moved.push(rec._row);
  });
  if (put.length) { updateRows_(table, put); delete ENDS_[table]; }
  const saved = [], refused = [];
  if (moved.length) refused.push([moved[0], 'Whole rows are not deleted, moved or pasted here. Cancel a record in the portal, with a reason.']);
  ask.forEach(function (x, n) {
    const names = Object.keys(x.data), shut = wrong || names.map(function (k) { return lockedCell_(table, D.field(table, k) || cols.filter(function (c) { return c.name === k; })[0]); }).filter(Boolean)[0];
    if (shut) { refused.push([x.rec._row, shut]); return; }
    if (n >= SHEET_SAVES) { refused.push([x.rec._row, 'At most ' + SHEET_SAVES + ' rows are saved at once.']); return; }
    try { const r = saveSheet_(table, rowAt_(table, x.rec._row), x.data); if (r.state === 'saved') { saved.push(r.key); note_(sh, x.rec._row, a + 1, ''); } else refused.push([x.rec._row, 'Another change is waiting for a decision.']); }
    catch (err) { if (!err.code) throw err; refused.push([x.rec._row, err.message]); }
  });
  if (whole && !moved.length) put.forEach(function (r) { note_(sh, r._row, a + 1, ''); });      // Ctrl+Z after a deleted or cleared row
  refused.slice(0, 50).forEach(function (r) { note_(sh, r[0], a + 1, r[1]); });
  const fresh = extra.length ? newRows_(sh, table, db, extra, wrong, true) : '';
  if (refused.length) audit_(sheetSeat_(), 'SHEET_EDIT_REFUSED', table, C.many(refused.length, 'row') + ' put back');
  if (lost.length) alarm_('An edit could not be put back', where + ', row ' + lost.slice(0, 10).join(', ') + '. A private value in it was changed since the last backup, so the portal does not know it.');
  return [saved.length && 'Saved: ' + C.many(saved.length, 'record') + '.', whole && put.length && !moved.length && 'Nothing is lost: ' + C.many(put.length, 'row') + (put.length === 1 ? ' stands' : ' stand') + ' as before.', refused.length && 'Not saved: ' + C.many(refused.length, 'row') + '. ' + refused[0][1], fresh, lost.length && 'Press Ctrl+Z for row ' + lost.slice(0, 5).join(', ') + '.'].filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------
// What a record must look like: the last backup and every change after it
// ---------------------------------------------------------------------------
/** { record(table, id): { rec, unknown } or null, ids(table) in the order in which they were made, name } or null when there is no backup since the last restore. */
function past_(db) {
  const file = backupsOf_(db).filter(function (f) { return f.getDateCreated().getTime() > Number(prop_('RESTORED_' + db) || 0); })[0]; if (!file) return null;
  const book = SpreadsheetApp.openById(file.getId()), H = D.HISTORY(db), kept = {}, since = {};
  const old = function (table) {
    if (kept[table]) return kept[table];
    const sh = book.getSheetByName(table), last = sh ? sh.getLastRow() : 0, cols = D.columns(table), wide = sh ? Math.min(cols.length, sh.getMaxColumns()) : 0, out = { ids: [], by: {} };
    if (last > 1) sh.getRange(2, 1, last - 1, wide).getValues().forEach(function (l) { while (l.length < cols.length) l.push(''); const r = toObject_(cols, l, 0); if (r.recordId === '') return; out.ids.push(r.recordId); out.by[r.recordId] = r; });      // a row that was still being typed is no record
    return kept[table] = out;
  };
  const seen = book.getSheetByName(H).getLastRow(), end = sheet_(H).getLastRow(), hcols = D.columns(H);
  if (end > seen) sheet_(H).getRange(seen + 1, 1, end - seen, hcols.length).getValues().forEach(function (l) { const h = toObject_(hcols, l, 0), t = since[h.table] = since[h.table] || { made: [], by: {} }; if (h.operation === 'create' && !(old(h.table).by[h.recordId])) t.made.push(h.recordId); (t.by[h.recordId] = t.by[h.recordId] || []).push(h); });
  const news = function (table) { return since[table] || { made: [], by: {} }; };
  const record = function (table, id) {
    const start = old(table).by[id], list = news(table).by[id] || [], unknown = {}, t = D.TABLES[table];
    if (!start && (!list.length || list[0].operation !== 'create')) return null;
    const rec = Object.assign({}, start || {});
    if (list.some(function (h) { return !h.changes || h.changes.note === 'completed after an interruption'; })) return null;      // finished after an interruption: the history does not hold the values
    list.forEach(function (h) {
      const first = h.operation === 'create' && !start;
      if (first) t.fields.forEach(function (c) { rec[c.name] = c.start !== undefined ? c.start : c.type === 'b' ? false : ''; if (h.changes[c.name] === undefined && (c.name === t.key || /^Imported/.test(h.reason))) unknown[c.name] = true; });
      Object.keys(h.changes).forEach(function (k) {
        const c = D.field(table, k), v = h.changes[k]; if (!c) return;
        if (c.mask || c.secret || v === '(private)' || v === '(erased)' || (!first && !Array.isArray(v))) { unknown[k] = true; return; }
        rec[k] = first ? (c.start !== undefined && v === '' ? c.start : C.clean(c, v)) : v[1];
      });
      Object.assign(rec, { recordId: id, version: h.version, entryCode: h.entryCode }, h.operation === 'number' ? {} : { updatedAt: h.savedAt, seat: h.seat, operator: h.operator }, first ? { createdAt: h.savedAt } : {});
    });
    return { rec: rec, unknown: unknown };
  };
  return { name: file.getName(), record: record, ids: function (table) { return old(table).ids.concat(news(table).made); }, historyRows: seen, lastEntry: seen > 1 ? String(book.getSheetByName(H).getRange(seen, hcols.map(function (c) { return c.name; }).indexOf('entryCode') + 1).getValue()) : '' };
}
/**
 * Compares every record with the last backup and the history after it, and looks that it can reach its portal. It reads only.
 * [words], each with a table, a record number and a column, never with a value.
 */
function sheetCheck_(dbs) {
  const out = [], done = { records: 0, from: [], open: [] };
  (dbs || D.DATABASES).forEach(function (db) {
    const head = Number(prop_('REV_' + db) || 0), past = past_(db), H = D.HISTORY(db); if (past) done.from.push(past.name);
    if (past && past.historyRows > 1 && String(rowAt_(H, past.historyRows).entryCode) !== past.lastEntry) out.push(H + ': rows were deleted, added or sorted');
    tablesOf_(db).filter(function (t) { return D.TABLES[t].key; }).forEach(function (table) {
      const cols = D.columns(table), t = D.TABLES[table], seen = {}, list = rows_(table);
      openRows_(table).forEach(function (r) { done.open.push(table + ' row ' + r._row); });
      list.forEach(function (r) {
        const name = table + ' ' + (r[t.key] || 'row ' + r._row); done.records++;
        if (!r.recordId) { out.push(table + ' row ' + r._row + ': no record, typed by hand'); return; }
        if (seen[r.recordId]) out.push(name + ': stands there twice'); seen[r.recordId] = true;
        if (!(r.rev > 0 && r.rev <= head)) out.push(name + ': does not reach the portal, its change number is wrong');
        const x = past ? past.record(table, r.recordId) : null;
        if (!x) { if (past && past.ids(table).indexOf(r.recordId) === -1) out.push(name + ': stands in no history'); return; }
        const bad = cols.filter(function (c) { return c.name !== 'rev' && !x.unknown[c.name] && !alike_(c, r[c.name], x.rec[c.name]); }).map(function (c) { return c.heading; });
        if (bad.length) out.push(name + ': ' + bad.slice(0, 3).join(', ') + ' changed, and no entry of a portal says so');
      });
      if (past) past.ids(table).forEach(function (id) { if (id && !seen[id]) { const x = past.record(table, id); out.push(table + ' ' + (x && x.rec[t.key] || 'a record') + ': the row was deleted'); } });
    });
  });
  return { bad: out, records: done.records, from: done.from, open: done.open };
}
/** The comparison for the daily check. What looks wrong while a portal saves is looked at once more while nobody can. */
function sheetsAgree_() {
  let r = sheetCheck_(); if (r.bad.length) r = withLock_(function () { return sheetCheck_(); });
  return [!r.bad.length, r.bad.length ? C.many(r.bad.length, 'difference') + ': ' + r.bad.slice(0, 5).join('; ') + (r.bad.length > 5 ? ' and more' : '') : r.records + ' records are as the portal wrote them' + (r.from.length < D.DATABASES.length ? ', without a backup to compare for ' + (D.DATABASES.length - r.from.length) : '') + (r.open.length ? '. Typed, but not finished and in no portal: ' + r.open.slice(0, 5).join(', ') + (r.open.length > 5 ? ' and more' : '') : '')];
}
/** Before a new backup is made, so that no edit by hand slips into it unseen. */
function sheetsBeforeBackup_() { const r = sheetsAgree_(); if (!r[0]) throw new Error(r[1].slice(0, 900)); return { detail: r[1] }; }

// ---------------------------------------------------------------------------
// Rows, columns and sheets that were added, deleted or moved
// ---------------------------------------------------------------------------
function sheetChange(e) {
  if (['INSERT_ROW', 'REMOVE_ROW', 'INSERT_COLUMN', 'REMOVE_COLUMN', 'REMOVE_GRID', 'INSERT_GRID', 'OTHER'].indexOf(String(e.changeType)) === -1) return '';      // EDIT comes to sheetEdit, and colours do no harm
  PROPS_ = null; BOOKS_ = {}; SHEETS_ = {};
  const db = D.DATABASES.filter(function (d) { return prop_('DB_' + d) === e.source.getId(); })[0]; if (!db) return '';
  let bad = [];
  try { bad = patiently_(function () { if (oldTables_()) return []; const l = shape_(db); if (l.length) audit_(sheetSeat_(), 'SHEET_SHAPE_CHANGED', DB_NAME[db], l.join('. ').slice(0, 800)); return l; }); } catch (err) { console.error(err && err.stack || String(err)); bad = ['The sheets could not be checked: ' + (err && err.message || err)]; }
  if (!bad.length) return '';
  alarm_('Rows, columns or sheets were changed by hand', 'Database ' + DB_NAME[db] + '.\n' + bad.slice(0, 20).join('\n'));
  const say = 'Press Ctrl+Z now. ' + bad[0]; toast_(e.source, say); return say;
}
/** What is wrong with the form of the tables of one database. Empty rows between the records are taken out at once, because they hold nothing. */
function shape_(db) {
  const book = book_(db), out = [], past = past_(db);
  tablesOf_(db).forEach(function (table) {
    const sh = book.getSheetByName(table), cols = D.columns(table), heads = cols.map(function (c) { return c.heading; }); if (!sh) { out.push('The sheet ' + table + ' is missing.'); return; }
    const have = sh.getRange(1, 1, 1, Math.min(heads.length, sh.getMaxColumns())).getValues()[0].map(String), at = heads.map(function (h, i) { return h !== have[i]; }).indexOf(true);
    if (at !== -1) { out.push(table + ': the column ' + heads[at] + ' is not at its place.'); return; }
    if (!D.TABLES[table].key) return;
    const ids = column_(table, 'recordId'), key = column_(table, D.TABLES[table].key), empty = []; ids.forEach(function (id, i) { if (id === '' && key[i] === '') empty.push(i + 2); });
    if (empty.length) dropRows_(sh, table, empty.filter(function (r) { return sh.getRange(r, 1, 1, cols.length).getValues()[0].every(function (v) { return v === ''; }); }));
    if (!past) return; const lost = past.ids(table).filter(function (id) { return id && ids.indexOf(id) === -1; });
    if (lost.length) { const names = lost.slice(0, 5).map(function (id) { const x = past.record(table, id); return x && x.rec[D.TABLES[table].key] || 'a record'; }); out.push(table + ': ' + C.many(lost.length, 'row') + ' deleted, ' + names.join(', ') + '.'); }
  });
  return out;
}

// ---------------------------------------------------------------------------
// The tab for new records
// ---------------------------------------------------------------------------
/** The tables that take a new record from this tab: those that Admin may write and that need no list. */
function addTables_(db) { return tablesOf_(db).filter(function (t) { return OPEN_TABLES.indexOf(t) !== -1 && NOT_IN_SHEETS.indexOf(t) === -1 && !D.TABLES[t].fields.some(function (c) { return c.type === 'j' && c.req; }) && !NOT_MADE_HERE[t]; }); }
function addFields_(table) { const t = D.TABLES[table]; return t.fields.filter(function (c) { return c.type !== 'j' && c.type !== 't' && !c.secret && !(c.name === t.key && t.series && t.series !== 'ITEM') && ['status', 'reversalOf', 'reversedBy'].indexOf(c.name) === -1; }); }
/** A new record from the sheet, as it goes to the portal. The time of coming in, which the portals need, is now. */
function addNow_(table, data) { const now = now_(), out = {}; D.TABLES[table].fields.forEach(function (c) { if (c.type === 't' && c.req) out[c.name] = now; }); return { table: table, operation: 'create', data: Object.assign(out, data), at: now }; }
function addHint_(c) {
  const what = c.one ? 'Choose from the list' : c.type === 'd' ? 'Date, for example 2027-01-31' : c.type === 'b' ? 'YES or NO' : c.type === 'q' ? 'Number, or TBD' : c.type === 'n' || c.type === 'm' ? 'Number' : c.link ? 'The number of a record in ' + [c.link, c.or].filter(Boolean).join(' or ') : '';
  return [c.req ? 'Needed' : '', what].filter(String).join('. ');
}
function addTab_(db) {
  const book = book_(db); let sh = book.getSheetByName(ADD_TAB); if (!sh) sh = book.insertSheet(ADD_TAB);
  sh.getRange(1, 1, 8, 3).setNumberFormat('@').setValues([[ADD_TAB, '', ''], ['Choose a table, fill in the fields, then tick Save. The portal checks the record, gives it its number and sends it to every portal. You can also type a new record in the first free row below its table.', '', ''], ['', '', ''], ['Table', '', 'Choose from the list'], ['Save', '', 'Tick when everything is filled in'], ['Result', '', ''], ['', '', ''], ['Field', 'Value', 'What to write']]);
  sh.getRange(ADD_AT.table, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(addTables_(db), true).setAllowInvalid(false).build());
  sh.getRange(ADD_AT.save, 2).setNumberFormat('General').insertCheckboxes(); [230, 320, 380].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); }); sh.getRange(1, 1).setFontWeight('bold'); sh.getRange(8, 1, 1, 3).setFontWeight('bold');
  clearAdd_(sh);
}
function clearAdd_(sh) { const n = Math.max(1, sh.getLastRow() - ADD_AT.first + 1); sh.getRange(ADD_AT.first, 1, n, 3).clearDataValidations().clearContent(); }
function addEdit_(e, sh, db) {
  const row = e.range.getRow(), col = e.range.getColumn(), table = String(sh.getRange(ADD_AT.table, 2).getValue()), result = function (text) { sh.getRange(ADD_AT.result, 2).setValue(text); return text; };
  if (e.range.getNumRows() * e.range.getNumColumns() !== 1 || col !== 2 || (row !== ADD_AT.table && row !== ADD_AT.save)) return '';
  const known = addTables_(db).indexOf(table) !== -1, fields = known ? addFields_(table) : [], codeKey = 'ADD_CODE_' + db;
  if (row === ADD_AT.table) {
    clearAdd_(sh); sh.getRange(ADD_AT.save, 2).setValue(false); setProp_(codeKey, 'sheet-' + Utilities.getUuid()); if (!known) return result(table ? 'Choose a table from the list.' : '');
    sh.getRange(ADD_AT.first, 1, fields.length, 3).setNumberFormat('@').setValues(fields.map(function (c) { return [c.heading + (c.req ? ' *' : ''), '', addHint_(c)]; }));
    fields.forEach(function (c, i) { const list = c.one || (c.type === 'b' ? ['YES', 'NO'] : null); if (list) sh.getRange(ADD_AT.first + i, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build()); });
    return result('Fill in the fields, then tick Save.');
  }
  if (String(sh.getRange(ADD_AT.save, 2).getValue()).toUpperCase() !== 'TRUE') return '';
  sh.getRange(ADD_AT.save, 2).setValue(false); if (!known) return result('Choose a table first.');
  if (oldTables_()) return result('The portal is being updated. Try again in ten minutes.');
  const cells = sh.getRange(ADD_AT.first, 2, fields.length, 1).getValues(), data = {}; let bad = '';
  fields.forEach(function (c, i) { const v = typed_(c, cells[i][0]); if (cells[i][0] === '' || v === '') return; if (c.type === 'b' && typeof v !== 'boolean') bad = c.heading + ': write YES or NO.'; data[c.name] = v; });
  if (bad) return result('Not saved. ' + bad); if (!Object.keys(data).length) return result('Not saved. Fill in the fields first.');
  if (!prop_(codeKey)) setProp_(codeKey, 'sheet-' + Utilities.getUuid());
  try {
    const r = saveOne_(addNow_(table, data), prop_(codeKey), sheetSeat_(), {}, {});
    setProp_(codeKey, 'sheet-' + Utilities.getUuid()); sh.getRange(ADD_AT.first, 2, fields.length, 1).clearContent();
    return result('Saved as ' + r.key + ' in ' + table + ', ' + indiaTime_() + '.');
  } catch (err) { if (!err.code) throw err; return result('Not saved. ' + err.message); }
}
