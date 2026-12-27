/* BALSONS v2027 sums of the purchase: orders, GST, quotes, bills, advances and due dates. The page and the gateway run this same file, to the paisa. */
(function (root) {
  'use strict';
  const D = root.BALSONS_DICTIONARY || require('./dictionary.js'), C = root.BALSONS_CHECKS || require('./checks.js'), K = root.BALSONS_STOCK || require('./stock.js');
  const paise = K.paise, thousandth = function (n) { return Math.round(n * 1000) / 1000; };
  /** Adds amounts to the paisa. */
  const paiseSum = function () { return paise(Array.prototype.reduce.call(arguments, function (n, x) { return n + x; }, 0)); };
  const SITE_STATE = '21',                                              // Odisha. The goods move to the site, so the place of supply is there (IGST Act, section 10)
    HOME_STATE = '27',                                                  // Maharashtra, the only GST registration of BALSONS. For services and hire the state of the registered buyer counts (section 12)
    QUOTES = 3, PAY_DAYS = 45, WARN_DAYS = 7, SMALL = ['Micro', 'Small'], NO_AGREEMENT_DAYS = 15, AGREEMENT_DAYS = 45, MOST_LINES = 40, MOST_AFTER = 150, MOST_CHARGES = 10;
  const TERMS = 'Write the order number on the bill and on the challan. Only accepted quantities are paid. Damaged or wrong goods go back at your cost.', PLACE = 'BALSONS site store, JTRWF Project';
  const FINAL = ['Received', 'Closed', 'Cancelled'], ON_THE_WAY = ['Sent', 'Part received'], WITH_GOODS = ['Sent', 'Part received', 'Received', 'Closed'], PASSED = ['Passed', 'Part paid', 'Paid'];

  const isService = function (category) { return D.BUY_SERVICES.indexOf(category) !== -1; };

  // ---------------------------------------------------------------- The order
  /** Value and GST of one line or charge. Central and state tax are worked out apart, so that both halves are equal. */
  function lineSum(line, taxKind) {
    const amount = typeof line.rate === 'number' ? paise((line.qty || 0) * (line.times || 1) * line.rate) : 0, gst = Number(line.gst) || 0;
    return { amount: amount, tax: taxKind === 'IGST' ? paise(amount * gst / 100) : taxKind === 'CGST and SGST' ? paise(2 * paise(amount * gst / 200)) : 0 };
  }
  /** An other charge as a line. charge: [text, amount, GST %] */
  function chargeLine(charge) { return { qty: 1, rate: charge[1], gst: charge[2] }; }
  /** { goods, other, value, tax, total, rates: [{ gst, value, tax }] } */
  function orderSum(lines, charges, taxKind) {
    const t = { goods: 0, other: 0, value: 0, tax: 0, total: 0, rates: [] }, by = {};
    const add = function (line, name) {
      const s = lineSum(line, taxKind), g = Number(line.gst) || 0, r = by[g] = by[g] || { gst: g, value: 0, tax: 0 };
      t[name] = paise(t[name] + s.amount); t.tax = paise(t.tax + s.tax); r.value = paise(r.value + s.amount); r.tax = paise(r.tax + s.tax);
    };
    lines.forEach(function (l) { add(l, 'goods'); }); (charges || []).forEach(function (c) { add(chargeLine(c), 'other'); });
    t.value = paise(t.goods + t.other); t.total = paise(t.value + t.tax);
    t.rates = Object.keys(by).map(function (g) { return by[g]; }).sort(function (a, b) { return a.gst - b.gst; });
    return t;
  }
  /** The GST that fits the vendor, by the state in the first two digits of its GSTIN. kind: the kind of the order, because goods are taxed at the site and work and hire at the office. */
  function suggestTax(vendor, kind) {
    const g = String((vendor || {}).gstin || ''), place = !kind || kind === 'Goods' ? SITE_STATE : HOME_STATE;
    return !g ? 'No GST' : g.slice(0, 2) === place ? 'CGST and SGST' : 'IGST';
  }
  /** What the quotes say about one line. offers: [[vendor, rate, date, vendor number]]. above: how much more this rate costs than the lowest one. */
  function offers(line) {
    const list = (Array.isArray(line.offers) ? line.offers : []).filter(function (o) { return typeof o[1] === 'number' && o[1] > 0; }), low = list.reduce(function (m, o) { return m === null || o[1] < m[1] ? o : m; }, null);
    return { count: list.length, low: low, above: low && line.rate > low[1] ? paise((line.rate - low[1]) * line.qty * (line.times || 1)) : 0 };
  }
  /** The rates of a quote as they are kept with an order line. */
  function offersOf(quote) { return ((quote && quote.vendorRates) || []).filter(function (v) { return v && typeof v.rate === 'number' && v.rate > 0; }).map(function (v) { return [v.name, v.rate, v.date || '', v.vendorId || '']; }); }

  const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'], TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function number(n) {
    const two = function (x) { return x < 20 ? ONES[x] : TENS[Math.floor(x / 10)] + (x % 10 ? ' ' + ONES[x % 10] : ''); }, out = [];
    [[1e7, 'Crore'], [1e5, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']].forEach(function (p) { const x = Math.floor(n / p[0]); if (x) { out.push((x > 99 ? number(x) : two(x)) + ' ' + p[1]); n %= p[0]; } });
    if (n) out.push(two(n));
    return out.join(' ');
  }
  /** An amount in words, in lakh and crore. */
  function words(amount) {
    const all = Math.round(amount * 100), r = Math.floor(all / 100), p = all % 100;
    return 'Rupees ' + (r ? number(r) : 'Zero') + (p ? ' and ' + number(p) + ' Paise' : '') + ' Only';
  }

  // ---------------------------------------------------------------- Goods
  const atGate = C.atGate, open = C.stillOpen;                           // the Main Gate page needs these two and nothing else of this file
  /** Received, Part received or Sent, by what Store has accepted. */
  function goodsState(lines) { return lines.every(function (l) { return (l.accepted || 0) >= l.qty; }) ? 'Received' : lines.some(function (l) { return l.accepted > 0; }) ? 'Part received' : 'Sent'; }
  function isLate(order, today) { return ON_THE_WAY.indexOf(order.status) !== -1 && !!order.requiredBy && order.requiredBy < (today || C.todayIndia()); }

  // ---------------------------------------------------------------- Bills
  /** The quantity of a line as a bill counts it. */
  function units(line, qty) { return thousandth(qty * (line.times || 1)); }
  /**
   * Compares a bill with the order, the accepted goods and the bills before it. others: the other bills of the order.
   * A line passes at most what is accepted and not passed before, at no more than the rate and the GST of the order. An other charge passes up to its amount on the order, once something is accepted.
   * Hire is billed in pieces times periods, so that a bill can come every month.
   * { lines: [{ ref, name, unit, ordered, accepted, before, qty, rate, orderRate, gst, amount, tax, passQty, passRate, passAmount, passTax, bad: [words] }], billed, pass: { amount, tax, total }, short }
   */
  function billCheck(order, lines, bill, others) {
    const before = {}, first = lines.some(function (l) { return l.accepted > 0; }), charges = order.charges || [], sum = function () { return { amount: 0, tax: 0, total: 0 }; }, billed = sum(), pass = sum();
    others.forEach(function (b) { if (PASSED.indexOf(b.status) !== -1) (b.passedLines || []).forEach(function (p) { const x = before[p[0]] = before[p[0]] || { qty: 0, amount: 0 }; x.qty = thousandth(x.qty + p[1]); x.amount = paise(x.amount + p[3]); }); });
    const add = function (t, a, x) { t.amount = paise(t.amount + a); t.tax = paise(t.tax + x); t.total = paise(t.amount + t.tax); };
    const out = (bill.lines || []).map(function (b) {
      const ref = b[0], qty = Number(b[1]) || 0, rate = Number(b[2]) || 0, gst = Number(b[3]) || 0, had = before[ref] || { qty: 0, amount: 0 }, bad = [], charge = /^charge-(\d+)$/.exec(ref), c = charge && charges[charge[1]], l = charge ? null : lines.filter(function (x) { return x.lineId === ref; })[0];
      const x = { ref: ref, name: c ? c[0] : l ? l.description : ref, unit: l ? l.unit : '', ordered: l ? units(l, l.qty) : c ? 1 : 0, accepted: l ? units(l, l.accepted || 0) : c && first ? 1 : 0, before: had.qty, qty: qty, rate: rate, orderRate: l ? l.rate : c ? c[1] : 0, gst: gst, orderGst: order.taxKind === 'No GST' ? 0 : l ? l.gst : c ? c[2] : 0, bad: bad };
      const say = lineSum({ qty: qty, rate: rate, gst: gst }, order.taxKind === 'No GST' && gst ? 'IGST' : order.taxKind);
      x.amount = say.amount; x.tax = say.tax;
      if (!l && !c) bad.push('It is not on the order');
      if (l) { x.passQty = Math.max(0, Math.min(qty, thousandth(x.accepted - had.qty))); if (x.passQty < qty) bad.push('Only ' + x.passQty + ' accepted and not billed before'); }
      else x.passQty = c && first ? 1 : 0;
      if (c && !first) bad.push('Nothing of this order is accepted yet');
      x.passRate = Math.min(rate, c ? Math.max(0, paise(c[1] - had.amount)) : x.orderRate);
      if (rate > x.passRate && (l || c)) bad.push(c && had.amount ? 'Only ' + x.passRate + ' is left of this charge' : 'The order says ' + x.orderRate);
      if (gst > x.orderGst || (gst && order.taxKind === 'No GST')) bad.push('The order has ' + (order.taxKind === 'No GST' ? 'no GST' : x.orderGst + ' % GST'));
      const ok = lineSum({ qty: x.passQty, rate: x.passRate, gst: Math.min(gst, x.orderGst) }, order.taxKind);
      x.passAmount = ok.amount; x.passTax = ok.tax;
      add(billed, x.amount, x.tax); add(pass, ok.amount, ok.tax);
      return x;
    });
    /* What the vendor rounded off is paid as well, but only when the whole bill passes. */
    const short = paise(billed.total - pass.total), round = Number(bill.round) || 0;
    billed.total = paise(billed.total + round); if (!short) pass.total = paise(pass.total + round);
    return { lines: out, billed: billed, pass: pass, short: paise(billed.total - pass.total) };
  }
  /** How far the total on a paper may be from the sum of its lines: one rupee of rounding, half a paisa on each rate, one paisa on each line. */
  function roundMost(lines) { return paise(1 + lines.reduce(function (n, l) { return n + 0.01 + 0.005 * (l.qty || 0) * (l.times || 1) * (1 + (Number(l.gst) || 0) / 100); }, 0)); }
  /** The bill was paid before it was entered, and nobody has typed yet how. */
  function paidUnnoted(bill) { return !!bill.paidBefore && payable(bill) > 0; }
  /** What BALSONS still owes: a bill that was paid before it was entered is not a debt. */
  function owed(bill) { return paidUnnoted(bill) ? 0 : payable(bill); }
  /** A paper that gives no right to take back the GST. */
  function noTaxInvoice(bill) { return !!bill.paper && bill.paper !== D.BILL_PAPERS[0]; }
  /** What the bill still needs in money. */
  function payable(bill) { return PASSED.indexOf(bill.status) === -1 ? 0 : Math.max(0, paise((bill.passed || 0) - (bill.advance || 0) - (bill.paid || 0))); }
  const paid = function (p) { return paise((p.amount || 0) + (p.tds || 0)); };
  /** Advances of an order that no bill has used yet. */
  function openAdvance(orderId, payments, bills) {
    const given = payments.reduce(function (n, p) { return p.kind === 'Advance' && p.orderId === orderId && p.status !== 'Cancelled' ? n + paid(p) : n; }, 0), used = bills.reduce(function (n, b) { return b.orderId === orderId && PASSED.indexOf(b.status) !== -1 ? n + (b.advance || 0) : n; }, 0);
    return paise(given - used);
  }
  /** All money that went out for an order: advances, and what was paid on its bills. */
  function moneyOut(orderId, payments) { return paise(payments.reduce(function (n, p) { return p.orderId === orderId && p.status !== 'Cancelled' ? n + paid(p) : n; }, 0)); }
  /** Days from the acceptance to the payment. A micro or small enterprise must be paid in 15 days without a written agreement, and in at most 45 with one. */
  function payDays(vendor, order) {
    const agreed = typeof (order || {}).paymentDays === 'number' ? order.paymentDays : typeof (vendor || {}).payDays === 'number' ? vendor.payDays : PAY_DAYS;
    return SMALL.indexOf((vendor || {}).size) === -1 ? agreed : Math.min(agreed, vendor.agreement ? AGREEMENT_DAYS : NO_AGREEMENT_DAYS);
  }
  function addDays(day, n) { return new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
  /** The day on which the first goods of a bill were accepted. got: [{ day, qty }] in the order of time. before: the quantity of earlier bills. */
  function firstDay(got, before) { let n = 0; for (let i = 0; i < got.length; i++) { n = thousandth(n + got[i].qty); if (n > before) return got[i].day; } return ''; }

  // ---------------------------------------------------------------- Spending. Only approved orders and passed bills count.
  /** The day on which an order counts: the approval, or the bill when the goods were bought before the order was made. */
  function spentOn(order) { return order.after ? order.after.billDate : order.approvedAt ? new Date(Date.parse(order.approvedAt) + 19800000).toISOString().slice(0, 10) : ''; }
  const COUNTED = ['Approved', 'Sent', 'Part received', 'Received', 'Closed'];
  /** What a closed order came to: the accepted goods. For the others the whole order. */
  function orderValue(order, lines) { return order.status !== 'Closed' ? order.total || 0 : orderSum(lines.map(function (l) { return Object.assign({}, l, { qty: l.accepted || 0 }); }), lines.some(function (l) { return l.accepted > 0; }) ? order.charges : [], order.taxKind).total; }
  /** Adds the lines of the orders that count. of(order, line) gives the name that a line is added to. Line values are without GST and other charges, because those belong to the whole order. */
  function byLine(orders, linesOf, of) {
    const m = {};
    orders.filter(function (o) { return COUNTED.indexOf(o.status) !== -1; }).forEach(function (o) { linesOf(o).forEach(function (l) { const k = of(o, l); m[k] = paise((m[k] || 0) + lineSum(o.status === 'Closed' ? Object.assign({}, l, { qty: l.accepted || 0 }) : l, '').amount); }); });
    return m;
  }

  /** The Store list holds notes for ourselves in the specification: "[ACTION: ...]" and a reminder to verify. They are taken out of everything that a vendor or the Gate reads. */
  const OUR_NOTES = /[,;]?\s*(\[ACTION:[^\]]*\]|See ratings\/dimensions in Item Name; verify brand\/duty cycle\.?)/gi;
  function forVendor(text) { return String(text || '').replace(OUR_NOTES, '').replace(/^[\s,;]+|[\s,;]+$/g, ''); }
  /** True when nobody has written yet what exactly is to be bought. */
  function noSpec(item) { return !!item && /\[ACTION:/i.test(String(item.spec || '')); }

  const Q = { SITE_STATE: SITE_STATE, QUOTES: QUOTES, PAY_DAYS: PAY_DAYS, WARN_DAYS: WARN_DAYS, SMALL: SMALL, AGREEMENT_DAYS: AGREEMENT_DAYS, MOST_LINES: MOST_LINES, MOST_AFTER: MOST_AFTER, MOST_CHARGES: MOST_CHARGES, TERMS: TERMS, PLACE: PLACE, FINAL: FINAL, ON_THE_WAY: ON_THE_WAY, WITH_GOODS: WITH_GOODS, PASSED: PASSED, COUNTED: COUNTED,
    isWork: C.isWork, isService: isService, paiseSum: paiseSum, units: units, lineSum: lineSum, chargeLine: chargeLine, orderSum: orderSum, suggestTax: suggestTax, offers: offers, offersOf: offersOf, words: words, atGate: atGate, open: open, goodsState: goodsState, isLate: isLate, billCheck: billCheck, roundMost: roundMost, paidUnnoted: paidUnnoted, owed: owed, noTaxInvoice: noTaxInvoice, spentOn: spentOn, payable: payable, paid: paid, openAdvance: openAdvance, moneyOut: moneyOut, payDays: payDays, addDays: addDays, firstDay: firstDay, orderValue: orderValue, byLine: byLine, forVendor: forVendor, noSpec: noSpec };
  if (typeof module === 'object' && module.exports) module.exports = Q;
  root.BALSONS_PURCHASE = Q;
})(typeof globalThis === 'object' ? globalThis : this);
