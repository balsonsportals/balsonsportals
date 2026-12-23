/* BALSONS v2027 records on the device: the local copy, the waiting list and the exchange with the gateway.
 * An entry leaves the waiting list only after the gateway has confirmed it, or when a person removes it on purpose. */
(function (root) {
  'use strict';
  const B = root.BALSONS, S = B.storage, X = B.session, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS;
  const BATCH = 25;
  let tables = {}, waiting = [], unreadable = 0, busy = null, again = false, lastSync = 0, lastError = '';
  const changed = () => X.emit('records');
  const seat = () => X.me().seat;

  /** Reads the local copy into memory after the device is unlocked. */
  async function load() {
    tables = {}; waiting = []; unreadable = 0;
    const mine = seat();
    const range = IDBKeyRange.bound([mine], [mine, []]);
    const [recs, queue] = await Promise.all([S.tx('records', 'readonly', s => s.getAll(range)), S.tx('queue', 'readonly', s => s.getAll())]);
    await Promise.all(recs.map(async r => { try { put(r.table, await S.unseal(r.box)); } catch (e) { /* it is loaded again from the gateway */ } }));
    for (const q of queue.filter(x => x.seat === mine)) {
      try { waiting.push(Object.assign(await S.unseal(q.box), { n: q.n, code: q.code, kind: q.kind, at: q.at, state: q.state, error: q.error || '' })); } catch (e) { unreadable++; }
    }
    lastSync = (await S.get('since:' + mine) || {}).at || 0;
    changed();
  }
  function put(table, rec) { (tables[table] = tables[table] || new Map()).set(rec.recordId, rec); }
  function clear() { tables = {}; waiting = []; changed(); }

  /** Records as the person should see them: what the gateway confirmed, with the waiting changes on top, marked _waiting or _refused. */
  function list(table) {
    const out = new Map(Array.from(tables[table] || [], ([k, v]) => [k, Object.assign({}, v)]));
    waiting.filter(q => q.kind === 'save' && q.table === table).forEach(q => {
      const id = q.operation === 'create' ? q.code : q.recordId, r = Object.assign(out.get(id) || { recordId: id, version: 0 }, q.data);
      if (q.operation === 'cancel') r.status = 'Cancelled';
      r[q.state === 'refused' ? '_refused' : '_waiting'] = true;
      out.set(id, r);
    });
    return Array.from(out.values());
  }
  const find = (table, name, value) => list(table).find(r => r[name] === value) || null;

  // ---- Adding entries
  const payload = q => { const p = Object.assign({}, q); ['n', 'code', 'kind', 'at', 'state', 'error'].forEach(k => delete p[k]); return p; };
  async function row(q) { return Object.assign({ seat: seat(), code: q.code, kind: q.kind, at: q.at, state: q.state, error: q.error || '', box: await S.seal(payload(q)) }, q.n ? { n: q.n } : {}); }
  async function add(q) {
    Object.assign(q, { at: new Date(X.now()).toISOString(), state: 'waiting', operator: X.me().operator });
    const r = await row(q);
    q.n = await S.tx('queue', 'readwrite', s => s.add(r));
    waiting.push(q);
    changed();
    await send();
    const still = waiting.find(x => x.code === q.code);
    if (still) return { state: still.state, code: q.code, error: still.error || lastError };
    return Object.assign({ code: q.code }, results.get(q.code) || { state: 'saved' });
  }
  const results = new Map();                                           // answers of this visit, for the screen that is waiting for one

  /**
   * Saves one change. operation: create, update or cancel. The answer's state is saved, waiting, refused or clash.
   * Only "saved" means that the gateway has it.
   */
  async function save(table, operation, data, more) {
    more = more || {};
    const now = operation === 'create' ? {} : list(table).find(r => r.recordId === more.recordId);
    if (!now) throw X.fail('NOT_FOUND', 'That record is not on this device.');
    const clean = {};
    Object.keys(data || {}).forEach(k => { const c = D.field(table, k); if (!c) throw new Error('The field ' + k + ' is not in the dictionary.'); clean[k] = C.clean(c, data[k]); });
    if (operation !== 'cancel') {
      const full = {};
      D.TABLES[table].fields.forEach(c => { full[c.name] = clean[c.name] !== undefined && clean[c.name] !== '' ? clean[c.name] : now[c.name] !== undefined && clean[c.name] === undefined ? now[c.name] : c.start !== undefined && operation === 'create' ? c.start : ''; });
      const bad = C.validate(table, full, operation === 'create' ? undefined : Object.keys(clean));
      if (Object.keys(bad).length) throw X.fail('BAD_INPUT', Object.values(bad)[0], { fields: bad });
    } else if (String(more.reason || '').trim().length < 3) throw X.fail('BAD_INPUT', 'Give a reason for cancelling this record.');
    return add({ kind: 'save', code: X.uid(), table: table, operation: operation, recordId: more.recordId || '', base: now.version || 0, data: clean, reason: more.reason || '' });
  }
  /** file: a data URL. info: folder, title, reference, category, expiry, note, or kind "signOff" with signer, signerRole and summary. */
  function upload(file, info) { return add({ kind: 'upload', code: X.uid(), file: file, info: info }); }

  // ---- Sending, in order. One tab sends at a time.
  function send() {
    if (busy) { again = true; return busy; }
    busy = (async () => {
      do { again = false; await (navigator.locks ? navigator.locks.request(S.NAME + '-send', sendAll) : sendAll()); } while (again);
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
        const ready = waiting.filter(q => q.state === 'waiting' && !(q.kind === 'save' && stuck.has(q.recordId)));
        if (!ready.length) break;
        if (ready[0].kind === 'upload') await sendFile(ready[0]);
        else { const next = ready.findIndex(q => q.kind !== 'save'); await sendEntries(ready.slice(0, Math.min(BATCH, next === -1 ? BATCH : next))); }
      }
      await X.sendEvents();
    } catch (e) {
      if (!X.me()) return;                                            // locked while sending. The entries are still stored.
      lastError = e.message;
      if (!e.code) throw e;
    }
  }
  async function sendEntries(part) {
    const r = await X.call('save', { entries: part.map(q => ({ code: q.code, table: q.table, operation: q.operation, recordId: q.recordId, base: q.base, data: q.data, reason: q.reason, at: q.at, operator: q.operator })) });
    let retry = '';
    for (const a of r.results) {
      const q = part.find(x => x.code === a.code);
      if (!q) continue;
      if (a.state === 'saved' || a.state === 'already' || a.state === 'clash') await settled(q, a);
      else if (a.state === 'refused') await refused(q, a.error);
      else retry = a.error;
    }
    if (retry) throw X.fail('BUSY', retry);
  }
  async function sendFile(q) {
    try {
      const r = await X.call('upload', Object.assign({}, q.info, { code: q.code, at: q.at, operator: q.operator, file: q.file }), 180000);
      await settled(Object.assign(q, { table: q.info.kind === 'signOff' ? 'Sign_Offs' : 'Vault_Documents' }), r);
    } catch (e) {
      if (['BAD_INPUT', 'NOT_ALLOWED'].includes(e.code)) await refused(q, e.message); else throw e;
    }
  }
  async function settled(q, a) {
    const id = a.recordId || (a.record && a.record.recordId), box = a.record ? await S.seal(a.record) : null;
    // Later waiting changes of this record now build on the version that was just confirmed.
    const follow = a.state === 'clash' ? [] : waiting.filter(x => x.kind === 'save' && x.recordId && x.recordId === id && x.code !== q.code);
    follow.forEach(x => { x.base = a.version; });
    const rows = await Promise.all(follow.map(row)), mine = seat();
    await S.tx(['records', 'queue'], 'readwrite', (recs, queue) => {
      if (box) recs.put({ table: q.table, box: box }, [mine, q.table, id]);
      rows.forEach(x => queue.put(x));
      queue.delete(q.n);
    });
    if (a.record) put(q.table, a.record);
    waiting = waiting.filter(x => x.code !== q.code);
    results.set(q.code, { state: a.state === 'already' ? 'saved' : a.state, key: a.key, record: a.record });
    if (a.state === 'clash') X.emit('clash', a);
    changed();
  }
  async function refused(q, error) {
    Object.assign(q, { state: 'refused', error: error });
    const r = await row(q);
    await S.tx('queue', 'readwrite', s => { s.put(r); });
    changed();
  }
  async function tryAgain(code) {
    const q = waiting.find(x => x.code === code);
    Object.assign(q, { state: 'waiting', error: '' });
    const r = await row(q);
    await S.tx('queue', 'readwrite', s => { s.put(r); });
    await send();
  }
  /** Only a person can remove an entry that was never sent. It is written to the audit log. */
  async function remove(code) {
    const q = waiting.find(x => x.code === code);
    await X.note({ action: 'WAITING_ENTRY_REMOVED', record: q.table || 'file', detail: (q.operation || 'upload') + ' made at ' + q.at + (q.error ? ', refused: ' + q.error : '') });
    await S.tx('queue', 'readwrite', s => { s.delete(q.n); });
    waiting = waiting.filter(x => x.code !== code);
    changed();
  }

  // ---- Receiving
  async function receive() {
    if (!X.connected()) return;
    const mine = seat(), kept = await S.get('since:' + mine) || { since: {}, epochs: {} };
    let r;
    do {
      r = await X.call('changes', { since: kept.since, epochs: kept.epochs });
      if (!X.me() || seat() !== mine) return;
      const boxes = await Promise.all(r.rows.map(async ([t, rec]) => [t, rec.recordId, await S.seal(rec)]));
      const old = Object.keys(D.TABLES).filter(t => r.reset.includes(D.TABLES[t].db));
      kept.since = r.since; kept.epochs = r.epochs; kept.at = X.now();
      await S.tx(['records', 'kv'], 'readwrite', (recs, kv) => {
        old.forEach(t => recs.delete(IDBKeyRange.bound([mine, t], [mine, t, []])));
        boxes.forEach(([t, id, box]) => recs.put({ table: t, box: box }, [mine, t, id]));
        kv.put(kept, 'since:' + mine);
      });
      old.forEach(t => { delete tables[t]; });
      r.rows.forEach(([t, rec]) => put(t, rec));
    } while (r.more);
    lastSync = kept.at;
    B.records.clashCount = r.clashes;
    changed();
  }
  /** Send first, then receive. Returns true when both were confirmed. */
  async function sync() {
    await send();
    if (lastError) return false;
    try { await receive(); return true; } catch (e) { lastError = e.message; if (!e.code) throw e; return false; } finally { changed(); }
  }
  function watch() {
    root.addEventListener('online', () => { if (X.me()) sync(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && X.me()) sync(); });
    setInterval(() => { if (X.me() && X.connected() && navigator.onLine !== false && (!document.hidden || waiting.length)) sync(); }, 45000);
  }
  function status() {
    const w = waiting.filter(q => q.state === 'waiting'), oldest = waiting.length ? Date.parse(waiting[0].at) : 0;
    return { waiting: w.length, refused: waiting.length - w.length, unreadable: unreadable, tooLong: !!oldest && X.now() - oldest > 86400000, lastSync: lastSync, error: lastError, busy: !!busy };
  }
  /** For the rescue file: everything that has not reached the gateway. */
  const unsent = () => waiting.map(q => Object.assign({}, q));

  // ---- Reserved numbers, so that a document printed offline already has its final number
  async function topUp(series, least) {
    const key = 'numbers:' + seat() + ':' + series, have = await S.get(key) || [];
    if (have.length < least && X.connected()) { const r = await X.call('reserveNumbers', { series: series, count: Math.max(least, 20) }); have.push(...r.numbers); await S.set(key, have); }
    return have.length;
  }
  async function takeNumber(series) {
    const key = 'numbers:' + seat() + ':' + series;
    return S.tx('kv', 'readwrite', s => new Promise(ok => { s.get(key).onsuccess = ev => { const l = ev.target.result || [], n = l.shift() || ''; s.put(l, key); ok(n); }; }));
  }

  B.records = { load: load, clear: clear, list: list, find: find, save: save, upload: upload, send: send, sync: sync, watch: watch, status: status, unsent: unsent, tryAgain: tryAgain, remove: remove, topUp: topUp, takeNumber: takeNumber, clashCount: 0 };
})(self);
