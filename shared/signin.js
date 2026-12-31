/* BALSONS sign-in pages: the picture of the portal on 70 parts of the screen, the form on 30. Design of 30 Dec 2026, locked by the owner.
 * This file only draws. balsons-ent-suite.js reads the boxes and signs in. The picture never learns which digits are typed, only how many. */
'use strict';
(root => {
  const doc = root.document, B = root.BALSONS = root.BALSONS || {}, KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Delete'];
  // title; where the subject begins (part of the height); the point the picture moves to; the screen or window that lights up (percent)
  const PORTAL = {
    admin: ['Admin Portal', .66, '38% 76%', '19.4% 71.6%, 56% 70.8%, 56% 79.8%, 19.4% 83.5%'], hr: ['HR Manager', .54, '50% 68%', '9.5% 37%, 20.8% 37%, 20.8% 71%, 9.5% 71%'],
    gate: ['Gate Entry Manager', .515, '34% 72%', '66.9% 63.3%, 83% 63.8%, 83% 72.5%, 66.9% 72.5%'], store: ['Store Manager', .515, '66% 80%', '68.7% 74.1%, 89% 75.7%, 85.9% 87.2%, 65.4% 84.4%'],
    purchase: ['Purchase Manager', .60, '30% 72%', '6.9% 63.3%, 41.2% 62%, 45.1% 78.3%, 10.7% 83%'], expense: ['Expense Manager', .475, '64% 66%', '47.6% 49.4%, 91.4% 54.6%, 81.8% 80.8%, 36.9% 72.7%']
  };
  const other = { portal: 'admin', title: 'Device check' };                 // the page check.html has no picture of its own
  const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), is = q => root.matchMedia(q).matches;
  const calm = () => is('(prefers-reduced-motion: reduce)'), phone = () => is('(max-aspect-ratio: 1/1), (max-width: 600px)'), touch = () => is('(pointer: coarse)');
  let g = null, portal = '', small = null, up = false, count = 0, fresh = () => {};
  const $ = q => g.querySelector(q), S = (k, v) => g.style.setProperty(k, typeof v === 'number' ? v + 'px' : v);

  // ---------------------------------------------------------------- Parts of the form
  /** A box with a list. */
  const pick = (id, label, x, open) => '<div class="bp-field"><label for="' + id + '">' + label + '</label><div class="hd-pick"><input id="' + id + '" name="' + id + '" type="text" required autocomplete="off" ' + x + '><button type="button" class="hd-open" aria-label="' + open + '" aria-expanded="false" aria-controls="' + id + '-list"></button><div class="hd-list" id="' + id + '-list" role="group" aria-label="' + open + '" hidden></div></div></div>';
  const SIGN_IN = '<div class="hd-two pick">' + pick('in-user', 'Username', 'maxlength="24" autocapitalize="none" spellcheck="false"', 'Show usernames') + pick('in-name', 'Person on duty', 'maxlength="60"', 'Show names') + '</div>' +
    '<div class="bp-field"><label for="in-pin">PIN</label><div class="hd-pin"><input id="in-pin" name="in-pin" class="bp-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" required aria-label="PIN, 6 digits"><div class="bp-dots" aria-hidden="true">' + '<i></i>'.repeat(6) + '</div></div></div>' +
    '<div class="bp-keys" role="group" aria-label="Number keypad">' + KEYS.map(k => '<button type="button" data-key="' + k + '">' + k + '</button>').join('') + '</div>';
  function list(form, id, kind, text, o) {
    const input = form.querySelector('#' + id), box = input.parentNode, arrow = box.querySelector('.hd-open'), menu = box.querySelector('.hd-list'); let x = {}, put = '', chosen = false, typed = false;
    // put: what came from the list. What a person has typed is never changed, and what they chose only when it is not in the list of another username.
    const user = () => form.querySelector('#in-user').value, get = () => { x = o.known(kind, user()); };
    const start = () => {
      get(); if (!menu.hidden) fill(); input.required = !x.later; input.placeholder = x.later ? 'After the PIN' : ''; if (typed) return;
      const kept = chosen && (x.now ? x.now(put) : x.all.includes(put) ? put : '');
      if (input.value === put) { input.value = put = kept || x.first; chosen = !!kept; }
      if (touch()) input.inputMode = x.all.length || x.later ? 'none' : 'text';                       // on a phone the list comes, not the keyboard
    };
    const shut = () => { menu.hidden = true; arrow.setAttribute('aria-expanded', 'false'); }, button = (c, t) => { const b = doc.createElement('button'); b.type = 'button'; b.className = c; b.textContent = t; return b; };
    function fill() {
      menu.textContent = '';
      x.all.forEach(t => {
        const row = doc.createElement('div'), one = button('hd-one', t); one.setAttribute('aria-pressed', t === input.value); row.append(one); menu.append(row);
        one.onclick = () => { input.value = put = t; chosen = true; typed = false; shut(); input.focus({ preventScroll: true }); input.dispatchEvent(new Event('change')); };
        if (!x.own) return;                                                               // the list of Admin is changed only by Admin
        const off = button('hd-off', '\u00D7'); off.setAttribute('aria-label', 'Remove ' + t + ' from this list');
        off.onclick = () => { o.forget(t, user()); get(); if (input.value === t) input.value = ''; fill(); menu.querySelector('button').focus(); };
        row.append(off);
      });
      if (x.fixed) return;                                                                // every username of this portal is in the list
      const fresh = button('hd-new', text); fresh.onclick = () => { input.value = ''; typed = true; shut(); input.inputMode = 'text'; input.focus(); }; menu.append(fresh);
    }
    const open = () => { form.querySelectorAll('.hd-list').forEach(m => { if (m !== menu) { m.hidden = true; m.previousSibling.setAttribute('aria-expanded', 'false'); } }); get(); fill(); menu.hidden = false; arrow.setAttribute('aria-expanded', 'true'); };
    start();
    arrow.onclick = () => { if (!menu.hidden) { shut(); return; } open(); if (!touch()) menu.querySelector('button').focus(); };
    input.onclick = () => { if (input.inputMode === 'none' || !touch() && x.all.length > 1) open(); }; input.oninput = () => { typed = true; shut(); };
    box.onkeydown = e => {
      if (e.key === 'Escape' && !menu.hidden) { shut(); input.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault(); if (menu.hidden) { open(); menu.querySelector('button').focus(); return; }
      const rows = [...menu.querySelectorAll('.hd-one, .hd-new')], i = rows.indexOf(doc.activeElement); (rows[i + (e.key === 'ArrowDown' ? 1 : -1)] || rows[e.key === 'ArrowDown' ? 0 : rows.length - 1]).focus();
    };
    box.addEventListener('focusout', e => { if (e.relatedTarget && !box.contains(e.relatedTarget)) shut(); }); form.addEventListener('pointerdown', e => { if (!box.contains(e.target)) shut(); });
    return start;
  }
  /** The keypad fills the PIN box. The cells show how many digits are in it, never which ones. */
  function keypad(form) {
    const pin = form.querySelector('#in-pin'), cells = form.querySelectorAll('.bp-dots i');
    const draw = () => { cells.forEach((c, i) => c.classList.toggle('on', i < pin.value.length)); light(pin.value.length); };
    if (touch()) pin.inputMode = 'none';                                                  // on a phone the keypad replaces the keyboard
    pin.addEventListener('input', draw);
    form.querySelectorAll('[data-key]').forEach(b => { b.onclick = () => { if (g.classList.contains('wait')) return; const k = b.dataset.key; pin.value = k === 'Clear' ? '' : k === 'Delete' ? pin.value.slice(0, -1) : (pin.value + k).slice(0, 6); draw(); }; });
    return draw;
  }

  // ---------------------------------------------------------------- Picture
  /** The screen in the picture gets brighter with every digit, and the bands of the form go one step. */
  function light(n) {
    S('--n', String(n)); g.classList.toggle('full', n === 6); const l = $('.hd-lit');
    if (n > count && l) { const b = l.classList.contains('a'); l.classList.toggle('a', !b); l.classList.toggle('b', b); }
    count = n;
  }
  const own = () => PORTAL[portal] ? portal : other.portal, files = () => ['signin/' + own() + (phone() ? '-phone' : '') + '.webp'].concat(own() === 'gate' ? 'signin/gate-barrier.webp' : []);
  function picture() {
    small = phone(); const P = PORTAL[own()], [ox, oy] = P[2].split(' '), [main, part] = files();
    $('.hd-see').innerHTML = '<div class="hd-pic"><img class="all" alt="" src="' + main + '">' + (part ? '<img class="boom" alt="" src="' + part + '">' : '') + '<div class="hd-lit"></div></div><div class="hd-veil"></div>' +
      '<div class="hd-brand"><div class="hd-mark"><img class="m1" alt="" src="signin/mark.webp"><img class="m2" alt="" src="signin/mark.webp"></div><img class="hd-word" alt="BALSONS" width="1200" height="146" src="signin/word.webp"><p class="hd-title">' + (PORTAL[portal] ? P[0] : other.title) + '</p></div>';
    $('.hd-pic .all').addEventListener('error', e => { e.target.closest('.hd-pic').remove(); });           // opened without internet before the picture was kept
    $('.hd-lit').style.clipPath = 'polygon(' + P[3] + ')'; S('--ox', ox); S('--oy', oy);
  }
  /** The picture fills its part, the subject stays below the title. On a phone only the first boxes of the form are seen until they are touched. */
  function size() {
    if (!g || !g.isConnected || !$('form')) return; if (small !== phone()) picture();
    const see = $('.hd-see'), box = $('.hd-form'), keys = $('.bp-keys'), W = see.clientWidth, H = g.clientHeight, sheet = box.offsetHeight, rest = small && keys && !up ? Math.min(sheet, Math.max(H * .3, keys.offsetTop + keys.offsetParent.offsetTop + 2)) : sheet;
    const seen = small ? H - rest : H, part = small ? H * .72 : H, w = Math.max(W, part * .75), h = w * 4 / 3, em = small ? Math.min(w / 16.8, part * .4 / 7.4) : Math.min(W / 16, H * .29 / 6.4), top = small ? Math.min(h * .062, part * .08) : H * .045, tall = 6.6 * em, fit = Math.min(1, (seen - 20) / tall);
    S('--w', w); S('--h', h); S('--y', small ? 0 : -Math.min(Math.max(PORTAL[own()][1] * h - .37 * H, 0), h - H)); S('--em', em); S('--top', top); S('--down', small ? sheet - rest : 0);
    S('--small', String(small ? Math.max(fit, .3) : 1)); S('--lift', small && top + tall * fit > seen - 8 ? 10 - top : 0);
  }
  const raise = v => { if (up !== v) { up = v; size(); } };

  // ---------------------------------------------------------------- For the suite
  /** o: portal, view, title, text, fields (left out: the boxes of the sign-in), button, note, test, known(kind, user), forget(name, user). Gives the form back. */
  function draw(el, o) {
    if (g !== el || portal !== o.portal || !$('.hd-see')) {
      g = el; portal = o.portal; count = 0; g.className = 'hd is-' + own(); g.innerHTML = '<div class="hd-see"></div><div class="hd-form"></div><div class="hd-door"></div>'; picture();
      $('.hd-form').addEventListener('focusin', () => raise(true)); $('.hd-form').addEventListener('click', () => raise(true));
      $('.hd-see').addEventListener('click', () => { if (small && $('.bp-keys') && !g.classList.contains('wait')) { doc.activeElement.blur(); raise(false); } });
    }
    g.classList.remove('wait'); up = !!o.fields || !!o.note;
    $('.hd-form').innerHTML = '<div class="hd-band"></div><form><div class="hd-top' + (o.fields ? ' long' : '') + '">' + (o.test ? '<span class="bp-tag warn">TEST</span>' : '') + '<h1>' + esc(o.title) + '</h1><p class="hd-sub">' + esc(o.text) + '</p></div>' + (o.fields == null ? SIGN_IN : o.fields) +
      '<div class="bp-msg" role="alert">' + esc(o.note || '') + '</div>' + (o.button ? '<button class="hd-go" type="submit">' + esc(o.button) + '</button>' : '') + '</form>';
    const form = $('form'), msg = $('.bp-msg'), go = $('.hd-go'); [...form.children].forEach((e, i) => e.style.setProperty('--i', i)); light(0);
    let cells = () => {}; fresh = () => {}; if (o.fields == null) { const users = list(form, 'in-user', 'users', '', o), names = list(form, 'in-name', 'names', 'Type another name', o); fresh = () => { users(); names(); }; ['input', 'change'].forEach(n => form.querySelector('#in-user').addEventListener(n, names)); cells = keypad(form); }
    // the suite writes into the message line; the button and the cells follow it
    new root.MutationObserver(() => {
      const wait = msg.classList.contains('calm') && !!msg.textContent; g.classList.toggle('wait', wait); if (go) go.textContent = wait ? 'Checking' : o.button; cells();
      form.classList.remove('no'); if (msg.textContent && !wait) raise(true); if (msg.textContent && !wait && !msg.classList.contains('ok')) { void form.offsetWidth; form.classList.add('no'); } size();
    }).observe(msg, { childList: true });
    size(); return form;
  }
  /** The portal is open under the sign-in page. The page goes away over it and takes no touch and no key any more. */
  function leave(el) {
    if (calm() || !el.querySelector('.hd-pic')) { el.remove(); return; }
    el.removeAttribute('id'); el.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); el.inert = true; el.setAttribute('aria-hidden', 'true');
    const go = el.querySelector('.hd-go'); if (go) go.textContent = 'Welcome'; el.classList.remove('wait'); el.style.setProperty('--small', 1); el.style.setProperty('--lift', '0px'); el.classList.add('open'); setTimeout(() => el.remove(), 1600);
  }
  /** Keeps the picture of this portal on the device, for a sign-in without internet. */
  function keep() { if (navigator.serviceWorker) navigator.serviceWorker.ready.then(r => { if (r.active) r.active.postMessage({ keep: files() }); }).catch(() => {}); }
  root.addEventListener('resize', size); if (doc.fonts) doc.fonts.ready.then(size);
  /** New lists have come while the form is open. */
  B.signin = { fresh: () => { if (g && g.isConnected && $('#in-user')) fresh(); }, draw: draw, leave: leave, keep: keep, PORTAL: PORTAL };
})(self);
