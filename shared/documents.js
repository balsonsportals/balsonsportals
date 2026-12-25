/* BALSONS v2027 printed documents. One layout for each document, used by every portal.
 * The layouts of the ID card (62 x 96 mm), the slips and Challan v4 are locked. The company details come from the gateway, not from this file.
 * Each function returns { html, reference, title, page, margin, css, plain } for B.paper.print and B.paper.preview. */
(function (root) {
  'use strict';
  const B = root.BALSONS, D = root.BALSONS_DICTIONARY, C = root.BALSONS_CHECKS, esc = B.paper.esc, when = B.paper.when;
  const NO_LETTERHEAD = { company: 'BALSONS', shortName: 'BALSONS', tagline: '', address: [], phones: '', email: '', website: '', motto: '', signatory: '', special: [], sectors: '', note: '', site: 'JTRWF Project', from: {}, to: {} };
  const letterhead = () => Object.assign({}, NO_LETTERHEAD, ((B.session.me() || {}).config || {}).letterhead);
  const CATEGORY = { Monthly: 'Monthly Basis', Daily: 'Daily Wages Basis', Contract: 'Contract Employee' };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dmy = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1] : '—'; };
  const money = n => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  /** Quantities of different units are never added together: "12 NOS + 3 SET". */
  function unitTotals(items) {
    const map = {};
    items.forEach(i => { if (typeof i.qty === 'number') { const u = i.unit || i.uom || 'NOS'; map[u] = Math.round(((map[u] || 0) + i.qty) * 1000) / 1000; } });
    return Object.entries(map).map(([u, n]) => n.toLocaleString('en-IN') + ' ' + u).join(' + ') || '0';
  }
  function words(num) {
    const all = Math.round(Math.max(0, Number(num) || 0) * 100), paise = all % 100; num = Math.floor(all / 100);
    if (!all) return 'Rupees Zero Only';
    const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'], b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const two = n => n < 20 ? a[n] : b[Math.floor(n / 10)] + (n % 10 ? ' ' + a[n % 10] : ''), three = n => (n >= 100 ? a[Math.floor(n / 100)] + ' Hundred ' : '') + (n % 100 ? two(n % 100) : '');
    let out = '';
    [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']].forEach(([k, w]) => { if (num >= k) { out += (Math.floor(num / k) > 99 ? three(Math.floor(num / k)) : two(Math.floor(num / k))) + ' ' + w + ' '; num %= k; } });
    return 'Rupees ' + ((out + three(num)).trim().replace(/\s+/g, ' ') || 'Zero') + (paise ? ' and ' + two(paise) + ' Paise' : '') + ' Only';
  }

  /** What the QR code of the card holds: the public check page with the ID and the check code of the card. */
  const cardLink = e => e.cardCode ? new URL('hr-verify.html?c=' + e.empId + '.' + e.cardCode, location.href).href : B.qr.text('worker', e.empId);

  // ---------------------------------------------------------------- ID card, 62 x 96 mm, front and back with fold line and crop marks
  /** e: the worker. certs: the Compliance records of this worker. photo: a picture, or nothing. */
  function idCard(e, certs, photo) {
    const L = letterhead(), pillBg = { Daily: '#D97706', Contract: '#6D4AA8' }[e.category] || '#0396AF', qr = B.qr.image(cardLink(e), 200);
    const issueDt = dmy(C.todayIndia()), validDt = '31 Dec ' + (Number(C.todayIndia().slice(0, 4)) + 1);
    const photoHtml = photo ? '<img src="' + esc(photo) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">' : '<svg viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="1.5" style="width:34px;height:34px;opacity:0.65;"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg><div style="font-size:5.5pt;font-weight:700;color:#64748b;margin-top:1mm;">PHOTO</div>';
const front = `<div style="width:62mm;height:96mm;background:#fff;border:0.35mm solid #94a3b8;border-radius:3mm;font-family:Inter,Arial,sans-serif;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;overflow:hidden;">
<div style="position:relative;background:linear-gradient(135deg,#003B47 0%,#016d80 58%,#0396AF 100%);padding:3.2mm 3mm 2.8mm;text-align:center;color:#fff;border-radius:2.6mm 2.6mm 0 0;border-bottom:1.2mm solid #E74445;">
<div style="width:11mm;height:2mm;border-radius:99px;background:rgba(255,255,255,0.94);margin:0 auto 2mm;border:0.25mm solid rgba(0,59,71,0.22);"></div>
<div style="display:inline-block;background:#fff;padding:1.1mm 3mm;border-radius:1.6mm;">
<img src="icons/logo.png" style="height:6.8mm;width:auto;display:block;" alt="BALSONS" />
</div>
<div style="font-size:5.2pt;font-style:italic;font-weight:700;margin-top:1.4mm;color:#f0fbfe;line-height:1.15;">${esc(L.motto)}</div>
</div>

<div style="display:flex;align-items:center;gap:2.6mm;padding:3mm 3.4mm 2.4mm;background:#ffffff;">
<div style="width:19.5mm;height:23mm;border-radius:2mm;border:0.65mm solid #0396AF;overflow:hidden;flex-shrink:0;background:#e2e8f0;display:flex;flex-direction:column;align-items:center;justify-content:center;">${photoHtml}</div>
<div style="width:0.35mm;height:20mm;background:#003B47;opacity:0.35;flex-shrink:0;"></div>
<div style="min-width:0;flex:1;">
<div style="font-size:8.6pt;font-weight:900;color:#003B47;line-height:1.12;text-transform:uppercase;word-break:break-word;">${esc(e.name)}</div>
<div style="font-size:6.4pt;font-weight:700;color:#0f172a;margin-top:1.2mm;line-height:1.18;">${esc(e.trade || 'Employee')}</div>
<div style="display:inline-block;margin-top:1.8mm;padding:0.9mm 2.2mm;border-radius:1.2mm;background:${pillBg};color:#fff;font-family:'JetBrains Mono',monospace;font-size:6.4pt;font-weight:800;letter-spacing:0.02em;">${esc(e.empId)}</div>
</div>
</div>

<div style="padding:1.3mm 3.5mm;font-size:5.8pt;line-height:1.48;color:#0f172a;border-top:0.25mm solid #e2e8f0;border-bottom:0.25mm solid #e2e8f0;background:#f8fcfe;">
<div style="display:flex;align-items:center;gap:1.6mm;"><span style="color:#0396AF;font-weight:900;width:3mm;text-align:center;">&#9635;</span><strong style="width:18.5mm;color:#003B47;font-size:5.3pt;">DEPARTMENT</strong><span>:</span><span style="font-weight:700;">${esc(e.dept || '—')}</span></div>
<div style="display:flex;align-items:center;gap:1.6mm;"><span style="color:#0396AF;font-weight:900;width:3mm;text-align:center;">&#9873;</span><strong style="width:18.5mm;color:#003B47;font-size:5.3pt;">SITE / PROJECT</strong><span>:</span><span style="font-weight:700;">${esc(e.site || L.site)}</span></div>
<div style="display:flex;align-items:center;gap:1.6mm;"><span style="color:#0396AF;font-weight:900;width:3mm;text-align:center;">&#128197;</span><strong style="width:18.5mm;color:#003B47;font-size:5.3pt;">DATE OF JOINING</strong><span>:</span><span style="font-weight:700;">${dmy(e.joinDate)}</span></div>
<div style="display:flex;align-items:center;gap:1.6mm;"><span style="color:#E74445;font-weight:900;width:3mm;text-align:center;">&#128167;</span><strong style="width:18.5mm;color:#003B47;font-size:5.3pt;">BLOOD GROUP</strong><span>:</span><span style="font-weight:900;color:#b91c1c;">${esc(e.blood || '—')}</span></div>
</div>

<div style="padding:1.4mm 3.2mm;display:flex;align-items:center;gap:2.5mm;background:#fff;">
<div style="width:20mm;height:20mm;flex-shrink:0;border:0.25mm solid #e2e8f0;padding:1mm;box-sizing:border-box;background:#fff;overflow:hidden;"><img src="${qr}" alt="" style="width:100%;height:100%;display:block;"></div>
<div style="width:0.3mm;height:12mm;background:#003B47;opacity:0.4;"></div>
<div style="font-size:5.8pt;color:#003B47;line-height:1.32;">
<div style="font-weight:800;">Scan QR for</div>
<div style="font-weight:700;">Attendance / Other Services</div>
<div style="font-size:5pt;color:#64748b;margin-top:0.6mm;">${esc(CATEGORY[e.category] || e.category)}</div>
</div>
</div>

<div style="height:4.2mm;background:linear-gradient(135deg,#003B47 0%,#0396AF 100%);border-top:1.1mm solid #E74445;border-radius:0 0 2.6mm 2.6mm;"></div>
</div>`;
const pill = (txt, ok) => `<span style="display:inline-block;padding:0.35mm 1.7mm;border-radius:99px;font-size:4.8pt;font-weight:800;border:0.25mm solid ${ok ? '#4ade80' : '#fbbf24'};background:${ok ? '#dcfce7' : '#fef3c7'};color:${ok ? '#166534' : '#92400e'};white-space:nowrap;">${ok ? '&#10004; ' : ''}${esc(txt)}</span>`;
    const cert = type => {
      const c = certs.find(x => x.type === type && x.status !== 'Cancelled'), late = c && c.expiry && c.expiry < C.todayIndia(), good = !!c && c.status === 'Verified' && !late;
      return pill((late ? 'EXPIRED' : good ? { Police: 'VERIFIED', Medical: 'FIT', Safety: 'VALID' }[type] : c && c.status === 'Rejected' ? 'REJECTED' : 'PENDING') + (c && c.expiry ? ' · ' + dmy(c.expiry) : ''), good);
    };
const back = `<div style="width:62mm;height:96mm;background:#fff;border:0.35mm solid #94a3b8;border-radius:3mm;font-family:Inter,Arial,sans-serif;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;overflow:hidden;">
<div style="background:#003B47;padding:2.8mm 2.6mm 2.2mm;text-align:center;color:#fff;border-bottom:1.1mm solid #E74445;border-radius:2.6mm 2.6mm 0 0;">
<div style="width:11mm;height:1.9mm;border-radius:99px;background:rgba(255,255,255,0.92);margin:0 auto 1.6mm;"></div>
<div style="font-size:6.8pt;font-weight:900;letter-spacing:0.015em;line-height:1.15;">${esc(L.company)}</div>
<div style="font-size:4.7pt;color:#cfeaf0;margin-top:0.4mm;">${esc(L.tagline)}</div>
</div>

<div style="padding:2.2mm 3.2mm 1.4mm;font-size:5.4pt;display:flex;flex-direction:column;gap:1.15mm;">
<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:0.2mm solid #e2e8f0;padding-bottom:0.8mm;"><strong style="color:#003B47;font-size:5pt;">MOBILE NO.</strong><span style="font-family:'JetBrains Mono',monospace;font-weight:700;">${esc(e.phone || '—')}</span></div>
<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:0.2mm solid #e2e8f0;padding-bottom:0.8mm;"><strong style="color:#003B47;font-size:5pt;">EMERGENCY CONTACT</strong><span style="font-family:'JetBrains Mono',monospace;font-weight:700;">${esc(e.emergency || 'Not recorded')}</span></div>
<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:0.2mm solid #e2e8f0;padding-bottom:0.8mm;"><strong style="color:#003B47;font-size:5pt;">AADHAAR (MASKED)</strong><span style="font-family:'JetBrains Mono',monospace;font-weight:700;">${esc(e.aadhaar ? 'XXXX XXXX ' + String(e.aadhaar).slice(-4) : '—')}</span></div>
<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:0.2mm solid #e2e8f0;padding-bottom:0.8mm;"><strong style="color:#003B47;font-size:5pt;">POLICE VERIFICATION</strong>${cert('Police')}</div>
<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:0.2mm solid #e2e8f0;padding-bottom:0.8mm;"><strong style="color:#003B47;font-size:5pt;">MEDICAL FITNESS</strong>${cert('Medical')}</div>
<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:0.2mm solid #e2e8f0;padding-bottom:0.8mm;"><strong style="color:#003B47;font-size:5pt;">SAFETY INDUCTION</strong>${cert('Safety')}</div>

<div style="margin-top:1.2mm;background:#eff8fb;border:0.3mm solid #9ad3df;border-radius:1.6mm;padding:1.6mm 2mm;font-size:4.7pt;line-height:1.34;color:#0f3e4a;">
<div style="font-weight:900;color:#003B47;font-size:5pt;margin-bottom:0.4mm;">&#9432; TERMS &amp; RETURN NOTICE</div>
This card is non-transferable and remains the property of ${esc(L.shortName)}. Must be surrendered upon exit or transfer. If found, please return to the ${esc(L.site)} Site Office or contact the numbers below.
</div>

<div style="margin-top:1.8mm;display:flex;align-items:flex-end;justify-content:space-between;gap:2mm;padding:0 0.4mm;">
<div style="font-size:5pt;line-height:1.35;color:#0f172a;">
<div><strong>Issue Date:</strong> ${issueDt}</div>
<div style="margin-top:0.8mm;"><strong>Valid Till:</strong> ${validDt}</div>
</div>
<div style="width:0.3mm;height:10mm;background:#0396AF;opacity:0.65;"></div>
<div style="text-align:center;min-width:22mm;">
<div style="font-size:7pt;font-weight:900;color:#003B47;border-bottom:0.4mm solid #003B47;padding-bottom:0.5mm;letter-spacing:0.03em;">HR MANAGER</div>
<div style="font-size:4.4pt;font-weight:700;color:#475569;margin-top:0.5mm;letter-spacing:0.04em;">AUTHORISED SIGNATORY</div>
</div>
</div>
</div>

<div>
<div style="background:#003B47;color:#fff;text-align:center;padding:1.6mm 2mm;font-size:4.3pt;line-height:1.34;">
<div style="font-size:5.1pt;font-weight:900;letter-spacing:0.02em;">${esc(L.shortName)}</div>
<div style="color:#dbeff3;">Reg. Off: ${esc(L.address.join(' '))}</div>
<div style="color:#fff;font-weight:700;margin-top:0.35mm;">${esc(L.phones)} &nbsp;|&nbsp; ${esc(L.email)}</div>
</div>
<div style="border-top:0.9mm solid #E74445;background:#026B7D;color:#e8f8fb;font-size:4.6pt;font-style:italic;font-weight:700;text-align:center;padding:1mm 1.5mm;border-radius:0 0 2.6mm 2.6mm;">${esc(L.motto)}</div>
</div>
</div>`;
const crop = (pos) => `<span style="position:absolute;${pos};width:4mm;height:4mm;pointer-events:none;"></span>`;
const html = `<div style="width:138mm;margin:5mm auto 7mm;page-break-inside:avoid;break-inside:avoid;font-family:Inter,Arial,sans-serif;">
<div style="display:flex;justify-content:space-between;align-items:center;font-size:6pt;font-weight:700;color:#475569;margin-bottom:3mm;padding:0 2mm;">
<span>&#9986; CUT ALONG OUTER DASHED LINE (LAMINATION POUCH SIZE)</span>
<span>ID: <strong style="color:#003B47;font-family:'JetBrains Mono',monospace;">${esc(e.empId)}</strong>, printed ${esc(when(B.session.now()))}</span>
</div>
<div style="position:relative;padding:3mm;border:0.45mm dashed #334155;background:#fff;box-sizing:border-box;">
${crop('top:-2.2mm;left:-2.2mm;border-top:0.5mm solid #000;border-left:0.5mm solid #000')}
${crop('top:-2.2mm;right:-2.2mm;border-top:0.5mm solid #000;border-right:0.5mm solid #000')}
${crop('bottom:-2.2mm;left:-2.2mm;border-bottom:0.5mm solid #000;border-left:0.5mm solid #000')}
${crop('bottom:-2.2mm;right:-2.2mm;border-bottom:0.5mm solid #000;border-right:0.5mm solid #000')}
<div style="display:flex;justify-content:center;align-items:stretch;gap:0;">
${front}
<div style="width:6mm;display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative;">
<div style="position:absolute;top:0;bottom:0;left:50%;border-left:0.4mm dashed #475569;"></div>
<span style="background:#fff;padding:1.5mm 0;font-size:4.6pt;font-weight:800;color:#475569;writing-mode:vertical-rl;transform:rotate(180deg);letter-spacing:0.12em;position:relative;z-index:1;">FOLD HERE</span>
</div>
${back}
</div>
</div>
<div style="display:flex;justify-content:space-around;font-size:5.6pt;font-weight:700;color:#64748b;margin-top:3mm;">
<span>&#9650; FRONT SIDE</span>
<span>&#8635; FOLD CENTER &amp; LAMINATE</span>
<span>&#9650; BACK SIDE</span>
</div>
</div>`;
    return { html: html, reference: e.empId, title: 'ID card', plain: true, margin: '8mm' };
  }

  // ---------------------------------------------------------------- Challan v4
  const CHALLAN_CSS = '.chl-qr{position:absolute;left:50%;transform:translate(-50%,0);width:12mm;height:12mm;margin-top:-1mm}.chl-sheet{width:190mm;min-height:272mm;margin:0 auto;background:#fff;color:#111827;font-family:Inter,Arial,sans-serif;display:flex;flex-direction:column;position:relative}.chl-stamp{border:2px solid #dc2626;color:#dc2626;font-weight:800;font-size:11px;padding:5px 14px;border-radius:5px;transform:rotate(-3deg);display:inline-block;background:rgba(254,242,242,.35);letter-spacing:.01em}' +
    '.chl-table{width:100%;border-collapse:collapse;font-size:10.5px}.chl-table th{border:0;border-top:2px solid #111827;border-bottom:2px solid #111827;padding:5px 6px;font-weight:800;text-transform:uppercase;font-size:9.5px;letter-spacing:.03em}.chl-table td{border:0;border-bottom:1px solid #111827;padding:5.5px 6px;height:25px;vertical-align:middle}.chl-table tr.chl-total td{border-top:2px solid #111827;border-bottom:2px solid #111827;font-weight:800;background:#f8fafc}';
  function challan(c, items) {
    const L = letterhead(), isRet = c.type !== 'Non-Returnable', sender = c.sender || L.from, receiver = c.receiver || L.to;
    const lines = items.filter(i => i.status !== 'Cancelled').sort((a, b) => (a.line || 99) - (b.line || 99)), lineCount = lines.length, totals = unitTotals(lines);
    const rows = Array.from({ length: 12 }, (_, i) => { const it = lines[i]; return `<tr>
<td style="text-align:center;font-weight:700;width:12mm;">${String(i + 1).padStart(2, '0')}</td>
<td>${it ? esc(it.description) : ''}</td>
<td style="text-align:center;width:18mm;font-weight:600;">${it ? esc(it.unit) : ''}</td>
<td style="text-align:center;width:18mm;font-weight:700;">${it ? esc(it.qty) : ''}</td>
<td style="text-align:center;width:28mm;">${it && it.receivedBack ? esc(it.receivedBack) : ''}</td>
</tr>`; });
    return { html: `<div class="chl-sheet">
<div style="display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:6px;border-bottom:3px solid #0396AF;">
<div style="padding-top:4px;">
<img src="icons/logo.png" style="height:44px;width:auto;display:block;" alt="BALSONS" />
</div>
<div style="text-align:right;font-size:9px;line-height:1.42;color:#1f2937;">
<div><strong>Reg. Off:</strong> ${L.address.map(esc).join('</div>\n<div>')}</div>
<div><strong>Ph:</strong> ${esc(L.phones)}</div>
<div><strong>Email :</strong> ${esc(L.email)}</div>
<div><strong>Website:</strong> ${esc(L.website)}</div>
</div>
</div>
<div style="height:2px;background:#E74445;margin-top:2px;"></div>

<div style="display:flex;gap:10px;padding:6px 0;font-size:8.2px;color:#334155;border-bottom:1.5px solid #cbd5e1;">
<div style="font-weight:800;color:#0396AF;white-space:nowrap;">Specialized in….</div>
${L.special.map(s => '<div style="flex:1;line-height:1.45;">' + s.map(x => '▪ ' + esc(x)).join('<br/>') + '</div>').join('')}
</div>
<div style="font-size:8px;font-weight:700;color:#0f172a;padding:3px 0 8px;">${esc(L.sectors)}</div>

<div style="display:flex;justify-content:space-between;align-items:center;margin:6px 0 10px;">
<div>
<div style="font-size:21px;font-weight:900;color:#0396AF;letter-spacing:0.01em;line-height:1.05;">MATERIAL CHALLAN</div>
<div style="font-size:9.5px;color:#334155;margin-top:2px;">${isRet ? 'Returnable material · for job work' : 'Non-returnable material'}</div>
</div>
${c.ref && root.QRCode ? '<img class="chl-qr" src="' + B.qr.image(B.qr.text('challan', c.ref), 160) + '" alt="QR code of the challan">' : ''}
<div class="chl-stamp">${isRet ? 'Not for sale - Returnable Material' : 'Non-Returnable Material'}</div>
</div>

<div style="display:grid;grid-template-columns:1.35fr 0.9fr 1fr 0.95fr;border:1.5px solid #111827;border-radius:6px;overflow:hidden;margin-bottom:10px;">
<div style="padding:6px 10px;border-right:1.5px solid #111827;"><div style="font-size:8px;font-weight:700;color:#475569;">REF</div><div style="font-size:12px;font-weight:900;color:#0f172a;">${esc(c.ref)}</div></div>
<div style="padding:6px 10px;border-right:1.5px solid #111827;"><div style="font-size:8px;font-weight:700;color:#475569;">DATE</div><div style="font-size:12px;font-weight:800;color:#0f172a;">${dmy(c.date)}</div></div>
<div style="padding:6px 10px;border-right:1.5px solid #111827;"><div style="font-size:8px;font-weight:700;color:#475569;">VEHICLE</div><div style="font-size:12px;font-weight:800;color:#0f172a;">${esc(c.vehicle || '—')}</div></div>
<div style="padding:6px 10px;"><div style="font-size:8px;font-weight:700;color:#475569;">${isRet ? 'EXPECTED BACK BY' : 'CHALLAN TYPE'}</div><div style="font-size:12px;font-weight:800;color:#0f172a;">${isRet ? dmy(c.expectedBack) : 'NON-RETURNABLE'}</div></div>
</div>

<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
<div style="border:1.5px solid #111827;border-radius:6px;padding:8px 10px;font-size:9.5px;line-height:1.45;">
<div style="display:inline-block;background:#0396AF;color:#fff;font-weight:800;font-size:8.5px;padding:1.5px 8px;border-radius:3px;margin-bottom:5px;">TO</div>
<div style="font-weight:800;font-size:10px;">${esc(receiver.name)}</div>
<div style="white-space:pre-line;">${esc(receiver.address)}</div>
<div style="font-weight:800;margin-top:3px;">GSTIN - ${esc(receiver.gstin || '—')}</div>
</div>
<div style="border:1.5px solid #111827;border-radius:6px;padding:8px 10px;font-size:9.5px;line-height:1.45;">
<div style="display:inline-block;background:#E74445;color:#fff;font-weight:800;font-size:8.5px;padding:1.5px 8px;border-radius:3px;margin-bottom:5px;">FROM</div>
<div style="font-weight:800;font-size:10px;">${esc(sender.name)}</div>
<div style="white-space:pre-line;">${esc(sender.address)}</div>
<div style="font-weight:800;margin-top:3px;">GSTIN – ${esc(sender.gstin || '—')}</div>
</div>
</div>

<div style="text-align:center;font-weight:900;font-size:10.5px;text-decoration:underline;letter-spacing:0.04em;margin-bottom:4px;">${isRet ? 'RETURNABLE MATERIAL' : 'NON-RETURNABLE MATERIAL'}</div>
<table class="chl-table">
<thead>
<tr>
<th style="width:12mm;text-align:center;">SR. NO</th>
<th style="text-align:left;">DESCRIPTION</th>
<th style="width:18mm;text-align:center;">UNIT</th>
<th style="width:18mm;text-align:center;">QTY.</th>
<th style="width:28mm;text-align:center;">RECEIVED BACK</th>
</tr>
</thead>
<tbody>
${rows.join('')}
<tr class="chl-total">
<td></td>
<td>TOTAL (${lineCount} ${lineCount === 1 ? 'line' : 'lines'})</td>
<td></td>
<td colspan="2" style="text-align:center;">${esc(totals)}</td>
</tr>
</tbody>
</table>

<div style="margin-top:10px;border-left:3.5px solid #111827;padding:4px 10px;font-size:9.5px;font-style:italic;font-weight:700;line-height:1.45;white-space:pre-line;">Note : ${esc(c.note || L.note)}</div>

<div style="margin-top:auto;padding-top:12px;">
<div style="display:grid;grid-template-columns:1.15fr 1fr 1.15fr;gap:8px;margin-bottom:10px;">
<div style="border:1px solid #111827;border-radius:4px;padding:7px 9px;height:82px;display:flex;flex-direction:column;justify-content:space-between;font-size:9px;">
<div style="font-weight:800;">For (${esc(L.shortName)})</div>
<div style="border-top:1.2px solid #111827;padding-top:3px;"><div style="font-weight:800;">AUTHORISED SIGNATORY</div><div style="font-style:italic;color:#334155;">${esc(L.signatory)}</div></div>
</div>
<div style="border:1px solid #111827;border-radius:4px;padding:7px 9px;height:82px;display:flex;flex-direction:column;justify-content:space-between;font-size:9px;">
<div style="font-weight:800;">Checked By</div>
<div style="border-top:1.2px solid #111827;padding-top:3px;font-weight:800;">Name &amp; signature</div>
</div>
<div style="border:1px dashed #64748b;border-radius:4px;padding:7px 9px;height:82px;font-size:9px;color:#334155;font-weight:700;">
Client seal
</div>
</div>

<div style="border-top:1.2px solid #111827;padding-top:4px;display:flex;justify-content:space-between;align-items:center;font-size:8.5px;">
<span style="color:#475569;font-weight:600;">Page | 1</span>
<span style="color:#0396AF;font-style:italic;font-weight:800;font-size:10px;">${esc(L.motto)}</span>
<span style="color:#475569;font-family:'JetBrains Mono',monospace;font-weight:700;">${esc(c.ref)}, printed ${esc(when(B.session.now()))}</span>
</div>
</div>
</div>`, css: CHALLAN_CSS, reference: c.ref, title: 'Challan v4', plain: true };
  }

  // ---------------------------------------------------------------- Salary slip and wage slip
  /** w: the worker. s = { slipNo, month, stats: [[label, value]], earnings: [[label, amount]], deductions, employer, advances: { day: amount }, net, specimen, note } */
  function slip(w, s) {
    const L = letterhead(), daily = w.category === 'Daily', label = s.month ? new Date(s.month + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
    const amount = v => v === null ? '<i style="color:#475569">After payroll</i>' : v === C.TBD ? '<b>TBD</b>' : typeof v === 'string' ? '<i style="color:#475569">' + esc(v) + '</i>' : money(v);
    const total = list => list.some(x => typeof x[1] !== 'number') ? null : list.reduce((n, x) => n + x[1], 0);
    const sheet = (head, right, list, foot) => '<table class="slip"><thead><tr><th>' + head + '</th><th>' + right + '</th></tr></thead><tbody>' + list.map(x => '<tr><td>' + esc(x[0]) + '</td><td>' + amount(x[1]) + '</td></tr>').join('') + '</tbody><tfoot><tr><td>' + foot + '</td><td>' + amount(total(list)) + '</td></tr></tfoot></table>';
    const meta = [['Worker Name', w.name, 'Employee No.', w.empId], ['Site', w.site || L.site, 'Date of Joining', w.joinDate ? dmy(w.joinDate) : '—'], ['Wage Period', label || '—', 'Mobile', w.phone ? String(w.phone).slice(0, 2) + 'xxxxxx' + String(w.phone).slice(-2) : '—']];
    const html = '<div class="slip-page">' + (s.specimen ? '<div class="specimen">' + esc(s.specimen === true ? 'PREVIEW, NOT A PAYSLIP' : s.specimen) + '</div>' : '') +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:8px"><div><img src="icons/logo.png" style="height:50px;width:auto;display:block" alt="BALSONS"><div style="font-size:10.5px;font-weight:900;letter-spacing:.08em;color:#E74445;text-align:center;width:146px;margin-top:2px">HEAVY LIFT &amp; SHIFT</div></div>' +
      '<div style="text-align:right;font-size:9px;line-height:1.45;color:#334155"><strong>Reg. Off:</strong> ' + L.address.map(esc).join('<br>') + '<br><strong>Ph:</strong> ' + esc(L.phones) + '<br><strong>Email :</strong> ' + esc(L.email) + '<br><strong>Website:</strong> ' + esc(L.website) + '</div></div>' +
      '<div style="display:grid;grid-template-columns:60% 39.2%;justify-content:space-between;margin-bottom:12px"><div style="height:4px;background:#0396AF;border-radius:2px"></div><div style="height:4px;background:#E74445;border-radius:2px"></div></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><div><h2 style="margin:0;font-size:20px;font-weight:900;color:#0396AF">' + (daily ? 'WAGE SLIP' : 'SALARY SLIP') + '</h2><div style="font-size:10px;color:#475569;font-weight:600">' + (daily ? 'Daily-wage employee' : 'Monthly-salaried employee') + ' &middot; slip ' + esc(s.slipNo) + '</div></div>' + (label ? '<div style="border:2px solid #E74445;color:#E74445;font-size:12px;font-weight:800;padding:4px 12px;border-radius:6px;transform:rotate(-3deg)">' + esc(label) + '</div>' : '') + '</div>' +
      '<div class="slip-box"><table class="slip-meta">' + meta.map(m => '<tr><td>' + esc(m[0]) + '</td><td>' + esc(m[1]) + '</td><td>' + esc(m[2]) + '</td><td>' + esc(m[3]) + '</td></tr>').join('') + '<tr><td>Bank Account</td><td colspan="3">' + esc([w.bank, w.account ? 'xxxx' + String(w.account).slice(-4) : ''].filter(Boolean).join(' ') || '—') + '</td></tr></table></div>' +
      '<div class="slip-box slip-stats">' + s.stats.map(x => '<div><small>' + esc(x[0]) + '</small><b>' + esc(x[1]) + '</b></div>').join('') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:12px;align-items:start">' + sheet('EARNINGS', 'EARNED (₹)', s.earnings, 'Gross earnings') + sheet('DEDUCTIONS', 'AMOUNT (₹)', s.deductions, 'Total deductions') + '</div>' +
      '<div style="border:1.5px solid #0f172a;border-radius:6px;padding:9px 12px;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;margin-bottom:12px"><div><div style="font-size:8px;font-weight:800;color:#475569">NET PAY IN WORDS</div><div style="font-size:10.5px;font-weight:700">' + (typeof s.net === 'number' ? esc(words(s.net)) : 'Known after the payroll month is approved') + '</div></div><div style="font-size:17px;font-weight:900">NET PAY ₹ ' + (typeof s.net === 'number' ? money(s.net) : '—') + '</div></div>' +
      (daily ? '<div class="slip-box" style="margin-bottom:10px"><div style="background:#003B47;color:#fff;padding:5px 10px;font-size:8.5px;font-weight:800;display:flex;justify-content:space-between"><span>DETAILED DAILY CASH ADVANCE REGISTER (DAY 1 – DAY 31)</span><span>TOTAL: ₹ ' + money(Object.values(s.advances || {}).reduce((n, x) => n + x, 0)) + '</span></div><div class="slip-days">' + Array.from({ length: 31 }, (_, i) => '<div><small>D' + (i + 1) + '</small>' + ((s.advances || {})[i + 1] ? '<b>₹' + Number(s.advances[i + 1]).toLocaleString('en-IN') + '</b>' : '–') + '</div>').join('') + '<div style="background:#fee2e2;color:#991b1b"><small style="color:#991b1b">TOTAL</small><b>₹' + Object.values(s.advances || {}).reduce((n, x) => n + x, 0).toLocaleString('en-IN') + '</b></div></div></div>' : '') +
      (s.employer ? '<div style="font-size:8.5px;font-weight:800;text-transform:uppercase;padding:4px;border-top:1.6px solid #0f172a;border-bottom:1.2px solid #0f172a">Paid by BALSONS on top of your pay (not deducted)</div><table class="slip"><tbody>' + s.employer.map(x => '<tr><td>' + esc(x[0]) + '</td><td>' + amount(x[1]) + '</td></tr>').join('') + '</tbody></table>' : '') +
      (s.note ? '<div style="font-size:8.8px;color:#475569;margin:8px 0">' + esc(s.note) + '</div>' : '') +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:16px"><div class="slip-sign"><b>For (' + esc(L.shortName) + ')</b><div>AUTHORISED SIGNATORY<i>' + (s.specimen ? '' : esc(L.signatory)) + '</i></div></div><div class="slip-sign"><b>Received by the employee</b><div>Signature &amp; date</div></div></div>' +
      '<div style="border-top:1px solid #cbd5e1;margin-top:10px;padding-top:6px;display:flex;justify-content:space-between;align-items:center;font-size:9px;color:#64748b"><span>' + esc(s.slipNo) + '</span><span style="color:#0396AF;font-style:italic;font-weight:700;font-size:10.5px;font-family:Georgia,serif">' + esc(L.motto) + '</span><span>Printed ' + esc(when(B.session.now())) + '</span></div></div>';
    return { html: html, css: SLIP_CSS, reference: s.slipNo, title: daily ? 'Wage slip' : 'Salary slip', plain: true };
  }
  const SLIP_CSS = '.slip-page{max-width:740px;margin:0 auto;padding:8px 18px;color:#0f172a;position:relative}.specimen{position:absolute;top:46%;left:0;right:0;text-align:center;font-size:44px;font-weight:900;color:rgba(231,68,69,.18);transform:rotate(-24deg)}' +
    '.slip-box{border:1.5px solid #0f172a;border-radius:8px;overflow:hidden;margin-bottom:12px}.slip-meta td{border:0;border-bottom:1px solid #d5dce3;padding:5.5px 9px;font-size:10px;font-weight:800;width:31%}.slip-meta td:nth-child(odd){width:19%;font-size:8.5px;font-weight:700;color:#475569;text-transform:uppercase}.slip-meta td:nth-child(3){border-left:1.5px solid #0f172a}.slip-meta tr:last-child td{border-bottom:0}' +
    '.slip-stats{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;text-align:center}.slip-stats div{padding:6px 4px}.slip-stats div+div{border-left:1px solid #94a3b8}.slip-stats small{display:block;font-size:7.6px;font-weight:700;color:#475569}.slip-stats b{font-size:13px}' +
    '.slip{font-size:10px}.slip td,.slip th{border:0;border-bottom:1px solid #e2e8f0;padding:5px 4px}.slip th{border-top:1.8px solid #0f172a;border-bottom:1.4px solid #0f172a;font-size:8.5px}.slip td:last-child,.slip th:last-child{text-align:right}.slip tfoot td{border-top:1.4px solid #0f172a;border-bottom:1.8px solid #0f172a;font-weight:900}' +
    '.slip-days{display:grid;grid-template-columns:repeat(8,1fr)}.slip-days div{border-right:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;padding:4px 2px;text-align:center;font-size:8.5px}.slip-days small{display:block;font-size:7px;font-weight:700;color:#64748b}.slip-sign{border:1.4px solid #0f172a;border-radius:8px;padding:10px 12px;height:94px;display:flex;flex-direction:column;justify-content:space-between;font-size:9.5px}.slip-sign div{border-top:1.2px solid #0f172a;padding-top:4px;font-size:9px;font-weight:800}.slip-sign i{display:block;font-weight:600;color:#334155}';
  /** The slip as it will look, with the pay items of the HR record. Deductions and net pay stay open until payroll has worked them out. */
  function slipPreview(w) {
    const v = n => w[n] === undefined || w[n] === '' ? 'Not entered' : w[n], daily = w.category === 'Daily';
    return slip(w, { slipNo: 'PREVIEW-' + w.empId, specimen: true, net: null, month: C.todayIndia().slice(0, 7),
      stats: (daily ? ['DAYS WORKED', 'PAID HOLIDAYS', 'ABSENT'] : ['DAYS IN MONTH', 'PAID DAYS', 'LOSS OF PAY DAYS', 'WEEKLY OFFS', 'HOLIDAYS']).map(x => [x, '—']),
      earnings: daily ? [['Daily rate (per day)', w.dailyRate === '' || w.dailyRate === undefined ? C.TBD : w.dailyRate], ['Bata / Other allowance (per day)', v('bata')], ['Wages for the month', null]] : [['Basic', v('basic')], ['Dearness allowance', v('da')], ['House rent allowance', v('hra')], ['Conveyance', v('conveyance')], ['Special allowance', v('allowance')]],
      deductions: (daily ? ['Daily cash advances (D1–D31)', 'Advance recovery (instalments)', 'Canteen / mess & other'] : ['Provident fund', 'ESIC', 'Professional tax', 'Advance recovery', 'Income tax (TDS)']).map(x => [x, null]),
      note: 'This preview shows the layout and the pay items in the HR record. Attendance, deductions and net pay are added when the payroll month is calculated and approved.' });
  }

  /** Which pay the provident fund and ESIC of this slip were taken on. A month that was submitted before this was kept has no such line. */
  function basisText(b) {
    if (!b || typeof b.esicLimit !== 'number') return '';
    const n = x => Number(x).toLocaleString('en-IN'), up = b.limit ? ', up to the ' + n(b.limit) + ' ceiling' : ', without a ceiling';
    return b.rule ? 'Wages for PF and ESIC under the Labour Codes: ' + money(b.wages) + '. PF is taken on ' + money(b.base) + up + '. ESIC applies when these wages are ' + n(b.esicLimit) + ' or less a month.' :
      'PF wages = Basic + DA (' + money(b.base) + ')' + up + '. ESIC applies when monthly gross wages are ' + n(b.esicLimit) + ' or less.';
  }
  const monthName = m => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  /** The slip of one month. p = { slipNo, month, final, days, earnings, deductions, employer, net, opening, advances, paid, closing }. Until Admin has approved the month, a mark across the slip says so. */
  function paySlip(w, p) {
    const d = p.days, daily = w.category === 'Daily', earnings = p.earnings.slice(), deductions = p.deductions.slice();
    if (daily && p.opening) earnings.push(['Balance brought forward from last month', p.opening]);
    return slip(w, { slipNo: p.slipNo || 'DRAFT-' + p.month + '-' + w.empId, month: p.month, specimen: p.final ? '' : 'DRAFT, NOT YET APPROVED', net: p.net,
      stats: daily ? [['DAYS WORKED', d.worked], ['PAID HOLIDAYS', d.holiday], ['ABSENT', d.absent]].concat(d.overtime ? [['OVERTIME HOURS', d.overtime]] : []) : [['DAYS IN MONTH', d.month], ['PAID DAYS', d.paid], ['LOSS OF PAY DAYS', d.lossOfPay], ['WEEKLY OFFS', d.weekOff], ['HOLIDAYS', d.holiday]].concat(d.leave ? [['LEAVE', d.leave]] : []),
      earnings: earnings, deductions: deductions, employer: p.employer, advances: p.advances,
      note: daily ? 'Daily cash advances shown in D1\u2013D31 above are deducted in full from this wage period. ' + (p.employer ? basisText(p.basis) : 'PF and ESIC are not deducted for daily-wage employees.') + (p.paid ? ' Paid during the month: \u20b9 ' + money(p.paid) + '. Still to be paid: \u20b9 ' + money(p.closing) + '.' : '') : basisText(p.basis) });
  }
  /** Several documents in one print, each on its own page. each: how many stand on one page. */
  function several(list, title, each) {
    return Object.assign({}, list[0], { title: title, reference: list.length === 1 ? list[0].reference : list.length + '-' + C.todayIndia(), html: list.map((d, i) => '<div style="' + (i % (each || 1) === (each || 1) - 1 && i < list.length - 1 ? 'break-after:page' : '') + '">' + d.html + '</div>').join('') });
  }

  // ---------------------------------------------------------------- Reports and labels
  const HEAD = (title, sub) => '<div class="rep-head"><img src="icons/logo.png" alt="BALSONS"><div><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></div></div>';
  const REPORT_CSS = '.rep-head{display:flex;justify-content:space-between;align-items:center;border-bottom:2.5px solid #003B47;padding-bottom:6px;margin-bottom:10px}.rep-head img{height:34px}.rep-head div{text-align:right}.rep-head b{display:block;font-size:14px;font-weight:900;color:#003B47;text-transform:uppercase}.rep-head span{font-size:10px;color:#475569}.rep-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px;font-size:10px}.rep-tiles div{border:1px solid #cbd5e1;padding:6px;border-radius:4px}h4{font-size:11px;font-weight:800;margin:10px 0 4px}.rep{font-size:9px}.rep th{background:#f1f5f9}.rep td,.rep th{border:1px solid #cbd5e1;padding:3px}.rep tr{break-inside:avoid}thead{display:table-header-group}';
  const table = (heads, rows, none) => '<table class="rep"><thead><tr>' + heads.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + (rows.length ? rows.map(r => '<tr>' + r.map(x => '<td>' + esc(x) + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + heads.length + '" style="text-align:center">' + esc(none) + '</td></tr>') + '</tbody></table>';
  /** g: inward, outward, vehicles, visitors, challans and items of the Gate, as they are on this device. */
  function dailyReport(date, g) {      // g.workers: rows of the workers who came in that day, already readable. g.made: the challans made that day
    const linesOf = c => g.items.filter(i => i.ref === c.ref && i.status !== 'Cancelled');
    const L = letterhead(), on = list => list.filter(x => x.date === date && x.status !== 'Cancelled'), india = t => t ? new Date(Date.parse(t) + 19800000).toISOString().slice(0, 10) : '';
    const inn = on(g.inward), out = on(g.outward), open = g.challans.filter(c => c.type === 'Returnable' && c.date <= date && (c.status === 'Open' || c.status === 'Partially Returned')), veh = g.vehicles.filter(v => india(v.timeIn) === date && v.status !== 'Cancelled'), vis = g.visitors.filter(v => india(v.timeIn) === date && v.status !== 'Cancelled');
    const move = (list, to) => table(['Ref', 'Cat', to, 'Item', 'Qty', 'Vehicle'], list.map(m => [m.ref || 'Waiting', m.category, m.party, m.description, m.qty + ' ' + m.unit, m.vehicle]), 'No entry on this day.');
    return { css: REPORT_CSS, reference: 'GATE-' + date, title: 'Daily gate report', html: HEAD('Daily Main Gate Report', L.site + ' · Date: ' + dmy(date)) + '<div class="rep-tiles"><div><b>Inward:</b> ' + inn.length + '</div><div><b>Outward:</b> ' + out.length + '</div><div><b>Vehicles:</b> ' + veh.length + ' · <b>Visitors:</b> ' + vis.length + '</div><div><b>Open Returnables:</b> ' + open.length + '</div></div>' +
      '<h4>Material Inward (' + inn.length + ')</h4>' + move(inn, 'From') + '<h4>Material Outward (' + out.length + ')</h4>' + move(out, 'To') +
      (g.made ? '<h4>Challans Made (' + g.made.length + ')</h4>' + table(['Ref', 'Type', 'To', 'Items', 'Vehicle', 'Status'], g.made.map(c => [c.ref || 'Waiting', c.type, (c.receiver || {}).name || '-', linesOf(c).map(i => i.description + ' ' + i.qty + ' ' + i.unit).join(', '), c.vehicle || '-', c.status]), 'No challan was made on this day.') : '') +
      '<h4>Vehicles (' + veh.length + ')</h4>' + table(['No', 'Vehicle', 'Driver', 'Purpose', 'In', 'Out'], veh.map(v => [v.vehicleEntryId, v.vehicle, v.driver, v.purpose, when(v.timeIn), v.timeOut ? when(v.timeOut) : v.status === 'Left' ? 'Not marked out' : 'Inside']), 'No vehicle on this day.') +
      '<h4>Visitors (' + vis.length + ')</h4>' + table(['Pass', 'Name', 'Host', 'Purpose', 'In', 'Out'], vis.map(v => [v.passNo, v.name, v.host, v.purpose, when(v.timeIn), v.timeOut ? when(v.timeOut) : v.status === 'Left' ? 'Not marked out' : 'Inside']), 'No visitor on this day.') +
      (g.workers ? '<h4>Workers (' + g.workers.length + ')</h4>' + table(['No', 'ID', 'Name', 'Department', 'In', 'Out'], g.workers, 'No worker was checked in on this day.') : '') +
      '<h4>Pending Returnable Challans (' + open.length + ')</h4>' + table(['Ref', 'Vehicle', 'Expected Back', 'Totals', 'Pending', 'Status'], open.map(c => { const l = linesOf(c); return [c.ref, c.vehicle || '-', dmy(c.expectedBack), unitTotals(l), unitTotals(l.map(i => ({ qty: C.pending(i), unit: i.unit }))), c.status]; }), 'No pending returnable challan.') };
  }
  /** Asset labels, 3 beside each other. The code holds the number only. */
  function toolLabels(tools) {
    return { reference: 'LABELS-' + C.todayIndia(), title: tools.length + ' QR labels', css: REPORT_CSS + '.lab{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.lab>div{border:1.5px solid #0396AF;border-radius:8px;padding:8px;display:flex;gap:8px;align-items:center;break-inside:avoid;font-size:10px;line-height:1.3;min-width:0}.lab img{width:68px;height:68px;flex:none}.lab b{display:block;font-size:12px;color:#003B47}.lab em{color:#C83233;font-style:normal;font-weight:700}',
      html: HEAD('BALSONS Asset QR Labels', tools.length + ' labels') + '<div class="lab">' + tools.map(t => '<div><img src="' + B.qr.image(B.qr.text('tool', t.itemId), 160) + '" alt=""><div><b>' + esc(t.itemId) + '</b>' + esc(String(t.name).slice(0, 48)) + '<br>Bin: ' + esc(t.bin || 'not set') + (t.certDueDate ? '<br><em>TPI: ' + esc(dmy(t.certDueDate)) + '</em>' : '') + '</div></div>').join('') + '</div>' };
  }
  /** A simple document from sections: [[title, [[label, value]] or { heads, rows }]]. Used for the Dossier. */
  function sheet(o) {
    return { css: REPORT_CSS + '.kv{display:grid;grid-template-columns:1fr 1fr;gap:0 18px;font-size:11px}.kv div{display:flex;justify-content:space-between;gap:10px;border-bottom:1px solid #e2e8f0;padding:4px 0}.kv span{color:#475569}.kv b{text-align:right}', reference: o.reference, title: o.title,
      html: HEAD(o.title, o.sub || '') + o.sections.map(([h, x]) => '<h4>' + esc(h) + '</h4>' + (Array.isArray(x) ? '<div class="kv">' + x.map(p => '<div><span>' + esc(p[0]) + '</span><b>' + esc(p[1] === '' || p[1] === undefined ? '—' : p[1]) + '</b></div>').join('') + '</div>' : table(x.heads, x.rows, x.none || 'None'))).join('') };
  }

  /** One page with the identity and the certificates of a worker. full: the Aadhaar and PAN numbers are printed in full. */
  function dossier(w, certs, o) {
    const id = v => !v ? '\u2014' : o.full ? v : 'XXXX XXXX ' + String(v).slice(-4), c = (type, name) => { const x = certs.filter(k => k.type === type); return (x.length ? x : [{}]).map(k => [name, k.status === 'Verified' && k.expiry && k.expiry < C.todayIndia() ? 'Expired' : k.result || k.status || 'No record', k.reference || '\u2014', dmy(k.issue), dmy(k.expiry)]); };
    return { css: REPORT_CSS + '.who{display:flex;gap:16px;align-items:center;margin-bottom:12px;font-size:12px;line-height:1.7}.who img{width:72px;height:84px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1}.rep{font-size:11px}.rep td,.rep th{padding:7px}', reference: 'DOS-' + w.empId, title: 'Compliance dossier',
      html: HEAD('Employee Compliance & Verification Dossier', w.empId + ' \u00b7 ' + (CATEGORY[w.category] || w.category)) + '<div class="who">' + (o.photo ? '<img src="' + esc(o.photo) + '" alt="">' : '') + '<div><b>Name:</b> ' + esc(w.name) + ' \u00b7 <b>Trade:</b> ' + esc(w.trade || '\u2014') + ' (' + esc(w.dept || '\u2014') + ')<br><b>Site:</b> ' + esc(w.site || letterhead().site) + (o.agency ? ' \u00b7 <b>Contractor:</b> ' + esc(o.agency) : '') + '<br><b>Aadhaar:</b> ' + esc(id(w.aadhaar)) + ' \u00b7 <b>PAN:</b> ' + esc(id(w.pan)) + ' \u00b7 <b>Mobile:</b> ' + esc(w.phone || '\u2014') + '<br><b>Joined:</b> ' + dmy(w.joinDate) + ' \u00b7 <b>Status:</b> ' + esc(w.status) + '</div></div>' +
        table(['Compliance item', 'Status', 'Reference', 'Issue or exam', 'Expiry'], c('Police', 'Police verification').concat(c('Medical', 'Medical fitness'), c('Safety', 'Safety induction'), c('Trade', 'Trade certificate')), 'None') + '<h4>Documents in the vault</h4>' + table(['No', 'Document', 'Saved on'], o.files.map(f => [f.documentId, f.category || f.title, dmy(String(f.createdAt || '').slice(0, 10))]), 'No document is saved for this worker.') };
  }

  /** Shows the document in a window, with a Print button. */
  function show(d) {
    B.ui.openWindow(d.title + ' ' + d.reference, '<div class="bp-row" style="margin-bottom:12px"><button type="button" class="bp-btn" id="d-print">Print or save as PDF</button><span class="bp-muted">Set the scale to 100% in the print window.</span></div><div class="bp-paper"></div>', box => {
      const p = B.paper.preview(box.querySelector('.bp-paper'), d.html, d);
      B.ui.$('d-print').onclick = async () => { (await p).print(); if (d.printed) d.printed(); };
    }, { wide: true });
  }
  B.docs = { show: show, several: several, paySlip: paySlip, dossier: dossier, cardLink: cardLink, monthName: monthName, page: HEAD, table: table, REPORT_CSS: REPORT_CSS, idCard: idCard, slip: slip, slipPreview: slipPreview, challan: challan, dailyReport: dailyReport, toolLabels: toolLabels, sheet: sheet, unitTotals: unitTotals, words: words, dmy: dmy, letterhead: letterhead, CATEGORY: CATEGORY };
})(self);
