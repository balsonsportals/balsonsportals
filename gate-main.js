/* BALSONS v2027 Main Gate Portal: the menu, the search, the scanner and the start of the page. */
(function (root) {
  'use strict';
  const B = root.BALSONS, X = B.session, U = B.ui, W = B.work, S = B.shell, G = B.gate, num = S.num;
  /** What a scanned code opens. */
  function scanned(c) {
    const m = G.now();
    if (c.type === 'worker') G.workerWindow(c.id);
    else if (c.type === 'material') { const r = m.inward.concat(m.outward).find(x => x.ref === c.id); if (G.fillOpen(c)) return; if (r) G.openEntry(/^IN/.test(c.id) ? 'Material_Inward' : 'Material_Outward', r.recordId); else U.toast(G.missing(/^IN/.test(c.id) ? 'Material_Inward' : 'Material_Outward', 'ref', c.id)); }
    else if (c.type === 'tool') { if (G.fillOpen(c)) return; const t = m.tool[c.id]; if (!t) { U.toast(c.id + ' is not in the Store list on this device.'); return; } choose(t); }
    else if (c.type === 'challan') { const r = B.records.find('Challans', 'ref', c.id); if (r) S.run('challan:' + r.recordId); else U.toast(c.id + ' is not on this device.'); }
    else if (c.type === 'order') { if (!G.fillOpen(c)) S.run('inward:order=' + c.id); }
    else if (/^VIS-/.test(c.id)) G.visitorWindow(c.id);
    else if (/^LN-/.test(c.id)) U.scan(c.id);
    else { const p = m.passes.find(x => x.passId === c.id), ch = p && m.challans.find(x => x.passId === p.passId); if (ch) S.run('challan:' + ch.recordId); else if (p && p.status === 'At gate') S.run('newchallan:pass=' + p.passId); else U.toast(p ? c.id + ': ' + p.status : c.id + ' is not on this device.'); }
  }
  const choose = t => U.openWindow(t.name, '<p><span class="bp-num">' + B.paper.esc(t.itemId) + '</span>, counted in ' + B.paper.esc(t.uom) + '</p><p>Does it come in or go out?</p><div class="bp-row">' + S.button('t-in', 'Comes in', '') + S.button('t-out', 'Goes out', '') + '</div>', () => { ['in', 'out'].forEach(x => { U.$('t-' + x).onclick = () => { U.closeWindow(true); S.run(x + 'ward:item=' + t.itemId); }; }); });
  S.start({
    portal: 'gate',
    menu: [['', [['Dashboard', 'home', 'home']]], ['Material', [['Inward', 'inward', 'in'], ['Outward', 'outward', 'out'], ['Challans', 'challans', 'paper'], ['New challan', 'newchallan', 'plus']]],
      ['People and vehicles', [['Worker check-in', 'workers', 'badge'], ['Visitors', 'visitors', 'person'], ['Contractors', 'contractors', 'people'], ['Vehicles', 'vehicles', 'truck'], ['Who is inside', 'inside', 'sites']]], ['', [['Reports', 'reports', 'chart']]],
      ['Set-up', [['Working mode', '!mode', 'gear', 'gate'], ['Backup and reserved numbers', 'data', 'box', 'gate'], ['Admin Portal', 'index.html', 'home', 'admin'], ['Device check', 'check.html', 'check']], 'gear'], ['', [['Manual & Help/FAQ', 'help', 'ask']]]],
    quick: [['Home', 'home', 'home'], ['Challans', 'challans', 'paper'], ['Scan', '!scan', 'qr'], ['Workers', 'workers', 'badge']], parents: { challan: 'challans' },
    find: { text: 'Search challan, material, person, vehicle', run: t => {
      const m = G.now(), has = (...v) => W.matches(t, ...v), newest = l => S.newest(l, 'createdAt');
      return newest(m.challans.filter(c => has(c.ref, c.vehicle, (c.receiver || {}).name, c.items.map(i => i.description).join(' ')))).slice(0, 4).map(c => ({ title: c.ref || 'Challan, no number yet', text: ((c.receiver || {}).name || '') + ', ' + c.status, open: () => S.run('challan:' + c.recordId) })).concat(
        [['Material_Inward', m.inward], ['Material_Outward', m.outward]].flatMap(x => newest(x[1].filter(r => has(r.ref, r.description, r.party, r.vehicle, r.itemCode))).slice(0, 4).map(r => ({ title: r.description, text: (r.ref || 'No number yet') + ', ' + num(r.qty) + ' ' + r.unit + ', ' + r.party, open: () => G.openEntry(x[0], r.recordId) }))),
        Object.values(m.worker).filter(w => has(w.empId, w.name)).slice(0, 4).map(w => ({ title: w.name, text: w.empId + ', ' + (w.dept || 'worker'), open: () => G.workerWindow(w.empId) })),
        newest(m.visitors.filter(v => v.passNo && has(v.passNo, v.name, v.company))).slice(0, 3).map(v => ({ title: v.name, text: v.passNo + ', visitor, ' + v.status, open: () => G.visitorWindow(v.passNo) })),
        newest(m.vehicles.filter(v => has(v.vehicle, v.driver))).slice(0, 3).map(v => ({ title: v.vehicle, text: (v.driver || 'Vehicle') + ', ' + v.status, open: () => { S.run('vehicles'); setTimeout(() => { if (U.$('c-type')) { U.$('c-find').value = v.vehicle; S.draw(); } }, 80); } })));
    } },
    scan: scanned, scanDirect: c => c.type === 'worker' || (c.type === 'pass' && /^VIS-/.test(c.id)),
    everyDraw: () => { const m = G.now(); S.badge('challans', G.late().length, true); S.badge('newchallan', m.passes.filter(p => p.status === 'At gate').length); S.badge('inside', G.inside(m.moves.concat(m.visitors)).filter(G.stale).length, true); S.badge('vehicles', G.inside(m.vehicles).filter(G.stale).length, true); }
  });
})(self);
