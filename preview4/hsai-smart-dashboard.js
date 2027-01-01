/* HAJ SALAMA AI — Home Command Center Dashboard
   Renders directly into #view-home so HAJ SALAMA AI is the central analytical
   axis of the platform — executive report, traceable KPIs, alerts, decisions,
   printable reports, and context-aware smart chat (READ-ONLY). */
(function (root) {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function m(v) {
    if (v == null || !isFinite(Number(v))) return 'غير متاح';
    return (window.__hsxFmt2 ? window.__hsxFmt2(v) : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  }
  function c(v) {
    if (v == null || !isFinite(Number(v))) return 'غير متاح';
    return Number(v).toLocaleString('en-US');
  }

  var activeAlertFilter = 'all';

  function traceCard(kpi, idx) {
    return '<button type="button" class="ai-kpi tone-' + esc(kpi.tone || 'blue') + '" data-trace="' + idx + '">' +
      '<span class="ai-kpi-label">' + esc(kpi.label) + '</span>' +
      '<strong class="ai-kpi-val num">' + esc(kpi.display) + '</strong>' +
      '<span class="ai-kpi-foot">' + esc(kpi.foot || 'اضغط لعرض المصدر') + '</span>' +
      (kpi.note ? '<span class="ai-kpi-note">' + esc(kpi.note) + '</span>' : '') +
    '</button>';
  }

  function renderTrace(kpi, meta) {
    var html =
      '<div class="ledger-box">' +
        '<div class="ledger-row"><span>القيمة</span><b class="num">' + esc(kpi.display) + '</b></div>' +
        '<div class="ledger-row"><span>المصدر</span><b>' + esc(kpi.source) + '</b></div>' +
        '<div class="ledger-row"><span>الفترة</span><b>' + esc(kpi.period) + '</b></div>' +
        '<div class="ledger-row"><span>طريقة الحساب</span><b>' + esc(kpi.formula) + '</b></div>' +
        '<div class="ledger-row"><span>عدد السجلات</span><b class="num">' + esc(kpi.count) + '</b></div>' +
        '<div class="ledger-row"><span>ملف النسخة</span><b>' + esc(meta.source) + '</b></div>' +
      '</div>' +
      (kpi.note ? '<div class="note note-warn">' + esc(kpi.note) + '</div>' : '');
    if (root.HSBI_UI && typeof root.HSBI_UI.openDrawer === 'function') {
      root.HSBI_UI.openDrawer(kpi.label, 'تفاصيل التتبع والمصدر', html);
    }
  }

  function renderReport(report) {
    if (!report) return;
    var body = !report.ok
      ? '<div class="note note-warn">' + esc(report.note) + '</div>'
      : ('<div class="note note-info">' + esc(report.note) + '</div>' +
         '<div class="ledger-box">' +
         report.rows.map(function (r) { return '<div class="ledger-row"><span>' + esc(r[0]) + '</span><b class="num">' + esc(r[1]) + '</b></div>'; }).join('') +
         '</div>' +
         '<button type="button" class="ai-btn" onclick="window.print()">طباعة / حفظ PDF</button>');
    if (root.HSBI_UI && typeof root.HSBI_UI.openDrawer === 'function') {
      root.HSBI_UI.openDrawer(report.title, 'تقرير صادر عن HAJ SALAMA AI', body);
    }
  }

  /* v204: الرئيسية مش بتتحسب تاني عند كل تنقل — بنخزن آخر HTML مع بصمة البيانات،
     ولو البيانات ما اتغيرتش بنعرضه زي ما هو (التنقل يبقى فوري). */
  var __dashHtmlKey = '';
  function dashFingerprint() {
    try {
      var d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {};
      var ch = (root.HSAI_CHAT && root.HSAI_CHAT.history) ? (root.HSAI_CHAT.history() || []).length : 0;
      var role = '';
      try { role = (root.HSAI_PERMISSIONS && root.HSAI_PERMISSIONS.current) ? root.HSAI_PERMISSIONS.current() : ''; } catch (e) {}
      return [(d.invoices || []).length, (d.customers || []).length, (d.items || []).length, (d.meta && d.meta.day) || '', ch, role || ''].join('/');
    } catch (e) { return 'x'; }
  }
  function render(targetEl) {
    if (!targetEl || !root.HSAI_ENGINE) return;
    var __k = dashFingerprint();
    if (__dashHtmlKey === __k && targetEl.getAttribute('data-hsx-dash') === __k && targetEl.innerHTML.length > 500) return;
    renderRaw(targetEl);
    try { __dashHtmlKey = __k; targetEl.setAttribute('data-hsx-dash', __k); } catch (e2) {}
  }
  function renderRaw(targetEl) {
    if (!targetEl || !root.HSAI_ENGINE) return;
    var st = root.HSAI_ENGINE.run(false);
    var P = root.HSAI_PERMISSIONS;
    var role = st.ctx.role;
    var a = st.analytics;
    var meta = st.ctx.meta;
    var periodLabel = (meta.periodFrom && meta.periodTo) ? (meta.periodFrom + ' ← ' + meta.periodTo) : (meta.periodTo ? ('حتى ' + meta.periodTo) : 'كل الملف');

    var kpis = [
      { label: 'إجمالي المبيعات قبل المرتجعات', display: m(st.ctx.hasData ? a.sales.salesTotal : null), tone: 'blue', foot: a.sales.saleCount + ' فاتورة بيع (بدون صفوف سداد نقدي)', source: 'الفواتير (sale)', period: periodLabel, formula: 'مجموع قيمة فواتير البيع قبل خصم المرتجعات', count: c(a.sales.saleCount) },
      { label: 'إجمالي التحصيلات', display: m(st.ctx.hasData ? a.sales.totalCollected : null), tone: 'green', foot: a.sales.collectionRatio != null ? ('نسبة التحصيل ' + a.sales.collectionRatio + '%') : 'سداد + إيصالات', source: 'الفواتير + التحصيلات المستقلة', period: periodLabel, formula: 'المدفوع داخل الفواتير (بما فيها صفوف «سداد نقدي») + التحصيلات المستقلة، على نفس cutoff المبيعات', count: c(st.ctx.payments.length), note: (function(){ try { var pc=(root.HSBI_GET_DATA && root.HSBI_GET_DATA().payments_after_cutoff)||null; if(pc&&pc.count>0) return 'مستبعد: ' + pc.count + ' دفعة بتاريخ بعد النسخة (' + m(pc.value) + ')'; } catch(e){} return ''; })() },
      { label: 'مديونيات العملاء', display: (!st.ctx.hasData || a.customers.totalClosing == null) ? 'غير متاح' : m(a.customers.totalClosing), tone: 'red', foot: a.customers.debtorsCount + ' عليه · ' + a.customers.creditCount + ' ليه عندنا', source: 'دفتر العملاء (HSAI_ACCOUNTING)', period: periodLabel, formula: 'مجموع الأرصدة الموجبة (مجموع اللي عليه − اللي ليه عندنا لكل عميل)', count: c(a.customers.total), note: a.customers.partial ? (a.customers.unknownCount + ' عميل رصيده غير متاح' + (a.customers.completeCount ? ' — الرقم جزئي' : ' — الرقم غير متاح')) : '' },
      /* كارت مستقل: «صافي بعد الدائنين» كان مدفون في سطر صغير بيتقص بـ ellipsis
         فمكانش بيظهر. بقى قيمته في وش الكارت. */
      { label: 'صافي مديونية العملاء', display: (!st.ctx.hasData || a.customers.totalNet == null) ? 'غير متاح' : m(a.customers.totalNet), tone: 'purple', foot: 'اللي عليه − اللي ليه عندنا لكل العملاء', source: 'دفتر العملاء (HSAI_ACCOUNTING)', period: periodLabel, formula: 'مجموع (اللي عليه − اللي ليه عندنا) لكل العملاء = الأرصدة الموجبة + الأرصدة السالبة', count: c(a.customers.completeCount), note: a.customers.partial ? (a.customers.unknownCount + ' عميل رصيده غير متاح — الرقم على المكتمل فقط') : '' },
      /* صافي الموردين = مجموع أرصدة الجدول (موجب + سالب). الموجب لوحده كان
         بيتعرض كأنه «علينا» وهو رقم أكبر من الصافي الحقيقي. */
      { label: 'مستحق للموردين (الصافي)', display: m(st.ctx.hasData ? (a.suppliers.totalNet != null ? a.suppliers.totalNet : a.suppliers.totalDue) : null), tone: 'amber', foot: a.suppliers.rows.length + ' مورد', source: 'جدول الموردين (HSBI_SUPPLIERS)', period: periodLabel, formula: 'Σ أرصدة الموردين كما هي في الجدول', count: c(a.suppliers.rows.length), note: [(a.suppliers.totalForUs > 0 ? ('منهم ' + m(a.suppliers.totalForUs) + ' لصالحنا عند موردين') : ''), (a.suppliers.unknown > 0 ? ('جزئي · ' + a.suppliers.unknown + ' مورد رصيده غير متاح') : '')].filter(Boolean).join(' · ') },
      { label: 'الصافي العام', display: (!st.ctx.hasData || a.customers.totalNet == null) ? 'غير متاح' : m((function () { var s = (a.suppliers.totalNet != null ? a.suppliers.totalNet : a.suppliers.totalDue) || 0; return Math.round((Number(a.customers.totalNet || 0) - s) * 100) / 100; })()), tone: 'purple', foot: 'مديونية العملاء − مستحق الموردين', source: 'دفتر العملاء + جدول الموردين', period: periodLabel, formula: m(a.customers.totalNet) + ' − ' + m(a.suppliers.totalNet != null ? a.suppliers.totalNet : a.suppliers.totalDue) + ' = الصافي العام', count: c(a.suppliers.rows.length) },
      { label: 'العملاء المتوقفون', display: c(st.ctx.hasData ? a.customers.stoppedCount : null), tone: 'purple', foot: 'أكثر من 45 يومًا', source: 'تواريخ فواتير العملاء', period: 'حتى ' + (a.sales.refDate || '—'), formula: 'عملاء غير نقديين بدون فاتورة منذ > 45 يومًا', count: c(a.customers.total) },
      { label: 'أصناف ناقصة / سالبة', display: a.inventory.available ? c(a.inventory.missing.length + a.inventory.negative.length) : 'غير متاح في هذه النسخة', tone: 'teal', foot: a.inventory.available ? ('سالب: ' + a.inventory.negative.length) : 'غير متاح', source: 'حركة المخزون (HSBI_WAREHOUSE)', period: a.inventory.ref || periodLabel, formula: 'الأصناف عند الصفر/الحد الأدنى + الرصيد السالب', count: c(a.inventory.totalItems), note: a.inventory.valueNote }
    ];
    var __dashHasData = !!st.ctx.hasData;
    var __dashUnavailableReason = 'السبب: نسخة .bak المقروءة غير محمّلة على هذا الجهاز.';
    if (!__dashHasData) kpis.forEach(function (k) {
      k.display = 'غير متاح';
      k.count = 'غير متاح';
      k.foot = __dashUnavailableReason;
      k.note = __dashUnavailableReason;
    });
    /* v189: الأرقام المعتمدة هي أرقام المحرك (bakLedger) — مفيش حساب موازي على الرئيسية. */
    try {
      var __LT = (root.HSX && root.HSX._totals) ? root.HSX._totals() : null;
      var __CT = (root.HSX && root.HSX._custTotals) ? root.HSX._custTotals() : null;
      var __fileSales = null;
      try {
        var __rows = root.HSX && root.HSX._srcGet && root.HSX._srcGet().rows.sales;
        if (Array.isArray(__rows) && __rows.length) {
          var __sum = 0, __known = true;
          __rows.forEach(function (r) { var n = Number(r && r.total); if (!isFinite(n)) __known = false; else __sum += n; });
          if (__known) __fileSales = { total: Math.round(__sum * 100) / 100, count: __rows.length };
        }
      } catch (eFileSales) {}
      var __supNet = (a.suppliers && (a.suppliers.totalNet != null ? a.suppliers.totalNet : a.suppliers.totalDue)) || 0;
      kpis.forEach(function (k) {
        if (k.label === 'إجمالي المبيعات قبل المرتجعات' && __fileSales) {
          k.display = m(__fileSales.total); k.count = c(__fileSales.count);
          k.foot = Number(__fileSales.count).toLocaleString('en-US') + ' فاتورة بيع · من ملف المبيعات';
          k.source = 'ملف المبيعات';
        } else if (__LT && k.label === 'إجمالي المبيعات قبل المرتجعات' && __LT.sales != null) {
          k.display = m(__LT.sales); k.count = c(__LT.salesN);
          k.foot = Number(__LT.salesN).toLocaleString('en-US') + ' فاتورة بيع (بدون صفوف سداد نقدي)';
        }
        if (__LT && k.label === 'إجمالي التحصيلات' && __LT.payments != null) {
          k.display = m(__LT.payments); k.count = c(__LT.paymentsN); k.note = '';
          k.foot = __LT.sales ? ('نسبة التحصيل ' + (Math.round(__LT.payments / __LT.sales * 10000) / 100) + '%') : k.foot;
        }
        if (__CT && k.label === 'مديونيات العملاء') {
          k.display = m(__CT.positive); k.count = c(__CT.count); k.note = '';
          k.foot = __CT.debtors + ' عليه · ' + __CT.negCount + ' ليه عندنا';
        }
        if (__CT && k.label === 'صافي مديونية العملاء') {
          k.display = m(__CT.net); k.count = c(__CT.count); k.note = '';
          k.foot = '\u2066' + m(__CT.positive) + ' − ' + m(Math.abs(Number(__CT.negative || 0))) + ' = ' + m(__CT.net) + '\u2069';
          k.formula = 'إجمالي الأرصدة الموجبة − مجموع الأرصدة السالبة = الصافي';
        }
        if (__CT && k.label === 'الصافي العام') {
          k.display = m(Math.round((Number(__CT.net || 0) - __supNet) * 100) / 100);
          k.formula = m(__CT.net) + ' − ' + m(__supNet) + ' = الصافي العام';
        }
      });
    } catch (eLed) {}
    var __grossForNet = (typeof __fileSales !== 'undefined' && __fileSales) ? __fileSales.total : ((__LT && __LT.sales != null) ? __LT.sales : a.sales.salesTotal);
    var __returnsForNet = (__LT && __LT.returns != null) ? __LT.returns : a.sales.returnsTotal;
    var __netKnown = __dashHasData && __grossForNet != null && __returnsForNet != null && isFinite(Number(__grossForNet)) && isFinite(Number(__returnsForNet));
    var __netValue = __netKnown ? Math.round((Number(__grossForNet) - Number(__returnsForNet)) * 100) / 100 : null;
    kpis.splice(1, 0, {
      label: 'صافي بعد المرتجعات', display: __netKnown ? m(__netValue) : 'غير متاح', tone: 'teal',
      foot: __netKnown ? (m(__grossForNet) + ' − ' + m(__returnsForNet) + ' = ' + m(__netValue)) : 'غير متاح — إجمالي المبيعات أو المرتجعات غير متاح',
      source: 'فواتير البيع والمرتجعات', period: periodLabel, formula: 'إجمالي المبيعات قبل المرتجعات − مرتجعات البيع بعد الخصم',
      count: __netKnown ? c((__LT && __LT.salesN != null) ? __LT.salesN : a.sales.saleCount) : 'غير متاح',
      note: __netKnown ? 'المبيعات ناقص المرتجعات مرة واحدة.' : 'السبب: لا يوجد مصدر كامل للمبيعات والمرتجعات.'
    });
    if (!__dashHasData) kpis.forEach(function (k) {
      k.display = 'غير متاح';
      k.count = 'غير متاح';
      k.foot = __dashUnavailableReason;
      k.note = __dashUnavailableReason;
    });
    if (false) { /* المستخدم طلب مفيش ربح خالص — الكارت متشال */
      kpis.push({
        label: 'مجمل الربح',
        /* نفس نداء الشاشة بالحرف (HSBI_NET_PROFIT.calc) — مش من كاش المحرك،
           عشان الرقمين ما يختلفوش لو الكاش اتحسب على داتا لسه بتتحمّل. */
        display: (function () {
          try { var r = root.HSBI_NET_PROFIT && root.HSBI_NET_PROFIT.calc ? root.HSBI_NET_PROFIT.calc() : null; if (r && r.gross != null) return m(r.gross); } catch (e) {}
          return m(a.profit && a.profit.allowed ? a.profit.grossProfit : null);
        })(),
        tone: a.profit && a.profit.incompleteCost ? 'amber' : 'green',
        foot: (function () {
          try { var r = root.HSBI_NET_PROFIT && root.HSBI_NET_PROFIT.calc ? root.HSBI_NET_PROFIT.calc() : null; if (r) return r.tier === 'low' ? 'غير مكتمل' : (r.tier === 'est' ? 'تقديري — كتالوج الأصناف' : 'بتكلفة كتالوج الأصناف'); } catch (e) {}
          return (a.profit && a.profit.costTier === 'low') ? 'غير مكتمل' : ((a.profit && a.profit.costTier === 'est') ? 'تقديري — كتالوج الأصناف' : 'بتكلفة كتالوج الأصناف');
        })(),
        source: 'سطور الفواتير والتكلفة (HSBI_NET_PROFIT)',
        period: periodLabel,
        formula: 'صافي المبيعات − تكلفة البضاعة المباعة المسجلة',
        count: c(a.profit ? a.profit.lines : 0),
        note: (function () {
          /* تغطية التكلفة — مش تغطية سطور المخزون. رقمين مختلفين تمامًا. */
          var bits = [];
          var r = null;
          try { r = root.HSBI_NET_PROFIT && root.HSBI_NET_PROFIT.calc ? root.HSBI_NET_PROFIT.calc() : null; } catch (e) {}
          var pct = r && r.cov ? r.cov.pct : (a.profit ? a.profit.costCoverage : null);
          var un = r && r.cov ? r.cov.unavailable : (a.profit ? a.profit.costUnavailable : null);
          if (pct != null) bits.push('تغطية التكلفة ' + pct + '% · ' + (un || 0) + ' سطر غير متاح');
          if ((r && r.tier === 'low') || (a.profit && a.profit.costTier === 'low')) bits.push('الربح مبالغ فيه لأن تكلفة سطور مش محسوبة');
          return bits.join(' · ');
        })()
      });
    }
    /* كارت «هامش ضعيف» اتشال — المنصة مابتحسبش هامش/ربح. */

    var alerts = __dashHasData ? st.anomalies.filter(function (x) { return activeAlertFilter === 'all' || x.severity === activeAlertFilter; }) : [];
    var urgentCnt = __dashHasData ? st.anomalies.filter(function (x) { return x.severity === 'high'; }).length : 'غير متاح';
    var medCnt = __dashHasData ? st.anomalies.filter(function (x) { return x.severity === 'medium'; }).length : 'غير متاح';
    var chatMsgs = root.HSAI_CHAT ? root.HSAI_CHAT.history() : [];
    var reportBtns = (root.HSAI_REPORTS && root.HSAI_REPORTS.CATALOG || []).slice(0, 6);

    targetEl.innerHTML =
      /* 1. هوية المدير الذكي */
      '<div class="ai-hero">' +
        '<div class="ai-hero-top">' +
          '<div class="ai-avatar" aria-hidden="true">AI</div>' +
          '<div class="ai-hero-txt">' +
            '<div class="ai-brand">HAJ SALAMA AI <span class="ai-ro">قراءة فقط</span></div>' +
            '<p>المدير الذكي والخبير المحاسبي والتجاري لشركة الحاج سلامة للمجمدات</p>' +
          '</div>' +
        '</div>' +
        '<div class="ai-hero-meta">' +
          '<span>المصدر: <b>' + esc(meta.source) + '</b></span>' +
          '<span>الوضع: <b>' + esc(st.provider.label) + '</b></span>' +
          '<span>الدور: <b>' + esc(P ? P.roleLabel(role) : role) + '</b></span>' +
        '</div>' +
      '</div>' +

      /* 2. مؤشرات الأداء القابلة للتتبع */
      '<div class="sec-head"><h2>التقرير التنفيذي ومؤشرات الأداء</h2><span class="tag tag-info">اضغط أي رقم لمصدره</span></div>' +
      '<div class="ai-kpi-grid">' + kpis.map(traceCard).join('') + '</div>' +

      /* 3. المحادثة الذكية */
      '<div class="ai-panel">' +
        '<div class="ai-panel-head"><strong>اسأل المدير الذكي</strong><span class="tag tag-ok">ذاكرة سياق نشطة</span></div>' +
        '<form class="ai-chat-form" id="hsaiChatForm">' +
          '<input type="text" id="hsaiChatInput" placeholder="مثال: ما حالة الشركة اليوم؟ أو من أكبر عملاء مديونية؟" autocomplete="off">' +
          '<button type="submit" class="ai-send">إرسال</button>' +
        '</form>' +
        '<div class="chips" style="margin-bottom:8px">' +
          '<button type="button" class="chip" data-q="ما حالة الشركة اليوم؟">حالة الشركة</button>' +
          '<button type="button" class="chip" data-q="من أكبر عشرة عملاء مديونية؟">أكبر المديونيات</button>' +
          '<button type="button" class="chip" data-q="حلل أول ثلاثة">حلل أول ثلاثة</button>' +
          '<button type="button" class="chip" data-q="ما العملاء الذين توقفوا عن الشراء؟">عملاء متوقفون</button>' +
          '<button type="button" class="chip" data-q="قارن هذا الشهر بالشهر السابق">مقارنة الشهور</button>' +
        '</div>' +
        '<div class="ai-chat-log" id="hsaiChatLog">' +
          (chatMsgs.length
            ? chatMsgs.slice(-6).map(function (msg) {
                return '<div class="ai-msg ai-msg-' + msg.role + '"><div>' + esc(msg.text).replace(/\n/g, '<br>') + '</div>' + (msg.source ? '<small>' + esc(msg.source) + '</small>' : '') + '</div>';
              }).join('')
            : '<div class="ai-msg ai-msg-assistant">أهلًا بك. أنا جاهز لتحليل بيانات الشركة الفعلية والإجابة بالأرقام والمصادر دون تنفيذ أي تعديلات.</div>') +
        '</div>' +
      '</div>' +

      /* 4. مركز التنبيهات المصنف */
      '<div class="sec-head"><h2>مركز التنبيهات (' + (__dashHasData ? st.anomalies.length : 'غير متاح') + ')</h2><span class="tag tag-bad">عاجل ' + urgentCnt + ' · مراجعة ' + medCnt + '</span></div>' +
      '<div class="chips">' +
        '<button type="button" class="chip' + (activeAlertFilter === 'all' ? ' active' : '') + '" data-af="all">الكل</button>' +
        '<button type="button" class="chip' + (activeAlertFilter === 'high' ? ' active' : '') + '" data-af="high">عاجل</button>' +
        '<button type="button" class="chip' + (activeAlertFilter === 'medium' ? ' active' : '') + '" data-af="medium">مراجعة</button>' +
        '<button type="button" class="chip' + (activeAlertFilter === 'low' ? ' active' : '') + '" data-af="low">معلوماتي</button>' +
      '</div>' +
      '<div class="list" style="margin-bottom:14px">' +
        (alerts.length ? alerts.map(function (al) {
          var cls = al.severity === 'high' ? 'tag-bad' : (al.severity === 'medium' ? 'tag-warn' : 'tag-mute');
          return '<div class="ai-alert-row">' +
            '<div class="item-title" style="justify-content:space-between"><span>' + esc(al.title) + '</span><span class="tag ' + cls + '">' + esc(al.severityLabel) + '</span></div>' +
            '<p class="ai-alert-desc">' + esc(al.description) + '</p>' +
            '<div class="ai-alert-meta"><span>النوع: ' + esc(al.factVsForecast) + '</span><span>الثقة: ' + esc(al.confidence) + '</span><span>الفترة: ' + esc(al.period) + '</span></div>' +
          '</div>';
        }).join('') : (__dashHasData ? '<div class="empty">لا توجد تنبيهات ضمن هذا التصنيف.</div>' : '<div class="note note-warn">غير متاح. ' + esc(__dashUnavailableReason) + '</div>')) +
      '</div>' +

      /* 5. القرارات والتوصيات المقترحة */
      '<div class="sec-head"><h2>القرارات والتوصيات المقترحة</h2><span class="tag tag-mute">بموافقة المالك فقط</span></div>' +
      '<div class="list" style="margin-bottom:14px">' +
        (st.decisions.length ? st.decisions.slice(0, 6).map(function (d) {
          return '<div class="ai-alert-row">' +
            '<div class="item-title">' + d.priority + '. ' + esc(d.title) + '</div>' +
            '<p class="ai-alert-desc"><b>السبب:</b> ' + esc(d.basedOn) + ' — ' + esc(d.evidence) + '</p>' +
            '<div class="ai-alert-meta"><span>الأثر المتوقع: ' + esc(d.expectedImpact) + '</span></div>' +
          '</div>';
        }).join('') : '<div class="empty">لا توجد توصيات حالية قبل تحميل النسخة النشطة.</div>') +
      '</div>' +

      /* 6. التقارير الذكية القابلة للطباعة */
      ((!P || P.can('reports', role))
        ? ('<div class="sec-head"><h2>التقارير الذكية</h2></div>' +
           '<div class="quick-grid">' +
           reportBtns.map(function (r) {
             return '<button type="button" class="quick-btn" data-rep="' + r.id + '"><strong>' + esc(r.label) + '</strong><span>عرض وطباعة</span></button>';
           }).join('') +
           '</div>')
        : '');

    /* ربط الأحداث */
    Array.prototype.forEach.call(targetEl.querySelectorAll('[data-trace]'), function (btn) {
      btn.onclick = function () { renderTrace(kpis[Number(btn.dataset.trace)], meta); };
    });
    Array.prototype.forEach.call(targetEl.querySelectorAll('[data-af]'), function (btn) {
      btn.onclick = function () { activeAlertFilter = btn.dataset.af; render(targetEl); };
    });
    Array.prototype.forEach.call(targetEl.querySelectorAll('[data-rep]'), function (btn) {
      btn.onclick = function () { renderReport(root.HSAI_REPORTS.generate(btn.dataset.rep, st)); };
    });
    var form = $('hsaiChatForm');
    if (form) form.onsubmit = function (ev) {
      ev.preventDefault();
      var inp = $('hsaiChatInput');
      var txt = inp ? inp.value.trim() : '';
      if (!txt) return;
      root.HSAI_CHAT.ask(txt, st);
      render(targetEl);
    };
    Array.prototype.forEach.call(targetEl.querySelectorAll('[data-q]'), function (btn) {
      btn.onclick = function () {
        root.HSAI_CHAT.ask(btn.dataset.q, st);
        render(targetEl);
      };
    });
  }

  /* v189: أي تغيير في البيانات (ملف/نسخة/مزامنة) يعيد رسم الرئيسية فورًا — ممنوع رقم قديم يفضل معروض. */
  try {
    root.addEventListener('hsbi-refresh', function () {
      try { var el = document.getElementById('view-home'); if (el && el.offsetParent !== null) render(el); } catch (e) {}
    });
  } catch (e) {}
  root.HSAI_DASHBOARD = Object.freeze({ render: render });
})(typeof window !== 'undefined' ? window : globalThis);
