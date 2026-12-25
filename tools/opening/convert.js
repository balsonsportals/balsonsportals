/* Turns the filled workbook "Starting records" into one file that the HR Portal can import into an empty LIVE.
 * It runs on the computer of HR. Nothing is sent anywhere. The gateway checks every record once more when the file is imported. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports, D = root.BALSONS_DICTIONARY || require('../../shared/dictionary.js'), C = root.BALSONS_CHECKS || require('../../shared/checks.js'), Y = root.BALSONS_PAYROLL || require('../../shared/payroll.js');
  const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1)), MARKS = { Attendance: ['P', 'A', 'HD', 'WO', 'PH', 'L'], Contract_Muster: ['P', 'HD', 'A'] };
  const words = (t, n) => D.field(t, n).one;
  /* [heading, field, extra]. need: must be filled. list: the words to choose from. note: what stands in the heading's comment. */
  const SHEETS = {
    'Contractors': { table: 'Contractors', cols: [['Agency', 'agency', { need: true }], ['Contact person', 'contact'], ['Mobile', 'phone'], ['Address', 'address'], ['GSTIN', 'gstin'], ['PAN', 'pan'], ['Labour licence no', 'licenceNo'], ['Licence expiry', 'licenceExpiry'], ['PF code', 'pfCode'], ['ESIC code', 'esicCode'], ['Insurance expiry', 'insuranceExpiry'], ['Headcount limit', 'headcountLimit']] },
    'Work orders': { table: 'Work_Orders', cols: [['Agency', '', { need: true, note: 'Exactly as on the sheet Contractors' }], ['Work order no', 'number', { need: true }], ['Scope', 'scope'], ['Site', 'site'], ['Start', 'start'], ['End', 'end'], ['Value', 'value'], ['Tax treatment', 'taxTreatment', { list: words('Work_Orders', 'taxTreatment'), note: 'Leave it empty until the accountant has answered' }], ['Retention %', 'retentionPercent']] },
    'Trade rates': { table: 'Work_Order_Rates', cols: [['Agency', '', { need: true }], ['Work order no', '', { need: true }], ['Trade', 'trade', { need: true, note: 'The same word as the trade of the workers' }], ['Rate per day', 'rate', { need: true }], ['Overtime rate per hour', 'otRate'], ['From date', 'startDate', { need: true }]] },
    'Workers': { table: 'Employees', cols: [
      ['Employee ID', 'empId', { note: 'The ID on the present card, such as BHLS-OR-D-012. Leave it empty for a new number' }], ['Category', 'category', { need: true, list: words('Employees', 'category') }], ['Name', 'name', { need: true }], ['Trade', 'trade'], ['Department', 'dept', { list: D.WORK_DEPARTMENTS }], ['Site', 'site'], ['Join date', 'joinDate', { need: true }],
      ['Mobile', 'phone'], ['Blood group', 'blood'], ['Emergency contact', 'emergency'], ['Father or guardian', 'father'], ['Date of birth', 'dob'], ['Gender', 'gender', { list: ['Male', 'Female', 'Other'] }], ['Address', 'address'], ['Qualification', 'qualification'],
      ['Aadhaar', 'aadhaar'], ['PAN', 'pan'], ['UAN', 'uan'], ['ESIC no', 'esic'], ['Bank', 'bank'], ['Bank account', 'account'], ['IFSC', 'ifsc'],
      ['Basic', 'basic'], ['DA', 'da'], ['HRA', 'hra'], ['Conveyance', 'conveyance'], ['Allowance', 'allowance'], ['TDS', 'tds'], ['Daily rate', 'dailyRate', { note: 'Daily workers. Write TBD when it is not agreed yet. The worker is then held out of the payroll' }], ['Food allowance per day', 'bata'], ['Overtime rate per hour', 'otRate'], ['Advance instalment per month', 'advance'], ['Canteen, mess and other per month', 'otherCut'], ['Leave days per year', 'leaveYear'],
      ['Agency', '', { note: 'Contract workers only' }], ['Work order no', '', { note: 'Contract workers only' }], ['Opening balance', '', { note: 'Daily workers only. What was still to pay at the end of the last month. Use a minus sign when the worker owes money' }]] },
    'Certificates': { table: 'Compliance', cols: [['Worker', '', { need: true, note: 'The employee ID, or the name exactly as on the sheet Workers' }], ['Type', 'type', { need: true, list: words('Compliance', 'type') }], ['Reference', 'reference'], ['Issue date', 'issue'], ['Expiry date', 'expiry'], ['Result', 'result', { list: words('Compliance', 'result') }], ['Remarks', 'remarks']] },
    'Contractor advances': { table: 'Contract_Advances', cols: [['Agency', '', { need: true }], ['Date', 'date', { need: true }], ['Amount still open', 'amount', { need: true }], ['Method', 'method'], ['Reference', 'reference'], ['Purpose', 'purpose'], ['Recovery plan', 'recoveryPlan', { note: 'An amount for each bill, such as 5000, or a percentage, such as 10%' }]] },
    'Muster': { cols: [['Month', '', { need: true, note: 'Such as 2026-12' }], ['Worker', '', { need: true }]].concat(DAYS.map(d => [d, ''])) },
    'Overtime hours': { cols: [['Month', '', { need: true }], ['Worker', '', { need: true }]].concat(DAYS.map(d => [d, ''])) },
    'Daily advances': { cols: [['Month', '', { need: true }], ['Worker', '', { need: true }]].concat(DAYS.map(d => [d, ''])) }
  };
  const ORDER = ['Contractors', 'Work orders', 'Trade rates', 'Workers', 'Certificates', 'Contractor advances', 'Muster', 'Overtime hours', 'Daily advances'];
  const text = v => v === undefined || v === null ? '' : String(v).trim().replace(/[ \u00a0]+/g, ' '), same = (a, b) => Y.same(text(a), text(b));

  /** Excel keeps a date as the number of days since 1899-12-30. People also type 5-1-2027 or 05/01/2027, always the day first. */
  function date(v) {
    if (typeof v === 'number') return v > 10000 && v < 80000 ? new Date(Math.round((Math.floor(v) - 25569) * 86400000)).toISOString().slice(0, 10) : String(v);
    const s = text(v), m = s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/);
    return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : s;
  }
  function month(v) { const d = date(v), s = text(v), m = s.match(/^(\d{1,2})[-/. ](\d{4})$/); return m ? m[2] + '-' + m[1].padStart(2, '0') : /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.slice(0, 7) : s; }

  /** book: { sheet name: rows of cells, the first row with the headings }. o: { environment, today, payMonth, savedAt } */
  function convert(book, o) {
    const today = o.today || C.todayIndia(), problems = [], tables = {}, say = (sheet, row, message) => problems.push({ sheet: sheet, row: row, message: message });
    const have = {}; Object.keys(book).forEach(n => { have[n.trim().toLowerCase()] = book[n]; });
    const read = name => {
      const rows = have[name.toLowerCase()], def = SHEETS[name];
      if (!rows) { say(name, 0, 'This sheet is missing. Use the workbook as it was given.'); return []; }
      const heads = (rows[0] || []).map(h => text(h).replace(/\s*\*$/, '').toLowerCase()), at = def.cols.map(c => heads.indexOf(c[0].toLowerCase()));
      def.cols.forEach((c, i) => { if (at[i] === -1) say(name, 1, 'The column "' + c[0] + '" is missing.'); });
      return rows.slice(1).map((r, i) => { const x = { sheet: name, row: i + 2, get: h => { const k = at[def.cols.findIndex(c => c[0] === h)]; return k === undefined || k === -1 || r[k] === undefined || r[k] === null ? '' : r[k]; } }; x.empty = def.cols.every(c => text(x.get(c[0])) === ''); return x; }).filter(x => !x.empty);
    };
    const add = (table, x, key, data) => {
      const rec = { recordId: 'opening-' + key.replace(/\|/g, '-') };
      D.TABLES[table].fields.forEach(f => { if (data[f.name] !== undefined && data[f.name] !== '') rec[f.name] = C.clean(f, data[f.name]); });
      const full = {}; D.TABLES[table].fields.forEach(f => { full[f.name] = rec[f.name] === undefined ? '' : rec[f.name]; });
      const bad = C.validate(table, full); Object.keys(bad).forEach(k => say(x.sheet, x.row, bad[k]));
      (tables[table] = tables[table] || []).push(rec); return rec;
    };
    const cells = x => {
      const data = {}, def = SHEETS[x.sheet];
      def.cols.forEach(c => {
        const v = x.get(c[0]), f = c[1] && D.field(def.table, c[1]);
        if (c[2] && c[2].need && text(v) === '') say(x.sheet, x.row, c[0] + ' is needed.');
        if (!f || text(v) === '') return;
        if (typeof v === 'number' && f.type === 's' && (Math.abs(v) >= 1e15 || !Number.isInteger(v))) { say(x.sheet, x.row, c[0] + ' was kept by Excel as a number and has lost digits. Set the cell to Text and type it again.'); return; }
        data[c[1]] = f.type === 'd' ? date(v) : v;
        if (c[2] && c[2].list) { const hit = c[2].list.find(w => same(w, v)); if (hit) data[c[1]] = hit; else say(x.sheet, x.row, c[0] + ' must be one of: ' + c[2].list.join(', ') + '.'); }
      });
      return data;
    };
    const number = (code, n, rec) => { const s = D.SERIES[code]; return s.text.replace('{FY}', C.financialYear(today)).replace('{CAT}', s.by && rec ? s.letters[rec[s.by]] : '') + String(n).padStart(s.digits, '0'); };
    const late = (x, what, d) => { if (d && d > today) say(x.sheet, x.row, what + ' cannot be in the future.'); };

    const firms = [], orders = [], workers = [];
    read('Contractors').forEach((x, i) => {
      const d = cells(x); if (firms.some(f => same(f.agency, d.agency))) say(x.sheet, x.row, d.agency + ' stands here twice.');
      if (d.headcountLimit && Number(d.headcountLimit) % 1) say(x.sheet, x.row, 'The headcount limit is a whole number.');
      firms.push(add('Contractors', x, number('CON', i + 1), Object.assign(d, { contractorId: number('CON', i + 1), status: 'Active' })));
    });
    const firm = x => { const name = text(x.get('Agency')), f = firms.find(k => same(k.agency, name)); if (name && !f) say(x.sheet, x.row, 'The agency "' + name + '" is not on the sheet Contractors.'); return f; };
    const order = (x, f) => { const no = text(x.get('Work order no')), w = f && orders.find(k => k.contractorId === f.contractorId && same(k.number, no)); if (f && no && !w) say(x.sheet, x.row, 'Work order "' + no + '" of ' + f.agency + ' is not on the sheet Work orders.'); return w; };
    read('Work orders').forEach((x, i) => {
      const f = firm(x), d = cells(x), key = number('WO', i + 1);
      if (f && orders.some(k => k.contractorId === f.contractorId && same(k.number, d.number))) say(x.sheet, x.row, 'Work order ' + d.number + ' of ' + f.agency + ' stands here twice.');
      if (f) orders.push(add('Work_Orders', x, key, Object.assign(d, { workOrderId: key, contractorId: f.contractorId, status: 'Active' })));
    });
    read('Trade rates').forEach((x, i) => {
      const w = order(x, firm(x)), d = cells(x), key = number('WOR', i + 1);
      if (w && (tables.Work_Order_Rates || []).some(k => k.workOrderId === w.workOrderId && same(k.trade, d.trade) && k.startDate === d.startDate)) say(x.sheet, x.row, 'This rate stands here twice.');
      if (text(d.rate) !== '' && !(Number(d.rate) > 0)) say(x.sheet, x.row, 'The rate must be more than 0.');
      if (w) add('Work_Order_Rates', x, key, Object.assign(d, { rateLineId: key, workOrderId: w.workOrderId, status: 'Active' }));
    });

    // Workers. IDs on present cards are kept, and new numbers start after the highest of them.
    const list = read('Workers').map(x => ({ x: x, d: cells(x) })), most = {}, used = {}, ids = {}, openings = [];
    list.forEach(w => {
      const L = D.SERIES.EMP.letters[w.d.category]; w.d.empId = text(w.d.empId).toUpperCase(); if (!w.d.empId || !L) return;
      const m = w.d.empId.match(/^BHLS-OR-([MDC])-(\d{3,})$/);
      if (!m) say(w.x.sheet, w.x.row, 'The employee ID ' + w.d.empId + ' must look like ' + number('EMP', 12, w.d) + '.');
      else if (m[1] !== L) say(w.x.sheet, w.x.row, w.d.empId + ' does not fit the category ' + w.d.category + '. Its letter must be ' + L + '.');
      else { if (used[w.d.empId]) say(w.x.sheet, w.x.row, w.d.empId + ' stands here twice.'); used[w.d.empId] = true; most[L] = Math.max(most[L] || 0, Number(m[2])); }
    });
    list.forEach(w => {
      const x = w.x, d = w.d, L = D.SERIES.EMP.letters[d.category]; if (!L) return;
      if (!d.empId) { most[L] = (most[L] || 0) + 1; d.empId = number('EMP', most[L], d); w.fresh = true; }
      late(x, 'The join date', d.joinDate);
      const open = x.get('Opening balance');
      if (d.category === 'Contract') {
        SHEETS.Workers.cols.filter(c => ['basic', 'da', 'hra', 'conveyance', 'allowance', 'tds', 'dailyRate', 'bata', 'otRate', 'bank', 'account', 'ifsc', 'advance', 'otherCut'].includes(c[1]) && d[c[1]] !== undefined).forEach(c => say(x.sheet, x.row, 'A contract worker is paid by the contractor. Leave ' + c[0] + ' empty.'));
        if (!text(x.get('Agency'))) say(x.sheet, x.row, 'A contract worker needs an agency.');
        const f = firm(x), o = order(x, f); if (f) d.contractorId = f.contractorId; if (o) d.workOrderId = o.workOrderId;
      } else if (text(x.get('Agency')) || text(x.get('Work order no'))) say(x.sheet, x.row, 'Only a contract worker has an agency and a work order.');
      if (d.category !== 'Daily' && text(open) !== '') say(x.sheet, x.row, 'Only a daily worker has an opening balance.');
      const rec = add('Employees', x, d.empId, Object.assign(d, { status: 'Active', dailyRate: d.dailyRate === undefined ? C.TBD : d.dailyRate }));
      if (rec.aadhaar) { if (ids[rec.aadhaar]) say(x.sheet, x.row, 'The same Aadhaar number stands in row ' + ids[rec.aadhaar] + '.'); ids[rec.aadhaar] = x.row; }
      workers.push(rec);
      if (d.category === 'Daily' && text(open) !== '' && Number(open) !== 0) openings.push([x, rec, Number(String(open).replace(/,/g, ''))]);
    });
    const worker = x => {
      const v = text(x.get('Worker')), hit = workers.filter(w => w.empId === v.toUpperCase()), named = hit.length ? hit : workers.filter(w => same(w.name, v));
      if (v && !named.length) say(x.sheet, x.row, '"' + v + '" is not on the sheet Workers.'); if (named.length > 1) say(x.sheet, x.row, 'There are ' + named.length + ' workers with the name "' + v + '". Use the employee ID.');
      return named.length === 1 ? named[0] : null;
    };
    const once = {};
    read('Certificates').forEach((x, i) => {
      const w = worker(x), d = cells(x), key = number('CMP', i + 1); if (!w) return;
      if (d.type && d.type !== 'Trade') { if (once[w.empId + d.type]) say(x.sheet, x.row, w.empId + ' already has a ' + d.type + ' line.'); once[w.empId + d.type] = true; }
      add('Compliance', x, key, Object.assign(d, { complianceId: key, empId: w.empId, status: 'Pending' }));      // HR confirms it in the portal after reading the paper
    });
    read('Contractor advances').forEach((x, i) => {
      const f = firm(x), d = cells(x), key = number('ADV', i + 1); late(x, 'The date', d.date); if (!f) return;
      if (text(d.amount) !== '' && !(Number(d.amount) > 0)) say(x.sheet, x.row, 'The amount must be more than 0.');
      if (!Y.planOk(text(d.recoveryPlan))) say(x.sheet, x.row, 'Write the recovery plan as an amount for each bill, for example 5000, or as a percentage, for example 10%.');
      add('Contract_Advances', x, key, Object.assign(d, { advanceId: key, contractorId: f.contractorId, balance: d.amount, status: 'Open' }));
    });

    // ---- One line for each worker and month
    const lines = (name, fn) => { const seen = {}; read(name).forEach(x => {
      cells(x); const w = worker(x), m = month(x.get('Month')); if (!w) return;
      if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(m)) { say(name, x.row, 'Write the month like 2026-12.'); return; }
      if (seen[m + w.empId]) { say(name, x.row, w.empId + ' already has a line for ' + m + '.'); return; } seen[m + w.empId] = true;
      DAYS.forEach(n => { const v = x.get(n); if (text(v) === '') return; if (Number(n) > Y.monthLength(m)) { say(name, x.row, 'Day ' + n + ' does not exist in ' + m + '.'); return; } fn(x, w, m, Number(n), v, Y.dayOf(m, Number(n))); });
    }); };
    const marks = {};
    lines('Muster', (x, w, m, n, v, day) => {
      const contract = w.category === 'Contract', table = contract ? 'Contract_Muster' : 'Attendance', mark = text(v).toUpperCase(), key = day + '|' + w.empId;
      if (!MARKS[table].includes(mark)) { say(x.sheet, x.row, 'Day ' + n + ': "' + text(v) + '" is not a mark. Use ' + MARKS[table].join(', ') + '.'); return; }
      if (!Y.inService(w, day)) { say(x.sheet, x.row, 'Day ' + n + ': ' + w.empId + ' joined on ' + w.joinDate + '.'); return; }
      if (day > today) { say(x.sheet, x.row, 'Day ' + n + ' has not come yet.'); return; }
      const d = { date: day, empId: w.empId, mark: mark, status: 'Active' };
      if (contract) {
        const o = orders.find(k => k.workOrderId === w.workOrderId); if (!o) { say(x.sheet, x.row, w.empId + ' has no work order on the sheet Workers.'); return; }
        if ((o.start && day < o.start) || (o.end && day > o.end)) { say(x.sheet, x.row, 'Day ' + n + ': work order ' + o.number + ' does not cover it.'); return; }
        Object.assign(d, { musterId: key, workOrderId: o.workOrderId, trade: w.trade, manDay: Y.MAN_DAY[mark], closed: false });
      } else Object.assign(d, { attendanceId: key, site: w.site });
      marks[key] = add(table, x, key, d);
    });
    lines('Overtime hours', (x, w, m, n, v, day) => {
      const rec = marks[day + '|' + w.empId], bad = C.problem(D.field('Attendance', 'otHours'), C.clean(D.field('Attendance', 'otHours'), v));
      if (Number(v) === 0) return;
      if (bad) say(x.sheet, x.row, 'Day ' + n + ': ' + bad); else if (!rec || ['A', 'L'].includes(rec.mark)) say(x.sheet, x.row, 'Day ' + n + ': there is overtime, but the worker was not at work on the sheet Muster.'); else rec.otHours = Number(v);
    });
    lines('Daily advances', (x, w, m, n, v, day) => {
      if (w.category !== 'Daily') { say(x.sheet, x.row, w.empId + ' is not a daily worker.'); return; } if (day > today) { say(x.sheet, x.row, 'Day ' + n + ' has not come yet.'); return; }
      const key = m + '|' + w.empId + '|' + n; add('Daily_Advances', x, key, { dailyAdvanceId: key, month: m, empId: w.empId, day: n, amount: v, status: 'Active' });
    });
    if (openings.length) {
      const m = o.payMonth || '', id = m + '|Daily';
      if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(m)) say('Workers', 0, 'Choose the first pay month, because there are opening balances.');
      else { add('Pay_Runs', openings[0][0], id, { payRunId: id, month: m, category: 'Daily', status: 'Draft', pfCap: true }); openings.forEach((p, i) => { if (!isFinite(p[2])) { say('Workers', p[0].row, 'The opening balance must be a number.'); return; } const key = number('PAY', i + 1); add('Pay_Lines', p[0], key, { slipNo: key, payRunId: id, empId: p[1].empId, opening: p[2], status: 'Active' }); }); }
    }

    const count = t => (tables[t] || []).length, total = (t, n) => Y.paise((tables[t] || []).reduce((s, r) => s + (Number(r[n]) || 0), 0)), by = c => workers.filter(w => w.category === c).length;
    const summary = [['Contractors', count('Contractors')], ['Work orders', count('Work_Orders')], ['Trade rates', count('Work_Order_Rates')], ['Monthly workers', by('Monthly')], ['Daily workers', by('Daily')], ['Contract workers', by('Contract')], ['Daily workers without an agreed rate (TBD)', workers.filter(w => w.category === 'Daily' && w.dailyRate === C.TBD).length],
      ['Certificates, to be confirmed by HR', count('Compliance')], ['Contractor advances still open, rupees', total('Contract_Advances', 'amount')], ['Opening balances of daily workers, rupees', total('Pay_Lines', 'opening')], ['Days in the muster', count('Attendance') + count('Contract_Muster')], ['Daily advances, rupees', total('Daily_Advances', 'amount')]];
    const records = Object.keys(tables).reduce((s, t) => s + tables[t].length, 0);
    if (!records && !problems.length) say('Workers', 0, 'The workbook is empty.');
    return { problems: problems, summary: summary, records: records, given: list.filter(w => w.fresh).map(w => [w.d.empId, text(w.d.name)]),
      file: problems.length ? null : { system: 'BALSONS v2027', kind: 'HR backup', opening: true, environment: o.environment || 'LIVE', savedAt: o.savedAt || new Date().toISOString(), tables: tables } };
  }

  // ---------------------------------------------------------------- The .xlsx file: a zip with one XML file for each sheet
  async function unzip(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = {}; let end = bytes.length - 22;
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('This is not an Excel file (.xlsx).');
    for (let i = 0, at = v.getUint32(end + 16, true); i < v.getUint16(end + 10, true); i++) {
      const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + v.getUint16(at + 28, true))), local = v.getUint32(at + 42, true), from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), raw = bytes.slice(from, from + size);
      if (/\.(xml|rels)$/.test(name)) out[name] = how === 0 ? new TextDecoder().decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      at += 46 + v.getUint16(at + 28, true) + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    return out;
  }
  const plain = s => s.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const attr = (s, n) => { const m = s.match(new RegExp('(?:^|\\s)' + n + '="([^"]*)"')); return m ? plain(m[1]) : ''; };
  const inside = s => [...s.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map(m => plain(m[1] || '')).join('');
  async function readBook(bytes) {
    const z = await unzip(bytes), main = z['xl/workbook.xml'], links = {}, out = {};
    if (!main) throw new Error('This is not an Excel workbook (.xlsx).');
    for (const m of (z['xl/_rels/workbook.xml.rels'] || '').matchAll(/<Relationship\b([^>]*)>/g)) links[attr(m[1], 'Id')] = attr(m[1], 'Target').replace(/^\/?(xl\/)?/, 'xl/');
    const shared = [...(z['xl/sharedStrings.xml'] || '').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(m => inside(m[1] || ''));
    if (/date1904="(1|true)"/.test(main)) throw new Error('This workbook counts its dates from 1904. Copy the lines into the workbook that was given.');
    for (const m of main.matchAll(/<sheet\b([^>]*)>/g)) {
      const xml = z[links[attr(m[1], 'r:id')]] || '', rows = [];
      for (const r of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
        const at = (Number(attr(r[1], 'r')) || rows.length + 1) - 1, line = rows[at] = [];
        for (const c of (r[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const ref = attr(c[1], 'r').replace(/\d+/g, ''), col = ref ? [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : line.length, type = attr(c[1], 't'), v = (c[2] || '').match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
          line[col] = type === 'inlineStr' ? inside(c[2] || '') : !v ? '' : type === 's' ? shared[Number(v[1])] : type === 'str' || type === 'e' ? plain(v[1]) : type === 'b' ? v[1] === '1' : Number(v[1]);
        }
      }
      out[attr(m[1], 'name')] = Array.from(rows, r => Array.from(r || [], c => c === undefined ? '' : c));
    }
    return out;
  }
  const api = { SHEETS: SHEETS, ORDER: ORDER, convert: convert, readBook: readBook };
  if (node) module.exports = api;
  root.BALSONS_OPENING = api;
})(typeof globalThis === 'object' ? globalThis : this);
