// ===========================================================================
// PART 3. Seats, PINs, devices and sessions
// ===========================================================================
const SESSION_HOURS = 12, WRONG_PINS = 5, MOST_PEOPLE = 30, LOCK_MINUTES = [1, 5, 15, 60], LOCK_NEW = LOCK_MINUTES.concat(240, 1440);
const OFFLINE_HOURS = { admin: 24, hr: 24, gate: 72, store: 72, purchase: 24 };

/** There are five seats at most, so the end of the table is not asked for. */
function seatRow_(seat) {
  const cols = D.columns('Seats');
  return sheet_('Seats').getRange(2, 1, D.SEATS.length, cols.length).getValues().map(function (l, i) { return toObject_(cols, l, i + 2); }).filter(function (s) { return s.seat === seat; })[0] || null;
}

/** What a request must know about a seat, kept in the settings until a row of Seats is written, so that the Admin database is not opened for it (0.8 seconds). It holds nothing about the PIN.
 * Only a request that holds the lock may keep it: another one could have read the row just before Admin changed it. */
function seatNow_(seat) {
  let all = json_('SEATS', null);
  if (!all) { all = {}; rows_('Seats').forEach(function (s) { all[s.seat] = { username: s.username, status: s.status, mustChange: s.mustChange }; }); if (HELD_ || REVS_) setJson_('SEATS', all); }
  return all[seat] || null;
}

/** Salted SHA-256, combined with a secret that is not in the database. A copy of the sheet alone cannot be used to guess PINs. */
function hashPin_(salt, pin) {
  if (!prop_('PIN_SECRET')) throw fail_('SETUP_NEEDED', 'Run setupFreshEnvironment() first.');
  let h = salt + '|' + pin;
  for (let i = 0; i < 100; i++) h = hmac_(h, prop_('PIN_SECRET'));
  return h;
}
function setPin_(seat, pin) {
  const bad = C.pinProblem(pin);
  if (bad) throw fail_('BAD_INPUT', bad);
  seat.salt = randomHex_().slice(0, 32); seat.pinHash = hashPin_(seat.salt, String(pin)); seat.updatedAt = now_();
}
function username_(name, seat) {
  const u = text_(name, 24).toLowerCase();
  if (!/^[a-z][a-z0-9._-]{2,23}$/.test(u)) throw fail_('BAD_INPUT', 'The username needs 3 to 24 letters or numbers and must start with a letter.');
  if (u !== seat && D.DEPARTMENTS.indexOf(u) !== -1) throw fail_('BAD_INPUT', 'That is the name of another department.');
  if (rows_('Seats').some(function (s) { return s.username === u && s.seat !== seat; })) throw fail_('BAD_INPUT', 'Another seat already uses that username.');
  return u;
}
function operator_(v) {
  const name = text_(v, 60);
  if (name.length < 2) throw fail_('BAD_INPUT', 'Enter the name of the person on duty.');
  return name;
}

// ---- Wrong PINs. A known device has its own count, so a stranger cannot lock a department out of its own device.
// Nobody needs a username on a new device any more, so wrong PINs from new devices lock for up to a day. Admin can end that with Unlock.
// A username that does not exist is counted in the same way, but in the short-term store, so that made-up names cannot fill the script settings.
function tries_(key, madeUp, steps) {
  const cache = CacheService.getScriptCache(), id = 'LOCK_' + sha256_(key);
  const get = function () { return madeUp ? JSON.parse(cache.get(id) || '{}') : json_('LOCK_' + key, {}); };
  const put = function (s) { if (madeUp) cache.put(id, JSON.stringify(s), 21600); else setJson_('LOCK_' + key, s); };
  return {
    check: function () {
      const wait = (get().until || 0) - Date.now();
      if (wait > 0) throw fail_('LOCKED', 'Too many wrong tries. Try again in ' + C.many(Math.ceil(wait / 60000), 'minute') + '.', { retryInSeconds: Math.ceil(wait / 1000) });
    },
    wrong: function () {
      const s = get();
      s.fails = (s.fails || 0) + 1; s.total = (s.total || 0) + 1;
      let minutes = 0;
      if (s.fails >= WRONG_PINS) {
        minutes = (steps || LOCK_MINUTES)[Math.min(s.level || 0, (steps || LOCK_MINUTES).length - 1)];
        s.level = (s.level || 0) + 1; s.fails = 0; s.until = Date.now() + minutes * 60000;
      }
      put(s);
      return { left: WRONG_PINS - s.fails, minutes: minutes, total: s.total };
    },
    clear: function () { delProp_('LOCK_' + key); }
  };
}
/** The device proves itself with a key that it received at its first sign-in. The key is calculated, so it still works after a database is restored. */
function deviceKey_(seat, id) { return hmac_('device|' + seat + '|' + id, prop_('DEVICE_SECRET')); }
/** The proof in this request that the device has signed in to this seat before, or undefined. A browser sends the key of every seat that was opened in it. */
function proof_(b, seat) {
  return (Array.isArray(b.devices) ? b.devices : []).slice(0, 2 * D.SEATS.length).filter(function (d) { return d && /^[\w-]{16,60}$/.test(String(d.id)) && same_(String(d.key), deviceKey_(seat, d.id)); })[0];
}
function device_(b, seat) {
  const hit = proof_(b, seat);
  if (!hit) return null;
  return findRow_('Devices', 'deviceId', hit.id) || { deviceId: hit.id, seat: seat, firstSeen: now_() };
}

