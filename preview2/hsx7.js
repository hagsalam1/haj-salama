/* hsx.js — شاشات إضافية فوق تصميم المنصة (بدون أي تعديل في ملفاته)
   1) الموردين زي العملاء  2) فتح عميل/مورد  3) أسعار البيع/الشراء من الفواتير  4) فتح الفاتورة
   قراءة فقط · أي رقم ناقص = «غير متاح» */
(function (root) {
  'use strict';
  var NA = 'غير متاح';

  function $(id) { return document.getElementById(id); }
  /* toast — رسالة قصيرة. النسخة اللي وصلت كانت بتنادي toast بدون تعريف،
     فأي إجراء بيستخدمها كان بيرمي. Notyf لو محمّلة، وإلا رسالة بسيطة. */
  function toast(msg, kind) {
    try {
      var host = document.getElementById('hsxToastHost');
      if (!host) {
        host = document.createElement('div');
        host.id = 'hsxToastHost';
        host.setAttribute('style', 'position:fixed;bottom:76px;left:50%;transform:translateX(-50%);z-index:99999;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none');
        document.body.appendChild(host);
      }
      var d = document.createElement('div');
      d.textContent = String(msg == null ? '' : msg);
      d.setAttribute('style', 'background:' + (kind === 'error' ? '#b91c1c' : (kind === 'warn' ? '#b45309' : '#16324f')) + ';color:#fff;padding:9px 16px;border-radius:10px;font-size:13px;font-family:Cairo,Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.3);max-width:80vw;text-align:center');
      host.appendChild(d);
      setTimeout(function () { try { if (d.parentNode) d.parentNode.removeChild(d); } catch (e) { } }, kind === 'error' ? 5000 : 2800);
    } catch (e) { }
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function D() { var d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || null; if (d) deadApply(d); return d; }
  function hasBakLedgerData() { return hasDataInMemory(); }
  function sourceUnavailableReason(scope) {
    var d = D() || {}, ex = d.ext || {}, rows = __srcRows || {}, lines = __srcLines || {}, inv = [];
    try { inv = invoices() || []; } catch (e) { inv = []; }
    var fileRows = function (id) { return Array.isArray(rows[id]) ? rows[id] : []; };
    var hasKind = function (kind) { return inv.some(function (x) { return x && String(x.kind || '') === kind; }); };
    var hasSale = hasKind('sale') || (Array.isArray(ex.sale_invoices) && ex.sale_invoices.length > 0);
    var hasPurchase = hasKind('purchase') || hasKind('buy') || (Array.isArray(ex.buy_invoices) && ex.buy_invoices.length > 0);
    var hasPay = (Array.isArray(d.payments) && d.payments.length > 0) || (Array.isArray(d.allPayments) && d.allPayments.length > 0) || (Array.isArray(d.sourcePayments) && d.sourcePayments.length > 0) || (Array.isArray(ex.payments) && ex.payments.length > 0);
    if (scope === 'suppliers' && !(supplierRows().length || (d.suppliers || []).length || (ex.suppliers || []).length)) return 'جدول الموردين غير متاح أو لا يحتوي صفوفًا مقروءة في النسخة.';
    if (scope === 'returns' && !inv.length && !(ex.sale_invoices || []).length && !(ex.buy_invoices || []).length) return 'فواتير النسخة غير محمّلة؛ لا يمكن التحقق من وجود المرتجعات.';
    if (scope === 'reps' && !hasSale && !fileRows('sales').length) return 'ملف المبيعات وفواتير البيع غير محمّلين؛ بيانات المندوبين غير متاحة.';
    if (scope === 'late' && (!(d.customers || []).length && !fileRows('debts').length || !(hasPay || fileRows('pay').length || inv.length))) return 'بيانات العملاء أو الحركات اللازمة لتحديد آخر دفعة غير محمّلة.';
    if (scope === 'sales' && !hasSale && !fileRows('sales').length) return 'ملف المبيعات وفواتير البيع غير محمّلين.';
    if (scope === 'purch' && !hasPurchase) return 'فواتير المشتريات غير موجودة في النسخة المحمّلة.';
    if (scope === 'pay' && !hasPay && !fileRows('pay').length) return 'ملف الدفعات وسجلات السداد غير محمّلين.';
    if (scope === 'best') {
      var il = ex.invoice_lines || {};
      var hasLines = !!((il.sale || []).length || (lines.sales || []).length || inv.some(function (x) { return x && Array.isArray(x.lines) && x.lines.length > 0; }));
      if (!hasLines) return 'سطور الأصناف المباعة غير متاحة في النسخة أو ملف المبيعات.';
    }
    if (scope === 'customers' && !(d.customers || []).length && !fileRows('debts').length) return 'جدول العملاء وملف المديونيات غير محمّلين.';
    return '';
  }
  /* v266: الشاشة اللي بتترسم قبل ما البيانات توصل من السحابة مش «غير متاح» —
     دي شاشة انتظار. قبل كده كانت بتقول «ارفع نسخة bak» والمالك فاكر إن النسخة ضاعت. */
  function snapBusy() { try { return !!(__syncBusy || __dlT0 || root.__hsxSnapBusy); } catch (e) { return false; } }
  function renderUnavailable(v, title, key, reason, labels, subtitle) {
    if (snapBusy()) {
      v.innerHTML = toolbar(title, 'بيتم تجهيز البيانات') +
        '<div class="note" style="white-space:normal"><b>بيتم تجهيز بياناتك من السحابة…</b> الشاشة هتتحدّث لوحدها أول ما تخلص. متعملش حاجة ومترفعش ملف تاني.</div>' +
        '<div class="hint" style="margin-top:6px">لو الكلام ده قعد أكتر من دقيقة، اقفل الصفحة وافتحها تاني.</div>';
      current = key;
      activate(v.id, title, 'بيتم تجهيز البيانات');
      reapply();
      return;
    }
    var detail = 'السبب: ' + reason;
    v.innerHTML = toolbar(title, subtitle || 'الأرقام غير متاحة') +
      kpiRow((labels || []).map(function (label) { return { label: label, value: 'غير متاح', sub: detail }; })) +
      '<div class="note note-warn" style="white-space:normal"><b>غير متاح.</b> ' + esc(detail) + '</div>';
    current = key;
    activate(v.id, title, subtitle || detail);
    reapply();
  }
  function debtFileSummary() {
    var rows = (srcFileRows('debts') || []).filter(function (r) { return r && String(r.customer || '').trim() && num(r.balance) != null; });
    var positive = rows.filter(function (r) { return num(r.balance) > 0; });
    return { rows: rows, count: rows.length, positiveCount: positive.length,
      positiveTotal: Math.round(positive.reduce(function (a, r) { return a + num(r.balance); }, 0) * 100) / 100,
      netTotal: Math.round(rows.reduce(function (a, r) { return a + num(r.balance); }, 0) * 100) / 100 };
  }
  /* v241: الفواتير الممسوحة.
     أي فاتورة بيع في النسخة (الباك) مش موجودة برقمها في ملف المبيعات = فاتورة ممسوحة
     من حساباتي — تتستبعد من حساب العميل ومن كشفه ومن عدّ المستندات، ومعاها الدفعات
     المربوطة بيها. القايمة بتتقرا من ملف المبيعات نفسه وقت التشغيل — مفيش أرقام
     ثابتة في الكود. لو ملف المبيعات مش مرفوع: مفيش استبعاد (السلوك القديم). */
  var __deadNos = null, __deadNosSig = '';
  function deadSaleSet() {
    var rows = [];
    try { rows = srcFileRows('sales'); } catch (e) { rows = []; }
    var sig = (rows && rows.length) ? (rows.length + '|' + String((rows[0] && rows[0].number) || '') + '|' + String((rows[rows.length - 1] && rows[rows.length - 1].number) || '')) : '';
    if (sig === __deadNosSig) return __deadNos;
    __deadNosSig = sig;
    if (!sig) { __deadNos = null; return null; }
    var m = Object.create(null);
    rows.forEach(function (r) { var k = String((r && r.number) || '').trim(); if (k) m[k] = 1; });
    __deadNos = m;
    return m;
  }
  /* v242: ملف الدفعات (سداد العملاء) من حساباتي — نفس قاعدة ملف المبيعات.
     مفتاح المطابقة: التاريخ + المبلغ + اسم العميل، وبعدّاد لأن السداد ممكن يتكرر. */
  var __payMs = null, __payMsSig = '';
  function payFileMultiset() {
    var rows = [];
    try { rows = srcFileRows('pay'); } catch (e) { rows = []; }
    var sig = (rows && rows.length) ? (rows.length + '|' + String((rows[0] && rows[0].date) || '') + '|' + String((rows[rows.length - 1] && rows[rows.length - 1].date) || '')) : '';
    if (sig === __payMsSig) return __payMs;
    __payMsSig = sig;
    if (!sig) { __payMs = null; return null; }
    var m = Object.create(null);
    rows.forEach(function (r) {
      if (!r) return;
      var a = Number(r.amount); if (!isFinite(a)) return;
      var k = normDate(r.date) + '|' + (Math.round(a * 100) / 100) + '|' + payNm(r.customer);
      m[k] = (m[k] || 0) + 1;
    });
    __payMs = m;
    return m;
  }
  function payNm(x) { return String(x == null ? '' : x).replace(/\s+/g, ' ').trim(); }
  function isCashRowX(v) {
    if (!v || v.is_opening_row) return false;
    /* v266: سداد المورد مستند على جهة المورد — مش «سداد عميل» ومينفعش يتشال
       بقائمة الدفعات بتاعة العملاء. (كان بيتشال، فرصيد المورد من الحركة يطلع أعلى
       من الحقيقة بمقدار السدادات النقدية.) */
    if (String(v.supplier_code == null ? '' : v.supplier_code).trim()) return false;
    var kind = String(v.kind || '').trim().toLowerCase();
    var type = String(v.type_raw || v.type_label || v.type || v.document_type || '').trim().toLowerCase();
    var statement = String(v.statement || '').trim();
    return v.is_cash_payment === true || kind === 'payment' || kind === 'cash_payment' ||
      type === 'payment' || type === 'cash_payment' || type === 'سداد نقدي' ||
      statement === 'سداد نقدي';
  }
  /* v243: المصادر الحرجة للأرصدة — من غيرها الأرقام ناقصة ولازم تنبيه ظاهر. */
  function srcGaps() {
    var g = { sales: false, pay: false, any: false };
    try { g.sales = !(srcFileRows('sales') || []).length; } catch (e) { g.sales = true; }
    try { g.pay = !(srcFileRows('pay') || []).length; } catch (e) { g.pay = true; }
    g.any = g.sales || g.pay;
    return g;
  }
  function srcGapText() {
    var g = srcGaps(), miss = [];
    if (g.sales) miss.push('ملف المبيعات');
    if (g.pay) miss.push('ملف الدفعات');
    if (!miss.length) return '';
    return 'الأرصدة غير مكتملة: ' + miss.join(' و') + ' مش مرفوع' + (miss.length > 1 ? 'ين' : '') + ' — الفواتير/السدادات الممسوحة مش بتتستبعد، والأرقام مش نهائية.';
  }
  function isDeadSale(v, nos) {
    if (!v || !nos) return false;
    if (String(v.kind || 'sale') !== 'sale') return false;
    if (v.is_opening_row) return false;
    if (String(v.statement || '').trim() === 'سداد نقدي') return false;
    var no = String(v.number == null ? '' : v.number).trim();
    if (!no) return false;
    return !nos[no];
  }
  function deadApply(d) {
    d = d || (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || null;
    if (!d) return d;
    var nos = deadSaleSet();
    try { payFileMultiset(); } catch (ePM0) { }
    var o = d.__deadOrig;
    /* لو الكائن اتبدلت مصفوفاته (نسخة جديدة على نفس الكائن) نلتقط الأصل من جديد. */
    if (o && o.f && d.sourceInvoices !== o.sourceInvoices && d.sourceInvoices !== o.f.sourceInvoices) o = null;
    if (!o) {
      o = d.__deadOrig = { sourceInvoices: d.sourceInvoices, invoices: d.invoices, allInvoices: d.allInvoices, futureInvoices: d.futureInvoices, payments: d.payments, f: null };
      d.__deadSig = '';
    }
    var sig = __deadNosSig + '#' + __payMsSig + '#' + String((d.meta && d.meta.filename) || '') + '#' + ((o.sourceInvoices || []).length) + '#' + ((o.invoices || []).length) + '#' + ((o.payments || []).length);
    if (d.__deadSig === sig) return d;
    d.sourceInvoices = o.sourceInvoices; d.invoices = o.invoices; d.allInvoices = o.allInvoices;
    d.futureInvoices = o.futureInvoices; d.payments = o.payments;
    d.__deadSig = sig; d.__deadCount = 0; d.__deadPaid = 0; d.__deadValue = 0;
    if (!nos) { o.f = { sourceInvoices: d.sourceInvoices, invoices: d.invoices }; return d; }
    var hit = Object.create(null);
    function kill(arr) {
      if (!Array.isArray(arr)) return arr;
      return arr.filter(function (v) {
        if (!isDeadSale(v, nos)) return true;
        var no = String(v.number).trim();
        if (!hit[no]) { hit[no] = 1; d.__deadCount++; d.__deadValue += (num(v.total) || 0); }
        return false;
      });
    }
    d.sourceInvoices = kill(o.sourceInvoices);
    d.invoices = kill(o.invoices);
    d.allInvoices = kill(o.allInvoices);
    d.futureInvoices = kill(o.futureInvoices);
    /* v242: سطور السداد النقدي اللي مش في ملف الدفعات = مستبعدة من الكشف والحركة كمان. */
    var __pmMs = payFileMultiset();
    if (__pmMs) {
      var __nm = Object.create(null);
      ((d.customers) || []).forEach(function (c) { if (c) __nm[String(c.code)] = payNm(c.name); });
      var __base = Array.isArray(o.sourceInvoices) ? o.sourceInvoices : (Array.isArray(o.invoices) ? o.invoices : []);
      var __avail = Object.create(null);
      Object.keys(__pmMs).forEach(function (k) { __avail[k] = __pmMs[k]; });
      var __deadKeys = Object.create(null);
      __base.forEach(function (v) {
        if (!isCashRowX(v)) return;
        var k = normDate(v.date) + '|' + (Math.round((num(v.creditor) || 0) * 100) / 100) + '|' + (__nm[String(v.customer_code)] || '');
        if ((__avail[k] || 0) > 0) { __avail[k]--; } else { __deadKeys[k] = (__deadKeys[k] || 0) + 1; }
      });
      if (Object.keys(__deadKeys).length) {
        var killCash = function (arr) {
          if (!Array.isArray(arr)) return arr;
          var left = Object.create(null);
          Object.keys(__deadKeys).forEach(function (k) { left[k] = __deadKeys[k]; });
          return arr.filter(function (v) {
            if (!isCashRowX(v)) return true;
            var k = normDate(v.date) + '|' + (Math.round((num(v.creditor) || 0) * 100) / 100) + '|' + (__nm[String(v.customer_code)] || '');
            if ((left[k] || 0) > 0) { left[k]--; d.__deadPaid += (num(v.creditor) || 0); return false; }
            return true;
          });
        };
        d.sourceInvoices = killCash(d.sourceInvoices);
        d.invoices = killCash(d.invoices);
        d.allInvoices = killCash(d.allInvoices);
        d.futureInvoices = killCash(d.futureInvoices);
      }
    }
    o.f = { sourceInvoices: d.sourceInvoices, invoices: d.invoices };
    if (Array.isArray(o.payments)) {
      d.payments = o.payments.filter(function (p) {
        if (!p) return true;
        var no = String(p.invoice_number == null ? '' : p.invoice_number).trim();
        if (!no || !hit[no]) return true;
        if (String(p.source || '') !== 'invoice_creditor') return true;
        d.__deadPaid += (num(p.amount) || 0);
        return false;
      });
    }
    return d;
  }
  /* الجداول الإضافية (بطاقة الأصناف/التعبئة/سطور الفواتير) بتيجي من ext؛ لو النسخة
     متحمّلة من غيرها بنقراها من الخام نفسه بدل ما الشاشة تفضل فاضية. */
  function ext() { var d = D(); return (d && (d.ext || (d._raw && d._raw.ext))) || (root.HSBI_LAST_RAW && root.HSBI_LAST_RAW.ext) || {}; }
  function num(v) { if (v === null || v === undefined || v === '') return null; var n = Number(v); return isFinite(n) ? n : null; }
  /* نفس منسّق المنصة (HSBI_FMT_MONEY) — كان فيه تعريف محلي بيعرض الرقم
     فكان الرقم الواحد بيظهر بشكلين على شاشتين. */
  function money(v) {
    var n = num(v);
    if (n === null) return NA;
    /* السالب قبل الرقم («−1,234») مش في آخره («1,234-») — على كل شاشة وطباعة */
    if (n < 0) return '−' + money(-n);
    if (root.HSBI_FMT_MONEY) { try { return root.HSBI_FMT_MONEY(n); } catch (e) {} }
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function normCode(v) { return String(v == null ? '' : v).trim(); }
  /* v266: مفتاح رقم مستند — «1234.0» و«١٢٣٤» و«1234» مفتاح واحد. */
  function docNoKey(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '';
    s = s.replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
         .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
         .replace(/\s+/g, '');
    if (/^[0-9]+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
    return s;
  }
  /* v266: مفتاح وحدة موحّد — «كرتونه» و«كرتونة» و«الكرتونة» مفتاح واحد. */
  function normUnitKey(u) {
    var x = String(u == null ? '' : u).trim();
    if (!x) return NA;
    var n = arNorm(x);
    if (/^ا?ل?كرتون/.test(n)) return 'كرتونه';
    if (/^ا?ل?كيلو/.test(n)) return 'كيلو';
    if (/^ا?ل?قطعه/.test(n)) return 'قطعه';
    /* وحدة رقمية بحتة مش وحدة — بترجع فاضية عشان السطر يتشال. */
    if (/^[0-9]+(?:[.,][0-9]+)?$/.test(x)) return '';
    return x;
  }

  var __hsxTimers = {};
  function deb(fn, ms) { return function () { var k = 'q'; clearTimeout(__hsxTimers[k]); __hsxTimers[k] = setTimeout(fn, ms || 250); }; }
  function normDate(d) {
    if (d == null || d === '') return '';
    /* v266: بنمرّ على dateOf الأول عشان التواريخ اللي جاية من ملفات حساباتي
       («9-9-2026 9:15:00» · «8/5/2024 12:00:00 AM» · رقم الإكسل) تطلع ISO موحّد. */
    var __s = String(d);
    /* المسار السريع: أغلب التواريخ جاية ISO أصلًا — منستدعيش dateOf لكل صف. */
    if (/^\d{4}-\d{2}-\d{2}$/.test(__s)) return __s;
    var iso = '';
    try { iso = dateOf(d); } catch (e) { iso = ''; }
    if (iso) return iso;
    var __fb = String(d || '').replace(/\//g, '-').slice(0, 10);
    /* نص مفيهوش أي رقم مش تاريخ — بنرجّعه فاضي بدل ما يتخزن كنص غلط. */
    return /\d/.test(__fb) ? __fb : '';
  }
  /* كل صفوف الفواتير: مفيش cutoff خفي — الفواتير المستقبلية داخلة (قرار المستخدم).
     الفلاتر الزمنية بس هي اللي تقص. */
  function invoices() {
    var d = D();
    if (!d) return [];
    return ((d.allInvoices || d.invoices) || []).concat(d.futureInvoices || []);
  }
  /* مبيعات الفاتورة = صافي المدين (بعد الخصم) — نفس أساس حساباتي. */
  /* التعريف النهائي (قرار المستخدم): إجمالي المبيعات = Σ(total − discount) لكل صفوف البيع،
     كل الفواتير في النسخة، من غير أي استبعاد. لو الخصم مش موجود بنستخدم الإجمالي. */
  function saleAmt(v) {
    if (!v) return 0;
    /* تعريف المستخدم النهائي: صفوف «سداد نقدي» دفعات مش مبيعات، و«رصيد سابق» افتتاحي —
       الاتنين ميتحسبوش في المبيعات. */
    if (v.is_opening_row) return 0;
    if (String(v.statement || '').trim() === 'سداد نقدي') return 0;
    /* v188: نفس قاعدة المحرك بالحرف — المستبعد (EXCL_SALES + قائمة الجهاز) ميتحسبش،
       إلا لو تاريخه بعد يوم النسخة (قاعدة «بعد يوم النسخة يتحسب»).
       ولو الفاتورة في ملف المبيعات، رقم الملف الصافي هو الصح. */
    var __no = String(v.number == null ? '' : v.number).trim();
    var __day = '';
    try { __day = refDay(); } catch (e0) {}
    var __dt = normDate(v.date);
    var __after = !!(__day && __dt && __dt > __day);
    var __ex = false;
    if (__no && EXCL_SALES.indexOf(__no) >= 0) __ex = true;
    if (!__ex) { try { var __e = exclLoad(); if (__e && (__e.sales || []).indexOf(__no) >= 0) __ex = true; } catch (e1) {} }
    if (__ex && !__after) return 0;
    try { var __f = salesFileMap()[docNoKey(__no)]; if (__f && __f.total != null && isFinite(Number(__f.total))) return Math.round(Number(__f.total) * 100) / 100; } catch (e2) {}
    var t = num(v.total);
    if (t !== null) {
      var dis = num(v.discount);
      return Math.round((t - (dis || 0)) * 100) / 100;
    }
    var dbt = num(v.debtor);
    if (dbt !== null && dbt !== undefined) return dbt;
    return 0;
  }
  function buyHeaders() { return Array.isArray(ext().buy_invoices) ? ext().buy_invoices : []; }
  function buyLines() { var e = ext(); var L = e.invoice_lines; if (L && Array.isArray(L.buy)) return L.buy; if (Array.isArray(L)) return L; return []; }
  /* v197: سطور فواتير الشراء بتتقسم قسمين:
     - مربوطة: رقمها موجود في رؤوس فواتير الشراء (929 رأس) → دي الوحيدة اللي تدخل
       أي حساب على مستوى الصنف (كميات/أسعار شراء · قائمة أسعار الشراء · آخر سعر شراء).
     - يتيمة: رقمها مش في أي رأس فاتورة → بتتعرض في قسم منفصل بعددها ومجموعها،
       وممنوع تدخل أي حساب أو تخلي صنف يختفي. */
  var __purchSplit = null;
  function purchLineSplit() {
    if (__purchSplit && __purchSplit.__for === D()) return __purchSplit;
    var heads = {}, headsN = 0, headNet = 0;
    buyHeaders().forEach(function (b) {
      if (!b) return;
      if (!isPurchaseDocument(b)) return;
      heads[String(b.number)] = 1; headsN++;
      headNet += (num(b.total) || 0) - (num(b.discount) || 0);
    });
    var linkedN = 0, linkedTotal = 0, orphN = 0, orphTotal = 0;
    var orphNums = {}, itemsLinked = {}, itemsOrph = {};
    buyLines().forEach(function (l) {
      if (!l) return;
      var k = String(l.number == null ? '' : l.number);
      var t = num(l.total);
      if (t == null) { var q = num(l.qty), pr = num(l.price); t = (q != null && pr != null) ? q * pr : 0; }
      var cd = normCode(l.item_code || l.code);
      if (heads[k]) {
        linkedN++; linkedTotal += t;
        if (cd) itemsLinked[cd] = 1;
      } else {
        orphN++; orphTotal += t;
        if (cd) itemsOrph[cd] = 1;
        orphNums[k] = (orphNums[k] || 0) + t;
      }
    });
    var orphanOnly = Object.keys(itemsOrph).filter(function (c) { return !itemsLinked[c]; });
    __purchSplit = {
      headsN: headsN, headNet: r2(headNet),
      linkedN: linkedN, linkedTotal: r2(linkedTotal),
      orphN: orphN, orphTotal: r2(orphTotal), orphNums: Object.keys(orphNums).length,
      orphanOnlyItems: orphanOnly.length, orphanOnlyCodes: orphanOnly,
      __for: D()
    };
    return __purchSplit;
  }

  /* ---------- إطار العرض ---------- */
  function ensureView(id, title, sub) {
    var v = $(id);
    if (!v) {
      v = document.createElement('section');
      v.id = id; v.className = 'view';
      var c = document.querySelector('.container');
      if (c) c.appendChild(v);
    }
    return v;
  }
  /* الانتقال بين الشاشات: نرجّع التمرير لأول الشاشة لما الشاشة تتغيّر فعلاً
     (مش مع كل إعادة رسم)، ونعلّم التبويب النشط فورًا. الحركة نفسها في CSS. */
  var lastShown = null;
  function scrollTopNow() {
    try { window.scrollTo(0, 0); } catch (e) {}
    try { document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } catch (e) {}
  }
  function markShown(id) {
    try { syncFocusActive(); } catch (e) {}
    if (id && id !== lastShown) { lastShown = id; scrollTopNow(); try { resetDrill(); } catch (e) {} }
  }
  function activate(id) {
    /* أي انتقال لشاشة جوه المنصة بيرجّع الهيدر والتنقل لو كانوا مخفيين لشاشة الدخول. */
    Array.prototype.forEach.call(document.querySelectorAll('[data-hsxGateHidden="1"]'), function (el) {
      el.style.display = '';
      el.removeAttribute('data-hsxGateHidden');
    });
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (v) {
      var on = v.id === id;
      v.classList.toggle('active', on);
      v.style.display = on ? 'block' : '';
    });
    try { root.__hsxActiveView = id; root.__hsxLastNav = Date.now(); } catch (e) {}
    var t = $('pageTitle') || document.querySelector('.topbar h1');
    var s = $('pageSub') || document.querySelector('.topbar p');
    if (t && arguments[1]) t.textContent = arguments[1];
    if (s && arguments[2]) s.textContent = arguments[2];
    markShown(id);
  }
  /* ---------- شعار الشركة وترويسة المستند ---------- */
  function logoUrl() { try { return new URL('logo.jpg', location.href).href; } catch (e) { return 'logo.jpg'; } }
  function logoImg(px) {
    return '<img src="' + logoUrl() + '" alt="' + esc(companyName()) + '" width="' + px + '" height="' + Math.round(px * 0.854) + '">';
  }
  /* خلفية بيضا حوالين الشعار: شكله غامق شوية على الوضع الداكن */
  function logoBox(px) { return '<span class="hsx-logo">' + logoImg(px) + '</span>'; }
  function balCls(v) { return v == null ? 'c-mute' : (v > 0.009 ? 'c-bad' : (v < -0.009 ? 'c-ok' : 'c-mute')); }
  function balMark(v) { return v == null ? '' : (v > 0.009 ? ' \u25B2' : (v < -0.009 ? ' \u25BC' : ' \u2022')); }
  /* رصيد الطرف قبل الفاتورة وبعدها — من محرّك الحسابات نفسه (مش حساب يدوي) */
  function invBalancePair(v) {
    try {
      var isSup = String(v.kind || '') === 'purchase' || String(v.kind || '') === 'purchaseback';
      var code = isSup ? v.supplier_code : v.customer_code;
      var party = isSup ? supplierRow(code) : customerRow(code);
      if (!party) return null;
      var closing = isSup ? num(party.balance) : (function () {
        try { var acc = root.HSBI_ACCOUNTS && root.HSBI_ACCOUNTS.account && root.HSBI_ACCOUNTS.account(D(), normCode(code)); return acc ? withFuture(code, num(acc.closing)) : null; } catch (e) { return null; }
      })();
      if (closing === null) return null;
      var moves = [];
      if (isSup) {
        buyHeaders().filter(function (b) { return normCode(b.supplier_code) === normCode(code); }).forEach(function (b) {
          moves.push({ date: normDate(b.date), number: b.number, amount: num(b.creditor), paid: num(b.debit) });
        });
      } else {
        invoices().filter(function (x) { return normCode(x.customer_code) === normCode(code) && (x.kind === 'sale' || x.kind === 'saleback' || !x.kind); }).forEach(function (x) {
          moves.push({ date: normDate(x.date), number: x.number, amount: num(x.total), paid: num(x.creditor) });
        });
      }
      moves.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)) || (num(a.number) || 0) - (num(b.number) || 0); });
      var idx = -1;
      for (var i = moves.length - 1; i >= 0; i--) { if (String(moves[i].number) === String(v.number)) { idx = i; break; } }
      if (idx < 0) return null;
      function net(m) { return (m.amount !== null && m.paid !== null) ? m.amount - m.paid : null; }
      var after = closing;
      for (var j = moves.length - 1; j > idx; j--) { var nj = net(moves[j]); if (nj === null) return null; after -= nj; }
      after = Math.round(after * 100) / 100;
      var ni = net(moves[idx]);
      var before = ni === null ? null : Math.round((after - ni) * 100) / 100;
      return { before: before, after: after };
    } catch (e) { return null; }
  }
  function balCardsHtml(bp) {
    if (!bp) return '';
    return '<div class="hsx-bal2">' +
      '<div class="hsx-balcard"><span>\u0627\u0644\u0631\u0635\u064a\u062f \u0642\u0628\u0644</span><b class="' + balCls(bp.before) + '">' + money(bp.before) + balMark(bp.before) + '</b></div>' +
      '<div class="hsx-balcard"><span>\u0627\u0644\u0631\u0635\u064a\u062f \u0628\u0639\u062f</span><b class="' + balCls(bp.after) + '">' + money(bp.after) + balMark(bp.after) + '</b></div>' +
      '</div>';
  }
  function docHead(title, meta) {
    return '<div class="hsx-doc-head"><span class="hsx-doc-logo">' + logoBox(58) + '</span>' +
      '<div class="hsx-doc-meta"><div class="hsx-doc-co">' + esc(companyName()) + '</div>' +
      '<div class="hsx-doc-t">' + esc(title) + '</div>' +
      (meta ? '<div class="hsx-doc-s">' + esc(meta) + '</div>' : '') + '</div></div>';
  }
  function openDrawer(title, sub, html) {
    var dr = $('drawer'), bd = $('drawerBackdrop');
    if (!dr) return;
    if ($('drawerTitle')) $('drawerTitle').textContent = title || 'التفاصيل';
    if ($('drawerSub')) $('drawerSub').textContent = sub || '';
    if ($('drawerBody')) $('drawerBody').innerHTML = html || '';
    dr.hidden = false; if (bd) bd.hidden = false;
    dr.scrollTop = 0;
  }
  function closeDrawer() {
    var dr = $('drawer'), bd = $('drawerBackdrop');
    if (dr) dr.hidden = true; if (bd) bd.hidden = true;
  }

  /* ---------- التتبّع خطوة بخطوة: قايمة → كشف حساب → فاتورة ----------
     كل خطوة بتتسجل في history، والرجوع (زر الرجوع أو زر المتصفح) بيرجّع
     خطوة واحدة بس: من الفاتورة لكشف نفس العميل، ومن الكشف للقايمة — بنفس
     البحث والفلتر والتمرير والتبويب. مفيش أي مسار بيطلّعه بره المنصة. */
  function ctxNow() {
    return {
      view: current || 'customers',
      q: current === 'suppliers' ? supQ : (current === 'customers' ? custQ : ''),
      scroll: Math.round(window.scrollY || 0)
    };
  }
  function hsxState() { try { return (history.state && history.state.hsx) || null; } catch (e) { return null; } }
  function saveCtx() {
    var st = hsxState(); if (!st) return;
    if (st.level === 'list') { var c = ctxNow(); st.view = c.view; st.q = c.q; st.scroll = c.scroll; }
    else { var db = $('drawerBody'); st.scroll = db ? Math.round(db.scrollTop || 0) : 0; }
    try { history.replaceState({ hsx: st }, '', location.href); } catch (e) {}
  }
  function pushLevel(next) {
    saveCtx();
    try { history.pushState({ hsx: next }, '', location.href); } catch (e) {}
    renderDrillBack();
  }
  function resetDrill() {
    var c = ctxNow();
    try { history.replaceState({ hsx: { level: 'list', view: c.view, q: c.q, scroll: c.scroll } }, '', location.href); } catch (e) {}
    renderDrillBack();
  }
  function applyLevel(st) {
    if (!st) { return; }
    if (st.level === 'list') {
      closeDrawer();
      if (st.view === 'suppliers') supQ = st.q || ''; else if (st.view === 'customers') custQ = st.q || '';
      var v = (typeof FOCUS_KEYS !== 'undefined' && FOCUS_KEYS.indexOf(st.view) >= 0) ? st.view : 'customers';
      try { focusGo(v); } catch (e) {}
      setTimeout(function () {
        try { var qi = $('hsxCustQ'); if (qi) qi.value = custQ; } catch (e) {}
        try { var si = $('hsxSupQ'); if (si) si.value = supQ; } catch (e) {}
        try { window.scrollTo(0, Number(st.scroll) || 0); } catch (e) {}
      }, 40);
    } else if (st.level === 'party') {
      openParty(st.kind, st.code, { noPush: true });
      setTimeout(function () { var db = $('drawerBody'); if (db) db.scrollTop = Number(st.scroll) || 0; }, 40);
    } else if (st.level === 'invoice') {
      openInvoice(st.number, st.kind, { noPush: true });
      setTimeout(function () { var db = $('drawerBody'); if (db) db.scrollTop = Number(st.scroll) || 0; }, 40);
    }
    renderDrillBack();
  }
  function backOne() {
    var st = hsxState();
    if (st && st.level !== 'list') { try { history.back(); return; } catch (e) {} }
    var dr = $('drawer');
    if (dr && !dr.hidden) { closeDrawer(); return; }
    try { history.back(); } catch (e) {}
  }
  function renderDrillBack() {
    var b = $('hsxDrBack'); if (!b) return;
    var st = hsxState();
    b.hidden = !(st && st.level !== 'list');
  }
  function installDrill() {
    var head = document.querySelector('.drawer-head');
    if (head && !$('hsxDrBack')) {
      var b = document.createElement('button');
      b.type = 'button'; b.id = 'hsxDrBack'; b.className = 'chip'; b.hidden = true;
      b.setAttribute('aria-label', 'رجوع خطوة');
      b.textContent = '→ رجوع';
      b.onclick = function () { try { history.back(); } catch (e) { closeDrawer(); } };
      head.insertBefore(b, head.firstChild);
    }
    if (root.__hsxDrillBound) { renderDrillBack(); return; }
    root.__hsxDrillBound = 1;
    window.addEventListener('popstate', function (e) { applyLevel(e.state && e.state.hsx); });
    try {
      var c = ctxNow();
      if (!hsxState()) history.replaceState({ hsx: { level: 'list', view: c.view, q: c.q, scroll: c.scroll } }, '', location.href);
      /* مدخل أساس إضافي: أول رجوع على القايمة ما يقفلش الصفحة */
      history.pushState({ hsx: { level: 'list', view: c.view, q: c.q, scroll: c.scroll } }, '', location.href);
    } catch (e) {}
    renderDrillBack();
  }

  /* ---------- 1) شاشة الموردين (نسخة شاشة العملاء) ---------- */
  var supQ = (function(){ try { return (JSON.parse(localStorage.getItem('hsx-ui-state-v1')||'{}').supQ)||''; } catch(e){ return ''; } })();
  function supplierRows() {
    var list = [];
    try { list = (root.HSBI_SUPPLIERS && root.HSBI_SUPPLIERS.list && root.HSBI_SUPPLIERS.list()) || []; } catch (e) { list = []; }
    /* A zero-purchase label must follow the normalized invoice set used by the
       purchases screen, not the raw supplier summary, whose document counts
       can include detached or differently keyed rows. */
    var docs = Object.create(null);
    try {
      (invoices() || []).forEach(function (v) {
        if (!isPurchaseDocument(v)) return;
        try { if (root.HSX_PURCH_EXCL && root.HSX_PURCH_EXCL.hit(v)) return; } catch (eX2) {}
        var k = normCode(v.supplier_code);
        if (k) docs[k] = (docs[k] || 0) + 1;
      });
      return list.map(function (s) { var k = normCode(s && s.code); return Object.assign({}, s, { purchaseDocs: k ? (docs[k] || 0) : 0 }); });
    } catch (e2) { return list; }
  }
  function renderSuppliers() {
    var v = ensureView('view-suppliers');
    var rows = supplierRows();
    var __unavailable = sourceUnavailableReason('suppliers');
    if (__unavailable) { renderUnavailable(v, 'الموردون', 'suppliers', __unavailable, ['موردون', 'إجمالي المستحق', 'علينا لهم فلوس', 'بدون رصيد أول المدة'], 'بيانات الموردين'); return; }
    var q = supQ.trim();
    var shown = rows.filter(function (s) { return !q || matchQ(q, [s.name, s.code]); }).slice(0, 60);
    var due = rows.reduce(function (a, s) { var b = supBal(s); return a + (b === null ? 0 : b); }, 0);
    var unknown = rows.filter(function (s) { return num(s.balance) === null; }).length;
    var noOpen = rows.filter(function (s) { return s.noOpening; }).length;
    var supPurch = rows.reduce(function (a, x) { return a + (num(x.purchases) || 0); }, 0);
    v.innerHTML = periodBar(PERIOD.to
      ? ('اللي علينا للموردين «حتى ' + esc(PERIOD.to) + '» = رصيد أول المدة + المشتريات − اللي دفعناه − المرتجعات حتى التاريخ ده.')
      : ('الأرصدة الحالية حتى آخر يوم في النسخة (' + esc(refDay()) + ').')) +
      '<div class="hint" style="margin-top:4px;font-size:11.5px;opacity:.8">الفلتر بيأثر على الحركات والفواتير — الرصيد محسوب حتى آخر يوم في النسخة (' + esc(refDay()) + ').</div>' +
      kpiRow([
        { label: PERIOD.to ? ('مستحق للموردين حتى ' + PERIOD.to) : 'إجمالي مستحق للموردين', value: money(due) + (unknown ? ' · جزئي' : ''), cls: 'kpi-v-big' },
        { label: 'موردين', value: String(rows.length) },
        { label: 'علينا لهم فلوس', value: String(rows.filter(function (x) { return num(supBal(x)) > 0; }).length) },
        { label: 'بدون رصيد أول المدة', value: String(noOpen) }
      ]) +
      '<div class="hero-stat" style="display:none">' +
      '<div class="hero-value">' + money(due) + '</div>' +
      ((function(){
        var fromCard = rows.filter(function (x) { return x.assumedFromCard; }).length;
        var zero = rows.filter(function (x) { return x.noOpening && !x.assumedFromCard; }).length;
        var withMoves = rows.filter(function (x) { return x.cardWithMoves; }).length;
        var bits = [];
        if (fromCard) bits.push(fromCard + ' مورد افتتاحيه مفترض من بطاقته');
        if (zero) bits.push(zero + ' مورد افتتاحيه مفترض صفر');
        if (withMoves) bits.push(withMoves + ' مورد عنده حركة ورصيد بطاقة ≠ 0 (اتحسب بالحركات)');
        if (unknown) bits.push(unknown + ' مورد رصيده غير متاح');
        return bits.length ? '<div class="hero-sub"><span>' + bits.join(' · ') + '</span></div>' : '';
      })()) +
      (function () {
        var tot = supPurch;
        /* v188: مفيش «قيد المراجعة» على رقم قديم — بناخد إجمالي المشتريات من المحرك (نفس رقم شاشة المشتريات). */
        var __lt = null;
        try { __lt = (root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last() || {}).totals || null; } catch (eS) {}
        if (__lt && __lt.purchases) tot = __lt.purchases;
        return tot > 0 ? ('<div class="hero-sub"><span>إجمالي المشتريات (كل الموردين)</span><b>' + money(tot) + '</b></div>') : '';
      })() +
      '</div>' +
      '<div class="search"><input type="search" id="hsxSupQ" value="' + esc(supQ) + '" placeholder="ابحث باسم المورد أو الكود..." autocomplete="off"><\/div>' +
      (shown.length ? '<div class="list">' + shown.map(function (s) {
        var b = supBal(s);
        /* v204: المورد الموجب = إحنا مدينين له → «علينا له»، مش «عليه». */
        var tag = !(Number(s.purchaseDocs) > 0) ? '<span class="tag tag-mute">مفيش مستندات شراء</span>' : (s.noOpening ? '<span class="tag tag-warn">بدون أول المدة</span>' : (b > 0 ? '<span class="tag tag-bad">علينا له</span>' : (b < 0 ? '<span class="tag tag-ok">لينا عنده</span>' : '<span class="tag tag-mute">مسدد</span>')));
        return '<button type="button" class="item-row" data-hsx-sup="' + esc(s.code) + '">' +
          '<div class="item-main"><div class="item-title">' + esc(s.name) + ' ' + tag + '</div>' +
          '<div class="item-sub">كود ' + esc(s.code) + ' · مشتريات ' + money(s.purchases) + ' · مدفوع ' + money(s.paid) + '</div></div>' +
          '<div class="item-val ' + (b > 0 ? 'c-bad' : (b < 0 ? 'c-ok' : '')) + '">' + money(b) + '<small>الرصيد</small></div>' +
        '</button>';
      }).join('') + '</div>' : '<div class="empty">' + (rows.length ? 'لا يوجد مورد مطابق للبحث.' : 'لا توجد بيانات موردين في النسخة النشطة.') + '</div>');

    wirePeriod(v, renderSuppliers);
    var qi = $('hsxSupQ');
    if (qi) qi.oninput = deb(function () { supQ = qi.value; writeState({ supQ: supQ }); renderSuppliers(); var n = $('hsxSupQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250);
    Array.prototype.forEach.call(v.querySelectorAll('[data-hsx-sup]'), function (b) {
      b.onclick = function () { openParty('supplier', b.dataset.hsxSup); };
    });
  }

  /* ---------- 2) فتح عميل / مورد ---------- */
  function customerRow(code) {
    var d = D() || {};
    return (d.customers || []).filter(function (c) { return normCode(c.code) === normCode(code); })[0] || null;
  }
  function supplierRow(code) {
    return supplierRows().filter(function (s) { return normCode(s.code) === normCode(code); })[0] || null;
  }
  /* ---------- 2) شاشة الطرف الواحدة: عميل · مورد · عامل ----------
     كل الحركات (فواتير · دفعات · مرتجعات · رصيد أول المدة) في شاشة واحدة،
     من الأحدث للأقدم، وكل حركة بكارت فيه «أخد · دفع منها · باقي منها» وسطر
     الحساب بالأرقام. الرصيد بيتحسب من الحركة نفسها (مدين − دائن) مش من رقم مخزّن. */
  /* نوع الحركة نصًا — من بيانات الحركة نفسها (kind / statement)، مفيش اختراع. */
  function moveTypeLabel(v) {
    if (!v) return '';
    var st = String(v.statement || '').trim();
    var kd = String(v.kind || '');
    if (st === 'رصيد سابق' || v.is_opening_row) return 'رصيد افتتاحي';
    if (kd === 'sale') return 'فاتورة بيع';
    if (kd === 'saleback') return 'مرتجع بيع';
    if (/payment/i.test(String(v.type_raw || ''))) return 'سداد نقدي';
    if (kd === 'purchase' || kd === 'buy') return 'فاتورة شراء';
    if (kd === 'purchaseback') return 'مرتجع شراء';
    if (kd === 'payment' || st === 'سداد نقدي') return 'دفعة / سداد نقدي';
    return '';
  }
  function partyMoves(kind, code) {
    var isSup = kind === 'supplier';
    var want = normCode(code);
    var out = [];
    invoices().forEach(function (v) {
      if (!v) return;
      var k = normCode(isSup ? v.supplier_code : v.customer_code);
      if (k !== want) return;
      var st = String(v.statement || '').trim();
      var kd = String(v.kind || '');
      var isOpen = st === 'رصيد سابق' || v.is_opening_row;
      var type = null, amount = 0, paid = 0, retCredit = 0;
      if (isSup) {
        var credit = num(v.creditor), debit = num(v.debtor);
        if (isOpen) { type = 'opening'; amount = credit || 0; }
        else if (isReturnDoc(v)) { type = 'return'; amount = -(debit || returnValue(v)); paid = 0; retCredit = credit || 0; }
        else if (kd === 'payment' || st === 'سداد نقدي' || /payment/i.test(String(v.type_raw || ''))) { type = 'payment'; paid = debit || 0; }
        else if (kd === 'purchase' || kd === 'buy') { type = 'invoice'; amount = credit || 0; paid = debit || 0; }
        else return;
      } else {
        var dr = num(v.debtor), cr = num(v.creditor);
        if (isOpen) { type = 'opening'; amount = dr || 0; }
        else if (isReturnDoc(v)) { type = 'return'; amount = -(returnValue(v)); paid = 0; retCredit = cr || 0; }
        else if (kd === 'payment' || st === 'سداد نقدي') { type = 'payment'; paid = cr || 0; }
        else if (kd === 'sale') { type = 'invoice'; amount = dr || 0; paid = cr || 0; }
        else return;
      }
      out.push({
        type: type, date: normDate(v.date), number: String(v.number || ''), kind: kd,
        who: String(repByNotes(v) || v.rep_name || v.rep || v.customer_name || v.supplier_name || '').trim(),
        notes: noteOfInvoice(v),
        amount: Math.round(amount * 100) / 100, paid: Math.round(paid * 100) / 100, retCredit: Math.round((retCredit || 0) * 100) / 100,
        remaining: Math.round((amount - paid) * 100) / 100
      });
    });
    /* الترتيب الحسابي من الأقدم للأقدم (الافتتاحي الأول)، والعرض بعد كده معكوس. */
    out.sort(function (a, b) {
      if (a.type === 'opening' && b.type !== 'opening') return -1;
      if (b.type === 'opening' && a.type !== 'opening') return 1;
      return String(a.date).localeCompare(String(b.date)) || (Number(a.number) || 0) - (Number(b.number) || 0);
    });
    var run = 0;
    out.forEach(function (m) {
      m.before = Math.round(run * 100) / 100;
      run = Math.round((run + m.amount - m.paid) * 100) / 100;
      m.after = run;
    });
    return { rows: out, closing: run };
  }

  function openParty(kind, code, opts) {
    var d = D() || {};
    var isSup = kind === 'supplier';
    var party = isSup ? supplierRow(code) : customerRow(code);
    if (!party) { openDrawer('غير موجود', '', '<div class="empty">لا توجد بيانات لهذا السجل في النسخة النشطة.</div>'); return; }
    if (!(opts && opts.noPush)) pushLevel({ level: 'party', kind: kind, code: String(code), scroll: 0 });

    var mv = partyMoves(kind, code);
    var rows = mv.rows;
    var closing = null;
    if (isSup) closing = num(party.balance);
    else {
      try {
        var acc = root.HSBI_ACCOUNTS && root.HSBI_ACCOUNTS.account && root.HSBI_ACCOUNTS.account(d, normCode(code));
        if (acc) closing = withFuture(code, num(acc.closing));
      } catch (e) { closing = null; }
    }
    if (closing === null) closing = mv.closing;

    var label = isSup ? 'مورد' : 'عميل';
    /* التبويبات بتتقسم على بعضها: الفاتورة اللي اتدفع منها جزء بتظهر في «الدفعات»
       عشان «الكل» يساوي مجموع التبويبات بالظبط (كان 43 والتبويبات بتجمع 72). */
    var invRows = rows.filter(function (r) { return r.type === 'invoice'; });
    /* الدفعة عندنا مش صف نوعه «دفعة» بس: هي كمان صف «سداد نقدي» جوه الفواتير،
       وأي فاتورة اتدفع منها جزء. التبويب لازم يطابق اللي الكارت بيقوله. */
    var isCashSettle = function (r) {
      if (!r || r.type !== 'invoice') return false;
      return isCashRow(r);
    };
    var payRows = rows.filter(function (r) {
      return r.type === 'payment' || isCashSettle(r) || (r.type === 'invoice' && Number(r.paid) > 0);
    });
    var retRows = rows.filter(function (r) { return r.type === 'return'; });
    var openRows = rows.filter(function (r) { return r.type === 'opening'; });
    invRows = invRows.filter(function (r) { return payRows.indexOf(r) < 0; });
    var last = rows.length ? rows[rows.length - 1] : null;
    var wordBuy = isSup ? 'مشتريات' : 'مبيعات';

    function fmtD(iso) { return isoToDmy(iso) || NA; }
    function mark(v) { return v == null ? '' : (v > 0.009 ? ' \u25B2' : (v < -0.009 ? ' \u25BC' : ' \u2022')); }
    function cls(v) { return v == null ? 'c-mute' : (v > 0.009 ? 'c-bad' : (v < -0.009 ? 'c-ok' : 'c-mute')); }

    function cardOf(m) {
      var isOpen = m.type === 'opening', isRet = m.type === 'return', isPay = m.type === 'payment';
      var title = isOpen ? 'رصيد أول المدة'
        : isRet ? (isSup ? 'مرتجع شراء' : 'مرتجع بيع')
          : isPay ? 'دفعة'
            : (isSup ? 'فاتورة شراء' : 'فاتورة بيع');
      var numTxt = (m.number && m.number !== 'سداد نقدي') ? ('رقم ' + m.number) : '';
      /* نوع الحركة نصًا جنب الرقم — من غير أي تغيير في الشكل أو الأرقام */
      if ((m.type === 'invoice') && m.paid > 0) title += ' · مدفوع منها';
      var eq = money(m.before) +
        (m.amount < 0 ? ' − ' + money(Math.abs(m.amount)) : (m.amount > 0 ? ' + ' + money(m.amount) : '')) +
        (m.paid > 0 ? ' − ' + money(m.paid) : '') + ' = ' + money(m.after);
      var eqParts = [];
      if (m.amount !== 0) eqParts.push((m.amount < 0 ? 'مرتجع اليوم' : wordBuy + ' اليوم') + ': ' + money(Math.abs(m.amount)));
      if (m.paid !== 0) eqParts.push('مدفوعات اليوم: ' + money(m.paid));
      return '<div class="pc-card pc-' + m.type + '">' +
        '<div class="pc-top"><span class="pc-date">' + esc(fmtD(m.date)) + '</span>' +
        '<span class="pc-before">رصيده قبل اليوم: ' + money(m.before) + mark(m.before) + '</span></div>' +
        '<div class="pc-mid"><b>' + esc(title) + (numTxt ? ' ' + esc(numTxt) : '') + '</b>' +
        (m.who ? '<span class="pc-who">' + esc(m.who) + '</span>' : '') + '</div>' +
        (m.notes ? '<div class="pc-note">ملاحظة: ' + esc(m.notes) + '</div>' : '') +
        '<div class="pc-boxes">' +
        '<div class="pc-b pc-take"><span>أخد</span><b>' + money(m.amount) + '</b></div>' +
        '<div class="pc-b pc-pay"><span>دفع منها</span><b>' + money(m.paid) + '</b></div>' +
        '<div class="pc-b pc-rest"><span>باقي منها</span><b class="' + cls(m.remaining) + '">' + money(m.remaining) + mark(m.remaining) + '</b></div>' +
        '</div>' +
        (eqParts.length ? '<div class="pc-eq">' + esc(eqParts.join(' · ')) + '</div>' : '') +
        '<div class="pc-eq pc-eq-b">رصيده آخر اليوم = ' + eq + '</div>' +
        (m.number && m.number !== 'سداد نقدي' ? '<div class="pc-actions"><button type="button" class="chip" data-hsx-inv="' + esc(m.number) + '" data-hsx-kind="' + esc(m.kind) + '">فتح الحركة</button></div>' : '') +
        '</div>';
    }

    var allHtml = rows.length ? rows.slice().reverse().map(cardOf).join('') : '<div class="empty">لا توجد حركات مسجلة.</div>';
    var invHtml = invRows.length ? invRows.slice().reverse().map(cardOf).join('') : '<div class="empty">لا توجد فواتير.</div>';
    var payHtml = payRows.length ? payRows.slice().reverse().map(cardOf).join('') : '<div class="empty">لا توجد دفعات مسجلة.</div>';
    var retHtml = retRows.length ? retRows.slice().reverse().map(cardOf).join('') : '<div class="empty">لا توجد مرتجعات.</div>';

    var diff = Math.round((mv.closing - Number(closing || 0)) * 100) / 100;
    var check = Math.abs(diff) < 0.005
      ? '<div class="hint c-ok">مجموع الحركات = الرصيد المعروض (' + money(closing) + ') \u2713</div>'
      : '<div class="hint c-bad">مجموع الحركات (' + money(mv.closing) + ') ومجموع الرصيد المعروض (' + money(closing) + ') مش رقم واحد — فيه ' + money(diff) + ' مش متحسبين في الحركات</div>';

    var head = '<div class="pc-head">' +
      '<div class="pc-name">' + esc(party.name) + ' <span>(' + label + ')</span></div>' +
      '<div class="pc-due-l">' + (closing == null ? 'المطلوب سداده' : esc(balDir(isSup, closing).text)) + '</div>' +
      '<div class="pc-due ' + cls(closing) + '">' + money(closing == null ? null : balDir(isSup, closing).abs) + mark(closing) + '</div>' +
      '<div class="pc-last">' + (last ? ('آخر تعامل: ' + fmtD(last.date) + ' · ' + (last.type === 'invoice' ? (isSup ? 'فاتورة شراء' : 'فاتورة بيع') : last.type === 'payment' ? 'دفعة' : last.type === 'return' ? 'مرتجع' : 'رصيد أول المدة') + ' · ' + money(last.amount !== 0 ? Math.abs(last.amount) : last.paid)) : 'مفيش تعاملات') + '</div>' +
      '<div class="pc-btns"><button type="button" class="chip" id="pcStatement">كشف حساب</button>' +
'</div>' +
      '</div>';

    var tabs = '<div class="chips pc-tabs">' +
      '<button type="button" class="chip active" data-pc-tab="all">الكل (' + rows.length + ')</button>' +
      '<button type="button" class="chip" data-pc-tab="inv">الفواتير (' + invRows.length + ')</button>' +
      '<button type="button" class="chip" data-pc-tab="pay">الدفعات (' + payRows.length + ' · ' + money(Math.round(payRows.reduce(function (a, r) { return a + (num(r.paid) || 0); }, 0) * 100) / 100) + ')</button>' +
      '<button type="button" class="chip" data-pc-tab="ret">المرتجعات (' + retRows.length + ' · ' + money(partyRetSum(party.code, kind)) + ')</button>' +
      '</div>' +
      (function () {
        var sumTabs = invRows.length + payRows.length + retRows.length + openRows.length;
        var note = sumTabs === rows.length
          ? 'مجموع التبويبات = ' + sumTabs + ' = «الكل» ✓ (الفاتورة اللي اتدفع منها جزء بتتحسب في الدفعات)'
          : 'تحذير: مجموع التبويبات ' + sumTabs + ' مش مساوي «الكل» ' + rows.length;
        return '<div class="hint" style="white-space:normal;margin:4px 0">' + esc(note) + '</div>';
      })();

    var extra = '';
    if (!isSup) {
      var bits = [];
      var contact = [party.mobile, party.phone].filter(Boolean).join(' · ');
      if (contact) bits.push('تليفون: ' + esc(contact));
      if (party.address) bits.push('العنوان: ' + esc(party.address));
      /* اسم المندوب مش كوده: من ملف المبيعات (اسم البائع) وإلا من جدول الموظفين. */
      var __rn = repNameForCustomer(code);
      if (__rn) bits.push('المندوب: ' + esc(__rn));
      if (bits.length) extra = '<div class="pc-meta">' + bits.join(' · ') + '</div>';
    }

    /* v172: كشف من غير أي حركة لازم يقولها بالنص، مش صفحة فاضية.
       12 طرف (11 مورد + «طرف تجريبي») عندهم سطر «رصيد سابق» صفر أو مفيش مستندات خالص. */
    var __emptyState = '';
    if (!rows.length) {
      var __onlyZeroOpening = false;
      try {
        var __e = (ext() || {});
        var __src = (isSup ? __e.buy_invoices : __e.sale_invoices) || [];
        var __hs = __src.filter(function (h) {
          var kk = isSup ? (h.supplier_code || h.customer_code) : h.customer_code;
          return normCode(kk) === normCode(code);
        });
        __onlyZeroOpening = __hs.length > 0 && __hs.every(function (h) {
          return /^(?:رصيد سابق|رصيد افتتاحي)$/.test(String(h.statement || '').trim()) && !Number(h.total) && !Number(h.debtor) && !Number(h.creditor);
        });
      } catch (e0) {}
      __emptyState = '<div class="note" style="white-space:normal;margin:8px 0"><b>مفيش حركات على الطرف ده في النسخة.</b> ' +
        (__onlyZeroOpening
          ? 'الملف فيه سطر «رصيد سابق» قيمته صفر، ومفيش أي فاتورة ولا دفعة ولا مرتجع — فالرصيد صفر.'
          : 'مفيش فواتير ولا دفعات ولا مرتجعات ولا رصيد افتتاحي مسجّل — فالرصيد صفر.') + '</div>';
    }
    openDrawer(party.name + ' (' + label + ')', 'كود ' + code + (last ? ' · آخر تعامل ' + fmtD(last.date) : ''),
      '<div class="chips" style="margin:6px 0 8px"><button type="button" class="chip chip-go" id="hsxStOpen">كشف حساب</button></div>' +
      head + extra + __emptyState + tabs + '<div id="hsxPartyBody" class="pc-body">' + allHtml + '</div>' + check);

    var _stb = $('hsxStOpen');
    if (_stb) _stb.onclick = function () { stOpenFor(isSup ? 'sup' : 'cust', String(party.name || '')); };
    var body = $('hsxPartyBody');
    var map = { all: allHtml, inv: invHtml, pay: payHtml, ret: retHtml };
    function wireInv() {
      Array.prototype.forEach.call(document.querySelectorAll('[data-hsx-inv]'), function (b) {
        b.onclick = function () { openInvoice(b.dataset.hsxInv, b.dataset.hsxKind); };
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-pc-tab]'), function (b) {
      b.onclick = function () {
        Array.prototype.forEach.call(document.querySelectorAll('[data-pc-tab]'), function (x) { x.classList.toggle('active', x === b); });
        if (body) { body.innerHTML = map[b.dataset.pcTab] || ''; body.scrollTop = 0; }
        wireInv();
      };
    });
    wireInv();

    var stBtn = $('pcStatement');
    if (stBtn) stBtn.onclick = function () {
      var txt = 'كشف حساب ' + label + ' · ' + party.name + '\nكود ' + code + '\nالرصيد: ' + money(closing) + '\n\n' +
        rows.slice().reverse().map(function (m) {
          return fmtD(m.date) + ' · ' + (m.type === 'invoice' ? 'فاتورة' : m.type === 'payment' ? 'دفعة' : m.type === 'return' ? 'مرتجع' : 'أول المدة') +
            (m.number && m.number !== 'سداد نقدي' ? (' رقم ' + m.number) : '') + ' · أخد ' + money(m.amount) + ' · دفع ' + money(m.paid) + ' · رصيد ' + money(m.after);
        }).join('\n');
      printVia('<div dir="rtl"><h2>' + esc(companyName()) + '</h2><pre style="white-space:pre-wrap;font-family:inherit">' + esc(txt) + '</pre></div>');
    };

  }

  /* ---------- 4) فتح فاتورة (عرض فقط) ---------- */
  function openInvoice(number, kind, opts) {
    if (!(opts && opts.noPush)) pushLevel({ level: 'invoice', number: String(number), kind: String(kind || ''), scroll: 0 });
    var wantKind = String(kind || '');
    var _wantNo = String(number == null ? '' : number).trim();
    var list = invoices().filter(function (v) {
      if (String(v.number == null ? '' : v.number).trim() !== _wantNo) return false;
      if (!wantKind) return true;
      if (wantKind === 'sale') return v.kind === 'sale' || v.kind === 'saleback';
      return v.kind === wantKind;
    });
    if (!list.length) list = invoices().filter(function (v) { return String(v.number == null ? '' : v.number).trim() === _wantNo; });
    if (opts && opts.customer_code != null) {
      var _cc = normCode(opts.customer_code);
      var _byParty = list.filter(function (v) {
        return normCode(v.customer_code) === _cc || normCode(v.supplier_code) === _cc;
      });
      if (_byParty.length) list = _byParty;
    }
    if (list.length > 1) {
      var _choices = list.map(function (v, i) {
        var party = String(v.customer_name || v.supplier_name || '').trim();
        if (!party) {
          var card = v.kind === 'purchase' || v.kind === 'purchaseback'
            ? supplierRow(v.supplier_code) : customerRow(v.customer_code);
          party = card && card.name || 'طرف غير محدد';
        }
        return '<button type="button" class="chip hsx-invoice-choice" data-choice="' + i + '" style="display:flex;width:100%;justify-content:space-between;margin:6px 0;padding:12px">' +
          '<span>' + esc(party) + '</span><span>' + esc(normDate(v.date) || 'بدون تاريخ') + ' · ' + esc(v.kind || '') + '</span></button>';
      }).join('');
      openDrawer('اختار الفاتورة رقم ' + _wantNo, 'رقم الفاتورة متكرر؛ اختر العميل الصحيح',
        '<div class="note" style="white-space:normal">لم يتم اختيار أول نتيجة تلقائيًا حتى لا تُفتح فاتورة عميل آخر.</div>' + _choices);
      var _drawer = $('hsxDrawer') || document;
      Array.prototype.forEach.call(_drawer.querySelectorAll('.hsx-invoice-choice'), function (b) {
        b.onclick = function () {
          var chosen = list[Number(b.getAttribute('data-choice'))];
          if (!chosen) return;
          openInvoice(_wantNo, chosen.kind || wantKind, {
            customer_code: chosen.customer_code != null ? chosen.customer_code : chosen.supplier_code
          });
        };
      });
      return;
    }
    if (!list.length) {
      var bh = buyHeaders().filter(function (b) { return String(b.number == null ? '' : b.number).trim() === _wantNo; })[0];
      if (!bh) {
        /* v162: بحث احتياطي في ext.sale_invoices وملف المبيعات لضمان فتح كل فاتورة */
        var _extS = (((D() || {}).ext || {}).sale_invoices || []).filter(function (s) { return s && String(s.number == null ? '' : s.number).trim() === _wantNo; })[0];
        var _sfS = ((__srcRows && __srcRows.sales) || []).filter(function (r) { return r && String(r.number == null ? '' : r.number).trim() === _wantNo; })[0];
        if (_extS || _sfS) {
          var _dt = normDate((_extS && _extS.date) || (_sfS && _sfS.date)) || NA;
          var _pName = (_sfS && _sfS.customer) || ((customerRow(_extS && _extS.customer_code) || {}).name) || '';
          var _tot = _extS ? ((num(_extS.total) || 0) - (num(_extS.discount) || 0)) : num(_sfS.total);
          var _pd = _extS ? (num(_extS.creditor) || 0) : num(_sfS.paid);
          var _rm = (_tot != null && _pd != null) ? Math.round((_tot - _pd) * 100) / 100 : null;
          var _nt = (_extS && _extS.statement) || (_sfS && _sfS.note) || '';
          openDrawer('فاتورة بيع رقم ' + _wantNo, _dt + (_pName ? (' · ' + _pName) : ''),
            docHead('فاتورة بيع رقم ' + _wantNo, _dt + (_pName ? (' · ' + _pName) : '')) +
            '<div class="ledger-box"><div class="ledger-row"><span>إجمالي الفاتورة</span><b>' + money(_tot) + '</b></div>' +
            '<div class="ledger-row"><span>المدفوع</span><b class="c-ok">' + money(_pd) + '</b></div>' +
            '<div class="ledger-row"><span>المتبقي</span><b class="' + (_rm < 0 ? 'c-ok' : 'c-bad') + '">' + money(_rm) + '</b></div></div>' +
            (_nt ? '<div class="note" style="margin-top:10px;white-space:normal"><b>بيان/ملاحظة:</b> ' + esc(_nt) + '</div>' : '') +
            '<div class="item-sub" style="margin-top:10px">تم الفتح من السجل الاحتياطي للفاتورة.</div>');
          return;
        }
        openDrawer('فاتورة ' + _wantNo, '', '<div class="empty">الفاتورة غير موجودة في النسخة النشطة.</div>'); return;
      }
      openDrawer('فاتورة توريد ' + number, (normDate(bh.date) || NA) + ' · ' + (bh.supplier_name || NA),
        docHead('فاتورة توريد رقم ' + number, (normDate(bh.date) || '') + ' · ' + (bh.supplier_name || '')) +
        '<div class="ledger-box"><div class="ledger-row"><span>إجمالي الفاتورة</span><b>' + money(bh.creditor) + '</b></div>' +
        '<div class="ledger-row"><span>المدفوع</span><b class="c-ok">' + money(bh.debtor) + '</b></div>' +
        '<div class="ledger-row"><span>الباقي</span><b class="c-bad">' + money(bh.remaining) + '</b></div></div>' +
        '<div class="item-sub" style="margin-top:10px">سطور الفاتورة غير متاحة في هذه النسخة — الرقم المعروض من رأس الفاتورة فقط.</div>');
      return;
    }
    var v = list[0];
    root.__hsxLastInv = v;
    var lines = v.lines || [];
    /* المرتجع بيفتح في نفس نافذة الفاتورة بنفس الترتيب حتى لو سطوره مش متاحة. */
    if (lines.length || docKind(v).isRet) { openInvoiceBig(v); return; }
    /* المرتجعات بتفتح بنفس الدرج والطباعة، بس بشارة نوع مختلفة وواضحة عشان
       ماتتلخبطش مع فاتورة عادية: بيع · شراء · مرتجع بيع · مرتجع شراء. */
    var __kind = String(v.kind || 'sale');
    var __isRet = (__kind === 'saleback' || __kind === 'purchaseback');
    var __badge = ({ sale: 'فاتورة بيع', purchase: 'فاتورة شراء', saleback: 'مرتجع بيع', purchaseback: 'مرتجع شراء' })[__kind] || 'فاتورة';
    var __party = String(v.customer_name || v.supplier_name || '').trim();
    if (!__party) {
      var __card = String(v.kind || '') === 'purchase' ? supplierRow(v.supplier_code) : customerRow(v.customer_code);
      __party = __card && String(__card.name || '').trim() ? String(__card.name).trim() : '';
    }
    openDrawer(__badge + ' رقم ' + number, (normDate(v.date) || NA) + (__party ? (' · ' + __party) : ''),
      docHead(__badge + ' رقم ' + number, (normDate(v.date) || '') + ((v.customer_name || v.supplier_name) ? (' · ' + (v.customer_name || v.supplier_name)) : '')) +
      balCardsHtml(invBalancePair(v)) +
      '<div class="chips" style="margin-bottom:8px"><span class="tag ' + (__isRet ? 'tag-ret' : '') + '" style="align-self:center">' + esc(__badge) + '</span>' +
      '<button type="button" class="chip" id="hsxInvPrint">طباعة ' + (__isRet ? 'المرتجع' : 'الفاتورة') + '</button></div>' +
      '<div class="ledger-box"><div class="ledger-row"><span>إجمالي الفاتورة</span><b>' + money(v.total) + '</b></div>' +
      /* في فاتورة الشراء: creditor = قيمة الفاتورة و debtor = المدفوع (العكس في البيع). */
      (function () {
        var isBuy = String(v.kind || '') === 'purchase' || String(v.kind || '') === 'purchaseback';
        var paid = isBuy ? num(v.debtor) : num(v.creditor);
        var total = isBuy ? num(v.creditor != null ? v.creditor : v.total) : num(v.total);
        return '<div class="ledger-row"><span>المدفوع</span><b class="c-ok">' + money(paid) + '</b></div>' +
          '<div class="ledger-row"><span>المتبقي</span><b class="c-bad">' + money(total !== null && paid !== null ? total - paid : null) + '</b></div></div>';
      })() +
      (function () {
        var st = String(v.statement || v.type_label || '').trim();
        if (!st || /^فاتورة (بيع|شراء) رقم/.test(st)) return '';
        return '<div class="note" style="margin-top:10px;white-space:normal"><b>بيان الفاتورة:</b> ' + esc(st) + '</div>';
      })() +
      (function () {
        /* ملاحظة الفاتورة: من الباك أولًا ثم ملف المبيعات بمفتاح الفاتورة والطرف. */
        var nt = noteOfInvoice(v);
        if (!nt) return '';
        return '<div class="note" style="margin-top:10px;white-space:normal"><b>ملاحظة الفاتورة:</b> ' + esc(nt) + '</div>';
      })() +
      (lines.length ? '<div class="hsx-tbl-wrap" style="margin-top:12px"><table class="hsx-tbl' + (__isRet ? ' hsx-tbl-ret' : '') + '">' +
        '<thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>الوحدة</th><th>عدد</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>' +
        lines.map(function (l, i) {
          var q = num(l.qty), pr = num(l.price);
          var qb = num(l.qty_base);
          var cnt = (qb !== null && q !== null && q > 0 && qb > q) ? (Math.round((qb / q) * 1000) / 1000) : null;
          var tot = num(l.total);
          if (tot === null && q !== null && pr !== null) tot = q * pr;
          return '<tr><td class="hsx-td-n">' + (i + 1) + '</td>' +
            '<td>' + esc(l.item_name || l.item_code || '') + '</td>' +
            '<td class="hsx-td-n">' + (q === null ? 'غير متاح' : money(q)) + '</td>' +
            '<td>' + esc(l.unit || 'غير متاح') + '</td>' +
            '<td class="hsx-td-n">' + (cnt === null ? 'غير متاح' : money(cnt)) + '</td>' +
            '<td class="hsx-td-n">' + (pr === null ? 'غير متاح' : money(pr)) + '</td>' +
            '<td class="hsx-td-n">' + (tot === null ? 'غير متاح' : money(tot)) + '</td></tr>';
        }).join('') + '</tbody></table>' +
        (lines.some(function (l) { return num(l.qty) === null || !String(l.unit || '').trim() || num(l.price) === null || (num(l.total) === null && (num(l.qty) === null || num(l.price) === null)) || num(l.qty_base) === null; })
          ? '<div class="hint" style="white-space:normal">سبب «غير متاح»: الحقل غير موجود في بيانات السطر؛ وعمود العدد يحتاج معامل تعبئة مسجلًا.</div>' : '') +
        '</div>' : '<div class="empty">سطور الأصناف غير متاحة في هذه النسخة لهذه الفاتورة' + (function () {
        var cv = null;
        try { cv = (D() && D().meta && D().meta.line_coverage) || null; } catch (e) {}
        return cv && cv.pct != null ? (' — تغطية السطور في الملف ' + cv.pct + '% (' + cv.with_lines + ' من ' + cv.invoices + ' فاتورة)') : '';
      })() + '.</div>'));
    var pb = $('hsxInvPrint');
    if (pb) pb.onclick = function () { printInvoice(v); };
  }

  /* ===== طباعة فاتورة واحدة بشكل مرتب (ترويسة + سطور + إجمالي) ===== */
  function printInvoice(v) {
    if (!v) return;
    var ki = docKind(v);
    var isBuy = ki.isBuy;
    var lines = v.lines || [];
    var title = ki.badge + ' رقم ' + String(v.number || '');
    /* الاسم من بطاقة العميل/المورد لو الفاتورة مش شايلة اسم —
       «الطرف: 1» رقم لوحده مش بيقول حاجة للمندوب ولا للعميل. */
    var partyName = String((isBuy ? v.supplier_name : v.customer_name) || '').trim();
    if (!partyName) {
      var pcard = isBuy ? supplierRow(v.supplier_code) : customerRow(v.customer_code);
      partyName = pcard && String(pcard.name || '').trim() ? String(pcard.name).trim() : '';
    }
    var party = partyName || (isBuy ? (v.supplier_code || '') : (v.customer_code || ''));
    var rows = lines.map(function (l, i) {
      var q = num(l.qty), p = num(l.price), qb = num(l.qty_base);
      var cnt = (qb !== null && q !== null && q > 0 && qb > q) ? (Math.round((qb / q) * 1000) / 1000) : null;
      var tot = num(l.total); if (tot === null && q !== null && p !== null) tot = q * p;
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(l.item_name || l.item_code || '') + '</td>' +
        '<td>' + (q == null ? 'غير متاح' : money(q)) + '</td><td>' + esc(l.unit || 'غير متاح') + '</td>' +
        '<td>' + (cnt == null ? 'غير متاح' : money(cnt)) + '</td><td>' + (p == null ? 'غير متاح' : money(p)) + '</td>' +
        '<td>' + (tot == null ? 'غير متاح' : money(tot)) + '</td></tr>';
    }).join('');
    var total = isBuy ? num(v.creditor != null ? v.creditor : v.total) : num(v.total);
    var paid = isBuy ? num(v.debtor) : num(v.creditor);
    var w = window.open('', '_blank', 'width=800,height=900');
    if (!w) { alert('المتصفح منع فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة وجرب تاني.'); return; }
    w.document.write(invoiceDocHtml(v));
    w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 300);
  }
  /* نفس مستند الفاتورة كنص HTML — بيستخدمه الاختبار لتوليد PDF، والطباعة نفسها */
  function invoiceDocHtml(v) {
    if (!v) return '';
    var ki = docKind(v);
    var isBuy = ki.isBuy;
    var lines = v.lines || [];
    var title = ki.badge + ' رقم ' + String(v.number || '');
    /* الاسم من بطاقة العميل/المورد لو الفاتورة مش شايلة اسم —
       «الطرف: 1» رقم لوحده مش بيقول حاجة للمندوب ولا للعميل. */
    var partyName = String((isBuy ? v.supplier_name : v.customer_name) || '').trim();
    if (!partyName) {
      var pcard = isBuy ? supplierRow(v.supplier_code) : customerRow(v.customer_code);
      partyName = pcard && String(pcard.name || '').trim() ? String(pcard.name).trim() : '';
    }
    var party = partyName || (isBuy ? (v.supplier_code || '') : (v.customer_code || ''));
    var rows = lines.map(function (l, i) {
      var q = num(l.qty), p = num(l.price), qb = num(l.qty_base);
      var cnt = (qb !== null && q !== null && q > 0 && qb > q) ? (Math.round((qb / q) * 1000) / 1000) : null;
      var tot = num(l.total); if (tot === null && q !== null && p !== null) tot = q * p;
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(l.item_name || l.item_code || '') + '</td>' +
        '<td>' + (q == null ? 'غير متاح' : money(q)) + '</td><td>' + esc(l.unit || 'غير متاح') + '</td>' +
        '<td>' + (cnt == null ? 'غير متاح' : money(cnt)) + '</td><td>' + (p == null ? 'غير متاح' : money(p)) + '</td>' +
        '<td>' + (tot == null ? 'غير متاح' : money(tot)) + '</td></tr>';
    }).join('');
    var dm2 = docMoney(v);
    var total = dm2.total;
    var paid = dm2.paid;
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' +
      'body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;padding:22px;color:#111}' +
      '.h{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:14px}' +
      '.h h1{font-size:18px;margin:0}.h .m{font-size:12px;color:#444}' +
      '.meta{display:flex;flex-wrap:wrap;gap:14px;font-size:13px;margin-bottom:12px}.meta b{font-weight:700}' +
      '.note{margin:0 0 12px;padding:6px 10px;background:#fff8e1;border:1px solid #f0d58c;border-radius:6px;font-size:12.5px}' +
      'table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #cbd5e1;padding:6px;text-align:right}' +
      'th{background:#f1f5f9}td:nth-child(1){width:34px;text-align:center}' +
      '.tot{margin-top:12px;font-size:14px}.tot div{display:flex;justify-content:space-between;border-top:1px solid #e2e8f0;padding:5px 0}' +
      '.tot .big{font-weight:800;font-size:16px;border-top:2px solid #111}' +
      '.f{margin-top:16px;font-size:11px;color:#64748b}' +
      '@media print{@page{size:A4;margin:12mm}}</style></head><body>' +
      '<div class="h"><div><img src="' + logoUrl() + '" alt="' + esc(companyName()) + '" style="width:74px;height:auto;display:block;margin:0 0 6px">' +
      '<h1>' + esc(companyName()) + '</h1><div class="m">' + esc(title) + '</div></div>' +
      '<div class="m">' + esc(normDate(v.date) || '') + '</div></div>' +
      '<div class="meta"><span><b>الطرف:</b> ' + esc(party || 'غير متاح (غير مسجل في مستند المصدر)') + '</span>' +
      '<span><b>الكود:</b> ' + esc(String(isBuy ? (v.supplier_code || 'غير متاح (غير مسجل)') : (v.customer_code || 'غير متاح (غير مسجل)'))) + '</span>' +
      '<span><b>النوع:</b> ' + esc(ki.badge) + '</span>' +
      '<span><b>عدد السطور:</b> ' + lines.length + '</span>' +
      (repByNotes(v) ? '<span><b>المندوب:</b> ' + esc(repByNotes(v)) + '</span>' : '') + '</div>' +
      (rows ? '<table><thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>الوحدة</th><th>عدد</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>' + rows + '</tbody></table>'
        : '<div>سطور الأصناف غير متاحة في هذه النسخة لهذه الفاتورة.</div>') +
      (lines.some(function (l) { return num(l.qty) === null || !String(l.unit || '').trim() || num(l.price) === null || (num(l.total) === null && (num(l.qty) === null || num(l.price) === null)) || num(l.qty_base) === null; })
        ? '<div class="note">سبب «غير متاح»: الحقل غير موجود في بيانات السطر، وعمود العدد يحتاج معامل تعبئة مسجلًا.</div>' : '') +
      (lines.some(function (l) { return num(l.qty) === null || !String(l.unit || '').trim() || num(l.price) === null || (num(l.total) === null && (num(l.qty) === null || num(l.price) === null)) || num(l.qty_base) === null; })
        ? '<div class="note">سبب «غير متاح»: الحقل غير موجود في بيانات السطر، وعمود العدد يحتاج معامل تعبئة مسجلًا.</div>' : '') +
      (noteOfInvoice(v) ? '<div class="note"><b>ملاحظات:</b> ' + esc(noteOfInvoice(v)) + '</div>' : '') +
      '<div class="tot"><div><span>فاتورة</span><b>' + money(total) + '</b></div>' +
      '<div><span>سداد</span><b>' + money(paid) + '</b></div>' +
      '<div class="big"><span>' + (isBuy ? 'الباقي للمورد' : 'باقي') + '</span><b>' + money(total != null && paid != null ? total - paid : null) + '</b></div></div>' +
      /* المبلغ كتابة: سطر واحد بس، وبيختفي خالص لو الإجمالي صفر أو مش رقم. */
      (total != null && total > 0 && root.HSX_TFQ ? root.HSX_TFQ.line(total) : '') +
      (noteText(v.notes) ? '<div class="f"><b>ملاحظة:</b> ' + esc(noteText(v.notes)) + '</div>' : '') +
      '<div class="f">طُبعت من منصة الحاج سلامة · ' + esc(new Date().toLocaleString('ar-EG')) + '</div>' +
      '</body></html>';
  }

  /* ---------- 3) قوائم الأسعار من الفواتير ---------- */
  var priceMode = 'sale', priceQ = '';
  var __plSkipped = {};
  function salePrices() {
    var map = {};
    __plSkipped = {};
    /* قاعدة الوحدة: السعر المعروض للوحدة الصغرى. أي سطر مسجل بسعر الكرتونة
       بيتقسم على معامل التعبئة، والوحدة بتبقى الوحدة الصغرى — عشان الأصناف
       اللي بتتباع بالكرتونة والقطعة تتحسب على نفس الأساس. */
    var cardByCode = {};
    try {
      var ip = (ext() && Array.isArray(ext().item_prices)) ? ext().item_prices : [];
      ip.forEach(function (c) { if (c && c.code != null) cardByCode[normCode(c.code)] = c; });
    } catch (e) { }
    invoices().forEach(function (v) {
      if (!v || (v.kind && v.kind !== 'sale')) return;
      /* v266: صفوف افتتاحية أو «سداد نقدي» أو مرتجع مش أصناف بيع — ممنوع تدخل قائمة الأسعار. */
      if (v.is_opening_row || String(v.statement || '').trim() === 'سداد نقدي') return;
      try { if (v.is_return || (typeof isReturnDoc === 'function' && isReturnDoc(v))) return; } catch (eR) {}
      (v.lines || []).forEach(function (l) {
        var code = normCode(l.item_code), unit = String(l.unit || '').trim() || NA;
        /* وحدة رقمية بحتة (زي «1» أو «40») مش وحدة — السطر بيتشال. */
        if (/^[0-9]+(?:[.,][0-9]+)?$/.test(String(l.unit || '').trim())) return;
        if (!String(l.unit || '').trim()) unit = NA;
        var price = num(l.price);
        var card = cardByCode[code];
        if (card && Number(card.pack) > 1 && card.unit2 && arNorm(unit) === arNorm(card.unit2)) {
          price = price / Number(card.pack);
          unit = String(card.unit1 || '').trim() || unit;
        }
        /* السعر الصفر أو السالب مش سعر: مبيتوزّعش ومش بيكسب. */
        if (!code || price === null || price <= 0) return;
        /* v247 (قرار المالك): سطور التسوية مش أصناف بيع — بتتستبعد من قائمة الأسعار. */
        var __nm0 = arNorm(String(l.item_name || ''));
        if (/^(قديم|بضاعه|سابق)$/.test(__nm0) || /تسويه/.test(__nm0) || /فرق حساب/.test(__nm0)) { __plSkipped[__nm0] = (__plSkipped[__nm0] || 0) + 1; return; }
        /* v247: توحيد تفصيل الوحدات المكرر (كرتونه/كرتونة · الكيلو/كيلو). */
        var __un = arNorm(unit);
        if (/^ال?كرتون/.test(__un)) unit = 'كرتونه';
        else if (/^ال?كيلو$/.test(__un)) unit = 'كيلو';
        var k = code + '|' + unit;
        var it = map[k] || (map[k] = { code: code, name: l.item_name || code, unit: unit, prices: {}, count: 0, last: null, lastNumber: null, lastPrice: null });
        var pk = String(Math.round(price * 100) / 100);
        it.prices[pk] = (it.prices[pk] || 0) + 1;
        it.count++;
        var d = normDate(v.date);
        if (!it.last || d > it.last) { it.last = d; it.lastNumber = v.number; it.lastPrice = price; }
      });
    });
    return Object.keys(map).map(function (k) {
      var it = map[k];
      /* v245 (قرار المالك): سعر البيع = أعلى سعر بيع اتسجل في أي فاتورة، بعد توحيد
         الوحدة (سعر الكرتونة بيتقسم على معامل التعبئة فيبقى على الوحدة الصغرى).
         قبل كده كان بياخد السعر الأكثر تكرارًا، وده مش قرار المالك. */
      var best = null, bestN = 0, distinct = 0, tie = false;
      Object.keys(it.prices).forEach(function (p) {
        distinct++;
        var n = it.prices[p], val = num(p);
        if (val == null) return;
        if (best == null || val > best + 0.0005) { best = val; bestN = n; tie = false; }
        else if (Math.abs(val - best) <= 0.0005) { bestN += n; tie = true; }
      });
      /* سعر البطاقة حد أدنى: القائمة بتتبعت للعميل، فمينفعش يقل عن سعر الصنف المسجل. */
      var card = cardByCode[it.code], fromCard = false;
      var cardP = card ? num(card.sell_piece) : null;
      if (cardP != null && cardP > 0 && (best == null || cardP > best + 0.0005)) { best = cardP; fromCard = true; }
      return { code: it.code, name: it.name, unit: it.unit, price: best, hits: bestN, distinct: distinct, tie: tie, count: it.count, last: it.last, number: it.lastNumber, cardPrice: cardP, fromCard: fromCard };
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
  }
  /* سعر آخر فاتورة شراء لكل صنف (الأحدث بالتاريخ) — من سطر الفاتورة نفسه. */
  var __lastBuy = null;
  function lastBuyMap() {
    var __data = D() || {}, __invoices = __data.invoices || [], __future = __data.futureInvoices || [];
    if (__lastBuy && __lastBuy.__for === __data && __lastBuy.__invoices === __invoices && __lastBuy.__future === __future) return __lastBuy;
    var map = {};
    var invs = __invoices.concat(__future);
    invs.forEach(function (v) {
      if (!v || String(v.kind) !== 'purchase') return;
      var d = normDate(v.date) || '';
      (v.lines || []).forEach(function (l) {
        /* v169.1: سطر مرتجع مش فاتورة شراء — ميبقاش «آخر سعر شراء». */
        if (l && l.is_return) return;
        var code = normCode(l.item_code), price = num(l.price);
        if (!code || price === null || price <= 0) return;
        var unit = String(l.unit || '').trim() || NA;
        var k = code + '|' + unit;
        var cur = map[k];
        if (!cur || (d && d > (cur.date || ''))) {
          map[k] = { code: code, name: l.item_name || code, unit: unit, price: price, date: d, number: String(v.number || ''), supplier: String(v.supplier_name || ''), supplier_code: String(v.supplier_code || '') };
        }
      });
    });
    map.__for = __data; map.__invoices = __invoices; map.__future = __future;
    __lastBuy = map;
    return map;
  }
  function buyPrices() {
    var map = {};
    var heads = {}, __pHead = {};
    buyHeaders().forEach(function (b) {
      heads[String(b.number)] = b;
      if (isPurchaseDocument(b)) __pHead[String(b.number)] = 1;
    });
    buyLines().forEach(function (l) {
      /* v197: سطر مش تابع لرأس فاتورة شراء = يتيم → ممنوع يدخل قائمة أسعار الشراء. */
      if (!__pHead[String(l.number == null ? '' : l.number)]) return;
      /* v266: المرتجعات وحركات المشتريات المستبعدة مش أسعار شراء. */
      if (l && l.is_return) return;
      try { if (root.HSX_PURCH_EXCL && root.HSX_PURCH_EXCL.hit(l)) return; } catch (eX) {}
      var code = normCode(l.item_code || l.code), price = num(l.price);
      /* السعر الصفر أو السالب مش سعر شراء. */
      if (!code || price === null || !(Number(price) > 0)) return;
      var unit = String(l.unit || l.unit_code || '').trim() || NA;
      if (!String(l.unit || l.unit_code || '').trim()) unit = NA;
      /* v266: توحيد رسم الوحدة (كرتونه/كرتونة · الكيلو/كيلو) عشان السعر مايتفرقش على مفتاحين. */
      unit = normUnitKey(unit);
      if (!unit) return;
      var d = normDate(l.date), num2 = String(l.number || '');
      var k = code + '|' + unit;
      var it = map[k];
      if (!it) { map[k] = { code: code, name: l.item_name || l.name || code, unit: unit, price: price, date: d, number: num2 }; return; }
      /* سطر بلا تاريخ ميمسكش مكان السطر المؤرخ (كان بيقفل السعر على آخر صف غير مؤرخ). */
      var newer = it.date ? (d && d > it.date) : !!d;
      if (newer) { it.price = price; it.date = d; it.number = num2; }
    });
    return Object.keys(map).map(function (k) {
      var it = map[k];
      var h = heads[it.number] || {};
      return { code: it.code, name: it.name, unit: it.unit, price: it.price, date: it.date, number: it.number, supplier: h.supplier_name || NA };
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
  }
  /* ===== قوائم الأسعار: بطاقة الصنف + آخر سعر فعلي (بيع وشراء) =====
     عمود الوحدة في حساباتي فيه ~6% سطور مكتوب فيها سعر أو كمية بدل الوحدة،
     وأي سطر كده بيدي سعر غلط. السطور دي بتتعلّم وبتستبعد من «آخر سعر»،
     والنتيجة آخر سعر سليم مش متوسط (المتوسط بيتلوّث بأي سطر غلط). */
  var KNOWN_UNITS = ['قطعه', 'قطعة', 'كيلو', 'الكيلو', 'نصف كيلو', 'كرتونة', 'كرتونه', 'كيس', 'لفة', 'علبة', 'شيكارة', 'باكت', 'زجاجة', 'عبوة', 'جركن', 'برطمان'];
  var __priceAuditRefs = null, __priceAuditValue = null;
  function priceAudit() {
    var dRef = D(), e = ext(), L = e.invoice_lines || {}, pk = Array.isArray(e.item_packing) ? e.item_packing : [];
    var ip = Array.isArray(e.item_prices) ? e.item_prices : [];
    var refs = [dRef, e, L, pk, ip, srcFileRows('sales'), srcFileRows('purch')];
    if (__priceAuditValue && __priceAuditRefs && refs.every(function (x, i) { return x === __priceAuditRefs[i]; })) return __priceAuditValue;
    var card = {}, allowed = {};
    ip.forEach(function (x) {
      var k = String(x.code == null ? '' : x.code).trim();
      card[k] = { code: k, name: String(x.name || '').trim() || ('كود ' + k), unit1: String(x.unit1 || '').trim(), unit2: String(x.unit2 || '').trim(), pack: Number(x.pack) > 1 ? Number(x.pack) : null, sell: num(x.sell_piece), buy: num(x.buy_piece), sellCarton: num(x.sell_carton), buyCarton: num(x.buy_carton), opening: num(x.opening) };
    });
    pk.forEach(function (p) {
      if (!p || p.code == null) return;
      var k = String(p.code).trim();
      allowed[k] = [String(p.unit1 || '').trim(), String(p.unit2 || '').trim()].filter(Boolean);
    });
    /* النسخة الخفيفة (JSON) مابتحملش جدول item_prices، بتحمل items[] بس.
       من غير السطر ده قائمة الأسعار بتطلع فاضية على أي نسخة خفيفة. */
    if (!Object.keys(card).length) {
      var dd = D() || {};
      (dd.items || []).forEach(function (it) {
        if (!it) return;
        var kk = String(it.code == null ? '' : it.code).trim();
        if (!kk) return;
        card[kk] = {
          code: kk, name: String(it.name || '').trim() || ('كود ' + kk),
          unit1: String(it.unit || '').trim(), unit2: '', pack: null,
          sell: num(it.price), buy: num(it.cost), sellCarton: null, buyCarton: null, opening: num(it.qty)
        };
      });
    }
    /* فهرس الاسم → الكود: سطور فواتير الباك بتحمل الكود الداخلي للصنف (1، 2، 3…)
       مش كود الصنف اللي في الكارت (102، 103…). من غير الفهرسة بالاسم دي كل سطور
       البيع كانت بتترمي وقائمة الأسعار تقول «مباعش» لكل صنف. */
    var codeByName = {};
    Object.keys(card).forEach(function (k) { var nm0 = arNorm(card[k].name); if (nm0 && !(nm0 in codeByName)) codeByName[nm0] = k; });
    /* أسماء العملاء والموردين وأرقام الفواتير */
    var custByInv = {}, supByInv = {};
    invoices().forEach(function (v) { if (v && v.number != null) custByInv[String(v.number)] = String(v.customer_name || '').trim() || (v.customer_code != null ? ('كود ' + v.customer_code) : ''); });
    buyHeaders().forEach(function (b) { if (b && b.number != null) supByInv[String(b.number)] = String(b.supplier_name || '').trim() || (b.supplier_code != null ? ('كود ' + b.supplier_code) : ''); });
    /* قايمة الوحدات المعروفة = وحدات جدول التعبئة نفسه (unit1/unit2 لكل الأصناف)
       + الوحدات الشائعة. القايمة من البيانات مش من تخميني، عشان وحدة زي «بالة»
       أو «شيكارة» تبقى معروفة لو البرنامج نفسه بيستخدمها. */
    var globalUnits = {};
    KNOWN_UNITS.forEach(function (u) { globalUnits[u] = 1; });
    pk.forEach(function (p) {
      if (!p) return;
      [p.unit1, p.unit2].forEach(function (u) { var t = String(u == null ? '' : u).trim(); if (t) globalUnits[t] = 1; });
    });
    function unitSuspect(k, unit) {
      var u = String(unit == null ? '' : unit).trim();
      var list = allowed[k] || [];
      if (u && list.indexOf(u) !== -1) return false;
      if (u && globalUnits[u]) return false;
      /* رقم أو سعر أو كمية مكتوبة مكان الوحدة */
      if (!u) return false; /* وحدة فاضية = مش معروفة، بس مش دليل غلط */
      if (/^[\d.,\s]+$/.test(u)) return true;
      if (/^كرتونه\s*\d+/.test(u)) return false; /* «كرتونه 10 ك» = تعبئة معروفة */
      return true;
    }
    function median(a) { if (!a.length) return null; var b = a.slice().sort(function (x, y) { return x - y; }); return b[Math.floor(b.length / 2)]; }
    var usedFallback = false;
    /* النسخة الخفيفة مابتحملش invoice_lines في ext — بنبنيها من سطور الفواتير نفسها.
       **لكل مجموعة لوحدها**: قبل كده كان الشرط «الاتنين فاضيين»، فلو الشراء اتقرا
       والبيع لأ، البيع كان يفضل فاضي وقائمة الأسعار تقول «مباعش» لكل صنف
       رغم إن السطور موجودة جوه الفواتير. */
    var needSale = !(L.sale || []).length, needBuy = !(L.buy || []).length;
    if (needSale || needBuy) {
      var built = { sale: [], buy: [] };
      invoices().forEach(function (v) {
        if (!v || !Array.isArray(v.lines) || !v.lines.length) return;
        var kd = String(v.kind || 'sale');
        if (kd !== 'sale' && kd !== 'saleback' && kd !== 'purchase') return;
        v.lines.forEach(function (l) {
          if (!l) return;
          var rec = { item_code: l.item_code, price: l.price, qty: l.qty, unit: l.unit, number: v.number, date: v.date };
          if (kd === 'purchase') built.buy.push(rec); else built.sale.push(rec);
        });
      });
      if (needSale && built.sale.length) { L.sale = built.sale; usedFallback = true; }
      if (needBuy && built.buy.length) { L.buy = built.buy; usedFallback = true; }
    }
    var out = {};
    ['sale', 'buy'].forEach(function (g) {
      var lines = (L[g] || []);
      var clean = {}, suspect = {};
      lines.forEach(function (r) {
        var k = String(r.item_code == null ? '' : r.item_code).trim();
        if (!k || !card[k]) {
          var nmk = codeByName[arNorm(r.item_name || r.name || '')];
          if (nmk) k = nmk;
        }
        if (!k || !card[k]) return;
        var p = num(r.price);
        var rec = { code: k, date: normDate(r.date), number: r.number, unit: String(r.unit == null ? '' : r.unit).trim(), qty: num(r.qty), price: p, party: (g === 'sale' ? custByInv : supByInv)[String(r.number)] || '' };
        if (p === null || p <= 0) { (suspect[k] || (suspect[k] = [])).push(Object.assign({ why: 'سعر صفر أو غير مقروء' }, rec)); return; }
        if (unitSuspect(k, r.unit)) { (suspect[k] || (suspect[k] = [])).push(Object.assign({ why: 'وحدة غير معروفة: «' + rec.unit + '»' }, rec)); return; }
        (clean[k] || (clean[k] = [])).push(rec);
      });
      /* شك في السعر: الوسيط بيتحسب **جوه نفس الوحدة** — لأن الكرتونة والقطعة
         مقاييس مختلفة، ووسيط مخلوط بينهم بيعلّم السطور السليمة كلها كشاذة. */
      Object.keys(clean).forEach(function (k) {
        var byUnit = {};
        clean[k].forEach(function (x) { var u = x.unit || ''; (byUnit[u] || (byUnit[u] = [])).push(x); });
        var kept = [];
        Object.keys(byUnit).forEach(function (u) {
          var arr = byUnit[u], med = median(arr.map(function (x) { return x.price; }));
          arr.forEach(function (x) {
            if (med != null && med > 0) {
              var ratio = x.price / med;
              if (ratio > 10 || ratio < 0.1) { (suspect[k] || (suspect[k] = [])).push(Object.assign({ why: 'السعر ' + Math.round(ratio * 100) / 100 + '× وسيط نفس الوحدة' }, x)); return; }
            }
            kept.push(x);
          });
        });
        clean[k] = kept;
      });
      /* المتوسط: لو كل السطور السليمة للصنف بنفس الوحدة → موزون بالكمية.
         لو الوحدات مختلفة (كرتونة وقطعة) الوزن مش ممكن من غير تحويل، فبسيط. */
      var avg = {};
      Object.keys(clean).forEach(function (k) {
        var arr = clean[k].filter(function (x) { return x.price != null && x.price > 0; });
        if (!arr.length) { avg[k] = null; return; }
        var units = {};
        arr.forEach(function (x) { units[x.unit || ''] = 1; });
        var oneUnit = Object.keys(units).length === 1;
        var wsum = 0, qsum = 0, ok = oneUnit;
        arr.forEach(function (x) { var q = num(x.qty); if (!(q > 0)) ok = false; else { wsum += x.price * q; qsum += q; } });
        var weighted = ok && qsum > 0;
        var val = weighted ? (wsum / qsum) : (arr.reduce(function (t, x) { return t + x.price; }, 0) / arr.length);
        avg[k] = { value: Math.round(val * 10000) / 10000, lines: arr.length, weighted: weighted, unit: weighted ? (arr[0].unit || '') : '' };
      });
      out[g] = { clean: clean, suspect: suspect, avg: avg };
    });
    __priceAuditRefs = refs;
    __priceAuditValue = { card: card, sale: out.sale, buy: out.buy, fromFallback: usedFallback };
    return __priceAuditValue;
  }
  /* ===================== قائمة الأسعار — تصميم المالك المرجعي =====================
     الرأس الكحلي بالشعار والاسم والوصف، شريحة الشهر بالأحمر، خط أحمر رفيع،
     جدول بأقسام (أجبان · لحوم ودواجن · زبدة · بطاطس وخضروات · صلصات · مخبوزات · أخرى)،
     الأسعار بالأحمر العريض، صفوف مخططة، والذيل الكحلي. ونفس التخطيط في الطباعة A4. */
  var PRICE_SECTIONS = [
    { id: 'butter', name: 'زبدة', kw: ['زبدة', 'زبده', 'سمن', 'سمنه'] },
    { id: 'cheese', name: 'أجبان', kw: ['جبن', 'جبنه', 'جبنة', 'فيروز', 'موتزاريلا', 'موزاريلا', 'موزريلا', 'شيدر', 'رومي', 'رومى', 'قريش', 'براميلي', 'دمياطي', 'كيري', 'بري', 'مثلثات', 'كاسات', 'جودة', 'فيتا', 'حلوم', 'هاي تشيز', 'هاى تشيز', 'شيز', 'تشيز', 'بارميزان'] },
    { id: 'meat', name: 'لحوم ودواجن ومصنعاتها', kw: ['لحم', 'لحوم', 'كفتة', 'كفته', 'برجر', 'سجق', 'بانية', 'بانيه', 'لانشون', 'لنشو', 'بسطرمة', 'بسطرمه', 'حواوشي', 'حواوشى', 'فراخ', 'دجاج', 'كبدة', 'كبده', 'كبد', 'مفروم', 'استربس', 'ستربس', 'ستريبس', 'شيش', 'كباب', 'نقانق', 'سوسيس', 'هوت دوج', 'تركي', 'تركى', 'بيف', 'روستو', 'سلامي', 'فخدة', 'فخده', 'فليه', 'فيليه', 'فيلية', 'كلاوى', 'ورك', 'فرانك', 'فرنك', 'كولاطة', 'ديك رومي', 'سمان', 'حمام', 'جناح', 'دبوس', 'قلب', 'مصنع'] },
    { id: 'veg', name: 'بطاطس وخضروات', kw: ['بطاطس', 'بطاطا', 'بسلة', 'بسله', 'بازلاء', 'بامية', 'باميه', 'خضار', 'خضروات', 'ملوخية', 'ملوخيه', 'فاصوليا', 'سبانخ', 'ذرة', 'ذره', 'كوسة', 'كوسه', 'جزر', 'بصل', 'ثوم', 'فلفل', 'شبت', 'بقدونس', 'قرنبيط', 'بروكلي', 'طماطم', 'عصير', 'ليمون', 'ورق عنب', 'محشي'] },
    { id: 'sauce', name: 'صلصات', kw: ['كاتشب', 'مايونيز', 'صوص', 'صلصة', 'صلصه', 'مستردة', 'مسترده', 'مسطردا', 'ماسترد', 'باربكيو', 'صويا', 'خل', 'طحينة', 'طحينه', 'شطة', 'شطه', 'دريسنج', 'مخلل', 'حار'] },
    { id: 'bakery', name: 'مخبوزات', kw: ['جلاش', 'سمبوسة', 'سمبوسه', 'عجينة', 'عجينه', 'فطير', 'كنافة', 'كنافه', 'بقلاوة', 'رقاق', 'خبز', 'توست', 'بيتزا', 'بتزه', 'ميلفيه', 'كرواسون', 'بسكويت', 'كيك', 'قطايف', 'عيش', 'كريب', 'بوري', 'بورى', 'بسبوسة'] }
  ];
  /* صفوف مش أصناف: أسماء كلها أرقام/رموز، أو صفوف محاسبية داخل جدول الأصناف
     (فرق حساب · تسوية · رسوم تحويل). بتتستبعد من قائمة تُعرض على العملاء وبتتعدّ. */
  var PL_NOT_ITEM = ['فرق حساب', 'تسوية فرق', 'رسوم تحويل', 'قديم', 'بضاعة', 'مصاريف', 'خصم', 'رصيد'];
  function plIsProduct(name) {
    var t = String(name == null ? '' : name);
    if (!/[\u0621-\u064A]/.test(t)) return false;
    var n = arNorm(t);
    for (var i = 0; i < PL_NOT_ITEM.length; i++) if (n === arNorm(PL_NOT_ITEM[i])) return false;
    return true;
  }
  var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function monthLabel(iso) {
    var s = normDate(iso || '');
    var m = s.match(/^(\d{4})-(\d{2})/);
    if (!m) return AR_MONTHS[new Date().getMonth()] + ' ' + new Date().getFullYear();
    return AR_MONTHS[Number(m[2]) - 1] + ' ' + m[1];
  }
  function arNorm(t) {
    return String(t == null ? '' : t).replace(/[\u064B-\u065F\u0670]/g, '').replace(/\u0640/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function priceSectionOf(name) {
    var n = arNorm(name);
    for (var i = 0; i < PRICE_SECTIONS.length; i++) {
      var sec = PRICE_SECTIONS[i];
      for (var j = 0; j < sec.kw.length; j++) {
        if (n.indexOf(arNorm(sec.kw[j])) !== -1) return sec;
      }
    }
    return { id: 'other', name: 'أخرى', kw: [] };
  }
  function packInfo(code) {
    var e = ext(), arr = Array.isArray(e.item_packing) ? e.item_packing : [];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && String(arr[i].code) === String(code)) {
        return { pack: Number(arr[i].pack_factor) > 0 ? Number(arr[i].pack_factor) : null, unit1: String(arr[i].unit1 || '').trim(), unit2: String(arr[i].unit2 || '').trim() };
      }
    }
    return null;
  }
  /* صفوف القائمة: سعر الوحدة = متوسط سعر البيع من السطور السليمة، وإلا سعر البطاقة.
     سعر الكرتونة = سعر الوحدة × عدد الوحدات في الكرتونة. أي رقم ناقص «—». */
  var plExcluded = 0;
  var plMode = 'sale';   /* sale = أعلى سعر بيع من فواتير البيع · buy = سعر آخر فاتورة شراء */
  var plRep = '';        /* مندوب مختار في قائمة الأسعار — فاضي = كل المناديب */
  /* أسماء المناديب المتاحة للفلتر: من ملاحظات الفواتير + جدول الموظفين + كود المندوب */
  function plRepList() {
    var set = Object.create(null);
    (invoices() || []).forEach(function (v) {
      if (!v || String(v.kind) !== 'sale') return;
      var n1 = repByNotes(v); if (n1) set[n1] = 1;
      var n2 = repLabel(v.delegate_code); if (n2 && n2 !== 'بدون مندوب') set[n2] = 1;
    });
    (empList() || []).forEach(function (e) { var n = String(e.name || '').trim(); if (n) set[n] = 1; });
    /* أسماء البائعين من ملف المبيعات — هي المصدر الأدق لما الملف مرفوع */
    (srcFileRows('sales') || []).forEach(function (r) { var n = String((r && r.seller) || '').trim(); if (n) set[n] = 1; });
    return Object.keys(set).filter(function (n) { return n && !/^(undefined|null|nan)$/i.test(String(n).trim()); }).sort(function (a, b) { return a.localeCompare(b, 'ar'); });
  }
  /* أصناف المندوب: من سطور فواتير البيع بتاعته — بالاسم المطبَّع (كود السطر في الباك داخلي) */
  function plRepItems(repName) {
    if (!repName) return null;
    var set = Object.create(null);
    function addLines(v) {
      (v.lines || []).forEach(function (l) {
        var byName = arNorm(l.item_name || ''), byCode = normCode(l.item_code);
        if (byName) set['n:' + byName] = 1;
        if (byCode) set['c:' + byCode] = 1;
      });
    }
    /* ١) أرقام فواتير المندوب من ملف المبيعات → سطورها في الباك */
    var nums = Object.create(null);
    (srcFileRows('sales') || []).forEach(function (r) {
      if (!r || String(r.seller || '').trim() !== repName) return;
      var no = String(r.number || '').trim();
      if (no) nums[no] = 1;
    });
    (invoices() || []).forEach(function (v) {
      if (!v || String(v.kind) !== 'sale' || isReturnDoc(v)) return;
      var byFile = nums[String(v.number || '').trim()];
      var nm = repByNotes(v) || repLabel(v.delegate_code);
      if (byFile || nm === repName) addLines(v);
    });
    return set;
  }
  /* إحصاء البيع للصنف: أعلى سعر · آخر سعر وتاريخه · عدد المرات — جوه الوحدة الأساسية
     (أكتر وحدة اتباع بيها الصنف) عشان سعر الكرتونة مايتخلطش بسعر القطعة. */
  /* ---------- مصدر سعر البيع ----------
     الباك أولًا (سطور فواتير البيع الحقيقية)، ولو النسخة مفيهاش سطور يبقى ملف المبيعات
     (لو فيه عمود صنف وسعر)، ولو الاتنين مش موجودين بنقول «محتاج ملف المبيعات» — ممنوع
     كل صنف يطلع «مباعش» وهو مش مباع فعلاً. */
  var __plSrc = null;   /* آخر مصدر اتحسب — الشاشة بتقراه عشان تقول السعر جاي منين */
  function priceSources(a) {
    a = a || priceAudit();
    var nSaleBak = 0, nBuyBak = 0;
    Object.keys(a.sale.clean).forEach(function (k) { nSaleBak += (a.sale.clean[k] || []).length; });
    Object.keys(a.buy.clean).forEach(function (k) { nBuyBak += (a.buy.clean[k] || []).length; });
    var out = { sale: { src: 'none', map: {}, lines: 0 }, buy: { lines: nBuyBak }, saleBak: nSaleBak };
    if (nSaleBak) { out.sale = { src: 'bak', map: a.sale.clean, lines: nSaleBak }; return out; }
    var fl = srcFileLines('sales');
    if (fl.length) {
      var card = a.card, byName = {};
      Object.keys(card).forEach(function (k) { var nmx = arNorm(card[k].name); if (nmx && !(nmx in byName)) byName[nmx] = k; });
      var map = {}, used = 0, bad = {};
      fl.forEach(function (r) {
        var k = (r && r.code && card[String(r.code)]) ? String(r.code) : (r ? byName[arNorm(r.item)] : null);
        if (!k || !card[k]) { if (r) { var bn = arNorm(r.item); bad[bn] = (bad[bn] || 0) + 1; } return; }
        (map[k] || (map[k] = [])).push({ code: k, date: r.date || '', number: r.number || '', unit: r.unit || '', qty: r.qty, price: r.price, party: r.customer || '' });
        used++;
      });
      var st = srcState().sales || {};
      out.sale = { src: 'salesFile', map: map, lines: used, file: st.file || '', at: st.at || '', unmatched: Object.keys(bad).length };
    } else {
      /* ملف مرفوع بس مفيهوش سطور أصناف — نقولها صريحة بدل «محتاج ملف المبيعات». */
      var st2 = srcState().sales || {};
      out.sale = { src: 'none', map: {}, lines: 0, uploaded: !!st2.file, file: st2.file || '', at: st2.at || '' };
    }
    return out;
  }
  function saleStatFor(k, map) {
    var arr = ((map || {})[k] || []).slice();
    if (!arr.length) return null;
    var byUnit = {};
    arr.forEach(function (x) { var u = x.unit || ''; (byUnit[u] || (byUnit[u] = [])).push(x); });
    var bestU = '', bestN = -1;
    Object.keys(byUnit).forEach(function (u) { if (byUnit[u].length > bestN) { bestN = byUnit[u].length; bestU = u; } });
    var list = byUnit[bestU] || [];
    var maxP = null, lastRec = null;
    list.forEach(function (x) {
      if (maxP == null || x.price > maxP) maxP = x.price;
      if (!lastRec) { lastRec = x; return; }
      var d = String(x.date || ''), ld = String(lastRec.date || '');
      if (d > ld || (d === ld && String(x.number) > String(lastRec.number))) lastRec = x;
    });
    var lastP = lastRec ? lastRec.price : null;
    return {
      max: maxP, last: lastP, date: lastRec ? (lastRec.date || '') : '', number: lastRec ? (lastRec.number || '') : '',
      party: lastRec ? (lastRec.party || '') : '', count: list.length, unit: bestU,
      gap: (maxP != null && lastP != null) ? Math.round((maxP - lastP) * 100) / 100 : null
    };
  }
  /* v169: إحصاء آخر/أعلى سعر بيع **لكل وحدة على حدة**.
     قبل كده كان بياخد الوحدة الأكثر تكرار وبيحط سعر البطاقة (سعر الوحدة الأساسية)
     جنبها — فطلعت «كرتونه · 80» وسعر الكرتونة الحقيقي 800. */
  function saleStatsByUnit(k, map) {
    var arr = ((map || {})[k] || []);
    var out = {};
    arr.forEach(function (x) {
      var u = String(x.unit || '').trim();
      var o = out[u] || (out[u] = { unit: u, max: null, last: null, date: '', count: 0 });
      o.count++;
      if (o.max == null || x.price > o.max) o.max = x.price;
      var d = String(x.date || '');
      if (!o.date || d >= o.date) { o.last = x.price; o.date = d; }
    });
    return out;
  }
  var plOutliers = 0, __priceListRowsCache = Object.create(null);
  function invalidatePriceListRows() { __priceListRowsCache = Object.create(null); __lastBuy = null; __plDataMaxRef = null; __plDataMaxValue = ''; }
  /* v265 (طلب المالك): عدّاد الأصناف اللي سعر شرائها «غير متاح» وليه —
     عشان يعرف يكمّل الوحدة أو السعر الناقص في حساباتي بدل ما يدوّر واحد واحد. */
  function priceUnavailableStats(mode) {
    var rows = [], out = { total: 0, unavailable: 0, byReason: {}, items: [] };
    try { rows = priceListRows(mode || 'buy') || []; } catch (e) { return out; }
    out.total = rows.length;
    rows.forEach(function (r) {
      if (!r || r.unitPrice != null) return;
      out.unavailable++;
      var why = String(r.priceWarnWhy || '').trim() || 'سعر الشراء غير مسجل في بطاقة الصنف';
      out.byReason[why] = (out.byReason[why] || 0) + 1;
      if (out.items.length < 40) out.items.push({ code: String(r.code || ''), name: String(r.name || ''), why: why });
    });
    return out;
  }

  function priceListRows(mode) {
    mode = mode || plMode || 'sale';
    var __rowData = D() || {}, __rowExt = ext() || {};
    var __rowCacheRefs = [__rowData, __rowExt, __rowExt.item_prices, __rowExt.item_packing, __rowExt.invoice_lines, __rowData.items, __rowData.invoices, __rowData.futureInvoices, srcFileRows('sales'), srcFileRows('purch')];
    var __cachedRows = __priceListRowsCache[mode];
    if (__cachedRows && __rowCacheRefs.every(function (x, i) { return x === __cachedRows.refs[i]; })) { __plSrc = __cachedRows.src; plExcluded = __cachedRows.excluded; return __cachedRows.rows; }
    var a = priceAudit();
    var srcInfo = priceSources(a);
    __plSrc = srcInfo;
    var out = [];
    plExcluded = 0;
    Object.keys(a.card).forEach(function (k) {
      var c = a.card[k];
      if (!plIsProduct(c.name)) { plExcluded++; return; }
      var unitPrice = null, priceSrc = 'none', buyDate = '', buyNumber = '', buySupplier = '';
      var saleMax = null, saleLast = null, saleDate = '', saleCount = 0, saleGap = null, sold = false, saleUnit = '';
      /* v169: الوحدة اللي السعر بتاعها + آخر بيع فعلي لنفس الوحدة + راية المراجعة */
      var priceUnit = '', lastSameUnit = null, lastSameUnitDate = '', lastCarton = null, cartonWarn = false, priceWarn = false, priceWarnWhy = '';
      var invUnit = null, invCarton = null, firstSale = '';
      if (mode === 'buy') {
        /* سعر الشراء = سعر آخر فاتورة شراء (الأحدث) — مش تكلفة الكارت. */
        var lbMap = lastBuyMap(), lb = lbMap[k] || lbMap[c.code + '|' + (c.unit1 || '')] || null;
        if (!lb) { /* نفس الكود بوحدة تانية: ناخد الأحدث */ var pref = c.code + '|'; Object.keys(lbMap).forEach(function (kk) { if (kk.indexOf(pref) === 0) { var cand = lbMap[kk]; if (!lb || String(cand.date || '') > String(lb.date || '')) lb = cand; } }); }
        unitPrice = lb ? Math.round(lb.price * 100) / 100 : null;
        priceSrc = lb ? 'buyInvoice' : 'none';
        /* v169: الوحدة المعروضة = وحدة فاتورة الشراء نفسها (كرتونة تفضل كرتونة) */
        priceUnit = lb ? String(lb.unit || '').trim() : (c.unit1 || '');
        /* v265 (قرار المالك): مفيش فاتورة شراء للصنف → سعر الشراء من بطاقة الصنف
           **بوحدته زي ما هو** (زي «شك تايواني»: متسجل كرتونة يفضل كرتونة).
           مفيش تحويل ومفيش «غير متاح» إلا لو البطاقة نفسها ناقصة. */
        if (!lb) {
          var __p1 = String(c.unit1 || '').trim(), __p2 = String(c.unit2 || '').trim();
          var __pack = Number(c.pack);
          var __hasUnits = __pack > 0 && __p1 && __p2 && __p1 !== __p2;
          /* بطاقة الصنف: buy = سعر شراء الوحدة الصغرى · buyCarton = سعر شراء الكرتونة */
          var __rawBp = (c.buy != null ? c.buy : (c.cardUnitPrice != null ? c.cardUnitPrice : c.buy_piece));
          var __rawBc = (c.buyCarton != null ? c.buyCarton : (c.cardCartonPrice != null ? c.cardCartonPrice : c.buy_carton));
          var __bp = __rawBp != null && isFinite(Number(__rawBp)) && Number(__rawBp) > 0 ? Number(__rawBp) : null;
          var __bc = __rawBc != null && isFinite(Number(__rawBc)) && Number(__rawBc) > 0 ? Number(__rawBc) : null;
          if (__hasUnits) {
            if (__bp != null) { unitPrice = Math.round(__bp * 100) / 100; priceUnit = __p1; priceSrc = 'card'; }
            else if (__bc != null) { unitPrice = Math.round(__bc * 100) / 100; priceUnit = __p2; priceSrc = 'card'; }
            else { unitPrice = null; priceSrc = 'unavailable'; priceWarn = true; priceWarnWhy = 'سعر الشراء غير مسجل في بطاقة الصنف (لا قطعة ولا كرتونة)'; }
          } else {
            var __single = __bp != null ? __bp : __bc;
            if (__single != null) { unitPrice = Math.round(__single * 100) / 100; priceUnit = __p1 || __p2 || ''; priceSrc = 'card'; }
            else { unitPrice = null; priceSrc = 'unavailable'; priceWarn = true; priceWarnWhy = 'سعر الشراء غير مسجل في بطاقة الصنف'; }
          }
        }
        if (lb) {
          buyDate = lb.date; buyNumber = lb.number;
          /* اسم المورد اللي جات منه الفاتورة — من الفاتورة نفسها، وإلا من بطاقة المورد. */
          buySupplier = String(lb.supplier || '').trim();
          if (!buySupplier && lb.supplier_code) {
            var spc = supplierRow(lb.supplier_code);
            buySupplier = spc && spc.name ? String(spc.name).trim() : '';
          }
        }
      } else {
        /* v169: سعر القائمة = سعر **نفس الوحدة المعروضة** من بطاقة الصنف.
           الوحدة الأساسية (unit1) بسعرها، والكرتونة (unit2) بسعرها هي.
           وأي سعر معروض أقل من نص آخر سعر بيع فعلي لنفس الوحدة = تحذير
           ومش بيتطبع كسعر — الرقم ده بيتسلّم لعميل. */
        var st = saleStatFor(k, srcInfo.sale.map);
        var perU = saleStatsByUnit(k, srcInfo.sale.map);
        var pkRow = packInfo(k);
        var packQtyRow = (pkRow && pkRow.pack) ? pkRow.pack : (c.pack || null);
        var u1 = String(c.unit1 || (pkRow && pkRow.unit1) || '').trim();
        var u2 = String(c.unit2 || (pkRow && pkRow.unit2) || '').trim();
        var cardSell = num(c.sell);
        var cardCarton = num(c.sellCarton);
        var price1 = (cardSell != null && cardSell > 0) ? cardSell : null;
        var price2 = (cardCarton != null && cardCarton > 0) ? cardCarton
          : ((price1 != null && packQtyRow) ? Math.round(price1 * packQtyRow * 100) / 100 : null);
        var st1 = plUnitStat(perU, u1), st2 = plUnitStat(perU, u2);
        if (st) { sold = true; saleCount = st.count; saleDate = st.date; saleMax = st.max; saleLast = st.last; saleGap = st.gap; saleUnit = st.unit; }
        priceUnit = u1;
        /* v257 (قرار المالك): سعر البيع = أعلى سعر بيع في أي فاتورة بيع للوحدة نفسها،
           وسعر البطاقة بديل بس لو مفيش سطر بيع خالص. النسخة اللي قبل كده كانت
           بتعرض سعر البطاقة أولًا، فالقائمة تفضل قديمة لما الأسعار تزيد في الفواتير. */
        invUnit = (st1 && st1.max > 0) ? st1.max : null;
        invCarton = (st2 && st2.max > 0) ? st2.max : null;
        unitPrice = invUnit != null ? invUnit : price1;
        priceSrc = invUnit != null ? (srcInfo.sale.src === 'salesFile' ? 'salesFile' : 'saleLines') : (price1 != null ? 'cardPrice' : (st ? 'saleLines' : 'none'));
        if (unitPrice == null && st) { unitPrice = st.max; priceUnit = String(st.unit || '').trim(); }
        (srcInfo.sale.map[k] || []).forEach(function (x) { var d0 = String(x.date || ''); if (d0 && (!firstSale || d0 < firstSale)) firstSale = d0; });
        lastSameUnit = st1 ? st1.last : null;
        lastSameUnitDate = st1 ? st1.date : '';
        lastCarton = st2 ? st2.last : null;
        /* قاعدة الأمان: أقل من نص آخر سعر بيع فعلي لنفس الوحدة */
        if (unitPrice != null && lastSameUnit != null && lastSameUnit > 0 && unitPrice < lastSameUnit * 0.5) {
          priceWarn = true; priceWarnWhy = 'سعر الوحدة ' + (u1 || '') + ' (' + unitPrice + ') أقل من نص آخر بيع فعلي (' + lastSameUnit + ')';
        }
        if (price2 != null && lastCarton != null && lastCarton > 0 && price2 < lastCarton * 0.5) {
          cartonWarn = true;
        }
      }
      var pk = packInfo(k);
      var packQty = (pk && pk.pack) ? pk.pack : (c.pack || null);
      var cartonUnit = (pk && pk.unit2) ? pk.unit2 : (c.unit2 || 'كرتونة');
      /* v257: سعر الكرتونة = أعلى سعر كرتونة في الفواتير، وإلا سعر البطاقة، وإلا الوحدة × التعبئة. */
      var cartonPrice = (mode === 'buy')
        ? ((unitPrice != null && packQty) ? Math.round(unitPrice * packQty * 100) / 100 : null)
        : (invCarton != null ? invCarton
          : ((num(c.sellCarton) != null && num(c.sellCarton) > 0) ? num(c.sellCarton)
            : ((unitPrice != null && packQty) ? Math.round(unitPrice * packQty * 100) / 100 : null)));
      var sec = priceSectionOf(c.name);
      out.push({
        code: c.code, name: c.name, unit: (mode === 'buy' ? (priceUnit || c.unit1 || '') : (priceUnit || c.unit1 || (pk && pk.unit1) || '')), unitPrice: unitPrice,
        packQty: packQty, cartonUnit: cartonUnit, cartonPrice: cartonPrice, section: sec,
        priceSrc: priceSrc, buyDate: buyDate, buyNumber: buyNumber, buySupplier: buySupplier,
        sold: sold, saleMax: saleMax, saleLast: saleLast, saleDate: saleDate, saleCount: saleCount, saleGap: saleGap,
        fromLines: sold, lines: saleCount,
        /* v169 */
        lastSameUnit: lastSameUnit, lastSameUnitDate: lastSameUnitDate, lastCarton: lastCarton,
        priceWarn: priceWarn, priceWarnWhy: priceWarnWhy, cartonWarn: cartonWarn,
        cardPrice: (mode === 'buy' ? num(c.buy) : num(c.sell)), cardCarton: (mode === 'buy' ? num(c.buyCarton) : num(c.sellCarton)),
        cardUnitPrice: (mode === 'buy' ? num(c.buy) : num(c.sell)), cardCartonPrice: (mode === 'buy' ? num(c.buyCarton) : num(c.sellCarton)),
        firstSale: firstSale, noCard: false, priceFrom: (invUnit != null ? 'invoice' : (price1 != null ? 'card' : 'none'))
      });
    });
    /* v257: أصناف ظهرت في فواتير البيع ومش في بطاقة الأصناف — بتظهر في القائمة
       بعلامة «جديد» بدل ما تختفي، عشان المندوب يلاقي سعرها. المطابقة بالاسم
       (كود سطور الباك داخلي ومختلف عن كود البطاقة)، فأي اسم موجود في البطاقة مابيتكررش. */
    if (mode !== 'buy') {
      var __byName = {};
      Object.keys(a.card).forEach(function (k) { var nm0 = arNorm(a.card[k].name); if (nm0 && !__byName[nm0]) __byName[nm0] = k; });
      var __extra = {};
      invoices().forEach(function (v) {
        if (!v || (v.kind && v.kind !== 'sale')) return;
        (v.lines || []).forEach(function (l) {
          var nm = String(l.item_name || '').trim();
          if (!nm || !plIsProduct(nm)) return;
          if (__byName[arNorm(nm)]) return;
          var p = num(l.price);
          if (p == null || p <= 0) return;
          var o = __extra[arNorm(nm)] || (__extra[arNorm(nm)] = { name: nm, unit: String(l.unit || '').trim(), max: null, carton: null, first: '', last: '', code: normCode(l.item_code) });
          if (o.max == null || p > o.max) o.max = p;
          var d0 = normDate(v.date);
          if (d0 && (!o.first || d0 < o.first)) o.first = d0;
          if (d0 && (!o.last || d0 > o.last)) o.last = d0;
        });
      });
      Object.keys(__extra).forEach(function (nk) {
        var o = __extra[nk];
        out.push({
          code: o.code || nk, name: o.name, unit: o.unit || '', unitPrice: o.max, packQty: null, cartonUnit: 'كرتونة', cartonPrice: null,
          section: priceSectionOf(o.name), priceSrc: 'saleLines', buyDate: '', buyNumber: '', buySupplier: '',
          sold: true, saleMax: o.max, saleLast: o.max, saleDate: o.last, saleCount: null, saleGap: null, fromLines: true, lines: null,
          lastSameUnit: o.max, lastSameUnitDate: o.last, lastCarton: null,
          priceWarn: false, priceWarnWhy: '', cartonWarn: false,
          cardPrice: null, cardCarton: null, cardUnitPrice: null, cardCartonPrice: null,
          firstSale: o.first, noCard: true, priceFrom: 'invoice'
        });
      });
    }
    out.sort(function (x, y) { return String(x.name).localeCompare(String(y.name), 'ar'); });
    __priceListRowsCache[mode] = { refs: __rowCacheRefs, src: srcInfo, excluded: plExcluded, rows: out };
    return out;
  }
  /* ===================== v257: قائمة الأسعار للمندوب =====================
     قرار المالك (26/12): المندوبين ليهم إذن يكتبوا ويعدّلوا في القائمة ويعملوا
     قايمة جديدة بنفسهم. التعديل بيتحفظ باسمه ووقته على جهازه، والقائمة الرسمية
     (المحسوبة من الفواتير) مابتتغيّرش — عشان الرقم اللي بيتسلّم للعميل يفضل
     مصدره الفواتير. سجل التعديلات بيتعرض للمالك/المدير. */
  var PL_NEW_DAYS = 30;      /* أول بيع خلال آخر 30 يوم من آخر تاريخ في النسخة = جديد */
  var PL_STALE_DAYS = 90;    /* مفيش بيع خلال 90 يوم = راكد */
  var plSimple = true;       /* العرض البسيط (المندوب) هو الافتراضي */
  var plRepFilter = 'all';   /* all | new | stale */
  var plRepQ = '';
  var plRepLimit = 80;
  var plSort = 'profit';    /* name | profit | pct */
  var plEditing = '';
  var plBuild = null;        /* { id, title, rows:[{code,name,unit,u,c}] } */
  var plMineOpen = false;
  var plAuditOpen = false;

  var __plDataMaxRef = null, __plDataMaxValue = '';
  function plDataMax() {
    var __d = D() || {}, __inv = invoices();
    if (__plDataMaxRef === __inv && __plDataMaxValue) return __plDataMaxValue;
    var mx = '';
    try { __inv.forEach(function (v) { var d = normDate(v && v.date); if (d && d > mx) mx = d; }); } catch (e) {}
    __plDataMaxRef = __inv; __plDataMaxValue = mx || refDay();
    return __plDataMaxValue;
  }
  /* إحصاء الوحدة بعد توحيد الاسم: «كرتونة» و«كرتونه» وحدة واحدة. */
  function plUnitStat(perU, unit) {
    if (!unit || !perU) return null;
    var key = arNorm(unit), ks = Object.keys(perU);
    for (var i = 0; i < ks.length; i++) if (arNorm(ks[i]) === key) return perU[ks[i]];
    return null;
  }
  function plAbbr(v) {
    if (v == null || !isFinite(Number(v))) return NA;
    var n = Number(v), a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + ' مليار';
    if (a >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + ' مليون';
    if (a >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + ' ألف';
    return String(Math.round(n * 100) / 100);
  }
  /* بحث عربي بسيط: تطابق مباشر، أو كل كلمة موجودة، أو جزء من الاسم بالعامية. */
  function plMatch(q, text) {
    var nq = arNorm(q);
    if (!nq) return true;
    var nt = arNorm(text);
    if (!nt) return false;
    if (nt.indexOf(nq) !== -1) return true;
    var toks = nq.split(' ').filter(Boolean);
    if (toks.length > 1 && toks.every(function (t) { return nt.indexOf(t) !== -1; })) return true;
    return false;
  }
  function plMe() {
    var email = '', name = '';
    try { var m = HSXA.me || {}; email = String(m.email || ''); name = String(m.name || ''); } catch (e) {}
    try { if (!email && HSXA.user) email = String(HSXA.user.email || ''); } catch (e) {}
    try { if (!name && HSXA.user) name = String(HSXA.user.displayName || ''); } catch (e) {}
    var role = 'rep';
    try { role = authRole(); } catch (e) {}
    var key = (email || name || 'local').toLowerCase().replace(/[^a-z0-9@._-]+/g, '_').slice(0, 60) || 'local';
    return { key: key, name: name || email || 'مستخدم الجهاز', email: email, role: role, manager: (role === 'owner' || role === 'manager') };
  }
  function plLs(key, def) { try { var r = JSON.parse(root.localStorage.getItem(key) || 'null'); return r == null ? def : r; } catch (e) { return def; } }
  function plLsSet(key, val) { try { root.localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { try { toast('الجهاز مش قادر يحفظ التعديل — المساحة ممتلئة؟', 'error'); } catch (e2) {} return false; } }
  function plMine() { var o = plLs('hsx.pl.mine.v1.' + plMe().key, {}); return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {}; }
  function plMineSet(code, val) {
    var all = plMine();
    if (val == null) delete all[String(code)]; else all[String(code)] = val;
    return plLsSet('hsx.pl.mine.v1.' + plMe().key, all);
  }
  /* v257: سجل التعديلات بقى لكل مستخدم لوحده (hsx.pl.audit.v1.<user>).
     المالك/المدير بس هو اللي بيقرا سجلات كل المستخدمين على الجهاز. */
  function plAuditKey(who) { return 'hsx.pl.audit.v1.' + (who || plMe().key); }
  function plAuditOwn() { var a = plLs(plAuditKey(), []); return Array.isArray(a) ? a : []; }
  function plAuditAll() {
    var me = plMe();
    if (!me.manager) return plAuditOwn();
    var out = [], seen = {};
    try {
      for (var i = 0; i < root.localStorage.length; i++) {
        var k = root.localStorage.key(i);
        if (!k || k.indexOf('hsx.pl.audit.v1.') !== 0) continue;
        var arr = plLs(k, []);
        if (!Array.isArray(arr)) continue;
        arr.forEach(function (x) { if (x && !seen[String(x.at) + String(x.code) + String(x.by)]) { seen[String(x.at) + String(x.code) + String(x.by)] = 1; out.push(x); } });
      }
    } catch (e) {}
    return out.sort(function (a, b) { return Number(b.at || 0) - Number(a.at || 0); });
  }
  function plAuditAdd(rec) {
    var a = plAuditOwn();
    a.unshift(rec);
    plLsSet(plAuditKey(), a.slice(0, 300));
  }
  function plLists() { var a = plLs('hsx.pl.lists.v1.' + plMe().key, []); return Array.isArray(a) ? a : []; }
  function plListsSet(a) { return plLsSet('hsx.pl.lists.v1.' + plMe().key, Array.isArray(a) ? a : []); }
  /* سعر الصنف الفعّال: سعر المندوب لو كتبه، وإلا السعر الرسمي من الفواتير. */
  function plEff(row, knownMine) {
    var mine = (knownMine || plMine())[String(row.code)] || null;
    var u = (mine && mine.u != null && isFinite(mine.u)) ? Number(mine.u) : row.unitPrice;
    var c = (mine && mine.c != null && isFinite(mine.c)) ? Number(mine.c) : row.cartonPrice;
    return { u: u, c: c, mine: !!mine, at: mine ? Number(mine.at || 0) : 0, by: mine ? String(mine.by || '') : '' };
  }
  /* صفوف قائمة المندوب: سعر الوحدة وسعر الكرتونة + علامات جديد/راكد. */
  function plRepRows() {
    var rows = priceListRows('sale');
    var mine = plMine();
    var maxD = plDataMax();
    return rows.map(function (r) {
      var m = mine[String(r.code)] || null;
      var eff = plEff(r, mine);
      var firstD = String(r.firstSale || ''), lastD = String(r.lastSameUnitDate || '');
      var isNew = false, isStale = false;
      if (r.noCard) isNew = true;
      else if (firstD && maxD) { var a1 = daysSince(firstD, maxD); if (a1 != null && a1 <= PL_NEW_DAYS) isNew = true; }
      if (lastD && maxD) { var a2 = daysSince(lastD, maxD); if (a2 != null && a2 > PL_STALE_DAYS) isStale = true; }
      return {
        code: String(r.code), name: r.name, unit: r.unit || '', cartonUnit: r.cartonUnit || 'كرتونة',
        unitPrice: eff.u, cartonPrice: eff.c, mine: eff.mine, at: eff.at, by: eff.by,
        master: r.unitPrice, masterCarton: r.cartonPrice, card: r.cardUnitPrice, cardUnitPrice: r.cardUnitPrice, cardCartonPrice: r.cardCartonPrice,
        priceFrom: r.priceFrom, saleMax: r.saleMax, sold: !!r.sold,
        isNew: isNew, isStale: isStale, noCard: !!r.noCard, firstSale: firstD, lastSale: lastD,
        pack: r.packQty, section: r.section, warn: !!r.priceWarn
      };
    });
  }
  /* سعر الشراء لكل صنف من نفس قائمة أسعار الشراء (آخر فاتورة شراء) — مصدر واحد. */
  /* v257: سعر الشراء بيتحول لنفس وحدة سعر البيع قبل حساب الربح.
     قبل كده كان آخر سعر شراء ممكن يكون سعر كرتونة والبيع سعر قطعة،
     فالربح يطلع رقم غلط (بيع 600 − شراء 712 «كرتونة» = −112). */
  function plUnitKey(u) { return arNorm(String(u || '').trim()).replace(/\s+/g, ''); }
  function plNearPrice(value, reference) { return Number(value) > 0 && Number(reference) > 0 && Math.abs(Number(value) - Number(reference)) <= Math.max(1, Math.abs(Number(reference)) * 0.25); }
  function plBuyMap() {
    var m = {};
    try {
      priceListRows('buy').forEach(function (r) {
        if (r.unitPrice == null) return;
        var p = Number(r.unitPrice);
        if (!isFinite(p) || p <= 0) return;
        m[String(r.code)] = { price: Math.round(p * 10000) / 10000, unit: String(r.unit || '').trim(), cardPiece: Number(r.cardPrice) || 0, cardCarton: Number(r.cardCartonPrice) || 0, pack: Number(r.packQty) || 0 };
      });
    } catch (e) {}
    return m;
  }
  /* ملخص الزيادة: مقارنة سعر البيع الرسمي (من الفواتير) بسعر بطاقة الصنف
     اللي كانت النسخة القديمة بتعرضه — ده اللي المالك شافه «الأسعار زادت». */
  function plDelta(rows) {
    var up = [], down = [], same = 0, noCard = 0, withPrice = 0;
    rows.forEach(function (r) {
      if (r.unitPrice != null) withPrice++;
      var card = (r.card != null && r.card > 0) ? r.card : null;
      if (card == null) { noCard++; return; }
      if (r.unitPrice == null) return;
      var d = Math.round((r.unitPrice - card) * 100) / 100;
      if (d > 0.009) up.push({ name: r.name, from: card, to: r.unitPrice, diff: d, pct: Math.round((d / card) * 1000) / 10 });
      else if (d < -0.009) down.push({ name: r.name, from: card, to: r.unitPrice, diff: d, pct: Math.round((d / card) * 1000) / 10 });
      else same++;
    });
    up.sort(function (a, b) { return b.pct - a.pct; });
    down.sort(function (a, b) { return a.pct - b.pct; });
    return { up: up, down: down, same: same, noCard: noCard, withPrice: withPrice, total: rows.length, biggest: up[0] || null };
  }
  /* ---------- الطباعة: ورقة نضيفة بسعر الوحدة والكرتونة ---------- */
  function plSheetHtml(rows, title, opts) {
    opts = opts || {};
    var withProfit = !!opts.profit;
    var day = plDataMax();
    var body = rows.map(function (r) {
      return '<tr>' +
        '<td class="n1">' + esc(r.name) + (r.isNew ? ' <span class="plr-sheet-tag">جديد</span>' : '') + '</td>' +
        '<td class="n2">' + plMoney(r.unitPrice) + '<small>' + esc(r.unit || '') + '</small></td>' +
        '<td class="n3">' + plMoney(r.cartonPrice) + '</td>' +
        (withProfit ? '<td class="n2">' + plMoney(r.buy) + '</td>' +
          '<td class="n2">' + plMoney(r.profit) + '</td>' +
          '<td class="n2">' + (r.pct != null ? ('<bdi dir="ltr">' + r.pct + '%</bdi>') : NA) + '</td>' : '') +
        '</tr>';
    }).join('');
    var css = '<style>' +
      '@page{size:A4;margin:10mm}' +
      'body{font-family:Cairo,"Segoe UI",Tahoma,Arial,sans-serif;background:#fff;color:#111;padding:0;margin:0}' +
      '.plr-sheet{border:1px solid #d7dee8;border-radius:6px;overflow:hidden}' +
      '.plr-sheet-h{background:#16324f;color:#fff;display:flex;justify-content:space-between;align-items:center;padding:10px 14px;gap:12px}' +
      '.plr-sheet-h img{width:52px;background:#fff;border-radius:6px;padding:3px}' +
      '.plr-sheet-h b{display:block;font-size:20px;line-height:1.15}' +
      '.plr-sheet-h span{display:block;font-size:11px;opacity:.85}' +
      '.plr-sheet-h h2{margin:0 0 4px;font-size:15px}' +
      '.plr-sheet-line{height:4px;background:#c62828}' +
      '.plr-sheet table{width:100%;border-collapse:collapse;font-size:12px}' +
      'thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}' +
      'thead th{background:#16324f;color:#fff;padding:7px 8px;text-align:right;font-size:12px}' +
      'tbody td{padding:6px 8px;border-bottom:1px solid #e3e9f1;text-align:right;vertical-align:middle}' +
      'tbody tr:nth-child(even) td{background:#f4f8fd}' +
      'td.n1{font-weight:700;font-size:12.5px}td.n2,td.n3{color:#c62828;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}' +
      'td.n2 small{display:block;color:#64748b;font-weight:600;font-size:9.5px}' +
      '.plr-sheet-tag{background:#dcfce7;color:#166534;border-radius:999px;padding:1px 6px;font-size:9px;font-weight:800}' +
      '.plr-sheet-f{background:#16324f;color:#fff;display:flex;justify-content:space-between;padding:8px 14px;font-size:10px;margin-top:6px}' +
      '</style>';
    return css + '<div class="plr-sheet">' +
      '<div class="plr-sheet-h"><div style="display:flex;align-items:center;gap:10px">' +
        '<img src="' + logoUrl() + '" alt="">' +
        '<div><b>الحاج سلامة</b><span>للمجمدات</span><span>جودة .. ثقة .. أسعار مناسبة</span></div></div>' +
        '<div style="text-align:left"><h2>' + esc(title) + '</h2><span>الأسعار بالجنيه المصري · ' + esc(day) + '</span></div></div>' +
      '<div class="plr-sheet-line"></div>' +
      '<table><thead><tr><th>الصنف</th><th>سعر الوحدة</th><th>سعر الكرتونة</th>' +
        (withProfit ? '<th>الشراء</th><th>الربح</th><th>النسبة</th>' : '') +
      '</tr></thead><tbody>' + (body || '<tr><td colspan="6">مفيش أصناف.</td></tr>') + '</tbody></table>' +
      (rows.some(function (r) { return r.unitPrice == null || r.cartonPrice == null || (withProfit && (r.buy == null || r.profit == null || r.pct == null)); })
        ? '<div class="plr-sheet-f">سبب «غير متاح»: لا يوجد سعر مسجل من المصدر، أو وحدتا البيع والشراء غير متطابقتين.</div>' : '') +
      '<div class="plr-sheet-f"><span>الحاج سلامة للمجمدات</span><span>' + rows.length + ' صنف</span></div>' +
      '</div>';
  }
  function plPrintRows(rows, title, opts) {
    printVia(plSheetHtml(rows, title, opts)).then(function (ok) {
      if (ok) { try { toast('معاينة الطباعة جاهزة — اضغط «طباعة» داخل النافذة'); } catch (e) {} }
    });
  }
  function plShareText(rows, title, withProfit) {
    var out = [title, 'الحاج سلامة للمجمدات', ''];
    var n = 0;
    rows.forEach(function (r) {
      if (n >= 60) return;
      var line = r.name + ' — ' + (r.unitPrice != null ? plMoney(r.unitPrice) : 'غير متاح (لا يوجد سعر بيع مسجل)') + (r.unit ? (' / ' + r.unit) : '');
      if (r.cartonPrice != null) line += ' · كرتونة ' + plMoney(r.cartonPrice);
      if (withProfit && r.profit != null) line += ' · ربح ' + plMoney(r.profit);
      out.push(line);
      n++;
    });
    if (rows.length > 60) out.push('… و' + (rows.length - 60) + ' صنف كمان');
    return out.join('\n');
  }

  /* ---------- شاشة العرض البسيط ---------- */
  function renderPricesRep() {
    var v = ensureView('view-prices-x');
    var me = plMe();
    var all = plRepRows();
    if (!all.length && !hasBakLedgerData()) {
      v.innerHTML = '<div class="plr-head"><div class="plr-h-t">قائمة الأسعار</div><div class="plr-h-s">الأصناف والأسعار</div></div>' +
        '<div class="note note-warn" style="white-space:normal;margin:8px 0">قائمة الأسعار غير متاحة — محتاج ملف .bak لقراءة أصناف المنصة. ملف المبيعات وحده لا يحتوي كتالوج الأصناف والأسعار الكامل.</div>';
      current = 'prices'; activate('view-prices-x', 'قائمة الأسعار', 'غير متاحة بدون ملف .bak'); reapply(); return;
    }
    var d = plDelta(all);
    var newN = all.filter(function (r) { return r.isNew; }).length;
    var staleN = all.filter(function (r) { return r.isStale; }).length;
    /* المالك (26/12): الربح يظهر لكل المستخدمين — مدير ومندوب. */
    var buy = plBuyMap();
    if (buy) {
      all.forEach(function (r) {
        var b = buy[r.code], saleUnitKey = plUnitKey(r.unit), buyUnitKey = plUnitKey(b && b.unit);
        var saleCartonBasis = !!(b && Number(r.pack) > 1 && plNearPrice(r.unitPrice, r.cardCartonPrice) && !plNearPrice(r.unitPrice, r.cardUnitPrice));
        var buyPieceBasis = !!(b && Number(b.pack) > 1 && plNearPrice(b.price, b.cardPiece) && !plNearPrice(b.price, b.cardCarton));
        var basisMismatch = saleCartonBasis && buyPieceBasis;
        r.buyUnit = basisMismatch ? 'قطعة' : (b ? String(b.unit || '').trim() : '');
        r.buyUnitMismatch = !!(b && (!saleUnitKey || !buyUnitKey || saleUnitKey !== buyUnitKey || basisMismatch));
        r.buyUnitMismatchBasis = basisMismatch ? 'السعر بالكرتونة والتكلفة بالقطعة' : '';
        /* v265 (قرار المالك): سعر الشراء يظهر **بوحدته زي ما هو** حتى لو الوحدة
           مختلفة عن وحدة البيع (زي شك تايواني). اللي بيتوقف هو الربح والنسبة
           لأن مقارنة وحدتين مختلفتين مش حساب — وساعتها بيتكتب سبب صريح. */
        r.buy = b ? b.price : null;
        if (r.buy != null && r.unitPrice != null && !r.buyUnitMismatch) {
          r.profit = Math.round((r.unitPrice - r.buy) * 100) / 100;
          r.pct = r.buy > 0 ? Math.round((r.profit / r.buy) * 1000) / 10 : null;
          r.under = r.profit < -0.009;
          r.pctReview = (r.pct != null && Math.abs(r.pct) > 300);
        } else {
          r.profit = null; r.pct = null;
          if (r.buyUnitMismatch) r.pctReview = true;
        }
      });
    }
    var shown = all.filter(function (r) {
      if (plRepFilter === 'new' && !r.isNew) return false;
      if (plRepFilter === 'stale' && !r.isStale) return false;
      return plMatch(plRepQ, r.name) || String(r.code).indexOf(String(plRepQ).trim()) !== -1;
    });
    if (plSort === 'profit') shown.sort(function (a, b) { return (b.profit == null ? -1e15 : b.profit) - (a.profit == null ? -1e15 : a.profit); });
    else if (plSort === 'pct') shown.sort(function (a, b) {
      if (!!a.pctReview !== !!b.pctReview) return a.pctReview ? 1 : -1;   /* صفوف المراجعة آخر الترتيب */
      return (b.pct == null ? -1e15 : b.pct) - (a.pct == null ? -1e15 : a.pct);
    });
    else shown.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });

    var mineN = all.filter(function (r) { return r.mine; }).length;
    var strip =
      '<div class="plr-strip">' +
        '<button type="button" class="plr-tile' + (plRepFilter === 'all' ? ' on' : '') + '" data-plf="all"><b>' + all.length + '</b><span>صنف</span></button>' +
        '<button type="button" class="plr-tile' + (plRepFilter === 'new' ? ' on' : '') + '" data-plf="new"><b>' + newN + '</b><span>جديد</span></button>' +
        '<button type="button" class="plr-tile' + (plRepFilter === 'stale' ? ' on' : '') + '" data-plf="stale"><b>' + staleN + '</b><span>راكد</span></button>' +
      '</div>';
    var mgrLine = '';
    if (me.manager) {
      mgrLine = '<div class="plr-note">' +
        'الأسعار زادت في <b>' + d.up.length + '</b> صنف · نقصت في <b>' + d.down.length + '</b> · زي سعر البطاقة <b>' + d.same + '</b>' +
        (d.biggest ? (' · أكبرها: ' + esc(d.biggest.name) + ' من ' + plMoney(d.biggest.from) + ' لـ ' + plMoney(d.biggest.to) + ' (+<bdi dir="ltr">' + d.biggest.pct + '%</bdi>)') : '') +
        (mineN ? (' · <b>' + mineN + '</b> صنف بسعر مندوب') : '') +
        '</div>';
    }
    var pageShown = shown.slice(0, plRepLimit);
    var rowsHtml = pageShown.length ? pageShown.map(function (r) {
      var isEd = plEditing === r.code;
      var badges = (r.isNew ? '<span class="plr-badge new">جديد</span>' : '') + (r.isStale ? '<span class="plr-badge stale">راكد</span>' : '') +
        (r.pctReview ? '<span class="plr-badge stale">مراجعة</span>' : '') +
        (r.mine ? '<span class="plr-badge mine">سعري</span>' : '') + (r.under ? '<span class="plr-badge bad">أقل من الشراء</span>' : '');
      /* الأرقام اللي طلبها المالك (كرتونة · شراء · ربح) في سطر صغير — من غير
         ما نكرر اسم الوحدة لأنها مكتوبة تحت السعر. */
      var calcUnavailableWhy = r.buyUnitMismatch ? ('غير متاح — ' + (r.buyUnitMismatchBasis || ('السعر بوحدة ' + (r.unit || 'غير مسجلة') + ' والتكلفة بوحدة ' + (r.buyUnit || 'غير مسجلة')))) : (r.buy == null
        ? (r.unitPrice == null ? 'سعر الشراء وسعر البيع غير متاحين.' : 'سعر الشراء غير متاح: لا توجد فاتورة شراء صالحة.')
        : (r.unitPrice == null ? 'سعر البيع غير متاح: لا توجد فاتورة بيع أو سعر بطاقة.' : (r.buy <= 0 ? 'سعر الشراء غير صالح.' : '')));
      var meta = [];
      meta.push({ k: r.cartonUnit || 'كرتونة', v: r.cartonPrice != null ? plMoney(r.cartonPrice) : 'غير متاح', why: r.cartonPrice == null ? 'لا يوجد سعر كرتونة صالح في البطاقة أو الفواتير.' : '' });
      meta.push({ k: r.buyUnit ? ('شراء · ' + r.buyUnit) : 'شراء', v: r.buy != null ? plMoney(r.buy) : 'غير متاح', why: r.buyUnitMismatch ? calcUnavailableWhy : (r.buy == null ? 'لا توجد فاتورة شراء صالحة للصنف.' : '') });
      meta.push({ k: 'ربح', v: r.profit != null ? plMoney(r.profit) : 'غير متاح', bad: (r.profit != null && r.profit < -0.009), why: r.profit == null ? calcUnavailableWhy : '' });
      meta.push({ k: 'نسبة', v: r.pct != null ? ('<bdi dir="ltr">' + r.pct + '%</bdi>') : 'غير متاح', raw: true, why: r.pct == null ? calcUnavailableWhy : '' });
      var edit = isEd ? (
        '<div class="plr-edit" data-code="' + esc(r.code) + '">' +
          '<label>سعر الوحدة<input type="number" step="0.01" inputmode="decimal" class="plr-in" id="plU" value="' + (r.mine ? r.unitPrice : (r.unitPrice == null ? '' : r.unitPrice)) + '"></label>' +
          '<label>سعر الكرتونة<input type="number" step="0.01" inputmode="decimal" class="plr-in" id="plC" value="' + (r.mine ? (r.cartonPrice == null ? '' : r.cartonPrice) : (r.cartonPrice == null ? '' : r.cartonPrice)) + '"></label>' +
          '<div class="plr-edit-a">' +
            '<button type="button" class="plr-btn on" data-pl-save="' + esc(r.code) + '">حفظ</button>' +
            '<button type="button" class="plr-btn" data-pl-cancel="1">إلغاء</button>' +
            (r.mine ? '<button type="button" class="plr-btn ghost" data-pl-reset="' + esc(r.code) + '">رجّع السعر الرسمي</button>' : '') +
          '</div>' +
        '</div>') : '';
      return '<div class="plr-item' + (isEd ? ' editing' : '') + '">' +
        '<div class="plr-row" data-pl-open="' + esc(r.code) + '">' +
          '<div class="plr-main"><div class="plr-name">' + esc(r.name) + (badges ? (' ' + badges) : '') + '</div>' +
            '<div class="plr-meta">' + meta.map(function (m) {
              return '<span class="plr-cell' + (m.k === 'ربح' ? ' profit' : '') + (m.why ? ' unavailable' : '') + '"><i>' + esc(m.k) + '</i><b' + (m.bad ? ' class="bad"' : '') + (m.why ? ' title="' + esc(m.why) + '"' : '') + '>' + (m.raw ? m.v : esc(m.v)) + '</b>' + (m.why ? '<small class="plr-cell-why">' + esc(m.why) + '</small>' : '') + '</span>';
            }).join('') + '</div></div>' +
          '<div class="plr-right"><b class="plr-price">' + plMoney(r.unitPrice) + '</b>' +
            '<small>' + esc(r.unit || 'الوحدة') + '</small></div>' +
          '<button type="button" class="plr-pen" data-pl-edit="' + esc(r.code) + '" aria-label="تعديل السعر" title="تعديل السعر">✎</button>' +
        '</div>' + edit + '</div>';
    }).join('') : (all.length
      ? '<div class="empty">مفيش صنف مطابق' + (plRepQ ? (' لـ «' + esc(plRepQ) + '»') : '') + '.</div>'
      : '<div class="empty">قائمة الأسعار غير متاحة لأن بيانات الأصناف أو فواتير البيع غير موجودة في النسخة الحالية.</div>');

    v.innerHTML = '<div class="plr-head"><div class="plr-h-t">قائمة الأسعار</div>' +
        '<div class="plr-h-s">' + (me.manager ? 'سعر البيع والشراء والربح لكل صنف' : 'سعر الوحدة وسعر الكرتونة') + ' · ' + esc(plDataMax()) + '</div></div>' +
      strip + mgrLine +
      '<div class="plr-search"><input type="search" id="plrQ" value="' + esc(plRepQ) + '" placeholder="اكتب اسم الصنف — جبن، كفتة، بطاطس…" autocomplete="off" maxlength="60"></div>' +
      '<div class="plr-actions">' +
        '<button type="button" class="plr-btn on" id="plrNew">+ قايمة جديدة</button>' +
        '<button type="button" class="plr-btn" id="plrPrint">طباعة / PDF</button>' +
        '<button type="button" class="plr-btn" id="plrWa">واتساب</button>' +
        '<button type="button" class="plr-btn ghost" id="plrMine">قوايمي' + (plLists().length ? ' (' + plLists().length + ')' : '') + '</button>' +
        (me.manager ? '<button type="button" class="plr-btn ghost" id="plrAudit">سجل التعديلات</button>' : '') +
        '<button type="button" class="plr-btn ghost" id="plrDetailed">تفصيلي</button>' +
      '</div>' +
      '<div class="plr-hint">الربح والنسبة يظهران فقط عندما تتطابق وحدة سعر البيع مع وحدة سعر الشراء.</div>' +
      (plSort === 'pct' && shown.filter(function (r) { return r.pctReview; }).length
        ? ('<div class="plr-note">' + shown.filter(function (r) { return r.pctReview; }).length + ' صنف اتستبعدوا من ترتيب النسبة (نسبة فوق 300% أو الوحدة مختلفة بين البيع والشراء) — محتاجين مراجعة، وحاطينهم آخر القايمة بعلامة «مراجعة».</div>')
        : '') +
      ('<div class="plr-actions" style="margin-top:-4px">' +
        '<select class="plr-btn" id="plrSort" aria-label="ترتيب">' +
          '<option value="name"' + (plSort === 'name' ? ' selected' : '') + '>الاسم</option>' +
          '<option value="profit"' + (plSort === 'profit' ? ' selected' : '') + '>الأعلى ربح</option>' +
          '<option value="pct"' + (plSort === 'pct' ? ' selected' : '') + '>الأعلى نسبة</option>' +
        '</select></div>') +
      '<div class="plr-list">' + rowsHtml + '</div>' + (shown.length > pageShown.length ? '<div class="chips" style="justify-content:center;margin:10px 0"><button type="button" class="plr-btn" id="plrMore">عرض باقي الأصناف (' + (shown.length - pageShown.length) + ')</button></div>' : '');
    current = 'prices';
    activate('view-prices-x', 'قائمة الأسعار', 'سعر البيع والشراء والربح لكل صنف');
    reapply();

    var qi = v.querySelector('#plrQ');
    if (qi) qi.oninput = deb(function () { plRepQ = qi.value; plRepLimit = 80; renderPricesRep(); var n = v.querySelector('#plrQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 220);
    Array.prototype.forEach.call(v.querySelectorAll('[data-plf]'), function (b) { b.onclick = function () { plRepFilter = b.getAttribute('data-plf'); plRepLimit = 80; renderPricesRep(); }; });
    var moreRows = v.querySelector('#plrMore'); if (moreRows) moreRows.onclick = function () { plRepLimit += 80; renderPricesRep(); };
    Array.prototype.forEach.call(v.querySelectorAll('[data-pl-edit]'), function (b) {
      b.onclick = function (ev) { try { ev.stopPropagation(); } catch (e) {} plEditing = (plEditing === b.getAttribute('data-pl-edit')) ? '' : b.getAttribute('data-pl-edit'); renderPricesRep(); };
    });
    Array.prototype.forEach.call(v.querySelectorAll('[data-pl-open]'), function (b) {
      b.onclick = function () { plEditing = (plEditing === b.getAttribute('data-pl-open')) ? '' : b.getAttribute('data-pl-open'); renderPricesRep(); };
    });
    Array.prototype.forEach.call(v.querySelectorAll('[data-pl-save]'), function (b) {
      b.onclick = function () {
        var code = b.getAttribute('data-pl-save');
        var row = all.filter(function (x) { return String(x.code) === String(code); })[0] || {};
        var uEl = v.querySelector('#plU'), cEl = v.querySelector('#plC');
        var u = uEl && uEl.value !== '' ? Number(uEl.value) : null;
        var c = cEl && cEl.value !== '' ? Number(cEl.value) : null;
        if ((u != null && (!isFinite(u) || u < 0)) || (c != null && (!isFinite(c) || c < 0))) { toast('اكتب سعر صحيح', 'error'); return; }
        var me2 = plMe();
        plMineSet(code, { u: u, c: c, at: Date.now(), by: me2.name });
        plAuditAdd({ at: Date.now(), by: me2.name, role: me2.role, act: 'سعر', code: String(code), name: row.name || String(code), from: row.master, to: u, carton: c });
        plEditing = '';
        toast('اتحفظ سعرك للصنف — السعر الرسمي زي ما هو');
        renderPricesRep();
      };
    });
    Array.prototype.forEach.call(v.querySelectorAll('[data-pl-reset]'), function (b) {
      b.onclick = function () {
        var code = b.getAttribute('data-pl-reset');
        var row = all.filter(function (x) { return String(x.code) === String(code); })[0] || {};
        plMineSet(code, null);
        plAuditAdd({ at: Date.now(), by: plMe().name, role: plMe().role, act: 'رجوع', code: String(code), name: row.name || String(code), from: row.unitPrice, to: row.master });
        plEditing = '';
        toast('رجع السعر الرسمي');
        renderPricesRep();
      };
    });
    Array.prototype.forEach.call(v.querySelectorAll('[data-pl-cancel]'), function (b) { b.onclick = function () { plEditing = ''; renderPricesRep(); }; });
    var nb = v.querySelector('#plrNew'); if (nb) nb.onclick = function () { plBuild = { id: '', title: 'قائمة أسعار — ' + plMe().name, rows: [] }; plMineOpen = false; renderPrices(); };
    var pb2 = v.querySelector('#plrPrint'); if (pb2) pb2.onclick = function () { plPrintRows(shown, 'قائمة أسعار البيع', { profit: true }); };
    var wb = v.querySelector('#plrWa'); if (wb) wb.onclick = function () { shareToWhatsApp(plShareText(shown, 'قائمة أسعار البيع', true)); };
    var mb = v.querySelector('#plrMine'); if (mb) mb.onclick = function () { plMineOpen = true; plBuild = null; renderPrices(); };
    var ab = v.querySelector('#plrAudit'); if (ab) ab.onclick = function () { plAuditOpen = true; plBuild = null; renderPrices(); };
    var db = v.querySelector('#plrDetailed'); if (db) db.onclick = function () { plSimple = false; renderPrices(); };
    var so = v.querySelector('#plrSort'); if (so) so.onchange = function () { plSort = so.value; renderPricesRep(); };
  }

  /* ---------- قايمة جديدة: اقتراحات وهو بيكتب + السعر بيتعبأ لوحده ---------- */
  function plSuggest(q, limit) {
    var all = plRepRows();
    var hits = all.filter(function (r) { return plMatch(q, r.name); });
    hits.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
    return hits.slice(0, limit || 8);
  }
  function renderPlBuild() {
    var v = ensureView('view-prices-x');
    var me = plMe();
    var b = plBuild || { id: '', title: '', rows: [] };
    var total = b.rows.reduce(function (n, r) { return n + ((r.u != null) ? Number(r.u) : 0); }, 0);
    v.innerHTML = '<div class="plr-head"><div class="plr-h-t">قايمة جديدة</div><div class="plr-h-s">اكتب أول حروف من اسم الصنف — دوس عليه يتضاف والسعر بيتعبأ لوحده</div></div>' +
      '<div class="plr-actions" style="margin-bottom:8px">' +
        '<button type="button" class="plr-btn ghost" id="plbBack">رجوع للقائمة</button>' +
        '<button type="button" class="plr-btn" id="plbPrint">طباعة / PDF</button>' +
        '<button type="button" class="plr-btn" id="plbWa">واتساب</button>' +
      '</div>' +
      '<div class="plr-search"><input type="text" id="plbTitle" value="' + esc(b.title || '') + '" placeholder="اسم القايمة (مثال: قايمة أسعار العملاء)" maxlength="80"></div>' +
      '<div class="plr-search"><input type="search" id="plbQ" placeholder="اكتب اسم الصنف…" autocomplete="off" maxlength="60"></div>' +
      '<div id="plbSugg" class="plr-sugg"></div>' +
      '<div class="plr-build-list plr-list">' + (b.rows.length ? b.rows.map(function (r, i) {
        return '<div class="plr-item"><div class="plr-row">' +
          '<div class="plr-main"><div class="plr-name">' + esc(r.name) + '</div>' +
            '<div class="plr-sub"><span>' + esc(r.unit || '') + '</span>' + (r.c != null ? ('<span>كرتونة ' + plMoney(r.c) + '</span>') : '') + '</div></div>' +
          '<div class="plr-right"><input type="number" step="0.01" inputmode="decimal" class="plr-in plb-u" data-i="' + i + '" value="' + (r.u == null ? '' : r.u) + '" aria-label="سعر الوحدة"><small>سعر الوحدة</small></div>' +
          '<button type="button" class="plr-pen" data-plb-del="' + i + '" aria-label="شيل">✕</button>' +
        '</div></div>';
      }).join('') : '<div class="empty">القايمة فاضية — اكتب اسم الصنف فوق ودوس عليه.</div>') + '</div>' +
      '<div class="plr-actions plr-build-actions" style="margin-top:10px">' +
        '<button type="button" class="plr-btn on" id="plbSave">حفظ القايمة</button>' +
        '<button type="button" class="plr-btn ghost" id="plbClear">مسح الكل</button>' +
      '</div>' +
      '<div class="plr-note">' + b.rows.length + ' صنف · مجموع أسعار الوحدة ' + plMoney(total) + ' · بتتحفظ باسمك: ' + esc(me.name) + '</div>';
    current = 'prices';
    activate('view-prices-x', 'قايمة جديدة', 'اكتب الصنف والسعر بيتعبأ لوحده');
    reapply();
    var tq = v.querySelector('#plbTitle');
    if (tq) tq.oninput = function () { plBuild.title = tq.value; };
    var q = v.querySelector('#plbQ');
    var box = v.querySelector('#plbSugg');
    function drawSugg() {
      var val = q ? q.value : '';
      if (!val.trim()) { box.innerHTML = ''; return; }
      var hits = plSuggest(val, 8);
      var buyRows = Object.create(null);
      priceListRows('buy').forEach(function (x) { buyRows[String(x.code)] = x; });
      var marginCosts = Object.create(null);
      hits.forEach(function (r) {
        var purchase = buyRows[String(r.code)], cost = null;
        if (purchase && purchase.unitPrice != null && Number(purchase.unitPrice) > 0) {
          var saleUnit = arNorm(r.unit || ''), purchaseUnit = arNorm(purchase.unit || '');
          if (saleUnit && purchaseUnit === saleUnit) cost = Number(purchase.unitPrice);
          else if (saleUnit && r.pack > 1 && purchaseUnit === arNorm(r.cartonUnit || '')) cost = Number(purchase.unitPrice) / Number(r.pack);
        }
        marginCosts[String(r.code)] = cost;
      });
      box.innerHTML = hits.length ? hits.map(function (r) {
        var highestSale = r.priceFrom === 'invoice' && r.unitPrice != null ? Number(r.unitPrice) : null;
        var code = esc(r.code);
        var cost = marginCosts[String(r.code)];
        var marginPrice = (cost != null && cost > 0) ? Math.round(cost / 0.75 * 100) / 100 : null;
        return '<div class="plr-sugg-row plr-sugg-choice">' +
          '<span class="plr-sugg-n">' + esc(r.name) + ' <small>' + esc(r.unit || '') + '</small></span>' +
          '<div class="plr-sugg-options">' +
            '<button type="button" class="plr-sugg-option" data-add="' + code + '" data-method="highest" data-price="' + (highestSale == null ? '' : highestSale) + '">' +
              '<span>أعلى سعر بيع مسجل</span><b>' + (highestSale != null ? plMoney(highestSale) : 'غير متاح') + '</b></button>' +
            (marginPrice != null
              ? '<button type="button" class="plr-sugg-option" data-add="' + code + '" data-method="margin" data-cost="' + cost + '" data-margin-pct="25" data-price="' + marginPrice + '">' +
                  '<span>هامش <bdi dir="ltr"><input type="number" min="0.01" max="99.99" step="0.01" value="25" data-margin="' + code + '" aria-label="نسبة هامش الربح للصنف ' + esc(r.name) + '"> %</bdi></span>' +
                  '<b data-margin-price="' + code + '">' + plMoney(marginPrice) + '</b></button>'
            : '<div class="plr-sugg-unavailable">سعر الهامش غير متاح: تكلفة الشراء بنفس الوحدة غير موثقة</div>') +
          '</div></div>';
      }).join('') : '<div class="plr-note">مفيش صنف بالاسم ده.</div>';
      Array.prototype.forEach.call(box.querySelectorAll('[data-margin]'), function (inp) {
        inp.oninput = function () {
          var pct = Number(inp.value), cost = marginCosts[String(inp.getAttribute('data-margin'))];
          var price = (isFinite(pct) && pct > 0 && pct < 100 && cost > 0) ? Math.round(cost / (1 - pct / 100) * 100) / 100 : null;
          var out = inp.parentNode.querySelector('[data-margin-price]');
          if (out) out.textContent = price == null ? 'غير متاح (لا يوجد سعر صالح)' : plMoney(price);
          var btn = inp.closest ? inp.closest('[data-method="margin"]') : null;
          if (btn) { btn.setAttribute('data-margin-pct', String(pct)); btn.setAttribute('data-price', price == null ? '' : String(price)); }
        };
        inp.onclick = function (ev) { ev.stopPropagation(); };
      });
      Array.prototype.forEach.call(box.querySelectorAll('[data-add]'), function (btn) {
        btn.onclick = function () {
          var code = btn.getAttribute('data-add');
          var r = plRepRows().filter(function (x) { return String(x.code) === String(code); })[0];
          if (!r) return;
          if (plBuild.rows.some(function (x) { return String(x.code) === String(code); })) { toast('الصنف متضاف خلاص'); return; }
          var method = btn.getAttribute('data-method');
          var price = Number(btn.getAttribute('data-price'));
          if (!isFinite(price) || price <= 0) { toast('السعر المقترح غير متاح', 'error'); return; }
          var marginPct = method === 'margin' ? Number(btn.getAttribute('data-margin-pct') || 25) : null;
          var chosenCarton = method === 'margin' ? (r.pack ? Math.round(price * Number(r.pack) * 100) / 100 : null) : r.cartonPrice;
          plBuild.rows.push({ code: r.code, name: r.name, unit: r.unit, u: price, c: chosenCarton,
            _suggestion: { method: method, marginPct: marginPct, cost: method === 'margin' ? marginCosts[String(code)] : null, suggestedPrice: price } });
          toast('اتضاف: ' + r.name);
          renderPlBuild();
          var q2 = v.querySelector('#plbQ'); if (q2) { q2.value = ''; q2.focus(); }
        };
      });
    }
    if (q) q.oninput = deb(drawSugg, 160);
    Array.prototype.forEach.call(v.querySelectorAll('.plb-u'), function (inp) {
      inp.oninput = function () {
        var i = Number(inp.getAttribute('data-i'));
        if (plBuild.rows[i]) plBuild.rows[i].u = inp.value === '' ? null : Number(inp.value);
      };
    });
    Array.prototype.forEach.call(v.querySelectorAll('[data-plb-del]'), function (btn) {
      btn.onclick = function () { plBuild.rows.splice(Number(btn.getAttribute('data-plb-del')), 1); renderPlBuild(); };
    });
    var back = v.querySelector('#plbBack'); if (back) back.onclick = function () { plBuild = null; renderPrices(); };
    var clr = v.querySelector('#plbClear'); if (clr) clr.onclick = function () { plBuild.rows = []; renderPlBuild(); };
    var sv = v.querySelector('#plbSave');
    if (sv) sv.onclick = function () {
      var me2 = plMe();
      if (!plBuild.rows.length) { toast('القايمة فاضية', 'error'); return; }
      var title = String(plBuild.title || '').trim() || ('قايمة ' + me2.name);
      var list = { id: plBuild.id || ('L' + Date.now()), title: title, at: Date.now(), by: me2.name, rows: plBuild.rows.map(function (r) { return { code: r.code, name: r.name, unit: r.unit, u: r.u, c: r.c, _suggestion: r._suggestion || null }; }) };
      var arr = plLists();
      var i = arr.findIndex(function (x) { return x && x.id === list.id; });
      if (i >= 0) arr[i] = list; else arr.unshift(list);
      plListsSet(arr.slice(0, 40));
      plAuditAdd({ at: list.at, by: me2.name, role: me2.role, act: 'قايمة', name: title, count: list.rows.length, id: list.id });
      list.rows.forEach(function (r) {
        var s = r._suggestion;
        if (!s) return;
        plAuditAdd({ at: list.at, by: me2.name, role: me2.role,
          act: s.method === 'margin' ? ('هامش ' + s.marginPct + '%') : 'أعلى بيع',
          name: r.name, code: String(r.code), from: s.method === 'margin' ? s.cost : s.suggestedPrice, to: Number(r.u),
          cost: s.cost, marginPct: s.marginPct, suggestedPrice: s.suggestedPrice, suggestion: s.method, listId: list.id });
      });
      plBuild = { id: list.id, title: title, rows: list.rows };
      toast('اتحفظت القايمة باسمك');
      renderPlBuild();
    };
    var pp = v.querySelector('#plbPrint');
    if (pp) pp.onclick = function () {
      var rows = plBuild.rows.map(function (r) { return { name: r.name, unit: r.unit, unitPrice: r.u, cartonPrice: r.c }; });
      if (!rows.length) { toast('ضيف أصناف الأول', 'error'); return; }
      plPrintRows(rows, plBuild.title || 'قايمة أسعار', {});
    };
    var pw = v.querySelector('#plbWa');
    if (pw) pw.onclick = function () {
      var rows = plBuild.rows.map(function (r) { return { name: r.name, unit: r.unit, unitPrice: r.u, cartonPrice: r.c }; });
      if (!rows.length) { toast('ضيف أصناف الأول', 'error'); return; }
      shareToWhatsApp(plShareText(rows, plBuild.title || 'قايمة أسعار', false));
    };
  }

  /* ---------- قوايمي: القوايم المحفوظة ---------- */
  function renderPlMine() {
    var v = ensureView('view-prices-x');
    var lists = plLists();
    v.innerHTML = '<div class="plr-head"><div class="plr-h-t">قوايمي</div><div class="plr-h-s">القوايم اللي كتبتها — محفوظة على جهازك باسمك</div></div>' +
      '<div class="plr-actions" style="margin-bottom:8px">' +
        '<button type="button" class="plr-btn on" id="plmNew">+ قايمة جديدة</button>' +
        '<button type="button" class="plr-btn ghost" id="plmBack">رجوع للقائمة</button>' +
      '</div>' +
      (lists.length ? '<div class="plr-list">' + lists.map(function (l) {
        return '<div class="plr-item"><div class="plr-row">' +
          '<div class="plr-main"><div class="plr-name">' + esc(l.title) + '</div>' +
            '<div class="plr-sub"><span>' + (l.rows || []).length + ' صنف</span><span>' + esc(new Date(l.at).toLocaleString('ar-EG')) + '</span></div></div>' +
        '</div>' +
        '<div class="plr-actions">' +
          '<button type="button" class="plr-btn" data-plm-open="' + esc(l.id) + '">فتح</button>' +
          '<button type="button" class="plr-btn" data-plm-print="' + esc(l.id) + '">طباعة</button>' +
          '<button type="button" class="plr-btn" data-plm-wa="' + esc(l.id) + '">واتساب</button>' +
          '<button type="button" class="plr-btn ghost" data-plm-del="' + esc(l.id) + '">حذف</button>' +
        '</div></div>';
      }).join('') + '</div>' : '<div class="empty">مفيش قوايم محفوظة بعد. اعمل واحدة من «قايمة جديدة».</div>');
    current = 'prices';
    activate('view-prices-x', 'قوايمي', 'القوايم المحفوظة باسمك');
    reapply();
    function find(id) { return plLists().filter(function (x) { return x && String(x.id) === String(id); })[0]; }
    Array.prototype.forEach.call(v.querySelectorAll('[data-plm-open]'), function (btn) {
      btn.onclick = function () { var l = find(btn.getAttribute('data-plm-open')); if (!l) return; plBuild = { id: l.id, title: l.title, rows: (l.rows || []).slice() }; plMineOpen = false; renderPrices(); };
    });
    Array.prototype.forEach.call(v.querySelectorAll('[data-plm-print]'), function (btn) {
      btn.onclick = function () {
        var l = find(btn.getAttribute('data-plm-print')); if (!l) return;
        plPrintRows((l.rows || []).map(function (r) { return { name: r.name, unit: r.unit, unitPrice: r.u, cartonPrice: r.c }; }), l.title, {});
      };
    });
    Array.prototype.forEach.call(v.querySelectorAll('[data-plm-wa]'), function (btn) {
      btn.onclick = function () {
        var l = find(btn.getAttribute('data-plm-wa')); if (!l) return;
        shareToWhatsApp(plShareText((l.rows || []).map(function (r) { return { name: r.name, unit: r.unit, unitPrice: r.u, cartonPrice: r.c }; }), l.title, false));
      };
    });
    Array.prototype.forEach.call(v.querySelectorAll('[data-plm-del]'), function (btn) {
      btn.onclick = function () {
        var id = btn.getAttribute('data-plm-del');
        var l = find(id);
        if (!l) return;
        if (!root.confirm('تحذف «' + l.title + '»؟')) return;
        plListsSet(plLists().filter(function (x) { return String(x.id) !== String(id); }));
        toast('اتحذفت');
        renderPlMine();
      };
    });
    var nb = v.querySelector('#plmNew'); if (nb) nb.onclick = function () { plBuild = { id: '', title: 'قائمة أسعار — ' + plMe().name, rows: [] }; plMineOpen = false; renderPrices(); };
    var bk = v.querySelector('#plmBack'); if (bk) bk.onclick = function () { plMineOpen = false; renderPrices(); };
  }

  /* ---------- سجل تعديلات الأسعار (مالك/مدير) ---------- */
  function renderPlAudit() {
    var v = ensureView('view-prices-x');
    var a = plAuditAll();
    v.innerHTML = '<div class="plr-head"><div class="plr-h-t">سجل تعديلات الأسعار</div><div class="plr-h-s">مين عدّل · إمتى · الصنف · من سعر لسعر</div></div>' +
      '<div class="plr-actions" style="margin-bottom:8px"><button type="button" class="plr-btn ghost" id="plaBack">رجوع</button></div>' +
      (a.length ? '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>الوقت</th><th>اللي عدّل</th><th>النوع</th><th>الصنف</th><th>من</th><th>لـ</th></tr></thead><tbody>' +
        a.slice(0, 200).map(function (x) {
          return '<tr><td>' + esc(new Date(x.at).toLocaleString('ar-EG')) + '</td><td>' + esc(x.by || 'غير متاح (اسم المستخدم غير مسجل)') + (x.role && x.role !== 'rep' ? ' <span class="tag tag-info">' + esc(x.role) + '</span>' : '') + '</td>' +
            '<td>' + esc(x.act || '') + '</td><td>' + esc(x.name || x.code || '') + '</td><td class="n">' + (x.from != null ? plMoney(x.from) : 'غير متاح (لا يوجد سعر سابق)') + '</td><td class="n">' + (x.to != null ? plMoney(x.to) : 'غير متاح (لا يوجد سعر جديد)') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<div class="empty">مفيش تعديلات مسجّلة على الجهاز ده.</div>');
    current = 'prices';
    activate('view-prices-x', 'سجل تعديلات الأسعار', 'كل تعديل باسم صاحبه ووقته');
    reapply();
    var bk = v.querySelector('#plaBack'); if (bk) bk.onclick = function () { plAuditOpen = false; renderPrices(); };
  }

  function plMoney(v) { return (v == null || !isFinite(v)) ? NA : (Math.round(v * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
  /* «مباعش» معناها إن في بيانات مبيعات والصنف ده مش فيها. لو مفيش بيانات مبيعات خالص
     بنكتب «—» بدل ما ننسب للصنف إنه مبيعش. */
  function plHasSaleHistory() {
    var s = __plSrc && __plSrc.sale;
    return !!(s && s.src !== 'none' && Number(s.lines) > 0);
  }
  function plNoSale() {
    return plHasSaleHistory() ? '<span class="pl-none">مباعش</span>' : '<span class="pl-none">غير متاح</span>';
  }
  function priceListHtml(opts) {
    opts = opts || {};
    var mode = opts.mode || plMode || 'sale';
    var rows = opts.rows || priceListRows(mode);
    var month = monthLabel(opts.monthIso || PERIOD.to || refDay());
    var order = PRICE_SECTIONS.concat([{ id: 'other', name: 'أخرى' }]);
    var isBuy = mode === 'buy';
    /* عمود سعر الكرتونة في قائمة البيع بس، ولو أكتر من 30% من الصفوف من غيره نشيله ونقول السبب. */
    var withCarton = rows.filter(function (r) { return r.cartonPrice != null; }).length;
    /* v169: عمود سعر الكرتونة يظهر مع أي نسبة معتبرة (المالك طلب سعر الوحدة
       وسعر الكرتونة في عمودين منفصلين)، ومش بيتشال غير لو مفيش أصناف ليها كرتونة. */
    var showCarton = !isBuy && rows.length && (withCarton / rows.length) > 0.3;
    var nCols = isBuy ? 6 : (showCarton ? 8 : 6);
    var groups = {};
    rows.forEach(function (r) { (groups[r.section.id] || (groups[r.section.id] = [])).push(r); });
    var body = '';
    order.forEach(function (sec) {
      var list = groups[sec.id];
      if (!list || !list.length) return;
      body += '<tr class="pl-sec"><td colspan="' + nCols + '">' + esc(sec.name) + '</td></tr>';
      list.forEach(function (r) {
        if (isBuy) {
          body += '<tr>' +
            '<td class="pl-name">' + esc(r.name) + '</td>' +
            '<td class="pl-unit">' + esc(r.unit || 'غير مسجل') + '</td>' +
            '<td class="pl-price">' + (r.unitPrice != null ? plMoney(r.unitPrice) : '<span class="pl-none">مفيش مشتريات مربوطة</span>') + '</td>' +
            '<td class="pl-unit">' + (r.buyDate ? esc(r.buyDate) : '<span class="pl-none">مفيش شراء</span>') + '</td>' +
            '<td class="pl-unit">' + (r.buyNumber ? esc(r.buyNumber) : '<span class="pl-none">مفيش فاتورة</span>') + '</td>' +
            '<td class="pl-unit">' + (r.buySupplier ? esc(r.buySupplier) : '<span class="pl-none">بدون بائع</span>') + '</td>' +
            '</tr>';
        } else {
          /* v169: كل سعر تحت وحدته — وأي سعر أقل من نص آخر بيع فعلي لنفس الوحدة
             بيتطبع «للمراجعة» بدل ما يتطبع كسعر. */
          var priceCell = (r.unitPrice != null)
            ? (r.priceWarn ? '<span class="pl-warn">⚠ للمراجعة</span>' : plMoney(r.unitPrice))
            : plNoSale();
          var cartonCell = (r.cartonPrice != null)
            ? (r.cartonWarn ? '<span class="pl-warn">⚠ للمراجعة</span>' : plMoney(r.cartonPrice))
            : '<span class="pl-none">مفيش سعر</span>';
          body += '<tr>' +
            '<td class="pl-name">' + esc(r.name) + (r.priceWarn ? ' <span class="pl-warn">⚠</span>' : '') + '</td>' +
            '<td class="pl-unit">' + esc(r.unit || 'غير مسجل') + '</td>' +
            '<td class="pl-price">' + priceCell + '</td>' +
            '<td class="pl-price">' + (r.lastSameUnit != null ? plMoney(r.lastSameUnit) : (plHasSaleHistory() ? '<span class="pl-none">مفيش بيع</span>' : '<span class="pl-none">غير متاح</span>')) + '</td>' +
            '<td class="pl-unit">' + (r.lastSameUnitDate ? esc(r.lastSameUnitDate) : (plHasSaleHistory() ? '<span class="pl-none">مفيش بيع</span>' : '<span class="pl-none">غير متاح</span>')) + '</td>' +
            (showCarton ? '<td class="pl-price">' + cartonCell + '</td>' : '') +
            (showCarton ? '<td class="pl-price">' + (r.lastCarton != null ? plMoney(r.lastCarton) : (plHasSaleHistory() ? '<span class="pl-none">مفيش بيع</span>' : '<span class="pl-none">غير متاح</span>')) + '</td>' : '') +
            '<td class="pl-unit">' + (plHasSaleHistory() ? (r.sold ? String(r.saleCount) : '0') : 'غير متاح') + '</td>' +
            '</tr>';
        }
      });
    });
    if (!body) body = '<tr><td colspan="' + nCols + '" class="pl-empty">مفيش أصناف بأسعار في النسخة الحالية.</td></tr>';
    var head = isBuy
      ? '<th>الصنف</th><th>الوحدة</th><th>سعر آخر شراء</th><th>تاريخ آخر شراء</th><th>رقم الفاتورة</th><th>المورد</th>'
      : '<th>الصنف</th><th>الوحدة</th><th>سعر البيع</th><th>آخر بيع فعلي (نفس الوحدة)</th><th>تاريخ آخر بيع</th>' + (showCarton ? '<th>سعر الكرتونة</th><th>آخر بيع كرتونة</th>' : '') + '<th>عدد المرات</th>';
    return '<div class="pl-sheet">' +
      '<div class="pl-head">' +
        '<div class="pl-brand"><span class="pl-logo"><img src="' + logoUrl() + '" alt=""></span>' +
          '<div class="pl-brand-t"><b>الحاج سلامة</b><span>للمجمدات</span><i>جودة .. ثقة .. أسعار مناسبة</i></div></div>' +
        '<div class="pl-title"><h2>' + (isBuy ? 'قائمة أسعار الشراء' : 'قائمة أسعار البيع') + '</h2><span class="pl-pill">' + esc(month) + '</span></div>' +
      '</div>' +
      '<div class="pl-redline"></div>' +
      '<table class="pl-tbl"><thead><tr>' + head + '</tr></thead>' +
      '<tbody>' + body + '</tbody></table>' +
      '<div class="pl-foot"><span>الحاج سلامة للمجمدات</span><span>الأسعار بالجنيه المصري — ' + esc(month) + ' · ' + (isBuy ? 'سعر آخر فاتورة شراء' : 'سعر البيع المعتمد لكل صنف') + '</span></div>' +
      '</div>';
  }
  function priceListPrint() {
    var html = priceListHtml({});
    var w = window.open('', '_blank');
    if (!w) { alert('المتصفح منع فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة وجرب تاني.'); return; }
    var css = '<style>' +
      '@page{size:A4;margin:10mm}' +
      'body{margin:0;font-family:Cairo,"Segoe UI",Tahoma,Arial,sans-serif;background:#fff;color:#111}' +
      '.pl-sheet{border:1px solid #d7dee8;border-radius:6px;overflow:hidden}' +
      '.pl-head{background:#16324f;color:#fff;display:flex;justify-content:space-between;align-items:center;padding:10px 14px;gap:12px}' +
      '.pl-brand{display:flex;align-items:center;gap:10px}.pl-logo{background:#fff;border-radius:6px;padding:3px;display:inline-flex}' +
      '.pl-logo img{width:54px;height:auto;display:block}' +
      '.pl-brand-t b{display:block;font-size:22px;line-height:1.1}.pl-brand-t span{display:block;font-size:12px;opacity:.9}.pl-brand-t i{display:block;font-size:9.5px;font-style:normal;opacity:.75;margin-top:2px}' +
      '.pl-title{text-align:left}.pl-title h2{margin:0 0 6px;font-size:16px;font-weight:800}' +
      '.pl-pill{display:inline-block;background:#c62828;color:#fff;border-radius:999px;padding:3px 12px;font-size:11px;font-weight:700}' +
      '.pl-redline{height:4px;background:#c62828}' +
      'table{width:100%;border-collapse:collapse;font-size:10.5px}' +
      'thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}' +
      'thead th{background:#16324f;color:#fff;padding:6px 8px;text-align:right;font-weight:800;font-size:11px}' +
      'tbody td{padding:4px 8px;border-bottom:1px solid #e3e9f1;text-align:right}' +
      'tbody tr:nth-child(even) td{background:#f4f8fd}' +
      'tr.pl-sec td{background:#dce9f7 !important;color:#16324f;font-weight:800;font-size:11.5px;border-bottom:1px solid #b9cde4}' +
      'td.pl-price{color:#c62828;font-weight:800}td.pl-unit{color:#334155}td.pl-gap{color:#0f766e;font-weight:700}' +
      '.pl-none{color:#b45309;font-size:9.5px;font-weight:700}' +
      '.pl-warn{color:#b91c1c;font-size:9px;font-weight:800}' +
      '.pl-foot{background:#16324f;color:#fff;display:flex;justify-content:space-between;padding:8px 14px;font-size:9.5px;margin-top:6px}' +
      '.pl-empty{text-align:center;padding:16px;color:#64748b}' +
      '</style>';
    w.document.open();
    w.document.write('<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>' + (plMode === 'buy' ? 'قائمة أسعار الشراء' : 'قائمة أسعار البيع') + '</title>' + css + '</head><body>' + html + '</body></html>');
    w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) { } }, 400);
  }
  var plSection = 'all', plQ = '';
  /* سطر واحد يقول السعر جاي منين — ولو مفيش مصدر، رسالة + زرار يوديه للرفع. */
  function priceSrcBar(isBuy) {
    var S = __plSrc || {};
    var s = S.sale || { src: 'none', lines: 0 };
    if (isBuy) {
      return '';
    }
    if (s.src === 'bak' || s.src === 'salesFile') return '<div class="hint" style="white-space:normal;margin:0 0 8px">سطور التسوية (قديم · بضاعة · تسوية فرق · فرق حساب · سابق) مستبعدة من قائمة أسعار البيع — مش أصناف بيع.</div>';
    if (s.uploaded) return '<div class="note" style="white-space:normal;margin:0 0 8px"><b>ملف المبيعات «' + esc(s.file) + '» مرفوع بس مفيهوش سطور أصناف</b> — أسعار البيع بتتحسب من سطور فيها اسم الصنف والكمية والسعر، والملف ده فواتير بس. ارفع ملف فيه الأصناف، أو باك فيه سطور فواتير البيع.' +
      '<div class="chips" style="margin-top:8px"><button type="button" class="chip" id="plUploadSales">ارفع ملف المبيعات</button></div></div>';
    return '<div class="note" style="white-space:normal;margin:0 0 8px"><b>محتاج ملف المبيعات</b> — الباك اللي مرفوع مفيهوش سطور أصناف في فواتير البيع، فمفيش سعر بيع يتحسب منه. ارفع ملف المبيعات (فيه اسم الصنف والكمية والسعر) وأسعار البيع هتتحدث منه.' +
      '<div class="chips" style="margin-top:8px"><button type="button" class="chip" id="plUploadSales">ارفع ملف المبيعات</button></div></div>';
  }
  function renderPrices() {
    /* v257: العرض البسيط للمندوب هو الافتراضي، والقائمة التفصيلية تفضل موجودة بزر. */
    if (plBuild) { renderPlBuild(); return; }
    if (plMineOpen) { renderPlMine(); return; }
    if (plAuditOpen) { renderPlAudit(); return; }
    if (plSimple) { renderPricesRep(); return; }
    var v = ensureView('view-prices-x');
    var isBuy0 = plMode === 'buy';
    var rows = priceListRows(plMode);
    if (!rows.length && !hasBakLedgerData()) {
      v.innerHTML = toolbar(plMode === 'buy' ? 'قائمة أسعار الشراء' : 'قائمة أسعار البيع', 'غير متاحة بدون ملف .bak') +
        '<div class="note note-warn" style="white-space:normal">قائمة الأسعار غير متاحة — محتاج ملف .bak لقراءة أصناف المنصة، ولا توجد قائمة أصناف كاملة في ملف الإكسل الحالي.</div>';
      current = 'prices'; activate('view-prices-x', 'قائمة الأسعار', 'غير متاحة بدون ملف .bak'); reapply(); return;
    }
    var withPrice = rows.filter(function (r) { return r.unitPrice != null; }).length;
    var noPrice = rows.length - withPrice;
    var gaps = rows.filter(function (r) { return r.saleGap != null && r.saleGap > 0; }).length;
    var q = arNorm(plQ);
    var repSet = plRep ? plRepItems(plRep) : null;
    var repRows = repSet ? rows.filter(function (r) { return repSet['n:' + arNorm(r.name)] || repSet['c:' + normCode(r.code)]; }) : rows;
    if (repSet) rows = repRows;
    var shown = rows.filter(function (r) {
      if (plSection !== 'all' && r.section.id !== plSection) return false;
      return !q || arNorm(r.name).indexOf(q) !== -1 || String(r.code) === String(plQ).trim();
    });
    var counts = {};
    rows.forEach(function (r) { counts[r.section.id] = (counts[r.section.id] || 0) + 1; });
    var chips = '<button type="button" class="chip' + (plSection === 'all' ? ' active' : '') + '" data-pl-sec="all">الكل (' + rows.length + ')</button>' +
      PRICE_SECTIONS.concat([{ id: 'other', name: 'أخرى' }]).filter(function (s) { return counts[s.id]; }).map(function (s) {
        return '<button type="button" class="chip' + (plSection === s.id ? ' active' : '') + '" data-pl-sec="' + s.id + '">' + esc(s.name) + ' (' + counts[s.id] + ')</button>';
      }).join('');
    var isBuy = plMode === 'buy';
    v.innerHTML = toolbar(isBuy ? 'قائمة أسعار الشراء' : 'قائمة أسعار البيع', (isBuy ? 'سعر آخر فاتورة شراء لكل صنف' : 'سعر البيع لكل صنف (سعر البطاقة) مع آخر سعر مسجل') + ' · ' + monthLabel(PERIOD.to || refDay()) + ' · ' + periodTitle()) +
      '<div style="margin-bottom:8px">' +
        '<select class="chip" id="hsxPlMode" aria-label="نوع السعر">' +
          '<option value="sale"' + (!isBuy ? ' selected' : '') + '>أسعار البيع</option>' +
          '<option value="buy"' + (isBuy ? ' selected' : '') + '>أسعار الشراء</option>' +
        '</select>' +
      '</div>' +
      priceSrcBar(isBuy) +
      (isBuy ? (function () {
        var ps = purchLineSplit();
        if (!ps.linkedN && !ps.orphN) return '';
        return '<div class="note" style="white-space:normal;margin:0 0 8px">' +
          '<b>سعر الشراء من السطور المربوطة بفاتورة شراء بس</b> — ' + ps.linkedN + ' سطر · ' + money(ps.linkedTotal) +
          (ps.orphN ? ('<br>سطور مش مربوطة بفاتورة: ' + ps.orphN + ' سطر · ' + money(ps.orphTotal) + ' (' + ps.orphNums + ' رقم مستند) — مش داخلة في أي حساب، وأصنافها ظاهرة هنا بعلامة «مفيش مشتريات مربوطة».') : '') +
          '</div>';
      })() : '') +
      kpiRow([
        { label: 'أصناف في القائمة', value: String(rows.length), cls: 'kpi-v-big' },
        { label: isBuy ? 'ليها سعر شراء' : 'ليها سعر بيع', value: String(withPrice), sub: rows.length ? (Math.round((withPrice / rows.length) * 100) + '% من الأصناف') : '' },
        { label: isBuy ? 'مفيش مشتريات مربوطة' : ((__plSrc && __plSrc.sale && __plSrc.sale.src === 'none') ? 'من غير سعر بيع' : 'مباعش ولا مرة'), value: String(noPrice) },
        { label: isBuy ? 'أقسام' : 'سعرهم بيتلخبط', value: isBuy ? String(Object.keys(counts).length) : String(gaps), sub: isBuy ? '' : 'أعلى سعر ≠ آخر سعر' }
      ]) +
      (function () {
        var reps = plRepList();
        if (!reps.length) return '';
        return '<div class="chips" style="margin-bottom:8px;align-items:center">' +
          '<select id="plRep" aria-label="فلتر المندوب" class="chip" style="max-width:190px">' +
          '<option value="">كل المناديب</option>' +
          reps.map(function (n) { return '<option value="' + esc(n) + '"' + (n === plRep ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') +
          '</select>' +
          (plRep ? ('<button type="button" class="chip" id="plRepPrint">' + ico('printer') + 'طباعة قائمة ' + esc(plRep) + '</button>' +
            '<button type="button" class="chip" id="plRepLink">لينك للمندوب</button>') : '') +
          '</div>';
      })() +
      '<div class="chips" style="margin-bottom:8px">' +
        '<button type="button" class="chip" id="plSimpleMode">العرض البسيط</button>' +
        '<button type="button" class="chip" id="plPrint">' + ico('printer') + 'طباعة / PDF</button>' +
        '<button type="button" class="chip" id="plCsv">تصدير CSV</button>' +
        '<button type="button" class="chip chip-quiet" id="plAudit">مراجعة الأسعار (سطور الفواتير)</button>' +
      '</div>' +
      '<div class="search"><input type="search" id="plQ" value="' + esc(plQ) + '" placeholder="ابحث باسم الصنف..." autocomplete="off"><\/div>' +
      '<div class="chips" style="margin:8px 0">' + chips + '</div>' +
      priceListHtml({ rows: shown, mode: plMode }) +
      '';
    var qi = $('plQ');
    if (qi) qi.oninput = deb(function () { plQ = qi.value; renderPrices(); var n = $('plQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250);
    Array.prototype.forEach.call(v.querySelectorAll('[data-pl-sec]'), function (b) {
      b.onclick = function () { plSection = b.dataset.plSec; renderPrices(); };
    });
    var sb = v.querySelector('#plSimpleMode'); if (sb) sb.onclick = function () { plSimple = true; renderPrices(); };
    var pb = v.querySelector('#plPrint'); if (pb) pb.onclick = priceListPrint;
    var rs = v.querySelector('#plRep');
    if (rs) rs.onchange = function () { plRep = rs.value || ''; renderPrices(); };
    var rp = v.querySelector('#plRepPrint'); if (rp) rp.onclick = priceListPrint;
    var rl2 = v.querySelector('#plRepLink');
    if (rl2) rl2.onclick = function () {
      var u = location.origin + location.pathname.replace(/index\.html$/, '') + '?rep=' + encodeURIComponent(plRep);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u);
        toast('اتنسخ لينك قائمة ' + plRep);
      } catch (e) { toast('اللينك: ' + u); }
    };
    var ab = v.querySelector('#plAudit'); if (ab) ab.onclick = function () { showPricesAudit(); };
    var us = v.querySelector('#plUploadSales'); if (us) us.onclick = function () { try { focusGo('match'); } catch (e) { } };
    var cb = v.querySelector('#plCsv'); if (cb) cb.onclick = function () {
      var lines = [isBuy0
        ? ['الصنف', 'الوحدة', 'سعر آخر شراء', 'تاريخ آخر شراء', 'رقم الفاتورة', 'المورد', 'القسم'].join(',')
        : ['الصنف', 'الوحدة', 'سعر البيع', 'آخر سعر بيع', 'تاريخ آخر بيع', 'عدد المرات', 'بين أعلى وآخر سعر', 'القسم'].join(',')];
      shown.forEach(function (r) {
        var row = isBuy0
          ? [r.name, r.unit, r.unitPrice == null ? '' : r.unitPrice, r.buyDate, r.buyNumber, r.buySupplier, r.section.name]
          : [r.name, r.unit, r.saleMax == null ? '' : r.saleMax, r.saleLast == null ? '' : r.saleLast, r.saleDate, plHasSaleHistory() ? (r.sold ? r.saleCount : 0) : '', r.saleGap == null ? '' : r.saleGap, r.section.name];
        lines.push(row.map(function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }).join(','));
      });
      var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      var a2 = document.createElement('a');
      a2.href = URL.createObjectURL(blob);
      a2.download = 'قائمة-الأسعار-' + (PERIOD.to || refDay()) + '.csv';
      document.body.appendChild(a2); a2.click();
      setTimeout(function () { try { URL.revokeObjectURL(a2.href); a2.remove(); } catch (e) { } }, 800);
      toast('اتنزّل ملف CSV');
    };
    var plSel = v.querySelector('#hsxPlMode');
    if (plSel) plSel.onchange = function () { plMode = plSel.value; renderPrices(); };
    wirePeriod(v, renderPrices);
    wireToolbar(v, isBuy ? 'قائمة أسعار الشراء' : 'قائمة أسعار البيع', (isBuy ? 'آخر فاتورة شراء' : 'سعر البيع') + ' · ' + monthLabel(PERIOD.to || refDay()) + ' · ' + rows.length + ' صنف');
    current = 'prices';
    activate('view-prices-x', isBuy ? 'قائمة أسعار الشراء' : 'قائمة أسعار البيع', (isBuy ? 'سعر آخر فاتورة شراء' : 'سعر البيع من بطاقة الصنف') + ' · ' + monthLabel(PERIOD.to || refDay()));
    reapply();
  }
  function showPricesAudit() { priceAuditView(); }
  var priceQ2 = '';
  function priceAuditView() {
    var v = ensureView('view-prices-x');
    var a = priceAudit();
    var codes = Object.keys(a.card).sort(function (x, y) { return x.localeCompare(y, 'en', { numeric: true }); });
    var rows = codes.map(function (k) {
      var c = a.card[k];
      function last(g) {
        var arr = (a[g].clean[k] || []).slice().sort(function (p, q) { return String(p.date).localeCompare(String(q.date)); });
        return arr.length ? arr[arr.length - 1] : null;
      }
      var ls = last('sale'), lb = last('buy');
      return { c: c, sale: ls, buy: lb, avgSale: a.sale.avg[k], avgBuy: a.buy.avg[k], suspect: ((a.sale.suspect[k] || []).length + (a.buy.suspect[k] || []).length) };
    });
    var q = priceQ2.trim();
    var shown = rows.filter(function (r) { return !q || matchQ(q, [r.c.name, r.c.code]); }).slice(0, 150);
    var withSale = rows.filter(function (r) { return r.avgSale; }).length;
    var withBuy = rows.filter(function (r) { return r.avgBuy; }).length;
    var noSale = rows.filter(function (r) { return !r.avgSale; }).length;
    var suspTotal = rows.reduce(function (n, r) { return n + r.suspect; }, 0);
    v.innerHTML =
      '<div class="chips" style="margin-bottom:8px"><button type="button" class="chip" id="plBack">رجوع لقائمة الأسعار</button></div>' +
      '<div class="strip">' +
        '<div class="strip-item"><span>أصناف</span><b>' + rows.length + '</b></div>' +
        '<div class="strip-item"><span>ليها متوسط بيع</span><b>' + withSale + '</b></div>' +
        '<div class="strip-item"><span>ليها متوسط شراء</span><b>' + withBuy + '</b></div>' +
        '<div class="strip-item"><span>سطور مشتبهة (مستبعدة)</span><b>' + suspTotal + '</b></div>' +
      '</div>' +
      '<div class="hint" style="white-space:normal;margin-bottom:8px">سعر البطاقة من بطاقة الصنف · <b>متوسط البيع ومتوسط الشراء</b> على السطور السليمة بس (موزون بالكمية لو الوحدة واحدة، وإلا متوسط بسيط) · السطور المشتبهة (وحدة مش معروفة أو سعر بعيد 10× ) مستبعدة ومعلّمة لوحدها · وجنب كل متوسط عدد السطور اللي دخلت فيه.</div>' +
      '<div class="search"><input type="search" id="hsxPriceQ" value="' + esc(priceQ2) + '" placeholder="ابحث باسم الصنف أو الكود..." autocomplete="off"><\/div>' +
      (shown.length ? '<div class="list">' + shown.map(function (r) {
        var c = r.c;
        function diff(cardV, actualV) {
          if (cardV == null || actualV == null) return '';
          var d = Math.round((actualV - cardV) * 100) / 100;
          if (Math.abs(d) < 0.005) return ' <span class="tag tag-ok">مطابق</span>';
          var shown = (d < 0 ? '−' : '+') + money(Math.abs(d));
          return ' <span class="tag ' + (d > 0 ? 'tag-warn' : 'tag-bad') + '">بيختلف بـ ' + shown + '</span>';
        }
        return '<div class="card" style="margin-bottom:8px">' +
          '<div class="item-title" style="justify-content:space-between"><span>' + esc(c.name) + '</span><span class="item-sub">كود ' + esc(c.code) + (r.suspect ? (' · <span class="tag tag-warn">' + r.suspect + ' سطر مشتبه</span>') : '') + '</span></div>' +
          '<div class="hero-row" style="margin-top:8px;padding-top:0;border-top:0">' +
            '<div class="hero-sub"><span>بطاقة · بيع</span><b>' + money(c.sell) + '</b></div>' +
            '<div class="hero-sub"><span>بطاقة · شراء</span><b>' + money(c.buy) + '</b></div>' +
            '<div class="hero-sub"><span>متوسط البيع' + (r.avgSale ? ' (' + (r.avgSale.weighted ? 'موزون' : 'بسيط') + ' · ' + r.avgSale.lines + ' سطر)' : '') + '</span><b>' + (r.avgSale ? money(r.avgSale.value) : '<span class="c-bad">مفيش سطور سليمة</span>') + diff(c.sell, r.avgSale ? r.avgSale.value : null) + '</b></div>' +
            '<div class="hero-sub"><span>متوسط الشراء' + (r.avgBuy ? ' (' + (r.avgBuy.weighted ? 'موزون' : 'بسيط') + ' · ' + r.avgBuy.lines + ' سطر)' : '') + '</span><b>' + (r.avgBuy ? money(r.avgBuy.value) : '<span class="c-bad">مفيش سطور سليمة</span>') + diff(c.buy, r.avgBuy ? r.avgBuy.value : null) + '</b></div>' +
          '</div>' +
          '<div class="item-sub" style="white-space:normal;margin-top:6px">' +
            (r.sale ? ('آخر بيع: ' + money(r.sale.price) + ' · ' + esc(r.sale.date || NA) + ' · ' + esc(r.sale.party || NA) + ' · فاتورة ' + esc(r.sale.number || NA) + ' · ' + esc(r.sale.unit || '')) : 'مفيش سطر بيع سليم لهذا الصنف') +
            '<br>' +
            (r.buy ? ('آخر شراء: ' + money(r.buy.price) + ' · ' + esc(r.buy.date || NA) + ' · ' + esc(r.buy.party || NA) + ' · فاتورة ' + esc(r.buy.number || NA) + ' · ' + esc(r.buy.unit || '')) : 'مفيش سطر شراء سليم لهذا الصنف') +
          '</div></div>';
      }).join('') + '</div>' : '<div class="empty">' + (rows.length ? 'لا يوجد صنف مطابق للبحث.' : 'بطاقة الأصناف غير موجودة في النسخة النشطة.') + '</div>');
    var bk = v.querySelector('#plBack'); if (bk) bk.onclick = function () { renderPrices(); };
    var qi = $('hsxPriceQ');
    if (qi) qi.oninput = deb(function () { priceQ2 = qi.value; priceAuditView(); var n = $('hsxPriceQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250);
    current = 'prices';
    activate('view-prices-x', 'تدقيق الأسعار', 'بطاقة الصنف + آخر سعر بيع وشراء فعلي');
    reapply();
  }
  function renderPricesLegacy() {
    var v = ensureView('view-prices-x');
    var rows = priceMode === 'sale' ? salePrices() : buyPrices();
    var q = priceQ.trim();
    var shown = rows.filter(function (r) { return !q || matchQ(q, [r.name, r.code]); }).slice(0, 60);
    v.innerHTML =
      '<div style="margin-bottom:8px">' +
        '<select class="chip" id="hsxPriceMode" aria-label="نوع السعر">' +
          '<option value="sale"' + (priceMode === 'sale' ? ' selected' : '') + '>أسعار البيع (من الفواتير)</option>' +
          '<option value="buy"' + (priceMode === 'buy' ? ' selected' : '') + '>أسعار الشراء (آخر فاتورة)</option>' +
        '</select>' +
      '</div>' +
      '<div class="search"><input type="search" id="hsxPriceQ" value="' + esc(priceQ) + '" placeholder="ابحث باسم الصنف أو الكود..." autocomplete="off"><\/div>' +
      (shown.length ? '<div class="list">' + shown.map(function (r) {
        var sub = priceMode === 'sale'
          ? ('كود ' + esc(r.code) + ' · الوحدة: ' + esc(r.unit) + ' · اتكرر ' + r.hits + ' مرة من ' + r.count + ' · أسعار مختلفة: ' + r.distinct + (r.tie ? ' · تعادل — المعروض سعر آخر فاتورة' : ''))
          : ('كود ' + esc(r.code) + ' · الوحدة: ' + esc(r.unit) + ' · آخر فاتورة ' + esc(r.date || NA) + ' رقم ' + esc(r.number || NA) + ' · ' + esc(r.supplier || NA));
        return '<button type="button" class="item-row" data-hsx-price="' + esc(r.number || '') + '">' +
          '<div class="item-main"><div class="item-title">' + esc(r.name) + '</div><div class="item-sub" style="white-space:normal">' + sub + '</div></div>' +
          '<div class="item-val">' + money(r.price) + '<small>' + (priceMode === 'sale' ? 'سعر البيع' : 'سعر الشراء') + '</small></div>' +
        '</button>';
      }).join('') + '</div>' : '<div class="empty">' + (rows.length ? 'لا يوجد صنف مطابق للبحث.' : (priceMode === 'sale' ? 'لا توجد بنود فواتير بيع في النسخة النشطة.' : 'سطور فواتير الشراء غير متاحة في هذه النسخة.')) + '</div>');

    var qi = $('hsxPriceQ');
    if (qi) qi.oninput = deb(function () { priceQ = qi.value; renderPrices(); var n = $('hsxPriceQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250);
    var pmSel = v.querySelector('#hsxPriceMode');
    if (pmSel) pmSel.onchange = function () { priceMode = pmSel.value; renderPrices(); };
    Array.prototype.forEach.call(v.querySelectorAll('[data-hsx-price]'), function (b) {
      b.onclick = function () { if (b.dataset.hsxPrice) openInvoice(b.dataset.hsxPrice); };
    });
  }


  /* ---------- سجل الأخطاء والخطوات ---------- */
  var LOGKEY = 'hsx-log-v1';
  function readLog() { try { var a = JSON.parse(localStorage.getItem(LOGKEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function pushLog(entry) {
    try {
      var a = readLog();
      a.unshift(entry);
      localStorage.setItem(LOGKEY, JSON.stringify(a.slice(0, 50)));
    } catch (e) {}
  }
  function logError(msg, src, line) {
    pushLog({ t: new Date().toISOString(), kind: 'error', msg: String(msg || '').slice(0, 300), src: String(src || '').split('/').pop(), line: line || 0 });
  }
  function logStep(text, ok, reason) {
    pushLog({ t: new Date().toISOString(), kind: 'step', msg: String(text || '').slice(0, 200), ok: ok !== false, reason: reason ? String(reason).slice(0, 200) : '' });
  }
  function cacheVersion() {
    try { if (navigator.serviceWorker && navigator.serviceWorker.controller) return 'SW نشط'; } catch (e) {}
    return 'SW مش نشط';
  }
  function diagText() {
    var d = D() || {}, m = d.meta || {}, l = readState().lastLoad || {};
    var lines = [];
    lines.push('تشخيص المنصة — ' + new Date().toISOString());
    lines.push('الجهاز: ' + deviceLabel());
    lines.push('المصدر النشط: ' + (m.filename || m.source || 'غير محمّل'));
    lines.push('الفترة: ' + (m.period_from || '?') + ' ← ' + (m.period_to || '?'));
    lines.push('آخر فتح: ' + (l.at || '—') + ' — ' + (l.file || ''));
    lines.push('حجم الملف: ' + (l.size ? Math.round(l.size / 1048576) + ' ميجا' : '—'));
    lines.push('العملاء/الفواتير/الأصناف: ' + (d.customers || []).length + '/' + (d.allInvoices || d.invoices || []).length + '/' + (d.items || []).length);
    lines.push('الذاكرة المستخدمة: ' + (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' ميجا' : 'غير متاح'));
    lines.push('الكاش: ' + cacheVersion());
    lines.push('');
    lines.push('آخر الأحداث:');
    readLog().slice(0, 20).forEach(function (e) {
      lines.push('- ' + e.t.slice(11, 19) + ' [' + e.kind + '] ' + (e.msg || '') + (e.ok === false ? ' ✖ ' + (e.reason || '') : '') + (e.src ? ' @' + e.src + ':' + (e.line || 0) : ''));
    });
    return lines.join('\n');
  }
  function installErrorLog() {
    if (root.__hsxLogInstalled) return;
    root.__hsxLogInstalled = true;
    root.addEventListener('error', function (e) {
      logError(e && e.message, e && e.filename, e && e.lineno);
    });
    root.addEventListener('unhandledrejection', function (e) {
      var r = e && e.reason;
      logError((r && (r.message || r)) || 'رفض غير معالج', '', 0);
    });
  }

  /* ---------- التشخيص ---------- */
  function renderDiag() {
    var v = ensureView('view-diag-x');
    var d = D() || {}, meta = d.meta || {};
    var tot = null;
    try { tot = (root.HSBI_ACCOUNTS && root.HSBI_ACCOUNTS.totals) ? root.HSBI_ACCOUNTS.totals(d) : null; } catch (e) {}
    var sups = supplierRows();
    var supCard = sups.filter(function (x) { return x.assumedFromCard; }).length;
    var supMoves = sups.filter(function (x) { return x.cardWithMoves; }).length;
    var supNoOpen = sups.filter(function (x) { return x.noOpening && !x.assumedFromCard; }).length;
    var ext = d.ext || {};
    /* v265: عدّاد سعر الشراء غير المتاح — المالك يعرف يكمّل إيه في حساباتي. */
    var __pu = priceUnavailableStats('buy');
    var __puReasons = Object.keys(__pu.byReason).map(function (k) { return k + ' (' + __pu.byReason[k] + ')'; }).join(' · ');
    /* v266: قائمة المستبعدين — عددها وأثرها على إجمالي المشتريات، وأزرار مسح/استيراد. */
    var __pe = (root.HSX_PURCH_EXCL && root.HSX_PURCH_EXCL.stats) ? root.HSX_PURCH_EXCL.stats() : null;
    var __peLine = __pe
      ? (__pe.count + ' بند (' + __pe.purchases + ' مشتريات · ' + __pe.payments + ' مدفوعات)' +
         ' · أثرها على إجمالي المشتريات: ' + money(__pe.hitValue) +
         (__pe.seed ? ' · القائمة المبدئية' : ' · قائمة محفوظة'))
      : 'مفيش قائمة مستبعدين.';
    var rows = [
      ['أصناف سعر شرائها غير متاح', __pu.unavailable + ' من ' + __pu.total + (__puReasons ? (' — ' + __puReasons) : '')],
      ['المستبعدون (مشتريات/مدفوعات)', __peLine],
      ['مزامنة الاستبعادات', (function () {
        try {
          if (!snapFb()) return 'مش متاحة (مفيش تسجيل دخول) — القائمة محفوظة على الجهاز';
          if (!exclCanRead()) return 'مش متاحة للحساب ده';
          return exclCanWrite() ? 'قراءة وكتابة (مالك/مدير)' : 'قراءة بس — التعديل للمالك أو المدير';
        } catch (e) { return NA; }
      })()],
      ['فروق آخر رفع', (function () {
        var L = srcDiffLog();
        if (!L.length) return NA;
        var e = L[L.length - 1];
        return (e.file || e.id) + ': صفوف ' + e.fileRows + ' مقابل ' + e.bakRows + ' · المبلغ ' + money(e.fileAmount) + ' مقابل ' + money(e.bakAmount) + ' · الفرق ' + money(e.diffAmount);
      })()],
      ['مصدر النسخة', meta.source || NA],
      ['الفترة', (meta.period_from && meta.period_to) ? (meta.period_from + ' ← ' + meta.period_to) : (meta.period_to || NA)],
      ['العملاء', (d.customers || []).length],
      /* v227 (قرار المالك): المستندات = فواتير + سدادات + مرتجعات بس. صفوف الأرصدة
         الافتتاحية والأرقام المكررة بتظهر في سطر منفصل، وإجمالي الصفوف رقم تالت.
         التلاتة بيتجمعوا: مستندات + مش مستندات = إجمالي صفوف البيانات. */
      ['المستندات', docCounts().total],
      ['تركيب المستندات', docCountsText()],
      ['مش مستندات (مش داخلة في العدد)', docNonText()],
      ['إجمالي صفوف البيانات', docCounts().rowsTotal],
      ['أصناف', (d.items || []).length],
      ['الموردين', sups.length],
      ['قراءة الجداول', (function () {
        var dt = ext && ext.diag_tables;
        if (!dt || !dt.length) return NA;
        return dt.map(function (t) {
          if (!t.present) return t.name + ': مش موجود';
          return t.name + ': ' + (t.cols || 0) + ' عمود · مرفوض ' + (t.bad || 0) + ' · متسامح ' + (t.lenient || 0);
        }).join(' — ');
      })()],
      ['قيمة المخزون', (function () {
        var v = (d.inventory && d.inventory.valuation) || null;
        if (!v) return 'مش محتسبة — النسخة دي مفيهاش جدول مخزون';
        var costTxt = (v.cost == null) ? 'مفيش تكلفة في النسخة' : money(v.cost);
        var saleTxt = (v.sale == null) ? 'مفيش سعر بيع' : money(v.sale);
        return 'تكلفة ' + costTxt + ' · بيع ' + saleTxt + ' · ' + (v.items || 0) + ' صنف · ' + (v.converted_lines || 0) + ' سطر محوّل · سالب ' + (v.negatives_count || 0) + (v.negatives && v.negatives.length ? (' (أول مثال: ' + v.negatives[0].name + ' ' + v.negatives[0].qty + ')') : '');
      })()],
      ['حركة الخزنة', (function () {
        var k = d.kazna || (ext && ext.kazna_amounts) || null;
        if (k && k.ok) {
          var t = k.rows != null ? (k.rows + ' حركة') : 'عدد غير معروف';
          t += k.wared != null ? (' · وارد ' + money(k.wared)) : '';
          t += k.sader != null ? (' · صادر ' + money(k.sader)) : '';
          t += ' · البيان ' + (k.pyan === 'read' ? 'مقروء' : 'غير مقروء');
          if (k.pyan_hunt && k.pyan_hunt.with_text) t += ' (نص مستنتج في ' + k.pyan_hunt.with_text + ' صف)';
          return t;
        }
        if (k && k.reason) return k.reason + ' — مش داخلة في الحسابات';
        return 'مش مقروءة في النسخة دي';
      })()],
      ['أول المدة', meta.filename || NA],
      ['تاريخ النسخة', meta.day || meta.period_to || NA],
      ['آخر فتح على الجهاز', (function () { var l = readState().lastLoad; return l && l.at ? String(l.at).slice(0, 16).replace('T', ' ') + ' — ' + (l.file || '') : NA; })()],
      ['إصدار الكود', verLine()],
      ['المرحلة', (root.HSX && root.HSX._stage) || 'مفيش قراءة حصلت'],
      ['الذاكرة المستخدمة', memLine()],
      ['ذاكرة الجهاز', devLine()],
      ['سقوف القراءة', capsLine()],
      ['حالة النشر للمناديب', (function () { var st = publishStatus(); if (!st) return 'لسه محصلش نشر'; return (st.ok ? 'ناجح' : 'فشل') + ' · ' + String(st.at || '').slice(0, 16).replace('T', ' ') + (st.ok ? (' · ' + st.parts + ' جزء · ' + Math.round((st.bytes || 0) / 1024) + 'KB') : (' · ' + (st.error || ''))); })()],
      ['عملاء عندهم ملاحظات', (function () { try { var cs = (D() && D().customers) || []; return cs.filter(function (c) { return !!c.notes; }).length + ' من ' + cs.length; } catch (e) { return NA; } })()]
    ];
    try {
      var ts2 = (meta && meta.tables_status) || null;
      if (ts2 && ts2.length) ts2.forEach(function (t) {
        rows.push(['جدول ' + t.table, (t.read || 0) + ' / ' + (t.file == null ? '؟' : t.file) + ' · ' + (t.status === 'read' ? 'مقروء' : t.status === 'partial' ? 'مقتطع' : t.status === 'unreadable' ? 'مش مقروء' : 'فاضي')]);
      });
    } catch (e) {}
    var cust = [
      ['عملاء رصيدهم معروف', tot ? tot.known : NA],
      ['عملاء رصيدهم غير متاح (حركة ناقصة)', tot ? tot.unknown : NA],
      /* v228: الخانتين دول مش حصريتين (نفس العميل ممكن يكون «افتتاحي مفترض صفر»
         وعنده حركة)، فبيتكتب جنبهم إنهم بيتقاطعوا. وفوقهم سطر بيقفل العدّ:
         معروف + غير متاح + بلا رصيد = كل العملاء. */
      ['عملاء بلا رصيد معروف (بيظهروا «—»)', (function () {
        try {
          var cs = (D() && D().customers) || [];
          var kn = Number(tot && tot.known) || 0, un = Number(tot && tot.unknown) || 0;
          return String(Math.max(0, cs.length - kn - un));
        } catch (eC0) { return NA; }
      })()],
      ['افتتاحي مفترض صفر (مفيش سجل ومفيش رصيد بطاقة) — بتتقاطع مع اللي فوق', tot ? tot.assumedZero : NA],
      ['افتتاحي مفترض من بطاقة العميل (مالوش أي حركة) — بتتقاطع مع اللي فوق', tot ? tot.assumedCard : NA],
      ['عندهم حركة ورصيد بطاقة ≠ 0 → اتحسبوا بالحركات — بتتقاطع مع اللي فوق', tot ? (tot.cardWithMoves || 0) : NA]
    ];
    var supRows = [
      ['موردين افتتاحي مفترض صفر', supNoOpen],
      ['موردين افتتاحي مفترض من بطاقتهم', supCard],
      ['موردين عندهم حركة ورصيد بطاقة ≠ 0 → اتحسبوا بالحركات', supMoves]
    ];
    function box(title, arr) {
      return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>' + esc(title) + '</h2></div>' +
        '<div class="ledger-box">' + arr.map(function (r) {
          return '<div class="ledger-row"><span>' + esc(r[0]) + '</span><b>' + (r[1] === null || r[1] === undefined ? NA : esc(r[1])) + '</b></div>';
        }).join('') + '</div></div>';
    }
    var log = readLog();
    var errRows = log.slice(0, 8).map(function (e) {
      return [e.t.slice(11, 19) + ' · ' + (e.kind === 'error' ? 'خطأ' : (e.ok === false ? 'خطوة فشلت' : 'خطوة')), (e.msg || '') + (e.ok === false && e.reason ? ' — ' + e.reason : '') + (e.src ? ' @' + e.src + ':' + (e.line || 0) : '')];
    });
    if (!errRows.length) errRows = [['آخر الأحداث', 'مفيش أخطاء مسجّلة']];
    v.innerHTML =
      '<div class="note note-warn" style="margin-bottom:10px">كل الأرقام محسوبة على الجهاز من النسخة النشطة. مفيش أي حاجة بتتبعت لأي مكان.</div>' +
      box('النسخة', rows) + box('أرصدة العملاء', cust) + box('الموردين', supRows) +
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
            '<div class="ledger-row"><span>أثرها على إجمالي المشتريات</span><b>' + money(pe.hitValue) + '</b></div>' +
            '<div class="ledger-row"><span>المصدر</span><b>' + esc(pe.seed ? 'القائمة المبدئية' : 'قائمة محفوظة') + (pe.at ? ' · ' + esc(String(pe.at).slice(0, 10)) : '') + '</b></div>' +
          '</div>' +
          (list.length ? ('<div class="item-sub" style="white-space:normal;margin-top:6px">' + list.slice(0, 12).map(function (x) {
            return esc((x.number ? ('فاتورة ' + x.number) : 'حركة') + (x.code ? (' · كود ' + x.code) : '') + (x.date ? (' · ' + x.date) : '') + (x.amount != null ? (' · ' + money(x.amount)) : ''));
          }).join('<br>') + (list.length > 12 ? ('<br>… و' + (list.length - 12) + ' بند') : '') + '</div>') : '') +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
            '<label class="chip" style="cursor:pointer">استورد قائمة<input type="file" id="hsxPeImport" accept=".xlsx,.xls,.csv" style="display:none"></label>' +
            '<button type="button" class="chip" id="hsxPeClear">امسح القائمة</button>' +
            '<button type="button" class="chip" id="hsxPeSeed">رجّع القائمة المبدئية</button>' +
          '</div>' +
          '<div id="hsxPeMsg" class="hint" style="margin-top:8px;white-space:normal"></div></div>';
      })() +
      box('الجهاز والبيانات', [['الجهاز', deviceLabel()], ['آخر فتح على الجهاز', (readState().lastLoad && readState().lastLoad.at) ? String(readState().lastLoad.at).slice(0, 16).replace('T', ' ') : NA], ['حجم الملف', (readState().lastLoad && readState().lastLoad.size) ? Math.round(readState().lastLoad.size / 1048576) + ' ميجا' : NA], ['الكاش', cacheVersion()]]) +
      box('آخر الأحداث والأخطاء', errRows) +
      '<div class="card"><div class="sec-head"><h2>مشاركة التشخيص</h2></div>' +
      '<p class="hint">بينسخ كل التفاصيل فوق في نص واحد تقدر تبعته للمالك.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="chip" id="hsxDiagCopy">انسخ التشخيص</button>' +
      '<button type="button" class="chip" id="hsxDiagShare">إرسال</button></div>' +
      '<p class="hint" id="hsxDiagMsg" style="margin-top:8px"></p></div>';
    var cp = $('hsxDiagCopy'), sh = $('hsxDiagShare');
    function dmsg(t) { var el = $('hsxDiagMsg'); if (el) el.textContent = t; }
    /* v266: أزرار قائمة المستبعدين */
    (function () {
      var peMsg = function (t) { var el = $('hsxPeMsg'); if (el) el.textContent = t; };
      var cl = $('hsxPeClear');
      if (cl) cl.onclick = function () {
        if (!root.confirm('تمسح قائمة المستبعدين كلها؟ الأرصدة هترجع لأرقام الباك زي ما هي.')) return;
        root.HSX_PURCH_EXCL.clear();
        peMsg('اتمسحت — الأرقام رجعت لحساب الباك.');
        setTimeout(function () { try { renderDiag(); } catch (e) {} }, 60);
      };
      var sd = $('hsxPeSeed');
      if (sd) sd.onclick = function () {
        var seed = JSON.parse(JSON.stringify(root.HSX_PURCH_EXCL.seed));
        root.HSX_PURCH_EXCL.save(seed);
        peMsg('رجعت القائمة المبدئية (' + (seed.purchases.length + seed.payments.length) + ' بند).');
        setTimeout(function () { try { renderDiag(); } catch (e) {} }, 60);
      };
      var im = $('hsxPeImport');
      if (im) im.onchange = function () {
        var f = im.files && im.files[0];
        if (!f) return;
        peMsg('بقرا الملف…');
        parseRowsFromFile(f).then(function (rows) {
          var r = root.HSX_PURCH_EXCL.fromRows(rows, f.name);
          if (!r.ok) { peMsg('الملف مش مقبول: ' + r.error + ' — القائمة الحالية زي ما هي.'); return; }
          root.HSX_PURCH_EXCL.save(r.list);
          peMsg('اتقرأ ' + (r.list.purchases.length + r.list.payments.length) + ' بند واتطبق.');
          setTimeout(function () { try { renderDiag(); } catch (e) {} }, 80);
        }, function (e) { peMsg('مقدرتش أقرا الملف: ' + String((e && e.message) || e)); });
      };
    })();
    if (cp) cp.onclick = function () {
      var txt = diagText();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { dmsg('اتنسخ.'); }, function () { dmsg('النسخ ما تمش.'); });
      else dmsg('النسخ مش مدعوم على المتصفح ده.');
    };
    if (sh) sh.onclick = function () {
      var txt = diagText();
      if (navigator.share) navigator.share({ title: 'تشخيص المنصة', text: txt }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { dmsg('المشاركة مش مدعومة — اتنسخ بدل منها.'); });
      else dmsg('المشاركة مش مدعومة على المتصفح ده.');
    };
    activate('view-diag-x', 'التشخيص', 'حالة النسخة وأرصدة العملاء والموردين');
  }


  function verLine() {
    var out = [];
    try {
      var sw = navigator.serviceWorker && navigator.serviceWorker.controller;
      out.push(sw ? 'SW شغال' : 'SW مش نشط');
    } catch (e) {}
    try { out.push('الملف: ' + (document.lastModified || 'غير معروف')); } catch (e) {}
    try {
      if (root.__HSX_BUILD) out.push('بناء ' + root.__HSX_BUILD);
      var st = readState && readState();
      if (st && st.lastLoad && st.lastLoad.at) out.push('آخر فتح ' + st.lastLoad.at.slice(0, 16).replace('T', ' '));
    } catch (e) {}
    return out.join(' · ');
  }
  function memLine() {
    try {
      var m = performance && performance.memory;
      if (!m) return 'غير متاح في المتصفح ده';
      return Math.round(m.usedJSHeapSize / 1048576) + ' ميجا من ' + Math.round(m.jsHeapSizeLimit / 1048576) + ' ميجا';
    } catch (e) { return 'غير متاح'; }
  }
  function devLine() {
    try {
      var dm = navigator.deviceMemory ? (navigator.deviceMemory + ' جيجا') : 'غير معروف';
      var mob = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '') ? 'موبايل' : 'كمبيوتر';
      return mob + ' · ' + dm;
    } catch (e) { return 'غير متاح'; }
  }
  function capsLine() {
    try {
      var c = root.HSBI_MDF_EXT && root.HSBI_MDF_EXT._rowCaps;
      if (!c) return 'بتتحمّل مع أول قراءة للملف';
      return 'فواتير ' + c.invoice.toLocaleString('en-US') + ' · سطور ' + c.lines.toLocaleString('en-US');
    } catch (e) { return 'غير متاح'; }
  }
  function showDiag() { current = 'diag'; renderDiag(); reapply(); }

  /* ---------- أدوات مشتركة للشاشات الجديدة ---------- */
  function box(title, rows) {
    return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>' + esc(title) + '</h2></div>' +
      '<div class="ledger-box">' + rows.map(function (r) {
        return '<div class="ledger-row"><span>' + esc(r[0]) + '</span><b>' + (r[1] === null || r[1] === undefined || r[1] === '' ? NA : esc(r[1])) + '</b></div>';
      }).join('') + '</div></div>';
  }
  function stamp(iso) { return iso ? String(iso).slice(0, 16).replace('T', ' ') : NA; }
  function kbytes(n) { return (n == null) ? NA : (Math.round(Number(n) / 1024)).toLocaleString('en-US') + ' كيلوبايت'; }

  /* ---------- رفع النسخة ---------- */
  function rawSnapshot() { return root.HSBI_LAST_RAW || (D() && D()._raw) || null; }

  /* أول رفع = النسخة الأساسية تلقائيًا (محمية)، وأي رفع بعده = نسخة يومية.
     مفيش شاشة ولا خطوة زيادة: نفس زرار «رفع نسخة». */

  /* رسالة على شاشة الرفع من أي مكان (مش جوه renderUpload) */
  function sayMsg(text, kind) {
    try {
      var m = document.getElementById('hsxUpMsg');
      if (m) { m.hidden = false; m.className = 'note' + (kind === 'warn' ? ' note-warn' : ''); m.textContent = text; return; }
    } catch (e) {}
    logStep(text, kind !== 'warn');
  }

  /* توحيد الكتابة العربية قبل أي بحث: ة→ه · أإآ→ا · ى→ي · ئ→ي · ؤ→و ·
     شيل التشكيل والتطويل · trim · toLowerCase. لازم يتطبق على الطرفين
     (المستخدم والبيانات) وإلا «علي» مش هيلاقي «على». */
  function normSearch(v) {
    var s = String(v == null ? '' : v);
    s = s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/\u0640/g, '');
    s = s.replace(/[\u0623\u0625\u0622]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0626/g, '\u064A').replace(/\u0624/g, '\u0648').replace(/\u0629/g, '\u0647');
    return s.trim().toLowerCase();
  }

  /* مطابقة تحمل الأخطاء الإملائية (زي app.js): تطبيع + جزئي + مسافة تعديل واحدة. */
  function edit1(a, b) {
    if (a === b) return true;
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    var i2 = 0, j2 = 0, d = 0;
    while (i2 < la && j2 < lb) {
      if (a[i2] === b[j2]) { i2++; j2++; continue; }
      if (++d > 1) return false;
      if (la > lb) i2++; else if (la < lb) j2++; else { i2++; j2++; }
    }
    return true;
  }
  function matchQ(q, values) {
    var needle = normSearch(q);
    if (!needle) return true;
    var vals = (Array.isArray(values) ? values : [values]).map(normSearch).filter(Boolean);
    for (var a1 = 0; a1 < vals.length; a1++) if (vals[a1].indexOf(needle) >= 0) return true;
    if (needle.length < 3) return false;
    for (var b1 = 0; b1 < vals.length; b1++) {
      var toks = vals[b1].split(/[^\p{L}\p{N}]+/u).filter(function (t) { return t.length >= 2; });
      for (var t3 = 0; t3 < toks.length; t3++) if (edit1(toks[t3], needle)) return true;
    }
    return false;
  }

  function signedIn() { try { return !!(root.HSBI_TEST_AUTH && root.HSBI_TEST_AUTH.user); } catch (e) { return false; } }
  function publishStatus(v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem('hsx-publish-v1') || 'null');
      localStorage.setItem('hsx-publish-v1', JSON.stringify(v));
    } catch (e) {}
    return null;
  }
  /* قرار المالك: ملف النسخة (.bak) ما يترفعش على Firebase بأي شكل — لا خام ولا
     base64 ولا أجزاء. بيتقرا في المتصفح وبيفضل على جهاز صاحبه. الكود بتاع النشر
     موجود زي ما هو، بس كل نقاط النداء مقفولة من هنا. */
  var SNAPSHOT_UPLOAD_DISABLED = true;
  function publishNow(raw, cb) {
    var TA = root.HSBI_TEST_AUTH;
    if (SNAPSHOT_UPLOAD_DISABLED) {
      if (cb) cb({ ok: false, error: 'رفع النسخة على Firebase مقفول — الملف بيفضل على الجهاز.' });
      return;
    }
    if (!TA || !TA.publish) { if (cb) cb({ ok: false, error: 'وحدة المشاركة مش محمّلة' }); return; }
    if (!signedIn()) { if (cb) cb({ ok: false, error: 'مش داخل بحساب' }); return; }
    var r = raw || rawSnapshot();
    if (!r) { if (cb) cb({ ok: false, error: 'مفيش نسخة منشورة من البيانات' }); return; }
    sayMsg('بينشر النسخة للمناديب…');
    TA.publish(r).then(function (res) {
      var st = { at: new Date().toISOString(), ok: true, parts: res.chunks, bytes: res.bytes, id: res.id, by: (TA.user && TA.user.email) || '' };
      publishStatus(st);
      sayMsg('اتعملت نسخة مشتركة للمناديب ✓ (' + res.chunks + ' جزء · ' + Math.round(res.bytes / 1024) + ' كيلوبايت)');
      logStep('نشر مشترك: ' + res.chunks + ' جزء · ' + Math.round(res.bytes / 1024) + 'KB', true);
      if (cb) cb({ ok: true, res: res });
    }).catch(function (e) {
      var msg = (e && (e.code ? e.code + ': ' : '') + (e.message || e)) || 'فشل غير معروف';
      publishStatus({ at: new Date().toISOString(), ok: false, error: String(msg).slice(0, 200) });
      sayMsg('النسخة اتفتحت بس النشر للمناديب فشل: ' + msg + ' — اضغط «انشر النسخة للمناديب» للمحاولة تاني.', 'warn');
      logStep('نشر مشترك فشل', false, String(msg).slice(0, 200));
      if (cb) cb({ ok: false, error: msg });
    });
  }
  function ensureBaseline(nd, fileName) {
    try {
      var P = root.HSBI_POLICY;
      if (!P || !P.registerMain) return;
      var st = P.loadState ? P.loadState() : null;
      var hasMain = !!(st && st.main && st.main.locked);
      if (!hasMain) {
        var r = P.registerMain(nd, { fileName: fileName, meta: nd.meta });
        logStep('اتسجلت النسخة الأساسية: ' + fileName + (r && r.ok === false ? ' (فشل: ' + r.reason + ')' : ''), !(r && r.ok === false));
      }
      if (P.registerDaily) P.registerDaily(nd, { fileName: fileName, meta: nd.meta });
    } catch (e) { logStep('تسجيل النسخة الأساسية فشل: ' + (e && e.message || e), false); }
  }
  function baselineLine() {
    try {
      var P = root.HSBI_POLICY;
      var st = P && P.loadState ? P.loadState() : null;
      var m = st && st.main;
      if (m && m.locked) return (m.fileName || 'نسخة') + ' · ' + String(m.uploadedAt || '').slice(0, 10) + ' — محفوظة ومش بتتمسح';
      return 'لسه مفيش — أول نسخة ترفعها بتبقى الأساسية تلقائيًا';
    } catch (e) { return 'غير متاح'; }
  }
  /* ===================== النسخة المحفوظة (الأرشيف) =====================
     نسخة واحدة بس، بيختارها المالك بنفسه من مُنتقي ملفات. بتتحفظ في IndexedDB
     كبايتات الملف الأصلي + بياناتها. **مفيش أي رفع أو استرجاع بيمسحها**، ومفيش
     حذف تلقائي — الحذف بزر صريح. مش بتروح Firebase ولا بتخرج من الجهاز. */
  var ARCH_DB = 'hsx-archive-v1', ARCH_ST = 'files', ARCH_KEY = 'current';
  function archOpen() {
    return new Promise(function (ok, no) {
      try {
        var r = root.indexedDB.open(ARCH_DB, 1);
        r.onupgradeneeded = function () { try { if (!r.result.objectStoreNames.contains(ARCH_ST)) r.result.createObjectStore(ARCH_ST); } catch (e) { hsxLogErr('archOpen', e); } };
        r.onsuccess = function () { ok(r.result); };
        r.onerror = function () { no(r.error || new Error('مفيش IndexedDB')); };
      } catch (e) { no(e); }
    });
  }
  function archGet() {
    return archOpen().then(function (db) {
      return new Promise(function (ok) {
        var out = null;
        try {
          var t = db.transaction(ARCH_ST, 'readonly');
          var q = t.objectStore(ARCH_ST).get(ARCH_KEY);
          q.onsuccess = function () { out = q.result || null; };
          q.onerror = function () { out = null; };
          t.oncomplete = function () { try { db.close(); } catch (e) { } ok(out); };
          t.onabort = function () { try { db.close(); } catch (e) { } ok(null); };
        } catch (e) { ok(null); }
      });
    }).catch(function () { return null; });
  }
  function archPut(rec) {
    return archOpen().then(function (db) {
      return new Promise(function (ok, no) {
        try {
          var t = db.transaction(ARCH_ST, 'readwrite');
          t.objectStore(ARCH_ST).put(rec, ARCH_KEY);
          t.oncomplete = function () { try { db.close(); } catch (e) { } ok(true); };
          t.onerror = function () { try { db.close(); } catch (e) { } no(t.error || new Error('الحفظ فشل')); };
          t.onabort = function () { try { db.close(); } catch (e) { } no(t.error || new Error('الحفظ اتلغى')); };
        } catch (e) { no(e); }
      });
    });
  }
  function archDel() {
    return archOpen().then(function (db) {
      return new Promise(function (ok) {
        try {
          var t = db.transaction(ARCH_ST, 'readwrite');
          t.objectStore(ARCH_ST).delete(ARCH_KEY);
          t.oncomplete = function () { try { db.close(); } catch (e) { } ok(true); };
          t.onerror = function () { try { db.close(); } catch (e) { } ok(false); };
        } catch (e) { ok(false); }
      });
    }).catch(function () { return false; });
  }
  function fmtSize(n) {
    n = Number(n) || 0;
    if (n >= 1073741824) return (Math.round(n / 107374182.4) / 10) + ' جيجا';
    if (n >= 1048576) return (Math.round(n / 104857.6) / 10) + ' ميجا';
    return Math.round(n / 1024) + ' كيلوبايت';
  }
  function archStamp(iso) {
    var d = new Date(iso || '');
    if (isNaN(d)) return NA;
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + ' · ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  /* فحص الملف قبل الحفظ: نفس مسار الرفع (bak أو JSON) — التالف مابيستبدلش المحفوظة. */
  function archValidate(f) {
    var name = String(f.name || '');
    var isJson = /\.json$/i.test(name);
    if (isJson) {
      return f.text().then(function (txt) {
        var raw = JSON.parse(txt);
        if (!raw || !Array.isArray(raw.invoices) || !raw.invoices.length) throw new Error('الملف مش نسخة سليمة (مفيش فواتير)');
        return raw;
      });
    }
    /* v233: المحرك بقى بيتحمّل عند الحاجة — بنستناه بدل ما نرفض الملف. */
    return bakEngineEnsure().then(function () { return root.HSBI_BAK_INGEST(f, function () { }); }).then(function (ex) {
      var raw = root.HSBI_BAK_TO_RAW ? root.HSBI_BAK_TO_RAW(ex, name) : null;
      if (!raw || !Array.isArray(raw.invoices) || !raw.invoices.length) throw new Error('الملف مش نسخة سليمة (مفيش فواتير)');
      return raw;
    });
  }
  /* ===================== v173: الدخول الحقيقي (نفس مشروع المنصة القديمة) =====================
     نفس firebaseConfig ونفس Firebase Auth بتاع https://hagsalam1.github.io/haj-salama/
     مفيش أي تغيير على المشروع ولا على قواعد Firestore.
     الكتابة الوحيدة من هنا: مستند users/{uid} وقت التسجيل، وسطر في سجل الدخول company/data/visits. */
  var FBCFG = {
    apiKey: 'AIzaSyCT9k-dwBJ85S6nnidcxqScwVQND_KyWpA',
    authDomain: 'haj-salama-accounts.firebaseapp.com',
    projectId: 'haj-salama-accounts',
    storageBucket: 'haj-salama-accounts.firebasestorage.app',
    messagingSenderId: '503430747305',
    appId: '1:503430747305:web:17fc3bea52bfc09ebe45b8'
  };
  var ADMIN_UID = 'frjHQvIvlYWFnkAbEwxOfzxOdOz2';   /* حساب المالك — زي المنصة القديمة */
  /* مفتاح الربط: false = النسخة دي ما بتكلّمش Firebase خالص (ولا قراءة).
     بيتحوّل لـtrue بس بعد موافقة المالك على الربط. */
  var AUTH_LIVE = true;
  /* v263: تحميل Firebase والجلسة قد يتأخر على موبايل بطيء. بعد 30 ثانية نظهر استمرار التحقق، ولا نحوّل التأخير وحده لفشل دخول. */
  var AUTH_TIMEOUT_MS = 30000;
  /* v199: قفل العرض. أي حاجة فيها أرقام الشركة أو أسماء عملاء ممنوعة تتبني في الصفحة
     قبل ما الجلسة تتأكد — حتى لو البيانات محفوظة على الجهاز. البوابة بتغطي الشاشة،
     لكن الأرقام كانت بتترسم تحتها، فبقى القفل بيمسحها ويمنع رسمها. */
  function hsxLockDom() {
    try { window.__HSX_LOCKED = true; } catch (e) {}
    try {
      var vs = document.querySelectorAll('[id^="view-"]');
      for (var i = 0; i < vs.length; i++) { try { vs[i].innerHTML = ''; } catch (e1) {} }
      var ids = ['sideMeta', 'drawerBody', 'hsxDrawerBody', 'homeCards', 'hsbiHomeCards', 'rolePill'];
      for (var j = 0; j < ids.length; j++) { var el = document.getElementById(ids[j]); if (el) el.innerHTML = ''; }
    } catch (e2) {}
  }
  function hsxUnlockDom() {
    try { window.__HSX_LOCKED = false; } catch (e) {}
    try { root.dispatchEvent(new Event('hsx-unlock')); } catch (e1) {}
  }
  (function hsxLockBoot() {
    try { if (root.__HSX_LOCKED !== false) hsxLockDom(); } catch (e) {}
    try {
      [0, 250, 700, 1500, 3000].forEach(function (ms) {
        setTimeout(function () { try { if (root.__HSX_LOCKED) hsxLockDom(); } catch (e) {} }, ms);
      });
    } catch (e2) {}
    try { root.addEventListener('hsbi-refresh', function () { try { if (root.__HSX_LOCKED) hsxLockDom(); } catch (e) {} }); } catch (e3) {}
    try { root.addEventListener('hsbi-local-data', function () { try { if (root.__HSX_LOCKED) hsxLockDom(); } catch (e) {} }); } catch (e4) {}
  })();
  var HSXA = { ready: false, busy: false, user: null, me: null, err: '', fb: null, test: '', signingUp: false, checking: false, loadingMe: false, t0: 0, timer: null, slow: false, authStalled: false, seenOff: false, pendingDocErr: '', guest: false, loginMsg: '', loginKind: '', loginEmail: '' };
  try { root.HSXA = HSXA; } catch (eHSXA) { }

  function hsxAuthClockStop() { if (HSXA.timer) { try { clearTimeout(HSXA.timer); } catch (e) {} HSXA.timer = null; } }
  /* v263: مراقبة مريحة للانتظار، من غير تحويل التأخير إلى شاشة دخول أو مسح كاش الجلسة. */
  function authErrText(e) {
    var c = String((e && (e.code || e.message)) || e || '');
    if (/resource-exhausted|quota/i.test(c)) return 'الحصة اليومية للمنصة خلصت — بترجع حوالي 10 الصبح بتوقيت القاهرة. البيانات المحفوظة على جهازك شغالة عادي.';
    if (/permission-denied/i.test(c)) return 'مفيش صلاحية لقراءة حسابك — القواعد الحالية هي الحكم، كلّم المالك.';
    if (/unauthenticated|auth\/invalid|user-not-found|wrong-password|invalid-credential|invalid_login_credentials|INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|INVALID_EMAIL/i.test(c)) return 'البريد أو كلمة السر مش صح';
    if (/unavailable|network|offline|Failed to fetch|ERR_INTERNET|net::/i.test(c)) return 'مفيش نت — اتأكد من اتصال الإنترنت وجرّب تاني.';
    if (/timeout|deadline/i.test(c)) return 'الاتصال بطيء دلوقتي — جرّب تاني بعد شوية.';
    if (!c) return '';
    return 'مش قادر أفتح حسابك (' + c + ') — جرّب تاني.';
  }
  (function hsxAuthWatchdog() {
    setTimeout(function () {
      try {
        if (HSXA.ready || HSXA.guest || HSXA.user || !HSXA.checking) return;
        HSXA.authStalled = true;
        try { console.info('[HSX-AUTH] التحقق ما زال جاريًا بعد ' + AUTH_TIMEOUT_MS + 'ms'); } catch (e) {}
        renderAuthGate();
      } catch (e) {}
    }, AUTH_TIMEOUT_MS);
  })();
  function hsxAuthClockStart() {
    hsxAuthClockStop();
    if (!HSXA.t0) HSXA.t0 = Date.now();
    HSXA.timer = setTimeout(function () {
      HSXA.timer = null;
      if (HSXA.ready) return;
      HSXA.authStalled = true;
      var ms = Date.now() - HSXA.t0;
      try { console.info('[HSX-AUTH] التحقق ما زال جاريًا بعد ' + ms + 'ms، وسيظل الحساب المحلي محفوظًا'); } catch (e) {}
      renderAuthGate();
    }, AUTH_TIMEOUT_MS);
  }
  function hsxAuthClockDone(ok) {
    var ms = HSXA.t0 ? (Date.now() - HSXA.t0) : 0;
    hsxAuthClockStop();
    HSXA.authStalled = false;
    try { console.info('[HSX-AUTH] زمن التحقق من الجلسة: ' + ms + 'ms — ' + (ok ? 'تم' : 'فشل')); } catch (e) {}
    return ms;
  }
  function hsxRetry() {
    hsxAuthClockStop();
    HSXA.err = ''; HSXA.lastErr = null; HSXA.slow = false; HSXA.authStalled = false; HSXA.busy = false; HSXA.loadingMe = false;
    HSXA.guest = false;
    HSXA.t0 = 0;
    if (HSXA.fb && HSXA.fb.auth) {
      HSXA.checking = true;
      renderAuthGate();
      hsxAuthClockStart();
      hsxAuthUser(HSXA.fb.auth.currentUser || null);
      return;
    }
    HSXA.checking = false;
    HSXA.ready = false;
    hsxAuthInit();
  }

  /* v253: Firebase بيرجّع أحيانًا code زي auth/invalid-credential، وأحيانًا الرسالة نفسها
     فيها INVALID_LOGIN_CREDENTIALS (رد 400 من الـIdentity Toolkit). الدالة دي بتقبل
     الاتنين وترجّع رسالة عربية واضحة بدل ما تسيب «تعذّر الدخول». */
  function authMsg(err) {
    var code = String((err && err.code) || '');
    var raw = String((err && err.message) || '');
    var all = (code + ' ' + raw + ' ' + String(typeof err === 'string' ? err : '')).trim();
    var map = {
      'auth/invalid-credential': 'البريد أو كلمة السر مش صح',
      'auth/invalid-email': 'البريد الإلكتروني غير صحيح',
      'auth/user-disabled': 'الحساب ده متوقف — كلّم المالك',
      'auth/user-not-found': 'البريد أو كلمة السر مش صح',
      'auth/wrong-password': 'البريد أو كلمة السر مش صح',
      'auth/email-already-in-use': 'البريد ده مسجل قبل كده — ادخل بيه',
      'auth/weak-password': 'كلمة السر لازم 6 حروف/أرقام على الأقل',
      'auth/too-many-requests': 'محاولات كتير، جرّب بعد شوية',
      'auth/network-request-failed': 'مفيش نت — اتأكد من الاتصال وجرّب تاني',
      'auth/operation-not-allowed': 'الدخول بالبريد مش مفعّل في المشروع'
    };
    if (code && map[code]) return map[code];
    if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|INVALID_CREDENTIAL|invalid-credential|wrong-password|user-not-found/i.test(all)) return 'البريد أو كلمة السر مش صح';
    if (/TOO_MANY_ATTEMPTS|too-many-requests/i.test(all)) return 'محاولات كتير، جرّب بعد شوية';
    if (/USER_DISABLED/i.test(all)) return 'الحساب ده متوقف — كلّم المالك';
    if (/INVALID_EMAIL/i.test(all)) return 'البريد الإلكتروني غير صحيح';
    if (/NETWORK|offline|Failed to fetch/i.test(all)) return 'مفيش نت — اتأكد من الاتصال وجرّب تاني';
    return 'تعذّر الدخول — جرّب تاني' + (code ? ' (' + code + ')' : '');
  }
  function deviceOf(ua) {
    ua = String(ua || '');
    var t = [];
    if (/Android/i.test(ua)) t.push('Android');
    else if (/iPhone|iPad|iPod/i.test(ua)) t.push('iPhone');
    else if (/Windows/i.test(ua)) t.push('Windows');
    else if (/Mac OS X/i.test(ua)) t.push('Mac');
    else if (/Linux/i.test(ua)) t.push('Linux');
    else t.push('جهاز');
    var b = /EdgA?\//.test(ua) ? 'Edge' : /OPR\/|Opera/i.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
    if (b) t.push(b);
    var m = ua.match(/Android[^;]*;\s*([^;)]+?)(?:\s+Build|\))/i);
    if (m && m[1]) t.push(m[1].trim());
    return t.join(' · ').slice(0, 60);
  }
  function isOwnerUid(uid) { return !!uid && String(uid) === ADMIN_UID; }
  /* v200: المالك بيتحدد من الإيميل في الكود — مش من حقل في Firestore.
     (قواعد القاعدة بترفض أي مستند فيه role، فالحقل مش موجود أصلًا.) */
  var OWNER_EMAIL = 'hagsalam1@gmail.com';
  function isOwnerEmail(e) { return String(e || '').trim().toLowerCase() === OWNER_EMAIL; }
  function isOwnerUser(u) { return !!(u && (isOwnerUid(u.uid) || isOwnerEmail(u.email))); }
  /* v200: bootstrap المالك — لو مستند حسابه مش موجود أو مش approved، المنصة بتملّيه
     لوحدها (من غير أي خطوة يدوية). ممنوع نكتب role: القواعد بترفض المستند كله. */
  function ownerBootstrap(u) {
    try {
      var F = HSXA.fb && HSXA.fb.F;
      if (!F || !u || !u.uid) return false;
      /* v206: لو المستند مش موجود، الإنشاء لازم يكون بالمفاتيح الخمسة المسموحة بس
         (status: 'pending')، وبعدها الموافقة بتتكتب كتحديث — المالك admin فمسموح له. */
      var ref = F.doc(HSXA.fb.db, 'users', u.uid);
      var missing = !(HSXA.me && HSXA.me.status);
      var first = missing ? F.setDoc(ref, {
        email: u.email || OWNER_EMAIL,
        name: String(u.displayName || '').slice(0, 80),
        phone: '',
        status: 'pending',
        createdAt: Date.now()
      }) : Promise.resolve();
      try {
        first.then(function () {
          return F.setDoc(ref, { status: 'approved', decidedAt: Date.now() }, { merge: true });
        }).catch(function () {});
      } catch (e1) {}
      return true;
    } catch (e) { return false; }
  }
  function authRole() {
    /* قبل التهيئة: مفيش حد مسجّل → سلوك النسخة القديمة (owner).
       لكن لو فيه مستخدم مسجّل ولسه مش معتمد → guest، عشان محدش ياخد صلاحية المالك بالغلط. */
    /* v257: قبل تأكيد الجلسة مفيش مالك. الوضع المحلي (بدون ربط Firebase) بس
       هو اللي بيفضل owner عشان الشاشات تشتغل من غير تسجيل دخول. */
    if (!HSXA.ready) {
      if (HSXA.user || HSXA.guest) return 'guest';
      return AUTH_LIVE ? 'guest' : 'owner';
    }
    if (!HSXA.user) return 'guest';
    if (isOwnerUser(HSXA.user)) return 'owner';
    var me = HSXA.me || {};
    /* v206: «مدير» بيتحسب بس لو المالك رقّاه بنفسه (approvedBy متسجل).
       أي دور قديم جاي من المنصة القديمة بيتعامل على إنه user — مفيش ترحيل تلقائي. */
    if (me.status === 'approved' && me.role === 'manager' && me.approvedBy) return 'manager';
    if (me.status === 'approved') return 'user';
    return 'pending';
  }
  /* v206: أي حساب داخل بجلسة قديمة ومستنده مش موجود → بنعمل مستند «مستني موافقة»
     بإيميله واسمه، عشان يبان للمالك في شاشة المستخدمين بدل ما يقف على «الحساب مش مفعّل».
     ممنوع نكتب حقل role — الدور الافتراضي user والقواعد بترفض أي مستند فيه role. */
  function pendingDocCreate(u) {
    if (!u || !u.uid || !HSXA.fb || HSXA.test) return Promise.resolve(false);
    var F = HSXA.fb.F;
    /* المفاتيح دي بس مسموحة في الإنشاء حسب قواعد Firestore:
       email · name · phone · status:'pending' · createdAt (رقم). أي حقل زيادة = رفض. */
    var doc = {
      email: String(u.email || ''),
      name: String(u.displayName || u.email || '').slice(0, 80),
      phone: '',
      status: 'pending',
      createdAt: Date.now()
    };
    return F.setDoc(F.doc(HSXA.fb.db, 'users', u.uid), doc, { merge: true }).then(function () {
      HSXA.pendingDocErr = '';
      return true;
    }).catch(function (e) {
      HSXA.pendingDocErr = String((e && (e.code || e.message)) || e);
      return false;
    });
  }
  /* اختبار محلي بس: على localhost/127.0.0.1 يمكن ?hsxauth=owner|manager|viewer.
     على أي دومين تاني الرابط ده مالوش أي تأثير. */
  function authLocalTest() {
    try {
      var host = String(location.hostname || '');
      if (host !== 'localhost' && host !== '127.0.0.1') return false;
      var m = String(location.search || '').match(/[?&]hsxauth=([a-z-]+)/);
      if (!m) return false;
      HSXA.test = m[1];
      HSXA.user = { uid: HSXA.test === 'owner' ? ADMIN_UID : ('test-' + HSXA.test), email: HSXA.test + '@test.local', displayName: 'اختبار ' + HSXA.test };
      HSXA.me = {
        status: HSXA.test === 'pending' ? 'pending' : 'approved',
        role: HSXA.test === 'manager' ? 'manager' : '',
        approvedBy: HSXA.test === 'manager' ? ADMIN_UID : '',
        name: 'اختبار ' + HSXA.test, email: HSXA.user.email
      };
      HSXA.ready = HSXA.me.status === 'approved';
      try { if (HSXA.ready) loginRecord(HSXA.user.email, 'دخول', 'اختبار محلي'); } catch (e) {}
      return true;
    } catch (e) { return false; }
  }
  /* v208: آخر جلسة معتمدة معروفة على الجهاز — بنفتح بيها على طول،
     والتحقق الحقيقي بيحصل في الخلفية. لو الجلسة باظت أو الحساب اتوقف،
     ساعتها بس بتظهر شاشة الدخول/الحساب موقوف. */
  var AUTH_LAST_KEY = 'hsx.auth.last.v1';
  function authLastGet() {
    try {
      var r = JSON.parse(root.localStorage.getItem(AUTH_LAST_KEY) || 'null');
      if (!r || !r.uid || r.status !== 'approved') return null;
      if (r.at && (Date.now() - Number(r.at)) > 60 * 24 * 3600 * 1000) return null;  /* أقدم من 60 يوم */
      /* v266 (قرار المالك): سقف أوفلاين 72 ساعة — لو الجهاز عدّى 3 أيام من غير
         تحقق ناجح، بنوقف عرض بيانات الشركة لحد ما يتصل ويتحقق. */
      if (r.checkedAt && (Date.now() - Number(r.checkedAt)) > 72 * 3600 * 1000) return null;
      return r;
    } catch (e) { return null; }
  }
  var AUTH_SESSION_DOC_TTL = 24 * 60 * 60 * 1000;
  function authLastSet(u, me) {
    try {
      if (!u || !u.uid) return;
      if (!me || me.status !== 'approved') { root.localStorage.removeItem(AUTH_LAST_KEY); return; }
      var now = Date.now();
      root.localStorage.setItem(AUTH_LAST_KEY, JSON.stringify({
        uid: u.uid, email: u.email || '', name: me.name || u.displayName || '',
        role: (me.role === 'manager' && me.approvedBy) ? 'manager' : 'user',
        status: 'approved', at: now, checkedAt: now, readIssue: ''
      }));
    } catch (e) { }
  }
  function authLastTouch(u, me, code) {
    try {
      var c = authLastGet();
      if (!u || !c || String(c.uid) !== String(u.uid)) return;
      c.checkedAt = Date.now();
      c.readIssue = String(code || '');
      c.role = (me && me.role === 'manager' && me.approvedBy) ? 'manager' : 'user';
      c.name = (me && me.name) || c.name || '';
      c.email = (me && me.email) || u.email || c.email || '';
      root.localStorage.setItem(AUTH_LAST_KEY, JSON.stringify(c));
    } catch (e) { }
  }
  function authLastMe(c) {
    return { status: 'approved', name: c.name || '', email: c.email || '',
      role: c.role === 'manager' ? 'manager' : '', approvedBy: c.role === 'manager' ? ADMIN_UID : '' };
  }
  function authReadNotice(code) {
    code = String(code || '');
    if (code.indexOf('resource-exhausted') >= 0) return 'غير متاح — تم تجاوز حصة القراءة (resource-exhausted). المعروض من الكاش المحفوظ على الجهاز.';
    if (code.indexOf('unavailable') >= 0 || code.indexOf('deadline-exceeded') >= 0) return 'تعذّر تحديث القراءة من Firestore (' + code + '). المعروض من الكاش المحفوظ على الجهاز.';
    return 'تعذّرت قراءة بيانات الحساب من Firestore (' + (code || 'سبب غير معروف') + ').';
  }
  function showReadNotice(message) {
    var host = document.querySelector('main.container');
    if (!host) return;
    var el = document.getElementById('hsxReadNotice');
    if (!el) { el = document.createElement('div'); el.id = 'hsxReadNotice'; el.className = 'hsx-read-notice'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); host.insertBefore(el, host.firstChild); }
    el.textContent = String(message || '');
    el.hidden = !message;
  }
  function authLastClear() { try { root.localStorage.removeItem(AUTH_LAST_KEY); } catch (e) { } }
  /* v266: حساب اتوقف أو الجلسة اتلغت → بنمسح كل حاجة محلية (جلسة + بصمة الحزمة +
     المصادر + قواعد IndexedDB) قبل ما نرجّعه لشاشة الدخول. */
  function hsxWipeLocalAll() {
    try { authLastClear(); } catch (e0) {}
    try { root.localStorage.removeItem('hsx.snap.meta.v1'); } catch (e1) {}
    try { root.localStorage.removeItem('hsx.snap.sig.v1'); } catch (e2) {}
    try { root.localStorage.removeItem('hsx.archive.v1'); } catch (e3) {}
    try { __srcRows = {}; __srcLines = {}; __snapApplied = null; __appliedSig = ''; root.__HSX_CACHE = null; root.__HSX_SUMMARY = null; } catch (e4) {}
    try { localStoresClear(); } catch (e5) {}
    try { __updateAvail = null; hideUpdateBar(); } catch (e6) {}
  }

  function hsxAuthInit() {
    if (HSXA.ready || HSXA.busy) return;
    if (authLocalTest()) { if (HSXA.ready) applyAuthUI(); else renderAuthGate(); return; }
    if (!AUTH_LIVE) { renderAuthGate(); return; }   /* الربط متوقف لحد موافقة المالك */
    HSXA.busy = true;
    HSXA.checking = true;
    HSXA.authStalled = false;
    HSXA.t0 = Date.now();
    hsxAuthClockStart();   /* v263: 30-second progress timeout, not a failure timeout */
    /* v208: فيه جلسة معتمدة محفوظة؟ المنصة بتفتح فورًا من آخر حالة معروفة،
       والتحقق من الجلسة بيجري في الخلفية — مفيش شاشة «بنتحقق من الجلسة» خالص. */
    var last = authLastGet();
    if (last) {
      HSXA.user = { uid: last.uid, email: last.email, displayName: last.name };
      HSXA.me = { status: 'approved', name: last.name, email: last.email, role: last.role === 'manager' ? 'manager' : '', approvedBy: last.role === 'manager' ? ADMIN_UID : '' };
      HSXA.ready = true;
      HSXA.fromCache = true;
      try { hsxAuthClockDone(true); } catch (e0) { }
      applyAuthUI();
      setTimeout(function () { try { snapPathAudit(); } catch (e) { } try { exclPull(); } catch (e2) { } }, 600);
      /* التحقق الحقيقي في الخلفية — لو الحساب مش معتمد بنقفل ونعرض السبب. */
      authVerifyBackground();
      return;
    }
    renderAuthGate();
    Promise.all([
      import('https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore-lite.js')
    ]).then(function (mods) {
      var app = mods[0].initializeApp(FBCFG);
      var auth = mods[1].getAuth(app);
      var db = mods[2].getFirestore(app);
      HSXA.fb = { app: app, auth: auth, db: db, A: mods[1], F: mods[2] };
      HSXA.busy = false;
      mods[1].onAuthStateChanged(auth, function (u) { hsxAuthUser(u); });
    }).catch(function (e) {
      HSXA.busy = false;
      HSXA.checking = false;
      HSXA.slow = true;
      HSXA.lastErr = e;
      HSXA.err = authErrText(e);
      hsxAuthClockDone(false);
      hsxLogErr('hsxAuthInit', e);
      renderAuthGate();
    });
  }
  /* v208: تحقق صامت من الجلسة بعد الفتح الفوري. مش بيرسم أي شاشة انتظار:
     لو تمام بيكمل، ولو الحساب مش معتمد بيقفل المنصة ويقول السبب. */
  var AUTH_VERIFY_MS = 5000, __verifyTimer = null;
  function authVerifyBackground() {
    var started = Date.now();
    /* v266: التحقق الحقيقي في الخلفية بمهلة 5 ثواني. لو ما خلصش: شارة «بدون اتصال»
       والأرقام تفضل شغالة — مفيش أي انتظار على الشاشة. */
    try { if (__verifyTimer) clearTimeout(__verifyTimer); } catch (eT0) {}
    __verifyTimer = setTimeout(function () {
      if (HSXA.fromCache || !HSXA.ready) {
        try { hsxNetBadge(true, started); } catch (eB) {}
        try { console.info('[HSX-AUTH] التحقق لسه ما خلصش بعد ' + AUTH_VERIFY_MS + 'ms — المعروض من آخر حالة معروفة'); } catch (e2) {}
      }
    }, AUTH_VERIFY_MS);
    Promise.all([
      import('https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore-lite.js')
    ]).then(function (mods) {
      var app = mods[0].initializeApp(FBCFG);
      var auth = mods[1].getAuth(app);
      var db = mods[2].getFirestore(app);
      HSXA.fb = { app: app, auth: auth, db: db, A: mods[1], F: mods[2] };
      HSXA.busy = false;
      mods[1].onAuthStateChanged(auth, function (u) {
        HSXA.fromCache = false;
        if (!u) { authLastClear(); HSXA.ready = false; HSXA.guest = true; HSXA.err = ''; HSXA.lastErr = null; HSXA.slow = false; HSXA.user = null; HSXA.me = null; gateLockDom(); renderAuthGate(); return; }
        hsxAuthUser(u);
      });
      /* مهلة انتظار الخلفية لا تغيّر حالة الدخول المحلية ولا تمسح الجلسة المحفوظة. */
      setTimeout(function () { HSXA.busy = false; }, AUTH_TIMEOUT_MS);
    }).catch(function () { HSXA.busy = false; });
  }
  function hsxAuthUser(u) {
    try { if (__verifyTimer) { clearTimeout(__verifyTimer); __verifyTimer = null; } } catch (eVT) {}
    try { if (u) hsxNetBadge(false, 0); } catch (eNB) {}
    HSXA.checking = false;
    HSXA.authStalled = false;
    HSXA.user = u || null;
    HSXA.me = null;
    HSXA.loadingMe = false;
    if (!u) {
      /* v253: «مفيش مستخدم» إجابة نهائية — شاشة الدخول من غير أي رسالة خطأ. */
      HSXA.ready = false; HSXA.guest = true; HSXA.err = ''; HSXA.lastErr = null; HSXA.slow = false;
      hsxAuthClockDone(true); renderAuthGate(); return;
    }
    /* v253: وصل رد حقيقي من Firebase → أي رسالة من المؤقّت تتشال. */
    HSXA.guest = false; HSXA.err = ''; HSXA.lastErr = null; HSXA.slow = false;
    HSXA.loginMsg = ''; HSXA.loginKind = ''; HSXA.loginEmail = '';
    var F = HSXA.fb.F;
    HSXA.loadingMe = true;
    if (!HSXA.timer) hsxAuthClockStart();   /* v263: مهلة 30 ثانية تعرض استمرار التحقق ولا تعتبره فشلًا */
    var __isOwner = isOwnerUser(u);
    var __cachedSession = authLastGet();
    if (__cachedSession && String(__cachedSession.uid) === String(u.uid) && Number(__cachedSession.checkedAt) > 0 && Date.now() - Number(__cachedSession.checkedAt) < AUTH_SESSION_DOC_TTL) {
      HSXA.me = authLastMe(__cachedSession);
      HSXA.ready = true;
      HSXA.fromCache = true;
      HSXA.loadingMe = false;
      showReadNotice(__cachedSession.readIssue ? authReadNotice(__cachedSession.readIssue) : '');
      hsxAuthClockDone(true);
      applyAuthUI();
      return;
    }
    renderAuthGate();
    F.getDoc(F.doc(HSXA.fb.db, 'users', u.uid)).then(function (snap) {
      HSXA.loadingMe = false;
      HSXA.me = snap.exists() ? snap.data() : null;
      /* v200: المالك ما يتقفلش أبدًا على حسابه — لو المستند مش موجود أو حالته مش
         approved، بنعمله/بنصلّحه ونكمّل. «اطلب من المالك يفعّلك» مش بتظهر للمالك. */
      if (__isOwner && (!HSXA.me || HSXA.me.status !== 'approved')) {
        ownerBootstrap(u);
        HSXA.me = Object.assign({}, HSXA.me || {}, { status: 'approved', email: u.email || OWNER_EMAIL, name: (HSXA.me && HSXA.me.name) || u.displayName || '' });
      }
      if (!HSXA.me && !__isOwner) {
        /* v206: بنسجّل طلب تفعيل بدل ما نقفله على شاشة «الحساب مش مفعّل». */
        pendingDocCreate(u);
        HSXA.me = { status: 'pending', email: u.email || '', name: u.displayName || u.email || '', justRequested: true };
        HSXA.ready = false; hsxAuthClockDone(true); renderAuthGate(); return;
      }
      if (!HSXA.me) { HSXA.ready = false; hsxAuthClockDone(true); renderAuthGate(); return; }
      if (HSXA.me.status !== 'approved') { HSXA.ready = false; hsxWipeLocalAll(); gateLockDom(); hsxAuthClockDone(true); renderAuthGate(); return; }
      HSXA.ready = true;
      HSXA.fromCache = false;
      showReadNotice('');
      authLastSet(u, HSXA.me);
      hsxAuthClockDone(true);
      /* آخر ظهور + عدّاد الزيارات — fire-and-forget تمامًا: مش بيوقف الدخول ومش بيطلع
         أي رسالة للمستخدم، ولو القواعد رفضتها بنبطّل المحاولة على الجهاز ده. */
      try {
        if (!HSXA.seenOff) {
          var __seenP = F.setDoc(F.doc(HSXA.fb.db, 'users', u.uid), { lastSeen: Date.now(), visits: (Number(HSXA.me.visits) || 0) + 1 }, { merge: true });
          if (__seenP && __seenP.catch) __seenP.catch(function () { HSXA.seenOff = true; });
        }
      } catch (e) { HSXA.seenOff = true; }
      logVisitCloud();
      applyAuthUI();
    }).catch(function (e) {
      HSXA.loadingMe = false;
      var __readCode = String((e && (e.code || e.message)) || e || '');
      var __fallbackSession = authLastGet();
      if (__fallbackSession && String(__fallbackSession.uid) === String(u.uid) && /resource-exhausted|unavailable|deadline-exceeded|network-request-failed/.test(__readCode)) {
        HSXA.me = authLastMe(__fallbackSession);
        HSXA.ready = true;
        HSXA.fromCache = true;
        HSXA.err = '';
        authLastTouch(u, HSXA.me, __readCode);
        showReadNotice(authReadNotice(__readCode));
        hsxAuthClockDone(false);
        applyAuthUI();
        return;
      }
      HSXA.me = null;
      if (__isOwner) {
        /* v200: حتى لو قراءة المستند اترفضت، المالك بيدخل — ويحاول يعمل مستنده. */
        ownerBootstrap(u);
        HSXA.me = { status: 'approved', email: u.email || OWNER_EMAIL, name: u.displayName || '' };
        HSXA.ready = true;
        HSXA.err = '';
        hsxAuthClockDone(true);
        try { logVisitCloud(); } catch (eV) {}
        applyAuthUI();
        return;
      }
      /* v266: توكن مرفوض / صلاحية مسحوبة → مسح كل الكاش المحلي فورًا. */
      if (/permission-denied|unauthenticated|user-disabled|invalid-credential|invalid-token/.test(String((e && (e.code || e.message)) || ''))) {
        try { hsxWipeLocalAll(); } catch (eW) {}
      }
      HSXA.lastErr = e;
      HSXA.err = authErrText(e);
      HSXA.slow = !(e && e.code === 'permission-denied');
      hsxAuthClockDone(false);
      hsxLogErr('hsxAuthUser', e);
      renderAuthGate();
    });
  }
  /* سجل الدخول — في مكان منفصل عن بيانات العملاء والفواتير (company/data/visits) */
  function logVisitCloud() {
    try {
      if (!HSXA.fb || !HSXA.user) return;
      var F = HSXA.fb.F;
      var role = authRole();
      F.addDoc(F.collection(HSXA.fb.db, 'company', 'data', 'visits'), {
        uid: HSXA.user.uid,
        name: (HSXA.me && HSXA.me.name) || HSXA.user.email || '',
        email: HSXA.user.email || '',
        role: role === 'owner' ? 'owner' : role === 'manager' ? 'manager' : 'user',
        at: Date.now(),
        dev: deviceOf(navigator.userAgent || '')
      }).catch(function () {});
    } catch (e) { hsxLogErr('logVisitCloud', e); }
  }
  function hsxSignOut() {
    try {
      if (HSXA.test) { HSXA.ready = false; HSXA.user = null; HSXA.me = null; HSXA.test = ''; renderAuthGate(); return; }
      if (!HSXA.fb) return;
      HSXA.fb.A.signOut(HSXA.fb.auth).then(function () { HSXA.ready = false; HSXA.guest = true; HSXA.err = ''; HSXA.loginMsg = ''; HSXA.loginKind = ''; HSXA.loginEmail = ''; HSXA.user = null; HSXA.me = null; renderAuthGate(); });
    } catch (e) { hsxLogErr('hsxSignOut', e); }
  }
  /* v207: قبل الموافقة مفيش أي بيانات شركة في الشاشة ولا في الـDOM —
     بنفضّي كل الشاشات المبنية بدل ما نخفيها بـCSS. */
  function gateLockDom() {
    try {
      Array.prototype.forEach.call(document.querySelectorAll('.view'), function (v) { v.innerHTML = ''; });
      var c = document.querySelector('.container');
      if (c) Array.prototype.forEach.call(c.querySelectorAll('.view'), function (v) { v.innerHTML = ''; });
      var box = document.querySelector('.workspace');
      if (box) box.setAttribute('data-hsx-locked', '1');
    } catch (e) { }
  }
  function authGateShell(inner) {
    var old = $('hsxAuthGate');
    if (old) old.parentNode.removeChild(old);
    var d = document.createElement('div');
    d.id = 'hsxAuthGate';
    d.dir = 'rtl';
    d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0b1220;color:#e2e8f0;display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto';
    d.innerHTML = '<div style="width:100%;max-width:420px;background:#111c2e;border:1px solid #24344d;border-radius:16px;padding:22px;box-shadow:0 18px 50px rgba(0,0,0,.45)">' + inner + '</div>';
    document.body.appendChild(d);
    return d;
  }
  function renderAuthGate() {
    try { hsxLockDom(); } catch (eLk) {}
    var g = $('hsxAuthGate');
    if (HSXA.ready) { if (g && g.parentNode) g.parentNode.removeChild(g); return; }
    /* v263: لو التحقق لسه جاري بعد 30 ثانية، بنسيب شاشة الحالة ظاهرة. الفشل وزر «جرّب تاني» لا يظهران إلا بعد خطأ فعلي. */
    var u = HSXA.user;
    if ((HSXA.checking || HSXA.loadingMe) && !HSXA.err) {
      var waitText = HSXA.authStalled
        ? 'التحقق بياخد وقت أطول من المعتاد. سيكمل تلقائيًا لما الاتصال يرد.'
        : 'سيكمل التحقق تلقائيًا بعد ما الاتصال يرد.';
      authGateShell(
        '<div style="text-align:center;padding:8px 0"><div style="width:46px;height:46px;line-height:46px;margin:0 auto 8px;border-radius:14px;background:#1e293b;color:#93c5fd;font-weight:900;font-size:20px">…</div>' +
        '<h2 style="margin:8px 0 4px;font-size:18px">بيتحقق من الدخول…</h2>' +
        '<p role="status" aria-live="polite" style="color:#94a3b8;font-size:13px;line-height:1.7;margin:0">' + esc(waitText) + '</p></div>');
      return;
    }
    /* v218: «مستني موافقة المالك» تتعرض بس لو مفيش خطأ حقيقي. فشل قراءة (حصة/نت/مهلة)
       كان بيقول للمندوب المعتمد إنه «مستني موافقة» — رسالة غلط تمامًا. */
    if (u && HSXA.me === null && !HSXA.loadingMe && !HSXA.err) {
      /* داخل بجوجل/إيميل بس مفيش مستند — بنسجّل طلب معلق والباقي مقفول */
      gateLockDom();
      authGateShell(
        '<div style="text-align:center"><div style="width:46px;height:46px;line-height:46px;margin:0 auto 6px;border-radius:14px;background:#1e293b;color:#93c5fd;font-weight:900;font-size:20px">…</div>' +
        '<h2 style="margin:8px 0 4px;font-size:18px">طلبك وصل — مستني موافقة المالك</h2>' +
        '<p style="color:#94a3b8;font-size:13px;line-height:1.7;margin:0 0 6px">البريد: ' + esc(u.email || '') +
        '<br>سجّلنا طلب تفعيل باسمك، وهيبان في شاشة المستخدمين عند المالك. أول ما يوافق، ادخل تاني وهتلاقي بيانات المنصة.</p>' +
        (HSXA.pendingDocErr ? ('<p style="color:#fca5a5;font-size:12px;margin:0 0 10px">مش قادر أسجّل الطلب على السحابة (' + esc(HSXA.pendingDocErr) + ') — بلّغ المالك يضيفك.</p>') : '') +
        '<button type="button" id="hsxGateRetry" class="chip">تحقّق تاني</button> ' +
        '<button type="button" id="hsxGateOut" class="chip chip-quiet">خروج</button></div>');
      wireGateButtons();
      return;
    }
    if (u && HSXA.me && HSXA.me.status !== 'approved') {
      gateLockDom();
      var __st = String(HSXA.me.status || 'pending');
      var __title = __st === 'rejected' ? 'حسابك مرفوض — كلّم المالك'
        : __st === 'disabled' ? 'حسابك موقوف — كلّم المالك'
          : 'حسابك مستني موافقة المالك';
      var __line = __st === 'rejected' ? 'المالك رفض تفعيل الحساب ده. كلّم المالك لو ده مش صح.'
        : __st === 'disabled' ? 'الحساب ده متوقف. كلّم المالك عشان يرجّعه.'
          : (HSXA.me.justRequested ? 'سجّلنا طلب تفعيل باسمك — هيبان عند المالك في شاشة المستخدمين. أول ما يوافق، ادخل تاني وهتلاقي بيانات المنصة.'
            : 'لما المالك يوافق هتقدر تدخل على طول.');
      authGateShell(
        '<div style="text-align:center"><div style="width:46px;height:46px;line-height:46px;margin:0 auto 6px;border-radius:14px;background:#1e293b;color:#fbbf24;font-weight:900;font-size:20px">!</div>' +
        '<h2 style="margin:8px 0 4px;font-size:18px">' + esc(__title) + '</h2>' +
        '<p style="color:#94a3b8;font-size:13px;line-height:1.7;margin:0 0 14px">' + esc((HSXA.me && HSXA.me.name) || u.email || '') + '<br>' + esc(__line) +
        (HSXA.pendingDocErr ? ('<br><span style="color:#fca5a5">مش قادر أسجّل الطلب على السحابة (' + esc(HSXA.pendingDocErr) + ') — بلّغ المالك يضيفك.</span>') : '') + '</p>' +
        '<button type="button" id="hsxGateRetry" class="chip">تحقّق تاني</button> ' +
        '<button type="button" id="hsxGateOut" class="chip chip-quiet">خروج</button></div>');
      wireGateButtons();
      return;
    }
    var err = HSXA.err ? ('<div class="note note-warn" style="margin:0 0 10px;white-space:normal">' + esc(HSXA.err) + '</div>') : '';
    /* v204: مستخدم مسجّل وبنقرا مستنده — سطر صغير جوه شاشة الدخول، مفيش شاشة انتظار. */
    if (u && HSXA.loadingMe) err = '<div class="note" style="margin:0 0 10px;white-space:normal">بندخل بحسابك… (' + esc(u.email || '') + ')</div>' + err;
    authGateShell(
      '<div style="text-align:center;margin-bottom:14px"><div style="width:46px;height:46px;line-height:46px;margin:0 auto 6px;border-radius:14px;background:#10b981;color:#04140d;font-weight:900;font-size:17px">ح س</div>' +
      '<h1 style="margin:6px 0 2px;font-size:19px">الحاج سلامة للمجمدات</h1>' +
      '<div style="color:#94a3b8;font-size:12.5px">ادخل بحسابك في المنصة</div></div>' +
      err +
      '<div id="hsxAuthMsg" class="note' + (HSXA.loginMsg && HSXA.loginKind === 'warn' ? ' note-warn' : '') + '" style="' + (HSXA.loginMsg ? '' : 'display:none;') + 'margin:0 0 10px;white-space:normal">' + esc(HSXA.loginMsg || '') + '</div>' +
      (HSXA.slow ? '<button type="button" id="hsxRetryBtn" class="chip" style="width:100%;margin:0 0 10px">جرّب تاني</button>' : '') +
      '<label style="display:block;font-size:12px;color:#94a3b8;margin-bottom:4px">البريد الإلكتروني</label>' +
      '<input id="hsxAuthEmail" aria-label="البريد الإلكتروني" type="email" inputmode="email" autocomplete="username" value="' + esc(HSXA.loginEmail || '') + '" style="width:100%;padding:12px;border-radius:10px;border:1px solid #2b3b55;background:#0b1220;color:#e2e8f0;margin-bottom:10px;font-size:15px">' +
      '<label style="display:block;font-size:12px;color:#94a3b8;margin-bottom:4px">كلمة السر</label>' +
      '<input id="hsxAuthPw" aria-label="كلمة السر" type="password" autocomplete="current-password" style="width:100%;padding:12px;border-radius:10px;border:1px solid #2b3b55;background:#0b1220;color:#e2e8f0;margin-bottom:10px;font-size:15px">' +
      '<div id="hsxAuthNameWrap" style="display:none">' +
      '<label style="display:block;font-size:12px;color:#94a3b8;margin-bottom:4px">الاسم</label>' +
      '<input id="hsxAuthName" type="text" style="width:100%;padding:12px;border-radius:10px;border:1px solid #2b3b55;background:#0b1220;color:#e2e8f0;margin-bottom:10px;font-size:15px">' +
      '<label style="display:block;font-size:12px;color:#94a3b8;margin-bottom:4px">الموبايل (اختياري)</label>' +
      '<input id="hsxAuthPhone" type="tel" inputmode="tel" style="width:100%;padding:12px;border-radius:10px;border:1px solid #2b3b55;background:#0b1220;color:#e2e8f0;margin-bottom:10px;font-size:15px">' +
      '</div>' +
      '<button type="button" id="hsxAuthGo" style="width:100%;padding:13px;border-radius:10px;border:0;background:#10b981;color:#04140d;font-weight:800;font-size:15px">دخول</button>' +
      '<button type="button" id="hsxAuthSwap" style="width:100%;margin-top:10px;padding:10px;border-radius:10px;border:1px solid #2b3b55;background:transparent;color:#93c5fd;font-size:13px">طلب حساب جديد</button>');
    wireGateButtons();
  }
  function wireGateButtons() {
    var out = $('hsxGateOut'); if (out) out.onclick = hsxSignOut;
    /* v206: زرار «تحقّق تاني» في شاشة «طلبك مستني موافقة المالك». */
    var pre = $('hsxGateRetry');
    if (pre) pre.onclick = function () {
      pre.disabled = true; pre.textContent = 'بيتحقق…';
      try { HSXA.me = null; HSXA.ready = false; } catch (e) {}
      try { hsxAuthInit(); } catch (e) { try { hsxRetry(); } catch (e2) {} }
    };
    var rtry = $('hsxRetryBtn'); if (rtry) rtry.onclick = function () { rtry.disabled = true; rtry.textContent = 'بيحاول…'; hsxRetry(); };
    var swap = $('hsxAuthSwap');
    var go = $('hsxAuthGo');
    var nameWrap = $('hsxAuthNameWrap');
    var mode = 'in';
    function say(t, kind) {
      /* v254: الرسالة بتتسجل في الحالة كمان، عشان أي إعادة رسم لشاشة الدخول
         (زي ما Firebase يبعت «مفيش جلسة» بعد محاولة فاشلة) ما تمسحهاش. */
      HSXA.loginMsg = String(t || '');
      HSXA.loginKind = kind || '';
      var m = $('hsxAuthMsg'); if (!m) return;
      m.style.display = 'block';
      m.className = 'note' + (kind === 'warn' ? ' note-warn' : '');
      m.textContent = t;
    }
    /* v254: أي تعديل في أي خانة بيشيل الرسالة فورًا. */
    ['hsxAuthEmail', 'hsxAuthPw', 'hsxAuthName', 'hsxAuthPhone'].forEach(function (id) {
      var el = $(id); if (!el) return;
      el.oninput = function () {
        if (!HSXA.loginMsg) return;
        HSXA.loginMsg = ''; HSXA.loginKind = '';
        var m = $('hsxAuthMsg');
        if (m) { m.style.display = 'none'; m.textContent = ''; m.className = 'note'; }
      };
    });
    if (swap) swap.onclick = function () {
      mode = mode === 'in' ? 'up' : 'in';
      if (nameWrap) nameWrap.style.display = mode === 'up' ? 'block' : 'none';
      swap.textContent = mode === 'up' ? 'رجوع للدخول' : 'طلب حساب جديد';
      go.textContent = mode === 'up' ? 'تسجيل' : 'دخول';
      var h = document.querySelector('#hsxAuthGate h1');
      if (h) h.textContent = mode === 'up' ? 'حساب جديد' : 'الحاج سلامة للمجمدات';
    };
    if (!go) return;
    go.onclick = function () {
      var email = String(($('hsxAuthEmail') || {}).value || '').trim();
      var pw = String(($('hsxAuthPw') || {}).value || '');
      if (!email || email.indexOf('@') < 1) { say('اكتب بريد إلكتروني صح', 'warn'); return; }
      if (pw.length < 6) { say('كلمة السر 6 حروف على الأقل', 'warn'); return; }
      if (!AUTH_LIVE) { say('الاتصال بحسابات المنصة متوقف لحد ما المالك يوافق على الربط — الشاشة جاهزة ومستنية التفعيل.', 'warn'); return; }
      if (!HSXA.fb) { say('خدمة الدخول لسه بتحمّل — بنحاول تاني دلوقتي، استنى لحظة وجرّب', 'warn'); try { hsxRetry(); } catch (eR) {} return; }
      var A = HSXA.fb.A, F = HSXA.fb.F;
      /* v253: محاولة دخول جديدة = أي رسالة قديمة من المؤقّت تتشال من الشاشة */
      HSXA.err = ''; HSXA.lastErr = null; HSXA.slow = false;
      /* v254: الإيميل بيفضل في خانته لو المحاولة فشلت، وكلمة السر لأ. */
      HSXA.loginEmail = email; HSXA.loginMsg = ''; HSXA.loginKind = '';
      try { var __oldWarn = document.querySelector('#hsxAuthGate .note-warn'); if (__oldWarn && __oldWarn.parentNode) __oldWarn.parentNode.removeChild(__oldWarn); } catch (eW) {}
      go.disabled = true;
      if (mode === 'in') {
        A.signInWithEmailAndPassword(HSXA.fb.auth, email, pw).catch(function (e) {
          go.disabled = false;
          /* v254: الرسالة جوه شاشة الدخول تحت الخانات، وبتفضل لو الشاشة اتعاد رسمها. */
          HSXA.loginEmail = email;
          HSXA.loginMsg = authMsg(e);
          HSXA.loginKind = 'warn';
          try { renderAuthGate(); } catch (eG) { say(HSXA.loginMsg, 'warn'); }
          try { var pwEl = $('hsxAuthPw'); if (pwEl) { pwEl.value = ''; pwEl.focus(); } } catch (eP) {}
        });
        return;
      }
      var nm = String(($('hsxAuthName') || {}).value || '').trim();
      var ph = String(($('hsxAuthPhone') || {}).value || '').trim();
      if (nm.length < 2) { go.disabled = false; say('اكتب الاسم', 'warn'); return; }
      HSXA.signingUp = true;
      A.createUserWithEmailAndPassword(HSXA.fb.auth, email, pw).then(function (cr) {
        /* v183: ممنوع نبعث حقل role وقت الإنشاء — قواعد Firestore بترفض المستند كله
           (403 permission-denied). المنصة القديمة مش بتبعته، وإحنا كمان مش بنبعته. */
        /* v266: F لازم يتعرّف هنا — كان مستخدم من غير تعريف (ReferenceError عند إنشاء حساب). */
        var F = HSXA.fb && HSXA.fb.F;
        if (!F) throw new Error('محتاج تسجيل دخول حقيقي');
        return F.setDoc(F.doc(HSXA.fb.db, 'users', cr.user.uid), {
          email: cr.user.email || email, name: nm.slice(0, 80), phone: ph.slice(0, 20),
          status: 'pending', createdAt: Date.now()
        });
      }).then(function () {
        HSXA.signingUp = false;
        HSXA.me = { status: 'pending', name: nm, email: email };
        renderAuthGate();
      }).catch(function (e) {
        HSXA.signingUp = false; go.disabled = false;
        say(authMsg(e), 'warn');
      });
    };
  }
  var __migResult = null, __migBusy = false;
  function hasDataInMemory() {
    try {
      var d = D();
      if (d && d.meta && d.meta.ok === true && (((d.invoices || []).length) || (((d.ext || {}).sale_invoices || []).length))) return true;
    } catch (e) { }
    return false;
  }
  function applyAuthUI() {
    try { hsxUnlockDom(); } catch (eU) {}
    /* v208: مفيش تخزين دائم → أول فتح (أو أي فتح) بيجيب البيانات من السحابة قبل الرسم،
       وبعدها المنصة بتفتح عادي. الشاشة بتقول «بينزّل بيانات المنصة…» بدل أصفار. */
    var __boot = function () { try { if (typeof bootApp === 'function') bootApp(); } catch (e) { } };
    var __need = false;
    /* v266: الشرط مابقاش بيتطلب snapFb — الكاش المحفوظ على الجهاز موجود حتى قبل
       ما موديولات Firebase تتحمّل، فالفتح بيعتمد عليه من غير شبكة. */
    try { __need = !hasDataInMemory(); } catch (eN) { __need = false; }
    /* الهجرة بتشتغل بعد التحميل من المحلي (شوف maybeMigrateLocal). */
    if (__need) {
      /* v266 (شكوى المالك: كل فتح بيستنى 15-20 ثانية): بنفتح فورًا من الحزمة المحفوظة
         على الجهاز **بدون أي نداء شبكة**، والتحقق من السحابة يجري في الخلفية بعد الرسم.
         لو مفيش حزمة محفوظة، بنرجع لمسار التنزيل زي الأول. */
      try {
        snapLocalLoad().then(function (rec) {
          if (rec && rec.bak) {
            return snapLocalApply(rec).then(function (ok) {
              if (!ok) throw new Error('local-apply-failed');
              __boot();
              try { if (typeof rerenderCurrent === 'function') setTimeout(function () { try { rerenderCurrent(); } catch (e) { } }, 40); } catch (e) { }
              try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (e) { }
              /* التحقق والتحديث في الخلفية — مش على المسار الحرج. */
              setTimeout(function () { try { snapSilentSync(); } catch (e) { } }, 900);
              return true;
            });
          }
          return false;
        }).then(function (done) {
          if (done) return;
          if (!snapFb()) { __boot(); return; }   /* مفيش Firebase لسه ومفيش كاش → منعطّلش الفتح */
          snapDownload({ quiet: true, force: true }).then(function (m) {
        try { snapClearProblem(); } catch (eC) { }
        __boot();
        try { if (typeof rerenderCurrent === 'function') setTimeout(function () { try { rerenderCurrent(); } catch (e) { } }, 80); } catch (e) { }
        try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (e) { }
        return m;
      }).catch(function (e) {
        var c = String((e && e.code) || '');
        try {
          showReadNotice(authReadNotice(c || (e && e.message) || ''));
          snapProblem(c === 'permission-denied'
            ? 'مفيش صلاحية لقراءة بيانات المنصة — كلّم المالك'
            : 'مش قادر أجيب بيانات المنصة — اتأكد من النت', true);
        } catch (e2) { }
        __boot();
          });
        }).catch(function () { try { __boot(); } catch (eB) { } });
      } catch (eFast) {
        try { snapDownload({ quiet: true, force: true }).then(function () { __boot(); }).catch(function () { __boot(); }); } catch (eF2) { __boot(); }
      }
    } else {
      __boot();
    }
    var g = $('hsxAuthGate');
    if (g && g.parentNode) g.parentNode.removeChild(g);
    try {
      var side = $('sideNav'), bot = $('bottomNav');
      if (side) { var f1 = side.querySelectorAll('[data-hsx-focus]'); for (var i = 0; i < f1.length; i++) f1[i].parentNode.removeChild(f1[i]); }
      if (bot) { var f2 = bot.querySelectorAll('[data-hsx-focus]'); for (var j = 0; j < f2.length; j++) f2[j].parentNode.removeChild(f2[j]); }
    } catch (e) {}
    try { applyFocus(); } catch (e) {}
    headerUploadButton();
    try {
      setTimeout(function () {
        try { snapBoot(); } catch (e) { }
        try { snapPathAudit(); } catch (e2) { }
        /* v212: التحديث الصامت مرة واحدة كل فتح — سواء فيه كاش محلي أو لأ.
           قبل كده snapBoot كان بينزّل بس لما مفيش كاش، فالأجهزة اللي عندها
           محفوظ ماكانتش بتاخد أي تحديث. */
        if (!__silentSyncDone) { __silentSyncDone = true; try { snapSilentSync(); } catch (e3) { } }
      }, 400);
    } catch (e) {}
    try { if (typeof rerenderCurrent === 'function') setTimeout(function () { try { rerenderCurrent(); } catch (e) {} }, 60); } catch (e) {}
    try { renderBadge(); } catch (eBd) {}
    try { renderQuickSearch(); } catch (eQs) {}
    /* البحث السريع لازم يبقى موجود أول ما البيانات تحل — بنعيد المحاولة كام مرة
       بدل ما نستنى أي رسم جديد. */
    try { [250, 700, 1500, 2600, 4200].forEach(function (ms) { setTimeout(function () { try { renderQuickSearch(); } catch (e) { } }, ms); }); } catch (eQs2) {}
    try { root.addEventListener('hsbi-refresh', function () { try { renderQuickSearch(); } catch (e) { } }); } catch (eQs3) {}
  }
  root.HSX_AUTH = {
    state: function () { return { ready: HSXA.ready, role: authRole(), email: HSXA.user && HSXA.user.email, me: HSXA.me }; },
    _ownerProbe: function (u) { return { isOwner: isOwnerUser(u || {}), role: (function () { var p = HSXA.user; try { HSXA.user = u; var r = authRole(); HSXA.user = p; return r; } catch (e) { return 'ERR'; } })() }; },
    _simUser: function (u, fbStub) { try { HSXA.fb = fbStub || HSXA.fb; hsxAuthUser(u); return true; } catch (e) { return String(e.message); } },
    _authLast: function () { return authLastGet(); },
    _wipeLocal: function () { try { hsxWipeLocalAll(); return true; } catch (e) { return String(e.message); } },
    _badge: function () { return badgeInfo(); },
    _badgeText: function () { try { var el = document.getElementById('hsxDataBadge'); return el ? String(el.innerHTML || el.textContent || '') : ''; } catch (e) { return ''; } },
    _verifyMs: function () { return AUTH_VERIFY_MS; },
    init: hsxAuthInit, out: hsxSignOut, device: deviceOf,
    openVisits: function () { try { showVisits(); } catch (e) {} },
    openUsers: function () { try { showUsers(); } catch (e) {} },
    _clearTest: function () { HSXA.test = ''; }
  };

  /* ===== v159: حارس صلاحية المالك + بصمة SHA-256 للنسخة المحفوظة الدائمة ===== */
  function hsxIsOwner() {
    try {
      /* v183: قبل ما الجلسة تتأكد، مفيش مالك — ممنوع أي عنصر رفع يتبني بالاحتياط. */
      if (HSXA.ready || HSXA.test) return authRole() === 'owner';
      if (AUTH_LIVE) return false;
      var a = root.HSBI_TEST_AUTH;
      if (a && a.enabled && a.user) {
        var r = String(a.role || a.user.role || '').toLowerCase();
        if (r === 'rep' || r === 'delegate' || r === 'viewer' || r === 'مندوب') return false;
        return r === 'owner' || r === 'admin' || r === 'manager' || r === 'مالك' || r === 'مدير' || !r;
      }
      var cr = root.HSBI && root.HSBI.role ? String(root.HSBI.role).toLowerCase() : '';
      if (cr === 'rep' || cr === 'delegate' || cr === 'viewer' || cr === 'مندوب') return false;
      /* v257: كان بيرجّع true — أي حالة مش معروفة كانت بتدي صلاحية مالك. بقى العكس. */
      return false;
    } catch (e) { return false; }
  }
  function hsxIsManager() { var r = authRole(); return r === 'owner' || r === 'manager'; }
  /* v257: طبقة الـAI كانت بتقرا دور فاضي → 'local' وكان 'local' بصلاحيات مالك.
     بقى ليها مصدر واحد: نفس authRole() بتاعت المنصة. */
  try { root.HSBI_SESSION_ROLE_RAW = function () { try { return authRole(); } catch (e) { return 'guest'; } }; } catch (e) {}
  /* الشاشات اللي مالهاش لازمة تترسم لغير المالك: مش مخفية بالـCSS — مش بتتبني أصلاً. */
  /* v215 (قرار المالك 26/12): «أنا عاوز هو المالك هو المدير» — المدير يشوف رفع النسخة
     والمستخدمين وسجل الدخول. الاستثناء الوحيد: الترقية/التنزيل من مدير (مالك بس). */
  var HSX_OWNER_ONLY = { upload: 2, visits: 2, users: 2 };
  function hsxCanSee(key) {
    var need = HSX_OWNER_ONLY[key];
    if (!need) return true;
    if (need === 2) return hsxIsManager();
    return hsxIsOwner();
  }
  function hsxSha256Hex(buf) {
    try {
      if (!root.crypto || !root.crypto.subtle || !buf) return Promise.resolve('');
      return root.crypto.subtle.digest('SHA-256', buf).then(function (digest) {
        var arr = Array.prototype.slice.call(new Uint8Array(digest));
        return arr.map(function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
      }).catch(function () { return ''; });
    } catch (e) { return Promise.resolve(''); }
  }
  
  /* v163: Privacy-safe, non-blocking diagnostic error ring buffer (zero PII / keys) */
  var _hsxErrBuf = [];
  function hsxLogErr(scope, err) {
    try {
      var msg = (err && (err.message || String(err))) || 'unknown';
      // Redact potential tokens/keys/long digit sequences (phones/IDs)
      msg = String(msg).replace(/(?:sk|pk|AIza|ghp_|eyJ)[A-Za-z0-9_\-\.]{8,}/g, '[REDACTED]')
                       .replace(/\b01[0125]\d{8}\b/g, '[PHONE]')
                       .slice(0, 140);
      _hsxErrBuf.push({
        t: new Date().toISOString(),
        scope: String(scope || 'core').slice(0, 48),
        name: (err && err.name) ? String(err.name).slice(0, 32) : 'Error',
        msg: msg
      });
      if (_hsxErrBuf.length > 40) _hsxErrBuf.shift();
    } catch (_ignored) {}
  }

  function archiveSaveFile(f) {
    if (!hsxIsOwner()) {
      try { loginRecord(whoAmI(), 'رفض صلاحية', 'محاولة حفظ/استبدال النسخة الدائمة بدون صلاحية مالك'); } catch (e) { hsxLogErr('archiveSaveFile', e); }
      sayMsg('حفظ أو استبدال النسخة المحفوظة الدائمة متاح للمالك فقط.', 'warn');
      toast('للمالك فقط', 'error');
      return Promise.resolve(false);
    }
    return archGet().then(function (cur) {
      {
        var q = cur
          ? ('فيه نسخة محفوظة بتاريخ ' + archStamp(cur.at) + ' بحجم ' + fmtSize(cur.size) + ' — هتستبدلها بالملف «' + f.name + '» (' + fmtSize(f.size) + ')؟')
          : ('هنحفظ «' + f.name + '» (' + fmtSize(f.size) + ') كنسخة محفوظة مش بتتمسح مع أي رفع؟');
        if (!root.confirm(q)) return;
        sayMsg('بيتحقق من الملف قبل الحفظ…', 'warn');
        archValidate(f).then(function (raw) {
          var counts = {
            customers: (raw.customers || []).length,
            invoices: (raw.invoices || []).length,
            items: (raw.items || []).length
          };
          var rec = { name: f.name, size: f.size, at: new Date().toISOString(), counts: counts, blob: null };
          return f.arrayBuffer().then(function (buf) {
            rec.blob = new Blob([buf], { type: 'application/octet-stream' });
            return hsxSha256Hex(buf).then(function (hex) {
              if (hex) rec.sha256 = hex;
              return archPut(rec);
            });
          }).then(function () {
            __archRec = rec;
            try { loginRecord(whoAmI(), 'حفظ نسخة دائمة', f.name + (rec.sha256 ? ' · sha256:' + rec.sha256.slice(0, 12) : '')); } catch (e) { hsxLogErr('archiveSaveFile', e); }
            return counts;
          });
        }).then(function (c) {
          sayMsg('اتحفظت النسخة المحفوظة: ' + f.name + ' · ' + fmtSize(f.size) + ' · ' + c.customers + ' عميل · ' + c.invoices + ' فاتورة · ' + c.items + ' صنف', 'ok');
          toast('اتحفظت النسخة المحفوظة');
          renderArchiveBox();
        }).catch(function (e) {
          var quota = e && (e.name === 'QuotaExceededError' || /quota|space/i.test(String(e.message || '')));
          var msg = quota
            ? ('مساحة الجهاز مش كافية لحفظ نسخة ' + fmtSize(f.size) + '. المحفوظة القديمة زي ما هي. امسح ملفات تانية من المتصفح أو احفظ النسخة على الكمبيوتر.')
            : ('النسخة المحفوظة ماتغيرتش: ' + (e && (e.arabic || e.message) || e));
          sayMsg(msg, 'warn');
          toast(quota ? 'مساحة غير كافية' : 'فشل الحفظ', 'error');
        });
      }
    });
  }
  function archivePick() {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.bak,.json,application/octet-stream';
    inp.onchange = function () {
      var f = inp.files && inp.files[0];
      if (f) archiveSaveFile(f);
    };
    inp.click();
  }
  function archiveRestore() {
    archGet().then(function (rec) {
      if (!rec) return;
      if (!root.confirm('استرجاع النسخة المحفوظة بتاريخ ' + archStamp(rec.at) + ' كنسخة نشطة؟ النسخة المحفوظة هتفضل زي ما هي.')) return;
      var __doRestore = function () {
      try {
        var f = new File([rec.blob], rec.name, { type: 'application/octet-stream' });
        showUpload();
        setTimeout(function () {
          var inp = $('hsxUpInput');
          if (!inp) return;
          try {
            var dt = new DataTransfer();
            dt.items.add(f);
            inp.files = dt.files;
            inp.dispatchEvent(new Event('change'));
          } catch (e) { sayMsg('المتصفح مش سامح بالاسترجاع المباشر — حمّل النسخة وارفعها من الشاشة.', 'warn'); }
        }, 80);
      } catch (e) {
        sayMsg('الاسترجاع مش ممكن في المتصفح ده — استخدم «تحميل» وارفع الملف.', 'warn');
      }
      };
      if (rec.sha256 && rec.blob && rec.blob.arrayBuffer) {
        rec.blob.arrayBuffer().then(hsxSha256Hex).then(function (hex) {
          if (hex && hex !== rec.sha256) {
            sayMsg('تعذر الاسترجاع: بصمة النسخة المحفوظة الدائمة غير مطابقة (احتمال تلف الملف).', 'warn');
            toast('تلف في النسخة المحفوظة', 'error');
            return;
          }
          try { loginRecord(whoAmI(), 'استرجاع نسخة دائمة', (rec.name || '') + ' · تم التحقق من SHA-256'); } catch (e) { hsxLogErr('archiveRestore', e); }
          __doRestore();
        }).catch(__doRestore);
      } else {
        __doRestore();
      }
    });
  }
  function archiveDownload() {
    archGet().then(function (rec) {
      if (!rec) return;
      var a = document.createElement('a');
      a.href = URL.createObjectURL(rec.blob);
      a.download = rec.name || 'نسخة-محفوظة.bak';
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) { } }, 900);
      toast('اتنزّلت النسخة المحفوظة');
    });
  }
  function archiveDelete() {
    if (!hsxIsOwner()) {
      try { loginRecord(whoAmI(), 'رفض صلاحية', 'محاولة حذف النسخة الدائمة بدون صلاحية مالك'); } catch (e) { hsxLogErr('archiveDelete', e); }
      sayMsg('حذف النسخة المحفوظة الدائمة متاح للمالك فقط.', 'warn');
      toast('للمالك فقط', 'error');
      return;
    }
    archGet().then(function (rec) {
      if (!rec) return;
      if (!root.confirm('حذف النسخة المحفوظة بتاريخ ' + archStamp(rec.at) + ' نهائيًا؟ مفيش رجوع بعد كده.')) return;
      archDel().then(function () {
        try { loginRecord(whoAmI(), 'حذف نسخة دائمة', rec.name || ''); } catch (e) { hsxLogErr('archiveDelete', e); }
        __archRec = null; toast('اتمسحت النسخة المحفوظة'); renderArchiveBox();
      });
    });
  }
  var __archRec = null;
  function renderArchiveBox() {
    var box = $('hsxArchBox');
    if (!box) return;
    if (__archRec) { paintArchive(__archRec); return; }
    box.innerHTML = '<div class="hint">بيقرأ…</div>';
    archGet().then(function (rec) {
      __archRec = rec;
      paintArchive(rec);
    });
  }
  function paintArchive(rec) {
    var box = $('hsxArchBox');
    if (!box) return;
    {
      if (!rec) {
        box.innerHTML = '<div class="empty">مفيش نسخة محفوظة. اضغط «احفظ نسخة محفوظة» واختار ملف النسخة بنفسك — مش بتتحفظ تلقائيًا.</div>';
        return;
      }
      var c = rec.counts || {};
      box.innerHTML = '<div class="pc-card" style="margin-bottom:8px">' +
        '<div class="pc-mid"><b>' + esc(rec.name || 'نسخة محفوظة') + '</b><span class="pc-who">' + esc(archStamp(rec.at)) + '</span></div>' +
        '<div class="pc-boxes">' +
        '<div class="pc-b pc-take"><span>الحجم</span><b>' + esc(fmtSize(rec.size)) + '</b></div>' +
        '<div class="pc-b pc-pay"><span>عملاء</span><b>' + (c.customers == null ? NA : c.customers) + '</b></div>' +
        '<div class="pc-b pc-rest"><span>فواتير</span><b>' + (c.invoices == null ? NA : c.invoices) + '</b></div>' +
        '</div>' +
        '<div class="pc-eq">أصناف: ' + (c.items == null ? NA : c.items) + ' · مستقلة عن الرفع اليومي · حماية: المالك فقط' +
        (rec.sha256 ? ' · بصمة SHA-256: <code style="direction:ltr">' + esc(String(rec.sha256).slice(0, 12)) + '…</code>' : '') + '</div>' +
        '</div>' +
        '<div class="chips">' +
        '<button type="button" class="chip" id="hsxArchRestore">استرجاع</button>' +
        '<button type="button" class="chip" id="hsxArchDownload">تحميل</button>' +
        (hsxIsOwner() ? '<button type="button" class="chip chip-quiet" id="hsxArchDelete">احذف (للمالك)</button>' : '<span class="tag tag-mute">الحذف والاستبدال للمالك فقط</span>') +
        '</div>';
      var r1 = $('hsxArchRestore'); if (r1) r1.onclick = archiveRestore;
      var r2 = $('hsxArchDownload'); if (r2) r2.onclick = archiveDownload;
      var r3 = $('hsxArchDelete'); if (r3) r3.onclick = archiveDelete;
    }
  }

  function renderUpload() {
    var v = ensureView('view-upload-x');
    /* D() بترجع null قبل أول تحميل — وكانت بتكسر الشاشة كلها عند d.report.
       الشاشة دي بالذات لازم تشتغل والمنصة فاضية، لأنها بوابة أول رفع. */
    var d = D() || {}, m = (d && d.meta) || {};
    var __activeBakReady = m.ok === true;
    var __activeUnavailableReason = 'السبب: لا توجد نسخة .bak مقروءة محمّلة على هذا الجهاز.';
    var active = [
      ['اسم الملف', m.filename || m.source || (d.report && d.report.filename) || (d._raw && d._raw.meta && d._raw.meta.source) || NA],
      ['الفترة', (m.period_from && m.period_to) ? (m.period_from + ' ← ' + m.period_to) : (m.period_to || NA)],
      ['العملاء', __activeBakReady ? (d && d.customers || []).length : NA],
      /* v227 (قرار المالك): المستندات = فواتير + سدادات + مرتجعات بس. صفوف الأرصدة
         الافتتاحية والأرقام المكررة بتظهر في سطر منفصل، وإجمالي الصفوف رقم تالت.
         التلاتة بيتجمعوا: مستندات + مش مستندات = إجمالي صفوف البيانات. */
      ['المستندات', __activeBakReady ? docCounts().total : NA],
      ['تركيب المستندات', __activeBakReady ? docCountsText() : NA],
      ['مش مستندات (مش داخلة في العدد)', __activeBakReady ? docNonText() : NA],
      ['إجمالي صفوف البيانات', __activeBakReady ? docCounts().rowsTotal : NA],
      ['الأصناف', __activeBakReady ? (d && d.items || []).length : NA],
      ['تاريخ النسخة', m.day || m.period_to || NA],
      ['آخر فتح على الجهاز', (function () { var l = readState().lastLoad; return l && l.at ? String(l.at).slice(0, 16).replace('T', ' ') + ' — ' + (l.file || '') : NA; })()],
      ['النسخة الأساسية', baselineLine()]
    ];
    var banner = __activeBakReady ? '' : 'غير متاح. ' + __activeUnavailableReason;
    if (__activeBakReady) try {
      var ts = (m && m.tables_status) || null;
      var bad = ts ? ts.filter(function (t) { return t.status === 'unreadable' || t.status === 'partial'; }) : [];
      if (m && m.customers_status === 'unreadable') banner = 'جدول العملاء مش مقروء من الملف — قايمة العملاء مشتقة من الفواتير، والأرصدة «غير متاح».';
      else if (bad.length) banner = 'جداول مقتطعة أو مش مقروءة: ' + bad.map(function (t) { return t.table + ' (' + (t.read || 0) + '/' + (t.file == null ? '؟' : t.file) + ')'; }).join(' · ');
    } catch (e) { hsxLogErr('renderUpload', e); }
    v.innerHTML =
      (banner ? '<div class="card" style="margin-bottom:10px;border-color:#f59e0b"><div class="note note-warn">⚠ ' + esc(banner) + '</div></div>' : '') +
      box('النسخة النشطة', active) +
      srcUploadPanel() +
      snapUploadCard() +
      '' +
      '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>النسخة المحفوظة (الأرشيف)</h2></div>' +
      '<div class="hint" style="margin-bottom:8px">نسخة واحدة، باختيارك انت، ومش بتتمسح مع أي رفع جديد.</div>' +
      '<div id="hsxArchBox"><div class="hint">بيقرأ…</div></div>' +
      '<button type="button" class="chip" id="hsxArchSave" style="margin-top:8px">احفظ نسخة محفوظة</button></div>' +
      '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>افتح نسخة من الجهاز</h2></div>' +
      '<div class="upload-box"><strong>ملف النسخة (.bak أو JSON)</strong>الملف اللي بيطلع من زر «نزّل نسخة» تحت، أو أي نسخة اتحفظت من نفس المنصة.' +
      '<label class="chip" style="display:inline-block;margin-top:10px;cursor:pointer">اختار ملف النسخة<input type="file" id="hsxUpInput" accept="*/*" style="position:absolute;width:1px;height:1px;opacity:0;overflow:hidden"></label>' +
      '<div id="hsxUpName" class="hint" style="margin-top:6px">مفيش ملف مختار</div>' +
      '<div id="hsxUpBarWrap" hidden style="margin-top:10px">' +
      '<div style="height:8px;background:#334155;border-radius:4px;overflow:hidden"><div id="hsxUpFill" style="height:100%;width:0;background:#10b981;transition:width .2s"></div></div>' +
      '<div id="hsxUpPct" class="hint" style="margin-top:4px">0%</div></div></div>' +
      '<div id="hsxUpMsg" class="note" style="margin-top:10px" hidden></div></div>' +
      '<div class="card"><div class="sec-head"><h2>نزّل نسخة</h2></div>' +
      '<p class="hint">بينزّل جداول النسخة النشطة زي ما هي، من غير أي تعديل على الأرقام. نفس الملف بيتقرأ تاني من الشاشة اللي فوق.</p>' +
      '<button type="button" class="chip" id="hsxDl">نزّل نسخة (JSON)</button></div>';

    var inp = $('hsxUpInput'), msg = $('hsxUpMsg'), dl = $('hsxDl');

    /* v234: لو فيه رسالة رفع من محاولة سابقة، بتترجع تظهر بعد كل إعادة رسم. */
    try {
      if (msg && root.__hsxLastUp && root.__hsxLastUp.text) {
        msg.hidden = false;
        msg.className = 'note' + (root.__hsxLastUp.kind === 'warn' ? ' note-warn' : '');
        msg.textContent = root.__hsxLastUp.text;
        if (root.__hsxRetryFile) {
          var __rb = document.createElement('button');
          __rb.type = 'button'; __rb.className = 'chip'; __rb.textContent = 'إعادة المحاولة';
          __rb.style.marginTop = '8px';
          __rb.onclick = function () { msg.textContent = ''; root.__hsxLastUp = null; var __f = root.__hsxRetryFile; root.__hsxRetryFile = null; try { readBak(__f); } catch (e) { } };
          msg.appendChild(document.createElement('br'));
          msg.appendChild(__rb);
        }
      }
    } catch (e) { }
    try { wireSrcUploadPanel(v); } catch (e) { hsxLogErr('wireSrcUploadPanel', e); }
    try { wireSnapCard(v); } catch (e) { hsxLogErr('wireSnapCard', e); }
    /* say كانت مستخدمة قبل تعريفها → ReferenceError. دلوقتي معرّفة قبل أي استخدام. */
    function say(text, kind) {
      var m = $('hsxUpMsg');
      if (!m) return;
      m.hidden = false;
      m.className = 'note' + (kind === 'warn' ? ' note-warn' : '');
      m.textContent = text;
      /* v234: بنحفظ آخر رسالة — إعادة رسم الشاشة كانت بتمسحها قبل ما المستخدم يقراها. */
      try { root.__hsxLastUp = { text: text, kind: kind || '' }; } catch (e) { }
      /* v234: أي رسالة رفع لازم تبان — تمرير ليها + توست لو فيها مشكلة. */
      try { m.scrollIntoView({ block: 'center' }); } catch (e) { }
      if (kind === 'warn') { try { toast(text, 'error'); } catch (e) { } }
    }
    function retryButton(file) {
      var m = $('hsxUpMsg');
      if (!m) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = 'إعادة المحاولة';
      b.style.marginTop = '8px';
      b.onclick = function () { m.textContent = ''; readBak(file); };
      m.appendChild(document.createElement('br'));
      m.appendChild(b);
    }
    function readBak(file) {
      try { ensureZod(); } catch (e) { }
      say('بيقرأ ملف النسخة… ده بياخد وقت على الملفات الكبيرة (ممكن دقايق).');
      var barWrap = $('hsxUpBarWrap'), fill = $('hsxUpFill'), pct = $('hsxUpPct');
      if (barWrap) barWrap.hidden = false;
      var last = 0;
      function progress(p, phase) {
        var v = Math.max(0, Math.min(1, Number(p) || 0));
        if (v - last < 0.01 && v < 1) return;
        last = v;
        if (fill) fill.style.width = Math.round(v * 100) + '%';
        if (pct) pct.textContent = Math.round(v * 100) + '%' + (phase ? ' — ' + phase : '') + ' — ' + file.name;
      }
      progress(0, 'بيفتح الملف');
      var done = false;
      function ensureEngine() {
        if (root.HSBI_BAK_INGEST) return Promise.resolve();
        if (root.__bakEngineLoading) return root.__bakEngineLoading;
        root.__bakEngineLoading = new Promise(function (ok, no) {
          var sc = document.createElement('script');
          sc.src = 'bak-engine.js';
          sc.onload = function () { ok(); try { root.dispatchEvent(new Event('hsbi-engine-ready')); } catch (e) { } };
          sc.onerror = function () { root.__bakEngineLoading = null; no(Error('محرك قراءة .bak مش موجود على السيرفر (bak-engine.js).')); };
          document.head.appendChild(sc);
        });
        return root.__bakEngineLoading;
      }
      function workerUrl() {
        if (root.__hsxBakWorkerUrl) return root.__hsxBakWorkerUrl;
        var src = 'self.onmessage=function(ev){var d=ev.data||{};' +
          'if(d.type!=="ingest")return;' +
          'try{importScripts(d.engine);}catch(e){self.postMessage({type:"error",message:"محرك القراءة مش متاح: "+(e&&e.message||e)});return;}' +
          'if(typeof self.HSBI_BAK_INGEST!=="function"){self.postMessage({type:"error",message:"محرك القراءة مش محمّل"});return;}' +
          'self.HSBI_BAK_INGEST(d.file,function(p,phase){self.postMessage({type:"progress",value:p,phase:phase||""});})' +
          '.then(function(out){self.postMessage({type:"done",raw:out.raw,report:out.report});})' +
          '.catch(function(e){self.postMessage({type:"error",message:String((e&&e.message)||e)});});};';
        root.__hsxBakWorkerUrl = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
        return root.__hsxBakWorkerUrl;
      }
      function ingestInWorker(f) {
        return new Promise(function (ok, no) {
          var w;
          try { w = new Worker(workerUrl()); } catch (e) { no(e); return; }
          var settled = false;
          w.onmessage = function (ev) {
            var m = ev.data || {};
            if (m.type === 'progress') { progress(m.value, m.phase); return; }
            if (m.type === 'done') { settled = true; try { w.terminate(); } catch (e) {} ok({ raw: m.raw, report: m.report }); return; }
            if (m.type === 'error') { settled = true; try { w.terminate(); } catch (e) {} no(Error(m.message || 'القراءة فشلت')); }
          };
          w.onerror = function (err) { if (settled) return; settled = true; try { w.terminate(); } catch (e) {} no(Error((err && err.message) || 'العامل وقف')); };
          try { w.postMessage({ type: 'ingest', file: f, engine: new URL('bak-engine.js', location.href).href }); } catch (e) { no(e); }
        });
      }
      function go() {
        if (done) return; done = true;
        if (root.HSX && root.HSX._reading) { say('فيه قراءة شغالة بالفعل — استنى لحد ما تخلص.', 'warn'); return; }
        if (root.HSX) { root.HSX._reading = true; root.HSX._stage = 'استخراج'; }
        /* العامل بيتبني من Blob جوه الصفحة — مفيش ملف خارجي يضيع ولا 404.
           لو المتصفح مش مسموح له أو العامل فشل لأي سبب، بنكمّل على الخيط الرئيسي. */
        /* المتصفح بيمنع الـWorker إنه يستورد ملف من file:// (ERR_UNKNOWN_URL_SCHEME)،
           فالنسخة اللي بتتفتح بكليك من الجهاز بتقرا على الخيط الرئيسي، والنسخة
           اللي على لينك (http/https) بتقرا في Worker والواجهة بتفضل مستجيبة. */
        var FILE_MODE = (typeof location !== 'undefined' && location.protocol === 'file:');
        var USE_WORKER = !FILE_MODE && (typeof Worker === 'function') && (typeof Blob === 'function') && (typeof URL !== 'undefined' && URL.createObjectURL);
        if (FILE_MODE) {
          say('قراءة الملف على الجهاز (بدون سيرفر): الصفحة ممكن تتجمّد لحد ما تخلص — الملف الكبير بياخد ثواني. سيبها لحد 100%.', 'warn');
        }
        var run = USE_WORKER
          ? function () { return ingestInWorker(file); }
          : function () { return Promise.resolve(ensureEngine()).then(function () { return root.HSBI_BAK_INGEST(file, progress); }); };
        var runner = function () {
          return Promise.resolve().then(run).catch(function (err) {
            /* لو العامل فشل لأي سبب، نكمّل على الـmain thread بدل ما نقف. */
            progress(0, 'بيكمل على الخيط الرئيسي');
            return Promise.resolve(ensureEngine()).then(function () { return root.HSBI_BAK_INGEST(file, progress); });
          });
        };
        runner().then(function (out) {
          if (root.HSX) root.HSX._stage = 'تحويل';
          var raw = out.raw, rep = out.report;
          var vz = validateRaw(raw);
          if (!vz.ok) {
            var mm = $('hsxUpMsg');
            var txt = 'الملف مرفوض: شكله ناقص أو فيه حقول غلط — ' + (vz.issues || []).join(' · ') + ' — النسخة القديمة لسه شغالة زي ما هي.';
            if (mm) { mm.textContent = txt; mm.className = 'hsx-msg-bad'; }
            try { toast('الملف مرفوض — شكله ناقص', 'error'); } catch (e) { hsxLogErr('go', e); }
            try { logStep('رفض ملف: ' + txt, false); } catch (e) { hsxLogErr('go', e); }
            return;
          }
          if (root.HSX) root.HSX._stage = 'شكل البيانات';
          var nd = root.HSBI_DATASET.shape(raw, { filename: file.name, report: rep });
          nd._raw = raw;
          nd.report = rep || null;
          try { if (nd.meta) nd.meta.report = rep || null; } catch (e) { hsxLogErr('go', e); }
          if (root.HSX) root.HSX._stage = 'تحميل';
          root.HSBI_USE_DATA(nd, 'bak-file');
          try { computeOnce(true); } catch (e) { hsxLogErr('go', e); }
          if (root.HSX) root.HSX._stage = 'خلص';
          var g = root.HSBI_GET_DATA();
          if (g) g.ext = raw.ext || g.ext || {};
          /* السجل بيتكتب بعد ما الداتاسيت يكتمل — مش لحظة التحميل، عشان الأرقام تكون هي هي اللي على الشاشة. */
          try { setTimeout(function () { try { impRecordImport(file.name, root.HSBI_GET_DATA() || g || nd, (nd && nd.report) || rep || null); } catch (e) { hsxLogErr('go', e); } }, 1500); } catch (e) { hsxLogErr('go', e); }
          try { hsxExclGate(); } catch (e) { hsxLogErr('gate', e); }
          if (root.HSAI_ENGINE) { try { root.HSAI_ENGINE.reset && root.HSAI_ENGINE.reset(); } catch (e) { hsxLogErr('go', e); } try { root.HSAI_ENGINE.invalidate && root.HSAI_ENGINE.invalidate(); } catch (e) { hsxLogErr('go', e); } }
          if (root.HSBI_UI && root.HSBI_UI.refresh) { try { root.HSBI_UI.refresh(); } catch (e) { hsxLogErr('go', e); } }
          var tot = null;
          try { tot = root.HSBI_ACCOUNTS.totals(root.HSBI_GET_DATA()); } catch (e) { hsxLogErr('go', e); }
          var sup = 0; try { sup = (root.HSBI_SUPPLIERS.list() || []).reduce(function (a, x) { return a + (Number(x.balance) || 0); }, 0); } catch (e) { hsxLogErr('go', e); }
          var np = null; try { np = root.HSBI_NET_PROFIT.calc(); } catch (e) { hsxLogErr('go', e); }
          var card = document.getElementById('hsxBakBox');
          if (!card) {
            card = document.createElement('div'); card.id = 'hsxBakBox'; card.className = 'card'; card.style.marginTop = '10px';
            var host = v.querySelector('.card');
            if (host && host.parentNode) host.parentNode.insertBefore(card, host.nextSibling);
          }
          var ex = (out.extraction || {});
          var discovered = ex.totalTables != null ? ex.totalTables : NA;
          var extracted = ex.nonEmptyTables != null ? ex.nonEmptyTables : NA;
          var trunc = Array.isArray(ex.truncatedTables) ? ex.truncatedTables.length : 0;
          var completePct = (typeof discovered === 'number' && discovered > 0 && typeof extracted === 'number')
            ? Math.round((extracted / discovered) * 100) + '%'
            : (ex.extractionComplete === true ? '100%' : NA);
          /* تشخيص الرفع: المستخدم لازم يشوف بعينه إيه اللي اتقرا من الملف الجديد
             وإيه اللي طلع صفر — مش يفضل شغال على نسخة قديمة وهو مش واخد باله. */
          var cnt = function (k) { var a = raw && raw[k]; return Array.isArray(a) ? a.length : 0; };
          var invWithLines = ((raw && raw.invoices) || []).filter(function (v) { return v && Array.isArray(v.lines) && v.lines.length; }).length;
          var fileDay = (nd.meta && (nd.meta.day || nd.meta.period_to)) || (raw && raw.meta && (raw.meta.day || raw.meta.period_to)) || '';
          /* v169: العدّاد بيقرا من نفس مكان البيانات فعلًا.
             فواتير الشراء بتتدمج في invoices بنوع purchase (مفيش مفتاح buyInvoices)،
             و«فواتير بيع» كانت بتجمع البيع + سطور «سداد نقدي» + «رصيد سابق».
             والموظفين من جدول الموظفين في الاستخراج — ولو مش مقروء بنقولها مش صفر. */
          var __invAll = ((raw && raw.invoices) || []);
          var __saleReal = __invAll.filter(function (v) {
            if (!v || String(v.kind || 'sale') !== 'sale') return false;
            var no = String(v.number == null ? '' : v.number).trim();
            var stmt = String(v.statement || '').trim();
            if (no === 'سداد نقدي' || no === 'رصيد سابق' || stmt === 'سداد نقدي' || stmt === 'رصيد سابق' || v.is_opening_row) return false;
            return true;
          }).length;
          var __emp = (function () {
            var exx = (out.extraction || {});
            if (Array.isArray(exx.employees)) return exx.employees.length;
            if (raw && Array.isArray(raw.employees)) return raw.employees.length;
            return null; /* مش مقروء — مش صفر */
          })();
          var tableCounts = [
            ['عملاء', cnt('customers')],
            ['فواتير بيع', __saleReal],
            ['فواتير شراء', __invAll.filter(function (v) { return v && String(v.kind) === 'purchase'; }).length],
            ['دفعات', cnt('payments')],
            ['أصناف', cnt('items')],
            ['موردين', cnt('suppliers')],
            ['موظفين', __emp]
          ];
          /* v169: «فاضي» بس لما الرقم صفر مقروء فعلًا. «غير مقروء» (null) مش فاضي ومش تحذير كاذب. */
          var zeroTables = tableCounts.filter(function (t) { return t[1] === 0 || t[1] === '0'; }).map(function (t) { return t[0]; });
          var unreadTables = tableCounts.filter(function (t) { return t[1] == null; }).map(function (t) { return t[0]; });
          var salesTotals = salesTotalsVerified();
          var rows = [
            ['المصدر النشط', 'ملف .bak — ' + file.name],
            ['آخر يوم في الملف الجديد', fileDay || NA],
            ['فواتير فيها سطور أصناف', invWithLines],
            ['جداول مكتشفة', discovered],
            ['جداول مستخرجة', extracted],
            ['جداول مقتطعة', trunc],
            ['نسبة الاكتمال', completePct],
            ['رؤوس الفواتير', rep.invoices],
            ['سطور الفواتير', rep.lines],
            ['سطور المرتجعات المربوطة', (function () {
              var rl = rep.return_link;
              if (!rl) return NA;
              return rl.linked + ' من ' + rl.total + (rl.missing ? (' — ' + rl.missing + ' سطر من غير مستند') : '');
            })()],
            ['العملاء', rep.customers],
            ['الأصناف', rep.items],
            ['أرصدة افتتاحية', rep.openings],
            ['الموردين', rep.suppliers],
            ['إجمالي المبيعات قبل المرتجعات', money(salesTotals && salesTotals.gross)],
            ['صافي بعد المرتجعات', money(salesTotals && salesTotals.net)],
            ['مديونيات العملاء', tot ? money(tot.closing) : NA],
            ['مستحقات الموردين', money(Math.round(sup * 100) / 100)]
          ].concat(tableCounts.map(function (t) { return ['صفوف: ' + t[0], t[1]]; }));
          card.innerHTML = '<div class="sec-head"><h2>نتيجة قراءة الملف</h2></div><div class="ledger-box">' +
            rows.map(function (r) { return '<div class="ledger-row"><span>' + esc(r[0]) + '</span><b>' + (r[1] === null || r[1] === undefined || r[1] === '' ? NA : esc(r[1])) + '</b></div>'; }).join('') +
            '</div>' + ((zeroTables.length || !invWithLines)
              ? '<div style="margin-top:8px;padding:10px;border-radius:10px;background:#7f1d1d;color:#fff;font-size:13px;line-height:1.8">⚠ الملف الجديد اتقرا ناقص' +
                (zeroTables.length ? '<br>جداول فاضية: <b>' + zeroTables.map(esc).join(' · ') + '</b>' : '') +
                (unreadTables.length ? '<br>جداول مش مقروءة من الملف (مش صفر): <b>' + unreadTables.map(esc).join(' · ') + '</b>' : '') +
                (!invWithLines ? '<br>مفيش أي فاتورة فيها سطور أصناف — الفواتير هتفتح من غير بنود.' : '') +
                '<br>الأرقام فوق محسوبة من الملف الجديد زي ما هو — راجع الجداول دي في البرنامج قبل ما تعتمد عليها.</div>'
              : '') +
            (rep.missing && rep.missing.length ? '<div class="note note-warn" style="margin-top:8px">' + rep.missing.map(esc).join('<br>') + '</div>' : '') +
            '<p class="hint" style="margin-top:8px">' + esc((rep.notes || []).join(' ')) + '</p>';
          writeState({ lastLoad: { at: new Date().toISOString(), file: file.name, from: (nd.meta && nd.meta.period_from) || '', to: (nd.meta && nd.meta.period_to) || '', day: (nd.meta && nd.meta.day) || '' } });
          ensureBaseline(nd, file.name);
          publishNow(raw, null);
          progress(1, 'خلص');
          logStep('قرأ الملف ونجح: ' + file.name, true);
          writeState({ lastLoad: Object.assign({}, (readState().lastLoad || {}), { size: file.size || 0 }) });
          var __okBak = 'النسخة اتفتحت من ' + file.name + ' واتحفظت على الجهاز. راجع الأرقام فوق وفي شاشة التشخيص.';
          say(__okBak);
          try { toast(__okBak, 'ok'); } catch (e) { }
          try { setTimeout(function () { say(__okBak); }, 400); } catch (e) { }
          if (root.HSX) root.HSX._reading = false;
        }).catch(function (e) {
          if (root.HSX) root.HSX._reading = false;
          if (barWrap) barWrap.hidden = true;
          logStep('فشل في مرحلة «' + ((root.HSX && root.HSX._stage) || 'القراءة') + '»: ' + file.name, false,
            (e && (e.name || 'Error')) + ' — ' + (e && e.message || e) +
            (e && e.mem ? ' · ذاكرة ' + Math.round(e.mem.used / 1048576) + '/' + Math.round(e.mem.limit / 1048576) + ' ميجا' : '') +
            (e && e.fileSize ? ' · ملف ' + Math.round(e.fileSize / 1048576) + ' ميجا' : ''));
          var __act = null; try { var __ls = readState().lastLoad || {}; __act = __ls.file ? (__ls.file + (__ls.day ? (' · ' + __ls.day) : '')) : ''; } catch (eLS) { }
          say('فشل في مرحلة «' + ((root.HSX && root.HSX._stage) || 'القراءة') + '»: ' + (e && (e.arabic || ((e.name || 'Error') + ' — ' + (e.message || ''))) || e) + ' — النسخة القديمة لسه شغالة زي ما هي، مفيش أي رقم اتغير.' +
            (__act ? (' النسخة المعروضة دلوقتي: ' + __act + '.') : '') +
            (e && e.mem ? ' · ذاكرة مستخدمة ' + Math.round(e.mem.used / 1048576) + ' ميجا' : '') +
            (e && e.fileSize ? ' · الملف ' + Math.round(e.fileSize / 1048576) + ' ميجا' : ''), 'warn');
          retryButton(file);
          /* v235: زرار «إعادة المحاولة» بيفضل موجود بعد أي إعادة رسم للشاشة. */
          try { root.__hsxRetryFile = file; } catch (eRF) { }
        });
      }
      go();
    }

    function showPick(f) {
      try { root.__hsxLastUp = null; root.__hsxRetryFile = null; } catch (e) { }
      var nm = $('hsxUpName');
      /* الشريط يبان من أول ما يختار الملف — الملف ممكن يكون 200 ميجا والقراءة
         بتاخد وقت، فالمستخدم لازم يشوف إن فيه حاجة بتحصل. */
      try {
        var bw = $('hsxUpBarWrap'), bf = $('hsxUpFill'), bp = $('hsxUpPct');
        if (bw) bw.hidden = false;
        if (bf) bf.style.width = '0%';
        if (bp) bp.textContent = '0% — مستعد لقراءة ' + Math.round((f.size || 0) / 1048576 * 10) / 10 + ' ميجا · سيب الملف لحد ما يوصل 100%';
      } catch (e) {}
      var box = $('hsxUpPick');
      if (!box) {
        box = document.createElement('div');
        box.id = 'hsxUpPick';
        box.style.cssText = 'margin-top:10px';
        var host = $('hsxUpBarWrap');
        if (host && host.parentNode) host.parentNode.insertBefore(box, host);
      }
      box.innerHTML = '<div class="note" style="margin-bottom:8px">الملف: <b>' + esc(f.name) + '</b> · ' + Math.round(f.size / 1024) + ' كيلوبايت</div>' +
        '<button type="button" id="hsxUpRead" style="width:100%;padding:12px;border-radius:12px;border:none;background:linear-gradient(180deg,#22c55e,#16a34a);color:#052e16;font-weight:800;font-size:15px;cursor:pointer">قراءة الملف</button>';
      var btn = $('hsxUpRead');
      if (btn) btn.onclick = function () {
        if (btn.disabled) return;
        btn.disabled = true;
        btn.style.opacity = '.6';
        btn.textContent = 'بيقرأ… سيب الملف لحد ما يخلص';
        readBak(f);
      };
      if (nm) nm.textContent = 'الملف المختار: ' + f.name;
    }
    /* خانات رفع الملفات (مبيعات · مديونات · مخزون · دفعات · مشتريات · باك):
       قبل كده الخانة كانت بتعرض «محتاج ترفعه» للأبد لأن مفيش onchange كان متوصل
       على الـinput جوه شاشة الرفع. دلوقتي أي ملف بيتقرا لوحده وبيتسجل في خانته. */
    Array.prototype.forEach.call(document.querySelectorAll('#view-upload-x input[data-src], #view-match-x input[data-src]'), function (sinp) {
      sinp.onchange = function () {
        var sf = sinp.files && sinp.files[0];
        if (!sf) return;
        var sid = sinp.dataset.src || '';
        /* v235: خانة الباك بتقبل .bak. لو المستخدم حط JSON، بنوديه لخانة «ملف النسخة (.bak أو JSON)». */
        if (/\.json$/i.test(sf.name || '')) {
          say('«' + sf.name + '» ملف JSON — بيتقرا من خانة «ملف النسخة (.bak أو JSON)» فوق. بفتحهالك والملف معاك.');
          try { root.__hsxPendingCopyFile = sf; } catch (e) { }
          try { showUpload(); } catch (e) { }
          return;
        }
        if (sid === 'bak' || /\.bak$/i.test(sf.name || '')) { showPick(sf); try { readBak(sf); } catch (e) { } return; }
        say('بيقرأ «' + sf.name + '»…');
        srcIngest(sid, sf).then(function (res) {
          say('اتقرأ «' + sf.name + '» — ' + res.rows + ' صف' + (res.lines ? (' · ' + res.lines + ' سطر أصناف') : '') + ' · الأرقام اتحدثت.');
          toast('اتقرأ: ' + sf.name + ' — ' + res.rows + ' صف');
          try { if (typeof renderUpload === 'function') renderUpload(); } catch (e) { }
          try { root.dispatchEvent(new Event('hsbi-local-data')); root.dispatchEvent(new Event('hsbi-refresh')); } catch (e) { }
          try { computeOnce(true); } catch (e) { }
          try { if (typeof rerenderCurrent === 'function') rerenderCurrent(); } catch (e) { }
        }).catch(function (e) { say('مش قادر يقرا الملف: ' + String(e && e.message || e), 'warn'); toast('مش قادر يقرا الملف', 'error'); });
      };
    });
    renderArchiveBox();
    var archBtn = $('hsxArchSave');
    if (archBtn) archBtn.onclick = archivePick;
    if (inp) inp.onchange = function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      var name = String(f.name || '');
      if (!signedIn()) { say('النسخة هتتحمل على الجهاز محليًا — مش هتتنشر للمناديب لحد ما تسجل دخول من «المزيد».', 'warn'); }
      logStep('اختار ملف: ' + name + ' (' + Math.round((f.size || 0) / 1024) + ' كيلوبايت)');
      showPick(f);
      /* ملف .bak: بيبدأ القراءة لوحده أول ما تختار الملف — الزرار تحت للطوارئ بس. */
      if (/\.bak$/i.test(name)) { try { readBak(f); } catch (e) { } return; }
      if (!/\.json$/i.test(name)) {
        say('الملف «' + name + '» مش نسخة. الملفات المقبولة: نسخة JSON من زر «نزّل نسخة» تحت، أو نسخة قاعدة البيانات .bak.', 'warn');
        return;
      }
      /* v234: حد أقصى واضح بدل السكوت على ملف ضخم. */
      var MAXUP = 200 * 1024 * 1024;
      if (Number(f.size || 0) > MAXUP) {
        say('الملف «' + name + '» حجمه ' + Math.round((f.size || 0) / 1048576) + ' ميجا، والحد الأقصى ' + Math.round(MAXUP / 1048576) + ' ميجا. قسّم الملف أو استخدم نسخة أصغر.', 'warn');
        return;
      }
      say('بيقرأ الملف… (' + Math.round((f.size || 0) / 1024) + ' كيلوبايت)');
      var fr = new FileReader();
      fr.onerror = function () { say('مش قادر يقرأ الملف من الجهاز.', 'warn'); };
      fr.onload = function () {
        try {
          var raw = JSON.parse(String(fr.result || ''));
          /* v234: نقبل كمان ملف المحرك {v, raw, report} — نفس اللي بيتحفظ من النسخة. */
          if (raw && !raw.meta && raw.raw && raw.raw.meta) raw = raw.raw;
          if (!raw || !raw.meta) throw new Error('الملف مش نسخة صالحة (مفيش بيانات وصفية). لو الملف من «نزّل نسخة (JSON)» ارفعه زي ما هو، أو استخدم ملف .bak الأصلي.');
          var nd = root.HSBI_DATASET.shape(raw, { filename: name });
          if (!nd || !nd.meta || nd.meta.ok !== true) throw new Error('النسخة ناقصة أو مش مقروءة.');
          nd._raw = raw;
          root.HSBI_USE_DATA(nd, 'local-file');
          try { impRecordImport(name, root.HSBI_GET_DATA() || nd, nd.report || null); } catch (e) { }
          try { computeOnce(true); } catch (e) {}
          var g = root.HSBI_GET_DATA();
          if (g) g.ext = raw.ext || g.ext || {};
          if (root.HSAI_ENGINE) { try { root.HSAI_ENGINE.reset && root.HSAI_ENGINE.reset(); } catch (e) {} try { root.HSAI_ENGINE.invalidate && root.HSAI_ENGINE.invalidate(); } catch (e) {} }
          if (root.HSBI_UI && root.HSBI_UI.refresh) { try { root.HSBI_UI.refresh(); } catch (e) {} }
          writeState({ lastLoad: { at: new Date().toISOString(), file: nd.meta.filename || name, from: nd.meta.period_from || '', to: nd.meta.period_to || '', day: nd.meta.day || '' } });
          ensureBaseline(nd, name);
          publishNow(raw, null);
          /* v235: رقم واحد للمستندات في المنصة كلها — نفس docCounts اللي شاشة التشخيص بتقرا منه. */
          var __dc = null; try { __dc = docCounts(); } catch (eDC) { }
          var __docs = (__dc && typeof __dc.total === 'number') ? __dc.total.toLocaleString('en-US') : String((nd.allInvoices || nd.invoices || []).length);
          var okTxt = 'النسخة اتفتحت: ' + (nd.meta.filename || name) + ' · ' + __docs + ' مستند · ' + (nd.customers || []).length + ' عميل.';
          /* v234: الرسالة بعد إعادة الرسم — قبل كده كانت الشاشة بتمسحها. */
          renderUpload();
          say(okTxt);
          try { toast(okTxt, 'ok'); } catch (e) { }
        } catch (e) {
          say('الملف مش مقروء كنسخة: ' + (e && e.message || e), 'warn');
          try { toast('الملف مش مقروء كنسخة', 'error'); } catch (e2) { }
        }
      };
      fr.readAsText(f);
    };
    /* أزرار «افتح للمندوبين» والواتساب اتشالت بقرار المستخدم — المناديب بيفتحوا نفس اللينك. */
    if (dl) dl.onclick = function () {
      var raw = rawSnapshot();
      if (!raw) { say('جداول النسخة مش متاحة للنزول. افتح نسخة الأول.', 'warn'); return; }
      var m2 = (D() && D().meta) || {};
      var name = 'haj-salama-' + (m2.day || m2.period_to || 'copy') + '.json';
      /* النص بيتعمل مرة واحدة، وبسقف واضح: ملف 199 ميجا بيطلع نص أكبر منه بكتير،
         والتنزيل كان ممكن يوقف الصفحة أو يخلص بالذاكرة. */
      var text = null;
      try { text = JSON.stringify(raw); } catch (e) {
        say('النسخة كبيرة على التنزيل كملف واحد: ' + (e && e.message || e) + '. استخدم نسخة .bak الأصلية بدلها.', 'warn');
        return;
      }
      var MAXTEXT = 180 * 1024 * 1024;
      if (text.length > MAXTEXT) {
        say('النسخة كبيرة على التنزيل كملف JSON واحد (' + Math.round(text.length / 1048576) + ' ميجا نص). ' +
          'استخدم ملف .bak الأصلي — هو المرجع، وبيتقرا بنفس الشاشة.', 'warn');
        text = null; return;
      }
      var blob = new Blob([text], { type: 'application/json' });
      text = null;
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
      say('نزّل الملف: ' + name);
    };
    /* v236: ملف JSON جاي من خانة الباك — بيتحمّل هنا بعد ما الخانة اتظبطت كلها. */
    try {
      if (inp && root.__hsxPendingCopyFile) {
        var __pf = root.__hsxPendingCopyFile; root.__hsxPendingCopyFile = null;
        var __tries = 0;
        var __fire = function () {
          var cur = $('hsxUpInput');
          var done = document.getElementById('hsxUpMsg');
          if (!cur) { if (++__tries < 12) setTimeout(__fire, 150); return; }
          if (done && String(done.textContent || '').trim()) return;   /* اتقرا خلاص */
          try { var __dt = new DataTransfer(); __dt.items.add(__pf); cur.files = __dt.files; cur.dispatchEvent(new Event('change')); } catch (e) { }
          if (++__tries < 12) setTimeout(__fire, 400);
        };
        setTimeout(__fire, 120);
      }
    } catch (e) { }
    activate('view-upload-x', 'رفع النسخة', 'افتح نسخة من الجهاز أو نزّل النسخة النشطة');
  }

  /* ---------- النسخ الاحتياطي ---------- */
  function renderBackup() {
    var v = ensureView('view-backup-x');
    var st = null;
    try { st = (root.HSBI_POLICY && root.HSBI_POLICY.loadState) ? root.HSBI_POLICY.loadState() : null; } catch (e) { st = null; }
    st = st || {};
    var chk = null;
    try { chk = (root.HSBI_POLICY && root.HSBI_POLICY.validateSnapshot) ? root.HSBI_POLICY.validateSnapshot(D()) : null; } catch (e) { chk = null; }
    function slot(title, s, note) {
      if (!s) return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>' + esc(title) + '</h2></div><p class="hint">' + esc(note) + '</p></div>';
      return box(title, [
        ['اسم الملف', s.fileName || NA],
        ['تاريخ الرفع', stamp(s.uploadedAt)],
        ['عدد السجلات', s.recordCount == null ? NA : Number(s.recordCount).toLocaleString('en-US')],
        ['الحالة', s.status || NA],
        ['البصمة', s.fingerprint ? String(s.fingerprint).slice(0, 24) : NA]
      ]);
    }
    var checks = '';
    if (chk && Array.isArray(chk.checks)) {
      checks = '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>فحص النسخة النشطة</h2></div><div class="ledger-box">' +
        chk.checks.map(function (c) {
          return '<div class="ledger-row"><span>' + esc(c.label) + '</span><b>' + (c.pass ? '✔ ' : '✖ ') + esc(c.detail) + '</b></div>';
        }).join('') + '</div><p class="hint">' + (chk.ok ? 'النسخة النشطة مكتملة.' : 'النسخة النشطة ناقصة — الأرقام المعتمدة عليها متوقفة.') + '</p></div>';
    }
    var last = st.lastImport
      ? box('آخر استيراد', [['الملف', st.lastImport.fileName || NA], ['النوع', st.lastImport.slot || NA], ['الوقت', stamp(st.lastImport.at)], ['النتيجة', st.lastImport.ok ? 'ناجح' : 'فاشل'], ['السبب', st.lastImport.reason || '—'], ['عدد السجلات', st.lastImport.recordCount == null ? NA : Number(st.lastImport.recordCount).toLocaleString('en-US')]])
      : '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>آخر استيراد</h2></div><p class="hint">مفيش استيراد مسجّل على الجهاز.</p></div>';
    v.innerHTML =
      '<div class="note note-warn" style="margin-bottom:10px">النسخة الأساسية بتتسجل مرة واحدة ومش بتتعدّل. نسخة التشغيل اليومية بتتستبدل بالكامل بعد ما تفحص.</div>' +
      slot('النسخة الأساسية الدائمة', st.main, 'لسه مفيش نسخة أساسية متثبتة على الجهاز. بتتسجل لما ترفع نسخة وتختار «النسخة الأساسية».') +
      slot('نسخة التشغيل اليومية', st.daily, 'مفيش نسخة تشغيل يومية مسجّلة على الجهاز.') +
      last + checks;
    activate('view-backup-x', 'النسخ الاحتياطي', 'النسخة الأساسية ونسخة التشغيل وفحص السلامة');
  }

  /* ---------- الخزنة (النسخة المشفرة) ---------- */
  function vaultDbName() {
    return 'hsbi-offline:' + String((root.location && root.location.pathname) || '/').replace(/index\.html$/, '');
  }
  function vaultRead(cb) {
    try {
      var r = indexedDB.open(vaultDbName(), 1);
      r.onupgradeneeded = function () { try { r.result.createObjectStore('encrypted'); } catch (e) {} };
      r.onsuccess = function () {
        var db = r.result;
        try {
          var t = db.transaction('encrypted', 'readonly');
          var q = t.objectStore('encrypted').get('copy');
          q.onsuccess = function () { try { db.close(); } catch (e) {} cb(q.result || null); };
          q.onerror = function () { try { db.close(); } catch (e) {} cb(null); };
        } catch (e) { try { db.close(); } catch (e2) {} cb(null); }
      };
      r.onerror = function () { cb(null); };
    } catch (e) { cb(null); }
  }
  function renderVault() {
    var v = ensureView('view-vault-x');
    var head = '<div class="note note-warn" style="margin-bottom:10px">الخزنة نسخة مشفّرة بتتحفظ على الجهاز بكلمة سر. مفيش أي حاجة بتطلع من الجهاز، ومسح بيانات المتصفح بيمسحها.</div>';
    v.innerHTML = head + '<div id="hsxVaultBox"><div class="card"><div class="sec-head"><h2>حالة الخزنة</h2></div><p class="hint">بيقرأ…</p></div></div>';
    activate('view-vault-x', 'الخزنة', 'النسخة المشفّرة المحفوظة على الجهاز');
    var done = false;
    function finish(rec) {
      if (done) return; done = true;
      var b = $('hsxVaultBox');
      if (!b) return;
      if (!rec) {
        b.innerHTML = '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>حالة الخزنة</h2></div>' +
          '<p class="hint">مفيش نسخة مشفّرة محفوظة على الجهاز. الخزنة بتتحفظ بكلمة سر من جهازك، ومسح بيانات المتصفح بيمسحها.</p></div>';
        return;
      }
      b.innerHTML = box('النسخة المشفّرة المحفوظة', [
        ['آخر حفظ', stamp(rec.savedAt)],
        ['آخر فترة', rec.periodTo || NA],
        ['الحجم المشفّر', kbytes(rec.bytes != null ? rec.bytes : (rec.body && rec.body.byteLength))],
        ['إصدار الكود', verLine()],
        ['المرحلة', (root.HSX && root.HSX._stage) || 'مفيش قراءة حصلت'],
        ['الذاكرة المستخدمة', memLine()],
        ['ذاكرة الجهاز', devLine()],
        ['سقوف القراءة', capsLine()],
        ['الحالة', 'محفوظة على الجهاز · محتاجة كلمة السر للفتح']
      ]);
    }
    vaultRead(finish);
    setTimeout(function () { finish(null); }, 1500);
  }

  /* ---------- المستخدمين / الرسائل / سجل الدخول (حالة محلية فاضية) ---------- */
  function emptyScreen(key, id, title, sub, head, lines) {
    var v = ensureView(id);
    v.innerHTML = '<div class="note note-warn" style="margin-bottom:10px">' + esc(head) + '</div>' +
      '<div class="card"><div class="sec-head"><h2>' + esc(title) + '</h2></div>' +
      '<p class="hint">' + lines.map(esc).join('<br>') + '</p></div>';
    activate(id, title, sub);
  }
  /* ===== v173: شاشة المستخدمين (موافقة/رفض/إيقاف/مسح) — زي المنصة القديمة ===== */
  function usersFbReady() { return !!(HSXA.fb && HSXA.fb.F && HSXA.fb.db); }
  var __usersCache = {}, __visitsLast = {};

  /* ===== v214: الحصة اليومية لفايربيز =====
     شاشة المستخدمين كانت بتقرا 1000 مستند زيارات، وبعد ما تخلص بتنادي showUsers()
     تاني → قراءة 1000 تانية… لوب لانهائي بيحرق الـ50,000 قراءة. دلوقتي:
     - 100 مستند بالكتير لأي قايمة.
     - كاش 10 دقايق للحسابات و30 دقيقة للزيارات، وإعادة الرسم من الذاكرة.
     - مفيش أي نداء بيعيد نفسه. */
  var __usersRows = [], __usersBusy = false;
  var USERS_TTL = 24 * 60 * 60 * 1000, VISITS_TTL = 24 * 60 * 60 * 1000;
  function usersCacheGet(anyAge) {
    try {
      var c = JSON.parse(root.localStorage.getItem('hsx.users.v1') || 'null');
      if (c && Array.isArray(c.rows)) {
        if (anyAge || (Date.now() - (Number(c.at) || 0)) < USERS_TTL) return c.rows;
      }
    } catch (e) { }
    return null;
  }
  function usersCacheSave(rows) { try { root.localStorage.setItem('hsx.users.v1', JSON.stringify({ at: Date.now(), rows: rows })); } catch (e) { } }
  function usersCacheClear() { try { root.localStorage.removeItem('hsx.users.v1'); } catch (e) { } }
  function visitsListCacheGet() {
    try {
      var c = JSON.parse(root.localStorage.getItem('hsx.visitsList.v1') || 'null');
      if (c && Array.isArray(c.list) && (Date.now() - (Number(c.at) || 0)) < VISITS_TTL) return c.list;
    } catch (e) { }
    return null;
  }
  function visitsListCacheSave(list) {
    try { root.localStorage.setItem('hsx.visitsList.v1', JSON.stringify({ at: Date.now(), list: list })); } catch (e) { }
  }
  function visitsMapFromList(list) {
    var map = {};
    (list || []).forEach(function (x) { var uid = String(x.uid || ''); var at = Number(x.at) || 0; if (uid && at > (map[uid] || 0)) map[uid] = at; });
    return map;
  }
  function visitsLastMap(force) {
    if (!force) {
      var list = visitsListCacheGet();
      if (list) { __visitsCache = list; __visitsLast = visitsMapFromList(list); return Promise.resolve(__visitsLast); }
      try {
        var c = JSON.parse(root.localStorage.getItem('hsx.visits.v1') || 'null');
        if (c && c.map && (Date.now() - (Number(c.at) || 0)) < VISITS_TTL) { __visitsLast = c.map; return Promise.resolve(c.map); }
      } catch (e) { }
    }
    var F = HSXA.fb.F;
    return F.getDocs(F.query(F.collection(HSXA.fb.db, 'company', 'data', 'visits'), F.orderBy('at', 'desc'), F.limit(100)))
      .then(function (vs) {
        var rows = [];
        vs.forEach(function (d) { rows.push(d.data() || {}); });
        var map = visitsMapFromList(rows);
        __visitsCache = rows; __visitsLast = map;
        visitsListCacheSave(rows);
        try { root.localStorage.setItem('hsx.visits.v1', JSON.stringify({ at: Date.now(), map: map })); } catch (e) { }
        showReadNotice('');
        return map;
      }).catch(function (e) { showReadNotice(authReadNotice((e && e.code) || snapErrText(e))); throw e; });
  }
  function seenText(u) {
    var vN = Number(u.visits) || 0, seen = Number(u.lastSeen) || 0;
    var vLast = Number((__visitsLast || {})[u.uid]) || 0;
    if (vLast > seen) seen = vLast;
    if (!vN && !seen) return 'مادخلش من بعد التحديث';
    var when = seen ? String(new Date(seen).toISOString()).slice(0, 16).replace('T', ' ') : '—';
    return 'دخل ' + (vN || 1) + ' مرة · آخر ظهور ' + when;
  }
  function usersRender(boxEl) {
    boxEl = boxEl || $('hsxUsersBox');
    if (!boxEl) return;
    var rows = __usersRows.slice();
    if (!rows.length) { boxEl.innerHTML = '<div class="note">مفيش حسابات لسه.</div>'; return; }
    rows.sort(function (a, b) {
      var pa = a.status === 'pending' ? 0 : 1, pb = b.status === 'pending' ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return (Number(b.lastSeen) || 0) - (Number(a.lastSeen) || 0);
    });
    boxEl.innerHTML = '<div style="display:flex;justify-content:flex-end;margin:0 0 8px"><button type="button" class="chip chip-quiet" id="hsxUsersRefresh">تحديث</button></div>' + rows.map(function (u) {
      var st = u.status || 'pending';
      var tag = st === 'approved' ? '<span class="tag tag-ok">مفعّل</span>'
        : st === 'pending' ? '<span class="tag tag-warn">مستني موافقة</span>'
          : st === 'rejected' ? '<span class="tag tag-warn">مرفوض</span>' : '<span class="tag tag-mute">موقوف</span>';
      var isOwn = isOwnerUid(u.uid);
      var roleTag = isOwn ? ' <span class="tag tag-info">مالك</span>' : (u.role === 'manager' || u.role === 'admin' ? ' <span class="tag tag-info">مدير</span>' : '');
      var btns = [];
      if (!isOwn) {
        if (st !== 'approved') btns.push('<button type="button" class="chip" data-uact="approve" data-uid="' + esc(u.uid) + '">موافقة</button>');
        if (st === 'pending') btns.push('<button type="button" class="chip chip-quiet" data-uact="reject" data-uid="' + esc(u.uid) + '">رفض</button>');
        if (st === 'approved') btns.push('<button type="button" class="chip chip-quiet" data-uact="disable" data-uid="' + esc(u.uid) + '">إيقاف</button>');
        if (hsxIsOwner()) btns.push('<button type="button" class="chip chip-quiet" data-uact="role" data-uid="' + esc(u.uid) + '" data-cur="' + esc(String(u.role || '')) + '">' + (u.role === 'manager' ? 'شيل المدير' : 'خلّيه مدير') + '</button>');
        btns.push('<button type="button" class="chip chip-quiet" data-uact="delete" data-uid="' + esc(u.uid) + '">مسح</button>');
      }
      return '<div class="hsx-card" style="margin-bottom:8px"><div class="hsx-card-h"><span>' + esc(u.name || u.email || u.uid) + roleTag + ' ' + tag + '</span></div>' +
        '<div class="item-sub">' + esc(u.email || '') + (u.phone ? (' · ' + esc(u.phone)) : '') + '</div>' +
        '<div class="item-sub" data-seen="' + esc(u.uid) + '">' + esc(seenText(u)) + '</div>' +
        (btns.length ? '<div class="chips" style="margin-top:6px">' + btns.join('') + '</div>' : '') + '</div>';
    }).join('');
    var rf = $('hsxUsersRefresh');
    if (rf) rf.onclick = function () {
      rf.disabled = true; rf.textContent = 'بيحدّث…';
      usersCacheClear();
      try { root.localStorage.removeItem('hsx.visits.v1'); } catch (e) { }
      __visitsLast = {};
      try { showUsers(); } catch (e) { }
    };
    Array.prototype.forEach.call(boxEl.querySelectorAll('[data-uact]'), function (b) {
      b.onclick = function () { b.disabled = true; userAct(b.dataset.uid, b.dataset.uact, b.dataset.cur || ''); };
    });
    /* آخر ظهور: من الكاش أو قراءة واحدة (100 مستند) — مش في كل رسم. */
    visitsLastMap().then(function () {
      Array.prototype.forEach.call(boxEl.querySelectorAll('[data-seen]'), function (el) {
        var id = String(el.getAttribute('data-seen') || '');
        for (var i = 0; i < __usersRows.length; i++) {
          if (String(__usersRows[i].uid) === id) { el.textContent = seenText(__usersRows[i]); break; }
        }
      });
    }).catch(function () { });
  }
  function showUsers() {
    /* v257: الحارس على العمل نفسه مش على الزر بس. */
    if (!hsxIsManager()) { try { toast('المستخدمين للمالك أو المدير فقط', 'error'); } catch (e) {} return; }
    var v = ensureView('view-users-x');
    v.innerHTML = toolbar('المستخدمين', 'حسابات المنصة · الموافقة والصلاحيات') +
      '<div id="hsxUsersBox"><div class="hint" style="margin:10px 0">بيقرأ الحسابات…</div></div>';
    current = 'users';
    reapply();
    activate('view-users-x', 'المستخدمين', 'حسابات المنصة · الموافقة والصلاحيات');
    var boxEl = $('hsxUsersBox');
    if (!hsxIsManager()) { if (boxEl) boxEl.innerHTML = '<div class="note note-warn">الشاشة دي للمالك والمدير فقط.</div>'; return; }
    if (!usersFbReady()) { if (boxEl) boxEl.innerHTML = '<div class="note note-warn">محتاج تسجيل دخول حقيقي عشان الحسابات تظهر.</div>'; return; }
    var F = HSXA.fb.F;
    var __uc = usersCacheGet();
    if (__uc) { __usersRows = __uc; usersRender(boxEl); return; }
    /* v214: حارس — مفيش قراءتين متوازيتين لنفس القايمة. */
    if (__usersBusy) { usersRender(boxEl); return; }
    __usersBusy = true;
    F.getDocs(F.query(F.collection(HSXA.fb.db, 'users'), F.limit(100))).then(function (snap) {
      var rows = [];
      __usersCache = {};
      snap.forEach(function (d) { var o = Object.assign({ uid: d.id }, d.data() || {}); rows.push(o); __usersCache[d.id] = o; });
      __usersRows = rows;
      usersCacheSave(rows);
      __usersBusy = false;
      showReadNotice('');
      usersRender(boxEl);
    }).catch(function (e) {
      __usersBusy = false;
      var old = usersCacheGet(true);
      if (old) { __usersRows = old; showReadNotice(authReadNotice((e && e.code) || snapErrText(e))); usersRender(boxEl); return; }
      if (boxEl) boxEl.innerHTML = '<div class="note note-warn">' + esc(authReadNotice((e && e.code) || snapErrText(e))) + '</div>';
      hsxLogErr('showUsers', e);
    });
  }
  /* v206: سبب واضح لأي فشل في زراير الحسابات. */
  function userActWhy(e) {
    var c = String((e && (e.code || e.message)) || e || '');
    if (c.indexOf('permission-denied') >= 0) return 'القواعد رفضت الكتابة (permission-denied)';
    if (c.indexOf('unauthenticated') >= 0) return 'الجلسة انتهت — ادخل تاني';
    if (c.indexOf('unavailable') >= 0) return 'مفيش اتصال بالسيرفر';
    if (c.indexOf('not-found') >= 0) return 'المستند مش موجود';
    return c || 'سبب غير معروف';
  }
  function userAct(uid, act, curRoleIn) {
    if (!usersFbReady() || !uid) return;
    if (isOwnerUid(uid)) { toast('حساب المالك ما يتغيّرش من هنا', 'error'); return; }
    var __label = act === 'approve' ? 'الموافقة' : act === 'reject' ? 'الرفض'
      : act === 'disable' ? 'الإيقاف' : act === 'delete' ? 'المسح' : act === 'role' ? 'تغيير الدور' : 'العملية';
    var F = HSXA.fb.F, ref = F.doc(HSXA.fb.db, 'users', uid);
    var p;
    /* v206: الموافقة بتكتب status + decidedAt بس — القواعد بتسمح بالحقلين دول للمدير،
       وأي حقل زيادة (role / approvedBy) بيخلي الكتابة تترفض لغير المالك. */
    if (act === 'approve') p = F.setDoc(ref, { status: 'approved', decidedAt: Date.now() }, { merge: true });
    else if (act === 'reject') p = F.setDoc(ref, { status: 'rejected', decidedAt: Date.now() }, { merge: true });
    else if (act === 'disable') p = F.setDoc(ref, { status: 'disabled', decidedAt: Date.now() }, { merge: true });
    else if (act === 'delete') { if (!root.confirm || root.confirm('تمسح الحساب ده من قايمة المستخدمين؟')) p = F.deleteDoc(ref); else return; }
    else if (act === 'role') {
      /* v206: الترقية لمدير للمالك بس، ومش لنفسه، ولحساب مفعّل بس. */
      if (!hsxIsOwner()) { toast('الترقية لمدير للمالك فقط', 'error'); return; }
      if (uid === ((HSXA.user && HSXA.user.uid) || '')) { toast('مش هتقدر تغيّر دورك بنفسك', 'error'); return; }
      /* الدور الحالي بييجي من الزرار نفسه (data-cur) — القراءة من كاش فاضي كانت
         بتخلي «شيل المدير» يكتب manager تاني فمافيش حاجة بتتغير. */
      var curRole = String(curRoleIn || '').trim();
      var __labelRole = curRole === 'manager' ? 'التنزيل لمستخدم' : 'الترقية لمدير';
      p = curRole === 'manager'
        ? F.setDoc(ref, { role: 'user' }, { merge: true })
        : F.setDoc(ref, { role: 'manager', approvedBy: (HSXA.user && HSXA.user.uid) || '', approvedAt: Date.now() }, { merge: true });
    }
    if (!p) return;
    /* النتيجة بتظهر بالاسم، والقائمة بتتقرأ تاني من السحابة في الحالتين —
       لو نجحت الحساب بيتحدّث فورًا، ولو فشلت بنقول السبب بالظبط. */
    p.then(function () {
      toast((__labelRole || __label) + ' تمت ✓');
      usersCacheClear();
      try { showUsers(); } catch (eR) { }
    }).catch(function (e) {
      toast(__label + ' ما تمتش — ' + userActWhy(e), 'error');
      try { showUsers(); } catch (eR) { }
    });
  }

  /* ===== v173: تبويب «الدخول» — سطر لكل دخول + عدد المرات وآخر دخول (للمالك) ===== */
  var __visitsCache = null, __visitsFor = '';
  function fmtWhen(ms) {
    try { return String(new Date(Number(ms)).toISOString()).slice(0, 16).replace('T', ' '); } catch (e) { return '—'; }
  }
  function showVisits() {
    /* v257: نفس الحارس — سجل الدخول مش للمندوب من أي مسار. */
    if (!hsxIsManager()) { try { toast('سجل الدخول للمالك أو المدير فقط', 'error'); } catch (e) {} return; }
    var v = ensureView('view-visits-x');
    v.innerHTML = toolbar('الدخول', 'مين دخل · إمتى · من أنهي جهاز') + '<div id="hsxVisitsBox"><div class="hint" style="margin:10px 0">بيقرأ سجل الدخول…</div></div>';
    current = 'visits';
    reapply();
    activate('view-visits-x', 'الدخول', 'مين دخل · إمتى · من أنهي جهاز');
    var boxEl = $('hsxVisitsBox');
    if (!hsxIsManager()) { if (boxEl) boxEl.innerHTML = '<div class="note note-warn">تبويب الدخول للمالك أو المدير فقط.</div>'; return; }
    if (!usersFbReady()) {
      /* من غير دخول حقيقي: بنعرض السجل المحلي بنفس الجدول بدل صفحة فاضية */
      var local = (root.HSX_LOGIN && root.HSX_LOGIN.list && root.HSX_LOGIN.list()) || [];
      var mapped = local.map(function (r) {
        return { uid: r.email, name: r.email, email: r.email, role: '', at: Date.parse(r.at) || 0, dev: r.device || '', action: r.action };
      }).filter(function (r) { return r.action === 'دخول' || !r.action; });
      if (!boxEl) return;
      boxEl.innerHTML = '<div class="note" style="margin-bottom:8px;white-space:normal">سجل محلي على الجهاز ده (' + mapped.length + ' دخول). سجل السحابة لكل الأجهزة بيظهر بعد تسجيل دخول حقيقي.</div>';
      if (mapped.length) renderVisitsList(boxEl, mapped, '');
      return;
    }
    var F = HSXA.fb.F;
    /* v214: 100 مستند بالكتير + كاش 30 دقيقة (كان 1000 مستند في كل فتح). */
    var __cachedVisits = visitsListCacheGet();
    if (__cachedVisits) { __visitsCache = __cachedVisits; renderVisitsList(boxEl, __cachedVisits, ''); return; }
    F.getDocs(F.query(F.collection(HSXA.fb.db, 'company', 'data', 'visits'), F.orderBy('at', 'desc'), F.limit(100)))
      .then(function (snap) {
        var list = [];
        snap.forEach(function (d) { list.push(d.data() || {}); });
        __visitsCache = list;
        visitsListCacheSave(list);
        try { root.localStorage.setItem('hsx.visits.v1', JSON.stringify({ at: Date.now(), map: visitsMapFromList(list) })); } catch (eVW) { }
        showReadNotice('');
        renderVisitsList(boxEl, list, '');
      }).catch(function (e) {
        showReadNotice(authReadNotice((e && e.code) || snapErrText(e)));
        if (boxEl) boxEl.innerHTML = '<div class="note note-warn">' + esc(authReadNotice((e && e.code) || snapErrText(e))) + '</div>';
        hsxLogErr('showVisits', e);
      });
  }
  function renderVisitsList(boxEl, list, uidFilter) {
    if (!boxEl) return;
    if (uidFilter) {
      var mine = list.filter(function (v) { return v.uid === uidFilter; });
      var nm = (mine[0] && (mine[0].name || mine[0].email)) || '';
      boxEl.innerHTML = '<button type="button" class="chip" id="hsxVisitsBack">→ رجوع</button>' +
        '<div class="sec-head" style="margin-top:8px"><h2>' + esc(nm) + ' — ' + mine.length + ' دخول</h2></div>' +
        '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>الوقت</th><th>الجهاز</th><th>الدور</th></tr></thead><tbody>' +
        (mine.map(function (v) {
          return '<tr><td>' + esc(fmtWhen(v.at)) + '</td><td>' + esc(v.dev || '—') + '</td><td>' + esc(v.role || '—') + '</td></tr>';
        }).join('') || '<tr><td colspan="3" class="empty">مفيش دخول مسجّل.</td></tr>') +
        '</tbody></table></div>';
      var bk = $('hsxVisitsBack'); if (bk) bk.onclick = function () { renderVisitsList(boxEl, list, ''); };
      return;
    }
    var m = {};
    list.forEach(function (v) {
      var k = v.uid || 'unknown';
      if (!m[k]) m[k] = { uid: k, name: '', email: '', role: '', c: 0, last: 0, dev: '' };
      m[k].c++;
      if ((Number(v.at) || 0) > m[k].last) { m[k].last = Number(v.at) || 0; m[k].dev = v.dev || ''; }
      if (v.name) m[k].name = v.name;
      if (v.email) m[k].email = v.email;
      if (v.role) m[k].role = v.role;
    });
    var L = Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.last - a.last; });
    boxEl.innerHTML = '<div class="note" style="margin-bottom:8px">إجمالي ' + list.length + ' دخول · ' + L.length + ' حساب</div>' +
      '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>الحساب</th><th>مرات الدخول</th><th>آخر دخول</th><th>الجهاز</th></tr></thead><tbody>' +
      (L.map(function (u) {
        return '<tr data-visit="' + esc(u.uid) + '" style="cursor:pointer"><td><b>' + esc(u.name || u.email || u.uid) + '</b>' + (u.role === 'owner' ? ' <span class="tag tag-info">مالك</span>' : u.role === 'manager' ? ' <span class="tag tag-info">مدير</span>' : '') + '</td>' +
          '<td class="n">' + u.c + '</td><td>' + esc(fmtWhen(u.last)) + '</td><td>' + esc(u.dev || '—') + '</td></tr>';
      }).join('') || '<tr><td colspan="4" class="empty">لسه مفيش تسجيل دخول.</td></tr>') +
      '</tbody></table></div>';
    Array.prototype.forEach.call(boxEl.querySelectorAll('[data-visit]'), function (tr) {
      tr.onclick = function () { renderVisitsList(boxEl, list, tr.getAttribute('data-visit')); };
    });
  }


  /* ===== ملاحظات العملاء: تُكتب من كارت العميل، تتحفظ على الجهاز بالاسم والوقت،
     وتظهر في «الرسائل» للمالك/المدير بعدّاد غير مقروء. ===== */
  var NOTES_KEY = 'hsx-notes-v1';
  function notesRead() {
    try { var a = JSON.parse(root.localStorage.getItem(NOTES_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function notesWrite(a) { try { root.localStorage.setItem(NOTES_KEY, JSON.stringify(a.slice(-500))); } catch (e) {} }
  function whoAmI() {
    try { var u = root.HSBI_TEST_AUTH && root.HSBI_TEST_AUTH.user; return (u && (u.email || u.uid)) || 'مستخدم محلي'; } catch (e) { return 'مستخدم محلي'; }
  }
  root.HSX_NOTES = {
    add: function (code, name, text) {
      var a = notesRead();
      a.push({ id: 'n' + Date.now(), code: String(code == null ? '' : code), name: String(name || ''), text: String(text || ''), by: whoAmI(), at: new Date().toISOString(), read: false });
      notesWrite(a);
      return a[a.length - 1];
    },
    forCustomer: function (code) {
      return notesRead().filter(function (n) { return String(n.code) === String(code == null ? '' : code); });
    },
    list: function () { return notesRead().slice().reverse(); },
    unread: function () { return notesRead().filter(function (n) { return !n.read; }).length; },
    markAllRead: function () { var a = notesRead(); a.forEach(function (n) { n.read = true; }); notesWrite(a); }
  };

  function showMessages() {
    var rows = (root.HSX_NOTES ? root.HSX_NOTES.list() : []);
    var unread = (root.HSX_NOTES ? root.HSX_NOTES.unread() : 0);
    var el = document.getElementById('view-messages-x');
    if (!el) {
      el = document.createElement('section');
      el.id = 'view-messages-x'; el.className = 'view';
      (document.querySelector('main') || document.body).appendChild(el);
    }
    hideCustom('view-messages-x');
    var __t = document.getElementById('pageTitle'), __s = document.getElementById('pageSub');
    if (__t) __t.textContent = 'الرسائل';
    if (__s) __s.textContent = 'ملاحظات ورسائل جوه المنصة';
    current = 'messages';
    el.innerHTML = '<div class="sec-head"><h2>الرسائل والملاحظات (' + rows.length + (unread ? ' · غير مقروء ' + unread : '') + ')</h2>' +
      (unread ? '<button type="button" class="chip" id="hsxNotesRead">تعلّم الكل مقروء</button>' : '') + '</div>' +
      (rows.length ? '<div class="list">' + rows.map(function (n) {
        var t = (function (v) { try { var d = new Date(v); return isFinite(d.getTime()) ? d.toLocaleString('ar-EG') : ''; } catch (e) { return ''; } })(n.at);
        return '<div class="item-row"><div class="item-main"><div class="item-title">' + esc(n.name || ('كود ' + n.code)) + ' <span class="tag tag-info">ملاحظة</span></div>' +
          '<div class="item-sub" style="white-space:normal">' + esc(n.text) + '</div>' +
          '<div class="item-sub">' + esc(n.by || '') + ' · ' + esc(t) + ' · كود ' + esc(n.code) + '</div></div></div>';
      }).join('') + '</div>' : '<div class="empty">مفيش ملاحظات لسه. اكتب ملاحظة من كارت العميل.</div>');
    /* مش بنعلّم كل حاجة مقروءة أول ما تفتح — المستخدم هو اللي يقرر. */
    var mk = document.getElementById('hsxNotesRead');
    if (mk) mk.onclick = function () { try { root.HSX_NOTES.markAllRead(); } catch (e) {} showMessages(); };
    current = 'messages'; reapply();
  }
  /* ===== سجل الدخول (محلي — منفصل تمامًا عن بيانات العملاء والفواتير) =====
     بيتحفظ في localStorage تحت مفتاح خاص، فرفع نسخة .bak جديدة مش بيمسحه. */
  var LOGIN_KEY = 'hsx-login-log-v1';
  var LOGIN_MAX = 800;
  function loginLogRead() {
    try { var a = JSON.parse(localStorage.getItem(LOGIN_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function loginLogWrite(arr) {
    try { localStorage.setItem(LOGIN_KEY, JSON.stringify(arr.slice(0, LOGIN_MAX))); return true; } catch (e) { return false; }
  }
  function deviceLabel() {
    var ua = String((root.navigator && root.navigator.userAgent) || '');
    var os = /Android/i.test(ua) ? 'أندرويد' : (/iPhone|iPad|iPod/i.test(ua) ? 'آيفون/آيباد' : (/Windows/i.test(ua) ? 'ويندوز' : (/Mac OS X/i.test(ua) ? 'ماك' : (/Linux/i.test(ua) ? 'لينكس' : 'جهاز تاني'))));
    var br = /Edg\//i.test(ua) ? 'Edge' : (/OPR\/|Opera/i.test(ua) ? 'Opera' : (/Chrome\//i.test(ua) ? 'كروم' : (/Firefox\//i.test(ua) ? 'فايرفوكس' : (/Safari\//i.test(ua) ? 'سفاري' : 'متصفح'))));
    return os + ' · ' + br;
  }
  function loginRecord(email, action, note) {
    var a = loginLogRead();
    a.unshift({ email: String(email || '—'), action: String(action || 'دخول'), at: new Date().toISOString(), device: deviceLabel(), note: String(note || '') });
    loginLogWrite(a);
    try { renderLoginLogIfOpen(); } catch (e) { }
    return true;
  }
  function loginSummary() {
    var a = loginLogRead(), by = {};
    a.forEach(function (r) {
      if (r.action !== 'دخول') return;
      var o = by[r.email] || (by[r.email] = { email: r.email, count: 0, last: '', device: '' });
      o.count++;
      if (!o.last || r.at > o.last) { o.last = r.at; o.device = r.device; }
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (x, y) { return String(y.last).localeCompare(String(x.last)); });
  }
  function fmtStamp(iso) {
    if (!iso) return '—';
    try {
      var d = new Date(iso);
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' · ' + p(d.getHours()) + ':' + p(d.getMinutes());
    } catch (e) { return String(iso); }
  }
  function loginLogHtml() {
    var a = loginLogRead().slice(0, 60), sum = loginSummary();
    var sumBody = sum.length ? sum.map(function (o) {
      return '<div class="ledger-row"><span>' + esc(o.email) + '<br><small style="opacity:.7">' + esc(o.device || '') + '</small></span>' +
        '<b>' + o.count + ' دخول · آخر ' + esc(fmtStamp(o.last)) + '</b></div>';
    }).join('') : '<div class="empty">مفيش دخول مسجّل لحد الآن.</div>';
    var rows = a.length ? a.map(function (r) {
      var cls = r.action === 'دخول' ? 'c-ok' : (r.action === 'خروج' ? 'c-mute' : 'c-bad');
      return '<div class="ledger-row"><span>' + esc(r.email) + '<br><small style="opacity:.7">' + esc(r.device) + (r.note ? ' · ' + esc(r.note) : '') + '</small></span>' +
        '<b class="' + cls + '">' + esc(r.action) + ' · ' + esc(fmtStamp(r.at)) + '</b></div>';
    }).join('') : '<div class="empty">مفيش أي عملية دخول مسجّلة على الجهاز.</div>';
    return '<div class="card"><div class="sec-head"><h2>ملخص الحسابات</h2></div>' + sumBody + '</div>' +
      '<div class="card"><div class="sec-head"><h2>آخر العمليات</h2></div>' + rows +
      '<div class="hint" style="margin-top:8px">السجل على الجهاز ده بس، ومنفصل عن بيانات العملاء والفواتير — رفع نسخة جديدة مش بيمسحه.</div></div>';
  }
  function renderLoginLogIfOpen() {
    var v = $('view-login-x');
    if (!v || !v.classList || !v.classList.contains('active')) return;
    var body = v.querySelector('.hsx-login-body');
    if (body) body.innerHTML = loginLogHtml();
  }
  function showLogin() {
    var v = ensureView('view-login-x');
    v.innerHTML = toolbar('سجل الدخول', 'مين دخل · امتى · من أنهي جهاز — للمالك والمدير') +
      '<div class="chips" style="margin-bottom:10px">' +
      '<button type="button" class="chip" id="hsxLogRefresh">تحديث</button>' +
      '<button type="button" class="chip chip-quiet" id="hsxLogClear">مسح السجل</button></div>' +
      '<div class="hsx-login-body">' + loginLogHtml() + '</div>';
    var rf = $('hsxLogRefresh'); if (rf) rf.onclick = function () { showLogin(); };
    var cl = $('hsxLogClear');
    if (cl) cl.onclick = function () {
      if (!hsxIsManager()) { toast('مسح سجل الدخول للمالك أو المدير فقط', 'error'); return; }
      if (!root.confirm || root.confirm('تمسح سجل الدخول من الجهاز؟')) { loginLogWrite([]); showLogin(); toast('اتمسح سجل الدخول'); }
    };
    current = 'login';
    reapply();
    activate('view-login-x', 'سجل الدخول', 'مين دخل · امتى · من أنهي جهاز');
  }
  root.HSX_LOGIN = { record: loginRecord, list: loginLogRead, summary: loginSummary, clear: function () { return loginLogWrite([]); } };

  /* ---------- رجوع + حفظ مكان الشاشة ---------- */
  var STORE = 'hsx-ui-state-v1';
  function readState() { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; } }
  function writeState(patch) {
    try { var st = readState(); Object.keys(patch).forEach(function (k) { st[k] = patch[k]; }); localStorage.setItem(STORE, JSON.stringify(st)); } catch (e) {}
  }
  var __routeBackActive = false;
  function saveScroll() { writeState({ scroll: Math.round(window.scrollY || 0) }); }
  function recordRoute(key) {
    if (!key) return;
    var st = readState(), hist = Array.isArray(st.hist) ? st.hist.slice() : [];
    if (!__routeBackActive) {
      var from = current || st.view || 'home';
      if (from !== key) hist.push(from);
      hist = hist.slice(-20);
    }
    writeState({ hist: hist, view: key, scroll: 0 });
  }
  function restoreScroll() {
    var st = readState();
    if (st.scroll == null) return;
    setTimeout(function () { window.scrollTo(0, Number(st.scroll) || 0); }, 30);
  }
  function ensureBack() {
    if ($('hsxBack')) return;
    var bar = document.createElement('div');
    bar.id = 'hsxBackBar';
    bar.style.cssText = 'display:none;margin:0 0 10px 0';
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'hsxBack';
    b.setAttribute('aria-label', 'رجوع');
    b.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:10px;border:1px solid rgba(148,163,184,.35);background:rgba(148,163,184,.08);color:inherit;font:inherit;font-size:13px;cursor:pointer';
    b.innerHTML = '<span aria-hidden="true">→</span><span>رجوع</span>';
    b.onclick = function () {
      var state = readState(), hist = Array.isArray(state.hist) ? state.hist.slice() : [];
      var prev = hist.pop();
      prev = prev && prev !== 'back' ? prev : 'home';
      writeState({ hist: hist, view: prev, scroll: 0 });
      __routeBackActive = true;
      try { focusGo(prev); } catch (e) { navigate(prev, true); }
      __routeBackActive = false;
    };
    bar.appendChild(b);
    var c = document.querySelector('.container');
    if (c) c.insertBefore(bar, c.firstChild); else document.body.appendChild(bar);
  }
  function refreshBack(view) {
    var bar = $('hsxBackBar');
    if (bar) bar.style.display = (view && view !== 'home') ? 'block' : 'none';
  }
  function navigate(key, isBack) {
    var known = { suppliers: 1, prices: 1, diag: 1, upload: 1, backup: 1, vault: 1, users: 1, messages: 1, login: 1 };
    if (!known[key]) hideCustom(null);
    saveScroll();
    if (known[key] && root.HSX && root.HSX[key]) { root.HSX[key](); }
    else if (root.HSBI_UI && root.HSBI_UI.go) { root.HSBI_UI.go(key); }
    if (!isBack) { var st = readState(); var hist = st.hist || []; hist.push(key); writeState({ hist: hist.slice(-20), view: key, scroll: 0 }); }
    else { writeState({ view: key, scroll: 0 }); }
    refreshBack(key);
  }
  function restoreSession() {
    var st = readState();
    var key = st.view;
    if (!key || key === 'home') { refreshBack('home'); return; }
    setTimeout(function () {
      var known = { suppliers: 1, prices: 1, diag: 1, upload: 1, backup: 1, vault: 1, users: 1, messages: 1, login: 1 };
      try {
        if (known[key] && root.HSX && root.HSX[key]) root.HSX[key]();
        else if (root.HSBI_UI && root.HSBI_UI.go) root.HSBI_UI.go(key);
      } catch (e) {}
      refreshBack(key);
      restoreScroll();
    }, 400);
  }

  /* ---------- الربط مع تنقل المنصة ---------- */
  var current = null;
  var CUSTOM_IDS = ['view-customers-x', 'view-late-x', 'view-debts-x', 'view-suppliers', 'view-prices-x', 'view-schema-x', 'view-reps-x', 'view-aging-x', 'view-diag-x', 'view-upload-x', 'view-backup-x', 'view-vault-x', 'view-users-x', 'view-messages-x', 'view-login-x', 'view-reports-x', 'view-test-x', 'view-saved-copy'];
  function hideCustom(except) {
    CUSTOM_IDS.forEach(function (id) {
      if (id === except) return;
      var el = $(id);
      if (!el) return;
      el.classList.remove('active');
      el.style.display = '';
    });
  }
  function reapply() {
    if (!current) { refreshBack('home'); return; }
    refreshBack(current);
    var map = { home: 'view-home-x', match: 'view-match-x', stock: 'view-stock-x', customers: 'view-customers-x', late: 'view-late-x', debts: 'view-debts-x', suppliers: 'view-suppliers', prices: 'view-prices-x', schema: 'view-schema-x', reps: 'view-reps-x', aging: 'view-aging-x', diag: 'view-diag-x', upload: 'view-upload-x', backup: 'view-backup-x', vault: 'view-vault-x', users: 'view-users-x', messages: 'view-messages-x', login: 'view-login-x', reports: 'view-reports-x', 'saved-copy': 'view-saved-copy', sales: 'view-sales-x', purch: 'view-purch-x', pay: 'view-pay-x', best: 'view-best-x', followup: 'view-followup-x', check: 'view-check-x', audit: 'view-audit-x', selfcheck: 'view-selfcheck-x', anomaly: 'view-anom-x', anom: 'view-anom-x' };
    var id = map[current] || 'view-diag-x';
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (v) {
      var on = v.id === id;
      v.classList.toggle('active', on);
      v.style.display = on ? 'block' : '';
    });
    var activeView = document.getElementById(id);
    if (activeView && !String(activeView.innerHTML || '').trim()) {
      activeView.innerHTML = '<div class="empty">لا توجد بيانات متاحة لهذه الشاشة في النسخة الحالية.</div>';
    }
    markShown(id);
  }
  /* بعد أي رفع/تبديل بيانات: الشاشة المفتوحة لازم تترسم من جديد.
     الشاشات دي بترسم بنفسها (مش app.js)، فكانت بتفضل على أرقام وتاريخ النسخة القديمة. */
  function rerenderCurrent() {
    invalidatePriceListRows();
    try {
      var map = {
        home: function () { try { root.HSAI_ASSIST && root.HSAI_ASSIST.mountHome && root.HSAI_ASSIST.mountHome(ensureView('view-home-x')); } catch (e) {} reapply(); },
        customers: showCustomers,
        suppliers: showSuppliers,
        prices: showPrices, match: renderMatch, stock: function () { try { renderStockFile(); } catch (e) { reapply(); } },
        reports: function () { try { showReports(); } catch (e) { reapply(); } },
        followup: function () { try { root.HSX_FOLLOWUP && root.HSX_FOLLOWUP.render(); } catch (e) {} reapply(); },
        late: function () { try { renderLate(); } catch (e) { reapply(); } },
        debts: function () { try { renderDebts(); } catch (e) { reapply(); } },
        reps: function () { try { renderReps(); } catch (e) { reapply(); } },
        aging: function () { try { showAging(); } catch (e) { reapply(); } },
        check: function () { try { showCheck(); } catch (e) { reapply(); } },
        anomaly: function () { try { showAnomaly(); } catch (e) { reapply(); } },
        sales: function () { try { renderLedger('sales'); } catch (e) { reapply(); } },
        purch: function () { try { renderLedger('purch'); } catch (e) { reapply(); } },
        pay: function () { try { renderLedger('pay'); } catch (e) { reapply(); } },
        best: function () { try { renderBest(); } catch (e) { reapply(); } },
        selfcheck: function () { reapply(); }
      };
      try { root.HSX_BUILD_INDEX && root.HSX_BUILD_INDEX(); } catch (e) {}
      var fn = map[current];
      if (fn) fn(); else reapply();
    } catch (e) { try { console.error('rerender', e); } catch (x) {} }
  }
  try {
    root.addEventListener('hsbi-local-data', function () {
      invalidatePriceListRows();
      /* ممنوع شاشة تفضل على بيانات نسخة قديمة: بنفضّي محتوى أي شاشة مش مفتوحة
         عشان تترسم من جديد من نفس المصدر أول ما تتفتح. */
      try {
        Array.prototype.forEach.call(document.querySelectorAll('section.view'), function (el) {
          var isCurrent = el.classList.contains('active');
          if (!isCurrent) { el.innerHTML = ''; }
        });
      } catch (e) {}
      setTimeout(rerenderCurrent, 60);
    });
  } catch (e) {}
  function showSuppliers() { current = 'suppliers'; activate('view-suppliers', 'الموردين', 'كل الموردين وأرصدتهم وكشوفهم'); renderSuppliers(); reapply(); }
  function showPrices() {
    current = 'prices';
    var v = ensureView('view-prices-x');
    try { renderPrices(); }
    catch (e) {
      v.innerHTML = toolbar('قائمة الأسعار', 'أسعار من فواتير البيع والشراء') + '<div class="empty">تعذر تحميل قائمة الأسعار من النسخة الحالية. جرّب فتح الشاشة مرة أخرى بعد تحميل البيانات.</div>';
      try { console.error('prices', e); } catch (x) {}
    }
    activate('view-prices-x', 'قائمة الأسعار', 'أسعار من فواتير البيع والشراء');
    reapply();
    forceView('view-prices-x', 'قائمة الأسعار', 'أسعار من فواتير البيع والشراء');
  }
  function showUpload() {
    if (!hsxIsManager()) { toast('رفع النسخة للمالك أو المدير فقط', 'error'); return; }
    /* v234: zod بيتحمّل هنا — وقت ما حد بيفتح شاشة الرفع، مش مع أول تحميل للمنصة. */
    try { ensureZod(); } catch (e) { }
    current = 'upload'; renderUpload(); reapply(); }
  function showBackup() { try { ensureZod(); } catch (e) { } current = 'backup'; renderBackup(); reapply(); }
  function showVault() { current = 'vault'; renderVault(); reapply(); }

  function hook() {
    var ui = root.HSBI_UI;
    if (!ui || ui.__hsxHooked) return !!ui;
    ui.__hsxHooked = true;
    var go = ui.go;
    ui.go = function (key) {
      if (key === 'home') { current = 'home'; var vh = ensureView('view-home-x'); activate('view-home-x', 'المدير الذكي', 'اسأل وحلل واطلب أي تقرير أو كشف حساب'); if (root.HSAI_ASSIST && root.HSAI_ASSIST.mountHome) root.HSAI_ASSIST.mountHome(vh); reapply(); return; }
      if (key === 'reports') { current = 'reports'; if (typeof showReports === 'function') showReports(); else activate('view-reports-x', 'التقارير', 'التقارير المجمّعة'); reapply(); return; }
      if (key === 'followup') { current = 'followup'; var vf = ensureView('view-followup-x'); activate('view-followup-x', 'متابعة التحصيل', 'متأخرين · وقفوا الشراء · ما اشتغلوش خالص · أعلى المديونيات · تحليل المناديب'); try { root.HSX_FOLLOWUP && root.HSX_FOLLOWUP.render(); } catch (e) { console.error('followup', e); } reapply(); return; }
    if (key === 'saved-copy') { openSavedCopy(); return; }
      if (key === 'customers') { showCustomers(); return; }
      if (key === 'suppliers') { showSuppliers(); return; }
      if (key === 'prices') { showPrices(); return; }
      if (key === 'diag') { showDiag(); return; }
      if (key === 'schema') { showSchema(); return; }
      if (key === 'reps') { renderReps(); return; }
      if (key === 'late') { renderLate(); return; }
      if (key === 'debts') { renderDebts(); return; }
      if (key === 'aging') { showAging(); return; }
      if (key === 'sales') { renderLedger('sales'); return; }
      if (key === 'purch') { renderLedger('purch'); return; }
      if (key === 'pay') { renderLedger('pay'); return; }
      if (key === 'best') { renderBest(); return; }
      if (key === 'upload') { showUpload(); return; }
      if (key === 'backup') { showBackup(); return; }
      if (key === 'vault') { showVault(); return; }
      if (key === 'users') { current = 'users'; showUsers(); reapply(); return; }
      if (key === 'messages') { current = 'messages'; showMessages(); reapply(); return; }
      if (key === 'login') { current = 'login'; showLogin(); reapply(); return; }
      /* الوضع الحالي: التلاتة بس ظاهرين — أي انتقال لشاشة تانية بيروح للعملاء. */
      if (!FOCUS_VIEWS.some(function (v) { return v.key === key; })) { showCustomers(); return; }
      current = null;
      hideCustom(null);
      saveScroll();
      var st = readState(); var hist = st.hist || []; hist.push(key); writeState({ hist: hist.slice(-20), view: key, scroll: 0 });
      refreshBack(key);
      return go.apply(this, arguments);
    };
    var refresh = ui.refresh;
    if (typeof refresh === 'function') {
      ui.refresh = function () {
        var out = refresh.apply(this, arguments);
        if (current) setTimeout(reapply, 0);
        return out;
      };
    }
    document.addEventListener('hsbi-local-data', function () { if (current) setTimeout(reapply, 0); });
    document.addEventListener('hsbi-refresh', function () { if (current) setTimeout(reapply, 0); });
    return true;
  }

  /* القائمة القديمة (addMoreEntry/watchMore) اتشالت: كانت بتضيف 12 زرار فوق
     القائمة الجديدة، فبقى فيه أزرار مكررة وأزرار بهاندلر قديم بيفتح شاشة غلط.
     المصدر الوحيد لـ«المزيد» بقى rebuildMoreGrid. */
  function addMoreEntry() { return 0; }
  function watchMore() { try { watchMoreGrid(); } catch (e) {} }
  function headerUploadButton() {
    if (!hsxIsManager()) { var _ex = $('hsxUpHeader'); if (_ex && _ex.parentNode) _ex.parentNode.removeChild(_ex); return; }
    if ($('hsxUpHeader')) return;
    var print = document.getElementById('btnPrint');
    var host = (print && print.parentElement) || document.querySelector('.topbar-end') || null;
    if (!host) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'hsxUpHeader'; b.className = 'icon-btn';
    b.title = 'رفع نسخة (.bak)';
    b.setAttribute('aria-label', 'رفع نسخة');
    b.style.cssText = 'width:auto;padding:0 10px;gap:6px;display:inline-flex;align-items:center;font-size:12.5px;font-weight:700';
    b.innerHTML = ico('upload') + '<span>رفع نسخة</span>';
    b.onclick = function () { showUpload(); };
    host.insertBefore(b, host.firstChild || null);
  }

  /* مشاركة النسخة مع باقي المناديب: كتابة مستند meta + أجزاء ≤700KB (≈ كتابات أقل من 60) */
  function shareSnapshot(raw, rep, _x) {
    if (SNAPSHOT_UPLOAD_DISABLED) return;
    try {
      var TA = root.HSBI_TEST_AUTH;
      if (!TA || !TA.enabled || !TA.publish) return;
      if (!TA.user) return; /* لازم حساب داخل */
      var d = root.HSBI_GET_DATA();
      var rep2 = rep ? { invoices: rep.invoices, items: rep.items, customers: rep.customers, fileName: rep.fileName } : null;
      TA.publish(raw, rep2).then(function (r) {
        logStep('اتعملت نسخة مشتركة للمناديب (' + r.chunks + ' مستند · ' + Math.round(r.bytes / 1024) + 'KB)', true);
      }).catch(function (e) {
        logStep('المشاركة مع المناديب فشلت: ' + (e && e.message || e), false);
      });
    } catch (e) {}
  }
  function pullShared() {
    try {
      var TA = root.HSBI_TEST_AUTH;
      if (!TA || !TA.enabled || !TA.pull) return;
      TA.pull().then(function (r) {
        /* لو النسخة المحلية أحدث من المشتركة، منسيبهاش تتغيّر. */
        var local = (D() && D().meta && D().meta.day) || (readState().lastLoad && readState().lastLoad.day) || '';
        /* المقارنة بتاريخ النسخة (meta.day) مش بتاريخ النشر (createdAt) — ده وقت حصل، وده يوم البيانات. */
        var remote = (r && r.raw && r.raw.meta && r.raw.meta.day) || (r && r.meta && r.meta.day) || '';
        if (local && remote && String(remote).slice(0, 10) < String(local).slice(0, 10)) {
          logStep('النسخة المشتركة أقدم من المحلية (' + String(remote).slice(0, 10) + ' < ' + String(local).slice(0, 10) + ') — سيبت المحلية.', true);
          return;
        }
        if (r && r.ok && !r.cached) {
          var nd = root.HSBI_DATASET.shape(r.raw, { filename: 'نسخة مشتركة' });
          nd._raw = r.raw;
          root.HSBI_USE_DATA(nd, 'shared-snapshot');
          try { impRecordImport((nd.meta && nd.meta.filename) || 'نسخة مشتركة', root.HSBI_GET_DATA() || nd, nd.report || null); } catch (e) { }
          try { computeOnce(true); } catch (e) {}
          var g = root.HSBI_GET_DATA(); if (g) g.ext = r.raw.ext || g.ext || {};
          if (root.HSBI_UI && root.HSBI_UI.refresh) { try { root.HSBI_UI.refresh(); } catch (e) {} }
          logStep('اتحمّلت نسخة جديدة من المناديب (' + (r.meta && r.meta.by || '') + ')', true);
        } else if (r && r.ok && r.cached && TA.applyCached) {
          TA.applyCached().then(function (done) { if (done) logStep('اتحمّلت النسخة المشتركة من الكاش', true); }).catch(function(){});
        }
      }).catch(function (e) {});
    } catch (e) {}
  }
  /* ===== طباعة/PDF عربي RTL + مشاركة واتساب لكل شاشة =====
     شريط صغير فوق الشاشة الحالية: طباعة بترويسة الشركة، ومشاركة نص الشاشة على واتساب.
     الترويسة والتنسيق من هنا (مش من styles.css) عشان ملفات المالك تفضل زي ما هي. */
  function companyName() {
    try {
      var d = D() || {};
      var c = (d.meta && d.meta.company) || d.company || (d.ext && d.ext.company);
      if (c && typeof c === 'string') return c;
      if (c && c.name) return String(c.name);
    } catch (e) {}
    return 'شركة الحاج سلامة للمجمدات';
  }
  function currentViewText() {
    var v = document.querySelector('.view.active') || document.getElementById(root.__hsxActiveView) || document.getElementById('view-home');
    if (!v) return '';
    return String(v.innerText || v.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  }
  function closePrintSheet() {
    var sheet = document.getElementById('hsxPrintSheet');
    if (sheet) sheet.remove();
    document.body.style.overflow = '';
    try { if (root.__hsxPrintReturnFocus && root.__hsxPrintReturnFocus.focus) root.__hsxPrintReturnFocus.focus(); } catch (e) {}
    root.__hsxPrintReturnFocus = null;
  }
  function openPrintSheet(html, title, expectedScreenText) {
    var old = document.getElementById('hsxPrintSheet');
    if (old) old.remove();
    root.__hsxPrintReturnFocus = document.activeElement;
    if (!document.getElementById('hsxPrintSheetStyle')) {
      var style = document.createElement('style'); style.id = 'hsxPrintSheetStyle';
      style.textContent = '#hsxPrintSheet .hsx-print-preview table{border-collapse:collapse;width:100%}#hsxPrintSheet .hsx-print-preview th,#hsxPrintSheet .hsx-print-preview td{border:1px solid #cbd5e1;padding:6px;text-align:right}@media print{@page{size:A4;margin:12mm}body>*:not(#hsxPrintSheet){display:none!important}#hsxPrintSheet{position:static!important;display:block!important;inset:auto!important;padding:0!important;background:#fff!important;color:#111!important}#hsxPrintSheet .hsx-print-panel{width:100%!important;max-height:none!important;border-radius:0!important;box-shadow:none!important;overflow:visible!important}#hsxPrintSheet .hsx-print-controls{display:none!important}#hsxPrintSheet .hsx-print-preview{overflow:visible!important;padding:0!important;max-height:none!important;background:#fff!important;color:#111!important}}';
      document.head.appendChild(style);
    }
    var sheet = document.createElement('div');
    sheet.id = 'hsxPrintSheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'معاينة الطباعة'); sheet.tabIndex = -1;
    sheet.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,.78);display:flex;align-items:center;justify-content:center;padding:12px;direction:rtl';
    sheet.innerHTML = '<div class="hsx-print-panel" style="display:flex;flex-direction:column;width:min(920px,100%);max-height:calc(100dvh - 24px);background:#fff;color:#111;border-radius:14px;overflow:hidden;box-shadow:0 18px 60px rgba(0,0,0,.45)">' +
      '<div class="hsx-print-controls" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:#16324f;color:#fff"><b>' + esc(title || 'معاينة الطباعة') + '</b><div style="display:flex;gap:8px"><button type="button" class="chip" id="hsxPrintNow" aria-label="طباعة المعاينة">طباعة</button><button type="button" class="chip" id="hsxPrintClose" aria-label="إغلاق المعاينة">إغلاق</button></div></div>' +
      '<div class="hsx-print-preview" style="overflow:auto;padding:16px;direction:rtl;background:#fff;color:#111">' + (html || '') + '</div></div>';
    document.body.appendChild(sheet); document.body.style.overflow = 'hidden';
    if (expectedScreenText != null) {
      var printBody = sheet.querySelector('.hsx-print-body');
      if (!printBody || printBody.textContent !== expectedScreenText) {
        console.error('print preview mismatch: content differs from the active screen');
        closePrintSheet(); toast('معاينة الطباعة غير مطابقة للشاشة — ما اتفتحتش', 'error'); return false;
      }
    }
    var close = sheet.querySelector('#hsxPrintClose'), print = sheet.querySelector('#hsxPrintNow');
    if (close) close.onclick = closePrintSheet;
    if (print) print.onclick = function () { try { root.print(); } catch (e) { toast('تعذرت الطباعة من المتصفح', 'warn'); } };
    sheet.onclick = function (ev) { if (ev.target === sheet) closePrintSheet(); };
    sheet.onkeydown = function (ev) { if (ev.key === 'Escape') { ev.preventDefault(); closePrintSheet(); } };
    if (print) print.focus(); else sheet.focus();
    return true;
  }
  function printScreen() {
    var title = String(($('pageTitle') && $('pageTitle').textContent) || document.title || 'تقرير');
    var body = currentViewText();
    var html = '<div dir="rtl"><h1 style="font-size:18px;border-bottom:2px solid #111;padding-bottom:8px">' + esc(companyName()) + '</h1>' +
      '<div style="font-size:13px;color:#444;margin-bottom:14px">' + esc(title) + ' · الفترة: ' + esc(periodTitle()) + '</div>' +
      '<pre class="hsx-print-body" style="white-space:pre-wrap;font-family:Segoe UI,Tahoma,Arial,sans-serif;font-size:13px;line-height:1.7;text-align:right;margin:0">' + esc(body) + '</pre></div>';
    openPrintSheet(html, 'معاينة الطباعة · ' + title, body);
  }
  function cssHref(name) { try { return new URL(name, location.href).href; } catch (e) { return name; } }
  /* طباعة أي HTML في نافذة مستقلة. بترجع Promise<boolean>: true = اتفتح مربع الطباعة. */
  function printVia(html) {
    var title = String(($('pageTitle') && $('pageTitle').textContent) || document.title || 'تقرير');
    openPrintSheet(html, 'معاينة الطباعة · ' + title);
    return Promise.resolve(true);
  }
  /* v232: مسار مشاركة واحد لكل أزرار واتساب في المنصة.
     السلوك العادي زي ما هو (بيفتح واتساب)، والاستثناء الوحيد: لو النافذة اتبلوك
     بننسخ النص — ممنوع `location.href` تطلّع المستخدم بره المنصة. */
  function shareToWhatsApp(text, okMsg) {
    var msg = String(text == null ? '' : text);
    if (!msg) return false;
    var url = 'https://wa.me/?text=' + encodeURIComponent(msg);
    var w = null;
    try { w = window.open(url, '_blank'); } catch (e) { w = null; }
    if (w) { try { toast(okMsg || 'اتفتح واتساب للمشاركة'); } catch (e1) { } return true; }
    try {
      navigator.clipboard.writeText(msg).then(function () { try { toast('النافذة اتبلوكست — النص اتنسخ، الصقه في واتساب'); } catch (e2) { } })
        .catch(function () { try { toast('النافذة اتبلوككت — افتح واتساب وابعت النص من «نسخ» فوق', 'error'); } catch (e3) { } });
    } catch (e4) { try { toast('النافذة اتبلوككت — افتح واتساب وابعت النص من «نسخ» فوق', 'error'); } catch (e5) { } }
    return false;
  }
  function shareWhatsApp() {
    var body = currentViewText();
    if (!body) return;
    var head = companyName() + '\n' + (document.title || '') + '\nالفترة: ' + periodTitle() + '\n\n';
    var text = (head + body).slice(0, 3500);
    shareToWhatsApp(text);
  }
  /* بيئة اختبار: علامة ثابتة فوق كل شاشة — أي حساب أو ملاحظة هنا بتتكتب في مشروع
     الاختبار مش الإنتاج، ولازم المستخدم يبان له ده قبل ما يكتب حاجة. */
  function installEnvBadge() {
    try {
      var cfg = root.HSBI_TEST_AUTH;
      if (!cfg || cfg.enabled === false) return;
      if (document.getElementById('hsxEnvBadge')) return;
      var b = document.createElement('div');
      b.id = 'hsxEnvBadge';
      b.setAttribute('style', 'position:fixed;top:6px;right:6px;z-index:60;background:#b45309;color:#fff;font-size:10.5px;padding:3px 8px;border-radius:999px;opacity:.92');
      b.textContent = 'بيئة اختبار · ' + (cfg.projectId || 'test');
      document.body.appendChild(b);
    } catch (e) {}
  }

  /* طباعة/واتساب: أيقونتين في الشريط العلوي — مش عائمين فوق المحتوى (طلب المالك). */
  function installActions() {
    if (document.getElementById('hsxShare')) return;
    var host = document.querySelector('.topbar-end');
    if (host) {
      /* الهيدر فيه زرار طباعة أصلي (btnPrint) — بنخلي شغله هو الطباعة/PDF
         بدل ما نضيف زرار طباعة تاني جنبه (مفيش أزرار مكررة). */
      var legacyPrint = document.getElementById('btnPrint');
      if (legacyPrint) {
        legacyPrint.onclick = printScreen;
        legacyPrint.setAttribute('aria-label', 'طباعة / PDF');
        legacyPrint.title = 'طباعة / PDF';
      } else {
        var pb = document.createElement('button');
        pb.type = 'button'; pb.id = 'hsxPrint'; pb.className = 'icon-btn';
        pb.setAttribute('aria-label', 'طباعة / PDF'); pb.title = 'طباعة / PDF';
        pb.innerHTML = ico('printer');
        pb.onclick = printScreen;
        host.insertBefore(pb, host.firstChild);
      }
      var sb2 = document.createElement('button');
      sb2.type = 'button'; sb2.id = 'hsxShare'; sb2.className = 'icon-btn';
      sb2.setAttribute('aria-label', 'واتساب'); sb2.title = 'مشاركة على واتساب';
      sb2.innerHTML = ico('message-circle');
      sb2.onclick = shareWhatsApp;
      host.insertBefore(sb2, host.firstChild);
      ensureLucide();
      return;
    }
    /* احتياطي لو الشريط العلوي مش موجود: شريط ثابت فوق شريط التنقل مش فوقه */
    var bar = document.createElement('div');
    bar.id = 'hsxActions';
    bar.setAttribute('style', 'position:fixed;bottom:calc(64px + env(safe-area-inset-bottom));left:14px;display:flex;gap:8px;z-index:40');
    bar.innerHTML = '<button type="button" class="chip" id="hsxPrint">' + ico('printer') + 'طباعة / PDF</button>' +
      '<button type="button" class="chip" id="hsxShare">' + ico('message-circle') + 'واتساب</button>';
    ensureLucide();
    document.body.appendChild(bar);
    var pb2 = document.getElementById('hsxPrint');
    if (pb2) pb2.onclick = printScreen;
    var sb3 = document.getElementById('hsxShare');
    if (sb3) sb3.onclick = shareWhatsApp;
  }

  /* حقول الإدخال من غير اسم للقارئ الصوتي (pa11y) — بنسمّيها مرة واحدة عند التشغيل. */
  function ensureInputLabels() {
    var known = {
      hsaiChatInput: 'اسأل المدير الذكي',
      hsaiQ: 'سؤال للمدير الذكي',
      hsxCustQ: 'بحث في العملاء',
      hsxTestEmail: 'بريد الدخول',
      hsxTestPass: 'كلمة السر'
    };
    function label(root0) {
      if (!root0 || !root0.querySelectorAll) return;
      Array.prototype.forEach.call(root0.querySelectorAll('input, textarea'), function (el) {
        if (!el) return;
        /* حقل بريد لازم autocomplete عشان الاسم للقارئ الصوتي */
        if (el.type === 'email' && !el.getAttribute('autocomplete')) el.setAttribute('autocomplete', 'email');
        if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title')) return;
        var id = el.id || '';
        var ph = String(el.getAttribute('placeholder') || '').trim();
        var nm = known[id] || (el.type === 'password' ? 'كلمة السر' : (ph || (el.type === 'search' ? 'بحث' : 'حقل إدخال')));
        el.setAttribute('aria-label', nm);
      });
    }
    label(document);
    /* الحقول اللي بتظهر بعدين (الدرج/النوافذ/شاشة الدخول) */
    try {
      var mo = new MutationObserver(function () { label(document); });
      mo.observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }

  function init() {
    if (root.HSX_TFQ) root.HSX_TFQ.load();
    /* كل خطوة معزولة: لو واحدة فشلت (ودي كانت بتوقف التنقل كله) الباقي بيكمل. */
    /* مسار مباشر لكل شاشة: #upload · #reps · #prices · #customers … عشان أي حد (أو اختبار) يفتحها بلينك. */
    (function () {
      try {
        /* ?rep=اسم المندوب → قائمة أسعار مفلترة على أصنافه */
        try {
          var rp0 = new URLSearchParams(location.search).get('rep');
          if (rp0) { plRep = rp0; setTimeout(function () { try { focusGo('prices'); } catch (e) {} }, 350); return; }
        } catch (e) {}
        var h = String(location.hash || '').replace(/^#\/?/, '').trim();
        if (!h) return;
        setTimeout(function () { try { focusGo(h); } catch (e) { try { if (root.HSBI_UI && root.HSBI_UI.go) root.HSBI_UI.go(h); } catch (e2) {} } }, 300);
      } catch (e) {}
    })();
    [ensureInputLabels, installHomeDash, themeInit, periodLoad, installThemeBtn, installActions, ensurePapa, installEnvBadge, pullShared, installErrorLog, ensureBack, watchMore, headerUploadButton, installDrill].forEach(function (fn) {
      try { fn(); } catch (e) { try { logStep('init: ' + ((fn && fn.name) || 'step') + ' فشل — ' + (e && e.message || e), false); } catch (x) {} }
    });
    window.addEventListener('scroll', function () { if (current) saveScroll(); }, { passive: true });
    window.addEventListener('beforeunload', saveScroll);
    restoreSession();
    var tries = 0;
    (function loop() {
      try { wrapChat(); } catch (e) {}
      try { guardReadOnly(); } catch (e) {}
      /* كل خطوة في try لوحدها: قبل كده كان فشل applyFocus بيمنع تركيب
         المراقبة (applyFocusWatch) فالشريط كان يفضل زي ما app.js عمله. */
      try { applyFocus(); } catch (e) {}
      try { applyFocusWatch(); } catch (e) {}
      var ok = hook();
      try { addMoreEntry(); } catch (e) {}
      var focused = false;
      try { focused = !!document.querySelector('#sideNav [data-hsx-focus]'); } catch (e) {}
      if ((!ok || !focused) && tries++ < 40) setTimeout(loop, 200);
      else if (!current) setTimeout(function () { try { if (!current) showCustomers(); } catch (e) {} }, 400);
    })();
    var dc = $('drawerClose'); if (dc) dc.addEventListener('click', backOne);
    var bd = $('drawerBackdrop'); if (bd) bd.addEventListener('click', backOne);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') backOne(); });
  }


  /* ===================== 1) تشخيص النسخة والشكل (الخزنة/تغيّر الـschema) =====================
     المبدأ: القارئ بيقرا الجداول اللي موجودة فعلًا (tables_status) مش اللي متوقّعها.
     الشاشة دي بتقارن بصمة الشكل بالاستيراد اللي قبله، وبتسمّي كل جدول جديد أو
     مختفي، وبتحوّل أي جدول/حقل غير معروف لقائمة «قيد المراجعة» — مش تخمين. */
  var SCHEMA_KEY = 'hsx-schema-v1';
  /* سجل الاستيراد الدائم: سطر لكل نسخة بتتقرا، بيفضل بعد ما الصفحة تتقفل. */
  var IMP_AUDIT_KEY = 'hsx-import-audit-v1';
  function impAuditAll() { try { var a = JSON.parse(root.localStorage.getItem(IMP_AUDIT_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function impAuditAdd(rec) { try { var a = impAuditAll(); a.unshift(rec); root.localStorage.setItem(IMP_AUDIT_KEY, JSON.stringify(a.slice(0, 60))); } catch (e) { } }
  function impTableCounts(d) {
    var m = (d && d.meta) || {}, tf = m.tables_found || (d && d.report && d.report.tables_found) || {};
    var out = {};
    Object.keys(tf).forEach(function (k) {
      var v = tf[k];
      out[k] = (typeof v === 'number') ? v : (v && typeof v === 'object' && typeof v.rows === 'number' ? v.rows : null);
    });
    return out;
  }
  /* بيتنادى مع كل استيراد ناجح: بصمة الشكل بتتسجل لوحدها + سطر في سجل التدقيق. */
  /* جدول حقيقي = اسم من أسماء حساباتي المعروفة (مفاتيح TABLE_MAP).
     أي اسم تاني (invoice_lines_sale · catalog · invoice_summary · fixture_records …)
     ده مخرج من المستخرج بتاعنا، مش جدول في النسخة — ميتعرضش ولا بيتحسب. */
  function isRealTable(name) {
    var n = String(name || '').trim();
    if (!n) return false;
    return Object.prototype.hasOwnProperty.call(TABLE_MAP, n) || Object.prototype.hasOwnProperty.call(TABLE_MAP, n.toLowerCase());
  }
  /* أسماء الجداول: من ميتا النسخة، وإلا من تقرير الاستخراج، وإلا من مفاتيح ext نفسها.
     عشان أي استيراد (باك أو JSON أو نسخة مشتركة) يسجّل عدده الصح مش صفر. */
  function impHash(str) { var h = 5381; for (var i = 0; i < str.length; i++) { h = ((h << 5) + h + str.charCodeAt(i)) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  /* مصدر واحد للحقيقة: عدد الجداول وأسماؤها والبصمة بتتحسب مرة واحدة من البيانات
     المحمّلة نفسها، وبتتخزن على الداتاسيت — كل الشاشات بتقرأ من هنا. */
  function impComputeMeta(d) {
    d = d || (root.HSBI_GET_DATA ? root.HSBI_GET_DATA() : null) || D() || {};
    if (d.__impMeta && d.__impMeta.names && d.__impMeta.names.length) return d.__impMeta;
    var m = d.meta || {}, e = d.ext || {}, rep = d.report || {};
    var tf = m.tables_found || rep.tables_found || {};
    var counts = {};
    Object.keys(tf).forEach(function (k) {
      if (!isRealTable(k)) return;
      var v = tf[k];
      counts[k] = (typeof v === 'number') ? v : (v && typeof v.rows === 'number' ? v.rows : null);
    });
    Object.keys(e).forEach(function (k) { if (isRealTable(k) && counts[k] == null && Array.isArray(e[k])) counts[k] = e[k].length; });
    (Array.isArray(m.tables_status) ? m.tables_status : []).forEach(function (t) {
      var k = String((t && t.table) || '');
      if (isRealTable(k) && counts[k] == null) counts[k] = (t.read != null ? t.read : t.file);
    });
    var names = Object.keys(counts).sort();
    var fp = m.schema_fingerprint || rep.schema_fingerprint || '';
    if (!fp && names.length) {
      fp = impHash(names.join('|') + '#' + names.map(function (n) {
        var arr = e[n]; var row = (Array.isArray(arr) && arr[0]) ? arr[0] : null;
        return n + ':' + (row ? Object.keys(row).length : 0);
      }).join('|'));
    }
    var meta = {
      names: names, counts: counts, fingerprint: fp, day: m.day || m.period_to || '',
      file: m.filename || m.source || '', at: new Date().toISOString(),
      tables: names.length, read: names.length, loaded: !!((d.invoices || []).length || (d.customers || []).length)
    };
    try { d.__impMeta = meta; } catch (err) { }
    return meta;
  }
  function impTableNames(d, report) {
    var m = (d && d.meta) || {};
    var tf = m.tables_found || (report && report.tables_found) || null;
    var names = tf ? Object.keys(tf) : [];
    if (!names.length && Array.isArray(m.tables_status) && m.tables_status.length) {
      names = m.tables_status.map(function (t) { return String((t && t.table) || ''); }).filter(Boolean);
    }
    if (!names.length) {
      var e = (d && d.ext) || {};
      names = Object.keys(e).filter(function (k) { return Array.isArray(e[k]); });
    }
    return names.filter(isRealTable);
  }
  function impRecordImport(fileName, d, report) {
    d = d || (root.HSBI_GET_DATA ? root.HSBI_GET_DATA() : null) || {};
    var meta = impComputeMeta(d);
    if (!meta.names.length) return null;   /* لسه ما اتحسبش — منسجلش صفر */
    var token = String(fileName || meta.file || '') + '|' + String(meta.day || '');
    if (d.__impAudited === token) return null;
    var names = meta.names;
    var prev = schemaPrev();
    var prevNames = (prev && Array.isArray(prev.names)) ? prev.names : [];
    var rec = {
      at: new Date().toISOString(),
      file: String(fileName || meta.file || ''),
      day: meta.day || '',
      fingerprint: meta.fingerprint || '',
      tables: names.length,
      counts: meta.counts || {},
      added: prev ? names.filter(function (n) { return prevNames.indexOf(n) === -1; }) : [],
      gone: prev ? prevNames.filter(function (n) { return names.indexOf(n) === -1; }) : [],
      unknownCodes: (report && report.unknown_codes) || 0
    };
    impAuditAdd(rec);
    try { d.__impAudited = token; } catch (e) { }
    schemaSave({ fingerprint: rec.fingerprint, names: names, day: rec.day, file: rec.file, at: rec.at });
    return rec;
  }
  function schemaPrev() { try { var o = JSON.parse(root.localStorage.getItem(SCHEMA_KEY) || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } }
  function schemaSave(rec) { try { root.localStorage.setItem(SCHEMA_KEY, JSON.stringify(rec)); } catch (e) {} }
  /* الجداول المعروفة في القارئ — أي اسم برّاها بيتسجّل «قيد المراجعة» ومش بيتحسب. */
  /* أسماء جداول حساباتي كما تظهر في الملف → المفتاح اللي القارئ بيحوّلها له.
     أي جدول برّه الخريطة دي بيتسجّل «قيد المراجعة» ومش بيدخل أي حساب. */
  var TABLE_MAP = {
    customers: 'customers', supplier: 'suppliers', suppliers: 'suppliers', item: 'items', items: 'items',
    item_prices: 'item_prices', item_packing: 'item_packing', invoice_sale: 'invoices', invoices: 'invoices',
    invoice_buy: 'buy_invoices', customerPayment: 'payments', payments: 'payments', employee: 'employees',
    employees: 'employees', expenses: 'expenses', expenses2: 'expenses', openings: 'openings',
    warehouse: 'inventory_table', stock: 'inventory_table', kazna: 'kazna', kazna_amounts: 'kazna_amounts',
    purchaseback: 'purchaseback', saleback: 'saleback', notes: 'notes', users: 'users', stores: 'stores'
  };
  function schemaNow() {
    var d = D() || {}, m = (d && d.meta) || {}, e = (d && d.ext) || {};
    var IM = impComputeMeta(d);
    var ts = Array.isArray(m.tables_status) ? m.tables_status.slice() : (Array.isArray(d.tables_status) ? d.tables_status.slice() : []);
    var names = ts.map(function (t) { return String(t && t.table || ''); }).filter(Boolean);
    /* الباك بيسجّل الجداول اللي قراها في meta.tables_found — بنعتمد عليها لو مفيش tables_status،
       فأي جدول جديد في النسخة يظهر في «قيد المراجعة» بدل ما يختفي. */
    if (!names.length) {
      var tf = m.tables_found || (d.report && d.report.tables_found) || null;
      if (tf && typeof tf === 'object') names = Object.keys(tf).filter(Boolean);
    }
    if (!names.length) names = impTableNames(d, d.report);
    /* مفيش tables_status؟ بنبني القايمة من tables_found — عشان الشاشة ما تقولش «غير متاح». */
    if (!ts.length && names.length) {
      var tf2 = m.tables_found || (d.report && d.report.tables_found) || {};
      ts = names.filter(isRealTable).map(function (n) { var v = tf2[n]; var rows = (typeof v === 'number') ? v : (v && typeof v.rows === 'number' ? v.rows : null); return { table: n, status: 'ok', read: rows, file: rows }; });
    }
    names = names.filter(isRealTable);
    /* مفيش جدول حقيقي غير معروف بعد الفلترة — «قيد المراجعة» بيفضل فاضي بالحقيقة. */
    var unknown = names.filter(function (n) { return !isRealTable(n); });
    var bad = ts.filter(function (t) { return t && (t.status === 'unreadable' || t.status === 'partial'); });
    return {
      fingerprint: IM.fingerprint || m.schema_fingerprint || (d.report && d.report.schema_fingerprint) || null,
      day: IM.day || m.day || m.period_to || null, file: IM.file || m.filename || m.source || null,
      tables: IM.tables, names: IM.names.length ? IM.names : names, unknown: unknown, bad: bad,
      extKeys: Object.keys(e).sort(),
      loaded: !!((d.invoices || []).length || (d.customers || []).length),
      read: ts.filter(function (t) { return t && (t.status === 'ok' || t.status === 'read'); }).length
    };
  }
  function renderSchema() {
    var v = ensureView('view-schema-x');
    var now = schemaNow(), prev = schemaPrev();
    var added = [], gone = [], same = false;
    if (prev && prev.names) {
      added = now.names.filter(function (n) { return prev.names.indexOf(n) === -1; });
      gone = prev.names.filter(function (n) { return now.names.indexOf(n) === -1; });
      same = !!(prev.fingerprint && now.fingerprint && prev.fingerprint === now.fingerprint) && !added.length && !gone.length;
    }
    var alert = '';
    if (prev && !same) {
      alert = '<div class="note note-warn" style="margin-bottom:10px">⚠ شكل النسخة اتغيّر عن آخر استيراد' +
        (prev.fingerprint && now.fingerprint && prev.fingerprint !== now.fingerprint ? (' (البصمة ' + esc(prev.fingerprint) + ' ← ' + esc(now.fingerprint) + ')') : '') +
        (added.length ? '<br>جداول جديدة: ' + added.map(esc).join(' · ') : '') +
        (gone.length ? '<br>جداول اختفت: ' + gone.map(esc).join(' · ') : '') +
        '<br>الجداول الجديدة بتظهر في «قيد المراجعة» لحد ما تتأكد إن القارئ بيفهمها.</div>';
    } else if (prev && same) {
      alert = '<div class="note" style="margin-bottom:10px">شكل النسخة مطابق لآخر استيراد — مفيش تغيير في البنية.</div>';
    }
    var rows = [
      ['بصمة الشكل', now.fingerprint || NA],
      ['ملف النسخة', now.file || NA],
      ['تاريخ البيانات', now.day || NA],
      ['جداول في النسخة', now.tables ? String(now.tables) : NA],
      ['جداول مقروءة', now.tables ? (now.read + ' من ' + now.tables) : NA],
      ['جداول مقتطعة/مش مقروءة', now.bad.length ? now.bad.map(function (t) { return t.table + ' (' + (t.read || 0) + '/' + (t.file == null ? '؟' : t.file) + ')'; }).join(' · ') : 'مفيش'],
      ['جداول جديدة عن آخر استيراد', added.length ? added.join(' · ') : (prev ? 'مفيش' : 'أول استيراد'),
        ],
      ['جداول اختفت', gone.length ? gone.join(' · ') : (prev ? 'مفيش' : 'أول استيراد')]
    ];
    var review = [];
    if (now.unknown.length) review.push(['جداول في حساباتي مش معروفة للقارئ', now.unknown.join(' · '), 'اتقرت كبيانات خام ومش داخلة في أي حساب — محتاجة تأكيد إن القارئ يفهمها.']);
    if (now.bad.length) review.push(['جداول مش مقروءة بالكامل', now.bad.map(function (t) { return t.table; }).join(' · '), 'الأرقام اللي جواها ناقصة — أي إجمالي بيعتمد عليها لازم يتحسب ناقص.']);
    if (now.fingerprint && !prev) review.push(['أول استيراد', now.fingerprint, 'البصمة دي بقت المرجع — أي تغيير بعد كده هيظهر فوق.']);
    v.innerHTML =
      (now.loaded && !now.tables ? '<div class="note" style="white-space:normal;margin-bottom:8px">النسخة محمّلة وفيها بيانات، بس جداولها مش مسجّلة في ميتا النسخة — التشخيص التفصيلي تحت مش متاح لهذه النسخة.</div>' : '') +
      '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>تشخيص النسخة</h2>' +
      '<button type="button" class="chip" id="hsxSchemaSave">احفظ البصمة كمرجع</button></div>' + alert +
      '<div class="ledger-box">' + rows.map(function (r) {
        return '<div class="ledger-row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>';
      }).join('') + '</div></div>' +
      '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>قيد المراجعة (' + review.length + ')</h2></div>' +
      (review.length ? review.map(function (r) {
        return '<div class="item-row"><div class="item-main"><div class="item-title">' + esc(r[0]) + '</div>' +
          '<div class="item-sub" style="white-space:normal">' + esc(r[1]) + '</div>' +
          '<div class="item-sub" style="white-space:normal">' + esc(r[2]) + '</div></div><div class="item-val">مراجعة</div></div>';
      }).join('') : '<div class="empty">مفيش حاجة محتاجة مراجعة — كل جداول حساباتي في النسخة معروفة للقارئ.</div>') + '</div>' +
      '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>سجل الاستيراد (' + impAuditAll().length + ')</h2>' +
      '<button type="button" class="chip" id="hsxAuditDl">نزّل السجل (CSV)</button></div>' +
      (function () {
        var log = impAuditAll();
        if (!log.length) return '<div class="empty">لسه مفيش استيراد متسجل على الجهاز ده.</div>';
        return '<div class="ledger-box">' + log.map(function (r) {
          var when = String(r.at || '').slice(0, 16).replace('T', ' ');
          var tbls = r.counts ? Object.keys(r.counts).length : (r.tables || 0);
          return '<div class="ledger-row"><span>' + esc(when) + ' · ' + esc(r.file || '') + (r.day ? (' · ' + esc(r.day)) : '') +
            '</span><b>' + esc(r.fingerprint || '') + '</b></div>' +
            '<div class="item-sub" style="white-space:normal;margin:-4px 0 6px">جداول: ' + tbls +
            (r.added && r.added.length ? (' · <b class="c-ok">جديدة: ' + esc(r.added.join(' · ')) + '</b>') : '') +
            (r.gone && r.gone.length ? (' · <b class="c-bad">اختفت: ' + esc(r.gone.join(' · ')) + '</b>') : '') +
            ' · أكواد غير معروفة: ' + (r.unknownCodes || 0) + '</div>';
        }).join('') + '</div>';
      })() + '</div>' +
      '<div class="card"><div class="sec-head"><h2>مفاتيح البيانات المقروءة (' + now.extKeys.length + ')</h2></div>' +
      '<p class="hint" style="white-space:normal">' + (now.extKeys.length ? now.extKeys.map(esc).join(' · ') : 'مفيش نسخة محمّلة.') + '</p></div>';
    var adl = $('hsxAuditDl');
    if (adl) adl.onclick = function () {
      var log = impAuditAll();
      var rows2 = log.map(function (r) {
        var counts = r.counts || {};
        var ckeys = Object.keys(counts);
        return [String(r.at || ''), String(r.file || ''), String(r.day || ''), String(r.fingerprint || ''),
          String(r.tables || ckeys.length), String((r.added || []).join(' ')), String((r.gone || []).join(' ')),
          String(r.unknownCodes || 0),
          ckeys.map(function (k) { return k + '=' + (counts[k] == null ? '' : counts[k]); }).join(' ')];
      });
      xlsxDownload({ title: 'سجل الاستيراد', file: 'سجل-الاستيراد.csv', headers: ['الوقت', 'الملف', 'يوم البيانات', 'بصمة الشكل', 'عدد الجداول', 'جداول جديدة', 'جداول اختفت', 'أكواد غير معروفة', 'عدد كل جدول'], rows: rows2 })
        .then(function (ok) { if (!ok) toast('تنزيل السجل مش متاح دلوقتي', 'error'); });
    };
    var sv = $('hsxSchemaSave');
    if (sv) sv.onclick = function () {
      var n = schemaNow();
      schemaSave({ fingerprint: n.fingerprint, names: n.names, day: n.day, file: n.file, at: new Date().toISOString() });
      renderSchema();
    };
    current = 'schema';
    activate('view-schema-x', 'تشخيص النسخة', 'بصمة الشكل والجداول وقيد المراجعة');
    reapply();
  }
  function showSchema() { renderSchema(); }

  /* ===================== 2) أداء المناديب (شاشة مستقلة) ===================== */
  /* ===== أسماء المناديب من الملاحظات الحرة (employee.json) ===== */
  function normName(x) {
    return String(x == null ? '' : x).toLowerCase()
      .replace(/[\u0623\u0625\u0622]/g, '\u0627')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0649/g, '\u064a')
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/\s+/g, ' ').trim();
  }
  function empList() {
    var d = D() || {};
    var base = (Array.isArray(d.employees) && d.employees.length) ? d.employees : ((ext() && ext().employees) || []);
    var a = (base || []).slice();
    /* الباك مش دايمًا فيه جدول الموظفين — بنكمّل الأكواد اللي جاية على الفواتير
       وكرت العميل، عشان مفيش «undefined» ولا جدول فاضي في «فحص النسخة». */
    var seen = Object.create(null);
    a.forEach(function (e) { var c = String((e && e.code) == null ? '' : e.code).trim(); if (c) seen[c] = 1; });
    function addEmp(code, name) {
      var c = String(code == null ? '' : code).trim();
      if (!c || c === '0') return;
      var nm = String(name == null ? '' : name).trim();
      if (/^(undefined|null|nan|NaN)$/i.test(nm)) nm = '';
      if (!seen[c]) { a.push({ code: c, name: nm || ('مندوب كود ' + c), __derived: true }); seen[c] = 1; return; }
      if (nm) a.forEach(function (e) { if (String((e && e.code) == null ? '' : e.code).trim() === c && !String(e.name || '').trim()) e.name = nm; });
    }
    (d.invoices || []).concat(d.futureInvoices || []).forEach(function (v) { if (v) addEmp(v.delegate_code, v.delegate_name || v.delegate); });
    (d.customers || []).forEach(function (c) { if (c && c.delegate) addEmp(c.delegate, ''); });
    return a.filter(function (e) { return e && String(e.name || '').trim(); });
  }
  function repByNotes(v) {
    var t = normName(v && (v.notes || v.note || ''));
    if (!t) return '';
    var emps = empList(), i;
    for (i = 0; i < emps.length; i++) {
      var full = normName(emps[i].name);
      if (full && t.indexOf(full) !== -1) return String(emps[i].name).trim();
    }
    for (i = 0; i < emps.length; i++) {
      var first = normName(emps[i].name).split(' ')[0];
      if (first && first.length >= 4 && t.indexOf(first) !== -1) return String(emps[i].name).trim();
    }
    return '';
  }
  /* كود المندوب → الاسم الرسمي من جدول الموظفين، والغريب بكوده مع تنويه. */
  function repLabel(raw) {
    var c = String(raw == null ? '' : raw).trim();
    if (!c || c === '0') return 'بدون مندوب';
    var emps = empList();
    for (var i = 0; i < emps.length; i++) {
      if (String(emps[i].code == null ? '' : emps[i].code).trim() === c) return String(emps[i].name || '').trim() || ('مندوب ' + c);
    }
    if (/^(undefined|null|nan|NaN)$/i.test(c)) return '';
    return /^\d+$/.test(c) ? ('مندوب كود ' + c) : c;
  }
  /* ---------- v256: ملاحظات البرنامج القديم (حساباتي) — فك الترميز وقت العرض ---------- */
  /* البرنامج القديم كان بيخزّن نص الملاحظة بترميز فونته العربي: كل حرف عربي على كود
     ASCII واحد. القراءة بترميز الويندوز (cp1256) بتطلع حروف لاتينية ملهاش معنى.
     جدول التحويل مقصور على الأكواد المؤكدة؛ أي كود غير معروف يخفي الملاحظة بدل ما يتخمن.
     الأرقام اللي جوه الملاحظة (المبالغ) بتفضل أرقام زي ما هي — مش بتتفك.
     الفك وقت العرض بس: البيانات المخزنة ما بتتغيرش، ومفيش أي رقم أو تاريخ بيتلمس. */
  var LEGACY_NOTE_AR = {
    33: 'ء', 35: 'أ', 38: 'أ', 39: 'ا', 40: 'ب', 41: 'ة', 42: 'ت', 44: 'ج', 45: 'ح',
    46: 'خ', 47: 'د', 48: 'ذ', 49: 'ر', 50: 'ز', 51: 'س', 52: 'ش', 53: 'ص', 54: 'ض',
    55: 'ط', 56: 'ظ', 57: 'ع', 58: 'غ', 65: 'ف', 66: 'ق', 67: 'ك', 68: 'ل', 69: 'م',
    70: 'ن', 71: 'ه', 72: 'و', 73: 'ى', 74: 'ي'
  };
  /* نفس الأكواد دي بتشتغل علامات ترقيم في سياق الأرقام (1895+ · 2540- · 124.806). */
  var LEGACY_NOTE_PUNCT = { 43: '+', 44: ',', 45: '-', 46: '.', 58: ':' };
  function legacyNoteIsDig(c) { return c >= 48 && c <= 57; }
  /* بترجّع النص العربي، أو null لو فيه أي حرف مش من الترميز ده (يعني مش متأكدين). */
  function legacyNoteDecode(str) {
    var s = String(str || ''), n = s.length, i = 0, toks = [], c, j, k, t;
    while (i < n) {
      c = s.charCodeAt(i);
      if (legacyNoteIsDig(c)) {
        j = i;
        while (j < n && legacyNoteIsDig(s.charCodeAt(j))) j++;
        toks.push({ k: 'num', v: s.slice(i, j), a: i, b: j });
        i = j;
      } else if (LEGACY_NOTE_PUNCT[c] !== undefined) {
        toks.push({ k: 'pc', v: s.charAt(i), a: i, b: i + 1 }); i++;
      } else if (c === 32) {
        toks.push({ k: 'sp', v: ' ', a: i, b: i + 1 }); i++;
      } else if (LEGACY_NOTE_AR[c] !== undefined) {
        toks.push({ k: 'lt', v: LEGACY_NOTE_AR[c], a: i, b: i + 1 }); i++;
      } else {
        return null;
      }
    }
    /* الرقم ولا حرف؟ الرقم اللي على حرف عربي (زي «الشيخ» جوه «'D4J.») حرف،
       والرقم اللي بين مسافتين أو جانب علامة حساب رقم. */
    for (k = 0; k < toks.length; k++) {
      t = toks[k];
      if (t.k !== 'num') continue;
      var prev = t.a > 0 ? s.charCodeAt(t.a - 1) : -1;
      var next = t.b < n ? s.charCodeAt(t.b) : -1;
      var left = (prev === -1 || prev === 32 || LEGACY_NOTE_PUNCT[prev] !== undefined);
      var right = (next === -1 || next === 32 || LEGACY_NOTE_PUNCT[next] !== undefined);
      var soft = (prev === -1 || prev === 32 || prev === 43) && (next === -1 || next === 32 || next === 43);
      var len = t.v.length;
      if (len >= 2 && left && right) t.k = 'number';
      else if (len === 1 && soft) t.k = 'number';
      else if (len >= 3 && (left || right)) t.k = 'number';
      else t.k = 'letters';
    }
    for (k = 0; k < toks.length; k++) {
      t = toks[k];
      if (t.k !== 'pc') continue;
      var before = k > 0 ? toks[k - 1].k : '';
      var after = k + 1 < toks.length ? toks[k + 1].k : '';
      t.k = (before === 'number' || after === 'number') ? 'punct' : 'letter';
    }
    var out = '';
    for (k = 0; k < toks.length; k++) {
      t = toks[k];
      if (t.k === 'number') out += t.v;
      else if (t.k === 'letters') {
        for (var m = 0; m < t.v.length; m++) {
          var decodedLetter = LEGACY_NOTE_AR[t.v.charCodeAt(m)];
          if (decodedLetter === undefined) return null;
          out += decodedLetter;
        }
      }
      else if (t.k === 'letter') {
        var decodedChar = LEGACY_NOTE_AR[t.v.charCodeAt(0)];
        if (decodedChar === undefined) return null;
        out += decodedChar;
      }
      else if (t.k === 'punct') out += LEGACY_NOTE_PUNCT[t.v.charCodeAt(0)];
      else out += t.v;
    }
    /* لا تعرض ناتجًا فيه لاتيني أو نص خطأ حتى لو وصلنا لمسار غير متوقع. */
    if (/\p{Script=Latin}/u.test(out) || /undefined/i.test(out)) return null;
    return out;
  }
  /* نص الملاحظة اللي بيتعرض: عربي سليم زي ما هو · ترميز قديم بيتفك ·
     أي حاجة مش مؤكدة تطلع فاضية (مفيش طلاسم تظهر للعميل في الشاشة/الطباعة/الواتساب). */
  function noteText(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    if (/[\u0600-\u06FF]/.test(s)) return (/\p{Script=Latin}/u.test(s) || /undefined/i.test(s)) ? '' : s;
    var out = legacyNoteDecode(s);
    if (out == null) return '';
    return out.trim();
  }
  function notesOf(v) { return noteText(v && (v.notes || v.note)); }
  /* اسم مندوب العميل: أكتر اسم بائع متكرر على فواتيره في ملف المبيعات،
     وإلا اسم صاحب الكود في جدول الموظفين. مفيش كود عريان في الواجهة. */
  function repNameForCustomer(code) {
    var c = customerRow(code);
    var nmv = c ? String(c.name || '').trim() : '';
    if (nmv) {
      var k = matchKey(nmv), cnt = {};
      srcFileRows('sales').forEach(function (r) {
        if (!r || matchKey(r.customer) !== k) return;
        var sl = String(r.seller || '').trim();
        if (sl) cnt[sl] = (cnt[sl] || 0) + 1;
      });
      var best = '', bestN = 0;
      Object.keys(cnt).forEach(function (x) { if (cnt[x] > bestN) { bestN = cnt[x]; best = x; } });
      if (best) return best;
    }
    var dl = c && String(c.delegate || '').trim();
    if (dl && dl !== '0') {
      var e = empList().filter(function (x) { return String(x.code == null ? '' : x.code).trim() === dl; })[0];
      if (e && String(e.name || '').trim()) return String(e.name).trim();
    }
    return '';
  }
  /* ملاحظة الفاتورة من أي مصدر متاح: الباك الأول، وبعده ملف المبيعات (عمود «ملاحظات»)
     مربوط برقم الفاتورة — عشان الملاحظة تظهر جنب الحركة في الكشف حتى لو مش في الباك. */
  var __noteMap = null, __noteFor = null;
  function noteByInvoice() {
    if (__noteMap && __noteFor === D()) return __noteMap;
    var map = { byParty: Object.create(null), byNumber: Object.create(null) };
    srcFileRows('sales').forEach(function (r) {
      var n = String(r && r.number || '').trim();
      var t = String(r && r.note || '').trim();
      if (!n || !t) return;
      var party = arNorm(r.customer || r.customer_name || '');
      var key = n + '|' + party;
      if (party && !map.byParty[key]) map.byParty[key] = t;
      (map.byNumber[n] || (map.byNumber[n] = [])).push(t);
    });
    __noteMap = map; __noteFor = D();
    return map;
  }
  function noteOfInvoice(v) {
    var own = notesOf(v);
    if (own) return own;
    var n = String(v && v.number || '').trim();
    if (!n) return '';
    var m = noteByInvoice();
    var party = arNorm(v && (v.customer_name || v.customer) || '');
    if (!party && v && v.customer_code != null) {
      var c = customerRow(v.customer_code);
      party = arNorm(c && c.name || '');
    }
    var exact = party ? m.byParty[n + '|' + party] : '';
    if (exact) return exact;
    var candidates = m.byNumber[n] || [];
    /* رقم الفاتورة وحده قد يتكرر؛ لا ننسب ملاحظة خاطئة إلى عميل آخر. */
    return candidates.length === 1 ? candidates[0] : '';
  }
  var REP_NOTES = null;
  /* v171: دالة استبعاد المبيعات على مستوى الملف — كانت جوّه repTable فـrenderReps
     (اللي بيستخدمها في مطابقة الإجمالي) كانت بترمي «excludedSale is not defined». */
  var __exclSaleCache = { key: null, map: null };
  function excludedSale(v) {
    if (!v) return true;
    var no = String(v.number == null ? '' : v.number).trim();
    var stmt = String(v.statement || '').trim();
    if (no === 'سداد نقدي' || no === 'رصيد سابق' || stmt === 'سداد نقدي' || stmt === 'رصيد سابق' || v.is_opening_row) return true;
    var key = (typeof EXCL_SALES !== 'undefined' ? EXCL_SALES.length : 0) + '|' + (typeof exclLoad === 'function' ? JSON.stringify((exclLoad() || {}).sales || []) : '');
    if (__exclSaleCache.key !== key) {
      var m = {};
      try {
        EXCL_SALES.forEach(function (k) { m[String(k)] = 1; });
        var el = exclLoad();
        ((el && el.sales) || []).forEach(function (k) { m[String(k)] = 1; });
      } catch (e) { hsxLogErr('excludedSale', e); }
      __exclSaleCache = { key: key, map: m };
    }
    /* v174 — قاعدة المالك: أي فاتورة تاريخها بعد يوم النسخة بتتحسب، حتى لو رقمها
       في قائمة الاستبعاد (القائمة كانت بتستبعدها لسبب التاريخ بس). */
    var __day = '';
    try { __day = refDay(); } catch (e) { __day = ''; }
    var __dt = normDate(v.date);
    if (__day && __dt && __dt > __day) return false;
    return !!__exclSaleCache.map[no];
  }
  function repTable(from, to) {
    var d = D() || {}, cs = d.customers || [], inv = invoices();
    var emps = (Array.isArray(d.employees) && d.employees.length) ? d.employees : ((ext() && ext().employees) || []);
    function nm(raw) {
      var t = String(raw == null ? '' : raw).trim();
      if (root.HSBI_REPS && root.HSBI_REPS.name) { try { t = root.HSBI_REPS.name(t, emps); } catch (e) {} }
      if (t) t = t.replace(' — مش في جدول الموظفين', '');
      return t || 'بدون مندوب';
    }
    var by = {};
    function slot(name) { return by[name] || (by[name] = { name: name, sales: 0, paid: 0, invoices: 0, customers: 0, balance: 0, unknown: 0, last: '' }); }
    /* v170: نفس استبعاد شاشة المبيعات بالحرف.
       «سداد نقدي» و«رصيد سابق» مش فواتير بيع، وقائمة المستبعدين المعتمدة (EXCL_SALES)
       شاشة المبيعات بتشيلها من الإجمالي والعدد. تحليل المناديب كان بيعدّها،
       فمندوب واحد كان بيطلع بفواتير زيادة وسطور سداد نقدي مكررة. */


    /* كل مندوب في جدول الموظفين يظهر — حتى اللي مبيعش ولا فاتورة */
    emps.forEach(function (e) { var n = nm(e && (e.code != null ? e.code : e.name)); if (n) slot(n); });
    var inRange = function (dt) { var x = normDate(dt); if (from && x < from) return false; if (to && x > to) return false; return true; };
    /* توزيع منفصل حسب اسم المندوب المكتوب في ملاحظة الفاتورة — مش بيدخل في
       إجمالي الشاشة المتحقق، عشان مفيش رقم يتغير. */
    var noteAgg = {}, noteMatched = 0, noteUnmatched = 0, unknownCodes = {};
    /* v244: ملف المبيعات هو مصدر تحليل المناديب — نفس عمود «اسم البائع» اللي شاشة
       المناديب بتقرا منه، فتطلع نفس التوزيع ونفس الأرقام بالحرف. الباك مالوش أسماء
       مناديب (كود المندوب فيه فاضي)، فمينفعش يبقى هو المصدر وهو ناقص. */
    var __sfRep = [];
    try { __sfRep = srcFileRows('sales') || []; } catch (eSF) { __sfRep = []; }
    if (__sfRep.length) {
      var __fa = repFileAgg();
      REP_NOTES = {
        source: 'file',
        rows: (__fa.list || []).map(function (o) {
          return { name: o.name, sales: Math.round(o.sales * 100) / 100, invoices: o.invoices,
            paid: Math.round(o.paid * 100) / 100, remaining: Math.round(o.remaining * 100) / 100, notes: {} };
        }),
        matched: __fa.all.invoices, unmatched: __fa.all.noSeller, total: __fa.all.invoices,
        unknownCodes: [], salesTotal: Math.round(__fa.all.sales * 100) / 100
      };
    }
    inv.forEach(function (v) {
      if (__sfRep.length) return;   /* المصدر بقى الملف — مفيش عدّ من الباك */
      if (!v || v.kind !== 'sale' || !inRange(v.date)) return;
      if (v.is_opening_row || String(v.statement || '').trim() === 'رصيد سابق') return;   /* الأرصدة الافتتاحية مش فواتير */
      if (String(v.statement || '').trim() === 'سداد نقدي') return;                       /* سداد نقدي مش فاتورة */
      if (excludedSale(v)) return;
      var dc = (v.delegate_code != null && String(v.delegate_code).trim() !== '') ? String(v.delegate_code).trim() : '';
      var amt = saleAmt(v);
      var known = dc && dc !== '0' && emps.some(function (e) { return String(e.code == null ? '' : e.code).trim() === dc; });
      if (known) {
        noteMatched++;
        var nmx = nm(dc);
        var o = noteAgg[nmx] || (noteAgg[nmx] = { name: nmx, sales: 0, invoices: 0, notes: {} });
        /* الفاتورة الزبالة (إجمالي صفر ومفيش سطور) مابتتحسبش في العدّ — المبلغ زي ما هو. */
        var garbage0 = (Number(v.total) || 0) === 0 && !(v.lines && v.lines.length) && !isCashRow(v) && !v.is_opening_row;
        o.sales += amt; if (!garbage0) o.invoices++;
      } else {
        noteUnmatched++;
        if (dc) unknownCodes[dc] = (unknownCodes[dc] || 0) + 1;
      }
    });
    if (!__sfRep.length) REP_NOTES = {
      source: 'bak',
      rows: Object.keys(noteAgg).map(function (k) { return noteAgg[k]; }).sort(function (a, b) { return b.sales - a.sales; }),
      matched: noteMatched, unmatched: noteUnmatched, total: noteMatched + noteUnmatched,
      unknownCodes: Object.keys(unknownCodes).map(function (c) { return { code: c, count: unknownCodes[c] }; })
    };
    var custCodes = {};
    cs.forEach(function (c) { custCodes[String(c.code == null ? '' : c.code)] = 1; });
    var byCust = {}, orphan = { sales: 0, paid: 0, count: 0, last: '' };
    inv.forEach(function (v) {
      if (!v || v.kind !== 'sale') return;
      if (!inRange(v.date)) return;
      if (excludedSale(v)) return;
      var k = String(v.customer_code == null ? '' : v.customer_code);
      var tgt = custCodes[k] ? (byCust[k] || (byCust[k] = { sales: 0, paid: 0, count: 0, last: '' })) : orphan;
      tgt.sales += saleAmt(v);
      tgt.paid += Number(v.creditor) || 0;
      if (String(v.number || '') !== 'سداد نقدي') tgt.count++;   /* سداد نقدي مش فاتورة */
      if (v.date && String(v.date) > tgt.last) tgt.last = String(v.date);
      /* المندوب: كود المندوب على الفاتورة نفسها (delegate_cod) — مش كود العميل */
      var dc2 = (v.delegate_code != null && String(v.delegate_code).trim() !== '') ? String(v.delegate_code).trim() : '';
      var known2 = dc2 && dc2 !== '0' && emps.some(function (e) { return String(e.code == null ? '' : e.code).trim() === dc2; });
      var repSlot = slot(known2 ? nm(dc2) : 'بدون بائع');
      repSlot.sales += saleAmt(v);
      repSlot.paid += Number(v.creditor) || 0;
      var garbageR = (Number(v.total) || 0) === 0 && !(v.lines && v.lines.length) && !isCashRow(v) && !v.is_opening_row;
      if (!garbageR) repSlot.invoices++;
      if (v.date && String(v.date) > repSlot.last) repSlot.last = String(v.date);
    });
    cs.forEach(function (c) {
      var o = slot(nm(c.delegate));
      o.customers++;
      var iv = byCust[String(c.code == null ? '' : c.code)];
      if (iv && iv.last > o.last) o.last = iv.last;
      var b = Number(c.balance_current != null ? c.balance_current : c.balance);
      if (isFinite(b)) o.balance += b; else o.unknown++;
    });
    /* فواتير لعميل مش موجود في جدول العملاء → «بدون مندوب»، مش بتتسقط */
    if (orphan.count || orphan.sales) { var oz = slot('بدون مندوب'); oz.sales += orphan.sales; oz.paid += orphan.paid; oz.invoices += orphan.count; if (orphan.last > oz.last) oz.last = orphan.last; }
    return Object.keys(by).map(function (k) {
      var o = by[k];
      o.avg = o.invoices ? o.sales / o.invoices : null;
      o.rate = o.sales > 0 ? (o.paid / o.sales) * 100 : null;
      o.remaining = Math.round((o.sales - o.paid) * 100) / 100;
      return o;
    }).sort(function (a, b) { return (b.sales - a.sales) || String(a.name).localeCompare(String(b.name), 'ar'); });
  }
  function showReps() { renderReps(); }

  /* ===================== 3) المساعد: أسئلة الأصناف والرفض الصريح =====================
     المساعد الأصلي بيردّ على المبيعات/العملاء/الموردين. اللي كان ناقص: أسئلة
     الأصناف (الأكثر مبيعًا/ربحًا/الراكد/الناقص) وأداء المناديب، والرفض الصريح
     لطلبات الكتابة. بنضيفهم هنا من نفس البيانات، ومن غير أي خدمة خارجية. */
  function chatAnswer(q) {
    var t = String(q || '').trim();
    if (!t) return null;
    if (/(اعمل|أنشئ|انشئ|أضف|اضف|عدّل|عدل|امسح|احذف|احفظ|اعتمد|سجّل|سجل)\s/.test(t)) {
      return { text: 'المنصة دي للقراءة والتحليل بس — مش بتنشئ ولا بتعدّل ولا بتمسح أي بيانات. التعديل بيتم في حساباتي نفسه.', source: 'سياسة القراءة فقط' };
    }
    var a = null;
    try { a = root.HSBI_ITEMS && root.HSBI_ITEMS.analyze({ staleDays: 180 }); } catch (e) { a = null; }
    if (!a) return null;
    function money2(v) { return v == null || !isFinite(v) ? 'غير متاح' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function num2(v) { return v == null || !isFinite(v) ? 'غير متاح' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
    function top(list, val, label) {
      return list.slice(0, 10).map(function (o, i) { return (i + 1) + '. ' + o.code + ' ' + o.name + ': ' + val(o) + (label ? (' ' + label) : ''); }).join('\n');
    }
    if (/(راكد|مش بيتباع|واقف|بايظ)/.test(t)) {
      return { text: 'الأصناف الراكدة (مفيش بيع في آخر 180 يوم): ' + a.stagnantCount + ' صنف\n' + top(a.stagnant, function (o) { return num2(o.qty) + ' ' + (o.unit || ''); }, ''), source: 'تحليل الأصناف من سطور الفواتير' };
    }
    if (/(ناقص|خلص|رصيده صفر|صفر)/.test(t)) {
      return { text: 'أصناف رصيدها صفر: ' + a.zeroStock.length + ' · أصناف رصيدها سالب: ' + a.negative.length + '\n' + top(a.zeroStock, function (o) { return (o.soldQty ? ('كان بيتباع ' + num2(o.soldQty)) : 'مبيعش قبل كده'); }, ''), source: 'أرصدة المخزون' };
    }
    if (/(أكتر|اكتر|أكثر|اكثر).*(ربح|هامش)|(ربح).*(صنف)/.test(t)) {
      return { text: 'الربح مش بيتحسب في المنصة. الأرقام المتاحة: المبيعات وتكلفة البضاعة والمصروفات، كل واحد لوحده.', source: 'المنصة' };
    }
    if (/(أكتر|اكتر|أكثر|اكثر).*(صنف|بضاعة|منتج)/.test(t) || /(صنف).*(مبيع)/.test(t)) {
      return { text: 'أكثر 10 أصناف مبيعًا (كمية):\n' + top(a.topQty, function (o) { return num2(o.qty) + ' ' + (o.unit || ''); }, '') + '\n\nبالقيمة:\n' + top(a.topValue.slice(0, 5), function (o) { return money2(o.value); }, ''), source: 'سطور فواتير البيع' };
    }
    if (/(مندوب|مندوبين)/.test(t)) {
      var rp = repTable();
      return { text: 'أداء المناديب (' + rp.length + '):\n' + rp.slice(0, 10).map(function (o, i) { return (i + 1) + '. ' + o.name + ': مبيعات ' + money2(o.sales) + ' · تحصيل ' + money2(o.paid) + ' · عملاء ' + o.customers; }).join('\n'), source: 'كارت العميل + فواتير البيع' };
    }
    return null;
  }
  function wrapChat() {
    var C = root.HSAI_CHAT;
    if (!C || C.__hsxWrapped) return;
    var origAsk = C.ask;
    var wrapped = function (q, st) {
      var extra = null;
      try { extra = chatAnswer(q); } catch (e) { extra = null; }
      var base = origAsk(q, st);
      if (!extra) return base;
      var baseText = String((base && (base.text || base.answer)) || '');
      /* لو المساعد الأصلي ردّ بردّ «حدّد الموضوع» أو بردّ عام، بنقدّم الإجابة الأدق. */
      var weak = !baseText || /يفضّل تحديد الموضوع|مش قادر أفهم|ماعرفش|لا أعرف/.test(baseText);
      if (!weak) return base;
      return { role: 'assistant', text: extra.text, source: extra.source, at: new Date().toISOString() };
    };
    wrapped.__hsxWrapped = true;
    try { root.HSAI_CHAT = { ask: wrapped, history: C.history, reset: C.reset }; } catch (e) {}
  }


  /* ===================== 4) أعمار الديون (30/60/90) =====================
     الرصيد المستحق لكل عميل بيتوزّع على فواتيره من الأقدم للأحدث (FIFO)، وكل
     فاتورة بتدخل الشريحة بتاعة عمرها. الطريقة مكتوبة على الشاشة — مفيش توزيع
     دفع على فاتورة بعينها في الملف، فالتوزيع ده تقريب للأعمار مش مطابقة سداد. */
  function agingRows(asOf) {
    var d = D() || {}, ref = asOf || (d.meta && (d.meta.day || d.meta.period_to)) || new Date().toISOString().slice(0, 10);
    var byCust = {};
    (d.invoices || []).forEach(function (v) {
      if (!v || v.kind !== 'sale' || v.is_opening_row) return;
      var k = String(v.customer_code == null ? '' : v.customer_code);
      if (!k) return;
      var t = Number(v.total) || 0;
      if (t <= 0) return;
      (byCust[k] || (byCust[k] = [])).push({ date: normDate(v.date), total: t, number: v.number });
    });
    function days(a, b) {
      var d1 = new Date(a + 'T00:00:00'), d2 = new Date(b + 'T00:00:00');
      if (isNaN(d1) || isNaN(d2)) return null;
      return Math.round((d2 - d1) / 86400000);
    }
    var rows = [];
    (d.customers || []).forEach(function (c) {
      /* نفس مصدر شاشة العملاء بالظبط (بما فيه الفواتير المستقبلية) — قبل كده كان
         بياخد الرصيد من جدول العملاء فالإجمالي كان ناقص 60. */
      var bal = custBal(c);
      if (!isFinite(bal) || bal <= 0.009) return;
      var list = (byCust[String(c.code == null ? '' : c.code)] || []).slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      var rem = bal, b30 = 0, b60 = 0, b90 = 0, b99 = 0, noDate = 0;
      list.forEach(function (v) {
        if (rem <= 0.009) return;
        var take = Math.min(rem, v.total);
        rem -= take;
        var age = v.date ? days(v.date, ref) : null;
        if (age == null) { noDate += take; return; }
        if (age <= 30) b30 += take; else if (age <= 60) b60 += take; else if (age <= 90) b90 += take; else b99 += take;
      });
      if (rem > 0.009) noDate += rem; /* رصيد مش مغطّى بفواتير مسجّلة (افتتاحي/تسويات) */
      rows.push({ code: c.code, name: c.name || ('كود ' + c.code), balance: bal, b30: b30, b60: b60, b90: b90, b99: b99, noDate: noDate, invoices: list.length });
    });
    rows.sort(function (a, b) { return (b.b99 + b.b90) - (a.b99 + a.b90) || b.balance - a.balance; });
    return { ref: ref, rows: rows };
  }
  function renderAging() {
    var v = ensureView('view-aging-x');
    var a = agingRows();
    var t = a.rows.reduce(function (o, r) { o.balance += r.balance; o.b30 += r.b30; o.b60 += r.b60; o.b90 += r.b90; o.b99 += r.b99; o.noDate += r.noDate; return o; }, { balance: 0, b30: 0, b60: 0, b90: 0, b99: 0, noDate: 0 });
    var top = a.rows.slice(0, 40);
    v.innerHTML =
      '<div class="strip">' +
        '<div class="strip-item"><span>إجمالي المستحق</span><b>' + money(t.balance) + '</b></div>' +
        '<div class="strip-item"><span>0–30 يوم</span><b>' + money(t.b30) + '</b></div>' +
        '<div class="strip-item"><span>31–60</span><b>' + money(t.b60) + '</b></div>' +
        '<div class="strip-item"><span>61–90</span><b>' + money(t.b90) + '</b></div>' +
        '<div class="strip-item"><span>أكثر من 90</span><b class="c-bad">' + money(t.b99) + '</b></div>' +
      '</div>' +
      '<div class="hint" style="white-space:normal;margin-bottom:8px">مرجع التاريخ: ' + esc(a.ref) + ' · الرصيد المستحق لكل عميل بيتوزّع على فواتيره من الأقدم للأحدث، وعمر الفاتورة بيحدد الشريحة. ده تقريب للأعمار — الملف مابيربطش كل دفعة بفاتورة بعينها. عمود «بدون تاريخ» = رصيد مش مغطّى بفواتير مسجّلة (رصيد افتتاحي أو تسوية).</div>' +
      (top.length ? '<div class="list">' + top.map(function (r) {
        return '<div class="item-row"><div class="item-main"><div class="item-title">' + esc(r.name) + ' <small>كود ' + esc(r.code) + '</small></div>' +
          '<div class="item-sub" style="white-space:normal">0–30: ' + money(r.b30) + ' · 31–60: ' + money(r.b60) + ' · 61–90: ' + money(r.b90) + ' · +90: ' + money(r.b99) + (r.noDate > 0.009 ? (' · بدون تاريخ: ' + money(r.noDate)) : '') + '</div></div>' +
          '<div class="item-val">' + money(r.balance) + '<small>' + (r.b99 > 0.009 ? 'فيه متأخر +90' : '') + '</small></div></div>';
      }).join('') + '</div>' : '<div class="empty">مفيش أرصدة مستحقة على العملاء في النسخة الحالية.</div>');
    current = 'aging';
    activate('view-aging-x', 'أعمار الديون', 'توزيع المستحق على 30 / 60 / 90 يوم');
    reapply();
  }
  function showAging() { renderAging(); }


  /* ===== حارس القراءة فقط لنسخة النشر =====
     نسخة اللينك بتدخل على مشروع الإنتاج بنفس حسابات المناديب، فالنشر (الكتابة)
     لازم يتقفل بالكود مش بالنصيحة: أي محاولة نشر بترجع رفض واضح. */
  function guardReadOnly() {
    var cfg = root.HSBI_FIREBASE_TEST || {};
    var TA = root.HSBI_TEST_AUTH;
    if (!TA || !cfg.readOnly) return;
    if (TA.publish && !TA.__readOnlyGuarded) {
      TA.publish = function () { return Promise.reject(new Error('النسخة دي للقراءة فقط — النشر مقفول.')); };
      TA.__readOnlyGuarded = true;
    }
  }


  /* ===================== وضع الشاشات الثلاثة =====================
     المنصة معروضة للتلاتة المتحققين بس: العملاء · الموردين · قوائم الأسعار.
     باقي الشاشات بتفضل في الكود وبتتخفي من التنقل — مش بتتمسح. */
  var FOCUS_VIEWS = [
    { key: 'home', label: 'المدير الذكي' },
    { key: 'stock', label: 'المخزون' },
    { key: 'customers', label: 'العملاء' },
    { key: 'suppliers', label: 'الموردين' },
    { key: 'prices', label: 'الأسعار' },
    { key: 'returns', label: 'المرتجعات' },
    { key: 'reps', label: 'المناديب' },
    { key: 'reports', label: 'التقارير' }
  ];
  var FOCUS_KEYS = FOCUS_VIEWS.map(function (v) { return v.key; });
  function syncFocusActive() {
    ['sideNav', 'bottomNav'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      Array.prototype.forEach.call(el.querySelectorAll('[data-focus-key]'), function (b) {
        if (b.dataset.focusKey === current) b.classList.add('active'); else b.classList.remove('active');
      });
    });
  }
  var custQ = '';
  var custLimit = 120;
  /* فلتر الأرصدة: الكل · عليهم فلوس · رصيدهم صفر · ليهم فلوس. */
  var custFilter = 'all';
  function renderCustomers() {
    var v = ensureView('view-customers-x');
    var d = D() || {}, cs = (d && d.customers) || [];
    var __customerSourceMissing = sourceUnavailableReason('customers');
    if (__customerSourceMissing) { renderUnavailable(v, 'العملاء', 'customers', __customerSourceMissing, ['عملاء', 'الدفعات', 'سندات الدفعات', 'الأرصدة'], 'بيانات العملاء والدفعات'); return; }
    /* v266: الفهرس التقيل بيتبني مرة واحدة لكل نسخة. لو لسه، بنرسم الهيكل فورًا
       بأرقام مكانها شرطة — نفس الصفوف ونفس الأعمدة — والأرقام بتتعابى أول ما
       الفهرس يخلص (نفس الرسم بالظبط، من غير أي نص زيادة). */
    var __custPending = false;
    try {
      __custPending = !!(root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.indexReady === 'function' && !root.HSBI_ACCOUNTS.indexReady(d));
    } catch (eIR) { __custPending = false; }
    if (__custPending) {
      setTimeout(function () {
        try { if (root.HSBI_ACCOUNTS.warmIndex) root.HSBI_ACCOUNTS.warmIndex(D()); } catch (eW) {}
        try { renderCustomers(); } catch (eR2) {}
      }, 0);
    }
    var __ambiguousDebtRows = [];
    try { var __rc = __custPending ? null : reconcileNow(); __ambiguousDebtRows = (__rc && __rc.ambiguous) || []; } catch (eAmb) {}
    var __ambiguousCodes = Object.create(null);
    __ambiguousDebtRows.forEach(function (r) { (r.codes || []).forEach(function (code) { __ambiguousCodes[normCode(code)] = 1; }); });
    var rows = cs.map(function (c) {
      if (__custPending) return { code: String(c.code == null ? '' : c.code), name: String(c.name || '').trim() || ('كود ' + c.code), balance: null, balanceSource: '', balanceReason: '', delegate: String(c.delegate || '').trim(), mobile: String(c.mobile || c.phone || '').trim() };
      var b = custBal(c, __rc), ambBak = !!__ambiguousCodes[normCode(c && c.code)] && String(c.balance_source || '') === 'bak';
      return { code: String(c.code == null ? '' : c.code), name: String(c.name || '').trim() || ('كود ' + c.code), balance: b, balanceSource: String(c.balance_source || ''), balanceReason: ambBak ? 'رصيد من الباك؛ صف ملف المديونات ملتبس وغير منسوب' : String(c.balance_reason || ''), delegate: String(c.delegate || '').trim(), mobile: String(c.mobile || c.phone || '').trim() };
    });
    var __customerBakAvailable = hasBakLedgerData();
    var __debtSummary = debtFileSummary();
    var __balanceUnavailable = !__customerBakAvailable && !__debtSummary.count;
    var __fileOnlyBalances = !__customerBakAvailable && __debtSummary.count > 0;
    if (__fileOnlyBalances) rows.forEach(function (r) { if (r.balanceSource !== 'debts') r.balance = null; });
    function openAmbiguousDebtRow(row) {
      var rec = row && row.ambiguousDebt;
      if (!rec) return;
      var key = matchKey(rec.name), saleRows = (srcFileRows('sales') || []).filter(function (x) { return matchKey(x && x.customer) === key; }),
          payRows = (srcFileRows('pay') || []).filter(function (x) { return matchKey(x && x.customer) === key; });
      var movements = saleRows.map(function (x) {
        return '<div class="item-row"><div class="item-main"><div class="item-title">بيع · فاتورة ' + esc(x.number || '—') + '</div><div class="item-sub">' + esc(x.date || '—') + ' · ' + esc(x.customer || rec.name) + '</div></div><div class="item-val">' + money(x.total) + '</div></div>';
      }).concat(payRows.map(function (x) {
        return '<div class="item-row"><div class="item-main"><div class="item-title">دفعة/مرتجع من ملف الدفعات</div><div class="item-sub">' + esc(x.date || '—') + ' · ' + esc(x.customer || rec.name) + '</div></div><div class="item-val">' + money(x.amount) + '</div></div>';
      })).join('');
      var html = '<div class="note note-warn" style="white-space:normal">حركة غير مؤكدة — فيه أكتر من كود بنفس الاسم. الحركات التالية مطابقة بالاسم من ملفات المبيعات والدفعات فقط، ومش منسوبة لكود واحد.</div>' +
        '<div class="strip"><div class="strip-item"><span>الرصيد من ملف المديونات</span><b>' + money(rec.balance) + '</b></div></div>' +
        (movements ? '<div class="list">' + movements + '</div>' : '<div class="empty">مفيش حركة في الملفات. الرصيد المعروض من ملف المديونات.</div>');
      openDrawer(rec.name, 'كود غير محدد · من ملف المديونات', html);
    }
    var q = custQ.trim();
    var shown = rows.filter(function (r) { return !q || matchQ(q, [r.name, r.code, r.mobile]); });
    /* تناغم: كل العملاء موجودين من الباك — الفلتر بيختار بس مش بيخفي حد. */
    if (!__balanceUnavailable && custFilter === 'debt') shown = shown.filter(function (r) { return r.balance !== null && r.balance > 0.005; });
    else if (!__balanceUnavailable && custFilter === 'zero') shown = shown.filter(function (r) { return r.balance !== null && Math.abs(r.balance) <= 0.005; });
    else if (!__balanceUnavailable && custFilter === 'credit') shown = shown.filter(function (r) { return r.balance !== null && r.balance < -0.005; });
    /* الكود المطابق بالحرف الأول، بعده اللي بيبدأ بالكود، بعده اللي فيه الكود، وبعدهم الاسم */
    if (q) {
      var qq = String(q).trim();
      var rank = function (r) {
        if (String(r.code) === qq) return 0;
        if (String(r.code).indexOf(qq) === 0) return 1;
        if (String(r.code).indexOf(qq) >= 0) return 2;
        if (String(r.name).trim() === qq) return 3;
        if (String(r.name).indexOf(qq) >= 0) return 4;
        return 5;
      };
      shown = shown.slice().sort(function (a, b) { return rank(a) - rank(b) || String(a.code).localeCompare(String(b.code)); });
    }
    var __totalShown = shown.length;
    var __limit = custLimit;
    shown = shown.slice(0, __limit);
    /* لو ملف المديونيات مرفوع، رصيد العميل في الشاشة = رقم الملف بالحرف
       (نفس اللي اتحسب في طبقة الحساب)، مش حساب تاني من الحركة. */
    try {
      var __debtsByCode = {};
      var __dList = (D() || {}).customers || [];
      __dList.forEach(function (c) { if (c && (c.balance_source === 'debts' || c.balance_source === 'files_derived')) __debtsByCode[String(c.code)] = Number(c.balance) || 0; });
      if (Object.keys(__debtsByCode).length) rows.forEach(function (r) { var k = String(r.code); if (Object.prototype.hasOwnProperty.call(__debtsByCode, k)) r.balance = __debtsByCode[k]; });
    } catch (e) {}
    var __paySourceMissing = sourceUnavailableReason('pay');
    var __returnSourceMissing = sourceUnavailableReason('returns');
    var tot = rows.reduce(function (a, r) { return a + (r.balance === null ? 0 : r.balance); }, 0);
    var unknown = rows.filter(function (r) { return r.balance === null; }).length;
    var owing = rows.filter(function (r) { return r.balance !== null && r.balance > 0; }).length;
    var sumPos = Math.round(rows.reduce(function (a, r) { return a + (r.balance !== null && r.balance > 0 ? r.balance : 0); }, 0) * 100) / 100;
    var sumNeg = Math.round(rows.reduce(function (a, r) { return a + (r.balance !== null && r.balance < 0 ? r.balance : 0); }, 0) * 100) / 100;
    var negCount = rows.filter(function (r) { return r.balance !== null && r.balance < 0; }).length;
    if (__fileOnlyBalances) { sumPos = __debtSummary.positiveTotal; sumNeg = Math.round((__debtSummary.netTotal - __debtSummary.positiveTotal) * 100) / 100; tot = __debtSummary.netTotal; }
    v.innerHTML = (__balanceUnavailable
      ? '<div class="note note-warn" style="white-space:normal">أرصدة العملاء غير متاحة بدون ملف .bak أو ملف مديونات.</div>'
      : (__fileOnlyBalances
        ? '<div class="note note-warn" style="white-space:normal">الأرقام المعروفة أدناه من ملف المديونات فقط. أرصدة حركة الحساب والعملاء غير المطابقين للملف غير متاحة بدون .bak.</div>'
        : periodBar(PERIOD.to
        ? ('الأرصدة «رصيد حتى ' + esc(PERIOD.to) + '» محسوبة من الحركة: رصيد أول المدة + كل حركة قبله.')
        : ('الأرصدة الحالية حتى آخر يوم في النسخة (' + esc(refDay()) + ').')) +
        '<div class="hint" style="margin-top:4px;font-size:11.5px;opacity:.8">الفلتر بيأثر على الحركات والفواتير — الرصيد محسوب حتى آخر يوم في النسخة (' + esc(refDay()) + ').</div>')) +
      /* v222: ملف مديونات من غير باك = عدد عملاء بدون أرصدة. سطر يقول السبب
         بدل ما (420 عميل) و(0 جنيه) يظهروا جنب بعض. */
      (function () {
        try {
          var __d = D();
          var __hasBak = !!(__d && __d.meta && __d.meta.ok === true && (((__d.invoices || []).length) || (((__d.ext || {}).sale_invoices || []).length)));
          var __debtsN = (srcFileRows('debts') || []).length;
          if (!__hasBak && __debtsN) return '<div class="note note-warn" style="margin:6px 0;white-space:normal">ملف المديونات مرفوع (' + __debtsN + ' عميل) — الأرصدة بتظهر بعد رفع الباك، لأن الرصيد بيتطبق على حركة كل عميل.</div>';
        } catch (eHB) { }
        return '';
      })() +
      kpiRow([
        { label: __fileOnlyBalances ? 'إجمالي المديونية من الملف' : 'إجمالي المديونية (المدين فقط)', value: __custPending ? '—' : (__balanceUnavailable ? 'غير متاح' : (money(sumPos) + (unknown ? ' · جزئي' : ''))), cls: 'kpi-v-big', sub: __balanceUnavailable ? 'محتاج ملف .bak أو المديونات' : (__fileOnlyBalances ? __debtSummary.positiveCount + ' رصيد موجب من ملف المديونات' : 'مجموع الأرصدة الموجبة بس') },
        { label: __fileOnlyBalances ? 'الأرصدة السالبة من الملف' : 'أرصدة دائنة', value: __custPending ? '—' : (__balanceUnavailable ? 'غير متاح' : money(sumNeg)), cls: 'c-ok', sub: __balanceUnavailable ? 'محتاج ملف .bak أو المديونات' : (__fileOnlyBalances ? 'من ملف المديونات' : (negCount + ' عميل رصيده سالب')) },
        { label: __fileOnlyBalances ? 'صافي ملف المديونات' : 'الصافي بعد الدائنين', value: __custPending ? '—' : (__balanceUnavailable ? 'غير متاح' : money(tot)), cls: 'kpi-v-big', sub: __balanceUnavailable ? 'محتاج ملف .bak أو المديونات' : (__fileOnlyBalances ? 'من ملف المديونات، ليس حركة الحساب' : 'المجموع الجبري (مدين + دائن)') },
        { label: 'عملاء', value: (function () {
          /* v188: عدد العملاء من ملف المديونات (420) — مش عدد الموجبين بس. */
          try { if (srcFileRows('debts').length) return String(rows.length); } catch (eC) {}
          return String(rows.length);
        })(), sub: (function () {
          try { if (srcFileRows('debts').length) { var ct = root.HSX && root.HSX._custTotals ? root.HSX._custTotals() : null; return ct ? (__debtSummary.count + ' صف في ملف المديونات: ' + ct.fileMatched + ' مطابق + ' + ct.ambiguousFileRows + ' ملتبس غير منسوب · ' + ct.count + ' عميل إجمالي = ' + ct.fileMatched + ' مطابق + ' + ct.bakOnly + ' من الباك بلا مطابقة قطعية + ' + ct.noMovement + ' بلا حركة · ' + ct.unknown + ' رصيد غير متاح') : 'إجمالي كل العملاء في النسخة'; } } catch (eC2) {}
          return owing + ' عليهم رصيد';
        })() }
      ]) +
      (__ambiguousDebtRows.length ? '<div class="note note-warn" style="white-space:normal;margin:6px 0">' + __ambiguousDebtRows.length + ' صف من ملف المديونات غير منسوب لكود واحد بسبب تطابق الاسم مع أكثر من عميل. يظهر منفصلًا ولا يدخل في إجمالي العملاء.</div>' : '') +
      (srcGaps().any ? ('<div class="hsx-card" style="padding:10px;margin:6px 0;border:1px solid #b45309;background:rgba(180,83,9,.12)">' +
        '<div style="font-weight:800;color:#f59e0b;margin-bottom:4px">⚠ ' + esc(srcGapText()) + '</div>' +
        '<div class="hint" style="white-space:normal">ارفع الملف الناقص من شاشة «رفع النسخة» عشان الأرقام تبقى نهائية. الكشف والطباعة والإرسال مقفولين لحد ما الملف يترفع.</div></div>') : '') +
      (function () {
        var ps = paySplit();
        return '<div class="hsx-card" style="padding:10px;margin:6px 0">' +
          '<div style="font-weight:800;margin-bottom:6px">الدفعات والمرتجعات — كل واحدة لوحدها</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
            '<span class="tag tag-info">دفعات (سداد): ' + (__paySourceMissing ? 'غير متاح' : (money(ps.paid) + ' · ' + ps.paidCount.toLocaleString('en-US') + ' سند')) + '</span>' +
            '<span class="tag tag-mute">صافي مرتجعات البيع (بعد الخصم): ' + (__returnSourceMissing ? 'غير متاح' : (money(ps.retsSale) + ' · ' + ps.retsSaleCount + ' مستند')) + '</span>' +
            (ps.retsBuyCount ? ('<span class="tag tag-mute">صافي مرتجعات الشراء (بعد الخصم، على المورد): ' + money(ps.retsBuy) + ' · ' + ps.retsBuyCount + ' مستند</span>') : '') +
            '<span class="tag tag-ok">المجموع (دفعات + صافي مرتجعات بيع): ' + money(ps.total) + ' — زي تقرير حساباتي</span>' +
          '</div>' +
          '<div class="hint" style="white-space:normal;margin-top:6px">' + (__paySourceMissing || __returnSourceMissing ? 'البيانات غير متاحة. السبب: ' + esc(__paySourceMissing || __returnSourceMissing) + ' ' : '') + 'تقرير الدفعات في حساباتي بيجمع الاتنين في رقم واحد. أي رقم مدفوعات هنا لازم يتكتب جنبه هو أنهي واحد: الدفعات لوحدها، المرتجعات لوحدها، ولا المجموع.</div>' +
        '</div>';
      })() +
      '<div class="hint" style="white-space:normal;margin:6px 0">الرصيد = رصيد أول المدة + المبيعات − المدفوعات − المرتجعات. اضغط أي عميل يفتح كشف الحساب كامل.</div>' +
      '<div class="search"><input type="search" id="hsxCustQ" value="' + esc(custQ) + '" placeholder="ابحث بالاسم أو الكود أو الموبايل..." autocomplete="off"><\/div>' +
      '<div class="chips" style="margin:6px 0">' +
        ['all:الكل', 'debt:عليهم فلوس', 'zero:رصيدهم صفر', 'credit:ليهم فلوس'].map(function (p2) {
          var k2 = p2.split(':')[0], lb2 = p2.split(':')[1];
          return '<button type="button" class="chip' + (custFilter === k2 ? ' active' : '') + '" data-cust-filter="' + k2 + '">' + lb2 + '</button>';
        }).join('') +
      '</div>' +
      (shown.length ? '<div class="list">' + shown.map(function (r) {
        return '<button type="button" class="item-row"' + (r.ambiguousDebt ? (' data-hsx-debt-file="' + r.fileRowIndex + '"') : (' data-hsx-cust="' + esc(r.code) + '"')) + '>' +
          '<div class="item-main"><div class="item-title">' + esc(r.name) + '</div>' +
          '<div class="item-sub">' + (r.ambiguousDebt ? 'كود غير محدد' : ('كود ' + esc(r.code) + (r.mobile ? (' · ' + esc(r.mobile)) : ''))) + '</div></div>' +
          '<div class="item-val ' + (r.balance > 0 ? 'c-bad' : '') + '">' + (__custPending ? '—' : (r.balance == null ? 'غير متاح' : money(r.balance))) + '<small>' + (__custPending ? 'الرصيد' : esc(r.balanceReason || (r.balance == null ? 'غير متاح في الملفات' : 'الرصيد'))) + '</small></div></button>';
      }).join('') + '</div>' +
        (__totalShown > __limit
          ? ('<div class="chips" style="justify-content:center;margin:10px 0"><button type="button" class="chip" id="hsxCustMore">اعرض المزيد (' + (__totalShown - __limit) + ' فاضل)</button></div>' +
             '<div class="hint" style="text-align:center">بيتعرض ' + __limit + ' من ' + __totalShown + '</div>')
          : '') : '<div class="empty">' + (rows.length ? 'لا يوجد عميل مطابق للبحث.' : (hsxIsOwner() ? 'ارفع نسخة .bak الأول عشان تظهر العملاء.' : 'مفيش بيانات على الجهاز ده لسه — البيانات بتتحدّث من حساب المالك.')) + '</div>');
    wirePeriod(v, renderCustomers);
    Array.prototype.forEach.call(v.querySelectorAll('[data-cust-filter]'), function (b2) {
      b2.onclick = function () { custFilter = b2.getAttribute('data-cust-filter'); custLimit = 120; renderCustomers(); };
    });
    var mb = $('hsxCustMore');
    if (mb) mb.onclick = function () { custLimit += 120; renderCustomers(); };
    var qi = $('hsxCustQ');
    if (qi) qi.oninput = deb(function () { custQ = qi.value; custLimit = 120; renderCustomers(); var n = $('hsxCustQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250);
    Array.prototype.forEach.call(v.querySelectorAll('[data-hsx-cust]'), function (b) {
      b.onclick = function () { openParty('customer', b.dataset.hsxCust); };
    });
    Array.prototype.forEach.call(v.querySelectorAll('[data-hsx-debt-file]'), function (b) {
      b.onclick = function () { openAmbiguousDebtRow(__ambiguousDebtRows[Number(b.dataset.hsxDebtFile)]); };
    });
    current = 'customers';
    activate('view-customers-x', 'العملاء', (PERIOD.to ? ('رصيد حتى ' + PERIOD.to) : 'الرصيد الحالي') + ' وكشف الحساب');
    reapply();
  }
  function showCustomers() { renderCustomers(); }
  /* خريطة المفتاح → الشاشة: مصدر واحد يضمن إن كل زرار يفتح شاشته هو. */
  var __VIEW_IDS = { home: 'view-home-x', match: 'view-match-x', stock: 'view-stock-x', inventory: 'view-stock-x', recon: 'view-recon-x', sheet: 'view-sheet-x', returns: 'view-returns-x', visits: 'view-visits-x', login: 'view-login-x', customers: 'view-customers-x', late: 'view-late-x', debts: 'view-debts-x', suppliers: 'view-suppliers', prices: 'view-prices-x', schema: 'view-schema-x', reps: 'view-reps-x', aging: 'view-aging-x', diag: 'view-diag-x', upload: 'view-upload-x', backup: 'view-backup-x', vault: 'view-vault-x', users: 'view-users-x', messages: 'view-messages-x', reports: 'view-reports-x', sales: 'view-sales-x', purch: 'view-purch-x', pay: 'view-pay-x', best: 'view-best-x', followup: 'view-followup-x', check: 'view-check-x', audit: 'view-audit-x', selfcheck: 'view-selfcheck-x', anomaly: 'view-anom-x' };
  /* تفعيل شاشة بمفتاحها مهما كانت الحالة اللي قبلها. */
  function forceView(viewId, label, sub2) {
    try {
      var el = document.getElementById(viewId);
      if (!el) return;
      Array.prototype.forEach.call(document.querySelectorAll('.view'), function (x) { if (x !== el) x.classList.remove('active'); });
      el.classList.add('active');
      el.style.display = 'block';
      if (!String(el.innerHTML || '').trim()) el.innerHTML = '<div class="empty">لا توجد بيانات متاحة لهذه الشاشة في النسخة الحالية.</div>';
      try { root.__hsxActiveView = viewId; } catch (e) {}
      var t = $('pageTitle') || document.querySelector('.topbar h1');
      var sub = $('pageSub') || document.querySelector('.topbar p');
      if (t && label) t.textContent = label;
      if (sub && sub2) sub.textContent = sub2;
      window.scrollTo(0, 0);
    } catch (e) {}
  }
  var __VIEW_LABELS = { home: 'المدير الذكي', match: 'مطابقة الملفات', stock: 'المخزون', inventory: 'المخزون', recon: 'المطابقة', sheet: 'ورقة المطابقة', customers: 'العملاء', late: 'العملاء المتأخرين', debts: 'أكبر المديونيات', suppliers: 'الموردون', prices: 'قائمة الأسعار', schema: 'تشخيص النسخة', reps: 'تحليل المناديب', aging: 'أعمار الديون', diag: 'التشخيص', upload: 'رفع نسخة', backup: 'النسخ الاحتياطي', vault: 'الخزنة', users: 'المستخدمون', messages: 'الرسائل', reports: 'التقارير', sales: 'المبيعات', purch: 'المشتريات', pay: 'الدفعات', best: 'الأكثر مبيعًا', followup: 'متابعة التحصيل', check: 'فحص النسخة', audit: 'تدقيق الاكتمال', returns: 'المرتجعات', visits: 'سجل الدخول', login: 'سجل الدخول', selfcheck: 'فحص الشاشات', anomaly: 'فحص البيانات' };
  function focusGo(key) {
    if (key === 'saved-copy' || !__VIEW_IDS[key]) return focusGoNow(key);
    var viewId = __VIEW_IDS[key], title = __VIEW_LABELS[key] || 'الشاشة';
    var token = navBump(), view = ensureView(viewId);
    view.innerHTML = '<div role="status" aria-live="polite" style="margin:12px 0;padding:24px 14px;text-align:center;border-radius:12px;background:var(--hsx-card,#111a2b);color:inherit;font-weight:700">بيحمّل…</div>';
    forceView(viewId, title, 'بيحمّل…');
    try { root.__hsxUserNav = Date.now(); } catch (e) {}
    var run = function () {
      if (token !== __navGen) return;
      try {
        var result = focusGoNow(key);
        if (result && typeof result.then === 'function') result.catch(function (e) { showRouteUnavailable(viewId, title, e); });
      } catch (e) { showRouteUnavailable(viewId, title, e); }
    };
    if (root.requestAnimationFrame) root.requestAnimationFrame(function () { root.requestAnimationFrame(run); });
    else setTimeout(run, 32);
    return true;
  }
  function showRouteUnavailable(viewId, title, error) {
    try { console.error('screen', title, error); } catch (e) {}
    var view = document.getElementById(viewId);
    if (!view) return;
    view.innerHTML = '<div class="note note-warn" role="status" aria-live="polite">غير متاح. تعذر تحميل الشاشة الآن.</div>';
    forceView(viewId, title, 'غير متاح');
  }
  function focusGoNow(key) {
    recordRoute(key);
    /* «المدير الذكي» (الرئيسية) كان بيقع على شاشة العملاء لأن مفيش فرع ليه هنا. */
    if (key === 'home') {
      current = 'home';
      var vh = ensureView('view-home-x');
      activate('view-home-x', 'المدير الذكي', 'اسأل وحلل واطلب أي تقرير أو كشف حساب');
      try { root.HSAI_ASSIST && root.HSAI_ASSIST.mountHome && root.HSAI_ASSIST.mountHome(vh); } catch (e) {}
      reapply();
      return;
    }
    if (key === 'followup') { current = 'followup'; var vf = ensureView('view-followup-x'); activate('view-followup-x', 'متابعة التحصيل', 'متأخرين · وقفوا الشراء · ما اشتغلوش خالص · أعلى المديونيات · تحليل المناديب'); try { root.HSX_FOLLOWUP && root.HSX_FOLLOWUP.render(); } catch (e) { console.error('followup', e); } reapply(); return; }
    if (key === 'saved-copy') { openSavedCopy(); return; }
    if (key === 'suppliers') return showSuppliers();
    if (key === 'prices') return showPrices();
    if (key === 'match') return renderMatch();
    if (key === 'stock' || key === 'inventory') return renderStockFile();
    if (key === 'reps') return renderReps();
    if (key === 'late') return renderLate();
    if (key === 'debts') return renderDebts();
    if (key === 'reports') return showReports();
    if (key === 'aging') return showAging();
    if (key === 'vault') return showVault();
    if (key === 'users') return showUsers();
    if (key === 'visits') return showVisits();
    if (key === 'messages') return showMessages();
    if (key === 'backup') { showBackup(); return forceView('view-backup-x', 'النسخ الاحتياطي'); }
    if (key === 'upload') return showUpload();
    if (key === 'sales') { renderLedger('sales'); return forceView('view-sales-x', 'المبيعات'); }
    if (key === 'purch') { renderLedger('purch'); return forceView('view-purch-x', 'المشتريات'); }
    if (key === 'pay') { renderLedger('pay'); return forceView('view-pay-x', 'الدفعات'); }
    if (key === 'best') { renderBest(); return forceView('view-best-x', 'الأكثر مبيعًا'); }
    if (key === 'returns') { showReturns(); return forceView('view-returns-x', 'المرتجعات'); }
    if (key === 'audit') return showAudit();
    /* الشاشات دي بترسم في view بتاعتها بس مش بتفعّلها، فكانت بتفضل على شاشة
       سابقة. بنفعّلها صريحًا بعد الرسم — مفتاح مباشر، مفيش اعتماد على الترتيب. */
    if (key === 'diag') { showDiag(); return forceView('view-diag-x', 'التشخيص'); }
    if (key === 'schema') { showSchema(); return forceView('view-schema-x', 'تشخيص النسخة'); }
    if (key === 'recon') return renderRecon();
    if (key === 'sheet') return renderSheet();
    if (key === 'profit') return renderStockFile();
    if (key === 'check') { showCheck(); return forceView('view-check-x', 'فحص النسخة'); }
    if (key === 'anomaly') return showAnomaly();
    if (key === 'selfcheck') { current = 'selfcheck'; runSelfCheck(); return forceView('view-selfcheck-x', 'فحص الشاشات'); }
    return showCustomers();
  }
  function applyFocusWatch() {
    /* app.js بيعيد بناء التنقل مع كل تحديث، فالمراقبة على العنصر نفسه + فحص
       دوري بسيط يضمن إن الشريط يفضل الستة بس مهما حصل rebuild. */
    try {
      if (!root.__hsxFocusTimer) {
        root.__hsxFocusTimer = setInterval(function () {
          /* حساب واحد عند أول ما الداتا تبقى موجودة (بعد الاسترجاع من المتصفح مثلًا). */
          try { if (!root.__HSX_CACHE && root.HSX_COMPUTE) root.HSX_COMPUTE.run(); } catch (e) {}
          var side = document.getElementById('sideNav');
          if (side && !side.querySelector('[data-hsx-focus]')) applyFocus();
          var bot = document.getElementById('bottomNav');
          if (bot && !bot.querySelector('[data-hsx-focus]')) applyFocus();
          /* زر «المزيد» لازم يفضل ظاهر: هو المدخل الوحيد للشاشات اللي مش في الشريط. */
          var bm = document.getElementById('btnMore');
          if (bm && bm.style.display === 'none') bm.style.display = '';
          try { ensureSavedCopyButton(); } catch (eSaved) {}
          watchMoreGrid();
          /* علامة الشاشة المفتوحة على أزرارنا (app.js بيحط active على أزراره القديمة) */
          try { syncFocusActive(); } catch (e) {}
          /* شاشاتنا بنعملها بالكود وملهاش data-view، فـ app.js لما يعيد الرسم بيشيل
             عنها active فبتختفي. بنرجّعها طول ما مفيش شاشة تانية مفتوحة. */
          try {
            var av = root.__hsxActiveView ? document.getElementById(root.__hsxActiveView) : null;
            if (av && !av.classList.contains('active')) {
              var other = Array.prototype.some.call(document.querySelectorAll('.view.active'), function (x) { return x !== av; });
              if (!other) { av.classList.add('active'); av.style.display = 'block'; }
            }
          } catch (e) {}
          /* لو التطبيق فتح على شاشة مش من الستة (زي الرفع) وبقى فيه بيانات → العملاء */
          try {
            var dd = D();
            try { if (dd && dd.meta && !normDate(dd.meta.day || '')) ensureDay(); } catch (e) {}
            /* الشريط يفتح «العملاء» تلقائيًا مرة واحدة بس — لما التطبيق يكون لسه على
               شاشة الرفع/الدخول. قبل كده كان بيخطف أي شاشة مش من الستة (المناديب،
               المتأخرين، المديونيات، الأعمار، التقارير، فحص النسخة…) بعد 600ms. */
            /* التحويل التلقائي لشاشة العملاء مايلغيش دوسة المستخدم: لو داس أي شاشة
               في آخر 6 ثواني (زي اللي بيحصل بعد الرفع) بنسيبه في مكانه. */
            var __since = Date.now() - (root.__hsxLastNav || 0);
            if (!root.__hsxDefaultDone && dd && (dd.customers || []).length && !current && __since > 6000) {
              root.__hsxDefaultDone = 1; showCustomers();
            }
          } catch (e) {}
        }, 600);
      }
    } catch (e) {}
    try {
      ['sideNav', 'bottomNav', 'moreGrid'].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el || el.__hsxFocusWatch) return;
        el.__hsxFocusWatch = true;
        var mo = new MutationObserver(function () { applyFocus(); });
        mo.observe(el, { childList: true });
      });
    } catch (e) {}
  }
  /* app.js بيعيد بناء «المزيد» في كل فتح (3 أزرار بس) فبنرجع نضيف مداخلنا بعدها. */
  function watchMoreGrid() {
    try {
      var g = document.getElementById('moreGrid');
      if (!g || g.__hsxExtraWatch) return;
      g.__hsxExtraWatch = true;
      var mo = new MutationObserver(function () { rebuildMoreGrid(g); });
      mo.observe(g, { childList: true });
      rebuildMoreGrid(g);
    } catch (e) {}
  }
  /* «المزيد» من مكان واحد بس: بنبني القائمة كلها من EXTRA_VIEWS كل مرة.
     قبل كده نسختين من القائمة كانت بتتبني فوق بعض: أزرار مكررة وأزرار
     بتفتح شاشة تانية (هاندلر قديم ماسك شاشة غلط). */
  /* «إعدادات متقدمة»: شيت مستقل فوق كل حاجة — مش بنلمس شبكة «المزيد» عشان
     مراقب الشبكة بيرجّعها كل ثانية، وكان بيمسح القائمة قبل ما تظهر. */
  function showAdvanced() {
    var old = document.getElementById('hsxAdvSheet');
    if (old) { try { old.remove(); } catch (e) {} }
    var wrap = document.createElement('div');
    wrap.id = 'hsxAdvSheet';
    wrap.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;background:rgba(6,10,18,.72);display:flex;align-items:flex-end;justify-content:center;padding:12px;direction:rtl');
    var panel = document.createElement('div');
    panel.setAttribute('style', 'width:100%;max-width:520px;max-height:80vh;overflow:auto;background:var(--hsx-card,#111a2b);border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:14px;pointer-events:auto');
    var h = document.createElement('div');
    h.setAttribute('style', 'display:flex;align-items:center;justify-content:space-between;margin-bottom:10px');
    var t = document.createElement('strong');
    t.textContent = 'إعدادات متقدمة';
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'chip'; x.textContent = 'إغلاق';
    x.onclick = function () { try { wrap.remove(); } catch (e) {} };
    h.appendChild(t); h.appendChild(x);
    panel.appendChild(h);
    var grid = document.createElement('div');
    grid.setAttribute('style', 'display:grid;grid-template-columns:1fr 1fr;gap:8px');
    ADV_VIEWS.forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mnav-btn';
      b.textContent = v.label;
      b.dataset.hsxAdvGo = v.key;
      b.onclick = function () {
        navBump();
        try { wrap.remove(); } catch (e) {}
        try { root.__hsxUserNav = Date.now(); } catch (e) {}
        try { focusGo(v.key); } catch (e) { console.error('nav', v.key, e); }
      };
      grid.appendChild(b);
    });
    panel.appendChild(grid);
    wrap.appendChild(panel);
    wrap.addEventListener('click', function (ev) { if (ev.target === wrap) { try { wrap.remove(); } catch (e) {} } });
    document.body.appendChild(wrap);
  }

  /* v214: كل نقرة تنقّل بترفع رقم جيل. أي تأكيد مؤجل من نقرة قديمة بيتلغي،
     فمافيش شاشة بتتسرق بعد ما المستخدم اختار شاشة تانية. */
  var __navGen = 0;
  function navBump() { __navGen++; return __navGen; }
  function rebuildMoreGrid(g) {
    try {
      if (!g) return 0;
      var now = Date.now();
      if (g.__hsxRebuilding && now - g.__hsxRebuilding < 120) return 0;
      /* لو القائمة اللي في الصفحة هي قائمتنا بالظبط، مفيش داعي نعيد بناءها:
         إعادة البناء أثناء دوسة المستخدم بتلغي الدوسة (كان بيحصل مع app.js). */
      var ours = g.querySelectorAll('[data-hsx-extra]');
      var savedMore = g.querySelector('[data-hsx-saved-copy]');
      var expectedChildren = EXTRA_VIEWS.length + (savedMore ? 1 : 0) + (hsxIsManager() ? 1 : 0);
      if (ours.length === EXTRA_VIEWS.length && savedMore && g.children.length === expectedChildren) return 0;
      g.__hsxRebuilding = now;
      /* بنمسح كل حاجة الأول: أي أزرار قديمة (من builders تانية) كانت بتفضل
         بأزرارها المكررة وهاندلر شاشة غلط. */
      try { g.innerHTML = ''; } catch (e) {}
      var seen = {}, added = 0;
      EXTRA_VIEWS.forEach(function (v) {
        var label = String(v.label).trim();
        if (!label || seen[label]) return;
        if (!hsxCanSee(v.key)) return;
        seen[label] = 1;
        var b2 = document.createElement('button');
        b2.type = 'button';
        b2.className = 'mnav-btn';
        b2.dataset.hsxExtra = '1';
        b2.dataset.hsxGo = v.key;
        b2.textContent = label;
        b2.onclick = function () {
          var key = b2.dataset.hsxGo;
          var __tok = navBump();
          try { root.__hsxUserNav = Date.now(); } catch (e) {}
          try {
            var sh = document.getElementById('moreSheet'), bd = document.getElementById('moreBackdrop');
            if (sh) sh.hidden = true;
            if (bd) bd.hidden = true;
            focusGo(key);
          } catch (e) { console.error('nav', key, e); }
          /* فحص الشاشات يرسم مراحله بنفسه؛ نحتفظ بتأكيداته غير المتزامنة فقط. */
          (key === 'selfcheck' ? [900, 3000, 6000, 9000, 12000] : []).forEach(function (t) {
            setTimeout(function () {
              if (__tok !== __navGen) return;
              try {
                var vid = __VIEW_IDS[key];
                if (!vid) return;
                var el = document.getElementById(vid);
                if (el && !el.classList.contains('active')) forceView(vid, b2.textContent);
              } catch (e) {}
            }, t);
          });
        };
        g.appendChild(b2);
        added++;
      });
      var savedRow = document.createElement('button');
      savedRow.type = 'button'; savedRow.className = 'mnav-btn'; savedRow.id = 'hsxSavedCopyMore';
      savedRow.dataset.hsxSavedCopy = '1'; savedRow.setAttribute('aria-label', 'افتح النسخة المحفوظة');
      savedRow.textContent = __hsxSavedMode ? 'أنت في النسخة المحفوظة' : 'النسخة المحفوظة';
      savedRow.setAttribute('aria-pressed', __hsxSavedMode ? 'true' : 'false');
      savedRow.onclick = function () {
        var sh = document.getElementById('moreSheet'), bd = document.getElementById('moreBackdrop');
        if (sh) sh.hidden = true; if (bd) bd.hidden = true;
        navBump(); try { root.__hsxUserNav = Date.now(); } catch (e) {}
        try { focusGo('saved-copy'); } catch (e) {}
      };
      g.appendChild(savedRow);
      /* v215: «إعدادات متقدمة» للمالك والمدير — جواها رفع النسخة والمستخدمين والدخول.
         المندوب العادي لسه مابيشوفهاش (مش مخفية بـCSS — مش بتتبني أصلًا). */
      if (!hsxIsManager()) return added;
      var advBtn = document.createElement('button');
      advBtn.type = 'button';
      advBtn.className = 'mnav-btn';
      advBtn.id = 'hsxMoreAdv';
      advBtn.textContent = 'إعدادات متقدمة';
      advBtn.onpointerdown = function (ev) { try { ev.stopPropagation(); } catch (e) {} };
      advBtn.onclick = function (ev) {
        try { ev.preventDefault(); ev.stopImmediatePropagation(); } catch (e) {}
        var before = (document.querySelector('.view.active') || {}).id || null;
        showAdvanced();
        /* الشيت لوحده — النقرة ما تنقّلش ولا تغيّر الشاشة اللي وراه. */
        if (before) {
          [0, 120, 400].forEach(function (t) {
            setTimeout(function () {
              try {
                var a = document.querySelector('.view.active');
                if (a && a.id !== before) {
                  var lbl = (document.querySelector('.view.active .hsx-bar-t') || {}).textContent || '';
                  forceView(before, lbl);
                }
              } catch (e) {}
            }, t);
          });
        }
      };
      g.appendChild(advBtn);
      return added;
    } catch (e) { return 0; }
  }
  function applyFocus() {
    if (!FOCUS_VIEWS || !FOCUS_VIEWS.length) return;   /* لسه ما اتعرفتش */
    var allowed = {};
    FOCUS_VIEWS.forEach(function (v) { allowed[v.key] = 1; });
    /* أخفي كل أزرار التنقل الأصلية اللي مش من التلاتة */
    Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (b) {
      if (!allowed[b.dataset.go]) b.style.display = 'none';
    });
    var bm = $('btnMore');
    if (bm) bm.style.display = 'none';
    /* الشريط الجانبي: التلاتة بس */
    var side = $('sideNav');
    if (side && !side.querySelector('[data-hsx-focus]')) {
      side.innerHTML = '';
      FOCUS_VIEWS.forEach(function (v) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'snav-btn'; b.dataset.hsxFocus = '1'; b.dataset.focusKey = v.key;
        b.textContent = v.label;
        b.onclick = function () { focusGo(v.key); };
        side.appendChild(b);
      });
      /* رفع النسخة في التنقل نفسه — للمالك بس. */
      if (hsxIsManager()) {
        var ubn = document.createElement('button');
        ubn.type = 'button'; ubn.className = 'snav-btn'; ubn.dataset.hsxFocus = '1'; ubn.dataset.focusKey = 'upload';
        ubn.textContent = 'رفع النسخة';
        ubn.onclick = function () { try { showUpload(); } catch (e) {} };
        side.appendChild(ubn);
      }
      /* على الشاشات الكبيرة الشريط الجانبي هو المدخل — لازم «المزيد» يبقى فيه كمان. */
      var smore = document.createElement('button');
      smore.type = 'button';
      smore.className = 'snav-btn';
      smore.id = 'hsxSideMore';
      smore.textContent = 'المزيد من الشاشات';
      smore.onclick = function () {
        try { navBump(); } catch (e) {}
        try {
          var sh = document.getElementById('moreSheet'), bd = document.getElementById('moreBackdrop');
          if (sh) sh.hidden = false;
          if (bd) bd.hidden = false;
          watchMoreGrid();
        } catch (e) {}
      };
      side.appendChild(smore);
    }
    /* شريط الموبايل السفلي: التلاتة بس */
    var bot = $('bottomNav');
    if (bot && !bot.querySelector('[data-hsx-focus]')) {
      bot.innerHTML = '';
      FOCUS_VIEWS.slice(0, 4).forEach(function (v) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'bnav-btn'; b.dataset.hsxFocus = '1'; b.dataset.focusKey = v.key;
        b.innerHTML = '<span>' + v.label + '</span>';
        b.onclick = function () { focusGo(v.key); };
        bot.appendChild(b);
      });
      /* app.js كان بيحط زر «المزيد» هنا، وإحنا كنا بنمسحه مع إعادة بناء الشريط —
         فكانت شاشات كتير من غير مدخل. بنحطه تاني ونوصّله بشيت الشاشات. */
      var moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'bnav-btn';
      moreBtn.id = 'hsxMoreBtn';
      moreBtn.innerHTML = '<span>المزيد</span>';
      moreBtn.onclick = function () {
        try { navBump(); } catch (e) {}
        try {
          var sh = document.getElementById('moreSheet'), bd = document.getElementById('moreBackdrop');
          if (sh) sh.hidden = false;
          if (bd) bd.hidden = false;
          watchMoreGrid();
        } catch (e) {}
      };
      bot.appendChild(moreBtn);
    }
    try { syncFocusActive(); } catch (e) {}
    /* قائمة «المزيد»: مصدر واحد — إحنا اللي بنبنيها بالكامل. */
    var g = $('moreGrid');
    if (g) rebuildMoreGrid(g);
  }

  var EXTRA_VIEWS = [
    { key: 'prices', label: 'الأسعار' },
    { key: 'reports', label: 'التقارير' },
    { key: 'late', label: 'المتأخرين' },
    { key: 'sales', label: 'المبيعات' },
    { key: 'purch', label: 'المشتريات' },
    { key: 'pay', label: 'الدفعات' },
    { key: 'best', label: 'الأكثر مبيعًا' },
    { key: 'debts', label: 'أكبر المديونيات' },
    { key: 'reps', label: 'المناديب' },
    { key: 'anomaly', label: 'فحص البيانات' }
  ];
  /* شاشات إدارية: مكانها «إعدادات متقدمة» جوه «المزيد»، مش القائمة الرئيسية. */
  var ADV_VIEWS = [
    { key: 'recon', label: 'المطابقة' },
    { key: 'match', label: 'مطابقة الملفات' },
    { key: 'inventory', label: 'المخزون والأصناف' },
    { key: 'aging', label: 'أعمار الديون' },
    { key: 'check', label: 'فحص النسخة' },
    { key: 'selfcheck', label: 'فحص الشاشات' },
    { key: 'diag', label: 'التشخيص' },
    { key: 'schema', label: 'تشخيص النسخة' },
    { key: 'vault', label: 'الخزنة' },
    { key: 'users', label: 'المستخدمين' },
    { key: 'visits', label: 'الدخول' },

    { key: 'upload', label: 'رفع نسخة' },
    { key: 'backup', label: 'النسخ الاحتياطي' }
  ];

  /* ===================== تحليل المناديب · المتأخرين · أكبر المديونيات ===================== */
  function partyLastPay() {
    var d = D() || {}, last = {};
    (d.invoices || []).forEach(function (v) {
      if (!v || !v.customer_code) return;
      var paid = num(v.creditor);
      if (paid === null || paid <= 0) return;
      var k = normCode(v.customer_code), dt = normDate(v.date);
      if (!dt) return;
      if (!last[k] || dt > last[k]) last[k] = dt;
    });
    (d.payments || []).forEach(function (p) {
      if (!p || !p.customer_code) return;
      var amt = num(p.amount);
      if (amt === null || amt <= 0) return;
      var k = normCode(p.customer_code), dt = normDate(p.date);
      if (!dt) return;
      if (!last[k] || dt > last[k]) last[k] = dt;
    });
    return last;
  }
  /* يوم البيانات: الملف نفسه مش بيحمل حقل يوم مقروء، فبناخده من اسم النسخة
     (مثال 2026-12-09--07_17.bak) بدل ما نحسب التأخير على تاريخ النهارده. */
  function ensureDay() {
    try {
      var d = D(); if (!d || !d.meta) return '';
      if (normDate(d.meta.day || '')) return normDate(d.meta.day);
      var src = String(d.meta.source || d.meta.filename || '');
      var mm = src.match(/(\d{4})-(\d{2})-(\d{2})/);
      if (mm) { d.meta.day = mm[1] + '-' + mm[2] + '-' + mm[3]; return d.meta.day; }
    } catch (e) {}
    return '';
  }
  function refDay() { var d = D() || {}; return normDate((d.meta && (d.meta.day || d.meta.period_to)) || '') || ensureDay() || new Date().toISOString().slice(0, 10); }
  function daysSince(a, b) { var d1 = new Date(a + 'T00:00:00'), d2 = new Date(b + 'T00:00:00'); if (isNaN(d1) || isNaN(d2)) return null; return Math.round((d2 - d1) / 86400000); }
  function toolbar(title, sub) {
    return '<div class="hsx-bar"><div><div class="hsx-bar-t">' + esc(title) + '</div><div class="hsx-bar-s">' + esc(sub || '') + '</div></div>' +
      '<div class="hsx-bar-b"><button type="button" class="chip" data-hsx-print="1">طباعة</button>' +
      '<button type="button" class="chip" data-hsx-share="1">' + ico('message-circle') + 'واتساب</button></div></div>';
  }
  function wireToolbar(host, title, text) {
    var pb = host.querySelector('[data-hsx-print]');
    if (pb) pb.onclick = function () {
      var body = host.cloneNode(true);
      var btns = body.querySelector('[data-hsx-print]'); if (btns && btns.parentNode) btns.parentNode.style.display = 'none';
      /* نطبع المحتوى بس: نشيل التابات والفلاتر وأزرار الشاشة وحقول الفترة،
         وبعدها لو فيه جدول نطبعه لوحده — مكانها الشاشة مش الورق. */
      ['.hsx-bar', '.chips', '.hint', '.hsx-period', '.period-bar', 'button', 'input', 'select'].forEach(function (sel) {
        Array.prototype.forEach.call(body.querySelectorAll(sel), function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
      });
      var tbl = body.querySelector('table');
      var inner = tbl ? tbl.outerHTML : body.innerHTML;
      printVia('<div dir="rtl"><h2>' + esc(title) + '</h2>' + inner + '</div>').then(function (used) { if (used) toast('معاينة الطباعة جاهزة — اضغط «طباعة» داخل النافذة'); });
    };
    var sb = host.querySelector('[data-hsx-share]');
    if (sb) sb.onclick = function () {
      var msg = String(text || '') + '\n— ' + String(title || '') + ' · منصة الحاج سلامة';
      shareToWhatsApp(msg);
    };
  }
  function repNotesSection() {
    /* v244: الباك مالوش أسماء مناديب — نقول للمالك الحقيقة: المصدر ناقص، مش إن 100%
       من مبيعاته «غير محدد». ولما ملف المبيعات مرفوع، بنعرض نفس أرقام شاشة المناديب. */
    var __isFile = !!(REP_NOTES && REP_NOTES.source === 'file');
    var __title = __isFile ? 'توزيع المبيعات على المناديب (اسم البائع في ملف المبيعات)' : 'توزيع المبيعات على المناديب (كود المندوب على الفاتورة)';
    if (!REP_NOTES || !REP_NOTES.rows.length) {
      if (REP_NOTES && REP_NOTES.source === 'bak') {
        return '<div class="card"><div class="sec-head"><h2>' + __title + '</h2></div>' +
          '<div class="hint" style="white-space:normal">النسخة (الباك) مفيهاش أسماء مناديب على الفواتير، فمفيش تحليل مناديب يتعرض من الباك. ' +
          '<b>ارفع ملف المبيعات</b> من شاشة «رفع النسخة» — عمود «اسم البائع» هو اللي بيبني تحليل المناديب، ونفس الأرقام هتظهر هنا وفي شاشة المناديب.</div></div>';
      }
      return '<div class="card"><div class="sec-head"><h2>' + __title + '</h2></div>' +
        '<div class="empty">مفيش فاتورة عليها اسم مندوب (' + (REP_NOTES ? REP_NOTES.total : 0) + ' فاتورة في الفترة).</div></div>';
    }
    var body = REP_NOTES.rows.map(function (o) {
      var notes = Object.keys(o.notes).slice(0, 3).map(function (n) { return '«' + n + '»'; }).join(' · ');
      return '<div class="item"><div class="item-main"><div class="item-title">' + esc(o.name) + '</div>' +
        '<div class="item-sub" style="white-space:normal">' + o.invoices + ' فاتورة' + (notes ? ' · ' + esc(notes) : '') + '</div></div>' +
        '<div class="item-val">' + money(o.sales) + '</div></div>';
    }).join('');
    var sum = REP_NOTES.rows.reduce(function (a, o) { return a + o.sales; }, 0);
    var __sub = __isFile
      ? ('من ملف المبيعات — عمود «اسم البائع» · ' + REP_NOTES.rows.length + ' مندوب · ' + REP_NOTES.matched + ' فاتورة · مبيعات ' + money(sum) + (REP_NOTES.unmatched ? (' · ' + REP_NOTES.unmatched + ' صف بدون اسم مندوب') : ''))
      : ('كود المندوب على الفاتورة · ' + REP_NOTES.matched + ' فاتورة اتطابقت · ' + REP_NOTES.unmatched + ' «غير محدد» · المجموع المطابق ' + money(sum));
    return '<div class="card"><div class="sec-head"><h2>' + __title + '</h2></div>' +
      '<div class="hint" style="margin-bottom:8px">' + __sub + '</div>' +
      '<div class="hsx-list">' + body + '</div>' +
      ((!__isFile && REP_NOTES.unmatched) ? '<div class="hint" style="margin-top:8px">فيه ' + REP_NOTES.unmatched + ' فاتورة كود مندوبها مش في جدول الموظفين أو فاضي — محتاجة مراجعة.</div>' : '') +
      '</div>';
  }
  /* مجموع المرتجعات في الفترة — رقم واحد يستخدمه سطر المبيعات وكارت الصافي. */
  function repRetSum() {
    var ret = 0;
    try { (invoices() || []).forEach(function (v) { if (String(v.kind || '') === 'saleback') ret += returnValue(v); }); } catch (e) { ret = 0; }
    return Math.round(ret * 100) / 100;
  }

  /* ===================== المخزون من ملف الجرد =====================
     المستخدم بيرفع تقرير «المخزون» من حساباتي (اسم الصنف · وارد · صادر · الباقي · التصنيف).
     الأرقام من الملف نفسه — والمنصة بتطابق الباقي مع (وارد − صادر) وتوري أي فرق. */
  function stockQty(v) {
    if (v == null || !isFinite(v)) return NA;
    var n = Math.round(v * 1000) / 1000;
    return n.toLocaleString('en-US', { maximumFractionDigits: 3 });
  }
  var stockQ = '', stockCat = 'all', stockFilter = 'all', stockMin = 5, stockStaleDays = 90;
  /* آخر حركة لكل صنف (بيع أو شراء) — من سطور الباك، ولو مفيش من سطور ملف المبيعات. */
  function stockLastMove() {
    var map = {};
    try {
      var a = priceAudit();
      ['sale', 'buy'].forEach(function (g) {
        Object.keys(a[g].clean || {}).forEach(function (k) {
          (a[g].clean[k] || []).forEach(function (x) { if (x.date && (!map[k] || x.date > map[k])) map[k] = x.date; });
        });
      });
    } catch (e) { }
    try {
      srcFileLines('sales').forEach(function (r) {
        var k = r.code && String(r.code);
        if (!k || !r.date) return;
        if (!map[k] || r.date > map[k]) map[k] = r.date;
      });
    } catch (e) { }
    return map;
  }
  function stockRowsAllRaw() {
    /* الجرد المرفوع هو مرجع الكمية. لا نبدله بأرصدة مشتقة من حركة بوحدات غير موثقة. */
    var rows = [];
    var fRows0 = (function () {
      try { var g = root.HSX && root.HSX._srcGet && root.HSX._srcGet(); if (g && g.rows && g.rows.stock && g.rows.stock.length) return g.rows.stock; } catch (e) {}
      return srcFileRows('stock');
    })();
    /* نسخة من صفوف الملف — الدمج بيعدّل المصفوفة، وممنوع يعدّل صفوف المصدر المحفوظة. */
    if (fRows0 && fRows0.length) {
      /* v266: نفس كود الصنف في أكتر من مخزن بيتجمع في صف واحد (رصيد وقيمة)،
         وأي صف بلا كود بيفضل صف مستقل — من غير دمج ومن غير إسقاط. */
      var __byCode = Object.create(null), __merged = [];
      fRows0.forEach(function (r) {
        if (!r) return;
        var k = normCode(r.code);
        if (!k) { __merged.push(Object.assign({}, r)); return; }
        var e = __byCode[k];
        if (!e) { __byCode[k] = Object.assign({}, r); __merged.push(__byCode[k]); return; }
        var addN = function (a, b) {
          var x = (a == null || a === '') ? null : num2(a), y = (b == null || b === '') ? null : num2(b);
          if (x == null && y == null) return null;
          return Math.round(((x || 0) + (y || 0)) * 1000) / 1000;
        };
        e.bal = addN(e.bal, r.bal); e.inQty = addN(e.inQty, r.inQty); e.outQty = addN(e.outQty, r.outQty);
        var ev = addN(e.value, r.value); e.value = ev == null ? null : Math.round(ev * 100) / 100;
        e.stores = (e.stores || 1) + 1;
      });
      rows = __merged;
    }
    var bd = (function () { try { return D() || {}; } catch (e) { return {}; } })();
    /* التناغم: الباك بيقول مين موجود، والملف بيقول الكميات. أي صنف في الباك مش في الملف
       بيظهر برصيد «مش في الملف» بدل ما يختفي من الشاشة. */
    if (rows.length) {
      var seenCode = {};
      rows.forEach(function (r) { var k = normCode(r && (r.code != null ? r.code : r.item)); if (k) seenCode[k] = 1; });
      var missing = 0;
      (bd.items || []).forEach(function (it) {
        var k = normCode(it && it.code);
        if (!k || seenCode[k]) return;
        seenCode[k] = 1; missing++;
        rows.push({ code: it.code == null ? '' : String(it.code), item: it.name || '', name: it.name || '', unit: it.unit || '—', category: it.category || 'بدون تصنيف', inQty: null, outQty: null, bal: null, value: 0, notInFile: true });
      });
      try { bd.meta = Object.assign({}, bd.meta, { stock_not_in_file: missing }); } catch (e0) {}
    }
    if (!rows.length) return [];
    var card = {};
    try { card = priceAudit().card || {}; } catch (e) { card = {}; }
    return rows.map(function (r) {
      var c = r.code ? card[String(r.code)] : null;
      var bal = (r.bal != null) ? r.bal : ((r.inQty != null && r.outQty != null) ? (r.inQty - r.outQty) : null);
      var calc = (r.inQty != null && r.outQty != null) ? Math.round((r.inQty - r.outQty) * 1000) / 1000 : null;
      return {
        code: r.code || '', name: r.item || '', unit: r.unit || (c ? (c.unit1 || '') : '') || '—',
        cat: r.category || 'بدون تصنيف', inQ: r.inQty, outQ: r.outQty, bal: bal, calc: calc,
        diff: (bal != null && calc != null) ? Math.round((bal - calc) * 1000) / 1000 : null,
        value: r.value, notInFile: !!r.notInFile
      };
    });
  }
  /* ===== صافي الربح: مبيعات (رأس الفاتورة) − تكلفة (السطور × كتالوج الأصناف) − مصروفات ===== */
  function profitNumbers() {
    var d = D() || {};
    var src = (d.sourceInvoices && d.sourceInvoices.length) ? d.sourceInvoices : invoices();
    var items = d.items || [];
    var byName = {}, byCode = {};
    items.forEach(function (it) {
      byName[String(it.name || '').trim()] = it;
      if (it.code != null) byCode[String(it.code).trim()] = it;
    });
    var sales = 0, salesCount = 0;
    var salesFile = (typeof srcFileRows === 'function') ? (srcFileRows('sales') || []) : [];
    if (salesFile.length) {
      sales = salesFile.reduce(function (a,r) { return a + (Number(r && r.total) || 0); },0);
      salesCount = salesFile.length;
    }
    var cost = 0, costLines = 0, noCostLines = 0, noCostValue = 0;
    var unitDiff = 0, unitDiffValue = 0;
    (src || []).forEach(function (doc) {
      if (!doc || String(doc.kind || '') !== 'sale') return;
      if (isOpeningRow(doc) || isCashRow(doc) || isReturnDoc(doc)) return;
      if (!salesFile.length) { var netSale = num(doc.debtor); sales += (netSale != null ? netSale : ((num(doc.total) || 0) - (num(doc.discount) || 0))); salesCount++; }
      (doc.lines || []).forEach(function (l) {
        var qty = num(l.qty) || 0, tot = num(l.total) || 0;
        var it = byCode[String(l.item_code == null ? '' : l.item_code).trim()] || byName[String(l.item_name || '').trim()];
        if (!it || !(num(it.cost) > 0)) { noCostLines++; noCostValue += tot; return; }
        cost += qty * num(it.cost);
        costLines++;
        if (l.unit && it.unit && String(l.unit).trim() !== String(it.unit).trim()) { unitDiff++; unitDiffValue += tot; }
      });
    });
    var exp = 0, expCount = 0;
    (d.expenses || []).forEach(function (e) { var a = num(e.amount != null ? e.amount : e.total); if (a) { exp += a; expCount++; } });
    var r2 = function (x) { return Math.round((Number(x) || 0) * 100) / 100; };
    var incomplete = (noCostLines + unitDiff) > 0;
    return {
      sales: r2(sales), salesCount: salesCount, cost: incomplete ? null : r2(cost), costLines: costLines,
      noCostLines: noCostLines, noCostValue: r2(noCostValue),
      unitDiff: unitDiff, unitDiffValue: r2(unitDiffValue),
      expenses: r2(exp), expensesCount: expCount,
      gross: incomplete ? null : r2(sales - cost), net: incomplete ? null : r2(sales - cost - exp),
      incomplete: incomplete
    };
  }
  /* شاشة الأرقام: مبيعات · تكلفة البضاعة · المصروفات — كل رقم لوحده، مفيش حساب ربح. */
  function renderProfitScreen() {
    var v = ensureView('view-profit-x');
    var p = profitNumbers();
    var d = D() || {};
    var hasData = !!(d && (d.invoices || []).length);
    v.innerHTML = toolbar('الأرقام', 'المبيعات · تكلفة البضاعة · المصروفات') +
      (hasData ? '' : '<div class="empty">' + (hsxIsOwner() ? 'ارفع نسخة البيانات الأول.' : 'مفيش بيانات على الجهاز ده لسه.') + '</div>') +
      kpiRow([
        { label: 'المبيعات', value: money(p.sales), cls: 'kpi-v-big', sub: p.salesCount.toLocaleString('en-US') + ' فاتورة بيع (رأس الفاتورة)' },
        { label: 'تكلفة البضاعة', value: money(p.cost), sub: p.costLines.toLocaleString('en-US') + ' سطر × تكلفة الصنف' },
        { label: 'المصروفات', value: money(p.expenses), sub: p.expensesCount.toLocaleString('en-US') + ' سند' }
      ]) +
      '<div class="hint" style="white-space:normal;margin-top:6px">كل رقم هنا مستقل: مفيش حساب ربح بينهم.</div>';
    current = 'profit';
    activate('view-profit-x', 'الأرقام', 'المبيعات · تكلفة البضاعة · المصروفات');
    reapply();
  }
  var stockDetailsOpen = false;
  function renderStockFile() {
    var v = ensureView('view-stock-x');
    /* أرقام المخزون من ملف المخزون بس؛ أصناف النسخة اللي مش في الملف بتتعرض في قسم لوحدها. */
    var __allRows = stockRowsAll();
    var __extraRows = __allRows.filter(function (r) { return !!r.notInFile; });
    var all = __allRows.filter(function (r) { return !r.notInFile; });
    var detailBtn = '<div class="chips" style="margin:12px 0"><button type="button" class="chip' + (stockDetailsOpen ? ' active' : '') + '" id="stkDetails">' + (stockDetailsOpen ? 'إخفاء التفاصيل' : 'تفاصيل') + '</button></div>';
    function wire() {
      var bd = v.querySelector('#stkDetails');
      if (bd) bd.onclick = function () { stockDetailsOpen = !stockDetailsOpen; renderStockFile(); };
      Array.prototype.forEach.call(v.querySelectorAll('[data-stk-jump]'), function (b) {
        b.onclick = function () { stockFilter = b.getAttribute('data-stk-jump'); stockDetailsOpen = true; renderStockFile(); };
      });
      var bu = v.querySelector('#stkUpload');
      if (bu) bu.onclick = function () { try { focusGo('match'); } catch (e) { } };
      var qi = v.querySelector('#stkQ');
      if (qi) qi.oninput = deb(function () { stockQ = qi.value; renderStockFile(); var n2 = v.querySelector('#stkQ'); if (n2) { n2.focus(); n2.setSelectionRange(n2.value.length, n2.value.length); } }, 250);
      var stkSel = v.querySelector('#stkFilter');
      if (stkSel) stkSel.onchange = function () { stockFilter = stkSel.value; renderStockFile(); };
      Array.prototype.forEach.call(v.querySelectorAll('[data-stk-cat]'), function (b) {
        b.onclick = function () { stockCat = b.getAttribute('data-stk-cat'); renderStockFile(); };
      });
    }
    /* لو ملف المخزون مرفوع: القيمة = مجموع «اجمالي السعر» في الملف زي ما هو. */
    var __sf = (function () {
      try { var g = root.HSX && root.HSX._srcGet && root.HSX._srcGet(); if (g && g.rows && g.rows.stock && g.rows.stock.length) return g.rows.stock; } catch (e) {}
      return srcFileRows('stock');
    })();
    var __sfVal = null, __sfN = 0, __sfNegVal = 0, __sfNegN = 0, __sfPosN = 0;
    if (__sf && __sf.length) {
      __sfN = __sf.length;
      var __sfComplete = __sf.every(function (r) { return r && r.value != null && isFinite(Number(r.value)); });
      /* v266 (قرار المالك): القيمة = الموجب بس. السالب بيتجمع لوحده وبيتعرض
         في قسم منفصل وبره قيمة المخزون. */
      if (__sfComplete) {
        var __sfPos = 0;
        __sf.forEach(function (r) {
          var vv = Number(r.value), bb = (r.bal == null ? null : Number(r.bal));
          if (bb != null && bb < -0.0005) { __sfNegVal += vv; __sfNegN++; }
          else { __sfPos += vv; __sfPosN++; }
        });
        __sfVal = Math.round(__sfPos * 100) / 100;
        __sfNegVal = Math.round(__sfNegVal * 100) / 100;
      }
      if (!all.length) {
        v.innerHTML = toolbar('المخزون', 'قيمة المخزون حسب ملف جرد حساباتي فقط') +
          kpiRow([{ label: 'قيمة المخزون حسب الملف', value: __sfVal == null ? 'غير متاح' : money(__sfVal), cls: 'kpi-v-big', sub: __sfN.toLocaleString('en-US') + ' صنف · ' + (__sfVal == null ? 'قيمة عمود الملف غير مكتملة' : ('الموجب ' + __sfPosN + ' صنف · سالب ' + __sfNegN + ' صنف بقيمة ' + money(__sfNegVal) + ' خارج قيمة المخزون')) }]) +
          detailBtn;
        current = 'stock'; activate('view-stock-x', 'المخزون', 'قيمة المخزون من ملف المخزون'); reapply();
        wire(); return;
      }
    }
    if (!all.length) {
      v.innerHTML = toolbar('المخزون', 'قيمة المخزون من ملف جرد حساباتي فقط') +
        '<div class="hsx-card" style="padding:14px;margin:10px 0"><div class="plr-big"><span>قيمة المخزون حسب ملف الجرد</span><b>غير متاح</b></div>' +
        '<div class="hint" style="white-space:normal;margin:8px 0">ارفع ملف جرد حساباتي لعرض الكمية والقيمة. حركة الباك لا تُستخدم كبديل لقيمة المخزون.</div>' +
        '<button type="button" class="chip" id="stkUpload">ارفع ملف الجرد</button></div>' + detailBtn;
      current = 'stock'; activate('view-stock-x', 'المخزون', 'قيمة المخزون من ملف الجرد فقط'); reapply(); wire(); return;
    }
    var neg = all.filter(function (r) { return r.bal != null && r.bal < -0.0005; });
    var zero = all.filter(function (r) { return r.bal != null && Math.abs(r.bal) <= 0.0005; });
    var mism = all.filter(function (r) { return r.diff != null && Math.abs(r.diff) > 0.01; });
    var noBal = all.filter(function (r) { return r.bal == null; });
    var negVal = Math.round(all.reduce(function (a, r) { return a + ((r.bal != null && r.bal < -0.0005) ? (r.value || 0) : 0); }, 0) * 100) / 100;
    var cats = {};
    all.forEach(function (r) { cats[r.cat] = (cats[r.cat] || 0) + 1; });
    var catList = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; });
    var q = arNorm(stockQ);
    var lastMove = stockLastMove();
    var today = PERIOD.to || refDay();
    all.forEach(function (r) { r.last = (r.code && lastMove[String(r.code)]) || ''; r.stale = r.last ? (daysSince(r.last, today) >= stockStaleDays) : null; });
    var fNeg = neg.length, fZero = zero.length;
    /* الناقص = الباقي ≤ 0 · الراكد = صادر = 0 (من ملف المخزون). */
    var fShort = all.filter(function (r) { return r.bal != null && r.bal <= 0; }).length;
    var fStale = all.filter(function (r) { return (r.outQ != null) ? (Number(r.outQ) === 0) : (r.stale === true); }).length;
    var shown = all.filter(function (r) {
      if (stockCat !== 'all' && r.cat !== stockCat) return false;
      if (stockFilter === 'neg' && !(r.bal != null && r.bal < -0.0005)) return false;
      if (stockFilter === 'zero' && !(r.bal != null && Math.abs(r.bal) <= 0.0005)) return false;
      if (stockFilter === 'short' && !(r.bal != null && r.bal <= 0)) return false;
      if (stockFilter === 'stale' && !((r.outQ != null) ? (Number(r.outQ) === 0) : (r.stale === true))) return false;
      return !q || arNorm(r.name).indexOf(q) !== -1 || String(r.code).indexOf(String(stockQ).trim()) !== -1;
    });
    function rowHtml(r) {
      var balCls = (r.bal != null && r.bal < -0.0005) ? 'c-bad' : ((r.bal != null && Math.abs(r.bal) <= 0.0005) ? 'c-warn' : '');
      return '<tr><td>' + esc(r.name) + (r.code ? ' <span class="tag tag-mute">' + esc(r.code) + '</span>' : '') + '</td>' +
        '<td>' + esc((!r.unit || /^nan$/i.test(String(r.unit).trim())) ? 'غير مسجل' : r.unit) + '</td>' +
        '<td class="n">' + stockQty(r.inQ) + '</td>' +
        '<td class="n">' + stockQty(r.outQ) + '</td>' +
        '<td class="n ' + balCls + '"><b>' + stockQty(r.bal) + '</b></td>' +
        '<td>' + esc(r.cat) + '</td></tr>';
    }
    var head = '<thead><tr><th>الصنف</th><th>الوحدة</th><th>وارد</th><th>صادر</th><th>الباقي</th><th>التصنيف</th></tr></thead>';
    var negHtml = neg.length
      ? '<div class="sec-head"><h2>أصناف رصيدها سالب في ملف الجرد (' + neg.length + ') · قيمتها خارج قيمة المخزون</h2></div>' +
        '<div class="hsx-tbl-wrap"><table class="hsx-tbl">' + head + '<tbody>' +
        neg.slice().sort(function (a, b) { return a.bal - b.bal; }).map(rowHtml).join('') + '</tbody></table></div>'
      : '';
    var details = kpiRow([
        { label: 'إجمالي السعر في الملف', value: __sfVal == null ? 'غير متاح' : money(__sfVal), sub: __sfVal == null ? 'قيمة عمود الملف غير مكتملة' : 'مجموع عمود القيمة كما ورد في ملف الجرد' },

        { label: 'أصناف رصيدها سالب', value: String(neg.length), cls: neg.length ? 'c-bad' : '', sub: money(negVal) + ' من عمود القيمة في الملف' },
        { label: 'أصناف في الجرد', value: String(all.length), sub: 'صفر: ' + fZero + ' · راكد: ' + fStale + ' · ناقص: ' + fShort },
        { label: 'وارد − صادر', value: mism.length ? (mism.length + ' صنف محتاج مراجعة') : 'سليم', cls: mism.length ? 'c-warn' : 'c-ok' }
      ]) +
      (noBal.length ? '<div class="hint" style="white-space:normal">' + noBal.length + ' صنف من غير عمود «الباقي» — محسوب من وارد − صادر.</div>' : '') +
      '<div class="search"><input type="search" id="stkQ" value="' + esc(stockQ) + '" placeholder="ابحث باسم الصنف أو الكود..."></div>' +
      '<div style="margin:8px 0">' +
        '<select class="chip" id="stkFilter" aria-label="تصفية المخزون">' +
          '<option value="all"' + (stockFilter === 'all' ? ' selected' : '') + '>الكل (' + all.length + ')</option>' +
          '<option value="short"' + (stockFilter === 'short' ? ' selected' : '') + '>ناقص (' + fShort + ')</option>' +
          '<option value="stale"' + (stockFilter === 'stale' ? ' selected' : '') + '>راكد (' + fStale + ')</option>' +
          '<option value="neg"' + (stockFilter === 'neg' ? ' selected' : '') + '>رصيد سالب (' + fNeg + ')</option>' +
          '<option value="zero"' + (stockFilter === 'zero' ? ' selected' : '') + '>صفر (' + fZero + ')</option>' +
        '</select>' +
      '</div>' +
      '<div class="chips" style="margin:0 0 8px">' +
        '<button type="button" class="chip' + (stockCat === 'all' ? ' active' : '') + '" data-stk-cat="all">كل التصنيفات (' + all.length + ')</button>' +
        catList.map(function (c) { return '<button type="button" class="chip' + (stockCat === c ? ' active' : '') + '" data-stk-cat="' + esc(c) + '">' + esc(c) + ' (' + cats[c] + ')</button>'; }).join('') +
      '</div>' +
      '<div class="hsx-tbl-wrap"><table class="hsx-tbl">' + head + '<tbody>' +
        (shown.length ? shown.map(rowHtml).join('') : '<tr><td colspan="6" class="empty">مفيش أصناف مطابقة.</td></tr>') +
      '</tbody></table></div>' +
      (mism.length ? ('<div class="sec-head"><h2>أصناف محتاجة مراجعة (' + mism.length + ')</h2></div>' +
        '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>الصنف</th><th>وارد</th><th>صادر</th><th>الباقي في الملف</th><th>وارد − صادر</th><th>الحالة</th></tr></thead><tbody>' +
        mism.slice(0, 100).map(function (r) {
          return '<tr><td>' + esc(r.name) + '</td><td class="n">' + stockQty(r.inQ) + '</td><td class="n">' + stockQty(r.outQ) + '</td><td class="n">' + stockQty(r.bal) + '</td><td class="n">' + stockQty(r.calc) + '</td><td class="n c-bad">' + stockQty(r.diff) + '</td></tr>';
        }).join('') + '</tbody></table></div>') : '') +
      negHtml;
    var extraHtml = (__extraRows.length ? ('<div class="sec-head"><h2>أصناف في النسخة ومش في ملف المخزون (' + __extraRows.length + ')</h2></div>' +
        '<div class="hint" style="white-space:normal;margin-bottom:6px">دول أصناف موجودة في الباك بس ملهاش صف في ملف المخزون — مش داخلين في عدد المخزون ولا في قيمته.</div>' +
        '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>الصنف</th><th>الكود</th><th>الوحدة</th></tr></thead><tbody>' +
        __extraRows.slice(0, 200).map(function (r) {
          return '<tr><td>' + esc(r.name || 'بدون اسم') + '</td><td>' + esc(r.code || '—') + '</td><td>' + esc(r.unit || '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>') : '');
    var __exactVal = __sfVal == null ? null : Math.round(__sfVal * 100) / 100;
    v.innerHTML = toolbar('المخزون', 'قيمة المخزون = مجموع عمود القيمة في ملف جرد حساباتي') +
      '<div class="plr-big"><span>قيمة المخزون حسب الملف</span><b>' + (__exactVal != null ? money(__exactVal) : 'غير متاح') + '</b>' +
        '<i>' + all.length.toLocaleString('en-US') + ' صنف · قيمة السالب خارج قيمة المخزون' + '</i></div>'+
      /* v257: فلاتر المخزون ظاهرة فوق من غير ما تفتح «تفاصيل» — ضغطة واحدة توصل للقايمة. */
      '<div class="chips" style="margin:0 0 8px">' +
        '<button type="button" class="chip' + (stockDetailsOpen && stockFilter === 'all' ? ' active' : '') + '" data-stk-jump="all">الكل (' + all.length + ')</button>' +
        '<button type="button" class="chip' + (stockDetailsOpen && stockFilter === 'neg' ? ' active' : '') + '" data-stk-jump="neg">سالب (' + fNeg + ')</button>' +
        '<button type="button" class="chip' + (stockDetailsOpen && stockFilter === 'short' ? ' active' : '') + '" data-stk-jump="short">ناقص (' + fShort + ')</button>' +
        '<button type="button" class="chip' + (stockDetailsOpen && stockFilter === 'stale' ? ' active' : '') + '" data-stk-jump="stale">راكد (' + fStale + ')</button>' +
      '</div>' +
      detailBtn + (stockDetailsOpen ? details : '') + extraHtml;
    current = 'stock';
    activate('view-stock-x', 'المخزون', 'قيمة المخزون من ملف الجرد فقط');
    reapply();
    wire();
  }

  /* ===== شاشة المطابقة: 3 معادلات، كل واحدة بطرفين وفرق ===== */
  function renderRecon() {
    var v = ensureView('view-recon-x');
    var r = reconCompute();
    function card(title, ok, head, lhsTxt, rhsTxt, note, detail) {
      return '<div class="hsx-card" style="padding:14px;margin:10px 0;border-inline-start:5px solid ' + (ok ? '#16a34a' : '#f59e0b') + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">' +
          '<div style="font-weight:800;font-size:16px">' + esc(title) + '</div>' +
          '<div style="font-weight:800;font-size:22px;white-space:nowrap;' + (ok ? 'color:#16a34a' : 'color:#b45309') + '">' + head + '</div>' +
        '</div>' +
        '<div class="item-sub" style="white-space:normal;margin-top:8px;font-size:13px">' + lhsTxt + '</div>' +
        '<div class="item-sub" style="white-space:normal;font-size:13px">' + rhsTxt + '</div>' +
        (note ? '<div class="item-sub" style="white-space:normal;color:#b45309">' + note + '</div>' : '') +
        (detail || '') +
      '</div>';
    }
    var c = r.customers, sp = r.suppliers;
    var cOk = Math.abs(c.diff) < 1;
    var cDetail = '<details style="margin-top:8px"><summary style="cursor:pointer;font-size:12px;color:#64748b">أكبر الفروق (' + c.diffCount + ' عميل)</summary>' +
      '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>العميل</th><th>المعادلة</th><th>البطاقة</th><th>الفرق</th></tr></thead><tbody>' +
      (c.top || []).filter(function (t) { return Math.abs(t.diff) > 0.5; }).map(function (t) {
        return '<tr><td>' + esc(t.name || t.code) + '</td><td class="n">' + money(t.lhs) + '</td><td class="n">' + money(t.rhs) + '</td><td class="n c-bad">' + money(t.diff) + '</td></tr>';
      }).join('') + '</tbody></table></div></details>';
    var sOk = Math.abs(sp.diff) < 1;
    v.innerHTML = toolbar('المطابقة', 'أول المدة + الحركة = أرصدة البطاقات') +
      card('العملاء', cOk, cOk ? 'مطابق ✓' : 'فرق ' + money(c.diff),
        'أول المدة ' + money(c.open) + ' + مبيعات ' + money(c.sales) + ' − مرتجع ' + money(c.returns) + ' − دفعات ' + money(c.payments) + ' = <b>' + money(c.lhs) + '</b>',
        'أرصدة بطاقات العملاء = <b>' + money(c.rhs) + '</b>',
        (cOk ? '' : ('فرق إجمالي ' + money(c.diff) + ' على مستوى المحفظة — مش لكل عميل. ' + ((c.total || c.rows) - c.diffCount - (c.idleDiff || 0)) + ' من ' + (c.total || c.rows) + ' عميل مطابق تمامًا.')) +
        (((c.discSales || 0) || (c.discReturns || 0)) ? '<br>خصم مبيعات ' + money(c.discSales || 0) + ' · خصم مرتجع ' + money(c.discReturns || 0) + ' — الرقمين فوق بالصافي بعد الخصم.' : ''), cDetail) +
      card('الموردين', sOk, sOk ? 'مطابق ✓' : 'فرق ' + money(sp.diff),
        'أول المدة ' + money(sp.open) + ' + مشتريات ' + money(sp.purchases) + ' − مدفوع ' + money(sp.paid) + ' = <b>' + money(sp.lhs) + '</b>',
        'أرصدة بطاقات الموردين = <b>' + money(sp.rhs) + '</b>',
        'خصم مسجل على الموردين ' + money(sp.discount));
    wireToolbar(v, 'المطابقة', 'أول المدة + الحركة = أرصدة البطاقات');
    current = 'recon';
    activate('view-recon-x', 'المطابقة', 'أول المدة + الحركة = أرصدة البطاقات');
    reapply();
  }
  /* ===== ورقة المطابقة داخل المنصة: 9 بنود، كل بند رقمه ومصدره وحالته ===== */
  function renderSheet() {
    var v = ensureView('view-sheet-x');
    var r = reconCompute();
    var d = D() || {};
    var exp = 0, expDocs = 0;
    (d.expenses || []).forEach(function (e) { exp += num(e.total != null ? e.total : e.amount) || 0; expDocs++; });
    /* v194: مفيش أي رقم مالي مكتوب في الكود — أرقام الملفات بتتحسب من الملفات المحمّلة. */
    function __fileTotal(id, field) {
      var t = 0;
      try { (srcFileRows(id) || []).forEach(function (x) { var v0 = Number(x && x[field]); if (isFinite(v0)) t += v0; }); } catch (e0) {}
      return Math.round(t * 100) / 100;
    }
    var __fs = __fileTotal('sales', 'total'), __fp = __fileTotal('purch', 'total'), __fk = __fileTotal('stock', 'value');
    var __stockRows = srcFileRows('stock') || [], __stockCount = __stockRows.length;
    var __stockValueKnown = __stockCount > 0 && __stockRows.every(function (x) { return x && x.value != null && isFinite(Number(x.value)); });
    var __compute = (root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last()) || (root.HSX_COMPUTE && root.HSX_COMPUTE.run && root.HSX_COMPUTE.run());
    var __lt = __compute && __compute.totals || {};
    var __gapNote = (__lt.bakOnlySalesN || __lt.bakOnlyPaymentsN) ? '<div class="note" style="white-space:normal;margin:8px 0">في الباك ' + (__lt.bakOnlySalesN || 0) + ' فاتورة (' + money(__lt.bakOnlySalesValue || 0) + ') و' + (__lt.bakOnlyPaymentsN || 0) + ' سند (' + money(__lt.bakOnlyPaymentsValue || 0) + ') مش في الملف المرفوع؛ الأرقام المعروضة من الملف، ويمكن تحديث التصدير عند الحاجة.</div>' : '';
    var unitGaps = (((d.inventory || {}).unit_diagnostics || {}).undocumented_items || []);
    var unitGapNote = unitGaps.length ? '<details class="note" style="white-space:normal;margin:8px 0"><summary>أصناف بلا معامل وحدة موثق (' + unitGaps.length + ')</summary>' + unitGaps.map(function (x) { return esc(x.name) + ' · ' + esc(x.code) + ' · ' + esc(x.unit || 'غير متاح (الوحدة غير مسجلة)'); }).join('<br>') + '</details>' : '';
    var rows = [
      ['المبيعات', money(r.customers.sales), r.customers.salesDocs + ' فاتورة', __fs ? ('ملف المبيعات: ' + money(__fs)) : 'غير متاح (ملف المبيعات غير مرفوع)', __fs ? money(Math.round((r.customers.sales - __fs) * 100) / 100) : 'غير متاح (ملف المبيعات غير مرفوع)', 'فروق بين الباك وملف المبيعات (فواتير مش في الملف أو فروق قيمة)', 'مؤكد'],
      ['المرتجعات', money(r.customers.returns), r.customers.returnDocs + ' مستند', '—', '—', 'مرتجع بيع بس · مرتجع الشراء محسوب مع المشتريات', 'مؤكد'],
      ['المشتريات', money(r.suppliers.purchases), r.suppliers.docs + ' مستند', __fp ? ('ملف المشتريات: ' + money(__fp)) : 'غير متاح (ملف المشتريات غير مرفوع)', __fp ? money(Math.round((r.suppliers.purchases - __fp) * 100) / 100) : 'غير متاح (ملف المشتريات غير مرفوع)', 'فروق بين الباك وملف المشتريات (أصناف ناقصة أو فروق وحدة)', 'مؤكد على الإجمالي'],
      ['المخزون', __stockValueKnown ? money(__fk) : 'غير متاح', __stockCount + ' صنف', __stockValueKnown ? 'ملف جرد حساباتي' : 'ارفع/أعد تصدير ملف الجرد', '—', 'القيمة المعروضة هي مجموع عمود القيمة في ملف الجرد فقط.', __stockValueKnown ? 'مصدر الملف' : 'غير متاح'],
      ['العملاء', money(r.customers.rhs), (d.customers || []).length + ' عميل', 'المعادلة: ' + money(r.customers.lhs), money(r.customers.diff), r.customers.diffCount + ' عميل عندهم فروق', Math.abs(r.customers.diff) < 1 ? 'مؤكد' : 'فرق صغير'],
      ['الموردين', money(r.suppliers.rhs), (d.suppliers || []).length + ' مورد', 'المعادلة: ' + money(r.suppliers.lhs), money(r.suppliers.diff), 'المعادلة مقفولة بالكامل', Math.abs(r.suppliers.diff) < 1 ? 'مؤكد' : 'فرق'],
      ['الدفعات', money(r.customers.payments), r.customers.paymentDocs + ' سند', '—', '0', 'مفيش ازدواج', 'مؤكد'],
      ['المصروفات', money(Math.round(exp * 100) / 100), expDocs + ' سند', '—', '—', '—', 'مؤكد'],
      ['التكلفة', 'مفيش رقم ثابت', '—', '—', '—', 'أساس التكلفة مش محسوم (تكلفة بطاقة الصنف × كمية السطر)', 'مش مؤكد']
    ];
    v.innerHTML = toolbar('ورقة المطابقة', 'يوم واحد · كل رقم بمصدره') + __gapNote + unitGapNote +
      '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>البند</th><th>الرقم</th><th>العدد</th><th>المصدر التاني</th><th>الفرق</th><th>السبب</th><th>الحالة</th></tr></thead><tbody>' +
      rows.map(function (x) {
        var ok = String(x[6]).indexOf('مؤكد') === 0;
        return '<tr><td><b>' + esc(x[0]) + '</b></td><td class="n">' + esc(x[1]) + '</td><td class="n">' + esc(x[2]) + '</td>' +
          '<td>' + esc(x[3]) + '</td><td class="n">' + esc(x[4]) + '</td><td>' + esc(x[5]) + '</td>' +
          '<td style="color:' + (ok ? '#16a34a' : '#b45309') + ';font-weight:700">' + esc(x[6]) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (function () {
        var u = r.customers && r.customers.unregisteredOpenings || [];
        if (!u.length) return '';
        return '<div class="note note-warn" style="white-space:normal;margin-top:8px"><b>افتتاحي غير مسجل في الجدول</b> · ' + u.length + ' عميل · ' + money(r.customers.unregisteredOpeningTotal) +
          '<div class="list">' + u.map(function (x) { return '<div class="item-row"><div class="item-main"><div class="item-title">' + esc(x.name) + '</div><div class="item-sub">كود ' + esc(x.code) + ' · صف «رصيد سابق» موجود لكن لا يوجد في جدول openings</div></div><div class="item-val">' + money(x.amount) + '</div></div>'; }).join('') + '</div></div>';
      })() +
      '<div class="hint" style="white-space:normal;margin-top:8px">كل الأرقام من النسخة المحمّلة. «مش مؤكد» معناها إن الرقم بيتغير حسب طريقة الحساب.</div>';
    current = 'sheet';
    activate('view-sheet-x', 'ورقة المطابقة', 'يوم واحد · كل رقم بمصدره');
    reapply();
  }
  /* ===================== المناديب من ملف المبيعات =====================
     المستخدم طلبها كده بالنص: عمود «اسم البائع» في ملف المبيعات، مربوط برقم الفاتورة.
     الباك مالوش علاقة بتوزيع المناديب — الأولوية لملف المبيعات، والباك احتياطي. */
  function repFileAgg() {
    var rows = srcFileRows('sales'), from = PERIOD.from, to = PERIOD.to;
    var by = {}, all = { invoices: 0, sales: 0, paid: 0, remaining: 0, noSeller: 0 };
    rows.forEach(function (r) {
      if (!r) return;
      var d = dateOf(r.date) || normDate(r.date);
      /* v236: لما فيه فترة مختارة، الصف اللي مالوش تاريخ مقروء مابينتميش للفترة —
         كان بيتحسب في الإجمالي ومابيدخلش في شهر، فكان الشهر يطلع رقمين مختلفين. */
      if ((from || to) && !d) return;
      if (from && d && d < from) return;
      if (to && d && d > to) return;
      var nmv = String(r.seller || '').trim();
      if (!nmv) all.noSeller++;
      var name = nmv || 'بدون مندوب';
      var o = by[name] || (by[name] = { name: name, invoices: 0, sales: 0, paid: 0, remaining: 0, customers: {}, days: {}, months: {}, last: '' });
      var t = Number(r.total) || 0, pd = Number(r.paid) || 0, rm = Number(r.remaining) || 0;
      o.invoices++; o.sales += t; o.paid += pd; o.remaining += rm;
      if (r.customer) o.customers[arNorm(r.customer)] = 1;
      var day = d || 'بدون تاريخ';
      var dd = o.days[day] || (o.days[day] = { date: day, invoices: 0, sales: 0, paid: 0, remaining: 0 });
      dd.invoices++; dd.sales += t; dd.paid += pd; dd.remaining += rm;
      var mo = (d && d.length >= 7) ? d.slice(0, 7) : 'بدون تاريخ';
      var mm = o.months[mo] || (o.months[mo] = { month: mo, invoices: 0, sales: 0, paid: 0, remaining: 0 });
      mm.invoices++; mm.sales += t; mm.paid += pd; mm.remaining += rm;
      if (d && d > o.last) o.last = d;
      all.invoices++; all.sales += t; all.paid += pd; all.remaining += rm;
    });
    var list = Object.keys(by).map(function (k) {
      var o = by[k];
      o.customersN = Object.keys(o.customers).length;
      o.avg = o.invoices ? o.sales / o.invoices : null;
      o.rate = o.sales > 0 ? (o.paid / o.sales) * 100 : null;
      o.dayList = Object.keys(o.days).map(function (x) { return o.days[x]; })
        .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      o.monthList = Object.keys(o.months).map(function (x) { return o.months[x]; })
        .sort(function (a, b) { return String(b.month).localeCompare(String(a.month)); });
      return o;
    }).sort(function (a, b) { return (b.sales - a.sales) || String(a.name).localeCompare(String(b.name), 'ar'); });
    return { list: list, all: all };
  }
  /* ===== v236: اختيار الفترة في شاشة المناديب — يوم محدد · شهر · كل الفترة ===== */
  function repMonthList() {
    var set = {};
    (srcFileRows('sales') || []).forEach(function (r) {
      var d = dateOf(r.date) || normDate(r.date);
      if (d && d.length >= 7) set[d.slice(0, 7)] = 1;
    });
    return Object.keys(set).sort().reverse();
  }
  function repPeriodMode() {
    if (PERIOD.from && PERIOD.to && PERIOD.from === PERIOD.to) return 'day';
    if (PERIOD.from || PERIOD.to) return 'month';
    return 'all';
  }
  function repPeriodBar() {
    var months = repMonthList(), mode = repPeriodMode();
    var curMonth = (PERIOD.from && PERIOD.from.length >= 7) ? PERIOD.from.slice(0, 7) : '';
    var opts = '<option value="">كل الشهور</option>' + months.map(function (m) {
      return '<option value="' + m + '"' + (mode === 'month' && m === curMonth ? ' selected' : '') + '>' + m + '</option>';
    }).join('');
    return '<div class="hsx-period">' +
      '<div class="hsx-period-chips">' +
        '<button type="button" class="chip' + (mode === 'all' ? ' active' : '') + '" id="repAll">كل الفترة</button>' +
        '<span class="hsx-period-lbl">' + (mode === 'day' ? ('يوم ' + esc(PERIOD.from)) : (mode === 'month' ? ('شهر ' + esc(curMonth)) : 'كل الشهور')) + '</span>' +
      '</div>' +
      '<div class="hsx-period-dates">' +
        '<label>يوم محدد <input type="date" id="repDay" value="' + (mode === 'day' ? esc(PERIOD.from) : '') + '"></label>' +
        '<label>شهر <select id="repMonth">' + opts + '</select></label>' +
      '</div>' +
      '<div class="hsx-period-note">' +
        '<b>تعريف القبض:</b> المدفوع المسجّل في ملف المبيعات على نفس الفاتورة (سداد الفاتورة). ' +
        'الدفعات النقدية اللي مش مربوطة بفاتورة مش منسوبة لمندوب، فمش داخلة في رقم أي مندوب هنا — موجودة في شاشة الدفعات. ' +
        '<b>باع آجل</b> = باع − قبض. أي رقم مالوش مصدر مؤكد بيظهر «غير متاح» مش صفر.' +
      '</div></div>';
  }
  function wireRepPeriod(v) {
    var all = v.querySelector('#repAll'), day = v.querySelector('#repDay'), mon = v.querySelector('#repMonth');
    if (all) all.onclick = function () { PERIOD.from = ''; PERIOD.to = ''; renderReps(); };
    if (day) day.onchange = function () { var x = String(day.value || '').trim(); if (x) { PERIOD.from = x; PERIOD.to = x; renderReps(); } };
    if (mon) mon.onchange = function () {
      var m = String(mon.value || '').trim();
      if (!m) { PERIOD.from = ''; PERIOD.to = ''; }
      else { PERIOD.from = m + '-01'; PERIOD.to = m + '-31'; }
      renderReps();
    };
  }
  function renderRepsFromFile() {
    var v = ensureView('view-reps-x');
    var agg = repFileAgg(), A = agg.all;
    var st = srcState().sales || {};
    var emps = (function () { var d = D() || {}; return (Array.isArray(d.employees) && d.employees.length) ? d.employees : ((d.ext && d.ext.employees) || []); })();
    var haveRep = {};
    agg.list.forEach(function (o) { haveRep[normName(o.name)] = o; });
    emps.forEach(function (e) {
      var name = String(e && e.name || '').trim(), key = normName(name);
      if (!name || !key || haveRep[key]) return;
      var row = { name: name, invoices: 0, sales: 0, paid: 0, remaining: 0, customers: {}, days: {}, months: {}, last: '', customersN: 0, avg: null, rate: null, dayList: [], monthList: [], fromBak: true };
      agg.list.push(row); haveRep[key] = row;
    });
    agg.list.sort(function (a,b) { return (b.sales-a.sales) || String(a.name).localeCompare(String(b.name),'ar'); });
    var named = agg.list.filter(function (o) { return o.name !== 'بدون مندوب'; });
    var r2f = function (x) { return Math.round(x * 100) / 100; };
    /* مطابقة مع الباك: نفس الفترة من فواتير البيع في النسخة — رقم واحد للمقارنة. */
    var bakSales = 0, bakInv = 0;
    invoices().forEach(function (v0) {
      if (!v0 || v0.kind !== 'sale') return;
      var d = normDate(v0.date);
      if (PERIOD.from && d && d < PERIOD.from) return;
      if (PERIOD.to && d && d > PERIOD.to) return;
      bakSales += saleAmt(v0); bakInv++;
    });
    var diff = r2f(A.sales - bakSales);
    var returnSourceMissing = sourceUnavailableReason('returns');
    var periodReturns = returnSourceMissing ? null : (function () {
      var total = 0;
      invoices().forEach(function (v0) {
        if (!v0 || String(v0.kind || '') !== 'saleback') return;
        var d = normDate(v0.date);
        if ((PERIOD.from || PERIOD.to) && !d) return;
        if (PERIOD.from && d && d < PERIOD.from) return;
        if (PERIOD.to && d && d > PERIOD.to) return;
        total += returnValue(v0);
      });
      return r2f(total);
    })();
    var netFromFile = periodReturns == null ? null : r2f(A.sales - periodReturns);
    /* First paint: only summary cards for all reps. Day/month tables are built
       after the user selects one rep, avoiding a large all-reps DOM on mobile. */
    var repSummary = agg.list.map(function (o, i) {
      var badge = o.name === 'بدون مندوب' ? ' <span class="tag tag-warn">اسم بائع فاضي</span>'
        : (o.invoices === 0 && o.fromBak ? ' <span class="tag tag-mute">مفيش فواتير في الملف</span>' : '');
      return '<button type="button" class="hsx-card hsx-rep-summary" data-rep-index="' + i + '" aria-pressed="false">' +
        '<div class="hsx-card-h"><span>' + esc(o.name) + badge + '</span><b class="hsx-num">' + money(o.sales) + '</b></div>' +
        '<div class="hsx-kpis">' +
          '<div><span>فواتير</span><b>' + o.invoices + '</b></div>' +
          '<div><span>عملاء</span><b>' + o.customersN + '</b></div>' +
          '<div><span>إجمالي المبيعات قبل المرتجعات</span><b>' + money(o.sales) + '</b></div>' +

          '<div><span>قبض</span><b class="c-ok">' + money(o.paid) + '</b></div>' +
          '<div><span>باع آجل</span><b class="c-bad">' + money(o.remaining) + '</b></div>' +
          '<div><span>متوسط الفاتورة</span><b>' + (o.avg == null ? NA : money(o.avg)) + '</b></div>' +
        '</div></button>';
    }).join('');
    function repDetails(o) {
      var days = o.dayList.slice(0, 60).map(function (d) {
        return '<tr><td>' + esc(d.date) + '</td><td class="n">' + d.invoices + '</td><td class="n">' + money(d.sales) + '</td><td class="n">' + money(d.paid) + '</td><td class="n">' + money(d.remaining) + '</td></tr>';
      }).join('');
      var months = (o.monthList || []).map(function (m) {
        return '<tr><td>' + esc(m.month) + '<div class="hsx-mo-cnt">' + m.invoices + ' فاتورة</div></td>' +
          '<td class="n">' + money(m.sales) + '</td><td class="n">' + money(m.paid) + '</td><td class="n">' + money(m.remaining) + '</td></tr>';
      }).join('');
      return '<div class="hsx-bar-s" style="font-weight:700">يوم بيوم — ' + esc(o.name) + '</div>' +
        '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>اليوم</th><th>فواتير</th><th>مبيعات قبل المرتجعات</th><th>قبض</th><th>باع آجل</th></tr></thead><tbody>' +

        (days || '<tr><td colspan="5" class="empty">مفيش فواتير في الفترة.</td></tr>') + '</tbody></table></div>' +
        (o.dayList.length > 60 ? '<div class="hint">… و' + (o.dayList.length - 60) + ' يوم كمان في الفترة.</div>' : '') +
        '<div class="hsx-bar-s" style="margin-top:10px;font-weight:700">شهر بشهر — ' + esc(o.name) + '</div>' +
        '<div class="hsx-tbl-wrap" style="margin-top:8px"><table class="hsx-tbl hsx-tbl-month"><thead><tr><th>الشهر</th><th>مبيعات قبل المرتجعات</th><th>قبض</th><th>باع آجل</th></tr></thead><tbody>' +

        (months || '<tr><td colspan="4" class="empty">مفيش شهور في الفترة.</td></tr>') + '</tbody></table></div>';
    }
    v.innerHTML = toolbar('تحليل المناديب', 'من ملف المبيعات — عمود «اسم البائع» · ' + periodTitle()) +
      '' +
      repPeriodBar() +
      kpiRow([
        { label: 'أسماء البائعين في الملف', value: String(agg.list.filter(function (o) { return !o.fromBak && o.name !== 'بدون مندوب'; }).length), sub: 'من عمود «اسم البائع» في ملف المبيعات' },
        { label: 'موظفون في جدول الباك', value: String(named.length), sub: agg.list.filter(function (o) { return o.fromBak; }).length + ' بلا فواتير في ملف المبيعات' },
        { label: 'فواتير', value: String(A.invoices), cls: 'kpi-v-big' },
        { label: 'إجمالي المبيعات قبل المرتجعات', value: money(A.sales) },
        { label: 'صافي بعد المرتجعات', value: netFromFile == null ? NA : money(netFromFile), sub: netFromFile == null ? 'مرتجعات الفترة غير متاحة من الفواتير' : 'إجمالي المبيعات قبل المرتجعات − مرتجعات البيع بعد الخصم: ' + money(A.sales) + ' − ' + money(periodReturns) },
        { label: 'قبض', value: money(A.paid), cls: 'c-ok' },
        { label: 'باع آجل', value: money(A.remaining), cls: 'c-bad' },
        { label: 'مصدر الأرقام', value: 'ملف المبيعات', sub: (window.__sfName ? '' : '') + (A.invoices + ' فاتورة') }
      ]) +
      (function () {
        var __noInvoice = agg.list.filter(function (o) { return o.fromBak && o.name !== 'بدون مندوب'; }).map(function (o) { return o.name; });
        return __noInvoice.length ? '<div class="hint" style="white-space:normal">' + __noInvoice.length + ' موظفين في جدول الباك بلا فواتير في ملف المبيعات: ' + __noInvoice.map(esc).join(' · ') + '.</div>' : '';
      })() +
      (A.noSeller ? '<div class="hint" style="white-space:normal">' + A.noSeller + ' صف في الملف عمود «اسم البائع» فاضي — محسوبين تحت «بدون مندوب».</div>' : '') +
      (repSummary ? '<div class="hsx-list">' + repSummary + '</div>' : '<div class="empty">مفيش صفوف في الفترة المختارة.</div>') +
      (repSummary ? '<div class="hsx-card" id="repDetails" aria-live="polite">اختار مندوبًا لعرض تفاصيل اليوم والشهر.</div>' : '');
    Array.prototype.forEach.call(v.querySelectorAll('[data-rep-index]'), function (b) {
      b.onclick = function () {
        var o = agg.list[Number(b.dataset.repIndex)], box = v.querySelector('#repDetails');
        if (!o || !box) return;
        Array.prototype.forEach.call(v.querySelectorAll('[data-rep-index]'), function (x) { x.classList.remove('selected'); x.setAttribute('aria-pressed', 'false'); });
        b.classList.add('selected'); b.setAttribute('aria-pressed', 'true');
        box.innerHTML = repDetails(o);
      };
    });
    wireRepPeriod(v);
    wirePeriod(v, renderReps);
    wireToolbar(v, 'تحليل المناديب', named.length + ' مندوب · إجمالي المبيعات قبل المرتجعات ' + money(A.sales) + ' · صافي بعد المرتجعات ' + (netFromFile == null ? NA : money(netFromFile)) + ' · قبض ' + money(A.paid) + ' · باقي ' + money(A.remaining));
    current = 'reps';
    activate('view-reps-x', 'تحليل المناديب', 'من ملف المبيعات: اسم البائع · فواتير · مدفوع · باقي');
    reapply();
  }
  function renderReps() {
    var __repSourceMissing = sourceUnavailableReason('reps');
    if (__repSourceMissing) { var __rv = ensureView('view-reps-x'); renderUnavailable(__rv, 'تحليل المناديب', 'reps', __repSourceMissing, ['إجمالي المبيعات قبل المرتجعات', 'صافي بعد المرتجعات', 'فواتير', 'محصّل', 'متبقي'], 'تحليل المندوبين'); return; }
    /* عند رفع ملف المبيعات، عمود «اسم البائع» هو المرجع المباشر لتحليل المناديب
       وربط كل فاتورة بالمندوب؛ الباك يستخدم للمراجعة المقارنة فقط. */
    var _salesRows = srcFileRows('sales') || [];
    var _salesState = (srcState() || {}).sales || {};
    if (_salesRows.length && _salesState.file) {
      renderRepsFromFile();
      return;
    }
    var v = ensureView('view-reps-x');
    var rows = repTable(PERIOD.from, PERIOD.to);
    var named = rows.filter(function (o) { return o.name !== 'بدون مندوب'; });
    var withInv = named.filter(function (o) { return o.invoices > 0; }).length;
    var zero = named.filter(function (o) { return o.invoices === 0; }).length;
    var tot = rows.reduce(function (a, o) { a.sales += o.sales; a.paid += o.paid; a.customers += o.customers; a.invoices += o.invoices; a.balance += o.balance; return a; }, { sales: 0, paid: 0, customers: 0, invoices: 0, balance: 0 });
    var kpiSales = Math.round(tot.sales * 100) / 100, kpiPaid = Math.round(tot.paid * 100) / 100, kpiRem = Math.round((tot.sales - tot.paid) * 100) / 100;
    /* لو ملف المبيعات مرفوع، الإجمالي المعروض هو إجمالي الملف (نفس تقرير حساباتي). */
    try {
      var __cc = root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last();
      if (__cc && __cc.totals && __cc.totals.salesFromFile) {
        kpiSales = __cc.totals.sales;
        if (__cc.totals.paidInvoices != null) kpiPaid = __cc.totals.paidInvoices;
        kpiRem = Math.round((kpiSales - kpiPaid) * 100) / 100;
      }
    } catch (e) {}
    /* مطابقة: مجموع مبيعات المناديب لازم يساوي إجمالي مبيعات البيع في الملف */
    var saleAll = invoices().filter(function (x) { return x && x.kind === 'sale' && !excludedSale(x); }).reduce(function (a, x) { return a + saleAmt(x); }, 0);
    var diff = Math.round((tot.sales - saleAll) * 100) / 100;
    var body = rows.map(function (o) {
      var noSales = !(o.invoices > 0) && !(o.sales > 0);
      return '<div class="hsx-card"><div class="hsx-card-h"><span>' + esc(o.name) +
        ((o.name === 'بدون مندوب' || o.name === 'بدون بائع') ? ' <span class="tag tag-warn">فواتير بلا بائع</span>' : '') +
        (noSales ? ' <span class="tag tag-mute">مفيش مبيعات</span>' : '') + '</span>' +
        '<b class="hsx-num">' + money(o.sales) + '</b></div>' +
        '<div class="hsx-kpis">' +
          '<div><span>فواتير</span><b>' + o.invoices + '</b></div>' +
          '<div><span>متوسط الفاتورة</span><b>' + (noSales ? 'مفيش مبيعات' : (o.avg == null ? NA : money(o.avg))) + '</b></div>' +
          '<div><span>محصّل</span><b class="c-ok">' + money(o.paid) + '</b></div>' +
          (o.remaining < 0
            ? '<div><span>دفع زيادة</span><b class="c-ok">' + money(Math.abs(o.remaining)) + '</b></div>'
            : '<div><span>متبقي</span><b class="c-bad">' + money(o.remaining) + '</b></div>') +
          '<div><span>نسبة التحصيل</span><b>' + (noSales ? 'مفيش مبيعات' : (o.rate == null ? NA : Math.round(o.rate * 10) / 10 + '%')) + '</b></div>' +
        '</div></div>';
    }).join('');
    /* نص واضح بدل جدول أصفار لما النسخة مفيهاش ربط مندوب */
    var empsN = (function () { try { var dd = D() || {}; var e = (Array.isArray(dd.employees) && dd.employees.length) ? dd.employees : ((ext() && ext().employees) || []); return e.length; } catch (e2) { return 0; } })();
    var attributed = rows.filter(function (o) { return o.name !== 'بدون بائع' && o.name !== 'بدون مندوب' && o.invoices > 0; }).reduce(function (a, o) { return a + o.invoices; }, 0);
    var unassigned = rows.filter(function (o) { return o.name === 'بدون بائع' || o.name === 'بدون مندوب'; });
    var unassignedInv = unassigned.reduce(function (a, o) { return a + o.invoices; }, 0);
    var notice = (!empsN
      ? '<div class="note" style="margin:6px 0 10px;white-space:normal"><b>النسخة دي مفيهاش جدول الموظفين ولا عمود المندوب</b> — الأسماء مش موجودة في الملف، فاللي ظاهر مجرد أكواد مندوب على بطاقات العملاء. ارفع نسخة الباك الكاملة اللي فيها جدول الموظفين عشان الأسماء تظهر.</div>'
      : (attributed === 0
        ? '<div class="note" style="margin:6px 0 10px;white-space:normal"><b>جدول الموظفين موجود (' + empsN + ' اسم) بس فواتير النسخة دي مش مربوطة بمندوب</b> — ' + unassignedInv + ' فاتورة كلها تحت «بدون بائع». الأسماء ظاهرة تحت بالكود، وأي فاتورة تتحسب لمندوب أول ما الربط يبقى موجود في الملف.</div>'
        : ''));
    v.innerHTML = toolbar('تحليل المناديب', 'كل مندوب في الملف: مبيعات وتحصيل وفواتير وعملاء ومتوسط ونسبة · ' + periodTitle()) +
      notice +
      periodBar('المبيعات والتحصيل والفواتير محسوبة على حركات الفترة المختارة (' + esc(periodTitle()) + ').') +
      (function () {
        var retSum = repRetSum();
        return '<div class="hint" style="white-space:normal;margin:4px 0">«إجمالي المبيعات قبل المرتجعات» = إجمالي الفاتورة − الخصم. «صافي بعد المرتجعات» = إجمالي المبيعات قبل المرتجعات − مرتجعات البيع بعد الخصم: ' + money(Math.round((kpiSales - retSum) * 100) / 100) + '.</div>';
      })() +
      kpiRow([
        { label: 'إجمالي المبيعات قبل المرتجعات', value: money(kpiSales), cls: 'kpi-v-big', sub: 'إجمالي الفاتورة − الخصم · كل الفواتير' },
        { label: 'صافي بعد المرتجعات', value: money(Math.round((kpiSales - repRetSum()) * 100) / 100), sub: 'إجمالي المبيعات − مرتجعات البيع' },
        { label: 'محصّل', value: money(kpiPaid), cls: 'c-ok', sub: (kpiSales ? (Math.round((kpiPaid / kpiSales) * 1000) / 10 + '% نسبة التحصيل') : 'مفيش مبيعات') + ' · سداد على فواتير البيع (مش المرتجعات)' },
        { label: 'متبقي', value: money(kpiRem), cls: 'c-bad' },
        { label: 'مندوبين', value: String(named.length), sub: withInv + ' لهم فواتير · ' + zero + ' من غير فواتير' },
        { label: 'حسب الملاحظة', value: String((REP_NOTES ? REP_NOTES.matched : 0)), sub: 'فاتورة اتطابقت باسم مندوب · ' + (REP_NOTES ? REP_NOTES.unmatched : 0) + ' غير محدد' }
      ]) +
      repNotesSection() +
      /* مفيش رسم بياني: المستخدم رافض الرسوم — أرقام وجداول بس. */
      (body ? '<div class="hsx-list">' + body + '</div>' : '<div class="empty">مفيش مندوبين في النسخة.</div>');
    wirePeriod(v, renderReps);
    wireToolbar(v, 'تحليل المناديب', named.length + ' مندوب · إجمالي المبيعات قبل المرتجعات ' + money(tot.sales) + ' · محصّل ' + money(tot.paid) + ' · متبقي ' + money(Math.round((tot.sales - tot.paid) * 100) / 100));
    current = 'reps';
    activate('view-reps-x', 'تحليل المناديب', 'كل مندوب: مبيعات وتحصيل وفواتير وعملاء');
    reapply();
  }
  function lateRows(minDays) {
    var d = D() || {}, last = partyLastPay(), ref = PERIOD.to || refDay();
    var out = [];
    (d.customers || []).forEach(function (c) {
      var b = custBal(c);
      if (b === null || b <= 0.009) return;
      var k = normCode(c.code), lp = PERIOD.to ? (custLastPay(c.code) || '') : (last[k] || '');
      var days = lp ? daysSince(lp, ref) : null;
      /* «متأخر» = عنده دفعة فعلية ومضى عليها المدة. اللي مادفعش ولا قرش مش «متأخر»،
         ده تقرير تاني («اشتروا ومادفعوش») — نفس تعريف تبويب التقارير. */
      if (!lp) return;
      if (minDays != null && (days === null || days < minDays)) return;
      out.push({ code: String(c.code), name: String(c.name || '').trim() || ('كود ' + c.code), balance: b, last: lp, days: days, delegate: String(c.delegate || '') });
    });
    return out.sort(function (a, b) { return b.balance - a.balance; });
  }
  var lateMin = 60;
  function renderLate() {
    var v = ensureView('view-late-x');
    var __lateSourceMissing = sourceUnavailableReason('late');
    if (__lateSourceMissing) { renderUnavailable(v, 'العملاء المتأخرين', 'late', __lateSourceMissing, ['عملاء متأخرين', 'إجمالي المستحق عليهم', 'أكثر من 90 يوم', 'متوسط التأخر'], 'بيانات التأخر'); return; }
    var all = lateRows(null);
    var rows = all.filter(function (r) { return r.days === null || r.days >= lateMin; });
    var sum = rows.reduce(function (a, r) { return a + r.balance; }, 0);
    var body = rows.slice(0, 100).map(function (r) {
      return '<button type="button" class="hsx-card hsx-row" data-hsx-cust="' + esc(r.code) + '">' +
        '<div class="hsx-row-m"><div class="hsx-row-t">' + esc(r.name) + '</div>' +
        '<div class="hsx-row-s">كود ' + esc(r.code) + ' · ' + (r.last ? ('آخر دفعة ' + esc(r.last) + (r.days != null ? (' · فات ' + r.days + ' يوم') : '')) : 'مفيش دفعة مسجّلة') + '</div></div>' +
        '<div class="hsx-row-v">' + money(r.balance) + '</div></button>';
    }).join('');
    var over90 = rows.filter(function (r) { return r.days === null || r.days >= 90; });
    var sum90 = over90.reduce(function (a, r) { return a + r.balance; }, 0);
    v.innerHTML = toolbar('العملاء المتأخرين', 'عليهم رصيد وآخر دفعة عدّت ' + lateMin + ' يوم · ' + periodTitle()) +
      periodBar(PERIOD.to ? ('الرصيد «حتى ' + esc(PERIOD.to) + '» والأيام محسوبة من آخر دفعة لحد التاريخ ده.') : 'الأرصدة الحالية، والأيام من آخر دفعة لحد يوم البيانات.') +
      '<div class="chips">' + [30, 60, 90, 120].map(function (d) { return '<button type="button" class="chip' + (lateMin === d ? ' active' : '') + '" data-late="' + d + '">أكثر من ' + d + ' يوم</button>'; }).join('') + '</div>' +
      kpiRow([
        { label: 'عملاء متأخرين', value: String(rows.length), sub: 'أكثر من ' + lateMin + ' يوم' },
        { label: 'إجمالي المستحق عليهم', value: money(sum), cls: 'c-bad' },
        { label: 'أكثر من 90 يوم', value: String(over90.length), sub: money(sum90) },
        { label: 'متوسط التأخر', value: (function () { var v2 = rows.filter(function (r) { return r.days != null; }); return v2.length ? Math.round(v2.reduce(function (a, r) { return a + r.days; }, 0) / v2.length) + ' يوم' : NA; })() }
      ]) +
      (body ? '<div class="hsx-list">' + body + '</div>' : '<div class="empty">مفيش عملاء متأخرين بالحد ده.</div>');
    wirePeriod(v, renderLate);
    Array.prototype.forEach.call(v.querySelectorAll('[data-late]'), function (b) { b.onclick = function () { lateMin = Number(b.dataset.late); renderLate(); }; });
    Array.prototype.forEach.call(v.querySelectorAll('[data-hsx-cust]'), function (b) { b.onclick = function () { openParty('customer', b.dataset.hsxCust); }; });
    wireToolbar(v, 'العملاء المتأخرين', rows.length + ' عميل متأخر بإجمالي ' + money(sum));
    current = 'late';
    activate('view-late-x', 'العملاء المتأخرين', 'آخر دفعة والرصيد لكل عميل');
    reapply();
  }
  /* كل عميل عليه رصيد — مش بس اللي عنده دفعة مسجلة. قبل كده 34 عميل بقيمة
     كانوا بيختفوا من الشاشة فالإجمالي كان يطلع ناقص. */
  function debtRows() {
    var d = D() || {}, last = partyLastPay(), ref = PERIOD.to || refDay(), out = [];
    (d.customers || []).forEach(function (c) {
      var b = custBal(c);
      if (b === null || b <= 0.009) return;
      var k = normCode(c.code);
      var lp = PERIOD.to ? (custLastPay(c.code) || '') : (last[k] || '');
      out.push({ code: String(c.code), name: String(c.name || '').trim() || ('كود ' + c.code), balance: b, last: lp, days: lp ? daysSince(lp, ref) : null, delegate: String(c.delegate || '') });
    });
    return out.sort(function (a, b) { return b.balance - a.balance; });
  }
  function renderDebts() {
    var v = ensureView('view-debts-x');
    if (!hasBakLedgerData()) {
      var fs = debtFileSummary();
      if (fs.count) {
        var fileTop = fs.rows.filter(function (r) { return num(r.balance) > 0; }).slice().sort(function (a, b) { return num(b.balance) - num(a.balance); }).slice(0, 50);
        var fileTop10 = fileTop.slice(0, 10).reduce(function (a, r) { return a + num(r.balance); }, 0);
        var fileBody = fileTop.map(function (r, i) { return '<div class="hsx-card hsx-row"><div class="hsx-row-i">' + (i + 1) + '</div><div class="hsx-row-m"><div class="hsx-row-t">' + esc(r.customer) + '</div><div class="hsx-row-s">من ملف المديونات</div></div><div class="hsx-row-v">' + money(r.balance) + '</div></div>'; }).join('');
        v.innerHTML = toolbar('أكبر المديونيات', 'ترتيب الأرصدة الموجبة من ملف المديونات') +
          '<div class="note note-warn" style="white-space:normal">هذه الأرقام من ملف المديونات فقط، وليست رصيد حركة الحساب. مطابقة الرصيد حسب حركة كل عميل غير متاحة بدون ملف .bak.</div>' +
          kpiRow([
            { label: 'سجلات العملاء في الملف', value: String(fs.count), cls: 'kpi-v-big' },
            { label: 'إجمالي الأرصدة الموجبة بالملف', value: money(fs.positiveTotal), cls: 'kpi-v-big', sub: fs.positiveCount + ' عميل موجب' },
            { label: 'إجمالي الحركة حسب الباك', value: 'غير متاح', sub: 'محتاج ملف .bak' },
            { label: 'أكبر 10 في الملف', value: money(fileTop10) }
          ]) + (fileBody ? '<div class="hsx-list">' + fileBody + '</div>' : '<div class="empty">لا توجد أرصدة موجبة في ملف المديونات.</div>');
      } else {
        v.innerHTML = toolbar('أكبر المديونيات', 'الأرصدة غير متاحة في النسخة الحالية') +
          '<div class="note note-warn">إجمالي المديونية وترتيب العملاء غير متاحين بدون ملف .bak أو ملف مديونات.</div>';
      }
      current = 'debts'; activate('view-debts-x', 'أكبر المديونيات', 'الأرصدة من الملف أو غير متاحة بدون .bak'); reapply(); return;
    }
    var rows = debtRows();
    var noPay = rows.filter(function (r) { return !r.last; });
    var tot = rows.reduce(function (a, r) { return a + r.balance; }, 0);
    var top10 = rows.slice(0, 10).reduce(function (a, r) { return a + r.balance; }, 0);
    var body = rows.slice(0, 100).map(function (r, i) {
      return '<button type="button" class="hsx-card hsx-row" data-hsx-cust="' + esc(r.code) + '">' +
        '<div class="hsx-row-i">' + (i + 1) + '</div>' +
        '<div class="hsx-row-m"><div class="hsx-row-t">' + esc(r.name) + '</div>' +
        '<div class="hsx-row-s">كود ' + esc(r.code) + (r.last ? (' · آخر دفعة ' + esc(r.last)) : '') + '</div></div>' +
        '<div class="hsx-row-v">' + money(r.balance) + '</div></button>';
    }).join('');
    v.innerHTML = toolbar('أكبر المديونيات', 'ترتيب العملاء بالرصيد المستحق · ' + periodTitle()) +
      periodBar(PERIOD.to ? ('الرصيد «حتى ' + esc(PERIOD.to) + '» محسوب من الحركة.') : 'الأرصدة الحالية حتى آخر يوم في النسخة.') +
      kpiRow([
        { label: 'إجمالي المديونية', value: money(tot), cls: 'kpi-v-big', sub: esc(periodTitle()) },
        { label: 'أكبر 10 عملاء', value: money(top10) },
        { label: 'نسبتهم', value: (tot ? Math.round((top10 / tot) * 1000) / 10 + '%' : NA) },
        { label: 'عملاء عليهم رصيد', value: String(rows.length), sub: noPay.length + ' منهم مادفعوش ولا قرش (' + money(Math.round(noPay.reduce(function (a, r) { return a + r.balance; }, 0) * 100) / 100) + ')' }
      ]) +
      '<div class="hint" style="white-space:normal;margin:4px 0">إجمالي المديونية هنا = مجموع أرصدة كل العملاء الموجبة، نفس رقم شاشة العملاء بالقرش' + (PERIOD.to ? (' — مفلتر حتى ' + esc(PERIOD.to)) : ' — كل الفترة، مفيش فلتر') + '.</div>' +
      /* مفيش رسم بياني — أرقام وجداول بس. */
      (body ? '<div class="hsx-list">' + body + '</div>' : '<div class="empty">مفيش مديونيات.</div>');
    Array.prototype.forEach.call(v.querySelectorAll('[data-hsx-cust]'), function (b) { b.onclick = function () { openParty('customer', b.dataset.hsxCust); }; });
    wirePeriod(v, renderDebts);
    wireToolbar(v, 'أكبر المديونيات', 'إجمالي ' + money(tot) + ' · ' + periodTitle());
    current = 'debts';
    activate('view-debts-x', 'أكبر المديونيات', 'ترتيب العملاء بالرصيد');
    reapply();
  }


  /* ===================== فلتر الفترة الموحّد =====================
     فترة واحدة لكل الشاشات والتقارير: بتتغيّر من أي شاشة، بتفضل مع التنقل وبعد
     إعادة التحميل (محفوظة على الجهاز). الأرقام كلها بتتحسب منها، والأرصدة
     بتتحسب «رصيد حتى تاريخ» من الحركة نفسها (مدين − دائن) مش من رقم ثابت. */
  var PERIOD_KEY = 'hsx-period-v1';
  var PERIOD = { from: '', to: '', preset: 'all' };
  function pad2(n) { return ('0' + n).slice(-2); }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function periodLoad() {
    try {
      var o = JSON.parse(root.localStorage.getItem(PERIOD_KEY) || 'null');
      if (o && typeof o === 'object') {
        PERIOD.from = normDate(o.from || '');
        PERIOD.to = normDate(o.to || '');
        PERIOD.preset = String(o.preset || ((PERIOD.from || PERIOD.to) ? 'custom' : 'all'));
      }
    } catch (e) { }
    repFrom = PERIOD.from; repTo = PERIOD.to;
  }
  function periodSave() { try { root.localStorage.setItem(PERIOD_KEY, JSON.stringify(PERIOD)); } catch (e) { } }
  function periodIsAll() { return !PERIOD.from && !PERIOD.to; }
  function periodLabel() { return periodIsAll() ? 'كل الفترة' : ('من ' + (isoToDmy(PERIOD.from) || 'البداية') + ' إلى ' + (isoToDmy(PERIOD.to) || 'النهاردة')); }
  /* اسم الفترة زي ما هيظهر في العنوان والطباعة والواتساب */
  function periodTitle() { return periodIsAll() ? 'كل الفترة' : periodLabel(); }
  var PRESETS = [['month', 'الشهر ده'], ['prev', 'الشهر اللي فات'], ['q3', 'آخر 3 شهور'], ['year', 'السنة'], ['all', 'كل الفترة']];
  function presetRange(id) {
    var ref = refDay();
    var m = String(ref || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]);
    if (id === 'month') return { from: y + '-' + pad2(mo) + '-01', to: ref };
    if (id === 'prev') {
      var py = mo === 1 ? y - 1 : y, pm = mo === 1 ? 12 : mo - 1;
      var last = new Date(py, pm, 0).getDate();
      return { from: py + '-' + pad2(pm) + '-01', to: py + '-' + pad2(pm) + '-' + pad2(last) };
    }
    if (id === 'q3') { var d3 = new Date(y, mo - 1, 1); d3.setMonth(d3.getMonth() - 2); return { from: ymd(d3), to: ref }; }
    if (id === 'year') return { from: y + '-01-01', to: ref };
    return null;
  }
  /* الفترة قائمة اختيار واحدة — مش شريط تبويبات. */
  function periodChips() {
    var cur = PERIOD.preset || ((PERIOD.from || PERIOD.to) ? 'custom' : 'all');
    var known = false;
    var opts = PRESETS.map(function (p) {
      if (p[0] === cur) known = true;
      return '<option value="' + p[0] + '"' + (p[0] === cur ? ' selected' : '') + '>' + esc(p[1]) + '</option>';
    }).join('');
    if (!known) opts = '<option value="custom" selected>فترة مخصصة</option>' + opts;
    return '<select class="chip hsx-period-sel" id="hsxPeriodSel" aria-label="الفترة">' + opts + '</select>';
  }
  /* التواريخ بتتعرض وتتكتب يوم/شهر/سنة — مش تقويم أمريكي (mm/dd/yyyy) في واجهة عربية. */
  function isoToDmy(iso) { var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? (m[3] + '/' + m[2] + '/' + m[1]) : ''; }
  function dmyToIso(v) {
    var s = String(v || '').trim().replace(/[.\-]/g, '/');
    var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return m[3] + '-' + pad2(m[2]) + '-' + pad2(m[1]);
    var m2 = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
    if (m2) return m2[1] + '-' + pad2(m2[2]) + '-' + pad2(m2[3]);
    return '';
  }
  function periodBar(extra) {
    return '<div class="hsx-period">' +
      '<div class="hsx-period-chips">' + periodChips() + '</div>' +
      '<div class="hsx-period-dates">' +
      '<label>من <input type="text" inputmode="numeric" autocomplete="off" dir="ltr" id="hsxPerFrom" placeholder="يوم/شهر/سنة" value="' + esc(isoToDmy(PERIOD.from)) + '"></label>' +
      '<label>إلى <input type="text" inputmode="numeric" autocomplete="off" dir="ltr" id="hsxPerTo" placeholder="يوم/شهر/سنة" value="' + esc(isoToDmy(PERIOD.to)) + '"></label>' +
      '<span class="hsx-period-lbl">' + esc(periodTitle()) + '</span>' +
      '</div>' + (extra ? '<div class="hsx-period-note">' + extra + '</div>' : '') + '</div>';
  }
  function wirePeriod(host, rerender) {
    if (!host) return;
    var sel = host.querySelector('#hsxPeriodSel');
    if (sel) sel.onchange = function () {
      var id = sel.value;
      if (id === 'custom') return;
      if (id === 'all') { PERIOD.from = ''; PERIOD.to = ''; PERIOD.preset = 'all'; }
      else { var r = presetRange(id); if (!r) return; PERIOD.from = r.from; PERIOD.to = r.to; PERIOD.preset = id; }
      repFrom = PERIOD.from; repTo = PERIOD.to; periodSave(); rerender();
    };
    var f = host.querySelector('#hsxPerFrom'), t = host.querySelector('#hsxPerTo');
    if (f) f.onchange = function () { var v = dmyToIso(f.value); if (!v && String(f.value).trim()) { f.value = isoToDmy(PERIOD.from); toast('اكتب التاريخ يوم/شهر/سنة — مثال 09/12/2026', 'error'); return; } PERIOD.from = v; PERIOD.preset = 'custom'; repFrom = PERIOD.from; periodSave(); rerender(); };
    if (t) t.onchange = function () { var v = dmyToIso(t.value); if (!v && String(t.value).trim()) { t.value = isoToDmy(PERIOD.to); toast('اكتب التاريخ يوم/شهر/سنة — مثال 09/12/2026', 'error'); return; } PERIOD.to = v; PERIOD.preset = 'custom'; repTo = PERIOD.to; periodSave(); rerender(); };
  }

  /* ---------- الأرصدة حتى تاريخ: من الحركة، مرة واحدة لكل تاريخ ---------- */
  var __asOf = {}, __asOfBust = 0;
  /* مفتاح الكاش: أي تغيير في البيانات أو في قائمة الاستبعاد لازم يبطّله،
     وإلا الأرصدة بتفضل قديمة بعد التعديل. */
  var __asOfSigCache = null, __asOfRawCache = null, __asOfRawBust = -1;
  function asOfSig() {
    /* من غير نسخ مصفوفة الفواتير كل مرة (كان بيكلّف 10 آلاف صف في كل نداء).
       وبنقرا البيانات من المصدر مباشرة بدل D() — D() بتنادي deadApply في كل مرة،
       وده كان بيكلّف وقت كبير لأن المفتاح بيتحسب لكل عميل. */
    var d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || null;
    if (!d) return '0';
    var all = d.allInvoices || d.invoices || [], fut = d.futureInvoices || [];
    var n = all.length + fut.length;
    var firstRow = all[0] || fut[0] || null;
    var lastRow = (fut.length ? fut[fut.length - 1] : all[all.length - 1]) || null;
    var first = firstRow ? (firstRow.id || firstRow.date || '') : '';
    var last = lastRow ? (lastRow.id || lastRow.date || '') : '';
    /* قراءة localStorage بتتخزن لحد ما القائمة تتغيّر (__asOfBust) — كانت بتتقرأ لكل عميل. */
    var raw = __asOfRawCache;
    if (raw == null || __asOfRawBust !== __asOfBust) {
      try { raw = String(root.localStorage ? (root.localStorage.getItem(PURCH_EXCL_KEY) || '') : ''); } catch (e) { raw = ''; }
      __asOfRawCache = raw; __asOfRawBust = __asOfBust;
    }
    var c = __asOfSigCache;
    if (c && c.d === d && c.n === n && c.first === first && c.last === last && c.raw === raw && c.bust === __asOfBust) return c.sig;
    var sig = n + '|' + first + '|' + last + '|' + raw.length + '|' + raw.slice(0, 64) + '|' + raw.slice(-64) + '|' + __asOfBust;
    __asOfSigCache = { d: d, n: n, first: first, last: last, raw: raw, bust: __asOfBust, sig: sig };
    return sig;
  }
  function balancesAsOf(to) {
    to = normDate(to);
    if (!to) return null;
    var sig = asOfSig();
    if (__asOf.sig !== sig) { __asOf = { sig: sig }; }
    if (__asOf[to]) return __asOf[to];
    var cust = Object.create(null), sup = Object.create(null), hasOpenRow = Object.create(null), openSum = Object.create(null);
    invoices().forEach(function (v) {
      if (!v) return;
      var dt = normDate(v.date);
      if (dt && dt > to) return;
      var st = String(v.statement || '').trim();
      if (!(v.kind === 'sale' || v.kind === 'saleback' || st === 'رصيد سابق' || st === 'سداد نقدي')) return;
      var k = normCode(v.customer_code);
      if (!k) return;
      /* نفس شرط كارت العميل (custBalAsOf): صف «رصيد سابق» بقيمة صفر ميمنعش
         قراءة رصيد أول المدة من بطاقة العميل. */
      if (v.is_opening_row || st === 'رصيد سابق') { hasOpenRow[k] = 1; openSum[k] = (openSum[k] || 0) + (num(v.debtor) || 0); }
      var o = cust[k] || (cust[k] = { bal: 0, pay: '' });
      var dr = num(v.debtor), cr = num(v.creditor), tt = num(v.total);
      /* نفس منطق حساباتي: مدين بيزوّد اللي عليه، ودائن بيقلّله — والمرتجع
         في الباك دائن للعميل، فبيقلّله بنفس القاعدة من غير استثناء. */
      if (dr !== null) o.bal += dr;
      if (cr !== null) { o.bal -= cr; if (cr > 0.009 && dt && dt > o.pay) o.pay = dt; }
      if (tt !== null) { /* الرقم مقروء ومتحقق — مفيش تغيير في الرصيد من total */ }
      cust[k] = o;
    });
    if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.openingOf === 'function' && D()) {
      ((D() && D().customers) || []).forEach(function (c) {
        var kc = normCode(c && c.code);
        if (!kc) return;
        if (hasOpenRow[kc] && Math.abs(openSum[kc] || 0) >= 0.005) return;
        try {
          var op = root.HSBI_ACCOUNTS.openingOf(D(), kc);
          if (op && op.available) {
            var o0 = cust[kc] || (cust[kc] = { bal: 0, pay: '' });
            o0.bal += num(op.amount) || 0;
          }
        } catch (e) {}
      });
    }
    /* الموردين: نفس القاعدة من صفوف الشراء في نفس النسخة (دائن − مدين)،
       وصفوف «رصيد سابق» بتتحسب زي ما هي. */
    invoices().forEach(function (b) {
      if (!b) return;
      var kd = String(b.kind || '');
      var stb = String(b.statement || '').trim();
      if (!(kd === 'purchase' || kd === 'purchaseback' || kd === 'buy' || kd === 'payment' || stb === 'رصيد سابق' || stb === 'سداد نقدي')) return;
      var dtb = normDate(b.date);
      if (dtb && dtb > to) return;
      var kb = normCode(b.supplier_code);
      if (!kb) return;
      /* نفس استبعاد الشراء المطبَّق على إجمالي المشتريات لازم يطبَّق هنا كمان،
         وإلا الإجمالي يتغيّر ورصيد المورد يفضل قديم. */
      try { if (root.HSX_PURCH_EXCL && root.HSX_PURCH_EXCL.hit(b)) return; } catch (eX) {}
      var ob = sup[kb] || (sup[kb] = { bal: 0 });
      var crb = num(b.creditor), drb = num(b.debtor);
      /* المورد معاكس: دائن بيزوّد اللي علينا، ومدين (سداد أو مرتجع) بيقلّله. */
      if (crb !== null) ob.bal += crb;
      if (drb !== null) ob.bal -= drb;
      sup[kb] = ob;
    });
    var out = { cust: cust, sup: sup, to: to };
    __asOf[to] = out;
    return out;
  }
  /* رصيد العميل: الحالي لو «كل الفترة»، وإلا رصيد حتى آخر يوم في الفترة */
  /* رصيد العميل = Σ(مدين − دائن) على كل صفوفه في invoice_sale
     (بيع · مرتجع · رصيد افتتاحي · سداد نقدي) — نفس حسبة حساباتي. */
  /* قرار المستخدم: مفيش cutoff خفي — أي فاتورة بعد آخر يوم في النسخة داخلة في الرصيد. */
  function withFuture(code, base) {
    if (base == null) return base;
    var d = D() || {};
    var k = normCode(code);
    var delta = (d.futureInvoices || []).reduce(function (a, v) {
      if (normCode(v.customer_code) !== k) return a;
      var dr = num(v.debtor) || 0, cr = num(v.creditor) || 0;
      return a + dr - cr;
    }, 0);
    return Math.round((Number(base) + delta) * 100) / 100;
  }
  /* الدفعات والمرتجعات: حساباتي بيجمعهم في تقرير واحد — إحنا بنفصلهم ونعرض المجموع جنبهم. */
  function paySplit() {
    var d = D() || {};
    var paid = 0, paidCount = 0;
    var paySrc = (d.sourcePayments && d.sourcePayments.length) ? d.sourcePayments
      : ((d.allPayments && d.allPayments.length) ? d.allPayments : (d.payments || []).concat(d.futurePayments || []));
    paySrc.forEach(function (p) {
      var a = num(p && p.amount);
      if (a !== null && a > 0) { paid += a; paidCount++; }
    });
    var retsSale = 0, retsSaleCount = 0, retsBuy = 0, retsBuyCount = 0;
    var src = (d.sourceInvoices && d.sourceInvoices.length) ? d.sourceInvoices : invoices();
    (src || []).forEach(function (v) {
      if (!isReturnDoc(v)) return;
      var ki = docKind(v);
      if (ki.isBuy) { retsBuy += returnValue(v); retsBuyCount++; }
      else { retsSale += returnValue(v); retsSaleCount++; }
    });
    paid = Math.round(paid * 100) / 100;
    /* v188: الرقم المعتمد للدفعات هو رقم المحرك — نفس رقم شاشة الدفعات بالقرش. */
    try {
      var __lt2 = (root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last() || {}).totals || null;
      if (!__lt2) { try { __lt2 = (root.HSX && root.HSX._totals) ? root.HSX._totals() : null; } catch (eLT2) { __lt2 = null; } }
      if (__lt2 && __lt2.payments != null) { paid = __lt2.payments; paidCount = (__lt2.paymentsN != null ? __lt2.paymentsN : paidCount); }
    } catch (ePS) {}
    retsSale = Math.round(retsSale * 100) / 100; retsBuy = Math.round(retsBuy * 100) / 100;
    return {
      paid: paid, paidCount: paidCount,
      retsSale: retsSale, retsSaleCount: retsSaleCount,
      retsBuy: retsBuy, retsBuyCount: retsBuyCount,
      /* القديم: مجموع المرتجعات بكل أنواعها — بيتعرض بس مفصول */
      rets: Math.round((retsSale + retsBuy) * 100) / 100, retsCount: retsSaleCount + retsBuyCount,
      total: Math.round((paid + retsSale) * 100) / 100
    };
  }
  function custNameOf(code) {
    var d = D() || {}, k = normCode(code), nm = '';
    (d.customers || []).forEach(function (c) { if (!nm && normCode(c.code) === k) nm = String(c.name || ''); });
    (d.suppliers || []).forEach(function (c) { if (!nm && normCode(c.code) === k) nm = String(c.name || ''); });
    return nm;
  }
  /* مجموع المرتجعات لطرف واحد — من إجمالي المستند (المرتجع مالهوش مدين، قيمته في الدائن/الإجمالي). */
  /* v172: kind اختياري — كود 75 مثلًا مورد وعميل في نفس الوقت، وكان مجموع المرتجعات
     في كشف المورد بيجيب مرتجعات العميل اللي بكوده. لو الكشف مورد نفلتر على مرتجعات الشراء بس. */
  function partyRetSum(code, kind) {
    var k = normCode(code), d = D() || {}, sum = 0;
    var isSup = String(kind || '') === 'sup' || String(kind || '') === 'supplier';
    var src = (d.sourceInvoices && d.sourceInvoices.length) ? d.sourceInvoices : invoices();
    (src || []).forEach(function (v) {
      if (!isReturnDoc(v)) return;
      if (isSup) { if (normCode(v.supplier_code) !== k) return; }
      else if (normCode(v.customer_code) !== k && normCode(v.supplier_code) !== k) return;
      sum += returnValue(v);
    });
    return Math.round(sum * 100) / 100;
  }
  function custMoves(code) {
    var k = normCode(code);
    var d = D() || {};
    var all = (d.sourceInvoices && d.sourceInvoices.length) ? d.sourceInvoices : invoices();
    return all.filter(function (v) { return v && normCode(v.customer_code) === k; });
  }
  /* v266: كاش رصيد العميل لجولة الرسم الواحدة. قبل كده كل صف كان بينادي
     HSBI_ACCOUNTS.statement اللي بيمسح كل الفواتير — 900 عميل × 10 آلاف فاتورة
     = تجميد 9 ثواني على موبايل بطيء عند فتح شاشة العملاء. الكاش بيتصفّر لوحده
     أول ما بيانات النسخة تتغير (D() بتبقى كائن تاني). */
  var __balMemo = Object.create(null), __balMemoData = null;
  function custBalAsOf(c, to) {
    try {
      var __dd = D();
      if (__balMemoData !== __dd) { __balMemoData = __dd; __balMemo = Object.create(null); }
      var __mk = String(c && c.code) + '|' + String(to || (typeof PERIOD !== 'undefined' && PERIOD.to) || '');
      if (Object.prototype.hasOwnProperty.call(__balMemo, __mk)) return __balMemo[__mk];
      var __v = __custBalAsOfRaw(c, to);
      __balMemo[__mk] = __v;
      return __v;
    } catch (eMemo) { return __custBalAsOfRaw(c, to); }
  }
  function __custBalAsOfRaw(c, to) {
    /* v188: كشف الحساب يقرا نفس رقم البطاقة — لو ملف المديونات مرفوع والعميل منه،
       الرصيد هو رقم الملف بالحرف (مش حساب تاني من حركة الباك). */
    try {
      var __dl = srcFileRows('debts');
      if (__dl && __dl.length) {
        var __cc = (D() || {}).customers || [];
        var __k = normCode(c && c.code);
        for (var __i = 0; __i < __cc.length; __i++) {
          var __x = __cc[__i];
          if (__x && normCode(__x.code) === __k && (__x.balance_source === 'debts' || __x.balance_source === 'files_derived') && __x.balance != null && isFinite(Number(__x.balance))) {
            return Math.round(Number(__x.balance) * 100) / 100;
          }
        }
      }
    } catch (eDb) {}
    var lim = to || PERIOD.to || '';
    /* Use the shared account statement for every card fallback. A second local
       sum drifted from the statement when invoice rows had special credit fields. */
    try {
      var __D = D();
      var __account = root.HSBI_ACCOUNTS;
      if (__D && __account && typeof __account.statement === 'function') {
        var __statement = __account.statement(__D, c.code, '', lim);
        if (__statement && __statement.valid) {
          /* v266: لو الكشف فيه حركة بتاريخ تالف، closing بيبقى null — قبل كده كانت
             البطاقة تقول «غير متاح» والكشف يعرض رقم. بنعرض نفس الرصيد الجاري مع
             علامة إن فيه حركة ناقصة (ممنوع «غير متاح» وفيه رقم، وممنوع صفر كاذب). */
          if (__statement.closing == null || !isFinite(Number(__statement.closing))) {
            if (__statement.closingRaw != null && isFinite(Number(__statement.closingRaw))) {
              try { if (c && typeof c === 'object') { c.balance_incomplete = true; c.balance_reason = 'فيه حركة بتاريخ غير صالح مش محسوبة'; } } catch (eBI) {}
              return Math.round(Number(__statement.closingRaw) * 100) / 100;
            }
            return null;
          }
          return Math.round(Number(__statement.closing) * 100) / 100;
        }
      }
    } catch (eStatement) {}
    var deb = 0, cre = 0, openRows = 0, openVal = 0;
    custMoves(c.code).forEach(function (v) {
      var d = normDate(v.date);
      if (lim && d && d > lim) return;
      var dr = num(v.debtor) || 0;
      var cr = num(v.creditor) || 0;
      if (v.is_opening_row || String(v.statement || '').trim() === 'رصيد سابق') { openRows++; openVal += dr; }
      deb += dr; cre += cr;
    });
    /* صف «رصيد سابق» لو قيمته صفر (بيحصل كتير) ميمنعش قراءة رصيد أول المدة
       من بطاقة العميل نفسها — قبل كده كان رصيد العميل يطلع ناقص. */
    if (!openRows || Math.abs(openVal) < 0.005) {
      var op = null;
      try {
        if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.openingOf === 'function' && D()) {
          var o = root.HSBI_ACCOUNTS.openingOf(D(), normCode(c.code));
          if (o && o.available) op = num(o.amount);
        }
      } catch (e) {}
      if (op != null) deb += op;
    }
    return Math.round((deb - cre) * 100) / 100;
  }
  function custBal(c, knownReconcile) {
    /* ملف المديونات هو المرجع للعميل المطابق، وملفات الحركة تكمل غير الموجود فيه. */
    if (c && (c.balance_source === 'debts' || c.balance_source === 'files_derived') && c.balance != null && isFinite(Number(c.balance))) {
      return Math.round(Number(c.balance) * 100) / 100;
    }
    /* الاسم الملتبس لا يبرر توزيع رصيد الإكسل على كود واحد. نستخدم رصيد الباك
       لكل كود من الأكواد المرشحة كقيمة BAK-only، ونترك صف الإكسل منفصلًا وغير منسوب. */
    try {
      var __df = srcFileRows('debts');
      if (__df && __df.length && c && c.balance_source === 'bak') {
        var __rc = knownReconcile || reconcileNow(), __amb = (__rc && __rc.ambiguous) || [], __code = normCode(c.code);
        var __isAmbiguousCode = __amb.some(function (r) { return (r.codes || []).some(function (x) { return normCode(x) === __code; }); });
        if (__isAmbiguousCode && c.balance != null && isFinite(Number(c.balance))) return Math.round(Number(c.balance) * 100) / 100;
      }
      if (__df && __df.length) return null;
    } catch (eDbt) {}
    return custBalAsOf(c, PERIOD.to || '');
  }
  function supBal(x) {
    var cur = num(x.balance);
    if (!PERIOD.to) return cur;
    var m = balancesAsOf(PERIOD.to).sup[normCode(x.code)];
    return Math.round(((m ? m.bal : 0)) * 100) / 100;
  }
  function custLastPay(code) {
    if (!PERIOD.to) return '';
    var m = balancesAsOf(PERIOD.to).cust[normCode(code)];
    return (m && m.pay) || '';
  }

  /* ---------- الوضع الفاتح بألوان قائمة الأسعار (كحلي · أحمر · أزرق فاتح) ---------- */
  var THEME_KEY = 'hsx-theme-v1';
  function themeInit() {
    try {
      var t = root.localStorage.getItem(THEME_KEY);
      if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    } catch (e) { }
  }
  function themeNow() { return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function themeToggle() {
    var next = themeNow() === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    try { root.localStorage.setItem(THEME_KEY, next); } catch (e) { }
    updateThemeBtn();
  }
  function updateThemeBtn() {
    var b = $('hsxThemeBtn');
    if (!b) return;
    var light = themeNow() === 'light';
    var label = light ? 'الوضع الغامق' : 'الوضع الفاتح';
    b.innerHTML = ico(light ? 'moon' : 'sun');
    b.setAttribute('aria-label', label);
    b.title = label;
    ensureLucide();
  }
  function installThemeBtn() {
    if ($('hsxThemeBtn')) return;
    var host = document.querySelector('.topbar-end');
    if (!host) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'hsxThemeBtn'; b.className = 'icon-btn';
    var themeLabel = themeNow() === 'light' ? 'الوضع الغامق' : 'الوضع الفاتح';
    b.setAttribute('aria-label', themeLabel);
    b.title = themeLabel;
    b.innerHTML = ico(themeNow() === 'light' ? 'moon' : 'sun');
    b.onclick = themeToggle;
    ensureLucide();
    host.insertBefore(b, host.firstChild);
  }

  /* ---------- كروت KPI الكبيرة (٣–٤ في أعلى كل شاشة) ---------- */
  /* ===== لوحة التحليل في الرئيسية: أربع أرقام كبيرة، كل واحد بيفتح تفاصيله ===== */
  function homeDashStats() {
    var out = { up: 0, upAvg: 0, losing: 0, debtUp: 0, short: 0, ready: false };
    try {
      var invs = invoices() || [];
      /* ١) أسعار شراء زادت: آخر سعر مقابل اللي قبله لنفس الصنف والوحدة */
      var hist = {};
      invs.forEach(function (v) {
        if (String(v.kind) !== 'purchase' || isReturnDoc(v)) return;
        var d = normDate(v.date) || '';
        (v.lines || []).forEach(function (l) {
          var code = normCode(l.item_code), pr = num(l.price);
          if (!code || pr === null || pr <= 0) return;
          var k = code + '|' + (String(l.unit || '').trim() || NA);
          (hist[k] || (hist[k] = [])).push({ d: d, p: pr });
        });
      });
      var upN = 0, upSum = 0, upComparable = 0;
      Object.keys(hist).forEach(function (k) {
        var arr = hist[k].sort(function (a, b) { return String(a.d).localeCompare(String(b.d)); });
        if (arr.length < 2) return;
        upComparable++;
        var last = arr[arr.length - 1].p, prev = arr[arr.length - 2].p;
        if (last > prev + 0.009) { upN++; upSum += ((last - prev) / prev) * 100; }
      });
      out.up = upComparable ? upN : null;
      out.upAvg = upN ? Math.round((upSum / upN) * 10) / 10 : (upComparable ? 0 : null);
      out.upReason = !Object.keys(hist).length
        ? 'السبب: فواتير الشراء وأسعارها غير متاحة.'
        : 'السبب: يلزم وجود سعرين لنفس الصنف والوحدة للمقارنة.';
      /* ٢) أصناف بتخسر: سعر البيع ≤ آخر سعر شراء */
      var sale = priceListRows('sale'), buy = {};
      priceListRows('buy').forEach(function (r) { buy[normCode(r.code) + '|' + String(r.unit || '')] = r.unitPrice; });
      var losing = 0;
      sale.forEach(function (r) {
        if (r.unitPrice == null) return;
        var b = buy[normCode(r.code) + '|' + String(r.unit || '')];
        if (b == null) { var k2 = Object.keys(buy).filter(function (kk) { return kk.indexOf(normCode(r.code) + '|') === 0; })[0]; if (k2) b = buy[k2]; }
        if (b != null && b > 0 && r.unitPrice <= b + 0.009) losing++;
      });
      out.losing = losing;
      /* ٣) عملاء مديونيتهم زادت في آخر ٣٠ يوم */
      var today = PERIOD.to || refDay();
      var d30 = (function () { try { var t = new Date(today + 'T00:00:00'); t.setDate(t.getDate() - 30); return t.toISOString().slice(0, 10); } catch (e) { return ''; } })();
      var up = 0;
      ((D() || {}).customers || []).forEach(function (c) {
        var now = custBalAsOf({ code: c.code }, today), before = d30 ? custBalAsOf({ code: c.code }, d30) : now;
        if (now != null && before != null && now - before > 0.009) up++;
      });
      out.debtUp = (D() && (D().customers || []).length && (invs.length || ((D().openings || []).length)) ? up : null);
      out.debtUpReason = out.debtUp == null ? 'السبب: بيانات العملاء والحركات اللازمة لمقارنة آخر 30 يوم غير متاحة.' : '';
      /* ٤) أصناف ناقصة/سالب */
      var rows = stockRowsAll() || [];
      /* مفيش ملف جرد/مخزن مرفوع = الرقم مش معروف، مش صفر */
      out.short = rows.length ? rows.filter(function (r) { var q = num(r.bal != null ? r.bal : (r.balance != null ? r.balance : r.qty)); return q != null && q <= 0; }).length : (function () {
        /* مفيش ملف جرد: نعدّ من بطاقات الأصناف نفسها (رصيد صفر أو أقل). */
        var its = (D() || {}).items || [], n = 0;
        its.forEach(function (it) { var q = num(it.qty); if (q != null && q <= 0) n++; });
        return its.length ? n : null;
      })();
      out.neg = rows.length ? rows.filter(function (r) { var q = num(r.bal != null ? r.bal : (r.balance != null ? r.balance : r.qty)); return q != null && q < -0.0005; }).length : null;
      try {
        var tt = (root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last()) || {};
        var t2 = tt.totals || {};
        var __salesRows = srcFileRows('sales') || [];
        out.salesSource = '';
        if (__salesRows.length) {
          var __salesFileAgg = repFileAgg().all;
          out.salesTotal = Number(__salesFileAgg.sales);
          out.invCount = Number(__salesFileAgg.invoices) || __salesRows.length;
          out.salesSource = 'salesFile';
        } else if (hasBakLedgerData() && t2.sales != null && isFinite(Number(t2.sales))) {
          out.salesTotal = Number(t2.sales);
          out.invCount = Number(t2.salesN || t2.invoicesCount) || 0;
          out.salesSource = 'bak';
        } else {
          out.salesTotal = null;
          out.invCount = 0;
        }
        if (!out.invCount) {
          var n = 0; (D().invoices || []).forEach(function (v) { if (v && String(v.kind || 'sale') === 'sale') n++; });
          out.invCount = n;
        }
        var allRows = stockRowsAll() || [];
        var staleRows = allRows.filter(function (r) { return !r.notInFile; });
        var staleHasCompleteOut = staleRows.length > 0 && staleRows.every(function (r) {
          return num(r.outQ != null ? r.outQ : r.out) != null;
        });
        out.stale = staleHasCompleteOut ? staleRows.filter(function (r) {
          return num(r.outQ != null ? r.outQ : r.out) === 0;
        }).length : null;
        out.staleReason = staleHasCompleteOut ? '' : 'السبب: ملف المخزون لا يحتوي على كمية الصادر لكل الأصناف.';
      } catch (e) { }
      out.ready = true;
    } catch (e) { out.err = String(e && e.message || e); }
    return out;
  }
  function homeDash(container) {
    if (!container) return;
    var old = container.querySelector('.hs-dash');
    if (old) old.remove();
    var st = homeDashStats();
    var ct = null, led = null;
    try { ct = root.HSX && root.HSX._custTotals ? root.HSX._custTotals() : null; } catch (eCt) {}
    try { led = root.HSX && root.HSX._totals ? root.HSX._totals() : null; } catch (eLed) {}
    var custNetKnown = !!(ct && ct.net != null && ct.positive != null && ct.negative != null);
    var netSalesKnown = !!(st.salesTotal != null && led && led.returns != null);
    var netSales = netSalesKnown ? Math.round((Number(st.salesTotal) - Number(led.returns)) * 100) / 100 : null;
    var cards = [
      { n: st.salesTotal == null ? 'غير متاح' : money(st.salesTotal), t: 'إجمالي المبيعات قبل المرتجعات', s: st.salesTotal == null ? 'السبب: محتاج ملف المبيعات أو .bak' : (st.invCount.toLocaleString('en-US') + ' فاتورة' + (st.salesSource === 'salesFile' ? ' · من ملف المبيعات' : ' · من ملف .bak')), go: 'sales', cls: 'up' },
      { n: netSalesKnown ? money(netSales) : 'غير متاح', t: 'صافي بعد المرتجعات', s: netSalesKnown ? ('\u2066' + money(st.salesTotal) + ' − ' + money(led.returns) + ' = ' + money(netSales) + '\u2069') : 'السبب: إجمالي المبيعات أو المرتجعات غير متاح', go: 'sales', cls: 'up' },
      { n: st.up == null ? 'غير متاح' : st.up, t: 'أسعار شراء زادت', s: st.up == null ? st.upReason : (st.upAvg ? ('متوسط الزيادة ' + st.upAvg + '%') : 'من آخر فاتورتين'), go: 'prices', cls: 'up' },
      { n: st.stale == null ? 'غير متاح' : st.stale, t: 'أصناف راكدة', s: st.stale == null ? st.staleReason : 'صادر = 0 · من ملف المخزون', go: 'stock', cls: 'warn' },
      { n: st.debtUp == null ? 'غير متاح' : st.debtUp, t: 'مديونيتهم زادت', s: st.debtUp == null ? st.debtUpReason : 'آخر ٣٠ يوم', go: 'customers', cls: 'warn' },
      { n: custNetKnown ? money(ct.net) : 'غير متاح', t: 'صافي مديونية العملاء', s: custNetKnown ? ('\u2066' + money(ct.positive) + ' − ' + money(Math.abs(ct.negative)) + ' = ' + money(ct.net) + '\u2069 · ' + ct.count + ' عميل' + (ct.unknown ? ' · جزئي' : '')) : 'السبب: رصيد العملاء غير مكتمل أو غير متاح', go: 'customers', cls: 'warn' },
      { n: st.short, t: 'أصناف ناقصة / سالبة', s: st.short == null ? 'ارفع ملف الجرد' : ('سالب: ' + (st.neg || 0) + ' · من ملف المخزون'), go: 'stock', cls: 'bad' }
    ];
    var html = '<div class="hs-dash">' + cards.map(function (c) {
      return '<button type="button" class="hs-dash-card hs-dash-' + c.cls + '" data-hs-dash="' + c.go + '">' +
        '<b>' + (c.n == null ? 'مش محسوب' : String(c.n)) + '</b><span>' + esc(c.t) + '</span><i>' + esc(c.s) + '</i></button>';
    }).join('') + '</div>';
    var box = document.createElement('div');
    box.innerHTML = html;
    container.insertBefore(box.firstChild, container.firstChild);
    Array.prototype.forEach.call(container.querySelectorAll('[data-hs-dash]'), function (b) {
      b.onclick = function () { try { focusGo(b.getAttribute('data-hs-dash')); } catch (e) {} };
    });
  }
  function installHomeDash() {
    var A = root.HSAI_ASSIST;
    if (!A || typeof A.mountHome !== 'function' || A.__hsxDash) return;
    var orig = A.mountHome;
    A.mountHome = function (c) { var r = orig.apply(A, arguments); try { homeDash(c); } catch (e) {} return r; };
    A.__hsxDash = true;
  }
  function kpiRow(cards) {
    return '<div class="kpi-big">' + cards.map(function (c) {
      return '<div class="kpi-big-c">' +
        '<span class="kpi-l">' + esc(c.label) + '</span>' +
        '<b class="kpi-v ' + (c.cls || '') + '">' + c.value + '</b>' +
        (c.sub ? '<span class="kpi-s">' + c.sub + '</span>' : '') +
        '</div>';
    }).join('') + '</div>';
  }

  /* ===== مكتبات مفتوحة المصدر (vendored جوه الريبو — مش CDN) =====
     بتتحمّل عند الحاجة، ولو أي واحدة فشلت المنصة بتكمل بالعرض القديم. */
  var __vendor = {};
  function loadCss(href) {
    if (document.querySelector('link[href="' + href + '"]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
  }
  function loadJs(src) {
    if (__vendor[src]) return __vendor[src];
    __vendor[src] = new Promise(function (ok) {
      var sc = document.createElement('script'); sc.src = src; sc.async = true;
      sc.onload = function () { ok(true); }; sc.onerror = function () { ok(false); };
      document.head.appendChild(sc);
    });
    return __vendor[src];
  }
  function vendorBase() { return 'vendor/'; }
  /* v233: تحميل بعد أول رسم — يخفّض أول عرض من غير ما يشيل حاجة من الشاشة. */
  function afterPaint(fn) {
    try {
      if (root.requestIdleCallback) { root.requestIdleCallback(function () { try { fn(); } catch (e) { } }, { timeout: 900 }); return; }
    } catch (e) { }
    setTimeout(function () { try { fn(); } catch (e) { } }, 350);
  }
  /* Zod (MIT · vendored): بيتحمّل بعد أول رسم بدل ما يعطّل التحميل — التحقق نفسه زي ما هو. */
  var __zodPromise = null;
  function ensureZod() {
    if (root.Zod) return Promise.resolve(root.Zod);
    if (__zodPromise) return __zodPromise;
    __zodPromise = loadJs(vendorBase() + 'zod.umd.js').then(function (ok) { return (ok && root.Zod) ? root.Zod : null; }).catch(function () { return null; });
    return __zodPromise;
  }
  /* Lucide أيقونات SVG (ISC · vendored) — بدل الإيموجي في الأزرار والشريط. */
  var __lucideReady = false;
  function ico(name, cls) { return '<i data-lucide="' + name + '" class="ico' + (cls ? ' ' + cls : '') + '" aria-hidden="true"></i>'; }
  /* v234: الأيقونات بقت SVG مضمّنة (hsx-icons.js · ٣ ك.ب) بدل مكتبة ٣٥٠ ك.ب.
     نفس markup اللي lucide كان بيرسمه بالحرف، وأي اسم مش موجود بيكمّل بالمكتبة. */
  var __libNeeded = false;
  function paintIcons() {
    var list = document.querySelectorAll('i[data-lucide]');
    if (!list.length) return;
    for (var i = 0; i < list.length; i++) {
      var el = list[i], n = el.getAttribute('data-lucide');
      var svg = (root.HSX_ICONS || {})[n];
      if (!svg) { __libNeeded = true; continue; }
      var extra = String(el.getAttribute('class') || '').replace(/\bico\b/g, '').replace(/\s+/g, ' ').trim();
      var html = svg.replace('class="lucide lucide-' + n + '"', 'class="lucide lucide-' + n + ' ico' + (extra ? ' ' + extra : '') + '"');
      try {
        var box = document.createElement('div');
        box.innerHTML = html;
        var node = box.firstChild;
        if (node && el.parentNode) el.parentNode.replaceChild(node, el);
      } catch (e) { }
    }
    if (__libNeeded) loadLibOnce();
  }
  var __libLoading = false;
  function loadLibOnce() {
    if (__libLoading || root.__lucideLib) return;
    __libLoading = true;
    loadJs(vendorBase() + 'lucide.min.js').then(function (ok) {
      if (!ok || !root.lucide || !root.lucide.createIcons) { __libLoading = false; return; }
      root.__lucideLib = true;
      try { root.lucide.createIcons({ attrs: { 'stroke-width': 2 } }); } catch (e) { }
    });
  }
  function ensureExcel() { return loadJs(vendorBase() + 'exceljs.min.js').then(function (ok) { return !!(ok && root.ExcelJS); }); }
  /* تصدير xlsx حقيقي لأي جدول — عشان أي زرار مكتوب عليه «Excel» يطلع ملف إكسل فعلًا مش CSV. */
  function xlsxDownload(opts) {
    opts = opts || {};
    /* (شيل بلوك قراءة إكسل كان متلزق هنا بالغلط وبينادي name/file مش موجودين) */

    return ensureExcel().then(function (ok) {
      if (!ok || !root.ExcelJS) return false;
      var wb = new root.ExcelJS.Workbook();
      var ws = wb.addWorksheet(String(opts.title || 'تقرير').slice(0, 28), { views: [{ rightToLeft: true }] });
      if (opts.headers && opts.headers.length) { var hr = ws.addRow(opts.headers); hr.font = { bold: true }; }
      (opts.rows || []).forEach(function (r) { ws.addRow(r); });
      return wb.xlsx.writeBuffer().then(function (buf) {
        var blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = opts.file || 'report.xlsx';
        document.body.appendChild(a); a.click();
        setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) {} }, 1500);
        return true;
      });
    }).catch(function () { return false; });
  }
  /* تصدير Excel حقيقي: الأرقام خلايا أرقام، والنصوص نصوص، والاتجاه من اليمين. */
  function repXlsx(rep) {
    ensureExcel().then(function (ok) {
      if (!ok || !root.ExcelJS) { toast('مكتبة Excel ماتحمّلتش — بنصدّر CSV', 'warn'); repCsv(rep); return; }
      try {
        var wb = new root.ExcelJS.Workbook();
        wb.creator = companyName();
        var ws = wb.addWorksheet((rep.title || 'تقرير').slice(0, 30), { views: [{ rightToLeft: true }] });
        var head = ws.addRow(['الفترة', periodTitle(), refDay()]);
        head.font = { bold: true };
        ws.addRow([]);
        var cols = rep.cols || [];
        var hr = ws.addRow(cols);
        hr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        hr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF16324F' } };
        hr.alignment = { horizontal: 'center' };
        (rep.rows || []).forEach(function (r) {
          ws.addRow(r.map(function (c) {
            if (c && typeof c === 'object' && 'v' in c) return (c.t === 'text' || c.v == null) ? String(c.v == null ? '' : c.v) : Number(c.v);
            return c;
          }));
        });
        if (rep.total) {
          var tr = ws.addRow(rep.total.map(function (c) {
            if (c && typeof c === 'object' && 'v' in c) return (c.t === 'text' || c.v == null) ? String(c.v == null ? '' : c.v) : Number(c.v);
            return c;
          }));
          tr.font = { bold: true };
          tr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCE9F7' } };
        }
        ws.columns.forEach(function (col, i) { col.width = i === 1 ? 30 : 16; });
        wb.xlsx.writeBuffer().then(function (buf) {
          var blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = (rep.title || 'report').replace(/\s+/g, '-') + '-' + (repFrom || 'all') + '_' + (repTo || 'all') + '.xlsx';
          document.body.appendChild(a); a.click();
          setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
          toast('اتنزّل ملف Excel (.xlsx)');
        });
      } catch (e) { toast('Excel فشل — بنصدّر CSV', 'warn'); repCsv(rep); }
    });
  }
  /* PDF حقيقي: بنصوّر نفس HTML الطباعة بالـbrowser (html2canvas) وبعدين نحطه
     في jsPDF — عشان العربي يطلع متصل وزي الشاشة بالحرف. */
  function ensurePdfLibs() {
    return loadJs(vendorBase() + 'html2canvas.min.js').then(function (a) {
      return loadJs(vendorBase() + 'jspdf.umd.min.js').then(function (b) { return !!(a && b); });
    });
  }
  function pdfFromHtml(html, filename, cb) {
    ensurePdfLibs().then(function (ok) {
      if (!ok || !root.html2canvas || !(root.jspdf && root.jspdf.jsPDF)) { toast('مكتبة PDF ماتحمّلتش — استخدم الطباعة', 'warn'); if (cb) cb(false); return; }
      var host = document.createElement('div');
      host.setAttribute('style', 'position:fixed;top:0;left:-10000px;width:820px;background:#fff;padding:16px;z-index:-1');
      host.innerHTML = html;
      document.body.appendChild(host);
      setTimeout(function () {
        root.html2canvas(host, { backgroundColor: '#ffffff', scale: 2, useCORS: true }).then(function (canvas) {
          try {
            var J = root.jspdf.jsPDF;
            var pdf = new J({ orientation: 'p', unit: 'mm', format: 'a4' });
            var pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
            var imgW = pw, imgH = canvas.height * (pw / canvas.width);
            var data = canvas.toDataURL('image/jpeg', 0.92);
            var left = imgH, pos = 0;
            pdf.addImage(data, 'JPEG', 0, 0, imgW, imgH);
            left -= ph;
            while (left > 0) {
              pos -= ph;
              pdf.addPage();
              pdf.addImage(data, 'JPEG', 0, pos, imgW, imgH);
              left -= ph;
            }
            pdf.save(filename || 'document.pdf');
            toast('اتنزّل PDF');
            if (cb) cb(true);
          } catch (e) { toast('PDF فشل', 'error'); if (cb) cb(false); }
          if (host.parentNode) host.parentNode.removeChild(host);
        }).catch(function () { toast('PDF فشل', 'error'); if (host.parentNode) host.parentNode.removeChild(host); if (cb) cb(false); });
      }, 400);
    });
  }
  function pdfReport(rep) {
    var box = document.querySelector('#hsxRepPdfHost');
    var html = '<div dir="rtl" style="font-family:Cairo,Tahoma,Arial,sans-serif;color:#111;background:#fff">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #16324f;padding-bottom:8px;margin-bottom:12px">' +
      '<div><img src="' + logoUrl() + '" style="width:70px;height:auto;display:block;margin-bottom:6px"><h1 style="font-size:18px;margin:0">' + esc(companyName()) + '</h1>' +
      '<div style="font-size:12px;color:#444">' + esc(rep.title) + ' · ' + esc(periodTitle()) + '</div></div>' +
      '<div style="font-size:12px;color:#444">' + esc(refDay()) + '</div></div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' +
      (rep.cols || []).map(function (c) { return '<th style="border:1px solid #cbd5e1;background:#16324f;color:#fff;padding:5px;text-align:right">' + esc(c) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + (rep.rows || []).map(function (r) {
        return '<tr>' + r.map(function (c, i) { return '<td style="border:1px solid #cbd5e1;padding:5px;text-align:right' + (i > 1 ? ';font-variant-numeric:tabular-nums' : '') + '">' + cellText(c) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody>' +
      (rep.total ? '<tfoot><tr>' + rep.total.map(function (c) { return '<td style="border:1px solid #cbd5e1;padding:5px;text-align:right;font-weight:800;background:#e8f0fa">' + cellText(c) + '</td>'; }).join('') + '</tr></tfoot>' : '') +
      '</table><div style="margin-top:10px;font-size:11px;color:#475569">' + esc((rep.rows || []).length + ' صف · ' + (rep.note || '')) + '</div></div>';
    pdfFromHtml(html, (rep.title || 'report').replace(/\s+/g, '-') + '.pdf');
  }
  /* Zod (MIT · vendored): تحقق من شكل الملف قبل ما يتحمّل — ملف ناقص أو نوعه غلط
     بيترفض برسالة واضحة بدل ما يعدّي ويعطي أرقام غلط. */
  function validateRaw(raw) {
    var Z = root.Zod && (root.Zod.z || root.Zod);
    if (!Z || typeof Z.object !== 'function') return { ok: true, skipped: true };
    try {
      var anyN = Z.union([Z.number(), Z.string(), Z.null()]).optional();
      var inv = Z.object({
        number: Z.union([Z.string(), Z.number()]).optional(),
        date: Z.any().optional(),
        kind: Z.any().optional(),
        debtor: anyN,
        creditor: anyN,
        total: anyN
      }).passthrough();
      var schema = Z.object({
        /* v257: سقف للصفوف — ملف متعمّد بمصفوفة ضخمة مش هيقدر يعلّق التحقق. */
        customers: Z.array(Z.object({ code: Z.any(), name: Z.any() }).passthrough()).max(20000).optional(),
        suppliers: Z.array(Z.any()).max(20000).optional(),
        items: Z.array(Z.any()).max(50000).optional(),
        invoices: Z.array(inv).max(300000).optional()
      }).passthrough();
      var r = schema.safeParse(raw || {});
      if (r.success) {
        var rw = raw || {};
        var problems = [];
        if (!Array.isArray(rw.invoices) || !rw.invoices.length) problems.push('جدول الفواتير فاضي أو مش موجود');
        if (!Array.isArray(rw.customers) || !rw.customers.length) problems.push('جدول العملاء فاضي أو مش موجود');
        if (problems.length) return { ok: false, issues: problems, count: problems.length };
        return { ok: true };
      }
      var issues = (r.error.issues || []).slice(0, 5).map(function (i) {
        return (i.path || []).join('.') + ' — ' + i.message;
      });
      return { ok: false, issues: issues, count: (r.error.issues || []).length };
    } catch (e) { return { ok: true, skipped: true }; }
  }
  function ensurePapa() { return loadJs(vendorBase() + 'papaparse.min.js').then(function (ok) { return !!(ok && root.Papa); }); }
  var __lucideStarted = false;
  function ensureLucide() {
    /* مفيش تحميل شبكة هنا خلاص — الرسم من المجموعة المضمّنة، والمكتبة بس لو اسم ناقص. */
    paintIcons();
    try { root.HSX_ICON_REPAINT = paintIcons; } catch (e) { }
    /* v235: المراقب بيتثبت بعد تحميل الصفحة — تثبيته في وقت الرسم الأول كان بيعمل
       مسح كامل للـDOM مع كل تغيير، وده اللي أخّر أول رسم في v234. */
    if (!__lucideWatch) {
      __lucideWatch = true;
      var __installWatch = function () {
        try {
          var t = null;
          new MutationObserver(function () {
            if (t) return; t = setTimeout(function () { t = null; paintIcons(); }, 200);
          }).observe(document.body, { childList: true, subtree: true });
        } catch (e) { }
      };
      try {
        if (document.readyState === 'complete') setTimeout(__installWatch, 400);
        else root.addEventListener('load', function () { setTimeout(__installWatch, 400); });
      } catch (e) { setTimeout(__installWatch, 400); }
    }
  }
  var __lucideWatch = false;
  /* الرسوم على Chart.js (MIT · vendored) — ECharts اتشالت لأن ملفها ١ ميجا
     ومش بتترفع على GitHub. */
  function ensureCharts() {
    return loadJs(vendorBase() + 'chart.umd.min.js').then(function (okLib) { return okLib && root.Chart ? true : false; });
  }
  function chartInto(el, cfg) {
    if (!el) return;
    ensureCharts().then(function (okLib) {
      if (!okLib) { el.innerHTML = '<div class="hint">الرسم محتاج مكتبة رسوم — مش محمّلة.</div>'; return; }
      try { if (el.__chart) el.__chart.destroy(); el.__chart = new root.Chart(el, cfg); } catch (e) { }
    });
  }

  /* التشغيل: لازم يكون بعد كل التعريفات (FOCUS_VIEWS وأخواتها)، ولو ناديناه
     بدري كان بيرمي ويعدّي تركيب التنقل. */
  /* v183: المنصة نفسها ما بتتبنيش قبل ما الجلسة تتأكد. البوابة بتبان لوحدها،
     وبعد ما الحساب يبقى مالك/معتمد بنبني الشاشات. */
  var __hsxInited = false;
  /* v266: تسخين فهرس البيانات في الخمول — الشاشات تفتح فورًا بعد كده. */
  function warmIndexIdle(delay) {
    try {
      var run = function () {
        try {
          var dd = D();
          if (!dd) return;
          if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.warmIndex === 'function') root.HSBI_ACCOUNTS.warmIndex(dd);
        } catch (e) { try { hsxLogErr('warmIndex', e); } catch (e2) {} }
      };
      if (root.requestIdleCallback) root.requestIdleCallback(run, { timeout: 3000 });
      else setTimeout(run, Math.max(50, delay || 300));
    } catch (e) {}
  }
  root.HSX_WARM_INDEX = warmIndexIdle;
  function bootApp() {
    if (__hsxInited) return;
    __hsxInited = true;
    var go = function () {
      try { init(); } catch (e) { hsxLogErr('init', e); }
      try { hsxExclBoot(); } catch (e) {}
      try { warmIndexIdle(600); } catch (eW) {}
      /* v208: بعد ما البيانات المحلية تتحمّل — تحقق/رفع آمن قبل أي مسح. */
      try { setTimeout(function () { try { maybeMigrateLocal(); } catch (e) { } }, 1200); } catch (e) {}
    };
    /* v190: أول رسم بيستنى ملفات المصادر اللي على الجهاز — عشان إعادة تحميل الصفحة
       ما ترجعش الأرقام للباك. قبل كده الشاشات كانت ترسم قبل الهيدريشن. */
    try {
      if (typeof srcHydrate === 'function') {
        srcHydrate().then(function () {
          try { root.__HSX_CACHE = null; } catch (e1) {}
          try { if (typeof computeOnce === 'function') computeOnce(true); } catch (e2) {}
          try { if (typeof applyDebtsBalances === 'function') applyDebtsBalances(); } catch (e3) {}
          go();
        }).catch(go);
        return;
      }
    } catch (eH) {}
    go();
  }
  try {
    if (AUTH_LIVE) {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(hsxAuthInit, 0); });
      else setTimeout(hsxAuthInit, 0);
    } else {
      try { hsxUnlockDom(); } catch (eU2) {}
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootApp);
      else bootApp();
    }
  } catch (e) { bootApp(); }

  /* ===================== قسم التقارير =====================
     سبعة تقارير من نفس البيانات المتحققة اللي الشاشات بتقراها. كل تقرير
     بياخد فلتر تاريخ (من/إلى) وطباعة بالشعار وواتساب وتصدير CSV، وإجمالي
     في الآخر وعدد الصفوف. أرصدة العملاء والموردين أرصدة حالية — الفلتر
     مش بيأثر عليها وده مكتوب في التقرير نفسه. */
  var REPORTS = [
    { id: 'cust-debts', name: 'مديونيات العملاء', filter: 'bal' },
    { id: 'late', name: 'العملاء المتأخرين', filter: 'bal' },
    { id: 'cust-st', name: 'كشف حساب عميل', filter: 'pick' },
    { id: 'sup-st', name: 'كشف حساب مورد', filter: 'pick' },
    { id: 'sup-bal', name: 'أرصدة الموردين', filter: 'bal' },
    { id: 'reps', name: 'مبيعات المناديب', filter: 'date' }
  ];
  var repId = '', repFrom = '', repTo = '', repPick = '';
  function C(v, t) { return { v: v, t: t || 'text' }; }
  function cellText(c) {
    if (!c) return '';
    if (c.t === 'money') return money(c.v);
    if (c.t === 'num') return (c.v == null || !isFinite(c.v)) ? NA : Number(c.v).toLocaleString('en-US');
    if (c.t === 'dec') return (c.v == null || !isFinite(c.v)) ? NA : Number(c.v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (c.t === 'pct') return (c.v == null || !isFinite(c.v)) ? NA : (Math.round(c.v * 10) / 10) + '%';
    return esc(String(c.v == null ? '' : c.v));
  }
  /* PapaParse (MIT · vendored) للتصدير — ولو ماتحمّلش، الطريقة القديمة بتكمل. */
  function papaUnparse(rows) {
    try {
      if (root.Papa && root.Papa.unparse) return root.Papa.unparse(rows, { newline: '\r\n' });
    } catch (e) { }
    return null;
  }
  function csvBlobUrl(text) {
    var blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' });
    return URL.createObjectURL(blob);
  }
  function csvText(c) {
    if (!c) return '';
    if (c.t === 'money' || c.t === 'dec') return (c.v == null || !isFinite(c.v)) ? '' : Number(c.v).toFixed(2);
    if (c.t === 'pct') return (c.v == null || !isFinite(c.v)) ? '' : String(Math.round(c.v * 10) / 10);
    return String(c.v == null ? '' : c.v);
  }
  function inRange(dt) { var x = normDate(dt); if (!x) return true; if (repFrom && x < repFrom) return false; if (repTo && x > repTo) return false; return true; }
  function moneySum(rows, i) { return Math.round(rows.reduce(function (a, r) { var v = r[i] && r[i].v; return a + (isFinite(v) ? Number(v) : 0); }, 0) * 100) / 100; }

  function reportData(id) {
    var d = D() || {}, rows = [], cols = [], total = null, note = '', filter = 'bal', title = '', wordsAmount = null;
    if (id === 'cust-debts') {
      title = 'تقرير مديونيات العملاء';
      cols = ['كود', 'العميل', 'المندوب', 'الرصيد'];
      rows = (d.customers || []).map(function (c) {
        var b = custBal(c);
        return [C(String(c.code == null ? '' : c.code)), C(String(c.name || '').trim() || ('كود ' + c.code)), C(repLabel(c.delegate)), C(b, 'money')];
      }).filter(function (r) { return r[3].v !== null; });
      rows.sort(function (a, b) { return (b[3].v || 0) - (a[3].v || 0); });
      total = [C('الإجمالي', 'text'), C(''), C(rows.length + ' عميل'), C(moneySum(rows, 3), 'money')];
      note = PERIOD.to ? ('أرصدة «حتى ' + PERIOD.to + '» محسوبة من الحركة.') : ('أرصدة حالية حتى ' + refDay() + '.');
    } else if (id === 'late') {
      title = 'تقرير العملاء المتأخرين';
      cols = ['العميل', 'الكود', 'الرصيد', 'آخر دفعة', 'أيام'];
      /* نفس تعريف تبويب «التقارير» بالحرف: آخر دفعة فعلية ومضى عليها 30 يوم. */
      /* مصدر واحد للرقم: نفس حساب تبويب «التقارير» — عشان ميبقاش عندنا
         رقمين لنفس السؤال (كان 416 هنا و213 هناك). */
      var fu = root.HSX_FOLLOWUP && root.HSX_FOLLOWUP._build ? root.HSX_FOLLOWUP._build() : null;
      var lateSrc = fu && fu.rows && fu.rows.length
        ? fu.rows.filter(function (r) { return r.payCount > 0 && r.daysPay != null && r.daysPay > 30; })
            .map(function (r) { return { name: r.name, code: r.code, balance: r.bal, last: r.lastPay, days: r.daysPay }; })
        : lateRows(30);
      rows = lateSrc.map(function (r) {
        return [C(r.name), C(r.code), C(r.balance, 'money'), C(r.last || 'مفيش'), C(r.days == null ? 'غير متاح (لا يوجد تاريخ حركة صالح)' : r.days, 'num')];
      });
      total = [C('الإجمالي'), C(''), C(moneySum(rows, 2), 'money'), C(''), C('')];
      note = 'متأخر = عنده دفعة مسجّلة ومضى عليها أكتر من 30 يوم · الأيام محسوبة من آخر دفعة لحد يوم البيانات (' + refDay() + '). اللي مادفعش ولا قرش في تقرير «اشتروا ومادفعوش».';
    } else if (id === 'sup-bal') {
      title = 'تقرير أرصدة الموردين';
      cols = ['كود', 'المورد', 'الرصيد'];
      rows = supplierRows().map(function (x) { return [C(String(x.code == null ? '' : x.code)), C(String(x.name || '')), C(supBal(x), 'money')]; })
        .filter(function (r) { return r[2].v !== null; })
        .sort(function (a, b) { return (b[2].v || 0) - (a[2].v || 0); });
      total = [C('الإجمالي'), C(rows.length + ' مورد'), C(moneySum(rows, 2), 'money')];
      note = PERIOD.to ? ('أرصدة «حتى ' + PERIOD.to + '» محسوبة من الحركة.') : ('أرصدة حالية حتى ' + refDay() + '.');
    } else if (id === 'cust-st') {
      title = 'كشف حساب عميل';
      filter = 'pick';
      var who = String(repPick || '').trim();
      var cust = null;
      if (who) {
        var all = (d.customers || []);
        cust = all.filter(function (c) { return normCode(c.code) === normCode(who); })[0] ||
               all.filter(function (c) { return matchQ(who, [c.name, c.code]); })[0] || null;
      }
      cols = ['التاريخ', 'المستند', 'النوع', 'قيمة', 'مدفوع', 'متبقي'];
      if (cust) {
        var moves = invoices().filter(function (v) { return normCode(v.customer_code) === normCode(cust.code) && (v.kind === 'sale' || v.kind === 'saleback' || !v.kind); })
          .filter(function (v) { return inRange(v.date); })
          .map(function (v) {
            var t = num(v.total), p = num(v.creditor);
            var lbl = moveTypeLabel(v);
            if ((lbl === 'فاتورة بيع' || lbl === 'فاتورة شراء') && p > 0) lbl += ' · مدفوع منها';
            return { date: normDate(v.date), number: String(v.number || ''), kind: String(v.kind || 'sale'), label: lbl, amount: t, paid: p, rem: (t !== null && p !== null) ? t - p : null };
          }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
        rows = moves.map(function (m) {
          return [C(m.date), C(m.number), C(m.label || ''), C(m.amount, 'money'), C(m.paid, 'money'), C(m.rem, 'money')];
        });
        var bal = custBal(cust);
        /* المبلغ كتابة لكشف الحساب — بيظهر بس لما الرصيد رقم فعلي. */
        wordsAmount = (bal != null && isFinite(bal)) ? bal : null;
        total = [C('الإجمالي'), C(cust.name), C((PERIOD.to ? 'الرصيد حتى ' + PERIOD.to + ' ' : 'الرصيد الحالي ') + money(bal)), C(moneySum(rows, 3), 'money'), C(moneySum(rows, 4), 'money'), C(moneySum(rows, 5), 'money')];
        note = (PERIOD.to ? ('الرصيد حتى ' + PERIOD.to + ': ' + money(bal) + ' — محسوب من الحركة.') : ('الرصيد الحالي من بطاقة العميل: ' + money(bal) + '.')) + ' الحركات مفلترة بالفترة المختارة.';
      } else {
        note = who ? 'مفيش عميل مطابق لـ«' + who + '».' : 'اكتب اسم العميل أو كوده فوق.';
      }
    } else if (id === 'sup-st') {
      title = 'كشف حساب مورد';
      filter = 'pick';
      var who2 = String(repPick || '').trim();
      var sup = null;
      if (who2) {
        var allS = supplierRows();
        sup = allS.filter(function (x) { return normCode(x.code) === normCode(who2); })[0] ||
              allS.filter(function (x) { return matchQ(who2, [x.name, x.code]); })[0] || null;
      }
      cols = ['التاريخ', 'المستند', 'قيمة', 'مدفوع', 'متبقي'];
      if (sup) {
        var bm = buyHeaders().filter(function (b) { return normCode(b.supplier_code) === normCode(sup.code); })
          .filter(function (b) { return inRange(b.date); })
          .map(function (b) {
            var c = num(b.creditor), p = num(b.debtor);
            var lbl = moveTypeLabel(b);
            if ((lbl === 'فاتورة شراء' || lbl === 'فاتورة بيع') && p > 0) lbl += ' · مدفوع منها';
            return { date: normDate(b.date), number: String(b.number || ''), label: lbl, amount: c, paid: p, rem: (c !== null && p !== null) ? c - p : null };
          })
          .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
        rows = bm.map(function (m) { return [C(m.date), C((m.label ? m.label + ' · ' : '') + m.number), C(m.amount, 'money'), C(m.paid, 'money'), C(m.rem, 'money')]; });
        var sbal = supBal(sup);
        total = [C('الإجمالي'), C(sup.name), C(moneySum(rows, 2), 'money'), C(moneySum(rows, 3), 'money'), C(moneySum(rows, 4), 'money')];
        note = (PERIOD.to ? ('الرصيد حتى ' + PERIOD.to + ': ' + money(sbal) + ' — محسوب من الحركة.') : ('الرصيد الحالي من بطاقة المورد: ' + money(sbal) + '.')) + ' الحركات مفلترة بالفترة المختارة.';
      } else {
        note = who2 ? 'مفيش مورد مطابق لـ«' + who2 + '».' : 'اكتب اسم المورد أو كوده فوق.';
      }
    } else if (id === 'reps') {
      title = 'تقرير مبيعات المناديب';
      filter = 'date';
      cols = ['المندوب', 'فواتير', 'عملاء', 'المبيعات', 'متوسط الفاتورة', 'محصّل', 'متبقي', 'نسبة التحصيل'];
      /* v244: تقرير مبيعات المناديب يقرا من ملف المبيعات (عمود اسم البائع) — نفس
         مصدر شاشة المناديب — بدل كود المندوب الفاضي في الباك اللي كان بيطلّع
         «بدون بائع» لكل الفواتير. */
      var __sfR = [];
      try { __sfR = srcFileRows('sales') || []; } catch (eSFR) { __sfR = []; }
      var __repSrc;
      if (__sfR.length) {
        var __faR = repFileAgg();
        __repSrc = (__faR.list || []).map(function (o) {
          return { name: o.name, invoices: o.invoices, customers: o.customersN, sales: o.sales, avg: o.avg, paid: o.paid, remaining: o.remaining, rate: o.rate };
        });
      } else {
        __repSrc = repTable(repFrom, repTo);
      }
      rows = __repSrc.map(function (o) {
        var noS = o.invoices === 0;
        return [C(o.name), C(o.invoices, 'num'), C(o.customers, 'num'), C(o.sales, 'money'),
          C(noS ? 'مفيش مبيعات' : o.avg, noS ? 'text' : 'money'), C(o.paid, 'money'), C(o.remaining, 'money'),
          C(noS ? 'مفيش مبيعات' : o.rate, noS ? 'text' : 'pct')];
      });
      total = [C('الإجمالي'), C(rows.reduce(function (a, r) { return a + (r[1].v || 0); }, 0), 'num'), C(''), C(moneySum(rows, 3), 'money'), C(''), C(moneySum(rows, 5), 'money'), C(moneySum(rows, 6), 'money'), C('')];
      note = __sfR.length
        ? 'المصدر: ملف المبيعات — عمود «اسم البائع» (نفس مصدر شاشة المناديب). «سداد نقدي» مش محسوب فاتورة.'
        : '«سداد نقدي» مش محسوب فاتورة. المبيعات والتحصيل داخلين فيه. (النسخة مفيهاش أسماء مناديب — ارفع ملف المبيعات.)';
    }
    return { id: id, title: title, cols: cols, rows: rows, total: total, note: note, filter: filter, wordsAmount: wordsAmount };
  }

  function repTableHtml(rep) {
    if (!rep.rows.length) return '<div class="empty">' + esc(rep.note || 'مفيش صفوف في التقرير.') + '</div>';
    return '<div class="hsx-tbl-wrap"><table class="hsx-rtbl"><thead><tr>' + rep.cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rep.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td class="' + (c.t === 'text' ? '' : 'n') + '">' + cellText(c) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody>' + (rep.total ? '<tfoot><tr>' + rep.total.map(function (c) { return '<td class="' + (c.t === 'text' ? '' : 'n') + '">' + cellText(c) + '</td>'; }).join('') + '</tr></tfoot>' : '') +
      '</table></div>';
  }
  function repPrint(rep) {
    var head = '<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:12px">' +
      '<div><img src="' + logoUrl() + '" alt="" style="width:72px;height:auto;display:block;margin-bottom:6px"><h1 style="font-size:18px;margin:0">' + esc(companyName()) + '</h1>' +
      '<div style="font-size:12px;color:#444">' + esc(rep.title) + '</div></div>' +
      '<div style="font-size:12px;color:#444">الفترة: ' + esc(periodTitle()) + '<br>' + esc(refDay()) + '</div></div>';
    var tbl = '<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' +
      rep.cols.map(function (c) { return '<th style="border:1px solid #cbd5e1;background:#f1f5f9;padding:5px;text-align:right">' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rep.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td style="border:1px solid #cbd5e1;padding:5px;text-align:right">' + cellText(c) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody>' + (rep.total ? '<tfoot><tr>' + rep.total.map(function (c) { return '<td style="border:1px solid #cbd5e1;padding:5px;text-align:right;font-weight:800;background:#f8fafc">' + cellText(c) + '</td>'; }).join('') + '</tr></tfoot>' : '') + '</table>';
    printVia('<div dir="rtl" style="font-family:Cairo,Arial,sans-serif;color:#111">' + head + tbl +
      (rep.wordsAmount != null && root.HSX_TFQ ? root.HSX_TFQ.line(rep.wordsAmount) : '') +
      '<div style="margin-top:10px;font-size:11px;color:#475569">' + esc(rep.rows.length + ' صف · ' + (rep.note || '')) + '</div></div>');
  }
  function repCsv(rep) {
    var lines = [rep.cols.join(',')];
    var matrix = [rep.cols || []].concat(rep.rows || []);
    if (rep.total) matrix.push(rep.total);
    var papa = papaUnparse(matrix.map(function (r) { return r.map(function (c) { return csvText(c); }); }));
    var blob;
    if (papa != null) { blob = new Blob(['\ufeff' + papa], { type: 'text/csv;charset=utf-8' }); }
    else {
      rep.rows.forEach(function (r) { lines.push(r.map(function (c) { return '"' + csvText(c).replace(/"/g, '""') + '"'; }).join(',')); });
      if (rep.total) lines.push(rep.total.map(function (c) { return '"' + csvText(c).replace(/"/g, '""') + '"'; }).join(','));
      blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (rep.title || 'report').replace(/\s+/g, '-') + '-' + (repFrom || 'all') + '_' + (repTo || 'all') + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) {} }, 800);
    toast('اتنزّل ملف CSV');
  }
  function repWhats(rep) {
    var head = companyName() + '\n' + rep.title + '\nالفترة: ' + periodTitle() + '\n\n';
    var lines = rep.rows.slice(0, 40).map(function (r) {
      return r.map(function (c) { return cellText(c).replace(/<[^>]+>/g, ''); }).filter(Boolean).join(' · ');
    }).join('\n');
    var tail = rep.total ? ('\n\n' + rep.total.map(function (c) { return cellText(c).replace(/<[^>]+>/g, ''); }).filter(Boolean).join(' · ')) : '';
    var more = rep.rows.length > 40 ? ('\n… و' + (rep.rows.length - 40) + ' صف كمان') : '';
    shareToWhatsApp((head + lines + more + tail + '\n(' + rep.rows.length + ' صف)').slice(0, 3500));
  }
  function renderReports() {
    if (repId === 'cust-st' || repId === 'sup-st') { renderStatement(repId === 'sup-st' ? 'sup' : 'cust'); return; }
    var v = ensureView('view-reports-x');
    var chips = REPORTS.map(function (r) {
      return '<button type="button" class="chip' + (repId === r.id ? ' active' : '') + '" data-rep="' + r.id + '">' + esc(r.name) + '</button>';
    }).join('');
    var body = '';
    var rep = null;
    if (!repId) {
      body = '<div class="hsx-list">' + REPORTS.map(function (r) {
        return '<button type="button" class="hsx-card hsx-row" data-rep="' + r.id + '"><div class="hsx-row-m"><div class="hsx-row-t">' + esc(r.name) + '</div>' +
          '<div class="hsx-row-s">' + (r.filter === 'bal' ? 'أرصدة حالية' : (r.filter === 'pick' ? 'كشف بحركات الفترة' : 'مفلتر بالتاريخ')) + '</div></div>' +
          '</button>';
      }).join('') + '</div>';
    } else {
      rep = reportData(repId);
      var filterRow = periodBar(rep.filter === 'bal'
        ? (PERIOD.to ? ('الرصيد «حتى ' + esc(PERIOD.to) + '» محسوب من الحركة — فلتر «من» مش بيأثر على الرصيد.') : 'الأرصدة الحالية حتى آخر يوم في النسخة.')
        : ('التقرير محسوب على حركات ' + esc(periodTitle()) + '.')) +
        (rep.filter === 'pick' ? '<div class="hsx-repfilter"><label>الاسم أو الكود <input type="search" id="hsxRepPick" value="' + esc(repPick) + '" placeholder="اكتب واختار"></label>' +
          '<button type="button" class="chip" id="hsxRepPickGo">اعرض</button></div>' : '');
      body = filterRow +
        '<div class="chips" style="margin:8px 0">' +
          '<button type="button" class="chip" id="hsxRepPrint">' + ico('printer') + 'طباعة / PDF</button>' +
          '<button type="button" class="chip" id="hsxRepWa">' + ico('message-circle') + 'واتساب</button>' +
          '<button type="button" class="chip" id="hsxRepCsv">تصدير CSV</button>' +
          '<button type="button" class="chip" id="hsxRepXlsx">تصدير Excel</button>' +
          '<button type="button" class="chip" id="hsxRepPdf">تصدير PDF</button>' +
          '<span class="tag tag-mute" style="align-self:center">' + rep.rows.length + ' صف</span>' +
        '</div>' +
        (rep.filter === 'bal' ? '' : '<div class="hint">' + esc(rep.note) + '</div>') +
        repTableHtml(rep);
    }
    v.innerHTML = toolbar('التقارير', 'سبعة تقارير من البيانات المتحققة — ' + periodTitle() + ' · فلتر وطباعة وتصدير') +
      '<div class="chips" style="margin-bottom:10px">' + chips + '</div>' + body;
    Array.prototype.forEach.call(v.querySelectorAll('[data-rep]'), function (b) {
      b.onclick = function () { repId = (repId === b.dataset.rep) ? '' : b.dataset.rep; repPick = repId === 'cust-st' || repId === 'sup-st' ? repPick : ''; renderReports(); };
    });
    wirePeriod(v, renderReports);
    var pickEl = v.querySelector('#hsxRepPick');
    if (pickEl) {
      pickEl.onchange = function () { repPick = pickEl.value; renderReports(); };
      pickEl.onkeydown = function (e) { if (e.key === 'Enter') { repPick = pickEl.value; renderReports(); } };
    }
    var pgo = v.querySelector('#hsxRepPickGo');
    if (pgo) pgo.onclick = function () { var i = v.querySelector('#hsxRepPick'); repPick = i ? i.value : ''; renderReports(); };
    if (rep) {
      var pb = v.querySelector('#hsxRepPrint'); if (pb) pb.onclick = function () { repPrint(rep); };
      var wb = v.querySelector('#hsxRepWa'); if (wb) wb.onclick = function () { repWhats(rep); };
      var cb = v.querySelector('#hsxRepCsv'); if (cb) cb.onclick = function () { repCsv(rep); };
      var xb = v.querySelector('#hsxRepXlsx'); if (xb) xb.onclick = function () { repXlsx(rep); };
      var pb2 = v.querySelector('#hsxRepPdf'); if (pb2) pb2.onclick = function () { pdfReport(rep); };
      wireToolbar(v, rep.title, rep.title + ' · ' + rep.rows.length + ' صف');
    }
    current = 'reports';
    activate('view-reports-x', 'التقارير', 'مديونيات · متأخرين · كشوف · موردين · مناديب · أصناف');
    reapply();
  }
  function showReports() { renderReports(); }

  /* ===================== فحص النسخة: أي مسار اشتغل · صفوف كل جدول · تحذير للفاضي ===================== */
  function checkCounts() {
    var d = D() || {};
    var lines = 0;
    (d.invoices || []).concat(d.futureInvoices || []).forEach(function (v) { if (v && Array.isArray(v.lines)) lines += v.lines.length; });
    var sale = 0, buy = 0, rets = 0, cashRows = 0, openRows = 0;
    var allInv = (d.sourceInvoices && d.sourceInvoices.length) ? d.sourceInvoices : (d.invoices || []).concat(d.futureInvoices || []);
    var garbageSale = 0, garbageBuy = 0;
    allInv.forEach(function (v) {
      var k = String(v.kind || 'sale');
      var garbage = (Number(v.total) || 0) === 0 && !(v.lines && v.lines.length) && !isCashRow(v) && !v.is_opening_row;
      if (k === 'purchase') { buy++; if (garbage) garbageBuy++; }
      else if (k === 'saleback') { rets++; }
      else {
        sale++; if (garbage) garbageSale++;
        if (String(v.statement || '').trim() === 'سداد نقدي') cashRows++;
        if (v.is_opening_row) openRows++;
      }
    });
    var ex = d.ext || {};
    return [
      { key: 'customers', name: 'العملاء', rows: (d.customers || []).length, zeroOk: false },
      { key: 'suppliers', name: 'الموردين', rows: (d.suppliers || []).length, zeroOk: false },
      { key: 'items', name: 'الأصناف', rows: (d.items || []).length, zeroOk: false },
      { key: 'sale', name: 'فواتير البيع الحقيقية (بدون «سداد نقدي» و«رصيد سابق»)', rows: sale - garbageSale - cashRows - openRows, zeroOk: false },
      { key: 'sale_cash', name: 'سطور سداد نقدي (دفعات مش فواتير)', rows: cashRows, zeroOk: true },
      { key: 'sale_open', name: 'أرصدة افتتاحية («رصيد سابق»)', rows: openRows, zeroOk: true },
      { key: 'sale_all', name: 'إجمالي صفوف البيع', rows: sale - garbageSale, zeroOk: false },
      { key: 'garbage', name: 'فواتير بإجمالي صفر (مستبعدة من العدّ)', rows: garbageSale + garbageBuy, zeroOk: true },
      { key: 'buy', name: 'فواتير الشراء', rows: buy, zeroOk: false },
      { key: 'returns', name: 'فواتير المرتجعات', rows: rets, zeroOk: true },
      { key: 'lines', name: 'سطور الفواتير', rows: lines, zeroOk: false },
      { key: 'payments', name: 'الدفعات', rows: (d.sourcePayments && d.sourcePayments.length) ? d.sourcePayments.length : ((d.allPayments || d.payments || []).length + (d.futurePayments || []).length), zeroOk: false },
      /* جدول المناديب بييجي من .bak بس — على مسار JSON غيابه طبيعي، مش تحذير */
      { key: 'employees', name: 'المناديب', rows: (function () { try { return empList().length; } catch (e) { return (d.employees || []).length; } })(), zeroOk: false },
      { key: 'expenses', name: 'المصروفات', rows: (d.expenses || []).length, zeroOk: true },
      { key: 'item_prices', name: 'أسعار الأصناف (ext)', rows: Array.isArray(ex.item_prices) ? ex.item_prices.length : 0, zeroOk: true }
    ];
  }
  function checkPath(d) {
    d = d || D() || {};
    var src = String((d.meta && (d.meta.source || d.meta.fileName)) || d._source || '');
    var isBak = !!(d.ext && (d.ext.totalTables || d.ext.sale_invoices || d.ext.buy_invoices));
    return { name: src || 'غير معروف', kind: isBak ? '.bak (مستخرج جداول)' : 'JSON', isBak: isBak };
  }
  /* ===================== سجل التغييرات بين النسخ ===================== */
  var VDIFF_KEY = 'hsx-vdiff-v1';
  function vdiffSnapshot(d) {
    d = d || D() || {};
    var src = (d.sourceInvoices && d.sourceInvoices.length) ? d.sourceInvoices : (d.invoices || []);
    var map = {};
    src.forEach(function (v) {
      if (!v || v.number == null) return;
      map[String(v.number)] = { n: String(v.number), d: String(v.date || '').slice(0, 10), t: Number(v.total) || 0, c: String(v.customer_name || v.customer_code || '') };
    });
    return { file: String((d.meta && (d.meta.source || d.meta.fileName)) || ''), day: String((d.meta && (d.meta.day || d.meta.period_to)) || '').slice(0, 10), at: new Date().toISOString(), map: map };
  }
  function vdiffRead() { try { var o = JSON.parse(root.localStorage.getItem(VDIFF_KEY) || 'null'); return (o && o.map) ? o : null; } catch (e) { return null; } }
  function vdiffWrite(snap) {
    try {
      var keys = Object.keys(snap.map);
      if (keys.length > 20000) { var keep = {}; keys.slice(0, 20000).forEach(function (k) { keep[k] = snap.map[k]; }); snap.map = keep; }
      root.localStorage.setItem(VDIFF_KEY, JSON.stringify(snap));
    } catch (e) {}
  }
  var lastDiff = null;
  function vdiffCompare() {
    var prev = vdiffRead(), cur = vdiffSnapshot();
    if (!prev) { vdiffWrite(cur); lastDiff = { first: true, gone: [], added: [], prevAt: '', file: cur.file }; return lastDiff; }
    var gone = [], added = [];
    Object.keys(prev.map).forEach(function (k) { if (!cur.map[k]) gone.push(prev.map[k]); });
    Object.keys(cur.map).forEach(function (k) { if (!prev.map[k]) added.push(cur.map[k]); });
    vdiffWrite(cur);
    lastDiff = { first: false, gone: gone, added: added, prevAt: prev.at || '', prevFile: prev.file || '', file: cur.file };
    return lastDiff;
  }
  /* ===== تدقيق الاكتمال: أرقام كبيرة — كام اتقر من كام، وكام لسه فيه فرق ===== */
  function showAudit() {
    var v = ensureView('view-audit-x');
    var d = D() || {}, invs = invoices() || [];
    var withLines = invs.filter(function (x) { return (x.lines || []).length; }).length;
    var r = null;
    try { r = reconcileNow(); } catch (e) { r = { matched: [], missing: [], totals: { absDiff: 0 } }; }
    var matched = r.matched || [], missing = r.missing || [];
    var allDiffs = matched.filter(function (x) { return Math.abs(x.diff) > 0.009; });
    var dateDiffs = allDiffs.filter(function (x) { return x.dateDiff; });
    var diffs = allDiffs.filter(function (x) { return !x.dateDiff; });
    var noDebts = !!r.noDebtsFile;
    var cards = [
      { l: 'فواتير بسطورها', v: withLines.toLocaleString('en-US'), s: 'من ' + (function () { try { return realInvoiceStats().total.toLocaleString('en-US'); } catch (e) { return invs.length.toLocaleString('en-US'); } })() + ' فاتورة حقيقية في النسخة' },
      { l: 'عملاء اتطابق رصيدهم', v: matched.length.toLocaleString('en-US'), s: noDebts ? 'ارفع ملف المديونات للمقارنة' : 'مع ملف المديونات' },
      { l: 'عملاء لسه فيها فرق', v: diffs.length.toLocaleString('en-US'), s: noDebts ? 'محتاج ملف المديونات' : ('مجموع الفروق ' + money(diffs.reduce(function (a, x) { return a + Math.abs(x.diff); }, 0))) },
      { l: 'فروق بسبب تاريخ', v: dateDiffs.length.toLocaleString('en-US'), s: dateDiffs.length ? ('مستندات بعد ' + (r.matched[0] && r.matched[0].refDay ? r.matched[0].refDay : 'آخر يوم') + ' · ' + money(dateDiffs.reduce(function (a, x) { return a + Math.abs(x.diff); }, 0))) : 'مفيش' },
      { l: 'أسماء مش موجودة', v: missing.length.toLocaleString('en-US'), s: noDebts ? 'غير متاح (ملف المديونات غير مرفوع)' : 'في المديونات ومش في الباك' }
    ];
    var rows = diffs.slice().sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); }).slice(0, 30).map(function (x) {
      return '<tr><td>' + esc(x.name) + '</td><td class="n">' + money(x.fileBalance) + '</td><td class="n">' + money(x.computed) + '</td><td class="n ' + (Math.abs(x.diff) > 0.009 ? 'c-bad' : '') + '">' + money(x.diff) + '</td></tr>';
    }).join('');
    v.innerHTML = toolbar('تدقيق الاكتمال', 'كام اتقر · كام اتطابق · كام لسه فيه فرق') +
      '<div class="kpi-big">' + cards.map(function (c) {
        return '<div class="kpi-big-c"><span class="kpi-l">' + esc(c.l) + '</span><b class="kpi-v kpi-v-big">' + esc(c.v) + '</b><span class="kpi-s">' + esc(c.s) + '</span></div>';
      }).join('') + '</div>' +
      (noDebts
        ? '<div class="note" style="white-space:normal">مفيش ملف مديونات مرفوع — الفواتير والسطور محسوبة، لكن مطابقة الأرصدة محتاجة الملف.</div>'
        : ('<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>العميل</th><th>رصيد الملف</th><th>المحسوب من الباك</th><th>الفرق</th></tr></thead><tbody>' +
          (rows || '<tr><td colspan="4" class="empty">مفيش فروق — كل الأرصدة مطابقة.</td></tr>') + '</tbody></table></div>')) +
      ((r.ambiguous && r.ambiguous.length) ? ('<div class="hsx-card" style="padding:10px;margin:8px 0"><div style="font-weight:800;margin-bottom:6px">أسماء متكررة على أكواد مختلفة — مش بتتطابق تلقائي</div>' +
        r.ambiguous.slice(0, 10).map(function (x) { return '<div class="item-sub" style="white-space:normal">' + esc(x.name) + ' · ' + money(x.balance) + ' · أكواد: ' + esc((x.codes || []).join(' · ')) + '</div>'; }).join('') +
        '<div class="hint" style="white-space:normal;margin-top:6px">المطابقة بقت بالموبايل أولًا وبعدين بالاسم — والاسم اللي على أكواد كتير بيتعرض هنا بدل ما يتدمج في عميل واحد.</div></div>') : '') +
      (dateDiffs.length ? ('<div class="hsx-card" style="padding:10px;margin:8px 0"><div style="font-weight:800;margin-bottom:6px">فروق بسبب تاريخ — مستندات بعد آخر يوم في النسخة</div>' +
        dateDiffs.slice(0, 12).map(function (x) { return '<div class="item-sub" style="white-space:normal">' + esc(x.name) + ' · الفرق ' + money(x.diff) + ' · مستندات بعد ' + esc(String(x.refDay || '')) + '</div>'; }).join('') +
        '<div class="hint" style="white-space:normal;margin-top:6px">دي مش عيوب حساب: الفاتورة أو الدفعة تاريخها بعد آخر يوم في الباك. ارفع نسخة أحدث لو عايز تطابق كامل.</div></div>') : '') +
      (missing.length ? ('<div class="hint" style="white-space:normal">أسماء في المديونات ومش في الباك: ' + missing.slice(0, 12).map(function (m) { return esc(m.name); }).join(' · ') + (missing.length > 12 ? ' …' : '') + '</div>') : '');
    current = 'audit';
    activate('view-audit-x', 'تدقيق الاكتمال', 'كام اتقر · كام اتطابق · كام لسه فيه فرق');
    reapply();
  }
  function showCheck() {
    var d = D() || {};
    var path = checkPath(d);
    var rows = checkCounts();
    var bad = rows.filter(function (r) { return !r.zeroOk && r.rows === 0; });
    var warn = rows.filter(function (r) { return r.zeroOk && r.rows === 0; });
    var body = rows.map(function (r) {
      var state = r.rows > 0 ? '<span class="tag tag-ok">سليم</span>' : (r.zeroOk ? '<span class="tag tag-mute">فاضي (طبيعي)</span>' : '<span class="tag tag-bad">فاضي — تحذير</span>');
      return '<tr><td>' + esc(r.name) + '</td><td class="num">' + r.rows.toLocaleString('en-US') + '</td><td>' + state + '</td></tr>';
    }).join('');
    var verdict = bad.length
      ? '<div class="hsx-warn" style="padding:10px;border-radius:10px;background:var(--bad-bg,#fee2e2);color:var(--bad,#991b1b);font-weight:800">النسخة ناقصة: ' + bad.map(function (r) { return r.name; }).join(' · ') + ' — الجداول دي فاضية وفيه مشكلة في القراءة.</div>'
      : '<div style="padding:10px;border-radius:10px;background:var(--ok-bg,#dcfce7);color:var(--ok,#166534);font-weight:800">النسخة سليمة — كل الجداول الأساسية فيها صفوف.</div>';
    var v = ensureView('view-check-x');
    var pf = null;
    try { pf = profitNumbers(); } catch (e) { pf = null; }
    var costBlock = pf ? ('<div class="hsx-card" style="padding:12px;margin-bottom:10px">' +
        '<div style="font-weight:800;margin-bottom:6px">السطور اللي بلا تكلفة</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
          '<span class="tag tag-warn">' + (pf.unitDiff + pf.noCostLines).toLocaleString('en-US') + ' سطر</span>' +
          '<span class="tag tag-mute">قيمتهم ' + money(pf.unitDiffValue + pf.noCostValue) + '</span>' +
          '<span class="tag tag-mute">وحدة مختلفة: ' + pf.unitDiff.toLocaleString('en-US') + ' سطر</span>' +
          '<span class="tag tag-mute">من غير صنف/تكلفة: ' + pf.noCostLines.toLocaleString('en-US') + ' سطر</span>' +
        '</div>' +
        '<div class="hint" style="white-space:normal;margin-top:6px">السطور دي مش داخلة في تكلفة البضاعة — التكلفة تطلع أقل من الحقيقة بقيمتهم. التحويل محتاج عدد الوحدات في الكرتونة من الباك الأصلي.</div>' +
      '</div>') : '';
    v.innerHTML = toolbar('فحص النسخة', 'أي مسار اشتغل · عدد صفوف كل جدول · تحذير لأي جدول فاضي') +
      '<div class="chips" style="margin-bottom:8px"><button type="button" class="chip" id="goAudit">تدقيق الاكتمال</button></div>' +
      costBlock +
      '<div class="hsx-card" style="padding:12px;margin-bottom:10px">' +
        '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:8px">' +
          '<span class="tag tag-info">الملف: ' + esc(path.name) + '</span>' +
          '<span class="tag ' + (path.isBak ? 'tag-ok' : 'tag-mute') + '">المسار: ' + esc(path.kind) + '</span>' +
          '<span class="tag tag-mute">آخر يوم: ' + esc(String((d.meta && (d.meta.day || d.meta.period_to)) || '—').slice(0, 10)) + '</span>' +
        '</div>' + verdict +
        (function () {
          var fut = (d.futureInvoices || []);
          if (!fut.length) return '<div class="hint" style="margin-top:6px">مستندات بتاريخ بعد آخر يوم في النسخة: 0</div>';
          var by = {}, ord = [];
          fut.forEach(function (v) {
            var c = normCode(v.customer_code);
            if (!by[c]) { by[c] = { n: [], t: 0 }; ord.push(c); }
            by[c].n.push(String(v.number || ''));
            by[c].t += Math.abs(num(v.total) || 0);
          });
          var parts = ord.map(function (c) {
            var nm = custNameOf(c) || String((fut.filter(function (v) { return normCode(v.customer_code) === c; })[0] || {}).customer_name || '');
            return nm + ' ' + c;
          });
          var tot = Math.round(ord.reduce(function (a, c) { return a + by[c].t; }, 0) * 100) / 100;
          var nums = ord.map(function (c) { return by[c].n.join(' · '); }).join(' · ');
          return '<div class="hint" style="white-space:normal;margin-top:6px;font-weight:700">مستندات بتاريخ بعد آخر يوم في النسخة: ' + fut.length +
            ' (' + esc(nums) + ' — ' + esc(parts.join(' · ')) + ' — ' + money(tot) + ')</div>' +
            '<div class="hint" style="white-space:normal">المستندات دي داخلة في الأرصدة والحركة (مفيش cutoff خفي) — بتظهر هنا بس للعلم.</div>';
        })() +
      '</div>' +
      '<table class="hsx-tbl"><thead><tr><th>الجدول</th><th>عدد الصفوف</th><th>الحالة</th></tr></thead><tbody>' + body + '</tbody></table>' +
      (warn.length ? '<div class="hint">' + warn.map(function (r) { return r.name; }).join(' · ') + ' فاضية — طبيعي لو مش مستخدمة في حساباتي.</div>' : '') +
      (function () {
        var df = null;
        try { df = lastDiff || vdiffCompare(); } catch (e) { df = null; }
        if (!df) return '';
        if (df.first) return '<div class="hsx-card" style="padding:10px;margin-top:12px"><b>سجل التغييرات بين النسخ</b><div class="hint">أول نسخة على الجهاز ده — سجّلنا بصمتها، ومن الرفعة الجاية أي فاتورة تختفي أو تظهر هتتبان بالرقم والعميل.</div></div>';
        var g = df.gone.slice(0, 15).map(function (v) { return '<tr><td>' + esc(v.n) + '</td><td>' + esc(v.d) + '</td><td>' + esc(v.c) + '</td><td class="num">' + (v.t ? money(v.t) : 'مش مبلغ') + '</td></tr>'; }).join('');
        var a = df.added.slice(0, 15).map(function (v) { return '<tr><td>' + esc(v.n) + '</td><td>' + esc(v.d) + '</td><td>' + esc(v.c) + '</td><td class="num">' + (v.t ? money(v.t) : 'مش مبلغ') + '</td></tr>'; }).join('');
        var head = '<div class="hsx-card" style="padding:10px;margin-top:12px"><b>سجل التغييرات بين النسخ</b><div class="hint">مقارنة بالنسخة السابقة (' + esc(String(df.prevAt).slice(0, 16).replace('T', ' ')) + ' · ' + esc(df.prevFile || '—') + ')</div>' +
          '<div style="margin-top:6px">اختفى: <b>' + df.gone.length + '</b> فاتورة · ظهر: <b>' + df.added.length + '</b> فاتورة' + (df.gone.length ? ' · إجمالي اللي اختفى ' + money(df.gone.reduce(function (s2, v) { return s2 + (Number(v.t) || 0); }, 0)) : '') + '</div></div>';
        var t1 = df.gone.length ? '<h2 style="margin:10px 0 4px;font-size:13px">فاتورة كانت موجودة واختفت</h2><table class="hsx-tbl"><thead><tr><th>الرقم</th><th>التاريخ</th><th>العميل</th><th>المبلغ</th></tr></thead><tbody>' + g + '</tbody></table>' : '';
        var t2 = df.added.length ? '<h2 style="margin:10px 0 4px;font-size:13px">فاتورة جديدة ظهرت</h2><table class="hsx-tbl"><thead><tr><th>الرقم</th><th>التاريخ</th><th>العميل</th><th>المبلغ</th></tr></thead><tbody>' + a + '</tbody></table>' : '';
        return head + t1 + t2;
      })();
        var ga = $('goAudit'); if (ga) ga.onclick = function () { showAudit(); };
    current = 'check';
    reapply();
    activate('view-check-x', 'فحص النسخة', 'المسار · الجداول · التحذيرات');
    return { path: path, rows: rows, bad: bad.map(function (r) { return r.key; }) };
  }

  /* ===================== فحص البيانات (شذوذ) ===================== */
  function anomalyScan() {
    var d = D() || {};
    var A = root.HSXANOMALY;
    if (!A || !A.scan) return null;
    var invs = (d.rawInvoices && d.rawInvoices.length) ? d.rawInvoices : (d.invoices || []).concat(d.futureInvoices || []);
    var ref = String((d.meta && (d.meta.day || d.meta.period_to)) || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    return A.scan({ invoices: invs, customers: d.customers || [], items: d.items || [] }, { ref: ref });
  }
  /* بند إضافي: مستندات شراء رأسها مختلف عن مجموع سطورها (بيتحسب من طبقة الحساب). */
  function headLineFinding() {
    var c = null; try { c = root.HSX_COMPUTE && root.HSX_COMPUTE.last(); } catch (e) { c = null; }
    if (!c || !c.headLineDocs) return null;
    return { kind: 'head_line_diff', title: 'مستندات شراء رأسها مختلف عن مجموع سطورها', count: c.headLineDocs,
      value: Math.abs(c.headLineDiff || 0), note: 'المشتريات بتتحسب من السطور (' + money(c.totals.purchases) + ') والفرق عن الرؤوس ' + money(c.headLineDiff || 0) + '.' };
  }
  var ANOM_LABEL = { head_line_diff: 'مستند شراء رأس مختلف عن سطوره', line_mismatch: 'سطر مش مطابق (سعر×كمية)', no_lines: 'فاتورة من غير أصناف', total_mismatch: 'إجمالي مش مطابق لمجموع الأصناف', opening_unflagged: 'رصيد سابق من غير علامة الافتتاحي', future_date: 'فاتورة بتاريخ مستقبلي', qty_huge: 'كمية كبيرة (أكبر من 500)', zero_total: 'أصناف بإجمالي صفر', dup_number: 'رقم فاتورة مكرر', no_deletion_log: 'مفيش أثر حذف في النسخة' };
  /* جداول موجودة في النسخة وفيها بيانات، ومش مستخدمة في أي رقم معروض.
     بنقولها بصوت عالي بدل ما تسقط بصمت. الأعداد من كتالوج الباك نفسه — مش أرقام مكتوبة في الكود. */
  var UNUSED_LABEL = { kazna_move: 'حركة الخزنة', halek: 'هالك', inventory: 'مخزون', solf: 'صلف' };
  function unusedTablesLine() {
    var d = D() || {};
    var c = (d.ext && d.ext.counts) || (d.report && d.report.counts) || null;
    if (!c) return '';
    var parts = Object.keys(UNUSED_LABEL).map(function (k) {
      var n = Number(c[k]) || 0;
      return n > 0 ? (UNUSED_LABEL[k] + ' ' + n.toLocaleString('en-US')) : '';
    }).filter(Boolean);
    if (!parts.length) return '';
    return '<div class="hint" style="white-space:normal;margin-bottom:10px">جداول في النسخة مش مستخدمة في الأرقام: ' + parts.join(' · ') + '</div>';
  }
  /* ربط الملفات بالباك بالأكواد — الأعداد بس، عشان أي سطر مالوش مقابل ما يختفيش بصمت. */
  function linkStats() {
    var d = D() || {}, ex = d.ext || {};
    function rowsOf(id) { try { return (root.HSX._srcGet().rows || {})[id] || []; } catch (e) { return []; } }
    function nm2(x) { return String(x == null ? '' : x).replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(); }
    var out = {};
    var S = ex.sale_invoices || [];
    if (S.length) {
      var bakSet = {}, bakN = 0;
      S.forEach(function (s) {
        if (String(s && s.type || '') !== 'sale') return;
        var k = String(s.number == null ? '' : s.number).trim();
        if (!k) return;
        if (!bakSet[k]) bakN++;
        bakSet[k] = 1;
      });
      var sr = rowsOf('sales'), fset = {}, fN = 0, matched = 0;
      sr.forEach(function (r) {
        var k = String((r && r.number) || '').trim();
        if (!k) return;
        if (!fset[k]) fN++;
        fset[k] = 1;
        if (bakSet[k]) matched++;
      });
      var bakOnly = 0;
      Object.keys(bakSet).forEach(function (k) { if (!fset[k]) bakOnly++; });
      out.sales = { fileN: fN, bakN: bakN, matched: matched, bakOnly: bakOnly, fileOnly: fN - matched };
    }
    var st = rowsOf('stock');
    if (st.length) {
      var codes = {}, seen = {};
      (d.items || []).forEach(function (it) { var k = normCode(it.code); if (k) codes[k] = 1; });
      var unknown = 0;
      st.forEach(function (r) {
        var k = normCode(r && (r.code != null ? r.code : r.item));
        if (!k) return;
        seen[k] = 1;
        if (!codes[k]) unknown++;
      });
      var notInFile = 0;
      Object.keys(codes).forEach(function (k) { if (!seen[k]) notInFile++; });
      out.stock = { fileN: st.length, bakItems: Object.keys(codes).length, unknown: unknown, notInFile: notInFile };
    }
    var dbt = rowsOf('debts');
    if (dbt.length) {
      var byNm = {};
      (d.customers || []).forEach(function (c) { var k = nm2(c.name); (byNm[k] = byNm[k] || []).push(c); });
      var uniq = 0, amb = 0;
      dbt.forEach(function (r) { var a = byNm[nm2(r && r.customer)] || []; if (a.length === 1) uniq++; else amb++; });
      out.debts = { fileN: dbt.length, matched: uniq, unmatched: amb };
    }
    return out;
  }
  function linkLine() {
    var s = linkStats(), parts = [];
    if (s.sales) {
      if (!s.sales.fileN) parts.push('ملف المبيعات مش مرفوع (فواتير البيع في النسخة: ' + s.sales.bakN.toLocaleString('en-US') + ')');
      else parts.push('مبيعات: ' + s.sales.matched.toLocaleString('en-US') + ' فاتورة مطابقة' +
        (s.sales.bakOnly ? (' · ' + s.sales.bakOnly + ' في النسخة مش في الملف') : '') +
        (s.sales.fileOnly ? (' · ' + s.sales.fileOnly + ' في الملف مش في النسخة') : ''));
    }
    if (s.stock) {
      parts.push('مخزون: ' + s.stock.fileN.toLocaleString('en-US') + ' صنف' +
        (s.stock.unknown ? (' · ' + s.stock.unknown + ' كود مش معروف') : ' · كل الأكواد معروفة') +
        (s.stock.notInFile ? (' · ' + s.stock.notInFile + ' صنف في النسخة مش في الملف') : ''));
    }
    if (s.debts) {
      parts.push('مديونيات: ' + s.debts.matched.toLocaleString('en-US') + ' عميل مطابق' +
        (s.debts.unmatched ? (' · ' + s.debts.unmatched + ' سطر مش مطابق') : ''));
    }
    if (!parts.length) return '';
    return '<div class="hint" style="white-space:normal;margin-bottom:10px">ربط الملفات بالنسخة: ' + parts.join(' · ') + '</div>';
  }
  function exclLine() {
    var c = null; try { c = root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last(); } catch (e) { c = null; }
    var lv = c && c.totals && c.totals.exclLive;
    if (!lv) return '';
    var pay = 'دفعات ' + lv.pay + (lv.pay ? (' (18 سداد نقدي + ' + Math.max(0, lv.pay - 18) + ' مدفوعة فواتير ممسوحة)') : '');
    return '<div class="hint" style="white-space:normal;margin-bottom:10px">قوائم المستبعدين المطبّقة على النسخة: مبيعات ' + lv.sales + ' · ' + pay + ' · مشتريات ' + lv.purch + ' — محفوظة في المنصة وبتتطبق على كل رفع باك.</div>';
  }
  function showAnomaly() {
    var r = anomalyScan();
    try {
      var hf = headLineFinding();
      if (hf && r && Array.isArray(r.findings)) r.findings.push(hf);
    } catch (e) {}
    var v = ensureView('view-anom-x');
    if (!r) { v.innerHTML = toolbar('فحص البيانات', 'كاشف المشاكل') + '<div class="hint">محرك الفحص مش محمّل.</div>'; activate('view-anom-x', 'فحص البيانات', 'محرك الفحص مش محمّل'); return { ok: false }; }
    var rows = Object.keys(r.byCode || {}).map(function (k) {
      var amt = 0;
      (r.issues || []).forEach(function (x) { if (x.code === k) amt += Number(x.amount) || 0; });
      return { code: k, name: ANOM_LABEL[k] || k, count: r.byCode[k], amount: Math.round(amt * 100) / 100 };
    }).sort(function (a, b) { return b.count - a.count; });
    var tbl = rows.map(function (x) {
      return '<tr><td>' + esc(x.name) + '</td><td class="num">' + x.count.toLocaleString('en-US') + '</td><td class="num">' + (x.amount ? money(x.amount) : 'مش مبلغ') + '</td></tr>';
    }).join('');
    var top = (r.top || []).slice(0, 20).map(function (x) {
      var w = x.ref || {};
      return '<tr><td>' + esc(ANOM_LABEL[x.code] || x.code) + '</td><td>' + esc(String(w.number || 'بدون رقم')) + '</td><td>' + esc(String(w.name || w.customer || 'مش مرتبط بعميل')) + '</td><td>' + esc(String(w.date || 'بدون تاريخ')) + '</td><td class="num">' + (x.amount ? money(x.amount) : 'مش مبلغ') + '</td></tr>';
    }).join('');
    v.innerHTML = toolbar('فحص البيانات', 'كاشف مشاكل البيانات — قراءة بس، مفيش أي تعديل') +
      '<div class="hsx-card" style="padding:12px;margin-bottom:10px">' +
        '<div style="font-weight:800;margin-bottom:6px">' + esc(root.HSXANOMALY.headline(r)) + '</div>' +
        '<div class="hint">آخر يوم في النسخة: ' + esc(r.ref || '—') + ' · زمن الفحص: ' + r.ms + ' مللي ثانية · الإجمالي: ' + r.total + ' ملاحظة</div>' +
      '</div>' +
      unusedTablesLine() +
      linkLine() +
      exclLine() +
      '<table class="hsx-tbl"><thead><tr><th>النوع</th><th>العدد</th><th>المبلغ</th></tr></thead><tbody>' + tbl + '</tbody></table>' +
      (top ? '<h2 style="margin:14px 0 6px;font-size:14px">أول 20 ملاحظة</h2><table class="hsx-tbl"><thead><tr><th>النوع</th><th>رقم الفاتورة</th><th>العميل</th><th>التاريخ</th><th>المبلغ</th></tr></thead><tbody>' + top + '</tbody></table>' : '') +
      '<div class="hint" style="white-space:normal;margin-top:8px">الفحص ده بيعرض اللي في حساباتي زي ما هو — <b>مبنحذفش ومبنعدّلش</b>. أي رقم غريب بيظهر هنا بالرقم والعميل عشان تراجعه بنفسك.</div>';
    current = 'anom';
    reapply();
    activate('view-anom-x', 'فحص البيانات', r.total + ' ملاحظة · ' + (r.ref || ''));
    return { ok: true, total: r.total, byCode: r.byCode };
  }

  /* ===================== فحص الشاشات (self-check) ===================== */
  function selfCheckScreens() {
    var screens = [
      { name: 'العملاء', go: function () { showCustomers(); }, minRows: 1, root: '.view.active' },
      { name: 'الموردين', go: function () { showSuppliers(); }, minRows: 1, root: '#view-suppliers' },
      { name: 'الأسعار', go: function () { showPrices(); }, minRows: 1, root: '#view-prices-x' },
      { name: 'المناديب', go: function () { renderReps(); }, minRows: 1, root: '#view-reps-x' },
      { name: 'المتأخرين', go: function () { renderLate(); }, minRows: 1, root: '#view-late-x' },
      { name: 'المديونيات', go: function () { renderDebts(); }, minRows: 1, root: '#view-debts-x' },
      { name: 'الأعمار', go: function () { showAging(); }, minRows: 1, root: '#view-aging-x' },
      { name: 'التقارير', go: function () { renderReports(); }, minRows: 1, root: '#view-reports-x' },
      { name: 'فحص النسخة', go: function () { showCheck(); }, minRows: 1, root: '#view-check-x' },
      { name: 'فحص البيانات', go: function () { showAnomaly(); }, minRows: 1, root: '#view-anom-x' }
    ];
    return screens;
  }
  function runSelfCheck() {
    var C = root.HSXCHECK;
    var __t0 = Date.now();
    var v = ensureView('view-selfcheck-x');
    if (!C || !C.run) { v.innerHTML = toolbar('فحص الشاشات', '') + '<div class="hint">محرك الفحص مش محمّل.</div>'; wireToolbar(v, 'فحص الشاشات', 'محرك الفحص مش محمّل'); activate('view-selfcheck-x', 'فحص الشاشات', 'محرك مش محمّل'); return Promise.resolve({ ok: false }); }
    v.innerHTML = toolbar('فحص الشاشات', 'تفتيش آلي: NaN · undefined · خلايا فاضية · جداول فاضية') + '<div class="hint">بيفحص ' + selfCheckScreens().length + ' شاشة…</div>';
    current = 'selfcheck';
    reapply();
    activate('view-selfcheck-x', 'فحص الشاشات', 'جاري الفحص');
    return C.run(selfCheckScreens(), { wait: 400 }).then(function (r) {
      var rows = r.report.map(function (x) {
        var bad = x.problems && x.problems.length;
        return '<tr><td>' + esc(x.name || x.screen || '') + '</td><td class="num">' + (x.rows || 0) + '</td><td>' + (bad ? '<span class="tag tag-bad">' + x.problems.length + ' ملاحظة</span>' : '<span class="tag tag-ok">سليم</span>') + '</td><td style="font-size:11px">' + esc((x.problems || []).slice(0, 2).map(function (p) { return p.detail; }).join(' · ')) + '</td></tr>';
      }).join('');
      var v2 = ensureView('view-selfcheck-x');
      v2.innerHTML = toolbar('فحص الشاشات', 'تفتيش آلي للشاشات') +
        '<div class="hsx-card" style="padding:12px;margin-bottom:10px;font-weight:800">' + esc(C.headline(r)) + '</div>' +
        '<table class="hsx-tbl"><thead><tr><th>الشاشة</th><th>صفوف</th><th>الحالة</th><th>أول الملاحظات</th></tr></thead><tbody>' + rows + '</tbody></table>';
      wireToolbar(v2, 'فحص الشاشات', 'تفتيش آلي للشاشات');
      /* الفحص نفسه بيلف على كل الشاشات، فلازم نرجّع شاشة الفحص في الآخر —
         إلا لو المستخدم داس شاشة تانية بنفسه بعد ما بدأ الفحص. */
      current = 'selfcheck';
      reapply();
      activate('view-selfcheck-x', 'فحص الشاشات', r.screens + ' شاشة');
      /* الفحص بيسيب آخر شاشة لفه عليها هي الظاهرة، وده اللي كان بيخلي الضغط على
         «فحص الشاشات» يفتح شاشة تانية. بنثبّت شاشة الفحص، وبنبطل لو المستخدم
         داس شاشة تانية بنفسه (ساعتها current بيتغير). */
      [120, 400, 900, 1600, 2600, 4000].forEach(function (t) {
        setTimeout(function () {
          if (current !== 'selfcheck') return;
          try { forceView('view-selfcheck-x', 'فحص الشاشات'); } catch (e) {}
        }, t);
      });
      return { ok: true, total: r.total, withProblems: r.withProblems };
    });
  }


  /* ===================== مستندات كبيرة: كشف حساب + فاتورة =====================
     نفس الشكل في الشاشة والطباعة: لوجو + اسم الشركة + تليفون، عنوان، ثلاثة أرقام
     كبيرة، جدول مريح، والباقي مكتوب بالحروف. صفر مصطلحات محاسبية. */
  var BIGDOC_CSS = '.bd{font-family:Cairo,"Segoe UI",Tahoma,Arial,sans-serif;color:#111;background:#fff;direction:rtl}' +
    '.bd-words{margin:6px 0 12px;font-size:12.5px;color:#334155}' +
    '.bd-note{margin:10px 0 12px;padding:8px 12px;background:#fff8e1;border:1px solid #f0d58c;border-radius:8px;font-size:13px;color:#7c2d12}' +
    '.bd *{box-sizing:border-box}' +
    '.bd-head{display:flex;justify-content:space-between;align-items:center;gap:14px;border-bottom:3px solid #16324f;padding-bottom:10px;margin-bottom:14px}' +
    '.bd-brand{display:flex;align-items:center;gap:10px}' +
    '.bd-brand img{width:64px;height:auto;display:block}' +
    '.bd-brand b{display:block;font-size:19px;line-height:1.2;color:#16324f}' +
    '.bd-brand span{display:block;font-size:12.5px;color:#475569}' +
    '.bd-title{text-align:left}.bd-title h2{margin:0;font-size:20px;color:#16324f}.bd-title span{display:block;font-size:12.5px;color:#475569}' +
    '.bd-meta{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:14px;margin-bottom:14px}' +
    '.bd-meta b{color:#16324f}' +
    '.bd-big3{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 0 16px}' +
    '.bd-big4{grid-template-columns:repeat(5,1fr)}' +
    '@media(max-width:900px){.bd .bd-big3.bd-big4{grid-template-columns:repeat(2,1fr) !important}}' +
    '.bd-big3 div{border:2px solid #16324f;border-radius:10px;padding:10px 12px;text-align:center;background:#f6f9fd}' +
    '.bd-big3 span{display:block;font-size:14px;color:#475569;margin-bottom:4px}' +
    '.bd-big3 b{display:block;font-size:30px;line-height:1.15;color:#16324f}' +
    '.bd-big3 .due b{color:#b91c1c}.bd-big3 .pay b{color:#15803d}' +
    '.bd-tbl{width:100%;border-collapse:collapse;font-size:14.5px}' +
    '.bd-tbl thead th{background:#16324f;color:#fff;padding:9px 8px;text-align:right;font-size:14px;font-weight:800}' +
    '.bd-tbl tbody td{padding:9px 8px;border-bottom:1px solid #dbe3ee;text-align:right}' +
    '.bd-tbl tbody tr:nth-child(even) td{background:#f6f9fd}' +
    '.bd-tbl td.n{font-weight:700;white-space:nowrap}' +
    '.bd-ty{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12.5px;font-weight:800;border:1.5px solid}' +
    '.bd-t-inv{color:#1e40af;background:#e8efff;border-color:#93b4f5}' +
    '.bd-t-ret{color:#9a3412;background:#fff1e6;border-color:#f3b48a}' +
    '.bd-t-pay{color:#166534;background:#e9f9ef;border-color:#8fd3a8}' +
    '.bd-t-open{color:#334155;background:#eef2f7;border-color:#b9c6d6}' +
    '.bd-tbl tfoot td{padding:10px 8px;border-top:3px solid #16324f;font-weight:800;font-size:15px;background:#eef4fb}' +
    '.bd-rest{margin-top:16px;border:2px dashed #16324f;border-radius:10px;padding:12px 14px;background:#f6f9fd}' +
    '.bd-rest .lbl{font-size:14px;color:#475569}' +
    '.bd-rest .val{font-size:26px;font-weight:800;color:#b91c1c}' +
    '.bd-rest .wr{font-size:14px;color:#16324f;margin-top:6px;font-weight:700}' +
    '.bd-foot{margin-top:14px;font-size:11.5px;color:#64748b;display:flex;justify-content:space-between;gap:10px}' +
    '.bd-empty{padding:20px;text-align:center;color:#64748b}' +
    '@media print{@page{size:A4;margin:12mm}.bd-tbl thead{display:table-header-group}.bd-tbl tr{break-inside:avoid;page-break-inside:avoid}.bd-big3 b{font-size:26px}}' +

    '@media (max-width:640px){.bd-big3{grid-template-columns:1fr}.bd-big3 b{font-size:26px}.bd-tbl{font-size:13.5px}.bd-tbl thead th,.bd-tbl tbody td{padding:7px 5px}}';

  /* الشكل الجديد هو الافتراضي — والقديم يوصل له بضغطة، والاختيار محفوظ في المتصفح. */
  var DOC_STYLE_KEY = 'hsx-doc-style-v1';
  function docStyle() {
    try { var v = root.localStorage.getItem(DOC_STYLE_KEY); return v === 'old' ? 'old' : 'new'; } catch (e) { return 'new'; }
  }
  function docStyleSet(v) { try { root.localStorage.setItem(DOC_STYLE_KEY, v === 'old' ? 'old' : 'new'); } catch (e) { } }
  function bigDocCss() {
    if (document.getElementById('hsxBigDocCss')) return;
    var st = document.createElement('style'); st.id = 'hsxBigDocCss'; st.textContent = BIGDOC_CSS + BD_SIMPLE_CSS;
    document.head.appendChild(st);
  }
  /* v206: خطوط أكبر للكشف البسيط — على الشاشة والطباعة والـPDF. */
  var BD_SIMPLE_CSS = '.bd.bd-simple{font-size:15px}' +
    '.bd-simple .bd-head{align-items:flex-start;gap:8px;padding-bottom:8px;margin-bottom:10px}' +
    '.bd-simple .bd-brand{flex:0 1 auto;min-width:0}' +
    '.bd-simple .bd-brand img{max-height:46px;width:auto}' +
    '.bd-simple .bd-brand b{font-size:15px !important;line-height:1.25;display:block}' +
    '.bd-simple .bd-title{flex:0 0 auto;text-align:left}' +
    '.bd-simple .bd-title h2{font-size:17px !important;margin:0;white-space:nowrap;color:#16324f}' +
    '.bd-simple .bd-who{margin:10px 0 0}' +
    '.bd-simple .bd-who .nm{font-size:23px;font-weight:700;line-height:1.3}' +
    '.bd-simple .bd-who .cd{font-size:12px;color:#555;margin-top:2px}' +
    '.bd-simple .bd-per{font-size:14px;color:#222;margin:4px 0 10px}' +
    '.bd-simple .bd-big3{display:flex;gap:8px;flex-wrap:wrap}' +
    '.bd-simple .bd-big3>div{flex:1 1 30%;min-width:110px;border:1px solid #ddd;border-radius:10px;padding:8px 10px;background:#fafafa}' +
    '.bd-simple .bd-big3 span{display:block;font-size:12px;color:#444}' +
    '.bd-simple .bd-big3 b{display:block;font-size:22px;font-weight:700;line-height:1.3;margin-top:2px}' +
    '.bd-simple .bd-big3 .rest{background:#eef7ee;border-color:#cfe6cf}' +
    '.bd-simple .bd-openline{font-size:14px;margin:10px 0 4px;color:#222}' +
    '.bd-simple .bd-tbl{width:100%;border-collapse:collapse;font-size:15px;table-layout:fixed}' +
    '.bd-simple .bd-tbl th{background:#eceff1 !important;color:#111 !important;padding:8px 6px;font-size:14px;border-bottom:2px solid #bbb;text-align:right;font-weight:700}' +
    '.bd-simple .bd-ty{background:none !important;border:0 !important;padding:0 !important;border-radius:0 !important;color:#111 !important;font-weight:600;font-size:14px}' +
    '.bd-simple .bd-ty-pay{color:#1b6b2f !important}.bd-simple .bd-ty-ret{color:#8a1c1c !important}' +
    '.bd-simple .bd-no{color:#555;font-size:13px}' +
    '.bd-simple .bd-note{display:block;color:#334155 !important;font-size:12px !important;margin:3px 0 0 !important;padding:0 !important;background:none !important;border:0 !important;border-radius:0 !important;box-shadow:none !important;line-height:1.5;white-space:normal;text-align:right;font-weight:400 !important}' +
    '.bd-simple .bd-tbl td{padding:8px 6px;border-bottom:1px solid #e5e5e5;text-align:right;word-wrap:break-word}' +
    '.bd-simple .bd-tbl td.n{white-space:nowrap}' +
    '.bd-simple .bd-tbl th.d,.bd-simple .bd-tbl td.d{width:19%;font-size:13px}' +
    '.bd-simple .bd-tbl th.a,.bd-simple .bd-tbl td.a,.bd-simple .bd-tbl th.p,.bd-simple .bd-tbl td.p{width:22%;text-align:left;font-variant-numeric:tabular-nums}' +
    '.bd-simple .bd-tbl tfoot td{padding:10px 6px;border-top:2px solid #333;font-weight:700;font-size:16px}' +
    '.bd-simple .bd-rest{margin-top:12px;padding:12px;border:2px solid #333;border-radius:10px;text-align:center}' +
    '.bd-simple .bd-rest .lbl{font-size:15px}' +
    '.bd-simple .bd-rest .val{font-size:28px;font-weight:700;margin-top:4px;line-height:1.25}' +
    '@media (max-width:560px){.bd-simple .bd-big3 b{font-size:20px}.bd-simple .bd-tbl{font-size:14px}.bd-simple .bd-tbl th,.bd-simple .bd-tbl td{padding:6px 4px}.bd-simple .bd-tbl th.d,.bd-simple .bd-tbl td.d{width:23%}}' +
    '@media print{html,body{background:#fff !important}.bd-simple .bd-tbl thead{display:table-header-group}.bd-simple .bd-tbl tr{page-break-inside:avoid}.bd-simple{font-size:16px}.bd-simple .bd-big3 b{font-size:26px}.bd-simple .bd-rest .val{font-size:30px}.bd-simple .bd-tbl{font-size:15px}.bd-simple .bd-tbl th,.bd-simple .bd-tbl td{padding:7px 6px}}';
  /* v206: PDF على صفحات — كل صفحة بتتقص على حدود الصفوف، فمفيش صف مقطوع نصه.
     (الطريقة القديمة كانت بتقص صورة طويلة على صفحات، فصف بيتقطع بين صفحتين.) */
  function pdfPagesFromNode(node, filename) {
    if (!node) return Promise.reject(new Error('مفيش مستند'));
    return loadJs(vendorBase() + 'html2canvas.min.js').then(function () {
      return loadJs(vendorBase() + 'jspdf.umd.min.js').catch(function () { return false; });
    }).then(function () {
      if (!root.html2canvas) throw new Error('مكتبة PDF ماتحمّلتش');
      var J = (root.jspdf && (root.jspdf.jsPDF || root.jspdf)) || null;
      if (!J) throw new Error('مكتبة PDF ماتحمّلتش');
      var tbl = node.querySelector('.bd-tbl');
      if (!tbl) return pdfFromNode(node, filename);
      var W = Math.max(300, Math.round(node.getBoundingClientRect().width) || 760);
      var pdf = new J({ orientation: 'p', unit: 'pt', format: 'a4' });
      var pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
      var margin = 18, wPt = pw - margin * 2, hPt = ph - margin * 2;
      /* هامش أمان 3% — الارتفاع اللي html2canvas بيرسمه بيزيد شعرة عن القياس. */
      var capPx = (hPt - 10) * (W / wPt) * 0.97;

      var before = [], after = [], hit = false;
      Array.prototype.forEach.call(node.children, function (ch) {
        if (ch === tbl) { hit = true; return; }
        (hit ? after : before).push(ch);
      });
      var trs = Array.prototype.slice.call(tbl.querySelectorAll('tbody tr'));
      var thead = tbl.querySelector('thead'), tfoot = tbl.querySelector('tfoot');

      /* قياس: بنبني نسخة مخفية بنفس العرض ونقيس أطوال الأجزاء. */
      var box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none;width:' + W + 'px;background:#fff';
      box.className = node.className;
      document.body.appendChild(box);
      function h(el) { return el ? el.getBoundingClientRect().height : 0; }
      var beforeH = 0;
      before.forEach(function (ch) { box.appendChild(ch.cloneNode(true)); });
      beforeH = box.getBoundingClientRect().height;
      box.innerHTML = '';
      var headH = 0;
      if (thead) { box.appendChild(tbl.cloneNode(false)); var t0 = box.firstChild; t0.appendChild(thead.cloneNode(true)); headH = t0.getBoundingClientRect().height; box.innerHTML = ''; }
      var tailH = 0;
      if (tfoot || after.length) {
        var tb = tbl.cloneNode(false); if (tfoot) tb.appendChild(tfoot.cloneNode(true));
        box.appendChild(tb);
        after.forEach(function (ch) { box.appendChild(ch.cloneNode(true)); });
        tailH = box.getBoundingClientRect().height; box.innerHTML = '';
      }
      var rowH = trs.map(function (tr) { box.appendChild(tbl.cloneNode(false)); var t = box.firstChild; var body = document.createElement('tbody'); body.appendChild(tr.cloneNode(true)); t.appendChild(body); var hh = t.getBoundingClientRect().height; box.innerHTML = ''; return hh; });

      /* توزيع الصفوف على صفحات. */
      var pages = [], i = 0;
      while (i < trs.length || pages.length === 0) {
        var first = pages.length === 0;
        var avail = capPx - (first ? beforeH : 0) - headH;
        var pick = [];
        while (i < trs.length && rowH[i] + 3 <= avail) { pick.push(i); avail -= rowH[i] + 3; i++; }
        if (!pick.length && i < trs.length) { pick.push(i); i++; }
        pages.push(pick);
        if (i >= trs.length) break;
        if (pages.length > 60) break;
      }
      /* آخر صفحة لازم تشيل الإجمالي والرصيد — لو مش فاضلها مكان، بنفتح صفحة زيادة. */
      var lastPick = pages[pages.length - 1];
      var lastUsed = (pages.length === 1 ? beforeH : 0) + headH + lastPick.reduce(function (t, k) { return t + rowH[k]; }, 0);
      if (lastUsed + tailH > capPx) pages.push([]);

      var chain = Promise.resolve();
      pages.forEach(function (pick, pi) {
        chain = chain.then(function () {
          var page = document.createElement('div');
          page.className = node.className;
          page.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + W + 'px;background:#fff';
          if (pi > 0) { before.forEach(function (ch) { page.appendChild(ch.cloneNode(true)); }); }
          var t = tbl.cloneNode(false);
          if (thead) t.appendChild(thead.cloneNode(true));
          var body = document.createElement('tbody');
          pick.forEach(function (k) { body.appendChild(trs[k].cloneNode(true)); });
          t.appendChild(body);
          var last = pi === pages.length - 1;
          if (last && tfoot) t.appendChild(tfoot.cloneNode(true));
          page.appendChild(t);
          if (last) after.forEach(function (ch) { page.appendChild(ch.cloneNode(true)); });
          document.body.appendChild(page);
          return root.html2canvas(page, { scale: 2, backgroundColor: '#ffffff', useCORS: true }).then(function (canvas) {
            var img = canvas.toDataURL('image/jpeg', 0.92);
            var w = wPt, h = canvas.height * (wPt / canvas.width);
            if (pi > 0) pdf.addPage();
            pdf.addImage(img, 'JPEG', margin, margin, w, h);
            page.remove();
          }, function (e) { page.remove(); throw e; });
        });
      });
      return chain.then(function () {
        try { box.remove(); } catch (e) { }
        pdf.save(filename || 'document.pdf');
        return true;
      });
    });
  }
  /* v206: صورة الكشف للإرسال على واتساب — نفس مستند الكشف نفسه، مش صورة من صنعنا. */
  function shareStatement(node, filename) {
    if (!node) return Promise.reject(new Error('مفيش مستند'));
    return loadJs(vendorBase() + 'html2canvas.min.js').then(function () {
      if (!root.html2canvas) throw new Error('مكتبة الصورة ماتحمّلتش');
      return root.html2canvas(node, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
    }).then(function (canvas) {
      return new Promise(function (res, rej) {
        try { canvas.toBlob(function (b) { b ? res(b) : rej(new Error('الصورة مطلعتش')); }, 'image/png'); }
        catch (e) { rej(e); }
      });
    }).then(function (blob) {
      var file = null;
      try { file = new File([blob], filename || 'statement.png', { type: 'image/png' }); } catch (e0) { file = null; }
      var nav = root.navigator || {};
      if (file && nav.canShare && nav.share && nav.canShare({ files: [file] })) {
        return nav.share({ files: [file], title: 'كشف حساب' }).then(function () { return 'shared'; })
          .catch(function (e) { if (e && (e.name === 'AbortError' || /cancel/i.test(String(e.message || '')))) return 'cancel'; throw e; });
      }
      var url = (root.URL || URL).createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = filename || 'statement.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { (root.URL || URL).revokeObjectURL(url); } catch (e) { } }, 5000);
      return 'downloaded';
    });
  }
  function docPhone() {
    try {
      var d = D() || {}, c = (d.meta && d.meta.company) || d.company || (d.ext && d.ext.company) || null;
      if (typeof c === 'string') return '';
      return String((c && (c.phone || c.mobile || c.tel)) || '').trim();
    } catch (e) { return ''; }
  }
  function bigDocHead(title, sub) {
    /* الترويسة: اللوجو + اسم الشركة وبس — مفيش سطر تليفون خالص. */
    return '<div class="bd-head">' +
      '<div class="bd-brand"><img src="' + logoUrl() + '" alt=""><div><b>' + esc(companyName()) + '</b></div></div>' +
      '<div class="bd-title"><h2>' + esc(title) + '</h2><span>' + esc(sub || '') + '</span></div>' +
      '</div>';
  }
  function wordsLine(v) {
    /* التفقيط بيرجّع HTML جاهز (بخط صغير) — بيتحط زي ما هو، وبس للقيم الموجبة. */
    try { return (v != null && isFinite(v) && v > 0 && root.HSX_TFQ) ? root.HSX_TFQ.line(v) : ''; } catch (e) { return ''; }
  }
  /* ---------- الفاتورة في نافذة كبيرة ---------- */
  /* نوع المستند مرة واحدة: بيع · شراء · مرتجع بيع · مرتجع شراء.
     بيستخدمه العنوان والنوع في كل مسارات العرض والطباعة، عشان المرتجع مايتكتبش فاتورة. */
  /* المرتجع في الباك مش دايمًا نوعه saleback/purchaseback: مرتجع الشراء بيتخزن
     بنوع purchase وبينات «فاتورة مرتجع شراء رقم …» — لازم يتعرف من البيان كمان. */
  /* مستند «فاتورة» حقيقية: مش رصيد افتتاحي ومش سداد نقدي. المرتجعات مستنداتها بتتحسب لوحدها. */
  function isOpeningRow(v) {
    if (!v) return false;
    if (v.is_opening_row) return true;
    var fields = [v.type_raw, v.type_label, v.type, v.document_type, v.statement].map(function (x) { return String(x || '').trim(); });
    return fields.some(function (x) { return x === 'رصيد سابق' || x === 'رصيد افتتاحي'; });
  }
  function isCashRow(v) {
    if (!v || isOpeningRow(v)) return false;
    var kind = String(v.kind || '').trim().toLowerCase();
    var fields = [v.type_raw, v.type_label, v.type, v.document_type, v.statement].map(function (x) { return String(x || '').trim().toLowerCase(); });
    return v.is_cash_payment === true || kind === 'payment' || kind === 'cash_payment' || fields.some(function (x) {
      return x === 'payment' || x === 'cash_payment' || x === 'سداد نقدي' || x === 'سداد نقدى';
    });
  }
  function isPurchaseReturn(v) {
    if (!v) return false;
    var kind = String(v.kind || '').trim().toLowerCase();
    var fields = [v.type_raw, v.type_label, v.type_code, v.document_type, v.type, v.statement].map(function (x) { return String(x || '').trim().toLowerCase(); });
    return kind === 'purchaseback' || kind === 'buyback' || fields.some(function (x) {
      return x === 'purchaseback' || x === 'buyback' || /^(?:فاتورة\s+)?(?:مرتجع|رد)\s+شراء(?:\s+رقم\s+\d+)?$/.test(x);
    });
  }
  function isPurchaseDocument(v) {
    if (!v || isOpeningRow(v) || isCashRow(v) || isReturnDoc(v)) return false;
    var kind = String(v.kind || '').trim().toLowerCase();
    var fields = [v.type_raw, v.type_label, v.type_code, v.document_type, v.type, v.statement].map(function (x) { return String(x || '').trim().toLowerCase(); });
    return kind === 'purchase' || kind === 'buy' || fields.some(function (x) {
      return x === 'purchase' || x === 'buy' || /^فاتورة\s+شراء(?:\s+رقم\s+\d+)?$/.test(x);
    });
  }
  /* v226: تعريف واحد مكتوب لعدد المستندات — نفس عدد الصفوف اللي في البيانات بالظبط،
     ومكوّن من بنود بتتجمع للرقم نفسه (مفيش صف بيدخل أو بيطلع من غير ما يبان). */
  function docCounts() {
    var src = invoices();
    var c = { total: 0, sale: 0, buy: 0, retSale: 0, retBuy: 0, cash: 0, open: 0, rowsTotal: 0, dup: 0 };
    try { var __d0 = D() || {}; c.rowsTotal = ((__d0.sourceInvoices && __d0.sourceInvoices.length) ? __d0.sourceInvoices.length : src.length); } catch (e0) { c.rowsTotal = (src || []).length; }
    (src || []).forEach(function (v) {
      if (!v) return;
      c.total++;
      if (isOpeningRow(v)) { c.open++; c.openInSrc = (c.openInSrc || 0) + 1; return; }
      if (isCashRow(v)) { c.cash++; return; }
      if (isReturnDoc(v)) {
        var ki = docKind(v);
        if (ki.isBuy) c.retBuy++; else c.retSale++;
        return;
      }
      if (String(v.kind || 'sale') === 'purchase') c.buy++; else c.sale++;
    });
    /* الصفوف اللي مش مستندات = أرصدة افتتاحية + أرقام فواتير شراء مكررة (اتوحّدت).
       الأرصدة الافتتاحية بتتعدّ من صفوف المصدر (sourceInvoices) — لأنها بتتشال من
       قايمة المستندات وهي بتتبني. */
    try {
      var __d1 = D() || {};
      var __all = (__d1.sourceInvoices && __d1.sourceInvoices.length) ? __d1.sourceInvoices : (src || []);
      c.rowsTotal = __all.length;
      var __open = 0;
      __all.forEach(function (v) { if (v && isOpeningRow(v)) __open++; });
      c.open = __open;
    } catch (e1) { }
    c.dup = Math.max(0, c.rowsTotal - c.total - c.open);
    /* v228: الرقم الرئيسي = المستندات بس. `c.total` كان بيعدّ صفوف الأرصدة الافتتاحية
       كمان (لأن invoices() بترجّع كل الصفوف)، فكان بيطلع 10,528 بدل 9,920. */
    c.allRows = c.total;
    /* المستندات = الصفوف اللي اتلفّ عليها ناقص الأرصدة الافتتاحية اللي كانت جوّاها.
       (لو القايمة اللي اتلفّ عليها أصلاً مش فيها أرصدة، مفيش طرح — الرقم يفضل صح). */
    c.total = Math.max(0, c.total - (c.openInSrc || 0));
    c.openAll = c.open;
    return c;
  }
  function docNonText() {
    var c = docCounts();
    return 'أرصدة افتتاحية ' + (c.openAll || c.open || 0).toLocaleString('en-US') + (c.dup ? (' · أرقام فواتير شراء مكررة ' + c.dup.toLocaleString('en-US')) : '');
  }
  function docCountsText() {
    var c = docCounts();
    return 'بيع ' + c.sale.toLocaleString('en-US') + ' · شراء ' + c.buy.toLocaleString('en-US') +
      ' · مرتجع بيع ' + c.retSale.toLocaleString('en-US') + ' · مرتجع شراء ' + c.retBuy.toLocaleString('en-US') +
      ' · سداد نقدي ' + c.cash.toLocaleString('en-US');
    /* v229: مفيش ذيل «أرصدة افتتاحية» هنا — مجموع السطر لازم يساوي «المستندات» بالحرف.
       الأرصدة الافتتاحية ليها سطرها المنفصل تحت. */
  }
  function realInvoiceStats() {
    var d = D() || {};
    var src = (d.sourceInvoices && d.sourceInvoices.length) ? d.sourceInvoices : invoices();
    var sale = 0, buy = 0, retSale = 0, retBuy = 0, retSaleVal = 0, retBuyVal = 0, openRows = 0, cashRows = 0;
    (src || []).forEach(function (v) {
      if (!v) return;
      if (isReturnDoc(v)) {
        var ki = docKind(v);
        if (ki.isBuy) { retBuy++; retBuyVal += returnValue(v); buy++; }   /* مرتجع الشراء مستند شراء عند المورد */
        else { retSale++; retSaleVal += returnValue(v); }
        return;
      }
      if (isOpeningRow(v)) { openRows++; return; }
      if (isCashRow(v)) { cashRows++; return; }
      var k = String(v.kind || 'sale');
      if (k === 'purchase') buy++; else sale++;
    });
    return {
      /* v236: الإجمالي = كل المستندات (بيع + شراء + مرتجع بيع + سداد نقدي) = docCounts().total. */
      sale: sale, buy: buy, total: sale + buy + retSale + cashRows,
      retSale: retSale, retBuy: retBuy,
      retSaleVal: Math.round(retSaleVal * 100) / 100, retBuyVal: Math.round(retBuyVal * 100) / 100,
      openRows: openRows, cashRows: cashRows
    };
  }
  function isReturnDoc(v) {
    if (!v) return false;
    var k = String(v.kind || '').trim().toLowerCase();
    if (k === 'saleback' || k === 'purchaseback' || k === 'buyback' || k === 'return' || k === 'back') return true;
    var fields = [v.type_raw, v.type_label, v.type_code, v.document_type, v.type, v.statement].map(function (x) { return String(x || '').trim().toLowerCase(); });
    return fields.some(function (type) {
      return type === 'saleback' || type === 'purchaseback' || type === 'buyback' || type === 'return' || type === 'back' ||
        /^(?:فاتورة\s+)?(?:مرتجع|رد)\s+(?:بيع|شراء)(?:\s+رقم\s+\d+)?$/.test(type);
    });
  }
  function docKind(v) {
    v = v || {};
    var k = String(v.kind || 'sale');
    var ret = isReturnDoc(v);
    var fields = [v.type_raw, v.type_label, v.type_code, v.document_type, v.type, v.statement].map(function (x) { return String(x || '').trim().toLowerCase(); });
    var isBuy = k === 'purchase' || k === 'purchaseback' || k === 'buy' || k === 'buyback' || isPurchaseReturn(v) ||
      fields.some(function (type) { return type === 'purchase' || type === 'buy' || /^(?:فاتورة\s+)?(?:مرتجع|رد)\s+شراء(?:\s+رقم\s+\d+)?$/.test(type); });
    var badge = 'فاتورة';
    if (ret) badge = isBuy ? 'مرتجع شراء' : 'مرتجع بيع';
    else if (k === 'purchase' || k === 'buy') badge = 'فاتورة شراء';
    else if (k === 'sale') badge = 'فاتورة بيع';
    return { kind: k, isRet: ret, isBuy: isBuy, badge: badge };
  }
  /* أرقام المستند: في الفاتورة العادية عمود «الدائن» في الشراء هو القيمة و«المدين» هو المدفوع،
     وفي البيع العكس. في المرتجع القيمة هي إجمالي المستند نفسه، والمرتجع بيتقفل بالكامل
     (السداد = قيمته) إلا لو فيه عمود مدفوع بقيمة أكبر من صفر. */
  function docMoney(v) {
    var ki = docKind(v);
    if (ki.isRet) {
      /* المرتجع مابيتقفلش بسداد — قيمته بترجع من رصيد الطرف. */
      return { total: returnValue(v), paid: 0 };
    }
    return {
      total: ki.isBuy ? num(v.creditor != null ? v.creditor : v.total) : num(v.total),
      paid: ki.isBuy ? num(v.debtor) : num(v.creditor)
    };
  }
  /* قيمة المرتجع اللي بتقلّل رصيد الطرف: إجمالي المستند، وإلا العمود اللي شايل القيمة.
     المرتجع مش «فاتورة اتقفلت بسداد» — هو مبلغ بيرجع من رصيد الطرف. */
  function returnValue(v) {
    if (!v) return 0;
    var ki = docKind(v);
    var gross = num(v.total);
    var cands = [gross == null ? null : (gross - (num(v.discount) || 0)), ki.isBuy ? num(v.debtor) : num(v.creditor), ki.isBuy ? num(v.creditor) : num(v.debtor)];
    for (var i = 0; i < cands.length; i++) { if (cands[i] != null && cands[i] !== 0) return Math.abs(cands[i]); }
    return 0;
  }
  /* اتجاه الرصيد ومسمّاه: المورد علينا/لنا عنده، والعميل عليه/ليه عندنا. */
  function balDir(isSup, bal) {
    var b = Math.round((Number(bal) || 0) * 100) / 100;
    if (b > 0.009) return { dir: 1, text: isSup ? 'علينا له' : 'عليه', abs: b };
    if (b < -0.009) return { dir: -1, text: isSup ? 'لنا عنده' : 'ليه عندنا', abs: Math.abs(b) };
    return { dir: 0, text: 'متصفّي', abs: 0 };
  }
  function invoiceDocBig(v) {
    var ki = docKind(v);
    var isBuy = ki.isBuy;
    var isRet = ki.isRet;
    var badge = ki.badge;
    var party = String(v.customer_name || v.supplier_name || '').trim();
    if (!party) { var c = isBuy ? supplierRow(v.supplier_code) : customerRow(v.customer_code); party = c && String(c.name || '').trim() ? String(c.name).trim() : ''; }
    var lines = v.lines || [];
    var dm = docMoney(v);
    var total = dm.total;
    var paid = dm.paid;
    var disc = num(v.discount);
    var rem = (total !== null && paid !== null) ? Math.round((total - paid) * 100) / 100 : null;
    var prior = priorBalance(v);
    /* المرتجع بيقلّل الرصيد: الإجمالي = قديم − قيمة المرتجع، والسداد صفر. */
    var im = isRet ? invMath(-Math.abs(total || 0), 0, prior) : invMath(total, paid, prior);
    var dueAll = im.due, sumAll = im.sum, overAll = im.over;
    var body = lines.map(function (l, i) {
      var q = num(l.qty), pr = num(l.price), qb = num(l.qty_base);
      var cnt = (qb !== null && q !== null && q > 0 && qb > q) ? (Math.round((qb / q) * 1000) / 1000) : null;
      var tot = num(l.total); if (tot === null && q !== null && pr !== null) tot = Math.round(q * pr * 100) / 100;
      return '<tr><td class="n">' + (i + 1) + '</td><td>' + esc(l.item_name || l.item_code || '') + '</td>' +
        '<td>' + esc(l.unit || 'غير متاح') + '</td>' +
        '<td class="n">' + (q == null ? 'غير متاح' : money(q)) + '</td>' +
        '<td class="n">' + (pr == null ? 'غير متاح' : money(pr)) + '</td>' +
        '<td class="n">' + (tot == null ? 'غير متاح' : money(tot)) + '</td></tr>';
    }).join('');
    return '<div class="bd">' +
      bigDocHead(badge + ' رقم ' + String(v.number || ''), (isoToDmy(normDate(v.date)) || normDate(v.date) || '')) +
      '<div class="bd-meta">' +
        '<span><b>' + (isBuy ? 'المورد:' : 'العميل:') + '</b> <button type="button" class="bd-link" data-bd-party="' + esc(String(isBuy ? (v.supplier_code || '') : (v.customer_code || ''))) + '" data-bd-kind="' + (isBuy ? 'supplier' : 'customer') + '">' + esc(party || 'غير متاح (غير مسجل في مستند المصدر)') + '</button></span>' +
        '<span><b>الكود:</b> ' + esc(String(isBuy ? (v.supplier_code || 'غير متاح (غير مسجل)') : (v.customer_code || 'غير متاح (غير مسجل)'))) + '</span>' +
        (repByNotes(v) ? '<span><b>المندوب:</b> ' + esc(repByNotes(v)) + '</span>' : '') +
        '<span><b>التاريخ:</b> ' + esc(isoToDmy(normDate(v.date)) || 'غير متاح (التاريخ غير مسجل)') + '</span>' +
        '<span><b>عدد الأصناف:</b> ' + lines.length + '</span>' +
      '</div>' +
      /* الترتيب المتفق عليه: الأصناف ← الملاحظات ← الأرقام الخمسة (فاتورة · قديم · إجمالي · سداد · باقي). */
      '<table class="bd-tbl"><thead><tr><th>#</th><th>الصنف</th><th>الوحدة</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>' +
        (body || '<tr><td colspan="6" class="bd-empty">سطور الأصناف غير متاحة في هذه النسخة.</td></tr>') +
      '</tbody></table>' +
      (lines.some(function (l) { return num(l.qty) === null || !String(l.unit || '').trim() || num(l.price) === null || (num(l.total) === null && (num(l.qty) === null || num(l.price) === null)) || num(l.qty_base) === null; })
        ? '<div class="hint" style="white-space:normal">سبب «غير متاح»: الحقل غير موجود في بيانات السطر؛ وعمود العدد يحتاج معامل تعبئة مسجلًا.</div>' : '') +
      (disc ? ('<div class="bd-meta" style="margin-top:10px"><span><b>الخصم:</b> ' + money(disc) + '</span></div>') : '') +
      (noteOfInvoice(v) ? ('<div class="bd-note"><b>ملاحظات:</b> ' + esc(noteOfInvoice(v)) + '</div>') : '') +
      '<div class="bd-big3 bd-big4">' +
        '<div><span>فاتورة</span><b>' + money(total) + '</b></div>' +
        '<div><span>قديم</span><b>' + money(im.prior < 0 ? -im.prior : im.prior) + '</b></div>' +
        '<div><span>إجمالي</span><b>' + money(im.sum) + '</b></div>' +
        '<div class="pay"><span>سداد</span><b>' + money(paid) + '</b></div>' +
        (function () {
          if (isRet) {
            var d0 = balDir(isBuy, dueAll);
            /* في المرتجع: طالما لسه في رصيد → «باقي» / «الباقي للمورد»،
               ولو المرتجع زاد عن الرصيد → «ليه عندنا» / «لنا عنده». */
            var lbl0 = d0.dir < 0 ? d0.text : (isBuy ? 'الباقي للمورد' : 'باقي');
            return '<div class="due"><span>' + esc(lbl0) + '</span><b>' + money(d0.abs) + '</b></div>';
          }
          return '<div class="due"><span>' + (isBuy ? 'الباقي للمورد' : 'باقي') + '</span><b>' + money(dueAll < 0 ? 0 : dueAll) + '</b></div>';
        })() +
      '</div>' +
      (overAll > 0 ? ('<div class="hint" style="margin:-6px 0 12px;font-size:13px;color:#15803d">دفع زيادة ' + money(overAll) + '</div>') : '') +
      /* المبلغ كتابة تحت الأرقام الخمسة بس — الرقم نفسه مكتوب فوق، فمفيش تكرار. */
      (dueAll > 0 && wordsLine(dueAll) ? ('<div class="bd-words">' + wordsLine(dueAll) + '</div>') : '') +
      '<div class="bd-links"><b>مرتبط بـ:</b> ' +
        '<button type="button" class="bd-link" data-bd-party="' + esc(String(isBuy ? (v.supplier_code || '') : (v.customer_code || ''))) + '" data-bd-kind="' + (isBuy ? 'supplier' : 'customer') + '">' + esc((isBuy ? 'المورد ' : 'العميل ') + (party || '')) + '</button>' +
        ' · <span>' + lines.length + ' صنف</span>' +
      '</div>' +
      '<div class="bd-foot"><span>' + esc(companyName()) + '</span><span>طُبعت من منصة الحاج سلامة · ' + esc(new Date().toLocaleDateString('ar-EG')) + '</span></div>' +
      '</div>';
  }
  /* رصيد الطرف قبل الفاتورة دي — من حركاته اللي تاريخها قبل تاريخ الفاتورة. */
  function priorBalance(v) {
    var isBuy = String(v.kind || '') === 'purchase' || String(v.kind || '') === 'purchaseback';
    var code = isBuy ? v.supplier_code : v.customer_code;
    var d = normDate(v.date) || '';
    if (!code || !d) return 0;
    var mv = partyMoves(isBuy ? 'supplier' : 'customer', code);
    var sum = 0;
    (mv.rows || []).forEach(function (m) {
      var md = String(m.date || '');
      if (!md || md >= d) return;
      sum += (m.amount || 0) - (m.paid || 0);
    });
    return Math.round(sum * 100) / 100;
  }
  function openInvoiceBig(v) {
    bigDocCss();
    var old = document.getElementById('hsxInvOv'); if (old) old.remove();
    var ov = document.createElement('div');
    ov.id = 'hsxInvOv';
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(2,6,23,.78);overflow:auto;display:flex;align-items:flex-start;justify-content:center;padding:0';
    ov.innerHTML = '<div style="background:#fff;width:100%;max-width:1000px;min-height:100%;margin:0 auto;padding:14px 16px 28px">' +
      '<div style="display:flex;gap:8px;justify-content:space-between;align-items:center;margin-bottom:10px;position:sticky;top:0;background:#fff;padding:6px 0;z-index:2;border-bottom:1px solid #e2e8f0">' +
        '<div style="display:flex;gap:8px">' +
          '<button type="button" class="chip" id="hsxInvOvPrint">طباعة</button>' +
          '<button type="button" class="chip" id="hsxInvOvPdf">PDF</button>' +
        '</div>' +
        '<button type="button" class="chip chip-quiet" id="hsxInvOvClose">إغلاق ✕</button>' +
      '</div>' + invoiceDocBig(v) + '</div>';
    document.body.appendChild(ov);
    /* الرجوع: الإغلاق بيرجّع المستخدم لنفس الشاشة اللي فتح منها الفاتورة بنفس الفلتر،
       وزرار رجوع المتصفح/الموبايل بيقفل النافذة بس — مش بيخرجه من المنصة. */
    /* مفيش pushState من عندنا: openInvoice بيحط مستوى «invoice» في الهيستوري،
       والإغلاق بيرجع خطوة واحدة فتشتغل شاشة المنصة اللي فتحنا منها (نفس الفلتر والتمرير). */
    var pushed = !!(history.state && history.state.hsx);
    function close(viaPop) {
      if (!ov.parentNode) return;
      ov.remove();
      document.removeEventListener('keydown', esc2);
      window.removeEventListener('popstate', popH);
      /* مش بنعمل history.back() من الإغلاق: ممكن يخرج من المنصة لو النافذة اتفتحت على طول.
         بنحوّل المستوى الحالي لمستوى قائمة عادي، فالرجوع بعد كده ما يفتحش الفاتورة تاني. */
      if (!viaPop && pushed) { pushed = false; try { history.replaceState({ hsx: { level: 'list' } }, '', location.href); } catch (e) { } }
    }
    function esc2(e) { if (e.key === 'Escape') close(false); }
    function popH() { close(true); }
    window.addEventListener('popstate', popH);
    ov.querySelector('#hsxInvOvClose').onclick = function () { close(false); };
    ov.querySelector('#hsxInvOvPrint').onclick = function () { printVia('<style>' + BIGDOC_CSS + '</style>' + invoiceDocBig(v)); };
    ov.querySelector('#hsxInvOvPdf').onclick = function () {
      toast('بيجهّز الـPDF…');
      pdfFromNode(ov.querySelector('.bd'), 'invoice-' + String(v.number || '') + '.pdf').then(function () { toast('اتنزّل PDF'); })
        .catch(function (e) { toast('مش قادر يعمل PDF: ' + String(e && e.message || e), 'error'); });
    };
    ov.onclick = function (e) { if (e.target === ov) close(false); };
    /* «مرتبط بـ»: أي اسم طرف في المستند بيفتح بطاقته (العميل/المورد) */
    Array.prototype.forEach.call(ov.querySelectorAll('[data-bd-party]'), function (b) {
      b.onclick = function (ev) {
        ev.stopPropagation();
        var code = b.getAttribute('data-bd-party'), kind = b.getAttribute('data-bd-kind') || 'customer';
        if (!code) return;
        close(false);
        try { openParty(kind, code); } catch (e) {}
      };
    });
    document.addEventListener('keydown', esc2);
  }
  /* ---------- كشف الحساب ---------- */
  var stKind = 'cust', stPick = '', stFrom = '', stTo = '';
  /* v206: الفترة بتتفتكر لكل عميل/مورد — رجع لنفس الشخص تلاقي تاريخيك زي ما سبتهم. */
  var stPeriodParty = '';
  function stPeriodAll() {
    try { return JSON.parse(localStorage.getItem('hsx.stPeriod.v1') || '{}') || {}; } catch (e) { return {}; }
  }
  function stPeriodGet(kind, code) {
    var m = stPeriodAll(), k = (m[kind] || {})[String(code)];
    return k && (k.f || k.t) ? k : null;
  }
  function stPeriodSet(kind, code, f, t) {
    try {
      var m = stPeriodAll();
      m[kind] = m[kind] || {};
      m[kind][String(code)] = { f: f || '', t: t || '' };
      localStorage.setItem('hsx.stPeriod.v1', JSON.stringify(m));
    } catch (e) { }
  }
  /* من كارت العميل/المورد: الكشف على طول بالفترة المحفوظة. */
  function stOpenFor(kind, name) {
    stKind = kind === 'sup' ? 'sup' : 'cust';
    stPick = String(name || '');
    stPeriodParty = '';
    try { closeDrawer(); } catch (e) { }
    renderStatement(stKind);
    try { scrollTopNow(); } catch (e) { }
  }
  function stResolve(kind, q) {
    q = String(q || '').trim(); if (!q) return null;
    if (kind === 'sup') {
      var allS = supplierRows();
      return allS.filter(function (x) { return normCode(x.code) === normCode(q); })[0] ||
             allS.filter(function (x) { return matchQ(q, [x.name, x.code]); })[0] || null;
    }
    var allC = (D() || {}).customers || [];
    return allC.filter(function (c) { return normCode(c.code) === normCode(q); })[0] ||
           allC.filter(function (c) { return matchQ(q, [c.name, c.code]); })[0] || null;
  }
  function stRows(kind, code, from, to) {
    var isSup = kind === 'sup';
    var mv = partyMoves(isSup ? 'supplier' : 'customer', code);
    var out = [], open = 0;
    /* نفس منطق «حساباتي»:
       العميل: فاتورة بيع = مدين · مرتجع بيع = دائن · دفعة = دائن · الرصيد = مدين − دائن.
       المورد: فاتورة شراء = دائن · مرتجع شراء = مدين · سداد = مدين · الرصيد = دائن − مدين. */
    function effect(r) { return isSup ? (r.credit - r.debit) : (r.debit - r.credit); }
    (mv.rows || []).forEach(function (m) {
      var d = String(m.date || '');
      var debit = 0, credit = 0, lbl = '';
      if (m.type === 'invoice') {
        if (isSup) { credit = Math.max(0, m.amount || 0); debit = Math.max(0, m.paid || 0); lbl = 'فاتورة شراء'; }
        else { debit = Math.max(0, m.amount || 0); credit = Math.max(0, m.paid || 0); lbl = 'فاتورة بيع'; }
      } else if (m.type === 'return') {
        if (isSup) { debit = Math.abs(m.amount || 0); credit = Math.max(0, m.retCredit || 0); lbl = 'مرتجع شراء'; }
        else { credit = Math.abs(m.amount || 0); lbl = 'مرتجع بيع'; }
      } else if (m.type === 'payment') {
        if (isSup) { debit = Math.max(0, m.paid || 0); lbl = 'سداد نقدي'; }
        else { credit = Math.max(0, m.paid || 0); lbl = 'سداد نقدي'; }
      } else if (m.type === 'opening') {
        /* الافتتاحي موجب = العميل عليه / المورد علينا */
        if ((m.amount || 0) >= 0) { if (isSup) credit = m.amount || 0; else debit = m.amount || 0; }
        else { if (isSup) debit = Math.abs(m.amount || 0); else credit = Math.abs(m.amount || 0); }
        lbl = 'رصيد سابق';
      } else return;
      var inR = (!from || !d || d >= from) && (!to || !d || d <= to);
      if (!inR) { open = Math.round((open + (isSup ? credit - debit : debit - credit)) * 100) / 100; return; }
      var __nt = String(m.notes || '').trim();
      if (__nt && lbl && __nt.indexOf(lbl) === 0) __nt = __nt.slice(lbl.length).replace(/^[\s\-·:]+/, '').trim();
      out.push({ date: d, type: m.type, label: lbl, number: String(m.number || ''), debit: debit, credit: credit, note: __nt });
    });
    /* المتبقي لازم يطابق شاشة العملاء/الموردين بالقرش. لو مجموع الحركات
       اللي بنعرضها مايوصّلش لنفس الرصيد (رصيد افتتاحي أو سطور مش مفصّلة)،
       الفرق بيتحط في «رصيد سابق» بدل ما الرقم يختلف بين شاشتين. */
    var target = null;
    try {
      if (isSup) {
        var sp = supplierRow(code);
        target = (to && balancesAsOf(to) && balancesAsOf(to).sup[normCode(code)]) ? Math.round((balancesAsOf(to).sup[normCode(code)].bal) * 100) / 100 : (sp ? num(sp.balance) : null);
      } else {
        /* v243: الكشف ياخد نفس رقم الشاشة بالحرف — نفس الدالة، مش حساب تاني. */
        var __cu = null;
        try { ((D() || {}).customers || []).forEach(function (x) { if (x && normCode(x.code) === normCode(code)) __cu = x; }); } catch (eCu) { __cu = null; }
        target = __cu ? custBal(__cu) : custBalAsOf({ code: code }, to || '');
      }
    } catch (e) { target = null; }
    var raw = Math.round((open + out.reduce(function (t, r) { return t + effect(r); }, 0)) * 100) / 100;
    /* v214 (قرار المالك): مفيش حشو صامت في «رصيد سابق».
       - عميل رصيده كله جاي من ملف المديونات ومفيش عليه أي حركة → سطر افتتاحي ظاهر
         باسم مصدره، فمجموع الصفوف يساوي الرصيد اللي فوق بالقرش (الـ9 عملاء = 9,678).
       - عميل عنده حركات → الرأس بياخد ناتج الحساب نفسه (218 = 27,363.87) بدل ما
         الفرق يتخبي في رصيد سابق. */
    if (target != null && isFinite(target)) {
      var diff = Math.round((target - raw) * 100) / 100;
      if (Math.abs(diff) >= 0.005 && !out.length && Math.abs(open) < 0.005) {
        var dr = Math.abs(diff);
        out.unshift({ date: '', type: 'opening', label: 'رصيد افتتاحي', number: '',
          debit: isSup ? (diff < 0 ? dr : 0) : (diff > 0 ? dr : 0),
          credit: isSup ? (diff > 0 ? dr : 0) : (diff < 0 ? dr : 0),
          note: 'من ملف المديونات' });
      } else if (Math.abs(diff) >= 0.005) {
        /* v242: الكشف لازم يقفل على نفس رقم الشاشة بالقرش. الفرق (رصيد أول المدة اللي
           في بطاقة العميل ومش في الحركات) بيظهر **سطر صريح** باسمه — زي ما حساباتي
           بيعرضه — مش حشو صامت ولا رقم مخفي. */
        var dr2 = Math.abs(diff);
        out.unshift({ date: '', type: 'opening', label: 'رصيد سابق', number: '',
          debit: isSup ? (diff < 0 ? dr2 : 0) : (diff > 0 ? dr2 : 0),
          credit: isSup ? (diff > 0 ? dr2 : 0) : (diff < 0 ? dr2 : 0),
          note: '' });
      }
    }
    var run = open, sD = 0, sC = 0;
    out.forEach(function (r) {
      sD = Math.round((sD + r.debit) * 100) / 100;
      sC = Math.round((sC + r.credit) * 100) / 100;
      run = Math.round((run + effect(r)) * 100) / 100;
      r.bal = run;
    });
    return { rows: out, open: open, debit: sD, credit: sC, rest: run };
  }
  function stDoc(kind, party, code, data, from, to) {
    /* v243: كشف ناقص المصدر بيتطبع بعلامة واضحة — ممنوع يطلع كأنه نهائي. */
    var __gapBanner = srcGaps().any ? ('<div style="border:2px solid #b45309;background:#fef3c7;color:#7c2d12;padding:8px 10px;border-radius:8px;margin:8px 0;font-weight:800;font-size:13px">⚠ كشف غير مكتمل — ' + esc(srcGapText()) + '</div>') : '';
    /* v206: الكشف للناس العادية — أربعة أعمدة بس: التاريخ · البيان · عليه · دفع.
       مفيش «مدين/دائن» ومفيش عمود رصيد جاري. الإجمالي في سطر، والباقي في صندوق كبير. */
    var isSup = kind === 'sup';
    var per = (!from && !to) ? 'كل الفترة' : ('من ' + (isoToDmy(from) || 'أول الحركة') + ' إلى ' + (isoToDmy(to) || 'آخر الحركة'));
    function tcls(t) { return t === 'return' ? 'bd-t-ret' : (t === 'payment' ? 'bd-t-pay' : (t === 'opening' ? 'bd-t-open' : 'bd-t-inv')); }
    var rowsHtml = data.rows.map(function (r) {
      var st = String(r.label || '');
      return '<tr><td class="n d">' + esc(isoToDmy(r.date) || 'غير متاح (التاريخ غير مسجل)') + '</td>' +
        '<td class="b"><span class="bd-ty bd-ty-' + esc(tcls(r.type).replace('bd-t-', '')) + '">' + esc(String(r.label || '')) + '</span>' +
          (r.number ? (' <span class="bd-no">' + esc(String(r.number)) + '</span>') : '') +
          (r.note ? ('<div class="bd-note">' + esc(String(r.note)) + '</div>') : '') + '</td>' +
        '<td class="n a">' + (r.debit ? money(r.debit) : '') + '</td>' +
        '<td class="n p">' + (r.credit ? money(r.credit) : '') + '</td></tr>';
    }).join('');
    if (!rowsHtml) rowsHtml = '<tr><td colspan="4" class="bd-empty">مفيش حركات في الفترة المختارة.</td></tr>';
    var rest = balDir(isSup, data.rest);
    /* v206: تسمية مختلفة للصندوقين — «إجمالي عليه» مش زي «الباقي عليه». */
    var lblTotal = isSup ? 'إجمالي طلباتنا منه' : 'إجمالي اللي عليه';
    var lblRest = isSup ? (data.rest >= 0 ? 'الباقي لينا عنده' : 'الباقي علينا له')
                        : (data.rest >= 0 ? 'الباقي عليه' : 'الباقي ليه');
    /* الرصيد اللي قبل الفترة سطر لوحده فوق الجدول، مش صف جواه —
       عشان مجموع صفوف الجدول يساوي الإجمالي اللي تحته بالظبط. */
    var openLine = (data.open && Math.abs(data.open) >= 0.005)
      ? ('<div class="bd-openline">رصيد قبل الفترة: <b>' + money(Math.abs(data.open)) + '</b> ' + esc(balDir(isSup, data.open).text) + '</div>')
      : '';
    return '<div class="bd bd-simple">' +
      bigDocHead(isSup ? 'كشف حساب مورد' : 'كشف حساب', '') +
      __gapBanner +
      '<div class="bd-who">' +
        '<div class="nm">' + esc(party || '—') + '</div>' +
        '<div class="cd">' + (isSup ? 'مورد' : 'عميل') + (code ? (' · كود ' + esc(code)) : '') + '</div>' +
      '</div>' +
      '<div class="bd-per">' + esc(per) + '</div>' +
      '<div class="bd-big3">' +
        '<div class="due"><span>' + esc(lblTotal) + '</span><b>' + money(data.debit) + '</b></div>' +
        '<div class="pay"><span>' + (isSup ? 'إجمالي اللي دفعناه' : 'إجمالي اللي دفعه') + '</span><b>' + money(data.credit) + '</b></div>' +
        '<div class="rest"><span>' + esc(lblRest) + '</span><b>' + money(rest.abs) + '</b></div>' +
      '</div>' +
      openLine +
      '<table class="bd-tbl"><thead><tr><th class="d">التاريخ</th><th class="b">البيان</th><th class="a">' + (isSup ? 'طلبناه' : 'عليه') + '</th><th class="p">' + (isSup ? 'دفعنا' : 'دفع') + '</th></tr></thead>' +
      '<tbody>' + rowsHtml + '</tbody>' +
      '<tfoot><tr><td colspan="2">الإجمالي</td><td class="n a">' + money(data.debit) + '</td><td class="n p">' + money(data.credit) + '</td></tr></tfoot></table>' +
      '<div class="bd-rest"><div class="lbl">' + esc(lblRest) + '</div><div class="val">' + money(rest.abs) + ' جنيه</div>' +
        (wordsLine(rest.abs) ? '<div class="wr">' + wordsLine(rest.abs) + '</div>' : '') + '</div>' +
      '<div class="bd-foot"><span>' + esc(companyName()) + '</span><span>طُبع من منصة الحاج سلامة · ' + esc(new Date().toLocaleDateString('ar-EG')) + '</span></div>' +
      '</div>';
  }
  function renderStatement(kind) {
    bigDocCss();
    var v = ensureView('view-reports-x');
    stKind = kind === 'sup' ? 'sup' : 'cust';
    var isSup = stKind === 'sup';
    var party = stResolve(stKind, stPick);
    /* v206: أول ما الشخص يتغيّر، بنجيب تاريخيه المحفوظين (أو نصفّر لو أول مرة). */
    if (party) {
      var _pc = String(party.code == null ? '' : party.code);
      if (stPeriodParty !== (stKind + ':' + _pc)) {
        var _sv = stPeriodGet(stKind, _pc);
        stFrom = _sv ? String(_sv.f || '') : '';
        stTo = _sv ? String(_sv.t || '') : '';
        stPeriodParty = stKind + ':' + _pc;
      }
      stPeriodSet(stKind, _pc, stFrom, stTo);
    }
    var data = party ? stRows(stKind, party.code, stFrom, stTo) : null;
    var list = isSup ? supplierRows() : ((D() || {}).customers || []);
    var opts = list.slice(0, 600).map(function (x) {
      return '<option value="' + esc(String(x.name || '')) + '">' + esc(String(x.code == null ? '' : x.code)) + '</option>';
    }).join('');
    v.innerHTML = toolbar(isSup ? 'كشف حساب مورد' : 'كشف حساب عميل', 'اختار الشخص والفترة — الكشف جاهز للطباعة') +
      '<div class="segmented" style="margin-bottom:10px">' +
        '<button type="button" class="seg-btn' + (!isSup ? ' active' : '') + '" data-st-kind="cust">عميل</button>' +
        '<button type="button" class="seg-btn' + (isSup ? ' active' : '') + '" data-st-kind="sup">مورد</button>' +
      '</div>' +
      '<div class="hsx-repfilter" style="display:flex;flex-wrap:wrap;gap:8px;align-items:end">' +
        '<label style="flex:1 1 220px">' + (isSup ? 'المورد' : 'العميل') + ' <input type="search" id="stPick" list="stList" value="' + esc(stPick) + '" placeholder="اكتب الاسم أو الكود"></label>' +
        '<div style="display:flex;gap:8px;flex:1 1 100%;min-width:0">' +
          '<label style="flex:1 1 0;min-width:0">من <input type="date" id="stFrom" dir="ltr" value="' + esc(stFrom) + '" style="width:100%"></label>' +
          '<label style="flex:1 1 0;min-width:0">إلى <input type="date" id="stTo" dir="ltr" value="' + esc(stTo) + '" style="width:100%"></label>' +
        '</div>' +
        '<button type="button" class="chip" id="stGo">اعرض</button>' +
        '<button type="button" class="chip chip-quiet" id="stClear">كل الفترة</button>' +
      '</div>' +
      '<div class="chips" style="margin:8px 0">' +
        '<button type="button" class="chip" data-st-q="today">النهاردة</button>' +
        '<button type="button" class="chip" data-st-q="month">الشهر ده</button>' +
        '<button type="button" class="chip" data-st-q="year">من أول السنة</button>' +
        '<button type="button" class="chip chip-quiet" data-st-q="all">كل الفترة</button>' +
      '</div>' +
      '<datalist id="stList">' + opts + '</datalist>' +
      '<div class="chips" style="margin:10px 0">' +
        '<button type="button" class="chip" id="stPrint"' + ((data && !srcGaps().any) ? '' : ' disabled') + ' title="' + (srcGaps().any ? 'ممنوع الطباعة: مصدر الأرصدة ناقص' : '') + '">' + ico('printer') + 'طباعة</button>' +
        '<button type="button" class="chip" id="stPdf"' + ((data && !srcGaps().any) ? '' : ' disabled') + '>PDF</button>' +
        '<button type="button" class="chip" id="stShare"' + ((data && !srcGaps().any) ? '' : ' disabled') + '>ابعت على واتساب</button>' +
        '<span class="tag tag-mute" style="align-self:center">' + (data ? (data.rows.length + ' حركة') : 'اختار الشخص') + '</span>' +
      '</div>' +
      (data ? stDoc(stKind, String(party.name || ''), String(party.code == null ? '' : party.code), data, stFrom, stTo)
            : '<div class="empty">' + (stPick ? 'مفيش ' + (isSup ? 'مورد' : 'عميل') + ' مطابق لـ«' + esc(stPick) + '».' : 'اكتب اسم ' + (isSup ? 'المورد' : 'العميل') + ' أو كوده فوق، والكشف هيظهر هنا.') + '</div>');
    Array.prototype.forEach.call(v.querySelectorAll('[data-st-kind]'), function (b) {
      b.onclick = function () { stKind = b.dataset.stKind === 'sup' ? 'sup' : 'cust'; stPick = ''; renderStatement(stKind); };
    });
    var go = function () {
      var p = v.querySelector('#stPick'); stPick = p ? p.value : '';
      var f = v.querySelector('#stFrom'), t = v.querySelector('#stTo');
      /* v204: الحقول بقت date — القيمة ISO جاهزة. لو المتصفح رجّع نص، بنحوّله. */
      var fv = f ? String(f.value || '') : '', tv = t ? String(t.value || '') : '';
      stFrom = /^\d{4}-\d{2}-\d{2}$/.test(fv) ? fv : (dmyToIso(fv) || '');
      stTo = /^\d{4}-\d{2}-\d{2}$/.test(tv) ? tv : (dmyToIso(tv) || '');
      if (stFrom && stTo && stFrom > stTo) { var tmp = stFrom; stFrom = stTo; stTo = tmp; }
      renderStatement(stKind);
    };
    /* v204: اختصارات سريعة للفترة — التاريخين ظاهرين على طول. */
    Array.prototype.forEach.call(v.querySelectorAll('[data-st-q]'), function (b) {
      b.onclick = function () {
        var q = b.dataset.stQ, d0 = new Date(), pad = function (x) { return ('0' + x).slice(-2); };
        var iso = function (dt) { return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()); };
        if (q === 'today') { stFrom = iso(d0); stTo = iso(d0); }
        else if (q === 'month') { stFrom = iso(new Date(d0.getFullYear(), d0.getMonth(), 1)); stTo = iso(new Date(d0.getFullYear(), d0.getMonth() + 1, 0)); }
        else if (q === 'year') { stFrom = iso(new Date(d0.getFullYear(), 0, 1)); stTo = iso(new Date(d0.getFullYear(), 11, 31)); }
        else { stFrom = ''; stTo = ''; }
        renderStatement(stKind);
      };
    });
    var gb = v.querySelector('#stGo'); if (gb) gb.onclick = go;
    var pb = v.querySelector('#stPick'); if (pb) { pb.onchange = go; pb.onkeydown = function (e) { if (e.key === 'Enter') go(); }; }
    var cl = v.querySelector('#stClear'); if (cl) cl.onclick = function () { stFrom = ''; stTo = ''; renderStatement(stKind); };
    var pd = v.querySelector('#stPdf');
    if (pd && data) pd.onclick = function () {
      toast('بيجهّز الـPDF…');
      pdfPagesFromNode(v.querySelector('.bd'), 'statement-' + String(party.code == null ? '' : party.code) + '.pdf').then(function () { toast('اتنزّل PDF'); })
        .catch(function (e) { toast('مش قادر يعمل PDF: ' + String(e && e.message || e), 'error'); });
    };
    var sh = v.querySelector('#stShare');
    if (sh && data) sh.onclick = function () {
      var fname = 'كشف-' + String(party.name || party.code || '').replace(/[\\\/:*?"<>|]/g, '').trim() + '.png';
      sh.disabled = true;
      toast('بيجهّز صورة الكشف…');
      shareStatement(v.querySelector('.bd'), fname).then(function (r) {
        if (r === 'shared') toast('اختار واتساب وابعت الكشف');
        else if (r === 'cancel') toast('اتلغى الإرسال');
        else toast('الصورة اتحفظت على الجهاز — ابعتها من واتساب');
      }).catch(function (e) {
        toast('مش قادر يجهّز الصورة: ' + String((e && e.message) || e), 'error');
      }).then(function () { sh.disabled = false; });
    };
    var pr = v.querySelector('#stPrint');
    if (pr && data) pr.onclick = function () { printVia('<style>' + BIGDOC_CSS + BD_SIMPLE_CSS + '</style>' + stDoc(stKind, String(party.name || ''), String(party.code == null ? '' : party.code), data, stFrom, stTo)); };
    current = 'reports';
    activate('view-reports-x', isSup ? 'كشف حساب مورد' : 'كشف حساب عميل', (isSup ? 'علينا · دفع · المتبقي' : 'عليه · دفع · المتبقي') + ' — بالعربي وبالحروف');
    reapply();
  }



  /* ---------- معادلات خالصة (بتُستخدم في الشاشة وبتتختبر لوحدها) ---------- */
  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  /* فاتورة: الإجمالي + الرصيد السابق − السداد = الرصيد بعدها */
  function invMath(total, paid, prior) {
    var t = r2(total), p = r2(paid), pr = r2(prior);
    var sum = r2(pr + t);
    var due = r2(sum - p);
    return { total: t, paid: p, prior: pr, sum: sum, due: due, over: due < 0 ? Math.abs(due) : 0 };
  }
  /* كشف: رصيد بيمشي سطر بسطر — آخر رصيد = الباقي */
  function stmtMath(rows, open) {
    var run = r2(open), d = 0, c = 0, out = [];
    (rows || []).forEach(function (x) {
      var deb = r2(x.debit), cre = r2(x.credit);
      d = r2(d + deb); c = r2(c + cre);
      run = r2(run + deb - cre);
      out.push({ date: x.date, type: x.type, label: x.label, number: x.number, debit: deb, credit: cre, bal: run });
    });
    return { rows: out, open: r2(open), debit: d, credit: c, rest: run };
  }
  /* مخزون: جرد افتتاحي + مشتريات − مبيعات */
  function stockMath(opening, purchases, sales) {
    var vals = [opening, purchases, sales];
    if (vals.some(function (v) { return v == null || v === '' || !isFinite(Number(v)); }))
      return { available: false, opening: null, in: null, out: null, balance: null, reason: 'رصيد المخزون غير متاح لأن أحد مكونات الحركة غير مقروء؛ لا يُستبدل المفقود بصفر.' };
    var o = Number(opening), p = Number(purchases), s = Number(sales);
    return { available: true, opening: o, in: p, out: s, balance: Math.round((o + p - s) * 100) / 100 };
  }

  /* ===================== مصادر الملفات + المطابقة =====================
     المستخدم بيرفع الباك + ملفات (مبيعات · مشتريات · دفعات · مديونات · جرد).
     كل ملف ليه زرار وحالة وتاريخ. الربط بالاسم المطبَّع + رقم الفاتورة،
     وأي اسم مش متطابق يتحط في قايمة لوحده — مفيش دمج تقريبي. */
  var SRC_KEY = 'hsx-src-v1';
  /* الأربعة المعتمدة للرفع اليومي — كل ملف بيستبدل اللي قبله، مش بيتجمع. */
  /* v196 (قرار المالك): أربع مصادر بس. المشتريات والدفعات من الباك. */
  var SRC_SLOTS = [
    { id: 'bak', name: 'الباك', hint: 'العملاء · الموردين · الأصناف والوحدات · الأرصدة الافتتاحية · المشتريات والدفعات' },
    { id: 'sales', name: 'المبيعات', hint: 'الفواتير + اسم البائع + الإجمالي/المدفوع/الباقي' },
    /* v243: ملف الدفعات بقى مصدر أساسي زي المبيعات — من غيره السدادات الممسوحة مش بتتستبعد. */
    { id: 'pay', name: 'الدفعات', hint: 'تقرير دفعات العملاء (التاريخ · المبلغ · اسم العميل) — مرجع السدادات النقدية' },
    { id: 'debts', name: 'المديونات', hint: 'رصيد كل عميل النهائي (+ الموبايل) — للمطابقة بالقرش' },
    { id: 'stock', name: 'جرد المخزون', hint: 'كمية افتتاحية لكل صنف من أول يوم' }
  ];
  /* مسارات قديمة (ملفات اترفعت قبل كده) — بتتقري لو موجودة، بس مش بتغذي أي رقم. */
  var SRC_LEGACY = ['payments', 'purch'];
  var __srcRows = {};   /* صفوف الملفات المقروءة (بتتحفظ على الجهاز تحت) */
  var __srcLines = {};  /* سطور الأصناف من ملف المبيعات — لو الملف فيه عمود صنف وسعر */
  function srcState() { try { return JSON.parse(root.localStorage.getItem(SRC_KEY) || '{}') || {}; } catch (e) { return {}; } }
  /* v208: قرار المالك — صفر تخزين دائم للبيانات (لا خام ولا مشتقات). */
  /* v208: التخزين المحلي شغال لحد ما هجرة «صفر تخزين» تتأكد على جهاز حقيقي. */
  var PERSIST_LOCAL = true;
  function srcSave(st) { if (!PERSIST_LOCAL) return; try { root.localStorage.setItem(SRC_KEY, JSON.stringify(st || {})); } catch (e) { } }

  /* ---------- تخزين صفوف الملفات على الجهاز (IndexedDB) ----------
     قبل كده الصفوف كانت في الذاكرة بس: أول إعادة تحميل تمسحها، فقائمة الأسعار
     والمناديب يرجعوا فاضيين والملف يبان كأنه ماترفعش. */
  var SRC_DB = 'hsx-src-v1', SRC_STORE = 'rows';
  function srcDbOpen() {
    return new Promise(function (ok, no) {
      try {
        if (!root.indexedDB) { no(new Error('مفيش IndexedDB')); return; }
        var r = root.indexedDB.open(SRC_DB, 1);
        r.onupgradeneeded = function () { try { if (!r.result.objectStoreNames.contains(SRC_STORE)) r.result.createObjectStore(SRC_STORE); } catch (e) { } };
        r.onsuccess = function () { ok(r.result); };
        r.onerror = function () { no(r.error || new Error('مفيش IndexedDB')); };
      } catch (e) { no(e); }
    });
  }
  function srcDbPut(id, rec) {
    /* v208: مفيش تخزين دائم — الصفوف في الذاكرة بس. */
    if (!PERSIST_LOCAL) return Promise.resolve(false);
    return srcDbOpen().then(function (db) {
      return new Promise(function (ok, no) {
        try {
          var t = db.transaction(SRC_STORE, 'readwrite');
          t.objectStore(SRC_STORE).put(rec, String(id));
          t.oncomplete = function () { try { db.close(); } catch (e) { } ok(true); };
          t.onerror = function () { try { db.close(); } catch (e) { } no(t.error || new Error('الحفظ فشل')); };
          t.onabort = function () { try { db.close(); } catch (e) { } no(t.error || new Error('الحفظ اتلغى')); };
        } catch (e) { no(e); }
      });
    }).catch(function () { return false; });
  }
  function srcDbAll() {
    return srcDbOpen().then(function (db) {
      return new Promise(function (ok) {
        var out = {};
        try {
          var t = db.transaction(SRC_STORE, 'readonly');
          var cur = t.objectStore(SRC_STORE).openCursor();
          cur.onsuccess = function () { var c = cur.result; if (c) { out[String(c.key)] = c.value; c.continue(); } };
          t.oncomplete = function () { try { db.close(); } catch (e) { } ok(out); };
          t.onerror = function () { try { db.close(); } catch (e) { } ok(out); };
          t.onabort = function () { try { db.close(); } catch (e) { } ok(out); };
        } catch (e) { ok(out); }
      });
    }).catch(function () { return {}; });
  }
  /* استرجاع صفوف الملفات بعد إعادة التحميل — والصفوف بترجع للذاكرة قبل أي رسم. */
  var __srcHydrated = false;
  function srcHydrate() {
    if (__srcHydrated) return Promise.resolve(false);
    __srcHydrated = true;
    return srcDbAll().then(function (all) {
      var any = false;
      Object.keys(all || {}).forEach(function (k) {
        var v = all[k];
        if (!v) return;
        if (Array.isArray(v.rows) && v.rows.length) { __srcRows[k] = v.rows; any = true; }
        if (Array.isArray(v.lines) && v.lines.length) { __srcLines[k] = v.lines; any = true; }
      });
      if (any) {
        /* v189: الملفات اللي راجعة من التخزين لازم تطبّق أرصدتها فورًا — وإلا بعد إعادة
           التحميل الشاشات ترجع لأرصدة الباك والرقم يختلف عن رقم الشاشة التانية. */
        try { root.__HSX_CACHE = null; } catch (e1) {}
        try { if (typeof computeOnce === 'function') computeOnce(true); } catch (e2) {}
        try { if (typeof applyDebtsBalances === 'function') applyDebtsBalances(); } catch (e3) {}
        try { root.__hsDashDone = false; root.__hsDashHtml = null; root.__hsDashData = null; } catch (e0) { }
        try { root.dispatchEvent(new Event('hsbi-local-data')); } catch (e) { }
        try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (e) { }
        try { if (typeof rerenderCurrent === 'function') setTimeout(function () { try { rerenderCurrent(); } catch (eR) {} }, 80); } catch (e5) { }
      }
      return any;
    });
  }
  /* v178: تطبيق أرصدة ملف المديونات على بطاقات العملاء — مباشرة وبلا كاش.
     الملف هو أساس رصيد العميل؛ اللي مش في الملف يفضل على رصيد الباك،
     وأي اسم في الملف مش موجود في الباك بيتضاف بدل ما يتسقط. */
  function applyDebtsBalances() {
    var d = D() || {}, debtRows = srcFileRows('debts') || [], salesRows = srcFileRows('sales') || [], paymentRows = srcFileRows('pay') || [];
    if (!debtRows.length || !(d.customers || []).length) return 0;
    var rec = null; try { rec = reconcileNow(); } catch (e) { rec = null; }
    var matched = Object.create(null), debtNames = Object.create(null), applied = 0;
    (rec && rec.matched || []).forEach(function (r) {
      if (!r || r.code == null || !isFinite(Number(r.fileBalance))) return;
      var code = normCode(r.code), c = (d.customers || []).filter(function (x) { return normCode(x.code) === code; })[0];
      if (!c) return;
      c.balance = Math.round(Number(r.fileBalance) * 100) / 100; c.balance_ledger = c.balance; c.balance_source = 'debts';
      matched[code] = 1; debtNames[matchKey(r.name)] = 1; applied++;
    });
    debtRows.forEach(function (r) { if (r && r.customer) debtNames[matchKey(r.customer)] = 1; });
    var salesByName = Object.create(null), payByName = Object.create(null);
    salesRows.forEach(function (r) {
      var k = matchKey(r && r.customer); if (!k) return;
      var a = salesByName[k] || (salesByName[k] = { amount: 0, rows: 0 });
      a.amount += Number(r.total) || 0; a.rows++;
    });
    paymentRows.forEach(function (r) {
      var k = matchKey(r && r.customer); if (!k) return;
      var a = payByName[k] || (payByName[k] = { amount: 0, rows: 0 });
      a.amount += Number(r.amount) || 0; a.rows++;
    });
    var openingByCode = Object.create(null), openingPresent = Object.create(null);
    (d.openings || []).forEach(function (o) {
      if (!o || o.customer_code == null) return;
      var code = normCode(o.customer_code);
      openingByCode[code] = (openingByCode[code] || 0) + (Number(o.amount) || 0); openingPresent[code] = 1;
    });
    var byName = Object.create(null);
    (d.customers || []).forEach(function (c) { var k = matchKey(c && c.name); if (k) (byName[k] || (byName[k] = [])).push(c); });
    /* Excel sales/payments are the account-movement source. Keep every customer row
       outside the debts export, including zero and no-activity rows, in the same list. */
    (d.customers || []).forEach(function (c) {
      if (!c) return;
      var code = normCode(c.code), k = matchKey(c.name);
      if (!code || debtNames[k] || matched[code]) return;
      var s = (k && salesByName[k]) || { amount: 0, rows: 0 }, p = (k && payByName[k]) || { amount: 0, rows: 0 };
      if ((s.rows || p.rows) && (!k || !byName[k] || byName[k].length !== 1)) {
        c.balance = null; c.balance_ledger = null; c.balance_source = 'files_unmatched';
        c.balance_reason = 'تعذر ربط الاسم بملفات الحركة دون تخمين';
        matched[code] = 1; applied++; return;
      }
      var hasOpening = !!openingPresent[code], balance = (openingByCode[code] || 0) + s.amount - p.amount;
      c.balance = Math.round(balance * 100) / 100; c.balance_ledger = c.balance; c.balance_source = 'files_derived';
      c.balance_reason = (!hasOpening && !s.rows && !p.rows) ? 'مفيش حركة في الملفات' : 'مبيعات ودفعات الملفات + رصيد openings من الباك';
      matched[code] = 1; applied++;
    });
    /* v265: سجل مطابقة المديونيات — كل صف اترفض بيظهر بسببه (اسم متكرر · مش موجود)
       عشان يروح للمراجعة بدل ما يتطابق عشوائي أو يتسقط بصمت. */
    try {
      d.meta = d.meta || {};
      var __rev = [];
      ((rec && rec.ambiguous) || []).forEach(function (x) {
        __rev.push({ customer: String(x.name || ''), mobile: String(x.mobile || ''), balance: x.balance, reason: 'duplicate_name', codes: x.codes || [] });
      });
      ((rec && rec.missing) || []).forEach(function (x) {
        __rev.push({ customer: String(x.name || ''), mobile: String(x.mobile || ''), balance: x.balance, reason: 'not_found' });
      });
      d.meta.debt_match_review = __rev;
      d.meta.debt_match_summary = { applied: applied, added: 0, review: __rev.length, by_mobile: (rec && rec.byMobile) || 0 };
    } catch (eMeta) { try { hsxLogErr('debt_match_meta', eMeta); } catch (e2) { } }
    return applied;
  }


  root.HSX_DEBTS = { apply: applyDebtsBalances };
  /* v181 — قاعدة التناغم: الملف يصحّح أرقام الفواتير اللي فيه، والباك يضيف اللي مش في الملف.
     فبنسيب العدد والصفوف من الباك، وبنستبدل (الإجمالي/المدفوع) برقم الملف للفاتورة اللي رقمها موجود فيه. */
  var __salesFileMapRows = null, __salesFileMapValue = null;
  var __sfmStats = { dupSalesNumbers: [], multiCustomerInvoices: [] };
  function salesFileMap() {
    var rows = srcFileRows('sales') || [];
    if (rows === __salesFileMapRows && __salesFileMapValue) return __salesFileMapValue;
    var m = {};
    var __dups = [], __multi = [];
    rows.forEach(function (r) {
      if (!r) return;
      var k = docNoKey(r.number);
      if (!k) return;
      var cur = m[k] || (m[k] = { total: 0, paid: 0, n: 0, customers: {} });
      cur.total += Number(r.total) || 0;
      cur.paid += Number(r.paid) || 0;
      cur.n++;
      if (r.customer) cur.customers[matchKey(r.customer)] = 1;
    });
    /* v266: رقم فاتورة متكرر أو رقم واحد لأكتر من عميل — بيتسجل في سجل الفروق مش بصمت. */
    Object.keys(m).forEach(function (k) {
      if (m[k].n > 1) __dups.push({ number: k, rows: m[k].n, total: Math.round(m[k].total * 100) / 100 });
      var cn = Object.keys(m[k].customers).length;
      if (cn > 1) __multi.push({ number: k, customers: cn, total: Math.round(m[k].total * 100) / 100 });
    });
    __sfmStats = { dupSalesNumbers: __dups, multiCustomerInvoices: __multi };
    __salesFileMapRows = rows; __salesFileMapValue = m;
    return m;
  }
  function purchFileMap() {
    var rows = srcFileRows('purch') || [];
    var m = {};
    rows.forEach(function (r) {
      if (!r) return;
      var k = String(r.number == null ? '' : r.number).trim();
      if (!k) return;
      var cur = m[k] || (m[k] = { total: 0, n: 0 });
      cur.total += Number(r.total) || 0;
      cur.n++;
    });
    return m;
  }
  function srcFileRows(id) { var r = __srcRows[id]; return Array.isArray(r) ? r : []; }
  function srcFileLines(id) { var r = __srcLines[id]; return Array.isArray(r) ? r : []; }
  /* تاريخ من خلية إكسل: رقم سيريال أو نص dd/mm/yyyy أو yyyy-mm-dd — كله لـ ISO. */
  function dateOf(v) {
    if (v == null || v === '') return '';
    var t = String(v).trim();
    if (/^\d{5}(\.\d+)?$/.test(t)) {
      var numv = Number(t);
      if (numv > 20000 && numv < 80000) {
        var dt = new Date(Math.round((numv - 25569) * 86400000));
        if (!isNaN(dt)) return dt.toISOString().slice(0, 10);
      }
    }
    /* «8/5/2024 12:00:00 AM» — بنشيل الوقت الأول. */
    var s2 = t.split(' ')[0].replace(/\//g, '-').replace(/\./g, '-');
    var m = s2.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    var m2 = s2.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if (m2) {
      var a = Number(m2[1]), b = Number(m2[2]), y = m2[3];
      /* ملفات حساباتي بتطلع شهر/يوم/سنة (8/5/2024 = 5 أغسطس). لو اليوم > 12 يبقى التاريخ يوم/شهر. */
      var d0 = (a > 12) ? a : b, m0 = (a > 12) ? b : a;
      if (d0 > 31 || m0 > 12) { d0 = b; m0 = a; }
      return y + '-' + ('0' + m0).slice(-2) + '-' + ('0' + d0).slice(-2);
    }
    return '';
  }
  /* جرد المخزون: تقرير «المخزون» من حساباتي — اسم الصنف · كود · تصنيف · وارد · صادر · الباقي · اجمالي السعر.
     الترويسة مش في أول صف (بتيجي في صف 6 مثلًا)، فبندور عليها. */
  function stockNormalize(rows) {
    if (!rows || rows.length < 2) return [];
    var hi = -1, limit = Math.min(rows.length, 30);
    for (var i = 0; i < limit; i++) {
      var cells = (rows[i] || []).map(function (c) { return arNorm(c); });
      var hasName = cells.indexOf(arNorm('اسم الصنف')) !== -1 || cells.indexOf(arNorm('الصنف')) !== -1;
      var hasQty = cells.indexOf(arNorm('الباقي')) !== -1 || cells.indexOf(arNorm('الكمية')) !== -1 || cells.indexOf(arNorm('الرصيد')) !== -1;
      if (hasName && hasQty) { hi = i; break; }
    }
    if (hi < 0) hi = findHeaderRow(rows, 'stock');
    var hdr = rows[hi] || [];
    var map = {};
    hdr.forEach(function (h, idx) { var k = arNorm(h); if (k && !(k in map)) map[k] = idx; });
    function col(names) { for (var j = 0; j < names.length; j++) { var k = arNorm(names[j]); if (k in map) return map[k]; } return -1; }
    var iName = col(['اسم الصنف', 'الصنف', 'المادة']),
        iCode = col(['كود الصنف', 'الكود', 'كود']),
        iCat = col(['التصنيف', 'القسم', 'المجموعة']),
        iUnit = col(['الوحدة', 'وحدة']),
        iIn = col(['وارد', 'الوارد', 'الواردات']),
        iOut = col(['صادر', 'الصادر', 'الصادرات']),
        iBal = col(['الباقي', 'الرصيد', 'الكمية', 'المتبقي']),
        iVal = col(['اجمالي السعر', 'القيمة', 'الاجمالي']);
    if (iName < 0) return [];
    var out = [];
    rows.slice(hi + 1).forEach(function (r) {
      if (!r) return;
      var nm = String(r[iName] == null ? '' : r[iName]).trim();
      if (!nm) return;
      /* v266: صفوف التذييل (إجمالي/مجموع/عدد/الكل) مش أصناف — بلا كود وبلا رصيد
         وبلا قيمة، وكانت بتقلب «قيمة المخزون» لـ«غير متاح» لأن قيمتها null. */
      var __nmN = arNorm(nm);
      if (/^(ال)?(اجمالي|إجمالي|مجموع|الكل|عدد|total|sum)$/.test(__nmN)) return;
      var __codeN = String(iCode >= 0 && r[iCode] != null ? r[iCode] : '').trim();
      var __balN = iBal >= 0 ? num2(r[iBal]) : null;
      var __valN = iVal >= 0 ? num2(r[iVal]) : null;
      if (!__codeN && __balN == null && __valN == null) return;
      out.push({
        item: nm,
        code: String(iCode >= 0 && r[iCode] != null ? r[iCode] : '').trim(),
        category: (String(iCat >= 0 && r[iCat] != null ? r[iCat] : '').trim() || 'بدون تصنيف'),
        unit: String(iUnit >= 0 && r[iUnit] != null ? r[iUnit] : '').trim(),
        inQty: iIn >= 0 ? num2(r[iIn]) : null,
        outQty: iOut >= 0 ? num2(r[iOut]) : null,
        bal: iBal >= 0 ? num2(r[iBal]) : null,
        value: iVal >= 0 ? num2(r[iVal]) : null
      });
    });
    return out;
  }
  /* سطور الأصناف من ملف المبيعات: بتشتغل لو الملف فيه عمود اسم صنف وعمود سعر.
     لو الملف فواتير بس (من غير أصناف) بترجع [] — وساعتها المصدر يبقى الباك. */
  function salesItemLines(rows) {
    if (!rows || rows.length < 2) return [];
    var hi = findHeaderRow(rows, 'sales');
    if (hi > 0) rows = rows.slice(hi);
    var map = headerIndex(rows);
    var iI = pick(map, ['اسم الصنف', 'الصنف', 'المادة', 'اسم المادة', 'item', 'item_name']);
    var iP = pick(map, ['سعر الوحدة', 'سعر البيع', 'سعر القطعة', 'السعر', 'سعر', 'price']);
    if (iI < 0 || iP < 0) return [];
    var iQ = pick(map, ['الكمية', 'كمية', 'qty', 'quantity']);
    var iU = pick(map, ['الوحدة', 'unit']);
    var iC = pick(map, ['كود الصنف', 'الكود', 'code', 'item_code']);
    var iNo = pick(map, ['رقم الفاتورة', 'الفاتورة', 'number']);
    var iD = pick(map, ['التاريخ', 'date']);
    var iCu = pick(map, ['اسم العميل', 'العميل', 'customer']);
    var out = [];
    rows.slice(1).forEach(function (r) {
      if (!r) return;
      var nmv = String(iI >= 0 && r[iI] != null ? r[iI] : '').trim();
      if (!nmv) return;
      var pr = num2(r[iP]);
      if (!(pr > 0)) return;
      out.push({
        item: nmv,
        code: String(iC >= 0 && r[iC] != null ? r[iC] : '').trim(),
        unit: String(iU >= 0 && r[iU] != null ? r[iU] : '').trim(),
        qty: iQ >= 0 ? num2(r[iQ]) : null,
        price: pr,
        date: dateOf(iD >= 0 ? r[iD] : ''),
        number: String(iNo >= 0 && r[iNo] != null ? r[iNo] : '').trim(),
        customer: String(iCu >= 0 && r[iCu] != null ? r[iCu] : '').trim()
      });
    });
    return out;
  }
  /* بطاقات الملفات الأربعة (باك · مبيعات · مديونات · جرد) بحالتها + سطر «المنصة ناقصها».
     بتستخدمها شاشة المطابقة وشاشة الرفع — نفس الأرقام ونفس الحالة في المكانين. */
  function srcStatusBlock(opts) {
    opts = opts || {};
    var st = srcState();
    var dd0 = D() || {};
    if (!(st.bak && st.bak.at) && (dd0.invoices || []).length) {
      st.bak = { file: (dd0.meta && (dd0.meta.source || dd0.meta.filename)) || 'النسخة النشطة', at: new Date().toISOString(), rows: (dd0.invoices || []).length, live: true };
    }
    var cards = SRC_SLOTS.map(function (sl) {
      var e = st[sl.id] || {};
      var stt = srcStatus(st, sl.id);
      var line = e.live
        ? ('✅ النسخة النشطة: «' + esc(e.file || '') + '» · ' + (function () { try { return docCounts().total.toLocaleString('en-US'); } catch (eC) { return (e.rows || 0); } })() + ' مستند · يوم البيانات ' + esc((dd0.meta && dd0.meta.day) || '—'))
        : (e.shared
          ? ('✅ ملف مرفوع ضمن النسخة المشتركة · ' + (e.rows || 0) + ' صف · ' + esc(e.file || sl.name))
          : (e.at ? ('✅ مرفوع · ' + String(e.at).slice(0, 16).replace('T', ' ') + ' · ' + (e.rows || 0) + ' صف · ' + esc(e.file || '')) : '⬜ محتاج ترفعه'));
      return '<div class="hsx-card" style="margin-bottom:8px"><div class="hsx-card-h"><span>' + esc(sl.name) + ' <span class="tag ' + stt.cls + '">' + esc(stt.txt) + '</span></span>' +
        (opts.upload ? '<label class="chip" style="cursor:pointer">ارفع<input type="file" data-src="' + sl.id + '" accept="' + (sl.id === 'bak' ? '.bak,.json,.xlsx,.xls,.csv' : '.xlsx,.xls,.csv') + '" style="display:none"></label>' : '') +
        '</div>' +
        '<div class="item-sub" style="white-space:normal">' + esc(sl.hint) + '</div>' +
        '<div class="item-sub">' + line + '</div>' +
        ((e.missing || []).length ? ('<div class="item-sub" style="white-space:normal;color:#b45309">⚠️ ناقصه: ' + esc((e.missing || []).join(' · ')) + '</div>') : '') +
        '</div>';
    }).join('');
    var missingFiles = SRC_SLOTS.filter(function (sl) { return !(st[sl.id] && (st[sl.id].at || st[sl.id].shared)); });
    var partialFiles = SRC_SLOTS.filter(function (sl) { return st[sl.id] && (st[sl.id].at || st[sl.id].shared) && (st[sl.id].missing || []).length; });
    var summary = missingFiles.length
      ? ('<b>المنصة ناقصها:</b> ' + missingFiles.map(function (sl) { return esc(sl.name); }).join(' · ') + (partialFiles.length ? (' — وكمان ناقص: ' + partialFiles.map(function (sl) { return esc(sl.name) + ' (' + esc((st[sl.id].missing || []).join(' · ')) + ')'; }).join(' · ')) : ''))
      : (partialFiles.length
        ? ('<b>كل الملفات مرفوعة</b> بس ناقصها أعمدة: ' + partialFiles.map(function (sl) { return esc(sl.name) + ' (' + esc((st[sl.id].missing || []).join(' · ')) + ')'; }).join(' · '))
        : '<b>كل الملفات مرفوعة — الأرقام محدثة.</b>');
    return { cards: cards, summary: summary, missing: missingFiles.length, partial: partialFiles.length };
  }
  function srcMissingNormalized(id, rows, lines) {
    rows = Array.isArray(rows) ? rows : []; lines = Array.isArray(lines) ? lines : [];
    if (!rows.length) return [];
    var miss = [], has = function (field) { return rows.some(function (r) { return r && r[field] != null && String(r[field]).trim() !== ''; }); };
    if (id === 'sales') {
      if (!has('customer')) miss.push('عمود «اسم العميل»');
      if (!rows.some(function (r) { return r && Number.isFinite(Number(r.total)); })) miss.push('عمود «الاجمالي»');
      if (!has('number')) miss.push('عمود «رقم الفاتورة»');
      if (!has('seller')) miss.push('عمود «اسم البائع»');
      if (!lines.length) miss.push('سطور أصناف (اسم الصنف + سعر الوحدة)');
    } else if (id === 'debts') {
      if (!has('customer')) miss.push('عمود «اسم العميل»');
      if (!rows.some(function (r) { return r && r.balance != null && Number.isFinite(Number(r.balance)); })) miss.push('عمود «الرصيد»');
    } else if (id === 'stock') {
      if (!has('item')) miss.push('عمود «اسم الصنف»');
      if (!rows.some(function (r) { return r && r.bal != null && Number.isFinite(Number(r.bal)); })) miss.push('عمود «الباقي»');
      if (!rows.some(function (r) { return r && r.inQty != null && Number.isFinite(Number(r.inQty)); })) miss.push('عمود «وارد»');
      if (!rows.some(function (r) { return r && r.outQty != null && Number.isFinite(Number(r.outQty)); })) miss.push('عمود «صادر»');
    }
    return miss;
  }
  function srcStatus(st, id) {
    var e = st[id];
    if (!e || (!e.at && !e.shared)) return { cls: 'tag-mute', txt: 'محتاج ترفعه' };
    /* v221: نقول اسم العمود الناقص مش عدده بس — المالك لازم يعرف يضيف إيه بالظبط. */
    if ((e.missing || []).length) return { cls: 'tag-warn', txt: 'مرفوع بس ناقصه: ' + (e.missing || []).join(' · ') };
    if (e.warn) return { cls: 'tag-warn', txt: 'مرفوع بس فاضي' };
    return { cls: 'tag-ok', txt: 'مرفوع' };
  }
  /* v265: فهرس صف الترويسة الحقيقي لكل نوع ملف — الترويسة مش دايمًا أول صف
     (ملفات حساباتي: صف 6/11/7). بنختار الصف اللي فيه أكبر عدد من الأعمدة المعروفة. */
  function srcHeaderRowIndex(id, rows) {
    var specs = {
      sales: [['اسم العميل', 'العميل', 'customer'], ['الاجمالي', 'الإجمالي', 'اجمالي', 'total'], ['رقم الفاتورة', 'الفاتورة', 'number'], ['اسم البائع', 'البائع', 'المندوب', 'seller']],
      pay: [['اسم العميل', 'العميل', 'customer'], ['المبلغ', 'القيمة', 'amount', 'المدفوع'], ['التاريخ', 'date']],
      debts: [['اسم العميل', 'العميل', 'customer'], ['رصيد', 'الرصيد', 'المديونية', 'الباقي', 'balance']],
      stock: [['اسم الصنف', 'الصنف', 'المادة'], ['الباقي', 'الرصيد', 'الكمية', 'المتبقي']]
    };
    var checks = specs[id] || [['اسم العميل']];
    var best = 0, bestHits = 0, limit = Math.min((rows && rows.length) || 0, 30);
    for (var i = 0; i < limit; i++) {
      var cells = (rows[i] || []).map(function (c) { return arNorm(c); });
      var hits = checks.filter(function (opts) { return opts.some(function (name) { return cells.indexOf(arNorm(name)) !== -1; }); }).length;
      if (hits > bestHits) { best = i; bestHits = hits; }
      if (hits === checks.length) return i;
    }
    return bestHits ? best : findHeaderRow(rows || [], id);
  }
  /* v265: الأعمدة الأساسية لكل نوع ملف. ملف ناقص عمود أساسي يترفض قبل ما يستبدل
     نسخة صحيحة ويصفّر الأرقام بصمت. الأعمدة الإضافية تفضل تحذير مش منع. */
  function srcBlockingMissingCols(id, rows) {
    var required = {
      sales: [
        [['اسم العميل', 'العميل', 'customer'], 'عمود «اسم العميل»'],
        [['الاجمالي', 'الإجمالي', 'اجمالي', 'total', 'قيمة الفاتورة'], 'عمود «الاجمالي»'],
        [['رقم الفاتورة', 'الفاتورة', 'number', 'no'], 'عمود «رقم الفاتورة»'],
        [['اسم البائع', 'البائع', 'المندوب', 'seller', 'delegate'], 'عمود «اسم البائع»']
      ],
      pay: [
        [['اسم العميل', 'العميل', 'customer'], 'عمود «اسم العميل»'],
        [['المبلغ', 'القيمة', 'amount', 'المدفوع'], 'عمود «المبلغ»'],
        [['التاريخ', 'date'], 'عمود «التاريخ»']
      ],
      debts: [
        [['اسم العميل', 'العميل', 'customer'], 'عمود «اسم العميل»'],
        [['رصيد', 'الرصيد', 'المديونية', 'الباقي', 'balance'], 'عمود «الرصيد»']
      ],
      stock: [
        [['اسم الصنف', 'الصنف', 'المادة'], 'عمود «اسم الصنف»'],
        [['الباقي', 'الرصيد', 'الكمية', 'المتبقي'], 'عمود «الباقي»']
      ]
    };
    var checks = required[id] || [];
    if (!checks.length) return [];
    var hi = srcHeaderRowIndex(id, rows || []);
    var hdrRows = (rows || []).slice(Math.max(0, hi));
    var map = headerIndex(hdrRows);
    return checks.filter(function (x) { return pick(map, x[0]) < 0; }).map(function (x) { return x[1]; });
  }
  /* الأعمدة اللي الملف لازم يكون فيها — بنقولها بالنص بدل «محمّل» اللي بتطمن من غير سبب. */
  function srcMissingCols(id, rows) {
    var miss = [];
    if (!rows || !rows.length) return miss;
    var hi = findHeaderRow(rows, id);
    if (id === 'stock') {
      /* ترويسة تقرير المخزون مش في أول صف — بندور عليها زي ما stockNormalize بيعمل. */
      hi = -1;
      var lim = Math.min(rows.length, 30);
      for (var i0 = 0; i0 < lim; i0++) {
        var cc = (rows[i0] || []).map(function (c) { return arNorm(c); });
        if (cc.indexOf(arNorm('اسم الصنف')) !== -1 || cc.indexOf(arNorm('الصنف')) !== -1) { hi = i0; break; }
      }
    }
    if (hi > 0) rows = rows.slice(hi);
    var map = headerIndex(rows);
    function need(names, label) { if (pick(map, names) < 0) miss.push(label); }
    if (id === 'sales') {
      need(['اسم العميل', 'العميل', 'customer'], 'عمود «اسم العميل»');
      need(['الاجمالي', 'الإجمالي', 'اجمالي', 'total'], 'عمود «الاجمالي»');
      need(['رقم الفاتورة', 'الفاتورة', 'number'], 'عمود «رقم الفاتورة»');
      need(['اسم البائع', 'البائع', 'المندوب', 'seller'], 'عمود «اسم البائع»');
      need(['اسم الصنف', 'الصنف', 'item'], 'سطور أصناف (اسم الصنف + سعر الوحدة)');
    } else if (id === 'debts') {
      need(['اسم العميل', 'العميل', 'customer'], 'عمود «اسم العميل»');
      need(['الرصيد', 'المديونية', 'الباقي', 'balance'], 'عمود «الرصيد»');
    } else if (id === 'stock') {
      need(['اسم الصنف', 'الصنف', 'المادة'], 'عمود «اسم الصنف»');
      need(['الباقي', 'الرصيد', 'الكمية'], 'عمود «الباقي»');
      need(['وارد', 'الوارد'], 'عمود «وارد»');
      need(['صادر', 'الصادر'], 'عمود «صادر»');
    }
    return miss;
  }
  /* مفتاح مطابقة الاسم العربي: تشكيل/همزات/مسافات/«ال»/ألقاب — بدون تقريب. */
  var NAME_TITLES = ['الحاج', 'الحج', 'شركة', 'شركه', 'مؤسسة', 'مؤسسه', 'محل', 'مخازن', 'مصنع', 'توريدات', 'التوريدات'];
  function matchKey(name) {
    var t = arNorm(name);
    t = t.replace(/[^\u0621-\u064A0-9 ]/g, ' ');
    var words = t.split(/\s+/).filter(function (w) {
      if (!w) return false;
      if (NAME_TITLES.indexOf(w) !== -1) return false;
      return true;
    }).map(function (w) { return w.replace(/^ال(?=[\u0621-\u064A]{2,})/, ''); });
    return words.join('');
  }

  /* ---------- قارئ xlsx سريع بدون مكتبات ----------
     ملف إكسل = ZIP فيه XML. بنفك الضغط بـ DecompressionStream (داخل المتصفح)
     ونقرا sharedStrings + الورقة الأولى. أسرع بكتير من ExcelJS على ملفات كبيرة. */
  function zipEntries(buf) {
    var u8 = new Uint8Array(buf), dv = new DataView(buf), out = {};
    var eocd = -1;
    for (var i = u8.length - 22; i >= 0 && i > u8.length - 66000; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return out;
    var n = dv.getUint16(eocd + 10, true), off = dv.getUint32(eocd + 16, true);
    for (var k = 0; k < n; k++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      var method = dv.getUint16(off + 10, true);
      var csize = dv.getUint32(off + 20, true);
      var nameLen = dv.getUint16(off + 28, true);
      var extraLen = dv.getUint16(off + 30, true);
      var cmtLen = dv.getUint16(off + 32, true);
      var lho = dv.getUint32(off + 42, true);
      var name = '';
      for (var j = 0; j < nameLen; j++) name += String.fromCharCode(u8[off + 46 + j]);
      var lnameLen = dv.getUint16(lho + 26, true), lextra = dv.getUint16(lho + 28, true);
      var dataStart = lho + 30 + lnameLen + lextra;
      out[name] = { method: method, data: u8.subarray(dataStart, dataStart + csize) };
      off += 46 + nameLen + extraLen + cmtLen;
    }
    return out;
  }
  function inflateEntry(e) {
    if (!e) return Promise.resolve('');
    if (e.method === 0) return Promise.resolve(new TextDecoder('utf-8').decode(e.data));
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('المتصفح مش بيدعم فك الضغط'));
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([e.data]).stream().pipeThrough(ds);
    return new Response(stream).arrayBuffer().then(function (b) { return new TextDecoder('utf-8').decode(b); });
  }
  function xmlText(s) { return String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); }
  function colIndex(ref) {
    var m = String(ref || '').match(/^([A-Z]+)/); if (!m) return 0;
    var n = 0; for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64);
    return n - 1;
  }
  function readXlsxFast(file) {
    return file.arrayBuffer().then(function (buf) {
      var z = zipEntries(buf);
      var sharedP = inflateEntry(z['xl/sharedStrings.xml']);
      var sheetName = Object.keys(z).filter(function (k) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(k); }).sort()[0];
      if (!sheetName) throw new Error('مفيش ورقة في الملف');
      return Promise.all([sharedP, inflateEntry(z[sheetName])]).then(function (parts) {
        var shared = [];
        var ss = parts[0] || '';
        var re = /<si>([\s\S]*?)<\/si>/g, m;
        while ((m = re.exec(ss))) {
          var txt = '', t;
          var tre = /<t[^>]*>([\s\S]*?)<\/t>/g;
          while ((t = tre.exec(m[1]))) txt += t[1];
          shared.push(xmlText(txt));
        }
        var rows = [];
        var sheet = parts[1] || '';
        var rre = /<row[^>]*>([\s\S]*?)<\/row>/g, rm;
        while ((rm = rre.exec(sheet))) {
          var arr = [], cre = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g, cm;
          while ((cm = cre.exec(rm[1]))) {
            var attrs = cm[1] || '', inner = cm[2] || '';
            var refM = attrs.match(/r="([A-Z]+\d+)"/);
            var ci = refM ? colIndex(refM[1]) : arr.length;
            var tM = attrs.match(/t="([^"]+)"/);
            var type = tM ? tM[1] : 'n';
            var val = '';
            if (type === 's') {
              var vm = inner.match(/<v>([\s\S]*?)<\/v>/);
              val = vm ? (shared[Number(vm[1])] || '') : '';
            } else if (type === 'inlineStr') {
              var im = inner.match(/<t[^>]*>([\s\S]*?)<\/t>/);
              val = im ? xmlText(im[1]) : '';
            } else {
              var vn = inner.match(/<v>([\s\S]*?)<\/v>/);
              val = vn ? xmlText(vn[1]) : '';
            }
            arr[ci] = val;
          }
          rows.push(arr);
        }
        return rows;
      });
    });
  }

  function parseRowsFromFile(file) {
    var name = String(file && file.name || '').toLowerCase();
    if (/\.csv$/.test(name) || /\.txt$/.test(name)) {
      return new Promise(function (res, rej) {
        var fr = new FileReader();
        fr.onload = function () {
          try {
            var out = [];
            if (root.Papa && root.Papa.parse) {
              var p = root.Papa.parse(String(fr.result || ''), { skipEmptyLines: true });
              out = (p.data || []).map(function (r) { return r; });
            } else {
              out = String(fr.result || '').split(/\r?\n/).filter(Boolean).map(function (l) { return l.split(','); });
            }
            res(out);
          } catch (e) { rej(e); }
        };
        fr.onerror = function () { rej(new Error('read failed')); };
        fr.readAsText(file, 'utf-8');
      });
    }
    if (/\.xlsx$/.test(name)) {
      /* SheetJS (Apache-2.0) — القارئ الأساسي لملفات الإكسل، والقارئ اليدوي احتياطي. */
      return loadJs(vendorBase() + 'xlsx.mini.min.js').then(function (ok) {
        if (!ok || !root.XLSX) throw new Error('nofx');
        return file.arrayBuffer().then(function (buf) {
          var wb0 = root.XLSX.read(new Uint8Array(buf), { type: 'array' });
          var ws0 = wb0.Sheets[wb0.SheetNames[0]];
          return root.XLSX.utils.sheet_to_json(ws0, { header: 1, raw: true, blankrows: false });
        });
      }).catch(function () { return readXlsxFast(file); });
    }
    /* v203: أي ملف مش إكسل ومش CSV → رسالة عربية مفهومة، مش خطأ مكتبة إنجليزي. */
    return ensureExcel().then(function (ok) {
      if (!ok || !root.ExcelJS) throw new Error('مكتبة إكسل ماتحمّلتش');
      var wb = new root.ExcelJS.Workbook();
      return file.arrayBuffer().then(function (buf) { return wb.xlsx.load(buf); }).catch(function (eL) {
        var m = String(eL && eL.message || eL);
        if (/central directory|zip/i.test(m)) {
          var er = new Error('الملف مش مقروء — اتأكد إنه الباك اللي بيطلع من حساباتي (ارفعه في خانة الباك) أو ملف إكسل (.xlsx)');
          er.arabic = er.message;
          throw er;
        }
        throw eL;
      }).then(function () {
        var ws = wb.worksheets[0], out = [];
        ws.eachRow({ includeEmpty: false }, function (row) {
          var vals = [];
          row.eachCell({ includeEmpty: true }, function (cell, col) {
            var v = cell.value;
            if (v && typeof v === 'object') v = (v.text != null ? v.text : (v.result != null ? v.result : (v.richText ? v.richText.map(function (x) { return x.text; }).join('') : v)));
            vals.push(v);
          });
          out.push(vals);
        });
        return out;
      });
    });
  }
  /* أول صف فيه عناوين: نطلّع فهرس كل عمود بالاسم */
  /* الترويسة مش دايمًا في أول صف (ملفات حساباتي: صف 6/11/7) — بندور عليها. */
  function findHeaderRow(rows, id) {
    var want = { sales: ['اسم العميل', 'الاجمالي'], pay: ['اسم العميل', 'المبلغ'], debts: ['اسم العميل', 'رصيد'], purch: ['المورد', 'الاجمالي'], stock: ['الصنف', 'الكمية'] }[id] || ['اسم العميل'];
    var limit = Math.min(rows.length, 25);
    for (var i = 0; i < limit; i++) {
      var cells = (rows[i] || []).map(function (c) { return arNorm(c); });
      var hit = want.filter(function (w) { return cells.indexOf(arNorm(w)) !== -1; }).length;
      if (hit === want.length) return i;
    }
    return 0;
  }
  function headerIndex(rows) {
    var hdr = (rows && rows[0]) || [];
    var map = {};
    hdr.forEach(function (h, i) {
      var k = arNorm(h);
      if (!k) return;
      if (!(k in map)) map[k] = i;
    });
    return map;
  }
  function pick(map, names) {
    function strip(t) { return String(t || '').replace(/^ال(?=[\u0621-\u064A]{2,})/, ''); }
    for (var i = 0; i < names.length; i++) {
      var k = arNorm(names[i]);
      if (k in map) return map[k];
      var k2 = strip(k);
      if (k2 in map) return map[k2];
      /* العكس: العمود في الملف فيه «ال» والاسم في قايمتنا من غيرها */
      for (var key in map) { if (strip(key) === k2) return map[key]; }
    }
    return -1;
  }
  function num2(v) {
    if (v == null || v === '') return 0;
    if (typeof v === 'number') return v;
    /* v266: أرقام عربي-هندية (١٢٣) وفارسية (۱۲۳) والفواصل ٬ ٫ ، — كانت بترجع صفر بصمت. */
    var t = String(v)
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
      .replace(/\u066B/g, '.')
      .replace(/[\u066C\u060C]/g, '')
      .replace(/[^\d.\-]/g, '');
    var n = parseFloat(t);
    return isFinite(n) ? n : 0;
  }
  function srcNormalize(id, rows) {
    /* v265: نفس كاشف الترويسة اللي الحارس بيستخدمه — كان بيرجع صف غلط لما العمود
       مكتوب «الرصيد» بدل «رصيد»، فالصفوف تطلع فاضية أو الترويسة تتحسب صف بيانات. */
    var hi = srcHeaderRowIndex(id, rows);
    var cell = function (v) { return (v == null) ? '' : String(v).trim(); };
    if (hi > 0) rows = rows.slice(hi);
    var map = headerIndex(rows);
    var body = rows.slice(1).filter(function (r) { return r && r.some(function (c) { return String(c == null ? '' : c).trim() !== ''; }); });
    if (id === 'sales') {
      var iN = pick(map, ['اسم العميل', 'العميل', 'customer', 'customer_name', 'اسم البائع']),
          iC = pick(map, ['اسم العميل', 'العميل', 'customer']),
          iS = pick(map, ['اسم البائع', 'البائع', 'المندوب', 'seller', 'delegate']),
          iT = pick(map, ['الاجمالي', 'الإجمالي', 'اجمالي', 'total', 'قيمة الفاتورة']),
          iP = pick(map, ['المدفوع', 'مدفوع', 'paid']),
          iR = pick(map, ['الباقي', 'المتبقي', 'باقي', 'remaining']),
          iD = pick(map, ['التاريخ', 'date']),
          iNo = pick(map, ['رقم الفاتورة', 'الفاتورة', 'number', 'no']),
          iNt = pick(map, ['ملاحظات', 'ملاحظة', 'الملاحظات', 'notes', 'note']);
      return body.map(function (r) {
        return {
          customer: cell(iC >= 0 ? r[iC] : (iN >= 0 ? r[iN] : '')),
          seller: cell(iS >= 0 ? r[iS] : ''),
          total: num2(iT >= 0 ? r[iT] : 0), paid: num2(iP >= 0 ? r[iP] : 0), remaining: num2(iR >= 0 ? r[iR] : 0),
          date: dateOf(iD >= 0 ? r[iD] : '') || cell(iD >= 0 ? r[iD] : ''), number: cell(iNo >= 0 ? r[iNo] : ''),
          note: String(iNt >= 0 && r[iNt] != null ? r[iNt] : '').trim()
        };
      }).filter(function (x) {
        /* صفوف زايدة في آخر الملف: رقمها وتاريخها «undefined» وإجماليها صفر — مش فواتير. */
        var badNo = /^(undefined|null|nan)$/i.test(String(x.number || '').trim());
        var badDate = /^(undefined|null|nan)$/i.test(String(x.date || '').trim());
        if (badNo && badDate) return false;
        if (!(x.total > 0) && !String(x.customer || '').trim()) return false;
        return true;
      });
    }
    if (id === 'pay') {
      var pC = pick(map, ['اسم العميل', 'العميل', 'customer']),
          pA = pick(map, ['المبلغ', 'القيمة', 'amount', 'المدفوع']),
          pD = pick(map, ['التاريخ', 'date']);
      return body.map(function (r) {
        var __rawDate = cell(pD >= 0 ? r[pD] : '');
        /* v266: التاريخ بيتخزن ISO موحّد (كان خام فبيكسر أي مقارنة نصية). */
        return { customer: cell(pC >= 0 ? r[pC] : ''), amount: num2(pA >= 0 ? r[pA] : 0), date: (dateOf(__rawDate) || __rawDate), date_raw: __rawDate };
      }).filter(function (x) {
        /* v265: صف الإجمالي/التذييل في آخر التقرير مش سند — مفيش عميل يتنسب له،
           فكان بيتحسب في إجمالي الدفعات ويضخّم الرقم من غير ما يظهر في أي كشف. */
        var nm = String(x.customer || '').trim();
        if (/^(undefined|null|nan)$/i.test(nm)) return false;
        /* v265: سند الدفع لازم عميل وتاريخ مقروء ومبلغ — صف ناقص مش سند. */
        return !!nm && !!dateOf(x.date) && isFinite(Number(x.amount)) && Number(x.amount) !== 0;
      });
    }
    if (id === 'debts') {
      var dC = pick(map, ['اسم العميل', 'العميل', 'customer']),
          dB = pick(map, ['الرصيد', 'المديونية', 'الباقي', 'balance']),
          dM = pick(map, ['الموبايل', 'mobile']),
          dP = pick(map, ['الهاتف', 'التليفون', 'phone']);
      return body.map(function (r) {
        return {
          customer: cell(dC >= 0 ? r[dC] : ''),
          balance: num2(dB >= 0 ? r[dB] : 0),
          mobile: cell(dM >= 0 ? r[dM] : ''),
          phone: cell(dP >= 0 ? r[dP] : '')
        };
      }).filter(function (x) {
        /* v265: صف التذييل/الإجمالي في ملف المديونيات مش عميل — كان بيتحول عميل برصيد 0.
           v266: وبنستبعد أسماء التذييل المعروفة كمان (الاجمالي/المجموع/الكل/total). */
        var nm = String(x.customer || '').trim();
        if (!nm || /^(undefined|null|nan)$/i.test(nm)) return false;
        if (/^(ال)?(اجمالي|إجمالي|مجموع|كل|عدد|total|sum)$/i.test(arNorm(nm).replace(/\s+/g, ''))) return false;
        return true;
      });
    }
    if (id === 'payments') {
      pA = pick(map, ['المبلغ', 'مبلغ', 'amount', 'القيمة']);
      pD = pick(map, ['التاريخ', 'date']);
      pC = pick(map, ['اسم العميل', 'العميل', 'customer']);
      var pN = pick(map, ['ملاحظات', 'ملاحظة', 'البيان', 'بيان', 'notes', 'note']);
      return body.map(function (r) {
        return { amount: num2(pA >= 0 ? r[pA] : 0), date: String(pD >= 0 ? r[pD] : '') || '',
          customer: String(pC >= 0 ? r[pC] : '') || '', note: String(pN >= 0 && r[pN] != null ? r[pN] : '') || '' };
      }).filter(function (x) { return x.amount; });
    }
    if (id === 'purch') {
      /* ملف المشتريات اللي بيطلع من البرنامج تقرير أصناف: إجمالي · كمية · صنف · كود. */
      var bS = pick(map, ['اسم المورد', 'المورد', 'supplier']),
          bT = pick(map, ['اجمالى السعر', 'الاجمالي', 'الإجمالي', 'total', 'اجمالي']),
          bD = pick(map, ['التاريخ', 'date']),
          bNo = pick(map, ['رقم الفاتورة', 'الفاتورة', 'number']),
          bI = pick(map, ['الصنف', 'اسم الصنف', 'item']),
          bQ = pick(map, ['الكمية', 'كمية', 'qty']),
          bC = pick(map, ['الكود', 'كود الصنف', 'code']);
      /* تقرير الأصناف: الإجمالي (عمود 3) · الكمية (8) · الصنف (14) · الكود (21).
         بنقرا أقرب خلية مش فاضية حوالين العمود لأن العناوين مش على نفس سطر القيم. */
      var near = function (r, idx) {
        for (var d = 0; d <= 2; d++) {
          var a = r[idx + d], b = r[idx - d];
          if (a != null && String(a).trim() !== '') return a;
          if (b != null && String(b).trim() !== '') return b;
        }
        return null;
      };
      return body.map(function (r) {
        var total = num2(near(r, 3)), qty = num2(near(r, 8));
        var item = String(near(r, 14) == null ? '' : near(r, 14)).trim();
        var code = String(near(r, 21) == null ? '' : near(r, 21)).trim();
        if (/^[\d\-\s]*$/.test(item)) item = '';
        if (!/^\d+$/.test(code)) code = '';
        return { supplier: '', total: total, date: '', number: code, item: item, qty: qty, code: code };
      }).filter(function (x) { return /^\d+$/.test(x.code) && x.qty > 0 && x.total > 0; });
    }
    if (id === 'stock') {
      var sI = pick(map, ['اسم الصنف', 'الصنف', 'item']),
          sQ = pick(map, ['الكمية', 'كمية', 'qty', 'الرصيد']),
          sU = pick(map, ['الوحدة', 'unit']);
      return body.map(function (r) {
        return { item: String(sI >= 0 ? r[sI] : '') || '', qty: num2(sQ >= 0 ? r[sQ] : 0), unit: String(sU >= 0 ? r[sU] : '') || '' };
      });
    }
    return body.map(function (r) { return r; });
  }
  /* ===================== v173: لوحة رفع الملفات — أزرار كبيرة + تقدّم حقيقي =====================
     التقدّم بيتبع البايتات اللي FileReader قراها فعلاً (load / total)، والعدّاد بالميجا،
     والسرعة من فرق البايتات على الزمن. مفيش نسبة مزوّقة ولا مؤقت بيدور. */
  /* ===================== v175: حزمة البيانات على Firestore =====================
     المالك بيرفع الملفات مرة → بتتجهّز حزمة مضغوطة وتترفع على Firestore في أجزاء
     ≤ 700 كيلوبايت تحت company/snapshot. أي حساب معتمد عنده صلاحية قراءة company/*
     بينزّلها ويحمّلها قراءة فقط. مفيش تغيير على القواعد ومفيش كتابة لغير المالك. */
  var SNAP_CHUNK_BYTES = 500000;   /* raw bytes → base64 ≈ 667KB < حد المستند 1MB */
  var __snapMeta = null;
  var __snapErr = null;   /* v185: سبب فشل قراءة/تنزيل الحزمة — عشان نطلع رسالة مش شاشة فاضية */

  function snapFb() { return (HSXA.fb && HSXA.fb.F && HSXA.fb.db) ? HSXA.fb : null; }
  function snapU8ToB64(u8) {
    var out = '';
    for (var i = 0; i < u8.length; i += 0x8000) out += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return root.btoa(out);
  }
  function snapB64ToU8(b64) {
    var bin = root.atob(b64), u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  /* v207: مسار أي مستند لازم يكون عدد أجزاؤه زوجي (collection/doc/collection/doc).
     كان 'company/snapshot/c0' = 3 أجزاء → Firestore بيرفضه من غير أي كتابة:
     «Invalid document reference … must have an even number of segments». */
  var SNAP_DOC_PATH = ['company', 'snapshot', 'chunks'];
  function snapDocRef(name) {
    var fb = snapFb();
    if (!fb) throw new Error('محتاج تسجيل دخول حقيقي الأول');
    var segs = SNAP_DOC_PATH.concat([String(name)]);
    if (segs.length % 2 !== 0) {
      throw new Error('مسار مستند غلط (عدد أجزاء فردي): ' + segs.join('/') + ' = ' + segs.length);
    }
    return fb.F.doc.apply(null, [fb.db].concat(segs));
  }
  function snapMetaDoc() { return snapDocRef('meta'); }
  /* فحص عند الإقلاع: أي مسار مستند/مجموعة في المنصة أجزاؤه غلط بيظهر باسمه فورًا. */
  function snapPathAudit() {
    var bad = [];
    /* مفيش Firebase حقيقي (مش مسجّل دخول) → مفيش مسار نتأكد منه ومفيش أي رسالة. */
    if (!snapFb()) return bad;
    try {
      var m = snapMetaDoc();
      var p = String(m && m.path || '');
      var n = p ? p.split('/').filter(Boolean).length : 0;
      if (!p || n % 2 !== 0) bad.push('snapshot/meta → ' + (p || '?') + ' (' + n + ' جزء)');
    } catch (e) { bad.push('snapshot/meta → ' + String(e && e.message || e)); }
    try {
      var c = snapDocRef('c0');
      var cp = String(c && c.path || '');
      var cn = cp ? cp.split('/').filter(Boolean).length : 0;
      if (!cp || cn % 2 !== 0) bad.push('snapshot/c0 → ' + (cp || '?') + ' (' + cn + ' جزء)');
    } catch (e2) { bad.push('snapshot/c0 → ' + String(e2 && e2.message || e2)); }
    if (bad.length) {
      try { console.error('[HSX-SNAP] مسار مستند غلط: ' + bad.join(' · ')); } catch (e) { }
      try { hsxLogErr && hsxLogErr('snapPathAudit', bad.join(' | ')); } catch (e) { }
    }
    return bad;
  }
  /* Permanent shared snapshot: separate chunk names and metadata from the daily snapshot. */
  var SAVED_COPY_META_ID = 'savedMeta';
  var SAVED_COPY_AUDIT_ID = 'savedAudit';
  var __hsxSavedMode = false, __hsxSavedPayload = null, __hsxSavedMeta = null;
  var __hsxSavedReturnCurrent = 'home', __hsxSavedReturnScroll = 0, __hsxSavedOriginal = null;
  var __hsxSavedOpening = false;
  function savedCopyDoc(id) { return snapDocRef(id); }
  function savedCopyActor() {
    return String((HSXA.me && (HSXA.me.name || HSXA.me.displayName)) || (HSXA.user && HSXA.user.displayName) || 'المالك');
  }
  var SAVED_COPY_META_KEY = 'hsx.savedcopy.meta.v1', SAVED_COPY_META_TTL = 24 * 60 * 60 * 1000;
  function savedCopyMeta(force) {
    var fb = snapFb(), stale = null;
    if (!fb) return Promise.reject(new Error('محتاج تسجيل دخول واتصال بالإنترنت لفتح النسخة المحفوظة.'));
    try {
      var c = JSON.parse(root.localStorage.getItem(SAVED_COPY_META_KEY) || 'null');
      if (c && Object.prototype.hasOwnProperty.call(c, 'm')) {
        stale = c.m || null;
        if (!force && Date.now() - (Number(c.at) || 0) < SAVED_COPY_META_TTL) return Promise.resolve(stale);
      }
    } catch (eCache) { }
    return fb.F.getDoc(savedCopyDoc(SAVED_COPY_META_ID)).then(function (s) {
      var m = s && s.exists() ? s.data() : null;
      m = (m && !m.deleted && m.prefix && Number(m.chunks) > 0) ? m : null;
      try { root.localStorage.setItem(SAVED_COPY_META_KEY, JSON.stringify({ at: Date.now(), m: m })); } catch (eSave) { }
      showReadNotice('');
      return m;
    }).catch(function (e) {
      showReadNotice(authReadNotice((e && e.code) || snapErrText(e)));
      if (stale) return stale;
      throw e;
    });
  }
  function savedCopyRead() {
    var fb = snapFb();
    if (!fb) return Promise.reject(new Error('محتاج تسجيل دخول واتصال بالإنترنت لفتح النسخة المحفوظة.'));
    return savedCopyMeta(true).then(function (meta) {
      if (!meta) return null;
      var parts = [], i = 0;
      function next() {
        if (i >= Number(meta.chunks)) return Promise.resolve();
        var ix = i;
        return fb.F.getDoc(savedCopyDoc(meta.prefix + '_' + ix)).then(function (s) {
          if (!s || !s.exists()) throw new Error('جزء ناقص في النسخة المحفوظة.');
          var d = s.data();
          if (Number(d.i) !== ix || Number(d.n) !== Number(meta.chunks)) throw new Error('ترتيب أجزاء النسخة المحفوظة غير سليم.');
          parts.push(snapB64ToU8(d.d)); i++; return next();
        });
      }
      return next().then(function () {
        var size = parts.reduce(function (a, p) { return a + p.length; }, 0);
        var all = new Uint8Array(size), off = 0;
        parts.forEach(function (p) { all.set(p, off); off += p.length; });
        return loadJs(vendorBase() + 'fflate.min.js').then(function (ok) {
          if (!ok || !root.fflate) throw new Error('تعذر فتح ملف النسخة المحفوظة.');
          var un = root.fflate.unzipSync(all), file = un['sources.json'];
          if (!file) throw new Error('ملف النسخة المحفوظة ناقص.');
          var payload = JSON.parse(root.fflate.strFromU8(file));
          if (!payload || !payload.bak || !payload.bak.meta || payload.bak.meta.ok !== true) throw new Error('النسخة المحفوظة لا تحتوي بيانات كاملة صالحة.');
          return { meta: meta, payload: payload };
        });
      });
    });
  }
  function savedCopyDeleteChunks(meta) {
    var fb = snapFb();
    if (!fb || !meta || !meta.prefix) return Promise.resolve(false);
    var i = 0, n = Number(meta.chunks) || 0;
    function next() {
      if (i >= n) return Promise.resolve(true);
      var id = meta.prefix + '_' + i++;
      return fb.F.deleteDoc(savedCopyDoc(id)).then(next);
    }
    return next();
  }
  function savedCopySave() {
    if (!hsxIsOwner()) { toast('حفظ النسخة المحفوظة متاح للمالك فقط.', 'error'); return Promise.resolve(false); }
    if (__hsxSavedMode) { toast('ارجع للنسخة الحالية الأول.', 'warn'); return Promise.resolve(false); }
    var fb = snapFb();
    if (!fb) return Promise.reject(new Error('محتاج تسجيل دخول واتصال بالإنترنت.'));
    return savedCopyMeta(true).then(function (old) {
      var ask = old ? 'استبدال النسخة المحفوظة الحالية بنسخة كاملة جديدة؟ النسخة اليومية ستظل منفصلة.' : 'حفظ نسخة كاملة مستقلة عن النسخة اليومية؟';
      if (!root.confirm(ask)) return { cancelled: true };
      return packSources().then(function (blob) { return blob.arrayBuffer(); }).then(function (buf) {
        var bytes = new Uint8Array(buf), chunks = Math.ceil(bytes.length / SNAP_CHUNK_BYTES);
        var prefix = 'saved_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        var i = 0;
        function upload() {
          if (i >= chunks) return Promise.resolve();
          var ix = i++, slice = bytes.subarray(ix * SNAP_CHUNK_BYTES, (ix + 1) * SNAP_CHUNK_BYTES);
          return fb.F.setDoc(savedCopyDoc(prefix + '_' + ix), { i: ix, n: chunks, d: snapU8ToB64(slice) }).then(upload);
        }
        return upload().then(function () {
          var d = D() || {}, nextMeta = {
            prefix: prefix, chunks: chunks, bytes: bytes.length, at: Date.now(),
            day: String((d.meta && (d.meta.day || d.meta.period_to)) || ''),
            customers: (d.customers || []).length, invoices: (d.invoices || []).length,
            files: Object.keys(srcState() || {}).filter(function (k) { return srcState()[k] && srcState()[k].at; }).length,
            savedBy: savedCopyActor(), deleted: false
          };
          return fb.F.setDoc(savedCopyDoc(SAVED_COPY_META_ID), nextMeta).then(function () {
            __hsxSavedMeta = nextMeta;
            return fb.F.setDoc(savedCopyDoc(SAVED_COPY_AUDIT_ID), { createdAt: nextMeta.at, createdBy: nextMeta.savedBy, deletedAt: null, deletedBy: '' }, { merge: true });
          }).then(function () { return old ? savedCopyDeleteChunks(old) : true; }).then(function () { return nextMeta; });
        });
      });
    }).then(function (r) {
      if (r && r.cancelled) return false;
      refreshSavedCopyStatus();
      toast('اتحفظت النسخة المحفوظة الكاملة.', 'ok');
      return true;
    }).catch(function (e) {
      toast('تعذر حفظ النسخة المحفوظة: ' + String(e && e.message || e), 'error');
      throw e;
    });
  }
  function savedCopyDelete() {
    if (!hsxIsOwner()) { toast('حذف النسخة المحفوظة متاح للمالك فقط.', 'error'); return Promise.resolve(false); }
    if (__hsxSavedMode) { toast('ارجع للنسخة الحالية الأول.', 'warn'); return Promise.resolve(false); }
    var fb = snapFb();
    if (!fb) return Promise.reject(new Error('محتاج تسجيل دخول واتصال بالإنترنت.'));
    return savedCopyMeta(true).then(function (meta) {
      if (!meta) return false;
      if (!root.confirm('حذف النسخة المحفوظة نهائيًا؟ لا يمكن التراجع عن الحذف.')) return false;
      return savedCopyDeleteChunks(meta).then(function () {
        var now = Date.now(), actor = savedCopyActor();
        return fb.F.setDoc(savedCopyDoc(SAVED_COPY_META_ID), Object.assign({}, meta, { deleted: true, deletedAt: now, deletedBy: actor, prefix: '', chunks: 0 }), { merge: false }).then(function () {
          try { root.localStorage.setItem(SAVED_COPY_META_KEY, JSON.stringify({ at: Date.now(), m: null })); } catch (eMeta) { }
          return fb.F.setDoc(savedCopyDoc(SAVED_COPY_AUDIT_ID), { deletedAt: now, deletedBy: actor }, { merge: true });
        }).then(function () { __hsxSavedMeta = null; refreshSavedCopyStatus(); toast('اتحذفت النسخة المحفوظة نهائيًا.'); return true; });
      });
    }).catch(function (e) { toast('تعذر حذف النسخة المحفوظة: ' + String(e && e.message || e), 'error'); throw e; });
  }
  function savedCopyStamp(ms) {
    var d = new Date(Number(ms) || 0);
    return isNaN(d.getTime()) ? 'غير متاح' : pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + ' · ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function refreshSavedCopyStatus() {
    var el = $('hsxSavedCopyStatus');
    if (!el) return Promise.resolve(null);
    el.textContent = 'بيتحقق من النسخة المحفوظة…';
    return savedCopyMeta().then(function (m) {
      __hsxSavedMeta = m;
      el.textContent = m ? ('آخر حفظ: ' + savedCopyStamp(m.at) + ' · بواسطة ' + String(m.savedBy || 'المالك') + ' · ' + (Number(m.invoices) || 0).toLocaleString('en-US') + ' فاتورة') : 'مفيش نسخة محفوظة بعد.';
      return m;
    }).catch(function (e) { el.textContent = 'تعذر قراءة حالة النسخة المحفوظة — ' + String(e && e.message || e); return null; });
  }
  function savedCopyCardHtml() {
    return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>النسخة المحفوظة الكاملة</h2></div>' +
      '<p class="hint">نسخة مستقلة تشمل ملخص الباك وملفات المبيعات والمديونات والجرد. رفع ملفات جديدة لا يستبدلها.</p>' +
      '<div class="item-sub" id="hsxSavedCopyStatus">بيتحقق من النسخة المحفوظة…</div>' +
      (hsxIsOwner() ? '<div class="chips" style="margin-top:8px"><button type="button" class="chip" id="hsxSavedCopySave">احفظ / استبدل النسخة</button><button type="button" class="chip chip-quiet" id="hsxSavedCopyDelete">احذف النسخة المحفوظة</button></div>' : '<div class="hint">الحفظ والحذف للمالك فقط.</div>') +
      '</div>';
  }
  function ensureSavedCopyStyles() {
    if ($('hsxSavedCopyStyles')) return;
    var st = document.createElement('style'); st.id = 'hsxSavedCopyStyles';
    st.textContent = '.topbar{flex-wrap:wrap}.hsx-saved-open{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:171px;min-width:171px;height:48px;min-height:48px;padding:0 14px;border:1px solid #00466e;border-radius:12px;background:#075985!important;color:#fff!important;font:700 14px/1.2 Cairo,"Segoe UI",Tahoma,Arial,sans-serif;white-space:nowrap;overflow:visible;box-shadow:0 2px 7px rgba(0,0,0,.22)}.hsx-saved-label{display:inline}.hsx-saved-open svg{width:20px;height:20px;flex:0 0 auto}@media(max-width:767px){.hsx-saved-open{width:44px!important;min-width:44px!important;height:44px;min-height:44px!important;padding:0!important;gap:0;overflow:hidden}.hsx-saved-label{display:none}}.hsx-saved-open[hidden]{display:none!important}.hsx-saved-open:hover{background:#064e75!important;border-color:#003d60}.hsx-saved-open[aria-pressed="true"]{background:#7c2d12!important;border-color:#fbbf24;color:#fff!important;outline:2px solid #fbbf24;outline-offset:1px}.hsx-saved-open-state{padding:2px 6px;border-radius:999px;background:#fbbf24;color:#3f1d0b;font-size:11px;font-weight:800}.hsx-saved-open:focus-visible{outline:3px solid #fbbf24;outline-offset:2px}.hsx-saved-banner{width:100%;flex:1 0 100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid #b45309;border-radius:10px;background:#78350f;color:#fff;font-size:12px;font-weight:700}.hsx-saved-banner[hidden]{display:none!important}.hsx-saved-return{border:0;border-radius:8px;min-height:44px;padding:0 12px;background:#fbbf24;color:#1f2937;font:inherit;font-weight:800;white-space:nowrap}.hsx-saved-empty{max-width:620px;margin:24px auto;text-align:center;padding:24px}.hsx-saved-empty h2{margin-top:0}.hsx-saved-empty p{color:var(--muted,#94a3b8);line-height:1.7}';
    document.head.appendChild(st);
  }
  function savedCopyPlaceholder(title, body, error) {
    var v = ensureView('view-saved-copy');
    v.innerHTML = '<div class="card hsx-saved-empty"><div aria-hidden="true" style="font-size:30px;margin-bottom:8px">' + (error ? '!' : '▣') + '</div><h2>' + esc(title) + '</h2><p>' + esc(body) + '</p>' +
      (error ? '<button type="button" class="chip" id="hsxSavedTryAgain">حاول تاني</button>' : '') +
      '<button type="button" class="chip" id="hsxSavedBack" style="margin-inline-start:6px">رجوع</button></div>';
    current = 'saved-copy';
    activate('view-saved-copy', title, 'عرض النسخة المحفوظة دون تغيير النسخة الحالية');
    var back = $('hsxSavedBack'); if (back) back.onclick = savedCopyReturn;
    var retry = $('hsxSavedTryAgain'); if (retry) retry.onclick = openSavedCopy;
  }
  function savedCopyButtonHtml(active) {
    var icon = active
      ? '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h18v4H3z"/><path d="M5 9v10h14V9"/><path d="M10 13h4"/></svg>';
    return icon + '<span class="hsx-saved-label">النسخة المحفوظة</span>';
  }
  function savedCopySetBanner(meta) {
    ensureSavedCopyStyles();
    var b = $('hsxSavedBanner'), t = $('hsxSavedBannerText');
    if (t) t.textContent = 'انت في النسخة المحفوظة · آخر حفظ: ' + savedCopyStamp(meta.at) + ' · بواسطة ' + String(meta.savedBy || 'المالك');
    if (b) b.hidden = false;
    var moreRow = $('hsxSavedCopyMore');
    if (moreRow) { moreRow.textContent = 'أنت في النسخة المحفوظة'; moreRow.setAttribute('aria-pressed', 'true'); moreRow.setAttribute('aria-label', 'أنت في النسخة المحفوظة'); }
    var btn = $('btnSavedCopy'); if (btn) {
      btn.setAttribute('aria-pressed', 'true');
      btn.setAttribute('aria-label', 'أنت في النسخة المحفوظة');
      btn.title = 'أنت في النسخة المحفوظة';
      btn.innerHTML = savedCopyButtonHtml(true);
      btn.disabled = false;
    }
  }
  function savedCopySetSource(rec) {
    var p = rec.payload || {}, saved = p.bak;
    if (!saved || !saved.meta || saved.meta.ok !== true) throw new Error('النسخة المحفوظة لا تحتوي بيانات صالحة.');
    __hsxSavedOriginal = {
      get: root.HSBI_GET_DATA, use: root.HSBI_USE_DATA, raw: root.HSBI_LAST_RAW,
      rows: __srcRows, lines: __srcLines, last: current,
      cache: root.__HSX_CACHE, memo: root.__hsxMemo, dashDone: root.__hsDashDone,
      dashData: root.__hsDashData, dashHtml: root.__hsDashHtml, scroll: window.scrollY || 0
    };
    __hsxSavedReturnCurrent = current || 'home'; __hsxSavedReturnScroll = window.scrollY || 0;
    __hsxSavedPayload = p; __hsxSavedMeta = rec.meta; __hsxSavedMode = true;
    __srcRows = Object.assign({}, p.rows || {}); __srcLines = Object.assign({}, p.lines || {});
    root.HSBI_LAST_RAW = saved;
    root.HSBI_GET_DATA = function () { return saved; };
    root.HSBI_USE_DATA = function () { return saved; };
    root.__HSX_CACHE = null; root.__hsxMemo = {}; root.__hsDashDone = false; root.__hsDashData = null; root.__hsDashHtml = null;
    try { __sqlDb = null; __sqlFor = null; __sqlP = null; __noteMap = null; __noteFor = null; __bakAgg = null; } catch (e) {}
    savedCopySetBanner(rec.meta);
    root.dispatchEvent(new Event('hsbi-refresh'));
    rerenderCurrent();
  }
  function openSavedCopy() {
    if (__hsxSavedMode || __hsxSavedOpening) return;
    __hsxSavedReturnCurrent = current || 'home'; __hsxSavedReturnScroll = window.scrollY || 0;
    __hsxSavedOpening = true;
    savedCopyPlaceholder('النسخة المحفوظة', 'بيتم تحميل النسخة المحفوظة للقراءة فقط…', false);
    savedCopyRead().then(function (rec) {
      __hsxSavedOpening = false;
      if (!rec) { savedCopyPlaceholder('مفيش نسخة محفوظة بعد', 'المالك لم يحفظ نسخة مستقلة بعد. النسخة اليومية الحالية لم تتغير.', false); return; }
      savedCopySetSource(rec);
    }).catch(function (e) {
      __hsxSavedOpening = false;
      savedCopyPlaceholder('تعذر فتح النسخة المحفوظة', String(e && e.message || 'تعذر تحميل النسخة الآن.'), true);
    });
  }
  function savedCopyReturn() {
    if (__hsxSavedMode && __hsxSavedOriginal) {
      var o = __hsxSavedOriginal;
      __hsxSavedMode = false; __hsxSavedPayload = null; __hsxSavedMeta = null;
      root.HSBI_GET_DATA = o.get; root.HSBI_USE_DATA = o.use; root.HSBI_LAST_RAW = o.raw;
      __srcRows = o.rows; __srcLines = o.lines;
      root.__HSX_CACHE = null; root.__hsxMemo = {}; root.__hsDashDone = false; root.__hsDashData = null; root.__hsDashHtml = null;
      __hsxSavedOriginal = null;
    }
    var b = $('hsxSavedBanner'); if (b) b.hidden = true;
    var moreRow = $('hsxSavedCopyMore');
    if (moreRow) { moreRow.textContent = 'النسخة المحفوظة'; moreRow.setAttribute('aria-pressed', 'false'); moreRow.setAttribute('aria-label', 'افتح النسخة المحفوظة'); }
    var btn = $('btnSavedCopy'); if (btn) {
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', 'افتح النسخة المحفوظة');
      btn.title = 'افتح النسخة المحفوظة';
      btn.innerHTML = savedCopyButtonHtml(false);
      btn.disabled = false;
    }
    current = __hsxSavedReturnCurrent || 'home';
    rerenderCurrent();
    try { window.scrollTo({ top: __hsxSavedReturnScroll || 0, behavior: 'auto' }); } catch (e) {}
  }
  function ensureSavedCopyButton() {
    ensureSavedCopyStyles();
    var print = $('btnPrint'), end = print && print.parentNode;
    if (!end) return;
    var btn = $('btnSavedCopy');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button'; btn.id = 'btnSavedCopy'; btn.className = 'icon-btn hsx-saved-open';
      btn.setAttribute('aria-label', 'افتح النسخة المحفوظة'); btn.setAttribute('aria-pressed', 'false'); btn.title = 'افتح النسخة المحفوظة';
      btn.innerHTML = savedCopyButtonHtml(false);
      print.insertAdjacentElement('afterend', btn);
    }
    btn.hidden = false;
    if (!btn.__hsxSavedBound) { btn.onclick = openSavedCopy; btn.__hsxSavedBound = true; }
    var bar = $('hsxSavedBanner');
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'hsxSavedBanner'; bar.className = 'hsx-saved-banner'; bar.hidden = true; bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite');
      bar.innerHTML = '<span id="hsxSavedBannerText"></span><button type="button" class="hsx-saved-return" id="hsxSavedReturn">رجوع للنسخة الحالية</button>';
      end.parentNode.insertBefore(bar, end.nextSibling);
    }
    var back = $('hsxSavedReturn'); if (back) back.onclick = savedCopyReturn;
  }
  function savedCopyWriteBlocked() {
    if (!__hsxSavedMode) return false;
    toast('ارجع للنسخة الحالية الأول. النسخة المحفوظة للقراءة فقط.', 'warn');
    return true;
  }
  function savedCopyClickGuard(e) {
    if (!__hsxSavedMode) return;
    var el = e.target && e.target.closest ? e.target.closest('button,a,input[type="submit"],input[type="file"],[role="button"]') : null;
    if (!el) return;
    if (el.id === 'hsxSavedReturn' || el.id === 'btnSavedCopy' || el.closest('#sideNav,#bottomNav,#moreGrid,#moreSheet') || el.matches('#btnPrint,#drawerClose,[data-go],[data-nav],[data-hsx-view],[data-trace],[data-hsx-suggest],#hsxChatSend,#hsaiChatForm button,#plrSort,#plrDetailed,#plrMine,#plrAudit,#plrPrint,#plrWa,[data-plf],[data-pl-open]')) return;
    var id = String(el.id || '').toLowerCase(), attrs = String(el.className || '') + ' ' + Array.prototype.map.call(el.attributes || [], function (a) { return a.name + '=' + a.value; }).join(' ');
    var label = String(el.innerText || el.value || el.getAttribute('aria-label') || '').trim();
    var write = /حفظ|تعديل|حذف|اضاف|إضاف|اعتماد|تعطيل|إيقاف|رفع|استيراد|استرجاع|إنشاء|جديد|إرسال|سداد|دفع|استبدال|ترقية|موافقة|رفض|مسح|تأكيد|تنفيذ/i.test(label) ||
      /edit|save|delete|upload|import|restore|approve|suspend|remove|mutate|update|add|create/i.test(id + ' ' + attrs) ||
      el.matches('[data-pl-edit],[data-pl-save],[data-save],[data-delete],[data-edit],[data-approve],[data-user-action],[data-upload],[data-src]');
    if (write) { e.preventDefault(); e.stopImmediatePropagation(); savedCopyWriteBlocked(); }
  }
  document.addEventListener('click', savedCopyClickGuard, true);
  document.addEventListener('submit', function (e) { if (__hsxSavedMode && !e.target.matches('#hsxChatForm,#hsaiChatForm')) { e.preventDefault(); e.stopImmediatePropagation(); savedCopyWriteBlocked(); } }, true);
  /* ===== v266 (ب): الملخص الجاهز =====
     وقت الرفع (جهاز المدير) بنحسب كل أرقام الشاشات مرة واحدة ونخزّنها ملخص صغير
     (أكواد وأسماء وأرصدة وإجماليات) — بدل ما كل جهاز يعيد الحساب. الملخص بيتضغط
     وينرفع في مستند واحد company/snapshot/summary، والمناديب بينزّلوه لوحده.
     الملخص **مشتق من نفس دوال الحساب** (custBal · supBal · stockRowsAll · totals)،
     فمفيش معادلة تانية — وده اللي اختبار المقارنة بيتأكد منه. */
  var SUMMARY_DOC = ['company', 'snapshot', 'summary'];
  function buildSummary() {
    var d = D() || {}, out = {
      v: 'v266', at: new Date().toISOString(),
      day: (d.meta && (d.meta.day || d.meta.period_to)) || '',
      customers: [], suppliers: [], items: [], totals: {}, counts: {}
    };
    try {
      (d.customers || []).forEach(function (c) {
        var b = null;
        try { b = custBal(c); } catch (e) { b = null; }
        out.customers.push([String(c && c.code != null ? c.code : ''), String((c && c.name) || ''), b == null ? null : Math.round(Number(b) * 100) / 100]);
      });
    } catch (eC) { try { hsxLogErr('summary.customers', eC); } catch (e2) {} }
    try {
      (supplierRows() || []).forEach(function (x) {
        var b = null; try { b = supBal(x); } catch (e) { b = null; }
        out.suppliers.push([String(x && x.code != null ? x.code : ''), String((x && x.name) || ''),
          b == null ? null : Math.round(Number(b) * 100) / 100,
          (x && x.purchases != null) ? Math.round(Number(x.purchases) * 100) / 100 : null]);
      });
    } catch (eS) { try { hsxLogErr('summary.suppliers', eS); } catch (e2) {} }
    try {
      (stockRowsAll() || []).forEach(function (r) {
        out.items.push([String(r && r.code != null ? r.code : ''), String((r && (r.name || r.item)) || ''),
          (r && r.bal != null && isFinite(Number(r.bal))) ? Math.round(Number(r.bal) * 100) / 100 : null]);
      });
    } catch (eI) { try { hsxLogErr('summary.items', eI); } catch (e2) {} }
    try {
      var c = root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last();
      var t = (c && c.totals) || null;
      if (t) out.totals = { sales: t.sales, returns: t.returns, purchases: t.purchases, payments: t.payments, salesN: t.salesN, purchasesN: t.purchasesN };
    } catch (eT) { try { hsxLogErr('summary.totals', eT); } catch (e2) {} }
    out.counts = { customers: out.customers.length, suppliers: out.suppliers.length, items: out.items.length };
    return out;
  }
  /* تطبيق الملخص قبل وصول الحزمة الكاملة: الشاشات بتعرض الأرقام فورًا، والتفاصيل
     (كشف/فاتورة) بتقول «لسه بتتنزّل» لحد ما الصفوف توصل. */
  function applySummary(sum) {
    if (!sum || !sum.customers) return false;
    root.__HSX_SUMMARY = sum;
    try {
      var cur = D();
      var hasBak = !!(cur && cur.meta && cur.meta.ok === true && ((cur.invoices || []).length));
      if (hasBak) return true;   /* البيانات الكاملة موجودة — الملخص مش محتاج يتطبق */
      var light = {
        meta: { ok: true, day: sum.day || '', source: 'ملخص السحابة', summaryOnly: true, summaryAt: sum.at || '' },
        customers: (sum.customers || []).map(function (r) { return { code: r[0], name: r[1], balance: r[2], balance_source: 'summary' }; }),
        suppliers: (sum.suppliers || []).map(function (r) { return { code: r[0], name: r[1], balance: r[2], purchases: r[3] }; }),
        items: (sum.items || []).map(function (r) { return { code: r[0], name: r[1], balance: r[2] }; }),
        invoices: [], payments: [], openings: [],
        ext: {}
      };
      root.HSBI_USE_DATA(light, 'cloud-summary');
      try { root.__HSX_CACHE = null; } catch (e1) {}
      try { if (typeof rerenderCurrent === 'function') rerenderCurrent(); } catch (e2) {}
      try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (e3) {}
      return true;
    } catch (e) { try { hsxLogErr('applySummary', e); } catch (e2) {} return false; }
  }
  /* مؤشر «البيانات محدّثة» — بيقرا آخر تحديث من الملخص/الحزمة. */
  /* ===== v266 (قرار المالك): شريط حالة دائم =====
     «بيانات حتى 26/12» ظاهر فوق كل شاشة، وبيبقى أصفر لو البيانات أقدم من 24 ساعة
     أو إحنا بدون اتصال، وأحمر-برتقالي لو فيه تحديث جديد مستني ضغطة. */
  var __updateAvail = null, __netOffline = false, __netSince = 0, __badgeCssDone = false;
  function badgeCss() {
    if (__badgeCssDone) return; __badgeCssDone = true;
    try {
      var st = document.createElement('style'); st.id = 'hsxBadgeCss';
      st.textContent = '.hsx-data-badge{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:11.5px;line-height:1.7;padding:5px 10px;margin:0 0 8px;border-radius:9px;border:1px solid rgba(16,185,129,.35);background:rgba(16,185,129,.08);color:#065f46}'
        + '.hsx-data-badge.is-stale{border-color:rgba(245,158,11,.45);background:rgba(245,158,11,.10);color:#92400e}'
        + '.hsx-data-badge.is-off{border-color:rgba(239,68,68,.40);background:rgba(239,68,68,.08);color:#991b1b}'
        + '.hsx-data-badge .dot{width:7px;height:7px;border-radius:99px;background:currentColor;display:inline-block;opacity:.7}'
        + '.hsx-data-badge .hsx-badge-upd{font-weight:800;text-decoration:underline}'
        + '@media(prefers-color-scheme:dark){.hsx-data-badge{color:#6ee7b7}.hsx-data-badge.is-stale{color:#fcd34d}.hsx-data-badge.is-off{color:#fca5a5}}';
      document.head.appendChild(st);
    } catch (e) { }
  }
  function badgeHost() { return document.querySelector('main.container') || document.body; }
  function badgeTime(ms) {
    try { var d = new Date(Number(ms) || Date.now()); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ' · ' + ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2); } catch (e) { return ''; }
  }
  /* حالة الشريط كأرقام/نصوص — الاختبارات بتقراها من غير DOM. */
  function badgeInfo() {
    var day = ''; try { day = refDay(); } catch (e) { day = ''; }
    var at = 0; try { at = Number(__snapMeta && __snapMeta.at) || 0; } catch (e2) { }
    return {
      day: day || '',
      dataAt: at,
      fresh: !!(at && (Date.now() - at) < 24 * 3600 * 1000),
      offline: !!__netOffline,
      offlineSince: __netSince || 0,
      update: __updateAvail ? { day: __updateAvail.day || '', at: __updateAvail.at || 0 } : null
    };
  }
  function renderBadge() {
    try {
      badgeCss();
      var host = badgeHost(); if (!host) return;
      var el = document.getElementById('hsxDataBadge');
      if (!el) { el = document.createElement('div'); el.id = 'hsxDataBadge'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); }
      if (el.parentNode !== host) { if (host.firstChild) host.insertBefore(el, host.firstChild); else host.appendChild(el); }
      var __bi = badgeInfo();
      var day = __bi.day, fresh = __bi.fresh;
      var parts = ['<span>بيانات حتى <b>' + esc(day || '—') + '</b></span>'];
      if (__netOffline) parts.push('<span>بدون اتصال — آخر تحقق: ' + esc(badgeTime(__netSince || Date.now())) + '</span>');
      if (__updateAvail) parts.push('<span class="hsx-badge-upd">فيه تحديث جديد' + (__updateAvail.day ? ' بتاريخ ' + esc(__updateAvail.day) : '') + ' — التفاصيل لسه من النسخة القديمة · اضغط للتحديث</span>');
      el.className = 'hsx-data-badge ' + (__netOffline ? 'is-off' : (fresh ? 'is-fresh' : 'is-stale'));
      el.innerHTML = parts.join('<i class="dot"></i>');
      el.onclick = __updateAvail ? function () { applyUpdateNow(); } : null;
      el.style.cursor = __updateAvail ? 'pointer' : 'default';
    } catch (e) { }
  }
  /* ===== v266 (طلب المالك): بحث سريع بالاسم في الشاشة الأولى =====
     بيكتب أول حروف اسم المورد/العميل → الرصيد بيظهر فورًا من بيانات الجهاز،
     من غير ما يفتح شاشة الموردين ولا يستنى شبكة. */
  var __quickCss = false;
  function quickCss() {
    if (__quickCss) return; __quickCss = true;
    try {
      var st = document.createElement('style'); st.id = 'hsxQuickCss';
      st.textContent = '.hsx-quick{margin:0 0 10px;padding:10px 12px;border:1px solid rgba(56,189,248,.35);border-radius:12px;background:rgba(56,189,248,.06)}'
        + '.hsx-quick input{width:100%;box-sizing:border-box;padding:9px 11px;border-radius:9px;border:1px solid #cbd5e1;font:inherit;font-size:13.5px;background:#fff;color:#0f172a}'
        + '.hsx-quick .hsx-q-out{margin-top:7px;font-size:12.5px;line-height:1.9}'
        + '.hsx-quick .hsx-q-row{display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-top:1px dashed rgba(148,163,184,.35)}'
        + '.hsx-quick .hsx-q-row:first-child{border-top:0}'
        + '.hsx-quick .hsx-q-row b{white-space:nowrap}'
        + '.hsx-quick .hsx-q-kind{opacity:.6;font-style:normal;font-size:11px}'
        + '@media(prefers-color-scheme:dark){.hsx-quick input{background:#0f172a;color:#e2e8f0;border-color:#334155}}';
      document.head.appendChild(st);
    } catch (e) { }
  }
  function qNorm(v) { return String(v == null ? '' : v).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ـ/g, '').trim(); }
  function quickRows(q) {
    var nq = qNorm(q), out = [];
    if (!nq) return out;
    var hit = function (nm, code) { return qNorm(nm).indexOf(nq) === 0 || qNorm(nm).indexOf(' ' + nq) >= 0 || String(code == null ? '' : code) === q; };
    try {
      (HSBI_SUPPLIERS.list() || []).forEach(function (x) {
        if (!x || out.length > 11) return;
        if (hit(x.name, x.code)) { var b = null; try { b = supBal(x); } catch (e) { b = x.balance; } out.push({ kind: 'مورد', name: x.name, code: x.code, bal: b }); }
      });
    } catch (eS) { }
    try {
      ((D() || {}).customers || []).forEach(function (c) {
        if (!c || out.length > 15) return;
        if (hit(c.name, c.code)) { var b2 = null; try { b2 = custBal(c); } catch (e) { b2 = c.balance; } out.push({ kind: 'عميل', name: c.name, code: c.code, bal: b2 }); }
      });
    } catch (eC) { }
    return out.slice(0, 12);
  }
  function renderQuickSearch() {
    try {
      var host = document.getElementById('view-home');
      if (!host) return;
      var d = D() || {};
      if (!(d.meta && d.meta.ok === true) && !((d.customers || []).length)) return;
      if (document.getElementById('hsxQuickBox')) return;
      quickCss();
      var box = document.createElement('div');
      box.id = 'hsxQuickBox'; box.className = 'hsx-quick';
      box.innerHTML = '<input id="hsxQuickQ" type="search" autocomplete="off" dir="rtl" placeholder="اكتب أول حروف اسم المورد أو العميل → الرصيد فورًا">'
        + '<div class="hsx-q-out" id="hsxQuickOut"></div>';
      if (host.firstChild) host.insertBefore(box, host.firstChild); else host.appendChild(box);
      var inp = document.getElementById('hsxQuickQ'), out = document.getElementById('hsxQuickOut');
      if (!inp || !out) return;
      inp.oninput = function () {
        var q = String(inp.value || '').trim();
        if (!q) { out.innerHTML = ''; return; }
        var rows = quickRows(q);
        if (!rows.length) { out.innerHTML = '<div class="hint">مفيش نتيجة لـ«' + esc(q) + '»</div>'; return; }
        out.innerHTML = rows.map(function (r) {
          return '<div class="hsx-q-row"><span>' + esc(r.name) + ' <i class="hsx-q-kind">' + r.kind + ' ' + esc(r.code) + '</i></span><b>' + (r.bal == null ? 'غير متاح' : money(r.bal)) + '</b></div>';
        }).join('');
      };
    } catch (e) { }
  }
  function hsxNetBadge(offline, since) { __netOffline = !!offline; if (since) __netSince = Number(since) || Date.now(); renderBadge(); }
  function showUpdateBar(info) { __updateAvail = info || null; renderBadge(); }
  function hideUpdateBar() { __updateAvail = null; renderBadge(); }
  function applyUpdateNow() {
    hideUpdateBar();
    try { toast('بنحدّث البيانات…'); } catch (e) { }
    snapDownload({ force: true, quiet: true }).then(function () {
      try { if (typeof rerenderCurrent === 'function') rerenderCurrent(); } catch (e) { }
      try { renderBadge(); } catch (e2) { }
    }).catch(function (e) { try { toast('التحديث ما تمش — ' + snapErrText(e)); } catch (e3) { } try { renderBadge(); } catch (e4) { } });
  }
  try {
    document.addEventListener('DOMContentLoaded', function () {
      try { new MutationObserver(function () { if (!document.getElementById('hsxDataBadge')) renderBadge(); if (!document.getElementById('hsxQuickBox')) renderQuickSearch(); }).observe(document.body, { childList: true }); } catch (e) { }
    });
  } catch (e0) { }

  function dataFreshLine() {
    var sum = root.__HSX_SUMMARY, m = __snapMeta;
    var at = (sum && sum.at) || (m && m.at ? new Date(Number(m.at)).toISOString() : '');
    if (!at) return '';
    var when = String(at).slice(0, 16).replace('T', ' ');
    return 'البيانات محدّثة — آخر تحديث ' + when;
  }
  root.HSX_SUMMARY = { build: buildSummary, apply: applySummary, line: dataFreshLine, DOC: SUMMARY_DOC };

  /* رفع الملخص: JSON → gzip → base64 في مستند واحد (company/snapshot/summary). */
  function snapPushSummary(meta) {
    var fb = snapFb(); if (!fb) return Promise.resolve(null);
    var F = fb.F, sum = null;
    try { sum = buildSummary(); } catch (e) { return Promise.resolve(null); }
    sum.sig = snapSignature(meta);
    return loadJs(vendorBase() + 'fflate.min.js').then(function () {
      var json = JSON.stringify(sum);
      var gz = root.fflate.gzipSync(root.fflate.strToU8(json), { level: 6 });
      var b64 = snapU8ToB64(gz);
      return F.setDoc(F.doc(fb.db, SUMMARY_DOC[0], SUMMARY_DOC[1], SUMMARY_DOC[2]), {
        sig: sum.sig, at: Date.now(), day: sum.day || '', bytes: gz.length, json: json.length, d: b64
      }).then(function () {
        try { console.info('[HSX-SNAP] الملخص اترفع — ' + Math.round(gz.length / 1024) + 'KB مضغوط'); } catch (e) {}
        return { bytes: gz.length };
      });
    });
  }
  /* تنزيل الملخص لوحده (قراءة مستند واحد) — أرخص بكتير من الحزمة الكاملة. */
  function snapPullSummary() {
    var fb = snapFb(); if (!fb) return Promise.resolve(null);
    var F = fb.F;
    return Promise.resolve(F.getDoc(F.doc(fb.db, SUMMARY_DOC[0], SUMMARY_DOC[1], SUMMARY_DOC[2]))).then(function (snap) {
      if (!snap || !snap.exists || !snap.exists()) return null;
      var d = snap.data() || {};
      if (!d.d) return null;
      return loadJs(vendorBase() + 'fflate.min.js').then(function () {
        var gz = snapB64ToU8(d.d);
        var json = root.fflate.strFromU8(root.fflate.gunzipSync(gz));
        var sum = JSON.parse(json);
        sum.sig = d.sig || '';
        return sum;
      });
    }).catch(function () { return null; });
  }
  root.HSX_SUMMARY_PUSH = snapPushSummary;

  function snapUpload(onProg) {
    var fb = snapFb();
    if (!fb) return Promise.reject(new Error('محتاج تسجيل دخول حقيقي الأول'));
    if (!hsxIsManager()) return Promise.reject(new Error('رفع البيانات للسحابة للمالك أو المدير فقط'));
    var F = fb.F;
    onProg && onProg('بيجهّز الحزمة…');
    return packSources().then(function (blob) { return blob.arrayBuffer(); }).then(function (buf) {
      var u8 = new Uint8Array(buf);
      var total = Math.ceil(u8.length / SNAP_CHUNK_BYTES);
      onProg && onProg('الحزمة ' + (u8.length / 1048576).toFixed(1) + ' ميجا · ' + total + ' جزء');
      var i = 0;
      function next() {
        if (i >= total) return Promise.resolve();
        var slice = u8.subarray(i * SNAP_CHUNK_BYTES, (i + 1) * SNAP_CHUNK_BYTES);
        return F.setDoc(snapDocRef('c' + i), { i: i, n: total, d: snapU8ToB64(slice) }).then(function () {
          onProg && onProg('اترفع ' + (i + 1) + ' من ' + total + ' جزء');
          i++;
          return next();
        });
      }
      return next().then(function () {
        var st = srcState(), dd = D() || {};
        var meta = {
          at: Date.now(),
          day: (dd.meta && (dd.meta.day || dd.meta.period_to)) || '',
          customers: (dd.customers || []).length,
          invoices: (dd.invoices || []).length,
          files: Object.keys(st).filter(function (k) { return st[k] && st[k].at; }).map(function (k) { return k + ':' + (st[k].rows || 0); }).join(','),
          bytes: u8.length, chunks: total, by: (HSXA.user && HSXA.user.email) || ''
        };
        /* v266: المستند الخفيف اللي كل الأجهزة بتقراه في الخلفية: نسخة + تاريخ البيانات. */
        meta.version = Number(meta.at) || Date.now();
        meta.dataDate = meta.day || '';
        meta.uploadedAt = Number(meta.at) || Date.now();
        return F.setDoc(snapMetaDoc(), meta).then(function () {
          __snapMeta = meta;
          /* v266 (ب): الملخص الجاهز — مستند واحد صغير، المندوب بينزّله بدل الحزمة. */
          try { return snapPushSummary(meta).then(function () { return meta; }, function () { return meta; }); } catch (eSum) { return meta; }
        });
      }).then(function (meta) {
        /* الرفع خلص: نمسح الملف الخام من الجهاز ونقول الرقم اللي اتوفّر. */
        return snapDropRaw('cloud-push').then(function (d) {
          if (d && d.dropped) {
            __lastPush.freed = d.rawSize;
            __lastPush.freedAfter = d.after;
            try { toast('اتمسح الملف الخام من الجهاز — اتوفّر ' + fmtSize(d.rawSize)); } catch (e) { }
          }
          return meta;
        });
      });
    });
  }
  /* v208: بعد ما الرفع للسحابة ينجح، الملف الخام (الباك التقيل) بيتشال من الجهاز.
     المشتقات اللي المنصة بتعرض بيها بتفضل زي ما هي، والحزمة نفسها على السحابة،
     وpackBak() بيبني من البيانات المفكوكة مش من الملف — فمفيش حاجة بتتكسر. */
  function snapDropRaw(reason) {
    var before = null;
    function est() {
      return new Promise(function (ok) {
        try {
          if (!(root.navigator && root.navigator.storage && root.navigator.storage.estimate)) return ok(null);
          root.navigator.storage.estimate().then(function (e) { ok(e && e.usage ? e.usage : null); }, function () { ok(null); });
        } catch (e) { ok(null); }
      });
    }
    return est().then(function (u0) {
      before = u0;
      return archGet();
    }).then(function (rec) {
      var hadRaw = !!(rec && rec.blob && (rec.blob.size || rec.size));
      var rawSize = hadRaw ? (rec.blob.size || rec.size || 0) : 0;
      if (!hadRaw) return { dropped: false, rawSize: 0, before: before, after: before };
      var light = Object.assign({}, rec, {
        blob: null, rawDroppedAt: Date.now(), rawDroppedBy: reason || 'push',
        size: rec.size || rawSize
      });
      return archPut(light).then(function () {
        try { __archRec = light; } catch (e) { }
        return est();
      }).then(function (u1) {
        return { dropped: true, rawSize: rawSize, before: before, after: u1 };
      });
    }).catch(function (e) {
      return { dropped: false, err: String(e && (e.message || e)) };
    });
  }
  /* v214: بصمة الحزمة بتتقرا مرة واحدة كل 30 دقيقة (مش مع كل فتح ولا مع كل تنقل). */
  var SNAP_META_KEY = 'hsx.snap.meta.v1', SNAP_META_TTL = 24 * 60 * 60 * 1000;
  var __appliedSig = '';
  try { __appliedSig = String(root.localStorage.getItem('hsx.snap.sig.v1') || ''); } catch (eSig) { }
  function snapMeta(force) {
    var fb = snapFb();
    if (!fb) return Promise.resolve(null);
    if (!force) {
      try {
        var c = JSON.parse(root.localStorage.getItem(SNAP_META_KEY) || 'null');
        if (c && (Date.now() - (Number(c.at) || 0)) < SNAP_META_TTL) { __snapMeta = c.m || null; return Promise.resolve(c.m || null); }
      } catch (eC) { }
    }
    return fb.F.getDoc(snapMetaDoc()).then(function (snap) {
      __snapErr = null;
      var m = snap.exists() ? snap.data() : null;
      try { root.localStorage.setItem(SNAP_META_KEY, JSON.stringify({ at: Date.now(), m: m })); } catch (eW) { }
      return m;
    }).catch(function (e) { __snapErr = e || new Error('snapMeta'); return null; });
  }
  var __snapApplied = null;   /* آخر حزمة اتطبقت فعليًا: {at, chunks, bytes} */
  /* v210: بوابة زمنية — أول 60 ثانية من الفتح ممنوع أي توست «اتحدّثت».
     (على localhost بس فيه ?hsxnotify=ثواني لتقصير البوابة في الاختبار.) */
  var __notifyAllowed = false;
  var __notifyAfterMs = 60000;
  try {
    if (/^(localhost|127\.0\.0\.1)$/.test(String(location.hostname || ''))) {
      var __nm = String(location.search || '').match(/[?&]hsxnotify=(\d+)/);
      if (__nm && __nm[1]) __notifyAfterMs = Math.max(1, Number(__nm[1])) * 1000;
    }
  } catch (eN) { }
  setTimeout(function () { __notifyAllowed = true; }, __notifyAfterMs);
  function snapSignature(m) { return m ? [Number(m.at) || 0, Number(m.chunks) || 0, Number(m.bytes) || 0].join('|') : ''; }
  /* v265: شاشة «جاري التحميل» لمسار السحابة — بتقول اللي بيحصل (بينزّل · بيفك · بيحسب)
     وتقدّمها. عرض بس: مابتغيّرش أي نتيجة، وأي فشل فيها بيتجاهل نفسه. */
  var __dlT0 = 0;
  /* فك ضغط غير متزامن: fflate.unzip بيشتغل في worker لو المتصفح سامح، وإلا sync. */
  function unzipAsync(all) {
    return new Promise(function (resolve, reject) {
      try {
        if (root.fflate && typeof root.fflate.unzip === 'function') {
          root.fflate.unzip(all, function (err, out) { if (err) reject(err); else resolve(out); });
        } else if (root.fflate && typeof root.fflate.unzipSync === 'function') {
          resolve(root.fflate.unzipSync(all));
        } else reject(new Error('قارئ الضغط مش متاح'));
      } catch (e) { reject(e); }
    });
  }
  function dlBox() {
    var b = $('hsxDlBox');
    if (b) return b;
    b = document.createElement('div');
    b.id = 'hsxDlBox';
    b.dir = 'rtl';
    b.setAttribute('role', 'status');
    b.setAttribute('aria-live', 'polite');
    b.style.cssText = 'position:fixed;inset-inline:12px;bottom:12px;z-index:9002;background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:10px 12px;color:#e2e8f0;font-size:12.5px;box-shadow:0 10px 30px rgba(0,0,0,.35);font-family:Cairo,Arial,sans-serif';
    b.innerHTML = '<div id="hsxDlTxt" style="margin-bottom:6px;white-space:normal">بنجهّز البيانات…</div>' +
      '<div style="height:5px;border-radius:99px;background:#1e293b;overflow:hidden"><div id="hsxDlBar" style="height:100%;width:8%;background:#10b981;transition:width .3s"></div></div>' +
      '<div id="hsxDlEta" style="margin-top:6px;opacity:.75"></div>' +
      '<button type="button" id="hsxDlRetry" style="display:none;margin-top:8px;padding:7px 14px;border:0;border-radius:9px;background:#10b981;color:#04140d;font-weight:800">جرّب تاني</button>';
    document.body.appendChild(b);
    return b;
  }
  function dlStep(txt, pct) {
    try {
      var b = dlBox();
      var t = $('hsxDlTxt'), bar = $('hsxDlBar'), eta = $('hsxDlEta');
      if (!__dlT0) __dlT0 = Date.now();
      if (t) t.textContent = txt;
      if (bar && pct) bar.style.width = Math.max(8, Math.min(100, pct)) + '%';
      if (eta) {
        var el = Math.round((Date.now() - __dlT0) / 1000);
        eta.textContent = el >= 2 ? ('عدّى ' + el + ' ثانية') : '';
      }
      var rb = $('hsxDlRetry'); if (rb) rb.style.display = 'none';
    } catch (e) { }
  }
  function dlFail(msg, retry) {
    try { root.__hsxSnapBusy = false; } catch (eB2) {}
    try {
      var b = dlBox();
      var t = $('hsxDlTxt'), bar = $('hsxDlBar'), rb = $('hsxDlRetry');
      if (t) t.textContent = msg;
      if (bar) bar.style.background = '#ef4444';
      if (rb) { rb.style.display = 'inline-block'; rb.onclick = function () { __dlT0 = 0; try { rb.style.display = 'none'; if (bar) bar.style.background = '#10b981'; } catch (e2) { } if (retry) retry(); }; }
    } catch (e) { }
  }
  function dlDone() {
    try { root.__hsxSnapBusy = false; } catch (eB) {}
    try { __dlT0 = 0; var b = $('hsxDlBox'); if (b && b.parentNode) b.parentNode.removeChild(b); } catch (e) { }
  }

  /* ===== v266: كاش الحزمة المفكوكة على الجهاز =====
     المشكلة قبل كده: الباك المشكّل كان في الذاكرة بس، فكل فتح صفحة كان بينزّل
     الحزمة ويفك ضغطها ويعيد الحساب (6+ ثواني على موبايل). دلوقتي بنحفظ الناتج
     (الباك + صفوف الملفات + بصمة الحزمة) في IndexedDB، والفتح بيقراه من الجهاز
     على طول. التنزيل بيحصل بس لما بصمة السحابة تتغير أو مفيش نسخة محفوظة. */
  var SNAP_LOCAL_KEY = '__snap';
  function snapLocalSave(payload, m) {
    try {
      var rec = { sig: snapSignature(m), at: Number(m.at) || 0, chunks: Number(m.chunks) || 0, bytes: Number(m.bytes) || 0,
        bak: payload.bak || null, rows: payload.rows || {}, lines: payload.lines || {}, files: payload.files || {} };
      return srcDbPut(SNAP_LOCAL_KEY, rec);
    } catch (e) { return Promise.resolve(false); }
  }
  function snapLocalLoad() {
    return srcDbAll().then(function (all) {
      var rec = all && all[SNAP_LOCAL_KEY];
      if (!rec || !rec.bak) return null;
      return rec;
    }).catch(function () { return null; });
  }
  /* تطبيق حزمة محفوظة على الجهاز — نفس ترتيب التنزيل بالظبط، من غير شبكة. */
  function snapLocalApply(rec) {
    return Promise.resolve().then(function () {
      if (!rec || !rec.bak) return false;
      try {
        var bak = hydratePackedBak(rec.bak);
        root.HSBI_USE_DATA(bak, 'local-snapshot');
      } catch (e) { return false; }
      try {
        var st = srcState();
        Object.keys(rec.files || {}).forEach(function (k) { st[k] = Object.assign({ shared: true }, rec.files[k]); });
        root.localStorage.setItem(SRC_KEY, JSON.stringify(st));
      } catch (e2) {}
      Object.keys(rec.rows || {}).forEach(function (k) { __srcRows[k] = rec.rows[k]; });
      Object.keys(rec.lines || {}).forEach(function (k) { __srcLines[k] = rec.lines[k]; });
      try { root.__HSX_CACHE = null; } catch (e3) {}
      try { if (typeof computeOnce === 'function') computeOnce(true); } catch (e4) {}
      try { if (typeof applyDebtsBalances === 'function') applyDebtsBalances(); } catch (e5) {}
      try { __snapApplied = { at: rec.at || 0, chunks: rec.chunks || 0, bytes: rec.bytes || 0, sig: rec.sig }; __appliedSig = rec.sig; } catch (e6) {}
      try { __noteMap = null; __noteFor = null; __bakAgg = null; } catch (e7) {}
      try { renderBadge(); } catch (e8) {}
      try { renderQuickSearch(); } catch (e9) {}
      return true;
    }).catch(function () { return false; });
  }

  function snapDownload(opts) {
    try { root.__hsxSnapBusy = true; } catch (e0) {}
    var fb = snapFb();
    if (!fb) return Promise.reject(new Error('محتاج تسجيل دخول حقيقي'));
    var F = fb.F;
    dlStep('بنجيب بيانات النسخة من السحابة…', 12);
    return snapMeta(opts && opts.force).then(function (m) {
      if (!m || !m.chunks) { if (__snapErr) throw __snapErr; throw new Error('مفيش حزمة مرفوعة على السحابة'); }
      /* v214: نفس البصمة = مفيش تنزيل ومفيش أي قراءة للأجزاء. */
      var sig0 = snapSignature(m);
      if (!(opts && opts.force) && __appliedSig && __appliedSig === sig0) {
        try { __snapApplied = { at: Number(m.at) || 0, chunks: Number(m.chunks) || 0, bytes: Number(m.bytes) || 0, sig: sig0 }; } catch (e0) { }
        __snapMeta = m;
        if (hasDataInMemory()) return m;
        /* v266: البيانات مش في الذاكرة — نجيبها من الكاش المحلي بدل تنزيل وفك تاني. */
        return snapLocalLoad().then(function (rec) {
          if (rec && rec.sig === sig0) return snapLocalApply(rec).then(function (ok) { if (ok) return m; return downloadAndApply(m, sig0); });
          return downloadAndApply(m, sig0);
        });
      }
      return downloadAndApply(m, sig0);
    });
  }

  /* جسم التنزيل + الفك + التطبيق — دالة لوحدها عشان يتنادى عليها من مسارين:
     تنزيل جديد، أو رجوع للكاش المحلي لما البصمة زي ما هي. */
  function downloadAndApply(m, sig0) {
    /* v266: الدالة اتفصلت بره snapDownload، وكانت بتستخدم F من غير ما تعرّفه
       → ReferenceError «F is not defined» عند أي تنزيل من السحابة. */
    var __fb = snapFb();
    if (!__fb) return Promise.reject(new Error('محتاج تسجيل دخول حقيقي'));
    var F = __fb.F;
    var parts = [], i = 0;
      dlStep('بينزّل البيانات (' + m.chunks + ' جزء)…', 20);
      function next() {
        if (i >= m.chunks) return Promise.resolve();
        dlStep('بينزّل ' + (i + 1) + ' من ' + m.chunks + ' جزء…', 20 + Math.round((i / Math.max(1, m.chunks)) * 55));
        return F.getDoc(snapDocRef('c' + i)).then(function (snap) {
          if (!snap.exists()) throw new Error('جزء ناقص: c' + i);
          parts.push(snapB64ToU8(snap.data().d));
          i++;
          return next();
        });
      }
      return next().then(function () {
        __snapApplied = { at: Number(m.at) || 0, chunks: Number(m.chunks) || 0, bytes: Number(m.bytes) || 0, sig: snapSignature(m) };
        try { __appliedSig = snapSignature(m); root.localStorage.setItem('hsx.snap.sig.v1', __appliedSig); } catch (eSg) { }
        var size = parts.reduce(function (a, p) { return a + p.length; }, 0);
        var all = new Uint8Array(size), off = 0;
        parts.forEach(function (p) { all.set(p, off); off += p.length; });
        dlStep('بيفك ضغط البيانات…', 80);
        return loadJs(vendorBase() + 'fflate.min.js').then(function () {
          /* v266: فك الضغط بقى غير متزامن (شغال في worker جوه fflate) — قبل كده
             كان unzipSync على الخيط الرئيسي، فالصفحة كانت بتتجمّد 6 ثواني على
             باك 18 ميجا والعدّاد بيقف مكانه. */
          return unzipAsync(all);
        }).then(function (un) {
          var payload = JSON.parse(root.fflate.strFromU8(un['sources.json']));
          dlStep('بيحسب الأرقام…', 90);
          /* نسيّب فرصة للرسم قبل الحساب التقيل */
          return new Promise(function (r) { setTimeout(r, 40); }).then(function () { return payload; });
        }).then(function (payload) {
          /* v187: الحزمة بقت تشيل ملخص الباك كمان — من غير كده الحساب التاني كان بيشوف
             الملفات وبس، فالمبيعات والدفعات والعملاء بيفضلوا أصفار. */
          try {
            if (payload.bak && payload.bak.meta && payload.bak.meta.ok === true) {
              payload.bak = hydratePackedBak(payload.bak);
              var __cur = D();
              var __hasBak = !!(__cur && __cur.meta && __cur.meta.ok === true && ((__cur.ext && __cur.ext.sale_invoices && __cur.ext.sale_invoices.length) || (__cur.invoices && __cur.invoices.length)));
              if (!__hasBak) {
                root.HSBI_USE_DATA(payload.bak, 'shared-snapshot');
                try { root.__HSX_CACHE = null; } catch (e2) {}
                try { if (typeof computeOnce === 'function') computeOnce(true); } catch (e3) {}
              }
            }
          } catch (eBak) { try { hsxLogErr('snapBak', eBak); } catch (e4) {} }
          var st = payload.files || {};
          Object.keys(payload.rows || {}).forEach(function (k) {
            var rr = payload.rows[k] || [], meta = st[k] || { shared: true };
            meta.shared = true; meta.rows = rr.length; meta.warn = !rr.length;
            meta.missing = srcMissingNormalized(k, rr, (payload.lines || {})[k] || []);
            if (k === 'sales') meta.itemLines = ((payload.lines || {}).sales || []).length;
            if (k === 'purch') meta.total = rr.reduce(function (a, x) { return a + (Number(x && x.total) || 0); }, 0);
            st[k] = meta;
          });
          try { root.localStorage.setItem(SRC_KEY, JSON.stringify(st)); } catch (e) {}
          Object.keys(payload.rows || {}).forEach(function (k) {
            __srcRows[k] = payload.rows[k];
            try { srcDbPut(k, { rows: payload.rows[k], lines: (payload.lines || {})[k] || [], at: (st[k] || {}).at, file: (st[k] || {}).file }); } catch (e) {}
          });
          Object.keys(payload.lines || {}).forEach(function (k) { __srcLines[k] = payload.lines[k]; });
          try { __sqlDb = null; __sqlFor = null; __sqlP = null; } catch (e) {}
          /* v187: نفس ترتيب رفع الملفات بالظبط: نصّفر الكاش، نعيد الحساب، وبعدين
             نطبّق أرصدة ملف المديونات (وإلا computeOnce بيرجّع كل العملاء لرصيد الباك). */
          try { root.__HSX_CACHE = null; } catch (e) {}
          try { if (typeof computeOnce === 'function') computeOnce(true); } catch (e) {}
          try { dlStep('خلص — البيانات جاهزة', 100); setTimeout(dlDone, 400); } catch (eDl) { }
          try { if (typeof applyDebtsBalances === 'function') applyDebtsBalances(); } catch (e) {}
          try { __noteMap = null; __noteFor = null; __bakAgg = null; } catch (e) {}
          try { root.dispatchEvent(new Event('hsbi-local-data')); } catch (e) {}
          try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (e) {}
          __snapMeta = m;
          __netOffline = false; __updateAvail = null;
          try { renderBadge(); } catch (eBd2) { }
          /* v266: نحفظ الناتج على الجهاز — الفتح الجاي فوري من غير تنزيل ولا فك. */
          try { snapLocalSave(payload, m); } catch (eSave) { try { hsxLogErr('snapLocalSave', eSave); } catch (e2) {} }
          return m;
        });
    }).catch(function (e) {
      /* v265: أي فشل في مسار التنزيل بيظهر برسالته وزرار «جرّب تاني» — مش شاشة واقفة. */
      try { dlFail(snapErrText(e), function () { snapDownload({}); }); } catch (eDl) { }
      throw e;
    });
  }
  function snapLineHtml() {
    var m = __snapMeta;
    if (!m) return '';
    var when = new Date(Number(m.at) || 0).toISOString().slice(0, 16).replace('T', ' ');
    return '<div class="note" style="white-space:normal">البيانات من نسخة <b>' + esc(m.day || '—') + '</b> — آخر تحديث <b>' + esc(when) + '</b>' +
      ' · ' + (m.customers || 0) + ' عميل · ' + (m.invoices || 0) + ' فاتورة</div>';
  }

  /* ================= v205: مزامنة تلقائية + حالة واضحة =================
     المشكلة اللي اتلقت: الحزمة ماكانتش بتترفع للسحابة غير لما المالك يدوس زرار
     «ارفع البيانات للسحابة» بنفسه — ومسار النشر القديم (publishNow) مقفول
     (SNAPSHOT_UPLOAD_DISABLED = true). فلو المالك رفع ملفاته وما داسش الزرار،
     الحساب التاني بيفتح على مفيش. دلوقتي: أي رفع ملفات من المالك بيطلق رفع
     تلقائي للسحابة بعد 3 ثواني، وفشله بيظهر في شريط أحمر + في شاشة الرفع. */
  var __autoPushT = null, __autoPushBusy = false, __autoPushQueued = false;
  var __lastPush = { at: 0, ok: null, err: '', chunks: 0, bytes: 0, day: '', reason: '' };
  function snapPushState() { return __lastPush; }
  function snapAutoPush(reason) {
    try {
      if (!HSXA.ready || !snapFb()) return;
      if (!hsxIsManager()) return;
      if (__autoPushT) { try { clearTimeout(__autoPushT); } catch (e) {} }
      __autoPushT = setTimeout(function () {
        __autoPushT = null;
        if (__autoPushBusy) { __autoPushQueued = true; return; }
        __autoPushBusy = true; __autoPushQueued = false;
        __lastPush = { at: Date.now(), ok: null, err: '', chunks: 0, bytes: 0, day: '', reason: reason || '' };
        try { if (typeof renderUpload === 'function') renderUpload(); } catch (e0) {}
        snapUpload(function () {}).then(function (m) {
          __lastPush = { at: Date.now(), ok: true, err: '', chunks: (m && m.chunks) || 0, bytes: (m && m.bytes) || 0, day: (m && m.day) || '', reason: reason || '' };
          if (m) {
            __snapMeta = m;
            /* v214: بعد الرفع بنسجّل البصمة الجديدة — الجهاز ده مش محتاج ينزّل اللي رفعه. */
            try {
              __appliedSig = snapSignature(m);
              root.localStorage.setItem('hsx.snap.sig.v1', __appliedSig);
              root.localStorage.setItem(SNAP_META_KEY, JSON.stringify({ at: Date.now(), m: m }));
            } catch (eSg2) { }
          }
          try { renderSnapBarQuiet(); } catch (e1) {}
          try { if (typeof renderUpload === 'function') renderUpload(); } catch (e2) {}
          try { toast('اترفعت بيانات المنصة للسحابة — الحسابات التانية هتشوفها'); } catch (e3) {}
        }).catch(function (e) {
          var code = String(e && (e.code || ''));
          var msg = (code === 'permission-denied')
            ? 'قواعد Firestore رافضة الكتابة على company/snapshot — الحسابات التانية مش هتشوف البيانات'
            : ('رفع البيانات للسحابة فشل: ' + String((e && (e.message || e.code)) || e));
          __lastPush = { at: Date.now(), ok: false, err: msg, chunks: 0, bytes: 0, day: '', reason: reason || '' };
          try { snapPushFailBar(msg); } catch (e4) {}
          try { if (typeof renderUpload === 'function') renderUpload(); } catch (e5) {}
        }).then(function () {
          __autoPushBusy = false;
          if (__autoPushQueued) { __autoPushQueued = false; snapAutoPush(reason); }
        });
      }, 3000);
    } catch (e) {}
  }
  function snapPushFailBar(msg) {
    var old = $('hsxPushBar');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var d = document.createElement('div');
    d.id = 'hsxPushBar';
    d.dir = 'rtl';
    d.style.cssText = 'position:fixed;inset-inline:12px;bottom:10px;z-index:9001;background:#3b1414;border:1px solid #7f1d1d;border-radius:12px;padding:10px 12px;display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:12.5px;color:#fecaca';
    d.innerHTML = '<span style="white-space:normal">⚠ ' + esc(msg) + '</span>' +
      '<button type="button" id="hsxPushRetry" style="padding:8px 14px;border-radius:9px;border:0;background:#10b981;color:#04140d;font-weight:800;white-space:nowrap">جرّب الرفع تاني</button>';
    document.body.appendChild(d);
    var b = $('hsxPushRetry');
    if (b) b.onclick = function () { b.disabled = true; b.textContent = 'بيرفع…'; try { if (d.parentNode) d.parentNode.removeChild(d); } catch (e) {} snapAutoPush('retry'); };
  }
  /* v205: حساب تاني من غير بيانات — بانر واضح فوق الشاشة بالسبب وزرار تنزيل. */
  function snapEmptyBanner(msg) {
    var old = $('hsxSnapEmpty');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var d = document.createElement('div');
    d.id = 'hsxSnapEmpty';
    d.dir = 'rtl';
    d.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9996;background:#7c2d12;color:#fff;padding:10px 12px;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;font-size:13px';
    d.innerHTML = '<span id="hsxSnapEmptyMsg" style="white-space:normal">' + esc(msg) + '</span>' +
      '<button type="button" id="hsxSnapEmptyDown" style="padding:8px 14px;border-radius:9px;border:0;background:#10b981;color:#04140d;font-weight:800">نزّل بيانات المنصة</button>';
    document.body.appendChild(d);
    var b = $('hsxSnapEmptyDown');
    if (b) b.onclick = function () {
      b.disabled = true; b.textContent = 'بينزّل…';
      snapDownload({ force: true }).then(function (m) {
        try { if (d.parentNode) d.parentNode.removeChild(d); } catch (e) {}
        try { toast('نزلت بيانات المنصة — ' + ((m && m.invoices) || 0) + ' فاتورة'); } catch (e2) {}
        try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (e3) {}
        try { if (typeof rerenderCurrent === 'function') rerenderCurrent(); } catch (e4) {}
      }).catch(function (e) {
        var code = String(e && (e.code || ''));
        b.disabled = false; b.textContent = 'نزّل بيانات المنصة';
        var sp = $('hsxSnapEmptyMsg');
        if (sp) sp.textContent = code === 'permission-denied' ? 'القراءة محجوبة — كلّم المالك يسمح بالقراءة' : ('فشل: ' + String(e && (e.message || e.code) || e));
      });
    };
  }

  var __syncBusy = false, __silentSyncDone = false;
  var __quotaHit = false;
  /* Restored v258 upload, snapshot, and migration helpers, preserving v259 callers. */
function localStoresClear() {
    function del(name) {
      return new Promise(function (ok) {
        try {
          var r = indexedDB.deleteDatabase(name);
          r.onsuccess = function () { ok(true); };
          r.onerror = function () { ok(false); };
          r.onblocked = function () { ok(false); };
        } catch (e) { ok(false); }
      });
    }
    return Promise.all([del('hsbi-working-copy'), del('hsx-src-v1'), del('hsx-archive-v1')]).then(function (r) {
      try { root.localStorage.removeItem(SRC_KEY); } catch (e) { }
      try { root.localStorage.removeItem('hsx-archive-v1'); } catch (e) { }
      return r.every(Boolean);
    });
  }

function localStamp() {
    var st = srcState(), at = 0;
    Object.keys(st || {}).forEach(function (k) { at = Math.max(at, Number((st[k] || {}).at) || 0); });
    try { var d = D(); var dm = d && d.meta && d.meta.day ? Date.parse(d.meta.day) : 0; at = Math.max(at, dm || 0); } catch (e) { }
    return at;
  }

function maybeMigrateLocal() {
    if (__migResult || __migBusy) return Promise.resolve(__migResult);
    if (!snapFb() || !hsxIsOwner()) return Promise.resolve(null);
    if (!hasDataInMemory()) return Promise.resolve(null);
    __migBusy = true;
    try { snapProblem('بيتحقق من بيانات السحابة قبل أي مسح…', false); } catch (eM) { }
    return snapMigrate().then(function (r) {
      __migResult = r; __migBusy = false;
      try { snapClearProblem(); } catch (e) { }
      if (r && r.cleared) { try { toast('اتأكدنا من الرفع على السحابة — اتفرّغ الجهاز من البيانات'); } catch (e) { } }
      else if (r && /failed/.test(String(r.action))) {
        try { snapProblem('الرفع ما تمش — البيانات لسه على جهازك (' + String(r.err || 'التأكيد فشل') + ')', true); } catch (e) { }
      }
      return r;
    }).catch(function (e) { __migBusy = false; return { action: 'error', cleared: false, err: String(e && e.message || e) }; });
  }

function snapSilentSync() {
    if (__syncBusy) return Promise.resolve(null);
    if (__quotaHit) return Promise.resolve(null);
    if (!snapFb() || !HSXA.ready) return Promise.resolve(null);
    __syncBusy = true;
    return snapMeta().then(function (m) {
      if (!m || !m.chunks) { __syncBusy = false; return null; }
      var sig = snapSignature(m);
      if (__snapApplied && __snapApplied.sig === sig) { __syncBusy = false; if (__updateAvail) hideUpdateBar(); return 'same'; }
      /* v266 (قرار المالك): مفيش تحديث صامت بيغيّر الرقم تحت إيده. لو في نسخة أحدث
         بنعرض شريط «فيه تحديث جديد بتاريخ … — اضغط للتحديث» والضغط هو اللي بينزّل. */
      if (hasDataInMemory()) {
        __syncBusy = false;
        showUpdateBar({ sig: sig, day: m.day || '', at: Number(m.at) || 0 });
        try { console.info('[HSX-SNAP] فيه نسخة أحدث (' + sig + ') — مستنية ضغطة'); } catch (e) { }
        return 'pending';
      }
      return snapDownload({ quiet: true }).then(function () {
        __syncBusy = false;
        __netOffline = false;
        try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (e) { }
        try { if (typeof rerenderCurrent === 'function') rerenderCurrent(); } catch (e) { }
        try { renderBadge(); } catch (eB) { }
        return 'updated';
      }).catch(function () { __syncBusy = false; return 'failed'; });
    }).catch(function () { __syncBusy = false; return null; });
  }

function snapMigrate() {
    return snapMeta().then(function (cloud) {
      var localAt = localStamp();
      var cloudAt = cloud ? (Number(cloud.at) || 0) : 0;
      if (cloud && cloud.chunks && cloudAt && localAt && cloudAt >= localAt) {
        /* السحابة أحدث → ننزّلها ونطبقها، وبعد النجاح بس نمسح المحلي. */
        return snapDownload().then(function () {
          return { action: 'cloud-newer', cleared: true, cloud: cloud };
        }).then(function (r) { return localStoresClear().then(function () { return r; }); })
          .catch(function (e) { return { action: 'cloud-newer-failed', cleared: false, err: String((e && (e.code || e.message)) || e) }; });
      }
      /* محلي أحدث أو مفيش سحابة → ارفع، وبعد التأكيد امسح. */
      return snapUpload().then(function (meta) {
        return snapMeta().then(function (again) {
          var okSame = !!(again && meta
            && Number(again.chunks) === Number(meta.chunks)
            && Number(again.bytes) === Number(meta.bytes));
          if (!okSame) return { action: 'verify-failed', cleared: false, meta: meta, again: again };
          return localStoresClear().then(function (cleared) {
            return { action: 'uploaded-verified', cleared: cleared, meta: meta };
          });
        });
      }).catch(function (e) {
        return { action: 'upload-failed', cleared: false, err: String((e && (e.code || e.message)) || e) };
      });
    });
  }

function snapClearProblem() {
    try { var b = $('hsxSnapBar'); if (b && b.parentNode) b.parentNode.removeChild(b); } catch (e) { }
  }

function snapErrText(e) {
    var c = String((e && (e.code || e.message)) || e || '');
    if (/resource-exhausted|quota/i.test(c)) {
      __quotaHit = true;
      return 'الحصة اليومية للمنصة خلصت — بترجع بعد منتصف الليل بتوقيت المحيط الهادي (حوالي 10 الصبح بتوقيتنا). البيانات المحفوظة على جهازك شغالة عادي.';
    }
    if (/permission-denied/.test(c)) return 'مفيش صلاحية لقراءة بيانات المنصة — كلّم المالك';
    if (/unauthenticated/.test(c)) return 'الجلسة انتهت — ادخل تاني';
    if (/unavailable|network|Failed to fetch|offline/i.test(c)) return 'مش قادر أوصل للسحابة — اتأكد من النت. البيانات المحفوظة على جهازك شغالة.';
    return 'مش قادر أجيب بيانات المنصة (' + (c || 'سبب غير معروف') + ')';
  }

function snapProblem(msg, canRetry) {
    var old = $('hsxSnapBar');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var d = document.createElement('div');
    d.id = 'hsxSnapBar';
    d.dir = 'rtl';
    d.style.cssText = 'position:fixed;inset-inline:12px;bottom:10px;z-index:9000;background:#3b1414;border:1px solid #7f1d1d;border-radius:12px;padding:10px 12px;display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:12.5px;color:#fecaca;box-shadow:0 10px 30px rgba(0,0,0,.35)';
    d.innerHTML = '<span id="hsxSnapProblemMsg" style="white-space:normal">' + esc(msg) + '</span>' +
      (canRetry ? '<button type="button" id="hsxSnapRetry" style="padding:8px 14px;border-radius:9px;border:0;background:#10b981;color:#04140d;font-weight:800;cursor:pointer;white-space:nowrap">حاول تاني</button>' : '');
    document.body.appendChild(d);
    var btn = $('hsxSnapRetry');
    if (btn) btn.onclick = function () {
      btn.disabled = true; btn.textContent = 'بيحاول…';
      __snapErr = null;
      snapBoot();
      setTimeout(function () { if ($('hsxSnapRetry') && $('hsxSnapRetry').disabled) { var b2 = $('hsxSnapRetry'); b2.disabled = false; b2.textContent = 'حاول تاني'; } }, 15000);
    };
    return d;
  }

function snapBoot() {
    if (!snapFb() || !HSXA.ready) return;
    if (__quotaHit) return;   /* v214: الحصة خلصت — مفيش أي محاولة قراءة تانية في الجلسة */
    var t0 = Date.now();
    snapMeta().then(function (m) {
      var owner = false;
      try { owner = hsxIsOwner(); } catch (e) {}
      var st = srcState();
      var hasLocal = Object.keys(st).some(function (k) { return st[k] && st[k].at; });
      var hasBak = false;
      try { var __d = D(); hasBak = !!(__d && __d.meta && __d.meta.ok === true && (((__d.invoices || []).length) || (((__d.ext || {}).sale_invoices || []).length))); } catch (eHB) {}
      if (!m) {
        if (!owner && (!hasLocal || !hasBak)) {
          if (__snapErr) {
            snapProblem(snapErrText(__snapErr), !__quotaHit);
          } else {
            snapProblem('لسه مفيش بيانات مرفوعة على السحابة — كلّم المالك يرفعها من حسابه', false);
            try { snapEmptyBanner('مفيش بيانات على جهازك، ولسه مفيش حزمة مرفوعة على السحابة — المالك لازم يرفعها (شاشة الرفع ← «ارفع البيانات للسحابة»).'); } catch (eB2) {}
          }
        }
        try { console.info('[HSX-SNAP] مفيش حزمة (' + (__snapErr ? 'خطأ: ' + String(__snapErr.code || __snapErr.message || '') : 'فاضية') + ') — ' + (Date.now() - t0) + 'ms'); } catch (e) {}
        return;
      }
      __snapMeta = m;
      try { console.info('[HSX-SNAP] بيانات الحزمة وصلت في ' + (Date.now() - t0) + 'ms'); } catch (e) {}
      /* v266 (ب): لو الجهاز مالوش بيانات، نجيب الملخص الصغير الأول ونرسم بيه فورًا،
         والحزمة الكاملة تكمل في الخلفية. المالك/صاحب البيانات المحلية مش محتاجها. */
      if (!hasBak) {
        try {
          snapPullSummary().then(function (sum) {
            if (!sum) return;
            try { applySummary(sum); } catch (eA) {}
            try { console.info('[HSX-SNAP] الملخص اتطبق — ' + (sum.customers || []).length + ' عميل'); } catch (e) {}
          });
        } catch (eSum0) {}
      }
      /* v266: لو البصمة هي هي اللي متطبقة قبل كده، افتح من الكاش المحلي على طول —
         مفيش تنزيل ومفيش فك ومفيش شاشة تحميل. قبل كده كان كل فتح بينزّل ويفك من جديد
         لأن الباك كان في الذاكرة بس. */
      var __sigNow = snapSignature(m);
      if (__appliedSig && __appliedSig === __sigNow) {
        snapLocalLoad().then(function (rec) {
          if (rec && rec.sig === __sigNow) {
            snapLocalApply(rec).then(function (ok) {
              if (!ok) return;
              try { console.info('[HSX-SNAP] فتح فوري من الجهاز — صفر تنزيل'); } catch (e0) {}
              try { if (typeof rerenderCurrent === 'function') rerenderCurrent(); } catch (e1) {}
              try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (e2) {}
            });
            return;
          }
          if (!hasLocal || !hasBak) doDownload();
        });
        return;
      }
      if (!hasLocal || !hasBak) {
        /* حساب تاني مالوش بيانات محلية: بينزّل حزمة المالك تلقائيًا (قراءة فقط). */
        var __beforeSig = __snapApplied ? __snapApplied.sig : '';
        doDownload();
      } else {
        renderSnapBarQuiet();
      }
    });
    function doDownload() {
        snapDownload({ quiet: true }).then(function () {
          renderSnapBarQuiet();
          /* v211: صفر رسائل — المنصة بتحدّث نفسها في الخلفية من غير ما تقول. */
          try { if (typeof rerenderCurrent === 'function') rerenderCurrent(); } catch (e) {}
          try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (e) {}
          try { console.info('[HSX-SNAP] نزلت بيانات المنصة في ' + (Date.now() - t0) + 'ms'); } catch (e) {}
        }).catch(function (e) {
          var why = snapErrText(e);
          snapProblem(why, !__quotaHit);
          try { snapEmptyBanner('مفيش بيانات على جهازك — ' + why); } catch (eB) {}
          try { console.info('[HSX-SNAP] التنزيل فشل بعد ' + (Date.now() - t0) + 'ms — ' + why); } catch (e2) {}
        });
    }
  }

function srcUploadPanel() {
    var st = srcState();
    var sb = srcStatusBlock({});
    var rows = SRC_SLOTS.map(function (sl) {
      var e = st[sl.id] || {};
      var stt = srcStatus(sb && st, sl.id);
      var last = e.at
        ? ('آخر رفع: ' + esc(String(e.at).slice(0, 16).replace('T', ' ')) + ' · ' + (e.rows || 0) + ' صف · ' + esc(e.file || ''))
        : 'لسه ما اترفعش على الجهاز ده';
      return '<div class="hsx-card" style="margin-bottom:10px;padding:12px" data-slot="' + sl.id + '">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
          '<div style="flex:1;min-width:200px">' +
            '<div style="font-weight:800;font-size:15px;margin-bottom:2px">' + esc(sl.name) +
              ' <span class="tag ' + stt.cls + '" data-stag="' + sl.id + '">' + esc(stt.txt) + '</span></div>' +
            '<div class="item-sub" style="white-space:normal">' + esc(sl.hint) + '</div>' +
            '<div class="item-sub" data-sline="' + sl.id + '">' + last + '</div>' +
          '</div>' +
          '<button type="button" class="hsx-upbtn" data-src="' + sl.id + '" style="min-width:200px;padding:15px 20px;font-size:15.5px;font-weight:800;border-radius:12px;border:0;background:#10b981;color:#04140d;cursor:pointer">ارفع ' + esc(sl.name) + '</button>' +
        '</div>' +
        '<div data-sprog="' + sl.id + '" hidden style="margin-top:12px">' +
          '<div style="height:10px;background:#1e293b;border-radius:6px;overflow:hidden"><div data-sfill="' + sl.id + '" style="height:100%;width:0%;background:#10b981;transition:width .15s"></div></div>' +
          '<div class="hint" data-scnt="' + sl.id + '" style="margin-top:6px;font-weight:700">0%</div>' +
        '</div>' +
        '<div class="hint" data-sstat="' + sl.id + '" style="margin-top:6px"></div>' +
        '</div>';
    }).join('');
    return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>ملفات المنصة</h2></div>' +
      '<div class="note" style="margin-bottom:10px;white-space:normal">' + sb.summary + '</div>' + rows + '</div>';
  }

function upProg(id, o) {
    var box = document.querySelector('[data-sprog="' + id + '"]');
    var fill = document.querySelector('[data-sfill="' + id + '"]');
    var cnt = document.querySelector('[data-scnt="' + id + '"]');
    var stat = document.querySelector('[data-sstat="' + id + '"]');
    if (box) box.hidden = false;
    var pct = o.total ? Math.min(100, Math.round((o.loaded / o.total) * 1000) / 10) : 0;
    if (fill) fill.style.width = (o.phase === 'parse' ? 100 : pct) + '%';
    if (fill) fill.style.background = o.phase === 'error' ? '#ef4444' : (o.phase === 'done' ? '#22c55e' : '#10b981');
    var mb = function (b) { var n = Number(b) || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) : Math.max(0, Math.round(n / 1024)) + ' ك.ب'; };
    if (cnt) {
      if (o.phase === 'read') {
        cnt.textContent = 'اتحمّل ' + mb(o.loaded) + ' من ' + mb(o.total) + ' · ' + pct + '%' +
          (o.speed ? (' · ' + (o.speed / 1048576).toFixed(1) + ' ميجا/ث') : '');
      } else if (o.phase === 'parse') {
        cnt.textContent = 'الملف اتحمّل بالكامل (' + mb(o.total) + ') · بيقرأ الصفوف…';
      } else if (o.phase === 'done') {
        cnt.textContent = 'تم · الملف ' + mb(o.total) + ' · ' + (o.rows || 0) + ' صف';
      } else if (o.phase === 'error') {
        cnt.textContent = 'فشل · الملف ' + mb(o.total || 0) + ' — اتقرأ ' + mb(o.loaded || 0);
      }
    }
    if (stat) {
      if (o.phase === 'error') { stat.textContent = 'السبب: ' + (o.error || 'خطأ غير معروف'); stat.style.color = '#f87171'; }
      else if (o.phase === 'done') { stat.textContent = '✅ اتقرأ ' + (o.rows || 0) + ' صف' + (o.lines ? (' · ' + o.lines + ' سطر أصناف') : '') + ' — الأرقام اتحدّثت.'; stat.style.color = '#4ade80'; }
      else if (o.phase === 'parse') { stat.textContent = '⏳ بيقرأ الصفوف من الملف…'; stat.style.color = '#93c5fd'; }
      else if (o.phase === 'read') { stat.textContent = '⬆️ جاري الرفع…'; stat.style.color = '#93c5fd'; }
      else stat.textContent = '';
    }
  }

function readWithProgress(file, as, onProg) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      var lastT = Date.now(), lastB = 0, speed = 0;
      fr.onprogress = function (e) {
        if (!e.lengthComputable) return;
        var now = Date.now(), dt = (now - lastT) / 1000;
        if (dt >= 0.2) { speed = (e.loaded - lastB) / dt; lastT = now; lastB = e.loaded; }
        onProg({ phase: 'read', loaded: e.loaded, total: e.total, speed: speed });
      };
      fr.onload = function () { res(fr.result); };
      fr.onerror = function () { rej(new Error('الجهاز مش قادر يقرا الملف (ممكن يكون مفتوح في برنامج تاني)')); };
      if (as === 'buf') fr.readAsArrayBuffer(file); else fr.readAsText(file, 'utf-8');
    });
  }

function srcIngestProg(id, file, onProg) {
    var nm = String(file.name || '').toLowerCase();
    var total = file.size || 0;
    /* v203: الباك (.bak / TAPE / zip) ليه مسار خاص — مش قارئ إكسل. */
    if (id === 'bak' || /\.bak$/i.test(nm)) {
      return bakIngestAndApply(file, function (p) { try { onProg && onProg(p); } catch (e) {} });
    }
    if (/\.(csv|txt)$/.test(nm)) {
      return readWithProgress(file, 'text', onProg).then(function (text) {
        onProg({ phase: 'parse', loaded: total, total: total });
        var out = [];
        if (root.Papa && root.Papa.parse) out = (root.Papa.parse(String(text || ''), { skipEmptyLines: true }).data || []);
        else out = String(text || '').split(/\r?\n/).filter(Boolean).map(function (l) { return l.split(','); });
        return srcApplyRows(id, file, out);
      });
    }
    if (/\.xlsx$/.test(nm)) {
      return readWithProgress(file, 'buf', onProg).then(function (buf) {
        onProg({ phase: 'parse', loaded: total, total: total });
        return loadJs(vendorBase() + 'xlsx.mini.min.js').then(function () {
          if (!root.XLSX) throw new Error('قارئ الإكسل ماتحمّلتش');
          var wb = root.XLSX.read(new Uint8Array(buf), { type: 'array' });
          var ws = wb.Sheets[wb.SheetNames[0]];
          return root.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, blankrows: false });
        }).then(function (rows) { return srcApplyRows(id, file, rows); });
      });
    }
    /* .xls أو غيره: القارئ القديم (بيفتح الملف بنفسه) */
    onProg({ phase: 'parse', loaded: total, total: total });
    return srcIngest(id, file);
  }

function exclCfgCard() { return ''; }

function wireExclCard() { }

function bakEngineEnsure() {
    if (root.HSBI_BAK_INGEST) return Promise.resolve();
    if (root.__bakEngineLoading) return root.__bakEngineLoading;
    root.__bakEngineLoading = new Promise(function (ok, no) {
      var sc = document.createElement('script');
      sc.src = 'bak-engine.js';
      sc.onload = function () { ok(); try { root.dispatchEvent(new Event('hsbi-engine-ready')); } catch (e) { } };
      sc.onerror = function () { root.__bakEngineLoading = null; no(new Error('محرك قراءة الباك مش موجود على السيرفر (bak-engine.js).')); };
      document.head.appendChild(sc);
    });
    return root.__bakEngineLoading;
  }

function bakWorkerIngest(file, onProg) {
    if (root.__hsxBakWorkerUrl == null) {
      var src = 'self.onmessage=function(ev){var d=ev.data||{};' +
        'if(d.type!=="ingest")return;' +
        'try{importScripts(d.engine);}catch(e){self.postMessage({type:"error",message:"محرك القراءة مش متاح: "+(e&&e.message||e)});return;}' +
        'if(typeof self.HSBI_BAK_INGEST!=="function"){self.postMessage({type:"error",message:"محرك القراءة مش محمّل"});return;}' +
        'self.HSBI_BAK_INGEST(d.file,function(p,phase){self.postMessage({type:"progress",value:p,phase:phase||""});})' +
        '.then(function(out){self.postMessage({type:"done",raw:out.raw,report:out.report});})' +
        '.catch(function(e){self.postMessage({type:"error",message:String((e&&e.message)||e)});});};';
      try { root.__hsxBakWorkerUrl = URL.createObjectURL(new Blob([src], { type: 'application/javascript' })); } catch (eW) { root.__hsxBakWorkerUrl = null; }
    }
    if (!root.__hsxBakWorkerUrl) return Promise.reject(new Error('no-worker'));
    return new Promise(function (ok, no) {
      var w, settled = false;
      try { w = new Worker(root.__hsxBakWorkerUrl); } catch (e0) { no(e0); return; }
      w.onmessage = function (ev) {
        var m = ev.data || {};
        if (m.type === 'progress') { try { onProg && onProg(Number(m.value) || 0, m.phase || ''); } catch (e1) {} return; }
        if (m.type === 'done') { settled = true; try { w.terminate(); } catch (e) {} ok({ raw: m.raw, report: m.report }); return; }
        if (m.type === 'error') { settled = true; try { w.terminate(); } catch (e) {} no(new Error(m.message || 'القراءة فشلت')); }
      };
      w.onerror = function (err) { if (settled) return; settled = true; try { w.terminate(); } catch (e) {} no(new Error((err && err.message) || 'العامل وقف')); };
      try { w.postMessage({ type: 'ingest', file: file, engine: new URL('bak-engine.js', location.href).href }); } catch (e) { no(e); }
    });
  }

function fileKind(file) {
    return new Promise(function (ok) {
      try {
        var fr = new FileReader();
        fr.onload = function () {
          var b = new Uint8Array(fr.result || []);
          var hex = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
          var ascii = Array.prototype.map.call(b, function (x) { return (x >= 32 && x < 127) ? String.fromCharCode(x) : '.'; }).join('');
          if (hex.indexOf('504b0304') === 0 || hex.indexOf('504b0506') === 0) return ok('zip');
          if (hex.indexOf('d0cf11e0') === 0) return ok('xls');
          if (ascii.indexOf('TAPE') === 0) return ok('bak');
          if (hex.indexOf('377abcaf271c') === 0) return ok('7z');
          if (ascii.indexOf('Rar!') === 0) return ok('rar');
          ok('unknown');
        };
        fr.onerror = function () { ok('unknown'); };
        fr.readAsArrayBuffer(file.slice(0, 8));
      } catch (e) { ok('unknown'); }
    });
  }

function arabicFileError(e) {
    var m = String((e && (e.arabic || e.message)) || e || '');
    if (/central directory|is this a zip|zip file/i.test(m)) return 'الملف مش مقروء — اتأكد إنه الباك اللي بيطلع من حساباتي';
    return m || 'الملف مش مقروء';
  }

function bakIngestAndApply(file, onProg) {
    var size = file && file.size || 0;
    var prog = function (p, phase) {
      try { onProg && onProg({ phase: phase || 'قراءة', loaded: Math.round((Number(p) || 0) * size), total: size }); } catch (e) {}
    };
    prog(0, 'بيفتح الملف');
    var __kind = 'unknown';
    var __xlsErr = function () {
      var ex = new Error('ده ملف إكسل — ارفعه في خانته الصح (مبيعات · مديونات · مخزون · دفعات) مش في خانة الباك');
      ex.arabic = ex.message; return ex;
    };
    var run = function () {
      /* v203: نوع الملف من أول 8 بايتات، وكل نوع ليه مساره:
         TAPE = باك SQL خام (المسار الصح) · zip = بنفكّه وندور على .bak جواه ·
         7z/rar = رسالة واضحة · xls/xlsx = رسالة إنه اتحط في الخانة الغلط. */
      return fileKind(file).then(function (kind) {
        __kind = kind || 'unknown';
        if (kind === 'xls') throw __xlsErr();
        if (kind === '7z' || kind === 'rar') {
          var ex = new Error('الملف مضغوط (' + (kind === '7z' ? '7z' : 'rar') + ') — فك الضغط وارفع ملف الباك الأصلي (.bak)');
          ex.arabic = ex.message; throw ex;
        }
        if (kind === 'zip') {
          return bakFromZip(file, prog).then(function (inner) {
            if (!inner) throw __xlsErr();
            file = inner;   /* بنكمل على ملف الباك اللي جوه الـzip */
            size = file.size || size;
          });
        }
        return null;
      }).then(function () { return bakRun(); });
    };
    var bakRun = function () {
      return bakWorkerIngest(file, prog).catch(function () {
        prog(0, 'بيكمل على الخيط الرئيسي');
        return bakEngineEnsure().then(function () { return root.HSBI_BAK_INGEST(file, prog); });
      });
    };
    return run().then(function (out) {
      var raw = out && out.raw, rep = (out && out.report) || {};
      var vz = validateRaw(raw);
      if (!vz.ok) {
        var err = new Error('الملف مرفوض — شكله ناقص أو فيه حقول غلط: ' + ((vz.issues || []).join(' · ')));
        err.arabic = err.message;
        throw err;
      }
      var nd = root.HSBI_DATASET.shape(raw, { filename: file.name, report: rep });
      nd._raw = raw; nd.report = rep || null;
      /* v203: «يوم النسخة» مايتعلقش باسم الملف — لو الاسم مالوش تاريخ بناخده من
         تاريخ آخر تعديل للملف. قاعدة «بعد يوم النسخة يتحسب» بتعتمد عليه. */
      try {
        var __nd = (String(file.name || '').match(/(20\d{2})[-_./]?(\d{2})[-_./]?(\d{2})/) || []);
        var __fileDay = '';
        if (__nd[1]) __fileDay = __nd[1] + '-' + __nd[2] + '-' + __nd[3];
        else if (file.lastModified) {
          var __dt = new Date(file.lastModified);
          __fileDay = __dt.getFullYear() + '-' + ('0' + (__dt.getMonth() + 1)).slice(-2) + '-' + ('0' + __dt.getDate()).slice(-2);
        }
        if (__fileDay && nd.meta) { nd.meta.day = __fileDay; nd.meta.backup_day = __fileDay; }
      } catch (eDay) {}
      try { if (nd.meta) nd.meta.report = rep || null; } catch (e0) {}
      root.HSBI_USE_DATA(nd, 'bak-file');
      try { computeOnce(true); } catch (e1) {}
      var g = root.HSBI_GET_DATA(); if (g) g.ext = raw.ext || g.ext || {};
      try { publishNow(raw, null); } catch (e2) {}
      try { ensureBaseline(nd, file.name); } catch (e3) {}
      try { writeState({ lastLoad: { at: new Date().toISOString(), file: file.name, from: (nd.meta && nd.meta.period_from) || '', to: (nd.meta && nd.meta.period_to) || '', day: (nd.meta && nd.meta.day) || '', size: size } }); } catch (e4) {}
      try { setTimeout(function () { try { impRecordImport(file.name, root.HSBI_GET_DATA() || nd, nd.report || rep || null); } catch (e5) {} }, 1200); } catch (e6) {}
      try { if (root.HSAI_ENGINE && root.HSAI_ENGINE.invalidate) root.HSAI_ENGINE.invalidate(); } catch (e7) {}
      try { __bakAgg = null; __noteMap = null; __noteFor = null; } catch (e8) {}
      try { root.dispatchEvent(new Event('hsbi-local-data')); root.dispatchEvent(new Event('hsbi-refresh')); } catch (e9) {}
      try { if (typeof rerenderCurrent === 'function') setTimeout(function () { try { rerenderCurrent(); } catch (e10) {} }, 80); } catch (e11) {}
      prog(1, 'خلص');
      /* v205: المالك بيرفع نسخة → رفع تلقائي للسحابة عشان الحسابات التانية تشوفها. */
      try { snapAutoPush('bak'); } catch (ePush) {}
      return { rows: ((nd.invoices || []).length), report: rep };
    }).catch(function (e) {
      var msg = arabicFileError(e);
      if (__kind === 'zip' || __kind === 'xls') msg = 'ده ملف إكسل — ارفعه في خانته الصح (مبيعات · مديونات · مخزون · دفعات) مش في خانة الباك';
      var er = new Error(msg);
      er.arabic = er.message;
      throw er;
    });
  }

  /* v258 calculation retained for the upload report, not used as a stock fallback. */
  function salesTotalsVerified() {
    try {
      var exL = exclLoad() || {};
      var xS = {};
      EXCL_SALES.forEach(function (k) { xS[String(k)] = 1; });
      (exL.sales || []).forEach(function (k) { xS[String(k)] = 1; });
      var seen = {}, gross = 0, ret = 0;
      invoices().forEach(function (v) {
        if (!v) return;
        var kind = String(v.kind || 'sale');
        if (kind !== 'sale' && kind !== 'saleback') return;
        var no = String(v.number == null ? '' : v.number).trim();
        var stmt = String(v.statement || '').trim();
        if (kind === 'sale') {
          if (!no || no === 'سداد نقدي' || no === 'رصيد سابق' || stmt === 'سداد نقدي' || stmt === 'رصيد سابق' || v.is_opening_row) return;
          if (xS[no] || seen[no]) return;
          seen[no] = 1;
          gross += (num(v.total) || 0) - (num(v.discount) || 0);
        } else {
          if (xS[no]) return;
          ret += (num(v.total) || 0) - (num(v.discount) || 0);
        }
      });
      return { gross: Math.round(gross * 100) / 100, returns: Math.round(ret * 100) / 100, net: Math.round((gross - ret) * 100) / 100 };
    } catch (e) { hsxLogErr('salesTotalsVerified', e); return null; }
  }

  function snapUploadCard() {
    var m = __snapMeta;
    var line = m
      ? ('آخر حزمة على السحابة: نسخة ' + esc(m.day || '—') + ' · ' + esc(new Date(Number(m.at) || 0).toISOString().slice(0, 16).replace('T', ' ')) + ' · ' + (m.invoices || 0) + ' فاتورة · ' + ((m.bytes || 0) / 1048576).toFixed(1) + ' ميجا في ' + (m.chunks || 0) + ' جزء')
      : 'لسه مفيش حزمة مرفوعة على السحابة.';
    /* v205: حالة آخر محاولة رفع — عشان المالك يعرف إن الرفع نجح أو فشل. */
    var pushLine = '';
    if (__lastPush.at) {
      var when = new Date(__lastPush.at).toISOString().slice(0, 16).replace('T', ' ');
      pushLine = __lastPush.ok === true
        ? ('<div class="note" style="margin-top:6px;white-space:normal">✅ آخر رفع للسحابة نجح · ' + when + ' · ' + __lastPush.chunks + ' جزء · ' + (__lastPush.bytes / 1048576).toFixed(1) + ' ميجا</div>')
        : (__lastPush.ok === false
          ? ('<div class="note note-warn" style="margin-top:6px;white-space:normal">❌ آخر رفع فشل · ' + when + ' — ' + esc(__lastPush.err) + '</div>')
          : ('<div class="note" style="margin-top:6px;white-space:normal">⏳ بيرفع للسحابة دلوقتي…</div>'));
    }
    /* v207: لو مسار أي مستند غلط، السطر ده بيقول المسار بالاسم قبل أي محاولة رفع. */
    var auditLine = '';
    try {
      var bad = snapPathAudit();
      if (bad.length) auditLine = '<div class="note note-warn" style="margin-top:6px;white-space:normal">⚠ مسار مستند غلط: ' + esc(bad.join(' · ')) + '</div>';
    } catch (eA) { }
    return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>مشاركة البيانات مع باقي الحسابات</h2></div>' +
      '<div class="hint" style="white-space:normal;margin-bottom:8px">المالك يرفع الملفات مرة واحدة → بتتجهّز حزمة مضغوطة وتترفع على Firestore، وكل حساب معتمد بيشوف نفس الأرقام من غير ما يرفع حاجة. القواعد ما بتتغيّرش.</div>' +
      '<div class="item-sub" id="hsxSnapLine" style="white-space:normal">' + line + '</div>' + pushLine + auditLine +
      '<button type="button" class="chip" id="hsxSnapUp" style="margin-top:8px;font-weight:800">ارفع البيانات للسحابة</button>' +
      '<button type="button" class="chip" id="hsxSnapDown" style="margin-top:8px">نزّل بيانات المنصة</button>' +
      '<div class="hint" id="hsxSnapMsg" style="margin-top:6px"></div></div>' + savedCopyCardHtml();
  }
  function wireSnapCard(v) {
    var dn = v.querySelector('#hsxSnapDown');
    if (dn) dn.onclick = function () {
      var msg2 = v.querySelector('#hsxSnapMsg');
      dn.disabled = true; var lbl = dn.textContent; dn.textContent = 'بينزّل…';
      snapDownload({ force: true }).then(function (m) {
        if (msg2) msg2.textContent = '✅ نزلت بيانات المنصة (' + ((m && m.invoices) || 0) + ' فاتورة · نسخة ' + ((m && m.day) || '—') + ')';
        dn.disabled = false; dn.textContent = lbl;
        try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (e) {}
        try { if (typeof rerenderCurrent === 'function') rerenderCurrent(); } catch (e) {}
      }).catch(function (e) {
        var code = String(e && (e.code || ''));
        if (msg2) msg2.textContent = code === 'permission-denied'
          ? '❌ مش قادر أنزّل بيانات المنصة — القواعد رافضة القراءة من company/snapshot'
          : ('❌ ' + String(e && (e.message || e.code) || e));
        dn.disabled = false; dn.textContent = lbl;
      });
    };
    var savedStatus = v.querySelector('#hsxSavedCopyStatus');
    if (savedStatus) refreshSavedCopyStatus();
    var savedSave = v.querySelector('#hsxSavedCopySave');
    if (savedSave) savedSave.onclick = function () {
      savedSave.disabled = true;
      savedCopySave().then(function () { savedSave.disabled = false; }).catch(function () { savedSave.disabled = false; });
    };
    var savedDelete = v.querySelector('#hsxSavedCopyDelete');
    if (savedDelete) savedDelete.onclick = function () {
      savedDelete.disabled = true;
      savedCopyDelete().then(function () { savedDelete.disabled = false; }).catch(function () { savedDelete.disabled = false; });
    };
    var b = v.querySelector('#hsxSnapUp');
    if (!b) return;
    b.onclick = function () {
      var msg = v.querySelector('#hsxSnapMsg');
      b.disabled = true;
      var say = function (t) { if (msg) msg.textContent = t; };
      snapUpload(say).then(function (m) {
        say('✅ اترفعت: ' + (m.invoices || 0) + ' فاتورة · ' + (m.chunks || 0) + ' جزء · ' + ((m.bytes || 0) / 1048576).toFixed(1) + ' ميجا');
        renderSnapBarQuiet();
        b.disabled = false;
      }).catch(function (e) {
        var code = String(e && (e.code || ''));
        say(code === 'permission-denied'
          ? '❌ مش قادر أرفع البيانات للمندوبين — قواعد Firestore رافضة الكتابة على company/snapshot. المشروع ما اتغيّرش؛ لازم المالك يسمح بالمسار ده في القواعد.'
          : ('❌ ' + String(e && (e.message || e.code) || e)));
        b.disabled = false;
      });
    };
  }
  /* v209: مفيش شريط «تحديث البيانات» ثابت على الشاشة — الحالة بتظهر في شاشة الرفع بس. */
  function renderSnapBarQuiet() { return; }

  /* v203: لو المستخدم رفع zip جواه الباك — بنفكّه في المتصفح وبناخد ملف .bak اللي جواه. */
  function bakFromZip(file, onProg) {
    return loadJs(vendorBase() + 'fflate.min.js').then(function (ok) {
      if (!ok || !root.fflate) throw new Error('مش قادر أفك الضغط — ارفع ملف الباك الأصلي (.bak)');
      try { onProg && onProg(0, 'بيفك الضغط'); } catch (e) {}
      return file.arrayBuffer().then(function (buf) {
        var un = root.fflate.unzipSync(new Uint8Array(buf));
        var names = Object.keys(un || {});
        if (!names.length) return null;
        var pick = null, best = -1;
        names.forEach(function (n) {
          var sz = (un[n] && un[n].length) || 0;
          var isBak = /\.bak$/i.test(n) || /(^|\/)bak$/i.test(n);
          if (isBak && sz > best) { best = sz; pick = n; }
        });
        if (!pick) {
          /* مفيش .bak بالاسم — ناخد أكبر ملف جوه الـzip لو مش إكسل */
          names.forEach(function (n) { var sz = (un[n] && un[n].length) || 0; if (sz > best) { best = sz; pick = n; } });
          if (!pick || /\.(xlsx|xls|csv|png|jpg|jpeg|pdf)$/i.test(pick)) return null;
        }
        var bytes = un[pick];
        try { onProg && onProg(0, 'فك الضغط — ' + Math.round(bytes.length / 1048576) + ' ميجا'); } catch (e2) {}
        return new File([bytes], String(pick).split('/').pop() || 'backup.bak', { type: 'application/octet-stream' });
      });
    });
  }
  function wireSrcUploadPanel(v) {
    Array.prototype.forEach.call(v.querySelectorAll('.hsx-upbtn[data-src]'), function (btn) {
      btn.onclick = function () {
        var id = btn.dataset.src;
        var inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = id === 'bak' ? '.bak,.json,.xlsx,.xls,.csv' : '.xlsx,.xls,.csv';
        /* v177: لازم يكون في الصفحة، وإلا بعض المتصفحات (والاختبار الآلي) مش بتبعت change. */
        inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
        document.body.appendChild(inp);
        inp.onchange = function () {
          var f = inp.files && inp.files[0];
          if (!f) { try { inp.remove(); } catch (e) {} return; }
          /* v236: خانة الباك بتقبل .bak. ملف JSON بيتحوّل لخانة «ملف النسخة (.bak أو JSON)» والملف معاه. */
          var __lbl0 = btn.textContent;
          if (/\.json$/i.test(f.name || '')) {
            try { inp.remove(); } catch (e0) { }
            btn.disabled = false; btn.textContent = __lbl0;
            try { root.__hsxPendingCopyFile = f; } catch (e1) { }
            try { showUpload(); } catch (e2) { }
            return;
          }
          btn.disabled = true;
          var label = btn.textContent;
          btn.textContent = 'بيتحمّل…';
          upProg(id, { phase: 'read', loaded: 0, total: f.size || 0 });
          var t0 = Date.now();
          var done = function (o) {
            upProg(id, o);
            btn.disabled = false;
            btn.textContent = label;
            if (o.phase === 'done') {
              try { __sqlDb = null; __sqlFor = null; __sqlP = null; } catch (e) {}
              if (id === 'bak' && root.HSX && root.HSX._reload) { try { root.HSX._reload(); } catch (e) {} }
              setTimeout(function () { try { renderUpload(); } catch (e) {} }, 1200);
            }
          };
          /* v203: خانة الباك بتمشي على مسار الباك الصح — مش قارئ الإكسل. */
          var __isBak = (id === 'bak') || /\.bak$/i.test(f.name || '');
          var ingest = __isBak
            ? bakIngestAndApply(f, function (p) { upProg(id, p); })
            : srcIngestProg(id, f, function (p) { upProg(id, p); }).then(function (r) { return r; });
          ingest.then(function (r) {
            done({ phase: 'done', loaded: f.size || 0, total: f.size || 0, rows: r.rows, lines: r.lines });
          }).catch(function (e) {
            done({ phase: 'error', loaded: 0, total: f.size || 0, error: arabicFileError(e).slice(0, 200) });
            try {
              var statEl = document.querySelector('[data-sstat="' + id + '"]');
              if (statEl) {
                var __ls2 = null; try { __ls2 = (readState().lastLoad || {}); } catch (e3) { }
                var __line = document.createElement('div');
                __line.className = 'hint';
                __line.style.cssText = 'white-space:normal;margin-top:6px';
                __line.textContent = 'النسخة القديمة لسه شغالة زي ما هي، مفيش أي رقم اتغير.' +
                  ((__ls2 && __ls2.file) ? (' النسخة المعروضة دلوقتي: ' + __ls2.file + (__ls2.day ? (' · ' + __ls2.day) : '') + '.') : '');
                statEl.appendChild(__line);
                var __rb2 = document.createElement('button');
                __rb2.type = 'button'; __rb2.className = 'chip'; __rb2.textContent = 'إعادة المحاولة';
                __rb2.style.marginTop = '6px';
                __rb2.onclick = function () { btn.disabled = false; btn.textContent = label; btn.click(); };
                statEl.appendChild(document.createElement('br'));
                statEl.appendChild(__rb2);
              }
            } catch (e4) { }
          });
        };
        inp.click();
      };
    });
  }

  function srcIngest(id, file) {
    return parseRowsFromFile(file).then(function (rows) { return srcApplyRows(id, file, rows); });
  }
  /* v173: نفس الحفظ، بس الصفوف بتيجي جاهزة من القارئ اللي بيعرض التقدّم. */
  /* ---------- v266: سجل فروق داخلي بعد أي رفع ----------
     بيسجّل العدد والمبلغ والسبب في سجل التشخيص الداخلي بس — مفيش شاشة جديدة
     ومفيش أي منع للنشر (قرار المالك). */
  var __srcDiffLog = [];
  function srcDiffLog() { return __srcDiffLog.slice(); }
  function logSourceDiff(id, file) {
    try {
      var entry = { id: String(id || ''), file: String((file && file.name) || ''), at: new Date().toISOString() };
      var rows = srcFileRows(id) || [];
      var amount = 0, n = 0;
      rows.forEach(function (r) {
        if (!r) return;
        var v = (r.total != null ? Number(r.total) : (r.amount != null ? Number(r.amount) : (r.value != null ? Number(r.value) : (r.balance != null ? Number(r.balance) : null))));
        if (v != null && isFinite(v)) { amount += v; n++; }
      });
      entry.fileRows = rows.length; entry.fileAmount = Math.round(amount * 100) / 100; entry.fileValued = n;
      var bakN = 0, bakAmount = 0, reason = '';
      if (id === 'sales') {
        invoices().forEach(function (v) { if (v && v.kind === 'sale' && !v.is_opening_row && String(v.statement || '').trim() !== 'سداد نقدي') { bakN++; bakAmount += (Number(v.total) || 0) - (Number(v.discount) || 0); } });
        reason = 'ملف المبيعات هو المرجع للفواتير؛ الفرق = فواتير في الباك مش في الملف أو العكس.';
      } else if (id === 'pay') {
        invoices().forEach(function (v) { if (v && (v.kind === 'payment' || String(v.statement || '').trim() === 'سداد نقدي')) { bakN++; bakAmount += (Number(v.creditor) || Number(v.debtor) || Number(v.total) || 0); } });
        reason = 'ملف الدفعات هو المرجع لسطور السداد؛ الفرق = سداد في الباك مش في الملف أو العكس.';
      } else if (id === 'debts') {
        ((D() || {}).customers || []).forEach(function (c) { if (c && c.balance != null && isFinite(Number(c.balance))) { bakN++; bakAmount += Number(c.balance); } });
        reason = 'ملف المديونات هو المرجع لأرصدة العملاء؛ الفرق = عملاء في الباك مش في الملف أو صفوف غير منسوبة.';
      } else if (id === 'stock') {
        var st = null; try { st = bakStockTotal(); } catch (e) { st = null; }
        bakN = (st && st.items) || 0; bakAmount = (st && st.value) || 0;
        reason = 'ملف الجرد هو المرجع لقيمة المخزون؛ الفرق = أصناف في الباك مش في الجرد أو رصيد سالب.';
      }
      entry.bakRows = bakN; entry.bakAmount = Math.round(bakAmount * 100) / 100;
      /* v266: حقول الفروق المطلوبة — عدد ومبلغ اللي في الباك ومش في الملف،
         وأرقام مكررة/لأكتر من عميل، وأصناف الباك اللي مش في الجرد، وأثر الاستبعادات. */
      try {
        if (id === 'sales') {
          var __sfm = salesFileMap();
          var __bakOnlyN = 0, __bakOnlyV = 0;
          invoices().forEach(function (v) {
            if (!v || v.kind !== 'sale' || v.is_opening_row || String(v.statement || '').trim() === 'سداد نقدي') return;
            var kk = docNoKey(v.number);
            if (!kk || __sfm[kk]) return;
            __bakOnlyN++; __bakOnlyV += (Number(v.total) || 0) - (Number(v.discount) || 0);
          });
          entry.bakOnlySalesN = __bakOnlyN;
          entry.bakOnlySalesValue = Math.round(__bakOnlyV * 100) / 100;
          entry.dupSalesNumbers = (__sfmStats.dupSalesNumbers || []).length;
          entry.multiCustomerInvoices = (__sfmStats.multiCustomerInvoices || []).length;
        } else if (id === 'debts') {
          var __ct = null; try { __ct = root.HSX && root.HSX._custTotals ? root.HSX._custTotals() : null; } catch (eC) { __ct = null; }
          entry.debtsBakOnlyN = (__ct && __ct.bakOnlyCount) || 0;
          entry.debtsBakOnlyValue = (__ct && __ct.bakOnlySum) || 0;
        } else if (id === 'stock') {
          var __ni = 0; try { __ni = Number(((D() || {}).meta || {}).stock_not_in_file) || 0; } catch (eN) { __ni = 0; }
          entry.stockNotInFileN = __ni;
        }
        var __pe = null; try { __pe = (root.HSX_PURCH_EXCL && root.HSX_PURCH_EXCL.stats) ? root.HSX_PURCH_EXCL.stats() : null; } catch (eP) { __pe = null; }
        if (__pe) { entry.purchExclCount = __pe.count; entry.purchExclHits = __pe.hits; entry.purchExclValue = __pe.hitValue; }
      } catch (eX) {}
      entry.diffRows = entry.fileRows - bakN;
      entry.diffAmount = Math.round((entry.fileAmount - entry.bakAmount) * 100) / 100;
      entry.reason = reason;
      __srcDiffLog.push(entry);
      if (__srcDiffLog.length > 50) __srcDiffLog.shift();
      try { root.__HSX_LAST_DIFF = entry; } catch (e0) {}
      try { if (root.console && root.console.info) root.console.info('[HSX] فرق المصدر', entry); } catch (e1) {}
      return entry;
    } catch (e) { try { hsxLogErr('logSourceDiff', e); } catch (e2) { } return null; }
  }
  function srcApplyRows(id, file, rows) {
    return Promise.resolve().then(function () {
      if (!rows || rows.length < 2) throw new Error('الملف فاضي أو مفيهوش صفوف');
      /* v265: حارس الاستيراد — ملف ناقص عمود أساسي يترفض قبل أي كتابة،
         فالنسخة السابقة تفضل زي ما هي والأرقام ما تتصفّرش بصمت. */
      var __block = srcBlockingMissingCols(id, rows);
      if (__block.length) {
        throw new Error('ناقص أعمدة أساسية: ' + __block.join(' · ') + ' — الملف مش مقبول والنسخة السابقة لم تتغير');
      }
      var norm = (id === 'stock') ? stockNormalize(rows) : srcNormalize(id, rows);
      __srcRows[id] = norm;
      /* ملف المبيعات ممكن يبقى فيه سطور أصناف (صنف · كمية · سعر) — دي اللي بتغذي أسعار البيع. */
      var lines = [];
      if (id === 'sales') {
        lines = salesItemLines(rows);
        __srcLines[id] = lines;
      }
      /* v265: ملف بيتقرا وبيطلع صفر صفوف مفيد = مرفوض. قبل كده كان بيتحفظ
         صفر صفوف ويستبدل بيانات شغالة بتحذير بس. */
      if (!norm.length) {
        throw new Error('الملف مقروء لكن مفيش صف صالح فيه (صفر صفوف) — النسخة السابقة لم تتغير');
      }
      var st = srcState();
      var warn = false;
      st[id] = { file: file.name, at: new Date().toISOString(), rows: norm.length, warn: warn };
      st[id].missing = srcMissingCols(id, rows);
      /* v192: إجمالي ملف المشتريات يتخزن مع حالة المصادر — المحرك يقراه فورًا
         حتى قبل ما صفوف الملف ترجع من التخزين، فمفيش سقوط لرقم الباك. */
      try {
        if (id === 'purch') {
          var __pt = 0; norm.forEach(function (r0) { var v0 = Number(r0 && r0.total); if (isFinite(v0)) __pt += v0; });
          st[id].total = Math.round(__pt * 100) / 100;
        }
      } catch (ePT) {}
      if (id === 'sales') st[id].itemLines = lines.length;
      srcSave(st);
      srcDbPut(id, { rows: norm, lines: lines, at: st[id].at, file: file.name });
      /* v179: أي ملف يترفع لازم يبان أثره فورًا: نصّفر الكاش ونعيد الحساب،
         وملف المديونات بيطبّق أرصدته على بطاقات العملاء في نفس اللحظة. */
      try { root.__HSX_CACHE = null; } catch (e) { }
      try { if (typeof computeOnce === 'function') computeOnce(true); } catch (e) { }
      /* v212: كان `id` غير معرّف هنا → ReferenceError بيتاكل في try/catch،
         فأرصدة المديونيات ماكانتش بتتعاد حسابها بعد أي رفع/تنزيل.
         الصح: بعد ما البيانات المحلية اتغيّرت، أعِد حساب الأرصدة دايماً.
         v265: والخطأ لو حصل بيتسجل في سجل التشخيص بدل ما يتاكل بصمت. */
      try { if (typeof applyDebtsBalances === 'function') applyDebtsBalances(); } catch (eD) { try { hsxLogErr('applyDebtsBalances:upload', eD); } catch (e2) { } }
      /* أي رفع يحدّث كل الشاشات فورًا: بنصفّر الكاشات اللي بتتحسب من الملفات
         وب نبعت الحدثين اللي كل الشاشات بتسمعهم. */
      try { __noteMap = null; __noteFor = null; __bakAgg = null; } catch (e) { }
      try { root.__hsDashDone = false; root.__hsDashHtml = null; root.__hsDashData = null; } catch (e) { }
      try { root.dispatchEvent(new Event('hsbi-local-data')); } catch (e) { }
      try { root.dispatchEvent(new Event('hsbi-refresh')); } catch (e) { }
      try { if (typeof rerenderCurrent === 'function') setTimeout(function () { try { rerenderCurrent(); } catch (e) { } }, 60); } catch (e) { }
      try { warmIndexIdle(400); } catch (eW2) {}
      /* v266: سجل الفرق الداخلي قبل أي حاجة تانية. */
      try { logSourceDiff(id, file); } catch (eDiff) {}
      /* v205: أي ملف بيرفعه المالك بيطلق رفع تلقائي للحزمة للسحابة. */
      try { snapAutoPush('src:' + id); } catch (ePush2) {}
      return { rows: norm.length, lines: lines.length, warn: warn };
    });
  }
  /* v265: صافي المبيعات المتحقق — مرجع واحد، نفس دالة شاشة الرفع بالحرف
     (رؤوس البيع − مرتجعات البيع، بعد استبعاد «سداد نقدي» و«رصيد سابق» والمستبعدين). */
  function salesNetVerified() {
    /* نفس قاعدة الاستبعاد بتاعة شاشة المبيعات (excludedSale) بالحرف — سداد نقدي ·
       رصيد سابق · قائمة المستبعدين · وقاعدة v174 إن فاتورة بعد يوم النسخة بتتحسب.
       قبل كده كان ممكن رقم «صافي المبيعات» يختلف بين الشاشة وتقرير الرفع. */
    try {
      var gross = 0, ret = 0, seen = {};
      invoices().forEach(function (v) {
        if (!v) return;
        var kind = String(v.kind || 'sale');
        if (kind !== 'sale' && kind !== 'saleback') return;
        if (excludedSale(v)) return;
        if (kind === 'sale') {
          var no = String(v.number == null ? '' : v.number).trim();
          if (!no || seen[no]) return;
          seen[no] = 1;
          gross += (num(v.total) || 0) - (num(v.discount) || 0);
        } else {
          ret += (num(v.total) || 0) - (num(v.discount) || 0);
        }
      });
      return r2(gross - ret);
    } catch (e) { try { hsxLogErr('salesNetVerified', e); } catch (e2) { } return null; }
  }
  /* v265: قيمة المخزون من محرك الحركة — الأصناف الموجبة بس داخل القيمة،
     والسالب واللي بلا سعر بيتعرضوا منفصلين (نفس قرار المالك). */
  /* v266: قيمة المخزون من ملف الجرد (قرار المالك: الملف هو المرجع) —
     الموجب بس داخل القيمة، والسالب بيتعرض لوحده بره القيمة. */
  var __stkFileCache = null;
  function stockFileTotals() {
    var rows = [];
    try { rows = srcFileRows('stock') || []; } catch (e) { rows = []; }
    if (!rows.length) return { ok: false, reason: 'no-file' };
    /* الصفوف المدمجة (نفس الكود في أكتر من مخزن) من غير صفوف الباك اللي مش في الجرد. */
    try {
      var __all = stockRowsAllRaw();
      if (__all && __all.length) rows = __all.filter(function (r) { return r && !r.notInFile; });
    } catch (eAll) {}
    if (__stkFileCache && __stkFileCache.rows === rows) return __stkFileCache.val;
    var pos = 0, posN = 0, neg = 0, negN = 0, negQty = 0, zeroN = 0, noVal = 0, known = true;
    var codes = Object.create(null);
    rows.forEach(function (r) {
      if (!r) return;
      var c = normCode(r.code);
      if (c) codes[c] = 1;
      var v = r.value;
      if (v == null || !isFinite(Number(v))) { known = false; noVal++; return; }
      var q = (r.bal == null || !isFinite(Number(r.bal))) ? null : Number(r.bal);
      if (q != null && q < -0.0001) { neg += Number(v); negN++; negQty += q; }
      else if (q != null && q === 0) { zeroN++; }
      else { pos += Number(v); posN++; }
    });
    var r2f = function (x) { return Math.round(x * 100) / 100; };
    var __out = {
      ok: true, count: rows.length, codes: codes,
      positiveValue: r2f(pos), valuedItems: posN,
      negativeValue: r2f(neg), negativeItems: negN, negativeQty: Math.round(negQty * 1000) / 1000,
      zeroItems: zeroN, noValueItems: noVal, valueKnown: known
    };
    __stkFileCache = { rows: rows, val: __out };
    return __out;
  }
  function bakStockTotal() {
    try {
      if (root.HSBI_STOCK && root.HSBI_STOCK.totals) {
        var t = root.HSBI_STOCK.totals() || {};
        return { value: t.positiveValue, items: t.valuedItems, qty: null, negativeValue: t.negativeValue, negativeItems: t.negativeItems, noPriceItems: t.noPriceItems, total: t.value, source: 'movement+item_card' };
      }
    } catch (e) { try { hsxLogErr('bakStockTotal', e); } catch (e2) { } }
    return { value: null, items: 0, qty: null, source: 'unavailable' };
  }
  /* ---------- المطابقة ---------- */
  function bakCustomerIndex() {
    var idx = {};
    ((D() || {}).customers || []).forEach(function (c) {
      var k = matchKey(c.name);
      if (!k) return;
      if (!idx[k]) idx[k] = { code: String(c.code == null ? '' : c.code), name: String(c.name || ''), card: c };
    });
    return idx;
  }
  /* فهرس مطابقة ثلاثي: كود · موبايل · اسم — والاسم المتكرر على أكواد كتير
     ميتطابقش تلقائيًا (كان بيدمج أكواد مختلفة لنفس الاسم في عميل وهمي). */
  function bakIndex3() {
    var byCode = {}, byMobile = {}, byName = {};
    var list = ((D() || {}).customers || []);
    list.forEach(function (c) {
      var e = { code: String(c.code == null ? '' : c.code), name: String(c.name || ''), card: c };
      if (e.code) byCode[e.code] = e;
      var mob = String(c.mobile || c.phone || '').replace(/[^0-9]/g, '');
      if (mob.length >= 7) byMobile[mob] = e;
      var k = matchKey(c.name);
      if (!k) return;
      (byName[k] = byName[k] || []).push(e);
    });
    return { byCode: byCode, byMobile: byMobile, byName: byName, count: list.length };
  }
  function bakResolve(row, idx3) {
    /* v265: الموبايل الأول، وبعده الهاتف الأرضي — الرقم بيحسم الاسم المتكرر قبل الاسم. */
    var mob = String((row && row.mobile) || '').replace(/[^0-9]/g, '');
    if (mob && idx3.byMobile[mob]) return { hit: idx3.byMobile[mob], how: 'موبايل' };
    var ph = String((row && row.phone) || '').replace(/[^0-9]/g, '');
    if (ph && idx3.byMobile[ph]) return { hit: idx3.byMobile[ph], how: 'موبايل' };
    var k = matchKey(row && row.customer);
    if (!k) return { hit: null, how: 'بدون اسم' };
    var arr = idx3.byName[k] || [];
    if (arr.length === 1) return { hit: arr[0], how: 'اسم' };
    if (arr.length > 1) return { hit: null, how: 'اسم متكرر', codes: arr.map(function (e) { return e.code; }) };
    return { hit: null, how: 'مش موجود' };
  }
  var __bakAgg = null;
  function bakAggMap() {
    if (__bakAgg && __bakAgg.__for === D()) return __bakAgg;
    var map = Object.create(null);
    var __dOpen = D() || {};
    (__dOpen.openings || []).forEach(function (o) { if (!o || o.customer_code == null) return; var k = normCode(o.customer_code); map[k] = map[k] || { open: 0, sales: 0, pay: 0, invoices: 0 }; map[k].open += Number(o.amount) || 0; });
    /* صفوف «رصيد سابق» للتشخيص فقط؛ الافتتاحي الرسمي يأتي من جدول openings. */
    var __all = (__dOpen.invoices || []).concat(__dOpen.futureInvoices || []);
    (__all.length ? __all : invoices()).forEach(function (v) {
      if (!v) return;
      var k = normCode(v.customer_code);
      var a = map[k] || (map[k] = { open: 0, sales: 0, pay: 0, invoices: 0 });
      var st = String(v.statement || '').trim();
      if (v.is_opening_row || st === 'رصيد سابق') return;
      if (isReturnDoc(v)) { a.sales -= returnValue(v); return; }
      /* «سداد نقدي» دفعة مش فاتورة — لازم تتشال من المبيعات قبل أي حساب. */
      if (st === 'سداد نقدي') { a.pay += (num(v.creditor) || 0); return; }
      if (v.kind === 'sale') { a.sales += saleAmt(v); a.pay += (num(v.creditor) || 0); a.invoices++; return; }
    });
    Object.keys(map).forEach(function (k) {
      var a = map[k];
      a.open = Math.round(a.open * 100) / 100; a.sales = Math.round(a.sales * 100) / 100; a.pay = Math.round(a.pay * 100) / 100;
    });
    map.__for = D();
    __bakAgg = map;
    return map;
  }
  function bakAggFor(code) {
    var m = bakAggMap()[normCode(code)];
    return m || { open: 0, sales: 0, pay: 0, invoices: 0 };
  }
  function bakAggForOld(code) {
    var open = 0, sales = 0, pay = 0, invs = 0;
    var want = normCode(code);
    (D().openings || []).forEach(function (o) { if (o && normCode(o.customer_code) === want) open += Number(o.amount) || 0; });
    invoices().forEach(function (v) {
      if (!v || normCode(v.customer_code) !== want) return;
      var st = String(v.statement || '').trim();
      if (v.is_opening_row || st === 'رصيد سابق') return;
      if (isReturnDoc(v)) { sales -= returnValue(v); return; }
      if (v.kind === 'sale') { sales += saleAmt(v); pay += (num(v.creditor) || 0); invs++; return; }
      if (st === 'سداد نقدي') { pay += (num(v.creditor) || 0); return; }
    });
    return { open: Math.round(open * 100) / 100, sales: Math.round(sales * 100) / 100, pay: Math.round(pay * 100) / 100, invoices: invs };
  }
  function reconcileNow() {
    var st = srcState();
    var idx = bakCustomerIndex();
    var out = { files: st, matched: [], missing: [], noDebtsFile: !__srcRows.debts, totals: {} };
    var salesBy = {}, payBy = {}, missingSales = {};
    (__srcRows.sales || []).forEach(function (r) {
      var k = matchKey(r.customer);
      if (!k) { missingSales['(بدون اسم)'] = (missingSales['(بدون اسم)'] || 0) + 1; return; }
      if (!idx[k]) { missingSales[r.customer] = (missingSales[r.customer] || 0) + 1; return; }
      var a = salesBy[k] || (salesBy[k] = { total: 0, paid: 0, n: 0 });
      a.total += r.total; a.paid += r.paid; a.n++;
    });
    (__srcRows.pay || []).forEach(function (r) {
      var k = matchKey(r.customer);
      if (!k || !idx[k]) return;
      var a = payBy[k] || (payBy[k] = { amount: 0, n: 0 });
      a.amount += r.amount; a.n++;
    });
    var unmatchedNames = Object.keys(missingSales).map(function (n) { return { name: n, rows: missingSales[n] }; }).sort(function (a, b) { return b.rows - a.rows; });
    out.unmatchedSalesNames = unmatchedNames;
    var tSales = 0, tPay = 0, tDebt = 0, tDiff = 0;
    (__srcRows.sales || []).forEach(function (r) { tSales += r.total; });
    (__srcRows.pay || []).forEach(function (r) { tPay += r.amount; });
    if (__srcRows.debts) {
      var idx3 = bakIndex3();
      out.ambiguous = [];
      var byMobile = 0;
      (__srcRows.debts || []).forEach(function (r) {
        var k = matchKey(r.customer);
        var res = bakResolve(r, idx3);
        var hit = res.hit;
        tDebt += r.balance;
        if (!hit && res.how === 'اسم متكرر') {
          out.ambiguous.push({ name: r.customer, balance: Math.round(r.balance * 100) / 100, mobile: r.mobile, codes: res.codes });
          return;
        }
        if (!hit) { out.missing.push({ name: r.customer, balance: Math.round(r.balance * 100) / 100, mobile: r.mobile }); return; }
        if (res.how === 'موبايل') byMobile++;
        var bak = bakAggFor(hit.code);
        /* الملف لو اترفع يبقى هو مصدر الحقيقة (غياب العميل فيه = صفر)،
           ولو الملف مش مرفوع نرجع لحركة الباك. */
        var hasS = !!__srcRows.sales, hasP = !!__srcRows.pay;
        var s = salesBy[k] || null, p = payBy[k] || null;
        var salesV = hasS ? (s ? s.total : 0) : bak.sales;
        var payV = hasP ? (p ? p.amount : 0) : bak.pay;
        /* الرصيد المرجعي من دالة المنصة نفسها (نفس رقم شاشة العملاء)، وبعدين بنعدّله
           بفرق حركة الملفات عن حركة الباك — عشان مايبقاش فيه تعريفين لرقم واحد. */
        /* مرجع الباك = الافتتاحي (من محرك الحسابات أو صفوف الافتتاحي) + المبيعات − الدفعات. */
        var opn = bak.open || 0;
        if (!opn) {
          try {
            if (root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.openingOf === 'function' && D()) {
              var oo = root.HSBI_ACCOUNTS.openingOf(D(), normCode(hit.code));
              if (oo && oo.available) opn = num(oo.amount) || 0;
            }
          } catch (e) { }
        }
        var bakBal = r2(opn + (bak.sales || 0) - (bak.pay || 0));
        var computed = Math.round((bakBal + (salesV - bak.sales) - (payV - bak.pay)) * 100) / 100;
        var diff = Math.round((r.balance - computed) * 100) / 100;
        tDiff += Math.abs(diff);
        /* لو الفرق كله جاي من مستندات بعد آخر يوم في الباك (فاتورة/دفعة 27/12
           مقابل نسخة آخرها 21/12) — بنسميه «فرق بسبب تاريخ» بدل ما يتحسب عيب حساب. */
        var dateOnly = 0;
        try {
          var refDayV = refDay();
          if (refDayV && Math.abs(diff) > 0.009) {
            var mv = partyMoves('customer', hit.code);
            (mv.rows || []).forEach(function (m) {
              var md = String(m.date || '');
              if (md && md > refDayV) dateOnly += (num(m.debit) || 0) - (num(m.credit) || 0);
            });
            dateOnly = Math.round(dateOnly * 100) / 100;
          }
        } catch (e) { dateOnly = 0; }
        var byDate = Math.abs(diff) > 0.009 && Math.abs(Math.abs(dateOnly) - Math.abs(diff)) < 0.02;
        out.matched.push({ code: hit.code, name: hit.name, how: res.how, fileBalance: Math.round(r.balance * 100) / 100, open: bak.open, sales: Math.round(salesV * 100) / 100, pay: Math.round(payV * 100) / 100, computed: computed, diff: diff, src: s ? 'ملف المبيعات' : 'الباك', dateDiff: byDate, afterRef: dateOnly, refDay: refDay() });
      });
    }
    out.byMobile = byMobile || 0;
    out.totals = { sales: Math.round(tSales * 100) / 100, pay: Math.round(tPay * 100) / 100, debts: Math.round(tDebt * 100) / 100, absDiff: Math.round(tDiff * 100) / 100 };
    out.top = out.matched.slice().sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); }).slice(0, 10);
    return out;
  }
  /* Fuse.js (Apache-2.0): اقتراح أقرب اسم موجود في الباك للاسم اللي مش متطابق.
     اقتراح بس — مفيش دمج تلقائي ولا تعديل على أي رقم. */
  function fuseSuggest(name, idx) {
    try {
      if (!root.Fuse) return null;
      var keys = Object.keys(idx);
      if (!keys.length) return null;
      var list = keys.map(function (k) { return { k: k, name: idx[k].name, code: idx[k].code }; });
      var f = new root.Fuse(list, { keys: ['name'], threshold: 0.42, ignoreLocation: true, minMatchCharLength: 3 });
      var r = f.search(String(name || ''));
      return r.length ? { name: r[0].item.name, code: r[0].item.code, score: Math.round((1 - r[0].score) * 100) / 100 } : null;
    } catch (e) { return null; }
  }
  /* PDF حقيقي: نصور المستند (html2canvas) وبعدين نحطه في PDF بـ pdf-lib (MIT).
     الطريقة دي بتحافظ على تشكيل الحروف العربية 100% — pdf-lib لوحده بيرسم
     الحروف منفصلة لأن مفيش فيه محرك تشكيل عربي. */
  function pdfFromNode(node, filename) {
    if (!node) return Promise.reject(new Error('مفيش مستند'));
    return loadJs(vendorBase() + 'html2canvas.min.js').then(function () {
      return loadJs(vendorBase() + 'jspdf.umd.min.js').catch(function () { return false; });
    }).then(function () {
      if (!root.html2canvas) throw new Error('مكتبة PDF ماتحمّلتش');
      return root.html2canvas(node, { scale: 2, backgroundColor: '#ffffff', useCORS: true }).then(function (canvas) {
        var J = (root.jspdf && (root.jspdf.jsPDF || root.jspdf)) || null;
        if (J) {
          var img = canvas.toDataURL('image/jpeg', 0.92);
          var pdf = new J({ orientation: 'p', unit: 'pt', format: 'a4' });
          var pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
          var margin = 20, w = pw - margin * 2, h = canvas.height * (w / canvas.width);
          var pageH = ph - margin * 2;
          var pages = Math.max(1, Math.ceil(h / pageH));
          for (var i = 0; i < pages; i++) {
            if (i > 0) pdf.addPage();
            pdf.addImage(img, 'JPEG', margin, margin - i * pageH, w, h);
          }
          pdf.save(filename || 'document.pdf');
          return true;
        }
        /* احتياطي: pdf-lib لو النسخة اللي في vendor فيها embedPng */
        return loadJs(vendorBase() + 'pdf-lib.min.js').then(function () {
          if (!root.PDFLib || !root.PDFLib.PDFDocument) throw new Error('مكتبة PDF ماتحمّلتش');
          var doc = root.PDFLib.PDFDocument.create();
          if (typeof doc.embedPng !== 'function') throw new Error('مكتبة PDF ناقصة');
          var png = canvas.toDataURL('image/png');
          return doc.embedPng(png).then(function (embedded) {
            var A4 = [595.28, 841.89];
            var sc = Math.min(A4[0] / embedded.width, A4[1] / embedded.height);
            var ww = embedded.width * sc, hh = embedded.height * sc;
            var pg = doc.addPage(A4);
            pg.drawImage(embedded, { x: (A4[0] - ww) / 2, y: A4[1] - hh, width: ww, height: hh });
            return doc.save();
          }).then(function (bytes) {
            var blob = new Blob([bytes], { type: 'application/pdf' });
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob); a.download = filename || 'document.pdf';
            document.body.appendChild(a); a.click();
            setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) { } }, 1500);
            return true;
          });
        });
      });
    });
  }


  /* ---------- نسخة محفوظة واحدة فيها الأربعة ملفات (fflate) ----------
     بتضغط الباك + المبيعات + المديونات + الجرد في ملف واحد، والاسترجاع بيرجّعهم كلهم. */
  /* v187: ملخص الباك اللي بيروح مع الحزمة — كل اللي الحساب التاني محتاجه عشان
     يشوف نفس الأرقام: المستندات (بيع/شراء/مرتجعات/سداد/أرصدة افتتاحية)، بطاقات العملاء،
     الأصناف، الموردين، وأسعار الأصناف. من غير الملف الخام نفسه. */
  function packBak() {
    var d = null;
    try { d = D(); } catch (e) { return null; }
    if (!d || !d.meta || d.meta.ok !== true) return null;
    var ex = d.ext || {};
    /* v214: مفيش قائمة بيضاء خالص — كل حقول الصف بتتنقل زي ما هي.
       القائمة البيضاء كانت بتسقط حقول بصمت: `notes` (الملاحظات) و`slots` (الأعمدة الخام
       اللي الملاحظات بتتشتق منها)، فالحساب التاني كان بيشوف صفر ملاحظات. */
    var full = function (o) { var r = {}; if (!o) return r; for (var k in o) { if (Object.prototype.hasOwnProperty.call(o, k)) r[k] = o[k]; } return r; };
    var packed = {
      v: 1,
      meta: Object.assign({}, d.meta, { shared: true }),
      ext: {
        sale_invoices: (ex.sale_invoices || []).map(function (s) { return Object.assign({}, s); }),
        buy_invoices: (ex.buy_invoices || []).map(function (b) { return Object.assign({}, b); }),
        invoice_lines: { buy: (((ex.invoice_lines || {}).buy) || []).map(function (l) { return full(l); }) },
        suppliers: (ex.suppliers || []).map(function (s) {
          return [s && s.code, s && s.name, s && s.balance, s && s.opening, s && s.purchases,
            s && s.paid, s && s.discount, s && s.rows, s && s.openingKnown, s && s.discountMissing, s && s.incomplete];
        }),
        employees: ex.employees || [],
        item_prices: ex.item_prices || [],
        item_packing: (ex.item_packing || []).map(function (p) {
          return [p && p.code, p && p.unit1, p && p.unit2, p && p.pack_factor];
        })
      },
      customers: (d.customers || []).map(function (c) { return full(c); }),
      items: (d.items || []).map(function (it) { return full(it); }),
      invoices: (d.invoices || []).map(function (v) {
        if (!v) return null;
        var o = full(v);
        o.lines = (v.lines || []).map(function (l) { return full(l); });
        return o;
      }).filter(function (x) { return !!x; })
    };
    /* The uploaded Excel rows are synced separately. Keep only non-derivable BAK fields
       here, and avoid serializing duplicate normalized invoice/payment arrays. */
    if (Array.isArray(d.openings)) packed.openings = d.openings.map(function (o) { return [o && o.customer_code, o && o.amount]; });
    if (Array.isArray(d.expenses) && d.expenses.length) packed.expenses = d.expenses.map(function (x) { return full(x); });
    if ((!packed.ext.employees || !packed.ext.employees.length) && Array.isArray(d.employees) && d.employees.length) {
      packed.employees = d.employees.map(function (x) { return full(x); });
    }
    var __hasPayExport = !!(__srcRows && Array.isArray(__srcRows.pay) && __srcRows.pay.length);
    if (!__hasPayExport) {
      var __bakPayments = (d.sourcePayments && d.sourcePayments.length) ? d.sourcePayments
        : ((d.allPayments && d.allPayments.length) ? d.allPayments : (d.payments || []));
      if (__bakPayments.length) packed.payments = __bakPayments.map(function (x) { return full(x); });
    }
    if (d.openingsAvailable != null) packed.openingsAvailable = d.openingsAvailable;
    return packed;
  }
  function hydratePackedBak(bak) {
    if (!bak || !bak.ext) return bak;
    if (Array.isArray(bak.openings)) {
      bak.openings = bak.openings.map(function (o) {
        if (!Array.isArray(o)) return o;
        return { customer_code: o[0], amount: o[1] };
      });
    }
    if (Array.isArray(bak.ext.item_packing)) {
      bak.ext.item_packing = bak.ext.item_packing.map(function (p) {
        if (!Array.isArray(p)) return p;
        return { code: p[0], unit1: p[1], unit2: p[2], pack_factor: p[3] };
      });
    }
    if (Array.isArray(bak.ext.suppliers)) {
      bak.ext.suppliers = bak.ext.suppliers.map(function (r) {
        if (!Array.isArray(r)) return r;
        return { code: r[0], name: r[1], balance: r[2], opening: r[3], purchases: r[4], paid: r[5], discount: r[6], rows: r[7], openingKnown: r[8], discountMissing: r[9], incomplete: r[10] };
      });
    }
    if ((!bak.suppliers || !bak.suppliers.length) && Array.isArray(bak.ext.suppliers)) bak.suppliers = bak.ext.suppliers;
    if ((!bak.employees || !bak.employees.length) && Array.isArray(bak.ext.employees)) bak.employees = bak.ext.employees;
    return bak;
  }
  function packSources() {
    var st = srcState();
    var payload = { v: 1, files: {}, rows: {}, lines: {}, bak: packBak(), cfg: null };
    SRC_SLOTS.forEach(function (sl) {
      if (st[sl.id]) payload.files[sl.id] = { shared: true };
      if (__srcRows[sl.id]) payload.rows[sl.id] = __srcRows[sl.id];
      if (__srcLines[sl.id]) payload.lines[sl.id] = __srcLines[sl.id];
    });
    return loadJs(vendorBase() + 'fflate.min.js').then(function (ok) {
      if (!ok || !root.fflate) throw new Error('fflate ماتحمّلتش');
      var json = JSON.stringify(payload);
      var zipped = root.fflate.zipSync({ 'sources.json': root.fflate.strToU8(json) }, { level: 9 });
      return new Blob([zipped], { type: 'application/zip' });
    });
  }
  function unpackSources(file) {
    return loadJs(vendorBase() + 'fflate.min.js').then(function (ok) {
      if (!ok || !root.fflate) throw new Error('fflate ماتحمّلتش');
      return file.arrayBuffer();
    }).then(function (buf) {
      var un = root.fflate.unzipSync(new Uint8Array(buf));
      var txt = root.fflate.strFromU8(un['sources.json']);
      var payload = JSON.parse(txt);
      var st = srcState();
      Object.keys(payload.files || {}).forEach(function (k) { st[k] = payload.files[k]; });
      srcSave(st);
      Object.keys(payload.rows || {}).forEach(function (k) { __srcRows[k] = payload.rows[k]; });
      Object.keys(payload.lines || {}).forEach(function (k) { __srcLines[k] = payload.lines[k]; });
      try { __sqlDb = null; __sqlFor = null; __sqlP = null; } catch (e) { }
      /* v176/178: كاش الحساب لازم يتصفّر **ويتعاد الحساب** بعد أي رفع،
         وإلا المديونات بتترفع والأرصدة ما بتتغيّرش. */
      try { root.__HSX_CACHE = null; root.__hsxMemo = {}; } catch (e) { }
      try { if (typeof computeOnce === 'function') computeOnce(true); } catch (e) { }
      /* v214: كان `if (id === 'debts')` و`id` غير معرّف جوه الدالة → استثناء مكتوم
         وapplyDebtsBalances() ماكانتش بتتنفّذ خالص بعد الاسترجاع. */
      try { if (typeof applyDebtsBalances === 'function') applyDebtsBalances(); } catch (e) { }
      return Object.keys(payload.files || {}).length;
    });
  }

  /* ===== مطابقة الملفات الخمسة مع الباك: نفس قواعد datacompy (مفتاح + tolerance) ===== */
  function fileMatchSummary() {
    var d = D() || {};
    var inv = (d.sourceInvoices && d.sourceInvoices.length) ? d.sourceInvoices : (d.invoices || []);
    function r2(x) { return Math.round(x * 100) / 100; }
    function n(x) { var v = Number(x); return isFinite(v) ? v : 0; }
    function cmpByKey(aMap, bMap, tol) {
      var aK = Object.keys(aMap), bK = Object.keys(bMap);
      var both = aK.filter(function (k) { return bMap[k] != null; });
      var onlyA = aK.filter(function (k) { return bMap[k] == null; });
      var onlyB = bK.filter(function (k) { return aMap[k] == null; });
      var vd = 0, net = 0, sumA = 0, sumB = 0;
      both.forEach(function (k) { var dv = aMap[k] - bMap[k]; sumA += aMap[k]; sumB += bMap[k]; if (Math.abs(dv) > tol) { vd++; net += dv; } });
      onlyA.forEach(function (k) { sumA += aMap[k]; });
      onlyB.forEach(function (k) { sumB += bMap[k]; });
      return { both: both.length, onlyA: onlyA.length, onlyB: onlyB.length, vd: vd, net: r2(net), sumA: r2(sumA), sumB: r2(sumB), diff: r2(sumA - sumB) };
    }
    var out = [];
    /* 1) مبيعات — المفتاح رقم الفاتورة */
    var sRows = srcFileRows('sales') || [];
    if (sRows.length) {
      var a1 = {}, b1 = {};
      inv.forEach(function (v) { if (String(v.kind) === 'sale' && v.number) a1[String(v.number).trim()] = (a1[String(v.number).trim()] || 0) + n(v.total); });
      sRows.forEach(function (r) { var k = String(r.number || '').trim(); if (k) b1[k] = (b1[k] || 0) + n(r.total); });
      var c1 = cmpByKey(a1, b1, 0.01);
      out.push({ name: 'المبيعات', ok: Math.abs(c1.diff) < 0.01 && c1.onlyA === 0 && c1.onlyB === 0, c: c1,
        why: 'الملف بيستبعد سطور «رصيد سابق» والمرتجعات والسداد النقدي', rows: sRows.length });
    } else out.push({ name: 'المبيعات', missing: true });
    /* 2) مشتريات — المفتاح رقم المستند */
    var pRows = srcFileRows('purch') || [];
    if (pRows.length) {
      var a2 = {}, b2 = {};
      inv.forEach(function (v) { if (String(v.kind) === 'purchase' && v.number) a2[String(v.number).trim()] = (a2[String(v.number).trim()] || 0) + n(v.total); });
      pRows.forEach(function (r) { var k = String(r.number || '').trim(); if (k) b2[k] = (b2[k] || 0) + n(r.total); });
      var c2 = cmpByKey(a2, b2, 0.01);
      out.push({ name: 'المشتريات', ok: Math.abs(c2.diff) < 0.01 && c2.onlyA === 0 && c2.onlyB === 0, c: c2,
        why: 'التقرير ممكن يكون بالأصناف مش بالفواتير، فالمفتاح مش واحد', rows: pRows.length });
    } else out.push({ name: 'المشتريات', missing: true });
    /* 3) مديونات — بالاسم (تقريب اسمي) */
    var dB = srcFileRows('debts') || [];
    if (dB.length) {
      var rec = null; try { rec = reconcileNow(); } catch (e) { rec = null; }
      var fTot = r2(dB.reduce(function (a, r) { return a + n(r.balance); }, 0));
      var bTot = r2((d.customers || []).reduce(function (a, c) { return a + n(c.balance); }, 0));
      out.push({ name: 'المديونات', ok: Math.abs(fTot - bTot) < 1, c: { sumA: bTot, sumB: fTot, diff: r2(bTot - fTot), both: (rec ? rec.matched.length : 0), onlyA: 0, onlyB: (rec ? rec.missing.length : 0), vd: (rec ? rec.matched.filter(function (x) { return Math.abs(x.diff) > 1; }).length : 0) },
        why: 'المطابقة بالاسم مع تقريب — مش بالكود', rows: dB.length });
    } else out.push({ name: 'المديونات', missing: true });
    /* 4) دفعات — مفتاح مركّب: التاريخ + المبلغ (السند نفسه) */
    var yRows = srcFileRows('pay') || [];
    if (yRows.length) {
      var a4 = {}, b4 = {};
      function pk(dt, amt) { var k = normDate(dt) + '|' + (Math.round(n(amt) * 100) / 100); return k; }
      (d.payments || []).forEach(function (p) { var k = pk(p.date, p.amount); a4[k] = (a4[k] || 0) + n(p.amount); });
      yRows.forEach(function (r) { var k = pk(r.date, r.amount); b4[k] = (b4[k] || 0) + n(r.amount); });
      var c4 = cmpByKey(a4, b4, 0.01);
      out.push({ name: 'الدفعات', ok: Math.abs(c4.diff) < 0.01 && c4.onlyA === 0 && c4.onlyB === 0, c: c4,
        why: 'سندات بعد تاريخ النسخة أو سندات مسجلة مرتين', rows: yRows.length });
    } else out.push({ name: 'الدفعات', missing: true });
    /* 5) مخزون — بالكود */
    var st = stockRowsAll() || [];
    if (st.length) {
      var a5 = {}, b5 = {};
      (d.items || []).forEach(function (it) { if (it.code != null) a5[String(it.code).trim()] = n(it.qty) * n(it.cost); });
      st.forEach(function (r) { if (r.code) b5[String(r.code).trim()] = n(r.value); });
      var c5 = cmpByKey(a5, b5, 0.01);
      out.push({ name: 'المخزون', ok: Math.abs(c5.diff) < 0.01 && c5.onlyA === 0 && c5.onlyB === 0, c: c5,
        why: 'أصناف جديدة في الملف أو فروق تكلفة', rows: st.length });
    } else out.push({ name: 'المخزون', missing: true });
    return out;
  }
  function fileMatchHtml() {
    var rows = fileMatchSummary();
    var html = rows.map(function (r) {
      if (r.missing) return '<div class="hsx-card" style="padding:10px;margin-bottom:8px"><b>' + esc(r.name) + '</b> <span class="tag tag-mute">محتاج ترفع الملف</span></div>';
      var c = r.c;
      var head = r.ok ? '<span style="color:#16a34a;font-weight:800">مطابق ✓</span>' : '<span style="color:#b45309;font-weight:800">فرق ' + money(Math.abs(c.diff)) + ' على ' + (c.onlyA + c.onlyB + c.vd) + ' صف</span>';
      return '<div class="hsx-card" style="padding:10px;margin-bottom:8px;border-inline-start:4px solid ' + (r.ok ? '#16a34a' : '#f59e0b') + '">' +
        '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>' + esc(r.name) + '</b>' + head + '</div>' +
        '<div class="item-sub" style="white-space:normal">الباك ' + money(c.sumA) + ' · الملف ' + money(c.sumB) + '</div>' +
        '<div class="item-sub" style="white-space:normal">في الباك بس: ' + c.onlyA + ' · في الملف بس: ' + c.onlyB + ' · قيمة مختلفة: ' + c.vd + ' · صافي الفرق ' + money(c.diff) + '</div>' +
        (r.ok ? '' : '<div class="item-sub" style="white-space:normal;color:#b45309">السبب: ' + esc(r.why) + '</div>') +
        '</div>';
    }).join('');
    return '<div class="sec-head"><h2>مطابقة الملفات مع الباك</h2></div>' + html;
  }
  function renderMatch() {
    var v = ensureView('view-match-x');
    var st = srcState();
    /* الباك مش بيتحمّل من خانته — بيتحمّل من «رفع نسخة»، فالخانة كانت بتقول «ناقص»
       والنسخة النشطة شغالة. بنعرض النسخة النشطة مكان «ناقص». */
    var dd0 = D() || {};
    var liveInv = (dd0.invoices || []).length;
    if (!(st.bak && st.bak.at) && liveInv) {
      st.bak = { file: (dd0.meta && (dd0.meta.source || dd0.meta.filename)) || 'النسخة النشطة', at: new Date().toISOString(), rows: liveInv, live: true };
    }
    var cards = SRC_SLOTS.map(function (sl) {
      var e = st[sl.id] || {};
      var s = srcStatus(st, sl.id);
      return '<div class="hsx-card" style="margin-bottom:8px"><div class="hsx-card-h"><span>' + esc(sl.name) + ' <span class="tag ' + s.cls + '">' + esc(s.txt) + '</span></span>' +
        '<label class="chip" style="cursor:pointer">ارفع<input type="file" data-src="' + sl.id + '" accept="' + (sl.id === 'bak' ? '.bak,.json,.xlsx,.xls,.csv' : '.xlsx,.xls,.csv') + '" style="display:none"></label></div>' +
        '<div class="item-sub" style="white-space:normal">' + esc(sl.hint) + '</div>' +
        '<div class="item-sub">' + (e.live ? ('✅ النسخة النشطة: «' + esc(e.file || '') + '» · ' + (function () { try { return docCounts().total.toLocaleString('en-US'); } catch (eC) { return (e.rows || 0); } })() + ' مستند · يوم البيانات ' + esc((D() && D().meta && D().meta.day) || '—'))
          : (e.at ? ('✅ مرفوع · ' + esc(String(e.at).slice(0, 16).replace('T', ' ')) + ' · ' + (e.rows || 0) + ' صف · ' + esc(e.file || '')) : '⬜ محتاج ترفعه')) + '</div>' +
        ((e.missing || []).length ? ('<div class="item-sub" style="white-space:normal;color:#b45309">⚠️ ناقصه: ' + esc((e.missing || []).join(' · ')) + '</div>') : '') +
        '</div>';
    }).join('');
    var missingFiles = SRC_SLOTS.filter(function (sl) { return !(st[sl.id] && st[sl.id].at); });
    var partialFiles = SRC_SLOTS.filter(function (sl) { return st[sl.id] && st[sl.id].at && (st[sl.id].missing || []).length; });
    var summary = missingFiles.length
      ? ('<b>المنصة ناقصها:</b> ' + missingFiles.map(function (sl) { return esc(sl.name); }).join(' · ') + (partialFiles.length ? (' — وكمان ناقص: ' + partialFiles.map(function (sl) { return esc(sl.name) + ' (' + esc((st[sl.id].missing || []).join(' · ')) + ')'; }).join(' · ')) : ''))
      : (partialFiles.length
        ? ('<b>كل الملفات مرفوعة</b> بس ناقصها أعمدة: ' + partialFiles.map(function (sl) { return esc(sl.name) + ' (' + esc((st[sl.id].missing || []).join(' · ')) + ')'; }).join(' · '))
        : '<b>كل الملفات مرفوعة — الأرقام محدثة.</b>');
    var r = reconcileNow();
    var dayWarn = (function () {
      try {
        var ref = refDay(); if (!ref) return '';
        var newest = '', who = '';
        ['sales', 'pay'].forEach(function (id) {
          (__srcRows[id] || []).forEach(function (row) {
            var d0 = normDate(row && row.date);
            if (!d0 || d0 === 'undefined' || d0.length < 8) return;
            if (d0 > newest) { newest = d0; who = id; }
          });
        });
        if (!newest || newest <= ref) return '';
        var nm = { sales: 'ملف المبيعات', pay: 'ملف الدفعات' }[who] || who;
        return '<div class="hsx-card" style="padding:10px;margin-bottom:8px;border:1px solid #b45309"><div style="font-weight:800;color:#f0b429">الملفات مش من نفس اليوم</div>' +
          '<div class="item-sub" style="white-space:normal">النسخة النشطة آخر يوم فيها <b>' + esc(ref) + '</b>، و' + esc(nm) + ' فيه حركة بتاريخ <b>' + esc(newest) + '</b>. ' +
          'أي فرق جاي من مستندات بعد تاريخ النسخة بيتعرض في «تدقيق الاكتمال» تحت «فروق بسبب تاريخ».</div></div>';
      } catch (e) { return ''; }
    })();
    var body = '';
    if (r.noDebtsFile) {
      body = '<div class="note" style="white-space:normal">ارفع <b>ملف المديونات</b> (ومعاه المبيعات والدفعات) عشان المطابقة تشتغل. من غير ملف المديونات مفيش رقم نقارن بيه.</div>';
    } else {
      body = '<div class="hsx-kpis" style="margin-bottom:10px">' +
        '<div><span>عملاء في ملف المديونات</span><b>' + (r.matched.length + r.missing.length) + '</b></div>' +
        '<div><span>اتطابقوا بالاسم</span><b class="c-ok">' + r.matched.length + '</b></div>' +
        '<div><span>أسماء مش موجودة</span><b class="c-bad">' + r.missing.length + '</b></div>' +
        '<div><span>مجموع الفروق (مطلق)</span><b>' + money(r.totals.absDiff) + '</b></div></div>' +
        '<div class="hint" style="white-space:normal">المطابقة بالاسم المطبَّع (تشكيل · همزات · «ال» · ألقاب زي «الحاج/شركة») — بدون أي تقريب أو دمج تلقائي. المعادلة: رصيد المديونات = الافتتاحي + المبيعات − الدفعات.</div>' +
        '<div class="sec-head"><h2>أكبر 10 فروق</h2></div>' +
        (r.top.length ? '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>العميل</th><th>رصيد الملف</th><th>افتتاحي</th><th>مبيعات</th><th>دفعات</th><th>المحسوب</th><th>الفرق</th></tr></thead><tbody>' +
          r.top.map(function (x) {
            return '<tr><td>' + esc(x.name) + '</td><td class="n">' + money(x.fileBalance) + '</td><td class="n">' + money(x.open) + '</td><td class="n">' + money(x.sales) + '</td><td class="n">' + money(x.pay) + '</td><td class="n">' + money(x.computed) + '</td><td class="n ' + (Math.abs(x.diff) < 0.01 ? 'c-ok' : 'c-bad') + '">' + money(x.diff) + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="empty">مفيش صفوف مطابقة.</div>') +
        (r.missing.length ? ('<div class="sec-head"><h2>أسماء في الملفات ومش موجودة في الباك (' + r.missing.length + ')</h2></div>' +
          '<div class="hint" style="white-space:normal">دول مش هيتدمجوا تلقائي — لازم قرار منك: يا تتضاف كعميل جديد يا تتصلح في الملف.</div>' +
          '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>الاسم في الملف</th><th>الرصيد</th><th>الموبايل</th></tr></thead><tbody>' +
          r.missing.slice(0, 60).map(function (x) {
            var sug = fuseSuggest(x.name, bakCustomerIndex());
            return '<tr><td>' + esc(x.name) + (sug ? ' <span class="tag tag-mute">أقرب اسم: ' + esc(sug.name) + ' (' + Math.round(sug.score * 100) + '%)</span>' : '') + '</td><td class="n">' + money(x.balance) + '</td><td>' + esc(x.mobile || '—') + '</td></tr>';
          }).join('') +
          '</tbody></table></div>' + (r.missing.length > 60 ? ('<div class="hint">… و' + (r.missing.length - 60) + ' اسم كمان</div>') : '')) : '') +
        (r.unmatchedSalesNames && r.unmatchedSalesNames.length ? ('<div class="sec-head"><h2>أسماء في ملف المبيعات ومش في الباك</h2></div>' +
          '<div class="hint" style="white-space:normal">' + r.unmatchedSalesNames.slice(0, 40).map(function (x) { return esc(x.name) + ' (' + x.rows + ')'; }).join(' · ') + '</div>') : '');
    }
    var fmHtml = '';
    try { fmHtml = fileMatchHtml(); } catch (e) { fmHtml = ''; }
    v.innerHTML = fmHtml + dayWarn + toolbar('مطابقة الملفات', 'الباك + المبيعات + الدفعات + المديونات — كل عميل مطابق/مختلف والفرق بالقرش') +
      '' +
      '<div class="chips" style="margin:10px 0">' +
        '<button type="button" class="chip" id="srcPack">احفظ نسخة من الأربعة ملفات</button>' +
        '<label class="chip chip-quiet" style="cursor:pointer">استرجع نسخة<input type="file" id="srcUnpack" accept=".zip" style="display:none"></label>' +
      '</div>' +
      '<div class="note" style="white-space:normal;margin:0 0 10px">' + summary + '</div>' +
      cards + body;
    var pk = v.querySelector('#srcPack');
    if (pk) pk.onclick = function () {
      toast('بيجهّز النسخة…');
      packSources().then(function (blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'نسخة-الحاج-سلامة-' + dataMaxDay() + '.zip';
        document.body.appendChild(a); a.click();
        setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) { } }, 1500);
        toast('اتنزّلت النسخة (الأربعة ملفات)');
      }).catch(function (e) { toast('مش قادر يعمل النسخة: ' + String(e && e.message || e), 'error'); });
    };
    var un = v.querySelector('#srcUnpack');
    if (un) un.onchange = function () {
      var f = un.files && un.files[0]; if (!f) return;
      unpackSources(f).then(function (n) { toast('اتسترجع ' + n + ' ملف'); renderMatch(); })
        .catch(function (e) { toast('النسخة مش مقروءة: ' + String(e && e.message || e), 'error'); });
    };
    if (!root.Fuse) { loadJs(vendorBase() + 'fuse.min.js').then(function () { try { renderMatch(); } catch (e) { } }); }
    Array.prototype.forEach.call(v.querySelectorAll('input[data-src]'), function (inp) {
      inp.onchange = function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        toast('بيقرا ' + f.name + '…');
        srcIngest(inp.dataset.src, f).then(function (res) {
          toast('اتقرأ: ' + res.rows + ' صف');
          /* الملف الجديد بيستبدل القديم، والأرقام بتتحدث لوحدها */
          try { __sqlDb = null; __sqlFor = null; __sqlP = null; } catch (e) { }
          if (inp.dataset.src === 'bak' && root.HSX && root.HSX._reload) { try { root.HSX._reload(); } catch (e) { } }
          renderMatch();
        }).catch(function (e) { toast('مش قادر يقرا الملف: ' + String(e && e.message || e), 'error'); });
      };
    });
    current = 'match';
    activate('view-match-x', 'مطابقة الملفات', 'رفع · مطابقة أسماء · فروق بالقرش');
    reapply();
  }


  /* ---------- sql.js (SQLite داخل المتصفح · MIT) ----------
     بنحمّل بيانات النسخة في قاعدة في الذاكرة، والاستعلامات بتتنفّذ بـSQL.
     ده اللي المدير الذكي هيبني عليه run_query بدل الفلترة اليدوية. */
  var __sqlDb = null, __sqlFor = null, __sqlP = null;
  function sqlInit() {
    if (__sqlDb && __sqlFor === D()) return Promise.resolve(__sqlDb);
    if (__sqlP) return __sqlP;
    __sqlP = loadJs(vendorBase() + 'sql-wasm.js').then(function () {
      if (!root.initSqlJs) throw new Error('sql.js ماتحمّلتش');
      return root.initSqlJs({ locateFile: function (f) { return vendorBase() + f; } });
    }).then(function (SQL) {
      var db = new SQL.Database();
      db.run('CREATE TABLE customers(code TEXT, name TEXT, balance REAL, delegate TEXT);' +
             'CREATE TABLE invoices(number TEXT, date TEXT, kind TEXT, customer_code TEXT, customer_name TEXT, supplier_code TEXT, supplier_name TEXT, total REAL, discount REAL, paid REAL, statement TEXT);' +
             'CREATE TABLE items(code TEXT, name TEXT, unit TEXT);' +
             'CREATE TABLE suppliers(code TEXT, name TEXT, balance REAL);' +
             'CREATE TABLE lines(inv_no TEXT, date TEXT, kind TEXT, party TEXT, item_code TEXT, item_name TEXT, unit TEXT, qty REAL, price REAL, total REAL);');
      var d = D() || {};
      db.run('BEGIN');
      var st = db.prepare('INSERT INTO customers VALUES (?,?,?,?)');
      var __balMap = bakAggMap();
      ((d.customers) || []).forEach(function (c) {
        var bal = 0; try { var a0 = __balMap[normCode(c.code)]; bal = a0 ? r2(a0.open + a0.sales - a0.pay) : 0; } catch (e) { bal = 0; }
        st.run([String(c.code == null ? '' : c.code), String(c.name || ''), bal, String(c.delegate || '')]);
      });
      st.free();
      var si = db.prepare('INSERT INTO invoices VALUES (?,?,?,?,?,?,?,?,?,?,?)');
      var sl = db.prepare('INSERT INTO lines VALUES (?,?,?,?,?,?,?,?,?,?)');
      invoices().forEach(function (v) {
        if (!v) return;
        var cname = String(v.customer_name || '').trim();
        if (!cname && v.customer_code != null) { var cc0 = customerRow(v.customer_code); cname = cc0 ? String(cc0.name || '') : ''; }
        si.run([String(v.number == null ? '' : v.number), String(normDate(v.date) || ''), String(v.kind || ''),
          String(v.customer_code == null ? '' : v.customer_code), cname,
          String(v.supplier_code == null ? '' : v.supplier_code), String(v.supplier_name || ''),
          num(v.total) || 0, num(v.discount) || 0,
          num(v.creditor) || 0, String(v.statement || '')]);
        (v.lines || []).forEach(function (l) {
          if (!l) return;
          sl.run([String(v.number == null ? '' : v.number), String(normDate(v.date) || ''), String(v.kind || ''),
            cname || String(v.supplier_name || ''), String(l.item_code == null ? '' : l.item_code), String(l.item_name || ''),
            String(l.unit || ''), num(l.qty) || 0, num(l.price) || 0, num(l.total) || 0]);
        });
      });
      sl.free();
      var ssup = db.prepare('INSERT INTO suppliers VALUES (?,?,?)');
      supplierRows().forEach(function (x) { ssup.run([String(x.code == null ? '' : x.code), String(x.name || ''), num(x.balance) || 0]); });
      ssup.free();
      si.free();
      var sm = db.prepare('INSERT INTO items VALUES (?,?,?)');
      ((d.items) || []).forEach(function (it) { sm.run([String(it.code == null ? '' : it.code), String(it.name || ''), String(it.unit || '')]); });
      sm.free();
      db.run('COMMIT');
      __sqlDb = db; __sqlFor = D(); __sqlP = null;
      return db;
    });
    return __sqlP;
  }
  /* HSX._sql('SELECT ...') → {columns, rows, ms} */
  function sqlQuery(q) {
    return sqlInit().then(function (db) {
      var t0 = performance.now();
      var res = db.exec(String(q || ''));
      var ms = Math.round(performance.now() - t0);
      if (!res || !res.length) return { columns: [], rows: [], ms: ms };
      return { columns: res[0].columns, rows: res[0].values, ms: ms };
    });
  }


  /* ===================== المدير الذكي: سؤال → استعلام حقيقي =====================
     كل رد بيرجع من قاعدة البيانات (sql.js) ومعه المصدر: أرقام الفواتير وتواريخها.
     مفيش أي رد عام من نوع «أنا مش مرتبط ببياناتك». */
  var AR_MONTH_NAMES = { 'يناير': 1, 'فبراير': 2, 'مارس': 3, 'ابريل': 4, 'ابريل ': 4, 'مايو': 5, 'يونيو': 6, 'يوليو': 7, 'اغسطس': 8, 'سبتمبر': 9, 'اكتوبر': 10, 'نوفمبر': 11, 'ديسمبر': 12 };
  function dataMaxDay() {
    var mx = '';
    invoices().forEach(function (v) { var d = normDate(v.date); if (d && d > mx) mx = d; });
    return mx || refDay();
  }
  function askPeriod(q) {
    var t = arNorm(q), ref = dataMaxDay(), y = Number(ref.slice(0, 4)), m = Number(ref.slice(5, 7));
    function ymd(yy, mm) { return yy + '-' + String(mm).padStart(2, '0'); }
    if (/الشهر ده|الشهر الحالي|هذا الشهر/.test(t)) return { from: ymd(y, m) + '-01', to: ymd(y, m) + '-31', label: 'شهر ' + m + '/' + y };
    if (/الشهر اللي فات|الشهر الماضي|الشهر اللى فات/.test(t)) { var pm = m === 1 ? 12 : m - 1, py = m === 1 ? y - 1 : y; return { from: ymd(py, pm) + '-01', to: ymd(py, pm) + '-31', label: 'شهر ' + pm + '/' + py }; }
    if (/السنه|السنة|هذا العام/.test(t)) return { from: y + '-01-01', to: y + '-12-31', label: 'سنة ' + y };
    if (/الاسبوع|الأسبوع/.test(t)) { var d0 = new Date(ref); d0.setDate(d0.getDate() - 6); return { from: d0.toISOString().slice(0, 10), to: ref, label: 'آخر 7 أيام' }; }
    var mm = t.match(/(\d{4})-(\d{2})/);
    if (mm) return { from: mm[1] + '-' + mm[2] + '-01', to: mm[1] + '-' + mm[2] + '-31', label: 'شهر ' + mm[2] + '/' + mm[1] };
    for (var name in AR_MONTH_NAMES) { if (t.indexOf(arNorm(name)) !== -1) { var mo = AR_MONTH_NAMES[name]; return { from: ymd(y, mo) + '-01', to: ymd(y, mo) + '-31', label: 'شهر ' + mo + '/' + y }; } }
    return { from: '', to: '', label: 'كل الفترة' };
  }
  function findEntity(q, table, nameCol) {
    var t = arNorm(q);
    var rows = (table === 'suppliers') ? supplierRows() : (table === 'customers' ? ((D() || {}).customers || []) : ((D() || {}).items || []));
    var best = null;
    rows.forEach(function (x) {
      var nm = arNorm(x && x[nameCol]);
      if (!nm) return;
      if (t.indexOf(nm) !== -1) { if (!best || nm.length > best.len) best = { row: x, len: nm.length, exact: true }; }
    });
    if (best) return best.row;
    /* مفيش تطابق كامل: أقرب اسم بـFuse (اقتراح واضح في الرد) */
    try {
      if (root.Fuse) {
        var list = rows.map(function (x) { return { row: x, name: String(x && x[nameCol] || '') }; }).filter(function (o) { return o.name; });
        var f = new root.Fuse(list, { keys: ['name'], threshold: 0.4, ignoreLocation: true, minMatchCharLength: 3 });
        var hit = f.search(String(q || ''));
        if (hit.length) return hit[0].item.row;
      }
    } catch (e) { }
    return null;
  }
  function askData(question) {
    var q = String(question || '');
    if (!q.trim()) return Promise.resolve({ ok: false, reason: 'سؤال فاضي' });
    var tq = arNorm(q);
    if (/كشف/.test(tq) && /حساب|كشف/.test(tq)) return askStatement(q).then(function (r) {
      if (r.ok) return r;
      /* الاسم ممكن يكون مندوب مش عميل — نقولها بالنص بدل ما نرد رد عام */
      try {
        var emps = ((D() || {}).ext && D().ext.employees) || (D() || {}).employees || [];
        var hit = emps.filter(function (e) { return arNorm(q).indexOf(arNorm(e.name)) !== -1; })[0];
        if (hit) return { ok: true, answer: '«' + hit.name + '» مندوب (كود ' + hit.code + ') مش عميل، فمالوش كشف حساب. والنسخة اللي عندنا مش فيها ربط فواتير بالمندوب — الأسماء ظاهرة في شاشة المناديب بس.', rows: [], sources: ['جدول الموظفين في الباك'] };
      } catch (e) { }
      /* الاسم مش عميل ولا مندوب: منزّلوش على مقارنة شهور — ده كان بيدي إجابة عن
         حاجة تانية خالص. بنقول مش لاقيين الاسم وبنقترح أقرب الأسماء. */
      var clean = cleanPartyName(q) || String(q);
      var sug = null;
      try {
        var idx = {};
        ((D() || {}).customers || []).forEach(function (c) { idx[String(c.code)] = { name: c.name, code: c.code }; });
        ((D() || {}).suppliers || []).forEach(function (c) { idx['s' + String(c.code)] = { name: c.name, code: c.code }; });
        sug = fuseSuggest(clean, idx);
      } catch (e) { sug = null; }
      return {
        ok: true,
        answer: 'مفيش عميل ولا مورد في النسخة باسم «' + clean + '»' + (sug ? (' — يمكن تقصد «' + sug.name + '» (كود ' + sug.code + ')؟') : '') + ' مفيش كشف ولا مقارنة اتعملت.',
        rows: [], sources: ['دليل العملاء والموردين من الباك']
      };
    });
    if (/قارن|مقارنه|مقارنة|الفرق بين/.test(tq)) return askCompare(q);
    if (/تنبيه|تنبيهات|فيه ايه|ايه الجديد|ملاحظات|مشاكل/.test(tq)) return askAlerts();
    var per = askPeriod(q), t = arNorm(q);
    var wantPurchase = /اشتريت|مشتريات|شراء|وارد|بشتري/.test(t);
    var wantSales = /مبيعات|بعت|بيع |مبيعتش|ايراد/.test(t);
    var wantTop = /اكبر|أكبر|اعلي|أعلى|top/.test(t);
    var wantStock = /مخزون|رصيد الصنف|تحت الصفر/.test(t);
    var wantBal = /رصيد|مديوني|عليه|علينا|الباقي/.test(t);
    return sqlInit().then(function (db) {
      function q1(sql, params) {
        var st = db.prepare(sql);
        try { if (params) st.bind(params); var out = []; while (st.step()) out.push(st.getAsObject()); return out; }
        finally { st.free(); }
      }
      /* 1) أكبر مديونيات */
      if (wantTop && wantBal && /عميل|عملاء|مديون/.test(t)) {
        var n = (t.match(/(\d+)/) || [])[1] || 10;
        var rows = q1("SELECT name, ROUND(balance,2) bal FROM customers WHERE balance > 0 ORDER BY balance DESC LIMIT " + Number(n));
        if (!rows.length) return { ok: true, answer: 'مفيش عملاء عليهم مديونية في النسخة الحالية.', rows: [], sources: [] };
        return {
          ok: true, sql: 'SELECT name,balance FROM customers ORDER BY balance DESC LIMIT ' + n,
          answer: 'أكبر ' + rows.length + ' عميل مديونية: ' + rows.map(function (r, i) { return (i + 1) + ') ' + r.name + ' — ' + money(r.bal); }).join(' · '),
          rows: rows, sources: ['من بطاقات العملاء وأرصدتها المحسوبة من حركات الباك']
        };
      }
      /* 2) مشتريات من مورد */
      if (wantPurchase) {
        var sup = findEntity(q, 'suppliers', 'name');
        if (sup) {
          var inv = q1("SELECT number, date, ROUND(total,2) total FROM invoices WHERE kind='purchase' AND supplier_name = ? " +
            (per.from ? "AND date >= ? AND date <= ? " : '') + "ORDER BY date", per.from ? [String(sup.name), per.from, per.to] : [String(sup.name)]);
          var sum = inv.reduce(function (a, r) { return a + Number(r.total || 0); }, 0);
          if (!inv.length) return { ok: true, answer: 'مفيش فواتير شراء مسجّلة من «' + sup.name + '» في ' + per.label + '.', rows: [], sources: [] };
          return {
            ok: true, sql: 'SELECT number,date,total FROM invoices WHERE kind=purchase AND supplier_name=?',
            answer: 'اشتريت من «' + sup.name + '» في ' + per.label + ': **' + money(Math.round(sum * 100) / 100) + '** من ' + inv.length + ' فاتورة.',
            rows: inv,
            sources: inv.map(function (r) { return 'فاتورة ' + r.number + ' · ' + isoToDmy(r.date) + ' · ' + money(r.total); })
          };
        }
      }
      /* 3) مبيعات عميل */
      if (wantSales) {
        var cust = findEntity(q, 'customers', 'name');
        if (cust) {
          var code = String(cust.code == null ? '' : cust.code);
          var rows2 = q1("SELECT number, date, ROUND(total - discount,2) amount FROM invoices WHERE kind='sale' AND customer_code = ? " +
            (per.from ? "AND date >= ? AND date <= ? " : '') + "ORDER BY date", per.from ? [code, per.from, per.to] : [code]);
          var sum2 = rows2.reduce(function (a, r) { return a + Number(r.amount || 0); }, 0);
          if (!rows2.length) return { ok: true, answer: 'مفيش فواتير بيع مسجّلة للعميل «' + cust.name + '» في ' + per.label + '.', rows: [], sources: [] };
          return {
            ok: true, answer: 'مبيعات «' + cust.name + '» في ' + per.label + ': **' + money(Math.round(sum2 * 100) / 100) + '** من ' + rows2.length + ' فاتورة.',
            rows: rows2, sources: rows2.slice(-5).map(function (r) { return 'فاتورة ' + r.number + ' · ' + isoToDmy(r.date) + ' · ' + money(r.amount); })
          };
        }
      }
      /* 4) رصيد عميل أو مورد */
      if (wantBal) {
        var c2 = findEntity(q, 'customers', 'name');
        if (c2) {
          var r2v = q1("SELECT ROUND(balance,2) bal FROM customers WHERE code = ?", [String(c2.code)]);
          var b = r2v.length ? r2v[0].bal : 0;
          return { ok: true, answer: 'رصيد العميل «' + c2.name + '»: **' + money(b) + '** ' + (b > 0 ? '(عليه)' : (b < 0 ? '(له عندنا)' : '(مطابق)')), rows: r2v, sources: ['بطاقة العميل + حركاته في الباك'] };
        }
        var s2 = findEntity(q, 'suppliers', 'name');
        if (s2) {
          var r3 = q1("SELECT ROUND(balance,2) bal FROM suppliers WHERE code = ?", [String(s2.code)]);
          return { ok: true, answer: 'رصيد المورد «' + s2.name + '»: **' + money(r3.length ? r3[0].bal : 0) + '** (علينا له)', rows: r3, sources: ['بطاقة المورد + حركاته في الباك'] };
        }
      }
      return { ok: false, reason: 'مش قادر أحدد السؤال من البيانات' };
    });
  }



  /* ---------- كشف من المحادثة + أوامر مركبة ---------- */
  /* اسم الطرف من سؤال مركّب: «كشف طرف تجريبي وقارنه بالشهر اللي فات» → «طرف تجريبي».
     من غير التنضيف ده كان الاسم بيدخل فيه «وقارنه بالشهر اللي فات» فمش بيتلاقى. */
  function cleanPartyName(q) {
    var t = String(q || '');
    t = t.replace(/^\s*(?:اعمل|اعملى|طلع|هات|عايز|عاوز|ممكن)?\s*(?:كشف\s*(?:حساب)?|حساب)\s*/i, ' ');
    t = t.split(/\s*(?:وقارن|قارن|وقارنه|قارنه|وقارنها|قارنها|واطلع|واعمل|واشوف|وحدد|مع\s+الشهر|عن\s+الشهر|بالشهر|للشهر|فى\s+الشهر|في\s+الشهر|خلال\s+الشهر)/)[0];
    t = t.replace(/\s+(?:الشهر\s+(?:ده|دا|الحالى|الحالي|اللى\s+فات|اللي\s+فات)|الشهرين|بين)\s*.*$/i, ' ');
    return t.replace(/[؟?،,.]+$/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function askStatement(question) {
    var t = arNorm(question);
    var isSup = /مورد/.test(t);
    var cleanQ = cleanPartyName(question);
    var party = findEntity(cleanQ, isSup ? 'suppliers' : 'customers', 'name') || findEntity(cleanQ, 'customers', 'name') || findEntity(question, isSup ? 'suppliers' : 'customers', 'name') || findEntity(question, 'customers', 'name');
    if (!party) return Promise.resolve({ ok: false, reason: 'مش لاقي اسم العميل/المورد في السؤال' });
    var supMode = supplierRows().some(function (x) { return arNorm(x.name) === arNorm(party.name); });
    var all = stRows(supMode ? 'sup' : 'cust', party.code, '', '');
    var lastM = monthRange(0), prevM = monthRange(-1);
    var cur = stRows(supMode ? 'sup' : 'cust', party.code, lastM.from, lastM.to);
    var prev = stRows(supMode ? 'sup' : 'cust', party.code, prevM.from, prevM.to);
    var wantCmp = /قارن|مقارن|الفرق/.test(t);
    var lines = [];
    lines.push('كشف «' + party.name + '»: ' + (supMode ? 'علينا' : 'عليه') + ' **' + money(all.debit) + '** · دفع **' + money(all.credit) + '** · الباقي **' + money(all.rest) + '** (' + all.rows.length + ' حركة)');
    if (wantCmp) {
      var d = r2(cur.rest - prev.rest);
      lines.push('مقارنة: ' + lastM.label + ' حركة ' + cur.rows.length + ' (عليه ' + money(cur.debit) + ' · دفع ' + money(cur.credit) + ' · الرصيد ' + money(cur.rest) + ') مقابل ' + prevM.label + ' حركة ' + prev.rows.length + ' (الرصيد ' + money(prev.rest) + ') · فرق الرصيد **' + money(d) + '**');
    }
    return Promise.resolve({
      ok: true, kind: 'statement',
      answer: lines.join('\n'),
      rows: all.rows.slice(-10),
      sources: ['حركات «' + party.name + '» من الباك — ' + all.rows.length + ' حركة'],
      statement: { kind: supMode ? 'sup' : 'cust', code: String(party.code), name: String(party.name) }
    });
  }

  /* ---------- مقارنات ---------- */
  function monthRange(offset) {
    var ref = dataMaxDay(), y = Number(ref.slice(0, 4)), m = Number(ref.slice(5, 7));
    var mm = m + offset, yy = y;
    while (mm < 1) { mm += 12; yy -= 1; }
    while (mm > 12) { mm -= 12; yy += 1; }
    return { from: yy + '-' + String(mm).padStart(2, '0') + '-01', to: yy + '-' + String(mm).padStart(2, '0') + '-31', label: 'شهر ' + mm + '/' + yy, y: yy, m: mm };
  }
  function askCompare(question) {
    var t = arNorm(question);
    var isPurch = /شراء|مشتريات|مورد/.test(t);
    var kind = isPurch ? 'purchase' : 'sale';
    var col = isPurch ? 'total' : '(total - discount)';
    return sqlInit().then(function (db) {
      function sumIn(from, to, nameCol, name) {
        var sql = "SELECT ROUND(SUM(" + col + "),2) v, COUNT(*) c FROM invoices WHERE kind='" + kind + "' AND date >= ? AND date <= ?" + (name ? (" AND " + nameCol + " = ?") : '');
        var st = db.prepare(sql);
        try {
          st.bind(name ? [from, to, name] : [from, to]);
          var r = null; if (st.step()) r = st.getAsObject();
          return r || { v: 0, c: 0 };
        } finally { st.free(); }
      }
      /* أ) مقارنة شهرين */
      if (/شهر|يناير|فبراير|مارس|ابريل|مايو|يونيو|يوليو|اغسطس|سبتمبر|اكتوبر|نوفمبر|ديسمبر/.test(t)) {
        var a = monthRange(0), b = monthRange(-1);
        var mmA = t.match(/(\d+)/);
        var months = [];
        Object.keys(AR_MONTH_NAMES).forEach(function (nm) { if (t.indexOf(arNorm(nm)) !== -1) months.push(nm); });
        if (months.length >= 2) {
          var ref = dataMaxDay(), y = Number(ref.slice(0, 4));
          a = { from: y + '-' + String(AR_MONTH_NAMES[months[0]]).padStart(2, '0') + '-01', to: y + '-' + String(AR_MONTH_NAMES[months[0]]).padStart(2, '0') + '-31', label: 'شهر ' + AR_MONTH_NAMES[months[0]] + '/' + y };
          b = { from: y + '-' + String(AR_MONTH_NAMES[months[1]]).padStart(2, '0') + '-01', to: y + '-' + String(AR_MONTH_NAMES[months[1]]).padStart(2, '0') + '-31', label: 'شهر ' + AR_MONTH_NAMES[months[1]] + '/' + y };
        }
        var ra = sumIn(a.from, a.to), rb = sumIn(b.from, b.to);
        var d = r2((ra.v || 0) - (rb.v || 0));
        var pct = rb.v ? Math.round((d / rb.v) * 1000) / 10 : null;
        return {
          ok: true,
          answer: 'مقارنة ' + (isPurch ? 'المشتريات' : 'المبيعات') + ': ' + a.label + ' = **' + money(ra.v || 0) + '** (' + ra.c + ' فاتورة) · ' + b.label + ' = **' + money(rb.v || 0) + '** (' + rb.c + ' فاتورة) · الفرق **' + money(d) + '**' + (pct != null ? (' (' + (pct > 0 ? '+' : '') + pct + '%)') : ''),
          rows: [{ period: a.label, value: ra.v, invoices: ra.c }, { period: b.label, value: rb.v, invoices: rb.c }],
          sources: ['مجموع ' + (isPurch ? 'فواتير الشراء' : 'فواتير البيع') + ' في الفترتين من قاعدة البيانات']
        };
      }
      /* ب) مقارنة طرفين */
      var isSupCmp = /مورد|موردين|شركة|شركه/.test(t);
      var e1 = findEntity(question, 'customers', 'name') || findEntity(question, 'suppliers', 'name');
      if (e1) {
        var nameCol = supplierRows().some(function (x) { return arNorm(x.name) === arNorm(e1.name); }) ? 'supplier_name' : 'customer_name';
        isSupCmp = nameCol === 'supplier_name';
        kind = isSupCmp ? 'purchase' : kind;
        col = isSupCmp ? 'total' : '(total - discount)';
        var all = null;
        var st2 = db.prepare("SELECT " + nameCol + " nm, ROUND(SUM(" + col + "),2) v, COUNT(*) c FROM invoices WHERE kind='" + kind + "' AND " + nameCol + " <> '' GROUP BY " + nameCol + " ORDER BY v DESC");
        try { all = []; while (st2.step()) all.push(st2.getAsObject()); } finally { st2.free(); }
        var me = all.filter(function (x) { return arNorm(x.nm) === arNorm(e1.name); })[0];
        var top = all.slice(0, 5);
        return {
          ok: true,
          answer: '«' + e1.name + '»: **' + money(me ? me.v : 0) + '** (' + (me ? me.c : 0) + ' فاتورة) · أعلى 5: ' + top.map(function (x) { return x.nm + ' ' + money(x.v); }).join(' · '),
          rows: top, sources: ['تجميع فواتير ' + (isPurch ? 'الشراء' : 'البيع') + ' حسب الطرف من قاعدة البيانات']
        };
      }
      return { ok: false, reason: 'مش قادر أحدد المقارنة' };
    });
  }
  /* ---------- تنبيهات ---------- */
  function askAlerts() {
    return sqlInit().then(function (db) {
      function rows(sql, params) {
        var st = db.prepare(sql); try { if (params) st.bind(params); var out = []; while (st.step()) out.push(st.getAsObject()); return out; } finally { st.free(); }
      }
      /* 1) صنف رصيده تحت الصفر: مشتريات − مبيعات بالسطور */
      var neg = rows("SELECT item_name nm, ROUND(SUM(CASE WHEN kind='purchase' THEN qty ELSE -qty END),2) q FROM lines WHERE item_name <> '' GROUP BY item_code HAVING q < 0 ORDER BY q LIMIT 10");
      /* 2) سعر شراء ارتفع: آخر سعر مقابل اللي قبله */
      var up = rows("SELECT item_name nm, MAX(date) lastDate, MIN(date) firstDate, COUNT(*) n, ROUND(MIN(price),2) mn, ROUND(MAX(price),2) mx FROM lines WHERE kind='purchase' AND price > 0 AND item_name <> '' GROUP BY item_code HAVING mx > mn * 1.2 ORDER BY (mx - mn) DESC LIMIT 10");
      /* 3) أكبر مديونيات (كبديل عملي لـ«مديونية زادت» على نسخة واحدة) */
      var debt = rows("SELECT name nm, ROUND(balance,2) b FROM customers WHERE balance > 0 ORDER BY b DESC LIMIT 5");
      var out = [];
      if (neg.length) out.push('أصناف رصيدها تحت الصفر (' + neg.length + '): ' + neg.map(function (x) { return x.nm + ' ' + money(x.q); }).join(' · '));
      if (up.length) out.push('أصناف سعر شرائها اترفع أكتر من 20% (' + up.length + '): ' + up.map(function (x) { return x.nm + ' من ' + money(x.mn) + ' لـ' + money(x.mx); }).join(' · '));
      if (debt.length) out.push('أكبر مديونيات: ' + debt.map(function (x) { return x.nm + ' ' + money(x.b); }).join(' · '));
      return {
        ok: true,
        answer: out.length ? out.join('\n') : 'مفيش تنبيهات في النسخة الحالية.',
        rows: { negativeStock: neg, priceUp: up, topDebt: debt },
        sources: ['سطور الفواتير في الباك (كميات وأسعار) + أرصدة العملاء']
      };
    });
  }

  /* استرجاع صفوف الملفات المحفوظة — بعد ما كل التعريفات تخلص.
     (كانت بتتنادى من init، وinit بتشتغل قبل تعريف اسم المخزن، فكانت بترجع فاضي.) */
  try { setTimeout(function () { try { srcHydrate(); } catch (e) { } }, 0); } catch (e) { }
  /* «المخازن والأصناف» بقى ليها شاشة واحدة بس: شاشة الجرد من الملف.
     زرار app.js القديم (data-go="inventory") بنحوّله عليها — من غير مدخل زيادة. */
  /* شيت «المزيد» لازم يقفل بعد أي اختيار — كان بيفضل مفتوح ويغطي الشاشة. */
  try {
    document.addEventListener('click', function (e) {
      var b0 = e.target && e.target.closest ? e.target.closest('#moreGrid button, .more-grid button') : null;
      if (!b0) return;
      var sh0 = document.getElementById('moreSheet'), bd0 = document.getElementById('moreBackdrop');
      if (sh0) sh0.hidden = true;
      if (bd0) bd0.hidden = true;
    }, true);
  } catch (e) { }
  /* فتح الفاتورة بالدوسة على أي صف في المبيعات أو المشتريات — مستمع واحد مفوّض. */
  try {
    document.addEventListener('click', function (e) {
      var t0 = e.target;
      var tr0 = t0 && t0.closest ? t0.closest('#view-sales-x tr[data-inv], #view-purch-x tr[data-inv], #view-pay-x tr[data-inv]') : null;
      if (!tr0) return;
      var no0 = tr0.getAttribute('data-inv');
      if (!no0) return;
      e.preventDefault();
      try { openInvoice(no0); } catch (err) { try { toast('الفاتورة مش متاحة في النسخة دي'); } catch (e2) {} }
    }, true);
  } catch (e) { }
  try {
    document.addEventListener('click', function (e) {
      var t = e.target;
      var b = t && t.closest ? t.closest('[data-go="inventory"]') : null;
      if (!b) return;
      setTimeout(function () { try { renderStockFile(); } catch (err) { } }, 60);
    }, true);
  } catch (e) { }
  /* ===== طبقة حساب واحدة: بتتحسب مرة عند الرفع وكل الشاشات تقرا منها ===== */
  /* ===== قائمة المستبعدين المحفوظة =====
     حساباتي بيستبعد مستندات (ممسوحة) ومفيش في الباك علامة تدل عليها. الملفات بتقول
     مين المستبعد، فبنبني القائمة مرة واحدة من الملفات ونحفظها على الجهاز، وبعد كده
     الباك لوحده بيطبقها. أي ملف جديد يترفع بيبني القائمة من جديد. */
  var EXCL_KEY = 'hsx-excluded-v1';
  /* v201: خلاص مفيش ملف إعدادات استبعاد ومفيش شاشة حجب. الاستبعاد بقى قاعدة
     بتتحسب وقت التشغيل (فاتورة الباك اللي مش في ملف المبيعات)، فمفيش حاجة تتحمّل
     من الجهاز ولا من السحابة، ومفيش أي شاشة تقفل المنصة. */
  var EXCL_SALES = [], EXCL_PAY_IDS = [], EXCL_PAY_KEYS = [], EXCL_BUY_LINES = [], EXCL_BUY_ITEMS = [];
  function hsxExclGate() {
    try { var a = $('hsxExclGate'); if (a && a.parentNode) a.parentNode.removeChild(a); } catch (e1) {}
    try { var b = $('hsxCfgBanner'); if (b && b.parentNode) b.parentNode.removeChild(b); } catch (e2) {}
  }
  function hsxExclBoot() { hsxExclGate(); return Promise.resolve(true); }
  /* ===== v266: قائمة المستبعدين المحفوظة (مشتريات + مدفوعات) =====
     قرار المالك 27/12: الباك مفيهوش أي علامة حذف (فحص 80 جدول)، فالقائمة بتتبني مرة
     واحدة من تصدير «حساباتي» وبتتخزن مع **إعدادات المنصة** (مفتاح لوحده، مش مع صفوف
     الملفات) عشان متتمسحش مع أي رفع. المحرك بيستبعدها من أرصدة الموردين وإجمالي
     المشتريات وأي رقم بيتبنى على المشتريات.
     كل بند: { number?, code?, date?, amount?, reason } — المطابقة بالرقم لو موجود،
     وإلا بالكود + التاريخ (+ المبلغ لو مكتوب). */
  var PURCH_EXCL_KEY = 'hsx-excl-purch-v1';
  /* بيانات مبدئية من المالك (الكود والتاريخ والمبلغ — الأسماء مش مكتوبة في الكود،
     بتتجاب من البيانات نفسها). قابلة للتعديل والمسح من شاشة التشخيص. */
  var PURCH_EXCL_SEED_VER = 2;
  var PURCH_EXCL_SEED = {
    at: '2025-12-27T00:00:00.000Z',
    seed: true,
    seedVer: 2,
    source: 'قائمة المالك المبدئية',
    purchases: [
      { number: '1264', code: '52', date: '2025-10-28', amount: 30748.1, reason: 'فاتورة شراء ممسوحة في حساباتي' }
    ],
    payments: [
      { code: '51', date: '2025-11-25', amount: 19260, reason: 'سداد نقدي ممسوح في حساباتي' },
      { code: '31', date: '2024-10-27', reason: 'حركة ممسوحة في حساباتي' },
      { code: '31', date: '2024-12-31', reason: 'حركة ممسوحة في حساباتي' },
      /* v266 (قرار المالك 27/12): سداد المورد 44 قبل بداية فترته المحاسبية (31/01/2026)
         — بيتستبعد من رصيده هو بس، وبيظهر في شاشة المستبعدين ويتشال بزرار. */
      { code: '44', date: '2025-09-28', amount: 10850, type: 'سداد نقدي', reason: 'سداد قبل بداية الفترة المحاسبية للمورد (31/01/2026)' }
    ]
  };
  function purchExclDate(v) {
    var t = String(v == null ? '' : v).trim();
    if (!t) return '';
    var m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    var m2 = t.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (m2) return m2[1] + '-' + ('0' + m2[2]).slice(-2) + '-' + ('0' + m2[3]).slice(-2);
    return '';
  }
  function purchExclLoad() {
    var v = null;
    try { v = JSON.parse(localStorage.getItem(PURCH_EXCL_KEY) || 'null'); } catch (e) { v = null; }
    /* v266: المسح المسجّل (cleared) بيغلب القائمة المبدئية دايمًا — حتى لو مفيش بيانات
       محلية خالص (جهاز جديد أو localStorage اتمسح). */
    try {
      if (v && typeof v === 'object' && v.cleared === true) {
        if (!Array.isArray(v.purchases)) v.purchases = [];
        if (!Array.isArray(v.payments)) v.payments = [];
        return v;
      }
    } catch (eC) {}
    if (!v || typeof v !== 'object') { v = JSON.parse(JSON.stringify(PURCH_EXCL_SEED)); return v; }
    /* v266: ترقية القائمة المبدئية المحفوظة عند الجهاز — البند الجديد بيتضاف مرة واحدة بس،
       ومش بيلمس أي قائمة عدّلها المالك بنفسه (seed=false). */
    try {
      if (v.seed === true && (Number(v.seedVer) || 1) < PURCH_EXCL_SEED_VER) {
        var has = function (x) {
          return (v.payments || []).some(function (y) { return y && String(y.code || '') === String(x.code || '') && String(y.date || '') === String(x.date || ''); });
        };
        PURCH_EXCL_SEED.payments.forEach(function (x) {
          if (!has(x)) (v.payments = v.payments || []).push(JSON.parse(JSON.stringify(x)));
        });
        v.seedVer = PURCH_EXCL_SEED_VER;
        try { localStorage.setItem(PURCH_EXCL_KEY, JSON.stringify(v)); } catch (eW) { }
      }
    } catch (eM) { }
    if (!Array.isArray(v.purchases)) v.purchases = [];
    if (!Array.isArray(v.payments)) v.payments = [];
    return v;
  }
  function purchExclSave(x) {
    try { localStorage.setItem(PURCH_EXCL_KEY, JSON.stringify(x || {})); } catch (e) { try { hsxLogErr('purchExclSave', e); } catch (e2) {} }

    try { __asOfBust++; } catch (e0) {}
    try { __asOf = {}; } catch (e0b) {}
    try { root.__HSX_CACHE = null; } catch (e3) {}
    try { if (typeof computeOnce === 'function') computeOnce(true); } catch (e4) {}
    try { if (typeof rerenderCurrent === 'function') setTimeout(function () { try { rerenderCurrent(); } catch (e5) {} }, 40); } catch (e6) {}
    /* v266: أي حفظ محلي بيتبعت للمستند المشترك — لو الحساب مش مدير بيرجع forbidden وبنكتفي بالمحلي.
       بنستثني الحفظ اللي جاي من المستند نفسه (منعًا لأي دورة كتابة متكررة). */
    if (!(x && x.fromCloud) && !__exclApplyingRemote) {
      try { setTimeout(function () { try { exclPush(x); } catch (e7) {} }, 0); } catch (e8) {}
    }
    return true;
  }
  /* ---------- v266: مزامنة قائمة المستبعدين على مستند واحد ----------
     company/config/exclusions — قراءة لأي حساب معتمد، كتابة ومسح للمالك والمدير بس.
     المحتوى: أكواد وأرقام وتواريخ ومبالغ وأسباب — مفيش أي أسماء عملاء أو موردين. */
  var __exclApplyingRemote = false;
  function exclDocRef() {
    var fb = snapFb();
    if (!fb) throw new Error('محتاج تسجيل دخول حقيقي الأول');
    return fb.F.doc(fb.db, 'company', 'config', 'exclusions');
  }
  function exclCleanRow(x) {
    var o = {};
    if (!x) return o;
    if (x.number != null && String(x.number).trim()) o.number = String(x.number).trim().slice(0, 40);
    if (x.code != null && String(x.code).trim()) o.code = String(x.code).trim().slice(0, 40);
    if (x.date != null && String(x.date).trim()) o.date = normDate(x.date) || String(x.date).slice(0, 20);
    if (x.amount != null && isFinite(Number(x.amount))) o.amount = Math.round(Number(x.amount) * 100) / 100;
    if (x.type != null && String(x.type).trim()) o.type = String(x.type).trim().slice(0, 40);
    if (x.reason != null && String(x.reason).trim()) o.reason = String(x.reason).trim().slice(0, 120);
    return o;
  }
  /* بلا أسماء: أي حقل اسم بيتشال قبل أي كتابة على الشبكة. */
  function exclSanitize(cfg) {
    cfg = cfg || {};
    var clean = function (arr) { return (Array.isArray(arr) ? arr : []).map(exclCleanRow).filter(function (x) { return Object.keys(x).length > 0; }); };
    var __ver = 0;
    try { __ver = Number(cfg.version) || 0; } catch (eV) { __ver = 0; }
    if (!__ver) { try { __ver = (Number(cfg.at && Date.parse(cfg.at)) || Date.now()); } catch (eV2) { __ver = Date.now(); } }
    var __by = '';
    try { __by = String((HSXA && HSXA.user && (HSXA.user.email || HSXA.user.uid)) || ''); } catch (eB) { __by = ''; }
    return {
      version: __ver, updatedAt: new Date().toISOString(), updatedBy: __by,
      at: new Date().toISOString(), purchases: clean(cfg.purchases), payments: clean(cfg.payments),
      seed: !!cfg.seed, cleared: !!cfg.cleared, v: 266
    };
  }
  function exclCanRead() { var r = authRole(); return r === 'owner' || r === 'manager' || r === 'user'; }
  function exclCanWrite() { var r = authRole(); return r === 'owner' || r === 'manager'; }
  /* v266: دمج الكتابة — بيمنع ضياع تعديل جهاز تاني (lost update). */
  function exclMergeWrite(current, body, baseVersion) {
    var curV = Number(current && current.version) || 0;
    var base = Number(baseVersion) || 0;
    if (base && curV && curV !== base) {
      return {
        ok: false, reason: 'conflict', remoteVersion: curV,
        message: 'حد تاني عدّل قائمة المستبعدين بعد ما فتحتها (نسخة السحابة ' + curV + ' · نسختك ' + base + '). حدّث القائمة وشوف الفرق قبل ما تحفظ تاني.'
      };
    }
    var out = {};
    for (var k in body) { if (Object.prototype.hasOwnProperty.call(body, k)) out[k] = body[k]; }
    out.version = Math.max(curV, base) + 1;
    return { ok: true, body: out };
  }
  function exclLimits(body) {
    var n = (body.purchases || []).length + (body.payments || []).length;
    if (n > 500) return { ok: false, reason: 'too-many', message: 'قائمة المستبعدين أكبر من 500 بند (' + n + ') — لازم تتقسم أو يتمسح القديم الأول.' };
    return { ok: true, count: n };
  }
  /* كتابة القائمة على المستند — جوه Transaction مع فحص النسخة، وبترجع نتيجة مفهومة. */
  function exclPush(cfg, opts) {
    return new Promise(function (resolve) {
      var fb = null;
      try { fb = snapFb(); } catch (e) { fb = null; }
      if (!fb) { resolve({ ok: false, reason: 'no-auth' }); return; }
      if (!exclCanWrite()) { resolve({ ok: false, reason: 'forbidden', message: 'قائمة المستبعدين بيتحكم فيها المالك أو المدير.' }); return; }
      var body = null;
      try { body = exclSanitize(cfg || purchExclLoad()); } catch (e) { resolve({ ok: false, reason: 'bad-config' }); return; }
      var lim = exclLimits(body);
      if (!lim.ok) { resolve(lim); return; }
      var baseVersion = Number((cfg && cfg.version) || (opts && opts.baseVersion) || 0);
      var ref = null;
      try { ref = exclDocRef(); } catch (e) { resolve({ ok: false, reason: 'write-failed', message: String(e && e.message || e) }); return; }
      var F = fb.F, db = fb.db;
      var uid = '';
      try { uid = String((HSXA && HSXA.user && HSXA.user.uid) || ''); } catch (eU) { uid = ''; }
      var apply = function (cur) {
        var m = exclMergeWrite(cur, body, baseVersion);
        if (!m.ok) return m;
        m.body.updatedBy = uid;
        /* ساعة السيرفر مش ساعة الجهاز — ساعة موبايل غلط ممكن تخلي نسخة قديمة تكسب. */
        try { m.body.updatedAt = (F && F.serverTimestamp) ? F.serverTimestamp() : new Date().toISOString(); } catch (eT) { m.body.updatedAt = new Date().toISOString(); }
        return m;
      };

      if (typeof F.runTransaction === 'function') {
        F.runTransaction(db, function (tx) {
          return tx.get(ref).then(function (snap) {
            var cur = (snap && snap.exists && snap.exists()) ? (snap.data() || {}) : {};
            var m = apply(cur);
            if (!m.ok) { var err = new Error('hsx-conflict'); err.hsx = m; throw err; }
            tx.set(ref, m.body);
            return { version: m.body.version };
          });
        }).then(function (r) { resolve({ ok: true, version: (r && r.version) || 0 }); })
          .catch(function (e) { resolve(e && e.hsx ? e.hsx : { ok: false, reason: 'write-failed', message: String(e && e.message || e) }); });
        return;
      }
      /* مفيش Transaction (نسخة SDK قديمة): بنقرا الأول وبعدين نكتب بنفس فحص النسخة. */
      F.getDoc(ref).then(function (snap) {
        var cur = (snap && snap.exists && snap.exists()) ? (snap.data() || {}) : {};
        var m = apply(cur);
        if (!m.ok) { resolve(m); return; }
        F.setDoc(ref, m.body).then(function () { resolve({ ok: true, version: m.body.version }); })
          .catch(function (e) { resolve({ ok: false, reason: 'write-failed', message: String(e && e.message || e) }); });
      }).catch(function (e) { resolve({ ok: false, reason: 'read-failed', message: String(e && e.message || e) }); });
    });
  }
  /* قراءة القائمة من المستند — بترجع النسخة البعيدة من غير ما تمسح المحلية لو فشلت. */
  function exclPull() {
    return new Promise(function (resolve) {
      var fb = null;
      try { fb = snapFb(); } catch (e) { fb = null; }
      if (!fb) { resolve({ ok: false, reason: 'no-auth' }); return; }
      if (!exclCanRead()) { resolve({ ok: false, reason: 'forbidden' }); return; }
      try {
        fb.F.getDoc(exclDocRef()).then(function (snap) {
          if (!snap || !snap.exists || !snap.exists()) { resolve({ ok: true, empty: true }); return; }
          var d = snap.data() || {};
          if (!Array.isArray(d.purchases) && !Array.isArray(d.payments)) { resolve({ ok: true, empty: true }); return; }
          var local = null; try { local = purchExclLoad(); } catch (e) { local = null; }
          /* v266: المقارنة بالنسخة الرقمية بس — وقت السيرفر للعرض البشري مش للحسم. */
          var remoteV = Number(d.version) || 0, localV = Number(local && local.version) || 0;
          if (remoteV && localV && remoteV <= localV) { resolve({ ok: true, skipped: 'local-newer' }); return; }
          if (!remoteV && local && localV) { resolve({ ok: true, skipped: 'local-newer' }); return; }
          var __remoteAt = String(d.updatedAt || d.at || '');
          var cfg = { at: __remoteAt || new Date().toISOString(), version: Number(d.version) || 0, purchases: d.purchases || [], payments: d.payments || [], seed: !!d.seed, cleared: !!d.cleared, fromCloud: true };
          try { __exclApplyingRemote = true; purchExclSave(cfg); } catch (e) { } finally { __exclApplyingRemote = false; }
          resolve({ ok: true, applied: true, count: (cfg.purchases.length + cfg.payments.length) });
        }).catch(function (e) { try { hsxLogErr('exclPull', e); } catch (e2) {} resolve({ ok: false, reason: 'read-failed', message: String(e && e.message || e) }); });
      } catch (e) { resolve({ ok: false, reason: 'read-failed', message: String(e && e.message || e) }); }
    });
  }
  function purchExclClear() {
    /* v266: المسح بيكتب نسخة جديدة (version+1) بحالة cleared — المستند نفسه مبيتمسحش
       عشان الأجهزة التانية ما ترجعش للقائمة المبدئية. */
    var __cur = null; try { __cur = purchExclLoad(); } catch (e) { __cur = null; }
    var __v = (Number(__cur && __cur.version) || 0) + 1;
    var empty = { at: new Date().toISOString(), version: __v, purchases: [], payments: [], cleared: true, seed: false };
    purchExclSave(empty);
    return empty;
  }
  function purchExclNumber(r) {
    var n = r && (r.number != null ? r.number : (r.num != null ? r.num : r.invoice_number));
    return String(n == null ? '' : n).trim();
  }
  function purchExclCode(r) {
    var c = r && (r.supplier_code != null ? r.supplier_code : (r.code != null ? r.code : r.party_code));
    return String(c == null ? '' : c).trim().replace(/^0+(?=\d)/, '');
  }
  /* هل الحركة دي مستبعدة؟ بيرجّع بند القائمة أو null. */
  function purchExclHit(r) {
    if (!r) return null;
    var cfg = null;
    try { cfg = purchExclLoad(); } catch (e) { return null; }
    var num = purchExclNumber(r), code = purchExclCode(r), date = purchExclDate(r.date || r.day || r.dt);
    /* الحركة ممكن تكون مشتريات (دائن) أو سداد/دفعة (مدين) — بناخد القيمة اللي فيها المبلغ. */
    /* v266: القيمة المطلقة — مستند مرتجع أو مبلغ سالب كان بيفوّت المطابقة. */
    var amtRaw = Math.abs(Number(r.creditor) || 0);
    if (!amtRaw) amtRaw = Math.abs(Number(r.debtor) || 0);
    if (!amtRaw) amtRaw = Math.abs(Number(r.total) || 0);
    var amt = Math.round(amtRaw * 100) / 100;
    var list = (cfg.purchases || []).concat(cfg.payments || []);
    for (var i = 0; i < list.length; i++) {
      var x = list[i]; if (!x) continue;
      if (x.number) { if (num && String(x.number).trim() === num) return x; continue; }
      /* v266: لو البند محدد بكود، الحركة لازم يكون فيها كود مطابق — قبل كده حركة
         بلا كود كانت بتتطابق بالتاريخ/المبلغ بس (مطابقة غلط). */
      if (x.code) {
        var xc = normCode(x.code);
        if (!code || xc !== code) continue;
      }
      if (x.date && date && purchExclDate(x.date) !== date) continue;
      if (x.date && !date) continue;
      /* v266: من غير رقم مستند، لازم نفس النوع كمان — عشان مرتجع بنفس مبلغ/تاريخ
         فاتورة شراء تانية مايتستبعدش معاها. */
      var __xType = String(x.type || x.kind || '');
      var __xSide = /سداد|دفع|تحصيل/.test(__xType) ? 'pay' : (/شراء|purchase|buy/i.test(__xType) ? 'buy' : '');
      var __rCred = Number(r.creditor) || 0, __rDeb = Number(r.debtor) || 0;
      var __rSide = (/سداد|دفع|تحصيل/.test(String(r.type || r.kind || r.statement || '')) || (!__rCred && __rDeb > 0)) ? 'pay' : 'buy';
      if (__xSide && __xSide !== __rSide) continue;
      if (x.amount != null && isFinite(Number(x.amount))) {
        var a = Math.round(Number(x.amount) * 100) / 100;
        if (Math.abs(a - amt) > 0.009) continue;
      }
      return x;
    }
    return null;
  }
  /* هل في بند مستبعد بيخص المورد ده؟ (قائمة صغيرة — مسح عادي) */
  function purchExclHasFor(code) {
    var c = normCode(code);
    if (!c) return false;
    try {
      var cfg = purchExclLoad();
      return (cfg.purchases || []).concat(cfg.payments || []).some(function (x) {
        return x && x.code && normCode(x.code) === c;
      });
    } catch (e) { return false; }
  }
  function purchExclStats() {
    var cfg = purchExclLoad();
    var rows = (cfg.purchases || []).concat(cfg.payments || []);
    var amount = 0;
    rows.forEach(function (x) { if (x && x.amount != null && isFinite(Number(x.amount))) amount += Number(x.amount); });
    var hits = 0, hitValue = 0;
    try {
      (invoices() || []).forEach(function (v) {
        if (!isPurchaseDocument(v) && !/^(?:سداد نقدي|دفعة|تحصيل)/.test(String(v && (v.type || v.statement) || '').trim())) return;
        var h = purchExclHit(v); if (!h) return;
        hits++; hitValue += Math.abs(Number(v.creditor != null ? v.creditor : v.total) || 0);
      });
    } catch (e) {}
    return { count: rows.length, purchases: (cfg.purchases || []).length, payments: (cfg.payments || []).length, amount: Math.round(amount * 100) / 100, hits: hits, hitValue: Math.round(hitValue * 100) / 100, seed: !!cfg.seed, at: cfg.at || '' };
  }
  /* بناء القائمة من ملف تصدير: رقم الفاتورة (اختياري) + الكود (اختياري) + المورد + المبلغ + التاريخ + السبب */
  function purchExclFromRows(rows, fileName) {
    if (!rows || rows.length < 2) return { ok: false, error: 'الملف فاضي أو مفيهوش صفوف.' };
    var hi = 0, best = 0;
    for (var i = 0; i < Math.min(rows.length, 30); i++) {
      var cells = (rows[i] || []).map(function (c) { return arNorm(c); });
      var score = ['رقم الفاتورة', 'الفاتورة', 'المورد', 'اسم المورد', 'المبلغ', 'التاريخ'].filter(function (h) { return cells.indexOf(arNorm(h)) !== -1; }).length;
      if (score > best) { best = score; hi = i; }
    }
    if (best < 2) return { ok: false, error: 'مفيش ترويسة واضحة (محتاج على الأقل: المورد + المبلغ أو التاريخ).' };
    var map = headerIndex(rows.slice(hi));
    var iNo = pick(map, ['رقم الفاتورة', 'الفاتورة', 'number', 'no']);
    var iCode = pick(map, ['الكود', 'كود', 'code', 'كود المورد']);
    var iSup = pick(map, ['المورد', 'اسم المورد', 'supplier']);
    var iAmt = pick(map, ['المبلغ', 'القيمة', 'amount', 'الرصيد']);
    var iDate = pick(map, ['التاريخ', 'date']);
    var iWhy = pick(map, ['السبب', 'سبب الاستبعاد', 'reason', 'ملاحظات']);
    if (iSup < 0 && iCode < 0) return { ok: false, error: 'ناقص عمود «المورد» أو «الكود» — مش عارف البند لمين.' };
    if (iAmt < 0 && iDate < 0) return { ok: false, error: 'ناقص عمود «المبلغ» و«التاريخ» — مفيش حاجة تتعرف بيها الحركة.' };
    var out = { at: new Date().toISOString(), source: String(fileName || ''), purchases: [], payments: [] };
    rows.slice(hi + 1).forEach(function (r) {
      if (!r || !r.length) return;
      var cell = function (i) { return i >= 0 && r[i] != null ? String(r[i]).trim() : ''; };
      var num = cell(iNo), code = cell(iCode), sup = cell(iSup), amt = cell(iAmt), dt = cell(iDate), why = cell(iWhy);
      if (!num && !code && !sup) return;
      /* الأسماء مش بتتخزن في القائمة — كود ورقم ومبلغ وتاريخ وسبب بس. */
      var item = { number: num || '', code: code, date: purchExclDate(dt) || dt, reason: why || 'مستبعد حسب قائمة المالك' };
      if (amt !== '' && isFinite(Number(String(amt).replace(/[,\s]/g, '')))) item.amount = Math.round(Number(String(amt).replace(/[,\s]/g, '')) * 100) / 100;
      if (num) out.purchases.push(item); else out.payments.push(item);
    });
    if (!out.purchases.length && !out.payments.length) return { ok: false, error: 'الملف مقروء بس مفيش بنود صالحة فيه.' };
    return { ok: true, list: out };
  }
  root.HSX_PURCH_EXCL = { load: purchExclLoad, push: exclPush, pull: exclPull, sanitize: exclSanitize, canRead: exclCanRead, canWrite: exclCanWrite, merge: exclMergeWrite, limits: exclLimits,  save: purchExclSave, clear: purchExclClear, hit: purchExclHit, hasFor: purchExclHasFor, stats: purchExclStats, fromRows: purchExclFromRows, seed: PURCH_EXCL_SEED, KEY: PURCH_EXCL_KEY };

  function exclLoad() { try { return JSON.parse(localStorage.getItem(EXCL_KEY) || 'null'); } catch (e) { return null; } }
  function exclSave(x) { try { localStorage.setItem(EXCL_KEY, JSON.stringify(x)); } catch (e) { hsxLogErr('exclSave', e); } }
  function exclBuild(d) {
    d = d || {};
    var ex = d.ext || {}, out = { sales: [], pay: {}, payKeys: [], at: new Date().toISOString(), src: {} };
    function srcRows(id) { try { return (root.HSX._srcGet().rows || {})[id] || []; } catch (e) { return []; } }
    function dd(x) { return String(x == null ? '' : x).replace(/\//g, '-').slice(0, 10); }
    function mm(x) { return Math.round((Number(x) || 0) * 100) / 100; }
    var S = ex.sale_invoices || [];
    /* 1) فواتير البيع اللي في النسخة ومش في تقرير المبيعات = ممسوحة. */
    var sf = srcRows('sales');
    if (S.length && sf.length) {
      var fset = {};
      sf.forEach(function (r) { var k = String(r.number == null ? '' : r.number).trim(); if (k) fset[k] = 1; });
      S.forEach(function (s) {
        if (String(s.type == null ? '' : s.type) !== 'sale') return;
        var k = String(s.number == null ? '' : s.number).trim();
        if (k && !fset[k] && out.sales.indexOf(k) < 0) out.sales.push(k);
      });
      out.src.sales = sf.length;
    }
    /* 2) سطور الدفعات اللي في النسخة ومش في تقرير الدفعات = مستبعدة (بالمبلغ والتاريخ). */
    var pf = srcRows('payments');
    if (S.length && pf.length) {
      var fpay = {};
      pf.forEach(function (r) { var k = dd(r.date) + '|' + mm(r.amount); fpay[k] = (fpay[k] || 0) + 1; });
      var seen = {};
      S.forEach(function (s) {
        var cr = mm(s.creditor);
        if (cr <= 0) return;
        var k = dd(s.date) + '|' + cr;
        seen[k] = (seen[k] || 0) + 1;
        if (seen[k] > (fpay[k] || 0)) {
          out.pay[k] = (out.pay[k] || 0) + 1;
          var pk2 = dd(s.date) + '|' + cr + '|' + String(s.customer_code == null ? '' : s.customer_code).trim();
          if (out.payKeys.indexOf(pk2) < 0) out.payKeys.push(pk2);
        }
      });
      out.src.pay = pf.length;
    }
    if (!out.sales.length && !Object.keys(out.pay).length) return null;
    return out;
  }
  /* ===== قواعد الحساب من الباك — مصدر واحد لكل رقم =====
     كل رقم ليه قاعدة مكتوبة، ومصدره جدول جوه النسخة، مش ملف مرفوع.
     الملفات بتقول «إيه الصح» بس: مين فاتورة ممسوحة · رصيد العميل · كمية الصنف. */
  function bakLedger(d, saleFileNums, excl) {
    d = d || {};
    var ex = d.ext || {};
    function n(x) { var v = Number(x); return isFinite(v) ? v : 0; }
    function r2(x) { return Math.round(x * 100) / 100; }
    function num(x) { return String(x == null ? '' : x).trim(); }
    function dd(x) { return String(x == null ? '' : x).replace(/\//g, '-').slice(0, 10); }
    var out = { sales: 0, salesN: 0, paid: 0, payments: 0, paymentsN: 0, purchases: 0, purchasesN: 0, custBal: {}, link: null, excluded: 0, source: '' };
    var xSales = {}, xPay = {}, xPayDateAmt = {};
    /* v201: مفيش قائمة مستبعدين مكتوبة ومفيش ملف إعدادات. القاعدة بتتحسب وقت التشغيل:
       أي فاتورة بيع في الباك مش موجودة في ملف المبيعات اللي اترفع = مستبعدة.
       (لو ملف المبيعات لسه ما اترفعش: مفيش استبعاد — كل فواتير الباك بتتحسب.) */
    var __effExcl = null;
    if (__effExcl) {
      (__effExcl.sales || []).forEach(function (k) { xSales[String(k)] = 1; });
      /* v186: ممنوع استبعاد دفعات مشتقة من ملف الدفعات — صفوف الملف موجودة كلها في الباك،
         فالتصفية بالعدد كانت بتشيل صفوف حقيقية بدل ما تطابق الملف.
         الاستبعاد الوحيد للدفعات هو الـ18 إيصال اللي مش في الملف (EXCL_PAY_IDS/KEYS)،
         والـ70 دفعة على فواتير بتتحكم من مدفوع الفاتورة في ملف المبيعات. */
    }
    EXCL_PAY_KEYS.forEach(function (k) { xPay[k] = 1; });
    EXCL_PAY_IDS.forEach(function (id) { xPay['id:' + id] = 1; });
    var __sfm = {}, __pfm = {};
    try { __sfm = (typeof salesFileMap === 'function') ? salesFileMap() : {}; } catch (e) { __sfm = {}; }
    var __sfmReady = false;
    try { __sfmReady = Object.keys(__sfm).length > 0; } catch (eSfm) { __sfmReady = false; }
    try { __pfm = (typeof purchFileMap === 'function') ? purchFileMap() : {}; } catch (e) { __pfm = {}; }
    /* v242: ملف الدفعات من حساباتي هو المرجع لسطور السداد النقدي — نفس قاعدة ملف المبيعات.
       أي سداد نقدي في الباك مش موجود في ملف الدفعات = مستبعد (مش في حساباتي).
       المطابقة بثلاثة مفاتيح: التاريخ + المبلغ + اسم العميل، وبعدّاد لأن نفس السداد ممكن يتكرر. */
    var __pm = {}, __pmReady = false;
    var __pmNm = function (x) { return String(x == null ? '' : x).replace(/\s+/g, ' ').trim(); };
    var __custName = {};
    try {
      ((d && d.customers) || []).forEach(function (c) { if (c) __custName[normCode(c.code)] = __pmNm(c.name); });
      var __payRows = (typeof srcFileRows === 'function') ? (srcFileRows('pay') || []) : [];
      __payRows.forEach(function (r) {
        if (!r) return;
        var amt = Number(r.amount); if (!isFinite(amt)) return;
        var k = normDate(r.date) + '|' + r2(amt) + '|' + __pmNm(r.customer);
        __pm[k] = (__pm[k] || 0) + 1;
      });
      __pmReady = __payRows.length > 0;
    } catch (ePM) { __pmReady = false; __pm = {}; }
    var xLine = {}, xItem = {};
    EXCL_BUY_LINES.forEach(function (p2) { xLine[p2[0] + '|' + p2[1]] = 1; });
    EXCL_BUY_ITEMS.forEach(function (k) { xItem[k] = 1; });

    /* ===== توحيد المصدر: ext (الاستخراج الخام) أو d.invoices (المستندات المحفوظة) ===== */
    var salesDocs = [], buyDocs = [], buyLines = [];
    var S = ex.sale_invoices, B = ex.buy_invoices;
    if (S && S.length) {
      out.source = 'ext';
      S.forEach(function (s) {
        if (!s) return;
        var ty = String(s.type || s.type_label || '').trim().toLowerCase();
        var isCash = isCashRow(s), isRet = isReturnDoc(s);
        var k = (s.is_opening_row || String(s.statement || '').trim() === 'رصيد سابق') ? 'opening'
          : (isCash ? 'cash' : (isRet ? 'saleback' : ((ty === 'sale' || /^فاتورة\s+بيع(?:\s+رقم\s+\d+)?$/.test(ty)) ? 'sale' : 'other')));
        salesDocs.push({ kind: k, num: num(s.number), date: dd(s.date), cust: num(s.customer_code), total: n(s.total), disc: n(s.discount), creditor: n(s.creditor), debtor: n(s.debtor), id: s.id });
      });
      var heads = {};
      (B || []).forEach(function (b) {
        if (!b) return;
        if (!isPurchaseDocument(b)) return;
        /* v266: نفس استبعاد قائمة المالك لازم يتطبق على مسار الباك الخام كمان —
           قبل كده كان في فرع d.invoices بس، فأرصدة الموردين وإجمالي المشتريات
           كانوا بيختلفوا حسب مسار التحميل. */
        try { if (root.HSX_PURCH_EXCL && root.HSX_PURCH_EXCL.hit(b)) return; } catch (eX) {}
        var k = num(b.number);
        heads[k] = 1;
        buyDocs.push({ num: k, total: n(b.total), disc: n(b.discount) });
      });
      var Lb = ((ex.invoice_lines || {}).buy) || [];
      Lb.forEach(function (l) {
        if (!l) return;
        var k = num(l.number);
        if (!heads[k]) return;
        buyLines.push({ num: k, item: num(l.item_code), total: n(l.total) });
      });
    } else {
      out.source = 'invoices';
      var invs = d.invoices || [];
      invs.forEach(function (v) {
        if (!v) return;
        var kind = String(v.kind || 'sale');
        var no = num(v.number);
        if (kind === 'purchase') {
          /* v266: البند المستبعد (قائمة المالك) مش بيدخل إجمالي المشتريات ولا أرصدة الموردين. */
          try { if (root.HSX_PURCH_EXCL && root.HSX_PURCH_EXCL.hit(v)) return; } catch (eX) {}
          buyDocs.push({ num: no, total: n(v.total), disc: n(v.discount) });
          (v.lines || []).forEach(function (l) { if (l) buyLines.push({ num: no, item: num(l.item_code), total: n(l.total != null ? l.total : (n(l.qty) * n(l.price))) }); });
          return;
        }
        var k2 = (v.is_opening_row || no === 'رصيد سابق') ? 'opening'
          : (no === 'سداد نقدي' ? 'cash' : (kind === 'saleback' ? 'saleback' : 'sale'));
        salesDocs.push({ kind: k2, num: no, date: dd(v.date), cust: num(v.customer_code), total: n(v.total), disc: n(v.discount), creditor: n(v.creditor), debtor: n(v.debtor), id: null });
      });
    }

    /* ===== الحساب ===== */
    /* v174 — قرار المالك «زي حساباتي بالظبط»: ممنوع استبعاد أي مستند بسبب إن تاريخه
       بعد يوم النسخة. القوائم المحفوظة (EXCL_*) فيها بنود مستبعدة لسبب التاريخ بس،
       فالقاعدة بتتطبق هنا مرة واحدة: أي مستند بعد يوم النسخة بيتحسب حتى لو رقمه
       في قائمة استبعاد. تاريخ غير صالح مش «مستقبلي» فمش داخل هنا. */
    var __day = '';
    try { __day = refDay(); } catch (eD) { __day = ''; }
    function __isAfterSnapshot(dt) { return !!(__day && dt && dt > __day); }
    var futureCounted = 0, __paidFuture = 0, __paidFutureN = 0;
    var cash = 0, cashN = 0, sb = 0, sbN = 0, deletedN = 0, deletedVal = 0, bal = {};
    var bakOnlySalesN = 0, bakOnlySalesValue = 0, bakOnlySaleSeen = {};
    var bakOnlyPaymentsN = 0, bakOnlyPaymentsValue = 0;
    /* v266: كود الافتتاحي يتوحّد زي أي كود (أرقام عربي · '.0') — قبل كده كان
       خام فمابيتطابقش مع كود العميل. */
    (d.openings || []).forEach(function (o) { var k = normCode(o && o.customer_code != null ? o.customer_code : ''); if (k) bal[k] = (bal[k] || 0) + Number(o.amount || 0); });
    salesDocs.forEach(function (s) {
      if (s.kind === 'opening') return;
      var __deadSale = false, __deadCash = false;
      /* v266: رصيد العميل مايتلوّثش بفاتورة مستبعدة بملف المبيعات — التجميع
         للبيع بقى بعد فحص الاستبعاد (كان قبله، فالفواتير الممسوحة كانت لسه
         بتزود الرصيد). باقي الأنواع زي ما هي بالحرف. */
      if (s.cust && s.kind !== 'sale') bal[s.cust] = (bal[s.cust] || 0) + (s.debtor - s.creditor);
      if (s.kind === 'opening' || s.kind === 'other') return;
      if (s.kind === 'cash') {
        var key = s.date + '|' + r2(s.creditor) + '|' + s.cust;
        var daKey = s.date + '|' + r2(s.creditor);
        var __futPay = __isAfterSnapshot(s.date);
        if (__futPay) futureCounted++;
        cash += s.creditor; if (s.creditor > 0) cashN++;
        return;
      }
      if (s.kind === 'saleback') { sb += s.creditor; if (s.creditor > 0) sbN++; return; }
      var __net = s.total - s.disc;
      var __fileSale = __sfm[docNoKey(s.num)] || null;
      if (__sfmReady && !__fileSale) {
        if (!bakOnlySaleSeen[s.num]) { bakOnlySaleSeen[s.num] = 1; bakOnlySalesN++; bakOnlySalesValue += __net; }
        return;
      }
      /* البيع المقبول بس هو اللي بيأثر على رصيد العميل. */
      if (s.cust && s.kind === 'sale') bal[s.cust] = (bal[s.cust] || 0) + (s.debtor - s.creditor);
      var __paid = __sfmReady ? Number(__fileSale.paid || 0) : s.creditor;
      if (!__sfmReady) { out.sales += __net; out.salesN++; out.paid += __paid; }
      out.liveRows = out.liveRows || [];
      out.liveRows.push({ num: s.num, date: s.date, cust: s.cust, total: r2(__sfmReady ? Number(__fileSale.total || 0) : __net), paid: r2(__paid), fromFile: !!__sfmReady });
      if (__paid > 0) out.paymentsN++;
      /* v197: مدفوع فواتير ما بعد يوم النسخة محسوب في «المدفوع على الفواتير» — ممنوع
         يتحسب تاني في شاشة الدفعات (منع ازدواج). */
      if (__paid > 0 && __isAfterSnapshot(s.date)) { __paidFuture += __paid; __paidFutureN++; }
    });
    if (__sfmReady) {
      out.sales = r2(Object.keys(__sfm).reduce(function (a,k) { return a + Number(__sfm[k].total || 0); },0));
      out.paid = r2(Object.keys(__sfm).reduce(function (a,k) { return a + Number(__sfm[k].paid || 0); },0));
      out.salesN = Object.keys(__sfm).length;
    }
    out.sales = r2(out.sales); out.paid = r2(out.paid);
    var vouchers = (d.sourcePayments || d.allPayments || d.payments || []).filter(function (p) { return p && !(p.supplier_code || p.supplierCode) && p.customer_code != null && isFinite(Number(p.amount)); });
    var payFileRows = (typeof srcFileRows === 'function') ? (srcFileRows('pay') || []) : [];
    if (__pmReady) {
      var bakPaymentTotal = vouchers.reduce(function (a,p) { return a + Number(p.amount); },0);
      var filePaymentTotal = payFileRows.reduce(function (a,p) { return a + (Number(p.amount) || 0); },0);
      bakOnlyPaymentsN = Math.max(0, vouchers.length - payFileRows.length);
      bakOnlyPaymentsValue = Math.max(0, r2(bakPaymentTotal - filePaymentTotal));
      out.payments = r2(filePaymentTotal);
      out.paymentsN = payFileRows.length;
    } else {
      out.payments = r2(vouchers.reduce(function (a,p) { return a + Number(p.amount); },0));
      out.paymentsN = vouchers.length;
    }
    out.bakOnlySalesN = bakOnlySalesN; out.bakOnlySalesValue = r2(bakOnlySalesValue);
    out.bakOnlyPaymentsN = bakOnlyPaymentsN; out.bakOnlyPaymentsValue = r2(bakOnlyPaymentsValue);
    out.paidFuture = r2(__paidFuture);
    Object.keys(bal).forEach(function (k) { out.custBal[k] = r2(bal[k]); });
    out.link = { deletedN: deletedN, deletedVal: r2(deletedVal) };
    out.futureCounted = futureCounted;   /* v174: مستندات بعد النسخة اتحسبت بالقاعدة */

    var pl = 0, plN = 0, skipped = 0;
    buyLines.forEach(function (l) { pl += l.total; plN++; });
    /* v181: ملف المشتريات هو أساس إجمالي المشتريات — الملف اللي المستخدم رفعه
       تقرير بأصناف وإجمالي عام (مفيش أرقام فواتير)، فبناخد إجماليه هو،
       والعدد يفضل عدد فواتير الشراء من الباك (مفيش فاتورة تختفي). */
    var __pRows = (typeof srcFileRows === 'function') ? (srcFileRows('purch') || []) : [];
    var __pFileTotal = 0;
    __pRows.forEach(function (r) { var v = Number(r && r.total); if (isFinite(v)) __pFileTotal += v; });
    /* v192: لو الصفوف لسه ما رجعتش من التخزين، الإجمالي المحفوظ مع حالة المصادر هو المرجع. */
    if (!__pRows.length) {
      try {
        var __pst = srcState();
        var __pt2 = Number((__pst.purch || {}).total);
        if (isFinite(__pt2) && __pt2 > 0) { __pFileTotal = __pt2; __pRows = [{ total: __pt2 }]; }
      } catch (ePST) {}
    }
    /* v196 (قرار المالك): المشتريات من الباك — ملف المشتريات مش مغذي للرقم. */
    if (buyLines.length) {
      /* v186: عدد فواتير الشراء = رؤوس فواتير الشراء، مش عدد السطور.
         وإجمالي المشتريات من غير ملف = مجموع الرؤوس — سطور الباك فيها سطور يتيمة،
         فمش مصدر موثوق للإجمالي. */
      var __bh = 0;
      buyDocs.forEach(function (b) { __bh += (b.total - b.disc); });
      out.purchases = r2(__bh);
      out.purchasesN = buyDocs.length;
      out.purchLineN = plN; out.purchLineTotal = r2(pl); out.purchExcluded = skipped;
    } else {
      var ph = 0, pn = 0;
      buyDocs.forEach(function (b) { ph += (b.total - b.disc); pn++; });
      out.purchases = r2(ph); out.purchasesN = pn;
    }
    return out;
  }
  function computeOnce(force) {
    try {
      if (root.__HSX_CACHE && !force) return root.__HSX_CACHE;
      var d = D() || {};
      if (!d || !(d.invoices || d.sourceInvoices || []).length) return null;
      var t0 = (root.performance && performance.now) ? performance.now() : Date.now();
      var inv = (d.sourceInvoices && d.sourceInvoices.length) ? d.sourceInvoices : (d.invoices || []);
      var day = refDay();
      function n(x) { var v = Number(x); return isFinite(v) ? v : 0; }
      function r2(x) { return Math.round(x * 100) / 100; }
      function isFuture(doc) { var dd = normDate(doc && doc.date); return !!(day && dd && dd > day); }
      /* سطور الشراء من الباك الخام (هي مرجع تقرير حساباتي) لو موجودة. */
      var rawPurchLines = null, rawPurchDiff = 0, rawPurchDocs = 0;
      try {
        var rawInv = (d._raw && d._raw.invoices) || null;
        if (rawInv && rawInv.length) {
          var pl = 0, pd = 0, pn = 0;
          /* أرقام فواتير شراء مكررة في الملف كانت بتخلي نفس الصف يتحسب مرتين أو
             يتسقط. بنعدّ المستند مرة واحدة لكل رقم، والسطور بترتيبها. */
          var seenPurch = {}, dupPurch = 0;
          rawInv.forEach(function (doc) {
            if (!doc || String(doc.kind) !== 'purchase' || isReturnDoc(doc)) return;
            var pnum = String(doc.number == null ? '' : doc.number).trim();
            if (pnum) { if (seenPurch[pnum]) { dupPurch++; return; } seenPurch[pnum] = 1; }
            var ls = doc.lines || [], ls2 = 0, used = false;
            ls.forEach(function (l) { var v = n(l.total); if (!v && n(l.qty) && n(l.price)) v = n(l.qty) * n(l.price); if (v) { ls2 += v; used = true; } });
            if (!used) return;
            pl += ls2; pd++; var dv = n(doc.total) - ls2; if (Math.abs(dv) > 0.5) { rawPurchDiff += dv; pn++; }
          });
          try { if (dupPurch) d.meta = Object.assign({}, d.meta, { purchase_duplicate_numbers: dupPurch }); } catch (e) {}
          if (pd) { rawPurchLines = r2(pl); rawPurchDiff = r2(rawPurchDiff); rawPurchDocs = pn; }
        }
      } catch (e) {}
      var cust = {}, sup = {};
      var tot = { sales: 0, returns: 0, purchases: 0, purchReturns: 0, payments: 0, future: 0, futureDocs: 0 };
      /* جدول فواتير الشراء فيه 4 أنواع، النوع مكتوب في عمود statement:
         «فاتورة مرتجع شراء رقم …» ثم «فاتورة شراء رقم …» ثم «سداد نقدي» ثم «رصيد سابق».
         الاختبار بالترتيب ده مهم: نص المرتجع فيه كلمة «شراء» برضه. */
      var buyTyped = null;
      try {
        var bex = (d.ext && (d.ext.buy_invoices || d.ext.buyInvoices)) || null;
        if (Array.isArray(bex) && bex.length) {
          var bP = 0, bR = 0, bPay = 0, bOpen = 0, nP = 0, nR = 0, nPay = 0, nOpen = 0;
          bex.forEach(function (b) {
            if (!b) return;
            var net = n(b.total) - n(b.discount);
            if (isPurchaseReturn(b)) { bR += Math.abs(net); nR++; }
            else if (isPurchaseDocument(b)) { bP += net; nP++; }
            else if (isCashRow(b)) { bPay += n(b.debtor) || Math.abs(net); nPay++; }
            else if (isOpeningRow(b)) { bOpen += n(b.creditor) || Math.abs(net); nOpen++; }
          });
          buyTyped = { purchases: r2(bP), returns: r2(bR), paid: r2(bPay), opening: r2(bOpen), nP: nP, nR: nR, nPay: nPay, nOpen: nOpen };
        }
      } catch (e) {}
      /* أرقام فواتير البيع من ملف المبيعات (لو مرفوع): الفواتير اللي مش في الملف
         مش بتتحسب — دي اللي بتصطاد الفواتير القديمة/الممسوحة اللي ملهاش أثر. */
      var saleFileNums = null;
      try {
        var sfRows = (typeof srcFileRows === 'function') ? (srcFileRows('sales') || []) : [];
        if (sfRows.length) {
          var sfn = {};
          sfRows.forEach(function (r) { var q = String((r && r.number) || '').trim(); if (q) sfn[q] = 1; });
          if (Object.keys(sfn).length) saleFileNums = sfn;
          if (saleFileNums) {
            var fTot = 0, fPaid = 0;
            sfRows.forEach(function (r) { fTot += n(r.total); fPaid += n(r.paid); });
            tot.sales = fTot; tot.paidInvoices = r2(fPaid);
          }
        }
      } catch (e) {}
      tot.salesExcluded = 0; tot.salesExcludedValue = 0;
      inv.forEach(function (doc) {
        if (!doc) return;
        var k = String(doc.kind || '');
        /* مستندات بعد آخر يوم في النسخة: بنعدها للمعلومة، وبتتحسب في الرصيد
           لأن كشف الحساب (المرجع) بيحسبها. */
        if (isFuture(doc)) { tot.futureDocs++; tot.future += Math.abs(n(doc.total)); }
        var ck = String(doc.customer_code == null ? '' : doc.customer_code).trim();
        var net = n(doc.debtor) - n(doc.creditor);
        /* رصيد العميل = مجموع (مدين − دائن) على كل مستنداته — نفس حساب كشف الحساب.
           الدفعات مسجلة جوه «دائن» المستند، فمش بنطرحها تاني. */
        if (ck) cust[ck] = (cust[ck] || 0) + net;
        if (isOpeningRow(doc)) return;
        if (k === 'sale') {
          /* شبكة أمان: فاتورة البيع بتتحسب بس لو ليها سطور أصناف، ومجموع سطورها
             يساوي رأسها، وتاريخها مش بعد نهاية التقرير. وكمان — لو ملف المبيعات
             مرفوع — لازم رقمها يكون موجود في الملف. */
          var sv = n(doc.total), sd = n(doc.discount);
          var lsA = doc.lines || [], lsumA = 0, hasLA = false;
          lsA.forEach(function (l) { var v = n(l.total); if (!v && n(l.qty) && n(l.price)) v = n(l.qty) * n(l.price); if (v) { lsumA += v; hasLA = true; } });
          /* v174: التاريخ مش شرط للاحتساب — أي فاتورة بتاريخ صالح بتتحسب. */
          var dateOkA = true;
          var lineOkA = hasLA && Math.abs(lsumA - (sv - sd)) <= 0.5;
          var inFileA = saleFileNums ? !!saleFileNums[String(doc.number == null ? '' : doc.number).trim()] : true;
          /* لو ملف المبيعات مرفوع، المبيعات والمدفوع بيتاخدوا من الملف نفسه
             (اللي بيعرضه تقرير حساباتي) — مش من الباك، لأن الباك فيه فواتير
             قديمة/ممسوحة مش ظاهرة في التقرير. */
          if (saleFileNums) { tot.salesFromFileDocs = (tot.salesFromFileDocs || 0) + 1; return; }
          if (!dateOkA || !lineOkA) {
            tot.salesExcluded++; tot.salesExcludedValue = r2(tot.salesExcludedValue + sv - sd);
            if (ck) cust[ck] = (cust[ck] || 0) - net;
            return;
          }
          tot.sales += sv - sd;
          tot.paidInvoices = r2((tot.paidInvoices || 0) + n(doc.creditor));
          return;
        }
        if (k === 'saleback') { tot.returns += Math.abs(n(doc.total) - n(doc.discount)); return; }
        if (k === 'purchase') {
          /* جدول فواتير الشراء فيه 4 أنواع مكتوبة في statement:
             «فاتورة شراء رقم» (المشتريات) · «فاتورة مرتجع شراء رقم» (مرتجع) ·
             «سداد نقدي» و«رصيد سابق» (مش فواتير، مايدخلوش عدّ ولا مبلغ). */
          /* نوع المستند مكتوب في رقم المستند نفسه (مفيش حقل statement في الباك):
             «فاتورة شراء رقم …» / «فاتورة مرتجع شراء رقم …» / «سداد نقدي» / «رصيد سابق». */
          var pIsRet = isPurchaseReturn(doc);
          var pIsInv = isPurchaseDocument(doc);
          if (!pIsInv) {
            if (pIsRet) tot.purchReturns += Math.abs(n(doc.total) - n(doc.discount));
            if (ck) sup[ck] = (sup[ck] || 0) - net;
            return;
          }
          if (isReturnDoc(doc)) tot.purchReturns += Math.abs(n(doc.total) - n(doc.discount));
          else {
            /* المشتريات من رأس المستند (total − discount). سطور الشراء في الملف
               مش موثوقة: مجموعها أعلى من الرؤوس بملايين، وفيه فواتير بلا سطور.
               فرق الرأس عن السطور بيتسجل في «فحص البيانات» بس. */
            var headNet = n(doc.total) - n(doc.discount);
            tot.purchases += headNet;
            var ls2 = doc.lines || [], lsum2 = 0, lused2 = false;
            ls2.forEach(function (l) { var v = n(l.total); if (!v && n(l.qty) && n(l.price)) v = n(l.qty) * n(l.price); if (v) { lsum2 += v; lused2 = true; } });
            if (lused2) {
              var dv2 = Math.round((headNet - lsum2) * 100) / 100;
              if (Math.abs(dv2) > 0.5) { tot.headLineDiff = (tot.headLineDiff || 0) + dv2; tot.headLineDocs = (tot.headLineDocs || 0) + 1; }
            }
          }
          if (ck) sup[ck] = (sup[ck] || 0) - net;
        }
      });
      /* ملف الدفعات (لو مرفوع) هو مصدر إجمالي الدفعات. */
      try {
        var payRowsF = (typeof srcFileRows === 'function') ? (srcFileRows('payments') || []) : [];
        if (payRowsF.length) {
          var pSum = 0;
          payRowsF.forEach(function (x) { pSum += n(x.amount); });
          if (pSum) { tot.paymentsFromFile = r2(pSum); }
        }
      } catch (e) {}
      /* ملف المشتريات (لو مرفوع) هو مصدر إجمالي المشتريات. */
      try {
        var puRowsF = (typeof srcFileRows === 'function') ? (srcFileRows('purch') || []) : [];
        if (puRowsF.length) {
          var puSum = 0, puN = 0;
          puRowsF.forEach(function (x) { var v = n(x.total); if (v) { puSum += v; puN++; } });
          if (puN) { tot.purchasesFromFile = r2(puSum); tot.purchasesFromFileN = puN; }
        }
      } catch (e) {}
      /* كل الدفعات اللي تاريخها صالح — بما فيها اللي بعد آخر يوم في النسخة،
         لأن المستندات اللي بعد النسخة بتتحسب في الرصيد برضه. الدفعات اللي
         تاريخها مش صالح ما بتتحسبش. */
      (d.sourcePayments || d.payments || []).forEach(function (p) {
        if (!p) return;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.date || ''))) return;
        tot.payments += n(p.amount);   /* للمجاميع بس — مش بيتخصم من رصيد العميل */
      });
      /* ===== الباك هو المصدر لكل رقم (قواعد bakLedger) ===== */
      var L = null, EX = null;
      try { var builtX = exclBuild(d); if (builtX) { exclSave(builtX); EX = builtX; } else { EX = exclLoad(); } } catch (eX) { EX = null; }
      try { L = bakLedger(d, saleFileNums, EX); } catch (eL) { L = null; }
      if (L && L.salesN) { tot.sales = L.sales; tot.paidInvoices = L.paid; }
      if (L && L.paymentsN) tot.payments = L.payments;
      if (L && L.purchasesN) tot.purchases = L.purchases;
      /* تطبيق الأرصدة على البطاقات: الحركة هي المرجع، والعميل اللي ملوش مستندات رصيده صفر. */
      var changed = 0, diffs = [];
      var noDocBal = 0;
      (d.customers || []).forEach(function (c) {
        var ck = String(c.code == null ? '' : c.code).trim();
        var led = (L && L.custBal && (ck in L.custBal)) ? L.custBal[ck] : (ck in cust ? cust[ck] : 0);
        var was = n(c.balance), now = r2(led);
        if (!(ck in cust) && Math.abs(was) > 0.005) noDocBal += was;
        if (Math.abs(was - now) > 0.5) { changed++; if (diffs.length < 200) diffs.push({ code: ck, name: c.name, card: was, ledger: now, diff: r2(now - was) }); }
        c.balance = now;
        /* نفس الرقم اللي الشاشة بتعرضه، متاح لأي واجهة تانية (تصدير/مساعد). */
        c.balance_ledger = now;
        c.balance_source = 'bak';
      });
      tot.custNoDocBal = r2(noDocBal);
      try { applyDebtsBalances(); } catch (eDebt) {}
      /* مشتريات/مدفوع المورد من بيانات الموردين في الباك (لو موجودة) — بتتحفظ مع النسخة. */
      var supExt = ((d.ext || {}).suppliers) || [];
      if (supExt.length) {
        var byCode = {};
        supExt.forEach(function (z) { byCode[String(z.code == null ? '' : z.code).trim()] = z; });
        (d.suppliers || []).forEach(function (x) {
          var k2 = String(x.code == null ? '' : x.code).trim(), z = byCode[k2];
          if (!z) return;
          if (x.purchases == null) x.purchases = n(z.purchases);
          if (x.paid == null) x.paid = n(z.paid);
        });
      }
      (d.suppliers || []).forEach(function (x) {
        var sk = String(x.code == null ? '' : x.code).trim();
        if (!(sk in sup)) return;
        var was = n(x.balance), now = r2(sup[sk]);
        if (Math.abs(was - now) > 0.5) { changed++; if (diffs.length < 200) diffs.push({ code: sk, name: x.name, card: was, ledger: now, diff: r2(now - was), kind: 'supplier' }); }
        x.balance = now;
      });
      /* ملف المديونيات للمطابقة فقط؛ لا يغيّر أرصدة الباك المعروضة. */
      /* البيانات اتغيرت (أرصدة مصححة) — لازم لقطة الشاشات تتلغي. */
      try { if (root.HSX_SNAP_RESET) root.HSX_SNAP_RESET(); } catch (e) {}
      var t1 = (root.performance && performance.now) ? performance.now() : Date.now();
      root.__HSX_CACHE = {
        at: Date.now(), day: day, ms: Math.round(t1 - t0),
        /* المشتريات من رؤوس المستندات (total − discount) — سطور الشراء في الملف
           مش موثوقة (مجموعها أعلى من الرؤوس بملايين). */
        totals: { sales: r2(tot.sales), returns: r2(tot.returns), purchases: (L && L.purchases != null ? L.purchases : (tot.purchasesFromFile != null ? tot.purchasesFromFile : (buyTyped ? buyTyped.purchases : r2(tot.purchases)))), purchReturns: buyTyped ? buyTyped.returns : r2(tot.purchReturns), payments: (L && L.payments != null ? L.payments : (tot.paymentsFromFile != null ? tot.paymentsFromFile : r2(tot.payments))), purchasesFromFileN: tot.purchasesFromFileN || 0, purchasesFile: tot.purchasesFromFile != null ? tot.purchasesFromFile : null, paymentsFile: tot.paymentsFromFile != null ? tot.paymentsFromFile : null, paymentsN: (L && L.paymentsN != null) ? L.paymentsN : 0, purchasesN: (L && L.purchasesN != null) ? L.purchasesN : 0, salesN: (L && L.salesN != null) ? L.salesN : 0, custNoDocBal: tot.custNoDocBal || 0, link: L ? L.link : null, salesRows: (L && L.liveRows) ? L.liveRows : null, exclLive: L ? { sales: (L.link && L.link.deletedN) || 0, pay: L.excluded || 0, purch: L.purchExcluded || 0 } : null, excl: EX ? { sales: (EX.sales || []).length, pay: Object.keys(EX.pay || {}).reduce(function (a, k) { return a + (EX.pay[k] || 0); }, 0), at: EX.at || '' } : null, paidInvoices: r2(tot.paidInvoices || 0), bakOnlySalesN: L ? (L.bakOnlySalesN || 0) : 0, bakOnlySalesValue: L ? r2(L.bakOnlySalesValue || 0) : 0, bakOnlyPaymentsN: L ? (L.bakOnlyPaymentsN || 0) : 0, bakOnlyPaymentsValue: L ? r2(L.bakOnlyPaymentsValue || 0) : 0, salesExcluded: tot.salesExcluded || 0, salesExcludedValue: r2(tot.salesExcludedValue || 0), salesFromFile: !!saleFileNums, purchasesFromLines: rawPurchLines, buyTyped: buyTyped },
        headLineDiff: rawPurchLines != null ? rawPurchDiff : r2(tot.headLineDiff || 0),
        headLineDocs: rawPurchLines != null ? rawPurchDocs : (tot.headLineDocs || 0),
        future: { docs: tot.futureDocs, value: r2(tot.future) },
        custTotal: r2((d.customers || []).reduce(function (a, c) { var hasDebts = (typeof srcFileRows === 'function') && (srcFileRows('debts') || []).length; if (hasDebts && c.balance_source !== 'debts' && c.balance_source !== 'files_derived') return a; return a + n(c.balance); }, 0)),
        supTotal: r2((d.suppliers || []).reduce(function (a, x) { return a + n(x.balance); }, 0)),
        changed: changed, diffs: diffs
      };
      try { root.HSX_COMPUTE_LAST = root.__HSX_CACHE; } catch (e) {}
      return root.__HSX_CACHE;
    } catch (e) {
      try { console.error('computeOnce', e); } catch (x) {}
      return null;
    }
  }
  root.HSX_COMPUTE = { run: computeOnce, last: function () { return root.__HSX_CACHE || null; } };
  /* ===== طبقة الربط: 3 معادلات لازم تتوازن (عملاء · موردين · مخزون) ===== */
  function reconCompute() {
    var d = D() || {};
    var inv = (d.sourceInvoices && d.sourceInvoices.length) ? d.sourceInvoices : (d.invoices || []);
    function n0(x) { if (typeof x === 'string') x = x.replace(/[,\s]/g, ''); var v = Number(x); return isFinite(v) ? v : 0; }
    function r2(x) { return Math.round(x * 100) / 100; }
    /* العملاء: أول المدة + المبيعات − مرتجع البيع − الدفعات = صافي مديونية البطاقات */
    var cOpen = 0, cSales = 0, cSalesDocs = 0, cRet = 0, cRetDocs = 0, cPays = 0, cPayDisplay = null, cPayDocs = 0, cSupPay = 0;
    /* الخصم: بطاقات العملاء بتحسب الصافي بعد الخصم، فالمعادلة لازم تجمع الصافي
       كمان — وإلا تفضل فروق صغيرة مش مفهومة. بنفصل الخصم في سطر لوحده. */
    var cDiscSale = 0, cDiscRet = 0;
    (d.openings || []).forEach(function (o) { cOpen += n0(o.amount); });
    (inv || []).forEach(function (doc) {
      if (!doc) return;
      var k = String(doc.kind || '');
      if (isOpeningRow(doc) || isCashRow(doc)) return;
      if (isReturnDoc(doc) || k === 'saleback') {
        if (k === 'sale' || k === 'saleback' || k === 'return') {
          var rd = Math.abs(n0(doc.discount));
          cRet += Math.abs(n0(doc.total)) - rd; cDiscRet += rd; cRetDocs++;
        }
        return;
      }
      if (k === 'sale') {
        var sd = n0(doc.discount);
        cSales += n0(doc.total) - sd; cDiscSale += sd; cSalesDocs++;
      }
    });
    (d.payments || []).forEach(function (p) {
      if (!p) return;
      var hasSup = !!(p.supplier_code || p.supplierCode);
      var hasCust = p.customer_code != null && String(p.customer_code).trim() !== '';
      if (hasSup && !hasCust) { cSupPay += n0(p.amount); return; }
      cPays += n0(p.amount); cPayDocs++;
    });
    /* تفصيل لكل عميل: نفس المعادلة على بطاقته، عشان الفرق يبقى مفسّر بمستندات. */
    var byC = {};
    function slot(code) { var k = String(code == null ? '' : code).trim(); if (!byC[k]) byC[k] = { open: 0, sales: 0, ret: 0, pay: 0, salesDocs: 0, payDocs: 0 }; return byC[k]; }
    /* رصيد أول المدة من جدول .bak openings فقط. صفوف «رصيد سابق» تشخيص للفروق ولا تضاف. */
    (d.openings || []).forEach(function (o) {
      if (!o || o.customer_code == null || String(o.customer_code).trim() === '') return;
      slot(o.customer_code).open += n0(o.amount);
    });
    var _openingSource = (((d.ext || {}).sale_invoices || []).length ? (d.ext.sale_invoices || []) : (d.rawInvoices || d.sourceInvoices || []));
    var _openRowsByCode = {}, _tableOpenCodes = {};
    (d.openings || []).forEach(function (o) { if (o && o.customer_code != null) _tableOpenCodes[String(o.customer_code).trim()] = 1; });
    _openingSource.forEach(function (doc) {
      if (!doc || !(doc.is_opening_row || String(doc.statement || '').trim() === 'رصيد سابق')) return;
      var code = String(doc.customer_code == null ? '' : doc.customer_code).trim();
      if (!code) return;
      _openRowsByCode[code] = (_openRowsByCode[code] || 0) + n0(doc.debtor) - n0(doc.creditor);
    });
    var _custNames = {};
    (d.customers || []).forEach(function (c) { _custNames[String(c.code == null ? '' : c.code).trim()] = c.name || ''; });
    var _unregisteredOpenings = Object.keys(_openRowsByCode).filter(function (code) { return !_tableOpenCodes[code] && Math.abs(_openRowsByCode[code]) > 0.005; }).map(function (code) { return { code: code, name: _custNames[code] || ('عميل بكود ' + code), amount: r2(_openRowsByCode[code]) }; }).sort(function (a,b) { return a.name.localeCompare(b.name,'ar'); });
    (inv || []).forEach(function (doc) {
      if (!doc) return;
      var k = String(doc.kind || '');
      if (isOpeningRow(doc) || isCashRow(doc)) return;
      var e = slot(doc.customer_code);
      if (isReturnDoc(doc) || k === 'saleback') { if (k !== 'purchase' && k !== 'buyback') e.ret += Math.abs(n0(doc.total)); return; }
      if (k === 'sale') { e.sales += n0(doc.total) - n0(doc.discount); e.salesDocs++; }
    });
    (d.payments || []).forEach(function (p) {
      if (!p || p.supplier_code || p.supplierCode) return;
      var e = slot(p.customer_code); e.pay += n0(p.amount); e.payDocs++;
    });
    var cardBy = {};
    (d.customers || []).forEach(function (c) { cardBy[String(c.code == null ? '' : c.code).trim()] = n0(c.balance); });
    var custRows = [], custDiffCount = 0, custDiffSum = 0;
    Object.keys(byC).forEach(function (k) {
      var e = byC[k], lhs = r2(e.open + e.sales - e.ret - e.pay), rhs = r2(cardBy[k] == null ? 0 : cardBy[k]);
      var dv = r2(lhs - rhs);
      if (Math.abs(dv) > 0.5) { custDiffCount++; custDiffSum += dv; }
      custRows.push({ code: k, name: ((d.customers || []).filter(function (c) { return String(c.code) === k; })[0] || {}).name || '', lhs: lhs, rhs: rhs, diff: dv, docs: e.salesDocs + e.payDocs });
    });
    /* عملاء مالهمش أي حركة: بطاقتهم لازم تبقى صفر، ولو فيها رصيد يبقى فرق برضه.
       عشان «X من Y» يتحسب على كل عملاء المنصة، مش اللي عليهم حركة بس. */
    var cTotal = (d.customers || []).length || 0, cIdleDiff = 0;
    (d.customers || []).forEach(function (c) {
      var ck2 = String(c.code == null ? '' : c.code).trim();
      if (ck2 && !byC[ck2] && Math.abs(n0(c.balance)) > 0.5) cIdleDiff++;
    });
    custRows.sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); });
    cOpen = 0; Object.keys(byC).forEach(function (k) { cOpen += byC[k].open; });
    /* تشخيص: مدين/دائن بدل الإجمالي — الفرق ممكن يكون من الخصم. */
    var cDeb = 0, cCred = 0;
    var cOpenDocs = 0, cOpenDocsVal = 0, cCash = 0, cCashDocs = 0;
    (inv || []).forEach(function (doc) {
      if (!doc) return;
      var k = String(doc.kind || '');
      if (isOpeningRow(doc)) {
        /* سطر «رصيد سابق» مالوش total، لكن ممكن يكون فيه مدين/دائن — ده رصيد أول المدة. */
        var ov = n0(doc.debtor) - n0(doc.creditor);
        if (ov) { cOpenDocsVal += ov; cOpenDocs++; }
        return;
      }
      if (isCashRow(doc)) { if (k === 'sale') { cCash += n0(doc.total); cCashDocs++; } return; }
      if (isReturnDoc(doc) || k === 'saleback') { cCred += Math.abs(n0(doc.creditor) || n0(doc.total)); return; }
      if (k === 'sale') cDeb += n0(doc.debtor) || n0(doc.total);
    });
    /* الدفعات: نستخدم مجموع طبقة الحساب لو موجود (هو المرجع الموحد). */
    /* رقم الدفعات في المعادلة لازم ييجي من طبقة الحساب (نفس الرقم اللي كل الشاشات
       بتقراه)، مش من جمع محلي ممكن يختلف بسطر. لو الطبقة لسه ما اشتغلتش بنشغّلها. */
    try {
      if (root.HSX_COMPUTE && root.HSX_COMPUTE.run && (!root.HSX_COMPUTE.last || !root.HSX_COMPUTE.last())) root.HSX_COMPUTE.run();
      var cc = root.HSX_COMPUTE && root.HSX_COMPUTE.last();
      if (cc && cc.totals && cc.totals.payments != null) cPays = cc.totals.payments;
    } catch (e) {}
    var extCust = ((d.ext || {}).customers) || [];
    var sabq = {};
    extCust.forEach(function (c) {
      var k = String(c.customers_cod == null ? '' : c.customers_cod).trim();
      if (!k) return;
      sabq[k] = n0(c.customers_sabq);
    });
    var cLhs = r2(cOpen + cSales - cRet - cPays);
    var cRhs = r2((d.customers || []).reduce(function (a, c) { return a + n0(c.balance); }, 0));
    /* الموردين: أول المدة + المشتريات − مرتجع الشراء − المدفوع − الخصم = مستحق البطاقات */
    var sOpen = 0, sPurch = 0, sPaid = 0, sDisc = 0, sDocs = 0;
    var ext = d.ext || {};
    var sRows = ext.suppliers || [];
    if (sRows.length) {
      sRows.forEach(function (s) {
        sOpen += n0(s.opening); sPurch += n0(s.purchases); sPaid += n0(s.paid); sDisc += n0(s.discount); sDocs += n0(s.rows);
      });
    } else {
      (inv || []).forEach(function (doc) {
        if (!doc || String(doc.kind) !== 'purchase') return;
        if (isOpeningRow(doc)) { sOpen += n0(doc.total); return; }
        if (isReturnDoc(doc) || String(doc.kind) === 'buyback') { sPurch -= Math.abs(n0(doc.total)); return; }
        sPurch += n0(doc.total); sDocs++;
      });
      sPaid = cPays; cPayDisplay = cPays; cPays = 0;
    }
    if (cPayDisplay == null) cPayDisplay = cPays;
    var sLhs = r2(sOpen + sPurch - sPaid);
    var sRhs = r2((d.suppliers || []).reduce(function (a, s) { return a + n0(s.balance); }, 0));
    /* المخزون: مخزون أول المدة + الوارد − الصادر = قيمة البطاقات (كمية × تكلفة) */
    var iOpen = 0, iOpenItems = 0;
    (d.inventory_opening || []).forEach(function (o) { iOpen += n0(o.amount); iOpenItems++; });
    var iCard = 0, iCardItems = 0, iQty = 0;
    (d.items || []).forEach(function (it) {
      var q = n0(it.qty), c = n0(it.cost);
      if (q > 0 && c > 0) { iCard += q * c; iQty += q; iCardItems++; }
    });
    var stRows = [];
    try { stRows = stockRowsAll(); } catch (e) { stRows = []; }
    var iIn = 0, iOut = 0, iBal = 0;
    stRows.forEach(function (r) { iIn += n0(r.inQ); iOut += n0(r.outQ); iBal += n0(r.bal); });
    /* الوارد والصادر بالفلوس: (وارد − صادر) × تكلفة بطاقة الصنف — عشان تتقارن بقيمة المخزون. */
    var costBy = {};
    (d.items || []).forEach(function (it) { if (it.code != null) costBy[String(it.code).trim()] = n0(it.cost); });
    var iFlowVal = 0, iFlowRows = 0, iNoCost = 0;
    stRows.forEach(function (r) {
      var c = costBy[String(r.code || '').trim()];
      if (!(c > 0)) { iNoCost++; return; }
      iFlowVal += (n0(r.inQ) - n0(r.outQ)) * c; iFlowRows++;
    });
    return {
      customers: { open: r2(cOpen), sales: r2(cSales), salesDocs: cSalesDocs, returns: r2(cRet), returnDocs: cRetDocs,
        payments: r2(cPayDisplay), paymentDocs: cPayDocs, discSales: r2(cDiscSale), discReturns: r2(cDiscRet), lhs: cLhs, rhs: cRhs, diff: r2(cLhs - cRhs),
        diffCount: custDiffCount, diffSum: r2(custDiffSum), top: custRows.slice(0, 8), rows: custRows.length, total: cTotal, idleDiff: cIdleDiff,
        debtSum: r2(cDeb), credSum: r2(cCred), lhsDeb: r2(cOpen + cDeb - cCred - cPays), extCust: extCust.length, sabqKeys: Object.keys(sabq).length,
        openDocs: cOpenDocs, openDocsVal: r2(cOpenDocsVal), unregisteredOpeningCount: _unregisteredOpenings.length, unregisteredOpeningTotal: r2(_unregisteredOpenings.reduce(function (a,x) { return a+x.amount; },0)), unregisteredOpenings: _unregisteredOpenings, cashSales: r2(cCash), cashDocs: cCashDocs,
        lhsAll: r2(cOpen + cSales - cRet - cPays) },
      suppliers: { open: r2(sOpen), purchases: r2(sPurch), docs: sDocs, paid: r2(sPaid), discount: r2(sDisc),
        lhs: sLhs, rhs: sRhs, diff: r2(sLhs - sRhs) },
      inventory: { open: r2(iOpen), openItems: iOpenItems, card: r2(iCard), cardItems: iCardItems, qty: r2(iQty),
        fileIn: r2(iIn), fileOut: r2(iOut), fileBal: r2(iBal), hasFile: stRows.length > 0,
        flowValue: r2(iFlowVal), flowRows: iFlowRows, noCostRows: iNoCost,
        lhs: r2(iOpen + iFlowVal), rhs: r2(iCard),
        diff: stRows.length ? r2(iOpen + iFlowVal - iCard) : null }
    };
  }
  root.HSX_RECON = { compute: reconCompute };
  /* مصدر واحد للربح: كل الشاشات والمساعد بيقروا من هنا.
     HSBI_NET_PROFIT.calc القديم كان بيطلع رقم تاني بفرق ~21 مليون. */
  try {
    if (root.HSBI_NET_PROFIT) {
      root.HSBI_NET_PROFIT.calc = function () {
        var p = profitNumbers();
        return {
          /* المستخدم طلب مفيش ربح خالص: net/gross فاضيين، والمبيعات والتكلفة والمصروفات بتفضل أرقام مستقلة. */
          net: null, gross: null, cost: p.cost, sales: p.sales, expenses: p.expenses,
          noCost: p.noCostLines + p.unitDiff, noCostValue: Math.round((p.noCostValue + p.unitDiffValue) * 100) / 100,
          noCostQty: p.noCostLines + p.unitDiff, incompleteCost: p.incomplete,
          tier: p.incomplete ? 'est' : 'ok', source: 'hsx-profit'
        };
      };
      root.HSBI_NET_PROFIT.__hsxSingleSource = true;
    }
  } catch (e) {}

  /* ===================== شاشات: المبيعات · المشتريات · الدفعات · الأكثر مبيعًا ===================== */
  var LED_Q = { sales: '', purch: '', pay: '' }, LED_SORT = 'qty';
  function stockRowsAll() { return memoGet('stock', function () { return stockRowsAllRaw(); }); }
  /* v204: ذاكرة للأرقام والصفوف — التنقل بين الشاشات مايعيدش الحساب.
     المفتاح = بصمة البيانات (عدد الفواتير/العملاء/الأصناف/صفوف الملفات)،
     فلما ترفع ملف أو تحمّل نسخة جديدة البصمة بتتغير والذاكرة بتتصفّر لوحدها. */
  var __memo = { ver: '', store: {} };
  function dataVersion() {
    try {
      var d = D() || {};
      var s = '';
      try { var r = __srcRows || {}; s = Object.keys(r).map(function (k) { return k + (r[k] || []).length; }).join(','); } catch (e0) {}
      return (d.invoices || []).length + '/' + (d.customers || []).length + '/' + (d.items || []).length + '/' + ((d.meta && d.meta.day) || '') + '/' + s;
    } catch (e) { return 'x'; }
  }
  function memoGet(key, fn) {
    var ver = dataVersion();
    if (__memo.ver !== ver) { __memo.ver = ver; __memo.store = {}; }
    if (!(key in __memo.store)) { try { __memo.store[key] = fn(); } catch (e) { return fn(); } }
    var v = __memo.store[key];
    return Array.isArray(v) ? v.slice() : v;
  }
  function ledRows(kind) {
    var src = __srcRows || {}, out = [];
    var txt = function (v) { var t = String(v == null ? '' : v).trim(); return /^(nan|undefined|null|NaN)$/i.test(t) ? '' : t; };
    var dt = function (v) { var t = txt(v); if (!t) return ''; try { var d = dateOf(t); return d || t; } catch (e) { return t; } };
    if (kind === 'sales') {
      var sf0 = (src.sales || []);
      if (!sf0.length) {
        /* مفيش ملف مبيعات: الصفوف هي نفس صفوف الرقم بالحرف (من طبقة الحساب). */
        var __c0 = null; try { __c0 = root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last(); } catch (e0) { __c0 = null; }
        var __sr = (__c0 && __c0.totals && __c0.totals.salesRows) || null;
        if (__sr) {
          var nmS0 = {};
          ((D() || {}).customers || []).forEach(function (c) { nmS0[String(c.code == null ? '' : c.code).trim()] = c.name; });
          __sr.forEach(function (r0) {
            out.push({ number: txt(r0.num), date: dt(r0.date), party: nmS0[String(r0.cust == null ? '' : r0.cust).trim()] || '', who: '', total: r0.total, paid: r0.paid, rest: Math.round((r0.total - r0.paid) * 100) / 100 });
          });
          return out;
        }
        /* مفيش ملف مبيعات: الصفوف من النسخة، ناقص قائمة المستبعدين — نفس قاعدة الرقم. */
        var nmS = {}, seenS = {};
        ((D() || {}).customers || []).forEach(function (c) { nmS[String(c.code == null ? '' : c.code).trim()] = c.name; });
        (invoices() || []).forEach(function (v) {
          if (!v || String(v.kind || 'sale') !== 'sale') return;
          var no = txt(v.number);
          if (!no || no === 'سداد نقدي' || no === 'رصيد سابق') return;
          var __xsL = exclLoad(); if (EXCL_SALES.indexOf(no) >= 0 || (__xsL && (__xsL.sales || []).indexOf(no) >= 0)) return;
          if (seenS[no]) return;
          seenS[no] = 1;
          var t0 = (Number(v.total) || 0) - (Number(v.discount) || 0), p0 = Number(v.creditor) || 0;
          out.push({ number: no, date: dt(v.date), party: nmS[String(v.customer_code == null ? '' : v.customer_code).trim()] || v.customer_name || '', who: '', total: t0, paid: p0, rest: Math.round((t0 - p0) * 100) / 100 });
        });
        return out;
      }
      sf0.forEach(function (r) {
        var t = Number(r.total) || 0, p = Number(r.paid) || 0;
        out.push({ number: txt(r.number), date: dt(r.date), party: txt(r.customer), who: txt(r.seller),
          total: t, paid: p, rest: (r.remaining != null && r.remaining !== '' ? Number(r.remaining) : t - p) });
      });
    } else if (kind === 'purch') {
      /* المشتريات من رؤوس «فاتورة شراء» في النسخة — ملف المشتريات (لو مرفوع) بيبقى تفصيل إضافي بس. */
      var exB = (D() || {}).ext || {};
      var Bk = exB.buy_invoices || [];
      if (Bk.length) {
        Bk.forEach(function (b) {
          if (!b) return;
          if (!isPurchaseDocument(b)) return;
          out.push({ number: txt(b.number), date: dt(b.date), party: txt(b.supplier_name || b.supplier) || ('مورد بكود ' + txt(b.supplier_code)), who: '', total: (Number(b.total) || 0) - (Number(b.discount) || 0), qty: null, paid: null, rest: null });
        });
      } else {
      var nmByCode = {};
      ((D() || {}).items || []).forEach(function (it) { if (it && it.code != null) nmByCode[normCode(it.code)] = String(it.name || '').trim(); });
      (src.purch || []).forEach(function (r) {
        var code = txt(r.code);
        var nm = nmByCode[normCode(code)] || txt(r.item);
        if (!nm || /^[\d\-\s]*$/.test(nm)) nm = '';
        out.push({ number: code, date: '', party: nm || 'صنف بكود ' + (code || 'غير مسجل'), who: '', total: Number(r.total) || 0, qty: Number(r.qty) || 0, paid: null, rest: null });
      });
      }
    } else {
      var paymentData = D() || {};
      var filePayRows = (src.pay || []);
      var namesByCode = {};
      (paymentData.customers || []).forEach(function (c) { namesByCode[String(c.code == null ? '' : c.code).trim()] = c.name || ''; });
      if (filePayRows.length) {
        filePayRows.forEach(function (r) { out.push({ number: txt(r.number || r.invoice_number), date: dt(r.date), party: txt(r.customer), who: txt(r.note), total: Number(r.amount) || 0, paid: null, rest: null }); });
      } else {
        var paymentRows = paymentData.sourcePayments || paymentData.allPayments || paymentData.payments || [];
        paymentRows.forEach(function (r) {
          if (!r || r.customer_code == null || r.supplier_code || r.supplierCode || !isFinite(Number(r.amount))) return;
          var code = String(r.customer_code).trim();
          out.push({ number: txt(r.invoice_number || r.number), date: dt(r.date), party: txt(r.customer_name) || namesByCode[code] || ('عميل بكود ' + code), who: 'سند من الباك', total: Number(r.amount), paid: null, rest: null });
        });
      }
    }
    return out;
  }
  function srcPurchTotal() {
    var c = null; try { c = root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last(); } catch (e) { c = null; }
    if (c && c.totals && c.totals.purchases) return Math.round(Number(c.totals.purchases) * 100) / 100;
    var t = 0; (__srcRows.purch || []).forEach(function (r) { t += Number(r.total) || 0; }); return Math.round(t * 100) / 100;
  }
  function ledNeed(kind) {
    if (kind === 'sales') return (__srcRows.sales || []).length ? '' : 'ملف المبيعات مش مرفوع على الجهاز ده — ارفعه من «رفع نسخة» وهيظهر هنا على طول.';
    var exN = (D() || {}).ext || {};
    if (kind === 'purch') return ((__srcRows.purch || []).length || (exN.buy_invoices || []).length) ? '' : 'فواتير الشراء مش مقروءة من النسخة — ارفع النسخة من جديد.';
    return ((__srcRows.payments || []).length || (exN.sale_invoices || []).length) ? '' : 'الدفعات مش مقروءة من النسخة — ارفع النسخة من جديد.';
  }
  /* v170 (P3): الحد كان 400 صف ثابت بدون أي مؤشر — المستخدم مكانش يعرف إن فيه
     سجلات تانية. دلوقتي فيه عدّاد ظاهر وزرار «حمّل المزيد» بحد متزايد. */
  var LED_LIMIT = { sales: 400, purch: 400, pay: 400 };
  function ledLimit(kind) { return LED_LIMIT[kind] || 400; }
  function ledMore(kind, total) {
    var shownN = Math.min(total, ledLimit(kind));
    if (!total) return '';
    if (shownN >= total) return '<div class="hint">كل النتائج معروضة (' + total.toLocaleString('en-US') + ').</div>';
    return '<div class="note" style="white-space:normal;margin:8px 0">معروض <b>' + shownN.toLocaleString('en-US') + '</b> من <b>' + total.toLocaleString('en-US') + '</b> — فيه <b>' + (total - shownN).toLocaleString('en-US') + '</b> نتيجة كمان.</div>' +
      '<div class="chips" style="margin:0 0 8px"><button type="button" class="chip" id="ledMore">حمّل المزيد (' + Math.min(400, total - shownN) + ')</button></div>';
  }
  /* v170 (P2): طريق واضح للمرتجعات — كل مستند مرتجع بنوعيه وبيفتح بنفس الأوفرلاي. */
  var RET_Q = '';
  function retRows() {
    var out = [];
    (invoices() || []).forEach(function (v) {
      if (!v) return;
      var kd = String(v.kind || '');
      var isSaleRet = kd === 'saleback';
      var isBuyRet = kd === 'purchase' && isPurchaseReturn(v);
      if (!isSaleRet && !isBuyRet) return;
      var party = isSaleRet
        ? (String(v.customer_name || '').trim() || (customerRow(v.customer_code) || {}).name || 'عميل غير محدد')
        : (String(v.supplier_name || '').trim() || (supplierRow(v.supplier_code) || {}).name || 'مورد غير محدد');
      out.push({
        number: String(v.number == null ? '' : v.number), date: normDate(v.date) || '', party: party,
        type: isSaleRet ? 'مرتجع بيع' : 'مرتجع شراء', kind: isSaleRet ? 'saleback' : 'purchase',
        total: Math.round((num(v.total) - num(v.discount)) * 100) / 100, lines: (v.lines || []).length,
        partyCode: String(isSaleRet ? v.customer_code : v.supplier_code || '')
      });
    });
    out.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    return out;
  }
  function renderReturns() {
    var v = ensureView('view-returns-x');
    var __returnSourceMissing = sourceUnavailableReason('returns');
    if (__returnSourceMissing) { renderUnavailable(v, 'المرتجعات', 'returns', __returnSourceMissing, ['مرتجعات البيع', 'مرتجعات الشراء', 'سطور المرتجعات المربوطة'], 'بيانات المرتجعات'); return; }
    var all = retRows();
    var q = arNorm(String(RET_Q || '').slice(0, 80));
    var rows = all.filter(function (r) { return !q || arNorm(r.party + ' ' + r.number + ' ' + r.date + ' ' + r.type).indexOf(q) !== -1; });
    var sale = all.filter(function (r) { return r.kind === 'saleback'; });
    var buy = all.filter(function (r) { return r.kind === 'purchase'; });
    var sum = function (a) { return Math.round(a.reduce(function (t, r) { return t + r.total; }, 0) * 100) / 100; };
    var linesN = all.reduce(function (a, r) { return a + r.lines; }, 0);
    /* v171: عدّ سطور المرتجع بنفس قاعدة الربط في المستخرَج — مربوط / بلا مستند */
    var __linked = 0, __orphan = 0;
    try {
      var __L = (ext() && ext().invoice_lines) || {};
      var haveSale = {}, haveBuy = {};
      all.forEach(function (r) { if (r.kind === 'saleback') haveSale[r.number] = 1; else haveBuy[r.number] = 1; });
      (__L.returns || []).forEach(function (r) {
        if (!r) return;
        var k = String(r.num != null ? r.num : r.number).trim();
        var isBuy = isPurchaseReturn(r);
        if ((isBuy ? haveBuy : haveSale)[k]) __linked++; else __orphan++;
      });
    } catch (e) { __linked = linesN; __orphan = 0; }
    var body = rows.slice(0, 300).map(function (r) {
      return '<tr data-ret="' + esc(r.number) + '" data-ret-kind="' + esc(r.kind) + '" style="cursor:pointer">' +
        '<td>' + esc(r.number || 'غير متاح (رقم المستند غير مسجل)') + '</td><td>' + esc(r.date || 'غير متاح (التاريخ غير مسجل)') + '</td>' +
        '<td>' + esc(r.party) + (r.partyCode ? ' <span class="tag tag-mute">' + esc(r.partyCode) + '</span>' : '') + '</td>' +
        '<td>' + esc(r.type) + '</td><td class="n"><b>' + money(r.total) + '</b></td>' +
        '<td class="n">' + r.lines + '</td></tr>';
    }).join('');
    v.innerHTML = toolbar('المرتجعات', 'كل مستندات المرتجع (بيع وشراء) من النسخة · دوس على المستند تفتحه') +
      kpiRow([
        { label: 'مستندات مرتجع البيع · صافي (الإجمالي − الخصم)', value: String(sale.length), cls: 'kpi-v-big', sub: money(sum(sale)) },
        { label: 'مستندات مرتجع الشراء · صافي (الإجمالي − الخصم)', value: String(buy.length), cls: 'kpi-v-big', sub: money(sum(buy)) },
        { label: 'سطور المرتجعات المربوطة', value: __linked + ' من ' + (__linked + __orphan), sub: (__orphan ? (__orphan + ' سطر مستنده مش موجود في الملف') : 'كل السطور مربوطة') }
      ]) +
      '<div class="search"><input type="search" id="retQ" value="' + esc(RET_Q) + '" placeholder="ابحث برقم المستند أو اسم الطرف أو التاريخ..."></div>' +
      '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>المستند</th><th>التاريخ</th><th>الطرف</th><th>النوع</th><th>الإجمالي</th><th>سطور</th></tr></thead><tbody>' +
      (body || '<tr><td colspan="6" class="empty">مفيش مستندات مرتجع في النسخة.</td></tr>') + '</tbody></table></div>' +
      (rows.length > 300 ? '<div class="hint">معروض 300 من ' + rows.length + ' — ضيّق البحث.</div>' : '');
    var qi = v.querySelector('#retQ');
    if (qi) qi.oninput = deb(function () { RET_Q = qi.value; renderReturns(); var n2 = v.querySelector('#retQ'); if (n2) { n2.focus(); n2.setSelectionRange(n2.value.length, n2.value.length); } }, 250);
    Array.prototype.forEach.call(v.querySelectorAll('[data-ret]'), function (tr) {
      tr.onclick = function () { try { openInvoice(tr.getAttribute('data-ret'), tr.getAttribute('data-ret-kind')); } catch (e) { toast('المستند مش متاح'); } };
    });
    wireToolbar(v, 'المرتجعات', rows.length + ' مستند');
    current = 'returns';
    activate('view-returns-x', 'المرتجعات', 'مرتجع بيع ومرتجع شراء');
  }
  function showReturns() { renderReturns(); }

  function renderLedger(kind) {
    var id = kind === 'sales' ? 'view-sales-x' : (kind === 'purch' ? 'view-purch-x' : 'view-pay-x');
    var v = ensureView(id);
    var title = kind === 'sales' ? 'المبيعات' : (kind === 'purch' ? 'المشتريات' : 'الدفعات');
    var __ledgerMissing = sourceUnavailableReason(kind);
    if (__ledgerMissing) { renderUnavailable(v, title, kind, __ledgerMissing, kind === 'sales' ? ['فواتير', 'الإجمالي', 'المدفوع', 'المتبقي'] : (kind === 'purch' ? ['المشتريات'] : ['الدفعات', 'السندات']), 'المصدر المطلوب غير متاح'); return; }
    var sub = kind === 'sales' ? ((__srcRows.sales || []).length ? 'فواتير البيع من ملف المبيعات · دوس على الفاتورة تفتحها' : 'فواتير البيع من النسخة · دوس على الفاتورة تفتحها')
      : (kind === 'purch' ? 'فواتير الشراء من النسخة · دوس على المستند تفتحه'
        : 'دفعات العملاء من النسخة');
    var rows = memoGet('led:' + kind, function () { return ledRows(kind); });
    if (kind !== 'purch') {
      var pf0 = PERIOD && PERIOD.from ? String(PERIOD.from) : '';
      var pt0 = PERIOD && PERIOD.to ? String(PERIOD.to) : '';
      if (pf0 || pt0) {
        rows = rows.filter(function (r) {
          var d0 = r.date ? (normDate(r.date) || r.date) : '';
          if (!d0) return true;
          if (pf0 && d0 < pf0) return false;
          if (pt0 && d0 > pt0) return false;
          return true;
        });
      }
    }
    var q = arNorm(LED_Q[kind] || '');
    var shown = rows.filter(function (r) { return !q || arNorm(r.party + ' ' + r.who + ' ' + r.number + ' ' + r.date).indexOf(q) !== -1; });
    var sumT = 0, sumP = 0, sumR = 0, parties = {};
    shown.forEach(function (r) { sumT += r.total || 0; sumP += (r.paid || 0); sumR += (r.rest || 0); if (r.party) parties[r.party] = 1; });
    if (kind === 'purch') {
      var pDiag = purchLineSplit();
      var pTotal = pDiag.headNet;
      var pQty = 0; shown.forEach(function (r) { pQty += r.qty || 0; });
      /* v172: الإجمالي كان ثابت على إجمالي كل المشتريات جنب «1 مستند» بعد البحث.
         دلوقتي الرقم بيتبع نتيجة البحث، وإجمالي الكل بيظهر جنبه كسطر تحت. */
      var __searching = !!String(LED_Q['purch'] || '').trim();
      var __shownTotal = Math.round(shown.reduce(function (a, r) { return a + (Number(r.total) || 0); }, 0) * 100) / 100;
      v.innerHTML = toolbar('المشتريات', 'رؤوس فواتير الشراء من النسخة — الإجمالي والخصم') +
        '<div class="kpi-big"><div class="kpi-big-c"><span class="kpi-l">' + (__searching ? 'إجمالي نتيجة البحث' : 'إجمالي المشتريات (من النسخة)') + '</span><b class="kpi-v kpi-v-big">' + money(__searching ? __shownTotal : pTotal) + '</b><span class="kpi-s">' + shown.length + ' مستند' + (ledNeed('purch') ? ' · مش مقروءة' : '') + (__searching ? (' · إجمالي كل المشتريات ' + money(pTotal)) : '') + '</span></div></div>' +
        '<div class="item-sub" style="white-space:normal;margin:6px 2px">إجمالي الشراء المعتمد من رؤوس الفواتير: ' + money(pDiag.headNet) + ' · تشخيص مجموع سطور الفواتير المربوطة فقط: ' + money(pDiag.linkedTotal) + ' · الفرق ' + money(Math.round((pDiag.headNet - pDiag.linkedTotal) * 100) / 100) + '، فرق تشخيصي لا يغيّر الإجمالي. السطور غير المربوطة تظهر منفصلة.</div>' +
        (ledNeed('purch') ? '<div class="note" style="white-space:normal">' + esc(ledNeed('purch')) + '</div>' : '') +
        (function () {
          /* v197: قسم منفصل لسطور الشراء اليتيمة — بعددها ومجموعها، ومش داخلة في أي حساب. */
          var ps = purchLineSplit();
          if (!ps.linkedN && !ps.orphN) return '';
          return '<div class="kpi-big" style="margin-top:8px"><div class="kpi-big-c">' +
            '<span class="kpi-l">سطور مش مربوطة بفاتورة — مش داخلة في أي حساب</span>' +
            '<b class="kpi-v kpi-v-big">' + money(ps.orphTotal) + '</b>' +
            '<span class="kpi-s">' + ps.orphN + ' سطر · ' + ps.orphNums + ' رقم مستند مش موجود في رؤوس فواتير الشراء</span>' +
            '<span class="kpi-s">السطور المربوطة بفواتير: ' + ps.linkedN + ' سطر · ' + money(ps.linkedTotal) + '</span>' +
            '</div></div>';
        })() +
        '<div class="search"><input type="search" id="ledQ" value="' + esc(LED_Q[kind] || '') + '" placeholder="ابحث برقم المستند أو اسم المورد أو التاريخ..."></div>' +
        '<div class="chips" style="margin:0 0 8px"><button type="button" class="chip" id="ledXls">تصدير Excel</button></div>' +
        '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>المستند</th><th>التاريخ</th><th>المورد</th><th>الإجمالي</th></tr></thead><tbody>' +
        (shown.slice(0, ledLimit('purch')).map(function (r) {
          return '<tr data-inv="' + esc(r.number || '') + '" style="cursor:pointer"><td>' + esc(r.number || 'غير مسجل') + '</td><td>' + esc(r.date || 'بدون تاريخ') + '</td><td>' + esc(r.party) + '</td><td class="n"><b>' + money(r.total) + '</b></td></tr>';
        }).join('') || '<tr><td colspan="4" class="empty">مفيش مستندات شراء في النسخة.</td></tr>') +
        '</tbody></table></div>' +
        ledMore('purch', shown.length);
      wireToolbar(v, 'المشتريات', 'من النسخة · ' + shown.length + ' مستند');
      var pq = v.querySelector('#ledQ');
      if (pq) pq.oninput = function () { LED_Q[kind] = pq.value; renderLedger('purch'); };
      var pm = v.querySelector('#ledMore');
      if (pm) pm.onclick = function () { LED_LIMIT[kind] = ledLimit(kind) + 400; renderLedger(kind); };
      var px = v.querySelector('#ledXls');
      if (px) px.onclick = function () { xlsxDownload({ title: 'المشتريات', file: 'المشتريات.xlsx', headers: ['المستند', 'التاريخ', 'المورد', 'الإجمالي'], rows: shown.map(function (r) { return [r.number, r.date, r.party, r.total]; }) }); };
      current = 'purch';
      activate('view-purch-x');
      reapply();
      return;
    }
    var perBar = '<div class="chips" style="margin:0 0 8px;align-items:center">' + periodChips() + '</div>';
    var __noSalesFile = !((__srcRows.sales || []).length);
    var __salesNote = (kind === 'sales' && __noSalesFile)
      ? '<div class="note" style="white-space:normal;margin:0 0 8px">ارفع ملف المبيعات عشان الأرقام تطابق حساباتي — دلوقتي كل فواتير الباك محسوبة (مفيش استبعاد).</div>'
      : '';
    var __tt = null; try { __tt = (root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last() || {}).totals || null; } catch (e) { __tt = null; }
    var kpi = kpiRow(kind === 'pay' ? (function () {
      var saleRows = srcFileRows('sales') || [];
      var payRows = srcFileRows('pay') || [];
      if (!payRows.length) payRows = srcFileRows('payments') || [];
      var invCount = 0, invPaid = 0;
      saleRows.forEach(function (r) { var a = Number(r && r.paid); if (isFinite(a) && a > 0) { invCount++; invPaid += a; } });
      var payTotal = 0;
      payRows.forEach(function (r) { var a = Number(r && (r.amount != null ? r.amount : r.total)); if (isFinite(a)) payTotal += a; });
      return [
        { label: 'المحصّل المسجّل داخل الفواتير', value: saleRows.length ? invCount.toLocaleString('en-US') : 'غير متاح', sub: saleRows.length ? money(invPaid) : '', cls: 'kpi-v-big' },
        { label: 'سندات ملف الدفعات', value: payRows.length ? payRows.length.toLocaleString('en-US') : 'غير متاح', sub: payRows.length ? money(payTotal) : '', cls: 'kpi-v-big' }
      ];
    })() : (function () {
      /* v186: صفر تعارض — نفس رقم المحرك على شاشة المبيعات، إلا لو فيه فلتر/بحث فالأرقام بتبقى نتيجة الفلتر. */
      var __noFilter = !String(LED_Q['sales'] || '').trim() && !((PERIOD && PERIOD.from) || (PERIOD && PERIOD.to));
      if (__noFilter && __tt && __tt.salesN) {
        return [
          { label: 'فواتير', value: Number(__tt.salesN).toLocaleString('en-US'), cls: 'kpi-v-big' },
          { label: 'الإجمالي', value: money(__tt.sales) },
          { label: 'المدفوع', value: money(__tt.paidInvoices), cls: 'c-ok' },
          { label: 'المتبقي', value: money(Math.round((__tt.sales - __tt.paidInvoices) * 100) / 100), cls: 'c-bad' }
        ];
      }
      return [
        { label: 'فواتير', value: String(shown.length), cls: 'kpi-v-big', sub: __noFilter ? '' : 'نتيجة الفلتر' },
        { label: 'الإجمالي', value: money(sumT) },
        { label: 'المدفوع', value: money(sumP), cls: 'c-ok' },
        { label: 'المتبقي', value: money(sumR), cls: 'c-bad' }
      ];
    })());
    var head = kind === 'pay'
      ? '<thead><tr><th>التاريخ</th><th>العميل</th><th>النوع</th><th>المبلغ</th></tr></thead>'
      : (kind === 'sales'
        ? '<thead><tr><th>رقم الفاتورة</th><th>التاريخ</th><th>العميل</th><th>المندوب</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th></tr></thead>'
        : '<thead><tr><th>رقم المستند</th><th>التاريخ</th><th>المورد</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th></tr></thead>');
    var body = shown.slice(0, ledLimit(kind)).map(function (r) {
      if (kind === 'pay') return '<tr data-inv="' + esc(r.number || '') + '" style="cursor:pointer"><td>' + esc(r.date) + '</td><td>' + esc(r.party || 'عميل غير مسجل') + '</td><td>' + esc(r.who || 'دفعة') + '</td><td class="n"><b>' + money(r.total) + '</b></td></tr>';
      if (kind === 'sales') return '<tr data-inv="' + esc(r.number) + '" style="cursor:pointer"><td>' + esc(r.number) + '</td><td>' + esc(r.date) + '</td><td>' + esc(r.party) + '</td><td>' + esc(r.who || 'بدون مندوب') + '</td><td class="n">' + money(r.total) + '</td><td class="n c-ok">' + money(r.paid) + '</td><td class="n c-bad">' + money(r.rest) + '</td></tr>';
      return '<tr data-inv="' + esc(r.number) + '" style="cursor:pointer"><td>' + esc(r.number) + '</td><td>' + esc(r.date) + '</td><td>' + esc(r.party) + '</td><td class="n">' + money(r.total) + '</td><td class="n">' + (r.paid == null ? 'غير مسجل' : money(r.paid)) + '</td><td class="n">' + (r.rest == null ? 'غير مسجل' : money(r.rest)) + '</td></tr>';
    }).join('');
    var note = ledNeed(kind);
    if (!note && kind === 'purch') {
      var cT = null; try { cT = root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last(); } catch (e) { cT = null; }
      note = 'المشتريات = رؤوس «فاتورة شراء» (الإجمالي − الخصم) من جدول فواتير الشراء في النسخة، بدون المرتجعات والسداد والرصيد السابق — ' + ((cT && cT.totals && cT.totals.purchasesN) || shown.length) + ' مستند.';
    }
    if (kind === 'pay') note = 'الفرق راجع لمرتجعات وسدادات في الملف مش مربوطة بفاتورة — التفصيل الكامل محتاج الباك.';
    v.innerHTML = toolbar(title, sub) + __salesNote + kpi +
      (note ? '<div class="note" style="white-space:normal">' + esc(note) + '</div>' : '') +
      perBar +
      '<div class="search"><input type="search" id="ledQ" value="' + esc(LED_Q[kind] || '') + '" placeholder="ابحث بالاسم أو رقم الفاتورة أو التاريخ..."></div>' +
      '<div class="chips" style="margin:0 0 8px"><button type="button" class="chip" id="ledXls">تصدير Excel</button></div>' +
      '<div class="hsx-tbl-wrap"><table class="hsx-tbl">' + head + '<tbody>' + (body || '<tr><td colspan="7" class="empty">' + (rows.length ? 'مفيش صف مطابق للبحث.' : 'مفيش صفوف في المصدر — ارفع الملف من «رفع نسخة».') + '</td></tr>') + '</tbody></table></div>' +
      ledMore(kind, shown.length);
    wireToolbar(v, title, sub + ' · ' + shown.length + ' صف');
    var lm = v.querySelector('#ledMore');
    if (lm) lm.onclick = function () { LED_LIMIT[kind] = ledLimit(kind) + 400; renderLedger(kind); };
    try { wirePeriod(v, function () { renderLedger(kind); }); } catch (e) { }
    var qi = v.querySelector('#ledQ');
    if (qi) qi.oninput = function () { LED_Q[kind] = qi.value; renderLedger(kind); };
    var ex = v.querySelector('#ledXls');
    if (ex) ex.onclick = function () {
      var hdr = kind === 'pay' ? ['التاريخ', 'العميل', 'المبلغ'] : (kind === 'sales' ? ['رقم الفاتورة', 'التاريخ', 'العميل', 'المندوب', 'الإجمالي', 'المدفوع', 'المتبقي'] : ['رقم المستند', 'التاريخ', 'المورد', 'الإجمالي', 'المدفوع', 'المتبقي']);
      var data = shown.map(function (r) {
        if (kind === 'pay') return [r.date, r.party, r.total];
        if (kind === 'sales') return [r.number, r.date, r.party, r.who, r.total, r.paid, r.rest];
        return [r.number, r.date, r.party, r.total, r.paid == null ? '' : r.paid, r.rest == null ? '' : r.rest];
      });
      xlsxDownload({ title: title, file: title + '.xlsx', headers: hdr, rows: data }).then(function (ok) { if (!ok) toast('التصدير مش متاح دلوقتي', 'error'); });
    };
    Array.prototype.forEach.call(v.querySelectorAll('tr[data-inv]'), function (tr) {
      tr.onclick = function () { var no = tr.getAttribute('data-inv'); if (no) { try { openInvoice(no); } catch (e) { toast('الفاتورة مش متاحة في النسخة دي'); } } };
    });
    current = kind === 'sales' ? 'sales' : (kind === 'purch' ? 'purch' : 'pay');
    activate(id);
    reapply();
  }
  /* v169: كل كمية بتتحول للوحدة الأساسية بمعامل بطاقة الصنف قبل الجمع.
     قبل كده كراتين + قطع كانوا بيتجمعوا في رقم واحد وبيتعرضوا كأنهم كرتونة.
     الوحدة الغامضة بتتجمع لوحدها وبتتعدّ، مش بتتخمّن. */
  function bestRows() {
    var map = {};
    var cat = (root.HSBI_V169 && root.HSBI_V169.catalog) ? root.HSBI_V169.catalog() : {};
    var st = { ambiguous: 0, ambiguousQty: 0, nopack: 0 };
    invoices().forEach(function (iv) {
      if (!iv || (iv.kind && iv.kind !== 'sale')) return;
      (iv.lines || []).forEach(function (l) {
        var code = normCode(l.item_code);
        if (!code) return;
        var qty = num(l.qty) || 0, price = num(l.price) || 0, tot = num(l.total);
        if (tot == null) tot = qty * price;
        var c = cat[code] || null;
        var cls = (root.HSBI_V169 && root.HSBI_V169.classify) ? root.HSBI_V169.classify(l, c) : { qty: qty, basis: 'raw' };
        if (cls.basis === 'ambiguous') { st.ambiguous++; st.ambiguousQty += cls.qty; }
        else if (cls.basis === 'nopack') st.nopack++;
        var it = map[code] || (map[code] = { code: code, name: l.item_name || code, unit: (c && c.unit1) || String(l.unit || ''), qty: 0, qtyRaw: 0, val: 0, n: 0, ambiguous: 0 });
        it.qty += cls.qty; it.qtyRaw += qty; it.val += tot; it.n++;
        if (cls.basis === 'ambiguous') it.ambiguous++;
      });
    });
    var out = Object.keys(map).map(function (k) { return map[k]; });
    out.stats = st;
    return out;
  }
  function renderBest() {
    var v = ensureView('view-best-x');
    var __bestSourceMissing = sourceUnavailableReason('best');
    if (__bestSourceMissing) { renderUnavailable(v, 'الأكثر مبيعًا', 'best', __bestSourceMissing, ['أصناف مباعة', 'أعلى كمية', 'أعلى قيمة'], 'بيانات المبيعات حسب الصنف'); return; }
    var rows = bestRows();
    var byQty = rows.slice().sort(function (a, b) { return b.qty - a.qty; });
    var byVal = rows.slice().sort(function (a, b) { return b.val - a.val; });
    var list = LED_SORT === 'val' ? byVal : byQty;
    var body = list.slice(0, 100).map(function (r, i) {
      return '<tr><td class="n">' + (i + 1) + '</td><td>' + esc(r.name) + ' <span class="tag tag-mute">' + esc(r.code) + '</span></td><td>' + esc(r.unit || 'غير مسجل') + '</td><td class="n"><b>' + stockQty(r.qty) + '</b></td><td class="n">' + money(r.val) + '</td><td class="n">' + r.n + '</td></tr>';
    }).join('');
    var __bst = rows.stats || { ambiguous: 0 };
    v.innerHTML = toolbar('الأكثر مبيعًا', 'الكمية بعد تحويل كل سطر للوحدة الأساسية من بطاقة الصنف') +
      kpiRow([
        { label: 'أصناف مباعة', value: String(rows.length), cls: 'kpi-v-big' },
        { label: 'أعلى كمية', value: list[0] ? stockQty(list[0].qty) : '0', sub: list[0] ? (list[0].name + ' — ' + (list[0].unit || '')) : '' },
        { label: 'أعلى قيمة', value: byVal[0] ? money(byVal[0].val) : '0', sub: byVal[0] ? byVal[0].name : '' }
      ]) +
      (__bst.ambiguous ? '<div class="note note-warn" style="white-space:normal">' + __bst.ambiguous.toLocaleString('en-US') + ' سطر بوحدة غامضة (بطاقة الصنف فيها معامل والمصدر بيرجّع كمية أساسية مختلفة) — اتجمعوا على وحدتهم المسجّلة من غير تحويل، مش متخمّنين.</div>' : '') +
      '<div class="chips" style="margin:0 0 8px">' +
        '<button type="button" class="chip' + (LED_SORT === 'qty' ? ' active' : '') + '" data-best="qty">بالكمية</button>' +
        '<button type="button" class="chip' + (LED_SORT === 'val' ? ' active' : '') + '" data-best="val">بالقيمة</button>' +
      '</div>' +
      '<div class="hsx-tbl-wrap"><table class="hsx-tbl"><thead><tr><th>#</th><th>الصنف</th><th>الوحدة</th><th>الكمية المباعة</th><th>القيمة</th><th>فواتير</th></tr></thead><tbody>' +
      (body || '<tr><td colspan="6" class="empty">مفيش سطور بيع في النسخة النشطة.</td></tr>') + '</tbody></table></div>';
    wireToolbar(v, 'الأكثر مبيعًا', (LED_SORT === 'val' ? 'بالقيمة' : 'بالكمية') + ' · ' + rows.length + ' صنف');
    Array.prototype.forEach.call(v.querySelectorAll('[data-best]'), function (b) {
      b.onclick = function () { LED_SORT = b.getAttribute('data-best'); renderBest(); };
    });
    current = 'best';
    activate('view-best-x');
    reapply();
  }

  
  /* =====================================================================
     v165 UPGRADE: Hardened LocalFix + ImportGuard + Smart Manager v2
     100% read-only analytics & isolated local corrections.
     Never modifies original .bak/Excel source data or accounting formulas.
     ===================================================================== */
  var LOCAL_FIX_KEY = 'hsx_local_fixes_v1';
  var LOCAL_FIX_AUDIT_KEY = 'hsx_local_fixes_audit_v1';
  function lfLoad() {
    try {
      var raw = (typeof localStorage !== 'undefined') ? localStorage.getItem(LOCAL_FIX_KEY) : null;
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { hsxLogErr('lfLoad', e); return []; }
  }
  function lfSave(arr) {
    try {
      if (typeof localStorage === 'undefined') return false;
      localStorage.setItem(LOCAL_FIX_KEY, JSON.stringify(arr || []));
      return true;
    } catch (e) { hsxLogErr('lfSave', e); return false; }
  }
  function lfAuditPush(actor, action, targetId, note) {
    try {
      if (typeof localStorage !== 'undefined') {
        var raw = localStorage.getItem(LOCAL_FIX_AUDIT_KEY);
        var log = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(log)) log = [];
        log.push({ t: new Date().toISOString(), actor: String(actor || 'user'), action: String(action), targetId: String(targetId || ''), note: String(note || '').slice(0, 200) });
        if (log.length > 500) log = log.slice(-500);
        localStorage.setItem(LOCAL_FIX_AUDIT_KEY, JSON.stringify(log));
      }
    } catch (e) { hsxLogErr('lfAuditPush', e); }
    try { if (typeof loginRecord === 'function') loginRecord(actor, action, String(targetId || '') + (note ? ' · ' + note : '')); } catch (e) {}
  }

  var hsxLocalFix = {
    list: function () { return lfLoad(); },
    auditLog: function () {
      try {
        var raw = (typeof localStorage !== 'undefined') ? localStorage.getItem(LOCAL_FIX_AUDIT_KEY) : null;
        var log = raw ? JSON.parse(raw) : [];
        return Array.isArray(log) ? log : [];
      } catch (e) { hsxLogErr('lfAuditLog', e); return []; }
    },
    propose: function (entry) {
      if (!entry || !entry.entityType || !entry.entityId || !entry.field) {
        return { ok: false, error: 'بيانات التصحيح ناقصة (النوع/المعرّف/الحقل مطلوب)' };
      }
      var arr = lfLoad();
      var rec = {
        id: 'fix_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
        entityType: String(entry.entityType),
        entityId: String(entry.entityId),
        field: String(entry.field),
        oldValue: entry.oldValue != null ? String(entry.oldValue) : '',
        newValue: entry.newValue != null ? String(entry.newValue) : '',
        reason: String(entry.reason || '').slice(0, 240),
        author: (typeof whoAmI === 'function') ? whoAmI() : 'user',
        createdAt: new Date().toISOString(),
        approvedBy: null,
        approvedAt: null,
        revertedBy: null,
        revertedAt: null,
        status: 'proposed'
      };
      arr.push(rec);
      if (!lfSave(arr)) {
        return { ok: false, error: 'تعذّر الحفظ في التخزين المحلي (Storage error)' };
      }
      lfAuditPush(rec.author, 'اقتراح تصحيح محلي', rec.id, rec.entityType + ':' + rec.entityId);
      return { ok: true, record: rec };
    },
    approve: function (id) {
      if (!hsxIsOwner()) {
        lfAuditPush((typeof whoAmI === 'function') ? whoAmI() : 'user', 'رفض صلاحية', id, 'محاولة اعتماد بدون صلاحية مالك');
        return { ok: false, error: 'المالك فقط يملك اعتماد التصحيحات المحلية' };
      }
      var arr = lfLoad(), found = null;
      for (var i = 0; i < arr.length; i++) {
        if (arr[i].id === id) { found = arr[i]; break; }
      }
      if (!found) return { ok: false, error: 'التصحيح غير موجود' };
      if (found.status === 'approved') return { ok: false, code: 'ALREADY_APPROVED', error: 'التصحيح معتمد بالفعل' };
      found.status = 'approved';
      found.approvedBy = (typeof whoAmI === 'function') ? whoAmI() : 'owner';
      found.approvedAt = new Date().toISOString();
      if (!lfSave(arr)) return { ok: false, error: 'تعذّر حفظ الاعتماد في التخزين المحلي' };
      lfAuditPush(found.approvedBy, 'اعتماد تصحيح محلي', found.id, found.entityType + ':' + found.entityId);
      return { ok: true, record: found };
    },
    revert: function (id) {
      if (!hsxIsOwner()) {
        lfAuditPush((typeof whoAmI === 'function') ? whoAmI() : 'user', 'رفض صلاحية', id, 'محاولة تراجع بدون صلاحية مالك');
        return { ok: false, error: 'المالك فقط يملك التراجع عن التصحيحات المعتمدة' };
      }
      var arr = lfLoad(), found = null;
      for (var i = 0; i < arr.length; i++) {
        if (arr[i].id === id) { found = arr[i]; break; }
      }
      if (!found) return { ok: false, error: 'التصحيح غير موجود' };
      found.status = 'reverted';
      found.revertedBy = (typeof whoAmI === 'function') ? whoAmI() : 'owner';
      found.revertedAt = new Date().toISOString();
      if (!lfSave(arr)) return { ok: false, error: 'تعذّر حفظ التراجع في التخزين المحلي' };
      lfAuditPush(found.revertedBy, 'تراجع عن تصحيح محلي', found.id, found.entityType + ':' + found.entityId);
      return { ok: true, record: found };
    },
    checkConflict: function (id, freshSourceValue) {
      var arr = lfLoad(), found = null;
      for (var i = 0; i < arr.length; i++) {
        if (arr[i].id === id) { found = arr[i]; break; }
      }
      if (!found) return { ok: false, error: 'التصحيح غير موجود' };
      var freshStr = freshSourceValue != null ? String(freshSourceValue) : '';
      var conflict = (freshStr !== found.oldValue && freshStr !== found.newValue);
      return { ok: true, conflict: conflict, oldValue: found.oldValue, proposedValue: found.newValue, freshSourceValue: freshStr };
    }
  };

  /* Safe 4-file import validation gate (Staging -> Validation -> Reconciliation -> Commit) */
  var hsxImportGuard = {
    validateBatch: function (batch) {
      var errs = [], warns = [];
      if (!batch || typeof batch !== 'object') {
        return { ok: false, stage: 'validation', errors: ['بيانات الاستيراد فارغة أو غير صالحة'], warnings: [] };
      }
      var required = ['bak', 'sales', 'debts', 'inventory'];
      required.forEach(function (k) {
        var f = batch[k];
        if (!f) errs.push('ملف ناقص: ' + k);
        else if (typeof f.size === 'number' && f.size <= 0) errs.push('ملف فارغ (0 بايت): ' + k);
      });
      if (batch.bak && typeof batch.bak.name === 'string' && !/\.bak$/i.test(batch.bak.name)) {
        warns.push('امتداد ملف الباك غير معتاد: ' + batch.bak.name);
      }
      if (batch.sales && Array.isArray(batch.sales.columns)) {
        if (batch.sales.columns.length < 4) errs.push('أعمدة تقرير المبيعات غير مكتملة');
      }
      if (batch.inventory && Array.isArray(batch.inventory.columns)) {
        if (batch.inventory.columns.length < 4) errs.push('أعمدة ملف المخزون غير مكتملة');
      }
      return {
        ok: errs.length === 0,
        stage: errs.length === 0 ? 'ready_to_commit' : 'rollback_keep_previous',
        errors: errs,
        warnings: warns
      };
    }
  };

  /* Evidence-based, strictly read-only Smart Manager v2 analytics engine */
  function hsxSmartInsights(dataOverride) {
    var alerts = [];
    var d = dataOverride || (function () { try { return root.HSBI_GET_DATA && root.HSBI_GET_DATA(); } catch (e) { return null; } })() || {};
    var e = (d && d.ext) || (function () { try { return ext && ext(); } catch (er) { return null; } })() || {};
    var invRows = Array.isArray(d.inventory) ? d.inventory : [];
    var purRows = Array.isArray(d.purchases) ? d.purchases : [];
    var payRows = Array.isArray(d.payments) ? d.payments : [];
    var saleRows = Array.isArray(e.sale_invoices) ? e.sale_invoices : (Array.isArray(d.sales) ? d.sales : []);
    var debtRows = Array.isArray(d.debts) ? d.debts : [];
    var prices = Array.isArray(e.item_prices) ? e.item_prices : [];

    var minDate = '', maxDate = '';
    saleRows.forEach(function (r) {
      var dt = String(r.inv_date || r.date || '').replace(/\//g, '-').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(dt)) {
        if (!minDate || dt < minDate) minDate = dt;
        if (!maxDate || dt > maxDate) maxDate = dt;
      }
    });
    var period = (minDate && maxDate) ? (minDate + ' إلى ' + maxDate) : 'الفترة المتاحة في البيانات';

    // 1. Negative stock items (qty separated from value)
    var negStock = invRows.filter(function (r) { var q = Number(r.remaining_qty != null ? r.remaining_qty : r.qty); return isFinite(q) && q < 0; });
    if (negStock.length) {
      negStock.sort(function (a, b) { return Number(a.remaining_qty != null ? a.remaining_qty : a.qty) - Number(b.remaining_qty != null ? b.remaining_qty : b.qty); });
      alerts.push({
        id: 'neg_stock', category: 'مخزون', severity: 'high',
        title: negStock.length + ' أصناف برصيد مخزون سالب',
        reason: 'كمية المنصرف أكبر من الوارد المسجل داخل ملف المخزن.',
        numbers: negStock.slice(0, 5).map(function (r) { return (r.code || '') + ' ' + (r.name || '') + ': ' + Number(r.remaining_qty != null ? r.remaining_qty : r.qty).toFixed(2); }).join(' · '),
        period: period,
        records: negStock.slice(0, 10).map(function (r) { return String(r.code || ''); }),
        confidence: 'عالية',
        confidenceReason: 'قراءة رقمية مباشرة لكمية المتبقي في ملف المخزن.',
        action: 'راجع فواتير الشراء أو الأرصدة الافتتاحية لهذه الأصناف قبل اعتماد التقييم المالي.',
        linkHint: '#view-stock'
      });
    }

    // 2. Duplicate payment candidates (same party + date + amount) — READ-ONLY
    var pMap = {};
    payRows.forEach(function (p) {
      var amt = Number(p.amount != null ? p.amount : p.creditor);
      if (!isFinite(amt) || amt <= 0) return;
      var k = String(p.customer_name || p.customer_code || p.party || '').trim() + '|' + String(p.pay_date || p.date || '').trim() + '|' + amt.toFixed(2);
      if (!pMap[k]) pMap[k] = [];
      pMap[k].push(p);
    });
    var dupGroups = Object.keys(pMap).filter(function (k) { return pMap[k].length > 1; });
    if (dupGroups.length) {
      alerts.push({
        id: 'dup_payments', category: 'دفعات', severity: 'high',
        title: dupGroups.length + ' مجموعات دفعات متشابهة تحتاج مراجعة بشرية',
        reason: 'تطابق كامل في العميل والتاريخ والمبلغ (لا يتم حذفها تلقائيًا).',
        numbers: dupGroups.slice(0, 5).map(function (k) { return k.replace(/\|/g, ' · ') + ' (×' + pMap[k].length + ')'; }).join(' | '),
        period: period,
        records: dupGroups.slice(0, 8),
        confidence: 'متوسطة',
        confidenceReason: 'تطابق الاسم والتاريخ والمبلغ لا يثبت التكرار وحده بدون مراجعة المستند.',
        action: 'راجع مستندات السداد وأرقام الحركات ثم قرر الاستبعاد يدويًا إن ثبت التكرار.',
        linkHint: '#view-payments'
      });
    }

    // 3. Negative customer credit balances
    var negDebts = debtRows.filter(function (r) { var b = Number(r.balance); return isFinite(b) && b < 0; });
    if (negDebts.length) {
      var negSum = negDebts.reduce(function (s, r) { return s + Number(r.balance); }, 0);
      alerts.push({
        id: 'neg_debts', category: 'مديونيات', severity: 'medium',
        title: negDebts.length + ' عملاء بأرصدة دائنة/سالبة (' + negSum.toFixed(2) + ' ج.م)',
        reason: 'قد تمثل دفعة مقدمة أو دفعة مكررة مسجلة على حساب العميل.',
        numbers: negDebts.slice(0, 5).map(function (r) { return (r.customer_name || r.name || '') + ': ' + Number(r.balance).toFixed(2); }).join(' · '),
        period: period,
        records: negDebts.map(function (r) { return String(r.customer_name || r.name || ''); }),
        confidence: 'عالية',
        confidenceReason: 'قيمة سالبة صريحة داخل تقرير المديونيات الرسمي.',
        action: 'طابق كل رصيد سالب مع آخر فاتورة ودفعة للعميل.',
        linkHint: '#view-debts'
      });
    }

    // 4. Pack factor / multi-unit items summary (no auto-conversion)
    var packItems = prices.filter(function (p) { return p && Number(p.pack) > 1; });
    if (packItems.length) {
      alerts.push({
        id: 'multi_unit_items', category: 'وحدات', severity: 'info',
        title: packItems.length + ' صنفًا بوحدتين (قطعة/كرتونة) بمعامل تحويل مستقل',
        reason: 'يجب الالتزام بمعامل التحويل الخاص بكل صنف وعدم استخدام معامل عام.',
        numbers: packItems.slice(0, 5).map(function (p) { return (p.code || '') + ' (×' + p.pack + ')'; }).join(' · '),
        period: 'تعريفات الأصناف الحالية',
        records: packItems.slice(0, 10).map(function (p) { return String(p.code || ''); }),
        confidence: 'عالية',
        confidenceReason: 'مستخرجة مباشرةً من بطاقات الأصناف داخل ملف الباك.',
        action: 'تأكد من وحدة القياس داخل كل فاتورة شراء/بيع عند مقارنة ملف المخزن.',
        linkHint: '#view-prices'
      });
    }

    // 5. Missing purchased codes absent from inventory
    if (purRows.length && invRows.length) {
      var invCodeSet = {};
      invRows.forEach(function (r) { invCodeSet[String(r.code || '').trim()] = 1; });
      var missingPur = purRows.filter(function (r) { var c = String(r.code || '').trim(); return c && !invCodeSet[c]; });
      if (missingPur.length) {
        var missCost = missingPur.reduce(function (s, r) { return s + (Number(r.total_cost) || 0); }, 0);
        alerts.push({
          id: 'missing_in_stock', category: 'مطابقة المخزون', severity: 'medium',
          title: missingPur.length + ' أصناف مشتراة غير موجودة في ملف المخزن (' + missCost.toFixed(2) + ' ج.م)',
          reason: 'أكواد ظهرت في المشتريات ولم تظهر ضمن تقرير الجرد الحالي.',
          numbers: missingPur.map(function (r) { return String(r.code); }).join(', '),
          period: period,
          records: missingPur.map(function (r) { return String(r.code); }),
          confidence: 'عالية',
          confidenceReason: 'مطابقة مباشرة لأكواد الأصناف بين المشتريات وملف المخزن.',
          action: 'تحقق من ظهور هذه الأكواد في ملف المخزن اليومي أو استبعادها يدويًا إن كانت غير مخزنية.',
          linkHint: '#view-stock'
        });
      }
    }

    // 6. Top debtors concentration
    var posDebts = debtRows.filter(function (r) { return Number(r.balance) > 0; }).sort(function (a, b) { return Number(b.balance) - Number(a.balance); });
    if (posDebts.length) {
      var totalPos = posDebts.reduce(function (s, r) { return s + Number(r.balance); }, 0);
      var top5Sum = posDebts.slice(0, 5).reduce(function (s, r) { return s + Number(r.balance); }, 0);
      var pct = totalPos > 0 ? (100 * top5Sum / totalPos).toFixed(1) : '0.0';
      alerts.push({
        id: 'top_debtors', category: 'تركّز مديونية', severity: 'info',
        title: 'أعلى 5 عملاء يمثلون ' + pct + '% من إجمالي المديونيات الموجبة',
        reason: 'مؤشر تركّز التحصيل لمساعدتك في تحديد أولويات المتابعة اليومية.',
        numbers: posDebts.slice(0, 10).map(function (r) { return (r.customer_name || r.name || '') + ': ' + Number(r.balance).toFixed(0); }).join(' · '),
        period: period,
        records: posDebts.slice(0, 10).map(function (r) { return String(r.customer_name || r.name || ''); }),
        confidence: 'عالية',
        confidenceReason: 'مرتبة مباشرةً من أرصدة تقرير المديونيات الموجبة.',
        action: 'راجع خطة التحصيل ومواعيد السداد لهؤلاء العملاء.',
        linkHint: '#view-debts'
      });
    }

    return {
      generatedAt: new Date().toISOString(),
      period: period,
      readOnly: true,
      counts: { salesRows: saleRows.length, payRows: payRows.length, invRows: invRows.length, purRows: purRows.length, debtRows: debtRows.length },
      alerts: alerts
    };
  }

  /* Arabic natural-language router for Smart Manager v2 (strictly read-only & grounded) */
  function hsxSmartAsk(query, dataOverride) {
    var q = String(query || '').trim();
    if (!q) return { ok: false, readOnly: true, answer: 'اكتب سؤالك باللغة العربية للبحث داخل بيانات المنصة.', sources: [] };
    var norm = q.toLowerCase();

    // Strict read-only mutation guard
    if (/(احذف|امسح|حذف|عدّل|عدل|تعديل|اعتماد|اعتمد|ادفع|حصّل|حصل|استبعد|غيّر|غير\s+رصيد)/.test(norm)) {
      return {
        ok: false,
        readOnly: true,
        blocked: true,
        answer: 'المدير الذكي للقراءة والتحليل فقط ولا ينفذ أي حذف أو تعديل أو دفع أو اعتماد أو استبعاد.',
        sources: ['policy']
      };
    }

    var d = dataOverride || (function () { try { return root.HSBI_GET_DATA && root.HSBI_GET_DATA(); } catch (e) { return null; } })() || {};
    var e = (d && d.ext) || {};
    var ins = hsxSmartInsights(dataOverride);
    var pick = function (id) { return ins.alerts.filter(function (a) { return a.id === id; })[0]; };

    // Invoice lookup by number
    var invMatch = norm.match(/فاتور[ةه]\s*(?:رقم\s*)?(\d{3,})/);
    if (invMatch) {
      var no = invMatch[1];
      var pool = (Array.isArray(e.sale_invoices) ? e.sale_invoices : []).concat(Array.isArray(d.sales) ? d.sales : []);
      var found = pool.filter(function (r) { return String(r.number || r.invoice_no || '').trim() === no; })[0];
      if (found) {
        return {
          ok: true, readOnly: true, period: String(found.date || found.inv_date || ''),
          answer: 'فاتورة رقم ' + no + ' · التاريخ: ' + (found.date || found.inv_date || '-') + ' · الإجمالي: ' + Number(found.total || 0).toFixed(2) + ' ج.م · المدفوع: ' + Number(found.paid != null ? found.paid : found.creditor || 0).toFixed(2) + ' ج.م.',
          sources: ['sales'], record: found
        };
      }
      return { ok: true, readOnly: true, answer: 'لم يتم العثور على الفاتورة رقم ' + no + ' في البيانات المحملة حاليًا.', sources: ['sales'] };
    }

    if (/10|مديوني|أكبر العملا|اكبر العملا|عليهم فلوس/.test(norm)) {
      var td = pick('top_debtors');
      return td ? { ok: true, readOnly: true, period: ins.period, answer: td.title + ' — ' + td.numbers, sources: ['debts'], alert: td }
                : { ok: true, readOnly: true, answer: 'لا توجد بيانات مديونيات محملة حاليًا للإجابة بدقة.', sources: [] };
    }
    if (/مكرر|تكرار|دفعات متشابهه|دفعات متكررة|مراجعة/.test(norm)) {
      var dp = pick('dup_payments');
      return dp ? { ok: true, readOnly: true, period: ins.period, answer: dp.title + ' — ' + dp.numbers + '. ' + dp.action, sources: ['payments'], alert: dp }
                : { ok: true, readOnly: true, answer: 'لم يتم العثور على دفعات متطابقة في البيانات المحملة حاليًا.', sources: ['payments'] };
    }
    if (/مفقود|غير موجود|مشتريات.*مخزن|أكواد/.test(norm)) {
      var ms = pick('missing_in_stock');
      return ms ? { ok: true, readOnly: true, period: ins.period, answer: ms.title + ' — ' + ms.numbers + '. ' + ms.action, sources: ['purchases', 'inventory'], alert: ms }
                : { ok: true, readOnly: true, answer: 'لا توجد أكواد مشتريات مفقودة من المخزن في البيانات المحملة حاليًا.', sources: ['purchases', 'inventory'] };
    }
    if (/سالب|مخزن|مخزون|ناقص|قربت تخلص/.test(norm)) {
      var ns = pick('neg_stock');
      return ns ? { ok: true, readOnly: true, period: ins.period, answer: ns.title + ' — ' + ns.numbers + '. ' + ns.action, sources: ['inventory'], alert: ns }
                : { ok: true, readOnly: true, answer: 'لا توجد أصناف برصيد سالب في البيانات المحملة حاليًا.', sources: ['inventory'] };
    }
    if (/وحد|تحويل|كرتون|320/.test(norm)) {
      var mu = pick('multi_unit_items');
      return mu ? { ok: true, readOnly: true, period: ins.period, answer: mu.title + ' — ' + mu.numbers + '. ' + mu.action, sources: ['item_prices'], alert: mu }
                : { ok: true, readOnly: true, answer: 'لا توجد بيانات وحدات/معاملات تحويل محملة حاليًا.', sources: [] };
    }
    if (/دائن|رصيد سالب|له فلوس/.test(norm)) {
      var nd = pick('neg_debts');
      return nd ? { ok: true, readOnly: true, period: ins.period, answer: nd.title + ' — ' + nd.numbers, sources: ['debts'], alert: nd }
                : { ok: true, readOnly: true, answer: 'لا توجد أرصدة عملاء سالبة في البيانات المحملة حاليًا.', sources: ['debts'] };
    }
    if (/إجمالي المبيعات|اجمالي المبيعات|كام.*المبيعات/.test(norm)) {
      var sArr = Array.isArray(d.sales) ? d.sales : [];
      if (sArr.length) {
        var sSum = sArr.reduce(function (s, r) { return s + (Number(r.total) || 0); }, 0);
        var sTotals = salesTotalsVerified();
        var grossText = sTotals ? money(sTotals.gross) : sSum.toFixed(2);
        var netText = sTotals ? money(sTotals.net) : 'غير متاح (مرتجعات غير متاحة)';
        return { ok: true, readOnly: true, period: ins.period, answer: 'إجمالي المبيعات قبل المرتجعات: ' + grossText + ' ج.م · صافي بعد المرتجعات: ' + netText + ' ج.م عبر ' + sArr.length + ' فاتورة.', sources: ['sales'] };
      }
      return { ok: true, readOnly: true, answer: 'لا توجد بيانات مبيعات محملة حاليًا.', sources: [] };
    }
    return {
      ok: true, readOnly: true, period: ins.period,
      answer: 'تم فحص البيانات الحية (' + ins.counts.salesRows + ' فاتورة، ' + ins.counts.payRows + ' دفعة، ' + ins.counts.invRows + ' صنف، ' + ins.counts.purRows + ' صنف مشتريات، ' + ins.counts.debtRows + ' رصيد). يوجد ' + ins.alerts.length + ' تنبيهات نشطة للمراجعة.',
      sources: ['live_dataset'],
      alerts: ins.alerts
    };
  }


  /* =====================================================================
     v166 UPGRADE: Executive Smart Agent Tool Layer + Unified Search +
     Delegate-Friendly View Helper (strictly read-only + approval-gated)
     ===================================================================== */
  var HSX_PLATFORM_MAP = [
    { id: 'view-home', label: 'الرئيسية', role: 'all' },
    { id: 'view-customers', label: 'العملاء', role: 'all' },
    { id: 'view-suppliers', label: 'الموردون', role: 'owner' },
    { id: 'view-stock', label: 'المخزون', role: 'owner' },
    { id: 'view-prices', label: 'قائمة الأسعار', role: 'all' },
    { id: 'view-sales', label: 'المبيعات', role: 'all' },
    { id: 'view-payments', label: 'الدفعات والتحصيلات', role: 'all' },
    { id: 'view-debts', label: 'المديونيات', role: 'all' },
    { id: 'view-reports', label: 'التقارير', role: 'all' },
    { id: 'view-archive', label: 'الأرشيف والنسخة الدائمة', role: 'owner' },
    { id: 'view-upload', label: 'الاستيراد اليومي', role: 'owner' },
    { id: 'view-ai', label: 'المدير الذكي', role: 'all' }
  ];

  function hsxNormQ(s) { return String(s || '').trim().toLowerCase(); }
  function hsxDataOf(override) {
    var d = override || (function () { try { return root.HSBI_GET_DATA && root.HSBI_GET_DATA(); } catch (e) { return null; } })() || {};
    var e = (d && d.ext) || (function () { try { return ext && ext(); } catch (er) { return null; } })() || {};
    return { d: d, e: e };
  }

  function hsxSearchAll(query, override) {
    var q = hsxNormQ(query);
    if (!q) return { customers: [], suppliers: [], items: [], invoices: [], returns: [] };
    var ctx = hsxDataOf(override), d = ctx.d, e = ctx.e;
    var custs = (Array.isArray(d.debts) ? d.debts : []).concat(Array.isArray(e.customers) ? e.customers : []);
    var seenC = {}, cOut = [];
    custs.forEach(function (c) {
      var name = String(c.customer_name || c.customers_name || c.name || '').trim();
      var code = String(c.customers_cod || c.code || '').trim();
      var phone = String(c.mobile || c.phone || c.customers_mobile || '').trim();
      var key = name + '|' + code;
      if (!seenC[key] && (hsxNormQ(name).indexOf(q) >= 0 || hsxNormQ(code).indexOf(q) >= 0 || (phone && phone.indexOf(q) >= 0))) {
        seenC[key] = 1;
        cOut.push({ name: name, code: code, phone: phone, balance: c.balance != null ? Number(c.balance) : null });
      }
    });
    var sOut = (Array.isArray(e.suppliers) ? e.suppliers : []).filter(function (s) {
      return hsxNormQ(s.supplier_name || s.name || s.code || '').indexOf(q) >= 0;
    }).slice(0, 20);
    var iOut = (Array.isArray(d.inventory) ? d.inventory : []).concat(Array.isArray(e.item_prices) ? e.item_prices : []).filter(function (it) {
      return hsxNormQ((it.code || '') + ' ' + (it.name || '')).indexOf(q) >= 0;
    }).slice(0, 25);
    var salePool = (Array.isArray(e.sale_invoices) ? e.sale_invoices : []).concat(Array.isArray(d.sales) ? d.sales : []);
    var invOut = salePool.filter(function (v) {
      return String(v.number || v.invoice_no || '').trim().indexOf(q) >= 0 ||
             hsxNormQ(v.customer_name || '').indexOf(q) >= 0 ||
             hsxNormQ(v.date || v.inv_date || '').indexOf(q) >= 0;
    }).slice(0, 25);
    var retOut = salePool.filter(function (v) {
      var st = String(v.type || '') + ' ' + String(v.statement || '');
      return isReturnDoc(v) && (String(v.number || '').indexOf(q) >= 0 || hsxNormQ(st).indexOf(q) >= 0);
    }).slice(0, 20);
    return { customers: cOut.slice(0, 25), suppliers: sOut, items: iOut, invoices: invOut, returns: retOut };
  }

  function hsxDelegateView(customerQuery, override) {
    var q = hsxNormQ(customerQuery);
    if (!q) return { ok: false, error: 'اكتب اسم أو كود العميل' };
    var ctx = hsxDataOf(override), d = ctx.d, e = ctx.e;
    var debtRow = (Array.isArray(d.debts) ? d.debts : []).filter(function (r) {
      return hsxNormQ(r.customer_name || r.name || '').indexOf(q) >= 0;
    })[0];
    var salePool = (Array.isArray(d.sales) ? d.sales : []).filter(function (r) {
      return hsxNormQ(r.customer_name || '').indexOf(q) >= 0;
    }).sort(function (a, b) { return String(b.inv_date || '').localeCompare(String(a.inv_date || '')); });
    var payPool = (Array.isArray(d.payments) ? d.payments : []).filter(function (r) {
      return hsxNormQ(r.customer_name || '').indexOf(q) >= 0;
    }).sort(function (a, b) { return String(b.pay_date || '').localeCompare(String(a.pay_date || '')); });
    if (!debtRow && !salePool.length && !payPool.length) return { ok: false, error: 'العميل غير موجود في البيانات المحملة' };
    var retCount = (Array.isArray(e.sale_invoices) ? e.sale_invoices : []).filter(function (v) {
      return isReturnDoc(v) && hsxNormQ(v.customer_name || '').indexOf(q) >= 0;
    }).length;
    return {
      ok: true,
      name: (debtRow && debtRow.customer_name) || (salePool[0] && salePool[0].customer_name) || (payPool[0] && payPool[0].customer_name),
      balance: debtRow ? Number(debtRow.balance) : null,
      phone: (debtRow && (debtRow.mobile || debtRow.phone)) || '',
      invoiceCount: salePool.length,
      paymentCount: payPool.length,
      returnCount: retCount,
      lastInvoice: salePool[0] || null,
      lastPayment: payPool[0] || null
    };
  }

  var hsxAgent = {
    platformMap: function () { return HSX_PLATFORM_MAP.slice(); },
    searchCustomers: function (q, o) { return hsxSearchAll(q, o).customers; },
    searchSuppliers: function (q, o) { return hsxSearchAll(q, o).suppliers; },
    searchItems: function (q, o) { return hsxSearchAll(q, o).items; },
    findInvoice: function (no, o) {
      var target = String(no || '').trim();
      var ctx = hsxDataOf(o);
      var pool = (Array.isArray(ctx.e.sale_invoices) ? ctx.e.sale_invoices : []).concat(Array.isArray(ctx.d.sales) ? ctx.d.sales : []);
      var matches = pool.filter(function (v) { return String(v.number || v.invoice_no || '').trim() === target; });
      return { ok: matches.length > 0, count: matches.length, matches: matches };
    },
    findReturn: function (no, o) {
      var target = String(no || '').trim();
      var ctx = hsxDataOf(o);
      var pool = (Array.isArray(ctx.e.sale_invoices) ? ctx.e.sale_invoices : []).filter(function (v) {
        return isReturnDoc(v);
      });
      var matches = target ? pool.filter(function (v) { return String(v.number || '').trim() === target || String(v.id || '') === target; }) : pool;
      return { ok: matches.length > 0, count: matches.length, matches: matches.slice(0, 50) };
    },
    getCustomerSummary: function (q, o) { return hsxDelegateView(q, o); },
    getInventoryReport: function (o) {
      var inv = srcFileRows('stock') || [];
      var neg = inv.filter(function (r) { return Number(r.bal) < 0; });
      var valueKnown = inv.length > 0 && inv.every(function (r) { return r && r.value != null && isFinite(Number(r.value)); });
      var totalValue = valueKnown ? Number(inv.reduce(function (s, r) { return s + Number(r.value); }, 0).toFixed(2)) : null;
      return { ok: valueKnown, source: 'stock-count', count: inv.length, negativeCount: neg.length, totalValue: totalValue, negativeItems: neg.slice(0, 20) };
    },
    getSalesReport: function (o) {
      var sales = hsxDataOf(o).d.sales || [];
      return { ok: true, count: sales.length, totalSales: Number(sales.reduce(function (s, r) { return s + (Number(r.total) || 0); }, 0).toFixed(2)), totalPaid: Number(sales.reduce(function (s, r) { return s + (Number(r.paid) || 0); }, 0).toFixed(2)) };
    },
    comparePeriods: function (ym1, ym2, o) {
      var sales = hsxDataOf(o).d.sales || [];
      var agg = function (ym) {
        var rows = sales.filter(function (r) { return String(r.inv_date || r.date || '').replace(/\//g, '-').slice(0, 7) === ym; });
        return { period: ym, count: rows.length, total: Number(rows.reduce(function (s, r) { return s + (Number(r.total) || 0); }, 0).toFixed(2)) };
      };
      var p1 = agg(String(ym1 || '')), p2 = agg(String(ym2 || ''));
      return { ok: true, period1: p1, period2: p2, diff: Number((p2.total - p1.total).toFixed(2)) };
    },
    prepareLocalFix: function (entry) { return hsxLocalFix.propose(entry); },
    requestSensitiveApproval: function (actionType, payload) {
      return {
        ok: false,
        status: 'requires_owner_confirmation',
        actionType: String(actionType || 'unknown'),
        payload: payload || null,
        message: 'هذه العملية حساسة وتحتاج تأكيدًا صريحًا من المالك عبر مسار الصلاحيات؛ المدير الذكي لا ينفذها تلقائيًا.'
      };
    },
    navigateTo: function (viewId) {
      var target = HSX_PLATFORM_MAP.filter(function (v) { return v.id === viewId; })[0];
      if (!target) return { ok: false, error: 'القسم غير موجود' };
      if (target.role === 'owner' && !hsxIsOwner()) return { ok: false, error: 'هذا القسم متاح للمالك فقط' };
      try { if (typeof activate === 'function') activate(viewId); } catch (e) { hsxLogErr('navigateTo', e); }
      return { ok: true, viewId: viewId, label: target.label };
    }
  };

  root.HSX = { _version: 'v266', _errLog: function () { return _hsxErrBuf.slice(); }, _totals: function () { try { var c = root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last(); if (!c || !c.totals) { try { computeOnce(true); } catch (e1) {} c = root.HSX_COMPUTE && root.HSX_COMPUTE.last && root.HSX_COMPUTE.last(); } return (c && c.totals) || null; } catch (e) { return null; } }, _force: function () { try { var r = computeOnce(true); try { applyDebtsBalances(); } catch (eD) {} return r; } catch (e) { return null; } },
    /* v193: قائمة العملاء اللي مش في ملف المديونات — بتترسم في شاشة العملاء (app.js). */
    _custNotInFile: function () {
      try {
        var d = D() || {}, cs = d.customers || [], out = [];
        var hasFile = false;
        try { var f = srcFileRows('debts'); hasFile = !!(f && f.length); } catch (e0) {}
        if (hasFile) return null;
        cs.forEach(function (c) {
          if (!c || c.balance_source === 'debts' || c.balance_source === 'files_derived') return;
          /* v242: نفس تعريف رصيد الكارت (حركة الباك بعد استبعاد الممسوح من ملفي المبيعات والدفعات) */
          var b = null;
          try { if (c.balance != null && isFinite(Number(c.balance))) b = Number(c.balance); } catch (e0b) { b = null; }
          if (b == null) { try { b = custBalAsOf(c, PERIOD.to || ''); } catch (e1) { b = 0; } }
          if (Math.abs(b) > 0.005) out.push({ code: String(c.code == null ? '' : c.code), name: String(c.name || ''), bal: Math.round(b * 100) / 100 });
        });
        var sum = out.reduce(function (a, x) { return a + x.bal; }, 0);
        return { rows: out, sum: Math.round(sum * 100) / 100 };
      } catch (e) { return null; }
    }, _custTotals: function () {
    /* v189: إجماليات العملاء للرئيسية من نفس دالة الرصيد اللي الشاشة بتستخدمها — رقم واحد. */
    try {
      var d = D() || {}, cs = d.customers || [];
      /* v189: لو ملف المديونات محمّل لكن لسه ماتطبّقش على البطاقات (ترتيب الرسم)،
         بنطبّقه هنا الأول — عشان الرئيسية والشاشة ما يطلعوش رقمين. */
      try {
        var __df0 = srcFileRows('debts');
        if (__df0 && __df0.length) {
          var __hasSrc = false;
          for (var __q = 0; __q < cs.length; __q++) { if (cs[__q] && cs[__q].balance_source === 'debts') { __hasSrc = true; break; } }
          if (!__hasSrc) { try { applyDebtsBalances(); } catch (eA) {} cs = (D() || {}).customers || []; }
        }
      } catch (eF0) {}
      var ambRows = [], ambCodes = Object.create(null), entries = [];
      try {
        var rc = reconcileNow(); ambRows = (rc && rc.ambiguous) || [];
        ambRows.forEach(function (r) { (r.codes || []).forEach(function (code) { ambCodes[normCode(code)] = 1; }); });
      } catch (eR) {}
      cs.forEach(function (c) {
        var b = custBal(c, rc), source = String((c && c.balance_source) || '');
        entries.push({ balance: b, source: source, reason: String((c && c.balance_reason) || ''), ambiguousBak: source === 'bak' && !!ambCodes[normCode(c && c.code)] });
      });
      var pos = 0, neg = 0, net = 0, debtors = 0, negCount = 0, zeroCount = 0, unknown = 0;
      var fileMatched = 0, bakOnly = 0, noMovement = 0;
      /* v266 — قرار المالك: ملف المديونات هو المرجع لأرصدة العملاء.
         العميل اللي في الباك ومش في الملف بيتعرض منفصل وبره الإجمالي. */
      var fPos = 0, fNeg = 0, fNet = 0, fDebtors = 0, fNegCount = 0, fZero = 0, fUnknown = 0;
      var bOnlySum = 0, bOnlyCount = 0;
      entries.forEach(function (r) {
        var isFile = r.source === 'debts';
        if (isFile) fileMatched++;
        else if (r.ambiguousBak) bakOnly++;
        else if (r.source === 'files_derived') noMovement++;
        if (r.balance == null || !isFinite(Number(r.balance))) { unknown++; if (isFile) fUnknown++; return; }
        var b = Number(r.balance); net += b;
        if (b > 0.005) { pos += b; debtors++; } else if (b < -0.005) { neg += b; negCount++; } else zeroCount++;
        if (isFile) {
          fNet += b;
          if (b > 0.005) { fPos += b; fDebtors++; } else if (b < -0.005) { fNeg += b; fNegCount++; } else fZero++;
        } else { bOnlySum += b; bOnlyCount++; }
      });
      /* صفوف الملف اللي مالقيتش عميل مطابق في الباك (مش موجود أو اسم ملتبس)
         بتتحسب في إجمالي الملف — الملف هو المرجع — وبتتعرض كعدد منفصل. */
      var fExtra = 0;
      try {
        var __extra = ((rc && rc.missing) || []).concat((rc && rc.ambiguous) || []);
        __extra.forEach(function (m) {
          var b = Number(m && m.balance);
          if (!isFinite(b)) return;
          fExtra++;
          fNet += b;
          if (b > 0.005) { fPos += b; fDebtors++; } else if (b < -0.005) { fNeg += b; fNegCount++; } else fZero++;
        });
      } catch (eEx) {}
      /* الإجمالي المعتمد = صفوف ملف المديونات نفسها (قرار المالك: الملف هو المرجع).
         لو صفّين في الملف لنفس العميل، المجموع هنا بيفضل صح لأننا بنجمع الصفوف مش البطاقات. */
      var frPos = 0, frNeg = 0, frNet = 0, frPosN = 0, frNegN = 0, frZeroN = 0, frUnknown = 0, frRows = 0;
      try {
        var __fr = srcFileRows('debts') || [];
        frRows = __fr.length;
        __fr.forEach(function (r) {
          var b = Number(r && r.balance);
          if (!isFinite(b)) { frUnknown++; return; }
          frNet += b;
          if (b > 0.005) { frPos += b; frPosN++; } else if (b < -0.005) { frNeg += b; frNegN++; } else frZeroN++;
        });
      } catch (eFr) { frRows = 0; }
      var r2 = function (x) { return Math.round(x * 100) / 100; };
      var useFile = frRows > 0;
      return {
        positive: r2(useFile ? frPos : pos), closing: r2(useFile ? frPos : pos), net: r2(useFile ? frNet : net),
        debtors: useFile ? frPosN : debtors, negCount: useFile ? frNegN : negCount,
        negative: r2(useFile ? frNeg : neg), zeroCount: useFile ? frZeroN : zeroCount,
        count: useFile ? frRows : cs.length, customerCount: cs.length,
        unknown: useFile ? frUnknown : unknown,
        cardNet: r2(fNet), cardMatched: fileMatched,
        fileMatched: fileMatched, bakOnly: bakOnly, noMovement: noMovement, ambiguousFileRows: ambRows.length,
        fileRef: useFile, fileUnmatched: fExtra,
        bakOnlyCount: bOnlyCount, bakOnlySum: r2(bOnlySum),
        allNet: r2(net), allPositive: r2(pos)
      };
    } catch (e) { return null; }
  }, localFix: hsxLocalFix, importGuard: hsxImportGuard, smartInsights: hsxSmartInsights, smartAsk: hsxSmartAsk, agent: hsxAgent, searchAll: hsxSearchAll, delegateView: hsxDelegateView, _isOwner: hsxIsOwner, _sha256: hsxSha256Hex, _bakLedgerTest: bakLedger, _exclMerged: function () { var e = exclLoad(); return { sales: EXCL_SALES.concat((e && e.sales) || []), payKeys: EXCL_PAY_KEYS.concat((e && e.payKeys) || []), payIds: EXCL_PAY_IDS.slice(), buyLines: EXCL_BUY_LINES.slice(), buyItems: EXCL_BUY_ITEMS.slice() }; }, _impAudit: function () { return impAuditAll(); }, _schemaNow: function () { return schemaNow(); }, _stmtTest: function () {
      var out = { customers: [], suppliers: [] };
      var cs = ((D() || {}).customers || []).slice(0, 60);
      cs.forEach(function (c) {
        var code = String(c.code == null ? '' : c.code).trim();
        if (!code) return;
        var mv = partyMoves('customer', code);
        var st = stRows('customer', code, '', '');
        var types = {};
        (mv.rows || []).forEach(function (r) { types[r.type] = (types[r.type] || 0) + 1; });
        out.customers.push({ code: code, name: String(c.name || ''), rows: (mv.rows || []).length, closing: mv.closing, card: num(c.balance), stRest: st.rest, stRows: st.rows.length, types: types, openRows: st.rows.filter(function (r) { return r.type === 'opening'; }).length });
      });
      var sups = (typeof supplierRows === 'function' ? supplierRows() : []);
      out.supplierZero = [];
      out.supplierCount = sups.length;
      sups.forEach(function (s) {
        var code = String(s.code == null ? '' : s.code).trim();
        if (!code) return;
        var mv = partyMoves('supplier', code);
        var st = stRows('sup', code, '', '');
        var types = {};
        (mv.rows || []).forEach(function (r) { types[r.type] = (types[r.type] || 0) + 1; });
        var __screen = null;
        try { __screen = (typeof supBal === 'function') ? supBal(s) : num(s.balance); } catch (e2) { __screen = num(s.balance); }
        out.suppliers.push({ code: code, name: String(s.name || ''), rows: (mv.rows || []).length, closing: mv.closing, card: num(s.balance), screen: __screen, stRest: st.rest, types: types });
        if (!(mv.rows || []).length) {
          var __e = (ext() || {});
          var __heads = (__e.buy_invoices || []).filter(function (h) { return normCode(h.supplier_code || h.customer_code) === normCode(code); }).length;
          out.supplierZero.push({ code: code, name: String(s.name || ''), screen: __screen, extHeads: __heads });
        }
      });
      return out;
    }, _plRows: function (m) { return priceListRows(m || 'sale').map(function (r) { return { code: r.code, name: r.name, unit: r.unit, price: r.unitPrice, cartonPrice: r.cartonPrice, cartonUnit: r.cartonUnit, lastSale: r.lastSameUnit, lastSaleDate: r.lastSameUnitDate, lastCarton: r.lastCarton, warn: r.priceWarn, warnWhy: r.priceWarnWhy, cartonWarn: r.cartonWarn, card: (function () { var c = priceAudit().card[r.code]; return c ? num(c.sell) : null; })() }; }); }, _cardFloor: function () { var pr = salePrices(); var changed = pr.filter(function (r) { return r.fromCard; }); return { total: pr.length, changed: changed.length, sample: changed.slice(0, 8).map(function (r) { return { code: r.code, name: r.name, shown: r.price, card: r.cardPrice }; }) }; }, _saleAudit: function () {
    var cardByCode = {};
    try { ((ext() && ext().item_prices) || []).forEach(function (c) { if (c && c.code != null) cardByCode[normCode(c.code)] = c; }); } catch (e) { }
    var raw = {}, unitsByCode = {}, divided = [];
    invoices().forEach(function (v) {
      if (!v || (v.kind && v.kind !== 'sale')) return;
      (v.lines || []).forEach(function (l) {
        var code = normCode(l.item_code), p = num(l.price), u = String(l.unit || '').trim() || NA;
        if (!code || p == null || p <= 0) return;
        (unitsByCode[code] = unitsByCode[code] || {})[u] = 1;
        if (!raw[code] || p > raw[code].p) raw[code] = { p: p, u: u, no: String(v.number || ''), name: String(l.item_name || '') };
        var card = cardByCode[code];
        if (card && Number(card.pack) > 1 && card.unit2 && arNorm(u) === arNorm(card.unit2)) divided.push({ code: code, name: String(l.item_name || ''), raw: p, pack: Number(card.pack), shown: Math.round((p / Number(card.pack)) * 100) / 100, unit: String(card.unit1 || '') });
      });
    });
    var multi = Object.keys(unitsByCode).filter(function (c) { return Object.keys(unitsByCode[c]).length > 1; });
    var seen = {}, divUniq = [];
    divided.forEach(function (d) { if (!seen[d.code]) { seen[d.code] = 1; divUniq.push(d); } });
    return { dividedCodes: divUniq.length, dividedSample: divUniq.slice(0, 6), multiUnitCodes: multi.length, multiUnitSample: multi.slice(0, 6).map(function (c) { return { code: c, units: Object.keys(unitsByCode[c]), name: raw[c] ? raw[c].name : '' }; }) };
  }, _ledger: renderLedger, _best: renderBest, _salePrices: function () { return salePrices(); }, _normDate: normDate, _salesFileMap: function () { return salesFileMap(); }, _docNoKey: docNoKey, _buyPrices: function () { return buyPrices(); }, _saleRawMax: function () { var m = {}; invoices().forEach(function (v) { if (!v || (v.kind && v.kind !== 'sale')) return; (v.lines || []).forEach(function (l) { var c = normCode(l.item_code), p = num(l.price); if (!c || p == null || p <= 0) return; if (!m[c] || p > m[c].p) m[c] = { p: p, unit: String(l.unit || ''), no: String(v.number || '') }; }); }); return m; }, _srcNorm: srcNormalize, _missing: srcMissingCols, _blockingMissing: srcBlockingMissingCols, _headerRow: srcHeaderRowIndex, _srcApplyRows: srcApplyRows, _salesNet: salesNetVerified, _bakStockTotal: bakStockTotal, _stockFileTotals: stockFileTotals, _priceUnavail: priceUnavailableStats, _stockNormalize: stockNormalize, _stockRows: stockRowsAll, _salesItemLines: salesItemLines, _repFileAgg: repFileAgg, _plSrcInfo: function () { return __plSrc; }, _srcSet: function (id, rows, lines) { if (rows) __srcRows[id] = rows; if (lines) __srcLines[id] = lines; }, _srcGet: function () { return { rows: __srcRows, lines: __srcLines }; }, _srcDiffLog: srcDiffLog, _logSourceDiff: logSourceDiff, _num2: num2, _xlsx: xlsxDownload, _day: function () { return refDay(); }, printVia: printVia, _validateRaw: validateRaw, _custBalOf: function (c) { return custBalAsOf({ code: c }, ''); }, _custBal: custBal, _repNotes: function () { return REP_NOTES; }, _lateRows: lateRows, _repTable: repTable, _priceListRows: priceListRows, _purchSplit: purchLineSplit, _bakIngest: bakIngestAndApply, _autoPush: snapAutoPush, _pushState: snapPushState, _snapUp: snapUpload, _snapDown: snapDownload, _snapLocalSave: snapLocalSave, _snapLocalLoad: snapLocalLoad, _snapAudit: snapPathAudit, _snapDropRaw: snapDropRaw, _snapSilentSync: snapSilentSync, _snapNotifyState: function () { return { allowed: __notifyAllowed, afterMs: __notifyAfterMs, applied: __snapApplied && __snapApplied.sig || '' }; }, _snapMigrate: snapMigrate, _maybeMigrate: maybeMigrateLocal, _migResult: function () { return __migResult; }, _localStamp: localStamp, _localClear: localStoresClear, _archInfo: function () { return archGet().then(function (r) { return r ? { name: r.name, size: r.size, hasBlob: !!r.blob, blobSize: r.blob ? r.blob.size : 0, at: r.at, rawDroppedAt: r.rawDroppedAt || 0 } : null; }); }, _store: function () { return (root.navigator && root.navigator.storage && root.navigator.storage.estimate) ? root.navigator.storage.estimate() : Promise.resolve(null); }, _snapMetaRef: function () { try { var r = snapMetaDoc(); return { path: r.path, segs: String(r.path || '').split('/').filter(Boolean).length }; } catch (e) { return { err: String(e && e.message || e) }; } }, _snapChunkRef: function (n) { try { var r = snapDocRef(n); return { path: r.path, segs: String(r.path || '').split('/').filter(Boolean).length }; } catch (e) { return { err: String(e && e.message || e) }; } }, _fileKind: fileKind, _stmtAsk: askStatement, _pack: packSources, _unpack: unpackSources, _compare: askCompare, _alerts: askAlerts, _ask: askData, _askPeriod: askPeriod, _findEntity: findEntity, _invMath: invMath, _stmtMath: stmtMath, _stockMath: stockMath, _sql: sqlQuery, _sqlInit: sqlInit, _pdf: pdfFromNode, _fuse: fuseSuggest, _readXlsx: readXlsxFast, match: renderMatch, _reconcile: reconcileNow, _srcIngest: srcIngest, _matchKey: matchKey, _srcState: srcState, _stRows: stRows, _stDoc: stDoc, _bigCss: function(){return BIGDOC_CSS;}, _stResolve: stResolve, _invoiceDocBig: invoiceDocBig, _openInvoiceBig: openInvoiceBig, _statement: renderStatement, _stOpenFor: stOpenFor, _stShare: shareStatement, _pdfPages: pdfPagesFromNode, _stPeriod: function () { return stPeriodAll(); }, _icons: { paint: paintIcons, ensure: ensureLucide }, _archive: { saveFile: archiveSaveFile, get: archGet, del: archDel, box: renderArchiveBox, restore: archiveRestore, download: archiveDownload }, _showReports: function () { renderReports(); }, _invoiceDoc: invoiceDocHtml, _lastInv: function () { return root.__hsxLastInv || null; }, _reports: function () { return REPORTS; }, _openReport: function (id) { repId = id; renderReports(); }, _readBak: function (f) { showUpload(); setTimeout(function () { var inp = $('hsxUpInput'); if (inp) { try { var dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event('change')); } catch (e) {} } }, 50); }, suppliers: showSuppliers, prices: showPrices, diag: showDiag, schema: showSchema, reps: renderReps, late: renderLate, debts: renderDebts, aging: showAging, customers: showCustomers, _focus: function () { applyFocus(); }, _go: focusGo, _refreshCurrent: function () { var id = root.__hsxActiveView || ((document.querySelector('.view.active') || {}).id || ''); var key = Object.keys(__VIEW_IDS).filter(function (k) { return __VIEW_IDS[k] === id; })[0] || 'home'; return focusGo(key); }, _focusWatch: function () { applyFocusWatch(); }, upload: showUpload, backup: showBackup, vault: showVault, users: showUsers, messages: showMessages, login: showLogin, openParty: openParty, openInvoice: openInvoice, check: showCheck, _checkCounts: checkCounts, _asOf: balancesAsOf, _supBal: supBal, _custBalAsOf2: custBalAsOf, _asOfSig: asOfSig, _realInvoices: realInvoiceStats, _profit: profitNumbers, _paySplit: paySplit, anomaly: showAnomaly, _anomalyScan: anomalyScan, _vdiff: vdiffCompare, selfcheck: runSelfCheck };
})(window);
