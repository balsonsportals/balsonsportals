/* BALSONS v2027 sums of the payroll and of the contractor bills. The page and the gateway run this same file, so the figures that HR sees are the figures that are saved.
 * No rate is written here. Each one comes from the rate table, by the date on which it applies. What is not known is named, and is never taken as 0. */
(function (root) {
  'use strict';
  const D = root.BALSONS_DICTIONARY || require('./dictionary.js');
  const rupee = function (n) { return Math.round(n + 1e-7); }, paise = function (n) { return Math.round(n * 100 + 1e-7) / 100; }, quarter = function (n) { return Math.round(n * 1000) / 1000; };
  const sum = function (list) { return paise(list.reduce(function (n, x) { return n + x[1]; }, 0)); };

  // ---------------------------------------------------------------- Months and days
  function monthLength(month) { const p = month.split('-').map(Number); return new Date(Date.UTC(p[0], p[1], 0)).getUTCDate(); }
  function dayOf(month, day) { return month + '-' + ('0' + day).slice(-2); }
  function monthEnd(month) { return dayOf(month, monthLength(month)); }
  function addDays(date, n) { return new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
  function addMonths(month, n) { const p = month.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1 + n, 1)).toISOString().slice(0, 7); }
  /** Every date from the first to the last, both included. */
  function dates(from, to) { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; }
  function isSunday(date) { return new Date(date + 'T00:00:00Z').getUTCDay() === 0; }
  /** Did this person belong to BALSONS on that date? */
  function inService(worker, date) { return !(worker.joinDate && worker.joinDate > date) && !(worker.exitDate && worker.exitDate < date); }

  // ---------------------------------------------------------------- Rates
  /** The confirmed rate that applies on that date, or null. */
  function rateOn(rates, key, date) {
    const name = D.RATES[key];
    return rates.filter(function (r) { return r.name === name && r.status === 'Confirmed' && r.startDate <= date; }).sort(function (a, b) { return a.startDate < b.startDate ? 1 : -1; })[0] || null;
  }
  /** Reads rates and notes the names of those that are not confirmed. A month uses the rates of its last day. */
  function rateReader(rates, date) {
    const missing = [];
    const read = function (key) { const r = rateOn(rates, key, date); if (r) return r.value; if (missing.indexOf(D.RATES[key]) === -1) missing.push(D.RATES[key]); return null; };
    return { read: read, missing: missing };
  }

  // ---------------------------------------------------------------- Days of one worker in one month
  /** The figures of a month that HR typed as totals, for a month without a daily muster. Every day that was typed is paid, also when they are more than the days of the month. The pay of one day is the pay of the month divided by the typed total month days; an empty one means the days of the calendar. */
  const totalled = function (t) { return !!t && t.status !== 'Cancelled' && typeof t.present === 'number'; };
  function ofTotals(month, t) {
    const all = t.monthDays > 0 ? t.monthDays : monthLength(month), off = t.weekOff || 0, leave = t.leave || 0, paid = t.present + off + leave;
    return { month: all, service: all, present: t.present, half: 0, worked: t.present, absent: Math.max(0, all - paid), weekOff: off, holiday: 0, leave: leave, overtime: t.otHours || 0, notMarked: 0, lossOfPay: Math.max(0, all - paid), paid: paid, totals: true };
  }
  /** marks: the attendance records of this worker in this month. */
  function days(worker, month, marks, totals) {
    if (totalled(totals)) return ofTotals(month, totals);
    const all = monthLength(month), by = {}, n = { month: all, service: 0, present: 0, half: 0, worked: 0, absent: 0, weekOff: 0, holiday: 0, leave: 0, overtime: 0, notMarked: 0, lossOfPay: 0, paid: 0 };
    marks.forEach(function (a) { if (a.empId === worker.empId && a.status !== 'Cancelled') by[a.date] = a; });
    for (let i = 1; i <= all; i++) {
      const date = dayOf(month, i), a = by[date];
      if (!inService(worker, date)) continue;
      n.service++;
      if (!a || !a.mark) { n.notMarked++; continue; }
      if (a.mark === 'P') n.present++; else if (a.mark === 'HD') n.half++; else if (a.mark === 'A') n.absent++; else if (a.mark === 'WO') n.weekOff++; else if (a.mark === 'PH') n.holiday++; else if (a.mark === 'L') n.leave++;
      n.overtime += a.otHours || 0;
    }
    n.worked = n.present + n.half * 0.5;
    n.lossOfPay = n.absent + n.half * 0.5;
    n.paid = n.service - n.lossOfPay - n.notMarked;
    return n;
  }

  // ---------------------------------------------------------------- Provident fund and ESIC
  const FIXED = 'fixed amount';
  function partOf(earnings, start) { return earnings.reduce(function (n, x) { return n + (x[0].indexOf(start) === 0 ? x[1] : 0); }, 0); }
  /**
   * The shares of the worker and of BALSONS. The rate table says which pay counts.
   * Rule 1, Labour Codes: Basic, DA and special allowance, and what house rent, conveyance, food allowance and overtime are above half of the whole pay. PF and ESIC use the same sum.
   * Rule 0, as in the older portal: PF on Basic + DA, ESIC on the gross pay.
   * x: { rule, plain, plus, rest, gross, pfCap } of this month. month, monthPlus, monthRest: the pay of a full month, which decides if ESIC applies. A daily worker has none, so the pay of this month decides.
   * fixedPf, fixedEsic: an amount that stands in the record of the worker. It is taken instead of the percentage. BALSONS pays the same PF amount, and its pension part belongs to the wages that this amount stands for.
   */
  function shares(R, x) {
    const over = function (counted, rest) { return paise(counted + Math.max(0, rest - (counted + rest) / 2)); };
    const pf = R.read('pfWorker'), pension = R.read('pfPension'), limit = R.read('pfLimit'), edli = R.read('edli'), esic = R.read('esicWorker'), esicOwn = R.read('esicEmployer'), esicLimit = R.read('esicLimit');
    const wages = x.rule ? over(x.plain + x.plus, x.rest) : x.plain, ownPf = typeof x.fixedPf === 'number', ownEsic = typeof x.fixedEsic === 'number', counted = ownPf ? (pf ? paise(x.fixedPf * 100 / pf) : 0) : wages, limited = Math.min(counted, limit || 0), base = ownPf || x.pfCap === false ? counted : limited, esicOn = x.rule ? wages : x.gross;
    const covered = (x.month === undefined ? esicOn : x.rule ? over(x.monthPlus, x.monthRest) : x.month) <= esicLimit, up = function (p) { return Math.ceil(paise(esicOn * p / 100) - 1e-7); };
    const epf = ownPf ? x.fixedPf : rupee(base * pf / 100), eps = Math.min(epf, rupee(limited * pension / 100));
    return {
      worker: [['Provident fund (' + (ownPf ? FIXED : pf + '% of ' + (x.rule || x.month === undefined ? 'wages' : 'Basic + DA')) + ')', epf], ownEsic ? ['ESIC (' + FIXED + ')', x.fixedEsic] : covered ? ['ESIC (' + esic + '%)', up(esic)] : ['ESIC', 0]],
      employer: [['Employer PF \u2013 pension (EPS ' + pension + '%)', eps], ['Employer PF \u2013 provident fund (EPF)', epf - eps], ['EDLI insurance (' + edli + '%)', rupee(limited * edli / 100)], covered ? ['Employer ESIC (' + esicOwn + '%)', up(esicOwn)] : ['Employer ESIC', 'Not applicable \u2013 wages above ' + Number(esicLimit).toLocaleString('en-IN')]],
      basis: { limit: limit, covered: covered, basis: { rule: x.rule ? 1 : 0, wages: wages, base: base, limit: x.pfCap === false ? 0 : limit, esicLimit: esicLimit } }
    };
  }

  // ---------------------------------------------------------------- Monthly basis
  /** o: { rates, pfCap (provident fund on wages up to the limit only), other (deduction of this month) } */
  function monthly(w, month, marks, o) {
    const d = days(w, month, marks, o.totals), R = rateReader(o.rates, monthEnd(month)), hold = [], num = function (n) { return typeof w[n] === 'number' ? w[n] : 0; };
    if (!(w.basic > 0)) hold.push('The basic pay is not entered (TBD).');
    if (d.notMarked) hold.push(d.notMarked + (d.notMarked === 1 ? ' day is' : ' days are') + ' not marked in the muster.');
    const share = d.paid / d.month, part = function (n) { return rupee(num(n) * share); };
    const basic = part('basic'), da = part('da'), earnings = [['Basic', basic], ['Dearness allowance', da], ['House rent allowance', part('hra')], ['Conveyance', part('conveyance')], ['Special allowance', part('allowance')]];
    overtime(w, d, earnings, hold);
    const gross = sum(earnings), full = num('basic') + num('da') + num('hra') + num('conveyance') + num('allowance');

    const allow = part('allowance'), rest = partOf(earnings, 'House rent allowance') + partOf(earnings, 'Conveyance') + extra(earnings);
    // Fixed amounts are not made smaller by absent days. A month without one paid day has none of them.
    const own = function (n) { return typeof w[n] === 'number' ? (d.paid > 0 ? w[n] : 0) : undefined; }, fixedPt = own('fixedPt');
    const s = shares(R, { rule: R.read('wageRule'), fixedPf: own('fixedPf'), fixedEsic: own('fixedEsic'), plain: basic + da, plus: allow, rest: rest, gross: gross, pfCap: o.pfCap, month: full, monthPlus: num('basic') + num('da') + num('allowance'), monthRest: num('hra') + num('conveyance') });
    const pt = fixedPt === undefined ? R.read('professionalTax') : 0, ptFrom = pt === 0 ? 0 : R.read('professionalTaxFrom');
    const fixed = [['PF', own('fixedPf')], ['professional tax', fixedPt], ['ESIC', own('fixedEsic')]].filter(function (x) { return x[1] !== undefined; }).map(function (x) { return x[0]; });
    if (fixed.length) s.basis.basis.fixed = fixed;
    const deductions = s.worker.concat([fixedPt === undefined ? ['Professional tax', pt && gross >= ptFrom ? pt : 0] : ['Professional tax (' + FIXED + ')', fixedPt], ['Advance recovery', num('advance')], ['Income tax (TDS)', num('tds')]]);
    const more = paise(num('otherCut') + (o.other || 0)); if (more) deductions.push(['Canteen / mess & other', more]);
    const cut = sum(deductions), net = paise(gross - cut);
    if (net < 0) hold.push('The deductions are more than the earnings.');
    return result(d, earnings, deductions, s.employer, gross, cut, net, hold, R.missing, s.basis);
  }
  /** The pay for overtime hours. A worker can have it as food allowance (otFood): the same sum and the same rules under another name, and the hours stay in the line. */
  const EXTRA = ['Overtime', 'Food allowance'], extra = function (earnings) { return partOf(earnings, EXTRA[0]) + partOf(earnings, EXTRA[1]); };
  /** The pay of one overtime hour. An amount in the record counts. A monthly worker without one has (Basic + HRA + DA) / days of the month / 8 in whole rupees: the owner's formula of 31 Dec 2026. TBD stays open. */
  function otRate(w, d) { return typeof w.otRate === 'number' ? w.otRate : w.category === 'Monthly' && w.otRate !== 'TBD' ? rupee(['basic', 'hra', 'da'].reduce(function (n, k) { return n + (typeof w[k] === 'number' ? w[k] : 0); }, 0) / d.month / 8) : null; }
  function overtime(w, d, earnings, hold) {
    if (!d.overtime) return;
    const rate = otRate(w, d);
    if (rate === null) { hold.push('The overtime rate is TBD, and ' + d.overtime + ' overtime hours are marked.'); return; }
    earnings.push([w.otFood === true ? EXTRA[1] + ' (' + d.overtime + ' OT hours)' : EXTRA[0] + ' (' + d.overtime + ' hours)', rupee(paise(d.overtime * rate))]);
  }
  function result(d, earnings, deductions, employer, gross, cut, net, hold, missing, more) {
    return Object.assign({ days: d, earnings: earnings, deductions: deductions, employer: employer, gross: gross, cut: cut, net: missing.length ? null : net, hold: hold, missing: missing }, more);
  }

  // ---------------------------------------------------------------- Daily wages
  /** o: { rates, advances: { day: amount }, opening, other } */
  function daily(w, month, marks, o) {
    const d = days(w, month, marks, o.totals), R = rateReader(o.rates, monthEnd(month)), hold = [], num = function (n) { return typeof w[n] === 'number' ? w[n] : 0; }, opening = o.opening || 0;
    if (typeof w.dailyRate !== 'number' || !(w.dailyRate > 0)) hold.push('The daily rate is TBD.');
    const rate = num('dailyRate'), earnings = [['Wages (' + d.worked + ' days)', rupee(d.worked * rate)], ['Bata / Other allowance', rupee(d.worked * num('bata'))]];
    overtime(w, d, earnings, hold);
    if (d.holiday) { const k = R.read('paidHoliday'); if (k) earnings.push(['Paid holidays (' + d.holiday + ' days)', rupee(d.holiday * k * rate)]); }
    const gross = sum(earnings), given = paise(Object.keys(o.advances || {}).reduce(function (n, k) { return n + (o.advances[k] || 0); }, 0));
    const s = R.read('dailyCover') ? shares(R, { rule: R.read('wageRule'), plain: partOf(earnings, 'Wages') + partOf(earnings, 'Paid holidays'), plus: 0, rest: partOf(earnings, 'Bata') + extra(earnings), gross: gross, pfCap: o.pfCap }) : null;
    const deductions = (s ? s.worker : []).concat([['Daily cash advances (D1\u2013D31)', given], ['Advance recovery (instalments)', num('advance')], ['Canteen / mess & other', paise(num('otherCut') + (o.other || 0))]]);
    const cut = sum(deductions), net = paise(opening + gross - cut);
    return result(d, earnings, deductions, s ? s.employer : null, gross, cut, net, hold, R.missing, Object.assign({ opening: opening, given: given }, s ? s.basis : {}));
  }
  /** What is still to be paid on a saved line: the closing balance less what was paid after the month was locked. */
  function due(line) { return paise((typeof line.closing === 'number' ? line.closing : 0) - (Array.isArray(line.payments) ? line.payments : []).reduce(function (n, p) { return n + p.amount; }, 0)); }
  /** Who belongs in the pay run of this month: everyone of the category who was in service on at least one day. */
  function inRun(w, category, month) {
    if (w.category !== category || w.status === 'Cancelled' || (w.status === 'Exited' && !w.exitDate)) return false;
    return !(w.joinDate && w.joinDate > monthEnd(month)) && !(w.exitDate && w.exitDate < month + '-01');
  }

  // ---------------------------------------------------------------- Contractor bills
  const plainName = function (s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); }, same = function (a, b) { return plainName(a) === plainName(b); };
  /** The rate line of this trade that applies on that date. */
  function tradeRate(lines, workOrderId, trade, date) {
    return lines.filter(function (r) { return r.workOrderId === workOrderId && r.status !== 'Cancelled' && same(r.trade, trade) && r.startDate <= date; }).sort(function (a, b) { return a.startDate < b.startDate ? 1 : -1; })[0] || null;
  }
  const MAN_DAY = { P: 1, HD: 0.5, A: 0 };
  /** One bill line for each trade and rate. muster: the closed days of one period of one work order. */
  function billLines(muster, rates) {
    const map = {}, order = [], problems = [], without = {};
    const note = function (t) { if (problems.indexOf(t) === -1) problems.push(t); };
    muster.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (m) {
      if (!m.manDay && !m.otHours) return;
      const r = tradeRate(rates, m.workOrderId, m.trade, m.date);
      if (!r) { const t = m.trade || 'a worker without a trade'; (without[t] = without[t] || {})[m.date] = 1; return; }
      if (m.otHours && typeof r.otRate !== 'number') { note('No overtime rate is set for ' + r.trade + '.'); return; }
      if (!map[r.rateLineId]) { map[r.rateLineId] = { trade: r.trade, manDays: 0, rate: r.rate, otHours: 0, otRate: typeof r.otRate === 'number' ? r.otRate : '', amount: 0 }; order.push(r.rateLineId); }
      map[r.rateLineId].manDays += m.manDay || 0; map[r.rateLineId].otHours += m.otHours || 0;
    });
    Object.keys(without).forEach(function (t) { const d = Object.keys(without[t]).sort(); note('No rate of ' + t + ' applies on ' + d[0] + (d.length > 1 ? ' and ' + (d.length === 2 ? '1 more day' : (d.length - 1) + ' more days') : '') + '.'); });
    const lines = order.map(function (k) { const l = map[k]; l.manDays = quarter(l.manDays); l.otHours = quarter(l.otHours); l.amount = lineAmount(l); return l; });
    return { lines: lines, problems: problems };
  }
  function lineAmount(l) { return paise((l.manDays || 0) * (l.rate || 0) + (l.otHours || 0) * (l.otRate || 0)); }
  /** b: the bill with its percentages, its recovery and its other deductions. */
  function billTotals(lines, b) {
    const live = lines.filter(function (l) { return l.status !== 'Cancelled'; }), amount = paise(live.reduce(function (n, l) { return n + (l.amount || 0); }, 0)), of = function (p) { return paise(amount * (p || 0) / 100); };
    const t = { manDays: quarter(live.reduce(function (n, l) { return n + (l.manDays || 0); }, 0)), amount: amount, gst: of(b.gstPercent), tds: of(b.tdsPercent), retention: of(b.retentionPercent) };
    t.net = paise(t.amount + t.gst - t.tds - t.retention - (b.recovery || 0) - (b.otherDeductions || 0));
    return t;
  }
  /** A recovery plan is an amount for each bill, or a percentage of the bill such as 10%. */
  function planOk(plan) { return plan === '' || plan === undefined || /^\d+(\.\d{1,2})?\s*%?$/.test(String(plan).trim()); }
  function planned(advances, amount) {
    return paise(advances.filter(function (a) { return a.status === 'Open'; }).reduce(function (n, a) {
      const m = String(a.recoveryPlan || '').trim().match(/^(\d+(?:\.\d{1,2})?)\s*(%?)$/), v = !m ? 0 : m[2] ? amount * Number(m[1]) / 100 : Number(m[1]);
      return n + Math.min(a.balance || 0, v);
    }, 0));
  }

  const Y = { monthLength: monthLength, monthEnd: monthEnd, dayOf: dayOf, addDays: addDays, addMonths: addMonths, dates: dates, isSunday: isSunday, inService: inService, rateOn: rateOn, days: days, totalled: totalled, monthly: monthly, daily: daily, due: due, inRun: inRun, tradeRate: tradeRate, MAN_DAY: MAN_DAY,
    billLines: billLines, lineAmount: lineAmount, billTotals: billTotals, planOk: planOk, planned: planned, paise: paise, same: same };
  if (typeof module === 'object' && module.exports) module.exports = Y;
  root.BALSONS_PAYROLL = Y;
})(typeof globalThis === 'object' ? globalThis : this);
