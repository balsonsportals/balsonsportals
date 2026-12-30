/* BALSONS v2027 reading a vendor invoice: finds the figures in the words of a scan, and in the GST QR code. It runs on the device and sends nothing.
 * Nothing is guessed. Every value comes with a state: 'sure' (signed QR code, check digit or sums that agree), 'check' (read, but nothing proves it) or '' (not read). */
(function (root) {
  'use strict';
  const C = root.BALSONS_CHECKS || require('./checks.js'), K = root.BALSONS_STOCK || require('./stock.js'), Q = root.BALSONS_PURCHASE || require('./purchase.js');
  const paise = K.paise, NONE = { v: '', is: '' }, near = (a, b, by) => Math.abs(a - b) <= by + 1e-9;
  const RATES = [0.25, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40];                  // GST on goods and services, old rates too
  const LETTER = { 0: 'O', 1: 'I', 2: 'Z', 5: 'S', 6: 'G', 8: 'B' }, DIGIT = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', G: '6', B: '8' };

  // ---------------------------------------------------------------- The GST QR code
  /** The figures of a signed e-invoice code, or null for any other code (for example UPI). The signature itself is not checked. */
  function fromCode(text) {
    const part = String(text || '').trim().split('.'); if (part.length !== 3) return null;
    try {
      const open = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))), body = open(part[1]), d = typeof body.data === 'string' ? JSON.parse(body.data) : body.data || body;
      const total = Number(d.TotInvVal), billNo = String(d.DocNo || '').trim(), day = date(d.DocDt);
      if (!C.gstinOk(d.SellerGstin) || !billNo || !(total > 0)) return null;
      return { gstin: d.SellerGstin, buyer: C.gstinOk(d.BuyerGstin) ? d.BuyerGstin : '', billNo: billNo, billDate: day, total: paise(total), items: Number(d.ItemCnt) || 0, hsn: String(d.MainHsnCode || ''), irn: /^[0-9a-f]{64}$/i.test(d.Irn) ? d.Irn : '', kind: String(d.DocTyp || 'INV').toUpperCase() };
    } catch (e) { return null; }
  }

  // ---------------------------------------------------------------- Dates and GST numbers
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const DATE = /(?<![\d/.-])(\d{4})-(\d{2})-(\d{2})(?!\d)|(?<![\d/.-])(\d{1,2})\s?[-/. ]\s?(\d{1,2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6})\.?,?\s?[-/. ]\s?(\d{4}|\d{2})(?![\d/])/i;
  /** The first date in a text as 2026-12-27, or ''. Indian papers write the day first. */
  function date(text) {
    const m = DATE.exec(String(text || '')); if (!m) return '';
    const named = m[5] && /[a-z]/i.test(m[5]), month = m[1] ? +m[2] : named ? MONTHS.indexOf(m[5].slice(0, 3).toLowerCase()) + 1 : +m[5], day = m[1] ? +m[3] : +m[4], year = m[1] ? +m[1] : m[6].length === 2 ? 2000 + +m[6] : +m[6];
    const d = new Date(Date.UTC(year, month - 1, day));
    return month > 0 && year > 2016 && year < 2100 && d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? d.toISOString().slice(0, 10) : '';
  }
  /** A GSTIN with the usual mistakes of a scan put right (O and 0, I and 1 ...). Its last character is a check digit, so a wrong repair is refused. */
  function gstin(raw) {
    const s = raw.toUpperCase(); if (C.gstinOk(s)) return s;
    const fixed = [...s].map((c, i) => (i < 2 || i > 6 && i < 11 ? DIGIT[c] : i < 7 || i === 11 ? LETTER[c] : i === 13 && c === '2' ? 'Z' : '') || c), both = i => [fixed[i], LETTER[fixed[i]], DIGIT[fixed[i]]].filter(Boolean);
    const hits = new Set(); both(12).forEach(a => both(14).forEach(b => { const t = fixed.slice(0, 12).join('') + a + fixed[13] + b; if (C.gstinOk(t)) hits.add(t); }));
    return hits.size === 1 ? [...hits][0] : '';
  }

  // ---------------------------------------------------------------- Numbers
  /** Every number of the text in its order: { v, money: written with paise or with commas, pct, line }. Dates and numbers inside words are left out. */
  function numbers(lines) {
    const out = [];
    lines.forEach((l, line) => {
      let t = ' ' + l.replace(/(?:\brs\b\.?|\binr\b|[\u20b9*])\s*(?=\d)/gi, ' ').replace(/(\d[.,]\d{2,3})(?=[a-z])/gi, '$1 ').replace(/(\d)\/-/g, '$1 ').replace(/(?<![\d.,])(\d+),(\d\d)(?![\d,.])/g, '$1.$2') + ' ';     // 331,00 is a misread 331.00
      t = t.replace(new RegExp(DATE.source, 'gi'), m => (date(m) ? ' # ' : m));
      for (const m of t.matchAll(/(?<![\w\/.,#-])(\d{1,3}(?:,\d{2,3})+|\d+)(\.\d{1,3})?(?![\w\/]|[.,]\d|-\d)(\s*%)?/g)) {
        const v = Number(m[1].replace(/,/g, '') + (m[2] || '')); if (m[1].length > 1 && m[1][0] === '0') continue;
        out.push({ v: v, money: (/^\.\d\d$/.test(m[2] || '') || m[1].includes(',')) && !m[3], pct: !!m[3], line: line, rest: t.slice(m.index + m[0].length) });
      }
    });
    return out;
  }
  const WORDS = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand lakh crore'.split(' ');
  const say = v => Q.words(Math.floor(v)).toLowerCase().replace(/^rupees /, '').replace(/ only$/, '');
  /** The amounts that the text writes in words. */
  function inWords(text) {
    const out = [], run = []; const end = () => { if (run.length > 1) out.push(run.join(' ')); run.length = 0; };
    text.toLowerCase().replace(/[^a-z]+/g, ' ').replace(/\blacs?\b|\blakhs\b/g, 'lakh').replace(/\bfourty\b/g, 'forty').replace(/\bcrores\b/g, 'crore').split(' ').forEach(w => { if (WORDS.includes(w)) run.push(w); else if (w !== 'and' || !run.length) end(); }); end();
    return out;
  }
  /** Which of a few values add up to the sum. At most 5 of 12. */
  function parts(list, sum, by) { let hit = null; const go = (i, left, got) => { if (hit || got.length > 5) return; if (got.length && near(left, 0, by)) { hit = got; return; } for (let j = i; j < list.length; j++) if (list[j] <= left + by) go(j + 1, left - list[j], got.concat(list[j])); }; go(0, sum, []); return hit; }

  /**
   * Value, GST and total of the invoice. They count as sure only when they prove each other: value + GST = total, and the GST fits a rate and stands on the paper.
   * total: the total of the QR code, when there is one.
   */
  function totals(nums, text, total) {
    const money = nums.filter(n => n.money).map(n => n.v).filter(v => v > 0), most = Math.max(0, ...money), all = [...new Set(money)].sort((a, b) => b - a).slice(0, 60), times = v => money.filter(x => near(x, v, 0.021)).length, words = inWords(text);
    const proven = v => near(v, total || -1, 0.5) || words.includes(say(v));
    for (const t of total ? [total] : all) {
      let hit = null;
      for (const v of all.filter(x => x < t && x >= t / 1.42)) {
        const x = t - v, r = RATES.find(p => near(x, v * p / 100, 1)); let kind = '', tax = 0;
        if (r) {                                                            // the GST as it is printed. It can differ by some paise when the vendor rounds each line
          const like = (n, least) => money.filter(m => near(m, n, 0.6) && money.filter(y => y === m).length >= least).sort((a, b) => Math.abs(a - n) - Math.abs(b - n))[0], half = like(v * r / 200, 2), full = like(v * r / 100, 1);
          if (half) { kind = 'CGST and SGST'; tax = paise(2 * half); } else if (full) { kind = 'IGST'; tax = full; }
        }
        if (!kind && times(v)) {                                            // several rates on one invoice
          const two = parts([...new Set(money.filter(n => n < v * 0.21 && times(n) >= 2))].slice(0, 12), x / 2, 0.5), one = two ? null : /igst/i.test(text) ? parts([...new Set(money.filter(n => n < v * 0.41))].slice(0, 12), x, 1) : null;
          if (two && two.length > 1) { kind = 'CGST and SGST'; tax = paise(two.reduce((n, a) => n + 2 * a, 0)); } else if (one && one.length > 1) { kind = 'IGST'; tax = paise(one.reduce((n, a) => n + a, 0)); }
        }
        if (kind && (!hit || r && !hit.rate)) hit = { amount: v, tax: tax, total: t, kind: kind, rate: r || 0 };
      }
      if (hit) return Object.assign(hit, { is: t >= most && (hit.rate || proven(t)) || proven(t) ? 'sure' : 'check' });
      if (total) break;
    }
    const said = total || all.find(v => words.includes(say(v))); if (!said) return { is: '' };
    return Object.assign({ total: said, totalOnly: true, is: 'sure' }, !text || /[ciu][gt]?s?gst|\bgst\s*@?\s*\d|\btax\s+amount/i.test(text) ? {} : { amount: said, tax: 0, kind: 'No GST', totalOnly: false, is: 'check' });
  }

  // ---------------------------------------------------------------- Reading
  const linesOf = text => String(text || '').replace(/[\ufeff\r]/g, '').split('\n').map(l => l.replace(/\*\*|_{3,}/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const NO = /(?:\b(?:tax\s+)?(?:invoice|inv|bill|document|quotation)\s*\.?\s*(?:no|number|num|#)\b\s*\.?|^#)\s*[:.#\-]*\s*/i, NOT_NO = /e-?way|order|challan|ack/i;
  const DAY = /\b(?:invoice|inv|bill|document)\s*\.?\s*(?:date|dt|dated)\b/i, ANY_DAY = /\bdated?\b/i, NOT_DAY = /due|ack|irn|order|delivery|challan|supply|e-?way|l\.?r\b|valid/i;
  const word = l => { const w = l.replace(/^[\s:.\-]+/, '').replace(/\s*\/\s*/g, '/').split(' ')[0].replace(/[,;:.]+$/, ''); return /^[a-z0-9][a-z0-9\/.\-]{0,24}$/i.test(w) && /\d/.test(w) && !date(w) && !/^\d+\.\d\d$/.test(w) ? w.toUpperCase() : ''; };
  function numberOf(lines) {
    for (let i = 0; i < lines.length; i++) {
      const m = NO.exec(lines[i]); if (!m || NOT_NO.test(lines[i].slice(0, m.index + m[0].length))) continue;
      const rest = lines[i].slice(m.index + m[0].length); if (word(rest)) return word(rest);
      if (!rest || !/\d/.test(rest)) for (const l of lines.slice(i + 1, i + 3)) if (word(l)) return word(l);
    }
    return '';
  }
  function dayOf(lines, today) {
    const good = d => d && d <= today, after = (i, re) => { const m = re.exec(lines[i]), rest = lines[i].slice(m.index + m[0].length); return date(rest) || (/\d/.test(rest) ? '' : date(lines[i + 1])); };
    for (let i = 0; i < lines.length; i++) if (DAY.test(lines[i])) { const d = after(i, DAY); if (good(d)) return d; }
    const all = []; lines.forEach((l, i) => { const m = ANY_DAY.exec(l); if (m && !NOT_DAY.test(l.slice(0, m.index)) && !NOT_DAY.test(l.slice(m.index, m.index + 20))) { const d = after(i, ANY_DAY); if (good(d)) all.push(d); } });
    return all.sort().pop() || '';                                       // the order is dated before the invoice
  }
  /** Both GST numbers. own: the numbers of BALSONS, never the vendor's. list: the vendors of the list, as records or as numbers. */
  function parties(lines, own, list) {
    const ours = [].concat(own || []).filter(Boolean), known = (list || []).map(v => v && v.gstin || v).filter(g => typeof g === 'string' && !ours.includes(g)), seen = []; let head = '';
    lines.forEach(l => {
      const who = /\b(?:buyer|bill(?:ed)?\s*to|ship(?:ped)?\s*to|consignee|party|customer|receiver|m\/s)\b/i.exec(l);
      [...l.matchAll(/(?<![a-z0-9])[a-z0-9]{15}(?![a-z0-9])/gi)].forEach(m => { const g = gstin(m[0]); if (g && !seen.some(s => s.g === g)) seen.push({ g: g, buyer: !!who && who.index < m.index || head === 'buyer' }); if (g) head = ''; });
      if (who) head = /[a-z0-9]{15}/i.test(l) ? '' : 'buyer';
    });
    const us = seen.find(s => ours.includes(s.g)), them = seen.filter(s => !ours.includes(s.g)), listed = them.filter(s => known.includes(s.g)), from = them.filter(s => !s.buyer), to = them.filter(s => s.buyer);
    const seller = listed.length === 1 ? { v: listed[0].g, is: 'sure' } : from.length === 1 ? { v: from[0].g, is: 'check' } : us && them.length === 1 ? { v: them[0].g, is: 'check' } : NONE;
    return { gstin: seller, buyer: us ? { v: us.g, is: 'sure' } : to.length === 1 && to[0].g !== seller.v ? { v: to[0].g, is: 'check' } : NONE };
  }
  /** Our order numbers on the paper, and short numbers that stand beside the word order. */
  function orders(text) {
    const digits = s => s.toUpperCase().replace(/[OILSB]/g, c => DIGIT[c]), full = [...text.matchAll(/BH[L1I][S5]\s*[-\u2013]?\s*P[O0]\s*[-\u2013]?\s*([\dOIL]{2})\s*[-\u2013]\s*([\dOIL]{2})\s*[-\u2013]\s*([\dOILSB]{4})(?![\dOILSB])/gi)].map(m => 'BHLS-PO-' + digits(m[1]) + '-' + digits(m[2]) + '-' + digits(m[3]));
    const short = [...text.matchAll(/(?:\border|\bp\.?\s?o\.?)\s*(?:no|number|ref|#)?\s*[.:#-]*\s*(?:PO[-\s]*)?(\d{2,4})(?![\d/.,-])/gi)].map(m => m[1].padStart(4, '0'));
    return { full: [...new Set(full)], short: [...new Set(short)] };
  }
  const PAPER = /\b(quotation|pro[- ]?forma(?: invoice)?|estimate|delivery challan)$/i, PAGE = /\bpage\s*(?:no\.?\s*)?:?\s*(\d{1,2})\s*(?:of|\/)\s*(\d{1,2})\b/i;
  /** What the paper calls itself, or '' when it does not say so clearly. */
  function paperOf(lines) {
    const top = lines.slice(0, 60), text = top.join('\n'), m = top.slice(0, 40).map(l => PAPER.exec(l)).find(Boolean);
    if (/\b(?:tax|gst) ?invoice\b/i.test(text)) return 'Tax invoice';
    return m ? /^pro/i.test(m[1]) ? 'Proforma invoice' : m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() : /\b(?:bill of supply|composition (?:taxable|dealer|scheme))\b/i.test(text) ? 'Bill without GST' : '';
  }
  /** The name of the vendor: it stands twice, at the top and over the signature ("for ..."). */
  function sellerOf(lines) {
    const plain = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const l of lines) {
      const m = /^for\s+([a-z0-9].{4,60})$/i.exec(l), name = m && m[1].replace(/\(.*$/, '').trim(); if (!name || plain(name).length < 6) continue;
      const top = lines.slice(0, 40).find(x => plain(x.replace(/\(.*$/, '')).startsWith(plain(name)) || plain(name).length > 11 && plain(x).includes(plain(name))); if (top) return name;
    }
    for (const l of lines) { const m = /\bfor\s+([a-z0-9][a-z0-9 .&'-]{4,60})$/i.exec(l), name = m && m[1].trim(); if (name && lines.slice(0, 40).some(x => x !== l && plain(x) === plain(name))) return name; }
    return '';
  }
  /**
   * o: { texts: [the words of each page], codes: [texts of QR codes], ours: [GSTIN], vendors: [records or GSTIN], today }
   * { gstin, buyer, billNo, billDate, amount, tax, total, seller: each { v, is }, kind, rate, orders, irn, paper: 'Quotation' and the like, code: the QR code was read, clash, items, whole: the items make the value, pages: { given, of, missing, strange } }
   */
  function read(o) {
    const code = (o.codes || []).map(fromCode).find(Boolean) || null, today = o.today || C.todayIndia(), put = (v, is) => v === undefined || v === '' ? NONE : { v: v, is: is };
    // The pages in the order that is printed on them. A page of another invoice is named and left out.
    const all = (o.texts || []).map((text, at) => { const lines = linesOf(text), m = PAGE.exec(lines.slice().reverse().find(l => PAGE.test(l)) || ''); return { at: at, lines: lines, no: numberOf(lines), page: m ? +m[1] : 0, of: m ? +m[2] : 0 }; });
    const nos = all.map(p => p.no).filter(Boolean), no = nos.sort((a, b) => nos.filter(x => x === b).length - nos.filter(x => x === a).length)[0] || '', strange = all.filter(p => p.no && p.no !== no), pages = all.filter(p => !strange.includes(p)).sort((a, b) => a.page - b.page || a.at - b.at);
    const twice = pages.filter((p, i) => p.page && pages.findIndex(x => x.page === p.page) < i), used = pages.filter(p => !twice.includes(p)), of = Math.max(0, ...used.map(p => p.of)), missing = Array.from({ length: of }, (x, i) => i + 1).filter(n => !used.some(p => p.page === n));
    const lines = used.flatMap(p => p.lines), nums = numbers(lines), text = lines.join('\n'), sums = totals(nums, text, code && code.total), alone = code ? totals(nums, text) : sums, who = parties(lines, o.ours, o.vendors || []);
    const r = { gstin: who.gstin, buyer: who.buyer, seller: put(sellerOf(lines), 'check'), billNo: put(no, 'check'), billDate: put(dayOf(lines, today), 'check'), amount: put(sums.amount, sums.is), tax: put(sums.tax, sums.is), total: put(sums.total, sums.is), kind: sums.kind || '', rate: sums.rate || 0, orders: orders(text), irn: '', paper: code ? 'Tax invoice' : paperOf(lines), code: !!code, clash: '', lines: lines, nums: nums,
      pages: { given: all.length, of: of, missing: missing, strange: strange.map(p => ({ at: p.at, no: p.no })), twice: twice.map(p => p.at) } };
    if (code) {
      if (alone.is === 'sure' && alone.total > code.total + 1) r.clash = 'The QR code says Rs ' + code.total + ', but the paper says Rs ' + alone.total;
      else if (alone.is === 'sure' && !alone.totalOnly && code.total > alone.total + 1) r.clash = 'The QR code says Rs ' + code.total + ', but the sums on the paper come to Rs ' + alone.total;
      Object.assign(r, { gstin: put(code.gstin, 'sure'), billNo: put(code.billNo, 'sure'), total: put(code.total, 'sure'), irn: code.irn }, code.buyer ? { buyer: put(code.buyer, 'sure') } : {}, code.billDate ? { billDate: put(code.billDate, 'sure') } : {});
    }
    // The items, page by page, so that a line never mixes figures of two pages.
    // Several ways of reading the table are tried. The one whose items make the value of the invoice is right.
    const ways = [[true, true], [true, false], [false, false], [false, true]].flatMap(w => [w.concat(false), w.concat(true)]).concat([[true, true, false, true], [true, false, false, true]]).map(w => { const items = used.flatMap(p => itemsOf(p.lines, r, w[0], w[1], w[2], w[3])), sum = paise(items.reduce((n, x) => n + x.amount, 0)); return { items: items, whole: r.amount.v !== '' && items.length > 0 && near(sum, r.amount.v, 0.005 * items.length + 0.005) }; });
    const best = ways.find(w => w.whole) || ways.map(w => mended(w.items, used, r)).find(Boolean) || { items: ways[0].items.filter(x => x.at.cost < 15), whole: false };
    // One unit for all: a quantity whose unit stands elsewhere has the same.
    const kinds = [...new Set(best.items.filter(x => !x.charge).map(x => x.unit).filter(Boolean))]; if (kinds.length === 1) best.items.forEach(x => { x.unit = kinds[0]; });
    r.items = best.items; r.whole = best.whole;
    return r;
  }

  // ---------------------------------------------------------------- The items as the paper shows them
  const UNIT = { no: 'NOS', nos: 'NOS', number: 'NOS', numbers: 'NOS', ea: 'EA', each: 'EA', set: 'SET', sets: 'SET', pair: 'PAIR', pairs: 'PAIR', prs: 'PAIR', box: 'BOX', boxes: 'BOX', pkt: 'PKT', packet: 'PKT', pkts: 'PKT', roll: 'ROLL', rolls: 'ROLL', pc: 'PCS', pcs: 'PCS', pieces: 'PCS', piece: 'PCS', kg: 'KG', kgs: 'KG', ton: 'TON', tons: 'TON', mt: 'TON', mts: 'TON', mtr: 'MTR', mtrs: 'MTR', meter: 'MTR', metre: 'MTR', ltr: 'LTR', ltrs: 'LTR', litre: 'LTR', bag: 'BAG', bags: 'BAG', cum: 'CUM', cft: 'CFT', sqm: 'SQM', rft: 'RFT', trip: 'TRIP', trips: 'TRIP', hour: 'HOUR', hours: 'HOUR', hrs: 'HOUR', day: 'DAY', days: 'DAY', month: 'MONTH', job: 'JOB' };
  const HEAD = /\b(?:description|particulars|product name|item name|name of (?:the )?(?:product|goods|item))\b/i, FOOT = /^(?:sub\s?-?\s?total|total\b|grand total|less\b|add\s*:|terms|amount (?:chargeable )?\(?in words|rupees\b|inr\b|indian rupees|[cis]-?gst(?![a-z])|central gst|state gst|declaration)/i;
  const AFTER = /^(?:amount chargeable|total amount payable|taxable\b|tax amount|tax rate)/i;
  const HEADING = /\b(?:s[rilhn]\.?|sno|no\.?|s\.n\.?|description|of|goods|particulars|product|item|name|hsn|sac|code|gst|tax|rate|quantity|qty\.?|units?|per|disc?\.?|dis|cd|amount|amt|taxable|value|and|services|pan|date|supply|\(?incl\.?|\u20b9)\b|[%/.:()|&-]/gi;
  /**
   * { no, name, hsn, qty, unit, rate, disc, amount, gst } of each line whose sum comes out exactly: quantity x rate, less the discount in %, is the amount.
   * strict: the GST rate, the GST and the total are no figures of an item. cuts: the table has a column with discounts. short: the tax table below is left out.
   * bare: the quantities are written like money and without a unit, for example 120.00.
   * Google gives the figures of a table by rows or by columns, so they are found by their sum and not by their place.
   */
  function itemsOf(lines, r, strict, cuts, short, bare) {
    const start = Math.max(0, lines.findIndex(l => HEAD.test(l))), stop = short ? lines.findIndex((l, i) => i > start && AFTER.test(l)) : -1, zone = lines.slice(start, stop < 0 ? lines.length : stop), nums = numbers(zone);
    // A quantity stands before its unit, also when the unit is on the next line.
    const unitAt = n => { const m = /^\s*([a-z]{1,8})\b/i.exec(n.rest) || (!n.rest.trim() ? /^([a-z]{1,8})\b/i.exec(zone[n.line + 1] || '') : null); return m ? UNIT[m[1].toLowerCase()] || '' : ''; };
    nums.forEach((n, i) => { n.i = i; n.unit = n.pct || n.v > 1e5 ? '' : unitAt(n); });
    const half = paise((r.tax.v || 0) / 2), no = n => /^\d{8}$/.test(String(n.v)) && !n.money || strict && (r.rate && n.v === r.rate || [r.amount.v, r.total.v, r.tax.v, half].includes(n.v));
    const units = bare ? [] : nums.filter(n => n.unit && !no(n)), loose = nums.filter(n => bare ? n.money && n.v % 1 === 0 && n.v > 0 && n.v < 1e4 && !no(n) : !n.unit && !n.pct && !no(n) && n.v > 0 && n.v < 1e4 && (units.length ? n.money === (2 * units.filter(u => u.money).length > units.length) && n.v % 1 === 0 : !n.money)), qtys = units.concat(loose), hits = [];
    const cut = n => cuts && n && (n.pct || /^\d{1,2}(\.\d+)?$/.test(String(n.v)) && n.money) && n.v > 0 && n.v < 90 && !n.unit && (n.pct || nums[n.i - 1] && nums[n.i - 1].money && !nums[n.i - 1].unit);      // looks like a discount
    nums.forEach(a => {
      if (!a.money || !(a.v > 0) || a.unit && a.rest.trim() || no(a) || cut(a)) return;
      for (let j = a.i - 1; j >= Math.max(0, a.i - 130); j--) {
        const x = nums[j]; if (no(x) || cut(x) || x.pct || x.unit && !x.money || !(x.v > 0) || !(x.money || x.v >= 1)) continue;
        const next = nums.slice(j + 1, Math.min(j + 5, a.i)).filter(cut), offs = [null].concat(next);
        offs.forEach(d => qtys.forEach(q => {
          if (q === x || q === a || q === d || Math.abs(q.i - a.i) > 130 || !near(q.v * x.v * (1 - (d ? d.v : 0) / 100), a.v, 0.011)) return;
          hits.push({ a: a, x: x, q: q, d: d, cost: Math.abs(a.i - x.i) + 0.6 * Math.abs(x.i - q.i) + (q.i > x.i ? 3 : 0) + (units.length && !q.unit ? 15 : 0) + (d ? Math.abs(d.i - x.i) : cut(nums[j + 1]) && !nums[j + 1].pct ? 6 : 0) + (cut(nums[a.i + 1]) && !d ? 8 : 0) });
        }));
      }
    });
    // The order inside each column stays, so the best chain is the one in which quantity, rate and amount all go on from row to row.
    hits.sort((m, n) => m.a.i - n.a.i || m.cost - n.cost);
    hits.forEach((h, i) => { h.sum = h.own = 100 - Math.min(60, h.cost); h.last = null; for (let k = 0; k < i; k++) { const p = hits[k]; if (p.a.i < h.a.i && p.x.i < h.x.i && p.q.i < h.q.i && p.sum + h.own > h.sum && ![p.a, p.x, p.q, p.d].some(n => n && [h.a, h.x, h.q, h.d].includes(n))) { h.sum = p.sum + h.own; h.last = p; } } });
    const rows = []; for (let h = hits.reduce((m, x) => (!m || x.sum > m.sum ? x : m), null); h; h = h.last) rows.unshift(h);
    // A row that Google wrote outside this order is added when its own figures are still free. The rates then give the order of the rows.
    const free = h => !rows.some(p => [p.a, p.x, p.q, p.d].some(n => n && [h.a, h.x, h.q, h.d].includes(n))); hits.sort((m, n) => m.cost - n.cost).forEach(h => { if (h.q.unit && free(h)) rows.push(h); });
    rows.sort((m, n) => m.x.i - n.x.i);
    const names = namesOf(zone, rows.length), hsn = nums2(zone);
    return rows.map((h, i) => ({ no: names.first + i, name: names.list[i] || '', hsn: hsn.length === rows.length ? hsn[i] : '', qty: h.q.v, unit: h.q.unit, rate: h.x.v, disc: h.d ? h.d.v : 0, amount: h.a.v, gst: r.kind === 'No GST' ? 0 : r.rate || '', at: h }));
  }
  const CHARGE = /\b(freight|packing|forwarding|loading|unloading|transport(?:ation)?|cartage|insurance|handling|courier|delivery)\b[a-z &]*/i;
  /** The items do not make the value of the invoice. Freight or packing below them may close the gap, and a row that is none may have come in. Only what fits exactly counts. */
  function mended(items, pages, r) {
    if (r.amount.v === '' || !items.length) return null;
    const taken = new Set(items.map(x => x.at.a)), extra = [];
    pages.forEach(p => p.lines.forEach((l, i) => { const m = CHARGE.exec(l); if (!m || /@|\bterms?\b|\bnote\b/i.test(l)) return; const n = numbers(p.lines.slice(i, i + 4)).find(y => y.money && y.v > 0); if (n && !extra.some(e => e.v === n.v)) extra.push({ name: m[0].replace(/\s[cis]?-?gst\b.*/i, '').trim(), v: n.v }); }));
    const some = (l, most) => l.reduce((all, x) => all.concat(all.filter(s => s.length < most).map(s => s.concat(x))), [[]]), sum = l => l.reduce((n, x) => n + x, 0), all = sum(items.map(x => x.amount));
    let hit = null; some(extra.slice(0, 5), 3).forEach(c => some(items.length > 40 ? [] : items, 2).forEach(d => { if (!c.length && !d.length || d.length >= items.length) return; if (near(all - sum(d.map(x => x.amount)) + sum(c.map(x => x.v)), r.amount.v, 0.005 * items.length + 0.005) && (!hit || c.length + 2 * d.length < hit.size)) hit = { charges: c, drop: d, size: c.length + 2 * d.length }; }));
    if (!hit) return null;
    const left = items.filter(x => !hit.drop.includes(x)); if (hit.drop.length) {
      // The names and the HSN numbers were counted with the wrong row, so they are read again for the rows that stay.
      const lines = pages.length === 1 ? pages[0].lines : [], zone = lines.slice(Math.max(0, lines.findIndex(l => HEAD.test(l)))), names = namesOf(zone, left.length), hsn = nums2(zone);
      left.forEach((x, i) => { x.no = i + 1; x.name = names.list[i] || ''; x.hsn = hsn.length === left.length ? hsn[i] : ''; });
    }
    hit.charges.forEach(c => left.forEach(x => { const at = x.name.indexOf(c.name); if (at > 0) x.name = x.name.slice(0, at).trim(); }));
    return { whole: true, items: left.concat(hit.charges.map(c => ({ no: left.length + 1, name: c.name, hsn: '', qty: 1, unit: 'NOS', rate: c.v, disc: 0, amount: c.v, gst: left[0].gst, charge: true, at: { cost: 0 } }))) };
  }
  /** The HSN or SAC numbers of the table in their order. */
  function nums2(zone) {
    const end = zone.findIndex(l => /^(?:grand total|amount chargeable|taxable value|rupees\b|sub\s?-?\s?total)/i.test(l)), l = [];
    zone.slice(0, end < 0 ? zone.length : end).forEach(t => { for (const m of t.matchAll(/(?<![\w\/.,-])([1-9]\d{7}|[1-9]\d{5}|[1-9]\d{3})(?![\w\/]|[.,]\d|-\d)/g)) if (m[1].length === 8 || /^\s*(?:\d{1,2}(?:\.\d+)?\s*%?.*)?$/.test(t.slice(m.index + m[1].length))) l.push(m[1]); });
    const long = l.filter(x => x.length === 8); return long.length && l.length > long.length ? l.filter(x => x.length === 8 || /^[1-9]\d{3}$/.test(x) && long.some(y => y.slice(0, 2) === x.slice(0, 2))) : l;
  }
  /** The names of the items by their serial numbers: { first, list }. A name that cannot be told apart from the next one stays empty. */
  function namesOf(zone, count) {
    const end = zone.findIndex((l, i) => i > 0 && FOOT.test(l)), rows = zone.slice(0, end < 0 ? zone.length : end), text = []; let over = false;
    rows.forEach(l => {
      if (over || PAGE.test(l) && l.trim().length < 20) return; const stop = /\bterms\s*(?:&|and)\s*conditions?\b/i.exec(l); if (stop) { over = true; l = l.slice(0, stop.index); }
      if (/[a-z0-9]{15}/i.test(l.replace(/\s/g, '')) && C.gstinOk((/[a-z0-9]{15}/i.exec(l) || [''])[0].toUpperCase())) return;
      if (/\b(?:state code|registered|reg\.?\s?type|gst\.? no|pan no|sc-gst|place of supply)\b/i.test(l)) return;
      let t = l.replace(/(?<![\w\/.,*-])[1-9]\d{7}(?!\w)/g, ' \u0001 ').replace(/(?<![\w\/.,*-])\d[\d,]*\.\d{2,3}(?:\s*%|\s+(?:[a-z]{2,6})\b(?=\s|$))?(?!\w)/gi, (m, at, whole) => { const u = /[a-z]+$/i.exec(m); return u && !UNIT[u[0].toLowerCase()] ? ' \u0001 ' + u[0] : ' \u0001 '; }).replace(/(?<![\w\/.,*-])\d+(?:\.\d+)?\s*%/g, ' \u0001 ');
      if (/\u0001/.test(t) || t.trim().split(/\s+/).every(w => /^\d+$/.test(w) || UNIT[w.toLowerCase()])) t = t.replace(/(^|\s)\d+\s+([a-z]{2,6})(?=\s|$)/gi, (m, b, u) => (UNIT[u.toLowerCase()] ? ' ' : m)).replace(/(\u0001\s*)([a-z]{2,6})(?=\s|$)/gi, (m, b, u) => (UNIT[u.toLowerCase()] ? b : m));
      if (!t.replace(HEADING, '').split(/[\s\u0001]+/).some(w => w && !UNIT[w.toLowerCase()])) return;
      if (/\u0001/.test(t)) t = t.replace(/(\s|^)[1-9]\d{3}(?=\s*\u0001)/g, ' ').replace(/\u0001/g, ' ');
      t = t.replace(/\s+/g, ' ').trim(); if (t) text.push(t);
    });
    const body = '\n' + text.join('\n') + '\n', starts = n => new RegExp('\\n' + n + '[.)]?(?=\\s)', 'g'), find = (n, from) => { const re = starts(n); re.lastIndex = from; const m = re.exec(body); return m ? m.index : -1; };
    let first = 0; const heads = [...body.matchAll(/\n(\d{1,3})[.)]?(?=\s)/g)].map(m => +m[1]); for (const n of heads) if (heads.includes(n + 1) || heads.length === 1 || count === 1) { first = n; break; }
    if (!first) return { first: 1, list: [] };
    const list = [], marks = []; let from = 0;
    for (let n = first; n < first + count; n++) {
      const p = find(n, from), q = find(n + 1, from); let at = p >= 0 && (q < 0 || p < q) ? p : -1, size = String(n).length + 1;
      if (at < 0) { const part = body.slice(from, q < 0 ? body.length : q), m = new RegExp('\\s' + n + '[.)]?\\s+(?=[A-Z("])').exec(part.slice(1)); if (m) at = from + 1 + m.index; }
      marks.push(at < 0 ? null : { at: at, from: at + size }); if (at >= 0) from = at + size;
    }
    // One more number than rows: a row was not read, so the names would stand beside the wrong figures.
    if (find(first + count, from) >= 0) return { first: first, list: [] };
    marks.forEach((m, i) => {
      if (!m) { list.push(''); return; }
      const next = marks.slice(i + 1).find(Boolean), raw = body.slice(m.from, next ? next.at : body.length), prev = marks[i - 1];
      // Several numbers in a row and then several names: nobody can say which name belongs to which number.
      const clear = marks[i + 1] !== null && !(prev && !body.slice(prev.from, m.at).trim() && body[m.from] === '\n');
      list.push(clear ? raw.replace(/^[.)]/, '').split('\n').filter(l => !/^[\s\d|.,-]*$/.test(l)).join(' ').replace(/\s+/g, ' ').trim().slice(0, 200) : '');
    });
    return { first: first, list: list };
  }

  // ---------------------------------------------------------------- The lines of the order on the invoice
  /** Quantity, rate and amount that belong together: a product that comes out exactly on the paper. */
  function products(nums) {
    const out = [];
    nums.forEach((a, k) => {
      if (!a.money && !(a.v >= 100)) return;
      for (let j = k - 1; j >= Math.max(0, k - 8); j--) for (let i = j - 1; i >= Math.max(0, j - 3); i--) {
        const q = nums[i], r = nums[j]; if (q.pct || r.pct || a.pct || !(q.v > 0) || !(r.v > 0) || !near(q.v * r.v, a.v, 0.06)) continue;
        out.push({ i: i, j: j, k: k, x: q.v, y: r.v, amount: a.v, from: q.line, to: a.line });
      }
    });
    return out;
  }
  const names = s => [...new Set(String(s || '').split(',')[0].toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 || /\d/.test(w)))];
  /**
   * What the invoice says about each line of the order. rows: the lines of Q.billCheck for what can still be billed, each with hsn.
   * { [ref]: { qty, rate, gst, is } }. is: sure (all lines together make the value of the invoice), check, order (the paper has the same value as the order, so the lines come from there), off (not on this bill), '' (not read)
   */
  function fit(r, rows) {
    const out = {}, goods = rows.filter(x => !/^charge-/.test(x.ref)), charges = rows.filter(x => /^charge-/.test(x.ref) && !x.before), value = r.amount.v, left = x => Math.max(0, paise(x.accepted - x.before));
    const found = [], same = (a, b) => near(a, b, 0.005), gap = (y, x) => Math.abs(Math.log(y / (x || 1)));
    products(r.nums).forEach(p => goods.forEach(g => {
      const turned = gap(p.x, g.orderRate) < gap(p.y, g.orderRate) && (p.x === p.amount || p.y % 1 === 0 || !(p.x % 1 === 0)), qty = turned ? p.y : p.x, rate = turned ? p.x : p.y;
      const near0 = r.lines.slice(Math.max(0, p.from - 5), p.to + 3).join(' ').toLowerCase(), own = names(g.name), hits = own.filter(w => near0.includes(w)).length;
      const score = (same(rate, g.orderRate) ? 3 : 0) + (same(qty, left(g)) || same(qty, g.ordered) ? 1 : 0) + (g.hsn && near0.includes(String(g.hsn).slice(0, 4)) ? 1 : 0) + (own.length ? 3 * hits / own.length : 0) - (p.x === 1 && same(p.y, p.amount) ? 1 : 0) - 0.02 * (p.k - p.i);
      if (score >= 2.9) found.push({ p: p, ref: g.ref, qty: qty, rate: rate, amount: p.amount, score: score });
    }));
    const used = new Set(); let sum = 0;
    found.sort((a, b) => b.score - a.score).forEach(f => { if (out[f.ref] || [f.p.i, f.p.j, f.p.k].some(n => used.has(n))) return; [f.p.i, f.p.j, f.p.k].forEach(n => used.add(n)); out[f.ref] = { qty: f.qty, rate: f.rate, is: 'check', at: f.p }; sum = paise(sum + f.amount); });
    // The other charges fill what is missing to the value of the invoice, when the paper shows that amount.
    const shown = v => r.nums.some(n => near(n.v, v, 0.005)), rest = value === '' ? 0 : paise(value - sum), some = Object.keys(out).length;
    if (rest > 0.05 && charges.length) {
      const all = charges.filter(c => shown(c.orderRate)); let take = [];
      if (charges.length === 1 && shown(rest)) take = [[charges[0], rest]]; else if (near(all.reduce((n, c) => n + c.orderRate, 0), rest, 0.05)) take = all.map(c => [c, c.orderRate]);
      if (some) take.forEach(([c, v]) => { out[c.ref] = { qty: 1, rate: v, is: 'check' }; sum = paise(sum + v); });
    }
    const proven = value !== '' && some && near(sum, value, 0.05 * (some + 1));
    if (!some && value !== '') {
      const full = goods.filter(g => left(g) > 0), should = paise(full.reduce((n, g) => n + paise(left(g) * g.orderRate), 0) + charges.reduce((n, c) => n + c.orderRate, 0));
      if (full.length && near(should, value, 0.05)) { full.forEach(g => { out[g.ref] = { qty: left(g), rate: g.orderRate, is: 'order' }; }); charges.forEach(c => { out[c.ref] = { qty: 1, rate: c.orderRate, is: 'order' }; }); }
    }
    // GST of each line: the one rate of the invoice, or that of the order when it gives exactly the GST on the paper.
    const mine = rows.filter(x => out[x.ref]), byOrder = paise(mine.reduce((n, x) => n + out[x.ref].qty * out[x.ref].rate * x.orderGst / 100, 0)), agrees = r.tax.v !== '' && near(byOrder, r.tax.v, 1);
    mine.forEach(x => { const l = out[x.ref], pct = l.at ? r.nums.slice(Math.max(0, l.at.i - 2), l.at.k + 1).find(n => n.pct && RATES.includes(n.v)) : null; l.gst = r.kind === 'No GST' ? 0 : r.rate || (agrees ? x.orderGst : pct ? pct.v : ''); if (proven && l.gst !== '' && (r.rate || agrees || r.kind === 'No GST')) l.is = r.amount.is === 'sure' ? 'sure' : 'check'; delete l.at; });
    rows.forEach(x => { if (!out[x.ref]) out[x.ref] = { qty: '', rate: '', gst: '', is: proven || mine.some(m => out[m.ref].is === 'order') ? 'off' : '' }; });
    return out;
  }

  // ---------------------------------------------------------------- The order that the invoice belongs to
  /** { order, how: 'number' (it stands on the paper), 'short', 'only' (the only open order of the vendor) or '', list: the orders to choose from }. open: orders that can have a bill, newest first. */
  function orderOf(r, open, vendorId) {
    const own = vendorId ? open.filter(o => o.vendorId === vendorId) : [], named = open.filter(o => r.orders.full.includes(o.orderId)), short = own.filter(o => r.orders.short.includes(o.orderId.slice(-4)));
    if (named.length === 1) return { order: named[0], how: 'number', list: own };
    if (!r.orders.full.length && short.length === 1) return { order: short[0], how: 'short', list: own };
    if (!r.orders.full.length && own.length === 1) return { order: own[0], how: 'only', list: own };
    return { order: null, how: '', list: own.length ? own : open };
  }

  // ---------------------------------------------------------------- Several papers at once
  const plain = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  /** Puts pages together that belong to one invoice: [[place in the list]]. pages: [{ text, codes }]. A page without a number belongs to the one before it when it is a later page or has no GSTIN of its own. A page of which nothing was read stands alone: nobody can say where it belongs. */
  function group(pages) {
    const out = [], by = {}; let last = null;
    pages.forEach((p, i) => {
      if (!String(p.text || '').trim() && !(p.codes || []).some(fromCode)) { out.push([i]); return; }
      const code = (p.codes || []).map(fromCode).find(Boolean), lines = linesOf(p.text), no = plain(code ? code.billNo : numberOf(lines)), m = PAGE.exec(lines.slice().reverse().find(l => PAGE.test(l)) || '');
      if (no && by[no]) by[no].push(i); else if (!no && last && (m ? +m[1] > 1 : !lines.some(l => gstin((/[0-9A-Z]{15}/i.exec(l.replace(/\s/g, '')) || [''])[0])))) last.push(i); else { last = [i]; out.push(last); if (no) by[no] = last; }
    });
    return out;
  }
  /** Phone and e-mail of the vendor, from the head of the paper. own: texts of our own letterhead, which are left out. */
  function contact(r, own) {
    const mine = plain(own), first = (re, clean) => { for (const l of r.lines.slice(0, 60)) for (const m of l.matchAll(re)) { const v = clean(m[0]); if (v && !mine.includes(plain(v))) return v; } return ''; };
    return { email: first(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, v => v.toLowerCase()), phone: first(/(?<![\d\w])(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, v => v.replace(/\D/g, '').slice(-10)) };
  }
  /** The item of our list that a name on the paper means, or null. Sizes must be the same. A person confirms it. items: [{ itemId, name, spec }] */
  function like(name, items) {
    const words = s => new Set(String(s || '').toLowerCase().replace(/(\d)\s*(mm|cm|m|kg|ton|t|w|v|pcs?|x|inch)\b/g, '$1$2').split(/[^a-z0-9.]+/).map(w => w.replace(/^\.+|\.+$/g, '').replace(/(?<=[a-z]{3})s$/, '')).filter(w => w.length > 1)), a = words(name), size = w => /\d/.test(w); let best = null;
    items.forEach(t => { const b = words(t.name), all = words(t.name + ' ' + (t.spec || '')), hit = [...b].filter(w => a.has(w)), sizes = [...b].filter(size); if (hit.filter(w => !size(w)).length < 2 || sizes.some(w => !a.has(w)) || [...a].filter(w => /^\d+(\.\d+)?(mm|ton|t|kg|w|v|inch)$/.test(w)).some(w => [...all].some(size) && !all.has(w))) return; const score = hit.length / b.size; if (score >= 0.6 && (!best || score > best.score)) best = { item: t, score: score }; });
    return best ? best.item : null;
  }
  const I = { fromCode: fromCode, date: date, gstin: gstin, read: read, fit: fit, orderOf: orderOf, group: group, contact: contact, like: like, same: plain };
  if (typeof module === 'object' && module.exports) module.exports = I;
  root.BALSONS_INVOICE = I;
})(typeof globalThis === 'object' ? globalThis : this);
