/* BALSONS v2027 offline helper. The publishing step fills in the two lines below for each release.
 * It keeps page files only. Requests to Google are never stored or answered here. */
'use strict';
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
const PREFIX = 'balsons-v2027 ' + self.registration.scope + ' ';
const HOME = new URL('./', self.location).href;

self.addEventListener('install', e => {
  // All files or none: a release that is only half stored is never used.
  e.waitUntil(caches.open(PREFIX + VERSION).then(c => c.addAll(FILES.map(f => new Request(HOME + f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== PREFIX + VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// The new version waits until the person presses Update, so that a form is never lost.
self.addEventListener('message', e => { if (e.data === 'use-new-version') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(HOME)) return;
  const path = e.request.url.slice(HOME.length).split(/[?#]/)[0] || 'index.html';
  if (!FILES.includes(path)) return;                                  // for example /test/, which has its own helper
  e.respondWith(caches.open(PREFIX + VERSION).then(c => c.match(HOME + path)).then(hit => hit || fetch(e.request)));
});
