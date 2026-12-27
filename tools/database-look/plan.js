/* What the database look needs to know of every table: its colour, what it holds, and the width, side and status colours of each column.
 * It is made from the dictionary, so that a new field gets its place by itself. A new table needs a line in ABOUT, a new status word a place in WORDS. */
const PLAN = (function (D) {
  const colours = { admin: { dark: '#22313A', light: '#EFF2F4' }, hr: { dark: '#6D2F63', light: '#F9F1F7' }, gate: { dark: '#1A4C93', light: '#EEF3FB' }, store: { dark: '#00697A', light: '#EAF6F8' }, purchase: { dark: '#7A3F1D', light: '#F8EDE4' } };
  const log = { id: 'log', title: 'Log', seat: 'admin', by: 'By the server' };
  const BOOK = {
    admin: { title: 'BALSONS v2027 Admin DB', name: 'Admin database', about: 'Seats, settings, rates, documents and the audit log', secret: 'sign-in and audit records', parts: [{ id: 'admin', title: 'Admin', seat: 'admin', by: 'Admin Portal' }, log] },
    hr: { title: 'BALSONS v2027 HR DB', name: 'HR database', about: 'Workers, attendance, pay and contractors', secret: 'salary, bank and Aadhaar details', parts: [{ id: 'hr', title: 'HR', seat: 'hr', by: 'HR Portal' }, log] },
    gate: { title: 'BALSONS v2027 Gate DB', name: 'Main Gate database', about: 'Material, challans, visitors, vehicles and worker movements', secret: 'names and phone numbers of visitors', parts: [{ id: 'gate', title: 'Main Gate', seat: 'gate', by: 'Main Gate Portal' }, log] },
    store: { title: 'BALSONS v2027 Store DB', name: 'Store and Purchase database', about: 'Tools, loans, stock, vendors, orders, bills and payments', secret: 'vendor and payment records', parts: [{ id: 'store', title: 'Store', seat: 'store', by: 'Store Portal' }, { id: 'purchase', title: 'Purchase', seat: 'purchase', by: 'Purchase Portal' }, log] }
  };
  const ABOUT = {
    Seats: 'The five seats of the portals and their last sign-in', Sessions: 'Every sign-in and how it ended', Devices: 'Phones and computers that were used', Shifts: 'Who worked at which seat, from when to when', Audit_Log: 'Every important step, in order. No row may be moved', Counters: 'The next number of each series', Number_Blocks: 'Numbers kept for work without internet', Jobs: 'Daily backup and digest, and their last result',
    Settings: 'Settings of the portals', Rate_Table: 'PF, ESIC, tax and GST rates with their start dates', Vault_Documents: 'List of the files in the vaults', Sign_Offs: 'What was signed, by whom and when',
    Employees: 'Monthly, daily and contract workers', Compliance: 'Police, medical, safety and trade papers', Registrations: 'Workers who registered themselves', Attendance: 'Daily attendance and overtime', Leaves: 'Leave asked for and decided', Daily_Advances: 'Advances of daily workers', Pay_Runs: 'One line for each month and category of pay', Pay_Lines: 'Wage slip of each worker', Contractors: 'Contractor agencies and their licences', Work_Orders: 'Work orders of the contractors', Work_Order_Rates: 'Rates for each trade in a work order', Contract_Muster: 'Daily muster and man-days of contract workers', Contract_Bills: 'Bills of the contractors', Bill_Lines: 'Lines of the contractor bills', Contract_Advances: 'Advances to contractors and what is still open', Site_Transfers: 'Workers who moved to another site', Requisitions: 'Workers that are still needed',
    Material_Inward: 'Material that came in', Material_Outward: 'Material that went out', Challans: 'Challans and their return state', Challan_Items: 'Lines of the challans', Visitors: 'Visitor passes', Vehicles: 'Vehicles in and out', Worker_Movements: 'Workers in and out', Agency_Drafts: 'New agencies sent from the Gate to HR', Parties: 'Senders and receivers kept for challans',
    Tools: 'All items of the Store with stock and certificates', Loans: 'Tools given to workers', Loan_Returns: 'Tools that came back', Tool_Passes: 'Tools that leave the site', Gate_Acceptance: 'Goods from the Gate, taken in by the Store', Stock_Counts: 'Counts and differences', Quotes: 'Rates of the vendors', Rfqs: 'Requests for quotation', Purchase_Requirements: 'What the Store asks to be bought', Rentals: 'Items on hire', Kits: 'Sets of tools', HSE_Gaps: 'Safety items that are missing',
    Vendors: 'Vendors and their GST details', Buy_Items: 'Goods and services outside the Store list', Site_Requests: 'What the departments ask to be bought', Purchase_Orders: 'Purchase orders and their state', Purchase_Order_Lines: 'Lines of the purchase orders', Vendor_Bills: 'Bills of the vendors', Vendor_Payments: 'Payments to the vendors'
  };
  /* Colour of each status word. Red only for refused or blocked, amber for something to do. "Returned" is finished for tools and challans, and sent back for papers. */
  const WORDS = { ok: ['Active', 'Confirmed', 'Signed', 'Verified', 'Approved', 'Accepted', 'Received', 'Paid', 'Recovered', 'Completed', 'Added', 'Passed', 'Noted', 'Entered', 'Fit', 'OK'], todo: ['Draft', 'Pending', 'New', 'Open', 'Hold', 'Held', 'On hold', 'To complete', 'To check', 'Submitted', 'With Admin', 'At gate', 'Partially Returned', 'Part received', 'Part paid', 'Fit with restriction', 'Corrected'],
    bad: ['Rejected', 'Blocked', 'FAILED', 'Disabled'], info: ['Inside', 'Out', 'Sent', 'Sent to HR', 'Enquiry', 'Ordered', 'Checked', 'Applied'], off: ['Cancelled', 'Exited', 'Ended', 'Settled', 'Closed', 'Left', 'Not in use'] };
  const BACK_IS_TODO = ['Pay_Runs', 'Contract_Bills', 'Purchase_Orders'];
  const EXTRA = { Jobs: { result: ['OK', 'FAILED'] }, Seats: { status: ['Active', 'Disabled'] } };
  const tones = (table, words) => { const o = {}; for (const w of words) { const t = w === 'Returned' ? (BACK_IS_TODO.includes(table) ? 'todo' : 'ok') : Object.keys(WORDS).find(k => WORDS[k].includes(w)); if (!t) throw new Error(`No colour for ${table}: ${w}`); (o[t] = o[t] || []).push(w); } return o; };
  const TECH = ['recordId', 'version', 'rev', 'entryCode', 'createdAt', 'updatedAt', 'seat', 'operator'], HASH = ['pinHash', 'salt', 'sessionHash', 'previousHash', 'hash', 'cardCode', 'fileId'];
  const WIDE = { name: 210, description: 260, agency: 210, title: 220, spec: 240, address: 260, value: 220, action: 200, record: 170, email: 210, company: 190, host: 160, fileName: 220, gapItem: 230, summary: 260, series: 170, party: 200, vendorId: 120, detail: 340, changes: 300, data: 300 };
  const ALSO = { Rate_Table: { name: 390, source: 430, confirmedBy: 230 }, Settings: { name: 230, value: 300 }, Tools: { name: 290 }, Jobs: { detail: 520 }, Purchase_Order_Lines: { description: 290 }, Audit_Log: { action: 220, detail: 420 } };   // wider in this table
  const TYPE = { s: [130, 'left'], l: [240, 'left'], d: [108, 'center'], t: [190, 'left'], n: [100, 'right'], m: [115, 'right'], q: [105, 'right'], b: [105, 'center'], j: [200, 'left'] };
  const tables = {};
  for (const name of Object.keys(D.TABLES)) {
    const t = D.TABLES[name], isLog = /^(Change_History|Clashing_Edits)_/.test(name) || name === 'Audit_Log' || ['Sessions', 'Devices', 'Shifts', 'Counters', 'Number_Blocks', 'Jobs'].includes(name), part = isLog ? 'log' : t.owner || t.db;
    const about = ABOUT[name] || (name.startsWith('Change_History') ? 'Every change with the old and the new value' : name.startsWith('Clashing') ? 'Two edits of one record at the same time' : '');
    if (!about) throw new Error('Say what ' + name + ' holds.');
    tables[name] = { db: t.db, part, seat: isLog ? t.db : part, about, freeze: t.plain ? 0 : 1, cols: D.columns(name).map((c, i) => {
      const tech = !t.plain && TECH.includes(c.name) && !t.fields.some(x => x.name === c.name) || HASH.includes(c.name), key = c.name === t.key;
      const words = (EXTRA[name] || {})[c.name] || (c.name === 'status' && c.one) || (name.startsWith('Clashing') && c.name === 'status' ? ['Open', 'Settled'] : null) || (name === 'Compliance' && c.name === 'result' ? c.one : null);
      const longest = Math.max(...c.heading.split(/[\s]+/).map(w => w.length)), width = Math.max(tech ? 120 : key ? 170 : !['n', 'm', 'q', 'd', 'b'].includes(c.type) && ((ALSO[name] || {})[c.name] || WIDE[c.name]) || TYPE[c.type][0], longest * 9 + 18);
      return [c.heading, tech && TYPE[c.type][0] === 190 ? 180 : width, words ? 'center' : TYPE[c.type][1], tech ? 'tech' : key ? 'key' : c.type === 'q' ? 'tbd' : ''].concat(words ? [tones(name, words)] : []);
    }) };
  }
  for (const db of D.DATABASES) BOOK[db].parts.forEach(p => { if (!Object.values(tables).some(t => t.db === db && t.part === p.id)) throw new Error(db + ' ' + p.id); });
  return { company: 'BALSONS HEAVY LIFT & SHIFT PVT. LTD.', tagline: 'Service Providers For Projects and Maintenance ‘Under One Roof’', colours, books: BOOK, tables };
})(BALSONS_DICTIONARY);
