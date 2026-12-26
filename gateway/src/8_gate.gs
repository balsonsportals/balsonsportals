// ===========================================================================
// PART 8. The Main Gate: who is inside, agencies for HR, saved parties, a past day and the backup
// ===========================================================================
/* The rules for material and challans stand in part 5, because Store and Admin use them as well. */
Object.assign(RULES, {
  Visitors: { check: checkVisitor_ }, Vehicles: { check: checkVehicle_ }, Worker_Movements: { check: checkMovement_, after: afterMovement_ },
  Agency_Drafts: { check: checkAgency_ }, Parties: { check: checkParty_ }
});
const GATE_TABLES = ['Material_Inward', 'Material_Outward', 'Challans', 'Challan_Items', 'Visitors', 'Vehicles', 'Worker_Movements', 'Agency_Drafts', 'Parties'];

function indiaDay_(t) { return t ? new Date(Date.parse(t) + 19800000).toISOString().slice(0, 10) : ''; }
/** In and out of a person or a vehicle. The status follows the time. One that was never marked out is closed on a later day without a time, so that no wrong time is written. */
function checkStay_(c, what) {
  if (c.operation === 'cancel') return;
  const made = C.clean({ type: 't' }, c.at) || now_();
  if (c.operation === 'create') {
    if (c.data.status && c.data.status !== 'Inside') refuse_('A new entry starts as Inside.', 'BAD_INPUT');
    if (Date.parse(c.data.timeIn) > Date.now() + 600000) refuse_('The time in cannot be in the future.', 'BAD_INPUT');
    if (c.data.timeOut) c.data.status = 'Left';
  } else {
    if (c.data.status === 'Inside' && c.rec.status === 'Left') refuse_(what + ' was marked out already. Make a new entry.');
    if (c.data.timeOut && c.rec.status === 'Inside') c.data.status = 'Left';
    if (c.data.status === 'Left' && c.rec.status === 'Inside' && !c.data.timeOut && indiaDay_(c.rec.timeIn) === indiaDay_(made)) c.data.timeOut = made;
  }
  const x = next_(c);
  if (x.timeOut && Date.parse(x.timeOut) > Date.now() + 600000) refuse_('The time out cannot be in the future.', 'BAD_INPUT');
  if (x.timeOut && Date.parse(x.timeOut) < Date.parse(x.timeIn)) refuse_('The time out is before the time in.', 'BAD_INPUT');
}
function checkVisitor_(c) { checkStay_(c, 'The visitor'); }
function checkVehicle_(c) {
  checkStay_(c, 'The vehicle');
  if (c.operation !== 'create' || c.data.status === 'Left') return;
  const same = live_('Vehicles', 'vehicle', c.data.vehicle).filter(function (v) { return v.status === 'Inside'; })[0];
  if (same) refuse_(c.data.vehicle + ' is inside already since ' + same.vehicleEntryId + '. Mark it out first.', 'IN_USE');
}

/** The Gate sees only name, ID, department and status of a worker, and the day until which the papers are valid. The reasons to stop a worker are worked out here once more, and kept with the entry. */
function checkMovement_(c) {
  checkStay_(c, 'The worker');
  if (c.operation === 'cancel') return;
  delete c.data.warning;
  if (c.operation !== 'create') { fixed_(c, ['empId']); return; }
  const w = known_('Employees', c.data.empId, 'Worker');
  const inside = rowsWhere_('Worker_Movements', 'status', function (v) { return v === 'Inside'; }), same = inside.filter(function (m) { return m.empId === w.empId; })[0];
  if (same && c.data.status !== 'Left') refuse_(w.name + ' is inside already since ' + same.movementId + '. Check the worker out first.', 'IN_USE');
  const con = w.contractorId ? findRow_('Contractors', 'contractorId', w.contractorId) : null, mates = {};
  if (con) rows_('Employees').forEach(function (e) { if (e.contractorId === con.contractorId) mates[e.empId] = true; });
  c.data.warning = C.entryWarnings(w, con, con ? live_('Work_Orders', 'contractorId', con.contractorId) : [], inside.filter(function (m) { return mates[m.empId]; }).length).join(' ').slice(0, 300);
}
function afterMovement_(c) {
  if (c.operation === 'create' && c.rec.warning) audit_(c.me, 'LET_IN_WITH_WARNING', c.rec.empId, c.rec.warning + (c.rec.note ? ' Reason: ' + c.rec.note : ''), c.code);
}

