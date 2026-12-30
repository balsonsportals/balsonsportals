/* The manual as one HTML file for the screen, and as a page for the PDF. Both are made from the help texts of the portals, so the help, the manual and the PDFs always say the same.
 * The file for the screen holds its fonts and pictures itself: it opens from a phone or a USB stick without internet. */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ABOUT, WORDS } from './words.mjs';

const HOME = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), require = createRequire(import.meta.url), D = require('../../shared/dictionary.js');
export const MANUAL = 'BALSONS_v2027_User_Manual.html', CHAPTERS = ['common', 'admin', 'hr', 'gate', 'store', 'purchase', 'expense'];
export const HELP = Object.fromEntries(CHAPTERS.map(c => [c, require('../../' + c + '-help.js')]));
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function pictures() { const f = join(HOME, 'help', 'pictures.js'), self = {}; if (existsSync(f)) new Function('self', readFileSync(f, 'utf8'))(self); return self.BALSONS_PICTURES || { version: D.VERSION, files: {} }; }
const data = (file, type) => 'data:' + type + ';base64,' + readFileSync(join(HOME, file)).toString('base64');
export const fonts = () => readFileSync(join(HOME, 'fonts', 'fonts.css'), 'utf8').split('\n').filter(l => !/JetBrains/.test(l)).join('\n').replace(/url\(([^)]+)\)/g, (_, f) => 'url(' + data('fonts/' + f, 'font/woff2') + ')');
export const logo = () => data('icons/logo.png', 'image/png');

const T = {
  en: { title: 'User Manual', sub: 'JTRWF Project. Admin, HR, Main Gate, Store, Purchase and Expense', contents: 'Contents', chapter: 'Chapter', faq: 'Questions and answers', words: 'Words on the screen', wordsNote: 'Buttons and menus are in English in every portal. This list explains the words that you meet most often.', about: 'It describes version ', names: 'Every name, company, vehicle and number in the pictures is invented.', nums: 'The red numbers in a picture are the numbers of the steps.', find: 'Search the manual', none: 'Nothing matches. Try another word.', top: 'Contents', help: 'The same help stands in each portal under Manual & Help/FAQ. Ask Admin when something is not in this manual.' },
  hi: { title: 'उपयोग पुस्तिका', sub: 'JTRWF प्रोजेक्ट। Admin, HR, Main Gate, Store, Purchase और Expense', contents: 'विषय सूची', chapter: 'अध्याय', faq: 'सवाल और जवाब', words: 'स्क्रीन के शब्द', wordsNote: 'हर पोर्टल में बटन और मेनू अंग्रेज़ी में हैं। यह सूची सबसे ज़्यादा दिखने वाले शब्दों का मतलब बताती है।', about: 'यह इस संस्करण के लिए है: ', names: 'तस्वीरों के सभी नाम, कंपनियाँ, वाहन और नंबर बनावटी हैं।', nums: 'तस्वीर के लाल अंक कदमों के अंक हैं।', find: 'पुस्तिका में खोजें', none: 'कुछ नहीं मिला। दूसरा शब्द लिखें।', top: 'विषय सूची', help: 'यही सहायता हर पोर्टल में Manual & Help/FAQ में है। जो इस पुस्तिका में न हो, वह Admin से पूछें।' }
};
const name = (c, i) => HELP[c].title[i].replace(/ (help|सहायता)$/, '');

