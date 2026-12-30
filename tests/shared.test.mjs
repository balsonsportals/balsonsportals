/* Field checks, QR codes, dictionary and the release checks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { scanText, outsideLinks, unknownFields, missingOffline, runAll } from '../tools/scan.mjs';
import { buildGateway } from '../tools/build-gateway.mjs';
import { problems, testFiles } from '../tools/coverage.mjs';
const require = createRequire(import.meta.url);
const D = require('../shared/dictionary.js'), C = require('../shared/checks.js'), QR = require('../shared/qr.js');

test('R-SH-02 the dictionary is complete and has no name twice', () => {
  for (const t of Object.keys(D.TABLES)) {
    const def = D.TABLES[t], cols = D.columns(t);
    assert.equal(new Set(cols.map(c => c.name)).size, cols.length, t);
    assert.equal(new Set(cols.map(c => c.heading)).size, cols.length, t + ' headings');
    if (!def.plain) assert.ok(D.field(t, def.key), t + ' key');
    if (def.series) assert.ok(D.SERIES[def.series], t + ' series');
    for (const s of Object.values(def.share || {})) if (Array.isArray(s)) s.forEach(n => assert.ok(D.field(t, n), t + '.' + n));
    for (const n of (def.guardMay || []).concat(def.natural || [])) assert.ok(D.field(t, n), t + '.' + n);
  }
  for (const x of D.EXPIRY) [x.date, ...x.label].forEach(n => assert.ok(D.field(x.table, n), x.table + '.' + n));
});
test('R-LK-01 no shared field is private, and pay fields are shared with nobody', () => {
  for (const [t, def] of Object.entries(D.TABLES)) for (const s of Object.values(def.share || {}).filter(x => x === '*' || Array.isArray(x))) {
    const names = s === '*' ? def.fields.map(f => f.name) : s;
    names.forEach(n => { const f = D.field(t, n); assert.ok(!f.private && !f.mask && !f.secret, t + '.' + n); });
  }
});
test('R-SH-07 field checks', () => {
  const made = '2345678901'; assert.ok(C.aadhaarOk(made + '24')); assert.ok(!C.aadhaarOk(made + '23')); assert.ok(!C.aadhaarOk('0' + made.slice(1) + '24'));
  assert.ok(C.gstinOk('27AAPFU0939F1ZV')); assert.ok(!C.gstinOk('27AAPFU0939F1ZW'));
  const col = (check, type = 's') => ({ type, check, heading: 'X' });
  for (const [c, good, bad] of [['ifsc', 'TEST0123456', 'TEST1123456'], ['pan', 'AAAPA1234A', 'AAAP1234A'], ['uan', '100000000000', '1000'], ['month', '2027-01', '2027-13']]) { assert.equal(C.problem(col(c), good), ''); assert.notEqual(C.problem(col(c), bad), ''); }
  for (const [v, ok] of [[0, 1], [0.5, 1], [16, 1], [16.5, 0], [0.25, 0], [-1, 0]]) assert.equal(C.problem(col('overtime', 'n'), v) === '', !!ok, String(v));
  assert.notEqual(C.problem({ type: 'd', heading: 'X' }, '2027-02-30'), '');
  assert.notEqual(C.problem({ type: 'm', heading: 'X' }, 1.005), ''); assert.equal(C.problem({ type: 'm', heading: 'X' }, 1234567.89), '');
  assert.equal(C.clean({ type: 'q' }, ''), ''); assert.equal(C.clean({ type: 'q' }, 'tbd'), 'TBD'); assert.equal(C.clean({ type: 'n' }, '1,250'), 1250);
  assert.ok(C.vehicleWarning('ABC')); assert.equal(C.vehicleWarning('od 16 ab 1234'), ''); assert.equal(C.vehicleWarning('22 BH 1234 AA'), '');
  assert.ok(C.validate('Material_Inward', { gross: 5, tare: 9 }, ['gross']).gross);
  assert.ok(C.validate('Tools', { qty: 1.5, uom: 'EA' }, ['qty']).qty); assert.ok(!C.validate('Tools', { qty: 1.5, uom: 'KG' }, ['qty']).qty);
});
test('R-SH-08 every BALSONS code is recognised, the older labels too, and a name never becomes a material', () => {
  const cases = [['BALSONS:W:BHLS-OR-M-001', 'worker', 'BHLS-OR-M-001'], ['BHLS-OR-C-012', 'worker', 'BHLS-OR-C-012'], ['BALSONS JTRWF\nID: BHLS-OR-D-002\nName: Test', 'worker', 'BHLS-OR-D-002'], ['https://x/hr.html?mode=verify&id=BHLS-OR-M-001', 'worker', 'BHLS-OR-M-001'], ['{"empId":"BHLS-OR-M-003","name":"Test"}', 'worker', 'BHLS-OR-M-003'],
    ['BALSONS|HF-010|Allen key', 'tool', 'HF-010'], ['STORE:HF-079', 'tool', 'HF-079'], ['hf-010', 'tool', 'HF-010'], ['BALSONS JTRWF ASSET\nRef: IN-0004\nItem: Steel plate', 'material', 'IN-0004'], ['OUT-0012', 'material', 'OUT-0012'],
    ['BHLS-CHL-26-27-0001', 'challan', 'BHLS-CHL-26-27-0001'], ['BHLS-GP-26-27-0009', 'pass', 'BHLS-GP-26-27-0009'], ['Order BHLS-PO-26-27-0003', 'order', 'BHLS-PO-26-27-0003'], ['https://example.com', '', 'https://example.com'], ['Test Person', '', 'Test Person'], ['', '', '']];
  for (const [raw, type, id] of cases) { const r = QR.read(raw); assert.deepEqual([r.type, r.id], [type, id], raw); }
  for (const t of ['worker', 'tool', 'material', 'challan', 'pass', 'order']) assert.deepEqual([QR.read(QR.text(t, 'ab-1')).type, QR.read(QR.text(t, 'ab-1')).id], [t, 'AB-1']);
});
test('R-HO-02, R-HO-03 the release checks stop a deliberate fault of every kind', () => {
  const n = (...p) => p.join('');                                   // the samples are put together here, so that this file passes the scan
  for (const bad of [n('AKfy', 'cb', 'x'.repeat(40)), n('1', 'aB3'.repeat(11)), n("defaultPin = '", '4821', "'"), n("const PIN = '48", "2915'"), n('98', '76543210'), n('+91 98', '765 43210'), n('ABC', 'PE12', '34F'), n('HDFC', '000', '1234'), n('someone@', 'gmail.com')]) assert.ok(scanText('x.js', bad).length, bad);
  for (const good of ['color: #123456;', 'BHLS-CHL-26-27-0001', 'version 2027.2.0', '0123456789']) assert.deepEqual(scanText('x.js', good), [], good);
  assert.ok(outsideLinks('x.html', '<script src="https://cdn.example.com/x.js"></script>').length); assert.ok(outsideLinks('x.css', 'a{background:url(//x.y/z.png)}').length);
  assert.deepEqual(outsideLinks('x.html', '<a href="https://example.com">x</a><script src="shared/x.js"></script>'), []);
  assert.ok(unknownFields('x.js', n('R.', "save('Visitors', 'create', { name: 1, salary: 2 })")).length); assert.ok(unknownFields('x.js', n('R.', "find('Tools', 'code', 1)")).length);
  assert.deepEqual(unknownFields('x.js', "R.save('Visitors', 'create', { name: 1, host: 2 })"), []);
  assert.ok(missingOffline(['a.html'], () => '<script src="b.js"></script>').length);
});
test('R-OF-02 The repository itself passes every release check', () => { assert.deepEqual(runAll(), []); });
test('R-AC-03 the gateway file holds no PIN, ID or key', () => {
  const parts = buildGateway('LIVE', 'owner@example.com'); assert.deepEqual(parts.map(p => p.name), ['Code', 'Part2', 'Part3', 'Part4', 'Part5', 'Part6', 'Part7']);
  parts.forEach((p, i) => { assert.deepEqual(scanText('gateway.gs', p.text), []); assert.ok(p.text.length <= 95000, 'a phone can copy it in one go'); assert.ok(p.text.endsWith(`// END OF PART ${i + 1} OF 7\n`)); });
});
test('The feature check stops a release when a number has no test, does not exist, or no longer waits for a person', () => {
  const files = testFiles(); assert.deepEqual(problems(files), []); const one = Object.fromEntries(Object.entries(files).map(([f, t]) => [f, t.replaceAll('GT-15', 'the list')])); assert.deepEqual(problems(one), ['GT-15 has no test']);
  assert.deepEqual(problems({ ...files, 'x.test.mjs': "test('GT-99 something', () => {});\ntest('R-NF-01 timed', () => {});" }), ['GT-99 is in the name of a test, but not in the documents', 'R-NF-01 has a test now. Take it off the list of what is proven by hand']);
});
