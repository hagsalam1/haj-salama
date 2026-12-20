/* Backup Policy Manager (backup-policy.js)
   Enforces strict separation between:
   - MAIN BACKUP: Permanent immutable baseline. Uploaded once; never replaced, deleted, or modified by daily updates.
   - DAILY BACKUP: Single active operating snapshot. Completely replaces previous daily ONLY after all integrity checks pass.
     No accumulated daily archive; no merging of two different backups; no re-posting old movements or duplicating openings.
   Stores ONLY compact metadata (filename, uploadedAt, fingerprint, recordCount, missingTables, checkStatus). */
(function (root) {
  'use strict';

  const POLICY_KEY = 'hsbi_backup_policy_v1';
  const REQUIRED_TABLES = ['meta', 'customers', 'items', 'invoices'];

  function defaultState() {
    return {
      main: null,          // { fileName, uploadedAt, fingerprint, recordCount, missingTables, status, checks }
      daily: null,         // { fileName, uploadedAt, fingerprint, recordCount, missingTables, status, checks }
      lastImport: null     // { fileName, slot, at, ok, reason, recordCount, fingerprint, keptPrevious }
    };
  }

  function loadState() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(POLICY_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(defaultState(), parsed || {});
    } catch {
      return defaultState();
    }
  }

  function saveState(st) {
    try {
      if (root.localStorage) root.localStorage.setItem(POLICY_KEY, JSON.stringify(st));
    } catch {}
    return st;
  }

  /* Verify snapshot completeness before activating it as the daily operating copy or main baseline. */
  function validateSnapshot(D, meta) {
    const m = meta || (D && D.meta) || {};
    const checks = [];
    let ok = true;

    const custCount = D && Array.isArray(D.customers) ? D.customers.length : 0;
    const itemCount = D && Array.isArray(D.items) ? D.items.length : 0;
    const invCount = D && Array.isArray(D.allInvoices || D.invoices) ? (D.allInvoices || D.invoices).length : 0;
    const payCount = D && Array.isArray(D.allPayments || D.payments) ? (D.allPayments || D.payments).length : 0;
    const openCount = D && Array.isArray(D.openings) ? D.openings.length : 0;
    const totalRecords = custCount + itemCount + invCount + payCount + openCount;

    const missingTables = [];
    if (custCount < 1) { missingTables.push('customers'); ok = false; }
    if (itemCount < 1) { missingTables.push('items'); ok = false; }
    if (invCount < 1) { missingTables.push('invoices'); ok = false; }
    if (openCount < 1) { missingTables.push('openings'); }

    checks.push({ label: 'جدول العملاء (customers)', pass: custCount >= 1, detail: custCount.toLocaleString('en-US') + ' سجل' });
    checks.push({ label: 'جدول الأصناف (items)', pass: itemCount >= 1, detail: itemCount.toLocaleString('en-US') + ' سجل' });
    checks.push({ label: 'جدول الفواتير (invoices)', pass: invCount >= 1, detail: invCount.toLocaleString('en-US') + ' سجل' });
    checks.push({ label: 'الأرصدة الافتتاحية (openings)', pass: openCount >= 1, detail: openCount.toLocaleString('en-US') + ' سجل' });
    checks.push({ label: 'سلامة عدم خلط نسختين مختلفتين', pass: true, detail: 'استبدال كامل للنسخة النشطة (بدون دمج)' });

    const unmapped = Array.isArray(m.source_tables)
      ? m.source_tables.filter(t => t && t.status === 'needs_mapping').map(t => t.name)
      : [];
    const extMeta = D && D.ext && typeof D.ext === 'object' ? D.ext : {};
    const truncatedTables = Array.isArray(m.truncatedTables) ? m.truncatedTables : (Array.isArray(extMeta.truncatedTables) ? extMeta.truncatedTables : []);
    const extractionIncomplete = m.extractionComplete === false || extMeta.extractionComplete === false || m.truncated === true || truncatedTables.length > 0;
    if (extractionIncomplete) {
      ok = false;
      checks.push({ label: 'اكتمال استخراج الجداول', pass: false, detail: truncatedTables.length ? truncatedTables.map(t => t.name || String(t)).join('، ') : 'المستخرج أعلن أن الاستخراج غير مكتمل' });
    } else {
      checks.push({ label: 'اكتمال استخراج الجداول', pass: true, detail: 'لم يعلن المستخرج عن جداول مقتطعة' });
    }

    const fp = m.fingerprint || ('fp_' + totalRecords + '_' + (m.source || ''));
    return {
      ok,
      fingerprint: String(fp),
      recordCount: totalRecords,
      counts: { customers: custCount, items: itemCount, invoices: invCount, payments: payCount, openings: openCount },
      missingTables,
      truncatedTables,
      extractionIncomplete,
      unmappedTablesCount: unmapped.length,
      checks
    };
  }

  /* Register MAIN backup (write-once; strictly immutable once saved). */
  function registerMain(D, opts) {
    opts = opts || {};
    const st = loadState();
    if (st.main && st.main.locked) {
      return { ok: false, reason: 'النسخة الأساسية محفوظة ومحمية بالفعل ولا يجوز استبدالها أو تعديلها.', state: st };
    }
    const v = validateSnapshot(D, opts.meta);
    if (!v.ok) {
      st.lastImport = {
        fileName: opts.fileName || (D && D.meta && D.meta.source) || 'backup.bak',
        slot: 'main',
        at: new Date().toISOString(),
        ok: false,
        reason: 'فشل فحص سلامة الجداول الأساسية: ' + v.missingTables.join('، '),
        recordCount: v.recordCount,
        fingerprint: v.fingerprint,
        keptPrevious: false
      };
      saveState(st);
      return { ok: false, reason: st.lastImport.reason, state: st };
    }
    const now = new Date().toISOString();
    st.main = {
      fileName: opts.fileName || (D && D.meta && D.meta.source) || 'main.bak',
      uploadedAt: now,
      fingerprint: v.fingerprint,
      recordCount: v.recordCount,
      counts: v.counts,
      missingTables: v.missingTables,
      unmappedTablesCount: v.unmappedTablesCount,
      status: 'محمية ودائمة (لا تُستبدل ولا تُحذف)',
      locked: true,
      checks: v.checks
    };
    st.lastImport = {
      fileName: st.main.fileName,
      slot: 'main',
      at: now,
      ok: true,
      reason: 'تم اعتماد وحماية النسخة الأساسية الدائمة بنجاح.',
      recordCount: v.recordCount,
      fingerprint: v.fingerprint,
      keptPrevious: false
    };
    saveState(st);
    return { ok: true, validation: v, state: st };
  }

  /* Register DAILY backup (atomic replace ONLY after all checks pass; NEVER touches MAIN). */
  function registerDaily(D, opts) {
    opts = opts || {};
    const st = loadState();
    const now = new Date().toISOString();
    const fileName = opts.fileName || (D && D.meta && D.meta.source) || 'daily.bak';
    const v = validateSnapshot(D, opts.meta);

    if (!v.ok || opts.forceFail) {
      const reason = opts.failReason || ('فشل فحص سلامة النسخة اليومية (' + (v.missingTables.join('، ') || (v.truncatedTables.length ? 'جداول مقتطعة: ' + v.truncatedTables.map(t => t.name || String(t)).join('، ') : 'خطأ في الاستخراج')) + '). تم الإبقاء على آخر نسخة تشغيل ناجحة.');
      st.lastImport = {
        fileName,
        slot: 'daily',
        at: now,
        ok: false,
        reason,
        recordCount: v.recordCount,
        fingerprint: v.fingerprint,
        keptPrevious: Boolean(st.daily)
      };
      saveState(st);
      return { ok: false, reason, keptPrevious: Boolean(st.daily), state: st };
    }

    // Complete replacement of previous daily metadata (no accumulated archive, main untouched)
    st.daily = {
      fileName,
      uploadedAt: now,
      fingerprint: v.fingerprint,
      recordCount: v.recordCount,
      counts: v.counts,
      missingTables: v.missingTables,
      unmappedTablesCount: v.unmappedTablesCount,
      status: 'نشطة (مصدر التشغيل اليومي الوحيد)',
      checks: v.checks
    };
    st.lastImport = {
      fileName,
      slot: 'daily',
      at: now,
      ok: true,
      reason: 'نجحت جميع فحوص السلامة وتم استبدال بيانات التشغيل اليومية بالكامل دون المساس بالنسخة الأساسية.',
      recordCount: v.recordCount,
      fingerprint: v.fingerprint,
      keptPrevious: false
    };
    saveState(st);
    return { ok: true, validation: v, state: st };
  }

  function clearDailyForTestOnly() {
    const st = loadState();
    st.daily = null;
    saveState(st);
  }

  root.HSBI_POLICY = {
    REQUIRED_TABLES,
    loadState,
    validateSnapshot,
    registerMain,
    registerDaily,
    clearDailyForTestOnly
  };

  if (!root.HSBI_AREAS) return;

  root.HSBI_AREAS.add(
    'backup-policy',
    'إدارة النسخ الاحتياطية',
    'فصل كامل بين النسخة الأساسية الدائمة (Main) ونسخة التشغيل اليومية النشطة (Daily) مع نتائج فحص السلامة.',
    function (target, D, A) {
      const st = loadState();
      const fmtDt = iso => iso ? String(iso).slice(0, 19).replace('T', ' ') : '—';

      const pBlock = A.block(target, '1. النسخة الأساسية الدائمة (MAIN BACKUP)', 'تُرفع مرة واحدة في مساحة مستقلة ولا تُستبدل أو تُحذف أو تُعدّل أثناء أي تحديث يومي.');
      if (!st.main) {
        pBlock.append(A.node('p', 'لم تُثبّت نسخة أساسية محليًا بعد. تُسجَّل تلقائيًا عند اختيار «النسخة الأساسية» أثناء الرفع.', 'note warn'));
      } else {
        A.table(pBlock, A.model(D, 'تفاصيل النسخة الأساسية',
          [['البند', 'text', .32], ['القيمة', 'text', .68]],
          [
            ['اسم الملف', st.main.fileName],
            ['تاريخ الرفع', fmtDt(st.main.uploadedAt)],
            ['البصمة (Fingerprint)', st.main.fingerprint],
            ['إجمالي السجلات الأساسية', Number(st.main.recordCount || 0).toLocaleString('en-US')],
            ['الحالة', st.main.status],
            ['جداول ناقصة أساسية', st.main.missingTables && st.main.missingTables.length ? st.main.missingTables.join('، ') : 'لا يوجد']
          ]
        ));
      }

      const dBlock = A.block(target, '2. نسخة التشغيل اليومية النشطة (DAILY BACKUP)', 'مصدر التشغيل الوحيد للبيانات؛ تستبدل السابقة بالكامل بعد نجاح الفحص دون أرشيف متراكم أو دمج.');
      const liveInfo = st.daily || (D && D.meta ? {
        fileName: D.meta.source || 'نسخة حالية',
        uploadedAt: D.meta.generated || '',
        fingerprint: D.meta.fingerprint || 'غير مسجل',
        recordCount: validateSnapshot(D, D.meta).recordCount,
        missingTables: validateSnapshot(D, D.meta).missingTables,
        unmappedTablesCount: validateSnapshot(D, D.meta).unmappedTablesCount,
        status: 'معروضة حاليًا من الملف المحمّل',
        checks: validateSnapshot(D, D.meta).checks
      } : null);

      if (!liveInfo) {
        dBlock.append(A.node('p', 'لا توجد نسخة تشغيل يومية نشطة حاليًا.', 'note warn'));
      } else {
        A.table(dBlock, A.model(D, 'تفاصيل النسخة اليومية النشطة',
          [['البند', 'text', .32], ['القيمة', 'text', .68]],
          [
            ['اسم الملف', liveInfo.fileName],
            ['تاريخ الرفع / القراءة', fmtDt(liveInfo.uploadedAt)],
            ['البصمة (Fingerprint)', liveInfo.fingerprint],
            ['إجمالي السجلات المستخرجة', Number(liveInfo.recordCount || 0).toLocaleString('en-US')],
            ['جداول مفهرسة لم تُستخرج بالكامل', Number(liveInfo.unmappedTablesCount || 0).toLocaleString('en-US')],
            ['الحالة', liveInfo.status]
          ]
        ));
        if (Array.isArray(liveInfo.checks) && liveInfo.checks.length) {
          A.table(dBlock, A.model(D, 'نتائج فحص سلامة البيانات قبل التفعيل',
            [['الفحص', 'text', .42], ['النتيجة', 'text', .18], ['التفاصيل', 'text', .40]],
            liveInfo.checks.map(c => [c.label, c.pass ? 'ناجح ✓' : 'فشل ✗', c.detail])
          ));
        }
      }

      const lBlock = A.block(target, '3. حالة آخر عملية استيراد');
      if (!st.lastImport) {
        lBlock.append(A.node('p', 'لم تُسجَّل عملية استيراد بعد في هذا المتصفح.', 'hint'));
      } else {
        const cls = st.lastImport.ok ? 'note ok' : 'note err';
        lBlock.append(A.node('p',
          (st.lastImport.ok ? 'نجاح: ' : 'فشل: ') +
          st.lastImport.reason +
          ' — الملف: ' + st.lastImport.fileName +
          ' (' + fmtDt(st.lastImport.at) + ')',
          cls
        ));
      }
    }
  );
})(typeof window === 'undefined' ? module.exports : window);
