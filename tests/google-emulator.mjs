/* A small stand-in for the Google services that the gateway uses, so that it can be tested without a Google account.
 * It copies the behaviour of Sheets that causes faults: dates, numbers and formulas typed as text are converted unless the cell is plain text.
 * It is not Google. The setup report and the G1 checks prove the real thing. */
import vm from 'node:vm';
import crypto from 'node:crypto';
import { buildGateway } from '../tools/build-gateway.mjs';

export const OWNER = 'owner@example.com';
/* Invented company details, in the form of the private letterhead file. */
export const LETTERHEAD = { company: 'SAMPLE HEAVY LIFT PVT. LTD.', shortName: 'SAMPLE HEAVY LIFT', tagline: 'Sample services', address: ['Sample street 1,', 'Sample town'], phones: '000 111', email: 'office@example.com', website: 'www.example.com', motto: 'Sample motto', signatory: 'SAMPLE SIGNATORY',
  special: [['Sample lifting'], ['Sample logistics']], sectors: 'Sample sectors.', from: { name: 'Sample Sender', address: 'Sender road', gstin: '' }, to: { name: 'Sample Client', address: 'Client road', gstin: '' }, note: 'Sample note for job work.', site: 'JTRWF Project' };
let ids = 0;
const newId = p => p + '_' + String(++ids).padStart(6, '0') + '_' + crypto.randomBytes(8).toString('hex');
const toSigned = buf => Array.from(buf, b => (b > 127 ? b - 256 : b));
const iter = list => { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; };

class Sheet {
  constructor(name) { this.name = name; this.cells = []; this.formats = []; this.notes = {}; this.rules = {}; this.maxRows = 1000; this.maxCols = 26; }
  getName() { return this.name; }
  getMaxRows() { return this.maxRows; }
  getMaxColumns() { return this.maxCols; }
  insertRowsAfter(_, n) { this.maxRows += n; }
  moveNotes(to) { const n = {}; for (const k in this.notes) { const [a, b] = k.split(',').map(Number); n[to(a) + ',' + b] = this.notes[k]; } this.notes = n; }
  insertRowsBefore(r, n) { if (r > this.maxRows) throw new Error('Out of bounds'); for (const l of [this.cells, this.formats]) { while (l.length < r - 1) l.push(undefined); l.splice(r - 1, 0, ...Array.from({ length: n }, () => [])); } this.maxRows += n; this.moveNotes(a => a >= r ? a + n : a); }
  /** As Google: to is the row before which it goes, counted before the move. */
  moveRows(range, to) { const from = range.getRow(), n = range.getNumRows(); if (n !== 1 || to < 1 || to > this.maxRows + 1) throw new Error('Out of bounds'); const at = to > from ? to - 1 : to; for (const l of [this.cells, this.formats]) { while (l.length < Math.max(from, to - 1)) l.push(undefined); l.splice(at - 1, 0, l.splice(from - 1, 1)[0]); } this.moveNotes(a => a === from ? at : from < a && a <= at ? a - 1 : at <= a && a < from ? a + 1 : a); }
  insertColumnsAfter(_, n) { this.maxCols += n; }
  getLastRow() { for (let r = this.cells.length; r > 0; r--) if ((this.cells[r - 1] || []).some(v => v !== '' && v !== undefined)) return r; return 0; }
  getLastColumn() { return Math.max(0, ...this.cells.map(r => { let n = (r || []).length; while (n && (r[n - 1] === '' || r[n - 1] === undefined)) n--; return n; })); }
  deleteColumns(from, n) { this.cells.forEach(r => r && r.splice(from - 1, n)); this.maxCols -= n; }
  setFrozenRows() {}
  setColumnWidth() {}
  deleteRow(r) { if (r > this.maxRows) throw new Error('Out of bounds'); this.cells.splice(r - 1, 1); this.formats.splice(r - 1, 1); this.maxRows--; const n = {}; for (const k in this.notes) { const [a, b] = k.split(',').map(Number); if (a !== r) n[(a > r ? a - 1 : a) + ',' + b] = this.notes[k]; } this.notes = n; }
  getRange(r, c, h = 1, w = 1) {
    if (r < 1 || c < 1 || h < 1 || w < 1 || r + h - 1 > this.maxRows || c + w - 1 > this.maxCols) throw new Error(`Range out of bounds on ${this.name}: ${r},${c},${h},${w}`);
    const sh = this;
    const range = {
      getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => { const v = (sh.cells[r - 1 + i] || [])[c - 1 + j]; return v === undefined ? '' : v; })),
      setValues(vals) {
        if (vals.length !== h || vals.some(l => l.length !== w)) throw new Error('The number of rows or columns does not match.');
        vals.forEach((l, i) => l.forEach((v, j) => {
          (sh.cells[r - 1 + i] ||= [])[c - 1 + j] = Sheet.typed(v, ((sh.formats[r - 1 + i] || [])[c - 1 + j]));
        }));
        return range;
      },
      setNumberFormats(f) { f.forEach((l, i) => l.forEach((v, j) => { (sh.formats[r - 1 + i] ||= [])[c - 1 + j] = v; })); return range; },
      setFontWeight: () => range,
      getValue: () => range.getValues()[0][0], setValue: v => range.setValues(Array.from({ length: h }, () => Array(w).fill(v))), setNumberFormat: f => range.setNumberFormats(Array.from({ length: h }, () => Array(w).fill(f))),
      clearContent() { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (sh.cells[r - 1 + i]) sh.cells[r - 1 + i][c - 1 + j] = ''; return range; },
      getSheet: () => sh, getRow: () => r, getColumn: () => c, getNumRows: () => h, getNumColumns: () => w, getA1Notation: () => { const at = (x, y) => { let t = ''; for (; y; y = Math.floor((y - 1) / 26)) t = String.fromCharCode(65 + (y - 1) % 26) + t; return t + x; }; return at(r, c) + (h * w > 1 ? ':' + at(r + h - 1, c + w - 1) : ''); },
      setNote(t) { sh.notes[r + ',' + c] = t; return range; }, getNote: () => sh.notes[r + ',' + c] || '', clearNote() { delete sh.notes[r + ',' + c]; return range; },
      setDataValidation(v) { sh.rules[r + ',' + c] = v; return range; }, clearDataValidations() { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) delete sh.rules[(r + i) + ',' + (c + j)]; return range; }, insertCheckboxes() { sh.rules[r + ',' + c] = 'checkbox'; if (range.getValue() === '') range.setValue(false); return range; }
    };
    return range;
  }
  static typed(v, format) {
    if (v === null || v === undefined) return '';
    if (typeof v !== 'string') return v;
    if (v.length > 50000) throw new Error('Your input contains more than the maximum of 50000 characters in a single cell.');
    if (v[0] === "'") return v.slice(1);
    if (/^[=+]/.test(v)) return '#ERROR!';
    if (format === '@') return v;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + 'T00:00:00+05:30');
    if (v !== '' && isFinite(Number(v))) return Number(v);
    if (/^(true|false)$/i.test(v)) return /^true$/i.test(v);
    return v;
  }
  clone() { const s = new Sheet(this.name); Object.assign(s, { cells: this.cells.map(r => r && r.slice()), formats: this.formats.map(r => r && r.slice()), notes: { ...this.notes }, rules: { ...this.rules }, maxRows: this.maxRows, maxCols: this.maxCols }); return s; }
}

