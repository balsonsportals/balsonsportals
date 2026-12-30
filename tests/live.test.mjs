/* Phase 9: the opening of LIVE, the file with the starting records, the daily check and the way back. All with the Google stand-in. */
import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { deflateRawSync } from 'node:zlib';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { startBrowser } from './browser.mjs';
import { join } from 'node:path';
import { createGoogle, readyGoogle, code } from './google-emulator.mjs';
import { buildGateway } from '../tools/build-gateway.mjs';
import { assemble } from '../tools/assemble.mjs';
import { page as openingPage } from '../tools/opening/page.mjs';

const need = createRequire(import.meta.url), D = need('../shared/dictionary.js'), C = need('../shared/checks.js'), Y = need('../shared/payroll.js'), O = need('../tools/opening/convert.js');
const day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10), now = () => new Date().toISOString(), MONTH = Y.addMonths(day(0).slice(0, 7), -1);
const save = (g, seat, table, operation, data, more = {}) => g.as(seat, 'save', { entries: [{ code: code(), table, operation, data, at: now(), ...more }] }).results[0];
const saved = r => { assert.equal(r.state, 'saved', r.error); return r; };
const live = (more = {}) => readyGoogle({ environment: 'LIVE', ...more });
const AADHAAR = n => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(x => ['2341', '2341', '23' + n].join('') + x).find(x => !C.problem({ type: 's', heading: 'Aadhaar', check: 'aadhaar' }, x));

/** Rows of a sheet from objects with headings. */
const sheet = (name, list) => { const heads = O.SHEETS[name].cols.map(c => c[0]); return [heads.map((h, i) => h + ((O.SHEETS[name].cols[i][2] || {}).need ? ' *' : ''))].concat(list.map(x => heads.map(h => x[h] ?? ''))); };
const book = (more = {}) => { const b = {
  'Read me': [['Text']],
  'Contractors': [{ Agency: 'Sun Rigging', 'Headcount limit': 5, 'Licence expiry': day(100) }, { Agency: 'Moon Fabrication' }],
  'Work orders': [{ Agency: 'sun rigging', 'Work order no': 'WO/27/5', Start: MONTH + '-01', End: day(200), Value: 500000, 'Retention %': 5 }],
  'Trade rates': [{ Agency: 'Sun Rigging', 'Work order no': 'WO/27/5', Trade: 'Rigger', 'Rate per day': 900, 'From date': MONTH + '-01' }],
  'Workers': [
    { 'Employee ID': 'BHLS-OR-D-012', Category: 'Daily', Name: 'Asha Example', Trade: 'Fitter', Site: 'Jetty', 'Join date': '01-04-2025', 'Daily rate': 800, 'Overtime rate per hour': 100, Aadhaar: Number(AADHAAR(4)), 'Opening balance': 1250.5 },
    { Category: 'Daily', Name: 'Bimal Example', 'Join date': 45748, 'Opening balance': '-300' },
    { Category: 'Monthly', Name: 'Chitra Example', 'Join date': '2025-06-01', Basic: 20000, HRA: 5000 },
    { Category: 'Contract', Name: 'Dev Example', Trade: 'Rigger', 'Join date': '2025-06-01', Agency: 'Sun Rigging', 'Work order no': 'WO/27/5' }],
  'Certificates': [{ Worker: 'asha example', Type: 'medical', 'Expiry date': day(40) }],
  'Contractor advances': [{ Agency: 'Sun Rigging', Date: day(-20), 'Amount still open': 15000, 'Recovery plan': '10%' }],
  'Muster': [{ Month: MONTH, Worker: 'BHLS-OR-D-012', 1: 'p', 2: 'P', 3: 'A' }, { Month: MONTH, Worker: 'Dev Example', 1: 'P', 2: 'HD' }],
  'Overtime hours': [{ Month: MONTH, Worker: 'Asha Example', 2: 2 }],
  'Daily advances': [{ Month: MONTH, Worker: 'Asha Example', 2: 500 }], ...more }; return Object.fromEntries(Object.entries(b).map(([n, l]) => [n, O.SHEETS[n] ? sheet(n, l) : l])); };
const convert = (more, o = {}) => O.convert(book(more), { environment: 'LIVE', payMonth: MONTH, ...o });
const bring = (g, file, more = {}) => g.as('hr', 'hrImport', { code: code(), confirm: 'IMPORT', pin: g.pins.hr, file, ...more });

