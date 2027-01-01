/* Less waiting: what a request asks Google for, what a sign-in waits for, and what an update loads. The seconds themselves are measured in Google TEST. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import * as W from './browser.mjs';
import { readyGoogle } from './google-emulator.mjs';

let site, browser;
before(async () => { site = await W.serve(); browser = await W.startBrowser(); });
after(async () => { await browser.close(); site.server.close(); site.server.closeAllConnections(); });
/** Counts what one request asks Google for. */
function counting(g) {
  const n = { open: [], end: 0, settings: 0 }, SA = g.context.SpreadsheetApp, PS = g.context.PropertiesService, o = SA.openById, s = PS.getScriptProperties;
  SA.openById = id => { n.open.push(g.files[id].name.split(' ')[2]); return o(id); };
  PS.getScriptProperties = () => { const p = s(); return { ...p, setProperty: (...a) => { n.settings++; return p.setProperty(...a); }, setProperties: (...a) => { n.settings++; return p.setProperties(...a); } }; };
  g.onCall = (t, k) => { if (k === 'getLastRow') n.end++; };
  return fn => { n.open = []; n.end = n.settings = 0; const r = fn(); assert.ok(r.ok, r.error); return { ...n }; };
}

test('a request for news opens only the database of its own seat, and a sign-in writes the settings once', () => {
  const g = readyGoogle(), count = counting(g); g.signIn('gate'); const c = g.as('gate', 'changes', { since: {}, epochs: {} });
  assert.deepEqual(count(() => g.as('gate', 'changes', { since: c.since, epochs: c.epochs, waiting: 0 })).open, ['Gate']);
  const n = count(() => g.signIn('gate', { devices: [g.seats.gate.device] })); assert.equal(n.settings, 1); assert.deepEqual(n.open, ['Admin']); assert.ok(n.end <= 5, 'the end of each table is asked for once: ' + n.end);
  assert.equal(g.as('admin', 'checkAudit').intact, true);
});

test('what Admin changes about a seat counts for reading at once, and only a request that holds the lock remembers a seat', () => {
  const g = readyGoogle(), read = () => g.as('gate', 'changes', { since: {}, epochs: {} }); g.signIn('gate'); assert.equal(read().ok, true);
  g.run("SEATS_ = seatRow_('gate'); SEATS_.status = 'Disabled'; updateRow_('Seats', SEATS_)"); assert.equal(g.props.SEATS, undefined); assert.equal(read().code, 'SIGN_IN_REQUIRED'); assert.equal(g.props.SEATS, undefined, 'reading does not keep it');
  g.run("SEATS_.status = 'Active'; SEATS_.mustChange = true; updateRow_('Seats', SEATS_)"); assert.equal(read().code, 'CHANGE_PIN');
  g.run("SEATS_.mustChange = false; updateRow_('Seats', SEATS_)"); assert.equal(read().ok, true);
  assert.equal(g.as('admin', 'saveSeat', { seat: 'gate', status: 'Disabled' }).ok, true); assert.equal(read().code, 'SIGN_IN_REQUIRED');
  const s = g.as('admin', 'save', { entries: [{ code: crypto.randomUUID(), table: 'Settings', operation: 'update', recordId: g.table('Settings').find(x => x.name === 'idleMinutes').recordId, base: g.table('Settings').find(x => x.name === 'idleMinutes').version, data: { value: '25' }, at: new Date().toISOString() }] });
  assert.equal(s.results[0].state, 'saved', JSON.stringify(s.results)); g.signIn('hr'); assert.equal(g.as('hr', 'changes', { since: {}, epochs: {} }).idleMinutes, 25);
});