/** b.username: the username, or the name of the seat (store), which a new device sends because it does not know the username yet. b.operator: may be missing on such a device; the names are given only after the right PIN. */
function signIn_(b) {
  const username = text_(b.username, 40).toLowerCase(), pin = String(b.pin || ''), blank = b.operator === undefined || !String(b.operator).trim(), operator = blank ? '' : operator_(b.operator);
  const made = rows_('Seats').filter(function (s) { return s.pinHash; }), named = function (k) { return made.filter(function (s) { return s[k] === username; })[0]; };
  const seat = named('username') || named('seat') || null;
  const device = seat ? device_(b, seat.seat) : null;
  const tries = tries_(!seat ? username : device ? seat.seat + '_' + device.deviceId : seat.seat, !seat, seat && !device ? LOCK_NEW : null);
  tries.check();
  if (!seat || !/^\d{6}$/.test(pin) || !same_(hashPin_(seat.salt, pin), seat.pinHash)) {
    const r = tries.wrong();
    if (seat) audit_({ seat: seat.seat, username: username, operator: operator }, r.minutes ? 'SIGN_IN_LOCKED' : 'SIGN_IN_FAILED', seat.seat, (device ? 'Known device. ' : 'New device. ') + (r.minutes ? 'Locked for ' + C.many(r.minutes, 'minute') + ' after ' + r.total + ' wrong tries' : 'Wrong PIN'));
    if (device) { device.failedTries = r.total; device.lockUntil = r.minutes ? new Date(Date.now() + r.minutes * 60000).toISOString() : ''; if (device._row) updateRow_('Devices', device); else append_('Devices', [device]); }
    if (r.minutes) return reject_('LOCKED', 'Too many wrong tries. Try again in ' + C.many(r.minutes, 'minute') + '.', { retryInSeconds: r.minutes * 60 });
    return reject_('BAD_SIGN_IN', 'The username or PIN is not correct. ' + r.left + ' tries left.');
  }
  if (seat.status !== 'Active') return reject_('NOT_ALLOWED', 'This seat is disabled. Please contact Admin.');
  const list = listOf_(seat), only = list.people.length === 1 ? list.people[0] : '';
  if (blank && !only) return { choose: list };                // the PIN is right: this device may now see who works here. It is not signed in
  tries.clear();
  return openSession_(seat, operator || only, b, device, 'SIGN_IN');
}

/**
 * The lists of the sign-in page: the username of a seat and the persons on duty that Admin has set for it.
 * last: who was on duty last, for a seat without names.
 * The page is open to everybody, so only a device that has signed in to a seat before gets its list. A device of Admin gets all of them, because Admin works on the pages of all departments.
 */
function signInLists_(b) {
  const mine = D.SEATS.filter(function (s) { return proof_(b, s); });
  if (!mine.length) return [];
  return rows_('Seats').filter(function (s) { return s.status === 'Active' && s.pinHash && (mine.indexOf('admin') !== -1 || mine.indexOf(s.seat) !== -1); })
    .map(listOf_);
}
function listOf_(s) { return { seat: s.seat, username: s.username, people: Array.isArray(s.people) ? s.people : [], last: s.lastOperator || '' }; }
/** The names that Admin has typed: each one once, in the order of Admin. */
function people_(list) {
  const out = [], seen = {};
  list.forEach(function (n) { const name = operator_(String(n).replace(/\s+/g, ' ')), k = name.toLowerCase(); if (!seen[k]) { seen[k] = true; out.push(name); } });
  if (out.length > MOST_PEOPLE) throw fail_('BAD_INPUT', 'A seat can have up to ' + MOST_PEOPLE + ' persons on duty.');
  return out;
}

