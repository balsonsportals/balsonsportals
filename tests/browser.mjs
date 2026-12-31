/* A browser device with the Google stand-in behind it, for the page tests. */
import http from 'node:http';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { assemble } from '../tools/assemble.mjs';

const GATEWAY = 'https://script.google.com/macros/s/TEST-ADDRESS/exec';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
export async function serve() {
  const dir = mkdtempSync(join(tmpdir(), 'site-'));
  assemble('TEST', dir, GATEWAY);
  const server = http.createServer((q, s) => { const p = join(dir, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!existsSync(p)) { s.writeHead(404).end(); return; } s.writeHead(200, { 'content-type': TYPES[extname(p)] || 'text/plain', 'cache-control': 'no-store' }).end(readFileSync(p)); });
  await new Promise(ok => server.listen(0, ok)); server.unref();   // a test that fails must not keep the whole run standing
  return { dir, server, base: `http://localhost:${server.address().port}/` };
}
export const startBrowser = () => chromium.launch(existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});

/** One device: its own storage, with a switch for the connection to Google. */
export async function device(browser, g, address, options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', ...options }), d = { ctx, online: true, dropReplies: 0, errors: [], outside: [], sent: 0 };
  await ctx.route(/^https?:\/\/(?!localhost)/, async r => {
    if (r.request().url() !== GATEWAY) { d.outside.push(r.request().url()); return r.abort(); }
    if (d.hold && /"action":"save"/.test(r.request().postData())) { const wait = d.hold; d.hold = null; await wait; return r.abort(); }
    if (!d.online) return r.abort();
    d.sent++;
    if (d.slow) for (const [what, ms] of Object.entries(d.slow)) if (r.request().postData().includes('"action":"' + what + '"')) await new Promise(ok => setTimeout(ok, ms));   // Google needs seconds, the stand-in none
    const reply = g.post(r.request().postData());
    if (d.dropNumbers && r.request().postData().includes('"series":"' + d.dropNumbers + '"')) { d.dropNumbers = ''; return r.abort(); }
    if (d.dropReplies > 0 && /"action":"save"/.test(r.request().postData())) { d.dropReplies--; return r.abort(); }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(reply) });
  });
  d.page = async () => { const p = await ctx.newPage(); p.on('pageerror', e => d.errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) d.errors.push(m.text()); }); await p.goto(address); return p; };
  d.net = async on => { d.online = on; await ctx.setOffline(!on); };
  return d;
}
export async function signIn(p, g, seat, pin = g.pins[seat], name = 'Test ' + seat) {
  await p.fill('#in-user', seat === 'admin' ? 'chief' : seat + '.desk'); await p.fill('#in-pin', pin); await p.fill('#in-name', name); await p.click('#bp-gate [type=submit]');
}
/** Waits until the portal is open after a sign-in. When it does not open, the failure says what the sign-in page showed (never the PIN), because a slow machine alone does not explain it. */
export const open = p => p.waitForSelector('#bp-state').catch(async e => {
  const seen = await p.evaluate(() => { const t = s => (document.querySelector(s) || {}).textContent, k = window.BALSONS && window.BALSONS.session, m = k && k.me(); return { address: location.href, message: t('.bp-msg'), button: t('.hd-go'), digits: document.querySelectorAll('.bp-dots .on').length, seat: m && m.seat, connected: k && k.connected(), helper: !!navigator.serviceWorker.controller, toast: t('#bp-toast') }; }).catch(x => x.message);
  e.message += '\nThe page showed: ' + JSON.stringify(seen); throw e;
});
/** Presses a step of a row. Rarer steps stand behind the key with three dots. */
export async function step(row, what) { const b = row.locator(what).first(); if (!await b.isVisible()) await row.locator('[data-rest]').first().click(); await b.click(); }
export const msg = p => p.waitForFunction(() => { const m = document.querySelector('#bp-gate .bp-msg'); return m && m.className === 'bp-msg' && m.textContent; }).then(h => h.jsonValue());
/** Waits for the first exchange with the server and for the drawing that follows it. The page draws 60 ms after new records, so its own later timer runs after that, also on a slow machine. */
export const settled = async p => { await p.waitForFunction(() => window.BALSONS.records.status().lastSync && !window.BALSONS.records.status().busy); await p.evaluate(() => new Promise(ok => setTimeout(ok, 100))); };
/** Waits until an answer of the page is true. waitForFunction does not wait for a promise, so it cannot be used for anything that is read from the storage. */
export async function until(p, read, arg, ms = 10000) { const end = Date.now() + ms; while (!await p.evaluate(read, arg)) { if (Date.now() > end) throw new Error('This did not become true in ' + ms + ' ms: ' + read); await p.waitForTimeout(50); } }
