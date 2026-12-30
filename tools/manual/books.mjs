/* Makes the two manual PDFs and the quick-cards in help/. Run it after shots.mjs, or after a change of a help text.
 * Use: node tools/manual/books.mjs
 * tools/manual/made.json keeps a mark of what each PDF was made from. A test compares it, so that an old PDF is never published with a new help. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CHAPTERS, HELP, bookHtml, pictures } from './page.mjs';
import { CARDS, cardHtml } from './cards.mjs';

const HOME = join(import.meta.dirname, '..', '..');
export const BOOKS = { en: 'BALSONS_v2027_User_Manual_EN.pdf', hi: 'BALSONS_v2027_User_Manual_HI.pdf' };
/** What a PDF is made from: its page and the pictures in it. */
export function source(html) { const h = createHash('sha256').update(html); for (const f of new Set(html.match(/help\/pictures\/[\w-]+\.webp/g) || [])) h.update(readFileSync(join(HOME, f))); return h.digest('hex').slice(0, 16); }
export const sources = () => ({ ...Object.fromEntries(Object.entries(BOOKS).map(([l, f]) => [f, source(bookHtml(l))])), ...Object.fromEntries(Object.entries(CARDS).map(([s, c]) => [c.file, source(cardHtml(s))])) });
export const pagesOf = file => execFileSync('pdftotext', ['-layout', file, '-'], { maxBuffer: 1 << 28 }).toString().split('\f').slice(0, -1);

/** The number of the page on which each heading stands. The contents pages come first and are skipped: a heading is the last line that starts with its number. */
function find(file) {
  const out = {}, pages = pagesOf(file), titles = CHAPTERS.flatMap((c, n) => Array.from({ length: Object.keys(HELP[c].topics).length + 1 }, (_, m) => n + 1 + '.' + (m + 1)));
  pages.forEach((text, i) => { for (const line of text.split('\n')) { const m = /^\s*(\d\.\d{1,2})\s+\S/.exec(line); if (m && titles.includes(m[1])) out[m[1]] = i + 1; } });
  CHAPTERS.forEach((c, n) => { out[n + 1] = out[n + 1 + '.1']; });
  const lost = titles.filter(t => !out[t]); if (lost.length) throw new Error('No page was found for ' + lost.join(', ') + ' in ' + file);
  out[CHAPTERS.length + 1] = pages.length;
  return out;
}
async function main() {
  const { chromium } = await import('playwright'), browser = await chromium.launch(), start = Date.now();
  const paper = async (html, file, options) => {
    const p = await browser.newPage(), base = 'http://book.local/';        // answered here, nothing goes to a network
    await p.route('**/*', r => { const f = r.request().url().slice(base.length); return f ? r.fulfill({ contentType: 'image/webp', body: readFileSync(join(HOME, f)) }) : r.fulfill({ contentType: 'text/html', body: html }); });
    await p.goto(base); await p.evaluate(() => document.fonts.ready);
    // A PDF keeps a JPEG as it is. Other pictures would be stored without loss, several times larger.
    await p.evaluate(async () => { for (const i of document.querySelectorAll('figure img')) { await i.decode(); const b = await createImageBitmap(i), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0); i.src = URL.createObjectURL(await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.72))); await i.decode(); } }).catch(e => { throw new Error(file + ': ' + e.message); });
    const out = join(HOME, 'help', file), print = () => p.pdf({ path: out, preferCSSPageSize: true, printBackground: true, tagged: true, outline: true, ...options });
    await print(); return { p, out, print };
  };
  const book = async lang => {
    const foot = '<div style="width:100%;padding:0 14mm;font:8px Arial,sans-serif;color:#4C6168;display:flex;justify-content:space-between"><span>BALSONS v2027 ' + (lang === 'hi' ? 'User Manual (Hindi)' : 'User Manual') + ', version ' + pictures().version + '</span><span class="pageNumber"></span></div>';
    const b = await paper(bookHtml(lang), BOOKS[lang], { displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: foot });
    // Printed again until the numbers in the contents are the pages on which the headings stand.
    for (let first = find(b.out), n = 0; ; n++) {
      await b.p.evaluate(pages => document.querySelectorAll('.contents a').forEach(a => { a.querySelector('b').textContent = pages[a.firstElementChild.textContent]; }), first); await b.print();
      const now = find(b.out); if (JSON.stringify(now) === JSON.stringify(first)) break;
      if (n > 4) throw new Error('The page numbers of ' + BOOKS[lang] + ' do not settle.'); first = now;
    }
    await b.p.close();
  };
  await Promise.all([...Object.keys(BOOKS).map(book), ...Object.keys(CARDS).map(async s => { const c = await paper(cardHtml(s), CARDS[s].file); const over = await c.p.evaluate(() => Array.from(document.querySelectorAll('.card')).filter(x => x.scrollHeight > x.clientHeight + 1).length); if (over) throw new Error(CARDS[s].file + ': the text is longer than the card'); await c.p.close(); })]);
  await browser.close();
  writeFileSync(join(HOME, 'tools', 'manual', 'made.json'), JSON.stringify(sources(), null, 1) + '\n');
  console.log(Object.keys(sources()).length + ' PDFs in ' + Math.round((Date.now() - start) / 1000) + ' s');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
