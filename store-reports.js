/* BALSONS v2027 Store Portal: Tool Reports V2.0. Five reports, as the owner fixed them on 26 December 2026. What used to be a report of its own is a section or a filter.
 * The screen, the paper and the CSV file are made from the same rows. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, U = B.ui, W = B.work, P = B.docs, S = B.shell, T = B.store, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK;
  const esc = B.paper.esc, when = B.paper.when, $ = U.$, live = S.live, card = S.card, button = S.button, num = S.num;
  const E = B.reports.engine(S, { item: id => T.item(id) || (C.isOther(id) ? live('Buy_Items').find(t => t.itemId === id) : undefined), cats: T.CATS, tabs: S.tabs(T.TOOL_TABS, 'reports') }), f = E.f, section = E.section, say = E.say, fromServer = E.fromServer, inCat = E.inCat, inDays = E.inDays, name = E.name, uom = E.uom;
  const day = B.reports.day, dmy = B.reports.dmy, money = B.reports.money, figure = B.reports.figure, some = B.reports.some, signed = B.reports.signed, isLate = B.reports.isLate, dueText = B.reports.dueText, ASK = B.reports.ASK;
  const counted = t => T.checkState(t) === 'ok', described = t => t.name + (t.spec ? ', ' + t.spec : '');
  const tools = every => T.now().tools.filter(t => t.itemId && (every || t.status === 'Active') && inCat(t.itemId) && W.matches(f.find, t.itemId, t.name, t.spec, t.bin));
  const byCat = (list, make) => T.CATS.concat(Array.from(new Set(list.map(t => t.category))).filter(c => !T.CATS.includes(c))).map(c => [c, list.filter(t => t.category === c)]).filter(g => g[1].length).map(g => make(g[0], g[1]));
  const estimate = list => { const s = list.map(t => T.cost(t).sum); return { sum: K.paise(s.reduce((n, x) => n + (x || 0), 0)), none: s.filter(x => x === null).length }; };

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
    B.reports.procurement(E, live, false),
    { id: 'condition', code: 'R05', group: 'Compliance', title: 'Tool Verification & Condition Report', text: 'What was verified and what is pending, differences and corrections, damaged tools and the repair status', wide: true, days: true, make: condition, parts: [['check', 'Physical verification'], ['diff', 'Differences and corrections'], ['damaged', 'Damaged'], ['repair', 'Repair status'], ['lost', 'Lost']], status: [['ok', 'Verified'], ['left', 'Verification pending'], ['wait', 'To approve'], ['diff', 'With a difference'], ['bad', 'Damaged, to repair or lost']], foot: 'The verification shows every tool as it stands today. The days count for the differences and for tools that came back.' }
  ];

  S.add('reports', 'Tool Reports', E.screen(REPORTS));
  /** The quick figures of the dashboard. Each one opens its report with the right filter. */
  T.quick = () => {
    const l = T.active().filter(t => t.itemId), n = k => l.filter(t => available(t) === k).length, buy = l.filter(t => T.kind(t) === 'buy'), e = estimate(buy), out = T.now().loans.filter(x => C.held(x)), all = live('Purchase_Requirements').filter(r => r.requirementId), way = all.filter(ASK.way), left = l.filter(t => !counted(t)).length, hurt = Object.values(aside('Damaged')).concat(Object.values(aside('Needs repair'))).reduce((a, b) => a + b, 0);
    return S.tiles([['Nothing on the shelf', num(n('zero')), S.plural(n('part'), 'item') + ' with fewer than required', 'reports:inventory/zero'], ['Items to buy', num(buy.length), !buy.length ? 'Nothing is missing' : e.none === buy.length ? 'No rate yet' : T.rupees(e.sum) + (e.none ? ', ' + num(e.none) + ' without a rate' : ''), 'reports:purchase'], ['Loans still out', num(out.length), num(out.filter(x => isLate(x.due)).length) + ' late', 'reports:movement/out'], ['Deliveries to come', num(way.length), S.plural(all.filter(ASK.Open).length, 'request') + ' not sent to vendors', 'reports:procurement/way'], ['Verification pending', num(left), S.plural(hurt, 'piece') + ' damaged or to repair', 'reports:condition/left']]);
  };
  T.REPORTS = REPORTS;
})(self);
