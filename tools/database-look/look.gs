/**
 * BALSONS v2027: the look of the database sheets.
 *
 * This small script changes how the databases LOOK and nothing else: colours, column widths, row heights, frozen heading,
 * status colours, a front page "BALSONS" and a reminder before typing.
 * It never writes in a table. It never touches a heading, a value, a number format, or the order of rows, columns and tables,
 * because the portals read the tables by row and column. Before and after the work it takes a fingerprint of every table and compares the two.
 * It prints the names of tables and counts only, never a record.
 *
 * Run by hand in Apps Script: lookTEST gives the look, offTEST takes it away again, checkTEST only takes the fingerprints. The same three exist for LIVE.
 * Run the look again after a version that brings a new table or column. It can be run as often as wanted, and leaves a database alone that has this look already.
 */
function lookTEST() { return run_('TEST', dress_); }
function offTEST() { return run_('TEST', plain_); }
function checkTEST() { return run_('TEST', check_); }
function lookLIVE() { return run_('LIVE', dress_); }
function offLIVE() { return run_('LIVE', plain_); }
function checkLIVE() { return run_('LIVE', check_); }

const COVER = 'BALSONS';
const FONT = 'Inter', INK = '#22313A', SOFT = '#6B7880', RED = '#E03C3C', LINE = '#E3E8EB';
const TONE = { ok: ['#DDF3E4', '#17663A'], todo: ['#FDEFCF', '#8A5A00'], bad: ['#FBDDDD', '#A61C1C'], info: ['#DCE9FA', '#1A4C93'], off: ['#E9ECEE', '#66727A'] };
const LOOK = '5';      // raise it after a change of the look, so that every database gets it again
const REMIND = 'BALSONS: every entry typed here is checked like an entry in the portals.';
const REMINDS = [REMIND, 'BALSONS: only look here. Make every change in the portals.'];      // the second is the reminder of look 3

function run_(env, work) {
  if (!BOOKS[env]) throw new Error('The addresses of the ' + env + ' sheets are not in this copy of the script.');
  const out = ['BALSONS DATABASE LOOK, ' + env], t0 = Date.now(), stamp = BALSONS_DICTIONARY.VERSION + ' look ' + LOOK;
  Object.keys(BOOKS[env]).forEach(function (db) {
    const book = SpreadsheetApp.openById(BOOKS[env][db]), name = PLAN.books[db].title + (env === 'TEST' ? ' (TEST)' : '');
    if (book.getName() !== name) throw new Error('STOPPED. This is not ' + name + '. Nothing was changed in it.');
    const noted = book.createDeveloperMetadataFinder().withKey('BALSONS_LOOK').find();
    if (work === dress_ && noted.some(function (n) { return n.getValue() === stamp; })) { out.push('ALREADY DONE | ' + name); return; }
    if (work !== check_ && Date.now() - t0 > 120000) { out.push('NOT YET | ' + name + ' | run the same function once more, Google ends every run after 6 minutes'); return; }
    const tables = book.getSheets().filter(function (s) { return PLAN.tables[s.getName()] && PLAN.tables[s.getName()].db === db; });
    const before = tables.map(print_);
    work(book, db, env, tables, out);
    if (work !== check_) noted.forEach(function (n) { n.remove(); });
    if (work === dress_) book.addDeveloperMetadata('BALSONS_LOOK', stamp);
    SpreadsheetApp.flush();
    const after = book.getSheets().filter(function (s) { return PLAN.tables[s.getName()]; }).map(print_);
    const changed = before.filter(function (b, i) { return !after[i] || b.mark !== after[i].mark; });
    out.push((changed.length ? 'LOOK AGAIN | ' : 'PASS | ') + name + ' | ' + tables.length + ' tables, ' + before.reduce(function (n, b) { return n + b.rows; }, 0) + ' rows, '
      + (changed.length ? 'not the same before and after, perhaps because a portal saved in that moment: ' + changed.map(function (c) { return c.name; }).join(', ') : 'records, headings and number formats the same before and after') + ' | ' + Math.round((Date.now() - t0) / 1000) + ' s');
  });
  console.log(out.join('\n'));
  return out.join('\n');
}
function check_() {}
/** The fingerprint of a table: its size, every value and every number format. */
function print_(sh) {
  const r = sh.getLastRow(), c = sh.getLastColumn(), body = r && c ? sh.getRange(1, 1, r, c) : null;
  const text = JSON.stringify([sh.getName(), r, c, sh.getMaxRows(), sh.getMaxColumns(), body ? body.getValues() : [], body ? body.getNumberFormats() : []]);
  return { name: sh.getName(), rows: Math.max(0, r - 1), mark: Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)) };
}

function dress_(book, db, env, tables, out) {
  tables.forEach(function (sh) {
    const p = PLAN.tables[sh.getName()], wide = sh.getLastColumn(), heads = wide ? sh.getRange(1, 1, 1, wide).getValues()[0] : [];
    if (!wide || p.cols.some(function (c, i) { return i < wide && c[0] !== heads[i]; })) { out.push('LEFT ALONE | ' + sh.getName() + ' | its headings are not the ones of the dictionary'); return; }
    table_(sh, p);
  });
  cover_(book, db, env, tables);
}
function letter_(n) { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; }

