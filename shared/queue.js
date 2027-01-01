/* BALSONS v2027 records on the device: the local copy, the waiting list and the exchange with the gateway.
 * An entry leaves the waiting list only after the gateway has confirmed it, or when a person removes it on purpose. */
(function (root) {
  'use strict';
  const B = root.BALSONS, S = B.storage, X = B.session, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS;
  const BATCH = 25, EVERY = 30000;                                    // a change of another department is here within a minute
  let tables = {}, waiting = [], unreadable = 0, busy = null, next = null, again = false, receiving = 0, lastSync = 0, lastError = '', index = {};
  const changed = () => { index = {}; X.emit('records'); };
  const seat = () => X.me().seat;

  /** Reads the local copy into memory after the device is unlocked. */
  async function load() {
    tables = {}; waiting = []; unreadable = 0;
    const mine = seat();
    const range = IDBKeyRange.bound([mine], [mine, []]);
    const [recs, queue] = await Promise.all([S.tx('records', 'readonly', s => s.getAll(range)), S.tx('queue', 'readonly', s => s.getAll())]);
    let lost = 0;
    await Promise.all(recs.map(async r => { try { put(r.table, await S.unseal(r.box)); } catch (e) { if (e.name === 'OperationError') lost++; } }));
    if (lost) {      // this device got a new key: its old copies cannot be opened any more. They go, and the next exchange loads everything again. Without this the lists stay empty
      const was = await S.get('since:' + mine) || {};
      await S.tx('records', 'readwrite', s => { s.delete(range); });
      await S.set('since:' + mine, { since: {}, epochs: {}, openTools: was.openTools, purchaseOpen: was.purchaseOpen, hrList: was.hrList });
    }
    for (const q of queue.filter(x => x.seat === mine)) {
      try { waiting.push(Object.assign(await S.unseal(q.box), { n: q.n, code: q.code, kind: q.kind, at: q.at, state: q.state, error: q.error || '' })); } catch (e) { unreadable++; }
    }
    await tidy();
    const kept = await S.get('since:' + mine) || {};
    lastSync = kept.at || 0; B.records.openTools = kept.openTools || {}; B.records.purchaseOpen = kept.purchaseOpen === true; B.records.hrList = kept.hrList || '';
    changed();
  }
  /** Old finished records leave the device again, by the rule that a new device is loaded with. The server keeps them. Otherwise a gate phone would grow by 50,000 entries a year. */
  async function tidy() {
    const mine = seat(), open = ['Open', 'Partially Returned', 'Inside'], used = new Set(waiting.map(q => q.recordId)), go = [];
    const old = t => Array.from((tables[t] || new Map()).values()).filter(r => Date.parse(r.updatedAt) < X.now() - (D.TABLES[t].days + 7) * 86400000 && !open.includes(r.status) && !C.isWatched(t, r) && !used.has(r.recordId));
    const drop = (t, list) => list.forEach(r => { tables[t].delete(r.recordId); go.push([mine, t, r.recordId]); }), by = (t, n) => new Set(Array.from((tables[t] || new Map()).values(), r => r[n]));
    if (!Object.keys(tables).some(t => D.TABLES[t].days && old(t).length)) return;
    ['Challans', 'Visitors', 'Vehicles', 'Worker_Movements', 'Attendance', 'Contract_Muster'].forEach(t => drop(t, old(t)));
    const challans = by('Challans', 'ref'), decided = by('Gate_Acceptance', 'gateRef');
    drop('Challan_Items', old('Challan_Items').filter(r => !challans.has(r.ref)));
    ['Material_Inward', 'Material_Outward'].forEach(t => drop(t, old(t).filter(r => r.status === 'Cancelled' || (r.challan ? !challans.has(r.challan) : r.passId || decided.has(r.ref)))));
    const left = new Set([...by('Material_Inward', 'ref'), ...by('Material_Outward', 'ref')]);
    drop('Gate_Acceptance', old('Gate_Acceptance').filter(r => !left.has(r.gateRef)));
    await S.tx('records', 'readwrite', s => { go.forEach(k => s.delete(k)); });
  }
  function put(table, rec) { index = {}; (tables[table] = tables[table] || new Map()).set(rec.recordId, rec); }
  function clear() { tables = {}; waiting = []; watched.clear(); late.clear(); changed(); }

  /** Records as the person should see them: what the gateway confirmed, with the waiting changes on top, marked _waiting or _refused. */
  function list(table) {
    const out = new Map(Array.from(tables[table] || [], ([k, v]) => [k, Object.assign({}, v)]));
    waiting.filter(q => q.kind === 'save' && q.table === table).forEach(q => {
      const id = q.operation === 'create' ? q.code : q.recordId, r = Object.assign(out.get(id) || Object.assign({ recordId: id, version: 0, createdAt: q.at }, first(table)), q.data);
      if (q.operation === 'cancel') r.status = 'Cancelled';
      if (table === 'Tools' && typeof q.data.qty === 'number' && !q.data.gapId && !r.qtyConfirmedAt) r.qtyConfirmedAt = q.at;      // a stock that waits to be sent is entered too
      r[q.state === 'refused' ? '_refused' : '_waiting'] = true;
      out.set(id, r);
    });
    return Array.from(out.values());
  }
  /** The values that a new record starts with, for example the status Active. */
  const first = table => Object.fromEntries(D.TABLES[table].fields.filter(c => c.start !== undefined).map(c => [c.name, c.start]));
  /** One record by the value of one field. A table is indexed once until something changes, because lists look up a name for every row. */
  function find(table, name, value) {
    const k = table + '.' + name;
    if (!index[k]) { index[k] = new Map(); list(table).forEach(r => { const had = index[k].get(r[name]); if (!had || (had.status === 'Cancelled' && r.status !== 'Cancelled')) index[k].set(r[name], r); }); }
    const r = index[k].get(value);
    return r ? Object.assign({}, r) : null;
  }

  /** Entries that a new record of this device must reach the gateway before, for example the worker before the medical record. */
  const parents = q => q.kind !== 'save' ? (/^@/.test((q.info || {}).reference || '') ? [q.info.reference.slice(1)] : []) : Object.entries(q.data || {}).filter(([k, v]) => typeof v === 'string' && v[0] === '@' && (D.field(q.table, k) || {}).link).map(e => e[1].slice(1));

  // ---- Adding entries
  const payload = q => { const p = Object.assign({}, q); ['n', 'code', 'kind', 'at', 'state', 'error'].forEach(k => delete p[k]); return p; };
  async function row(q) { return Object.assign({ seat: seat(), code: q.code, kind: q.kind, at: q.at, state: q.state, error: q.error || '', box: await S.seal(payload(q)) }, q.n ? { n: q.n } : {}); }
  /** What the operator is still waiting for: the codes of the entries, and what to do when the last one is settled. */
  const watched = new Set(), late = new Set();
  const isDone = code => { const q = waiting.find(x => x.code === code); return !q || q.state !== 'waiting'; };
  const look = () => watched.forEach(w => { if (w.codes.every(isDone)) { watched.delete(w); w.done(); } });
  /** Settled as soon as these entries have their answer. Files, log events and other entries that follow do not hold the operator up. */
  const settledAll = list => new Promise(done => { watched.add({ codes: list.map(q => q.code), done: done }); look(); });
  /**
   * Keeps the entries on the device, all or none, and then sends them.
   * most: after this time (ms) the answer is "waiting" with sending: true. The entry is safe, it goes on being sent, and a refusal is then reported by the event "refused".
   */
  async function add(list, most) {
    const at = new Date(X.now()).toISOString();
    list.forEach(q => Object.assign(q, { at: at, state: 'waiting', operator: X.me().operator, hr: B.records.hrList || '' }));      // hr: the list of worker numbers that the person chose from, see freshHr_ in the gateway
    const rows = await Promise.all(list.map(row)), keys = [];
    await S.tx('queue', 'readwrite', s => { rows.forEach((r, i) => { s.add(r).onsuccess = e => { keys[i] = e.target.result; }; }); });
    list.forEach((q, i) => { q.n = keys[i]; waiting.push(q); });
    changed();
    let timer, tooSlow = false;
    const ways = [send(), settledAll(list)];
    if (most) ways.push(new Promise(r => { timer = setTimeout(() => { tooSlow = true; r(); }, most); }));
    await Promise.race(ways); clearTimeout(timer);
    return list.map(q => {
      const still = waiting.find(x => x.code === q.code);
      if (still && still.state === 'waiting' && tooSlow) late.add(q.code);
      return still ? { state: still.state, code: q.code, error: still.error || lastError, sending: still.state === 'waiting' && tooSlow && X.connected() && !lastError, key: q.table ? (q.data || {})[D.TABLES[q.table].key] || '' : '' } : Object.assign({ code: q.code }, results.get(q.code) || { state: 'saved' });
    });
  }
  const results = new Map();                                           // answers of this visit, for the screen that is waiting for one

  /**
   * Saves one change. operation: create, update or cancel. The answer's state is saved, waiting, refused or clash.
   * Only "saved" means that the gateway has it.
   */
  const save = async (table, operation, data, more) => (await saveAll([[table, operation, data, more]]))[0];
  /** Several entries that belong together, for example a challan and its items. list: [table, operation, data, more] for each. */
  async function saveAll(list, most) { return add(list.map(x => entry(...x)), most); }
  function entry(table, operation, data, more) {
    more = more || {};
    const now = operation === 'create' ? {} : B.records.list(table).find(r => r.recordId === more.recordId);
    if (!now) throw X.fail('NOT_FOUND', 'That record is not on this device.');
    const clean = {};
    Object.keys(data || {}).forEach(k => { const c = D.field(table, k); if (!c) throw new Error('This entry cannot be saved. Please tell Admin. (' + k + ')'); clean[k] = C.clean(c, data[k]); });
    if (operation !== 'cancel') {
      const full = {};
      D.TABLES[table].fields.forEach(c => { full[c.name] = clean[c.name] !== undefined && clean[c.name] !== '' ? clean[c.name] : now[c.name] !== undefined && clean[c.name] === undefined ? now[c.name] : c.start !== undefined && operation === 'create' ? c.start : ''; });
      const bad = C.validate(table, full, operation === 'create' ? undefined : Object.keys(clean));
      if (Object.keys(bad).length) throw X.fail('BAD_INPUT', Object.values(bad)[0], { fields: bad });
    } else if (String(more.reason || '').trim().length < 3) throw X.fail('BAD_INPUT', 'Give a reason for cancelling this record.');
    return { kind: 'save', code: more.code || X.uid(), table: table, operation: operation, recordId: more.recordId || '', base: now.version || 0, data: clean, reason: more.reason || '' };
  }
  /** file: a data URL. info: folder, title, reference, category, expiry, note, or kind "signOff" with signer, signerRole and summary. A reference can be '@' and the code of a loan made just before. */
  async function upload(file, info, code) { return (await add([{ kind: 'upload', code: code || X.uid(), file: file, info: Object.assign(home ? { department: home } : {}, info) }]))[0]; }
  /** The department of the page that is open. Admin works on the pages of all departments, and a file belongs into the vault of the page. */
  let home = '';
  function place(portal) { home = Object.prototype.hasOwnProperty.call(D.VAULTS, portal) ? portal : ''; }

  // ---- Sending, in order. One tab sends at a time.
  function send() {
    if (busy) { again = true; return busy; }
    busy = (async () => {
      do { again = false; await (navigator.locks ? navigator.locks.request(S.NAME + '-send-' + seat(), sendAll) : sendAll()); } while (again);
    })().finally(() => { busy = null; changed(); });
    return busy;
  }
  async function sendAll() {
    lastError = '';
    if (!X.me()) return;
    try {
      if (!X.connected()) throw X.fail('SIGN_IN_REQUIRED', X.me().offline ? 'Opened without internet. Enter your PIN when the connection is back.' : 'Enter your PIN to connect again.');
      for (;;) {
        // A change waits while an earlier change of the same record was refused.
        const stuck = new Set(waiting.filter(q => q.state === 'refused' && q.kind === 'save').map(q => q.operation === 'create' ? q.code : q.recordId));
        for (let n = -1; n !== stuck.size;) { n = stuck.size; waiting.forEach(q => { if (parents(q).some(c => stuck.has(c))) stuck.add(q.operation === 'create' || q.kind !== 'save' ? q.code : q.recordId); }); }
        const ready = waiting.filter(q => q.state === 'waiting' && !stuck.has(q.recordId) && !stuck.has(q.code));
        if (!ready.length) break;
        if (ready[0].kind === 'upload') await sendFile(ready[0]);
        else { const next = ready.findIndex(q => q.kind !== 'save'); await sendEntries(ready.slice(0, Math.min(BATCH, next === -1 ? BATCH : next))); }
      }
      if (!next) await X.sendEvents();                                // an exchange brings the news first: nobody waits for the log
    } catch (e) {
      if (!X.me()) return;                                            // locked while sending. The entries are still stored.
      lastError = X.say(e);
      if (!e.code) throw e;
    }
  }
  async function sendEntries(part) {
    const r = await X.call('save', { entries: part.map(q => ({ code: q.code, table: q.table, operation: q.operation, recordId: q.recordId, base: q.base, data: q.data, reason: q.reason, at: q.at, operator: q.operator, hr: q.hr })) });
    let retry = r.results.length ? '' : 'There was no answer about these entries. They are sent again.';      // it may answer about the first ones only: the rest goes out in the next request
    for (const a of r.results) {
      const q = part.find(x => x.code === a.code);
      if (!q) continue;
      if (a.state === 'saved' || a.state === 'already' || a.state === 'clash') await settled(q, a);
      else if (a.state === 'refused') await refused(q, X.plain(a.error));
      else retry = X.plain(a.error);
    }
    if (retry) throw X.fail('BUSY', retry);
  }
  async function sendFile(q) {
    try {
      const r = await X.call('upload', Object.assign({}, q.info, { code: q.code, at: q.at, operator: q.operator, hr: q.hr, file: q.file }), 180000);
      await settled(Object.assign(q, { table: q.info.kind === 'signOff' ? 'Sign_Offs' : 'Vault_Documents' }), r);
    } catch (e) {
      if (['BAD_INPUT', 'NOT_ALLOWED'].includes(e.code)) await refused(q, X.say(e)); else throw e;
    }
  }
  async function settled(q, a) {
    const id = a.recordId || (a.record && a.record.recordId), box = a.record ? await S.seal(a.record) : null;
    // Later waiting changes of this record now build on the version that was just confirmed.
    const follow = a.state === 'clash' ? [] : waiting.filter(x => x.kind === 'save' && x.recordId && x.recordId === id && x.code !== q.code);
    follow.forEach(x => { x.base = a.version; });
    // Other records that the gateway changed because of this entry, for example the stock after an issue.
    const also = await Promise.all((a.also || []).map(async o => {
      waiting.filter(x => x.kind === 'save' && x.recordId === o.recordId && x.base === o.from && x.code !== q.code).forEach(x => { x.base = o.record.version; if (!follow.includes(x)) follow.push(x); });
      return [o.table, o.record, await S.seal(o.record)];
    }));
    const rows = await Promise.all(follow.map(row)), mine = seat();
    await S.tx(['records', 'queue'], 'readwrite', (recs, queue) => {
      if (box) recs.put({ table: q.table, box: box }, [mine, q.table, id]);
      also.forEach(([t, r, b]) => recs.put({ table: t, box: b }, [mine, t, r.recordId]));
      rows.forEach(x => queue.put(x));
      queue.delete(q.n);
    });
    if (a.record) put(q.table, a.record);
    also.forEach(([t, r]) => put(t, r));
    waiting = waiting.filter(x => x.code !== q.code);
    results.set(q.code, { state: a.state === 'already' ? 'saved' : a.state, key: a.key, record: a.record });
    late.delete(q.code); look();
    if (a.state === 'clash') X.emit('clash', a);
    changed();
  }
  async function refused(q, error) {
    Object.assign(q, { state: 'refused', error: error }); index = {};
    const r = await row(q);
    await S.tx('queue', 'readwrite', s => { s.put(r); });
    look(); if (late.delete(q.code)) X.emit('refused', q);
    changed();
  }
  async function tryAgain(code) {
    const q = waiting.find(x => x.code === code);
    Object.assign(q, { state: 'waiting', error: '' }); index = {};
    const r = await row(q);
    await S.tx('queue', 'readwrite', s => { s.put(r); });
    await send();
  }
  /** Only a person can remove an entry that was never sent. It is written to the audit log. quiet: the form that made the entry is still open and shows why it was refused. */
  async function remove(code, quiet) {
    const q = waiting.find(x => x.code === code);
    if (!q) return;
    if (!quiet) await X.note({ action: 'WAITING_ENTRY_REMOVED', record: q.table || 'file', detail: (q.operation || 'upload') + ' made at ' + q.at + (q.error ? ', refused: ' + q.error : '') });
    await S.tx('queue', 'readwrite', s => { s.delete(q.n); });
    waiting = waiting.filter(x => x.code !== code);
    for (const x of waiting.filter(x => parents(x).includes(code) || (q.operation === 'create' && x.kind === 'save' && x.recordId === code))) await remove(x.code, quiet);
    changed();
  }

  // ---- Receiving
  /** Keeps records that came with another answer of the gateway, for example the lines of a submitted pay run. An older copy never replaces a newer one. */
  async function take(rows) {
    if (!X.me()) return;
    const mine = seat(), fresh = (rows || []).filter(([t, r]) => { const h = tables[t] && tables[t].get(r.recordId); return !h || (h.version || 0) <= (r.version || 0); }), boxes = await Promise.all(fresh.map(async ([t, r]) => [t, r.recordId, await S.seal(r)]));
    await S.tx('records', 'readwrite', s => { boxes.forEach(([t, id, box]) => s.put({ table: t, box: box }, [mine, t, id])); });
    fresh.forEach(([t, r]) => put(t, r));
    changed();
  }
  async function receive() {
    if (!X.connected()) return;
    const mine = seat(), kept = await S.get('since:' + mine) || { since: {}, epochs: {} };
    let r;
    do {
      const full = D.DATABASES.filter(d => !(kept.since[d] > 0) || (kept.full || []).includes(d));      // loaded from the start, also when that takes several calls
      r = await X.call('changes', { since: kept.since, epochs: kept.epochs, full: full, toolsRev: kept.toolsRev, waiting: waiting.length, page: root.BALSONS_CONFIG.version });
      if (!X.me() || seat() !== mine) return;
      const boxes = await Promise.all(r.rows.map(async ([t, rec]) => [t, rec.recordId, await S.seal(rec)]));
      const old = Object.keys(D.TABLES).filter(t => r.reset.includes(D.TABLES[t].db));
      kept.full = r.more ? full.concat(r.reset) : [];
      kept.since = r.since; kept.epochs = r.epochs; kept.at = X.now();
      if (r.openTools) { kept.openTools = r.openTools; kept.toolsRev = r.toolsRev; }
      kept.purchaseOpen = r.purchaseOpen === true; if (!r.more) kept.hrList = r.hrList || '';      // only when the whole list is here
      await S.tx(['records', 'kv'], 'readwrite', (recs, kv) => {
        old.forEach(t => recs.delete(IDBKeyRange.bound([mine, t], [mine, t, []])));
        boxes.forEach(([t, id, box]) => recs.put({ table: t, box: box }, [mine, t, id]));
        kv.put(kept, 'since:' + mine);
      });
      old.forEach(t => { delete tables[t]; }); index = {};
      r.rows.forEach(([t, rec]) => put(t, rec));
    } while (r.more);
    lastSync = kept.at;
    B.records.clashCount = r.clashes; B.records.openTools = kept.openTools || {}; B.records.purchaseOpen = kept.purchaseOpen === true; B.records.hrList = kept.hrList || '';
    X.setIdle(r.idleMinutes);
    changed();
  }
  /** Send first, then receive. Returns true when both were confirmed. Calls that come while the sending still goes on share one receiving: after a long wait they would all ask the server at the same moment. */
  function sync() {
    if (next) { if (busy) again = true; return next; }
    const mine = next = (async () => {
      try { await send(); } finally { next = null; }
      if (lastError) return false;
      receiving++;
      try { await receive(); await X.sendEvents(); return true; } catch (e) { lastError = X.say(e); if (!e.code) throw e; return false; } finally { receiving--; changed(); }
    })();
    return mine;
  }
  /** Loads every record again from the gateway. What is still waiting to be sent stays. */
  async function reload() {
    if (!X.connected()) throw X.fail('OFFLINE', 'There is no connection. Nothing was changed on this device.');
    const mine = seat(), kept = await S.get('since:' + mine) || {}, old = tables;
    await S.set('since:' + mine, { since: {}, epochs: {}, at: kept.at, hrList: kept.hrList });
    tables = {}; index = {};
    if (await sync()) {                                               // a copy of a record that the gateway no longer sends is removed
      const keep = new Set(Object.entries(tables).flatMap(([t, m]) => Array.from(m.keys(), k => t + ' ' + k)));
      await S.tx('records', 'readwrite', s => { Object.entries(old).forEach(([t, m]) => m.forEach((v, k) => { if (!keep.has(t + ' ' + k)) s.delete([mine, t, k]); })); });
      return true;
    }
    Object.entries(old).forEach(([t, m]) => m.forEach((v, k) => { if (!(tables[t] && tables[t].has(k))) put(t, v); }));
    changed();
    return false;
  }
  function watch() {
    root.addEventListener('online', () => { if (X.me()) sync(); });
    // A first load can take longer than one turn of the clock. While it runs, the clock does not start a second one beside it.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && X.me() && !receiving) sync(); });
    setInterval(() => { if (!receiving && X.me() && X.connected() && navigator.onLine !== false && (!document.hidden || waiting.length)) sync(); }, EVERY);
  }
  function status() {
    const w = waiting.filter(q => q.state === 'waiting'), oldest = waiting.length ? Date.parse(waiting[0].at) : 0;
    return { waiting: w.length, refused: waiting.length - w.length, unreadable: unreadable, tooLong: !!oldest && X.now() - oldest > 86400000, lastSync: lastSync, error: lastError, busy: !!busy };
  }
  /** For the rescue file: everything that has not reached the gateway. */
  const unsent = () => waiting.map(q => Object.assign({}, q));

  // ---- Reserved numbers, so that a document printed offline already has its final number
  // The numbers began again at 1 on 1 January 2027. What a device had reserved before stands in the third pile. It is never used again and is thrown away.
  const piles = series => ['numbers-2027:' + seat() + ':' + series, 'numbers-old:' + seat(), 'numbers:' + seat() + ':' + series];      // the names are read first: the portal may be locked before the numbers are there
  /** What a number of this kind starts with today. The financial year changes on 1 April, India time. */
  const starts = series => D.SERIES[series].text.replace('{FY}', C.financialYear(new Date(X.now() + 19800000).toISOString().slice(0, 10)));
  const inOrder = list => Array.from(new Set(list)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  /** Changes the pile in one step, so that two tabs never take the same number. Numbers of a past year are put aside. change(list) may take from the list or add to it. */
  const inPile = (series, change, [pile, old, before] = piles(series)) => S.tx('kv', 'readwrite', s => new Promise((ok, no) => {
    s.delete(before);
    const a = s.get(pile), b = s.get(old);
    b.onsuccess = () => { try { const all = a.result || [], good = all.filter(n => n.startsWith(starts(series))), past = all.filter(n => !good.includes(n)), out = change(good); s.put(good, pile); if (past.length) s.put((b.result || []).concat(past), old); ok(out); } catch (e) { no(e); } };
  }));
  const takeNumber = series => inPile(series, l => l.shift() || '');
  /** A number whose entry was not accepted is used for the next one. */
  const giveBack = (series, n) => inPile(series, l => { if (n.startsWith(starts(series))) l.splice(0, l.length, ...inOrder(l.concat(n))); });
  const numbersLeft = series => inPile(series, l => l.slice());
  /** Keeps at least so many numbers on this device, and tells the gateway about those of a past year that were never used. */
  async function topUp(series, least) {
    const mine = piles(series), have = await numbersLeft(series), past = await S.get(mine[1]) || [];
    if (!X.connected()) return have.length;
    if (past.length) { await X.call('returnNumbers', { numbers: past.slice(0, 100) }); await S.set(mine[1], past.slice(100)); }
    if (have.length >= least) return have.length;
    const r = await X.call('reserveNumbers', { series: series, count: Math.max(least, 20) });
    return inPile(series, l => { l.push(...r.numbers); return l.length; }, mine);
  }
  /** Hands back every unused number of these kinds, for example before the device is given away. */
  async function returnNumbers(list) {
    if (!X.connected()) throw X.fail('OFFLINE', 'There is no connection. The numbers stay on this device.');
    let n = 0;
    for (const series of list) { const have = await numbersLeft(series); for (let i = 0; i < have.length; i += 100) n += (await X.call('returnNumbers', { numbers: have.slice(i, i + 100) })).noted; await inPile(series, l => { l.length = 0; }); }
    return n;
  }

  B.records = { load: load, clear: clear, list: list, find: find, save: save, saveAll: saveAll, upload: upload, place: place, send: send, take: take, sync: sync, reload: reload, watch: watch, status: status, unsent: unsent, tryAgain: tryAgain, remove: remove, topUp: topUp, takeNumber: takeNumber, giveBack: giveBack, numbersLeft: numbersLeft, returnNumbers: returnNumbers, clashCount: 0, openTools: {}, purchaseOpen: false };
})(self);
