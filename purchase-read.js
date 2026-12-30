/* BALSONS v2027 Purchase Portal: bills from a photo, a scan or a PDF. The GST QR code is read here in the page, the text by Google in the BALSONS account.
 * What was read stands in a form, a person checks it, and only that is saved. The pictures stay in the memory of this page until then. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, O = B.orders, T = B.buy, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK, Q = root.BALSONS_PURCHASE, I = root.BALSONS_INVOICE, V = root.BALSONS_VENDOR, N = B.insight;
  const esc = B.paper.esc, $ = U.$, tag = W.tag, card = S.card, button = S.button, num = S.num, rupees = T.rupees, now = T.now, doc = root.document;
  const LIB = 'libs/reading/', LONG = 2400, HEAVY = 1.9 * 1024 * 1024 * 4 / 3, MOST = 40, FILES = 'image/*,application/pdf';
  /** papers: [{ id, code, pages: [{ url, width, height, text, codes, failed }], r: what was read, v: the form, saved }] */
  let redo = () => {}, papers = [], work = null, off = '';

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
      try { return (await X.call('readPaper', { file: url }, 150000)).text; } catch (e) {
        if (n || !['BUSY', 'SERVER', 'OFFLINE', 'NO_READING'].includes(e.code) || /not switched on/.test(e.message)) throw e.code === 'BUSY' ? X.fail('BUSY', 'Google is busy. Press "Read again" in a minute.') : e; await new Promise(r => setTimeout(r, 2500));
      }
    }
  }
  async function readPage(p) {
    p.failed = ''; p.codes = await codesOf(p.url); if (p.text !== null) return;
    if (off) { p.failed = off; return; }
    try { p.text = await textOf(p.url); if (p.text.replace(/\W/g, '').length < 40) p.failed = 'Hardly any text was found. Is the page upright and sharp?'; }
    catch (e) { p.failed = S.problem(e, 'The reading'); if (/not switched on/.test(e.message)) off = p.failed; }
  }
  async function readAll(pages, say) { let next = 0, done = 0; const one = async () => { while (next < pages.length) { await readPage(pages[next++]); done++; say(done); } }; await Promise.all([one(), one()]); }

  // ---------------------------------------------------------------- From the text to the form
  const ours = () => [O.buyer().gstin, P.letterhead().gstin].filter(Boolean), vendorOf = g => g ? now().vendors.find(v => v.vendorId && v.gstin === g) : null, sameBill = (vendorId, no, day) => no && day ? now().bills.find(b => b.vendorId === vendorId && I.same(b.billNo) === I.same(no) && C.financialYear(b.billDate) === C.financialYear(day)) : null;
  const openOrders = () => S.newest(now().orders.filter(o => o.orderId && !o.after && Q.WITH_GOODS.includes(o.status)), 'orderId');
  const EMPTY = () => ({ name: '', hsn: '', qty: '', unit: 'NOS', rate: '', gst: '', itemId: '', like: '', note: '' });
  /**
   * Fills in what the portal has learned, from rules that Admin has approved. A rule fills a form and nothing else: every field stays open for a correction, and the form names the rule.
   * What a person typed is never replaced.
   */
  function learned(p) {
    const v = p.v, rules = now().rules; if (!rules.length) return; const own = p.typed || {};
    if (!v.vendorId && !own.vendorId && !p.r.gstin.v && p.r.seller.v) { const r = V.rule(rules, 'Vendor', '', p.r.seller.v); if (r) { v.vendorId = r.vendorId; p.by = r.ruleId; } }
    if (!v.vendorId) return; const b = V.rule(rules, 'Bill', v.vendorId, '');
    if (b) { if (b.taxKind && !v.taxKind) { v.taxKind = b.taxKind; p.byTax = b.ruleId; } if (b.paper && !v.paper) { v.paper = b.paper; p.byPaper = b.ruleId; } }
    v.lines.forEach(l => { if (l.hand || l.rule || !l.read) return; const r = V.rule(rules, 'Item', v.vendorId, l.read); if (!r) return; l.rule = r.ruleId; if (r.itemId && T.item(r.itemId)) l.itemId = l.like = r.itemId; if (r.name) l.name = r.name; if (r.unit && !l.unit) l.unit = r.unit; if (r.hsn && !l.hsn) l.hsn = r.hsn; });
  }
  /** What a person corrected becomes a proposal. It does nothing before Admin has approved it. Returns how many were made. */
  async function propose(p, source) {
    const v = p.v, r = p.r, all = R.list('Learned_Rules').filter(x => x.status !== 'Cancelled' && !x._refused), out = [], seen = {}, has = (kind, words) => all.some(x => x.kind === kind && (kind === 'Vendor' || x.vendorId === v.vendorId) && (kind === 'Bill' || V.tight(x.words) === V.tight(words))), put = d => out.push(['Learned_Rules', 'create', Object.assign({ vendorId: v.vendorId, source: source || '' }, d)]);
    if (!p.pages.length) return 0;
    if (!r.gstin.v && V.tight(r.seller.v).length > 4 && !p.by && !has('Vendor', r.seller.v)) put({ kind: 'Vendor', words: r.seller.v });
    if (!has('Bill') && ((!r.kind && v.taxKind) || (!r.paper && v.paper)) && !p.byTax && !p.byPaper) put(Object.assign({ kind: 'Bill' }, !r.kind && v.taxKind ? { taxKind: v.taxKind } : {}, !r.paper && v.paper ? { paper: v.paper } : {}));
    if (!v.order) v.lines.forEach(l => { const key = V.tight(l.read), name = String(l.name).trim(); if (key.length < 4 || l.rule || seen[key] || has('Item', l.read) || !(l.itemId || V.tight(name) !== key || (!l.unitRead && l.unit && l.hand))) return; seen[key] = true; put(Object.assign({ kind: 'Item', words: l.read }, l.itemId ? { itemId: l.itemId } : {}, l.itemId && V.tight(name) === key ? {} : { name: name }, l.unit ? { unit: l.unit } : {}, String(l.hsn).trim() ? { hsn: String(l.hsn).trim() } : {})); });
    if (!out.length) return 0; const a = await R.saveAll(out.slice(0, 20)); for (const x of a) if (x.state === 'refused') await R.remove(x.code, true); return a.filter(x => x.state !== 'refused').length;
  }
  const learnedText = n => n ? ' ' + S.plural(n, 'correction was', 'corrections were') + ' proposed to Admin as a rule.' : '', factsOf = p => p.pages.length ? V.facts({ irn: p.r.irn, buyer: p.r.buyer.v, seller: p.r.gstin.v }) : '';
  /** Reads the texts of the pages into the form. What a person typed at the head of the form before stays. */
  function understand(p) {
    const mine = p.typed || {}, was = p.v || {}, r = p.r = I.read({ texts: p.pages.map(x => x.text || ''), codes: p.pages.flatMap(x => x.codes), ours: ours(), vendors: now().vendors, today: T.today() }), v = vendorOf(r.gstin.v), found = I.orderOf(r, openOrders(), v && v.vendorId), items = T.active();
    p.v = { vendorId: v ? v.vendorId : '', billNo: r.billNo.v, billDate: r.billDate.v, paper: D.BILL_PAPERS.includes(r.paper) ? r.paper : '', taxKind: r.kind || '', total: r.total.v, kind: 'Goods', order: found.order && found.how !== 'only' ? found.order.recordId : '', paid: '', came: false, note: '',
      lines: r.items.map(x => { const t = x.name ? I.like(x.name, items) : null; return { read: x.name || '', unitRead: x.unit, name: x.name, hsn: x.hsn, qty: x.qty, unit: D.BUY_UNITS.includes(x.unit) ? x.unit : '', rate: K.paise(x.rate * (1 - x.disc / 100)), gst: x.gst, itemId: '', like: t ? t.itemId : '', note: x.disc ? num(x.rate) + ' less ' + num(x.disc) + ' %' : '' }; }) };
    Object.keys(mine).forEach(k => { p.v[k] = was[k]; });
    if (!p.v.lines.length) p.v.lines.push(EMPTY()); p.typed = mine; p.by = p.byTax = p.byPaper = ''; learned(p); return p;
  }
  const made = pages => understand({ id: X.uid(), code: X.uid(), file: X.uid(), pages: pages, saved: '' });
  const byDay = (a, b) => String(a.v.billDate || '9').localeCompare(String(b.v.billDate || '9')) || String(a.v.billNo).localeCompare(String(b.v.billNo)), waiting = () => papers.filter(p => !p.saved).sort(byDay), get = id => papers.find(p => p.id === id);
  async function add(files, into) {
    if (work) { U.toast('The files before these are still being read.'); return; }
    const list = Array.from(files || []); if (!list.length) return; const pages = [], bad = []; off = ''; work = { done: 0, all: 0 }; show();
    try {
      for (const f of list) { try { pages.push(...await pagesOfFile(f)); } catch (e) { bad.push(e.message || f.name + ' could not be opened.'); } }
      if (pages.length > MOST) { bad.push('At most ' + MOST + ' pages can be read at once. The rest was left out.'); pages.length = MOST; }
      work.all = pages.length; show(); await readAll(pages, n => { work.done = n; show(); });
      if (into) { into.pages = into.pages.concat(pages); understand(into); } else papers = papers.concat(I.group(pages).map(g => made(g.map(i => pages[i]))));
    } catch (e) { bad.push(S.problem(e, 'The reading')); root.console.error(e); } finally { work = null; }
    if (bad.length) U.toast(bad.join(' ')); show(true);
  }
  /** Draws the list or the paper that is open. */
  function show(whole) { if ($('rd-list')) drawList(); else if ($('rd-form') && whole) redo(); else if ($('rd-busy')) { $('rd-busy').hidden = !work; $('rd-busy').textContent = busyText(); } }
  const busyText = () => !work ? '' : work.all ? 'Reading page ' + Math.min(work.done + 1, work.all) + ' of ' + work.all + '\u2026' : 'Opening the files\u2026';

  // ---------------------------------------------------------------- The list of papers
  const chooser = (id, text, kind) => '<label class="bp-btn' + (kind || '') + ' rd-file" for="' + id + '">' + esc(text) + '</label><input type="file" id="' + id + '" class="bp-hide" accept="' + FILES + '" multiple>';
  function stateOf(p) {
    if (p.saved) return ['ok', 'Saved, with Admin']; if (p.pages.length && p.pages.every(x => x.failed && !x.codes.length)) return ['bad', 'Could not be read']; const v = p.v, twin = sameBill(v.vendorId, v.billNo, v.billDate); if (twin) return ['bad', 'In the list already'];
    const x = sums(p); return !v.vendorId ? ['warn', 'Vendor is new'] : x.fits ? ['run', 'Ready to check'] : ['warn', 'Something is missing'];
  }
  function drawList() {
    S.badge('readbills', waiting().length); const el = $('rd-list'), l = waiting(), saved = papers.filter(p => p.saved).sort(byDay); $('rd-busy').textContent = busyText(); $('rd-busy').hidden = !work; $('rd-off').hidden = !off; $('rd-off').textContent = off;
    W.grid(el, { table: 'Vendor_Bills', page: 60, rows: l.concat(saved).map(p => Object.assign({ recordId: p.id }, { p: p })), empty: work ? 'The papers show here when they are read.' : 'No paper yet. Choose the photos, scans or PDFs of one or more bills.', cols: [
      { name: 'billDate', label: 'Bill date', html: x => esc(P.dmy(x.p.v.billDate)) || tag('warn', 'No date') }, { name: 'vendorId', label: 'Vendor', html: x => '<b>' + esc(x.p.v.vendorId ? T.vendorName(x.p.v.vendorId) : x.p.r.seller.v || 'Not known yet') + '</b>' }, { name: 'billNo', label: 'Bill', html: x => esc(x.p.v.billNo || '') + (x.p.v.paper && x.p.v.paper !== D.BILL_PAPERS[0] ? '<br>' + tag('warn', x.p.v.paper) : '') },
      { name: 'pages', label: 'Pages', num: true, html: x => String(x.p.pages.length) }, { name: 'items', label: 'Items', num: true, html: x => String(x.p.v.lines.filter(y => y.name || y.qty).length) }, { name: 'total', label: 'Total', num: true, html: x => rupees(x.p.v.total) }, { name: 'status', label: 'State', html: x => tag(...stateOf(x.p)) + (x.p.saved ? '<br><button type="button" class="bp-link" data-go="bill:' + esc(x.p.saved) + '">Open the bill</button>' : '') }],
      actions: x => x.p.saved ? [] : [['Check', y => S.run('readbill:' + y.p.id)]].concat(papers.filter(p => !p.saved).length > 1 ? [['Join to another bill', y => join(y.p)]] : [], [['Leave it out', y => { papers = papers.filter(p => p !== y.p); drawList(); }]]) });
    const next = l[0]; $('rd-next').hidden = !next || !!work; if (next) $('rd-next').onclick = () => S.run('readbill:' + next.id);
  }
  function join(p) {
    const l = waiting().filter(x => x !== p), name = x => [P.dmy(x.v.billDate), x.v.vendorId ? T.vendorName(x.v.vendorId) : x.r.seller.v, x.v.billNo].filter(Boolean).join(', ') || S.plural(x.pages.length, 'page') + ' without a number';
    U.openWindow('Join to another bill', '<form><p>' + esc(S.plural(p.pages.length, 'page') + ' of ' + name(p)) + '</p>' + S.pick('rd-to', 'These pages belong to', l.map(x => [x.id, name(x)])) + '<div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Join</button></form>', box => { const f = box.querySelector('form'); U.onSubmit(f, f.querySelector('.bp-msg'), async () => { const to = get(U.val('rd-to')); to.pages = to.pages.concat(p.pages); papers = papers.filter(x => x !== p); understand(to); U.closeWindow(true); drawList(); }); });
  }
  S.add('readbills', 'Scan bills', {
    open: el => {
      el.innerHTML = card('Scan bills', '<p class="bp-muted">Choose the photos, scans or PDFs of one or more bills together. The portal reads them, puts the pages of one bill together and sorts them by the bill date, the oldest first. Nothing is saved before you have checked it.</p><div class="bp-row">' + chooser('rd-add', 'Choose photos or PDFs') + button('rd-next', 'Check the oldest', '') + button('rd-type', 'Type one without a scan') + '</div><div class="bp-note" id="rd-busy" role="status" hidden></div><div class="bp-note warn" id="rd-off" hidden></div><div id="rd-list" class="hr-gap"></div><p class="bp-muted">Lay the paper flat, take it from above, with all four corners and upright. Google reads the text in the BALSONS account and the reading is deleted at once.</p>', '', 'readbills');
      $('rd-add').onchange = e => { const f = Array.from(e.target.files); e.target.value = ''; add(f); }; $('rd-type').onclick = () => { const p = made([]); papers.push(p); S.run('readbill:' + p.id); };
    }, draw: drawList
  });
  root.addEventListener('beforeunload', e => { if (waiting().length) e.preventDefault(); });

  // ---------------------------------------------------------------- One paper: the picture on one side, the form on the other
  const figure = (t, v) => { const x = C.clean({ type: t }, v); return typeof x === 'number' ? x : ''; }, lineOf = l => ({ name: String(l.name).trim(), hsn: String(l.hsn).trim(), qty: figure('n', l.qty), unit: l.unit, rate: figure('m', l.rate), gst: figure('n', l.gst), itemId: l.itemId });
  function sums(p) { const l = p.v.lines.map(lineOf).filter(x => x.qty !== '' && x.rate !== ''), t = Q.orderSum(l, [], p.v.taxKind), total = figure('m', p.v.total), off0 = total === '' ? null : K.paise(total - t.total); return { t: t, total: total, off: off0, fits: off0 !== null && l.length > 0 && Math.abs(off0) <= Q.roundMost(l) }; }
  function marks(p, k, field) {
    if (p.typed[k] || !p.pages.length) return ''; const f = p.r[field || k]; if (!f || f.v === '') return '<small class="rd-no">Not read. Type it.</small>';
    return f.is === 'sure' ? '<small class="rd-ok">' + (p.r.code && ['billNo', 'billDate', 'total', 'gstin'].includes(field || k) ? 'From the QR code' : 'The sums on the paper fit') + '</small>' : '<small class="rd-ask">Read. Please compare it with the paper.</small>';
  }
  /** What a person has to look at, the worst first: [[kind, html]] */
  function alerts(p) {
    const r = p.r, v = p.v, out = [], twin = sameBill(v.vendorId, v.billNo, v.billDate), pg = r.pages, own = ours();
    if (twin) out.push(['bad', '<b>This bill is in the list already</b> as ' + esc(twin.billId || twin.billNo) + '. Do not enter it twice.']);
    if (r.clash) out.push(['bad', '<b>' + esc(r.clash) + '.</b> Compare with the paper.']);
    if (r.buyer.v && own.length && !own.includes(r.buyer.v)) out.push(['bad', '<b>The bill is made out to another GST number</b>, ' + esc(r.buyer.v) + '. BALSONS can claim the GST only on a bill with ' + esc(own[0]) + '. Ask the vendor for a corrected bill.']);
    if (v.paper && v.paper !== D.BILL_PAPERS[0]) out.push(['warn', '<b>This is no tax invoice.</b> The GST on it can normally be claimed only with a tax invoice. Ask the vendor for it. The bill keeps the mark "Tax invoice missing" until it is here.']);
    V.unusual(now().book, v).forEach(t => out.push(['warn', esc(t)]));
    const used = [...new Set([p.by, p.byTax, p.byPaper].concat(v.lines.map(l => l.rule)).filter(Boolean))]; if (used.length) out.push(['', '<b>Filled in from ' + S.plural(used.length, 'learned rule') + '</b>, approved by Admin: ' + esc(used.join(', ')) + '. Compare with the paper all the same.']);
    if (pg.missing.length) out.push(['bad', '<b>Page ' + pg.missing.join(', ') + ' of ' + pg.of + ' is missing.</b> Add it below the picture.']);
    if (pg.twice.length) out.push(['warn', 'Page ' + pg.twice.map(i => i + 1).join(', ') + ' stands here twice and was read once.']);
    if (pg.strange.length) out.push(['warn', 'Page ' + pg.strange.map(x => x.at + 1).join(', ') + ' carries another bill number and was not read into this form.']);
    p.pages.forEach((x, i) => { if (x.failed) out.push(['warn', (p.pages.length > 1 ? 'Page ' + (i + 1) + ': ' : '') + esc(x.failed)]); });
    const none = v.lines.filter(l => !String(l.name).trim() && l.qty !== '').length; if (none) out.push(['warn', S.plural(none, 'item has', 'items have') + ' no name yet. The names could not be told apart. Type them from the paper.']);
    return out;
  }
  const at = p => Math.min(p.at || 0, p.pages.length - 1);
  function picture(p) {
    if (!p.pages.length) return ''; const i = at(p), x = p.pages[i];
    return '<div class="rd-pic"><div class="bp-row">' + (p.pages.length > 1 ? p.pages.map((y, k) => '<button type="button" class="bp-btn soft rd-tab" data-page="' + k + '" aria-pressed="' + (k === i) + '">' + (k + 1) + '</button>').join('') : '') + '<button type="button" class="bp-btn soft" id="rd-big">' + (p.big ? 'Smaller' : 'Larger') + '</button></div><div class="rd-see' + (p.big ? ' big' : '') + '" tabindex="0" aria-label="Picture of the paper"><img src="' + x.url + '" alt="Page ' + (i + 1) + ' of the paper"></div><div class="bp-row">' + (x.failed && x.text === null ? button('rd-again', 'Read again') : '') + button('rd-turn', 'Turn and read again') + chooser('rd-more', 'Add a page', ' soft') + (p.pages.length > 1 ? button('rd-cut', 'Page is of another bill') : '') + '</div></div>';
  }
  const input = (i, k, l, label, more) => '<label class="rd-' + k + '"><span>' + label + '</span><input data-i="' + i + '" data-l="' + k + '" autocomplete="off"' + (more || ' inputmode="decimal"') + ' value="' + esc(l[k]) + '"' + (l[k] === '' && k !== 'hsn' ? ' class="rd-gap"' : '') + '></label>';
  function lineHtml(l, i) {
    const t = l.like && T.item(l.like);
    return '<li data-row="' + i + '"><b class="rd-n">' + (i + 1) + '</b>' + input(i, 'name', l, 'Item', ' maxlength="300"') + input(i, 'hsn', l, 'HSN', ' maxlength="20" inputmode="numeric"') + input(i, 'qty', l, 'Quantity') + '<label class="rd-unit"><span>Unit</span><select data-i="' + i + '" data-l="unit"' + (l.unit ? '' : ' class="rd-gap"') + '>' + (l.unit ? [] : ['']).concat(D.BUY_UNITS).map(u => '<option' + (u === l.unit ? ' selected' : '') + '>' + u + '</option>').join('') + '</select></label>' + input(i, 'rate', l, 'Rate (\u20b9)') + input(i, 'gst', l, 'GST %') + '<output class="rd-sum" data-sum="' + i + '"></output><button type="button" class="bp-link rd-del" data-del="' + i + '" aria-label="Remove item ' + (i + 1) + '">Remove</button>' +
      '<div class="rd-more rd-was" data-price="' + i + '" hidden></div>' + (l.note || t || l.rule ? '<div class="rd-more">' + (l.rule ? '<span>' + tag('run', 'Rule ' + l.rule) + ' <span class="bp-muted">read as: ' + esc(l.read) + '</span></span>' : '') + (l.note ? '<span class="bp-muted">On the paper: ' + esc(l.note) + '</span>' : '') + (t ? '<label><input type="checkbox" data-i="' + i + '" data-same' + (l.itemId ? ' checked' : '') + '><span>This is our item <b>' + esc(t.name) + '</b>' + (t.spec ? ', ' + esc(Q.forVendor(t.spec).slice(0, 60)) : '') + ' <span class="bp-num">' + esc(t.itemId) + '</span></span></label>' : '') + '</div>' : '') + '</li>';
  }
  function form(p) {
    const v = p.v, r = p.r, orders = openOrders().filter(o => !v.vendorId || o.vendorId === v.vendorId), field = (k, label, html, m) => '<div class="bp-field"><label for="rd-' + k + '">' + esc(label) + '</label>' + html + (m || '') + '</div>', text = (k, label, more, f) => field(k, label, '<input id="rd-' + k + '" data-k="' + k + '" autocomplete="off" value="' + esc(v[k]) + '"' + (more || '') + '>', marks(p, k, f)), choose = (k, label, list, m) => field(k, label, '<select id="rd-' + k + '" data-k="' + k + '">' + list.map(o => { const x = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(x[0]) + '"' + (x[0] === v[k] ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>', m), old = !v.order;
    const strange = r.gstin.v && !vendorOf(r.gstin.v);
    return '<div id="rd-alerts"></div><form id="rd-f" novalidate><h3 class="bp-group">The bill</h3>' + choose('vendorId', 'Vendor', [['', 'Choose the vendor']].concat(now().vendors.filter(x => x.vendorId).map(x => [x.vendorId, x.name])), (v.vendorId || !r.gstin.v ? marks(p, 'vendorId', 'gstin').replace('Not read. Type it.', 'No GSTIN was read. Choose the vendor.') : '')) +
      (v.vendorId ? '' : '<div class="bp-note' + (strange ? '' : ' warn') + '" style="margin-bottom:14px">' + (strange ? '<b>' + esc(r.seller.v || 'This vendor') + '</b>, GSTIN ' + esc(r.gstin.v) + ', is not in the vendor list. ' : '') + '<button type="button" class="bp-link" id="rd-vendor">Add this vendor</button></div>') +
      '<div class="bp-two">' + text('billNo', 'Bill number', ' maxlength="60"') + text('billDate', 'Bill date', ' type="date" max="' + T.today() + '"') + choose('paper', 'What kind of paper is it?', (v.paper ? [] : [['', 'Choose']]).concat(D.BILL_PAPERS), v.paper ? '' : '<small class="rd-no">The paper does not say it clearly. Choose.</small>') + choose('taxKind', 'GST on the paper', (v.taxKind ? [] : [['', 'Choose']]).concat(D.TAX_KINDS), marks(p, 'taxKind', 'tax')) + text('total', 'Total on the paper (\u20b9)', ' inputmode="decimal"') + '</div>' +
      choose('order', 'Purchase order', [['', 'No order: it was bought already']].concat(orders.map(o => [o.recordId, o.orderId + ', ' + T.vendorName(o.vendorId)]))) +
      (old ? '<h3 class="bp-group">Items</h3><ol class="rd-lines">' + v.lines.map(lineHtml).join('') + '</ol><div class="bp-row" style="margin:12px 0">' + button('rd-line', 'Add an item') + (v.lines.filter(l => !l.unit).length > 1 ? '<label class="rd-all">Unit for all that have none <select id="rd-all">' + [''].concat(D.BUY_UNITS).map(u => '<option>' + u + '</option>').join('') + '</select></label>' : '') + '</div><div class="bp-note" id="rd-fits" role="status"></div><h3 class="bp-group">The purchase</h3><div class="bp-two">' + choose('kind', 'What was bought?', ['Goods', 'Service']) + choose('paid', 'Is it paid?', (v.paid ? [] : [['', 'Choose']]).concat([['yes', 'Yes, it is paid already'], ['no', 'No, not yet']])) + '</div>' + field('note', 'Note (optional)', '<input id="rd-note" data-k="note" maxlength="500" autocomplete="off" value="' + esc(v.note) + '">') +
        '<label class="rd-came"><input type="checkbox" id="rd-came"' + (v.came ? ' checked' : '') + '> <span>I have compared everything with the paper. BALSONS bought these goods and they have come.</span></label><p class="bp-muted">The portal makes the purchase order with the date of today and the mark "Order made after purchase". Admin approves it. Nothing is sent to the vendor, and the stock does not change.</p>'
        : '<p class="bp-muted">On the next page the bill stands beside the order. What differs is shown in red after saving.</p>') +
      '<div class="bp-msg" role="alert"></div><div class="bp-row"><button class="bp-btn" type="submit">' + (old ? 'Save and send to Admin' : 'Go on with this order') + '</button>' + button('rd-back', 'Back to the list') + '</div></form>';
  }
  function live(p) {                                                    // what follows from the figures while a person types
    const x = sums(p), a = $('rd-alerts'); a.innerHTML = alerts(p).map(n => '<div class="bp-note ' + n[0] + '" style="margin-bottom:10px">' + n[1] + '</div>').join('');
    p.v.lines.forEach((l, i) => { const o = doc.querySelector('[data-sum="' + i + '"]'), y = lineOf(l); if (o) o.textContent = y.qty === '' || y.rate === '' ? '' : rupees(Q.lineSum(y, '').amount); const w = doc.querySelector('[data-price="' + i + '"]'), n = y.rate > 0 && (y.itemId || y.name) && !p.v.order ? N.priceNote(V.price(now().book, { itemId: y.itemId, description: y.name, unit: y.unit, rate: y.rate }, { kind: p.v.kind }, p.v.billDate), T.vendorName) : ''; if (w) { w.innerHTML = n; w.hidden = !n; } });
    const t = $('rd-fits'); if (!t) return; const words = 'The items come to ' + rupees(x.t.value) + ' and ' + rupees(x.t.tax) + ' GST: <b>' + rupees(x.t.total) + '</b>.'; t.className = 'bp-note ' + (x.fits ? 'good' : 'bad');
    t.innerHTML = words + (x.off === null ? ' Enter the total that stands on the paper.' : x.fits ? ' It fits the paper' + (x.off ? ', with ' + rupees(Math.abs(x.off)) + ' rounded ' + (x.off < 0 ? 'down' : 'up') : '') + '.' : ' <b>The paper says ' + rupees(x.total) + ', that is ' + rupees(Math.abs(x.off)) + (x.off > 0 ? ' more' : ' less') + '.</b> ' + (x.off > 0 ? 'Is an item missing, or freight? Add it as an item.' : 'Is an item here twice, or a discount missing?'));
  }
  S.add('readbill', () => { const p = get(S.arg()); return p && p.v.billNo ? 'Check bill ' + p.v.billNo : 'Check a bill'; }, {
    open: (el, id) => {
      const p = get(id); if (!p) { el.innerHTML = '<div class="bp-note warn">This paper is not open any more. <button type="button" class="bp-link" data-go="readbills">Scan bills</button></div>'; return; }
      if (p.saved) { S.run('bill:' + p.saved); return; }
      if (!p.v.vendorId) { const v = vendorOf(p.r.gstin.v); if (v) p.v.vendorId = v.vendorId; } if (!p.typed.taxKind) learned(p);
      const again = () => { const y = root.scrollY; el.innerHTML = '<section class="bp-card"><div class="ad-cardhead"><h2>Check the bill <button type="button" class="hr-q" data-go="help:readbills" aria-label="Help about checking a bill">?</button></h2></div><div class="bp-note" id="rd-busy" role="status"' + (work ? '' : ' hidden') + '>' + busyText() + '</div><div class="' + (p.pages.length ? 'rd-two' : '') + '" id="rd-form">' + picture(p) + '<div>' + form(p) + '</div></div></section>'; wire(); live(p); root.scrollTo(0, y); };
      const reread = async fn => { if (work) return; work = { done: 0, all: 1 }; $('rd-busy').hidden = false; $('rd-busy').textContent = 'Reading\u2026'; try { await fn(); } catch (e) { U.toast(S.problem(e)); } finally { work = null; } if (S.arg() === id) again(); };
      function wire() {
        const on = (i, fn) => { if ($(i)) $(i).onclick = fn; }, f = $('rd-f');
        el.querySelectorAll('[data-page]').forEach(b => { b.onclick = () => { p.at = Number(b.dataset.page); again(); }; }); on('rd-big', () => { p.big = !p.big; again(); });
        on('rd-turn', () => reread(async () => { const i = at(p), old = p.pages[i], x = pageOf(await createImageBitmap(blobOf(old.url)), 90); await readPage(x); p.pages[i] = x; understand(p); }));
        on('rd-again', () => reread(async () => { off = ''; await readPage(p.pages[at(p)]); understand(p); }));
        on('rd-cut', () => { const x = p.pages.splice(at(p), 1); papers.push(made(x)); understand(p); U.toast('The page stands as a paper of its own in the list.'); again(); });
        if ($('rd-more')) $('rd-more').onchange = e => { const l = Array.from(e.target.files); add(l, p); };
        on('rd-vendor', () => { const c = I.contact(p.r, [P.letterhead().phones, P.letterhead().email].join(' ')); T.editVendor(null, a => { if (a.key) p.v.vendorId = a.key; setTimeout(() => { if (S.arg() === id) again(); }, 60); }, { name: p.r.seller.v || '', gstin: vendorOf(p.r.gstin.v) ? '' : p.r.gstin.v, phone: c.phone, email: c.email }); });
        if ($('rd-all')) $('rd-all').onchange = e => { const u = e.target.value; if (!u) return; p.v.lines.forEach(l => { if (!l.unit) l.unit = u; }); again(); };
        on('rd-line', () => { const g = p.v.lines.map(l => l.gst); p.v.lines.push(Object.assign(EMPTY(), { gst: g.length && g.every(x => x === g[0]) ? g[0] : '' })); again(); const n = el.querySelector('[data-row="' + (p.v.lines.length - 1) + '"] input'); if (n) n.focus(); }); on('rd-back', () => S.run('readbills'));
        f.addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b) { p.v.lines.splice(Number(b.dataset.del), 1); if (!p.v.lines.length) p.v.lines.push(EMPTY()); again(); } });
        f.addEventListener('input', e => { const x = e.target, d = x.dataset; if (d.same !== undefined) { p.v.lines[d.i].itemId = x.checked ? p.v.lines[d.i].like : ''; p.v.lines[d.i].hand = true; } else if (d.l) { p.v.lines[d.i][d.l] = x.value; if (['name', 'unit', 'hsn'].includes(d.l)) p.v.lines[d.i].hand = true; x.classList.toggle('rd-gap', !x.value && d.l !== 'hsn'); } else if (x.id === 'rd-came') p.v.came = x.checked; else if (d.k) { p.v[d.k] = x.value; p.typed[d.k] = true; const m = x.parentNode.querySelector('small[class^="rd-"]'); if (m) m.remove(); if (['vendorId', 'order'].includes(d.k)) { learned(p); again(); return; } } live(p); });
        U.onSubmit(f, f.querySelector('.bp-msg'), () => p.v.order ? toOrder(p) : save(p));
      }
      redo = again; again();
    }, draw: () => {}
  });

  // ---------------------------------------------------------------- Saving
  const need = (ok, id, text) => { if (ok) return; const x = $(id) || doc.querySelector(id); if (x) { x.focus(); x.scrollIntoView({ block: 'center' }); } throw X.fail('BAD_INPUT', text); };
  function head(p) { const v = p.v; need(v.vendorId, 'rd-vendorId', 'Choose the vendor, or add it.'); need(String(v.billNo).trim(), 'rd-billNo', 'Enter the bill number.'); need(v.billDate && v.billDate <= T.today(), 'rd-billDate', 'Enter the bill date. It cannot be in the future.'); need(v.paper, 'rd-paper', 'Choose what kind of paper it is.'); need(!sameBill(v.vendorId, v.billNo, v.billDate), 'rd-billNo', 'This bill is in the list already.'); }
  async function save(p) {
    const v = p.v; head(p); need(v.taxKind, 'rd-taxKind', 'Choose the GST that stands on the paper.');
    const lines = v.lines.filter(l => [l.name, l.hsn, l.qty, l.rate].some(x => String(x).trim() !== '')).map(lineOf); need(lines.length, '[data-l="name"]', 'Enter at least one item.');
    v.lines.forEach((l, i) => { if (![l.name, l.hsn, l.qty, l.rate].some(x => String(x).trim() !== '')) return; const y = lineOf(l), at0 = k => '[data-i="' + i + '"][data-l="' + k + '"]', n = 'Item ' + (i + 1) + ': '; need(y.name, at0('name'), n + 'enter its name.'); need(y.qty > 0, at0('qty'), n + 'enter the quantity.'); need(y.unit, at0('unit'), n + 'choose the unit.'); need(y.rate > 0, at0('rate'), n + 'enter the rate.'); need(y.gst !== '' && y.gst >= 0, at0('gst'), n + 'enter the GST.'); });
    const x = sums(p); need(x.total > 0, 'rd-total', 'Enter the total that stands on the paper.'); need(x.fits, 'rd-total', 'The items and the total on the paper do not fit together. Correct what is shown in red.'); need(v.paid, 'rd-paid', 'Say whether the bill is paid already.'); need(v.came, 'rd-came', 'Confirm that the goods were bought and have come.');
    const a = await S.direct('boughtBefore', { code: p.code, data: { vendorId: v.vendorId, kind: v.kind, billNo: String(v.billNo).trim(), billDate: v.billDate, paper: v.paper, taxKind: v.taxKind, total: x.total, lines: lines, note: v.note, paid: v.paid === 'yes', came: v.came, file: p.pages.length ? p.file : '', facts: factsOf(p) } });
    p.saved = a.billRecord; let taught = 0; try { taught = await propose(p, a.bill); } catch (e) { root.console.warn('No rule was proposed: ' + e.message); } const say = a.key + ' and bill ' + a.bill + ' were saved. Admin approves the order.' + learnedText(taught);
    if (p.pages.length) { try { await R.upload(await fileOf(p), info(p, a.bill), p.file); } catch (e) { U.toast(say + ' The picture could not be kept. Add it on the page of the bill.'); done(p); return; } }
    U.toast(say); done(p);
  }
  const info = (p, ref) => ({ department: 'purchase', folder: 'bills', category: 'Vendor bill', title: 'Bill ' + String(p.v.billNo).trim() + ' of ' + T.vendorName(p.v.vendorId), reference: ref });
  /** The pictures leave the memory, and the next paper by date opens. */
  function done(p) { p.pages.forEach(x => { x.text = ''; }); const next = waiting()[0]; S.run(next ? 'readbill:' + next.id : 'readbills'); root.scrollTo(0, 0); }
  /** The bill belongs to an order: the same window as for typing a bill, filled with what was read. */
  async function toOrder(p) {
    head(p); const o = T.byRec('Purchase_Orders', p.v.order), rows = T.billable(o).map(x => Object.assign({ hsn: (T.linesOf(o).find(l => l.lineId === x.ref) || {}).hsn || '' }, x)), v = p.v;
    setTimeout(() => T.newBill(o, null, { billNo: String(v.billNo).trim(), billDate: v.billDate, paper: v.paper, total: v.total, note: v.note, fit: I.fit(p.r, rows), file: p.pages.length ? () => fileOf(p) : null, facts: factsOf(p), saved: id => { p.saved = id; propose(p, '').catch(() => {}); } }), 0);
  }
  Object.assign(T, { papersWaiting: () => waiting().length, pdfOf: pdfOf });
})(self);
