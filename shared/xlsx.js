/* BALSONS v2027 Excel files, made on the device without a library. sheets: [{ name, title: [text], cols: [[heading, kind, width]], rows: [[value]], total: [value] }].
 * kind: s text, m rupees, n number, d date (YYYY-MM-DD). Text stays text: Excel never runs it as a formula. */
(function (root) {
  'use strict';
  const xml = s => String(s === null || s === undefined ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const letter = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  /** A zip file without compression: [[name, text]] */
  function zip(files) {
    const enc = new TextEncoder(), parts = [], list = []; let at = 0;
    const head = (sig, more) => { const b = new DataView(new ArrayBuffer(more)); b.setUint32(0, sig, true); return b; };
    files.forEach(([name, text]) => {
      const n = enc.encode(name), d = enc.encode(text), c = crc(d), h = head(0x04034b50, 30); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
      parts.push(new Uint8Array(h.buffer), n, d); const e = head(0x02014b50, 46); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x0800, true); e.setUint16(14, 0x21, true); e.setUint32(16, c, true); e.setUint32(20, d.length, true); e.setUint32(24, d.length, true); e.setUint16(28, n.length, true); e.setUint32(42, at, true); list.push(new Uint8Array(e.buffer), n); at += 30 + n.length + d.length;
    });
    const size = list.reduce((n, x) => n + x.length, 0), end = head(0x06054b50, 22); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
    const all = parts.concat(list, new Uint8Array(end.buffer)), out = new Uint8Array(all.reduce((n, x) => n + x.length, 0)); let p = 0; all.forEach(x => { out.set(x, p); p += x.length; }); return out;
  }
  const RUPEES = '[&gt;=10000000]##\\,##\\,##\\,##0.00;[&gt;=100000]##\\,##\\,##0.00;#,##0.00';
  /* 0 text, 1 title, 2 heading, 3 rupees, 4 number, 5 date, 6 total text, 7 total rupees, 8 total number */
  const STYLES = '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="' + RUPEES + '"/><numFmt numFmtId="165" formatCode="dd\\ mmm\\ yyyy"/><numFmt numFmtId="166" formatCode="#,##0.###"/></numFmts>' +
    '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF4B5A14"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4B5A14"/></patternFill></fill></fills>' +
    '<borders count="2"><border/><border><left/><right/><top style="thin"><color rgb="FF4B5A14"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="9">' + [[0, 0, 0, 0], [0, 1, 0, 0], [0, 2, 2, 0], [164, 0, 0, 0], [166, 0, 0, 0], [165, 0, 0, 0], [0, 3, 0, 1], [164, 3, 0, 1], [166, 3, 0, 1]].map(s => '<xf xfId="0" numFmtId="' + s[0] + '" fontId="' + s[1] + '" fillId="' + s[2] + '" borderId="' + s[3] + '" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"' + (s[0] ? '' : ' wrapText="' + (s[1] === 1 ? 0 : 1) + '"') + '/></xf>').join('') + '</cellXfs></styleSheet>';
  function cell(v, col, row, kind, total) {
    const at = letter(col) + row; if (v === '' || v === null || v === undefined) return total ? '<c r="' + at + '" s="6"/>' : '';
    if (kind === 'd' && /^\d{4}-\d\d-\d\d$/.test(v)) return '<c r="' + at + '" s="5"><v>' + (Date.parse(v) / 86400000 + 25569) + '</v></c>';
    if (typeof v === 'number' && isFinite(v)) return '<c r="' + at + '" s="' + (kind === 'm' ? (total ? 7 : 3) : (total ? 8 : 4)) + '"><v>' + v + '</v></c>';
    return '<c r="' + at + '" t="inlineStr" s="' + (total ? 6 : 0) + '"><is><t xml:space="preserve">' + xml(v).slice(0, 32000) + '</t></is></c>';
  }
  function sheet(s, first) {
    const rows = []; let r = 0; const line = cells => { r++; rows.push('<row r="' + r + '">' + cells(r) + '</row>'); };
    (s.title || []).forEach((t, i) => line(n => '<c r="A' + n + '" t="inlineStr" s="' + (i ? 0 : 1) + '"><is><t xml:space="preserve">' + xml(t) + '</t></is></c>')); if (s.title && s.title.length) r++;
    line(n => s.cols.map((c, i) => '<c r="' + letter(i) + n + '" t="inlineStr" s="2"><is><t>' + xml(c[0]) + '</t></is></c>').join('')); const top = r;
    s.rows.forEach(x => line(n => x.map((v, i) => cell(v, i, n, s.cols[i][1])).join(''))); const end = r; if (s.total) line(n => s.cols.map((c, i) => cell(s.total[i], i, n, c[1], true)).join(''));
    return '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView' + (first ? ' tabSelected="1"' : '') + ' workbookViewId="0"><pane ySplit="' + top + '" topLeftCell="A' + (top + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' + s.cols.map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c[2] || { m: 15, n: 11, d: 13 }[c[1]] || Math.min(48, Math.max(12, ...s.rows.slice(0, 200).map(x => String(x[i] === null || x[i] === undefined ? '' : x[i]).length + 2)))) + '" customWidth="1"/>').join('') + '</cols><sheetData>' + rows.join('') + '</sheetData>' + (s.rows.length ? '<autoFilter ref="A' + top + ':' + letter(s.cols.length - 1) + end + '"/>' : '') + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="' + (s.cols.length > 6 ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="0"/></worksheet>';
  }
  /** The bytes of an .xlsx file. */
  function make(sheets) {
    const used = {}, names = sheets.map(s => { const base = (String(s.name).replace(/[\\/?*[\]:]+\s*/g, ' ').replace(/\s+/g, ' ').trim() || 'Sheet').slice(0, 28); let n = base, i = 2; while (used[n.toLowerCase()]) n = base.slice(0, 25) + ' ' + i++; used[n.toLowerCase()] = 1; return n; }), H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', REL = NS + 'officeDocument/2006/relationships', TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return zip([['[Content_Types].xml', H + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + TYPE + 'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' + TYPE + 'styles+xml"/>' + sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + TYPE + 'worksheet+xml"/>').join('') + '</Types>'],
      ['_rels/.rels', H + '<Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', H + '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets>' + names.map((n, i) => '<sheet name="' + xml(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', H + '<Relationships xmlns="' + NS + 'package/2006/relationships">' + names.map((n, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (names.length + 1) + '" Type="' + REL + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', H + STYLES]].concat(sheets.map((s, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', H + sheet(s, !i)])));
  }
  const X = { make: make, TYPE: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  if (typeof module === 'object' && module.exports) module.exports = X; if (root.BALSONS) root.BALSONS.xlsx = X;
})(typeof globalThis === 'object' ? globalThis : this);
