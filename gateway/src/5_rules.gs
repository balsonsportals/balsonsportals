// ===========================================================================
// PART 5. Rules of each kind of record, and what one entry changes in another record
// ===========================================================================
/* check(c) runs before an entry is saved. It may refuse the entry, or fill fields that only the server may fill.
 * after(c) runs when the entry is saved. It changes the records that depend on it, for example the stock after an issue.
 * c = { operation, rec: the stored record (null for a new one), data, me, reason, code, at, codes, also } */
const RULES = {
  Employees: { check: checkEmployee_ }, Compliance: { check: checkCompliance_, after: afterCompliance_ },
  Material_Inward: { check: checkMaterial_, after: afterMaterial_ }, Material_Outward: { check: checkMaterial_ },
  Challans: { check: checkChallan_, after: afterChallan_ }, Challan_Items: { check: checkChallanItem_ },
  Vault_Documents: { check: checkDocument_ }, Rate_Table: { check: checkRate_ }, Settings: { check: checkSetting_, after: afterSetting_ }
};
/* name: [is the value right, what to say when it is not, the value at the start, the script setting that keeps it at hand] */
const SETTINGS = {
  idleMinutes: [function (v) { return /^\d+$/.test(v) && Number(v) >= 2 && Number(v) <= 120; }, 'The idle time must be 2 to 120 minutes.', 15, 'IDLE_MINUTES'],
  rentPercent: [function (v) { return /^\d+$/.test(v) && Number(v) >= 10 && Number(v) <= 200; }, 'The level for buying instead of renting must be 10 to 200 percent.', 70, 'RENT_PERCENT']
};
const CONTRACT_BLANK = ['basic', 'da', 'hra', 'conveyance', 'allowance', 'tds', 'bata', 'bank', 'account', 'ifsc', 'advance', 'otherCut'];

function refuse_(message, code) { throw fail_(code || 'NOT_ALLOWED', message); }
/** The record as it will be after the change. */
function next_(c) { return Object.assign({}, c.rec || {}, c.data); }
function live_(table, name, value) { return rows_(table).filter(function (r) { return r[name] === value && r.status !== 'Cancelled'; }); }
function known_(table, value, what) {
  const r = value ? live_(table, D.TABLES[table].key, value)[0] : null;
  if (!r) refuse_(what + (text_(value, 60) ? ' ' + text_(value, 60) + ' was not found.' : ' is missing.'), 'BAD_INPUT');
  return r;
}
function fixed_(c, names, message) { names.forEach(function (n) { if (c.rec && c.data[n] !== undefined && c.data[n] !== c.rec[n]) refuse_(message || D.field(c.table, n).heading + ' cannot be changed. Cancel this record and enter it again.'); }); }
function serverOnly_(c, names) { names.forEach(function (n) { if (c.data[n] !== undefined && c.data[n] !== '' && c.data[n] !== (c.rec || {})[n]) refuse_(D.field(c.table, n).heading + ' is filled by the system.', 'BAD_INPUT'); delete c.data[n]; }); }
function round_(n) { return Math.round(n * 1000) / 1000; }

