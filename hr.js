/* BALSONS v2027 HR Portal: dashboard, registrations, workers of all three categories, documents, certificates, transfers and vacancies. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, Y = root.BALSONS_PAYROLL, cfg = root.BALSONS_CONFIG;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag, live = S.live, card = S.card, button = S.button, num = S.num, days = S.days;
  const today = () => C.todayIndia(), isHr = () => (X.me() || {}).seat === 'hr';
  const FIXED_HINT = 'Leave it empty to use the rate table. An amount here is taken every month instead, also when days are absent.';
  const BLOOD = [['', 'Not set'], 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], FOLDER = { Monthly: 'monthly', Daily: 'daily', Contract: 'contract' };
  const LANGUAGES = [['en', 'English'], ['hi', 'Hindi'], ['mr', 'Marathi'], ['or', 'Odia'], ['bn', 'Bengali'], ['gu', 'Gujarati'], ['ta', 'Tamil'], ['te', 'Telugu'], ['ml', 'Malayalam'], ['kn', 'Kannada']];
  const OFFERED = LANGUAGES.filter(l => !cfg.languages || cfg.languages.includes(l[0]));   // on the registration form
  const H = B.hr = {};
  const list = v => Array.isArray(v) ? v : [];

  // ---------------------------------------------------------------- Workers
  const employee = id => R.find('Employees', 'empId', id), agency = id => (R.find('Contractors', 'contractorId', id) || {}).agency || '';
  const nameOf = id => { const w = employee(id); return w ? w.name : id; };
  const contractors = () => [['', 'Choose']].concat(live('Contractors').filter(c => c.status !== 'Ended' && c.contractorId).map(c => [c.contractorId, c.contractorId + ' ' + c.agency]));
  const orders = con => [['', 'Not set']].concat(live('Work_Orders').filter(w => w.status === 'Active' && w.workOrderId && (!con || w.contractorId === con)).map(w => [w.workOrderId, w.number + ' (' + agency(w.contractorId) + ')']));
  const tools = id => (R.openTools || {})[id] || 0;
  const cert = (id, type) => live('Compliance').find(c => c.empId === id && c.type === type);
  function certTag(id, type) {
    const c = cert(id, type);
    if (!c) return tag('warn', 'No record');
    if (c.expiry && days(c.expiry) < 0) return tag('bad', type === 'Trade' ? 'Expired' : 'Blocked: expired');
    const word = c.result || (c.status === 'Verified' && type === 'Medical' ? 'Fit' : c.status);
    return tag(c.status === 'Verified' ? (c.expiry && days(c.expiry) <= 30 ? 'warn' : 'ok') : c.status === 'Rejected' ? 'bad' : 'warn', word + (c.status === 'Verified' && c.expiry && days(c.expiry) <= 30 ? ', due soon' : ''));
  }
  const pay = e => e.category === 'Contract' ? agency(e.contractorId) || 'No contractor' : e.category === 'Daily' ? (typeof e.dailyRate === 'number' ? '\u20b9 ' + num(e.dailyRate) + ' a day' + (e.bata ? ' + ' + num(e.bata) + ' bata' : '') : 'TBD') : e.basic ? S.rupees((e.basic || 0) + (e.da || 0) + (e.hra || 0) + (e.conveyance || 0) + (e.allowance || 0)) + ' a month' : 'TBD';
  const payTbd = e => e.status === 'Active' && isHr() && pay(e) === 'TBD';
  const statusTag = e => tag(e.status === 'Active' ? 'ok' : e.status === 'Hold' ? 'warn' : 'done', e.status) + (tools(e.empId) ? ' ' + tag('bad', 'Hold Exit: ' + tools(e.empId) + ' tool' + (tools(e.empId) === 1 ? '' : 's')) : '');

  // ---- Photos come through the gateway, a few at a time, and stay in memory only
  const faces = {}; let asking = false, missed = null;
  async function photos(ids, table) {
    const want = ids.filter(id => id && faces[id] === undefined);
    for (let i = 0; i < want.length && X.connected(); i += 12) { const part = want.slice(i, i + 12), r = await X.call('photos', { table: table || '', ids: part }); part.forEach(id => { faces[id] = r.photos[id] || ''; }); }
    return ids.map(id => faces[id] || '');
  }
  /** Fills the empty picture frames of a screen without holding it up. */
  function showFaces(el, table) {
    const boxes = Array.from(el.querySelectorAll('[data-face]')), fill = () => boxes.forEach(b => { const f = faces[b.dataset.face]; if (f && b.isConnected) b.innerHTML = '<img src="' + esc(f) + '" alt="">'; });
    fill();
    if (!boxes.some(b => faces[b.dataset.face] === undefined)) return;
    if (asking) { missed = [el, table]; return; }                      // drawn again while photos are on their way: it is filled when they are here
    asking = true; let ok = false;
    photos(boxes.map(b => b.dataset.face), table).then(() => { fill(); ok = true; }, () => {}).finally(() => { const m = missed; asking = false; missed = null; if (ok && m && m[0].isConnected) showFaces(...m); });
  }
  const face = (id, name) => '<div class="hr-face" data-face="' + esc(id || '') + '">' + esc(String(name || '?').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()) + '</div>';

  // ---------------------------------------------------------------- Dashboard
  const CERTS = { Police: 'Police verification', Medical: 'Medical fitness', Safety: 'Safety induction', Trade: 'Trade certificate' };
  /** Certificates that have expired or end within 30 days, and the dates of the contractors, by the rule of the Expiry Radar. */
  function expiring() {
    const out = C.watchList(live).filter(x => x.table === 'Compliance').map(x => ({ days: x.days, date: x.date, title: nameOf(x.rec.empId), id: x.rec.empId, what: CERTS[x.rec.type] + (x.rec.type === 'Trade' && x.rec.reference ? ': ' + x.rec.reference : ''), open: () => H.certificates(employee(x.rec.empId)) }));
    return out.concat(H.contractDates ? H.contractDates() : []).sort((a, b) => a.days - b.days);
  }
  H.expired = () => expiring().filter(x => x.days < 0).length;
  const level = d => d < 0 ? tag('bad', 'Blocked') : tag('warn', d === 0 ? 'Last day' : d === 1 ? 'Soon, 1 day left' : 'Soon, ' + d + ' days left');
  S.add('home', 'HR dashboard', {
    open: el => {
      el.innerHTML = S.syncRow() + S.keys([['Muster', 'हाज़िरी', 'attendance', 'calendar', true], ['New worker', 'नया कर्मचारी', isHr() ? 'registrations' : 'monthly', 'plus']].concat(isHr() ? [['Payroll', 'वेतन', 'payroll', 'money']] : [], [['Certificates', 'प्रमाणपत्र', 'certificates', 'shield']]), 'phone') + '<div id="h-do"></div><div id="h-tiles"></div>' + (isHr() ? '' : '<div class="bp-note">You are looking at the HR Portal with the Admin seat. Pay, bank and identity details stay closed. Payroll months and contractor bills are approved on your own Approvals screen.</div>') +
        '<section id="h-alerts"></section><div class="ad-two">' + card('Workforce by department', '<div class="hr-bars" id="h-dept"></div>') + card('Workforce by category', '<div class="hr-bars" id="h-cat"></div>') + '</div>' +
        (isHr() ? card('Registration link for new workers', '<p class="bp-muted">Send this link by WhatsApp, or let the worker scan the code. The form needs no sign-in, and nobody can read stored records through it.</p><div class="ad-filter">' + S.pick('h-lang', 'Language of the form', OFFERED) + '</div><div class="bp-row"><input id="h-link" class="bp-num" readonly aria-label="Link of the form" style="flex:1 1 260px;min-height:44px;padding:6px 10px;border:1px solid var(--line);border-radius:8px">' + button('h-copy', 'Copy link', '') + button('h-wa', 'Send by WhatsApp') + button('h-qr', 'Show QR code') + button('h-form', 'Open the form') + '</div>', '', 'registrations') : '') + (isHr() && cfg.environment === 'TEST' ? card('Sample workers for TEST', '<p class="bp-muted">Adds two monthly and two daily sample workers with invented role names, so that muster and payroll can be tried. This card does not exist in LIVE.</p>' + button('h-roles', 'Add sample workers')) : '');
      if (!isHr()) return;
      const link = () => new URL('hr-register.html?lang=' + $('h-lang').value, location.href).href, put = () => { $('h-link').value = link(); };
      $('h-lang').onchange = put; put();
      S.act('h-copy', async () => { try { await navigator.clipboard.writeText(link()); return 'The link was copied.'; } catch (e) { $('h-link').select(); return 'Press and hold the link to copy it.'; } });
      $('h-wa').onclick = () => root.open('https://wa.me/?text=' + encodeURIComponent('BALSONS worker registration form: ' + link()), '_blank', 'noopener');
      $('h-form').onclick = () => root.open(link(), '_blank', 'noopener');
      $('h-qr').onclick = () => U.openWindow('Registration form', '<p>The worker scans this code with the phone camera.</p><img src="' + B.qr.image(link(), 320) + '" alt="QR code of the registration form" style="width:min(100%,320px);display:block;margin:auto">');
      if ($('h-roles')) S.act('h-roles', samples);
    },
    draw: () => {
      const all = live('Employees'), on = all.filter(e => e.status === 'Active'), by = c => on.filter(e => e.category === c).length, exp = expiring(), regs = live('Registrations').filter(r => r.status === 'New').length, leaves = live('Leaves').filter(l => l.status === 'Pending').length;
      const held = all.filter(e => e.status !== 'Exited' && tools(e.empId)).length, tbd = on.filter(payTbd).length, t = [['Direct staff', num(by('Monthly') + by('Daily')), by('Monthly') + ' monthly, ' + by('Daily') + ' daily wages', 'monthly'], ['Contract workers', num(by('Contract')), C.many(live('Contractors').filter(c => c.status === 'Active').length, 'active contractor'), 'contract:workers'], ['Expiry alerts', num(exp.length), exp.filter(x => x.days < 0).length + ' expired', 'certificates']];
      if (isHr()) {
        const last = H.lastPay(); t.push(['Monthly payout, ' + last.name, last.Monthly === null ? 'TBD' : S.rupees(Math.round(last.Monthly)), last.MonthlyNote, 'payroll'], ['Daily wages payout, ' + last.name, last.Daily === null ? 'TBD' : S.rupees(Math.round(last.Daily)), last.DailyNote, 'payroll:Daily'], ['New registrations', num(regs), regs ? 'Waiting for your review' : 'None waiting', 'registrations'], ['Pending leave', num(leaves), leaves ? 'Waiting for your decision' : 'None waiting', 'leaves'], ['Hold Exit', num(held), 'Workers with tools from Store', 'monthly'], ['Pay rate TBD', num(tbd), tbd ? 'Held until the rate is entered' : 'Every active worker has a rate', 'monthly:tbd']);
      }
      $('h-tiles').innerHTML = S.tiles(t);
      const agd = live('Agency_Drafts').filter(a => a.status === 'Sent to HR').length, todo = [];
      const n = S.plural, dead = exp.filter(x => x.days < 0).length, idle = missing();
      if (dead) todo.push(['bad', 'Expired', n(dead, 'certificate or contract', 'certificates and contracts') + ' expired', 'The Main Gate stops a worker whose police, medical or safety paper has expired.', 'certificates', 'Renew']);
      if (isHr() && regs) todo.push(['warn', 'To check', n(regs, 'new registration'), 'Check the papers, then approve or reject.', 'registrations', 'Review']); if (isHr() && leaves) todo.push(['warn', 'Decide', n(leaves, 'leave request'), 'Approve or reject.', 'leaves', 'Look']);
      if (idle) todo.push(['warn', 'To do', n(idle, 'worker') + ' without a mark for today', 'Monthly and daily staff', 'attendance:day', 'Mark']);
      live('Pay_Runs').filter(r => r.status === 'Returned').forEach(r => todo.push(['bad', 'Returned', 'Payroll ' + r.month + ' ' + r.category.toLowerCase() + ' was returned', 'Admin wrote why. Correct it and send it again.', 'payroll:' + r.category + ':' + r.month])); live('Contract_Bills').filter(b => b.status === 'Returned').forEach(b => todo.push(['bad', 'Returned', b.billId + ' was returned', 'Admin wrote why. Correct it and send it again.', 'contract:bills']));
      if (agd) todo.push(['warn', 'To do', agd + ' agency from the Gate to complete', 'Contract, insurance and head count are missing.', 'contract:contractors', 'Complete']); if (R.clashCount) todo.push(['warn', 'Decide', R.clashCount + ' changed in two places', 'Both versions are kept until you choose.', '!links', 'Choose']);
      $('h-do').innerHTML = S.waiting(todo);
      $('h-alerts').innerHTML = exp.length ? card('Expired or due within 30 days (' + exp.length + ')', '<div class="hr-alert">' + exp.slice(0, 9).map((x, i) => '<button type="button" data-x="' + i + '"><span><b>' + esc(x.title) + '</b> <span class="bp-num">' + esc(x.id) + '</span><br>' + esc(x.what) + ', ' + esc(P.dmy(x.date)) + '</span>' + level(x.days) + '</button>').join('') + '</div>' + (exp.length > 9 ? '<p><button type="button" class="bp-link" data-go="certificates">Show all</button></p>' : ''), '', 'certificates') : '';
      $('h-alerts').querySelectorAll('[data-x]').forEach(b => { b.onclick = () => exp[b.dataset.x].open(); });
      const bars = rows => { const max = Math.max(1, ...rows.map(r => r[1])); return rows.map(r => '<div><span>' + esc(r[0]) + '</span><i class="' + (r[2] || '') + '" style="width:' + (r[1] / max * 100) + '%"></i><b>' + num(r[1]) + '</b></div>').join(''); };
      $('h-dept').innerHTML = bars(Array.from(new Set(D.WORK_DEPARTMENTS.concat(on.map(e => e.dept || 'Not set')))).map(d => [d, on.filter(e => (e.dept || 'Not set') === d).length]));
      $('h-cat').innerHTML = bars(Object.entries(P.CATEGORY).map(([k, v]) => [v, by(k), k]));
    }
  });
  /** Own staff who have no mark for today yet. */
  const missing = () => { const done = new Set(live('Attendance').filter(r => r.date === today() && r.mark).map(r => r.empId)); return live('Employees').filter(e => e.empId && e.category !== 'Contract' && e.status === 'Active' && Y.inService(e, today()) && !done.has(e.empId)).length; };
  async function samples() {
    const w = (category, name, trade, dept, more) => ['Employees', 'create', Object.assign({ category: category, name: name, trade: trade, dept: dept, site: P.letterhead().site, joinDate: Y.addMonths(today().slice(0, 7), -1) + '-01' }, more)];
    const a = await W.send([w('Monthly', 'Sample Lead Engineer', 'Lead Site Engineer', 'Site Engineering', { basic: 28000, hra: 10000, allowance: 7000 }), w('Monthly', 'Sample HSE Officer', 'Site HSE Officer', 'HSE & Quality', { basic: 22000, hra: 6000, allowance: 4000 }), w('Daily', 'Sample TIG Welder', 'IBR TIG Welder', 'Welding & Fabrication', { dailyRate: 950, bata: 150 }), w('Daily', 'Sample Alignment Fitter', 'Alignment Fitter', 'Mechanical & Erection', { dailyRate: 850, bata: 150 })]);
    return a[0].state === 'saved' ? 'The four sample workers were saved.' : 'The four sample workers are safe on this device and will be sent.';
  }

  // ---------------------------------------------------------------- Registrations
  S.add('registrations', 'Registrations', {
    open: el => {
      el.innerHTML = S.syncRow('<label class="bp-btn soft">Import a returned file<input type="file" id="r-file" accept=".json,application/json" hidden></label>') + card('Inbox', S.search('r-find', 'Search', S.pick('r-state', 'Status', [['New', 'New'], ['Approved', 'Approved'], ['Rejected', 'Rejected'], ['', 'All']])) + '<div class="hr-cards" id="r-list"></div>', '', 'registrations');
      S.redraw('r-find', 'r-state');
      $('r-file').onchange = async e => {
        const f = e.target.files[0]; e.target.value = ''; if (!f) return;
        try {
          const o = JSON.parse(await f.text()); if (o.system !== 'BALSONS v2027' || !o.form) throw X.fail('BAD_INPUT', 'This is not a registration file of the v2027 form.');
          const r = await X.post(Object.assign({}, o.form, { action: 'register' }), 120000); await R.sync(); U.toast('The registration is in the inbox: ' + r.regId + '.');
        } catch (x) { U.toast(x.code ? S.problem(x, 'Importing a registration') : 'The file could not be read.'); }
      };
    },
    draw: () => {
      const rows = S.newest(live('Registrations').filter(r => (!$('r-state').value || r.status === $('r-state').value) && W.matches($('r-find').value, r.regId, (r.personal || {}).name, (r.personal || {}).phone, (r.trade || {}).trade, r.empId)), 'createdAt').slice(0, 60);
      $('r-list').innerHTML = rows.map((r, i) => { const p = r.personal || {}, t = r.trade || {}; return '<section class="hr-card">' + face(r.regId, p.name) + '<div><h3>' + esc(r.erasedAt ? 'Details erased' : p.name) + '</h3><p>' + esc(t.trade || '') + (t.dept ? ', ' + esc(t.dept) : '') + '</p><p class="bp-num">' + esc(r.regId || 'Waiting') + '</p></div><div class="wide">' + tag(r.status === 'New' ? 'warn' : r.status === 'Approved' ? 'ok' : 'done', r.status) + (r.empId ? ' ' + tag('', r.empId) : '') + (r.duplicate && r.status === 'New' ? ' ' + tag('bad', 'Already known: ' + r.duplicate) : '') + (r.reason ? '<p>Reason: ' + esc(r.reason) + '</p>' : '') + '<p class="bp-muted">Received ' + esc(when(r.createdAt)) + ', ' + esc((LANGUAGES.find(l => l[0] === r.language) || ['', r.language])[1]) + (r.erasedAt ? '. Erased ' + esc(when(r.erasedAt)) : '') + '</p></div>' + (r.erasedAt ? '' : '<div class="bp-row wide"><button type="button" class="bp-btn' + (r.status === 'New' ? '' : ' soft') + '" data-r="' + i + '">' + (r.status === 'New' ? 'Review' : 'Open') + '</button></div>') + '</section>'; }).join('') || '<p class="bp-empty">No registration here.</p>';
      $('r-list').querySelectorAll('[data-r]').forEach(b => { b.onclick = () => S.busy(b, () => review(rows[b.dataset.r])); });
      showFaces($('r-list'), 'Registrations');
    }
  });
  const FILE_NAMES = Object.assign({}, D.WORKER_FILES);
  async function review(r) {
    const o = await X.call('openRegistration', { recordId: r.recordId }), p = r.personal || {}, t = r.trade || {}, i = o.identity || {}, isNew = r.status === 'New';
    const dl = rows => '<dl class="ad-dl">' + rows.map(x => '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1] || '\u2014') + '</dd>').join('') + '</dl>', name = n => D.field('Employees', n).heading;
    U.openWindow((isNew ? 'Review ' : '') + r.regId, '<div class="hr-review">' + (o.photo ? '<img src="' + esc(o.photo) + '" alt="Photo">' : face('', p.name)) + '<div><h3 style="margin-top:0">' + esc(p.name) + '</h3>' + (o.duplicate ? '<div class="bp-note bad">Already known as ' + esc(o.duplicate) + '. Check that this person is not registered twice.</div>' : '') + dl([['Father or guardian', p.father], ['Date of birth', P.dmy(p.dob)], ['Gender', p.gender], ['Blood group', p.blood], ['Mobile', p.phone], ['Emergency contact', p.emergency], ['Address', p.address]]) + '</div></div>' +
      '<div class="bp-two"><div><h3 class="bp-group">Trade and safety</h3>' + dl([['Trade', t.trade], ['Department', t.dept], ['Site', t.site], ['Qualification', t.qualification], ['Certificate', t.certName], ['Valid until', t.certExpiry && P.dmy(t.certExpiry)]].concat(t.wanted ? [['The worker chose', P.CATEGORY[t.wanted]]] : [], t.agency ? [['Contractor on the form', [t.agency, t.workOrder, t.supervisor].filter(Boolean).join(', ')]] : [])) + '</div><div><h3 class="bp-group">Identity and bank</h3>' + dl(['aadhaar', 'pan', 'uan', 'esic', 'bank', 'account', 'ifsc'].map(n => [name(n), i[n]])) + '</div></div>' +
      '<h3 class="bp-group">Files</h3><div class="bp-row">' + o.files.map(f => '<button type="button" class="bp-btn soft" data-kind="' + f.kind + '">' + esc(FILE_NAMES[f.kind] || f.kind) + '</button>').join('') + '</div><p>' + (o.signature ? '<img class="hr-sign" src="' + esc(o.signature) + '" alt="Signature">' : '') + '<br><span class="bp-muted">Declaration accepted, wording ' + esc(r.consentVersion) + ', sent ' + esc(when(r.createdAt)) + '</span></p>' +
      '<div class="bp-row"><button type="button" class="bp-btn soft" id="rv-print">Print the dossier</button>' + (isNew ? '<button type="button" class="bp-btn danger" id="rv-no">Reject</button>' : r.status === 'Rejected' && !r.empId ? '<button type="button" class="bp-btn danger" id="rv-erase">Erase the details</button>' : '') + '</div>' +
      (isNew ? '<form id="rv"><h3 class="bp-group">Approve as</h3><div class="ad-fields">' + W.input('Employees', 'category', { id: 'rv-category', hint: 'HR decides this. The pay and the ID card depend on it.', options: [['', 'Choose'], ['Monthly', 'Monthly Basis'], ['Daily', 'Daily Wages Basis'], ['Contract', 'Contract Employee']] }) + ['name', 'trade', 'dept', 'site'].map(n => W.input('Employees', n, { id: 'rv-' + n, value: n === 'name' ? p.name : t[n], list: n === 'dept' ? S.names('Employees', 'dept', D.WORK_DEPARTMENTS) : undefined })).join('') + W.input('Employees', 'joinDate', { id: 'rv-joinDate', value: today() }) + '</div>' +
        '<div class="ad-fields" data-cat="Monthly" hidden>' + ['basic', 'da', 'hra', 'conveyance', 'allowance', 'tds'].map(n => W.input('Employees', n, { id: 'rv-' + n })).join('') + '</div><div class="ad-fields" data-cat="Daily" hidden>' + ['dailyRate', 'bata'].map(n => W.input('Employees', n, { id: 'rv-' + n, hint: n === 'dailyRate' ? 'Leave it empty if it is not known. It then shows as TBD.' : '' })).join('') + '</div><div class="ad-fields" data-cat="Direct" hidden>' + W.input('Employees', 'otRate', { id: 'rv-otRate' }) + '</div><div class="ad-fields" data-cat="Contract" hidden>' + W.input('Employees', 'contractorId', { id: 'rv-contractorId', options: contractors() }) + W.input('Employees', 'workOrderId', { id: 'rv-workOrderId', options: orders() }) + '</div><p class="bp-muted" data-cat="Contract" hidden>A contract worker has no pay or bank details in this portal. The bank details of the form are not taken over.</p>' +
        '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Approve and create the worker</button></form>' : ''), box => {
      box.querySelectorAll('[data-kind]').forEach(b => { b.onclick = () => S.busy(b, async () => { const f = await X.call('openRegistrationFile', { recordId: r.recordId, kind: b.dataset.kind }, 120000); openData(f); }); });
      $('rv-print').onclick = () => { const w = Object.assign({ empId: r.empId || r.regId, status: r.status, category: '' }, p, t, i); U.closeWindow(true); P.show(Object.assign(P.dossier(w, t.certName ? [{ type: 'Trade', reference: t.certName, expiry: t.certExpiry, status: 'Pending' }] : [], { photo: o.photo, files: o.files.map(f => ({ category: FILE_NAMES[f.kind], createdAt: r.createdAt })) }), { reference: 'DOS-' + r.regId })); };
      if ($('rv-erase')) $('rv-erase').onclick = () => { U.closeWindow(true); W.ask('Erase the details of ' + r.regId, 'Name, address, mobile, identity and bank numbers and the uploaded files of ' + p.name + ' are removed. Only the number, the dates and the reasons stay. The files lie in the Drive bin for 30 days, and backups made before today still hold the details. This cannot be undone here.', 'Erase', async why => { await S.direct('eraseRegistration', { recordId: r.recordId, reason: why }); delete faces[r.regId]; return 'The details of ' + r.regId + ' are erased.'; }); };
      if (!isNew) return;
      $('rv-no').onclick = () => { U.closeWindow(true); W.ask('Reject ' + r.regId, 'The registration of ' + p.name + ' leaves the inbox. It stays in the list of rejected forms with your reason. The details are erased by themselves after 90 days, or at once from there.', 'Reject', async why => U.outcome((await W.send([['Registrations', 'update', { status: 'Rejected', reason: why }, { recordId: r.recordId }]]))[0], 'The decision')); };
      const f = $('rv'), code = X.uid(), kind = () => { const c = f.elements.category.value; f.querySelectorAll('[data-cat]').forEach(d => { d.hidden = !(d.dataset.cat === c || (d.dataset.cat === 'Direct' && c && c !== 'Contract')); }); };
      f.elements.category.onchange = kind; kind();
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        W.mark(f);
        const c = f.elements.category.value, n = ['category', 'name', 'trade', 'dept', 'site', 'joinDate'].concat(c === 'Contract' ? ['contractorId', 'workOrderId'] : c === 'Daily' ? ['dailyRate', 'bata', 'otRate'] : ['basic', 'da', 'hra', 'conveyance', 'allowance', 'tds', 'otRate']), v = W.read(f, 'Employees', n);
        if (c === 'Daily' && v.dailyRate === '') v.dailyRate = C.TBD;
        if (c === 'Contract' && !v.contractorId) throw X.fail('BAD_INPUT', 'Choose the contractor of this worker.');
        const m = f.querySelector('.bp-msg'); m.textContent = 'Creating the worker and moving the files. This can take half a minute\u2026';
        try { const a = await S.direct('approveRegistration', { code: code, recordId: r.recordId, worker: v }); U.closeWindow(true); U.toast(v.name + ' is now ' + a.empId + '. Police and medical stand as Pending until you confirm them.'); delete faces[r.regId]; } catch (e) { W.mark(f, e.fields); throw e.code === 'OFFLINE' ? X.fail('OFFLINE', 'Approving needs the internet, because the files are moved to the folder of the worker.') : e; }
      });
    }, { wide: true });
  }
  function openData(f) { const m = f.file.match(/^data:([^;,]*);base64,(.*)$/s), url = URL.createObjectURL(new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: m[1] })), a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 120000); }

  // ---------------------------------------------------------------- Directory. The same screen serves all three categories.
  const TABS = [['Monthly Basis', 'monthly'], ['Daily Wages Basis', 'daily'], ['Contract Employees', 'contract']];
  H.workTabs = now => { const on = live('Employees').filter(e => e.status === 'Active'); return S.tabs(TABS.map(t => [t[0], t[1], on.filter(e => ({ Monthly: 'monthly', Daily: 'daily', Contract: 'contract' })[e.category] === t[1]).length]), now); };
  let cards = false; const chosen = new Set();
  /** The list of workers of one category. extra(): further text for the empty list. */
  H.directory = function (category) {
    const cols = () => [{ name: 'empId', label: 'ID', html: e => '<span class="bp-num">' + esc(e.empId || 'No number yet') + '</span><br>' + statusTag(e) + (e.cardReprint ? '<br>' + tag('warn', 'Card to reprint') : '') }, { name: 'name', edit: true }, { name: 'trade', edit: () => ({}) }, { name: 'dept', edit: { list: S.names('Employees', 'dept', D.WORK_DEPARTMENTS) } }, { name: 'site' }]
      .concat(category === 'Contract' ? [{ name: 'contractorId', html: e => esc(agency(e.contractorId)) + '<br><span class="bp-muted">' + esc((R.find('Work_Orders', 'workOrderId', e.workOrderId) || {}).number || 'No work order') + '</span>' }] : !isHr() ? [] : category === 'Daily' ? [{ name: 'dailyRate', num: true, edit: { hint: 'A number or TBD' }, html: e => typeof e.dailyRate === 'number' ? num(e.dailyRate) : tag('tbd', 'TBD') }, { name: 'bata', num: true, edit: true }] : [{ name: 'basic', num: true, edit: true, html: e => e.basic ? num(e.basic) : tag('tbd', 'TBD') }, { name: 'pay', label: 'Gross', num: true, html: e => esc(pay(e).replace(' a month', '')) }],
      [{ name: 'checks', label: 'Police and medical', html: e => ['Police', 'Medical'].map(t => '<span class="hr-check"><small>' + t + '</small> ' + certTag(e.empId, t) + '</span>').join('') }]);
    const rows = arg => S.newest(live('Employees').filter(e => e.category === category && (!$('d-state').value || e.status === $('d-state').value) && (!arg.tbd || payTbd(e)) && W.matches($('d-find').value, e.empId, e.name, e.trade, e.dept, e.site, String(e.aadhaar || '').slice(-4), String(e.pan || '').slice(-4), agency(e.contractorId))), 'createdAt');
    const actions = e => !e.empId ? [] : [['Open', () => S.run('worker:' + e.empId)], ['Edit', () => H.edit(e)], ['Documents', () => H.documents(e)], ['Certificates', () => H.certificates(e)], ['ID card', (x, b) => S.busy(b, () => idCards([e]))], ['More', () => more(e)]];
    return {
      html: arg => '<div class="bp-row">' + button('d-new', category === 'Contract' ? 'Add a contract worker' : 'Add a worker', '') + button('d-cards', 'Print all ID cards') + (isHr() ? button('d-csv', 'Roster CSV') : '') + button('d-many', 'Change chosen') + '<label class="bp-row"><input type="checkbox" id="d-view" style="width:22px;height:22px"' + (cards ? ' checked' : '') + '> Show as cards with photo</label></div>' +
        S.search('d-find', 'Search by ID, name, trade, site, or the last 4 signs of Aadhaar or PAN', S.pick('d-state', 'Status', [['Active', 'Active'], ['', 'All'], ['Hold', 'Hold'], ['Exited', 'Exited']])) + (arg === 'tbd' ? '<div class="bp-note">Only workers whose pay rate is TBD are shown. They are held out of the pay run. <button type="button" class="bp-link" data-go="' + (category === 'Daily' ? 'daily' : 'monthly') + '">Show all</button></div>' : '') + '<div id="d-list"></div>',
      wire: arg => {
        const get = () => rows({ tbd: arg === 'tbd' });
        chosen.clear(); S.redraw('d-find', 'd-state'); $('d-view').onchange = () => { cards = $('d-view').checked; $('d-list').removeAttribute('data-max'); S.draw(); };
        $('d-new').onclick = () => H.edit(null, category);
        S.act('d-cards', () => idCards(get().filter(e => e.empId && e.status !== 'Exited')));
        if ($('d-csv')) $('d-csv').onclick = () => W.csv('Roster_' + category, W.csvCols('Employees', ['empId', 'category', 'name', 'trade', 'dept', 'site', 'status', 'joinDate', 'exitDate']).concat(category === 'Contract' ? [['Contractor', e => agency(e.contractorId)], ['Work Order', e => (R.find('Work_Orders', 'workOrderId', e.workOrderId) || {}).number || '']] : [], ['Police', 'Medical', 'Safety'].flatMap(t => [[t, e => (cert(e.empId, t) || {}).status || 'No record'], [t + ' Expiry', e => (cert(e.empId, t) || {}).expiry || '']])), get());
        $('d-many').onclick = () => { const l = get().filter(e => chosen.has(e.recordId)); if (!l.length) { U.toast('Tick the workers in the table first.'); return; } S.several('Employees', l, Object.assign({ dept: { list: S.names('Employees', 'dept', D.WORK_DEPARTMENTS) }, trade: {}, status: { options: ['Active', 'Hold'] }, leaveYear: {} }, category === 'Contract' ? { workOrderId: { options: orders() } } : {}), () => { chosen.clear(); S.draw(); }); };
      },
      draw: arg => {
        const l = rows({ tbd: arg === 'tbd' }), el = $('d-list');
        if (!cards) { W.grid(el, { table: 'Employees', rows: l, pick: chosen, empty: 'No worker matches.', cols: cols(), actions: actions }); return; }
        const max = Number(el.dataset.max) || 24; el.onchange = null;
        el.innerHTML = '<div class="hr-cards">' + l.slice(0, max).map((e, i) => '<section class="hr-card ' + e.category + '" data-i="' + i + '">' + face(e.empId, e.name) + '<div><h3>' + esc(e.name) + W.state(e) + '</h3><p>' + esc(e.trade || 'No trade') + '</p><p class="bp-num">' + esc(e.empId || 'No number yet') + '</p></div><div class="wide"><p>' + esc([e.dept, e.site].filter(Boolean).join(', ')) + '</p>' + (isHr() || category === 'Contract' ? '<p><b>' + esc(pay(e)) + '</b></p>' : '') + '<p>Police ' + certTag(e.empId, 'Police') + ' Medical ' + certTag(e.empId, 'Medical') + '</p><p>' + statusTag(e) + (e.cardReprint ? ' ' + tag('warn', 'Card to reprint') : '') + '</p></div><div class="bp-row wide">' + W.steps(actions(e)) + '</div></section>').join('') + '</div>' + (l.length ? '' : '<p class="bp-empty">No worker matches.</p>') + (l.length > max ? '<button type="button" class="bp-btn soft" data-more>Show more (' + max + ' of ' + l.length + ')</button>' : '');
        el.onclick = ev => { if (ev.target.closest('[data-more]')) { el.dataset.max = max + 24; S.draw(); return; } const b = ev.target.closest('button'); if (!b) return; if (b.dataset.rest !== undefined) { W.rest(b); return; } const e = l[b.closest('[data-i]').dataset.i]; actions(e)[b.dataset.a][1](e, b); };
        showFaces(el);
      }
    };
  };
  [['monthly', 'Monthly'], ['daily', 'Daily']].forEach(([id, category]) => {
    const list_ = H.directory(category); let arg = '';
    S.add(id, P.CATEGORY[category], { open: (el, a) => { arg = a; el.innerHTML = H.workTabs(id) + card(P.CATEGORY[category] + ' workers', list_.html(a), '', 'workers'); list_.wire(a); }, draw: () => list_.draw(arg) });
  });
  function more(e) {
    const own = e.category !== 'Contract', l = [['Compliance dossier', () => dossier(e)], ['Site transfer', () => H.transfer(e)], ['Change history', () => W.history('Employees', e)]].concat(isHr() ? [['Mark as exited', () => leave(e)]] : [], own && isHr() ? [['Latest slip', () => H.slipOf(e)]] : [], [['Cancel this record', () => W.cancel('Employees', e, 'Use this only for a record that was made by mistake. A worker who leaves is marked as Exited.')]]);
    U.openWindow(e.empId + ' ' + e.name, '<div class="bp-row">' + l.map((x, i) => '<button type="button" class="bp-btn soft" data-i="' + i + '">' + esc(x[0]) + '</button>').join('') + '</div>', box => { box.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { U.closeWindow(true); l[b.dataset.i][1](); }; }); });
  }
  const exitReason = e => d => d.status === 'Exited' && tools(e.empId) && !isHr() ? 'This worker still has tools on loan. Why do you allow the exit?' : '';
  function leave(e) {
    if (tools(e.empId)) { U.openWindow('Hold Exit: ' + e.name, '<div class="bp-note bad">' + tools(e.empId) + (tools(e.empId) === 1 ? ' tool is' : ' tools are') + ' still on loan from Store. The exit can be completed when Store has taken everything back. Only Admin can allow an exception, with a reason.</div>'); return; }
    U.openWindow('Exit of ' + e.name, '<form><p>The worker leaves the working lists. The records stay. Collect the ID card.</p>' + U.field('x-date', 'Last working day', { type: 'date', value: today() }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Mark as exited</button></form>', box => { U.onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => { const a = await W.send([['Employees', 'update', { status: 'Exited', exitDate: U.val('x-date') }, { recordId: e.recordId }]]); U.closeWindow(true); U.toast(U.outcome(a[0], 'The exit')); }); });
  }
  /** Somebody with this name or this mobile is in the list already. */
  const twin = d => { const x = live('Employees').find(w => Y.same(w.name, d.name) || (d.phone && w.phone === d.phone)); return x ? (Y.same(x.name, d.name) ? 'A worker with this name' : 'A worker with this mobile number') + ' is already in the list: ' + (x.empId || 'waiting to be sent') + ', ' + x.name + (x.status === 'Exited' ? ', exited' : '') + '. If this is another person, press Save once more.' : ''; };
  H.edit = function (e, category, given) {
    const cat = e ? e.category : category, own = cat !== 'Contract', o = {
      blood: { options: BLOOD }, gender: { options: [['', 'Not set'], 'Male', 'Female', 'Other'] }, dept: { list: S.names('Employees', 'dept', D.WORK_DEPARTMENTS) }, trade: { list: S.names('Employees', 'trade') }, site: { list: S.names('Employees', 'site'), hint: e ? 'Use Site transfer when the worker moves, so that the history is kept.' : '' }, contractorId: { options: contractors(), required: !own }, workOrderId: { options: orders() },
      dailyRate: { hint: 'A number, or TBD when it is not known yet.' }, otRate: { hint: cat === 'Monthly' ? 'For one hour. Leave it empty for (Basic + HRA + DA) \u00f7 days of the month \u00f7 8. An amount here is used instead.' : 'For one hour. A number or TBD.' }, otFood: { hint: 'Yes: the pay run and the slip call the pay for overtime hours "Food allowance".' }, advance: { hint: 'Taken from the pay of every month until you empty it.' }, otherCut: { hint: 'Taken from the pay of every month.' }, fixedPf: { hint: FIXED_HINT }, fixedPt: { hint: FIXED_HINT }, fixedEsic: { hint: FIXED_HINT }, leaveYear: { hint: 'Casual, sick and earned leave together.' }, aadhaar: { hint: 'All 12 digits. Only the last 4 are shown afterwards.' }
    };
    W.record({ table: 'Employees', rec: e || null, title: e ? e.empId + ' ' + e.name : own ? 'New worker, ' + P.CATEGORY[cat] : 'New contract worker', what: 'The worker', options: o, reason: e ? exitReason(e) : null, warn: twin,
      data: e ? null : Object.assign({ category: cat, site: P.letterhead().site, joinDate: today(), status: 'Active' }, cat === 'Daily' ? { dailyRate: C.TBD } : {}, given), more: link => ['Police', 'Medical'].map(t => ['Compliance', 'create', { empId: link, type: t }]),
      groups: [['Work', ['name', 'trade', 'dept', 'site', 'status', 'joinDate', 'exitDate']]].concat(own ? [] : [['Contractor', ['contractorId', 'workOrderId']]], [['Personal', ['father', 'dob', 'gender', 'blood', 'phone', 'emergency', 'address', 'qualification']], ['Identity', ['aadhaar', 'pan', 'uan', 'esic']]], own ? [['Bank', ['bank', 'account', 'ifsc']], ['Pay', cat === 'Monthly' ? ['basic', 'da', 'hra', 'conveyance', 'allowance', 'otRate', 'otFood', 'tds', 'fixedPf', 'fixedPt', 'fixedEsic', 'advance', 'otherCut', 'leaveYear'] : ['dailyRate', 'bata', 'otRate', 'otFood', 'advance', 'otherCut', 'leaveYear']]] : []) });
  };

  // ---- ID cards, dossier
  async function idCards(l) {
    if (!l.length) return 'No worker is in this list.';
    let missing = '';
    try { await photos(l.map(e => e.empId)); } catch (x) { missing = ' The photos could not be loaded.'; }
    if (!X.connected() && l.some(e => !faces[e.empId], e.category === 'Contract' ? H.agency(e.contractorId) : '')) missing = ' Without a connection the cards have no photo.';
    const c = live('Compliance'), cards_ = l.map(e => P.idCard(e, c.filter(x => x.empId === e.empId), faces[e.empId], e.category === 'Contract' ? H.agency(e.contractorId) : '')), again = l.filter(e => e.cardReprint);
    P.show(Object.assign(l.length === 1 ? cards_[0] : P.several(cards_, l.length + ' ID cards', 2), { printed: () => { if (again.length) R.saveAll(again.map(e => ['Employees', 'update', { cardReprint: false }, { recordId: e.recordId }])); } }));
    return missing ? missing.trim() : undefined;
  }
  H.idCards = idCards;
  function dossier(e) {
    U.openWindow('Compliance dossier of ' + e.name, '<p>One page with the photo, the identity and every certificate.</p><div class="bp-row"><button type="button" class="bp-btn" id="ds-a">With hidden numbers</button><button type="button" class="bp-btn soft" id="ds-b">With full Aadhaar and PAN</button></div><p class="bp-muted">The full copy is written to the audit log. Give it only to someone who may have these numbers.</p>', () => {
      const make = full => async () => { let w = e; if (full) w = Object.assign({}, e, (await X.call('reveal', { table: 'Employees', recordId: e.recordId })).fields); await photos([e.empId]).catch(() => {}); U.closeWindow(true); P.show(P.dossier(w, live('Compliance').filter(c => c.empId === e.empId), { full: full, photo: faces[e.empId], agency: agency(e.contractorId), files: files(e.empId) })); };
      S.act('ds-a', make(false)); S.act('ds-b', make(true));
    });
  }

  // ---------------------------------------------------------------- Documents and certificates of one worker
  const files = id => live('Vault_Documents').filter(d => d.reference === id && d.department === 'hr').sort((a, b) => String(b.createdAt || 'z').localeCompare(String(a.createdAt || 'z')));
  /** A passport photo: the middle of the picture in the shape 5 : 6, small enough for the card. */
  async function portrait(file) {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw X.fail('BAD_INPUT', 'This picture type cannot be opened here. Use JPG or PNG.'); }), w = Math.min(img.width, img.height * 5 / 6), h = w * 6 / 5, c = document.createElement('canvas');
    c.width = 400; c.height = 480; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 480); x.drawImage(img, (img.width - w) / 2, (img.height - h) / 3, w, h, 0, 0, 400, 480);
    return c.toDataURL('image/jpeg', 0.85);
  }
  async function upload(e, category, file, expiry) {
    const r = await U.keepFile(category === D.WORKER_FILES.photo ? await portrait(file) : await U.shrink(file), { folder: FOLDER[e.category], title: category + ' of ' + e.name, reference: e.empId, category: category, expiry: expiry || '' });
    if (category === D.WORKER_FILES.photo) delete faces[e.empId];
    if (r.state === 'saved') R.sync();
    return r;
  }
  H.documents = function (e) {
    U.openWindow('Documents of ' + e.name, '<p class="bp-muted">The files go to the private folder of this worker in the HR vault. Adding a file does not change the police or medical status. You confirm that yourself under Certificates.</p><div class="hr-files" id="dc"></div>', box => {
      const vaults = (X.me().config || {}).vaultLink, draw = () => {
        const f = files(e.empId), known = Object.values(D.WORKER_FILES);
        $('dc').innerHTML = known.map((k, i) => { const have = f.filter(d => d.category === k); return '<div><b>' + esc(k) + '</b><span>' + (have.length ? tag('ok', 'Saved ' + P.dmy(P.dayOf(have[0].createdAt))) : tag('warn', 'Not saved')) + '</span><div class="bp-row">' + have.slice(0, 1).map(d => '<button type="button" class="bp-mini" data-open="' + esc(d.recordId) + '">Open</button>').join('') + '<label class="bp-mini">' + (have.length ? 'Replace' : 'Add') + '<input type="file" class="bp-hide" data-k="' + i + '" accept="image/*' + (k === D.WORKER_FILES.photo ? '' : ',application/pdf') + '"></label></div></div>'; }).join('') +
          f.filter(d => !known.includes(d.category)).map(d => '<div><b>' + esc(d.title) + '</b><span class="bp-muted">' + esc(d.category || '') + '</span><div class="bp-row"><button type="button" class="bp-mini" data-open="' + esc(d.recordId) + '">Open</button></div></div>').join('') + (vaults ? '<div><b>All files</b><span class="bp-muted">Folder ' + esc(e.empId) + '</span><a class="bp-mini" href="' + esc(vaults) + '" target="_blank" rel="noopener">Vault in Drive</a></div>' : '');
        $('dc').querySelectorAll('[data-open]').forEach(b => { b.onclick = () => U.openFile(b, b.dataset.open); });
        $('dc').querySelectorAll('[data-k]').forEach(i => { i.onchange = async () => { U.clean(); if (!i.files[0]) return; const l = i.parentElement; l.firstChild.textContent = 'Saving\u2026'; try { U.toast(U.outcome(await upload(e, known[i.dataset.k], i.files[0]), 'The file')); } catch (x) { U.toast(x.message); } if (box.isConnected) draw(); }; });
      };
      draw(); const fresh = () => { if (box.isConnected) { if (!/Saving/.test(box.textContent)) draw(); } else X.off('records', fresh); }; X.on('records', fresh);
    }, { wide: true });
  };
  const editCert = (e, rec, type) => W.record({ table: 'Compliance', rec: rec, data: rec ? null : { empId: e.empId, type: type }, title: CERTS[rec ? rec.type : type] + ' of ' + e.name, what: 'The certificate', options: { reference: { label: (rec ? rec.type : type) === 'Medical' ? 'Clinic or reference' : (rec ? rec.type : type) === 'Trade' ? 'Certificate name or number' : 'Reference' }, status: { hint: 'Set Verified only when you have seen the document.' }, result: { options: [['', 'Not set'], 'Applied', 'Fit', 'Fit with restriction'], hint: 'Applied for police, Fit for medical' }, issue: { label: 'Issue or examination date' } }, groups: [['Certificate', ['status', 'result', 'reference', 'issue', 'expiry', 'remarks']]] });
  const certCols = () => [{ name: 'type', html: c => '<b>' + esc(CERTS[c.type]) + '</b>' }, { name: 'status', edit: { options: ['Pending', 'Verified', 'Rejected'] } }, { name: 'reference', edit: true }, { name: 'issue', edit: true }, { name: 'expiry', edit: true, html: c => S.expiry(c.expiry) }];
  const fileKind = { Police: 'police', Medical: 'medical', Trade: 'cert', Safety: 'cert' };
  /** Lets the person choose a file for a certificate, and saves it with the expiry date. */
  function certFile(e, c) { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*,application/pdf'; i.onchange = async () => { if (!i.files[0]) return; U.toast('Saving the file\u2026'); try { U.toast(U.outcome(await upload(e, D.WORKER_FILES[fileKind[c.type]], i.files[0], c.expiry), 'The file')); } catch (x) { U.toast(x.message); } }; i.click(); }
  H.certificates = function (e) {
    U.openWindow('Certificates of ' + e.name, '<div id="ce"></div><div class="bp-row hr-gap" id="ce-add"></div>', box => {
      const draw = () => {
        const l = live('Compliance').filter(c => c.empId === e.empId);
        W.grid($('ce'), { table: 'Compliance', rows: l, empty: 'No certificate is recorded for this worker.', cols: certCols(), actions: c => [['Edit', () => editCert(e, c)], ['Add file', () => certFile(e, c)], ['Cancel', () => W.cancel('Compliance', c)]] });
        $('ce-add').innerHTML = Object.keys(CERTS).filter(t => t === 'Trade' || !l.some(c => c.type === t)).map(t => '<button type="button" class="bp-btn soft" data-t="' + t + '">Add ' + CERTS[t].toLowerCase() + '</button>').join('');
        $('ce-add').querySelectorAll('[data-t]').forEach(b => { b.onclick = () => editCert(e, null, b.dataset.t); });
      };
      draw(); const fresh = () => { if (box.isConnected && $('ce')) draw(); else X.off('records', fresh); }; X.on('records', fresh);
    }, { wide: true });
  };
  S.add('certificates', 'Certificates', {
    open: el => { el.innerHTML = card('Certificate tracker', '<p class="bp-muted">The same rule as on the Expiry Radar of Admin: expired is Blocked, 30 days before is Soon. Click a date to renew it.</p>' + S.search('c-find', 'Search', S.pick('c-type', 'Certificate', [['', 'All']].concat(Object.entries(CERTS))) + S.pick('c-state', 'Show', [['soon', 'Expired or due in 30 days'], ['', 'All'], ['bad', 'Expired'], ['pending', 'Pending']], live('Compliance').some(c => c.expiry && days(c.expiry) <= 30) ? 'soon' : '')) + '<div id="c-list"></div>', button('c-csv', 'Export CSV'), 'certificates'); S.redraw('c-find', 'c-type', 'c-state'); $('c-csv').onclick = () => W.csv('Certificates', [['Employee ID', c => c.empId], ['Name', c => nameOf(c.empId)], ['Certificate', c => CERTS[c.type]]].concat(W.csvCols('Compliance', ['status', 'reference', 'issue', 'expiry'])), certRows()); },
    draw: () => W.grid($('c-list'), { table: 'Compliance', rows: certRows(), empty: 'No certificate matches.', cols: [{ name: 'empId', label: 'Worker', html: c => '<b>' + esc(nameOf(c.empId)) + '</b><br><span class="bp-num">' + esc(c.empId) + '</span>' }].concat(certCols(), [{ name: 'state', label: 'State', html: c => c.expiry && days(c.expiry) <= 30 ? level(days(c.expiry)) : c.status === 'Verified' ? tag('ok', 'Valid') : tag('warn', c.status) }]), actions: c => { const e = employee(c.empId); return e ? [['Edit', () => editCert(e, c)], ['Add file', () => certFile(e, c)]] : []; } })
  });
  const certRows = () => { const on = new Set(live('Employees').filter(e => e.status !== 'Exited').map(e => e.empId)), s = $('c-state').value; return live('Compliance').filter(c => (on.has(c.empId) || c._waiting) && (!$('c-type').value || c.type === $('c-type').value) && (!s || (s === 'soon' ? c.status !== 'Rejected' && c.expiry && days(c.expiry) <= 30 : s === 'bad' ? c.status !== 'Rejected' && c.expiry && days(c.expiry) < 0 : c.status === 'Pending')) && W.matches($('c-find').value, c.empId, nameOf(c.empId), c.reference)).sort((a, b) => String(a.expiry || '9').localeCompare(String(b.expiry || '9'))); };

  // ---------------------------------------------------------------- Transfers and vacancies
  const workerInput = (id, filter) => '<div class="bp-field"><label for="' + id + '">Worker <span class="bp-need" aria-hidden="true">*</span></label><input id="' + id + '" list="' + id + '-l" required autocomplete="off" placeholder="Name or ID"><datalist id="' + id + '-l">' + live('Employees').filter(e => e.empId && e.status !== 'Exited' && (!filter || filter(e))).map(e => '<option value="' + esc(e.empId + ' ' + e.name) + '">').join('') + '</datalist></div>';
  /** The worker that was typed or chosen from the suggestions. */
  function workerOf(text) { const t = String(text || '').trim().toLowerCase(), l = live('Employees'), hit = l.find(e => e.empId && e.empId.toLowerCase() === t.split(' ')[0]) || (l.filter(e => e.name.toLowerCase() === t).length === 1 ? l.find(e => e.name.toLowerCase() === t) : null); if (!hit) throw X.fail('BAD_INPUT', 'Choose a worker from the suggestions.'); return hit; }
  Object.assign(H, { employee: employee, nameOf: nameOf, agency: agency, contractors: contractors, orders: orders, tools: tools, cert: cert, workerInput: workerInput, workerOf: workerOf, faces: faces, list: list, isHr: isHr, certTag: certTag, expiring: expiring, showFaces: showFaces });
  H.transfer = function (e) {
    const past = live('Site_Transfers').filter(t => t.empId === e.empId);
    U.openWindow('Transfer of ' + e.name, '<form><p>Now at <b>' + esc(e.site || 'no site') + '</b>.</p><div class="bp-two">' + W.input('Site_Transfers', 'to', { id: 't-to', label: 'New site', list: S.names('Employees', 'site') }) + W.input('Site_Transfers', 'date', { id: 't-date', label: 'From this day', value: today() }) + '</div>' + W.input('Site_Transfers', 'reason', { id: 't-reason' }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Record the transfer</button></form>' + (past.length ? '<h3>Earlier transfers</h3><ul class="bp-list">' + past.map(t => '<li>' + esc(P.dmy(t.date)) + ': ' + esc(t.from || '\u2014') + ' \u2192 <b>' + esc(t.to) + '</b></li>').join('') + '</ul>' : ''), box => {
      const f = box.querySelector('form'); U.onSubmit(f, f.querySelector('.bp-msg'), async () => { const a = await W.send([['Site_Transfers', 'create', Object.assign(W.read(f, 'Site_Transfers', ['to', 'date', 'reason']), { empId: e.empId })]]); U.closeWindow(true); U.toast(U.outcome(a[0], 'The transfer') + ' Print a new ID card.'); });
    });
  };
  S.add('transfers', 'Site transfers', {
    open: el => { el.innerHTML = '<div class="ad-side">' + card('Transfer a worker', '<form id="tf">' + workerInput('tf-who') + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Next</button></form>', '', 'transfers') + card('Transfers', S.search('tf-find') + '<div id="tf-list"></div>') + '</div>'; S.redraw('tf-find'); U.onSubmit($('tf'), $('tf').querySelector('.bp-msg'), async () => { H.transfer(workerOf(U.val('tf-who'))); }); },
    draw: () => W.grid($('tf-list'), { table: 'Site_Transfers', rows: S.newest(live('Site_Transfers').filter(t => W.matches($('tf-find').value, t.empId, nameOf(t.empId), t.from, t.to)), 'date'), empty: 'No transfer is recorded.', cols: [{ name: 'transferId', html: t => '<span class="bp-num">' + esc(t.transferId || 'No number yet') + '</span>' }, { name: 'empId', label: 'Worker', html: t => esc(nameOf(t.empId)) + '<br><span class="bp-num">' + esc(t.empId) + '</span>' }, { name: 'from' }, { name: 'to' }, { name: 'date' }, { name: 'reason' }], actions: t => [['Cancel', () => W.cancel('Site_Transfers', t, 'If the worker is still at the new site, the old site is set again.')]] })
  });
  const STAGES = ['Open', 'Collecting candidates', 'Interviews', 'Offer made', 'Joined'];
  S.add('vacancies', 'Open vacancies', {
    open: el => { el.innerHTML = '<div class="ad-side">' + card('Add a vacancy', S.formHtml('rq', W.input('Requisitions', 'role') + W.input('Requisitions', 'vacancies') + W.input('Requisitions', 'stage', { options: STAGES }) + W.input('Requisitions', 'note', { wide: true }), 'Add'), '', 'vacancies') + card('Vacancies', '<div id="rq-list"></div>') + '</div>'; W.form($('rq'), { what: 'The vacancy', build: () => [['Requisitions', 'create', W.read($('rq'), 'Requisitions', ['role', 'vacancies', 'stage', 'note'])]] }); },
    draw: () => W.grid($('rq-list'), { table: 'Requisitions', rows: S.newest(live('Requisitions')), empty: 'No vacancy is recorded.', cols: [{ name: 'requisitionId', html: r => '<span class="bp-num">' + esc(r.requisitionId || 'No number yet') + '</span>' }, { name: 'role', edit: true }, { name: 'vacancies', num: true, edit: true }, { name: 'stage', edit: { options: STAGES } }, { name: 'status', edit: { options: ['Open', 'Closed'] } }, { name: 'note', edit: true }], actions: r => [['Cancel', () => W.cancel('Requisitions', r)]] })
  });

  // ---------------------------------------------------------------- Backup file, import and Clear All
  S.add('data', 'Backup, import and clear', {
    open: el => {
      if (!isHr()) { el.innerHTML = '<div class="bp-note">Every database is copied to the vault each night. Only the HR seat can save, import or clear the HR records here.</div>'; return; }
      el.innerHTML = '<div class="bp-note">Every database is also copied to the vault each night. These buttons are for a copy of your own, or for a fresh start.</div><div class="ad-two">' + card('Save a backup file', '<p>The file holds every HR record with full identity and bank numbers. Keep it private.</p>' + pinForm('b1', '', 'Save the file'), '', 'data') + card('Import a backup file', '<p>Records that are missing or cancelled come back. Records that are in use now are not changed. A backup is made first.</p>' + pinForm('b2', '<div class="bp-field"><label for="b2-file">Backup file</label><input type="file" id="b2-file" accept=".json,application/json" required></div>' + U.field('b2-word', 'Type IMPORT to confirm', { plain: true }), 'Import')) + card('Clear All', '<p>Every HR record is cancelled and leaves the lists. Approved payroll months, approved bills and closed man-days stay. A backup is made first. It is refused while workers still have tools.</p>' + pinForm('b3', U.field('b3-word', 'Type CLEAR ALL to confirm', { plain: true }), 'Clear all HR records', 'danger')) + '</div>';
      const on = (id, fn) => U.onSubmit($(id), $(id).querySelector('.bp-msg'), async () => { try { U.toast(await fn(U.val(id + '-pin'))); $(id).reset(); } catch (e) { throw e.code === 'OFFLINE' ? X.fail('OFFLINE', 'This step needs the internet.') : e; } });
      on('b1', async pin => { const r = await S.direct('hrExport', { pin: pin }, LONG); B.paper.download('BALSONS_HR_backup_' + today() + '.json', JSON.stringify(r.file), 'application/json'); return 'The backup file was saved. Keep it private.'; });
      on('b2', async pin => { let o; try { o = JSON.parse(await $('b2-file').files[0].text()); } catch (e) { throw X.fail('BAD_INPUT', 'The file could not be read.'); } const r = await S.direct('hrImport', { pin: pin, confirm: U.val('b2-word'), file: o }, LONG); await R.sync(); return r.imported + ' records were imported.'; });
      on('b3', async pin => { const r = await S.direct('clearHr', { pin: pin, confirm: U.val('b3-word') }, LONG); await R.sync(); return r.cleared + ' records were cleared. The backup is in the vault of Admin.'; });
    },
    draw: () => {}
  });
  const LONG = 6 * 60000;                                              // these steps make a backup first
  const pinForm = (id, html, text, kind) => '<form id="' + id + '">' + html + U.field(id + '-pin', 'PIN of the HR seat', { pin: true }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn ' + (kind || '') + '" type="submit">' + esc(text) + '</button></form>';
})(self);
