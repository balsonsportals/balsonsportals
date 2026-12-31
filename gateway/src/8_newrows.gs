// ===========================================================================
// PART 8f. New records typed in Google Sheets
// ===========================================================================
/* Tables whose records can be changed in the sheet, but not made there, and why. */
const NOT_MADE_HERE = { Settings: 'A setting can be changed here, but not added.', Kits: 'A kit is a list of items. Make it in the Store Portal.', Challans: 'A challan needs its sender and receiver. Make it in the Main Gate Portal.', Advances: 'An advance is made by its entry in Money_Moves (Money given).' };
/** The tables that take a new record from this tab: those that Admin may write and that need no list. */
function addTables_(db) { return tablesOf_(db).filter(function (t) { return OPEN_TABLES.indexOf(t) !== -1 && NOT_IN_SHEETS.indexOf(t) === -1 && !D.TABLES[t].fields.some(function (c) { return c.type === 'j' && c.req; }) && !NOT_MADE_HERE[t]; }); }
function addFields_(table) { const t = D.TABLES[table]; return t.fields.filter(function (c) { return c.type !== 'j' && c.type !== 't' && !c.secret && !(c.name === t.key && t.series && t.series !== 'ITEM') && ['status', 'reversalOf', 'reversedBy'].indexOf(c.name) === -1; }); }
/** A new record from the sheet, as it goes to the portal. The time of coming in, which the portals need, is now. */
function addNow_(table, data) { const now = now_(), out = {}; D.TABLES[table].fields.forEach(function (c) { if (c.type === 't' && c.req) out[c.name] = now; }); return { table: table, operation: 'create', data: Object.assign(out, data), at: now }; }
/** Why this table takes no new record in the sheet, or ''. */
function noNew_(table) {
  const t = D.TABLES[table]; if (addTables_(t.db).indexOf(table) !== -1) return '';
  if (t.internal || OPEN_TABLES.indexOf(table) === -1) return 'This sheet is written by the portal only.';
  return NOT_MADE_HERE[table] || (t.fields.some(function (c) { return c.type === 'j' && c.req; }) && NOT_IN_SHEETS.indexOf(table) === -1 ? 'A record of this kind holds a list of lines. Make it in the portal.' : 'These records are made only in the portal.');
}
function needed_(table, data) { return addFields_(table).filter(function (c) { return c.req && c.start === undefined && data[c.name] === undefined; }); }
function print_(c, v) { return sha256_(JSON.stringify(c.type === 'b' ? !!v : v === undefined || v === null ? '' : v)).slice(0, 16); }
/** What Google says that the person typed in one cell. Google names a date by its day number. */
function told_(c, e) {
  if (e.value === undefined) return undefined;
  if (c.type === 'd' && /^\d{5}(\.\d+)?$/.test(String(e.value))) return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(e.value)) * 86400000).toISOString().slice(0, 10);
  return typed_(c, e.value);
}
/** The free rows below a table are plain text, so that Google does not turn 5/1/2027 into the first of May. Rows with records are not touched. */
function newFormats_(table) {
  const sh = sheet_(table), cols = D.columns(table), from = end_(table).last + 1, n = sh.getMaxRows() - from + 1; if (n < 1) return;
  for (let i = 0; i < cols.length;) { let k = i; while (k + 1 < cols.length && isNumberCol_(cols[k + 1]) === isNumberCol_(cols[i])) k++; sh.getRange(from, i + 1, n, k - i + 1).setNumberFormat(isNumberCol_(cols[i]) ? '0.###' : '@'); i = k + 1; }
}
/** The rows below the records in which something stands. all: also when nobody has noted that such rows are there. */
function openRows_(table, all) {
  if (!all && !prop_('OPEN_' + table)) return [];
  const sh = sheet_(table), cols = D.columns(table), at = cols.map(function (c) { return c.name; }).indexOf('recordId'), total = sh.getLastRow(); if (total < 2) return [];
  const ids = sh.getRange(2, at + 1, total - 1, 1).getValues(); let n = ids.length; while (n && ids[n - 1][0] === '') n--;
  if (n === ids.length) return [];
  return sh.getRange(n + 2, 1, ids.length - n, cols.length).getValues().map(function (l, i) { return l.some(function (v) { return v !== ''; }) ? toObject_(cols, l, n + 2 + i) : null; }).filter(Boolean);
}
/** What stands in a new row: { data, wrong: words, filled: headings of cells that only the portal fills }. Those cells are emptied, also the record code of a copied row. */
function newData_(sh, table, row) {
  const cols = D.columns(table), mine = addFields_(table).map(function (c) { return c.name; }), out = { data: {}, wrong: '', filled: [] };
  sh.getRange(row, 1, 1, cols.length).getValues()[0].forEach(function (v, i) {
    const c = cols[i]; if (v === '') return;
    if (mine.indexOf(c.name) === -1) { sh.getRange(row, i + 1).clearContent(); out.filled.push(c.heading); return; }
    const x = typed_(c, v); if (x === '') return;
    if (c.type === 'b' && typeof x !== 'boolean') out.wrong = c.heading + ': write YES or NO.';
    out.data[c.name] = x;
  });
  return out;
}
/** The usual case, without holding up the portals: one cell of a new row was typed, and other needed cells are still empty. Returns the words for the person, or '' when the full way is needed. */
function stillOpen_(e, table, db) {
  if (table === ADD_TAB || prop_('OPEN_' + table) === 'more' || e.range.getNumRows() * e.range.getNumColumns() !== 1 || oldTables_() || noNew_(table)) return '';
  const row = e.range.getRow(), c = D.columns(table)[e.range.getColumn() - 1]; if (row < 2 || !c || !addFields_(table).some(function (f) { return f.name === c.name; })) return '';
  const sh = book_(db).getSheetByName(table), cols = D.columns(table), total = sh.getLastRow(); if (row > total) return '';
  const lines = sh.getRange(row, 1, total - row + 1, cols.length).getValues(), at = cols.map(function (x) { return x.name; }).indexOf('recordId');
  if (lines.some(function (l) { return l[at] !== ''; }) || lines[0][e.range.getColumn() - 1] === '') return '';
  const data = {}; addFields_(table).forEach(function (f) { const v = lines[0][cols.indexOf(cols.filter(function (x) { return x.name === f.name; })[0])]; if (v !== '') data[f.name] = v; });
  const need = needed_(table, data); if (!need.length || strangeEditor_(e, db)) return '';
  setProp_('OPEN_' + table, '1');                                 // always: an edit that ends just now may be taking it away
  return waiting_(sh, table, row, need);
}
function waiting_(sh, table, row, need) {
  const list = need.slice(0, 6).map(function (c) { return c.heading; }).join(', ');
  const pick = need.filter(function (c) { return c.one && c.one.length < 30; }).map(function (c) { return '\n' + c.heading + ': ' + c.one.join(', ') + '.'; }).join('');
  note_(sh, row, keyAt_(table), 'Not saved yet. Still needed: ' + list + '.' + pick);
  return 'New row ' + row + ' is not saved yet. Still needed: ' + list + '.';
}
function keyAt_(table) { return D.columns(table).map(function (c) { return c.name; }).indexOf(D.TABLES[table].key) + 1; }

