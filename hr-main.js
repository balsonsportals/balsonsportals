/* BALSONS v2027 HR Portal: the menu, the search and the start of the page. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, S = B.shell, H = B.hr, live = S.live;
  const esc = B.paper.esc, $ = U.$, openWorker = e => S.run('worker:' + e.empId);
  /** One worker with photo, card details and a button to call. The card check page and the scanner open it. */
  let who = '';
  S.add('worker', 'Worker', {
    open: (el, id) => { who = id; el.innerHTML = '<div id="wk"></div>'; },
    draw: () => {
      const e = H.employee(who), P = B.docs; if (!e) { $('wk').innerHTML = '<div class="bp-note warn">' + esc(who || 'This worker') + ' is not in the HR list on this device.</div>'; return; }
      const digits = String(e.phone || '').replace(/\D/g, ''), full = digits.length >= 10 && !/\u2022/.test(e.phone), rows = [['Category', P.CATEGORY[e.category]], ['Trade', e.trade], ['Department', e.dept], ['Site', e.site], ['Contractor', e.contractorId && H.agency(e.contractorId)], ['Joined', P.dmy(e.joinDate)], ['Blood group', e.blood], ['Mobile', e.phone], ['Emergency contact', e.emergency]].filter(r => r[1]);
      $('wk').innerHTML = S.card(e.name, '<div class="hr-review"><div class="hr-face" data-face="' + esc(e.empId) + '" style="width:100%;height:auto;aspect-ratio:5/6">' + esc(e.name.slice(0, 1)) + '</div><div><p><span class="bp-num">' + esc(e.empId) + '</span> ' + W.tag(e.status === 'Active' ? 'ok' : e.status === 'Hold' ? 'warn' : 'done', e.status) + (H.tools(e.empId) ? ' ' + W.tag('bad', 'Hold Exit') : '') + '</p>' + ['Police', 'Medical', 'Safety'].map(k => '<p>' + k + ' ' + H.certTag(e.empId, k) + '</p>').join('') + '<dl class="ad-dl">' + rows.map(r => '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>').join('') + '</dl></div></div><div class="bp-row hr-gap">' + (full ? '<a class="bp-btn" href="tel:+91' + digits.slice(-10) + '">Call worker</a>' : '') + S.button('wk-edit', 'Edit') + S.button('wk-docs', 'Documents') + S.button('wk-cert', 'Certificates') + S.button('wk-card', 'ID card') + S.button('wk-list', 'Back to the list') + '</div>');
      $('wk-edit').onclick = () => H.edit(e); $('wk-docs').onclick = () => H.documents(e); $('wk-cert').onclick = () => H.certificates(e); S.act('wk-card', () => H.idCards([e])); $('wk-list').onclick = () => S.run({ Monthly: 'monthly', Daily: 'daily', Contract: 'contract:workers' }[e.category]);
      H.showFaces($('wk'));
    }
  });
  S.start({
    portal: 'hr',
    menu: [['', [['Dashboard', 'home', 'home'], ['Registrations', 'registrations', 'plus', 'hr']]], ['Workforce', [['Monthly Basis', 'monthly', 'person'], ['Daily Wages Basis', 'daily', 'person'], ['Contract Employees', 'contract', 'people']]],
      ['Time and pay', [['Attendance', 'attendance', 'calendar'], ['Payroll', 'payroll', 'money', 'hr'], ['Leaves', 'leaves', 'clock', 'hr']]], ['Records', [['Certificates', 'certificates', 'shield'], ['Site transfers', 'transfers', 'sites'], ['Open vacancies', 'vacancies', 'badge']]],
      ['Backup and set-up', [['Backup, import and clear', 'data', 'box', 'hr'], ['Admin Portal', 'index.html', 'home', 'admin'], ['Device check', 'check.html', 'check']], 'gear'], ['', [['Manual & Help/FAQ', 'help', 'ask']]]],
    quick: [['Home', 'home', 'home'], ['Muster', 'attendance', 'calendar'], ['Scan', '!scan', 'qr'], ['Staff', 'monthly', 'people']], parents: { worker: () => ({ Monthly: 'monthly', Daily: 'daily', Contract: 'contract' })[(H.employee(who) || {}).category] || 'monthly' },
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
    everyDraw: () => { S.badge('registrations', live('Registrations').filter(r => r.status === 'New').length); S.badge('leaves', live('Leaves').filter(l => l.status === 'Pending').length); S.badge('certificates', H.expired(), true); }
  });
})(self);
