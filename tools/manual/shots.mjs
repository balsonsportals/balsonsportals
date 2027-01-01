/* Takes every picture of the manual from the running portals, with the invented site of data.mjs behind them.
 * Use: node tools/manual/shots.mjs            all pictures, and help/pictures.js
 *      node tools/manual/shots.mjs hr:bills   only these topics (one or more)
 * A picture is language-free: the red numbers in it are the numbers of the steps in the help text. */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import * as W from '../../tests/browser.mjs';
import { HOME } from '../assemble.mjs';
import { AADHAAR, CAR, CRANE, FACE, FITTER, ENGINEER, MOBILE, MONTH, addRecordTab, boughtBefore, day, papers, site, spending, vendorYear } from './data.mjs';

const OUT = join(HOME, 'help', 'pictures'), LIST = join(HOME, 'help', 'pictures.js'), require = createRequire(import.meta.url), D = require('../../shared/dictionary.js');
const PAGE = { admin: 'index.html', hr: 'hr.html', gate: 'gate.html', store: 'store.html', purchase: 'purchase.html', expense: 'expense.html' };

const F = (...ids) => ids.map(id => `.bp-field:has(#${id})`), row = (list, text) => `${list} tr:has-text("${text}")`, WIN = '.bp-win';
const click = (...list) => async p => { for (const s of list) await p.locator(s).first().click(); }, fill = o => async p => { for (const [id, v] of Object.entries(o)) await p.fill('#' + id, String(v)); }, all = (...list) => async (p, g) => { for (const f of list) await f(p, g); };
const line = (list, text, button) => p => p.locator(row(list, text)).first().locator('button', { hasText: button }).first().click();
/** Rarer steps of a row stand behind the key with three dots. */
const dots = (list, text) => p => p.locator(row(list, text)).first().locator('[data-rest]').click();
const paper = p => p.waitForFunction(() => { const f = document.querySelector('.bp-paper iframe'); return f && f.style.width && f.contentDocument.body.textContent.length > 50; });
/** The screen shows its numbers and the state of the device only when it is drawn. A slow answer comes after that, so the screen is opened again until the words stand there. */
const until = (screen, sel, good) => async p => { for (let i = 0; i < 25; i++) { if (await p.evaluate(([s, g]) => { const e = document.querySelector(s); return !!e && e.innerText.length > 5 && new RegExp(g).test(e.innerText); }, [sel, good])) return; await p.evaluate(() => { location.hash = 'reports'; }); await p.waitForTimeout(150); await p.evaluate(x => { location.hash = x; }, screen); await p.waitForTimeout(250); } throw new Error(sel + ' never showed ' + good); };
const pen = (sel, path = [[20, 60], [60, 20], [80, 80], [130, 40], [170, 70], [230, 50]]) => async p => { const el = p.locator(sel); await el.scrollIntoViewIfNeeded(); const b = await el.boundingBox(); await p.mouse.move(b.x + path[0][0], b.y + path[0][1]); await p.mouse.down(); for (const [x, y] of path) await p.mouse.move(b.x + x, b.y + y, { steps: 5 }); await p.mouse.up(); };
const FIRST = ['7', '3', '9', '2', '6', '4'].join('');                      // a first PIN of the invented site

/** The page of one order or bill of the invented site, by its state. See buying() in data.mjs. */
const order = state => g => 'order:' + g.table('Purchase_Orders').find(o => o.orderId === g.orders[state]).recordId, wrongBill = g => 'bill:' + g.table('Vendor_Bills').find(b => b.billId === g.orders.bill).recordId, toolsCentre = g => 'vendor:' + g.table('Vendors').find(v => v.name === 'Sample Tools Centre').vendorId, twin = g => 'bill:' + g.table('Vendor_Bills').find(b => b.billNo === 'ST/I005').recordId;

/** Gives the three invented papers to the page and waits until they are read. */
const scan = async (p, g) => { await p.setInputFiles('#rd-add', await papers(p.context().browser(), g)); await p.waitForFunction(() => document.querySelectorAll('#rd-list tr[data-i]').length === 3 && document.querySelector('#rd-busy').hidden); };

/** A new expense for lunch, and a small bill that Google has read. */
const lunch = async p => { await p.click('#xf-items button:has-text("Lunch")'); await p.fill('#x-0-amount', '1035'); await p.fill('#x-0-persons', '23'); await p.locator('#x-0-persons').blur(); };
const shopBill = async (p, g) => { g.readingOn(() => ['SAMPLE FUELS', 'Sample Road 4', 'Bill No: SF-214', 'Date: ' + day(0).split('-').reverse().join('/'), 'Diesel 12.50 LTR', 'Total 1150.00'].join('\n')); await p.setInputFiles('#sc-add', { name: 'bill.png', mimeType: 'image/png', buffer: FACE.buffer }); await p.waitForSelector('#xf-shop'); await p.waitForFunction(() => document.querySelector('#xf-shop').value.length > 3); };
const spent = name => g => 'expense:' + g.table('Expenses').find(e => e.expenseId === g.money[name]).recordId;

