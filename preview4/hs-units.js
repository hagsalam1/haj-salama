/* ============================================================================
   hs-units.js — v249 · ربط وحدات الأصناف بمعاملات التحويل
   ----------------------------------------------------------------------------
   القاعدة الحاكمة (قرار المالك، 26/12/2026):
   - الوحدات من بطاقة الصنف في الباك بس (ext.item_prices: unit1 · unit2 · pack).
   - سعر الوحدة الكبرى = سعر الوحدة الصغرى × معامل التعبئة.
   - لو سعر الكبرى المسجّل في البطاقة اختلف عن الحاصل: الاتنين بيتعرضوا،
     وبيتحدد مين المخالف بدليل فاتورة فعلية. مفيش اختيار صامت.
   - أي صنف معامله مش موثّق (pack ≤ 1 أو فاضي): «التحويل غير موثّق»
     ومفيش تحويل تلقائي ولا سعر محسوب.
   - اسم الوحدة بيتخزن مفتاح من غير «ال»، واللافتة بتيجي من جدول واحد
     (LABEL) — فمستحيل يتطبع «الالكيلو» تاني.
   - الموديول ده **مضاف**: مابيغيّرش أي رقم في محرك المخزون/التكلفة (v169)
     ولا في قائمة الأسعار القائمة. بيقرأ نفس المصدر ويعرض جدول الوحدات.
   ========================================================================== */
