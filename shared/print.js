/* BALSONS v2027 printing and exports. Each print shows its reference and the date and time of printing (R-SH-09). */
(function (root) {
  'use strict';
  const B = root.BALSONS;
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = t => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(t));

  /**
   * html: the document, with every value already passed through esc(). page: a CSS page size such as "A4 portrait" or "62mm 96mm".
   * plain: true leaves out the reference line, for layouts that already show it, such as the ID card.
   */
  async function print(html, o) {
    if (!o.reference) throw new Error('A print needs a reference.');
    const f = document.createElement('iframe');
    f.className = 'bp-print-frame'; f.title = 'Print'; f.setAttribute('aria-hidden', 'true');
    document.body.appendChild(f);
    const d = f.contentDocument, base = new URL('./', location.href).href;
    d.open();
    d.write('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>' + esc(o.reference) + '</title><base href="' + esc(base) + '"><link rel="stylesheet" href="fonts/fonts.css"><style>' +
      '@page{size:' + (o.page || 'A4 portrait') + ';margin:' + (o.margin || '10mm') + '}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;font:12px Inter,"Noto Sans Devanagari",Arial,sans-serif;color:#111}' +
      'h1{font-size:17px;color:#003B47;margin:0 0 8px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #8aa;padding:5px;text-align:left}.bp-foot{margin-top:10px;padding-top:4px;border-top:1px solid #8aa;font-size:10px;display:flex;justify-content:space-between}' + (o.css || '') +
      '</style></head><body>' + html + (o.plain ? '' : '<div class="bp-foot"><span>Reference ' + esc(o.reference) + '</span><span>Printed ' + esc(when(B.session.now())) + '</span></div>') + '</body></html>');
    d.close();
    await new Promise(ok => { if (d.readyState === 'complete') ok(); else f.onload = ok; });
    await d.fonts.ready;
    await Promise.all(Array.from(d.images, i => i.decode().catch(() => {})));
    if (B.session.me()) B.session.note({ action: 'PRINT', record: o.reference, detail: o.title || 'Document' });
    if (o.preview) return f;
    f.contentWindow.focus(); f.contentWindow.print();
    setTimeout(() => f.remove(), 60000);                              // phones print after the call returns
    return f;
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
  B.paper = { esc: esc, when: when, print: print, csv: csv, download: download };
})(typeof self === 'object' ? self : globalThis);