/* seat: { topic: [picture, ...] }. picture: { own: more data for this picture alone, at: screen, or a function that finds it, do: steps before the picture, mark: [[number of the step, place, ...more places]], box: cut to this place, phone, bar: a window of usual height, for what stays in view at its edge, side: { step: 'left', 'right' or 'under' } moves a number that would cover a word, from: the cut starts at this place }. */
export const SHOTS = {
  common: {
    signin: [{ seat: 'store', wide: 1240, short: 720, bar: true, out: true, do: async p => { await p.fill('#in-user', 'store.desk'); await p.fill('#in-name', 'Kavita Example'); for (const k of ['1', '3', '5', '7']) await p.click(`[data-key="${k}"]`); }, mark: [[1, ...F('in-user')], [2, ...F('in-name')], [3, '.bp-dots', '.bp-keys'], [4, '#bp-gate [type=submit]']], box: '#bp-gate' }],
    firstpin: [{ seat: 'store', wide: 1240, short: 720, bar: true, first: true, do: p => p.waitForSelector('#in-old'), mark: [[1, ...F('in-old')], [2, ...F('in-pin')], [3, ...F('in-pin2')], [4, '#bp-gate [type=submit]']], box: '#bp-gate' }],
    menu: [{ seat: 'store', at: 'home', bar: true, wide: 1240, short: 760, mark: [[1, '#nav [data-v=issue]'], [2, '#nav [data-badge="gate:in"]'], [2, '#nav [data-badge=loans]'], [4, '#bp-tools', '#lock']], side: { 1: 'right' }, box: 'body' }, { seat: 'store', at: 'issue', bar: true, wide: 1240, short: 520, mark: [[3, '.hr-q >> nth=0']], box: 'body' }, { seat: 'store', at: 'loans', small: true, do: async p => { await p.waitForSelector('#l-list [data-rest]'); await p.click('#tabs [data-v="!menu"]'); }, mark: [[1, '#tabs'], [4, '#bp-tools']], box: 'body' }],
    person: [{ seat: 'store', at: 'home', mark: [[1, '#who'], [3, '#lock'], [4, '.ad-who small']], side: { 3: 'right', 4: 'left' }, box: '.ad-top', from: '#bp-tools' }, { seat: 'store', at: 'home', do: all(click('#who'), fill({ 'p-name': 'Kavita Example' })), mark: [[2, '.bp-win form']], box: WIN }],
    offline: [{ seat: 'store', at: 'home', bar: true, short: 760, mark: [[1, '#bp-line']], box: 'body', low: 200, right: 620 }, { seat: 'store', at: 'home', small: true, offline: true, mark: [[2, '#bp-state b', '#bp-state small']], side: { 2: 'right' }, box: '#top' }],
    links: [{ seat: 'store', at: 'home', offline: true, do: all(p => p.evaluate(x => window.BALSONS.records.saveAll([['Loans', 'create', x]]), { itemId: 'HF-002', empId: FITTER, qty: 1, site: 'Bay 1', due: day(3) }), click('#bp-links')), mark: [[1, '#bp-ready'], [2, '.bp-win button:has-text("Sync now")'], [3, '.bp-win h3:has-text("Not sent yet")', '.bp-win h3:has-text("Not sent yet") + *']], box: WIN }],
    scan: [{ seat: 'store', at: 'home', do: all(click('#bp-qr'), fill({ 'q-text': 'HF-010' }), click('.bp-win [type=submit]'), p => p.waitForSelector('#q-out .tc')), mark: [[2, '#q-cam'], [3, ...F('q-text'), '.bp-win [type=submit]'], [4, '#q-out [data-open]']], box: WIN }],
    camera: [{ seat: 'gate', at: 'home', do: all(click('#tabs [data-v="!menu"]', '#bp-cam'), p => p.setInputFiles('#u-file', FACE), fill({ 'u-title': 'Lorry receipt, Sample Traders', 'u-ref': 'BHLS-CHL-26-27-0001' })), mark: [[1, '.bp-field:has(#u-file)'], [2, ...F('u-title')], [3, ...F('u-ref'), ...F('u-exp')], [4, '.bp-win [type=submit]']], box: WIN }],
    sign: [{ seat: 'store', at: 'home', do: all(click('#bp-sig'), fill({ 's-name': 'Ravi Example' }), pen('#s-pad')), mark: [[1, ...F('s-name')], [2, '#s-pad'], [3, '.bp-win [type=submit]']], box: WIN }],
    find: [{ seat: 'store', at: 'items', do: async p => { await p.locator('#find').pressSequentially('shackle'); await p.waitForSelector('#hits button'); }, wide: 1240, mark: [[1, '#find'], [2, '#hits button']], box: 'body', top: 330 }],
    print: [{ seat: 'store', at: 'passes', do: all(line('#p-list', 'HF-002', 'Print'), paper), mark: [[1, '.bp-win button:has-text("Print or save as PDF")']], box: WIN }],
    install: [{ seat: 'store', at: 'home', small: true, update: true, mark: [[3, '#bp-toast']], box: 'body', low: 300 }]
  },
  admin: {
    home: [{ at: 'home', mark: [[1, '#k-refresh', '#k-time'], [2, '#k-do'], [3, '#k-tiles'], [4, '#k-launch .bp-card:has-text("HR") >> nth=0']], low: 60 }],
    dossier: [{ at: 'dossier', do: fill({ 'do-find': 'ravi' }), mark: [[1, '#do-chips'], [2, ...F('do-find')], [3, '#do-list [data-a="0"]']] }, { at: 'dossier', do: all(fill({ 'do-find': 'ravi' }), click('#do-list [data-a="0"]')), mark: [[4, '#do-print']], box: WIN }],
    summary: [{ at: 'summary', do: async p => { await p.click('#ms-form [type=submit]'); await p.waitForSelector('#ms-save'); }, mark: [[1, ...F('ms-month')], [2, '#ms-form [type=submit]'], [3, '#ms-save', '#ms-print']] }],
    hr: [{ at: 'hr', mark: [[1, ...F('f-category')], [2, ...F('f-name')], [3, '#hr-form [type=submit]']] }, { at: 'hr', mark: [[4, '#hr-list tr[data-i] .act']] }],
    gate: [{ at: 'gate', mark: [[1, '[data-tab=inward]', '[data-tab=contractors]'], [2, '#gt-new [type=submit], #gt-form [type=submit]']] }, { at: 'gate', mark: [[3, '#gt-list tr[data-i] .act'], [4, ...F('gt-day'), '#gt-report']] }],
    challan: [{ at: 'challan', do: async p => { await p.locator('#ch-rows [data-d]').first().fill('Sample beam'); await p.locator('#ch-rows [data-q]').first().fill('2'); await p.fill('#f-vehicle', CAR); await p.fill('#ch-receiver-name', 'Sample Fabrication Works'); await p.fill('#ch-receiver-address', 'Plot 5, Sample Estate'); }, mark: [[1, '#ch-pass-box'], [2, ...F('f-type', 'f-vehicle', 'f-expectedBack')], [3, ...F('ch-receiver-name', 'ch-sender-gstin')], [4, '#ch-rows'], [5, '#ch-form [type=submit]']] }],
    store: [{ at: 'store', mark: [[1, '#st-tiles'], [2, '#st-add [type=submit]'], [2, '#st-issue [type=submit]'], [3, '#ga-list']] }, { at: 'store', mark: [[4, '#st-list tr[data-i] [data-k="2"]']], low: 260 }],
    approvals: [{ at: 'approvals', mark: [[1, '#ap-pay .ad-asks h3 >> nth=0', '#ap-pay .ad-asks'], [2, '#ap-pay button:has-text("Details")'], [3, '#ap-pay button:has-text("Approve")'], [4, '#ap-pay button:has-text("Return")'], [5, '#ap-bill button:has-text("Details")', '#ap-bill button:has-text("Return")']], low: 40 }, { at: 'approvals', do: click('#ap-pay button:has-text("Details")'), mark: [[2, '.bp-win > div > *', '.bp-win > div > :last-child']], box: WIN }],
    findings: [{ own: vendorYear, at: 'approvals', mark: [[1, '#ap-grave .ad-ask >> nth=0'], [2, '#ap-grave [data-k=see] >> nth=0', '#ap-grave [data-k=ok] >> nth=0'], [3, '#ap-grave [data-k=hold] >> nth=0'], [4, '#ap-rules .ad-ask >> nth=0']], side: { 2: 'under', 3: 'under' } }, { own: vendorYear, at: 'approvals', do: all(click('#ap-grave [data-k=ok]'), fill({ 'gd-0': 'Two trucks on the same day' })), mark: [[2, '.bp-win form']], box: WIN }],
    rates: [{ at: 'rates', mark: [[1, '#rt-add']], low: 200 }, { at: 'rates', do: click('#rt-add'), mark: [[2, ...F('w-name', 'w-value')], [2, ...F('w-startDate')], [3, ...F('w-source')], [3, ...F('w-confirmedBy')], [4, ...F('w-status')], [4, '.bp-win [type=submit]']], box: WIN }],
    vault: [{ at: 'vault', do: click('#va-list [data-rest]'), mark: [[1, '#va-add'], [2, ...F('va-find', 'va-dep', 'va-exp')], [3, '#va-list tr[data-i] button:has-text("Open")', '#va-list tr[data-i] button:has-text("Edit")'], [4, '#va-list tr[data-i] button:has-text("Delete")'], [5, '#va-test']] }],
    radar: [{ at: 'radar', mark: [[1, '#ra-tiles'], [2, ...F('ra-group', 'ra-kind')], [3, '#ra-list [data-a="0"]'], [4, '#ra-mail']] }],
    orders: [{ at: 'approvals', mark: [[2, '.ad-order .bp-note >> nth=0'], [3, '.ad-order [data-k=quotes]', '.ad-order [data-k=paper]'], [4, '.ad-order [data-k=yes]'], [5, '.ad-order [data-k=no]'], [1, '.ad-order .ad-lines']], side: { 3: 'under', 4: 'under', 5: 'under' } }, { at: 'approvals', do: click('.ad-order [data-k=quotes]'), mark: [[3, '.bp-win table']], box: WIN }],
    purchase: [{ at: 'purchase', mark: [[1, '#pu-tiles'], [2, '#pu-list tr[data-i] >> nth=0'], [3, '#pu-list tr[data-i] .act >> nth=0'], [4, '#pu-loose'], [5, '#pu-report']] }],
    expense: [{ own: spending, at: 'home', mark: [[1, '#k-money .ad-tiles'], [3, '#k-money a']], side: { 3: 'left' } }, { own: spending, at: 'home', do: async p => { await p.locator('#find').pressSequentially('sample fuels'); await p.waitForSelector('#hits button'); }, wide: 1240, mark: [[4, '#hits']], box: 'body', top: 380 }],
    seats: [{ at: 'seats', do: async p => { await p.waitForSelector('#se-list [data-do=pin]'); }, mark: [[1, '#se-list'], [2, '#se-list [data-do=pin]'], [4, '#se-list [data-do=off]'], [4, '#se-list [data-do=end]'], [5, '#se-pin'], [6, '#se-list [data-do=people]']] }],
    audit: [{ at: 'audit', do: async p => { await p.click('#au-form [type=submit]'); await p.waitForSelector('#au-list tr td'); }, mark: [[1, ...F('au-seat', 'au-user', 'au-action', 'au-from', 'au-to', 'au-find')], [2, '#au-form [type=submit]'], [3, '#au-check'], [4, '#au-csv', '#au-json']], low: 200 }],
    person: [{ at: 'person', do: fill({ 'pc-who': FITTER, 'pc-why': 'Asked in person on 12 Dec' }), mark: [[2, ...F('pc-who', 'pc-why', 'pc-pin'), '#pe-copy [type=submit]'], [3, ...F('px-who', 'px-why', 'px-pin', 'px-word')], [4, '#pe-erase [type=submit]']] }],
    sheets: [{ sheet: true, wide: 900, mark: [[4, '#cB4'], [4, '#cB5'], [4, '#cB9']], side: { 4: 'left' }, box: 'table' }],
    system: [{ at: 'system', do: async p => { await p.waitForFunction(() => document.querySelector('#sy-health').innerText.length > 40); }, mark: [[1, '#sy-refresh'], [2, '#sy-health'], [3, '#sy-backup'], [4, ...F('sy-min')], [5, ...F('sy-pct')], [6, '#sy-test']] }]
  },
  hr: {
    home: [{ at: 'home', mark: [[2, '#h-do', '#h-tiles'], [3, '#h-alerts']] }, { at: 'home', mark: [[4, ...F('h-lang'), '#h-wa']] }],
    form: [{ form: true, mark: [[1, '.langs']] }, { form: true, do: async p => { for (const [n, v] of Object.entries({ name: 'Rakesh Example', father: 'Father Example', dob: '1995-05-05', phone: MOBILE, emergency: 'Wife ' + MOBILE, address: 'Sample village' })) await p.fill('#' + n, v); await p.setInputFiles('[data-kind=photo]', FACE); await p.waitForSelector('[data-no=photo]'); }, mark: [[2, 'section:has(#name)']] }, { form: true, do: fill({ trade: 'Fitter', aadhaar: AADHAAR, bank: 'Sample Bank', account: '001234567890', ifsc: 'TEST0123456' }), mark: [[3, '.f:has(#trade)'], [3, '.f:has(#aadhaar)', '.f:has([data-kind=bank])']] }, { form: true, do: async p => { await pen('#sig')(p); await p.check('#consent'); }, mark: [[4, '#sig'], [4, 'label:has(#consent)'], [4, '#send']] }],
    registrations: [{ at: 'registrations', mark: [[3, '#r-list button']], low: 120 }, { at: 'registrations', do: click('.hr-card:has-text("Rakesh") button'), mark: [[3, '.bp-win img >> nth=0'], [4, ...F('rv-category')], [4, '#rv [type=submit]'], [6, '#rv-no']], box: WIN }],
    workers: [{ at: 'daily', mark: [[1, '.ad-tabrow >> nth=0'], [2, '#d-new'], [2, row('#d-list', 'Ravi') + ' [data-k="5"]'], [7, '#d-list .bp-pick label'], [7, '#d-many']] }, { at: 'daily', do: dots('#d-list', 'Ravi'), mark: [[3, row('#d-list', 'Ravi') + ' button:has-text("Open")', row('#d-list', 'Ravi') + ' button:has-text("Edit")'], [4, row('#d-list', 'Ravi') + ' button:has-text("Documents")'], [5, row('#d-list', 'Ravi') + ' button:has-text("ID card")'], [6, row('#d-list', 'Ravi') + ' button:has-text("More")']], side: { 3: 'left', 4: 'left', 5: 'left', 6: 'right' } }],
    certificates: [{ at: 'certificates', mark: [[2, ...F('c-state')], [3, '#c-list tr[data-i] button:has-text("Add file")'], [4, '#c-list tr[data-i] [data-k="2"]'], [5, '#c-list tr[data-i] [data-k="5"]']], low: 80 }],
    transfers: [{ at: 'transfers', do: fill({ 'tf-who': FITTER }), mark: [[2, '#tf']], low: 40 }, { at: 'transfers', do: all(fill({ 'tf-who': FITTER }), click('#tf [type=submit]')), mark: [[3, '.bp-win form']], box: WIN }],
    attendance: [{ at: 'attendance:day', do: async p => { await p.click(`li[data-w="${ENGINEER}"] [data-m=P]`); await p.click(`li[data-w="${FITTER}"] [data-m=P]`); await p.waitForTimeout(400); }, mark: [[1, '.ad-tabrow'], [5, '#qi'], [4, '#at-all'], [2, `li[data-w="${FITTER}"] [data-m=P]`, `li[data-w="${FITTER}"] [data-m=L]`], [3, `li[data-w="${FITTER}"] [data-ot]`]] }, { at: 'attendance:month', do: async p => { await p.fill('#at-month', MONTH); await p.waitForSelector(`[data-d="${MONTH}-02"]`); }, mark: [[6, '#at-brush', `[data-w="${ENGINEER}"][data-d="${MONTH}-04"]`]], low: 160 }],
    payroll: [{ at: 'payroll:Daily:' + MONTH, wide: 1360, mark: [[2, '.ad-tabrow'], [2, ...F('p-month')], [3, row('#p-list', 'Ravi') + ' button:has-text("D1")'], [4, row('#p-list', 'Tarun') + ' td >> nth=-2'], [5, '#p-go'], [6, '#p-slips', '#p-pay']] }],
    leaves: [{ at: 'leaves', do: async p => { await p.fill('#lv-who', FITTER); await p.fill('#f-from', day(6)); await p.fill('#f-to', day(7)); await p.locator('#f-to').dispatchEvent('change'); }, mark: [[2, ...F('lv-who', 'f-leaveType', 'f-from', 'f-to', 'f-days')], [3, '#lv-left'], [4, '#lv-list button:has-text("Approve")', '#lv-list button:has-text("Reject")']] }],
    vacancies: [{ at: 'vacancies', do: fill({ 'f-role': 'Welder', 'f-vacancies': 3 }), mark: [[2, '#rq'], [3, '#rq-list [data-k="2"]', '#rq-list button:has-text("Cancel")']] }],
    contractors: [{ at: 'contract:contractors', mark: [[1, '.ad-tabrow >> nth=1'], [2, '#kc-new'], [2, '#kc-add'], [4, '#kc-list button:has-text("Documents")']] }, { at: 'contract:contractors', do: click('#kc-add'), mark: [[3, ...F('w-headcountLimit')], [3, ...F('w-licenceExpiry')], [3, ...F('w-insuranceExpiry')]], box: WIN }],
    orders: [{ at: 'contract:orders', mark: [[1, '#ko-add'], [3, '#ko-list button:has-text("Rates")']], low: 60 }, { at: 'contract:orders', do: click('#ko-list button:has-text("Rates")'), mark: [[4, '.bp-win form']], box: WIN }],
    'contract-muster': [{ at: 'contract:muster:month', do: async p => { await p.fill('#cm-month', MONTH); await p.waitForTimeout(200); }, mark: [[1, ...F('cm-wo')], [2, '#cm-brush'], [2, '#cm-grid [data-d] >> nth=3']], low: 120 }, { at: 'contract:muster:month', do: async p => { await p.selectOption('#cm-wo', 'WO-001'); await p.waitForSelector('#cm-f'); }, mark: [[3, '#cm-f'], [4, '[data-a=sheet]'], [5, '[data-a=again]']] }],
    bills: [{ at: 'contract:bills', mark: [[1, '#kb-new']], low: 330 }, { at: 'contract:bills', do: click('#kb-list tr:has-text("Draft") button'), mark: [[2, '#kb-f', '#kb-lines'], [3, '#kb-go']], box: WIN }, { at: 'contract:bills', do: click('#kb-list tr:has-text("Approved") button'), mark: [[4, '#kb-pay'], [5, '#kb-print']], box: WIN }],
    advances: [{ at: 'contract:advances', do: async p => { await p.selectOption('#f-contractorId', { index: 1 }); await p.fill('#f-amount', '15000'); await p.fill('#f-reference', 'UTR-SAMPLE-2'); await p.fill('#f-recoveryPlan', '10%'); }, mark: [[1, ...F('f-contractorId')], [2, ...F('f-date', 'f-amount', 'f-method', 'f-reference')], [3, ...F('f-recoveryPlan')], [4, '#ka-list tr[data-i], #ka-list tbody tr']] }],
    statement: [{ at: 'contract:statement', do: p => p.selectOption('#ks-con', 'CON-001'), mark: [[1, ...F('ks-con', 'ks-from', 'ks-to')], [2, '#ks'], [3, '#ks-print', '#ks-csv']] }],
    data: [{ at: 'data', mark: [[2, '#b1'], [3, '#b2'], [4, '#b3']] }]
  },
  gate: {
    home: [{ at: 'home', small: true, do: click('#tabs [data-v="!menu"]'), mark: [[1, '#who']], side: { 1: 'under' }, box: 'body', low: 130 }, { at: 'home', do: until('home', '#h-offline', 'Ready for work'), mark: [[2, '#v-home [data-go=inward]', '#v-home [data-go=newchallan]'], [3, '#h-offline'], [4, '#h-do']] }, { at: 'home', mark: [[5, '#h-late']] }],
    inward: [{ at: 'inward', do: async p => { await p.locator('#m-orders label:has-text("without an order")').click(); await p.fill('#f-description', 'Ring spanner 24 mm'); await p.fill('#f-qty', '6'); await p.fill('#f-party', 'Sample Traders'); await p.fill('#f-vehicle', CAR); }, mark: [[2, '#m-orders label:has-text("on our challan")'], [3, '#m-orders label:has-text("without an order")'], [3, ...F('f-description')], [4, ...F('f-qty', 'f-category')], [5, '#m-form details, #m-form summary'], [6, '#m-form [type=submit]']] }],
    order: [{ at: 'inward', do: async p => { await p.locator('#m-orders label:has-text("Sample Rigging")').first().click(); await p.fill('#f-vehicle', CAR); }, mark: [[1, '#m-orders'], [2, '#m-goods'], [3, ...F('f-vehicle')], [4, '#m-orders label:has-text("without an order")'], [3, '#m-form [type=submit]']] }],
    outward: [{ at: 'outward', do: async p => { await p.fill('#f-description', 'Gear box'); await p.fill('#f-qty', '1'); await p.fill('#f-party', 'Sample Fabrication Works'); await p.fill('#f-vehicle', CRANE); await p.selectOption('#f-category', 'Returnable'); await p.fill('#f-expectedBack', day(9)); }, mark: [[2, '#m-pass-box'], [3, ...F('f-description', 'f-category')], [4, ...F('f-expectedBack')], [5, '#m-form [type=submit]']] }],
    challan: [{ at: 'newchallan', do: async p => { await p.fill('#f-vehicle', CAR); await p.locator('#n-rows [data-d]').first().fill('Sample beam'); await p.locator('#n-rows [data-q]').first().fill('2'); }, mark: [[2, ...F('f-type')], [2, '#n-rows']] }, { at: 'newchallan', do: async p => { await p.fill('#n-receiver-name', 'Sample Fabrication Works'); await p.fill('#n-receiver-address', 'Plot 5, Sample Estate'); await p.fill('#n-sender-name', 'BALSONS site store'); }, mark: [[3, ...F('n-receiver-name', 'n-sender-gstin')], [4, '#n-form [type=submit]']] }, { at: 'challan', open: true, mark: [[5, '#o-print', '#o-wa'], [6, '#o-edit']] }],
    back: [{ at: 'challan', open: true, do: async p => { await p.fill('#b-0', '1'); }, mark: [[2, '#b-form'], [3, '#b-form [type=submit]'], [4, '#o-items']] }, { at: 'challan', open: true, mark: [[6, '#o-close']], low: 30 }],
    workers: [{ at: 'workers', do: async p => { await p.fill('#wk-id', 'BHLS-OR-D-002'); await p.click('#wk-form [type=submit]'); await p.waitForSelector('#wk-go'); }, mark: [[1, '#wk-form', '[data-go="!scan"]'], [2, '#wk-panel'], [3, '#wk-go']] }, { at: 'workers', do: async p => { await p.fill('#wk-id', 'BHLS-OR-C-001'); await p.click('#wk-form [type=submit]'); await p.waitForSelector('#wk-go'); }, mark: [[4, '#wk-panel .gt-worker', '#wk-panel .gt-halt', '#wk-no'], [5, '#wk-panel .bp-field', '#wk-go']] }],
    visitors: [{ at: 'visitors', do: async p => { await p.fill('#f-phone', MOBILE); await p.locator('#f-phone').dispatchEvent('change'); await p.waitForTimeout(500); await fill({ 'f-name': 'Neha Example', 'f-company': 'Sample Inspection Agency', 'f-host': 'Asha Example', 'f-purpose': 'Inspection', 'f-idLast': '12AB' })(p); }, mark: [[1, ...F('f-phone')], [2, ...F('f-name', 'f-host')], [3, ...F('f-idType', 'f-idLast')], [4, '#v-photo'], [4, '#v-form [type=submit]']] }, { at: 'visitors', mark: [[5, '#v-list [data-a="0"]', '#v-list [data-a="1"]']] }],
    vehicles: [{ at: 'vehicles', do: async p => { await p.fill('#f-vehicle', CRANE); await p.locator('#f-vehicle').dispatchEvent('change'); await p.fill('#f-purpose', 'Lifting work'); }, mark: [[1, ...F('f-vehicle')], [2, ...F('f-driver')], [3, ...F('f-vehicleType')], [3, ...F('f-purpose')], [3, '#c-form [type=submit]']] }, { at: 'vehicles', mark: [[4, '#c-list [data-a="0"]']], low: 60 }],
    contractors: [{ at: 'contractors', mark: [[1, '#k-list'], [3, '#k-add'], [4, '#k-new']] }],
    inside: [{ at: 'inside', mark: [[3, '#in-print'], [2, '#in-1-l [data-a="0"]'], [4, '#in-3-l']] }],
    reports: [{ at: 'reports', mark: [[1, ...F('r-day'), '#r-go'], [2, ...F('r-from', 'r-to'), '[data-csv="5"]']] }],
    guard: [{ at: 'home', mark: [[1, '#h-guard']], low: 100 }, { at: 'home', do: async p => { await p.click('#h-guard'); await p.selectOption('#m-mode', 'Guard'); }, mark: [[1, '.bp-win form']], box: WIN }],
    numbers: [{ at: 'data', do: until('data', '#d-nums', '^(?![^]*none)'), mark: [[1, '#d-nums'], [4, '#d-return']] }],
    backup: [{ at: 'data', mark: [[2, '#d-save']] }]
  },
  store: {
    home: [{ at: 'home', mark: [[1, '#h-do'], [2, '#h-tiles'], [3, '#h-due']] }],
    items: [{ at: 'items', do: async p => { await p.click('[data-look=table]'); await p.fill('#i-find', 'spanner'); await p.locator('#i-list tr[data-i] [type=checkbox]').first().check(); }, mark: [[1, ...F('i-find', 'i-state'), '#i-cats'], [2, '[data-look=table]'], [2, '#i-list tr[data-i] [data-k] >> nth=0'], [3, '#i-list tr[data-i] button:has-text("Edit")'], [4, '#i-add'], [5, '#i-keep'], [6, '#i-list .bp-pick label'], [6, '#i-lab', '#i-more']], wide: 1240 }],
    photos: [{ at: 'items', do: async p => { await p.click('[data-look=cards]'); await p.fill('#i-find', 'HF-0'); await p.waitForFunction(() => { const i = document.querySelector('.st-card .st-face img'); return i && i.naturalWidth; }); }, mark: [[1, '[data-look=cards]'], [1, '.st-card:has-text("HF-001") .st-face'], [3, '.st-card:has-text("HF-001") [data-do=open]'], [4, ...F('i-flag')]] }, { at: 'items', do: async p => { await p.click('[data-look=cards]'); await p.click('.st-card:has-text("HF-001") button.st-face'); await p.waitForFunction(() => { const i = document.querySelector('.st-large img'); return i && i.naturalWidth; }); await p.evaluate(() => document.querySelector('.bp-win p.bp-muted').remove()); }, mark: [[2, '.st-large', '.bp-win p >> nth=0']], box: WIN }, { at: 'item:HF-001', do: p => p.waitForFunction(() => { const i = document.querySelector('.st-one .st-face img'); return i && i.naturalWidth; }), mark: [[3, '#it-photo'], [3, '.st-one .st-face']] }],
    tbd: [{ at: 'home', mark: [[1, '#h-tiles [data-go="items:tbd"]']], box: '#h-tiles' }, { at: 'items:tbd', do: async p => { await p.click('[data-look=table]'); await p.locator('#i-list tr:has-text("HF-010") [title="Change In store"]').click(); await p.fill('#c-qty', '6'); }, mark: [[3, '#i-list .bp-editing']], low: 60 }],
    labels: [{ at: 'items', do: async p => { await p.click('[data-look=table]'); await p.locator('#i-list tr[data-i] [type=checkbox]').nth(0).check(); await p.locator('#i-list tr[data-i] [type=checkbox]').nth(1).check(); }, mark: [[1, '#i-list tr[data-i] [type=checkbox] >> nth=0', '#i-list tr[data-i] [type=checkbox] >> nth=1'], [2, '#i-lab']] }, { at: 'items', do: async p => { await p.click('[data-cat="Lifting & Rigging Equipment"]'); await p.click('#i-lab'); await paper(p); }, mark: [[3, '.bp-paper']], box: WIN }],
    issue: [{ at: 'issue', do: async p => { await p.fill('#is-item', 'HF-001'); await p.fill('#is-emp', FITTER); await p.fill('#is-qty', '1'); await p.fill('#is-due', day(7)); await p.fill('#is-site', 'Bay 1'); await pen('#is-pad')(p); }, mark: [[2, '#qs'], [2, ...F('is-item')], [2, ...F('is-emp')], [3, ...F('is-qty')], [3, ...F('is-due')], [3, ...F('is-site')], [4, '#is-pad'], [5, '#is-go']] }],
    kits: [{ at: 'kits', do: click('#k-list button:has-text("KIT-001")'), mark: [[1, '#k-list'], [2, '#k-rows'], [4, ...F('is-emp', 'k-site', 'k-due'), '#k-go'], [5, '#k-edit']] }],
    loans: [{ at: 'loans', mark: [[1, ...F('l-find'), '[data-for=l-show]'], [2, row('#l-list', 'LR-001') + ' [data-a="0"]'], [5, row('#l-list', 'LR-001') + ' button:has-text("WhatsApp")']] }, { at: 'loans', do: line('#l-list', 'HF-001', 'Return'), mark: [[2, '.bp-win .bp-two, .bp-win form > div >> nth=0'], [3, '#r-stock, label:has(#r-stock)']], box: WIN }],
    passes: [{ at: 'passes', do: fill({ 'tp-item': 'LR-003', 'tp-qty': 1, 'tp-to': 'Sample Calibration Lab', 'tp-due': day(10), 'tp-why': 'Load test' }), mark: [[1, ...F('tp-item', 'tp-qty', 'tp-to', 'tp-due')], [2, '#tp [type=submit]'], [4, '#p-list']] }],
    gate: [{ at: 'gate', mark: [[1, '#g-ways'], [5, '#g-all'], [2, '#g-list button:has-text("Accept")'], [3, '#g-list button:has-text("Correct")'], [4, '#g-list button:has-text("Reject")']] }],
    certs: [{ at: 'certs', mark: [[1, '#c-tiles'], [2, '#c-list [data-a="0"]'], [3, '#c-list tr[data-i] [data-k="3"]'], [4, '#c-list [data-a="1"]']], low: 60 }],
    sites: [{ at: 'sites', mark: [[2, '#s-list'], [3, '#s-print', '#s-csv']] }],
    count: [{ at: 'count', do: async p => { await p.locator(row('#n-list', 'HF-001') + ' [data-k="3"]').click(); await p.locator('#n-list .bp-editing input').fill('10'); }, mark: [[1, ...F('n-by')], [2, '#n-print'], [3, '#n-list .bp-editing'], [5, '#n-same', '#n-diff']] }],
    verify: [{ at: 'verify', do: async p => { await p.locator(row('#vf-list', 'HF-003') + ' [data-k="3"]').click(); await p.locator('#vf-list .bp-editing input').fill('2'); }, mark: [[1, '[data-for=vf-show]'], [2, ...F('vf-cat')], [2, '#vf-print'], [3, '#vf-list .bp-editing'], [4, '[data-for=vf-show] [data-value=wait]']], side: { 4: 'under' } }],
    have: [{ at: 'have', mark: [[1, '#hv-list'], [3, '[data-for=hv-show]'], [6, '#hv-report']] }, { at: 'have:list', do: async p => { await p.locator(row('#hv-list', 'HF-003') + ' [title="Change On the shelf"]').click(); await p.locator('#hv-list .bp-editing input').fill('2'); }, mark: [[3, '[data-for=hv-show] [data-value=list]'], [4, '#hv-list .bp-editing']], side: { 3: 'under' } }],
    tobuy: [{ at: 'tobuy', mark: [[1, '#tb-tiles'], [2, '#tb-list tr[data-i] [data-k="1"]'], [3, '[data-for=tb-show]'], [4, '#tb-ask'], [6, '#tb-job']] }, { at: 'tobuy', do: click('#tb-ask'), mark: [[5, '.st-ask'], [5, ...F('ak-by')]], box: WIN }],
    needs: [{ at: 'needs', mark: [[1, '[data-for=nd-show]'], [2, '#nd-list tr[data-i] .bp-tag >> nth=0'], [4, '#nd-list button:has-text("Edit")']] }],
    reports: [{ at: 'reports', mark: [[1, '.st-reports']] }, { at: 'reports:purchase', mark: [[2, ...F('rp-find', 'rp-cat', 'rp-status', 'rp-part')], [3, '#rp-ref'], [3, '#rp-print'], [4, '#rp-csv']] }],
    safety: [{ at: 'safety', mark: [[2, '#gp-list [data-k="4"]'], [3, '#gp-list [data-a="0"]']], low: 40 }],
    quotes: [{ at: 'quotes', do: p => p.fill('#q-find', 'grease'), mark: [[2, '#v-quotes .bp-note'], [1, '#q-list .st-low'], [3, '.ad-tabrow [data-go=rfqs]'], [4, '#q-csv']] }],
    order: [{ at: 'gate:in', do: async p => { await p.fill('.st-goods [data-k=qty]', '3'); await p.fill('.st-goods [data-k=why]', 'One strand is broken'); }, mark: [[1, '.st-goods h2'], [2, '.st-goods .st-came span'], [4, '.st-goods .st-came label'], [4, '.st-goods .st-why'], [3, '.st-goods .bp-btn']], low: 20 }, { at: 'gate:in', mark: [[5, '#g-coming']] }],
    work: [{ at: 'gate:in', mark: [[1, '#g-coming-box h2'], [2, '#g-coming button:has-text("Work is done")']] }, { at: 'gate:in', do: all(click('#g-coming button:has-text("Work is done")'), fill({ 'wd-note': 'Certificate TPI-1180' })), mark: [[3, ...F('wd-qty', 'wd-note')], [4, '.bp-win [type=submit]']], box: WIN }],
    rentals: [{ at: 'rentals', mark: [[2, '#rn-list tr[data-i] [data-k="1"]', '#rn-list tr[data-i] [data-k="3"]'], [4, '#rn-list tr[data-i] td >> nth=-2'], [3, '#rn-list tr[data-i] td >> nth=4', '#rn-list tr[data-i] td >> nth=5'], [5, '#rn-list button:has-text("End")']] }],
    reorder: [{ at: 'reorder', mark: [[2, '#ro-list'], [3, '#ro-print'], [4, '#ro-list [data-k="2"]']] }],
    mode: [{ at: 'home', do: all(p => p.evaluate(() => window.BALSONS.ui.mode()), async p => p.selectOption('#m-mode', { index: 1 })), mark: [[1, '.bp-win form']], box: WIN }],
    log: [{ at: 'log', mark: [[2, ...F('lg-find')], [3, '#lg-csv']], low: 260 }],
    data: [{ at: 'data', mark: [[2, '#d2'], [3, '#d1'], [4, '#d3']] }]
  },
  purchase: {
    home: [{ at: 'home', mark: [[1, '#h-do'], [2, '#h-tiles'], [3, '#h-way .bp-grid']] }],
    needs: [{ at: 'needs', mark: [[2, '#nd-rfq'], [2, '#nd-list tr[data-i] [type=checkbox] >> nth=0'], [4, '#nd-order']], side: { 4: 'under' } }, { at: 'needs', do: async p => { await p.click('#nd-list tr[data-i] [type=checkbox] >> nth=0'); await p.click('#nd-rfq'); await p.check('.bu-ticks [value] >> nth=0'); await p.check('.bu-ticks [value] >> nth=1'); }, mark: [[3, '.bu-ticks'], [3, '.bp-win [type=submit]']], box: WIN }],
    others: [{ at: 'home', do: async p => { await p.click('#h-ask'); await p.fill('#nq-name', 'Barricade tape'); await p.selectOption('#nq-cat', 'Safety and PPE'); await p.selectOption('#nq-uom', 'NOS'); await p.fill('#nq-qty', '30'); await p.fill('#nq-by', day(6)); await p.selectOption('#nq-for', 'Site work'); }, mark: [[2, ...F('nq-name'), '#nq-new'], [3, ...F('nq-qty', 'nq-for')], [3, '#nq-more']], box: WIN }, { at: 'others', do: click('#ot-list tr[data-i] [data-rest] >> nth=0'), mark: [[1, '#ot-ask'], [5, '#ot-list tr[data-i] >> nth=0']], side: { 1: 'under' } }],
    rfqs: [{ at: 'rfqs', do: click('#rq-list [data-rest]'), mark: [[3, '#rq-list tr[data-i] button:has-text("Type in rates")'], [2, '#rq-list tr[data-i] button:text-is("Send")'], [2, '#rq-list tr[data-i] button:has-text("For the vendor")'], [4, '#rq-list tr[data-i] button:has-text("For us")']], side: { 2: 'under', 3: 'left', 4: 'under' } }, { at: 'rfqs', do: async p => { await p.click('#rq-list tr[data-i] button:has-text("Type in rates")'); await p.fill('#rt-r0', '598'); await p.fill('#rt-r1', '21200'); }, mark: [[3, '#rt-list']], box: WIN }],
    quotes: [{ at: 'quotes', mark: [[1, '#q-list .st-low >> nth=0'], [2, '#q-rates'], [3, '#q-plan .bu-two'], [4, '#q-many, #q-one']], side: { 4: 'under' } }],
    orders: [{ at: order('draft'), mark: [[3, '#or-admin'], [2, '#ol-charge'], [1, '#ol-list tr[data-i]'], [1, '#or-terms']] }, { at: order('draft'), do: async p => { await p.click('#or-terms'); await p.fill('.bp-win [name=requiredBy]', day(9)); }, mark: [[1, '.bp-win .bp-field:has([name=requiredBy])']], box: WIN }, { at: order('approved'), mark: [[4, '#or-tell'], [5, '#or-sent']], low: 20 }],
    change: [{ at: order('short'), mark: [[1, '#or-change'], [2, '#or-close'], [4, '#or-more .bp-card:has-text("Papers that went")']], side: { 1: 'under', 2: 'under' } }, { at: order('late'), mark: [[3, '#or-cancel']], side: { 3: 'under' }, low: 20 }],
    work: [{ at: 'orders', do: all(click('#o-new'), p => p.selectOption('#no-kind', 'Service')), mark: [[1, ...F('no-kind')]], box: WIN }, { at: order('work'), mark: [[5, '.or-way'], [4, '#ol-list tr[data-i]']] }],
    deliveries: [{ at: 'deliveries', mark: [[3, '[data-for=dl-show] [data-value=gate]'], [4, '[data-for=dl-show] [data-value=none]'], [1, '#dl-list tr[data-i] >> nth=0'], [2, '#dl-list button:has-text("Remind") >> nth=0']], side: { 2: 'left', 3: 'under', 4: 'under' } }, { at: 'deliveries', do: click('#dl-list button:has-text("Remind")'), mark: [[2, '#ms-text', '#ms-wa', '#ms-mail']], box: WIN }],
    bills: [{ at: order('short'), do: async p => { await p.click('#or-bill'); await p.fill('#nb-no', 'STC/2260'); await p.fill('#nb-q0', '5'); }, mark: [[2, ...F('nb-no', 'nb-date'), '.bp-win .bu-rates'], [2, ...F('nb-file')]], box: WIN }, { at: wrongBill, mark: [[3, '.bu-check tr.bad'], [4, '#bi-pass', '#bi-note'], [5, '#bi-hold']], side: { 5: 'under' } }],
    readbills: [{ at: 'readbills', do: scan, mark: [[1, '[for=rd-add]'], [2, '#rd-next']], low: 330 }, { at: 'readbills', do: all(scan, click('#rd-next')), mark: [[3, '.rd-see'], [3, '#rd-form .bp-two >> nth=0'], [4, '.bp-field:has(#rd-order)'], [4, '.bp-field:has(#rd-paid)'], [4, '.rd-came'], [5, '#rd-f [type=submit]']], side: { 5: 'under' } }],
    findings: [{ own: vendorYear, at: wrongBill, mark: [[1, '.vi-list'], [2, '#bi-pass'], [4, '#bi-hold', '#bi-edit']], side: { 2: 'under', 4: 'under' } }, { own: vendorYear, at: wrongBill, do: all(click('#bi-pass'), fill({ 'pd-0': 'The rest is not paid' })), mark: [[2, '.bp-win .vi-why']], box: WIN }, { own: vendorYear, at: twin, mark: [[3, '#bi-top .bp-note >> nth=0', '.vi-list']] }],
    rules: [{ own: vendorYear, at: 'rules', mark: [[2, '#ru-list tr[data-i] [data-k="4"], #ru-list tr[data-i] td:nth-child(5)'], [4, '[data-for=ru-show]'], [4, '#ru-list tr[data-i] .act >> nth=0']], side: { 2: 'under', 4: 'under' } }],
    after: [{ own: boughtBefore, at: 'pay', mark: [[3, '#py-old tr[data-i] >> nth=0'], [4, '[data-for=py-which] [data-value=ref]']], side: { 4: 'under' } }, { own: boughtBefore, at: g => 'order:' + g.table('Purchase_Orders').at(-1).recordId, mark: [[1, '#or-top']] }],
    pay: [{ at: 'pay', mark: [[1, '#py-list tr[data-i] >> nth=0'], [2, '#py-list button:has-text("Note a payment")']], side: { 2: 'left' } }, { at: 'pay', do: async p => { await p.click('#py-list button:has-text("Note a payment")'); await p.fill('#py-ref', 'UTR-SAMPLE-7'); }, mark: [[2, ...F('py-date', 'py-amount')], [3, ...F('py-tds')], [2, ...F('py-ref')]], box: WIN }, { at: order('approved'), mark: [[4, '#or-advance']], side: { 4: 'under' }, low: 20 }],
    vendors: [{ at: 'vendors', do: click('#v-list tr:has-text("Tools Centre") [data-rest]'), mark: [[1, '#v-new'], [3, '#v-list [data-go^="vendor:"] >> nth=0'], [4, '#v-list tr:has-text("Tools Centre") button:text-is("Block")']], side: { 4: 'left' } }, { at: 'vendors', do: click('#v-list tr:has-text("Tools Centre") button:has-text("Edit")'), mark: [[1, '.bp-win .bp-field:has([name=gstin])'], [2, '.bp-win .bp-field:has([name=size])']], box: WIN }],
    vendor360: [{ own: vendorYear, at: toolsCentre, mark: [[1, '#ve-top .ad-tiles, #ve-top > :last-child'], [2, '#ve-now .bp-card >> nth=0'], [2, '#ve-now .bp-card >> nth=1'], [4, '[data-for=ve-part] [data-value=papers]']], side: { 4: 'under' } }, { own: vendorYear, at: toolsCentre, do: all(click('[data-for=ve-part] [data-value=items]'), p => p.locator('#ve-items tr:has-text("Impact socket 32") button:has-text("Prices")').click()), mark: [[3, '.vi-trend']], box: WIN }],
    spending: [{ at: 'spending', mark: [[1, ...F('sp-month', 'sp-vendor')], [2, '#sp-tiles'], [4, '#sp-csv'], [4, '#sp-vendors'], [3, '#sp-what']] }],
    reports: [{ at: 'reports', mark: [[1, '.st-reports']] }, { at: 'reports:procurement', do: p => p.waitForFunction(() => /1\.|\(/.test(document.querySelector('#rp-list').innerText)), mark: [[2, ...F('rp-status', 'rp-part', 'rp-vendor', 'rp-month')], [3, '#rp-print', '#rp-csv']], low: 420 }],
    log: [{ at: 'log', do: async p => { await p.waitForSelector('#lg-list tr[data-i]'); await p.fill('#lg-find', 'PO-26-27-0002'); }, mark: [[2, ...F('lg-find')]], low: 300 }],
    data: [{ at: 'data', mark: [[2, '#d-save']] }]
  },
  expense: {
    home: [{ at: 'home', mark: [[1, '#h-do'], [2, '#h-tiles'], [4, '#h-cats', '#h-days'], [3, '#h-grid .bp-link >> nth=0']] }],
    quick: [{ at: 'quick', do: lunch, mark: [[1, '#xf-items'], [2, '#x-0-amount'], [2, ...F('xf-walletId')], [3, '#x-0-persons'], [4, ...F('xf-file')], [5, '#xf .ex-save']] }],
    scan: [{ at: 'scan', mark: [[1, '#sc-add']], low: 60 }, { at: 'scan', do: shopBill, mark: [[2, ...F('xf-shop')], [2, ...F('xf-date')], [2, ...F('xf-billNo')], [3, '#x-0-item'], [4, '#xf .ex-save']] }],
    expenses: [{ at: 'expenses', mark: [[1, ...F('ex-find', 'ex-cat', 'ex-who', 'ex-time')], [2, '#ex-list .st-code >> nth=0']], low: 260 }, { at: spent('missing'), mark: [[3, '#xp-edit'], [2, '#xp-hist']], low: 260 }, { at: spent('toll'), mark: [[4, '#xp-back']], low: 120 }],
    funds: [{ at: 'funds', mark: [[1, '#fu-start'], [2, '#fu-in'], [3, '#fu-move'], [4, '#fu-list']], side: { 1: 'under', 2: 'under', 3: 'under' } }],
    count: [{ at: 'count', do: fill({ 'cc-500': 73, 'cc-100': 4, 'cc-20': 2 }), mark: [[1, ...F('cc-who')], [2, '#cc-500', '#cc-1'], [3, '#cc-sum'], [4, '#cc [type=submit]']] }],
    wallets: [{ at: 'wallets', mark: [[2, '#wa-new'], [3, '#wa-list .st-code >> nth=0'], [1, '#wa-list']] }, { at: g => 'wallet:' + g.money.ravi, mark: [[4, '#wl-move'], [4, '#wl-hr'], [5, '#wl-print']], low: 220, side: { 5: 'under' } }],
    advances: [{ at: 'advances', do: all(click('#av-new'), p => p.waitForSelector('.bp-win form')), mark: [[1, '.bp-win form']], box: WIN }, { at: 'advances', mark: [[2, '#av-list button:has-text("Sign") >> nth=0'], [4, '#av-list button:has-text("Money returned") >> nth=0']], low: 60, side: { 2: 'under', 4: 'left' } }],
    own: [{ at: 'own', mark: [[2, '#ow-list tr[data-i] >> nth=0'], [3, '#ow-list button:has-text("Pay back")']], side: { 3: 'under' } }, { at: 'own', do: all(click('#ow-list button:has-text("Pay back")'), p => p.waitForSelector('#pb-from')), mark: [[3, '.bp-win form']], box: WIN }],
    approve: [{ at: 'approve', mark: [[1, '#ap-days'], [3, '#ap-grid'], [4, '#ap-go']] }, { at: spent('dear'), mark: [[2, '#xp-ask button:has-text("It is right")'], [2, '#xp-ask button:has-text("Correct it")']], side: { 2: 'under' } }],
    bills: [{ at: 'bills', mark: [[1, '#bm-list tr[data-i] >> nth=0'], [2, '#bm-list button:has-text("Add the bill") >> nth=0'], [4, '#v-bills button:has-text("Used twice?")']], side: { 2: 'under', 4: 'under' } }],
    regular: [{ at: 'regular', mark: [[1, '#rg-new'], [3, '#rg-due button >> nth=0'], [2, '#rg-due']], side: { 3: 'under' } }],
    costs: [{ at: 'costs', mark: [[1, ...F('co-time', 'co-cat', 'co-who')], [2, '#co-cats', '#co-items'], [3, '#co-ugrid'], [4, '#co-save']] }],
    reports: [{ at: 'reports', mark: [[1, '#v-reports .st-reports, #v-reports .bp-card >> nth=0']] }, { at: 'reports:day', mark: [[2, ...F('rp-day', 'rp-cat', 'rp-who', 'rp-find')], [4, '#rp-print', '#rp-excel'], [3, '#rp-out .bp-link >> nth=0']], low: 300, side: { 4: 'under' } }],
    limits: [{ at: 'limits', mark: [[1, '#lm-now'], [2, '#lm-now button:has-text("Change") >> nth=0'], [3, '#lm-new']], side: { 2: 'left' } }],
    log: [{ at: 'log', do: p => p.waitForSelector('#lg-list tr[data-i]'), mark: [[1, ...F('lg-find', 'lg-what', 'lg-time')], [2, '#lg-list tr[data-i] >> nth=0']], low: 200 }],
    data: [{ at: 'data', mark: [[2, '#d-save']] }]
  }
};

/** The invented items have names of their own, so one of them is given its typical picture here. Only a picture in the public domain is used, because the manual is passed on without the page that names the maker. The line with the maker's name is left out, because the pictures hold invented names only. */
const PHOTOS = (() => {
  const root = {}; new Function('self', readFileSync(join(HOME, 'photos', 'photos.js'), 'utf8'))(root); const { kinds } = root.BALSONS_PHOTOS, kind = 'ring-wrench-offset';
  if (!/CC0|Public domain/.test(kinds[kind][2])) throw new Error('Choose a picture in the public domain for the manual.');
  return 'self.BALSONS_PHOTOS = ' + JSON.stringify({ kinds: { [kind]: kinds[kind] }, items: { [require('../../store-photos.js').mark('Ring spanner 24 mm')]: kind } }) + ';';
})();

const MARGIN = 18;
/** Draws the boxes and numbers on the photographed page, cuts it and answers a WebP picture. It happens outside of the portal, so nothing in the page moves. */
const paint = (canvas, png, marks, cut) => canvas.evaluate(async (_, { png, marks, cut }) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
  const c = document.createElement('canvas'), x = c.getContext('2d'), S = 2; c.width = Math.round(cut.w * S); c.height = Math.round(cut.h * S);
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, -cut.x * S, -cut.y * S); x.scale(S, S); x.translate(-cut.x, -cut.y);
  const place = [];
  for (const m of marks) { x.strokeStyle = '#D0112B'; x.lineWidth = 2.5; const l = Math.max(m.x - 4, cut.x + 2), t = Math.max(m.y - 4, cut.y + 2), r = Math.min(m.x + m.w + 4, cut.x + cut.w - 2), b = Math.min(m.y + m.h + 4, cut.y + cut.h - 2); x.beginPath(); x.roundRect(l, t, r - l, b - t, 7); x.stroke(); }
  for (const m of marks) {
    const R = 13; const beside = m.side === 'left' || m.side === 'right'; let px = Math.min(Math.max(m.side === 'left' ? m.x - 5 - R : m.side === 'right' ? m.x + m.w + 5 + R : m.side === 'under' ? m.x + m.w / 2 : m.x - 11, cut.x + R + 2), cut.x + cut.w - R - 2), py = Math.min(Math.max(beside ? m.y + m.h / 2 : m.side === 'under' ? m.y + m.h + 5 : m.y - 9, cut.y + R + 2), cut.y + cut.h - R - 2);
    while (place.some(q => Math.hypot(q[0] - px, q[1] - py) < 2 * R)) px += 2 * R + 2;
    place.push([px, py]); x.beginPath(); x.arc(px, py, R, 0, 7); x.fillStyle = '#D0112B'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke();
    x.fillStyle = '#fff'; x.font = '700 16px Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(m.n), px, py + 1);
  }
  return c.toDataURL('image/webp', 0.86).split(',')[1];
}, { png, marks, cut });