test('a sign-in that Google cuts off anywhere can be done again, and the audit log stays whole', () => {
  for (let stop = 1; stop < 9; stop++) {
    const g = readyGoogle(); g.failAfterWrites = g.writes + stop; let first = null; try { first = g.signIn('store'); } catch (e) { /* cut off */ } g.failAfterWrites = Infinity;
    const again = g.signIn('store'); assert.equal(again.ok, true, stop + ': ' + again.error); assert.equal(g.as('store', 'changes', { since: {}, epochs: {} }).ok, true); assert.equal(g.as('admin', 'checkAudit').intact, true, 'cut off after ' + stop + ', first ' + (first && first.ok));
  }
  const g = readyGoogle(); g.failFlush = true; assert.equal(g.signIn('store').ok, false); assert.equal(g.signIn('store').ok, true); assert.equal(g.as('admin', 'checkAudit').intact, true);
  for (let i = 0; i < 5; i++) g.signIn('store', { pin: '000001', devices: [g.seats.store.device] }); assert.equal(g.signIn('store', { devices: [g.seats.store.device] }).code, 'LOCKED', 'wrong PINs are counted as before');
});

test('the portal opens while the slow phone still makes the key for work without internet, and a new PIN waits for it', async () => {
  const g = readyGoogle(), d = await W.device(browser, g, site.base + 'gate.html'); await d.ctx.addInitScript(() => { const key = SubtleCrypto.prototype.deriveKey; SubtleCrypto.prototype.deriveKey = async function (...x) { await new Promise(ok => setTimeout(ok, 2500)); return key.apply(this, x); }; });
  const p = await d.page(); p.setDefaultTimeout(9000); await p.reload(); const t = Date.now(); await W.signIn(p, g, 'gate'); await W.open(p); const took = Date.now() - t; assert.ok(took < 2200, 'open after ' + took + ' ms');
  assert.equal(await p.evaluate(() => window.BALSONS.session.offlineUntil()), 0); await W.until(p, async () => await window.BALSONS.session.offlineUntil() > Date.now());
  // locked in the middle of it: the box still gets ready, and the PIN opens the device without internet
  await p.evaluate(() => window.BALSONS.session.lock('person')); await p.waitForSelector('#in-pin'); await W.signIn(p, g, 'gate'); await W.open(p); await p.evaluate(() => window.BALSONS.session.lock('person')); await p.waitForSelector('#in-pin'); await p.waitForTimeout(2800);
  await d.net(false); await W.signIn(p, g, 'gate'); await W.open(p); assert.equal(await p.evaluate(() => window.BALSONS.session.me().offline), true); assert.deepEqual(d.errors, []); await d.ctx.close();
  const n = await W.device(browser, g, site.base + 'hr.html'), h = await n.page(); await W.signIn(h, g, 'hr'); await W.open(h); await W.settled(h);
  await h.evaluate(async ([a, b]) => { const k = SubtleCrypto.prototype.deriveKey; SubtleCrypto.prototype.deriveKey = async function (...x) { await new Promise(ok => setTimeout(ok, 600)); return k.apply(this, x); }; await window.BALSONS.session.changePin(a, b); }, [g.pins.hr, '739164']);
  await h.evaluate(() => window.BALSONS.session.lock('person')); await h.waitForSelector('#in-pin'); await n.net(false); await W.signIn(h, g, 'hr'); assert.match(await W.msg(h), /not correct/, 'the old PIN opens nothing'); await W.signIn(h, g, 'hr', '739164'); await W.open(h); await n.ctx.close();
});

test('a lock while the Gate fetches reserved numbers does no harm: no error, and the numbers stay on the device', async () => {
  const g = readyGoogle(), d = await W.device(browser, g, site.base + 'gate.html'); let given = []; await d.ctx.route(/script\.google\.com/, async r => { const body = r.request().postData(); if (!/"action":"reserveNumbers"/.test(body)) return r.fallback(); const reply = g.post(body); given = given.concat(reply.numbers || []); await new Promise(ok => setTimeout(ok, 700)); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(reply) }); }); const p = await d.page(); await W.signIn(p, g, 'gate'); await Promise.all([p.waitForRequest(r => /"action":"reserveNumbers"/.test(r.postData() || '')), W.open(p)]); await p.evaluate(() => window.BALSONS.session.lock('person')); await p.waitForSelector('#in-pin');
  const kept = () => p.evaluate(() => new Promise(ok => window.BALSONS.storage.tx('kv', 'readonly', s => { const v = s.get('numbers-2027:gate:CHL'); v.onsuccess = () => ok(v.result || []); })));
  for (let i = 0; i < 60 && !(await kept()).length; i++) await p.waitForTimeout(50); assert.ok(given.length >= 20); assert.deepEqual(await kept(), given); assert.deepEqual(d.errors, []); await d.ctx.close();
});

