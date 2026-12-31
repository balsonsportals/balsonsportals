/* Typing in Google Sheets: every edit goes through the checks of the portal, or the old value comes back. Every name and number here is invented. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readyGoogle, OWNER } from './google-emulator.mjs';
import { tool, vendor, whole, row, change, fine, PUNE } from './purchase-data.mjs';

const D = createRequire(import.meta.url)('../shared/dictionary.js');
const col = (table, name) => D.columns(table).findIndex(c => c.name === name) + 1, at = (g, table, key, value) => g.table(table).findIndex(r => r[key] === value) + 2;
const db = t => D.TABLES[t].db, cell = (g, table, r, name) => g.sheet(db(table), table).getRange(r, col(table, name)), note = (g, table, r, name) => cell(g, table, r, name).getNote();
const type = (g, table, r, name, value, o) => g.typeCells(db(table), table, r, col(table, name), [[value]], o);
const state = g => JSON.parse(g.run('JSON.stringify(sheetCheck_())')), clean = g => assert.deepEqual(state(g).bad, []);
const history = (g, table, id) => g.table(D.HISTORY(db(table))).filter(h => h.table === table && h.recordId === id), audits = (g, action) => g.table('Audit_Log').filter(a => a.action === action);
const PHONE = '90000' + '0000', SECRET = 'QWER' + '0009911';      // in two parts, so that the scan for real numbers stays strict
const START = readyGoogle({ purchase: true, sheets: true });

test('R-VI-01 One cell typed in a sheet becomes a normal change by Admin, with checks, version, history and audit, and a bad value goes back', () => {
  const g = START, id = tool(g, { qty: 5, bin: 'A1' }), r = at(g, 'Tools', 'itemId', id), before = row(g, 'Tools', 'itemId', id);
  assert.match(type(g, 'Tools', r, 'bin', 'B7'), /^Saved: /);
  const now = row(g, 'Tools', 'itemId', id), h = history(g, 'Tools', now.recordId).pop();
  assert.deepEqual([now.bin, now.version, now.seat, now.operator, now.rev > before.rev], ['B7', before.version + 1, 'admin', 'Owner in Google Sheets', true]);
  assert.deepEqual([h.changes, h.reason, h.seat], [{ bin: ['A1', 'B7'] }, 'Typed in Google Sheets', 'admin']);
  assert.ok(audits(g, 'ENTERED_BY_ADMIN').some(a => a.record === id)); clean(g);
  assert.match(type(g, 'Tools', r, 'category', 'Nonsense'), /^Not saved\. /); assert.equal(cell(g, 'Tools', r, 'category').getValue(), now.category);
  assert.match(note(g, 'Tools', r, 'category'), /^BALSONS: /); assert.equal(row(g, 'Tools', 'itemId', id).version, now.version);
  assert.match(type(g, 'Tools', r, 'name', ''), /^Not saved/); assert.equal(row(g, 'Tools', 'itemId', id).name, now.name);
  assert.match(type(g, 'Tools', r, 'minPar', 'lots'), /^Not saved/); assert.equal(row(g, 'Tools', 'itemId', id).minPar, now.minPar);
  assert.ok(audits(g, 'SHEET_EDIT_REFUSED').length >= 3); clean(g);
  assert.match(type(g, 'Tools', r, 'name', 'Test wrench long'), /^Saved/); assert.equal(note(g, 'Tools', r, 'name'), '');
  assert.equal(g.run('checkAudit_({ from: 1 }).intact'), true);
});

test('R-VI-01 A value typed in a sheet reaches the portal with the next sync, dates and yes or no are understood', () => {
  const g = START, v = vendor(g, { name: 'Sheet Sample Vendor', gstin: '' }), r = at(g, 'Vendors', 'vendorId', v), o = whole(g), k = at(g, 'Purchase_Orders', 'orderId', o.id);
  assert.match(type(g, 'Vendors', r, 'phone', PHONE + '9'), /^Saved/); assert.equal(row(g, 'Vendors', 'vendorId', v).phone, PHONE + '9');
  assert.ok(JSON.stringify(g.as('purchase', 'changes', { since: {}, epochs: {}, full: D.DATABASES })).includes(PHONE + '9'));
  assert.equal(g.run("typed_({ type: 'd' }, '5/1/2027')"), '2027-01-05'); assert.equal(g.run("typed_({ type: 'b' }, 'Yes')"), true);
  assert.match(type(g, 'Purchase_Orders', k, 'total', 1), /^Not saved/); assert.match(type(g, 'Purchase_Orders', k, 'status', 'Draft'), /^Not saved/); clean(g);
});

test('R-VI-01 A wrong e-mail or GSTIN of a vendor is refused in the sheet as in the portal, and the history holds what was there before', () => {
  const g = START, v = vendor(g, { name: 'Sheet Check Vendor', email: '', gstin: PUNE }), r = at(g, 'Vendors', 'vendorId', v), now = () => row(g, 'Vendors', 'vendorId', v), one = now().version;
  assert.match(type(g, 'Vendors', r, 'email', 'not an address'), /^Not saved\. E-mail/); assert.match(type(g, 'Vendors', r, 'gstin', PUNE.slice(0, 14) + 'X'), /^Not saved\. GSTIN/);
  assert.deepEqual([now().email, now().gstin, now().version], ['', PUNE, one]);
  assert.match(type(g, 'Vendors', r, 'contact', 'Sheet Tester'), /^Saved/); assert.deepEqual(history(g, 'Vendors', now().recordId).pop().changes, { contact: ['', 'Sheet Tester'] }); clean(g);
});

test('R-VI-02 Numbers, technical columns, sign-ins, history, audit log and pay tables cannot be typed over', () => {
  const g = START, id = tool(g), r = at(g, 'Tools', 'itemId', id), before = JSON.stringify(row(g, 'Tools', 'itemId', id));
  for (const [name, v] of [['itemId', 'X-1'], ['recordId', 'abc'], ['version', 99], ['rev', 1], ['entryCode', 'x'], ['updatedAt', 'x'], ['operator', 'Somebody']]) assert.match(type(g, 'Tools', r, name, v), /^Not saved/, name);
  assert.equal(JSON.stringify(row(g, 'Tools', 'itemId', id)), before);
  for (const [t, name] of [['Seats', 'username'], ['Audit_Log', 'detail'], ['Counters', 'nextNumber'], ['Store_History', 'reason'], ['Change_History_Store', 'reason']]) if (D.TABLES[t]) {
    const was = cell(g, t, 2, name).getValue(); assert.match(type(g, t, 2, name, 7), /written by the portal only/, t); assert.deepEqual(cell(g, t, 2, name).getValue(), was, t); }
  assert.equal(g.run('checkAudit_({ from: 1 }).intact'), true);
  for (const t of ['Pay_Runs', 'Daily_Advances', 'Contract_Bills']) assert.match(g.run(`lockedCell_('${t}', D.TABLES['${t}'].fields[1])`), /only in the portal/);
  assert.match(g.typeCells('store', 'Tools', 1, 3, [['Other heading']]), /heading cannot be changed/); assert.equal(g.sheet('store', 'Tools').getRange(1, 3).getValue(), D.columns('Tools')[2].heading); clean(g);
});

test('R-VI-03 The same edit reported twice is saved once, and two quick edits end with the last one', () => {
  const g = START, id = tool(g, { bin: 'A1' }), r = at(g, 'Tools', 'itemId', id), v = () => row(g, 'Tools', 'itemId', id);
  const e = type(g, 'Tools', r, 'bin', 'C3', { later: true }); assert.match(g.hear('store', 'EDIT', e), /^Saved/); const one = v().version;
  assert.equal(g.hear('store', 'EDIT', e), ''); assert.equal(v().version, one);
  const a = type(g, 'Tools', r, 'bin', 'D1', { later: true }), b = type(g, 'Tools', r, 'bin', 'D2', { later: true });
  g.hear('store', 'EDIT', a); g.hear('store', 'EDIT', b); assert.deepEqual([v().bin, v().version], ['D2', one + 1]); clean(g);
  // a refused edit and a second one before the first was looked at: the refused value is never taken for the old one
  const c = type(g, 'Tools', r, 'category', 'Wrong 1', { later: true }), d = type(g, 'Tools', r, 'category', 'Wrong 2', { later: true }), was = 'Hardware & Fasteners';
  g.hear('store', 'EDIT', c); g.hear('store', 'EDIT', d); assert.equal(v().category, was); clean(g);
});

test('R-VI-03 A portal and a sheet that change the same record in the same moment lose nothing silently', () => {
  const g = START, id = tool(g, { bin: 'A1' }), r = at(g, 'Tools', 'itemId', id), v = () => row(g, 'Tools', 'itemId', id);
  let e = type(g, 'Tools', r, 'bin', 'S1', { later: true }); cell(g, 'Tools', r, 'bin').setValue('A1');       // the portal read the record before the typing and wrote it after it
  change(g, 'store', 'Tools', v(), { bin: 'P1' }); assert.match(g.hear('store', 'EDIT', e), /portal/); assert.equal(v().bin, 'P1'); clean(g);
  e = type(g, 'Tools', r, 'bin', 'S2', { later: true }); change(g, 'store', 'Tools', v(), { spec: 'New spec' });       // the portal writes the typed value along with its own change
  assert.match(g.hear('store', 'EDIT', e), /^Saved/); assert.deepEqual([v().bin, v().spec], ['S2', 'New spec']); clean(g);
});

test('R-VI-01 Several cells at once: each row is checked, what is refused comes back from the backup and the history', () => {
  const g = START, ids = ['P', 'Q', 'R'].map(x => tool(g, { name: 'Paste ' + x, bin: x + '1' })), r = at(g, 'Tools', 'itemId', ids[0]), v = i => row(g, 'Tools', 'itemId', ids[i]);
  const said = g.typeCells('store', 'Tools', r, col('Tools', 'bin'), [['N1'], ['N2'], ['N3']]); assert.match(said, /^Saved: 3 records/); assert.deepEqual([0, 1, 2].map(i => v(i).bin), ['N1', 'N2', 'N3']); clean(g);
  const w = g.typeCells('store', 'Tools', r, col('Tools', 'category'), [['Bad'], [v(1).category], ['']]); assert.match(w, /Not saved: 2 rows/); assert.equal(v(0).category, 'Hardware & Fasteners'); assert.equal(v(2).category, 'Hardware & Fasteners'); clean(g);
  const wide = D.columns('Tools').length, was = [0, 1, 2].map(i => JSON.stringify({ ...v(i), rev: 0 }));
  assert.match(g.typeCells('store', 'Tools', r, 1, Array.from({ length: 3 }, () => Array(wide).fill(''))), /Whole rows/); assert.deepEqual([0, 1, 2].map(i => JSON.stringify({ ...v(i), rev: 0 })), was); clean(g);
  // Ctrl+Z after a row was deleted: Google tells of a whole row that was typed, and it is right again
  const sh = g.sheet('store', 'Tools'), back = sh.getRange(r, 1, 1, wide).getValues(); assert.notEqual(sh.getRange(r, 1).getNote() || '', '');
  const undo = g.typeCells('store', 'Tools', r, 1, back); assert.match(undo, /Nothing is lost: 1 row stands as before/); assert.doesNotMatch(undo, /Not saved/); assert.equal(sh.getRange(r, 1).getNote() || '', ''); assert.equal(JSON.stringify({ ...v(0), rev: 0 }), was[0]); clean(g);
  assert.match(g.typeCells('store', 'Tools', r, col('Tools', 'version'), [[1, 1], [1, 1]]), /Not saved/); clean(g);
  assert.match(g.typeCells('admin', 'Audit_Log', 2, 1, [[1, 2], [3, 4]]), /Ctrl\+Z/); assert.ok(g.mails.some(m => /protected sheet/i.test(m.subject)));
});

test('R-VI-01 A value beside a table is no record and is taken away; below a table that takes no typed record too', () => {
  const g = readyGoogle({ sheets: true }), n = g.table('Audit_Log').length;
  assert.match(type(g, 'Audit_Log', n + 2, 'detail', 'By hand'), /only/); assert.equal(g.sheet('admin', 'Audit_Log').getRange(n + 2, col('Audit_Log', 'detail')).getValue(), '');
  if (g.sheet('store', 'Tools').getMaxColumns() > D.columns('Tools').length) { g.typeCells('store', 'Tools', 3, D.columns('Tools').length + 1, [['aside']]); assert.equal(g.sheet('store', 'Tools').getRange(3, D.columns('Tools').length + 1).getValue(), ''); }
  tool(g); clean(g);
});

test('R-VI-01 The tab ADD A RECORD makes a complete record with its own number, once', () => {
  const g = START, sh = g.sheet('store', 'ADD A RECORD'), put = (r, v) => g.typeCells('store', 'ADD A RECORD', r, 2, [[v]]), result = () => sh.getRange(6, 2).getValue(), n = () => g.table('Vendors').length, was = n();
  assert.match(put(4, 'Vendors'), /Fill in/); const labels = sh.getRange(9, 1, 30, 1).getValues().map(l => l[0]), fill = (name, v) => put(9 + labels.findIndex(l => l.replace(' *', '') === D.field('Vendors', name).heading), v);
  assert.match(put(5, true), /^Not saved/); fill('name', 'Tab Sample Vendor'); fill('phone', PHONE + '8'); assert.match(put(5, true), /^Saved as VEN/); assert.match(result(), /^Saved as VEN/);
  assert.equal(n(), was + 1); const v = row(g, 'Vendors', 'name', 'Tab Sample Vendor'); assert.deepEqual([v.version, v.operator, history(g, 'Vendors', v.recordId).length], [1, 'Owner in Google Sheets', 1]);
  assert.match(put(5, true), /^Not saved/); assert.equal(n(), was + 1); clean(g);
  assert.ok(!sh.rules['4,2'].list.some(t => ['Seats', 'Audit_Log', 'Pay_Runs', 'Settings'].includes(t)));
});

test('R-VI-02 Only the BALSONS account may type, and a shared database is reported', () => {
  const g = readyGoogle({ sheets: true }), id = tool(g, { bin: 'A1' }), r = at(g, 'Tools', 'itemId', id);
  assert.match(type(g, 'Tools', r, 'bin', 'X', { user: 'other@example.com' }), /Only the BALSONS account/); assert.equal(row(g, 'Tools', 'itemId', id).bin, 'A1');
  assert.match(type(g, 'Tools', r, 'bin', 'Y', { user: '' }), /^Saved/); g.files[g.props.DB_store].editors = [{}]; g.cache = {};
  assert.match(type(g, 'Tools', r, 'bin', 'Z', { user: '' }), /Only the BALSONS account/); assert.equal(row(g, 'Tools', 'itemId', id).bin, 'Y'); assert.ok(g.mails.some(m => m.to === OWNER && /Somebody else/.test(m.subject))); clean(g);
});

test('R-VI-04 The history names the person and the old value, and private values never stand in it, in the audit log or in an e-mail', () => {
  const g = START, t = Object.keys(D.TABLES).filter(x => D.TABLES[x].db === 'hr' && D.TABLES[x].key && D.TABLES[x].fields.some(c => c.mask))[0], m = D.TABLES[t].fields.find(c => c.mask), w = g.table(t)[0], r = 2;
  assert.ok(w, 'a sample worker'); const said = type(g, t, r, m.name, SECRET); const text = JSON.stringify([g.table('Audit_Log'), g.table(D.HISTORY('hr')), g.mails]);
  assert.ok(!text.includes(SECRET), said); clean(g);
});

test('R-VI-04 Deleted rows, moved columns and values changed while nobody watched are found and reported', () => {
  const g = readyGoogle({ sheets: true }), id = tool(g, { bin: 'A1' }); g.run('dailyBackup()'); clean(g); const r = at(g, 'Tools', 'itemId', id), sh = g.sheet('store', 'Tools'), was = sh.cells[r - 1].slice();
  assert.equal(g.changed('store', 'FORMAT'), ''); assert.equal(g.changed('store', 'INSERT_GRID'), '');
  sh.deleteRow(r); assert.match(g.changed('store', 'REMOVE_ROW'), new RegExp('Ctrl\\+Z.*' + id)); assert.ok(g.mails.some(m => m.body.includes(id))); assert.match(state(g).bad.join(), /row was deleted/);
  sh.cells.splice(r - 1, 0, was); clean(g); for (const open of ['none', 'Tools', 'Vendors']) { sh.cells.splice(2, 0, []); assert.match(g.changed('store', 'INSERT_ROW', open), /^The empty row was taken out/, open); clean(g); assert.equal(g.changed('store', 'INSERT_ROW', open), ''); }
  g.cache = {}; sh.cells[0].reverse(); assert.match(g.changed('store', 'REMOVE_COLUMN'), /not at its place/); sh.cells[0].reverse();
  sh.getRange(r, col('Tools', 'bin')).setValue('secretly'); assert.match(state(g).bad.join(), new RegExp(id + '.*changed, and no entry')); assert.ok(!state(g).bad.join().includes('secretly'));
  g.run('dailyBackup()'); const j = row(g, 'Jobs', 'job', 'Sheets and portals'); assert.equal(j.result, 'FAILED'); assert.match(j.detail, new RegExp(id));
});

test('R-VI-04 Typing can be switched on again, off, and stays on after a backup was put back', () => {
  const g = readyGoogle({ sheets: true }), n = () => g.triggers.filter(t => t.on).length; assert.equal(n(), 10); g.run('sheetsOn()'); assert.equal(n(), 10);
  assert.equal(JSON.parse(g.run('JSON.stringify(sheetsState_())'))[0], true); const old = g.props.DB_gate; g.run('restoreOneBackup()'); assert.notEqual(g.props.DB_gate, old); assert.equal(n(), 10); assert.equal(JSON.parse(g.run('JSON.stringify(sheetsState_())'))[0], true); clean(g);
  g.triggers.splice(g.triggers.findIndex(t => t.on), 1); assert.equal(JSON.parse(g.run('JSON.stringify(sheetsState_())'))[0], false);
  g.run('sheetsOff()'); assert.equal(n(), 0); assert.equal(g.triggers.length, 2); assert.equal(g.sheet('store', 'ADD A RECORD'), undefined);
  const id = tool(g, { bin: 'A1' }); assert.equal(type(g, 'Tools', at(g, 'Tools', 'itemId', id), 'bin', 'Q'), null);
});
