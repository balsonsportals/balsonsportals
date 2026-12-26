/* BALSONS v2027 Store Portal: Tool Reports V2.0. Five reports, as the owner fixed them on 26 December 2026. What used to be a report of its own is a section or a filter.
 * The screen, the paper and the CSV file are made from the same rows. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, U = B.ui, W = B.work, P = B.docs, S = B.shell, T = B.store, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, live = S.live, card = S.card, button = S.button, num = S.num;
  const india = t => new Date(Date.parse(t) + 19800000).toISOString(), day = t => t ? india(t).slice(0, 10) : '', dmy = t => t ? P.dmy(day(t)) : '', money = n => n === null || n === undefined || n === '' ? '' : Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), figure = v => v === '' || v === undefined || v === null ? '' : v === C.TBD ? 'TBD' : num(v), some = v => v ? num(v) : '', signed = n => (n > 0 ? '+' : '') + num(n);
  const blank = { find: '', cat: '', status: '', part: '', from: '', to: '' }; let f = Object.assign({}, blank);
  const inCat = id => !f.cat || (T.item(id) || {}).category === f.cat, inDays = d => !!d && d >= f.from && d <= f.to, name = id => (T.item(id) || {}).name || id, uom = id => (T.item(id) || {}).uom || '';
  const counted = t => T.checkState(t) === 'ok', described = t => t.name + (t.spec ? ', ' + t.spec : ''), isLate = d => !!d && d < T.today(), dueText = d => P.dmy(d) + (isLate(d) ? ' (late)' : '');
  const tools = every => T.now().tools.filter(t => t.itemId && (every || t.status === 'Active') && inCat(t.itemId) && W.matches(f.find, t.itemId, t.name, t.spec, t.bin));
  const byCat = (list, make) => T.CATS.concat(Array.from(new Set(list.map(t => t.category))).filter(c => !T.CATS.includes(c))).map(c => [c, list.filter(t => t.category === c)]).filter(g => g[1].length).map(g => make(g[0], g[1]));
  const estimate = list => { const s = list.map(t => T.cost(t).sum); return { sum: K.paise(s.reduce((n, x) => n + (x || 0), 0)), none: s.filter(x => x === null).length }; };
  /** One section. items: the rows are items that were searched already, so that the sums above them stay right. */
  const section = (part, title, heads, rows, none, items) => { const l = items ? rows : rows.filter(r => W.matches(f.find, ...r)); return { part: part, title: title + ' (' + num(l.length) + ')', heads: heads, rows: l, none: none }; };
  /** A section that has nothing to show yet, and says why. */
  const say = (part, title, text) => ({ part: part, title: title, heads: [], rows: [], none: text });

  // ---------------------------------------------------------------- What came back in a bad condition
  /** Every return that was not good: { at, itemId, qty, aside (not put back into the stock), condition, from, number, note } */
  function bad() {
    const loan = {}; T.now().loans.forEach(l => { loan[l.loanId] = l; }); const not = c => c && c !== 'Good';
    return live('Loan_Returns').filter(r => not(r.condition)).map(r => { const l = loan[r.loanId] || {}; return { at: r.at, itemId: l.itemId, qty: r.qty, aside: r.stocked ? 0 : r.qty, condition: r.condition, from: T.nameOf(l.empId), number: r.returnId, note: r.note }; })
      .concat(live('Tool_Passes').filter(p => p.status === 'Accepted' && not(p.condition)).map(p => { const back = typeof p.acceptedQty === 'number' ? p.acceptedQty : p.qty; return { at: p.accepted, itemId: p.itemId, qty: p.qty, aside: Math.max(0, p.qty - back), condition: p.condition, from: p.issuedTo, number: p.passId, note: p.note }; }));
  }
  const aside = condition => { const m = {}; bad().filter(x => x.condition === condition).forEach(x => { if (x.aside) m[x.itemId] = Math.round(((m[x.itemId] || 0) + x.aside) * 1000) / 1000; }); return m; };

  // ---------------------------------------------------------------- R01 Inventory
  const AVAILABLE = { ok: 'Available', zero: 'Zero stock', part: 'Partial stock', cert: 'Certificate expired', list: 'Stock not entered yet', tbd: 'TBD', off: 'Not in use' };
  const available = t => t.status !== 'Active' ? 'off' : T.checkState(t) !== 'ok' ? T.checkState(t) : t.qty === 0 ? 'zero' : C.certState(t) === 'expired' ? 'cert' : T.need(t).state === 'part' ? 'part' : 'ok';
  /** The 0 that every item starts with is not shown as stock before somebody has entered the real number. */
  const stock = (t, v) => t.qty === C.TBD ? 'TBD' : counted(t) ? figure(v) : 'Not entered';
  function inventory() {
    const l = tools(true).filter(t => !f.status || available(t) === f.status), broken = aside('Damaged'), repair = aside('Needs repair');
    const line = (c, g) => { const n = k => num(g.filter(t => available(t) === k).length), sum = m => some(g.reduce((s, t) => s + (m[t.itemId] || 0), 0)); return [c, num(g.length), n('ok'), n('part'), n('zero'), n('cert'), n('list'), n('tbd'), n('off'), sum(broken), sum(repair)]; };
    return [{ part: 'sum', title: 'Number of items in each category', heads: ['Category', 'Items', 'Available', 'Partial stock', 'Zero stock', 'Certificate expired', 'Stock not entered', 'TBD', 'Not in use', 'Pieces damaged', 'Pieces to repair'], rows: l.length ? byCat(l, line).concat([line('All', l)]) : [], none: 'No tool fits these filters.' }]
      .concat(byCat(l, (c, g) => section('list', c, ['Code', 'Item and specification', 'Unit', 'Required', 'Usable, verified', 'Out', 'In all', 'Damaged', 'To repair', 'Bin', 'Reorder level', 'Certificate until', 'Availability'], g.map(t => [t.itemId, described(t), t.uom, figure(t.needQty), stock(t, t.qty), some(T.away(t)), stock(t, T.total(t)), some(broken[t.itemId]), some(repair[t.itemId]), t.bin, figure(t.minPar), !t.certRequired ? '' : t.certDueDate ? P.dmy(t.certDueDate) : 'No date', AVAILABLE[available(t)]]), '', true)));
  }

  // ---------------------------------------------------------------- R02 Purchase requirement
  /** What to buy first. It follows from the stock alone and is explained under the report. */
  const priority = t => { const n = T.need(t); return t.qty === 0 ? '1 High' : typeof n.need === 'number' && n.have * 2 < n.need ? '2 Medium' : '3 Normal'; };
  const short = n => typeof n.need === 'number' ? Math.max(0, Math.round((n.need - n.have) * 1000) / 1000) : n.buy + n.asked;
  const BUY = { '': () => true, zero: t => counted(t) && t.qty === 0, part: t => T.need(t).state === 'part', low: t => T.need(t).reason === 'Low stock', high: t => T.kind(t) === 'buy' && priority(t) === '1 High', asked: t => T.need(t).asked > 0, open: t => !!T.WHY[T.kind(t)] };
  function purchase() {
    const l = tools().filter(BUY[f.status]), of = k => l.filter(t => T.kind(t) === k), buy = of('buy').sort((a, b) => priority(a) < priority(b) ? -1 : priority(a) > priority(b) ? 1 : 0), open = l.filter(t => T.WHY[T.kind(t)]);
    const line = (c, g) => { const e = estimate(g), n = r => num(g.filter(t => T.need(t).reason === r).length); return [c, num(g.length), n('Zero stock'), n('Partial stock'), n('Low stock'), num(g.filter(t => priority(t) === '1 High').length), e.none === g.length ? '' : money(e.sum), num(e.none)]; };
    const heads = ['Code', 'Item and specification', 'Unit', 'Required', 'Owned', 'Shortage', 'Asked for', 'To buy', 'Priority', 'Why', 'Buy or rent', 'Lowest rate (\u20b9)', 'Estimate (\u20b9)'];
    return [{ part: 'sum', title: 'What must be bought in each category', heads: ['Category', 'Items to buy', 'Zero stock', 'Partial stock', 'Low stock', 'High priority', 'Estimate without GST (\u20b9)', 'Items without a rate'], rows: buy.length ? byCat(buy, line).concat([line('All', buy)]) : [], none: 'Nothing to buy fits these filters.' }]
      .concat(byCat(buy, (c, g) => section('buy', c, heads, g.map(t => { const n = T.need(t), k = T.cost(t); return [t.itemId, described(t), t.uom, figure(n.need), figure(n.have), figure(short(n)), some(n.asked), figure(n.buy), priority(t), n.reason, t.buyOrRent === 'Rent' ? 'Evaluate rent' : t.buyOrRent, money(k.rate), money(k.sum)]; }), '', true)),
        [section('asked', 'All that is missing is asked for already', ['Code', 'Item and specification', 'Unit', 'Required', 'Owned', 'Shortage', 'Asked for'], of('asked').map(t => { const n = T.need(t); return [t.itemId, described(t), t.uom, figure(n.need), figure(n.have), figure(short(n)), some(n.asked)]; }), 'None', true),
          section('open', 'Cannot be worked out yet', ['Code', 'Item', 'Unit', 'Required', 'On the shelf', 'What is missing'], open.map(t => [t.itemId, t.name, t.uom, figure(t.needQty), stock(t, t.qty), T.WHY[T.kind(t)]]), 'None', true)]);
  }

  // ---------------------------------------------------------------- R03 Allocation and movement
  function movement() {
    const now = T.now(), loan = {}, is = f.status; now.loans.forEach(l => { loan[l.loanId] = l; });
    const fitsLoan = l => !is || (is === 'back' ? l.status === 'Returned' : C.held(l) && (is === 'out' || isLate(l.due))), away = p => K.ON_THE_WAY.includes(p.status), fitsPass = p => !is || (is === 'back' ? p.status === 'Accepted' : away(p) && (is === 'out' || isLate(p.due))), list = [], put = (...a) => list.push(section(...a));
    if (is !== 'back') {
      const g = {}; now.loans.filter(l => C.held(l) && inCat(l.itemId) && fitsLoan(l)).forEach(l => { const k = l.site || 'No site'; (g[k] = g[k] || []).push(l); });
      const heads = ['Loan', 'Code', 'Item', 'Still out', 'Unit', 'Employee', 'Work bay', 'Issued', 'Due'];
      Object.keys(g).sort().forEach(k => put('now', 'Out now at ' + k, heads, g[k].map(l => [l.loanId, l.itemId, name(l.itemId), num(C.held(l)), uom(l.itemId), T.nameOf(l.empId), l.zone, dmy(l.issued), dueText(l.due)])));
      if (!Object.keys(g).length) put('now', 'Out now', heads, [], 'No tool is out on a loan.');
      put('now', 'Out now with outside parties', ['Pass', 'Code', 'Item', 'Quantity', 'Unit', 'With', 'Challan', 'Due'], now.passes.filter(p => inCat(p.itemId) && away(p) && fitsPass(p)).map(p => [p.passId, p.itemId, name(p.itemId), num(p.qty), uom(p.itemId), p.issuedTo, p.challanNo, dueText(p.due)]), 'None');
    }
    put('issued', 'Issued in these days', ['Loan', 'On', 'Code', 'Item', 'Quantity', 'Unit', 'Employee', 'Site', 'Due', 'State'], S.newest(now.loans.filter(l => inDays(day(l.issued)) && inCat(l.itemId) && fitsLoan(l)), 'issued').map(l => [l.loanId, dmy(l.issued), l.itemId, name(l.itemId), num(l.qty), uom(l.itemId), T.nameOf(l.empId), l.site, P.dmy(l.due), l.status === 'Open' ? num(C.held(l)) + ' still out' + (isLate(l.due) ? ', late' : '') : l.status]), 'Nothing was issued in these days.');
    if (!is || is === 'back') put('back', 'Returned in these days', ['Return', 'On', 'Loan', 'Code', 'Item', 'Quantity', 'Employee', 'Condition', 'Back in stock', 'Note'], S.newest(live('Loan_Returns').filter(r => inDays(day(r.at)) && inCat((loan[r.loanId] || {}).itemId)), 'at').map(r => { const l = loan[r.loanId] || {}; return [r.returnId, dmy(r.at), r.loanId, l.itemId, name(l.itemId), num(r.qty), T.nameOf(l.empId), r.condition, r.stocked ? 'Yes' : 'No', r.note]; }), 'Nothing was returned in these days.');
    put('passes', 'Tool passes of these days', ['Pass', 'On', 'Code', 'Item', 'Quantity', 'To', 'Due', 'State', 'Accepted back'], S.newest(now.passes.filter(p => inDays(day(p.createdAt)) && inCat(p.itemId) && fitsPass(p)), 'createdAt').map(p => [p.passId, dmy(p.createdAt), p.itemId, name(p.itemId), num(p.qty), p.issuedTo, P.dmy(p.due), p.status, figure(p.acceptedQty)]), 'No pass was made in these days.');
    if (is) return list;
    list.push(fromServer('moved', 'transfers', 'Transfers to another site or work bay', ['Time', 'Loan', 'Code', 'Item', 'Employee', 'From', 'To', 'By'], r => { const at = i => [r.site[i], r.zone[i]].filter(Boolean).join(', ') || 'Not written'; return [when(r.time), r.loanId, r.itemId, name(r.itemId), T.nameOf(r.empId), at(0), at(1), r.operator]; }, 'No tool on loan went to another site in these days.'));
    list.push(fromServer('log', 'moves', 'Every change of the stock', ['Time', 'Code', 'Item', 'Before', 'Change', 'After', 'Because of', 'By'], r => [when(r.time), r.itemId, name(r.itemId), figure(r.was), r.change === '' ? '' : signed(r.change), figure(r.now), r.number || r.reason, r.operator], 'No quantity changed in these days.'));
    return list;
  }

  // ---------------------------------------------------------------- R04 Procurement and goods receipt
  const WAY = ['Ordered', 'Part received'], ASK = { '': () => true, Open: r => r.status === 'Open', Enquiry: r => r.status === 'Enquiry', way: r => WAY.includes(r.status), late: r => K.ASKED.includes(r.status) && isLate(r.neededBy), Received: r => r.status === 'Received' };
  const stepOf = r => (T.STEP[r.status] || ['', r.status])[1];
  /** The sections of this report in their fixed order. Everything comes in with d, so that the Purchase Portal can make the same rows from its own data:
   *  requests, quotes, rfqs: records. all: no status is chosen. receipts: makes the section of the goods received from (part, title, heads, row, none, fits). */
  function procurement(d) {
    const rfq = {}, mine = {}, code = id => [id, name(id)], running = r => K.ASKED.includes(r.status), old = r => S.days(r.date) ? -S.days(r.date) + ' days' : 'Today'; d.rfqs.forEach(r => { rfq[r.rfqId] = r; }); d.requests.forEach(r => { mine[r.itemId] = true; });
    const offers = d.quotes.filter(q => q.status !== 'Cancelled' && mine[q.itemId] && (q.vendorRates || []).some(v => v && v.rate > 0)), known = {}; d.requests.forEach(r => { known[r.requirementId] = true; });
    return [
      section('ask', 'Purchase requests', ['Requirement', 'Date', 'Code', 'Item', 'To buy', 'Unit', 'Reason', 'Needed by', 'Request to vendors', 'Running for', 'State'], d.requests.map(r => [r.requirementId, P.dmy(r.date)].concat(code(r.itemId), [num(r.qty), r.uom, r.reason + (r.note ? ': ' + r.note : ''), running(r) ? dueText(r.neededBy) : P.dmy(r.neededBy), r.rfqId ? r.rfqId + (rfq[r.rfqId] ? ', ' + P.dmy(rfq[r.rfqId].date) + (rfq[r.rfqId].vendor ? ', ' + rfq[r.rfqId].vendor : '') : '') : '', running(r) ? old(r) : '', stepOf(r)])), 'No request fits these filters.'),
      say('approve', 'Approvals', 'No approval is recorded. Approvals come with the Purchase Portal, which is not open yet.'),
      section('quotes', 'Quotations and vendor comparison', ['Quote', 'Code', 'Item', 'Unit', 'First vendor (\u20b9)', 'Second vendor (\u20b9)', 'Third vendor (\u20b9)', 'Lowest (\u20b9)', 'Lowest from', 'GST %', 'State'], offers.map(q => { const v = q.vendorRates, low = K.lowest(q, null), one = x => x && x.rate > 0 ? (x.name ? x.name + ': ' : '') + money(x.rate) : ''; return [q.quoteId].concat(code(q.itemId), [uom(q.itemId), one(v[0]), one(v[1]), one(v[2]), money(low && low.rate), low ? v[low.vendor].name || 'Vendor ' + (low.vendor + 1) : '', figure(q.gst), q.status === 'Ordered' ? 'Marked as ordered' : q.status]); }), 'No vendor rate is entered for these requests.'),
      say('orders', 'Purchase orders', 'No order number is recorded. Orders come with the Purchase Portal, which is not open yet. Until then "Ordered" means that Store marked the quote as ordered.'),
      d.receipts('came', 'Goods received (GRN)', ['Receipt', 'Accepted on', 'Gate entry', 'Gate date', 'Code', 'Item', 'Quantity', 'Unit', 'Requirement', 'Return of challan', 'Remark', 'By'], r => [r.acceptanceId, when(r.time), r.gateRef, P.dmy(r.date)].concat(code(r.itemId), [num(r.qty), uom(r.itemId), r.requirementId, r.challan, (r.status === 'Corrected' ? 'Corrected. ' : '') + (r.reason || ''), r.operator]), 'Nothing was accepted in these days.', r => d.all || known[r.requirementId]),
      section('wait', 'Pending deliveries', ['Requirement', 'Code', 'Item', 'Ordered', 'Arrived', 'Still to come', 'Unit', 'Quote', 'Needed by', 'State'], d.requests.filter(r => WAY.includes(r.status)).map(r => [r.requirementId].concat(code(r.itemId), [num(r.qty), some(r.received), num(K.toCome(r)), r.uom, r.quoteId, dueText(r.neededBy), stepOf(r)])), 'No ordered item is still to come.')
    ];
  }
  const requests = () => S.newest(live('Purchase_Requirements').filter(r => r.requirementId && r.status !== 'Cancelled' && inCat(r.itemId) && (inDays(r.date) || K.ASKED.includes(r.status)) && ASK[f.status](r)), 'requirementId');

  // ---------------------------------------------------------------- R05 Verification and condition
  function condition() {
    const last = {}, draft = {}, is = f.status; S.newest(live('Stock_Counts').filter(c => c.status !== 'Cancelled'), 'updatedAt').forEach(c => { if (!last[c.itemId]) last[c.itemId] = c; if (c.status === 'Draft') draft[c.itemId] = true; });
    const unlike = c => !!c && typeof c.difference === 'number' && c.difference !== 0 && c.expected !== C.TBD && !c.first, CHECK = { '': () => true, ok: t => counted(t) && !draft[t.itemId], left: t => !counted(t) && !draft[t.itemId], wait: t => draft[t.itemId], diff: t => unlike(last[t.itemId]) }, list = [];
    if (is !== 'bad') byCat(tools().filter(CHECK[is]), (c, l) => list.push({ part: 'check', title: c + ': ' + num(l.filter(t => counted(t)).length) + ' of ' + num(l.length) + ' verified', heads: ['Code', 'Item', 'Unit', 'Bin', 'In the book', 'Last count', 'Difference', 'State', 'Verified by', 'On'], rows: l.map(t => { const x = last[t.itemId] || {}; return [t.itemId, t.name, t.uom, t.bin, stock(t, t.qty), figure(x.counted), x.expected === C.TBD || x.first ? 'First count' : typeof x.difference === 'number' ? signed(x.difference) : '', draft[t.itemId] ? 'To approve' : { tbd: 'Pending, TBD', list: 'Verification pending', ok: 'Verified' }[T.checkState(t)], t.qtyConfirmedBy, dmy(t.qtyConfirmedAt)]; }) }));
    if (is !== 'bad' && !list.length) list.push(say('check', 'Physical verification', 'No tool fits these filters.'));
    if (['', 'diff', 'wait'].includes(is)) list.push(section('diff', 'Differences found and what was done', ['Count', 'On', 'Code', 'Item', 'In the book', 'Counted', 'Difference', 'Why', 'What was done'], S.newest(live('Stock_Counts').filter(c => c.status !== 'Cancelled' && unlike(c) && inDays(day(c.updatedAt || c.createdAt)) && inCat(c.itemId) && (is !== 'wait' || c.status === 'Draft')), 'updatedAt').map(c => [c.countId, dmy(c.updatedAt || c.createdAt), c.itemId, name(c.itemId), figure(c.expected), num(c.counted), signed(c.difference), c.reason, c.status === 'Approved' ? 'Stock corrected to ' + num(c.counted) : 'Waits for the approval']), 'No count differed in these days.'));
    if (['', 'bad'].includes(is)) { const l = bad().filter(x => inDays(day(x.at)) && inCat(x.itemId)).sort((a, b) => a.at < b.at ? 1 : -1); [['Damaged', 'damaged'], ['Needs repair', 'repair'], ['Lost', 'lost']].forEach(([c, part]) => list.push(section(part, c === 'Needs repair' ? 'Tools that need repair' : c + ' tools', ['On', 'Code', 'Item', 'Quantity', 'Came from', 'Number', c === 'Needs repair' ? 'Repair status' : 'Status', 'What happened, what was done'], l.filter(x => x.condition === c).map(x => [dmy(x.at), x.itemId, name(x.itemId), num(x.qty) + ' ' + uom(x.itemId), x.from, x.number, x.condition === 'Lost' ? 'Not in the stock' : !x.aside ? 'Back in the stock' : x.aside < x.qty ? num(x.aside) + ' set aside' : 'Set aside, not in the stock', x.note]), 'None in these days.'))); }
    return list;
  }

  // ---------------------------------------------------------------- The five reports
  const REPORTS = [
    { id: 'inventory', code: 'R01', group: 'Inventory', title: 'Tool Master & Inventory Report', text: 'All tools with the required quantity, the usable stock that was verified, damaged and repair stock, and the availability', wide: true, make: inventory, parts: [['sum', 'Summary'], ['list', 'Tools']], status: Object.entries(AVAILABLE), foot: 'Every item starts with stock 0 and shows Not entered until Store enters the real stock. Usable is what Store entered or counted. Damaged and To repair are pieces that came back in that condition and were not put back into the stock. The portal does not record yet when a repair is finished: count the item when a repaired piece is back on the shelf.' },
    { id: 'purchase', code: 'R02', group: 'Procurement Requirement', title: 'Tool Purchase Requirement Report', text: 'Tools to buy with the shortage, the estimated cost and the priority. Zero stock and partial stock are filters', wide: true, make: purchase, parts: [['sum', 'Summary'], ['buy', 'To buy'], ['asked', 'Asked for already'], ['open', 'Cannot be worked out yet']], status: [['zero', 'Zero stock'], ['part', 'Partial stock'], ['low', 'Low stock'], ['high', 'High priority'], ['asked', 'Asked for already'], ['open', 'Cannot be worked out yet']], foot: 'Priority: 1 High when nothing is left on the shelf, 2 Medium when less than half of the required quantity is owned, 3 Normal for the rest. Shortage is required less owned. To buy is the shortage less what is asked for already. The estimate uses the lowest known rate, without GST.' },
    { id: 'movement', code: 'R03', group: 'Operations', title: 'Tool Allocation & Movement Report', text: 'Who has which tool at which site, and every issue, return, transfer and change of the stock', wide: true, days: true, server: ['transfers', 'moves'], make: movement, parts: [['now', 'Out now'], ['issued', 'Issued'], ['back', 'Returned'], ['passes', 'Tool passes'], ['moved', 'Transfers'], ['log', 'Transaction history']], status: [['out', 'Still out'], ['late', 'Late'], ['back', 'Returned']] },
    { id: 'procurement', code: 'R04', group: 'Purchasing', title: 'Procurement & Goods Receipt Report', text: 'Purchase requests, quotations with the comparison of vendors, goods received and pending deliveries', wide: true, days: true, server: ['receipts'], parts: [['ask', 'Purchase requests'], ['approve', 'Approvals'], ['quotes', 'Quotations and comparison'], ['orders', 'Purchase orders'], ['came', 'Goods received'], ['wait', 'Pending deliveries']], status: [['Open', 'Not asked yet'], ['Enquiry', 'Vendors asked'], ['way', 'Ordered, still to come'], ['late', 'Late'], ['Received', 'Received']], foot: 'A request that is still running stands here whatever its date is.',
      make: () => procurement({ requests: requests(), quotes: live('Quotes'), rfqs: live('Rfqs'), all: !f.status, receipts: (part, title, heads, row, none, fits) => fromServer(part, 'receipts', title, heads, row, none, fits) }) },
    { id: 'condition', code: 'R05', group: 'Compliance', title: 'Tool Verification & Condition Report', text: 'What was verified and what is pending, differences and corrections, damaged tools and the repair status', wide: true, days: true, make: condition, parts: [['check', 'Physical verification'], ['diff', 'Differences and corrections'], ['damaged', 'Damaged'], ['repair', 'Repair status'], ['lost', 'Lost']], status: [['ok', 'Verified'], ['left', 'Verification pending'], ['wait', 'To approve'], ['diff', 'With a difference'], ['bad', 'Damaged, to repair or lost']], foot: 'The verification shows every tool as it stands today. The days count for the differences and for tools that came back.' }
  ];

  // ---------------------------------------------------------------- The rows that only the server has
  let got = {};                                                         // { key, rows: { moves: [] }, more, error, busy }
  function fetchRows(r, again) {
    const key = [r.id, f.from, f.to].join('|'); if (got.key === key && !again) return;
    const mine = got = { key: key, busy: true, rows: {}, more: 0 };
    Promise.all(r.server.map(w => X.call('toolMoves', { what: w, from: f.from, to: f.to }, 120000).then(a => { mine.rows[w] = a.rows; mine.more += a.more; }))).catch(e => { mine.error = S.problem(e, 'This part'); }).then(() => { mine.busy = false; if (got === mine) S.draw(); });
  }
  function fromServer(part, what, title, heads, row, none, fits) {
    const l = got.rows && got.rows[what]; if (!l) return Object.assign(say(part, title, got.busy ? 'Loading\u2026' : 'Not in this copy. ' + (got.error || '')), { missing: true });
    return section(part, title, heads, l.filter(r => inCat(r.itemId) && (!fits || fits(r))).map(row), none);
  }

  // ---------------------------------------------------------------- The screen
  let now = null;
  const sections = () => now.make().filter(s => !f.part || s.part === f.part), label = (list, v) => (list.find(x => x[0] === v) || ['', ''])[1];
  const about = () => [f.cat || 'All categories', f.part && label(now.parts, f.part), f.status && 'Status: ' + label(now.status, f.status), f.find && 'Search: ' + f.find, now.days && P.dmy(f.from) + ' to ' + P.dmy(f.to)].filter(Boolean).join(' \u00b7 ');
  /** The number of this copy: report, day and minute in India. */
  const reference = () => { const t = india(new Date(X.now()).toISOString()); return 'BHLS-' + now.code + '-' + t.slice(0, 10).replace(/-/g, '') + '-' + t.slice(11, 16).replace(':', ''); }, made = () => 'Made on ' + when(new Date(X.now()).toISOString()) + ' by ' + X.me().operator;
  const paper = () => Object.assign(P.sheet({ title: now.title, reference: reference(), sub: [reference(), P.letterhead().site, made(), about()].filter(Boolean).join(' \u00b7 '), sections: sections().map(s => [s.title, { heads: s.heads.length ? s.heads : ['Note'], rows: s.rows, none: s.none || 'None' }]).concat(now.foot ? [['Note', [[now.foot, ' ']]]] : []) }), now.wide ? { page: 'A4 landscape' } : {});
  const ready = () => { if (!got.busy || !sections().some(s => s.missing)) return true; U.toast('The report is still loading.'); return false; };
  const MOST = 40, none = v => v === '' || v === undefined, table = s => '<h3>' + esc(s.title) + '</h3>' + (s.rows.length ? '<div class="bp-grid-wrap"><table class="bp-grid"><thead><tr>' + s.heads.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + s.rows.slice(0, MOST).map(r => '<tr>' + r.map((v, i) => '<td data-label="' + esc(s.heads[i]) + '"' + (none(v) ? ' class="none"' : String(v).length < 9 ? ' class="short"' : '') + '>' + (none(v) ? '<span class="bp-muted">\u2014</span>' : esc(v)) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' + (s.rows.length > MOST ? '<p class="bp-muted">The first ' + MOST + ' of ' + num(s.rows.length) + ' rows. The paper and the CSV file hold all of them.</p>' : '') : '<p class="bp-empty">' + esc(s.none || 'None') + '</p>');
  S.add('reports', 'Tool Reports', {
    /** a: '' for the list of the reports, or a report, and behind a slash the status it opens with, for example purchase/zero */
    open: (el, a) => {
      const want = String(a || '').split('/'); now = REPORTS.find(r => r.id === want[0]) || null; el.innerHTML = S.tabs(T.TOOL_TABS, 'reports'); got = {};
      if (!now) { el.insertAdjacentHTML('beforeend', card('BALSONS tool reports', '<p class="bp-muted">Five reports. Choose one, set the search and the filters, and look at it here. Then print it, save it as a PDF or export it.</p><div class="st-reports">' + REPORTS.map((r, i) => '<button type="button" data-go="reports:' + r.id + '" aria-label="' + esc(r.title) + '"><i>0' + (i + 1) + '</i><span><em>' + esc(r.group) + '</em><b>' + esc(r.title) + '</b><small>' + esc(r.text) + '.</small></span></button>').join('') + '</div>', '', 'reports')); return; }
      f = Object.assign({}, blank, { from: f.from, to: f.to, status: now.status.some(s => s[0] === want[1]) ? want[1] : '' }); if (!f.from) { f.to = T.today(); f.from = f.to.slice(0, 8) + '01'; }
      el.insertAdjacentHTML('beforeend', card(now.title, '<p class="bp-muted">' + esc(now.text) + '.' + (now.server ? ' Some sections come from the server and need the internet.' : '') + '</p>' + S.search('rp-find', 'Search', S.pick('rp-cat', 'Category', [['', 'All categories']].concat(T.CATS), '') + S.pick('rp-status', 'Status', [['', 'All']].concat(now.status), f.status) + S.pick('rp-part', 'Section', [['', 'All sections']].concat(now.parts), '') + (now.days ? U.field('rp-from', 'From', { type: 'date', value: f.from }) + U.field('rp-to', 'To', { type: 'date', value: f.to }) : '')) + '<div class="bp-row">' + button('rp-print', 'Print or save as PDF', '') + button('rp-csv', 'Export CSV') + '<button type="button" class="bp-btn soft" data-go="reports">All reports</button></div><div class="st-ref" id="rp-ref"></div><div id="rp-list"></div>', '', 'reports'));
      ['find', 'cat', 'status', 'part'].forEach(k => { $('rp-' + k).oninput = () => { f[k] = $('rp-' + k).value; S.draw(); }; });
      if (now.days) ['from', 'to'].forEach(k => { $('rp-' + k).onchange = () => { const v = $('rp-' + k).value; if (!v) return; f[k] = v; if (f.from > f.to) { f[k === 'from' ? 'to' : 'from'] = v; $('rp-from').value = f.from; $('rp-to').value = f.to; } S.draw(); }; });
      $('rp-print').onclick = () => { if (ready()) P.show(paper()); };
      $('rp-csv').onclick = () => { if (!ready()) return; const s = sections(), heads = Array.from(new Set(s.flatMap(x => x.heads))); W.csv(reference() + '_' + now.title.replace(/[^A-Za-z]+/g, '_'), [['Section', r => r.part]].concat(heads.map(h => [h, r => r[h] === undefined ? '' : r[h]])), s.flatMap(x => x.rows.map(r => Object.assign({ part: x.title }, Object.fromEntries(x.heads.map((h, i) => [h, r[i]])))))); };
    },
    draw: () => {
      if (!now) return; if (now.server) fetchRows(now);
      $('rp-ref').innerHTML = '<b>' + esc(reference()) + '</b><span>' + esc(made()) + '</span><span>' + esc(about()) + '</span>';
      $('rp-list').innerHTML = (got.more ? '<div class="bp-note warn">These days hold ' + num(got.more) + ' more rows than fit. Choose fewer days.</div>' : '') + sections().map(table).join('') + (now.foot ? '<p class="bp-muted">' + esc(now.foot) + '</p>' : '');
    }
  });
  /** The quick figures of the dashboard. Each one opens its report with the right filter. */
  T.quick = () => {
    const l = T.active().filter(t => t.itemId), n = k => l.filter(t => available(t) === k).length, buy = l.filter(t => T.kind(t) === 'buy'), e = estimate(buy), out = T.now().loans.filter(x => C.held(x)), all = live('Purchase_Requirements').filter(r => r.requirementId), way = all.filter(ASK.way), left = l.filter(t => !counted(t)).length, hurt = Object.values(aside('Damaged')).concat(Object.values(aside('Needs repair'))).reduce((a, b) => a + b, 0);
    return S.tiles([['Nothing on the shelf', num(n('zero')), S.plural(n('part'), 'item') + ' with fewer than required', 'reports:inventory/zero'], ['Items to buy', num(buy.length), !buy.length ? 'Nothing is missing' : e.none === buy.length ? 'No rate yet' : T.rupees(e.sum) + (e.none ? ', ' + num(e.none) + ' without a rate' : ''), 'reports:purchase'], ['Loans still out', num(out.length), num(out.filter(x => isLate(x.due)).length) + ' late', 'reports:movement/out'], ['Deliveries to come', num(way.length), S.plural(all.filter(ASK.Open).length, 'request') + ' not sent to vendors', 'reports:procurement/way'], ['Verification pending', num(left), S.plural(hurt, 'piece') + ' damaged or to repair', 'reports:condition/left']]);
  };
  T.REPORTS = REPORTS;
})(self);
