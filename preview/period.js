/* period.js — موديل الفترة الوحيد في المنصة.
   كل بطاقة معلّمة بفترة بتقرأ من هنا، والتحكم من تواريخ مركز التقارير.
   البطاقات اللحظية (أرصدة العملاء، قيمة المخزون، المدينون، أعمار الديون، أرصدة الموردين، المخزون)
   مش بتتأثر بالفترة وبتفضل على كل البيانات. */
(function (root) {
  'use strict';

  var state = { from: '', to: '', source: 'auto' };   /* auto = آخر 30 يوم حركة */

  function iso(d) {
    if (d == null || d === '') return '';
    var t = String(d).trim().replace(/\//g, '-');
    var m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return '';
    var y = +m[1], mo = +m[2], da = +m[3];
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return '';
    return m[1] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + da).slice(-2);
  }

  function data() {
    try { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {}; } catch (e) { return {}; }
  }

  /* آخر N يوم حركة فعلية من أيام النسخة (مش كل تاريخ الملف). */
  function autoWindow(n) {
    var D = data();
    var days = (D.days || []).map(function (d) { return iso(d.date); }).filter(Boolean).sort();
    if (!days.length) return { from: '', to: '', days: 0 };
    var tail = days.slice(-(n || 30));
    return { from: tail[0], to: tail[tail.length - 1], days: tail.length };
  }

  function window_() {
    if (state.from && state.to) return { from: state.from, to: state.to, days: null, source: state.source };
    var w = autoWindow(30);
    return { from: w.from, to: w.to, days: w.days, source: 'auto' };
  }

  function includes(date) {
    var w = window_();
    if (!w.from || !w.to) return true;
    var d = iso(date);
    if (!d) return false;
    return d >= w.from && d <= w.to;
  }

  function filter(list, key) {
    key = key || 'date';
    var w = window_();
    if (!w.from || !w.to) return (list || []).slice();
    return (list || []).filter(function (x) { return x && includes(x[key]); });
  }

  function set(from, to, source) {
    var f = iso(from), t = iso(to);
    if (f && t && f > t) { var tmp = f; f = t; t = tmp; }
    state.from = f; state.to = t; state.source = source || 'user';
    try { root.dispatchEvent(new CustomEvent('hsbi-period', { detail: window_() })); } catch (e) {}
    return window_();
  }

  function reset() { state.from = ''; state.to = ''; state.source = 'auto'; return window_(); }

  function label() {
    var w = window_();
    if (!w.from || !w.to) return 'كل الفترة';
    return w.from + ' إلى ' + w.to + (w.days ? ' · ' + w.days + ' يوم حركة' : '');
  }

  /* فحص ذاتي: بطاقة معلّمة بفترة ما يصحّ تساوي إجمالي كل الزمن وفيه حركة خارج الفترة. */
  function selfCheck(periodTotal, allTimeTotal, list, key) {
    var all = (list || []).slice();
    var w = window_();
    if (!w.from || !w.to) return '';
    var outside = all.filter(function (x) { var d = iso(x[key || 'date']); return d && (d < w.from || d > w.to); }).length;
    if (outside > 0 && periodTotal != null && allTimeTotal != null && Math.abs(periodTotal - allTimeTotal) < 1) {
      try { console.error('HSBI self-check: بطاقة الفترة = إجمالي كل الزمن مع ' + outside + ' حركة خارج الفترة (' + w.from + ' → ' + w.to + ')'); } catch (e) {}
      return 'period-equals-alltime';
    }
    return '';
  }

  root.HSBI_PERIOD = {
    iso: iso,
    window: window_,
    includes: includes,
    filter: filter,
    set: set,
    reset: reset,
    label: label,
    selfCheck: selfCheck
  };
})(typeof window !== 'undefined' ? window : globalThis);
