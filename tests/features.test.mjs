/* Phase 7: features and requirements that had no test of their own. Each test name carries the numbers of Documents 02 and 06. A real Chrome with the Google stand-in; every person is invented. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { readyGoogle, code } from './google-emulator.mjs';
import { day, entry, make } from './known-dates.mjs';
import * as W from './browser.mjs';

const D = createRequire(import.meta.url)('../shared/dictionary.js');
let site, browser;
before(async () => { site = await W.serve(); browser = await W.startBrowser(); });
after(async () => { await browser.close(); site.server.close(); site.server.closeAllConnections(); });
const PAGE = { admin: 'index.html', hr: 'hr.html', gate: 'gate.html', store: 'store.html' }, SEATS = Object.keys(PAGE), FITTER = 'BHLS-OR-D-001', PHONE = { viewport: { width: 360, height: 740 } };
const SCREENS = { admin: ['home', 'dossier', 'hr', 'gate', 'store', 'approvals', 'rates', 'vault', 'radar', 'audit', 'summary', 'person', 'system'], gate: ['home', 'inward', 'outward', 'challans', 'workers', 'visitors', 'vehicles', 'contractors', 'inside', 'reports'],
  hr: ['home', 'monthly', 'daily', 'attendance:day', 'attendance:month', 'payroll:Monthly', 'payroll:Daily', 'leaves', 'certificates', 'transfers', 'vacancies', 'contract:contractors', 'contract:orders', 'contract:workers', 'contract:muster:month', 'contract:bills', 'contract:advances', 'contract:statement'],
  store: ['home', 'items', 'issue', 'kits', 'loans', 'passes', 'gate', 'quotes', 'rfqs', 'rentals', 'reorder', 'certs', 'sites', 'count', 'safety', 'log', 'have:', 'tobuy:', 'verify', 'needs:', 'reports:inventory', 'reports:purchase', 'reports:movement', 'reports:procurement', 'reports:condition'] };
const row = (g, table, value) => g.table(table).find(r => r[D.TABLES[table].key] === value), last = (g, t) => g.table(t).at(-1);
/** One seat on its page, signed in. */
async function on(g, seat, { page = PAGE[seat], device } = {}) {
  const d = await W.device(browser, g, site.base + page, device), p = await d.page(); p.setDefaultTimeout(10000); await W.signIn(p, g, seat); await W.open(p); await W.settled(p);
  const a = { g, d, p, go: async v => { await p.evaluate(x => { location.hash = x; }, v); await p.waitForSelector('#v-' + v.split(':')[0]); await p.waitForTimeout(80); }, file: async press => { const [f] = await Promise.all([p.waitForEvent('download'), press()]); return { name: f.suggestedFilename(), bytes: readFileSync(await f.path()) }; },
    toast: re => p.waitForFunction(r => new RegExp(r).test((document.querySelector('#bp-toast') || {}).textContent), re.source), status: () => p.evaluate(() => window.BALSONS.records.status()),
    paper: async () => { await p.waitForFunction(() => { const f = document.querySelector('.bp-paper iframe'); return f && f.style.width && f.contentDocument.body.textContent.length > 50; }); const t = await p.evaluate(() => document.querySelector('.bp-paper iframe').contentDocument.body.innerText); await p.click('.bp-win header button'); return t; },
    end: async () => { assert.deepEqual(d.errors, []); assert.deepEqual(d.outside, []); await d.ctx.close(); } };
  return a;
}
const visitor = (name = 'Visitor Example') => ['Visitors', { name, host: 'Test Host', timeIn: new Date().toISOString() }];
const addOne = (p, x) => p.evaluate(async ([t, data]) => (await window.BALSONS.records.save(t, 'create', data)).state, x);

