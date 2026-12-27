/* What the full test of all five portals found on 26 December 2026. Each fault has a test here, so that it does not come back. Every person, vendor and item is invented. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';
import * as T from './purchase-data.mjs';
import * as W from './browser.mjs';

const C = createRequire(import.meta.url)('../shared/checks.js'), Y = createRequire(import.meta.url)('../shared/payroll.js'), K = createRequire(import.meta.url)('../shared/stock.js');
const { day, entry, send, make, row } = T, FITTER = 'BHLS-OR-D-001', last = (g, t) => g.table(t).at(-1);
const PAGE = { admin: 'index.html', hr: 'hr.html', gate: 'gate.html', store: 'store.html', purchase: 'purchase.html' }, SEATS = Object.keys(PAGE);
const raw = (g, seat, list) => { const r = g.as(seat, 'save', { entries: list }); assert.ok(r.ok, r.error); return r.results; }, no = (r, re) => { assert.equal(r.state, 'refused', 'it was saved'); assert.match(r.error, re); };
const MOBILE = ['98765', '43211'].join('');

let site, browser;
before(async () => { site = await W.serve(); browser = await W.startBrowser(); });
after(async () => { await browser.close(); site.server.close(); site.server.closeAllConnections(); });
async function on(g, seat, { page = PAGE[seat], at = '', d } = {}) {
  d = d || await W.device(browser, g, site.base + page + at); const p = await d.ctx.newPage(); p.on('pageerror', e => d.errors.push(e.message)); p.setDefaultTimeout(9000);
  await p.goto(site.base + page + at); await W.signIn(p, g, seat); await W.open(p); await W.settled(p);
  return { g, d, p,
    go: async v => { await p.evaluate(x => { location.hash = x; }, v); await p.waitForSelector('#v-' + v.split(':')[0]); await p.waitForTimeout(100); },
    toast: re => p.waitForFunction(r => new RegExp(r).test((document.querySelector('#bp-toast') || {}).textContent), re.source),
    says: async (press, re) => { await p.evaluate(() => { const t = document.querySelector('#bp-toast'); if (t) t.remove(); }); await press(); await p.waitForFunction(r => new RegExp(r).test((document.querySelector('#bp-toast') || {}).textContent), re.source); },
    refuses: async re => { await p.click('.bp-win [type=submit]'); await p.waitForFunction(r => new RegExp(r).test((document.querySelector('.bp-win .bp-msg') || {}).textContent), re.source); },
    end: async () => { assert.deepEqual(d.errors, []); await d.ctx.close(); } };
}
const row1 = (a, list, text) => a.p.locator(`${list} tr[data-i]`, { hasText: text }).first(), sizes = p => p.evaluate(() => ['Employees', 'Tools', 'Contractors', 'Challans', 'Vendors'].map(t => { try { return window.BALSONS.records.list(t).length; } catch (e) { return 0; } }).reduce((a, b) => a + b, 0));

// ---------------------------------------------------------------- Rules on the server
test('a worker is at least 14 years old, on the day of the entry and on the join date', () => {
  const g = readyGoogle(), worker = d => entry('Employees', 'create', { category: 'Daily', name: 'Young Example', trade: 'Rigger', ...d });
  no(raw(g, 'hr', [worker({ dob: day(-365) })])[0], /at least 14 years ago/); no(raw(g, 'hr', [worker({ dob: '1899-01-01' })])[0], /at least 14 years ago/);
  no(raw(g, 'hr', [worker({ dob: '2000-01-01', joinDate: '2010-01-01' })])[0], /younger than 14 on the join date/); assert.equal(raw(g, 'hr', [worker({ dob: '2000-01-01', joinDate: day(-3) })])[0].state, 'saved');
});

test('a contractor with one more space in the name is the same contractor', () => {
  const g = readyGoogle(); make(g, 'hr', 'Contractors', { agency: 'Test Rigging Agency' }); no(raw(g, 'hr', [entry('Contractors', 'create', { agency: 'test  rigging   agency ' })])[0], /already recorded/); assert.ok(Y.same(' A  b', 'a B')); assert.ok(!Y.same('Ab', 'A b'));
});

test('a challan never carries more of a tool than Store released with its pass', () => {
  const g = readyGoogle(), id = make(g, 'store', 'Tools', { category: 'Hardware & Fasteners', name: 'Test spanner', uom: 'EA', qty: 9 }).key, passId = make(g, 'store', 'Tool_Passes', { itemId: id, qty: 2, issuedTo: 'Sample Works', due: day(9) }).key;
  const head = entry('Challans', 'create', { date: day(0), type: 'Returnable', expectedBack: day(9), passId }), line = (qty, itemCode = id) => entry('Challan_Items', 'create', { ref: '@' + head.code, itemCode, description: 'Test spanner', qty, unit: 'EA' });
  const [a, b, c, d] = raw(g, 'gate', [head, line(3), line(2), line(1)]); assert.equal(a.state, 'saved'); no(b, /released only 2 of/); assert.equal(c.state, 'saved'); no(d, /released only 2 of/);
  const l = last(g, 'Challan_Items'); no(raw(g, 'gate', [entry('Challan_Items', 'update', { qty: 5 }, { recordId: l.recordId, base: l.version })])[0], /released only 2 of/); assert.equal(raw(g, 'gate', [line(40, '')])[0].state, 'saved', 'other material may go on the same paper');
});

test('an item that is asked for or ordered cannot be cancelled, because its goods could not be accepted any more', () => {
  const g = readyGoogle({ purchase: true }), v = T.vendor(g), id = T.tool(g), r = T.need(g, id, 5); no(T.cancel(g, 'store', 'Tools', row(g, 'Tools', 'itemId', id)), /still asked for on BHLS-PRQ/);
  assert.equal(T.cancel(g, 'store', 'Purchase_Requirements', row(g, 'Purchase_Requirements', 'requirementId', r)).state, 'saved'); const o = T.draft(g, v, [{ itemId: id, qty: 2, rate: 10 }]); no(T.cancel(g, 'store', 'Tools', row(g, 'Tools', 'itemId', id)), /stands on BHLS-PO.*not finished/);
  T.fine(T.step(g, o, 'cancel', { reason: 'Not needed any more', next: 'store' })); assert.equal(T.cancel(g, 'store', 'Tools', row(g, 'Tools', 'itemId', id)).state, 'saved');
});

test('the Gate stops a worker whose police, medical or safety paper has run out or was rejected, and does not learn which paper it is', () => {
  const g = readyGoogle(), id = 'BHLS-OR-M-001', who = () => g.table('Employees').find(e => e.empId === id), into = () => { const r = make(g, 'gate', 'Worker_Movements', { empId: id, timeIn: new Date().toISOString(), note: 'Allowed by the site manager' }).recordId, m = last(g, 'Worker_Movements'); T.change(g, 'gate', 'Worker_Movements', m, { timeOut: new Date().toISOString(), status: 'Left' }); return m.warning; };
  assert.equal(into(), ''); const paper = (type, data) => make(g, 'hr', 'Compliance', { empId: id, type, status: 'Verified', ...data }), set = (type, data) => { const c = g.table('Compliance').find(x => x.empId === id && x.type === type); T.change(g, 'hr', 'Compliance', c, data); };
  paper('Trade', { expiry: day(-9) }); assert.equal(who().papersUntil, ''); assert.equal(into(), '', 'a trade certificate stops nobody');
  paper('Medical', { expiry: day(0) }); assert.equal(who().papersUntil, day(0)); assert.equal(into(), '', 'the last day still counts');
  paper('Safety', { expiry: day(-1) }); assert.match(into(), /^A paper of .* is not valid\. Ask HR\.$/); set('Safety', { expiry: day(90) }); assert.equal(who().papersUntil, day(0)); assert.equal(into(), '');
  set('Medical', { expiry: day(60) }); paper('Police', {}); assert.equal(into(), ''); set('Police', { status: 'Rejected' }); assert.match(into(), /is not valid/); set('Police', { status: 'Verified' }); assert.equal(who().papersUntil, day(60));
  no(T.change(g, 'hr', 'Employees', who(), { papersUntil: day(900) }), /filled by the system/); T.cancel(g, 'hr', 'Compliance', g.table('Compliance').find(x => x.empId === id && x.type === 'Medical')); assert.equal(who().papersUntil, day(90));
});

test('counted words are written out, and the codes of a catalogue are always in capitals', () => {
  assert.deepEqual([C.many(1, 'entry', 'entries'), C.many(3, 'entry', 'entries'), C.many(1, 'minute'), C.many(2, 'minute')], ['1 entry', '3 entries', '1 minute', '2 minutes']);
  const f = K.fromCatalogue({ tools: [{ id: 'hf-001', cat: 'Hardware & Fasteners', name: 'Test wrench', qty: 3, vendorA: 10 }] }).tables; assert.deepEqual([f.Tools[0].itemId, f.Quotes[0].itemId], ['HF-001', 'HF-001']);
});

test('the change number of a decision is given out only after its rows are written, so that no other device misses them', () => {
  const g = readyGoogle({ purchase: true }), tool = T.tool(g), id = (T.quotes(g, tool, [100, 101, 102]), T.draft(g, T.vendor(g), [{ itemId: tool, qty: 2, rate: 100 }])), seen = [], flush = g.context.SpreadsheetApp.flush; T.fine(T.step(g, id, 'submit'));
  const before = Number(g.props.REV_store); g.context.SpreadsheetApp.flush = () => { seen.push(Number(g.props.REV_store)); return flush(); };
  T.fine(T.decide(g, id)); g.context.SpreadsheetApp.flush = flush; assert.deepEqual(seen, [before]); assert.ok(Number(g.props.REV_store) > before);
  assert.ok(g.as('purchase', 'changes', { since: { store: before } }).rows.some(r => r[0] === 'Purchase_Orders' && r[1].status === 'Approved'));
});

test('a name that starts with signs of Google Sheets does not break the check of the audit log', () => {
  const g = readyGoogle(); for (const operator of ["'=1+1", "''+91", "=A1", "'Ravi"]) assert.ok(g.as('hr', 'changeOperator', { operator }).ok, operator);
  assert.equal(g.as('admin', 'checkAudit', {}).intact, true); assert.equal(g.as('admin', 'checkAudit', {}).brokenAt, undefined);
});

// ---------------------------------------------------------------- In a real Chrome
describe('Found in the full test', { concurrency: 3 }, () => {
test('all five seats on one computer: each one finds its records again after the tabs were closed, and entries that wait stay', async () => {
  const g = readyGoogle({ purchase: true }); T.tool(g); T.vendor(g); const d = await W.device(browser, g, site.base), had = {};
  for (const s of SEATS) { const a = await on(g, s, { d }); had[s] = await sizes(a.p); assert.ok(had[s] > 0, s); await a.p.close(); }
  for (const s of SEATS) { const a = await on(g, s, { d }); assert.equal(await sizes(a.p), had[s], s + ' opened a second time'); await a.p.close(); }
  await d.ctx.close();
});

test('copies on the device that cannot be opened any more are loaded again, and are never shown as an empty list', async () => {
  const g = readyGoogle(), a = await on(g, 'hr'), { p } = a, n = await sizes(p); assert.ok(n > 2);
  // The key of this device is lost, as when another key was given out for it: the copies stay, and nothing can open them.
  const spoiled = await p.evaluate(async () => { const S = window.BALSONS.storage, all = await S.tx('records', 'readonly', s => s.getAll()).catch(() => null); let k = 0; await S.tx('records', 'readwrite', s => { const q = s.openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return; const v = c.value, b = v.box, x = b.data || b.d || b.c; if (x) { new Uint8Array(x.buffer || x)[0] ^= 255; c.update(v); k++; } c.continue(); }; }); return [all && all.length, k]; });
  assert.ok(spoiled[1] > 0, 'some copies are spoiled: ' + spoiled); await p.reload(); await W.open(p); await W.settled(p); await p.waitForFunction(x => window.BALSONS.records.list('Employees').length > 0 && x, true); assert.equal(await sizes(p), n); await a.end();
});

test('an order whose line is refused leaves no empty draft behind, and the quantity is compared with the requirement before it is sent', async () => {
  const g = readyGoogle({ purchase: true }), v = T.vendor(g), id = T.tool(g), r = T.need(g, id, 10); T.quotes(g, id, [100, 101, 102]);
  const a = await on(g, 'purchase', { at: '#needs' }), { p } = a, fill = async n => { await p.selectOption('#no-v', v); await p.fill('#no-by', day(9)); await p.fill('#no-q0', n); };
  await p.evaluate(() => { location.hash = '#quotes'; }); await W.step(row1(a, '#q-list', 'Test wrench'), 'text="Order"'); assert.equal(await p.inputValue('#no-by'), day(9), 'the day of the requirement is filled in'); await p.click('.bp-win header button'); await p.evaluate(() => { location.hash = '#needs'; });
  await W.step(row1(a, '#nd-list', 'Test wrench'), 'text="Order"'); await fill('11'); await a.refuses(/Only 10 of Test wrench can still be ordered/); assert.equal(g.table('Purchase_Orders').length, 0);
  T.draft(g, v, [{ itemId: id, requirementId: r, qty: 6, rate: 100 }]); await p.fill('#no-q0', '10'); await a.refuses(/Only 4 EA of .* can still be ordered.*Nothing was kept/); assert.deepEqual(g.table('Purchase_Orders').map(o => o.status), ['Draft', 'Cancelled']); assert.equal(await p.evaluate(() => window.BALSONS.records.status().waiting), 0);
  await p.fill('#no-q0', '4'); await p.click('.bp-win [type=submit]'); await p.waitForSelector('#v-order'); assert.deepEqual(g.table('Purchase_Orders').map(o => o.status), ['Draft', 'Cancelled', 'Draft']); assert.equal(g.table('Purchase_Order_Lines').filter(l => l.status !== 'Cancelled').reduce((n, l) => n + l.qty, 0), 10); await a.end();
});

test('a worker with the same name or mobile number is saved only after a second look, and the message of an empty field shows no star', async () => {
  const g = readyGoogle(), a = await on(g, 'hr', { at: '#daily' }), { p } = a, put = async d => { for (const [n, v] of Object.entries(d)) await p.fill(`.bp-win [name=${n}]`, v); }, count = () => g.table('Employees').length, n = count(), name = row(g, 'Employees', 'empId', FITTER).name;
  await p.click('#d-new'); await put({ name: name.toUpperCase() + ' ', phone: MOBILE }); await a.refuses(new RegExp('A worker with this name is already in the list: ' + FITTER)); assert.equal(count(), n);
  await put({ name: 'Somebody Example' }); await a.says(() => p.click('.bp-win [type=submit]'), /was saved/); assert.equal(count(), n + 1);
  await p.click('#d-new'); await put({ name: 'Another Example', phone: MOBILE }); await a.refuses(/A worker with this mobile number is already in the list/); await a.says(() => p.click('.bp-win [type=submit]'), /was saved/); assert.equal(count(), n + 2);
  await p.click('#d-new'); await p.click('.bp-win [type=submit]'); const t = await p.textContent('.bp-win .bp-msg'); assert.match(t, /is needed\./); assert.doesNotMatch(t, /\*/); await a.end();
});