function openSession_(seat, operator, b, device, action) {
  const t = now_();
  // A device ID that cannot prove itself is not trusted. It gets a new one.
  const known = !!device;
  const rec = device || { deviceId: Utilities.getUuid(), seat: seat.seat, firstSeen: t };
  Object.assign(rec, { failedTries: 0, lockUntil: '', lastSeen: t });
  if (rec._row) updateRow_('Devices', rec); else append_('Devices', [rec]);

  endSession_(seat.seat, known ? 'New sign-in' : 'Signed in on another device', true);
  const token = seat.seat + '.' + randomHex_();
  const s = { hash: sha256_(token), until: Date.now() + SESSION_HOURS * 3600000, operator: operator, deviceId: rec.deviceId, mode: D.MODES[seat.seat][0], startedAt: t };
  setJson_('SESSION_' + seat.seat, s);
  append_('Sessions', [{ sessionHash: s.hash, seat: seat.seat, operator: operator, deviceId: rec.deviceId, startedAt: t }]);
  startShift_(seat.seat, operator, t);
  seat.lastSignIn = t; seat.lastOperator = operator;
  updateRow_('Seats', seat);
  const me = { seat: seat.seat, username: seat.username, operator: operator, deviceId: rec.deviceId, mode: s.mode, mustChange: seat.mustChange };
  audit_(me, action, seat.seat, known ? 'Known device' : 'New device');
  const key = { id: rec.deviceId, key: deviceKey_(seat.seat, rec.deviceId) };
  return Object.assign({ session: { token: token, seat: seat.seat, username: seat.username, operator: operator, mode: s.mode, mustChange: seat.mustChange, until: s.until }, device: key, lists: signInLists_({ devices: [key].concat(Array.isArray(b.devices) ? b.devices : []) }) },
    seat.mustChange ? {} : afterSignIn_(me));
}
/** The device lock key opens the private data stored on this device. It is given only after a full sign-in, and is the same each time for this seat and device. */
function afterSignIn_(me) { return { deviceLock: hmac_(me.seat + '|' + me.deviceId, prop_('DEVICE_SECRET')), config: config_(me.seat) }; }

function endSession_(seat, reason, keepForWaiting) {
  const s = json_('SESSION_' + seat, null);
  if (!s) return;
  const row = findRow_('Sessions', 'sessionHash', s.hash);
  if (row) { row.endedAt = now_(); row.endReason = reason; updateRow_('Sessions', row); }
  // The older device may still send what it had waiting, for 7 days. It cannot read anything.
  const old = json_('OLD_SESSIONS_' + seat, []).filter(function (o) { return o.until > Date.now(); }).slice(-4);
  if (keepForWaiting && s.until > Date.now()) old.push({ hash: s.hash, operator: s.operator, deviceId: s.deviceId, mode: s.mode, endedAt: Date.now(), until: Date.now() + 7 * 86400000 });
  setJson_('OLD_SESSIONS_' + seat, keepForWaiting ? old : []);
  delProp_('SESSION_' + seat);
}
function startShift_(seat, operator, t) {
  const open = rows_('Shifts').filter(function (x) { return x.seat === seat && !x.endedAt; });
  if (open.length && open[open.length - 1].operator === operator) return;
  open.forEach(function (x) { x.endedAt = t; updateRow_('Shifts', x); });
  append_('Shifts', [{ seat: seat, operator: operator, startedAt: t }]);
}

/** Who is calling? Checked for every request. A session made up in the browser finds nothing here. */
function session_(b, action) {
  const token = String(b.token || ''), name = token.split('.')[0];
  const known = D.SEATS.indexOf(name) !== -1;
  let s = known ? json_('SESSION_' + name, null) : null, waiting = false;
  const hash = sha256_(token);
  if (!s || !same_(s.hash, hash)) {
    s = known && (action === 'save' || action === 'upload') ? json_('OLD_SESSIONS_' + name, []).filter(function (o) { return same_(o.hash, hash); })[0] : null;
    waiting = !!s;
  }
  if (!s || s.until < Date.now()) throw fail_('SIGN_IN_REQUIRED', 'Your sign-in has ended. Please sign in again. Entries that are waiting stay on this device.');
  const seat = seatNow_(name);
  if (!seat || seat.status !== 'Active') throw fail_('SIGN_IN_REQUIRED', 'This seat is disabled. Please contact Admin.');
  return { seat: name, username: seat.username, operator: s.operator, deviceId: s.deviceId, mode: s.mode, mustChange: seat.mustChange, until: s.until, onlyWaiting: waiting, endedAt: s.endedAt || 0 };
}
function changeSession_(seat, change) { const s = json_('SESSION_' + seat, null); setJson_('SESSION_' + seat, Object.assign(s, change)); }

