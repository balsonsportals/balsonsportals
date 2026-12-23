/* The page in a real Chrome, with the Google stand-in behind it. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { assemble } from '../tools/assemble.mjs';
import { createGoogle, readyGoogle } from './google-emulator.mjs';

const GATEWAY = 'https://script.google.com/macros/s/TEST-ADDRESS/exec';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
async function serve() {
  const dir = mkdtempSync(join(tmpdir(), 'site-'));
  assemble('TEST', dir, GATEWAY);
  const server = http.createServer((q, s) => { const p = join(dir, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!existsSync(p)) { s.writeHead(404).end(); return; } s.writeHead(200, { 'content-type': TYPES[extname(p)] || 'text/plain', 'cache-control': 'no-store' }).end(readFileSync(p)); });
  await new Promise(ok => server.listen(0, ok));
  return { dir, server, base: `http://localhost:${server.address().port}/` };
}
let main, site, base, browser;
before(async () => {
  main = await serve(); site = main.dir; base = main.base;
  browser = await chromium.launch(existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
});
after(async () => { await browser.close(); main.server.close(); main.server.closeAllConnections(); });

/** One device: its own storage, with a switch for the connection to Google. */
async function device(g, options = {}, address = base) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options }), d = { ctx, online: true, dropReplies: 0, errors: [], outside: [], sent: 0 };
  await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
    if (r.request().url() !== GATEWAY) { d.outside.push(r.request().url()); return r.abort(); }
    if (d.hold) { const wait = d.hold; d.hold = null; await wait; return r.abort(); }
    if (!d.online) return r.abort();
    d.sent++;
    const reply = g.post(r.request().postData());
    if (d.dropReplies > 0 && /"action":"save"/.test(r.request().postData())) { d.dropReplies--; return r.abort(); }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(reply) });
  });
  d.page = async () => { const p = await ctx.newPage(); p.on('pageerror', e => d.errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) d.errors.push(m.text()); }); await p.goto(address); return p; };
  d.net = async on => { d.online = on; await ctx.setOffline(!on); };
  return d;
}
async function signIn(p, g, seat, pin = g.pins[seat], name = 'Test ' + seat) {
  await p.fill('#in-user', seat === 'admin' ? 'chief' : seat + '.desk'); await p.fill('#in-pin', pin); await p.fill('#in-name', name); await p.click('#bp-gate [type=submit]');
}
const open = p => p.waitForSelector('#bp-bar');
const msg = p => p.waitForFunction(() => { const m = document.querySelector('#bp-gate .bp-msg'); return m && m.className === 'bp-msg' && m.textContent; }).then(h => h.jsonValue());
async function addVisitor(p, name) { await p.fill('#v-name', name); await p.fill('#v-host', 'Test Host'); await p.click('#visitor [type=submit]'); await p.waitForFunction(() => document.querySelector('#v-name').value === ''); }
const stored = p => p.evaluate(async () => { const B = window.BALSONS; const all = await B.storage.tx('queue', 'readonly', s => s.getAll()); return all.length; });

// Each test has its own database and device, so four can run at the same time.
describe('Pages', { concurrency: 4 }, () => {
test('First run: setup code, own PIN, and then the device check passes', async () => {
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
  await p.click('#backup'); await p.waitForFunction(() => /4 databases copied/.test(document.querySelector('#cloud-msg').textContent));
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

test('A department changes its first PIN before it can enter', async () => {
  const g = readyGoogle(); g.as('admin', 'saveSeat', { seat: 'store', pin: '739264' });
  const d = await device(g), p = await d.page();
  await signIn(p, g, 'store', '739264'); await p.waitForSelector('#in-old');
  assert.equal(await p.$('#bp-bar'), null);
  await p.fill('#in-old', '739264'); await p.fill('#in-pin', '121212'); await p.fill('#in-pin2', '121212'); await p.click('#bp-gate [type=submit]'); assert.match(await msg(p), /too easy/);
  await p.fill('#in-old', '739264'); await p.fill('#in-pin', '518273'); await p.fill('#in-pin2', '518273'); await p.click('#bp-gate [type=submit]');
  await open(p); await d.ctx.close();
});

test('R-SH-03, R-OF-03 50 offline entries survive a restart and arrive once each, in order', async () => {
  const g = readyGoogle(), d = await device(g);
  let p = await d.page();
  await signIn(p, g, 'gate'); await open(p);
  await p.waitForFunction(() => document.querySelector('#t0 .ok'), null, { timeout: 30000 });
  await d.net(false);
  await addVisitor(p, 'Visitor 1');
  assert.match(await p.textContent('#bp-toast'), /waiting to send/);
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
  assert.ok(g.table('Audit_Log').some(a => a.action === 'OFFLINE_UNLOCK'));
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

test('R-AC-10 offline unlock: time limit, clock turned back, and 10 wrong PINs', async () => {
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

test('R-OF-06, R-GT-07 nothing readable is left in the storage of the device', async () => {
  const g = readyGoogle(), d = await device(g), p = await d.page();
  await signIn(p, g, 'hr'); await open(p); await p.waitForFunction(() => window.BALSONS.records.list('Employees').length === 3);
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

test('R-AC-09 the page locks after the idle time, and what was typed stays for the same seat', async () => {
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

test('A refused entry stays on the device with its reason until a person decides', async () => {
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
  const update = await serve();
  const g = readyGoogle(), d = await device(g, {}, update.base), p = await d.page();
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

test('R-GT-01, R-NF-08 on a 360-pixel phone nothing runs off the screen and buttons are large enough', async () => {
  const g = readyGoogle(), d = await device(g, { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }), p = await d.page();
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth); const small = () => p.$$eval('button, .bp-btn, input:not([hidden]):not([type=file])', x => x.filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.id || e.textContent));
  assert.ok(await wide() <= 360); assert.deepEqual(await small(), []);
  await signIn(p, g, 'gate'); await open(p); await p.waitForFunction(() => document.querySelectorAll('#tests .ok').length > 3, null, { timeout: 30000 });
  assert.ok(await wide() <= 360, String(await wide())); assert.deepEqual(await small(), []);
  await p.click('#bp-more'); assert.ok(await p.isVisible('#bp-cam')); await p.click('#bp-cam'); assert.ok(await wide() <= 360); assert.deepEqual(await small(), []);
  await d.ctx.close();
});
});
