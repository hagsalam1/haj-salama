/* HSXFILTER — تفكيك الأمر العامي المركّب لفلتر واحد
   «وريني عملاء <المنطقة> اللي عليهم أكتر من ٢٠ ألف ومشتروش الشهر ده»
   → { area:'<المنطقة>', op:'gt', value:20000, status:'no_buy', period:{...} }

   ليه: بدل ما الموديل يستنتج ٤ حقول من جملة، الحقول بتتفك هنا محليًا (0 توكن)
   والموديل يشوفها جاهزة، والفلتر المحلي يقدر يشتغل لوحده لو النت وقع.

   v820: قاموس المناطق مابقاش مكتوب في الكود. كان فيه جدول بأسماء قرى/عائلات من
   بيانات العملاء نفسه — وده بيانات العميل، ومكانها مش ملف بيتنزّل على المتصفح.
   بقى القاموس بيتولّد وقت التشغيل من سجلات العملاء اللي التطبيق محمّل بها أصلاً:
   من حقل العنوان أولًا، ولو العنوان فاضي في الملف كله من آخر كلمة/كلمتين في الاسم
   المتكررة عند ٣ عملاء أو أكتر. نفس المطابقة، ومفيش ولا اسم مكتوب هنا.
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

  /* ---------- قاموس المناطق: بيتولّد من البيانات، مش مكتوب هنا ---------- */
  var VOCAB = { arr: null, src: '', list: [], map: {} };

  function rootCustomers() {
    try {
      var g = root.HSBI_GET_DATA;
      if (typeof g === 'function') {
        var d = g();
        if (d && d.customers && d.customers.length) return d.customers;
      }
    } catch (e) { }
    try { if (root.__hsxCustomers && root.__hsxCustomers.length) return root.__hsxCustomers; } catch (e2) { }
    return null;
  }

  function words(s) { var n = norm(s); return n ? n.split(' ') : []; }

  function collect(customers, field) {
    var map = {}, hits = 0;
    (customers || []).forEach(function (c) {
      var raw = String((c && c[field]) || '');
      if (!raw) return;
      hits++;
      var w = words(raw);
      for (var n = 1; n <= 3 && n <= w.length; n++) {
        for (var i = 0; i + n <= w.length; i++) {
          var k = w.slice(i, i + n).join(' ');
          var rec = map[k] || (map[k] = { n: 0, full: false });
          rec.n++;
          if (n === w.length && i === 0) rec.full = true;
        }
      }
    });
    return { map: map, hits: hits };
  }

  function buildVocab(customers) {
    var arr = customers || [];
    var addr = collect(arr, 'address');
    var map = {}, src = 'address';
    if (addr.hits) {
      /* العنوان موجود: أي عبارة اتكررت عند عميلين أو أكتر، أو هي عنوان كامل.
         العنوان عند عميل واحد بس مش قاموس — دي حالة فردية مش منطقة. */
      Object.keys(addr.map).forEach(function (k) { if (addr.map[k].n >= 2 || addr.map[k].full) map[k] = addr.map[k]; });
      if (!Object.keys(map).length) src = 'address-thin';
    } else {
      /* مفيش عنوان خالص في الملف: آخر كلمة من الاسم، بشرط التكرار عند ٣ عملاء
         أو أكتر. العتبة دي هي اللي بتمنع اسم شخص إنه يتحسب منطقة (اسم الشخص
         بيتكرر مرة أو مرتين، ومكان زي «القرية» بيتكرر مع ناس مختلفين). */
      src = 'name';
      (arr || []).forEach(function (c) {
        var w = words(c && c.name);
        if (w.length < 2) return;
        var k = w[w.length - 1];
        var rec = map[k] || (map[k] = { n: 0, full: false });
        rec.n++;
      });
      Object.keys(map).forEach(function (k) { if (map[k].n < 3) delete map[k]; });
    }
    var list = Object.keys(map).sort(function (a, b) {
      var wa = a.split(' ').length, wb = b.split(' ').length;
      if (wa !== wb) return wb - wa;
      return b.length - a.length;
    });
    return { arr: arr, src: src, list: list, map: map };
  }

  function vocab(customers) {
    var arr = customers || rootCustomers();
    if (VOCAB.arr === arr) return VOCAB;
    VOCAB = buildVocab(arr);
    try { root.__hsxAreaVocab = { src: VOCAB.src, n: VOCAB.list.length, at: Date.now() }; } catch (e) { }
    return VOCAB;
  }

  function areaIn(text, customers) {
    var V = vocab(customers);
    if (!V.list.length) return null;
    var padded = ' ' + norm(text) + ' ';
    for (var i = 0; i < V.list.length; i++) {
      var ph = V.list[i];
      var bare = ph.replace(/^ال/, '');
      var vars = [ph, bare, 'ال' + bare];
      for (var j = 0; j < vars.length; j++) {
        if (vars[j] && padded.indexOf(' ' + vars[j] + ' ') >= 0) return ph;
      }
    }
    return null;
  }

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
    var out = { question: question, area: null, amount: null, period: null, status: null, fields: 0 };
    try { out.area = areaIn(question, opts.customers); } catch (e) { out.area = null; }
    out.amount = amount(question);
    out.period = period(question, opts.ref);
    out.status = status(question);
    out.fields = (out.area ? 1 : 0) + (out.amount ? 1 : 0) + (out.period ? 1 : 0) + (out.status ? 1 : 0);
    return out;
  }

  /* فلتر محلي على صفوف العملاء: منطقة (من الاسم أو العنوان) + رصيد */
  function apply(customers, f) {
    return (customers || []).filter(function (c) {
      if (f.area) {
        var a = norm(f.area);
        var bare = a.replace(/^ال/, '');
        var variants = [a, bare, 'ال' + bare];
        var hay = norm(c && c.name) + ' ' + norm(c && c.address);
        if (!variants.some(function (v) { return v && hay.indexOf(v) >= 0; })) return false;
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

  root.HSXFILTER = {
    parse: parse, apply: apply, norm: norm, amount: amount, period: period, status: status,
    /* الأسماء بقت بتتولّد من البيانات — الدالة دي بترجّع قاموس اللحظة، مش جدول ثابت. */
    areas: function () { return vocab().list.slice(); },
    vocabInfo: function () { var V = vocab(); return { src: V.src, n: V.list.length }; }
  };
})(typeof window !== 'undefined' ? window : this);