function firstRun_(b) {
  const tries = tries_('setup');
  tries.check();
  const saved = json_('SETUP_CODE', null), old = seatRow_('admin');
  if (!saved || (old && old.pinHash)) throw fail_('NOT_ALLOWED', 'First-run setup is closed.');
  if (saved.until < Date.now()) throw fail_('NOT_ALLOWED', 'The setup code has run out. Run setupFreshEnvironment() again for a new one.');
  if (!same_(saved.hash, sha256_(text_(b.setupCode, 20).toUpperCase()))) { tries.wrong(); return reject_('BAD_INPUT', 'That setup code is not correct.'); }
  const operator = operator_(b.operator), seat = Object.assign(old || {}, { seat: 'admin', username: username_(b.username, 'admin'), status: 'Active', mustChange: false });
  setPin_(seat, b.pin);
  if (old) updateRow_('Seats', seat); else { append_('Seats', [seat]); seat._row = sheet_('Seats').getLastRow(); }
  delProp_('SETUP_CODE');
  tries.clear();
  return openSession_(seat, operator, b, null, 'FIRST_RUN_SETUP');
}

function signOut_(b, me) {
  audit_(me, 'SIGN_OUT', me.seat, b.reason === 'idle' ? 'Locked after no activity' : 'Signed out');
  endSession_(me.seat, b.reason === 'idle' ? 'Idle' : 'Signed out');
  return {};
}
function changePin_(b, me) {
  const seat = seatRow_(me.seat), tries = tries_(me.seat + '_' + me.deviceId);
  tries.check();
  if (!same_(hashPin_(seat.salt, String(b.oldPin || '')), seat.pinHash)) { tries.wrong(); return reject_('BAD_INPUT', 'The present PIN is not correct.'); }
  if (String(b.newPin) === String(b.oldPin)) throw fail_('BAD_INPUT', 'Choose a PIN that is different from the present one.');
  setPin_(seat, b.newPin);
  seat.mustChange = false;
  updateRow_('Seats', seat);
  tries.clear();
  audit_(me, 'PIN_CHANGED', me.seat, 'Own PIN changed');
  return afterSignIn_(me);
}
/** A new person takes over the same seat. The session and the waiting entries stay. */
function changeOperator_(b, me) {
  const operator = operator_(b.operator);
  changeSession_(me.seat, { operator: operator });
  startShift_(me.seat, operator, now_());
  const seat = seatRow_(me.seat);
  seat.lastOperator = operator; updateRow_('Seats', seat);
  audit_(Object.assign({}, me, { operator: operator }), 'OPERATOR_CHANGED', me.seat, 'From ' + me.operator + ' to ' + operator);
  return { operator: operator };
}
function changeMode_(b, me) {
  const modes = D.MODES[me.seat], mode = String(b.mode || '');
  if (modes.indexOf(mode) === -1) throw fail_('BAD_INPUT', 'Unknown working mode.');
  if (mode === 'Procurement' && purchaseOpen_()) throw fail_('NOT_ALLOWED', 'Buying is done in the Purchase Portal now. This mode has ended.');
  if (mode !== me.mode && me.mode !== modes[0]) {                 // leaving a restricted mode
    const seat = seatRow_(me.seat), tries = tries_(me.seat + '_' + me.deviceId);
    tries.check();
    if (!same_(hashPin_(seat.salt, String(b.pin || '')), seat.pinHash)) { tries.wrong(); audit_(me, 'MODE_REFUSED', me.seat, 'Wrong PIN'); return reject_('BAD_SIGN_IN', 'The PIN is not correct.'); }
    tries.clear();
  }
  changeSession_(me.seat, { mode: mode });
  audit_(me, 'MODE_CHANGED', me.seat, me.mode + ' to ' + mode);
  return { mode: mode };
}

