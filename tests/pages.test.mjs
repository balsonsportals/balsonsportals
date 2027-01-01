/* The shared parts in a real Chrome, on the device check page, with the Google stand-in behind it. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createGoogle, readyGoogle } from './google-emulator.mjs';
import * as W from './browser.mjs';

const { signIn, open, msg } = W;
let main, site, base, browser;
before(async () => { main = await W.serve(); site = main.dir; base = main.base + 'check.html'; browser = await W.startBrowser(); });
after(async () => { await browser.close(); main.server.close(); main.server.closeAllConnections(); });
const device = (g, options, address = base) => W.device(browser, g, address, options);
async function addVisitor(p, name) { await p.fill('#v-name', name); await p.fill('#v-host', 'Test Host'); await p.click('#visitor [type=submit]'); await p.waitForFunction(() => document.querySelector('#v-name').value === ''); }
const stored = p => p.evaluate(async () => { const B = window.BALSONS; const all = await B.storage.tx('queue', 'readonly', s => s.getAll()); return all.length; });

// Each test has its own database and device, so four can run at the same time.
describe('Pages', { concurrency: 4 }, () => {
test('NEW-01, R-OF-02 First run: setup code, own PIN, and then the device check passes', async () => {
  const g = createGoogle(); g.run('setupFreshEnvironment()');
  const d = await device(g), p = await d.page();
  await p.waitForSelector('#in-code');
  await p.fill('#in-code', g.setupCode()); await p.fill('#in-user', 'chief'); await p.fill('#in-pin', '482915'); await p.fill('#in-pin2', '482916'); await p.fill('#in-name', 'Test Admin');
  await p.click('#bp-gate [type=submit]'); assert.match(await msg(p), /not the same/);
  await p.fill('#in-pin', '482915'); await p.fill('#in-pin2', '482915'); await p.click('#bp-gate [type=submit]');
  await open(p);
  await p.waitForFunction(() => document.querySelectorAll('#tests .ok, #tests .bad').length === 6, null, { timeout: 40000 });
  assert.deepEqual(await p.$$eval('#tests .bad', x => x.map(e => e.parentElement.textContent)), []);
  await p.click('#audit'); await p.waitForFunction(() => /complete/.test(document.querySelector('#cloud-msg').textContent));
  await p.click('#backup'); await p.waitForFunction(() => /5 copies were saved/.test(document.querySelector('#cloud-msg').textContent));
  assert.deepEqual(d.errors, []); assert.deepEqual(d.outside, [], 'R-OF-02 nothing is loaded from outside');
  await d.ctx.close();
});

test('R-AC-11 a session made up in the browser opens nothing', async () => {
  const g = readyGoogle(), d = await device(g), p = await d.page();
  await p.evaluate(() => { const n = window.BALSONS.storage.NAME; localStorage.setItem(n + '-active', String(Date.now())); sessionStorage.setItem(n + '-session', JSON.stringify({ token: 'admin.' + '0'.repeat(64), seat: 'admin', username: 'chief', operator: 'X', mode: 'Full access', until: Date.now() + 1e9, deviceLock: '0'.repeat(64), config: { idleMinutes: 15, offlineHours: 24 } })); });
  await p.reload(); await p.waitForTimeout(1500);
  const rows = await p.evaluate(() => ['Employees', 'Visitors', 'Tools'].reduce((n, t) => n + window.BALSONS.records.list(t).length, 0));
  assert.equal(rows, 0); assert.equal(await p.evaluate(() => window.BALSONS.session.connected()), false);
  await d.ctx.close();
});

test('NEW-03 A department changes its first PIN before it can enter', async () => {
  const g = readyGoogle(); g.as('admin', 'saveSeat', { seat: 'store', pin: '739264' });
  const d = await device(g), p = await d.page();
  await signIn(p, g, 'store', '739264'); await p.waitForSelector('#in-old');
  assert.equal(await p.$('#bp-bar'), null);
  await p.fill('#in-old', '739264'); await p.fill('#in-pin', '121212'); await p.fill('#in-pin2', '121212'); await p.click('#bp-gate [type=submit]'); assert.match(await msg(p), /too easy/);
  await p.fill('#in-old', '739264'); await p.fill('#in-pin', '518273'); await p.fill('#in-pin2', '518273'); await p.click('#bp-gate [type=submit]');
  await open(p); await d.ctx.close();
});

test('SHR-03, R-SH-03, R-OF-03 50 offline entries survive a restart and arrive once each, in order', async () => {
  const g = readyGoogle(), d = await device(g);
  let p = await d.page();
  await signIn(p, g, 'gate'); await open(p);
  await p.waitForFunction(() => document.querySelector('#t0 .ok'), null, { timeout: 30000 });
  await d.net(false);
  await addVisitor(p, 'Visitor 1');
  assert.match(await p.textContent('#bp-toast'), /waiting to send/);
  // The message lies over the page for a moment: a tap goes through it to the form below, and only its own button takes one.
  assert.equal(await p.evaluate(() => { const t = document.querySelector('#bp-toast'), r = t.getBoundingClientRect(); return !t.hidden && t.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), false, 'the message must not catch a tap');
  await p.evaluate(async () => { for (let i = 2; i <= 50; i++) await window.BALSONS.records.save('Visitors', 'create', { name: 'Visitor ' + i, host: 'Test Host', timeIn: new Date().toISOString() }); });
  const id = await p.evaluate(() => window.BALSONS.records.find('Visitors', 'name', 'Visitor 1').recordId);
  await p.evaluate(async r => { await window.BALSONS.records.save('Visitors', 'update', { company: 'First change' }, { recordId: r }); await window.BALSONS.records.save('Visitors', 'update', { company: 'Second change' }, { recordId: r }); }, id);
  await p.close();                                                    // restart: the tab is gone, so the PIN is asked again
  p = await d.page();
  await signIn(p, g, 'gate'); await open(p);
  assert.equal(await stored(p), 52); assert.match(await p.textContent('#bp-state'), /52 waiting/);
  d.dropReplies = 1;                                                  // the first reply is lost after Google saved it
  await d.net(true);
  await p.waitForFunction(() => { window.BALSONS.records.send(); return window.BALSONS.records.status().waiting === 0; }, null, { timeout: 30000, polling: 500 });
  const names = g.table('Visitors').filter(v => /^Visitor/.test(v.name)).map(v => v.name);
  assert.deepEqual(names, Array.from({ length: 50 }, (_, i) => 'Visitor ' + (i + 1)));
  assert.equal(g.table('Visitors').find(v => v.recordId === id).company, 'Second change');
  assert.equal(g.table('Clashing_Edits_GATE').length, 0);
  assert.equal(new Set(g.table('Visitors').map(v => v.passNo)).size, 51);
  assert.equal(await stored(p), 0);
  const noted = () => g.table('Audit_Log').some(a => a.action === 'OFFLINE_UNLOCK'); for (let i = 0; i < 160 && !noted(); i++) await p.waitForTimeout(50);      // the notes for the audit log are sent after the entries
  assert.ok(noted());
  assert.deepEqual(d.errors, []); await d.ctx.close();
});

test('R-OF-01 the page opens, scans and prints with internet switched off after a browser restart', async () => {
  const g = readyGoogle(), d = await device(g);
  let p = await d.page(); await signIn(p, g, 'store'); await open(p);
  await p.waitForFunction(() => document.querySelector('#t0 .ok'), null, { timeout: 30000 }); await p.waitForFunction(() => window.BALSONS.records.list('Tools').length > 0);
  await p.close(); await d.net(false);
  p = await d.page(); await signIn(p, g, 'store'); await open(p);
  await p.click('#bp-qr'); await p.fill('#q-text', 'SAMPLE-002'); await p.click('.bp-win [type=submit]');
  await p.waitForFunction(() => /TBD: count not confirmed/.test(document.querySelector('#q-out').textContent));
  assert.doesNotMatch(await p.textContent('#q-out'), /out of stock/i);
  const printed = await p.evaluate(async () => { const f = await window.BALSONS.paper.print('<h1>Test</h1>', { reference: 'TEST-1', preview: true }); return f.contentDocument.body.textContent; });
  assert.match(printed, /Reference TEST-1Printed .*\d{4}/);
  assert.deepEqual(d.errors, []); await d.ctx.close();
});

test('NEW-05, R-AC-10 offline unlock: time limit, clock turned back, and 10 wrong PINs', async () => {
  const g = readyGoogle(), d = await device(g);
  let p = await d.page(); await signIn(p, g, 'gate'); await open(p); await p.waitForFunction(() => document.querySelector('#t0 .ok'), null, { timeout: 30000 });
  await d.net(false); await addVisitor(p, 'Kept entry'); await p.click('#bp-lock'); await p.waitForSelector('#in-pin');
  const shift = async h => { await p.close(); p = await d.ctx.newPage(); await p.addInitScript(ms => { const real = Date.now; Date.now = () => real() + ms; }, h * 3600000); await p.goto(base); };
  await shift(-3); await signIn(p, g, 'gate'); assert.match(await msg(p), /moved back/);
  await shift(73); await signIn(p, g, 'gate'); assert.match(await msg(p), /72 hours of offline use are over/);
  await shift(71); await signIn(p, g, 'gate'); await open(p); await p.click('#bp-lock'); await p.waitForSelector('#in-pin');
  for (let i = 9; i >= 1; i--) { await signIn(p, g, 'gate', '700000'); assert.match(await msg(p), new RegExp('\\b' + i + ' tries left')); }
  await signIn(p, g, 'gate', '700000'); assert.match(await msg(p), /Offline use is removed/);
  await signIn(p, g, 'gate'); assert.match(await msg(p), /has not signed in on this device/);
  await d.net(true); await p.close(); p = await d.page(); await signIn(p, g, 'gate'); await open(p);
  await p.waitForFunction(() => window.BALSONS.records.status().waiting === 0);
  assert.ok(g.table('Visitors').some(v => v.name === 'Kept entry'), 'R-OF-04 the waiting entry was not lost');
  await d.ctx.close();
});

test('R-AC-08 Lock in one tab also ends the session of another seat in a second tab, on the server too', async () => {
  const g = readyGoogle(), d = await device(g), a = await d.page(), b = await d.page(), open_ = seat => g.table('Audit_Log').filter(x => x.action === 'SIGN_OUT' && x.seat === seat).length;   // both sign-in pages are open before anyone signs in
  await signIn(a, g, 'gate'); await open(a); await signIn(b, g, 'store'); await open(b);
  const token = await b.evaluate(() => window.BALSONS.session.me().token); assert.ok(g.post({ action: 'changes', token, since: {}, epochs: {} }).ok);
  await a.click('#bp-lock'); await a.waitForSelector('#in-pin'); await b.waitForSelector('#in-pin');
  for (let i = 0; i < 100 && !(open_('gate') && open_('store')); i++) await a.waitForTimeout(40);
  assert.deepEqual([open_('gate'), open_('store')], [1, 1]); assert.equal(g.post({ action: 'changes', token, since: {}, epochs: {} }).code, 'SIGN_IN_REQUIRED'); assert.deepEqual(d.errors, []); await d.ctx.close();
});

test('R-OF-06, R-GT-07 nothing readable is left in the storage of the device', async () => {
  const g = readyGoogle(), d = await device(g), p = await d.page();
  await signIn(p, g, 'hr'); await open(p); await p.waitForFunction(n => window.BALSONS.records.list('Employees').length === n, g.table('Employees').length);
  await p.click('#bp-lock'); await p.waitForSelector('#in-pin');
  const dump = await p.evaluate(async () => {
    const S = window.BALSONS.storage, dec = new TextDecoder(), flat = v => v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? dec.decode(v) : v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => k + ':' + flat(x)).join() : String(v);
    const all = await Promise.all(['kv', 'records', 'queue'].map(s => S.tx(s, 'readonly', o => o.getAll())));
    return flat(all) + JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
  });
  for (const x of ['Sample', 'Mechanical', g.pins.hr, g.seats.hr.deviceLock]) assert.ok(!dump.includes(x), x);
  assert.equal(await p.evaluate(() => window.BALSONS.records.list('Employees').length), 0);
  await d.ctx.close();
});

test('SHR-01, R-AC-09 the page locks after the idle time, and what was typed stays for the same seat', async () => {
  const g = readyGoogle(), d = await device(g), p = await d.page();
  await signIn(p, g, 'gate'); await open(p); await p.fill('#v-name', 'Half typed');
  await p.evaluate(() => localStorage.setItem(window.BALSONS.storage.NAME + '-active', String(Date.now() - 16 * 60000)));
  await p.waitForSelector('#bp-gate', { timeout: 15000 });
  assert.equal(await p.isVisible('#v-name'), false);
  await signIn(p, g, 'gate'); await open(p); assert.equal(await p.inputValue('#v-name'), 'Half typed');
  await d.ctx.close();
});

test('R-AC-08 a second device takes over the seat, and the first one still sends what it had waiting', async () => {
  const g = readyGoogle(), one = await device(g), two = await device(g), p = await one.page();
  await signIn(p, g, 'gate'); await open(p); await p.waitForFunction(() => window.BALSONS.records.status().lastSync);
  await one.net(false); await addVisitor(p, 'From the first device');
  const q = await two.page(); await signIn(q, g, 'gate'); await open(q);
  await one.net(true);
  await p.waitForFunction(() => window.BALSONS.records.status().waiting === 0, null, { timeout: 20000 });
  assert.ok(g.table('Visitors').some(v => v.name === 'From the first device'));
  await p.waitForFunction(() => !window.BALSONS.session.connected());
  await one.ctx.close(); await two.ctx.close();
});

test('SHR-03, A refused entry stays on the device with its reason until a person decides', async () => {
  const g = readyGoogle(), d = await device(g), p = await d.page();
  await signIn(p, g, 'gate'); await open(p);
  g.run("OPEN_TABLES.splice(OPEN_TABLES.indexOf('Visitors'), 1)");
  await addVisitor(p, 'Refused visitor'); assert.match(await p.textContent('#bp-toast'), /not accepted/);
  await p.click('#bp-links'); await p.waitForSelector('[data-remove]'); assert.match(await p.textContent('.bp-win'), /cannot be saved here/);
  g.run("OPEN_TABLES.push('Visitors')");
  await p.click('[data-again]'); await p.waitForFunction(() => { const s = window.BALSONS.records.status(); return s.refused + s.waiting === 0; });
  assert.ok(g.table('Visitors').some(v => v.name === 'Refused visitor')); await d.ctx.close();
});

test('R-SH-11 tag-like text is shown as text', async () => {
  const g = readyGoogle(), d = await device(g), p = await d.page();
  await signIn(p, g, 'gate'); await open(p); await addVisitor(p, '<img src=x onerror=window.bad=1>');
  await p.waitForFunction(() => /onerror/.test(document.querySelector('#visitors').textContent));
  assert.equal(await p.evaluate(() => window.bad), undefined); await d.ctx.close();
});

test('Files and signatures go to the vault, also after waiting offline, and open again', async () => {
  const g = readyGoogle(), d = await device(g), p = await d.page();
  await signIn(p, g, 'gate'); await open(p); await p.waitForFunction(() => window.BALSONS.records.status().lastSync);
  await d.net(false);
  await p.click('#bp-cam'); await p.setInputFiles('#u-file', join(site, 'icons/icon-512.png')); await p.fill('#u-title', 'Gate photo'); await p.click('.bp-win [type=submit]');
  await p.waitForFunction(() => /waiting to send/.test((document.querySelector('#bp-toast') || {}).textContent));
  await p.click('#bp-sig'); await p.fill('#s-name', 'Test Signer'); await p.fill('#s-ref', 'BHLS-CHL-26-27-0001'); await p.click('.bp-win [type=submit]'); assert.match(await p.textContent('.bp-win .bp-msg'), /Sign in the box/);
  await p.locator('#s-pad').scrollIntoViewIfNeeded(); const b = await p.locator('#s-pad').boundingBox(); await p.mouse.move(b.x + 20, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await p.mouse.up();
  await p.click('.bp-win [type=submit]'); await p.waitForFunction(() => window.BALSONS.records.status().waiting === 2);
  await d.net(true); await p.waitForFunction(() => window.BALSONS.records.status().waiting === 0, null, { timeout: 20000 });
  assert.equal(g.table('Vault_Documents').length, 1); assert.equal(g.table('Sign_Offs').length, 1);
  await p.click('#bp-vault'); await p.waitForSelector('[data-doc]');
  const [w] = await Promise.all([d.ctx.waitForEvent('page'), p.click('[data-doc][data-kind=""]')]); assert.match(w.url(), /^blob:/);
  assert.deepEqual(d.errors, []); await d.ctx.close();
});

test('The connection comes back while an attempt is still failing: the entry goes out at once, not at the next round', async () => {
  const g = readyGoogle(), d = await device(g), p = await d.page();
  await signIn(p, g, 'gate'); await open(p); await p.waitForFunction(() => window.BALSONS.records.status().lastSync && !window.BALSONS.records.status().busy);
  let fail; d.hold = new Promise(ok => { fail = ok; });
  await p.fill('#v-name', 'Between'); await p.fill('#v-host', 'Test Host'); await p.click('#visitor [type=submit]');
  await p.waitForFunction(() => window.BALSONS.records.status().busy);
  while (d.hold) await p.waitForTimeout(20);
  await p.evaluate(() => { window.dispatchEvent(new Event('online')); }); fail();
  await p.waitForFunction(() => window.BALSONS.records.status().waiting === 0, null, { timeout: 8000 });
  assert.equal(g.table('Visitors').filter(v => v.name === 'Between').length, 1); await d.ctx.close();
});

test('R-HO-04 a new version is offered and does not reload by itself', async () => {
  const update = await W.serve();
  const g = readyGoogle(), d = await device(g, {}, update.base + 'check.html'), p = await d.page();
  await signIn(p, g, 'gate'); await open(p); await p.waitForFunction(() => document.querySelector('#t0 .ok'), null, { timeout: 30000 });
  await p.fill('#v-name', 'Typing');
  const old = await p.evaluate(() => window.BALSONS_CONFIG.version);
  const { writeFileSync } = await import('node:fs'); const f = join(update.dir, 'sw.js'), keep = readFileSync(f, 'utf8');
  writeFileSync(f, keep.replace(old, old + 'x'));
  await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
  await p.waitForFunction(() => /new version is ready/.test((document.querySelector('#bp-toast') || {}).textContent)); await p.waitForTimeout(500);
  assert.equal(await p.inputValue('#v-name'), 'Typing');
  await Promise.all([p.waitForEvent('load'), p.click('#bp-toast button')]);
  update.server.close(); await d.ctx.close();
});

test('R-HO-04 a release of which the servers still give out an old file is not stored, and the old version stays whole until the rest is there', async () => {
  const update = await W.serve(), at = f => join(update.dir, f), old = readFileSync(at('store.html')), swOld = readFileSync(at('sw.js'), 'utf8'), g = readyGoogle();
  const { createHash } = await import('node:crypto'), { writeFileSync } = await import('node:fs'), mark = b => createHash('sha256').update(b).digest('hex').slice(0, 10), fresh = Buffer.concat([old, Buffer.from('<!-- new -->')]);
  const next = swOld.replace(/(const VERSION = '[^']+)'/, "$1x'").replace(mark(old), mark(fresh)); assert.notEqual(next, swOld); assert.ok(next.includes(mark(fresh)));
  const kept = p => p.evaluate(async () => { const out = {}; for (const k of (await caches.keys()).filter(x => !/ help$/.test(x))) out[k.split(' ').pop()] = (await (await (await caches.open(k)).match(new URL('store.html', location.href).href)).text()).includes('<!-- new -->'); return out; });
  // A new device in the middle of a release: nothing is stored, and the next visit stores everything.
  writeFileSync(at('sw.js'), next); const a = await device(g, {}, update.base + 'gate.html'), p = await a.page(); await p.waitForTimeout(1500);
  assert.equal(await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && (r.active || r.waiting)); }), false); assert.deepEqual(await kept(p), {});
  writeFileSync(at('store.html'), fresh); await p.reload(); await p.evaluate(() => navigator.serviceWorker.ready.then(() => true)); assert.deepEqual(Object.values(await kept(p)), [true]); await a.ctx.close();
  // A device that has the old version already keeps it, is offered nothing, and gets the new one when all files are there.
  writeFileSync(at('store.html'), old); writeFileSync(at('sw.js'), swOld); const b = await device(g, {}, update.base + 'gate.html'), q = await b.page(); await q.evaluate(() => navigator.serviceWorker.ready.then(() => true)); await q.reload();
  const again = () => q.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => true, () => false));
  writeFileSync(at('sw.js'), next); await again(); await q.waitForTimeout(1500); assert.deepEqual(Object.values(await kept(q)), [false]); assert.doesNotMatch(await q.evaluate(() => (document.querySelector('#bp-toast') || {}).textContent || ''), /new version/);
  writeFileSync(at('store.html'), fresh); await again(); await q.waitForFunction(() => /new version is ready/.test((document.querySelector('#bp-toast') || {}).textContent)); assert.deepEqual(Object.values(await kept(q)).sort(), [false, true]);
  update.server.close(); await b.ctx.close();
});

test('R-GT-01, R-NF-08 on a 360-pixel phone nothing runs off the screen and buttons are large enough', async () => {
  const g = readyGoogle(), d = await device(g, { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }), p = await d.page();
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth); const small = () => p.$$eval('button, .bp-btn, input:not([hidden]):not([type=file])', x => x.filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.id || e.textContent));
  await p.waitForSelector('[data-key="0"]'); assert.ok(await wide() <= 360); assert.deepEqual(await small(), []);   // the form is drawn after the page has loaded
  await signIn(p, g, 'gate'); await open(p); await p.waitForFunction(() => document.querySelectorAll('#tests .ok').length > 3, null, { timeout: 30000 });
  assert.ok(await wide() <= 360, String(await wide())); assert.deepEqual(await small(), []);
  assert.ok(await p.isVisible('#bp-cam')); await p.click('#bp-cam'); assert.ok(await wide() <= 360); assert.deepEqual(await small(), []);
  await d.ctx.close();
});
});
