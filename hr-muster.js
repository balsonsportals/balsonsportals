/* BALSONS v2027 HR Portal: the muster. One set of parts for the attendance of own staff and for the man-days of contract workers. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, H = B.hr, C = root.BALSONS_CHECKS, Y = root.BALSONS_PAYROLL;
  const esc = B.paper.esc, $ = U.$, tag = W.tag, live = S.live, num = S.num, today = () => C.todayIndia();
  const NAME = { P: 'Present', HD: 'Half day', A: 'Absent', WO: 'Weekly off', PH: 'Paid holiday', L: 'Leave' }, LATER = ['WO', 'PH', 'L'], LETTER = 'SMTWTFS';
  const KEEP = 120;                                                     // days that stay on the device
  H.oldest = () => Y.addDays(today(), -KEEP);

  /**
   * o: id, table, marks (which marks this muster has), workers(from, to), extra(worker): further fields of a new day,
   *    lock(worker, date): why this day cannot be changed, or nothing, banner: also say so above the month, what: name of the export
   * Returns the two views. s: { date, month, brush, find }, kept while the person moves between screens.
   */
  H.muster = function (o) {
    const s = { date: today(), month: today().slice(0, 7), brush: 'P', find: '' }, id = n => o.id + '-' + n;
    const book = () => { const m = new Map(); R.list(o.table).forEach(r => { if (r.empId && r.date) m.set(r.empId + '|' + r.date, r); }); return m; };
    const list = (from, to) => o.workers(from, to).filter(w => w.empId && W.matches(s.find, w.empId, w.name, w.trade)).sort((a, b) => a.name.localeCompare(b.name));
    const why = (w, date, mark) => !Y.inService(w, date) ? 'Not in service on this day' : date < H.oldest() ? 'This day is no longer on the device' : date > today() && !(mark ? LATER.includes(mark) : o.marks.some(m => LATER.includes(m))) ? 'This day has not come yet' : o.lock(w, date);
    const count = marks => { const n = {}; o.marks.forEach(m => { n[m] = 0; }); n.ot = 0; marks.forEach(r => { if (r && r.mark) { n[r.mark]++; n.ot += r.otHours || 0; } }); return n; };
    const totals = n => o.marks.map(m => tag('m-' + m, NAME[m] + ' ' + n[m])).join(' ') + (n.ot ? ' ' + tag('', 'Overtime ' + num(n.ot) + ' h') : '');

    /** Saves marks. A few go one by one and also work without internet. Many go in one step when the connection is there. */
    async function put(marks, onlyEmpty) {
      const at = book(), todo = marks.filter(m => { const r = at.get(m.empId + '|' + m.date); return !(onlyEmpty && r && r.mark) && !(!r && !m.mark) && !(r && r.mark === m.mark && (m.otHours === undefined || (r.otHours || '') === m.otHours)); });
      if (!todo.length) return 'Nothing to change.';
      if (todo.length > 10 && X.connected()) {
        let saved = 0; const bad = [];
        for (let i = 0; i < todo.length; i += 500) { const a = await S.direct('markDays', { table: o.table, onlyEmpty: !!onlyEmpty, marks: todo.slice(i, i + 500).map(m => ({ empId: m.empId, date: m.date, mark: m.mark, otHours: m.otHours })) }, 180000); saved += a.saved; bad.push(...a.refused); }
        return C.many(saved, 'mark was', 'marks were') + ' saved.' + (bad.length ? ' ' + bad.length + ' not accepted: ' + bad[0].error : '');
      }
      const answers = await R.saveAll(todo.map(m => { const r = at.get(m.empId + '|' + m.date), d = Object.assign({ mark: m.mark }, m.otHours === undefined ? {} : { otHours: m.otHours }, r && !r.mark ? o.extra(m.w) : {}); return r ? [o.table, 'update', d, { recordId: r.recordId }] : [o.table, 'create', Object.assign({}, o.extra(m.w), { date: m.date, empId: m.empId }, d)]; })), bad = answers.filter(a => a.state === 'refused'), wait = answers.filter(a => a.state === 'waiting').length;
      for (const a of bad) await R.remove(a.code, true);
      return bad.length ? 'Not accepted: ' + bad[0].error : wait ? C.many(wait, 'mark waits', 'marks wait') + ' on this device and will be sent when the internet is back.' : todo.length > 1 ? todo.length + ' marks were saved.' : '';
    }
    /** One tap. The screen shows it at once. */
    const tap = (w, date, mark, ot) => { const r = book().get(w.empId + '|' + date); put([{ w: w, empId: w.empId, date: date, mark: mark, otHours: ot !== undefined ? ot : (mark === 'A' || mark === 'L' || !mark) && r && r.otHours ? '' : undefined }]).then(t => { if (/^Not accepted/.test(t)) U.toast(t); }, e => U.toast(X.say(e))); };

    // ---- One day
    function dayHtml() {
      return '<div class="ad-filter"><div class="bp-field"><label for="' + id('date') + '">Day</label><input type="date" id="' + id('date') + '" value="' + s.date + '" min="' + H.oldest() + '"></div>' + '<div class="bp-row" style="margin-bottom:14px">' + S.button(id('prev'), 'Day before') + S.button(id('next'), 'Day after') + S.button(id('now'), 'Today') + '</div></div>' +
        S.search(id('find'), 'Search') + '<div class="bp-row">' + S.button(id('all'), 'Mark all present', '') + (o.marks.includes('WO') ? S.button(id('off'), 'Mark all as weekly off') + S.button(id('hol'), 'Mark all as holiday') : '') + '</div><div id="' + id('gate') + '"></div><div class="bp-row hr-gap" id="' + id('sum') + '"></div><ul class="hr-day" id="' + id('list') + '"></ul>';
    }
    function dayWire() {
      const d = $(id('date')), move = n => () => { d.value = Y.addDays(s.date, n); d.onchange(); };
      d.onchange = () => { if (!d.value) return; s.date = d.value; $(id('list')).removeAttribute('data-max'); S.draw(); };
      $(id('prev')).onclick = move(-1); $(id('next')).onclick = move(1); $(id('now')).onclick = () => { d.value = today(); d.onchange(); };
      $(id('find')).value = s.find; $(id('find')).oninput = () => { s.find = $(id('find')).value; S.draw(); };
      S.act(id('all'), () => everyone('P')); S.act(id('off'), () => everyone('WO')); S.act(id('hol'), () => everyone('PH'));
      const box = $(id('list'));
      box.onclick = e => { const b = e.target.closest('button[data-m]'); if (!b) return; const w = H.employee(b.closest('li').dataset.w); tap(w, s.date, b.getAttribute('aria-pressed') === 'true' ? '' : b.dataset.m); };
      box.onchange = e => { const i = e.target.closest('[data-ot]'); if (!i) return; const w = H.employee(i.closest('li').dataset.w), r = book().get(w.empId + '|' + s.date), v = i.value.trim() === '' ? '' : Number(i.value.replace(',', '.')); if (!r || !r.mark) { U.toast('Mark the day first.'); i.value = ''; return; } if (v !== '' && !(v >= 0 && v <= 16 && v * 2 % 1 === 0)) { U.toast('Overtime is 0 to 16 hours in steps of 0.5.'); i.value = r.otHours || ''; return; } tap(w, s.date, r.mark, v); };
      box.onfocusout = () => setTimeout(() => { if (box.isConnected) S.draw(); }, 80);
    }
    function dayDraw() {
      const box = $(id('list')), on = document.activeElement;
      const at = book(), l = list(s.date, s.date), max = 200, marks = l.map(w => at.get(w.empId + '|' + s.date)), n = count(marks);
      $(id('sum')).innerHTML = totals(n) + ' ' + tag(marks.some(r => !r || !r.mark) ? 'warn' : 'ok', 'Not marked ' + marks.filter(r => !r || !r.mark).length);
      gateHints(l, at);
      if (on && on.matches && on.matches('[data-ot]') && box.contains(on)) return;                 // not under a person who is typing
      const back = on && box.contains(on) && on.dataset.m ? [on.closest('li').dataset.w, on.dataset.m] : null;
      box.innerHTML = l.slice(0, max).map((w, i) => {
        const r = marks[i] || {}, stop = why(w, s.date), late = s.date > today();
        return '<li data-w="' + esc(w.empId) + '"><div><b>' + esc(w.name) + '</b>' + W.state(r) + '<br><span class="bp-num">' + esc(w.empId) + '</span> <span class="bp-muted">' + esc(w.trade || '') + '</span>' + (stop ? '<br><span class="bp-muted">' + esc(stop) + '</span>' : '') + '</div><div class="hr-marks" role="group" aria-label="Mark of ' + esc(w.name) + '">' + o.marks.map(m => '<button type="button" data-m="' + m + '" title="' + NAME[m] + '" aria-label="' + NAME[m] + '" aria-pressed="' + (r.mark === m) + '"' + (r.mark === m ? ' class="m-' + m + '"' : '') + (stop || (late && !LATER.includes(m)) ? ' disabled' : '') + '>' + m + '</button>').join('') + '</div><label><span class="bp-hide">Overtime hours of ' + esc(w.name) + '</span><input data-ot inputmode="decimal" placeholder="OT h" value="' + esc(r.otHours || '') + '"' + (stop || late || !r.mark || r.mark === 'A' || r.mark === 'L' ? ' disabled' : '') + '></label></li>';
      }).join('') || '<li><p class="bp-empty">No active worker matches on this day.</p></li>';
      if (back) { const b = box.querySelector('li[data-w="' + back[0] + '"] [data-m="' + back[1] + '"]'); if (b) b.focus(); }
    }
    async function everyone(mark) {
      const at = book(), l = list(s.date, s.date).filter(w => !why(w, s.date, mark)), have = l.filter(w => { const r = at.get(w.empId + '|' + s.date); return r && r.mark && r.mark !== mark; }), all = l.map(w => ({ w: w, empId: w.empId, date: s.date, mark: mark }));
      if (!l.length) return 'No worker of this list can be marked on this day.';
      if (!have.length) return put(all);
      U.openWindow('Mark all as ' + NAME[mark].toLowerCase(), '<p>' + have.length + ' of ' + l.length + ' workers already have another mark on ' + esc(P.dmy(s.date)) + ', for example ' + esc(have.slice(0, 3).map(w => w.name).join(', ')) + '.</p><div class="bp-row"><button type="button" class="bp-btn" id="ev-a">Fill only the empty ones</button><button type="button" class="bp-btn danger" id="ev-b">Replace all marks</button></div>', () => { const go = only => async () => { const t = await put(only ? all : all.map(m => mark === 'P' || mark === 'WO' || mark === 'PH' ? m : Object.assign(m, { otHours: '' })), only); U.closeWindow(true); return t; }; S.act('ev-a', go(true)); S.act('ev-b', go(false)); });
    }
    /** Workers that the Gate let in on this day and who have no mark yet. */
    function gateHints(l, at) {
      const day = t => new Date(Date.parse(t) + 19800000).toISOString().slice(0, 10), inside = new Set(live('Worker_Movements').filter(m => m.timeIn && day(m.timeIn) === s.date).map(m => m.empId)), who = l.filter(w => inside.has(w.empId) && !(at.get(w.empId + '|' + s.date) || {}).mark && !why(w, s.date, 'P'));
      $(id('gate')).innerHTML = who.length ? '<div class="bp-note"><b>' + C.many(who.length, 'worker') + ' checked in at the Main Gate</b> on this day and are not marked: ' + esc(who.slice(0, 5).map(w => w.name).join(', ')) + (who.length > 5 ? ' and others' : '') + '. ' + S.button(id('gate-go'), 'Mark them present') + '</div>' : '';
      S.act(id('gate-go'), () => put(who.map(w => ({ w: w, empId: w.empId, date: s.date, mark: 'P' })), true));
    }

    // ---- One month
    function monthHtml(more) {
      return '<div class="ad-filter"><div class="bp-field"><label for="' + id('month') + '">Month</label><input type="month" id="' + id('month') + '" value="' + s.month + '" max="' + Y.addMonths(today().slice(0, 7), 1) + '"></div>' + S.search(id('find'), 'Search').replace('<div class="ad-filter">', '').replace(/<\/div>$/, '') + '</div><p class="bp-muted">Choose a mark, then touch the days. Touch a day again to clear it.</p><div class="hr-brush"><div class="hr-marks" id="' + id('brush') + '">' + o.marks.map(m => '<button type="button" class="m-' + m + '" data-b="' + m + '">' + m + '<span class="bp-hide"> ' + NAME[m] + '</span></button>').join('') + '<button type="button" data-b="OT">OT</button><button type="button" data-b="">Clear</button></div></div><div class="bp-row">' + (o.marks.includes('WO') ? S.button(id('sun'), 'Sundays as weekly off') : '') + S.button(id('fill'), 'Empty days as present') + (more || '') + '</div><div id="' + id('note') + '"></div><div class="hr-month" id="' + id('grid') + '" tabindex="0" aria-label="Month"></div>';
    }
    function monthWire() {
      $(id('month')).onchange = () => { if (!$(id('month')).value) return; s.month = $(id('month')).value; S.draw(); };
      $(id('find')).value = s.find; $(id('find')).oninput = () => { s.find = $(id('find')).value; S.draw(); };
      const brush = () => $(id('brush')).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.b === s.brush)));
      $(id('brush')).onclick = e => { const b = e.target.closest('button'); if (b) { s.brush = b.dataset.b; brush(); } }; brush();
      $(id('grid')).onclick = e => {
        const b = e.target.closest('button[data-d]'); if (!b) return;
        const w = H.employee(b.dataset.w), d = b.dataset.d, r = book().get(w.empId + '|' + d) || {};
        if (s.brush === 'OT') { if (!r.mark || r.mark === 'A' || r.mark === 'L') { U.toast('Overtime needs a day that is marked as worked.'); return; } overtime(w, d, r); return; }
        if (s.brush && d > today() && !LATER.includes(s.brush)) { U.toast('That day has not come yet. Only a weekly off, a holiday or leave can be marked ahead.'); return; }
        tap(w, d, r.mark === s.brush ? '' : s.brush);
      };
      const fill = (mark, days) => ask(mark, days);
      S.act(id('sun'), () => fill('WO', d => Y.isSunday(d))); S.act(id('fill'), () => fill('P', d => d <= today() && !Y.isSunday(d)));
    }
    function ask(mark, days) {
      const from = s.month + '-01', to = Y.monthEnd(s.month), at = book(), todo = [];
      list(from, to).forEach(w => Y.dates(from, to).filter(days).forEach(d => { if (!why(w, d, mark) && !(at.get(w.empId + '|' + d) || {}).mark) todo.push({ w: w, empId: w.empId, date: d, mark: mark }); }));
      if (!todo.length) return 'No empty day is left for this.';
      W.ask('Fill ' + P.monthName(s.month), todo.length + ' empty days get the mark "' + NAME[mark] + '". ' + (mark === 'P' ? 'Sundays stay empty. ' : '') + 'Marks that were made before stay as they are.', 'Fill the days', () => put(todo, true), { noReason: true, calm: true });
    }
    function overtime(w, d, r) { U.openWindow('Overtime of ' + w.name, '<form><p>' + esc(P.dmy(d)) + '</p>' + W.input(o.table, 'otHours', { id: 'ot-h', value: r.otHours, hint: '0 to 16 hours, in steps of 0.5' }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save</button></form>', box => { U.onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => { const v = U.val('ot-h') === '' ? '' : Number(U.val('ot-h').replace(',', '.')), t = await put([{ w: w, empId: w.empId, date: d, mark: r.mark, otHours: v }]); if (/^Not accepted/.test(t)) throw X.fail('BAD_INPUT', t); U.closeWindow(true); }); }); }
    function monthDraw() {
      const from = s.month + '-01', to = Y.monthEnd(s.month), dates = Y.dates(from, to), at = book(), l = list(from, to), box = $(id('grid')), x = box.scrollLeft, y = box.scrollTop, on = document.activeElement, back = on && box.contains(on) && on.dataset.d ? [on.dataset.w, on.dataset.d] : null;
      $(id('note')).innerHTML = from < H.oldest() ? '<div class="bp-note">This device keeps ' + KEEP + ' days of the muster. Days before ' + esc(P.dmy(H.oldest())) + ' are safe in the main records and are not shown here.</div>' : '';
      const stop = new Map(l.map(w => [w.empId, o.banner && o.lock(w, from) || '']));
      box.innerHTML = l.length ? '<table><thead><tr><th>Worker</th>' + dates.map(d => { const g = new Date(d + 'T00:00:00Z').getUTCDay(); return '<th' + (g ? '' : ' class="sun"') + '>' + Number(d.slice(8)) + '<small>' + LETTER[g] + '</small></th>'; }).join('') + (o.totals || ['Days', 'OT']).map(t => '<th>' + t + '</th>').join('') + '</tr></thead><tbody>' + l.slice(0, 150).map(w => {
        const marks = dates.map(d => at.get(w.empId + '|' + d)), n = count(marks), work = n.P + n.HD / 2;
        return '<tr><td title="' + esc(w.name + ' ' + w.empId) + '"><b>' + esc(w.name) + '</b><br><span class="bp-muted">' + esc(w.empId) + '</span></td>' + dates.map((d, i) => { const r = marks[i] || {}, no = why(w, d); return '<td><button type="button" tabindex="' + (back && back[0] === w.empId && back[1] === d || (!back && !i) ? 0 : -1) + '" data-w="' + esc(w.empId) + '" data-d="' + d + '" class="' + (r.mark ? 'm-' + r.mark : '') + (r._waiting ? ' wait' : '') + '"' + (no ? ' disabled title="' + esc(no) + '"' : '') + ' aria-label="' + esc(w.name) + ', ' + esc(P.dmy(d)) + ', ' + (NAME[r.mark] || 'not marked') + '">' + (r.mark || '') + (r.otHours ? '<sup>' + r.otHours + '</sup>' : '') + '</button></td>'; }).join('') + '<td class="sum">' + num(work) + '</td><td class="sum">' + num(n.ot) + '</td></tr>';
      }).join('') + '</tbody></table>' : '<p class="bp-empty">No worker of this list was in service in this month.</p>';
      box.scrollLeft = x; box.scrollTop = y;
      if (back) { const b = box.querySelector('[data-w="' + back[0] + '"][data-d="' + back[1] + '"]'); if (b) b.focus({ preventScroll: true }); }
      const locked = Array.from(new Set(stop.values())).filter(Boolean); if (locked.length) $(id('note')).innerHTML += '<div class="bp-note">' + esc(locked.join(' ')) + '</div>';
      box.onkeydown = e => { const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -dates.length, ArrowDown: dates.length }[e.key]; if (!k || !e.target.dataset.d) return; e.preventDefault(); const all = Array.from(box.querySelectorAll('button[data-d]')); for (let i = all.indexOf(e.target) + k; i >= 0 && i < all.length; i += k) if (!all[i].disabled) { all[i].tabIndex = 0; all[i].focus(); break; } };
    }
    /** Every day of the month beside each other, for the export. */
    function csv(more) {
      const from = s.month + '-01', to = Y.monthEnd(s.month), dates = Y.dates(from, to), at = book(), l = list(from, to), get = (w, d) => at.get(w.empId + '|' + d) || {};
      W.csv((o.what || 'Muster') + '_' + s.month, [['Employee ID', w => w.empId], ['Name', w => w.name], ['Trade', w => w.trade]].concat(more || [], dates.map(d => [d, w => (get(w, d).mark || '') + (get(w, d).otHours ? ' +' + get(w, d).otHours : '')]), o.marks.map(m => [NAME[m], w => count(dates.map(d => get(w, d)))[m]]), [['Overtime Hours', w => count(dates.map(d => get(w, d))).ot], ['Not Marked', w => dates.filter(d => d <= today() && Y.inService(w, d) && !get(w, d).mark).length]]), l);
    }
    return { state: s, put: put, tap: tap, book: book, day: { html: dayHtml, wire: dayWire, draw: dayDraw }, month: { html: monthHtml, wire: monthWire, draw: monthDraw }, csv: csv };
  };

  // ---------------------------------------------------------------- Attendance of monthly and daily staff
  let cat = '', runs = {};
  const own = H.muster({ id: 'at', table: 'Attendance', marks: ['P', 'A', 'HD', 'WO', 'PH', 'L'], what: 'Attendance', banner: true, extra: () => ({}),
    workers: (from, to) => live('Employees').filter(w => w.category !== 'Contract' && (!cat || w.category === cat) && w.status !== 'Hold' && !(w.joinDate && w.joinDate > to) && !(w.exitDate && w.exitDate < from) && !(w.status === 'Exited' && !w.exitDate)),
    lock: (w, date) => { const r = runs[date.slice(0, 7) + '|' + w.category]; return r === 'Approved' ? 'The ' + w.category.toLowerCase() + ' payroll of ' + P.monthName(date.slice(0, 7)) + ' is approved and locked.' : r === 'Submitted' ? 'The ' + w.category.toLowerCase() + ' payroll of ' + P.monthName(date.slice(0, 7)) + ' is with Admin.' : ''; } });
  H.attendance = own;
  let mode = 'day';
  S.add('attendance', 'Attendance', {
    open: (el, arg) => {
      if (arg) mode = arg === 'month' ? 'month' : 'day';
      el.innerHTML = S.tabs([['One day', 'attendance:day'], ['Whole month', 'attendance:month']], 'attendance:' + mode) + (mode === 'day' ? S.card('Check in with the card', '<form id="qi" class="ad-filter"><div class="bp-field"><label for="qi-id">Scan or type an ID, then press Enter</label><input id="qi-id" autocomplete="off" autocapitalize="characters"></div><button type="submit" class="bp-btn">Mark present</button><button type="button" class="bp-btn soft" id="qi-cam">Use the camera</button></form><p id="qi-out" class="bp-muted" role="status">Marks the worker present on the day that is chosen below.</p>', '', 'attendance') : '') +
        S.card(mode === 'day' ? 'Daily muster' : 'Monthly muster', S.pick('at-cat', 'Category', [['', 'Monthly and daily staff'], ['Monthly', 'Monthly Basis'], ['Daily', 'Daily Wages Basis']], cat) + own[mode].html(), S.button('at-csv', 'Muster CSV'), 'attendance') + '<p class="bp-muted">Contract workers are marked in <button type="button" class="bp-link" data-go="contract:muster">Contract Employees</button>.</p>';
      $('at-cat').onchange = () => { cat = $('at-cat').value; S.draw(); };
      own[mode].wire();
      $('at-csv').onclick = () => U.openWindow('Muster CSV', '<form>' + W.input('Pay_Runs', 'month', { id: 'cs-m', value: mode === 'day' ? own.state.date.slice(0, 7) : own.state.month }) + S.pick('cs-c', 'Category', [['', 'Monthly and daily staff'], ['Monthly', 'Monthly Basis'], ['Daily', 'Daily Wages Basis']], cat) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Export</button></form>', box => { U.onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => { const m = U.val('cs-m'), c = $('cs-c').value, was = [own.state.month, own.state.find, cat]; if (Y.monthEnd(m) < H.oldest()) throw X.fail('BAD_INPUT', 'This device keeps 120 days. The payroll CSV shows the paid days of older months.'); own.state.month = m; own.state.find = ''; cat = c; own.csv([['Category', w => w.category]]); own.state.month = was[0]; own.state.find = was[1]; cat = was[2]; U.closeWindow(true); }); });
      if (mode !== 'day') return;
      $('qi').onsubmit = e => { e.preventDefault(); const v = $('qi-id').value; $('qi-id').value = ''; $('qi-out').textContent = checkIn(v); $('qi-id').focus(); };
      $('qi-cam').onclick = () => camera();
    },
    draw: () => { runs = {}; live('Pay_Runs').forEach(r => { runs[r.payRunId || r.month + '|' + r.category] = r.status; }); own[mode].draw(); }
  });
  /** Marks one worker present by card, ID or the code of an older card. Returns what to tell the person. */
  function checkIn(raw) {
    const c = B.qr.read(raw), w = H.employee(c.type === 'worker' ? c.id : String(raw).trim().toUpperCase()), d = own.state.date;
    if (!w) return 'This is not a worker of the list: ' + String(raw).slice(0, 40);
    if (w.status !== 'Active') return w.name + ' is marked as ' + w.status.toLowerCase() + '. Nothing was marked.';
    if (d > today()) return 'Choose today or an earlier day.';
    if (w.category === 'Contract') { if (!w.workOrderId) return w.name + ' has no work order. Add it in Contract Employees first.'; const m = H.contractMuster, r = m.book().get(w.empId + '|' + d); if (r && r.mark === 'P') return w.name + ' is already present on ' + P.dmy(d) + '.'; m.tap(w, d, 'P'); return w.name + ' (contract) is marked present on ' + P.dmy(d) + '.'; }
    const r = own.book().get(w.empId + '|' + d); if (r && r.mark === 'P') return w.name + ' is already present on ' + P.dmy(d) + '.';
    if (r && r.mark) return w.name + ' has the mark ' + NAME[r.mark] + ' on ' + P.dmy(d) + '. Change it in the list below.';
    own.tap(w, d, 'P'); return w.name + ' is marked present on ' + P.dmy(d) + '.';
  }
  H.checkIn = checkIn;
  /** The camera stays open, so that workers can show their cards one after the other. */
  function camera() {
    let stop = () => {}, last = '', at = 0;
    U.openWindow('Check in with the camera', '<div id="qc"></div><p id="qc-out" role="status"><b>Hold the card in front of the camera.</b></p><p class="bp-muted">The window stays open for the next card.</p>', async box => {
      try { stop = await B.qr.camera($('qc'), t => { if (!box.isConnected) { stop(); return; } if (t === last && Date.now() - at < 4000) return; last = t; at = Date.now(); $('qc-out').innerHTML = '<b>' + esc(checkIn(t)) + '</b>'; if (navigator.vibrate) navigator.vibrate(60); }, true); } catch (e) { if (box.isConnected) $('qc-out').textContent = 'The camera could not be opened. Allow it in the browser, or type the ID.'; }
    }, { closed: () => stop() });
  }
})(self);