(function (root) {
  'use strict';
  var V = 'v249';
  var HAS_DOM = (typeof document !== 'undefined') && !!document.createElement;

  /* ---------- 1) الوحدات القياسية: مفتاح من غير «ال» + لافتة واحدة ---------- */
  var UNIT_DEFS = [
    { key: 'قطعه', label: 'قطعه', aliases: ['قطعه', 'قطعة', 'قطع', 'حبه', 'حبة'] },
    { key: 'كيس', label: 'كيس', aliases: ['كيس', 'كيسه', 'كيسة', 'اكياس', 'أكياس'] },
    { key: 'كرتونه', label: 'كرتونه', aliases: ['كرتونه', 'كرتونة', 'الكرتونه', 'الكرتونة', 'كرنونة', 'كرتون', 'بوكس'] },
    { key: 'كيلو', label: 'الكيلو', aliases: ['كيلو', 'الكيلو', 'كيلوجرام', 'كجم', 'كج'] },
    { key: 'نصف كيلو', label: 'نصف كيلو', aliases: ['نصف كيلو', 'نصفكيلو', 'نصف ك'] },
    { key: 'لفه', label: 'لفه', aliases: ['لفه', 'لفة', 'لف'] },
    { key: 'شنطه', label: 'شنطه', aliases: ['شنطه', 'شنطة', 'شنتة', 'شكارة', 'شكاره', 'شيكارة'] },
    { key: 'كوز', label: 'كوز', aliases: ['كوز', 'كوزه', 'كوزة'] }
  ];
  var ALIAS = {}, LABEL = {};
  UNIT_DEFS.forEach(function (u) { LABEL[u.key] = u.label; });

  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0640\u064B-\u0652\u0670\u06D6-\u06ED]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim();
  }
  UNIT_DEFS.forEach(function (u) {
    u.aliases.forEach(function (a) { ALIAS[norm(a)] = u.key; });
    ALIAS[norm(u.key)] = u.key;
  });

  /* مفتاح الوحدة القياسي من أي تفصيل مكتوب في المصدر. */
  function canonUnit(raw) {
    var s = norm(raw);
    if (!s) return '';
    if (ALIAS[s]) return ALIAS[s];
    var bare = s.replace(/^ال/, '');
    if (ALIAS[bare]) return ALIAS[bare];
    /* «كرتونه 20ك» · «كرتونه 10 ك»: العدد جوه الاسم بيتجاهل،
       والمعامل بيجي من عمود pack نفسه. */
    if (/نصف\s*كيلو/.test(bare)) return 'نصف كيلو';
    if (/^كرتون|^كرنون/.test(bare)) return 'كرتونه';
    if (/^كيلو/.test(bare)) return 'كيلو';
    if (/^شنط|^شكار|^شيكار/.test(bare)) return 'شنطه';
    if (/^كيس/.test(bare)) return 'كيس';
    if (/^قطع/.test(bare)) return 'قطعه';
    if (/^لف/.test(bare)) return 'لفه';
    if (/^كوز/.test(bare)) return 'كوز';
    return '';
  }
  /* اللافتة اللي تتعرض للعميل: من جدول واحد، من غير أي إضافة «ال» تانية. */
  function unitLabel(raw) {
    var k = canonUnit(raw);
    if (k) return LABEL[k] || k;
    var t = String(raw == null ? '' : raw).trim();
    return t || '';
  }
  /* اسم الوحدة المتخزّن (من غير «ال») — ده اللي يتكتب في أي تخزين أو تصدير. */
  function unitKey(raw) { return canonUnit(raw) || String(raw == null ? '' : raw).trim(); }

  /* ---------- 2) المصدر ---------- */
  function num(v) { if (v == null || v === '') return null; var x = Number(v); return isFinite(x) ? x : null; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function r4(v) { return Math.round(v * 10000) / 10000; }
  function fmt(v) {
    if (v == null || !isFinite(v)) return '—';
    /* قرشين زي كل المنصة، و4 أرقام بس لو الرقم فيه كسر أدق من قرشين
       (بطاقة الصنف فيها أسعار بأربع خانات) — عشان مفيش فرق وهمي يبان. */
    var two = Math.round(v * 100) / 100;
    var digits = Math.abs(v - two) > 0.00001 ? 4 : 2;
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: digits });
  }
  function median(a) {
    if (!a || !a.length) return null;
    var b = a.slice().sort(function (x, y) { return x - y; });
    var m = Math.floor(b.length / 2);
    return b.length % 2 ? b[m] : r2((b[m - 1] + b[m]) / 2);
  }
  function data() {
    try { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || root.HSBI_LAST_RAW || {}; } catch (e) { return {}; }
  }
  function extOf() {
    var d = data() || {};
    var e = d.ext || {};
    if (!e || !Array.isArray(e.item_prices) || !e.item_prices.length) {
      var r = root.HSBI_LAST_RAW && root.HSBI_LAST_RAW.ext;
      if (r && Array.isArray(r.item_prices) && r.item_prices.length) e = r;
    }
    return e || {};
  }
  var __srcRef = null, __items = null;
  function sourceItems() {
    var e = extOf();
    var ip = Array.isArray(e.item_prices) ? e.item_prices : [];
    if (__items && __srcRef === ip && ip.length) return __items;
    var list = ip;
    if (!list.length) {
      var d = data() || {};
      list = (Array.isArray(d.items) ? d.items : []).map(function (it) {
        return { code: it.code, name: it.name, unit1: it.unit, unit2: '', pack: null, sell_piece: it.price, sell_carton: null, buy_piece: it.cost, buy_carton: null };
      });
    }
    __srcRef = ip; __items = list;
    return list;
  }

  /* ---------- 3) دليل الفواتير: وسيط سعر فعلي لكل (صنف · وحدة) ---------- */
  var __evRef = null, __ev = null;
  function evidence() {
    var e = extOf();
    var L = e.invoice_lines || {};
    var d = data() || {};
    var invs = Array.isArray(d.invoices) ? d.invoices : [];
    var acc = { sale: {}, buy: {} };
    function add(kind, r) {
      if (!r) return;
      var code = String(r.item_code == null ? '' : r.item_code).trim();
      var p = num(r.price);
      if (!code || p == null || p <= 0) return;
      var k = canonUnit(r.unit);
      if (!k) return;
      var key = code + '|' + k;
      (acc[kind][key] || (acc[kind][key] = [])).push(p);
    }
    (Array.isArray(L.sale) ? L.sale : []).forEach(function (r) { add('sale', r); });
    (Array.isArray(L.buy) ? L.buy : []).forEach(function (r) { add('buy', r); });
    if (!(L.sale || []).length || !(L.buy || []).length) {
      invs.forEach(function (v) {
        if (!v) return;
        var kind = String(v.kind || '') === 'purchase' ? 'buy' : 'sale';
        if ((L[kind] || []).length) return;
        (v.lines || []).forEach(function (l) { if (l && !l.is_return) add(kind, l); });
      });
    }
    if (__ev && __evRef === L && invs === __ev.__invs) return __ev;
    var out = { sale: {}, buy: {} };
    ['sale', 'buy'].forEach(function (kind) {
      Object.keys(acc[kind]).forEach(function (k) { out[kind][k] = median(acc[kind][k]); });
    });
    out.__invs = invs;
    __evRef = L; __ev = out;
    return out;
  }

  /* ---------- 4) صف الصنف: وحداته + معامله + سعره في كل وحدة ---------- */
  var TOL = function (calc) { return Math.max(0.25, Math.abs(calc) * 0.005); };

  function sideStatus(kind, code, small, bigCard, calc, k2, ev) {
    if (small == null && bigCard == null) return { status: 'missing', diff: null, dev: '' };
    if (small == null) return { status: 'no_small', diff: null, dev: '' };
    if (bigCard == null) return { status: 'computed', diff: null, dev: '' };
    if (calc == null) return { status: 'no_small', diff: null, dev: '' };
    var diff = r4(bigCard - calc);
    if (Math.abs(diff) <= TOL(calc)) return { status: 'ok', diff: diff, dev: '' };
    var actual = ev && ev[kind] ? ev[kind][code + '|' + k2] : null;
    if (actual != null && actual > 0) {
      var dCard = Math.abs(bigCard - actual), dCalc = Math.abs(calc - actual);
      if (dCard < dCalc) return { status: 'mismatch', diff: diff, dev: 'small', actual: actual };
      if (dCalc < dCard) return { status: 'mismatch', diff: diff, dev: 'big', actual: actual };
    }
    return { status: 'mismatch', diff: diff, dev: 'unknown', actual: actual };
  }

  function buildRow(x, ev) {
    var code = String(x.code == null ? '' : x.code).trim();
    var name = String(x.name || '').trim() || ('كود ' + code);
    var pack = num(x.pack);
    var k1 = canonUnit(x.unit1), k2 = canonUnit(x.unit2);
    var documented = pack != null && pack > 1;
    var sameUnit = !!(documented && k1 && k2 && k1 === k2);
    var sellS = num(x.sell_piece), sellB = num(x.sell_carton);
    var buyS = num(x.buy_piece), buyB = num(x.buy_carton);
    var row = {
      code: code, name: name,
      u1raw: String(x.unit1 == null ? '' : x.unit1).trim(),
      u2raw: String(x.unit2 == null ? '' : x.unit2).trim(),
      u1: k1, u2: k2, u1Label: unitLabel(x.unit1), u2Label: unitLabel(x.unit2),
      pack: documented ? pack : null, packRaw: pack, documented: documented, sameUnit: sameUnit,
      sellSmall: sellS, sellBigCard: sellB, sellBigCalc: null, sellDiff: null, sellStatus: 'na', sellDev: '',
      buySmall: buyS, buyBigCard: buyB, buyBigCalc: null, buyDiff: null, buyStatus: 'na', buyDev: '',
      status: 'ok', statusLabel: 'موثّق', note: ''
    };
    if (documented) {
      if (sellS != null) row.sellBigCalc = r4(sellS * pack);
      if (buyS != null) row.buyBigCalc = r4(buyS * pack);
    }
    if (!documented) {
      row.status = 'undocumented';
      row.statusLabel = 'التحويل غير موثّق';
      row.note = 'البطاقة فيها pack = ' + (row.packRaw == null ? 'فاضي' : fmt(row.packRaw)) + ' — مفيش تحويل تلقائي ومفيش سعر محسوب.';
      row.sellStatus = 'blocked'; row.buyStatus = 'blocked';
      return row;
    }
    if (sameUnit) {
      row.status = 'same_unit';
      row.statusLabel = 'الوحدة الكبرى نفس الصغرى';
      row.note = 'الوحدتين في البطاقة اسمهم واحد (' + row.u1Label + ') — المعامل موجود بس مفيش وحدة تانية تتسمى، فمفيش تحويل تلقائي.';
      row.sellStatus = 'blocked'; row.buyStatus = 'blocked';
      return row;
    }
    var s = sideStatus('sale', code, sellS, sellB, row.sellBigCalc, k2, ev);
    var b = sideStatus('buy', code, buyS, buyB, row.buyBigCalc, k2, ev);
    row.sellStatus = s.status; row.sellDiff = s.diff; row.sellDev = s.dev; row.sellActual = s.actual != null ? s.actual : null;
    row.buyStatus = b.status; row.buyDiff = b.diff; row.buyDev = b.dev; row.buyActual = b.actual != null ? b.actual : null;
    var bits = [];
    if (s.status === 'mismatch') bits.push('بيع: ' + devText(s.dev, 'البيع'));
    if (b.status === 'mismatch') bits.push('شراء: ' + devText(b.dev, 'الشراء'));
    if (bits.length) {
      row.status = 'mismatch';
      row.statusLabel = 'مخالف — للمراجعة';
      row.note = bits.join(' · ');
    } else if (s.status === 'computed' || b.status === 'computed') {
      row.note = 'سعر الوحدة الكبرى محسوب من معامل التعبئة (مش مسجّل في البطاقة).';
    }
    if (s.status === 'missing' && b.status === 'missing') { row.status = 'no_prices'; row.statusLabel = 'مفيش أسعار في البطاقة'; }
    return row;
  }
  function devText(dev, side) {
    if (dev === 'small') return 'المخالف سعر الوحدة الصغرى في البطاقة (الكبرى مطابق لسعر الفاتورة)';
    if (dev === 'big') return 'المخالف سعر الوحدة الكبرى في البطاقة (الحاصل مطابق لسعر الفاتورة)';
    return 'مخالف ومفيش دليل فاتورة يحدد مين الصح — ' + side + ' مش بيتحوّل تلقائي';
  }

  /* أصناف اسمها أرقام أو شرطات بس (بيانات ناقصة في حساباتي) تروح آخر الجدول. */
  function sortName(n) {
    var s = String(n == null ? '' : n).trim();
    return (!s || /^[\d\s\-.]+$/.test(s)) ? '\uFFFF' + s : s;
  }

  var __rowsRef = null, __rowsEv = null, __rows = null;
  function table() {
    var items = sourceItems();
    var ev = evidence();
    if (__rows && __rowsRef === items && __rowsEv === ev) return __rows;
    var out = items.map(function (x) { return buildRow(x, ev); });
    out.sort(function (a, b) { return sortName(a.name).localeCompare(sortName(b.name), 'ar'); });
    __rowsRef = items; __rowsEv = ev; __rows = out;
    return out;
  }

  function summary() {
    var rows = table();
    var s = { total: rows.length, documented: 0, undocumented: 0, sameUnit: 0, convertible: 0, mismatch: 0, noPrices: 0, sellComputed: 0, buyComputed: 0, sellMissing: 0, buyMissing: 0, units: {} };
    rows.forEach(function (r) {
      if (r.documented) s.documented++; else s.undocumented++;
      if (r.sameUnit) s.sameUnit++;
      if (r.status === 'ok' || r.status === 'mismatch' || r.status === 'no_prices') s.convertible++;
      if (r.status === 'mismatch') s.mismatch++;
      if (r.status === 'no_prices') s.noPrices++;
      if (r.sellStatus === 'computed') s.sellComputed++;
      if (r.buyStatus === 'computed') s.buyComputed++;
      if (r.sellStatus === 'missing' || r.sellStatus === 'no_small') s.sellMissing++;
      if (r.buyStatus === 'missing' || r.buyStatus === 'no_small') s.buyMissing++;
      if (r.u1) s.units[r.u1] = (s.units[r.u1] || 0) + 1;
    });
    return s;
  }

  /* ---------- 5) التحويل ---------- */
  function find(code) {
    var c = String(code == null ? '' : code).trim();
    var rows = table();
    for (var i = 0; i < rows.length; i++) if (rows[i].code === c) return rows[i];
    return null;
  }
  function convert(qty, fromUnit, toUnit, code) {
    var q = num(qty);
    if (q == null) return { ok: false, qty: null, reason: 'كمية غير رقمية' };
    var row = find(code);
    if (!row) return { ok: false, qty: null, reason: 'الصنف مش في بطاقة الأصناف' };
    var a = canonUnit(fromUnit), b = canonUnit(toUnit);
    if (!a || !b) return { ok: false, qty: null, reason: 'وحدة غير معروفة' };
    if (a === b) return { ok: true, qty: q, reason: '' };
    if (!row.documented) return { ok: false, qty: null, reason: 'التحويل غير موثّق' };
    if (row.sameUnit) return { ok: false, qty: null, reason: 'الوحدة الكبرى نفس الصغرى في البطاقة' };
    /* pack = عدد الوحدات الصغرى في الوحدة الكبرى (40 قطعه في الكرتونه).
       صغرى -> كبرى: قسمة · كبرى -> صغرى: ضرب. */
    if (a === row.u1 && b === row.u2) return { ok: true, qty: r3(q / row.pack), reason: '' };
    if (a === row.u2 && b === row.u1) return { ok: true, qty: r3(q * row.pack), reason: '' };
    return { ok: false, qty: null, reason: 'الوحدة مش من وحدات الصنف في البطاقة' };
  }

  /* ---------- 6) CSV ---------- */
  var CSV_HEAD = ['item_code', 'item_name', 'unit1_raw', 'unit2_raw', 'unit1', 'unit2', 'pack',
    'sell_small', 'sell_big_card', 'sell_big_calc', 'sell_diff', 'sell_status',
    'buy_small', 'buy_big_card', 'buy_big_calc', 'buy_diff', 'buy_status', 'status', 'note'];
  function csvCell(v) {
    if (v == null) return '';
    var s = String(v);
    /* v820 (أمن): اسم صنف أو كود بيبدأ بـ = أو + أو - أو @ كان بيتنفّذ كمعادلة
       أول ما الملف يتفتح في Excel — يعني بيانات الملف بتتحوّل لأوامر على جهاز
       اللي بيفتحه. بنحطّ علامة اقتباس قبل أي خلية زي دي عشان تفضل نص. */
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csv() {
    var rows = table();
    var out = [CSV_HEAD.join(',')];
    rows.forEach(function (r) {
      out.push([r.code, r.name, r.u1raw, r.u2raw, r.u1, r.u2, r.pack == null ? '' : r.pack,
        r.sellSmall, r.sellBigCard, r.sellBigCalc, r.sellDiff, r.sellStatus,
        r.buySmall, r.buyBigCard, r.buyBigCalc, r.buyDiff, r.buyStatus, r.status, r.note].map(csvCell).join(','));
    });
    return out.join('\r\n');
  }

  /* ---------- 7) الواجهة ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var CSS_ID = 'hsxu-css';
  function injectCss() {
    if (!HAS_DOM || document.getElementById(CSS_ID)) return;
    var css = ''
      + '.hsxu-card{background:var(--card,#151f32);border:1px solid var(--line,rgba(148,163,184,.16));border-radius:16px;padding:14px 16px;margin:0 0 12px}'
      + '.hsxu-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}'
      + '.hsxu-head h2{margin:0;font-size:15px;font-weight:800;color:var(--text,#f1f5f9)}'
      + '.hsxu-sub{color:var(--muted,#94a3b8);font-size:12px;margin:6px 0 0;line-height:1.6}'
      + '.hsxu-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:12px 0}'
      + '.hsxu-kpi{background:var(--card-2,#1b2840);border:1px solid var(--line,rgba(148,163,184,.16));border-radius:12px;padding:9px 12px}'
      + '.hsxu-kpi b{display:block;font-size:19px;color:var(--text,#f1f5f9);font-variant-numeric:tabular-nums}'
      + '.hsxu-kpi span{font-size:11.5px;color:var(--muted,#94a3b8)}'
      + '.hsxu-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}'
      + '.hsxu-btn{font:inherit;font-size:13px;font-weight:700;border-radius:10px;padding:8px 14px;cursor:pointer;border:1px solid var(--line,rgba(148,163,184,.3));background:var(--card-2,#1b2840);color:var(--text,#f1f5f9)}'
      + '.hsxu-btn:focus-visible{outline:3px solid var(--info,#38bdf8);outline-offset:2px}'
      + '.hsxu-btn-primary{background:var(--info-bg,rgba(56,189,248,.15));border-color:var(--info,#38bdf8);color:var(--text,#f1f5f9)}'
      + '.hsxu-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}'
      + '.hsxu-card input.hsxu-search{flex:1 1 220px;min-width:160px;font:inherit;font-size:13px;padding:8px 12px;border-radius:10px;border:1px solid var(--line,rgba(148,163,184,.3));background:var(--card-2,#1b2840);color:var(--text,#f1f5f9);-webkit-appearance:none;appearance:none}'
      + '.hsxu-chip{font:inherit;font-size:12px;padding:6px 12px;border-radius:999px;border:1px solid var(--line,rgba(148,163,184,.3));background:transparent;color:var(--muted,#94a3b8);cursor:pointer}'
      + '.hsxu-chip[aria-pressed="true"]{background:var(--info-bg,rgba(56,189,248,.15));border-color:var(--info,#38bdf8);color:var(--text,#f1f5f9);font-weight:700}'
      + '.hsxu-chip:focus-visible{outline:3px solid var(--info,#38bdf8);outline-offset:2px}'
      + '.hsxu-scroll{overflow:auto;max-height:60vh;border:1px solid var(--line,rgba(148,163,184,.16));border-radius:12px}'
      + '.hsxu-tbl{width:100%;border-collapse:collapse;font-size:12.5px}'
      + '.hsxu-tbl th{position:sticky;top:0;background:var(--card-2,#1b2840);color:var(--text,#f1f5f9);text-align:right;padding:9px 8px;font-size:11.5px;line-height:1.35;white-space:normal;vertical-align:bottom;border-bottom:1px solid var(--line,rgba(148,163,184,.16));z-index:1}'
      + '.hsxu-tbl td{padding:7px 8px;border-bottom:1px solid var(--line,rgba(148,163,184,.1));color:var(--text,#f1f5f9);white-space:nowrap;font-variant-numeric:tabular-nums}'
      + '.hsxu-tbl td.hsxu-name{white-space:normal;min-width:150px}'
      + '.hsxu-tbl td.hsxu-status{white-space:normal;min-width:104px}'
      + '.hsxu-code{display:block;color:var(--muted,#94a3b8);font-size:10.5px}'
      + '.hsxu-dash{color:var(--muted,#94a3b8)}'
      + '.hsxu-b{display:inline-block;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700;white-space:nowrap}'
      + '.hsxu-ok{background:var(--ok-bg,rgba(16,185,129,.15));color:var(--ok,#34d399)}'
      + '.hsxu-warn{background:var(--warn-bg,rgba(245,158,11,.15));color:var(--warn,#fbbf24)}'
      + '.hsxu-bad{background:var(--bad-bg,rgba(244,63,94,.15));color:var(--bad,#fb7185)}'
      + '.hsxu-foot{color:var(--muted,#94a3b8);font-size:11.5px;margin-top:8px;line-height:1.6}'
      + '.hsxu-empty{padding:16px;text-align:center;color:var(--muted,#94a3b8);font-size:13px}';
    var st = document.createElement('style');
    st.id = CSS_ID;
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  function badge(r) {
    var cls = r.status === 'ok' ? 'hsxu-ok' : (r.status === 'mismatch' ? 'hsxu-bad' : 'hsxu-warn');
    return '<span class="hsxu-b ' + cls + '">' + esc(r.statusLabel) + '</span>';
  }
  function cellPrice(v, extra) {
    if (v == null) return '<span class="hsxu-dash">—</span>';
    return fmt(v) + (extra || '');
  }

  function rowsHtml(rows) {
    if (!rows.length) return '<tr><td colspan="11" class="hsxu-empty">مفيش أصناف مطابقة للفلتر.</td></tr>';
    return rows.map(function (r) {
      return '<tr>'
        + '<td class="hsxu-name">' + esc(r.name) + '<span class="hsxu-code">' + esc(r.code) + '</span></td>'
        + '<td>' + esc(r.u1Label || '—') + '</td>'
        + '<td>' + esc(r.u2Label || '—') + '</td>'
        + '<td>' + (r.pack != null ? fmt(r.pack) : '<span class="hsxu-dash">—</span>') + '</td>'
        + '<td>' + cellPrice(r.sellSmall) + '</td>'
        + '<td>' + cellPrice(r.sellBigCard) + '</td>'
        + '<td>' + (r.sellBigCalc != null ? cellPrice(r.sellBigCalc) : '<span class="hsxu-dash">—</span>') + '</td>'
        + '<td>' + cellPrice(r.buySmall) + '</td>'
        + '<td>' + cellPrice(r.buyBigCard) + '</td>'
        + '<td>' + (r.buyBigCalc != null ? cellPrice(r.buyBigCalc) : '<span class="hsxu-dash">—</span>') + '</td>'
        + '<td class="hsxu-status">' + badge(r) + '</td>'
        + '</tr>';
    }).join('');
  }
  var THEAD = '<thead><tr>'
    + '<th scope="col">الصنف</th>'
    + '<th scope="col">الوحدة الصغرى</th>'
    + '<th scope="col">الوحدة الكبرى</th>'
    + '<th scope="col">المعامل</th>'
    + '<th scope="col">بيع الصغرى</th>'
    + '<th scope="col">بيع الكبرى (بطاقة)</th>'
    + '<th scope="col">بيع الكبرى (محسوب)</th>'
    + '<th scope="col">شراء الصغرى</th>'
    + '<th scope="col">شراء الكبرى (بطاقة)</th>'
    + '<th scope="col">شراء الكبرى (محسوب)</th>'
    + '<th scope="col">الحالة</th>'
    + '</tr></thead>';

  var ui = { q: '', filter: 'all' };
  function filtered() {
    var rows = table();
    var q = norm(ui.q);
    return rows.filter(function (r) {
      if (ui.filter === 'ok' && r.status !== 'ok') return false;
      if (ui.filter === 'undocumented' && r.status !== 'undocumented') return false;
      if (ui.filter === 'same_unit' && r.status !== 'same_unit') return false;
      if (ui.filter === 'mismatch' && r.status !== 'mismatch') return false;
      if (!q) return true;
      return norm(r.name).indexOf(q) !== -1 || norm(r.code).indexOf(q) !== -1;
    });
  }

  function cardHtml() {
    var s = summary();
    return '<div class="hsxu-card" id="hsxUnitsCard">'
      + '<div class="hsxu-head"><h2>ربط الوحدات بمعاملات التحويل</h2>'
      + '<span class="hsxu-b hsxu-ok">' + s.total + ' صنف</span></div>'
      + '<p class="hsxu-sub">الوحدات من بطاقة الصنف في الباك. سعر الوحدة الكبرى = سعر الصغرى × معامل التعبئة. '
      + 'أي صنف معامله غير موثّق بيظهر «التحويل غير موثّق» ومش بيتحوّل تلقائي.</p>'
      + '<div class="hsxu-kpis">'
      + '<div class="hsxu-kpi"><b>' + s.documented + '</b><span>معامل موثّق</span></div>'
      + '<div class="hsxu-kpi"><b>' + s.convertible + '</b><span>جاهز للتحويل</span></div>'
      + '<div class="hsxu-kpi"><b>' + s.undocumented + '</b><span>التحويل غير موثّق</span></div>'
      + '<div class="hsxu-kpi"><b>' + s.sameUnit + '</b><span>الوحدة الكبرى نفس الصغرى</span></div>'
      + '<div class="hsxu-kpi"><b>' + s.mismatch + '</b><span>مخالف (للمراجعة)</span></div>'
      + '</div>'
      + '<div class="hsxu-actions">'
      + '<button type="button" class="hsxu-btn hsxu-btn-primary" id="hsxuToggle" aria-expanded="false" aria-controls="hsxuPanel">اعرض الجدول الكامل</button>'
      + '<button type="button" class="hsxu-btn" id="hsxuPrint">طباعة الجدول</button>'
      + '<button type="button" class="hsxu-btn" id="hsxuCsv">تنزيل CSV</button>'
      + '</div>'
      + '<div id="hsxuPanel" hidden></div>'
      + '</div>';
  }

  function panelHtml() {
    var rows = filtered();
    var s = summary();
    return '<div class="hsxu-tools">'
      + '<label for="hsxuQ" class="hsxu-dash" style="position:absolute;right:-9999px">بحث في الأصناف</label>'
      + '<input id="hsxuQ" class="hsxu-search" type="search" placeholder="دوّر باسم الصنف أو الكود" value="' + esc(ui.q) + '">'
      + '<button type="button" class="hsxu-chip" data-hsxu-filter="all" aria-pressed="' + (ui.filter === 'all') + '">الكل (' + s.total + ')</button>'
      + '<button type="button" class="hsxu-chip" data-hsxu-filter="ok" aria-pressed="' + (ui.filter === 'ok') + '">موثّق</button>'
      + '<button type="button" class="hsxu-chip" data-hsxu-filter="undocumented" aria-pressed="' + (ui.filter === 'undocumented') + '">غير موثّق (' + s.undocumented + ')</button>'
      + '<button type="button" class="hsxu-chip" data-hsxu-filter="same_unit" aria-pressed="' + (ui.filter === 'same_unit') + '">وحدة مكررة (' + s.sameUnit + ')</button>'
      + '<button type="button" class="hsxu-chip" data-hsxu-filter="mismatch" aria-pressed="' + (ui.filter === 'mismatch') + '">مخالف (' + s.mismatch + ')</button>'
      + '</div>'
      + '<div class="hsxu-scroll" role="region" aria-label="جدول ربط الوحدات" tabindex="0"><table class="hsxu-tbl"><caption class="hsxu-dash" style="position:absolute;right:-9999px">جدول ربط الوحدات بمعاملات التحويل</caption>'
      + THEAD + '<tbody id="hsxuBody">' + rowsHtml(rows) + '</tbody></table></div>'
      + '<p class="hsxu-foot" id="hsxuCount">بيظهر ' + rows.length + ' من ' + s.total + ' صنف.</p>';
  }

  function wireCard(card) {
    var tg = card.querySelector('#hsxuToggle');
    var panel = card.querySelector('#hsxuPanel');
    if (tg && panel) {
      tg.onclick = function () {
        var open = panel.hasAttribute('hidden');
        if (open) { panel.innerHTML = panelHtml(); panel.removeAttribute('hidden'); wirePanel(panel); }
        else { panel.setAttribute('hidden', ''); panel.innerHTML = ''; }
        tg.setAttribute('aria-expanded', open ? 'true' : 'false');
        tg.textContent = open ? 'اخفي الجدول' : 'اعرض الجدول الكامل';
      };
    }
    var pb = card.querySelector('#hsxuPrint');
    if (pb) pb.onclick = function () { print(); };
    var cb = card.querySelector('#hsxuCsv');
    if (cb) cb.onclick = function () { downloadCsv(); };
  }

  function wirePanel(panel) {
    var q = panel.querySelector('#hsxuQ');
    if (q) q.oninput = function () {
      ui.q = q.value;
      var body = panel.querySelector('#hsxuBody');
      var rows = filtered();
      if (body) body.innerHTML = rowsHtml(rows);
      var c = panel.querySelector('#hsxuCount');
      if (c) c.textContent = 'بيظهر ' + rows.length + ' من ' + summary().total + ' صنف.';
    };
    Array.prototype.forEach.call(panel.querySelectorAll('[data-hsxu-filter]'), function (b) {
      b.onclick = function () {
        ui.filter = b.getAttribute('data-hsxu-filter');
        Array.prototype.forEach.call(panel.querySelectorAll('[data-hsxu-filter]'), function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        var body = panel.querySelector('#hsxuBody');
        var rows = filtered();
        if (body) body.innerHTML = rowsHtml(rows);
        var c = panel.querySelector('#hsxuCount');
        if (c) c.textContent = 'بيظهر ' + rows.length + ' من ' + summary().total + ' صنف.';
      };
    });
  }

  function mount() {
    if (!HAS_DOM) return;
    injectCss();
    var v = document.getElementById('view-prices-x');
    if (!v || !v.classList || !v.classList.contains('active')) return;
    if (v.querySelector('#hsxUnitsCard')) return;
    if (!v.querySelector('.pl-sheet') && !v.querySelector('table')) return;
    var wrap = document.createElement('div');
    wrap.innerHTML = cardHtml();
    var card = wrap.firstChild;
    v.insertBefore(card, v.firstChild);
    wireCard(card);
  }

  var __t = null;
  function schedule() {
    if (__t) clearTimeout(__t);
    __t = setTimeout(function () { __t = null; try { mount(); } catch (e) { } }, 350);
  }

  /* ---------- 8) الطباعة ---------- */
  function printHtml() {
    var rows = table();
    var s = summary();
    var logo = '';
    try { logo = (root.location && root.location.href) ? new URL('logo.jpg', root.location.href).href : 'logo.jpg'; } catch (e) { logo = 'logo.jpg'; }
    var body = rows.map(function (r) {
      return '<tr>'
        + '<td class="n">' + esc(r.name) + '</td>'
        + '<td>' + esc(r.u1Label || '—') + '</td>'
        + '<td>' + esc(r.u2Label || '—') + '</td>'
        + '<td>' + (r.pack != null ? fmt(r.pack) : '—') + '</td>'
        + '<td>' + (r.sellSmall != null ? fmt(r.sellSmall) : '—') + '</td>'
        + '<td>' + (r.sellBigCard != null ? fmt(r.sellBigCard) : '—') + '</td>'
        + '<td>' + (r.sellBigCalc != null ? fmt(r.sellBigCalc) : '—') + '</td>'
        + '<td>' + (r.buySmall != null ? fmt(r.buySmall) : '—') + '</td>'
        + '<td>' + (r.buyBigCard != null ? fmt(r.buyBigCard) : '—') + '</td>'
        + '<td>' + (r.buyBigCalc != null ? fmt(r.buyBigCalc) : '—') + '</td>'
        + '<td class="st ' + (r.status === 'ok' ? 'ok' : (r.status === 'mismatch' ? 'bad' : 'warn')) + '">' + esc(r.statusLabel) + '</td>'
        + '</tr>';
    }).join('');
    var css = '<style>'
      + '@page{size:A4 landscape;margin:8mm}'
      + 'body{margin:0;font-family:Cairo,"Segoe UI",Tahoma,Arial,sans-serif;color:#111;background:#fff}'
      + '.sheet{border:1px solid #d7dee8;border-radius:6px;overflow:hidden}'
      + '.hd{background:#16324f;color:#fff;display:flex;justify-content:space-between;align-items:center;padding:8px 12px;gap:10px}'
      + '.br{display:flex;align-items:center;gap:8px}.br img{width:46px;height:auto;background:#fff;border-radius:5px;padding:2px}'
      + '.br b{display:block;font-size:19px;line-height:1.1}.br span{display:block;font-size:11px;opacity:.9}'
      + '.ti{text-align:left}.ti h1{margin:0 0 4px;font-size:15px}.ti i{font-style:normal;font-size:10.5px;opacity:.9}'
      + '.rl{height:3px;background:#c62828}'
      + '.kp{display:flex;gap:14px;flex-wrap:wrap;padding:6px 12px;background:#f4f8fd;font-size:10px;color:#16324f;border-bottom:1px solid #dce9f7}'
      + '.kp b{font-size:11px}'
      + 'table{width:100%;border-collapse:collapse;font-size:8.4px}'
      + 'thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}'
      + 'th{background:#16324f;color:#fff;padding:4px 5px;text-align:right;font-size:8.6px}'
      + 'td{padding:2.6px 5px;border-bottom:1px solid #e3e9f1;text-align:right;white-space:nowrap}'
      + 'td.n{white-space:normal;min-width:120px}'
      + '.hsxu-scroll{overflow:visible!important;max-height:none!important;height:auto!important}'
      + '@media print{#hsxuPanel{display:block!important}}'
      + 'tbody tr:nth-child(even) td{background:#f7fafd}'
      + '.st{font-weight:800}.st.ok{color:#0f7a4f}.st.warn{color:#9a5b00}.st.bad{color:#c62828}'
      + '.ft{background:#16324f;color:#fff;display:flex;justify-content:space-between;padding:6px 12px;font-size:9px}'
      + '</style>';
    var kp = '<div class="kp">'
      + '<span>أصناف: <b>' + s.total + '</b></span>'
      + '<span>معامل موثّق: <b>' + s.documented + '</b></span>'
      + '<span>جاهز للتحويل: <b>' + s.convertible + '</b></span>'
      + '<span>التحويل غير موثّق: <b>' + s.undocumented + '</b></span>'
      + '<span>وحدة مكررة: <b>' + s.sameUnit + '</b></span>'
      + '<span>مخالف: <b>' + s.mismatch + '</b></span>'
      + '</div>';
    return '<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>جدول ربط الوحدات</title>' + css + '</head><body>'
      + '<div class="sheet"><div class="hd">'
      + '<div class="br"><img src="' + esc(logo) + '" alt=""><div><b>الحاج سلامة</b><span>للمجمدات</span></div></div>'
      + '<div class="ti"><h1>جدول ربط وحدات الأصناف بمعاملات التحويل</h1><i>' + new Date().toLocaleDateString('ar-EG') + ' · الأسعار بالجنيه المصري</i></div>'
      + '</div><div class="rl"></div>' + kp
      + '<table><thead><tr><th>الصنف</th><th>الوحدة الصغرى</th><th>الوحدة الكبرى</th><th>المعامل</th>'
      + '<th>بيع الصغرى</th><th>بيع الكبرى (بطاقة)</th><th>بيع الكبرى (محسوب)</th>'
      + '<th>شراء الصغرى</th><th>شراء الكبرى (بطاقة)</th><th>شراء الكبرى (محسوب)</th><th>الحالة</th></tr></thead>'
      + '<tbody>' + body + '</tbody></table>'
      + '<div class="ft"><span>الحاج سلامة للمجمدات</span><span>سعر الكبرى = سعر الصغرى × معامل التعبئة · «التحويل غير موثّق» معناه مفيش معامل في بطاقة الصنف</span></div>'
      + '</div></body></html>';
  }
  function print() {
    if (!HAS_DOM) return;
    var w = root.open('', '_blank');
    if (!w) { try { root.alert('المتصفح منع فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة وجرب تاني.'); } catch (e) { } return; }
    w.document.open();
    w.document.write(printHtml());
    w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) { } }, 400);
  }
  function downloadCsv() {
    if (!HAS_DOM) return;
    try {
      var blob = new Blob(['\uFEFF' + csv()], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'units-map-v249.csv';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    } catch (e) { }
  }

  /* ---------- 9) التركيب ---------- */
  function install() {
    if (!HAS_DOM) return;
    injectCss();
    try {
      /* v473: بيعيد الحساب بس لما شاشة الأسعار تكون نشطة. */
      var __pricesActive = function () {
        try { var v = document.getElementById('view-prices-x'); return !!v && v.classList.contains('active'); } catch (e) { return false; }
      };
      var mo = new MutationObserver(function () { if (__pricesActive()) schedule(); });
      mo.observe(document.body, { childList: true, subtree: true });
    } catch (e) { }
    /* v642 (بلاغ المالك 31/12): طباعة الصفحة (Ctrl+P) كانت بتطبع الجدول وهو مطوي،
       فتطلع صفوف ناقصة من غير تحذير. بنفتح الجدول الكامل قبل أي طباعة وبنرجّعه
       زي ما كان بعدها — الطباعة بقت تطبع الجدول الكامل دايمًا. */
    try {
      var __autoOpen = function () {
        try {
          var card = document.getElementById('hsxUnitsCard');
          var panel = card && card.querySelector('#hsxuPanel');
          if (!panel || !panel.hasAttribute('hidden')) return;
          panel.innerHTML = panelHtml();
          panel.removeAttribute('hidden');
          panel.setAttribute('data-hsxu-autopen', '1');
          wirePanel(panel);
          var tg = card.querySelector('#hsxuToggle');
          if (tg) { tg.setAttribute('aria-expanded', 'true'); tg.textContent = 'اخفي الجدول'; }
        } catch (eAO) { }
      };
      var __autoClose = function () {
        try {
          var panel = document.querySelector('#hsxuPanel[data-hsxu-autopen]');
          if (!panel) return;
          panel.setAttribute('hidden', '');
          panel.innerHTML = '';
          panel.removeAttribute('data-hsxu-autopen');
          var tg = document.getElementById('hsxuToggle');
          if (tg) { tg.setAttribute('aria-expanded', 'false'); tg.textContent = 'اعرض الجدول الكامل'; }
        } catch (eAC) { }
      };
      root.addEventListener('beforeprint', __autoOpen);
      root.addEventListener('afterprint', __autoClose);
      /* Safari/بعض المتصفحات بتستخدم matchMedia بدل الأحداث */
      try {
        if (root.matchMedia) {
          var __mq = root.matchMedia('print');
          var __mqh = function (m) { if (m && m.matches) __autoOpen(); else __autoClose(); };
          if (__mq.addEventListener) __mq.addEventListener('change', __mqh);
          else if (__mq.addListener) __mq.addListener(__mqh);
        }
      } catch (eMQ) { }
      root.__hsxUnitsPrintFull = { open: __autoOpen, close: __autoClose };
    } catch (eBP) { }
    schedule();
    /* إعادة حساب بعد أي رفع جديد */
    var _use = root.HSBI_USE_DATA;
    if (typeof _use === 'function' && !_use.__v249) {
      var wrapped = function () { var r = _use.apply(this, arguments); __items = null; __rows = null; __ev = null; try { schedule(); } catch (e) { } return r; };
      wrapped.__v249 = true;
      root.HSBI_USE_DATA = wrapped;
    }
  }

  root.HSX_UNITS = {
    version: V,
    units: UNIT_DEFS.map(function (u) { return { key: u.key, label: u.label }; }),
    canonUnit: canonUnit,
    unitKey: unitKey,
    unitLabel: unitLabel,
    table: table,
    summary: summary,
    convert: convert,
    csv: csv,
    printHtml: printHtml,
    print: print,
    mount: mount
  };

  if (HAS_DOM) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(install, 0); });
    else setTimeout(install, 0);
  }
})(typeof window !== 'undefined' ? window : globalThis);
