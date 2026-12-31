/* hs-ai-tools.js — v266: طبقة أدوات المساعد (سؤال → أداة → نتيجة → جواب).
   كل أداة دالة نقية بتقرا من محرك الحساب المعتمد في المنصة (HSX/HSBI) — مفيش أي حساب
   جديد هنا، ومفيش أي بيانات بتطلع من الجهاز. الأرقام بتتنسّق قبل العرض. */
(function (root) {
  'use strict';
  function H() { return root.HSX || null; }
  function D() { try { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function m2(x) { return (Math.round((Number(x) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function rows(id) { try { var g = H() && H()._srcGet ? H()._srcGet() : null; return (g && g.rows && g.rows[id]) || []; } catch (e) { return []; } }
  function iso(v) { var s = String(v == null ? '' : v).trim(); var m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/); if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2); return ''; }
  function day() { try { return (H() && H()._day) ? H()._day() : ''; } catch (e) { return ''; } }
  function custBal(c) { try { return Number(H()._custBal(c)) || 0; } catch (e) { return 0; } }

  /* ---------- الأدوات ---------- */
  function searchCustomer(q) {
    var t = String(q || '').trim();
    if (!t) return [];
    var out = [];
    (D().customers || []).forEach(function (c) {
      var n = String(c.name || ''), code = String(c.code == null ? '' : c.code);
      if (n.indexOf(t) >= 0 || code === t || n.indexOf(t.replace(/^(ال)/, '')) >= 0) out.push({ code: code, name: n, balance: Math.round(custBal(c) * 100) / 100 });
    });
    return out.slice(0, 10);
  }
  function customerBalance(code) {
    var c = (D().customers || []).filter(function (x) { return String(x.code) === String(code); })[0];
    if (!c) return null;
    return { code: String(c.code), name: String(c.name || ''), balance: Math.round(custBal(c) * 100) / 100 };
  }
  function customerStatement(code, from, to) {
    try {
      var st = (root.HSBI_CUSTOMERS && root.HSBI_CUSTOMERS.statement) ? (root.HSBI_CUSTOMERS.statement(String(code)) || []) : [];
      var f = iso(from), t2 = iso(to);
      if (f || t2) st = st.filter(function (r) { var d = iso(r.date); if (!d) return true; if (f && d < f) return false; if (t2 && d > t2) return false; return true; });
      var c = customerBalance(code);
      return { code: String(code), name: c ? c.name : '', rows: st.length, balance: c ? c.balance : null };
    } catch (e) { return { code: String(code), rows: 0, balance: null }; }
  }
  /* v397 — مقارنة كيانين بالاسم: «قارن مبيعات <اسم> و<اسم>». */
  function namesInText(txt, list) {
    var t = String(txt || ''), hits = [];
    (list || []).forEach(function (x) {
      var nm = String((x && x.name) || '').trim();
      if (nm.length < 3) return;
      var at = t.indexOf(nm);
      if (at >= 0) hits.push({ at: at, len: nm.length, row: x });
    });
    hits.sort(function (a, b) { return a.at - b.at || b.len - a.len; });
    var out = [], used = [];
    hits.forEach(function (h) {
      var nm = String(h.row.name || '').trim();
      if (used.some(function (u) { return u.indexOf(nm) >= 0 || nm.indexOf(u) >= 0; })) return;
      used.push(nm); out.push(h.row);
    });
    return out;
  }
  function custSalesTotal(code) {
    var t = 0, n = 0;
    (D().invoices || []).forEach(function (v) {
      if (!v || v.kind !== 'sale') return;
      if (String(v.customer_code) !== String(code)) return;
      t += Number(v.total) || 0; n++;
    });
    return { total: Math.round(t * 100) / 100, count: n };
  }
  function compareCustomers(a, b) {
    var ca = customerBalance(String(a.code)), cb = customerBalance(String(b.code));
    if (!ca || !cb) return null;
    var sa = custSalesTotal(a.code), sb = custSalesTotal(b.code);
    return {
      a: { code: ca.code, name: ca.name, sales: sa.total, invoices: sa.count, balance: ca.balance },
      b: { code: cb.code, name: cb.name, sales: sb.total, invoices: sb.count, balance: cb.balance },
      diffSales: Math.round((sa.total - sb.total) * 100) / 100,
      diffBalance: Math.round((ca.balance - cb.balance) * 100) / 100
    };
  }
  function topDebtors(n) {
    n = Number(n) > 0 ? Number(n) : 5;
    var out = (D().customers || []).map(function (c) { return { code: String(c.code), name: String(c.name || ''), balance: Math.round(custBal(c) * 100) / 100 }; })
      .filter(function (x) { return x.balance > 0; })
      .sort(function (a, b) { return b.balance - a.balance; });
    return out.slice(0, n);
  }
  function stoppedBuying(days) {
    days = Number(days) > 0 ? Number(days) : 90;
    var ref = day(); if (!ref) return [];
    var cut = new Date(ref + 'T00:00:00Z'); cut.setUTCDate(cut.getUTCDate() - days);
    var cutIso = cut.toISOString().slice(0, 10);
    var last = {};
    rows('sales').forEach(function (r) {
      var d = iso(r.date); if (!d) return;
      var k = String(r.customer || '').trim();
      if (!k) return;
      if (!last[k] || d > last[k]) last[k] = d;
    });
    var out = [];
    (D().customers || []).forEach(function (c) {
      var b = custBal(c);
      if (!(b > 0.009)) return;
      var l = last[String(c.name || '').trim()];
      if (!l || l < cutIso) out.push({ code: String(c.code), name: String(c.name || ''), balance: Math.round(b * 100) / 100, lastSale: l || '' });
    });
    return out.sort(function (a, b) { return b.balance - a.balance; });
  }
  function salesByPeriod(from, to) {
    var f = iso(from), t2 = iso(to);
    var sum = 0, n = 0;
    rows('sales').forEach(function (r) {
      var d = iso(r.date); if (!d) return;
      if (f && d < f) return; if (t2 && d > t2) return;
      sum += Number(r.total) || 0; n++;
    });
    return { from: f, to: t2, total: Math.round(sum * 100) / 100, count: n };
  }
  function salesByRep(from, to) {
    var f = iso(from), t2 = iso(to), map = {};
    rows('sales').forEach(function (r) {
      var d = iso(r.date); if (!d) return;
      if (f && d < f) return; if (t2 && d > t2) return;
      var k = String(r.seller || r.delegate || r.rep || 'غير محدد').trim() || 'غير محدد';
      map[k] = (map[k] || 0) + (Number(r.total) || 0);
    });
    return Object.keys(map).map(function (k) { return { rep: k, total: Math.round(map[k] * 100) / 100 }; }).sort(function (a, b) { return b.total - a.total; });
  }
  /* v396 — نفس مصدر شاشة الموردين (HSBI_SUPPLIERS.list) بدل الجدول الخام،
     عشان رد المساعد = رقم الكارت بالقرش. */
  function supSourceList() {
    var l = null;
    try { if (root.HSBI_SUPPLIERS && root.HSBI_SUPPLIERS.list) l = root.HSBI_SUPPLIERS.list(); } catch (e) { l = null; }
    if (!l || !l.length) { try { l = (D().suppliers || []); } catch (e2) { l = []; } }
    return l || [];
  }
  function supplierInText(txt) {
    var t = String(txt || '');
    var list = supSourceList(), best = null;
    /* v552 (عيب 30/12): «مديونية المورد 44 كام؟» كان بيرد بإجمالي الموردين لأن
       مطابقة الاسم مابتلاقيش «44». الكود الرقم بيتطابق الأول (صريح بعد «كود»،
       أو رقم واقف لوحده في سؤال عن مورد). */
    var cm = t.match(/(?:كود|code)\s*[:#]?\s*(\d{1,8})/i);
    if (!cm) cm = /مورد|المورد/.test(t) ? t.match(/(?:^|\s)(\d{1,8})(?=\s|$|[؟?،,.])/) : null;
    if (cm) {
      var k = String(cm[1]).replace(/^0+/, '');
      var byCode = list.filter(function (x) { return String((x && x.code) == null ? '' : x.code).trim().replace(/^0+/, '') === k; })[0];
      if (byCode) return byCode;
    }
    for (var i = 0; i < list.length; i++) {
      var nm = String((list[i] && list[i].name) || '').trim();
      if (nm.length < 3) continue;
      if (t.indexOf(nm) >= 0 && (!best || nm.length > String(best.name || '').length)) best = list[i];
    }
    return best;
  }
  function supplierBalance(name) {
    var t = String(name || '').trim();
    if (!t) return null;
    var list = supSourceList().filter(function (s) {
      return String((s && s.name) || '').indexOf(t) >= 0 || String((s && s.code) || '') === t;
    });
    if (!list.length) return null;
    var s = list[0];
    return { code: String(s.code || ''), name: String(s.name || ''), balance: Math.round((Number(s.balance) || 0) * 100) / 100 };
  }
  function topSuppliers(n) {
    n = Number(n) > 0 ? Number(n) : 5;
    return (D().suppliers || []).slice().sort(function (a, b) { return (Number(b.balance) || 0) - (Number(a.balance) || 0); })
      .slice(0, n).map(function (s) { return { code: String(s.code || ''), name: String(s.name || ''), balance: Math.round((Number(s.balance) || 0) * 100) / 100 }; });
  }
  /* الجرد بيسجل الرصيد في العمود bal — مش qty. (كان بيطلع 0 أصناف سالبة بالغلط.) */
  function qtyOf(r) {
    if (!r) return 0;
    var v = (r.bal != null && r.bal !== '') ? r.bal : (r.qty != null && r.qty !== '' ? r.qty : r.balance);
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }
  function stockItem(name) {
    var t = String(name || '').trim();
    var list = rows('stock').filter(function (r) { return String(r.name || r.item || '').indexOf(t) >= 0; });
    if (!list.length) return null;
    var r = list[0];
    return { name: String(r.name || r.item || ''), qty: qtyOf(r), value: r.value == null ? null : Number(r.value) };
  }
  function lowStock() {
    var out = rows('stock').filter(function (r) { var q = qtyOf(r); return isFinite(q) && q <= 0; });
    return { count: out.length, items: out.slice(0, 10).map(function (r) { return { name: String(r.name || r.item || ''), qty: qtyOf(r) }; }) };
  }
  function totals() {
    var t = {};
    try { t.suppliers = H()._supTotals ? H()._supTotals() : null; } catch (e) { t.suppliers = null; }
    try { var ct = H()._custTotals ? H()._custTotals() : null; t.customers = ct ? { net: ct.net, count: ct.count, positive: ct.positive, negative: ct.negative } : null; } catch (e) { t.customers = null; }
    /* v266 (عيب المراجع 28/12): كانت بتنقل الإجماليات بس، فأعداد الفواتير والدفعات
       كانت بتوصل صفر للنوايا الجديدة («عدد الفواتير» كان بيرد بيع 0 · شراء 0). */
    try {
      var l = H()._totals ? H()._totals() : null;
      if (l) {
        t.sales = l.sales; t.purchases = l.purchases; t.returns = l.returns;
        t.purchReturns = l.purchReturns; t.payments = l.payments;
        t.salesN = l.salesN; t.purchasesN = l.purchasesN; t.paymentsN = l.paymentsN;
      }
    } catch (e) { }
    return t;
  }

  var TOOLS = {
    searchCustomer: searchCustomer, customerBalance: customerBalance, customerStatement: customerStatement,
    topDebtors: topDebtors, stoppedBuying: stoppedBuying, salesByPeriod: salesByPeriod, salesByRep: salesByRep,
    supplierBalance: supplierBalance, topSuppliers: topSuppliers, stockItem: stockItem, lowStock: lowStock, totals: totals
  };

  /* ---------- راوتر محلي: سؤال → أداة (بالقوالب) ---------- */
  function nz(q) {
    return String(q || '')
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
      .replace(/[\u064B-\u065F\u0640]/g, '').replace(/[؟?،,!:]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function num(t, dflt) { var m = String(t).match(/(\d+)/); return m ? Number(m[1]) : dflt; }
  function route(question) {
    var t = nz(question), steps = [];
    if (!t) return null;
    /* v517: الأسئلة المقيّدة بالاسم تُترك لطبقة المساعد (مخزون صنف · مديونية عميل بالاسم) */
    var __qg = String(question || '');
    if (!/(?:ناقص|ناقصه|ناقصة|عدد|إجمالي|اجمالي|أصناف|اصناف|راكد|راكدة|سالب|سالبة|قيمة|قايمة|قائمة|كام\s*صنف|صنف\s+(?:في|فى)\s*المخزون)/.test(__qg)
        && (/(?:مخزون|كاميات|كمية)\s*(?:صنف|الصنف)|(?:صنف|الصنف)\s+[^\n]{2,40}\s*(?:كام|مخزون|رصيد)/.test(__qg))) return null;
    if (/(?:مديونية|مديونيه)/.test(__qg) && /(?:عميل|العميل)/.test(__qg) && !/(?:كل|جميع|إجمالي|اجمالي|أكبر|اكبر|قايمة|قائمة)/.test(__qg)) return null;
    /* v266: لو البيانات لسه ما اتحمّلتش، ممنوع نرد «مفيش» — ده عطل مش إجابة.
       بنرجّع null عشان المسار القديم (اللي بيقول «محتاج مفتاح») يشتغل. */
    try {
      var __d = D();
      if (!( (__d.customers || []).length || (__d.invoices || []).length || (__d.suppliers || []).length )) return null;
    } catch (e0) { }
    /* v266 (بلوكر 28/12): أي سؤال مقيّد (سنة · فترة · مندوب · يوم · نوع · كود) يتحسب على
       المقيّد نفسه، وممنوع يترد عليه بالإجمالي العام. لو مش قادر أقيّد → «مش فاهم». */
    /* v517 (مراجعة اللايف 30/12): الفترة كانت بتتلزق في اسم المندوب. */
    var __q0 = String(question || '').replace(/(مندوب\s+[^\n]{1,40}?)\s+(?:الشهر\s*(?:ده|الحالي|الحالى|اللي\s*فات|اللى\s*فات|الماضي|الماضى)|هذا\s*الشهر|النهاردة|النهارده|امبارح|أمس)/g, '$1');
    /* أسئلة مقيّدة بالاسم بيسألها مساعد المنصة (مخزون صنف · مديونية عميل بالاسم) —
       بنسيبها لطبقة المساعد اللي عندها الصنف والعميل، مش نرد عليها بالإجمالي. */
    var __q = nz(__q0);
    var __ref = day() || new Date().toISOString().slice(0, 10);
    var __buy = /شراء|مشتريات|مشتري/.test(__q);
    var __sell = /مبيعات|بيع|ايراد|إيراد/.test(__q) && !__buy;
    /* v565 (جولة 11 — 31/12): محلل الفترة الموحد هو المرجع. أي سؤال فيه تعبير زمني
       بيمر عليه الأول: صيغة مش مفهومة = رد صريح، وفترة مفيهاش فواتير = «غير متاح».
       ممنوع أي default صامت (كل الفترة / شهر 1 / الشهر ده) لما السؤال بيحدد فترة. */
    try {
      var __pAna = (root.HSX && root.HSX._askPeriod) ? root.HSX._askPeriod(question) : null;
      /* المقارنة بس لما السؤال فعلاً بيقارن — «الأسبوع اللي فات» مش مقارنة. */
      var __isCmp = /مقابل|مقارن|قارن/.test(t) || ((/الشهر اللي فات|الشهر الماضي/.test(t)) && (/الشهر ده|الشهر الحالي/.test(t)));
      /* ممنوع يخطف سؤال مقيّد باسم (مندوب/عميل/مورد/صنف) — ده لطبقة تانية. */
      var __isNamed = /مندوب|بائع|عميل|مورد|صنف/.test(t);
      if (__pAna && !__isCmp && !__isNamed) {
        if (__pAna.unknown) {
          return { text: 'مش فاهم الفترة المطلوبة' + (__pAna.msg ? (' — ' + __pAna.msg) : '') + ' — اكتبها كده: «شهر 12/2026» أو «من 2025-12-01 إلى 2025-12-31» أو «الربع الأول 2025». مفيش أرقام اتحسبت على فترة غلط.', steps: steps };
        }
        /* مبيعات بس — سؤال الشراء ميروحش لمسار المبيعات، وسؤال فيه «كام» عن فترة
           (زي «من يناير إلى مارس كام؟») بياخد المدى كامل مش أول شهر. */
        if (__pAna.from && __pAna.to && !__buy && (/مبيعات|بيع|ايراد|إيراد/.test(t) || /كام|قد\s*ايه|قدإيه|اجمالي|إجمالي/.test(t))) {
          var __ps = salesByPeriod(__pAna.from, __pAna.to);
          steps.push('salesByPeriod(' + __pAna.from + ',' + __pAna.to + ')');
          if (!__ps || !(Number(__ps.count) > 0)) return { text: 'مبيعات ' + __pAna.label + ': **غير متاح** — مفيش فواتير بيع مسجّلة في الفترة ' + __pAna.from + ' → ' + __pAna.to + '.', steps: steps, data: { from: __pAna.from, to: __pAna.to, count: 0, total: null } };
          return { text: 'مبيعات ' + __pAna.label + ' (' + __pAna.from + ' → ' + __pAna.to + '): **' + m2(__ps.total) + '** (' + __ps.count + ' فاتورة).', steps: steps, data: { from: __pAna.from, to: __pAna.to, count: __ps.count, total: __ps.total } };
        }
      }
    } catch (ePA) { }

    function __shift(d0, n) { var t = new Date(d0 + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
    /* أسماء الشهور: «مبيعات نوفمبر كام» · «نوفمبر 2025» */
    var __MON = { 'يناير': 1, 'فبراير': 2, 'مارس': 3, 'ابريل': 4, 'أبريل': 4, 'مايو': 5, 'يونيو': 6, 'يوليو': 7, 'اغسطس': 8, 'أغسطس': 8, 'سبتمبر': 9, 'اكتوبر': 10, 'أكتوبر': 10, 'نوفمبر': 11, 'ديسمبر': 12 };
    var __monName = null, __monNum = 0;
    Object.keys(__MON).forEach(function (k) { if (!__monName && __q.indexOf(k) >= 0) { __monName = k; __monNum = __MON[k]; } });
    var __monRange = null;
    if (__monName) {
      var __yM = __q.match(/(?:^|\s)((?:19|20)\d{2})(?:\s|$)/);
      var __yy = __yM ? Number(__yM[1]) : Number(__ref.slice(0, 4));
      var __mm = ('0' + __monNum).slice(-2);
      __monRange = { from: __yy + '-' + __mm + '-01', to: new Date(Date.UTC(__yy, __monNum, 0)).toISOString().slice(0, 10), label: __monName + ' ' + __yy };
    }
    /* فترة نسبية: آخر أسبوع · آخر شهر · آخر ٣ شهور · آخر N يوم · الأسبوع اللي فات */
    var __from = '', __to = '', __per = '';
    if (__monName || /آخر|اخر|أخر|ده|هذا|الحالي/.test(__q) || /اللي فات|الماضي|السابق/.test(__q) || /امبارح|أمس|امس|النهاردة|اليوم|نهارده/.test(__q)) {
      var __n = 0;
      if (/اسبوع|أسبوع/.test(__q)) __n = 7;
      else if (/شهور|شهر/.test(__q)) __n = (/3|ثلاث|٣/.test(__q)) ? 90 : 30;
      else if (/يوم|أيام|ايام/.test(__q)) __n = num(__q, 1);
      /* «الشهر اللي فات» = الشهر التقويمي السابق كامل (1 → آخر يوم)، مش 30 يوم متحركة. */
      if (/شهر/.test(__q) && /اللي فات|الماضي|السابق/.test(__q) && !/آخر|اخر/.test(__q)) {
        var __y0 = Number(__ref.slice(0, 4)), __m0 = Number(__ref.slice(5, 7));
        var __py = __m0 === 1 ? __y0 - 1 : __y0, __pm = __m0 === 1 ? 12 : __m0 - 1;
        __from = __py + '-' + ('0' + __pm).slice(-2) + '-01';
        __to = new Date(Date.UTC(__py, __pm, 0)).toISOString().slice(0, 10);
        __per = 'الشهر اللي فات';
        __n = 0;
      } else if (/شهر/.test(__q) && __buy && !/ده|هذا|الحالي/.test(__q)) {
        /* «فواتير شراء الشهر» = الشهر الحالي كامل — الفترة لازم تتفلتر مش تتجاهل. */
        __from = __ref.slice(0, 7) + '-01'; __to = __ref; __per = 'الشهر ده'; __n = 0;
      } else if (__monRange) { __from = __monRange.from; __to = __monRange.to; __per = __monRange.label; __n = 0;
      } else if (/امبارح|أمس|امس/.test(__q)) { __n = 1; __from = __shift(__ref, -1); __to = __from; __per = 'امبارح'; }
      else if (/النهاردة|اليوم|نهارده/.test(__q)) { __from = __ref; __to = __ref; __per = 'النهاردة'; }
      else if (__n) {
        var __prev = /اللي فات|الماضي|السابق/.test(__q);
        __to = __shift(__ref, __prev ? -__n : 0);
        __from = __shift(__to, -(__n - 1));
        __per = (__prev ? 'الفترة اللي فاتت (' : 'آخر ') + __n + ' يوم' + (__prev ? ')' : '');
      }
    }
    /* «فواتير شراء الشهر» (من غير «ده/اللي فات») = الشهر الحالي كامل. */
    if (!__from && /شهر/.test(__q) && __buy && !/اللي فات|الماضي|السابق|آخر|اخر|ده|هذا|الحالي/.test(__q)) {
      __from = __ref.slice(0, 7) + '-01'; __to = __ref; __per = 'الشهر ده';
    }
    function __purchHeads(f, t2) {
      var out = [];
      /* نفس مصدر إجمالي المشتريات: رؤوس فواتير الشراء من الباك (ext) لو موجودة،
         وإلا من d.invoices — عشان العدد يطابق 930 ومفيش رقمين لنفس السؤال. */
      var __src = null;
      try { var __ex = (D().ext || {}).buy_invoices; if (Array.isArray(__ex) && __ex.length) __src = __ex; } catch (eEX) { __src = null; }
      if (__src) {
        __src.forEach(function (v) {
          if (!v) return;
          /* نفس تعريف «مستند شراء» المستخدم في العدّ (kind/type أو نص «فاتورة شراء»). */
          var __k = String(v.kind || v.type || '').trim().toLowerCase();
          var __f = [v.type_raw, v.type_label, v.type_code, v.document_type, v.type, v.statement].map(function (x) { return String(x || '').trim().toLowerCase(); });
          var __isPD = __k === 'purchase' || __k === 'buy' || __f.some(function (x) { return x === 'purchase' || x === 'buy' || /^فاتورة\s+شراء(?:\s+رقم\s+\d+)?$/.test(x); });
          if (!__isPD) return;
          try { if (root.HSX_PURCH_EXCL && root.HSX_PURCH_EXCL.hit && root.HSX_PURCH_EXCL.hit(v)) return; } catch (eX2) { }
          var d2 = iso(v.date); if (!d2) return;
          if (f && d2 < f) return; if (t2 && d2 > t2) return;
          out.push(v);
        });
        return out;
      }
      try {
        (D().invoices || []).forEach(function (v) {
          if (String(v.kind || v.type) !== 'purchase') return;
          /* نفس قائمة الاستبعاد بتاعة المالك — عشان العدد يطابق إجمالي المشتريات (930). */
          try { if (root.HSX_PURCH_EXCL && root.HSX_PURCH_EXCL.hit && root.HSX_PURCH_EXCL.hit(v)) return; } catch (eX) { }
          var d = iso(v.date); if (!d) return;
          if (f && d < f) return; if (t2 && d > t2) return;
          out.push(v);
        });
      } catch (e0) { }
      return out;
    }
    /* كود عميل: «العميل 444 عليه كام» */
    var __cm = __q.match(/(?:عميل|كود)\s*(?:رقم\s*)?(\d{1,7})(?!\d)/);
    /* v434 (عيب المساعد): «إجمالي مبيعات العميل 444» كان بيرد بالرصيد — رقم تاني
       بثقة. لو السؤال عن مبيعات، بنجمع مدين كشف العميل ونقول إنه مبيعات. */
    var __asksSales = /مبيعات|بيع|إيراد|ايراد/.test(__q);
    if (__cm && __asksSales && !/فاتور\s*\d/.test(__q)) {
      var __sc = __cm[1];
      var __st2 = [];
      try { __st2 = (root.HSBI_CUSTOMERS && root.HSBI_CUSTOMERS.statement) ? (root.HSBI_CUSTOMERS.statement(String(__sc)) || []) : []; } catch (eSS) { __st2 = []; }
      steps.push('customerStatement(' + __sc + ')');
      if (!__st2.length) return { text: 'مش عندي حركات للعميل كود ' + __sc + ' في البيانات المحملة، فمش قادر أقول مجموع مبيعاته.', steps: steps };
      var __saleSum = 0, __saleN = 0;
      /* v443 (عيب المساعد 28/12): العدّاد كان بيعدّ كل الحركات (258) ويسميها
         فواتير، والشاشة بتقول 163. بنعدّ **فواتير البيع بس**، وبرقم فاتورة
         واحد لكل فاتورة — نفس عدّاد تبويب «الفواتير» في الكشف. */
      var __seenNo = Object.create(null);
      __st2.forEach(function (r) {
        if (!r || r.opening) return;
        var __t2 = String(r.type || '');
        if (__t2 && __t2 !== 'invoice') return;
        var __deb2 = Number(r.debit) || 0;
        if (!(__deb2 > 0)) return;            /* مدفوعات/مرتجعات مش فواتير بيع */
        var __no2 = String(r.number == null ? '' : r.number).trim();
        if (__no2) { if (__seenNo[__no2]) return; __seenNo[__no2] = 1; }
        __saleSum += __deb2; __saleN++;
      });
      __saleSum = Math.round(__saleSum * 100) / 100;
      var __bal2 = customerBalance(__sc);
      return {
        /* v444: عدّاد الفواتير اتشال من الرد — عدّاد الشاشة (تبويب «الفواتير» في الكشف)
           مش متاح للمساعد بشكل يضمن التطابق، وقاعدة صاحب المنصة: رقم مطابق أو مفيش عدّاد. */
        text: 'مبيعات العميل كود ' + __sc + (__bal2 ? (' «' + __bal2.name + '»') : '') + ': **' + m2(__saleSum) + '** — وده غير رصيده' + (__bal2 ? (' (**' + m2(__bal2.balance) + '** عليه).') : '.'),
        steps: steps, data: { code: __sc, sales: __saleSum, invoices: null, balance: __bal2 ? __bal2.balance : null }
      };
    }
    if (__cm && !/فاتور|مندوب|صنف/.test(__q)) {
      var __cc = __cm[1], __cb = customerBalance(__cc);
      steps.push('customerBalance(' + __cc + ')');
      if (__cb) return { text: 'العميل كود ' + __cc + ' «' + __cb.name + '»: عليه **' + m2(__cb.balance) + '**.', steps: steps, data: __cb };
      return { text: 'مفيش عميل بكود ' + __cc + ' في البيانات المحملة.', steps: steps };
    }
    /* مندوب: بالاسم أو بالكود (كود المندوب من جدول الموظفين) */
    var __dm = __q.match(/(?:مندوب|مناديب)\s+(.+)$/);
    if (__dm && /مبيعات|بيع|فاتور/.test(__q)) {
      var __raw = String(__dm[1]).replace(/كام|قد\s*ايه|عامل|عليه|ايه|إيه|بقى/g, ' ').replace(/\s+/g, ' ').trim();
      var __nm = __raw;
      if (/^\d+$/.test(__raw)) {
        var __emps = [];
        try { __emps = (D().employees || []) || []; } catch (e1) { __emps = []; }
        var __hit = null;
        __emps.forEach(function (e) { if (String(e && e.code) === __raw) __hit = e; });
        if (__hit) __nm = String(__hit.name || __hit.code);
        else {
          var __list = salesByRep('', '').filter(function (x) { return x.rep && x.rep !== 'غير محدد'; }).slice(0, 6);
          steps.push('reps()');
          return { text: 'مفيش كود مندوب ' + __raw + ' في البيانات المحملة (جدول الموظفين فاضي). اكتب اسم المندوب: ' + __list.map(function (x) { return x.rep + ' (' + m2(x.total) + ')'; }).join(' · ') + '.', steps: steps };
        }
      }
      if (__nm.length >= 2) {
        /* v536 (لايف 30/12): الفترة على مبيعات المندوب — نفس سؤال «الشهر ده». */
        var __rf = '', __rt = '';
        try {
          var __nw = new Date();
          var __is = function (d4) { return d4.getFullYear() + '-' + ('0' + (d4.getMonth() + 1)).slice(-2) + '-' + ('0' + d4.getDate()).slice(-2); };
          var __qtxt = String(question || '') + ' ' + String(__q || '');
          if (/الشهر\s*(ده|الحالي|الحالى)|هذا\s*الشهر/.test(__qtxt)) { __rf = __is(new Date(__nw.getFullYear(), __nw.getMonth(), 1)); __rt = __is(new Date(__nw.getFullYear(), __nw.getMonth() + 1, 0)); }
          else if (/الشهر\s*(اللي|اللى)\s*فات|الشهر\s*الماضي|الشهر\s*الماضى/.test(__qtxt)) { __rf = __is(new Date(__nw.getFullYear(), __nw.getMonth() - 1, 1)); __rt = __is(new Date(__nw.getFullYear(), __nw.getMonth(), 0)); }
        } catch (eRF) { __rf = ''; __rt = ''; }
        var __inR = function (d5) {
          var dd = String(d5 || '').slice(0, 10);
          if (!dd) return true;
          if (__rf && dd < __rf) return false;
          if (__rt && dd > __rt) return false;
          return true;
        };
        var __sum = 0, __n2 = 0, __grand = 0;
        rows('sales').forEach(function (r) {
          if (!__inR(r.date)) return;
          var __s = String(r.seller || '').trim();
          var __v = Number(r.total) || 0;
          __grand += __v;
          if (__s && __s.indexOf(__nm) >= 0) { __sum += __v; __n2++; }
        });
        steps.push('salesBySeller(' + __nm + ')');
        if (!__n2) {
          var __reps2 = salesByRep('', '').slice(0, 6).map(function (x) { return x.rep; });
          return { text: 'مفيش مندوب اسمه «' + __nm + '» في ملف المبيعات. المندوبين الموجودين: ' + __reps2.join(' · ') + '.', steps: steps };
        }
        __sum = Math.round(__sum * 100) / 100;
        var __pct = __grand ? Math.round(__sum / __grand * 1000) / 10 : 0;
        var __pTxt = (__rf || __rt) ? (' في الفترة ' + (__rf || 'البداية') + ' → ' + (__rt || 'النهاية')) : '';
        return { text: 'مبيعات المندوب «' + __nm + '»' + __pTxt + ': **' + m2(__sum) + '** (' + __n2 + ' فاتورة · ' + __pct + '% من إجمالي ' + m2(__grand) + ').', steps: steps, data: { rep: __nm, total: __sum, count: __n2, from: __rf, to: __rt } };
      }
    }
    /* v564 (عيب 31/12): شهر بصيغة ISO لوحده — «مبيعات 2026-11 كام؟» كان بيروح
       لمسار بحث عام ويرجع «مفيش نتيجة». أي YYYY-MM في السؤال = سؤال فترة. */
    if (/مبيعات|بيع|ايراد|إيراد/.test(__q)) {
      var __iso1 = __q.match(/(20\d{2})\s*-\s*(\d{1,2})(?!\d)/);
      if (__iso1) {
        var __yy3 = Number(__iso1[1]), __mm3 = Number(__iso1[2]);
        if (__mm3 >= 1 && __mm3 <= 12) {
          var __f3 = __yy3 + '-' + ('0' + __mm3).slice(-2) + '-01';
          var __t3 = new Date(Date.UTC(__yy3, __mm3, 0)).toISOString().slice(0, 10);
          var __s3 = salesByPeriod(__f3, __t3);
          steps.push('salesByPeriod(' + __f3 + ',' + __t3 + ')');
          if (!__s3 || !(Number(__s3.count) > 0)) return { text: 'مبيعات ' + __mm3 + '/' + __yy3 + ': **غير متاح** — مفيش فواتير بيع مسجّلة في الفترة ' + __f3 + ' → ' + __t3 + '.', steps: steps, data: { from: __f3, to: __t3, count: 0, total: null } };
          return { text: 'مبيعات ' + __mm3 + '/' + __yy3 + ' (' + __f3 + ' → ' + __t3 + '): **' + m2(__s3.total) + '** (' + __s3.count + ' فاتورة).', steps: steps, data: { from: __f3, to: __t3, count: __s3.count, total: __s3.total } };
        }
      }
    }
    /* v563 (عيب 31/12): الأرباع — «مبيعات الربع الأول» كان بيرجع «مفيش نتيجة»،
       و«الربع الأول 2025» كان بيرجع سنة كاملة. الربع = 3 شهور، والسنة المكتوبة
       في السؤال بتغلب سنة البيانات. */
    if (/ربع|الربع/.test(__q)) {
      var __qn = null;
      var __qmap = { 'الاول': 1, 'الأول': 1, 'التاني': 2, 'الثاني': 2, 'التالت': 3, 'الثالث': 3, 'الرابع': 4 };
      for (var __k in __qmap) { if (__q.indexOf(__k) !== -1) { __qn = __qmap[__k]; break; } }
      if (!__qn) { var __qd = __q.match(/الربع\s*(\d)/); if (__qd) __qn = Number(__qd[1]); }
      if (__qn && __qn >= 1 && __qn <= 4) {
        var __yy2 = (__q.match(/(?:^|\s)((?:19|20)\d{2})(?:\s|$)/) || [])[1] || String(new Date(day() || Date.now()).getFullYear());
        var __qf = (__qn - 1) * 3 + 1, __qt = __qf + 2;
        var __qfrom = __yy2 + '-' + ('0' + __qf).slice(-2) + '-01';
        var __qto = new Date(Date.UTC(Number(__yy2), __qt, 0)).toISOString().slice(0, 10);
        var __qs = salesByPeriod(__qfrom, __qto);
        steps.push('salesByPeriod(' + __qfrom + ',' + __qto + ')');
        if (!__qs || !(Number(__qs.count) > 0)) return { text: 'مبيعات الربع ' + __qn + ' من ' + __yy2 + ': **غير متاح** — مفيش فواتير بيع مسجّلة في الفترة ' + __qfrom + ' → ' + __qto + '.', steps: steps, data: { from: __qfrom, to: __qto, count: 0, total: null } };
        return { text: 'مبيعات الربع ' + __qn + ' من ' + __yy2 + ' (' + __qfrom + ' → ' + __qto + '): **' + m2(__qs.total) + '** (' + __qs.count + ' فاتورة).', steps: steps, data: { from: __qfrom, to: __qto, count: __qs.count, total: __qs.total } };
      }
    }
    /* سنة محددة: «مبيعات 2024 كام» · «فواتير شراء 2024» */
    var __ym = __q.match(/(?:^|\s)((?:19|20)\d{2})(?:\s|$)/);
    if (__ym && !__monRange && /مبيعات|بيع|فاتور|ايراد|إيراد|شراء|مشتريات/.test(__q) && !/شهر/.test(__q)) {
      var __y = __ym[1];
      if (__buy) {
        var __ph = __purchHeads(__y + '-01-01', __y + '-12-31');
        steps.push('purchHeads(' + __y + ')');
        if (!__ph.length) return { text: 'مفيش فواتير شراء مسجلة في سنة ' + __y + '.', steps: steps };
        var __pt = 0; __ph.forEach(function (v) { __pt += Number(v.total) || 0; });
        return { text: 'فواتير شراء سنة ' + __y + ': **' + __ph.length + '** فاتورة · إجمالي الرؤوس **' + m2(__pt) + '**.', steps: steps, data: { count: __ph.length, total: Math.round(__pt * 100) / 100 } };
      }
      var __yr = salesByPeriod(__y + '-01-01', __y + '-12-31');
      steps.push('salesByPeriod(' + __y + ')');
      if (!__yr.count) return { text: 'مفيش فواتير بيع مسجلة في سنة ' + __y + ' في ملف المبيعات.', steps: steps };
      return { text: 'مبيعات سنة ' + __y + ': **' + m2(__yr.total) + '** (' + __yr.count + ' فاتورة).', steps: steps, data: __yr };
    }
    /* فترة نسبية */
    if (__from && __to && (__sell || __buy || /فاتور|فواتير/.test(__q)) && !/شهر ده|الشهر ده/.test(__q)) {
      if (__buy) {
        var __ph2 = __purchHeads(__from, __to);
        steps.push('purchHeads(' + __from + ',' + __to + ')');
        var __pt2 = 0; __ph2.forEach(function (v) { __pt2 += Number(v.total) || 0; });
        return { text: 'فواتير شراء ' + __per + ' (' + __from + ' → ' + __to + '): **' + __ph2.length + '** فاتورة · إجمالي الرؤوس **' + m2(__pt2) + '**.', steps: steps, data: { count: __ph2.length, total: Math.round(__pt2 * 100) / 100 } };
      }
      var __pr = salesByPeriod(__from, __to);
      steps.push('salesByPeriod(' + __from + ',' + __to + ')');
      return { text: 'مبيعات ' + __per + ' (' + __from + ' → ' + __to + '): **' + m2(__pr.total) + '** (' + __pr.count + ' فاتورة).', steps: steps, data: __pr };
    }
    /* عدد فواتير الشراء (بدون إجمالي) */
    if (__buy && /فاتور|فواتير/.test(__q) && /عدد|كام|كم/.test(__q) && !__from && !/شهر|سنة|يوم|أسبوع|اسبوع|آخر|اخر/.test(__q)) {
      var __tpn = totals(); steps.push('totals()');
      if (__tpn && __tpn.purchasesN != null) return { text: 'عدد فواتير الشراء: **' + Number(__tpn.purchasesN).toLocaleString('en-US') + '** فاتورة (بعد استبعاد قائمة المالك).', steps: steps, data: { count: __tpn.purchasesN } };
    }
    /* إجمالي المشتريات */
    if (__buy && /اجمالي|إجمالي|كام|مجموع/.test(__q)) {
      var __tp = totals(); steps.push('totals()');
      if (__tp && __tp.purchases != null) return { text: 'إجمالي المشتريات: **' + m2(__tp.purchases) + '**' + (__tp.purchasesN != null ? ' · ' + Number(__tp.purchasesN).toLocaleString('en-US') + ' فاتورة شراء' : '') + '.', steps: steps, data: { total: __tp.purchases, count: __tp.purchasesN } };
    }
    /* أكبر صنف مبيعًا */
    if (/صنف|أصناف|اصناف/.test(__q) && /اكبر|أكبر|اكتر|أكثر|مبيع|بيتباع/.test(__q)) {
      var __si = null;
      try { __si = (H() && H()._topSoldItem) ? H()._topSoldItem() : null; } catch (e2) { __si = null; }
      steps.push('topSoldItem()');
      if (__si && __si.name) return { text: 'أكبر صنف مبيعًا: **' + __si.name + '** — ' + m2(__si.qty) + ' وحدة' + (__si.amount ? ' بقيمة ' + m2(__si.amount) : '') + '.', steps: steps, data: __si };
      return { text: 'مفيش سطور أصناف مبيعات في البيانات المحملة — ملف المبيعات فيه رؤوس بس (عميل · إجمالي · تاريخ).', steps: steps };
    }
    /* عدد الأصناف في المخزون */
    if (/صنف|اصناف|أصناف/.test(__q) && /عدد|كام|كم/.test(__q) && !/سالب|ناقص|تحت الصفر|مش موجود/.test(__q)) {
      var __st = rows('stock'); steps.push('rows(stock)');
      if (__st.length) return { text: 'عدد الأصناف في المخزون: **' + __st.length + '** صنف.', steps: steps, data: { count: __st.length } };
    }
    /* متأخرين N يوم */
    if (/متأخر|متاخر/.test(__q)) {
      var __ld = num(__q, 60);
      var __lr = [];
      try { __lr = H() && H()._lateRows ? H()._lateRows(__ld) : []; } catch (e4) { __lr = []; }
      steps.push('lateRows(' + __ld + ')');
      if (!__lr.length) return { text: 'مفيش عميل متأخر أكتر من ' + __ld + ' يوم في البيانات المحملة.', steps: steps };
      var __ls = Math.round(__lr.reduce(function (a, x) { return a + (Number(x.balance) || 0); }, 0) * 100) / 100;
      return { text: 'عملاء متأخرين أكتر من ' + __ld + ' يوم: **' + __lr.length + '** عميل · إجمالي **' + m2(__ls) + '** — أكبرهم: ' + __lr.slice(0, 5).map(function (x) { return x.name + ' (' + m2(x.balance) + ' · ' + x.days + ' يوم)'; }).join(' · ') + '.', steps: steps, data: { count: __lr.length, total: __ls } };
    }
    /* تقييد؟ (سنة · فترة · مندوب · نوع · كود · رقم) — الحماية بترفض في آخر الراوتر،
       بعد ما كل المعالجات تجرّب تفهم. القاعدة: نفهم الأول، ونرفض بعد المحاولة. */
    var __constrained = !/شهر ده|الشهر ده|الشهر اللي فات|الشهر الماضي|وقفوا|بطلوا|مش بيشتروا|من غير شرا|بقالهم/.test(__q) &&
      /(\d{1,7})|آخر|اخر|اللي فات|الماضي|سابق|شراء|مشتريات|مندوب|سنة|يوم|شهر|أسبوع|اسبوع|كود|يناير|فبراير|مارس|ابريل|أبريل|مايو|يونيو|يوليو|اغسطس|أغسطس|سبتمبر|اكتوبر|أكتوبر|نوفمبر|ديسمبر|ربع|فصل|نصف/.test(__q) &&
      /مبيعات|بيع|فاتور|مشتريات|شراء|مديون|دفعات/.test(__q);
    /* أكبر عملاء عليهم فلوس */
    if (/اكبر|أكبر|اعلي|أعلى/.test(t) && /عميل|عملاء/.test(t) && /فلوس|مديون|عليهم|رصيد/.test(t)) {
      var n1 = num(t, 5), top = topDebtors(n1); steps.push('topDebtors(' + n1 + ')');
      if (!top.length) return { text: 'مفيش عملاء عليهم فلوس في النسخة الحالية.', steps: steps };
      return { text: 'أكبر ' + top.length + ' عميل عليهم فلوس: ' + top.map(function (x, i) { return (i + 1) + ') ' + x.name + ' — ' + m2(x.balance); }).join(' · '), steps: steps, data: top };
    }
    /* وقفوا عن الشراء */
    if (/وقفوا|بطلوا|مش بيشتروا|من غير شرا|بقالهم/.test(t) && /شرا|شتر|فاتور/.test(t)) {
      var n2 = num(t, 90), st2 = stoppedBuying(n2); steps.push('stoppedBuying(' + n2 + ')');
      if (!st2.length) return { text: 'مفيش عميل عليه فلوس ووقف عن الشراء أكتر من ' + n2 + ' يوم.', steps: steps };
      return { text: st2.length + ' عميل عليهم فلوس ووقفوا عن الشراء أكتر من ' + n2 + ' يوم — إجمالي ' + m2(st2.reduce(function (a, x) { return a + x.balance; }, 0)) + ': ' + st2.slice(0, 10).map(function (x) { return x.name + ' ' + m2(x.balance) + (x.lastSale ? ' (آخر شراء ' + x.lastSale + ')' : ' (مفيش شراء مسجل)'); }).join(' · '), steps: steps, data: st2 };
    }
    /* v266 (عيب المراجع 28/12): نوايا الأعداد — عدد الدفعات · المرتجعات · عدد الفواتير · عدد الموردين. */
    /* عدد الدفعات / سندات الدفع */
    if (!__constrained && /(دفع|سداد|سندات)/.test(t) && /(عدد|كام|كم|مجموع|اجمالي|إجمالي)/.test(t) && !/عميل|عملاء|مورد/.test(t)) {
      var tp = totals(); steps.push('totals()');
      if (tp && tp.paymentsN != null) return { text: 'عدد الدفعات: **' + Number(tp.paymentsN).toLocaleString('en-US') + '** سند · إجمالي المدفوع **' + m2(tp.payments) + '**.', steps: steps, data: { count: tp.paymentsN, total: tp.payments } };
    }
    /* المرتجعات */
    if (/(مرتجع|مرتجعا|مرتجعات)/.test(t)) {
      var tr = totals(); steps.push('totals()');
      if (tr && (tr.returns != null || tr.purchReturns != null)) return { text: 'المرتجعات: مرتجع بيع **' + m2(tr.returns) + '** · مرتجع شراء **' + m2(tr.purchReturns) + '**.', steps: steps, data: { sale: tr.returns, purchase: tr.purchReturns } };
    }
    /* عدد الفواتير */
    if (!__constrained && /(فاتور|فواتير)/.test(t) && /(عدد|كام|كم)/.test(t) && !/رصيد|كشف|مديون/.test(t)) {
      var ti = totals(); steps.push('totals()');
      if (ti) return { text: 'عدد الفواتير: بيع **' + Number(ti.salesN || 0).toLocaleString('en-US') + '** · شراء **' + Number(ti.purchasesN || 0).toLocaleString('en-US') + '**.', steps: steps, data: { sales: ti.salesN, purchases: ti.purchasesN } };
    }
    /* عدد الموردين */
    if (/(مورد|موردين)/.test(t) && /عدد/.test(t)) {
      var tsc = totals(); steps.push('totals()');
      if (tsc && tsc.suppliers && tsc.suppliers.count != null) return { text: 'عدد الموردين: **' + Number(tsc.suppliers.count).toLocaleString('en-US') + '** مورد · إجمالي اللي عندهم بعد الاستبعاد **' + m2(tsc.suppliers.after) + '**.', steps: steps, data: tsc.suppliers };
    }
    /* v397 — «قارن مبيعات <اسم> و<اسم>»: مقارنة عميلين بالاسم. */
    if (/(قارن|مقارنة|الفرق بين|فرق بين)/.test(t)) {
      var __two = namesInText(t, (D().customers || []));
      if (__two.length >= 2) {
        var __cmp = compareCustomers(__two[0], __two[1]);
        if (__cmp) {
          steps.push('compareCustomers');
          return {
            text: 'مقارنة **' + __cmp.a.name + '** و**' + __cmp.b.name + '**:\n' +
              '• ' + __cmp.a.name + ' — مبيعات ' + m2(__cmp.a.sales) + ' · ' + __cmp.a.invoices + ' فاتورة · الرصيد ' + m2(__cmp.a.balance) + '\n' +
              '• ' + __cmp.b.name + ' — مبيعات ' + m2(__cmp.b.sales) + ' · ' + __cmp.b.invoices + ' فاتورة · الرصيد ' + m2(__cmp.b.balance) + '\n' +
              '• الفرق في المبيعات: ' + m2(__cmp.diffSales) + ' · الفرق في الرصيد: ' + m2(__cmp.diffBalance),
            steps: steps, data: __cmp
          };
        }
      }
    }
    /* v396 — «رصيد المورد <اسم>» بيروح للمورد نفسه، مش لإجمالي الموردين. */
    if (/مورد/.test(t) && !/موردين|اكبر|أكبر|عدد/.test(t)) {
      var __sup = supplierInText(t);
      if (__sup) {
        var __sb = supplierBalance(String(__sup.name || ''));
        if (__sb) {
          steps.push('supplierBalance');
          return {
            text: 'رصيد المورد ' + __sb.name + (__sb.code ? ' (كود ' + __sb.code + ')' : '') + ': **' + m2(__sb.balance) + '**',
            steps: steps, data: __sb
          };
        }
      }
    }
    /* إجمالي الموردين */
    if (/مورد|موردين/.test(t) && /اجمالي|إجمالي|كام|مجموع/.test(t) && !/اكبر|أكبر/.test(t) && !/(عدد)/.test(t) && !supplierInText(t)) {
      var ts = totals(); steps.push('totals()');
      if (ts && ts.suppliers) return { text: 'إجمالي اللي عند الموردين (بعد الاستبعاد): **' + m2(ts.suppliers.after) + '** — قبل الاستبعاد ' + m2(ts.suppliers.pre) + ' · مستبعد ' + m2(ts.suppliers.excl) + ' (' + ts.suppliers.hits + ' بنود).', steps: steps, data: ts.suppliers };
    }
    /* أصناف ناقصة / تحت الصفر */
    if (/صنف|اصناف|أصناف/.test(t) && /ناقص|سالب|تحت الصفر|مش موجود/.test(t)) {
      var ls = lowStock(); steps.push('lowStock()');
      return { text: 'عدد الأصناف اللي رصيدها صفر أو أقل: **' + ls.count + '** صنف' + (ls.items.length ? ' — منهم: ' + ls.items.slice(0, 6).map(function (x) { return x.name + ' (' + x.qty + ')'; }).join(' · ') : '') + '.', steps: steps, data: ls };
    }
    /* مبيعات الشهر ده مقابل اللي فات */
    if (/مبيعات|بيع/.test(t) && /شهر/.test(t)) {
      /* v560 (عيب 31/12): السؤال عن شهر/سنة محددة كان بياخد «الشهر ده والشهر اللي
         فات» ويعرضهم كأنهم الإجابة. لو الشهر مطلوب بالنص، بنجاوب عليه هو؛ ولو مفيهوش
         فواتير بنقول «غير متاح» والسبب — ممنوع نقدّم أرقام فترة تانية كإجابة. */
      var __dm = t.match(/(\d{4})\s*[-/]\s*(\d{1,2})/);
      var __mm = t.match(/شهر\s*(\d{1,2})/);
      var __yy = t.match(/(?:سنة|سنه|عام)\s*(\d{4})/) || t.match(/\b(20\d{2})\b/);
      var __wantY = __dm ? Number(__dm[1]) : (__yy ? Number(__yy[1]) : null);
      var __wantM = __dm ? Number(__dm[2]) : (__mm ? Number(__mm[1]) : null);
      if (__wantM && __wantM >= 1 && __wantM <= 12 && !__wantY) {
        /* شهر بالاسم من غير سنة: بناخد سنة البيانات */
        try { var __refD = day() || ''; if (__refD) __wantY = Number(__refD.slice(0, 4)); } catch (eWY) { }
      }
      if (__wantM && __wantM >= 1 && __wantM <= 12 && __wantY) {
        var __from = __wantY + '-' + ('0' + __wantM).slice(-2) + '-01';
        var __to = new Date(Date.UTC(__wantY, __wantM, 0)).toISOString().slice(0, 10);
        var __one = salesByPeriod(__from, __to);
        steps.push('salesByPeriod(' + __from + ',' + __to + ')');
        if (!__one || !(Number(__one.count) > 0)) {
          var __range = '';
          try { var __dd0 = day() || ''; if (__dd0) __range = ' — البيانات المسجّلة لحد ' + __dd0; } catch (eR) { }
          return { text: 'مبيعات ' + __wantM + '/' + __wantY + ': **غير متاح** — مفيش فواتير بيع مسجّلة في الشهر ده' + __range + '.', steps: steps, data: { from: __from, to: __to, count: 0, total: null } };
        }
        return { text: 'مبيعات ' + __wantM + '/' + __wantY + ' (' + __from + ' → ' + __to + '): **' + m2(__one.total) + '** · ' + __one.count + ' فاتورة.', steps: steps, data: { from: __from, to: __to, count: __one.count, total: __one.total } };
      }
      var ref = day() || new Date().toISOString().slice(0, 10);
      var y = Number(ref.slice(0, 4)), mo = Number(ref.slice(5, 7));
      var curFrom = ref.slice(0, 4) + '-' + ('0' + mo).slice(-2) + '-01';
      var prevY = mo === 1 ? y - 1 : y, prevM = mo === 1 ? 12 : mo - 1;
      var prevFrom = prevY + '-' + ('0' + prevM).slice(-2) + '-01';
      var prevTo = new Date(Date.UTC(prevY, prevM, 0)).toISOString().slice(0, 10);
      var cur = salesByPeriod(curFrom, ref), prev = salesByPeriod(prevFrom, prevTo);
      steps.push('salesByPeriod(' + curFrom + ',' + ref + ')', 'salesByPeriod(' + prevFrom + ',' + prevTo + ')');
      var diff = Math.round((cur.total - prev.total) * 100) / 100;
      return { text: 'مبيعات الشهر ده (' + curFrom + ' → ' + ref + '): **' + m2(cur.total) + '** · الشهر اللي فات (' + prevFrom + ' → ' + prevTo + '): ' + m2(prev.total) + ' · الفرق ' + (diff >= 0 ? '+' : '−') + m2(Math.abs(diff)) + '.', steps: steps, data: { cur: cur, prev: prev, diff: diff } };
    }
    /* v560 (عيب 31/12): مقارنة شهرين مكتوبين بأرقام — «قارن مبيعات 2024-06 مع 2026-12».
       أي شهر مفيهوش فواتير = «غير متاح» والسبب، وممنوع نقدّم أرقام فترة تانية. */
    if (/قارن|مقارن|الفرق|مقابل/.test(t)) {
      var __isos = t.match(/\d{4}-\d{1,2}/g) || [];
      if (__isos.length >= 2) {
        var __one2 = function (tok) {
          var yy = Number(tok.slice(0, 4)), mm = Number(tok.slice(5));
          var f = yy + '-' + ('0' + mm).slice(-2) + '-01';
          var tt = new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10);
          return { y: yy, m: mm, from: f, to: tt, v: salesByPeriod(f, tt) };
        };
        var A2 = __one2(__isos[0]), B2 = __one2(__isos[1]);
        steps.push('salesByPeriod(' + A2.from + ',' + A2.to + ')', 'salesByPeriod(' + B2.from + ',' + B2.to + ')');
        var okA = A2.v && Number(A2.v.count) > 0, okB = B2.v && Number(B2.v.count) > 0;
        var lab = function (o) { return o.m + '/' + o.y; };
        var val = function (ok, o) { return ok ? m2(o.v.total) : 'غير متاح'; };
        var dif = (okA && okB) ? Math.round((Number(A2.v.total) - Number(B2.v.total)) * 100) / 100 : null;
        var why = (!okA && !okB) ? 'مفيش فواتير مسجّلة في الشهرين' : (!okA ? ('مفيش فواتير مسجّلة في ' + lab(A2)) : ('مفيش فواتير مسجّلة في ' + lab(B2)));
        return {
          text: 'مقارنة المبيعات: ' + lab(A2) + ' = **' + val(okA, A2) + '** · ' + lab(B2) + ' = **' + val(okB, B2) + '** · ' + (dif != null ? ('الفرق **' + m2(dif) + '**') : ('الفرق **غير متاح** — ' + why)) + '.',
          steps: steps, data: { a: A2, b: B2, diff: dif }
        };
      }
    }
    /* إجمالي المبيعات */
    if (!__constrained && /مبيعات|بيع/.test(t) && /اجمالي|إجمالي|مجموع|كام/.test(t) && !/شهر/.test(t)) {
      var allS = salesByPeriod('', ''); steps.push('salesByPeriod()');
      var ts2 = totals();
      var val = (ts2 && ts2.sales != null) ? Number(ts2.sales) : allS.total;
      return { text: 'إجمالي المبيعات: **' + m2(val) + '** (' + allS.count + ' صف في ملف المبيعات).', steps: steps, data: { total: val, count: allS.count } };
    }
    /* إجمالي مديونات العملاء */
    if (/مديون/.test(t) && /اجمالي|إجمالي|مجموع|كام|صافي/.test(t)) {
      var ts3 = totals(); steps.push('totals()');
      if (ts3 && ts3.customers) return { text: 'إجمالي مديونات العملاء: **' + m2(ts3.customers.net) + '** · ' + ts3.customers.count + ' عميل.', steps: steps, data: ts3.customers };
    }
    /* رصيد عميل بالاسم */
    if (/رصيد/.test(t) && !/مورد|موردين/.test(t)) {
      var nm = String(question || '').replace(/^.*?رصيد\s*/, '').replace(/[؟?].*$/, '').replace(/كام|قد ايه|قدإيه/g, '').trim();
      var h2 = searchCustomer(nm)[0];
      if (h2) { steps.push('customerBalance(' + h2.code + ')'); return { text: 'رصيد «' + h2.name + '»: **' + m2(h2.balance) + '** (كود ' + h2.code + ').', steps: steps, data: h2 }; }
    }
    /* كشف عميل */
    if (/كشف/.test(t)) {
      var name = String(question || '').replace(/^.*?كشف\s*/, '').replace(/من أول السنة.*$/, '').replace(/من بداية.*$/, '').trim();
      var hit = searchCustomer(name)[0];
      if (!hit) return null;
      var from = /أول السنة|اول السنه|بداية السنة/.test(t) ? (day() ? day().slice(0, 4) + '-01-01' : '') : '';
      var st3 = customerStatement(hit.code, from, '');
      steps.push('customerStatement(' + hit.code + ')');
      return { text: 'كشف «' + hit.name + '»' + (from ? ' من ' + from : '') + ': ' + st3.rows + ' حركة · الرصيد الحالي **' + m2(st3.balance) + '**.', steps: steps, data: st3, statement: { code: hit.code, name: hit.name } };
    }
    /* v520 (طلب المستخدم 30/12): ممنوع «مش فاهم» — بنقول بحثنا في إيه. */
    if (__constrained) return { text: 'بحثت في: فواتير البيع · فواتير الشراء · الدفعات · المديونيات · المندوبين — ومفيش نتيجة مطابقة للسؤال ده. حدد الفترة (آخر أسبوع · الشهر ده · سنة 2025) أو اسم المندوب أو كود العميل.', steps: steps };
    return null;
  }

  root.HSAI_TOOLS = { tools: TOOLS, route: route, _m2: m2, _nz: nz };
})(typeof window === 'undefined' ? globalThis : window);
