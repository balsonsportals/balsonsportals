/* BALSONS v2027 HR Portal: Contract Employees. Contractors, work orders, workers, man-days, bills, advances and the statement. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, H = B.hr, C = root.BALSONS_CHECKS, Y = root.BALSONS_PAYROLL;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, live = S.live, num = S.num, days = S.days, button = S.button, card = S.card, today = () => C.todayIndia();
  const AGREED = ['Approved', 'Part paid', 'Paid'], OPEN = ['Draft', 'Returned'], rs = n => typeof n === 'number' ? '\u20b9 ' + num(n) : tag('tbd', 'TBD');
  const FILES = ['Labour licence', 'Insurance policy', 'GST certificate', 'PAN', 'Agreement', 'Other'];
  const order = id => R.find('Work_Orders', 'workOrderId', id), orderName = id => { const o = order(id); return o ? o.number : id || '\u2014'; };
  const workersOf = con => live('Employees').filter(e => e.category === 'Contract' && e.contractorId === con && e.status === 'Active');
  const billed = id => Y.paise(live('Contract_Bills').filter(b => b.workOrderId === id).reduce((n, b) => n + (b.amount || 0), 0));
  const paidOf = b => Y.paise((Array.isArray(b.payments) ? b.payments : []).reduce((n, p) => n + p.amount, 0));
  const conPick = (id, label, all) => S.pick(id, label || 'Contractor', [['', all || 'All contractors']].concat(live('Contractors').filter(c => c.contractorId).map(c => [c.contractorId, c.agency])), sel.con);
  const sel = { con: '', wo: '', from: '', to: '' };

  // ---------------------------------------------------------------- Dates and limits that need attention
  const word = d => d < 0 ? 'Expired' : d <= 7 ? 'Within 7 days' : d <= 15 ? 'Within 15 days' : 'Within 30 days';
  H.contractDates = function () {
    return C.watchList(live).filter(x => x.table === 'Contractors' || x.table === 'Work_Orders').map(x => x.table === 'Contractors'
      ? { days: x.days, date: x.date, title: x.rec.agency, id: x.id, what: x.field === 'licenceExpiry' ? 'Labour licence' : 'Insurance', open: () => S.run('contract:contractors') }
      : { days: x.days, date: x.date, title: H.agency(x.rec.contractorId), id: x.id, what: 'Work order ' + x.rec.number + ' ends', open: () => S.run('contract:orders') });
  };
  function limits() {
    const out = [];
    live('Contractors').forEach(c => { const n = workersOf(c.contractorId).length; if (c.contractorId && c.status !== 'Ended' && typeof c.headcountLimit === 'number' && n > c.headcountLimit) out.push(['bad', c.agency + ' has ' + n + ' active workers. The limit is ' + c.headcountLimit + '.']); });
    live('Work_Orders').forEach(o => { if (o.status !== 'Active' || !(o.value > 0)) return; const p = billed(o.workOrderId) / o.value * 100; if (p >= 80) out.push([p > 100 ? 'bad' : 'warn', o.number + ' of ' + H.agency(o.contractorId) + ' has used ' + Math.round(p) + '% of its value.']); });
    return out;
  }

  // ---------------------------------------------------------------- Frame of the tab
  const SECTIONS = [['Contractors', 'contractors'], ['Work orders', 'orders'], ['Workers', 'workers'], ['Muster and man-days', 'muster'], ['Bills', 'bills'], ['Advances', 'advances'], ['Statement', 'statement']], PART = {};
  let part = 'contractors', needs = false;   // needs: the list of dates stands open
  S.add('contract', 'Contract Employees', {
    open: (el, arg) => {
      const a = String(arg || '').split(':'); if (PART[a[0]]) part = a[0];
      el.innerHTML = H.workTabs('contract') + S.tabs(SECTIONS.map(s => [s[0], 'contract:' + s[1]]), 'contract:' + part) + '<div id="k-alerts"></div><div class="ad-view" id="k"></div>';
      PART[part].open($('k'), a.slice(1).join(':'));
    },
    draw: () => {
      const l = H.contractDates().filter(x => x.days <= 30), m = limits();
      const late = l.filter(x => x.days < 0).length;
      $('k-alerts').innerHTML = l.length || m.length ? '<details class="bp-note warn hr-need"' + (needs ? ' open' : '') + '><summary><b>Needs attention: ' + (l.length + m.length) + '</b>' + (late ? ' ' + tag('bad', late + ' expired') : '') + '</summary><ul class="bp-list">' + l.slice(0, 8).map(x => '<li>' + tag(x.days < 0 ? 'bad' : 'warn', word(x.days)) + ' ' + esc(x.what) + (x.what.startsWith('Work order') ? ' (' : ' of ') + esc(x.title) + (x.what.startsWith('Work order') ? ')' : '') + ', ' + esc(P.dmy(x.date)) + '</li>').join('') + m.map(x => '<li>' + tag(x[0], x[0] === 'bad' ? 'Above the limit' : 'Nearly used') + ' ' + esc(x[1]) + '</li>').join('') + '</ul></details>' : '';
      const box = $('k-alerts').firstElementChild; if (box) box.ontoggle = () => { needs = box.open; };
      refill(); PART[part].draw();
    }
  });
  /** A screen can be opened before the records of a new device have arrived. Its lists of contractors and work orders are then filled here. What is chosen stays chosen. */
  function refill() {
    const cons = live('Contractors').filter(c => c.contractorId).map(c => [c.contractorId, c.agency]), orders_ = live('Work_Orders').filter(o => o.workOrderId && o.status === 'Active').map(o => [o.workOrderId, o.number + ' (' + H.agency(o.contractorId) + ')']);
    const fill = (el, l) => { if (!el || el === document.activeElement || el.options.length !== 1 || !l.length) return false; el.insertAdjacentHTML('beforeend', l.map(o => '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>').join('')); return true; };
    ['ko-con', 'kb-con', 'ka-con'].forEach(id => fill($(id), cons)); if ($('ka')) fill($('ka').querySelector('[name=contractorId]'), H.contractors().slice(1));
    if (fill($('ks-con'), cons)) $('ks-con').value = sel.con = sel.con || cons[0][0];
    if (fill($('cm-wo'), orders_)) $('cm-wo').value = sel.wo = sel.wo || orders_[0][0];
  }

  // ---------------------------------------------------------------- Contractors
  const conGroups = [['Agency', ['agency', 'contact', 'phone', 'address', 'headcountLimit', 'status']], ['Tax and registration', ['gstin', 'pan', 'pfCode', 'esicCode']], ['Licence and insurance', ['licenceNo', 'licenceExpiry', 'insuranceExpiry']]];
  const editCon = (c, given) => W.record({ table: 'Contractors', rec: c || null, data: c ? null : Object.assign({ status: 'Active' }, given), title: c ? c.contractorId + ' ' + c.agency : 'New contractor', what: 'The contractor', groups: conGroups, options: { headcountLimit: { hint: 'The Gate warns when more workers come in.' } } });
  const conDocs = id => live('Vault_Documents').filter(d => d.reference === id && d.department === 'hr').sort((a, b) => String(b.createdAt || 'z').localeCompare(String(a.createdAt || 'z')));
  function conFiles(c) {
    U.openWindow('Documents of ' + c.agency, '<form class="ad-filter">' + S.pick('kd-kind', 'Document', FILES) + U.field('kd-exp', 'Valid until (if any)', { type: 'date', required: false }) + '<label class="bp-btn">Add file<input type="file" class="bp-hide" id="kd-file" accept="image/*,application/pdf"></label></form><div id="kd"></div>', box => {
      const draw = () => { const l = conDocs(c.contractorId); $('kd').innerHTML = l.length ? '<div class="hr-files">' + l.map(d => '<div><b>' + esc(d.category || d.title) + '</b><span>' + (d.expiry ? S.expiry(d.expiry) : tag('ok', 'Saved')) + '</span><span class="bp-muted">' + esc(when(d.createdAt)) + '</span><button type="button" class="bp-mini" data-open="' + esc(d.recordId) + '">Open</button></div>').join('') + '</div>' : '<p class="bp-empty">No document is saved for this contractor.</p>'; $('kd').querySelectorAll('[data-open]').forEach(b => { b.onclick = () => U.openFile(b, b.dataset.open); }); };
      $('kd-file').onchange = async e => {
        const f = e.target.files[0]; U.clean(); if (!f) return; e.target.value = ''; U.toast('Saving the file\u2026');
        try { const k = $('kd-kind').value, r = await R.upload(await U.shrink(f), { folder: 'contract', title: k + ' of ' + c.agency, reference: c.contractorId, category: k, expiry: U.val('kd-exp') }); if (r.state === 'refused') { await R.remove(r.code, true); throw X.fail('BAD_INPUT', r.error); } U.toast(U.outcome(r, 'The file')); await R.sync(); } catch (x) { U.toast(x.message); }
        if (box.isConnected) draw();
      };
      draw();
    });
  }
  PART.contractors = {
    open: el => {
      el.innerHTML = '<div id="kc-new"></div>' + card('Contractors', '<div class="bp-row">' + button('kc-add', 'Add a contractor', '') + button('kc-csv', 'Export CSV') + '</div>' + S.search('kc-find', 'Search', S.pick('kc-state', 'Status', [['', 'All'], 'Active', 'To complete', 'Hold', 'Ended'])) + '<div id="kc-list"></div>', '', 'contractors');
      S.redraw('kc-find', 'kc-state'); $('kc-add').onclick = () => editCon(null);
      $('kc-csv').onclick = () => W.csv('Contractors', W.csvCols('Contractors', ['contractorId', 'agency', 'contact', 'address', 'gstin', 'licenceNo', 'licenceExpiry', 'pfCode', 'esicCode', 'insuranceExpiry', 'headcountLimit', 'status']).concat([['Active Workers', c => workersOf(c.contractorId).length]]), cons());
    },
    draw: () => {
      const d = live('Agency_Drafts').filter(a => a.status === 'Sent to HR' && !live('Contractors').some(c => c.agencyDraftId === a.agencyDraftId));
      $('kc-new').innerHTML = d.length ? card('From the Main Gate, to complete (' + d.length + ')', '<ul class="bp-list">' + d.map((a, i) => '<li class="bp-row"><span style="flex:1"><b>' + esc(a.agency) + '</b><br><span class="bp-muted">' + esc([a.contact, a.phone, a.workOrder && 'work order ' + a.workOrder, a.validUntil && 'valid until ' + P.dmy(a.validUntil), typeof a.headcountLimit === 'number' && a.headcountLimit + ' workers', a.scope].filter(Boolean).join(', ')) + '</span></span><button type="button" class="bp-btn soft" data-i="' + i + '">Complete</button></li>').join('') + '</ul>') : '';
      $('kc-new').querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { const a = d[b.dataset.i]; editCon(null, { agency: a.agency, contact: a.contact, phone: a.phone, headcountLimit: a.headcountLimit, agencyDraftId: a.agencyDraftId }); }; });
      W.grid($('kc-list'), { table: 'Contractors', rows: cons(), empty: 'No contractor yet.', cols: [{ name: 'contractorId', html: c => '<span class="bp-num">' + esc(c.contractorId || 'No number yet') + '</span>' }, { name: 'agency', edit: true }, { name: 'contact', edit: true }, { name: 'licenceExpiry', edit: true, html: c => S.expiry(c.licenceExpiry) }, { name: 'insuranceExpiry', edit: true, html: c => S.expiry(c.insuranceExpiry) }, { name: 'headcountLimit', label: 'Workers / limit', num: true, edit: true, html: c => { const n = workersOf(c.contractorId).length; return (typeof c.headcountLimit === 'number' && n > c.headcountLimit ? tag('bad', n + ' / ' + c.headcountLimit) : n + ' / ' + (c.headcountLimit === '' || c.headcountLimit === undefined ? 'no limit' : c.headcountLimit)); } }, { name: 'status', edit: { options: ['Active', 'To complete', 'Hold', 'Ended'] }, html: c => tag(c.status === 'Active' ? 'ok' : 'warn', c.status) }],
        actions: c => !c.contractorId ? [] : [['Edit', () => editCon(c)], ['Documents', () => conFiles(c)], ['Statement', () => { sel.con = c.contractorId; S.run('contract:statement'); }], ['History', () => W.history('Contractors', c)], ['Cancel', () => W.cancel('Contractors', c)]] });
    }
  };
  const cons = () => S.newest(live('Contractors').filter(c => (!$('kc-state').value || c.status === $('kc-state').value) && W.matches($('kc-find').value, c.contractorId, c.agency, c.contact, c.gstin)));

  // ---------------------------------------------------------------- Work orders and rates by trade
  const editOrder = o => W.record({ table: 'Work_Orders', rec: o || null, data: o ? null : { status: 'Active', site: P.letterhead().site, contractorId: sel.con }, title: o ? 'Work order ' + o.number : 'New work order', what: 'The work order', groups: [['Work order', (o ? [] : ['contractorId']).concat(['number', 'scope', 'site', 'start', 'end', 'status'])], ['Value and tax', ['value', 'taxTreatment', 'retentionPercent']]], options: { contractorId: { options: H.contractors() }, value: { hint: 'Without tax. A bill above this value needs the approval of Admin.' }, taxTreatment: { hint: 'Ask your accountant if you are not sure.' } } });
  function rates(o) {
    U.openWindow('Rates of work order ' + o.number, '<div id="kr"></div><form id="kr-f"><h3 class="bp-group">Add a rate</h3><div class="ad-fields">' + W.input('Work_Order_Rates', 'trade', { list: S.names('Employees', 'trade') }) + W.input('Work_Order_Rates', 'rate', { label: 'Rate for one man-day' }) + W.input('Work_Order_Rates', 'otRate', { label: 'Rate for one overtime hour' }) + W.input('Work_Order_Rates', 'startDate', { value: o.start || today() }) + '</div><p class="bp-muted">A new price gets a new line with its own start date. Bills that were made before keep the old price.</p><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Add the rate</button></form>', box => {
      const draw = () => W.grid($('kr'), { table: 'Work_Order_Rates', rows: live('Work_Order_Rates').filter(r => r.workOrderId === o.workOrderId).sort((a, b) => a.trade.localeCompare(b.trade) || String(b.startDate).localeCompare(a.startDate)), empty: 'No rate is agreed yet. Man-days cannot be billed without one.', cols: [{ name: 'trade' }, { name: 'rate', num: true, edit: true }, { name: 'otRate', num: true, edit: true }, { name: 'startDate' }], actions: r => [['Cancel', () => W.cancel('Work_Order_Rates', r)]] });
      W.form($('kr-f'), { what: 'The rate', build: () => [['Work_Order_Rates', 'create', Object.assign(W.read($('kr-f'), 'Work_Order_Rates', ['trade', 'rate', 'otRate', 'startDate']), { workOrderId: o.workOrderId })]], done: () => draw() });
      draw(); const fresh = () => { if (box.isConnected && $('kr')) draw(); else X.off('records', fresh); }; X.on('records', fresh);
    }, { wide: true });
  }
  PART.orders = {
    open: el => { el.innerHTML = card('Work orders', '<div class="bp-row">' + button('ko-add', 'Add a work order', '') + button('ko-csv', 'Export CSV') + '</div>' + S.search('ko-find', 'Search', conPick('ko-con') + S.pick('ko-state', 'Status', [['Active', 'Active'], ['', 'All'], ['Closed', 'Closed']])) + '<div id="ko-list"></div>', '', 'orders'); S.redraw('ko-find', 'ko-state'); $('ko-con').onchange = () => { sel.con = $('ko-con').value; S.draw(); }; $('ko-add').onclick = () => { if (!live('Contractors').some(c => c.contractorId && c.status !== 'Ended')) { U.toast('Add the contractor first.'); return; } editOrder(null); }; $('ko-csv').onclick = () => W.csv('Work_Orders', W.csvCols('Work_Orders', ['workOrderId', 'number']).concat([['Contractor', o => H.agency(o.contractorId)]], W.csvCols('Work_Orders', ['scope', 'site', 'start', 'end', 'value', 'taxTreatment', 'retentionPercent', 'status']), [['Billed', o => billed(o.workOrderId)]]), orders()); },
    draw: () => W.grid($('ko-list'), { table: 'Work_Orders', rows: orders(), empty: 'No work order matches.', cols: [{ name: 'number', edit: true, html: o => '<b>' + esc(o.number) + '</b><br><span class="bp-num">' + esc(o.workOrderId || 'No number yet') + '</span>' }, { name: 'contractorId', html: o => esc(H.agency(o.contractorId)) }, { name: 'scope', edit: true }, { name: 'end', edit: true, html: o => S.expiry(o.end) }, { name: 'value', num: true, edit: true, html: o => typeof o.value === 'number' ? rs(o.value) : tag('tbd', 'TBD') }, { name: 'used', label: 'Billed', num: true, html: o => { const u = billed(o.workOrderId), p = o.value > 0 ? Math.round(u / o.value * 100) : null; return rs(u) + (p === null ? '' : '<br>' + tag(p > 100 ? 'bad' : p >= 80 ? 'warn' : 'ok', p + '%')); } }, { name: 'left', label: 'Left', num: true, html: o => typeof o.value === 'number' ? rs(Y.paise(o.value - billed(o.workOrderId))) : '' }, { name: 'status', html: o => tag(o.status === 'Active' ? 'ok' : '', o.status) }],
      actions: o => !o.workOrderId ? [] : [['Rates (' + live('Work_Order_Rates').filter(r => r.workOrderId === o.workOrderId).length + ')', () => rates(o)], ['Edit', () => editOrder(o)], ['Muster', () => { sel.wo = o.workOrderId; S.run('contract:muster'); }], ['History', () => W.history('Work_Orders', o)], ['Cancel', () => W.cancel('Work_Orders', o)]] })
  };
  const orders = () => S.newest(live('Work_Orders').filter(o => (!sel.con || o.contractorId === sel.con) && (!$('ko-state').value || o.status === $('ko-state').value) && W.matches($('ko-find').value, o.workOrderId, o.number, o.scope, H.agency(o.contractorId))));

  // ---------------------------------------------------------------- Workers: the same directory as for own staff
  const people = H.directory('Contract');
  PART.workers = { open: (el, arg) => { el.innerHTML = card('Contract workers', people.html(arg), '', 'workers'); people.wire(arg); }, draw: () => people.draw('') };

  // ---------------------------------------------------------------- Muster and man-days
  let ctx = { closed: {}, orders: {}, marks: {} }, view = 'month';
  const readCtx = () => { ctx = { closed: {}, orders: {}, marks: {} }; live('Work_Orders').forEach(o => { ctx.orders[o.workOrderId] = o; }); R.list('Contract_Muster').forEach(m => { if (m.mark) ctx.marks[m.empId + '|' + m.date] = m.workOrderId; if (m.period) (ctx.closed[m.workOrderId] = ctx.closed[m.workOrderId] || {})[m.period] = true; }); };
  const inPeriod = (id, d) => Object.keys(ctx.closed[id] || {}).find(p => { const x = p.split(' to '); return d >= x[0] && d <= x[1]; });
  const muster = H.contractMuster = H.muster({ id: 'cm', table: 'Contract_Muster', marks: ['P', 'HD', 'A'], what: 'Contract_Muster', extra: w => ({ workOrderId: w.workOrderId, trade: w.trade }),
    workers: (from, to) => { const had = {}; if (sel.wo) Object.entries(ctx.marks).forEach(([k, o]) => { const p = k.split('|'); if (o === sel.wo && p[1] >= from && p[1] <= to) had[p[0]] = true; }); return live('Employees').filter(w => w.category === 'Contract' && w.status !== 'Hold' && (!sel.wo || w.workOrderId === sel.wo || had[w.empId]) && !(w.joinDate && w.joinDate > to) && !(w.exitDate && w.exitDate < from) && !(w.status === 'Exited' && !w.exitDate)); },
    lock: (w, d) => {
      const on = ctx.marks[w.empId + '|' + d] || w.workOrderId, o = ctx.orders[on];
      if (!on || !o) return 'No work order. Choose one in the record of the worker.';
      if (sel.wo && on !== sel.wo) return 'On this day the worker is on work order ' + o.number + '.';
      const p = inPeriod(on, d); if (p) return 'Closed period ' + p + '.';
      return o.status === 'Closed' || (o.start && d < o.start) || (o.end && d > o.end) ? 'Work order ' + o.number + ' does not cover this day.' : '';
    } });
  /** Man-days and overtime by trade, from the marks of one work order between two days. */
  function byTrade(wo, from, to) {
    const t = {}; live('Contract_Muster').forEach(m => { if (m.workOrderId !== wo || !m.mark || m.date < from || m.date > to) return; const k = m.trade || 'No trade', x = t[k] = t[k] || { who: new Set(), P: 0, HD: 0, A: 0, ot: 0 }; x.who.add(m.empId); x[m.mark]++; x.ot += m.otHours || 0; });
    return Object.entries(t).sort((a, b) => a[0].localeCompare(b[0])).map(([k, x]) => ({ trade: k, workers: x.who.size, P: x.P, HD: x.HD, A: x.A, manDays: x.P + x.HD / 2, ot: x.ot }));
  }
  const total = (l, k) => Y.paise(l.reduce((n, x) => n + x[k], 0)), HEADS = ['Trade', 'Workers', 'Present', 'Half days', 'Absent', 'Man-days', 'Overtime hours'];
  PART.muster = {
    open: (el, arg) => {
      if (arg === 'day' || arg === 'month') view = arg;
      const list = live('Work_Orders').filter(o => o.workOrderId && (o.status === 'Active' || o.workOrderId === sel.wo)); if (!list.some(o => o.workOrderId === sel.wo)) sel.wo = list.length ? list[0].workOrderId : '';
      el.innerHTML = S.tabs([['Whole month', 'contract:muster:month'], ['One day', 'contract:muster:day']], 'contract:muster:' + view) + card('Muster of contract workers', S.pick('cm-wo', 'Work order', list.map(o => [o.workOrderId, o.number + ' (' + H.agency(o.contractorId) + ')']).concat([['', 'All work orders']]), sel.wo) + muster[view].html(), button('cm-csv', 'Muster CSV'), 'contract-muster') + '<div class="ad-two">' + card('Man-days by trade', '<div id="cm-trade"></div>') + card('Close a period', '<div id="cm-close"></div>', '', 'contract-muster') + '</div>';
      readCtx(); muster[view].wire(); $('cm-wo').onchange = () => { sel.wo = $('cm-wo').value; S.draw(); }; $('cm-csv').onclick = () => { if (view === 'day') muster.state.month = muster.state.date.slice(0, 7); muster.csv([['Work Order', w => orderName(w.workOrderId)], ['Contractor', w => H.agency(w.contractorId)]]); };
    },
    draw: () => {
      readCtx(); muster[view].draw();
      const m = view === 'day' ? muster.state.date.slice(0, 7) : muster.state.month, from = m + '-01', to = Y.monthEnd(m), o = order(sel.wo);
      const l = o ? byTrade(sel.wo, from, to) : [];
      $('cm-trade').innerHTML = !o ? '<p class="bp-empty">Choose one work order.</p>' : !l.length ? '<p class="bp-empty">No man-day in ' + esc(P.monthName(m)) + '.</p>' : '<p class="bp-muted">' + esc(P.monthName(m)) + '. A half day counts 0.5.</p><div class="bp-grid-wrap"><table class="bp-grid"><thead><tr>' + HEADS.map((h, i) => '<th' + (i ? ' class="num"' : '') + '>' + h + '</th>').join('') + '</tr></thead><tbody>' + l.concat([{ trade: 'Total', workers: total(l, 'workers'), P: total(l, 'P'), HD: total(l, 'HD'), A: total(l, 'A'), manDays: total(l, 'manDays'), ot: total(l, 'ot') }]).map(x => '<tr>' + [x.trade, x.workers, x.P, x.HD, x.A, x.manDays, x.ot].map((v, i) => '<td data-label="' + HEADS[i] + '"' + (i ? ' class="num"' : '') + '>' + (x.trade === 'Total' ? '<b>' : '') + esc(i ? num(v) : v) + (x.trade === 'Total' ? '</b>' : '') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
      const box = $('cm-close'); if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
      const periods = Object.keys(ctx.closed[sel.wo] || {}).sort().reverse(), bill = p => live('Contract_Bills').find(b => b.workOrderId === sel.wo && b.period === p);
      const again = S.keepTyped(box, sel.wo + from);
      box.innerHTML = !o ? '<p class="bp-empty">Choose one work order.</p>' : (!H.isHr() ? '<p class="bp-muted">HR closes a period and makes the bill. You can look at everything here.</p>' : '<form id="cm-f"><p>Closing fixes the man-days, so that the contractor can sign them and a bill can be made.</p><div class="bp-two">' + U.field('cm-from', 'First day', { type: 'date', value: from }) + U.field('cm-to', 'Last day', { type: 'date', value: to > today() ? today() : to }) + '</div><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Close the period</button></form>') + (periods.length ? '<h3>Closed periods</h3><ul class="bp-list">' + periods.map((p, i) => { const b = bill(p), d = p.split(' to '); return '<li><b>' + esc(P.dmy(d[0]) + ' to ' + P.dmy(d[1])) + '</b>, ' + num(total(byTrade(sel.wo, d[0], d[1]), 'manDays')) + ' man-days' + (b ? ' ' + tag('ok', b.billId) : '') + '<div class="bp-row" style="margin-top:6px"><button type="button" class="bp-mini" data-p="' + i + '" data-a="sheet">Muster sheet</button>' + (b ? '<button type="button" class="bp-mini" data-p="' + i + '" data-a="open">Open the bill</button>' : !H.isHr() ? '' : '<button type="button" class="bp-mini" data-p="' + i + '" data-a="bill">Make the bill</button><button type="button" class="bp-mini" data-p="' + i + '" data-a="again">Open the period again</button>') + '</div></li>'; }).join('') + '</ul>' : '');
      if (!o) return;
      again();
      if ($('cm-f')) U.onSubmit($('cm-f'), $('cm-f').querySelector('.bp-msg'), async () => { try { const r = await S.direct('closeMuster', { workOrderId: sel.wo, from: U.val('cm-from'), to: U.val('cm-to') }); S.typedDone(box); document.activeElement.blur(); S.draw(); U.toast('Closed: ' + r.period + '. Print the muster sheet for the signature.'); } catch (e) { throw X.fail(e.code || 'BAD_INPUT', S.problem(e, 'Closing a period')); } });
      box.querySelectorAll('[data-p]').forEach(b => { const p = periods[b.dataset.p]; b.onclick = { sheet: () => sheet(o, p), open: () => showBill(bill(p).recordId), bill: () => S.busy(b, () => makeBill(o, p)), again: () => W.ask('Open ' + p + ' again', 'The marks of this period can then be changed. A muster sheet that was signed is no longer valid.', 'Open the period', async why => { await S.direct('reopenMuster', { workOrderId: sel.wo, period: p, reason: why }); return 'The period is open again.'; }) }[b.dataset.a]; });
    }
  };
  /** The muster sheet for the signature of the contractor. */
  function sheet(o, period) {
    const d = period.split(' to '), dates = Y.dates(d[0], d[1]), at = {}; live('Contract_Muster').forEach(m => { if (m.workOrderId === o.workOrderId && m.period === period && m.mark) (at[m.empId] = at[m.empId] || {})[m.date] = m; });
    const l = Object.keys(at).map(id => ({ id: id, name: H.nameOf(id), trade: Object.values(at[id])[0].trade, m: at[id] })).sort((a, b) => a.name.localeCompare(b.name)), t = byTrade(o.workOrderId, d[0], d[1]), days_ = x => dates.reduce((n, k) => n + ((x.m[k] || {}).manDay || 0), 0), ot = x => dates.reduce((n, k) => n + ((x.m[k] || {}).otHours || 0), 0);
    P.show({ page: 'A4 landscape', title: 'Muster sheet', reference: 'MUSTER-' + o.workOrderId + '-' + d[0], css: P.REPORT_CSS + '.ms{font-size:8px;margin-bottom:10px}.ms th,.ms td{padding:2px;text-align:center;border:1px solid #94a3b8}.ms td:first-child,.ms td:nth-child(2){text-align:left}.sg{display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;margin-top:46px;font-size:10px}.sg div{border-top:1px solid #111;padding-top:4px}',
      html: P.page('Muster and man-days of contract workers', H.agency(o.contractorId) + ' \u00b7 work order ' + o.number + ' \u00b7 ' + P.dmy(d[0]) + ' to ' + P.dmy(d[1])) + '<table class="ms"><thead><tr><th>Worker</th><th>Trade</th>' + dates.map(k => '<th>' + Number(k.slice(8)) + '</th>').join('') + '<th>Man-days</th><th>OT h</th></tr></thead><tbody>' + l.map(x => '<tr><td><b>' + esc(x.name) + '</b> ' + esc(x.id) + '</td><td>' + esc(x.trade) + '</td>' + dates.map(k => { const m = x.m[k]; return '<td>' + (m ? m.mark + (m.otHours ? '<br>+' + m.otHours : '') : '') + '</td>'; }).join('') + '<td><b>' + num(days_(x)) + '</b></td><td>' + num(ot(x)) + '</td></tr>').join('') + '</tbody></table>' + P.table(HEADS, t.map(x => [x.trade, x.workers, x.P, x.HD, x.A, num(x.manDays), num(x.ot)]).concat([['Total', total(t, 'workers'), total(t, 'P'), total(t, 'HD'), total(t, 'A'), num(total(t, 'manDays')), num(total(t, 'ot'))]]), 'None') + '<p style="font-size:9px">P present, HD half day (0.5), A absent, +n overtime hours.</p><div class="sg"><div>For the contractor: name, signature, date</div><div>Site engineer: name, signature, date</div><div>HR: name, signature, date</div></div>' });
  }

  // ---------------------------------------------------------------- Bills
  const BILL_TAG = { Draft: 'warn', Checked: 'warn', Returned: 'bad', Approved: 'ok', 'Part paid': 'ok', Paid: 'ok' }, BILL_WORD = { Checked: 'Checked, with Admin' };
  async function makeBill(o, period, lump) { const r = await S.direct('makeBill', { workOrderId: o.workOrderId, period: period, lumpSum: !!lump }); showBill(r.rows[0][1].recordId); return 'Bill ' + r.bill + ' was made as a draft.'; }
  function newBill() {
    const list = live('Work_Orders').filter(o => o.workOrderId && (!sel.con || o.contractorId === sel.con)); if (!list.length) { U.toast('Add a work order first.'); return; }
    readCtx(); const open = list.flatMap(o => Object.keys(ctx.closed[o.workOrderId] || {}).filter(p => !live('Contract_Bills').some(b => b.workOrderId === o.workOrderId && b.period === p)).map(p => [o, p]));
    U.openWindow('Make a bill', '<h3 class="bp-group">From closed man-days</h3>' + (open.length ? '<ul class="bp-list">' + open.map((x, i) => '<li class="bp-row"><span style="flex:1"><b>' + esc(x[0].number) + '</b> ' + esc(H.agency(x[0].contractorId)) + '<br><span class="bp-muted">' + esc(x[1]) + '</span></span><button type="button" class="bp-btn soft" data-i="' + i + '">Make the bill</button></li>').join('') + '</ul>' : '<p>No closed period is waiting for a bill. Close one under Muster and man-days.</p>') + '<form><h3 class="bp-group">For lump-sum or measured work</h3>' + S.pick('nb-wo', 'Work order', list.map(o => [o.workOrderId, o.number + ' (' + H.agency(o.contractorId) + ')'])) + U.field('nb-for', 'What the bill is for', { max: 60, placeholder: 'Stage 1, foundation bolts' }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Make an empty bill</button></form>', box => {
      box.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => S.busy(b, () => makeBill(open[b.dataset.i][0], open[b.dataset.i][1])); });
      U.onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => { try { U.toast(await makeBill(order($('nb-wo').value), U.val('nb-for'), true)); } catch (e) { throw X.fail(e.code || 'BAD_INPUT', S.problem(e, 'Making a bill')); } });
    });
  }
  /** The sums of a bill in the order in which they are read. */
  const parts = b => [['Amount of the work', b.amount, 1], ['GST' + (typeof b.gstPercent === 'number' ? ' (' + b.gstPercent + '%)' : ''), typeof b.gstPercent === 'number' ? b.gst : null, 1], ['Tax deducted' + (typeof b.tdsPercent === 'number' ? ' (' + b.tdsPercent + '%)' : ''), typeof b.tdsPercent === 'number' ? b.tds : null, -1], ['Retention (' + (b.retentionPercent || 0) + '%)', b.retention, -1], ['Advance recovery', b.recovery || 0, -1], ['Other deductions', b.otherDeductions || 0, -1]];
  function showBill(id) {
    const get = () => R.list('Contract_Bills').find(b => b.recordId === id), b0 = get(); if (!b0) return;
    U.openWindow('Bill ' + b0.billId, '<div id="kb"></div>', box => {
      const change = async (data, what) => { const a = await W.send([['Contract_Bills', 'update', data, { recordId: id }]]); return U.outcome(a[0], what); };
      const draw = () => {
        const b = get(), o = order(b.workOrderId) || {}, open = OPEN.includes(b.status), agreed = AGREED.includes(b.status), l = live('Bill_Lines').filter(x => x.billId === b.billId), on = document.activeElement; if (box.querySelector('.bp-editing') || (on && on.tagName === 'INPUT' && box.contains(on))) return;
        const over = o.value > 0 && billed(o.workOrderId) > o.value;
        const again = S.keepTyped($('kb'), b.status);
        $('kb').innerHTML = '<p>' + tag(BILL_TAG[b.status], BILL_WORD[b.status] || b.status) + W.state(b) + ' <b>' + esc(H.agency(b.contractorId)) + '</b>, work order ' + esc(o.number || b.workOrderId) + ', ' + esc(b.period) + '</p>' + (b.status === 'Returned' ? '<div class="bp-note bad">Returned by Admin: ' + esc(b.note || 'no reason') + '</div>' : '') + (over ? '<div class="bp-note warn">With this bill the work order is above its value of ' + rs(o.value) + '. Admin decides about it.</div>' : '') + '<div id="kb-lines"></div>' +
          (open ? '<details><summary class="bp-link">Add a line for lump-sum or measured work</summary><form id="kb-add"><div class="ad-fields">' + W.input('Bill_Lines', 'trade', { label: 'Work', required: true }) + W.input('Bill_Lines', 'amount', { required: true }) + '</div><div class="bp-msg" role="alert"></div><button class="bp-btn soft" type="submit">Add the line</button></form></details><form id="kb-f"><h3 class="bp-group">Tax and deductions</h3><div class="ad-fields">' + ['gstPercent', 'tdsPercent', 'retentionPercent', 'recovery', 'otherDeductions'].map(n => W.input('Contract_Bills', n, { id: 'kb-' + n, value: b[n] })).join('') + '</div><div class="bp-msg" role="alert"></div><button class="bp-btn soft" type="submit">Work the bill out again</button></form><div id="kb-old" class="bp-note warn" hidden></div>' : '') +
          '<table class="bp-grid hr-sum" style="margin-top:14px"><tbody>' + parts(b).map(x => '<tr><td>' + esc(x[0]) + '</td><td class="num">' + (x[2] < 0 && x[1] ? '\u2212 ' : '') + rs(x[1] === null ? undefined : x[1]) + '</td></tr>').join('') + '<tr><td><b>To be paid</b></td><td class="num"><b>' + rs(typeof b.gstPercent === 'number' && typeof b.tdsPercent === 'number' ? b.net : undefined) + '</b></td></tr>' + (agreed ? '<tr><td>Paid so far</td><td class="num">' + rs(paidOf(b)) + '</td></tr><tr><td><b>Still to pay</b></td><td class="num"><b>' + rs(Y.paise(b.net - paidOf(b))) + '</b></td></tr>' : '') + '</tbody></table>' +
          ((b.payments || []).length ? '<h3>Payments</h3><ul class="bp-list">' + b.payments.map(p => '<li>' + esc(P.dmy(p.date)) + ': <b>\u20b9 ' + num(p.amount) + '</b> ' + esc(p.method || '') + ', reference ' + esc(p.reference) + '</li>').join('') + '</ul>' : '') +
          '<div class="bp-row hr-gap">' + (open ? button('kb-go', 'Checked, send to Admin', '') : '') + (b.status === 'Checked' ? button('kb-back', 'Take back') : '') + (agreed && b.status !== 'Paid' ? button('kb-pay', 'Note a payment', '') : '') + button('kb-print', 'Print') + (agreed ? '' : button('kb-no', 'Cancel the bill', 'danger')) + '</div>';
        W.grid($('kb-lines'), { table: 'Bill_Lines', rows: l, empty: 'No line yet.', cols: [{ name: 'trade' }, { name: 'manDays', num: true }, { name: 'rate', num: true }, { name: 'otHours', num: true }, { name: 'otRate', num: true }, { name: 'amount', num: true, edit: x => open && typeof x.manDays !== 'number' ? {} : false }], actions: open ? x => typeof x.manDays === 'number' ? [] : [['Remove', async () => { try { await W.send([['Bill_Lines', 'cancel', {}, { recordId: x.recordId, reason: 'Removed from the draft bill' }]]); } catch (e) { U.toast(e.message); } }]] : null });
        again();
        if (open) {
          W.form($('kb-add'), { what: 'The line', build: () => [['Bill_Lines', 'create', Object.assign(W.read($('kb-add'), 'Bill_Lines', ['trade', 'amount']), { billId: b.billId })]], done: () => { document.activeElement.blur(); S.typedDone($('kb-add')); draw(); } });
          const names = ['gstPercent', 'tdsPercent', 'retentionPercent', 'recovery', 'otherDeductions'];
          W.form($('kb-f'), { what: 'The bill', keep: true, build: () => { document.activeElement.blur(); return [['Contract_Bills', 'update', W.read($('kb-f'), 'Contract_Bills', names), { recordId: id }]]; }, done: () => { S.typedDone($('kb-f')); draw(); } });
          const old = () => { const same = names.every(n => $('kb-' + n).value.trim() === String(b[n] === undefined ? '' : b[n])); $('kb-old').hidden = same && !b._waiting; $('kb-old').textContent = same ? 'The bill is being worked out again. The amounts below are still the old ones.' : 'You changed a value above. Press "Work the bill out again" to see the new amounts.'; }; $('kb-f').oninput = old; old();      // the amounts below are not those of the new values yet
          S.act('kb-go', async () => { const v = W.read($('kb-f'), 'Contract_Bills', names); if (v.gstPercent === '') throw X.fail('BAD_INPUT', (o.taxTreatment ? '' : 'The work order does not say how GST is handled. ') + 'Enter the GST %, or 0 if there is none.'); const t = await change(Object.assign(v, { status: 'Checked' }), 'The check'); U.clean(); return /saved/.test(t) ? 'The bill is with Admin for approval. To be paid: ' + rs(get().net) + '.' : t; });
        }
        S.act('kb-back', () => change({ status: 'Draft' }, 'The change'));
        if ($('kb-no')) $('kb-no').onclick = () => W.cancel('Contract_Bills', b, 'The man-days of this period can then be billed again.');
        if ($('kb-pay')) $('kb-pay').onclick = () => payBill(b);
        $('kb-print').onclick = () => P.show(billPaper(b, l, o));
      };
      draw(); const fresh = () => { if (box.isConnected && $('kb') && get()) draw(); else X.off('records', fresh); }; X.on('records', fresh);
    }, { wide: true });
  }
  function payBill(b) {
    const left = Y.paise(b.net - paidOf(b));
    U.openWindow('Payment of ' + b.billId, '<form><p>Still to pay: <b>' + rs(left) + '</b></p><div class="bp-two">' + U.field('kp-date', 'Paid on', { type: 'date', value: today() }) + U.field('kp-sum', 'Amount', { value: left }) + S.pick('kp-how', 'Paid by', ['NEFT', 'RTGS', 'UPI', 'Cheque', 'Cash']) + U.field('kp-ref', 'Bank reference or voucher', { max: 80 }) + '</div><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Note the payment</button></form>', box => {
      U.onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => {
        const sum = Number(U.val('kp-sum').replace(/,/g, '')); if (!(sum > 0)) throw X.fail('BAD_INPUT', 'Enter the amount that was paid.'); if (sum > left + 0.001) throw X.fail('BAD_INPUT', 'Only ' + num(left) + ' is still to be paid.');
        const a = await W.send([['Contract_Bills', 'update', { payments: (b.payments || []).concat([{ date: U.val('kp-date'), amount: sum, method: $('kp-how').value, reference: U.val('kp-ref') }]) }, { recordId: b.recordId }]]); showBill(b.recordId); U.toast(U.outcome(a[0], 'The payment'));
      });
    });
  }
  function billPaper(b, l, o) {
    const m = v => typeof v === 'number' ? v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'TBD', c = R.find('Contractors', 'contractorId', b.contractorId) || {}, agreed = AGREED.includes(b.status);
    return { title: 'Contractor bill', reference: b.billId, css: P.REPORT_CSS + '.rep{font-size:10.5px;margin-bottom:10px}.rep td,.rep th{padding:6px}.sg{display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;margin-top:56px;font-size:10px}.sg div{border-top:1px solid #111;padding-top:4px}.st{display:inline-block;border:2px solid #dc2626;color:#dc2626;font-weight:800;padding:3px 10px;margin-bottom:8px}',
      html: P.page('Contractor bill certificate', b.billId + ' \u00b7 ' + b.period) + (agreed ? '' : '<div class="st">' + (b.status === 'Checked' ? 'CHECKED, NOT YET APPROVED' : 'DRAFT, NOT YET APPROVED') + '</div>') + '<div class="rep-tiles" style="grid-template-columns:repeat(2,1fr)"><div><b>Contractor:</b> ' + esc(c.agency) + ' (' + esc(b.contractorId) + ')<br><b>GSTIN:</b> ' + esc(c.gstin || '\u2014') + '</div><div><b>Work order:</b> ' + esc(o.number) + ' (' + esc(b.workOrderId) + ')<br><b>Scope:</b> ' + esc(o.scope || '\u2014') + '</div></div>' + P.table(['Trade or work', 'Man-days', 'Rate', 'OT hours', 'OT rate', 'Amount'], l.map(x => [x.trade, x.manDays, x.rate === '' ? '' : m(x.rate), x.otHours, x.otRate === '' || x.otRate === undefined ? '' : m(x.otRate), m(x.amount)]), 'No line') + P.table(['', 'Amount (\u20b9)'], parts(b).map(x => [x[0], (x[2] < 0 && x[1] ? '\u2212 ' : '') + m(x[1])]).concat([['To be paid', typeof b.gstPercent === 'number' && typeof b.tdsPercent === 'number' ? m(b.net) : 'TBD']]), '') + (typeof b.net === 'number' && typeof b.gstPercent === 'number' && typeof b.tdsPercent === 'number' ? '<p><b>' + esc(P.words(b.net)) + '</b></p>' : '') + '<div class="sg"><div>Contractor: name, signature, date</div><div>Checked by HR</div><div>Approved by Admin</div></div>' };
  }
  PART.bills = {
    open: (el, arg) => { el.innerHTML = card('Contractor bills', (H.isHr() ? '' : '<p class="bp-muted">HR makes a bill. Admin approves it in the Admin Portal, under Approvals.</p>') + '<div class="bp-row">' + (H.isHr() ? button('kb-new', 'Make a bill', '') : '') + button('kb-csv', 'Export CSV') + '</div>' + S.search('kb-find', 'Search', conPick('kb-con') + S.pick('kb-state', 'Status', [['', 'All'], 'Draft', 'Checked', 'Returned', 'Approved', 'Part paid', 'Paid'])) + '<div id="kb-tiles"></div><div id="kb-list" class="hr-gap"></div>', '', 'bills'); S.redraw('kb-find', 'kb-state'); $('kb-con').onchange = () => { sel.con = $('kb-con').value; S.draw(); }; if ($('kb-new')) $('kb-new').onclick = newBill; $('kb-csv').onclick = () => W.csv('Contract_Bills', W.csvCols('Contract_Bills', ['billId']).concat([['Contractor', b => H.agency(b.contractorId)], ['Work Order', b => orderName(b.workOrderId)]], W.csvCols('Contract_Bills', ['period', 'manDays', 'amount', 'gst', 'tds', 'retention', 'recovery', 'otherDeductions', 'net', 'status']), [['Paid', paidOf]]), bills()); if (arg) { const b = live('Contract_Bills').find(x => x.billId === arg); if (b) setTimeout(() => showBill(b.recordId)); } },
    draw: () => {
      const l = bills(), agreed = l.filter(b => AGREED.includes(b.status));
      $('kb-tiles').innerHTML = S.tiles([['With HR', num(l.filter(b => OPEN.includes(b.status)).length)], ['With Admin', num(l.filter(b => b.status === 'Checked').length)], ['Approved, still to pay', '\u20b9 ' + num(Y.paise(agreed.reduce((n, b) => n + b.net - paidOf(b), 0)))], ['Paid', '\u20b9 ' + num(Y.paise(agreed.reduce((n, b) => n + paidOf(b), 0)))]]);
      W.grid($('kb-list'), { table: 'Contract_Bills', rows: l, empty: 'No bill matches.', cols: [{ name: 'billId', html: b => '<span class="bp-num">' + esc(b.billId) + '</span>' }, { name: 'contractorId', html: b => '<b>' + esc(H.agency(b.contractorId)) + '</b><br><span class="bp-muted">' + esc(orderName(b.workOrderId)) + '</span>' }, { name: 'period' }, { name: 'manDays', num: true }, { name: 'amount', num: true }, { name: 'net', label: 'To be paid', num: true, html: b => typeof b.gstPercent === 'number' && typeof b.tdsPercent === 'number' ? num(b.net) : tag('tbd', 'TBD') }, { name: 'paid', label: 'Paid', num: true, html: b => num(paidOf(b)) }, { name: 'status', html: b => tag(BILL_TAG[b.status], BILL_WORD[b.status] || b.status) }], actions: b => [['Open', () => showBill(b.recordId)], ['History', () => W.history('Contract_Bills', b)]] });
    }
  };
  const bills = () => S.newest(live('Contract_Bills').filter(b => (!sel.con || b.contractorId === sel.con) && (!$('kb-state').value || b.status === $('kb-state').value) && W.matches($('kb-find').value, b.billId, b.period, orderName(b.workOrderId), H.agency(b.contractorId))));

  // ---------------------------------------------------------------- Advances
  PART.advances = {
    open: el => {
      const names = ['date', 'amount', 'method', 'reference', 'purpose', 'recoveryPlan'];
      el.innerHTML = '<div class="ad-side">' + card('Give an advance', S.formHtml('ka', W.input('Contract_Advances', 'contractorId', { options: H.contractors(), value: sel.con }) + W.input('Contract_Advances', 'date', { value: today() }) + W.input('Contract_Advances', 'amount') + W.input('Contract_Advances', 'method', { options: ['NEFT', 'RTGS', 'UPI', 'Cheque', 'Cash'] }) + W.input('Contract_Advances', 'reference') + W.input('Contract_Advances', 'recoveryPlan', { hint: 'For each bill: 5000, or 10%' }) + W.input('Contract_Advances', 'purpose', { wide: true }), 'Save the advance'), '', 'advances') + card('Advances', S.search('ka-find', 'Search', conPick('ka-con')) + '<div id="ka-list"></div>', button('ka-csv', 'Export CSV')) + '</div>';
      S.redraw('ka-find'); $('ka-con').onchange = () => { sel.con = $('ka-con').value; S.draw(); };
      W.form($('ka'), { what: 'The advance', after: () => { $('f-date').value = today(); }, build: () => [['Contract_Advances', 'create', W.read($('ka'), 'Contract_Advances', ['contractorId'].concat(names))]] });
      $('ka-csv').onclick = () => W.csv('Contract_Advances', W.csvCols('Contract_Advances', ['advanceId']).concat([['Contractor', a => H.agency(a.contractorId)]], W.csvCols('Contract_Advances', ['date', 'amount', 'method', 'reference', 'purpose', 'recoveryPlan', 'balance', 'status'])), advances());
    },
    draw: () => W.grid($('ka-list'), { table: 'Contract_Advances', rows: advances(), empty: 'No advance matches.', cols: [{ name: 'advanceId', html: a => '<span class="bp-num">' + esc(a.advanceId || 'No number yet') + '</span>' }, { name: 'contractorId', html: a => esc(H.agency(a.contractorId)) }, { name: 'date' }, { name: 'amount', num: true, edit: a => a.balance === a.amount ? {} : false }, { name: 'reference', edit: true }, { name: 'recoveryPlan', edit: { hint: '5000 or 10%' } }, { name: 'balance', label: 'Still open', num: true, html: a => num(a._waiting && !a.advanceId ? a.amount : a.balance || 0) }, { name: 'status', html: a => tag(a.status === 'Recovered' ? 'ok' : 'warn', a.status) }], actions: a => [['History', () => W.history('Contract_Advances', a)], ['Cancel', () => W.cancel('Contract_Advances', a)]] })
  };
  const advances = () => S.newest(live('Contract_Advances').filter(a => (!sel.con || a.contractorId === sel.con) && W.matches($('ka-find').value, a.advanceId, H.agency(a.contractorId), a.reference, a.purpose)), 'date');

  // ---------------------------------------------------------------- Statement
  const day = t => new Date(Date.parse(t) + 19800000).toISOString().slice(0, 10);
  /** Bills, payments and advances of one contractor in the order of their dates, with both balances. */
  function statement(con, from, to) {
    const all = [];
    live('Contract_Bills').forEach(b => { if (b.contractorId !== con || !AGREED.includes(b.status)) return; const d = day(b.createdAt); all.push({ date: d, doc: b.billId, text: 'Bill ' + b.period, bill: b.net, paid: 0, given: 0, back: b.recovery || 0, held: b.retention || 0 }); (b.payments || []).forEach(p => all.push({ date: p.date, doc: b.billId, text: 'Payment ' + (p.method || '') + ' ' + p.reference, bill: 0, paid: p.amount, given: 0, back: 0, held: 0 })); });
    live('Contract_Advances').forEach(a => { if (a.contractorId === con) all.push({ date: a.date, doc: a.advanceId, text: 'Advance ' + [a.method, a.reference, a.purpose].filter(Boolean).join(', '), bill: 0, paid: 0, given: a.amount, back: 0, held: 0 }); });
    // On one day: first the advances, then the bills that take them back, then the payments of these bills.
    const turn = x => x.given ? 0 : x.paid ? 2 : 1; all.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : turn(a) - turn(b));
    let due = 0, adv = 0, held = 0; const rows = [];
    const start = { due: 0, adv: 0 };
    all.forEach(x => { if (x.date > to) return; due = Y.paise(due + x.bill - x.paid); adv = Y.paise(adv + x.given - x.back); held = Y.paise(held + x.held); if (x.date < from) { start.due = due; start.adv = adv; } else rows.push(Object.assign({}, x, { due: due, adv: adv })); });
    return { start: start, rows: rows, due: due, adv: adv, held: held, open: Y.paise(live('Contract_Advances').filter(a => a.contractorId === con).reduce((n, a) => n + (a.balance || 0), 0)) };
  }
  const SH = ['Date', 'Document', 'Detail', 'Bill, to be paid', 'Paid', 'Still to pay', 'Advance given', 'Recovered', 'Advance open'];
  PART.statement = {
    open: el => {
      const t = today(), y = Number(t.slice(0, 4)) - (t.slice(5) < '04-01' ? 1 : 0); if (!sel.from) { sel.from = y + '-04-01'; sel.to = t; } if (!sel.con && live('Contractors').length) sel.con = (live('Contractors').find(c => c.contractorId) || {}).contractorId || '';
      el.innerHTML = card('Statement of a contractor', '<div class="ad-filter">' + conPick('ks-con', 'Contractor', 'Choose') + U.field('ks-from', 'From', { type: 'date', value: sel.from }) + U.field('ks-to', 'To', { type: 'date', value: sel.to }) + button('ks-print', 'Print', '') + button('ks-csv', 'Export CSV') + '</div><div id="ks"></div>', '', 'statement');
      ['con', 'from', 'to'].forEach(n => { $('ks-' + n).onchange = () => { sel[n] = $('ks-' + n).value; S.draw(); }; });
      const cells = x => [P.dmy(x.date), x.doc, x.text, x.bill || '', x.paid || '', x.due, x.given || '', x.back || '', x.adv];
      $('ks-csv').onclick = () => { if (!sel.con) return; W.csv('Statement_' + sel.con, SH.map((h, i) => [h, x => i ? cells(x)[i] : x.date]), statement(sel.con, sel.from, sel.to).rows); };
      $('ks-print').onclick = () => { if (!sel.con) { U.toast('Choose the contractor.'); return; } const s = statement(sel.con, sel.from, sel.to), n = v => v === '' ? '' : typeof v === 'number' ? v.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : v; P.show({ page: 'A4 landscape', title: 'Contractor statement', reference: 'STMT-' + sel.con + '-' + sel.to, css: P.REPORT_CSS + '.rep{font-size:10px}.rep td,.rep th{padding:5px}', html: P.page('Statement of account', H.agency(sel.con) + ' (' + sel.con + ') \u00b7 ' + P.dmy(sel.from) + ' to ' + P.dmy(sel.to)) + P.table(SH, [[P.dmy(sel.from), '', 'Balance brought forward', '', '', n(s.start.due), '', '', n(s.start.adv)]].concat(s.rows.map(x => cells(x).map(n))), 'No entry') + '<p>Still to pay on approved bills: <b>\u20b9 ' + n(s.due) + '</b>. Advance still open: <b>\u20b9 ' + n(s.adv) + '</b>. Retention kept so far: <b>\u20b9 ' + n(s.held) + '</b>.</p>' }); };
    },
    draw: () => {
      if (!sel.con) { $('ks').innerHTML = '<p class="bp-empty">Choose the contractor.</p>'; return; }
      const s = statement(sel.con, sel.from, sel.to), row = c => '<tr>' + c.map((v, i) => '<td data-label="' + SH[i] + '"' + (i > 2 ? ' class="num"' : '') + '>' + esc(typeof v === 'number' ? num(v) : v) + '</td>').join('') + '</tr>';
      $('ks').innerHTML = S.tiles([['Still to pay', '\u20b9 ' + num(s.due), 'On approved bills'], ['Advance open', '\u20b9 ' + num(s.adv), sel.to >= today() && s.adv !== s.open ? 'The advance list shows ' + num(s.open) : ''], ['Retention kept', '\u20b9 ' + num(s.held)]]) + '<div class="bp-grid-wrap hr-gap"><table class="bp-grid"><thead><tr>' + SH.map((h, i) => '<th' + (i > 2 ? ' class="num"' : '') + '>' + h + '</th>').join('') + '</tr></thead><tbody>' + row([P.dmy(sel.from), '', 'Balance brought forward', '', '', s.start.due, '', '', s.start.adv]) + s.rows.map(x => row([P.dmy(x.date), x.doc || 'Waiting', x.text, x.bill || '', x.paid || '', x.due, x.given || '', x.back || '', x.adv])).join('') + '</tbody></table></div><p class="bp-muted">Only bills that Admin has approved are in the statement.</p>';
    }
  };
})(self);