function table_(sh, p) {
  undress_(sh, PLAN.tables[sh.getName()]);
  sh.protect().setDescription(REMIND).setWarningOnly(true);
  const c = PLAN.colours[p.seat], most = sh.getMaxColumns(), rows = sh.getMaxRows(), last = letter_(most), at = function (i) { return p.cols[i] || ['', 140, 'left', '']; };
  sh.setTabColor(c.dark).setHiddenGridlines(true);
  // Whole columns, so that rows which the portals add later look the same.
  sh.getRange('A:' + last).setFontFamily(FONT).setFontSize(10).setFontColor(INK).setVerticalAlignment('middle').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP).setBorder(null, null, null, null, null, true, LINE, SpreadsheetApp.BorderStyle.SOLID);
  groups_(most, function (i) { return at(i)[2]; }).forEach(function (g) { sh.getRange(letter_(g.from) + ':' + letter_(g.to)).setHorizontalAlignment(g.v); });
  groups_(most, function (i) { return at(i)[1]; }).forEach(function (g) { sh.setColumnWidths(g.from, g.to - g.from + 1, g.v); });
  groups_(most, function (i) { return at(i)[3]; }).forEach(function (g) {
    if (g.v === 'tech') sh.getRange(letter_(g.from) + ':' + letter_(g.to)).setFontColor(SOFT).setFontSize(9);
    if (g.v === 'key') sh.getRange(letter_(g.from) + ':' + letter_(g.to)).setFontWeight('bold').setFontColor(c.dark);
  });
  sh.setRowHeights(2, rows - 1, 27);
  const head = sh.getRange(1, 1, 1, most);
  head.setBackground(c.dark).setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP).setBorder(null, null, true, null, null, null, RED, SpreadsheetApp.BorderStyle.SOLID_THICK);
  sh.setRowHeight(1, 46);
  sh.setColumnGroupControlPosition(SpreadsheetApp.GroupControlTogglePosition[at(0)[3] === 'tech' ? 'AFTER' : 'BEFORE']);      // Google refuses the button on the left of column A
  groups_(most, function (i) { return at(i)[3] === 'tech'; }).forEach(function (g) {
    if (!g.v) return;
    sh.getRange(1, g.from, 1, g.to - g.from + 1).setBackground('#66737B');
    sh.getRange(letter_(g.from) + ':' + letter_(g.to)).shiftColumnGroupDepth(1);
  });
  if (p.cols.some(function (x) { return x[3] === 'tech'; })) sh.collapseAllColumnGroups();
  sh.setFrozenRows(1);
  sh.setFrozenColumns(p.freeze);
  const rules = [], rule = function (range, formula, back, ink, bold) {
    const b = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(formula).setRanges([range]).setBackground(back);
    if (ink) b.setFontColor(ink);
    if (bold) b.setBold(true);
    rules.push(b.build());
  };
  p.cols.forEach(function (x, i) {
    const l = letter_(i + 1), whole = sh.getRange(l + ':' + l);
    if (x[4]) Object.keys(x[4]).forEach(function (tone) { rule(whole, '=OR(' + x[4][tone].map(function (w) { return '$' + l + '1="' + w + '"'; }).join(',') + ')', TONE[tone][0], TONE[tone][1], true); });
    if (x[3] === 'tbd') rule(whole, '=$' + l + '1="TBD"', TONE.todo[0], TONE.todo[1], true);
  });
  rule(sh.getRange('A:' + last), '=AND(ROW()>1,ISODD(ROW()),$A1<>"")', c.light);
  sh.setConditionalFormatRules(rules);
}
/** Neighbouring columns with the same value, so that few calls are needed. Counts from 1. */
function groups_(n, value) { const out = []; for (let i = 0; i < n; i++) { const v = value(i), g = out[out.length - 1]; if (g && g.v === v) g.to = i + 1; else out.push({ v: v, from: i + 1, to: i + 1 }); } return out; }

/** Takes away what table_ gives. Number formats stay, so clearFormat is never used. */
function undress_(sh, p) {
  const mine = sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).filter(function (x) { return REMINDS.indexOf(x.getDescription()) >= 0; });
  if (!mine.length) return;                                      // it has no look yet
  sh.clearConditionalFormatRules();
  const most = sh.getMaxColumns();
  for (let i = 1; i <= most; i++) if (!p.cols[i - 1] || p.cols[i - 1][3] === 'tech') for (let d = sh.getColumnGroupDepth(i); d > 0; d--) sh.getColumnGroup(i, d).remove();      // only these are ever grouped, and each question costs time
  sh.showColumns(1, most);
  sh.setFrozenColumns(0);
  sh.getRange('A:' + letter_(most)).setFontFamily(null).setFontSize(10).setFontColor(null).setFontWeight(null).setBackground(null).setHorizontalAlignment(null).setVerticalAlignment(null).setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW).setBorder(false, false, false, false, false, false);
  mine.forEach(function (x) { x.remove(); });
}
function plain_(book, db, env, tables) {
  tables.forEach(function (sh) {
    undress_(sh, PLAN.tables[sh.getName()]);
    sh.setTabColor(null).setHiddenGridlines(false);
    sh.setColumnWidths(1, sh.getMaxColumns(), 100).setRowHeights(1, sh.getMaxRows(), 21);
    sh.getRange(1, 1, 1, sh.getMaxColumns()).setFontWeight('bold');
  });
  const old = book.getSheetByName(COVER);
  if (old) book.deleteSheet(old);
}