/** An entry that was made offline can point to a record that was made just before it: '@' and the code of that record. */
function resolveLinks_(t, data, e) {
  freshHr_(data, e);
  t.fields.forEach(function (f) {
    const v = data[f.name];
    if (!f.link || typeof v !== 'string' || v[0] !== '@') return;
    const at = findRow_(f.link, 'recordId', v.slice(1)) || !f.or ? f.link : f.or, parent = findRow_(at, 'recordId', v.slice(1));
    if (!parent) throw fail_('WAIT', 'This entry waits for the record that it belongs to.');
    data[f.name] = parent[D.TABLES[at].key];
  });
}
/** Changes another record because of this entry. It is done once, also when the entry is finished after an interruption. */
function effect_(c, n, table, recordId, change) {
  const code = c.code + '~' + n, db = D.TABLES[table].db, rec = findRow_(table, 'recordId', recordId);
  if (!rec) return;
  if (db !== D.TABLES[c.table].db && c.codes[code] === undefined) { const at = column_(D.HISTORY(db), 'entryCode').indexOf(code); c.codes[code] = at === -1 ? 0 : at + 2; }      // the history of the other database
  let version = 0;
  if (c.codes[code]) version = c.codes[code] > 0 ? rowAt_(D.HISTORY(db), c.codes[code]).version : rec.version;
  else if (rec.entryCode === code) { history_(table, rec, { note: 'completed after an interruption' }, 'update', code, c.me, '', c.at); c.codes[code] = -1; version = rec.version; }
  else {
    const data = change(rec), changes = {};
    Object.keys(data).forEach(function (k) { if (rec[k] !== data[k]) { changes[k] = [rec[k], data[k]]; rec[k] = data[k]; } });
    if (!Object.keys(changes).length) return;
    store_(table, rec, changes, 'update', code, c.me, 'Because of ' + c.key, c.at);
    c.codes[code] = -1; version = rec.version;
  }
  c.also.push({ table: table, recordId: recordId, from: version - 1, version: version, record: rec });
}
/** The record that effect number n of an earlier entry had changed. */
function effectOf_(db, code, n) { return findRow_(D.HISTORY(db), 'entryCode', code + '~' + n); }

// ---- HR
function checkEmployee_(c) {
  const e = next_(c);
  if (c.rec && c.rec.erasedAt) refuse_('The details of ' + c.rec.empId + ' were erased on request. Register the person again for new work.');
  if (c.operation !== 'create' && (c.operation === 'cancel' || (c.data.status === 'Exited' && c.rec.status !== 'Exited'))) {
    const n = openTools_()[c.rec.empId] || 0, tools = n + (n === 1 ? ' tool' : ' tools');
    if (n && !(c.operation === 'update' && c.me.seat === 'admin' && text_(c.reason, 500).length >= 3)) refuse_('Hold Exit: ' + c.rec.name + ' still has ' + tools + ' on loan from Store.' + (c.operation === 'update' ? ' Only Admin can allow an exception, with a reason.' : ''), 'HOLD_EXIT');
    if (n) audit_(c.me, 'EXIT_EXCEPTION', c.rec.empId, tools + ' on loan. Reason: ' + text_(c.reason, 300), c.code);
  }
  if (c.operation === 'cancel') return;
  if (c.data.status === 'Exited' && !e.exitDate) c.data.exitDate = C.todayIndia();
  if ((c.data.joinDate || c.data.dob) && e.joinDate && e.dob && e.joinDate < Y.addDays(e.dob, 14 * 365)) refuse_('With this date of birth the worker was younger than 14 on the join date. Check both dates.', 'BAD_INPUT');
  workerExtras_(c);
  fixed_(c, ['category'], 'The category cannot be changed, because the ID depends on it. Mark this record as Exited and register the worker again.');
  if (e.category === 'Contract') {
    CONTRACT_BLANK.forEach(function (n) { if (c.data[n] !== undefined && c.data[n] !== '') refuse_('A contract worker is paid by the contractor. Leave ' + D.field('Employees', n).heading + ' empty.', 'BAD_INPUT'); });
    if (c.operation === 'create' || c.data.contractorId !== undefined || c.data.workOrderId !== undefined) {
      if (!e.contractorId) refuse_('Choose the contractor of this worker.', 'BAD_INPUT');
      const con = known_('Contractors', e.contractorId, 'Contractor');
      if (con.status === 'Ended') refuse_(con.agency + ' is marked as ended. New workers cannot be added.');
      if (e.workOrderId && known_('Work_Orders', e.workOrderId, 'Work order').contractorId !== e.contractorId) refuse_('That work order belongs to another contractor.', 'BAD_INPUT');
    }
  } else if (c.data.contractorId || c.data.workOrderId) refuse_('Only a contract worker has a contractor and a work order.', 'BAD_INPUT');
  if (c.data.aadhaar) {
    const same = live_('Employees', 'aadhaar', c.data.aadhaar).filter(function (x) { return x.status !== 'Exited' && x.recordId !== (c.rec || {}).recordId; })[0];
    if (same) refuse_('This Aadhaar number is already registered for ' + same.empId + '.', 'IN_USE');
  }
}
function checkCompliance_(c) {
  if (c.operation === 'cancel') return;
  fixed_(c, ['empId', 'type']);
  if (c.operation !== 'create') return;
  known_('Employees', c.data.empId, 'Worker');
  if (c.data.type !== 'Trade' && live_('Compliance', 'empId', c.data.empId).some(function (x) { return x.type === c.data.type; })) refuse_(c.data.empId + ' already has a ' + c.data.type + ' record. Change that one, so that its history stays together.', 'IN_USE');
}