test('the bill of a contractor: a refusal is read in the window, and a new line is in the sum at once', async () => {
  const g = readyGoogle(), con = make(g, 'hr', 'Contractors', { agency: 'Test Scaffold Works' }).key, wo = make(g, 'hr', 'Work_Orders', { contractorId: con, number: 'TW-1', status: 'Active' }).key, b = g.as('hr', 'makeBill', { code: code(), at: new Date().toISOString(), workOrderId: wo, period: 'Stage one', lumpSum: true }); assert.ok(b.ok, b.error);
  const a = await on(g, 'hr', { at: '#contract:bills' }), { p } = a; await row1(a, '#kb-list', b.bill).locator('button').first().click(); await p.waitForSelector('#kb-f'); await p.click('#kb summary'); await p.fill('#kb-add [name=trade]', 'Measured work'); await p.fill('#kb-add [name=amount]', '2000'); await p.click('#kb-add [type=submit]');
  await p.waitForFunction(() => /Measured work/.test(document.querySelector('#kb-lines').innerText) && /Amount of the work\s+₹ 2,000/.test(document.querySelector('#kb').innerText));
  await p.fill('#kb-recovery', '500'); await p.click('#kb-f [type=submit]'); await p.waitForFunction(() => /advance/i.test((document.querySelector('#kb-f .bp-msg') || {}).textContent)); assert.equal(row(g, 'Contract_Bills', 'billId', b.bill).recovery || 0, 0); await a.end();
});