export function createGoogle({ environment = 'TEST', user = OWNER, openTables = null, firstNumbers = {} } = {}) {
  const g = { user, props: {}, cache: {}, files: {}, folders: {}, triggers: [], mails: [], toasts: [], logs: [], failAfterWrites: Infinity, writes: 0, clock: 0 };
  const makeFolder = (name, parent) => {
    const f = { id: newId('fld'), name, parent, trashed: false, sharing: 'PRIVATE', getId: () => f.id, getName: () => f.name, setName(n) { f.name = n; return f; }, isTrashed: () => f.trashed, setTrashed(v) { f.trashed = v; }, getUrl: () => 'https://drive.google.com/drive/folders/' + f.id,
      getSharingAccess: () => f.sharing, getEditors: () => [], getViewers: () => [], createFolder: n => makeFolder(n, f),
      getFoldersByName: n => iter(Object.values(g.folders).filter(x => x.parent === f && x.name === n && !x.trashed)),
      getFolders: () => iter(Object.values(g.folders).filter(x => x.parent === f && !x.trashed)),
      getFilesByName: n => iter(Object.values(g.files).filter(x => x.parent === f && x.name === n && !x.trashed)),
      getFiles: () => iter(Object.values(g.files).filter(x => x.parent === f && !x.trashed)),
      createFile: blob => makeFile(blob.name, f, { bytes: blob.bytes, type: blob.type }) };
    g.folders[f.id] = f; return f;
  };
  const makeFile = (name, parent, body) => {
    const f = { id: newId('file'), name, parent, trashed: false, made: new Date(Date.now() + g.clock), getDateCreated: () => f.made, sharing: 'PRIVATE', description: '', ...body, getSharingAccess: () => f.sharing, editors: [], getEditors: () => f.editors, getId: () => f.id, getName: () => f.name, setName(n) { f.name = n; }, isTrashed: () => f.trashed, setTrashed(v) { f.trashed = v; }, getUrl: () => 'https://drive.google.com/file/d/' + f.id,
      getParents: () => iter([f.parent]), moveTo(p) { f.parent = p; }, getMimeType: () => f.type, getSize: () => (f.bytes || []).length, setDescription(d) { f.description = d; }, getDescription: () => f.description,
      getBlob: () => ({ getName: () => f.name, getContentType: () => f.type, getBytes: () => f.bytes, getDataAsString: () => Buffer.from(f.bytes.map(x => x & 255)).toString('utf8') }),
      makeCopy: (n, p) => makeFile(n, p, f.sheets ? { sheets: f.sheets.map(s => s.clone()) } : { bytes: f.bytes, type: f.type }) };
    g.files[f.id] = f; return f;
  };
  const rootFolder = makeFolder('My Drive', null);
  const book = file => ({
    getId: () => file.id, setSpreadsheetTimeZone() {}, getSheets: () => file.sheets.slice(), getSheetByName: n => file.sheets.find(s => s.name === n) || null,
    insertSheet(n) { if (file.sheets.some(s => s.name === n)) throw new Error('A sheet with that name exists.'); const s = new Sheet(n); file.sheets.push(s); return s; },
    toast(text) { g.toasts.push(text); },
    deleteSheet(s) { file.sheets.splice(file.sheets.indexOf(s), 1); }
  });
  const rawSet = Sheet.prototype.getRange;
  // Lets a test stop the script in the middle, as Google does after 6 minutes.
  const guard = sh => new Proxy(sh, { get(t, k) {
    if (k !== 'getRange') { const v = t[k]; return typeof v !== 'function' ? v : (...a) => { g.onCall?.(t.name, k); return v.apply(t, a); }; }
    return (...a) => { const r = rawSet.apply(t, a), set = r.setValues, get = r.getValues; if (g.onCall) r.getValues = () => { g.onCall(t.name, 'getValues'); return get(); }; if (g.onRead) r.getValues = () => { g.onRead(t.name, (a[2] || 1) * (a[3] || 1)); return get(); }; r.setValues = v => { g.onCall?.(t.name, 'setValues'); if (++g.writes > g.failAfterWrites) throw new Error('Exceeded maximum execution time'); return set(v); }; return r; };
  } });
  const guarded = b => ({ ...b, getSheetByName: n => { const s = b.getSheetByName(n); return s ? guard(s) : null; }, insertSheet: n => guard(b.insertSheet(n)), deleteSheet: s => b.deleteSheet(b.getSheetByName(s.getName())) });

  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + g.clock); } static now() { return RealDate.now() + g.clock; } }
  const sandbox = {
    Date: FakeDate,
    console: { log: t => g.logs.push(String(t)), error: t => g.logs.push('ERROR ' + t) },
    Session: { getEffectiveUser: () => ({ getEmail: () => g.user }) },
    PropertiesService: { getScriptProperties: () => ({ getProperties: () => ({ ...g.props }), getProperty: k => g.props[k] ?? null, setProperty(k, v) { if (String(v).length > 9216) throw new Error('Property value too large'); g.props[k] = String(v); }, setProperties(all) { g.onCall?.('settings', 'setProperties'); Object.keys(all).forEach(k => this.setProperty(k, all[k])); }, deleteProperty(k) { delete g.props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: k => g.cache[k] ?? null, put(k, v) { g.cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock() { if (g.locked) return false; g.locked = true; return true; }, releaseLock() { g.locked = false; } }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(), sleep() {}, DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (_, t) => toSigned((typeof t === 'string' ? crypto.createHash('sha256').update(t, 'utf8') : crypto.createHash('sha256').update(Buffer.from(t.map(x => x & 255)))).digest()), computeHmacSha256Signature: (t, k) => toSigned(crypto.createHmac('sha256', k).update(t, 'utf8').digest()),
      formatDate(d, zone, f) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new RealDate(d.getTime())).map(x => [x.type, x.value])); return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute); },
      base64Decode: s => toSigned(Buffer.from(s, 'base64')), base64Encode: b => Buffer.from(b.map(x => x & 255)).toString('base64'), newBlob: (body, type, name) => ({ bytes: typeof body === 'string' ? toSigned(Buffer.from(body, 'utf8')) : body, type, name, setName(n) { this.name = n; return this; }, getAs(t) { return Object.assign({}, this, { type: t, bytes: toSigned(Buffer.from('%PDF-1.4 ')).concat(this.bytes) }); } })
    },
    DriveApp: { Access: { PRIVATE: 'PRIVATE', ANYONE: 'ANYONE', ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, createFolder: n => makeFolder(n, rootFolder),
      getFolderById(id) { if (!g.folders[id]) throw new Error('No item with the given ID could be found.'); return g.folders[id]; }, getFileById(id) { if (!g.files[id]) throw new Error('No item with the given ID could be found.'); return g.files[id]; },
      getStorageUsed: () => 1e9, getStorageLimit: () => 15e9 },
    SpreadsheetApp: { create: n => book(makeFile(n, rootFolder, { sheets: [new Sheet('Sheet1')] })), openById: id => { const f = g.files[id]; if (!f || !f.sheets) throw new Error('Document not found'); return guarded(book(f)); }, newDataValidation() { const v = { requireValueInList(l) { v.list = l; return v; }, setAllowInvalid(x) { v.allow = x; return v; }, build: () => ({ list: v.list, allow: v.allow }) }; return v; }, flush() { if (g.failFlush) { g.failFlush = false; throw new Error('Service Spreadsheets failed'); } } },
    ScriptApp: { AuthMode: { FULL: 'FULL' }, requireAllScopes: () => {}, getOAuthToken: () => 'token-of-the-script', getProjectTriggers: () => g.triggers.map(t => ({ getHandlerFunction: () => t.fn, getTriggerSourceId: () => t.source || null, of: t })), deleteTrigger: x => { g.triggers.splice(g.triggers.indexOf(x.of), 1); }, newTrigger: fn => { const t = { fn }; const b = { forSpreadsheet: id => { t.source = id; return b; }, onEdit: () => { t.on = 'EDIT'; return b; }, onChange: () => { t.on = 'CHANGE'; return b; }, timeBased: () => b, everyDays: () => b, atHour: h => { t.hour = h; return b; }, inTimezone: z => { t.zone = z; return b; }, create() { g.triggers.push(t); } }; return b; } },
    MailApp: { sendEmail: (to, subject, body) => g.mails.push({ to, subject, body }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ text, setMimeType() { return this; } }) }
  };
  g.context = vm.createContext(sandbox);
  buildGateway(environment, OWNER, LETTERHEAD, firstNumbers).forEach(p => vm.runInContext(p.text, g.context, { filename: p.name + '.gs' }));   // one after the other, as Google does
  if (openTables) vm.runInContext(`OPEN_TABLES.length = 0; OPEN_TABLES.push(...${JSON.stringify(openTables)});`, g.context);
  g.run = code => { vm.runInContext('PROPS_ = null; BOOKS_ = {}; SHEETS_ = {};', g.context); try { return vm.runInContext(code, g.context); } finally { g.locked = false; } };
  g.post = body => { try { return JSON.parse(vm.runInContext('doPost', g.context)({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text); } finally { g.locked = false; } };
  g.sheet = (db, table) => g.files[g.props['DB_' + db]].sheets.find(s => s.name === table);
  /* A person in the sheet. As in Google the edit is there at once, and the script hears of it afterwards. Only one cell comes with its old and its new value. later: gives the event back instead of telling the script. */
  g.typeCells = (db, table, row, col, values, { user = OWNER, later = false } = {}) => {
    const file = g.files[g.props['DB_' + db]], sh = file.sheets.find(s => s.name === table), range = sh.getRange(row, col, values.length, values[0].length), one = values.length === 1 && values[0].length === 1, was = one ? range.getValue() : '';
    range.setValues(values); const now = one ? range.getValue() : '', word = v => v === '' ? undefined : typeof v === 'boolean' ? String(v).toUpperCase() : String(v);
    const own = Object.assign(new Sheet(sh.name), { cells: sh.cells.map(l => l && l.slice()), maxRows: sh.maxRows, maxCols: sh.maxCols });      // Google keeps what the script writes through the event apart from the file that the script opens itself (seen on 30 Dec 2026), so here it is lost
    const e = { source: { getId: book(file).getId, toast: book(file).toast }, range: own.getRange(row, col, values.length, values[0].length), user: { getEmail: () => user }, ...(one ? { value: word(now), oldValue: word(was) } : {}) };
    return later ? e : g.hear(db, 'EDIT', e);
  };
  g.hear = (db, on, e) => { const t = g.triggers.filter(x => x.on === on && x.source === g.props['DB_' + db]); if (t.length > 1) throw new Error('Two triggers'); if (!t.length) return null; try { return vm.runInContext(t[0].fn, g.context)(e); } finally { g.locked = false; } };
  g.changed = (db, changeType, open) => g.hear(db, 'CHANGE', { source: (b => ({ ...b, getActiveSheet: () => b.getSheetByName(open) }))(book(g.files[g.props['DB_' + db]])), changeType, user: { getEmail: () => OWNER } });
  g.table = table => JSON.parse(g.run(`JSON.stringify(rows_(${JSON.stringify(table)}))`));
  /** Switches the service "Drive API" on. textOf: gives the text that Google reads from the bytes of a photo. how: 'no permission' when the script may not fetch the text.
   * As in real Google the service itself gives only the first 1,000 letters of an export, inside an error message, and the whole text comes from its address. */
  g.readingOn = (textOf, how = '') => { g.context.Drive = { Files: {
    create(meta, blob, o) { if (o.ocrLanguage !== 'en' || meta.mimeType !== 'application/vnd.google-apps.document') throw new Error('Wrong request'); const f = makeFile(meta.name, g.folders[meta.parents[0]], { text: textOf(Buffer.from(blob.bytes.map(x => x & 255))), type: meta.mimeType }); return { id: f.id }; },
    export(id) { throw new Error('Response Code: 200. Message: ' + String(g.files[id].text).slice(0, 1000)); },
    remove(id) { if (!g.files[id]) throw new Error('File not found'); delete g.files[id]; } } };
    g.context.UrlFetchApp = { fetch(url, o) {
      if (how === 'no permission') throw new Error('You do not have permission to call UrlFetchApp.fetch'); const m = url.match(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^/?]+)\/export\?mimeType=text%2Fplain$/), t = m && g.files[m[1]] ? g.files[m[1]].text : null, ok = t !== null && o.headers.Authorization === 'Bearer token-of-the-script';
      if (!ok && !o.muteHttpExceptions) throw new Error('Request failed: ' + t); return { getResponseCode: () => ok ? 200 : 403, getContentText: () => ok ? '\ufeff' + t : 'The text of the paper stands in this answer: ' + t }; } }; };
  /** A file that is already in the Drive of the owner account. */
  g.driveFile = (name, type, bytes = [1], sharing = 'PRIVATE') => Object.assign(makeFile(name, rootFolder, { bytes, type }), { sharing }).getUrl();
  g.setupCode = () => (g.logs.join('\n').match(/SETUP CODE: (\S+)/g) || []).pop()?.split(' ').pop();
  return g;
}

