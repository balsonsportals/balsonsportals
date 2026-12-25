/* Device check. It proves on each device that the shared core works. Seats whose portal is not built yet land here. */
(function (root) {
  'use strict';
  const B = root.BALSONS, S = B.storage, X = B.session, R = B.records, U = B.ui, D = root.BALSONS_DICTIONARY, cfg = root.BALSONS_CONFIG;
  const esc = B.paper.esc, $ = id => document.getElementById(id);
  const mb = n => (n / 1048576).toFixed(n > 1e8 ? 0 : 1) + ' MB';

  /** Why this browser does not keep the page files: what it says itself, or the file that could not be loaded. */
  async function whyNotStored() {
    let reg; try { reg = await navigator.serviceWorker.register('sw.js'); } catch (e) { return 'This browser refused to store them (' + e.name + ': ' + e.message + '). Use Chrome or Edge.'; }
    const w = reg.installing || reg.waiting || reg.active;
    if (!w) return 'The browser gave no reason. Use Chrome or Edge.';
    if (w.state === 'installing') await new Promise(ok => { w.addEventListener('statechange', ok, { once: true }); setTimeout(ok, 15000); });
    if (w.state !== 'redundant') return w.state === 'installing' ? 'They are still being loaded. Stay online for a minute and check again.' : 'They were loaded just now. Press Check again.';
    const list = Object.keys(JSON.parse((await (await fetch('sw.js')).text()).match(/const FILES = (\{[^]*?\});/)[1]));
    for (const f of list) { try { const r = await fetch(f, { cache: 'reload' }); if (!r.ok) return f + ' could not be loaded (' + r.status + ').'; } catch (e) { return f + ' could not be loaded (' + e.message + ').'; } }
    return 'A new version was published a few minutes ago and is not complete on the servers yet. Check again in 10 minutes. If it stays like this, use Chrome or Edge.';
  }

  const TESTS = [
    ['Page files kept for offline use', async () => {
      if (!('serviceWorker' in navigator)) throw new Error('This browser cannot open the portal without internet. Use Chrome or Edge.');
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(ok => setTimeout(ok, 15000))]);
      if (!reg) throw new Error('The files are not stored. ' + await whyNotStored());
      const names = (await caches.keys()).filter(k => k.includes(reg.scope));
      const n = (await (await caches.open(names[names.length - 1])).keys()).length;
      return n + ' files stored, version ' + cfg.version;
    }],
    ['Entries survive a restart', async () => {
      const k = 'check-' + X.uid();
      await S.set(k, 'kept'); const back = await S.get(k); await S.del(k);
      if (back !== 'kept') throw new Error('The browser did not keep a test value.');
      const sp = await S.space();
      if (sp.nearlyFull) throw new Error('This device is nearly full. Free some space.');
      return sp.limit ? mb(sp.used) + ' used of ' + mb(sp.limit) + ' allowed' : 'Storage works';
    }],
    ['Private data is encrypted on this device', async () => {
      const box = await S.seal({ name: 'Secret test name' }), text = new TextDecoder().decode(box.data);
      if (text.includes('Secret') || (await S.unseal(box)).name !== 'Secret test name') throw new Error('The encryption test failed.');
      return 'A test value was locked and opened again';
    }],
    ['Connection to the database', async () => {
      const t = performance.now(), r = await X.post({ action: 'ping' }, 30000);
      if (r.environment !== cfg.environment) throw new Error('The database belongs to ' + r.environment + '.');
      return 'Answer in ' + ((performance.now() - t) / 1000).toFixed(1) + ' seconds, gateway ' + r.version;
    }],
    ['Clock of this device', async () => {
      const r = await X.post({ action: 'ping' }, 30000), off = Math.round((Date.now() - r.time) / 1000);
      if (Math.abs(off) > 180) throw new Error('The clock is wrong by ' + Math.round(Math.abs(off) / 60) + ' minutes. Set date and time to automatic.');
      return 'Correct';
    }],
    ['QR codes', async () => {
      const el = document.createElement('div'), value = B.qr.text('tool', 'HF-010');
      B.qr.draw(el, value, 240);
      const c = document.createElement('canvas'); c.width = c.height = 300;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 300, 300); x.drawImage(el.querySelector('canvas'), 30, 30);
      const read = await B.qr.fromImage(new File([await new Promise(ok => c.toBlob(ok))], 'qr.png', { type: 'image/png' }));
      if (read !== value) throw new Error('A test code was drawn but could not be read.');
      return 'A test code was drawn and read';
    }]
  ];
  async function runTests() {
    $('run').disabled = true;
    $('tests').innerHTML = TESTS.map((t, i) => '<li id="t' + i + '"><b>' + esc(t[0]) + '</b><span class="bp-tag">Checking</span></li>').join('');
    let failed = 0;
    for (let i = 0; i < TESTS.length; i++) {
      let ok = true, text;
      try { text = await TESTS[i][1](); } catch (e) { ok = false; failed++; text = e.message; }
      $('t' + i).innerHTML = '<b>' + esc(TESTS[i][0]) + '</b><span class="bp-tag ' + (ok ? 'ok">Passed' : 'bad">Failed') + '</span><span class="bp-muted">' + esc(text) + '</span>';
    }
    $('run').disabled = false;
    return failed;
  }

  async function health() {
    try {
      const h = await X.call('health');
      const line = (k, v) => '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>';
      const job = n => { const j = h.jobs.find(x => x.job === n); return j ? (j.result === 'OK' ? 'Done ' : 'FAILED ') + B.paper.when(j.lastRun) + (j.result === 'OK' ? '' : ': ' + j.detail) : 'Not run yet'; };
      $('health').innerHTML = line('Environment', h.environment + ', gateway ' + h.gateway) + line('Backup', job('Backup')) + line('Digest e-mail', job('Digest')) + line('Google storage', mb(h.storageUsed) + ' of ' + mb(h.storageLimit) + (h.storageWarning ? '. MORE THAN 80% USED' : '')) + line('Audit log', h.auditRows + ' rows') + line('Changes saved', h.records.map(r => D.LABEL[r.department] + ' ' + r.changes).join(', '));
    } catch (e) { $('cloud-msg').textContent = e.message; }
  }
  const cloudButton = (id, fn) => { $(id).onclick = async () => { $(id).disabled = true; $('cloud-msg').textContent = 'Working\u2026'; try { $('cloud-msg').textContent = await fn(); } catch (e) { $('cloud-msg').textContent = e.message; } $(id).disabled = false; health(); }; };
  async function verifyAudit() {
    let r = { next: 1 };
    while (r.next) { r = await X.call('checkAudit', { from: r.next }, 300000); if (!r.intact) return 'The audit log is broken at row ' + r.brokenAt + ' of ' + r.rows + '.'; }
    return 'The audit log is complete: ' + r.rows + ' rows checked.';
  }

  function drawWho() { const me = X.me(); if (me) $('who').textContent = D.LABEL[me.seat] + ' seat, ' + me.operator + ' on duty' + (me.mode === D.MODES[me.seat][0] ? '' : ', ' + me.mode + ' mode'); }
  function drawVisitors() {
    if ($('practice').hidden) return;
    const list = R.list('Visitors').sort((a, b) => String(b.timeIn).localeCompare(String(a.timeIn))).slice(0, 8);
    $('visitors').innerHTML = list.map(v => '<li><span class="bp-num">' + esc(v.passNo || 'No number yet') + '</span> <b>' + esc(v.name) + '</b> ' + (v._refused ? '<span class="bp-tag bad">Not accepted</span>' : v._waiting ? '<span class="bp-tag warn">Waiting to send</span>' : '<span class="bp-tag ok">Saved</span>') + '<br><span class="bp-muted">' + esc(v.company ? v.company + ', ' : '') + 'to see ' + esc(v.host) + ', ' + esc(B.paper.when(v.timeIn)) + '</span></li>').join('');
  }

  B.start({ portal: 'check', ready: me => {
    $('env').textContent = cfg.environment; if (cfg.environment === 'TEST') $('env').classList.add('warn');
    drawWho(); X.on('changed', drawWho); X.on('entered', drawWho);
    $('run').onclick = runTests; $('install').onclick = U.install;
    $('paper').onclick = () => B.paper.print('<h1>BALSONS test print</h1><p>This page proves that printing works on this device: ₹ 1,234.50, हिन्दी, 58.4 × 88.9 mm (the ID card).</p><div style="box-sizing:border-box;width:58.4mm;height:88.9mm;border:1px solid #003B47;padding:4mm">This box is 58.4 mm wide and 88.9 mm high (2.3 x 3.5 inches). Measure it with a ruler. If it is smaller, set the scale to 100% in the print window.</div>', { reference: 'TEST-' + X.uid().slice(0, 8).toUpperCase(), title: 'Test page' });
    if (me.seat === 'admin') { $('cloud').hidden = false; health(); cloudButton('audit', verifyAudit); cloudButton('backup', async () => { const r = await X.call('runBackup', {}, 360000); return 'Backup finished: ' + r.files.length + ' databases copied.'; }); }
    if (cfg.environment === 'TEST' && (me.seat === 'admin' || me.seat === 'gate')) {
      $('practice').hidden = false;
      $('fields').innerHTML = U.field('v-name', 'Visitor name') + U.field('v-company', 'Company', { required: false }) + U.field('v-host', 'Person to meet') + U.field('v-phone', 'Mobile', { required: false, type: 'tel', max: 14 });
      const form = $('visitor');
      U.onSubmit(form, form.querySelector('.bp-msg'), async () => {
        const r = await R.save('Visitors', 'create', { name: U.val('v-name'), company: U.val('v-company'), host: U.val('v-host'), phone: U.val('v-phone'), timeIn: new Date(X.now()).toISOString() });
        form.reset(); U.toast(U.outcome(r, 'The visitor'));
      });
      X.on('records', drawVisitors); drawVisitors();
    }
    runTests();
  } });
})(self);
