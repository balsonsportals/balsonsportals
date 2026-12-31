/* BALSONS v2027 sign-in on the device: gateway calls, session, offline unlock, idle lock. No screens here, see balsons-ent-suite.js. */
(function (root) {
  'use strict';
  const B = root.BALSONS, S = B.storage, cfg = root.BALSONS_CONFIG;
  const TAB = S.NAME + '-session', ACTIVE = S.NAME + '-active';
  const OFFLINE_TRIES = 10, CLOCK_SLACK = 5 * 60000;
  let me = null, offset = 0, lastSeen = 0;
  const listeners = {};
  const on = (name, fn) => { (listeners[name] = listeners[name] || []).push(fn); };
  const off = (name, fn) => { listeners[name] = (listeners[name] || []).filter(x => x !== fn); };
  const emit = (name, x) => { (listeners[name] || []).slice().forEach(fn => fn(x)); };
  const channel = 'BroadcastChannel' in root ? new BroadcastChannel(S.NAME) : null;

  const uid = () => crypto.randomUUID();
  const fail = (code, message, more) => Object.assign(new Error(message), { code: code }, more);
  /** Answers of the script that speak of the technique behind the portal, in words for the person who works with it. The script itself keeps its own words. */
  const PLAIN = [[/^The server is busy\. /, 'Many entries are being saved now. '], [/^The server could not finish this( entry)?\./, 'This could not be finished.'], [/ in the Google script yet\./, '.'], [/^Numbers of this kind are given by the server\./, 'The portal gives this number by itself.'],
    [/^The (?:field|table) "?[^"]*"? is (?:not in the dictionary|missing)\..*/, 'This entry cannot be saved. Please tell Admin.'], [/^.*setupFreshEnvironment.*$/, 'The portal is not ready yet. Please tell Admin.'], [/ of the HR Portal v2027\./, ' of the HR Portal.'], [/ has no valid code of its own\./, ' could not be read. Please try again.']];
  const plain = text => PLAIN.reduce((t, p) => t.replace(p[0], p[1]), String(text || ''));
  /** The words for a person about an error. A fault inside the page itself says nothing that helps, so it is only written to the browser's own log. */
  const say = e => { if (typeof e.code === 'string' || e.constructor === Error) return plain(e.message); root.console.error(e); return 'Something went wrong. Please try again. If it happens again, tell Admin.'; };
  /** The time, corrected with the gateway's clock when it was last reached. */
  const now = () => Date.now() + offset;

  // ---- Clock. The latest time ever seen is kept, so that turning the device clock back does not extend offline use.
  async function loadClock() { const c = await S.get('clock'); if (c) { lastSeen = Math.max(lastSeen, c.lastSeen); offset = c.offset || 0; } }
  async function noteClock(serverTime) {
    if (serverTime) { offset = Math.abs(serverTime - Date.now()) > 60000 ? serverTime - Date.now() : 0; lastSeen = serverTime; }
    else lastSeen = Math.max(lastSeen, now());
    await S.set('clock', { lastSeen: lastSeen, offset: offset });
  }

  // ---- Gateway
  async function post(body, timeout) {
    if (!cfg.gateway) throw fail('NO_GATEWAY', 'The portal is closed at the moment. Please ask Admin.');
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), timeout || 60000);
    let r;
    try {
      const res = await fetch(cfg.gateway, { method: 'POST', body: JSON.stringify(body), redirect: 'follow', credentials: 'omit', signal: stop.signal });
      r = JSON.parse(await res.text());
    } catch (e) { throw fail('OFFLINE', navigator.onLine === false ? 'There is no internet.' : 'There is no connection at the moment.'); } finally { clearTimeout(timer); }
    if (r.time) noteClock(r.time).catch(() => {});
    if (!r.ok) throw Object.assign(fail(r.code || 'SERVER', plain(r.error) || 'This could not be finished. Please try again.'), { fields: r.fields, retryInSeconds: r.retryInSeconds });
    return r;
  }
  async function call(action, body, timeout) {
    if (!me || !me.token) throw fail('SIGN_IN_REQUIRED', 'Enter your PIN to connect again.');
    const token = me.token;
    try { return await post(Object.assign({}, body, { action: action, token: token }), timeout); } catch (e) {
      if (e.code === 'SIGN_IN_REQUIRED' && me && me.token === token) { me.token = ''; keepInTab(); emit('disconnected', e.message); }
      throw e;
    }
  }

  // ---- Session. It lives in this tab. Other open tabs of this device can ask for it. Closing all tabs ends it.
  function keepInTab() { if (me) sessionStorage.setItem(TAB, JSON.stringify(me)); else sessionStorage.removeItem(TAB); }
  async function begin(r, username, pin) {
    if (r.choose) { offered = r.choose; throw fail('CHOOSE', offered.people.length || offered.last ? 'The PIN is right. Check the person on duty, then press Sign in again.' : 'The PIN is right. Enter your name, then press Sign in again.'); }
    offered = null;
    const devices = await S.get('devices') || {};
    devices[r.session.seat] = r.device; await S.set('devices', devices); keepLists(r.lists);
    me = Object.assign({}, r.session, { offline: false });
    if (r.session.mustChange) return me;
    await finish(r, pin);
    return me;
  }
  async function finish(r, pin, changed) {
    active(true);                                                                          // first: the key of the PIN needs seconds on a slow phone, and the look at the idle time must not lock the new session
    me = Object.assign(me, { mustChange: false, deviceLock: r.deviceLock, config: r.config });
    await S.unlock(me.deviceLock);
    keepInTab();
    if (channel) channel.postMessage({ type: 'session', me: me });
    const kept = rememberForOffline(pin);                                                   // the portal opens meanwhile. Only a new PIN waits for it: the old one must not open this device any more
    if (changed) await kept; else kept.then(() => emit('offline-ready'), e => root.console.error(e));
    S.keep();
    active(true);
  }
  // ---- The lists of the sign-in page: usernames, and the persons on duty that Admin has set. They stay on this device for work without internet.
  const LISTS = S.NAME + '-lists', keepLists = l => { if (Array.isArray(l)) localStorage.setItem(LISTS, JSON.stringify(l)); };
  const lists = () => { let l = []; try { l = JSON.parse(localStorage.getItem(LISTS)) || []; } catch (e) { /* none */ } return offered ? l.filter(s => s.seat !== offered.seat).concat(offered) : l; };
  let offered = null;                                       // the list of a seat for a device that has shown the right PIN and must still choose the person. It is not kept
  /** Is the gateway there? A device that has signed in before proves it, and gets the newest lists. */
  async function ping() { const r = await post({ action: 'ping', devices: Object.values(await S.get('devices') || {}) }, 20000); keepLists(r.lists); return r; }
  async function signIn(f) {
    const devices = Object.values(await S.get('devices') || {});
    try { return await begin(await post({ action: 'signIn', username: f.username, pin: f.pin, operator: f.operator, devices: devices }), f.username, f.pin); } catch (e) {
      if (e.code !== 'OFFLINE') throw e;
      return offlineUnlock(f);
    }
  }
  async function firstRun(f) { return begin(await post(Object.assign({ action: 'firstRun' }, f)), f.username, f.pin); }
  async function changePin(oldPin, newPin) { const r = await call('changePin', { oldPin: oldPin, newPin: newPin }); await finish(r, newPin, true); return me; }

  // ---- Offline unlock: the session is kept encrypted with a key made from the PIN
  const boxName = username => 'offline:' + String(username).trim().toLowerCase();
  async function rememberForOffline(pin) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), mine = JSON.parse(JSON.stringify(me)), hours = mine.config.offlineHours, until = now() + hours * 3600000;      // the portal may be locked before the key is ready
    const box = await S.seal(mine, await S.pinKey(pin, salt));
    await S.set(boxName(mine.username), { salt: salt, box: box, until: until, wrong: 0, hours: hours });
  }
  async function offlineUnlock(f) {
    const o = await S.get(boxName(f.username));
    if (!o) throw fail('OFFLINE', 'There is no internet, and this seat has not signed in on this device before. Connect once to sign in.');
    if (now() < lastSeen - CLOCK_SLACK) throw fail('CLOCK', 'The date or time of this device was moved back. Correct it, or connect to the internet.');
    if (now() > o.until) throw fail('OFFLINE', 'The ' + o.hours + ' hours of offline use are over. Connect to the internet to sign in. Waiting entries are kept.');
    let kept;
    try { kept = await S.unseal(o.box, await S.pinKey(f.pin, o.salt)); } catch (e) {
      o.wrong++;
      if (o.wrong >= OFFLINE_TRIES) {
        await S.del(boxName(f.username));
        await noteForLater({ action: 'OFFLINE_ACCESS_REMOVED', detail: OFFLINE_TRIES + ' wrong PINs without internet for ' + f.username });
        throw fail('OFFLINE', 'Too many wrong PINs. Offline use is removed from this device. Connect to the internet to sign in. Waiting entries are kept.');
      }
      await S.set(boxName(f.username), o);
      throw fail('BAD_SIGN_IN', 'The username or PIN is not correct. ' + (OFFLINE_TRIES - o.wrong) + ' tries left without internet.');
    }
    o.wrong = 0; await S.set(boxName(f.username), o);
    active(true); me = Object.assign(kept, { operator: f.operator, offline: true, offlineUntil: o.until });
    if (me.until < now()) me.token = '';
    await S.unlock(me.deviceLock);
    keepInTab(); active(true);
    await noteForLater({ action: 'OFFLINE_UNLOCK', detail: 'Opened without internet by ' + f.operator });
    return me;
  }
  /** Until when this seat can open this device without internet, or 0. */
  async function offlineUntil() { const o = me && await S.get(boxName(me.username)); return o && o.until > now() ? o.until : 0; }
  /** Events that the audit log should know, kept until the next connection. They hold no private data. */
  async function noteForLater(e) {
    const list = await S.get('events') || [];
    list.push(Object.assign({ code: uid(), at: new Date(now()).toISOString(), operator: me ? me.operator : '' }, e));
    await S.set('events', list.slice(-200));
  }
  async function sendEvents() {
    const list = await S.get('events') || [];
    if (!list.length) return;
    const part = list.slice(0, 50);
    await call('logEvents', { events: part });
    const sent = part.map(e => e.code);
    await S.set('events', (await S.get('events') || []).filter(e => !sent.includes(e.code)));
  }

  /** At page load: take the session of this tab, or of another open tab of the same portal site. */
  async function resume() {
    await loadClock();
    let s = null;
    try { s = JSON.parse(sessionStorage.getItem(TAB)); } catch (e) { /* none */ }
    if (!s && channel) s = await new Promise(ok => { const t = setTimeout(() => ok(null), 250); on('offered', x => { clearTimeout(t); ok(x); }); channel.postMessage({ type: 'ask' }); });
    if (!s || !s.deviceLock || (idleFor() > (s.config.idleMinutes || 15) * 60000)) { sessionStorage.removeItem(TAB); return null; }
    active(true); me = s;
    await S.unlock(me.deviceLock);
    keepInTab(); active(true);
    if (me.token && me.config.gateway !== root.BALSONS_DICTIONARY.VERSION) renewConfig();
    return me;
  }
  /** The settings came with the sign-in. The Google script may have been updated since then. */
  function renewConfig() {
    const token = me.token;
    call('me').then(r => { if (me && me.token === token) { me.config = r.config; keepInTab(); emit('changed'); } }, () => {});
  }
  if (channel) channel.onmessage = ev => {
    const m = ev.data || {};
    if (m.type === 'ask' && me && !me.mustChange && me.deviceLock) channel.postMessage({ type: 'offer', me: me });
    if (m.type === 'offer') emit('offered', m.me);
    if (m.type === 'session' && me && m.me.seat === me.seat) { me = Object.assign({}, m.me); keepInTab(); emit('changed'); }
    if (m.type === 'lock' && me) { const token = m.seat === me.seat ? '' : me.token; forget('other'); endOnServer(token, m.reason); }   // a tab with another seat has its own session
  };

  /** Ends a session on the server too, so that it is of no use to anyone after the lock. */
  function endOnServer(token, reason) { if (token && navigator.onLine !== false) post({ action: 'signOut', token: token, reason: reason }, 15000).catch(() => {}); }
  function forget(reason) {
    me = null; S.lock(); keepInTab();
    emit('locked', reason);
  }
  async function lock(reason) {
    if (!me) return;
    const token = me.token, seat = me.seat;
    if (reason === 'idle') await noteForLater({ action: 'LOCKED_IDLE', detail: 'Locked after ' + me.config.idleMinutes + ' minutes without activity' });
    if (channel) channel.postMessage({ type: 'lock', seat: seat, reason: reason });
    forget(reason);
    endOnServer(token, reason);
  }

  // ---- Idle time, shared by all open tabs
  function active(force) { const t = Date.now(); if (force || t - Number(localStorage.getItem(ACTIVE) || 0) > 5000) localStorage.setItem(ACTIVE, String(t)); }
  function idleFor() { return Date.now() - Number(localStorage.getItem(ACTIVE) || 0); }
  /** Milliseconds until the portal locks by itself. */
  const idleLeft = () => me && me.config ? Math.max(0, me.config.idleMinutes * 60000 - idleFor()) : 0;
  /** Admin changed the idle time. It applies to a portal that is already open. */
  function setIdle(minutes) { if (me && me.config && minutes >= 2 && minutes <= 120 && me.config.idleMinutes !== minutes) { me.config.idleMinutes = minutes; keepInTab(); emit('changed'); } }
  function watch() {
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(e => root.addEventListener(e, () => { if (me) active(); }, { passive: true, capture: true }));
    setInterval(() => {
      if (!me || !me.config) return;
      noteClock().catch(() => {});
      if (idleFor() > me.config.idleMinutes * 60000) lock('idle');
      else if (me.offline && !me.token && now() > me.offlineUntil) lock('offline-over');
    }, 10000);
  }
  async function changeOperator(name) {
    const r = await call('changeOperator', { operator: name });
    me.operator = r.operator; keepInTab(); emit('changed');
  }
  async function changeMode(mode, pin) { const r = await call('changeMode', { mode: mode, pin: pin }); me.mode = r.mode; keepInTab(); emit('changed'); }

  B.session = { me: () => me, offlineUntil: offlineUntil, on: on, off: off, emit: emit, uid: uid, now: now, fail: fail, plain: plain, say: say, post: post, call: call, ping: ping, lists: lists, signIn: signIn, firstRun: firstRun, changePin: changePin, resume: resume, lock: lock, watch: watch,
    changeOperator: changeOperator, changeMode: changeMode, note: noteForLater, idleLeft: idleLeft, setIdle: setIdle, sendEvents: sendEvents, connected: () => !!(me && me.token) };
})(self);
