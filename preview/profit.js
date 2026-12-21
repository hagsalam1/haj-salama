/* Profits are based on the recorded unit cost, never today's item cost. */
(function (root) {
  'use strict';
  // The legacy program writes 590 on lines for many different items, including
  // items that have different recorded costs on other lines. Treat it as a placeholder.
  const PLACEHOLDER_PRICE_BUY = 590;
  const MIN_GROUP_LINES = 5;
  const MIN_GROUP_COVERAGE = 0.75;
  function number(v) {
    return (typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(Number(v)) ? Number(v) : null;
  }
  function date(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
    const t = Date.parse(v+'T00:00:00Z');
    return Number.isFinite(t) && new Date(t).toISOString().slice(0,10) === v ? v : '';
  }
  function bucket(code,name) {
    return {code,name,lines:0,valid:0,placeholder:0,missing:0,badValue:0,value:0,coveredValue:0,netRevenue:0,cost:0};
  }
  function update(r, l, sign) {
    r.lines++;
    const amount = number(l.line_total), qty = number(l.qty), cost = number(l.price_buy);
    if (amount !== null) r.value += Math.abs(amount);
    if (amount === null || amount < 0 || qty === null || qty <= 0) { r.badValue++; return; }
    if (cost === PLACEHOLDER_PRICE_BUY) { r.placeholder++; return; }
    if (cost === null || cost <= 0) { r.missing++; return; }
    r.valid++;
    r.coveredValue += amount;
    r.netRevenue += sign * amount;
    r.cost += sign * qty * cost;
  }
  function group(map, key, name) {
    key = key == null ? '' : String(key);
    if (!map.has(key)) map.set(key, bucket(key,name || key || 'بلا كود مسجل'));
    return map.get(key);
  }
  function coverage(r) { return r.value > 0 && !r.badValue ? r.coveredValue/r.value : null; }
  function reason(r, grouped) {
    if (!r.valid) return 'مفيش سطور بتكلفة صالحة.';
    if (coverage(r) === null) return 'قيمة المبيعات والمرتجعات غير مكتملة.';
    if (grouped && r.valid < MIN_GROUP_LINES) return 'أقل من '+MIN_GROUP_LINES+' سطور بتكلفة صالحة.';
    if (grouped && coverage(r) < MIN_GROUP_COVERAGE) return 'التغطية أقل من '+Math.round(100*MIN_GROUP_COVERAGE)+'% من القيمة.';
    return '';
  }
  function calculate(invoices, cutoff) {
    cutoff = date(cutoff);
    const total=bucket('',''), byItem=new Map(), byCustomer=new Map();
    const out={total, byItem:[], byCustomer:[], from:'', to:cutoff, future:0, badDate:0, otherKind:0, returns:0};
    if (!cutoff) return out;
    for (const inv of invoices || []) {
      if (!Array.isArray(inv.lines)) continue;
      const d=date(inv.date);
      if (!d) { out.badDate += inv.lines.length; continue; }
      if (d>cutoff) { out.future += inv.lines.length; continue; }
      /* الفترة المختارة من مركز التقارير بتحكم الربحية كمان. */
      if (root.HSBI_PERIOD && !root.HSBI_PERIOD.includes(d)) { out.outOfPeriod=(out.outOfPeriod||0)+inv.lines.length; continue; }
      if (inv.kind !== 'sale' && inv.kind !== 'saleback') { out.otherKind += inv.lines.length; continue; }
      if (!inv.lines.length) continue;
      if (!out.from || d<out.from) out.from=d;
      const sign=inv.kind==='saleback'?-1:1;
      if (sign===-1) out.returns+=inv.lines.length;
      const customer=group(byCustomer,inv.customer_code,inv.customer_name);
      for (const l of inv.lines) {
        const item=group(byItem,l.item_code,l.item_name);
        update(total,l,sign); update(customer,l,sign); update(item,l,sign);
      }
    }
    const sort=(a,b)=>b.value-a.value || a.code.localeCompare(b.code);
    out.byItem=[...byItem.values()].sort(sort);
    out.byCustomer=[...byCustomer.values()].sort(sort);
    return out;
  }
  root.HSBI_PROFIT={calculate, coverage, reason, MIN_GROUP_LINES, MIN_GROUP_COVERAGE, PLACEHOLDER_PRICE_BUY};
})(typeof window==='undefined'?module.exports:window);
