/* BALSONS v2027 QR codes: one format for workers, tools, material, challans, passes and purchase orders. Older labels already in use are still read. */
(function (root) {
  'use strict';
  const B = root.BALSONS = root.BALSONS || {};
  const LETTER = { worker: 'W', tool: 'T', material: 'M', challan: 'C', pass: 'P', order: 'O' };
  const TYPE = Object.fromEntries(Object.entries(LETTER).map(e => [e[1], e[0]]));

  /** The text to print in a QR code. It holds the number only, never a name, phone or date. */
  const text = (type, id) => 'BALSONS:' + LETTER[type] + ':' + String(id).trim().toUpperCase();

  /** The web address in the QR code of a tool. Any phone opens it as the public tool card, and the portals read the number out of it. The check code comes from the record code (labelCode_ in the gateway works out the same one), so the address of another tool cannot be guessed. */
  const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  async function toolLink(t) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tool|' + t.recordId)));
    return new URL('tool.html?t=' + t.itemId + '.' + Array.from(h.slice(0, 8), b => LETTERS[b % 32]).join(''), location.href).href;
  }

  /** After a Clear All in HR the numbers start again. The check code on a card tells whether it is the card of the person who has the number now. An older card must not open the new person. */
  function cardOf(id, check) {
    const w = B.records && B.records.find && B.records.find('Employees', 'empId', id.toUpperCase());
    return w && w.cardCode && w.cardCode !== check.toUpperCase() ? id + ' (old card)' : id;
  }

  /** Returns { type, id, name }. type is worker, tool, material, challan, pass, order, or '' when the code is not one of ours. */
  function read(raw) {
    raw = String(raw || '').trim();
    const hit = (type, id, name) => ({ type: type, id: String(id).trim().toUpperCase(), name: String(name || '').trim(), raw: raw });
    let m;
    if ((m = raw.match(/^BALSONS:([WTMCPO]):(\S+)$/i))) return hit(TYPE[m[1].toUpperCase()], m[2]);
    if ((m = raw.match(/\/tool\.html\?t=([A-Z]{2,6}-\d{3,})\.[A-Z0-9]{8}$/i))) return hit('tool', m[1]);
    // ---- labels printed by the older portals
    if (raw[0] === '{') {
      try {
        const o = JSON.parse(raw);
        if (o.empId || o.employeeId || o.EMP_ID) return hit('worker', o.empId || o.employeeId || o.EMP_ID);
        if (o.challanNo || o.CHALLAN) return hit('challan', o.challanNo || o.CHALLAN);
        if (o.toolCode || o.TOOL_CODE || o.sku) return hit('tool', o.toolCode || o.TOOL_CODE || o.sku);
      } catch (e) { /* not JSON */ }
    }
    if (/[?&]mode=verify/.test(raw)) {
      try {
        const q = new URL(raw, 'https://x.invalid/').searchParams;
        if (q.get('id')) return hit('worker', q.get('id'));
        const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(q.get('d').replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
        if (o.id) return hit('worker', o.id);
      } catch (e) { /* not readable */ }
    }
    if ((m = raw.match(/^(?:BALSONS\||STORE:)([^|]+)/i))) return hit('tool', m[1]);
    if (/JTRWF ASSET/i.test(raw) && (m = raw.match(/Ref:\s*(\S+)/i))) return hit('material', m[1], (raw.match(/Item:\s*([^\r\n]+)/i) || [])[1]);
    // ---- a number typed by hand, or text that holds one
    if ((m = raw.match(/BHLS-CHL-\d\d-\d\d-\d+/i))) return hit('challan', m[0]);
    if ((m = raw.match(/BHLS-PO-\d\d-\d\d-\d+/i))) return hit('order', m[0]);
    if ((m = raw.match(/BHLS-GP-\d\d-\d\d-\d+/i))) return hit('pass', m[0]);
    if ((m = raw.match(/(BHLS-OR-[MDC]-\d+)(?:-OLD\d+)?(?:\.([A-Z0-9]{6})$)?/i))) return hit('worker', m[2] ? cardOf(m[1], m[2]) : m[0]);
    if ((m = raw.match(/^(?:IN|OUT)-\d+$/i))) return hit('material', m[0]);
    if ((m = raw.match(/^LN-\d+$/i))) return hit('pass', m[0]);                        // the pass of a tool on loan
    if ((m = raw.match(/^VIS-\d+$/i))) return hit('pass', m[0]);                       // the pass of a visitor
    if ((m = raw.match(/^[A-Z]{2,6}-\d{3,}$/i)) && !/^(VIS|CON|VEH|MOV|RTN|CNT|QTN|RNT|KIT|GAP|ACC|VEN|POL)-/i.test(raw)) return hit('tool', m[0]);
    return { type: '', id: raw.slice(0, 80), name: '', raw: raw };
  }

  /** Draws a QR code in the element. qrcodejs reads non-English text wrongly, and our codes are plain English letters. */
  function draw(el, value, size) {
    el.textContent = '';
    new root.QRCode(el, { text: value, width: size || 160, height: size || 160, correctLevel: root.QRCode.CorrectLevel.M });
  }

  /** The code as a picture for a printed document. */
  function image(value, size) { const el = document.createElement('div'); draw(el, value, size || 200); return el.querySelector('canvas').toDataURL('image/png'); }

  let loading = null;
  function library() {
    if (root.Html5Qrcode) return Promise.resolve();
    return loading || (loading = new Promise((ok, no) => { const s = document.createElement('script'); s.src = './libs/html5-qrcode-2.3.8.js'; s.onload = ok; s.onerror = () => { loading = null; no(new Error('The scanner could not be loaded.')); }; document.head.appendChild(s); }));
  }
  async function detector() {
    if (!('BarcodeDetector' in root)) return null;
    try { return (await root.BarcodeDetector.getSupportedFormats()).includes('qr_code') ? new root.BarcodeDetector({ formats: ['qr_code'] }) : null; } catch (e) { return null; }
  }
  /** The same picture larger or smaller, at most 2,400 dots wide or high. */
  async function inSize(file, by) {
    const i = await createImageBitmap(file), k = Math.min(by, 2400 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k);
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return new File([await new Promise(ok => c.toBlob(ok, 'image/png'))], 'code.png', { type: 'image/png' });
  }
  /** Reads a QR code from a picture. Returns its text, or '' when there is none. */
  async function fromImage(file) {
    const d = await detector();
    if (d) { const hits = await d.detect(await createImageBitmap(file)); return hits.length ? hits[0].rawValue : ''; }
    await library();
    const box = document.createElement('div'); box.id = 'bp-qr-file'; box.hidden = true; document.body.appendChild(box);
    // This reader misses a good code now and then. In another size it finds it.
    try {
      const h = new root.Html5Qrcode('bp-qr-file');
      for (const by of [1, 1.4, 0.7, 2, 0.5]) try { return await h.scanFile(by === 1 ? file : await inSize(file, by), false); } catch (e) { /* the next size */ }
      return '';
    } finally { box.remove(); }
  }
  /** Starts the camera in the element and calls found(text) once, or for every code when many is true. Returns a function that stops it. */
  async function camera(el, found, many) {
    const d = await detector();
    if (d) {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const v = document.createElement('video');
      v.playsInline = true; v.muted = true; v.srcObject = stream; el.replaceChildren(v); await v.play();
      let on = true;
      const stop = () => { on = false; stream.getTracks().forEach(t => t.stop()); el.replaceChildren(); };
      const look = async () => {
        if (!on) return;
        try { const hits = await d.detect(v); if (hits.length && on) { if (!many) stop(); found(hits[0].rawValue); if (!many) return; } } catch (e) { /* next picture */ }
        setTimeout(look, 120);
      };
      look();
      return stop;
    }
    await library();
    const box = document.createElement('div'); box.id = 'bp-qr-live'; el.replaceChildren(box);
    const h = new root.Html5Qrcode('bp-qr-live');
    let done = false;
    const stop = () => { if (done) return; done = true; h.stop().then(() => el.replaceChildren(), () => {}); };
    await h.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, t => { if (!done) { if (!many) stop(); found(t); } }, () => {});
    return stop;
  }
  B.qr = { text: text, toolLink: toolLink, read: read, draw: draw, image: image, fromImage: fromImage, camera: camera };
  if (typeof module === 'object' && module.exports) module.exports = B.qr;
})(typeof self === 'object' ? self : globalThis);
