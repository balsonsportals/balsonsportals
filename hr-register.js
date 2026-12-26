/* BALSONS v2027 worker registration. The page can only send. It never asks the server for a stored record, and it needs no sign-in.
 * Without internet the form stays on this phone, in the storage of this page, until the server has confirmed it or the person deletes it. */
(function (root) {
  'use strict';
  var D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, TEXT = root.BALSONS_FORM_TEXT, cfg = root.BALSONS_CONFIG, doc = document;
  var CONSENT = '2027-1', NEEDED = ['name', 'father', 'dob', 'phone', 'emergency', 'address', 'trade', 'aadhaar', 'bank', 'account', 'ifsc'], FILES_NEEDED = ['photo', 'aadhaar', 'bank'];
  var PARTS = { personal: ['name', 'father', 'dob', 'gender', 'blood', 'phone', 'emergency', 'address'], trade: ['trade', 'dept', 'site', 'qualification', 'certName', 'certExpiry', 'agency', 'workOrder', 'supervisor'], identity: ['aadhaar', 'pan', 'uan', 'esic', 'bank', 'account', 'ifsc'] };
  var lang = new URLSearchParams(location.search).get('lang'), T, files = {}, signed = false, dirty = false, busy = false;
  var OFFERED = Object.keys(TEXT).filter(function (l) { return !cfg.languages || cfg.languages.indexOf(l) !== -1; });   // config/live.json can name fewer languages
  if (OFFERED.indexOf(lang) === -1) lang = 'en';
  var $ = function (id) { return doc.getElementById(id); };
  var esc = function (s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var code = function () { return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); };

  // ---------------------------------------------------------------- The form
  function field(name, label, o) {
    o = o || {}; var same = ' id="' + name + '" name="' + name + '" aria-describedby="' + name + '-m"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (NEEDED.indexOf(name) === -1 ? '' : ' aria-required="true"');
    return '<div class="f"><label for="' + name + '">' + esc(label) + '</label>' + (o.options ? '<select' + same + '>' + o.options.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[1]) + '</option>'; }).join('') + '</select>' : o.long ? '<textarea' + same + ' maxlength="400"></textarea>' : '<input' + same + ' type="' + (o.type || 'text') + '" maxlength="' + (o.max || 120) + '" autocomplete="off"' + (o.num ? ' inputmode="numeric"' : '') + (o.caps ? ' autocapitalize="characters"' : '') + '>') + '<span class="bad" id="' + name + '-m" role="alert"></span></div>';
  }
  function fileField(kind, label) { return '<div class="f"><span class="lab">' + esc(label) + '</span><div class="row"><label class="b">' + esc(kind === 'photo' ? T.btnUploadPhoto : '+ JPG / PNG / PDF') + '<input type="file" data-kind="' + kind + '" accept="image/*' + (kind === 'photo' ? '' : ',application/pdf') + '" aria-label="' + esc(label) + '"></label><span class="got" id="got-' + kind + '"></span></div><span class="bad" id="file-' + kind + '-m" role="alert"></span></div>'; }
  function draw(keep) {
    T = TEXT[lang]; doc.documentElement.lang = lang; doc.title = T.formTitle; $('title').textContent = T.formTitle; $('sub').textContent = T.formSub;
    var dept = [['', T.optSelect]].concat(D.WORK_DEPARTMENTS.map(function (d) { return [d, d]; }));
    $('main').innerHTML = '<div id="wait"></div><section><div class="langs">' + OFFERED.map(function (l) { return '<button type="button" lang="' + l + '" data-lang="' + l + '" aria-pressed="' + (l === lang) + '">' + esc(TEXT[l]['native']) + '</button>'; }).join('') + '</div></section><form id="form" novalidate>' +
      '<section><h2>' + esc(T.sec1Title) + '</h2>' + [['Monthly', T.catMonthly, T.catMonthlyDesc], ['Daily', T.catDaily, T.catDailyDesc], ['Contract', T.catContract, T.catContractDesc]].map(function (c, i) { return '<label class="cat"><input type="radio" name="wanted" value="' + c[0] + '"' + (i ? '' : ' checked') + '><span><b>' + esc(c[1]) + '</b>' + esc(c[2]) + '</span></label>'; }).join('') + '<div id="agency-box" hidden>' + field('agency', T.lblContractor, { ph: T.phContractor }) + '<div class="two">' + field('workOrder', T.lblWorkOrder, { ph: T.phWorkOrder, max: 80 }) + field('supervisor', T.lblContractorSup, { type: 'tel', max: 20 }) + '</div></div></section>' +
      '<section><h2>' + esc(T.sec2Title) + '</h2><img class="face" id="face" alt="" hidden>' + fileField('photo', T.photoLabel) + field('name', T.lblName, { ph: T.phName }) + field('father', T.lblFather, { ph: T.phFather }) + '<div class="two">' + field('dob', T.lblDob, { type: 'date' }) + field('gender', T.lblGender, { options: [['', T.optSelect], ['Male', T.optMale], ['Female', T.optFemale], ['Other', T.optOther]] }) + field('blood', T.lblBlood, { options: [['', T.optSelect]].concat(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(function (b) { return [b, b]; })) }) + field('phone', T.lblPhone, { type: 'tel', ph: T.digits, max: 16 }) + '</div>' + field('emergency', T.lblEmergency, { ph: T.phEmergency }) + field('address', T.lblAddress, { long: true, ph: T.phAddress }) + '</section>' +
      '<section><h2>' + esc(T.sec3Title) + '</h2>' + field('trade', T.lblRole, { ph: T.phRole }) + '<div class="two">' + field('dept', T.lblDept, { options: dept }) + field('site', T.lblSite, { ph: T.phSite }) + field('qualification', T.lblQual, { ph: T.phQual }) + field('certName', T.lblCertType, { ph: T.phCertType }) + field('certExpiry', T.lblCertDue, { type: 'date' }) + '</div></section>' +
      '<section><h2>' + esc(T.sec4Title) + '</h2><div class="two">' + field('aadhaar', T.lblAadhaar, { num: true, max: 16, ph: 'XXXX XXXX XXXX' }) + field('pan', T.lblPan, { caps: true, max: 12, ph: 'ABCDE1234F' }) + field('uan', T.lblUan, { num: true, max: 16, ph: T.phUan }) + field('esic', T.lblEsic, { num: true, max: 20, ph: T.phEsic }) + field('bank', T.lblBankName, { ph: T.phBankName }) + field('account', T.lblBankAcc, { num: true, max: 24, ph: T.phBankAcc }) + field('ifsc', T.lblIfsc, { caps: true, max: 14 }) + '</div></section>' +
      '<section><h2>' + esc(T.sec5Title) + '</h2>' + fileField('aadhaar', T.lblFileAadhaar) + fileField('pan', T.lblFilePan) + fileField('bank', T.lblFileBank) + fileField('cert', T.lblFileCert) + '</section>' +
      '<section><h2>' + esc(T.sec6Title) + '</h2><div class="note"><b>' + esc(T.useTitle) + '</b><br>' + esc(T.useText) + '</div><label class="tick f"><input type="checkbox" id="consent" aria-describedby="consent-m"><span>' + esc(T.agree) + '<br>' + esc(T.declaration) + '</span></label><span class="bad" id="consent-m" role="alert"></span><span class="lab" id="sig-l">' + esc(T.lblSig) + ' *</span><canvas id="sig" role="img" aria-labelledby="sig-l"></canvas><span class="bad" id="signature-m" role="alert"></span><button type="button" id="sig-no">' + esc(T.btnClearSig) + '</button></section>' +
      '<div class="note no" id="msg" role="alert" hidden></div><button class="main" type="submit" id="send" style="width:100%">' + esc(T.btnSubmit) + '</button></form>';
    if (keep) Object.keys(keep).forEach(function (n) { if (n === 'wanted') { var r = doc.querySelector('[name=wanted][value="' + keep[n] + '"]'); if (r) r.checked = true; } else if (n === 'consent') $('consent').checked = keep[n]; else if ($(n)) $(n).value = keep[n]; });
    if (!keep) signed = false;
    wire(); Object.keys(files).forEach(shown); showWaiting();
  }
  function typed() { var o = { wanted: doc.querySelector('[name=wanted]:checked').value, consent: $('consent').checked }; Object.keys(PARTS).forEach(function (p) { PARTS[p].forEach(function (n) { o[n] = $(n).value; }); }); return o; }
  function wire() {
    Array.prototype.forEach.call(doc.querySelectorAll('[data-lang]'), function (b) { b.onclick = function () { if (busy) return; var keep = typed(), ink = signed ? $('sig').toDataURL() : ''; lang = b.dataset.lang; draw(keep); if (ink) { var i = new Image(); i.onload = function () { $('sig').getContext('2d').drawImage(i, 0, 0, $('sig').clientWidth, $('sig').clientHeight); }; i.src = ink; } doc.querySelector('[data-lang="' + lang + '"]').focus(); }; });
    var agency = function () { $('agency-box').hidden = doc.querySelector('[name=wanted]:checked').value !== 'Contract'; }; Array.prototype.forEach.call(doc.querySelectorAll('[name=wanted]'), function (r) { r.onchange = agency; }); agency();
    Array.prototype.forEach.call(doc.querySelectorAll('[data-kind]'), function (i) { i.onchange = function () { if (i.files[0]) take(i.dataset.kind, i.files[0]); i.value = ''; }; });
    $('form').oninput = function (e) { dirty = true; if (e.target.id && $(e.target.id + '-m')) { $(e.target.id + '-m').textContent = ''; e.target.removeAttribute('aria-invalid'); } };
    $('form').onsubmit = function (e) { e.preventDefault(); submit(); };
    pad();
  }
  /** The signature is drawn with a finger, a pen or the mouse. */
  function pad() {
    var c = $('sig'), k = Math.min(2, root.devicePixelRatio || 1), x = c.getContext('2d'), on = false; c.width = c.clientWidth * k; c.height = c.clientHeight * k; x.scale(k, k); x.lineWidth = 2.4; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#0B1F3A';
    var at = function (e) { var r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.onpointerdown = function (e) { on = true; try { c.setPointerCapture(e.pointerId); } catch (x2) { /* an older browser */ } x.beginPath(); x.moveTo.apply(x, at(e)); };
    c.onpointermove = function (e) { if (!on) return; x.lineTo.apply(x, at(e)); x.stroke(); signed = true; dirty = true; $('signature-m').textContent = ''; }; c.onpointerup = c.onpointercancel = function () { on = false; };
    $('sig-no').onclick = function () { x.clearRect(0, 0, c.width, c.height); signed = false; };
  }

  // ---------------------------------------------------------------- Files. Pictures are made smaller on the phone.
  function shown(kind) { var g = $('got-' + kind); if (!g) return; g.innerHTML = files[kind] ? '\u2713 ' + esc(T.attachedPrefix) + ' ' + Math.round(files[kind].length * 0.75 / 1024) + ' KB <button type="button" data-no="' + kind + '" style="min-height:40px;padding:4px 10px">' + esc(T.remove) + '</button>' : ''; if (kind === 'photo') { $('face').hidden = !files.photo; if (files.photo) $('face').src = files.photo; } var b = g.querySelector('button'); if (b) b.onclick = function () { delete files[kind]; shown(kind); }; }
  function take(kind, file) {
    var bad = $('file-' + kind + '-m'), done = function (data) { files[kind] = data; dirty = true; bad.textContent = ''; shown(kind); }, no = function () { bad.textContent = T.tooBig; };
    bad.textContent = '';
    if (file.type === 'application/pdf' && kind !== 'photo') { if (file.size > 1.5 * 1048576) { no(); return; } var r = new FileReader(); r.onload = function () { done(r.result); }; r.onerror = no; r.readAsDataURL(file); return; }
    var url = URL.createObjectURL(file), i = new Image();
    i.onerror = function () { URL.revokeObjectURL(url); no(); };
    i.onload = function () {
      var c = doc.createElement('canvas'), x = c.getContext('2d'), w = i.naturalWidth, h = i.naturalHeight;
      if (kind === 'photo') { var cw = Math.min(w, h * 5 / 6), ch = cw * 6 / 5; c.width = 360; c.height = 432; x.fillStyle = '#fff'; x.fillRect(0, 0, 360, 432); x.drawImage(i, (w - cw) / 2, (h - ch) / 3, cw, ch, 0, 0, 360, 432); }
      else { var k = Math.min(1, 1200 / Math.max(w, h)); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); }
      URL.revokeObjectURL(url); done(c.toDataURL('image/jpeg', 0.8));
    };
    i.src = url;
  }

  // ---------------------------------------------------------------- Checks and sending
  function mark(bad) {
    var first = null;
    Array.prototype.forEach.call(doc.querySelectorAll('#form .bad'), function (m) { m.textContent = ''; }); Array.prototype.forEach.call(doc.querySelectorAll('[aria-invalid]'), function (i) { i.removeAttribute('aria-invalid'); });
    Object.keys(bad).forEach(function (n) { var m = $((n.indexOf('file-') === 0 ? n : n) + '-m'); if (!m) return; m.textContent = bad[n]; if ($(n)) $(n).setAttribute('aria-invalid', 'true'); if (!first || m.compareDocumentPosition(first) & 4) first = m; });
    if (first) { var f = first.parentElement.querySelector('input, select, textarea, canvas'); (f || first).scrollIntoView({ block: 'center' }); if (f && f.focus) f.focus({ preventScroll: true }); }
    return !!first;
  }
  function submit() {
    if (busy) return;
    var v = typed(), bad = {}, form = { code: code(), at: new Date().toISOString(), language: lang, consentVersion: CONSENT, consent: true, personal: {}, trade: { wanted: v.wanted }, identity: {}, files: {} };
    Object.keys(PARTS).forEach(function (p) { PARTS[p].forEach(function (n) {
      var f = D.field('Employees', n), x = f ? C.clean(f, v[n]) : String(v[n]).trim();
      if (n === 'phone') x = String(x).replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
      if (x === '' && NEEDED.indexOf(n) !== -1) bad[n] = T.need; else if (f && x !== '' && C.problem(f, x)) bad[n] = T.check;
      if (v.wanted === 'Contract' || ['agency', 'workOrder', 'supervisor'].indexOf(n) === -1) form[p][n] = x;
    }); });
    var year = Number(String(form.personal.dob).slice(0, 4)), now = new Date().getFullYear(); if (!bad.dob && (year < 1930 || year > now - 14)) bad.dob = T.check;
    if (v.wanted === 'Contract' && !form.trade.agency) bad.agency = T.need;
    FILES_NEEDED.forEach(function (k) { if (!files[k]) bad['file-' + k] = T.need; }); if (!signed) bad.signature = T.need; if (!v.consent) bad.consent = T.need;
    if (mark(bad)) { say(T.fix); return; }
    Object.keys(files).forEach(function (k) { form.files[k] = files[k]; }); form.files.signature = $('sig').toDataURL('image/png');
    send(form, true);
  }
  function say(t, kind) { var m = $('msg'); if (!m) return; m.hidden = !t; m.className = 'note ' + (kind || 'no'); m.textContent = t || ''; }
  function post(form) {
    return new Promise(function (ok) {
      if (!cfg.gateway) { ok({ away: true }); return; }
      var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 180000);
      fetch(cfg.gateway, { method: 'POST', body: JSON.stringify(Object.assign({}, form, { action: 'register' })), redirect: 'follow', credentials: 'omit', signal: stop.signal }).then(function (r) { return r.text(); }).then(function (t) { ok(JSON.parse(t)); }).catch(function () { ok({ away: true }); }).then(function () { clearTimeout(timer); });
    });
  }
  /** Sends one form. fresh: it was just filled in, and its fields are still on the screen. */
  function send(form, fresh) {
    busy = true; var b = $('send'); if (b) b.disabled = true; if (fresh) say(T.sending, 'warn');
    return store('put', form).catch(function () {}).then(function () { return post(form); }).then(function (r) {
      busy = false; if (b) b.disabled = false;
      if (r.ok) { dirty = false; return store('delete', form.code).catch(function () {}).then(function () { finished(form, r.regId); }); }
      if (r.fields && fresh) { return store('delete', form.code).catch(function () {}).then(function () { var bad = {}; Object.keys(r.fields).forEach(function (n) { bad[$(n) ? n : 'file-' + n] = T.check; }); mark(bad); say(T.fix); }); }
      dirty = false;
      if (r.fields) { finished(form, '', T.fix); return; }
      finished(form, '', r.away ? T.waitText : T.fail);
    });
  }

  // ---- Forms that wait on this phone
  function store(what, value) {
    return new Promise(function (ok, no) {
      var o = indexedDB.open('balsons-registration-' + cfg.environment, 1); o.onupgradeneeded = function () { o.result.createObjectStore('forms', { keyPath: 'code' }); }; o.onerror = function () { no(o.error); };
      o.onsuccess = function () { var t = o.result.transaction('forms', what === 'getAll' ? 'readonly' : 'readwrite'), q = t.objectStore('forms')[what](value); t.oncomplete = function () { o.result.close(); ok(q.result); }; t.onerror = t.onabort = function () { o.result.close(); no(t.error); }; };
    });
  }
  function showWaiting() {
    store('getAll').then(function (l) {
      var w = $('wait'); if (!w || !l.length) return;
      w.innerHTML = l.map(function (f, i) { return '<div class="note warn"><b>' + esc(T.waitTitle) + ': ' + esc(f.personal.name) + '</b><div class="row" style="margin-top:8px"><button type="button" class="main" data-s="' + i + '">' + esc(T.sendNow) + '</button><button type="button" data-f="' + i + '">' + esc(T.forget) + '</button></div></div>'; }).join('');
      w.onclick = function (e) { var b = e.target.closest('button'); if (!b || busy) return; b.disabled = true; if (b.dataset.s !== undefined) send(l[b.dataset.s], false); else store('delete', l[b.dataset.f].code).then(function () { w.innerHTML = ''; showWaiting(); }); };
    }).catch(function () {});
  }
  function sendWaiting() { if (busy || dirty || !cfg.gateway || navigator.onLine === false) return; store('getAll').then(function (l) { if (l.length && !busy && !dirty) send(l[0], false); }).catch(function () {}); }

  // ---------------------------------------------------------------- Receipt
  /** no: why the form was not sent. The person must see clearly whether HR has it. */
  function finished(form, regId, no) {
    var p = form.personal, last = function (s) { return s ? 'XXXX ' + String(s).slice(-4) : ''; };
    $('main').innerHTML = '<section><div class="note ' + (no ? 'warn' : 'yes') + '" role="status"><h2 id="res" tabindex="-1">' + esc(no ? T.waitTitle : T.successTitle) + '</h2>' + (no ? '<p>' + esc(no) + '</p>' : '<p>' + esc(T.refIdLabel) + '<br><span class="big">' + esc(regId) + '</span></p><p>' + esc(T.msgSynced) + '</p>') + '</div><div class="row">' + (no ? '<button type="button" class="main" id="again">' + esc(T.sendNow) + '</button>' : '') + '<button type="button" id="save">' + esc(T.btnDownloadPkg) + '</button><button type="button" id="print">' + esc(T.btnPrintReceipt) + '</button>' + (no ? '<button type="button" id="forget">' + esc(T.forget) + '</button>' : '') + '<button type="button" id="other">' + esc(T.btnRegAnother) + '</button></div></section>' +
      '<section id="copy"><h2>' + esc(T.formTitle) + ' ' + esc(regId || T.waitTitle) + '</h2><img src="' + esc(form.files.photo) + '" alt=""><dl>' + [[T.lblName, p.name], [T.lblFather, p.father], [T.lblDob, p.dob], [T.lblPhone, p.phone], [T.lblAddress, p.address], [T.lblRole, form.trade.trade], [T.lblAadhaar, last(form.identity.aadhaar)], [T.lblBankAcc, last(form.identity.account)]].map(function (x) { return '<dt>' + esc(x[0].replace(' *', '')) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl><p>' + esc(T.agree) + ' ' + esc(T.declaration) + '</p><img src="' + esc(form.files.signature) + '" alt=""><p>' + esc(new Date(form.at).toLocaleString('en-IN')) + '</p></section>';
    $('res').focus(); root.scrollTo(0, 0);
    if (no) { $('again').onclick = function () { $('again').disabled = true; $('again').textContent = T.sending; send(form, false); }; $('forget').onclick = function () { store('delete', form.code).catch(function () {}).then(fresh); }; }
    $('save').onclick = function () { var a = doc.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ system: 'BALSONS v2027', kind: 'registration', form: form })], { type: 'application/json' })); a.download = 'BALSONS_registration_' + p.name.replace(/[^A-Za-z0-9]+/g, '_') + '.json'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); };
    $('print').onclick = function () { root.print(); }; $('other').onclick = fresh;
  }
  function fresh() { files = {}; signed = false; dirty = false; draw(); root.scrollTo(0, 0); }

  root.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  root.addEventListener('online', sendWaiting);
  draw(); sendWaiting();
})(self);
