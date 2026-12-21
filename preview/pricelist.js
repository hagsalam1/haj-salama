/* قوائم الأسعار: من سطور الفواتير نفسها.
   السعر = متوسط مرجّح بالكمية (إجمالي قيمة الصنف ÷ إجمالي كميته) في الشهر المختار.
   التعديل اليدوي محلي على الجهاز بس (localStorage) وله أولوية، وما يتمسحش مع تحديث البيانات.
   مفيش أي كتابة على Firebase ولا أي تغيير في حساب المبيعات/المشتريات. */
(function () {
  'use strict';
  var OVR_KEY = 'hsbi:price-overrides:v1';
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(n) {
    if (n == null || !isFinite(n)) return 'غير متاح';
    var v = num(n);
    return Math.abs(v - Math.round(v)) < 0.005
      ? Math.round(v).toLocaleString('en-US')
      : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function monthOf(d) { return String(d || '').slice(0, 7); }


  function closedMonths() {
    var d = D();
    var a = d.closed_months || (d.meta && d.meta.closed_months) || [];
    return Array.isArray(a) ? a.map(String) : [];
  }
  function isClosed(month) { return closedMonths().indexOf(String(month)) >= 0; }
  function minPrice(cost) { return cost == null ? null : cost * 1.10; }

  function overrides() { try { return JSON.parse(localStorage.getItem(OVR_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function setOverride(kind, key, price) {
    var all = overrides();
    all[kind] = all[kind] || {};
    if (price == null || price === '') delete all[kind][key];
    else all[kind][key] = num(price);
    try { localStorage.setItem(OVR_KEY, JSON.stringify(all)); } catch (e) {}
  }

  function itemsMap() {
    var m = {};
    (D().items || []).forEach(function (it) {
      var c = String(it && it.code || '').trim();
      if (c) m[c] = it;
    });
    return m;
  }
  function packingMap() {
    var e = (D().ext) || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
    var m = {};
    (Array.isArray(e.item_packing) ? e.item_packing : []).forEach(function (x) {
      var c = String(x && x.code || '').trim();
      if (c) m[c] = x;
    });
    return m;
  }
  function unitOf(l, code, items) {
    var u = String(l.unit || '').trim();
    if (u) return u;
    var it = items[code];
    if (it) {
      u = String(it.unit || it.unit1 || '').trim();
      if (u) return u;
    }
    var pk = packingMap()[code];
    if (pk) {
      u = String(pk.unit1 || '').trim();
      if (u) return u;
    }
    return '—';
  }
  function extInvoiceLines(kind, month) {
    var e = extData() || {};
    var box = e.invoice_lines;
    if (!box || !Array.isArray(box[kind]) || !box[kind].length) return null;
    var items = itemsMap();
    var out = [];
    box[kind].forEach(function (r) {
      var key = String(r.item_code != null ? r.item_code : r.item_name || '');
      var name = r.item_name || (items[key] && items[key].name) || key;
      var code = null;
      /* invoice_lines مفيهاش كود صنف — بنربطه بالاسم على جدول الأصناف */
      var found = null;
      for (var c in items) { if (items[c] && String(items[c].name || '').trim() === String(name).trim()) { found = c; break; } }
      code = found || key;
      if (month && monthOf(r.date) !== month) return;
      var dISO = String(r.date || '').replace(/\//g, '-');
      out.push({ month: monthOf(dISO), date: dISO, key: code, name: name, unit: String(r.unit || '').trim() || unitOf({}, code, items), qty: num(r.qty), price: num(r.price), value: num(r.qty) * num(r.price), customer: r.supplier_name || r.customer_name || '' });
    });
    return out;
  }
  function salesLines(month) {
    var viaExt = extInvoiceLines('sale', month);
    if (viaExt && viaExt.length) return viaExt;
    var out = [];
    var items = itemsMap();
    (D().invoices || []).forEach(function (v) {
      if (month && monthOf(v.date) !== month) return;
      if (!v || v.kind !== 'sale') return;
      (v.lines || []).forEach(function (l) {
        var qty = num(l.qty), price = num(l.price);
        if (!qty || !price) return;
        var key = String(l.item_code != null ? l.item_code : l.item_name);
        out.push({ month: monthOf(v.date), date: v.date || '', key: key, name: l.item_name || (items[key] && items[key].name) || ('صنف ' + (l.item_code || '')), unit: unitOf(l, key, items), qty: qty, price: price, value: num(l.total) || num(l.line_total) || qty * price, customer: v.customer_name || '' });
      });
    });
    return out;
  }
  function extData() {
    var d = D();
    if (d && d.ext) return d.ext;
    if (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) return window.HSBI_LAST_RAW.ext;
    return {};
  }
  function buyLines(month) {
    var viaExt = extInvoiceLines('buy', month);
    if (viaExt && viaExt.length) return viaExt;
    var e = extData() || {};
    var rows = Array.isArray(e.buy_invoices) ? e.buy_invoices : [];
    var items = itemsMap();
    var out = [];
    rows.forEach(function (b) {
      if (month && monthOf(b.date) !== month) return;
      (b.lines || []).forEach(function (l) {
        var qty = num(l.qty), price = num(l.price);
        if (!qty || !price) return;
        var key = String(l.item_code != null ? l.item_code : l.item_name);
        out.push({ month: monthOf(b.date), date: b.date || '', key: key, name: l.item_name || (items[key] && items[key].name) || ('صنف ' + (l.item_code || '')), unit: unitOf(l, key, items), qty: qty, price: price, value: num(l.total) || num(l.line_total) || qty * price, customer: b.supplier_name || '' });
      });
    });
    return out;
  }


  /* استكشاف سطور فواتير الشراء: بنبص في ext.catalog على جدول تفاصيل الشراء
     ونقرأ أعمدته، وبعدها بنبني منه buy lines بنفس منطق المبيعات. مفيش اختراع. */
  function catalogList() {
    var e = extData() || {};
    var cat = e.catalog;
    if (!cat) return [];
    if (Array.isArray(cat)) return cat;
    if (typeof cat === 'object') return Object.keys(cat).map(function (k) { var v = cat[k] || {}; v = Object.assign({}, v); v.name = v.name || k; return v; });
    return [];
  }
  function colsOf(t) {
    var c = t.columns || t.fields || t.cols || [];
    if (Array.isArray(c)) return c.map(function (x) { return String((x && (x.name || x.column || x)) || '').toLowerCase(); });
    if (c && typeof c === 'object') return Object.keys(c).map(function (k) { return k.toLowerCase(); });
    return [];
  }
  function pickIdx(cols, names) {
    for (var i = 0; i < cols.length; i++) { for (var j = 0; j < names.length; j++) { if (cols[i] === names[j] || cols[i].indexOf(names[j]) >= 0) return i; } }
    return -1;
  }
  function buyDiscovery() {
    var e = extData() || {};
    var out = [];
    catalogList().forEach(function (t) {
      var name = String(t.name || t.table || '');
      if (!name) return;
      var cols = colsOf(t);
      var hay = (name + ' ' + cols.join(' ')).toLowerCase();
      if (!/buy|purch|شراء|مشتريات|supplier/.test(hay)) return;
      var rows = (e.tables && (e.tables[name] || e.tables[name.toLowerCase()])) || [];
      out.push({ name: name, rows: rows.length, cols: cols.slice(0, 24) });
    });
    return out;
  }
  function buyLinesFromTables(month) {
    var e = extData() || {};
    var items = itemsMap();
    var headers = Array.isArray(e.buy_invoices) ? e.buy_invoices : [];
    var byId = {};
    headers.forEach(function (h) { if (h && h.id != null) byId[String(h.id)] = h; });
    var found = buyDiscovery().filter(function (t) { return t.rows > 0 && t.cols.length > 3; });
    var out = [];
    found.forEach(function (t) {
      var rows = (e.tables && (e.tables[t.name] || e.tables[t.name.toLowerCase()])) || [];
      var cols = t.cols;
      var iInv = pickIdx(cols, ['invoice_id', 'invoiceid', 'invoice', 'buy_id', 'buyid', 'bill_id']);
      var iCode = pickIdx(cols, ['item_code', 'itemcode', 'item_id', 'code', 'item']);
      var iQty = pickIdx(cols, ['qty', 'quantity', 'amount_qty', 'count']);
      var iPrice = pickIdx(cols, ['price', 'unit_price', 'unitprice', 'cost', 'price_buy']);
      var iUnit = pickIdx(cols, ['unit', 'unit_name', 'unitname']);
      if (iInv < 0 || iCode < 0 || iQty < 0 || iPrice < 0) return;
      rows.forEach(function (r) {
        if (!Array.isArray(r)) return;
        var h = byId[String(r[iInv])] || {};
        var code = String(r[iCode] || '').trim();
        var q = Number(String(r[iQty]).replace(/[^0-9.\-]/g, ''));
        var pr = Number(String(r[iPrice]).replace(/[^0-9.\-]/g, ''));
        if (!code || !isFinite(q) || !isFinite(pr) || q <= 0 || pr <= 0) return;
        if (month && monthOf(h.date) !== month) return;
        out.push({ month: monthOf(h.date), date: h.date || '', key: code, name: (items[code] && items[code].name) || ('صنف ' + code), unit: (iUnit >= 0 && String(r[iUnit] || '').trim()) || unitOf({}, code, items), qty: q, price: pr, value: q * pr, customer: h.supplier_name || '' });
      });
    });
    return out;
  }

  function months(lines) {
    var m = {};
    lines.forEach(function (l) { if (l.month) m[l.month] = true; });
    return Object.keys(m).sort().reverse();
  }

  var MONTH_NAMES = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  function monthLabel(m) {
    var p = String(m || '').split('-');
    var i = Number(p[1]) - 1;
    return (MONTH_NAMES[i] || '') + ' ' + (p[0] || '');
  }

  /* كل الأصناف تظهر: اللي اتباع في الشهر بمتوسطه، واللي ما اتباعش بمتوسط آخر شهر اتباع فيه،
     واللي عمره ما اتباع → «لسه ما اتباعش» من غير سعر مخترع. */

  /* التوازن: مجموع قيم سطور الفواتير مقابل إجماليات الفواتير لنفس الشهر — الفرق يظهر مش يتخفي. */
  function diffLine(lines, month) {
    var invs = (D().invoices || []).filter(function (v) { return v && v.kind !== 'purchase' && monthOf(v.date) === month; });
    if (!invs.length) return '';
    var total = 0, linesSum = 0;
    invs.forEach(function (v) {
      /* المبلغ المعتمد = المطلوب (الإجمالي − الخصم) */
      total += num(v.debtor != null ? v.debtor : (num(v.total) - num(v.discount)));
      var s = 0;
      (v.lines || []).forEach(function (l) { s += num(l.total) || (num(l.qty) * num(l.price)); });
      linesSum += s;
    });
    if (!total && !linesSum) return '';
    var diff = total - linesSum;
    if (Math.abs(diff) < 1) return '';
    return 'إجمالي الفواتير ' + money(total) + ' · مجموع السطور ' + money(linesSum) + ' · الفرق ' + money(diff);
  }


  /* اختبار قبول لفاتورة بعينها: يعرض سطورها ومجموعها عشان نقارنها بشاشة البرنامج الأصلي. */
  function checkInvoice(number) {
    var e = extData() || {};
    var lines = (e.invoice_lines && (e.invoice_lines.sale || []).concat(e.invoice_lines.buy || [])) || [];
    var hit = lines.filter(function (r) { return String(r.number) === String(number); });
    var sum = 0;
    hit.forEach(function (r) { sum += num(r.qty) * num(r.price); });
    return { number: String(number), lines: hit.map(function (r) { return { item: r.item_name, unit: r.unit, qty: num(r.qty), price: num(r.price), total: Math.round(num(r.qty) * num(r.price) * 100) / 100 }; }), count: hit.length, sum: Math.round(sum * 100) / 100 };
  }

  /* أسعار الصنف الرسمية من تعريف الصنف في البرنامج: قطعة / جملة / كرتونة + عدد القطع
     في الكرتونة + الحد الأدنى + الرصيد الافتتاحي. لو التعريف ما اتقراش بعد، بنرجّع null
     وبنعرض «غير متاح» — مفيش رقم مخترع. */

  /* نسبة مضافة على الأسعار: البرنامج بيخزّن سعر البيع شامل نسبة (2.5% مثلًا).
     بنعرض السعر الصافي لو القسمة طلعت رقم نضيف (بالقرش)، وإلا بنعرض الخام ونعلّمه
     «نسبة غير مؤكدة» — مفيش اختراع سعر. النسبة قابلة للتعديل من الإعدادات. */
  var MARKUP_KEY = 'hsbi:price-markup:v1';
  function markupPct() {
    var raw = localStorage.getItem(MARKUP_KEY);
    if (raw == null || raw === '') return 2.5;
    var v = Number(raw);
    return (isFinite(v) && v >= 0 && v < 100) ? v : 2.5;
  }
  function setMarkupPct(v) { try { localStorage.setItem(MARKUP_KEY, String(v)); } catch (e) {} }
  function netPrice(raw) {
    if (raw == null) return { show: null, clean: false };
    var pct = markupPct();
    if (!pct) return { show: raw, clean: true };
    var x = raw / (1 + pct / 100);
    var r = Math.round(x * 100) / 100;
    var clean = Math.abs(x * 100 - Math.round(x * 100)) < 0.01;
    return { show: clean ? r : raw, clean: clean, raw: raw };
  }
  function nn(v) { var n = Number(v); return (isFinite(n) && n !== 0) ? n : null; }
  function itemMaster() {
    var e = extData() || {};
    var m = {};
    (Array.isArray(e.item_prices) ? e.item_prices : []).forEach(function (x) {
      var c = String(x && x.code || '').trim();
      if (!c) return;
      m[c] = {
        buy_piece: nn(x.buy_piece), buy_bulk: nn(x.buy_bulk), buy_carton: nn(x.buy_carton),
        sell_piece: nn(x.sell_piece), sell_bulk: nn(x.sell_bulk), sell_carton: nn(x.sell_carton),
        pack: nn(x.pack), min: nn(x.min), opening: nn(x.opening), stock: nn(x.stock),
        category: String(x.category || ''),
        sell_piece_net: netPrice(nn(x.sell_piece)), sell_bulk_net: netPrice(nn(x.sell_bulk)),
        sell_carton_net: netPrice(nn(x.sell_carton))
      };
    });
    (Array.isArray(e.item_packing) ? e.item_packing : []).forEach(function (x) {
      var c = String(x && x.code || '').trim();
      if (!c || m[c]) return;
      m[c] = {
        buy_piece: nn(x.unit1_buy), buy_bulk: null, buy_carton: nn(x.unit2_buy),
        sell_piece: nn(x.unit1_sale), sell_bulk: null, sell_carton: nn(x.unit2_sale),
        pack: nn(x.pack_factor), min: null, opening: null, stock: null, category: String(x.category || '')
      };
    });
    return m;
  }
  function masterLine(m, kind) {
    if (!m) return '';
    var p = kind === 'buy'
      ? [{ show: m.buy_piece }, { show: m.buy_bulk }, { show: m.buy_carton }]
      : [m.sell_piece_net || { show: m.sell_piece }, m.sell_bulk_net || { show: m.sell_bulk }, m.sell_carton_net || { show: m.sell_carton }];
    if (p[0].show == null && p[1].show == null && p[2].show == null) return '';
    var mark = (kind === 'sale' && (p[0].clean || p[2].clean)) ? ' (+' + markupPct() + '%)' : '';
    var t = 'قطعة ' + (p[0].show == null ? '—' : money(p[0].show)) + ' · جملة ' + (p[1].show == null ? '—' : money(p[1].show)) + ' · كرتونة ' + (p[2].show == null ? '—' : money(p[2].show)) + mark;
    if (m.pack) t += ' · الكرتونة ' + m.pack + ' قطعة';
    return t;
  }

  function build(lines, month, kind) {
    var per = {};
    lines.forEach(function (l) {
      var k = String(l.key == null ? '' : l.key);
      if (!k) return;
      var it = per[k] || (per[k] = { key: k, name: l.name, unit: l.unit, by: {} });
      if (l.name && (!it.name || it.name === '—')) it.name = l.name;
      if (l.unit && (!it.unit || it.unit === '—')) it.unit = l.unit;
      var b = it.by[l.month] || (it.by[l.month] = { qty: 0, value: 0, min: Infinity, max: -Infinity, invoices: {}, lastDate: '', sup: '' });
      if (l.customer && !b.sup) b.sup = l.customer;
      b.qty += l.qty; b.value += l.value;
      b.min = Math.min(b.min, l.price); b.max = Math.max(b.max, l.price);
      b.invoices[l.date] = true;
      if (l.date > b.lastDate) b.lastDate = l.date;
    });
    var items = itemsMap();
    var master = itemMaster();
    Object.keys(items).forEach(function (c) {
      if (per[c]) return;
      var it = items[c] || {};
      per[c] = { key: c, name: it.name || ('صنف ' + c), unit: String(it.unit || it.unit1 || '').trim() || '—', by: {} };
    });
    /* كل الأصناف من تعريف الصنف نفسه، حتى اللي ما اتحركش في الفترة. */
    Object.keys(master).forEach(function (c) {
      if (per[c]) return;
      var m = master[c] || {};
      per[c] = { key: c, name: m.name || ('صنف ' + c), unit: String(m.unit1 || '').trim() || '—', by: {} };
    });
    var ms = months(lines);
    var idx = ms.indexOf(month);
    var prevMonth = (idx >= 0 && idx + 1 < ms.length) ? ms[idx + 1] : null;
    var word = kind === 'buy' ? 'شراء' : 'بيع';
    var MASTER = itemMaster();
    var rows = Object.keys(per).map(function (k) {
      var it = per[k];
      var cur = it.by[month] || null;
      var avg = null, src = 'none', srcMonth = '', min = null, max = null, count = 0, lastDate = '', qty = 0;
      if (cur && cur.qty) {
        avg = cur.value / cur.qty; src = 'month'; srcMonth = month;
        min = cur.min; max = cur.max; count = Object.keys(cur.invoices).length; lastDate = cur.lastDate;
        qty = cur.qty;
      } else {
        var all = Object.keys(it.by).sort();
        var earlier = all.filter(function (m) { return m < month; });
        var last = earlier.length ? earlier[earlier.length - 1] : (all.length ? all[all.length - 1] : '');
        var b = last ? it.by[last] : null;
        if (b && b.qty) {
          avg = b.value / b.qty; src = 'last'; srcMonth = last;
          min = b.min; max = b.max; count = Object.keys(b.invoices).length; lastDate = b.lastDate;
        }
      }
      var pv = prevMonth ? it.by[prevMonth] : null;
      var pAvg = pv && pv.qty ? pv.value / pv.qty : null;
      var delta = (avg != null && pAvg != null && src === 'month') ? avg - pAvg : null;
      var label = src === 'month' ? 'الشهر المختار' : (src === 'last' ? ('آخر ' + word + ': ' + monthLabel(srcMonth)) : 'لسه ما اتباعش');
      return {
        key: k, name: it.name, unit: it.unit, avg: avg, qty: qty, src: src, srcMonth: srcMonth, srcLabel: label,
        cat: (function () { try { return window.HSBI_CATS ? window.HSBI_CATS.of({ name: it.name, category: (itemsMap()[k] || {}).category }) : 'أخرى'; } catch (e) { return 'أخرى'; } })(),
        min: min, max: max, invoices: count, lastDate: lastDate,
        prevAvg: pAvg, delta: delta, pct: (delta != null && pAvg) ? (delta / pAvg) * 100 : null,
        supplier: (cur && cur.sup) || '',
        master: MASTER[k] || null
      };
    });
    var rank = { month: 0, last: 1, none: 2 };
    rows.sort(function (a, b) {
      var ra = rank[a.src], rb = rank[b.src];
      if (ra !== rb) return ra - rb;
      return String(a.name).localeCompare(String(b.name), 'ar');
    });
    return rows;
  }

  function arrow(delta) {
    if (delta == null) return '<span class="pl-flat">—</span>';
    if (Math.abs(delta) < 0.005) return '<span class="pl-flat">—</span>';
    var up = delta > 0;
    return '<span class="' + (up ? 'pl-up' : 'pl-down') + '">' + (up ? '▲' : '▼') + ' ' + money(Math.abs(delta)) + '</span>';
  }

  function render(kind, hostId) {
    var host = document.getElementById(hostId);
    if (!host) return;
    var lines = kind === 'buy' ? (buyLines().length ? buyLines() : buyLinesFromTables()) : salesLines();
    var ms = months(lines);
    if (!ms.length) {
      host.innerHTML = '<p class="hint" style="margin:0">' + (kind === 'buy' ? 'مفيش سطور فواتير شراء في النسخة دي.' : 'مفيش سطور فواتير مبيعات في النسخة دي.') + '</p>';
      return;
    }
    var sel = host.querySelector('.pl-month');
    var month = (sel && sel.value) || host.dataset.month || ms[0];
    if (ms.indexOf(month) < 0) month = ms[0];
    host.dataset.month = month;
    var rows = build(lines, month, kind);
    var ovr = overrides()[kind] || {};
    var costMap = null;
    if (kind === 'sale') {
      var bl = buyLines().length ? buyLines() : buyLinesFromTables();
      costMap = {};
      if (bl.length) {
        build(bl, month, 'buy').forEach(function (r) { if (r.avg != null) costMap[r.key] = r.avg; });
      }
    }
    var mkTotal = 0, mkClean = 0;
    rows.forEach(function (r) {
      var m = r.master; if (!m) return;
      [m.sell_piece_net, m.sell_carton_net].forEach(function (n) { if (n && n.raw != null) { mkTotal++; if (n.clean) mkClean++; } });
    });
    var underCount = 0, underTotal = 0, weakCount = 0, noCost = 0;
    if (costMap) {
      rows.forEach(function (r) {
        var price = r.manual != null ? r.manual : r.avg;
        r.cost = costMap[r.key] != null ? costMap[r.key] : null;
        if (r.cost == null) { r.margin = null; r.marginPct = null; if (price != null) noCost++; return; }
        if (price == null) { r.margin = null; r.marginPct = null; return; }
        r.margin = price - r.cost;
        r.marginPct = r.cost ? (r.margin / r.cost) * 100 : null;
        if (r.margin < -0.005) { r.under = true; underCount++; underTotal += r.margin * (r.qty || 0); }
        else if (r.marginPct != null && r.marginPct < 10) { r.weak = true; weakCount++; }
      });
    }
    var packs = packingMap();
    rows.forEach(function (r) {
      if (ovr[r.key] != null) r.manual = ovr[r.key];
      var pk = packs[r.key];
      if (pk) {
        if (pk.unit2_sale != null && isFinite(Number(pk.unit2_sale))) r.pack = Number(pk.unit2_sale);
        else if (pk.pack_factor && r.avg != null) r.pack = r.avg * Number(pk.pack_factor);
        if (r.unit === '—' && pk.unit1) r.unit = pk.unit1;
      }
    });
    var q = ((host.querySelector('.pl-q') || {}).value || '').trim();
    var onlyUp = host.dataset.up === '1';
    var pick = host.dataset.pick || 'all';
    var pickCat = host.dataset.cat || '';
    var mobile = (window.innerWidth || 900) <= 520;
    var catSet = {};
    rows.forEach(function (r) { if (r.cat) catSet[r.cat] = true; });
    var catNames = Object.keys(catSet).sort();
    var upCount = rows.filter(function (r) { return r.delta != null && r.delta > 0.005; }).length;
    var withPrice = rows.filter(function (r) { return r.avg != null; }).length;
    var view = rows.filter(function (r) {
      if (q && String(r.name).indexOf(q) < 0 && String(r.key).indexOf(q) < 0) return false;
      if (onlyUp && !(r.delta != null && r.delta > 0.005)) return false;
      if (pick === 'sold' && r.src !== 'month') return false;
      if (pick === 'notsold' && r.src === 'month') return false;
      if (pickCat && r.cat !== pickCat) return false;
      return true;
    });
    host.innerHTML =
      '<div class="pl-bar">' +
      '<select class="pl-month">' + ms.map(function (m) { return '<option value="' + m + '"' + (m === month ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select>' +
      '<input type="search" class="pl-q" placeholder="فلتر بالصنف" value="' + esc(q) + '" maxlength="60">' +
      (catNames.length > 1 ? '<select class="pl-cat"><option value="">كل الأنواع</option>' + catNames.map(function (c) { return '<option value="' + esc(c) + '"' + (c === pickCat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' : '') +
      '<select class="pl-pick">' +
      '<option value="all"' + (pick === 'all' ? ' selected' : '') + '>كل الأصناف (' + rows.length + ')</option>' +
      '<option value="sold"' + (pick === 'sold' ? ' selected' : '') + '>' + (kind === 'buy' ? 'اللي اتشرى الشهر ده' : 'اللي اتباع الشهر ده') + '</option>' +
      '<option value="notsold"' + (pick === 'notsold' ? ' selected' : '') + '>' + (kind === 'buy' ? 'اللي ما اتشراش الشهر ده' : 'اللي ما اتباعش الشهر ده') + '</option>' +
      '</select>' +
      '<button type="button" class="btn ghost pl-up-btn' + (onlyUp ? ' on' : '') + '">أصناف زاد سعرها: ' + upCount + '</button>' +
      '<button type="button" class="btn primary pl-cust">طباعة للعميل</button>' +
      '<button type="button" class="btn ghost pl-print">نسخة داخلية</button>' +
      '<button type="button" class="btn ghost pl-pdf">PDF</button>' +
      '<button type="button" class="btn ghost pl-wa">واتساب</button>' +
      '<label class="pl-mk">نسبة مضافة % <input type="number" step="0.1" min="0" max="50" class="pl-mk-in" value="' + markupPct() + '"></label>' +
      '</div>' +
      '<div class="pl-table" id="' + hostId + '-table">' +
      '<div class="pl-head' + (kind === 'sale' ? ' has-cost' : '') + '"><span>الصنف</span><span>الوحدة</span><span>متوسط ' + (kind === 'buy' ? 'الشراء' : 'البيع') + '</span>' + (kind === 'sale' ? '<span>التكلفة</span><span>الهامش</span>' : '') + '<span>مصدر السعر</span><span>التغير</span><span>فواتير</span><span>أقل</span><span>أعلى</span></div>' +
      (view.length ? view.map(function (r) {
        var shown = r.manual != null ? r.manual : r.avg;
        return '<div class="pl-row' + (kind === 'sale' ? ' has-cost' : '') + '" data-key="' + esc(r.key) + '">' +
          '<span class="pl-name">' + esc(r.name) + (r.manual != null ? ' <b class="pl-badge">معدّل يدوي</b>' : '') + (masterLine(r.master, kind) ? '<small class="pl-master">' + esc(masterLine(r.master, kind)) + '</small>' : '') + (r.manual != null && r.cost != null && r.manual < r.cost ? ' <b class="pl-badge pl-badge-warn">أقل من التكلفة</b>' : '') + '</span>' +
          '<span class="pl-unit">' + esc(r.unit || '—') + '</span>' +
          '<span class="pl-avg">' + (shown == null ? '—' : money(shown)) + '</span>' +
          (kind === 'sale' ? (
            '<span class="pl-cost">' + (r.cost == null ? '<i class="pl-nocost">تكلفة غير متاحة</i>' : money(r.cost)) + '</span>' +
            '<span class="pl-margin' + (r.under ? ' is-under' : (r.weak ? ' is-weak' : '')) + '">' +
              (r.cost == null ? '—' : (r.margin == null ? '—' : (money(r.margin) + (r.marginPct != null ? ' <small>' + r.marginPct.toFixed(1) + '%</small>' : '') + (r.under ? ' <b>تحت التكلفة</b>' : (r.weak ? ' <b>هامش ضعيف</b>' : ''))))) +
            '</span>'
          ) : '') +
          (mobile ? '' : ('<span class="pl-src' + (r.src === 'month' ? ' is-now' : '') + '">' + esc(r.srcLabel) + '</span>')) +
          '<span class="pl-meta">' + esc(r.srcLabel) + (r.delta != null ? ' · ' + (r.delta > 0 ? '▲' : '▼') + ' ' + money(Math.abs(r.delta)) : '') + (mobile && r.min != null ? ' · أقل ' + money(r.min) + ' · أعلى ' + money(r.max) : '') + '</span>' +
          (mobile ? '' : ('<span class="pl-delta">' + (r.delta == null ? '<span class="pl-flat">مفيش مقارنة</span>' : arrow(r.delta) + (r.pct != null ? ' <small>' + r.pct.toFixed(1) + '%</small>' : '')) + '</span>')) +
          (mobile ? '' : ('<span class="pl-cnt">' + (r.invoices || '—') + '</span>' +
          '<span class="pl-min">' + (r.min == null ? '—' : money(r.min)) + '</span>' +
          '<span class="pl-max">' + (r.max == null ? '—' : money(r.max)) + '</span>')) +
          '</div>';
      }).join('') : '<p class="hint">مفيش أصناف مطابقة.</p>') +
      '</div>' +
      (isClosed(month) ? '<p class="pl-closed">🔒 الشهر ' + esc(month) + ' مقفول — العرض للقراءة فقط وممنوع تعديل أسعاره.</p>' : '') +
      (kind === 'sale' && diffLine(lines, month) ? '<p class="pl-diff">فرق غير مفسّر: ' + esc(diffLine(lines, month)) + '</p>' : '') +
      '<p class="pl-note">عدد الأصناف: ' + rows.length + ' · اللي ليه سعر: ' + withPrice + ' · معروض: ' + view.length +
      (kind === 'sale' ? (' · أسعار البيع المؤكدة بعد خصم النسبة: ' + mkClean + ' من ' + mkTotal) : '') + '. المتوسط مرجّح بالكمية: إجمالي قيمة الصنف ÷ إجمالي كميته. اللي ما اتباعش في الشهر بياخد متوسط آخر شهر اتباع فيه. التعديل اليدوي بيتخزن على الجهاز بس وله أولوية.</p>';

    host.querySelector('.pl-month').onchange = function () { host.dataset.month = this.value; render(kind, hostId); };
    host.querySelector('.pl-q').oninput = function () { render(kind, hostId); };
    host.querySelector('.pl-pick').onchange = function () { host.dataset.pick = this.value; render(kind, hostId); };
    var mkIn = host.querySelector('.pl-mk-in');
    if (mkIn) mkIn.onchange = function () { setMarkupPct(Number(this.value) || 0); render(kind, hostId); };
    var catSel = host.querySelector('.pl-cat');
    if (catSel) catSel.onchange = function () { host.dataset.cat = this.value; render(kind, hostId); };
    host.querySelector('.pl-up-btn').onclick = function () { host.dataset.up = host.dataset.up === '1' ? '0' : '1'; render(kind, hostId); };
    host.querySelector('.pl-print').onclick = function () { printOnly(host.querySelector('.pl-table')); };
    host.querySelector('.pl-cust').onclick = function () { printCustomer(kind, view, month); };
    host.querySelector('.pl-pdf').onclick = function () { printOnly(host.querySelector('.pl-table')); };
    host.querySelector('.pl-wa').onclick = function () {
      var txt = 'قائمة أسعار ' + (kind === 'buy' ? 'المشتريات' : 'المبيعات') + ' — ' + month + '\n' + view.slice(0, 40).map(function (r) {
        return r.name + ': ' + money(r.manual != null ? r.manual : r.avg) + (r.unit ? ' / ' + r.unit : '');
      }).join('\n');
      window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
    };
    Array.prototype.forEach.call(host.querySelectorAll('.pl-row'), function (row) {
      row.ondblclick = function () {
        var key = row.dataset.key;
        var target = rows.filter(function (x) { return String(x.key) === String(key); })[0] || {};
        if (isClosed(month)) { window.alert('الشهر ' + month + ' مقفول — ممنوع تعديل أسعاره. أي تعديل يكون على الشهر الحالي.'); return; }
        var cur = ovr[key];
        var v = window.prompt('سعر يدوي للصنف (فاضي = رجوع للمحسوب):', cur != null ? cur : '');
        if (v === null) return;
        if (v.trim() === '') { setOverride(kind, key, null); render(kind, hostId); return; }
        var price = num(v);
        var floor = minPrice(target.cost);
        if (floor != null && price < floor) {
          var ok = window.confirm('تحذير: السعر أقل من التكلفة.\nالتكلفة: ' + money(target.cost) + '\nالهامش الأدنى المقترح (تكلفة + 10%): ' + money(floor) + '\n\nتحفظ السعر زي ما هو؟ (هيتسجل إنه اتعدّى تحذير)');
          if (!ok) return;
          try {
            var log = JSON.parse(localStorage.getItem('hsbi:price-warn-log:v1') || '[]');
            log.push({ at: new Date().toISOString(), kind: kind, month: month, key: key, price: price, cost: target.cost });
            localStorage.setItem('hsbi:price-warn-log:v1', JSON.stringify(log.slice(-200)));
          } catch (e) {}
        }
        setOverride(kind, key, price);
        render(kind, hostId);
      };
    });
  }

  /* كشف أسعار للعميل: معاينة على الشاشة بنفس ورقة A4، والطباعة تطبع الورقة دي بس.
     الأعمدة: الصنف | الوحدة | سعر القطعة | سعر الجملة | سعر الكرتونة — من تعريف الصنف، مفيش أي رقم داخلي. */
  function printCustomer(kind, rows, month) {
    var logo = (document.querySelector('header.mast img') || {}).src || 'logo.jpg';
    var old = document.getElementById('custSheet');
    if (old) old.remove();
    var priced = rows.filter(function (r) {
      var m = r.master || {};
      return m.sell_piece != null || m.sell_carton != null || r.manual != null || r.avg != null;
    });
    var body = priced.map(function (r) {
      var m = r.master || {};
      var netP = m.sell_piece_net || netPrice(m.sell_piece);
      var netC = m.sell_carton_net || netPrice(m.sell_carton);
      var netB = m.sell_bulk_net || netPrice(m.sell_bulk);
      var piece = netP.show != null ? netP.show : (r.manual != null ? r.manual : r.avg);
      return '<tr><td>' + esc(r.name) + (m.pack ? '<br><small>الكرتونة ' + m.pack + ' قطعة</small>' : '') + '</td><td>' + esc(r.unit || '—') + '</td>' +
        '<td class="num">' + (piece == null ? '—' : money(piece)) + '</td>' +
        '<td class="num">' + (netB.show == null ? '—' : money(netB.show)) + '</td>' +
        '<td class="num">' + (netC.show == null ? '—' : money(netC.show)) + '</td></tr>';
    }).join('');
    var today = new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
    var box = document.createElement('div');
    box.id = 'custSheet';
    box.className = 'cust-sheet';
    box.innerHTML = '<div class="cust-bar"><b>معاينة كشف العميل</b>' +
      '<button type="button" class="btn primary" id="custPrint">طباعة / PDF</button>' +
      '<button type="button" class="btn ghost" id="custClose">إغلاق</button></div>' +
      '<div class="cust-page" id="custPage">' +
      '<div class="cust-hd"><img src="' + logo + '" alt=""><div><h1>الحاج سلامة للمجمدات</h1>' +
      '<div class="cust-sub">كشف أسعار البيع — ' + esc(month) + ' · تاريخ الإصدار: ' + today + '</div></div></div>' +
      '<table><thead><tr><th>الصنف</th><th>الوحدة</th><th>سعر القطعة</th><th>سعر الجملة</th><th>سعر الكرتونة</th></tr></thead><tbody>' + body + '</tbody></table>' +
      '<div class="cust-ft">الأسعار سارية حتى إشعار آخر. للاستفسار: الحاج سلامة للمجمدات.</div>' +
      '</div>';
    document.body.appendChild(box);
    document.body.classList.add('cust-open');
    document.getElementById('custClose').onclick = function () { box.remove(); document.body.classList.remove('cust-open'); };
    document.getElementById('custPrint').onclick = function () { window.print(); };
  }

  function printOnly(el) {
    if (!el) return;
    var w = window.open('', '_blank');
    if (!w) return;
    w.document.write('<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>قائمة الأسعار</title><style>body{font-family:system-ui,sans-serif;padding:18px}.pl-head,.pl-row{display:grid;grid-template-columns:2fr .7fr 1fr 1fr .6fr .9fr .9fr;gap:6px;padding:6px 0;border-bottom:1px solid #e5e7eb;font-size:12px}.pl-head{font-weight:800}.pl-badge{font-size:10px;background:#f5e6bf;border-radius:6px;padding:1px 5px}</style></head><body><h3>قائمة الأسعار</h3>' + el.innerHTML + '</body></html>');
    w.document.close();
    w.focus();
    w.print();
  }


  /* بلوك الرئيسية: زيادة أسعار الشراء مقارنة بالشهر السابق — من نفس بيانات قائمة المشتريات */
  function mountBuyAlert() {
    var home = document.getElementById('t-home');
    if (!home) return;
    var host = document.getElementById('dnBuyAlert');
    if (!host) {
      host = document.createElement('section');
      host.id = 'dnBuyAlert';
      host.className = 'dn-buyalert';
      home.insertBefore(host, home.firstChild ? home.firstChild.nextSibling : null);
    }
    var lines = buyLines().length ? buyLines() : buyLinesFromTables();
    var ms = months(lines);
    if (!ms.length) { host.innerHTML = '<div class="dn-ba-h">زيادة أسعار الشراء</div><p class="hint">مفيش سطور شراء في النسخة دي.</p>'; return; }
    var month = ms[0];
    var rows = build(lines, month, 'buy');
    var ups = rows.filter(function (r) { return r.delta != null && r.delta > 0.005; })
      .sort(function (a, b) { return b.delta - a.delta; });
    var head = '<div class="dn-ba-h">زيادة أسعار الشراء <small>' + esc(monthLabel(month)) + ' مقابل ' + esc(monthLabel(ms[1] || '')) + '</small></div>';
    if (!ups.length) {
      host.innerHTML = head + '<p class="dn-ba-empty">مفيش زيادات في أسعار الشراء الشهر ده.</p>';
      return;
    }
    var shown = ups.slice(0, 5);
    host.innerHTML = head +
      '<div class="dn-ba-list">' + shown.map(function (r) {
        return '<div class="dn-ba-row">' +
          '<div class="dn-ba-name">' + esc(r.name) + '<small>' + esc(r.unit || '—') + (r.supplier ? ' · ' + esc(r.supplier) : '') + '</small></div>' +
          '<div class="dn-ba-num"><small>' + money(r.prevAvg) + ' → ' + money(r.avg) + '</small><b>+' + money(r.delta) + '</b>' +
          (r.pct != null ? '<span class="pl-up">▲ ' + r.pct.toFixed(1) + '%</span>' : '') + '</div>' +
          '</div>';
      }).join('') + '</div>' +
      (ups.length > 5 ? '<button type="button" class="dn-kpi-toggle" id="dnBaMore">اعرض الكل (' + ups.length + ')</button>' : '');
    var more = document.getElementById('dnBaMore');
    if (more) more.onclick = function () {
      host.innerHTML = head + '<div class="dn-ba-list">' + ups.map(function (r) {
        return '<div class="dn-ba-row"><div class="dn-ba-name">' + esc(r.name) + '<small>' + esc(r.unit || '—') + (r.supplier ? ' · ' + esc(r.supplier) : '') + '</small></div>' +
          '<div class="dn-ba-num"><small>' + money(r.prevAvg) + ' → ' + money(r.avg) + '</small><b>+' + money(r.delta) + '</b>' +
          (r.pct != null ? '<span class="pl-up">▲ ' + r.pct.toFixed(1) + '%</span>' : '') + '</div></div>';
      }).join('') + '</div>';
    };
  }

  function mount() {
    var sales = document.getElementById('t-sales');
    if (sales && document.getElementById('salesPriceList')) { render('sale', 'salesPriceListBody'); }
    if (sales && !document.getElementById('salesPriceList')) {
      var box = document.createElement('details');
      box.id = 'salesPriceList';
      box.className = 'pl-wrap';
      box.innerHTML = '<summary>قائمة أسعار المبيعات</summary><div class="pl-body" id="salesPriceListBody"></div>';
      sales.appendChild(box);
      render('sale', 'salesPriceListBody');
    }
    var buy = document.getElementById('t-purchases');
    if (buy && document.getElementById('buyPriceList')) { render('buy', 'buyPriceListBody'); }
    if (buy && !document.getElementById('buyPriceList')) {
      var b2 = document.createElement('details');
      b2.id = 'buyPriceList';
      b2.className = 'pl-wrap';
      b2.innerHTML = '<summary>قائمة أسعار المشتريات</summary><div class="pl-body" id="buyPriceListBody"></div>';
      buy.appendChild(b2);
      render('buy', 'buyPriceListBody');
    }
  }

  window.HSBI_PRICELIST = { checkInvoice: checkInvoice, mount: mount, mountBuyAlert: mountBuyAlert, salesLines: salesLines, buyLines: buyLines, buyDiscovery: buyDiscovery, buyLinesFromTables: buyLinesFromTables, build: build, overrides: overrides };
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.ntab[data-t="sales"],.ntab[data-t="purchases"]') : null;
    if (t) setTimeout(mount, 250);
  });
  function boot() { try { mount(); } catch (e) {} try { mountBuyAlert(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 400); });
  else setTimeout(boot, 400);
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.ntab[data-t="home"],.ntab[data-t="purchases"]') : null;
    if (t) setTimeout(function () { try { mountBuyAlert(); } catch (e) {} }, 400);
  });
  var rz = null;
  window.addEventListener('resize', function () {
    clearTimeout(rz);
    rz = setTimeout(function () { try { mount(); } catch (e) {} }, 300);
  });
  if (window.HSBI_LIVE) window.HSBI_LIVE.on(function () { try { mount(); } catch (e) {} try { mountBuyAlert(); } catch (e) {} });
})();
