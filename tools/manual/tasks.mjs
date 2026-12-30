/* Does every task of the operator sheets (sheets.mjs) in the portals, with nothing but the words of the manual: a button, a field or a screen is found only by the name that the help gives it.
 * It works on the invented site. It shows that the manual names the right things in the right order. It does not show that a person understands it.
 * Use: node tools/manual/tasks.mjs [hr:payroll ...]. TASK_PICTURES=<folder> keeps a picture of the screen where a task stopped. */
import * as W from '../../tests/browser.mjs';
import { site, spending, day, MONTH, CAR, CRANE, ENGINEER, FITTER, FACE, MOBILE, papers } from './data.mjs';
import { BEFORE, TASKS } from './tasklist.mjs';

const PAGE = { admin: 'index.html', hr: 'hr.html', gate: 'gate.html', store: 'store.html', purchase: 'purchase.html', expense: 'expense.html' }, NAME = { admin: 'Site Admin', expense: 'Site Admin', hr: 'Meena Example', gate: 'Bikash Example', store: 'Kavita Example', purchase: 'Rohit Example' };
const quote = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The hands and the eyes of a person with the manual. */
export function person(p, g, seat) {
  const top = async () => { const w = p.locator('.bp-win:visible'); return await w.count() ? w.last() : p.locator('body'); };
  const first = async list => { const end = Date.now() + 15000; for (;;) { for (const l of typeof list === 'function' ? await list() : list) for (const x of await l.all()) if (await x.isVisible() && await x.isEnabled()) return x; if (Date.now() > end) return null; await p.waitForTimeout(60); } };
  const me = {
    g, p,
    /** Presses what carries this name: the whole name first, then a name that begins with it. near: only in the line or on the card with this text. */
    press: async (name, near) => {
      const x = await first(async () => {      // looked up again each time, because a window that saves closes by itself
        const all = await top(), named = p.getByRole('button', { name: new RegExp('^\\s*' + quote(name)) }), box = near ? all.locator('tr, li, article, section, .bp-card').filter({ hasText: near }).filter({ has: named }).last() : all;
        return [box.getByRole('tab', { name: new RegExp('^\\s*' + quote(name) + '\\s*\\d*$') }), box.locator('#main, main').getByRole('button', { name: new RegExp('^\\s*' + quote(name) + '\\s*\\d*$') }), box.getByRole('button', { name, exact: true }), box.getByRole('tab', { name, exact: true }), box.getByRole('link', { name, exact: true }), box.getByRole('button', { name: new RegExp('^\\s*' + quote(name)) }), box.locator('summary, [role=button], td').filter({ hasText: new RegExp('^\\s*' + quote(name)) })];
      });
      if (!x) throw new Error('there is nothing to press with the name "' + name + '"' + (near ? ' beside "' + near + '"' : ''));
      await x.click(); await p.waitForTimeout(120);
    },
    dots: near => me.press('More steps', near),
    /** Fills in the field with this name. A choice is made by its words. */
    fill: async (name, value) => {
      const x = await first(async () => { const box = await top(); return [new RegExp('^\\s*' + quote(name) + '\\s*\\*?\\s*$'), new RegExp('^\\s*' + quote(name))].map(r => box.locator('.bp-field').filter({ has: p.locator('label', { hasText: r }) }).locator('input:not([type=checkbox]), select, textarea')).concat(box.locator('label').filter({ has: p.locator('span', { hasText: new RegExp('^\\s*' + quote(name)) }) }).locator('input, select')); });
      if (!x) throw new Error('there is no field with the name "' + name + '"');
      if (Array.isArray(value)) await x.setInputFiles(value[0]); else if (await x.evaluate(e => e.tagName) === 'SELECT') await x.selectOption(value instanceof RegExp ? await x.evaluate((e, r) => Array.from(e.options).find(o => new RegExp(r).test(o.text)).value, value.source) : { label: value }); else { await x.fill(String(value)); await x.press('Tab'); }
      await p.waitForTimeout(60);
    },
    tick: async name => { const x = await first([(await top()).locator('label').filter({ hasText: name })]); if (!x) throw new Error('there is nothing to tick with the name "' + name + '"'); await x.click(); },
    /** A screen from the menu, as the manual says it: at the left, or on a phone behind the key Menu. */
    menu: async (...names) => { if (!await p.locator('#nav').isVisible()) await p.locator('#tabs').getByText('Menu', { exact: true }).click(); for (const n of names) { const x = await first([p.locator('#nav').getByRole('button').filter({ hasText: new RegExp('^\\s*' + quote(n) + '\\s*\\d*\\s*$') })]); if (!x) throw new Error('the menu has no entry "' + n + '"'); await x.click(); await p.waitForTimeout(120); } },
    /** Waits until these words can be read. */
    see: async (...words) => { for (const w of words) { const end = Date.now() + 15000; for (;;) { const t = (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' '); if (w instanceof RegExp ? w.test(t) : t.toLowerCase().includes(w.toLowerCase())) break; if (Date.now() > end) throw new Error('these words are not on the screen: ' + w); await p.waitForTimeout(80); } } },
    /** What stands in the field with this name. */
    reads: async (name, words) => { const x = await first([p.getByLabel(name)]); if (!x || !(await x.inputValue()).includes(words)) throw new Error('the field "' + name + '" does not show ' + words); },
    /** Presses a key that asks for a file, and gives the file. */
    give: async (file, ...at) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), me.press(...at)]); await c.setFiles(file); },
    paper: async (...words) => { await p.waitForFunction(() => { const f = document.querySelector('.bp-paper iframe'); return f && f.contentDocument.body.textContent.length > 50; }); const t = await p.evaluate(() => document.querySelector('.bp-paper iframe').contentDocument.body.innerText); for (const w of words) if (!t.toLowerCase().includes(w.toLowerCase())) throw new Error('the paper does not show ' + w); await me.press('Close'); },
    sign: async () => { const b = await (await first([(await top()).locator('canvas')])).boundingBox(); await p.mouse.move(b.x + 20, b.y + 60); await p.mouse.down(); await p.mouse.move(b.x + 120, b.y + 25, { steps: 5 }); await p.mouse.move(b.x + 200, b.y + 70, { steps: 5 }); await p.mouse.up(); },
    /** Clicks a value in a line, types the new one and presses Enter. */
    value: async (near, title, value) => { const x = await first([p.locator('tr').filter({ hasText: near }).locator('[title="Change ' + title + '"]')]); if (!x) throw new Error('the value "' + title + '" beside "' + near + '" cannot be clicked'); await x.click(); const i = p.locator('.bp-editing input, .bp-editing select, .bp-editing textarea').first(); if (await i.evaluate(e => e.tagName) === 'SELECT') await i.selectOption({ label: value }); else await i.fill(String(value)); await i.press('Enter'); await p.waitForTimeout(150); },
    row: (table, test) => g.table(table).find(test),
    /** The server has it. */
    kept: async (what, test) => { const end = Date.now() + 15000, here = () => { try { return test(); } catch (e) { return false; } };      // on a slow machine the record is not there yet
      while (!here()) { if (Date.now() > end) throw new Error('the server did not get it: ' + what); await p.waitForTimeout(80); } },
    file: async press => { const [f] = await Promise.all([p.waitForEvent('download'), press()]); return f.suggestedFilename(); },
    seat
  };
  return me;
}