async function boxOf(p, sel) { const l = p.locator(sel), n = await l.count(); for (let i = 0; i < Math.min(n, 12); i++) { const b = await l.nth(i).boundingBox(); if (b && b.width && b.height) return b; } return null; }
const union = list => { const x = Math.min(...list.map(b => b.x)), y = Math.min(...list.map(b => b.y)); return { x, y, w: Math.max(...list.map(b => b.x + b.width)) - x, h: Math.max(...list.map(b => b.y + b.height)) - y }; };

async function take(world, seat, topic, i, shot) {
  const page_ = shot.seat || seat, who = page_ === 'expense' ? 'admin' : page_, phone = shot.form || shot.small || who === 'gate', d = await W.device(world.browser, world.g, world.base + (shot.form ? 'hr-register.html?lang=en' : PAGE[page_]), { viewport: phone ? { width: 400, height: shot.form ? 4600 : shot.small ? 740 : 2600 } : { width: shot.wide || 1366, height: 1700 }, deviceScaleFactor: 2, locale: 'en-IN', timezoneId: 'Asia/Kolkata', reducedMotion: 'reduce' }); if (who === 'store') await d.ctx.route('**/photos/photos.js', r => r.fulfill({ contentType: 'text/javascript', body: PHOTOS }));
  const p = await d.page(), warn = m => { world.problems.push(`${seat}:${topic} ${i + 1}: ${m}`); };
  p.setDefaultTimeout(6000);
  try {
    if (shot.form) await p.waitForSelector('#name');
    else if (shot.sheet) { await p.goto('about:blank'); await p.setContent(addRecordTab(world.g)); }
    else if (!shot.out) {
      if (shot.first) world.g.as('admin', 'saveSeat', { seat: who, pin: FIRST });
      await W.signIn(p, world.g, who, shot.first ? FIRST : world.g.pins[who], { admin: 'Site Admin', hr: 'Meena Example', gate: 'Bikash Example', store: 'Kavita Example', purchase: 'Rohit Example' }[who]); if (!shot.first) { await W.open(p); await W.settled(p); if (shot.at && !shot.open) await p.evaluate(x => { location.hash = x; }, typeof shot.at === 'function' ? shot.at(world.g) : shot.at); }
      if (shot.open) { await p.evaluate(id => { location.hash = 'challan:' + id; }, world.g.table('Challans').at(-1).recordId); await p.waitForSelector('#b-form'); }
      if (shot.offline) { await d.net(false); await p.waitForTimeout(600); }
      if (shot.update) await p.evaluate(() => window.BALSONS.ui.toast('A new version is ready.', { label: 'Update', run: () => {} }));
      await p.waitForTimeout(250);
    }
    if (shot.do) await shot.do(p, world.g);
    await p.waitForTimeout(250);
    await p.addStyleTag({ content: '#env, #bp-gate .bp-tag { display: none !important; } input, textarea { caret-color: transparent !important; }' + (shot.bar || shot.small ? '' : '.ad-tabs { display: none !important; } ') + (shot.update ? '' : '#bp-toast { display: none !important; }') });
    if (p.viewportSize().height > 1000 && shot.bar) await p.setViewportSize({ width: p.viewportSize().width, height: shot.short || 700 });
    await p.evaluate(() => { window.scrollTo(0, 0); if (document.activeElement && !document.activeElement.closest('.bp-editing')) document.activeElement.blur(); }); await p.waitForTimeout(120);
    const tall = await p.evaluate(() => { const w = document.querySelector('.bp-win > div'); return w ? w.scrollHeight - w.clientHeight : 0; });
    if (tall > 0) { const v = p.viewportSize(); await p.setViewportSize({ width: v.width, height: v.height + tall + 40 }); await p.waitForTimeout(120); }
    await p.mouse.move(1, 1);
    const marks = [];
    for (const [n, ...list] of shot.mark) { const found = (await Promise.all(list.map(s => boxOf(p, s)))).filter(Boolean); if (!found.length) warn('nothing to mark for step ' + n + ': ' + list.join(' | ')); else marks.push({ n, side: (shot.side || {})[n], ...union(found) }); }
    if (!marks.length) return null;
    // The cut: the cards or the window around the marks, from the topmost to the lowest mark.
    const all = union(marks.map(m => ({ x: m.x, y: m.y, width: m.w, height: m.h }))), page = await p.evaluate(() => ({ w: document.documentElement.scrollWidth, h: Math.max(document.documentElement.scrollHeight, innerHeight) }));
    const frame = shot.box ? await boxOf(p, shot.box) : null, main = await boxOf(p, 'main') || { x: 0, y: 0, width: page.w, height: page.h };
    let x, y, w, h;
    if (frame && shot.box !== 'body') { x = frame.x - 8; y = frame.y - 8; w = frame.width + 16; h = frame.height + 16; if (shot.from) { const b = await boxOf(p, shot.from); w -= b.x - 14 - x; x = b.x - 14; } if (h > 1250 && !shot.whole) { const y0 = all.y - y < 420 ? y : all.y - 70, y1 = Math.min(y + h, all.y + all.h + 40); y = y0; h = y1 - y0; } }
    else if (frame) { x = 0; w = shot.right || page.w; y = shot.low ? all.y + all.h + 40 - shot.low : 0; h = shot.top || (shot.low ? shot.low : p.viewportSize().height); }
    else {
      const heads = await p.evaluate(ys => Array.from(document.querySelectorAll('main h2, main h3')).map(e => e.getBoundingClientRect()).filter(r => r.height && r.bottom <= ys + 4 && ys - r.top < 260).map(r => r.top), all.y);
      // The cards beside each other that hold a mark, the whole line of a list with its headings, and a little room.
      const near = await p.evaluate(([x0, y0, x1, y1]) => {
        const box = r => [r.left, r.right, r.top, r.bottom], hit = e => { const r = e.getBoundingClientRect(); return r.width && r.bottom > y0 && r.top < y1 && r.right > x0 && r.left < x1 ? box(r) : null; }, get = q => Array.from(document.querySelectorAll(q)).map(hit).filter(Boolean);
        const lines = Array.from(document.querySelectorAll('main tbody tr, main .hr-card, main li')).filter(e => { const r = e.getBoundingClientRect(); return hit(e) && r.height < 700 && (r.top < y0 && r.bottom > y0 || r.top < y1 && r.bottom > y1); });
        return { cards: get('main .bp-card, main#main > section, main form > section'), lines: lines.map(e => box(e.getBoundingClientRect())).concat(lines.map(e => e.closest('table') && e.closest('table').tHead).filter(Boolean).map(e => e.getBoundingClientRect()).filter(r => r.height && y0 - r.top < 500).map(box)) };
      }, [all.x, all.y, all.x + all.w, all.y + all.h]);
      const left = Math.min(all.x, ...near.cards.map(c => c[0])), right = Math.max(all.x + all.w, ...near.cards.map(c => c[1])), up = Math.min(all.y - 20, ...near.lines.map(c => c[2] - 8)), down = Math.max(all.y + all.h, ...near.lines.map(c => c[3]));
      x = near.cards.length ? Math.max(0, left - MARGIN) : 0; w = near.cards.length ? Math.min(page.w, right + MARGIN) - x : page.w; y = Math.max(0, Math.min(up, ...(heads.length ? [Math.max(...heads) - 14] : []))); h = Math.min(page.h, down + MARGIN + (shot.low || 0)) - y;
    }
    const cut = { x: Math.max(0, x), y: Math.max(0, y), w: Math.min(w, page.w - Math.max(0, x)), h };
    const png = (await p.screenshot({ fullPage: !shot.bar && !shot.small && !shot.box, animations: 'disabled' })).toString('base64');
    if (d.errors.length) warn('page error: ' + d.errors[0]);
    const webp = Buffer.from(await paint(world.canvas, png, marks, cut), 'base64'), file = `${seat}-${topic}-${i + 1}.webp`;
    writeFileSync(join(OUT, file), webp);
    return { file, w: Math.round(cut.w), h: Math.round(cut.h) };
  } catch (e) { warn(e.message.split('\n').slice(0, 3).join(' ')); return null; } finally { await d.ctx.close(); }
}

