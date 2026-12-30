/* BALSONS v2027 papers: photos, scans and PDFs become pages, the GST QR code is read here in the page, and Google reads the text in the BALSONS account. Purchase and Expense use it for bills.
 * The pictures stay in the memory of the page until a person saves them. The two libraries are loaded when the first file comes. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, doc = root.document;
  const LIB = 'libs/reading/', LONG = 2400, HEAVY = 1.9 * 1024 * 1024 * 4 / 3, MOST = 40, FILES = 'image/*,application/pdf';
  const problem = e => e.code === 'OFFLINE' || e.code === 'SIGN_IN_REQUIRED' ? 'The reading needs the internet and your seat to be connected.' : e.message;
  /** Why nothing can be read now: the reading is not switched on in the script. use: the portal that asks, when it is not Purchase. */
  let off = '', use = '';

  // ---------------------------------------------------------------- Pictures
  function canvasOf(source, turn, side) {
    const w = source.width, h = source.height, k = Math.min(1, side / Math.max(w, h)), c = doc.createElement('canvas'), x = c.getContext('2d'), a = Math.round(w * k), b = Math.round(h * k), lying = turn % 180 !== 0;
    c.width = lying ? b : a; c.height = lying ? a : b; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.translate(c.width / 2, c.height / 2); x.rotate(turn * Math.PI / 180); x.drawImage(source, -a / 2, -b / 2, a, b);
    return c;
  }
  /** A page as a JPG that Google takes: at most 2 MB. */
  function pageOf(source, turn) { let c = canvasOf(source, turn || 0, LONG), url = ''; for (const q of [0.86, 0.72, 0.55, 0.4]) { url = c.toDataURL('image/jpeg', q); if (url.length < HEAVY) break; } return { url: url, width: c.width, height: c.height, text: null, codes: [], failed: '' }; }
  const bytesOf = url => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0));
  const blobOf = url => new Blob([bytesOf(url)], { type: 'image/jpeg' });
  /** One PDF of several pages, for the vault. A PDF can hold a JPG as it is. */
  function pdfOf(pages) {
    const parts = [], at = [], enc = new TextEncoder(); let size = 0; const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length; }, obj = (n, head, body) => { at[n] = size; put(n + ' 0 obj\n' + head); if (body) { put('\nstream\n'); put(body); put('\nendstream'); } put('\nendobj\n'); };
    put('%PDF-1.4\n'); obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.map((p, i) => (3 + i * 3) + ' 0 R').join(' ') + '] >>');
    pages.forEach((p, i) => { const n = 3 + i * 3, w = p.width >= p.height ? 842 : 595, h = Math.round(w * p.height / p.width), draw = 'q ' + w + ' 0 0 ' + h + ' 0 0 cm /P Do Q', jpg = bytesOf(p.url); obj(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + w + ' ' + h + '] /Resources << /XObject << /P ' + (n + 2) + ' 0 R >> >> /Contents ' + (n + 1) + ' 0 R >>'); obj(n + 1, '<< /Length ' + draw.length + ' >>', draw); obj(n + 2, '<< /Type /XObject /Subtype /Image /Width ' + p.width + ' /Height ' + p.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>', jpg); });
    const start = size, n = at.length; put('xref\n0 ' + n + '\n0000000000 65535 f \n' + at.slice(1).map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + n + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF');
    const all = new Uint8Array(size); let i = 0; parts.forEach(b => { all.set(b, i); i += b.length; }); let text = ''; for (let k = 0; k < all.length; k += 32768) text += String.fromCharCode.apply(null, all.subarray(k, k + 32768));
    return 'data:application/pdf;base64,' + btoa(text);
  }
  /** What goes into the vault: one photo as it is, several pages as one PDF of at most 10 MB. */
  async function fileOf(p) {
    if (p.pages.length === 1) return p.pages[0].url; let pages = p.pages;
    if (pages.reduce((n, x) => n + x.url.length, 0) > 9e6) pages = await Promise.all(pages.map(async x => { const c = canvasOf(await createImageBitmap(blobOf(x.url)), 0, 1600); return { url: c.toDataURL('image/jpeg', 0.6), width: c.width, height: c.height }; }));
    return pdfOf(pages);
  }

  // ---------------------------------------------------------------- Reading. The two libraries are loaded when the first file comes
  let zxing = null, pdfjs = null;
  function codeReader() {
    if (!zxing) { zxing = new Promise((ok, no) => { const s = doc.createElement('script'); s.src = LIB + 'zxing-3.1.9.js'; s.onload = ok; s.onerror = () => no(new Error('The QR reader could not be loaded.')); doc.head.appendChild(s); }).then(() => { root.ZXingWASM.prepareZXingModule({ overrides: { locateFile: () => new URL(LIB + 'zxing-3.1.9.wasm', root.location.href).href } }); return root.ZXingWASM; }); zxing.catch(() => { zxing = null; }); }
    return zxing;
  }
  async function codesOf(url) { try { return (await (await codeReader()).readBarcodes(blobOf(url), { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 4 })).map(x => x.text).filter(Boolean); } catch (e) { root.console.warn('No QR code could be read: ' + e.message); return []; } }
  /** The words of a PDF page in the lines in which they stand on the page. */
  function wordLines(items) {
    const rows = []; items.filter(x => x.str && x.str.trim()).forEach(x => { const y = x.transform[5], h = Math.abs(x.height || x.transform[3]) || 8, r = rows.find(z => Math.abs(z.y - y) < h * 0.45); if (r) r.list.push(x); else rows.push({ y: y, list: [x] }); });
    return rows.sort((a, b) => b.y - a.y).map(r => r.list.sort((a, b) => a.transform[4] - b.transform[4]).map(x => x.str).join(' ')).join('\n');
  }
  async function pdfPages(file) {
    if (await file.slice(0, 4).text() !== '%PDF') throw X.fail('BAD_INPUT', file.name + ' is called a PDF but is none.');
    if (!pdfjs) { pdfjs = await import(new URL(LIB + 'pdf-4.10.38.mjs', root.location.href).href); pdfjs.GlobalWorkerOptions.workerSrc = new URL(LIB + 'pdf-4.10.38.worker.mjs', root.location.href).href; }
    let d; try { d = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: true, isEvalSupported: false, verbosity: 0 }).promise; } catch (e) { throw X.fail('BAD_INPUT', file.name + ' could not be opened' + (e.name === 'PasswordException' ? ', because it has a password.' : '.')); }
    const out = [];
    for (let i = 1; i <= Math.min(d.numPages, MOST); i++) {
      const p = await d.getPage(i), one = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 2000 / Math.max(one.width, one.height) }), c = doc.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
      await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; const page = pageOf(c), text = wordLines((await p.getTextContent()).items); if (text.replace(/\W/g, '').length > 150) page.text = text; out.push(page);
    }
    d.destroy(); return out;
  }
  async function pagesOfFile(file) {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return pdfPages(file);
    let img; try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { throw X.fail('BAD_INPUT', file.name + ' cannot be opened here. Use JPG, PNG or PDF.'); }
    return [pageOf(img)];
  }
  /** Asks Google for the text of a page, and once more by itself when Google is busy or did not answer. */
  async function textOf(url) {
    for (let n = 0; ; n++) {
      try { return (await X.call('readPaper', Object.assign({ file: url }, use ? { use: use } : {}), 150000)).text; } catch (e) {
        if (n || !['BUSY', 'SERVER', 'OFFLINE', 'NO_READING'].includes(e.code) || /not switched on/.test(e.message)) throw e.code === 'BUSY' ? X.fail('BUSY', 'Google is busy. Press "Read again" in a minute.') : e; await new Promise(r => setTimeout(r, 2500));
      }
    }
  }
  async function readPage(p) {
    p.failed = ''; p.codes = await codesOf(p.url); if (p.text !== null) return;
    if (off) { p.failed = off; return; }
    try { p.text = await textOf(p.url); if (p.text.replace(/\W/g, '').length < 40) p.failed = 'Hardly any text was found. Is the page upright and sharp?'; }
    catch (e) { p.failed = problem(e); if (/not switched on/.test(e.message)) off = p.failed; }
  }
  async function readAll(pages, say) { let next = 0, done = 0; const one = async () => { while (next < pages.length) { await readPage(pages[next++]); done++; say(done); } }; await Promise.all([one(), one()]); }

  /** A key that opens the choice of files. */
  const chooser = (id, text, kind) => '<label class="bp-btn' + (kind || '') + ' rd-file" for="' + id + '">' + B.paper.esc(text) + '</label><input type="file" id="' + id + '" class="bp-hide" accept="' + FILES + '" multiple>';
  B.papers = { MOST: MOST, pageOf: pageOf, blobOf: blobOf, pdfOf: pdfOf, fileOf: fileOf, pagesOfFile: pagesOfFile, readPage: readPage, readAll: readAll, chooser: chooser, off: () => off, again: () => { off = ''; }, forUse: name => { use = name; } };
})(self);
