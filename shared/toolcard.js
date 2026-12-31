/* BALSONS v2027 tool card: what a person sees after the QR code of a tool was scanned. The public page tool.html and the Scan window of every portal draw the same card.
 * It gets a plain list of facts and knows no records, so it can show nothing that it was not given. */
(function (root) {
  'use strict';
  const esc = v => String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const day = d => { const m = String(d || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? Number(m[3]) + ' ' + MONTHS[m[2] - 1] + ' ' + m[1] : ''; };
  const ICON = {
    ok: '<path d="M5 13l4 4L19 7"/>', warn: '<path d="M12 8v5"/><path d="M12 17v.01"/><path d="M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
    no: '<path d="M8.2 2.5h7.6l5.7 5.7v7.6l-5.7 5.7H8.2l-5.7-5.7V8.2z"/><path d="M15 9l-6 6"/><path d="M9 9l6 6"/>', info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5"/><path d="M12 8v.01"/>'
  };
  /** The line that decides whether the tool may be used: [kind, English, Hindi, more]. An item out of use comes before its certificate. cert is '' when this seat does not receive the certificate. */
  function state(t) {
    if (t.status === 'Cancelled') return ['no', 'Not in the BALSONS list any more', 'यह औज़ार अब सूची में नहीं है', 'Do not use it before you have asked the Store.'];
    if (t.status !== 'Active') return ['no', 'Out of use at the moment', 'यह औज़ार अभी उपयोग में नहीं है', 'Do not use it. Ask the Store.'];
    return {
      expired: ['no', 'DO NOT USE. Certificate expired', 'इस्तेमाल न करें। प्रमाणपत्र की तारीख निकल चुकी है', 'Expired on ' + day(t.certDueDate) + '. Give it to the Store.'],
      missing: ['warn', 'Certificate date not known', 'प्रमाणपत्र की तारीख पता नहीं है', 'Ask the Store before you use it.'],
      soon: ['warn', 'Certificate ends soon', 'प्रमाणपत्र जल्द खत्म होगा', 'Valid until ' + day(t.certDueDate) + '.' + (t.certNo ? ' Compare the certificate number with the tag on the tool.' : '')],
      valid: ['ok', 'Certificate valid', 'प्रमाणपत्र मान्य है', 'Valid until ' + day(t.certDueDate) + '.' + (t.certNo ? ' Compare the certificate number with the tag on the tool.' : '')],
      none: ['info', 'In use. No test certificate needed', 'उपयोग में है। जाँच प्रमाणपत्र ज़रूरी नहीं', '']
    }[t.cert] || ['info', 'In use. Ask the Store about the certificate', 'उपयोग में है। प्रमाणपत्र के लिए स्टोर से पूछें', ''];
  }
  const rows = list => '<dl>' + list.filter(x => x[1] !== '' && x[1] !== undefined && x[1] !== null).map(x => '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>').join('') + '</dl>';
  /** t: { itemId, name, category, spec, status, cert, certNo, agency, certDueDate }. o: own (the store's photo as an address), typical (see store-photos.js), more ([title, [[label, value]]] for a signed-in seat), note (false leaves out the note for a finder). */
  function html(t, o) {
    o = o || {}; const s = state(t), x = o.typical, tested = t.cert && t.cert !== 'none';
    return '<article class="tc tc-' + s[0] + '"><div class="tc-top"><span><img src="icons/logo.png" alt="BALSONS"></span><p>Difficult we do easily impossible takes little time...!</p></div><div class="tc-band">BALSONS TOOL</div>' +
      '<div class="tc-state" role="status"><svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[s[0]] + '</svg><div><b>' + esc(s[1]) + '</b><span lang="hi">' + s[2] + '</span>' + (s[3] ? '<small>' + esc(s[3]) + '</small>' : '') + '</div></div>' +
      '<div class="tc-photo" data-letters="' + esc(String(t.itemId).split('-')[0]) + '">' + picture(t, o) + '</div>' +
      '<div class="tc-name"><span class="tc-id">' + esc(t.itemId) + '</span><h2>' + esc(t.name) + '</h2>' + (t.spec ? '<p>' + esc(t.spec) + '</p>' : '') + '</div>' +
      '<div class="tc-facts">' + rows([['Category', t.category], ['Certificate no', tested ? t.certNo || 'Not entered' : ''], ['Tested by', tested ? t.agency : ''], ['Certificate until', tested ? day(t.certDueDate) || 'Not entered' : '']]) + '</div>' +
      (o.more ? '<div class="tc-facts tc-more"><h3>' + esc(o.more[0]) + '</h3>' + rows(o.more[1]) + '</div>' : '') +
      (o.note === false ? '' : '<div class="tc-note"><b>Property of BALSONS HEAVY LIFT &amp; SHIFT</b>If you found this tool, please return it to the Store at the JTRWF Project site.<span lang="hi">यह औज़ार मिले तो कृपया JTRWF साइट के स्टोर में लौटाएँ।</span></div>') +
      '<div class="tc-foot">BALSONSHEAVYLIFT.COM</div></article>' +
      (x && !o.own ? '<p class="tc-by">Typical picture: ' + esc(x.title) + '. Your tool can look different. ' + (x.page ? 'Photo: ' + esc(x.by) + ', ' + esc(x.licence) + ', background removed. <a href="' + esc(x.page) + '" target="_blank" rel="noopener noreferrer">Source</a>' : 'This is a drawing, not a photo.') + '</p>' : '');
  }
  function picture(t, o) {
    if (o.own) return '<img src="' + esc(o.own) + '" alt="Photo of ' + esc(t.itemId) + '">';
    return o.typical ? '<img src="' + esc(o.typical.file) + '" alt="Typical picture: ' + esc(o.typical.title) + '"><i>Typical picture</i>' : plain(t.itemId);
  }
  const plain = id => '<div class="tc-none"><b>' + esc(String(id).split('-')[0]) + '</b><span>No picture yet</span></div>';
  /** Puts the card into the element. A picture that cannot be loaded gives way to the letters of the tool number. */
  function show(el, t, o) {
    el.innerHTML = html(t, o);
    const img = el.querySelector('.tc-photo img'); if (img) img.onerror = () => { el.querySelector('.tc-photo').innerHTML = plain(t.itemId); const by = el.querySelector('.tc-by'); if (by) by.remove(); };
  }
  const api = { html: html, show: show, state: state, day: day };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.BALSONS_TOOLCARD = api;
})(typeof globalThis === 'object' ? globalThis : this);