test('Admin sees in the HR Portal no step that only HR may do', async () => {
  const g = readyGoogle(), con = g.table('Contractors')[0].contractorId, wo = g.table('Work_Orders')[0].workOrderId, a = await on(g, 'admin', { page: PAGE.hr, at: '#contract:muster:month' }), { p } = a; assert.ok(con);
  await p.selectOption('#cm-wo', wo); await p.waitForFunction(() => /HR closes a period/.test(document.querySelector('#v-contract').innerText)); assert.equal(await p.locator('#cm-f').count(), 0); await a.go('contract:bills'); assert.match(await p.innerText('#v-contract'), /HR makes a bill/); assert.equal(await p.locator('#kb-new').count(), 0);
  await a.go('payroll:Daily:' + day(0).slice(0, 7)); assert.equal(await p.locator('#p-go, #p-back, #p-neft, #p-pay, #p-csv, #p-slips').count(), 0); assert.match(await p.innerText('#p-tiles'), /Known when HR has submitted the month[\s\S]*private and stay with HR/); assert.doesNotMatch(await p.innerText('#v-payroll'), /\u20b9 0/); await a.go('data'); assert.match(await p.innerText('#v-data'), /Only the HR seat can save, import or clear/); assert.equal(await p.locator('#v-data form').count(), 0); await a.end();
  const h = await on(g, 'hr', { at: '#payroll:Daily:' + day(0).slice(0, 7) }); await h.p.waitForSelector('#p-go'); assert.equal(await h.p.locator('#p-neft, #p-pay').count(), 2); await h.go('data'); assert.equal(await h.p.locator('#v-data form').count(), 3); await h.go('contract:muster:month'); await h.p.selectOption('#cm-wo', wo); await h.p.waitForSelector('#cm-f'); await h.go('contract:bills'); assert.equal(await h.p.locator('#kb-new').count(), 1); await h.end();
});

