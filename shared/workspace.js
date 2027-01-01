/* BALSONS v2027 editing parts for every portal: fields made from the dictionary, a window for a full record,
 * editing in the row, cancelling with a reason, the change history and lists that turn into cards on a phone. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$;
  const tag = (kind, text) => '<span class="bp-tag ' + kind + '">' + esc(text) + '</span>';
  const localTime = iso => iso ? new Date(Date.parse(iso) + 19800000).toISOString().slice(0, 16) : '';
  const isoTime = local => local ? new Date(local + ':00+05:30').toISOString() : '';
  const nowLocal = () => localTime(new Date(X.now()).toISOString());
  /** An amount without its sign: whole rupees as they are, any other amount with two digits for the paise. */
  const money = n => Number(n).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });
  /** The value as a person reads it. */
  function show(table, name, v) {
    const f = D.field(table, name);
    if (v === '' || v === undefined || v === null) return '';
    if (f.type === 'b') return v ? 'Yes' : 'No';
    if (f.type === 'd') return B.docs.dmy(v);
    if (f.type === 't') return when(v);
    if (f.type === 'm') return money(v);
    if (f.type === 'j') return typeof v === 'object' ? Object.values(v).filter(x => typeof x !== 'object').join(', ') : String(v);
    return typeof v === 'number' ? v.toLocaleString('en-IN') : String(v);
  }
  /** A text of the log with its days and times as a person reads them: the server writes times in UTC. */
  const readable = t => String(t).replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, x => when(x)).replace(/\b\d{4}-\d\d-\d\d\b/g, x => B.docs.dmy(x));
  /** Where the record is now: nothing when the gateway has it. */
  const state = r => r._refused ? ' ' + tag('bad', 'Not accepted') : r._waiting ? ' ' + tag('send', 'Waiting to send') : '';

  // ---------------------------------------------------------------- Fields
  /** o: label, options, value, required, list (suggestions), hint, id */
  function input(table, name, o) {
    o = o || {};
    const f = D.field(table, name), id = o.id || 'f-' + name, v = o.value === undefined ? '' : o.value, need = o.required === undefined ? !!f.req : o.required;
    const same = ' id="' + id + '" name="' + name + '"' + (need ? ' required' : '') + ' aria-describedby="' + id + '-m"';
    const options = o.options || (f.one ? (need ? [] : [['', 'Not set']]).concat(f.one.filter(x => x !== 'Cancelled')) : f.type === 'b' ? [['', 'No'], ['YES', 'Yes']] : null);
    let html;
    if (options) html = '<select' + same + '>' + options.map(x => { const p = Array.isArray(x) ? x : [x, x]; return '<option value="' + esc(p[0]) + '"' + (String(p[0]) === String(v === true ? 'YES' : v) ? ' selected' : '') + '>' + esc(p[1]) + '</option>'; }).join('') + '</select>';
    else if (f.type === 'l') html = '<textarea' + same + ' rows="2" maxlength="2000">' + esc(v) + '</textarea>';
    else {
      const type = f.type === 'd' ? 'date' : f.type === 't' ? 'datetime-local' : f.check === 'mobile' ? 'tel' : f.check === 'month' ? 'month' : 'text', num = ['n', 'm', 'q'].includes(f.type);
      html = '<input' + same + ' type="' + type + '" value="' + esc(f.type === 't' ? localTime(v) : v) + '" autocomplete="off"' + (num ? ' inputmode="' + (f.type === 'q' ? 'text' : 'decimal') + '"' : '') + (type === 'text' ? ' maxlength="300"' : '') + (o.list ? ' list="' + id + '-l"' : '') + (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') + '>' +
        (o.list ? '<datalist id="' + id + '-l">' + o.list.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>' : '');
    }
    return '<div class="bp-field"' + (o.wide ? ' style="grid-column:1/-1"' : '') + '><label for="' + id + '">' + esc(o.label || f.heading) + (need ? ' <span class="bp-need" aria-hidden="true">*</span>' : '') + '</label>' + html + (o.hint ? '<small>' + esc(o.hint) + '</small>' : '') + '<small class="bp-bad" id="' + id + '-m"></small></div>';
  }
  /** The typed values of these fields, in the form that is stored. */
  function read(box, table, names) {
    const out = {};
    names.forEach(n => { const el = box.querySelector('[name="' + n + '"]'); if (!el) return; const f = D.field(table, n); out[n] = C.clean(f, f.type === 't' ? isoTime(el.value) : f.type === 'b' ? el.value === 'YES' : el.value); });
    return out;
  }
  function mark(box, fields) {
    box.querySelectorAll('.bp-bad').forEach(m => { m.textContent = ''; }); box.querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
    Object.entries(fields || {}).forEach(([n, text], i) => { const el = box.querySelector('[name="' + n + '"]'); if (!el) return; el.setAttribute('aria-invalid', 'true'); const m = $(el.id + '-m'); if (m) m.textContent = text; if (!i) el.focus(); });
  }
  /** How long an operator waits for the answer of Google (ms). People queue at the Gate, and its papers already have their numbers, so the Gate waits only a moment. */
  const patience = () => B.session.me().seat === 'gate' ? 1200 : 8000;
  /**
   * Saves entries. If the gateway refuses one, nothing stays in the waiting list and the form that is still open shows why.
   * After the time above the form is free again: the entry is safe on the device, goes on being sent, and a refusal is then shown as a message.
   */
  async function send(list) {
    const answers = await R.saveAll(list, patience()), bad = answers.find(a => a.state === 'refused');
    if (!bad) return answers;
    for (const a of answers.filter(a => a.state === 'refused' || (a.state === 'waiting' && answers[0].state === 'refused'))) await R.remove(a.code, true);
    throw X.fail('BAD_INPUT', bad.error + (!answers.some(a => a.state === 'saved') ? '' : await takenBack(list, answers) ? ' Nothing was kept. Correct it and save again.' : ' The entries before it were saved.'));
  }
  /** A new record with a refused line is taken back, so that saving again does not make a second one. undo[table]: how, when a plain cancel is not the way. Tells whether nothing is left. */
  const undo = {};
  async function takenBack(list, answers) {
    const why = 'One of its lines was refused while it was made', saved = i => answers[i].state === 'saved' || answers[i].state === 'clash', lines = code => list.map((e, i) => i).filter(i => Object.values(list[i][2] || {}).includes('@' + code));
    const gone = new Set();
    for (const [i, [table, step, , more]] of list.entries()) {
      const code = (more || {}).code; if (step !== 'create' || !code || !saved(i) || lines(code).every(saved)) continue;
      try {
        if (undo[table]) await undo[table](code, why); else { const a = (await R.saveAll([[table, 'cancel', {}, { recordId: code, reason: why }]]))[0]; if (a.state === 'refused') { await R.remove(a.code, true); continue; } }
        gone.add(i); lines(code).forEach(n => gone.add(n));
      } catch (e) { /* it stays, and the message says so */ }
    }
    return list.every((e, i) => !saved(i) || gone.has(i));
  }
  /** Connects a form: checks, saves, empties it and says where the entry is now. o: box, build() returns the entries, what, done(answers), send(entries) when they are not simply sent */
  function form(el, o) {
    U.onSubmit(el, el.querySelector('.bp-msg'), async () => {
      mark(el);
      try {
        const a = await (o.send || send)(await o.build());
        U.clean(); if (!o.keep) { el.reset(); if (o.after) o.after(); }
        U.toast(U.outcome(a[0], o.what)); if (o.done) o.done(a);
      } catch (e) { mark(el, e.fields); throw e; }
    });
  }

  // ---------------------------------------------------------------- One record in a window
  /**
   * o: table, rec, title, groups: [[heading, [names]]], options: { name: settings for input() }, data: fixed values for a new record,
   *    reason(changes): text of the question when a reason is needed, hidden: true shows a button for the private details, done(answer),
   *    more(link): further entries that belong to a new record; link points to it, warn(data): what looks wrong on a new record; saving once more keeps it
   */
  function record(o) {
    let warned = '';
    const isNew = !o.rec, hidden = (o.rec || {})._hidden || [], opened = Object.assign({}, o.rec);
    const draw = secret => {
      const names = o.groups.flatMap(g => g[1]).filter(n => isNew || secret || !D.field(o.table, n).private || (hidden.length === 0 && !/\u2022/.test(opened[n] || '')));
      const left = o.groups.flatMap(g => g[1]).length > names.length;
      U.openWindow(o.title, '<form>' + o.groups.map(g => { const l = g[1].filter(n => names.includes(n)); return l.length ? '<h3 class="bp-group">' + esc(g[0]) + '</h3><div class="bp-two">' + l.map(n => input(o.table, n, Object.assign({ value: opened[n] === undefined ? (o.data || {})[n] : opened[n], id: 'w-' + n }, (o.options || {})[n]))).join('') + '</div>' : ''; }).join('') +
        (left ? '<div class="bp-note">' + (hidden.length ? 'Contact, identity, bank and pay details are hidden.' : 'Full identity and account numbers are hidden.') + ' Opening them is written to the audit log. <button type="button" class="bp-link" id="w-open">Open private details</button></div>' : '') +
        '<div class="bp-field" id="w-reason-box" hidden><label for="w-reason">Reason</label><input id="w-reason" maxlength="500"></div><div class="bp-msg" role="alert"></div><div class="bp-row"><button class="bp-btn" type="submit">Save</button><button type="button" class="bp-btn soft" id="w-cancel">Cancel</button></div></form>', box => {
        const el = box.querySelector('form');
        $('w-cancel').onclick = () => U.closeWindow();
        if (left) $('w-open').onclick = async () => { try { Object.assign(opened, (await X.call('reveal', { table: o.table, recordId: o.rec.recordId })).fields); draw(true); } catch (e) { box.querySelector('.bp-msg').textContent = X.say(e); } };
        U.onSubmit(el, el.querySelector('.bp-msg'), async () => {
          mark(el);
          const typed = read(el, o.table, names), data = {};
          Object.keys(typed).forEach(n => { if (isNew ? typed[n] !== '' : JSON.stringify(typed[n]) !== JSON.stringify(opened[n] === undefined ? '' : opened[n])) data[n] = typed[n]; });
          if (!Object.keys(data).length) { U.closeWindow(true); U.toast('Nothing was changed.'); return; }
          const ask = o.reason && o.reason(data), reason = $('w-reason').value.trim();
          const odd = isNew && o.warn ? o.warn(data) : ''; if (odd && odd !== warned) { warned = odd; throw X.fail('BAD_INPUT', odd); }
          if (ask && reason.length < 3) { $('w-reason-box').hidden = false; $('w-reason-box').querySelector('label').textContent = ask; $('w-reason').focus(); throw X.fail('BAD_INPUT', 'Please give the reason.'); }
          try {
            const code = X.uid(), a = await send([[o.table, isNew ? 'create' : 'update', isNew ? Object.assign({}, o.data, data) : data, isNew ? { code: code } : { recordId: o.rec.recordId, reason: reason }]].concat(isNew && o.more ? o.more('@' + code) : []));
            U.closeWindow(true); U.toast(U.outcome(a[0], o.what || 'The record')); if (o.done) o.done(a[0]);
          } catch (e) { mark(el, e.fields); throw e; }
        });
      });
    };
    draw(false);
  }
  /** Asks one question before a step that cannot simply be undone. run(reason) */
  function ask(title, text, button, run, o) {
    o = o || {};
    U.openWindow(title, '<form><p>' + esc(text) + '</p>' + (o.noReason ? '' : U.field('w-why', o.optional ? 'Comment, if you want to write one' : 'Reason', { max: 300, required: !o.optional })) + '<div class="bp-msg" role="alert"></div><div class="bp-row"><button class="bp-btn' + (o.calm ? '' : ' danger') + '" type="submit">' + esc(button) + '</button><button type="button" class="bp-btn soft" id="w-no">Go back</button></div></form>', box => {
      $('w-no').onclick = () => U.closeWindow(true);
      U.onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => { const m = await run($('w-why') ? U.val('w-why') : ''); U.closeWindow(true); if (m) U.toast(m); });
    });
  }
  function cancel(table, rec, what) {
    const id = rec[D.TABLES[table].key] || 'this entry';
    ask('Cancel ' + id, what || 'The record leaves the working lists. It stays in the log with your reason, and its number is not used again.', 'Cancel the record', async why => { const a = (await send([[table, 'cancel', {}, { recordId: rec.recordId, reason: why }]]))[0]; lists.forEach(l => l.delete(rec.recordId)); return U.outcome(a, 'The cancellation'); });
  }
  async function history(table, rec) {
    U.openWindow('History of ' + (rec[D.TABLES[table].key] || 'this record'), '<p class="bp-muted">Loading\u2026</p>', async box => {
      try {
        const list = (await X.call('history', { table: table, recordId: rec.recordId })).history.reverse(), text = (n, v) => v === '' || v === undefined || v === null ? '(empty)' : D.field(table, n) && !/^\(|\u2022/.test(v) ? show(table, n, v) : String(v);
        if (!box.isConnected) return;
        box.innerHTML = '<ul class="bp-list">' + list.map(h => '<li><b>' + esc({ create: 'Created', update: 'Changed', cancel: 'Cancelled' }[h.operation]) + '</b> by ' + esc(h.operator) + ' (' + esc(D.LABEL[h.seat] || h.seat) + '), ' + esc(when(h.madeAt)) + (h.reason ? '<br>Reason: ' + esc(h.reason) : '') + (h.operation === 'update' ? Object.entries(h.changes).filter(e => Array.isArray(e[1]) || e[1] === '(private)').map(([n, c]) => '<br><span class="bp-muted">' + esc((D.field(table, n) || {}).heading || n) + ':</span> ' + (Array.isArray(c) ? esc(text(n, c[0])) + ' \u2192 <b>' + esc(text(n, c[1])) + '</b>' : 'private detail changed')).join('') : '') + '</li>').join('') + '</ul>';
      } catch (e) { if (box.isConnected) box.innerHTML = '<div class="bp-note warn">' + esc(e.code === 'OFFLINE' ? 'The history opens only with internet.' : X.say(e)) + '</div>'; }
    });
  }

  // ---------------------------------------------------------------- Lists
  /**
   * o: table, rows, empty, page, cols: [{ name, label, html(rec), edit: true or settings for input(), num, table and value(rec) when the value stands in another table }], actions(rec): [[label, run, kind]], pick: Set of chosen record codes
   * entries(rec, value, reason) of a column returns the entries to save, when the value does not belong to the record of the row itself.
   * picked(): runs after every tick. only: the steps of this screen use only the ticks of the rows that the filter shows.
   * A row with _sum holds totals: it cannot be chosen.
   * A cell with edit is changed in the row: click or press Enter, type, Enter saves, Escape leaves it as it was.
   */
  const MANY = 3;                                                       // more steps than this stand behind the key with three dots
  function steps(list) {
    const b = (a, k) => '<button type="button" class="bp-mini' + (a[2] ? ' ' + a[2] : '') + '" data-a="' + k + '">' + esc(a[0]) + '</button>', first = list.length > MANY ? MANY - 1 : list.length;
    return list.slice(0, first).map(b).join('') + (list.length > first ? '<button type="button" class="bp-mini dots" data-rest aria-expanded="false" aria-label="More steps">' + U.icon('more') + '</button><span class="rest" hidden>' + list.slice(first).map((a, k) => b(a, k + first)).join('') + '</span>' : '');
  }
  const rest = b => { const box = b.nextElementSibling; box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden)); };
  /**
   * The line over a list with ticks: Select all, how many are ticked, and Remove all ticks. o: rows, pick, picked and only, as for a list. drawn: so many rows are on the screen.
   * Select all takes every row that the filter shows, also those behind "Show more". Ticks on rows that a filter hides stay, and the line names them, because the steps use them too.
   * The boxes of the rows carry data-tick with the record code.
   */
  const PICK = '<div class="bp-pick"></div>', lists = new Set();
  function ticking(el, o, drawn) {
    const can = o.rows.filter(r => !r._sum), line = el.querySelector('.bp-pick'); lists.add(o.pick);
    line.innerHTML = (can.length ? '<label><input type="checkbox" data-all><b>Select all' + (can.length > 1 ? ' ' + can.length : '') + '</b></label>' : '') + '<span role="status"></span><button type="button" class="bp-link" data-none>Remove all ticks</button>';
    const show = () => {
      const n = can.filter(r => o.pick.has(r.recordId)).length, away = o.only ? 0 : o.pick.size - n, more = can.length - drawn;
      const i = line.querySelector('[data-all]'); if (i) { i.checked = n > 0 && n === can.length; i.indeterminate = n > 0 && n < can.length; }
      el.querySelectorAll('[data-tick]').forEach(x => { x.checked = o.pick.has(x.dataset.tick); });
      line.querySelector('span').textContent = (!n ? '' : n < can.length ? n + ' of ' + can.length + ' ticked.' : n === 1 ? '1 ticked.' : 'All ' + n + ' are ticked' + (more > 0 ? ', also the ' + more + ' behind Show more.' : '.')) + (!away ? '' : ' ' + away + (n ? ' more' : '') + (away === 1 ? ' is' : ' are') + ' ticked but not in this list.');
      line.querySelector('[data-none]').hidden = !n && !away; line.hidden = !can.length && !away;
    };
    const changed = () => { show(); if (o.picked) o.picked(); };
    line.querySelector('[data-none]').onclick = () => { o.pick.clear(); changed(); };
    el.onchange = e => {
      const i = e.target; if (i.type !== 'checkbox' || i.dataset.all === undefined && !i.dataset.tick) return;
      (i.dataset.tick ? [i.dataset.tick] : can.map(r => r.recordId)).forEach(id => { if (i.checked) o.pick.add(id); else o.pick.delete(id); }); changed();
    };
    show();
  }
  /** The box "Select all" of a window or a short list: it ticks all boxes that can be ticked, and it follows them. boxes(): these boxes. done(): runs after it. */
  function allTicks(all, boxes, done) {
    const list = () => boxes().filter(i => !i.disabled), show = () => { const l = list(), n = l.filter(i => i.checked).length; all.checked = n > 0 && n === l.length; all.indeterminate = n > 0 && n < l.length; };
    all.onchange = () => { list().forEach(i => { i.checked = all.checked; }); if (done) done(); }; list().forEach(i => i.addEventListener('change', show)); show();
  }
  function grid(el, o) {
    if (el.querySelector('.bp-editing')) return;                       // never redraw under a person who is typing
    const max = Number(el.dataset.max) || o.page || 25, rows = o.rows.slice(0, max);
    const label = c => c.label || D.field(c.table || o.table, c.name).heading;
    const cell = (r, c) => c.html ? c.html(r) : esc(show(c.table || o.table, c.name, c.value ? c.value(r) : r[c.name]));
    el.innerHTML = (o.pick ? PICK : '') + (!o.rows.length ? '<p class="bp-empty">' + esc(o.empty || 'Nothing here yet.') + '</p>' : '<div class="bp-grid-wrap"><table class="bp-grid"><thead><tr>' + (o.pick ? '<th><span class="bp-hide">Choose</span></th>' : '') + o.cols.map(c => '<th' + (c.num ? ' class="num"' : '') + '>' + esc(label(c)) + '</th>').join('') + (o.actions ? '<th><span class="bp-hide">Actions</span></th>' : '') + '</tr></thead><tbody>' +
      rows.map((r, i) => '<tr data-i="' + i + '">' + (o.pick ? '<td class="pick' + (r._sum ? ' none' : '') + '">' + (r._sum ? '' : '<input type="checkbox" data-tick="' + esc(r.recordId) + '" aria-label="Choose ' + esc(r[D.TABLES[o.table].key]) + '">') + '</td>' : '') + o.cols.map((c, k) => { const text = cell(r, c), html = text || '<span class="bp-muted">\u2014</span>', may = (typeof c.edit === 'function' ? c.edit(r) : c.edit) && r.status !== 'Cancelled' && !r._refused; return '<td data-label="' + esc(label(c)) + '" class="' + (c.num ? 'num' : '') + (text || may ? '' : ' none') + '">' + (may ? '<button type="button" class="bp-cell" data-k="' + k + '" title="Change ' + esc(label(c)) + '">' + html + '</button>' : html) + (k === 0 ? state(r) : '') + '</td>'; }).join('') +
        (o.actions ? '<td class="act">' + steps(o.actions(r)) + '</td>' : '') + '</tr>').join('') + '</tbody></table></div>' +
      (o.rows.length > max ? '<button type="button" class="bp-btn soft" data-more>Show more (' + max + ' of ' + o.rows.length + ')</button>' : ''));
    const left = el.dataset.open ? rows.findIndex(r => r.recordId === el.dataset.open) : -1, dots = left >= 0 && el.querySelector('tr[data-i="' + left + '"] [data-rest]'); if (dots) rest(dots);      // a new drawing leaves the open steps open
    el.onclick = e => {
      if (e.target.closest('[data-more]')) { el.dataset.max = max + 50; grid(el, o); return; }
      const b = e.target.closest('button'), tr = e.target.closest('tr[data-i]');
      if (!b || !tr) return;
      const r = rows[tr.dataset.i];
      if (b.dataset.rest !== undefined) { rest(b); el.dataset.open = b.nextElementSibling.hidden ? '' : r.recordId; } else if (b.dataset.a !== undefined) o.actions(r)[b.dataset.a][1](r, b);
      else if (b.dataset.k !== undefined) editCell(el, b, r, o, o.cols[b.dataset.k]);
    };
    if (o.pick) ticking(el, o, rows.filter(r => !r._sum).length);
  }
  function editCell(el, b, r, o, c) {
    if (el.querySelector('.bp-editing')) return;
    const table = c.table || o.table, was = c.value ? c.value(r) : r[c.name], td = b.parentElement, before = td.innerHTML, holder = document.createElement('div'); let over = false;
    holder.className = 'bp-editing';
    holder.innerHTML = input(table, c.name, Object.assign({ value: was, id: 'c-' + c.name, required: false }, typeof c.edit === 'object' ? c.edit : {}));
    holder.querySelector('label').className = 'bp-hide';
    td.replaceChildren(holder);
    const i = holder.querySelector('input, select, textarea'), msg = holder.querySelector('.bp-bad');
    const leave = () => { over = true; td.innerHTML = before; const x = td.querySelector('button'); if (x) x.focus(); X.emit('records'); };
    /** The list waits with its new drawing while somebody types in it. The other columns of a row that was just typed show the new state at once. */
    const again = (tr, own) => { const now = R.list(o.table).find(x => x.recordId === r.recordId); if (now) o.cols.forEach((x, k) => { const cell = tr.children[k + (o.pick ? 1 : 0)]; if (cell && cell !== own && x.html && !x.edit) cell.innerHTML = x.html(now) || '<span class="bp-muted">\u2014</span>'; }); };
    /** A column with next: Enter sends the value and opens the same column of the next row at once. The answer comes as a message. */
    const onward = () => {
      const v = read(holder, table, [c.name])[c.name], tr = td.parentElement; if (v === '' || c.reason && c.reason(r, v)) { save(); return; }
      let list; try { list = c.entries ? c.entries(r, v, '') : [[o.table, 'update', { [c.name]: v }, { recordId: r.recordId }]]; } catch (e) { msg.textContent = X.say(e); return; }
      over = true; td.innerHTML = '<b>' + esc(v) + '</b>'; let n = tr.nextElementSibling; while (n && !n.querySelector('[data-k="' + b.dataset.k + '"]')) n = n.nextElementSibling;
      if (n) n.querySelector('[data-k="' + b.dataset.k + '"]').click(); else { U.clean(); X.emit('records'); }
      send(list).then(a => { U.toast(r.itemId ? r.itemId + ': ' + v + (a[0].state === 'saved' ? ' is saved.' : a[0].state === 'clash' ? ' was changed in two places. Open Links to choose.' : ' is safe on this device and will be sent.') : U.outcome(a[0], c.label + ' ' + v)); again(tr, td); },
        e => { td.innerHTML = before + '<div class="bp-bad">' + esc(v) + ' was not saved. ' + esc(X.say(e)) + '</div>'; U.toast((r.itemId || c.label) + ': ' + v + ' was not saved. ' + X.say(e)); }).then(() => X.emit('records'));
    };
    const save = async () => {
      if (over) return;
      const v = read(holder, table, [c.name])[c.name];
      if (JSON.stringify(v) === JSON.stringify(was === undefined ? '' : was)) { leave(); return; }
      over = true; i.disabled = true; msg.textContent = ''; holder.insertAdjacentHTML('beforeend', '<span class="bp-muted">Saving\u2026</span>');
      const go = async why => { const a = await send(c.entries ? c.entries(r, v, why) : [[o.table, 'update', { [c.name]: v }, { recordId: r.recordId, reason: why }]]); holder.classList.remove('bp-editing'); U.clean(); U.toast(U.outcome(a[0], c.label || D.field(table, c.name).heading)); X.emit('records'); };
      try {
        const why = c.reason && c.reason(r, v);
        if (why) { leave(); ask('Reason needed', why, 'Save', async t => { await go(t); }, { calm: true }); return; }
        await go('');
      } catch (e) { over = false; i.disabled = false; holder.querySelector('.bp-muted:last-child').remove(); msg.textContent = X.say(e); i.focus(); }
    };
    i.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); leave(); } else if (e.key === 'Enter' && i.tagName !== 'TEXTAREA') { e.preventDefault(); if (c.next) onward(); else save(); } };
    i.onblur = () => { if (!i.disabled) save(); };
    i.focus(); if (i.select) i.select();
  }
  /** Exports exactly the rows of a list. A private field is never in it. */
  function csv(name, cols, rows) {
    B.paper.download('BALSONS_' + name + '_' + C.todayIndia() + '.csv', B.paper.csv(cols.map(c => c[0]), rows.map(r => cols.map(c => c[1](r)))));
    X.note({ action: 'EXPORT', record: name, detail: rows.length + ' rows' }); U.toast(C.many(rows.length, 'row') + ' exported.');
  }
  const csvCols = (table, names) => names.map(n => [D.field(table, n).heading, r => r[n]]);
  const matches = (text, ...values) => { const words = String(text || '').toLowerCase().split(/\s+/).filter(Boolean), all = values.join(' ').toLowerCase(); return words.every(w => all.includes(w)); };

  // ---------------------------------------------------------------- Loans
  /** All loans, with the returns that still wait to be sent taken off, so that nothing is taken back twice. The stock itself moves only on the gateway. */
  function loans() {
    const back = {}, thousandth = n => Math.round(n * 1000) / 1000;
    R.list('Loan_Returns').filter(r => r._waiting && !r._refused && r.status !== 'Cancelled').forEach(r => { back[r.loanId] = (back[r.loanId] || 0) + r.qty; });
    return R.list('Loans').filter(l => l.status !== 'Cancelled' && !l._refused).map(l => {
      if (l.status !== 'Open' || !back[l.loanId]) return l;
      const n = thousandth((l.back || 0) + back[l.loanId]); return Object.assign({}, l, { back: n, status: n >= l.qty ? 'Returned' : 'Open', _waiting: true });
    });
  }

  B.work = { money: money, readable: readable, loans: loans, input: input, read: read, mark: mark, send: send, form: form, record: record, ask: ask, cancel: cancel, history: history, grid: grid, PICK: PICK, ticking: ticking, allTicks: allTicks, steps: steps, rest: rest, csv: csv, csvCols: csvCols, show: show, state: state, tag: tag, matches: matches, nowLocal: nowLocal, isoTime: isoTime, undo: undo };
})(self);
