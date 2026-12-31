/* BALSONS v2027 HR Portal: payroll of monthly and daily staff, slips, bank file, payments and leave. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, H = B.hr, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, Y = root.BALSONS_PAYROLL;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, live = S.live, num = S.num, button = S.button, today = () => C.todayIndia();
  const LABEL = { Monthly: 'Monthly Basis', Daily: 'Daily Wages Basis' }, money = v => typeof v === 'number' ? W.money(v) : tag('tbd', 'TBD');

  // ---------------------------------------------------------------- The figures of one month
  /** Every worker of the month, from the saved lines when the month is with Admin or approved, and worked out here until then. */
  function month(category, m) {
    const id = m + '|' + category, all = live('Pay_Lines'), runs = live('Pay_Runs').filter(r => r.category === category), run = runs.find(r => r.payRunId === id || (r._waiting && r.month === m)) || null, own = {};
    all.forEach(l => { if (l.payRunId === id) own[l.empId] = l; });
    const saved = !!run && (run.status === 'Submitted' || run.status === 'Approved'), o = { id: id, month: m, category: category, run: run, saved: saved, missing: [], rows: [], old: !saved && m + '-01' < H.oldest(), pfCap: !(run && run.pfCap === false) };
    if (saved) {
      o.rows = Object.values(own).map(l => { const e = l.earnings || {}, d = l.deductions || {}, w = H.employee(l.empId) || { empId: l.empId, name: l.empId, category: category }; return { w: Object.assign({}, w, { site: e.site || w.site, trade: e.trade || w.trade }), line: l, days: e.days || {}, gross: e.gross, earnings: e.items || [], deductions: d.items || [], employer: d.employer || null, basis: e.basis || null, cut: d.cut, given: d.advances || {}, opening: l.opening || 0, net: l.status === 'Held' ? null : l.net, paid: l.paid || 0, closing: l.closing, held: l.status === 'Held', why: l.note || '' }; });
    } else {
      const rates = live('Rate_Table'), marks = R.list('Attendance').filter(a => a.date && a.date.slice(0, 7) === m), approved = {}, given = {};
      runs.forEach(r => { if (r.status === 'Approved' && r.month < m) approved[r.payRunId] = r.month; });
      live('Daily_Advances').forEach(a => { if (a.month === m && a.amount) (given[a.empId] = given[a.empId] || {})[a.day] = a.amount; });
      const typed = {}; live('Month_Totals').forEach(t => { if (t.month === m && Y.totalled(t)) typed[t.empId] = t; });
      const by = {}; marks.forEach(a => { (by[a.empId] = by[a.empId] || []).push(a); });
      live('Employees').filter(w => w.empId && Y.inRun(w, category, m)).forEach(w => {
        const l = own[w.empId] || {}, before = category === 'Daily' ? all.filter(x => x.empId === w.empId && approved[x.payRunId]).sort((a, b) => approved[a.payRunId] < approved[b.payRunId] ? 1 : -1)[0] : null, opening = category !== 'Daily' ? 0 : before ? Y.due(before) : l.opening || 0;
        const r = Y[category === 'Daily' ? 'daily' : 'monthly'](w, m, by[w.empId] || [], { rates: rates, pfCap: o.pfCap, advances: given[w.empId], opening: opening, other: l.other || 0, totals: typed[w.empId] });
        const why = (l.status === 'Held' && /^HR: /.test(l.note || '') || (l._waiting && l.status === 'Held') ? [String(l.note).split(' | ')[0]] : []).concat(w.status === 'Hold' ? ['The worker is on hold in the HR list.'] : [], before && before.status === 'Held' ? ['The month before is still held.'] : [], r.hold);
        r.missing.forEach(n => { if (!o.missing.includes(n)) o.missing.push(n); });
        const tbd = why.length > 0 || r.net === null;
        if (Array.isArray(l.payments) && l.payments.length) { const e = l.earnings, d = l.deductions; o.rows.push({ w: w, line: l, days: e.days, gross: e.gross, earnings: e.items, deductions: d.items, employer: d.employer || null, basis: e.basis || null, cut: d.cut, given: d.advances || {}, opening: l.opening || 0, net: l.net, paid: l.paid || 0, closing: l.closing, held: false, fixed: true, why: '' }); return; }
        o.rows.push({ w: w, line: own[w.empId] || null, carried: !!before, days: r.days, gross: r.gross, earnings: r.earnings, deductions: r.deductions, employer: r.employer, basis: r.basis || null, cut: r.cut, given: given[w.empId] || {}, opening: opening, net: tbd ? null : r.net, paid: l.paid || 0, closing: tbd ? null : Y.paise(r.net - (l.paid || 0)), held: why.length > 0, byHr: l.status === 'Held' && /^HR: /.test(l.note || ''), why: why.join(' '), noRate: r.missing.length > 0 });
      });
    }
    o.rows.sort((a, b) => a.w.name.localeCompare(b.w.name));
    return o;
  }
  const sum = (rows, f) => Y.paise(rows.reduce((n, x) => n + (typeof f(x) === 'number' ? f(x) : 0), 0));
  const item = (x, start) => x.deductions.filter(d => d[0].startsWith(start)).reduce((n, d) => n + (typeof d[1] === 'number' ? d[1] : 0), 0);
  /** For the dashboard: the payout of last month. A sum that is not complete says so. */
  H.lastPay = function () {
    const m = Y.addMonths(today().slice(0, 7), -1), out = { name: P.monthName(m).replace(/ \d+$/, '') };
    ['Monthly', 'Daily'].forEach(c => { const o = month(c, m), open = o.rows.filter(x => x.net === null).length, state = !o.run ? 'Not submitted yet' : { Draft: 'Not submitted yet', Submitted: 'With Admin', Returned: 'Returned by Admin', Approved: 'Approved' }[o.run.status]; out[c] = !o.rows.length ? 0 : open === o.rows.length ? null : sum(o.rows, x => c === 'Daily' ? x.closing : x.net); out[c + 'Note'] = (o.rows.length ? state : 'No worker in this month') + (open && o.rows.length ? ', ' + open + ' held or TBD' : ''); });
    return out;
  };

  // ---------------------------------------------------------------- Screen
  let cat = 'Monthly', at = '', find = '', now = null;
  const first = () => { const t = today().slice(0, 7), last = Y.addMonths(t, -1), run = live('Pay_Runs').find(r => r.month === last && r.category === cat); return run && run.status === 'Approved' ? t : last; };
  const canEdit = () => !now.saved, runEntry = data => now.run ? [] : [['Pay_Runs', 'create', Object.assign({ month: now.month, category: now.category }, data)]];
  /** The entries that keep one value of a worker for this month. */
  const entries = (x, data) => runEntry().concat([x.line ? ['Pay_Lines', 'update', data, { recordId: x.line.recordId }] : ['Pay_Lines', 'create', Object.assign({ payRunId: now.id, empId: x.w.empId }, data)]]);
  const cell = (name, label, ok) => ({ name: name, label: label, num: true, edit: r => canEdit() && !r.x.fixed && (!ok || ok(r.x)) ? {} : false, html: r => r.x[name] === undefined ? num((r.x.line || {})[name] || 0) : money(r.x[name]), entries: (r, v) => entries(r.x, { [name]: v }) });
  const status = x => x.held ? tag('bad', 'Held') + (x.why ? '<br><small>' + esc(x.why.replace(/^HR: /, '').replace(/ \| /g, ' ')) + '</small>' : '') : x.noRate ? tag('warn', 'Rate missing') : x.line && (x.line.payments || []).length ? tag(Y.due(x.line) > 0 ? 'warn' : 'ok', Y.due(x.line) > 0 ? 'Part paid' : 'Paid') : tag('ok', 'Ready');
  S.add('payroll', 'Payroll', {
    open: (el, arg) => {
      const a = String(arg || '').split(':'); if (LABEL[a[0]]) cat = a[0]; if (/^\d{4}-\d\d$/.test(a[1])) at = a[1]; if (!at) at = first();
      el.innerHTML = S.tabs([['Monthly Basis', 'payroll:Monthly:' + at], ['Daily Wages Basis', 'payroll:Daily:' + at]], 'payroll:' + cat + ':' + at) + '<div id="p-state"></div><div id="p-tiles"></div>' +
        S.card(LABEL[cat] + ' payroll', S.search('p-find', 'Search', '<div class="bp-field"><label for="p-month">Month</label><input type="month" id="p-month" value="' + at + '" max="' + today().slice(0, 7) + '"></div>') + (cat === 'Monthly' && H.isHr() ? '<label class="bp-row" style="margin-bottom:12px"><input type="checkbox" id="p-cap" style="width:22px;height:22px"> Provident fund on wages up to the limit only</label>' : '') + '<div class="bp-row" style="margin-bottom:12px">' + (H.isHr() ? button('p-totals', 'Type the month totals') + button('p-slips', 'Print all slips') + button('p-csv', 'Payroll CSV') + button('p-neft', 'Bank file (NEFT)') + button('p-pay', 'Note payments') : '') + '</div><div id="p-list"></div>', '', 'payroll') +
        '<p class="bp-muted">' + (cat === 'Daily' ? 'Net is the opening balance plus the wages, less the advances. Still due is the net less what was already paid.' : 'Days, loss of pay and overtime come from the muster, or from the month totals under Attendance. The rates come from the rate table of Admin, by date.') + '</p>';
      $('p-find').value = find; $('p-find').oninput = () => { find = $('p-find').value; S.draw(); };
      $('p-month').onchange = () => { if ($('p-month').value) S.run('payroll:' + cat + ':' + $('p-month').value); };
      if ($('p-cap')) $('p-cap').onchange = async () => { const v = $('p-cap').checked; try { await W.send(now.run ? [['Pay_Runs', 'update', { pfCap: v }, { recordId: now.run.recordId }]] : runEntry({ pfCap: v })); } catch (e) { U.toast(e.message); } S.draw(); };
      S.act('p-slips', () => { const l = now.rows.filter(x => x.net !== null); if (!l.length) return 'No worker of this month has a finished slip.'; P.show(P.several(l.map(slip), l.length + (cat === 'Daily' ? ' wage slips ' : ' salary slips ') + now.month)); return l.length < now.rows.length ? C.many(now.rows.length - l.length, 'worker is held or TBD and has', 'workers are held or TBD and have') + ' no slip.' : ''; });
      if (H.isHr()) { $('p-totals').onclick = () => S.run('attendance:totals:' + cat + ':' + at); $('p-csv').onclick = csv; S.act('p-neft', bankFile); $('p-pay').onclick = pay; }
    },
    draw: () => {
      now = month(cat, at);
      const o = now, held = o.rows.filter(x => x.held), ready = o.rows.filter(x => x.net !== null), run = o.run, state = run ? run.status : 'Draft', due = ready.filter(x => x.line).reduce((n, x) => n + Y.due(x.line), 0);
      $('p-state').innerHTML = '<div class="hr-status">' + tag({ Approved: 'ok', Returned: 'bad' }[state] || 'warn', { Draft: 'Draft', Submitted: 'With Admin', Returned: 'Returned', Approved: 'Approved and locked' }[state]) + '<p><b>' + esc(P.monthName(o.month)) + '.</b> ' + esc(state === 'Approved' ? 'Approved by ' + (run.approvedBy || 'Admin') + (run.lockedAt ? ', ' + when(run.lockedAt) : '') + '. Admin can open it again with a reason.' : state === 'Submitted' ? H.isHr() ? 'HR cannot change it now. Take it back if something is wrong.' : 'It waits for you in the Admin Portal, under Approvals.' : state === 'Returned' ? 'Reason of Admin: ' + (run.comment || 'none') : 'These figures follow the muster until ' + (H.isHr() ? 'you submit' : 'HR submits') + ' the month.') + '</p>' + (!H.isHr() ? '' : state === 'Submitted' ? button('p-back', 'Take back') : state !== 'Approved' ? button('p-go', 'Submit to Admin', '') : '') + '</div>' +
        (!o.saved && o.missing.length ? '<div class="bp-note warn"><b>Admin has not confirmed these rates for this month:</b> ' + esc(o.missing.join('; ')) + '. Net pay stays TBD until then, and the month cannot be submitted.</div>' : '') + (o.old ? '<div class="bp-note warn">A part of this muster is older than 120 days and no longer on this device. The figures below can be too low. The server uses the full muster when you submit.</div>' : '');
      S.act('p-go', submit); S.act('p-back', async () => { await S.direct('submitPay', { month: o.month, category: o.category, takeBack: true }); return 'The month is back with HR.'; });
      if (!H.isHr()) { drawTotals(o, run); return; }
      $('p-tiles').innerHTML = S.tiles([['Workers', num(o.rows.length), held.length + ' held'], ['Gross', S.rupees(Math.round(sum(o.rows, x => x.gross)))], [cat === 'Daily' ? 'Cash advances' : 'Deductions', S.rupees(Math.round(sum(o.rows, x => cat === 'Daily' ? item(x, 'Daily cash') : x.cut)))], ['Net pay', ready.length ? S.rupees(Math.round(sum(ready, x => x.net))) : 'TBD', held.length ? 'Without the held workers' : '']].concat(state === 'Approved' ? [['Still to pay', S.rupees(Math.round(due))]] : cat === 'Monthly' || o.rows.some(x => x.employer) ? [['PF and ESIC of the employer', S.rupees(Math.round(sum(o.rows, x => (x.employer || []).reduce((n, e) => n + (typeof e[1] === 'number' ? e[1] : 0), 0))))]] : [['Already paid', S.rupees(Math.round(sum(o.rows, x => x.paid)))]]));
      if ($('p-cap')) { $('p-cap').checked = o.pfCap; $('p-cap').disabled = o.saved; }
      $('p-neft').disabled = $('p-pay').disabled = state !== 'Approved';
      const rows = o.rows.filter(x => W.matches(find, x.w.empId, x.w.name, x.w.trade, x.w.site)).map(x => Object.assign({}, x.line || {}, { recordId: (x.line || {}).recordId || x.w.recordId, empId: x.w.empId, slipNo: (x.line || {}).slipNo, x: x }));
      const plain = (label, f) => ({ name: 'net', label: label, num: true, html: r => money(f(r.x)) }), who = { name: 'empId', label: 'Worker', html: r => '<b>' + esc(r.x.w.name) + '</b><br><span class="bp-num">' + esc(r.empId) + '</span>' };
      const other = cell('other', 'Other');
      W.grid($('p-list'), { table: 'Pay_Lines', rows: rows, empty: 'No worker of this category belongs in this month.', page: 40,
        cols: cat === 'Monthly' ? [who, plain('Paid days', x => x.days.paid), plain('Loss of pay', x => x.days.lossOfPay), plain('Gross', x => x.gross), plain('PF', x => o.missing.length ? null : item(x, 'Provident')), plain('ESIC', x => o.missing.length ? null : item(x, 'ESIC')), plain('Prof. tax', x => o.missing.length ? null : item(x, 'Professional')), plain('Advance', x => item(x, 'Advance')), plain('TDS', x => item(x, 'Income')), other, plain('Net pay', x => x.net), { name: 'status', label: 'State', html: r => status(r.x) }]
          : [who, plain('Days', x => x.days.worked), plain('OT h', x => x.days.overtime), cell('opening', 'Opening', x => !x.carried), plain('Gross', x => x.gross)].concat(o.rows.some(x => x.employer) ? [plain('PF + ESIC', x => o.missing.length ? null : item(x, 'Provident') + item(x, 'ESIC'))] : [], [{ name: 'net', label: 'Advances', num: true, html: r => money(item(r.x, 'Daily cash')) }, other, plain('Net', x => x.net), o.saved ? plain('Paid', x => (x.paid || 0) + ((x.line || {}).payments || []).reduce((n, p) => n + p.amount, 0)) : cell('paid', 'Paid'), plain('Still due', x => x.line && o.saved && !x.held ? Y.due(x.line) : x.closing), { name: 'status', label: 'State', html: r => status(r.x) }]),
        actions: r => [['Slip', () => P.show(slip(r.x))]].concat(cat === 'Daily' ? [['D1\u2013D31', () => register(r.x)]] : [], canEdit() && !r.x.fixed ? [r.x.byHr ? ['Release', () => release(r.x)] : ['Hold', () => hold(r.x)]] : [], [['WhatsApp', () => whatsapp(r.x)]]) });
    }
  });
  /** What Admin sees here. The wages of each worker are private and do not come to this device, so only the totals that the server saved are shown. */
  function drawTotals(o, run) {
    const known = o.saved && typeof run.totalNet === 'number';
    $('p-tiles').innerHTML = S.tiles([['Workers', num(o.rows.length), o.saved && run.held ? run.held + ' held' : ''], ['Net pay', known ? S.rupees(run.totalNet) : 'TBD', known ? run.held ? 'Without the held workers' : '' : 'Known when HR has submitted the month']]) + '<div class="bp-note">The wages of each worker are private and stay with HR. The totals of a month stand here and under Approvals in the Admin Portal.</div>';
    W.grid($('p-list'), { table: 'Employees', rows: o.rows.map(x => x.w).filter(w => W.matches(find, w.empId, w.name, w.trade, w.site)), empty: 'No worker of this category belongs in this month.', page: 40, cols: [{ name: 'empId', label: 'Worker', html: w => '<b>' + esc(w.name) + '</b><br><span class="bp-num">' + esc(w.empId) + '</span>' }, { name: 'trade' }, { name: 'site' }] });
  }
  const slip = x => Object.assign(P.paySlip(x.w, { slipNo: (x.line || {}).slipNo, month: now.month, final: !!now.run && now.run.status === 'Approved' && !x.held, days: x.days, earnings: x.earnings, deductions: x.deductions, employer: x.employer, basis: x.basis, net: x.net === null ? undefined : x.net, opening: x.opening, advances: x.given, paid: x.paid, closing: x.closing }), { title: cat === 'Daily' ? 'Wage slip' : 'Salary slip' });
  /** The newest approved slip of a worker, or the payroll screen when there is none. */
  H.slipOf = function (e) {
    const runs = {}; live('Pay_Runs').forEach(r => { if (r.status === 'Approved' && r.category === e.category) runs[r.payRunId] = r.month; });
    const l = live('Pay_Lines').filter(x => x.empId === e.empId && x.status === 'Active' && runs[x.payRunId]).sort((a, b) => runs[b.payRunId].localeCompare(runs[a.payRunId]))[0];
    if (!l) { U.toast('No approved slip yet. The draft is on the payroll screen.'); S.run('payroll:' + e.category); return; }
    cat = e.category; at = runs[l.payRunId]; now = month(cat, at); P.show(slip(now.rows.find(x => x.w.empId === e.empId)));
  };
  const hold = x => W.ask('Hold ' + x.w.name, 'The worker stays out of the net total and out of the bank file of ' + P.monthName(now.month) + ' until you release the line.', 'Hold', async why => U.outcome((await W.send(entries(x, { status: 'Held', note: why }))).pop(), 'The hold'));
  const release = async x => { try { U.toast(U.outcome((await W.send(entries(x, { status: 'Active', note: '' }))).pop(), 'The release')); } catch (e) { U.toast(e.message); } };
  function whatsapp(x) {
    if (x.net === null) { U.toast('This worker is held or has a TBD rate, so there is no net pay to send.'); return; }
    const daily = cat === 'Daily', final = now.run && now.run.status === 'Approved', go = () => root.open('https://wa.me/' + (x.w.phone ? '91' + String(x.w.phone).slice(-10) : '') + '?text=' + encodeURIComponent('BALSONS HEAVY LIFT & SHIFT\n' + (daily ? 'Daily Wages' : 'Salary') + ' Slip Summary \u2014 ' + P.monthName(now.month) + '\nWorker: ' + x.w.name + ' (' + x.w.empId + ')\nSite: ' + (x.w.site || '') + '\nNet Payable' + (daily ? ' / Closing' : '') + ': \u20b9' + Number(daily ? x.closing : x.net).toLocaleString('en-IN') + (final ? '' : '\n(Draft, not yet approved)') + '\n\u2014 HR & Accounts'), '_blank', 'noopener');
    X.note({ action: 'WHATSAPP_SUMMARY', record: x.w.empId, detail: now.id }); go();
  }

  // ---- Submit
  function submit() {
    const o = now, held = o.rows.filter(x => x.held);
    if (o.missing.length) return 'Admin must first confirm these rates: ' + o.missing.join('; ') + '.';
    if (!o.rows.length) return 'No worker belongs in this month.';
    U.openWindow('Submit ' + P.monthName(o.month), '<p><b>' + (o.rows.length - held.length) + ' workers</b>, net ' + S.rupees(sum(o.rows, x => x.net)) + '. The server works the figures out once more and then sends them to Admin. After that the muster of this month cannot be changed.</p>' + (held.length ? '<div class="bp-note warn"><b>' + C.many(held.length, 'worker is held</b> and is', 'workers are held</b> and are') + ' not paid with this month:<ul class="bp-list hr-short">' + held.map(x => '<li><b>' + esc(x.w.name) + '</b>: ' + esc(x.why.replace(/^HR: /, '')) + '</li>').join('') + '</ul></div>' : '') + '<div class="bp-row">' + button('sb-go', 'Submit to Admin', '') + button('sb-no', 'Go back') + '</div>', () => {
      $('sb-no').onclick = () => U.closeWindow(true);
      S.act('sb-go', async () => { const r = await S.direct('submitPay', { month: o.month, category: o.category, pfCap: o.pfCap }, 240000); U.closeWindow(true); return P.monthName(o.month) + ' is with Admin: ' + r.run.workers + ' workers, net ' + S.rupees(r.run.totalNet) + (r.run.held ? ', ' + r.run.held + ' held' : '') + '.'; });
    });
  }

  // ---- D1 to D31
  function register(x) {
    const m = now.month, len = Y.monthLength(m), recs = {}, open = canEdit() && !x.fixed;
    live('Daily_Advances').forEach(a => { if (a.month === m && a.empId === x.w.empId) recs[a.day] = a; });
    const last = Object.values(recs).filter(a => a.updatedAt || a._waiting).sort((a, b) => String(b.updatedAt || 'z').localeCompare(String(a.updatedAt || 'z')))[0];
    U.openWindow('D1 to D31 advances of ' + x.w.name, '<form><p>' + esc(P.monthName(m)) + '. <span class="bp-muted">' + (last ? 'Last entry: ' + (last._waiting ? 'waiting to send' : esc(last.operator || '') + ', ' + esc(when(last.updatedAt))) : 'No advance is entered yet.') + '</span></p>' + (open ? '' : '<div class="bp-note">This month cannot be changed any more.</div>') + '<div class="hr-days">' + Array.from({ length: 31 }, (_, i) => { const d = i + 1, no = !open || d > len || Y.dayOf(m, d) > today(); return '<div><label for="dd-' + d + '">D' + d + '</label><input id="dd-' + d + '" data-d="' + d + '" inputmode="decimal" autocomplete="off" value="' + esc((recs[d] || {}).amount || (x.given || {})[d] || '') + '"' + (no ? ' disabled' : '') + (d > len ? ' title="This month has ' + len + ' days"' : '') + '></div>'; }).join('') + '</div><p style="font-size:18px">Total: <b id="dd-sum"></b></p><div class="bp-msg" role="alert"></div><div class="bp-row">' + (open ? '<button class="bp-btn" type="submit">Save</button>' + button('dd-print', 'Save and print the slip') + button('dd-clear', 'Clear all days') : button('dd-print', 'Print the slip')) + '</div></form>', box => {
      const f = box.querySelector('form'), all = Array.from(box.querySelectorAll('[data-d]')), value = i => i.value.trim() === '' ? '' : Number(i.value.replace(/,/g, '')), total = () => { $('dd-sum').textContent = S.rupees(all.reduce((n, i) => n + (Number(value(i)) || 0), 0)); };
      box.oninput = total; total();
      const save = async () => {
        const bad = all.find(i => !i.disabled && value(i) !== '' && !(value(i) >= 0)); if (bad) { bad.focus(); throw X.fail('BAD_INPUT', 'The amount of day ' + bad.dataset.d + ' is not a number.'); }
        const list = all.filter(i => !i.disabled && (value(i) || '') !== ((recs[i.dataset.d] || {}).amount || '')).map(i => recs[i.dataset.d] ? ['Daily_Advances', 'update', { amount: value(i) || '' }, { recordId: recs[i.dataset.d].recordId }] : ['Daily_Advances', 'create', { month: m, empId: x.w.empId, day: Number(i.dataset.d), amount: value(i) }]);
        return list.length ? U.outcome((await W.send(list))[0], 'The register') : 'Nothing was changed.';
      };
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => { const t = await save(); U.closeWindow(true); U.toast(t); });
      if ($('dd-clear')) $('dd-clear').onclick = () => { all.forEach(i => { if (!i.disabled) i.value = ''; }); total(); $('dd-sum').textContent += '. Press Save to keep this.'; };
      S.act('dd-print', async () => { const t = open ? await save() : ''; now = month(cat, at); const y = now.rows.find(k => k.w.empId === x.w.empId); U.closeWindow(true); if (y) P.show(slip(y)); return t || undefined; });
    }, { wide: true });
  }

  // ---- Exports and payments
  function csv() {
    const o = now, plain = s => s.replace(/ \(.*\)$/, ''), names = k => Array.from(new Set(o.rows.flatMap(x => (x[k] || []).map(e => plain(e[0]))))), part = (k, n) => x => { const e = (x[k] || []).find(i => plain(i[0]) === n); return e ? e[1] : ''; }, rate = o.missing.length > 0 && !o.saved;
    const days = [['Paid Days', 'paid'], ['Days Worked', 'worked'], ['Absent', 'absent'], ['Loss Of Pay Days', 'lossOfPay'], ['Weekly Offs', 'weekOff'], ['Holidays', 'holiday'], ['Leave', 'leave'], ['Overtime Hours', 'overtime'], ['Not Marked', 'notMarked']];
    W.csv('Payroll_' + LABEL[o.category].replace(/\s+/g, '_') + '_' + o.month, [['Slip No', x => (x.line || {}).slipNo || ''], ['Employee ID', x => x.w.empId], ['Name', x => x.w.name], ['Trade', x => x.w.trade || ''], ['Site', x => x.w.site || ''], ['Month', () => o.month], ['Month Status', () => o.run ? o.run.status : 'Draft']].concat(days.map(d => [d[0], x => x.days[d[1]]]), o.category === 'Daily' ? [['Opening', x => x.opening]] : [], names('earnings').map(n => [n, part('earnings', n)]), [['Gross', x => x.gross]], names('deductions').map(n => [n, x => rate && /^(Provident|ESIC|Professional)/.test(n) ? 'TBD' : part('deductions', n)(x)]), [['Total Deductions', x => rate ? 'TBD' : x.cut], ['Net Pay', x => x.net === null ? x.held ? 'HELD' : 'TBD' : x.net]], o.category === 'Daily' ? [['Paid', x => x.paid], ['Closing', x => x.closing === null ? '' : x.closing]] : names('employer').map(n => [n, x => rate ? 'TBD' : part('employer', n)(x)]), [['Why Held', x => x.why.replace(/^HR: /, '')]]), o.rows);
  }
  async function bankFile() {
    const o = now, r = await X.call('payBank', { payRunId: o.run.payRunId }), ok = r.list.filter(l => l.name && l.account && l.ifsc), out = r.list.filter(l => !ok.includes(l)).map(l => [l.empId, l.name, 'Missing: ' + [!l.account && 'account number', !l.ifsc && 'IFSC'].filter(Boolean).join(', ')]).concat(o.rows.filter(x => x.held).map(x => [x.w.empId, x.w.name, 'Held: ' + x.why.replace(/^HR: /, '')]));
    if (ok.length) B.paper.download('BALSONS_NEFT_' + LABEL[o.category].replace(/\s+/g, '_') + '_' + o.month + '.csv', B.paper.csv(['Beneficiary Name', 'Emp ID', 'Category', 'Bank Name', 'Account Number', 'IFSC Code', 'Net Amount INR', 'Remarks'], ok.map(l => [l.name, l.empId, LABEL[o.category], l.bank, l.account, l.ifsc, l.amount, 'BALSONS ' + o.month])));
    U.openWindow('Bank file ' + P.monthName(o.month), '<p>' + (ok.length ? '<b>' + ok.length + ' workers, ' + S.rupees(sum(ok, l => l.amount)) + '</b> are in the file. It holds full account numbers, so delete it after the upload to the bank. When you open it in Excel, import the account number as text.' : r.list.length ? S.rupees(sum(r.list, l => l.amount)) + ' is still to pay, but no worker has complete bank details, so no file was made.' : 'No payment is due in this month, so no file was made.') + '</p>' + (out.length ? '<div class="bp-note warn"><b>' + C.many(out.length, 'worker is', 'workers are') + ' not in the file:</b><ul class="bp-list">' + out.map(x => '<li><b>' + esc(x[1]) + '</b> <span class="bp-num">' + esc(x[0]) + '</span><br>' + esc(x[2]) + '</li>').join('') + '</ul></div>' : '<div class="bp-note">Every worker with pay due is in the file.</div>'));
  }
  function pay() {
    const o = now, l = o.rows.filter(x => x.line && !x.held && Y.due(x.line) > 0), done = o.rows.filter(x => x.line && (x.line.payments || []).length);
    U.openWindow('Payments of ' + P.monthName(o.month), (l.length ? '<form><p>Tick who was paid. You can change an amount when only a part was paid.</p><div class="bp-two">' + U.field('py-date', 'Paid on', { type: 'date', value: today() }) + S.pick('py-how', 'Paid by', ['NEFT', 'UPI', 'Cash', 'Cheque']) + '</div>' + U.field('py-ref', 'Bank reference (not needed for cash)', { max: 80, required: false }) + '<label class="bp-row"><input type="checkbox" id="py-all" checked style="width:22px;height:22px"> All ' + l.length + ' workers</label><ul class="bp-list hr-short">' + l.map((x, i) => '<li class="bp-row"><input type="checkbox" data-i="' + i + '" checked style="width:22px;height:22px" aria-label="' + esc(x.w.name) + '"><span style="flex:1"><b>' + esc(x.w.name) + '</b><br><span class="bp-num">' + esc(x.w.empId) + '</span></span><input data-a="' + i + '" inputmode="decimal" value="' + Y.due(x.line) + '" aria-label="Amount for ' + esc(x.w.name) + '" style="width:120px;min-height:44px;text-align:right"></li>').join('') + '</ul><p>Total: <b id="py-sum"></b></p><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Note the payments</button></form>' : '<p>Everyone of this month was paid in full.</p>') + (done.length ? '<h3>Payments so far</h3><ul class="bp-list hr-short">' + done.flatMap(x => x.line.payments.map(p => '<li>' + esc(P.dmy(p.date)) + ': <b>' + esc(x.w.name) + '</b> ' + S.rupees(p.amount) + ', ' + esc(p.method) + (p.reference ? ' ' + esc(p.reference) : '') + '</li>')).join('') + '</ul>' : ''), box => {
      const f = box.querySelector('form'); if (!f) return;
      const picked = () => l.map((x, i) => ({ slipNo: x.line.slipNo, on: box.querySelector('[data-i="' + i + '"]').checked, amount: Number(box.querySelector('[data-a="' + i + '"]').value.replace(/,/g, '')) })).filter(x => x.on), total = () => { $('py-sum').textContent = S.rupees(Y.paise(picked().reduce((n, x) => n + (x.amount || 0), 0))); };
      $('py-all').onchange = () => { box.querySelectorAll('[data-i]').forEach(i => { i.checked = $('py-all').checked; }); total(); }; box.addEventListener('input', total); box.addEventListener('change', total); total();
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        const list = picked(), how = $('py-how').value; if (!list.length) throw X.fail('BAD_INPUT', 'Tick at least one worker.'); if (how !== 'Cash' && !U.val('py-ref')) throw X.fail('BAD_INPUT', 'Enter the bank reference.');
        try { await S.direct('payWages', { payRunId: o.run.payRunId, date: U.val('py-date'), method: how, reference: U.val('py-ref'), lines: list.map(x => ({ slipNo: x.slipNo, amount: x.amount })) }); } catch (e) { throw X.fail(e.code || 'BAD_INPUT', S.problem(e, 'Noting a payment')); }
        U.closeWindow(true); U.toast(C.many(list.length, 'payment was', 'payments were') + ' noted.');
      });
    });
  }

  // ---------------------------------------------------------------- Leave
  const COUNTED = ['Casual Leave', 'Sick Leave', 'Earned Leave'];
  /** What is left of the yearly leave of a worker, or nothing when no number is set. */
  function balance(w, year) { if (typeof w.leaveYear !== 'number') return null; return w.leaveYear - live('Leaves').filter(l => l.empId === w.empId && l.status === 'Approved' && COUNTED.includes(l.leaveType) && String(l.from).slice(0, 4) === year).reduce((n, l) => n + (l.days || 0), 0); }
  const balanceText = (w, year) => { const b = balance(w, year); return b === null ? 'No yearly leave is set for ' + w.name + '.' : w.name + ' has ' + num(b) + ' of ' + num(w.leaveYear) + ' leave days left in ' + year + '.'; };
  S.add('leaves', 'Leaves', {
    open: el => {
      el.innerHTML = '<div class="ad-side">' + S.card('New leave request', '<form id="lv">' + H.workerInput('lv-who', e => e.category !== 'Contract') + '<div class="ad-fields">' + W.input('Leaves', 'leaveType', { options: D.LEAVE_TYPES }) + W.input('Leaves', 'days', { hint: 'Filled from the dates. Half days are possible.' }) + W.input('Leaves', 'from') + W.input('Leaves', 'to') + '</div>' + W.input('Leaves', 'reason') + '<p class="bp-muted" id="lv-left" role="status"></p><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save the request</button></form>', '', 'leaves') + S.card('Requests', S.search('lv-find', 'Search', S.pick('lv-state', 'Status', [['', 'All'], 'Pending', 'Approved', 'Rejected'])) + '<div id="lv-list"></div>', button('lv-csv', 'Export CSV')) + '</div>';
      S.redraw('lv-find', 'lv-state');
      const f = $('lv'), hint = () => { const a = U.val('f-from'), b = U.val('f-to'), n = a && b && b >= a ? Y.dates(a, b).length : 0; let t = ''; try { t = balanceText(H.workerOf(U.val('lv-who')), (a || today()).slice(0, 4)); } catch (e) { /* not chosen yet */ } $('lv-left').textContent = t; return n; };
      ['f-from', 'f-to'].forEach(i => { $(i).onchange = () => { if (i === 'f-from' && !U.val('f-to')) $('f-to').value = U.val('f-from'); const n = hint(); if (n) $('f-days').value = n; }; }); $('lv-who').onchange = hint;
      W.form(f, { what: 'The request', after: hint, build: () => [['Leaves', 'create', Object.assign(W.read(f, 'Leaves', ['leaveType', 'days', 'from', 'to', 'reason']), { empId: H.workerOf(U.val('lv-who')).empId })]] });
      $('lv-csv').onclick = () => W.csv('Leaves', W.csvCols('Leaves', ['leaveId', 'empId']).concat([['Name', l => H.nameOf(l.empId)]], W.csvCols('Leaves', ['leaveType', 'from', 'to', 'days', 'status', 'decidedBy'])), leaves());
    },
    draw: () => W.grid($('lv-list'), { table: 'Leaves', rows: leaves(), empty: 'No leave request matches.', cols: [{ name: 'leaveId', html: l => '<span class="bp-num">' + esc(l.leaveId || 'No number yet') + '</span>' }, { name: 'empId', label: 'Worker', html: l => { const w = H.employee(l.empId), b = w && balance(w, String(l.from).slice(0, 4)); return '<b>' + esc(H.nameOf(l.empId)) + '</b><br><span class="bp-num">' + esc(l.empId) + '</span>' + (typeof b === 'number' ? '<br><span class="bp-muted">' + num(b) + ' days left</span>' : ''); } }, { name: 'leaveType' }, { name: 'from' }, { name: 'to' }, { name: 'days', num: true, edit: l => l.status === 'Pending' ? {} : false }, { name: 'reason', edit: l => l.status === 'Pending' ? {} : false }, { name: 'status', html: l => tag({ Approved: 'ok', Rejected: 'bad' }[l.status] || 'warn', l.status) + (l.decidedBy ? '<br><small>' + esc(l.decidedBy) + '</small>' : '') }],
      actions: l => (l.status === 'Pending' ? [['Approve', (x, b) => S.busy(b, () => approve(l))], ['Reject', () => W.ask('Reject ' + (l.leaveId || 'the request'), 'The request of ' + H.nameOf(l.empId) + ' stays in the list as rejected.', 'Reject', async why => U.outcome((await W.send([['Leaves', 'update', { status: 'Rejected' }, { recordId: l.recordId, reason: why }]]))[0], 'The decision'))]] : []).concat([['Cancel', () => W.cancel('Leaves', l, l.status === 'Approved' ? 'The leave marks of these days leave the muster as well.' : '')]]) })
  });
  const leaves = () => S.newest(live('Leaves').filter(l => (!$('lv-state').value || l.status === $('lv-state').value) && W.matches($('lv-find').value, l.leaveId, l.empId, H.nameOf(l.empId), l.leaveType)), 'from');
  function approve(l) {
    const w = H.employee(l.empId), b = w && COUNTED.includes(l.leaveType) ? balance(w, String(l.from).slice(0, 4)) : null, go = async () => { const a = await W.send([['Leaves', 'update', { status: 'Approved' }, { recordId: l.recordId }]]); return a[0].state === 'saved' ? 'The leave is approved and the days are marked in the muster.' : U.outcome(a[0], 'The decision'); };
    if (b === null || b >= l.days) return go();
    W.ask('Not enough leave left', w.name + ' has ' + num(b) + (b === 1 ? ' day' : ' days') + ' left and asks for ' + num(l.days) + '. You can still approve it, or reject it and enter leave without pay.', 'Approve anyway', go, { noReason: true, calm: true });
  }
})(self);
