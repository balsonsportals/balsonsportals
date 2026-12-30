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

test('the lists offer only who signed in on this device in this portal before, and a name can be taken off', async () => {
  const g = readyGoogle({ purchase: true }), d = await W.device(browser, g, site.base + 'store.html'), p = await d.page(), names = () => p.locator('#in-name-list .hd-one').allTextContents(); p.setDefaultTimeout(8000);
  await p.click('#in-name + .hd-open'); assert.deepEqual(await names(), []); assert.ok(!(await p.textContent('#bp-gate')).includes('store.desk'), 'a new device shows no username');
  for (const n of ['First Person', 'Second Person', 'first person']) { await W.signIn(p, g, 'store', undefined, n); await W.open(p); await p.evaluate(() => window.BALSONS.session.lock('idle')); await p.waitForSelector('#bp-gate form'); }
  assert.match(await p.textContent('#bp-gate .bp-msg'), /Locked after/); assert.equal(await p.inputValue('#in-user'), 'store.desk'); assert.equal(await p.inputValue('#in-name'), 'first person');
  await p.click('#in-name + .hd-open'); assert.deepEqual(await names(), ['first person', 'Second Person']); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); assert.equal(await p.inputValue('#in-name'), 'Second Person');
  await p.click('#in-name + .hd-open'); await p.click('[aria-label="Remove first person from this list"]'); assert.deepEqual(await names(), ['Second Person']); await p.click('#in-name-list .hd-new'); await p.keyboard.type('New <b>Person</b>'); assert.equal(await p.inputValue('#in-name'), 'New <b>Person</b>');
  await p.fill('#in-pin', '000001'); await p.click('#bp-gate [type=submit]'); await W.msg(p); await p.reload(); await p.waitForSelector('#in-name'); await p.click('#in-name + .hd-open'); assert.deepEqual(await names(), ['Second Person'], 'a refused sign-in is not remembered');
  await p.goto(site.base + 'gate.html'); await p.waitForSelector('#in-name'); assert.equal(await p.inputValue('#in-name'), ''); assert.equal(await p.inputValue('#in-user'), ''); assert.ok(!/000001|\d{6}/.test(await p.evaluate(() => JSON.stringify(localStorage)).then(t => (t.match(/-people.*?\}\}/) || [''])[0]))); assert.deepEqual(d.errors, []); await d.ctx.close();
});

test('after the sign-in the portal can be used at once, while the picture goes away over it', async () => {
  const g = readyGoogle({ purchase: true }), d = await W.device(browser, g, site.base + 'gate.html', { reducedMotion: 'no-preference' }), p = await d.page(); p.setDefaultTimeout(8000); await W.signIn(p, g, 'gate'); await W.open(p);
  assert.equal(await p.locator('.hd.open[inert]').count(), 1); assert.equal(await p.locator('#bp-gate, #in-pin').count(), 0); assert.equal(await p.evaluate(() => { const e = document.elementFromPoint(640, 400); return !!e.closest('.hd'); }), false);
  await p.waitForSelector('.hd', { state: 'detached', timeout: 4000 }); await p.evaluate(() => window.BALSONS.session.lock('idle')); await p.waitForSelector('#in-pin'); assert.equal(await p.locator('.hd').count(), 1); assert.deepEqual(d.errors, []); await d.ctx.close();
});

test('the pictures are small, and a device keeps only the picture of its own portal', () => {
  for (const seat of Object.keys(PAGES)) for (const [f, most] of [[seat + '.webp', 270000], [seat + '-phone.webp', 110000]]) { const at = join(site.dir, 'signin', f); assert.ok(existsSync(at), f); assert.ok(statSync(at).size < most, f); assert.ok(isHelp('signin/' + f)); }
  assert.ok(isHelp('signin/gate-barrier.webp')); assert.ok(!isHelp('signin/mark.webp') && !isHelp('signin/word.webp'));
});
