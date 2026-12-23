/* BALSONS v2027 HR Portal: the menu, the search and the start of the page. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, S = B.shell, H = B.hr, live = S.live;
  const openWorker = e => { S.run({ Monthly: 'monthly', Daily: 'daily', Contract: 'contract:workers' }[e.category]); setTimeout(() => (H.isHr() ? H.edit(e) : H.documents(e)), 80); };
  S.start({
    portal: 'hr',
    menu: [['Dashboard', 'home'], ['Registrations', 'registrations', 'hr'], ['Workforce', [['Monthly Basis', 'monthly'], ['Daily Wages Basis', 'daily'], ['Contract Employees', 'contract']]], ['Attendance', 'attendance'], ['Payroll', 'payroll', 'hr'], ['Leave and records', [['Leaves', 'leaves', 'hr'], ['Certificates', 'certificates'], ['Site transfers', 'transfers'], ['Open vacancies', 'vacancies']]],
      ['Tools', [['Scan a QR code', () => U.scan()], ['Camera to Vault', () => U.camera()], ['Document vault', () => U.vault()], ['Sign-Off Pad', () => U.sign()], ['Links and waiting entries', () => U.links()], ['Backup, import and clear', 'data', 'hr'], ['Admin Portal', 'index.html', 'admin'], ['Device check', 'check.html']]], ['Manual & Help/FAQ', 'help']],
    quick: [['Home', 'home', 'home'], ['Staff', 'monthly', 'person'], ['Muster', 'attendance', 'calendar'], ['Payroll', 'payroll', 'money'], ['Contract', 'contract', 'tools']],
    find: { text: 'Search worker, contractor, slip', run: t => {
      const has = (...v) => W.matches(t, ...v);
      return live('Employees').filter(e => has(e.empId, e.name, e.trade)).map(e => ({ title: e.name, text: e.empId + ', ' + (e.trade || e.category) + ', ' + e.status, open: () => openWorker(e) })).concat(
        live('Contractors').filter(c => has(c.contractorId, c.agency)).map(c => ({ title: c.agency, text: c.contractorId + ', contractor', open: () => S.run('contract:contractors') })),
        live('Work_Orders').filter(o => has(o.workOrderId, o.number, o.scope)).map(o => ({ title: o.number, text: o.workOrderId + ', ' + H.agency(o.contractorId), open: () => S.run('contract:orders') })),
        live('Contract_Bills').filter(b => has(b.billId)).map(b => ({ title: b.billId, text: 'Bill of ' + H.agency(b.contractorId) + ', ' + b.status, open: () => S.run('contract:bills:' + b.billId) })),
        live('Pay_Lines').filter(l => l.slipNo && has(l.slipNo)).map(l => ({ title: l.slipNo, text: 'Slip of ' + H.nameOf(l.empId), open: () => { const p = l.payRunId.split('|'); S.run('payroll:' + p[1] + ':' + p[0]); } })),
        live('Registrations').filter(r => H.isHr() && has(r.regId, (r.personal || {}).name)).map(r => ({ title: (r.personal || {}).name, text: r.regId + ', registration, ' + r.status, open: () => S.run('registrations') })));
    } },
    scan: c => { if (c.type !== 'worker') { U.toast('This is not a worker card.'); return; } const e = H.employee(c.id); if (e) openWorker(e); else U.toast('This worker is not in the HR list on this device.'); },
    everyDraw: () => S.badge('registrations', live('Registrations').filter(r => r.status === 'New').length)
  });
})(self);