/** The Gate stops a worker whose police, medical or safety paper is not valid any more. It gets the day only. */
function afterCompliance_(c) {
  const w = findRow_('Employees', 'empId', c.rec.empId);
  if (w) effect_(c, 0, 'Employees', w.recordId, function () { return { papersUntil: C.papersUntil(live_('Compliance', 'empId', w.empId)) }; });
}
/** The same day for every worker at once, after an update of the script or an import. */
function allPapers_(code, me) {
  const by = {};
  rows_('Compliance').forEach(function (c) { if (c.status !== 'Cancelled') (by[c.empId] = by[c.empId] || []).push(c); });
  const list = rows_('Employees').map(function (e) { return { rec: e, data: { papersUntil: C.papersUntil(by[e.empId] || []) } }; }).filter(function (x) { return x.rec.status !== 'Cancelled' && x.rec.papersUntil !== x.data.papersUntil; });
  return storeMany_('Employees', list, code, me, 'Day until which the papers are valid').length;
}

// ---- Main Gate
function checkMaterial_(c) {
  if (c.rec) {
    const what = ['qty', 'unit', 'itemCode', 'description', 'challan', 'lineId', 'passId', 'orderId', 'orderLineId', 'noOrder'], touched = c.operation === 'cancel' || what.some(function (n) { return c.data[n] !== undefined && c.data[n] !== c.rec[n]; });
    if (touched && live_('Gate_Acceptance', 'gateRef', c.rec.ref).length) refuse_('Store has already decided about ' + c.rec.ref + '. Store must cancel that decision first.');
    if (c.table === 'Material_Outward' && c.rec.challan && touched) refuse_(c.rec.ref + ' stands on challan ' + c.rec.challan + '. Cancel that challan first.');
    if (c.operation === 'cancel') return;
    if (c.rec.passId) fixed_(c, what, c.rec.ref + ' belongs to tool pass ' + c.rec.passId + '. Cancel this entry and enter it again.');
    if (c.rec.orderLineId || c.data.orderLineId) fixed_(c, what, c.rec.ref + (c.rec.orderId ? ' belongs to order ' + c.rec.orderId : ' came without an order') + '. Cancel this entry and enter it again.');
    if (c.rec.challan) fixed_(c, what, c.rec.ref + ' belongs to challan ' + c.rec.challan + '. Cancel this entry and enter it again.');
    else if (c.data.challan) refuse_('A challan is linked when the entry is made. Cancel this entry and enter it again.');
  }
  const m = next_(c);
  if (c.data.gross !== undefined || c.data.tare !== undefined) c.data.net = typeof m.gross === 'number' && typeof m.tare === 'number' && m.gross >= m.tare ? round_(m.gross - m.tare) : '';
  if (c.operation !== 'create') return;
  if (c.table === 'Material_Outward') {
    if (c.data.challan) refuse_('Only an inward entry can return material of a challan.', 'BAD_INPUT');
    if (c.data.passId) {
      const p = passAtGate_(c.data.passId), tool = known_('Tools', p.itemId, 'Item');
      if (live_('Material_Outward', 'passId', p.passId).length) refuse_(p.passId + ' already stands on ' + live_('Material_Outward', 'passId', p.passId)[0].ref + '.', 'IN_USE');
      Object.assign(c.data, { itemCode: p.itemId, description: tool.name, qty: p.qty, unit: tool.uom });      // what Store has written on the pass
    }
    return;
  }
  if (c.data.lineId && !c.data.challan) refuse_('Choose the challan of this line.', 'BAD_INPUT');
  if (c.data.challan) c.data.lineId = challanLine_(c.data).lineId;
  orderEntry_(c);
}
/** A tool pass that waits at the Gate. It leaves once, on one challan. */
function passAtGate_(passId) {
  const p = known_('Tool_Passes', passId, 'Tool pass');
  if (p.status !== 'At gate') refuse_(p.passId + ' is ' + p.status.toLowerCase() + (p.challanNo ? ' on ' + p.challanNo : '') + '. A pass is used for one challan.');
  return p;
}
/** The line of the challan that this material belongs to: the one that was chosen, or the one that fits. */
function challanLine_(m) {
  const ch = known_('Challans', m.challan, 'Challan');
  if (ch.type !== 'Returnable') refuse_(ch.ref + ' is not returnable.', 'BAD_INPUT');
  if (ch.status !== 'Open' && ch.status !== 'Partially Returned') refuse_(ch.ref + ' is ' + ch.status.toLowerCase() + '. Nothing is pending on it.');
  if (m.lineId) {
    const own = live_('Challan_Items', 'lineId', m.lineId)[0];
    if (!own || own.ref !== ch.ref) refuse_('That line is not on ' + ch.ref + '.', 'BAD_INPUT');
    if (own.unit !== m.unit) refuse_('This line of ' + ch.ref + ' is counted in ' + own.unit + '.', 'BAD_INPUT');
    if (C.pending(own) < m.qty) refuse_('Only ' + C.pending(own) + ' ' + own.unit + ' of this item is pending on ' + ch.ref + '.', 'BAD_INPUT');
    Object.assign(m, { description: own.description, itemCode: own.itemCode });
    return own;
  }
  const norm = function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
  const fits = live_('Challan_Items', 'ref', ch.ref).filter(function (l) { return l.unit === m.unit && (m.itemCode && l.itemCode ? l.itemCode === m.itemCode : norm(l.description) === norm(m.description)); });
  if (!fits.length) refuse_('This item is not on ' + ch.ref + ', or its unit is different.', 'BAD_INPUT');
  const line = fits.filter(function (l) { return C.pending(l) >= m.qty; })[0];
  if (!line) refuse_('Only ' + Math.max.apply(null, fits.map(C.pending)) + ' ' + m.unit + ' of this item is pending on ' + ch.ref + '.', 'BAD_INPUT');
  return line;
}
function afterMaterial_(c) {
  if (!c.rec.challan) return;
  const sign = c.operation === 'cancel' ? -1 : 1;
  if (c.operation === 'update') return;
  const before = c.operation === 'cancel' ? effectOf_('gate', c.rec.recordId, 0) : null;
  const started = effectOf_('gate', c.code, 0) || findRow_('Challan_Items', 'entryCode', c.code + '~0');
  const line = started || (c.operation === 'cancel' ? before : challanLine_(c.rec));
  if (!line) return;
  const lineId = line.recordId;
  effect_(c, 0, 'Challan_Items', lineId, function (l) { return { receivedBack: Math.max(0, round_((l.receivedBack || 0) + sign * c.rec.qty)) }; });
  const ch = findRow_('Challans', 'ref', c.rec.challan), lines = live_('Challan_Items', 'ref', c.rec.challan);
  const none = lines.every(function (l) { return !l.receivedBack; }), all = lines.every(function (l) { return C.pending(l) <= 0; });
  effect_(c, 1, 'Challans', ch.recordId, function (x) { return x.status === 'Closed' ? {} : { status: all ? 'Returned' : none ? 'Open' : 'Partially Returned' }; });
  followPass_(c, 2, ch.passId, function (p) { return all && p.status === 'Out' ? { status: 'Returned', returned: now_() } : !all && p.status === 'Returned' ? { status: 'Out', returned: '' } : null; });
}
function checkChallan_(c) {
  if (c.operation === 'create') {
    if (c.data.status && c.data.status !== 'Open') refuse_('A new challan starts as Open.', 'BAD_INPUT');
    if (!c.data.type) refuse_('Choose Returnable or Non-Returnable.', 'BAD_INPUT');
    if (c.data.type === 'Returnable' && !c.data.expectedBack) refuse_('Enter the expected return date.', 'BAD_INPUT');
    if (c.data.passId) {
      const p = passAtGate_(c.data.passId), tool = known_('Tools', p.itemId, 'Item');
      if (c.data.type !== 'Returnable') refuse_('A tool pass needs a returnable challan.', 'BAD_INPUT');
      if (C.certState(tool) === 'expired') refuse_(C.lockedWhy(Object.assign({}, tool, { status: 'Active', qty: 1 })));
    }
    if (c.data.outwardRef) {
      const o = known_('Material_Outward', c.data.outwardRef, 'Outward entry');
      if (o.challan) refuse_(o.ref + ' already stands on challan ' + o.challan + '.', 'IN_USE');
      if ((o.passId || '') !== (c.data.passId || '')) refuse_(o.passId ? o.ref + ' belongs to tool pass ' + o.passId + '. Choose that pass on the challan.' : o.ref + ' has no tool pass.', 'BAD_INPUT');
    }
    return;
  }
  const lines = live_('Challan_Items', 'ref', c.rec.ref);
  if (c.operation === 'cancel') { if (lines.some(function (l) { return l.receivedBack > 0; })) refuse_('Material was already received back on ' + c.rec.ref + '. Close it with a reason instead.'); return; }
  if (c.rec.status === 'Closed') refuse_(c.rec.ref + ' is closed and cannot be changed.');
  fixed_(c, ['date', 'type', 'passId', 'outwardRef']);
  if (c.data.status === undefined || c.data.status === c.rec.status) return;
  if (c.data.status !== 'Closed') refuse_('The status follows the material that comes back. You can only close the challan.', 'BAD_INPUT');
  const open = c.rec.type === 'Returnable' ? lines.filter(function (l) { return C.pending(l) > 0; }) : [];
  if (open.length && text_(c.reason, 500).length < 3) refuse_(C.many(open.length, 'line') + ' of ' + c.rec.ref + (open.length === 1 ? ' is' : ' are') + ' still pending: ' + open.map(function (l) { return l.description + ' ' + C.pending(l) + ' ' + l.unit; }).join(', ') + '. Give a reason to close it anyway.', 'PENDING');
  if (open.length) audit_(c.me, 'CHALLAN_CLOSED_PENDING', c.rec.ref, C.many(open.length, 'line') + ' pending. Reason: ' + text_(c.reason, 300), c.code);
}
/** A tool pass follows its challan: out with it, back with it. */
function followPass_(c, n, passId, change) {
  const p = passId ? findRow_('Tool_Passes', 'passId', passId) : null;
  if (p) effect_(c, n, 'Tool_Passes', p.recordId, function (x) { return change(x) || {}; });
}
function afterChallan_(c) {
  if (c.operation === 'create') followPass_(c, 0, c.rec.passId, function (p) { return p.status === 'At gate' ? { status: 'Out', challanNo: c.rec.ref } : null; });
  if (c.operation === 'cancel') followPass_(c, 0, c.rec.passId, function (p) { return p.status === 'Out' && p.challanNo === c.rec.ref ? { status: 'At gate', challanNo: '' } : null; });
  const o = c.rec.outwardRef && c.operation !== 'update' ? findRow_('Material_Outward', 'ref', c.rec.outwardRef) : null;      // the entry and its challan name each other
  if (o) effect_(c, 1, 'Material_Outward', o.recordId, function (x) { return c.operation === 'create' ? { challan: c.rec.ref } : x.challan === c.rec.ref ? { challan: '' } : {}; });
}
function checkChallanItem_(c) {
  serverOnly_(c, ['receivedBack', 'line']);
  fixed_(c, ['ref']);
  const ch = known_('Challans', (c.rec || c.data).ref, 'Challan'), lines = live_('Challan_Items', 'ref', ch.ref);
  if (ch.status === 'Closed' || ch.status === 'Returned') refuse_(ch.ref + ' is ' + ch.status.toLowerCase() + '. Its items cannot be changed.');
  if (c.operation === 'create') {
    if (lines.length >= 12) refuse_('Challan v4 has 12 lines. Use a second challan for more items.');
    c.data.line = lines.reduce(function (n, l) { return Math.max(n, l.line || 0); }, 0) + 1; c.data.receivedBack = 0;
    if (!c.data.unit) refuse_('Choose the unit.', 'BAD_INPUT');
  }
  if (ch.passId && c.operation !== 'cancel') {
    const d = next_(c), p = findRow_('Tool_Passes', 'passId', ch.passId), more = p && d.itemCode === p.itemId ? lines.reduce(function (n, l) { return n + (l.itemCode === p.itemId && l.recordId !== (c.rec || {}).recordId ? l.qty : 0); }, d.qty) : 0;
    if (more > 0 && more > p.qty) refuse_('Store released only ' + p.qty + ' of ' + p.itemId + ' with ' + p.passId + '. Ask Store for another pass.', 'BAD_INPUT');
  }
  if (c.operation !== 'create' && c.rec.receivedBack > 0 && (c.operation === 'cancel' || (c.data.qty !== undefined && c.data.qty < c.rec.receivedBack) || (c.data.unit !== undefined && c.data.unit !== c.rec.unit))) refuse_(c.rec.receivedBack + ' ' + c.rec.unit + ' of this line was already received back.');
}

