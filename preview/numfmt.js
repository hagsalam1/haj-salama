/* numfmt.js — دالة تنسيق الأرقام الوحيدة في المنصة.
   القاعدة: الأعداد الصحيحة من غير كسور (12,500) والكسور بقرشين (12,500.25).
   أي شاشة بتعرض فلوس أو أعداد بتستخدم HSBI_FMT_MONEY / HSBI_FMT_INT من هنا. */
(function (root) {
  'use strict';

  var Dec = (typeof window !== 'undefined' && window.Decimal) ? window.Decimal : null;
  function money(n) {
    if (n === null || n === undefined || n === '') return '\u2014';
    var v = Number(n);
    if (!isFinite(v)) return '\u2014';
    var r;
    if (Dec) {                              /* تقريب عشري دقيق (decimal.js) بدل عومة الفلوت */
      try { r = new Dec(v).toDecimalPlaces(0, Dec.ROUND_HALF_UP).toNumber(); } catch (e) { r = Math.round(v); }
    } else { r = Math.round(v); }
    if (r === 0) return '0';
    return r.toLocaleString('en-US');
  }

  /* شكل مختصر للأرقام الكبيرة: 35.0 مليون / 540 ألف */
  function short(n) {
    if (n === null || n === undefined || n === '') return '\u2014';
    var v = Number(n);
    if (!isFinite(v)) return '\u2014';
    var a = Math.abs(v), sign = v < 0 ? '-' : '';
    if (a >= 1e12) return sign + (a / 1e9).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, '') + ' مليار';
    return money(v);
  }

  function int(n) {
    if (n === null || n === undefined || n === '') return '—';
    var v = Number(n);
    if (!isFinite(v)) return '—';
    return Math.round(v).toLocaleString('en-US');
  }

  root.HSBI_FMT_MONEY = money;
  root.HSBI_FMT_INT = int;
  root.HSBI_NUM = { money: money, int: int, short: short };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : globalThis).HSBI_NUM;

/* ===== كروت الأرقام: لون بيحمل معنى + شكل مختصر للأرقام الكبيرة ===== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;
  var NEG = /(مديون|مديونية|سالب|متأخر|متأخرة|ناقص|خصم|مصروف|مصروفات|عجز|فاقد|خسارة|مستحق عليك|غير محصّل)/;
  var POS = /(صافي الربح|الربح|الربحية|المحصّل|المحصل|المدفوع|المسدد|صافي البيع|إجمالي البيع|المبيعات|قيمة المخزون|التحصيل)/;

  function num(txt) {
    if (!txt) return null;
    var t = String(txt).replace(/[^\d.\-]/g, '');
    if (!t || t === '-' || t === '.') return null;
    var v = Number(t);
    return isFinite(v) ? v : null;
  }

  function tone(label, v) {
    if (v != null && v < 0) return 'neg';
    if (NEG.test(label || '')) return 'neg';
    if (POS.test(label || '')) return 'pos';
    return 'neu';
  }

  function apply(scope) {
    var box = scope || document;
    var cards = box.querySelectorAll('.kpi');
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      var labEl = c.querySelector('.lab, .l');
      var valEl = c.querySelector('.val');
      if (!valEl) continue;
      var label = labEl ? labEl.textContent : '';
      var raw = valEl.getAttribute('data-raw');
      var v = raw != null ? Number(raw) : num(valEl.textContent);
      if (v != null && raw == null) valEl.setAttribute('data-raw', String(v));
      var t = tone(label, v);
      c.classList.remove('kpi-pos', 'kpi-neg', 'kpi-neu');
      c.classList.add('kpi-' + t);
      if (v == null) continue;
      var exact = root.HSBI_FMT_MONEY ? root.HSBI_FMT_MONEY(v) : String(v);
      var shown = (Math.abs(v) >= 1e6 && root.HSBI_NUM && root.HSBI_NUM.short) ? root.HSBI_NUM.short(v) : exact;
      var bdi = valEl.querySelector('bdi') || valEl;
      if (bdi.textContent !== shown) bdi.textContent = shown;
      valEl.title = 'الرقم بالتفصيل: ' + exact + ' ج.م';
      valEl.style.fontSize = '';           /* نلغي تصغير الخط القديم */
      if (shown !== exact) c.classList.add('kpi-short');
    }
    /* أي رقم سالب في الجداول يبقى أحمر */
    var negs = box.querySelectorAll('td.num, td.n');
    for (var j = 0; j < negs.length; j++) {
      var nv = num(negs[j].textContent);
      negs[j].classList.toggle('is-neg', nv != null && nv < 0);
      negs[j].classList.toggle('is-pos', nv != null && nv > 0);
    }
  }

  var timer = null;
  function schedule() { clearTimeout(timer); timer = setTimeout(function () { apply(document); }, 250); }

  function boot() {
    apply(document);
    document.addEventListener('click', schedule, true);
    if (root.MutationObserver) {
      try { new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  root.HSBI_NUMCARD = { apply: apply };
})(typeof window !== 'undefined' ? window : globalThis);
