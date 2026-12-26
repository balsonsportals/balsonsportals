/* BALSONS v2027 Store Portal: goods and work of purchase orders. Store sees the order number, the vendor and what is still open, and never a price: the server does not send one. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, R = B.records, U = B.ui, W = B.work, P = B.docs, S = B.shell, T = B.store, C = root.BALSONS_CHECKS, Q = root.BALSONS_PURCHASE, O = B.orders;
  const esc = B.paper.esc, $ = U.$, tag = W.tag, live = S.live, card = S.card, num = S.num, round = n => Math.round(n * 1000) / 1000;

  let memo = null; X.on('records', () => { memo = null; });
  /** The orders with their lines, what stands at the Gate for each line, and the names of the vendors. */
  function known() {
    if (memo) return memo;
    const decided = {}, lines = {}, order = {}, vendor = {}; live('Gate_Acceptance').forEach(a => { decided[a.gateRef] = true; }); live('Vendors').forEach(v => { vendor[v.vendorId] = v.name; });
    live('Purchase_Order_Lines').filter(l => l.status !== 'Cancelled').sort((a, b) => a.line - b.line).forEach(l => { (lines[l.orderId] = lines[l.orderId] || []).push(l); });
    live('Purchase_Orders').forEach(o => { order[o.orderId] = o; });
    return memo = { order: order, lines: lines, line: Object.fromEntries(Object.values(lines).flat().map(l => [l.lineId, l])), gate: Q.atGate(live('Material_Inward'), decided), name: id => vendor[id] || id || '' };
  }
  const work = o => O.isWork(o), coming = () => Object.values(known().order).filter(o => Q.ON_THE_WAY.includes(o.status)).sort((a, b) => (a.requiredBy || '9').localeCompare(b.requiredBy || '9'));
  const due = o => !o.requiredBy ? '' : Q.isLate(o) ? tag('bad', 'Late, ' + P.dmy(o.requiredBy)) : esc(P.dmy(o.requiredBy)), first = l => l.description.split(',')[0], unit = l => ' ' + esc(l.unit);
  /** Store may still accept or refuse this Gate entry on its order. */
  const onOrder = m => m.way === 'In' && !!m.orderLineId && !!known().line[m.orderLineId];

  // ---------------------------------------------------------------- Goods that the Gate has entered, one card for each order
  const typed = {}, value = (m, k, start) => typed[m.ref] && typed[m.ref][k] !== undefined ? typed[m.ref][k] : start;
  const lineOf = m => known().line[m.orderLineId];
  /** Goods outside the Store list: Store counts and accepts them, and no stock changes. */
  const others = () => live('Buy_Items').filter(t => t.itemId && t.status === 'Active'), other = id => C.isOther(id), otherName = id => (live('Buy_Items').find(t => t.itemId === id) || {}).name || id;
  function row(m, may) {
    const l = lineOf(m), got = l.accepted || 0, left = C.stillOpen(l, 0), v = value(m, 'qty', m.qty), n = C.clean({ type: 'n' }, String(v)), less = !(n === m.qty), t = T.item(l.itemId) || {};
    return '<li data-ref="' + esc(m.ref) + '"><span class="st-thumb">' + (t.itemId ? T.face(t) : '') + '</span><div><b>' + esc(first(l)) + '</b><br><span class="bp-muted">' + (other(l.itemId) ? '<span class="bp-num">' + esc(l.itemId) + '</span>, not kept in the stock, ' : l.itemId ? T.code(l.itemId) + ', ' : '') + 'ordered ' + num(l.qty) + unit(l) + (got ? ', accepted before ' + num(got) : '') + ', still open <b>' + num(left) + '</b></span><br><span class="bp-num">' + esc(m.ref) + '</span></div>' +
      '<div class="st-came"><span>The Gate wrote <b>' + num(m.qty) + '</b>' + unit(l) + '</span>' + (may ? '<label>Accepted <input data-k="qty" inputmode="decimal" autocomplete="off" value="' + esc(v) + '" aria-label="Accepted quantity of ' + esc(first(l)) + '"> ' + esc(l.unit) + '</label>' : '') + '</div>' +
      (may ? '<label class="st-why"' + (less ? '' : ' hidden') + '><span>Why is it less than the Gate wrote? <span class="bp-need" aria-hidden="true">*</span></span><input data-k="why" maxlength="200" autocomplete="off" value="' + esc(value(m, 'why', '')) + '" placeholder="Damaged, wrong item, wrong count"></label>' : '') + '</li>';
  }
  /** The decision about one entry, or an error that names it. */
  function decision(m) {
    const l = lineOf(m), n = C.clean({ type: 'n' }, String(value(m, 'qty', m.qty)).trim()), why = String(value(m, 'why', '')).trim(), bad = t => { throw X.fail('BAD_INPUT', first(l) + ': ' + t); };
    if (typeof n !== 'number' || n < 0) bad('enter the quantity that you accept, or 0.'); if (n > m.qty) bad('the Gate wrote ' + num(m.qty) + ' ' + l.unit + '. Not more can be accepted.'); if (n < m.qty && !why) bad('write why it is less than the Gate wrote.');
    return ['Gate_Acceptance', 'create', n === m.qty ? { gateRef: m.ref } : n ? { gateRef: m.ref, status: 'Corrected', itemId: l.itemId, qty: n, reason: why } : { gateRef: m.ref, status: 'Rejected', reason: why }];
  }
  function drawGoods(el, entries) {
    const may = T.keeps(), groups = []; entries.forEach(m => { const g = groups.find(x => x[0] === m.orderId); if (g) g[1].push(m); else groups.push([m.orderId, [m]]); });
    const html = groups.map(([id, list]) => { const o = known().order[id] || { orderId: id };
      return '<section class="bp-card st-goods" data-order="' + esc(id) + '"><div class="ad-cardhead"><h2>Goods of an order: ' + esc(known().name(o.vendorId)) + '</h2>' + (o.requiredBy && Q.isLate(o) ? tag('bad', 'Late') : tag('warn', 'To accept')) + '</div><p class="bp-muted">Order <span class="bp-num">' + esc(id) + '</span>' + (o.requiredBy ? ', needed by ' + esc(P.dmy(o.requiredBy)) : '') + '. Count the goods. What you do not accept stays open on the order, and Purchase sees your reason.</p><ul class="st-lines">' + list.map(m => row(m, may)).join('') + '</ul>' + (may ? '<div class="bp-msg" role="alert"></div><button type="button" class="bp-btn">' + (list.every(m => other(lineOf(m).itemId)) ? 'Accept the goods' : 'Accept and post the stock') + '</button>' : '') + '</section>'; }).join('');
    if (el.dataset.html === html) return;
    const at = document.activeElement && el.contains(document.activeElement) ? [document.activeElement.closest('[data-ref]').dataset.ref, document.activeElement.dataset.k] : null;
    el.dataset.html = html; el.innerHTML = html; T.showFaces(el); el.querySelectorAll('button[data-face]').forEach(b => { b.onclick = () => T.showPicture(T.item(b.dataset.face)); });
    if (at) { const li = Array.from(el.querySelectorAll('[data-ref]')).find(x => x.dataset.ref === at[0]), i = li && li.querySelector('[data-k="' + at[1] + '"]'); if (i) i.focus(); }
    el.querySelectorAll('[data-k]').forEach(i => { i.oninput = () => { const li = i.closest('[data-ref]'), m = entries.find(x => x.ref === li.dataset.ref); (typed[m.ref] = typed[m.ref] || {})[i.dataset.k] = i.value; if (i.dataset.k === 'qty') li.querySelector('.st-why').hidden = C.clean({ type: 'n' }, i.value.trim()) === m.qty; }; });
    el.querySelectorAll('.st-goods').forEach(box => { const b = box.querySelector('.bp-btn'), msg = box.querySelector('.bp-msg'), list = entries.filter(m => m.orderId === box.dataset.order); if (b) b.onclick = () => { msg.textContent = ''; let all; try { all = list.map(decision); } catch (e) { msg.textContent = e.message; return; } S.busy(b, async () => { const a = await T.many(all, all.length === 1 ? 'entry decided' : 'entries decided'); list.forEach(m => { delete typed[m.ref]; }); delete el.dataset.html; return a.text; }); }; });
  }

  // ---------------------------------------------------------------- What is still to come, and work that was done here or at the vendor
  const openRows = () => coming().flatMap(o => (known().lines[o.orderId] || []).map(l => ({ recordId: l.recordId, order: o, line: l, gate: known().gate[l.lineId] || 0, left: C.stillOpen(l, known().gate[l.lineId]) }))).filter(x => x.left > 0 || x.gate > 0);
  function drawComing(el) {
    W.grid(el, { table: 'Purchase_Order_Lines', rows: openRows(), page: 20, empty: 'No order is on the way.', cols: [{ name: 'orderId', label: 'Order', html: x => '<span class="bp-num">' + esc(x.order.orderId) + '</span><br>' + esc(known().name(x.order.vendorId)) }, { name: 'description', label: 'Item', html: x => other(x.line.itemId) ? '<span class="bp-num">' + esc(x.line.itemId) + '</span><br>' + (work(x.order) ? '<b>' + esc(x.line.description) + '</b>' : esc(first(x.line))) : x.line.itemId ? T.itemCell(x.line.itemId) + (work(x.order) ? '<br><b>' + esc(x.line.description) + '</b>' : '') : esc(first(x.line)) }, { name: 'qty', label: 'Ordered', num: true, html: x => num(x.line.qty) + unit(x.line) }, { name: 'accepted', label: 'Accepted', num: true, html: x => num(x.line.accepted || 0) + (x.gate ? '<br><span class="bp-muted">' + num(x.gate) + ' at the Gate</span>' : '') }, { name: 'open', label: 'Still open', num: true, html: x => '<b>' + num(round(x.left + x.gate)) + '</b>' }, { name: 'requiredBy', label: 'Needed by', html: x => due(x.order) }],
      actions: x => work(x.order) && T.keeps() ? [['Work is done', workDone]] : [] });
  }
  function workDone(x) {
    const l = x.line, code = X.uid(), left = C.stillOpen(l, 0);
    U.openWindow('Work is done', '<form><p><b>' + esc(l.description) + '</b><br><span class="bp-muted">Order ' + esc(l.orderId) + ', ' + esc(known().name(x.order.vendorId)) + '. Ordered ' + num(l.qty) + unit(l) + (l.accepted ? ', confirmed before ' + num(l.accepted) : '') + '.</span></p><p>Look at the work first. Purchase may pay the bill only for what you confirm. The stock does not change here.</p><div class="bp-two">' + U.field('wd-qty', 'Done in all', { value: num(round((l.accepted || 0) + left)), hint: 'In ' + l.unit + ', at most ' + num(l.qty) }) + U.field('wd-note', 'Note', { required: false, max: 200, hint: x.order.kind === 'Service' ? 'For example the days or the number of trips you counted.' : 'For example the number of the test certificate.' }) + '</div><div class="bp-msg" role="alert"></div><button class="bp-btn" type="submit">Confirm the work</button></form>', box => {
      const f = box.querySelector('form'); U.onSubmit(f, f.querySelector('.bp-msg'), async () => {
        const n = C.clean({ type: 'n' }, U.val('wd-qty').replace(/,/g, '')); if (typeof n !== 'number' || n < 0 || n > l.qty) throw X.fail('BAD_INPUT', 'Enter 0 to ' + num(l.qty) + '.');
        await S.direct('workDone', { code: code, recordId: l.recordId, qty: n, note: U.val('wd-note') }); U.closeWindow(true); U.toast('The work is confirmed. Purchase sees it at once.');
      });
    });
  }
  Object.assign(T, { others: others, otherCell: id => '<span class="bp-num">' + esc(id) + '</span><br>' + esc(otherName(id)), onOrder: onOrder, orderOf: a => (a.orderLineId && known().line[a.orderLineId] || {}).orderId || '', drawGoods: drawGoods, drawComing: drawComing, coming: () => openRows().length, orderText: m => m.orderId ? 'Order ' + m.orderId : m.noOrder ? 'Without an order' : '' });
})(self);
