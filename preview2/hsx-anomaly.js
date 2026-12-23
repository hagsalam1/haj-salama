/* hsx-anomaly.js — كاشف الشذوذ المحلي لمنصة الحاج سلامة
   بيشتغل على النسخة الاحتياطية زي ما هي: {customers, invoices, items, meta}
   صفر تبعيات · صفر نت · كل فحص هنا اتأكد على ملف 21/12 الحقيقي قبل ما يتكتب. */
(function (root) {
  'use strict';
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function isDay(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v); }
  function refDay(data, ref) {
    if (isDay(ref)) return ref;
    if (data && data.meta && isDay(data.meta.day)) return data.meta.day;
    var mx = '';
    (data.invoices || []).forEach(function (i) { if (isDay(i.date) && i.date > mx) mx = i.date; });
    return mx || '1970-01-01';
  }
  function openingish(inv) { return /^\s*رصيد سابق/.test(String(inv.number || inv.statement || '')); }
  function paymentish(inv) { return /سداد|دفعة|تحصيل|قبض/.test(String(inv.statement || inv.number || '')); }

  function scan(data, opt) {
    opt = opt || {};
    var ref = refDay(data, opt.ref), t0 = (root.performance || Date).now();
    var out = [], push = function (code, sev, amount, where, msg) {
      out.push({ code: code, sev: sev, amount: Math.round(num(amount) * 100) / 100, ref: where, msg: msg });
    };
    var seen = {};

    (data.invoices || []).forEach(function (inv, idx) {
      var where = { i: idx, number: inv.number || '', date: inv.date || '', kind: inv.kind || '', customer: inv.customer_code || '', name: inv.customer_name || '', total: num(inv.total) };
      var lines = inv.lines || [], total = num(inv.total);
      var open = !!inv.is_opening_row;

      /* ١) سطر افتتاحي من غير علامة الافتتاحي → البرنامج بيحسبه فاتورة */
      if (!open && openingish(inv)) push('opening_unflagged', 3, total, where, 'رصيد سابق من غير علامة is_opening_row — هيتحسب فاتورة');

      /* ٢) تاريخ في المستقبل */
      if (isDay(inv.date) && inv.date > ref) push('future_date', 3, total, where, 'تاريخ ' + inv.date + ' بعد آخر يوم في الداتا (' + ref + ')');

      /* ٣) الإجمالي مش مطابق لمجموع الأصناف (بعد الخصم) */
      if (lines.length) {
        var s = 0, sp = 0;
        lines.forEach(function (l) {
          var lt = num(l.total), calc = num(l.qty) * num(l.price);
          s += lt; sp += calc;
          if (lt && calc && Math.abs(lt - calc) > 1) push('line_mismatch', 2, Math.abs(lt - calc), where, 'سطر ' + (l.item_name || l.item_code) + ': ' + lt + ' ≠ ' + calc);
        });
        /* البرنامج بيخزّن الإجمالي مرة بعد الخصم ومرة قبله — بنقبل الاتنين */
        var d1 = Math.abs(s - total), d2 = Math.abs(s - num(inv.discount) - total);
        if (d1 > 1 && d2 > 1) push('total_mismatch', 2, Math.min(d1, d2), where, 'الإجمالي ' + total + ' ومجموع الأصناف ' + Math.round(s * 100) / 100);
        lines.forEach(function (l, li) {
          if (num(l.qty) > (opt.maxQty || 500)) push('qty_huge', 1, num(l.total), where, 'كمية ' + l.qty + ' في سطر ' + (li + 1) + ' (' + (l.item_name || l.item_code) + ')');
        });
      }

      /* ٤) أصناف خرجت بإجمالي صفر */
      if (lines.length && total === 0) push('zero_total', 3, 0, where, 'أصناف (' + lines.length + ') بإجمالي صفر');

      /* ٥) فاتورة من غير أصناف وإجماليها أكبر من صفر */
      if (!lines.length && !open && !paymentish(inv) && total > 0) push('no_lines', 2, total, where, 'فاتورة من غير أصناف وإجماليها ' + total);

      /* ٦) رقم الفاتورة مستخدم مرتين لنفس العميل */
      if (inv.number && !open && !openingish(inv) && !paymentish(inv)) {
        var k = inv.number + '|' + (inv.customer_code || '');
        if (seen[k]) push('dup_number', 1, total, where, 'رقم ' + inv.number + ' مستخدم قبل كده لنفس العميل (فاتورة ' + seen[k].number + ')');
        else seen[k] = where;
      }
    });

    /* ٧) سجل الحذف: هل أصلًا في أثر للحذف في النسخة؟ */
    var fields = {}; (data.invoices || []).slice(0, 300).forEach(function (i) { Object.keys(i).forEach(function (k) { fields[k] = 1; }); });
    var delFields = ['deleted', 'void', 'canceled', 'cancelled', 'is_deleted', 'removed', 'storno', 'status', 'log', 'audit', 'tombstone'].filter(function (k) { return fields[k]; });
    if (!delFields.length) push('no_deletion_log', 3, 0, { i: -1 }, 'مفيش أي أثر للحذف في النسخة — الفاتورة المشالة بتختفي ومحدش يعرف مين شالها ولا إمتى');

    var by = {}, sev = { 1: 0, 2: 0, 3: 0 };
    out.forEach(function (x) { by[x.code] = (by[x.code] || 0) + 1; sev[x.sev]++; });
    out.sort(function (a, b) { return b.sev - a.sev || b.amount - a.amount; });
    return { ref: ref, total: out.length, byCode: by, bySev: sev, issues: out, top: out.slice(0, num(opt.top || 15)), ms: Math.round(((root.performance || Date).now() - t0) * 100) / 100 };
  }

  /* سطر واحد يتقال للمستخدم */
  function headline(r) {
    if (!r.total) return 'مفيش أي شذوذ في البيانات.';
    var parts = [];
    var L = { line_mismatch: 'سطر مش مطابق', opening_unflagged: 'رصيد سابق من غير علامة', future_date: 'فاتورة بتاريخ مستقبلي', total_mismatch: 'إجمالي مش مطابق للأصناف', dup_number: 'رقم فاتورة مكرر', no_lines: 'فاتورة من غير أصناف', zero_total: 'أصناف بإجمالي صفر', qty_huge: 'كمية كبيرة', no_deletion_log: 'مفيش سجل حذف' };
    Object.keys(r.byCode).forEach(function (k) { if (L[k]) parts.push(L[k] + ' ' + r.byCode[k]); });
    return 'لقيت ' + r.total + ' حاجة تستاهل مراجعة: ' + parts.join(' · ') + '.';
  }

  var api = { scan: scan, headline: headline, refDay: refDay };
  root.HSXANOMALY = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
