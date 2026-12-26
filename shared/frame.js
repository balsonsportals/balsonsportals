/* BALSONS v2027 frame of every portal: the top line, the side menu, the search, the keys of a phone, and the lists of a dashboard.
 * On a wide screen the menu stands open at the left. On a phone the same menu opens from the last key. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, U = B.ui, D = root.BALSONS_DICTIONARY, cfg = root.BALSONS_CONFIG;
  const esc = B.paper.esc, $ = U.$, doc = document, icon = U.icon;
  let o = null, items = [], steps = 0, open = false;
  const badges = {};

  $('top').innerHTML = '<button type="button" class="ad-ico ad-back" id="back" aria-label="Back" hidden>' + icon('back') + '</button><div class="ad-title"><h1 id="title"></h1><div id="bp-line"></div></div><span class="bp-tag" id="env" hidden></span>' +
    '<div class="ad-find" id="search"><label class="bp-hide" for="find">Search all records</label>' + icon('search') + '<input id="find" type="search" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="hits"><div id="hits" hidden></div></div>' +
    '<button type="button" class="ad-ico" id="look" aria-label="Search" aria-expanded="false">' + icon('search') + '</button>' +
    '<div class="ad-more"><div id="bp-tools"></div><div class="ad-who"><span class="bp-tag" id="seat"></span> <button type="button" class="bp-link" id="who" title="Change operator"></button> <small>Locks in <span id="bp-idle"></span></small></div></div>' +
    '<button type="button" class="bp-btn soft" id="lock">' + icon('lock') + '<span>Lock</span></button>';

  const mine = x => !x[3] || x[3] === (X.me() || {}).seat;               // an entry can belong to one seat only
  /** Opens a screen, a page or a tool. */
  function run(x) {
    if (x === '!menu') { menu(!open); return; }
    menu(false);
    if (typeof x === 'function') x(); else if (x === '!links') U.links(); else if (x === '!scan') U.scan(true); else if (x === '!mode') U.mode(); else if (/\.html/.test(x)) location.href = x; else location.hash = x;
  }
  /** The menu of a phone. On a wide screen it always stands open. */
  function menu(on) {
    if (on === open) return;
    open = on; doc.documentElement.classList.toggle('ad-open', on); if (on) { looking(false); $('nav').scrollTop = 0; } mark();
  }
  function looking(on) { doc.documentElement.classList.toggle('ad-look', on); $('look').setAttribute('aria-expanded', String(on)); if (on) $('find').focus(); }

  /**
   * p: portal, menu: [[title, [[label, target, icon, seat]], icon when the group stands folded]], quick: keys of a phone [[label, target, icon]],
   *    parents: { screen: the menu entry that it belongs to, or a function that says it },
   *    find: { text, run(text) returns [{ title, text, open() }] }, heads: names of the screens, view(): the screen that is open
   */
  function start(p) {
    o = p;
    const groups = o.menu.map(g => [g[0], g[1].filter(mine), g[2]]).filter(g => g[1].length), name = D.LABEL[o.portal];
    items = groups.flatMap(g => g[1]); let n = 0;
    const entry = x => '<button type="button" data-i="' + n++ + '"' + (typeof x[1] === 'string' ? ' data-v="' + esc(x[1]) + '"' : '') + '>' + icon(x[2]) + '<span>' + esc(x[0]) + '</span>' + spot(x[1]) + '</button>';
    $('nav').innerHTML = '<div class="ad-brand"><span><img src="icons/logo.png" alt="BALSONS" width="79" height="34"></span><b>' + esc(name) + '<small>JTRWF Project</small></b></div><div class="ad-menu">' + groups.map(g => '<div class="ad-group">' +
      (g[2] ? '<button type="button" class="ad-fold" aria-expanded="false">' + icon(g[2]) + '<span>' + esc(g[0]) + '</span>' + icon('next') + '</button><div hidden>' : g[0] ? '<h2>' + esc(g[0]) + '</h2><div>' : '<div>') + g[1].map(entry).join('') + '</div></div>').join('') + '</div>';
    $('nav').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('ad-fold')) fold(b, b.nextElementSibling.hidden); else run(items[b.dataset.i][1]); };
    $('tabs').innerHTML = o.quick.concat([['Menu', '!menu', 'menu']]).map(t => '<button type="button" data-v="' + t[1] + '">' + icon(t[2]) + '<span>' + esc(t[0]) + '</span>' + spot(t[1]) + '</button>').join('');
    $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) run(b.dataset.v); };
    $('env').hidden = cfg.environment !== 'TEST'; $('env').textContent = cfg.environment; $('find').placeholder = o.find.text;
    $('who').onclick = () => U.person(); $('lock').onclick = () => X.lock('person'); $('look').onclick = () => looking(!doc.documentElement.classList.contains('ad-look'));
    $('back').onclick = () => { if (steps > 1) root.history.back(); else run('home'); };
    $('top').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) run(b.dataset.go); });
    X.on('locked', () => { menu(false); looking(false); });
    root.addEventListener('hashchange', () => { steps++; menu(false); looking(false); });
    doc.addEventListener('keydown', e => { if (e.key === 'Escape') { menu(false); looking(false); hide(); } });
    doc.addEventListener('click', e => { if (!e.target.closest('.ad-find')) hide(); });
    let hits = [];
    $('find').oninput = () => {
      const t = $('find').value.trim(); if (!t) { hide(); return; }
      hits = o.find.run(t).slice(0, 10);
      $('hits').innerHTML = hits.map((h, i) => '<button type="button" data-i="' + i + '"><b>' + esc(h.title) + '</b><span>' + esc(h.text) + '</span></button>').join('') || '<p>Nothing found on this device.</p>';
      $('hits').hidden = false; $('find').setAttribute('aria-expanded', 'true');
    };
    $('hits').onclick = e => { const b = e.target.closest('button'); if (!b) return; hide(); looking(false); $('find').value = ''; hits[b.dataset.i].open(); };
  }
  const hide = () => { $('hits').hidden = true; $('find').setAttribute('aria-expanded', 'false'); };
  const spot = v => typeof v === 'string' ? '<i class="hr-badge" data-badge="' + esc(v) + '" hidden></i>' : '';
  const fold = (b, on) => { b.setAttribute('aria-expanded', String(on)); b.nextElementSibling.hidden = !on; };
  /** Shows where the person is: in the menu, on the keys and in the top line. */
  function mark() {
    if (!o) return;
    const now = o.view(), up = (o.parents || {})[now], parent = typeof up === 'function' ? up() : up || now;
    $('nav').querySelectorAll('.ad-menu [data-i]').forEach(b => { const on = b.dataset.v === parent; if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); if (on && b.parentElement.hidden) fold(b.parentElement.previousElementSibling, true); if (on) b.scrollIntoView({ block: 'nearest' }); });
    $('tabs').querySelectorAll('button').forEach(b => { const on = open ? b.dataset.v === '!menu' : b.dataset.v === parent; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    const t = $('main').querySelector('.ad-h'), portal = D.LABEL[o.portal] + ' Portal';
    if (open || now === 'home' || !t) $('title').textContent = open ? 'Menu' : portal; else $('title').innerHTML = t.innerHTML;
    { const n = $('title').textContent.length; $('title').className = n > 17 ? 'longer' : n > 14 ? 'long' : ''; }
    $('back').hidden = open || now === 'home'; doc.title = o.heads[now] + ' \u00b7 BALSONS ' + D.LABEL[o.portal];
  }
  /** The frame of one screen: its name, and beside it the buttons that every screen starts with. Returns the box for the content. */
  function screen(view, title) {
    const el = doc.createElement('div');
    el.innerHTML = '<div class="ad-head"><h2 class="ad-h">' + title + '</h2></div><div class="ad-view" id="v-' + view + '"></div>'; $('main').replaceChildren(el);
    return el.lastElementChild;
  }
  function settle() { const v = $('main').querySelector('.ad-view'), row = v && v.querySelector(':scope > .ad-sync'); if (row) v.previousElementSibling.appendChild(row); mark(); root.scrollTo(0, 0); }

  /** The number beside a menu entry and on the keys of a phone. late: red, because something is late, expired or stopped. */
  function badge(name, n, late) {
    badges[name] = [n, late]; const show = (b, x, red) => { b.textContent = x; b.hidden = !x; b.classList.toggle('late', !!red); };
    doc.querySelectorAll('[data-badge="' + name + '"]').forEach(b => show(b, n, late));
    const keys = o ? o.quick.map(q => q[1]) : [], rest = Object.entries(badges).filter(b => !keys.includes(b[0]) && b[1][0]), all = $('tabs').querySelector('[data-badge="!menu"]');
    if (all) show(all, rest.reduce((s, b) => s + b[1][0], 0), rest.some(b => b[1][1]));
  }

  // ---------------------------------------------------------------- Lists of a dashboard
  /** What waits for this person. list: [[kind of the mark, word of the mark, what, more about it, target, text of the button]]. What is late or stopped stands first. */
  const waiting = list => '<section class="bp-card ad-wait"><h2>Waiting for you</h2>' + (list.length ? '<ul>' + list.slice().sort((a, b) => (b[0] === 'bad') - (a[0] === 'bad')).map(x => '<li data-go="' + esc(x[4]) + '">' + B.work.tag(x[0], x[1]) + '<span><b>' + esc(x[2]) + '</b>' + (x[3] ? '<small>' + esc(x[3]) + '</small>' : '') + '</span><button type="button" class="bp-btn soft" data-go="' + esc(x[4]) + '">' + esc(x[5] || 'Open') + '</button></li>').join('') + '</ul>' : '<p class="ad-none">' + B.work.tag('ok', 'All done') + ' Nothing waits for you now.</p>') + '</section>';
  /** Large keys for the most used steps, with the same word in Hindi. list: [[text, Hindi, target, icon, true for the first choice]] */
  const keys = (list, more) => '<div class="ad-keys' + (more ? ' ' + more : '') + '">' + list.map(k => '<button type="button" data-go="' + esc(k[2]) + '"' + (k[4] ? ' class="first"' : '') + '>' + icon(k[3]) + '<span><b>' + esc(k[0]) + '</b><small lang="hi">' + esc(k[1]) + '</small></span></button>').join('') + '</div>';
  /** Figures side by side. list: [[name, figure, HTML below it, target]] */
  const tiles = list => '<div class="ad-tiles">' + list.map(t => '<' + (t[3] ? 'button type="button" data-go="' + t[3] + '"' : 'div') + ' class="ad-tile"><span>' + esc(t[0]) + '</span><b>' + esc(t[1]) + '</b><small>' + (t[2] || '') + '</small></' + (t[3] ? 'button' : 'div') + '>').join('') + '</div>';
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  B.frame = { start: start, run: run, mark: mark, screen: screen, settle: settle, badge: badge, waiting: waiting, keys: keys, tiles: tiles, plural: plural };
})(self);
