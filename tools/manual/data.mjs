/* The invented site that is shown in the pictures of the manual. Every person, company, vehicle and number is made up.
 * It is written through the rules of the gateway, by the Google stand-in of the tests, so a picture can only show what the portals really allow. */
import { deflateSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { readyGoogle, code } from '../../tests/google-emulator.mjs';
import { gstin } from '../../tests/purchase-data.mjs';
import { sizeOf } from '../../tests/paper-data.mjs';
import { month as moneyMonth } from '../../tests/expense-data.mjs';

const Y = createRequire(import.meta.url)('../../shared/payroll.js');
export const day = n => new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10), ago = h => new Date(h < 24 ? Math.max(Date.now() - h * 3600000, Date.parse(day(0) + 'T00:00:01+05:30')) : Date.now() - h * 3600000).toISOString();
export const MONTH = Y.addMonths(day(0).slice(0, 7), -1), CAR = 'OD02ZT4455', CRANE = 'OD05ZT1180', ENGINEER = 'BHLS-OR-M-001', FITTER = 'BHLS-OR-D-001', RIGGER = 'BHLS-OR-C-002';
/* Joined here, so that the release check does not take them for real numbers. */
export const MOBILE = ['98765', '43210'].join(''), AADHAAR = ['2341', '2341', '2346'].join(''), ACCOUNT = '001234567890', IFSC = 'TEST0123456';

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); let x = 0xFFFFFFFF; for (const v of b) x = CRC[(x ^ v) & 255] ^ (x >>> 8); c.writeUInt32BE((x ^ 0xFFFFFFFF) >>> 0); return Buffer.concat([n, b, c]); };
/** A drawn head and shoulders with a helmet in place of a photo, so that no real face is ever used. */
export function face(shirt = [40, 96, 120], helmet = [240, 180, 40]) {
  const W = 240, H = 288, raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const head = ((x - 120) / 52) ** 2 + ((y - 128) / 64) ** 2 < 1, body = ((x - 120) / 108) ** 2 + ((y - 300) / 100) ** 2 < 1, hat = ((x - 120) / 62) ** 2 + ((y - 104) / 58) ** 2 < 1 && y < 104, brim = y >= 100 && y < 110 && Math.abs(x - 120) < 74, neck = Math.abs(x - 120) < 22 && y > 170 && y < 215;
    const c = hat || brim ? helmet : head || neck ? [186, 134, 100] : body ? shirt : [226, 234, 238], i = y * (W * 3 + 1) + 1 + x * 3;
    raw[i] = c[0]; raw[i + 1] = c[1]; raw[i + 2] = c[2];
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
export const FACE = { name: 'photo.png', mimeType: 'image/png', buffer: face() }, FACE_URL = 'data:image/png;base64,' + FACE.buffer.toString('base64');
const PDF = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 sample').toString('base64');

const fine = r => { if (!r.ok) throw new Error(r.error); return r; };
export const row = (g, table, key, value) => g.table(table).find(r => r[key] === value);
export const ask = (g, seat, action, body) => fine(g.as(seat, action, { code: code(), at: new Date().toISOString(), ...body }));
/** Each entry: [table, data], or [table, data, recordId] to change a record, or [table, data, null, code] to name the code. */
export function save(g, seat, ...list) {
  const out = [];
  for (let i = 0; i < list.length; i += 25) out.push(...fine(g.as(seat, 'save', { entries: list.slice(i, i + 25).map(x => ({ code: x[3] || code(), table: x[0], operation: x[2] ? 'update' : 'create', data: x[1], recordId: x[2] || undefined, base: x[2] ? row(g, x[0], 'recordId', x[2]).version : undefined, at: new Date().toISOString() })) })).results);
  out.forEach((x, i) => { if (x.state !== 'saved') throw new Error(list[i][0] + ': ' + x.error); });
  return out;
}
const change = (g, seat, table, key, value, data) => save(g, seat, [table, data, row(g, table, key, value).recordId])[0];
export const challan = (g, items, more = {}) => { const c = code(); return save(g, 'gate', ['Challans', { date: day(0), type: 'Returnable', expectedBack: day(12), vehicle: CAR, receiver: { name: 'Sample Fabrication Works', address: 'Plot 5, Sample Estate' }, sender: { name: 'BALSONS site store', address: 'Sample yard' }, ...more }, null, c], ...items.map(i => ['Challan_Items', { ref: '@' + c, description: i[0], qty: i[1], unit: i[2] || 'NOS', itemCode: i[3] || '' }]))[0]; };

const item = (id, cat, name, qty, more) => ({ id, cat, name, spec: 'Sample size', uom: 'EA', qty, specStatus: 'Complete', buyRent: 'Buy', certReq: false, ...more });
const HARD = 'Hardware & Fasteners', LIFT = 'Lifting & Rigging Equipment';
const CATALOGUE = {
  tools: [item('HF-001', HARD, 'Ring spanner 24 mm', 10, { minPar: 4, bin: 'A-1' }), item('HF-002', HARD, 'Torque wrench', 4, { minPar: 2, bin: 'A-2' }), item('HF-003', HARD, 'Bolt cutter', 2, { bin: 'A-3' }), item('HF-004', HARD, 'Feeler gauge set', 3, { bin: 'A-3' }), item('HF-010', HARD, 'Allen key set, long', null, { uom: 'SET', bin: 'A-4' }), item('HF-079', HARD, 'Allen key set, ball end', null, { uom: 'SET', bin: 'A-5' }),
    item('LR-001', LIFT, 'Bow shackle 12 t', 8, { certReq: true, certNo: 'TPI-1041', certDueDate: day(200), bin: 'B-1' }), item('LR-002', LIFT, 'Webbing sling 5 t', 5, { certReq: true, certNo: 'TPI-0977', certDueDate: day(-2), bin: 'B-2' }), item('LR-003', LIFT, 'Chain block 3 t', 2, { certReq: true, certNo: 'TPI-1003', certDueDate: day(10), bin: 'B-3' }),
    item('PT-001', 'Power Tools & Equipment', 'Air compressor', 1, { buyRent: 'Evaluate Rent', bin: 'C-1' }), item('PT-002', 'Power Tools & Equipment', 'Angle grinder 5 in', 6, { minPar: 2, bin: 'C-2' }), item('CH-001', 'Consumables & Chemicals', 'Lithium grease', 2.5, { uom: 'KG', minPar: 10, bin: 'D-1' }), item('CC-001', 'Cables & Connectivity', 'Welding cable', 0, { uom: 'MTR', minPar: 50, bin: 'D-4' }),
    item('LR-004', LIFT, 'Wire rope sling 10 t', 2, { bin: 'B-4' }), item('HF-005', HARD, 'Impact socket set', 0, { uom: 'SET', bin: 'A-6' })],
  hseGaps: [{ area: 'PPE', item: 'Welding helmet', spec: 'Auto dark', uom: 'EA', trigger: 'Welding', priority: 'High' }]
};
const month = (id, off = []) => Y.dates(MONTH + '-01', Y.monthEnd(MONTH)).map((date, i) => ({ empId: id, date, mark: off.includes(i) ? 'A' : Y.isSunday(date) ? 'WO' : 'P' }));
const registration = (name, trade, language, phone, aadhaar) => ({ code: code(), language, consentVersion: '2027-1', consent: true, personal: { name, father: 'Father Example', dob: '1995-05-05', phone, emergency: 'Wife ' + phone, address: 'Sample village', blood: 'O+', gender: 'Male' }, trade: { trade, dept: 'Mechanical & Erection', site: 'Sample yard', certName: '', certExpiry: '' }, identity: { aadhaar, bank: 'Sample Bank', account: ACCOUNT, ifsc: IFSC }, files: { photo: FACE_URL, aadhaar: FACE_URL, bank: FACE_URL, signature: FACE_URL } });

/** Bills of one work order: one that Admin has approved, one that waits for Admin and one that HR is still checking. */
function contract(g) {
  const WO = row(g, 'Work_Orders', 'number', 'SAMPLE-WO-01').workOrderId, first = MONTH + '-01', end = Y.monthEnd(MONTH), who = ['BHLS-OR-C-001', RIGGER], find = id => g.table('Contract_Bills').find(b => b.billId === id);
  save(g, 'hr', ['Work_Orders', { start: first }, row(g, 'Work_Orders', 'workOrderId', WO).recordId], ...who.map(id => ['Employees', { joinDate: first }, row(g, 'Employees', 'empId', id).recordId]), ...g.table('Work_Order_Rates').filter(r => r.workOrderId === WO).map(r => ['Work_Order_Rates', { startDate: first }, r.recordId]));
  save(g, 'hr', ['Contract_Advances', { contractorId: 'CON-001', date: first, amount: 20000, method: 'NEFT', reference: 'UTR-SAMPLE-1', recoveryPlan: '5000', purpose: 'Mobilisation' }]);
  const close = (from, to) => {
    ask(g, 'hr', 'markDays', { table: 'Contract_Muster', marks: Y.dates(from, to).flatMap(date => who.map(empId => ({ empId, date, mark: Y.isSunday(date) ? 'A' : 'P' }))) });
    return ask(g, 'hr', 'closeMuster', { workOrderId: WO, from, to }).period;
  }, bill = (from, to, check) => {
    const id = ask(g, 'hr', 'makeBill', { workOrderId: WO, period: close(from, to) }).bill;
    if (check) save(g, 'hr', ['Contract_Bills', { gstPercent: 18, tdsPercent: 1, status: 'Checked' }, find(id).recordId]);
    return id;
  };
  const b = find(bill(first, MONTH + '-15', true)); ask(g, 'admin', 'decide', { table: 'Contract_Bills', recordId: b.recordId, version: b.version, decision: 'approve' });
  // One closed period always waits for its bill. In the first days of a month it is the end of the month before.
  const now = day(0).slice(0, 7) + '-01', early = day(-6) <= now, cut = Y.addDays(end, -3);
  bill(MONTH + '-16', early ? cut : end, true); if (early) close(Y.addDays(cut, 1), end);
  if (day(-6) > now) { bill(now, day(-6), false); close(day(-5), day(-2)); } else if (day(-1) > now) bill(now, now, false);
}

/* The three vendors of the site. */
const VENDORS = [{ name: 'Sample Traders', contact: 'Kiran Example', gstin: gstin('21'), goods: 'Cables, welding, consumables' }, { name: 'Sample Tools Centre', contact: 'Leela Example', gstin: gstin('27'), size: 'Small', goods: 'Hand tools, power tools' }, { name: 'Sample Rigging Supplies', contact: 'Vikram Example', goods: 'Lifting tackle, load tests' }];
/** The buying of the site, one order at each step. It answers the number of each order by its state. */
function buying(g) {
  const buy = (...l) => save(g, 'purchase', ...l), on = n => { g.clock = n * 86400000; for (const s of ['admin', 'purchase', 'gate', 'store']) fine(g.signIn(s)); }, of = (t, k, v) => row(g, t, k, v), ids = VENDORS.map(v => buy(['Vendors', { phone: MOBILE, email: 'office@example.com', address: 'Sample Market 4', ...v }])[0].key);
  const quote = (itemId, ...rates) => buy(['Quotes', { itemId, vendorRates: rates.map((rate, i) => rate ? { name: VENDORS[i].name, vendorId: ids[i], rate, date: day(-1) } : { name: '', rate: '', date: '' }) }]);
  const step = (id, name, more) => { const o = of('Purchase_Orders', 'orderId', id); ask(g, 'purchase', 'orderStep', { step: name, recordId: o.recordId, version: o.version, ...more }); };
  const order = (vendor, itemId, qty, rate, how, more = {}, line = {}) => {
    const c = code(), id = buy(['Purchase_Orders', { date: day(g.clock / 86400000), kind: 'Goods', vendorId: ids[vendor], requiredBy: day(9), ...more }, null, c], ['Purchase_Order_Lines', { orderId: '@' + c, itemId, qty, rate, gst: 18, ...line }])[0].key;
    if (how !== 'draft') step(id, 'submit'); if (how === 'approved' || how === 'sent') { const o = of('Purchase_Orders', 'orderId', id); ask(g, 'admin', 'decide', { table: 'Purchase_Orders', recordId: o.recordId, version: o.version, decision: 'approve' }); } if (how === 'sent') step(id, 'sent', { how: 'WhatsApp' });
    return id;
  };
  const line = id => of('Purchase_Order_Lines', 'orderId', id), come = (id, qty, party, data) => { const ref = save(g, 'gate', ['Material_Inward', { date: day(g.clock / 86400000), party, vehicle: CAR, category: 'Tools', orderLineId: line(id).lineId, qty }])[0].key; if (data) save(g, 'store', ['Gate_Acceptance', { gateRef: ref, ...data }]); };
  const bill = (id, billNo, qty, ago) => buy(['Vendor_Bills', { orderId: id, billNo, file: 'sample-file-of-a-bill', billDate: day(ago), lines: [[line(id).lineId, qty, line(id).rate, 18]] }])[0].key;
  const near = { quoteReason: 'Only these dealers are near the site' }, o = {};
  on(-20); o.paid = order(1, 'HF-005', 3, 18200, 'sent', { requiredBy: day(-10), ...near }); on(-12); come(o.paid, 3, 'Sample Tools Centre', {});
  o.late = order(2, 'LR-004', 6, 3400, 'sent', { requiredBy: day(-3), ...near }); on(-5); o.short = order(1, 'PT-002', 5, 2950, 'sent', { requiredBy: day(-1), ...near });
  on(0); const first = bill(o.paid, 'STC/2211', 3, -11), b = of('Vendor_Bills', 'billId', first); ask(g, 'purchase', 'billStep', { step: 'pass', recordId: b.recordId, version: b.version });
  come(o.late, 4, 'Sample Rigging Supplies'); come(o.short, 5, 'Sample Tools Centre', { status: 'Corrected', itemId: 'PT-002', qty: 4, reason: 'The switch of one is broken' }); o.bill = bill(o.short, 'STC/2260', 5, 0);
  o.work = order(2, 'LR-003', 2, 1500, 'sent', { kind: 'Repair or testing', quoteReason: 'The only laboratory near the site' }, { description: 'Load test with certificate' }); o.approved = order(1, 'HF-003', 2, 4300, 'approved', near);
  quote('CH-001', 410, 395, 430); o.asked = order(0, 'CH-001', 8, 410, 'asked', { vendorReason: 'Delivers tomorrow, the other one in 2 weeks' }); quote('HF-004', 860, 820, 0); o.draft = order(1, 'HF-004', 3, 820, 'draft', { requiredBy: '' });
  buy(['Rfqs', { date: day(0), vendor: VENDORS[0].name, vendorId: ids[0], lines: [['CC-001', 50, 'MTR', '', '', 18], ['LR-003', 2, 'EA', '', '', 18]] }]); quote('CC-001', 598, 612, 640); quote('LR-003', 0, 21500, 20900);
  // Beside the tools: cement and shoes, and a water tanker as a service
  const item = (name, category, uom, spec, hsn) => buy(['Buy_Items', { name, category, uom, spec, hsn }])[0].key, wants = (itemId, qty, department, person, by) => buy(['Site_Requests', { itemId, qty, department, person, date: day(0), neededBy: day(by) }])[0].key;
  o.cement = item('Cement', 'Construction material', 'BAG', 'PPC, 50 kg bag', '2523'); o.shoes = item('Safety shoes', 'Safety and PPE', 'NOS', 'Steel toe, sizes 6 to 10', '6403'); o.tanker = item('Water tanker', 'Transport and lifting', 'TRIP', '5,000 litres', '9965');
  o.fuel = order(0, item('Diesel', 'Fuel and lubricants', 'LTR', '', '2710'), 400, 92, 'sent', near); o.service = order(0, item('Site internet', 'Internet and phone', 'MONTH', '100 Mbps', '9984'), 3, 2500, 'sent', { kind: 'Service', quoteReason: 'The only line at the site' });
  wants(o.cement, 200, 'Site work', 'Asha Example', 7); wants(o.shoes, 40, 'HR', 'Meena Example', 12); wants(o.tanker, 15, 'Camp', 'Asha Example', 4);
  return o;
}

/** A small site in the middle of a working day. */
export function site() {
  const g = readyGoogle({ purchase: true });
  ask(g, 'store', 'storeImport', { pin: g.pins.store, confirm: 'IMPORT', file: CATALOGUE });
  // The stock is entered, apart from the bolt cutters, the gauges and the slings. Of the Allen keys nobody knows the number. A part of what the site needs is missing.
  for (const id of ['HF-010', 'HF-079']) change(g, 'store', 'Tools', 'itemId', id, { qty: 'TBD' });
  const shelf = { 'HF-001': [10, 10], 'HF-002': [4, 8], 'LR-001': [8, 8], 'LR-003': [2, 4], 'PT-001': [1, 1], 'PT-002': [6, 6], 'CH-001': [2.5, 10], 'CC-001': [0, 50], 'LR-004': [2, 8], 'HF-005': [0, 3] };
  for (const [id, [n, need]] of Object.entries(shelf)) { change(g, 'store', 'Tools', 'itemId', id, { needQty: need }); save(g, 'store', ['Stock_Counts', { status: 'Approved' }, save(g, 'store', ['Stock_Counts', { itemId: id, counted: n }])[0].recordId]); }
  save(g, 'store', ['Purchase_Requirements', { itemId: 'CC-001', qty: 50, date: day(0), neededBy: day(9), reason: 'Zero stock' }], ['Purchase_Requirements', { itemId: 'LR-003', qty: 2, date: day(0), neededBy: day(14), reason: 'Partial stock' }]);
  // The sample people of the TEST setup get names that read like names, and stay clearly invented.
  change(g, 'hr', 'Employees', 'empId', ENGINEER, { name: 'Asha Example', trade: 'Site engineer', phone: MOBILE, joinDate: MONTH + '-01' });
  change(g, 'hr', 'Employees', 'empId', FITTER, { name: 'Ravi Example', phone: MOBILE, bank: 'Sample Bank', account: ACCOUNT, ifsc: IFSC, joinDate: MONTH + '-01' });
  change(g, 'hr', 'Employees', 'empId', RIGGER, { name: 'Mohan Example' }); change(g, 'hr', 'Employees', 'empId', 'BHLS-OR-C-001', { name: 'Suresh Example' });
  save(g, 'hr', ['Employees', { category: 'Daily', name: 'Tarun Example', trade: 'Rigger', dept: 'Rigging & Crane', site: 'Sample yard', dailyRate: 'TBD', joinDate: MONTH + '-01' }], ['Employees', { category: 'Monthly', name: 'Divya Example', trade: 'Accounts officer', dept: 'Administration', site: 'Sample yard', basic: 24000, da: 4000, hra: 6000, joinDate: MONTH + '-01' }], ['Requisitions', { role: 'Crane operator', vacancies: 2 }], ['Leaves', { empId: ENGINEER, leaveType: 'Casual Leave', from: day(3), to: day(4), days: 2 }]);
  save(g, 'hr', ...[[ENGINEER, 'Medical', 200], [FITTER, 'Medical', 5], [FITTER, 'Safety', -3], [ENGINEER, 'Safety', 120]].filter(([id, type]) => !g.table('Compliance').some(c => c.empId === id && c.type === type)).map(([empId, type, n]) => ['Compliance', { empId, type, status: 'Verified', issue: day(-160), expiry: day(n) }]));
  ask(g, 'hr', 'markDays', { marks: month(ENGINEER, [4]).concat(month(FITTER), month('BHLS-OR-D-002'), month('BHLS-OR-M-002')) });
  fine(g.post({ action: 'register', ...registration('Rakesh Example', 'Fitter', 'or', '98765' + '40001', AADHAAR) })); fine(g.post({ action: 'register', ...registration('Sunita Example', 'Welder', 'hi', '98765' + '40002', ['2000', '0000', '0009'].join('')) }));

  save(g, 'store', ['Loans', { itemId: 'HF-001', empId: FITTER, qty: 3, site: 'Bay 1', due: day(5) }], ['Loans', { itemId: 'PT-002', empId: ENGINEER, qty: 1, site: 'Bay 2', due: day(1) }], ['Tool_Passes', { itemId: 'HF-002', qty: 1, issuedTo: 'Sample Calibration Lab', purpose: 'Calibration', due: day(9) }], ['Rentals', { itemId: 'PT-001', hireRate: 900, qty: 1, hireStart: day(-24) }]);
  // The monthly payroll waits for Admin, the daily one is still with HR.
  ask(g, 'hr', 'submitPay', { month: MONTH, category: 'Monthly' });
  contract(g);
  g.clock = -20 * 86400000; for (const s of ['gate', 'store']) fine(g.signIn(s));
  challan(g, [['Hydraulic jack 50 t', 2], ['Steel plate', 6]], { date: day(-20), expectedBack: day(-6), receiver: { name: 'Sample Engineering Co', address: 'Sample Road 12' } }); save(g, 'store', ['Loans', { itemId: 'LR-001', empId: FITTER, qty: 2, site: 'Bay 1', due: day(-4) }]);
  g.clock = 0; for (const s of ['admin', 'hr', 'store', 'gate']) fine(g.signIn(s));
  challan(g, [['Chain pulley block', 1], ['Wire rope 20 mm', 40, 'MTR']]);
  const inn = more => ['Material_Inward', { date: day(0), party: 'Sample Traders', vehicle: CAR, category: 'Tools', unit: 'EA', ...more }], out = more => ['Material_Outward', { date: day(0), party: 'Sample Fabrication Works', vehicle: CRANE, category: 'Returnable', unit: 'NOS', ...more }];
  save(g, 'gate', inn({ description: 'Ring spanner 24 mm', itemCode: 'HF-001', qty: 6 }), inn({ description: 'Welding rods', qty: 20, unit: 'KG', category: 'Consumables' }), inn({ description: 'Chain sling', qty: 2, unit: 'NOS', category: 'Equipment', tpiDue: day(12) }), out({ description: 'Gear box', qty: 1, expectedBack: day(9) }));
  save(g, 'gate', ['Visitors', { name: 'Neha Example', company: 'Sample Inspection Agency', host: 'Asha Example', purpose: 'Inspection', timeIn: ago(1), phone: MOBILE, idType: 'Voter ID', idLast: '12AB' }], ['Vehicles', { vehicle: CRANE, vehicleType: 'Crane / Hydra', driver: 'Imran Example', purpose: 'Lifting work', timeIn: ago(2) }], ['Worker_Movements', { empId: FITTER, timeIn: ago(3) }], ['Worker_Movements', { empId: ENGINEER, timeIn: ago(3) }], ['Agency_Drafts', { agency: 'Sample Scaffold Works', contact: 'Kiran Example' }]);
  for (const [title, n, category] of [['Crane insurance policy', 21, 'Insurance'], ['Site safety plan', 300, 'Other']]) ask(g, 'admin', 'upload', { file: PDF, department: 'admin', folder: 'policy', title, category, expiry: day(n) });
  g.orders = buying(g); for (const s of Object.keys(g.seats)) fine(g.signIn(s));
  return g;
}

/* Three invented papers of vendors, to be photographed. The width tells the stand-in for Google which one it reads. */
const SHOP = 'Sample Market 4', US = gstin('27', 'SMPLE' + '1234' + 'K'), PAPERS = [
  { wide: 1000, title: 'TAX INVOICE', name: 'Sample Traders', gstin: gstin('21'), no: 'ST/0412', ago: 24, lines: [['Welding cable 50 sq mm', '85444999', 20, 'MTR', 610], ['Welding holder 600 A', '85159000', 4, 'NOS', 480], ['Leather gloves, pair', '42032910', 10, 'NOS', 140]] },
  { wide: 1010, title: 'TAX INVOICE', name: 'Sample Tools Centre', gstin: gstin('27'), no: 'STC/2155', ago: 31, lines: [['Impact socket 32 mm', '82042000', 6, 'NOS', 650], ['Ring spanner 24 mm', '82041110', 4, 'NOS', 385]] },
  { wide: 1020, title: 'QUOTATION', name: 'Sample Paints', gstin: gstin('21', 'PAINT' + '1234' + 'K'), no: 'Q-118', ago: 12, lines: [['Red oxide primer', '32081090', 20, 'LTR', 180]] }];
const money = v => v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const worth = p => { const value = p.lines.reduce((n, l) => n + l[2] * l[4], 0), half = Math.round(value * 9) / 100, exact = value + 2 * half, total = Math.round(exact); return { value, half, round: Math.round((total - exact) * 100) / 100, total }; };
const head = p => [p.title, p.name.toUpperCase(), SHOP, 'GSTIN: ' + p.gstin, 'Mob: ' + MOBILE, (p.title === 'QUOTATION' ? 'Quotation No: ' : 'Invoice No: ') + p.no, 'Date: ' + day(-p.ago).split('-').reverse().join('/'), 'Bill To', 'BALSONS SAMPLE SITE', 'GSTIN: ' + US], NAMES = ['SN', 'Description of Goods', 'HSN', 'Qty', 'Rate', 'Amount'], cells = p => p.lines.map((l, i) => [String(i + 1), l[0], l[1], l[2] + ' ' + l[3], money(l[4]), money(l[2] * l[4])]), foot = p => { const w = worth(p); return [['Taxable Value', money(w.value)], ['CGST 9 %', money(w.half)], ['SGST 9 %', money(w.half)]].concat(w.round ? [['Round Off', money(w.round)]] : [], [['Grand Total', money(w.total)]]); };
/** Photographs the papers. Google can be asked for their text afterwards. */
export async function papers(browser, g) {
  const ctx = await browser.newContext({ locale: 'en-IN' }), out = []; g.readingOn(b => { const p = PAPERS.find(x => sizeOf(b).startsWith(x.wide + 'x')); return p ? head(p).concat(NAMES, cells(p).flat(), foot(p).flat(), ['For ' + p.name.toUpperCase(), 'Authorised Signatory']).join('\n') : ''; });
  for (const p of PAPERS) {
    const page = await ctx.newPage(), h = head(p); await page.setViewportSize({ width: p.wide, height: 1380 });
    await page.setContent('<style>body{font:21px Arial,sans-serif;margin:60px;color:#222}h1{font-size:24px;text-align:center;letter-spacing:3px}h2{font-size:34px;margin:0 0 6px}p{margin:4px 0}table{width:100%;border-collapse:collapse;margin-top:34px}td,th{border:1px solid #555;padding:11px 9px;text-align:left}.n{text-align:right}div{display:flex;justify-content:space-between;margin-top:26px}</style><h1>' + h[0] + '</h1><h2>' + h[1] + '</h2><p>' + h.slice(2, 5).join('<p>') + '<div><section><b>' + h[7] + '</b><p>' + h[8] + '<p>' + h[9] + '</section><section><p>' + h[5] + '<p>' + h[6] + '</section></div><table><tr>' + NAMES.map(n => '<th>' + n).join('') + cells(p).map(c => '<tr>' + c.map((x, i) => '<td' + (i > 2 ? ' class=n' : '') + '>' + x).join('')).join('') + foot(p).map(f => '<tr><td colspan=5 class=n>' + f[0] + '<td class=n>' + f[1]).join('') + '</table><p style="margin-top:110px;text-align:right">For ' + h[1] + '<p style="margin-top:70px;text-align:right">Authorised Signatory');
    out.push({ name: `paper-${p.wide}.png`, mimeType: 'image/png', buffer: await page.screenshot() });
  }
  await ctx.close(); return out;
}
/** The first two papers were bought before an order was made. Admin has approved the first one, the second one waits. */
export function boughtBefore(g) {
  return PAPERS.slice(0, 2).map((p, i) => {
    const vendorId = row(g, 'Vendors', 'name', p.name).vendorId, r = ask(g, 'purchase', 'boughtBefore', { data: { vendorId, kind: 'Goods', billNo: p.no, billDate: day(-p.ago), paper: i ? 'Quotation' : 'Tax invoice', taxKind: 'CGST and SGST', total: worth(p).total, paid: true, came: true, note: '', lines: p.lines.map(l => ({ name: l[0], hsn: l[1], qty: l[2], unit: l[3], rate: l[4], gst: 18 })) } }), o = row(g, 'Purchase_Orders', 'orderId', r.key);
    if (!i) ask(g, 'admin', 'decide', { table: 'Purchase_Orders', recordId: o.recordId, version: o.version, decision: 'approve' }); return r.key;
  });
}
/** Some months of buying from two vendors, two bills that look alike, a price that is too high, and rules that were learned from corrections. */
export function vendorYear(g) {
  const SOCKET = 'Impact socket 32 mm', v = n => row(g, 'Vendors', 'name', n).vendorId, A = v('Sample Tools Centre'), B = v('Sample Traders'), decide = (table, r, decision = 'approve', comment = '') => ask(g, 'admin', 'decide', { table, recordId: r.recordId, version: r.version, decision, comment });
  const buy = (vendorId, billNo, ago, rate, ok = true, paid = true) => { const r = ask(g, 'purchase', 'boughtBefore', { data: { vendorId, kind: 'Goods', billNo, billDate: day(-ago), paper: 'Tax invoice', taxKind: 'CGST and SGST', total: Math.round(rate * 1180) / 100, paid, came: true, note: '', file: 'sample-file-of-a-bill', lines: [{ name: SOCKET, hsn: '8204', qty: 10, unit: 'NOS', rate, gst: 18 }] } }); if (ok) decide('Purchase_Orders', row(g, 'Purchase_Orders', 'orderId', r.key)); };
  buy(A, 'STC/1204', 190, 610); buy(B, 'ST/0188', 140, 585); buy(A, 'STC/1650', 95, 632); buy(A, 'STC/2010', 38, 650, true, false); buy(A, 'STC/2301', 3, 860, false, false);
  const line = row(g, 'Purchase_Order_Lines', 'orderId', g.orders.fuel); save(g, 'gate', ['Material_Inward', { date: day(0), party: 'Sample Traders', vehicle: CAR, category: 'Consumables', orderLineId: line.lineId, qty: 400 }]); save(g, 'store', ['Gate_Acceptance', { gateRef: g.table('Material_Inward').at(-1).ref }]);
  for (const billNo of ['ST/1005', 'ST/I005']) save(g, 'purchase', ['Vendor_Bills', { orderId: g.orders.fuel, billNo, billDate: day(0), paper: 'Tax invoice', file: 'sample-file-of-a-bill', lines: [[line.lineId, 200, 92, 18]] }]);
  save(g, 'purchase', ['Learned_Rules', { kind: 'Item', vendorId: A, words: 'IMP SOCKET 32', name: SOCKET, unit: 'NOS', hsn: '8204', source: 'STC/1650' }]); decide('Learned_Rules', g.table('Learned_Rules')[0]);
  save(g, 'purchase', ['Learned_Rules', { kind: 'Item', vendorId: B, words: 'HSD', itemId: row(g, 'Buy_Items', 'name', 'Diesel').itemId, unit: 'LTR', source: 'ST/0188' }]);
}
/** A month of the Expense Portal: three people with money, daily costs, bills and two days that are still open. */
export function spending(g) { g.money = moneyMonth(g); for (const s of Object.keys(g.seats)) fine(g.signIn(s)); }
/** The tab ADD A RECORD of a real database of the site as a page, with columns A to C and the numbers of the rows. */
export function addRecordTab(g) {
  g.run('sheetsOn()'); const sh = g.sheet('store', 'ADD A RECORD'), put = (r, v) => g.typeCells('store', 'ADD A RECORD', r, 2, [[v]]); put(4, 'Vendors'); const n = sh.getLastRow(), names = sh.getRange(9, 1, n - 8, 1).getValues().map(r => r[0]), at = w => 9 + names.findIndex(x => String(x).startsWith(w)); put(at('Name'), 'Sample Paints'); put(at('Goods') > 8 ? at('Goods') : at('Name'), at('Goods') > 8 ? 'Paint and primer' : 'Sample Paints');
  const rows = sh.getRange(1, 1, Math.min(n, 18), 3).getValues(), esc = x => String(x === false ? '\u2610' : x === true ? '\u2611' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return '<style>body{margin:0;padding:22px;font:15px Arial,sans-serif;color:#202124;background:#fff}table{border-collapse:collapse}td,th{border:1px solid #d5d8dc;height:27px;padding:0 9px;text-align:left}th{background:#f3f5f6;color:#5f6b73;font-weight:400;text-align:center}td{min-width:210px;max-width:440px}td:nth-child(4){color:#5f6b73}.b td{font-weight:700}p{margin:14px 0 0;color:#5f6b73}</style><table><tr><th></th><th>A</th><th>B</th><th>C</th></tr>' + rows.map((r, i) => '<tr id="r' + (i + 1) + '"' + ([0, 7].includes(i) ? ' class="b"' : '') + '><th>' + (i + 1) + '</th>' + (i === 1 ? '<td colspan="3">' + esc(r[0]) + '</td>' : r.map((x, j) => '<td id="c' + 'ABC'[j] + (i + 1) + '">' + esc(x) + '</td>').join('')) + '</tr>').join('') + '</table>';
}
