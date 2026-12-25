/* Phase 7: a full year of a busy site. The Google stand-in counts what is read, because in real Google the reading of cells takes the time. The real times are measured in Google TEST. */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readyGoogle } from './google-emulator.mjs';
import { SIZE, fillYear } from './load-data.mjs';
import * as W from './browser.mjs';

let g, made;
before(() => { g = readyGoogle(); made = fillYear(g); });

describe('A full year', () => {
test('R-NF-06 the databases hold 1,000 workers, 2,000 items, 50,000 gate entries and 100,000 audit rows, and each request reads only what it needs', () => {
  assert.ok(made.workers >= SIZE.workers && made.items >= SIZE.items && made.gate >= SIZE.gate, JSON.stringify(made)); assert.ok(g.sheet('admin', 'Audit_Log').getLastRow() > SIZE.audit);
  for (const f of Object.values(g.files)) if (f.sheets) assert.ok(f.sheets.reduce((n, s) => n + s.getMaxRows() * s.getMaxColumns(), 0) < 6e6, f.name + ' stays far below the 10 million cells of Google Sheets');
  let cells = 0; g.onRead = (_, n) => { cells += n; }; const cost = fn => { cells = 0; const r = fn(); assert.ok(r.ok, r.error); return [cells, r]; };
  const month = new Date().toISOString().slice(0, 7);
  for (const [name, most, fn] of [['one page of the audit log', 60000, () => g.as('admin', 'auditLog', { size: 100 })], ['the history of one worker', 120000, () => g.as('hr', 'history', { table: 'Employees', recordId: 'load-w-00000007' })], ['one day of the Gate', 120000, () => g.as('gate', 'gateDay', { date: new Date(Date.now() - 40 * 86400000).toISOString().slice(0, 10) })], ['the monthly summary', 1200000, () => g.as('admin', 'monthlySummary', { month })]]) { const [n] = cost(fn); assert.ok(n <= most, `${name} reads ${n} cells, at most ${most}`); }
  g.onRead = null;
});
test('R-NF-03, R-NF-06 a new device loads in few requests, and search in 1,000 workers or 2,000 items answers in half a second', async () => {
  const site = await W.serve(), browser = await W.startBrowser();
  try {
    const devices = await Promise.all([['hr', 'hr.html', ['monthly'], 20], ['store', 'store.html', ['items'], 25], ['admin', 'index.html', ['hr', 'store'], 45], ['gate', 'gate.html', ['inward'], 35]].map(async ([seat, page, screens, most]) => {
      const d = await W.device(browser, g, site.base + page, { viewport: { width: 360, height: 740 } }), p = await d.page(); p.setDefaultTimeout(60000); await W.signIn(p, g, seat); await W.open(p); await W.settled(p); assert.ok(d.sent <= most, `${seat}: ${d.sent} requests, at most ${most}`);
      const n = await p.evaluate(() => [window.BALSONS.records.list('Employees').length, window.BALSONS.records.list('Tools').length]); if (seat !== 'gate') assert.ok(n[0] >= SIZE.workers || seat === 'store'); if (seat === 'store') assert.ok(n[1] >= SIZE.items);
      return [d, p, seat, screens];
    }));
    // One seat after the other, and the quickest of five rounds for each word: the time of the portal counts, not that of the other tests that run on the same machine. The slowest word decides.
    for (const [d, p, seat, screens] of devices) {
      for (const v of screens) { await p.evaluate(x => { location.hash = x; }, v); await p.waitForSelector('#v-' + v); await p.waitForTimeout(300);
        const ms = await p.evaluate(async () => { const best = {}; for (let round = 0; round < 5; round++) for (const word of ['a', '77', 'type 77']) { const i = Array.from(document.querySelectorAll('main input[type=search], #main input[type=search]')).find(x => x.offsetParent), t = performance.now(); i.value = word; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(ok => requestAnimationFrame(() => setTimeout(ok, 0))); best[word] = Math.min(best[word] || Infinity, performance.now() - t); } return Math.max(...Object.values(best)); });
        assert.ok(ms < 500, `${seat} ${v}: a search takes ${Math.round(ms)} ms`); }
      assert.deepEqual(d.errors, []); await d.ctx.close();
    }
  } finally { await browser.close(); site.server.close(); site.server.closeAllConnections(); }
});
});
