/* BALSONS v2027 purchase orders on the page: how far an order has come, and its papers. Used by the Purchase, Admin and Store portals.
 * The records come in as arguments, because each portal keeps its own view of them. */
(function (root) {
  'use strict';
  const B = root.BALSONS, P = B.docs, W = B.work, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK, Q = root.BALSONS_PURCHASE, esc = B.paper.esc;
  const money = n => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), figure = n => Number(n).toLocaleString('en-IN'), got = l => l.accepted || 0;
  const late = d => Math.round((Date.parse(C.todayIndia()) - Date.parse(d)) / 86400000), india = t => t ? new Date(Date.parse(t) + 19800000).toISOString().slice(0, 10) : '';
  const isWork = C.isWork, UNSENT = ['Draft', 'With Admin', 'Returned'];

  // ---------------------------------------------------------------- How far an order has come
  /**
   * c: { lines, gate: quantity that stands at the Gate by line number, bills, trouble: a bill does not match }
   * { names, done: how many steps are finished, bad: the present step is late or does not match }
   */
  function progress(o, c) {
    const all = c.lines, has = all.length > 0, came = has && all.every(l => got(l) >= l.qty) || o.status === 'Closed', here = came || has && all.every(l => got(l) + (c.gate[l.lineId] || 0) >= l.qty);
    const passed = c.bills.filter(b => Q.PASSED.includes(b.status)), sum = Q.paiseSum(...passed.map(b => b.passed || 0)), billed = came && sum > 0 && sum >= Q.orderValue(o, all) - 1, paid = billed && passed.every(b => b.status === 'Paid');
    const steps = [['Approved', !!o.approvedAt && !UNSENT.includes(o.status)]].concat(o.after ? [] : [['Sent', Q.WITH_GOODS.includes(o.status)]], o.after ? [] : isWork(o) ? [['Work done', came]] : [['Gate', here], ['GRN', came]], [['Bill', billed], ['Paid', paid]]);
    const next = steps.findIndex(s => !s[1]), done = next === -1 ? steps.length : next, now = (steps[done] || [''])[0];
    return { names: steps.map(s => s[0]), done: done, now: now, bad: (now === 'Gate' || now === 'GRN' || now === 'Work done') && Q.isLate(o) || !!c.trouble };
  }
  function way(o, c) {
    if (o.status === 'Cancelled') return '<span class="bp-muted">Cancelled' + (o.endReason ? ': ' + esc(o.endReason) : '') + '</span>';
    const p = progress(o, c), said = p.done === p.names.length ? 'All steps are done' : 'Now: ' + p.now + (p.bad ? ', needs attention' : '');
    return '<ol class="or-way" aria-label="' + esc(said) + '">' + p.names.map((n, i) => '<li class="' + (i < p.done ? 'done' : i === p.done ? p.bad ? 'bad' : 'now' : '') + '">' + esc(n) + '</li>').join('') + '</ol>';
  }
  /** [kind of the mark, words] */
  function state(o, trouble) {
    const n = o.requiredBy ? late(o.requiredBy) : 0;
    if (trouble && Q.WITH_GOODS.includes(o.status)) return ['bad', 'No match'];
    if (o.after && o.status === 'Received') return ['ok', 'Bought before'];
    if (Q.isLate(o)) return ['bad', n + (n === 1 ? ' day late' : ' days late')];
    return { Draft: ['warn', o.sentAt ? 'New revision' : 'Draft'], 'With Admin': ['run', 'With Admin'], Returned: ['warn', 'Returned'], Approved: ['warn', 'To send'], Sent: ['run', o.requiredBy ? 'Due ' + P.dmy(o.requiredBy).slice(0, 6) : 'Sent'], 'Part received': ['run', 'Part received'], Received: ['ok', 'Received'], Closed: ['done', 'Closed'], Cancelled: ['done', 'Cancelled'] }[o.status] || ['done', o.status];
  }
  const mark = (o, trouble) => W.tag(...state(o, trouble));

  // ---------------------------------------------------------------- The order on paper
  /** The present state of an order in the form in which a sent one is kept (sentCopies). */
  const asPaper = (o, lines, vendor) => ({ revision: o.revision || 0, approvedBy: o.approvedBy, approvedAt: o.approvedAt, date: o.date, requiredBy: o.requiredBy, place: o.place, hireUnit: o.hireUnit, taxKind: o.taxKind, charges: o.charges || [], paymentDays: o.paymentDays, terms: o.terms, after: o.after, vendor: UNSENT.includes(o.status) || !o.vendorCopy ? vendor || {} : o.vendorCopy, lines: lines.map(l => [l.line, l.itemId, l.description, l.hsn, l.qty, l.unit, l.times, l.rate, l.gst]) });
  const CSS = '.po{position:relative;font-size:10.5px;line-height:1.45;color:#17252B}.po-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:8px;border-bottom:3px solid #7A3F1D}.po-head img{height:46px;display:block}.po-co{font-size:9px;line-height:1.45;margin-top:6px;color:#1f2937}.po-no{text-align:right}.po-no b{display:block;font-size:21px;line-height:1.1;color:#7A3F1D}.po-no strong{display:block;font-size:13px;margin-top:4px}.po-to{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin:12px 0}.po-to div{border:1px solid #cbd5e1;border-radius:5px;padding:7px 9px;overflow-wrap:anywhere}.po-to i{display:block;font-style:normal;color:#52636A;font-size:9px}' +
    '.po table{font-size:10px}.po td,.po th{border:1px solid #B9C4C8;padding:5px 6px}.po th{background:#F8EDE4}.po .r{text-align:right;white-space:nowrap}.po tr{break-inside:avoid}.po .sum td{font-weight:700}.po thead{display:table-header-group}.po ol{margin:4px 0 0;padding-left:18px}.po-end{break-inside:avoid}.po-sign{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:58px}.po-sign div{border-top:1px solid #17252B;padding-top:4px}.po-sign div+div{text-align:right}.po-mark{position:fixed;top:42%;left:0;right:0;text-align:center;font-size:110px;font-weight:800;letter-spacing:.06em;color:rgba(122,63,29,.10);transform:rotate(-24deg);pointer-events:none}.po-qr{width:56px;height:56px}.po-qr-box{display:flex;gap:12px;justify-content:flex-end;align-items:flex-start}';
  /** Who buys: the firm that the GST number of the letterhead belongs to. A number and a name that do not fit together can cost the tax credit. */
  function buyer() {
    const L = P.letterhead(), f = L.from || {};
    return !L.gstin && f.gstin && f.name ? { name: f.name, address: String(f.address || '').split('\n').filter(Boolean), gstin: f.gstin } : { name: L.company, address: L.address, gstin: L.gstin };
  }
  /** One text as separate terms: one for each line, or for each sentence. */
  const terms = t => String(t || '').split(/\n+|(?<=\.)\s+(?=[A-Z\u0900-\u097f])/).map(x => x.trim()).filter(Boolean);
  /** d: see asPaper. word: DRAFT or another word across the page. */
  function paper(o, d, word) {
    const L = P.letterhead(), us = buyer(), hire = o.kind === 'Hire', name = { Hire: 'Hire order', 'Repair or testing': 'Work order', Service: 'Service order' }[o.kind] || 'Purchase order', number = o.orderId || 'No number yet', v = d.vendor || {}, unit = String(d.hireUnit || '').toLowerCase();
    const line = l => ({ qty: l[4], times: l[6] || 1, rate: l[7], gst: l[8] }), sum = Q.orderSum(d.lines.map(line), d.charges, d.taxKind), wide = hire ? 7 : 6, half = d.taxKind === 'CGST and SGST';
    const rate = v => d.taxKind === 'No GST' ? '\u2014' : figure(v || 0) + ' %';
    const rows = d.lines.map((l, i) => '<tr><td>' + (i + 1) + '</td><td>' + (l[1] ? '<b>' + esc(l[1]) + '</b><br>' : '') + esc(Q.forVendor(l[2])) + '</td><td>' + esc(l[3] || '') + '</td><td class="r">' + figure(l[4]) + ' ' + esc(l[5]) + '</td>' + (hire ? '<td class="r">' + figure(l[6] || 1) + ' ' + esc(unit) + ((l[6] || 1) === 1 ? '' : 's') + '</td>' : '') + '<td class="r">' + (typeof l[7] === 'number' ? money(l[7]) : 'No rate') + '</td><td class="r">' + rate(l[8]) + '</td><td class="r">' + money(Q.lineSum(line(l), d.taxKind).amount) + '</td></tr>').join('');
    const foot = (a, b, strong) => '<tr' + (strong ? ' class="sum"' : '') + '><td colspan="' + (wide) + '" class="r">' + esc(a) + '</td><td class="r">' + money(b) + '</td></tr>';
    const gst = sum.rates.filter(r => r.tax).map(r => half ? foot('CGST ' + r.gst / 2 + ' % on ' + money(r.value), K.paise(r.tax / 2)) + foot('SGST ' + r.gst / 2 + ' % on ' + money(r.value), K.paise(r.tax / 2)) : foot('IGST ' + r.gst + ' % on ' + money(r.value), r.tax)).join('');
    const days = d.paymentDays, was = d.after, pay = was ? '' : days === 0 ? 'Payment on acceptance of the goods.' : typeof days === 'number' ? 'Payment ' + days + ' days after ' + (isWork(o) ? 'the work is accepted' : 'BALSONS accepts the goods') + ' at the site.' : '';
    return { reference: number + (d.revision ? ' R' + d.revision : ''), title: name, css: CSS, html: '<div class="po">' + (word ? '<div class="po-mark">' + esc(word) + '</div>' : '') +
      '<div class="po-head"><div><img src="icons/logo.png" alt="BALSONS"><div class="po-co">' + [['Office', L.address.join(' ')], ['Ph', L.phones], ['Email', L.email]].filter(x => x[1]).map(x => '<b>' + x[0] + ':</b> ' + esc(x[1])).join('<br>') + '</div></div><div class="po-qr-box"><div class="po-no"><b>' + name + '</b><strong>' + esc(number) + '</strong>' + P.dmy(d.date) + (was ? '<br><b style="font-size:12px">Order made after purchase</b>' : d.revision ? '<br><b style="font-size:12px">Revision ' + d.revision + '</b>It replaces the earlier order.' : '') + '</div>' + (o.orderId && root.QRCode ? '<img class="po-qr" src="' + B.qr.image(B.qr.text('order', o.orderId), 160) + '" alt="QR code of the order">' : '') + '</div></div>' +
      '<div class="po-to"><div><i>To</i><b>' + esc(v.name || 'Vendor') + '</b>' + [v.address, v.contact, v.phone, v.gstin ? 'GSTIN ' + v.gstin : ''].filter(Boolean).map(x => '<br>' + esc(x)).join('') + '</div><div><i>Bill to</i><b>' + esc(us.name) + '</b><br>' + us.address.map(esc).join('<br>') + (us.gstin ? '<br>GSTIN ' + esc(us.gstin) : '') + '</div>' + (was ? '<div><i>Bought already with</i><b>Bill ' + esc(was.billNo) + '</b><br>of <b>' + P.dmy(was.billDate) + '</b><br>Made for the records of BALSONS. Nothing is to be delivered for it.</div></div>' : '<div><i>' + (isWork(o) ? 'Work for' : 'Deliver to') + '</i><b>' + esc(d.place || Q.PLACE) + '</b><br>By <b>' + P.dmy(d.requiredBy) + '</b><br>Show this order number at the gate.</div></div>') +
      '<table><thead><tr><th>No</th><th>Item</th><th>HSN</th><th class="r">Quantity</th>' + (hire ? '<th class="r">Hire time</th>' : '') + '<th class="r">Rate (\u20b9)' + (hire && unit ? '<br>for one ' + esc(unit) : '') + '</th><th class="r">GST</th><th class="r">Amount (\u20b9)</th></tr></thead><tbody>' + rows + d.charges.map(c => '<tr><td></td><td colspan="' + (wide - 2) + '">' + esc(c[0]) + '</td><td class="r">' + rate(c[2]) + '</td><td class="r">' + money(c[1]) + '</td></tr>').join('') + foot('Value without GST', sum.value) + gst + foot('Order total (\u20b9)', sum.total, true) + '</tbody></table>' +
      '<p style="margin:8px 0"><b>' + esc(Q.words(sum.total)) + '</b></p><div class="po-end">' + (was ? '<p>The goods were bought and have come before this order was made. It does not go to the vendor.</p>' : '<b>Terms</b><ol>' + [pay].concat(terms(d.terms)).filter(Boolean).map(t => '<li>' + esc(t) + '</li>').join('') + '</ol>') + '<div class="po-sign"><div>' + (was ? 'Made by Purchase<br><span style="color:#52636A">' + P.dmy(d.date) + '</span>' : 'Accepted by the vendor<br><span style="color:#52636A">Name, date and stamp</span>') + '</div><div>For ' + esc(us.name) + (d.approvedAt ? '<br><span style="color:#52636A">Approved by ' + esc(d.approvedBy) + ', ' + esc(B.paper.when(d.approvedAt)) + '</span>' : '<br><span style="color:#52636A">Not approved yet</span>') + '</div></div></div></div>' };
  }
  /** The order as it stands now. Until Admin has approved it, the paper carries the word DRAFT. */
  const orderPaper = (o, lines, vendor) => paper(o, asPaper(o, lines, vendor), o.status === 'Cancelled' ? 'CANCELLED' : UNSENT.includes(o.status) ? 'DRAFT' : '');
  /** The order as it went to the vendor on an earlier day. */
  const sentPaper = (o, copy, old) => paper(o, copy, old ? 'REPLACED' : o.status === 'Cancelled' ? 'CANCELLED' : '');

  // ---------------------------------------------------------------- Request for quotation
  /** item(code): the record of an item. withRates: the copy for our own use, with the lowest rates and the totals. */
  function rfqPaper(r, withRates, item) {
    const plain = v => v === C.TBD ? 'TBD' : figure(v), rows = r.lines.map((x, i) => { const t = item(x[0]) || {}, known = x[1] !== C.TBD, amount = known && x[4] ? K.paise(x[1] * x[4]) : null; return { cells: [i + 1, x[0], (t.name || '') + (Q.forVendor(t.spec) ? ' (' + Q.forVendor(t.spec) + ')' : ''), x[3] || '', plain(x[1]), x[2]].concat(withRates ? [x[4] ? money(x[4]) : '\u2014', x[5] + '%', amount === null ? '\u2014' : money(K.paise(amount * (1 + x[5] / 100)))] : ['', '', '']), qty: x[1], amount: amount, tax: amount === null ? null : K.paise(amount * x[5] / 100) }; });
    const sum = K.quoteTotals(rows.map(x => ({ qty: x.qty, amount: x.amount, tax: x.tax, landed: x.amount === null ? null : K.paise(x.amount + x.tax) }))), L = P.letterhead();
    return { reference: r.rfqId || 'No number yet', title: 'Request for quotation', css: P.REPORT_CSS + '.rep{font-size:10px}.rep td,.rep th{padding:5px}.rfq{font-size:11px;line-height:1.6;margin-bottom:10px}', html: P.page('Request for quotation', (r.rfqId || 'No number yet') + ' \u00b7 ' + P.dmy(r.date)) + '<div class="rfq"><b>To:</b> ' + esc(r.vendor || 'Vendor') + '<br><b>From:</b> ' + esc(buyer().name || 'BALSONS') + (L.site ? ', ' + esc(L.site) : '') + (r.note ? '<br><b>Note:</b> ' + esc(r.note) : '') + (withRates ? '<br><b>Our own copy with the lowest rates. Do not send it to a vendor.</b>' : '<br>Please quote your best rate for each item, with GST, delivery time and validity.') + '</div>' +
      P.table(['#', 'Item code', 'Item and specification', 'HSN', 'Quantity', 'Unit', withRates ? 'Lowest rate (\u20b9)' : 'Rate (\u20b9)', 'GST', withRates ? 'Landed (\u20b9)' : 'Amount (\u20b9)'], rows.map(x => x.cells), 'No item') + (withRates ? '<p class="rfq" style="text-align:right"><b>Subtotal \u20b9 ' + money(sum.amount) + ' \u00b7 GST \u20b9 ' + money(sum.tax) + ' \u00b7 Landed total \u20b9 ' + money(sum.landed) + '</b></p>' : '') + (sum.tbd || (withRates && sum.noRate) ? '<p class="rfq">' + [sum.tbd ? C.many(sum.tbd, 'item with the quantity TBD is', 'items with the quantity TBD are') + ' not in any total' : '', withRates && sum.noRate ? C.many(sum.noRate, 'item has', 'items have') + ' no rate yet' : ''].filter(Boolean).join('. ') + '.</p>' : '') + '<p class="rfq" style="margin-top:30px">For ' + esc(buyer().name || 'BALSONS') + '<br><br><br>' + esc(L.signatory || 'Authorised signatory') + '</p>' };
  }

  B.orders = { UNSENT: UNSENT, buyer: buyer, isWork: isWork, progress: progress, way: way, state: state, mark: mark, lateDays: late, india: india, money: money, orderPaper: orderPaper, sentPaper: sentPaper, rfqPaper: rfqPaper };
})(self);
