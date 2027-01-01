/* hsx-print.js — أوراق الطباعة (فاتورة · كشف حساب · معاينة/PDF) — v625
   خرجت من hsx7.js (المحرك) عشان حجمه ينزل والفتحة الأولى تبقى أسرع.
   المحرك بيحمّلها في الخلفية بعد الإقلاع وبيحقن فيها الدوال المشتركة (api).
   الشكل والـHTML المطبوع زي ما هما بالحرف — أي فرق = فشل في اختبار الـsnapshots. */
(function (root) {
  var api = null;
  function ready() { return !!api; }
  function init(a) { api = a || null; }
  function need() { if (!api) throw new Error('hsx-print: مش مهيّأة'); }

  function invoiceDocHtml(v) {
    if (!v) return '';
    var ki = api.docKind(v);
    var isBuy = ki.isBuy;
    var lines = v.lines || [];
    var title = ki.badge + ' رقم ' + String(v.number || '');
    /* الاسم من بطاقة العميل/المورد لو الفاتورة مش شايلة اسم —
       «الطرف: 1» رقم لوحده مش بيقول حاجة للمندوب ولا للعميل. */
    var partyName = String((isBuy ? v.supplier_name : v.customer_name) || '').trim();
    if (!partyName) {
      var pcard = isBuy ? api.supplierRow(v.supplier_code) : api.customerRow(v.customer_code);
      partyName = pcard && String(pcard.name || '').trim() ? String(pcard.name).trim() : '';
    }
    var party = partyName || (isBuy ? (v.supplier_code || '') : (v.customer_code || ''));
    /* نفس قاعدة الورقة: صفر «غير متاح» · عمود «عدد» شرطي · الفراغ «—» */
    var lineCnt = lines.map(function (l) {
      var q = api.num(l.qty), qb = api.num(l.qty_base);
      return (qb !== null && q !== null && q > 0 && qb > q) ? (Math.round((qb / q) * 1000) / 1000) : api.packFromName(l.item_name);
    });
    var hasPack = lineCnt.some(function (x) { return x != null; });
    var rows = lines.map(function (l, i) {
      var q = api.num(l.qty), p = api.num(l.price);
      var cnt = lineCnt[i];
      var tot = api.num(l.total); if (tot === null && q !== null && p !== null) tot = q * p;
      return '<tr><td>' + (i + 1) + '</td><td>' + api.esc(l.item_name || l.item_code || '') + '</td>' +
        '<td>' + (q == null ? '—' : api.money(q)) + '</td><td>' + api.esc(l.unit || '—') + '</td>' +
        (hasPack ? ('<td>' + (cnt == null ? '—' : api.money(cnt)) + '</td>') : '') +
        '<td>' + (p == null ? '—' : api.money(p)) + '</td>' +
        '<td>' + (tot == null ? '—' : api.money(tot)) + '</td></tr>';
    }).join('');
    var dm2 = api.docMoney(v);
    var total = dm2.total;
    var paid = dm2.paid;
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + api.esc(title) + '</title><style>' +
      'body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;padding:22px;color:#111}' +
      '.h{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:14px}' +
      '.h h1{font-size:18px;margin:0}.h .m{font-size:12px;color:#444}' +
      /* v590 (جولة 28): اسم/كود/صنف من غير مسافات أطول من عرض الورقة بيكسر A4
         (scrollWidth 866 مقابل 794). نفس قاعدة المستند الكبير: الكلمة الطويلة تتقصّ. */
      '.meta{display:flex;flex-wrap:wrap;gap:14px;font-size:13px;margin-bottom:12px;overflow-wrap:anywhere;word-break:break-word}.meta b{font-weight:700}.meta span{overflow-wrap:anywhere;word-break:break-word}' +
      '.note{margin:0 0 12px;padding:6px 10px;background:#fff8e1;border:1px solid #f0d58c;border-radius:6px;font-size:12.5px;overflow-wrap:anywhere;word-break:break-word}' +
      'table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #cbd5e1;padding:6px;text-align:right;overflow-wrap:anywhere;word-break:break-word}' +
      'th{background:#f1f5f9}td:nth-child(1){width:34px;text-align:center}' +
      '.tot{margin-top:12px;font-size:14px}.tot div{display:flex;justify-content:space-between;border-top:1px solid #e2e8f0;padding:5px 0}' +
      '.tot .big{font-weight:800;font-size:16px;border-top:2px solid #111}' +
      '.f{margin-top:16px;font-size:11px;color:#64748b}' +
      '@media print{@page{size:A4;margin:12mm}}</style></head><body>' +
      '<div class="h"><div><img src="' + api.logoUrl() + '" alt="' + api.esc(api.companyName()) + '" style="width:74px;height:auto;display:block;margin:0 0 6px">' +
      '<h1>' + api.esc(api.companyName()) + '</h1><div class="m">' + api.esc(title) + '</div></div>' +
      '<div class="m">' + api.esc(api.normDate(v.date) || '') + '</div></div>' +
      '<div class="meta"><span><b>الطرف:</b> ' + api.esc(party || '—') + '</span>' +
      '<span><b>الكود:</b> ' + api.esc(String(isBuy ? (v.supplier_code || '—') : (v.customer_code || '—'))) + '</span>' +
      '<span><b>النوع:</b> ' + api.esc(ki.badge) + '</span>' +
      '<span><b>عدد السطور:</b> ' + lines.length + '</span>' +
      (api.repByNotes(v) ? '<span><b>المندوب:</b> ' + api.esc(api.repByNotes(v)) + '</span>' : '') + '</div>' +
      (rows ? '<table><thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>الوحدة</th>' + (hasPack ? '<th>عدد</th>' : '') + '<th>السعر</th><th>الإجمالي</th></tr></thead><tbody>' + rows + '</tbody></table>'
        : '<div>لا توجد أصناف مسجّلة لهذا المستند.</div>') +
      (api.noteOfInvoice(v) ? '<div class="note"><b>ملاحظات:</b> ' + api.esc(api.noteOfInvoice(v)) + '</div>' : '') +
      /* v407 — الورقة كانت بتحسب «باقي = فاتورة − سداد» بس، من غير القديم، وبتطلع سالب.
         بقت بنفس حساب النافذة على الشاشة: api.invMath(إجمالي، سداد، قديم) — نفس الأرقام بالقرش. */
      (function () {
        var __prior = 0; try { __prior = api.priorBalance(v) || 0; } catch (ePr) { __prior = 0; }
        var __m = api.invMath(total, paid, __prior);
        var __dueTxt = (__m.due < 0) ? 0 : __m.due;
        var __aft = Math.round((__m.prior + __m.total - __m.paid) * 100) / 100;
        return '<div class="tot"><div><span>الرصيد قبل المعاملة</span><b>' + api.money(__m.prior) + '</b></div>' +
          '<div><span>الرصيد بعد المعاملة</span><b>' + api.money(__aft) + '</b></div>' +
          '<div><span>فاتورة</span><b>' + api.money(__m.total) + '</b></div>' +
          '<div><span>قديم</span><b>' + api.money(__m.prior) + '</b></div>' +
          '<div><span>الإجمالي</span><b>' + api.money(__m.sum) + '</b></div>' +
          '<div><span>سداد</span><b>' + api.money(__m.paid) + '</b></div>' +
          '<div class="big"><span>' + (isBuy ? 'الباقي للمورد' : 'باقي') + '</span><b>' + api.money(__dueTxt) + '</b></div></div>' +
          /* v587 (جولة 24): العنوان لازم يطابق الرقم المكتوب بالحروف — «قيمة الفاتورة» هي
             إجمالي الفاتورة، و«الباقي» سطر تاني. قبل كده كان سطر واحد بيلفظ رقم تاني. */
          (function () {
            var __wInv = api.tfqWords(__m.total), __wDue = __dueTxt > 0 ? api.tfqWords(__dueTxt) : '';
            if (!__wInv && !__wDue) return '';
            return '<div class="tot" style="font-size:12px;color:#334155">' +
              (__wInv ? ('<div><span>قيمة الفاتورة كتابة</span><b>' + api.esc(__wInv) + '</b></div>') : '') +
              (__wDue ? ('<div><span>الباقي كتابة</span><b>' + api.esc(__wDue) + '</b></div>') : '') +
              '</div>';
          })() +
          (__m.over > 0 ? ('<div class="note">دفع زيادة: <b>' + api.money(__m.over) + '</b> — السداد أكبر من المستحق.</div>') : '');
      })() +
      (api.noteText(v.notes) ? '<div class="f"><b>ملاحظة:</b> ' + api.esc(api.noteText(v.notes)) + '</div>' : '') +
      '<div class="f">طُبعت من منصة الحاج سلامة · ' + api.esc(new Date().toLocaleString('ar-EG')) + '</div>' +
      '</body></html>';
  }

  function openPrintSheet(html, title, expectedScreenText) {
    html = api.docSanitize(html);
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
      '<div class="hsx-print-controls" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:#16324f;color:#fff"><b>' + api.esc(title || 'معاينة الطباعة') + '</b><div style="display:flex;gap:8px"><button type="button" class="chip" id="hsxPrintPdf" aria-label="تنزيل PDF">PDF</button><button type="button" class="chip" id="hsxPrintNow" aria-label="طباعة المعاينة">طباعة</button><button type="button" class="chip" id="hsxPrintClose" aria-label="إغلاق المعاينة">إغلاق</button></div></div>' +
      '<div class="hsx-print-preview" style="overflow:auto;padding:16px;direction:rtl;background:#fff;color:#111">' + (html || '') + '</div></div>';
    document.body.appendChild(sheet); document.body.style.overflow = 'hidden';
    if (expectedScreenText != null) {
      /* v289: المقارنة بقت على النص المطبَّع (مسافات/سطور زيادة بتختلف بين الشاشة وHTML)
         — الفشل القديم كان بيمنع المعاينة كلها على الموبايل. المحتوى الناقص فعلاً بيتسجل
         في الكونسول بس، والمعاينة بتفتح. */
      var printBody = sheet.querySelector('.hsx-print-body');
      var __norm = function (t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); };
      if (!printBody || __norm(printBody.textContent) !== __norm(expectedScreenText)) {
        console.warn('print preview text differs from the active screen (opened anyway)');
      }
    }
    var close = sheet.querySelector('#hsxPrintClose'), print = sheet.querySelector('#hsxPrintNow');
    if (close) close.onclick = function () { api.closePrintSheet(); };
    if (print) print.onclick = function () { try { root.print(); } catch (e) { api.toast('تعذرت الطباعة من المتصفح', 'warn'); } };
    var pdfBtn = sheet.querySelector('#hsxPrintPdf');
    if (pdfBtn) pdfBtn.onclick = function () {
      pdfBtn.disabled = true; var oldTxt = pdfBtn.textContent; pdfBtn.textContent = 'بيجهّز…';
      var done = function () { pdfBtn.disabled = false; pdfBtn.textContent = oldTxt; };
      /* v287: نفس مسار الـBlob المستخدم في المشاركة — تنزيل مباشر باسم فيه الشاشة والتاريخ. */
      api.pdfMakeBlob(html).then(function (blob) {
        try {
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = api.pdfName(title || 'document').replace(/\.pdf$/i, '') + '.pdf';
          document.body.appendChild(a); a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
          api.toast('اتنزّل PDF');
        } catch (eDl) { api.toast('تنزيل PDF فشل', 'error'); }
        done();
      }).catch(function () {
        api.pdfFromHtml(html, api.pdfName(title || 'document'), function () { done(); });
      });
    };
    sheet.onclick = function (ev) { if (ev.target === sheet) api.closePrintSheet(); };
    sheet.onkeydown = function (ev) { if (ev.key === 'Escape') { ev.preventDefault(); api.closePrintSheet(); } };
    if (print) print.focus(); else sheet.focus();
    return true;
  }

  function statementPrintHtml(pp) {
    /* v801: المطبوع بياخد القروش — العلم بيرفع طول بناء الـHTML وبعدها بيترجع.
       v810 (بلوكر 1/1: «لهم 6,847.00» على الشاشة بعد طباعة): الرجوع بقى في finally،
       فلو البناء رمى استثناء العلم مش بيفضل مرفوع ويعطّل «من غير .00» على كل الشاشات. */
    var __prevPM = root.__hsxPrintMoney, __prevAt = root.__hsxPrintAt;
    try { root.__hsxPrintMoney = true; root.__hsxPrintAt = Date.now(); } catch (ePM) { }
    try {
    /* v584: نفس الحكاية — السطر لازم يكون جاهز وقت بناء الورقة. */
    if (root.HSX_TFQ && !(root.HSX_TFQ.ready && root.HSX_TFQ.ready())) {
      try { root.HSX_TFQ.load && root.HSX_TFQ.load(); } catch (eSTL) { }
    }
    var today = new Date(), dp = function (n) { return (n < 10 ? '0' : '') + n; };
    var todayTxt = dp(today.getDate()) + '/' + dp(today.getMonth() + 1) + '/' + today.getFullYear();
    /* v780 (تعليق الطباعة): حارس مصفوفة + سقف صفوف + علامات. لو الصفوف جاية كائن
       مش مصفوفة، أو عددها ضخم، بنقطع ونقول للمستخدم بدل ما نقفل الخيط. */
    var rows = Array.isArray(pp && pp.rows) ? pp.rows.slice() : [];
    var __truncated = 0;
    if (rows.length > 800) { __truncated = rows.length - 800; rows = rows.slice(0, 800); }
    try { if (root.HSX && root.HSX._traceMark) root.HSX._traceMark('print:rows', Date.now()); } catch (ePR) { }
    var wordType = function (t) {
      if (t === 'opening') return 'رصيد افتتاحي';
      if (t === 'payment') return 'دفعة';
      if (t === 'return') return 'مرتجع';
      return pp.isSup ? 'فاتورة شراء' : 'فاتورة بيع';
    };
    var bodyRows = rows.map(function (r) {
      return '<tr>' +
        '<td>' + api.esc(r.type === 'opening' ? '—' : (r.date || '')) + '</td>' +
        '<td>' + api.esc(wordType(r.type)) + '</td>' +
        '<td>' + api.esc(String(r.number || '—')) + '</td>' +
        '<td class="n">' + (Number(r.amount) ? api.money(Math.abs(Number(r.amount))) : '—') + '</td>' +
        '<td class="n">' + (Number(r.paid) ? api.money(Math.abs(Number(r.paid))) : '—') + '</td>' +
        '<td class="n">' + api.money(Math.abs(Number(r.before) || 0)) + '</td>' +
        '<td class="n">' + api.money(Math.abs(Number(r.after) || 0)) + '</td>' +
        '</tr>';
    }).join('');
    var html = '<div dir="rtl">' +
      '<div style="display:flex;align-items:center;gap:10px;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:10px">' +
      '<img src="' + api.logoUrl() + '" alt="" style="width:56px;height:auto;display:block">' +
      '<div><h1 style="font-size:18px;margin:0">' + api.esc(api.companyName()) + '</h1>' +
      '<div style="font-size:11px;color:#555">الحاج سلامة للمجمدات</div></div></div>' +
      '<h2 style="font-size:16px;margin:0 0 6px">كشف حساب ' + api.esc(pp.label || '') + ': ' + api.esc(pp.name) + ' — كود ' + api.esc(pp.code) + '</h2>' +
      '<div style="font-size:12px;color:#444;margin-bottom:10px">الفترة: ' + api.esc(pp.period || 'كل الفترة') + ' · تاريخ الطباعة: ' + todayTxt + '</div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:12px">' +
      '<thead><tr><th>التاريخ</th><th>النوع</th><th>رقم المستند</th><th>مدين</th><th>دائن</th><th>الرصيد قبل</th><th>الرصيد بعد</th></tr></thead>' +
      '<tbody>' + bodyRows + '</tbody></table>' +
      '<div style="margin-top:10px;font-size:14px;font-weight:800">الرصيد النهائي: ' + api.money(Math.abs(Number(pp.closing) || 0)) + '</div>' +
      (__truncated ? ('<div style="margin-top:6px;font-size:11px;color:#b45309">اتعرض أول 800 حركة فقط — فيه ' + __truncated + ' حركة زيادة. ضيّق الفترة عشان تشوفها كلها.</div>') : '') +

      /* v584: المبلغ كتابة أسفل الرصيد النهائي — «— دائن» لو الرصيد سالب (لينا عنده). */
      (function () {
        var cl = Number(pp.closing) || 0;
        if (!cl) return '';
        try {
          if (!root.HSX_TFQ || !root.HSX_TFQ.line) return '';
          var __w = api.tfqWords(Math.abs(cl));
          if (!__w) return '';
          return '<div style="margin-top:4px;font-size:12px;color:#334155">الرصيد النهائي كتابة: ' + api.esc(__w) + '</div>';
        } catch (eCL) { return ''; }
      })() +
      '</div>';
    return { html: html, title: 'كشف حساب · ' + pp.name, body: pp.name + ' — ' + rows.length + ' حركة' };
    } finally {
      try { root.__hsxPrintMoney = __prevPM; root.__hsxPrintAt = __prevAt; } catch (ePM2) { }
    }
  }

  root.HSX_PRINT = {
    version: 'v625',
    ready: ready,
    init: init,
    invoiceDocHtml: function (v) { need(); return invoiceDocHtml(v); },
    statementPrintHtml: function (pp) { need(); return statementPrintHtml(pp); },
    openPrintSheet: function (h, t, e) { need(); return openPrintSheet(h, t, e); }
  };
})(window);