// ---- Admin
function checkDocument_(c) {
  if (c.operation === 'create') refuse_('Add a document with its file or its Drive link.', 'BAD_INPUT');
  serverOnly_(c, ['fileName', 'fileType', 'fileSize', 'fingerprint']);
  if (c.rec.department === 'expense') { if (c.data.reference !== undefined) fixed_(c, ['reference'], 'A file stays with its expense. Cancel it and add it to the other one.'); if (c.operation === 'cancel') billFree_(c.rec); }
  fixed_(c, ['department'], 'A document stays in the vault of its department. Add it again in the other vault.');
  if (c.data.folder && !Object.prototype.hasOwnProperty.call(D.VAULTS[c.rec.department].folders, c.data.folder)) refuse_('Choose a folder of this vault.', 'BAD_INPUT');
}
function checkRate_(c) {
  if (c.operation === 'cancel') return;
  const r = next_(c);
  if (c.rec && c.rec.status === 'Confirmed') fixed_(c, ['name', 'value', 'startDate', 'source', 'confirmedBy', 'status'], 'A confirmed rate is not edited, because past months use it. Add a new rate with its own start date, or cancel this one with a reason.');
  if (r.status !== 'Confirmed') return;
  if (!r.source || !r.confirmedBy) refuse_('A confirmed rate needs its source and the name of the person who confirmed it.', 'BAD_INPUT');
  if (live_('Rate_Table', 'name', r.name).some(function (x) { return x.status === 'Confirmed' && x.startDate === r.startDate && x.recordId !== (c.rec || {}).recordId; })) refuse_('A confirmed rate "' + r.name + '" with this start date exists already.', 'IN_USE');
}
function checkSetting_(c) {
  const s = next_(c), rule = Object.prototype.hasOwnProperty.call(SETTINGS, s.name) ? SETTINGS[s.name] : null;
  if (!rule) refuse_('This setting is not known.', 'BAD_INPUT');
  if (!rule[0](String(s.value))) refuse_(rule[1], 'BAD_INPUT');
}
function afterSetting_(c) { setProp_(SETTINGS[c.rec.name][3], c.rec.value); }
function setting_(name) {
  const x = SETTINGS[name];
  if (!prop_(x[3])) { const r = rows_('Settings').filter(function (y) { return y.name === name; })[0]; const v = String(r ? r.value : x[2]); if (HELD_ || REVS_) setProp_(x[3], v); else props_()[x[3]] = v; }      // kept by a request that holds the lock, so that the others need not open the database
  return x[0](prop_(x[3])) ? Number(prop_(x[3])) : x[2];
}
function idleMinutes_() { return setting_('idleMinutes'); }

