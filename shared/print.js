/* BALSONS v2027 printing and exports. Each print shows its reference and the date and time of printing (R-SH-09). */
(function (root) {
  'use strict';
  const B = root.BALSONS;
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = t => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(t));

  /** The box border round every page, as on the letters of BALSONS: thin, black, square, 7 mm from the edge of the paper. The text keeps its 10 mm, so no layout moves. */
  const LINE = '0.5pt solid #000', EDGE = 7, SPACE = 3;

  /**
   * html: the document, with every value already passed through esc(). page: a CSS page size such as "A4 portrait" or "100mm 50mm".
   * plain: true leaves out the reference line, for layouts that already show it, such as the ID card.
   * cards: true leaves the box border out, for cards, labels and tags that are cut out of the sheet.
   */
  async function fill(f, html, o) {
    if (!o.reference) throw new Error('A print needs a reference.');
    const d = f.contentDocument, base = new URL('./', location.href).href;
    d.open();
    d.write('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>' + esc(o.reference) + '</title><base href="' + esc(base) + '"><link rel="stylesheet" href="fonts/fonts.css"><style>' +
      '@page{size:' + (o.page || 'A4 portrait') + ';' + (o.cards ? 'margin:' + (o.margin || '10mm') : 'margin:' + EDGE + 'mm;border:' + LINE + ';padding:calc(' + SPACE + 'mm - 0.5pt)') + '}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;font:12px Inter,"Noto Sans Devanagari",Arial,sans-serif;color:#111}' +
      'h1{font-size:17px;color:#003B47;margin:0 0 8px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #8aa;padding:5px;text-align:left}.bp-foot{margin-top:10px;padding-top:4px;border-top:1px solid #8aa;font-size:10px;display:flex;justify-content:space-between}' + (o.css || '') +
      '</style></head><body>' + html + (o.plain ? '' : '<div class="bp-foot"><span>Reference ' + esc(o.reference) + '</span><span>Printed ' + esc(when(B.session.now())) + '</span></div>') + '</body></html>');
    d.close();
    await new Promise(ok => { if (d.readyState === 'complete') ok(); else f.onload = ok; });
    await d.fonts.ready;
    await Promise.all(Array.from(d.images, i => i.decode().catch(() => {})));
  }
  const noted = o => { if (B.session.me()) B.session.note({ action: 'PRINT', record: o.reference, detail: o.title || 'Document' }); };
  async function print(html, o) {
    const f = document.createElement('iframe');
    f.className = 'bp-print-frame'; f.title = 'Print'; f.setAttribute('aria-hidden', 'true');
    document.body.appendChild(f);
    await fill(f, html, o);
    noted(o);
    if (o.preview) return f;
    f.contentWindow.focus(); f.contentWindow.print();
    setTimeout(() => f.remove(), 60000);                              // phones print after the call returns
    return f;
  }
  /** Shows the document in the element, made smaller to fit. Nothing is noted as printed until print() of the answer is called. */
  async function preview(el, html, o) {
    const f = document.createElement('iframe');
    f.title = (o.title || 'Document') + ' ' + o.reference; el.replaceChildren(f);
    await fill(f, html, o);
    const d = f.contentDocument, lying = /landscape/.test(o.page || ''), edge = d.createElement('style'); edge.textContent = '@media screen { body { ' + (o.cards ? 'padding: 7mm' : 'margin: ' + EDGE + 'mm; border: ' + LINE + '; padding: ' + SPACE + 'mm; min-height: ' + ((lying ? 210 : 297) - 2 * EDGE) + 'mm') + '; } }'; d.head.appendChild(edge);   // the paper's margin, on the screen only
    const fit = () => {
      if (!el.isConnected) { root.removeEventListener('resize', fit); return; }
      const wide = Math.max(lying && !o.cards ? 1123 : 794, d.documentElement.scrollWidth), k = Math.min(1, el.clientWidth / wide);
      f.style.cssText = 'border:0;display:block;transform-origin:0 0;width:' + wide + 'px;transform:scale(' + k + ')';
      f.style.height = '0'; const high = o.cards ? d.body.scrollHeight + 24 : d.documentElement.scrollHeight; f.style.height = high + 'px'; el.style.height = Math.ceil(high * k) + 'px';
    };
    fit(); root.addEventListener('resize', fit);
    return { frame: f, print: () => { noted(o); f.contentWindow.focus(); f.contentWindow.print(); } };
  }

  /** One line for each record. A mark at the start keeps Hindi readable in Excel. Text that Excel would run as a formula gets an apostrophe. */
  function csv(heads, rows) {
    const cell = v => {
      let s = v === null || v === undefined ? '' : String(v);
      if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return '\ufeff' + [heads].concat(rows).map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  function download(name, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: type || 'text/csv;charset=utf-8' })); a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  B.paper = { esc: esc, when: when, print: print, preview: preview, csv: csv, download: download };
})(typeof self === 'object' ? self : globalThis);