if (process.argv[1] && process.argv[1].endsWith('shots.mjs')) {
  const only = process.argv.slice(2), jobs = [], old = existsSync(LIST) ? (() => { const self = {}; new Function('self', readFileSync(LIST, 'utf8'))(self); return self.BALSONS_PICTURES.files; })() : {}, files = {};
  mkdirSync(OUT, { recursive: true });
  for (const [seat, set] of Object.entries(SHOTS)) for (const [topic, list] of Object.entries(set)) { const wanted = !only.length || only.includes(seat) || only.includes(seat + ':' + topic); (files[seat] = files[seat] || {})[topic] = wanted ? [] : (old[seat] || {})[topic] || []; if (wanted) list.forEach((s, i) => jobs.push([seat, topic, i, s])); }
  process.env.LANGUAGE = 'en_GB';                                      // the browser then writes a date with the day first, as in India
  const s = await W.serve(), browser = await W.startBrowser(), problems = [];
  // Several workers, each with a site of its own, because one seat can be open on one device only.
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, async () => {
    const canvas = await (await (await browser.newContext()).newPage()).evaluateHandle(() => document.body), world = { browser, base: s.base, canvas, problems };
    for (let job; (job = jobs.shift());) { world.g = site(); if (job[3].own) job[3].own(world.g); else if (job[0] === 'expense') spending(world.g); const r = await take(world, ...job); if (r) files[job[0]][job[1]][job[2]] = r; }
  }));
  await browser.close(); s.server.close();
  for (const set of Object.values(files)) for (const k of Object.keys(set)) set[k] = set[k].filter(Boolean);
  const kept = new Set(Object.values(files).flatMap(x => Object.values(x).flat()).map(f => f.file));
  readdirSync(OUT).filter(f => !kept.has(f)).forEach(f => rmSync(join(OUT, f)));
  writeFileSync(LIST, '/* Written by tools/manual/shots.mjs: the pictures of the help and the manual, and the version that they show. */\nself.BALSONS_PICTURES = ' + JSON.stringify({ version: D.VERSION, files }, null, 1).replace(/\{\n\s+"file": ("[^"]+"),\n\s+"w": (\d+),\n\s+"h": (\d+)\n\s+\}/g, '{ "file": $1, "w": $2, "h": $3 }') + ';\n');
  problems.sort().forEach(x => console.log(x)); console.log(kept.size + ' pictures'); process.exit(problems.length ? 1 : 0);
}