test('Admin sees the saved totals of an approved month in the HR Portal, never wages of 0 rupees', async () => {
  const g = readyGoogle(), m = '2026-11', put = (t, d) => g.run(`insert_('${t}', ${JSON.stringify(d)}, '${code()}', SYSTEM_)`);
  put('Pay_Runs', { payRunId: m + '|Daily', month: m, category: 'Daily', status: 'Approved', approvedBy: 'Admin', workers: 1, totalNet: 40000.5, held: 1 });
  put('Pay_Lines', { payRunId: m + '|Daily', empId: FITTER, earnings: { gross: 40000.5, net: 40000.5, days: { worked: 26 }, items: [] }, deductions: { items: [] }, net: 40000.5, status: 'Active' });
  const a = await on(g, 'admin', { page: PAGE.hr, at: '#payroll:Daily:' + m }), { p } = a; await p.waitForFunction(() => /Approved and locked/.test(document.querySelector('#p-state').innerText));
  assert.match(await p.innerText('#p-tiles'), /1 held[\s\S]*40,000\.50[\s\S]*Without the held workers/); const all = await p.innerText('#v-payroll'); assert.doesNotMatch(all, /\u20b9 0|TBD|Ready/); assert.match(all, new RegExp(FITTER)); assert.equal(await p.locator('#p-list [title=Slip], #p-list >> text=Slip').count(), 0); await a.end();
});