/** Rows below everything that were just emptied: a note of an unfinished row goes with it. */
function emptied_(sh, table, from, to) {
  if (!prop_('OPEN_' + table)) return;
  const last = Math.min(to, sh.getMaxRows()); if (last >= from) sh.getRange(from, keyAt_(table), last - from + 1, 1).clearNote();
  if (!openRows_(table, true).length) delProp_('OPEN_' + table); delete ENDS_[table];
}
/** New rows, each from its first cell to the saved record. rows: their numbers. pasted: a row that is an exact copy of a record waits until something in it is changed. */
function newRows_(sh, table, db, rows, wrong, pasted) {
  const no = wrong || noNew_(table); if (no) { dropRows_(sh, table, rows); return 'No new record was made. ' + no; }
  if (!prop_('OPEN_' + table)) setProp_('OPEN_' + table, '1'); delete ENDS_[table];
  const list = rows.slice().sort(function (a, b) { return a - b; }), saved = [], open = [], codes = {}, empty = []; let more = 0, twins = null;
  // A row that moves takes the others along.
  const move = function (from, to) { if (from === to || from + 1 === to) return from; sh.moveRows(sh.getRange(from, 1), to); delete ENDS_[table]; const now = to > from ? to - 1 : to; for (let k = 0; k < list.length; k++) if (list[k] === from) list[k] = now; else if (from < list[k] && list[k] < to) list[k]--; else if (to <= list[k] && list[k] < from) list[k]++; open.forEach(function (o) { if (from < o.row && o.row < to) o.row--; else if (to <= o.row && o.row < from) o.row++; }); return now; };
  for (let n = 0; n < list.length; n++) {
    const x = newData_(sh, table, list[n]), filled = x.filled.length ? ' ' + x.filled.slice(0, 3).join(', ') + (x.filled.length === 1 ? ' is' : ' are') + ' filled by the portal.' : '';
    if (!Object.keys(x.data).length) { empty.push(n); if (filled && !pasted) open.push({ row: 0, text: 'The cell was emptied.' + filled }); continue; }
    if (list[n] <= end_(table).last) move(list[n], sh.getLastRow() + 1);                           // typed between the records: new rows stand below them
    const need = needed_(table, x.data);
    if (need.length) { open.push({ row: list[n], need: need, text: filled }); continue; }
    let why = x.wrong;
    if (!why && pasted) { twins = twins || twins_(table); const same = twins[twin_(table, x.data)]; if (same) why = 'It is the same as ' + same + '. Change what is different, then it is saved.'; }
    if (!why && saved.length >= SHEET_SAVES) { more++; continue; }
    const was = list[n];
    if (!why) try {
      const row = move(was, end_(table).last + 1); PLACE_ = { table: table, row: row };
      const code = 'sheet-' + Utilities.getUuid(), r = saveOne_(addNow_(table, x.data), code, sheetSeat_(), codes, {});
      if (PLACE_) throw new Error('The new record did not take the row ' + row + ' of ' + table + '.');
      saved.push(r.key); note_(sh, row, keyAt_(table), ''); if (twins) twins[twin_(table, x.data)] = r.key;
      if (!pasted) { const rec = rowAt_(table, row), made = {}; D.TABLES[table].fields.forEach(function (c) { made[c.name] = print_(c, rec[c.name]); }); CacheService.getScriptCache().put('made ' + rec.recordId, JSON.stringify(made), 600); }
    } catch (err) { if (!err.code) throw err; why = err.message; } finally { PLACE_ = null; }
    if (why && list[n] !== was) move(list[n], was + 1);                                            // refused: back to where the person is typing
    if (why) open.push({ row: list[n], text: filled, why: why });
  }
  const gone = empty.map(function (n) { return list[n]; }); if (gone.length) { dropRows_(sh, table, gone); open.forEach(function (o) { o.row -= gone.filter(function (r) { return r < o.row; }).length; }); }
  open.forEach(function (o) { if (o.need) o.text = waiting_(sh, table, o.row, o.need) + o.text; else if (o.why) { note_(sh, o.row, keyAt_(table), 'Not saved yet. ' + o.why); o.text = 'New row ' + o.row + ' is not saved yet. ' + o.why + o.text; } });
  delete ENDS_[table]; const left = openRows_(table).length; if (!left) { delProp_('OPEN_' + table); if (openRows_(table, true).length) setProp_('OPEN_' + table, '1'); } else setProp_('OPEN_' + table, more ? 'more' : '1'); delete ENDS_[table];
  const waits = open.filter(function (o) { return o.row; }).length;
  return [saved.length === 1 ? 'Saved as ' + saved[0] + '.' : saved.length ? 'Saved: ' + saved.length + ' new records, ' + saved[0] + ' to ' + saved[saved.length - 1] + '.' : '', waits > 1 ? waits + ' new rows are not saved yet, each has a note. ' + open.filter(function (o) { return o.row; })[0].text : open.length ? open[0].text : ''].filter(Boolean).join(' ');
}
/** The rest of a long paste, in small steps, so that the portals can save in between. */
function moreRows_(table, db, said) {
  const t0 = Date.now(), before = {}; let n = 0, last = said;
  while (prop_('OPEN_' + table) === 'more' && Date.now() - t0 < 200000) {
    const text = patiently_(function () { const rows = openRows_(table).map(function (r) { return r._row; }), mark = rows.length; if (!mark || before[mark]) { setProp_('OPEN_' + table, mark ? '1' : ''); return ''; } before[mark] = true; return newRows_(book_(db).getSheetByName(table), table, db, rows, '', true); });
    n++; if (text) last = text;
  }
  return n ? last + (prop_('OPEN_' + table) === 'more' ? ' More rows wait. Change any cell of this sheet to go on.' : '') : said;
}
function twin_(table, data) { return JSON.stringify(addFields_(table).filter(function (c) { return c.name !== D.TABLES[table].key; }).map(function (c) { const v = data[c.name]; return c.type === 'b' ? !!v : v === undefined || v === '' ? (c.start === undefined ? '' : c.start) : v; })); }
function twins_(table) { const out = {}; rows_(table).forEach(function (r) { if (r.status !== 'Cancelled' && r.recordId) out[twin_(table, r)] = r[D.TABLES[table].key]; }); return out; }

