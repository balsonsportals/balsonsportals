/* BALSONS v2027 offline helper. The publishing step fills in the two lines below for each release.
 * It keeps page files only. Requests to Google are never stored or answered here. */
'use strict';
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
const HELP = { '__HELP__': '' };                                        // pictures, manual, PDFs and quick-cards, each with a mark of its content
const PREFIX = 'balsons-v2027 ' + self.registration.scope + ' ';
const HOME = new URL('./', self.location).href, SHELF = PREFIX + 'help', shelved = f => HOME + f + '?' + HELP[f];

self.addEventListener('install', e => {
  // All files or none: a release that is only half stored is never used.
  e.waitUntil(caches.open(PREFIX + VERSION).then(c => c.addAll(FILES.map(f => new Request(HOME + f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== PREFIX + VERSION && k !== SHELF).map(k => caches.delete(k)))).then(tidy).then(() => self.clients.claim()));
});
// The new version waits until the person presses Update, so that a form is never lost.
self.addEventListener('message', e => {
  if (e.data === 'use-new-version') self.skipWaiting();
  else if (e.data && Array.isArray(e.data.keep)) e.waitUntil(keep(e.data.keep.filter(f => Object.prototype.hasOwnProperty.call(HELP, f))).then(n => { if (e.ports[0]) e.ports[0].postMessage(n); }));
});
/* The help files are too large for the installation on a weak signal. A page asks for those that it needs, and they stay over a new release while they are the same. */
async function keep(list) {
  const c = await caches.open(SHELF); let n = 0;
  for (const f of list) { try { if (!await c.match(shelved(f))) { const r = await fetch(HOME + f, { cache: 'reload' }); if (!r.ok) throw new Error(r.status); await c.put(shelved(f), r); } n++; } catch (err) { /* asked for again when the help is opened */ } }
  return n;
}
async function tidy() { const c = await caches.open(SHELF), now = new Set(Object.keys(HELP).map(shelved)); await Promise.all((await c.keys()).filter(r => !now.has(r.url)).map(r => c.delete(r))); }

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(HOME)) return;
  const path = e.request.url.slice(HOME.length).split(/[?#]/)[0] || 'index.html';
  if (Object.prototype.hasOwnProperty.call(HELP, path)) { e.respondWith(caches.open(SHELF).then(c => c.match(shelved(path))).then(hit => hit || fetch(e.request))); return; }
  if (!FILES.includes(path)) return;                                  // for example /test/, which has its own helper
  e.respondWith(caches.open(PREFIX + VERSION).then(c => c.match(HOME + path)).then(hit => hit || fetch(e.request)));
});
