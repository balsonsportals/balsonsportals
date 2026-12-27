/* BALSONS v2027 Main Gate Portal: workers, visitors, contractors and vehicles that go in and out. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, G = B.gate, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, card = S.card, button = S.button, num = S.num, live = S.live;
  const worker = id => G.now().worker[id], workerName = id => (worker(id) || {}).name || id, dayOf = r => G.indiaDay(r.timeIn);
  const times = [{ name: 'timeIn', label: 'In', html: r => esc(when(r.timeIn)) }, { name: 'timeOut', label: 'Out', html: G.since }];
  /** People inside stand first, then the newest. */
  const order = list => S.newest(list, 'timeIn').sort((a, b) => (b.status === 'Inside') - (a.status === 'Inside'));
  const STATES = [['', 'All'], 'Inside', ['Left', 'Left the site']];
  const notes = l => l.length ? '<div class="gt-halt" role="alert"><p>' + U.icon('stop') + '<b>Stop <span lang="hi">रुकें</span></b></p><p>Check before you let in.</p><ul>' + l.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '';

  // ---------------------------------------------------------------- One worker at the Gate. Name, ID, department, status and the day until which the papers are valid are all that the Gate gets from HR.
  const insideNow = id => G.now().moves.find(m => m.empId === id && m.status === 'Inside');
  function warnings(w) {
    const m = G.now(), con = w.contractorId ? m.con[w.contractorId] || null : null;
    return C.entryWarnings(w, con, con ? m.orders.filter(o => o.contractorId === con.contractorId) : [], con ? G.inside(m.moves).filter(x => (m.worker[x.empId] || {}).contractorId === con.contractorId).length : 0);
  }
  /** Draws the worker in the box. done() is called after the step was saved. */
  function panel(box, id, done) {
    const w = worker(id);
    if (!w) { box.innerHTML = '<div class="bp-note bad gt-stop"><b>' + esc(id) + ' is not in the HR list on this device.</b><p>Do not let this person in as a worker. Ask HR, or enter the person as a visitor.</p></div>'; return; }
    const here = insideNow(id), warn = here ? [] : warnings(w);
    box.innerHTML = '<div class="gt-worker ' + (here ? 'in' : warn.length ? 'stop' : 'ok') + '"><h3>' + esc(w.name) + '</h3><p><span class="bp-num">' + esc(w.empId) + '</span> \u00b7 ' + esc(w.dept || 'No department') + '</p><p>' + tag(w.status === 'Active' ? 'ok' : 'bad', w.status) + ' ' + (here ? tag('run', 'Inside since ' + when(here.timeIn)) : tag('done', 'Not inside')) + '</p></div>' + notes(warn) +
      (warn.length ? '<button type="button" class="bp-btn wide stop" id="wk-no">Do not let in</button>' + U.field('wk-why', 'Reason, if you let the worker in anyway', { max: 300, required: false }) : '') + '<div class="bp-msg" role="alert"></div><button type="button" class="bp-btn wide' + (warn.length ? ' danger' : ' ad-reach') + '" id="wk-go">' + (here ? 'Check out' : warn.length ? 'Let in anyway' : 'Check in') + '</button>';
    const msg = box.querySelector('.bp-msg');
    S.act('wk-no', () => { U.clean(); done(w.name + ' was not let in. Nothing is recorded.'); });
    S.act('wk-go', async () => {
      msg.textContent = '';
      try {
        if (here) { const t = await G.markOut('Worker_Movements', here, w.name); if (t) done(t); return; }
        const why = warn.length ? U.val('wk-why') : ''; if (warn.length && why.length < 3) throw X.fail('BAD_INPUT', 'Write who allowed it and why.');
        const a = await W.send([['Worker_Movements', 'create', { empId: w.empId, timeIn: G.nowIso(), warning: warn.join(' ').slice(0, 300), note: why }]]); U.clean(); done(U.outcome(a[0], w.name + ', check in'));
      } catch (e) { if (!e.code) throw e; msg.textContent = e.message; if ($('wk-why')) $('wk-why').focus(); }
    });
  }
  /** A worker card that is scanned on any screen opens here, and never goes into a material field. */
  const workerWindow = id => U.openWindow('Worker at the Gate', '<div id="wk-box"></div>', box => { panel($('wk-box'), id, t => { U.closeWindow(true); U.toast(t); }); if ($('wk-go')) $('wk-go').focus(); });
  let chosen = '';
  S.add('workers', 'Worker check-in', {
    open: (el, arg) => {
      chosen = arg || '';
      el.innerHTML = '<div class="ad-side">' + card('Check in or out', '<form id="wk-form"><div class="bp-field"><label for="wk-id">Scan the card, or type the ID or name</label><input id="wk-id" list="wk-l" autocomplete="off" maxlength="200"><datalist id="wk-l"></datalist></div><div class="bp-row"><button class="bp-btn" type="submit">Find</button><button type="button" class="bp-btn soft" data-go="!scan">' + 'Scan the card</button></div><div class="bp-msg" role="alert"></div></form><div id="wk-panel" aria-live="polite"></div>', '', 'workers') +
        card('Workers in and out', S.search('wk-find', 'Search', S.pick('wk-state', 'Status', STATES) + G.between('wk')) + (G.whole() ? '<div class="bp-row">' + button('wk-csv', 'Export CSV') + '</div>' : '') + '<div id="wk-list"></div>') + '</div>';
      $('wk-from').value = G.today(); S.redraw('wk-find', 'wk-state', 'wk-from', 'wk-to'); if ($('wk-csv')) $('wk-csv').onclick = () => G.exportCsv('Workers', shownMoves());
      U.onSubmit($('wk-form'), $('wk-form').querySelector('.bp-msg'), async () => {
        const t = U.val('wk-id'), code = B.qr.read(t), first = t.split(' ')[0].toUpperCase(), all = Object.values(G.now().worker), hits = all.filter(w => W.matches(t, w.empId, w.name));
        const id = code.type === 'worker' ? code.id : worker(first) ? first : hits.length === 1 ? hits[0].empId : ''; if (!t) throw X.fail('BAD_INPUT', 'Type an ID or a name.');
        if (!id) throw X.fail('BAD_INPUT', hits.length ? hits.length + ' workers have this name. Choose one from the list, or scan the card.' : 'No worker of the HR list fits. Check the spelling, or enter the person as a visitor.'); pickWorker(id); const go = $('wk-go'); if (go) go.scrollIntoView({ block: 'center' });
      });
      if (chosen) pickWorker(chosen); else if (!root.matchMedia('(max-width: 720px)').matches) $('wk-id').focus();
    },
    draw: () => {
      G.refill($('wk-l'), Object.values(G.now().worker).filter(w => w.status === 'Active').map(w => '<option value="' + esc(w.empId + ' ' + w.name) + '">').join(''));
      if (chosen && !$('wk-why')) pickWorker(chosen);
      W.grid($('wk-list'), { table: 'Worker_Movements', rows: shownMoves(), page: 30, empty: 'No worker here.', cols: [{ name: 'empId', label: 'Worker', html: m => '<b>' + esc(workerName(m.empId)) + '</b><br><span class="bp-num">' + esc(m.empId) + '</span>' }, { name: 'dept', label: 'Department', html: m => esc((worker(m.empId) || {}).dept || '') }].concat(times, { name: 'warning', html: m => m.warning ? tag('warn', 'Let in with a warning') + '<br><span class="bp-muted">' + esc(m.warning + (m.note ? ' Reason: ' + m.note : '')) + '</span>' : '' }), actions: m => actions('Worker_Movements', m, workerName(m.empId)) });
    }
  });
  const pickWorker = id => { chosen = id; panel($('wk-panel'), id, t => { chosen = ''; $('wk-panel').innerHTML = ''; $('wk-id').value = ''; U.toast(t); S.draw(); $('wk-id').focus(); }); };
  const shownMoves = () => order(G.now().moves.filter(m => (!$('wk-state').value || m.status === $('wk-state').value) && (G.within('wk', dayOf(m)) || (m.status === 'Inside' && !$('wk-to').value)) && W.matches($('wk-find').value, m.empId, workerName(m.empId), (worker(m.empId) || {}).dept)));
  /** The buttons of a person or vehicle in a list. */
  const actions = (table, r, what, more, change) => (r.status === 'Inside' ? [['Mark out', async (x, b) => S.busy(b, () => G.markOut(table, r, what))]] : []).concat(more || [], G.whole() ? (change ? [['Edit', change]] : []).concat([['History', () => W.history(table, r)], ['Cancel', () => W.cancel(table, r)]]) : []);

  // ---------------------------------------------------------------- Visitors
  const visitorPass = async v => { let photo = ''; if (v.photo) try { photo = await G.getPhoto(v.photo); } catch (e) { /* the pass is printed without it */ } P.show(G.visitorPass(v, photo)); };
  const known = (table, key) => { const m = {}; G.now()[table].slice().sort((a, b) => a.timeIn < b.timeIn ? -1 : 1).forEach(r => { if (r[key]) m[String(r[key]).toLowerCase()] = r; }); return m; };
  let lastVisitor = '';
  S.add('visitors', 'Visitors', {
    open: (el, arg) => {
      const f = (n, o) => W.input('Visitors', n, o);
      el.innerHTML = '<div class="ad-side">' + card('New visitor', '<form id="v-form" class="gt-form">' + f('phone', { label: 'Mobile', hint: 'A visitor who was here before is filled in by the number.' }) + f('name') + f('company') + f('host', { label: 'Person to see', list: Array.from(new Set(G.now().visitors.map(v => v.host).concat(Object.values(G.now().worker).filter(w => w.status === 'Active').map(w => w.name)))).slice(0, 300) }) + f('purpose', { list: S.names('Visitors', 'purpose', ['Meeting', 'Delivery', 'Inspection', 'Interview', 'Repair']) }) +
        '<div class="gt-two">' + f('idType', { label: 'ID proof shown' }) + f('idLast', { label: 'Its last 4 characters' }) + '</div>' + f('vehicle', { label: 'Vehicle', placeholder: 'OD02ZT4455' }) + G.photoField('v-photo', 'Photo of the visitor') + '<div class="bp-msg" role="alert"></div><button class="bp-btn wide" type="submit">Check in</button></form><div id="v-last"></div>', '', 'visitors') +
        card('Visitors', S.search('v-find', 'Search', S.pick('v-state', 'Status', STATES) + G.between('v')) + (G.whole() ? '<div class="bp-row">' + button('v-csv', 'Export CSV') + '</div>' : '') + '<div id="v-list"></div>') + '</div>';
      S.redraw('v-find', 'v-state', 'v-from', 'v-to'); if ($('v-csv')) $('v-csv').onclick = () => G.exportCsv('Visitors', shownVisitors());
      const form = $('v-form'), e = form.elements;
      e.phone.onchange = () => { const n = C.clean(D.field('Visitors', 'phone'), e.phone.value), was = G.now().visitors.filter(v => v.phone && v.phone === n).sort((a, b) => a.timeIn < b.timeIn ? 1 : -1)[0]; if (!was) return; let any = false; ['name', 'company', 'host', 'purpose', 'vehicle', 'idType', 'idLast'].forEach(k => { if (was[k] && !e[k].value) { e[k].value = was[k]; any = true; } }); if (any) U.toast('Filled in from the last visit. Check it.'); };
      let photo = null, code = '';
      W.form(form, { what: 'The visitor', send: G.save, build: async () => {
        const v = W.read(form, 'Visitors', ['phone', 'name', 'company', 'host', 'purpose', 'idType', 'idLast', 'vehicle']); v.timeIn = G.nowIso(); if (v.idLast && !v.idType) throw X.fail('BAD_INPUT', 'Choose which ID proof was shown.', { fields: { idType: 'Choose which ID proof was shown.' } });
        code = X.uid(); photo = await G.photoOf('v-photo'); if (photo) v.photo = photo.code; return [['Visitors', 'create', v, { code: code }]];
      }, done: () => { lastVisitor = code; if (photo) G.keepPhoto(photo, code, 'Photo of a visitor'); photo = null; S.draw(); } });
      if (arg) { $('v-find').value = arg; S.draw(); }
    },
    draw: () => {
      const v = lastVisitor && G.now().visitors.find(x => x.recordId === lastVisitor);
      $('v-last').innerHTML = v ? '<div class="bp-note" style="margin-top:14px">' + G.ref('Visitors', v) + ' <b>' + esc(v.name) + '</b>' + W.state(v) + '<div class="bp-row" style="margin-top:8px">' + button('v-pass', 'Print the pass', '') + '</div></div>' : ''; if (v) S.act('v-pass', () => visitorPass(v));
      W.grid($('v-list'), { table: 'Visitors', rows: shownVisitors(), page: 20, empty: 'No visitor here.', cols: [{ name: 'passNo', label: 'Pass', html: r => G.ref('Visitors', r) }, { name: 'name', html: r => '<b>' + esc(r.name) + '</b>' + [r.company, r.phone].filter(Boolean).map(x => '<br><span class="bp-muted">' + esc(x) + '</span>').join('') }, { name: 'host', label: 'To see', html: r => esc(r.host) + (r.purpose ? '<br><span class="bp-muted">' + esc(r.purpose) + '</span>' : '') }].concat(times),
        actions: r => actions('Visitors', r, r.name, [['Print pass', (x, b) => S.busy(b, () => visitorPass(r))]].concat(r.photo && G.whole() ? [['Photo', (x, b) => S.busy(b, G.showPhoto(r))]] : []), () => W.record({ table: 'Visitors', rec: r, title: 'Change ' + (r.passNo || r.name), what: 'The visitor', groups: [['Visitor', ['name', 'company', 'phone', 'host', 'purpose', 'vehicle', 'idType', 'idLast']]] })) });
    }
  });
  const shownVisitors = () => order(G.now().visitors.filter(v => (!$('v-state').value || v.status === $('v-state').value) && G.within('v', dayOf(v)) && W.matches($('v-find').value, v.passNo, v.name, v.company, v.phone, v.host, v.vehicle)));
  /** A scanned visitor pass. */
  function visitorWindow(no) {
    const v = G.now().visitors.find(x => x.passNo === no); if (!v) { U.toast(G.missing('Visitors', 'passNo', no)); return; }
    U.openWindow(v.name, '<p>' + G.ref('Visitors', v) + ' ' + (v.status === 'Inside' ? tag('run', 'Inside since ' + when(v.timeIn)) : tag('done', v.timeOut ? 'Left ' + when(v.timeOut) : 'Left')) + '</p><dl class="ad-dl">' + ['company', 'host', 'purpose', 'vehicle'].filter(n => v[n]).map(n => '<dt>' + esc(D.field('Visitors', n).heading) + '</dt><dd>' + esc(v[n]) + '</dd>').join('') + '</dl><div class="bp-row" style="margin-top:16px">' + (v.status === 'Inside' ? button('vw-out', 'Mark out', '') : '') + button('vw-pass', 'Print the pass') + '</div>', () => {
      S.act('vw-out', async () => { const t = await G.markOut('Visitors', v, v.name); if (t) U.closeWindow(true); return t; }); S.act('vw-pass', () => visitorPass(v)); if ($('vw-out')) $('vw-out').focus();
    });
  }

  // ---------------------------------------------------------------- Vehicles
  S.add('vehicles', 'Vehicles', {
    open: el => {
      const f = (n, o) => W.input('Vehicles', n, o);
      el.innerHTML = '<div class="ad-side">' + card('Vehicle comes in', '<form id="c-form" class="gt-form">' + f('vehicle', { label: 'Vehicle number', placeholder: 'OD02ZT4455', list: S.names('Vehicles', 'vehicle'), hint: 'A vehicle that was here before is filled in.' }) + f('vehicleType', { label: 'Type', options: [['', 'Not set']].concat(D.VEHICLE_TYPES) }) + f('driver') + '<div class="gt-two">' + f('phone', { label: 'Driver mobile' }) + f('licence', { label: 'Driving licence number' }) + '</div>' + f('purpose', { list: S.names('Vehicles', 'purpose', ['Material delivery', 'Material pickup', 'Crane work', 'Staff transport', 'Visitor']) }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn wide" type="submit">Check in</button></form>', '', 'vehicles') +
        card('Vehicle log', S.search('c-find', 'Search', S.pick('c-state', 'Status', STATES) + S.pick('c-type', 'Type', [['', 'All']].concat(D.VEHICLE_TYPES)) + G.between('c')) + (G.whole() ? '<div class="bp-row">' + button('c-csv', 'Export CSV') + '</div>' : '') + '<div id="c-list"></div>') + '</div>';
      S.redraw('c-find', 'c-state', 'c-type', 'c-from', 'c-to'); if ($('c-csv')) $('c-csv').onclick = () => G.exportCsv('Vehicles', shownVehicles());
      const form = $('c-form'), e = form.elements; let odd = '';
      e.vehicle.onchange = () => { const was = known('vehicles', 'vehicle')[C.clean(D.field('Vehicles', 'vehicle'), e.vehicle.value).toLowerCase()]; if (was) ['vehicleType', 'driver', 'phone', 'licence', 'purpose'].forEach(k => { if (was[k] && !e[k].value) e[k].value = was[k]; }); };
      W.form(form, { what: 'The vehicle', build: () => {
        const v = W.read(form, 'Vehicles', ['vehicle', 'vehicleType', 'driver', 'phone', 'licence', 'purpose']), here = v.vehicle && G.inside(G.now().vehicles).find(x => x.vehicle === v.vehicle), warn = v.vehicle && C.vehicleWarning(v.vehicle); v.timeIn = G.nowIso();
        if (here) throw X.fail('BAD_INPUT', v.vehicle + ' is inside already since ' + when(here.timeIn) + '. Mark it out first.', { fields: { vehicle: 'This vehicle is inside already.' } });
        if (warn && odd !== v.vehicle) { odd = v.vehicle; throw X.fail('BAD_INPUT', warn, { fields: { vehicle: warn } }); }
        return [['Vehicles', 'create', v]];
      }, done: () => S.draw() });
    },
    draw: () => W.grid($('c-list'), { table: 'Vehicles', rows: shownVehicles(), page: 20, empty: 'No vehicle here.', cols: [{ name: 'vehicle', html: v => '<b>' + esc(v.vehicle) + '</b><br><span class="bp-muted">' + esc(v.vehicleType) + '</span>' }, { name: 'driver', html: v => esc(v.driver) + (v.phone ? '<br><span class="bp-num">' + esc(v.phone) + '</span>' : '') }, { name: 'purpose' }].concat(times), actions: v => actions('Vehicles', v, v.vehicle, [], () => W.record({ table: 'Vehicles', rec: v, title: 'Change ' + v.vehicle, what: 'The vehicle', options: { vehicleType: { options: [['', 'Not set']].concat(D.VEHICLE_TYPES) } }, groups: [['Vehicle', ['vehicle', 'vehicleType', 'driver', 'phone', 'licence', 'purpose']]] })) })
  });
  const shownVehicles = () => order(G.now().vehicles.filter(v => (!$('c-state').value || v.status === $('c-state').value) && (!$('c-type').value || v.vehicleType === $('c-type').value) && G.within('c', dayOf(v)) && W.matches($('c-find').value, v.vehicle, v.driver, v.phone, v.purpose, v.licence)));

  // ---------------------------------------------------------------- Contractors. HR keeps the record, the Gate sees who may come in.
  const agencyForm = { headcountLimit: { label: 'Headcount limit' }, workOrder: { label: 'Work order number' }, validUntil: { label: 'Work order valid until' } }, AGENCY = [['Agency', ['agency', 'contact', 'phone']], ['Work', ['workOrder', 'scope', 'headcountLimit', 'validUntil']]];
  S.add('contractors', 'Contractors', {
    open: el => {
      el.innerHTML = '<div class="bp-note">HR keeps the contractor records. The Gate sees the name, the headcount and whether the papers are valid. A new agency is sent to HR from here.</div>' + card('Contractors', S.search('k-find', 'Search', S.pick('k-state', 'Status', [['', 'All'], ['ok', 'Free to enter'], ['stop', 'With a warning']])) + '<div id="k-list"></div>', '', 'contractors') +
        card('Agencies sent to HR', '<p>' + button('k-add', 'Add an agency', '') + '</p><div id="k-new"></div>');
      S.redraw('k-find', 'k-state'); $('k-add').onclick = () => W.record({ table: 'Agency_Drafts', title: 'Add an agency for HR', what: 'The agency', groups: AGENCY, options: agencyForm });
    },
    draw: () => {
      const m = G.now(), count = {}; G.inside(m.moves).forEach(x => { const c = (m.worker[x.empId] || {}).contractorId; if (c) count[c] = (count[c] || 0) + 1; });
      const warn = c => C.contractorWarnings(c, m.orders.filter(o => o.contractorId === c.contractorId)), full = c => typeof c.headcountLimit === 'number' && (count[c.contractorId] || 0) >= c.headcountLimit;
      W.grid($('k-list'), { table: 'Contractors', rows: Object.values(m.con).filter(c => { const s = $('k-state').value, stop = warn(c).length > 0 || full(c); return (!s || (s === 'stop') === stop) && W.matches($('k-find').value, c.agency, c.contractorId); }).sort((a, b) => String(a.agency).localeCompare(b.agency)), empty: 'HR has not entered a contractor yet.', cols: [{ name: 'agency', html: c => '<b>' + esc(c.agency) + '</b><br><span class="bp-num">' + esc(c.contractorId || '') + '</span>' }, { name: 'headcountLimit', label: 'Inside / limit', num: true, html: c => { const t = num(count[c.contractorId] || 0) + ' / ' + (typeof c.headcountLimit === 'number' ? num(c.headcountLimit) : 'no limit'); return full(c) ? tag('bad', t + ', full') : esc(t); } }, { name: 'orders', label: 'Work orders', html: c => m.orders.filter(o => o.contractorId === c.contractorId && o.status === 'Active').map(o => esc(o.number) + (o.end ? ' ' + S.expiry(o.end) : '')).join('<br>') }, { name: 'licenceExpiry', html: c => S.expiry(c.licenceExpiry) }, { name: 'insuranceExpiry', html: c => S.expiry(c.insuranceExpiry) }, { name: 'status', html: c => { const l = warn(c); return (l.length ? tag('bad', 'Check first') : tag(c.status === 'Active' ? 'ok' : 'warn', c.status)) + (l.length ? '<br><span class="bp-muted">' + esc(l.join(' ')) + '</span>' : ''); } }] });
      W.grid($('k-new'), { table: 'Agency_Drafts', rows: S.newest(live('Agency_Drafts'), 'createdAt'), empty: 'No agency was sent.', cols: [{ name: 'agencyDraftId', label: 'Number', html: a => G.ref('Agency_Drafts', a) }, { name: 'agency', html: a => '<b>' + esc(a.agency) + '</b>' + (a.contact ? '<br><span class="bp-muted">' + esc(a.contact) + '</span>' : '') }, { name: 'workOrder' }, { name: 'headcountLimit', num: true }, { name: 'validUntil' }, { name: 'status', html: a => tag(a.status === 'Completed' ? 'ok' : 'warn', a.status === 'Completed' ? 'HR has it' : a.status) }],
        actions: a => a.status === 'Sent to HR' && G.whole() ? [['Edit', () => W.record({ table: 'Agency_Drafts', rec: a, title: 'Change ' + a.agency, what: 'The agency', groups: AGENCY, options: agencyForm })], ['Cancel', () => W.cancel('Agency_Drafts', a)]] : [] });
    }
  });

  // ---------------------------------------------------------------- Who is inside now
  S.add('inside', 'Who is inside', {
    open: el => { el.innerHTML = '<div class="bp-row">' + button('in-print', 'Print the closing list', '') + '</div><div id="in-1"></div><div id="in-2"></div><div id="in-3"></div>'; [['in-1', 'Workers'], ['in-2', 'Visitors'], ['in-3', 'Vehicles']].forEach(x => { $(x[0]).innerHTML = card(x[1], '<div id="' + x[0] + '-l"></div>', '', x[0] === 'in-1' ? 'inside' : ''); }); $('in-print').onclick = () => P.show(G.closingPaper()); },
    draw: () => {
      const m = G.now(), old = l => G.inside(l).sort((a, b) => a.timeIn < b.timeIn ? -1 : 1), timeIn = { name: 'timeIn', label: 'Inside since', html: r => G.stale(r) ? tag('bad', when(r.timeIn)) : esc(when(r.timeIn)) };
      const show = (id, table, rows, cols, what) => { $(id).querySelector('h2').firstChild.textContent = $(id).querySelector('h2').firstChild.textContent.replace(/ \(\d+\)\s*$/, '').trim() + ' (' + rows.length + ') '; W.grid($(id + '-l'), { table: table, rows: rows, page: 50, empty: 'Nobody is inside.', cols: cols.concat(timeIn), actions: r => [['Mark out', (x, b) => S.busy(b, () => G.markOut(table, r, what(r)))]] }); };
      show('in-1', 'Worker_Movements', old(m.moves), [{ name: 'empId', label: 'Worker', html: r => '<b>' + esc(workerName(r.empId)) + '</b><br><span class="bp-num">' + esc(r.empId) + '</span>' }, { name: 'dept', label: 'Department', html: r => esc((worker(r.empId) || {}).dept || '') }], r => workerName(r.empId));
      show('in-2', 'Visitors', old(m.visitors), [{ name: 'passNo', label: 'Pass', html: r => G.ref('Visitors', r) }, { name: 'name', html: r => '<b>' + esc(r.name) + '</b>' + (r.company ? '<br>' + esc(r.company) : '') }, { name: 'host', label: 'To see' }], r => r.name);
      show('in-3', 'Vehicles', old(m.vehicles), [{ name: 'vehicle', html: r => '<b>' + esc(r.vehicle) + '</b><br>' + esc(r.vehicleType) }, { name: 'driver' }, { name: 'purpose' }], r => r.vehicle);
    }
  });
  Object.assign(G, { workerWindow: workerWindow, visitorWindow: visitorWindow });
})(self);