/** The width of each picture of a topic on paper, in mm: near its size on the screen, but small enough that the topic stays on one page. Phone pictures stand beside each other. */
function paper(list, first) {
  const wide = list.filter(p => p.w >= 460), size = wide.map(p => Math.min(180, p.w * 0.17, 165 * p.w / p.h)), high = wide.reduce((n, p, i) => n + size[i] * p.h / p.w + 3, 0), fit = Math.max(0.6, Math.min(1, (first ? 140 : 176) / (high || 1)));
  return list.map(p => (p.w >= 460 ? size[wide.indexOf(p)] * fit : Math.min(56.5, 185 * p.w / p.h)).toFixed(1));
}
/** All chapters in one language. src(file) gives the picture, pages gives the page numbers for the contents of the PDF. */
export function chapters(lang, src, pages) {
  const i = lang === 'hi' ? 1 : 0, t = T[lang], P = pictures();
  const figure = (c, k, title) => { const l = (P.files[c] || {})[k] || []; return l.length ? '<div class="pics">' + l.map((p, n) => '<figure' + (p.w < 460 ? ' class="phone"' : '') + ' style="--mm:' + paper(l, k === 'home')[n] + 'mm;--px:' + p.w + 'px"><img ' + src(p.file) + ' width="' + p.w + '" height="' + p.h + '" alt="' + esc(title) + '"></figure>').join('') + '</div>' : ''; };
  const contents = [], body = CHAPTERS.map((c, n) => {
    const H = HELP[c], id = lang + '-' + c, topics = Object.entries(H.topics), line = (no, text, to, big) => contents.push('<li' + (big ? ' class="big"' : '') + '><a href="#' + to + '"><span>' + no + '</span><span>' + esc(text) + '</span>' + (pages ? '<i></i><b>' + (pages[no] || '') + '</b>' : '') + '</a></li>');
    line(n + 1, name(c, i), id, true); topics.forEach(([k, x], m) => line(n + 1 + '.' + (m + 1), x[i * 2], id + '-' + k)); line(n + 1 + '.' + (topics.length + 1), t.faq, id + '-faq');
    return '<section class="chapter of-' + c + '" id="' + id + '"><header><p>' + t.chapter + ' ' + (n + 1) + '</p><h2>' + esc(name(c, i)) + '</h2><p>' + esc(ABOUT[c][i]) + '</p></header><p class="note">' + esc(H.note[i]) + '</p>' +
      topics.map(([k, x], m) => '<article class="topic" id="' + id + '-' + k + '"><h3><span>' + (n + 1) + '.' + (m + 1) + '</span> ' + esc(x[i * 2]) + '</h3><ol>' + x[i * 2 + 1].map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>' + figure(c, k, x[i * 2]) + '</article>').join('') +
      '<section class="faq" id="' + id + '-faq"><h3><span>' + (n + 1) + '.' + (topics.length + 1) + '</span> ' + t.faq + '</h3>' + Object.entries(H.groups).map(([g, w]) => { const l = H.faq.filter(f => f[4] === g); return l.length ? '<h4>' + esc(w[i]) + '</h4><dl>' + l.map(f => '<div><dt>' + esc(f[i * 2]) + '</dt><dd>' + esc(f[i * 2 + 1]) + '</dd></div>').join('') + '</dl>' : ''; }).join('') + '</section></section>';
  }).join('');
  const no = CHAPTERS.length + 1; contents.push('<li class="big"><a href="#' + lang + '-words"><span>' + no + '</span><span>' + t.words + '</span>' + (pages ? '<i></i><b>' + (pages[no] || '') + '</b>' : '') + '</a></li>');
  const words = '<section class="chapter" id="' + lang + '-words"><header><p>' + t.chapter + ' ' + no + '</p><h2>' + t.words + '</h2><p>' + t.wordsNote + '</p></header><dl class="words">' + WORDS.map(w => '<div><dt lang="en">' + esc(w[0]) + '</dt><dd>' + esc(w[i + 1]) + '</dd></div>').join('') + '</dl><p class="note">' + esc(t.help) + '</p></section>';
  return { contents: '<ol class="contents">' + contents.join('') + '</ol>', body: body + words };
}

const LOOK = `
:root { --teal: #003B47; --teal-2: #028096; --soft: #EEF9FB; --ink: #0F2A31; --muted: #4C6168; --line: #C9D8DC; --red: #D0112B; --font: Inter, "Noto Sans Devanagari", system-ui, sans-serif; }
*, *::before, *::after { box-sizing: border-box; } body { margin: 0; color: var(--ink); font: 16px/1.55 var(--font); background: #fff; } [lang=hi] { line-height: 1.7; }
h1, h2, h3, h4 { color: var(--teal); line-height: 1.25; margin: 0; } [lang=hi] :is(h1, h2, h3, h4) { line-height: 1.45; } a { color: var(--teal-2); }
/* Each portal keeps its own colour in its chapter. */
.of-admin { --teal: #22313A; --teal-2: #4C6470; --soft: #F1F4F6; } .of-hr { --teal: #6D2F63; --teal-2: #97508B; --soft: #FAF1F8; } .of-gate { --teal: #1A4C93; --teal-2: #2F6CC4; --soft: #EEF4FC; } .of-store { --teal: #00697A; --teal-2: #028096; --soft: #EAF6F8; } .of-purchase { --teal: #7A3F1D; --teal-2: #A55B30; --soft: #FBF3EE; } .of-expense { --teal: #4B5A14; --teal-2: #677A22; --soft: #F6F8EC; }
.chapter > header { background: var(--teal); color: #fff; border-radius: 14px; padding: 22px 24px; margin: 0 0 16px; } .chapter > header h2 { color: #fff; font-size: 30px; } .chapter > header p { margin: 4px 0 0; } .chapter > header p:first-child { margin: 0 0 2px; color: #fff; opacity: .88; font-weight: 600; }
.note { background: var(--soft); border-left: 4px solid var(--teal-2); border-radius: 0 8px 8px 0; padding: 10px 14px; }
.topic h3, .faq h3 { font-size: 21px; } .topic h3 span, .faq h3 span { color: var(--teal-2); margin-right: 4px; }
.topic ol { padding-left: 0; list-style: none; counter-reset: s; margin: 12px 0; } .topic ol li { counter-increment: s; position: relative; padding: 3px 0 3px 38px; margin: 5px 0; } .topic ol li::before { content: counter(s); position: absolute; left: 0; top: 3px; width: 26px; height: 26px; border-radius: 50%; background: var(--red); color: #fff; font: 700 14px/26px Inter, sans-serif; text-align: center; }
.pics { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-start; } figure { margin: 0; max-width: 100%; width: var(--px); } figure.phone { width: 300px; } figure img { display: block; width: 100%; height: auto; border: 1px solid var(--line); border-radius: 10px; }
.faq h4 { margin: 18px 0 4px; font-size: 15px; color: var(--muted); } dl { margin: 0; } dl > div { padding: 9px 0; border-bottom: 1px solid var(--line); } dt { font-weight: 700; } dd { margin: 2px 0 0; }
`;
const SCREEN = `
body > header { position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; padding: 10px 20px; background: #fff; border-bottom: 1px solid var(--line); } body > header img { height: 36px; width: auto; } body > header h1 { font-size: 19px; margin-right: auto; }
button { min-height: 44px; padding: 8px 16px; border: 1px solid var(--line); border-radius: 8px; background: #fff; color: var(--teal); font: 600 15px var(--font); cursor: pointer; } button[aria-pressed=true] { background: var(--teal); color: #fff; } :focus-visible { outline: 3px solid var(--teal-2); outline-offset: 2px; }
input { min-height: 44px; width: 230px; padding: 8px 12px; border: 1px solid #8FA5AB; border-radius: 8px; font: 16px var(--font); }
.book { display: grid; grid-template-columns: 310px minmax(0, 1fr); } .book[hidden], [hidden] { display: none !important; } nav { position: sticky; top: 65px; height: calc(100vh - 65px); overflow: auto; padding: 18px 12px 60px 20px; border-right: 1px solid var(--line); } nav h2 { font-size: 16px; margin-bottom: 6px; }
.contents { list-style: none; margin: 0; padding: 0; } .contents a { display: grid; grid-template-columns: 34px 1fr; padding: 6px 6px; border-radius: 6px; text-decoration: none; color: var(--ink); font-size: 14px; line-height: 1.4; } .contents a:hover { background: var(--soft); } .contents a span:first-child { color: var(--teal-2); } .contents .big a { font-weight: 700; margin-top: 10px; font-size: 15px; }
main { padding: 22px 28px 90px; max-width: 1140px; } .intro { margin: 0 0 22px; color: var(--muted); } .chapter { margin-bottom: 60px; } .chapter, .topic, .faq { scroll-margin-top: 76px; } .topic, .faq { padding: 22px 0; border-bottom: 1px solid var(--line); }
@media (max-width: 960px) { .book { grid-template-columns: minmax(0, 1fr); } nav { position: static; height: auto; border: 0; padding: 14px 16px 0; } nav details { border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; } main { padding: 16px 16px 90px; } body > header { padding: 8px 12px; } body > header h1 { font-size: 16px; } input { width: 100%; } label.find { flex: 1 1 100%; } }
nav summary { font-weight: 700; min-height: 44px; padding: 10px 0; cursor: pointer; color: var(--teal); }
@media print { body > header, nav { display: none; } .book { display: block; } .topic { break-inside: avoid; } }
`;
const SCRIPT = `
(function () {
  var books = { en: document.getElementById('en'), hi: document.getElementById('hi') }, find = document.getElementById('find'), T = JSON.parse(document.getElementById('words').textContent), lang = 'en';
  document.querySelectorAll('#hi img[data-of]').forEach(function (i) { var from = document.querySelector('#en img[data-file="' + i.dataset.of + '"]'); if (from) i.src = from.src; });
  function search() { var w = find.value.toLowerCase().split(/\\s+/).filter(Boolean), n = 0; books[lang].querySelectorAll('.topic, .faq dl > div, .words > div').forEach(function (x) { var t = x.textContent.toLowerCase(), ok = w.every(function (y) { return t.indexOf(y) > -1; }); x.hidden = !ok; if (ok) n++; }); books[lang].querySelectorAll('.faq, .faq h4').forEach(function (x) { var l = x.matches('h4') ? x.nextElementSibling : x; x.hidden = w.length > 0 && !l.querySelector('dl > div:not([hidden]), :scope > div:not([hidden])'); }); books[lang].querySelectorAll('.chapter').forEach(function (x) { x.hidden = w.length > 0 && !x.querySelector('.topic:not([hidden]), dl > div:not([hidden])'); }); books[lang].querySelector('.none').hidden = n > 0; }
  function show(l) { if (find.value) { find.value = ''; search(); } lang = l; books.en.hidden = l !== 'en'; books.hi.hidden = l !== 'hi'; document.documentElement.lang = l; document.getElementById('name').textContent = 'BALSONS v2027 ' + T[l].title; document.title = 'BALSONS v2027 ' + T[l].title; find.setAttribute('aria-label', T[l].find); find.placeholder = T[l].find; document.querySelectorAll('[data-l]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.l === l)); }); }
  var own = '';                                                      // the address that the language button has just set: its late event must not clear a search that was typed in the meantime
  function go(e) { if (e && location.hash === own) { own = ''; return; } own = ''; var h = location.hash.slice(1), l = h.slice(0, 2); if (l === 'hi' || l === 'en') show(l); var el = h && document.getElementById(h); if (el) setTimeout(function () { el.scrollIntoView(); }, 0); }
  document.querySelectorAll('[data-l]').forEach(function (b) { b.onclick = function () { var h = location.hash.slice(1), to = b.dataset.l + (/^(en|hi)/.test(h) ? h.slice(2) : ''); show(b.dataset.l); if (h !== to) { own = '#' + to; location.hash = to; } }; });
  find.oninput = search; window.addEventListener('hashchange', go); if (window.innerWidth <= 960) document.querySelectorAll('nav details').forEach(function (d) { d.open = false; }); show('en'); go();
})();`;

/** The offline manual: both languages, one file. */
export function manualHtml() {
  const P = pictures(), files = f => data('help/pictures/' + f, 'image/webp'), book = lang => {
    const c = chapters(lang, f => lang === 'en' ? 'data-file="' + f + '" src="' + files(f) + '"' : 'data-of="' + f + '"'), t = T[lang];
    return '<div class="book" id="' + lang + '" lang="' + lang + '"' + (lang === 'hi' ? ' hidden' : '') + '><nav aria-label="' + t.contents + '"><details open><summary>' + t.contents + '</summary>' + c.contents + '</details></nav><main><p class="intro">' + t.about + P.version + '. ' + t.nums + ' ' + t.names + '</p><p class="none" hidden>' + t.none + '</p>' + c.body + '</main></div>';
  };
  return '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; font-src data:; base-uri \'none\'; form-action \'none\'"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex, nofollow"><title>BALSONS v2027 User Manual</title><link rel="icon" type="image/png" href="' + data('icons/tab-48.png', 'image/png') + '"><style>' + fonts() + LOOK + SCREEN + '</style></head><body><header><img src="' + logo() + '" alt="BALSONS" width="84" height="36"><h1 id="name">BALSONS v2027 User Manual</h1><label class="find"><input type="search" id="find" autocomplete="off" aria-label="Search the manual"></label><div role="group" aria-label="Language"><button type="button" data-l="en" aria-pressed="true">English</button> <button type="button" data-l="hi" lang="hi" aria-pressed="false">हिन्दी</button></div></header>' +
    book('en') + book('hi') + '<script type="application/json" id="words">' + JSON.stringify({ en: { title: T.en.title, find: T.en.find }, hi: { title: T.hi.title, find: T.hi.find } }) + '</script><script>' + SCRIPT + '</script></body></html>\n';
}

const PAPER = `
@page { size: A4; margin: 16mm 14mm 16mm; } @page :first { margin: 0; } body { font-size: 10.5pt; } [lang=hi] { font-size: 10.5pt; line-height: 1.6; }
.cover { height: 296mm; padding: 34mm 24mm 24mm; display: flex; flex-direction: column; background: linear-gradient(#fff 0 47%, var(--teal) 47%); break-after: page; } .cover img { width: 78mm; height: auto; } .cover h1 { margin-top: 92mm; color: #fff; font-size: 40pt; } .cover p { color: #D5F0F5; font-size: 14pt; margin: 4mm 0 0; } .cover small { margin-top: auto; color: #fff; font-size: 11pt; line-height: 1.6; }
.toc { break-after: page; } .toc h2 { font-size: 20pt; margin-bottom: 2mm; } .toc .note { font-size: 9pt; margin: 3mm 0 0; padding: 2mm 3mm; } .contents { list-style: none; margin: 0; padding: 0; columns: 2; column-gap: 9mm; } .contents li { break-inside: avoid; } .contents a { display: flex; gap: 2mm; color: var(--ink); text-decoration: none; font-size: 8.9pt; padding: .42mm 0; line-height: 1.3; } .contents a span:first-child { flex: 0 0 8.5mm; color: var(--teal-2); font-weight: 600; } .contents i { flex: 1; min-width: 4mm; border-bottom: 1px dotted #8FA5AB; margin-bottom: 1.2mm; } .contents b { align-self: flex-end; } .contents .big a { font-weight: 700; font-size: 10.5pt; margin-top: 2mm; break-after: avoid; }
.chapter { break-before: page; } .chapter > header { padding: 7mm 8mm; } .chapter > header h2 { font-size: 24pt; }
.topic { padding: 5mm 0 2mm; break-inside: avoid; } .topic h3, .faq h3 { font-size: 14.5pt; break-after: avoid; } .topic ol { margin: 2.5mm 0 3.5mm; } .topic ol li { padding: 0 0 0 8.5mm; margin: 1.6mm 0; break-inside: avoid; } .topic ol li::before { top: 0; width: 5.6mm; height: 5.6mm; font: 700 9.5pt/5.6mm Inter, sans-serif; }
.pics { display: block; } figure, figure.phone { display: inline-block; vertical-align: top; width: var(--mm); margin: 0 3mm 3mm 0; break-inside: avoid; } figure img { border-radius: 2mm; } .topic ol { break-after: avoid; }
.faq { padding-top: 4mm; font-size: 9.9pt; line-height: 1.42; } [lang=hi] .faq { line-height: 1.5; } .words { font-size: 9.9pt; line-height: 1.42; } .faq h4 { break-after: avoid; font-size: 11pt; } dl > div { break-inside: avoid; padding: 1.25mm 0; } .words > div { display: grid; grid-template-columns: 42mm 1fr; gap: 4mm; } .words dd { margin: 0; }
`;
/** The page behind a PDF. pages: { '3.7': 41 } once the page numbers are known. */
export function bookHtml(lang, pages) {
  const t = T[lang], c = chapters(lang, f => 'src="help/pictures/' + f + '"', pages || {});
  return '<!DOCTYPE html>\n<html lang="' + lang + '"><head><meta charset="utf-8"><title>BALSONS v2027 ' + t.title + '</title><style>' + fonts() + LOOK + PAPER + '</style></head><body lang="' + lang + '"><div class="cover"><img src="' + logo() + '" alt="BALSONS"><h1>' + t.title + '</h1><p>BALSONS v2027</p><p>' + t.sub + '</p><small>' + t.about + pictures().version + '.<br>' + t.names + '</small></div><section class="toc"><h2>' + t.contents + '</h2>' + c.contents + '<p class="note">' + t.nums + '</p></section>' + c.body + '</body></html>\n';
}
