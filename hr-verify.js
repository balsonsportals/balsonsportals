/* BALSONS v2027 public check of an ID card. It shows four facts and nothing else. Everything more needs a sign-in in the HR Portal. */
(function (root) {
  'use strict';
  var cfg = root.BALSONS_CONFIG, main = document.getElementById('main'), m = (new URLSearchParams(location.search).get('c') || '').toUpperCase().match(/^(BHLS-OR-[MDC]-\d{3,})\.([A-Z0-9]{6})$/);
  var el = function (tag, text, kind) { var e = document.createElement(tag); if (text) e.textContent = text; if (kind) e.className = kind; return e; };
  function show(kind, title, hindi, lines, r) {
    var s = el('section'), n = el('div', '', 'note ' + kind); n.setAttribute('role', 'status'); n.appendChild(el('div', title, 'big')); var h = el('div', hindi); h.lang = 'hi'; n.appendChild(h); s.appendChild(n);
    if (r) { var dl = el('dl'); [['Name', r.name], ['Employee ID', r.empId], ['Department', r.dept || '\u2014'], ['Card status', r.status]].forEach(function (x) { dl.appendChild(el('dt', x[0])); dl.appendChild(el('dd', x[1])); }); s.appendChild(dl); }
    lines.forEach(function (t) { s.appendChild(el('p', t)); });
    var row = el('div', '', 'row'), a;
    if (!r && m && kind === 'warn') { a = el('button', 'Try again', 'main'); a.onclick = check; row.appendChild(a); }
    if (r) { a = el('a', 'HR or Admin: open the full record', 'b'); a.href = 'hr.html#worker:' + encodeURIComponent(r.empId); row.appendChild(a); }
    s.appendChild(row); main.replaceChildren(s);
  }
  var LOST = 'If you found this card, please return it to the site office.';
  function check() {
    if (!m) { show('no', 'This is not a card code', 'यह कार्ड का कोड नहीं है', ['Scan the QR code on the front of the ID card. Cards of the older portal can be checked by HR.']); return; }
    if (!cfg.gateway) { show('warn', 'Not open yet', 'अभी चालू नहीं है', []); return; }
    fetch(cfg.gateway, { method: 'POST', body: JSON.stringify({ action: 'verify', id: m[1], check: m[2] }), redirect: 'follow', credentials: 'omit' }).then(function (r) { return r.json(); }).then(function (r) {
      if (!r.ok) { show('warn', 'The card could not be checked', 'कार्ड की जाँच नहीं हो सकी', [r.error || '']); return; }
      if (!r.found) { show('no', 'Not a valid card', 'यह कार्ड मान्य नहीं है', ['No card with this code is known. Please inform the site office.']); return; }
      if (r.status === 'Valid') show('yes', 'Valid card', 'कार्ड मान्य है', ['Compare the photo on the card with the person.', LOST], r); else if (r.status === 'On hold') show('warn', 'Card on hold', 'कार्ड रोका गया है', ['Please ask the site office before you admit this person.', LOST], r); else show('no', 'Card not valid', 'कार्ड मान्य नहीं है', ['Do not admit this person with this card.', LOST], r);
    }).catch(function () { show('warn', 'No connection', 'इंटरनेट नहीं है', ['The card can only be checked with internet.']); });
  }
  check();
})(self);
