/* BALSONS v2027 Purchase Portal: the menu, the search and the start of the page. */
(function (root) {
  'use strict';
  const B = root.BALSONS, U = B.ui, W = B.work, S = B.shell, T = B.buy, Q = root.BALSONS_PURCHASE, live = S.live;
  /** What was scanned: an order opens at once, a tool opens its quotes. c: { type, id } */
  function scanned(c) {
    const o = c.type === 'order' && T.order(c.id); if (o) S.run('order:' + o.recordId); else if (c.type === 'tool' && T.item(c.id)) S.run('quotes:' + c.id); else U.toast('Purchase has no page for this code.');
  }
  S.start({
    portal: 'purchase',
    menu: [['', [['Dashboard', 'home', 'home']]],
      ['Buying', [['Requirements', 'needs', 'paper'], ['Enquiries', 'rfqs', 'ask'], ['Compare quotes', 'quotes', 'chart'], ['Purchase orders', 'orders', 'cart']]],
      ['Receive and pay', [['Deliveries', 'deliveries', 'truck'], ['Scan bills', 'readbills', 'paper'], ['Vendor bills', 'bills', 'check'], ['Payments due', 'pay', 'money']]],
      ['Records', [['Vendors', 'vendors', 'people'], ['Goods and services', 'others', 'box'], ['Spending', 'spending', 'chart'], ['Reports', 'reports', 'print'], ['Learned rules', 'rules', 'check']]],
      ['Set-up and log', [['Activity log', 'log', 'clock', 'purchase'], ['Backup', 'data', 'vault', 'purchase'], ['Admin Portal', 'index.html', 'home', 'admin'], ['Device check', 'check.html', 'check']], 'gear'], ['', [['Manual & Help/FAQ', 'help', 'ask']]]],
    quick: [['Home', 'home', 'home'], ['Orders', 'orders', 'cart'], ['Scan', '!scan', 'qr'], ['Bills', 'bills', 'check']], parents: { order: 'orders', neworder: 'orders', newrequest: 'others', bill: 'bills', readbill: 'readbills', vendor: 'vendors' },
    find: { text: 'Search order, vendor, bill, item', run: t => {
      const has = (...v) => W.matches(t, ...v), n = T.now();
      return n.orders.filter(o => has(o.orderId, T.vendorName(o.vendorId))).slice(0, 7).map(o => ({ title: T.numberOf(o), text: T.vendorName(o.vendorId) + ', ' + T.contents(o) + ', ' + o.status, open: () => S.run('order:' + o.recordId) })).concat(
        n.vendors.filter(v => has(v.vendorId, v.name, v.phone, v.gstin)).slice(0, 5).map(v => ({ title: v.name, text: 'Vendor' + (v.goods ? ', ' + v.goods : ''), open: () => S.run('vendor:' + v.vendorId) })),
        n.bills.filter(b => has(b.billNo, b.billId)).slice(0, 5).map(b => ({ title: 'Bill ' + b.billNo, text: T.vendorName(b.vendorId) + ', ' + b.status, open: () => S.run('bill:' + b.recordId) })),
        n.tools.filter(x => x.itemId && has(x.itemId, x.name, x.spec)).slice(0, 6).map(x => ({ title: x.name, text: x.itemId + ', compare the quotes', open: () => S.run('quotes:' + x.itemId) })),
        n.needs.filter(r => has(r.requirementId)).slice(0, 4).map(r => ({ title: r.requirementId, text: (r._other ? 'Request for ' : 'Requirement of ') + T.itemName(r.itemId) + ', ' + r.status, open: () => { S.run('needs:'); setTimeout(() => { const f = U.$('nd-find'); if (f) { f.value = r.requirementId; S.draw(); } }, 80); } })),
        live('Rfqs').filter(r => r.rfqId && has(r.rfqId)).slice(0, 4).map(r => ({ title: r.rfqId, text: 'Enquiry to ' + (r.vendor || 'several vendors') + ', ' + S.plural(r.lines.length, 'item'), open: () => S.run('rfqs') })));
    } },
    scan: scanned, scanDirect: c => c.type === 'order' && !!T.order(c.id),
    everyDraw: () => {
      const n = T.now(), open = n.orders.filter(o => !Q.FINAL.includes(o.status)), late = open.filter(o => Q.isLate(o)).length, wrong = n.bills.filter(b => T.unlike(b) || T.unchecked(b) && T.critical(b).length).length, due = T.payDue(), over = due.filter(b => b.dueDate < T.today()).length;
      S.badge('needs', n.needs.filter(T.SHOW.todo).length); S.badge('orders', late || open.filter(o => ['Approved', 'Returned'].includes(o.status)).length, late > 0); S.badge('deliveries', T.noOrder().length); S.badge('bills', wrong || n.bills.filter(T.unchecked).length, wrong > 0); S.badge('pay', over || due.filter(b => b.dueDate <= Q.addDays(T.today(), Q.WARN_DAYS)).length + T.toNote().length, over > 0); S.badge('readbills', T.papersWaiting()); S.badge('rules', T.isBuyer() ? 0 : n.rules.filter(r => r.status === 'Proposed').length);
    }
  });
})(self);
