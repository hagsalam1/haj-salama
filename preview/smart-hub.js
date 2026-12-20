/* Smart Hub: Executive Control, Customer/Item Intelligence, Backup Identity & Categorized Alerts.
   Strictly read-only; never modifies source data or hides accounting discrepancies. */
(function (root) {
  'use strict';

  function num(v) {
    return typeof v === 'number' && Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : 0);
  }
  function round2(v) {
    return Math.round(num(v) * 100) / 100;
  }
  function fmt(v) {
    return root.HSBI_FMT_MONEY ? root.HSBI_FMT_MONEY(v) : String(round2(v));
  }
  function isCash(c) {
    return root.HSBI_ACCOUNTS && typeof root.HSBI_ACCOUNTS.isCash === 'function' ? root.HSBI_ACCOUNTS.isCash(c) : String(c && c.code) === '1';
  }

  function classifyAlert(a) {
    const lvl = String(a && a.level || '');
    if (lvl === 'أولوية' || lvl === 'عاجل') return { key: 'urgent', label: 'عاجل' };
    if (lvl === 'مراجعة' || lvl === 'بيانات') return { key: 'review', label: 'يحتاج مراجعة' };
    return { key: 'info', label: 'معلوماتي' };
  }

  function analyze(D) {
    const meta = (D && D.meta) || {};
    const customers = Array.isArray(D && D.customers) ? D.customers : [];
    const invoices = Array.isArray(D && (D.allInvoices || D.invoices)) ? (D.allInvoices || D.invoices) : [];
    const items = Array.isArray(D && D.items) ? D.items : [];
    const ledgers = (D && D.ledgers && typeof D.ledgers === 'object') ? D.ledgers : {};

    // 1. Customer purchase aggregation (excluding cash customer from debt rankings)
    const salesByCust = new Map();
    const invCountByCust = new Map();
    const returnsByCust = new Map();
    for (const inv of invoices) {
      const cc = String(inv.customer_code || '');
      if (!cc) continue;
      if (inv.kind === 'sale') {
        salesByCust.set(cc, (salesByCust.get(cc) || 0) + num(inv.total));
        invCountByCust.set(cc, (invCountByCust.get(cc) || 0) + 1);
      } else if (inv.kind === 'saleback') {
        returnsByCust.set(cc, (returnsByCust.get(cc) || 0) + num(inv.total));
      }
    }

    const custRows = customers.map(c => {
      const code = String(c.code || '');
      const led = ledgers[code];
      let unexplained = 0;
      if (led && Array.isArray(led.entries)) {
        for (const e of led.entries) {
          if (e && e.kind === 'unexplained') unexplained += num(e.delta);
        }
      }
      return {
        code,
        name: c.name || ('عميل ' + code),
        balance: round2(c.balance),
        sales: round2(salesByCust.get(code) || 0),
        returns: round2(returnsByCust.get(code) || 0),
        invoices: invCountByCust.get(code) || 0,
        unexplained: round2(unexplained),
        isCash: isCash(c)
      };
    });

    const nonCash = custRows.filter(c => !c.isCash);
    const topBuyers = nonCash.slice().sort((a, b) => b.sales - a.sales).slice(0, 10);
    const inactiveCusts = nonCash.filter(c => c.invoices === 0 && c.balance === 0);
    const topDeltas = nonCash.filter(c => Math.abs(c.unexplained) > 0.01)
      .sort((a, b) => Math.abs(b.unexplained) - Math.abs(a.unexplained)).slice(0, 10);
    const negativeCusts = nonCash.filter(c => c.balance < 0);

    // 2. Item intelligence
    const topItems = items.slice().sort((a, b) => num(b.sold_amount) - num(a.sold_amount)).slice(0, 10);
    const zeroCostItems = items.filter(it => !it.cost || num(it.cost) <= 0);
    const negStockItems = items.filter(it => num(it.qty) < 0);

    // 3. Categorized alerts
    const rawAlerts = (root.HSBI_ALERTS && typeof root.HSBI_ALERTS.calculate === 'function')
      ? root.HSBI_ALERTS.calculate(D, root.ageBandsData ? root.ageBandsData() : null)
      : [];
    const alerts = rawAlerts.map(a => Object.assign({}, a, { bucket: classifyAlert(a) }));
    const alertCounts = {
      urgent: alerts.filter(a => a.bucket.key === 'urgent').length,
      review: alerts.filter(a => a.bucket.key === 'review').length,
      info: alerts.filter(a => a.bucket.key === 'info').length
    };

    // 4. Backup identity
    const backup = {
      source: meta.source || 'نسخة غير محددة',
      cutoff: meta.backup_cutoff || meta.period_to || 'غير محدد',
      generated: meta.generated || 'غير محدد',
      totalTables: num(meta.source_table_count),
      mappedTables: num(meta.mapped_source_table_count),
      unmappedTables: num(meta.unmapped_source_table_count)
    };

    return {
      backup,
      customers: { total: customers.length, nonCashCount: nonCash.length, topBuyers, inactiveCount: inactiveCusts.length, topDeltas, negativeCount: negativeCusts.length },
      items: { total: items.length, topItems, zeroCostItems, negStockCount: negStockItems.length },
      alerts: { all: alerts, counts: alertCounts }
    };
  }

  root.HSBI_SMART_HUB = { analyze, classifyAlert };

  if (root.HSBI_AREAS) {
    root.HSBI_AREAS.add(
      'smart',
      'التحليل الذكي والرقابة',
      'ملخص تنفيذي موحّد لهوية النسخة النشطة، ومركز التنبيهات المصنف، وتحليل نشاط العملاء والأصناف.',
      function (target, D, A) {
        const res = analyze(D);

        // Active Backup Identity
        const bBlock = A.block(target, 'هوية النسخة النشطة وحماية البيانات');
        const grid = A.node('div', null, 'sh-grid');
        const tiles = [
          ['ملف المصدر', res.backup.source, 'النسخة النشطة المعروضة حاليًا'],
          ['تاريخ القطع المرجعي', res.backup.cutoff, 'تاريخ آخر بيانات موثوقة بالملف'],
          ['تغطية جداول القاعدة', res.backup.mappedTables + ' / ' + res.backup.totalTables, res.backup.unmappedTables + ' جدول مفهرس يحتاج ربط'],
          ['تنبيهات تحتاج مراجعة', (res.alerts.counts.urgent + res.alerts.counts.review) + ' تنبيه', 'عاجل: ' + res.alerts.counts.urgent + ' · مراجعة: ' + res.alerts.counts.review + ' · معلوماتي: ' + res.alerts.counts.info]
        ];
        for (const [lab, val, note] of tiles) {
          const c = A.node('div', null, 'sh-card');
          c.append(A.node('div', lab, 'sh-label'), A.node('div', val, 'sh-value'), A.node('div', note, 'sh-note'));
          grid.append(c);
        }
        bBlock.append(grid);
        bBlock.append(A.node('p', 'سياسة الحماية: النسخة الأساسية (Main) لا تُحذف ولا تُستبدل، والنسخة اليومية (Daily) لا تحل محل السابقة إلا بعد اكتمال القراءة والتحقق.', 'note ok'));

        // Categorized Alerts Center
        const aBlock = A.block(target, 'مركز التنبيهات المصنّف (قراءة فقط)', 'لا يتم تعديل أي رقم أو سجل تلقائيًا عند ظهور تنبيه.');
        if (!res.alerts.all.length) {
          aBlock.append(A.node('p', 'لا توجد تنبيهات نشطة في القواعد المفحوصة حاليًا.', 'hint'));
        } else {
          for (const al of res.alerts.all) {
            const box = A.node('div', null, 'sh-alert-item ' + al.bucket.key);
            const head = A.node('div', null, 'sh-alert-head');
            head.append(A.node('span', al.title, 'sh-alert-title'));
            head.append(A.node('span', al.bucket.label, 'sh-badge ' + al.bucket.key));
            box.append(head);
            box.append(A.node('p', al.summary, 'hint'));
            if (al.action) box.append(A.node('p', 'الإجراء المقترح: ' + al.action, 'hint'));
            box.append(A.node('p', 'المصدر: ' + al.source + ' · الثقة: ' + (al.confidence || 'متوسطة'), 'hint'));
            aBlock.append(box);
          }
        }

        // Top Customers (excluding cash customer)
        const cBlock = A.block(target, 'أعلى العملاء شراءً (مع استبعاد «عميل نقدي»)', 'إجمالي ' + res.customers.nonCashCount + ' عميل غير نقدي · عملاء بلا حركة ورصيد صفري: ' + res.customers.inactiveCount + ' · أرصدة سالبة: ' + res.customers.negativeCount);
        A.table(cBlock, A.model(D, 'أعلى العملاء شراءً',
          [['الكود', 'text', .10], ['العميل', 'text', .28], ['عدد الفواتير', 'number', .14], ['إجمالي المبيعات', 'money', .18], ['المرتجعات', 'money', .15], ['الرصيد المسجّل', 'money', .15]],
          res.customers.topBuyers.map(c => [c.code, c.name, c.invoices, c.sales, c.returns, c.balance])
        ));

        // Top Unexplained Deltas
        if (res.customers.topDeltas.length) {
          const dBlock = A.block(target, 'أكبر فروقات تسوية غير مفسّرة بكشف الحساب', 'تظهر هذه الفروقات بشفافية تامة ولا يتم تصفيرها أو اعتبارها ديونًا مؤكدة.');
          A.table(dBlock, A.model(D, 'أكبر فروقات تسوية',
            [['الكود', 'text', .12], ['العميل', 'text', .34], ['فرق التسوية', 'money', .22], ['الرصيد المسجّل', 'money', .16], ['المبيعات', 'money', .16]],
            res.customers.topDeltas.map(c => [c.code, c.name, c.unexplained, c.balance, c.sales])
          ));
        }

        // Items Intelligence
        const iBlock = A.block(target, 'تحليل الأصناف وجودة التكلفة', 'إجمالي الأصناف: ' + res.items.total + ' · أصناف بلا تكلفة/تكلفة صفرية: ' + res.items.zeroCostItems.length + ' · أصناف بكمية سالبة: ' + res.items.negStockCount);
        A.table(iBlock, A.model(D, 'الأصناف الأعلى مبيعًا',
          [['الكود', 'text', .12], ['الصنف', 'text', .34], ['الكمية المباعة', 'number', .16], ['قيمة المبيعات', 'money', .20], ['سعر التكلفة المسجّل', 'money', .18]],
          res.items.topItems.map(it => [String(it.code || ''), it.name || '', num(it.sold_qty), num(it.sold_amount), num(it.cost)])
        ));
        if (res.items.zeroCostItems.length) {
          A.warn(iBlock, 'يوجد ' + res.items.zeroCostItems.length + ' صنفًا بتكلفة صفرية أو مفقودة؛ يجب استكمالها قبل اعتماد هامش الربح.');
        }
      }
    );
  }
})(typeof window === 'undefined' ? module.exports : window);
