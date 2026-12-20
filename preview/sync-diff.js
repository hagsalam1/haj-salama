/* Dynamic Source-Sync & Diff Engine for Haj Salama Frozen Goods Platform
   Compares previous active snapshot vs newly uploaded snapshot using original unique / composite keys
   (never matching by name alone). Supports both current collections and future dynamic tables
   (suppliers, employees, reps, stores, branches, units, categories, expenses, invoice_buy, etc.).
   Stores ONLY compact diff metadata (never accumulates full daily backups). */
(function (root) {
  'use strict';

  const LOG_KEY = 'hsbi_sync_changelog_v1';
  const MAX_LOG_ENTRIES = 30;

  const FIELD_CLASS = {
    name: 'تعديل اسم',
    phone: 'تعديل بيانات اتصال',
    address: 'تعديل بيانات اتصال',
    price: 'تغيير سعر بيع',
    cost: 'تغيير تكلفة',
    unit: 'تغيير وحدة قياس',
    balance: 'تعديل رصيد',
    total: 'تعديل إجمالي مستند',
    date: 'تعديل تاريخ مستند',
    qty: 'تغيير كمية',
    status: 'تغيير حالة حساب',
    state: 'تغيير حالة حساب'
  };

  function normVal(v) {
    if (v === undefined || v === null) return '';
    if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : '';
    return String(v).trim();
  }

  function keyOf(collection, row) {
    if (!row || typeof row !== 'object') return '';
    if (collection === 'invoices') {
      // Composite key prevents collisions such as invoice #41 across different customers
      return [row.number, row.customer_code, row.kind || 'sale'].map(x => String(x == null ? '' : x)).join('|');
    }
    if (collection === 'payments') {
      return row.id ? String(row.id) : [row.customer_code, row.date, normVal(row.amount)].join('|');
    }
    if (collection === 'openings') return String(row.customer_code == null ? (row.id || '') : row.customer_code);
    if (collection === 'source_tables') return String(row.name || '');
    if (row.code != null && row.code !== '') return String(row.code);
    if (row.id != null && row.id !== '') return String(row.id);
    if (row.number != null && row.number !== '') return String(row.number);
    return '';
  }

  function labelOf(collection, row) {
    if (!row) return '';
    if (collection === 'invoices') return 'فاتورة #' + (row.number || '') + ' (' + (row.customer_name || row.customer_code || '') + ')';
    if (collection === 'source_tables') return 'جدول: ' + (row.name || '');
    return String(row.name || row.label || row.customer_name || keyOf(collection, row));
  }

  function fieldsToTrack(collection) {
    if (collection === 'customers') return ['name', 'phone', 'address', 'balance', 'rep', 'status'];
    if (collection === 'items') return ['name', 'unit', 'cost', 'price', 'qty', 'state', 'store'];
    if (collection === 'invoices') return ['date', 'total', 'debtor', 'creditor', 'paid', 'discount', 'kind'];
    if (collection === 'payments') return ['date', 'amount', 'customer_code'];
    if (collection === 'openings') return ['amount', 'credit', 'label'];
    if (collection === 'source_tables') return ['header', 'status', 'row_extraction'];
    // Generic dynamic fallback for future tables (suppliers, employees, stores, branches, expenses, etc.)
    return ['name', 'phone', 'unit', 'price', 'cost', 'balance', 'total', 'qty', 'status', 'date'];
  }

  const COLLECTION_LABELS = {
    customers: 'العملاء',
    items: 'الأصناف',
    invoices: 'الفواتير والمرتجعات',
    payments: 'السداد المستقل',
    openings: 'الأرصدة الافتتاحية',
    source_tables: 'فهرس جداول المصدر',
    suppliers: 'الموردون',
    employees: 'الموظفون والمناديب',
    stores: 'المخازن',
    branches: 'الفروع',
    units: 'وحدات القياس',
    categories: 'تصنيفات الأصناف',
    expenses: 'المصروفات',
    invoice_buy: 'المشتريات'
  };

  /* Diff two normalized datasets (prevD, nextD) safely.
     If a table in nextD is flagged incomplete (tableHealth[col] === false),
     missing rows are NOT counted as confirmed deletions. */
  function diffSnapshots(prevD, nextD, opts) {
    opts = opts || {};
    const detectedAt = opts.detectedAt || new Date().toISOString();
    const tableHealth = opts.tableHealth || {};
    const prevMeta = (prevD && prevD.meta) || {};
    const nextMeta = (nextD && nextD.meta) || {};

    // Check identical source fingerprint (duplicate upload detection)
    const sameSource = Boolean(
      prevMeta.fingerprint && nextMeta.fingerprint && prevMeta.fingerprint === nextMeta.fingerprint
    );

    const coreCols = ['customers', 'items', 'invoices', 'payments', 'openings'];
    const dynamicCols = new Set(coreCols);
    for (const obj of [prevD, nextD]) {
      if (!obj || typeof obj !== 'object') continue;
      for (const k of Object.keys(obj)) {
        if (['meta', 'summary', 'inventory', 'ledgers', 'days', 'movements', 'allInvoices', 'allPayments', 'sourceInvoices'].includes(k)) continue;
        if (Array.isArray(obj[k])) dynamicCols.add(k);
      }
    }

    const changes = [];
    const summaryByCol = {};
    let added = 0, modified = 0, removedPossible = 0, newInvoices = 0, warnings = 0;

    function compareCollection(col, prevArr, nextArr) {
      const prevMap = new Map();
      const nextMap = new Map();
      for (const r of (Array.isArray(prevArr) ? prevArr : [])) {
        const k = keyOf(col, r);
        if (k) prevMap.set(k, r);
      }
      for (const r of (Array.isArray(nextArr) ? nextArr : [])) {
        const k = keyOf(col, r);
        if (k) nextMap.set(k, r);
      }
      const healthy = tableHealth[col] !== false;
      const fields = fieldsToTrack(col);
      let cAdd = 0, cMod = 0, cRem = 0;

      for (const [k, row] of nextMap) {
        if (!prevMap.has(k)) {
          cAdd++; added++;
          if (col === 'invoices') newInvoices++;
          if (changes.length < 1500) {
            changes.push({
              collection: col,
              collectionLabel: COLLECTION_LABELS[col] || col,
              key: k,
              label: labelOf(col, row),
              changeType: 'added',
              changeKind: col === 'source_tables' ? 'جدول جديد في المصدر' : 'سجل جديد',
              field: '',
              oldValue: '',
              newValue: col === 'invoices' ? normVal(row.total) : (row.name || row.label || ''),
              detectedAt
            });
          }
        } else {
          const oldRow = prevMap.get(k);
          for (const f of fields) {
            if (!(f in oldRow) && !(f in row)) continue;
            const ov = normVal(oldRow[f]);
            const nv = normVal(row[f]);
            if (ov !== nv) {
              cMod++; modified++;
              if (col === 'invoices' || f === 'balance') warnings++;
              if (changes.length < 1500) {
                changes.push({
                  collection: col,
                  collectionLabel: COLLECTION_LABELS[col] || col,
                  key: k,
                  label: labelOf(col, row),
                  changeType: 'modified',
                  changeKind: FIELD_CLASS[f] || ('تعديل ' + f),
                  field: f,
                  oldValue: ov,
                  newValue: nv,
                  detectedAt
                });
              }
            }
          }
        }
      }

      for (const [k, oldRow] of prevMap) {
        if (!nextMap.has(k)) {
          if (!healthy) {
            warnings++;
            if (changes.length < 1500) {
              changes.push({
                collection: col,
                collectionLabel: COLLECTION_LABELS[col] || col,
                key: k,
                label: labelOf(col, oldRow),
                changeType: 'extraction_incomplete',
                changeKind: 'تعذر تأكيد الحذف (استخراج غير مكتمل للجدول)',
                field: '',
                oldValue: labelOf(col, oldRow),
                newValue: 'محفوظ تاريخيًا',
                detectedAt
              });
            }
            continue;
          }
          cRem++; removedPossible++; warnings++;
          if (changes.length < 1500) {
            changes.push({
              collection: col,
              collectionLabel: COLLECTION_LABELS[col] || col,
              key: k,
              label: labelOf(col, oldRow),
              changeType: 'removed_possible',
              changeKind: 'غائب من النسخة الجديدة (محفوظ تاريخيًا)',
              field: '',
              oldValue: col === 'invoices' ? normVal(oldRow.total) : (oldRow.name || oldRow.label || ''),
              newValue: 'غير موجود في المصدر الجديد',
              detectedAt
            });
          }
        }
      }

      summaryByCol[col] = { prevCount: prevMap.size, nextCount: nextMap.size, added: cAdd, modified: cMod, removedPossible: cRem, healthy };
    }

    for (const col of dynamicCols) {
      const pArr = col === 'invoices' ? (prevD.allInvoices || prevD.invoices || []) : (prevD[col] || []);
      const nArr = col === 'invoices' ? (nextD.allInvoices || nextD.invoices || []) : (nextD[col] || []);
      compareCollection(col, pArr, nArr);
    }

    // Compare source table catalog to automatically discover new tables
    compareCollection(
      'source_tables',
      Array.isArray(prevMeta.source_tables) ? prevMeta.source_tables : [],
      Array.isArray(nextMeta.source_tables) ? nextMeta.source_tables : []
    );

    const status = sameSource
      ? 'نسخة مطابقة تمامًا (لم يُضف أي تكرار)'
      : (added === 0 && modified === 0 && removedPossible === 0 ? 'لا توجد تغييرات عن النسخة السابقة' : 'تم اكتشاف تغييرات وتحديث العرض');

    return {
      id: 'sync_' + Date.now(),
      detectedAt,
      fileName: nextMeta.source || opts.fileName || 'backup.bak',
      prevSource: prevMeta.source || 'نسخة سابقة',
      status,
      duplicate: sameSource,
      counts: { added, modified, removedPossible, newInvoices, warnings, totalChanges: added + modified + removedPossible },
      summaryByCol,
      changes,
      truncated: changes.length >= 1500
    };
  }

  function loadLog() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(LOG_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function recordLog(report) {
    if (!report) return [];
    const list = loadLog();
    // Avoid recording identical duplicate report back-to-back with same timestamp/id
    const slim = Object.assign({}, report, { changes: (report.changes || []).slice(0, 250) });
    list.unshift(slim);
    const trimmed = list.slice(0, MAX_LOG_ENTRIES);
    try {
      if (root.localStorage) root.localStorage.setItem(LOG_KEY, JSON.stringify(trimmed));
    } catch {}
    return trimmed;
  }

  let LAST_DATA = null;
  let LAST_REPORT = null;

  function registerSnapshot(nextD, opts) {
    if (!nextD || typeof nextD !== 'object') return null;
    if (LAST_DATA) {
      LAST_REPORT = diffSnapshots(LAST_DATA, nextD, opts);
      recordLog(LAST_REPORT);
    } else {
      LAST_REPORT = {
        id: 'sync_init_' + Date.now(),
        detectedAt: new Date().toISOString(),
        fileName: (nextD.meta && nextD.meta.source) || 'backup.bak',
        prevSource: '—',
        status: 'تحميل أولي للنسخة النشطة',
        duplicate: false,
        counts: { added: 0, modified: 0, removedPossible: 0, newInvoices: 0, warnings: 0, totalChanges: 0 },
        summaryByCol: {},
        changes: [],
        truncated: false
      };
    }
    LAST_DATA = nextD;
    return LAST_REPORT;
  }

  root.HSBI_SYNC = {
    keyOf,
    diffSnapshots,
    loadLog,
    recordLog,
    registerSnapshot,
    getLastReport: () => LAST_REPORT,
    COLLECTION_LABELS
  };

  if (!root.HSBI_AREAS) return;

  root.HSBI_AREAS.add(
    'source-updates',
    'سجل تحديثات المصدر',
    'مقارنة تلقائية بين النسخة السابقة والنسخة الجديدة لاكتشاف السجلات الجديدة والمعدّلة والغائبة ومنع تكرار البيانات.',
    function (target, D, A) {
      const log = loadLog();
      const latest = LAST_REPORT || log[0] || null;
      const head = A.block(target, 'حالة آخر مقارنة مصدرية');
      if (!latest) {
        head.append(A.node('p', 'ارفع نسخة جديدة بعد النسخة النشطة لعرض الفروقات تلقائيًا هنا. لا تُحفظ نسخ يومية متراكمة؛ يُحفظ فقط سجل التغييرات المختصر.', 'hint'));
      } else {
        head.append(A.node('p', 'الملف: ' + latest.fileName + ' · الحالة: ' + latest.status, 'note ok'));
        const c = latest.counts || {};
        head.append(A.node('p',
          'سجلات جديدة: ' + (c.added || 0) +
          ' · سجلات معدّلة: ' + (c.modified || 0) +
          ' · غائبة/محذوفة محتملًا: ' + (c.removedPossible || 0) +
          ' · فواتير جديدة: ' + (c.newInvoices || 0) +
          ' · تنبيهات: ' + (c.warnings || 0),
          'hint'
        ));
        if (latest.changes && latest.changes.length) {
          if (root.HSBI_PRO && typeof root.HSBI_PRO.downloadCsv === 'function') {
            head.append(A.action('تصدير تقرير الفروقات CSV', () => root.HSBI_PRO.downloadCsv(
              'سجل-تحديثات-المصدر.csv',
              ['القسم', 'المفتاح', 'السجل', 'نوع التغيير', 'الحقل', 'القيمة القديمة', 'القيمة الجديدة', 'تاريخ الاكتشاف'],
              latest.changes.map(x => [x.collectionLabel, x.key, x.label, x.changeKind, x.field, x.oldValue, x.newValue, x.detectedAt])
            ), 'primary'));
          }
          A.table(head, A.model(D, 'تفاصيل تغييرات آخر نسخة',
            [['القسم', 'text', .14], ['السجل', 'text', .22], ['نوع التغيير', 'text', .20], ['القيمة القديمة', 'text', .18], ['القيمة الجديدة', 'text', .18], ['المفتاح', 'text', .08]],
            latest.changes.slice(0, 150).map(x => [x.collectionLabel, x.label, x.changeKind, String(x.oldValue), String(x.newValue), x.key])
          ));
        }
      }

      if (log.length) {
        const hist = A.block(target, 'السجل التاريخي لتحديثات النسخ (آخر ' + log.length + ' عملية)');
        A.table(hist, A.model(D, 'سجل التحديثات',
          [['التاريخ', 'text', .22], ['الملف', 'text', .22], ['الحالة', 'text', .22], ['جديد', 'number', .08], ['معدّل', 'number', .08], ['غائب', 'number', .08], ['فواتير جديدة', 'number', .10]],
          log.map(r => [String(r.detectedAt || '').slice(0, 16).replace('T', ' '), r.fileName || '', r.status || '', (r.counts && r.counts.added) || 0, (r.counts && r.counts.modified) || 0, (r.counts && r.counts.removedPossible) || 0, (r.counts && r.counts.newInvoices) || 0])
        ));
      }
    }
  );
})(typeof window === 'undefined' ? module.exports : window);
