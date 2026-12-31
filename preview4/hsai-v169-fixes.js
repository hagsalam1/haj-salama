/* ============================================================================
   hsai-v169-fixes.js — إصلاحات v169 (وحدات القياس · قيمة المخزون · مصدر واحد
   للربح · الأسعار المطبوعة · قيمة كل صنف في المخزون)

   القاعدة الحاكمة في الملف ده:
   - التحويل بين الوحدات من **بطاقة الصنف** بس (pack / unit1 / unit2).
   - معامل مش موجود → مفيش تحويل، والسطر بيتسجل «من غير تحويل» بالعد.
   - وحدة غامضة (البطاقة فيها معامل والمصدر بيرجّع كمية أساسية مختلفة) → **مفيش
     تحويل ومفيش تخمين**: السطر بيتسجل في قائمة منفصلة بعدده وقيمته، والتكلفة
     بتتحسب بسعر وحدته المسجّلة زي ما هي، والرقم بيتعلم «غير مكتمل».
   - «غير متاح» عمره ما يتحوّل صفر أو تقدير.
   - رقم واحد لكل حاجة: كل الشاشات بتقرأ من هنا.
   ========================================================================== */
(function (root) {
  'use strict';
  var V = 'v169';

  function D() { try { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || root.HSBI_LAST_RAW || {}; } catch (e) { return {}; } }
  function extOf() {
    var d = D() || {};
    var e = d.ext || {};
    if (!e || !e.invoice_lines || !((e.invoice_lines.sale || []).length || (e.invoice_lines.buy || []).length)) {
      var r = root.HSBI_LAST_RAW && root.HSBI_LAST_RAW.ext;
      if (r && r.invoice_lines) e = r;
    }
    return e || {};
  }
  function num(v) { var x = Number(v); return isFinite(x) ? x : 0; }
  function nn(v) { if (v == null || v === '') return null; var x = Number(v); return isFinite(x) ? x : null; }
  function r2(v) { return Math.round(v * 100) / 100; }
  /* v257: money كانت معرّفة جوّه install() بس، وnoteHtml() بقت بتنادي عليها من
     سكوب الـIIFE → ReferenceError كان بيتاكل في catch فاضي والملاحظة تختفي في صمت. */
  function money(v) {
    if (v == null || !isFinite(Number(v))) return 'غير متاح';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function pad(t) { var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(t || '')); return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : ''; }
  function lineDate(r) { var t = String((r && r.date) || '').trim().replace(/\//g, '-'); return /^\d{4}-\d{1,2}-\d{1,2}/.test(t) ? t : ''; }

  /* ---------- 1) بطاقة الصنف: وحدة أساسية + وحدة كبيرة + معامل التحويل ---------- */
  var __catRef = null, __cat = null;
  function catalog() {
    var e = extOf();
    var ip = Array.isArray(e.item_prices) ? e.item_prices : [];
    if (__cat && __catRef === ip) return __cat;
    var m = {}, byCode = {};
    ip.forEach(function (x) {
      if (!x || x.code == null) return;
      var k = String(x.code).trim(); if (!k) return;
      var pk = nn(x.pack);
      var piece = nn(x.buy_piece), carton = nn(x.buy_carton);
      var o = {
        code: k, name: String(x.name || ''), category: String(x.category || ''),
        unit1: String(x.unit1 || '').trim(), unit2: String(x.unit2 || '').trim(),
        pack: (pk != null && pk > 1) ? pk : null,
        buy_piece: piece, buy_carton: carton,
        sell_piece: nn(x.sell_piece), sell_carton: nn(x.sell_carton),
        opening: nn(x.opening),
        /* نفس تعريف كتالوج المنصة القديم: سعر القطعة، ولو مش موجود سعر الكرتونة. */
        cost: (piece != null ? piece : carton)
      };
      m[k] = o; byCode[k] = o;
    });
    /* لو المستخرج مفيهوش بطاقات، بنقع على الأصناف المحمّلة (بلا معامل). */
    if (!Object.keys(m).length) {
      ((D() || {}).items || []).forEach(function (it) {
        if (!it || it.code == null) return;
        var k = String(it.code).trim(); if (!k) return;
        m[k] = { code: k, name: String(it.name || ''), unit1: String(it.unit || '').trim(), unit2: '', pack: null,
          buy_piece: nn(it.cost), buy_carton: null, sell_piece: nn(it.price), sell_carton: null, opening: nn(it.qty), cost: nn(it.cost) };
      });
    }
    __catRef = ip; __cat = m; return m;
  }
  function isCartonUnit(u) { return /كرتون|كرتونه|كرتونة|شنطة|شنطه|شنطه|بوكس|كيس|شكارة|شكاره|carton|box/i.test(String(u || '')); }
  function isNumericUnit(u) { var s = String(u == null ? '' : u).trim(); return !!s && /^[\d\s.,\-\/]+$/.test(s); }

  /* ---------- 2) تصنيف سطر واحد: كمية أساسية + أساس التحويل ---------- */
  /* basis: base (وحدة أساسية) · pack (اتحوّل بمعامل البطاقة) · nopack (كرتونة بلا
     معامل — مفيش تحويل) · ambiguous (غامض — مفيش تحويل) · nounit (وحدة فاضية) */
  function classify(r, c) {
    var q = num(r && r.qty);
    var qb = (r && r.qty_base != null && isFinite(Number(r.qty_base))) ? Number(r.qty_base) : null;
    var u = String((r && r.unit) == null ? '' : r.unit).trim();
    if (!q) return { qty: 0, basis: 'zero', unit: u, pack: null, qtySource: qb };
    if (q < 0) return { qty: q, basis: 'negative', unit: u, pack: null, qtySource: qb };
    if (!u) return { qty: q, basis: 'nounit', unit: u, pack: null, qtySource: qb };
    if (!isCartonUnit(u)) return { qty: q, basis: 'base', unit: u, pack: null, qtySource: qb };
    var pk = c ? c.pack : null;
    if (pk == null) return { qty: q, basis: 'nopack', unit: u, pack: null, qtySource: qb };
    if (qb == null || Math.abs(qb / q - pk) <= 0.02) return { qty: q * pk, basis: 'pack', unit: u, pack: pk, qtySource: qb };
    return { qty: q, basis: 'ambiguous', unit: u, pack: pk, qtySource: qb };
  }

  /* ---------- 3) تحليل الأصناف: مصدر واحد للأرقام ---------- */
  var __aRef = null, __aVal = null;
  var __sbRef = null, __sbVal = null;
  function _arrSig(arr) { return Array.isArray(arr) ? arr.length : 0; }
  function _linesSig(L, ip, extra) {
    return (L.sale ? 'S' + _arrSig(L.sale) : 'S0') + '|' +
      (L.returns ? 'R' + _arrSig(L.returns) : 'R0') + '|' +
      (L.buy ? 'B' + _arrSig(L.buy) : 'B0') + '|' +
      (L.opening ? 'O' + _arrSig(L.opening) : 'O0') + '|' +
      'I' + _arrSig(ip) + '|' + (extra || '');
  }
  function analyze(opts) {
    opts = opts || {};
    var staleDays = Number(opts.staleDays) > 0 ? Number(opts.staleDays) : 180;
    var e = extOf();
    var L = e.invoice_lines || {};
    var ip = Array.isArray(e.item_prices) ? e.item_prices : [];
    var aKey = _linesSig(L, ip, staleDays);
    if (__aVal && __aRef && __aRef.key === aKey && __aRef.sale === L.sale && __aRef.ret === L.returns && __aRef.buy === L.buy && __aRef.open === L.opening && __aRef.ip === ip) {
      return __aVal;
    }
    var cat = catalog();
    var catList = Object.keys(cat).map(function (k) { return cat[k]; });
    var by = {}, salesValue = 0, costValue = 0, costStrict = 0, noCostLines = 0, lines = 0, refDate = '';
    var st = { convertedLines: 0, noPackLines: 0, ambiguousLines: 0, ambiguousSales: 0, ambiguousCostBase: 0, ambiguousCostQtyBase: 0, nounitLines: 0, baseLines: 0, ambiguousItems: {} };

    function put(r, sign) {
      if (!r) return;
      var code = String(r.item_code == null ? '' : r.item_code).trim();
      var q = num(r.qty);
      if (!code || !q) return;
      lines++;
      var price = num(r.price);
      var total = (r.total != null && isFinite(Number(r.total))) ? num(r.total) : q * price;
      var c = cat[code];
      var uc = (c && c.cost != null) ? c.cost : null;
      var cls = classify(r, c);
      var o = by[code] || (by[code] = {
        code: code, name: r.item_name || (c && c.name) || code,
        unit: (c && c.unit1) || String(r.unit || '').trim() || 'بدون وحدة',
        qty: 0, qtyRaw: 0, value: 0, cost: 0, profit: 0, hasCost: true, lastSale: '', soldQty: 0,
        inCatalog: !!c, mixedUnit: false, ambiguousQty: 0, unitsSeen: {}
      });
      o.qty += sign * cls.qty;
      o.qtyRaw += sign * q;
      o.value += sign * total;
      if (cls.basis === 'pack') st.convertedLines++;
      else if (cls.basis === 'nopack') st.noPackLines++;
      else if (cls.basis === 'base') st.baseLines++;
      else if (cls.basis === 'nounit') st.nounitLines++;
      else if (cls.basis === 'ambiguous') {
        st.ambiguousLines++;
        st.ambiguousSales += sign * total;
        o.ambiguousQty += sign * cls.qty;
        st.ambiguousItems[code] = 1;
      }
      if (sign > 0 && cls.unit) o.unitsSeen[cls.unit] = (o.unitsSeen[cls.unit] || 0) + 1;
      if (uc == null) { o.hasCost = false; if (sign > 0) noCostLines++; }
      else {
        var lc = sign * cls.qty * uc;
        o.cost += lc;
        costValue += lc;
        if (cls.basis !== 'ambiguous') costStrict += lc;
        else { st.ambiguousCostBase += lc; st.ambiguousCostQtyBase += sign * (cls.qtySource != null ? cls.qtySource : q) * uc; }
      }
      if (sign > 0) {
        o.soldQty += cls.qty;
        var dd = pad(lineDate(r));
        if (dd && dd > o.lastSale) o.lastSale = dd;
        if (dd && dd > refDate) refDate = dd;
      }
      salesValue += sign * total;
    }
    (L.sale || []).forEach(function (r) { put(r, 1); });
    (L.returns || []).forEach(function (r) { put(r, -1); });

    var all = Object.keys(by).map(function (k) {
      var o = by[k];
      var un = Object.keys(o.unitsSeen);
      o.mixedUnit = un.length > 1;
      o.value = r2(o.value); o.cost = r2(o.cost);
      o.profit = o.hasCost ? r2(o.value - o.cost) : null;
      o.margin = (o.hasCost && o.value) ? Math.round((o.value - o.cost) / o.value * 10000) / 100 : null;
      o.qty = r3(o.qty); o.qtyRaw = r3(o.qtyRaw); o.soldQty = r3(o.soldQty); o.ambiguousQty = r3(o.ambiguousQty);
      return o;
    });

    /* الأرصدة الحالية للأصناف (للراكد والناقص) */
    var bal = {}, balOk = false;
    try {
      var b = root.HSBI_STOCK ? root.HSBI_STOCK.balances() : null;
      if (b && b.ok) { balOk = true; (b.rows || []).forEach(function (x) { bal[String(x.code == null ? '' : x.code).trim()] = num(x.qty); }); }
    } catch (err) { balOk = false; }

    var sold = all.filter(function (o) { return o.soldQty > 0; });
    var neverSold = catList.filter(function (i) { return i && i.code != null && !by[String(i.code).trim()]; }).length;
    var notInCatalog = all.filter(function (o) { return !o.inCatalog; }).length;
    var topQty = sold.slice().sort(function (a, b2) { return b2.qty - a.qty; }).slice(0, 20);
    var topValue = sold.slice().sort(function (a, b2) { return b2.value - a.value; }).slice(0, 20);
    var topProfit = all.filter(function (o) { return o.profit != null; }).sort(function (a, b2) { return b2.profit - a.profit; }).slice(0, 20);
    var losers = all.filter(function (o) { return o.profit != null && o.profit < 0; }).sort(function (a, b2) { return a.profit - b2.profit; }).slice(0, 20);

    function daysSince(d) {
      if (!d || !refDate) return null;
      var a = Date.parse(d + 'T00:00:00Z'), b2 = Date.parse(refDate + 'T00:00:00Z');
      if (!isFinite(a) || !isFinite(b2)) return null;
      return Math.round((b2 - a) / 86400000);
    }
    var stockRows = catList.map(function (i) {
      var k = String(i.code == null ? '' : i.code).trim();
      var q = (k in bal) ? bal[k] : (i.opening != null ? num(i.opening) : null);
      var o = by[k] || null;
      return { code: k, name: i.name || k, unit: i.unit1 || 'بدون وحدة', qty: q, lastSale: o ? o.lastSale : '', soldQty: o ? o.soldQty : 0, days: o ? daysSince(o.lastSale) : null };
    });
    var stagnant = stockRows.filter(function (r) { return r.qty > 0 ? (r.days == null ? true : r.days >= staleDays) : false; }).sort(function (a, b2) { return b2.qty - a.qty; });
    var zeroStock = stockRows.filter(function (r) { return r.qty != null && Math.abs(r.qty) < 0.0001; });
    var negative = stockRows.filter(function (r) { return r.qty != null && r.qty < -0.0001; });
    var profitSum = all.reduce(function (a, o) { return a + (o.profit == null ? 0 : o.profit); }, 0);

    var costComplete = (st.ambiguousLines === 0 && noCostLines === 0);
    var res = {
      version: V,
      lines: lines, items: catList.length, soldCount: sold.length, neverSold: neverSold, notInCatalog: notInCatalog,
      salesValue: r2(salesValue), cost: r2(costValue), profit: r2(salesValue - costValue),
      margin: salesValue ? Math.round((salesValue - costValue) / salesValue * 10000) / 100 : null,
      /* سيناريوهان معلنان: المتحفظ (الغامض من غير تحويل) والصرامة (الغامض مستبعد) */
      costStrict: r2(costStrict), profitStrict: r2(salesValue - costStrict),
      marginStrict: salesValue ? Math.round((salesValue - costStrict) / salesValue * 10000) / 100 : null,
      costComplete: costComplete,
      noCostLines: noCostLines, refDate: refDate, staleDays: staleDays,
      convertedLines: st.convertedLines, noPackLines: st.noPackLines, baseLines: st.baseLines,
      nounitLines: st.nounitLines, ambiguousLines: st.ambiguousLines, ambiguousItemsCount: Object.keys(st.ambiguousItems).length,
      ambiguousSales: r2(st.ambiguousSales), ambiguousCostBase: r2(st.ambiguousCostBase), ambiguousCostQtyBase: r2(st.ambiguousCostQtyBase),
      coveragePct: lines ? Math.round((st.convertedLines + st.baseLines + st.noPackLines + st.nounitLines) / lines * 1000) / 10 : null,
      topQty: topQty, topValue: topValue, topProfit: topProfit, losers: losers,
      stagnant: stagnant, stagnantCount: stagnant.length, zeroStock: zeroStock,
      zeroSoldBefore: zeroStock.filter(function (r) { return r.soldQty > 0; }), negative: negative,
      profitSum: r2(profitSum), balOk: balOk, all: all
    };
    __aRef = { key: aKey, sale: L.sale, ret: L.returns, buy: L.buy, open: L.opening, ip: ip };
    __aVal = res;
    return res;
  }

  /* ---------- 4) المخزون: الكمية الحالية بالوحدة الأساسية + قيمة كل صنف ---------- */
  function stockBalances() {
    var e = extOf();
    var L = e.invoice_lines || {};
    var ip = Array.isArray(e.item_prices) ? e.item_prices : [];
    var sKey = _linesSig(L, ip, '');
    if (__sbVal && __sbRef && __sbRef.key === sKey && __sbRef.sale === L.sale && __sbRef.ret === L.returns && __sbRef.buy === L.buy && __sbRef.open === L.opening && __sbRef.ip === ip) {
      return __sbVal;
    }
    var cat = catalog();
    var acc = {}, stat = { converted: 0, nopack: 0, ambiguous: 0, nounit: 0, ambiguousItems: {} };
    function add(r, sign, group) {
      if (!r) return;
      var code = String(r.item_code == null ? '' : r.item_code).trim();
      if (!code) return;
      var c = cat[code] || null;
      var cls = classify(r, c);
      if (!cls.qty) return;
      if (cls.basis === 'pack') stat.converted++;
      else if (cls.basis === 'nopack') stat.nopack++;
      else if (cls.basis === 'nounit') stat.nounit++;
      else if (cls.basis === 'ambiguous') { stat.ambiguous++; stat.ambiguousItems[code] = 1; }
      var o = acc[code] || (acc[code] = { code: code, name: (c && c.name) || r.item_name || ('صنف ' + code), unit: (c && c.unit1) || String(r.unit || '').trim(), opening: 0, buy: 0, sale: 0, ret: 0, qty: 0 });
      var d = sign * cls.qty;
      o.qty += d;
      if (group === 'opening') o.opening += d;
      else if (group === 'buy') o.buy += d;
      else if (group === 'sale') o.sale += d;
      else o.ret += d;
    }
    (L.opening || []).forEach(function (r) { add(r, 1, 'opening'); });
    (L.buy || []).forEach(function (r) { add(r, 1, 'buy'); });
    (L.sale || []).forEach(function (r) { add(r, -1, 'sale'); });
    (L.returns || []).forEach(function (r) { var t = String(r.statement || r.type_raw || ''); add(r, /buy|شراء/i.test(t) ? -1 : 1, 'ret'); });

    var rows = [], tot = { value: 0, valued: 0, noPrice: 0, negCount: 0, negValue: 0, negQty: 0, posValue: 0, qty: 0 };
    Object.keys(acc).forEach(function (k) {
      var o = acc[k], c = cat[k] || null;
      var q = r3(o.qty);
      var unitCost = c && c.cost != null ? c.cost : null;
      var value = unitCost != null ? r2(q * unitCost) : null;
      var row = {
        code: o.code, name: o.name, unit: o.unit || 'بدون وحدة', store: '',
        qty: q, opening: r3(o.opening), buy: r3(o.buy), sale: r3(o.sale), ret: r3(o.ret),
        cost: unitCost, value: value, unitKnown: !!unitCost
      };
      if (value == null) tot.noPrice++;
      else { tot.valued++; tot.value += value; }
      if (q < -0.0001) { tot.negCount++; tot.negQty += q; if (value != null) tot.negValue += value; }
      else if (value != null) tot.posValue += value;
      tot.qty += q;
      rows.push(row);
    });
    rows.sort(function (a, b) { return (b.value || 0) - (a.value || 0); });
    var sbRes = {
      ok: true, rows: rows, count: rows.length,
      totals: {
        value: r2(tot.posValue), positiveValue: r2(tot.posValue), negativeValue: r2(tot.negValue), netValue: r2(tot.value),
        valuedItems: tot.valued, noPriceItems: tot.noPrice, negativeItems: tot.negCount, negativeQty: r3(tot.negQty)
      },
      lines: stat, source: 'movement+item_card',
      note: 'الرصيد = افتتاحي + مشتريات − مبيعات + مرتجع بيع − مرتجع شراء، كله بالوحدة الأساسية بعد تحويل سطور الكرتونة بمعامل بطاقة الصنف. القيمة = الرصيد × سعر شراء الوحدة الأساسية.'
    };
    __sbRef = { key: sKey, sale: L.sale, ret: L.returns, buy: L.buy, open: L.opening, ip: ip };
    __sbVal = sbRes;
    return sbRes;
  }

  /* ---------- 4ب) سيناريوهات التصنيف: نفس البيانات بثلاث قواعد تحويل ----------
     الرقم المعلن هو القاعدة المتفق عليها (معامل البطاقة عند وحدة الكرتونة).
     السيناريوهان التانيان بيتعرضوا جنبه لأن التصنيف نفسه لسه محتاج قرار المالك:
     في سطور كتير الوحدة في الفاتورة مش مطابقة لاسم وحدة البطاقة. */
  function nu(u) { return String(u == null ? '' : u).trim().replace(/ة$/, 'ه').replace(/\s+/g, ' '); }
  function scenario(rule) {
    var e = extOf(), L = e.invoice_lines || {}, cat = catalog();
    var sales = 0, cost = 0, conv = 0, amb = 0, unknown = 0;
    function put(r, sign) {
      if (!r) return;
      var k = String(r.item_code == null ? '' : r.item_code).trim();
      var q = num(r.qty); if (!k || !q) return;
      var c = cat[k]; var uc = (c && c.cost != null) ? c.cost : null;
      var total = (r.total != null && isFinite(Number(r.total))) ? num(r.total) : q * num(r.price);
      sales += sign * total;
      if (uc == null) return;
      var qb = (r.qty_base != null && isFinite(Number(r.qty_base))) ? Number(r.qty_base) : null;
      var u = String(r.unit == null ? '' : r.unit).trim();
      var dq = q;
      if (rule === 'qtybase') { dq = (qb != null ? qb : q); if (qb != null) conv++; }
      else if (rule === 'card') {
        if (c.unit2 && c.pack && nu(u) === nu(c.unit2)) { dq = q * c.pack; conv++; }
        else if (c.unit1 && nu(u) === nu(c.unit1)) { /* أساسية */ }
        else unknown++;
      } else { /* agreed */
        if (!u) { /* بدون وحدة */ }
        else if (!isCartonUnit(u)) { /* أساسية */ }
        else if (c.pack == null) { /* بلا معامل */ }
        else if (qb == null || Math.abs(qb / q - c.pack) <= 0.02) { dq = q * c.pack; conv++; }
        else amb++;
      }
      cost += sign * dq * uc;
    }
    (L.sale || []).forEach(function (r) { put(r, 1); });
    (L.returns || []).forEach(function (r) { put(r, -1); });
    return { rule: rule, sales: r2(sales), cost: r2(cost), profit: r2(sales - cost), margin: sales ? Math.round((sales - cost) / sales * 10000) / 100 : null, converted: conv, ambiguous: amb, unknownUnit: unknown };
  }
  function scenarios() {
    return { agreed: scenario('agreed'), cardUnit: scenario('card'), qtyBase: scenario('qtybase') };
  }

  /* ---------- 4ج) الأرقام من رؤوس الفواتير (المؤشر المعتمد) — للمقارنة المعلنة ---------- */
  function headsSales() {
    var d = D() || {};
    var ex = null;
    try { ex = (root.HSX && root.HSX._exclMerged) ? root.HSX._exclMerged() : null; } catch (e) { ex = null; }
    var xS = {};
    ((ex && ex.sales) || []).forEach(function (k) { xS[String(k)] = 1; });
    var seen = {}, gross = 0, disc = 0, ret = 0, n = 0, retN = 0;
    ((d.invoices) || []).forEach(function (v) {
      if (!v) return;
      var kind = String(v.kind || 'sale');
      if (kind !== 'sale' && kind !== 'saleback') return;
      var no = String(v.number == null ? '' : v.number).trim();
      var stmt = String(v.statement || '').trim();
      if (no === 'سداد نقدي' || no === 'رصيد سابق' || stmt === 'سداد نقدي' || stmt === 'رصيد سابق' || v.is_opening_row) return;
      if (xS[no]) return;
      if (kind === 'sale') { if (seen[no]) return; seen[no] = 1; gross += num(v.total); disc += num(v.discount); n++; }
      else { ret += num(v.total) - num(v.discount); retN++; }
    });
    /* v406 — الفواتير المستقبلية: محسوبة في salesTotal ومش في الإجمالي المعتمد هنا.
       بنعدّها من نفس المصدر عشان سطر التفسير يبقى برقم حقيقي مش تخمين. */
    var futN = 0, futGross = 0;
    try {
      var __seenF = {};
      ((d.futureInvoices) || []).forEach(function (v) {
        if (!v || String(v.kind || 'sale') !== 'sale') return;
        var no2 = String(v.number == null ? '' : v.number).trim();
        var stmt2 = String(v.statement || '').trim();
        if (no2 === 'سداد نقدي' || no2 === 'رصيد سابق' || stmt2 === 'سداد نقدي' || stmt2 === 'رصيد سابق' || v.is_opening_row) return;
        if (xS[no2] || __seenF[no2]) return;
        __seenF[no2] = 1;
        futGross += (num(v.total) || 0) - (num(v.discount) || 0);
        futN++;
      });
    } catch (eF) { }
    return { gross: r2(gross - disc), returns: r2(ret), returnsCount: retN, net: r2(gross - disc - ret), count: n, futureN: futN, futureGross: r2(futGross) };
  }

  /* ---------- 4د) الملاحظات اللي كلها أرقام (P6) ----------
     freeText في core بيقفّل أي خانة قيمتها رقم صافي (/^\d+$/), فالملاحظات
     اللي كلها رقم (2020 · 3000 · 5000) كانت بتضيع. عمود الملاحظة نفسه (سلوت 8
     في رأس الفاتورة) معروف من الملف، فبنكمّل الناقص منه بس — من غير ما نلمس
     أي ملاحظة ظاهرة. */
  var __notesSig = '';
  function fillNumericNotes() {
    try {
      var d = D() || {};
      var e = extOf();
      var sH = e.sale_invoices || [], bH = e.buy_invoices || [], invs = d.invoices || [];
      if (!sH.length && !bH.length) return 0;
      var sig = sH.length + '|' + bH.length + '|' + invs.length + '|' + String((d.meta && (d.meta.filename || d.meta.source || '')) || '');
      if (sig === __notesSig && d.__notesFilledRef === invs) return d.meta && d.meta.numeric_notes_filled || 0;
      var heads = [].concat(sH, bH);
      if (!heads.length) return 0;
      var map = {};
      heads.forEach(function (h) {
        if (!h || h.number == null) return;
        var kd = String(h.type || '');
        var kind = /back|مرتجع/i.test(kd) ? 'saleback' : (/payment|buy/i.test(kd) ? 'purchase' : (h.kind === 'saleback' ? 'saleback' : (h.kind === 'purchase' ? 'purchase' : 'sale')));
        var sl = Array.isArray(h.slots) ? h.slots : [];
        var t = String(sl[8] == null ? '' : sl[8]).trim();
        if (!t) return;
        var known = [h.date, h.statement, h.type, h.customer_name, h.number].map(function (x) { return String(x == null ? '' : x).trim(); });
        if (known.indexOf(t) >= 0) return;
        if (/^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(t)) return;
        map[kind + '|' + String(h.number).trim()] = t;
      });
      var n = 0;
      invs.forEach(function (v) {
        if (!v || v.number == null) return;
        if (String(v.notes || '').trim()) return;
        var kk = String(v.kind || '');
        var kind = (kk === 'purchase' || kk === 'buy') ? 'purchase' : (kk === 'saleback' ? 'saleback' : 'sale');
        var t = map[kind + '|' + String(v.number).trim()];
        if (t) { v.notes = t; n++; }
      });
      try { d.meta = Object.assign({}, d.meta, { numeric_notes_filled: n }); } catch (e0) {}
      d.__notesFilledRef = invs;
      __notesSig = sig;
      return n;
    } catch (err) { return 0; }
  }

  /* ---------- 5) تركيب الملف على الواجهات ---------- */
  function install() {
    try { fillNumericNotes(); } catch (e) {}
    root.HSBI_V169 = { version: V, analyze: analyze, stock: stockBalances, catalog: catalog, classify: classify, scenarios: scenarios };

    /* الأصناف: المصدر الوحيد */
    try {
      var cur = root.HSBI_ITEMS || {};
      cur.analyze = function (o) { return analyze(o); };
      root.HSBI_ITEMS = cur;
    } catch (e) {}

    /* المخزون: صفوف فيها قيمة لكل صنف */
    try {
      var wh = root.HSBI_WAREHOUSE || {};
      wh.balances = function () { var b = stockBalances(); return { ok: true, rows: b.rows, source: b.source, note: b.note, totals: b.totals, services: 0 }; };
      wh.valueTotal = function () { return stockBalances().totals; };
      root.HSBI_WAREHOUSE = wh;
    } catch (e) {}
    root.HSBI_STOCK = {
      balances: function () { var b = stockBalances(); return { ok: true, rows: b.rows, totals: b.totals, lines: b.lines }; },
      value: function () { var t = stockBalances().totals; return t.value; },
      totals: function () { return stockBalances().totals; },
      note: function () { return stockBalances().note; }
    };

    /* الربح: نفس محرك الأصناف — رقم واحد وتعريف واحد معلن */
    function calc() {
      var a = analyze({});
      var d = D() || {};
      var exp = 0, expRows = 0;
      ((d.expenses) || []).forEach(function (x) { var v = nn(x && x.amount); if (v == null) return; exp += v; expRows++; });
      var cov = {
        lines: a.lines, catalog: a.convertedLines + a.baseLines + a.noPackLines + a.nounitLines,
        pct: a.coveragePct, noCost: a.noCostLines, unavailable: a.ambiguousLines,
        cartonLines: a.convertedLines, pieceLines: a.baseLines, unknownUnit: a.nounitLines
      };
      return {
        version: V, net: a.salesValue, cost: a.cost, gross: a.profit, margin: a.margin,
        salesValue: a.salesValue, convertedLines: a.convertedLines, noPackLines: a.noPackLines,
        ambiguousLines: a.ambiguousLines, ambiguousSales: a.ambiguousSales,
        ambiguousCostBase: a.ambiguousCostBase, ambiguousCostQtyBase: a.ambiguousCostQtyBase,
        costStrict: a.costStrict, profitStrict: a.profitStrict, marginStrict: a.marginStrict,
        costComplete: a.costComplete, tier: a.costComplete ? 'ok' : 'incomplete',
        incomplete: !a.costComplete, cov: cov, lines: a.lines,
        expenses: exp, expensesRows: expRows, expensesUndated: 0, afterExpenses: r2(a.profit - exp),
        expensesRecorded: expRows > 0
      };
    }
    function render() {
      var host = document.getElementById('t-profit');
      if (!host) return;
      var box = document.getElementById('netProfitBox');
      if (!box) { box = document.createElement('section'); box.id = 'netProfitBox'; box.className = 'card np-box'; host.insertBefore(box, host.firstChild); }
      var r = calc();
      var amb = '';
      if (r.ambiguousLines) {
        amb = '<div class="note warn" style="white-space:normal"><b>' + r.ambiguousLines.toLocaleString('en-US') + ' سطر بوحدة غامضة — محتاجة قرار المالك.</b>' +
          ' بطاقة الصنف فيها معامل تحويل، والمصدر بيرجّع كمية أساسية مختلفة، فالسطر ده <b>من غير تحويل</b> (مفيش تخمين).' +
          '<br>قيمة بيعه ' + money(r.ambiguousSales) + ' · تكلفته بالوحدة المسجّلة ' + money(r.ambiguousCostBase) +
          ' · لو اتأكد التحويل تبقى ' + money(r.ambiguousCostQtyBase) +
          ' → الربح ينزل لحد ' + money(r2(r.gross - (r.ambiguousCostQtyBase - r.ambiguousCostBase))) + '.</div>';
      }
      var noCost = r.cov && r.cov.noCost ? '<div class="note warn" style="white-space:normal">' + r.cov.noCost + ' سطر صنفه مش في بطاقات الأصناف أو تكلفته فاضية — مش محسوب صفر ومش مقدَّر.</div>' : '';
      box.innerHTML =
        '<h3>مجمل الربح <span class="item-sub">(v169 — مصدر واحد)</span></h3>' +
        '<div class="np-row"><span>صافي مبيعات السطور بعد المرتجعات (أساس حساب تكلفة مجمل الربح)</span><b>' + money(r.net) + '</b></div>' + +
        '<div class="np-row"><span>تكلفة المبيعات (بوحدة كل سطر بعد التحويل من بطاقة الصنف)</span><b>' + money(r.cost) + '</b></div>' +
        '<div class="item-sub" style="white-space:normal">' + money(r.net) + ' − ' + money(r.cost) + ' = ' + money(r.gross) + '</div>' +
        '<div class="np-row np-total"><span>مجمل الربح' + (r.costComplete ? '' : ' <span class="np-warn">(غير مكتمل)</span>') + '</span><b>' + money(r.gross) + '</b></div>' +
        '<div class="item-sub" style="white-space:normal">الهامش ' + (r.margin != null ? r.margin + '%' : 'غير متاح') +
          ' · سطور اتحوّلت بمعامل البطاقة: ' + r.convertedLines.toLocaleString('en-US') +
          ' · سطور كرتونة بلا معامل (من غير تحويل): ' + r.noPackLines.toLocaleString('en-US') +
          ' · سطور بوحدة غامضة: ' + r.ambiguousLines.toLocaleString('en-US') + '</div>' +
        '<div class="np-row"><span>المصروفات (معلومة — مش بتتخصم)</span><b>' + (r.expensesRows ? money(r.expenses) : 'غير متاح') + '</b></div>' +
        '<div class="item-sub" style="white-space:normal">السيناريو الصارم (الغامض مستبعد تمامًا): تكلفة ' + money(r.costStrict) + ' · ربح ' + money(r.profitStrict) + ' · هامش ' + (r.marginStrict != null ? r.marginStrict + '%' : 'غير متاح') + '</div>' +
        (function () {
          var s = null;
          try { s = scenarios(); } catch (e) { s = null; }
          if (!s) return '';
          return '<div class="note" style="white-space:normal;margin-top:8px"><b>الرقم فوق مبني على قاعدة التحويل المتفق عليها</b> (معامل بطاقة الصنف عند وحدة الكرتونة). ' +
            'التصنيف نفسه لسه محتاج قرار المالك، وده أثر القاعدتين التانيين على نفس البيانات:' +
            '<br>• مطابقة وحدة البطاقة حرفيًا: تكلفة ' + money(s.cardUnit.cost) + ' · ربح ' + money(s.cardUnit.profit) + ' · هامش ' + s.cardUnit.margin + '% (' + s.cardUnit.unknownUnit.toLocaleString('en-US') + ' سطر وحدته مش في البطاقة)' +
            '<br>• كل كمية أساسية من المصدر (qty_base): تكلفة ' + money(s.qtyBase.cost) + ' · ربح ' + money(s.qtyBase.profit) + ' · هامش ' + s.qtyBase.margin + '%' +
            '<br><b>القرار للمالك:</b> أي قاعدة تبقى المعتمدة.</div>';
        })() +
        amb + noCost +
        '<p class="hint">التكلفة = كمية السطر بعد تحويلها للوحدة الأساسية × سعر شراء الوحدة الأساسية من بطاقة الصنف. مش تكلفة وقت الفاتورة، ومفيش رقم «غير متاح» اتحوّل صفر.</p>';
    }
    try {
      root.HSBI_NET_PROFIT = { calc: calc, render: render, version: V };
    } catch (e) {}

    /* إعادة رسم صندوق الربح لو الشاشة مفتوحة */
    try { if (document.getElementById('t-profit')) setTimeout(render, 400); } catch (e) {}
    /* شاشة الربح في app.min.js بتقرا من calc() — بنضيف جنبها بيان الأساسين
       (سطور الفواتير × رؤوس الفواتير) عشان مفيش رقمين متعارضين من غير تفسير. */
    setTimeout(attachProfitNote, 600);
  }

  var __noteSig = '';
  function noteHtml() {
    var a = analyze({});
    var h = headsSales();
    if (!h || !h.count) return '';
    return '<div class="note" id="v169ProfitNote" style="white-space:normal;margin-top:10px">' +
      '<b>أساسين مختلفين، والاتنين معلنين:</b><br>' +
      '• الربح فوق محسوب من <b>سطور الفواتير</b> (' + money(a.salesValue) + ') — نفس أساس التكلفة، فالمقارنة سليمة.<br>' +
      '• «إجمالي المبيعات بعد الخصم» المعتمد في شاشة المبيعات: ' + money(h.gross) + ' من ' + h.count.toLocaleString('en-US') + ' فاتورة.<br>' +
      (h.futureN ? ('• منهم <b>' + h.futureN.toLocaleString('en-US') + '</b> فاتورة مستقبلية (تاريخها بعد يوم النسخة) بإجمالي ' + money(h.futureGross) + ' — محسوبة في إجمالي المبيعات ومش في الإجمالي المعتمد هنا.<br>') : '') +
      '• «صافي بعد المرتجعات»: ' + money(h.net) + ' = إجمالي المبيعات بعد الخصم ' + money(h.gross) + ' − مرتجعات البيع بعد الخصم ' + money(h.returns) + ' (' + h.returnsCount + ' مرتجع).<br>' +
      'الفرق ' + money(r2(a.salesValue - h.gross)) + ' = فواتير وسطور خارج الإجمالي المعتمد (مستبعدة أو مش مربوطة برأس). مفيش رقم واحد بيتنسب للاتنين.</div>';
  }
  function attachProfitNote() {
    try {
      var v = document.getElementById('view-profit');
      if (!v || (v.classList && !v.classList.contains('active') && !document.getElementById('netProfitBox'))) return;
      var html = noteHtml();
      if (!html) return;
      if (html === __noteSig && v.querySelector('#v169ProfitNote')) return;
      var old = v.querySelector('#v169ProfitNote');
      if (old) { old.outerHTML = html; __noteSig = html; return; }
      var box = document.getElementById('netProfitBox');
      var host = box && box.parentNode ? box.parentNode : v;
      var wrap = document.createElement('div');
      wrap.innerHTML = html;
      if (box && box.nextSibling) host.insertBefore(wrap.firstChild, box.nextSibling);
      else host.appendChild(wrap.firstChild);
      __noteSig = html;
    } catch (e) {
      /* v257: ممنوع الاختفاء في صمت — أي خطأ هنا لازم يبان في الكونسول. */
      try { console.error('v169 attachProfitNote:', e); } catch (e2) {}
    }
  }
  function watchProfit() {
    try {
      var mo = new MutationObserver(function () {
        var v = document.getElementById('view-profit');
        if (!v || (v.classList && !v.classList.contains('active'))) return;
        clearTimeout(watchProfit._t);
        watchProfit._t = setTimeout(function () { try { fillNumericNotes(); } catch (e) {} attachProfitNote(); }, 500);
      });
      mo.observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(watchProfit, 1200); });
  else setTimeout(watchProfit, 1200);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(install, 0); });
  else setTimeout(install, 0);
  /* إعادة التركيب بعد أي رفع جديد (الشاشات بتتبني من جديد) */
  function hookUseData() {
    var _use = root.HSBI_USE_DATA;
    if (typeof _use === 'function' && !_use.__v169) {
      var wrapped = function () { var r = _use.apply(this, arguments); __cat = null; __catRef = null; __aRef = null; __aVal = null; __sbRef = null; __sbVal = null; __notesSig = ''; __noteSig = ''; try { install(); } catch (e) {} return r; };
      wrapped.__v169 = true;
      root.HSBI_USE_DATA = wrapped;
    }
    var _raw = root.HSBI_BAK_TO_RAW;
    if (typeof _raw === 'function' && !_raw.__v170) {
      var wrappedRaw = function () { var out = _raw.apply(this, arguments); __aRef = null; __aVal = null; __sbRef = null; __sbVal = null; __notesSig = ''; try { setTimeout(function () { fillNumericNotes(); }, 0); } catch (e) {} return out; };
      wrappedRaw.__v170 = true;
      root.HSBI_BAK_TO_RAW = wrappedRaw;
    }
  }
  hookUseData();
  setTimeout(hookUseData, 0);
  /* v233: محرك الباك بيتحمّل عند الحاجة — لو وصل بعد التشغيل بنركّب الخطّاف عليه. */
  try { root.addEventListener('hsbi-engine-ready', function () { try { hookUseData(); } catch (e) {} }); } catch (e) {}
  root.HSBI_V169_INSTALL = install;
})(typeof window !== 'undefined' ? window : globalThis);
