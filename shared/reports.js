/* BALSONS v2027 the screen of the tool reports, and report R04, which Store, Purchase and Admin share. There are five tool reports, R01 to R05, as the owner fixed them on 26 December 2026. The twelve vendor reports V01 to V12 stand in shared/insight.js.
 * The screen, the paper and the CSV file are made from the same rows. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, U = B.ui, W = B.work, P = B.docs, O = B.orders, C = root.BALSONS_CHECKS, K = root.BALSONS_STOCK, Q = root.BALSONS_PURCHASE, D = root.BALSONS_DICTIONARY, esc = B.paper.esc, when = B.paper.when, $ = U.$;
  const india = t => new Date(Date.parse(t) + 19800000).toISOString(), day = t => t ? india(t).slice(0, 10) : '', dmy = t => t ? P.dmy(day(t)) : '', money = n => n === null || n === undefined || n === '' ? '' : Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = n => Number(n).toLocaleString('en-IN'), figure = v => v === '' || v === undefined || v === null ? '' : v === C.TBD ? 'TBD' : num(v), some = v => v ? num(v) : '', signed = n => (n > 0 ? '+' : '') + num(n), isLate = d => !!d && d < C.todayIndia(), dueText = d => P.dmy(d) + (isLate(d) ? ' (late)' : '');
  const blank = { find: '', cat: '', status: '', part: '', from: '', to: '', vendor: '' }, MONTH = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  /**
   * One portal's set of reports. S: its parts of a screen (card, button, search, pick, draw, problem). o: { item(id), cats, tabs: html above the page, title and intro: of the list of the reports, route: the screen that holds them }
   * It gives { f: the filters, section, say, fromServer, inCat, inDays, name, uom, screen(list) }.
   */
  function engine(S, o) {
    const f = Object.assign({}, blank), item = o.item, name = id => (item(id) || {}).name || id, uom = id => (item(id) || {}).uom || '';
    const inCat = id => !f.cat || (item(id) || {}).category === f.cat, inDays = d => !!d && d >= f.from && d <= f.to;
    /** One section. items: the rows are items that were searched already, so that the sums above them stay right. */
    const section = (part, title, heads, rows, none, items) => { const l = items ? rows : rows.filter(r => W.matches(f.find, ...r)); return { part: part, title: title + ' (' + num(l.length) + ')', heads: heads, rows: l, none: none }; };
    /** A section that has nothing to show yet, and says why. */
    const say = (part, title, text) => ({ part: part, title: title, heads: [], rows: [], none: text });

    // The rows that only the server has
    let got = {}, now = null, list = [];                                // got: { key, rows: { moves: [] }, more, error, busy }
    function fetchRows(r) {
      const key = [r.id, f.from, f.to].join('|'); if (got.key === key) return;
      const mine = got = { key: key, busy: true, rows: {}, more: 0 };
      Promise.all(r.server.map(w => X.call('toolMoves', { what: w, from: f.from, to: f.to }, 120000).then(a => { mine.rows[w] = a.rows; mine.more += a.more; }))).catch(e => { mine.error = S.problem(e, 'This part'); }).then(() => { mine.busy = false; if (got === mine) S.draw(); });
    }
    function fromServer(part, what, title, heads, row, none, fits) {
      const l = got.rows && got.rows[what]; if (!l) return Object.assign(say(part, title, got.busy ? 'Loading\u2026' : 'Not in this copy. ' + (got.error || '')), { missing: true });
      return section(part, title, heads, l.filter(r => inCat(r.itemId) && (!fits || fits(r))).map(row), none);
    }

    // The screen
    const parts = () => typeof now.parts === 'function' ? now.parts() : now.parts, sections = () => now.make().filter(s => !f.part || s.part === f.part), label = (l, v) => (l.find(x => x[0] === v) || ['', ''])[1];
    const about = () => [f.cat || (now.plain && !now.cat ? '' : 'All categories'), f.vendor && 'Vendor: ' + label(now.vendors(), f.vendor), f.part && label(parts(), f.part), f.status && 'Status: ' + label(now.status, f.status), f.find && 'Search: ' + f.find, now.days && P.dmy(f.from) + ' to ' + P.dmy(f.to)].filter(Boolean).join(' \u00b7 ');
    /** The number of this copy: report, day and minute in India. */
    const reference = () => { const t = india(new Date(X.now()).toISOString()); return 'BHLS-' + now.code + '-' + t.slice(0, 10).replace(/-/g, '') + '-' + t.slice(11, 16).replace(':', ''); }, made = () => 'Made on ' + when(new Date(X.now()).toISOString()) + ' by ' + X.me().operator;
    const paper = () => Object.assign(P.sheet({ title: now.title, reference: reference(), sub: [reference(), P.letterhead().site, made(), about()].filter(Boolean).join(' \u00b7 '), sections: sections().map(s => [s.title, { heads: s.heads.length ? s.heads : ['Note'], rows: s.rows, none: s.none || 'None' }]).concat(now.foot ? [['Note', [[now.foot, ' ']]]] : []) }), now.wide ? { page: 'A4 landscape' } : {});
    const ready = () => { if (!got.busy || !sections().some(s => s.missing)) return true; U.toast('The report is still loading.'); return false; };
    const MOST = 40, none = v => v === '' || v === undefined, table = s => '<h3>' + esc(s.title) + '</h3>' + (s.rows.length ? '<div class="bp-grid-wrap"><table class="bp-grid"><thead><tr>' + s.heads.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + s.rows.slice(0, MOST).map(r => '<tr>' + r.map((v, i) => '<td data-label="' + esc(s.heads[i]) + '"' + (none(v) ? ' class="none"' : String(v).length < 9 ? ' class="short"' : '') + '>' + (none(v) ? '<span class="bp-muted">\u2014</span>' : esc(v)) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' + (s.rows.length > MOST ? '<p class="bp-muted">The first ' + MOST + ' of ' + num(s.rows.length) + ' rows. The paper and the CSV file hold all of them.</p>' : '') : '<p class="bp-empty">' + esc(s.none || 'None') + '</p>');
    /** The last twelve months for the filter: [[2026-12, December 2026]] */
    const months = () => { const t = C.todayIndia(), l = [['', 'Own days']]; for (let i = 0; i < 12; i++) { const d = new Date(Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1 - i, 1)); l.push([d.toISOString().slice(0, 7), MONTH.format(d)]); } return l; };
    const route = o.route || 'reports', screen = reports => {
      list = reports; return {
        /** a: '' for the list of the reports, or a report, and behind a slash the status it opens with, for example purchase/zero. One report alone opens at once. */
        open: (el, a) => {
          const want = String(a || '').split('/'), alone = list.length === 1; now = alone ? list[0] : list.find(r => r.id === want[0]) || null; el.innerHTML = o.tabs || ''; got = {};
          if (!now) { el.insertAdjacentHTML('beforeend', S.card(o.title || 'BALSONS tool reports', '<p class="bp-muted">' + esc(o.intro || 'Five reports.') + ' Choose one, set the search and the filters, and look at it here. Then print it, save it as a PDF or export it.</p><div class="st-reports">' + list.map((r, i) => '<button type="button" data-go="' + route + ':' + r.id + '" aria-label="' + esc(r.title) + '"><i>' + (r.mark || '0' + (i + 1)) + '</i><span><em>' + esc(r.group) + '</em><b>' + esc(r.title) + '</b><small>' + esc(r.text) + '.</small></span></button>').join('') + '</div>', '', 'reports')); return; }
          const status = alone && !want[1] ? want[0] : want[1]; Object.assign(f, blank, { from: f.from, to: f.to, status: now.status.some(s => s[0] === status) ? status : '' }); if (!f.from) { f.to = C.todayIndia(); f.from = f.to.slice(0, 8) + '01'; }
          const vendors = now.vendors && now.vendors(), cats = !now.plain || now.cat;
          el.insertAdjacentHTML('beforeend', S.card(now.title, '<p class="bp-muted">' + esc(now.text) + '.' + (now.server ? ' Some sections come from the server and need the internet.' : '') + '</p>' + S.search('rp-find', 'Search', (cats ? S.pick('rp-cat', 'Category', [['', 'All categories']].concat(o.cats, (now.cats || []).filter(c => !o.cats.includes(c))), '') : '') + (now.status.length ? S.pick('rp-status', 'Status', [['', 'All']].concat(now.status), f.status) : '') + (parts().length > 1 ? S.pick('rp-part', 'Section', [['', 'All sections']].concat(parts()), '') : '') + (vendors ? S.pick('rp-vendor', 'Vendor', [['', 'All vendors']].concat(vendors), '') : '') + (now.days ? (vendors ? S.pick('rp-month', 'Month', months(), '') : '') + U.field('rp-from', 'From', { type: 'date', value: f.from }) + U.field('rp-to', 'To', { type: 'date', value: f.to }) : '')) + '<div class="bp-row">' + S.button('rp-print', 'Print or save as PDF', '') + S.button('rp-csv', 'Export CSV') + (alone ? '' : '<button type="button" class="bp-btn soft" data-go="' + route + '">All reports</button>') + '</div><div class="st-ref" id="rp-ref"></div><div id="rp-list"></div>', '', 'reports'));
          ['find', 'cat', 'status', 'part'].concat(vendors ? ['vendor'] : []).filter(k => $('rp-' + k)).forEach(k => { $('rp-' + k).oninput = () => { f[k] = $('rp-' + k).value; S.draw(); }; });
          if (now.days) ['from', 'to'].forEach(k => { $('rp-' + k).onchange = () => { const v = $('rp-' + k).value; if (!v) return; f[k] = v; if ($('rp-month')) $('rp-month').value = ''; if (f.from > f.to) { f[k === 'from' ? 'to' : 'from'] = v; $('rp-from').value = f.from; $('rp-to').value = f.to; } S.draw(); }; });
          if ($('rp-month')) $('rp-month').onchange = () => { const m = $('rp-month').value; if (!m) return; f.from = $('rp-from').value = m + '-01'; f.to = $('rp-to').value = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).toISOString().slice(0, 10); S.draw(); };
          $('rp-print').onclick = () => { if (ready()) P.show(paper()); };
          $('rp-csv').onclick = () => { if (!ready()) return; const s = sections(), heads = Array.from(new Set(s.flatMap(x => x.heads))); W.csv(reference() + '_' + now.title.replace(/[^A-Za-z]+/g, '_'), [['Section', r => r.part]].concat(heads.map(h => [h, r => r[h] === undefined ? '' : r[h]])), s.flatMap(x => x.rows.map(r => Object.assign({ part: x.title }, Object.fromEntries(x.heads.map((h, i) => [h, r[i]])))))); };
        },
        draw: () => {
          if (!now) return; if (now.server) fetchRows(now);
          $('rp-ref').innerHTML = '<b>' + esc(reference()) + '</b><span>' + esc(made()) + '</span><span>' + esc(about()) + '</span>';
          $('rp-list').innerHTML = (got.more ? '<div class="bp-note warn">These days hold ' + num(got.more) + ' more rows than fit. Choose fewer days.</div>' : '') + sections().map(table).join('') + (now.foot ? '<p class="bp-muted">' + esc(now.foot) + '</p>' : '');
        }
      };
    };
    return { f: f, section: section, say: say, fromServer: fromServer, inCat: inCat, inDays: inDays, name: name, uom: uom, screen: screen };
  }

  // ---------------------------------------------------------------- R04 Procurement and goods receipt
  const WAY = ['Ordered', 'Part received'], STEP = { Open: 'Open', Enquiry: 'Vendors asked' }, ASK = { '': () => true, Open: r => r.status === 'Open', Enquiry: r => r.status === 'Enquiry', way: r => WAY.includes(r.status), late: r => K.ASKED.includes(r.status) && isLate(r.neededBy), Received: r => r.status === 'Received' };
  const ORDER = { '': () => true, Open: o => O.UNSENT.includes(o.status), Enquiry: () => false, way: o => Q.ON_THE_WAY.includes(o.status), late: o => Q.isLate(o), Received: o => o.status === 'Received' || o.status === 'Closed' };
  /**
   * E: the engine. live(table): the records. prices: this portal may see what an order costs.
   * Before the Purchase Portal is open there are no orders, and the report says so.
   */
  function procurement(E, live, prices) {
    const f = E.f, section = E.section, code = id => id ? [id, E.name(id)] : ['', ''], running = r => K.ASKED.includes(r.status), days = d => Math.round((Date.parse(C.todayIndia()) - Date.parse(d)) / 86400000), old = r => days(r.date) > 0 ? days(r.date) + (days(r.date) === 1 ? ' day' : ' days') : 'Today', state = r => STEP[r.status] || r.status;
    const vendor = {}, open = () => B.records.purchaseOpen || live('Purchase_Orders').length > 0; const vendorName = id => (vendor[id] || {}).name || id || '';
    const NUM = l => l.slice().sort((a, b) => String(b.orderId || b.requirementId || '').localeCompare(String(a.orderId || a.requirementId || '')));
    function make() {
      live('Vendors').forEach(v => { vendor[v.vendorId] = v; });
      const buying = open(), orders = {}, lines = {}, lineOf = {}, decided = {}, all = !f.status, rfq = {}, mine = {}, known = {}, of = o => lines[o.orderId] || [];
      live('Purchase_Orders').forEach(o => { if (o.orderId) orders[o.orderId] = o; }); live('Purchase_Order_Lines').forEach(l => { lineOf[l.lineId] = l; (lines[l.orderId] = lines[l.orderId] || []).push(l); }); live('Rfqs').forEach(r => { rfq[r.rfqId] = r; });
      live('Gate_Acceptance').forEach(a => { decided[a.gateRef] = true; }); const gate = Q.atGate(live('Material_Inward'), decided);
      const more = r => Object.values(rfq).filter(q => q.rfqId !== r.rfqId && q.date === rfq[r.rfqId].date && (q.lines || []).some(l => l[0] === r.itemId)).length, others = r => { const n = more(r); return n ? ' and ' + n + (n === 1 ? ' more vendor' : ' more vendors') : ''; };   // one enquiry goes to each vendor
      const from = r => orders[r.orderId] ? orders[r.orderId].vendorId : (rfq[r.rfqId] || {}).vendorId || '';
      const requests = NUM(live('Purchase_Requirements').concat(live('Site_Requests').map(r => Object.assign({ reason: 'For ' + r.department + (r.person ? ', asked by ' + r.person : '') }, r))).filter(r => r.requirementId && E.inCat(r.itemId) && (E.inDays(r.date) || running(r)) && ASK[f.status](r) && (!f.vendor || from(r) === f.vendor)));
      requests.forEach(r => { mine[r.itemId] = known[r.requirementId] = true; });
      const list = NUM(Object.values(orders).filter(o => (E.inDays(o.date) || !Q.FINAL.includes(o.status)) && ORDER[f.status](o) && (!f.vendor || o.vendorId === f.vendor) && (!f.cat || of(o).some(l => E.inCat(l.itemId))))), isIn = {}; list.forEach(o => { isIn[o.orderId] = true; });
      const offers = live('Quotes').filter(q => mine[q.itemId] && (q.vendorRates || []).some(v => v && v.rate > 0 && (!f.vendor || v.vendorId === f.vendor)));
      const out = [
        section('ask', 'Purchase requests', ['Requirement', 'Date', 'Code', 'Item', 'To buy', 'Unit', 'Reason', 'Needed by', 'Request to vendors', 'Running for', 'State'], requests.map(r => [r.requirementId, P.dmy(r.date)].concat(code(r.itemId), [num(r.qty), r.uom, r.reason + (r.note ? ': ' + r.note : ''), running(r) ? dueText(r.neededBy) : P.dmy(r.neededBy), r.rfqId ? r.rfqId + (rfq[r.rfqId] ? ', ' + P.dmy(rfq[r.rfqId].date) + (rfq[r.rfqId].vendor ? ', ' + rfq[r.rfqId].vendor + others(r) : '') : '') : '', running(r) ? old(r) : '', state(r) + (r.orderId ? ', ' + r.orderId : '')])), 'No request fits these filters.'),
        buying ? section('approve', 'Approvals', ['Order', 'Revision', 'Vendor', 'State', 'Approved by', 'Approved on'].concat(prices ? ['Total (\u20b9)', 'Above the lowest (\u20b9)', 'Reason for the vendor or the quotes', 'Comment of Admin'] : []), list.map(o => [o.orderId, o.revision ? num(o.revision) : '', vendorName(o.vendorId), O.UNSENT.includes(o.status) ? { Draft: 'Not sent to Admin yet', 'With Admin': 'With Admin for approval', Returned: 'Returned for a change' }[o.status] : o.approvedAt ? 'Approved' : o.status, o.approvedBy, dmy(o.approvedAt)].concat(prices ? [money(o.total), o.aboveLowest ? money(o.aboveLowest) : '', [o.after ? 'Bought before the order was made' : '', o.vendorReason, o.quoteReason].filter(Boolean).join('. '), o.comment] : [])), 'No order fits these filters.') : E.say('approve', 'Approvals', 'No approval is recorded. Approvals come with the Purchase Portal, which is not open yet.'),
        section('quotes', 'Quotations and vendor comparison', ['Quote', 'Code', 'Item', 'Unit', 'First vendor (\u20b9)', 'Second vendor (\u20b9)', 'Third vendor (\u20b9)', 'Lowest (\u20b9)', 'Lowest from', 'GST %', 'State'], offers.map(q => { const v = q.vendorRates, low = K.lowest(q, null), one = x => x && x.rate > 0 ? (x.name ? x.name + ': ' : '') + money(x.rate) : ''; return [q.quoteId].concat(code(q.itemId), [E.uom(q.itemId), one(v[0]), one(v[1]), one(v[2]), money(low && low.rate), low ? v[low.vendor].name || 'Vendor ' + (low.vendor + 1) : '', figure(q.gst), q.status === 'Ordered' ? 'Marked as ordered' : q.status]); }), 'No vendor rate is entered for these requests.'),
        buying ? section('orders', 'Purchase orders', ['Order', 'Date', 'Kind', 'Vendor', 'Code', 'Item', 'Quantity', 'Unit'].concat(prices ? ['Rate (\u20b9)', 'GST %', 'Amount (\u20b9)'] : [], ['Requirement', 'Sent on', 'Due', 'State']), list.flatMap(o => of(o).filter(l => !f.cat || E.inCat(l.itemId)).map(l => [o.orderId, P.dmy(o.date), o.kind, vendorName(o.vendorId), l.itemId, l.itemId ? E.name(l.itemId) : l.description, num(l.qty), l.unit].concat(prices ? [money(l.rate), figure(l.gst), money(Q.lineSum(l, '').amount)] : [], [l.requirementId, dmy(o.sentAt), Q.ON_THE_WAY.includes(o.status) ? dueText(o.requiredBy) : P.dmy(o.requiredBy), o.after ? (o.status === 'Received' ? 'Made after purchase' : o.status + ', made after purchase') + ', bill ' + o.after.billNo + ' of ' + P.dmy(o.after.billDate) : o.status]))), 'No order fits these filters.') : E.say('orders', 'Purchase orders', 'No order number is recorded. Orders come with the Purchase Portal, which is not open yet. Until then "Ordered" means that Store marked the quote as ordered.'),
        E.fromServer('came', 'receipts', 'Goods received (GRN)', ['Receipt', 'Accepted on', 'Gate entry', 'Gate date', 'Order', 'Code', 'Item', 'Quantity', 'Unit', 'Requirement', 'Return of challan', 'Remark', 'By'], r => { const l = lineOf[r.orderLineId]; return [r.acceptanceId, when(r.time), r.gateRef, P.dmy(r.date), l ? l.orderId : ''].concat(code(r.itemId), [num(r.qty), E.uom(r.itemId), r.requirementId, r.challan, (r.status === 'Corrected' ? 'Corrected. ' : '') + (r.reason || ''), r.operator]); }, 'Nothing was accepted in these days.', r => { const l = lineOf[r.orderLineId], o = l && orders[l.orderId]; return (!f.vendor || !!o && o.vendorId === f.vendor) && (all || known[r.requirementId] || !!l && isIn[l.orderId]); }),
        buying ? section('wait', 'Pending deliveries', ['Order', 'Vendor', 'Code', 'Item', 'Ordered', 'Accepted', 'At the Gate', 'Still to come', 'Unit', 'Due', 'State'], list.filter(o => Q.ON_THE_WAY.includes(o.status)).flatMap(o => of(o).filter(l => Q.open(l, 0) > 0 && (!f.cat || E.inCat(l.itemId))).map(l => [o.orderId, vendorName(o.vendorId), l.itemId, l.itemId ? E.name(l.itemId) : l.description, num(l.qty), some(l.accepted), some(gate[l.lineId]), num(Q.open(l, gate[l.lineId])), l.unit, dueText(o.requiredBy), o.status])), 'No delivery is still to come.')
          : section('wait', 'Pending deliveries', ['Requirement', 'Code', 'Item', 'Ordered', 'Arrived', 'Still to come', 'Unit', 'Quote', 'Needed by', 'State'], requests.filter(r => WAY.includes(r.status)).map(r => [r.requirementId].concat(code(r.itemId), [num(r.qty), some(r.received), num(K.toCome(r)), r.uom, r.quoteId, dueText(r.neededBy), state(r)])), 'No ordered item is still to come.')
      ];
      if (buying && prices) {
        const bill = b => (!f.vendor || b.vendorId === f.vendor) && (!f.status && !f.cat || isIn[b.orderId]), bills = {}; live('Vendor_Bills').forEach(b => { bills[b.billId] = b; });
        out.push(section('bills', 'Vendor bills', ['Entry', 'Bill', 'Bill date', 'Vendor', 'Order', 'The vendor asks (\u20b9)', 'Passed (\u20b9)', 'Advance (\u20b9)', 'Paid (\u20b9)', 'Left to pay (\u20b9)', 'Due', 'State'], live('Vendor_Bills').filter(b => bill(b) && (E.inDays(b.billDate) || b.status !== 'Paid')).sort((a, b) => a.billDate < b.billDate ? 1 : -1).map(b => [b.billId, b.billNo, P.dmy(b.billDate), vendorName(b.vendorId), b.orderId, money(b.total), money(b.passed), b.advance ? money(b.advance) : '', b.paid ? money(b.paid) : '', Q.owed(b) ? money(Q.owed(b)) : '', b.dueDate && !Q.paidUnnoted(b) ? Q.payable(b) ? dueText(b.dueDate) : P.dmy(b.dueDate) : '', (Q.paidUnnoted(b) ? 'Paid, details to add' : b.status) + (b.reason ? ': ' + b.reason : '') + (Q.noTaxInvoice(b) ? '. Tax invoice missing' : '')]), 'No bill fits these filters.'),
          section('pays', 'Payments and advances', ['Payment', 'Date', 'Vendor', 'Order', 'For', 'Amount (\u20b9)', 'TDS (\u20b9)', 'Method', 'Bank reference'], live('Vendor_Payments').filter(p => bill(p) && E.inDays(p.date)).sort((a, b) => a.date < b.date ? 1 : -1).map(p => [p.paymentId, P.dmy(p.date), vendorName(p.vendorId), p.orderId, p.kind === 'Advance' ? 'Advance' : 'Bill ' + ((bills[p.billId] || {}).billNo || p.billId), money(p.amount), p.tds ? money(p.tds) : '', p.method, p.reference || (p.method === 'Cash' ? '' : 'Not yet')]), 'No payment in these days.'));
      }
      return out;
    }
    const PARTS = [['ask', 'Purchase requests'], ['approve', 'Approvals'], ['quotes', 'Quotations and comparison'], ['orders', 'Purchase orders'], ['came', 'Goods received'], ['wait', 'Pending deliveries']];
    return { id: 'procurement', code: 'R04', cats: D.BUY_CATEGORIES, group: 'Purchasing', title: 'Procurement & Goods Receipt Report', text: 'Purchase requests, quotations with the comparison of vendors, approvals, orders, goods received and pending deliveries' + (prices ? ', bills and payments' : ''), wide: true, days: true, server: ['receipts'], parts: () => PARTS.concat(prices && open() ? [['bills', 'Vendor bills'], ['pays', 'Payments and advances']] : []), status: [['Open', 'Not asked yet'], ['Enquiry', 'Vendors asked'], ['way', 'Ordered, still to come'], ['late', 'Late'], ['Received', 'Received']], foot: 'A request, an order or a bill that is still running stands here whatever its date is.' + (prices ? ' Amounts of single lines are without GST. Totals of orders, bills and payments hold it.' : ''), make: make,
      vendors: () => open() ? live('Vendors').filter(v => v.vendorId).sort((a, b) => a.name.localeCompare(b.name)).map(v => [v.vendorId, v.name]) : null };
  }
  B.reports = { engine: engine, procurement: procurement, day: day, dmy: dmy, money: money, figure: figure, some: some, signed: signed, isLate: isLate, dueText: dueText, ASK: ASK };
})(self);