test('between midnight and 05:30 in India a saved file shows the new day, and an amount shows both digits of the paise', async () => {
  const g = readyGoogle(), a = await on(g, 'hr'), r = await a.p.evaluate(() => { const B = window.BALSONS, late = '2026-12-26T20:13:00.000Z', w = B.records.list('Employees')[0];
    return { day: [B.docs.dayOf(late), B.docs.dayOf('2026-12-26T18:29:00.000Z'), B.docs.dayOf('')], dossier: B.docs.dossier(w, [], { files: [{ documentId: 'DOC-1', category: 'PAN', createdAt: late }] }).html, money: [1000.5, 1000, 5605.55, 125000].map(B.shell.rupees), cell: [B.work.money(7534.4), B.work.money(0)], log: B.work.readable('CC-011, Quantity Confirmed At: (empty) to ' + late + ', Hire End: 2027-01-05') }; });
  assert.deepEqual(r.day, ['2026-12-27', '2026-12-26', '']); assert.match(r.dossier, /27 Dec 2026/); assert.doesNotMatch(r.dossier, /26 Dec 2026/); assert.deepEqual(r.money, ['\u20b9 1,000.50', '\u20b9 1,000', '\u20b9 5,605.55', '\u20b9 1,25,000']); assert.deepEqual(r.cell, ['7,534.40', '0']); assert.match(r.log, /to 27 Dec 2026, 01:43 am, Hire End: 05 Jan 2027$/i); await a.end();
});