// ---- Seats, for Admin only
function seatList_() {
  const rows = rows_('Seats');
  return { seats: D.SEATS.map(function (name) {
    const s = rows.filter(function (r) { return r.seat === name; })[0], live = json_('SESSION_' + name, null);
    if (!s) return { seat: name, username: '', status: 'Not created' };
    const locked = Object.keys(props_()).some(function (k) { return (k === 'LOCK_' + name || k.indexOf('LOCK_' + name + '_') === 0) && (json_(k, {}).until || 0) > Date.now(); });
    return { seat: name, username: s.username, status: s.status, mustChange: s.mustChange, lastSignIn: s.lastSignIn, lastOperator: s.lastOperator, people: Array.isArray(s.people) ? s.people : [], signedIn: !!(live && live.until > Date.now()), mode: live ? live.mode : '', locked: locked };
  }) };
}
function saveSeat_(b, me) {
  if (D.SEATS.indexOf(b.seat) === -1) throw fail_('NOT_ALLOWED', 'There are exactly 5 seats: admin, hr, gate, store and purchase. Another one cannot be added.');
  const old = seatRow_(b.seat);
  if (b.seat === 'admin' && b.pin) throw fail_('NOT_ALLOWED', 'Use Change my PIN for the Admin seat.');
  if (b.seat === 'admin' && b.status && b.status !== 'Active') throw fail_('NOT_ALLOWED', 'The Admin seat cannot be disabled.');
  if (!old && !b.pin) throw fail_('BAD_INPUT', 'Enter a first PIN for the new seat.');
  const seat = old || { seat: b.seat, status: 'Active', lastSignIn: '', lastOperator: '' }, what = [];
  if (!old || b.username !== undefined) { seat.username = username_(b.username, b.seat); what.push('username ' + seat.username); }
  if (b.status === 'Active' || b.status === 'Disabled') { if (seat.status !== b.status) what.push(b.status); seat.status = b.status; }
  if (Array.isArray(b.people)) { seat.people = people_(b.people); what.push('persons on duty: ' + (seat.people.join(', ') || 'nobody')); }
  if (b.pin) { setPin_(seat, b.pin); seat.mustChange = true; what.push('first PIN set'); clearLocks_(b.seat); }
  seat.updatedAt = now_();
  if (old) updateRow_('Seats', seat); else append_('Seats', [seat]);
  if (b.pin || seat.status === 'Disabled') endSession_(b.seat, seat.status === 'Disabled' ? 'Seat disabled' : 'PIN reset');
  audit_(me, old ? 'SEAT_CHANGED' : 'SEAT_CREATED', b.seat, what.join(', '));
  const store = !old && b.seat === 'purchase' ? json_('SESSION_store', null) : null;
  if (store && store.mode === 'Procurement') changeSession_('store', { mode: 'Storekeeper' });      // the Purchase Portal takes the buying over. Full access still needs the PIN
  return seatList_();
}
function clearLocks_(seat) { Object.keys(props_()).forEach(function (k) { if (k === 'LOCK_' + seat || k.indexOf('LOCK_' + seat + '_') === 0) delProp_(k); }); }
function unlockSeat_(b, me) {
  if (D.SEATS.indexOf(b.seat) === -1) throw fail_('BAD_INPUT', 'Unknown seat.');
  clearLocks_(b.seat);
  audit_(me, 'SEAT_UNLOCKED', b.seat, '');
  return seatList_();
}
function endSeat_(b, me) {
  if (D.SEATS.indexOf(b.seat) === -1 || b.seat === 'admin') throw fail_('BAD_INPUT', 'Choose the hr, gate, store or purchase seat.');
  endSession_(b.seat, 'Ended by Admin');
  audit_(me, 'SESSION_ENDED', b.seat, '');
  return seatList_();
}

function config_(seat) {
  const c = { environment: ENVIRONMENT, gateway: D.VERSION, idleMinutes: idleMinutes_(), offlineHours: OFFLINE_HOURS[seat], letterhead: LETTERHEAD, purchaseOpen: purchaseOpen_() };
  if (seat === 'admin' || seat === 'store') c.rentPercent = setting_('rentPercent');
  if (seat === 'store') c.baseline = baseline_();
  if (seat === 'admin') {
    const ids = json_('FOLDERS', {}), link = function (k) { return ids[k] ? 'https://drive.google.com/drive/folders/' + ids[k] : ''; };
    c.vaultLink = link('root'); c.vaults = {};
    D.DEPARTMENTS.forEach(function (d) { c.vaults[d] = link(d); });
  }
  return c;
}
