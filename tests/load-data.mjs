/* A full year of a busy site for the load tests: R-NF-03 and R-NF-06. Everything here is invented. */
export const SIZE = { workers: 1000, items: 2000, gate: 50000, audit: 100000 };
/** Fills the databases of the Google stand-in directly, because sending 150,000 entries one by one would only test the test. */
export function fillYear(g, size = SIZE) {
  return JSON.parse(g.run(`(() => {
    const N = ${JSON.stringify(size)}, me = { seat: 'system', username: '', operator: 'Load test', mode: '' }, pick = (a, i) => a[i % a.length], pad = (n, d) => ('0000000' + n).slice(-d);
    const uid = (t, i) => 'load-' + t + '-' + pad(i, 8), at = i => new Date(Date.now() - (365 - i * 365) * 86400000);
    const FIRST = ['Asha', 'Biren', 'Chitra', 'Deepak', 'Esha', 'Farid', 'Gita', 'Harish', 'Indu', 'Jatin'], LAST = ['Example', 'Sample', 'Specimen', 'Tester', 'Trial'];
    const put = (t, list) => { for (let i = 0; i < list.length; i += 5000) insertMany_(t, list.slice(i, i + 5000), me, 'Load test', ''); };
    const age = (t, n) => { const cols = D.columns(t), u = cols.findIndex(c => c.name === 'updatedAt'), sh = book_(D.TABLES[t].db).getSheetByName(t), last = sh.getLastRow(); sh.getRange(last - n + 1, u + 1, n, 1).setValues(Array.from({ length: n }, (_, i) => [at(i / n).toISOString()])); };
    put('Employees', Array.from({ length: N.workers }, (_, i) => ({ code: uid('w', i), data: { category: 'Monthly', name: pick(FIRST, i) + ' ' + pick(LAST, i) + ' ' + i, trade: pick(['Rigger', 'Fitter', 'Welder', 'Helper'], i), dept: pick(['Rigging', 'Mechanical', 'Electrical'], i), site: 'Test yard', cardCode: 'AB' + pad(i, 4), phone: '' } })));
    put('Compliance', Array.from({ length: N.workers * 3 }, (_, i) => ({ code: uid('c', i), data: { empId: 'BHLS-OR-M-' + pad(i % N.workers + 1, 3), type: pick(['Police', 'Medical', 'Safety'], Math.floor(i / N.workers)), status: 'Verified', expiry: C.todayIndia().slice(0, 4) * 1 + 1 + '-0' + (i % 9 + 1) + '-15' } })));
    put('Tools', Array.from({ length: N.items }, (_, i) => ({ code: uid('t', i), data: { itemId: 'HF-' + pad(i + 1000, 4), category: 'Hardware & Fasteners', name: pick(['Shackle', 'Wrench', 'Gauge', 'Sling', 'Hoist'], i) + ' type ' + i, spec: 'Size ' + i % 90, uom: 'EA', qty: i % 50, minPar: 5, bin: 'B' + i % 40 } })));
    const inn = Math.round(N.gate * 0.3), out = Math.round(N.gate * 0.1), vis = Math.round(N.gate * 0.1), mov = N.gate - inn - out - vis, day = i => new Date(at(i).getTime() + 19800000).toISOString().slice(0, 10);
    const move = (t, n) => { put(t, Array.from({ length: n }, (_, i) => ({ code: uid(t, i), data: { date: day(i / n), party: 'Test Vendor ' + i % 60, vehicle: 'OD02ZT' + pad(i % 9000, 4), itemCode: 'HF-' + pad(1000 + i % N.items, 4), description: 'Load ' + i, qty: i % 20 + 1, unit: 'NOS', category: 'Tools' } }))); age(t, n); };
    move('Material_Inward', inn); move('Material_Outward', out);
    for (const t of ['Material_Inward', 'Material_Outward']) { const refs = column_(t, 'ref'); put('Gate_Acceptance', refs.slice(0, -40).map((r, i) => ({ code: uid('a' + t, i), data: { gateRef: r, itemId: 'HF-1000', qty: 1, status: 'Accepted' } }))); age('Gate_Acceptance', refs.length - 40); }
    put('Visitors', Array.from({ length: vis }, (_, i) => ({ code: uid('v', i), data: { name: 'Visitor ' + i, host: 'Test Host', timeIn: at(i / vis).toISOString(), timeOut: at(i / vis).toISOString(), status: 'Left' } }))); age('Visitors', vis);
    put('Worker_Movements', Array.from({ length: mov }, (_, i) => ({ code: uid('m', i), data: { empId: 'BHLS-OR-M-' + pad(i % N.workers + 1, 3), timeIn: at(i / mov).toISOString(), timeOut: at(i / mov).toISOString(), status: 'Left' } }))); age('Worker_Movements', mov);
    for (let i = 0; i < N.audit; i += 5000) auditMany_(Array.from({ length: Math.min(5000, N.audit - i) }, (_, k) => ({ seat: pick(['hr', 'gate', 'store'], k), username: 'load.test', operator: 'Load test', action: 'SYNC', record: '1 saved', detail: 'Entry ' + (i + k), time: at((i + k) / N.audit).toISOString() })));
    return JSON.stringify({ workers: rows_('Employees').length, items: rows_('Tools').length, gate: ['Material_Inward', 'Material_Outward', 'Visitors', 'Worker_Movements'].reduce((n, t) => n + sheet_(t).getLastRow() - 1, 0), audit: sheet_('Audit_Log').getLastRow() - 1 });
  })()`));
}
