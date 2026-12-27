/* BALSONS v2027 sums of the store: totals, quotes, hire and the catalogue file. The page and the gateway run this same file.
 * A quantity that is TBD is never taken as 0. It is counted apart and left out of every total. */
(function (root) {
  'use strict';
  const D = root.BALSONS_DICTIONARY || require('./dictionary.js'), C = root.BALSONS_CHECKS || require('./checks.js');
  const paise = function (n) { return Math.round(n * 100 + 1e-7) / 100; }, thousandth = function (n) { return Math.round(n * 1000) / 1000; };
  const GST = 18, RENT_PERCENT = 70, ON_THE_WAY = ['At gate', 'Out', 'Returned'];

  /** Units that are out of the store by item code: { HF-001: { loans: 2, passes: 1 } } */
  function outside(loans, passes) {
    const out = {}, at = function (id) { return out[id] = out[id] || { loans: 0, passes: 0 }; };
    loans.forEach(function (l) { const n = C.held(l); if (n) at(l.itemId).loans = thousandth(at(l.itemId).loans + n); });
    passes.forEach(function (p) { if (ON_THE_WAY.indexOf(p.status) !== -1) at(p.itemId).passes = thousandth(at(p.itemId).passes + p.qty); });
    return out;
  }
  /** All units that belong to the store: on the shelf, on loan and on a tool pass. TBD stays TBD. */
  function total(tool, out) { const o = out[tool.itemId] || { loans: 0, passes: 0 }; return tool.qty === C.TBD ? C.TBD : thousandth(tool.qty + o.loans + o.passes); }

  // ---------------------------------------------------------------- Quotes
  /** The lowest vendor rate of a quote: { rate, vendor (0 to 2) }. Without a vendor rate it is the unit price of the item, vendor -1. */
  function lowest(quote, tool) {
    let best = null;
    ((quote && quote.vendorRates) || []).forEach(function (v, i) { if (v && typeof v.rate === 'number' && v.rate > 0 && (!best || v.rate < best.rate)) best = { rate: v.rate, vendor: i }; });
    if (!best && tool && typeof tool.unitPrice === 'number' && tool.unitPrice > 0) best = { rate: tool.unitPrice, vendor: -1 };
    return best;
  }
  /** One line of the comparison. A TBD item has the quantity TBD and no amounts. */
  function quoteLine(tool, quote, out) {
    const low = lowest(quote, tool), gst = quote && typeof quote.gst === 'number' ? quote.gst : GST, tbd = tool.qty === C.TBD;
    const qty = tbd ? C.TBD : quote && typeof quote.qty === 'number' ? quote.qty : total(tool, out);
    const amount = tbd || !low ? null : paise(qty * low.rate), tax = amount === null ? null : paise(amount * gst / 100);
    return { qty: qty, low: low, gst: gst, amount: amount, tax: tax, landed: amount === null ? null : paise(amount + tax) };
  }
  /** Adds the lines. tbd: lines left out because the count is not known. noRate: lines without any rate. */
  function quoteTotals(lines) {
    const t = { amount: 0, tax: 0, landed: 0, tbd: 0, noRate: 0, lines: lines.length };
    lines.forEach(function (l) { if (l.qty === C.TBD) t.tbd++; else if (l.amount === null) t.noRate++; else { t.amount = paise(t.amount + l.amount); t.tax = paise(t.tax + l.tax); t.landed = paise(t.landed + l.landed); } });
    return t;
  }

  // ---------------------------------------------------------------- Hire
  /** Days are counted with the first and the last day. percent: the share of the purchase price at which buying is advised. */
  function hire(rental, price, percent, today) {
    const end = rental.hireEnd && rental.hireEnd < today ? rental.hireEnd : today, qty = rental.qty || 1;
    const days = !rental.hireStart ? 0 : rental.hireStart > end ? 0 : Math.round((Date.parse(end) - Date.parse(rental.hireStart)) / 86400000) + 1;
    const cost = paise((rental.hireRate || 0) * qty * days), buy = price ? paise(price * qty) : null, share = buy ? cost / buy * 100 : null;
    return { days: days, cost: cost, buy: buy, share: share, advice: share === null ? '' : share >= percent ? 'BUY NOW' : 'RENT OK' };
  }

  // ---------------------------------------------------------------- Reorder and kits
  /** Suggested order: up to twice the reorder level. */
  function toOrder(tool) { return Math.max(1, Math.ceil(2 * tool.minPar - tool.qty)); }

  // ---------------------------------------------------------------- What must be bought. Needed, less what the store owns, less what is asked for already.
  const ASKED = ['Open', 'Enquiry', 'Ordered', 'Part received'];
  /** What is still to come of one purchase requirement. */
  function toCome(r) { return ASKED.indexOf(r.status) === -1 ? 0 : Math.max(0, thousandth(r.qty - (r.received || 0))); }
  /** { item code: what is asked for and has not come } */
  function asked(list) { const m = {}; list.forEach(function (r) { const n = toCome(r); if (n) m[r.itemId] = thousandth((m[r.itemId] || 0) + n); }); return m; }
  /**
   * One item: { have: all units, need, asked, buy, reason, state, why }.
   * buy is null when it cannot be known: why says 'count' (nobody has entered the stock of the item) or 'need' (nobody has entered how many are needed). It is never guessed, and TBD is never taken as 0.
   * Every item starts with stock 0. Until somebody has entered the real stock, that 0 is not a shortage and nothing is worked out from it.
   * Without a needed quantity the reorder level decides, as in the reorder list.
   * state: tbd, list (stock not entered yet), none (nothing on the shelf), part (fewer than needed), full, or have (on the shelf, but the need is not known).
   */
  function requirement(tool, out, askedFor) {
    const have = total(tool, out), known = typeof tool.needQty === 'number', on = (askedFor || {})[tool.itemId] || 0, x = { have: have, need: known ? tool.needQty : tool.needQty === C.TBD ? C.TBD : '', asked: on, buy: null, reason: '', state: 'tbd', why: 'count' };
    if (have === C.TBD) return x;
    if (!C.entered(tool)) { x.state = 'list'; return x; }
    const missing = known ? thousandth(tool.needQty - have) : C.lowStock(tool) ? toOrder(tool) : null;
    x.state = tool.qty === 0 ? 'none' : !known ? 'have' : missing > 0 ? 'part' : 'full';
    x.why = missing === null ? 'need' : ''; if (missing === null) return x;
    x.buy = Math.max(0, thousandth(missing - on)); if (x.buy) x.reason = tool.qty === 0 ? 'Zero stock' : known ? 'Partial stock' : 'Low stock';
    return x;
  }
  const KITS = [['Rigging Crew Kit', ['shackle', 'sling', 'chain block', 'lever hoist', 'eyebolt']], ['TIG Welding Kit', ['welding', 'tig', 'wig', 'electrode', 'grinder']], ['Torque and Alignment Kit', ['torque', 'dial', 'spirit level', 'feeler', 'caliper']], ['Electrical Kit', ['vde', 'insulated', 'multimeter', 'clamp meter', 'cable']]];
  const KIT_MOST = 6;

  // ---------------------------------------------------------------- The catalogue file of the older portal
  /** Turns { tools: [], hseGaps: [], loans: [] } into records of the present tables. The quantity of the list is what the site needs, and a blank one becomes TBD. The stock of every item starts at 0 (the owner, 26 Dec 2026). Returns { tables, loans: open loans that hold only a name } */
  function fromCatalogue(file) {
    const s = function (v) { return v === null || v === undefined ? '' : String(v).trim(); }, n = function (v) { return s(v) === '' || !isFinite(Number(v)) ? '' : Number(v); }, unit = function (v) { const u = s(v).toUpperCase(); return u === 'PR' || u === 'PAIRS' ? 'PAIR' : u || 'EA'; }, date = function (v) { return /^\d{4}-\d{2}-\d{2}/.test(s(v)) ? s(v).slice(0, 10) : ''; };
    const quotes = [], tools = (file.tools || []).map(function (t) {
      const rates = ['vendorA', 'vendorB', 'vendorC'].map(function (k, i) { return { name: 'Vendor ' + 'ABC'[i], rate: n(t[k]), date: '' }; });
      if (rates.some(function (r) { return r.rate !== ''; })) quotes.push({ itemId: s(t.id).toUpperCase(), vendorRates: rates, gst: n(t.gstPct) === '' ? GST : n(t.gstPct) });
      return { itemId: s(t.id).toUpperCase(), category: s(t.cat), name: s(t.name), spec: s(t.spec), uom: unit(t.uom), qty: 0, needQty: n(t.qty) === '' ? C.TBD : n(t.qty),
        bin: s(t.bin), minPar: n(t.minPar) !== '' ? n(t.minPar) : s(t.cat) === 'Consumables & Chemicals' ? 10 : '', hsn: s(t.hsn), unitPrice: n(t.unitPrice),
        buyOrRent: /rent/i.test(s(t.buyRent)) ? 'Rent' : 'Buy', certRequired: t.certReq === true, certNo: s(t.certNo), agency: s(t.agency), certDueDate: date(t.certDueDate), certLink: /^https:\/\//.test(s(t.certLink)) ? s(t.certLink) : '', notes: s(t.notes), specStatus: D.SPEC_STATES.indexOf(s(t.specStatus)) === -1 ? '' : s(t.specStatus), searchWords: s(t.kw), status: 'Active' };
    });
    const gaps = (file.hseGaps || []).map(function (g) { return { gapItem: s(g.item), qty: n(g.qty) || 10, area: s(g.area), spec: s(g.spec), uom: unit(g.uom), trigger: s(g.trigger), priority: s(g.priority), promoted: '', status: 'Open' }; });
    const kits = KITS.map(function (k) { return { name: k[0], kitItems: tools.filter(function (t) { const text = (t.name + ' ' + t.spec).toLowerCase(); return t.needQty !== C.TBD && C.certState(t) !== 'expired' && k[1].some(function (w) { return text.indexOf(w) !== -1; }); }).slice(0, 40).map(function (t) { return t.itemId; }), status: 'Active' }; }).filter(function (k) { return k.kitItems.length; });
    return { tables: { HSE_Gaps: gaps, Tools: tools, Quotes: quotes, Kits: kits }, loans: (file.loans || []).filter(function (l) { return l && !l.returned; }).map(function (l) { return { itemId: s(l.toolId), qty: n(l.qty), person: s(l.person), site: s(l.site), due: date(l.due) }; }) };
  }

  const K = { GST: GST, RENT_PERCENT: RENT_PERCENT, ON_THE_WAY: ON_THE_WAY, KIT_MOST: KIT_MOST, outside: outside, total: total, lowest: lowest, quoteLine: quoteLine, quoteTotals: quoteTotals, hire: hire, toOrder: toOrder, ASKED: ASKED, toCome: toCome, asked: asked, requirement: requirement, fromCatalogue: fromCatalogue, paise: paise };
  if (typeof module === 'object' && module.exports) module.exports = K;
  root.BALSONS_STOCK = K;
})(typeof globalThis === 'object' ? globalThis : this);
