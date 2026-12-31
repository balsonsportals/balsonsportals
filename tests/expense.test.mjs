/* The Expense Portal on the server (Document 09): only Admin, the money to the paisa, bills, questions, closed days. Every name and amount is invented. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readyGoogle, createGoogle, code } from './google-emulator.mjs';
import { day, entry, send, make, upload } from './known-dates.mjs';
const require = createRequire(import.meta.url), D = require('../shared/dictionary.js'), E = require('../shared/expense.js');
const CASH = 'WLT-001', BANK = 'WLT-002', TODAY = day(0);
const TABLES = Object.keys(D.TABLES).filter(t => D.TABLES[t].db === 'expense');
const one = (g, table, operation, data, more) => g.as('admin', 'save', { entries: [entry(table, operation, data, more)] }).results[0];
const no = (r, re, what = '') => { assert.equal(r.state || (r.ok ? 'ok' : 'refused'), 'refused', what + ' was accepted: ' + JSON.stringify(r).slice(0, 300)); assert.match(r.error, re); return r; };
const change = (g, table, key, data, more = {}) => { const r = g.table(table).find(x => x[D.TABLES[table].key] === key); return one(g, table, 'update', data, { recordId: r.recordId, base: r.version, ...more }); };
const drop = (g, table, key, reason = 'Entered by mistake') => { const r = g.table(table).find(x => x[D.TABLES[table].key] === key); return one(g, table, 'cancel', {}, { recordId: r.recordId, base: r.version, reason }); };
const person = (g, name, more = {}) => make(g, 'admin', 'Wallets', { name, ...more }).key;
const move = (g, kind, from, to, amount, more = {}) => make(g, 'admin', 'Money_Moves', { date: TODAY, kind, from, to, amount, ...(kind === 'Money given' ? { purpose: 'Site expenses' } : {}), ...more }).key;
const spend = (walletId, item, amount, more = {}) => ({ date: TODAY, walletId, lines: [{ item, amount }], ...more });
const pay = (g, ...a) => make(g, 'admin', 'Expenses', spend(...a)).key;
const book = g => ({ wallets: g.table('Wallets'), moves: g.table('Money_Moves'), advances: g.table('Advances'), expenses: g.table('Expenses'), back: g.table('Reimbursements'), counts: g.table('Cash_Counts'), closed: g.table('Closed_Days'), limits: g.table('Expense_Limits'), regular: g.table('Regular_Payments'), docs: g.table('Vault_Documents'), bills: g.table('Vendor_Bills'), vendors: g.table('Vendors'), workers: g.table('Employees') });
const bal = (g, w) => (E.sums(book(g)).balance[w] || 0) / 100, fits = g => assert.deepEqual(E.check(book(g)), []), spent = g => E.sums(book(g)).spent / 100;
const step = (g, body) => g.as('admin', 'expenseStep', { code: code(), ...body });
const at = (g, days, fn) => { const was = g.clock; g.clock = days * 86400000; assert.ok(g.signIn('admin').ok); try { return fn(); } finally { g.clock = was; assert.ok(g.signIn('admin').ok); } };
const JPG = n => 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, n]).toString('base64');

test('R-EX-01 exactly 5 seats, and every expense request is accepted only from Admin', () => {
  const g = readyGoogle({ purchase: true }); assert.deepEqual(D.SEATS, ['admin', 'hr', 'gate', 'store', 'purchase']);
  no(g.as('admin', 'saveSeat', { seat: 'expense', username: 'expense.desk', pin: '135790' }), /exactly 5 seats/);
  move(g, 'Money received', '', CASH, 1000); const rec = g.table('Money_Moves')[0], doc = upload(g, 'admin', { department: 'expense', folder: 'bills', title: 'Bill' });
  const file = g.table('Vault_Documents').find(d => d.documentId === doc.key);
  for (const seat of ['hr', 'gate', 'store', 'purchase']) {
    for (const t of TABLES) for (const op of ['create', 'update', 'cancel']) no(g.as(seat, 'save', { entries: [entry(t, op, {}, { recordId: rec.recordId, base: 1, reason: 'Try' })] }).results[0], /belong to|cannot be saved here/);
    for (const s of ['close', 'reverse']) no(g.as(seat, 'expenseStep', { code: code(), step: s, day: TODAY, table: 'Money_Moves', recordId: rec.recordId, reason: 'Try' }), /not allowed/);
    no(g.as(seat, 'history', { table: 'Money_Moves', recordId: rec.recordId }), /cannot see/); no(g.as(seat, 'reveal', { table: 'Wallets', recordId: 'wallet-cash' }), /cannot open/);
    no(g.as(seat, 'openFile', { recordId: file.recordId }), /not found/); assert.equal(g.table('Vault_Documents').filter(d => d.department === 'expense').length, 1);
    const up = g.as(seat, 'upload', { code: code(), department: 'expense', folder: 'bills', title: 'Bill', file: JPG(1) }); assert.ok(!up.ok || g.table('Vault_Documents').filter(d => d.department === 'expense').length === 1);
  }
  no(g.post({ action: 'expenseStep', token: 'x'.repeat(64), code: code(), step: 'close', day: TODAY }), /sign in/i);
  assert.equal(g.table('Money_Moves').length, 1); assert.equal(g.table('Closed_Days').length, 0);
});

test('R-EX-02 no expense record, figure, file or name of the database reaches HR, Main Gate, Store or Purchase', () => {
  const g = readyGoogle({ purchase: true }), w = person(g, 'Zebrafish Wallet'); move(g, 'Money received', '', CASH, 98765.43); move(g, 'Money given', CASH, w, 4321.09, { purpose: 'Quokka trip' });
  const x = pay(g, w, 'Lunch', 1234.56, { shop: 'Narwhal Canteen', billNo: 'NW-77' }); upload(g, 'admin', { department: 'expense', folder: 'bills', title: 'Narwhal bill', reference: x });
  no(g.as('admin', 'save', { entries: [entry('Expenses', 'create', spend(w, 'Lunch', 5000))] }).results[0], /does not hold enough/);
  for (const seat of ['hr', 'gate', 'store', 'purchase']) {
    const got = JSON.stringify([g.as(seat, 'changes', { since: {}, epochs: {}, full: D.DATABASES }), g.as(seat, 'changes', { since: { expense: 1 }, epochs: { expense: '9' }, full: ['expense'] }), g.as(seat, 'me'), g.as(seat, 'clashes'), g.signIn(seat)]);
    assert.doesNotMatch(got, /Zebrafish|Quokka|Narwhal|98765\.43|4321\.09|1234\.56|expense/i, seat);
  }
  const mine = JSON.stringify(g.as('admin', 'changes', { since: {}, epochs: {}, full: D.DATABASES })); for (const word of ['Zebrafish', 'Quokka', 'Narwhal', '1234.56']) assert.ok(mine.includes(word), word);
});

test('R-EX-03, R-EX-04 only the 23 items, and a bill needs its item, amount, day and wallet', () => {
  const g = readyGoogle(); move(g, 'Money received', '', CASH, 50000); assert.equal(D.EXPENSE_ITEMS.length, 23); assert.equal(Object.keys(D.EXPENSE_LIST).length, 5);
  for (const item of ['Salary', 'lunch', 'Machinery hire', 'Several items', '', 'constructor']) no(one(g, 'Expenses', 'create', spend(CASH, item, 100)), /23 items|Choose the item/);
  no(one(g, 'Expenses', 'create', { date: TODAY, walletId: CASH, item: 'Salary', total: 10 }), /23 items/);
  no(one(g, 'Expenses', 'create', spend(CASH, 'Lunch', '')), /Enter the amount/); no(one(g, 'Expenses', 'create', spend(CASH, 'Lunch', -5)), /cannot be negative|Enter the amount/); no(one(g, 'Expenses', 'create', spend(CASH, 'Lunch', 0)), /Enter the amount/);
  no(one(g, 'Expenses', 'create', spend('', 'Lunch', 10)), /Paid from/); no(one(g, 'Expenses', 'create', spend('WLT-099', 'Lunch', 10)), /was not found/); no(one(g, 'Expenses', 'create', { ...spend(CASH, 'Lunch', 10), date: '' }), /Date/);
  no(one(g, 'Expenses', 'create', { date: TODAY, walletId: CASH }), /Choose the item/); no(one(g, 'Expenses', 'create', { ...spend(CASH, 'Lunch', 10), lines: [{ item: 'Lunch', amount: 10, wage: 5 }] }), /not known/);
  assert.equal(g.table('Expenses').length, 0); for (const item of D.EXPENSE_ITEMS) pay(g, CASH, item, 11.25); assert.equal(spent(g), 23 * 11.25); assert.match(g.table('Expenses')[0].expenseId, /^BHLS-EXP-\d\d-\d\d-0001$/); fits(g);
});

test('EXP-03, R-EX-11 several items on one bill: the lines add up to the bill, to the paisa, and stand in the sheet one by one', () => {
  const g = readyGoogle(); move(g, 'Money received', '', CASH, 5000);
  const lines = [{ item: 'Stationery', amount: 100.1, qty: 2, unit: 'NOS', rate: 50.05 }, { item: 'Drinking Water Jars', amount: 200.2, qty: 10, unit: 'NOS', rate: 20.02 }];
  no(one(g, 'Expenses', 'create', { date: TODAY, walletId: CASH, lines, total: 300.31 }), /come to Rs 300.30, but the bill says Rs 300.31/); no(one(g, 'Expenses', 'create', { date: TODAY, walletId: CASH, lines: [{ ...lines[0], amount: 150 }] }), /Quantity and rate come to/);
  const id = make(g, 'admin', 'Expenses', { date: TODAY, walletId: CASH, lines, total: 300.3 }).key, x = g.table('Expenses')[0]; assert.equal(x.item, 'Several items'); assert.equal(x.total, 300.3);
  assert.deepEqual(g.table('Expense_Lines').map(l => [l.expenseId, l.line, l.item, l.category, l.amount, l.status]), [[id, 1, 'Stationery', 'Site Administration', 100.1, 'Noted'], [id, 2, 'Drinking Water Jars', 'Food & Welfare', 200.2, 'Noted']]);
  no(change(g, 'Expenses', id, { total: 400 }), /has 2 lines/); assert.equal(change(g, 'Expenses', id, { lines: [lines[1]] }).state, 'saved'); assert.equal(g.table('Expenses')[0].total, 200.2); assert.equal(g.table('Expenses')[0].item, 'Drinking Water Jars');
  assert.deepEqual(g.table('Expense_Lines').map(l => [l.item, l.amount, l.status]), [['Drinking Water Jars', 200.2, 'Noted'], ['Drinking Water Jars', 200.2, 'Cancelled']]);
  assert.equal(change(g, 'Expenses', id, { total: 250 }).state, 'saved'); assert.deepEqual([g.table('Expenses')[0].lines[0].amount, g.table('Expenses')[0].lines[0].rate], [250, undefined]); assert.deepEqual(JSON.parse(g.run('JSON.stringify(expenseCheck_())'))[0], true);
});

test('R-EX-06, R-EX-07 the example of the document: only an expense is spending, and a balance is never typed', () => {
  const g = readyGoogle(), ravi = person(g, 'Sample Ravi'), sunil = person(g, 'Sample Sunil'), see = (...x) => assert.deepEqual([bal(g, CASH), bal(g, ravi), bal(g, sunil), spent(g)], x);
  move(g, 'Money received', '', CASH, 50000); see(50000, 0, 0, 0); move(g, 'Money given', CASH, ravi, 10000); see(40000, 10000, 0, 0); pay(g, ravi, 'Lunch', 3000); see(40000, 7000, 0, 3000);
  move(g, 'Transfer', ravi, sunil, 2000); see(40000, 5000, 2000, 3000); move(g, 'Money returned', ravi, CASH, 1000); see(41000, 4000, 2000, 3000);
  no(one(g, 'Expenses', 'create', spend(sunil, 'Local Travel', 2400)), /Rs 400 is missing. Was the rest the own money/); const x = pay(g, sunil, 'Local Travel', 2400, { own: 400 }); see(41000, 4000, 0, 5400);
  assert.equal(E.sums(book(g)).owed, 40000); make(g, 'admin', 'Reimbursements', { date: TODAY, from: CASH, walletId: sunil, expenses: [x] }); see(40600, 4000, 0, 5400); assert.equal(E.sums(book(g)).owed, 0); fits(g);
  for (const data of [{ balance: 5 }, { opening: 5 }]) no(change(g, 'Wallets', ravi, data), /not in the dictionary/);
  no(one(g, 'Expenses', 'create', { ...spend(CASH, 'Lunch', 10), reversedBy: 'x' }), /filled by the system/);
});

test('R-EX-08 no fund and no wallet goes below zero, not by one paisa, not on an earlier day and not from a second device', () => {
  const g = readyGoogle(), w = person(g, 'Sample Ravi'); move(g, 'Money received', '', CASH, 100, { date: day(-2) }); no(one(g, 'Money_Moves', 'create', { date: TODAY, kind: 'Money given', from: CASH, to: w, amount: 100.01, purpose: 'Test' }), /Rs 0.01 is missing/);
  no(one(g, 'Money_Moves', 'create', { date: day(-3), kind: 'Money given', from: CASH, to: w, amount: 10, purpose: 'Test' }), /does not hold enough on/);
  move(g, 'Money given', CASH, w, 100, { date: day(-1) }); const id = pay(g, w, 'Lunch', 60); const recv = g.table('Money_Moves')[0].moveId; no(drop(g, 'Money_Moves', recv), /does not hold enough/); no(change(g, 'Money_Moves', recv, { amount: 99.99 }), /does not hold enough/); no(change(g, 'Money_Moves', recv, { date: TODAY }), /does not hold enough/);
  // two devices spend the same last money: the second one is refused, and nothing is lost on it
  const two = g.as('admin', 'save', { entries: [entry('Expenses', 'create', spend(w, 'Tea & Snacks', 40)), entry('Expenses', 'create', spend(w, 'Tea & Snacks', 40))] }).results; assert.equal(two[0].state, 'saved'); no(two[1], /does not hold enough/); assert.equal(two[1].reason, 'NOT_ENOUGH');
  assert.equal(drop(g, 'Expenses', id).state, 'saved'); assert.equal(bal(g, w), 60); fits(g);
});

test('R-EX-09 an entry that is sent again is saved once, also when the script stopped in between', () => {
  const g = readyGoogle(), w = person(g, 'Sample Ravi'); move(g, 'Money received', '', CASH, 1000);
  for (const [table, data] of [['Money_Moves', { date: TODAY, kind: 'Money given', from: CASH, to: w, amount: 500, purpose: 'Test' }], ['Expenses', spend(w, 'Lunch', 100, { lines: [{ item: 'Lunch', amount: 60 }, { item: 'Breakfast', amount: 40 }] })]]) {
    const e = entry(table, 'create', data), first = g.as('admin', 'save', { entries: [e] }).results[0], again = g.as('admin', 'save', { entries: [e] }).results[0]; assert.equal(first.state, 'saved', first.error); assert.equal(again.state, 'already'); assert.equal(again.key, first.key);
  }
  assert.equal(g.table('Money_Moves').length, 2); assert.equal(g.table('Advances').length, 1); assert.equal(g.table('Expenses').length, 1); assert.equal(g.table('Expense_Lines').length, 2);
  // the entry was written, but its lines were not
  g.run(`const real = expenseLines_; expenseLines_ = function () { expenseLines_ = real; throw new Error('Google stopped'); }`); const e = entry('Expenses', 'create', spend(w, 'Lunch', 70));
  assert.equal(g.as('admin', 'save', { entries: [e] }).results[0].state, 'retry'); assert.equal(g.as('admin', 'save', { entries: [e] }).results[0].state, 'already'); assert.equal(g.table('Expense_Lines').length, 3); assert.equal(bal(g, w), 330); assert.equal(JSON.parse(g.run('JSON.stringify(expenseCheck_())'))[0], true);
});

test('R-EX-10 the same bill of a shop is refused, here and when it stands in Purchase, also with other spaces', () => {
  const g = readyGoogle({ purchase: true }); move(g, 'Money received', '', CASH, 90000); const id = pay(g, CASH, 'Stationery', 300, { shop: 'Sample Stores', billNo: 'SS/26-27/ 12' });
  no(one(g, 'Expenses', 'create', spend(CASH, 'Stationery', 299, { shop: 'M/s SAMPLE  stores', billNo: 'ss-26-27-12' })), new RegExp('stands in Expense already, as ' + id)); pay(g, CASH, 'Stationery', 299, { shop: 'Other Stores', billNo: 'SS/26-27/12' });
  no(one(g, 'Expenses', 'create', spend(CASH, 'Lunch', 10, { billNo: '5' })), /Write the shop/);
  const v = make(g, 'purchase', 'Vendors', { name: 'Sample Traders' }).key; g.run(`insert_('Vendor_Bills', { vendorId: ${JSON.stringify(v)}, orderId: 'BHLS-PO-1', billNo: 'T 77', billDate: ${JSON.stringify(TODAY)}, total: 450, paper: 'Tax invoice', lines: [{}] }, 'invented-bill-0001', SYSTEM_)`);
  no(one(g, 'Expenses', 'create', spend(CASH, 'Stationery', 450, { shop: 'sample traders', billNo: 't77' })), /stands in Purchase already, as /);
  const near = pay(g, CASH, 'Stationery', 450, { shop: 'Sample Traders' }), b = book(g), q = E.questions(b, b.expenses.find(e => e.expenseId === near)); assert.deepEqual(q.map(x => x.kind), ['purchase']); assert.match(q[0].text, /T 77 of Sample Traders/);
});

test('R-EX-12 a day cannot be closed while a question is open, and each answer needs a reason', () => {
  const g = readyGoogle(); move(g, 'Money received', '', CASH, 90000, { date: day(-1) }); const a = pay(g, CASH, 'Lunch', 600, { date: day(-1), shop: 'Sample Canteen' }), b = pay(g, CASH, 'Lunch', 600, { shop: 'Sample Canteen' }), c = pay(g, CASH, 'Lunch', 600, { shop: 'Sample canteen' });
  no(step(g, { step: 'close', day: TODAY }), /Close the earlier days first/); no(step(g, { step: 'close', day: day(-1) }), /1 entry has an open question/); no(step(g, { step: 'close', day: day(1) }), /future/); no(step(g, { step: 'close', day: day(-5) }), /no entries/);
  const x = n => { const k = book(g), e = k.expenses.find(y => y.expenseId === n); return E.open(k, e).map(q => q.key); }; assert.deepEqual(x(a), ['bill']); assert.deepEqual(x(b), ['bill']); assert.equal(x(c).length, 2); const same = x(c).find(k => k.startsWith('same:'));
  upload(g, 'admin', { department: 'expense', folder: 'bills', title: 'Bill', reference: a }); assert.deepEqual(x(a), []); assert.ok(step(g, { step: 'close', day: day(-1) }).ok);
  assert.equal(change(g, 'Expenses', b, { noBill: 'The canteen gives no bill' }).state, 'saved'); no(change(g, 'Expenses', c, { answers: { [same]: { how: 'It is right', why: ' ' } } }), /Write a reason/); no(change(g, 'Expenses', c, { answers: { other: { why: 'Because' } } }), /not known/);
  assert.equal(change(g, 'Expenses', c, { noBill: 'No bill given', answers: { [same]: { how: 'It is right', why: 'Second group of workers', by: 'Somebody else' } } }).state, 'saved'); const e = g.table('Expenses').find(y => y.expenseId === c); assert.equal(e.answers[same].by, 'Test Admin'); assert.equal(e.answers[same].of, 600);
  assert.equal(change(g, 'Expenses', c, { lines: [{ item: 'Lunch', amount: 600, persons: 12 }] }).state, 'saved'); assert.deepEqual(x(c), []); assert.ok(step(g, { step: 'close', day: TODAY }).ok); no(step(g, { step: 'close', day: TODAY }), /closed already/);
  const d = g.table('Closed_Days'); assert.deepEqual(d.map(y => [y.day, y.entries, y.total]), [[day(-1), 2, 600], [TODAY, 2, 1200]]); assert.deepEqual(d[1].balances, { [CASH]: 88200 }); fits(g);
});

test('EXP-12, R-EX-13 an entry of a closed day cannot be changed in any field, only reversed, and nothing is deleted', () => {
  const g = readyGoogle({ sheets: true }), w = person(g, 'Sample Ravi'); const recv = move(g, 'Money received', '', CASH, 5000, { date: day(-1) }), give = move(g, 'Money given', CASH, w, 1000, { date: day(-1) }), x = pay(g, w, 'Lunch', 400, { date: day(-1), shop: 'Sample Canteen', billNo: 'C1' }), own = pay(g, w, 'Tea & Snacks', 50, { date: day(-1), own: 50 });
  const back = make(g, 'admin', 'Reimbursements', { date: day(-1), from: CASH, walletId: w, expenses: [own] }).key; assert.ok(step(g, { step: 'close', day: day(-1) }).ok); const before = JSON.stringify([g.table('Expenses'), g.table('Money_Moves'), g.table('Reimbursements')]);
  const value = (f, v) => f.type === 'm' ? 77 : f.type === 'd' ? day(-3) : f.type === 'b' ? !v : f.type === 'j' ? (f.name === 'lines' ? [{ item: 'Lunch', amount: 1 }] : ['x']) : f.name === 'status' ? 'Not accepted' : f.one ? f.one.find(o => o !== v) : 'Other';
  for (const [table, key] of [['Expenses', x], ['Money_Moves', recv], ['Money_Moves', give], ['Reimbursements', back]]) {
    for (const f of D.TABLES[table].fields) if (!(table === 'Expenses' && ['answers', 'noBill', 'badBill'].includes(f.name))) no(change(g, table, key, { [f.name]: value(f, g.table(table).find(r => r[D.TABLES[table].key] === key)[f.name]) }), /closed|cannot be changed|filled by|must be|stay as they are|reversal/, f.name);
    no(drop(g, table, key), /closed/);
  }
  const cols = D.columns('Expenses').map(c => c.name), said = g.typeCells('expense', 'Expenses', 2, cols.indexOf('total') + 1, [[1]]); assert.match(said, /Not saved.*closed/); assert.equal(JSON.stringify([g.table('Expenses'), g.table('Money_Moves'), g.table('Reimbursements')]), before);
  no(one(g, 'Expenses', 'create', spend(w, 'Lunch', 10, { date: day(-1) })), /are closed. Use the date of today/); no(change(g, 'Wallets', CASH, { status: 'Closed' }), /site fund always stays/);
  no(step(g, { step: 'reverse', table: 'Expenses', recordId: 'x', reason: 'Wrong' }), /not found/); const rid = (t, k) => g.table(t).find(r => r[D.TABLES[t].key] === k).recordId;
  no(step(g, { step: 'reverse', table: 'Expenses', recordId: rid('Expenses', x) }), /Write a reason/); no(step(g, { step: 'reverse', table: 'Expenses', recordId: rid('Expenses', own), reason: 'Wrong' }), /was paid back/); no(step(g, { step: 'reverse', table: 'Money_Moves', recordId: rid('Money_Moves', give), reason: 'Wrong' }), /does not hold enough/);
  const body = { code: code(), step: 'reverse', table: 'Expenses', recordId: rid('Expenses', x), reason: 'Wrong amount' }, r = g.as('admin', 'expenseStep', body); assert.ok(r.ok, r.error); assert.ok(g.as('admin', 'expenseStep', body).ok); assert.equal(g.table('Expenses').length, 3);
  const [old, , turn] = g.table('Expenses'); assert.deepEqual([turn.total, turn.reversalOf, turn.date, turn.lines[0].amount, old.reversedBy, old.total], [-400, x, TODAY, -400, turn.expenseId, 400]); assert.equal(bal(g, w), 1000); assert.equal(spent(g), 50); fits(g);
  no(step(g, { ...body, code: code() }), /taken back already/); no(step(g, { ...body, code: code(), recordId: turn.recordId }), /taken back already/); no(drop(g, 'Expenses', turn.expenseId), /reversal/); pay(g, w, 'Lunch', 410, { shop: 'Sample Canteen', billNo: 'C1' });
  assert.ok(step(g, { step: 'reverse', table: 'Reimbursements', recordId: rid('Reimbursements', back), reason: 'Paid to the wrong person' }).ok); assert.equal(E.owedList(book(g), w).length, 1); assert.ok(step(g, { step: 'reverse', table: 'Expenses', recordId: rid('Expenses', own), reason: 'Not a site cost' }).ok); assert.equal(E.owedList(book(g), w).length, 0); assert.equal(E.sums(book(g)).owed, 0);
  assert.equal(JSON.parse(g.run('JSON.stringify(expenseCheck_())'))[0], true); fits(g); const log = g.table('Audit_Log').map(a => a.action); for (const a of ['DAY_CLOSED', 'REVERSED']) assert.ok(log.includes(a), a);
});

test('EXP-10, R-EX-14 own money is paid back once, and never when the expense was not accepted', () => {
  const g = readyGoogle(), w = person(g, 'Sample Ravi'), v = person(g, 'Sample Sunil'); move(g, 'Money received', '', CASH, 5000); const a = pay(g, w, 'Auto/Taxi', 120.5, { own: 120.5 }), b = pay(g, w, 'Lunch', 80, { own: 80 }), c = pay(g, w, 'Lunch', 90, { own: 90 });
  no(change(g, 'Expenses', b, { status: 'Not accepted' }), /Write why/); assert.equal(change(g, 'Expenses', b, { status: 'Not accepted' }, { reason: 'Not a site cost' }).state, 'saved'); const back = (expenses, walletId = w, more = {}) => one(g, 'Reimbursements', 'create', { date: TODAY, from: CASH, walletId, expenses, ...more });
  no(back([b]), /no own money/); no(back([a, a]), /no own money/); no(back([a], v), /no own money of Sample Sunil/); no(back([a], w, { amount: 500 }), /come to Rs 120.50/); no(back([]), /Choose the expenses/); no(back([a], w, { from: v }), /cash box or the bank/);
  const r = back([a, c]); assert.equal(r.state, 'saved', r.error); assert.equal(g.table('Reimbursements')[0].amount, 210.5); no(back([a]), /no own money/); no(change(g, 'Expenses', a, { total: 100 }), /was paid back with BHLS-RMB/); no(drop(g, 'Expenses', a), /was paid back/); no(change(g, 'Expenses', a, { status: 'Not accepted' }, { reason: 'No' }), /was paid back/);
  assert.equal(E.sums(book(g)).spent, 21050); assert.equal(drop(g, 'Reimbursements', r.key).state, 'saved'); assert.equal(E.owedList(book(g), w).length, 2); no(one(g, 'Expenses', 'create', spend(CASH, 'Lunch', 10, { own: 5 })), /wallet of the person/); no(one(g, 'Expenses', 'create', spend(w, 'Lunch', 10, { own: 10.01 })), /more than the total/); fits(g);
});

test('Not accepted: the money counts again as held by the person', () => {
  const g = readyGoogle(), w = person(g, 'Sample Ravi'); move(g, 'Money received', '', CASH, 500); move(g, 'Money given', CASH, w, 500); const x = pay(g, w, 'Lunch', 200); assert.equal(bal(g, w), 300); assert.equal(change(g, 'Expenses', x, { status: 'Not accepted' }, { reason: 'Private lunch' }).state, 'saved'); assert.equal(bal(g, w), 500); assert.equal(spent(g), 0); assert.equal(g.table('Expense_Lines')[0].status, 'Not accepted');
  move(g, 'Money returned', w, CASH, 400); no(change(g, 'Expenses', x, { status: 'Noted' }), /does not hold enough/); fits(g);
});

test('R-EX-15 no date in the future, and an entry older than 7 days needs a reason', () => {
  const g = readyGoogle(); no(one(g, 'Money_Moves', 'create', { date: day(1), kind: 'Money received', to: CASH, amount: 5 }), /future/); no(one(g, 'Money_Moves', 'create', { date: day(-8), kind: 'Money received', to: CASH, amount: 5 }), /older than 7 days/); move(g, 'Money received', '', CASH, 500, { date: day(-8), lateReason: 'The slip came late' });
  no(one(g, 'Expenses', 'create', spend(CASH, 'Lunch', 5, { date: day(1) })), /future/); no(one(g, 'Expenses', 'create', spend(CASH, 'Lunch', 5, { date: day(-8) })), /older than 7 days/); pay(g, CASH, 'Lunch', 5, { date: day(-7) }); pay(g, CASH, 'Lunch', 5, { date: day(-8), lateReason: 'The bill came late' }); no(one(g, 'Expenses', 'create', spend(CASH, 'Lunch', 5, { billDate: day(2) })), /future/);
});

test('EXP-08, EXP-09, R-EX-16 one advance from the first to the last day: settled oldest first, late, and every step in the history and the audit log', () => {
  const g = readyGoogle(), w = person(g, 'Sample Ravi', { empId: 'BHLS-OR-D-001' }), v = person(g, 'Sample Sunil'); no(one(g, 'Wallets', 'create', { name: 'Second', empId: 'BHLS-OR-D-001' }), /has a wallet already/); no(one(g, 'Wallets', 'create', { name: 'sample  ravi' }), /with the name/); no(one(g, 'Wallets', 'create', { name: 'Second cash box', kind: 'Cash box' }), /two parts already/);
  move(g, 'Money received', '', CASH, 5000, { date: day(-7) }); no(one(g, 'Money_Moves', 'create', { date: TODAY, kind: 'Money given', from: CASH, to: w, amount: 10 }), /what the money is for/); const a = move(g, 'Money given', CASH, w, 1000, { date: day(-7), dueDate: day(-2), purpose: 'Canteen' }), b = move(g, 'Money given', CASH, w, 500, { date: day(-6) });
  let adv = g.table('Advances'); assert.deepEqual(adv.map(x => [x.moveId, x.walletId, x.amount, x.purpose, x.dueDate]), [[a, w, 1000, 'Canteen', day(-2)], [b, w, 500, 'Site expenses', day(1)]]); assert.match(adv[0].advanceId, /^BHLS-SAD-/);
  pay(g, w, 'Lunch', 700); let l = E.lots(book(g), w, TODAY); assert.deepEqual(l.map(x => [x.settled, x.open, x.late]), [[70000, 30000, 2], [0, 50000, 0]]); assert.equal(l.reduce((n, x) => n + x.open, 0), bal(g, w) * 100); assert.ok(E.alerts(book(g), TODAY).some(x => x.key === 'late' && /Sample Ravi Rs 300, 2 days/.test(x.text)));
  assert.equal(change(g, 'Advances', adv[0].advanceId, { dueDate: day(3), note: 'More time' }).state, 'saved'); no(change(g, 'Advances', adv[0].advanceId, { amount: 5 }), /Only the purpose/); no(one(g, 'Advances', 'create', { moveId: a, walletId: w, date: TODAY, amount: 5 }), /made and cancelled with its entry/); no(drop(g, 'Advances', adv[0].advanceId), /made and cancelled with its entry/);
  no(change(g, 'Wallets', w, { status: 'Closed' }), /still holds Rs 800/); no(drop(g, 'Wallets', w), /has entries/); move(g, 'Transfer', w, v, 100); move(g, 'Moved to HR', w, '', 200); move(g, 'Money returned', w, CASH, 500); assert.equal(bal(g, w), 0); assert.equal(change(g, 'Wallets', w, { status: 'Closed' }).state, 'saved'); no(one(g, 'Money_Moves', 'create', { date: TODAY, kind: 'Money given', from: CASH, to: w, amount: 10, purpose: 'x' }), /is closed/);
  const c = move(g, 'Money given', CASH, v, 50); assert.equal(drop(g, 'Money_Moves', c).state, 'saved'); adv = g.table('Advances'); assert.equal(adv.find(x => x.moveId === c).status, 'Cancelled'); fits(g);
  const hist = g.as('admin', 'history', { table: 'Money_Moves', recordId: g.table('Money_Moves').find(m => m.moveId === c).recordId }).history; assert.deepEqual(hist.map(h => [h.operation, h.operator, h.reason]), [['create', 'Test Admin', ''], ['cancel', 'Test Admin', 'Entered by mistake']]); assert.ok(g.table('Audit_Log').some(r => r.action === 'RECORD_CANCELLED' && r.record === c)); assert.ok(g.table('Audit_Log').some(r => r.action === 'SYNC' && r.detail.includes(a)));
});

test('EXP-06 each kind of movement goes only the right way', () => {
  const g = readyGoogle(), w = person(g, 'Sample Ravi'), v = person(g, 'Sample Sunil'), ids = ['', CASH, BANK, w, v]; move(g, 'Opening balance', '', CASH, 100); move(g, 'Opening balance', '', BANK, 200); move(g, 'Opening balance', '', w, 300); move(g, 'Money received', '', BANK, 10000); move(g, 'Transfer', BANK, CASH, 5000); move(g, 'Money given', BANK, v, 100);
  const cls = id => !id ? '' : id === CASH || id === BANK ? 'fund' : 'person', right = { 'Money received': ['>fund'], 'Money given': ['fund>person'], Transfer: ['fund>fund', 'person>person'], 'Money returned': ['person>fund'], 'Money sent back': ['fund>'], 'Moved to HR': ['person>'], 'Opening balance': ['>fund', '>person'] }; let good = 0, bad = 0;
  for (const kind of D.MONEY_KINDS) for (const from of ids) for (const to of ids) { const r = one(g, 'Money_Moves', 'create', { date: TODAY, kind, from, to, amount: 1, purpose: 'Test' }), ok = right[kind].includes(cls(from) + '>' + cls(to)) && from !== to && !(kind === 'Opening balance' && to !== v); if (ok) { assert.equal(r.state, 'saved', kind + from + to + r.error); good++; } else { no(r, /./); bad++; } }
  assert.equal(good, 2 + 4 + 4 + 4 + 2 + 2 + 1); assert.equal(good + bad, 175); fits(g); assert.equal(spent(g), 0); no(change(g, 'Money_Moves', g.table('Money_Moves')[0].moveId, { kind: 'Money received' }), /cannot be changed/);
});

test('R-EX-05 one thousand mixed entries fit to the paisa, checked after each one', () => {
  const g = readyGoogle(), people = ['Sample A', 'Sample B', 'Sample C', 'Sample D'].map(n => person(g, n)); let seed = 20261230; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, paise = m => (1 + rnd(m)) / 100;
  // A second, simple bookkeeping that knows nothing of the shared file.
  const own = { [CASH]: 0, [BANK]: 0 }; people.forEach(p => { own[p] = 0; }); let spentAll = 0, owed = 0, inside = 0, saved = 0, refused = 0; const open = [], r2 = x => Math.round(x * 100) / 100;
  const funds = [CASH, BANK], pick = l => l[rnd(l.length)], todo = [];
  while (saved + refused < 1000) {
    const k = rnd(10), p = pick(people), f = pick(funds), a = k < 2 ? paise(900000) : paise(90000); let e, fx;
    if (k < 1) { e = ['Money_Moves', { kind: 'Money received', to: f, amount: a }]; fx = () => { own[f] += a; inside += a; }; }
    else if (k < 3) { e = ['Money_Moves', { kind: 'Money given', from: f, to: p, amount: a, purpose: 'Test' }]; fx = own[f] - a > -0.001 && (() => { own[f] -= a; own[p] += a; }); }
    else if (k < 4) { const q = pick(people.filter(x => x !== p)); e = ['Money_Moves', { kind: 'Transfer', from: p, to: q, amount: a }]; fx = own[p] - a > -0.001 && (() => { own[p] -= a; own[q] += a; }); }
    else if (k < 5) { const kind = pick(['Money returned', 'Moved to HR']); e = ['Money_Moves', { kind, from: p, to: kind === 'Moved to HR' ? '' : f, amount: a }]; fx = own[p] - a > -0.001 && (() => { own[p] -= a; if (kind === 'Moved to HR') inside -= a; else own[f] += a; }); }
    else if (k < 9) { const w = pick([p, p, f]), b = paise(5000), part = w === p && rnd(4) === 0 ? r2(Math.min(a + b, paise(4000))) : 0, t = r2(a + b); e = ['Expenses', { walletId: w, own: part, lines: [{ item: pick(D.EXPENSE_ITEMS.slice(0, 22)), amount: a }, { item: pick(D.EXPENSE_ITEMS.slice(0, 22)), amount: b }] }]; fx = own[w] - (t - part) > -0.001 && (id => { own[w] -= t - part; spentAll += t; inside -= t - part; owed += part; if (part) open.push([id, w, part]); }); }
    else if (open.length) { const [id, w, part] = open[0]; e = ['Reimbursements', { from: f, walletId: w, expenses: [id] }]; fx = own[f] - part > -0.001 && (() => { open.shift(); own[f] -= part; owed -= part; inside -= part; }); } else continue;
    const r = one(g, e[0], 'create', { date: TODAY, ...e[1] }); assert.equal(r.state, fx ? 'saved' : 'refused', JSON.stringify(e) + r.error); if (fx) { fx(r.key); saved++; } else refused++;
    todo.push(r.record && [e[0], r.record]);
    if (r.record) { // the shared sums are followed entry by entry from the answers of the server
      const b = todo.book = todo.book || { wallets: g.table('Wallets'), moves: [], expenses: [], back: [] }; const n = { ...b }; n[{ Money_Moves: 'moves', Expenses: 'expenses', Reimbursements: 'back' }[e[0]]] = b[{ Money_Moves: 'moves', Expenses: 'expenses', Reimbursements: 'back' }[e[0]]].concat(r.record); todo.book = n;
      const s = E.sums(n); assert.equal(s.difference, 0); Object.keys(own).forEach(w => assert.equal(s.balance[w] || 0, Math.round(own[w] * 100))); assert.equal(s.spent, Math.round(spentAll * 100)); assert.equal(s.owed, Math.round(owed * 100)); assert.equal(s.available, Math.round(inside * 100));
    }
  }
  assert.ok(saved > 600 && refused > 30, saved + ' saved, ' + refused + ' refused'); fits(g); assert.deepEqual(JSON.parse(g.run('JSON.stringify(expenseCheck_())'))[0], true);
  // R-EX-18: the page and the script come to the same figures from the same records
  assert.deepEqual(JSON.parse(g.run('JSON.stringify(E.sums(books_()))')), JSON.parse(JSON.stringify(E.sums(book(g)))));
});

test('EXP-07 a cash count works out the difference, asks for its reason, and never changes the balance', () => {
  const g = readyGoogle(), w = person(g, 'Sample Ravi'); move(g, 'Money received', '', CASH, 1234); const count = (notes, more = {}) => one(g, 'Cash_Counts', 'create', { date: TODAY, walletId: CASH, notes, ...more }); assert.equal(count({ 500: 2, 200: 1, 20: 1, 10: 1, 2: 2 }).state, 'saved');
  assert.deepEqual([g.table('Cash_Counts')[0].counted, g.table('Cash_Counts')[0].book, g.table('Cash_Counts')[0].difference], [1234, 1234, 0]); no(count({ 500: 2 }), /differ by Rs 234. Write the reason/); const r = count({ 500: 2 }, { reason: 'Change is missing', counted: 1234 }); assert.equal(r.record.difference, -234); assert.equal(bal(g, CASH), 1234);
  for (const bad of [{ 300: 1 }, { 500: 1.5 }, { 500: -1 }, { 2000: 1 }]) no(count(bad, { reason: 'Test it' }), /how many notes/); no(count({ 500: 1 }, { walletId: BANK }), /bank cannot be counted/); no(count({}, { book: 5 }), /filled by the system/); assert.ok(E.alerts(book(g), TODAY).some(a => a.key === 'count' && /Rs 234 missing/.test(a.text))); no(change(g, 'Cash_Counts', r.key, { counted: 5 }), /cannot be changed/); assert.equal(count({ 500: 2, 200: 1, 20: 1, 10: 1, 2: 2 }).state, 'saved'); assert.ok(!E.alerts(book(g), TODAY).some(a => a.key === 'count')); assert.ok(w);
});

// Found on TEST in real Google, 30 Dec 2026: 25 paise in the books asked for a reason at every count, and a closed today was told to use the date of today.
test('EXP-07, EXP-12 paise are no difference of a count, and after closing today the answer says when to go on', () => {
  const g = readyGoogle(); move(g, 'Money received', '', CASH, 1000); assert.equal(one(g, 'Expenses', 'create', spend(CASH, 'Tea & Snacks', 100.25)).state, 'saved'); const count = (notes, more = {}) => one(g, 'Cash_Counts', 'create', { date: TODAY, walletId: CASH, notes, ...more });
  const r = count({ 500: 1, 200: 2 }); assert.equal(r.state, 'saved', r.error); assert.deepEqual([r.record.counted, r.record.book, r.record.difference], [900, 899.75, 0]); assert.ok(!E.alerts(book(g), TODAY).some(a => a.key === 'count')); no(count({ 500: 1, 200: 1, 100: 1, 50: 1, 20: 2, 5: 1, 2: 1, 1: 1 }), /differ by Rs 1\.75. Write the reason/);
  const c = step(g, { step: 'close', day: TODAY }); assert.ok(c.ok, c.error); no(one(g, 'Expenses', 'create', spend(CASH, 'Lunch', 10)), /Today is closed already. Enter it tomorrow/);
});

test('EXP-14, EXP-17 regular payments and limits: due days, paid once, budgets, and a limit keeps its start day', () => {
  const g = readyGoogle(), m = TODAY.slice(0, 7); move(g, 'Money received', '', CASH, 90000); const id = make(g, 'admin', 'Regular_Payments', { item: 'Room Rent', place: 'Room 4', amount: 6000, dueDay: 31, startMonth: E.addMonths(m, -1) }).key; no(one(g, 'Regular_Payments', 'create', { item: 'Room Rent', place: 'x', dueDay: 32, startMonth: m }), /1 to 31/); no(one(g, 'Regular_Payments', 'create', { item: 'Room Rent', place: 'x', dueDay: 5, startMonth: '2027' }), /month/);
  const due = E.dueList(book(g), E.monthEnd(m)); assert.deepEqual(due.map(x => [x.month, x.due, !!x.paid]), [[E.addMonths(m, -1), E.monthEnd(E.addMonths(m, -1)), false], [m, E.monthEnd(m), false]]); assert.ok(E.alerts(book(g), TODAY).some(a => a.key === 'due'));
  no(one(g, 'Expenses', 'create', spend(CASH, 'Lunch', 6000, { regularId: id, regularMonth: m })), /is for Room Rent/); no(one(g, 'Expenses', 'create', spend(CASH, 'Room Rent', 6000, { regularId: id })), /which month/); pay(g, CASH, 'Room Rent', 6000, { regularId: id, regularMonth: m, noBill: 'Landlord signed a voucher' }); const x = pay(g, CASH, 'Room Rent', 6000.5, { regularId: id, regularMonth: m, noBill: 'Second' }); assert.ok(E.questions(book(g), g.table('Expenses').find(e => e.expenseId === x)).some(q => q.kind === 'regular')); assert.equal(E.dueList(book(g), E.monthEnd(m)).filter(d => d.paid).length, 1);
  no(change(g, 'Regular_Payments', id, { item: 'Electricity Charges' }), /was paid before/); no(drop(g, 'Regular_Payments', id), /Set it to Ended/); assert.equal(change(g, 'Regular_Payments', id, { status: 'Ended' }).state, 'saved'); assert.equal(E.dueList(book(g), TODAY).length, 0);
  no(one(g, 'Expenses', 'create', spend(CASH, 'Local Market Purchases', 10000.01)), /goes through Purchase/); make(g, 'admin', 'Expense_Limits', { kind: 'Local market bill up to', value: 12000, startDate: TODAY }); pay(g, CASH, 'Local Market Purchases', 11000); no(one(g, 'Expense_Limits', 'create', { kind: 'Local market bill up to', value: 1, startDate: TODAY }), /already/); no(one(g, 'Expense_Limits', 'create', { kind: 'Bill needed from', value: 1, startDate: TODAY, forWhat: 'Lunch' }), /Only a budget/);
  make(g, 'admin', 'Expense_Limits', { kind: 'Budget for a month', value: 25000, startDate: TODAY.slice(0, 8) + '01' }); assert.deepEqual(E.budgets(book(g), TODAY).map(b => [b.forWhat, b.percent]), [['All expenses', 92]]); assert.ok(E.alerts(book(g), TODAY).some(a => a.key === 'budget' && a.level === 'warn'));
  g.table('Expenses').forEach(e => { const b = book(g), q = E.open(b, e); if (q.length) assert.equal(change(g, 'Expenses', e.expenseId, { noBill: e.noBill || 'No bill was given', answers: Object.fromEntries(q.filter(y => y.kind !== 'bill').map(y => [y.key, { why: 'Looked at it' }])) }).state, 'saved'); });
  const c = step(g, { step: 'close', day: TODAY }); assert.ok(c.ok, c.error); no(one(g, 'Expense_Limits', 'create', { kind: 'Bill needed from', value: 1, startDate: TODAY }), /are closed/); no(change(g, 'Expense_Limits', 'LIM-001', { value: 5 }), /Closed days were checked/);
});

test('EXP-02, EXP-13 bills: the photo belongs to the expense, the same photo is found, and the bill of a closed day stays', () => {
  const g = readyGoogle(); move(g, 'Money received', '', CASH, 9000); const e = entry('Expenses', 'create', spend(CASH, 'Lunch', 700)), f = entry('Expenses', 'create', spend(CASH, 'Breakfast', 800)); send(g, 'admin', [e, f]); const [a, b] = g.table('Expenses'), put = (ref, n) => upload(g, 'admin', { department: 'expense', folder: 'bills', title: 'Bill', reference: ref, file: JPG(n) });
  let k = book(g); assert.deepEqual([E.billState(k, a), E.billState(k, b)], ['missing', 'missing']); put('@' + e.code, 1); put('@' + f.code, 1); k = book(g); assert.equal(k.docs.find(d => d.reference === a.expenseId).fingerprint.length, 64); assert.deepEqual([E.billState(k, a), E.billState(k, b)], ['here', 'here']); assert.deepEqual(E.questions(k, b).map(q => q.title), ['The same photo']); assert.deepEqual(E.questions(k, a), []);
  assert.equal(change(g, 'Expenses', a.expenseId, { badBill: true }).state, 'saved'); assert.equal(E.billState(book(g), g.table('Expenses')[0]), 'unreadable'); assert.equal(change(g, 'Expenses', b.expenseId, { answers: { [E.questions(k, b)[0].key]: { why: 'One bill for both meals' } } }).state, 'saved'); assert.ok(step(g, { step: 'close', day: TODAY }).ok);
  no(drop(g, 'Vault_Documents', k.docs.find(d => d.reference === a.expenseId).documentId), /its bill stays/); assert.ok(put(a.expenseId, 3)); assert.equal(change(g, 'Expenses', a.expenseId, { badBill: false }).state, 'saved'); const s = upload(g, 'admin', { kind: 'signOff', department: 'expense', documentType: 'Money received', reference: '@' + g.table('Money_Moves')[0].recordId, signer: 'Sample Ravi', file: 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]).toString('base64') }); assert.ok(s.ok); assert.equal(g.table('Sign_Offs')[0].reference, g.table('Money_Moves')[0].moveId);
  no(g.as('admin', 'readPaper', { file: JPG(1) }), /not open yet/); no(g.as('admin', 'readPaper', { file: JPG(1), use: 'expense' }), /not switched on/); no(g.as('store', 'readPaper', { file: JPG(1), use: 'expense' }), /not allowed/);
});

test('Old totals from before the portal count only for the whole project, never for a balance', () => {
  const g = readyGoogle(); move(g, 'Opening balance', '', CASH, 700, { date: day(-1) }); make(g, 'admin', 'Expenses', { date: day(-30), before: true, item: 'Lunch', total: 55000 }); no(one(g, 'Expenses', 'create', { date: day(-30), before: true, walletId: CASH, item: 'Lunch', total: 5 }), /belongs to no wallet/); no(one(g, 'Expenses', 'create', { date: TODAY, before: true, item: 'Lunch', total: 5 }), /before the first entry/);
  const k = book(g), s = E.sums(k); assert.deepEqual([s.fund, s.spent, s.before], [70000, 0, 5500000]); assert.equal(E.total(E.spending(k)), 0); assert.equal(E.total(E.spending(k, { before: true })), 5500000); assert.deepEqual(E.questions(k, k.expenses[0]), []); fits(g);
});

test('Prices, large cash payments and the forecast: only with enough entries, and never a guess', () => {
  const g = readyGoogle(); move(g, 'Money received', '', BANK, 90000, { date: day(-7) }); move(g, 'Transfer', BANK, CASH, 80000, { date: day(-7) }); for (let i = 6; i >= 2; i--) pay(g, CASH, 'Lunch', 200, { date: day(-i), lines: [{ item: 'Lunch', amount: 200, persons: 4 }] });
  assert.equal(E.forecast(book(g), TODAY), null); const dear = pay(g, CASH, 'Lunch', 260, { lines: [{ item: 'Lunch', amount: 260, persons: 4 }] }), ok = pay(g, CASH, 'Lunch', 250, { lines: [{ item: 'Lunch', amount: 250, persons: 4 }] }); let k = book(g); const q = id => E.questions(k, k.expenses.find(e => e.expenseId === id)); assert.match(q(dear)[0].text, /Lunch: Rs 65 for one person. The average of the 4 weeks before is Rs 50/); assert.deepEqual(q(ok), []);
  pay(g, CASH, 'Vehicle Maintenance', 6000, { shop: 'Sample Garage', noBill: 'Later' }); const big = pay(g, CASH, 'Vehicle Maintenance', 4000.5, { shop: 'SAMPLE GARAGE', noBill: 'Later' }); pay(g, BANK, 'Vehicle Maintenance', 9000, { shop: 'Sample Garage', method: 'UPI', noBill: 'Later' }); k = book(g); assert.deepEqual(k.expenses.filter(e => E.questions(k, e).some(x => x.kind === 'cash')).map(e => e.expenseId), [big]); assert.equal(E.alerts(k, TODAY).filter(a => a.key === 'price' || a.key === 'cash').length, 2);
});

test('Typing in Google Sheets, the morning e-mail, the daily check and the backup know the fifth database', () => {
  const g = readyGoogle({ sheets: true }); move(g, 'Money received', '', CASH, 900); assert.equal(g.triggers.length, 12); const col = (t, n) => D.columns(t).findIndex(c => c.name === n) + 1, sheet = g.sheet('expense', 'ADD A RECORD'); assert.ok(sheet);
  g.typeCells('expense', 'ADD A RECORD', 4, 2, [['Expenses']]); const heads = sheet.cells.map(l => l && l[0]), row = h => heads.findIndex(x => String(x).replace(' *', '') === h) + 1; assert.equal(row('Reversal Of'), 0); for (const [h, v] of [['Date', TODAY], ['Paid From', CASH], ['Total', 120], ['Item', 'Lunch']]) sheet.getRange(row(h), 2).setValue(v); g.typeCells('expense', 'ADD A RECORD', 5, 2, [[true]]);
  const e = g.table('Expenses')[0]; assert.ok(e, JSON.stringify(sheet.cells[5])); assert.deepEqual([e.item, e.total, e.lines], ['Lunch', 120, [{ item: 'Lunch', amount: 120 }]]); assert.match(g.typeCells('expense', 'Expenses', 2, col('Expenses', 'total'), [[950]]), /Not saved.*does not hold enough/); assert.match(g.typeCells('expense', 'Expenses', 2, col('Expenses', 'total'), [[130]]), /^Saved/); assert.equal(g.table('Expense_Lines')[0].amount, 130); assert.match(g.typeCells('expense', 'Expense_Lines', 2, col('Expense_Lines', 'amount'), [[5]]), /written by the portal only/); assert.equal(g.table('Expense_Lines')[0].amount, 130); assert.match(g.typeCells('expense', 'Expenses', 2, col('Expenses', 'reversedBy'), [['x']]), /Expense Portal/);
  g.run('dailyBackup()'); assert.equal(Object.values(g.files).filter(f => /^Backup_Expense_/.test(f.name)).length, 2); assert.match(g.run('checkEverything()'), /PASS \| Expense \| 1 expenses and 1 movements of money fit to the paisa[\s\S]*EVERY LINE PASSED/);
  make(g, 'admin', 'Expense_Limits', { kind: 'Low balance of the site fund', value: 5000, startDate: TODAY }); g.run('dailyDigest()'); assert.match(g.mails.at(-1).body, /EXPENSE PORTAL \(1\)\n  Low balance of the site fund: Rs 770 is left. Your limit is Rs 5,000/);
  g.run(`props_(); const cols = D.columns('Expenses'); sheet_('Expenses').getRange(2, cols.map(c => c.name).indexOf('total') + 1).setValue(1)`); assert.match(g.run('checkEverything()'), /FAIL \| Expense \| .*do not add up/); assert.throws(() => g.run('dailyCheck_()'), /Expense/);
});

test('An older environment gets the new database, the vault and the site fund by itself, also when typing in Google Sheets is on', () => {
  const g = readyGoogle({ sheets: true }); const old = g.props.DB_expense; delete g.files[old]; for (const k of ['DB_', 'REV_', 'EPOCH_']) delete g.props[k + 'expense']; g.triggers = g.triggers.filter(t => t.source !== old); g.props.SCHEMA = '2027.26'; const f = JSON.parse(g.props.FOLDERS); for (const k of Object.keys(f)) if (/^expense/.test(k)) delete f[k]; g.props.FOLDERS = JSON.stringify(f);
  assert.equal(g.post({ action: 'ping' }).ready, true); const r = g.signIn('hr'); assert.ok(r.ok, r.error); assert.ok(g.props.DB_expense && g.props.DB_expense !== old); assert.deepEqual(g.table('Wallets').map(w => w.kind), ['Cash box', 'Bank / UPI']); assert.equal(g.triggers.length, 12); assert.ok(g.sheet('expense', 'ADD A RECORD')); assert.equal(g.props.SCHEMA, D.VERSION); assert.ok(g.signIn('admin').ok); move(g, 'Money received', '', g.table('Wallets')[0].walletId, 5);
});

test('LIVE gets the cash box and the bank, and no invented record', () => {
  const g = createGoogle({ environment: 'LIVE' }); g.run('setupFreshEnvironment()'); assert.deepEqual(g.table('Wallets').map(w => w.name), ['Cash box', 'Bank / UPI']); for (const t of TABLES.filter(x => x !== 'Wallets' && D.TABLES[x].key)) assert.equal(g.table(t).length, 0, t); assert.match(g.logs.join('\n'), /EVERY LINE PASSED/);
});

test('EXP-17 the log shows every change with old value, new value and reason, and the backup holds every table', () => {
  const g = readyGoogle({ purchase: true }); move(g, 'Money received', '', CASH, 1000); const x = pay(g, CASH, 'Lunch', 100);
  assert.equal(change(g, 'Expenses', x, { lines: [{ item: 'Lunch', amount: 120, persons: 4 }], total: 120 }, { reason: 'Typed wrong' }).state, 'saved'); drop(g, 'Expenses', x, 'Not ours');
  const r = g.as('admin', 'expenseLog', { from: TODAY, to: TODAY }); assert.ok(r.ok, r.error); assert.equal(r.more, 0);
  const mine = r.rows.filter(h => h.key === x); assert.deepEqual(mine.map(h => h.operation), ['cancel', 'update', 'create']); assert.equal(mine[0].reason, 'Not ours');
  assert.deepEqual(mine[1].changes.find(c => c[0] === 'Total'), ['Total', '100', '120']); assert.match(mine[1].changes.find(c => c[0] === 'Items')[2], /Lunch, Rs 120, 4 persons/); assert.ok(!r.rows.some(h => h.table === 'Expense_Lines'));
  assert.equal(g.as('admin', 'expenseLog', { from: day(-3), to: day(-1) }).rows.length, 0);
  const f = g.as('admin', 'expenseExport', { code: code() }).file; assert.deepEqual(Object.keys(f.tables).sort(), TABLES.slice().sort()); assert.equal(f.tables.Expenses[0].expenseId, x);
  for (const seat of ['hr', 'gate', 'store', 'purchase']) for (const a of ['expenseLog', 'expenseExport']) no(g.as(seat, a, { code: code() }), /not allowed/);
});
test('R-EX-01, R-NF-06 a year with 5,000 expenses and 1,000 bills of Purchase is looked through in a moment', () => {
  const at = n => new Date(Date.UTC(2026, 0, 1) + n * 86400000).toISOString().slice(0, 10), items = ['Lunch', 'Petrol/Diesel', 'Tea & Snacks', 'Drinking Water Jars', 'Stationery'], N = 5000, list = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const year = { wallets: [{ recordId: 'c', walletId: 'WLT-001', kind: 'Cash box', name: 'Cash box', status: 'Active' }], moves: [{ recordId: 'm', moveId: 'M', date: at(0), kind: 'Opening balance', from: '', to: 'WLT-001', amount: 9000000, status: 'Noted' }], advances: [], back: [], counts: [], closed: [], limits: [], regular: [], docs: [], workers: [], vendors: [],
    bills: list(1000, i => ({ recordId: 'b' + i, billId: 'B' + i, vendorId: 'V' + i % 9, billNo: 'X' + i, billDate: at(i % 364), total: 4000 + i, status: 'Passed' })), expenses: list(N, i => ({ recordId: 'e' + i, expenseId: 'EXP-' + String(i).padStart(5, '0'), date: at(1 + Math.floor(i * 362 / N)), walletId: 'WLT-001', total: 300 + i % 97, own: 0, status: 'Noted', item: items[i % 5], shop: 'Sample ' + i % 40, billNo: 'N' + i, lines: [{ item: items[i % 5], amount: 300 + i % 97, persons: 20, litres: 10 }] })) };
  const start = performance.now(); E.alerts(year, at(364)); const ms = performance.now() - start; assert.ok(ms < 3000, Math.round(ms) + ' ms');
});
