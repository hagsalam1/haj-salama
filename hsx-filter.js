/* HSXFILTER — تفكيك الأمر العامي المركّب لفلتر واحد
   «وريني عملاء منشية اللي عليهم أكتر من ٢٠ ألف ومشتروش الشهر ده»
   → { area:'منشية', op:'gt', value:20000, status:'no_buy', period:{from:'2026-12-01', to:'2026-12-21'} }

   ليه: بدل ما الموديل يستنتج ٤ حقول من جملة، الحقول بتتفك هنا محليًا (0 توكن)
   والموديل يشوفها جاهزة، والفلتر المحلي يقدر يشتغل لوحده لو النت وقع.
*/
(function (root) {
  'use strict';

  var AR = '٠١٢٣٤٥٦٧٨٩';
  function num(s) { return String(s).replace(/[٠-٩]/g, function (d) { return String(AR.indexOf(d)); }).replace(/٬|,/g, ''); }
  function norm(v) {
    return String(v == null ? '' : v)
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
      .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[٠-٩]/g, function (d) { return String(AR.indexOf(d)); })
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  var AREAS = [
    ['ميت رهينه', ['ميت رهينه', 'ميت رهينة', 'رهينه']],
    ['ابوصير', ['ابوصير', 'ابو صير', 'أبوصير']],
    ['البدرشين', ['بدرشين', 'البدرشين']],
    ['سقاره', ['سقاره', 'سقارة']],
    ['شنباب', ['شنباب']],
    ['مرازيق', ['مرازيق']],
    ['منشيه', ['منشيه', 'منشية']],
    ['عجزيه', ['عجزيه', 'عجزية']],
    ['طرفايه', ['طرفايه', 'طرفاية']],
    ['حوامديه', ['حوامديه', 'حوامدية']]
  ];

  var MULT = { 'الف': 1000, 'ألف': 1000, 'الاف': 1000, 'آلاف': 1000, 'مليون': 1e6, 'ملايين': 1e6, 'k': 1000 };

  function amount(text) {
    /* v257: سقف طول قبل أي regex — إدخال طويل مش هيعلّق التبويب. */
    var t = num(norm(String(text == null ? '' : text).slice(0, 200)));
    function val(m, mult) { var v = Number(m); if (mult && MULT[mult]) v *= MULT[mult]; return v; }
    var m;
    if ((m = t.match(/(?:بين)\s*(\d+(?:\.\d+)?)\s*(الف|ألف|الاف|آلاف|مليون|ملايين)?\s*(?:و|ل)\s*(\d+(?:\.\d+)?)\s*(الف|ألف|الاف|آلاف|مليون|ملايين)?/))) {
      var mult = m[2] || m[4];
      return { op: 'between', value: val(m[1], mult), value2: val(m[3], m[4] || mult) };
    }
    if ((m = t.match(/(?:اكتر من|أكتر من|اكثر من|أكثر من|فوق|زياده عن|أعلى من|اعلى من|يجاوز)\s*(\d+(?:\.\d+)?)\s*(الف|ألف|الاف|آلاف|مليون|ملايين)?/))) {
      return { op: 'gt', value: val(m[1], m[2]) };
    }
    if ((m = t.match(/(?:اقل من|أقل من|تحت|دون)\s*(\d+(?:\.\d+)?)\s*(الف|ألف|الاف|آلاف|مليون|ملايين)?/))) {
      return { op: 'lt', value: val(m[1], m[2]) };
    }
    if ((m = t.match(/(\d+(?:\.\d+)?)\s*(الف|ألف|الاف|آلاف|مليون|ملايين)\s*(?:و|فوق|طالع)/))) {
      return { op: 'gt', value: val(m[1], m[2]) };
    }
    return null;
  }

  function period(text, ref) {
    var t = norm(text);
    ref = ref || '2026-12-21';
    var y = +ref.slice(0, 4), mo = +ref.slice(5, 7);
    var m;
    if (/الشهر ده|الشهر الحالي|الشهر دا/.test(t)) return { from: y + '-' + pad(mo) + '-01', to: ref, label: 'الشهر ده' };
    if (/الشهر اللي فات|الشهر الماضي|الشهر اللي فاتت/.test(t)) {
      var pm = mo === 1 ? 12 : mo - 1, py = mo === 1 ? y - 1 : y;
      return { from: py + '-' + pad(pm) + '-01', to: py + '-' + pad(pm) + '-' + daysIn(py, pm), label: 'الشهر اللي فات' };
    }
    if (/من اول الشهر|من أول الشهر/.test(t)) return { from: y + '-' + pad(mo) + '-01', to: ref, label: 'من أول الشهر' };
    if ((m = t.match(/اخر\s*(\d+)\s*يوم|آخر\s*(\d+)\s*يوم/))) {
      var n = +(m[1] || m[2]);
      return { from: addDays(ref, -n), to: ref, label: 'آخر ' + n + ' يوم' };
    }
    if (/اخر شهرين|آخر شهرين/.test(t)) { var pm2 = mo <= 2 ? mo + 10 : mo - 2, py2 = mo <= 2 ? y - 1 : y; return { from: py2 + '-' + pad(pm2) + '-01', to: ref, label: 'آخر شهرين' }; }
    if ((m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))) return { from: m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]), to: ref, label: 'من تاريخ' };
    if ((m = t.match(/من\s*(\d{1,2})\/(\d{1,2})/))) return { from: y + '-' + pad(+m[2]) + '-' + pad(+m[1]), to: ref, label: 'من تاريخ' };
    return null;
  }
  function pad(n) { return ('0' + n).slice(-2); }
  function daysIn(y, m) { return new Date(y, m, 0).getDate(); }
  function addDays(iso, n) { var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

  function status(text) {
    var t = norm(text);
    if (/مشتروش|مش بيشتروا|مش اشتروا|مشترواش|مش شاريين/.test(t)) return 'no_buy';
    if (/مادفعوش|مش دفعوا|مدفعوش|مش بيدفعوا|مادفعواش|مش دافعين|مش دافعه/.test(t)) return 'no_pay';
    if (/متاخر|متأخر/.test(t)) return 'late';
    if (/عليهم|مديون|مدينين|علينا/.test(t)) return 'debt';
    if (/ليه|ليهم عندنا|دايلين/.test(t)) return 'credit';
    return null;
  }

  function parse(question, opts) {
    opts = opts || {};
    var t = norm(question);
    var out = { question: question, area: null, amount: null, period: null, status: null, fields: 0 };
    for (var i = 0; i < AREAS.length; i++) {
      for (var j = 0; j < AREAS[i][1].length; j++) {
        if (t.indexOf(norm(AREAS[i][1][j])) >= 0) { out.area = AREAS[i][0]; break; }
      }
      if (out.area) break;
    }
    out.amount = amount(question);
    out.period = period(question, opts.ref);
    out.status = status(question);
    out.fields = (out.area ? 1 : 0) + (out.amount ? 1 : 0) + (out.period ? 1 : 0) + (out.status ? 1 : 0);
    return out;
  }

  /* فلتر محلي على صفوف العملاء: area من الاسم + رصيد */
  function apply(customers, f) {
    return (customers || []).filter(function (c) {
      if (f.area && norm(c.name).indexOf(norm(f.area).replace(/ه$/, 'ه')) < 0) {
        // مطابقة مرنة: «سقاره» أو «سقارة» أو «البدرشين» أو «بدرشين»
        var a = norm(f.area), nm = norm(c.name);
        var variants = [a, a.replace(/^ال/, ''), 'ال' + a.replace(/^ال/, '')];
        if (!variants.some(function (v) { return nm.indexOf(v) >= 0; })) return false;
      }
      if (f.amount) {
        var b = Number(c.balance || 0);
        if (f.amount.op === 'gt' && !(b > f.amount.value)) return false;
        if (f.amount.op === 'lt' && !(b < f.amount.value)) return false;
        if (f.amount.op === 'between' && !(b >= f.amount.value && b <= f.amount.value2)) return false;
      }
      if (f.status === 'debt' && !(Number(c.balance || 0) > 0.01)) return false;
      if (f.status === 'credit' && !(Number(c.balance || 0) < -0.01)) return false;
      return true;
    });
  }

  root.HSXFILTER = { parse: parse, apply: apply, norm: norm, amount: amount, period: period, status: status, areas: AREAS.map(function (a) { return a[0]; }) };
})(typeof window !== 'undefined' ? window : this);
