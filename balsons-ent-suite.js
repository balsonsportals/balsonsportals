/* BALSONS Enterprise Suite v2027.2: sign-in screens, toolbar and the shared tools of every portal.
 * A portal page loads config.js, shared/*.js and this file, then calls BALSONS.start({ portal: 'hr', ready: function (me) { ... } }). */
(function (root) {
  'use strict';
  const B = root.BALSONS, S = B.storage, X = B.session, R = B.records, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, cfg = root.BALSONS_CONFIG;
  const esc = B.paper.esc, when = B.paper.when;
  const doc = document, $ = id => doc.getElementById(id);
  /* Page of each seat. */
  const PAGE = { admin: 'index.html', hr: 'hr.html', gate: 'gate.html', store: 'store.html', purchase: 'purchase.html' };
  const ICON = {
    qr: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    sign: '<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>',
    links: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    tools: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    paper: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h8"/><path d="M8 17h8"/>',
    truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    person: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
    vault: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>',
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    money: '<path d="M6 3h12M6 8h12"/><path d="m6 13 8.5 8"/><path d="M6 13h3c6.7 0 6.7-10 0-10"/>',
    people: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
    badge: '<rect x="4" y="5" width="16" height="17" rx="2"/><path d="M10 2h4v5h-4z"/><circle cx="12" cy="13" r="2.5"/><path d="M8 19c.6-1.7 2-2.5 4-2.5s3.4.8 4 2.5"/>',
    in: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/>',
    out: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M4 21h16"/>',
    check: '<path d="m5 12.5 4.5 4.5L19.5 7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    stop: '<path d="M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9z"/><path d="M12 7v6"/><path d="M12 16.5h.01"/>',
    ask: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.8 2.8 0 0 1 5.4.9c0 1.9-2.7 2.4-2.7 4"/><path d="M12 17.2h.01"/>',
    search: '<circle cx="11" cy="11" r="7.5"/><path d="m21 21-4.5-4.5"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    sync: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4h11l2.3-9H6"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
    chart: '<path d="M4 20V11M10 20V4M16 20v-8M22 20H2"/>',
    gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    next: '<path d="m9 5 7 7-7 7"/>',
    back: '<path d="m15 5-7 7 7 7"/>',
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    print: '<path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>',
    sites: '<path d="M12 21s7-6 7-11.5a7 7 0 0 0-14 0C5 15 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'
  };
  const icon = n => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[n] + '</svg>';
  let page = null, opened = false;

  // ---------------------------------------------------------------- Small parts
  let toastTimer = 0;
  function toast(text, action) {
    let t = $('bp-toast');
    if (!t) { t = doc.createElement('div'); t.id = 'bp-toast'; t.setAttribute('role', 'status'); doc.body.appendChild(t); }
    t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer);
    if (action) { const b = doc.createElement('button'); b.type = 'button'; b.textContent = action.label; b.onclick = () => { t.hidden = true; action.run(); }; t.appendChild(b); }
    else toastTimer = setTimeout(() => { t.hidden = true; }, 5000);
  }
  function field(id, label, o) {
    o = o || {};
    const same = ' id="' + id + '" name="' + id + '"' + (o.required === false ? '' : ' required') + (o.hint ? ' aria-describedby="' + id + '-hint"' : '');
    const input = o.options ? '<select' + same + '>' + o.options.map(x => { const v = Array.isArray(x) ? x : [x, x]; return '<option value="' + esc(v[0]) + '"' + (v[0] === o.value ? ' selected' : '') + '>' + esc(v[1]) + '</option>'; }).join('') + '</select>'
      : o.pin ? '<input' + same + ' class="bp-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="6 digits">'
      : '<input' + same + ' type="' + (o.type || 'text') + '" value="' + esc(o.value || '') + '" maxlength="' + (o.max || 120) + '" autocomplete="off"' + (o.plain ? ' autocapitalize="none" spellcheck="false"' : '') + (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') + (o.list && o.list.length ? ' list="' + id + '-l"><datalist id="' + id + '-l">' + o.list.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>' : '>');
    return '<div class="bp-field"><label for="' + id + '">' + esc(label) + '</label>' + input + (o.hint ? '<small id="' + id + '-hint">' + esc(o.hint) + '</small>' : '') + '</div>';
  }
  const val = id => $(id).value.trim();
  /** Runs a form action with the button off, and shows what went wrong beside the form. */
  function onSubmit(form, msg, fn) {
    form.noValidate = true;
    form.onsubmit = async ev => {
      ev.preventDefault();
      const empty = Array.from(form.elements).find(i => i.required && !i.value.trim());
      if (empty) { msg.className = 'bp-msg'; msg.textContent = String((form.querySelector('label[for="' + empty.id + '"]') || {}).textContent || 'This').replace(/\s*\*\s*$/, '').replace(/\?$/, '') + ' is needed.'; empty.focus(); return; }
      const b = form.querySelector('[type=submit]');
      b.disabled = true; msg.className = 'bp-msg calm'; msg.textContent = 'Checking\u2026';
      try { await fn(); } catch (e) {
        if (!msg.isConnected) { const f = form.id && $(form.id); msg = (f && f.querySelector('.bp-msg')) || msg; if (!msg.isConnected) toast(e.message); }      // the window was drawn again while the answer was on its way
        msg.className = e.code === 'CHOOSE' ? 'bp-msg ok' : 'bp-msg'; msg.textContent = e.message;
        if (e.code !== 'CHOOSE') form.querySelectorAll('.bp-pin').forEach(i => { i.value = ''; });       // there the PIN was right
        if (!e.code) root.console.error(e);
      } finally { b.disabled = false; if (msg.className === 'bp-msg calm') msg.textContent = ''; }
    };
  }

  // ---------------------------------------------------------------- Window
  let onClose = [], back = null, dirty = false;
  /** o.wide: a wider window for documents and long tables. o.closed: runs when the window closes. */
  function openWindow(title, html, ready, o) {
    closeWindow(true);
    const before = doc.activeElement;
    back = doc.createElement('div'); back.className = 'bp-back';
    back.innerHTML = '<section class="bp-win' + (o && o.wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-labelledby="bp-win-t"><header><h2 id="bp-win-t">' + esc(title) + '</h2><button type="button">Close</button></header><div>' + html + '</div></section>';
    doc.body.appendChild(back);
    dirty = false;
    back.querySelector('header button').onclick = () => closeWindow();
    back.addEventListener('input', () => { dirty = true; });
    back.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); closeWindow(); }
      if (e.key !== 'Tab') return;
      const all = Array.from(back.querySelectorAll('button, input, select, textarea, a[href]')).filter(x => !x.disabled && x.offsetParent);
      if (e.shiftKey && doc.activeElement === all[0]) { e.preventDefault(); all[all.length - 1].focus(); } else if (!e.shiftKey && doc.activeElement === all[all.length - 1]) { e.preventDefault(); all[0].focus(); }
    });
    onClose.push(() => { if (before && before.isConnected) before.focus(); }); if (o && o.closed) onClose.push(o.closed);
    const box = back.querySelector('.bp-win > div');
    if (ready) ready(box);
    (box.querySelector('input:not([hidden]), select, button') || back.querySelector('header button')).focus();
  }
  function closeWindow(now) {
    if (!back) return;
    if (dirty && !now) {
      let w = back.querySelector('.bp-leave');
      if (!w) {
        w = doc.createElement('div'); w.className = 'bp-note warn bp-leave';
        w.innerHTML = '<p style="margin:0 0 8px"><b>Close without saving?</b> What you typed here will be lost.</p><div class="bp-row"><button type="button" class="bp-btn danger">Close without saving</button><button type="button" class="bp-btn soft">Keep editing</button></div>';
        const b = w.querySelectorAll('button');
        b[0].onclick = () => closeWindow(true); b[1].onclick = () => w.remove();
        back.querySelector('.bp-win > div').prepend(w);
      }
      w.querySelectorAll('button')[1].focus(); w.scrollIntoView();
      return;
    }
    const jobs = onClose; onClose = [];
    back.remove(); back = null; dirty = false;
    jobs.forEach(f => f());
  }
  const formDone = () => { dirty = false; };

  // ---------------------------------------------------------------- Sign-in screens
  /* The lists of the two boxes. Each portal shows its own seat, already chosen, and Admin, who may open every portal. Nobody has to type.
   * The usernames and the persons on duty come from Admin (Seats and PINs), to devices that have signed in before. The page is open to everybody, so a new device shows the name of the seat instead, and gets the names after the right PIN.
   * Until Admin has set names for a seat, the list holds the names that were used on this device. They are kept for each seat. */
  const PEOPLE = S.NAME + '-people', people = () => { try { return JSON.parse(localStorage.getItem(PEOPLE)) || {}; } catch (e) { return {}; } };
  const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase(), used = seat => (people()[seat] || {}).names || [];
  const here = () => page.portal === 'check' ? D.SEATS : Array.from(new Set([page.portal === 'expense' ? 'admin' : page.portal, 'admin']));
  const listed = seat => X.lists().find(s => s.seat === seat), shown = seat => (listed(seat) || {}).username || D.LABEL[seat];
  const seatOf = text => here().find(s => same(shown(s), text)) || here().find(s => same(D.LABEL[s], text) || same(s, text)) || '';
  /** kind: users or names; user: the username that stands in the form. all: the list, first: what the box shows at the start, own: names of this device, which can be taken off it, now: what a username of the list is called now. */
  function known(kind, user) {
    if (kind === 'users') return { all: here().map(shown), first: shown(here()[0]), own: false, fixed: true, now: t => seatOf(t) ? shown(seatOf(t)) : '' };
    const seat = seatOf(user), l = listed(seat), mine = used(seat), set = l ? l.people : [];
    if (set.length) return { all: set, first: set.find(n => mine.length && same(n, mine[0])) || set[0], own: false };
    return mine.length ? { all: mine, first: mine[0], own: true } : { all: l && l.last ? [l.last] : [], first: l && l.last || '', own: false, later: !l };
  }
  const setNames = (seat, names) => { const all = people(); all[seat] = { names: names.slice(0, 8) }; localStorage.setItem(PEOPLE, JSON.stringify(all)); };
  const forget = (text, user) => setNames(seatOf(user), used(seatOf(user)).filter(n => n !== text));
  const remember = me => setNames(me.seat, [me.operator].concat(used(me.seat).filter(n => !same(n, me.operator))));
  function gate(view, note) {
    closeWindow(true);
    let g = $('bp-gate');
    if (!g) { g = doc.createElement('main'); g.id = 'bp-gate'; doc.body.appendChild(g); }
    doc.documentElement.classList.add('bp-locked');
    const again = 'Do not use 123456, repeated digits or a birthday.';
    const V = {
      signIn: ['Sign in', 'JTRWF Project', null, 'Sign in'],
      change: ['Choose your own PIN', 'The first PIN came from Admin. Replace it before you continue.', field('in-old', 'Present PIN', { pin: true }) + field('in-pin', 'New PIN', { pin: true, hint: again }) + field('in-pin2', 'New PIN again', { pin: true }), 'Save new PIN'],
      first: ['First-run setup', 'This is done once. The setup code is in the Execution log of the Google script.', field('in-code', 'One-time setup code', { plain: true, max: 20, placeholder: 'XXXX-XXXX-XXXX' }) + field('in-user', 'Choose the Admin username', { plain: true, max: 24 }) + field('in-pin', 'Choose the Admin PIN', { pin: true, hint: again }) + field('in-pin2', 'Admin PIN again', { pin: true }) + field('in-name', 'Your name', { max: 60 }), 'Create the Admin seat'],
      closed: ['This portal is not open yet', cfg.environment === 'LIVE' ? 'The live system starts after all tests are signed.' : 'The test site is ready, but the address of its Google script has not been added yet.', '', '']
    }[view];
    const form = B.signin.draw(g, { portal: page.portal, title: V[0], text: V[1], fields: V[2], button: V[3], note: note, test: cfg.environment === 'TEST', known: known, forget: forget }), msg = g.querySelector('.bp-msg');
    if (!V[3]) return;
    onSubmit(form, msg, async () => {
      const pin = val('in-pin'), f = { username: $('in-user') ? view === 'signIn' && !X.lists().some(s => same(s.username, val('in-user'))) && seatOf(val('in-user')) || val('in-user') : '', pin: pin, operator: $('in-name') ? val('in-name') : '' };
      if (view !== 'signIn') {
        const bad = C.pinProblem(pin);
        if (bad) throw X.fail('BAD_INPUT', bad);
        if (val('in-pin2') !== pin) throw X.fail('BAD_INPUT', 'The two PINs are not the same.');
      }
      let me;
      if (view === 'signIn') { try { me = await X.signIn(f); } catch (e) { if (e.code === 'CHOOSE') B.signin.fresh(); throw e; } }
      else if (view === 'first') me = await X.firstRun(Object.assign(f, { setupCode: val('in-code').toUpperCase() }));
      else me = await X.changePin(val('in-old'), pin);
      if (view !== 'change') remember(me);
      if (me.mustChange) { gate('change'); return; }
      await enter();
    });
    const first = Array.from(form.querySelectorAll('input')).find(i => i.required && !i.value);
    if (first && root.matchMedia('(pointer: fine)').matches) first.focus({ preventScroll: true });      // on a phone the picture stays until the form is touched
  }
  async function enter() {
    const me = X.me(), wanted = PAGE[me.seat], here = location.pathname.split('/').pop() || 'index.html';
    if (page.portal !== 'check' && me.seat !== page.portal && me.seat !== 'admin') { location.replace(wanted); return; }
    if (opened && opened !== me.seat) { location.reload(); return; }   // another department: start with a clean page
    await R.load();
    const g = $('bp-gate');
    doc.documentElement.classList.remove('bp-locked');
    drawBar();
    if (!opened) { opened = me.seat; page.ready(me, here); }
    if (g) B.signin.leave(g);
    setTimeout(B.signin.keep, 5000);
    X.emit('entered', me);
    if (me.offline) toast('Opened without internet. New entries wait on this device.');
    const st = R.status();
    watchDevice();
    if (st.unreadable) toast(st.unreadable + ' waiting entries on this device cannot be opened by this seat now. They are kept. Please tell Admin.');
    R.sync();
  }
  /** Asks for the PIN again in a window, for example when the internet is back after offline use. Nothing on the page is lost. */
  function reconnect() {
    const me = X.me(), n = R.status().waiting;
    openWindow('Connect again', '<form><p>' + (n ? n + ' waiting ' + (n === 1 ? 'entry is' : 'entries are') + ' sent after you enter the PIN.' : 'Enter the PIN to receive new records.') + '</p>' + field('re-pin', 'PIN of ' + me.username, { pin: true }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Connect</button></form>', box => {
      onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => {
        const r = await X.signIn({ username: me.username, pin: val('re-pin'), operator: me.operator });
        if (r.mustChange) { gate('change'); return; }
        if (!X.connected()) throw X.fail('OFFLINE', 'There is still no connection.');
        closeWindow(true); X.emit('changed');
        toast(await R.sync() ? 'Connected. Everything is up to date.' : 'Connected, but not everything was sent. Open Links to see why.');
      });
    });
  }

  // ---------------------------------------------------------------- Shared tools. The frame of a portal (shared/frame.js) has places for them; the device check page shows them in its own top line.
  async function syncNow() { toast('Exchanging with the server\u2026'); return await R.sync() ? 'Up to date. The server confirmed everything.' : 'Not finished: ' + R.status().error; }
  function drawBar() {
    const line = $('bp-line'), old = $('bp-bar'), bar = doc.createElement('nav'); bar.id = 'bp-bar'; bar.setAttribute('aria-label', 'Shared tools');
    const b = (id, i, t, title) => '<button type="button" id="' + id + '" title="' + title + '">' + icon(i) + t + '</button>', state = '<button type="button" class="state" id="bp-state" aria-live="polite"></button>';
    if (line) line.innerHTML = state + '<button type="button" class="sync" id="bp-sync" title="Exchange with the server now">Sync</button>';
    bar.innerHTML = (line ? '' : state + '<span class="idle">Locks in <span id="bp-idle"></span></span>') +
      (X.me().seat === 'admin' && page.portal !== 'admin' && PAGE.admin !== (location.pathname.split('/').pop() || 'index.html') ? '<a href="' + PAGE.admin + '" title="Back to the Admin Portal">' + icon('home') + 'Admin</a>' : '') +
      b('bp-qr', 'qr', 'Scan', 'Scan a QR code') + b('bp-cam', 'camera', 'Camera', 'Save a photo or PDF in the vault') + b('bp-sig', 'sign', 'Sign', 'Sign-off pad') + b('bp-vault', 'vault', 'Vault', 'Documents of this department') + b('bp-links', 'links', 'Links', 'Waiting entries and exchange with the database') + ($('lock') ? '' : b('bp-lock', 'lock', 'Lock', 'Lock the portal'));
    if (old) old.replaceWith(bar); else ($('bp-tools') || doc.querySelector('header')).appendChild(bar);
    const on = (id, fn) => { if ($(id)) $(id).onclick = fn; };
    on('bp-state', linksWindow); on('bp-qr', () => scanWindow()); on('bp-cam', () => cameraWindow()); on('bp-sig', signWindow); on('bp-links', linksWindow); on('bp-vault', vaultWindow); on('bp-lock', () => X.lock('person'));
    on('bp-sync', async () => { const s = $('bp-sync'); s.disabled = true; toast(await syncNow()); s.disabled = false; });
    drawState(); drawIdle();
  }
  /** The visible countdown to the automatic lock. */
  function drawIdle() {
    const el = $('bp-idle'), s = Math.ceil(X.idleLeft() / 1000);
    if (!el || !X.me() || !X.me().config) return;
    el.textContent = Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); doc.documentElement.classList.toggle('bp-soon', s <= 60);
    el.setAttribute('aria-label', 'Locks after ' + X.me().config.idleMinutes + ' minutes without activity');
  }
  function drawState() {
    const b = $('bp-state'), me = X.me();
    if (!b || !me) return;
    const st = R.status(), online = navigator.onLine !== false && X.connected() && !st.error;
    const text = st.refused ? st.refused + ' need attention' : st.waiting ? st.waiting + (st.tooLong ? ' waiting over 24 hours' : ' waiting to send') : full ? 'Device nearly full' : online ? 'Online' : navigator.onLine === false ? 'Offline' : 'Not connected';
    const more = st.refused ? 'Press here to see why' : st.waiting ? 'Kept safely on this device' : full ? 'Press here to see why' : online ? (st.lastSync ? 'All sent, ' + when(st.lastSync).split(', ').pop() : 'All sent') : 'New entries wait on this device';
    b.innerHTML = '<span class="dot ' + (st.refused || st.tooLong || full ? 'bad' : online && !st.waiting ? '' : 'off') + '"></span><b>' + esc(text) + '</b> <small>' + esc(more) + '</small>';
    b.title = me.operator + (me.mode === D.MODES[me.seat][0] ? '' : ', ' + me.mode + ' mode');
  }

  // ---------------------------------------------------------------- Is this device fit for work without internet?
  let full = false, warnedAt = 0;
  const OLD_ENTRY = 'An entry has waited for more than 24 hours. Connect this device to the internet today.', FULL = 'This device is nearly full. Free some space today, or new entries cannot be kept.';
  /** Warns when the storage is nearly full or an entry waits for more than a day. At most once an hour; the state button and Links show it all the time. */
  async function watchDevice() {
    if (!X.me()) return;
    full = (await S.space().catch(() => ({}))).nearlyFull === true;
    drawState();
    const why = [R.status().tooLong ? OLD_ENTRY : '', full ? FULL : ''].filter(Boolean);
    if (!why.length || !X.me() || Date.now() - warnedAt < 3600000) return;
    warnedAt = Date.now(); toast(why.join(' '), { label: 'Look', run: linksWindow });
  }
  /** The page files are kept on this device, so that the portal also opens after it was closed. */
  const pageFiles = async () => { const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration().catch(() => null) : null; return !!(reg && reg.active); };
  const offlineNeeds = [];                                             // a portal adds what it needs besides: async () => '' or the reason
  /** { ok, text }: whether this seat can work on this device without internet, and until when. */
  async function ready() {
    const until = await X.offlineUntil(), why = [];
    if (!R.status().lastSync) why.push('The records are still being loaded.');
    if (!await pageFiles()) why.push('The page files are not kept yet. Leave this page open.');
    for (const f of offlineNeeds) why.push(await f());
    if (!until) why.push('Sign in once with internet.');
    const bad = why.filter(Boolean);
    return bad.length ? { ok: false, text: 'Not ready for work without internet yet. ' + bad.join(' ') } : { ok: true, text: 'Ready for work without internet until ' + when(until) + '. A sign-in with internet starts this time again.' };
  }

  // ---------------------------------------------------------------- Waiting entries and links
  function linksWindow() {
    const draw = box => {
      const st = R.status(), me = X.me(), list = R.unsent();
      if (!me) return;
      const name = q => q.kind === 'upload' ? 'File: ' + (q.info.title || q.info.reference || 'document') : ({ create: 'New', update: 'Change to', cancel: 'Cancel' }[q.operation] + ' ' + q.table.replace(/_/g, ' ').toLowerCase());
      box.innerHTML =
        '<p><b>' + esc(D.LABEL[me.seat]) + '</b> seat, ' + esc(me.operator) + ' on duty' + (me.mode !== D.MODES[me.seat][0] ? ', ' + esc(me.mode) + ' mode' : '') + '. Last exchange: ' + (st.lastSync ? esc(when(st.lastSync)) : 'none yet on this device') + '.</p>' +
        (st.error && !st.busy ? '<div class="bp-note warn">' + esc(st.error) + (list.length ? ' Your entries are safe on this device.' : '') + '</div>' : '') +
        (st.tooLong ? '<div class="bp-note bad">' + OLD_ENTRY + '</div>' : '') + (full ? '<div class="bp-note bad">' + FULL + '</div>' : '') + '<p id="bp-ready" class="bp-muted"></p>' +
        '<div class="bp-row" style="margin-bottom:16px">' + (X.connected() ? '<button type="button" class="bp-btn" data-a="sync"' + (st.busy ? ' disabled' : '') + '>Sync now</button><button type="button" class="bp-btn soft" data-a="reload">Reload from server</button>' : '<button type="button" class="bp-btn" data-a="pin">Enter PIN to connect</button>') +
        '<button type="button" class="bp-btn soft" data-a="person">Change operator</button>' + (D.MODES[me.seat].length > 1 ? '<button type="button" class="bp-btn soft" data-a="mode">Working mode</button>' : '') + (list.length ? '<button type="button" class="bp-btn soft" data-a="file">Save waiting entries to a file</button>' : '') + '</div>' +
        '<h3>Not sent yet (' + list.length + ')</h3>' + (list.length ? '<ul class="bp-list">' + list.map(q => '<li><b>' + esc(name(q)) + '</b> <span class="bp-tag ' + (q.state === 'refused' ? 'bad">Not accepted' : 'warn">Waiting to send') + '</span><br><span class="bp-muted">' + esc(when(q.at)) + ', ' + esc(q.operator) + '</span>' +
          (q.state === 'refused' ? '<br>' + esc(q.error) + '<div class="bp-row" style="margin-top:8px"><button type="button" class="bp-btn soft" data-again="' + q.code + '">Try again</button><button type="button" class="bp-btn danger" data-remove="' + q.code + '">Remove</button></div>' : '') + '</li>').join('') + '</ul>' : '<p class="bp-muted">Everything on this device has been confirmed by the server.</p>') +
        '<div id="bp-clash"></div>';
      const act = { sync: async () => { toast(await R.sync() ? 'Up to date.' : 'Not finished: ' + R.status().error); }, pin: reconnect, reload: reloadAll, person: personWindow, mode: modeWindow, file: rescueFile };
      box.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => act[b.dataset.a](); });
      box.querySelectorAll('[data-again]').forEach(b => { b.onclick = () => R.tryAgain(b.dataset.again); });
      box.querySelectorAll('[data-remove]').forEach(b => { b.onclick = () => { if (b.dataset.sure) R.remove(b.dataset.remove); else { b.dataset.sure = '1'; b.textContent = 'Remove for good?'; } }; });
      ready().then(r => { const el = box.querySelector('#bp-ready'); if (el) el.innerHTML = '<span class="bp-tag ' + (r.ok ? 'ok">Ready' : 'warn">Not ready') + '</span> ' + esc(r.text); });
      if (R.clashCount && X.connected()) clashes($('bp-clash'));
    };
    openWindow('Links and waiting entries', '', box => {
      const fresh = () => draw(box);
      X.on('records', fresh); onClose.push(() => X.off('records', fresh));
      fresh();
    });
  }
  /** Two versions of one record, side by side. The owner department chooses. */
  async function clashes(el) {
    let list;
    try { list = (await X.call('clashes')).clashes; } catch (e) { return; }
    if (!el.isConnected || !list.length) return;
    const show = v => v === '' || v === undefined ? '(empty)' : typeof v === 'object' ? JSON.stringify(v) : B.work ? B.work.readable(v) : String(v);
    el.innerHTML = '<h3 style="margin-top:18px">Changed in two places (' + list.length + ')</h3><ul class="bp-list">' + list.map(c => '<li><b>' + esc(c.key) + '</b>, by ' + esc(c.operator) + ' (' + esc(D.LABEL[c.seat]) + ') at ' + esc(when(c.madeAt)) +
      '<table style="width:100%;margin:8px 0;border-collapse:collapse"><tr style="text-align:left"><th>Field</th><th>Now</th><th>Other version</th></tr>' + Object.keys(c.other).map(k => '<tr><td>' + esc(k === 'cancel' ? 'Cancel this record' : (D.field(c.table, k) || {}).heading) + '</td><td>' + esc(show((c.now || {})[k])) + '</td><td>' + esc(show(c.other[k])) + '</td></tr>').join('') + '</table>' +
      '<div class="bp-row"><button type="button" class="bp-btn soft" data-c="' + esc(c.code) + '" data-k="now">Keep the present one</button><button type="button" class="bp-btn soft" data-c="' + esc(c.code) + '" data-k="other">Use the other version</button></div></li>').join('') + '</ul>';
    el.querySelectorAll('[data-c]').forEach(b => { b.onclick = async () => { b.disabled = true; try { await X.call('settleClash', { code: b.dataset.c, keep: b.dataset.k }); await R.sync(); toast('Your choice is saved.'); } catch (e) { toast(e.message); b.disabled = false; } }; });
  }
  async function reloadAll() {
    toast('Loading every record again\u2026');
    try { toast(await R.reload() ? 'Every record was loaded again from the server.' : 'Not finished: ' + R.status().error); } catch (e) { toast(e.message); }
  }
  function rescueFile() {
    const me = X.me(), list = R.unsent();
    B.paper.download('BALSONS_waiting_' + me.seat + '_' + C.todayIndia() + '.json', JSON.stringify({ system: 'BALSONS v2027', environment: cfg.environment, seat: me.seat, operator: me.operator, savedAt: new Date(X.now()).toISOString(), entries: list }, null, 1), 'application/json');
    X.note({ action: 'WAITING_SAVED_TO_FILE', detail: list.length + ' entries' });
    toast('The file holds real records. Keep it private, and give it only to Admin.');
  }
  function personWindow() {
    openWindow('Change operator', '<form><p>The next person takes over this seat. Waiting entries stay under the name of the person who made them.</p>' + field('p-name', 'Name of the person on duty now', { max: 60, list: ((X.lists().find(s => s.seat === X.me().seat) || {}).people || []) }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Change operator</button></form>', box => {
      onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => { await X.changeOperator(val('p-name')); closeWindow(true); toast(X.me().operator + ' is on duty now.'); });
    });
  }
  function modeWindow() {
    const me = X.me(), all = D.MODES[me.seat].filter(m => m !== 'Procurement' || !B.records.purchaseOpen);   // buying is done in the Purchase Portal then
    openWindow('Working mode', '<form>' + field('m-mode', 'Mode', { options: all, value: me.mode }) + (me.mode !== all[0] ? field('m-pin', 'PIN of this seat', { pin: true, hint: 'Leaving ' + me.mode + ' mode needs the PIN.' }) : '') + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Set mode</button></form>', box => {
      onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => { await X.changeMode(val('m-mode'), $('m-pin') ? val('m-pin') : ''); closeWindow(true); toast('Working mode: ' + X.me().mode + '.'); });
    });
  }

  // ---------------------------------------------------------------- Scanner
  /** start: a code to look up, or true to open the camera at once. */
  function scanWindow(start) {
    openWindow('Scan a QR code', '<form>' + field('q-text', 'Or type the number', { plain: true, max: 400, placeholder: 'BHLS-OR-M-001, HF-010 or BHLS-CHL-26-27-0001' }) + '<div class="bp-row"><button class="bp-btn" type="submit">Look up</button><button type="button" class="bp-btn soft" id="q-cam">Start camera</button><label class="bp-btn soft">Use a photo<input type="file" id="q-file" accept="image/*" hidden></label></div><div class="bp-msg" role="alert"></div></form><div class="bp-camera" id="q-live"></div><div id="q-out" aria-live="polite"></div>', box => {
      let stop = null;
      const msg = box.querySelector('.bp-msg');
      const found = t => { $('q-text').value = t; dirty = false; if (stop) { stop(); stop = null; } const c = B.qr.read(t); if (page.scanDirect && page.scanDirect(c)) { closeWindow(true); page.scan(c); return; } $('q-out').innerHTML = answer(t); wire(t); if (c.type === 'tool') toolCard($('q-out'), c.id, () => wire(t)); };
      const wire = t => box.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => { closeWindow(true); page.scan(B.qr.read(t)); }; });
      onClose.push(() => { if (stop) stop(); });
      onSubmit(box.querySelector('form'), msg, async () => { found(val('q-text')); });
      $('q-cam').onclick = async () => { msg.textContent = ''; try { stop = await B.qr.camera($('q-live'), found); if (!box.isConnected) stop(); } catch (e) { msg.className = 'bp-msg'; msg.textContent = 'The camera could not be opened. Allow camera use for this site, or type the number.'; } };
      $('q-file').onchange = async e => { if (!e.target.files[0]) return; msg.className = 'bp-msg'; msg.textContent = ''; const t = await B.qr.fromImage(e.target.files[0]).catch(() => ''); if (t) found(t); else msg.textContent = 'No QR code was found in that photo.'; };
      if (start === true) $('q-cam').click(); else if (start) found(start);
    });
  }
  /** What this device knows about the code. A department sees only the fields that are shared with it. */
  function answer(raw) {
    const c = B.qr.read(raw), tag = (k, t) => '<span class="bp-tag ' + k + '">' + esc(t) + '</span>';
    const kind = { worker: 'Worker', tool: 'Tool', material: 'Gate material', challan: 'Challan', pass: 'Tool pass', order: 'Purchase order' }[c.type];
    if (!kind) return '<div class="bp-note warn">This is not a BALSONS worker, tool, material, challan, pass or order code.</div>';
    let body;
    if (c.type === 'worker') {
      const w = R.find('Employees', 'empId', c.id);
      body = !w ? tag('warn', 'Not in the HR list on this device') : '<b>' + esc(w.name) + '</b>, ' + esc(w.dept || 'no department') + '<br>' + (w.status === 'Active' ? tag('ok', 'Active') : tag('bad', w.status + ': do not admit')) + ' ' + worker(w, tag);
    } else if (c.type === 'tool') {
      const t = R.find('Tools', 'itemId', c.id);
      body = !t ? tag('warn', 'Not in the Store list on this device') : '<b>' + esc(t.name) + '</b>, ' + esc(t.category) + '<br>' + (t.qty === C.TBD ? tag('tbd', 'TBD: count not confirmed') : 'Stock: ' + esc(t.qty) + ' ' + esc(t.uom)) + (C.certState(t) === 'expired' ? ' ' + tag('bad', 'Certificate expired: do not issue') : '') + away(t);
    } else if (c.type === 'material') {
      const m = R.find('Material_Inward', 'ref', c.id) || R.find('Material_Outward', 'ref', c.id);
      body = m ? '<b>' + esc(m.description) + '</b>, ' + esc(m.qty) + ' ' + esc(m.unit) : tag('warn', 'Not on this device') + (c.name ? ' ' + esc(c.name) : '');
    } else if (c.type === 'pass' && /^LN-/.test(c.id)) {
      const l = R.find('Loans', 'loanId', c.id), t = l && R.find('Tools', 'itemId', l.itemId), w = l && R.find('Employees', 'empId', l.empId);
      body = !l ? tag('warn', 'Not on this device') : '<b>' + esc(t ? t.name : l.itemId) + '</b>, ' + esc(l.qty) + ' ' + esc(t ? t.uom : '') + '<br>Issued to ' + esc(w ? w.name : l.empId) + (l.site ? ', ' + esc(l.site) : '') + '<br>' + (l.status !== 'Open' ? tag('bad', l.status) : l.due && l.due < C.todayIndia() ? tag('bad', 'Overdue since ' + l.due) : tag('run', 'On loan' + (l.due ? ' until ' + l.due : '')));
    } else if (c.type === 'pass' && /^VIS-/.test(c.id)) {
      const v = R.find('Visitors', 'passNo', c.id);
      body = v ? '<b>' + esc(v.name) + '</b>, to see ' + esc(v.host) + '<br>' + tag(v.status === 'Inside' ? 'ok' : 'warn', v.status) : tag('warn', 'Not on this device');
    } else if (c.type === 'order') {
      const o = R.find('Purchase_Orders', 'orderId', c.id);
      body = o ? '<b>' + esc((R.find('Vendors', 'vendorId', o.vendorId) || {}).name || o.vendorId) + '</b>' + (o.requiredBy ? ', due on ' + B.docs.dmy(o.requiredBy) : '') + '<br>' + tag(o.status === 'Received' ? 'ok' : 'run', o.status) : tag('warn', 'Not on this device');
    } else {
      const r = c.type === 'challan' ? R.find('Challans', 'ref', c.id) : R.find('Tool_Passes', 'passId', c.id);
      body = r ? (r.issuedTo ? '<b>' + esc((R.find('Tools', 'itemId', r.itemId) || {}).name || r.itemId) + '</b>, ' + esc(r.qty) + '<br>For ' + esc(r.issuedTo) + '<br>' : '') + tag(/^(Returned|Closed|Accepted)$/.test(r.status) ? 'ok' : 'warn', r.status) + toCome(r) : tag('warn', 'Not on this device');
    }
    return '<div class="bp-note" style="margin-top:14px"><span class="bp-muted">' + kind + '</span> <span class="bp-num">' + esc(c.id) + '</span><br>' + body + (page.scan ? '<div class="bp-row" style="margin-top:10px"><button type="button" class="bp-btn" data-open>Open</button></div>' : '') + '</div>';
  }

  /** The other departments' side of the code, as far as this seat receives it: at the Gate, tools held, passes out, what is still to come back. */
  function worker(w, tag) {
    const seat = X.me().seat, held = seat === 'hr' ? (R.openTools || {})[w.empId] || 0 : seat === 'gate' ? 0 : R.list('Loans').filter(l => l.empId === w.empId).reduce((n, l) => Math.round((n + C.held(l)) * 1000) / 1000, 0);
    const now = seat === 'store' ? null : R.list('Worker_Movements').find(m => m.empId === w.empId && m.status === 'Inside');
    return (held ? tag('warn', held + (held === 1 ? ' tool' : ' tools') + ' from Store') + ' ' : '') + (seat === 'store' ? '' : now ? tag('run', 'Inside since ' + when(now.timeIn)) : tag('done', 'Not inside'));
  }
  function away(t) {
    const out = R.list('Tool_Passes').filter(p => p.itemId === t.itemId && ['At gate', 'Out'].includes(p.status)), loans = R.list('Loans').filter(l => l.itemId === t.itemId && C.held(l));
    return (loans.length ? '<br>On loan: ' + esc(loans.reduce((n, l) => Math.round((n + C.held(l)) * 1000) / 1000, 0)) + ' ' + esc(t.uom) : '') + out.map(p => '<br>Pass ' + esc(p.passId) + ': ' + esc(p.qty) + ' for ' + esc(p.issuedTo) + ', ' + esc(p.status.toLowerCase())).join('');
  }
  /** The BALSONS card of a scanned tool, with what this seat may see of it. Its parts are loaded with the first tool; until then, and without them, the short answer stays. */
  let cardParts = null;
  const part = src => new Promise((ok, no) => { const s = doc.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(src)); doc.head.appendChild(s); });
  const loadCard = () => cardParts || (cardParts = (async () => {
    const l = doc.createElement('link'), ready = new Promise((ok, no) => { l.onload = ok; l.onerror = () => no(new Error('toolcard.css')); }); l.rel = 'stylesheet'; l.href = 'toolcard.css'; doc.head.appendChild(l);
    await Promise.all([ready, part('shared/toolcard.js')].concat(root.BALSONS_TYPICAL ? [] : [part('photos/photos.js'), part('store-photos.js')]));
  })().catch(e => { cardParts = null; throw e; }));
  async function toolCard(out, id, wire) {
    const t = R.find('Tools', 'itemId', id), mark = out.firstElementChild; if (!t) return;
    try { await loadCard(); } catch (e) { return; }
    if (out.firstElementChild !== mark) return;                      // another code was scanned in the meantime
    const known = t.certRequired !== undefined, seat = X.me().seat, person = l => (R.find('Employees', 'empId', l.empId) || {}).name || l.empId;
    const facts = Object.assign({}, t, { cert: known ? C.certState(t) : '' }), typical = root.BALSONS_TYPICAL.of(t.name), unit = n => n + ' ' + t.uom;
    const held = R.list('Loans').filter(l => l.itemId === id && C.held(l)).map(l => unit(C.held(l)) + ' with ' + person(l) + (l.due ? ', due ' + B.docs.dmy(l.due) : '')).concat(R.list('Tool_Passes').filter(p => p.itemId === id && ['At gate', 'Out'].includes(p.status)).map(p => unit(p.qty) + ' for ' + p.issuedTo + ' on ' + p.passId + ', ' + p.status.toLowerCase()));
    const more = [['Stock', t.qty === C.TBD ? 'TBD: count not confirmed' : known && !C.entered(t) ? 'Not entered yet' : unit(t.qty) + ' in the store'], ['Out', held.slice(0, 5).join('\n') + (held.length > 5 ? '\nand ' + (held.length - 5) + ' more' : '')], ['Bin', t.bin], ['Reorder level', t.minPar], ['Last price', t.unitPrice === '' || t.unitPrice === undefined ? '' : '₹ ' + Number(t.unitPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })], ['Notes', t.notes]];
    const draw = own => { out.innerHTML = (page.scan ? '<div class="bp-row" style="margin:14px 0 10px"><button type="button" class="bp-btn wide" data-open>Open</button></div>' : '') + '<div data-card></div>'; root.BALSONS_TOOLCARD.show(out.querySelector('[data-card]'), facts, { own: own, typical: typical, more: ['Only for signed-in staff', more], note: false }); wire(); return out.firstElementChild; };
    const now = draw(); now.scrollIntoView({ block: 'start' }); if (!['store', 'admin'].includes(seat) || !X.connected() || !R.list('Vault_Documents').some(d => d.department === 'store' && d.category === 'Item photo' && d.reference === id)) return;
    const r = await X.call('photos', { table: 'Tools', ids: [id] }).catch(() => null); if (r && r.photos[id] && out.firstElementChild === now) draw(r.photos[id]);
  }
  function toCome(r) {
    const left = R.list('Challan_Items').filter(i => i.ref === r.ref && r.ref && i.status !== 'Cancelled' && C.pending(i) > 0);
    return r.type !== 'Returnable' || !['Open', 'Partially Returned'].includes(r.status) ? '' : (r.expectedBack ? '<br>Expected back: ' + esc(r.expectedBack) : '') + left.map(i => '<br>Still to come: ' + esc(C.pending(i)) + ' ' + esc(i.unit) + ' ' + esc(i.description)).join('');
  }

  // ---------------------------------------------------------------- Files
  function blobOf(dataUrl) { const m = dataUrl.match(/^data:([^;,]*);base64,(.*)$/s); return new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: m[1] }); }
  /** Makes a photo at most 1,400 pixels wide or high. A PDF is kept as it is. Returns a data URL. */
  async function shrink(file) {
    if (/^image\//.test(file.type)) {
      let img;
      try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { throw X.fail('BAD_INPUT', 'This picture type cannot be opened here. Use JPG or PNG.'); }
      const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = doc.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.82);
    }
    if (file.type !== 'application/pdf') throw X.fail('BAD_INPUT', 'Choose a JPG, PNG or PDF file.');
    if (await file.slice(0, 4).text() !== '%PDF') throw X.fail('BAD_INPUT', 'This file is called a PDF but is none. Choose a JPG, PNG or PDF file.');
    if (file.size > 10 * 1024 * 1024) throw X.fail('BAD_INPUT', 'The PDF is larger than 10 MB.');
    return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(X.fail('BAD_INPUT', 'The file could not be read.')); r.readAsDataURL(file); });
  }
  const CATEGORIES = ['Challan v4', 'E-way bill', 'Gate photo', 'TPI certificate', 'Calibration', 'Item photo', 'ID card', 'Salary or wage slip', 'Aadhaar or identity', 'Police or medical', 'Audit or backup', 'Expense bill', 'Other'];
  /** One sentence that tells the truth about where the entry is now. */
  const number = r => r.key && !/\|/.test(r.key) ? ': ' + r.key : '';                 // a day or a month in the muster has a key of its parts, and that is no number for a person
  const outcome = (r, what) => r.state === 'saved' ? what + ' was saved' + number(r) + '.' : r.state === 'clash' ? what + ' was changed in two places. Open Links to choose.' : r.state === 'refused' ? what + ' was not accepted: ' + r.error : r.sending ? what + ' is safe on this device and is being sent' + number(r) + '.' : what + ' is waiting to send. It is safe on this device.';
  /** Saves a file from a form. A refused one leaves the waiting list, and the form stays open with the reason. */
  async function keepFile(file, info, code) { const r = await R.upload(file, info, code); if (r.state === 'refused') { await R.remove(r.code, true); throw X.fail('BAD_INPUT', r.error); } return r; }
  function cameraWindow(start) {
    const seat = X.me().seat, own = (start && start.department) || (page && page.portal === 'expense' ? 'expense' : seat), folders = d => Object.entries(D.VAULTS[d].folders).map(e => [e[0], e[1].slice(3).replace(/_/g, ' ')]);
    openWindow('Save a photo or PDF', '<form><div class="bp-field"><label for="u-file">Photo or PDF</label><input type="file" id="u-file" accept="image/*,application/pdf"' + (seat === 'admin' ? '' : ' required') + '></div>' + (seat === 'admin' ? field('u-link', 'Or the link of a file in Google Drive', { required: false, max: 300, plain: true, hint: 'For a file that is already in Drive and is not shared by link.' }) : '') +
      (seat === 'admin' ? field('u-dep', 'Vault', { options: D.DEPARTMENTS.map(d => [d, D.LABEL[d]]), value: own }) : '') + field('u-folder', 'Folder', { options: folders(own) }) +
      '<div class="bp-two">' + field('u-title', 'Title') + field('u-ref', 'Reference', { required: false, hint: 'For example a challan or worker number' }) + field('u-cat', 'Category', { options: CATEGORIES, value: 'Other' }) + field('u-exp', 'Valid until', { type: 'date', required: false }) + '</div>' + field('u-note', 'Note', { required: false, max: 300 }) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Save to vault</button></form>', box => {
      if ($('u-dep')) $('u-dep').onchange = () => { $('u-folder').innerHTML = folders(val('u-dep')).map(f => '<option value="' + f[0] + '">' + esc(f[1]) + '</option>').join(''); };
      onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => {
        const info = { department: $('u-dep') ? val('u-dep') : seat, folder: val('u-folder'), title: val('u-title'), reference: val('u-ref'), category: val('u-cat'), expiry: val('u-exp'), note: val('u-note') }, file = $('u-file').files[0], link = $('u-link') ? val('u-link') : '';
        if (!file && !link) throw X.fail('BAD_INPUT', 'Choose a file or paste its Drive link.');
        if (file && link) throw X.fail('BAD_INPUT', 'Choose a file or paste a link, not both.');
        const r = await keepFile(file ? await shrink(file) : '', link ? Object.assign(info, { link: link }) : info);
        closeWindow(true); toast(outcome(r, 'The file'));
      });
    });
  }
  /** Turns a canvas into a signature field: wipe(), signed(), need(), and picture(text), which writes the text, the time, the seat and the operator into the picture. */
  function signPad(pad) {
    const x = pad.getContext('2d');
    let drawing = false, ink = 0, from = null;
    const wipe = () => { x.fillStyle = '#fff'; x.fillRect(0, 0, pad.width, pad.height); ink = 0; };
    const at = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; };
    wipe(); x.lineWidth = 5; x.lineCap = 'round'; x.strokeStyle = '#0B2A6B';
    pad.onpointerdown = e => { drawing = true; from = at(e); pad.setPointerCapture(e.pointerId); };
    pad.onpointermove = e => { if (!drawing) return; const p = at(e); x.beginPath(); x.moveTo(from[0], from[1]); x.lineTo(p[0], p[1]); x.stroke(); ink += Math.hypot(p[0] - from[0], p[1] - from[1]); from = p; dirty = true; };
    pad.onpointerup = pad.onpointercancel = () => { drawing = false; };
    const picture = text => {
      const c = doc.createElement('canvas'); c.width = 1000; c.height = 390;
      const y = c.getContext('2d'); y.fillStyle = '#fff'; y.fillRect(0, 0, 1000, 390); y.drawImage(pad, 0, 0);
      y.fillStyle = '#111'; y.font = '24px Inter, Arial, sans-serif';
      y.fillText(text, 16, 332, 968); y.fillText(when(X.now()) + '  |  ' + D.LABEL[X.me().seat] + ' seat, ' + X.me().operator, 16, 368, 968);
      return c.toDataURL('image/png');
    };
    const signed = () => ink >= 60;
    return { wipe: wipe, signed: signed, need: () => { if (!signed()) throw X.fail('BAD_INPUT', 'Sign in the box first.'); }, picture: picture };
  }
  function signWindow(o) {
    o = o && o.reference ? o : {};
    openWindow('Sign-off pad', '<form><div class="bp-two">' + field('s-name', 'Name of the signer', { value: o.signer }) + field('s-role', 'Role of the signer', { required: false }) + field('s-type', 'Document', { options: ['Returnable challan', 'Tool issue slip', 'Tool return slip', 'Muster sheet', 'Money voucher', 'Other'] }) + field('s-ref', 'Document number', { value: o.reference }) + '</div>' + field('s-sum', 'What is being signed', { required: false, max: 300, value: o.summary }) +
      '<div class="bp-field"><label for="s-pad">Signature</label><canvas class="bp-sign" id="s-pad" width="1000" height="300"></canvas></div><div class="bp-msg" role="alert"></div><div class="bp-row"><button class="bp-btn" type="submit">Save signature</button><button type="button" class="bp-btn soft" id="s-clear">Clear</button><button type="button" class="bp-btn soft" id="s-down">Download picture</button></div></form>', box => {
      const p = signPad($('s-pad'));
      $('s-clear').onclick = p.wipe;
      const picture = () => p.picture(val('s-name') + '  |  ' + val('s-ref'));
      $('s-down').onclick = async () => { try { p.need(); B.paper.download('Signature_' + (val('s-ref') || 'BALSONS') + '.png', blobOf(picture()), 'image/png'); } catch (e) { box.querySelector('.bp-msg').textContent = e.message; } };
      onSubmit(box.querySelector('form'), box.querySelector('.bp-msg'), async () => {
        p.need();
        const r = await keepFile(picture(), { kind: 'signOff', signer: val('s-name'), signerRole: val('s-role'), documentType: val('s-type'), reference: val('s-ref'), summary: val('s-sum') });
        closeWindow(true); toast(outcome(r, 'The signature'));
      });
    });
  }
  /** Opens a file of the vault in a new tab. It comes through the gateway, so the file itself stays private in Drive. */
  async function openFile(b, recordId, kind) {
    const label = b.textContent;
    b.disabled = true; b.textContent = 'Opening\u2026';
    try {
      const r = await X.call('openFile', { recordId: recordId, kind: kind || '' }, 120000), url = URL.createObjectURL(blobOf(r.file));
      const a = doc.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; if (r.type !== 'application/pdf' && !/^image\//.test(r.type)) a.download = r.name;
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (e) { toast(e.code === 'OFFLINE' ? 'Files open only with internet.' : e.message); }
    b.disabled = false; b.textContent = label;
  }
  function vaultWindow() {
    const me = X.me(), docs = R.list('Vault_Documents').filter(d => d.status !== 'Cancelled').concat(R.list('Sign_Offs').map(s => Object.assign({ sign: true, documentId: s.signOffNo, title: 'Signature of ' + s.signer, category: s.documentType }, s))).sort((a, b) => String(b.updatedAt || 'z').localeCompare(String(a.updatedAt || 'z')));
    openWindow(me.seat === 'admin' ? 'All vaults' : D.LABEL[me.seat] + ' vault', (me.config.vaultLink ? '<p><a href="' + esc(me.config.vaultLink) + '" target="_blank" rel="noopener">Open the main folder in Google Drive</a></p>' : '') + field('v-find', 'Search', { required: false, placeholder: 'Title, reference or number' }) + '<ul class="bp-list" id="v-list"></ul>', () => {
      const draw = () => {
        const t = val('v-find').toLowerCase(), hit = docs.filter(d => [d.documentId, d.title, d.reference, d.category].join(' ').toLowerCase().includes(t)).slice(0, 100);
        $('v-list').innerHTML = hit.map(d => '<li class="bp-row" style="justify-content:space-between;flex-wrap:nowrap"><span><b>' + esc(d.title) + '</b><br><span class="bp-muted">' + esc([d.documentId, D.LABEL[d.department], d.reference, d.category].filter(Boolean).join(', ')) + (d.expiry ? ', valid until ' + esc(d.expiry) : '') + '</span></span><button type="button" class="bp-btn soft" data-doc="' + esc(d.recordId) + '" data-kind="' + (d.sign ? 'signOff' : '') + '">Open</button></li>').join('') || '<li class="bp-muted">' + (docs.length ? 'Nothing matches.' : 'No document yet. Use Camera to add the first one.') + '</li>';
        $('v-list').querySelectorAll('[data-doc]').forEach(b => { b.onclick = () => openFile(b, b.dataset.doc, b.dataset.kind); });
      };
      $('v-find').oninput = () => { draw(); formDone(); };
      draw();
    });
  }

  // ---------------------------------------------------------------- Offline helper, new versions and installation
  let installer = null;
  function helper() {
    root.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; X.emit('installable'); });
    if (!('serviceWorker' in navigator)) return;
    let asked = false;
    const offer = w => toast('A new version is ready.', { label: 'Update', run: () => {
      if (dirty) { toast('Save or close the open form first, then update.'); setTimeout(() => offer(w), 6000); return; }
      asked = true; w.postMessage('use-new-version');
    } });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
    const seen = new WeakSet();
    const follow = w => { if (!w || seen.has(w)) return; seen.add(w); w.addEventListener('statechange', () => {
      if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      if (w.state === 'redundant') setTimeout(register, 3 * 60000);      // the servers did not have all files of the release yet, so it is asked for again
    }); };
    const register = () => navigator.serviceWorker.register('sw.js').then(reg => {
      follow(reg.installing); if (seen.has(reg)) { reg.update().catch(() => {}); return; } seen.add(reg);
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => follow(reg.installing));
      setInterval(() => reg.update().catch(() => {}), 30 * 60000);
    }, () => { /* shown on the check page */ });
    register();
  }
  async function install() { if (!installer) { toast('Open the browser menu and choose Install app or Add to Home screen.'); return; } installer.prompt(); await installer.userChoice; installer = null; }

  /** Starts a portal page. Nothing of the page is shown before the session is confirmed on this device. */
  async function start(p) {
    page = p; R.place(p.portal);
    doc.documentElement.classList.add('bp-locked');
    if (root.top !== root) return;                                     // never inside another site's frame
    helper(); X.watch(); R.watch(); setInterval(drawIdle, 1000); setInterval(watchDevice, 600000);
    X.on('records', drawState); X.on('changed', () => { if ($('bp-bar')) drawBar(); });
    X.on('disconnected', () => { drawState(); toast('The connection to your seat has ended.', { label: 'Enter PIN', run: reconnect }); });
    X.on('clash', a => toast((a.key || 'A record') + ' was changed in two places. Both versions are kept.', { label: 'Choose', run: linksWindow }));
    X.on('refused', q => toast((q.kind === 'upload' ? 'A file' : ((q.data || {})[D.TABLES[q.table].key] || 'An entry in ' + q.table.replace(/_/g, ' '))) + ' was not accepted: ' + q.error, { label: 'Open', run: linksWindow }));
    X.on('locked', why => { R.clear(); closeWindow(true); ['bp-bar', 'bp-state', 'bp-sync'].forEach(n => { if ($(n)) $(n).remove(); }); gate('signIn', { idle: 'Locked after a time without activity.', 'offline-over': 'The time for offline use is over. Connect to the internet to sign in. Waiting entries are kept.' }[why] || ''); X.ping().then(B.signin.fresh, () => {}); });
    root.addEventListener('online', () => { drawState(); if (X.me() && !X.connected()) toast('The internet is back.', { label: 'Enter PIN to send', run: reconnect }); });
    root.addEventListener('offline', drawState);
    try {
      if (await X.resume()) { await enter(); return; }
      gate('signIn');
      if (!cfg.gateway) { gate('closed'); return; }
      const ping = await X.ping();
      if (!ping.ready) gate('closed', 'The Google setup is not finished. Run setupFreshEnvironment() first.');
      else if (ping.environment !== cfg.environment) gate('closed', 'This site is ' + cfg.environment + ' but its database is ' + ping.environment + '. It stays closed.');
      else if (ping.firstRun) gate('first');
      else B.signin.fresh();
    } catch (e) { if (e.code !== 'OFFLINE') gate('signIn', e.message); }
  }

  Object.assign(B, { start: start, ui: { $: $, syncNow: syncNow, icon: icon, openFile: openFile, reload: reloadAll, CATEGORIES: CATEGORIES, vault: vaultWindow, person: personWindow, toast: toast, clean: () => { dirty = false; }, field: field, val: val, onSubmit: onSubmit, openWindow: openWindow, closeWindow: closeWindow, outcome: outcome, scan: scanWindow, sign: signWindow, signPad: signPad, mode: modeWindow, camera: cameraWindow, links: linksWindow, ready: ready, pageFiles: pageFiles, offlineNeeds: offlineNeeds, shrink: shrink, keepFile: keepFile, install: install, reconnect: reconnect } });
})(self);
