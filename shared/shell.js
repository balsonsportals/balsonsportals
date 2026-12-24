/* BALSONS v2027 frame of a department portal: menu, screens, search and the small parts that several screens use. Admin has its own frame in admin.js. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, cfg = root.BALSONS_CONFIG;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, tag = W.tag;
  const VIEWS = {}, HEADS = {};
  let view = '', arg = '', menu = [], portal = '', drawing = null;

  // ---------------------------------------------------------------- Records and dates
  const live = t => R.list(t).filter(r => r.status !== 'Cancelled' && !r._refused);
  const newest = (list, by) => list.sort((a, b) => String(b[by] || b.createdAt || 'z').localeCompare(String(a[by] || a.createdAt || 'z')));
  const names = (t, f, more) => Array.from(new Set((more || []).concat(live(t).map(r => r[f]).filter(Boolean).sort())));
  const days = d => Math.round((Date.parse(d) - Date.parse(C.todayIndia())) / 86400000);
  const expiry = d => !d ? '' : days(d) < 0 ? tag('bad', 'Expired ' + B.docs.dmy(d)) : days(d) <= 30 ? tag('warn', 'Due ' + B.docs.dmy(d)) : tag('ok', B.docs.dmy(d));
  const num = n => Number(n).toLocaleString('en-IN'), rupees = n => typeof n === 'number' ? '\u20b9 ' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : tag('warn', 'TBD');

  // ---------------------------------------------------------------- Parts of a screen
  /** help: the topic that the question mark opens. */
  const card = (title, html, extra, help) => '<section class="bp-card"><div class="ad-cardhead"><h2>' + esc(title) + (help ? ' <button type="button" class="hr-q" data-go="help:' + help + '" aria-label="Help about ' + esc(title) + '">?</button>' : '') + '</h2>' + (extra || '') + '</div>' + html + '</section>';
  const button = (id, text, kind) => '<button type="button" class="bp-btn' + (kind === undefined ? ' soft' : kind ? ' ' + kind : '') + '" id="' + id + '">' + esc(text) + '</button>';
  const formHtml = (id, fields, text) => '<form id="' + id + '"><div class="ad-fields">' + fields + '</div><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">' + esc(text) + '</button></form>';
  const tiles = list => '<div class="ad-tiles">' + list.map(t => '<' + (t[3] ? 'button type="button" data-go="' + t[3] + '"' : 'div') + ' class="ad-tile"><span>' + esc(t[0]) + '</span><b>' + esc(t[1]) + '</b><small>' + (t[2] || '') + '</small></' + (t[3] ? 'button' : 'div') + '>').join('') + '</div>';
  const syncRow = more => '<div class="bp-row ad-sync"><button type="button" class="bp-btn soft" data-sync>Sync now</button>' + (more || '') + '<span class="bp-muted" data-synced></span></div>';
  const search = (id, label, extra) => '<div class="ad-filter"><div class="bp-field"><label for="' + id + '">' + esc(label || 'Search') + '</label><input id="' + id + '" type="search" autocomplete="off"></div>' + (extra || '') + '</div>';
  const pick = (id, label, options, value) => '<div class="bp-field"><label for="' + id + '">' + esc(label) + '</label><select id="' + id + '">' + options.map(o => { const x = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(x[0]) + '"' + (x[0] === value ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></div>';
  const tabs = (list, now) => '<div class="ad-tabrow" role="tablist">' + list.map(t => '<button type="button" role="tab" aria-selected="' + (t[1] === now) + '" data-go="' + t[1] + '">' + esc(t[0]) + '</button>').join('') + '</div>';
  /** The list is drawn again when one of these fields changes. */
  const redraw = (...ids) => ids.forEach(id => { $(id).oninput = () => draw(); });
  /** Runs a button action once at a time, and says what went wrong. */
  const act = (id, fn) => { const b = typeof id === 'string' ? $(id) : id; if (b) b.onclick = () => busy(b, fn); };
  async function busy(b, fn) {
    if (b.disabled) return;
    b.disabled = true; b.setAttribute('aria-busy', 'true');
    try { const m = await fn(b); if (typeof m === 'string') U.toast(m); } catch (e) { U.toast(problem(e)); if (!e.code) root.console.error(e); }
    if (b.isConnected) { b.disabled = false; b.removeAttribute('aria-busy'); }
  }
  const problem = (e, what) => e.code === 'OFFLINE' || e.code === 'SIGN_IN_REQUIRED' ? (what || 'This step') + ' needs the internet and your seat to be connected. Nothing was changed.' : e.message;
  async function syncNow() { U.toast('Exchanging with the server\u2026'); return await R.sync() ? 'Up to date. The server confirmed everything.' : 'Not finished: ' + R.status().error; }
  /** Asks the gateway for a step that needs it, after everything that waits was sent, and keeps the records that come back. */
  async function direct(action, body, time) {
    if (!X.connected()) throw X.fail('OFFLINE', 'There is no connection.');
    await R.send();
    const left = R.status();
    if (left.waiting) throw X.fail('BUSY', 'Some entries are still waiting to be sent. Try again when they have arrived.' + (left.error ? ' ' + left.error : ''));
    const r = await X.call(action, Object.assign({ code: X.uid(), at: new Date(X.now()).toISOString() }, body), time || 120000);
    if (r.rows) await R.take(r.rows);
    return r;
  }
  /** One field of several chosen records. The preview shows every change before it is saved. fields: { name: settings for input() } */
  function several(table, recs, fields, done) {
    const list = Object.keys(fields), key = D.TABLES[table].key;
    U.openWindow('Change ' + recs.length + ' records', '<form>' + pick('m-field', 'Field to change', list.map(n => [n, fields[n].label || D.field(table, n).heading])) + '<div id="m-value"></div><div id="m-list"></div><div class="bp-msg" role="alert"></div><div class="bp-row"><button class="bp-btn" type="submit">Save the changes</button><button type="button" class="bp-btn soft" id="m-no">Go back</button></div></form>', box => {
      const f = box.querySelector('form'), name = () => $('m-field').value, value = () => W.read($('m-value'), table, [name()])[name()];
      const show = () => { const v = value(), go = recs.filter(r => JSON.stringify(r[name()]) !== JSON.stringify(v)); $('m-list').innerHTML = '<p><b>' + go.length + '</b> of ' + recs.length + ' will change.</p><ul class="bp-list hr-short">' + go.slice(0, 60).map(r => '<li><b>' + esc(r[key]) + '</b> ' + esc(r.name || '') + ': ' + esc(W.show(table, name(), r[name()]) || '(empty)') + ' \u2192 <b>' + esc(W.show(table, name(), v) || '(empty)') + '</b></li>').join('') + '</ul>'; return go; };
      const field = () => { $('m-value').innerHTML = W.input(table, name(), Object.assign({ id: 'm-v' }, fields[name()])); $('m-v').oninput = show; show(); };
      $('m-field').onchange = field; $('m-no').onclick = () => U.closeWindow(true); field();
      U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        const v = value(), go = show(); if (!go.length) throw X.fail('BAD_INPUT', 'No record would change.');
        const a = await R.saveAll(go.map(r => [table, 'update', { [name()]: v }, { recordId: r.recordId }])), bad = a.filter(x => x.state === 'refused'), ok = a.filter(x => x.state === 'saved').length;
        for (const x of bad) await R.remove(x.code, true);
        U.closeWindow(true); U.toast(ok + ' saved.' + (a.length - ok - bad.length ? ' ' + (a.length - ok - bad.length) + ' waiting to send.' : '') + (bad.length ? ' ' + bad.length + ' not accepted: ' + bad[0].error : '')); if (done) done();
      });
    });
  }

  // ---------------------------------------------------------------- Menu
  const mine = x => !x[2] || x[2] === (X.me() || {}).seat;               // an entry can belong to one seat only
  const run = x => { if (typeof x === 'function') x(); else if (x === '!links') U.links(); else if (x === '!scan') U.scan(true); else if (x === '!mode') U.mode(); else if (/\.html/.test(x)) location.href = x; else location.hash = x; };
  function drawMenu(quick, find) {
    const now = menu.map(m => Array.isArray(m[1]) ? [m[0], m[1].filter(mine)] : m).filter(mine), flat = now.flatMap(m => Array.isArray(m[1]) ? m[1] : [m]);
    let n = 0;
    $('nav').innerHTML = '<div class="ad-menu">' + now.map((m, i) => Array.isArray(m[1]) ? '<div class="ad-drop"><button type="button" aria-expanded="false" aria-haspopup="true" data-m="' + i + '">' + esc(m[0]) + '<i class="hr-badge" data-badge="' + esc(m[0]) + '" hidden></i> <span aria-hidden="true">\u25be</span></button><div class="ad-sub" hidden>' + m[1].map((x, k) => '<button type="button" data-m="' + i + '" data-s="' + k + '">' + esc(x[0]) + '</button>').join('') + '</div></div>' : '<button type="button" data-m="' + i + '">' + esc(m[0]) + '<i class="hr-badge" data-badge="' + (typeof m[1] === 'string' ? m[1] : '') + '" hidden></i></button>').join('') + '</div>' +
      '<label class="ad-jump"><span class="bp-hide">Menu</span><select id="jump"><option value="-1" hidden></option>' + now.map(m => { const one = x => '<option value="' + n++ + '">' + esc(x[0]) + '</option>'; return Array.isArray(m[1]) ? '<optgroup label="' + esc(m[0]) + '">' + m[1].map(one).join('') + '</optgroup>' : one(m); }).join('') + '</select></label>' +
      '<div class="ad-find"><label class="bp-hide" for="find">Search</label><input id="find" type="search" placeholder="' + esc(find.text) + '" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="hits"><div id="hits" hidden></div></div>';
    const close = () => $('nav').querySelectorAll('.ad-sub').forEach(s => { s.hidden = true; s.previousElementSibling.setAttribute('aria-expanded', 'false'); });
    const hide = () => { $('hits').hidden = true; $('find').setAttribute('aria-expanded', 'false'); };
    $('nav').querySelector('.ad-menu').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const m = now[b.dataset.m], sub = b.nextElementSibling;
      if (b.dataset.s !== undefined) { close(); run(m[1][b.dataset.s][1]); return; }
      const opening = sub && sub.hidden; close();
      if (sub) { sub.hidden = !opening; b.setAttribute('aria-expanded', String(opening)); } else run(m[1]);
    };
    document.addEventListener('click', e => { if (!e.target.closest('.ad-drop')) close(); if (!e.target.closest('.ad-find')) hide(); });
    $('nav').onkeydown = e => { if (e.key === 'Escape') { close(); hide(); } };
    const at = () => String(flat.findIndex(x => x[1] === view));
    $('jump').onchange = e => { run(flat[e.target.value][1]); e.target.value = at(); };
    $('tabs').innerHTML = quick.map(t => '<button type="button" data-v="' + t[1] + '">' + U.icon(t[2]) + esc(t[0]) + '</button>').join('');
    $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) run(b.dataset.v); };
    let hits = [];
    $('find').oninput = () => {
      const t = $('find').value.trim(); if (!t) { hide(); return; }
      hits = find.run(t).slice(0, 10);
      $('hits').innerHTML = hits.map((h, i) => '<button type="button" data-i="' + i + '"><b>' + esc(h.title) + '</b><span>' + esc(h.text) + '</span></button>').join('') || '<p>Nothing found on this device.</p>';
      $('hits').hidden = false; $('find').setAttribute('aria-expanded', 'true');
    };
    $('hits').onclick = e => { const b = e.target.closest('button'); if (!b) return; hide(); $('find').value = ''; hits[b.dataset.i].open(); };
    drawMenu.mark = () => {
      $('nav').querySelectorAll('.ad-menu > button, .ad-drop > button').forEach(b => { const m = now[b.dataset.m]; b.classList.toggle('on', Array.isArray(m[1]) ? m[1].some(x => x[1] === view) : m[1] === view); });
      $('nav').querySelectorAll('.ad-sub button').forEach(b => { if (now[b.dataset.m][1][b.dataset.s][1] === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      $('jump').options[0].textContent = HEADS[view]; $('jump').value = at(); $('tabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
    };
  }
  /** The red number beside a menu entry. name: its screen, or the title of a group. */
  const badge = (name, n) => { const b = $('nav').querySelector('[data-badge="' + name + '"]'); if (b) { b.textContent = n; b.hidden = !n; } };

  // ---------------------------------------------------------------- Screens. The part after ":" in the address is given to open().
  function draw() {
    if (!X.me() || document.documentElement.classList.contains('bp-locked')) return;
    if (VIEWS[view]) VIEWS[view].draw();
    if (drawing) drawing();
    document.querySelectorAll('[data-synced]').forEach(el => { const s = R.status(); el.textContent = s.busy ? 'Exchanging\u2026' : s.lastSync ? 'Last exchange ' + when(s.lastSync) + (s.error ? '. ' + s.error : '') : ''; });
  }
  function go() {
    const want = decodeURIComponent(location.hash.slice(1)).split(':'), el = document.createElement('div');
    view = VIEWS[want[0]] ? want[0] : 'home'; arg = VIEWS[want[0]] ? want.slice(1).join(':') : '';
    el.innerHTML = '<h2 class="ad-h">' + esc(HEADS[view]) + '</h2><div class="ad-view" id="v-' + view + '"></div>'; $('main').replaceChildren(el);
    VIEWS[view].open(el.lastElementChild, arg); draw(); el.querySelectorAll('.ad-tabrow').forEach(r => { const t = r.querySelector('[aria-selected="true"]'); if (t && t.offsetLeft + t.offsetWidth > r.clientWidth) r.scrollLeft = t.offsetLeft - 40; }); drawMenu.mark(); root.scrollTo(0, 0); document.title = HEADS[view] + ' \u00b7 BALSONS ' + D.LABEL[portal];
  }
  const add = (name, head, v) => { HEADS[name] = head; VIEWS[name] = v; };
  // ---------------------------------------------------------------- Manual & Help/FAQ in English and Hindi
  const WORDS = { en: ['Search the help', 'Step by step', 'Questions and answers', 'Nothing in the help matches. Try another word, or ask Admin.'], hi: ['सहायता में खोजें', 'एक-एक कदम', 'सवाल और जवाब', 'सहायता में कुछ नहीं मिला। दूसरा शब्द लिखें, या Admin से पूछें।'] };
  /** topics: { name: [English title, English steps, Hindi title, Hindi steps] }, faq: [[question, answer, Hindi question, Hindi answer]], note: [English, Hindi]. The question mark on a card opens its topic. */
  function help(title, TOPICS, FAQ, note) {
    let lang = 'en', find = '';
    const show = open => {
      const h = lang === 'hi', t = WORDS[lang], topics = Object.entries(TOPICS).filter(([, x]) => W.matches(find, x[0], x[1].join(' '), x[2], x[3].join(' '))), faq = FAQ.filter(x => W.matches(find, ...x));
      $('hp').lang = lang;
      $('hp').innerHTML = '<div class="bp-note">' + esc(note[h ? 1 : 0]) + '</div>' + (topics.length ? '<h3>' + t[1] + '</h3>' + topics.map(([k, x]) => '<details data-t="' + k + '"' + (k === open || find ? ' open' : '') + '><summary>' + esc(x[h ? 2 : 0]) + '</summary><ol>' + x[h ? 3 : 1].map(s => '<li>' + esc(s) + '</li>').join('') + '</ol></details>').join('') : '') + (faq.length ? '<h3>' + t[2] + '</h3>' + faq.map(x => '<details' + (find ? ' open' : '') + '><summary>' + esc(x[h ? 2 : 0]) + '</summary><p>' + esc(x[h ? 3 : 1]) + '</p></details>').join('') : '') + (topics.length + faq.length ? '' : '<p class="bp-empty">' + t[3] + '</p>');
      $('hp-lab').textContent = t[0];
      document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    };
    add('help', 'Manual & Help/FAQ', {
      open: (el, topic) => {
        find = '';
        el.innerHTML = card(title, '<div class="ad-filter"><div class="bp-field"><label for="hp-find" id="hp-lab"></label><input type="search" id="hp-find" autocomplete="off"></div><div class="bp-row" style="margin-bottom:14px" role="group" aria-label="Language"><button type="button" class="bp-btn soft" data-lang="en">English</button><button type="button" class="bp-btn soft" data-lang="hi" lang="hi">हिन्दी</button></div></div><div id="hp" class="hr-help"></div>');
        $('hp-find').oninput = () => { find = $('hp-find').value; show(); };
        el.querySelectorAll('[data-lang]').forEach(b => { b.onclick = () => { lang = b.dataset.lang; show(topic); }; });
        show(topic); const t = el.querySelector('details[data-t="' + topic + '"]'); if (t) setTimeout(() => { t.scrollIntoView({ block: 'center' }); t.querySelector('summary').focus(); });
      },
      draw: () => {}
    });
  }
  /** o: portal, menu, quick (buttons on a phone), find: { text, run }, scan(code), scanDirect(code): true when a scanned code opens at once, everyDraw() */
  function start(o) {
    portal = o.portal; menu = o.menu; drawing = o.everyDraw;
    B.start({ portal: portal, scan: o.scan, scanDirect: o.scanDirect, ready: () => {
      $('env').hidden = cfg.environment !== 'TEST'; $('env').textContent = cfg.environment;
      const who = () => { const me = X.me(); if (me) { $('who').textContent = me.operator + ' on duty'; $('seat').textContent = D.LABEL[me.seat] + (me.mode && me.mode !== D.MODES[me.seat][0] ? ', ' + me.mode : ''); } };
      const old = () => { const g = X.me() && X.me().config.gateway; $('old').hidden = !g || g === D.VERSION; $('old').textContent = 'The Google script is another version (' + g + ') than this page (' + D.VERSION + '). Please tell Admin. Until then some buttons will not work.'; };
      ['entered', 'changed'].forEach(n => { X.on(n, old); X.on(n, who); }); old(); who();
      $('who').onclick = () => U.person(); $('lock').onclick = () => X.lock('person');
      drawMenu(o.quick, o.find);
      $('main').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) run(b.dataset.go); const s = e.target.closest('[data-sync]'); if (s) busy(s, syncNow); });
      let mode = (X.me() || {}).mode; ['entered', 'changed'].forEach(n => X.on(n, () => { const now = (X.me() || {}).mode; if (now && now !== mode) { mode = now; go(); } }));
      let queued = false; X.on('records', () => { if (queued) return; queued = true; setTimeout(() => { queued = false; draw(); }, 60); });
      root.addEventListener('hashchange', go); go();
    } });
  }
  /** A list or form that draws itself again must not lose what a person typed. Call it before the drawing, and call the answer after it. `about` says what the form is about: typed text is dropped when that changes. */
  function keepTyped(box, about) {
    if (!box.dataset.keeps) { box.dataset.keeps = '1'; box.addEventListener('input', e => { if (e.target.id) e.target.dataset.typed = '1'; }); }
    const old = box.dataset.about === String(about) ? Array.from(box.querySelectorAll('[data-typed]')).map(i => [i.id, i.value]) : [];
    box.dataset.about = String(about);
    return () => old.forEach(([id, v]) => { const i = $(id); if (i && box.contains(i)) { i.value = v; i.dataset.typed = '1'; } });
  }
  /** What was typed is saved now. */
  const typedDone = box => box.querySelectorAll('[data-typed]').forEach(i => { delete i.dataset.typed; });
  B.shell = { start: start, help: help, keepTyped: keepTyped, typedDone: typedDone, add: add, draw: draw, run: run, arg: () => arg, badge: badge, live: live, newest: newest, names: names, days: days, expiry: expiry, num: num, rupees: rupees, card: card, button: button, formHtml: formHtml, tiles: tiles, syncRow: syncRow, search: search, pick: pick, tabs: tabs, redraw: redraw, act: act, busy: busy, problem: problem, direct: direct, several: several };
})(self);