test('a cancelled challan says so when it is opened after a scan, and a cancelled order gives its reason once', async () => {
  const g = readyGoogle({ purchase: true }), vendor = make(g, 'purchase', 'Vendors', { name: 'Test Alpha Tools' }), v = last(g, 'Vendors'); assert.ok(vendor);
  const c = entry('Challans', 'create', { date: day(0), type: 'Returnable', expectedBack: day(9) }); raw(g, 'gate', [c, entry('Challan_Items', 'create', { ref: '@' + c.code, description: 'Jack', qty: 4, unit: 'NOS' })]).forEach(r => assert.equal(r.state, 'saved', r.error)); const ch = last(g, 'Challans');
  assert.equal(raw(g, 'gate', [entry('Challans', 'cancel', {}, { recordId: ch.recordId, base: ch.version, reason: 'Test' })])[0].state, 'saved');
  const a = await on(g, 'gate'); await a.p.evaluate(x => window.BALSONS.ui.scan(x), ch.ref); await a.p.click('.bp-win >> text=Open'); await a.p.waitForFunction(r => (document.querySelector('#o-head') || { textContent: '' }).textContent.includes(r + ' was cancelled. Nothing may leave with it.'), ch.ref);
  await a.end();
  raw(g, 'purchase', [entry('Purchase_Orders', 'create', { vendorId: v.vendorId, kind: 'Goods', date: day(0) })]); const o = last(g, 'Purchase_Orders'), b = await on(g, 'purchase', { at: '#order:' + o.recordId }); await b.p.click('#or-cancel'); await b.p.fill('#w-why', 'Typed by mistake'); await b.p.click('.bp-win [type=submit]'); await b.p.waitForFunction(() => /Typed by mistake/.test(document.querySelector('#or-top').textContent)); assert.equal((await b.p.innerText('#or-top')).split('Typed by mistake').length, 2); await b.end();
});

test('a file that is not accepted leaves the form open, waits nowhere, and changes nothing else', async () => {
  const g = readyGoogle({ purchase: true }), o = T.whole(g), ref = T.arrive(g, o.line, 10); T.accept(g, ref); T.bill(g, o.id, [[o.line, 10, 100, 18]]); const fake = { name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('no pdf at all') };
  const a = await on(g, 'admin'), { p } = a; await a.go('vault'); await p.click('text=Add a document'); await p.fill('#u-title', 'Test policy'); await p.setInputFiles('#u-file', fake); await a.refuses(/is none/); assert.equal(await p.inputValue('#u-title'), 'Test policy'); await a.end();
  // The server looks at the first bytes too. Its refusal stays in the form and leaves the waiting list.
  const b = await on(g, 'purchase'); const r = await b.p.evaluate(async () => { try { await window.BALSONS.ui.keepFile('data:application/pdf;base64,' + btoa('no pdf at all'), { folder: 'bills', category: 'Vendor bill', title: 'x' }); return 'saved'; } catch (e) { return e.message + ' ' + window.BALSONS.records.status().refused; } });
  assert.match(r, /Only JPG, PNG and PDF.* 0$/); assert.equal(g.table('Vault_Documents').length, 0); await b.end();
});

test('typing stock without internet: the item counts as entered at once, and a refused number does not stay in the list', async () => {
  const g = readyGoogle(), tools = ['Test wrench', 'Test shackle', 'Test cable'].map(name => ({ id: 'HF-00' + (['Test wrench', 'Test shackle', 'Test cable'].indexOf(name) + 1), cat: 'Hardware & Fasteners', name, spec: '', uom: 'EA', qty: 4 })), r = g.as('store', 'storeImport', { code: code(), pin: g.pins.store, confirm: 'IMPORT', file: { tools } }); assert.ok(r.ok, r.error);
  const a = await on(g, 'store', { at: '#have:list' }), { p, d } = a, type = async (id, v) => { const w = p.locator('#hv-list .bp-editing input'); if (!await w.count()) await row1(a, '#hv-list', id).locator('[title="Change On the shelf"]').click(); await w.fill(v); await p.keyboard.press('Enter'); };
  await type('HF-001', '1.5'); await a.toast(/HF-001: 1.5 was not saved.*decimals/); await p.keyboard.press('Escape'); await p.waitForTimeout(200); assert.match(await row1(a, '#hv-list', 'HF-001').innerText(), /Not entered yet/i); assert.doesNotMatch(await row1(a, '#hv-list', 'HF-001').innerText(), /^\s*1\.5\s*$/m);
  await d.net(false); await type('HF-002', '6'); await a.toast(/HF-002: 6 is safe on this device/); await p.keyboard.press('Escape'); await p.waitForFunction(() => { const t = Array.from(document.querySelectorAll('#hv-list tr[data-i]')).find(x => /HF-002/.test(x.innerText)); return !t || !/Not entered yet/i.test(t.innerText); });
  await d.net(true); await p.evaluate(() => window.BALSONS.records.sync()); await W.until(p, () => window.BALSONS.records.status().waiting === 0); assert.equal(row(g, 'Tools', 'itemId', 'HF-002').qty, 6); await a.end();
});
});