/** Admin approves or returns what HR or Purchase has submitted, or opens a locked month again. b.decision: approve, return or reopen. */
const DECISIONS = {
  Pay_Runs: { from: 'Submitted', who: 'HR', action: 'PAYROLL_LOCKED', reopen: function (r, me, why) { return { status: 'Returned', approvedBy: '', lockedAt: '', comment: why }; }, approve: function (r, me) { return { status: 'Approved', approvedBy: me.operator, lockedAt: now_() }; }, back: function (r, me, why) { return { status: 'Returned', comment: why }; } },
  Contract_Bills: { from: 'Checked', who: 'HR', action: 'BILL_APPROVED', approve: function () { return { status: 'Approved' }; }, back: function (r, me, why) { return { status: 'Returned', note: why }; } },
  Purchase_Orders: { from: 'With Admin', who: 'Purchase', action: 'ORDER_APPROVED', approve: function (r, me, why) { return { status: r.after ? 'Received' : 'Approved', approvedBy: me.operator, approvedAt: now_(), comment: why }; }, back: function (r, me, why) { return { status: 'Returned', comment: why }; } }
};
function decide_(b, me) {
  const rule = Object.prototype.hasOwnProperty.call(DECISIONS, b.table) ? DECISIONS[b.table] : null, code = String(b.code || ''), why = text_(b.comment, 500);
  if (!rule || !/^[\w-]{16,60}$/.test(code) || ['approve', 'return', 'reopen'].indexOf(b.decision) === -1 || (b.decision === 'reopen' && !rule.reopen)) throw fail_('BAD_INPUT', 'The decision could not be read.');
  const rec = findRow_(b.table, 'recordId', String(b.recordId || '')), t = D.TABLES[b.table];
  if (!rec) throw fail_('NOT_FOUND', 'That record was not found.');
  const answer = function () { return { key: rec[t.key], record: view_(b.table, rec, me.seat, readable_(b.table, me.seat)) }; };
  const bill = b.table === 'Contract_Bills' && b.decision === 'approve', from = b.decision === 'reopen' ? 'Approved' : rule.from, after = b.table === 'Purchase_Orders' && b.decision === 'approve' && !!rec.after;
  if (rec.entryCode === code) { if (bill) recoverAdvances_(rec, code, me); if (after) afterApproved_(rec, code, me); return answer(); }
  if (rec.status !== from) refuse_(rec[t.key] + ' is ' + rec.status + '. Only a record with the status ' + from + ' can be decided.');
  if (Number(b.version) !== rec.version) throw fail_('CLASH', rule.who + ' has changed this record in the meantime. Look at it again before you decide.');
  if (b.decision !== 'approve' && why.length < 3) throw fail_('BAD_INPUT', 'Write what ' + rule.who + ' has to correct.');
  if (b.decision === 'reopen') reopenRun_(rec);
  if (after) seenByAdmin_(rec, why);
  if (bill) {
    if ((rec.recovery || 0) > recoverable_(rec.contractorId, rec.billId) + 0.001) refuse_('The open advances are smaller now than the recovery on this bill. Return it to HR.');
    const wo = findRow_('Work_Orders', 'workOrderId', rec.workOrderId);
    const used = live_('Contract_Bills', 'workOrderId', rec.workOrderId).filter(function (x) { return ['Approved', 'Part paid', 'Paid'].indexOf(x.status) !== -1; }).reduce(function (n, x) { return n + (x.amount || 0); }, 0);
    if (wo && typeof wo.value === 'number' && used + (rec.amount || 0) > wo.value && why.length < 3) throw fail_('OVER_VALUE', 'This bill takes the work order above its value. Give a reason to approve the extra amount.');
  }
  applyChange_(b.table, rec, b.decision === 'approve' ? rule.approve(rec, me, why) : b.decision === 'reopen' ? rule.reopen(rec, me, why) : rule.back(rec, me, why), code, me, why, '');
  audit_(me, b.decision === 'approve' ? rule.action : b.decision === 'reopen' ? 'PAYROLL_REOPENED' : 'RETURNED_TO_' + rule.who.toUpperCase(), rec[t.key], why, code);
  if (bill) recoverAdvances_(rec, code, me);
  if (after) afterApproved_(rec, code, me);
  return answer();
}
