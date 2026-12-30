/* A month of invented site money for the tests, the pictures and the look at the screens. No name, shop, vehicle or amount here is real. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { code } from './google-emulator.mjs';
import { day, make, upload } from './known-dates.mjs';

const require = createRequire(import.meta.url), D = require('../shared/dictionary.js');
export const CASH = 'WLT-001', BANK = 'WLT-002', JPG = n => 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, n >> 8, n & 255]).toString('base64');
export const person = (g, name, more = {}) => make(g, 'admin', 'Wallets', { name, ...more }).key;
export const move = (g, kind, from, to, amount, more = {}) => make(g, 'admin', 'Money_Moves', { date: day(0), kind, from, to, amount, ...(kind === 'Money given' ? { purpose: 'Site expenses' } : {}), ...more }).key;
export const pay = (g, walletId, lines, more = {}) => make(g, 'admin', 'Expenses', { date: day(0), walletId, lines, ...more }).key;
export const row = (g, table, key) => g.table(table).find(r => r[D.TABLES[table].key] === key);
export const step = (g, body) => { const r = g.as('admin', 'expenseStep', { code: code(), ...body }); assert.ok(r.ok, r.error); return r; };
let print = 0;
export const bill = (g, id, title = 'Bill') => upload(g, 'admin', { department: 'expense', folder: 'bills', title, reference: id, file: JPG(++print) });

/** days: how many days back it starts. closed: days before today that stay open. Gives the wallets and some entries by name. */
export function month(g, { days = 30, open = 2 } = {}) {
  const x = {}, at = (ago, fn) => { g.clock = -ago * 86400000; assert.ok(g.signIn('admin').ok); return fn(day(-ago)); };
  at(days, d => {
    x.ravi = person(g, 'Ravi Sample', { role: 'Site engineer' }); x.meena = person(g, 'Meena Example', { role: 'Camp in-charge' }); x.john = person(g, 'John Specimen', { role: 'Driver' });
    move(g, 'Opening balance', '', CASH, 18500, { date: d }); move(g, 'Money received', '', BANK, 250000, { date: d, reference: 'UTR-SAMPLE-1' }); move(g, 'Transfer', BANK, CASH, 60000, { date: d });
    x.first = move(g, 'Money given', CASH, x.ravi, 15000, { date: d, purpose: 'Site and travel' }); move(g, 'Money given', CASH, x.meena, 25000, { date: d, purpose: 'Camp kitchen' });
    x.rent = make(g, 'admin', 'Regular_Payments', { item: 'Room Rent', place: 'Room 3, Camp A', shop: 'Sample Lodge', amount: 9000, dueDay: Number(d.slice(8)), every: 'Month', startMonth: d.slice(0, 7), walletId: BANK }).key;
    make(g, 'admin', 'Regular_Payments', { item: 'Internet Charges', place: 'Site office', shop: 'Example Net', amount: 1180, dueDay: Number(day(2).slice(8)), every: 'Month', startMonth: day(2).slice(0, 7), walletId: BANK });
    make(g, 'admin', 'Expense_Limits', { kind: 'Budget for a month', value: 90000, startDate: d }); make(g, 'admin', 'Expense_Limits', { kind: 'Low balance of a wallet', value: 1000, startDate: d });
    bill(g, pay(g, BANK, [{ item: 'Room Rent', amount: 9000, room: 'Room 3, Camp A', month: d.slice(0, 7), persons: 6 }], { date: d, shop: 'Sample Lodge', billNo: 'SL-11', method: 'UPI', regularId: x.rent, regularMonth: d.slice(0, 7) }), 'Rent');
  });
  for (let ago = days - 1; ago >= 0; ago--) at(ago, d => {
    const n = days - ago, men = 20 + n % 5, lunch = pay(g, x.meena, [{ item: 'Lunch', amount: men * 45, persons: men }], { date: d, shop: n % 4 ? 'Sample Canteen' : 'Example Mess', ...(n % 7 ? {} : { billNo: 'SC-' + n }) });
    if (men * 45 >= 500 && ago !== 1) bill(g, lunch, 'Lunch'); x.lunch = lunch;
    if (n % 2) pay(g, x.meena, [{ item: 'Tea & Snacks', amount: men * 10, persons: men }], { date: d });
    if (n % 3 === 0) bill(g, pay(g, x.ravi, [{ item: 'Petrol/Diesel', amount: 1000 + n * 10, litres: 10 + (n % 3), vehicle: n % 2 ? 'OD 02 ZZ 0001' : 'OD 02 ZZ 0002' }], { date: d, shop: 'Sample Fuels', billNo: 'SF-' + n }), 'Fuel');
    if (n % 5 === 0) pay(g, x.meena, [{ item: 'Drinking Water Jars', amount: 480, qty: 16, unit: 'jar', rate: 30 }], { date: d, shop: 'Example Water' });
    if (n % 6 === 0) bill(g, pay(g, CASH, [{ item: 'Stationery', amount: 240 + n }, { item: 'Local Market Purchases', amount: 310 }], { date: d, shop: 'Example Stationers', billNo: 'ES-' + n }), 'Stationery');
    if (n === 15) { move(g, 'Money received', '', BANK, 100000, { date: d, reference: 'UTR-SAMPLE-2' }); move(g, 'Transfer', BANK, CASH, 40000, { date: d }); }
    if (n % 8 === 0) { move(g, 'Money given', CASH, x.meena, 12000, { date: d, purpose: 'Camp kitchen' }); if (n === 16) x.back = move(g, 'Money returned', x.ravi, CASH, 500, { date: d }); }
    if (n === 12) { x.own = pay(g, x.john, [{ item: 'Auto/Taxi', amount: 350, from: 'Camp', to: 'Railway station' }], { date: d, own: 350 }); }
    if (n === 20) { x.john2 = move(g, 'Money given', CASH, x.john, 3000, { date: d, purpose: 'Trip to the RTO', dueDate: day(-ago + 5) }); bill(g, x.toll = pay(g, x.john, [{ item: 'Toll Charges', amount: 620, vehicle: 'OD 02 ZZ 0001' }], { date: d }), 'Toll'); }
    if (n === 10) make(g, 'admin', 'Reimbursements', { date: d, walletId: x.john, from: CASH, expenses: [(x.own1 = pay(g, x.john, [{ item: 'Local Travel', amount: 180 }], { date: d, own: 180 }))] });
    if (ago === 1) { x.missing = pay(g, x.ravi, [{ item: 'Vehicle Maintenance', amount: 2150, vehicle: 'OD 02 ZZ 0001' }], { date: d, shop: 'Sample Garage', billNo: 'SG-9' }); x.dear = pay(g, x.meena, [{ item: 'Drinking Water Jars', amount: 500, qty: 10, unit: 'jar', rate: 50 }], { date: d, shop: 'Sample Water' }); bill(g, x.dear, 'Water'); }
    if (ago > open) { for (const e of g.table('Expenses').filter(e => e.date === d)) if (e.total >= 500 && !g.table('Vault_Documents').some(v => v.reference === e.expenseId)) bill(g, e.expenseId); x.closed = d; }
  });
  g.clock = 0; assert.ok(g.signIn('admin').ok);
  const E = require('../shared/expense.js'), book = () => ({ wallets: g.table('Wallets'), moves: g.table('Money_Moves'), advances: g.table('Advances'), expenses: g.table('Expenses'), back: g.table('Reimbursements'), counts: g.table('Cash_Counts'), closed: g.table('Closed_Days'), limits: g.table('Expense_Limits'), regular: g.table('Regular_Payments'), docs: g.table('Vault_Documents') });
  for (const d of E.openDays(book()).filter(d => d <= day(-open - 1))) {
    for (const e of g.table('Expenses').filter(e => e.date === d)) { const q = E.open(book(), e); if (q.length) { const r = row(g, 'Expenses', e.expenseId); make(g, 'admin', 'Expenses', { answers: Object.fromEntries(q.map(k => [k.key, { how: 'It is right', why: 'Checked with the shop', of: e.total }])) }, { operation: 'update', recordId: r.recordId, base: r.version }); } }
    step(g, { step: 'close', day: d });
  }
  x.book = book; assert.deepEqual(E.check(book()), []); return x;
}
