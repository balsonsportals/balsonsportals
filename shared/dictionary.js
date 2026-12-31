/* BALSONS v2027 field dictionary.
 * The one list of every table, field, status word, number series and shared field.
 * The pages, the gateway and the tests all read this file. Change a field here and nowhere else.
 *
 * Field types: s text, l long text, d date (YYYY-MM-DD), t date and time (ISO), n number, m money,
 *              q quantity (a number, or the word TBD), b yes/no, j list or details.
 * Field marks: secret  kept on the server, never sent to any page
 *              mask    identity or bank number, sent with only the last 4 characters
 *              private pay, bank, medical or home detail of a person; Admin sees it only through a logged view
 *              req     must be filled
 *              one     must be one of these words
 *              check   name of the rule in checks.js
 *              link    the key of a record in this table
 *              late    added after the databases were first made. Its column stands behind the standard ones, so that existing sheets only grow
 */
(function (root) {
  'use strict';

  /* Five seats and five databases, but not the same ones. Purchase has a seat and a vault of its own, and its records stand in the Store database.
   * Expense has a database and a vault of its own, and no seat: only Admin opens it (Document 09). */
  const DATABASES = ['admin', 'hr', 'gate', 'store', 'expense'], SEATS = ['admin', 'hr', 'gate', 'store', 'purchase'], DEPARTMENTS = SEATS.concat('expense');
  const LABEL = { admin: 'Admin', hr: 'HR', gate: 'Main Gate', store: 'Store', purchase: 'Purchase', expense: 'Expense' };

  // Every record also has these. recordId is the code made by the device when the entry was first saved.
  const STANDARD = [
    ['recordId', 's', 'Record Code'], ['version', 'n', 'Record Version'], ['rev', 'n', 'Change Number'], ['entryCode', 's', 'Last Entry Code'],
    ['createdAt', 't', 'Created At'], ['updatedAt', 't', 'Updated At'], ['seat', 's', 'Seat'], ['operator', 's', 'Operator']
  ];

  const f = (name, type, heading, extra) => Object.assign({ name: name, type: type, heading: heading }, extra || {});
  const status = (words, extra) => f('status', 's', 'Status', Object.assign({ one: words, start: words[0] }, extra || {}));
  const P = { private: true }, M = { mask: true, private: true }, REQ = { req: true };
  const and = (a, b) => Object.assign({}, a, b);
  /** A field that came after the first setup of the databases. */
  const late = (name, type, heading, extra) => f(name, type, heading, Object.assign({ late: true }, extra || {}));
  const SPEC_STATES = ['Complete', 'Partial - Verify', 'ACTION: Spec Needed'], CONDITIONS = ['Good', 'Needs repair', 'Damaged', 'Lost'];
  const NEED_REASONS = ['Zero stock', 'Partial stock', 'Low stock', 'Job need'];
  const UNITS = ['EA', 'NOS', 'SET', 'PAIR', 'BOX', 'PKT', 'ROLL', 'PCS', 'KG', 'TON', 'MTR', 'L', 'LTR', 'ML'];

  /* What Purchase buys besides the items of the Store: goods that are used up or stand outside the tool stock, and services. Such an item has a code of its own (BUY-0001) and never a stock. */
  const BUY_GOODS = ['Construction material', 'Safety and PPE', 'Electrical and lighting', 'Fuel and lubricants', 'Office and stationery', 'Camp and kitchen', 'Medical and first aid', 'Vehicles and machines', 'Other goods'],
    BUY_SERVICES = ['Transport and lifting', 'Labour and manpower', 'Internet and phone', 'Printing', 'Cleaning and camp services', 'Other services'], BUY_CATEGORIES = BUY_GOODS.concat(BUY_SERVICES),
    BUY_UNITS = UNITS.concat(['BAG', 'CUM', 'CFT', 'SQM', 'RFT', 'TRIP', 'HOUR', 'DAY', 'MONTH', 'JOB']), BUY_FOR = ['Site work', 'Admin', 'HR', 'Main Gate', 'Store', 'Camp', 'Other'];
  const ORDER_KINDS = ['Goods', 'Hire', 'Repair or testing', 'Service'], TAX_KINDS = ['CGST and SGST', 'IGST', 'No GST'], BILL_PAPERS = ['Tax invoice', 'Bill without GST', 'Quotation', 'Proforma invoice', 'Delivery challan', 'Estimate'];
  const ID_PROOFS = ['Driving licence', 'Voter ID', 'Aadhaar card', 'PAN card', 'Passport', 'Company ID', 'Other'];
  /* The locked list of the Expense Portal: 5 categories and 23 items. It changes only with the owner's written word and a new version. */
  const EXPENSE_LIST = {
      'Food & Welfare': ['Breakfast', 'Lunch', 'Dinner/Mess', 'Tea & Snacks', 'Drinking Water', 'Drinking Water Jars', 'Employee Welfare'],
      'Accommodation': ['Room Rent', 'Electricity Charges', 'Accommodation Maintenance'],
      'Transportation': ['Local Travel', 'Auto/Taxi', 'Bus/Train Tickets', 'Employee Transportation', 'Petrol/Diesel', 'Toll Charges', 'Vehicle Maintenance'],
      'Site Administration': ['Stationery', 'Mobile Recharge', 'Internet Charges', 'Police Verification', 'Documentation Charges'],
      'Miscellaneous': ['Local Market Purchases'] },
    EXPENSE_ITEMS = Object.keys(EXPENSE_LIST).reduce(function (l, c) { return l.concat(EXPENSE_LIST[c]); }, []),
    WALLET_KINDS = ['Cash box', 'Bank / UPI', 'Person'],
    MONEY_KINDS = ['Money received', 'Money given', 'Transfer', 'Money returned', 'Money sent back', 'Moved to HR', 'Opening balance'],
    LIMIT_KINDS = ['Bill needed from', 'Local market bill up to', 'Days to settle an advance', 'Low balance of the site fund', 'Low balance of a wallet', 'Price rise in percent', 'Cash to one person on one day', 'Budget for a month'];
  /* What stands on a Gate entry. */
  const GATE_CATEGORIES = ['Tools', 'Equipment', 'Returnable', 'Consumables'], GATE_CONDITIONS = ['OK', 'Damaged', 'Short Qty'], VEHICLE_TYPES = ['Truck', 'Trailer', 'Pickup / Tempo', 'Crane / Hydra', 'Car / SUV', 'Two-Wheeler'];

  /* db: which database. key: the number people read. series: how that number is made.
   * owner: the seat that writes these records and reads all of them, when it is not the seat of the database. then: the seat that writes them as soon as Admin has opened it; the seat of the database goes on reading them.
   * share: fields another department may read. onlyWith: that department gets a record only when one of these fields is filled. internal: never sent to a page by the normal sync.
   * days: a closed or cancelled record older than this stays on the server only. */
  const TABLES = {
    // ---------------------------------------------------------------- Admin database
    Seats: { db: 'admin', internal: true, plain: true, fields: [
      f('seat', 's', 'Seat'), f('username', 's', 'Username'), f('pinHash', 's', 'PIN Hash', { secret: true }), f('salt', 's', 'Salt', { secret: true }),
      f('status', 's', 'Status'), f('mustChange', 'b', 'Must Change PIN'), f('lastSignIn', 't', 'Last Sign-in'), f('lastOperator', 's', 'Last Operator'), f('updatedAt', 't', 'Updated At'), late('people', 'j', 'Persons On Duty')] },
    Sessions: { db: 'admin', internal: true, plain: true, fields: [
      f('sessionHash', 's', 'Session Hash', { secret: true }), f('seat', 's', 'Seat'), f('operator', 's', 'Operator'), f('deviceId', 's', 'Device'), f('startedAt', 't', 'Started At'), f('endedAt', 't', 'Ended At'), f('endReason', 's', 'End Reason')] },
    Devices: { db: 'admin', internal: true, plain: true, fields: [
      f('deviceId', 's', 'Device'), f('seat', 's', 'Seat'), f('failedTries', 'n', 'Failed Tries'), f('lockUntil', 't', 'Locked Until'), f('firstSeen', 't', 'First Seen'), f('lastSeen', 't', 'Last Seen')] },
    Shifts: { db: 'admin', internal: true, plain: true, fields: [
      f('seat', 's', 'Seat'), f('operator', 's', 'Operator'), f('startedAt', 't', 'Started At'), f('endedAt', 't', 'Ended At')] },
    Audit_Log: { db: 'admin', internal: true, plain: true, fields: [
      f('seq', 'n', 'Seq'), f('time', 't', 'Time'), f('seat', 's', 'Seat'), f('username', 's', 'Username'), f('operator', 's', 'Operator'), f('action', 's', 'Action'),
      f('record', 's', 'Record'), f('detail', 'l', 'Detail'), f('entryCode', 's', 'Entry Code'), f('previousHash', 's', 'Previous Hash'), f('hash', 's', 'Hash')] },
    Counters: { db: 'admin', internal: true, plain: true, fields: [f('series', 's', 'Number Series'), f('nextNumber', 'n', 'Next Number')] },
    Number_Blocks: { db: 'admin', internal: true, plain: true, fields: [
      f('series', 's', 'Number Series'), f('from', 'n', 'From'), f('to', 'n', 'To'), f('seat', 's', 'Seat'), f('deviceId', 's', 'Device'), f('reservedAt', 't', 'Reserved At'), f('returned', 'j', 'Not Used')] },
    Jobs: { db: 'admin', internal: true, plain: true, fields: [f('job', 's', 'Job'), f('lastRun', 't', 'Last Run'), f('result', 's', 'Result'), f('detail', 'l', 'Detail')] },
    Settings: { db: 'admin', key: 'name', fields: [f('name', 's', 'Setting', REQ), f('value', 's', 'Value')] },
    Rate_Table: { db: 'admin', key: 'rateId', series: 'RATE', share: { hr: '*' }, fields: [
      f('rateId', 's', 'Rate No'), f('name', 's', 'Rate Name', REQ), f('value', 'n', 'Value', REQ), f('startDate', 'd', 'Start Date', REQ), f('source', 'l', 'Source'), f('confirmedBy', 's', 'Confirmed By'),
      status(['Draft', 'Confirmed', 'Cancelled'])] },
    Vault_Documents: { db: 'admin', key: 'documentId', series: 'DOC', rowSeat: 'department', fields: [
      f('documentId', 's', 'Document No'), f('department', 's', 'Department', { one: DEPARTMENTS, req: true }), f('folder', 's', 'Folder'), f('title', 's', 'Title', REQ), f('category', 's', 'Category'),
      f('reference', 's', 'Reference'), f('fileId', 's', 'Drive File', { secret: true }), f('fileName', 's', 'File Name'), f('fileType', 's', 'File Type'), f('fileSize', 'n', 'File Size'), f('expiry', 'd', 'Expiry'), f('note', 'l', 'Note'),
      status(['Active', 'Cancelled']), late('fingerprint', 's', 'Fingerprint Of The File')] },
    Sign_Offs: { db: 'admin', key: 'signOffNo', series: 'SIGN', rowSeat: 'department', fields: [
      f('signOffNo', 's', 'Sign-off No'), f('department', 's', 'Department', { one: DEPARTMENTS, req: true }), f('documentType', 's', 'Document Type'), f('reference', 's', 'Reference', REQ), f('signer', 's', 'Signer', REQ), f('signerRole', 's', 'Signer Role'),
      f('summary', 'l', 'What Was Signed'), f('signedAt', 't', 'Signed At'), f('fileId', 's', 'Drive File', { secret: true }), status(['Signed', 'Cancelled'])] },

    // ---------------------------------------------------------------- HR database
    Employees: { db: 'hr', key: 'empId', series: 'EMP', share: { gate: ['empId', 'name', 'dept', 'status', 'contractorId', 'papersUntil'], store: ['empId', 'name', 'dept', 'status'] }, fields: [
      f('empId', 's', 'Employee ID'), f('category', 's', 'Category', { one: ['Monthly', 'Daily', 'Contract'], req: true }), f('name', 's', 'Name', REQ), f('trade', 's', 'Trade'), f('dept', 's', 'Department'), f('site', 's', 'Site'),
      status(['Active', 'Hold', 'Exited', 'Cancelled']), f('joinDate', 'd', 'Join Date'), f('exitDate', 'd', 'Exit Date'), f('phone', 's', 'Mobile', and(P, { check: 'mobile' })), f('blood', 's', 'Blood Group', P), f('emergency', 's', 'Emergency Contact', P),
      f('aadhaar', 's', 'Aadhaar', and(M, { check: 'aadhaar' })), f('pan', 's', 'PAN', and(M, { check: 'pan' })), f('uan', 's', 'UAN', and(P, { check: 'uan' })), f('esic', 's', 'ESIC No', and(P, { check: 'esic' })),
      f('bank', 's', 'Bank', P), f('account', 's', 'Bank Account', and(M, { check: 'account' })), f('ifsc', 's', 'IFSC', and(P, { check: 'ifsc' })),
      f('basic', 'm', 'Basic', P), f('da', 'm', 'DA', P), f('hra', 'm', 'HRA', P), f('conveyance', 'm', 'Conveyance', P), f('allowance', 'm', 'Allowance', P), f('tds', 'm', 'TDS', P),
      f('dailyRate', 'q', 'Daily Rate', P), f('bata', 'm', 'Food Allowance', P), f('otRate', 'q', 'Overtime Rate', P), f('contractorId', 's', 'Contractor', { link: 'Contractors' }), f('workOrderId', 's', 'Work Order', { link: 'Work_Orders' }),
      late('father', 's', 'Father or Guardian', P), late('dob', 'd', 'Date of Birth', and(P, { check: 'birth' })), late('gender', 's', 'Gender', P), late('address', 'l', 'Address', P), late('qualification', 's', 'Qualification', P),
      late('advance', 'm', 'Advance Instalment', P), late('otherCut', 'm', 'Canteen, Mess and Other', P), late('leaveYear', 'n', 'Leave Days Per Year'), late('cardReprint', 'b', 'Card To Reprint'), late('cardCode', 's', 'Card Check Code'), late('regId', 's', 'Registration No'), late('erasedAt', 't', 'Details Erased At'), late('papersUntil', 'd', 'Entry Papers Valid Until'),
      late('fixedPf', 'm', 'Fixed PF', P), late('fixedPt', 'm', 'Fixed Professional Tax', P), late('fixedEsic', 'm', 'Fixed ESIC', P), late('otFood', 'b', 'Overtime Paid As Food Allowance')] },
    Compliance: { db: 'hr', key: 'complianceId', series: 'CMP', fields: [
      f('complianceId', 's', 'Compliance No'), f('empId', 's', 'Employee ID', and(REQ, { link: 'Employees' })), f('type', 's', 'Type', { one: ['Police', 'Medical', 'Safety', 'Trade'], req: true }), status(['Pending', 'Verified', 'Rejected', 'Cancelled']),
      f('reference', 's', 'Reference'), f('issue', 'd', 'Issue Date'), f('expiry', 'd', 'Expiry Date'), f('remarks', 'l', 'Remarks', P), f('documentId', 's', 'File'), late('result', 's', 'Result', { one: ['Applied', 'Fit', 'Fit with restriction'] })] },
    Registrations: { db: 'hr', key: 'regId', series: 'REG', fields: [
      f('regId', 's', 'Registration No'), f('language', 's', 'Language'), f('personal', 'j', 'Personal Details', P), f('trade', 'j', 'Trade and Safety', P), f('identity', 'j', 'Identity and Bank Details', { secret: true }), f('files', 'j', 'Files', { secret: true }),
      f('consentVersion', 's', 'Consent Version'), status(['New', 'Approved', 'Rejected', 'Cancelled']),
      late('duplicate', 's', 'Already Known As'), late('reason', 'l', 'Reason'), late('decidedBy', 's', 'Decided By'), late('empId', 's', 'Employee ID'), late('erasedAt', 't', 'Details Erased At')] },
    Attendance: { db: 'hr', key: 'attendanceId', natural: ['date', 'empId'], days: 120, fields: [
      f('attendanceId', 's', 'Attendance Key'), f('date', 'd', 'Date', and(REQ, { check: 'notFuture' })), f('empId', 's', 'Employee ID', and(REQ, { link: 'Employees' })), f('mark', 's', 'Mark', { one: ['P', 'A', 'HD', 'WO', 'PH', 'L'] }), f('otHours', 'n', 'Overtime Hours', { check: 'overtime' }), f('site', 's', 'Site'), status(['Active', 'Cancelled'])] },
    Month_Totals: { db: 'hr', key: 'monthTotalId', natural: ['month', 'empId'], fields: [
      f('monthTotalId', 's', 'Month Total Key'), f('month', 's', 'Month', and(REQ, { check: 'month' })), f('empId', 's', 'Employee ID', and(REQ, { link: 'Employees' })), f('present', 'n', 'Days Present', { check: 'monthDays' }), f('weekOff', 'n', 'Weekly Offs', { check: 'monthDays' }), f('leave', 'n', 'Paid Leave', { check: 'monthDays' }), f('otHours', 'n', 'Overtime Hours', { check: 'monthHours' }), status(['Active', 'Cancelled']), late('monthDays', 'n', 'Total Month Days', { check: 'daysOfMonth' })] },
    Leaves: { db: 'hr', key: 'leaveId', series: 'LV', fields: [
      f('leaveId', 's', 'Leave No'), f('empId', 's', 'Employee ID', and(REQ, { link: 'Employees' })), f('leaveType', 's', 'Leave Type', REQ), f('from', 'd', 'From', REQ), f('to', 'd', 'To', REQ), f('days', 'n', 'Days'), f('reason', 'l', 'Reason', P), status(['Pending', 'Approved', 'Rejected', 'Cancelled']), f('decidedBy', 's', 'Decided By')] },
    Daily_Advances: { db: 'hr', key: 'dailyAdvanceId', natural: ['month', 'empId', 'day'], fields: [
      f('dailyAdvanceId', 's', 'Advance Key'), f('month', 's', 'Month', and(REQ, { check: 'month' })), f('empId', 's', 'Employee ID', REQ), f('day', 'n', 'Day', REQ), f('amount', 'm', 'Amount', P), status(['Active', 'Cancelled'])] },
    Pay_Runs: { db: 'hr', key: 'payRunId', natural: ['month', 'category'], fields: [
      f('payRunId', 's', 'Pay Run'), f('month', 's', 'Month', and(REQ, { check: 'month' })), f('category', 's', 'Category', { one: ['Monthly', 'Daily'], req: true }), status(['Draft', 'Submitted', 'Returned', 'Approved', 'Cancelled']),
      f('workers', 'n', 'Workers'), f('totalNet', 'm', 'Total Net'), f('comment', 'l', 'Comment'), f('approvedBy', 's', 'Approved By'), f('lockedAt', 't', 'Locked At'), late('pfCap', 'b', 'Provident Fund On Wage Limit Only'), late('held', 'n', 'Held Workers')] },
    Pay_Lines: { db: 'hr', key: 'slipNo', series: 'PAY', fields: [
      f('slipNo', 's', 'Slip No'), f('payRunId', 's', 'Pay Run', REQ), f('empId', 's', 'Employee ID', REQ), f('opening', 'm', 'Opening', and(P, { signed: true })), f('earnings', 'j', 'Earnings', P), f('deductions', 'j', 'Deductions', P), f('net', 'm', 'Net', and(P, { signed: true })), f('paid', 'm', 'Paid', P), f('closing', 'm', 'Closing', and(P, { signed: true })), status(['Active', 'Held', 'Cancelled']),
      late('other', 'm', 'Other Deduction', P), late('note', 'l', 'Why Held'), late('payments', 'j', 'Payments', P)] },
    Contractors: { db: 'hr', key: 'contractorId', series: 'CON', share: { gate: ['contractorId', 'agency', 'headcountLimit', 'status', 'licenceExpiry', 'insuranceExpiry'] }, fields: [
      f('contractorId', 's', 'Contractor No'), f('agency', 's', 'Agency', REQ), f('contact', 's', 'Contact Person'), f('phone', 's', 'Mobile', { check: 'mobile', private: true }), f('address', 'l', 'Address'), f('gstin', 's', 'GSTIN', { check: 'gstin' }), f('pan', 's', 'PAN', and(M, { check: 'pan' })),
      f('licenceNo', 's', 'Labour Licence No'), f('licenceExpiry', 'd', 'Licence Expiry'), f('pfCode', 's', 'PF Code'), f('esicCode', 's', 'ESIC Code'), f('insuranceExpiry', 'd', 'Insurance Expiry'), f('headcountLimit', 'n', 'Headcount Limit'), status(['Active', 'To complete', 'Hold', 'Ended', 'Cancelled']), late('agencyDraftId', 's', 'Agency Draft No')] },
    Work_Orders: { db: 'hr', key: 'workOrderId', series: 'WO', share: { gate: ['workOrderId', 'contractorId', 'number', 'start', 'end', 'status'] }, fields: [
      f('workOrderId', 's', 'Work Order ID'), f('contractorId', 's', 'Contractor', and(REQ, { link: 'Contractors' })), f('number', 's', 'Work Order No', REQ), f('scope', 'l', 'Scope'), f('site', 's', 'Site'), f('start', 'd', 'Start'), f('end', 'd', 'End'), f('value', 'm', 'Value'), f('taxTreatment', 's', 'Tax Treatment', { one: ['GST added to the bill', 'GST paid by us (reverse charge)', 'No GST'] }), status(['Active', 'Closed', 'Cancelled']), late('retentionPercent', 'n', 'Retention %', { check: 'percent' })] },
    Work_Order_Rates: { db: 'hr', key: 'rateLineId', series: 'WOR', fields: [
      f('rateLineId', 's', 'Rate Line No'), f('workOrderId', 's', 'Work Order ID', and(REQ, { link: 'Work_Orders' })), f('trade', 's', 'Trade', REQ), f('rate', 'm', 'Rate', REQ), f('otRate', 'm', 'Overtime Rate'), f('startDate', 'd', 'Start Date', REQ), status(['Active', 'Cancelled'])] },
    Contract_Muster: { db: 'hr', key: 'musterId', natural: ['date', 'empId'], days: 120, fields: [
      f('musterId', 's', 'Muster Key'), f('date', 'd', 'Date', and(REQ, { check: 'notFuture' })), f('empId', 's', 'Employee ID', and(REQ, { link: 'Employees' })), f('workOrderId', 's', 'Work Order ID', and(REQ, { link: 'Work_Orders' })), f('trade', 's', 'Trade'), f('mark', 's', 'Mark', { one: ['P', 'HD', 'A'] }), f('manDay', 'n', 'Man-day'), f('otHours', 'n', 'Overtime Hours', { check: 'overtime' }), f('period', 's', 'Period'), f('closed', 'b', 'Closed'), status(['Active', 'Cancelled'])] },
    Contract_Bills: { db: 'hr', key: 'billId', series: 'BILL', fields: [
      f('billId', 's', 'Bill No'), f('workOrderId', 's', 'Work Order ID', REQ), f('contractorId', 's', 'Contractor'), f('period', 's', 'Period', REQ), f('manDays', 'n', 'Man-days'), f('amount', 'm', 'Amount'), f('gst', 'm', 'GST'), f('tds', 'm', 'Tax Deducted'), f('retention', 'm', 'Retention'), f('recovery', 'm', 'Advance Recovery'), f('otherDeductions', 'm', 'Other Deductions'), f('net', 'm', 'Net', { signed: true }),
      status(['Draft', 'Checked', 'Approved', 'Part paid', 'Paid', 'Returned', 'Cancelled']), f('payments', 'j', 'Payments'),
      late('gstPercent', 'n', 'GST %', { check: 'percent' }), late('tdsPercent', 'n', 'Tax Deducted %', { check: 'percent' }), late('retentionPercent', 'n', 'Retention %', { check: 'percent' }), late('note', 'l', 'Note')] },
    Bill_Lines: { db: 'hr', key: 'billLineId', series: 'BLN', fields: [
      f('billLineId', 's', 'Bill Line No'), f('billId', 's', 'Bill No', REQ), f('trade', 's', 'Trade or Work'), f('manDays', 'n', 'Man-days'), f('rate', 'm', 'Rate'), f('otHours', 'n', 'Overtime Hours'), f('otRate', 'm', 'Overtime Rate'), f('amount', 'm', 'Amount'), status(['Active', 'Cancelled'])] },
    Contract_Advances: { db: 'hr', key: 'advanceId', series: 'ADV', fields: [
      f('advanceId', 's', 'Advance No'), f('contractorId', 's', 'Contractor', and(REQ, { link: 'Contractors' })), f('date', 'd', 'Date', REQ), f('amount', 'm', 'Amount', REQ), f('method', 's', 'Method'), f('reference', 's', 'Reference'), f('purpose', 'l', 'Purpose'), f('recoveryPlan', 's', 'Recovery Plan'), f('balance', 'm', 'Balance'), status(['Open', 'Recovered', 'Cancelled'])] },
    Site_Transfers: { db: 'hr', key: 'transferId', series: 'TRF', fields: [
      f('transferId', 's', 'Transfer No'), f('empId', 's', 'Employee ID', and(REQ, { link: 'Employees' })), f('from', 's', 'From Site'), f('to', 's', 'To Site', REQ), f('date', 'd', 'Date', REQ), f('reason', 'l', 'Reason'), status(['Active', 'Cancelled'])] },
    Requisitions: { db: 'hr', key: 'requisitionId', series: 'REQ', fields: [
      f('requisitionId', 's', 'Requisition No'), f('role', 's', 'Role', REQ), f('vacancies', 'n', 'Vacancies'), f('stage', 's', 'Stage'), status(['Open', 'Closed', 'Cancelled']), late('note', 'l', 'Note')] },

    // ---------------------------------------------------------------- Main Gate database
    Material_Inward: { db: 'gate', key: 'ref', series: 'IN', days: 90, share: { store: ['ref', 'date', 'itemCode', 'description', 'qty', 'unit', 'status', 'challan', 'orderId', 'orderLineId', 'noOrder'], purchase: ['ref', 'date', 'party', 'itemCode', 'description', 'qty', 'unit', 'status', 'orderId', 'orderLineId', 'noOrder'] }, onlyWith: { purchase: ['orderId', 'noOrder'] },
      fields: movement('party', 'From').concat([late('lineId', 's', 'Challan Line', { link: 'Challan_Items' }), late('orderId', 's', 'Purchase Order', { link: 'Purchase_Orders' }), late('orderLineId', 's', 'Order Line', { link: 'Purchase_Order_Lines' }), late('noOrder', 'b', 'Came Without An Order')]) },
    Material_Outward: { db: 'gate', key: 'ref', series: 'OUT', days: 90, share: { store: ['ref', 'date', 'itemCode', 'description', 'qty', 'unit', 'status', 'challan', 'passId'] }, fields: movement('party', 'To').concat([late('expectedBack', 'd', 'Expected Back'), late('passId', 's', 'Tool Pass')]) },
    Challans: { db: 'gate', key: 'ref', series: 'CHL', days: 90, share: { store: ['ref', 'status', 'passId'] }, onlyWith: { store: ['passId'] }, fields: [
      f('ref', 's', 'Challan No'), f('date', 'd', 'Date', REQ), f('vehicle', 's', 'Vehicle', { check: 'vehicle' }), f('expectedBack', 'd', 'Expected Back'), f('sender', 'j', 'Sender'), f('receiver', 'j', 'Receiver'), f('type', 's', 'Type', { one: ['Returnable', 'Non-Returnable'] }), f('passId', 's', 'Tool Pass'), f('note', 'l', 'Note'), status(['Open', 'Partially Returned', 'Returned', 'Closed', 'Cancelled']), late('outwardRef', 's', 'Made From Outward Entry', { link: 'Material_Outward' })] },
    Challan_Items: { db: 'gate', key: 'lineId', series: 'CHI', days: 90, fields: [
      f('lineId', 's', 'Line No'), f('ref', 's', 'Challan No', and(REQ, { link: 'Challans' })), f('line', 'n', 'Line'), f('itemCode', 's', 'Item Code'), f('description', 's', 'Description', REQ), f('hsn', 's', 'HSN'), f('qty', 'n', 'Quantity', and(REQ, { check: 'moreThan0' })), f('unit', 's', 'Unit', { one: UNITS }), f('receivedBack', 'n', 'Received Back'), status(['Active', 'Cancelled'])] },
    Visitors: { db: 'gate', key: 'passNo', series: 'VIS', days: 30, guardMay: ['timeOut', 'status'], fields: [
      f('passNo', 's', 'Pass No'), f('name', 's', 'Name', REQ), f('company', 's', 'Company'), f('phone', 's', 'Mobile', { check: 'mobile' }), f('host', 's', 'Host', REQ), f('purpose', 's', 'Purpose'), f('vehicle', 's', 'Vehicle', { check: 'vehicle' }), f('timeIn', 't', 'In', REQ), f('timeOut', 't', 'Out'), status(['Inside', 'Left', 'Cancelled']),
      late('idType', 's', 'ID Proof Shown', { one: ID_PROOFS }), late('idLast', 's', 'Last 4 Of The ID', { check: 'last4' }), late('photo', 's', 'Photo File')] },
    Vehicles: { db: 'gate', key: 'vehicleEntryId', series: 'VEH', days: 30, guardMay: ['timeOut', 'status'], fields: [
      f('vehicleEntryId', 's', 'Vehicle Entry No'), f('vehicle', 's', 'Vehicle', and(REQ, { check: 'vehicle' })), f('vehicleType', 's', 'Vehicle Type'), f('driver', 's', 'Driver'), f('phone', 's', 'Driver Mobile', { check: 'mobile' }), f('purpose', 's', 'Purpose'), f('timeIn', 't', 'In', REQ), f('timeOut', 't', 'Out'), status(['Inside', 'Left', 'Cancelled']), late('licence', 's', 'Driving Licence No')] },
    Worker_Movements: { db: 'gate', key: 'movementId', series: 'MOV', days: 30, guardMay: ['timeOut', 'status'], share: { hr: ['movementId', 'empId', 'timeIn', 'timeOut', 'status'] }, fields: [
      f('movementId', 's', 'Movement No'), f('empId', 's', 'Employee ID', REQ), f('timeIn', 't', 'In', REQ), f('timeOut', 't', 'Out'), f('warning', 's', 'Warning Shown'), status(['Inside', 'Left', 'Cancelled']), late('note', 's', 'Why Let In')] },
    Agency_Drafts: { db: 'gate', key: 'agencyDraftId', series: 'AGD', share: { hr: '*' }, fields: [
      f('agencyDraftId', 's', 'Agency Draft No'), f('agency', 's', 'Agency', REQ), f('contact', 's', 'Contact Person'), f('workOrder', 's', 'Work Order No'), status(['Sent to HR', 'Completed', 'Cancelled']),
      late('phone', 's', 'Mobile', { check: 'mobile' }), late('scope', 'l', 'Scope'), late('headcountLimit', 'n', 'Headcount Limit'), late('validUntil', 'd', 'Valid Until')] },
    /* Senders and receivers of challans that are kept for the next time. */
    Parties: { db: 'gate', key: 'partyId', series: 'PTY', fields: [
      f('partyId', 's', 'Party No'), f('name', 's', 'Name', REQ), f('address', 'l', 'Address'), f('gstin', 's', 'GSTIN', { check: 'gstin' }), status(['Active', 'Cancelled'])] },

    // ---------------------------------------------------------------- Store database
    Tools: { db: 'store', key: 'itemId', series: 'ITEM', share: { gate: ['itemId', 'name', 'category', 'uom', 'qty', 'status'], purchase: '*' }, fields: [
      f('itemId', 's', 'Item Code'), f('category', 's', 'Category', REQ), f('name', 's', 'Name', REQ), f('spec', 's', 'Specification'), f('uom', 's', 'Unit', { one: UNITS, req: true }), f('qty', 'q', 'Quantity', { start: 'TBD' }), f('qtyConfirmedBy', 's', 'Quantity Confirmed By'), f('qtyConfirmedAt', 't', 'Quantity Confirmed At'),
      f('bin', 's', 'Bin'), f('minPar', 'n', 'Reorder Level'), f('hsn', 's', 'HSN'), f('unitPrice', 'm', 'Unit Price'), f('buyOrRent', 's', 'Buy or Rent', { one: ['Buy', 'Rent'] }), f('certRequired', 'b', 'Certificate Needed'), f('certNo', 's', 'Certificate No'), f('agency', 's', 'Testing Agency'), f('certDueDate', 'd', 'Certificate Due'), f('documentId', 's', 'File'), f('notes', 'l', 'Notes'), status(['Active', 'Not in use', 'Cancelled']),
      late('specStatus', 's', 'Specification Status', { one: SPEC_STATES }), late('searchWords', 's', 'Picture Search Words'), late('certLink', 's', 'Certificate Link', { check: 'webLink' }), late('gapId', 's', 'Safety Item No', { link: 'HSE_Gaps' }), late('needQty', 'q', 'Quantity Needed')] },
    Loans: { db: 'store', key: 'loanId', series: 'LN', share: { gate: ['loanId', 'itemId', 'qty', 'empId', 'site', 'due', 'status', 'back'] }, fields: [
      f('loanId', 's', 'Loan No'), f('itemId', 's', 'Item Code', and(REQ, { link: 'Tools' })), f('qty', 'n', 'Quantity', and(REQ, { check: 'moreThan0' })), f('empId', 's', 'Employee ID', and(REQ, { link: 'Employees' })), f('site', 's', 'Site'), f('zone', 's', 'Zone'), f('issued', 't', 'Issued At'), f('due', 'd', 'Due Date'), f('returned', 't', 'Returned At'), f('condition', 's', 'Condition'), f('signature', 's', 'Signature File'), status(['Open', 'Returned', 'Cancelled']), late('back', 'n', 'Quantity Returned')] },
    Loan_Returns: { db: 'store', key: 'returnId', series: 'RTN', fields: [
      f('returnId', 's', 'Return No'), f('loanId', 's', 'Loan No', and(REQ, { link: 'Loans' })), f('qty', 'n', 'Quantity', and(REQ, { check: 'moreThan0' })), f('condition', 's', 'Condition', { one: CONDITIONS, req: true }), f('stocked', 'b', 'Back In Stock'), f('note', 'l', 'Note'), f('at', 't', 'Returned At'), status(['Active', 'Cancelled'])] },
    Tool_Passes: { db: 'store', key: 'passId', series: 'PASS', share: { gate: ['passId', 'itemId', 'qty', 'issuedTo', 'status', 'challanNo', 'returned', 'due', 'purpose'] }, fields: [
      f('passId', 's', 'Pass No'), f('itemId', 's', 'Item Code', REQ), f('qty', 'n', 'Quantity', and(REQ, { check: 'moreThan0' })), f('issuedTo', 's', 'Issued To', REQ), status(['At gate', 'Out', 'Returned', 'Accepted', 'Cancelled']), f('challanNo', 's', 'Challan No'), f('returned', 't', 'Returned At'), f('accepted', 't', 'Accepted At'),
      late('due', 'd', 'Expected Back'), late('purpose', 'l', 'Purpose'), late('acceptedQty', 'n', 'Quantity Accepted'), late('condition', 's', 'Condition', { one: CONDITIONS }), late('note', 'l', 'Note')] },
    Gate_Acceptance: { db: 'store', key: 'acceptanceId', series: 'ACC', days: 90, share: { gate: ['gateRef', 'status'], purchase: '*' }, fields: [
      f('acceptanceId', 's', 'Acceptance No'), f('gateRef', 's', 'Gate Reference', REQ), f('itemId', 's', 'Item Code', { link: 'Tools', or: 'Buy_Items' }), f('qty', 'n', 'Quantity'), status(['Accepted', 'Corrected', 'Rejected', 'Cancelled']), f('reason', 'l', 'Reason'), late('requirementId', 's', 'Purchase Requirement'), late('orderLineId', 's', 'Order Line', { link: 'Purchase_Order_Lines' })] },
    Stock_Counts: { db: 'store', key: 'countId', series: 'CNT', fields: [
      f('countId', 's', 'Count No'), f('itemId', 's', 'Item Code', REQ), f('counted', 'n', 'Counted'), f('difference', 'n', 'Difference', { signed: true }), f('reason', 'l', 'Reason'), status(['Draft', 'Approved', 'Cancelled']), late('expected', 'q', 'In The List'), late('sheet', 's', 'Count Sheet'), late('first', 'b', 'First Count')] },
    Quotes: { db: 'store', then: 'purchase', share: { purchase: '*' }, key: 'quoteId', series: 'QTN', fields: [
      f('quoteId', 's', 'Quote No'), f('itemId', 's', 'Item Code', REQ), f('qty', 'n', 'Quantity'), f('vendorRates', 'j', 'Vendor Rates'), f('gst', 'n', 'GST %', { check: 'percent', start: 18 }), status(['Open', 'Ordered', 'Cancelled'])] },
    Rfqs: { db: 'store', then: 'purchase', share: { purchase: '*' }, key: 'rfqId', series: 'RFQ', fields: [
      f('rfqId', 's', 'RFQ No'), f('date', 'd', 'Date', REQ), f('vendor', 's', 'Vendor'), f('lines', 'j', 'Items', REQ), f('note', 'l', 'Note'), status(['Sent', 'Cancelled']), late('vendorId', 's', 'Vendor No', { link: 'Vendors' })] },
    /* What the store asks to be bought. Store writes the quantity. The server alone moves the status: a request to vendors, an order that was sent (before the Purchase seat is open: a quote marked as ordered), and goods that Store accepts. */
    Purchase_Requirements: { db: 'store', share: { purchase: '*' }, key: 'requirementId', series: 'PRQ', fields: [
      f('requirementId', 's', 'Requirement No'), f('date', 'd', 'Date', and(REQ, { check: 'notFuture' })), f('itemId', 's', 'Item Code', and(REQ, { link: 'Tools' })), f('qty', 'n', 'Quantity To Buy', and(REQ, { check: 'moreThan0' })), f('uom', 's', 'Unit'), f('needed', 'q', 'Needed At That Time'), f('inStock', 'q', 'Owned At That Time'),
      f('reason', 's', 'Reason', { one: NEED_REASONS, req: true }), f('neededBy', 'd', 'Needed By'), f('note', 'l', 'Note'), status(['Open', 'Enquiry', 'Ordered', 'Part received', 'Received', 'Cancelled']), f('rfqId', 's', 'RFQ No'), f('quoteId', 's', 'Quote No'), f('received', 'n', 'Quantity Received'), f('receivedAt', 't', 'Received At'), late('orderId', 's', 'Purchase Order')] },
    // ---------------------------------------------------------------- Purchase. The records stand in the Store database, so that nothing is kept twice. The seat purchase writes them.
    Vendors: { db: 'store', owner: 'purchase', key: 'vendorId', series: 'VEN', share: { store: ['vendorId', 'name', 'status'], gate: ['vendorId', 'name', 'status'] }, fields: [
      f('vendorId', 's', 'Vendor No'), f('name', 's', 'Name', REQ), f('contact', 's', 'Contact Person'), f('phone', 's', 'Mobile', { check: 'mobile' }), f('email', 's', 'E-mail', { check: 'email' }), f('address', 'l', 'Address'), f('gstin', 's', 'GSTIN', { check: 'gstin' }),
      f('size', 's', 'Size Of The Enterprise', { one: ['Micro', 'Small', 'Other'] }), f('udyam', 's', 'Udyam No', { check: 'udyam' }), f('agreement', 'b', 'Written Payment Agreement'), f('payDays', 'n', 'Payment Days', { check: 'days' }), f('goods', 'l', 'Supplies'), f('note', 'l', 'Note'), status(['Active', 'Blocked', 'Cancelled'])] },
    /* Goods and services that are not in the Store list. They never get a stock. The category says whether it is goods or a service. */
    Buy_Items: { db: 'store', owner: 'purchase', key: 'itemId', series: 'BUY', share: { store: '*' }, fields: [
      f('itemId', 's', 'Item Code'), f('category', 's', 'Category', { one: BUY_CATEGORIES, req: true }), f('name', 's', 'Name', REQ), f('spec', 's', 'Specification'), f('uom', 's', 'Unit', { one: BUY_UNITS, req: true }), f('hsn', 's', 'HSN'), f('note', 'l', 'Note'), status(['Active', 'Not in use', 'Cancelled'])] },
    /* What a department needs of them. The number stands in the same field as that of a requirement of Store, because an order treats both alike. The server moves the status, as with Purchase_Requirements. */
    Site_Requests: { db: 'store', owner: 'purchase', key: 'requirementId', series: 'SRQ', share: { store: '*' }, fields: [
      f('requirementId', 's', 'Request No'), f('date', 'd', 'Date', and(REQ, { check: 'notFuture' })), f('itemId', 's', 'Item Code', and(REQ, { link: 'Buy_Items' })), f('qty', 'n', 'Quantity To Buy', and(REQ, { check: 'moreThan0' })), f('uom', 's', 'Unit'), f('department', 's', 'Needed For', { one: BUY_FOR, req: true }), f('person', 's', 'Asked By'),
      f('neededBy', 'd', 'Needed By'), f('note', 'l', 'Note'), status(['Open', 'Enquiry', 'Ordered', 'Part received', 'Received', 'Cancelled']), f('rfqId', 's', 'RFQ No'), f('quoteId', 's', 'Quote No'), f('received', 'n', 'Quantity Received'), f('receivedAt', 't', 'Received At'), f('orderId', 's', 'Purchase Order')] },
    /* The server fills everything from Revision on. after: { billNo, billDate }, only on an order that was made from the bill of goods that were bought before. */
    Purchase_Orders: { db: 'store', owner: 'purchase', key: 'orderId', series: 'PO', onlyWith: { gate: ['sentAt'] },
      share: { store: ['orderId', 'date', 'kind', 'vendorId', 'requiredBy', 'place', 'hireUnit', 'revision', 'approvedBy', 'approvedAt', 'sentAt', 'endReason', 'status', 'after'], gate: ['orderId', 'date', 'kind', 'vendorId', 'requiredBy', 'sentAt', 'status'] }, fields: [
      f('orderId', 's', 'Order No'), f('date', 'd', 'Date', and(REQ, { check: 'notFuture' })), f('kind', 's', 'Kind', { one: ORDER_KINDS, start: ORDER_KINDS[0], req: true }), f('vendorId', 's', 'Vendor', and(REQ, { link: 'Vendors' })), f('requiredBy', 'd', 'Delivery Date'), f('place', 'l', 'Place Of Delivery'),
      f('hireUnit', 's', 'Hire Rate For One', { one: ['Day', 'Week', 'Month'] }), f('taxKind', 's', 'GST Kind', { one: TAX_KINDS }), f('taxReason', 'l', 'Why This GST Kind'), f('charges', 'j', 'Other Charges'), f('paymentDays', 'n', 'Payment Days', { check: 'days' }), f('terms', 'l', 'Terms'),
      f('quoteReason', 'l', 'Why Fewer Than 3 Quotes'), f('vendorReason', 'l', 'Why Not The Lowest Vendor'), f('note', 'l', 'Note For Admin'),
      f('revision', 'n', 'Revision', { start: 0 }), f('value', 'm', 'Value'), f('tax', 'm', 'GST'), f('total', 'm', 'Total'), f('aboveLowest', 'm', 'Above The Lowest'), f('vendorCopy', 'j', 'Vendor Details On The Order'), f('comment', 'l', 'Comment Of Admin'), f('approvedBy', 's', 'Approved By'), f('approvedAt', 't', 'Approved At'),
      f('sentAt', 't', 'Sent At'), f('sentHow', 's', 'Sent By'), f('sentCopies', 'j', 'Orders As Sent'), f('endReason', 'l', 'Why Closed Or Cancelled'), status(['Draft', 'With Admin', 'Returned', 'Approved', 'Sent', 'Part received', 'Received', 'Closed', 'Cancelled']),
      late('after', 'j', 'Made After Purchase')] },
    Purchase_Order_Lines: { db: 'store', owner: 'purchase', key: 'lineId', series: 'POL', onlyWith: { gate: ['released'] },
      share: { store: ['lineId', 'orderId', 'line', 'itemId', 'description', 'requirementId', 'qty', 'unit', 'times', 'accepted', 'acceptedAt', 'doneBy', 'status'], gate: ['lineId', 'orderId', 'line', 'itemId', 'description', 'qty', 'unit', 'accepted', 'status'] }, fields: [
      f('lineId', 's', 'Order Line No'), f('orderId', 's', 'Order No', and(REQ, { link: 'Purchase_Orders' })), f('line', 'n', 'Line'), f('itemId', 's', 'Item Code', { link: 'Tools', or: 'Buy_Items' }), f('description', 's', 'Description', REQ), f('requirementId', 's', 'Requirement No', { link: 'Purchase_Requirements', or: 'Site_Requests' }), f('hsn', 's', 'HSN'),
      f('qty', 'n', 'Quantity', and(REQ, { check: 'moreThan0' })), f('unit', 's', 'Unit', { one: BUY_UNITS, req: true }), f('times', 'n', 'Hire Periods', { check: 'moreThan0' }), f('rate', 'm', 'Rate'), f('gst', 'n', 'GST %', { check: 'percent', start: 18 }),
      f('offers', 'j', 'Quotes Seen'), f('accepted', 'n', 'Quantity Accepted', { start: 0 }), f('acceptedAt', 't', 'Last Accepted At'), f('released', 'b', 'Sent To The Vendor'), f('doneBy', 's', 'Work Confirmed By'), status(['Active', 'Cancelled'])] },
    /* lines: [[order line, or charge-0 for the first other charge, quantity, rate, GST %]]. passedLines: [[the same, quantity, rate, amount, GST]] as the server allowed them. */
    Vendor_Bills: { db: 'store', owner: 'purchase', key: 'billId', series: 'VB', fields: [
      f('billId', 's', 'Bill Entry No'), f('orderId', 's', 'Order No', and(REQ, { link: 'Purchase_Orders' })), f('vendorId', 's', 'Vendor', { link: 'Vendors' }), f('billNo', 's', 'Bill No Of The Vendor', REQ), f('billDate', 'd', 'Bill Date', and(REQ, { check: 'notFuture' })), f('lines', 'j', 'Billed Lines', REQ), f('file', 's', 'Bill File'), f('note', 'l', 'Note'),
      f('amount', 'm', 'Billed Value'), f('tax', 'm', 'Billed GST'), f('total', 'm', 'Billed Total'), f('passedLines', 'j', 'Passed Lines'), f('passed', 'm', 'Amount Passed'), f('advance', 'm', 'Advance Taken Off'), f('paid', 'm', 'Paid'), f('dueDate', 'd', 'Due Date'), f('reason', 'l', 'Why On Hold'), f('passedBy', 's', 'Passed By'), f('passedAt', 't', 'Passed At'),
      status(['To check', 'On hold', 'Passed', 'Part paid', 'Paid', 'Cancelled']), late('round', 'm', 'Round Off', { signed: true }), late('paper', 's', 'Kind Of Paper', { one: BILL_PAPERS }), late('paidBefore', 'b', 'Paid, Details To Add'), late('facts', 'j', 'Read From The Paper'), late('review', 'j', 'Decisions About Findings')] },
    Vendor_Payments: { db: 'store', owner: 'purchase', key: 'paymentId', series: 'VP', fields: [
      f('paymentId', 's', 'Payment No'), f('kind', 's', 'Kind', { one: ['Bill', 'Advance'], req: true }), f('orderId', 's', 'Order No', { link: 'Purchase_Orders' }), f('billId', 's', 'Bill Entry No', { link: 'Vendor_Bills' }), f('vendorId', 's', 'Vendor', { link: 'Vendors' }), f('date', 'd', 'Date', and(REQ, { check: 'notFuture' })), f('amount', 'm', 'Amount Paid', REQ),
      f('tds', 'm', 'Tax Deducted'), f('method', 's', 'Method', { one: ['NEFT', 'RTGS', 'IMPS', 'UPI', 'QR', 'Cheque', 'Cash', 'Other'], req: true }), f('reference', 's', 'Bank Reference'), f('note', 'l', 'Note'), status(['Noted', 'Cancelled'])] },
    /* What the reading of bills has learned from corrections. A rule fills a form, and only after Admin has approved it. */
    Learned_Rules: { db: 'store', owner: 'purchase', key: 'ruleId', series: 'LRN', fields: [
      f('ruleId', 's', 'Rule No'), f('kind', 's', 'Kind', { one: ['Item', 'Vendor', 'Bill'], req: true }), f('vendorId', 's', 'Vendor', and(REQ, { link: 'Vendors' })), f('words', 'l', 'Words On The Bill'), f('itemId', 's', 'Item Code', { link: 'Tools', or: 'Buy_Items' }), f('name', 's', 'Right Name'), f('unit', 's', 'Unit', { one: BUY_UNITS }), f('hsn', 's', 'HSN'),
      f('taxKind', 's', 'GST Kind', { one: TAX_KINDS }), f('paper', 's', 'Kind Of Paper', { one: BILL_PAPERS }), f('source', 's', 'Learned From Bill'), f('comment', 'l', 'Comment Of Admin'), f('approvedBy', 's', 'Approved By'), f('approvedAt', 't', 'Approved At'), status(['Proposed', 'Approved', 'Off', 'Cancelled'])] },
    // ---------------------------------------------------------------- Store again
    Rentals: { db: 'store', key: 'rentalId', series: 'RNT', fields: [
      f('rentalId', 's', 'Rental No'), f('itemId', 's', 'Item Code', REQ), f('hireRate', 'm', 'Hire Rate'), f('hireStart', 'd', 'Hire Start'), f('hireEnd', 'd', 'Hire End'), status(['Active', 'Ended', 'Cancelled']), late('qty', 'n', 'Quantity On Hire', { check: 'moreThan0' })] },
    Kits: { db: 'store', key: 'kitId', series: 'KIT', fields: [f('kitId', 's', 'Kit No'), f('name', 's', 'Kit Name', REQ), f('kitItems', 'j', 'Kit Items'), status(['Active', 'Cancelled'])] },
    HSE_Gaps: { db: 'store', key: 'gapId', series: 'GAP', fields: [
      f('gapId', 's', 'Safety Item No'), f('gapItem', 's', 'Item', REQ), f('qty', 'n', 'Quantity'), f('promoted', 's', 'Added As'), status(['Open', 'Added', 'Cancelled']),
      late('area', 's', 'Area'), late('spec', 's', 'Specification'), late('uom', 's', 'Unit', { one: UNITS }), late('trigger', 's', 'Why Needed'), late('priority', 's', 'Priority')] },
    // ---------------------------------------------------------------- Expense. No seat owns these tables, so no seat but Admin can read or write them.
    /* The site fund and the people who hold money. The first two records, the cash box and the bank, are made by the script. The balance is worked out and stands in no field. */
    Wallets: { db: 'expense', key: 'walletId', series: 'WLT', fields: [
      f('walletId', 's', 'Wallet No'), f('name', 's', 'Name', REQ), f('kind', 's', 'Kind', { one: WALLET_KINDS, start: 'Person', req: true }), f('empId', 's', 'Employee ID', { link: 'Employees' }), f('role', 's', 'Role'), f('phone', 's', 'Mobile', { check: 'mobile' }), f('lowLimit', 'm', 'Low Balance'), f('note', 'l', 'Note'), status(['Active', 'Closed', 'Cancelled'])] },
    /* Every movement that is not an expense. from and to are wallets. An empty from is the company or the old register, an empty to is the company or HR. The words of the kind say which. */
    Money_Moves: { db: 'expense', key: 'moveId', series: 'MNY', fields: [
      f('moveId', 's', 'Entry No'), f('date', 'd', 'Date', and(REQ, { check: 'notFuture' })), f('kind', 's', 'Kind', { one: MONEY_KINDS, req: true }), f('from', 's', 'From', { link: 'Wallets' }), f('to', 's', 'To', { link: 'Wallets' }), f('amount', 'm', 'Amount', and(REQ, { signed: true })), status(['Noted', 'Cancelled']), f('reversalOf', 's', 'Reversal Of', { link: 'Money_Moves' }), f('reversedBy', 's', 'Reversed By', { link: 'Money_Moves' }),
      f('purpose', 'l', 'Purpose'), f('dueDate', 'd', 'To Settle By'), f('reference', 's', 'Reference'), f('lateReason', 'l', 'Why Entered Late'), f('note', 'l', 'Note')] },
    /* One for each amount that comes into the hands of a person. What is settled and what is open is worked out. */
    Advances: { db: 'expense', key: 'advanceId', series: 'SAD', fields: [
      f('advanceId', 's', 'Advance No'), f('moveId', 's', 'Entry No', and(REQ, { link: 'Money_Moves' })), f('walletId', 's', 'Wallet', and(REQ, { link: 'Wallets' })), f('date', 'd', 'Given On', REQ), f('amount', 'm', 'Amount', REQ), f('purpose', 'l', 'Purpose'), f('dueDate', 'd', 'To Settle By'), f('note', 'l', 'Note'), status(['Noted', 'Cancelled'])] },
    /* total: what was spent. own: the part that the person of the wallet paid from the own pocket. The rest came out of the wallet.
     * lines: [{ item, qty, unit, rate, amount, persons, vehicle, litres, room, month, meterFrom, meterTo, from, to, empId, note }]. answers: { question: { how, why, by, at, of } }. before: an old total from the time before the portal. */
    Expenses: { db: 'expense', key: 'expenseId', series: 'EXP', fields: [
      f('expenseId', 's', 'Expense No'), f('date', 'd', 'Date', and(REQ, { check: 'notFuture' })), f('walletId', 's', 'Paid From', { link: 'Wallets' }), f('total', 'm', 'Total', and(REQ, { signed: true })), f('own', 'm', 'From Own Money', { signed: true, start: 0 }), status(['Noted', 'Not accepted', 'Cancelled']), f('before', 'b', 'Before The Portal'), f('reversalOf', 's', 'Reversal Of', { link: 'Expenses' }), f('reversedBy', 's', 'Reversed By', { link: 'Expenses' }),
      f('item', 's', 'Item', { one: EXPENSE_ITEMS.concat('Several items'), req: true }), f('shop', 's', 'Shop Or Person'), f('gstin', 's', 'GSTIN Of The Shop', { check: 'gstin' }), f('billNo', 's', 'Bill No'), f('billDate', 'd', 'Bill Date', { check: 'notFuture' }), f('method', 's', 'Paid By', { one: ['Cash', 'UPI', 'Bank transfer', 'Card'], start: 'Cash' }), f('lines', 'j', 'Items'),
      f('noBill', 'l', 'Why There Is No Bill'), f('badBill', 'b', 'Bill Cannot Be Read'), f('regularId', 's', 'Regular Payment', { link: 'Regular_Payments' }), f('regularMonth', 's', 'For The Month', { check: 'month' }), f('lateReason', 'l', 'Why Entered Late'), f('note', 'l', 'Note'), f('answers', 'j', 'Answers To Questions')] },
    /* The lines of the expenses, one row each, for reading and filtering in Google Sheets. The script writes them. */
    Expense_Lines: { db: 'expense', internal: true, key: 'lineId', series: 'EXL', fields: [
      f('lineId', 's', 'Expense Line No'), f('expenseId', 's', 'Expense No', { link: 'Expenses' }), f('line', 'n', 'Line'), f('date', 'd', 'Date'), f('category', 's', 'Category'), f('item', 's', 'Item'), f('qty', 'n', 'Quantity', { signed: true }), f('unit', 's', 'Unit'), f('rate', 'm', 'Rate'), f('amount', 'm', 'Amount', { signed: true }), f('persons', 'n', 'Persons', { signed: true }), f('vehicle', 's', 'Vehicle'), f('room', 's', 'Room'), f('month', 's', 'For The Month'),
      f('details', 'l', 'Details'), status(['Noted', 'Not accepted', 'Cancelled'])] },
    /* Own money that is paid back. expenses: the expense numbers in it. The amount is worked out. */
    Reimbursements: { db: 'expense', key: 'reimbursementId', series: 'RMB', fields: [
      f('reimbursementId', 's', 'Reimbursement No'), f('date', 'd', 'Date', and(REQ, { check: 'notFuture' })), f('from', 's', 'Paid From', and(REQ, { link: 'Wallets' })), f('walletId', 's', 'Person', and(REQ, { link: 'Wallets' })), f('amount', 'm', 'Amount', { signed: true }), status(['Noted', 'Cancelled']), f('reversalOf', 's', 'Reversal Of', { link: 'Reimbursements' }), f('reversedBy', 's', 'Reversed By', { link: 'Reimbursements' }),
      f('expenses', 'j', 'Expenses', REQ), f('reference', 's', 'Reference'), f('note', 'l', 'Note')] },
    Regular_Payments: { db: 'expense', key: 'regularId', series: 'RPY', fields: [
      f('regularId', 's', 'Regular Payment No'), f('item', 's', 'Item', { one: EXPENSE_ITEMS, req: true }), f('place', 's', 'Room, Number Or Place', REQ), f('shop', 's', 'Shop Or Person'), f('amount', 'm', 'Usual Amount'), f('dueDay', 'n', 'Due Day Of The Month', REQ), f('every', 's', 'Every', { one: ['Month', '2 months', '3 months', '6 months', 'Year'], start: 'Month' }), f('startMonth', 's', 'First Month', and(REQ, { check: 'month' })), f('endMonth', 's', 'Last Month', { check: 'month' }),
      f('walletId', 's', 'Usually Paid From', { link: 'Wallets' }), f('note', 'l', 'Note'), status(['Active', 'Ended', 'Cancelled'])] },
    /* What counts from a day on. forWhat: all, a category or an item, only for a budget. */
    Expense_Limits: { db: 'expense', key: 'limitId', series: 'LIM', fields: [
      f('limitId', 's', 'Limit No'), f('kind', 's', 'Kind', { one: LIMIT_KINDS, req: true }), f('forWhat', 's', 'For', { one: ['All expenses'].concat(Object.keys(EXPENSE_LIST), EXPENSE_ITEMS) }), f('value', 'm', 'Value', REQ), f('startDate', 'd', 'Start Date', REQ), f('note', 'l', 'Note'), status(['Active', 'Cancelled'])] },
    /* notes: { 500: how many, … }. The script works out the sum, what the books say, and the difference. */
    Cash_Counts: { db: 'expense', key: 'countId', series: 'CCN', fields: [
      f('countId', 's', 'Count No'), f('date', 'd', 'Date', and(REQ, { check: 'notFuture' })), f('walletId', 's', 'Wallet', and(REQ, { link: 'Wallets' })), f('notes', 'j', 'Notes And Coins', REQ), f('counted', 'm', 'Counted'), f('book', 'm', 'In The Books'), f('difference', 'm', 'Difference', { signed: true }), f('reason', 'l', 'Reason For The Difference'), status(['Noted', 'Cancelled'])] },
    /* balances: what every wallet held in the evening. After that no entry of this day or of an earlier day can change. */
    Closed_Days: { db: 'expense', key: 'day', natural: ['day'], fields: [
      f('day', 'd', 'Day'), f('entries', 'n', 'Entries'), f('total', 'm', 'Spent', { signed: true }), f('balances', 'j', 'Balances In The Evening'), f('note', 'l', 'Note'), f('closedAt', 't', 'Closed At')] }
  };

  function movement(partyField, partyHeading) {
    return [
      f('ref', 's', 'Reference'), f('date', 'd', 'Date', and(REQ, { check: 'notFuture' })), f(partyField, 's', partyHeading, REQ), f('vehicle', 's', 'Vehicle', { check: 'vehicle' }), f('itemCode', 's', 'Item Code'), f('description', 's', 'Description', REQ),
      f('qty', 'n', 'Quantity', and(REQ, { check: 'moreThan0' })), f('unit', 's', 'Unit', { one: BUY_UNITS, req: true }), f('category', 's', 'Category'), f('condition', 's', 'Condition'), f('eway', 's', 'E-way Bill'), f('gross', 'n', 'Gross Weight'), f('tare', 'n', 'Tare Weight'), f('net', 'n', 'Net Weight'),
      f('tpiDue', 'd', 'TPI Due'), f('photo', 's', 'Photo File'), f('challan', 's', 'Linked Challan', { link: 'Challans' }), status(['Entered', 'Cancelled'])
    ];
  }

  // One history and one list of clashing edits in every database, beside the records they describe.
  DATABASES.forEach(function (db) {
    TABLES[histName(db)] = { db: db, internal: true, plain: true, fields: [
      f('entryCode', 's', 'Entry Code'), f('table', 's', 'Table'), f('recordId', 's', 'Record Code'), f('version', 'n', 'Record Version'), f('operation', 's', 'Change'), f('changes', 'j', 'Old and New Values'), f('reason', 'l', 'Reason'), f('madeAt', 't', 'Made At'), f('savedAt', 't', 'Saved At'), f('seat', 's', 'Seat'), f('operator', 's', 'Operator'), f('mode', 's', 'Working Mode')] };
    TABLES[clashName(db)] = { db: db, internal: true, plain: true, fields: [
      f('entryCode', 's', 'Entry Code'), f('table', 's', 'Table'), f('recordId', 's', 'Record Code'), f('baseVersion', 'n', 'Based On Version'), f('data', 'j', 'Other Version'), f('madeAt', 't', 'Made At'), f('savedAt', 't', 'Saved At'), f('seat', 's', 'Seat'), f('operator', 's', 'Operator'), f('status', 's', 'Status'), f('decidedBy', 's', 'Decided By')] };
  });
  function histName(db) { return 'Change_History_' + db.toUpperCase(); }
  function clashName(db) { return 'Clashing_Edits_' + db.toUpperCase(); }

  /* Number series. {FY} is the April to March year, for example 26-27. {CAT} is filled by the category. */
  const SERIES = {
    EMP: { text: 'BHLS-OR-{CAT}-', digits: 3, by: 'category', letters: { Monthly: 'M', Daily: 'D', Contract: 'C' } },
    CHL: { text: 'BHLS-CHL-{FY}-', digits: 4, reserve: ['gate'] }, PASS: { text: 'BHLS-GP-{FY}-', digits: 4 }, SIGN: { text: 'BHLS-SGN-{FY}-', digits: 4 }, BILL: { text: 'BHLS-CB-{FY}-', digits: 4 }, PAY: { text: 'BHLS-PAY-{FY}-', digits: 5 },
    IN: { text: 'IN-', digits: 4, reserve: ['gate'] }, OUT: { text: 'OUT-', digits: 4, reserve: ['gate'] }, VIS: { text: 'VIS-', digits: 3, reserve: ['gate'] }, CON: { text: 'CON-', digits: 3 }, VEH: { text: 'VEH-', digits: 4 }, MOV: { text: 'MOV-', digits: 5 }, CHI: { text: 'CHI-', digits: 5 }, AGD: { text: 'AGD-', digits: 3 }, PTY: { text: 'PTY-', digits: 3 },
    REG: { text: 'REG-', digits: 4 }, CMP: { text: 'CMP-', digits: 4 }, LV: { text: 'LV-', digits: 4 }, WO: { text: 'WO-', digits: 3 }, WOR: { text: 'WOR-', digits: 4 }, BLN: { text: 'BLN-', digits: 5 }, ADV: { text: 'ADV-', digits: 4 }, TRF: { text: 'TRF-', digits: 4 }, REQ: { text: 'REQ-', digits: 3 },
    ITEM: { text: '{CAT}-', digits: 3, by: 'category', letters: { 'Hardware & Fasteners': 'HF', 'Lifting & Rigging Equipment': 'LR', 'Power Tools & Equipment': 'PT', 'Measuring & Testing Instruments': 'MT', 'Cables & Connectivity': 'CC', 'Consumables & Chemicals': 'CH', 'Safety & PPE': 'SP' } },
    LN: { text: 'LN-', digits: 5 }, RTN: { text: 'RTN-', digits: 5 }, RFQ: { text: 'BHLS-RFQ-{FY}-', digits: 4 }, PRQ: { text: 'BHLS-PRQ-{FY}-', digits: 4 }, ACC: { text: 'ACC-', digits: 5 }, CNT: { text: 'CNT-', digits: 4 }, QTN: { text: 'QTN-', digits: 4 }, RNT: { text: 'RNT-', digits: 4 }, KIT: { text: 'KIT-', digits: 3 }, GAP: { text: 'GAP-', digits: 3 },
    VEN: { text: 'VEN-', digits: 3 }, BUY: { text: 'BUY-', digits: 4 }, SRQ: { text: 'BHLS-SRQ-{FY}-', digits: 4 }, PO: { text: 'BHLS-PO-{FY}-', digits: 4 }, POL: { text: 'POL-', digits: 5 }, VB: { text: 'BHLS-VB-{FY}-', digits: 4 }, VP: { text: 'BHLS-VP-{FY}-', digits: 4 }, LRN: { text: 'LRN-', digits: 4 },
    WLT: { text: 'WLT-', digits: 3 }, MNY: { text: 'BHLS-MNY-{FY}-', digits: 4 }, SAD: { text: 'BHLS-SAD-{FY}-', digits: 4 }, EXP: { text: 'BHLS-EXP-{FY}-', digits: 4 }, EXL: { text: 'EXL-', digits: 5 }, RMB: { text: 'BHLS-RMB-{FY}-', digits: 4 }, RPY: { text: 'RPY-', digits: 3 }, LIM: { text: 'LIM-', digits: 3 }, CCN: { text: 'CCN-', digits: 4 },
    RATE: { text: 'RATE-', digits: 3 }, DOC: { text: 'DOC-', digits: 5 }
  };

  /* Dates watched by the morning e-mail, the Expiry Radar and the alerts of the departments. open: only records in these states count.
   * C.watchList in checks.js is the one rule that reads this list. */
  const EXPIRY = [
    { table: 'Compliance', date: 'expiry', label: ['empId', 'type'], kind: 'Worker certificate', open: ['Pending', 'Verified'] },
    { table: 'Contractors', date: 'licenceExpiry', label: ['agency'], kind: 'Labour licence', open: ['Active', 'Hold', 'To complete'] },
    { table: 'Contractors', date: 'insuranceExpiry', label: ['agency'], kind: 'Contractor insurance', open: ['Active', 'Hold', 'To complete'] },
    { table: 'Work_Orders', date: 'end', label: ['number'], kind: 'Work order', open: ['Active'] },
    { table: 'Tools', date: 'certDueDate', label: ['name'], kind: 'TPI certificate', open: ['Active'] },
    { table: 'Material_Inward', date: 'tpiDue', label: ['description'], kind: 'TPI at gate', open: ['Entered'] },
    { table: 'Challans', date: 'expectedBack', label: ['vehicle'], kind: 'Challan return', open: ['Open', 'Partially Returned'] },
    { table: 'Loans', date: 'due', label: ['itemId', 'empId'], kind: 'Tool on loan', open: ['Open'] },
    { table: 'Tool_Passes', date: 'due', label: ['itemId', 'issuedTo'], kind: 'Tool pass', open: ['At gate', 'Out'] },
    { table: 'Purchase_Orders', date: 'requiredBy', label: ['vendorId'], kind: 'Delivery of an order', open: ['Sent', 'Part received'] },
    { table: 'Vendor_Bills', date: 'dueDate', label: ['vendorId', 'billNo'], kind: 'Vendor bill to pay', open: ['Passed', 'Part paid'] },
    { table: 'Vault_Documents', date: 'expiry', label: ['title'], kind: 'Vault document', open: ['Active'] }
  ];

  const VAULTS = {
    hr: { name: 'HR', folders: { monthly: '01_Monthly_Basis_Employees', daily: '02_Daily_Wages_Employees', contract: '03_Contract_Employees', pending: '04_Pending_Registrations', compliance: '05_Compliance' } },
    gate: { name: 'Main Gate', folders: { challans: '01_Returnable_Challans_v4', inward: '02_Material_Inward_Logs', outward: '03_Material_Outward_Logs', eway: '04_EWay_Bills_and_Photos', daily: '05_Daily_Gate_Reports' } },
    store: { name: 'Store', folders: { tpi: '01_TPI_Certificates', calibration: '02_Calibration_Reports', slips: '03_Issue_and_Return_Slips', labels: '04_Tool_QR_Label_Sheets', audits: '05_Store_Stock_Audits' } },
    purchase: { name: 'Purchase', folders: { quotations: '01_Vendor_Quotations', orders: '02_Purchase_Orders', bills: '03_Vendor_Bills', vendors: '04_Vendor_Files' } },
    expense: { name: 'Expense', folders: { bills: '01_Bills', vouchers: '02_Vouchers', reports: '03_Monthly_Reports', papers: '04_Supporting_Papers' } },
    admin: { name: 'Admin', folders: { audit: '01_Security_Audit_Logs', backups: '02_Database_Backups', policy: '03_Policy_and_Compliance', executive: '04_Executive_Summaries' } }
  };

  /* Rates and limits that Admin keeps in the rate table, each with a start date. Payroll and contractor bills find them by these names. */
  const RATES = {
    pfWorker: 'Provident fund, worker %', pfPension: 'Provident fund, employer pension %', pfLimit: 'Provident fund, wage limit', edli: 'EDLI, employer %',
    esicWorker: 'ESIC, worker %', esicEmployer: 'ESIC, employer %', esicLimit: 'ESIC, wage limit',
    professionalTax: 'Professional tax, monthly', professionalTaxFrom: 'Professional tax, from gross pay of', paidHoliday: 'Daily workers, days paid for one paid holiday',
    wageRule: 'Wages for PF and ESIC: 1 = Labour Codes, 0 = Basic + DA', dailyCover: 'Daily workers, PF and ESIC: 1 = yes, 0 = no',
    gst: 'GST on contractor bills %', tds: 'Tax deducted on contractor bills %'
  };
  /* Files kept for a worker. The words stand in the Category of the vault document. */
  const WORKER_FILES = { photo: 'Photo', aadhaar: 'Aadhaar', pan: 'PAN', bank: 'Bank passbook', cert: 'Trade certificate', police: 'Police verification', medical: 'Medical fitness', signature: 'Registration signature' };
  const LEAVE_TYPES = ['Casual Leave', 'Sick Leave', 'Earned Leave', 'Site Comp-Off', 'Leave without pay'];
  const WORK_DEPARTMENTS = ['Mechanical & Erection', 'Welding & Fabrication', 'Rigging & Crane', 'Site Engineering', 'HSE & Quality', 'Store & Logistics', 'HR & Accounts'];

  /* Working modes inside one seat. The first is the full mode. Going back to it needs the seat's PIN. */
  const MODES = { admin: ['Full access'], hr: ['Full access'], gate: ['Full access', 'Guard'], store: ['Full access', 'Storekeeper', 'Procurement'], purchase: ['Full access'] };
  const MODE_TABLES = {
    Guard: ['Material_Inward', 'Material_Outward', 'Challans', 'Challan_Items', 'Visitors', 'Vehicles', 'Worker_Movements', 'Agency_Drafts', 'Parties'],
    Storekeeper: ['Tools', 'Loans', 'Loan_Returns', 'Tool_Passes', 'Gate_Acceptance', 'Stock_Counts', 'Kits'],
    Procurement: ['Tools', 'Quotes', 'Rfqs', 'Rentals', 'HSE_Gaps']
  };

  /** All fields of a table in sheet order: its own fields first, then the standard ones, then the fields that were added later. */
  function columns(table) {
    const t = TABLES[table], isLate = function (c) { return c.late; };
    return t.plain ? t.fields : t.fields.filter(function (c) { return !c.late; }).concat(STANDARD.map(function (c) { return f(c[0], c[1], c[2]); }), t.fields.filter(isLate));
  }
  function field(table, name) { return columns(table).filter(function (c) { return c.name === name; })[0] || null; }

  const D = { VERSION: '2027.31', DATABASES: DATABASES, SEATS: SEATS, DEPARTMENTS: DEPARTMENTS, LABEL: LABEL, TABLES: TABLES, SERIES: SERIES, EXPIRY: EXPIRY, VAULTS: VAULTS, MODES: MODES, MODE_TABLES: MODE_TABLES, UNITS: UNITS, BUY_UNITS: BUY_UNITS, BUY_GOODS: BUY_GOODS, BUY_SERVICES: BUY_SERVICES, BUY_CATEGORIES: BUY_CATEGORIES, BUY_FOR: BUY_FOR, SPEC_STATES: SPEC_STATES, CONDITIONS: CONDITIONS, NEED_REASONS: NEED_REASONS, GATE_CATEGORIES: GATE_CATEGORIES, GATE_CONDITIONS: GATE_CONDITIONS, VEHICLE_TYPES: VEHICLE_TYPES, RATES: RATES, WORKER_FILES: WORKER_FILES, LEAVE_TYPES: LEAVE_TYPES, WORK_DEPARTMENTS: WORK_DEPARTMENTS, EXPENSE_LIST: EXPENSE_LIST, EXPENSE_ITEMS: EXPENSE_ITEMS, WALLET_KINDS: WALLET_KINDS, MONEY_KINDS: MONEY_KINDS, LIMIT_KINDS: LIMIT_KINDS, ORDER_KINDS: ORDER_KINDS, TAX_KINDS: TAX_KINDS, BILL_PAPERS: BILL_PAPERS,
    HISTORY: histName, CLASHES: clashName, columns: columns, field: field };
  if (typeof module === 'object' && module.exports) module.exports = D;
  root.BALSONS_DICTIONARY = D;
})(typeof globalThis === 'object' ? globalThis : this);