/** Google tells the row in which the person typed. A portal may have added a record since, and then the new row stands lower. */
function typedAt_(e, sh, table, c, row, col) {
  const v = told_(c, e); if (v === undefined || v === '' || D.TABLES[table].internal || !prop_('OPEN_' + table) || alike_(c, typed_(c, sh.getRange(row, col).getValue()), v)) return row;
  const there = openRows_(table).filter(function (r) { return r._row > row && alike_(c, typed_(c, r[c.name]), v); })[0]; return there ? there._row : row;
}
/** The person typed on while the record was being saved, and the saved row was written over that cell. Google still says what it was. */
function lateCell_(sh, table, rec, c, i, value, wrong, made, cache) {
  const why = wrong || lockedCell_(table, c) || (c.type === 'b' && typeof value !== 'boolean' ? 'Write YES or NO.' : ''), data = {}; data[c.name] = value;
  const no = function (text) { note_(sh, rec._row, i + 1, text); return 'Not saved. ' + text; }; if (why) return no(why);
  try {
    const r = saveSheet_(table, rec, data); if (r.state !== 'saved') return no('Another change is waiting for a decision. Look under Two versions in the portal.');
    delete made[c.name]; cache.put('made ' + rec.recordId, JSON.stringify(made), 600); cache.put('cell ' + [table, rec.recordId, c.name].join(' '), JSON.stringify({ value: c.mask || c.secret ? '' : r.record[c.name], version: r.version }), 21600); note_(sh, rec._row, i + 1, '');
    return 'Saved: ' + r.key + ', ' + c.heading + '.';
  } catch (err) { if (!err.code) throw err; return no(err.message); }
}
/**
 * Which records stood in rows that were typed over as a whole: { row: record code or '' }. The records stand in the order in which they were made, so the nearest record above tells it.
 * Rows without a record code in between are rows that a person is typing.
 */
function idsOf_(table, now, past) {
  const ids = column_(table, 'recordId'), all = past.ids(table), at = {}, mine = {}, out = {}, used = {}, left = []; all.forEach(function (id, i) { at[id] = i; });
  now.forEach(function (r) { mine[r._row] = true; }); const there = {}; ids.forEach(function (id, i) { if (id !== '' && !mine[i + 2]) there[id] = true; });
  const free = function (id) { return id !== undefined && id !== '' && at[id] !== undefined && !there[id] && !used[id]; };
  now.forEach(function (r) {
    let k = -1, steps = 0; for (let row = r._row - 1; row > 1; row--) { if (mine[row]) { steps++; continue; } const id = ids[row - 2]; if (id && at[id] !== undefined) { k = at[id]; break; } }
    const guess = all[k + 1 + steps], id = free(guess) ? guess : free(r.recordId) ? r.recordId : ''; out[r._row] = id; if (id) used[id] = true; else if (guess !== undefined) left.push(r._row);
  });
  const lost = all.filter(free); if (left.length && lost.length === left.length) left.forEach(function (row, i) { out[row] = lost[i]; });      // records that were not made in the order of their rows
  return out;
}
