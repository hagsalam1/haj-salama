/* Accounting Modules (Purchases, Suppliers, Warehouses/Branches, Cash, Banks, Expenses, Employees/Reps).
   Displays REAL extracted records dynamically from mdf-ext.js (v2.1.0-buy-decoded)
   with exact binary-decoded invoice_buy and supplier balances = purchases - paid. */
(function (root) {
  'use strict';
  if (!root.HSBI_AREAS) return;

  const fmtMoney = (v) => (root.HSBI_FMT_MONEY ? root.HSBI_FMT_MONEY(v) : (Number.isFinite(Number(v)) ? String(Number(v)) : '—'));

  const modules = [
    { id: 'purchases', tab: 'purchases', title: 'فواتير الشراء والمدفوعات', desc: 'أسعار الشراء مقابل سعر البيع لكل صنف، وفواتير الشراء والإجمالي والمدفوع والباقي.', tables: ['invoice_buy', 'invoice'], extKey: 'invoice_buy',
      note: 'تم فك تخطيط السجلات الثنائي لجدول invoice_buy بالكامل واستخراج رقم الفاتورة، التاريخ، المورد، الإجمالي، المدفوع، والباقي مباشرةً من الباك أب.' },
    { id: 'suppliers', tab: 'purchases', title: 'أرصدة الموردين', desc: 'دليل الموردين والأرصدة (المشتريات − المدفوعات) والحركة.', tables: ['supplier', 'invoice_buy'], extKey: 'supplier',
      note: 'تم حساب رصيد كل مورد مباشرةً من جدول invoice_buy بالمعادلة: الرصيد = المشتريات (Creditor) − المدفوعات (debtor).' },
    { id: 'warehouses', title: 'المخازن والفروع', desc: 'المخازن والفروع والتصنيفات ووحدات القياس.', tables: ['store', 'branch', 'inventory', 'categorey', 'unit', 'invoice_conversion'], extKey: 'store',
      note: 'يتم استخراج أسماء المخازن والفروع والتصنيفات ووحدات القياس فعليًا من الباك أب. مطابقة معادلة أول المدة + الوارد − المنصرف = الختامي تنتظر ربط التحويلات والوحدات المؤكدة.' },
    { id: 'cash', title: 'الخزنة', desc: 'أرصدة الخزائن والوارد والمنصرف والتحويلات.', tables: ['kzna', 'kazna2', 'kazna_move', 'kz_tahweel'], extKey: 'kzna',
      note: 'تم رصد جدول الخزائن (kzna) وحركاتها (kazna_move) فعليًا من فهرس SQL Server.' },
    { id: 'banks', title: 'البنوك والشيكات', desc: 'الحسابات البنكية والإيداعات والسحوبات والشيكات.', tables: ['bank', 'bank_move', 'shek', 'shek2'], extKey: 'shek',
      note: 'سجلات جدول الشيكات (shek) تُحصى فعليًا من الباك أب؛ جدول الحسابات البنكية (bank) فارغ (0 صفوف) في نسخة 2026-12-09.' },
    { id: 'expenses', title: 'المصروفات', desc: 'بنود المصروفات والحركات اليومية وربطها بالخزنة والفرع.', tables: ['expenses', 'expenses2'], extKey: 'expenses',
      note: 'تم رصد دليل بنود المصروفات وجدول الحركات (expenses2) فعليًا من فهرس SQL Server.' },
    { id: 'employees', title: 'الموظفون والمناديب', desc: 'دليل الموظفين وربط المبيعات والتحصيلات والمسؤوليات.', tables: ['employee', 'login_program'], extKey: 'employee',
      note: 'يتم استخراج بيانات الموظفين الفعلية مباشرةً من الباك أب. ربط كل مندوب بفواتير البيع والتحصيلات ينتظر حقل كود المندوب المؤكد داخل الفواتير.' }
  ];

  const STATUS_TEXT = {
    mapped: 'مستخرج ومنظم (parse.wasm)',
    needs_mapping: 'مفكوك ومستخرج عبر mdf-ext.js',
    catalog_only: 'ظاهر في الفهرس فقط (بلا رأس بيانات)'
  };

  for (const item of modules) {
    root.HSBI_AREAS.add(item.id, item.title, item.desc, function (target, D, A) {
      const catalog = Array.isArray(D.meta && D.meta.source_tables) ? D.meta.source_tables : [];
      const found = item.tables.map(name => catalog.find(t => t.name === name)).filter(Boolean);
      const ext = D.ext || null;
      const extRows = ext && ext.tables && Array.isArray(ext.tables[item.extKey]) ? ext.tables[item.extKey] : [];
      const extCount = ext && ext.counts && typeof ext.counts[item.extKey] === 'number' ? ext.counts[item.extKey] : null;
      const buyInvoices = ext && Array.isArray(ext.buy_invoices) ? ext.buy_invoices : [];
      const suppliersList = ext && Array.isArray(ext.suppliers) ? ext.suppliers : [];
      const buySummary = ext && ext.buy_summary ? ext.buy_summary : null;

      const b = A.block(target, 'حالة بيانات: ' + item.title, item.note);

      if (item.id === 'purchases') {
        /* أسعار الشراء مقابل البيع — من نفس سطور الفواتير (price_buy مقابل price).
           المقارنة بتتم بس لما السطر يكون بنفس وحدة الصنف المسجّلة في جدول الأصناف؛
           لو الأسعار بتاعة وحدة تانية (كرتونة مقابل قطعة) بنقول كده وما بنحسبهاش خسارة. */
        const itemsByCode = new Map((D.items || []).map(i => [String(i.code), i]));
        const agg = new Map();
        for (const v of (D.invoices || [])) {
          for (const l of (v.lines || [])) {
            const code = String(l.item_code == null ? '' : l.item_code);
            const q = Number(l.qty) || 0;
            const buy = Number(l.price_buy);
            const sale = Number(l.price);
            if (!code || !(q > 0)) continue;
            const e = agg.get(code) || { code, name: l.item_name || '', qty: 0, buyValue: 0, saleValue: 0, lastDate: '', lastBuy: null, lastSale: null };
            if (buy > 0) { e.buyValue += buy * q; e.qty += q; }
            if (sale > 0) e.saleValue += sale * q;
            const d = String(v.date || '');
            if (d && d >= e.lastDate) { e.lastDate = d; if (buy > 0) e.lastBuy = buy; if (sale > 0) e.lastSale = sale; }
            agg.set(code, e);
          }
        }
        const rowsAll = [];
        let compared = 0, differentUnit = 0, noBuy = 0;
        for (const e of agg.values()) {
          if (!(e.qty > 0) || !(e.saleValue > 0)) { noBuy++; continue; }
          const it = itemsByCode.get(e.code) || {};
          const avgBuy = e.buyValue / e.qty;
          const avgSale = e.saleValue / e.qty;
          const unit = String(it.unit || '').trim();
          const refSale = Number(it.price);
          const ratio = refSale > 0 && avgSale > 0 ? avgSale / refSale : null;
          const sameUnit = ratio != null && ratio >= 0.75 && ratio <= 1.33;
          if (!sameUnit) { differentUnit++; }
          else compared++;
          rowsAll.push({
            name: it.name || e.name || ('صنف ' + e.code),
            unit, avgBuy, avgSale, lastBuy: e.lastBuy, lastSale: e.lastSale, lastDate: e.lastDate,
            sameUnit, margin: sameUnit ? avgSale - avgBuy : null,
            pct: sameUnit && avgSale > 0 ? ((avgSale - avgBuy) / avgSale) * 100 : null,
            buyValue: e.buyValue
          });
        }
        const rowsSorted = rowsAll.sort((a, b) => b.buyValue - a.buyValue);
        const pb = A.block(target, 'أسعار الشراء مقابل سعر البيع لكل صنف', 'المصدر: price_buy و price من سطور الفواتير، والمقارنة بس لما الوحدة تكون نفس وحدة الصنف.');
        const losses = rowsSorted.filter(r => r.sameUnit && r.margin != null && r.margin < 0).length;
        /* فرق فوق 150% بين الشراء والبيع: علامة خفيفة «راجع الوحدة». الصنف بيفضل في
           العدّاد زي ما هو — العلامة تنبيه للمراجعة، مش استبعاد. */
        const bigDiffOf = r => r.sameUnit && r.avgBuy > 0 && Math.abs(r.avgSale - r.avgBuy) / r.avgBuy * 100 > 150;
        const bigDiff = rowsSorted.filter(bigDiffOf).length;
        const money2 = v => (root.HSBI_FMT_MONEY ? root.HSBI_FMT_MONEY(v) : Number(v).toFixed(2));
        rowsSorted.slice(0, 40).forEach(function (r) {
          const row = A.node('div', null, 'item');
          row.style.padding = '8px 10px';
          const left = A.node('span');
          left.append(A.node('b', r.name));
          if (r.unit) {
            const u = A.node('span', ' · ' + r.unit, 'mut');
            u.style.fontSize = '12px';
            left.append(u);
          }
          const sub = A.node('span', 'شراء ' + money2(r.avgBuy) + ' · بيع ' + money2(r.avgSale)
            + (r.lastBuy != null ? ' · آخر سعر شراء ' + money2(r.lastBuy) : '')
            + (r.lastSale != null ? ' · آخر سعر بيع ' + money2(r.lastSale) : '')
            + (r.lastDate && root.HSBI_REPORT && root.HSBI_REPORT.date ? ' · آخر حركة ' + root.HSBI_REPORT.date(r.lastDate) : ''), 'mut');
          sub.style.display = 'block';
          sub.style.fontSize = '12px';
          left.append(sub);
          if (!r.sameUnit) {
            const tag = A.node('div', 'مقارنة غير متاحة — الوحدات مختلفة', 'hint');
            tag.style.color = '#9a6a00';
            tag.style.fontWeight = '700';
            tag.style.marginTop = '2px';
            left.append(tag);
          } else if (bigDiffOf(r)) {
            const tag = A.node('div', 'راجع الوحدة — الفرق بين الشراء والبيع فوق 150%', 'hint');
            tag.style.color = '#8a5a00';
            tag.style.fontWeight = '700';
            tag.style.marginTop = '2px';
            left.append(tag);
          }
          const badge = A.node('b', r.sameUnit ? (r.pct == null ? '—' : Number(r.pct).toFixed(1) + '%') : '—');
          badge.style.whiteSpace = 'nowrap';
          badge.style.fontSize = '14px';
          badge.style.color = r.sameUnit ? (r.margin < 0 ? 'var(--debt)' : 'var(--ok)') : 'var(--mut)';
          row.append(left, badge);
          pb.append(row);
        });
        pb.append(A.node('p',
          'اتقارن ' + compared + ' صنف (نفس وحدة الصنف) · ' + differentUnit + ' صنف مقارنتهم غير متاحة لأن الأسعار بوحدة تانية (كرتونة مقابل قطعة مثلاً) · ' + noBuy + ' صنف من غير سعر شراء مسجّل. ' +
          (losses ? losses + ' صنف بيتباع بأقل من شراءه.' : 'مفيش صنف بيتباع بأقل من شراءه في المقارنات المتاحة.') +
          (bigDiff ? ' و' + bigDiff + ' صنف فرق سعره فوق 150% وعليه علامة «راجع الوحدة» (بيفضل في العدّاد).' : ''),
          'hint'));
      }
      if (item.id === 'purchases' && buyInvoices.length) {
        if (buySummary) {
          b.append(A.node('p',
            'إجمالي الحركات: ' + buySummary.totalRows.toLocaleString('en-US') +
            ' · إجمالي المشتريات: ' + fmtMoney(buySummary.totalPurchases) +
            ' · إجمالي المدفوع: ' + fmtMoney(buySummary.totalPaid) +
            ' · صافي الرصيد: ' + fmtMoney(buySummary.netBalance) +
            ' · الرصيد الموجب: ' + fmtMoney(buySummary.positiveBalance) +
            ' (' + buySummary.positiveCount.toLocaleString('en-US') + ' مورد)',
            'note ok'
          ));
        }

        const sortedInvoices = buyInvoices.slice().sort((x, y) => {
          const da = String(x.date || '');
          const db = String(y.date || '');
          if (db !== da) return db.localeCompare(da);
          return (Number(y.id) || 0) - (Number(x.id) || 0);
        });

        const maxRows = 300;
        const rows = sortedInvoices.slice(0, maxRows).map(bi => [
          bi.number || String(bi.id || ''),
          bi.date || '',
          bi.supplier_name || ('مورد #' + (bi.supplier_code || '')),
          Number(bi.creditor) || 0,
          Number(bi.debtor) || 0,
          Number(bi.remaining) || 0
        ]);

        A.table(b, A.model(D, 'فواتير الشراء وحركات السداد للموردين (' + buyInvoices.length.toLocaleString('en-US') + ' حركة)',
          [
            ['رقم الفاتورة', 'text', .14],
            ['التاريخ', 'text', .14],
            ['المورد', 'text', .30],
            ['الإجمالي', 'money', .14],
            ['المدفوع', 'money', .14],
            ['الباقي', 'money', .14]
          ],
          rows,
          {
            notes: [
              'المعروض أحدث ' + Math.min(maxRows, sortedInvoices.length).toLocaleString('en-US') + ' حركة من أصل ' + sortedInvoices.length.toLocaleString('en-US') + ' حركة مفكوكة بالكامل من جدول invoice_buy.',
              'الباقي = الإجمالي (Creditor) − المدفوع (debtor).'
            ]
          }
        ));
      } else if (item.id === 'suppliers' && suppliersList.length) {
        if (buySummary) {
          b.append(A.node('p',
            'عدد الموردين: ' + buySummary.totalSuppliers.toLocaleString('en-US') +
            ' · إجمالي المشتريات: ' + fmtMoney(buySummary.totalPurchases) +
            ' · إجمالي المدفوعات: ' + fmtMoney(buySummary.totalPaid) +
            ' · صافي الرصيد: ' + fmtMoney(buySummary.netBalance) +
            ' · أرصدة موجبة (له علينا): ' + fmtMoney(buySummary.positiveBalance) +
            ' (' + buySummary.positiveCount.toLocaleString('en-US') + ' مورد)',
            'note ok'
          ));
        }

        const rows = suppliersList.map(s => [
          String(s.code),
          s.name || ('مورد #' + s.code),
          Number(s.rows) || 0,
          Number(s.purchases) || 0,
          Number(s.paid) || 0,
          Number(s.discount) || 0,
          Number(s.balance) || 0
        ]);

        A.table(b, A.model(D, 'أرصدة الموردين المحسوبة من invoice_buy (' + suppliersList.length.toLocaleString('en-US') + ' مورد)',
          [
            ['الكود', 'text', .08],
            ['المورد', 'text', .28],
            ['الحركات', 'number', .09],
            ['المشتريات', 'money', .14],
            ['المدفوع', 'money', .14],
            ['الخصم', 'money', .11],
            ['الرصيد', 'money', .16]
          ],
          rows,
          {
            notes: [
              'معادلة رصيد المورد: الرصيد = المشتريات (Creditor) − المدفوعات (debtor).',
              'الأرقام مستخرجة مباشرةً من الجدول الثنائي invoice_buy بدون أي أرقام ثابتة.'
            ]
          }
        ));
      } else {
        if (extCount !== null) {
          b.append(A.node('p', 'عدد السجلات الفعلي المرصود في ملف الباك أب لجدول (' + item.extKey + '): ' + extCount.toLocaleString('en-US') + ' صفًا.', 'note ok'));
        }

        if (extRows.length) {
          const displayTitle = item.id === 'suppliers' ? 'دليل الموردين المستخرج من المصدر'
            : item.id === 'employees' ? 'دليل الموظفين المستخرج من المصدر'
            : item.id === 'warehouses' ? 'المخازن المستخرجة من المصدر'
            : item.id === 'expenses' ? 'بنود المصروفات المستخرجة من المصدر'
            : 'عيّنة السجلات المستخرجة من المصدر (' + item.extKey + ')';
          A.table(b, A.model(D, displayTitle,
            [['#', 'text', .08], ['الاسم / الوصف', 'text', .34], ['الحقول النصية الخام كما في المصدر', 'text', .58]],
            extRows.slice(0, 100).map((r, idx) => [String(r.code || idx + 1), r.name || '—', (r.raw_fields || []).join(' · ')])
          ));
        }
      }

      // Extra sub-tables for warehouses & branches
      if (item.id === 'warehouses' && ext && ext.tables) {
        for (const [subKey, subTitle] of [['branch', 'الفروع'], ['categorey', 'تصنيفات الأصناف'], ['unit', 'وحدات القياس'], ['sale_type', 'أنواع البيع']]) {
          const sRows = ext.tables[subKey] || [];
          if (sRows.length) {
            A.table(b, A.model(D, subTitle + ' (' + sRows.length + ')',
              [['#', 'text', .12], ['البيان', 'text', .88]],
              sRows.map((r, i) => [String(i + 1), (r.raw_fields || [r.name]).join(' · ')])
            ));
          }
        }
      }

      if (found.length) {
        A.table(b, A.model(D, 'جداول مصدر ' + item.title,
          [['اسم الجدول', 'text', .26], ['رقم رأس الفهرس', 'number', .16], ['الصفوف المرصودة', 'number', .16], ['الحالة', 'text', .42]],
          found.map(t => {
            const cnt = ext && ext.counts && typeof ext.counts[t.name] === 'number' ? ext.counts[t.name] : null;
            return [t.name, Number(t.header) || 0, cnt !== null ? cnt : '—', STATUS_TEXT[t.status] || t.status];
          }),
          { notes: ['البيانات مستخرجة مباشرةً من ملف الباك أب عند الرفع.'] }
        ));
      }
    }, { tab: item.tab });
  }
})(window);
