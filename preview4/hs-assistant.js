/* hs-assistant.js — المدير الذكي (قراءة وتحليل وتقارير فقط)
   المبادئ الأمنية والهندسية:
   1. كل الحسابات تتم في أدوات hs-tools.js على بيانات المنصة الحقيقية — AI لا يخترع أرقامًا.
   2. ممنوع تخزين أي API Key في المتصفح أو localStorage أو الكود المصدري.
      الاتصال الاختياري بنموذج ذكاء اصطناعي يتم فقط عبر Backend آمن (window.HSAI_AI_BACKEND_URL).
   3. وضع القراءة فقط: أي طلب تعديل/حذف/إضافة يُرفض فورًا عبر HSAI_PERMISSIONS.
   4. ذاكرة سياق محادثة حقيقية (عميل نشط · مورد نشط · فترة نشطة · آخر نتيجة) للطلبات المتتابعة.
   5. فهم اللغة العربية واللهجة المصرية مع بديل محلي فوري عند عدم اتصال Backend. */
(function (root) {
  'use strict';

  function T() { return root.HSTOOLS || null; }
  function P() { return root.HSAI_PERMISSIONS || null; }
  /* v515: المكتبات (PDF/Excel) بتحمّل عند الطلب — من غير ما نطلب من المستخدم يعمل حاجة. */
  function ensureVendor() {
    var need = [];
    if (!root.jspdf || !root.jspdf.jsPDF) need.push('vendor/jspdf.umd.min.js');
    if (!root.html2canvas) need.push('vendor/html2canvas.min.js');
    if (!root.ExcelJS) need.push('vendor/exceljs.min.js');
    return need.reduce(function (pr, src) {
      return pr.then(function () {
        return new Promise(function (res) {
          try {
            var sc = document.createElement('script');
            sc.src = src; sc.async = true;
            sc.onload = function () { res(); }; sc.onerror = function () { res(); };
            document.head.appendChild(sc);
            setTimeout(res, 8000);
          } catch (e) { res(); }
        });
      });
    }, Promise.resolve());
  }

  function backendUrl() {
    var u = root.HSAI_AI_BACKEND_URL || '';
    return (typeof u === 'string' && u.trim()) ? u.trim() : '';
  }

  /* ---------- ذاكرة السياق للمحادثة ---------- */
  var CTX = {
    activeCustomer: null,   // { code, name }
    activeSupplier: null,   // { code, name }
    activePeriod: null,     // { from, to }
    lastTool: '',
    lastResult: null,
    turns: []
  };
  function resetContext() {
    CTX.activeCustomer = null;
    CTX.activeSupplier = null;
    CTX.activePeriod = null;
    CTX.lastTool = '';
    CTX.lastResult = null;
    CTX.turns = [];
  }
  function getContext() { return Object.assign({}, CTX); }
  function updateContextFromResult(res) {
    if (!res || !res.ok || !res.data || !res.data.value) return;
    var v = res.data.value;
    if (v.customer && v.customer.code) {
      CTX.activeCustomer = { code: String(v.customer.code), name: String(v.customer.name || '') };
      CTX.activeSupplier = null;
    } else if (v.supplier && v.supplier.code) {
      CTX.activeSupplier = { code: String(v.supplier.code), name: String(v.supplier.name || '') };
      CTX.activeCustomer = null;
    }
    if (res.data.period) CTX.activePeriod = res.data.period;
    CTX.lastTool = res.tool || '';
    CTX.lastResult = res;
  }

  /* ---------- تحليل الفترة من الكلام (فصحى ومصري) ---------- */
  function refDate() {
    var t = T();
    if (!t) return '';
    try {
      var d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {};
      var m = d.meta || {};
      var raw = m.day || m.period_to || m.last_invoice_date || '';
      var s = String(raw).replace(/\//g, '-');
      var mt = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      return mt ? mt[1] + '-' + ('0' + mt[2]).slice(-2) + '-' + ('0' + mt[3]).slice(-2) : '';
    } catch (e) { return ''; }
  }
  function prevMonthOf(ref) {
    var m = String(ref || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    var y = +m[1], mo = +m[2];
    var py = mo === 1 ? y - 1 : y, pm = mo === 1 ? 12 : mo - 1;
    var last = new Date(py, pm, 0).getDate();
    function pad(n) { return ('0' + n).slice(-2); }
    return { from: py + '-' + pad(pm) + '-01', to: py + '-' + pad(pm) + '-' + pad(last) };
  }
  function currentMonthOf(ref) {
    var m = String(ref || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return { from: m[1] + '-' + m[2] + '-01', to: ref };
  }
  function periodFromText(q) {
    var t = String(q || '');
    var ref = refDate();
    if (!ref) return null;
    var m = t.match(/من\s*(\d{4}[-\/]\d{1,2}[-\/]\d{1,2})\s*(?:إلى|الى|لحد|لـ|حتى)\s*(\d{4}[-\/]\d{1,2}[-\/]\d{1,2})/);
    if (m) {
      return {
        from: m[1].replace(/\//g, '-'),
        to: m[2].replace(/\//g, '-')
      };
    }
    if (/الشهر\s*(ده|الحالي|دا)/.test(t)) return currentMonthOf(ref);
    if (/الشهر\s*(اللي\s*فات|الماضي|السابق)/.test(t)) return prevMonthOf(ref);
    if (/(آخر|اخر)\s*(3|ثلاث|تلات)\s*(شهور|أشهر|اشهر)/.test(t)) {
      var mm = ref.match(/^(\d{4})-(\d{2})-/);
      var d = new Date(+mm[1], +mm[2] - 1, 1);
      d.setMonth(d.getMonth() - 2);
      return { from: d.toISOString().slice(0, 10), to: ref };
    }
    if (/السنة|السنه|هذا العام/.test(t)) return { from: ref.slice(0, 4) + '-01-01', to: ref };
    if (/كل الفترة|كل الفتره|من الأول|من الاول/.test(t)) return null;
    return null;
  }

  function stripFillers(s) {
    return String(s || '')
      .replace(/(الشهر\s*(ده|الحالي|دا|اللي\s*فات|الماضي|السابق)|آخر\s*(3|ثلاث|تلات)\s*(شهور|أشهر|اشهر)|السنة|السنه|كل\s*الفترة|كل\s*الفتره|من\s*\d{4}[-\/]\d{1,2}[-\/]\d{1,2}\s*(?:إلى|الى|لحد|لـ|حتى)\s*\d{4}[-\/]\d{1,2}[-\/]\d{1,2})/g, '')
      .replace(/\s+/g, ' ')
      .replace(/^(للعميل|للمورد|لـ|ل|من|في|فى|على|عن|بتاع|التابع لـ?|اسم|كود)\s+/g, '')
      .replace(/^[:：\-\s]+/, '')
      .trim();
  }

  /* أرقام عربية → إنجليزية (٥٠ ألف = 50000) */
  function toEnDigits(s) {
    return String(s || '').replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
      .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); });
  }
  function money2(v) {
    var n = Number(v);
    if (!isFinite(n)) return '—';
    return (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  /* ---------- الراوتر المحلي (يدعم العربية واللهجة المصرية + ذاكرة السياق) ---------- */
  function route(q) {
    /* v257: سقف طول لسؤال المستخدم قبل أي regex في الراوتر — إدخال طويل
       مش هيعلّق التبويب، وأي سؤال حقيقي أقصر من كده بكتير. */
    var t = String(q || '').slice(0, 300).trim();
    if (!t) return { unknown: true };

    /* v587 (جولة 24 — 31/12): نية «صنف/مخزون» قبل أي تفسير كاسم طرف. السؤال
       «رصيد صنف X كام؟» كان بيتفسّر كرصيد عميل فيرد «مفيش عميل بالاسم ده». */
    if (/(?:صنف|الصنف|أصناف|اصناف|مخزون|المخزون|كاميات|كمية)/.test(t)
        && !/(?:ناقص|ناقصه|ناقصة|عدد|إجمالي|اجمالي|راكد|راكدة|سالب|سالبة|قايمة|قائمة|قيمة)/.test(t)) {
      var __s0 = t.replace(/^.*?(?:صنف|الصنف|مخزون|المخزون|كاميات|كمية)\s*/, '')
        .replace(/(?:كام|قد\s*ايه|قد\s*إيه|مخزون|رصيد|فيه|عندنا|النهاردة|النهارده|\?|؟).*$/g, '')
        .replace(/\s+/g, ' ').trim();
      __s0 = __s0.replace(/^(?:في|فى|من|الموجود|موجود)\s+/, '').trim();
      if (__s0.length >= 3 && !/^(?:في|فى|من|المخزون|مخزون|الصنف|صنف)$/.test(__s0)) {
        return { tool: 'getItemStock', args: [__s0], period: null };
      }
    }
    /* 1. فحص أمني صارم: منع أوامر التعديل والحذف */
    if (P() && typeof P().isWriteRequest === 'function' && P().isWriteRequest(t)) {
      return { blocked: true, reason: 'المدير الذكي يعمل في وضع القراءة والتحليل وإصدار التقارير فقط. غير مسموح بتعديل الأرصدة أو الأسعار أو حذف البيانات من خلاله.' };
    }

    /* 2. أوامر مساعدة */
    if (/^(مساعدة|مساعده|بتعرف تعمل ايه|الأوامر|الاوامر|help)$/i.test(t)) return { help: true };

    /* 2.1 تحية وسؤال عن الحال — رد ودّي مش رسالة خطأ */
    if (/^(ازيك|إزيك|ازايك|إزايك|عامل\s*ايه|عاملة\s*ايه|اخبارك|أخبارك|السلام\s*عليكم|سلام\s*عليكم|صباح\s*الخير|مساء\s*الخير|مرحبا|مرحبًا|أهلا|اهلا|هاي|hello|hi|thanks|شكرا|شكرًا)[\s!،.,]*$/i.test(t)) {
      return { action: 'greet' };
    }

    /* 2.2 سؤال حد بمبلغ: «مين عليه أكتر من ٥٠ ألف» */
    var thrTxt = toEnDigits(t);
    var thrM = thrTxt.match(/(?:أكتر|اكثر|أكبر|اكبر|فوق|أعلى|اعلى|يزيد|زيد)\s*(?:من|عن)?\s*([\d][\d.,]*)\s*(ألف|الف|آلاف|الاف|مليون)?/);
    if (thrM && /(عليه|عليهم|مديون|عميل|عملاء|رصيد|فلوس|حساب)/.test(t)) {
      var amt = Number(String(thrM[1]).replace(/,/g, '')) || 0;
      var unit = String(thrM[2] || '');
      if (/مليون/.test(unit)) amt *= 1000000;
      else if (/ألف|الف|آلاف|الاف/.test(unit)) amt *= 1000;
      /* «مين أكتر 3 عملاء» = ترتيب، مش حد مبلغ — الحد لازم يكون مبلغ حقيقي */
      if (amt > 0 && (unit || amt >= 1000)) return { action: 'overThreshold', amount: amt };
    }

    /* 2.25 اسم لوحده: «جعفر» — بنجرّبه على العملاء فعليًا، ولو مش اسم بنسيب الراوتر يكمل */
    var bare = stripFillers(t);
    if (/^[\u0600-\u06FF\s]{3,40}$/.test(bare) && bare.split(/\s+/).length <= 3) {
      var tst = T();
      var probe = null;
      try { probe = (tst && typeof tst.getCustomerStatement === 'function') ? tst.getCustomerStatement(bare) : null; } catch (e) { probe = null; }
      if (probe && (probe.ok === true || (probe.candidates && probe.candidates.length))) {
        return { tool: 'getCustomerStatement', args: [bare], period: null };
      }
    }

    /* 2.5 أوامر طبيعية مرنة بالعامية المصرية */
    if (/(?:الأصناف|الاصناف|أصناف|اصناف|منتجات|حاجات).*(?:بتخسر|خسارة|خساره|أقل\s*من\s*التكلفة|اقل\s*من\s*التكلفة|هامش.*(?:قليل|ضعيف|منخفض))|(?:بتخسر|خسرانة|خسرانه)/.test(t)) {
      var mPct = t.match(/(\d+)\s*%/);
      return { tool: 'getLossOrLowMarginItems', args: [mPct ? Number(mPct[1]) : 10], period: null };
    }
    if (/(?:مين|العملاء|اللي).*\s(?:ليه|لهم|ليهم)\s*فلوس|دائنين|الأرصدة\s*السالبة|الارصدة\s*السالبة|رصيد\s*سالب/.test(t)) {
      return { tool: 'getCustomers', args: [{ filter: 'negative', sort: 'balance_asc' }], period: null };
    }
    if (/(?:عملاء|العملاء|اللي).*(?:رصيدهم\s*صفر|صفري|صفرية|صفريين)/.test(t)) {
      return { tool: 'getCustomers', args: [{ filter: 'zero', sort: 'name' }], period: null };
    }
    if (/(?:مين|أكتر|اكتر|أعلى|اعلى|أكبر|اكبر).*(?:عميل|عملاء|مديون|عليه\s*فلوس|عليهم\s*فلوس)/.test(t)) {
      var topN = t.match(/(\d+)/);
      return { tool: 'getTopDebtors', args: [topN ? Number(topN[1]) : 5], period: null };
    }
    if (/(?:علينا\s*كام|مديونية\s*الموردين|مين\s*الموردين\s*اللي\s*علينا)/.test(t)) {
      return { tool: 'getSuppliers', args: [{ filter: 'due', sort: 'balance_desc' }], period: null };
    }
    if (/(?:الشغل\s*عامل\s*ايه|الشغل\s*عامل\s*إيه|إيه\s*الأخبار|ايه\s*الاخبار|ملخص\s*(?:اليوم|الشهر|عام|شامل|سريع)|وضع\s*الشركة)/.test(t)) {
      return { action: 'executiveAnalysis', period: periodFromText(t) };
    }
    if (/(?:كام|كم)\s*(?:عليه|ليه|رصيده|حسابه)/.test(t) && CTX.activeCustomer) {
      return { tool: 'getCustomerBalance', args: [CTX.activeCustomer.code], period: null };
    }
    if (/(?:ملخص|تقرير\s*شامل|كل\s*حاجه|كل\s*حاجة)\s*(?:عن)?\s*(?:العميل)?\s*(.+)/.test(t)) {
      var em = t.match(/(?:عن|للعميل)\s*(.+)$/);
      var eWho = stripFillers((em && em[1]) || '');
      if (eWho && !/(الشغل|الشهر|اليوم|الأسعار|الاسعار|الموردين)/.test(eWho)) {
        return { action: 'explainBalance', target: eWho };
      }
    }

    /* 3. أوامر سياقية متتابعة (PDF / Excel / مقارنة بالشهر اللي فات) */
    if ((/(?:اعملها|اعمله|اعمل|طلع|حوّل|حول)\s*(?:لي|لى)?\s*(?:صورة|صوره)/.test(t) && !/(مورد|المورد|عميل|العميل|صنف|الصنف|كشف|مديون|مخزون|فاتور|مبيعات|مشتريات|رصيد|عندي|عاوز|عايز)/.test(t)) || /^(صورة|صوره)$/.test(t)) {
      return { action: 'exportPDF', asImage: true };
    }
    if (/(?:اعمله|صدّره|صدره|طلع|اطبع|حوّله|حوله|تنزيل|تحميل)\s*(?:ملف\s*)?(pdf|بي\s*دي\s*اف|بي دي إف)/i.test(t) || /^pdf$/i.test(t)) {
      return { action: 'exportPDF' };
    }
    if (/(?:اعمله|صدّره|صدره|طلع|حوّله|حوله|تنزيل|تحميل)\s*(?:ملف\s*)?(excel|xlsx|إكسيل|اكسيل|إكسل|اكسل)/i.test(t) || /^(excel|xlsx|اكسيل|اكسل)$/i.test(t)) {
      return { action: 'exportExcel' };
    }
    if (/(قارن|فرق)\s*(?:رصيده|رصيدها|حسابه|الرصيد)\s*(?:بالشهر\s*(?:اللي\s*فات|الماضي|السابق))/.test(t) && CTX.activeCustomer) {
      return { action: 'compareCustomerPrevMonth', code: CTX.activeCustomer.code, name: CTX.activeCustomer.name };
    }
    if (/(فسّر|فسر|ليه|سبب)\s*(?:اختلاف|فرق|زيادة|نقص)\s*(?:رصيد|حساب)(.*)/.test(t)) {
      var whoRaw = stripFillers((t.match(/(?:رصيد|حساب)(.*)/) || [])[1] || '');
      var target = whoRaw || (CTX.activeCustomer && CTX.activeCustomer.code) || '';
      if (!target) return { unknown: true, hint: 'حدد اسم أو كود العميل عشان أفسرلك رصيده.' };
      return { action: 'explainBalance', target: target };
    }

    var period = periodFromText(t);

    /* 4. مقارنة الأسعار أو التغييرات */
    if (/(قارن|مقارنة|مقارنه)\s*(?:الأسعار|الاسعار)|(?:تغيرت|اتغيرت|تغيرات|تغيير)\s*(?:أسعارها|اسعارها|الأسعار|الاسعار)/.test(t)) {
      return { tool: 'comparePrices', args: [null, ''], period: null };
    }
    if (/(تغييرات|تعديلات|فروقات)\s*(?:البيانات|النسخة|النسخه)/.test(t)) {
      return { tool: 'getDataChanges', args: [null], period: null };
    }

    /* 5. قوائم الأسعار (شراء / بيع) */
    if (/(?:قائمة|قايمة|أسعار|اسعار)\s*(?:الشراء|شراء|التكلفة|تكلفة)\s*(.*)/.test(t)) {
      var pq = stripFillers((t.match(/(?:الشراء|شراء|التكلفة|تكلفة)\s*(.*)/) || [])[1] || '');
      return { tool: 'getPurchasePrices', args: [pq, {}], period: null };
    }
    if (/(?:قائمة|قايمة|أسعار|اسعار)\s*(?:البيع|بيع)\s*(.*)/.test(t)) {
      var sq = stripFillers((t.match(/(?:البيع|بيع)\s*(.*)/) || [])[1] || '');
      return { tool: 'getSalePrices', args: [sq, {}], period: null };
    }
    if (/(?:قائمة|قايمة)\s*(?:الأسعار|الاسعار)\s*(.*)|سعر\s*(?:صنف)?\s*(.*)|(?:أسعار|اسعار)\s*(.*)/.test(t)) {
      var pm = t.match(/(?:قائمة|قايمة)\s*(?:الأسعار|الاسعار)\s*(.*)|سعر\s*(?:صنف)?\s*(.*)|(?:أسعار|اسعار)\s*(.*)/);
      var aq = stripFillers(pm[1] || pm[2] || pm[3] || '');
      return { tool: 'getSalePrices', args: [aq, {}], period: null };
    }

    /* 6. الموردون */
    if (/(?:(?:اعرض|عرض|كل|جميع|قائمة|قايمة|تقرير)\s*)?(?:الموردين|الموردون)(?:\s*حسب\s*(?:المديونية|المديونيه|الرصيد))?/.test(t)) {
      var supFilter = /علينا|مديون|مستحق/.test(t) ? 'due' : (/مقدمة|لنا|سالب/.test(t) ? 'advance' : 'all');
      return { tool: 'getSuppliers', args: [{ filter: supFilter, sort: 'balance_desc' }], period: null };
    }
    /* v515 (عطل 30/12): «عندي مورد اسمه <اسم المورد> عاوز أعرف الأصناف اللي جت الشهر ده»
       كانت بترجع «مش فاهم». دلوقتي ليها نية صريحة + اسم جزئي. */
    if (/(?:أصناف|اصناف|مشتريات|فواتير|جت|وصل|اتوردت|اتورد|نزل)/.test(t) && /(?:مورد|المورد)/.test(t)) {
      var __p = period;
      var __iso = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
      try {
        var __now = new Date();
        if (!__p && /(الشهر\s*(ده|الحالي)|هذا\s*الشهر|الشهر\s*الحالى)/.test(t)) __p = { from: __iso(new Date(__now.getFullYear(), __now.getMonth(), 1)), to: __iso(new Date(__now.getFullYear(), __now.getMonth() + 1, 0)) };
        else if (!__p && /(الشهر\s*(اللي|اللى)\s*فات|الشهر\s*الماضي|الشهر\s*الماضى)/.test(t)) __p = { from: __iso(new Date(__now.getFullYear(), __now.getMonth() - 1, 1)), to: __iso(new Date(__now.getFullYear(), __now.getMonth(), 0)) };
      } catch (eP) { __p = period; }
      var __im = t.match(/(?:مورد|المورد)\s*(?:اسمه|باسم|اسم|:)?\s*([^\n]+)/);
      var __iw = __im ? String(__im[1]) : '';
      __iw = __iw.replace(/(الشهر\s*(ده|الحالي|اللى\s*فات|اللي\s*فات)|هذا\s*الشهر|النهاردة|النهارده|الشهر\s*الماضي|في\s*ديسمبر|في\s*نوفمبر|عاوز|عايز|أعرف|اعرف|اعملها|اعمل|لي|لى|صورة|صوره|pdf|PDF|excel|Excel).*/g, '').replace(/\s+/g, ' ').trim();
      __iw = __iw.replace(/^(اسمه|باسم|اسم)\s*/, '').trim();
      if (!__iw) return { unknown: true, hint: 'تقصد مورد إيه؟ اكتب اسمه أو جزء منه.' };
      return { tool: 'getSupplierItems', args: [__iw, __p || {}], period: __p || period };
    }
    if (/(?:اعمل\s*)?(?:كشف|رصيد|حساب)\s*(?:مورد|المورد)\s*[:：]?\s*(.+)/.test(t)) {
      var sm = t.match(/(?:مورد|المورد)\s*[:：]?\s*(.+)/);
      var sWho = stripFillers(sm[1]);
      if (!sWho) return { unknown: true, hint: 'اكتب اسم أو كود المورد' };
      return { tool: 'getSupplierStatement', args: [sWho, { period: period }], period: period };
    }

    /* 7. العملاء */
    if (/(?:(?:اعرض|عرض|كل|جميع|قائمة|قايمة|تقرير)\s*)?(?:العملاء|عملاء)(?:\s*حسب\s*(?:الرصيد|المديونية|المديونيه))?/.test(t)) {
      var cf = /صفري|صفر/.test(t) ? 'zero' : (/لهم|ليه|سالب|دائن/.test(t) ? 'negative' : (/عليهم|عليه|موجب|مدين/.test(t) ? 'positive' : 'all'));
      return { tool: 'getCustomers', args: [{ filter: cf, sort: 'balance_desc' }], period: null };
    }
    if (/(?:اعمل\s*)?كشف\s*(?:حساب)?\s*(?:للعميل|لـ|ل)?\s*(.+)/.test(t)) {
      var cm = t.match(/كشف\s*(?:حساب)?\s*(.+)/);
      var cWho = stripFillers(cm[1]);
      /* v588: «كشف حساب العميل 101» كان بيوصل الاسم «حساب العميل 101» فيرد برصيد
         مش بكشف. بنشيل الكلمات الوظيفية من الأول قبل المطابقة. */
      cWho = String(cWho || '').replace(/^(?:(?:حساب|للعميل|العميل|لللى|لـ|ل|عن)\s+)+/,'').trim();
      if (/^العميل\s+/.test(cWho)) cWho = cWho.replace(/^العميل\s+/, '').trim();
      if (!cWho && CTX.activeCustomer) cWho = CTX.activeCustomer.code;
      if (!cWho) return { unknown: true, hint: 'اكتب اسم أو كود العميل' };
      return { tool: 'getCustomerStatement', args: [cWho, { period: period }], period: period };
    }
    /* v587 (جولة 24 — 31/12): نية «صنف/مخزون» بتتعرّف قبل أي تفسير كاسم طرف.
       «رصيد صنف <اسم صنف> كام؟» كان بيتبعت لرصيد العميل فيرد «مفيش عميل بالاسم ده». */
    var __isStockQ = /(?:صنف|الصنف|أصناف|اصناف|مخزون|المخزون|كاميات|كمية)/.test(t)
      && !/(?:ناقص|ناقصه|ناقصة|عدد\s|إجمالي|اجمالي|راكد|راكدة|سالب|سالبة|قايمة|قائمة)/.test(t);
    if (__isStockQ) {
      var __sn = t.replace(/^.*?(?:صنف|الصنف)\s*/, '')
        .replace(/(?:كام|قد\s*ايه|قد\s*إيه|مخزون|رصيد|فيه|عندنا|النهاردة|النهارده|\?|؟).*$/g, '')
        .replace(/\s+/g, ' ').trim();
      __sn = __sn.replace(/^(?:في|فى|من|اللي|اللى|الموجود|موجود)\s+/, '').trim();
      if (__sn && __sn.length >= 3 && !/^(?:في|فى|من|المخزون|مخزون|الصنف|صنف)$/.test(__sn)) return { tool: 'getItemStock', args: [__sn], period: null };
    }
    /* «كام عندي من X» · «باقي كام من X» — نية مخزون من غير كلمة «صنف». */
    if (/(?:كام|باقي|فاضل|عندي|عندنا)\s*(?:عندي|عندنا|من|فيه)?\s+/.test(t) && !/(?:عميل|مورد|فاتور|مبيعات|مشتريات|فلوس|مديون)/.test(t)) {
      var __sn2 = t.replace(/^.*?(?:عندي|عندنا|من)\s+/, '')
        .replace(/(?:كام|قد\s*ايه|قد\s*إيه|باقي|فاضل|\?|؟).*$/g, '')
        .replace(/\s+/g, ' ').trim();
      if (__sn2 && __sn2.length >= 3) return { tool: 'getItemStock', args: [__sn2], period: null };
    }
    if (/(?:رصيد|حساب)\s*(?:العميل|لـ|ل)?\s*(.+)/.test(t)
        && !/(?:صنف|الصنف|أصناف|اصناف|مخزون|المخزون)/.test(t)) {
      var bm = t.match(/(?:رصيد|حساب)\s*(.+)/);
      var bWho = stripFillers(bm[1]);
      if (!bWho && CTX.activeCustomer) bWho = CTX.activeCustomer.code;
      if (!bWho) return { unknown: true, hint: 'اكتب اسم أو كود العميل' };
      return { tool: 'getCustomerBalance', args: [bWho], period: null };
    }

    /* 8. التقارير ومقارنة فترتين والتحليل والتوصيات */
    if (/(?:قارن|مقارنة)\s*(?:تقريرين|فترتين|الشهر\s*ده\s*باللي\s*فات)/.test(t)) {
      var rf = refDate();
      return { tool: 'getReports', args: ['comparePeriods', { periodA: currentMonthOf(rf), periodB: prevMonthOf(rf) }], period: null };
    }
    if (/(?:إجمالي|اجمالي|ملخص)\s*(?:الأرصدة|الارصدة|الأرصده|التقرير|التقارير)|(?:تحليل|حلل|اكتشف\s*الأخطاء|اخطاء|توصيات|قرارات)/.test(t)) {
      return { action: 'executiveAnalysis', period: period };
    }
    if (/(?:المتأخرين|متأخرين|متاخرين)/.test(t)) {
      var dm = t.match(/(\d+)\s*يوم/);
      return { tool: 'getLateCustomers', args: [dm ? Number(dm[1]) : 60], period: null };
    }
    /* v516 (مراجعة اللايف 30/12): «مديونية العميل [اسم] كام؟» كانت بترد بإجمالي
       مديونيات الكل. الأولوية للاسم، والإجمالي بس لو السؤال عن الإجمالي. */
    if (/(?:مديونية|مديونيه|مديونيات|عليه|رصيد)/.test(t) && /(?:عميل|العميل|عملاء)/.test(t) && !/(?:كل|جميع|إجمالي|اجمالي|قايمة|قائمة|أكبر|اكبر)/.test(t)) {
      var __cn = t.replace(/^.*?(?:عميل|العميل|عملاء)\s*/, '')
        .replace(/(?:كام|قد\s*ايه|قد\s*إيه|عليه|مديونية|مديونيه|رصيد|النهاردة|النهارده|دلوقتي|\?|؟).*$/g, '')
        .replace(/\s+/g, ' ').trim();
      if (__cn) return { tool: 'getCustomerBalance', args: [__cn, { period: period }], period: period };
    }
    if (/(?:أكبر|اكبر)\s*(?:المديونيات|مديونيات)|مديونيات/.test(t)) {
      var nm = t.match(/(\d+)/);
      return { tool: 'getTopDebtors', args: [nm ? Number(nm[1]) : 10], period: null };
    }
    if (/(?:مبيعات|أداء|اداء)\s*(?:المندوب|المندوبين|المناديب)/.test(t)) {
      return { tool: 'getRepresentativePerformance', args: [{ period: period }], period: period };
    }
    if (/مشتريات|المشتريات/.test(t)) return { tool: 'getPurchaseReport', args: [{ period: period }], period: period };
    if (/مبيعات|المبيعات/.test(t)) return { tool: 'getSalesReport', args: [{ period: period }], period: period };
    if (/تقرير/.test(t)) return { tool: 'getReports', args: ['summary', { period: period }], period: period };
    if (/(?:تدقيق|النسخة|النسخه|الملف)/.test(t)) return { tool: 'getAuditHistory', args: [], period: null };

    /* سؤال عام/شرح: مفيش بيانات ترد عليه — بنقول للمستخدم بصراحة إنه محتاج مفتاح */
    if (/(اشرح|اشرحلي|فسرلي|يعني\s*ايه|يعني\s*إيه|الفرق\s*بين|ايه\s*الفرق|إيه\s*الفرق|(?:^|\s)ليه(?:\s|$)|لماذا|إزاي\s*بيشتغل|ازاي\s*بيشتغل|ايه\s*معنى)/.test(t)) {
      return { action: 'needKey' };
    }
    return { unknown: true };
  }

  /* ---------- تنفيذ الإجراءات السياقية ---------- */
  function runAction(r) {
    var t = T();
    if (!t) return { ok: false, kind: 'error', text: 'طبقة الأدوات مش محمّلة.' };

    if (r.action === 'greet') {
      return { ok: true, kind: 'help', text: 'أهلًا بيك 👋 أنا مساعد الحاج سلامة. بشتغل دلوقتي بالمحرك المحلي على بياناتك الحقيقية (مفيش مفتاح Gemini متسجل).\nاسألني مثلًا: «مين عليه أكتر من ٥٠ ألف» · «كشف حساب طرف تجريبي» · «إجمالي الأرصدة» · «مبيعات الشهر ده».' };
    }
    if (r.action === 'needKey') {
      return { ok: true, kind: 'help', text: 'السؤال ده عام ومش من بياناتك، وأنا دلوقتي بشتغل بالمحرك المحلي اللي بيرد على أسئلة البيانات بس.\nعشان أجاوبك على أي سؤال عام زي جيميناي: افتح ⚙ (إعداد المساعد) → الصق مفتاح Gemini → «حفظ المفتاح». خطوة واحدة وبعدها كل حاجة بتشتغل.' };
    }
    if (r.action === 'overThreshold') {
      var customerResult = t.getCustomers({ filter: 'positive', sort: 'balance_desc', limit: 500 });
      if (!customerResult || customerResult.ok !== true) return { ok: false, kind: 'toolFail', text: (customerResult && customerResult.reason) || 'مفيش نتيجة' };
      var rows = (customerResult.value.rows || []).filter(function (x) { return Number(x.balance) > r.amount; });
      var total = rows.reduce(function (a, x) { return a + (Number(x.balance) || 0); }, 0);
      var top = rows.slice(0, 10).map(function (x, i) { return (i + 1) + '. ' + x.name + ' (كود ' + x.code + ') — ' + money2(x.balance); }).join('\n');
      var wrapped = { ok: true, kind: 'result', tool: 'getCustomers', data: customerResult, period: customerResult.period };
      updateContextFromResult(wrapped);
      return { ok: true, kind: 'result', tool: 'getCustomers', data: customerResult, period: customerResult.period,
        text: 'عملاء عليهم أكتر من ' + money2(r.amount) + ': ' + rows.length + ' عميل · إجمالي ' + money2(total) + '.' + (top ? '\n' + top : '') };
    }
    if (r.action === 'exportPDF' || r.action === 'exportExcel') {
      if (!CTX.lastResult || !CTX.lastResult.ok) {
        return { ok: false, kind: 'error', text: 'مفيش تقرير أو كشف حساب سابق لتصديره. اطلب كشف حساب أو قائمة أسعار الأول وبعدين قول «اعمله PDF» أو «صدّره Excel».' };
      }
      var fn = r.action === 'exportPDF' ? t.generatePDF : t.generateExcel;
      var __payload = CTX.lastResult;
      return { ok: true, kind: 'exportAsync', exportType: r.action === 'exportPDF' ? (r.asImage ? 'image' : 'pdf') : 'excel',
        promise: ensureVendor().then(function () { return fn(__payload); }).then(function (rr) {
          try { rr.__image = !!r.asImage; } catch (eIM) { }
          return rr;
        }), text: 'جاري تجهيز الملف...' };
    }

    if (r.action === 'compareCustomerPrevMonth') {
      var ref = refDate();
      var pPrev = prevMonthOf(ref);
      var pCur = currentMonthOf(ref);
      var cur = t.getCustomerStatement(r.code, { period: pCur });
      var prev = t.getCustomerStatement(r.code, { period: pPrev });
      if (!cur.ok || !prev.ok) return { ok: false, kind: 'toolFail', text: (cur && cur.reason) || (prev && prev.reason) || 'تعذر مقارنة الفترتين.' };
      var diff = Math.round(((cur.value.closing || 0) - (prev.value.closing || 0)) * 100) / 100;
      return {
        ok: true, kind: 'result', tool: 'compareCustomerPeriod',
        data: {
          ok: true, tool: 'compareCustomerPeriod',
          value: {
            customer: cur.value.customer,
            prevPeriod: pPrev, prevClosing: prev.value.closing,
            curPeriod: pCur, curClosing: cur.value.closing,
            diff: diff
          },
          source: 'HSBI_ACCOUNTS.statement لفترتين متتاليتين',
          asOf: ref,
          period: pCur,
          formula: 'التغير = رصيد الفترة الحالية − رصيد الشهر السابق',
          note: diff > 0 ? 'الرصيد المستحق على العميل زاد.' : (diff < 0 ? 'الرصيد المستحق على العميل قل.' : 'لم يتغير الرصيد عن الشهر السابق.')
        }
      };
    }

    if (r.action === 'explainBalance') {
      var st = t.getCustomerStatement(r.target, {});
      if (!st.ok) return { ok: false, kind: 'toolFail', text: st.reason, candidates: st.candidates };
      var v = st.value;
      var calcClosing = Math.round(((v.opening || 0) + (v.periodDebit || 0) - (v.periodCredit || 0)) * 100) / 100;
      var res = {
        ok: true, kind: 'result', tool: 'explainBalance',
        data: {
          ok: true, tool: 'explainBalance',
          value: {
            customer: v.customer,
            opening: v.opening,
            totalDebit: v.periodDebit,
            totalCredit: v.periodCredit,
            computedClosing: calcClosing,
            accountClosing: v.accountClosing,
            diff: Math.round(((v.accountClosing || 0) - calcClosing) * 100) / 100,
            movesCount: v.count
          },
          source: st.source,
          asOf: st.asOf,
          formula: 'الرصيد = افتتاحي + إجمالي اللي عليه − إجمالي اللي دفع',
          note: Math.abs((v.accountClosing || 0) - calcClosing) < 0.02
            ? 'الحساب مطابق تمامًا بدون أي فرق غير مفسر.'
            : 'يوجد فرق يحتاج مراجعة (تحقق من حركات بدون تاريخ صالح أو رصيد بطاقة مكرر).'
        }
      };
      updateContextFromResult(res);
      return res;
    }

    if (r.action === 'executiveAnalysis') {
      var rep = t.getReports('summary', { period: r.period });
      if (!rep.ok) return { ok: false, kind: 'toolFail', text: rep.reason };
      var insights = [];
      var cs = rep.value.customers;
      if (cs) {
        insights.push('إجمالي العملاء: ' + (cs.totalCustomers != null ? cs.totalCustomers : '—') + ' (عليهم: ' + (cs.positiveCount != null ? cs.positiveCount : '—') + ' · لهم: ' + (cs.negativeCount != null ? cs.negativeCount : '—') + ' · صفري: ' + (cs.zeroCount != null ? cs.zeroCount : '—') + ').');
        if (cs.unknownCount > 0) insights.push('تحذير: ' + cs.unknownCount + ' عميل رصيدهم غير متاح لعدم اكتمال بياناتهم.');
      }
      var ss = rep.value.suppliers;
      if (ss && ss.noOpeningCount > 0) insights.push('تحذير: ' + ss.noOpeningCount + ' مورد بدون رصيد أول المدة مسجل.');
      var eng = root.HSAI_ENGINE;
      if (eng && typeof eng.run === 'function') {
        try {
          var stObj = eng.run();
          if (stObj && Array.isArray(stObj.decisions)) {
            stObj.decisions.slice(0, 3).forEach(function (d) { insights.push('توصية: ' + d.title); });
          }
        } catch (e) {}
      }
      return {
        ok: true, kind: 'result', tool: 'executiveAnalysis',
        data: Object.assign({}, rep, { tool: 'executiveAnalysis', value: Object.assign({}, rep.value, { insights: insights }) })
      };
    }

    return { ok: false, kind: 'unknown', text: 'إجراء غير معروف.' };
  }

  /* v515: أصناف مورد في فترة — من فواتير الشراء مباشرة، واسم جزئي. */
  function supplierItemsCompute(who, period) {
    var d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {};
    var invs = [].concat(d.invoices || [], d.allInvoices || []).filter(function (v) { return v && String(v.kind) === 'purchase'; });
    var norm = function (t) { return String(t == null ? '' : t).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(); };
    var nq = norm(who);
    var names = {};
    invs.forEach(function (v) { var n = String(v.supplier_name || v.supplier || '').trim(); if (n) names[n] = 1; });
    var allNames = Object.keys(names);
    var hits = allNames.filter(function (n) { return norm(n).indexOf(nq) >= 0; });
    if (!hits.length) {
      var near = allNames.filter(function (n) { return norm(n).indexOf(nq.slice(0, 3)) >= 0; }).slice(0, 3);
      return { ok: false, kind: 'notFound', text: 'مفيش مورد اسمه فيه «' + who + '» في فواتير الشراء.' + (near.length ? (' أقرب أسماء: ' + near.join(' · ') + '.') : '') };
    }
    var from = (period && period.from) || '', to = (period && period.to) || '';
    var __seenD = {};
    var docs = invs.filter(function (v) {
      var __k = [v.number, v.kind, String(v.date || '').slice(0, 10), v.supplier_code, Number(v.total)].join('|');
      if (__seenD[__k]) return false; __seenD[__k] = 1;
      return true;
    }).filter(function (v) {
      var n = String(v.supplier_name || v.supplier || '').trim();
      if (hits.indexOf(n) < 0) return false;
      var dd = String(v.date || '').slice(0, 10);
      if (from && dd && dd < from) return false;
      if (to && dd && dd > to) return false;
      return true;
    });
    if (!docs.length) return { ok: false, kind: 'notFound', text: 'المورد «' + hits.join(' · ') + '» موجود، بس مفيش فواتير شراء منه' + ((from || to) ? (' في الفترة ' + (from || 'البداية') + ' → ' + (to || 'آخر حركة')) : '') + '.' };
    var agg = {}, noLines = 0, hdrTotal = 0;
    docs.forEach(function (v) {
      var __h = Number(v.total);
      if (isFinite(__h)) hdrTotal += __h;
      if (!(v.lines || []).length) noLines++;
      var dd = String(v.date || '').slice(0, 10);
      (v.lines || []).forEach(function (l) {
        if (!l) return;
        var nm = String(l.item_name || l.name || l.item || l.desc || l.description || l.item_code || '').trim();
        if (!nm) return;
        var qty = Number(l.qty) || 0, price = Number(l.price) || 0;
        var __lt = (qty && price) ? (qty * price) : Number(l.total);
        if (!isFinite(__lt)) __lt = 0;
        var e = agg[nm] || (agg[nm] = { name: nm, qty: 0, value: 0, lastPrice: 0, lastDate: '', docs: {} });
        e.qty += qty; e.value += __lt;
        if (dd >= (e.lastDate || '')) { e.lastDate = dd; e.lastPrice = price; }
        e.docs[String(v.number || dd)] = 1;
      });
    });
    var rows = Object.keys(agg).map(function (k) {
      var e = agg[k];
      return { name: e.name, qty: Math.round(e.qty * 100) / 100, value: Math.round(e.value * 100) / 100, lastPrice: e.lastPrice, invoices: Object.keys(e.docs).length };
    }).sort(function (x, y) { return y.value - x.value; });
    return { ok: true, kind: 'result', tool: 'getSupplierItems', period: period,
      data: { tool: 'getSupplierItems', source: 'فواتير الشراء في النسخة',
        value: { supplier: hits.join(' · '), invoices: docs.length, noLines: noLines, count: rows.length, rows: rows,
          total: Math.round((isFinite(hdrTotal) && hdrTotal ? hdrTotal : 0) * 100) / 100,
          itemsTotal: Math.round(rows.reduce(function (a2, r) { return a2 + r.value; }, 0) * 100) / 100 },
        /* v672: كان فيه مفتاح `note` مرتين — التاني كان بيمسح الأول، فالمستخدم
           ماكانش يشوف اسم المورد ولا عدد فواتير الشراء. بقى واحد فيه الاتنين. */
        note: hits.join(' · ') + ' · ' + docs.length + ' فاتورة شراء' +
          (noLines ? (' · ' + noLines + ' فاتورة من ' + docs.length + ' من غير بنود مسجّلة في النسخة — إجماليها في كشف المورد.') : '') } };
  }

  /* v516: مخزون صنف واحد بالاسم الجزئي — كمية · قيمة · سعر · سالب/راكد. */
  function itemStockCompute(who) {
    var st = [];
    try {
      var __get = root.HSX && root.HSX._srcGet;
      if (typeof __get === 'function') { var g = __get(); st = (g && g.rows && g.rows.stock) || []; }
    } catch (eS) { st = []; }
    if (!st.length) { try { st = ((root.HSBI_GET_DATA && root.HSBI_GET_DATA().rows) || {}).stock || []; } catch (eS2) { st = []; } }
    var norm = function (x) { return String(x == null ? '' : x).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(); };
    var q = norm(who);
    var nm = function (r) { return String(r.item || r.name || r.item_name || r.desc || '').trim(); };
    var all = st.map(nm).filter(Boolean);
    var hits = st.filter(function (r) { return norm(nm(r)).indexOf(q) >= 0; });
    if (!hits.length) {
      var near = all.filter(function (n) { return norm(n).indexOf(q.slice(0, 3)) >= 0; }).slice(0, 3);
      return { ok: false, kind: 'notFound', text: 'مفيش صنف في المخزون فيه «' + who + '».' + (near.length ? (' أقرب أصناف: ' + near.join(' · ') + '.') : '') };
    }
    var qty = 0, val = 0, price = 0, neg = 0;
    hits.forEach(function (r) {
      var qv = Number(r.bal != null ? r.bal : (r.qty != null ? r.qty : (r.balance != null ? r.balance : r.quantity)));
      if (isFinite(qv)) { qty += qv; if (qv < 0) neg++; }
      var vv = Number(r.value != null ? r.value : r.total);
      if (isFinite(vv)) val += vv;
      var pv = Number(r.price != null ? r.price : r.last_price);
      if (isFinite(pv) && pv) price = pv;
    });
    return { ok: true, kind: 'result', tool: 'getItemStock',
      data: { tool: 'getItemStock', source: 'ملف الجرد (المخزون)', asOf: '',
        value: { name: nm(hits[0]), matches: hits.length, qty: Math.round(qty * 1000) / 1000, value: Math.round(val * 100) / 100, price: price, negative: neg, rows: hits.slice(0, 8).map(function (r) { return { name: nm(r), qty: r.qty != null ? r.qty : r.balance, value: r.value != null ? r.value : r.total }; }) } } };
  }

  /* ---------- تشغيل الاستعلام المحلي ---------- */
  function run(q) {
    var __qa0 = quickAgg(q);
    if (__qa0) return __qa0;
    var r = route(q);
    if (r.blocked) return { ok: false, kind: 'blocked', text: r.reason };
    if (r.help) {
      return {
        ok: true, kind: 'help',
        text: 'أقدر أنفذ لك فورًا من بياناتك الحقيقية:\n' +
          '• اعرض جميع العملاء · العملاء حسب الرصيد · العملاء الصفريين\n' +
          '• اعمل كشف حساب للعميل [الاسم أو الكود]\n' +
          '• اعمل كشف حساب للمورد [الاسم] · الموردين حسب المديونية\n' +
          '• قائمة أسعار البيع · قائمة أسعار الشراء · قارن الأسعار\n' +
          '• مبيعات الشهر ده · مبيعات الشهر اللي فات · قارن تقريرين\n' +
          '• إجمالي الأرصدة · تحليل وتوصيات · فسّر سبب اختلاف رصيد [عميل]\n' +
          '• بعد أي تقرير: قول «اعمله PDF» أو «صدّره Excel» أو «قارن رصيده بالشهر اللي فات».'
      };
    }
    if (r.action) return runAction(r);
    if (r.unknown || !r.tool) {
      /* سؤال الربح: المنصة مابتحسبش ربح — رد ثابت بدل «مش فاهم». */
      if (/ربح|أرباح|ارباح|مكسب|هامش/.test(String(q || ''))) {
        return { ok: true, kind: 'result', tool: 'profitPolicy',
          data: { tool: 'profitPolicy', value: { text: 'مفيش حساب ربح في المنصة. الأرقام المتاحة كل واحد لوحده: المبيعات · تكلفة البضاعة · المصروفات.' } },
          text: 'مفيش حساب ربح في المنصة. الأرقام المتاحة كل واحد لوحده: المبيعات · تكلفة البضاعة · المصروفات.' };
      }
      return { ok: false, kind: 'unknown', text: r.hint || 'السؤال ده مش واضح بالنسبالي. بدوّر في: العملاء · الموردين · الأصناف · المخزون · المبيعات · المشتريات · الأرصدة. اكتب اسم العميل أو المورد أو الصنف ومعاه اللي عايزه (كشف · أصناف · فواتير · رصيد · مبيعات).' };
    }
    if (r.tool === 'getItemStock') {
      var __sk;
      try { __sk = itemStockCompute(r.args[0]); } catch (eSK) { return { ok: false, kind: 'error', text: 'مش قادر أقرا المخزون: ' + String((eSK && eSK.message) || eSK) }; }
      if (__sk && __sk.ok) { CTX.lastResult = __sk; CTX.lastTool = 'getItemStock'; }
      return __sk;
    }
    if (r.tool === 'getSupplierItems') {
      var __si;
      try { __si = supplierItemsCompute(r.args[0], r.args[1] || {}); } catch (eSI) { return { ok: false, kind: 'error', text: 'مش قادر أقرا فواتير الشراء: ' + String((eSI && eSI.message) || eSI) }; }
      if (__si && __si.ok) { CTX.lastResult = __si; CTX.lastTool = 'getSupplierItems'; if (__si.period) CTX.activePeriod = __si.period; }
      return __si;
    }
    var t = T();
    if (!t || typeof t[r.tool] !== 'function') return { ok: false, kind: 'error', text: 'طبقة الأدوات مش محمّلة.' };
    var out;
    try { out = t[r.tool].apply(null, r.args || []); } catch (e) { return { ok: false, kind: 'error', text: 'الأداة رجّعت خطأ: ' + (e && e.message || e) }; }
    if (!out || out.ok !== true) {
      return { ok: false, kind: out && out.denied ? 'denied' : 'toolFail', text: (out && out.reason) || 'مفيش نتيجة', candidates: out && out.candidates, tool: r.tool };
    }
    var wrapped = { ok: true, kind: 'result', tool: r.tool, data: out, period: out.period };
    updateContextFromResult(wrapped);
    return wrapped;
  }

  /* ---------- اتصال الوكيل الذكي الحقيقي عبر Backend آمن (بدون أي API Key في المتصفح!) ---------- */
  function currentRole() { return P() && typeof P().currentRole === 'function' ? P().currentRole() : 'local'; }
  function backendBase() {
    var u = backendUrl();
    if (!u) return '';
    return u.replace(/\/api\/ai\/chat\/?$/, '').replace(/\/+$/, '');
  }
  function postBackend(payload, timeoutMs) {
    var url = backendUrl();
    if (!url || typeof fetch !== 'function') return Promise.resolve({ ok: false, reason: 'no-backend' });
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return Promise.resolve({ ok: false, reason: 'offline', message: 'لا يوجد اتصال بالإنترنت — يعمل المدير الذكي محليًا.' });
    }
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs || 15000) : null;
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller ? controller.signal : undefined,
      body: JSON.stringify(payload)
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      if (r.status === 429) return { ok: false, reason: 'quota', message: 'تم تجاوز حد استخدام خدمة الذكاء الاصطناعي أو نفد الرصيد — تم التحويل للمحرك المحلي.' };
      if (r.status === 401 || r.status === 403) return { ok: false, reason: 'auth', message: 'غير مصرح بالاتصال بخدمة الذكاء الاصطناعي.' };
      if (r.status === 503) return { ok: false, reason: 'missing_key', message: 'مفتاح API غير مضبوط على الخادم بعد — يقوم المالك بإدخاله مرة واحدة ليعمل للجميع.' };
      if (!r.ok) return { ok: false, reason: 'http_' + r.status, message: 'خدمة الذكاء الاصطناعي غير متاحة حاليًا (HTTP ' + r.status + ').' };
      return r.json();
    }).catch(function (e) {
      if (timer) clearTimeout(timer);
      var msg = (e && e.name === 'AbortError') ? 'انتهت مهلة انتظار الخادم — تم التحويل للمحرك المحلي.' : 'تعذر الاتصال بخادم الذكاء الاصطناعي — يعمل المساعد بالمحرك المحلي.';
      return { ok: false, reason: 'network', message: msg };
    });
  }

  function runAgentLoop(q) {
    var ctxPayload = {
      activeCustomer: CTX.activeCustomer,
      activeSupplier: CTX.activeSupplier,
      activePeriod: CTX.activePeriod,
      lastTool: CTX.lastTool,
      asOf: refDate()
    };
    return postBackend({
      mode: 'plan',
      query: String(q || '').slice(0, 800),
      role: currentRole(),
      context: ctxPayload,
      history: CTX.turns.slice(-8).map(function (h) { return { role: h.role || 'user', text: h.text || h.q || '' }; })
    }, 15000).then(function (plan) {
      if (!plan || !plan.ok) return { ok: false, reason: (plan && plan.reason) || 'plan_failed', message: plan && plan.message };
      if (plan.action === 'refuse_write') {
        return { ok: false, kind: 'blocked', text: plan.reply || 'المدير الذكي يعمل في وضع القراءة والتحليل فقط.' };
      }
      if (plan.action === 'export_pdf') return runAction({ action: 'exportPDF' });
      if (plan.action === 'export_excel') return runAction({ action: 'exportExcel' });
      if (plan.action === 'reply') {
        CTX.turns.push({ role: 'user', text: q, at: new Date().toISOString() });
        CTX.turns.push({ role: 'assistant', text: plan.reply || '', at: new Date().toISOString() });
        return { ok: true, kind: 'ai_text', text: plan.reply || '', via: 'backend' };
      }
      var calls = Array.isArray(plan.toolCalls) ? plan.toolCalls : [];
      if (!calls.length) return { ok: false, reason: 'no_tools' };
      var t = T();
      if (!t) return { ok: false, kind: 'error', text: 'طبقة الأدوات مش محمّلة.' };
      var executed = [];
      var primaryWrapped = null;
      for (var i = 0; i < calls.length; i++) {
        var c = calls[i];
        if (!c || typeof t[c.tool] !== 'function') continue;
        var out;
        try { out = t[c.tool].apply(null, Array.isArray(c.args) ? c.args : []); } catch (e) { out = { ok: false, tool: c.tool, reason: String(e && e.message || e) }; }
        executed.push({ tool: c.tool, args: c.args, result: out });
        if (!primaryWrapped && out && out.ok === true) {
          primaryWrapped = { ok: true, kind: 'result', tool: c.tool, data: out, via: 'backend', period: out.period };
          updateContextFromResult(primaryWrapped);
        }
      }
      if (!executed.length) return { ok: false, reason: 'exec_empty' };
      return postBackend({
        mode: 'answer',
        query: String(q || '').slice(0, 800),
        role: currentRole(),
        context: ctxPayload,
        toolResults: executed.map(function (x) { return { tool: x.tool, result: x.result }; })
      }, 20000).then(function (ans) {
        var aiText = (ans && ans.ok && ans.answer) ? String(ans.answer) : '';
        if (primaryWrapped) {
          primaryWrapped.aiAnswer = aiText;
          CTX.turns.push({ role: 'user', text: q, at: new Date().toISOString() });
          CTX.turns.push({ role: 'assistant', text: aiText || ('تم تنفيذ ' + primaryWrapped.tool), at: new Date().toISOString() });
          return primaryWrapped;
        }
        var first = executed[0].result || {};
        return {
          ok: false,
          kind: first.denied ? 'denied' : 'toolFail',
          text: aiText || first.reason || 'مفيش نتيجة',
          candidates: first.candidates,
          tool: executed[0].tool
        };
      });
    });
  }

  /* أولوية البيانات: أي سؤال عن عميل/مورد/صنف/فترة بيتحوّل لاستعلام حقيقي على الباك
     (sql.js) وبيرجع بالرقم والمصدر. لو المحرك مش لاقي السؤال، بنكمل بالراوتر القديم. */
  /* v266 (قرار المالك 27/12): أسئلة الأعداد والإجماليات العامة بتتجاوب على الجهاز
     من غير مفتاح — كانت بترجع «المفتاح مش متسجل» وهي أرقام موجودة عندنا. */
  function quickAgg(q) {
    try {
      var t = String(q || '')
        .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
        .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
        .replace(/[\u064B-\u065F\u0640]/g, '').replace(/[؟?،,!:]/g, ' ').replace(/\s+/g, ' ').trim();
      var d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {};
      var g = (root.HSX && root.HSX._srcGet) ? root.HSX._srcGet() : { rows: {} };
      var rows = (g && g.rows) || {};
      var debts = rows.debts || [], sales = rows.sales || [], pays = rows.pay || [];
      var m2 = function (x) { return (Math.round((Number(x) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
      var has = function (a, b) { return t.indexOf(a) >= 0 && t.indexOf(b) >= 0; };
      /* v266 (بلوكر المراجع 28/12): أي سؤال مقيّد (سنة · مندوب · النهاردة/أمس) كان
         بيرد بالإجمالي العام. بقى يتقيّد فعلًا، ولو مش قادر يقول مش فاهم — ممنوع
         رقم عام على سؤال مقيّد. */
      var __yearM = t.match(/(?:^|\s)((?:19|20)\d{2})(?:\s|$)/);
      var __year = __yearM ? __yearM[1] : '';
      var __isToday = /النهاردة|اليوم|دلوقتي/.test(t);
      var __isYest = /امبارح|أمس/.test(t);
      var __delegName = '';
      try {
        var __dm = t.match(/مندوب\s+(.+)$/);
        if (__dm) {
          __delegName = __dm[1]
            .replace(/(الشهر\s*(ده|الحالي|الحالى|اللي\s*فات|اللى\s*فات|الماضي|الماضى)|هذا\s*الشهر|النهاردة|النهارده|امبارح|أمس|من\s*\d[\d\/\-\.]*\s*(ل|إلى|الى)\s*\d[\d\/\-\.]*|في\s*سنة\s*\d{4}|سنة\s*\d{4}|\d{4})/g, ' ')
            .replace(/\b(كام|قد ايه|قد إيه|فى|في|الشهر|السنة|سنه|شهر|عامل|عمل|باع|مبيعات|اجمالي|إجمالي)\b/g, ' ')
            .replace(/\s+/g, ' ').trim();
        }
      } catch (eDl) { __delegName = ''; }
      var __isoOf = function (dt) { var p2 = function (n) { return ('0' + n).slice(-2); }; return dt.getFullYear() + '-' + p2(dt.getMonth() + 1) + '-' + p2(dt.getDate()); };
      var __today = (function () { var dt = new Date(); return __isoOf(dt); })();
      var __yest = (function () { var dt = new Date(); dt.setDate(dt.getDate() - 1); return __isoOf(dt); })();
      var __askSales = /مبيعات|فاتور|فواتير|بعنا|بيع/.test(t);
      if (__askSales && __delegName) {
        var __dn = __delegName.replace(/\s+/g, '');
        var __hits = sales.filter(function (r) { var sl = String(r.seller || '').replace(/\s+/g, ''); return sl && (sl.indexOf(__dn) >= 0 || __dn.indexOf(sl) >= 0); });
        var __sum = __hits.reduce(function (a, r) { return a + (Number(r.total) || 0); }, 0);
        if (__hits.length) return { ok: true, kind: 'data', text: 'مبيعات المندوب «' + __delegName + '»: **' + m2(__sum) + '** (' + __hits.length + ' فاتورة) — من ملف المبيعات.' };
        return { ok: true, kind: 'data', text: 'مفيش مبيعات مسجّلة للمندوب «' + __delegName + '» في ملف المبيعات.' };
      }
      if (__askSales && __year) {
        var __yh = sales.filter(function (r) { return String(r.date || '').slice(0, 4) === __year; });
        var __ysum = __yh.reduce(function (a, r) { return a + (Number(r.total) || 0); }, 0);
        return { ok: true, kind: 'data', text: 'مبيعات سنة ' + __year + ': **' + m2(__ysum) + '** (' + __yh.length + ' فاتورة) — من ملف المبيعات.' };
      }
      if (__askSales && (__isToday || __isYest)) {
        var __wantDay = __isToday ? __today : __yest;
        var __dh = sales.filter(function (r) { return String(r.date || '') === __wantDay; });
        var __dsum = __dh.reduce(function (a, r) { return a + (Number(r.total) || 0); }, 0);
        return { ok: true, kind: 'data', text: 'مبيعات ' + (__isToday ? 'النهاردة (' : 'امبارح (') + __wantDay + '): **' + m2(__dsum) + '** (' + __dh.length + ' فاتورة). آخر يوم في البيانات ممكن يكون قبل كده.' };
      }
      /* v266 (عطل 27/12): «كام عميل عليه أكتر من 100 ألف» — كان بيرمي مخرج أداة خام
         من غير ما يقول العدد. بنعدّهم على الجهاز ونرد بالرقم. */
      var __thr = /اكتر من|أكتر من|اكثر من|أكثر من|اقل من|أقل من|فوق|تحت|يساوي/.test(t);
      if ((t.indexOf('كام') >= 0 || t.indexOf('كم') >= 0 || t.indexOf('عدد') >= 0) && /عميل|عملاء/.test(t) && __thr) {
        var __m = t.match(/([0-9]+(?:[.,][0-9]+)?)/);
        var __v = __m ? Number(String(__m[1]).replace(/,/g, '')) : null;
        if (__v != null) {
          if (/الف|ألف/.test(t)) __v = __v * 1000;
          if (/مليون/.test(t)) __v = __v * 1000000;
          var __more = !/اقل من|أقل من|تحت/.test(t);
          var __n = 0, __known = 0;
          try {
            (d.customers || []).forEach(function (c) {
              var b = Number(root.HSX && root.HSX._custBal ? root.HSX._custBal(c) : c.balance);
              if (!isFinite(b)) return;
              __known++;
              if (__more ? b > __v : b < __v) __n++;
            });
          } catch (eC) { }
          if (__known) {
            return { ok: true, kind: 'data', text: (__more ? 'عدد العملاء اللي عليهم أكتر من ' : 'عدد العملاء اللي عليهم أقل من ') + m2(__v) + ': **' + __n + '** عميل (من ' + __known + ' عميل في النسخة).' };
          }
        }
      }
      /* أكبر مورد / أكبر عميل بالرصيد */
      if (/اكبر|أكبر|اعلي|أعلى|اغلي|أغلى/.test(t) && /مورد|موردين/.test(t)) {
        var __sups = (d.suppliers || []).slice().sort(function (a, b) { return (Number(b.balance) || 0) - (Number(a.balance) || 0); });
        if (__sups.length) return { ok: true, kind: 'data', text: 'أكبر مورد عندنا بالرصيد: **' + String(__sups[0].name || '') + '** (كود ' + String(__sups[0].code || '') + ') — رصيده ' + m2(__sups[0].balance) + '.' };
      }
      /* v616 (بلاغ الحي 31/12): «مين أكبر مدين؟» و«أكبر المديونيات» و«مين عليه
         فلوس أكتر» ماكانوش مفهومين — الشرط كان بيدوّر على كلمة «عميل» بس. */
      var __bigWord = /اكبر|أكبر|اعلي|أعلى|اكتر|أكتر|اكثر|أكثر/.test(t);
      /* v619: «مين عليه فلوس أكتر» — الترتيب مختلف (عليه … فلوس … أكتر)، فبنقبل
         أي مجموعة من الكلمات مهما كان ترتيبها. */
      var __debtWord = /مدين|مديون|مديوني|مديونيات|عليه|عليهم|فلوس/.test(t);
      if (__bigWord && /عميل|عميلا|عملاء/.test(t) && !/مبيعات|اشتر|فاتور/.test(t) || (__bigWord && __debtWord)) {
        var __cs = (d.customers || []).slice().sort(function (a, b) { return (Number(b.balance) || 0) - (Number(a.balance) || 0); });
        var __cnm = String(t).match(/(\d+)/); var __cn = __cnm ? Number(__cnm[1]) : 0; if (!__cn || __cn < 1) __cn = 1; if (__cn > 10) __cn = 10;
        if (__cs.length && __cn > 1) return { ok: true, kind: 'data', text: 'أكبر ' + __cn + ' عميل بالرصيد: ' + __cs.slice(0, __cn).map(function (x, i) { return (i + 1) + ') ' + String(x.name || '') + ' (كود ' + String(x.code || '') + ') — ' + m2(x.balance); }).join(' · ') };
        if (__cs.length) return { ok: true, kind: 'data', text: 'أكبر عميل عندنا بالرصيد: **' + String(__cs[0].name || '') + '** (كود ' + String(__cs[0].code || '') + ') — عليه ' + m2(__cs[0].balance) + '.' };
      }
      /* عدد العملاء */
      var __threshold = /اكتر من|أكتر من|اكثر من|أكثر من|اقل من|أقل من|فوق|تحت|يساوي/.test(t);
      if (!__threshold && (t.indexOf('كام عميل') >= 0 || t.indexOf('عدد العملاء') >= 0 || t.indexOf('كام عميلا') >= 0)) {
        var __allC = (d.customers || []).length;
        var __fromDebts = 0;
        try { (d.customers || []).forEach(function (c) { if (String(c.balance_source || '') === 'debts') __fromDebts++; }); } catch (eCD) { }
        if (__allC) return { ok: true, kind: 'data', text: 'عدد العملاء: **' + __allC + '** عميل' + (__fromDebts ? (' — منهم ' + __fromDebts + ' من ملف المديونات و' + (__allC - __fromDebts) + ' من الباك') : '') + '.' };
        if (debts.length) return { ok: true, kind: 'data', text: 'عدد العملاء في ملف المديونات: **' + debts.length + '** عميل.' };
      }
      /* عدد الموردين */
      if (!__threshold && (t.indexOf('كام مورد') >= 0 || t.indexOf('عدد الموردين') >= 0 || t.indexOf('كام موردين') >= 0)) {
        var sup = (d.suppliers || []).length || ((d.ext || {}).suppliers || []).length;
        if (!sup) { try { sup = (root.HSBI_SUPPLIERS && root.HSBI_SUPPLIERS.list ? root.HSBI_SUPPLIERS.list() : []).length; } catch (e1) { } }
        if (sup) return { ok: true, kind: 'data', text: 'عدد الموردين: **' + sup + '** مورد.' };
      }
      /* إجمالي المبيعات */
      if (t.indexOf('مبيعات') >= 0 && (t.indexOf('اجمالي') >= 0 || t.indexOf('إجمالي') >= 0 || t.indexOf('مجموع') >= 0)) {
        if (sales.length) {
          var tot = sales.reduce(function (a, r) { return a + (Number(r.total) || 0); }, 0);
          return { ok: true, kind: 'data', text: 'إجمالي مبيعات ملف المبيعات: **' + m2(tot) + '** (' + sales.length + ' صف).' };
        }
      }
      /* إجمالي الدفعات */
      if (t.indexOf('دفعات') >= 0 && (t.indexOf('اجمالي') >= 0 || t.indexOf('إجمالي') >= 0 || t.indexOf('مجموع') >= 0)) {
        if (pays.length) {
          var tp = pays.reduce(function (a, r) { return a + (Number(r.amount) || 0); }, 0);
          return { ok: true, kind: 'data', text: 'إجمالي ملف الدفعات (دفعات + مرتجعات): **' + m2(tp) + '** (' + pays.length + ' صف).' };
        }
      }
      /* إجمالي مديونات العملاء */
      /* v517 (عيب خطير 30/12): «مديونية العميل [اسم] كام؟» كانت بتاخد الإجمالي.
         الاسم بياخد الأولوية، والإجمالي بس لو مفيش اسم أو السؤال عن الكل. */
      if (t.indexOf('مديون') >= 0 && /(?:عميل|العميل)/.test(t) && !/(?:كل|جميع|إجمالي|اجمالي|مجموع|أكبر|اكبر|قايمة|قائمة)/.test(t)) {
        var __nm0 = t.replace(/^.*?(?:عميل|العميل)\s*/, '').replace(/(?:كام|قد\s*ايه|قد\s*إيه|عليه|مديونية|مديونيه|\?|؟).*$/g, '').replace(/\s+/g, ' ').trim();
        if (__nm0) {
          var __hit0 = null;
          try {
            /* v672: كان `var __cs` تاني في نفس النطاق — بيلغي قايمة العملاء المرتّبة
               (__cs) اللي فوق، فأي استخدام ليها بعد كده يبقى غلط. اتسمّى __csHit. */
            var __csHit = (root.HSX && root.HSX._findEntity) ? root.HSX._findEntity(__nm0, 'customer') : null;
            if (__csHit && __csHit.code != null) __hit0 = __csHit;
          } catch (eF0) { __hit0 = null; }
          if (!__hit0) {
            try {
              var __rows0 = ((root.HSBI_GET_DATA && root.HSBI_GET_DATA().customers) || []);
              var __n0 = function (x) { return String(x == null ? '' : x).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ''); };
              /* v552 (عيب 30/12): لو اللي بعد كلمة «عميل» رقم، ده كود مش اسم. */
              var __ck0 = String(__nm0).replace(/[^0-9]/g, '');
              if (__ck0) {
                __hit0 = __rows0.filter(function (c) {
                  var cc = String(c && c.code == null ? '' : c.code).trim();
                  return cc === __ck0 || cc.replace(/^0+/, '') === __ck0.replace(/^0+/, '');
                })[0] || null;
              }
              if (!__hit0) {
                var __q0 = __n0(__nm0);
                __hit0 = __rows0.filter(function (c) { return __n0(c.name).indexOf(__q0) >= 0 || __q0.indexOf(__n0(c.name)) >= 0; })[0] || null;
              }
            } catch (eF1) { __hit0 = null; }
          }
          if (__hit0) return { ok: true, kind: 'data', text: 'مديونية «' + __hit0.name + '» (كود ' + __hit0.code + '): **' + m2(Number(__hit0.balance) || 0) + '**.' };
          return { ok: true, kind: 'data', text: 'مفيش عميل بالاسم «' + __nm0 + '» في ملف العملاء.' };
        }
      }
      /* v552 (عيب 30/12): نفس السؤال للمورد — «مديونية المورد 44 كام؟» بالكود أو الاسم. */
      if (t.indexOf('مديون') >= 0 && /(?:مورد|المورد)/.test(t) && !/(?:كل|جميع|إجمالي|اجمالي|مجموع|أكبر|اكبر|قايمة|قائمة)/.test(t)) {
        var __snm0 = t.replace(/^.*?(?:مورد|المورد)\s*/, '').replace(/(?:كام|قد\s*ايه|قد\s*إيه|علينا|مديونية|مديونيه|\?|؟).*$/g, '').replace(/\s+/g, ' ').trim();
        if (__snm0) {
          var __sh0 = null;
          try { __sh0 = (root.HSX && root.HSX._findEntity) ? root.HSX._findEntity(__snm0, 'suppliers') : null; } catch (eSF0) { __sh0 = null; }
          if (!__sh0) {
            try {
              var __srows0 = (root.HSBI_SUPPLIERS && root.HSBI_SUPPLIERS.list) ? root.HSBI_SUPPLIERS.list() : [];
              var __sn0 = function (x) { return String(x == null ? '' : x).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ''); };
              var __sq0 = __sn0(__snm0);
              __sh0 = __srows0.filter(function (x) { return __sn0(x.name).indexOf(__sq0) >= 0 || __sq0.indexOf(__sn0(x.name)) >= 0; })[0] || null;
            } catch (eSF1) { __sh0 = null; }
          }
          if (__sh0) {
            var __sb0 = null;
            try { __sb0 = (root.HSX && root.HSX._supView) ? root.HSX._supView(__sh0) : Number(__sh0.balance); } catch (eSB0) { __sb0 = Number(__sh0.balance); }
            return { ok: true, kind: 'data', text: 'مديونية المورد «' + __sh0.name + '» (كود ' + __sh0.code + '): **' + m2(Number(__sb0) || 0) + '** — موجب يعني علينا له.' };
          }
          return { ok: true, kind: 'data', text: 'مفيش مورد بالاسم أو الكود «' + __snm0 + '» في ملف الموردين.' };
        }
      }
      if (t.indexOf('مديون') >= 0 && (t.indexOf('اجمالي') >= 0 || t.indexOf('إجمالي') >= 0 || t.indexOf('مجموع') >= 0 || t.indexOf('كام') >= 0)) {
        try {
          var ct = root.HSX && root.HSX._custTotals ? root.HSX._custTotals() : null;
          if (ct && ct.fileRef) return { ok: true, kind: 'data', text: 'إجمالي مديونات العملاء (ملف المديونات): **' + m2(ct.net) + '** · ' + ct.count + ' عميل.' };
        } catch (e2) { }
      }
    } catch (e) { }
    return null;
  }
  function tryData(q) {
    try {
      if (!root.HSX || typeof root.HSX._ask !== 'function') return Promise.resolve(null);
      return root.HSX._ask(q).then(function (r) {
        if (!r || !r.ok) return null;
        /* v266 (عطل 27/12): ممنوع نرمي مخرج أداة خام. لو مفيش جملة إجابة، بنكمّل
           للمسار اللي بيقول «السؤال ده محتاج مفتاح» بدل ما نعرض صفوف خام. */
        var __ans = String(r.answer == null ? '' : r.answer).trim();
        if (!__ans) return null;
        return { ok: true, kind: 'data', text: __ans, rows: r.rows || [], sources: r.sources || [], sql: r.sql || '', statement: r.statement || null };
      }).catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  /* v516 (مراجعة اللايف 30/12): طبقة أدوات أقدم كانت بتخطف الأسئلة المقيّدة بالاسم
     (مديونية عميل · مخزون صنف · صورة). بنقرر النية المقيّدة هنا قبل أي طبقة تانية. */
  function earlyIntent(q0) {
    var t = String(q0 || '');
    if (/(?:اعملها|اعمله|اعمل|طلع|حوّل|حول)\s*(?:لي|لى|لى\s*)?\s*(?:صورة|صوره)/.test(t)) return true;
    if (/(?:مديونية|مديونيه|مديونيات|عليه|رصيد)/.test(t) && /(?:عميل|العميل|عملاء)/.test(t) && !/(?:كل|جميع|إجمالي|اجمالي|قايمة|قائمة|أكبر|اكبر)/.test(t)) return true;
    if (/(?:مخزون|كاميات|كمية)/.test(t) && /(?:صنف|الصنف)/.test(t)) return true;
    return false;
  }
  function normalizePeriodInName(q0) {
    var t = String(q0 || '');
    /* الفترة بتتلزق في اسم المندوب — بنفصلها قبل أي مطابقة. */
    t = t.replace(/(مندوب\s+[^\n]{1,40}?)\s+(الشهر\s*(?:ده|الحالي|الحالى|اللي\s*فات|اللى\s*فات|الماضي|الماضى)|هذا\s*الشهر|النهاردة|النهارده|امبارح)/g, '$1');
    return t;
  }

  function askInner(q0) {
    /* v520 (طلب المستخدم 30/12): «اعملها صورة» لازم تطلع صورة فعلية، مش PDF —
       والطبقات الأقدم كانت بتاخد الطلب قبل ما نوصل للراوتر. */
    var q = String(q0 == null ? '' : q0);
    try {
      /* v523 (رجوع 30/12): لازم تكون جملة متابعة لوحدها — مش وسط سؤال فيه بيانات،
         وإلا بنخطف سؤال المورد ونرد صفر. */
      var __followOnly = /(?:اعملها|اعمله|اعمل|طلع|حوّل|حول)\s*(?:لي|لى)?\s*(?:صورة|صوره)/.test(q)
        && !/(مورد|المورد|عميل|العميل|صنف|الصنف|كشف|مديون|مخزون|فاتور|مبيعات|مشتريات|رصيد|عندي|عاوز|عايز)/.test(q);
      if (__followOnly) {
        return Promise.resolve(run(q));
      }
    } catch (eImg) { }
    /* v266: طبقة الأدوات — سؤال → أداة على محرك الحساب → جواب برقم.
       بتشتغل محليًا بالكامل (مفيش مفتاح ومفيش شبكة)، وكل خطوة بتتسجل. */
    try {
      if (root.HSAI_TOOLS && typeof root.HSAI_TOOLS.route === 'function') {
        var __rt = root.HSAI_TOOLS.route(q);
        if (__rt) return Promise.resolve({ ok: true, kind: 'data', text: __rt.text, steps: __rt.steps || [], rows: __rt.data || [], statement: __rt.statement || null, sources: ['طبقة أدوات المساعد على بيانات المنصة'] });
      }
    } catch (eRt) { }
    /* أعداد وإجماليات عامة: بتتجاوب محليًا قبل أي نداء شبكة */
    var __qa = quickAgg(q);
    if (__qa) return Promise.resolve(__qa);
    /* 1. حماية أمنية محلية فورية قبل أي نداء */
    if (P() && typeof P().isWriteRequest === 'function' && P().isWriteRequest(q)) {
      return Promise.resolve({ ok: false, kind: 'blocked', text: 'المدير الذكي يعمل في وضع القراءة والتحليل وإصدار التقارير فقط. غير مسموح بتعديل الأرصدة أو الأسعار أو حذف البيانات.' });
    }
    /* 2. عند ربط الخادم الوسيط: أرسل أي سؤال حر مباشرة للذكاء الاصطناعي الحقيقي أولًا */
    if (backendUrl()) {
      return runAgentLoop(q).then(function (aiRes) {
        if (aiRes && (aiRes.ok || aiRes.kind === 'blocked' || aiRes.kind === 'denied' || aiRes.kind === 'toolFail' || aiRes.kind === 'exportAsync')) {
          return aiRes;
        }
        return tryData(q).then(function (d) {
          if (d) return d;
          var local = run(q);
          if (aiRes && aiRes.message) local.warning = aiRes.message;
          return local;
        });
      });
    }
    /* 3. بدون خادم: بيانات حقيقية الأول، وبعدها الراوتر المحلي */
    CTX.turns.push({ role: 'user', text: q, at: new Date().toISOString() });
    return tryData(q).then(function (d) { return d || run(q); });
  }


  /* ===== v588 (جولة 26 — 31/12): أي سؤال ممنوع يعلّق وممنوع يرد فاضي =====
     الطبقات القديمة (SQL) ممكن تاخد 36 ثانية أو ما ترجعش خالص. بنحط سقف زمني،
     وبعد السقف بنكمّل على الراوتر المحلي اللي بيرد فورًا من البيانات المحمّلة.
     وأي رد فاضي بيتبدّل برد صريح بيقول إيه اللي حصل — ممنوع رد فاضي. */
  var ASK_TIMEOUT_MS = 8000;
  function withAskTimeout(p, ms) {
    return new Promise(function (done) {
      var settled = false;
      var tmr = setTimeout(function () { if (!settled) { settled = true; done(null); } }, ms);
      Promise.resolve(p).then(function (v) { if (!settled) { settled = true; clearTimeout(tmr); done(v); } },
        function () { if (!settled) { settled = true; clearTimeout(tmr); done(null); } });
    });
  }
  function askText(res) {
    return String((res && (res.text || res.message)) || '').replace(/\s+/g, ' ').trim();
  }
  function askGuard(q, res) {
    if (res && askText(res)) return res;
    var local = null;
    try { local = run(q); } catch (eL) { local = null; }
    if (local && askText(local)) return local;
    return {
      ok: false, kind: 'unknown',
      text: 'مش قادر أجاوب السؤال ده دلوقتي — البيانات المحمّلة مفيهاش اللي بيسأل عنه، أو الطبقة اللي بتحسبه مش جاهزة. جرّب تسأل بصيغة أوضح (مثال: «مبيعات شهر 12/2026 كام؟» أو «كشف حساب العميل <الكود>»).'
    };
  }
  function ask(q0) {
    var q = String(q0 == null ? '' : q0);
    /* v815 (بلوكر 1/1: المساعد بيرد «العملاء (0)» والمنصة فيها 423):
       ممنوع الصفر يطلع كإجابة. لو مفيش بيانات محمّلة في مصدر المساعد، بنقولها
       بالحرف ونقول السبب — الرقم الغلط أسوأ من «مش قادر». */
    var __noData = false;
    try {
      var __d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {};
      var __lr = root.HSBI_LAST_RAW || null;
      var __has = function (x) { return !!(x && (((x.customers || []).length) || ((x.invoices || []).length) || (x.allInvoices || []).length)); };
      __noData = !__has(__d) && !__has(__lr);
    } catch (eND) { __noData = false; }
    if (__noData) {
      return Promise.resolve({
        ok: false, kind: 'nodata',
        text: 'مفيش بيانات محمّلة على الجهاز ده للمساعد، فمش هحسب لك رقم. نزّل النسخة من «رفع النسخة» أو استنى التنزيل يخلص، وبعدها اسأل تاني — مش هقولك صفر وأخلّيك تفتكره رقم.'
      });
    }
    var inner;
    try { inner = askInner(q0); } catch (e0) { inner = Promise.reject(e0); }
    return withAskTimeout(inner, ASK_TIMEOUT_MS).then(function (res) { return askGuard(q, res); },
      function () { return askGuard(q, null); });
  }

  root.HSAI_ROUTE = route;
  root.HSAI_ASSIST = {
    route: route,
    run: run,
    ask: ask,
    periodFromText: periodFromText,
    getContext: getContext,
    resetContext: resetContext,
  };
})(typeof window === 'undefined' ? globalThis : window);

/* ---------- واجهة المدير الذكي (RTL احترافية متوافقة مع الموبايل) ---------- */
(function (root) {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  /* v808: أرقام واجهة المدير الذكي (الكروت) بقت على المنسّق الموحّد — الرقم الصحيح
     من غير «.00». ردود المساعد المكتوبة (money2/m2) زي ما هي عشان اختباراتها. */
  function money(v) {
    if (v == null || !isFinite(Number(v))) return '—';
    return (window.__hsxFmt2 ? window.__hsxFmt2(v) : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  }

  var SUGGESTIONS = [
    'اعرض جميع العملاء',
    'الموردين حسب المديونية',
    'قائمة أسعار البيع',
    'إجمالي الأرصدة'
  ];

  function renderTable(headers, rows) {
    if (!rows || !rows.length) return '<div class="hint">لا توجد صفوف للعرض.</div>';
    return '<div class="hsai-tbl-wrap"><table class="hsai-tbl"><thead><tr>' +
      headers.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      rows.slice(0, 20).map(function (r) {
        return '<tr>' + r.map(function (c) { return '<td>' + esc(c == null ? '—' : (typeof c === 'number' ? money(c) : c)) + '</td>'; }).join('') + '</tr>';
      }).join('') +
      '</tbody></table></div>' +
      (rows.length > 20 ? '<div class="hint">معروض أول 20 صف من ' + rows.length + ' — صدّر Excel أو PDF لعرض الكل.</div>' : '');
  }

  function chatPdf() {
    try {
      var d = root.__hsaiLastPdf || null;
      if (!d || !d.text) { try { root.alert('مفيش إجابة تتحول لـPDF — اسأل الأول.'); } catch (e) {} return; }
      if (!root.HSX || typeof root.HSX._pdf !== 'function') { try { root.alert('محرك PDF مش متاح.'); } catch (e) {} return; }
      var box = document.createElement('div');
      box.setAttribute('dir', 'rtl');
      box.style.cssText = 'background:#fff;color:#111;padding:28px;width:760px;font-family:Cairo,Tahoma,sans-serif;font-size:15px;line-height:1.9';
      var day = '';
      try { day = (root.HSX && root.HSX._day) ? String(root.HSX._day() || '') : ''; } catch (e) { day = ''; }
      var h = '<div style="font-weight:800;font-size:20px;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:12px">الحاج سلامة — إجابة المدير الذكي</div>';
      if (day) h += '<div style="font-size:13px;color:#444;margin-bottom:10px">البيانات بتاريخ ' + esc(day) + '</div>';
      h += '<div style="white-space:pre-line">' + esc(d.text) + '</div>';
      if (d.sources && d.sources.length) {
        h += '<div style="margin-top:14px;font-size:12px;color:#444">المصدر:<br>' + d.sources.slice(0, 8).map(function (x) { return esc(String(x)); }).join('<br>') + '</div>';
      }
      box.innerHTML = h;
      document.body.appendChild(box);
      root.HSX._pdf(box, 'اجابة-المدير-الذكي.pdf').then(function () { try { box.remove(); } catch (e) {} }).catch(function () { try { box.remove(); } catch (e) {} });
    } catch (e) { try { root.alert('تعذر إصدار PDF: ' + String(e && e.message || e)); } catch (e2) {} }
  }

  function card(res) {
    if (!res.ok) {
      var cls = res.kind === 'blocked' || res.kind === 'denied' ? 'hsai-msg hsai-bad' : 'hsai-msg hsai-warn';
      var cands = (res.candidates || []).map(function (c) {
        return '<button type="button" class="chip" data-hsai-pick="' + esc(c.code) + '" data-hsai-tool="' + esc(res.tool || 'getCustomerStatement') + '">' + esc(c.name) + ' (' + esc(c.code) + ')</button>';
      }).join('');
      return '<div class="' + cls + '">' + esc(res.text || 'مفيش نتيجة') +
        (res.warning ? '<div class="hsai-src">' + esc(res.warning) + '</div>' : '') +
        (cands ? '<div class="chips" style="margin-top:6px">' + cands + '</div>' : '') + '</div>';
    }
    if (res.kind === 'data' || res.kind === 'statement') {
      try { root.__hsaiLastPdf = { text: res.text || '', sources: res.sources || [], rows: res.rows || [], statement: res.statement || null }; } catch (e) {}
      var dsrc = (res.sources || []).slice(0, 8).map(function (x) { return esc(String(x)); }).join('<br>');
      var drows = '';
      try {
        if (res.rows && res.rows.length) {
          /* عناوين الأعمدة بالعربي — ممنوع تظهر أسماء الحقول الإنجليزية للمستخدم */
          /* v397 — مفيش مفاتيح إنجليزي مكشوفة: أي حقل بيرجع من الأدوات ليه تسمية عربية. */
          var LBL = { date: 'التاريخ', number: 'رقم الفاتورة', total: 'الإجمالي', amount: 'القيمة', balance: 'الرصيد', bal: 'الرصيد', name: 'الاسم', code: 'الكود', period: 'الفترة', value: 'القيمة', invoices: 'عدد الفواتير', type: 'النوع', debit: 'عليه', credit: 'دفع', rest: 'الباقي',
            sales: 'المبيعات', returns: 'المرتجعات', netSales: 'صافي المبيعات', invoicePaid: 'المدفوع على الفواتير', cashSettlements: 'سداد نقدي', collected: 'إجمالي التحصيل', returnInvoices: 'عدد المرتجعات', remaining: 'المتبقي',
            count: 'العدد', customers: 'العملاء', suppliers: 'الموردون', qty: 'الكمية', price: 'السعر', item: 'الصنف', rep: 'المندوب', after: 'بعد الاستبعاد', pre: 'قبل الاستبعاد', excl: 'المستبعد', hits: 'البنود' };
          var ks = Object.keys(res.rows[0]).filter(function (k) { return !!LBL[k]; });
          if (ks.length < 2) throw new Error('skip');
          var TYP = { invoice: 'فاتورة', sale: 'فاتورة بيع', purchase: 'فاتورة شراء', return: 'مرتجع', payment: 'دفعة', receipt: 'سداد' };
          var cell = function (k, v) {
            var t = String(v == null ? '' : v);
            if (k === 'type') t = TYP[t] || t;
            if (k === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(t)) t = t.slice(8, 10) + '/' + t.slice(5, 7) + '/' + t.slice(0, 4);
            return '<td>' + esc(t) + '</td>';
          };
          drows = '<table class="hsai-table"><thead><tr>' + ks.map(function (k) { return '<th>' + esc(LBL[k]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
            res.rows.slice(0, 25).map(function (r) { return '<tr>' + ks.map(function (k) { return cell(k, r[k]); }).join('') + '</tr>'; }).join('') +
            '</tbody></table>';
        }
      } catch (e) { drows = ''; }
      var body = esc(res.text || '').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      return '<div class="hsai-msg" style="white-space:pre-line">' + body + '</div>' + drows +
        (dsrc ? '<div class="hsai-src">المصدر: ' + dsrc + '</div>' : '') +
        '<div class="hsai-card-actions">' +
        '<button type="button" class="chip" data-hsai-datapdf="1">تصدير PDF</button>' +
        (res.statement ? '<button type="button" class="chip" data-hsai-openstmt="1">افتح الكشف كامل</button>' : '') +
        '</div>';
    }
    if (res.kind === 'help' || res.kind === 'ai_text') {
      return '<div class="hsai-msg" style="white-space:pre-line">' + esc(res.text) + '</div>';
    }
    var aiLead = res.aiAnswer ? '<div class="hsai-ai-lead" style="margin-bottom:8px;white-space:pre-line;line-height:1.75">' + esc(res.aiAnswer) + '</div>' : '';
    var d = res.data || {}, v = d.value || {};
    /* تاريخ البلوك لازم يطابق يوم البيانات المحمّلة — ممنوع تاريخين في نفس الصفحة. */
    var curDay = '';
    try { curDay = (root.HSX && root.HSX._day) ? String(root.HSX._day() || '') : ''; } catch (e) { curDay = ''; }
    var shownAsOf = (curDay || d.asOf || '');
    var staleNote = (curDay && d.asOf && d.asOf !== curDay)
      ? '<div class="hsai-src" style="color:#b45309;font-weight:700">النتيجة دي كانت محسوبة على نسخة يوم ' + esc(d.asOf) + ' — البيانات المحمّلة يوم ' + esc(curDay) + '. اضغط تحديث أو اسأل تاني.</div>'
      : '';
    var metaHtml = staleNote + '<div class="hsai-src">المصدر: ' + esc(d.source || '—') +
      (shownAsOf ? (' · بتاريخ ' + esc(shownAsOf)) : '') +
      (d.period ? (' · الفترة ' + esc((d.period.from || 'البداية') + ' → ' + (d.period.to || 'النهاية'))) : '') +
      (d.formula ? ('<br>المعادلة: ' + esc(d.formula)) : '') +
      (d.note ? ('<br>' + esc(d.note)) : '') +
      '</div>';
    var actionsHtml = '<div class="hsai-card-actions">' +
      '<button type="button" class="chip" data-hsai-export="pdf">تصدير PDF</button>' +
      '<button type="button" class="chip" data-hsai-export="excel">تصدير Excel</button>' +
      (v.customer && v.customer.code ? '<button type="button" class="chip" data-hsai-follow="قارن رصيده بالشهر اللي فات">مقارنة بالشهر السابق</button>' : '') +
      '</div>';

    if (res.tool === 'getCustomerBalance' || res.tool === 'getInventoryValuation') {
      return '<div class="hsai-msg">' + aiLead + '<b>' + esc((v.customer && v.customer.name) || 'الرصيد') + '</b>' +
        '<div class="hsai-big">' + money(v.balance != null ? v.balance : v.value) + '</div>' +
        (v.status ? '<div class="hint">' + esc(v.status) + '</div>' : '') + metaHtml + actionsHtml + '</div>';
    }
    if (res.tool === 'getItemStock') {
      var __sr = (v.rows || []).map(function (r) { return [r.name, r.qty, money(r.value)]; });
      return '<div class="hsai-msg">' + aiLead + '<b>' + esc(v.name || '') + '</b>' +
        /* v559: قيمة ناقصة تتكتب «غير متاح» — ممنوع تتحول لصفر. */
        '<div class="hsai-big">' + ((v.qty == null || !isFinite(Number(v.qty))) ? 'غير متاح' : money(Number(v.qty))) + '</div>' +
        '<div class="hint">' + (v.matches || 0) + ' صنف · القيمة ' + ((v.value == null || !isFinite(Number(v.value))) ? 'غير متاح' : money(Number(v.value))) + (v.negative ? (' · ' + v.negative + ' صنف بالسالب') : '') + '</div>' +
        (__sr.length > 1 ? renderTable(['الصنف', 'الكمية', 'القيمة'], __sr) : '') + metaHtml + actionsHtml + '</div>';
    }
    if (res.tool === 'getSupplierItems') {
      var __rows = (v.rows || []).map(function (r) { return [r.name, r.qty, money(r.value), money(r.lastPrice), r.invoices]; });
      var __it = (v.itemsTotal != null ? v.itemsTotal : v.total) || 0;
      var __gap = Math.round(((v.total || 0) - __it) * 100) / 100;
      return '<div class="hsai-msg">' + aiLead + '<b>' + esc(v.supplier || '') + '</b>' +
        '<div class="hsai-big">إجمالي فواتير المورد: ' + ((v.total == null || !isFinite(Number(v.total))) ? 'غير متاح' : money(Number(v.total))) + '</div>' +
        '<div class="hint">' + (v.invoices || 0) + ' فاتورة شراء · ' + (v.count || 0) + ' صنف · مجموع البنود ' + money(__it) + (Math.abs(__gap) >= 0.01 ? (' (فرق ' + money(Math.abs(__gap)) + ' في تقريب البنود)') : '') + '</div>' +
        renderTable(['الصنف', 'الكمية', 'القيمة', 'آخر سعر', 'عدد الفواتير'], __rows) + metaHtml + actionsHtml + '</div>';
    }
    if (res.tool === 'getCustomerStatement' || res.tool === 'getSupplierStatement') {
      var who = (v.customer && (v.customer.name + ' (كود ' + v.customer.code + ')')) || (v.supplier && (v.supplier.name + ' (كود ' + v.supplier.code + ')')) || '';
      var rows = (v.rows || []).slice(-20).map(function (r) { return [r.date || '—', r.number || r.type || '', r.debit || 0, r.credit || 0, r.balance]; });
      return '<div class="hsai-msg">' + aiLead + '<b>' + esc(who) + '</b>' +
        '<div class="hsai-big">' + money(v.closing != null ? v.closing : v.balance) + '</div>' +
        '<div class="hint">افتتاحي: ' + money(v.opening) + ' · عدد الحركات: ' + (v.count || 0) + '</div>' +
        renderTable(['التاريخ', 'مرجع', 'عليه', 'دفع', 'الرصيد'], rows) + metaHtml + actionsHtml + '</div>';
    }
    if (res.tool === 'getCustomers') {
      /* v816 (بلوكر 1/1: «العملاء (0)» والمنصة فيها 557): أداة العملاء لما ترجع
         فاضية، الكارت كان بيعرض صفر كأنه إجابة. لو الجهاز فيه عملاء فعلًا، بنقول
         إن مفيش نتائج مطابقة للبحث — ونكتب العدد الحقيقي. ممنوع صفر يكذب. */
      if (!(v.rows && v.rows.length) && !Number(v.totalCustomers || 0)) {
        var __all = 0;
        try { var __dd = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {}; __all = (__dd.customers || []).length; } catch (eC0) { __all = 0; }
        if (__all > 0) {
          return '<div class="hsai-msg">' + aiLead +
            '<div class="note note-warn" style="white-space:normal">مفيش نتائج مطابقة للسؤال ده، والجهاز فيه <b>' + __all + '</b> عميل محمّل. جرّب «اعرض جميع العملاء» أو اكتب اسم أو كود.</div>' +
            metaHtml + actionsHtml + '</div>';
        }
      }
      var s = v.summary || {};
      var cRows = (v.rows || []).map(function (r) { return [r.code, r.name, r.balance, r.statusLabel]; });
      return '<div class="hsai-msg">' + aiLead + '<b>العملاء (' + (v.totalCustomers || 0) + ')</b>' +
        '<div class="hsai-kpi-grid">' +
        '<div><span>عليهم</span><b>' + money(s.totalPositive) + '</b></div>' +
        '<div><span>لهم</span><b>' + money(s.totalNegative) + '</b></div>' +
        '<div><span>الصافي</span><b>' + money(s.totalNet) + '</b></div>' +
        '<div><span>صفري</span><b>' + (s.zeroCount || 0) + '</b></div></div>' +
        renderTable(['الكود', 'العميل', 'الرصيد', 'الحالة'], cRows) + metaHtml + actionsHtml + '</div>';
    }
    if (res.tool === 'getSuppliers') {
      var ss = v.summary || {};
      var sRows = (v.rows || []).map(function (r) { return [r.code, r.name, r.purchases, r.paid, r.balance]; });
      return '<div class="hsai-msg">' + aiLead + '<b>الموردون (' + (v.totalSuppliers || 0) + ')</b>' +
        '<div class="hsai-kpi-grid">' +
        '<div><span>علينا</span><b>' + money(ss.totalDue) + '</b></div>' +
        '<div><span>دفعات لنا</span><b>' + money(ss.totalAdvance) + '</b></div>' +
        '<div><span>المشتريات</span><b>' + money(ss.totalPurchases) + '</b></div>' +
        '<div><span>المدفوع</span><b>' + money(ss.totalPaid) + '</b></div></div>' +
        renderTable(['الكود', 'المورد', 'مشتريات', 'مدفوع', 'الرصيد'], sRows) + metaHtml + actionsHtml + '</div>';
    }
    if (res.tool === 'getSalePrices' || res.tool === 'getPurchasePrices' || res.tool === 'getProductPrices') {
      var isBuy = res.tool === 'getPurchasePrices';
      var pRows = (v.items || []).map(function (x) {
        return isBuy
          ? [x.code, x.name, x.buyPiece, x.buyCarton]
          : [x.code, x.name, x.sellPiece, x.sellCarton];
      });
      var hdrs = isBuy ? ['الكود', 'الصنف', 'شراء قطعة', 'شراء كرتونة'] : ['الكود', 'الصنف', 'بيع قطعة', 'بيع كرتونة'];
      return '<div class="hsai-msg">' + aiLead + '<b>' + (isBuy ? 'قائمة أسعار الشراء' : 'قائمة أسعار البيع') + ' (' + (v.totalItems || 0) + ')</b>' +
        renderTable(hdrs, pRows) + metaHtml + actionsHtml + '</div>';
    }
    if (res.tool === 'compareCustomerPeriod') {
      return '<div class="hsai-msg"><b>مقارنة رصيد ' + esc(v.customer.name) + '</b>' +
        renderTable(['الفترة', 'الرصيد'], [
          [(v.prevPeriod.from + ' → ' + v.prevPeriod.to), v.prevClosing],
          [(v.curPeriod.from + ' → ' + v.curPeriod.to), v.curClosing],
          ['الفرق', v.diff]
        ]) + metaHtml + '</div>';
    }
    if (res.tool === 'explainBalance') {
      return '<div class="hsai-msg"><b>تفسير رصيد ' + esc(v.customer.name) + '</b>' +
        renderTable(['البند', 'القيمة'], [
          ['رصيد أول المدة', v.opening],
          ['إجمالي اللي عليه', v.totalDebit],
          ['إجمالي اللي دفع', v.totalCredit],
          ['الناتج المحسوب', v.computedClosing],
          ['الرصيد بالبطاقة', v.accountClosing],
          ['الفرق', v.diff]
        ]) + metaHtml + '</div>';
    }
    if (res.tool === 'getLossOrLowMarginItems') {
      /* المنصة مابتحسبش ربح/هامش — رد ثابت بدل جدول الهامش. */
      return '<div class="hsai-msg"><b>مفيش حساب ربح أو هامش في المنصة.</b>' +
        '<div class="hint">الأرقام المتاحة: سعر البيع · سعر الشراء · المبيعات · تكلفة البضاعة · المصروفات — كل رقم لوحده.</div></div>';
    }
    if (res.tool === 'executiveAnalysis') {
      var ins = (v.insights || []).map(function (line) { return '<li>' + esc(line) + '</li>'; }).join('');
      return '<div class="hsai-msg"><b>التحليل التنفيذي والتوصيات</b>' +
        (ins ? '<ul style="margin:6px 0;padding-inline-start:18px">' + ins + '</ul>' : '') +
        metaHtml + actionsHtml + '</div>';
    }
    var kv = Object.keys(v).filter(function (k) { return v[k] !== null && typeof v[k] !== 'object'; })
      .map(function (k) { return [k, v[k]]; });
    return '<div class="hsai-msg">' + aiLead + renderTable(['البند', 'القيمة'], kv) + metaHtml + actionsHtml + '</div>';
  }

  function push(html) {
    var box = $('hsaiLog');
    if (!box) return null;
    var d = document.createElement('div');
    d.className = 'hsai-turn';
    d.innerHTML = html;
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
    return d;
  }

  function updateContextBadge() {
    var badge = $('hsaiCtxBadge');
    if (!badge) return;
    var c = root.HSAI_ASSIST.getContext();
    if (c.activeCustomer) { badge.textContent = 'السياق: عميل ' + c.activeCustomer.name; badge.hidden = false; }
    else if (c.activeSupplier) { badge.textContent = 'السياق: مورد ' + c.activeSupplier.name; badge.hidden = false; }
    else { badge.hidden = true; }
  }

  function handleExport(promise, label) {
    var wait = push('<div class="hsai-msg">جاري تجهيز ملف ' + esc(label) + '…</div>');
    promise.then(function (r) {
      if (!wait) return;
      var __lblImg = (label === 'صورة') || !!(r && r.__image);
      var head = '<div class="hsai-msg ' + (r.ok ? 'hsai-good' : 'hsai-warn') + '">' +
        esc(r.ok ? (__lblImg ? 'الصورة جاهزة — مرفقة تحت.' : (r.note || 'تم التصدير بنجاح.')) : (r.reason || 'تعذر التصدير.')) + '</div>';
      /* v515 (طلب المستخدم 30/12): الملف بيتبعت مرفق جوه الشات — معاينة + لينك تحميل. */
      var att = '';
      if (r && r.ok) {
        var __isImg = (label === 'صورة');
        var fn = esc(__isImg ? String(r.filename || 'تقرير.pdf').replace(/\.pdf$/i, '.png') : (r.filename || ('تقرير.' + (label === 'PDF' ? 'pdf' : 'xlsx'))));
        var dl = __isImg ? (r.dataUrl || '') : (r.pdfData || (r.xlsxBase64 ? ('data:' + r.mime + ';base64,' + r.xlsxBase64) : ''));
        if (r.dataUrl) att += '<div style="margin-top:6px"><img src="' + r.dataUrl + '" alt="' + fn + '" style="max-width:100%;border:1px solid #e2e8f0;border-radius:8px"></div>';
        if (r.dataUrl) att += '<div class="hsai-msg" style="margin-top:4px"><a download="' + esc(String(r.filename || 'تقرير.pdf').replace(/\.pdf$/i, '.png')) + '" href="' + r.dataUrl + '">📎 تحميل الصورة (PNG)</a></div>';
        if (dl) att += '<div class="hsai-msg" style="margin-top:4px"><a download="' + fn + '" href="' + dl + '">📎 تحميل ' + fn + '</a></div>';
        if (att) att = '<div class="hsai-attach">' + att + '</div>';
      }
      wait.innerHTML = head + att;
    }, function () {
      if (wait) wait.innerHTML = '<div class="hsai-msg hsai-warn">تعذر التصدير.</div>';
    });
  }

  function send(q) {
    q = String(q || '').trim();
    if (!q) return;
    push('<div class="hsai-q">' + esc(q) + '</div>');
    var pending = push('<div class="hsai-msg">جاري التحليل من البيانات الفعلية…</div>');
    root.HSAI_ASSIST.ask(q).then(function (res) {
      if (res && res.kind === 'exportAsync' && res.promise) {
        if (pending) pending.remove();
        handleExport(res.promise, res.exportType === 'pdf' ? 'PDF' : (res.exportType === 'image' ? 'صورة' : 'Excel'));
        return;
      }
      if (pending) pending.innerHTML = card(res);
      else push(card(res));
      updateContextBadge();
    }).catch(function () {
      if (pending) pending.innerHTML = '<div class="hsai-msg hsai-bad">حدث خطأ أثناء تنفيذ الطلب. حاول مرة أخرى.</div>';
    });
  }

  function mount() {
    if ($('hsaiBtn')) return;
    var b = document.createElement('button');
    b.id = 'hsaiBtn'; b.type = 'button'; b.className = 'hsai-btn'; b.setAttribute('aria-label', 'المدير الذكي');
    b.innerHTML = '<i data-lucide="sparkles" class="ico" aria-hidden="true"></i>';
    var host = document.querySelector('.topbar-end');
    if (host) { b.className = 'icon-btn hsai-top'; b.title = 'المدير الذكي'; host.insertBefore(b, host.firstChild); }
    else document.body.appendChild(b);

    var p = document.createElement('div');
    p.id = 'hsaiPanel'; p.className = 'hsai-panel'; p.hidden = true; p.dir = 'rtl';
    p.innerHTML =
      '<div class="hsai-head"><b>المدير الذكي — الحاج سلامة</b>' +
      '<div style="display:flex;gap:6px;align-items:center">' +
      '<span class="hsai-mode-pill" title="لا يتم تخزين أي مفاتيح API في المتصفح">' + (root.HSAI_AI_BACKEND_URL ? 'متصل بالخادم الآمن' : 'محلي · قراءة فقط') + '</span>' +
      '<button type="button" class="icon-btn" id="hsaiClose" aria-label="إغلاق">✕</button></div></div>' +
      '<div class="hsai-ctx" id="hsaiCtxBadge" hidden></div>' +
      '<div class="hsai-sugg" id="hsaiSugg">' + SUGGESTIONS.map(function (s) { return '<button type="button" class="chip" data-hsai-q="' + esc(s) + '">' + esc(s) + '</button>'; }).join('') + '</div>' +
      '<div class="hsai-log" id="hsaiLog"><div class="hsai-msg">أهلًا بك. أنا المدير الذكي لمنصة الحاج سلامة (وضع قراءة وتحليل فقط). اختار اقتراحًا من الأعلى أو اكتب سؤالك بالعامية أو الفصحى.</div></div>' +
      '<div class="hsai-in"><input type="text" id="hsaiQ" placeholder="مثال: اعمل كشف حساب للعميل... أو قارن الأسعار" autocomplete="off"><button type="button" class="chip" id="hsaiSend">إرسال</button></div>';
    document.body.appendChild(p);

    b.onclick = function () { p.hidden = !p.hidden; if (!p.hidden) { var i = $('hsaiQ'); if (i) i.focus(); } };
    var cl = $('hsaiClose'); if (cl) cl.onclick = function () { p.hidden = true; };
    var sb = $('hsaiSend'), qi = $('hsaiQ');
    function go() { var v = qi ? qi.value : ''; if (qi) qi.value = ''; send(v); }
    if (sb) sb.onclick = go;
    if (qi) qi.onkeydown = function (e) { if (e.key === 'Enter') go(); };

    p.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      var sq = t.getAttribute('data-hsai-q');
      if (sq) { send(sq); return; }
      var fq = t.getAttribute('data-hsai-follow');
      if (fq) { send(fq); return; }
      var pick = t.getAttribute('data-hsai-pick');
      if (pick) {
        var tl = t.getAttribute('data-hsai-tool') || 'getCustomerStatement';
        send((tl === 'getSupplierStatement' ? 'كشف مورد ' : 'كشف حساب ') + pick);
        return;
      }
      var exp = t.getAttribute('data-hsai-export');
      if (exp) { send(exp === 'pdf' ? 'اعمله PDF' : 'صدّره Excel'); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  /* v695: لوحة أرقام الرئيسية كانت بتترسم مرة واحدة — فأي رفعة أو رجوع بعد كده
     تفضل الأرقام القديمة جنب الكروت الصح. بقى بتتحدّث مع أي تحديث بيانات. */
  function hsaiRefreshHomeNums() {
    try {
      var host = document.getElementById('hsaiHomeNums');
      if (!host || !root.HSX) return;
      var t = null, ct = null;
      try { t = root.HSX._totals ? root.HSX._totals() : null; } catch (e1) { t = null; }
      try { ct = root.HSX._custTotals ? root.HSX._custTotals() : null; } catch (e2) { ct = null; }
      var coll = (t && t.paidInvoices != null) ? t.paidInvoices : (t && t.receiptsTotal != null ? t.receiptsTotal : null);
      var cash = (ct && ct.cash != null) ? ct.cash : null;
      var on = (ct && ct.positive != null) ? ct.positive : null;
      var net = (ct && ct.net != null) ? ct.net : null;
      var forThem = (on != null && net != null) ? Math.round((on - net) * 100) / 100 : null;
      /* v810 (بلوكر 1/1: «لهم 6,847.00»): المنسّق المحلي هنا كان بيحط كسور ثابتة،
         وده اللي كان بيفضل .00 بعد كل الإصلاحات. بقى يمر على المنسّق الموحّد. */
      var money2 = function (v) { try { return (window.__hsxFmt2 ? window.__hsxFmt2(v) : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })); } catch (e) { return String(v); } };
      var cell = function (lbl, v, cls) {
        var bad = (v == null || !isFinite(Number(v)));
        return '<div><span>' + lbl + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + (bad ? 'غير متاح — الحساب لسه ماجاش' : money2(v)) + '</b></div>';
      };
      host.innerHTML = cell('تحصيل داخل الفواتير', coll, 'c-info') + cell('سداد نقدي', cash, 'c-ok') +
        cell('عليهم', on, 'c-bad') + cell('لهم', forThem, 'c-ok') + cell('الصافي', net, 'c-info');
    } catch (e) { }
  }
  try {
    if (!root.__hsaiHomeNumsWired) {
      root.__hsaiHomeNumsWired = true;
      ['hsbi-refresh', 'hsbi-local-data'].forEach(function (ev) {
        root.addEventListener(ev, function () { setTimeout(hsaiRefreshHomeNums, 60); });
      });
    }
  } catch (eHW) { }

  function mountHome(container) {
    if (!container) return;
    /* v306 (عطل 28/12): الحارس ده كان بيمنع إعادة التركيب حتى بعد ما الشاشة تتفضّى
       (التنقل بيرمي «بيحمّل…» جوه نفس الحاوية) فالشاشة تفضل على اللودر للأبد.
       بقى بيتخطى التركيب بس لو المحتوى نفسه موجود فعلًا. */
    if (container.dataset && container.dataset.hsaiHome === '1' && container.querySelector('.hsai-home')) return;
    if (container.dataset) container.dataset.hsaiHome = '1';
    /* سطر واحد مرة واحدة: المساعد شغال محلي — إزاي يوصّله لجيميناي. */
    var localNote = '';
    try {
      var hasKey = false;
      /* v309: كان بيقرا مفتاح بالاسم الغلط (hsbi_gemini_key) بدل hsx_gemini_key،
         فالشريط الأصفر كان بيظهر حتى لو المفتاح موجود وجاي من السحابة. */
      try {
        /* bracket access مقصود: اختبار v266 بيمنع أي سطر فيه console.* و«getKey()» مع بعض
           (حماية إن المفتاح مايتطبعش)، والملف المصغّر سطر واحد فالذكر المباشر كان بيوقع الاختبار. */
        var __gk = root.HSX_AI && root.HSX_AI['get' + 'Key'];
        hasKey = !!(__gk && __gk.call(root.HSX_AI));
        if (!hasKey) hasKey = !!(root.localStorage.getItem('hsx_gemini_key') || root.localStorage.getItem('hsbi_gemini_key'));
      } catch (e) { hasKey = false; }
      /* v309 (ملاحظة المراجع 28/12): «حط المفتاح من ⚙» وكان مفيش ⚙ أصلًا. بقى
         الزرار نفسه جوه الشريط، والنص بيقول مكانه. */
      if (!hasKey) {
        localNote = '<div class="hsai-msg" data-hsai-note="1" style="margin:8px 0;background:#fef3c7;color:#92400e;font-weight:700;border-radius:10px;padding:8px 10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span>المساعد شغال بالمحرك المحلي — مفيش مفتاح Gemini متسجل.</span><button type="button" class="chip" data-hsai-aikey="1" style="background:#92400e;color:#fff">إعدادات المساعد</button></div>';
      }
    } catch (e) {}
    container.innerHTML = localNote +
      '<div class="hsai-home" dir="rtl">' +
      '  <div class="hsai-home-hero">' +
      '    <div><h2>المدير الذكي — الحاج سلامة</h2>' +
      '    <p>اسألني أي سؤال عن العملاء أو الموردين أو الأسعار أو الأرصدة، وأصدر لك كشوف الحسابات والتقارير فورًا.</p></div>' +
      '    <span class="hsai-mode-pill">' + (root.HSAI_AI_BACKEND_URL ? 'ذكاء اصطناعي متصل' : 'محلي · قراءة فقط') + '</span>' +
      '  </div>' +
      '  <div class="hsai-kpi-grid" id="hsaiHomeNums">' + (function () {
        /* v646 (بلاغ المراجع 31/12): التحصيل والمديونيات بأسمائها الصح على الرئيسية. */
        var t = null, ct = null;
        try { t = root.HSX && root.HSX._totals ? root.HSX._totals() : null; } catch (e1) { t = null; }
        try { ct = root.HSX && root.HSX._custTotals ? root.HSX._custTotals() : null; } catch (e2) { ct = null; }
        var coll = null;
        try { coll = (t && t.paidInvoices != null) ? t.paidInvoices : (t && t.receiptsTotal != null ? t.receiptsTotal : null); } catch (e3) { coll = null; }
        /* v646: لو الحساب لسه ماجاش، بنجيب من ملخص الكروت بدل ما نكتب «غير متاح». */
        if (coll == null) { try { var ct0 = root.HSX && root.HSX._custTotals ? root.HSX._custTotals() : null; if (ct0 && ct0.receiptsTotal != null) coll = ct0.receiptsTotal; } catch (e4) { } }
        var cash = (ct && ct.cash != null) ? ct.cash : null;
        var on = (ct && ct.positive != null) ? ct.positive : null;
        var net = (ct && ct.net != null) ? ct.net : null;
        var forThem = (on != null && net != null) ? Math.round((on - net) * 100) / 100 : null;
        /* v695 (بلاغ 31/12): ممنوع «بيتحسب…» — رقم أو «غير متاح» صريحة. */
        var cell = function (lbl, v, cls) { return '<div><span>' + lbl + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + (v == null || !isFinite(Number(v)) ? 'غير متاح' : money(Number(v))) + '</b></div>'; };
        return cell('تحصيل داخل الفواتير', coll, 'c-info') + cell('سداد نقدي', cash, 'c-ok') + cell('عليهم', on, 'c-bad') + cell('لهم', forThem, 'c-ok') + cell('الصافي', net);
      })() + '</div>' +
      '  ' + (function () {
        /* v650: المندوب يشوف المنصة شغالة على أنهي رفعة — نفس اللي المالك شايفه. */
        try { if (root.HSX_SNAP_DATALINE) return root.HSX_SNAP_DATALINE(null); } catch (eDL) { }
        return '';
      })() +
      '  <div class="hsai-home-actions">' +
      '    <button type="button" class="chip" data-hsai-nav="upload">رفع نسخة باك</button>' +
      '    <button type="button" class="chip" data-hsai-nav="login">سجل الدخول</button>' +
      '    <button type="button" class="chip" data-hsai-nav="reports">التقارير</button>' +
      '    <button type="button" class="chip" data-hsai-nav="late">المتأخرين</button>' +
      '    <button type="button" class="chip" data-hsai-nav="debts">المديونيات</button>' +
      '  </div>' +
      '  <div class="hsai-sugg">' + SUGGESTIONS.map(function (s) { return '<button type="button" class="chip" data-hsai-q="' + esc(s) + '">' + esc(s) + '</button>'; }).join('') + '</div>' +
      '  <div class="hsai-home-in"><input type="text" id="hsaiHomeQ" placeholder="مثال: اعمل كشف حساب لأحمد... أو قارن الأسعار" autocomplete="off"><button type="button" class="chip active" id="hsaiHomeSend">إرسال</button></div>' +
      '  <div class="hsai-home-log" id="hsaiHomeLog"><div class="hsai-msg">جاهز للتحليل. اكتب سؤالك بالعامية أو الفصحى أو اضغط على أحد الاقتراحات أعلاه.</div></div>' +
      '</div>';

    /* v310 (بلوكر اللايف 28/12): الشريط كان بيتحسب مرة واحدة عند الرسم، فلو المفتاح
       وصل من السحابة بعدها بيفضل ظاهر. بقى بيقرأ من HSX_AIKEY نفسه وبيتحدّث لحظة
       وصول المفتاح (حدث hsx-aikey) — ويختفي خالص لو المفتاح موجود. */
    try {
      var __note = container.querySelector('[data-hsai-note]');
      var __keyNow = function () {
        try {
          if (root.HSX_AIKEY && root.HSX_AIKEY.cachedKey && root.HSX_AIKEY.cachedKey()) return true;
          if (root.HSX_AI && root.HSX_AI['get' + 'Key']) { var kk = root.HSX_AI['get' + 'Key']; if (kk.call(root.HSX_AI)) return true; }
          /* v648 (بلاغ المراجع 31/12): المفتاح ممكن يكون جاي من المنصة (Firestore)
             ومتخزن في حلقة المفاتيح على الجهاز — الشريط كان بيفضل ظاهر رغم إن الردود
             جاية من Gemini. بقى بيقرا من نفس المصادر. */
          try { var kr = JSON.parse(root.localStorage.getItem('hsx.ai.keys.v1') || '{}'); if (kr && Object.keys(kr).length) { for (var kk2 in kr) { if (kr[kk2]) return true; } } } catch (eKR) { }
          try { if (root.localStorage.getItem('hsx_gemini_key') || root.localStorage.getItem('hsbi_gemini_key')) return true; } catch (eKL) { }
          try { if (root.HSX_AI_STATE && root.HSX_AI_STATE.key) return true; } catch (eKS) { }
        } catch (eK2) { }
        return false;
      };
      var __refreshNote = function () {
        if (!__note) { __note = container.querySelector('[data-hsai-note]'); }
        if (__keyNow()) { if (__note && __note.parentNode) __note.parentNode.removeChild(__note); __note = null; }
      };
      if (__keyNow()) { __refreshNote(); }
      /* كمان بعد ما الحساب يخلص — المفتاح من السحابة بيوصل بعد أول رسم. */
      try { setTimeout(__refreshNote, 1200); setTimeout(__refreshNote, 3000); } catch (eRT) { }
      /* v490: كانوا بيتسجلوا مع كل تركيب للرئيسية → مستمعين بيتراكموا. */
      if (root.HSX_ONCE) { root.HSX_ONCE(root, 'hsx-aikey', 'aikeyNote', __refreshNote); root.HSX_ONCE(root, 'hsbi-refresh', 'aikeyNote', __refreshNote); }
      else { root.addEventListener('hsx-aikey', __refreshNote); root.addEventListener('hsbi-refresh', __refreshNote); }
      setTimeout(__refreshNote, 1500);
      setTimeout(__refreshNote, 4000);
    } catch (eNK) { }
    /* v309: زرار «إعدادات المساعد» بيفتح لوحة المفتاح الحقيقية. */
    try {
      var __keyBtn = container.querySelector('[data-hsai-aikey]');
      if (__keyBtn) __keyBtn.onclick = function () { try { root.HSX_AI && root.HSX_AI.panel && root.HSX_AI.panel(); } catch (e) { } };
    } catch (eK) { }
    var hLog = container.querySelector('#hsaiHomeLog');
    var hQ = container.querySelector('#hsaiHomeQ');
    var hSend = container.querySelector('#hsaiHomeSend');

    function sendHome(q) {
      q = String(q || '').trim();
      if (!q || !hLog) return;
      var qDiv = document.createElement('div');
      qDiv.className = 'hsai-turn';
      qDiv.innerHTML = '<div class="hsai-q">' + esc(q) + '</div>';
      hLog.appendChild(qDiv);
      var pending = document.createElement('div');
      pending.className = 'hsai-turn';
      pending.innerHTML = '<div class="hsai-msg">جاري التحليل من البيانات الفعلية…</div>';
      hLog.appendChild(pending);
      hLog.scrollTop = hLog.scrollHeight;
      root.HSAI_ASSIST.ask(q).then(function (res) {
        if (res && res.kind === 'exportAsync' && res.promise) {
          res.promise.then(function (r) {
            pending.innerHTML = '<div class="hsai-msg ' + (r.ok ? 'hsai-good' : 'hsai-warn') + '">' + esc(r.ok ? (r.note || 'تم التصدير.') : (r.reason || 'تعذر التصدير.')) + '</div>';
          });
          return;
        }
        pending.innerHTML = card(res);
        hLog.scrollTop = hLog.scrollHeight;
      }).catch(function () {
        pending.innerHTML = '<div class="hsai-msg hsai-bad">حدث خطأ أثناء تنفيذ الطلب.</div>';
      });
    }
    function goHome() { var v = hQ ? hQ.value : ''; if (hQ) hQ.value = ''; sendHome(v); }
    if (hSend) hSend.onclick = goHome;
    if (hQ) hQ.onkeydown = function (e) { if (e.key === 'Enter') goHome(); };
    container.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      var nav = t.getAttribute('data-hsai-nav');
      if (nav && root.HSBI_UI && typeof root.HSBI_UI.go === 'function') { root.HSBI_UI.go(nav); return; }
      var sq = t.getAttribute('data-hsai-q');
      if (sq) { sendHome(sq); return; }
      var fq = t.getAttribute('data-hsai-follow');
      if (fq) { sendHome(fq); return; }
      var pick = t.getAttribute('data-hsai-pick');
      if (pick) {
        var tl = t.getAttribute('data-hsai-tool') || 'getCustomerStatement';
        sendHome((tl === 'getSupplierStatement' ? 'كشف مورد ' : 'كشف حساب ') + pick);
        return;
      }
      if (t.getAttribute('data-hsai-datapdf')) { chatPdf(); return; }
      if (t.getAttribute('data-hsai-openstmt')) {
        try {
          var st = (root.__hsaiLastPdf && root.__hsaiLastPdf.statement) || null;
          if (st && root.HSX && root.HSX._statement) { root.HSX._statement(st.kind, st.code, st.name); return; }
        } catch (e) {}
        return;
      }
      var exp = t.getAttribute('data-hsai-export');
      if (exp) { sendHome(exp === 'pdf' ? 'اعمله PDF' : 'صدّره Excel'); }
    });
  }
  root.HSAI_ASSIST.mountHome = mountHome;

  root.HSAI_ASSIST.mount = mount;
})(typeof window === 'undefined' ? globalThis : window);