describe('LIVE', { concurrency: 4 }, () => {
test('R-CL-01 LIVE starts empty: no user, no record, no rate and no PIN, and the second run makes nothing', () => {
  const g = createGoogle({ environment: 'LIVE' }), first = g.run('setupFreshEnvironment()'); assert.match(first, /EVERY LINE PASSED/); assert.ok(!/TEST|[Ss]ample/.test(first));
  for (const t of Object.keys(D.TABLES)) assert.equal(g.table(t).length, { Settings: 2, Change_History_ADMIN: 2, Wallets: 2, Change_History_EXPENSE: 2, Counters: 1 }[t] || 0, t);
  assert.match(g.run('setupFreshEnvironment()'), /Newly created in this run: 0\n/);
  // nobody gets in before the owner has used the code, and no usual PIN is accepted
  for (const u of ['admin', 'hr', 'gate', 'store', 'chief']) for (const p of ['123456', '000000', '1234']) assert.equal(g.post({ action: 'signIn', username: u, pin: p, operator: 'Stranger' }).ok, false);
  assert.equal(g.post({ action: 'firstRun', setupCode: 'AAAA-BBBB-CCCC', username: 'owner', pin: '482915', operator: 'Stranger' }).ok, false);
  for (const p of ['123456', '111111', '654321']) assert.equal(g.post({ action: 'firstRun', setupCode: g.setupCode(), username: 'owner', pin: p, operator: 'Owner' }).ok, false, p);
  for (const f of Object.values(g.files).filter(f => f.sheets)) assert.ok(!/TEST/.test(f.name)); assert.ok(Object.values(g.folders).every(f => !/TEST/.test(f.name)));
});
test('R-CL-01 the daily check passes in a new LIVE after its first backup and finds a test record that came in', () => {
  const g = live(); let r = g.run('checkEverything()'); assert.match(r, /FAIL \| Backup/); assert.match(r, /RESULT: 1 LINE/);
  g.run('dailyBackup()'); r = g.run('checkEverything()'); assert.match(r, /EVERY LINE PASSED/); assert.match(r, /PASS \| Seats \| 4 of 5 made\n/); assert.match(r, /PASS \| No sample or test record/);
  g.run("append_('Tools', [{ itemId: 'SAMPLE-001', recordId: 'sample-7', status: 'Active', qty: 1, name: 'x' }])"); assert.match(g.run('checkEverything()'), /FAIL \| No sample or test record \| found SAMPLE-001/);
});
test('R-CL-06 the daily check names what is wrong in the morning e-mail, with numbers of records and never a name', () => {
  const g = live(), w = saved(save(g, 'hr', 'Employees', 'create', { category: 'Daily', name: 'Asha Example', joinDate: '2025-01-01' })); g.run('dailyBackup()'); g.run('dailyDigest()');
  const job = () => g.table('Jobs').find(j => j.job === 'Daily check'); assert.equal(job().result, 'OK'); const mails = g.mails.length;
  g.run(`append_('Employees', [Object.assign({}, rows_('Employees')[0], { recordId: 'twice' })]); append_('Loans', [{ loanId: 'LN-00009', recordId: 'l1', itemId: 'HF-404', empId: '${w.key}', qty: 1, status: 'Open' }]); append_('Tools', [{ itemId: 'HF-001', recordId: 't1', qty: -2, status: 'Active' }]); setJson_('SYNC_gate', { at: Date.now() - 30 * 3600000, waiting: 4 })`);
  g.run('dailyDigest()'); assert.equal(job().result, 'FAILED'); assert.equal(g.mails.length, mails + 1); const m = g.mails.at(-1).body; assert.match(m, /FAILED JOBS[^]*Daily check/); assert.ok(!/Asha/.test(m));
  for (const re of [new RegExp('used twice: ' + w.key), /LN-00009 to HF-404/, /counter stands behind LN-9/, /below 0 or empty: HF-001/, /gate has 4, last contact/]) assert.match(job().detail, re);
  g.sheet('admin', 'Audit_Log').cells[3][7] = 'changed by hand'; assert.match(g.run('checkEverything()'), /FAIL \| Audit log \| row 3/); g.clock = 40 * 3600000; assert.match(g.run('checkEverything()'), /FAIL \| Backup \| no copy from the last 30 hours of Admin, HR, Gate, Store/);
});
test('R-SH-05 a series goes on after the last paper challan, once, and a wrong series is refused', () => {
  const fy = C.financialYear(day(0)), p = `BHLS-CHL-${fy}-`, g = live({ firstNumbers: { [p]: 58 } }); assert.equal(g.as('gate', 'reserveNumbers', { series: 'CHL', count: 2 }).numbers[0], p + '0058');
  g.run('setupFreshEnvironment()'); assert.equal(g.as('gate', 'reserveNumbers', { series: 'CHL', count: 1 }).numbers[0], p + '0060'); assert.equal(g.table('Counters').filter(c => c.series === p).length, 1);
  for (const bad of [{ 'BHLS-XXX-': 5 }, { [p]: 0 }, { [p]: '5' }, { 'HF-': 5 }]) assert.throws(() => buildGateway('LIVE', 'owner@example.com', null, bad), /known series/);
});
test('R-CL-05 LIVE goes back to a backup only when the owner names it and types the words of the day', () => {
  const g = live(), add = n => saved(save(g, 'gate', 'Visitors', 'create', { name: n, host: 'Office', timeIn: now() })); add('First'); g.run('dailyBackup()'); add('Second');
  const file = Object.values(g.files).find(f => /^Backup_Gate_/.test(f.name)).name, words = 'RESTORE LIVE GATE ' + day(0), set = o => Object.assign(g.props, o), before = g.props.DB_gate;
  assert.throws(() => g.run('restoreOneBackup()'), /STOPPED. Nothing was changed/); set({ RESTORE_DB: 'gate', RESTORE_FILE: file, RESTORE_WORDS: 'RESTORE LIVE GATE ' + day(-1) }); assert.throws(() => g.run('restoreOneBackup()'), /STOPPED/); assert.equal(g.props.RESTORE_WORDS, undefined);
  set({ RESTORE_WORDS: words.replace('GATE', 'HR') }); assert.throws(() => g.run('restoreOneBackup()'), /STOPPED/); set({ RESTORE_FILE: 'Backup_Gate_2020-01-01_0100', RESTORE_WORDS: words }); assert.throws(() => g.run('restoreOneBackup()'), /no backup of the Gate database with the name/); assert.equal(g.props.DB_gate, before);
  set({ RESTORE_FILE: file, RESTORE_WORDS: words }); assert.match(g.run('restoreOneBackup()'), /EVERY TABLE MATCHES/); assert.deepEqual(g.table('Visitors').map(v => v.name), ['First']); assert.match(g.files[before].name, /^Before restore/); assert.equal(g.files[before].trashed, false);
  assert.throws(() => g.run('restoreOneBackup()'), /STOPPED/, 'the words work once'); assert.equal(add('Third').key, 'VIS-003', 'a number is not given out again'); assert.match(g.run('checkEverything()'), /EVERY LINE PASSED/);
});
test('R-CL-05 every backup can be tried without touching what is in use', () => {
  const g = live(); assert.match(g.run('tryBackups()'), /FAIL \| Admin \| there is no backup yet/); saved(save(g, 'gate', 'Visitors', 'create', { name: 'One', host: 'Office', timeIn: now() })); g.run('dailyBackup()'); const ids = ['admin', 'hr', 'gate', 'store', 'expense'].map(d => g.props['DB_' + d]);
  const r = g.run('tryBackups()'); assert.equal(r.match(/^PASS/gm).length, 5); assert.match(r, /EVERY BACKUP CAN BE USED/); assert.deepEqual(['admin', 'hr', 'gate', 'store', 'expense'].map(d => g.props['DB_' + d]), ids); assert.ok(Object.values(g.files).filter(f => /^Trial of/.test(f.name)).every(f => f.trashed));
  Object.values(g.files).find(f => /^Backup_Gate_/.test(f.name)).sheets.find(s => s.name === 'Visitors').cells.pop(); assert.match(g.run('tryBackups()'), /FAIL \| Backup_Gate.*Visitors \| in the backup 1, restored 0/);
});
test('LIVE takes no file of TEST, and pays nobody before Admin has confirmed the rates', () => {
  const t = readyGoogle(), g = live(), pin = t.pins; const hr = t.as('hr', 'hrExport', { pin: pin.hr }).file, st = t.as('store', 'storeExport').file;
  assert.match(bring(g, hr).error, /made in TEST/); assert.match(g.as('store', 'storeImport', { code: code(), confirm: 'IMPORT', pin: pin.store, file: st }).error, /made in TEST/); assert.equal(g.table('Employees').length + g.table('Tools').length, 0);
  saved(save(g, 'hr', 'Employees', 'create', { category: 'Monthly', name: 'Chitra Example', joinDate: '2025-01-01', basic: 20000 })); const r = g.as('hr', 'submitPay', { code: code(), month: MONTH, category: 'Monthly' }); assert.equal(r.code, 'RATES'); assert.equal(g.table('Pay_Lines').length, 0);
});
test('HR-06 the workbook with the starting records goes into an empty LIVE in one step', () => {
  const x = convert(); assert.deepEqual(x.problems, []); const s = Object.fromEntries(x.summary); assert.deepEqual([s['Daily workers'], s['Contract workers'], s['Opening balances of daily workers, rupees'], s['Contractor advances still open, rupees'], s['Days in the muster']], [2, 1, 950.5, 15000, 5]);
  const g = live(), r = bring(g, x.file); assert.ok(r.ok, r.error); assert.equal(r.imported, x.records); const all = t => g.table(t), who = id => all('Employees').find(e => e.empId === id);
  assert.deepEqual(all('Employees').map(e => e.empId).sort(), ['BHLS-OR-C-001', 'BHLS-OR-D-012', 'BHLS-OR-D-013', 'BHLS-OR-M-001']); assert.deepEqual(x.given.map(w => w[0]), ['BHLS-OR-D-013', 'BHLS-OR-M-001', 'BHLS-OR-C-001']); assert.ok(all('Employees').every(e => /^[2-9A-Z]{6}$/.test(e.cardCode)));
  assert.deepEqual([who('BHLS-OR-D-012').joinDate, who('BHLS-OR-D-013').joinDate, who('BHLS-OR-D-013').dailyRate, who('BHLS-OR-D-012').aadhaar], ['2025-04-01', '2025-04-01', 'TBD', AADHAAR(4)]); assert.equal(all('Compliance')[0].status, 'Pending', 'HR confirms a certificate itself');
  assert.deepEqual(all('Attendance').map(a => [a.date.slice(8), a.mark, a.otHours]), [['01', 'P', ''], ['02', 'P', 2], ['03', 'A', '']]); assert.deepEqual(all('Contract_Muster').map(m => [m.manDay, m.trade]), [[1, 'Rigger'], [0.5, 'Rigger']]); assert.equal(all('Contract_Advances')[0].balance, 15000);
  // the next numbers follow, the card check works, and nothing hangs in the air
  assert.equal(saved(save(g, 'hr', 'Employees', 'create', { category: 'Daily', name: 'New Example' })).key, 'BHLS-OR-D-014'); assert.equal(saved(save(g, 'hr', 'Contractors', 'create', { agency: 'Third Works' })).key, 'CON-003');
  const w = who('BHLS-OR-D-012'); assert.equal(g.post({ action: 'verify', id: w.empId, check: w.cardCode }).name, 'Asha Example'); g.run('dailyBackup()'); assert.match(g.run('checkEverything()'), /EVERY LINE PASSED/);
  // the opening balance goes into the first wages
  for (const [k, v] of [['paidHoliday', 1], ['dailyCover', 0]]) saved(save(g, 'admin', 'Rate_Table', 'create', { name: D.RATES[k], value: v, startDate: '2026-01-01', source: 'Accountant', confirmedBy: 'Accountant', status: 'Confirmed' }));
  const p = g.as('hr', 'submitPay', { code: code(), month: MONTH, category: 'Daily' }); assert.ok(p.ok, p.error); const l = all('Pay_Lines').find(y => y.empId === 'BHLS-OR-D-012'); assert.equal(l.opening, 1250.5); assert.equal(l.net, Y.paise(1250.5 + l.earnings.gross - 500));
});
test('HR-06 a second file with starting records never mixes with other people', () => {
  const g = live(), a = convert().file; assert.ok(bring(g, a).ok); const again = bring(g, a); assert.ok(again.ok, again.error); assert.equal(again.imported, 0);
  const b = convert({ Workers: [{ Category: 'Monthly', Name: 'Another Person', 'Join date': '2025-06-01' }], Certificates: [], Muster: [], 'Overtime hours': [], 'Daily advances': [] }).file; assert.match(bring(g, b).error, /BHLS-OR-M-001 is in use for another record/); assert.equal(g.table('Employees').length, 4);
  const cleared = g.as('hr', 'clearHr', { code: code(), pin: g.pins.hr, confirm: 'CLEAR ALL' }); assert.ok(cleared.ok, cleared.error); assert.ok(bring(g, b).ok); assert.deepEqual(g.table('Employees').filter(e => e.status !== 'Cancelled').map(e => e.name), ['Another Person']);
  const h = live(); saved(save(h, 'hr', 'Employees', 'create', { category: 'Monthly', name: 'Typed by hand' })); assert.match(bring(h, b).error, /without records/);
  const odd = structuredClone(b); odd.tables.Employees[0].empId = 'BHLS-OR-D-001'; assert.match(bring(live(), odd).error, /does not fit the category Monthly/);
});
test('HR-06 every mistake in the workbook is named with its sheet and row, and no file is made', () => {
  const W = (o, more) => convert({ Workers: [{ Category: 'Daily', Name: 'Asha Example', 'Join date': '2025-04-01', ...o }], Certificates: [], Muster: [], 'Overtime hours': [], 'Daily advances': [], ...more }), bad = (x, re) => { assert.equal(x.file, null); assert.match(x.problems.map(p => `${p.sheet} ${p.row}: ${p.message}`).join('\n'), re); };
  bad(W({ 'Employee ID': 'BHLS-OR-M-004' }), /Workers 2: .*must be D/); bad(W({ 'Employee ID': '12' }), /must look like BHLS-OR-D-012/); bad(W({ Name: '' }), /Name is needed/); bad(W({ Aadhaar: '123412341234' }), /real 12-digit/); bad(W({ Category: 'Weekly' }), /must be one of: Monthly, Daily, Contract/);
  bad(W({ 'Bank account': 12345678901234567 }), /lost digits/); bad(W({ Agency: 'Sun Rigging' }), /Only a contract worker/); bad(W({ Category: 'Contract' }), /needs an agency/); bad(W({ Category: 'Contract', Agency: 'Nobody' }), /"Nobody" is not on the sheet/); bad(W({ Category: 'Contract', Agency: 'Sun Rigging', 'Daily rate': 5 }), /Leave Daily rate empty/);
  bad(W({ 'Join date': day(3) }), /cannot be in the future/); bad(W({ 'Join date': '31-02-2025' }), /must be a date/); bad(W({ 'Opening balance': 10 }, {}) && convert({}, { payMonth: '' }), /first pay month/); bad(W({ Category: 'Monthly', 'Opening balance': 10 }), /Only a daily worker/);
  bad(W({}, { Muster: [{ Month: MONTH, Worker: 'Nobody', 1: 'P' }] }), /Muster 2: "Nobody" is not/); bad(W({}, { Muster: [{ Month: MONTH, Worker: 'Asha Example', 1: 'X' }] }), /"X" is not a mark/); bad(W({}, { Muster: [{ Month: '2026-02', Worker: 'Asha Example', 30: 'P' }] }), /Day 30 does not exist/);
  bad(W({ 'Join date': MONTH + '-10' }, { Muster: [{ Month: MONTH, Worker: 'Asha Example', 1: 'P' }] }), /joined on/); bad(W({}, { 'Overtime hours': [{ Month: MONTH, Worker: 'Asha Example', 1: 3 }] }), /was not at work/); bad(W({}, { Contractors: [{ Agency: 'Sun Rigging' }, { Agency: 'SUN  rigging' }] }), /stands here twice/);
  bad(convert({ Workers: [{ Category: 'Daily', Name: 'Same Name', 'Join date': '2025-04-01' }, { Category: 'Daily', Name: 'Same Name', 'Join date': '2025-04-01' }], Muster: [], 'Overtime hours': [], 'Daily advances': [], Certificates: [{ Worker: 'Same Name', Type: 'Police' }] }), /2 workers with the name/);
  const gone = book(); delete gone.Muster; bad(O.convert(gone, { payMonth: MONTH }), /Muster 0: This sheet is missing/); bad(O.convert(Object.fromEntries(O.ORDER.map(n => [n, sheet(n, [])])), {}), /workbook is empty/);
});
/** A small .xlsx made here: a zip whose parts are stored or packed. parts: { name: xml } */
function zip(parts) {
  const local = [], central = []; let at = 0, n = 0;
  for (const [name, xml] of Object.entries(parts)) { const f = Buffer.from(name), raw = Buffer.from(xml), pack = n++ % 2, data = pack ? deflateRawSync(raw) : raw, h = Buffer.alloc(30), c = Buffer.alloc(46); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(f.length, 26); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(pack ? 8 : 0, 10); c.writeUInt32LE(data.length, 20); c.writeUInt16LE(f.length, 28); c.writeUInt32LE(at, 42); local.push(h, f, data); central.push(c, f); at += 30 + f.length + data.length; }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(n, 10); end.writeUInt32LE(at, 16); return Buffer.concat([...local, ...central, end]);
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** The rows of convert() as an Excel file with texts inside the cells. */
const excel = b => { const names = Object.keys(b); return zip({ 'xl/workbook.xml': '<workbook><sheets>' + names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="r${i}"/>`).join('') + '</sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships>' + names.map((n, i) => `<Relationship Id="r${i}" Target="worksheets/sheet${i}.xml"/>`).join('') + '</Relationships>',
  ...Object.fromEntries(names.map((n, i) => [`xl/worksheets/sheet${i}.xml`, '<worksheet><sheetData>' + b[n].map((r, k) => `<row r="${k + 1}">` + r.map(v => typeof v === 'number' ? `<c><v>${v}</v></c>` : `<c t="inlineStr"><is><t>${esc(v)}</t></is></c>`).join('') + '</row>').join('') + '</sheetData></worksheet>'])) }); };
test('HR-06 an Excel file is read as it was typed', async () => {
  const b = await O.readBook(new Uint8Array(zip({ 'xl/workbook.xml': '<workbook><sheets><sheet name="A &amp; B" sheetId="1" r:id="rId1"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Type="t" Target="worksheets/sheet1.xml"/></Relationships>', 'xl/sharedStrings.xml': '<sst><si><t>One</t></si><si><r><t xml:space="preserve">Two </t></r><r><t>parts</t></r></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="3"><c r="A3" s="2"/><c r="B3"><v>45748</v></c><c r="C3" t="inlineStr"><is><t>&#2309;&lt;</t></is></c><c r="AA3" t="b"><v>1</v></c></row></sheetData></worksheet>' })));
  const rows = b['A & B']; assert.deepEqual(rows[0], ['One', '', 'Two parts']); assert.deepEqual(rows[1], []); assert.deepEqual(rows[2].slice(0, 3), ['', 45748, '\u0905<']); assert.equal(rows[2][26], true); await assert.rejects(O.readBook(new Uint8Array(40)), /not an Excel file/);
});
test('HR-06 the page makes the file for HR without internet, and shows mistakes instead of a file', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'opening-')), browser = await startBrowser(), p = await browser.newPage(), out = [], asked = []; p.on('pageerror', e => out.push(e.message)); p.on('request', r => { if (/^http/.test(r.url())) asked.push(r.url()); });
  try {
    writeFileSync(join(dir, 'page.html'), openingPage()); writeFileSync(join(dir, 'good.xlsx'), excel(book())); writeFileSync(join(dir, 'bad.xlsx'), excel(book({ Workers: [{ Category: 'Daily', Name: '<b>Asha</b>', 'Join date': 'soon' }] }))); await p.goto(pathToFileURL(join(dir, 'page.html')).href);
    await p.setInputFiles('#book', join(dir, 'bad.xlsx')); await p.waitForSelector('.bad'); assert.match(await p.textContent('#out'), /Workers2Join Date must be a date/); assert.equal(await p.locator('#save').count(), 0);
    await p.fill('#pay', MONTH); await p.setInputFiles('#book', join(dir, 'good.xlsx')); await p.waitForSelector('#save'); const text = await p.textContent('#out'); assert.match(text, /BHLS-OR-D-013Bimal Example/); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#save')]);
    const file = JSON.parse(readFileSync(await d.path(), 'utf8')), g = live(), r = bring(g, file); assert.ok(r.ok, r.error); assert.match(text, new RegExp('Records in the file' + r.imported)); assert.deepEqual([out, asked], [[], []]);
  } finally { await browser.close(); rmSync(dir, { recursive: true, force: true }); }
});
test('R-CL-03 the icon of the TEST site says TEST, and LIVE stays closed without an address', () => {
  const out = mkdtempSync(join(tmpdir(), 'site-')), name = env => { assemble(env, out, ''); return JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8')).short_name; };
  try { assert.equal(name('TEST'), 'TEST BALSONS'); assert.equal(name('LIVE'), 'BALSONS'); assert.match(readFileSync(join(out, 'config.js'), 'utf8'), /"environment":"LIVE","gateway":"".*"languages":\["en","hi"\]/); } finally { rmSync(out, { recursive: true, force: true }); }
});
});