function cover_(book, db, env, tables) {
  const b = PLAN.books[db], c = PLAN.colours[db], old = book.getSheetByName(COVER);
  if (old) book.deleteSheet(old);
  const sh = book.insertSheet(COVER, 0), list = [];
  b.parts.forEach(function (part) {
    list.push([part.title, '', part.by, part.seat]);
    tables.filter(function (t) { return PLAN.tables[t.getName()].part === part.id; }).forEach(function (t) { list.push([t, PLAN.tables[t.getName()].about, '', part.seat]); });
  });
  const first = 9, end = first + list.length, all = end + 1;
  if (sh.getMaxColumns() > 5) sh.deleteColumns(6, sh.getMaxColumns() - 5);
  if (sh.getMaxRows() > all) sh.deleteRows(all + 1, sh.getMaxRows() - all);
  sh.setHiddenGridlines(true).setTabColor(RED);
  [28, 230, 500, 170, 28].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.getRange(1, 1, all, 5).setFontFamily(FONT).setFontSize(10).setFontColor(INK).setVerticalAlignment('middle').setBackground('#FFFFFF');
  sh.setRowHeight(1, 14).setRowHeight(2, 46).setRowHeight(3, 34).setRowHeight(4, 14).setRowHeight(5, 40).setRowHeight(6, 50).setRowHeight(7, 16).setRowHeight(8, 34);
  sh.getRange('C2').setValue(PLAN.company).setFontSize(17).setFontWeight('bold').setVerticalAlignment('bottom');
  sh.getRange('C3').setValue(PLAN.tagline).setFontColor(SOFT).setVerticalAlignment('top');
  sh.getRange('D2').setValue(env).setFontSize(13).setFontWeight('bold').setHorizontalAlignment('center').setFontColor(env === 'LIVE' ? TONE.ok[1] : TONE.todo[1]).setBackground(env === 'LIVE' ? TONE.ok[0] : TONE.todo[0]);
  sh.getRange('D3').setValue(env === 'LIVE' ? 'Real records' : 'Only for trying').setHorizontalAlignment('center').setVerticalAlignment('top').setFontColor(SOFT);
  sh.getRange('B5:D5').setBackground(c.dark).setFontColor('#FFFFFF').setBorder(null, null, true, null, null, null, RED, SpreadsheetApp.BorderStyle.SOLID_THICK);
  sh.getRange('B5').setValue(' ' + b.name).setFontSize(14).setFontWeight('bold');
  sh.getRange('C5').setValue(b.about);
  sh.getRange('B6').setValue(' Before you type').setFontWeight('bold').setFontColor(TONE.todo[1]);
  sh.getRange('C6').setValue('What you type in a table is checked and saved like an entry of Admin. A wrong value is put back. Type a new record in the first free row below its table, or on the sheet ADD A RECORD. Never sort, never delete rows, never move columns. If it happens, press Ctrl+Z at once.' + (b.secret ? ' Do not share this file: it holds ' + b.secret + '.' : ' Do not share this file.')).setWrap(true);
  sh.getRange('C6:D6').merge();
  sh.getRange('B6:D6').setBackground(TONE.todo[0]);
  sh.getRange('B8:D8').setValues([[' Table', 'What it holds', 'Written in']]).setFontWeight('bold').setFontColor(SOFT).setBorder(null, null, true, null, null, null, LINE, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  list.forEach(function (l, i) {
    const row = first + i, k = PLAN.colours[l[3]];
    if (typeof l[0] === 'string') {
      sh.setRowHeight(row, 32);
      sh.getRange(row, 2, 1, 3).setValues([[' ' + l[0], '', l[2]]]).setBackground(k.light).setFontColor(k.dark).setFontWeight('bold');
      return;
    }
    const name = l[0].getName();
    sh.setRowHeight(row, 27);
    sh.getRange(row, 2).setRichTextValue(SpreadsheetApp.newRichTextValue().setText(' ' + name.replace(/_/g, ' ')).setLinkUrl('#gid=' + l[0].getSheetId()).setTextStyle(SpreadsheetApp.newTextStyle().setForegroundColor(k.dark).setUnderline(false).setBold(true).build()).build());
    sh.getRange(row, 3).setValue(l[1]);
    sh.getRange(row, 2, 1, 3).setBorder(null, null, true, null, null, null, LINE, SpreadsheetApp.BorderStyle.SOLID);
  });
  sh.insertImage(Utilities.newBlob(Utilities.base64Decode(LOGO), 'image/png', 'BALSONS.png'), 2, 2, 8, 2).setWidth(174).setHeight(75);
  sh.protect().setDescription(REMIND).setWarningOnly(true);
  book.setActiveSheet(sh);
}