/** An agency that the Gate reports. HR makes the contractor from it, so there is one record for both. */
function checkAgency_(c) {
  const x = next_(c);
  if (c.rec && c.rec.status === 'Completed') refuse_('HR has completed ' + c.rec.agency + '. Ask HR to change the contractor record.');
  if (c.operation === 'cancel') return;
  if (c.data.status !== undefined && c.data.status !== 'Sent to HR') refuse_('HR completes this record.', 'BAD_INPUT');
  if (typeof x.headcountLimit === 'number' && x.headcountLimit % 1) refuse_('The headcount limit is a whole number.', 'BAD_INPUT');
  const same = function (n) { return String(n || '').toLowerCase().replace(/\s+/g, ' ').trim() === String(x.agency).toLowerCase().replace(/\s+/g, ' ').trim(); };
  if (c.operation === 'create' || c.data.agency !== undefined) {
    const con = rows_('Contractors').filter(function (k) { return k.status !== 'Cancelled' && same(k.agency); })[0];
    if (con) refuse_(con.agency + ' is in the contractor list already as ' + con.contractorId + '.', 'IN_USE');
    if (live_('Agency_Drafts', 'status', 'Sent to HR').some(function (d) { return same(d.agency) && d.recordId !== (c.rec || {}).recordId; })) refuse_(x.agency + ' was sent to HR already.', 'IN_USE');
  }
}
function checkParty_(c) {
  if (c.operation === 'cancel') return;
  const x = next_(c), name = String(x.name).toLowerCase();
  if (live_('Parties', 'status', 'Active').some(function (p) { return p.name.toLowerCase() === name && p.recordId !== (c.rec || {}).recordId; })) refuse_(x.name + ' is saved already. Change that one.', 'IN_USE');
}

/** Everything of one past day for the daily report. The devices keep only the open and the newer records. */
function gateDay_(b, me) {
  if (me.seat !== 'gate' && me.seat !== 'admin') throw fail_('NOT_ALLOWED', 'Your seat cannot open the Gate report.');
  const day = C.clean({ type: 'd' }, b.date), out = {};
  if (!day || C.problem({ type: 'd', heading: 'The day' }, day) || day > C.todayIndia()) throw fail_('BAD_INPUT', 'Choose a day that is not in the future.');
  const shown = function (table, list) { const names = readable_(table, me.seat); return list.map(function (r) { return view_(table, r, me.seat, names); }); };
  const on = function (t, name, same) { return shown(t, rowsWhere_(t, name, same).filter(function (r) { return r.status !== 'Cancelled'; })); };
  ['Material_Inward', 'Material_Outward'].forEach(function (t) { out[t] = on(t, 'date', function (v) { return v === day; }); });
  ['Vehicles', 'Visitors'].forEach(function (t) { out[t] = on(t, 'timeIn', function (v) { return indiaDay_(v) === day; }); });
  return { day: out };
}
/** One file with every record of the Gate, for the computer of the Gate. */
function gateExport_(b, me) {
  if (me.mode !== D.MODES.gate[0]) throw fail_('NOT_ALLOWED', 'This is not available in ' + me.mode + ' mode.');
  const out = {};
  GATE_TABLES.forEach(function (t) { const names = D.columns(t).map(function (c) { return c.name; }); out[t] = rows_(t).map(function (r) { const x = {}; names.forEach(function (n) { if (r[n] !== '') x[n] = r[n]; }); return x; }); });
  audit_(me, 'EXPORT', 'Gate backup', GATE_TABLES.length + ' tables');
  return { file: { system: 'BALSONS v2027', kind: 'Gate backup', environment: ENVIRONMENT, savedAt: now_(), tables: out } };
}
