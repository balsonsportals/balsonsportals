/* BALSONS v2027 storage on the device. Everything that describes a person or a record is encrypted (AES-GCM).
 * The key comes from the gateway after a full sign-in. It is never stored in the clear; for offline use it is locked with the PIN. */
(function (root) {
  'use strict';
  const B = root.BALSONS = root.BALSONS || {};
  const cfg = root.BALSONS_CONFIG;
  const NAME = 'balsons-v2027-' + cfg.environment.toLowerCase();      // TEST and LIVE never share data on a device
  const enc = new TextEncoder(), dec = new TextDecoder();
  let opening = null, lockKey = null;

  function open() {
    return opening || (opening = new Promise((ok, no) => {
      const r = indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('kv');
        r.result.createObjectStore('records');                         // key: [seat, table, recordId]
        r.result.createObjectStore('queue', { keyPath: 'n', autoIncrement: true });
      };
      r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
      r.onerror = () => { opening = null; no(new Error('This browser does not allow the portal to keep data. Leave private browsing, or free some space.')); };
    }));
  }
  /** Runs fn with the object stores. The promise resolves only when the browser has finished writing. */
  async function tx(stores, mode, fn) {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction(stores, mode, { durability: 'strict' });
      let out;
      t.oncomplete = () => ok(out && out instanceof IDBRequest ? out.result : out);
      t.onabort = t.onerror = () => no(t.error && t.error.name === 'QuotaExceededError' ? new Error('This device has no free space. The entry was NOT kept. Free some space and save again.') : t.error || new Error('The entry was not kept on this device.'));
      out = fn(...[].concat(stores).map(s => t.objectStore(s)));
    });
  }
  const get = k => tx('kv', 'readonly', s => s.get(k));
  const set = (k, v) => tx('kv', 'readwrite', s => { s.put(v, k); });
  const del = k => tx('kv', 'readwrite', s => { s.delete(k); });

  const toBytes = hex => Uint8Array.from(hex.match(/../g), h => parseInt(h, 16));
  async function unlock(hexKey) { lockKey = await crypto.subtle.importKey('raw', toBytes(hexKey), 'AES-GCM', false, ['encrypt', 'decrypt']); }
  function lock() { lockKey = null; }
  async function seal(value, key) {
    if (!(key || lockKey)) throw new Error('The device is locked.');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return { iv: iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key || lockKey, enc.encode(JSON.stringify(value))) };
  }
  async function unseal(box, key) {
    if (!(key || lockKey)) throw new Error('The device is locked.');
    return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, key || lockKey, box.data)));
  }
  async function pinKey(pin, salt) {
    const k = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: 600000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function space() {
    if (!navigator.storage || !navigator.storage.estimate) return { used: 0, limit: 0, nearlyFull: false };
    const e = await navigator.storage.estimate();
    return { used: e.usage || 0, limit: e.quota || 0, nearlyFull: !!e.quota && (e.usage / e.quota > 0.8 || e.quota - e.usage < 20e6) };
  }
  /** Asks the browser not to clear the data by itself when the device runs low on space. */
  async function keep() { try { return !!(navigator.storage && navigator.storage.persist && await navigator.storage.persist()); } catch (e) { return false; } }

  B.storage = { NAME: NAME, tx: tx, get: get, set: set, del: del, unlock: unlock, lock: lock, seal: seal, unseal: unseal, pinKey: pinKey, space: space, keep: keep, isUnlocked: () => !!lockKey };
})(self);
