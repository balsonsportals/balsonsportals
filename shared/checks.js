/* BALSONS v2027 field checks (Document 06, section 9). The page and the gateway run this same file. */
(function (root) {
  'use strict';
  const D = root.BALSONS_DICTIONARY || require('./dictionary.js');
  const TBD = 'TBD';
  const DECIMAL_UNITS = ['KG', 'TON', 'MTR', 'L', 'LTR', 'ML', 'CUM', 'CFT', 'SQM', 'RFT', 'HOUR', 'DAY'];

  function todayIndia() { return new Date(Date.now() + 19800000).toISOString().slice(0, 10); }
  /** April to March, for example 26-27. day: YYYY-MM-DD, or empty for today. */
  function financialYear(day) {
    const d = (day || todayIndia()).split('-').map(Number), y = d[1] >= 4 ? d[0] : d[0] - 1;
    return ('' + y).slice(-2) + '-' + ('' + (y + 1)).slice(-2);
  }
  function isDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const t = new Date(s + 'T00:00:00Z');
    return !isNaN(t) && t.toISOString().slice(0, 10) === s;
  }
  function isTime(s) { return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/.test(s) && !isNaN(Date.parse(s)); }

  function aadhaarOk(s) {                                   // Verhoeff check digit
    if (!/^[2-9]\d{11}$/.test(s)) return false;
    // two tables written as one line each: 10 rows of 10 digits, and 8 rows of 10 digits
    const d = '0123456789123406789523401789563401289567401239567859876043216598710432765982104387659321049876543210';
    const p = '01234567891576283094580379614289160435279453126870428657390127938064157046913258';
    let c = 0;
    for (let i = 0; i < 12; i++) c = Number(d[c * 10 + Number(p[(i % 8) * 10 + Number(s[11 - i])])]);
    return c === 0;
  }
  function gstinOk(s) {
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s)) return false;
    const abc = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let sum = 0;
    for (let i = 0; i < 14; i++) { const v = abc.indexOf(s[i]) * (i % 2 ? 2 : 1); sum += Math.floor(v / 36) + v % 36; }
    return abc[(36 - sum % 36) % 36] === s[14];
  }

  // Each rule: does the value pass, and what to tell the person when it does not.
  const RULES = {
    aadhaar: [aadhaarOk, 'must be a real 12-digit Aadhaar number'],
    pan: [function (s) { return /^[A-Z]{5}\d{4}[A-Z]$/.test(s); }, 'needs 5 letters, 4 digits and 1 letter'],
    gstin: [gstinOk, 'must be a correct 15-character GSTIN'],
    ifsc: [function (s) { return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(s); }, 'needs 4 letters, the digit 0, then 6 letters or digits'],
    account: [function (s) { return /^\d{6,20}$/.test(s); }, 'must be digits only'],
    uan: [function (s) { return /^\d{12}$/.test(s); }, 'must be 12 digits'],
    esic: [function (s) { return /^\d{10}$/.test(s); }, 'must be 10 digits'],
    mobile: [function (s) { return /^[6-9]\d{9}$/.test(s); }, 'must be 10 digits starting with 6, 7, 8 or 9'],
    month: [function (s) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(s); }, 'must be a month such as 2027-01'],
    notFuture: [function (s) { return s <= todayIndia(); }, 'cannot be in the future'],
    birth: [function (s) { const old = new Date(Date.parse(todayIndia()) - 14 * 365.25 * 86400000).toISOString().slice(0, 10); return s >= '1930-01-01' && s <= old; }, 'must be at least 14 years ago. Check the year'],
    overtime: [function (n) { return n >= 0 && n <= 16 && n * 2 === Math.floor(n * 2); }, 'must be 0 to 16 hours in steps of 0.5'],
    monthDays: [function (n) { return n <= 62 && n * 2 === Math.floor(n * 2); }, 'must be 0 to 62 days in steps of 0.5'],
    daysOfMonth: [function (n) { return n >= 1 && n <= 31 && n === Math.floor(n); }, 'must be 1 to 31 whole days'],
    monthHours: [function (n) { return n <= 744 && n * 2 === Math.floor(n * 2); }, 'must be 0 to 744 hours in steps of 0.5'],
    percent: [function (n) { return n >= 0 && n <= 100; }, 'must be 0 to 100'],
    moreThan0: [function (n) { return n > 0; }, 'must be more than 0'],
    email: [function (s) { return /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(s); }, 'must be an e-mail address'],
    udyam: [function (s) { return /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(s); }, 'looks like UDYAM-OD-01-0000001'],
    days: [function (n) { return n >= 0 && n <= 365 && n % 1 === 0; }, 'must be 0 to 365 whole days'],
    webLink: [function (s) { return /^https:\/\/[^\s"'<>]+$/.test(s); }, 'must be a link that starts with https://'],
    last4: [function (s) { return /^[A-Za-z0-9]{1,4}$/.test(s); }, 'takes the last 4 characters only. The full number is not kept'],
    vehicle: [function () { return true; }, '']              // an unusual number is allowed after a warning, see vehicleWarning
  };
  const UPPER = ['pan', 'gstin', 'ifsc', 'vehicle', 'udyam'];
  const NO_SPACES = ['aadhaar', 'pan', 'gstin', 'ifsc', 'account', 'uan', 'esic', 'mobile', 'vehicle'];

  function vehicleWarning(value) {
    const s = String(value || '').toUpperCase().replace(/[\s-]/g, '');
    if (!s || /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(s) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(s)) return '';
    return 'This does not look like an Indian vehicle number. Check it, then save it again if it is right.';
  }

  /** Turns what was typed into the stored form. Text stays plain text, a blank number stays blank and never becomes 0. */
  function clean(col, value) {
    if (value === null || value === undefined) return '';
    if (col.type === 'b') return value === true || value === 'YES';
    if (col.type === 'j') return value;
    if (col.type === 'n' || col.type === 'm' || col.type === 'q') {
      if (typeof value === 'string') {
        value = value.trim().replace(/,/g, '');
        if (value === '') return '';
        if (col.type === 'q' && value.toUpperCase() === TBD) return TBD;
      }
      const n = Number(value);
      return isFinite(n) ? n : String(value);                // text here fails the check below
    }
    let s = String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().replace(/^'+(?=[=+\-@'])/, '');      // Google Sheets takes a leading apostrophe for a sign of its own
    if (NO_SPACES.indexOf(col.check) !== -1) s = s.replace(/[\s-]/g, '');
    if (UPPER.indexOf(col.check) !== -1) s = s.toUpperCase();
    return s;
  }

  function problem(col, v) {
    const say = function (t) { return col.heading + ' ' + t + '.'; };
    if (v === '' || v === undefined || v === null) return col.req ? say('is needed') : '';
    if (col.type === 'j') return JSON.stringify(v).length > 20000 ? say('is too long') : '';
    if (col.type === 'b') return '';
    if (col.type === 'q' && v === TBD) return '';
    if (col.type === 'n' || col.type === 'm' || col.type === 'q') {
      if (typeof v !== 'number') return say(col.type === 'q' ? 'must be a number or TBD' : 'must be a number');
      if (v < 0 && !col.signed) return say('cannot be negative');
      if (col.type === 'm' && Math.abs(v * 100 - Math.round(v * 100)) > 1e-6) return say('can have 2 decimals at most');
    } else {
      if (col.type === 'd' && !isDate(v)) return say('must be a date');
      if (col.type === 't' && !isTime(v)) return say('must be a date and time');
      if (v.length > (col.type === 'l' ? 2000 : 300)) return say('is too long');
      if (col.one && col.one.indexOf(v) === -1) return say('must be one of: ' + col.one.join(', '));
    }
    const rule = col.check && RULES[col.check];
    return rule && !rule[0](v) ? say(rule[1]) : '';
  }

  // Checks that need more than one field: [table or *, first field, second field, message]
  const ORDER = [
    ['Leaves', 'from', 'to', 'The end date cannot be before the start date.'], ['Work_Orders', 'start', 'end', 'The end date cannot be before the start date.'],
    ['Compliance', 'issue', 'expiry', 'The expiry date cannot be before the issue date.'], ['Rentals', 'hireStart', 'hireEnd', 'The end date cannot be before the start date.'],
    ['Challans', 'date', 'expectedBack', 'The return date cannot be before the challan date.'], ['*', 'timeIn', 'timeOut', 'The time out cannot be before the time in.'], ['*', 'joinDate', 'exitDate', 'The exit date cannot be before the join date.'],
    ['*', 'tare', 'gross', 'The gross weight cannot be less than the tare weight.']
  ];

  /**
   * record: the full record as it will be after the change. changed: names of the fields being changed.
   * Returns { fieldName: message }. An empty object means that the record may be saved.
   */
  function validate(table, record, changed) {
    const bad = {};
    D.TABLES[table].fields.forEach(function (c) {
      if (changed && changed.indexOf(c.name) === -1 && record[c.name] !== '' && record[c.name] !== undefined) return;
      let p = problem(c, record[c.name]);
      // Approved leave, weekly offs and holidays can be written into the muster before their days come.
      if (p && table === 'Attendance' && c.name === 'date' && ['L', 'WO', 'PH'].indexOf(record.mark) !== -1 && isDate(record.date)) p = '';
      if (p) bad[c.name] = p;
    });
    ORDER.forEach(function (o) {
      const a = record[o[1]], b = record[o[2]];
      if ((o[0] === table || (o[0] === '*' && D.field(table, o[1]) && D.field(table, o[2]))) && a !== '' && a !== undefined && b !== '' && b !== undefined && b < a) bad[o[2]] = o[3];
    });
    const unit = record.unit || record.uom;
    if (typeof record.qty === 'number' && unit && DECIMAL_UNITS.indexOf(unit) === -1 && record.qty % 1 !== 0) bad.qty = 'Quantity can have decimals only for ' + DECIMAL_UNITS.join(', ') + '.';
    return bad;
  }

  /** none: no certificate needed. missing: needed, but no date is known. */
  function certState(tool) {
    if (!tool.certRequired) return 'none';
    if (!tool.certDueDate) return 'missing';
    const days = (Date.parse(tool.certDueDate) - Date.parse(todayIndia())) / 86400000;
    return days < 0 ? 'expired' : days <= 30 ? 'soon' : 'valid';
  }
  /** Has somebody entered the real stock? Every item starts with stock 0, and until somebody enters it that 0 says nothing. */
  function entered(tool) { return typeof tool.qty === 'number' && !!tool.qtyConfirmedAt; }
  /** At or below its reorder level. An item without an entered stock is not low: nobody knows. */
  function lowStock(tool) { return tool.status === 'Active' && entered(tool) && typeof tool.minPar === 'number' && tool.qty <= tool.minPar; }
  /** Why this tool cannot leave the store at all, or '' when it can. */
  function lockedWhy(tool) {
    if (tool.status !== 'Active') return tool.itemId + ' is not in use.';
    if (tool.qty === TBD) return tool.itemId + ' has no confirmed count (TBD). Confirm the count before it is issued.';
    return certState(tool) === 'expired' ? 'The certificate of ' + tool.itemId + ' has expired. It cannot be issued.' : '';
  }
  /** Why this tool cannot be issued to this worker, or '' when it can. worker: null for an outside party, who gets a tool pass. */
  function issueProblem(tool, worker, qty) {
    const locked = lockedWhy(tool);
    if (locked) return locked;
    if (worker && worker.status !== 'Active') return worker.name + ' is ' + String(worker.status).toLowerCase() + ' in the HR list. Only an active worker can receive a tool.';
    if (!(qty > 0)) return 'Quantity must be more than 0.';
    if (qty > tool.qty && !entered(tool)) return 'The stock of ' + tool.itemId + ' is not entered yet. Enter it on Tools We Have first.';
    if (qty > tool.qty) return 'Only ' + tool.qty + ' ' + tool.uom + ' of ' + tool.itemId + ' in stock.';
    if (qty % 1 !== 0 && DECIMAL_UNITS.indexOf(tool.uom) === -1) return 'Quantity can have decimals only for ' + DECIMAL_UNITS.join(', ') + '.';
    return '';
  }
  /** What a worker still holds of one loan. */
  function held(loan) { return loan.status === 'Open' ? Math.round((loan.qty - (loan.back || 0)) * 1000) / 1000 : 0; }
  /** What is still to come back on one line of a challan. */
  function pending(line) { return Math.round(((line.qty || 0) - (line.receivedBack || 0)) * 1000) / 1000; }

  /** One piece is written EA, NOS or PCS. */
  /** An order for work: nothing comes in at the Gate for it, and Store confirms that it is done. */
  function isWork(order) { return order.kind === 'Repair or testing' || order.kind === 'Service'; }
  /** The code of goods or a service that is not in the Store list. */
  function isOther(itemId) { return /^BUY-/.test(String(itemId || '')); }
  function sameUnit(a, b) { const one = ['EA', 'NOS', 'PCS']; return a === b || (one.indexOf(a) !== -1 && one.indexOf(b) !== -1); }

  /** What is wrong with a contractor today: ended, on hold, or a licence, insurance or work order that has run out. orders: all its work orders. */
  function contractorWarnings(con, orders) {
    const today = todayIndia(), out = [], open = orders.filter(function (o) { return o.status === 'Active'; });
    if (con.status === 'Ended' || con.status === 'Hold') out.push(con.agency + ' is marked as ' + (con.status === 'Ended' ? 'ended' : 'on hold') + '.');
    if (con.licenceExpiry && con.licenceExpiry < today) out.push('The labour licence of ' + con.agency + ' has expired.');
    if (con.insuranceExpiry && con.insuranceExpiry < today) out.push('The insurance of ' + con.agency + ' has expired.');
    if (orders.length && !open.some(function (o) { return !o.end || o.end >= today; })) out.push('No work order of ' + con.agency + ' is valid today.');
    return out;
  }
  /** The last day on which the police, medical and safety papers of one worker are all good, or '' when none of them runs out. A rejected paper counts as run out. The Gate gets this day only, and not which paper it is. */
  const REJECTED_DAY = '2000-01-01';
  function papersUntil(papers) {
    return papers.filter(function (c) { return c.type !== 'Trade' && (c.status === 'Rejected' || (c.expiry && c.status !== 'Cancelled')); }).map(function (c) { return c.status === 'Rejected' ? REJECTED_DAY : c.expiry; }).sort()[0] || '';
  }
  /** Why the guard should stop this worker, as a list of sentences. con: the contractor or null. inside: how many of its workers are inside now. */
  function entryWarnings(worker, con, orders, inside) {
    const out = [];
    if (worker.status !== 'Active') out.push(worker.name + ' is marked as ' + (worker.status === 'Hold' ? 'on hold' : String(worker.status).toLowerCase()) + ' by HR.');
    if (worker.papersUntil && worker.papersUntil < todayIndia()) out.push('A paper of ' + worker.name + ' is not valid. Ask HR.');
    if (!worker.contractorId) return out;
    if (!con) return out.concat('The contractor of this worker is not in the list.');
    contractorWarnings(con, orders).forEach(function (x) { out.push(x); });
    if (typeof con.headcountLimit === 'number' && inside >= con.headcountLimit) out.push('The headcount of ' + con.agency + ' is full: ' + inside + ' of ' + con.headcountLimit + ' are inside.');
    return out;
  }

  // ---- Dates that run out. One rule for the Expiry Radar, the morning e-mail, the Dossier and the department alerts.
  const DATE_GROUPS = [['expired', 'Expired or overdue', -1e9, -1], ['7', 'Within 7 days', 0, 7], ['15', 'Within 15 days', 8, 15], ['30', 'Within 30 days', 16, 30]];
  const WORKER_CERTIFICATES = ['Police', 'Medical', 'Safety', 'Trade'], MEASURING = 'Measuring & Testing Instruments';
  const WATCHED_KINDS = WORKER_CERTIFICATES.map(function (t) { return t + ' of a worker'; }).concat('Calibration', D.EXPIRY.slice(1).map(function (x) { return x.kind; }));
  /** Has this record a date that is still watched, however old the record is? */
  function isWatched(table, rec) { return D.EXPIRY.some(function (x) { return x.table === table && !!rec[x.date] && x.open.indexOf(rec.status) !== -1; }); }
  /**
   * Every watched date that has passed or comes within 30 days, the most urgent first. read(table) gives the records that the reader has.
   * A worker who left, a contractor that ended and an item without a certificate duty are not watched. The file of a certificate is not listed
   * beside the certificate itself, and an older file not beside the renewed one.
   */
  function watchList(read) {
    const got = {}, rows = function (t) { return got[t] || (got[t] = read(t)); };
    const today = Date.parse(todayIndia()), out = [], gone = ['Exited', 'Ended', 'Cancelled'];
    const index = function (table, key) { const m = {}; rows(table).forEach(function (r) { if (r[key]) m[r[key]] = r; m['@' + r.recordId] = r; }); return m; };
    const workers = index('Employees', 'empId'), vendors = index('Vendors', 'vendorId'), contractors = index('Contractors', 'contractorId'), tools = index('Tools', 'itemId'), certificate = {}, newest = {};
    const same = function (d) { return [d.department, d.reference, d.category, d.title].join('|'); };
    rows('Compliance').forEach(function (c) { const k = c.empId + '|' + c.type; if (c.expiry && (c.status === 'Pending' || c.status === 'Verified') && !(certificate[k] > c.expiry)) certificate[k] = c.expiry; });
    rows('Vault_Documents').forEach(function (d) { if (d.status === 'Active' && d.expiry && !(newest[same(d)] > d.expiry)) newest[same(d)] = d.expiry; });
    const type = {}; type[D.WORKER_FILES.police] = 'Police'; type[D.WORKER_FILES.medical] = 'Medical'; type[D.WORKER_FILES.cert] = 'Trade';
    const left = function (r) { return !!r && gone.indexOf(r.status) !== -1; };
    const counts = {
      Compliance: function (c) { return !!workers[c.empId] && !left(workers[c.empId]); },
      Work_Orders: function (o) { return !left(contractors[o.contractorId]); },
      Tools: function (t) { return t.certRequired === true; },
      Challans: function (c) { return c.type === 'Returnable'; },
      Vault_Documents: function (d) {
        const w = workers[d.reference], con = contractors[d.reference], t = tools[d.reference];
        if (left(w) || left(con) || newest[same(d)] > d.expiry) return false;
        const own = w ? certificate[d.reference + '|' + type[d.category]] : con ? { 'Labour licence': con.licenceExpiry, 'Insurance policy': con.insuranceExpiry }[d.category] : t && t.certRequired && (d.category === 'TPI certificate' || d.category === 'Calibration') ? t.certDueDate : '';
        return !own || own < d.expiry;
      }
    };
    D.EXPIRY.forEach(function (x) {
      rows(x.table).forEach(function (r) {
        if (!r[x.date] || x.open.indexOf(r.status) === -1 || (counts[x.table] && !counts[x.table](r))) return;
        const days = Math.round((Date.parse(r[x.date]) - today) / 86400000);
        if (days > 30) return;
        out.push({ table: x.table, field: x.date, rec: r, id: r[D.TABLES[x.table].key] || '', label: x.label.map(function (l) { return [l, l === 'vendorId' && vendors[r[l]] ? vendors[r[l]].name : r[l]]; }), date: r[x.date], days: days,
          kind: x.table === 'Compliance' ? r.type + ' of a worker' : x.table === 'Tools' && r.category === MEASURING ? 'Calibration' : x.kind });
      });
    });
    return out.sort(function (a, b) { return a.days - b.days; });
  }

  function mask(value) {
    const s = String(value || '');
    return s ? '\u2022\u2022\u2022\u2022' + (s.length > 4 ? s.slice(-4) : '') : '';
  }
  function pinProblem(pin) {
    pin = String(pin || '');
    if (!/^\d{6}$/.test(pin)) return 'The PIN must be exactly 6 digits.';
    if (/^(\d)\1{5}$/.test(pin) || /^(\d{2})\1\1$/.test(pin) || /^(\d{3})\1$/.test(pin) || '01234567890'.indexOf(pin) !== -1 || '09876543210'.indexOf(pin) !== -1) return 'That PIN is too easy to guess. Choose another one.';
    return '';
  }

  /** What stands at the Gate for each order line and Store has not decided about: { line number: quantity }. decided: { Gate reference: anything } */
  function atGate(inward, decided) {
    const m = {};
    inward.forEach(function (g) { if (g.orderLineId && g.status !== 'Cancelled' && !decided[g.ref]) m[g.orderLineId] = Math.round(((m[g.orderLineId] || 0) + g.qty) * 1000) / 1000; });
    return m;
  }
  /** What may still come on this order line. */
  function stillOpen(line, waiting) { return Math.max(0, Math.round((line.qty - (line.accepted || 0) - (waiting || 0)) * 1000) / 1000); }

  /** 1 worker, 2 workers. */
  function many(n, one, more) { return n + ' ' + (n === 1 ? one : more || one + 's'); }

  const C = { many: many, TBD: TBD, isWork: isWork, isOther: isOther, atGate: atGate, stillOpen: stillOpen, todayIndia: todayIndia, clean: clean, problem: problem, validate: validate, mask: mask, pinProblem: pinProblem, vehicleWarning: vehicleWarning, aadhaarOk: aadhaarOk, gstinOk: gstinOk, certState: certState, lowStock: lowStock, entered: entered, lockedWhy: lockedWhy, issueProblem: issueProblem, held: held, DECIMAL_UNITS: DECIMAL_UNITS, pending: pending, sameUnit: sameUnit, financialYear: financialYear, contractorWarnings: contractorWarnings, entryWarnings: entryWarnings, papersUntil: papersUntil, DATE_GROUPS: DATE_GROUPS, WATCHED_KINDS: WATCHED_KINDS, isWatched: isWatched, watchList: watchList };
  if (typeof module === 'object' && module.exports) module.exports = C;
  root.BALSONS_CHECKS = C;
})(typeof globalThis === 'object' ? globalThis : this);