test('a portal that is locked while the Gate counts its paper numbers shows no error, and the numbers stay with their seat', async () => {
  const g = readyGoogle(), d = await W.device(browser, g, site.base + 'gate.html'), p = await d.page(); await W.signIn(p, g, 'gate'); await W.open(p); await W.settled(p); await W.until(p, async () => (await window.BALSONS.records.numbersLeft('CHL')).length >= 20);
  const r = await p.evaluate(async () => { const B = window.BALSONS, had = B.records.numbersLeft('CHL'), took = B.records.takeNumber('CHL'); B.session.lock('person'); return { locked: !B.session.me(), had: (await had).length, took: await took }; });
  assert.equal(r.locked, true); assert.ok(r.had >= 20); assert.ok(r.took); await p.waitForSelector('#in-pin'); await W.signIn(p, g, 'gate'); await W.open(p);
  assert.equal((await p.evaluate(() => window.BALSONS.records.numbersLeft('CHL'))).includes(r.took), false, 'a number is not given twice'); assert.deepEqual(d.errors, []); await d.ctx.close();
});

test('after an idle lock the news come before the note for the audit log, and the note still arrives', async () => {
  const g = readyGoogle(), d = await W.device(browser, g, site.base + 'store.html'), p = await d.page(); await W.signIn(p, g, 'store'); await W.open(p); await W.settled(p);
  const asked = []; p.on('request', r => { if (r.method() === 'POST') asked.push(JSON.parse(r.postData()).action); });
  await p.evaluate(() => window.BALSONS.session.lock('idle')); await p.waitForSelector('#in-pin'); await W.signIn(p, g, 'store'); await W.open(p); for (let i = 0; i < 200 && !asked.includes('logEvents'); i++) await p.waitForTimeout(30); await p.waitForTimeout(200);
  assert.ok(asked.indexOf('changes') !== -1 && asked.indexOf('changes') < asked.indexOf('logEvents'), asked.join()); assert.equal(g.table('Audit_Log').filter(r => r.action === 'LOCKED_IDLE').length, 1); assert.deepEqual(d.errors, []); await d.ctx.close();
});

test('an update loads only the files that changed, and the device then has the whole new release', async () => {
  const mark = b => createHash('sha256').update(b).digest('hex').slice(0, 10), own = await W.serve(), at = f => join(own.dir, f), g = readyGoogle(), d = await W.device(browser, g, own.base + 'gate.html'), p = await d.page();
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true)); await p.reload(); const got = []; own.server.on('request', q => got.push(q.url.split('?')[0].slice(1)));      // the sign-in pictures are kept only after a sign-in
  const old = readFileSync(at('store.js')), fresh = Buffer.concat([old, Buffer.from('\n// new\n')]), sw = readFileSync(at('sw.js'), 'utf8'), next = sw.replace(/(const VERSION = '[^']+)'/, "$1x'").replace(mark(old), mark(fresh)); assert.notEqual(next, sw);
  writeFileSync(at('store.js'), fresh); writeFileSync(at('sw.js'), next); await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await p.waitForFunction(() => /new version is ready/.test((document.querySelector('#bp-toast') || {}).textContent));
  assert.deepEqual(Array.from(new Set(got)).filter(f => !f.startsWith('signin/')).sort(), ['store.js', 'sw.js']);
  const full = await p.evaluate(async () => { const k = (await caches.keys()).find(x => /x$/.test(x)), c = await caches.open(k), l = await c.keys(); return [l.length, (await (await c.match(new URL('store.js', location.href).href)).text()).endsWith('// new\n')]; });
  assert.deepEqual(full, [Object.keys(JSON.parse(/const FILES = (\{[\s\S]*?\});/.exec(next)[1])).length, true]); await d.ctx.close(); own.server.close(); own.server.closeAllConnections();
});
