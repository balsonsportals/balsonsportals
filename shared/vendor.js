/* BALSONS v2027 what the purchase records say about a bill, a price and a vendor. The page and the gateway run this same file, so that a finding on the screen is the one that the server asks about.
 * book: { vendors, orders, lines, bills, pays, ours } with the records that are not cancelled. ours: the GST numbers of BALSONS. Nothing here changes a record. */
(function (root) {
  'use strict';
  const D = root.BALSONS_DICTIONARY || require('./dictionary.js'), C = root.BALSONS_CHECKS || require('./checks.js'), Q = root.BALSONS_PURCHASE || require('./purchase.js');
  const DAY = 86400000, DAYS_BACK = 365,                                // older prices are not compared
    WARN = 10, HIGH = 25,                                               // per cent above the usual rate: look at it, or Admin decides
    NEAR_DAYS = 30, ENOUGH = 3,                                         // fewer deliveries or bills give no score
    MOST_REVIEW = 30;
  const CRITICAL = 'critical', CHECK = 'check';
  const words = function (v) { return String(v || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim(); }, tight = function (v) { return words(v).replace(/ /g, ''); };
  const daysBetween = function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / DAY); }, money = function (n) { return 'Rs ' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], dmy = function (d) { return d ? d.slice(8, 10) + ' ' + MONTHS[Number(d.slice(5, 7)) - 1] + ' ' + d.slice(0, 4) : ''; };
  const percent = function (n) { return Math.round(n * 10) / 10; }, sum = function (l, f) { return Q.paiseSum.apply(null, l.map(f)); };
  const open = function (b) { return b.status === 'To check' || b.status === 'On hold'; }, passed = function (b) { return Q.PASSED.indexOf(b.status) !== -1; };

  /** The records by their numbers, worked out once for each book. */
  function look(book) {
    if (book._look) return book._look;
    const by = function (list, key) { const m = {}; list.forEach(function (x) { if (x[key]) m[x[key]] = x; }); return m; }, group = function (list, key) { const m = {}; list.forEach(function (x) { (m[x[key]] = m[x[key]] || []).push(x); }); return m; };
    const x = { vendor: by(book.vendors, 'vendorId'), order: by(book.orders, 'orderId'), lines: group(book.lines, 'orderId'), bills: group(book.bills, 'orderId'), of: group(book.bills, 'vendorId'), bought: {} };
    book.orders.forEach(function (o) {
      if (Q.COUNTED.indexOf(o.status) === -1 || o.kind === 'Repair or testing') return;
      const day = Q.spentOn(o);
      (x.lines[o.orderId] || []).forEach(function (l) {
        const qty = o.status === 'Closed' ? l.accepted || 0 : l.qty; if (!(l.rate > 0) || !(qty > 0)) return;
        const k = keyOf(l, o); (x.bought[k] = x.bought[k] || []).push({ key: k, itemId: l.itemId || '', name: l.description, unit: l.unit, hire: o.kind === 'Hire' ? o.hireUnit : '', vendorId: o.vendorId, orderId: o.orderId, day: day, rate: l.rate, gst: l.gst, qty: Q.units(l, qty), after: !!o.after });
      });
    });
    Object.keys(x.bought).forEach(function (k) { x.bought[k].sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : a.orderId < b.orderId ? -1 : 1; }); });
    /* One book serves many questions, but it must not be sent or saved with this index. */
    Object.defineProperty(book, '_look', { value: x, enumerable: false });
    return x;
  }
  /** What is compared with what: the same item, unit and hire period. Goods without an item code are the same when their words are. */
  function keyOf(line, order) { return [order && order.kind === 'Hire' ? 'hire ' + order.hireUnit : '', line.itemId || 'words ' + tight(line.description || line.name), String(line.unit || '').toUpperCase()].join('|'); }
  function median(list) { const l = list.slice().sort(function (a, b) { return a - b; }), m = l.length >> 1; return l.length % 2 ? l[m] : Q.paiseSum((l[m - 1] + l[m]) / 2); }

  // ---------------------------------------------------------------- Prices
  /**
   * What was paid for the same thing before. day: up to which day. not: an order that is left out, because it is the one that is looked at.
   * { list, count, usual: the middle rate of a year, last, low, vendors } or null when it was never bought.
   */
  function history(book, key, day, not) {
    const list = (look(book).bought[key] || []).filter(function (p) { return p.orderId !== not && (!day || (p.day <= day && daysBetween(p.day, day) <= DAYS_BACK)); });
    if (!list.length) return null;
    const vendors = {}; list.forEach(function (p) { vendors[p.vendorId] = true; });
    return { list: list, count: list.length, usual: median(list.map(function (p) { return p.rate; })), last: list[list.length - 1], low: list.reduce(function (m, p) { return p.rate < m.rate ? p : m; }), vendors: Object.keys(vendors).length };
  }
  /** One rate beside the earlier ones: { usual, last, low, above: per cent, level } or null. */
  function price(book, line, order, day, not) {
    const h = history(book, keyOf(line, order), day || C.todayIndia(), not); if (!h || !(line.rate > 0)) return null;
    const above = percent((line.rate - h.usual) / h.usual * 100);
    return { usual: h.usual, last: h.last, low: h.low, count: h.count, above: above, level: above > HIGH ? CRITICAL : above > WARN ? CHECK : '' };
  }
  /** Everything that was bought more than once or from more than one vendor, with the newest rate of each vendor: [{ key, itemId, name, unit, hire, list, vendors: [{ vendorId, last, rates }], low, high, change }] */
  function materials(book, fits) {
    const all = look(book).bought;
    return Object.keys(all).map(function (k) {
      const list = fits ? all[k].filter(fits) : all[k]; if (!list.length) return null;
      const v = {}; list.forEach(function (p) { const x = v[p.vendorId] = v[p.vendorId] || { vendorId: p.vendorId, qty: 0, value: 0, times: 0 }; x.last = p; x.times++; x.qty = Math.round((x.qty + p.qty) * 1000) / 1000; x.value = Q.paiseSum(x.value, p.qty * p.rate); });
      const vendors = Object.keys(v).map(function (i) { return v[i]; }).sort(function (a, b) { return a.last.rate - b.last.rate; }), first = list[0], last = list[list.length - 1];
      return { key: k, itemId: last.itemId, name: last.name, unit: last.unit, hire: last.hire, list: list, vendors: vendors, low: vendors[0], high: vendors[vendors.length - 1], first: first, last: last, change: list.length > 1 ? percent((last.rate - first.rate) / first.rate * 100) : null };
    }).filter(Boolean).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
  }
  /** What the purchases of a time cost more than the lowest rate of the year before them. [{ p, low, saved }], the largest first. */
  function savings(book, fits) {
    const all = look(book).bought, out = [];
    Object.keys(all).forEach(function (k) {
      all[k].forEach(function (p) {
        if (fits && !fits(p)) return; const h = history(book, k, p.day, p.orderId); if (!h || h.low.rate >= p.rate) return;
        out.push({ p: p, low: h.low, saved: Q.paiseSum((p.rate - h.low.rate) * p.qty) });
      });
    });
    return out.sort(function (a, b) { return b.saved - a.saved; });
  }

  // ---------------------------------------------------------------- Findings of one bill
  const LOOKS = { O: '0', Q: '0', D: '0', I: '1', L: '1', S: '5', B: '8', Z: '2', G: '6' };
  /** Two bill numbers that a person can take for each other: letters read as figures, or the same figures with another beginning. */
  function near(a, b) {
    const plain = function (v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }, x = plain(a), y = plain(b), as = function (v) { return v.replace(/[OQDILSBZG]/g, function (c) { return LOOKS[c]; }); };
    if (!x || !y || x === y) return !!x && x === y; if (as(x) === as(y)) return true;
    const tail = function (v) { return (/(\d+)\D*$/.exec(String(v)) || ['', ''])[1].replace(/^0+/, ''); }, bare = function (v) { return /^\d+$/.test(v); };
    return (bare(x) || bare(y)) && tail(a).length > 1 && tail(a) === tail(b);
  }
  /** What a scan has read and nobody types: only these three, and only in their right form. */
  function facts(v) {
    const o = v && typeof v === 'object' ? v : {}, out = {}, irn = String(o.irn || '').toLowerCase(), g = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
    if (/^[0-9a-f]{64}$/.test(irn)) out.irn = irn;
    ['buyer', 'seller'].forEach(function (k) { const x = String(o[k] || '').toUpperCase(); if (g.test(x)) out[k] = x; });
    return Object.keys(out).length ? out : '';
  }
  /**
   * Everything about a bill that a person must decide, the critical points first: [{ key, code, level, title, text }]
   * key stays the same as long as the facts do. When a figure changes, an earlier decision does not count any more.
   */
  function findings(book, bill) {
    const x = look(book), o = x.order[bill.orderId], v = x.vendor[bill.vendorId || (o || {}).vendorId] || {}, out = [], f = bill.facts || {}, ours = book.ours || [], total = bill.total || 0, id = bill.vendorId || (o || {}).vendorId;
    const add = function (level, code, detail, title, text) { out.push({ key: code + (detail === '' ? '' : ':' + detail), code: code, level: level, title: title, text: text }); };
    book.bills.forEach(function (b) {
      if (b === bill || b.recordId === bill.recordId || !b.billDate || !bill.billDate) return;
      const like = near(b.billNo, bill.billNo), equal = Math.abs((b.total || 0) - total) < 0.01, year = C.financialYear(b.billDate) === C.financialYear(bill.billDate), apart = Math.abs(daysBetween(b.billDate, bill.billDate)), name = 'bill ' + b.billNo + (b.billId ? ' (' + b.billId + ')' : '') + ' of ' + dmy(b.billDate);
      if (b.vendorId !== id) { if (like && equal && apart === 0) add(CRITICAL, 'twin', b.recordId, 'Perhaps the same bill twice', 'Another vendor, ' + ((x.vendor[b.vendorId] || {}).name || b.vendorId) + ', has ' + name + ' with the same total.'); return; }
      if ((like && equal && year) || (equal && apart === 0)) add(CRITICAL, 'twin', b.recordId, 'Perhaps the same bill twice', 'This vendor has ' + name + ' with the same total, ' + money(total) + '.');
      else if (like && year) add(CHECK, 'number', b.recordId, 'Bill number like another one', 'It is almost the number of ' + name + ', over ' + money(b.total) + '.');
      else if (equal && apart <= NEAR_DAYS) add(CHECK, 'amount', b.recordId, 'Same amount as another bill', 'This vendor has ' + name + ' over the same ' + money(total) + '.');
    });
    if (f.buyer && ours.length && ours.indexOf(f.buyer) === -1) add(CRITICAL, 'buyer', f.buyer, 'Made out to another GST number', 'The paper names ' + f.buyer + ' as the buyer. BALSONS has ' + ours[0] + '.');
    if (f.seller && v.gstin && f.seller !== v.gstin) add(CRITICAL, 'seller', f.seller, 'GSTIN of another vendor', 'The paper carries ' + f.seller + ', but ' + v.name + ' has ' + v.gstin + '.');
    if (bill.tax > 0 && v.vendorId && !v.gstin) add(CRITICAL, 'nogstin', '', 'GST without a GSTIN', v.name + ' has no GSTIN in the vendor list, but the bill charges ' + money(bill.tax) + ' GST.');
    if (v.status === 'Blocked') add(CRITICAL, 'blocked', '', 'The vendor is blocked', v.name + ' was blocked by a person.');
    if (o) {
      const lines = x.lines[o.orderId] || [], others = (x.bills[o.orderId] || []).filter(function (b) { return b.recordId !== bill.recordId; }), c = Q.billCheck(o, lines, bill, others), wrong = c.lines.filter(function (l) { return l.bad.length; });
      if (!o.after && wrong.length) add(CHECK, 'over', String(c.pass.total), 'More than order and goods allow', wrong.slice(0, 3).map(function (l) { return String(l.name).split(',')[0] + ': ' + l.bad.join(', '); }).join('. ') + (wrong.length > 3 ? '. And ' + (wrong.length - 3) + ' more' : '') + '. Only ' + money(c.pass.total) + ' can be passed.');
      if (o.after) lines.forEach(function (l) {
        const p = price(book, l, o, bill.billDate, o.orderId), short = String(l.description).split(',')[0]; if (!p) return;
        if (p.level) add(p.level, 'price', l.lineId + '-' + l.rate, 'Price is higher than before', short + ': ' + money(l.rate) + ', that is ' + p.above + ' % above the usual ' + money(p.usual) + '.');
        if (typeof l.gst === 'number' && typeof p.last.gst === 'number' && l.gst !== p.last.gst && bill.tax > 0) add(CHECK, 'rate', l.lineId + '-' + l.gst, 'GST rate is different', short + ': ' + l.gst + ' % on this bill, ' + p.last.gst + ' % on ' + p.last.orderId + '.');
      });
      if (!o.after && bill.billDate && bill.billDate < o.date) add(CHECK, 'early', bill.billDate, 'Bill is older than the order', 'The bill is of ' + dmy(bill.billDate) + ', the order of ' + dmy(o.date) + '.');
    }
    if (Q.noTaxInvoice(bill) && (bill.tax > 0 || bill.paper !== 'Bill without GST')) add(CHECK, 'paper', bill.paper, 'Tax invoice missing', 'The paper is a ' + bill.paper.toLowerCase() + '. GST can normally be claimed only with a tax invoice.');
    if (!bill.file) add(CHECK, 'file', '', 'No picture of the bill', 'Keep a photo or PDF with the bill, so that the original can always be seen.');
    const rank = function (z) { return z.level === CRITICAL ? 0 : 1; };
    return out.map(function (z, i) { return [z, i]; }).sort(function (a, b) { return rank(a[0]) - rank(b[0]) || a[1] - b[1]; }).map(function (z) { return z[0]; });
  }
  /** The decision about a finding, when there is one: { key, reason, by, seat, at } */
  function decided(bill, finding) { const r = (Array.isArray(bill.review) ? bill.review : []).filter(function (y) { return y[0] === finding.key; }).pop(); return r ? { key: r[0], title: r[1], reason: r[2], by: r[3], seat: r[4], at: r[5] } : null; }
  /** The findings of an open bill that nobody has decided yet. A bill that was passed before is not asked about again. */
  function undecided(book, bill) { return open(bill) ? findings(book, bill).filter(function (f) { return !decided(bill, f); }) : []; }

  // ---------------------------------------------------------------- What the portal has learned about a vendor
  /** A bill number as a pattern: AB/26-27/0012 is AA/99-99/9999. */
  function pattern(no) { return String(no || '').toUpperCase().replace(/[A-Z]/g, 'A').replace(/[0-9]/g, '9'); }
  const most = function (list) { const m = {}; let best = ''; list.filter(Boolean).forEach(function (v) { m[v] = (m[v] || 0) + 1; if (!best || m[v] > m[best]) best = v; }); return best ? { v: best, n: m[best], of: list.filter(Boolean).length } : null; };
  /** How the bills of this vendor usually look: { bills, pattern, paper, tax } or null. */
  function habits(book, vendorId) {
    const x = look(book), l = (x.of[vendorId] || []).filter(function (b) { return b.billNo; }); if (!l.length) return null;
    return { bills: l.length, pattern: most(l.map(function (b) { return pattern(b.billNo).replace(/9+$/, '9'); })), sample: l[l.length - 1].billNo, paper: most(l.map(function (b) { return b.paper; })), tax: most(l.map(function (b) { return (x.order[b.orderId] || {}).taxKind; })) };
  }
  /** What is unusual about a paper that is being read. v: { vendorId, billNo, taxKind }. [words] */
  function unusual(book, v) {
    const h = v.vendorId ? habits(book, v.vendorId) : null, out = []; if (!h || h.bills < ENOUGH) return out;
    if (v.billNo && h.pattern.n === h.pattern.of && pattern(v.billNo).replace(/9+$/, '9') !== h.pattern.v) out.push('The earlier bills of this vendor had numbers like ' + h.sample + '. Compare the bill number with the paper.');
    if (v.taxKind && h.tax && h.tax.n === h.tax.of && h.tax.v !== v.taxKind) out.push('The earlier bills of this vendor had ' + h.tax.v + ', this one has ' + v.taxKind + '.');
    return out;
  }
  /** The approved rule for these words of this vendor. kind: Item, Vendor or Bill. */
  function rule(rules, kind, vendorId, text) { const w = tight(text); return rules.filter(function (r) { return r.status === 'Approved' && r.kind === kind && (kind === 'Vendor' || r.vendorId === vendorId) && (kind === 'Bill' || (!!w && tight(r.words) === w)); })[0] || null; }

  // ---------------------------------------------------------------- One vendor
  const AGES = [['notdue', 'Not due yet', -1e9, 0], ['d30', '1 to 30 days late', 1, 30], ['d60', '31 to 60 days late', 31, 60], ['d90', '61 to 90 days late', 61, 90], ['old', 'More than 90 days late', 91, 1e9]];
  /** What BALSONS owes, by how late it is: { total, late, parts: { notdue: 0, ... }, rows: [{ bill, left, late }] } */
  function ageing(book, day, fits) {
    const today = day || C.todayIndia(), out = { total: 0, late: 0, parts: {}, rows: [] }; AGES.forEach(function (a) { out.parts[a[0]] = 0; });
    book.bills.forEach(function (b) {
      const left = Q.owed(b); if (!(left > 0) || (fits && !fits(b))) return; const late = b.dueDate ? daysBetween(b.dueDate, today) : 0, a = AGES.filter(function (y) { return late >= y[2] && late <= y[3]; })[0];
      out.parts[a[0]] = Q.paiseSum(out.parts[a[0]], left); out.total = Q.paiseSum(out.total, left); if (late > 0) out.late = Q.paiseSum(out.late, left); out.rows.push({ bill: b, left: left, late: late, part: a[0] });
    });
    out.rows.sort(function (a, b) { return b.late - a.late; }); return out;
  }
  /**
   * How a vendor works, from 0 to 100. got: { done, late, came, refused } from the deliveries.
   * Delivery counts 40, quality 30 and right bills 30. A part with fewer than three cases does not count, and without any part there is no score.
   */
  function score(book, vendorId, got) {
    const x = look(book), bills = (x.of[vendorId] || []).filter(function (b) { const o = x.order[b.orderId]; return o && !(o.after && open(b)); }), wrong = bills.filter(function (b) { return badly(book, b); }).length;
    const parts = [['time', 'On time', 40, got && got.done >= ENOUGH ? (got.done - got.late) / got.done : null, got && got.done ? (got.done - got.late) + ' of ' + got.done + ' orders' : 'No finished order'], ['good', 'Quality', 30, got && got.came > 0 && got.done >= ENOUGH ? (got.came - got.refused) / got.came : null, got && got.came ? Math.round((got.came - got.refused) * 1000) / 1000 + ' of ' + got.came + ' pieces accepted' : 'Nothing came yet'], ['bills', 'Right bills', 30, bills.length >= ENOUGH ? (bills.length - wrong) / bills.length : null, bills.length ? (bills.length - wrong) + ' of ' + bills.length + ' bills' : 'No bill yet']].map(function (p) { return { id: p[0], name: p[1], weight: p[2], share: p[3] === null ? null : Math.round(p[3] * 100), text: p[4] }; });
    const known = parts.filter(function (p) { return p.share !== null; }), weight = known.reduce(function (n, p) { return n + p.weight; }, 0);
    return { value: weight ? Math.round(known.reduce(function (n, p) { return n + p.share * p.weight; }, 0) / weight) : null, parts: parts, bills: bills.length, wrong: wrong };
  }
  /** A bill that did not fit when it came: something was cut, or it still does not fit. */
  function badly(book, b) {
    const x = look(book), o = x.order[b.orderId]; if (!o || b.status === 'Cancelled') return false;
    if (passed(b)) return Q.paiseSum(b.total || 0, -(b.passed || 0)) > 1;
    return !o.after && Q.billCheck(o, x.lines[o.orderId] || [], b, (x.bills[o.orderId] || []).filter(function (y) { return y.recordId !== b.recordId; })).lines.some(function (l) { return l.bad.length; });
  }
  const LEVELS = ['Low', 'Medium', 'High'];
  /** Points that need attention, the worst first: { level, points: [{ level: 2 high, 1 medium, 0 to do, text, act }] }. files: the categories of the papers in the vault. */
  function risk(book, v, got, files, day) {
    const x = look(book), today = day || C.todayIndia(), l = [], mine = x.of[v.vendorId] || [], add = function (level, text, act) { l.push({ level: level, text: text, act: act }); }, n = C.many;
    const critical = mine.filter(function (b) { return undecided(book, b).some(function (f) { return f.level === CRITICAL; }); }), check = mine.filter(function (b) { return undecided(book, b).length && critical.indexOf(b) === -1; });
    if (critical.length) add(2, n(critical.length, 'bill') + ' with a critical finding', 'Admin decides about ' + (critical.length === 1 ? 'bill ' + critical[0].billNo : 'each of them') + ' before it is paid.');
    if (check.length) add(1, n(check.length, 'bill') + ' to check', 'Decide about the findings, then pass the bill.');
    if (v.status === 'Blocked') add(2, 'The vendor is blocked', 'Give no new order.');
    const age = ageing(book, today, function (b) { return b.vendorId === v.vendorId; }), small = Q.SMALL.indexOf(v.size) !== -1;
    if (age.late > 0) add(small ? 2 : 1, money(age.late) + ' is overdue', small ? 'Pay first. A micro or small enterprise can ask for interest on late payments.' : 'Pay it, or agree on a new day.');
    const paper = mine.filter(function (b) { return Q.noTaxInvoice(b) && b.tax > 0; }); if (paper.length) add(1, n(paper.length, 'tax invoice', 'tax invoices') + ' missing, with ' + money(sum(paper, function (b) { return b.tax || 0; })) + ' GST', 'Ask the vendor for the tax invoice.');
    const pic = mine.filter(function (b) { return !b.file; }); if (pic.length) add(0, n(pic.length, 'bill') + ' without a picture', 'Add the photo or PDF.');
    if (got && got.done >= ENOUGH && (got.done - got.late) / got.done < 0.7) add(1, 'Only ' + Math.round((got.done - got.late) / got.done * 100) + ' % of the orders came on time', 'Ask for a firm day, or ask other vendors too.');
    if (got && got.came > 0 && got.done >= ENOUGH && got.refused / got.came > 0.05) add(1, Math.round(got.refused / got.came * 100) + ' % of the pieces were refused', 'Tell the vendor what was wrong before the next order.');
    if (!v.gstin) add(0, 'No GSTIN in the list', 'Ask for the GST certificate. Without a GSTIN no GST may be charged.');
    if (small && !v.udyam) add(0, 'Udyam number missing', 'Ask for it, because the payment days depend on it.');
    if (v.gstin && files && files.indexOf('GST certificate') === -1) add(0, 'GST certificate is not in the files', 'Add it under Files.');
    if (!v.phone && !v.email) add(0, 'No mobile and no e-mail', 'Add one, so that orders and reminders can be sent.');
    const year = Q.addDays(today, -DAYS_BACK), all = {}; let whole = 0; Object.keys(x.bought).forEach(function (k) { x.bought[k].forEach(function (p) { if (p.day < year) return; const w = p.qty * p.rate; all[p.vendorId] = (all[p.vendorId] || 0) + w; whole += w; }); });
    if (Object.keys(all).length >= ENOUGH && (all[v.vendorId] || 0) / whole > 0.5) add(1, Math.round(all[v.vendorId] / whole * 100) + ' % of all purchases of a year come from this vendor', 'Ask a second vendor for the important items.');
    l.sort(function (a, b) { return b.level - a.level; });
    return { level: LEVELS[l.length ? l[0].level : 0], points: l };
  }
  /** Bills with critical findings that wait for Admin: [{ bill, findings }] */
  function forAdmin(book) { return book.bills.filter(open).map(function (b) { return { bill: b, findings: undecided(book, b).filter(function (f) { return f.level === CRITICAL; }) }; }).filter(function (z) { const o = look(book).order[z.bill.orderId]; return z.findings.length && !(o && o.after && Q.COUNTED.indexOf(o.status) === -1); }); }

  const V = { WARN: WARN, HIGH: HIGH, ENOUGH: ENOUGH, MOST_REVIEW: MOST_REVIEW, CRITICAL: CRITICAL, CHECK: CHECK, AGES: AGES, look: look, keyOf: keyOf, tight: tight, history: history, price: price, materials: materials, savings: savings, near: near, facts: facts, findings: findings, decided: decided, undecided: undecided, pattern: pattern, habits: habits, unusual: unusual, rule: rule, ageing: ageing, score: score, badly: badly, risk: risk, forAdmin: forAdmin, daysBetween: daysBetween };
  if (typeof module === 'object' && module.exports) module.exports = V;
  root.BALSONS_VENDOR = V;
})(typeof globalThis === 'object' ? globalThis : this);
