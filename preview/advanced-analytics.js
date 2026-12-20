/* Advanced Analytics Module for Haj Salama Frozen Goods Platform
   Adds (strictly read-only, zero mutation, zero invented figures):
   1. rfm-pro: Customer RFM Segmentation (Recency, Frequency, Monetary) + CSV export
   2. abc-rop-pro: Item ABC Classification + Safety Stock & Reorder Point (interactive lead time) + CSV export
   3. forecast-pro: Next-month Sales Forecast as a RANGE (low / mid / high) using linear trend + residual SD
   4. line-audit-pro: Invoice line arithmetic audit (qty * price != line_total), header/line mismatch, negative balances, future dates + CSV export
   All numbers follow explicit source & period attribution; missing fields show «غير متاح» with the reason. */
(function (root) {
  'use strict';

  const DAY_MS = 86400000;

  function num(v) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() !== '') {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
    return NaN;
  }
  function n0(v) { const x = num(v); return Number.isFinite(x) ? x : 0; }
  function r2(v) { return Math.round(n0(v) * 100) / 100; }

  // Dot for thousands, comma for decimals (e.g. 1.235.569,00)
  /* الأرقام كلها بتنسيق واحد (numfmt.js): صحيح من غير كسور، وكسر بقرشين. */
  function fmtEuro(v, dec = 2) {
    const x = num(v);
    if (!Number.isFinite(x)) return 'غير متاح';
    if (root.HSBI_FMT_MONEY && (dec === 2 || dec === undefined)) return root.HSBI_FMT_MONEY(x);
    return x.toFixed(dec);
  }

  root.HSBI_ADV = { analyze, fmtEuro };

  // =========================================================================
  // UI Screens integrated into HSBI_AREAS
  // =========================================================================
  if (!root.HSBI_AREAS || typeof root.HSBI_AREAS.add !== 'function') return;

    function makeTable(headers, rows) {
    const wrap = document.createElement('div');
    wrap.className = 'adv-tbl-wrap';
    const tbl = document.createElement('table');
    tbl.className = 'adv-tbl';
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    for (const h of headers) { const th = document.createElement('th'); th.textContent = String(h); htr.appendChild(th); }
    thead.appendChild(htr); tbl.appendChild(thead);
    const tbody = document.createElement('tbody');
    if (!rows || !rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = Math.max(1, headers.length);
      td.style.textAlign = 'center'; td.textContent = 'لا توجد صفوف مطابقة.';
      tr.appendChild(td); tbody.appendChild(tr);
    } else {
      for (const r of rows) {
        const tr = document.createElement('tr');
        for (const cell of r) { const td = document.createElement('td'); td.textContent = String(cell ?? ''); tr.appendChild(td); }
        tbody.appendChild(tr);
      }
    }
    tbl.appendChild(tbody); wrap.appendChild(tbl);
    return wrap;
  }

  function makeBadge(txt, cls) {
    const b = document.createElement('span');
    b.className = 'sh-badge ' + (cls || '');
    b.textContent = txt;
    return b;
  }

  // Screen 1: RFM
  root.HSBI_AREAS.add(
    'rfm-pro',
    'تحليل RFM للعملاء',
    'ترتيب العملاء حسب آخر شراء (R)، عدد مرات الشراء (F)، وقيمة الشراء (M). المصدر: فواتير البيع والعملاء. قراءة فقط.',
    function (target, D, A) {
      const res = analyze(D);
      const wrap = A.block(target, 'توزيع شرائح العملاء (RFM)', 'المرجع: ' + res.refDate + ' | الفترة: ' + res.period);
      const grid = A.node('div', '', 'sh-grid');
      Object.entries(res.rfmCounts).forEach(([label, cnt]) => {
        const card = A.node('div', '', 'sh-card');
        card.append(A.node('div', label, 'hint'));
        card.append(A.node('div', String(cnt), 'sh-big'));
        grid.append(card);
      });
      wrap.append(grid);

      const ctrl = A.node('div', '', 'row');
      ctrl.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin:10px 0;';
      const search = document.createElement('input');
      search.type = 'search'; search.placeholder = 'ابحث باسم العميل أو الكود أو الشريحة...';
      search.style.cssText = 'flex:1;min-width:200px;padding:7px 10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      const exp = document.createElement('button');
      exp.type = 'button'; exp.className = 'btn'; exp.textContent = 'تصدير CSV';
      exp.onclick = () => downloadCsv('تحليل-RFM-' + res.refDate + '.csv',
        ['الكود', 'العميل', 'الرصيد', 'آخر شراء', 'أيام منذ آخر شراء', 'عدد الفواتير', 'صافي الشراء', 'R', 'F', 'M', 'المجموع', 'الشريحة'],
        res.rfmRows.map(x => [x.code, x.name, x.balance ?? 'غير متاح', x.lastSaleDate ?? 'غير متاح', x.recencyDays ?? 'غير متاح', x.salesCount, x.netSales, x.r ?? '-', x.f ?? '-', x.m ?? '-', x.score, x.segment]));
      ctrl.append(search, exp);
      wrap.append(ctrl);

      const tblWrap = A.node('div', '', '');
      function draw() {
        tblWrap.innerHTML = '';
        const q = search.value.trim().toLowerCase();
        const rows = res.rfmRows
          .filter(x => !q || x.name.toLowerCase().includes(q) || x.code.toLowerCase().includes(q) || x.segment.toLowerCase().includes(q))
          .slice(0, 200)
          .map(x => [
            x.code, x.name, x.balance !== null ? fmtEuro(x.balance) : 'غير متاح',
            x.lastSaleDate || 'غير متاح',
            x.recencyDays !== null ? String(x.recencyDays) : 'غير متاح',
            String(x.salesCount), fmtEuro(x.netSales),
            x.r !== null ? (x.r + '/' + x.f + '/' + x.m) : 'غير متاح',
            x.segment
          ]);
        tblWrap.append(makeTable(
          ['الكود', 'العميل', 'الرصيد', 'آخر شراء', 'منذ (يوم)', 'الفواتير', 'صافي الشراء', 'R/F/M', 'الشريحة'],
          rows
        ));
      }
      search.addEventListener('input', draw);
      draw();
      wrap.append(tblWrap);
    }
  );

  // Screen 2: ABC & Reorder Point
  root.HSBI_AREAS.add(
    'abc-rop-pro',
    'ABC وإعادة الطلب',
    'تصنيف الأصناف (A/B/C/واقف) وحساب مخزون الأمان ونقطة إعادة الطلب لكل صنف بناءً على متوسط البيع اليومي الفعلي والانحراف المعياري.',
    function (target, D, A) {
      let leadDays = 7;
      let filterCat = 'all';
      const wrap = A.block(target, 'تحليل ABC ونقطة إعادة الطلب ومخزون الأمان', 'اضبط مدة التوريد لتحديث نقطة إعادة الطلب فورًا (قراءة فقط ولا يعدّل المخزون).');

      const ctrl = A.node('div', '', '');
      ctrl.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0;';
      const lbl = A.node('label', 'مدة التوريد (يوم): ', 'hint');
      const ltInput = document.createElement('input');
      ltInput.type = 'number'; ltInput.min = '1'; ltInput.max = '120'; ltInput.value = String(leadDays);
      ltInput.style.cssText = 'width:70px;padding:6px 8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      lbl.append(ltInput);

      const sel = document.createElement('select');
      sel.style.cssText = 'padding:6px 8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      [['all', 'الكل'], ['A', 'فئة A'], ['B', 'فئة B'], ['C', 'فئة C'], ['واقف', 'واقف (0 بيع)'], ['reorder', 'يحتاج إعادة طلب']].forEach(([v, t]) => {
        const opt = document.createElement('option'); opt.value = v; opt.textContent = t; sel.append(opt);
      });
      const exp = document.createElement('button');
      exp.type = 'button'; exp.className = 'btn'; exp.textContent = 'تصدير CSV';
      ctrl.append(lbl, sel, exp);
      wrap.append(ctrl);

      const kpiBox = A.node('div', '', '');
      const tblBox = A.node('div', '', '');
      wrap.append(kpiBox, tblBox);

      function renderInner() {
        const res = analyze(D, { leadTimeDays: leadDays });
        exp.onclick = () => downloadCsv('تحليل-ABC-إعادة-الطلب-' + res.refDate + '.csv',
          ['الكود', 'الصنف', 'ABC', 'الرصيد', 'التكلفة', 'صافي الإيراد', 'حصة %', 'متوسط يومي', 'مخزون الأمان', 'نقطة إعادة الطلب', 'الحالة'],
          res.abcRows.map(x => [x.code, x.name, x.abc, x.qty ?? 'غير متاح', x.cost ?? 'غير متاح', x.soldRevenue, x.sharePct.toFixed(2), x.avgDaily ?? 'غير متاح', x.safetyStock ?? 'غير متاح', x.reorderPoint ?? 'غير متاح', x.needsReorder ? 'يحتاج طلب' : (x.ropReason || 'سليم')]));

        kpiBox.innerHTML = '';
        const g = A.node('div', '', 'sh-grid');
        [
          ['فئة A (~80%)', res.abcCounts.A],
          ['فئة B (~15%)', res.abcCounts.B],
          ['فئة C (~5%)', res.abcCounts.C],
          ['واقف (0 بيع)', res.abcCounts['واقف']],
          ['يحتاج إعادة طلب', res.reorderNeedCount],
          ['راكد (+90 يوم)', res.dormantCount],
        ].forEach(([t, v]) => {
          const c = A.node('div', '', 'sh-card');
          c.append(A.node('div', t, 'hint'));
          c.append(A.node('div', String(v), 'sh-big'));
          g.append(c);
        });
        kpiBox.append(g);

        tblBox.innerHTML = '';
        const rows = res.abcRows
          .filter(x => filterCat === 'all' ? true : (filterCat === 'reorder' ? x.needsReorder : x.abc === filterCat))
          .slice(0, 200)
          .map(x => [
            x.code, x.name, x.abc,
            x.qty !== null ? fmtEuro(x.qty) : 'غير متاح',
            fmtEuro(x.soldRevenue),
            x.safetyStock !== null ? fmtEuro(x.safetyStock, 1) : 'غير متاح',
            x.reorderPoint !== null ? fmtEuro(x.reorderPoint, 1) : 'غير متاح',
            x.needsReorder ? 'اطلب الآن' : (x.ropReason || 'سليم')
          ]);
        tblBox.append(makeTable(['الكود', 'الصنف', 'ABC', 'الرصيد', 'قيمة البيع', 'مخزون الأمان', 'نقطة إعادة الطلب', 'الحالة'], rows));
      }

      ltInput.addEventListener('change', () => { leadDays = Math.max(1, Math.min(120, Number(ltInput.value) || 7)); renderInner(); });
      sel.addEventListener('change', () => { filterCat = sel.value; renderInner(); });
      renderInner();
    }
  );

  // Screen 3: Forecast Range
  root.HSBI_AREAS.add(
    'forecast-pro',
    'توقّع المبيعات (مدى)',
    'توقّع مبيعات الشهر القادم كمدى (من كذا لكذا) باستخدام انحدار خطي ± هامش انحراف معياري، وليس رقمًا واحدًا مضمونًا.',
    function (target, D, A) {
      const res = analyze(D);
      const f = res.forecast;
      const wrap = A.block(target, 'مدى توقّع مبيعات الشهر القادم', f.available ? ('الفترة المستخدمة: ' + f.period + ' | المنهج: ' + f.method) : f.reason);
      if (f.available) {
        const g = A.node('div', '', 'sh-grid');
        [
          ['الشهر المتوقع', f.nextMonth],
          ['الحد الأدنى للمدى', fmtEuro(f.low)],
          ['القيمة الوسطى', fmtEuro(f.mid)],
          ['الحد الأعلى للمدى', fmtEuro(f.high)],
          ['الاتجاه العام', f.trend],
          ['الانحراف المعياري', fmtEuro(f.sd)],
        ].forEach(([t, v]) => {
          const c = A.node('div', '', 'sh-card');
          c.append(A.node('div', t, 'hint'));
          c.append(A.node('div', String(v), 'sh-big'));
          g.append(c);
        });
        wrap.append(g);
        wrap.append(A.node('p', 'تنبيه مهني: هذا مدى إحصائي تقريبي مبني فقط على المبيعات الشهرية المكتملة في النسخة، ولا يأخذ في الحسبان مواسم غير مسجلة أو تغيّر أسعار السوق.', 'hint'));
        wrap.append(makeTable(
          ['الشهر', 'إجمالي البيع', 'المرتجع', 'صافي البيع', 'عدد الفواتير'],
          f.baseMonths.map(x => [x.month, fmtEuro(x.sale), fmtEuro(x.ret), fmtEuro(x.net), String(x.count)])
        ));
      } else {
        wrap.append(A.node('p', 'غير متاح — ' + f.reason, 'hint'));
      }
    }
  );

  // Screen 4: Line-item & Header Arithmetic Audit
  root.HSBI_AREAS.add(
    'line-audit-pro',
    'فحص سطور الفواتير',
    'مراجعة حسابية لسطور الفواتير (كمية × سعر ≠ قيمة السطر)، ومقارنة رأس الفاتورة بمجموع سطورها، والأرصدة السالبة. لا تعدّل أي رقم تلقائيًا.',
    function (target, D, A) {
      const res = analyze(D);
      const wrap = A.block(target, 'ملخص الفحص الحسابي للسطور والرؤوس', 'المرجع: ' + res.refDate + ' | الفترة: ' + res.period);
      const g = A.node('div', '', 'sh-grid');
      [
        ['سطور كمية×سعر≠قيمة', res.lineErrors.length + ' سطر / ' + res.distinctErrorInvoices + ' فاتورة'],
        ['فواتير إجمالي≠سطور', res.headerMismatches.length],
        ['أرصدة عملاء سالبة', res.negativeBalances.length],
        ['فواتير بتاريخ مستقبلي', res.futureInvoices.length],
      ].forEach(([t, v]) => {
        const c = A.node('div', '', 'sh-card');
        c.append(A.node('div', t, 'hint'));
        c.append(A.node('div', String(v), 'sh-big'));
        g.append(c);
      });
      wrap.append(g);

      if (res.lineErrors.length) {
        const b1 = A.block(target, 'سطور بها فرق حسابي (كمية × سعر ≠ قيمة السطر)', 'يعرض حتى أول 200 سطر. اضغط تصدير CSV للحصول على القائمة الكاملة.');
        const exp = document.createElement('button');
        exp.type = 'button'; exp.className = 'btn'; exp.textContent = 'تصدير CSV كامل';
        exp.style.marginBottom = '8px';
        exp.onclick = () => downloadCsv('فروقات-سطور-الفواتير-' + res.refDate + '.csv',
          ['فاتورة', 'التاريخ', 'العميل', 'الصنف', 'كمية', 'سعر', 'المتوقع', 'الفعلي', 'الفرق'],
          res.lineErrors.map(e => [e.inv, e.date, e.customer, e.item, e.qty, e.price, e.expected, e.actual, e.diff]));
        b1.append(exp);
        b1.append(makeTable(
          ['فاتورة', 'التاريخ', 'الصنف', 'كمية', 'سعر', 'المتوقع', 'الفعلي', 'الفرق'],
          res.lineErrors.slice(0, 200).map(e => [e.inv, e.date, e.item, fmtEuro(e.qty), fmtEuro(e.price), fmtEuro(e.expected), fmtEuro(e.actual), fmtEuro(e.diff)])
        ));
      } else {
        wrap.append(makeBadge('✓ جميع السطور سليمة حسابيًا', ''));
      }

      if (res.headerMismatches.length) {
        const b2 = A.block(target, 'فواتير لا يطابق إجماليها مجموع سطورها', '');
        b2.append(makeTable(
          ['فاتورة', 'التاريخ', 'العميل', 'إجمالي الرأس', 'مجموع السطور', 'الفرق'],
          res.headerMismatches.slice(0, 200).map(h => [h.inv, h.date, h.customer, fmtEuro(h.headerTotal), fmtEuro(h.linesSum), fmtEuro(h.diff)])
        ));
      }
    }
  );
})(typeof window !== 'undefined' ? window : globalThis);
