/* BALSONS v2027 offline helper. The publishing step fills in the two lines below for each release.
 * It keeps page files only. Requests to Google are never stored or answered here. */
'use strict';
const VERSION = '__VERSION__';
const FILES = { '__FILES__': '' };                                      // every page file, with a mark of its content
const HELP = { '__HELP__': '' };                                        // pictures of the help and of the tools, manual, PDFs and quick-cards, with the same mark
const PREFIX = 'balsons-v2027 ' + self.registration.scope + ' ';
const HOME = new URL('./', self.location).href, SHELF = PREFIX + 'help', shelved = f => HOME + f + '?' + HELP[f];

const has = (list, f) => Object.prototype.hasOwnProperty.call(list, f);
const fits = async (r, mark) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer())), b => b.toString(16).padStart(2, '0')).join('').slice(0, mark.length) === mark;
/** The same file from the release that this device has now. After an update only the changed files are loaded, which matters on a weak signal. */
async function had(f, mark) {
  for (const k of (await caches.keys()).filter(k => k.startsWith(PREFIX) && k !== SHELF && k !== PREFIX + VERSION)) { const r = await (await caches.open(k)).match(HOME + f); if (r && await fits(r, mark)) return r; }
  return null;
}
/** Loads a file and compares its content with the mark. The copy that the page has just loaded is good too. For some minutes after a release the servers of GitHub can still give out an old file. */
async function load(f, mark) {
  const old = await had(f, mark); if (old) return old;
  let r;
  for (const cache of ['default', 'reload']) { r = await fetch(HOME + f, { cache: cache }); if (r.ok && await fits(r, mark)) return r; }
  throw new Error(f + (r.ok ? ' is not from this release yet' : ': ' + r.status));
}
self.addEventListener('install', e => {
  // All files or none, and all of one release: a mixed or half stored release is never used. The page asks again later.
  e.waitUntil(Promise.all(Object.keys(FILES).map(async f => [HOME + f, await load(f, FILES[f])]))
    .then(list => caches.open(PREFIX + VERSION).then(c => Promise.all(list.map(x => c.put(x[0], x[1]))))).catch(async err => { await caches.delete(PREFIX + VERSION); throw err; }));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== PREFIX + VERSION && k !== SHELF).map(k => caches.delete(k)))).then(tidy).then(() => self.clients.claim()));
});
// The new version waits until the person presses Update, so that a form is never lost.
self.addEventListener('message', e => {
  if (e.data === 'use-new-version') self.skipWaiting();
  else if (e.data && Array.isArray(e.data.keep)) e.waitUntil(keep(e.data.keep.filter(f => has(HELP, f))).then(n => { if (e.ports[0]) e.ports[0].postMessage(n); }));
});
/* The help files are too large for the installation on a weak signal. A page asks for those that it needs, and they stay over a new release while they are the same. */
async function keep(list) {
  const c = await caches.open(SHELF); let n = 0;
  for (const f of list) { try { if (!await c.match(shelved(f))) await c.put(shelved(f), await load(f, HELP[f])); n++; } catch (err) { /* asked for again when the help is opened */ } }
  return n;
}
async function tidy() { const c = await caches.open(SHELF), now = new Set(Object.keys(HELP).map(shelved)); await Promise.all((await c.keys()).filter(r => !now.has(r.url)).map(r => c.delete(r))); }

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(HOME)) return;
  const path = e.request.url.slice(HOME.length).split(/[?#]/)[0] || 'index.html';
  if (has(HELP, path)) { e.respondWith(caches.open(SHELF).then(c => c.match(shelved(path))).then(hit => hit || fetch(e.request))); return; }
  if (!has(FILES, path)) return;                                  // for example /test/, which has its own helper
  e.respondWith(caches.open(PREFIX + VERSION).then(c => c.match(HOME + path)).then(hit => hit || fetch(e.request)));
});