/** A finished TEST environment with four seats that can sign in. purchase: true opens the fifth seat too; without it Store works as before the Purchase Portal. */
export function readyGoogle(options) {
  const g = createGoogle(options);
  g.run('setupFreshEnvironment()');
  const pins = { admin: '482915', hr: '573826', gate: '264917', store: '918264', purchase: '604731' }, s = {};
  const first = g.post({ action: 'firstRun', setupCode: g.setupCode(), username: 'chief', pin: pins.admin, operator: 'Test Admin' });
  if (!first.ok) throw new Error(first.error);
  s.admin = first;
  for (const seat of ['hr', 'gate', 'store'].concat(options && options.purchase ? 'purchase' : [])) {
    const made = g.post({ action: 'saveSeat', token: first.session.token, seat, username: seat + '.desk', pin: '135790' });
    if (!made.ok) throw new Error(made.error);
    const one = g.post({ action: 'signIn', username: seat + '.desk', pin: '135790', operator: 'Test ' + seat });
    const two = g.post({ action: 'changePin', token: one.session.token, oldPin: '135790', newPin: pins[seat] });
    if (!two.ok) throw new Error(two.error);
    s[seat] = { ...one, ...two };
  }
  g.pins = pins; g.seats = s; if (options && options.sheets) { g.run('sheetsOn()'); g.run('dailyBackup()'); }
  g.as = (seat, action, body = {}) => g.post({ action, token: g.seats[seat].session.token, ...body });
  g.signIn = (seat, extra = {}) => { const r = g.post({ action: 'signIn', username: seat === 'admin' ? 'chief' : seat + '.desk', pin: pins[seat], operator: 'Test ' + seat, ...extra }); if (r.ok) g.seats[seat] = r; return r; };
  return g;
}
export const code = () => crypto.randomUUID();