export async function runTasks(only = [], hands = 4) {
  const s = await W.serve(), browser = await W.startBrowser(), jobs = [], done = [];
  for (const [seat, list] of Object.entries(TASKS)) for (const [topic, act] of Object.entries(list)) if (!only.length || only.includes(topic) || only.includes(seat)) jobs.push([seat, topic, act]);
  await Promise.all(Array.from({ length: Math.min(hands, jobs.length) }, async () => {
    for (let job; (job = jobs.shift());) {
      const [seat, topic, act] = job, g = site(), phone = seat === 'gate', d = await W.device(browser, g, s.base + PAGE[seat], { viewport: phone ? { width: 400, height: 760 } : { width: 1366, height: 900 }, locale: 'en-IN', timezoneId: 'Asia/Kolkata', acceptDownloads: true }), p = await d.page(); p.setDefaultTimeout(15000);
      let fault = ''; if (BEFORE[topic]) BEFORE[topic](g); if (seat === 'expense') spending(g);
      try { if (topic !== 'common:signin') { const own = seat === 'expense' ? 'admin' : seat; await W.signIn(p, g, own, g.pins[own], NAME[seat]); await W.open(p); await W.settled(p); } await act(person(p, g, seat), { d, day, MONTH, CAR, CRANE, ENGINEER, FITTER, FACE, MOBILE, papers: () => papers(browser, g), name: NAME[seat] }); if (d.errors.length) fault = 'page error: ' + d.errors[0]; }
      catch (e) { fault = e.message.split('\n').slice(0, 2).join(' '); if (process.env.TASK_PICTURES) await p.screenshot({ path: process.env.TASK_PICTURES + '/' + seat + '-' + topic.replace(':', '-') + '.png' }); }
      done.push([seat, topic, fault]); await d.ctx.close();
    }
  }));
  await browser.close(); s.server.close(); return done.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
}

if (process.argv[1] && process.argv[1].endsWith('tasks.mjs')) {
  const done = await runTasks(process.argv.slice(2)), bad = done.filter(x => x[2]);
  done.forEach(x => console.log((x[2] ? 'NO  ' : 'yes ') + x[0] + '  ' + x[1] + (x[2] ? '  ' + x[2] : ''))); console.log(done.length - bad.length + ' of ' + done.length + ' tasks were done with the words of the manual.'); process.exit(bad.length ? 1 : 0);
}
