/* BALSONS v2027 public tool card. The QR code of a tool opens it in any phone. It shows what stands on the tool itself: number, name, size, picture and certificate.
 * Stock, bin, prices, vendors, notes and the person who holds the tool never reach this page. They need a sign-in in the Store Portal. */
(function (root) {
  'use strict';
  const cfg = root.BALSONS_CONFIG, K = root.BALSONS_TOOLCARD, main = document.getElementById('main'), m = (new URLSearchParams(location.search).get('t') || '').toUpperCase().match(/^([A-Z]{2,6}-\d{3,})\.([A-Z0-9]{8})$/);
  const FRAME = '<article class="tc"><div class="tc-top"><span><img src="icons/logo.png" alt="BALSONS"></span></div><div class="tc-band">BALSONS TOOL</div><div class="tc-say" role="status"><h1></h1><p lang="hi"></p></div><div class="tc-foot">BALSONSHEAVYLIFT.COM</div></article>';
  function say(title, hindi, text, again) {
    main.innerHTML = FRAME; main.querySelector('h1').textContent = title; main.querySelector('[lang=hi]').textContent = hindi;
    if (text) { const p = document.createElement('p'); p.textContent = text; main.querySelector('.tc-say').appendChild(p); }
    if (again) { const d = document.createElement('div'), b = document.createElement('button'); d.className = 'tc-act'; b.type = 'button'; b.textContent = 'Try again'; b.onclick = load; d.appendChild(b); main.appendChild(d); }
  }
  const ask = more => fetch(cfg.gateway, { method: 'POST', body: JSON.stringify(Object.assign({ action: 'toolCard', id: m[1], check: m[2] }, more)), redirect: 'follow', credentials: 'omit' }).then(r => r.json());
  function draw(t, own) {
    const box = document.createElement('div'), act = document.createElement('div'), a = document.createElement('a');
    K.show(box, t, { own: own, typical: root.BALSONS_TYPICAL.of(t.name) });
    act.className = 'tc-act'; a.href = 'store.html#item:' + encodeURIComponent(t.itemId); a.textContent = 'Store or Admin: open the full record'; act.appendChild(a); main.replaceChildren(box, act); document.title = t.itemId + ' BALSONS tool';
  }
  async function load() {
    if (!m) { say('This is not a tool code', 'यह औज़ार का कोड नहीं है', 'Scan the QR code on the label of the tool.'); return; }
    if (!cfg.gateway) { say('Closed at the moment', 'अभी बंद है'); return; }
    say('Opening the tool card', 'औज़ार का कार्ड खुल रहा है');
    let r; try { r = await ask(); } catch (e) { say('No connection', 'इंटरनेट नहीं है', 'The tool card needs internet. Inside the Store Portal, Scan also works without it.', true); return; }
    if (!r.ok) { say('The card could not be opened', 'कार्ड नहीं खुल सका', r.error, true); return; }
    if (!r.found) { say('This tool is not known', 'यह औज़ार सूची में नहीं है', 'The label does not belong to a tool in the BALSONS list. Please ask the Store.'); return; }
    draw(r.tool);
    if (r.photo) try { const p = await ask({ photo: true }); if (p.ok && p.image) draw(r.tool, p.image); } catch (e) { /* the card stays as it is */ }
  }
  load();
})(self);
