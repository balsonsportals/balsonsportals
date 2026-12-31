/* The sign-in pages: 70 parts picture and 30 parts form, the lists of the two boxes, and the way into the portal. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as W from './browser.mjs';
import { readyGoogle } from './google-emulator.mjs';
import { isHelp } from '../tools/assemble.mjs';

const PAGES = { admin: ['index.html', 'Admin Portal'], hr: ['hr.html', 'HR Manager'], gate: ['gate.html', 'Gate Entry Manager'], store: ['store.html', 'Store Manager'], purchase: ['purchase.html', 'Purchase Manager'], expense: ['expense.html', 'Expense Manager'] };
let site, browser;
before(async () => { site = await W.serve(); browser = await W.startBrowser(); });
after(async () => { await browser.close(); site.server.close(); site.server.closeAllConnections(); });
const look = p => p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), f = r('.hd-form'), b = r('.hd-go'), box = document.querySelector('.hd-form'); return { see: r('.hd-see').width / innerWidth, top: f.top / innerHeight, side: Math.max(document.documentElement.scrollWidth - innerWidth, box.scrollWidth - box.clientWidth), under: b.bottom - innerHeight, title: document.querySelector('.hd-title').textContent, picture: document.querySelector('.hd-pic .all').naturalWidth }; });

test('every portal has its own picture and title, on a PC 70 to 30, on a phone 70 above and 30 below until the form is touched', async () => {
  const g = readyGoogle({ purchase: true });
  await Promise.all(Object.entries(PAGES).map(async ([seat, [page, title]]) => {
    for (const [w, h] of [[1366, 700], [1920, 1080]]) {
      const d = await W.device(browser, g, site.base + page, { viewport: { width: w, height: h } }), p = await d.page(); await p.waitForFunction(() => (document.querySelector('.hd-pic .all') || {}).naturalWidth); const l = await look(p);
      assert.ok(Math.abs(l.see - .7) < .01, seat + ' picture ' + l.see); assert.equal(l.title, title); assert.ok(l.picture > 1000); assert.ok(l.side <= 0 && l.under <= 0, seat + ' ' + w); assert.deepEqual(d.errors, []); assert.deepEqual(d.outside, []); await d.ctx.close();
    }
    const d = await W.device(browser, g, site.base + page, { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }), p = await d.page(); await p.waitForFunction(() => (document.querySelector('.hd-pic .all') || {}).naturalWidth);
    const closed = await look(p); assert.ok(closed.top > .62 && closed.top < .72, seat + ' phone ' + closed.top); await p.tap('.hd-pin'); await p.waitForTimeout(100); const open = await look(p); assert.ok(open.top < .5 && open.under <= 0 && open.side <= 0, seat + ' phone open');
    await p.tap('.hd-see', { position: { x: 100, y: 30 } }); await p.waitForTimeout(100); assert.ok(Math.abs((await look(p)).top - closed.top) < .01); assert.deepEqual(d.errors, []); await d.ctx.close();
  }));
});

test('until Admin has set names, the list holds who signed in on this device in this portal before, and a name can be taken off', async () => {
  const g = readyGoogle({ purchase: true }), d = await W.device(browser, g, site.base + 'store.html'), p = await d.page(), names = () => p.locator('#in-name-list .hd-one').allTextContents(); p.setDefaultTimeout(8000);
  await p.click('#in-name + .hd-open'); assert.deepEqual(await names(), []); assert.ok(!(await p.textContent('#bp-gate')).includes('store.desk'), 'a new device shows no username'); assert.equal(await p.inputValue('#in-user'), 'Store', 'but its seat');
  for (const n of ['First Person', 'Second Person', 'first person']) { await W.signIn(p, g, 'store', undefined, n); await W.open(p); await p.evaluate(() => window.BALSONS.session.lock('idle')); await p.waitForSelector('#bp-gate form'); }
  assert.match(await p.textContent('#bp-gate .bp-msg'), /Locked after/); assert.equal(await p.inputValue('#in-user'), 'store.desk'); assert.equal(await p.inputValue('#in-name'), 'first person');
  await p.click('#in-name + .hd-open'); assert.deepEqual(await names(), ['first person', 'Second Person']); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); assert.equal(await p.inputValue('#in-name'), 'Second Person');
  await p.click('#in-name + .hd-open'); await p.click('[aria-label="Remove first person from this list"]'); assert.deepEqual(await names(), ['Second Person']); await p.click('#in-name-list .hd-new'); await p.keyboard.type('New <b>Person</b>'); assert.equal(await p.inputValue('#in-name'), 'New <b>Person</b>');
  await p.fill('#in-pin', '000001'); await p.click('#bp-gate [type=submit]'); await W.msg(p); await p.reload(); await p.waitForSelector('#in-name'); await p.click('#in-name + .hd-open'); assert.deepEqual(await names(), ['Second Person'], 'a refused sign-in is not remembered');
  await p.goto(site.base + 'gate.html'); await p.waitForSelector('#in-name'); assert.equal(await p.inputValue('#in-name'), ''); assert.equal(await p.inputValue('#in-user'), 'Main Gate'); assert.ok(!/000001|\d{6}/.test(await p.evaluate(() => JSON.stringify(localStorage)).then(t => (t.match(/-people.*?\}\}/) || [''])[0]))); assert.deepEqual(d.errors, []); await d.ctx.close();
});

const ask = (g, more) => g.post({ action: 'ping', ...more });
test('the server gives the usernames and the persons on duty only to a device that has signed in to that seat, and all of them to a device of Admin', () => {
  const g = readyGoogle({ purchase: true }), set = (seat, people) => g.as('admin', 'saveSeat', { seat, people }); assert.ok(set('gate', [' Asha  Sample ', 'Bikash Sample', 'asha sample']).ok); assert.ok(set('store', ['Kavita Sample']).ok);
  assert.deepEqual(g.table('Seats').find(s => s.seat === 'gate').people, ['Asha Sample', 'Bikash Sample']); assert.match(g.table('Audit_Log').filter(a => a.action === 'SEAT_CHANGED').at(-2).detail, /persons on duty: Asha Sample, Bikash Sample/);
  assert.equal(ask(g).lists, undefined); assert.deepEqual(ask(g, { devices: [] }).lists, []); const gate = g.signIn('gate'); assert.deepEqual(gate.lists, [{ seat: 'gate', username: 'gate.desk', people: ['Asha Sample', 'Bikash Sample'], last: 'Test gate' }]);
  assert.deepEqual(ask(g, { devices: [gate.device] }).lists, gate.lists); for (const d of [{ id: gate.device.id, key: 'x'.repeat(64) }, { ...gate.device, id: 'a'.repeat(36) }, null, 'text']) assert.deepEqual(ask(g, { devices: [d] }).lists, [], JSON.stringify(d));
  const admin = g.signIn('admin'); assert.deepEqual(admin.lists.map(l => [l.seat, l.people.length]), [['admin', 0], ['hr', 0], ['gate', 2], ['store', 1], ['purchase', 0]]); assert.ok(!/pinHash|salt/i.test(JSON.stringify(admin.lists)));
  assert.ok(g.as('admin', 'saveSeat', { seat: 'gate', status: 'Disabled' }).ok); assert.deepEqual(ask(g, { devices: [gate.device] }).lists, [], 'a disabled seat offers nothing');
  assert.equal(g.as('store', 'saveSeat', { seat: 'store', people: ['Myself'] }).code, 'NOT_ALLOWED'); assert.match(set('hr', ['A']).error, /name of the person/); assert.match(set('hr', Array.from({ length: 31 }, (_, i) => 'Person ' + i)).error, /up to 30/); assert.ok(set('store', []).ok); assert.deepEqual(g.table('Seats').find(s => s.seat === 'store').people, []);
});

test('Admin sets the persons on duty, and the sign-in pages offer them with the real username, also without internet', async () => {
  const g = readyGoogle({ purchase: true }), ad = await W.device(browser, g, site.base + 'index.html'), a = await ad.page(); a.setDefaultTimeout(8000); await W.signIn(a, g, 'admin'); await W.open(a); await W.settled(a);
  await a.evaluate(() => { location.hash = 'seats'; }); await a.click('[data-seat=store] [data-do=people]'); for (const n of ['Asha Sample', 'Bikash Sample', 'asha sample']) { await a.fill('#sp-new', n); await a.click('#sp-add'); } assert.equal(await a.locator('#sp-list button').count(), 2);
  assert.ok(await a.locator('#sp-all option').count() > 0, 'names of workers are offered'); await a.fill('#sp-new', 'Third <b>Sample</b>'); await a.click('.bp-win [type=submit]'); await a.waitForFunction(() => /are saved/.test((document.querySelector('#bp-toast') || {}).textContent)); assert.match(await a.textContent('[data-seat=store] dl'), /Asha Sample, Bikash Sample, Third <b>Sample<\/b>/);
  const d = await W.device(browser, g, site.base + 'store.html'), p = await d.page(), box = id => p.inputValue('#' + id), all = async id => { await p.click('#' + id + ' + .hd-open'); const l = await p.locator('#' + id + '-list .hd-one').allTextContents(); await p.click('#' + id + ' + .hd-open'); return l; }, out = async () => { await p.evaluate(() => window.BALSONS.session.lock('idle')); await p.waitForSelector('#in-pin'); }; p.setDefaultTimeout(8000);
  await p.waitForTimeout(300); assert.deepEqual(await all('in-name'), [], 'a new device shows nobody'); await W.signIn(p, g, 'store', undefined, 'Night Helper'); await W.open(p); await p.evaluate(() => window.BALSONS.ui.person()); assert.equal(await p.locator('#p-name-l option').count(), 3); await out();
  assert.equal(await box('in-user'), 'store.desk'); assert.equal(await box('in-name'), 'Asha Sample', 'the first name is chosen when the last one is not in the list'); assert.deepEqual(await all('in-name'), ['Asha Sample', 'Bikash Sample', 'Third <b>Sample</b>']); assert.equal(await p.locator('#in-name-list .hd-off').count(), 0);
  await p.click('#in-name + .hd-open'); await p.click('#in-name-list .hd-one:nth-child(1) >> text=Bikash'); await p.fill('#in-pin', g.pins.store); await p.click('#bp-gate [type=submit]'); await W.open(p); assert.equal(g.table('Shifts').at(-1).operator, 'Bikash Sample'); await out(); assert.equal(await box('in-name'), 'Bikash Sample');
  // Admin changes the list and the username: the open page follows after it is opened again. A name that a person has typed stays.
  await a.click('[data-seat=store] [data-do=people]'); await a.click('[aria-label="Remove Bikash Sample"]'); await a.click('.bp-win [type=submit]'); await a.waitForFunction(() => /Asha Sample, Third/.test(document.querySelector('[data-seat=store] dl').textContent)); await a.click('[data-seat=store] [data-do=name]'); await a.fill('#se-user', 'main.store'); await a.click('.bp-win [type=submit]'); await a.waitForFunction(() => /main\.store/.test(document.querySelector('[data-seat=store] dl').textContent));
  await p.reload(); await p.waitForFunction(() => document.querySelector('#in-user') && document.querySelector('#in-user').value === 'main.store'); assert.equal(await box('in-name'), 'Asha Sample'); assert.deepEqual(await all('in-name'), ['Asha Sample', 'Third <b>Sample</b>']);
  await p.fill('#in-name', 'Somebody Else'); await p.evaluate(() => window.BALSONS.signin.fresh()); assert.equal(await box('in-name'), 'Somebody Else');
  await d.net(false); await p.evaluate(() => { window.BALSONS.signin.fresh(); }); assert.deepEqual(await all('in-user'), ['main.store', 'Admin']); assert.deepEqual(d.errors, []); assert.deepEqual(ad.errors, []); await d.ctx.close();
  // On the device of Admin every portal has its list, and the names follow the username.
  await a.evaluate(() => window.BALSONS.session.lock('idle')); await a.goto(site.base + 'store.html'); await a.waitForSelector('#in-user'); await a.click('#in-user + .hd-open'); assert.deepEqual(await a.locator('#in-user-list .hd-one').allTextContents(), ['main.store', 'chief']); await a.click('#in-user-list >> text=main.store'); await a.click('#in-name + .hd-open'); assert.equal(await a.locator('#in-name-list .hd-one').count(), 2); await a.click('#in-name-list >> text=Asha');
  await a.click('#in-user + .hd-open'); await a.click('#in-user-list >> text=chief'); assert.notEqual(await a.inputValue('#in-name'), 'Asha Sample', 'the name goes with the seat'); await a.goto(site.base + 'expense.html'); await a.waitForSelector('#in-user'); assert.equal(await a.inputValue('#in-user'), 'chief'); await ad.ctx.close();
});

test('after the sign-in the portal can be used at once, while the picture goes away over it', async () => {
  const g = readyGoogle({ purchase: true }), d = await W.device(browser, g, site.base + 'gate.html', { reducedMotion: 'no-preference' }), p = await d.page(); p.setDefaultTimeout(8000); await W.signIn(p, g, 'gate'); await W.open(p);
  assert.equal(await p.locator('.hd.open[inert]').count(), 1); assert.equal(await p.locator('#bp-gate, #in-pin').count(), 0); assert.equal(await p.evaluate(() => { const e = document.elementFromPoint(640, 400); return !!e.closest('.hd'); }), false);
  await p.waitForSelector('.hd', { state: 'detached', timeout: 4000 }); await p.evaluate(() => window.BALSONS.session.lock('idle')); await p.waitForSelector('#in-pin'); assert.equal(await p.locator('.hd').count(), 1); assert.deepEqual(d.errors, []); await d.ctx.close();
});

test('nobody types a username or a name: a new phone needs only the PIN, and the names are given only after the right one', async () => {
  const g = readyGoogle({ purchase: true }); g.as('admin', 'saveSeat', { seat: 'store', people: ['Asha Sample', 'Bikash Sample'] });
  const bad = g.post({ action: 'signIn', username: 'store', pin: '000001', operator: '' }), good = g.post({ action: 'signIn', username: 'store', pin: g.pins.store, operator: '' });
  assert.equal(bad.ok, false); assert.ok(!JSON.stringify(bad).includes('Asha')); assert.deepEqual(good.choose.people, ['Asha Sample', 'Bikash Sample']); assert.ok(!good.session && !good.device && !good.deviceLock && !good.config, 'and it is not signed in');
  assert.match(g.post({ action: 'signIn', username: 'store', pin: g.pins.gate, operator: '' }).error, /not correct/); assert.equal(g.as('admin', 'saveSeat', { seat: 'store', username: 'expense' }).ok, false, 'the name of another department is no username');
  const d = await W.device(browser, g, site.base + 'store.html', { viewport: { width: 393, height: 780 }, isMobile: true, hasTouch: true }), p = await d.page(), box = id => p.inputValue('#' + id), press = async pin => { for (const k of pin) await p.tap('[data-key="' + k + '"]'); }; p.setDefaultTimeout(8000);
  await p.waitForSelector('#in-user'); assert.equal(await box('in-user'), 'Store'); assert.equal(await box('in-name'), ''); await p.tap('.hd-pin'); await press('000001'); await p.tap('#bp-gate [type=submit]'); assert.match(await W.msg(p), /not correct/); assert.equal(await box('in-name'), '');
  await press(g.pins.store); await p.tap('#bp-gate [type=submit]'); await p.waitForSelector('.bp-msg.ok >> text=PIN is right'); assert.equal(await box('in-user'), 'store.desk'); assert.equal(await box('in-name'), 'Asha Sample'); assert.equal(await p.locator('.bp-dots .on').count(), 6, 'the PIN stays');
  await p.tap('#in-name'); await p.tap('#in-name-list >> text=Bikash'); await p.tap('#bp-gate [type=submit]'); await W.open(p); assert.equal(g.table('Shifts').at(-1).operator, 'Bikash Sample');
  await p.evaluate(() => window.BALSONS.session.lock('idle')); await p.waitForSelector('#in-pin'); assert.equal(await box('in-user'), 'store.desk'); assert.equal(await box('in-name'), 'Bikash Sample'); await p.tap('#in-user'); assert.deepEqual(await p.locator('#in-user-list button').allTextContents(), ['store.desk', 'Admin']); await d.ctx.close();
  g.as('admin', 'saveSeat', { seat: 'hr', people: ['Only Person'] }); const h = await W.device(browser, g, site.base + 'hr.html'), o = await h.page(); await o.fill('#in-pin', g.pins.hr); await o.click('#bp-gate [type=submit]'); await W.open(o); assert.equal(g.table('Shifts').at(-1).operator, 'Only Person', 'one name needs no choice'); await h.ctx.close();
  // Admin on a new device: also only the PIN. The last name of Admin stands there, because no list was set. On the page of a department Admin is chosen from the list, and the next one finds the department again.
  const e = await W.device(browser, g, site.base + 'index.html'), a = await e.page(); a.setDefaultTimeout(8000); await a.waitForSelector('#in-user'); assert.equal(await a.inputValue('#in-user'), 'Admin'); await a.fill('#in-pin', g.pins.admin); await a.click('#bp-gate [type=submit]'); await a.waitForSelector('.bp-msg.ok >> text=PIN is right'); assert.ok((await a.inputValue('#in-name')).length > 1); await a.click('#bp-gate [type=submit]'); await W.open(a);
  await a.evaluate(() => window.BALSONS.session.lock('idle')); for (const [page, name] of [['gate', 'gate.desk'], ['expense', 'chief']]) { await a.goto(site.base + page + '.html'); await a.waitForFunction(n => (document.querySelector('#in-user') || {}).value === n, name); }
  await a.goto(site.base + 'gate.html'); await a.click('#in-user + .hd-open'); await a.click('#in-user-list >> text=chief'); await a.fill('#in-pin', g.pins.admin); await a.click('#bp-gate [type=submit]'); await W.open(a); await a.evaluate(() => window.BALSONS.session.lock('idle')); await a.waitForSelector('#in-pin'); assert.equal(await a.inputValue('#in-user'), 'gate.desk');
  assert.deepEqual(d.errors, []); assert.deepEqual(e.errors, []); await e.ctx.close();
});

test('a slow device does not lock itself for idle time while the sign-in is still going on', async () => {
  const g = readyGoogle(), d = await W.device(browser, g, site.base + 'store.html'); await d.ctx.addInitScript(() => {
    const every = window.setInterval, key = SubtleCrypto.prototype.deriveKey; window.setInterval = (f, ms, ...x) => every(f, ms === 10000 ? 50 : ms, ...x);      // the look at the idle time comes all the time
    SubtleCrypto.prototype.deriveKey = async function (...x) { await new Promise(ok => setTimeout(ok, 700)); return key.apply(this, x); };                       // and the key of the PIN needs long
  });
  const p = await d.page(); p.setDefaultTimeout(8000); await p.reload(); await W.signIn(p, g, 'store'); await W.open(p); await p.waitForTimeout(300); assert.equal(await p.locator('#in-pin').count(), 0);
  // The next morning: the last touch was 14 hours ago. With internet and without.
  for (const net of [true, false]) { await p.evaluate(() => window.BALSONS.session.lock('user')); await p.waitForSelector('#in-pin'); await d.net(net); await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (/-active$/.test(k)) localStorage.setItem(k, String(Date.now() - 14 * 3600000)); }); await W.signIn(p, g, 'store'); await W.open(p); await p.waitForTimeout(300); assert.equal(await p.locator('#in-pin').count(), 0); }
  assert.deepEqual(d.errors, []); await d.ctx.close();
});

test('the pictures are small, and a device keeps only the picture of its own portal', () => {
  for (const seat of Object.keys(PAGES)) for (const [f, most] of [[seat + '.webp', 270000], [seat + '-phone.webp', 110000]]) { const at = join(site.dir, 'signin', f); assert.ok(existsSync(at), f); assert.ok(statSync(at).size < most, f); assert.ok(isHelp('signin/' + f)); }
  assert.ok(isHelp('signin/gate-barrier.webp')); assert.ok(!isHelp('signin/mark.webp') && !isHelp('signin/word.webp'));
});
