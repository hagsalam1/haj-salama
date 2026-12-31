/* hsx-diag.js — شاشة التشخيص (v627) — خرجت من hsx7.js (المحرك) عشان حجمه ينزل.
   المحرك بيحمّلها عند أول فتح للشاشة (أو في الخلفية) وبيحقن فيها الدوال المشتركة.
   الشكل والنصوص زي ما هم بالحرف. */
(function (root) {
  var api = null;
  function ready() { return !!api; }
  function init(a) { api = a || null; }

  function renderDiag() {
    var v = api.ensureView('view-diag-x');
    var d = api.D() || {}, meta = d.meta || {};
    var tot = null;
    try { tot = (root.HSBI_ACCOUNTS && root.HSBI_ACCOUNTS.totals) ? root.HSBI_ACCOUNTS.totals(d) : null; } catch (e) {}
    var sups = api.supplierRows();
    var supCard = sups.filter(function (x) { return x.assumedFromCard; }).length;
    var supMoves = sups.filter(function (x) { return x.cardWithMoves; }).length;
    var supNoOpen = sups.filter(function (x) { return x.noOpening && !x.assumedFromCard; }).length;
    var ext = d.ext || {};
    /* v265: عدّاد سعر الشراء غير المتاح — المالك يعرف يكمّل إيه في حساباتي. */
    var __pu = api.priceUnavailableStats('buy');
    var __puReasons = Object.keys(__pu.byReason).map(function (k) { return k + ' (' + __pu.byReason[k] + ')'; }).join(' · ');
    /* v266: قائمة المستبعدين — عددها وأثرها على إجمالي المشتريات، وأزرار مسح/استيراد. */
    var __pe = (root.HSX_PURCH_EXCL && root.HSX_PURCH_EXCL.stats) ? root.HSX_PURCH_EXCL.stats() : null;
    var __peLine = __pe
      ? (__pe.count + ' بند (' + __pe.purchases + ' مشتريات · ' + __pe.payments + ' مدفوعات)' +
         ' · أثرها على إجمالي المشتريات: ' + api.money(__pe.hitValue) +
         (__pe.seed ? ' · القائمة المبدئية' : ' · قائمة محفوظة'))
      : 'مفيش قائمة مستبعدين.';
    /* v266 (قرار المدير 28/12): فروق جدول الأوبننج في الباك عن قاعدة المالك، وتكرارات
       ملف الدفعات — معلنة في التشخيص، مش مخفية ومش بتعدّل أي رقم. */
    var __openDiff = api.diagOpeningDiff(d);
    var __openLine = __openDiff.length
      ? (__openDiff.length + ' عميل فرق بين جدول الأوبننج في الباك وقاعدة المالك (' +
         __openDiff.slice(0, 5).map(function (x) { return 'كود ' + x.code + ': جدول ' + api.money(x.tbl) + ' · القاعدة ' + api.money(x.rule) + ' · فرق ' + api.money(x.diff); }).join(' · ') +
         '). المنصة بتستخدم قاعدة المالك.')
      : 'جدول الأوبننج مطابق لقاعدة المالك لكل العملاء.';
    var __payDup = api.diagPayDuplicates();
    var __payDupLine = __payDup.pairs
      ? (__payDup.pairs + ' صف متطابق في ملف الدفعات (نفس العميل والمبلغ والتاريخ) — ' + __payDup.rows + ' صف · راجعهم، متشالش من نفسنا.')
      : 'مفيش صفوف دفعات متطابقة.';
    /* v266: أزمنة الفتح على الجهاز ده — من أول بايت لحد كل مرحلة. */
    var __om = (root.__hsxOpen && root.__hsxOpen.marks) || {};
    var __omLine = Object.keys(__om).map(function (k) {
      var nm = { screen: 'أول رسم', localData: 'البيانات جاهزة من الجهاز', numbers: 'الأرقام' }[k] || k;
      /* v308 (ملاحظة المراجع 28/12): الرقم كان بيقيس «من أول تحميل الصفحة» مش «وقت
         الرسم» — فلو الشاشة اتفتحت بعد دقيقة كان يكتب 41ث ويوهم ببطء مش موجود.
         أي قياس فوق 15 ثانية معناه إن العلامة اتسجلت متأخر — بنكتب «—» مش رقم غلط. */
      var v = Number(__om[k]);
      if (!isFinite(v) || v > 15000) return nm + ': —';
      return nm + ': ' + (v / 1000).toFixed(2) + 'ث';
    }).join(' · ') || 'لسه ما اتقاسش';
    var rows = [
      ['زمن الفتح على الجهاز ده', __omLine],
      ['أصناف سعر شرائها غير متاح', __pu.unavailable + ' من ' + __pu.total + (__puReasons ? (' — ' + __puReasons) : '')],
      ['المستبعدون (مشتريات/مدفوعات)', __peLine],
      ['أرصدة أول المدة (جدول الباك × قاعدة المالك)', __openLine],
      ['تكرارات ملف الدفعات', __payDupLine],
      ['مزامنة الاستبعادات', (function () {
        try {
          if (!api.snapFb()) return 'مش متاحة (مفيش تسجيل دخول) — القائمة محفوظة على الجهاز';
          if (!api.exclCanRead()) return 'مش متاحة للحساب ده';
          return api.exclCanWrite() ? 'قراءة وكتابة (مالك/مدير)' : 'قراءة بس — التعديل للمالك أو المدير';
        } catch (e) { return api.NA; }
      })()],
      ['فروق آخر رفع', (function () {
        var L = api.srcDiffLog();
        if (!L.length) return api.NA;
        var e = L[L.length - 1];
        return (e.file || e.id) + ': صفوف ' + e.fileRows + ' مقابل ' + e.bakRows + ' · المبلغ ' + api.money(e.fileAmount) + ' مقابل ' + api.money(e.bakAmount) + ' · الفرق ' + api.money(e.diffAmount);
      })()],
      ['مصدر النسخة', meta.source || api.NA],
      ['الفترة', (meta.period_from && meta.period_to) ? (meta.period_from + ' ← ' + meta.period_to) : (meta.period_to || api.NA)],
      ['العملاء', (d.customers || []).length],
      /* v227 (قرار المالك): المستندات = فواتير + سدادات + مرتجعات بس. صفوف الأرصدة
         الافتتاحية والأرقام المكررة بتظهر في سطر منفصل، وإجمالي الصفوف رقم تالت.
         التلاتة بيتجمعوا: مستندات + مش مستندات = إجمالي صفوف البيانات. */
      ['المستندات', api.docCounts().total],
      ['تركيب المستندات', api.docCountsText()],
      ['مش مستندات (مش داخلة في العدد)', api.docNonText()],
      ['إجمالي صفوف البيانات', api.docCounts().rowsTotal],
      ['أصناف', (d.items || []).length],
      ['الموردين', sups.length],
      ['قراءة الجداول', (function () {
        var dt = ext && ext.diag_tables;
        if (!dt || !dt.length) return api.NA;
        return dt.map(function (t) {
          if (!t.present) return t.name + ': مش موجود';
          return t.name + ': ' + (t.cols || 0) + ' عمود · مرفوض ' + (t.bad || 0) + ' · متسامح ' + (t.lenient || 0);
        }).join(' — ');
      })()],
      ['قيمة المخزون (بدون السالب)', (function () {
        var v = (d.inventory && d.inventory.valuation) || null;
        if (!v) return 'مش محتسبة — النسخة دي مفيهاش جدول مخزون';
        var costTxt = (v.cost == null) ? 'مفيش تكلفة في النسخة' : api.money(v.cost);
        var saleTxt = (v.sale == null) ? 'مفيش سعر بيع' : api.money(v.sale);
        return 'تكلفة ' + costTxt + ' · بيع ' + saleTxt + ' · ' + (v.items || 0) + ' صنف · ' + (v.converted_lines || 0) + ' سطر محوّل · سالب ' + (v.negatives_count || 0) + (v.negatives && v.negatives.length ? (' (أول مثال: ' + v.negatives[0].name + ' ' + v.negatives[0].qty + ')') : '');
      })()],
      ['حركة الخزنة', (function () {
        var k = d.kazna || (ext && ext.kazna_amounts) || null;
        if (k && k.ok) {
          var t = k.rows != null ? (k.rows + ' حركة') : 'عدد غير معروف';
          t += k.wared != null ? (' · وارد ' + api.money(k.wared)) : '';
          t += k.sader != null ? (' · صادر ' + api.money(k.sader)) : '';
          t += ' · البيان ' + (k.pyan === 'read' ? 'مقروء' : 'غير مقروء');
          if (k.pyan_hunt && k.pyan_hunt.with_text) t += ' (نص مستنتج في ' + k.pyan_hunt.with_text + ' صف)';
          return t;
        }
        if (k && k.reason) return k.reason + ' — مش داخلة في الحسابات';
        return 'مش مقروءة في النسخة دي';
      })()],
      ['أول المدة', meta.filename || api.NA],
      ['تاريخ النسخة', meta.day || meta.period_to || api.NA],
      ['آخر فتح على الجهاز', (function () { var l = api.readState().lastLoad; return l && l.at ? String(l.at).slice(0, 16).replace('T', ' ') + ' — ' + (l.file || '') : api.NA; })()],
      ['إصدار الكود', api.verLine()],
      ['المرحلة', (root.HSX && root.HSX._stage) || 'مفيش قراءة حصلت'],
      ['الذاكرة المستخدمة', api.memLine()],
      ['ذاكرة الجهاز', api.devLine()],
      ['سقوف القراءة', api.capsLine()],
      ['حالة النشر للمناديب', (function () { var st = api.publishStatus(); if (!st) return 'لسه محصلش نشر'; return (st.ok ? 'ناجح' : 'فشل') + ' · ' + String(st.at || '').slice(0, 16).replace('T', ' ') + (st.ok ? (' · ' + st.parts + ' جزء · ' + Math.round((st.bytes || 0) / 1024) + 'KB') : (' · ' + (st.error || ''))); })()],
      ['عملاء عندهم ملاحظات', (function () { try { var cs = (api.D() && api.D().customers) || []; return cs.filter(function (c) { return !!c.notes; }).length + ' من ' + cs.length; } catch (e) { return api.NA; } })()]
    ];
    try {
      var ts2 = (meta && meta.tables_status) || null;
      if (ts2 && ts2.length) ts2.forEach(function (t) {
        rows.push(['جدول ' + t.table, (t.read || 0) + ' / ' + (t.file == null ? '؟' : t.file) + ' · ' + (t.status === 'read' ? 'مقروء' : t.status === 'partial' ? 'مقتطع' : t.status === 'unreadable' ? 'مش مقروء' : 'فاضي')]);
      });
    } catch (e) {}
    var cust = [
      ['عملاء رصيدهم معروف', tot ? tot.known : api.NA],
      ['عملاء رصيدهم غير متاح (حركة ناقصة)', tot ? tot.unknown : api.NA],
      /* v228: الخانتين دول مش حصريتين (نفس العميل ممكن يكون «افتتاحي مفترض صفر»
         وعنده حركة)، فبيتكتب جنبهم إنهم بيتقاطعوا. وفوقهم سطر بيقفل العدّ:
         معروف + غير متاح + بلا رصيد = كل العملاء. */
      ['عملاء بلا رصيد معروف (بيظهروا «—»)', (function () {
        try {
          var cs = (api.D() && api.D().customers) || [];
          var kn = Number(tot && tot.known) || 0, un = Number(tot && tot.unknown) || 0;
          return String(Math.max(0, cs.length - kn - un));
        } catch (eC0) { return api.NA; }
      })()],
      ['افتتاحي مفترض صفر (مفيش سجل ومفيش رصيد بطاقة) — بتتقاطع مع اللي فوق', tot ? tot.assumedZero : api.NA],
      ['افتتاحي مفترض من بطاقة العميل (مالوش أي حركة) — بتتقاطع مع اللي فوق', tot ? tot.assumedCard : api.NA],
      ['عندهم حركة ورصيد بطاقة ≠ 0 → اتحسبوا بالحركات — بتتقاطع مع اللي فوق', tot ? (tot.cardWithMoves || 0) : api.NA]
    ];
    var supRows = [
      ['موردين افتتاحي مفترض صفر', supNoOpen],
      ['موردين افتتاحي مفترض من بطاقتهم', supCard],
      ['موردين عندهم حركة ورصيد بطاقة ≠ 0 → اتحسبوا بالحركات', supMoves]
    ];
    function box(title, arr) {
      return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>' + api.esc(title) + '</h2></div>' +
        '<div class="ledger-box">' + arr.map(function (r) {
          return '<div class="ledger-row"><span>' + api.esc(r[0]) + '</span><b>' + (r[1] === null || r[1] === undefined ? api.NA : api.esc(r[1])) + '</b></div>';
        }).join('') + '</div></div>';
    }
    var log = api.readLog();
    var errRows = log.slice(0, 8).map(function (e) {
      return [e.t.slice(11, 19) + ' · ' + (e.kind === 'error' ? 'خطأ' : (e.ok === false ? 'خطوة فشلت' : 'خطوة')), (e.msg || '') + (e.ok === false && e.reason ? ' — ' + e.reason : '') + (e.src ? ' @' + e.src + ':' + (e.line || 0) : '')];
    });
    if (!errRows.length) errRows = [['آخر الأحداث', 'مفيش أخطاء مسجّلة']];
    v.innerHTML =
      '<div class="note note-warn" style="margin-bottom:10px">كل الأرقام محسوبة على الجهاز من النسخة النشطة. مفيش أي حاجة بتتبعت لأي مكان.</div>' +
      api.box('النسخة', rows) + api.box('أرصدة العملاء', cust) + api.box('الموردين', supRows) +
      /* v345: خانة «أكواد عملاء مستبعدة» — الافتراضي 112، وقابلة للتعديل والحذف. */
      (function () {
        var list = api.custExclList();
        return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>أكواد عملاء مستبعدة</h2></div>' +
          '<div class="hint" style="white-space:normal">العميل اللي كوده هنا بيتشال من كل الشاشات وكل الإجماليات. الافتراضي 112 (سجل مكرر فاضي). اكتب أكواد مفصولة بفاصلة، أو امسح الخانة لحذف الاستبعاد كله.</div>' +
          '<input id="hsxCustExclIn" type="text" inputmode="numeric" value="' + api.esc(list.join(', ')) + '" placeholder="112" style="width:100%;padding:11px 12px;border-radius:10px;border:1px solid var(--line,#24344d);background:transparent;color:inherit;font-size:15px;margin-top:8px">' +
          '<div class="chips" style="margin-top:8px"><button type="button" class="chip" id="hsxCustExclSave">حفظ</button><button type="button" class="chip" id="hsxCustExclClear">مسح القائمة</button></div>' +
          '<div class="hint" style="margin-top:6px">المستبعدين دلوقتي: <b>' + (list.length ? api.esc(list.join(' · ')) : 'مفيش') + '</b></div>' +
          '</div>';
      })() +
      (function () {
        /* v266: قائمة المستبعدين — عرض + استيراد + مسح + رجوع للمبدئية. */
        var pe = (root.HSX_PURCH_EXCL && root.HSX_PURCH_EXCL.stats) ? root.HSX_PURCH_EXCL.stats() : null;
        if (!pe) return '';
        var cfg = root.HSX_PURCH_EXCL.load();
        var list = (cfg.purchases || []).concat(cfg.payments || []);
        return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>قائمة المستبعدين (مشتريات ومدفوعات)</h2></div>' +
          '<div class="hint" style="white-space:normal">البنود دي بتتشال من أرصدة الموردين وإجمالي المشتريات وأي رقم بيتبنى على المشتريات. محفوظة مع إعدادات المنصة، فمش بتتمسح مع أي رفع.</div>' +
          '<div class="ledger-box" style="margin-top:8px">' +
            '<div class="ledger-row"><span>عدد البنود</span><b>' + pe.count + '</b></div>' +
            '<div class="ledger-row"><span>مشتريات · مدفوعات</span><b>' + pe.purchases + ' · ' + pe.payments + '</b></div>' +
            '<div class="ledger-row"><span>بان عليها أثر في النسخة الحالية</span><b>' + pe.hits + '</b></div>' +
            '<div class="ledger-row"><span>أثرها على إجمالي المشتريات</span><b>' + api.money(pe.hitValue) + '</b></div>' +
            '<div class="ledger-row"><span>أثرها على أرصدة الموردين</span><b>' + api.money(pe.balValue || 0) + (pe.balHits ? (' · ' + pe.balHits + ' حركة') : '') + '</b></div>' +
            (function () {
              var ig = null; try { ig = root.HSX_PURCH_EXCL.integrity(); } catch (e) { ig = null; }
              if (!ig) return '';
              var line = ig.deadCount ? ('<b style="color:var(--warn,#fbbf24)">' + ig.deadCount + ' بند بلا أثر</b> — المستند مش موجود في النسخة الحالية') : '<b>كل البنود بتلمس مستندات موجودة</b>';
              var det = ig.deadCount ? ('<div class="hint" style="margin-top:4px;white-space:normal">' + ig.dead.slice(0, 8).map(function (x) {
                return api.esc((x.number ? ('فاتورة ' + x.number) : 'حركة') + (x.code ? (' · كود ' + x.code) : '') + (x.date ? (' · ' + x.date) : '') + (x.amount != null ? (' · ' + api.money(x.amount)) : ''));
              }).join('<br>') + '</div>') : '';
              return '<div class="ledger-row"><span>فحص السلامة (' + ig.matched + ' من ' + ig.total + ')</span>' + line + '</div>' + det;
            })() +
            '<div class="ledger-row"><span>المصدر</span><b>' + api.esc(pe.seed ? 'القائمة المبدئية' : 'قائمة محفوظة') + (pe.at ? ' · ' + api.esc(String(pe.at).slice(0, 10)) : '') + '</b></div>' +
          '</div>' +
          (list.length ? ('<div class="item-sub" style="white-space:normal;margin-top:6px">' + list.slice(0, 20).map(function (x, __i) {
            var __kind = __i < (cfg.purchases || []).length ? 'purchases' : 'payments';
            var __idx = __kind === 'purchases' ? __i : (__i - (cfg.purchases || []).length);
            return '<div class="ledger-row" style="align-items:flex-start;gap:8px"><span>' +
              api.esc((x.number ? ('فاتورة ' + x.number) : 'حركة') + (x.code ? (' · كود ' + x.code) : '') + (x.date ? (' · ' + x.date) : '') + (x.amount != null ? (' · ' + api.money(x.amount)) : '')) +
              (x.reason ? ('<br><i style="font-style:normal;opacity:.75;font-size:11.5px">' + api.esc(x.reason) + '</i>') : '') +
              '</span><button type="button" class="chip" data-pe-rm="' + __kind + ':' + __idx + '" style="flex:0 0 auto">شيل</button></div>';
          }).join('') + (list.length > 20 ? ('<div class="hint">… و' + (list.length - 20) + ' بند</div>') : '') + '</div>') : '') +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
            '<label class="chip" style="cursor:pointer">استورد قائمة<input type="file" id="hsxPeImport" accept=".xlsx,.xls,.csv" style="display:none"></label>' +
            '<button type="button" class="chip" id="hsxPeClear">امسح القائمة</button>' +
            '<button type="button" class="chip" id="hsxPeSeed">رجّع القائمة المبدئية</button>' +
          '</div>' +
          '<div id="hsxPeMsg" class="hint" style="margin-top:8px;white-space:normal"></div></div>';
      })() +
      (function () {
        /* v266 (قرار المالك 27/12): كاشف مستندات ما قبل الفترة — عرض للمراجعة بس. */
        var pp = null;
        try { pp = api.prePeriodScan(); } catch (e) { pp = null; }
        if (!pp) return '';
        var line = pp.supCount + ' مورد و' + pp.custCount + ' عميل عندهم مستندات قبل ' + pp.from
          + ' — إجمالي الفرق ' + api.money(pp.supDiff) + ' على الموردين و' + api.money(pp.custDiff) + ' على العملاء';
        var rowsHtml = function (list, kind) {
          return list.slice(0, 15).map(function (x) {
            return '<div class="ledger-row"><span>' + api.esc(x.name || '—') + ' <i style="font-style:normal;opacity:.6">· ' + kind + ' ' + api.esc(x.code) + (x.first ? (' · من ' + api.esc(x.first)) : '') + '</i></span><b>' + api.money(x.diff) + ' · ' + x.docs + ' مستند</b></div>';
          }).join('');
        };
        return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>كاشف مستندات ما قبل الفترة (' + api.esc(pp.from) + ')</h2></div>'
          + '<div class="note" style="white-space:normal">' + api.esc(line) + (pp.earliest ? (' · أقدم مستند ' + api.esc(pp.earliest)) : '') + '. عرض للمراجعة بس — مفيش أي رقم في أي شاشة اتغيّر.</div>'
          + '<div class="hint" style="margin-top:6px">أعلى 15 مورد بالفرق</div><div class="ledger-box">' + rowsHtml(pp.suppliers, 'مورد') + '</div>'
          + '<div class="hint" style="margin-top:6px">أعلى 15 عميل بالفرق</div><div class="ledger-box">' + rowsHtml(pp.customers, 'عميل') + '</div>'
          + '</div>';
      })() +
      (function () {
        /* v266 (قرار المالك 27/12): تقرير أرصدة أول المدة — عرض للمراجعة بس. */
        var rep = null;
        try { rep = (root.HSBI_CUSTOMERS && root.HSBI_CUSTOMERS.openingReport) ? root.HSBI_CUSTOMERS.openingReport() : null; } catch (e) { rep = null; }
        if (!rep) return '';
        var creditLine = (rep && rep.creditCount) ? '<div class="hint" style="margin-top:4px">أرصدة ليهم — عملاء برّه ملف المديونات: <b>' + api.money(Math.abs(rep.creditTotal)) + '</b> (' + rep.creditCount + ' عملاء) — <b>بره الإجمالي</b></div>' : '';
        var line = creditLine + rep.count + ' عميل مطابق · إجمالي أرصدة أول المدة ' + api.money(rep.openingSum)
          + ' · ' + rep.flaggedCount + ' محتاج مراجعة (سالب أو أكبر من 50,000)'
          + ' · ' + rep.openingOnlyCount + ' عميل رصيده افتتاحي بس';
        var rowsHtml = function (list, kind) {
          return list.slice(0, 15).map(function (x) {
            return '<div class="ledger-row"><span>' + api.esc(x.name || '—') + ' <i style="font-style:normal;opacity:.6">· ' + kind + ' ' + api.esc(x.code) + '</i></span><b>' + api.money(x.opening) + '</b></div>';
          }).join('');
        };
        return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>أرصدة أول المدة (قبل ملف المبيعات)</h2></div>'
          + '<div class="note" style="white-space:normal">' + api.esc(line) + '. أول مدة = رصيد المديونات − (مبيعات الملف − دفعات الملف). عرض للمراجعة بس — مفيش أي رقم اتغيّر.</div>'
          + '<div class="hint" style="margin-top:6px">محتاج مراجعة (سالب أو أكبر من 50,000)</div><div class="ledger-box">' + (rowsHtml(rep.flagged, 'عميل') || '<div class="ledger-row"><span>مفيش</span><b>—</b></div>') + '</div>'
          + '<div class="hint" style="margin-top:6px">عميل رصيده افتتاحي بس (مالوش حركة في الملفين)</div><div class="ledger-box">' + (rowsHtml(rep.openingOnly, 'عميل') || '<div class="ledger-row"><span>مفيش</span><b>—</b></div>') + '</div>'
          + (function () {
            var nr = rep.needsReview || {};
            var mm = (nr.nameMismatch || []), zn = (nr.zeroNet || []), oo = (nr.openingOnly || []);
            if (!mm.length && !zn.length && !oo.length) return '';
            var block = function (title, list, fmt) {
              if (!list.length) return '';
              return '<div class="hint" style="margin-top:6px">' + api.esc(title) + ' (' + list.length + ')</div><div class="ledger-box">' + list.slice(0, 15).map(fmt).join('') + '</div>';
            };
            return '<div class="sec-head" style="margin-top:10px"><h2 style="font-size:13px">محتاج مراجعة المالك</h2></div>'
              + block('اسمه مش مطابق لاسم صف المديونات — على الباك', mm, function (x) {
                return '<div class="ledger-row"><span>' + api.esc(x.name || '—') + ' <i style="font-style:normal;opacity:.6">· كود ' + api.esc(x.code) + ' · صف الملف: ' + api.esc(x.fileRow) + '</i></span><b>' + api.money(x.bakBalance) + '</b></div>';
              })
              + block('مبيعاته = دفعاته بالظبط', zn, function (x) {
                return '<div class="ledger-row"><span>' + api.esc(x.name || '—') + ' <i style="font-style:normal;opacity:.6">· كود ' + api.esc(x.code) + '</i></span><b>' + api.money(x.sales) + '</b></div>';
              })
              + block('الباك بيسجله صفر والملفات بتقول ليه (برّه ملف المديونات)', (nr.credit || []), function (x) {
                return '<div class="ledger-row"><span>' + api.esc(x.name || '—') + ' <i style="font-style:normal;opacity:.6">· كود ' + api.esc(x.code) + '</i></span><b>' + api.money(x.balance) + '</b></div>';
              })
              + block('رصيده كله افتتاحي (مالوش حركة في الملفين)', oo, function (x) {
                return '<div class="ledger-row"><span>' + api.esc(x.name || '—') + ' <i style="font-style:normal;opacity:.6">· كود ' + api.esc(x.code) + '</i></span><b>' + api.money(x.opening) + '</b></div>';
              });
          })()
          + '</div>';
      })() +
      api.box('الجهاز والبيانات', [['الجهاز', api.deviceLabel()], ['آخر فتح على الجهاز', (api.readState().lastLoad && api.readState().lastLoad.at) ? String(api.readState().lastLoad.at).slice(0, 16).replace('T', ' ') : api.NA], ['حجم الملف', (api.readState().lastLoad && api.readState().lastLoad.size) ? Math.round(api.readState().lastLoad.size / 1048576) + ' ميجا' : api.NA], ['الكاش', api.cacheVersion()]]) +
      api.box('آخر الأحداث والأخطاء', errRows) +
      '<div class="card"><div class="sec-head"><h2>مشاركة التشخيص</h2></div>' +
      '<p class="hint">بينسخ كل التفاصيل فوق في نص واحد تقدر تبعته للمالك.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="chip" id="hsxDiagCopy">انسخ التشخيص</button>' +
      '<button type="button" class="chip" id="hsxDiagShare">إرسال</button></div>' +
      '<p class="hint" id="hsxDiagMsg" style="margin-top:8px"></p></div>';
    var cp = api.$('hsxDiagCopy'), sh = api.$('hsxDiagShare');
    function dmsg(t) { var el = api.$('hsxDiagMsg'); if (el) el.textContent = t; }
    /* v266: أزرار قائمة المستبعدين */
    (function () {
      var peMsg = function (t) { var el = api.$('hsxPeMsg'); if (el) el.textContent = t; };
      var cl = api.$('hsxPeClear');
      if (cl) cl.onclick = function () {
        if (!root.confirm('تمسح قائمة المستبعدين كلها؟ الأرصدة هترجع لأرقام الباك زي ما هي.')) return;
        root.HSX_PURCH_EXCL.clear();
        peMsg('اتمسحت — الأرقام رجعت لحساب الباك.');
        setTimeout(function () { try { renderDiag(); } catch (e) {} }, 60);
      };
      var sd = api.$('hsxPeSeed');
      if (sd) sd.onclick = function () {
        var seed = JSON.parse(JSON.stringify(root.HSX_PURCH_EXCL.seed));
        root.HSX_PURCH_EXCL.save(seed);
        peMsg('رجعت القائمة المبدئية (' + (seed.purchases.length + seed.payments.length) + ' بند).');
        setTimeout(function () { try { renderDiag(); } catch (e) {} }, 60);
      };
      /* v266: شيل بند واحد بزراره (من غير ما تمسح القائمة كلها). */
      /* v345: حفظ/مسح أكواد العملاء المستبعدة. */
      var cxSave = v.querySelector ? v.querySelector('#hsxCustExclSave') : null;
      var cxClear = v.querySelector ? v.querySelector('#hsxCustExclClear') : null;
      var cxIn = v.querySelector ? v.querySelector('#hsxCustExclIn') : null;
      if (cxSave) cxSave.onclick = function () {
        var parts = String((cxIn && cxIn.value) || '').split(/[,\s]+/).filter(Boolean);
        api.custExclSet(parts);
        try { root.__HSX_CACHE = null; } catch (eC1) { }
        try { if (root.HSX && root.HSX._force) root.HSX._force(); } catch (eC2) { }
        dmsg('اتحفظت أكواد العملاء المستبعدة: ' + (parts.length ? parts.join(' · ') : 'مفيش'));
        setTimeout(function () { try { renderDiag(); } catch (eC3) { } }, 60);
      };
      if (cxClear) cxClear.onclick = function () {
        if (!root.confirm('تمسح استبعاد العملاء كله؟ العملاء هيرجعوا لكل الشاشات والإجماليات.')) return;
        api.custExclSet([]);
        try { root.__HSX_CACHE = null; } catch (eC4) { }
        try { if (root.HSX && root.HSX._force) root.HSX._force(); } catch (eC5) { }
        dmsg('اتمسح استبعاد العملاء.');
        setTimeout(function () { try { renderDiag(); } catch (eC6) { } }, 60);
      };
      var rms = v.querySelectorAll ? v.querySelectorAll('[data-pe-rm]') : [];
      Array.prototype.forEach.call(rms, function (btn) {
        btn.onclick = function () {
          var spec = String(btn.getAttribute('data-pe-rm') || '').split(':');
          var kind = spec[0] === 'payments' ? 'payments' : 'purchases';
          var idx = Number(spec[1]);
          var cur = root.HSX_PURCH_EXCL.load();
          if (!cur[kind] || !cur[kind][idx]) return;
          var gone = cur[kind][idx];
          cur[kind].splice(idx, 1);
          cur.seed = false;
          cur.at = new Date().toISOString();
          root.HSX_PURCH_EXCL.save(cur);
          peMsg('اتشال البند: ' + (gone.number ? ('فاتورة ' + gone.number) : 'حركة') + (gone.code ? (' · كود ' + gone.code) : '') + ' — الأرقام اتحدّثت.');
          setTimeout(function () { try { renderDiag(); } catch (e) { } }, 60);
        };
      });
      var im = api.$('hsxPeImport');
      if (im) im.onchange = function () {
        var f = im.files && im.files[0];
        if (!f) return;
        peMsg('بقرا الملف…');
        api.parseRowsFromFile(f).then(function (rows) {
          var r = root.HSX_PURCH_EXCL.fromRows(rows, f.name);
          if (!r.ok) { peMsg('الملف مش مقبول: ' + r.error + ' — القائمة الحالية زي ما هي.'); return; }
          root.HSX_PURCH_EXCL.save(r.list);
          peMsg('اتقرأ ' + (r.list.purchases.length + r.list.payments.length) + ' بند واتطبق.');
          setTimeout(function () { try { renderDiag(); } catch (e) {} }, 80);
        }, function (e) { peMsg('مقدرتش أقرا الملف: ' + String((e && e.message) || e)); });
      };
    })();
    if (cp) cp.onclick = function () {
      var txt = api.diagText();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { dmsg('اتنسخ.'); }, function () { dmsg('النسخ ما تمش.'); });
      else dmsg('النسخ مش مدعوم على المتصفح ده.');
    };
    if (sh) sh.onclick = function () {
      var txt = api.diagText();
      if (navigator.share) navigator.share({ title: 'تشخيص المنصة', text: txt }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { dmsg('المشاركة مش مدعومة — اتنسخ بدل منها.'); });
      else dmsg('المشاركة مش مدعومة على المتصفح ده.');
    };
    api.activate('view-diag-x', 'التشخيص', 'حالة النسخة وأرصدة العملاء والموردين');
  }

  root.HSX_DIAG = { version: 'v627', ready: ready, init: init, renderDiag: function () { if (!api) throw new Error('hsx-diag: مش مهيّأة'); return renderDiag(); } };
})(window);
