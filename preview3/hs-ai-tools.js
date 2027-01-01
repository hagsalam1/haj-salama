/* hs-ai-tools.js — v266: طبقة أدوات المساعد (سؤال → أداة → نتيجة → جواب).
   كل أداة دالة نقية بتقرا من محرك الحساب المعتمد في المنصة (HSX/HSBI) — مفيش أي حساب
   جديد هنا، ومفيش أي بيانات بتطلع من الجهاز. الأرقام بتتنسّق قبل العرض. */
(function (root) {
  'use strict';
  function H() { return root.HSX || null; }
  /* v815 (بلوكر 1/1: المساعد بيرد بصفر للمندوب والمنصة فيها 423 عميل):
     المصدر هنا كان HSBI_GET_DATA بس. لو المحرك مرجّعش بيانات (جلسة مندوب مثلًا)
     بنرجع للنسخة الخام اللي عدّت على المحرك HSBI_LAST_RAW قبل ما نقول صفر —
     الرقم الغلط أسوأ من «غير متاح». */
  function D() {
    try {
      var d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {};
      var ok = !!(d && ((d.customers && d.customers.length) || (d.invoices && d.invoices.length) || d.meta));
      if (ok) return d;
      var lr = root.HSBI_LAST_RAW;
      if (lr && ((lr.customers && lr.customers.length) || (lr.invoices && lr.invoices.length) || lr.meta)) return lr;
      return d || {};
    } catch (e) { return {}; }
  }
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
    var f = iso(from), t2 = iso(to), map = {}, cnt = {};
    rows('sales').forEach(function (r) {
      var d = iso(r.date); if (!d) return;
      if (f && d < f) return; if (t2 && d > t2) return;
      var k = String(r.seller || r.delegate || r.rep || 'غير محدد').trim() || 'غير محدد';
      map[k] = (map[k] || 0) + (Number(r.total) || 0);
      cnt[k] = (cnt[k] || 0) + 1;
    });
    /* v569: عدّاد الفواتير مع كل مندوب — سؤال «مبيعات المندوب X» بيحتاجه. */
    return Object.keys(map).map(function (k) { return { rep: k, total: Math.round(map[k] * 100) / 100, count: cnt[k] || 0 }; }).sort(function (a, b) { return b.total - a.total; });
  }
  /* v577 (جولة 15 — 31/12): الدفعات بالفترة — كانت أسئلة الدفع بترجع مبيعات. */
  function payByPeriod(from, to) {
    var f = iso(from), t2 = iso(to), sum = 0, n = 0;
    rows('pay').forEach(function (r) {
      var d = iso(r.date || r.date_raw); if (!d) return;
      if (f && d < f) return; if (t2 && d > t2) return;
      sum += Number(r.amount || r.total || 0); n++;
    });
    return { from: f, to: t2, total: Math.round(sum * 100) / 100, count: n };
  }
  /* v396 — نفس مصدر شاشة الموردين (HSBI_SUPPLIERS.list) بدل الجدول الخام،
     عشان رد المساعد = رقم الكارت بالقرش. */
  function supSourceList() {
    var l = null;
    try { if (root.HSBI_SUPPLIERS && root.HSBI_SUPPLIERS.list) l = root.HSBI_SUPPLIERS.list(); } catch (e) { l = null; }
    if (!l || !l.length) { try { l = (D().suppliers || []); } catch (e2) { l = []; } }
    return l || [];
  }
  /* v568 (جولة 13 — 31/12): خطوة واحدة قبل أي تفسير — نطلّع تعبير الفترة من السؤال
     ونشيله، وبعدين نفسّر الباقي (اسم مندوب/عميل/مورد/صنف). الاسم والفترة مايتلخبطوش. */
  var __PERIOD_PATS = [
    /\d{1,2}\s*[\/\-]\s*\d{1,2}\s*[\/\-]\s*\d{2,4}/g,
    /(?:شهر|سنة|سنه|عام)\s*\d{1,2}\s*[\/\-]\s*\d{2,4}/g,
    /\d{1,2}\s*[\/\-]\s*\d{4}/g,
    /\d{4}-\d{1,2}-\d{1,2}/g, /\d{1,2}\/\d{1,2}\/\d{2,4}/g, /\d{4}-\d{1,2}/g,
    /\d{1,2}\/\d{1,2}/g, /\d{1,2}\/\d{2}(?!\d)/g,
    /(?:شهر|سنة|سنه|عام)\s*\d{1,4}/g,
    /(?:ال)?(?:شهر|سنة|سنه)\s*(?:ده|الحالي|الحالى|اللي فات|اللى فات|الماضي|الماضى)/g,
    /(?:النهاردة|النهارده|امبارح|أمس|اول امس|أول أمس)/g,
    /(?:آخر|اخر)\s*\d*\s*(?:يوم|يومين|أيام|ايام|أسبوع|اسبوع|أسبوعين|اسبوعين|أسابيع|اسابيع|شهر|شهرين|شهور)/g,
    /قبل\s*\d*\s*(?:يوم|أيام|ايام|أسبوع|اسبوع|أسابيع|اسابيع|شهر|شهور)/g,
    /\d+\s*(?:يوم|أيام|ايام|أسبوع|اسبوع|أسابيع|اسابيع|شهر|شهور|سنة|سنه|عام)/g,
    /الربع\s*(?:الأول|الاول|الثاني|التاني|الثالث|التالت|الرابع|\d)/g,
    /(?:النصف|نص)\s*(?:الأول|الاول|الثاني|التاني)?/g,
    /(?:يناير|فبراير|مارس|ابريل|أبريل|مايو|يونيو|يوليو|اغسطس|أغسطس|سبتمبر|اكتوبر|أكتوبر|نوفمبر|ديسمبر)/g,
    /(?:^|\s)(?:19|20)\d{2}(?:\s|$)/g
  ];
  function stripPeriodText(src) {
    var out = String(src || '');
    __PERIOD_PATS.forEach(function (re) { try { out = out.replace(re, ' '); } catch (e) { } });
    return out.replace(/\s+/g, ' ').trim();
  }
  /* v569 (جولة 13 — 31/12): مطبّع عربي محلي. hsx7 عنده arNorm في نطاقه هو،
     مش متاح هنا — النداء الغلط كان بيتخفي في try/catch والاسم مايتطابقش. */
  function normAr2(s) {
    return String(s || '')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ').trim();
  }
  var __REP_STOP = ['شركة', 'اجمالي', 'كل', 'الفترة', 'مخزن', 'فرع', 'عميل', 'مورد', 'صنف', 'بيانات', 'شهر', 'سنة', 'يوم', 'اسبوع', 'اكبر', 'اصغر', 'اعلي', 'اقل', 'اكتر', 'محل', 'مكتب', 'مؤسسة', 'رئيسي', 'شغل', 'مبيعات', 'فاتورة', 'ايراد', 'بيع', 'حساب', 'رقم', 'كود', 'المندوبين', 'مندوب'].map(function (w) { return normAr2(w).replace(/^ال/, ''); });
  function repNamesList() {
    try { return salesByRep('', '').map(function (x) { return String(x.rep || '').trim(); }).filter(function (n) { return n && n !== 'غير محدد'; }); } catch (e) { return []; }
  }
  /* سؤال مبيعات فيه مندوب: الفترة جاهزة من __pAna (اتطلعت واتشالت من النص)،
     والباقي هو الاسم. بيرجّع null لو السؤال مش عن مندوب. */
  function repQuestion(raw, pAna, steps) {
    var src = String(raw || '');
    var stripped = stripPeriodText(src);
    var reps = repNamesList();
    var sNorm = normAr2(stripped);
    var hit = null;
    reps.forEach(function (nm) { if (!hit && nm.length >= 3 && sNorm.indexOf(normAr2(nm)) !== -1) hit = nm; });
    var hasRepWord = /مندوب|مناديب|مندب|بائع/.test(stripped);
    var dm = stripped.match(/(?:مندوب|مناديب|مندب|بائع)\s+(.+)$/);
    var candDisp = '', cand = '';
    if (!hit && dm) {
      candDisp = String(dm[1]).replace(/كام|قد\s*ايه|عامل|عليه|ايه|إيه|بقى|هو|بتاع/g, ' ').replace(/\s+/g, ' ').trim();
      cand = normAr2(candDisp).replace(/^ال/, '');
    } else if (!hit && !hasRepWord && pAna && pAna.from && pAna.to && !/(عميل|مورد|صنف|فاتور)/.test(stripped)) {
      /* كلمات السؤال بتتشال كلمة كلمة — مش substring (كانت بتبوّظ «أسابيع» → «اسا»). */
      var toks = sNorm.split(/\s+/).map(function (w) { return w.replace(/^ال/, ''); }).filter(function (w) {
        return w.length >= 3 && __REP_STOP.indexOf(w) === -1 && !/^(مبيعات|مبيعاته|بيع|فاتور|فواتير|ايراد|اجمالي|مجموع|كام|قدايه|قد|ايه|عامل|بقى|حساب|هو|هي|بتاع|عن|من|في|علي|على|الى|لو|يا|سمحت|يعني|كل|اخر|اخيره|الاخير|يوم|يومين|ايام|اسبوع|اسبوعين|اسابيع|شهر|شهرين|شهور|سنه|سنتين|عام|ربع|نصف|فتره)$/.test(w);
      });
      if (toks.length === 1) {
        cand = toks[0];
        var words = stripped.split(/\s+/);
        for (var wi = 0; wi < words.length; wi++) {
          if (!candDisp && normAr2(words[wi]).replace(/^ال/, '') === cand) candDisp = words[wi];
        }
        if (!candDisp) candDisp = cand;
      }
    }
    /* كود مندوب رقمي → جدول الموظفين */
    if (!hit && cand && /^\d+$/.test(cand)) {
      var emps = [];
      try { emps = (D().employees || []) || []; } catch (eE) { emps = []; }
      var eh = null;
      emps.forEach(function (e) { if (String(e && e.code) === cand) eh = e; });
      if (eh) { hit = String(eh.name || eh.code); cand = ''; candDisp = ''; }
    }
    if (hit) {
      var f = (pAna && pAna.from) ? pAna.from : '', t2 = (pAna && pAna.to) ? pAna.to : '';
      var perTxt = (f && t2) ? (' في ' + pAna.label + ' (' + f + ' → ' + t2 + ')') : '';
      var rws = salesByRep(f, t2), one = null;
      rws.forEach(function (x) { if (String(x.rep || '').trim() === hit) one = x; });
      steps.push('salesByRep(' + f + (t2 ? ',' + t2 : '') + ')');
      if (!one || !(Number(one.count) > 0)) return { text: 'مبيعات المندوب «' + hit + '»' + perTxt + ': **غير متاح** — مفيش فواتير باسمه' + (f ? ' في الفترة ' + f + ' → ' + t2 : '') + '.', steps: steps, data: { rep: hit, from: f, to: t2, count: 0, total: null } };
      return { text: 'مبيعات المندوب «' + hit + '»' + perTxt + ': **' + m2(one.total) + '** (' + one.count + ' فاتورة).', steps: steps, data: { rep: hit, from: f, to: t2, total: one.total, count: one.count } };
    }
    var listTxt = reps.slice(0, 8).join(' · ');
    var pTxt = (pAna && pAna.from && pAna.to) ? (' الفترة «' + pAna.label + '» (' + pAna.from + ' → ' + pAna.to + ') متسجّلة.') : '';
    /* اسم أول (كلمة واحدة) = جزء من اسم مندوب: واحد بس → نجاوب عليه، أكتر من واحد → نسأل */
    if (!hit && cand && cand.indexOf(' ') === -1) {
      var __part = [];
      reps.forEach(function (nm) { if (normAr2(nm).split(' ').indexOf(cand) !== -1) __part.push(nm); });
      if (__part.length === 1) {
        hit = __part[0];
        var f3 = (pAna && pAna.from) ? pAna.from : '', t3 = (pAna && pAna.to) ? pAna.to : '';
        var rws3 = salesByRep(f3, t3), one3 = null;
        rws3.forEach(function (x) { if (String(x.rep || '').trim() === hit) one3 = x; });
        steps.push('salesByRep(' + f3 + (t3 ? ',' + t3 : '') + ')');
        var perTxt3 = (f3 && t3) ? (' في ' + pAna.label + ' (' + f3 + ' → ' + t3 + ')') : '';
        if (!one3 || !(Number(one3.count) > 0)) return { text: 'مبيعات المندوب «' + hit + '»' + perTxt3 + ': **غير متاح** — مفيش فواتير باسمه' + (f3 ? ' في الفترة ' + f3 + ' → ' + t3 : '') + '.', steps: steps, data: { rep: hit, from: f3, to: t3, count: 0, total: null } };
        return { text: 'مبيعات المندوب «' + hit + '»' + perTxt3 + ': **' + m2(one3.total) + '** (' + one3.count + ' فاتورة).', steps: steps, data: { rep: hit, from: f3, to: t3, total: one3.total, count: one3.count } };
      }
      if (__part.length > 1) return { text: 'فيه أكتر من مندوب بالاسم «' + candDisp + '»: ' + __part.join(' · ') + ' — اكتب الاسم كامل عشان أجاوب على واحد.' + pTxt, steps: steps };
    }
    if (!hasRepWord && !cand) return null;
    if (!cand) return { text: 'مفيش اسم مندوب في السؤال — اكتبه كده: «مبيعات المندوب <الاسم> الشهر ده».' + pTxt + ' المندوبين الموجودين: ' + listTxt + '.', steps: steps };
    return { text: 'مفيش مندوب بالاسم «' + candDisp + '» في البيانات.' + pTxt + ' المندوبين الموجودين: ' + listTxt + '.', steps: steps };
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
    /* v588: اسم زي «مورد» أو «شركة» لوحده مش اسم طرف — كان بيطابق أي سؤال فيه
       كلمة «مورد» فيرد رصيد مورد غلط (صفر) بدل رصيد المورد المطلوب. */
    var __GENERIC = ['مورد', 'المورد', 'موردين', 'الموردين', 'شركه', 'شركة', 'مؤسسه', 'مؤسسة', 'عميل', 'العميل', 'بدون', 'غير محدد'];
    for (var i = 0; i < list.length; i++) {
      var nm = String((list[i] && list[i].name) || '').trim();
      if (nm.length < 3) continue;
      if (__GENERIC.indexOf(nm) >= 0 || __GENERIC.indexOf(nm.replace(/\s+/g, '')) >= 0) continue;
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


  /* ===== v588 (جولة 26 — 31/12): حاسبات محلية للأسئلة اللي كانت بتعلّق =====
     «قيمة المخزون» و«سندات الصرف» كانوا بيروحوا لمحرك SQL اللي بياخد وقت طويل
     في التحميل (36 ثانية+) ويرد فاضي. كل الحسابات دي من الصفوف المحمّلة مباشرة. */

  /* v588: فترتين مذكورتين في نفس السؤال («قارن مبيعات شهر 11 وشهر 12»).
     كان بيفهم الأولى بس ويقارنها بالشهر اللي قبلها — إجابة عن سؤال تاني. */
  function twoPeriods(q) {
    var raw = String(q || '').replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    var cands = [], pats = [
      /(?:شهر\s*)?\d{1,2}\s*\/\s*\d{4}/g,
      /شهر\s*\d{1,2}(?!\s*\/)/g,
      /(?:يناير|فبراير|مارس|ابريل|أبريل|مايو|يونيو|يوليو|اغسطس|أغسطس|سبتمبر|اكتوبر|أكتوبر|نوفمبر|ديسمبر)/g
    ];
    pats.forEach(function (re) {
      var m; while ((m = re.exec(raw))) cands.push({ i: m.index, txt: m[0] });
    });
    cands.sort(function (a, b) { return a.i - b.i; });
    var out = [], seen = {};
    cands.forEach(function (c) {
      var p = null;
      try { p = (root.HSX && root.HSX._askPeriod) ? root.HSX._askPeriod(c.txt) : null; } catch (e) { p = null; }
      if (!p || p.unknown || !p.from || !p.to) return;
      var k = p.from + '|' + p.to;
      if (seen[k]) return;
      seen[k] = 1; out.push(p);
    });
    return out;
  }


  /* v588: مطابقة مورد بالاسم الجزئي — «رصيد المورد جلاش السلام» والملف فيه
     «شركة جلاش السلام» لازم تلاقيه. بنشيل كلمات السؤال الوظيفية وبنطابق جزئيًا. */
  function supLoose(phrase) {
    var q = String(phrase || '').replace(/[؟?،,.:]/g, ' ')
      .replace(/(?:رصيد|حساب|مديونيه|مديونية|المورد|مورد|كام|قد\s*ايه|النهارده|النهاردة|دلوقتي|عليه|علينا|لينا|ليه)/g, ' ')
      .replace(/\s+/g, ' ').trim();
    if (q.length < 3) return null;
    var list = supSourceList().filter(function (x) {
      var nm = String((x && x.name) || '').trim();
      return nm.length >= 3 && nm !== 'مورد' && nm !== 'المورد';
    });
    var part = list.filter(function (x) { return String(x.name).indexOf(q) >= 0; });
    if (part.length) return part.sort(function (a, b) { return String(a.name).length - String(b.name).length; })[0];
    var toks = q.split(/\s+/).filter(function (w) { return w.length >= 3 && w !== 'شركه' && w !== 'شركة'; });
    if (!toks.length) return null;
    var hit = list.filter(function (x) { var nm = String(x.name); return toks.every(function (w) { return nm.indexOf(w) >= 0; }); });
    return hit.length ? hit[0] : null;
  }
  /* v588: عميل بالاسم الجزئي أو الكود — نفس فكرة supLoose. */
  function custLoose(phrase) {
    var q = String(phrase || '').replace(/[؟?،,.:]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q) return null;
    var code = q.replace(/[^0-9]/g, '');
    var list = (D().customers || []);
    if (code) {
      var byCode = list.filter(function (c) { return String(c.code == null ? '' : c.code).replace(/^0+/, '') === code.replace(/^0+/, ''); })[0];
      if (byCode) return byCode;
    }
    var nm = q.replace(/(?:عميل|العميل|كود|عنده|عندها|كام|فاتوره|فاتورة|فاتور)/g, ' ').replace(/\s+/g, ' ').trim();
    if (nm.length < 3) return null;
    var part = list.filter(function (c) { return String(c.name || '').indexOf(nm) >= 0; });
    if (part.length) return part[0];
    var toks = nm.split(/\s+/).filter(function (w) { return w.length >= 3; });
    if (!toks.length) return null;
    var hit = list.filter(function (c) { var s2 = String(c.name || ''); return toks.every(function (w) { return s2.indexOf(w) >= 0; }); });
    return hit.length ? hit[0] : null;
  }


  /* v589 (جولة 27 — 31/12): نوع المستند بيتقرا من kind + type_raw مع بعض.
     مرتجع الشراء مش kind='purchaseback' — هو kind='purchase' وtype_raw='buyback'.
     عشان كده فلتر الفترة كان بيرجّع 0.00 لمستندات مرتجع الشراء وهي موجودة. */
  function kindOf(v) {
    var k = String((v && v.kind) || '').toLowerCase();
    var ty = String((v && v.type_raw) || '').toLowerCase();
    if (k === 'saleback' || ty === 'saleback') return 'saleback';
    if (k === 'purchaseback' || ty === 'buyback' || ty === 'purchaseback') return 'purchaseback';
    if (ty === 'payment' || k === 'payment') return 'payment';
    if (k === 'sale') return 'sale';
    if (k === 'purchase') return 'purchase';
    return k;
  }

  function stockValue() {
    var s = rows('stock'), v = 0, nv = 0, neg = 0, zero = 0;
    s.forEach(function (r) {
      var x = Number(r.value);
      if (isFinite(x)) { v += x; nv++; }
      var q = qtyOf(r);
      if (q < 0) neg++; else if (q === 0) zero++;
    });
    return { value: Math.round(v * 100) / 100, rows: s.length, valued: nv, negative: neg, zero: zero };
  }
  /* مجموع صافي المستندات (الإجمالي − خصم الفاتورة) لنوع أو أكتر، وبفترة اختيارية.
     المصدر: رؤوس الفواتير المحمّلة — وده اللي بيطابق صفوف ملف المبيعات بالقرش. */
  function invSum(kinds, from, to) {
    var f = iso(from), t2 = iso(to), sum = 0, n = 0, disc = 0, gross = 0;
    (D().invoices || []).forEach(function (v) {
      if (kinds.indexOf(kindOf(v)) < 0) return;
      var d = iso(v.date); if (!d) return;
      if (f && d < f) return; if (t2 && d > t2) return;
      gross += Number(v.total) || 0; disc += Number(v.discount) || 0;
      sum += (Number(v.total) || 0) - (Number(v.discount) || 0); n++;
    });
    return { from: f, to: t2, total: Math.round(sum * 100) / 100, gross: Math.round(gross * 100) / 100, discount: Math.round(disc * 100) / 100, count: n };
  }
  /* أعلى الأصناف مبيعًا من سطور فواتير البيع (كمية + قيمة). */
  function topSold(n, from, to) {
    var f = iso(from), t2 = iso(to), map = {};
    (D().invoices || []).forEach(function (v) {
      if (kindOf(v) !== 'sale') return;
      var d = iso(v.date); if (!d) return;
      if (f && d < f) return; if (t2 && d > t2) return;
      (v.lines || []).forEach(function (l) {
        var nm = String(l.item_name || l.name || l.item || '').trim(); if (!nm) return;
        var o = map[nm] || (map[nm] = { name: nm, qty: 0, value: 0, invoices: 0 });
        o.qty += Number(l.qty) || 0; o.value += Number(l.total) || 0; o.invoices++;
      });
    });
    return Object.keys(map).map(function (k) {
      var o = map[k];
      return { name: o.name, qty: Math.round(o.qty * 100) / 100, value: Math.round(o.value * 100) / 100 };
    }).sort(function (a, b) { return b.value - a.value || b.qty - a.qty; }).slice(0, Number(n) > 0 ? Number(n) : 5);
  }
  /* سندات صرف الموردين: مستندات الشراء اللي نوعها «سداد/صرف». */
  function payVouchers(from, to) {
    var f = iso(from), t2 = iso(to), n = 0, sum = 0;
    (D().invoices || []).forEach(function (v) {
      var kk0 = kindOf(v);
      if (kk0 !== 'purchase' && kk0 !== 'payment') return;
      var st = String(v.statement || '');
      if (!(kk0 === 'payment' || /سداد|صرف|دفع/.test(st))) return;
      var d = iso(v.date); if (!d) return;
      if (f && d < f) return; if (t2 && d > t2) return;
      n++; sum += Number(v.debtor || v.total || 0);
    });
    return { from: f, to: t2, count: n, total: Math.round(sum * 100) / 100 };
  }
  /* عدد فواتير عميل واحد (بالكود أو بالاسم). */
  function custInvoiceCount(who) {
    var c = null;
    try { c = custLoose(String(who || '')) || searchCustomer(String(who || '')); } catch (e) { c = null; }
    if (!c) return null;
    var n = 0, sum = 0;
    (D().invoices || []).forEach(function (v) {
      if (kindOf(v) !== 'sale') return;
      if (String(v.customer_code) !== String(c.code)) return;
      n++; sum += (Number(v.total) || 0) - (Number(v.discount) || 0);
    });
    return { code: String(c.code || ''), name: String(c.name || ''), count: n, total: Math.round(sum * 100) / 100 };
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
    /* v587 (جولة 24 — 31/12): نية المخزون بتتعرّف قبل أي تفسير كاسم طرف. «رصيد صنف X كام»
       كان بيروح لرصيد العميل فيرد «مفيش عميل بالاسم ده». */
    var __q0s = nz(question);

    /* بيانات محمّلة؟ على بيانات فاضية ممنوع أي رد — «مفيش» مش إجابة، ده عطل. */
    var __hasData0 = false;
    try { var __dd0 = D(); __hasData0 = !!(((__dd0.customers || []).length) || ((__dd0.invoices || []).length) || ((__dd0.suppliers || []).length) || rows('stock').length); } catch (eH0) { __hasData0 = false; }
    if (__hasData0) {
    /* ===== v588 (جولة 26 — 31/12): نوايا بترد فورًا من الصفوف =====
       كلها قبل أي مسار SQL وقبل أي تفسير بالاسم، عشان مفيش سؤال يعلّق
       ومفيش سؤال يترد عليه بحاجة تانية. */
    var __per0 = null;
    try { __per0 = (root.HSX && root.HSX._askPeriod) ? root.HSX._askPeriod(question) : null; } catch (eP0) { __per0 = null; }
    var __pf0 = (__per0 && !__per0.unknown && __per0.from) ? __per0.from : '';
    var __pt0 = (__per0 && !__per0.unknown && __per0.to) ? __per0.to : '';
    var __pl0 = (__per0 && !__per0.unknown && __per0.label && __per0.label !== 'كل الفترة') ? (' ' + __per0.label) : '';
    var __pl0b = __pl0 ? (' (' + __pf0 + ' → ' + __pt0 + ')') : '';
    /* صافي المبيعات بعد المرتجعات */
    if (/(?:صافي|صافى)\s*(?:المبيعات|البيع|مبيعات)/.test(__q0s) && /مرتجع/.test(__q0s)) {
      var __ns = invSum(['sale'], __pf0, __pt0), __nr = invSum(['saleback'], __pf0, __pt0);
      steps.push('invSum(sale)', 'invSum(saleback)');
      var __net = Math.round((__ns.total - __nr.total) * 100) / 100;
      return {
        text: 'صافي المبيعات بعد المرتجعات' + __pl0 + ': **' + m2(__net) + '** = المبيعات ' + m2(__ns.total) + ' − مرتجع البيع ' + m2(__nr.total) + '.' + __pl0b,
        steps: steps, data: { sales: __ns, returns: __nr, net: __net }
      };
    }
    /* صافي المشتريات بعد المرتجعات — نفس منطق صافي المبيعات */
    if (/(?:صافي|صافى)\s*(?:المشتريات|الشرا|شراء)/.test(__q0s) && /مرتجع/.test(__q0s)) {
      var __np0 = invSum(['purchase'], __pf0, __pt0), __npr0 = invSum(['purchaseback'], __pf0, __pt0);
      steps.push('invSum(purchase)', 'invSum(purchaseback)');
      var __netp0 = Math.round((__np0.total - __npr0.total) * 100) / 100;
      return {
        text: 'صافي المشتريات بعد المرتجعات' + __pl0 + ': **' + m2(__netp0) + '** = المشتريات ' + m2(__np0.total) + ' − مرتجع الشراء ' + m2(__npr0.total) + '.' + __pl0b,
        steps: steps, data: { purchases: __np0, returns: __npr0, net: __netp0 }
      };
    }
    /* المرتجعات (بيع وشراء) — بالفترة لو فيه فترة */
    if (/مرتجع/.test(__q0s) && !/(?:صافي|صافى)/.test(__q0s)) {
      var __rb = invSum(['saleback'], __pf0, __pt0), __rp = invSum(['purchaseback'], __pf0, __pt0);
      steps.push('invSum(saleback)', 'invSum(purchaseback)');
      if (!__rb.count && !__rp.count) return { text: 'المرتجعات' + __pl0 + ': **غير متاح** — مفيش مرتجعات مسجّلة' + (__pl0 ? (' في' + __pl0) : ' في البيانات') + '.', steps: steps };
      return {
        text: 'المرتجعات' + __pl0 + ': مرتجع بيع **' + m2(__rb.total) + '** (' + __rb.count + ' مستند) · مرتجع شراء **' + m2(__rp.total) + '** (' + __rp.count + ' مستند).' + __pl0b,
        steps: steps, data: { saleback: __rb, purchaseback: __rp }
      };
    }
    /* قيمة المخزون */
    if (/(?:قيمه|قيمة)\s*(?:ال)?مخزون|المخزون\s*(?:كله|كامل|قيمته|قيمتها)/.test(__q0s)) {
      var __sv = stockValue(); steps.push('stockValue()');
      if (!__sv.rows) return { text: 'ملف المخزون مش محمّل — قيمة المخزون **غير متاحة** لحد ما الجرد يتحمّل.', steps: steps };
      return {
        text: 'قيمة المخزون: **' + m2(__sv.value) + '** · ' + __sv.rows + ' صنف' + (__sv.negative ? (' · منهم ' + __sv.negative + ' صنف رصيده سالب') : '') + '.',
        steps: steps, data: __sv
      };
    }
    /* أعلى / أكتر الأصناف مبيعًا */
    if (/(?:اكتر|أكتر|اعلي|أعلى|اكبر|أكبر|اهم|أهم)\s*(?:\d{1,3}\s*)?(?:ال)?(?:اصناف|أصناف|اصناف|منتجات)/.test(__q0s) && /مبيع|مبيعات|بيبيع/.test(__q0s)) {
      var __tn = num(__q0s, 5);
      var __ts = topSold(__tn, __pf0, __pt0); steps.push('topSold(' + __tn + ')');
      if (!__ts.length) return { text: 'مفيش سطور أصناف في فواتير البيع' + (__pl0 ? (' في' + __pl0) : '') + ' — مفيش ترتيب مبيعًا.', steps: steps };
      return {
        text: 'أعلى ' + __ts.length + ' صنف مبيعًا' + __pl0 + ' (مرتب بقيمة المبيع): ' + __ts.map(function (x, i) {
          return (i + 1) + ') ' + x.name + ' — ' + m2(x.value) + ' · كمية ' + m2(x.qty);
        }).join(' · ') + '.' + __pl0b,
        steps: steps, data: __ts
      };
    }
    /* الأصناف اللي تحت الصفر / ناقصة */
    if (/(?:تحت\s*الصفر|رصيد\s*سالب|ارصده\s*سالبه|أرصدة\s*سالبة)/.test(__q0s)
        || (/(?:اصناف|أصناف|صنف)/.test(__q0s) && /(?:ناقص|ناقصه|ناقصة|سالبه|سالبة|خلص|خلصان|صفر)/.test(__q0s) && !/مبيع/.test(__q0s))) {
      var __ls2 = lowStock(); steps.push('lowStock()');
      if (!__ls2.count) return { text: 'مفيش صنف رصيده صفر أو أقل في الجرد المحمّل.', steps: steps };
      return {
        text: 'أصناف رصيدها صفر أو أقل: **' + __ls2.count + '** صنف — ' + __ls2.items.slice(0, 5).map(function (x) { return x.name + ' (' + m2(x.qty) + ')'; }).join(' · ') + '.',
        steps: steps, data: __ls2
      };
    }
    /* سندات صرف الموردين — عدد ومبلغ */
    if (/سند|سندات/.test(__q0s) && /(?:صرف|دفع|سداد)/.test(__q0s) && /مورد/.test(__q0s)) {
      var __pv = payVouchers(__pf0, __pt0); steps.push('payVouchers()');
      if (!__pv.count) return { text: 'سندات صرف الموردين' + __pl0 + ': **غير متاح** — مفيش سندات مسجّلة' + (__pl0 ? (' في' + __pl0) : '') + '.', steps: steps };
      return { text: 'سندات صرف الموردين' + __pl0 + ': **' + __pv.count + '** سند · بإجمالي ' + m2(__pv.total) + '.' + __pl0b, steps: steps, data: __pv };
    }
    /* رصيد/حساب مورد بالاسم أو الكود — قبل أي إجمالي موردين */
    if (/(?:رصيد|حساب|مديونيه|مديونية)\s*(?:ال)?مورد/.test(__q0s)) {
      var __sup0 = supplierInText(question) || supLoose(question);
      if (__sup0) {
        var __sb0 = supplierBalance(String(__sup0.name || ''));
        if (__sb0) {
          steps.push('supplierBalance');
          var __vv0 = null;
          try { __vv0 = (root.HSX && root.HSX._supView) ? root.HSX._supView(__sup0) : Number(__sup0.balance); } catch (eV0) { __vv0 = Number(__sup0.balance); }
          var __bal0 = (__vv0 == null || !isFinite(Number(__vv0))) ? null : Math.round(Number(__vv0) * 100) / 100;
          if (__bal0 == null) return { text: 'رصيد المورد «' + __sb0.name + '» **غير متاح** في النسخة اللي عندي.', steps: steps };
          /* v595 (جولة 33): الرقم المعروض لازم يبقى واحد. بنقارن الكارت بكشف المستندات:
             لو مختلفين بنقولها صريحة — ممنوع «0.00 — مطابق» وفيه مستندات بمبلغ. */
          var __st0 = null, __stBal0 = null, __docN0 = null;
          try {
            if (root.HSTOOLS && root.HSTOOLS.getSupplierStatement) {
              __st0 = root.HSTOOLS.getSupplierStatement(String(__sb0.code || __sb0.name), {});
              if (__st0 && __st0.ok && __st0.value) { __stBal0 = __st0.value.closing; __docN0 = __st0.value.count; }
            }
          } catch (eSt0) { __st0 = null; }
          if (__stBal0 != null && Math.abs(Number(__stBal0) - Number(__bal0)) > 0.005) {
            return {
              text: 'رصيد المورد «' + __sb0.name + '» (كود ' + __sb0.code + '): الكارت بيقول **' + m2(__bal0) + '** والكشف من المستندات بيقول **' + m2(__stBal0) + '** (' + __docN0 + ' مستند) — **الرقمين مختلفين**، لازم يتراجعوا قبل أي ورقة تطلع للمورد.',
              steps: steps, data: { card: __bal0, statement: __stBal0, docs: __docN0 }
            };
          }
          /* v601: لو الرصيد صفر وفيه مستندات قبل 2026 — بنقولها صريحة (قاعدة المالك) */
          var __pre0 = 0;
          try { if (root.HSX && root.HSX._supDocsCalc) { var __cc1 = root.HSX._supDocsCalc(__sb0.code); __pre0 = (__cc1 && __cc1.counts) ? Number(__cc1.counts.pre2026) || 0 : 0; } } catch (ePr0) { __pre0 = 0; }
          var __dir0 = (__bal0 > 0) ? 'علينا له'
            : (__bal0 < 0 ? 'لينا عنده'
              : ('صفر — مفيش حركة في 2026' + (__pre0 ? (' (فيه ' + __pre0 + ' مستند قبل 2026 مستبعد من الرصيد بقاعدة المالك)') : (__docN0 ? (' (' + __docN0 + ' مستند مسجّل)') : ''))));
          return {
            text: 'رصيد المورد «' + __sb0.name + '» (كود ' + __sb0.code + '): **' + m2(__bal0) + '** — ' + __dir0 + '.',
            steps: steps, data: __sb0
          };
        }
      }
      return { text: 'مفيش مورد بالاسم أو الكود ده في ملف الموردين — اكتب اسمه زي ما هو في الملف أو كوده.', steps: steps };
    }
    /* عميل <كود/اسم> عنده كام فاتورة */
    if (/فاتور/.test(__q0s) && /(?:عنده|عندها|له|ليها|عليه)/.test(__q0s) && /(?:عميل|العميل)/.test(__q0s)) {
      var __cw0 = __q0s.replace(/^.*?(?:عميل|العميل)\s*/, '').replace(/(?:عنده|عندها|له|ليها|كام|قد\s*ايه|فاتور\S*).*$/g, '').replace(/\s+/g, ' ').trim();
      /* v588: الكود الصريح بعد «عميل» بيتاخد الأول — «عميل 26 عنده كام فاتورة؟» كان
         بيرد باسم فاضي بدل ما يعدّ فواتير العميل 26. */
      var __cm0 = __q0s.match(/(?:عميل|العميل)\s*(?:كود\s*)?(\d{1,8})/);
      if (__cm0) __cw0 = __cm0[1];
      if (!__cw0) return { text: 'اكتب كود العميل أو اسمه بعد كلمة «عميل» — مثال: «عميل 26 عنده كام فاتورة؟»', steps: steps };
      var __cc0 = custLoose(__cw0);
      var __ci0 = custInvoiceCount(__cc0 ? String(__cc0.code) : __cw0); steps.push('custInvoiceCount(' + __cw0 + ')');
      if (!__ci0 || !String(__ci0.name || '').trim()) return { text: 'مفيش عميل بالاسم أو الكود «' + __cw0 + '» في ملف العملاء.', steps: steps };
      if (!__ci0.count) return { text: 'العميل «' + __ci0.name + '» (كود ' + __ci0.code + ') مالوش فواتير بيع مسجّلة.', steps: steps };
      return { text: 'العميل «' + __ci0.name + '» (كود ' + __ci0.code + '): عنده **' + __ci0.count + '** فاتورة بيع · بإجمالي ' + m2(__ci0.total) + '.', steps: steps, data: __ci0 };
    }
    }
    var __stockQ = /(?:صنف|الصنف|أصناف|اصناف|مخزون|المخزون|كاميات|كمية)/.test(__q0s)
      && !/(?:ناقص|ناقصه|ناقصة|عدد|إجمالي|اجمالي|راكد|راكدة|سالب|سالبة|قايمة|قائمة|قيمة)/.test(__q0s);
    var __askAt = /(?:كام|باقي|فاضل)\s*(?:عندي|عندنا)\s*(?:من)?\s+/.test(__q0s) || /(?:كام|باقي|فاضل)\s*من\s+/.test(__q0s);
    if (__stockQ || (__askAt && !/(?:عميل|مورد|فاتور|مبيعات|مشتريات|فلوس|مديون|رصيد\s*العميل)/.test(__q0s))) {
      var __nmS = __stockQ
        ? __q0s.replace(/^.*?(?:صنف|الصنف|مخزون|المخزون|كاميات|كمية)\s*/, '')
        : __q0s.replace(/^.*?(?:عندي|عندنا|من)\s+/, '');
      __nmS = __nmS.replace(/(?:كام|قد\s*ايه|قد\s*إيه|مخزون|رصيد|فيه|عندنا|النهاردة|النهارده|باقي|فاضل).*$/, '')
        .replace(/\s+/g, ' ').trim();
      __nmS = __nmS.replace(/^(?:في|فى|من|الموجود|موجود)\s+/, '').trim();
      if (__nmS.length >= 3 && !/^(?:في|فى|من|المخزون|مخزون|الصنف|صنف)$/.test(__nmS)) {
        var __si = stockItem(__nmS);
        steps.push('stockItem(' + __nmS + ')');
        if (!__si) return { text: 'مفيش صنف في المخزون فيه «' + __nmS + '».', steps: steps };
        var __qtyTxt = (__si.qty == null || !isFinite(Number(__si.qty))) ? 'غير متاح' : m2(__si.qty);
        return {
          text: 'رصيد صنف «' + __si.name + '»: **' + __qtyTxt + '**' + (__si.value != null ? (' · قيمته **' + m2(__si.value) + '**') : '') + '.',
          steps: steps, data: __si
        };
      }
    }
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
    var __q = nz(question);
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
    /* v569 (جولة 13 — 31/12): أي سؤال مبيعات فيه مندوب — الفترة اتطلعت (__pAna) واتشالت
       من النص، وبعد كده بس بيتفسّر الاسم. مفيش محلل شهور موازي هنا. */
    if (!__isCmp && !__buy && /مبيعات|بيع|فاتور|ايراد|إيراد/.test(__q)) {
      var __rq = repQuestion(__q, __pAna, steps);
      if (__rq) return __rq;
    }
      if (__pAna && !__isCmp && !__isNamed) {
        /* v588: السؤال اللي مفيهوش تعبير زمني مايتكلمش عن فترة خالص. */
        var __hasPer = /شهر|سنه|سنة|عام|فتره|فترة|ربع|نص|نصف|يوم|اسبوع|أسبوع|خلال|بين|(?:اخر|آخر)\s*(?:\d{1,3}\s*)?(?:يوم|ايام|اسبوع|اسابيع|شهر|شهور)/.test(__q0s);
        if (__pAna.unknown && __hasPer) {
          return { text: 'مش فاهم الفترة المطلوبة' + (__pAna.msg ? (' — ' + __pAna.msg) : '') + ' — اكتبها كده: «شهر 12/2026» أو «من 2025-12-01 إلى 2025-12-31» أو «الربع الأول 2025». مفيش أرقام اتحسبت على فترة غلط.', steps: steps };
        }
        /* v577: الشراء والدفعات بياخدوا الفترة كمان — قبل كده كانوا بيرجعوا الإجمالي كله. */
        if (__pAna.from && __pAna.to && __buy) {
          var __ph3 = __purchHeads(__pAna.from, __pAna.to), __pt3 = 0;
          __ph3.forEach(function (v) { __pt3 += Number(v.total) || 0; });
          __pt3 = Math.round(__pt3 * 100) / 100;
          steps.push('purchHeads(' + __pAna.from + ',' + __pAna.to + ')');
          if (!__ph3.length) return { text: 'فواتير شراء ' + __pAna.label + ': **غير متاح** — مفيش فواتير شراء مسجّلة في الفترة ' + __pAna.from + ' → ' + __pAna.to + '.', steps: steps, data: { from: __pAna.from, to: __pAna.to, count: 0, total: null } };
          return { text: 'فواتير شراء ' + __pAna.label + ' (' + __pAna.from + ' → ' + __pAna.to + '): **' + m2(__pt3) + '** (' + __ph3.length + ' فاتورة).', steps: steps, data: { from: __pAna.from, to: __pAna.to, count: __ph3.length, total: __pt3 } };
        }
        if (__pAna.from && __pAna.to && /دفع|دفعات|سداد|سند|قبض|تحصيل/.test(__q)) {
          var __pr3 = payByPeriod(__pAna.from, __pAna.to);
          steps.push('payByPeriod(' + __pAna.from + ',' + __pAna.to + ')');
          if (!__pr3.count) return { text: 'الدفعات ' + __pAna.label + ': **غير متاح** — مفيش سندات دفع مسجّلة في الفترة ' + __pAna.from + ' → ' + __pAna.to + '.', steps: steps, data: { from: __pAna.from, to: __pAna.to, count: 0, total: null } };
          return { text: 'الدفعات ' + __pAna.label + ' (' + __pAna.from + ' → ' + __pAna.to + '): **' + m2(__pr3.total) + '** (' + __pr3.count + ' سند).', steps: steps, data: { from: __pAna.from, to: __pAna.to, count: __pr3.count, total: __pr3.total } };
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

    /* v577: «آخر شهرين مقابل اللي فات» — نقارن الفترة نفسها باللي قبلها بنفس الطول،
       بدل ما نرد بفترة واحدة ونسمّيها مقارنة. */
    if (__isCmp && __pAna && __pAna.from && __pAna.to && /مبيعات|بيع|ايراد|إيراد/.test(__q)) {
      try {
        /* v588: لو السؤال فيه فترتين صريحتين — دول هما المقارنة، مش الأولى + اللي قبلها. */
        var __two = [];
        try { __two = twoPeriods(question); } catch (e2p) { __two = []; }
        if (__two.length >= 2) {
          var __A2 = salesByPeriod(__two[0].from, __two[0].to), __B2 = salesByPeriod(__two[1].from, __two[1].to);
          steps.push('salesByPeriod(' + __two[0].from + ',' + __two[0].to + ')', 'salesByPeriod(' + __two[1].from + ',' + __two[1].to + ')');
          if (!__A2.count && !__B2.count) return { text: 'مقارنة مبيعات ' + __two[0].label + ' و' + __two[1].label + ': **غير متاح** — مفيش فواتير بيع في الفترتين.', steps: steps };
          var __dif2 = Math.round((Number(__A2.total || 0) - Number(__B2.total || 0)) * 100) / 100;
          return {
            text: 'مقارنة مبيعات ' + __two[0].label + ' (' + __two[0].from + ' → ' + __two[0].to + '): **' + (__A2.count ? m2(__A2.total) + '** (' + __A2.count + ' فاتورة)' : '**غير متاح**') +
              ' · ' + __two[1].label + ' (' + __two[1].from + ' → ' + __two[1].to + '): ' + (__B2.count ? m2(__B2.total) + ' (' + __B2.count + ' فاتورة)' : 'غير متاح') +
              ' · الفرق ' + (__dif2 >= 0 ? '+' : '−') + m2(Math.abs(__dif2)) + '.',
            steps: steps, data: { a: __A2, b: __B2, diff: __dif2 }
          };
        }
        var __fA = __pAna.from, __tA = __pAna.to;
        var __ms = 86400000;
        var __days = Math.round((Date.parse(__tA + 'T00:00:00Z') - Date.parse(__fA + 'T00:00:00Z')) / __ms) + 1;
        var __tB = new Date(Date.parse(__fA + 'T00:00:00Z') - __ms).toISOString().slice(0, 10);
        var __fB = new Date(Date.parse(__tB + 'T00:00:00Z') - (__days - 1) * __ms).toISOString().slice(0, 10);
        /* شهر تقويمي كامل → نقارنه بالشهر التقويمي اللي قبله (مش بنفس عدد الأيام). */
        var __isFullMonth = false;
        try {
          var __yA = Number(__fA.slice(0, 4)), __mA = Number(__fA.slice(5, 7));
          __isFullMonth = /-01$/.test(__fA) && __tA === new Date(Date.UTC(__yA, __mA, 0)).toISOString().slice(0, 10);
          if (__isFullMonth) {
            var __pY = __mA === 1 ? __yA - 1 : __yA, __pM = __mA === 1 ? 12 : __mA - 1;
            __fB = __pY + '-' + ('0' + __pM).slice(-2) + '-01';
            __tB = new Date(Date.UTC(__pY, __pM, 0)).toISOString().slice(0, 10);
          }
        } catch (eFM) { }
        var __A = salesByPeriod(__fA, __tA), __B = salesByPeriod(__fB, __tB);
        steps.push('salesByPeriod(' + __fA + ',' + __tA + ')', 'salesByPeriod(' + __fB + ',' + __tB + ')');
        var __bLab = __isFullMonth ? 'الشهر اللي فات' : 'الفترة اللي قبلها';
        if (!__A.count && !__B.count) return { text: 'مقارنة مبيعات ' + __pAna.label + ': **غير متاح** — مفيش فواتير في الفترة (' + __fA + ' → ' + __tA + ') ولا في ' + __bLab + ' (' + __fB + ' → ' + __tB + ').', steps: steps };
        var __dif = Math.round((Number(__A.total || 0) - Number(__B.total || 0)) * 100) / 100;
        return {
          text: 'مبيعات ' + __pAna.label + ' (' + __fA + ' → ' + __tA + '): **' + (__A.count ? m2(__A.total) + '** (' + __A.count + ' فاتورة)' : '**غير متاح**') +
            ' · ' + __bLab + ' (' + __fB + ' → ' + __tB + '): ' + (__B.count ? m2(__B.total) + ' (' + __B.count + ' فاتورة)' : 'غير متاح') +
            ' · الفرق ' + (__dif >= 0 ? '+' : '−') + m2(Math.abs(__dif)) + '.',
          steps: steps, data: { a: __A, b: __B, diff: __dif }
        };
      } catch (eCmp2) { }
    }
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
      __si = null;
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
      __two = namesInText(t, (D().customers || []));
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
      __mm = t.match(/شهر\s*(\d{1,2})/);
      __yy = t.match(/(?:سنة|سنه|عام)\s*(\d{4})/) || t.match(/\b(20\d{2})\b/);
      var __wantY = __dm ? Number(__dm[1]) : (__yy ? Number(__yy[1]) : null);
      var __wantM = __dm ? Number(__dm[2]) : (__mm ? Number(__mm[1]) : null);
      if (__wantM && __wantM >= 1 && __wantM <= 12 && !__wantY) {
        /* شهر بالاسم من غير سنة: بناخد سنة البيانات */
        try { var __refD = day() || ''; if (__refD) __wantY = Number(__refD.slice(0, 4)); } catch (eWY) { }
      }
      if (__wantM && __wantM >= 1 && __wantM <= 12 && __wantY) {
        __from = __wantY + '-' + ('0' + __wantM).slice(-2) + '-01';
        __to = new Date(Date.UTC(__wantY, __wantM, 0)).toISOString().slice(0, 10);
        var __one = salesByPeriod(__from, __to);
        steps.push('salesByPeriod(' + __from + ',' + __to + ')');
        if (!__one || !(Number(__one.count) > 0)) {
          var __range = '';
          try { __dd0 = day() || ''; if (__dd0) __range = ' — البيانات المسجّلة لحد ' + __dd0; } catch (eR) { }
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
      val = (ts2 && ts2.sales != null) ? Number(ts2.sales) : allS.total;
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
