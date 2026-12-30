/* BALSONS v2027 360° Dossier: workers, contractors, tools, challans, orders, vendors and vaults in one list, and everything that is known about one of them in one window.
 * It reads the same records as the portals. An unknown quantity stays TBD, and private HR details open only through a logged request. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, num = n => typeof n === 'number' ? n.toLocaleString('en-IN') : String(n === undefined ? '' : n);
  const live = t => R.list(t).filter(r => r.status !== 'Cancelled' && !r._refused), days = d => Math.round((Date.parse(d) - Date.parse(C.todayIndia())) / 86400000);
  const TYPES = { Employees: ['Worker', 'Workers', 'hr'], Contractors: ['Contractor', 'Contractors', 'gate'], Tools: ['Tool', 'Tools', 'store'], Challans: ['Challan', 'Challans', 'challan'], Purchase_Orders: ['Order', 'Orders', 'purchase'], Vendors: ['Vendor', 'Vendors', 'purchase'], Vault: ['Vault', 'Vaults', 'vault'] };
  const MORE = { Visitors: ['Visitor', 'name', 'passNo', ['company', 'host'], 'gate'], Vehicles: ['Vehicle', 'vehicle', 'vehicleEntryId', ['driver', 'purpose'], 'gate'], Expenses: ['Expense', 'item', 'expenseId', ['shop', 'billNo'], 'expense'], Wallets: ['Wallet', 'name', 'walletId', ['empId'], 'wallet'] };
  const RANK = { ok: 0, warn: 1, bad: 2 };

  /** The dates of the Expiry Radar as flags, so that the radar and the Dossier can never differ. Returns (table, recordId, label) => flags. */
  function dateFlags() {
    const m = new Map(); C.watchList(live).forEach(x => { const k = x.table + x.rec.recordId; m.set(k, (m.get(k) || []).concat(x)); });
    return (table, id, label) => (m.get(table + id) || []).map(x => { const n = x.days, d = Math.abs(n) + (Math.abs(n) === 1 ? ' day' : ' days'); return [n < 0 ? 'bad' : 'warn', (label || x.kind) + (n < 0 ? ' expired ' + d + ' ago' : n ? ' due in ' + d : ' due today')]; });
  }
  const group = (list, name) => { const m = new Map(); list.forEach(r => { const k = String(r[name] || ''); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return k => m.get(String(k)) || []; };

  /** Every record of these kinds with its state and alerts. */
  function buildUnifiedDossierRecords() {
    const out = [], loans = live('Loans').filter(l => l.status === 'Open'), held = group(loans, 'empId'), lent = group(loans, 'itemId'), certs = group(live('Compliance'), 'empId'), lines = group(live('Challan_Items'), 'ref'), orders = group(live('Work_Orders'), 'contractorId'), docs = live('Vault_Documents'), due = dateFlags();
    const add = (table, rec, id, title, sub, state, flags, search) => out.push({ table: table, rec: rec, recordId: rec.recordId, id: id || '', title: title, sub: sub, state: state, flags: flags, level: flags.reduce((n, f) => Math.max(n, RANK[f[0]]), 0), type: TYPES[table][0], tbd: table === 'Tools' && rec.qty === C.TBD, text: [id, title, sub, state[1], search].concat(flags.map(f => f[1])).join(' ') });
    live('Employees').forEach(e => {
      const mine = held(e.empId), gone = e.status === 'Exited', flags = [];
      const n = mine.reduce((sum, l) => sum + C.held(l), 0); if (n) flags.push(['bad', n + (n === 1 ? ' tool' : ' tools') + ' not returned: hold the exit']);
      if (!gone) { certs(e.empId).forEach(c => { flags.push(...due('Compliance', c.recordId, c.type)); if (c.status === 'Rejected') flags.push(['bad', c.type + ' rejected']); }); ['Police', 'Medical'].forEach(t => { const c = certs(e.empId).find(x => x.type === t); if (!c || c.status === 'Pending') flags.push(['warn', t + (c ? ' pending' : ' has no record')]); }); }
      add('Employees', e, e.empId, e.name, [P.CATEGORY[e.category], e.trade, e.dept].filter(Boolean).join(', '), [e.status === 'Active' ? 'ok' : e.status === 'Hold' ? 'warn' : 'bad', e.status], flags, e.contractorId);
    });
    live('Contractors').forEach(c => { const wo = orders(c.contractorId), on = c.status !== 'Ended'; add('Contractors', c, c.contractorId, c.agency, wo.map(w => w.number).join(', ') || 'No work order', [c.status === 'Active' ? 'ok' : 'warn', c.status], on ? [...due('Contractors', c.recordId), ...wo.flatMap(w => due('Work_Orders', w.recordId, 'Work order ' + w.number))] : [], c.contact); });
    live('Tools').forEach(t => {
      const tbd = t.qty === C.TBD, open = !tbd && !t.qty && !C.entered(t), state = C.certState(t), flags = tbd ? [['warn', 'TBD: count not confirmed']] : open ? [['warn', 'Stock not entered yet']] : t.qty === 0 ? [['bad', 'No stock']] : C.lowStock(t) ? [['warn', 'At or below the reorder level']] : [];
      if (state === 'missing') flags.push(['warn', 'Certificate has no date']); flags.push(...due('Tools', t.recordId), ...lent(t.itemId).filter(l => l.due && days(l.due) < 0).slice(0, 1).map(() => ['warn', 'A loan is overdue']));
      add('Tools', t, t.itemId, t.name, t.category + ', ' + (tbd ? 'quantity TBD' : num(t.qty) + ' ' + t.uom), tbd ? ['warn', 'TBD'] : open ? ['warn', 'Not entered yet'] : t.qty === 0 ? ['bad', 'No stock'] : t.status !== 'Active' ? ['warn', t.status] : ['ok', 'In stock'], flags, [t.bin, t.spec].join(' '));
    });
    live('Challans').forEach(c => { const open = c.type === 'Returnable' && (c.status === 'Open' || c.status === 'Partially Returned'), n = open && c.expectedBack ? days(c.expectedBack) : 99; add('Challans', c, c.ref, (c.receiver || {}).name || 'Challan', [c.vehicle, P.dmy(c.date)].filter(Boolean).join(', '), n < 0 ? ['bad', 'Overdue'] : [open ? 'warn' : 'ok', c.status], n < 0 ? [['bad', 'Return overdue by ' + -n + ' days']] : n <= 30 ? [['warn', 'Return due in ' + n + ' days']] : [], lines(c.ref).map(i => i.description).join(' ')); });
    const Y = B.adminBuy, Q = root.BALSONS_PURCHASE; live('Purchase_Orders').forEach(o => {
      const lines = Y.linesOf(o), late = Q.isLate(o) ? -days(o.requiredBy) : 0, flags = late ? [['bad', 'Delivery late by ' + late + (late === 1 ? ' day' : ' days')]] : []; if (o.status === 'With Admin') flags.push(['warn', 'Waits for your approval']);
      add('Purchase_Orders', o, o.orderId, Y.vendorName(o.vendorId), [lines.map(l => l.description.split(',')[0]).slice(0, 2).join(', ') + (lines.length > 2 ? ' and ' + (lines.length - 2) + ' more' : ''), P.dmy(o.date)].filter(Boolean).join(', '), Y.state(o), flags, lines.map(l => l.itemId + ' ' + l.description + ' ' + l.requirementId).join(' '));
    });
    live('Vendors').forEach(v => { const over = live('Vendor_Bills').filter(b => b.vendorId === v.vendorId && Q.owed(b) > 0 && b.dueDate < C.todayIndia()).length; add('Vendors', v, v.vendorId, v.name, v.goods || '', [v.status === 'Active' ? 'ok' : 'warn', v.status], over ? [['bad', over + (over === 1 ? ' bill' : ' bills') + ' overdue']] : [], [v.contact, v.gstin].join(' ')); });
    D.DEPARTMENTS.forEach(d => { const mine = docs.filter(x => x.department === d), n = mine.flatMap(x => due('Vault_Documents', x.recordId)).length; add('Vault', { recordId: d, department: d }, 'VAULT-' + d.toUpperCase(), D.LABEL[d] + ' vault', mine.length + ' documents in ' + Object.keys(D.VAULTS[d].folders).length + ' folders', ['ok', 'Active'], n ? [['warn', n + ' documents expired or due in 30 days']] : [], ''); });
    return out;
  }

  /** The search box of the menu: the kinds above, and also visitors and vehicles. An exact number comes first. */
  function search(text) {
    const t = text.trim().toLowerCase(), out = buildUnifiedDossierRecords().filter(x => W.matches(t, x.text));
    Object.entries(MORE).forEach(([table, m]) => live(table).reverse().forEach(r => { if (W.matches(t, r[m[2]], r[m[1]], ...m[3].map(n => r[n]))) out.push({ table: table, rec: r, id: r[m[2]], title: r[m[1]] + (table === 'Expenses' ? [r.shop && ', ' + r.shop, ', \u20b9\u00a0' + W.money(r.total)].filter(Boolean).join('') : ''), type: m[0] }); }));
    const score = x => String(x.id).toLowerCase() === t ? 0 : String(x.id).toLowerCase().startsWith(t) || String(x.title).toLowerCase().startsWith(t) ? 1 : 2;
    return out.map((x, i) => [score(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  }

  // ---------------------------------------------------------------- Everything about one record
  const all = (table, name, value) => live(table).filter(r => value && r[name] === value), person = id => { const e = R.find('Employees', 'empId', id); return e ? e.name + ' (' + id + ')' : id; }, item = id => { const t = R.find('Tools', 'itemId', id); return id + (t ? ' ' + t.name : ''); };
  const pairs = (table, r, list) => list.map(n => [D.field(table, n).heading, W.show(table, n, r[n])]);
  /** { figures, sections } in the form that both the window and the print use. */
  function details(x) {
    const r = x.rec, S = [];
    let figures = [];
    if (x.table === 'Employees') {
      const loans = all('Loans', 'empId', r.empId), open = loans.filter(l => l.status === 'Open'), certs = all('Compliance', 'empId', r.empId), con = r.contractorId && R.find('Contractors', 'contractorId', r.contractorId), moves = all('Worker_Movements', 'empId', r.empId).sort((a, b) => String(b.timeIn).localeCompare(String(a.timeIn))), last = type => { const c = certs.find(q => q.type === type); return c ? c.status + (c.expiry ? ', until ' + P.dmy(c.expiry) : '') : 'No record'; };
      figures = [['Status', r.status], ['Police', last('Police')], ['Medical', last('Medical')], ['Tools held', open.length ? open.reduce((n, l) => n + C.held(l), 0) + ': hold the exit' : 'None'], ['At the Gate', moves.some(m => m.status === 'Inside') ? 'Inside since ' + when(moves.find(m => m.status === 'Inside').timeIn) : 'Not inside']];
      S.push(['Profile', pairs('Employees', r, ['empId', 'name', 'trade', 'dept', 'site', 'joinDate', 'exitDate']).concat([['Category', P.CATEGORY[r.category]]], r.contractorId ? [['Contractor', con ? con.agency : r.contractorId]] : [])]);
      S.push(['Certificates', { heads: ['Type', 'Status', 'Reference', 'Issued', 'Valid until'], rows: certs.map(c => [c.type, c.status, c.reference, P.dmy(c.issue), P.dmy(c.expiry)]), none: 'No certificate is recorded.' }]);
      S.push(['Tools held', { heads: ['Loan', 'Item', 'Quantity', 'Issued', 'Due'], rows: open.map(l => [l.loanId, item(l.itemId), C.held(l), when(l.issued), P.dmy(l.due)]), none: 'No tool is held.' }]);
      S.push(['At the Gate, latest 10', { heads: ['Entry', 'In', 'Out', 'Warning'], rows: moves.slice(0, 10).map(m => [m.movementId, when(m.timeIn), m.timeOut ? when(m.timeOut) : m.status === 'Inside' ? 'Inside' : 'Not marked', m.warning]), none: 'No check-in on this device. It keeps the last 30 days.' }]);
    } else if (x.table === 'Contractors') {
      const wo = all('Work_Orders', 'contractorId', r.contractorId), staff = all('Employees', 'contractorId', r.contractorId).filter(e => e.status === 'Active'), ids = new Set(all('Employees', 'contractorId', r.contractorId).map(e => e.empId));
      figures = [['Status', r.status], ['Active workers', num(staff.length) + (r.headcountLimit ? ' of ' + r.headcountLimit : '')], ['Labour licence', P.dmy(r.licenceExpiry) || 'No date'], ['Insurance', P.dmy(r.insuranceExpiry) || 'No date'], ['Inside now', num(live('Worker_Movements').filter(m => m.status === 'Inside' && ids.has(m.empId)).length)]];
      S.push(['Contractor', pairs('Contractors', r, ['contractorId', 'agency', 'contact', 'gstin', 'licenceNo', 'licenceExpiry', 'pfCode', 'esicCode', 'insuranceExpiry', 'headcountLimit'])]);
      S.push(['Work orders', { heads: ['Number', 'Scope', 'Start', 'End', 'Value', 'Status'], rows: wo.map(w => [w.number, w.scope, P.dmy(w.start), P.dmy(w.end), num(w.value), w.status]), none: 'No work order is recorded.' }]);
      S.push(['Active workers', { heads: ['ID', 'Name', 'Trade'], rows: staff.map(e => [e.empId, e.name, e.trade]), none: 'No active worker.' }]);
    } else if (x.table === 'Tools') {
      const loans = all('Loans', 'itemId', r.itemId), open = loans.filter(l => l.status === 'Open'), passes = all('Tool_Passes', 'itemId', r.itemId).filter(p => p.status !== 'Accepted'), gate = all('Gate_Acceptance', 'itemId', r.itemId);
      figures = [['In Store now', r.qty === C.TBD ? 'TBD: count not confirmed' : num(r.qty) + ' ' + r.uom], ['On loan', num(open.reduce((n, l) => n + C.held(l), 0))], ['Tool passes out', num(passes.length)], ['Certificate', !r.certRequired ? 'Not needed' : r.certDueDate ? P.dmy(r.certDueDate) : 'No date']];
      S.push(['Store item', pairs('Tools', r, ['itemId', 'name', 'category', 'spec', 'uom', 'bin', 'minPar', 'hsn', 'unitPrice', 'buyOrRent', 'qtyConfirmedBy', 'qtyConfirmedAt', 'certNo', 'agency', 'certDueDate', 'notes'])]);
      S.push(['Held by', { heads: ['Loan', 'Worker', 'Quantity', 'Issued', 'Due'], rows: open.map(l => [l.loanId, person(l.empId), C.held(l), when(l.issued), P.dmy(l.due)]), none: 'Nobody holds this item.' }]);
      S.push(['Tool passes', { heads: ['Pass', 'Quantity', 'Issued to', 'Status', 'Challan'], rows: passes.map(p => [p.passId, p.qty, p.issuedTo, p.status, p.challanNo]), none: 'No tool pass is open.' }]);
      S.push(['Accepted from the Gate', { heads: ['Gate entry', 'Quantity', 'Status', 'Time'], rows: gate.map(a => [a.gateRef, a.qty, a.status, a.createdAt ? when(a.createdAt) : '']), none: 'No Gate entry was accepted for this item. This device keeps the last 90 days.' }]);
    } else if (x.table === 'Challans') {
      const items = all('Challan_Items', 'ref', r.ref).sort((a, b) => a.line - b.line), back = all('Material_Inward', 'challan', r.ref), a = r.sender || {}, b = r.receiver || {};
      figures = [['Status', r.status], ['Type', r.type], ['Expected back', P.dmy(r.expectedBack) || 'Not set'], ['Still to come', r.type === 'Returnable' ? P.unitTotals(items.map(i => ({ qty: C.pending(i), unit: i.unit }))) || '0' : 'Not returnable']];
      S.push(['Challan', [['Number', r.ref], ['Date', P.dmy(r.date)], ['Vehicle', r.vehicle], ['Tool pass', r.passId], ['From', a.name], ['To', b.name], ['Note', r.note]]]);
      S.push(['Items', { heads: ['No', 'Description', 'Quantity', 'Unit', 'Received back'], rows: items.map(i => [i.line, i.description, i.qty, i.unit, i.receivedBack || 0]), none: 'No item.' }]);
      S.push(['Returns at the Gate', { heads: ['Entry', 'Date', 'Item', 'Quantity'], rows: back.map(m => [m.ref, P.dmy(m.date), m.description, num(m.qty) + ' ' + m.unit]), none: 'Nothing has come back yet.' }]);
    } else if (x.table === 'Purchase_Orders') {
      const Y = B.adminBuy, Q = root.BALSONS_PURCHASE, lines = Y.linesOf(r), sum = Q.orderSum(lines, r.charges || [], r.taxKind), bills = Y.billsOf(r), pays = all('Vendor_Payments', 'orderId', r.orderId), came = all('Material_Inward', 'orderId', r.orderId);
      figures = [['Status', Y.state(r)[1]], ['Total with GST', Y.rupees(Y.totalOf(r))], r.after ? ['Bought with', 'Bill ' + r.after.billNo + ' of ' + P.dmy(r.after.billDate)] : ['Delivery by', P.dmy(r.requiredBy) || 'Not set'], ['Approved', r.approvedAt ? r.approvedBy + ', ' + when(r.approvedAt) : 'Not yet']];
      S.push(['Order', pairs('Purchase_Orders', r, ['orderId', 'date', 'kind', 'revision']).concat(r.after ? [['Mark', 'Order made after purchase']] : [], [['Vendor', Y.vendorName(r.vendorId)]], pairs('Purchase_Orders', r, ['place', 'taxKind', 'paymentDays', 'vendorReason', 'quoteReason', 'note', 'comment', 'sentAt', 'sentHow', 'endReason']).filter(p => p[1]))]);
      S.push(['Items', { heads: ['No', 'Item', 'Description', 'Quantity', 'Rate (\u20b9)', 'GST %', 'Accepted by Store'], rows: lines.map(l => [l.line, l.itemId, l.description, num(l.qty) + ' ' + l.unit + (r.kind === 'Hire' ? ' x ' + (l.times || 1) + ' ' + String(r.hireUnit || '').toLowerCase() : ''), l.rate, l.gst, l.accepted || 0]).concat((r.charges || []).map(c => ['', '', c[0], '', c[1], c[2], ''])), none: 'No item yet.' }]);
      S.push(['Sum', [['Without GST', Y.rupees(sum.value)], [r.taxKind || 'GST', Y.rupees(sum.tax)], ['Total', Y.rupees(sum.total)]]]);
      if (!r.after) S.push(['At the Main Gate', { heads: ['Entry', 'Date', 'Item', 'Quantity'], rows: came.map(m => [m.ref, P.dmy(m.date), m.description, num(m.qty) + ' ' + m.unit]), none: 'Nothing has come yet. This device keeps the last 90 days.' }]);
      S.push(['Bills of the vendor', { heads: ['Bill', 'Date', 'Asked (\u20b9)', 'Passed (\u20b9)', 'Left to pay (\u20b9)', 'Due', 'State'], rows: bills.map(b => [b.billNo, P.dmy(b.billDate), b.total, b.passed, Q.owed(b), Q.paidUnnoted(b) ? '' : P.dmy(b.dueDate), (Q.paidUnnoted(b) ? 'Paid, details to add' : b.status) + (Q.noTaxInvoice(b) ? '. Tax invoice missing' : '')]), none: 'No bill yet.' }]);
      S.push(['Payments', { heads: ['Payment', 'Date', 'For', 'Amount (\u20b9)', 'TDS (\u20b9)', 'Bank reference'], rows: pays.map(p => [p.paymentId, P.dmy(p.date), p.kind, p.amount, p.tds, p.reference]), none: 'No payment is noted.' }]);
    } else if (x.table === 'Vendors') {
      const Y = B.adminBuy, Q = root.BALSONS_PURCHASE, orders = all('Purchase_Orders', 'vendorId', r.vendorId), bills = all('Vendor_Bills', 'vendorId', r.vendorId), good = orders.filter(o => Q.COUNTED.includes(o.status));
      figures = [['Status', r.status], ['Orders approved', num(good.length)], ['Ordered with GST', Y.rupees(Q.paiseSum(...good.map(o => Q.orderValue(o, Y.linesOf(o)))))], ['Left to pay', Y.rupees(Q.paiseSum(...bills.map(Q.owed)))]];
      S.push(['Vendor', pairs('Vendors', r, ['vendorId', 'name', 'contact', 'phone', 'email', 'address', 'gstin', 'size', 'udyam', 'agreement', 'payDays', 'goods', 'note'])]);
      S.push(['Orders', { heads: ['Order', 'Date', 'Total (\u20b9)', 'State'], rows: orders.sort((a, b) => String(b.orderId).localeCompare(String(a.orderId))).map(o => [o.orderId, P.dmy(o.date), Y.totalOf(o), Y.state(o)[1]]), none: 'No order yet.' }]);
      S.push(['Bills to pay', { heads: ['Bill', 'Order', 'Left to pay (\u20b9)', 'Due'], rows: bills.filter(b => Q.owed(b) > 0).map(b => [b.billNo, b.orderId, Q.payable(b), P.dmy(b.dueDate)]), none: 'Nothing is open.' }]);
    } else if (x.table === 'Vault') {
      const mine = live('Vault_Documents').filter(d => d.department === r.department), f = D.VAULTS[r.department].folders, due = C.watchList(live).filter(d => d.table === 'Vault_Documents' && d.rec.department === r.department).length;
      figures = [['Documents', num(mine.length)], ['Expired or due in 30 days', num(due)], ['Folders', num(Object.keys(f).length)], ['Who can open it', r.department === 'admin' ? 'Admin' : D.LABEL[r.department] + ' and Admin']];
      S.push(['Folders', { heads: ['Folder', 'Documents'], rows: Object.entries(f).map(([k, n]) => [n.slice(3).replace(/_/g, ' '), mine.filter(d => d.folder === k).length]) }]);
      S.push(['Latest documents', { heads: ['Number', 'Title', 'Category', 'Valid until'], rows: mine.sort((a, b) => String(b.createdAt || 'z').localeCompare(String(a.createdAt || 'z'))).slice(0, 20).map(d => [d.documentId, d.title, d.category, P.dmy(d.expiry)]), none: 'No document yet.' }]);
    } else {
      const f = D.TABLES[x.table].fields.filter(c => !c.secret && !c.private && c.type !== 'j').map(c => c.name);
      S.push(['Details', pairs(x.table, r, f)]);
    }
    const signs = x.id ? live('Sign_Offs').filter(s => s.reference === x.id) : [];
    if (signs.length) S.push(['Sign-offs', { heads: ['Number', 'Signer', 'Role', 'Time'], rows: signs.map(s => [s.signOffNo, s.signer, s.signerRole, when(s.signedAt)]) }]);
    return { figures: figures, sections: S };
  }
  const table = (heads, rows) => '<div class="bp-grid-wrap"><table class="bp-grid"><thead><tr>' + heads.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map((v, i) => '<td data-label="' + esc(heads[i]) + '">' + (v === '' || v === undefined || v === null ? '<span class="bp-muted">\u2014</span>' : esc(num(v))) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  const kv = list => '<dl class="ad-dl">' + list.map(p => '<dt>' + esc(p[0]) + '</dt><dd>' + (p[1] === '' || p[1] === undefined ? '<span class="bp-muted">Not set</span>' : esc(p[1])) + '</dd>').join('') + '</dl>';
  /** Records without a page of their own open the record that they belong to. */
  const PARENT = { Compliance: ['Employees', 'empId', 'empId'], Work_Orders: ['Contractors', 'contractorId', 'contractorId'], Loans: ['Tools', 'itemId', 'itemId'], Challan_Items: ['Challans', 'ref', 'ref'], Purchase_Order_Lines: ['Purchase_Orders', 'orderId', 'orderId'], Vendor_Bills: ['Purchase_Orders', 'orderId', 'orderId'], Vendor_Payments: ['Purchase_Orders', 'orderId', 'orderId'], Agency_Drafts: null };
  function open(tableName, recordId) {
    if (tableName === 'Expenses' || tableName === 'Wallets') { const r = R.list(tableName).find(q => q.recordId === recordId); if (r) root.location.href = 'expense.html#' + MORE[tableName][4] + ':' + (tableName === 'Wallets' ? r.walletId || '@' + recordId : recordId); return; }      // they have a page of their own
    let x = null;
    const up = PARENT[tableName], child = up && live(tableName).find(r => r.recordId === recordId);
    if (up) { const p = child && R.find(up[0], up[1], child[up[2]]); if (p) { tableName = up[0]; recordId = p.recordId; } }
    if (TYPES[tableName]) x = buildUnifiedDossierRecords().find(q => q.table === tableName && q.recordId === recordId);
    else { const r = R.list(tableName).find(q => q.recordId === recordId), m = MORE[tableName], t = r && D.TABLES[tableName]; if (r) x = { table: tableName, rec: r, id: r[t.key], title: r[m ? m[1] : tableName === 'Vault_Documents' ? 'title' : /^Material/.test(tableName) ? 'description' : t.key], type: m ? m[0] : tableName.replace(/_/g, ' ').replace(/s$/, ''), sub: '', state: ['ok', r.status], flags: [] }; }
    if (!x) { U.toast('That record is not on this device. Press Sync now and try again.'); return; }
    const d = details(x), link = (X.me().config.vaults || {})[x.table === 'Vault' ? x.rec.department : { Employees: 'hr', Contractors: 'hr', Tools: 'store', Purchase_Orders: 'purchase', Vendors: 'purchase' }[x.table] || 'gate'], files = x.id ? live('Vault_Documents').filter(f => f.reference === x.id || (x.table === 'Vault_Documents' && f.recordId === recordId)) : [], priv = ['Employees', 'Contractors'].includes(x.table), screen = TYPES[x.table] ? TYPES[x.table][2] : (MORE[x.table] || [])[4];
    U.openWindow((x.id ? x.id + ' ' : '') + x.title, '<div class="bp-row ad-dhead"><span class="bp-tag">' + esc(x.type) + '</span>' + tag(...x.state) + '</div><p class="bp-muted">' + esc(x.sub) + '</p>' + (x.flags.length ? '<div class="ad-alerts" role="note" aria-label="Alerts">' + x.flags.map(f => tag(...f)).join(' ') + '</div>' : '') +
      '<div class="bp-row ad-dbtn">' + '<button type="button" class="bp-btn" id="do-print">Print</button>' + (x.table === 'Employees' && x.id ? '<button type="button" class="bp-btn soft" id="do-card">ID card</button>' : '') + (x.table === 'Purchase_Orders' ? '<button type="button" class="bp-btn soft" id="do-order">See the order on paper</button>' : '') + (screen ? '<button type="button" class="bp-btn soft" id="do-screen">Open the ' + { hr: 'HR', gate: 'Main Gate', store: 'Store', challan: 'Challan', purchase: 'Purchase', vault: 'vault' }[screen] + ' screen</button>' : '') + (link ? '<a class="bp-btn soft" href="' + esc(link) + '" target="_blank" rel="noopener">Vault in Drive</a>' : '') + (x.table !== 'Vault' && x.rec.version ? '<button type="button" class="bp-btn soft" id="do-hist">History</button>' : '') + '</div>' +
      (d.figures.length ? '<div class="ad-tiles">' + d.figures.map(f => '<div class="ad-tile"><span>' + esc(f[0]) + '</span><strong>' + esc(f[1]) + '</strong></div>').join('') + '</div>' : '') +
      d.sections.map(([h, s]) => '<h3 class="bp-group">' + esc(h) + '</h3>' + (Array.isArray(s) ? kv(s) : s.rows.length ? table(s.heads, s.rows) : '<p class="bp-muted">' + esc(s.none || 'None') + '</p>')).join('') +
      (files.length ? '<h3 class="bp-group">Files in the vault</h3><ul class="bp-list">' + files.map(f => '<li class="bp-row"><span><b>' + esc(f.title) + '</b><br><span class="bp-muted">' + esc([f.category, f.expiry && 'valid until ' + P.dmy(f.expiry)].filter(Boolean).join(', ')) + '</span></span><button type="button" class="bp-btn soft" data-file="' + esc(f.recordId) + '">Open</button></li>').join('') + '</ul>' : '') +
      (priv ? '<h3 class="bp-group">Private details</h3><div id="do-priv"><p class="bp-muted">Contact, identity, bank and pay details are hidden. Opening them is written to the audit log.</p><button type="button" class="bp-btn soft" id="do-reveal">Open private details</button></div>' : ''), box => {
      $('do-print').onclick = () => P.show(P.sheet({ title: '360\u00b0 Dossier', sub: x.type + ' ' + x.id, reference: 'DOS-' + (x.id || 'NEW'), sections: [['Summary', [['Name', x.title], ['State', x.state[1]]].concat(d.figures.filter(f => f[0] !== 'Status'), [['Alerts', x.flags.map(f => f[1]).join('; ') || 'None']])]].concat(d.sections) }));
      if ($('do-card')) $('do-card').onclick = e => help.idCard(x.rec, e.currentTarget);
      if ($('do-order')) $('do-order').onclick = () => B.adminBuy.paper(x.rec);
      if ($('do-screen')) $('do-screen').onclick = () => { U.closeWindow(true); root.location.hash = screen; };
      if ($('do-hist')) $('do-hist').onclick = () => W.history(x.table, x.rec);
      box.querySelectorAll('[data-file]').forEach(b => { b.onclick = () => U.openFile(b, b.dataset.file); });
      if (priv) $('do-reveal').onclick = async () => {
        const b = $('do-reveal'); b.disabled = true;
        try { const f = (await X.call('reveal', { table: x.table, recordId: x.rec.recordId })).fields; if ($('do-priv')) $('do-priv').innerHTML = Object.keys(f).length ? kv(Object.keys(f).map(n => [D.field(x.table, n).heading, W.show(x.table, n, f[n])])) : '<p class="bp-muted">No private detail is recorded yet.</p>'; } catch (e) { U.toast(e.code === 'OFFLINE' ? 'Private details open only with internet.' : e.message); b.disabled = false; }
      };
    }, { wide: true });
  }
  /** Opens what a scanned code stands for. */
  function byCode(c) {
    const at = { worker: ['Employees', 'empId'], tool: ['Tools', 'itemId'], challan: ['Challans', 'ref'], pass: ['Tool_Passes', 'passId'], material: ['Material_Inward', 'ref'], order: ['Purchase_Orders', 'orderId'] }[c.type];
    const r = at && (R.find(at[0], at[1], c.id) || (c.type === 'material' && R.find('Material_Outward', 'ref', c.id)));
    if (!r) { U.toast('That record is not on this device. Press Sync now and try again.'); return; }
    open(c.type === 'material' && /^OUT/.test(c.id) ? 'Material_Outward' : at[0], r.recordId);
  }

  // ---------------------------------------------------------------- The list
  let help = {}, kind = 'all';
  function rows(list) { const s = $('do-state').value, t = $('do-find').value; return (list || buildUnifiedDossierRecords()).filter(x => (kind === 'all' || (kind === 'alerts' ? x.level > 0 : kind === 'tbd' ? x.tbd : x.table === kind)) && (!s || (s === 'warn' ? x.level > 0 : s === 'bad' ? x.level === 2 : x.level === 0)) && W.matches(t, x.text)); }
  function view(h) {
    help = h;
    return {
      open: el => {
        el.innerHTML = '<div class="bp-row ad-sync"><button type="button" class="bp-btn soft" id="do-refresh">Refresh</button><button type="button" class="bp-btn soft" id="do-csv">Export CSV</button><span class="bp-muted" data-synced></span></div><div class="ad-chips" id="do-chips" role="group" aria-label="Kind of record"></div><section class="bp-card"><div class="ad-filter"><div class="bp-field"><label for="do-find">Search</label><input id="do-find" type="search" autocomplete="off" placeholder="Number, name, vehicle or place"></div><div class="bp-field"><label for="do-state">State</label><select id="do-state"><option value="">All</option><option value="bad">Needs action</option><option value="warn">Any alert</option><option value="ok">No alert</option></select></div></div><div id="do-list"></div></section>';
        $('do-find').oninput = $('do-state').oninput = h.draw;
        $('do-chips').onclick = e => { const b = e.target.closest('button'); if (b) { kind = b.dataset.k; $('do-list').dataset.max = ''; h.draw(); } };
        $('do-refresh').onclick = async () => { U.toast(await R.sync() ? 'Up to date.' : 'Not finished: ' + R.status().error); };
        $('do-csv').onclick = () => W.csv('Dossier', [['Type', x => x.type], ['Number', x => x.id], ['Name', x => x.title], ['Details', x => x.sub], ['Status', x => x.state[1]], ['Alerts', x => x.flags.map(f => f[1]).join('; ')]], rows());
      },
      draw: () => {
        const list = buildUnifiedDossierRecords(), n = f => list.filter(f).length, chips = [['all', 'All', list.length]].concat(Object.entries(TYPES).map(([t, x]) => [t, x[1], n(q => q.table === t)]), [['alerts', 'Alerts', n(q => q.level > 0)], ['tbd', 'TBD', n(q => q.tbd)]]);
        $('do-chips').innerHTML = chips.map(c => '<button type="button" data-k="' + c[0] + '" aria-pressed="' + (kind === c[0]) + '">' + c[1] + ' <b>' + num(c[2]) + '</b></button>').join('');
        W.grid($('do-list'), { table: 'Tools', rows: rows(list), page: 50, empty: 'Nothing matches.', cols: [{ name: 'type', label: 'Type', html: x => '<span class="bp-tag">' + x.type + '</span>' }, { name: 'id', label: 'Number', html: x => '<span class="bp-num">' + esc(x.id || 'No number yet') + '</span>' }, { name: 'title', label: 'Name', html: x => '<b>' + esc(x.title) + '</b><br><span class="bp-muted">' + esc(x.sub) + '</span>' }, { name: 'state', label: 'Status', html: x => tag(...x.state) }, { name: 'flags', label: 'Alerts', html: x => x.flags.slice(0, 3).map(f => tag(...f)).join(' ') + (x.flags.length > 3 ? ' +' + (x.flags.length - 3) : '') }], actions: x => [['Open', () => open(x.table, x.recordId)]] });
      }
    };
  }
  B.dossier = { search: search, open: open, byCode: byCode, view: view, buildUnifiedDossierRecords: buildUnifiedDossierRecords };
})(self);
