/* Pro Features Module for Haj Salama Frozen Goods Platform
   Adds:
   1. User Display Preferences (font scale, table density, saved in localStorage)
   2. Monthly & Annual Sales/Returns Comparison with CSV Export
   3. Independent Payments / Receipts Directory with Date & Customer Filters + CSV Export
   4. Priority Anomalies Quick-Audit View (future dates, duplicate invoice numbers across customers, missing item costs)
   Strictly read-only on accounting data; never fabricates figures or merges/zeros balances. */
(function (root) {
  'use strict';

  const PREF_KEY = 'hsbi_prefs_v1';
  const DEFAULT_PREFS = { fontSize: 'normal', density: 'normal' };

  function num(v) {
    return typeof v === 'number' && Number.isFinite(v)
      ? v
      : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : 0);
  }
  function round2(v) { return Math.round(num(v) * 100) / 100; }

  function loadPrefs() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(PREF_KEY);
      if (!raw) return Object.assign({}, DEFAULT_PREFS);
      const p = JSON.parse(raw);
      return {
        fontSize: ['normal', 'large', 'xlarge'].includes(p.fontSize) ? p.fontSize : 'normal',
        density: ['normal', 'compact'].includes(p.density) ? p.density : 'normal'
      };
    } catch {
      return Object.assign({}, DEFAULT_PREFS);
    }
  }

  function applyPrefs(prefs) {
    if (!root.document || !root.document.documentElement) return;
    const html = root.document.documentElement;
    html.style.fontSize = prefs.fontSize === 'xlarge' ? '18px' : prefs.fontSize === 'large' ? '16.5px' : '';
    if (root.document.body) {
      root.document.body.classList.toggle('hs-compact', prefs.density === 'compact');
    }
  }

  function savePrefs(prefs) {
    try {
      if (root.localStorage) root.localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch {}
    applyPrefs(prefs);
  }

  function downloadCsv(filename, headers, rows) {
    const esc = v => {
      const s = String(v == null ? '' : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [headers.map(esc).join(',')];
    for (const r of rows) lines.push(r.map(esc).join(','));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function monthlyBreakdown(invoices) {
    const map = new Map();
    for (const inv of invoices || []) {
      const d = String(inv.date || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      const ym = d.slice(0, 7);
      if (!map.has(ym)) map.set(ym, { ym, saleCount: 0, saleTotal: 0, returnCount: 0, returnTotal: 0 });
      const b = map.get(ym);
      if (inv.kind === 'sale') { b.saleCount++; b.saleTotal += num(inv.total); }
      else if (inv.kind === 'saleback') { b.returnCount++; b.returnTotal += num(inv.total); }
    }
    const rows = [...map.values()].sort((a, b) => a.ym.localeCompare(b.ym));
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      r.saleTotal = round2(r.saleTotal);
      r.returnTotal = round2(r.returnTotal);
      r.net = round2(r.saleTotal - r.returnTotal);
      r.avgInvoice = r.saleCount ? round2(r.saleTotal / r.saleCount) : 0;
      const prev = i > 0 ? rows[i - 1].net : null;
      r.changePct = prev && prev > 0 ? round2(((r.net - prev) / prev) * 100) : null;
    }
    return rows;
  }

  function annualBreakdown(monthlyRows) {
    const map = new Map();
    for (const r of monthlyRows || []) {
      const y = String(r.ym).slice(0, 4);
      if (!map.has(y)) map.set(y, { year: y, saleCount: 0, saleTotal: 0, returnCount: 0, returnTotal: 0, net: 0 });
      const b = map.get(y);
      b.saleCount += r.saleCount;
      b.saleTotal = round2(b.saleTotal + r.saleTotal);
      b.returnCount += r.returnCount;
      b.returnTotal = round2(b.returnTotal + r.returnTotal);
      b.net = round2(b.net + r.net);
    }
    return [...map.values()].sort((a, b) => a.year.localeCompare(b.year));
  }

  function findAnomalies(D) {
    const meta = (D && D.meta) || {};
    const cutoff = meta.backup_cutoff || meta.period_to || '';
    const invs = (D && (D.allInvoices || D.invoices)) || [];
    const items = (D && D.items) || [];

    const futureInvoices = cutoff
      ? invs.filter(v => /^\d{4}-\d{2}-\d{2}$/.test(String(v.date || '')) && String(v.date) > cutoff)
      : [];

    const byNum = new Map();
    for (const v of invs) {
      const k = String(v.number || '');
      if (!k) continue;
      if (!byNum.has(k)) byNum.set(k, []);
      byNum.get(k).push(v);
    }
    const numberCollisions = [];
    for (const [number, list] of byNum) {
      const custs = new Set(list.map(x => String(x.customer_code || '')));
      if (custs.size > 1) {
        for (const v of list) numberCollisions.push(v);
      }
    }

    const zeroCostItems = items.filter(it => !it.cost || num(it.cost) <= 0);
    return { cutoff, futureInvoices, numberCollisions, zeroCostItems };
  }

  function filterReceipts(D, query, fromDate, toDate) {
    const custMap = new Map(((D && D.customers) || []).map(c => [String(c.code), c.name || '']));
    const q = String(query || '').trim().toLowerCase();
    const out = [];
    let total = 0;
    for (const p of ((D && (D.allPayments || D.payments)) || [])) {
      const d = String(p.date || '');
      if (fromDate && d && d < fromDate) continue;
      if (toDate && d && d > toDate) continue;
      const code = String(p.customer_code || '');
      const name = custMap.get(code) || ('عميل ' + code);
      if (q && !code.toLowerCase().includes(q) && !name.toLowerCase().includes(q)) continue;
      const amt = round2(p.amount);
      total += amt;
      out.push({ date: d, code, name, amount: amt });
    }
    out.sort((a, b) => b.date.localeCompare(a.date));
    return { rows: out, total: round2(total), count: out.length };
  }

  root.HSBI_PRO = { loadPrefs, savePrefs, applyPrefs, monthlyBreakdown, annualBreakdown, findAnomalies, filterReceipts, downloadCsv };

  // Apply saved display preferences on load
  if (root.document) {
    const boot = () => applyPrefs(loadPrefs());
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  if (!root.HSBI_AREAS) return;

  // Area 1: Monthly & Annual Sales/Returns Comparison
  root.HSBI_AREAS.add(
    'periods-pro',
    'المقارنة الشهرية والسنوية',
    'تحليل المبيعات والمرتجعات منفصلين بالشهر والسنة مع متوسط الفاتورة ونسبة التغير وتصدير Excel (CSV).',
    function (target, D, A) {
      const monthly = monthlyBreakdown(D.allInvoices || D.invoices || []);
      const annual = annualBreakdown(monthly);

      const yBlock = A.block(target, 'الملخص السنوي (المبيعات منفصلة عن المرتجعات)');
      if (!annual.length) {
        yBlock.append(A.node('p', 'لا توجد فواتير مؤرخة صالحة للعرض.', 'hint'));
      } else {
        A.table(yBlock, A.model(D, 'الملخص السنوي',
          [['السنة', 'text', .12], ['عدد فواتير البيع', 'number', .16], ['إجمالي المبيعات', 'money', .20], ['عدد المرتجعات', 'number', .14], ['إجمالي المرتجعات', 'money', .18], ['صافي المبيعات', 'money', .20]],
          annual.map(r => [r.year, r.saleCount, r.saleTotal, r.returnCount, r.returnTotal, r.net])
        ));
      }

      const mBlock = A.block(target, 'المقارنة الشهرية');
      const expBtn = A.action('تصدير CSV (Excel)', () => downloadCsv(
        'مقارنة-المبيعات-الشهرية.csv',
        ['الشهر', 'عدد البيع', 'إجمالي المبيعات', 'عدد المرتجعات', 'إجمالي المرتجعات', 'صافي المبيعات', 'متوسط الفاتورة', 'التغير %'],
        monthly.map(r => [r.ym, r.saleCount, r.saleTotal, r.returnCount, r.returnTotal, r.net, r.avgInvoice, r.changePct != null ? r.changePct : ''])
      ), 'primary');
      mBlock.append(expBtn);
      A.table(mBlock, A.model(D, 'المقارنة الشهرية',
        [['الشهر', 'text', .12], ['عدد البيع', 'number', .10], ['المبيعات', 'money', .16], ['المرتجعات', 'money', .14], ['صافي المبيعات', 'money', .16], ['متوسط الفاتورة', 'money', .16], ['التغير %', 'number', .16]],
        monthly.slice().reverse().map(r => [r.ym, r.saleCount, r.saleTotal, r.returnTotal, r.net, r.avgInvoice, r.changePct])
      ));
    }
  );

  // Area 2: Independent Receipts / Payments Directory
  root.HSBI_AREAS.add(
    'receipts-pro',
    'دليل التحصيلات المستقلة',
    'عرض وبحث وفلترة حركات السداد المستقل فقط (لا يُكرر حقل creditor المسجّل داخل فواتير البيع).',
    function (target, D, A) {
      const box = A.block(target, 'فلترة التحصيلات');
      const form = A.node('div', null, 'report-filters');
      const qIn = A.node('input'); qIn.type = 'search'; qIn.placeholder = 'اسم أو كود العميل';
      const fIn = A.node('input'); fIn.type = 'date';
      const tIn = A.node('input'); tIn.type = 'date';
      const runBtn = A.action('عرض', renderList, 'primary');
      const csvBtn = A.action('تصدير CSV', () => {
        const res = filterReceipts(D, qIn.value, fIn.value, tIn.value);
        downloadCsv('التحصيلات-المستقلة.csv', ['التاريخ', 'كود العميل', 'العميل', 'المبلغ'], res.rows.map(r => [r.date, r.code, r.name, r.amount]));
      });
      form.append(qIn, fIn, tIn, runBtn, csvBtn);
      box.append(form);
      const summary = A.node('p', '', 'hint');
      const list = A.node('div');
      box.append(summary, list);

      function renderList() {
        const res = filterReceipts(D, qIn.value, fIn.value, tIn.value);
        summary.textContent = 'عدد الحركات: ' + res.count.toLocaleString('en-US') + ' · إجمالي التحصيلات المستقلة: ' + res.total.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' جنيه (لا يشمل السداد المسجّل داخل فواتير البيع).';
        list.replaceChildren();
        A.table(list, A.model(D, 'التحصيلات المستقلة',
          [['التاريخ', 'date', .20], ['كود العميل', 'text', .16], ['العميل', 'text', .40], ['المبلغ', 'money', .24]],
          res.rows.slice(0, 200).map(r => [r.date, r.code, r.name, r.amount]),
          { notes: res.rows.length > 200 ? ['يُعرض أحدث 200 حركة في الشاشة؛ استخدم تصدير CSV للحصول على القائمة الكاملة.'] : [] }
        ));
      }
      renderList();
    }
  );

  // Area 3: Priority Anomalies Quick-Audit
  root.HSBI_AREAS.add(
    'anomalies-pro',
    'فحص الحالات الحرجة',
    'عرض مباشر للفواتير ذات التاريخ اللاحق للباك أب، وتصادم أرقام الفواتير بين عميلين، والأصناف بلا تكلفة.',
    function (target, D, A) {
      const a = findAnomalies(D);

      const fBlock = A.block(target, 'فواتير بتاريخ لاحق لتاريخ النسخة (' + (a.cutoff || 'غير محدد') + ')');
      if (!a.futureInvoices.length) fBlock.append(A.node('p', 'لا توجد فواتير بتاريخ لاحق للنسخة.', 'note ok'));
      else {
        A.table(fBlock, A.model(D, 'فواتير مستقبلية',
          [['رقم الفاتورة', 'text', .16], ['التاريخ', 'date', .18], ['النوع', 'text', .14], ['كود العميل', 'text', .14], ['العميل', 'text', .22], ['الإجمالي', 'money', .16]],
          a.futureInvoices.map(v => [String(v.number), v.date, v.kind, String(v.customer_code), v.customer_name || '', num(v.total)])
        ));
      }

      const cBlock = A.block(target, 'فواتير مشتركة في الرقم بين أكثر من عميل (يلزم مفتاح مركّب)');
      if (!a.numberCollisions.length) cBlock.append(A.node('p', 'لا يوجد تصادم في أرقام الفواتير.', 'note ok'));
      else {
        A.table(cBlock, A.model(D, 'تصادم أرقام الفواتير',
          [['رقم الفاتورة', 'text', .16], ['التاريخ', 'date', .18], ['كود العميل', 'text', .14], ['العميل', 'text', .26], ['النوع', 'text', .12], ['الإجمالي', 'money', .14]],
          a.numberCollisions.slice(0, 100).map(v => [String(v.number), v.date, String(v.customer_code), v.customer_name || '', v.kind, num(v.total)])
        ));
      }

      const iBlock = A.block(target, 'أصناف بتكلفة صفرية أو مفقودة (' + a.zeroCostItems.length + ')');
      if (!a.zeroCostItems.length) iBlock.append(A.node('p', 'جميع الأصناف لها تكلفة موجبة مسجّلة.', 'note ok'));
      else {
        A.table(iBlock, A.model(D, 'أصناف بلا تكلفة',
          [['الكود', 'text', .16], ['الصنف', 'text', .44], ['الكمية', 'number', .18], ['سعر التكلفة', 'money', .22]],
          a.zeroCostItems.map(it => [String(it.code || ''), it.name || '', num(it.qty), num(it.cost)])
        ));
      }
    }
  );

  // Area 4: User Display Preferences
  root.HSBI_AREAS.add(
    'settings-pro',
    'تفضيلات العرض',
    'إعدادات حجم الخط وكثافة الجداول (تُحفظ محليًا على جهازك فقط ولا تؤثر على البيانات أو الحسابات).',
    function (target, D, A) {
      const prefs = loadPrefs();
      const b = A.block(target, 'تخصيص الواجهة');
      const status = A.node('p', '', 'hint');

      const fSel = A.node('select');
      for (const [val, label] of [['normal', 'حجم خط عادي'], ['large', 'حجم خط مريح (أكبر قليلًا)'], ['xlarge', 'حجم خط كبير جدًا']]) {
        const o = A.node('option', label); o.value = val; if (prefs.fontSize === val) o.selected = true; fSel.append(o);
      }

      const dSel = A.node('select');
      for (const [val, label] of [['normal', 'كثافة جداول مريحة'], ['compact', 'كثافة جداول مضغوطة (صفوف أكثر)']]) {
        const o = A.node('option', label); o.value = val; if (prefs.density === val) o.selected = true; dSel.append(o);
      }

      const saveBtn = A.action('حفظ التفضيلات', () => {
        savePrefs({ fontSize: fSel.value, density: dSel.value });
        status.textContent = 'تم حفظ تفضيلات العرض على هذا الجهاز.';
      }, 'primary');
      const resetBtn = A.action('استعادة الافتراضي', () => {
        fSel.value = 'normal'; dSel.value = 'normal';
        savePrefs(DEFAULT_PREFS);
        status.textContent = 'تمت استعادة الإعدادات الافتراضية.';
      });

      const bar = A.node('div', null, 'toolbar');
      bar.append(saveBtn, resetBtn);
      b.append(A.node('label', 'حجم الخط'), fSel, A.node('label', 'كثافة الجداول'), dSel, bar, status);
    }
  );
})(typeof window === 'undefined' ? module.exports : window);