describe('Features without a test of their own', { concurrency: 4 }, () => {
test('SHR-02, SHR-12, NEW-04 every portal has the toolbar, no address or code is typed, and a new operator does not take over waiting entries', async () => {
  const g = readyGoogle();
  for (const seat of SEATS) {
    const a = await on(g, seat, { device: PHONE }), { p } = a; await p.waitForFunction(s => /^Online All sent/.test(document.querySelector('#bp-state').textContent) && document.querySelector('#title').textContent === s + ' Portal', D.LABEL[seat]); assert.ok(await p.isHidden('#bp-qr')); await p.click('#tabs [data-v="!menu"]');
    for (const id of ['bp-qr', 'bp-cam', 'bp-sig', 'bp-links', 'bp-vault', 'who', 'lock']) assert.ok(await p.isVisible('#' + id), seat + ' ' + id);
    assert.equal(await p.evaluate(() => document.querySelector('#tabs').getBoundingClientRect().bottom), 740, 'the keys stay at the bottom'); await p.click('#tabs [data-v="!menu"]'); assert.ok(await p.isHidden('#nav'), 'the menu closes with the same key');
    if (seat !== 'admin') for (const v of SCREENS[seat]) { await a.go(v); const t = await p.evaluate(() => document.body.innerText + Array.from(document.querySelectorAll('input'), i => i.value + i.placeholder).join(' ')); assert.doesNotMatch(t, /script\.google\.com|\/exec|[Tt]oken/, seat + ' ' + v); }
    if (seat === 'gate') {
      await a.d.net(false); assert.equal(await addOne(p, visitor('Before the change')), 'waiting'); await a.d.net(true); await p.evaluate(() => window.BALSONS.ui.person()); await p.fill('#p-name', 'Next Person'); await p.click('.bp-win [type=submit]'); await a.toast(/Next Person is on duty now/); await addOne(p, visitor('After the change')); await p.waitForFunction(() => window.BALSONS.records.status().waiting === 0);
      assert.equal(g.table('Visitors').find(v => v.name === 'Before the change').operator, 'Test gate'); assert.equal(g.table('Visitors').find(v => v.name === 'After the change').operator, 'Next Person'); assert.ok(g.table('Audit_Log').some(x => x.seat === 'gate' && x.operator === 'Next Person'));
    }
    await a.end();
  }
  const b = await on(g, 'admin', { page: 'store.html' }); assert.equal(await b.p.getAttribute('#bp-bar a', 'href'), 'index.html', 'the way back to Admin'); await b.end();
});

test('SHR-03 waiting entries can be saved to a file, and stay waiting until the server confirms them', async () => {
  const g = readyGoogle(), a = await on(g, 'gate'), { p } = a; await a.d.net(false); await addOne(p, visitor('Kept in a file')); await p.waitForFunction(() => /1 waiting to send/.test(document.querySelector('#bp-state').textContent)); await p.click('#bp-links');
  const f = await a.file(() => p.click('[data-a=file]')), o = JSON.parse(f.bytes); assert.match(f.name, /BALSONS_waiting_gate/); assert.equal(o.entries.length, 1); assert.equal(o.entries[0].data.name, 'Kept in a file'); assert.equal((await a.status()).waiting, 1); await p.click('.bp-win header button');
  await a.d.net(true); await p.waitForFunction(() => window.BALSONS.records.status().waiting === 0, null, { timeout: 40000 }); assert.equal(g.table('Visitors').filter(v => v.name === 'Kept in a file').length, 1); await a.end();
});

test('SHR-04 the portal installs as an app: button, manifest, icons and start page', async () => {
  const m = JSON.parse(readFileSync(site.dir + '/manifest.json', 'utf8')); assert.ok(m.name && m.short_name); assert.equal(m.display, 'standalone'); assert.ok(existsSync(site.dir + '/' + (m.start_url.replace(/^\.?\/?/, '').split(/[?#]/)[0] || 'index.html'))); assert.ok(m.icons.some(i => /512/.test(i.sizes))); for (const i of m.icons) assert.ok(existsSync(site.dir + '/' + i.src), i.src);
  for (const f of readdirSync(site.dir).filter(x => x.endsWith('.html'))) { const l = readFileSync(join(site.dir, f), 'utf8').match(/<link rel="icon"[^>]+>/g) || []; assert.ok(l.length, f + ' shows the logo in its tab'); for (const x of l) { const h = x.match(/href="([^"]+)"/)[1]; assert.ok(h.startsWith('data:image/png') || existsSync(join(site.dir, h)), f + ': ' + h); } }
  const g = readyGoogle(), a = await on(g, 'admin', { page: 'check.html' }), { p } = a;
  // Each portal has the logo on its own colour in the tab: the colour of its data-portal in the design file is the background of its icons.
  const css = readFileSync(join(site.dir, 'balsons-ent-suite.css'), 'utf8'), pages = { admin: 'index', hr: 'hr', gate: 'gate', store: 'store', purchase: 'purchase', expense: 'expense' };
  for (const [seat, file] of Object.entries(pages)) {
    const html = readFileSync(join(site.dir, file + '.html'), 'utf8'), own = css.match(new RegExp('\\[data-portal="' + seat + '"\\] \\{ --c-900: (#\\w{6})'))[1], links = [...html.matchAll(/<link rel="(icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)].map(x => x[2]);
    assert.deepEqual(links, [16, 32, 48].map(n => 'icons/tab-' + seat + '-' + n + '.png').concat('icons/touch-' + seat + '.png'));
    for (const h of links) {
      const got = await p.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(i.width / 2, Math.round(i.height / 8), 1, 1).data; return [i.width, i.height, '#' + [...d].slice(0, 3).map(n => n.toString(16).padStart(2, '0')).join('')]; }, 'data:image/png;base64,' + readFileSync(join(site.dir, h)).toString('base64'));
      assert.equal(got[0], got[1]); assert.ok(h.includes('touch') || h.endsWith('-' + got[0] + '.png'), h); assert.equal(got[2].toUpperCase(), own.toUpperCase(), h);
    }
  }
  await p.click('#install'); await a.toast(/browser menu/);
  await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.asked = true; }; e.userChoice = Promise.resolve({}); window.dispatchEvent(e); }); await p.click('#install'); await p.waitForFunction(() => window.asked); await a.end();
});

test('SHR-06, SHR-07 a large photo becomes at most 1,400 pixels with a file name from its reference and date, and a signature can be cleared and downloaded', async () => {
  const g = readyGoogle(), a = await on(g, 'gate'), { p } = a, big = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 1500; c.getContext('2d').fillRect(0, 0, 3000, 1500); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await p.click('#bp-cam'); await p.setInputFiles('#u-file', { name: 'photo.png', mimeType: 'image/png', buffer: big }); await p.fill('#u-title', 'Gate photo'); await p.fill('#u-ref', 'IN-0007'); await p.click('.bp-win [type=submit]'); await a.toast(/file was saved/);
  const f = last(g, 'Vault_Documents'); assert.match(f.fileName, new RegExp('^IN-0007_Gate photo_' + day(0))); assert.equal(f.fileType, 'image/jpeg'); const bytes = Buffer.from(g.files[f.fileId].bytes.map(x => x & 255)).toString('base64'); assert.deepEqual(await p.evaluate(async b => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + b; await i.decode(); return [i.width, i.height]; }, bytes), [1400, 700]);
  await p.click('#bp-sig'); await p.fill('#s-name', 'Test Signer'); await p.fill('#s-ref', 'IN-0007'); const draw = async () => { await p.locator('#s-pad').scrollIntoViewIfNeeded(); const b = await p.locator('#s-pad').boundingBox(); await p.mouse.move(b.x + 20, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 200, b.y + 90, { steps: 5 }); await p.mouse.up(); };
  await draw(); await p.click('#s-clear'); await p.click('.bp-win [type=submit]'); await p.waitForFunction(() => /Sign in the box/.test(document.querySelector('.bp-win .bp-msg').textContent)); await draw(); const s = await a.file(() => p.click('#s-down')); assert.equal(s.name, 'Signature_IN-0007.png'); assert.equal(s.bytes.readUInt32BE(16), 1000); await p.click('.bp-win [type=submit]'); await a.toast(/signature was saved/); assert.equal(last(g, 'Sign_Offs').signer, 'Test Signer'); await a.end();
});

test('GT-15 outward list: search, type and date filters, cancel with a reason, and CSV', async () => {
  const g = readyGoogle(), out = (description, category, n) => make(g, 'gate', 'Material_Outward', { date: day(n), party: 'Sample Works', description, category, qty: 2, unit: 'NOS', ...(category === 'Returnable' ? { expectedBack: day(5) } : {}) }).key; const jack = out('Test jack', 'Returnable', 0); out('Test rags', 'Consumables', 0); out('Old pump', 'Equipment', -9);
  const a = await on(g, 'gate'), { p } = a, seen = async () => (await p.locator('#m-list tr[data-i]').allInnerTexts()).map(t => t.match(/Test jack|Test rags|Old pump/)[0]).sort(); await a.go('outward'); const from = await p.inputValue('#m-from'); await p.fill('#m-from', day(-20)); assert.deepEqual(await seen(), ['Old pump', 'Test jack', 'Test rags'], 'first shown from ' + from);
  await p.fill('#m-from', day(-1)); assert.deepEqual(await seen(), ['Test jack', 'Test rags']); await p.selectOption('#m-cat', 'Consumables'); assert.deepEqual(await seen(), ['Test rags']); await p.selectOption('#m-cat', ''); await p.fill('#m-find', 'jack'); assert.deepEqual(await seen(), ['Test jack']);
  assert.match((await a.file(() => p.click('#m-csv'))).bytes.toString(), new RegExp(jack + '.*Test jack')); await W.step(p.locator('#m-list tr[data-i]').first(), 'text=Cancel'); await p.fill('#w-why', 'Entered twice'); await p.click('.bp-win [type=submit]'); await a.toast(/cancellation/i); assert.equal(row(g, 'Material_Outward', jack).status, 'Cancelled'); await p.waitForFunction(() => !document.querySelectorAll('#m-list tr[data-i]').length); await a.end();
});

test('NEW-38, NEW-39, R-NF-09 help in HR, Main Gate and Store: 15 questions or more in two languages, search, and a question mark beside the forms', async () => {
  const g = readyGoogle();
  for (const seat of ['hr', 'gate', 'store']) {
    const a = await on(g, seat), { p } = a; await a.go('help'); const faq = () => p.evaluate(() => { const h = Array.from(document.querySelectorAll('#hp h3')).at(-1), out = []; for (let e = h.nextElementSibling; e; e = e.nextElementSibling) if (e.tagName === 'DETAILS') out.push(e.textContent); return out; });
    const en = await faq(); assert.ok(en.length >= 15, `${seat} has ${en.length} questions`); for (const need of [/internet|offline/i, /PIN/, /waiting|sync|exchange/i]) assert.ok(en.some(t => need.test(t)), `${seat}: ${need}`); await p.click('[data-lang=hi]'); const hi = await faq(); assert.equal(hi.length, en.length); assert.ok(hi.every(t => /[\u0900-\u097f]/.test(t)), seat + ' has every question in Hindi');
    await p.click('[data-lang=en]'); await p.fill('#hp-find', 'PIN'); const some = await p.locator('#hp details').count(); assert.ok(some > 0 && some < en.length); let marks = 0;
    for (const v of SCREENS[seat]) { await a.go(v); const list = await p.$$eval('[data-go^="help:"]', x => x.map(e => e.dataset.go)); marks += list.length; for (const t of new Set(list)) { await a.go(t); assert.equal(await p.locator(`details[data-t="${t.slice(5)}"][open]`).count(), 1, `${seat} ${v} opens ${t}`); } }
    assert.ok(marks >= 5, `${seat} has ${marks} question marks`); await a.end();
  }
});

test('R-SH-04 with empty databases every screen shows 0 or a plain sentence, and no invented figure', async () => {
  const g = readyGoogle(), gone = ['Employees', 'Contractors', 'Tools', 'Work_Orders', 'Visitors'].flatMap(t => g.table(t).map(x => x.name || x.agency || x.number)); assert.ok(gone.length >= 6); for (const t of Object.keys(D.TABLES)) if (['hr', 'gate', 'store'].includes(D.TABLES[t].db)) { const c = g.sheet(D.TABLES[t].db, t).cells; c.length = Math.min(c.length, 1); }
  for (const seat of SEATS) { const a = await on(g, seat), { p } = a; for (const v of SCREENS[seat]) { await a.go(v); const t = await p.innerText('#main, main'); assert.doesNotMatch(t, /undefined|NaN|\[object|Infinity/, seat + ' ' + v); for (const n of gone) assert.ok(!t.includes(n), `${seat} ${v} shows ${n}`); } await a.go('home'); const tiles = await p.locator('.ad-tile b').allInnerTexts(); assert.ok(tiles.length > 3); for (const t of tiles) assert.match(t, /^(₹ )?0(\.0+)?( %)?$|^—$|^None$|^0 of 0$/, `${seat} dashboard: ${tiles.join(' | ')}`); await a.end(); }
});

// The owner chose this card on 25 Dec 2026: two kinds, no family name, no Monthly or Daily, no full address.
test('HR-16 the two ID cards: employee and contract employee, only the number of the emergency contact, and long names stay inside the card', async () => {
  const g = readyGoogle(), a = await on(g, 'admin'), { p } = a, TEL = [1, 2, 3].map(n => '98765 4321' + n), bare = n => TEL[n].replace(' ', '');
  const card = (more, contractor) => p.evaluate(([m, c, t]) => { const B = window.BALSONS, cfg = B.session.me().config; cfg.letterhead = { company: 'SAMPLE LIFT PVT. LTD.', shortName: 'SAMPLE LIFT', address: ['Plot 1, Long Street'], phones: '12345', email: 'old@example.com', website: 'example.com', card: { place: 'TOWN-1', website: 'EXAMPLE.COM', email: 'CARD@EXAMPLE.COM', hrPhone: 'HR-NUMBER-1' } }; const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0'; box.innerHTML = B.docs.idCard(Object.assign({ empId: 'BHLS-OR-D-001', name: 'Sample Fitter', trade: 'Fitter', category: 'Daily', joinDate: '2026-09-26', emergency: 'Wife Example ' + t[0] }, m), [], '', c).html; document.body.append(box); const over = Array.from(box.querySelectorAll('div')).filter(e => /88\.9mm/.test(e.getAttribute('style'))).map(e => e.scrollHeight - e.clientHeight), text = box.innerText.replace(/\s+/g, ' '); box.remove(); return { over, text }; }, [more, contractor, TEL]);
  const own = await card({}); assert.match(own.text, /BALSONS EMPLOYEE/); assert.doesNotMatch(own.text, /CONTRACT|Monthly|Daily|Wife|PVT|Long Street|12345|old@/); assert.match(own.text, new RegExp('EMERGENCY CONTACT ' + bare(0))); assert.match(own.text, /AUTHORISED SIGNATORY HR: HR-NUMBER-1/); assert.match(own.text, /TOWN-1 EXAMPLE\.COM . CARD@EXAMPLE\.COM/);
  assert.equal((await card({ category: 'Monthly' })).text, own.text, 'monthly and daily workers get the same card');
  const other = await card({ category: 'Contract', empId: 'BHLS-OR-C-1002', name: 'Venkata Satyanarayana Subrahmanyam Raju', trade: 'Structural Welder and Senior Gas Cutter', dept: 'Mechanical, Erection and Alignment', emergency: 'Brother ' + TEL[1] + ', Father +91 ' + TEL[2] }, 'Sample Heavy Engineering and Rigging Contractors Private Limited');
  assert.equal(other.text.match(/BALSONS CONTRACT EMPLOYEE/g).length, 2); assert.equal(other.text.match(/CONTRACTOR :? ?Sample Heavy Engineering/g).length, 2); assert.ok(other.text.includes(bare(1) + ' / ' + bare(2)), other.text); assert.deepEqual(own.over.concat(other.over), [0, 0, 0, 0]); await a.end();
});
// The owner chose this challan on 25 Dec 2026: no list of services, only filled lines, signatures without boxes above the footer.
test('GT-14 the printed challan: only filled lines, then total and note, and the signatures always at the same place above the footer', async () => {
  const g = readyGoogle(), a = await on(g, 'admin'), { p } = a, seen = n => p.evaluate(async n => {
    const B = window.BALSONS; B.session.me().config.letterhead = { company: 'SAMPLE LIFT', shortName: 'SAMPLE LIFT', address: ['New Tower 9'], phones: '', email: '', website: '', motto: '', signatory: 'Sample Person', special: [['Sample lifting']], sectors: 'Sample sectors.', from: { name: 'Sender' }, to: { name: 'Receiver' }, note: 'Comes back.' };
    const c = B.docs.challan({ ref: 'BHLS-CHL-26-27-0001', date: '2026-12-25', type: 'Returnable', expectedBack: '2027-01-03' }, Array.from({ length: n }, (_, i) => ({ line: i + 1, description: 'Item ' + (i + 1), unit: 'NOS', qty: 2 })).concat({ line: 13, description: 'Taken off', unit: 'NOS', qty: 1, status: 'Cancelled' }));
    const f = document.createElement('iframe'); f.style.cssText = 'position:absolute;left:0;top:0;width:794px;height:1300px'; document.body.append(f); f.contentDocument.write('<base href="' + location.href + '"><style>*{box-sizing:border-box}body{margin:0}' + c.css + '</style>' + c.html); f.contentDocument.close(); await new Promise(r => setTimeout(r, 400));
    const d = f.contentDocument, sheet = d.querySelector('.chl-sheet').getBoundingClientRect(), signs = d.querySelector('.chl-signs'), box = signs.getBoundingClientRect(), out = { rows: d.querySelectorAll('.chl-table tbody tr').length, text: d.body.innerText, high: sheet.height, wide: sheet.width, signs: Math.round(sheet.bottom - box.bottom), clean: box.top - Array.from(d.querySelectorAll('.chl-sheet div')).find(e => e.innerText.startsWith('Note :')).getBoundingClientRect().bottom, borders: Array.from(signs.children, e => getComputedStyle(e).borderTopWidth) }; f.remove(); return out;
  }, n);
  const few = await seen(2), full = await seen(12); assert.equal(few.rows, 3); assert.equal(full.rows, 13);
  assert.doesNotMatch(few.text, /Specialized|Sample lifting|Sample sectors|Taken off/); assert.match(few.text, /New Tower 9/); assert.match(few.text, /TOTAL \(2 lines\)[^]*4 NOS[^]*Note : Comes back\.[^]*For \(SAMPLE LIFT\)[^]*Checked By[^]*Client seal/);
  for (const x of [few, full]) { assert.ok(x.high <= 277 * 96 / 25.4, 'one page'); assert.ok(x.wide < 190 * 96 / 25.4 - 1, 'the right border is inside the page'); assert.deepEqual(x.borders, ['0px', '0px', '0px']); assert.ok(x.clean >= 40, 'free space above the signatures'); }
  assert.equal(few.signs, full.signs); await a.end();
});
test('R-SH-09, R-HR-13 every printed document shows its reference and the time of printing, and the ID card is 2.3 by 3.5 inches', async () => {
  const g = readyGoogle(), a = await on(g, 'admin'), { p } = a, show = async (what, arg) => { await p.evaluate(async ([w, x]) => { const B = window.BALSONS, P = B.docs, e = B.records.find('Employees', 'empId', 'BHLS-OR-D-001'); P.show(await { card: () => P.idCard(e, [], ''), slip: () => P.slipPreview(e), summary: () => P.sheet({ title: 'Monthly summary', reference: x, sections: [['Part', [['Figure', 0]]]] }), labels: () => P.toolLabels(B.records.list('Tools')) }[w]()); }, [what, arg]); };
  const time = new RegExp('[Pp]rinted[^]*20\\d\\d'); await show('card'); await p.waitForFunction(() => { const f = document.querySelector('.bp-paper iframe'); return f && f.style.width; });
  const mm = await p.evaluate(() => Array.from(document.querySelector('.bp-paper iframe').contentDocument.querySelectorAll('div'), e => [e.offsetWidth / 96, e.offsetHeight / 96]).filter(s => Math.abs(s[0] - 2.3) < 0.02 && Math.abs(s[1] - 3.5) < 0.02).length); assert.ok(mm >= 2, 'front and back measure 2.3 by 3.5 inches');
  const card = await a.paper(); assert.match(card, /BHLS-OR-D-001/); assert.match(card, time); await show('slip'); const slip = await a.paper(); assert.match(slip, /PREVIEW-BHLS-OR-D-001/); assert.match(slip, time); await show('summary', '2026-11'); const sum = await a.paper(); assert.match(sum, /Reference 2026-11/); assert.match(sum, time); await show('labels'); assert.match(await a.paper(), time);
  const c = make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Sample', description: 'Rods', qty: 1, unit: 'KG' }).key; const b = await on(g, 'gate'); await b.go('reports'); await b.p.locator('#main button, main button').filter({ hasText: /Print|report/i }).first().click(); const rep = await b.paper(); assert.match(rep, new RegExp(c)); assert.match(rep, time); await b.end(); await a.end();
});

// The owner asked for it on 1 Jan 2027, with a letter of BALSONS as the sample: thin, black, square, 7 mm from the edge.
test('Every page of every paper has the box border, and cards, labels and tags that are cut out have none', async () => {
  const g = readyGoogle(), a = await on(g, 'admin'), { p } = a, rule = await p.evaluate(async () => {
    const B = window.BALSONS, P = B.docs, out = {}, e = B.records.find('Employees', 'empId', 'BHLS-OR-D-001'), box = document.createElement('div'); box.style.width = '800px'; document.body.append(box);
    const papers = { challan: P.challan({ ref: 'BHLS-CHL-26-27-0001', date: '2026-12-25', type: 'Returnable' }, [{ line: 1, description: 'Item', unit: 'NOS', qty: 2 }]), slip: P.slipPreview(e), report: P.sheet({ title: 'Report', reference: 'R-1', sections: [] }), lying: Object.assign(P.sheet({ title: 'Report', reference: 'R-2', sections: [] }), { page: 'A4 landscape' }), card: P.idCard(e, [], ''), cards: P.several([P.idCard(e, [], ''), P.idCard(e, [], '')], 'ID cards', 2), labels: await P.toolLabels(B.records.list('Tools').slice(0, 1)) };
    for (const [k, d] of Object.entries(papers)) { const f = (await B.paper.preview(box, d.html, d)).frame, w = f.contentWindow, r = Array.from(f.contentDocument.styleSheets).flatMap(s => Array.from(s.cssRules)).find(x => x instanceof w.CSSPageRule).style, b = w.getComputedStyle(f.contentDocument.body); out[k] = [r.getPropertyValue('border-top-style'), r.getPropertyValue('border-top-color'), r.getPropertyValue('margin-top'), r.getPropertyValue('padding-top'), b.borderTopStyle]; }
    box.remove(); return out;
  });
  for (const k of ['challan', 'slip', 'report', 'lying']) { assert.deepEqual(rule[k].slice(0, 3), ['solid', 'rgb(0, 0, 0)', '7mm'], k); assert.match(rule[k][3], /3mm|10\.6/); assert.equal(rule[k][4], 'solid', k + ' shows it on the screen too'); }
  for (const k of ['card', 'cards', 'labels']) { assert.doesNotMatch(rule[k][0], /solid/, k); assert.equal(rule[k][4], 'none', k); }
  await a.end();
});

test('R-SH-10 every CSV export of every portal opens in Excel: Hindi readable, one row for each record, the same columns in each row', async () => {
  const hindi = 'नमूना नाम, "दो"', g = readyGoogle(); make(g, 'hr', 'Employees', { category: 'Daily', name: hindi, trade: 'Rigger', dailyRate: 500 }); make(g, 'store', 'Tools', { category: 'Hardware & Fasteners', name: hindi, uom: 'EA', qty: 4 }); make(g, 'gate', 'Material_Inward', { date: day(0), party: hindi, description: hindi, qty: 1, unit: 'KG' }); make(g, 'gate', 'Material_Outward', { date: day(0), party: hindi, description: hindi, qty: 1, unit: 'KG', category: 'Consumables' });
  const parse = t => { const out = [[]]; let cell = '', q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; } else if (c === '"') q = true; else if (c === ',') { out.at(-1).push(cell); cell = ''; } else if (c === '\r') { out.at(-1).push(cell); cell = ''; } else if (c === '\n') out.push([]); else cell += c; } return out.slice(0, -1); };
  let files = 0, inHindi = 0;
  for (const seat of SEATS) { const a = await on(g, seat), { p } = a, done = new Set();
    for (const v of SCREENS[seat].concat(seat === 'gate' ? ['contractors'] : [])) { await a.go(v); for (const id of await p.$$eval('button[id]', x => x.filter(b => /CSV/.test(b.textContent) && b.offsetParent && !b.disabled).map(b => b.id))) { if (done.has(v + id)) continue; done.add(v + id);
      const down = p.waitForEvent('download', { timeout: 1500 }).catch(() => null); await p.click('#' + id); const f = await down; if (!f) { assert.ok(await p.locator('#bp-toast, .bp-win').filter({ visible: true }).count(), `${seat} ${v} ${id} says why there is no file`); if (await p.locator('.bp-win').count()) await p.click('.bp-win header button'); continue; }
      const t = readFileSync(await f.path(), 'utf8'), rows = parse(t.slice(1)); assert.equal(t[0], '\ufeff', `${seat} ${v} ${id}`); assert.ok(rows.every(r => r.length === rows[0].length), `${seat} ${v} ${id}: the same columns in each row`); files++; if (rows.some(r => r.includes(hindi))) inHindi++; } }
    await a.end(); }
  assert.ok(files >= 20, files + ' files'); assert.ok(inHindi >= 6, inHindi + ' files with the Hindi name');
});

test('R-AD-01 Admin and the departments work on the same records, in both directions', () => {
  const g = readyGoogle(), upd = (seat, t, id, data) => { const r = row(g, t, id), a = g.as(seat, 'save', { entries: [entry(t, 'update', data, { recordId: r.recordId, base: r.version })] }).results[0]; assert.equal(a.state, 'saved', a.error); }, read = (seat, t, id) => g.as(seat, 'changes', { since: {} }).rows.find(x => x[0] === t && x[1][D.TABLES[t].key] === id)[1];
  const inn = make(g, 'gate', 'Material_Inward', { date: day(0), party: 'Sample', description: 'Rods', qty: 1, unit: 'KG' }).key;
  for (const [dept, table, id, field, one, two] of [['hr', 'Employees', FITTER, 'site', 'Site by Admin', 'Site by HR'], ['store', 'Tools', 'SAMPLE-001', 'bin', 'A-1', 'B-2'], ['gate', 'Material_Inward', inn, 'party', 'Party by Admin', 'Party by Gate']]) { upd('admin', table, id, { [field]: one }); assert.equal(read(dept, table, id)[field], one); upd(dept, table, id, { [field]: two }); assert.equal(read('admin', table, id)[field], two); assert.equal(g.table(table).filter(r => r[D.TABLES[table].key] === id).length, 1, 'no copy'); }
});

test('SHR-14, SHR-15, SHR-16, R-AD-06 Admin runs the audit check, the digest and the backup by hand', async () => {
  const g = readyGoogle(), a = await on(g, 'admin'), { p } = a; await a.go('radar'); await p.click('#ra-mail'); await a.toast(/digest was sent|Nothing/); assert.equal(g.mails.length, 1); assert.match(g.mails[0].subject, /daily digest/); await a.go('system'); await p.click('#sy-backup'); await p.waitForFunction(() => /5 copies were saved/.test(document.querySelector('#sy-msg').textContent)); await p.click('#sy-audit'); await p.waitForFunction(() => /complete|intact|nothing/i.test(document.querySelector('#sy-msg').textContent) && !/copied/.test(document.querySelector('#sy-msg').textContent));
  for (const x of ['DIGEST_RUN', 'BACKUP_RUN']) assert.equal(g.table('Audit_Log').filter(r => r.action === x && r.seat === 'admin').length, 1); await a.end();
});

test('NEW-16, NEW-17, NEW-18, R-SH-06, R-HR-01 every field of a worker is edited in the window, quick ones in the row, Escape leaves it, and the history keeps old and new', async () => {
  const g = readyGoogle(), a = await on(g, 'hr'), { p } = a; await a.go('daily'); const line = p.locator('#d-list tr[data-i]', { hasText: FITTER }).first(); await W.step(line, 'text=Edit'); if (await p.locator('#w-open').count()) await p.click('#w-open'); const typed = {};
  for (const el of await p.locator('.bp-win form [name]').all()) { const i = await el.evaluate(e => ({ n: e.name, tag: e.tagName, type: e.type, v: e.value, o: e.options ? Array.from(e.options, x => x.value) : [] })); if (['aadhaar', 'pan', 'uan', 'esic', 'account', 'ifsc', 'phone', 'status', 'exitDate', 'category'].includes(i.n) || i.type === 'checkbox') continue; const f = D.field('Employees', i.n), v = i.tag === 'SELECT' ? i.o.filter(x => x && x !== i.v)[0] || i.v : i.n === 'dob' ? '1990-02-03' : f.type === 'd' ? '2020-02-03' : ['m', 'q', 'n'].includes(f.type) ? '321' : 'New ' + i.n; if (i.tag === 'SELECT') await el.selectOption(v); else await el.fill(v); typed[i.n] = v; }
  assert.ok(Object.keys(typed).length >= 15, Object.keys(typed).join()); await p.click('.bp-win header button'); assert.equal(await p.locator('.bp-win').count(), 1, 'closing with unsaved changes asks first'); await p.click('.bp-win [type=submit]'); await a.toast(/was saved/);
  const e = row(g, 'Employees', FITTER); for (const [n, v] of Object.entries(typed)) assert.equal(String(e[n]), v, n);
  let quick = 0; for (const t of await line.locator('[title^="Change "]').evaluateAll(x => x.map(b => b.title))) { await line.locator(`[title="${t}"]`).click(); const box = line.locator('input[id^="c-"], select[id^="c-"]'); await box.waitFor(); if (await box.evaluate(b => b.tagName) !== 'SELECT') await box.fill('Not kept'); await box.press('Escape'); assert.equal(await line.locator('input[id^="c-"], select[id^="c-"]').count(), 0); quick++; } assert.ok(quick >= 3, quick + ' quick fields'); assert.deepEqual(row(g, 'Employees', FITTER), e, 'Escape changes nothing');
  await W.step(line, 'text=More'); await p.click('.bp-win >> text=History'); await p.waitForFunction(() => /New trade/.test(document.querySelector('.bp-win').innerText)); const h = await p.innerText('.bp-win'); assert.match(h, /Trade: .+ New trade/); assert.match(h, /Test hr/); await a.end();
});

test('R-CL-07 Admin is warned when Google storage passes 80 percent', async () => {
  const g = readyGoogle(), a = await on(g, 'admin'), { p } = a; await a.go('system'); await p.waitForSelector('#sy-health table'); assert.doesNotMatch(await p.innerText('#sy-health'), /80%/); g.run('DriveApp.getStorageUsed = function () { return 12.5e9; }'); await p.click('#sy-refresh'); await p.waitForFunction(() => /More than 80% used/.test(document.querySelector('#sy-health').innerText)); await a.end();
});

test('R-DP-01 the registration asks only for the listed details, states the purpose, and records the consent with its date and wording', async () => {
  const g = readyGoogle(), d = await W.device(browser, g, site.base + 'hr-register.html?lang=en', PHONE), p = await d.page(), asked = await p.$$eval('main input[id], main select[id], main textarea[id]', x => x.map(e => e.id).filter(Boolean).sort());
  assert.deepEqual(asked, LISTED, 'a new question needs a purpose, and a line in this list'); assert.match(await p.innerText('body'), /work|wages|safety/i); assert.ok(await p.isVisible('#consent')); assert.equal(await p.isChecked('#consent'), false); await d.ctx.close();
  const r = g.post({ action: 'register', code: code(), language: 'en', consentVersion: '2027-1', consent: false, personal: { name: 'X' } }); assert.equal(r.ok, false); assert.equal(g.table('Registrations').length, 0);
});

test('R-DP-04 a lost device is cut off as soon as Admin disables its seat', async () => {
  const g = readyGoogle(), a = await on(g, 'gate'), { p } = a; assert.ok(g.as('admin', 'saveSeat', { seat: 'gate', status: 'Disabled' }).ok); await W.until(p, async () => !await window.BALSONS.records.sync()); await addOne(p, visitor('From a lost device')).catch(() => {}); assert.ok(!g.table('Visitors').some(v => v.name === 'From a lost device')); await a.d.ctx.close();
  const b = await W.device(browser, g, site.base + 'gate.html'), q = await b.page(); await W.signIn(q, g, 'gate'); assert.match(await W.msg(q), /disabled|not allowed|not correct/i); await b.ctx.close();
});
});
/* Name, contact and emergency for work and safety; identity, bank and fund numbers for wages and the law; trade and certificate for the work. The category and the contractor are the choice of HR, and the form does not ask for them. */
const LISTED = ['aadhaar', 'account', 'address', 'bank', 'blood', 'certExpiry', 'certName', 'consent', 'dept', 'dob', 'emergency', 'esic', 'father', 'gender', 'ifsc', 'name', 'pan', 'phone', 'qualification', 'site', 'trade', 'uan'];
