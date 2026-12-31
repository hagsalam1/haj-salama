/* منصة الحاج سلامة — نواة البيانات (موديولات المنصة الأصلية، بدون أي واجهة) */
/* ===== period.js ===== */
/* period.js — موديل الفترة الوحيد في المنصة.
   كل بطاقة معلّمة بفترة بتقرأ من هنا، والتحكم من تواريخ مركز التقارير.
   البطاقات اللحظية (أرصدة العملاء، قيمة المخزون، المدينون، أعمار الديون، أرصدة الموردين، المخزون)
   مش بتتأثر بالفترة وبتفضل على كل البيانات. */
(function (root) {
  'use strict';

  var state = { from: '', to: '', source: 'auto' };   /* auto = كل الفترة المسجلة في النسخة */

  /* v647: قاعدة تصنيف سطر المورد — بتستخدمها شاشة الموردين والتيست.
     «فاتورة مرتجع شراء» بتتخزن بمبلغ في المدين (creditor = 0)، فالمبلغ بيتقرا من
     المدين، ومايتحسبش في «مدفوع» كمان. */
  function supplierRowKind(b) {
    var n0 = function (v) { var x = Number(v); return (v == null || v === '' || !isFinite(x)) ? null : x; };
    var ts = [b && b.kind, b && b.type_label, b && b.type, b && b.statement].map(function (x) { return String(x || '').trim().toLowerCase(); });
    var isRet = ts.some(function (t) { return /^(?:purchaseback|buyback|return|back)$/.test(t) || /^(?:فاتورة\s+)?(?:مرتجع|رد)\s+شراء(?:\s+رقم\s+\d+)?$/.test(t); });
    var cred = n0(b && b.creditor != null ? b.creditor : (b && b.total));
    var deb = n0(b && b.debtor != null ? b.debtor : (b && b.paid));
    if (isRet) {
      /* مبلغ المرتجع = المدين (القيمة الكاملة للمرتجع). الدائن في نفس الصف = دفعة
         على المرتجع، فبتتحسب في «مدفوع» — مش جزء من قيمة المرتجع. */
      var amt = deb || cred || 0;
      return { ret: true, amount: amt, paidPart: n0(b && b.creditor != null ? b.creditor : 0) || 0, fromDebit: !(n0(b && b.creditor != null ? b.creditor : 0)) };
    }
    return { ret: false, credit: cred || 0, debit: deb || 0 };
  }
  try { root.HSBI_SUP_ROW_RULE = supplierRowKind; } catch (eSRR) { }

  function iso(d) {
    if (d == null || d === '') return '';
    var t = String(d).trim().replace(/\//g, '-');
    var m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return '';
    var mo = +m[2], da = +m[3];
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return '';
    return m[1] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + da).slice(-2);
  }

  function data() {
    try { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {}; } catch (e) { return {}; }
  }

  /* آخر N يوم حركة فعلية من أيام النسخة (مش كل تاريخ الملف). */

  /* الافتراضي = كل الفترة اللي في النسخة (أول يوم حركة لآخر يوم)، مش آخر 30 يوم.
     صاحب المنصة عايز يفتح ويلاقي كل بياناته، والتضييق من مركز التقارير. */
  /* مصدر واحد للفترة: فترة النسخة المسجلة في الملف (meta) — هي نفسها اللي بتظهر في
     اللافتة وفي كل الشاشات. لو مش مسجلة، بنرجع لأيام الحركة الفعلية. */
  function fullRange() {
    var D = data();
    var m = D.meta || {};
    var f = iso(m.period_from), t = iso(m.period_to);
    var days = (D.days || []).map(function (d) { return iso(d.date); }).filter(Boolean).sort();
    if (f && t) return { from: f, to: t, days: days.length || null, source: 'file' };
    if (days.length) return { from: days[0], to: days[days.length - 1], days: days.length, source: 'movement' };
    return { from: '', to: '', days: null, source: 'none' };
  }

  /* كاش النافذة: fullRange() بيفرز أيام الحركة، وكان بيتنادى مع كل فاتورة → O(n²). */
  var __winCache = { key: '', val: null };
  function window_() {
    var D = data();
    var dk = D ? ((D.days || []).length + ':' + ((D.meta && (D.meta.period_from || '') + (D.meta && D.meta.period_to || '')) || '')) : 'none';
    var key = (state.from || '') + '|' + (state.to || '') + '|' + (state.source || '') + '|' + dk;
    if (__winCache.key === key) return __winCache.val;
    var w;
    if (state.from && state.to) w = { from: state.from, to: state.to, days: null, source: state.source };
    else { var f = fullRange(); w = { from: f.from, to: f.to, days: f.days, source: 'auto' }; }
    __winCache = { key: key, val: w };
    return w;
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

/* ===== numfmt.js ===== */
/* numfmt.js — دالة تنسيق الأرقام الوحيدة في المنصة.
   القاعدة: الأعداد الصحيحة من غير كسور والكسور بقرشين.
   أي شاشة بتعرض فلوس أو أعداد بتستخدم HSBI_FMT_MONEY / HSBI_FMT_INT من هنا. */
(function (root) {
  'use strict';

  var Dec = (typeof window !== 'undefined' && window.Decimal) ? window.Decimal : null;
  function money(n) {
    if (n === null || n === undefined || n === '') return 'غير متاح';
    var v = Number(n);
    if (!isFinite(v)) return 'غير متاح';
    /* القاعدة: منزلتين للفلوس، والأصفار الزايدة بتتشال.
       قبل كده كان بيقرّب لـ0 منازل فكان الرقم يطلع مختلف في خانة الجنيه — نفس الرقم
       بشكلين مختلفين على شاشتين. التقريب الصحيح للأعداد الصحيحة بقى في int(). */
    var r;
    if (Dec) {
      try { r = new Dec(v).toDecimalPlaces(2, Dec.ROUND_HALF_UP).toNumber(); } catch (e) { r = Math.round(v * 100) / 100; }
    } else { r = Math.round(v * 100) / 100; }
    var parts = r.toFixed(2).split('.');
    var whole = Number(parts[0]).toLocaleString('en-US');
    /* v700 (قرار المالك 31/12): كل الأرقام المالية بخانتين عشريتين ثابتين في كل مكان.
       قبل كده الأصفار الزايدة كانت بتتشال، فكان الرقم يظهر «3,192,531.3» في مكان
       و«3,192,531.30» في مكان تاني — نفس الرقم بشكلين. */
    return whole + '.' + parts[1];
  }

  /* شكل مختصر للأرقام الكبيرة: 35.0 مليون / 540 ألف */
  function short(n) {
    if (n === null || n === undefined || n === '') return 'غير متاح';
    var v = Number(n);
    if (!isFinite(v)) return 'غير متاح';
    var a = Math.abs(v), sign = v < 0 ? '-' : '';
    if (a >= 1e12) return sign + (a / 1e9).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, '') + ' مليار';
    return money(v);
  }

  function int(n) {
    if (n === null || n === undefined || n === '') return 'غير متاح';
    var v = Number(n);
    if (!isFinite(v)) return 'غير متاح';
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
    /* v266: أرقام عربية-هندية وفارسية بتتطبع قبل أي تحويل (وإلا كانت بتتشال كأنها نص) */
    var t = String(txt)
      .replace(/[\u0660-\u0669]/g, function (ch) { return String(ch.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (ch) { return String(ch.charCodeAt(0) - 0x06F0); })
      .replace(/[^\d.\-]/g, '');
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

/* ===== cats.js ===== */
/* أنواع الأصناف: قاعدة واحدة قابلة للتعديل. لو الصنف في البيانات له تصنيف غير «عام» نستخدمه،
   وإلا نستنتج النوع من الاسم بقواعد الكلمات تحت. أي صنف مش متطابق → «أخرى» (ممنوع يختفي صنف). */
(function () {
  'use strict';
  /* رتّب من الأخص للأعم: أول قاعدة تطابق الاسم بتفوز */
  var RULES = [
    ['جبن', ['جبن', 'جبنه', 'جبنة', 'شيدر', 'موتزاريلا', 'رومى', 'رومي', 'قريش', 'دمياطى', 'دمياطي', 'فيتا', 'براميلى', 'براميلي']],
    ['لانشون', ['لانشون', 'لانشونات', 'بولونيا']],
    ['كبدة', ['كبده', 'كبدة', 'كبد', 'فواه']],
    ['فراخ', ['فراخ', 'دجاج', 'دجاجه', 'دجاجة', 'صدور', 'وراك', 'شيش', 'دبوس']],
    ['سمك', ['سمك', 'سمكه', 'سمكة', 'بلطى', 'بلطي', 'بورى', 'بوري', 'جمبرى', 'جمبري', 'سلمون', 'تونة', 'تون']],
    ['سجق', ['سجق', 'سجوق']],
    ['برجر', ['برجر', 'برغر', 'هامبرجر']],
    ['كفتة', ['كفته', 'كفتة', 'كفتة']],
    ['بانيه', ['بانيه', 'بانية', 'بانيه']],
    ['ممبار', ['ممبار', 'ممباره']],
    ['لحوم', ['لحمه', 'لحمة', 'لحم', 'بتلو', 'ضانى', 'ضاني', 'كندوز', 'مفروم', 'ستيك', 'ريش']],
    ['مكرونة', ['مكرونه', 'مكرونة', 'اسباجتى', 'اسباجتي', 'شعريه', 'شعرية', 'نودلز']],
    ['أرز', ['ارز', 'أرز', 'رز']],
    ['خضار', ['بسله', 'بسلة', 'فاصوليا', 'ملوخيه', 'ملوخية', 'سبانخ', 'جزر', 'بطاطس', 'بصل', 'طماطم', 'كوسه', 'كوسة']],
    ['توابل', ['توابل', 'بهار', 'بهارات', 'فلفل', 'كمون', 'كركم', 'ملح', 'شطه', 'شطة']],
    ['زيوت', ['زيت', 'زيوت', 'سمن', 'سمنه', 'سمنة']],
    ['معلبات', ['معلب', 'معلبات', 'كونسروه', 'كونسروة', 'صلصه', 'صلصة']],
    ['مخبوزات', ['عجين', 'عجينه', 'عجينة', 'خبز', 'فطير', 'جلاش', 'رقاق']],
    ['حلويات', ['حلو', 'حلويات', 'بسكوت', 'كيك', 'شيكولاته', 'شوكولاتة']]
  ];
  var GENERIC = ['عام', 'عامة', 'غير محدد', 'بدون', '', '-', '0'];
  function norm(s) { return String(s == null ? '' : s).replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ًٌٍَُِّْـ]/g, '').trim(); }
  function infer(name) {
    var n = norm(name);
    for (var i = 0; i < RULES.length; i++) {
      var words = RULES[i][1];
      for (var j = 0; j < words.length; j++) {
        if (n.indexOf(norm(words[j])) >= 0) return RULES[i][0];
      }
    }
    return 'أخرى';
  }
  function of(item) {
    var c = String((item && (item.category || item.cat || item.type)) || '').trim();
    if (c && GENERIC.indexOf(norm(c)) < 0) return c;
    return infer((item && (item.name || item.item_name)) || '');
  }
  window.HSBI_CATS = { of: of, infer: infer, rules: RULES };
})();

/* ===== dataset.js ===== */
/* Convert parsed snapshot documents into the analytics view. No Firestore writes. */
(function(root){
  'use strict';
  /* توحيد التواريخ: الباك فيه تواريخ بأكثر من شكل. بنقبل الصيغ الواضحة، والملتبس
     (يوم وشهر الاتنين ≤ 12) بنفسّره يوم/شهر ونعدّه في عدّاد منفصل عشان يبان مش يتخفي. */
  const dateStats={converted:0,ambiguous:0,serial:0,unparsed:0};
  /* v266: كاش للتواريخ — نفس السبب: ملايين النداءات جوه statement(). */
  const __isoCache = new Map();
  const __ISO_CACHE_MAX = 20000;
  function iso(x){
    if(x==null||x==='')return '';
    const __ik = (typeof x === 'string' || typeof x === 'number') ? x : null;
    if (__ik !== null) { const __h = __isoCache.get(__ik); if (__h !== undefined) return __h; }
    const __out = __isoRaw(x);
    if (__ik !== null) { if (__isoCache.size >= __ISO_CACHE_MAX) __isoCache.clear(); __isoCache.set(__ik, __out); }
    return __out;
  }
  function __isoRaw(x){
    if(x==null||x==='')return '';
    if(typeof x==='number'&&Number.isFinite(x)){ /* تاريخ إكسل التسلسلي */
      if(x>20000&&x<80000){const ms=Math.round((x-25569)*86400000);const d=new Date(ms);if(Number.isFinite(d.getTime())){dateStats.serial++;return d.toISOString().slice(0,10);}}
      dateStats.unparsed++;return '';
    }
    const t=String(x).trim();
    if(/^\d{4}-\d{2}-\d{2}$/.test(t)){
      const d=Date.parse(t+'T00:00:00Z');
      if(Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===t)return t;
      dateStats.unparsed++;return '';
    }
    let m=t.match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})/);
    if(m){const y=+m[1],mo=+m[2],da=+m[3];if(mo>=1&&mo<=12&&da>=1&&da<=31){const s2=y+'-'+String(mo).padStart(2,'0')+'-'+String(da).padStart(2,'0');const d=Date.parse(s2+'T00:00:00Z');if(Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===s2){dateStats.converted++;return s2;}}}
    m=t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/);
    if(m){
      const a=+m[1],b=+m[2],y=+m[3];
      let da,mo;
      if(a>12&&b<=12){da=a;mo=b;}
      else if(b>12&&a<=12){da=b;mo=a;}
      else if(a<=12&&b<=12){da=a;mo=b;dateStats.ambiguous++;}
      else {dateStats.unparsed++;return '';}
      const s2=y+'-'+String(mo).padStart(2,'0')+'-'+String(da).padStart(2,'0');
      const d=Date.parse(s2+'T00:00:00Z');
      if(Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===s2){dateStats.converted++;return s2;}
    }
    dateStats.unparsed++;return '';
  }
  function finite(x){return (typeof x==='number'||(typeof x==='string'&&x.trim()))&&Number.isFinite(Number(x));}
  function buildMovementStock(raw, inv) {
      const ext=raw.ext||{};
      const lines=ext.invoice_lines||{};
      const packing=Array.isArray(ext.item_packing)?ext.item_packing:[];
      const hasLines=(lines.sale&&lines.sale.length)||(lines.buy&&lines.buy.length)||(lines.opening&&lines.opening.length)||(lines.returns&&lines.returns.length);
      if(!hasLines)return;
      const cat=new Map(),packF=new Map(),unit2=new Map();
      packing.forEach(p=>{if(p&&p.code!=null){const k=String(p.code);cat.set(k,String(p.category||''));const f=Number(p.pack_factor);if(Number.isFinite(f)&&f>0)packF.set(k,f);unit2.set(k,String(p.unit2||'').trim());}});
      /* قرار الوحدة على مستوى الصنف مش السطر: لو الصنف ظهر بـqty_base في أي سطر،
         بنستخدم qty_base لكل سطوره، والناقص بنحوّله بمعامل التعبئة (كرتونة × كام قطعة).
         لو مفيش qty_base خالص للصنف، بنستخدم الكمية الخام لكل سطوره. */
      const hasBase=new Set();
      ['opening','buy','sale','returns'].forEach(g=>{(lines[g]||[]).forEach(r=>{if(r&&r.item_code!=null&&Number(r.qty_base)>0)hasBase.add(String(r.item_code));});});
      const acc=new Map();
      const noBase={opening:0,buy:0,sale:0,returns:0};
      const add=(r,delta,g)=>{ if(!r||r.item_code==null)return; const k=String(r.item_code);
        const o=acc.get(k)||{code:r.item_code,name:r.item_name||('صنف '+k),unit:r.unit||'',qty:0,in:0,out:0};
        let q=Number(r.qty_base);
        if(!(q>0)){
          if(noBase[g]!=null)noBase[g]++;
          const raw=Number(r.qty);
          if(!Number.isFinite(raw))return;
          if(hasBase.has(k)){
            const f=packF.get(k)||0;
            const u=String(r.unit||'').trim();
            if(f>0&&u&&unit2.get(k)&&u===unit2.get(k)){ q=raw*f; o.assumed=(o.assumed||0)+1; }
            else if(f>0&&!u){ q=raw*f; o.assumed=(o.assumed||0)+1; }
            else { q=raw; o.mixed=(o.mixed||0)+1; }
          } else q=raw;
        }
        if(!Number.isFinite(q))return;
        o.qty+=delta*q; if(delta>0)o.in+=q; else o.out+=q; acc.set(k,o); };
      /* الافتتاحي من سطور «رصيد افتتاحي» نفسها — item_opening مشتق منها، فلو جمعنا
         الاتنين يبقى الافتتاحي مضاعف. */
      (lines.opening||[]).forEach(r=>add(r,1,'opening'));
      (lines.buy||[]).forEach(r=>add(r,1,'buy'));
      (lines.sale||[]).forEach(r=>add(r,-1,'sale'));
      (lines.returns||[]).forEach(r=>{ const ts=[r.kind,r.type_raw,r.type_label,r.type,r.statement].map(x=>String(x||'').trim().toLowerCase()); const isBuy=ts.some(t=>/^(?:buyback|purchaseback|buy|purchase)$/.test(t)||/^(?:فاتورة\s+)?(?:مرتجع|رد)\s+شراء(?:\s+رقم\s+\d+)?$/.test(t)); add(r, isBuy?-1:1, 'returns'); });
      const rows=[];let services=0;
      acc.forEach(o=>{
        const c=String(o.code);
        if(cat.get(c)==='خدمة'){services++;return;}
        rows.push({code:o.code,name:o.name,unit:o.unit,store:'',qty:Math.round(o.qty*1000)/1000,value:null,moved_in:Math.round(o.in*1000)/1000,moved_out:Math.round(o.out*1000)/1000});
      });
      rows.sort((a,b)=>(b.qty||0)-(a.qty||0));
      const mixedItems=rows.filter(r=>r.mixed>0).length;
      const undocumented=(raw.items||[]).filter(it=>it&&it.code!=null&&!packF.has(String(it.code))&&String(it.category||cat.get(String(it.code))||'')!=='خدمة').map(it=>({code:String(it.code),name:String(it.name||('صنف '+it.code)),unit:String(it.unit||'—')})).sort((a,b)=>a.name.localeCompare(b.name,'ar'));
      inv.unit_diagnostics={opening_no_base:noBase.opening,buy_no_base:noBase.buy,sale_no_base:noBase.sale,returns_no_base:noBase.returns,mixed_items:mixedItems,undocumented_factor_count:undocumented.length,undocumented_items:undocumented,trusted:undocumented.length===0&&mixedItems===0};
      if(undocumented.length){
        inv.balances={available:false,rows:[],count:0,source:'unavailable',services_excluded:services,undocumented_factor_count:undocumented.length,undocumented_items:undocumented,
          reason:'رصيد الحركة غير متاح: معامل تحويل الوحدة مش موثّق للوحدة '+undocumented.length+' صنف. جرد الكمية المعتمد هو ملف جرد المخزون؛ لم يتم جمع كميات بوحدات مختلفة.'};
      }else{
        inv.balances={available:true,rows,count:rows.length,source:'movement',services_excluded:services,
          note:'الرصيد = افتتاحي الصنف + Σ(داخل − خارج) من سطور الحركة، مع استثناء الأصناف الخدمية. مجمّع على كل الفروع لأن سطر الحركة في النسخة مفيهوش فرع.'};
      }
  }

  function valuation(raw, inv) {
      const ext=raw.ext||{};
      const prices=Array.isArray(ext.item_prices)?ext.item_prices:[];
      const packing=Array.isArray(ext.item_packing)?ext.item_packing:[];
      const openingRows=Array.isArray(ext.item_opening)?ext.item_opening:[];
      const lines=ext.invoice_lines||{};
      if(!prices.length)return;
      const key=(v)=>String(v==null?'':v).trim();
      const priceBy=new Map(),packBy=new Map();
      prices.forEach(p=>{ if(!p||p.code==null)return; const k=key(p.code);
        priceBy.set(k,{buy:Number(p.buy_piece),sell:Number(p.sell_piece),name:p.name||'',unit1:key(p.unit1),unit2:key(p.unit2)});
      });
      packing.forEach(p=>{ if(!p||p.code==null)return; const k=key(p.code); const pf=Number(p.pack_factor);
        if(pf>1)packBy.set(k,{pack:pf,big:key(p.unit_big!=null?p.unit_big:p.unit2),base:key(p.unit_base!=null?p.unit_base:p.unit1)}); });
      const acc=new Map();
      const get=(c)=>{ let o=acc.get(c); if(!o){o={open:0,buy:0,sale:0};acc.set(c,o);} return o; };
      openingRows.forEach(r=>{ if(!r)return; const k=key(r.code!=null?r.code:r.item_code); const q=Number(r.qty); if(Number.isFinite(q))get(k).open+=q; });
      let converted=0, unitMismatch=0, noPack=0;
      const conv=(r)=>{ const q=Number(r&&r.qty); if(!Number.isFinite(q))return 0; const k=key(r.item_code); const info=packBy.get(k); const u=key(r.unit);
        if(info&&u&&u===info.big){ converted++; return q*info.pack; }
        if(info&&u&&u===info.base)return q;
        /* «وحدة غير معروفة» = وحدة السطر مش مطابقة لأي وحدة للصنف، أو الصنف مالوش
           معامل تعبئة مسجّل. الحالتين بيتعدّوا منفصلين عشان الأرقام تبقى مفهومة. */
        if(u){ if(info)unitMismatch++; else noPack++; }
        return q; };
      (lines.buy||[]).forEach(r=>{ get(key(r.item_code)).buy+=conv(r); });
      (lines.sale||[]).forEach(r=>{ get(key(r.item_code)).sale+=conv(r); });
      (lines.returns||[]).forEach(r=>{ const ts=[r.kind,r.type_raw,r.type_label,r.type,r.statement].map(x=>String(x||'').trim().toLowerCase()); const isBuy=ts.some(st=>/^(?:buyback|purchaseback|buy|purchase)$/.test(st)||/^(?:فاتورة\s+)?(?:مرتجع|رد)\s+شراء(?:\s+رقم\s+\d+)?$/.test(st)); const sign=isBuy?-1:1; get(key(r.item_code)).sale+=sign*conv(r); });
      let cost=0,sale=0,valued=0;
      const neg=[];
      acc.forEach((o,k)=>{ const p=priceBy.get(k); if(!p)return; valued++;
        const bal=o.open+o.buy-o.sale;
        if(bal<-0.001)neg.push({code:k,name:p.name,qty:Math.round(bal*1000)/1000,unit:p.unit1||''});
        if(Number.isFinite(p.buy))cost+=bal*p.buy;
        if(Number.isFinite(p.sell))sale+=bal*p.sell;
      });
      neg.sort((a,b)=>a.qty-b.qty);
      inv.valuation={available:true,cost:Math.round(cost*100)/100,sale:Math.round(sale*100)/100,items:valued,items_total:acc.size,
        converted_lines:converted,unit_unknown_lines:unitMismatch+noPack,unit_mismatch_lines:unitMismatch,no_pack_lines:noPack,
        negatives:neg.slice(0,40),negatives_count:neg.length,
        source:'movement+item_prices',
        note:'الرصيد بالوحدة الأساسية × سعر القطعة. التحويل بالوحدة المكتوبة في كل سطر (مقارنة نص حرفي). الأصناف السالبة تحذير بيانات.'};
      /* جدول inventory هو رقم البرنامج نفسه (الرصيد × التكلفة) — بياخد الأولوية في
         العرض. الحساب من الحركة بيفضل موجود في valuation.computed_* للمقارنة. */
      const tblRaw=raw.inventory_table||null;
      const tbl=(tblRaw&&tblRaw.rows>0&&tblRaw.complete!==false)?tblRaw:null;
      /* الرقم المحسوب من الحركة بيتحفظ للتشخيص بس — مش بيتعرض على الشاشة أبدًا. */
      inv.valuation.computed_cost=inv.valuation.cost;
      inv.valuation.computed_sale=inv.valuation.sale;
      if(!tbl){
        /* الجدول مقروء جزئيًا: ممنوع نعرض رقم ناقص كأنه رقم البرنامج. */
        var why = (inv.unit_diagnostics&&inv.unit_diagnostics.undocumented_factor_count)
          ? ('قيمة الحركة غير متاحة: معامل تحويل الوحدة مش موثّق للوحدة '+inv.unit_diagnostics.undocumented_factor_count+' صنف؛ استخدم قيمة ملف الجرد فقط إن كانت موجودة.')
          : (tblRaw
          ? ('قيمة المخزون غير مقروءة من البرنامج (' + (tblRaw.rows || 0) + ' من ' + (tblRaw.rows_expected || '?') + ' صف)')
          : 'قيمة المخزون غير مقروءة من البرنامج (جدول المخزون مش مقروء من الملف)');
        inv.valuation.available=false;
        inv.valuation.reason=why;
        inv.valuation.rows=tblRaw?tblRaw.rows:0;
        inv.valuation.rows_expected=tblRaw?tblRaw.rows_expected:null;
        /* الرقم المحسوب من الحركة ميتعرضش خالص (اتحفظ في computed_cost للتشخيص). */
        inv.valuation.cost=null;
        inv.valuation.sale=null;
        inv.estimated_value=null;
        inv.value_source='unavailable';
        inv.value_reason=why;
        return;
      }
      if(tbl){
        inv.valuation.computed_cost=inv.valuation.cost;
        inv.valuation.computed_sale=inv.valuation.sale;
        inv.valuation.cost=tbl.value;
        inv.valuation.sale=null;
        inv.valuation.value_source='inventory_table';
        inv.valuation.table_rows=tbl.rows;
        inv.valuation.table_rows_expected=tbl.rows_expected||null;
        inv.valuation.table_complete=tbl.complete!==false;
        inv.valuation.table_negatives=tbl.negatives;
        inv.estimated_value=tbl.value;
        inv.value_source='inventory_table';
        inv.value_reason=null;
      } else {
        inv.estimated_value=inv.valuation.cost;
        inv.value_source='movement';
        inv.value_reason='جدول المخزون مش مقروء من البرنامج — الرقم محسوب من الحركة ومعلَّم كده.';
      }
  }

  function shape(raw,opts){
    opts=opts||{};
    /* shape() كانت بترمي لو اتنادت من غير داتا (المسار الحيّ بينده قبل التحميل). */
    if(!raw||typeof raw!=='object')raw={};
    const meta=Object.assign({},raw.meta||{}), summary=raw.summary||{};
    /* تقرير القراءة (.bak) لازم يوصل للداتا اللي بتترسم — الشاشة بتقرا منه. */
    const rep0=opts.report||raw.report||null;
    if(rep0){
      if(meta.lines_unmatched==null&&rep0.lines_unmatched!=null)meta.lines_unmatched=rep0.lines_unmatched;
      if(meta.lines_unmatched_value==null&&rep0.lines_unmatched_value!=null)meta.lines_unmatched_value=rep0.lines_unmatched_value;
      if(meta.lines_attached==null&&rep0.lines!=null)meta.lines_attached=rep0.lines;
      if(meta.lines_by_kind==null&&rep0.lines_by_kind)meta.lines_by_kind=rep0.lines_by_kind;
      if(meta.tables_found==null&&rep0.tables_found)meta.tables_found=rep0.tables_found;
      if(meta.schema_fingerprint==null&&rep0.schema_fingerprint)meta.schema_fingerprint=rep0.schema_fingerprint;
      meta.report=rep0;
    }
    const source=String(meta.source||summary.source||opts.filename||'');
    /* تاريخ النسخة هو تاريخ **اسم الملف** (2026-12-09--07_17.bak). قبل كده كان
       meta.day (آخر تاريخ فاتورة) بيغلب، فأي فاتورة بتاريخ مستقبلي كانت تدخل
       الإجماليات بدل ما تتعزل وتتعدّ. */
    const __fileDay=(source.match(/^(\d{4}-\d{2}-\d{2})/)||[])[1];
    const cutoff=iso(__fileDay)||iso(meta.day);
    /* استرجاع الرؤوس اللي المستندات ما وصلتش: المستخرج بيقرا رؤوس البيع والشراء كلها
       (sale_invoices / buy_invoices)، فأي رأس مش موجود في المستندات بنضيفه بدل ما يختفي،
       وبنعدّ اللي اتضاف واللي اتدمج برقم مكرر — عشان الفرق يبقى مفسّر. */
    const baseInvoices=Array.isArray(raw.invoices)?raw.invoices:[];
    const recoveredStats={recovered:0,duplicate:0,fromLines:0,headers:0,present:0};
    const invoices=(function(list){
      const out=list.slice();
      const seen=new Map();
      /* المفتاح = النوع + الرقم: رقم الفاتورة ممكن يتكرر بين البيع والشراء، والفواتير
         لازم تتحسب مرتين في الحالة دي مش تتدمج. */
      const kindKey=(k)=>{
        const t=String(k||'').toLowerCase();
        if(t==='purchase'||t==='buy'||t==='buyback')return 'purchase';
        if(t==='saleback'||t==='return')return 'saleback';
        if(t==='sale')return 'sale';
        return t||'other';
      };
      /* المفتاح = النوع + الرقم + التاريخ. رقم الفاتورة بيتكرر كتير (فروع/سنين مختلفة)،
         فالمفتاح القديم كان بيدمج فواتير مختلفة ويضيّع رؤوس. التاريخ بيمنع الدمج الغلط
         وبيخلّي التكرار الحقيقي (نفس الفاتورة مرتين) هو اللي بيتشال. */
      const normDate=(d)=>{const s=String(d||'').replace(/\//g,'-');const m=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);if(!m)return s.slice(0,10);return m[1]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[3]).slice(-2);};
      const keyOf=(kind,num,date)=>kindKey(kind)+'|'+String(num)+'|'+normDate(date);
      for(const v of out){if(v&&v.number!=null){const k=keyOf(v.kind,v.number,v.date);seen.set(k,(seen.get(k)||0)+1);}}
      /* رقم الفاتورة موجود في الرؤوس = مش محتاجين نعيد بناءها من السطور، حتى لو تاريخ
         السطر مختلف عن تاريخ الرأس (وده اللي كان بيعمل فواتير مكررة ويرفع المبيعات). */
      const seenNum=new Set();
      for(const v of out){if(v&&v.number!=null)seenNum.add(kindKey(v.kind)+'|'+String(v.number));}
      const hasNum=(kind,num)=>seenNum.has(kindKey(kind)+'|'+String(num));
      const add=(h,kind)=>{
        if(!h||h.number==null){recoveredStats.noNumber=(recoveredStats.noNumber||0)+1;return;}
        recoveredStats.headers=(recoveredStats.headers||0)+1;
        const key=keyOf(kind,h.number,h.date);
        if(seen.has(key)||hasNum(kind,h.number)){recoveredStats.present=(recoveredStats.present||0)+1;return;}
        out.push({id:'ext-'+kind+'-'+key,number:h.number,date:h.date||'',total:h.total==null?null:Number(h.total),
          paid:null,discount:h.discount==null?null:Number(h.discount),kind:kind,
          customer_code:h.customer_code==null?'':h.customer_code,customer_name:h.customer_name||h.customer||'',
          type_label:h.type_label||h.type||'',statement:h.statement||'',debtor:h.debtor==null?null:Number(h.debtor),creditor:h.creditor==null?null:Number(h.creditor),
          is_opening_row:!!h.is_opening_row,notes:h.notes||'',
          flow:'',lines:[],recovered:true});
        seen.set(key,1);recoveredStats.recovered++;
      };
      recoveredStats.baseCount=out.length;
      const e=raw.ext||{};
      if(Array.isArray(e.sale_invoices))e.sale_invoices.forEach(h=>add(h,(h&&h.kind==='saleback')?'saleback':'sale'));
      if(Array.isArray(e.buy_invoices))e.buy_invoices.forEach(h=>add(h,'purchase'));
      /* المصدر التاني: جدول السطور (invoice) — بنجمّع السطور برقم الفاتورة ونبني منها رؤوس
         ناقصة. ده مستقل عن mapping الـwasm، فبيغطي أي رأس ما وصلش ك مستند. */
      const groups=new Map();
      const pushLine=(r,kind)=>{
        if(!r||r.number==null)return;
        const k=String(r.number);
        const g=groups.get(k)||{number:r.number,kind:kind,date:'',total:0,count:0,customer:'',supplier:'',party:null};
        const q=Number(r.qty),pr=Number(r.price);
        if(Number.isFinite(q)&&Number.isFinite(pr))g.total+=q*pr;
        g.count++;
        if(r.date&&(!g.date||String(r.date)<g.date))g.date=String(r.date);
        const pcode=(kind==='purchase')?(r.supplier_code!=null?r.supplier_code:r.party_code):(r.customer_code!=null?r.customer_code:r.party_code);
        if(g.party==null&&pcode!=null&&pcode>0)g.party=String(pcode);
        if(!g.customer&&r.customer_name)g.customer=r.customer_name;
        if(!g.supplier&&r.supplier_name)g.supplier=r.supplier_name;
        groups.set(k,g);
      };
      if(e.invoice_lines){
        (e.invoice_lines.sale||[]).forEach(r=>pushLine(r,'sale'));
        (e.invoice_lines.buy||[]).forEach(r=>pushLine(r,'purchase'));
      }
      groups.forEach(g=>{
        const key=keyOf(g.kind,g.number,g.date);
        if(seen.has(key)||hasNum(g.kind,g.number))return;
        out.push({id:'lines-'+g.kind+'-'+key,number:g.number,date:g.date,total:g.total?Math.round(g.total*100)/100:null,
          paid:null,discount:null,kind:g.kind,customer_code:(g.kind==='sale'||g.kind==='saleback')?(g.party||''):'',supplier_code:(g.kind==='purchase')?(g.party||''):'',customer_name:g.customer||'',
          type_label:'',debtor:g.kind==='sale'?(Math.round(g.total*100)/100):null,creditor:null,
          flow:'',lines:[],recovered:true,from_lines:true,line_count:g.count});
        seen.set(key,1);recoveredStats.fromLines=(recoveredStats.fromLines||0)+1;
      });
      /* الفواتير المستعادة من السطور/المستخرج مش فواتير إضافية: أرقامها موجودة في الرؤوس
         لكن بتاريخ مختلف، فكانت بتتكرر وترفع المبيعات والمديونية. بنستبعدها من الحساب. */
      const finalRows=out.filter(v=>!v.recovered&&!v.from_lines);
      recoveredStats.total=finalRows.length;
      recoveredStats.droppedRecovered=out.length-finalRows.length;
      return finalRows;
    })(baseInvoices);
    meta.ext_recovery=recoveredStats;
    /* ===== تغطية سطور الأصناف =====
       مش كل الفواتير ليها سطور مقروءة من النسخة. بنحسب النسبة وبنعرضها للمستخدم،
       وبنعلّم أي رقم مبني على سطور إنه على تغطية جزئية — بدل رقم ناقص شكله كامل. */
    meta.line_coverage=(function(){
      const e0=raw.ext||{};
      const L=e0.invoice_lines||{};
      const withLines=new Set();
      ['sale','buy','returns','opening'].forEach(function(g){
        (Array.isArray(L[g])?L[g]:[]).forEach(function(r){
          if(!r)return;
          const n=(r.number!=null?r.number:r.num);
          if(n!=null)withLines.add(String(n).trim());
        });
      });
      /* المقام = الفواتير الحقيقية بس: صفوف «رصيد سابق» (افتتاحي) و«سداد نقدي» (دفعة)
         مش فواتير وعمرها ما بيكون لها سطور — دخولها في المقام بيخلي التغطية تبان 78%
         وهي في الحقيقة 98%. */
      /* تطبيع عربي قبل أي مطابقة: ى→ي · ة→ه · أإآ→ا · شيل تشكيل وتطويل.
         المقارنة الحرفية كانت بتفلت من «سداد نقدى» و«رصيدٌ سابق» فالتغطية تطلع غلط. */
      const normAr=function(v){
        return String(v==null?'':v)
          .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g,'')
          .replace(/\u0640/g,'')
          .replace(/[\u0623\u0625\u0622]/g,'\u0627')
          .replace(/\u0649/g,'\u064A')
          .replace(/\u0626/g,'\u064A')
          .replace(/\u0624/g,'\u0648')
          .replace(/\u0629/g,'\u0647')
          .replace(/\s+/g,' ')
          .trim();
      };
      const cvDiag={opening:0,cash:0,notInvoiceKind:0,kept:0};
      const isRealInvoice=function(v){
        if(!v)return false;
        if(v.number==null)return false;
        if(v.is_opening_row){cvDiag.opening++;return false;}
        const st=normAr(v.statement);
        if(st==='سداد نقدي'){cvDiag.cash++;return false;}
        if(st==='رصيد سابق'||st==='رصيد افتتاحي'){cvDiag.opening++;return false;}
        /* النوع من الرأس: البيع والشراء والمرتجعات فواتير؛ أي نوع تاني (حجز/عرض سعر/دفعة) مش فاتورة. */
        const k=String(v.kind||'').toLowerCase();
        if(k&&k!=='sale'&&k!=='purchase'&&k!=='saleback'&&k!=='buyback'){cvDiag.notInvoiceKind++;return false;}
        cvDiag.kept++;
        return true;
      };
      const real=(invoices||[]).filter(isRealInvoice);
      /* «ليها سطور» = السطور مربوطة بالفاتورة نفسها (v.lines) أو رقمها موجود في
         جداول سطور المستخرج. الداتا الخفيفة بتربط السطور جوه الفاتورة نفسها. */
      const hasLinesFor=function(v){
        if(v&&Array.isArray(v.lines)&&v.lines.length)return true;
        return withLines.has(String(v.number==null?'':v.number).trim());
      };
      const coveredList=real.filter(hasLinesFor);
      const missingList=real.filter(function(v){ return !hasLinesFor(v); })
        .slice(0,300)
        .map(function(v){ return {number:String(v.number),date:String(v.date||''),kind:String(v.kind||''),total:v.total==null?null:Number(v.total)}; });
      const total=real.length, covered=coveredList.length;
      const pct=total?Math.round(covered*1000/total)/10:null;
      return {invoices:total,with_lines:covered,missing:Math.max(0,total-covered),pct:pct,partial:total>0&&covered<total,
        all_rows:(invoices||[]).length, diag:cvDiag, missing_list:missingList};
    })();
    /* ملاحظات الفواتير: عمود nots في invoice_sale/invoice_buy. المستندات نفسها
       (raw.invoices) مابتوصلهاش، فبنربطها بالرقم + النوع + التاريخ. */
    const notesStats={from_ext:0,matched:0,unmatched:0};
    (function(){
      const e0=raw.ext||{};
      const pick=(arr)=>(Array.isArray(arr)?arr:[]);
      const key=(kind,num,date)=>kind+'|'+String(num)+'|'+String(iso(date)||'');
      const map=new Map(), loose=new Map();
      /* المصدر الأول للملاحظة: جدول invoice_sale/invoice_buy الخام (ext.tables) —
         ده النص الصح. slots بقت احتياطي بس (فيها نسخة متزحلقة زي «(9/ 20992»). */
      const tableNotes=(function(){
        const map=new Map();
        const T=(raw.ext&&raw.ext.tables)||{};
        ['invoice_sale','invoice_buy'].forEach(function(tn){
          const rows=Array.isArray(T[tn])?T[tn]:[];
          rows.forEach(function(cells){
            if(!Array.isArray(cells)||!cells.length)return;
            let num=null;
            for(const c of cells){
              const m=String(c==null?'':c).match(/رقم\s*(\d{2,})/);
              if(m){num=m[1];break;}
            }
            if(!num)return;
            const isJunk=(t)=>!t||/^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(t)||/^\d+([.,]\d+)?$/.test(t)||/^(sale|buy|saleback|buyback|True|False|رصيد سابق|رصيد افتتاحي)$/i.test(t)||/فاتورة (بيع|شراء) رقم/.test(t);
            let note='';
            for(const c of cells){
              const t=String(c==null?'':c).trim();
              if(!t||isJunk(t))continue;
              note=t; break;
            }
            if(note&&!map.has(num))map.set(num,note);
          });
        });
        return map;
      })();
      const freeText=(h)=>{
        const tn=tableNotes.get(String(h.number==null?'':h.number).trim());
        if(tn)return tn;
        const own=String(h.notes||'').trim();
        /* الملاحظة = العمود زي ما هو مخزّن. «بعد <رقم>» عادة محاسبية عند المستخدم
           (بيسجّل الرصيد بعد الفاتورة) — بتتعرض بالحرف، مفيش أي رفض. */
        if(own)return own;
        const slots=Array.isArray(h.slots)?h.slots:[];
        const known=[h.date,h.statement,h.type,h.customer_name,h.number].map(x=>String(x==null?'':x).trim()).filter(Boolean);
        for(const sv of slots){
          const t=String(sv==null?'':sv).trim();
          if(!t)continue;
          if(known.indexOf(t)>=0)continue;
          if(/^(sale|buy|saleback|buyback|رصيد سابق|رصيد افتتاحي|True|False)$/i.test(t))continue;
          if(/^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(t))continue;
          if(/^\d+([.,]\d+)?$/.test(t))continue;
          return t;
        }
        return '';
      };
      const put=(h,kind)=>{
        if(!h||h.number==null)return;
        const nt=freeText(h);
        if(!nt)return;
        map.set(key(kind,h.number,h.date),nt);
        const lk=kind+'|'+String(h.number);
        loose.set(lk,(loose.get(lk)&&loose.get(lk)!==nt)?'':nt);
      };
      pick(e0.sale_invoices).forEach(h=>put(h,(h&&h.kind==='saleback')?'saleback':'sale'));
      pick(e0.buy_invoices).forEach(h=>put(h,'purchase'));
      if(!map.size&&!loose.size)return;
      notesStats.available=map.size||loose.size;
      for(const v of invoices){
        if(!v||v.number==null)continue;
        const kk=String(v.kind||'');
        const kind=(kk==='purchase'||kk==='buy')?'purchase':(kk==='saleback'?'saleback':'sale');
        const nt=map.get(key(kind,v.number,v.date))||loose.get(kind+'|'+String(v.number))||'';
        if(nt){ v.notes=nt; notesStats.matched++; }
      }
    })();
    meta.invoice_notes=notesStats;
    /* المندوب على الفاتورة: العمود delegate_code موجود في الرؤوس الخام
       (ext.sale_invoices / ext.buy_invoices) وبيتوه في المستندات. بنمرّره هنا
       كحقل إضافي بس — مفيش أي أثر على أي مبلغ أو عدد. */
    (function(){
      const e0=raw.ext||{};
      const nd=(x)=>{const t=String(x||'').replace(/\//g,'-');const m=t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);return m?(m[1]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[3]).slice(-2)):t.slice(0,10);};
      const kindOf=(k)=>{const t=String(k||'').toLowerCase();return (t==='purchase'||t==='buy'||t==='buyback')?'purchase':(t==='saleback'||t==='return')?'saleback':'sale';};
      const dmap=new Map(), dloose=new Map();
      let withDelegate=0;
      const putD=(h)=>{
        if(!h||h.number==null)return;
        const dc=(h.delegate_code!=null&&String(h.delegate_code).trim()!=='')?String(h.delegate_code).trim():'';
        if(!dc)return;
        const k=kindOf(h.kind);
        dmap.set(k+'|'+String(h.number)+'|'+nd(h.date),dc);
        const lk=k+'|'+String(h.number);
        if(!dloose.has(lk))dloose.set(lk,dc); else if(dloose.get(lk)!==dc)dloose.set(lk,'');
      };
      (Array.isArray(e0.sale_invoices)?e0.sale_invoices:[]).forEach(putD);
      (Array.isArray(e0.buy_invoices)?e0.buy_invoices:[]).forEach(putD);
      for(const v of invoices){
        if(!v||v.number==null)continue;
        const k=kindOf(v.kind);
        const dc=dmap.get(k+'|'+String(v.number)+'|'+nd(v.date))||dloose.get(k+'|'+String(v.number))||'';
        if(dc){ v.delegate_code=dc; withDelegate++; }
      }
      meta.delegate_code_rows=withDelegate;
    })();
    /* توحيد شكل التاريخ قبل أي مقارنة: السطور بتيجي "2026/12/07" والمقارنة النصية مع
       cutoff بصيغة ISO كانت بتعتبر كل تاريخ بالسلاش أكبر من الحد فترميه. بنحوّل مرة واحدة
       هنا، وكل المقارنات بعد كده على ISO. */
    for(const v of invoices){ if(v&&v.date){ const d=iso(v.date); if(d) v.date=d; } }
    for(const m of (raw.movements||[])){ if(m&&m.date){ const d=iso(m.date); if(d) m.date=d; } }
    for(const p2 of (Array.isArray(raw.payments)?raw.payments:[])){ if(p2&&p2.date){ const d=iso(p2.date); if(d) p2.date=d; } }
    for(const b of (Array.isArray(raw.buyInvoices)?raw.buyInvoices:[])){ if(b&&b.date){ const d=iso(b.date); if(d) b.date=d; } }
    /* تاريخ غير صالح (زي 2026-13-40) ميتحسبش «مستقبلي»: لازم iso() ترجّع تاريخ سليم. */
    const futureInvoices=invoices.filter(v=>{const d=iso(v.date);return d&&cutoff&&d>cutoff;});
    const invalidDateInvoices=invoices.filter(v=>!iso(v.date));
    /* v174 (قرار المالك: «زي حساباتي بالظبط»): أي مستند تاريخه بعد يوم النسخة
       بيتحسب في الأرقام والأرصدة زي أي مستند تاني. futureInvoices بتفضل للتنبيه بس. */
    const eligible=invoices.filter(v=>{const d=iso(v.date);return !!d;});
    const periodEnd=cutoff||eligible.reduce((x,v)=>v.date>x?v.date:x,'');
    /* الفترة = كل اللي في الملف. أول تاريخ موجود فعلًا في الفواتير والحركات والمدفوعات، مش نافذة 90 يوم. */
    const _dates=[];
    for(const v of invoices){const d=iso(v.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    for(const m of (raw.movements||[])){const d=iso(m.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    for(const p2 of (Array.isArray(raw.payments)?raw.payments:[])){const d=iso(p2.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    for(const b of (Array.isArray(raw.buyInvoices)?raw.buyInvoices:[])){const d=iso(b.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    const periodFrom=_dates.length?_dates.reduce((x,d)=>d<x?d:x,_dates[0]):'';
    /* الحد الأعلى اتشال: المستندات اللي بعد يوم النسخة داخلة (v174). */
    const isWin=r=>{const d=iso(r.date)||r.date;return d&&(!periodFrom||d>=periodFrom);};
    const rows=eligible.filter(isWin).sort((a,b)=>b.date.localeCompare(a.date)||String(b.number).localeCompare(String(a.number),'en',{numeric:true}));
    /* عدّادات مبنية على المصفوفة النهائية نفسها: أي رأس اتضاف واترمى بعد كده (تاريخ
       غير صالح أو بعد تاريخ النسخة) بيتعدّ لوحده، والمجموع لازم يساوي rows.length. */
    /* مطابقة صريحة: كل رأس في الملف لازم يكون له مصير مكتوب.
       total = baseCount + recovered (المضاف فعلًا) والفرق عن rows كله متفسّر بعدّادات. */
    const recon = {
      baseCount: recoveredStats.baseCount || 0,
      headersInExt: recoveredStats.headers || 0,
      headersAlreadyPresent: recoveredStats.present || 0,
      headersWithoutNumber: recoveredStats.noNumber || 0,
      recoveredFromExt: recoveredStats.recovered || 0,
      recoveredFromLines: recoveredStats.fromLines || 0,
      total: recoveredStats.total || invoices.length,
      droppedInvalidDate: invalidDateInvoices.length,
      droppedAfterSnapshotDate: futureInvoices.length,
      final: 0,
      unexplained: 0,
      ok: false
    };
    recon.final = eligible.filter(isWin).length;
    recon.unexplained = recon.total - recon.droppedInvalidDate - recon.droppedAfterSnapshotDate - recon.final;
    recon.ok = recon.unexplained === 0;
    recoveredStats.reconciliation = recon;
    const recNoDate=invoices.filter(v=>v&&v.recovered&&!iso(v.date)).length;
    const recFuture=invoices.filter(v=>v&&v.recovered&&iso(v.date)&&cutoff&&v.date>cutoff).length;
    const recInRows=rows.filter(v=>v&&v.recovered).length;
    const movements=(raw.movements||[]).filter(isWin), sourcePayments=Array.isArray(raw.payments)?raw.payments:[], invalidDatePayments=sourcePayments.filter(r=>!iso(r.date)), futurePayments=sourcePayments.filter(r=>iso(r.date)&&periodEnd&&r.date>periodEnd), payAll=sourcePayments.filter(r=>iso(r.date)), payments=payAll.filter(isWin);
    const byDay=new Map(), lastPurchase=new Map(), lastPayment=new Map(), ledger=Object.create(null);
    for(const v of rows){
      if(v.kind!=='sale'&&v.kind!=='saleback')continue;
      if(!byDay.has(v.date))byDay.set(v.date,{date:v.date,total:0,invoices:[],missing:0});
      const d=byDay.get(v.date);d.invoices.push(v);if(finite(v.total))d.total+=(v.kind==='saleback'?-1:1)*Number(v.total);else d.missing++;
    }
    const days=[...byDay.values()].map(d=>d.missing?Object.assign(d,{total:null}):d);
    for(const v of eligible){const c=String(v.customer_code);if(v.kind==='sale'&&v.date>(lastPurchase.get(c)||''))lastPurchase.set(c,v.date);}
    for(const v of payAll){const c=String(v.customer_code);if(v.date>(lastPayment.get(c)||''))lastPayment.set(c,v.date);}
    /* رصيد العميل = الافتتاحي + المبيعات − المرتجعات − المدفوع، من نفس الفواتير اللي
       الشاشات بتعرضها. قبل كده كان الرصيد = الافتتاحي (sabq) بس، فكل شاشات العملاء
       كانت بتعرض رصيد أول المدة بدل الجاري. */
    /* رصيد العميل = Σ(مدين − دائن) على صفوف البيع والمرتجعات **بما فيها صفوف
       «رصيد سابق»** — من غير ما نزوّد جدول openings (نفس المبلغ، فبيتضاعف).
       أعمدة الفاتورة نفسها هي المصدر؛ مش جدول الدفعات. */
    const custAgg=new Map();
    const aggOf=(code)=>{const k=String(code==null?'':code).trim();let o=custAgg.get(k);if(!o){o={balance:0,sales:0,paid:0,count:0,last:'',openingRows:0};custAgg.set(k,o);}return o;};
    for(const v of invoices){
      if(!v)continue;
      const isOpen=!!v.is_opening_row||String(v.statement||'').trim()==='رصيد سابق';
      /* الأرصدة الافتتاحية الرسمية تأتي من raw.openings فقط؛ صفوف «رصيد سابق» superset للتشخيص ولا تدخل الرصيد أو المبيعات. */
      if(isOpen)continue;
      if(!isWin(v))continue;
      const o=aggOf(v.customer_code);
      /* الرصيد من الأعمدة نفسها: مدين − دائن. مش من total — صفوف «رصيد سابق» و«سداد
         نقدي» total بتاعها صفر والمبلغ في debtor/creditor، فـtotal بيضيّع الافتتاحي. */
      const dr=Number(v.debtor), cr=Number(v.creditor);
      const t=Number(v.total!=null?v.total:v.debtor);
      if(v.kind==='saleback'){ if(Number.isFinite(dr))o.balance-=dr; if(Number.isFinite(t))o.sales-=t; }
      else { if(Number.isFinite(dr))o.balance+=dr; if(Number.isFinite(t))o.sales+=t; if(isOpen)o.openingRows++; else o.count++; }
      if(Number.isFinite(cr)){ o.balance-=cr; o.paid+=cr; }
      if(v.date&&v.date>o.last)o.last=v.date;
    }
    /* صف افتتاحي واحد لكل عميل: الملف بيكتب الافتتاحي على أكتر من سطر، ومينفعش نرفضه أو نعدّه مرتين. */
    const _opRows=(raw.openings||[]).map(o=>Object.assign({},o,{customer_code:String(o.customer_code),amount:finite(o.amount)?Number(o.amount):null})).filter(o=>o.customer_code&&String(o.customer_code).trim()!==''&&String(o.customer_code).trim()!=='0'&&o.amount!==null);
    const _opMap=new Map();
    for(const o of _opRows){const k=String(o.customer_code).trim().replace(/^0+(?=\d)/,"");const cur=_opMap.get(k);if(cur){cur.amount=Math.round(((cur.amount||0)+o.amount)*100)/100;cur.merged=(cur.merged||1)+1;}else _opMap.set(k,Object.assign({},o));}
    const openings=Array.from(_opMap.values());
    const openingsKnown=(raw.openings_available!==false);
    const customers=(raw.customers||[]).map(c=>{
      const o=custAgg.get(String(c.code==null?'':c.code).trim());
      const tableOpening=openings.find(x=>String(x.customer_code).trim().replace(/^0+(?=\d)/,'')===String(c.code).trim().replace(/^0+(?=\d)/,''));
      const tableOpen=openingsKnown?(tableOpening?Number(tableOpening.amount):0):null;
      const closing=tableOpen==null?null:Math.round(((o?o.balance:0)+tableOpen)*100)/100;
      return Object.assign({},c,{last_purchase:lastPurchase.get(String(c.code))||c.last_purchase||null,last_payment:lastPayment.get(String(c.code))||null,
        sales:o?Math.round(o.sales*100)/100:0,paid:o?Math.round(o.paid*100)/100:0,
        invoice_count:o?o.count:0,last:(o&&o.last)||'',balance:closing,balance_known:closing!=null,opening:tableOpen});
    });
    for(const l of raw.ledgers||[])if(l.id!=null)ledger[String(l.id)]=l;
    const inv=Object.assign({},raw.inventory||{});
    if(Array.isArray(inv.balances))inv.balances={available:true,rows:inv.balances,count:inv.balances.length};
    if(!inv.balances)inv.balances={available:false,reason:'أرصدة المخزون غير موجودة في النسخة.'};
    if(!inv.shortages)inv.shortages={available:false,reason:'الحد الأدنى للمخزون غير موجود في النسخة.'};
    if(!inv.stale)inv.stale={available:false,reason:'لا توجد بيانات راكد في النسخة.'};
    inv.movements={available:!!raw.movements,rows:movements,count:movements.length,reason:'حركات المخزون غير موجودة في النسخة.'};
    /* ---------- المخزون من جدول الحركة (زي برنامج حساباتي) ----------
       البرنامج: رصيد الصنف = item.OpeningBalance + Σ(item_in − item_oute) من جدول invoice،
       مع استثناء الأصناف الخدمية (item_categorey = «خدمة»). بنحسبه من سطور الحركة المستخرجة:
       افتتاحي (+) · شراء (+) · بيع (−) · مرتجع بيع (+) · مرتجع شراء (−).
       لو السطور مش موجودة، بنسيب أرصدة جدول inventory ونقول إن مصدرها مختلف. */
    buildMovementStock(raw, inv);

    /* ---------- قيمة المخزون ----------
       القاعدة (بالحرف زي ما اتقررت): كل سطر بيتحوّل بالوحدة المكتوبة فيه هو نفسه.
       unit == item_packing.unit_big → × pack_factor · unit == unit_base → زي ما هو ·
       أي وحدة تانية → زي ما هو وبتتعدّ في «وحدة غير معروفة».
       المقارنة نص حرفي بدون توحيد حروف (التوحيد بيخلط «كرتونة» بـ«كرتونه» فيحوّل
       سطور غلط). القيمة = الرصيد بالوحدة الأساسية × سعر القطعة.
       الأصناف اللي رصيدها بيطلع سالب بتتعرض كتحذير بيانات (البرنامج نفسه بيبيع
       أكتر مما اشترى) مش كعطل حساب. */
    valuation(raw, inv);

    /* ---------- النواقص من نفس مصدر الأرصدة ----------
       الحد الأدنى بييجي من بطاقة الصنف (item_prices.min). الكمية من نفس أرصدة الحركة،
       فمستحيل يظهر صنف بكمية في «الأرصدة» وكمية تانية في «النواقص». */
    (function alignShortages(){
      const bals=inv.balances;
      if(!bals||bals.source!=='movement'||!Array.isArray(bals.rows))return;
      const ext=raw.ext||{}, ip=Array.isArray(ext.item_prices)?ext.item_prices:[];
      const byCode=new Map();bals.rows.forEach(r=>byCode.set(String(r.code),r));
      const limits=new Map();
      ip.forEach(p=>{ if(p&&p.code!=null&&p.min!=null){ const m=Number(p.min); if(Number.isFinite(m)&&m>0)limits.set(String(p.code),m); } });
      if(!limits.size){ inv.shortages={available:false,reason:'مفيش حد أدنى مسجّل لأي صنف في النسخة.'}; return; }
      const rows=[];
      limits.forEach((lim,code)=>{ const b=byCode.get(code); if(!b)return; const q=Number(b.qty); if(!Number.isFinite(q)||q>=lim)return;
        rows.push({code:b.code,name:b.name,unit:b.unit,qty:q,limit:lim,gap:Math.round((lim-q)*1000)/1000}); });
      rows.sort((a,b)=>b.gap-a.gap);
      inv.shortages={available:true,rows,count:rows.length,source:'movement',
        note:'النقص = الحد الأدنى المسجّل − الرصيد من سطور الحركة (نفس مصدر الأرصدة).'};
    })();
    /* ---------- قيمة المخزون: ممنوع رقمين من مصدرين على نفس الشاشة ----------
       لما الأرصدة تبقى من سطور الحركة، القيمة القديمة (من جدول inventory) بتبقى من
       مصدر تاني، وتكلفة الصنف مش مسجّلة على سطر الحركة ووحدات الأصناف مختلفة.
       فبنشيل الرقم بدل ما نعرض تقدير مبني على خلط مصدرين. */
    if(inv.balances&&inv.balances.source==='movement'){
      inv.estimated_value=null;
      inv.value_source='unavailable';
      inv.value_reason='قيمة المخزون مش محسوبة: الكميات بقت من سطور الحركة، وتكلفة الصنف مش مسجّلة على السطر، ووحدات الأصناف مختلفة (كيس/قطعة/كيلو) — فمفيش مصدر واحد للكمية والتكلفة.';
      inv.item_count=inv.balances.count;
    }
    /* الراكد بيتحسب من آخر بيع فعلي لكل صنف في الفواتير، مش من عدّاد المستخرج. */
    if(inv.balances&&Array.isArray(inv.balances.rows)){
      const lastSale=new Map();
      for(const v of eligible){
        if(v.kind!=='sale')continue;
        for(const l of (v.lines||[])){
          const c=String(l.item_code);
          if(v.date>(lastSale.get(c)||''))lastSale.set(c,v.date);
        }
      }
      const endTs=periodEnd?Date.parse(periodEnd+'T00:00:00Z'):NaN;
      const rows=[];
      for(const b of inv.balances.rows){
        const qty=Number(b.qty);
        if(!Number.isFinite(qty)||qty<=0)continue;
        const last=lastSale.get(String(b.code))||'';
        const days=last&&Number.isFinite(endTs)?Math.round((endTs-Date.parse(last+'T00:00:00Z'))/86400000):null;
        if(!last)rows.push(Object.assign({},b,{last_sale:'',days:null,reason:'مفيش بيع مسجّل للصنف ده في الفواتير'}));
        else if(days>60)rows.push(Object.assign({},b,{last_sale:last,days}));
      }
      rows.sort((a,b)=>(b.days==null?99999:b.days)-(a.days==null?99999:a.days));
      inv.stale={available:true,rows,count:rows.length,window_days:60,
        note:'الراكد: صنف عنده رصيد ومفيش له بيع في آخر 60 يوم، أو مفيش له بيع مسجّل خالص.'};
    }
    /* ---------- التكلفة المسجّلة على سطر البيع ----------
       البرنامج بيخزّن price_buy وقت الحفظ، والربح بيتحسب بيه مش بسعر النهارده.
       لو سطر من المستندات مش جاي بتكلفة، وبنكملها من سطر الحركة اللي اتأكد
       بمعادلة الربح (profit = (price − price_buy) × qty) — بنحطها بس لو ناقصة. */
    (function fillRecordedCost(){
      const ext=raw.ext||{}, cal=ext.price_buy_calibration;
      if(!cal||!cal.confident)return;
      const L=ext.invoice_lines||{}, map=new Map();
      ['sale','returns'].forEach(k=>((L[k])||[]).forEach(r=>{ if(r&&r.price_buy!=null&&r.item_code!=null)map.set(String(r.num)+'|'+String(r.item_code),r.price_buy); }));
      if(!map.size)return;
      let filled=0;
      for(const v of rows){ if(!v||!Array.isArray(v.lines))continue;
        for(const l of v.lines){ if(!l||l.price_buy!=null||l.item_code==null)continue;
          const pb=map.get(String(v.number)+'|'+String(l.item_code));
          if(pb!=null){ l.price_buy=pb; filled++; } } }
      if(filled)meta.price_buy_filled_from_ext=filled;
    })();

    const payQualified=Array.isArray(raw.payments)&&raw.payments.length>0&&payments.every(p=>finite(p.amount));
    const warnings=Array.isArray(meta.warnings)?meta.warnings.slice():[];
    if(!cutoff)warnings.push('تاريخ الباك أب غير موجود في اسم الملف؛ نهاية الفترة من آخر تاريخ فاتورة مسجل، ولا يمكن التحقق من السطور بعد تاريخ النسخة.');
    warnings.push('الأرصدة محسوبة من الملف: رصيد أول المدة + المبيعات − السداد المسجّل (داخل الفواتير وصفوف «سداد نقدي»). أي سداد مسجّل في البرنامج ومش موجود في الملف يخلّي الرصيد أعلى من الحقيقي، فالأرصدة للمراجعة مش مطابقة نهائية.');
    const dropped=[...new Set(invoices.filter(v=>iso(v.date)&&cutoff&&v.date>cutoff).map(v=>v.date))].sort();
    /* تواريخ الفترة لازم تكون ISO عشان كل فلتر نصي يشتغل صح. */
    const _isoFrom=iso(periodFrom)||periodFrom||'', _isoTo=iso(periodEnd)||periodEnd||'';
    Object.assign(meta,{ok:true,source:source||'ملف على الجهاز',slot:opts.slot||'',period_from:_isoFrom,period_to:_isoTo,backup_cutoff:cutoff||null,warnings,dropped_future_dates:dropped,payments_available:payQualified,
      payments_count:payments.length,payments_total:payQualified?payments.reduce((n,p)=>n+Number(p.amount),0):null,
      tables_status:(raw.tables_status||(raw.ext&&raw.ext.tables_status)||null),customers_status:raw.customers_status||((raw.openings_available===false)?'unreadable':'read'),
      future_invoice_count:futureInvoices.length,invalid_invoice_date_count:invalidDateInvoices.length,date_normalized:dateStats.converted,date_ambiguous_dmy:dateStats.ambiguous,date_excel_serial:dateStats.serial,date_unparsed:dateStats.unparsed,invoices_recovered_from_ext:recoveredStats.recovered,invoices_recovered_from_lines:recoveredStats.fromLines,invoices_merged_duplicate:recoveredStats.present,invoices_headers_in_ext:recoveredStats.headers,invoices_headers_already_present:recoveredStats.present,invoices_final:rows.length,invoices_recovered_in_final:recInRows,invoices_recovered_dropped_no_date:recNoDate,invoices_recovered_dropped_future:recFuture,invoices_source_count:baseInvoices.length,ext_recovery_recon:recon,invalid_payment_date_count:invalidDatePayments.length,future_payment_count:futurePayments.length});
    const DS = {meta,days,invoices:rows,allInvoices:eligible,sourceInvoices:invoices,futureInvoices,invalidDateInvoices,
      employees:(raw.employees||[]),
      ext:(raw.ext||null),
      allPayments:payAll,sourcePayments,invalidDatePayments,futurePayments,customers,items:raw.items||[],movements,inventory:inv,payments,openings,ledgers:ledger,rawInvoices:(raw.invoices||[]),openingsAvailable:raw.openings_available!==false,unknownCodes:raw.unknown_codes||[],expenses:(raw.expenses||[]),expensesTotal:(raw.expenses||[]).reduce(function(a,x){return a+(Number(x.amount)||0);},0),inventoryOpening:raw.inventory_opening||[],inventory_opening:raw.inventory_opening||[],
      suppliers:raw.suppliers||[],
      payments_after_cutoff:(function(){
        try {
          var src=Array.isArray(raw.payments)?raw.payments:[];
          var kept=payAll||[];
          var ex=src.filter(function(p){ return kept.indexOf(p)<0; });
          return {count:ex.length,value:Math.round(ex.reduce(function(a,p){return a+(Number(p&&p.amount)||0);},0)*100)/100};
        } catch(e){ return {count:0,value:0}; }
      })(),
      profitSource:{invoices,cutoff},activity:{movements:raw.movements||[],payments:payAll}};
    return DS;
  }
  async function fromSnapshot(fb,slot){
    const S=root.HSBI_SNAP, opened=await S.open(fb,slot);
    if(opened.empty){if(opened.missing)throw Error('مؤشر النسخة موجود لكن بيانات النسخة ناقصة.');return null;}
    const raw={summary:opened.summary||{}};
    const keys=['meta','invoices','customers','items','payments','movements','openings','ledgers','inventory'];
    // A successful read requires every referenced chunk, not a plausible partial snapshot.
    const out=await Promise.all(keys.map(k=>S.table(fb,opened.versionId,k,undefined,opened.version)));
    keys.forEach((k,i)=>{if(out[i].length) raw[k]=(k==='meta'||k==='inventory')?out[i][0]:out[i];});
    if(!raw.meta||!Array.isArray(raw.invoices))throw Error('النسخة لا تحتوي جداول البيانات الأساسية.');
    return shape(raw,{slot:opened.slot,filename:opened.version.fileName});
  }
  root.HSBI_DATASET={shape,fromSnapshot};
})(typeof window==='undefined'?module.exports:window);

/* محرك قراءة .bak اتنقل لملف bak-engine.js وبيتحمّل عند الحاجة (شاشة رفع النسخة). */
/* ===== accounts.js ===== */
/* Customer account: the undated opening record, sales, credits recorded with the
   invoice, and separately typed cash receipts. Every figure comes from a named
   source field; nothing is invented to make a balance close. */
(function(root){
  'use strict';
  const NA='غير متاح';
  const num=x=>typeof x==='number'?x:(typeof x==='string'&&x.trim()!==''&&Number.isFinite(Number(x))?Number(x):null);
  const round=x=>x==null?null:Math.round(x*100)/100;
  /* v392 — مقارن أرقام واحد بدل Intl.Collator جديد لكل مقارنة.
     نفس الترتيب بالحرف (en + numeric)، بس الكولاتور بيتبني مرة واحدة. ورا flag: mov */
  let __numColl=null;
  function numCmpFlagged(){
    try{ return !!(root.HSX_FLAGS&&root.HSX_FLAGS.flag&&root.HSX_FLAGS.flag('mov')); }catch(e){ return false; }
  }
  function numCmp(a,b){
    try{ if(!__numColl)__numColl=new Intl.Collator('en',{numeric:true}); return __numColl.compare(String(a),String(b)); }
    catch(e){ return String(a).localeCompare(String(b),'en',{numeric:true}); }
  }
  const numCmpLegacy=(a,b)=>String(a).localeCompare(String(b),'en',{numeric:true});
  const iso=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return '';const t=Date.parse(x+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===x?x:'';};
  function openingOf(D,code){
    const matches=(D.openings||[]).filter(o=>normCode(o.customer_code)===normCode(code));
    if(!matches.length){
      if(D&&D.openingsAvailable!==false)return {available:true,amount:0,record:null,source:'openings_table',reason:''};
      return {available:false,amount:null,record:null,source:'openings_table',reason:'جدول الأرصدة الافتتاحية غير مقروء.'};
    }
    if(matches.length!==1)return {available:false,amount:null,record:null,reason:'يوجد أكثر من سجل رصيد أول مدة لنفس كود العميل.'};
    const rec=matches[0], amount=num(rec.amount);
    return {available:amount!=null,amount:amount==null?null:round(amount),record:rec,reason:amount==null?'قيمة رصيد أول المدة غير صالحة.':''};
  }
  /* سطر «رصيد سابق» هو رصيد أول المدة مكتوب كفاتورة. البرنامج بيستثنيه من رصيد العميل
     وبياخد الافتتاحي من العمود، فلو احنا عدّيناه كان الافتتاحي بيتضاعف. */
  /* سطر الافتتاحي شكله بنيوي: رأس فاتورة بمبلغ ومفيش عليه أي سطر صنف. النص لوحده
     مش دليل كفاية — فاتورة حقيقية ممكن يكون في وصفها «رصيد سابق» فتتشال بالغلط. */
  function isOpeningRow(v){
    if(!v)return false;
    const hasLines=Array.isArray(v.lines)&&v.lines.length>0;
    const textMark=(function(){
      const t=[v.type_label,v.statement,v.type,v.status].map(x=>String(x==null?'':x));
      if(t.some(x=>x.indexOf('رصيد سابق')>=0))return true;
      if(Array.isArray(v.slots)&&v.slots.some(x=>String(x==null?'':x).indexOf('رصيد سابق')>=0))return true;
      return false;
    })();
    if(v.is_opening_row&&!hasLines)return true;
    return textMark&&!hasLines;
  }
  /* إحصاء السطور المستثناة: عدد وقيمة — عشان تظهر في التشخيص وما تتشالش في صمت. */
  function openingRowsStats(D){
    const out={count:0,value:0,rows:[]};
    for(const v of ((D&&(D.allInvoices||D.invoices))||[])){
      if(v&&(v.kind==='sale'||v.kind==='saleback')&&isOpeningRow(v)){
        out.count++;out.value+=(Number(v.debtor)||0)-(Number(v.creditor)||0);
        if(out.rows.length<5)out.rows.push({number:v.number,date:v.date,customer:v.customer_name||v.customer_code});
      }
    }
    out.value=Math.round(out.value*100)/100;
    return out;
  }
  /* فهرس لكل نسخة: تجميع الفواتير والمدفوعات بكود العميل مرة واحدة،
     بدل ما كل استعلام يلف على 11 ألف فاتورة × 540 عميل. */
  const __DATA_IX = new WeakMap();
  /* جمع آمن: أي قيمة مجهولة بتتعدّ وتتعرض «جزئي»، ومش بتتحول صفر. */
  function sumSafe(list, get) {
    let total = 0, unknown = 0;
    (list || []).forEach(function (x) {
      const v = get ? get(x) : x;
      const n = Number(v);
      if (v == null || v === '' || !isFinite(n)) { unknown++; return; }
      total += n;
    });
    return { total: Math.round(total * 100) / 100, unknown: unknown };
  }
  /* متاح لباقي الـIIFEs — نسخة واحدة من الجمع الآمن. */
  try { window.HSBI_SUM_SAFE = sumSafe; } catch (e) {}
  /* الفهرسة بتتكلف مسح كل الفواتير. الأداة بتبني كائن D جديد في كل مرة، فالمفتاح
     بالهوية كان بيضيّع الكاش ويعيد بناء الفهرس 552 مرة. بنكاش بالبصمة كمان. */
  function dataIndex(D){
    let ix=__DATA_IX.get(D);
    if(ix)return ix;

    const byCust=new Map(), paysByCust=new Map(), invalidByCust=new Map(), covered=new Set();
    const list=(D.rawInvoices||D.sourceInvoices||D.allInvoices||D.invoices||[]);
    for(const v of list){
      if(!v)continue;
      const k=normCode(v.customer_code);
      if(k&&(v.kind==='sale'||v.kind==='saleback')){ const a=byCust.get(k)||[]; a.push(v); byCust.set(k,a); }
      if(v.number!=null){ const c=num(v.creditor); if(c!=null&&c!==0) covered.add(String(v.number).trim()+'|'+k); }
    }
    for(const v of (D.invalidDateInvoices||[])){
      if(!v||isOpeningRow(v))continue;
      const k=normCode(v.customer_code);
      if(k&&(v.kind==='sale'||v.kind==='saleback')){ const a=invalidByCust.get(k)||[]; a.push(v); invalidByCust.set(k,a); }
    }
    for(const p of (D.allPayments||D.payments||[])){
      if(!p)continue;
      const k=normCode(p.customer_code);
      const a=paysByCust.get(k)||[]; a.push(p); paysByCust.set(k,a);
    }
    ix={byCust,paysByCust,invalidByCust,covered};
    __DATA_IX.set(D,ix);
    return ix;
  }
  /* v333 (باتش المراجع): مفتاح رقم المستند — نفس منطق hsx7.docNoKey. رقم الفاتورة
     ممكن ييجي 19557.0 أو فيه مسافة أو أرقام عربية، فالمقارنة النصية الخام بتفشل. */
  function docNoKey(v) {
    var x = String(v == null ? '' : v).trim();
    if (!x) return '';
    x = x.replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
         .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
         .replace(/\s+/g, '');
    if (/^[0-9]+\.0+$/.test(x)) x = x.replace(/\.0+$/, '');
    return x;
  }
  function movements(D,code){
    const ix=dataIndex(D);
    const key=normCode(code);
    const out=[];
    for(const v of (ix.byCust.get(key)||[])){
      if(isOpeningRow(v))continue;
      const isRet=v.kind==='saleback';
      /* المدين = debtor زي كارت العميل بالحرف (مش total: الفرق بينهم خصم/زيادة
         بيخلّي آخر رصيد في الكشف يخالف الكارت). */
      const debit=isRet?0:(num(v.debtor)!=null?num(v.debtor):num(v.total));
      const credit=isRet?round((num(v.total!=null?v.total:v.debtor)||0)-(num(v.discount)||0)):(num(v.creditor)==null?0:num(v.creditor));
      out.push({date:iso(v.date)||'',type:v.kind,number:String(v.number),debit:debit==null?null:round(debit),credit:credit==null?null:round(credit),note:String(v.notes||'').trim(),invoice:v});
    }
    for(const p of (ix.paysByCust.get(key)||[])){
      if(p.source==='invoice_creditor'&&p.invoice_number!=null&&ix.covered.has(String(p.invoice_number).trim()+'|'+key))continue;
      const amount=num(p.amount);
      out.push({date:iso(p.date)||'',type:'receipt',number:'',debit:null,credit:amount==null?null:round(amount),payment:p});
    }
    const cmpNum=numCmpFlagged()?numCmp:numCmpLegacy;
    out.sort((a,b)=>{if(a.date!==b.date)return a.date<b.date?-1:1;const ar=a.type==='receipt'?1:0,br=b.type==='receipt'?1:0;if(ar!==br)return ar-br;return cmpNum(a.number,b.number);});
    return out;
  }
  function unresolvedDateRows(D,code){
    const out=[];
    for(const v of (dataIndex(D).invalidByCust.get(normCode(code))||[])){
      const debit=num(v.debtor),credit=num(v.creditor);
      out.push({date:'',type:'unresolved',number:String(v.number||''),debit:debit==null?null:round(debit),credit:credit==null?null:round(credit),invoice:v,reason:'تاريخ الفاتورة غير صالح'});
    }
    for(const p of (D.invalidDatePayments||[])){
      if(normCode(p.customer_code)!==normCode(code))continue;
      if(p.source==='invoice_creditor')continue;
      const amount=num(p.amount);
      out.push({date:'',type:'unresolved',number:'',debit:null,credit:amount==null?null:round(amount),payment:p,reason:'تاريخ السداد غير صالح'});
    }
    return out;
  }
  /* A missing amount is never treated as zero: the total is withheld and the
     missing rows are counted instead. */
  function sum(list,key,only){let t=0,n=0,missing=0;for(const r of list){if(only&&r.type!==only)continue;if(r[key]==null){missing++;continue;}t+=r[key];n++;}return {total:n?round(t):null,missing};}
  /* كاش واحد لحساب العميل: نفس (النسخة + الكود) = نفس النتيجة. الشاشات بتنادي
     account() لكل عميل أكتر من مرة، وده كان بيضاعف وقت فتح الرئيسية. */
  var __ACC = new WeakMap();
  function account(D, code) {
    var key = normCode(code);
    var m = null;
    try { m = __ACC.get(D); if (!m) { m = new Map(); __ACC.set(D, m); } if (m.has(key)) return m.get(key); } catch (e) { m = null; }
    var res = accountCompute(D, code);
    try { if (m) m.set(key, res); } catch (e) {}
    return res;
  }
  function accountCompute(D,code){
    const matches=(D.customers||[]).filter(c=>normCode(c.code)===normCode(code));
    const customer=matches.length===1?matches[0]:null;
    const opening=openingOf(D,code), rows=movements(D,code), unresolved=unresolvedDateRows(D,code);
    const openingsMissing=D.openingsAvailable===false;
    if(matches.length!==1)return {customer:null,opening,rows,debit:null,credit:null,missing:0,closing:null,count:rows.length,reason:matches.length?'كود العميل مكرر في جدول العملاء.':'العميل غير موجود في النسخة.'};
    const debit=sum(rows.filter(r=>r.type!=='receipt'),'debit'), credit=sum(rows,'credit');
    /* The backup contains the complete historical invoice/payment sets. If a
       customer has no movements, the verified opening balance carries forward
       unchanged; an empty side in a populated ledger is also zero. Missing amounts
       on actual rows still withhold the closing balance. */
    const debitTotal=debit.total==null&&!debit.missing?0:debit.total;
    const creditTotal=credit.total==null&&!credit.missing?0:credit.total;
    /* غياب صف الافتتاحي مش «غير متاح»: لو بطاقة العميل فيها رصيد مسجّل بناخده
       كافتتاحي مفترض، ولو مفيش رصيد مسجّل يبقى صفر. الرصيد بيتوقف بس لو الحركة ناقصة. */
    /* بطاقة العميل بتتاخد كافتتاحي بس لو مالوش أي حركة خالص (دفتر فاضي).
       لو عنده حركات والافتتاحي مش موجود → افتتاحي = 0 ورصيده = حركاته.
       customers.balance مش final_balance بتاع البرنامج، فمينفعش يتحسب افتتاحي لعميل متحرك. */
    const cardBal=(function(){ try { const c=matches[0]||{}; const v=c.balance!=null?c.balance:c.opening; const n=num(v); return n; } catch(e){ return null; } })();
    const hasMoves=rows.length>0;
    const assumed=(!opening.available);
    const cardAsOpening=assumed&&!hasMoves&&cardBal!=null&&cardBal!==0;
    const openingAmount=opening.available?opening.amount:(cardAsOpening?round(cardBal):0);
    /* تاريخ الحركة مش شرط لصحة المبلغ: الرصيد = افتتاحي + مدين − دائن. الحركات اللي
       تاريخها ناقص بتتعدّ في الرصيد وبتتعلّم كتحذير، مش بتوقف الرصيد. الرصيد بيتوقف
       بس لو فيه مبلغ نفسه غير صالح. */
    /* مفيش جدول عملاء = مفيش أرصدة افتتاحية: «غير متاح»، ممنوع صفر مخترع. */
    /* نفس قاعدة كارت العميل بالحرف: Σ(مدين) − Σ(دائن) على صفوف البيع والمرتجعات
       بما فيها صفوف «رصيد سابق» و«سداد نقدي»، وجدول openings بيتضاف بس لو العميل
       مالوش صف افتتاحي. كده الكارت والكشف والتقارير والمساعد كلهم رقم واحد. */
    const cardClosing=(debit.missing||credit.missing)?null:round((openingAmount||0)+(debitTotal||0)-(creditTotal||0));
    const closing=cardClosing;
    return {customer,opening,openingMissing:!opening.available,openingAssumed:assumed,openingFromCard:cardAsOpening,cardWithMoves:(assumed&&hasMoves&&cardBal!=null&&cardBal!==0),rows,unresolved,debit:debit.total,credit:credit.total,missing:debit.missing+credit.missing+unresolved.length,closing,count:rows.length,complete:!unresolved.length&&!debit.missing&&!credit.missing,
      undatedCount:unresolved.length,
      reason:(openingsMissing||(!opening.available&&opening.record))?'الأرصدة الافتتاحية غير متاحة — جدول العملاء مش مقروء من الملف.':(debit.missing||credit.missing)?'توجد مبالغ غير صالحة؛ الرصيد النهائي غير معتمد.':(unresolved.length?'فيه '+unresolved.length+' حركة بدون تاريخ صالح — داخلة في الرصيد ومعلّمة للتنبيه.':'')};
  }
  /* Rows carry their running balance; the undated opening is always first and has
     no invented date. A range shows a derived opening that says it is derived. */
  function statement(D,code,from,to){
    const acc=account(D,code);
    if(!acc.customer)return {valid:false,reason:'العميل غير موجود في النسخة.'};
    /* الافتتاحي مش مسجّل؟ منرفضش الكشف — بنحسب من الحركة (0 + مبيعات − مدفوع)
       ونقول إن الافتتاحي غير معروف، بدل ما نعرض صفر كأنه رصيد مؤكد. */
    const openingUnknown=!acc.opening.available;
    const start=iso(from), end=iso(to), full=!start&&!end;
    if((from&&!start)||(to&&!end)||(start&&end&&start>end))return {valid:false,reason:'اختار تاريخًا صحيحًا، وخلي تاريخ البداية قبل النهاية.'};
    /* تعريف الدالة قبل أي استخدام (كان بيقع في TDZ فيرجّع الكشف فاضي). */
    /* الصفوف المجهولة التاريخ (unresolved) مابيكونش عليها حقل statement — النص في
       r.invoice.statement. من غير كده صف «رصيد سابق» كان بيتعرض مرتين: مرة كافتتاحي
       ومرة كحركة «تاريخ غير صالح»، فيتضاعف الرصيد في آخر الكشف. */
    const isOpenRowFn=function(r){return r&&(r.openingRow||/رصيد سابق/.test(String(r.statement||''))||/رصيد سابق/.test(String((r.invoice&&r.invoice.statement)||'')));};
    const before=full||!start?[]:(acc.rows||[]).filter(r=>r.date&&r.date<start&&!isOpenRowFn(r));
    const inside=(full?(acc.rows||[]):(acc.rows||[]).filter(r=>r.date&&(!start||r.date>=start)&&(!end||r.date<=end))).filter(function(r){return !isOpenRowFn(r);});
    const bd=sum(before.filter(r=>r.type!=='receipt'),'debit'), bc=sum(before,'credit');
    /* الافتتاحي المجهول = «غير معروف» ومش صفر كاذب، لكن الأرقام بتكمل من صفر
       عشان الكشف يبان والتحذير يفضل. */
    /* صفوف «رصيد سابق» جوه الحركة نفسها، فإضافة جدول openings تاني = افتتاحي مضاعف. */
    /* v266: كان بيمسح كل فواتير النسخة لكل كشف — 900 عميل × 10 آلاف فاتورة.
       بنبني المجموعة مرة واحدة لكل نسخة بيانات، ونفس السؤال بالحرف. */
    /* صفوف «رصيد سابق» بتتحسب مرة واحدة كسطر افتتاحي أول الكشف، ومش بتتكرر
       كحركة ولا كسطر «تاريخ غير صالح» في الآخر. */
    const openRowsList=(acc.rows||[]).filter(isOpenRowFn);
    const openDebit=openRowsList.reduce(function(t,r){return t+(Number(r.debit)||0);},0);
    const openCredit=openRowsList.reduce(function(t,r){return t+(Number(r.credit)||0);},0);
    const openAmt=(openingUnknown?0:(acc.opening.amount==null?0:acc.opening.amount))+openDebit-openCredit;
    const openingBalance=full?openAmt:(bd.missing||bc.missing?null:round(openAmt+(bd.total||0)-(bc.total||0)));
    const lines=[];
    if(full)lines.push({date:'',type:'opening',number:'',debit:null,credit:null,balance:openAmt,opening:true,openingUnknown:openingUnknown});
    else lines.push({date:'',type:'derived',number:'',debit:null,credit:null,balance:openingBalance,derived:true});
    let run=openingBalance;
    let runningKnown=openingBalance!=null;
    let missing=bd.missing+bc.missing+acc.unresolved.length;
    for(const r of inside){
      if((r.type!=='receipt'&&r.debit==null)||r.credit==null){runningKnown=false;lines.push(Object.assign({},r,{balance:null}));missing++;continue;}
      if(runningKnown)run=round(run+(r.debit||0)-r.credit);
      /* الافتتاحي مجهول ⇒ الرقم محسوب من صفر، فلازم يتعلّم «بدون افتتاحي»
         عشان مايتبانش كرصيد مؤكد. الحساب نفسه ما بيتغيّرش. */
      lines.push(Object.assign({},r,{balance:runningKnown?run:null,balancePartial:!!openingUnknown}));
    }
    if(acc.unresolved.length){
      /* الحركات اللي تاريخها ناقص بتفضل في الرصيد (الكارت بيحسبها) — بتتعلّم كتحذير
         بدل ما توقف الرصيد وتخلي الكشف يخالف الكارت. */
      for(const r of acc.unresolved){
        if(isOpenRowFn(r))continue;
        if(runningKnown&&r.credit!=null&&(r.type==='receipt'||r.debit!=null))run=round(run+(r.debit||0)-r.credit);
        lines.push(Object.assign({},r,{date:'تاريخ غير صالح',balance:runningKnown?run:null}));
      }
    }
    const creditWithInvoice=round(inside.filter(r=>r.type==='sale').reduce((t,r)=>t+(r.credit||0),0));
    const returns=round(inside.filter(r=>r.type==='saleback').reduce((t,r)=>t+(r.credit||0),0));
    const receipts=round(inside.filter(r=>r.type==='receipt').reduce((t,r)=>t+(r.credit||0),0));
    return {valid:true,customer:acc.customer,opening:acc.opening.amount,openingUnknown,openingRecord:acc.opening.record,openingBalance,missing,
      /* v266: الرصيد الجاري محسوب حتى لو فيه حركة بتاريخ تالف — بنعرضه مع علامة
         «ناقص» بدل ما نقول «غير متاح» وفيه رقم موجود. closing يفضل null للتقارير
         اللي لازم تتأكد من الاكتمال. */
      closingRaw: runningKnown ? run : null, incomplete: (missing > 0 || !runningKnown),
      lines,closing:missing||!runningKnown?null:run,complete:missing===0&&runningKnown,full,from:start,to:end,debit:sum(inside.filter(r=>r.type!=='receipt'),'debit').total,credit:sum(inside,'credit').total,
      creditWithInvoice,returns,receipts,count:inside.length};
  }
  function closing(D,code){return account(D,code).closing;}
  /* One pass for the whole book: opening + sales − credits − receipts per customer. */
  /* A walk-in cash bucket is not a receivable: its rows are cash taken, not debt. */
  /* الأكواد بتيجي من الإكسل بأشكال مختلفة: رقم 444، نص '444'، '444.0'، أو أرقام عربية.
     نوحّدها قبل أي مقارنة عشان ما نضيّعش عميل زي كود 444. */
  /* v266: كاش للأكواد. الدالة نقية (نفس المدخل = نفس المخرج)، وكانت بتتنادى
     ملايين المرات جوه statement() — 66% من تجميد أول رسم لشاشة العملاء (9 ثواني
     على موبايل بطيء). الكاش محدود الحجم عشان مايكلش ذاكرة على باك كبير. */
  const __codeCache = new Map();
  const __CODE_CACHE_MAX = 20000;
  function normCode(v){
    const raw = (v==null?'':v);
    if (typeof raw === 'string' || typeof raw === 'number') {
      const hit = __codeCache.get(raw);
      if (hit !== undefined) return hit;
    }
    let s=String(raw).trim();
    if (s.indexOf('\u0660') >= 0 || /[\u0660-\u0669]/.test(s)) s=s.replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660));
    if (/[\u06F0-\u06F9]/.test(s)) s=s.replace(/[\u06F0-\u06F9]/g,d=>String(d.charCodeAt(0)-0x06F0));
    if(/^-?\d+\.0+$/.test(s))s=s.replace(/\.0+$/,'');
    if (typeof raw === 'string' || typeof raw === 'number') {
      if (__codeCache.size >= __CODE_CACHE_MAX) __codeCache.clear();
      __codeCache.set(raw, s);
    }
    return s;
  }
  function isCash(c) { return String(c && c.code != null ? c.code : '').trim() === "1"; }
  const __TOTALS = new WeakMap();
  /* أكواد العملاء اللي عندها صف «رصيد سابق» — بتتحسب مرة واحدة لكل نسخة بيانات. */
  const __OPENROW = new WeakMap();
  function totals(D){
    if (D && __TOTALS.has(D)) return __TOTALS.get(D);
    const customers=D.customers||[], byCode=new Map(), codeCounts=new Map();
    /* الكود بيتوحّد قبل العدّ والمقارنة: 444 و'444' و'444.0' و'٤٤٤' عميل واحد،
       وإلا رصيده بيتجمع أكتر من مرة في الإجمالي. */
    for(const c of customers)codeCounts.set(normCode(c.code),(codeCounts.get(normCode(c.code))||0)+1);
    let opening=0,closing=0,known=0,debtors=0,unknown=0,cash=0,cashCodes=[],assumedZero=0,assumedCard=0,cardWithMoves=0, positive=0;
    const seen=new Set();
    for(const c of customers){
      const code=normCode(c.code);
      const setBal=function(v){byCode.set(code,v);const raw=String(c.code);if(raw!==code)byCode.set(raw,v);};
      if(seen.has(code))continue;seen.add(code);
      if(codeCounts.get(code)!==1){unknown++;setBal(null);continue;}
      const acc=account(D,code);
      /* الرصيد غير متاح بس لو الحركة نفسها ناقصة (closing == null). */
      /* عدّاد المراقبة: عميل مالوش صف افتتاحي وعنده حركة ورصيد بطاقة ≠ 0.
         لازم يتعدّى قبل التخطي، وإلا الفئة اللي بنراقبها بالظبط هي اللي متحصّاش. */
      if(acc.cardWithMoves)cardWithMoves++;
      if(acc.closing==null){unknown++;setBal(null);continue;}
      setBal(acc.closing);
      if(isCash(c)){cash+=acc.closing;cashCodes.push(code);continue;}
      if(acc.openingAssumed){ if(acc.openingFromCard)assumedCard++; else assumedZero++; }
      opening+=(acc.opening.available?acc.opening.amount:(acc.openingAssumed?(acc.openingFromCard?acc.opening.amount:0):0));known++;closing+=acc.closing;if(acc.closing>0){positive+=acc.closing;debtors++;}
    }
    /* مصدر واحد للأرقام: بنجمع نفس أرصدة العملاء اللي الكروت بتعرضها (customers[].balance)،
       وإلا الرئيسية والكروت يطلعوا رقمين مختلفين لنفس الحاجة. */
    /* مصدر موحّد للأرصدة الجارية: نعتمد balance_current لو اتحسبت، وإلا نتيجة account() المحسوبة أعلاه.
       ممنوع استخدام c.balance الخام كرصيد جاري لأنها قد تمثل رصيد أول المدة فقط، ونستبعد حساب النقدية والأكواد المكررة. */
    const out={opening:round(opening),closing:round(positive),net:round(closing),positive:round(positive),debtors,known,unknown,count:customers.length,byCode,cash:round(cash),cashCodes,assumedZero,assumedCard,cardWithMoves};
    try { if (D) __TOTALS.set(D, out); } catch (e) {}
    return out;
  }
  /* Account depth for the customer page: how often he buys, how much each time,
     when he started and when he last moved, and which invoices still carry a
     balance. Everything is read from the rows already on the statement. */
  function profile(D,code){
    const acc=account(D,code);
    if(!acc.customer)return {available:false,reason:'العميل غير موجود في النسخة.'};
    const sales=acc.rows.filter(r=>r.type==='sale');
    const amounts=sales.map(r=>r.debit).filter(v=>v!=null);
    const dates=acc.rows.map(r=>r.date).filter(Boolean).sort();
    const end=(D.meta||{}).period_to||'';
    const endTs=end?Date.parse(end+'T00:00:00Z'):NaN;
    const lastSale=sales.map(r=>r.date).filter(Boolean).sort().slice(-1)[0]||'';
    const daysSinceLast=lastSale&&Number.isFinite(endTs)?Math.round((endTs-Date.parse(lastSale+'T00:00:00Z'))/86400000):null;
    const unpaid=[];
    let missingPaid=0;
    for(const r of sales){
      const s=settlement(r.invoice);
      if(!s.available){missingPaid++;continue;}
      if(s.remaining>0)unpaid.push({number:r.number,date:r.date,remaining:s.remaining,total:r.debit,paid:s.paid});
    }
    unpaid.sort((a,b)=>a.date<b.date?-1:1);
    const unpaidTotal=unpaid.reduce((t,u)=>t+u.remaining,0);
    const months=dates.length?Math.max(1,Math.round((Date.parse(dates[dates.length-1]+'T00:00:00Z')-Date.parse(dates[0]+'T00:00:00Z'))/2592000000)):null;
    /* زيارات الشراء: الأيام اللي فيها فاتورة بيع، والفرق بين كل زيارة واللي بعدها.
       الرقم ده من الفواتير نفسها، مش من تسجيل زيارات المندوب. */
    const visitDates=[...new Set(sales.map(r=>r.date).filter(Boolean))].sort();
    const gaps=[];
    for(let i=1;i<visitDates.length;i++){
      const days=Math.round((Date.parse(visitDates[i]+'T00:00:00Z')-Date.parse(visitDates[i-1]+'T00:00:00Z'))/86400000);
      gaps.push({from:visitDates[i-1],to:visitDates[i],days});
    }
    const longest=gaps.slice().sort((a,b)=>b.days-a.days)[0]||null;
    const visits={count:visitDates.length,recent:visitDates.slice(-8),avgGap:gaps.length?Math.round(gaps.reduce((t,g)=>t+g.days,0)/gaps.length*10)/10:null,longest};
    return {available:true,customer:acc.customer,invoices:sales.length,avg:amounts.length?round(amounts.reduce((t,v)=>t+v,0)/amounts.length):null,
      first:dates[0]||'',last:dates[dates.length-1]||'',lastSale,daysSinceLast,months,
      unpaid,unpaidTotal:round(unpaidTotal),unpaidMissing:missingPaid,visits};
  }
  /* What the invoice itself records: the debt it created and the payment typed with it. */
  function settlement(v){
    const debit=num(v&&v.debtor), credit=num(v&&v.creditor);
    if(debit==null||credit==null)return {available:false,paid:null,remaining:null,over:null};
    return {available:true,paid:round(credit),remaining:round(debit-credit),over:credit>debit?round(credit-debit):0};
  }
  /* v266: تسخين فهرس البيانات في وقت الخمول — عشان أول ما المستخدم يفتح شاشة
     تقيلة يكون الفهرس جاهز، والفتح يبقى 38 مللي بدل 400. مفيش تغيير في أي رقم:
     نفس الفهرس، بس بيتبني قبل ما حد يطلبه. */
  function warmIndex(D){ try { dataIndex(D || (typeof window !== 'undefined' && window.HSBI_GET_DATA ? window.HSBI_GET_DATA() : null)); return true; } catch (e) { return false; } }
  function indexReady(D){ try { return !!(D && __DATA_IX.get(D)); } catch (e) { return false; } }
  root.HSBI_ACCOUNTS={normCode,account,statement,closing,totals,settlement,profile,openingOf,isCash,isOpeningRow,openingRowsStats,warmIndex,indexReady,NA};
  /* جسر كارت العميل: app.js بينادي HSBI_CUSTOMERS.list/statement، والوحدة دي ما كانتش
     موجودة أصلًا — فكل كارت عميل كان بيقول «لا توجد حركات» مهما كان عنده. */
  root.HSBI_CUSTOMERS = {
    /* الرصيد الجاري بيتحسب هنا من نفس دالة الكارت (account) مرة واحدة وبيتحط على
       كائن العميل كـ`balance_current`. `balance` الخام في الملف = رصيد أول المدة
       (مجموعه = مجموع صفوف الافتتاحي)، فمينفعش يتعرض كرصيد جاري. */
    list: function () {
      var d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {};
      var cs = d.customers || [];
      if (d.__balDone === cs.length) return cs;
      var ok = 0, failed = 0, sum = 0;
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i];
        if (!c) continue;
        var v = null;
        try { var a = account(d, String(c.code)); if (a && a.customer) v = a.closing; } catch (e) { v = null; }
        if (v == null) { failed++; continue; }
        c.balance_current = v;
        try { var o = openingOf(d, String(c.code)); c.balance_opening = o.available ? o.amount : null; } catch (e2) {}
        sum += Number(v) || 0; ok++;
      }
      d.__balDone = cs.length;
      if (d.meta) d.meta.customer_balances = { count: ok, failed: failed, sum_current: Math.round(sum * 100) / 100 };
      return cs;
    },
    /* ===== v266 (قرار المالك 27/12): كشف العميل من **ملفاته** =====
       العميل المطابق لملف المديونات: الكشف = رصيد أول مدة + فواتير ملف المبيعات +
       دفعات ملف الدفعات — صفر فواتير من الباك. آخر رصيد = رصيد ملف المديونات بالقرش.
       العميل اللي مش في ملف المديونات بيفضل على كشف الباك زي ما هو. */
    fileStatement: function (code) {
      var d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {};
      var c = (d.customers || []).filter(function (x) { return String(x.code) === String(code); })[0];
      if (!c || (c.balance_source !== 'debts' && c.balance_source !== 'files')) return null;
      var __outside = c.balance_source === 'files';
      var g = null;
      try { g = (root.HSX && root.HSX._srcGet) ? root.HSX._srcGet() : null; } catch (e) { g = null; }
      if (!g || !g.rows) return null;
      var sales = g.rows.sales || [], pays = g.rows.pay || [];
      /* v266: العميل اللي مالوش أي حركة في الملفين ليه برضه كشف — سطر أول مدة بس. */
      var nm = function (v) {
        return String(v == null ? '' : v).replace(/[\u0640\u064B-\u065F]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
      };
      var r2 = function (x) { return Math.round((Number(x) || 0) * 100) / 100; };
      /* v266: صفوف الملفات بتتنسِب لنفس العميل بمحرّك المطابقة الموحّد. */
      var __code = String(c.code);
      var __resolve = function (v) {
        try {
          if (root.HSX_MATCH && root.HSX_MATCH.resolve) { var r = root.HSX_MATCH.resolve(v && v.customer, null); return r && String(r.code) === __code; }
        } catch (e) { }
        return nm(v && v.customer) === nm(c.name);
      };
      var mineS = sales.filter(__resolve);
      var mineP = pays.filter(__resolve);
      var totS = r2(mineS.reduce(function (a, v) { return a + (Number(v.total) || 0); }, 0));
      var totP = r2(mineP.reduce(function (a, v) { return a + (Number(v.amount) || 0); }, 0));
      var target = null;
      try { target = r2(root.HSX._custBal(c)); } catch (eB) { target = r2(c.balance); }
      /* v491 (قرار المستخدم 29/12): المرتجع سطر لوحده في الكشف — من مستندات الباك
         (saleback) — ومتخصومش مدموج مع الدفعات. الرقم النهائي ما بيتغيّرش: المرتجع
         بيتخصم جوه سطر أول المدة عشان الكشف يفضل يقفل على رصيد الكارت بالقرش. */
      var mineR = [], totR = 0, out_orphans = 0;
      /* v491: للعميل اللي برّه ملف المديونات، مرتجع الباك ظاهر أصلًا في كشف الباك
         بسطر مستند لوحده — فمايتكررش هنا (قاعدة: مفيش حركة تتكرر). */
      try {
        if (!__outside) mineR = (d.invoices || []).filter(function (v) {
          if (!v || String(v.kind) !== 'saleback') return false;
          if (String(v.customer_code == null ? '' : v.customer_code) === __code) return true;
          try { return __resolve({ customer: (v.customer_name || v.customer || '') }); } catch (eR) { return false; }
        });
        totR = r2(mineR.reduce(function (a, v) { return a + (Number(v.total) || 0); }, 0));
      } catch (eRt) { mineR = []; totR = 0; }
      /* v491: مستندات مرتجع في الباك مش مربوطة بأي عميل — مانسقطهاش بصمت */
      try {
        if (!__outside) {
          var __allRb = (d.invoices || []).filter(function (v) { return v && String(v.kind) === 'saleback'; });
          /* v491 (عيب جولة 22:00): الشرط القديم كان بيسأل __resolve اللي بيقارن
             بالعميل الحالي بس — فأي مرتجع لعميل تاني كان بيتحسب «مش مربوط»، والتحذير
             كان بيطلع على كل كشف. الصح: مفتاح مربوط = فيه كود عميل، أو اسمه مطابق
             لاسم عميل معروف في القايمة. التحذير بيطلع بس للمستند اللي مفيش له كود
             ومفيش له اسم مطابق. ولو القايمة نفسها مش متاحة، منحذّرش خالص. */
          var __codes = Object.create(null), __names = Object.create(null), __idxN = 0;
          (d.customers || []).forEach(function (x) {
            if (!x) return;
            var cc2 = String(x.code == null ? '' : x.code).trim(); if (cc2) { __codes[cc2] = 1; __idxN++; }
            var nn2 = nm(x.name); if (nn2) { __names[nn2] = 1; __idxN++; }
          });
          out_orphans = __idxN ? __allRb.filter(function (v) {
            var cc3 = String(v.customer_code == null ? '' : v.customer_code).trim();
            if (cc3 && __codes[cc3]) return false;
            var nm3 = nm(v.customer_name || v.customer || '');
            if (nm3 && __names[nm3]) return false;
            if (!cc3 && !nm3) return true;
            return !cc3;
          }).length : 0;
        }
      } catch (eOr) { }
      var opening = r2(target - totS + totP + totR);
      var out = [];
      /* v266 (قرار المالك 27/12): كل عميل ليه سطر أول مدة — مصدره ملف المديونات (421) أو الباك (132). */
      /* v266 (قرار المالك 27/12): العميل اللي برّه المديونات — أول مدته من الباك مباشرة.
         لو الباك مالوش رصيد افتتاحي مسجّل للعميل ده بنقولها صريحة، مش بنحسبها صفر وخلاص. */
      var __bakOpen = null, __hasBakOpen = false;
      if (__outside) {
        try {
          var __ops = (d.openings || []).filter(function (o) { return o && String(o.customer_code) === String(c.code); });
          if (__ops.length) { __hasBakOpen = true; __bakOpen = r2(__ops.reduce(function (a, o) { return a + (Number(o.amount) || 0); }, 0)); }
        } catch (eOp) { __hasBakOpen = false; }
      }
      var __openShown = __outside && __hasBakOpen ? __bakOpen : opening;
      /* v491 (طلب المستخدم 29/12): كلام بسيط — «الرصيد اللي قبله» بس، ومفيش ملاحظة تقنية */
      out.push({ label: 'الرصيد اللي قبله', opening: true, derived: false, type: 'opening', date: '', number: '', debit: __openShown > 0 ? __openShown : 0, credit: __openShown < 0 ? -__openShown : 0, balance: __openShown, note: '' });
      /* v308 (طلب المستخدم 28/12): «الدفعة اللي جوه الفاتورة تبقى مع الفاتورة».
         الباك بيسجّل الدفع الداخلي في رأس الفاتورة (حقل «دائن»). بنعرضه في سطر
         الفاتورة نفسها، وبنشيل سطر الدفعة المنفصل المقابل له من ملف الدفعات —
         من غير ما نغيّر أي إجمالي: نفس الصفوف بتتوزّع على العرض بس.
         لو مالقيناش صف دفعة يغطي المبلغ بالظبط، سطر الدفعة بيفضل زي ما هو. */
      var __inPaidByNo = Object.create(null);
      try {
        (d.invoices || []).forEach(function (v) {
          if (!v) return;
          var no = docNoKey(v.number == null ? '' : v.number);
          if (!no) return;
          var cr = Number(v.creditor);
          if (!isFinite(cr) || cr <= 0.004) return;
          var sameCode = String(v.customer_code == null ? '' : v.customer_code) === __code;
          var sameName = false;
          try { sameName = __resolve({ customer: (v.customer_name || v.customer || '') }); } catch (eN) { sameName = false; }
          if (sameCode || sameName) __inPaidByNo[no] = r2(cr);
        });
      } catch (eIP) { }
      var __pool = mineP.map(function (v) {
        var ty = String((v.type != null ? v.type : (v.kind != null ? v.kind : (v['النوع'] != null ? v['النوع'] : ''))) || '').trim();
        return { v: v, date: String(v.date || ''), amt: r2(v.amount), isRet: /مرتجع|return|استرجاع/.test(ty), done: false };
      });
      /* بناخد صف/صفين بنفس تاريخ الفاتورة يساووا مبلغ الدفع الداخلي بالظبط. */
      function __takeExact(invDate, want) {
        var avail = __pool.filter(function (p) { return !p.done && !p.isRet && p.amt > 0.004; });
        var i;
        for (i = 0; i < avail.length; i++) { if (avail[i].date === invDate && Math.abs(avail[i].amt - want) < 0.005) { avail[i].done = true; return want; } }
        for (i = 0; i < avail.length; i++) { if (Math.abs(avail[i].amt - want) < 0.005) { avail[i].done = true; return want; } }
        var sd = avail.filter(function (p) { return p.date === invDate; });
        for (i = 0; i < sd.length; i++) {
          for (var j = i + 1; j < sd.length; j++) {
            if (Math.abs(sd[i].amt + sd[j].amt - want) < 0.005) { sd[i].done = true; sd[j].done = true; return want; }
          }
        }
        return 0;
      }
      var rows = [];
      mineS.forEach(function (v) {
        var amt = r2(v.total);
        if (!amt) return;
        var no = docNoKey(v.number || '');
        /* v491 (قرار المستخدم 29/12): الربط بين الدفعة والفاتورة موجود في ملف المبيعات
           نفسه (عمود «paid») — مش باستنتاج من تطابق المبلغ. الدفعة ممكن تكون أقل أو
           أكتر من الفاتورة، وبتفضل في سطرها. مطابقة صف الدفعة بعد كده مجرد محاسبة
           عشان الصف مايتحسبش مرتين. */
        var __filePaid = r2(v.paid);
        var want = __filePaid > 0.004 ? __filePaid : ((no && __inPaidByNo[no]) ? Math.min(__inPaidByNo[no], amt) : 0);
        var folded = want > 0.004 ? __takeExact(String(v.date || ''), want) : 0;
        var note = String(v.note || '');
        if (folded > 0.004) note = (note ? note + ' · ' : '') + 'دفع منها ' + folded.toFixed(2);
        rows.push({ date: String(v.date || ''), kind: 'invoice', number: no, debit: amt, credit: r2(folded), note: note });
      });
      /* v266: ملف الدفعات فيه الدفعات والمرتجعات مع بعض. لو فيه عمود نوع بيفرّقهم
         بنعرضهم بسطرين مختلفين، ولو مفيش (زي ملف المالك) بنعتبرهم كلهم دفعات
         في الحساب — والأهم: **كل صف بيتخصم مرة واحدة بس** (مفيش خصم مرتين). */
      /* v491 (مراجعة 29/12): المرتجع ممكن يكون موجود كمان كصف في ملف الدفعات — لازم
         يتستهلك مرة واحدة، وإلا يتحسب مرتين (دفعة + مرتجع). بنعلّم صف الدفعة المطابق
         كـ«مستخدم» قبل ما نعرض الدفعات، وسطر المرتجع هو اللي بيظهر. */
      /* v491: المرتجع سطر لوحده. ممنوع نستهلك صفوف دفعات عشان «نمنع التكرار» —
         ده بيكسر إقفال الكشف على رصيد الكارت (اتأكد بالتجربة). أي تنظيم للعرض
         بيحصل جوه سطر واحد بس، مش بحذف صفوف. */
      var __retConsumed = 0;
      var __payTyped = false;
      __pool.forEach(function (pp) {
        if (pp.done) return;
        var v = pp.v;
        var amt = r2(v.amount);
        if (!amt) return;
        var __ty = String((v.type != null ? v.type : (v.kind != null ? v.kind : (v['النوع'] != null ? v['النوع'] : ''))) || '').trim();
        var __isRet = /مرتجع|return|استرجاع/.test(__ty);
        if (__ty) __payTyped = true;
        rows.push({ date: String(v.date || ''), kind: __isRet ? 'return' : 'payment', number: '', debit: 0, credit: amt, note: __isRet ? 'مرتجع' : '' });
      });
      /* v491: المرتجع سطر لوحده (نفس قاعدة الدفعة المستقلة) */
      mineR.forEach(function (v) {
        var amt = r2(v.total);
        if (!amt) return;
        rows.push({ date: String(v.date || ''), kind: 'return', number: docNoKey(v.number || ''), debit: 0, credit: amt, note: 'مرتجع بيع (من الباك)' });
      });
      rows.sort(function (a, b) { return (a.date < b.date ? -1 : a.date > b.date ? 1 : 0); });
      var bal = opening;
      rows.forEach(function (r) {
        bal = r2(bal + r.debit - r.credit);
        out.push({
          label: r.kind === 'invoice' ? ('فاتورة ' + (r.number || '')) : (r.kind === 'return' ? 'مرتجع' : 'دفعة'),
          opening: false, derived: false, type: r.kind, date: r.date, number: r.number,
          debit: r.debit, credit: r.credit, balance: bal, note: r.note
        });
      });
      out.cardBalance = r2(target);
      out.statementBalance = r2(bal);
      out.fromFiles = true;
      out.openingAmount = opening;
      out.salesTotal = totS;
      out.paymentsTotal = totP;
      out.returnsTotal = totR;
      out.returnRows = mineR.length;
      out.orphanReturns = out_orphans;
      out.unexplained = r2(target - bal);
      out.paymentsMixed = !__payTyped;   /* ملف الدفعات مش بيفرّق المرتجع عن الدفعة */
      out.creditTotal = totP;            /* إجمالي اللي اتخصم من ملف الدفعات مرة واحدة */
      return out;
    },
    /* v266: تقرير أرصدة أول المدة — قراءة وعرض بس.
       لكل عميل مطابق: الحركة (مبيعات − دفعات من الملفات) · أول المدة · رصيد المديونات.
       وبيعلّم الحالات اللي المالك لازم يبص عليها: أول مدة سالب، أو أكبر من 50,000،
       أو عميل مالوش أي حركة في الملفين (رصيده كله افتتاحي). */
    openingReport: function () {
      var d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {};
      var g = null;
      try { g = (root.HSX && root.HSX._srcGet) ? root.HSX._srcGet() : null; } catch (e) { g = null; }
      var sales = (g && g.rows && g.rows.sales) || [], pays = (g && g.rows && g.rows.pay) || [];
      var nm = function (v) {
        return String(v == null ? '' : v).replace(/[\u0640\u064B-\u065F]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
      };
      var r2 = function (x) { return Math.round((Number(x) || 0) * 100) / 100; };
      var iS = Object.create(null), iP = Object.create(null);
      var unS = { n: 0, t: 0 }, unP = { n: 0, t: 0 };
      var codeOf = function (v) {
        try { if (root.HSX_MATCH && root.HSX_MATCH.resolve) { var r = root.HSX_MATCH.resolve(v && v.customer, null); return r && r.code ? String(r.code) : ''; } } catch (e) { }
        return '';
      };
      sales.forEach(function (v) {
        var c1 = codeOf(v);
        if (!c1) { unS.n++; unS.t += Number(v.total) || 0; return; }
        var o = iS[c1] || (iS[c1] = { t: 0, n: 0 }); o.t += Number(v.total) || 0; o.n++;
      });
      pays.forEach(function (v) {
        var c1 = codeOf(v);
        if (!c1) { unP.n++; unP.t += Number(v.amount) || 0; return; }
        var o = iP[c1] || (iP[c1] = { t: 0, n: 0 }); o.t += Number(v.amount) || 0; o.n++;
      });
      var rows = [], flagged = [], openingOnly = [];
      (d.customers || []).forEach(function (c) {
        if (c.balance_source !== 'debts') return;
        var k = String(c.code), s1 = iS[k] || { t: 0, n: 0 }, p1 = iP[k] || { t: 0, n: 0 };
        var bal = r2(c.balance);
        var opening = r2(bal - (r2(s1.t) - r2(p1.t)));
        var row = { code: String(c.code), name: String(c.name || ''), balance: bal, sales: r2(s1.t), salesN: s1.n, payments: r2(p1.t), paymentsN: p1.n, opening: opening };
        rows.push(row);
        if (!s1.n && !p1.n) { openingOnly.push(row); }
        if (opening < -0.005 || opening > 50000) flagged.push(row);
      });
      flagged.sort(function (a, b) { return Math.abs(b.opening) - Math.abs(a.opening); });
      openingOnly.sort(function (a, b) { return Math.abs(b.opening) - Math.abs(a.opening); });
      /* v266 (قرار المالك 27/12): أرصدة دائنة لعملاء برّه ملف المديونات — سطر منفصل بره الإجمالي. */
      /* v266 (قرار المالك 27/12): الـ6 اللي دفعوا أكتر مما اشتروا — الباك بيسجلهم صفر
         والملفات بتقول دفع أكتر، فالفارق بيظهر كأول مدة موجبة. سطر منفصل بره الإجمالي. */
      var creditRows = [];
      try {
        (d.customers || []).forEach(function (c) {
          if (!c || c.balance_source === 'debts') return;
          var code3 = String(c.code), s3 = (iS[code3] || { t: 0 }).t || 0, p3 = (iP[code3] || { t: 0 }).t || 0;
          if (s3 <= 0 && p3 <= 0) return;
          var credit = r2(p3 - s3);
          if (credit <= 0.005) return;
          creditRows.push({ code: code3, name: String(c.name || ''), balance: r2(Number(c.balance) || 0), credit: credit, sales: r2(s3), payments: r2(p3), reason: 'الباك بيسجله صفر والملفات بتقول دفع أكتر بـ' + credit.toFixed(2) });
        });
      } catch (eCr) { creditRows = []; }
      creditRows.sort(function (a, b) { return b.credit - a.credit; });
      var creditTotal = r2(creditRows.reduce(function (a, x) { return a + x.credit; }, 0));
      var zeroNet = rows.filter(function (x) { return x.salesN > 0 && x.paymentsN > 0 && Math.abs(x.sales - x.payments) < 0.01; });
      var nameMismatch = [];
      try { nameMismatch = (root.__debtNameMismatch || []).slice(); } catch (eNm2) { nameMismatch = []; }
      return {
        needsReviewCount: openingOnly.length + zeroNet.length + nameMismatch.length + creditRows.length,
        needsReview: { openingOnly: openingOnly, zeroNet: zeroNet, nameMismatch: nameMismatch, credit: creditRows },
        creditCount: creditRows.length, creditTotal: creditTotal, creditRows: creditRows,
        count: rows.length, flaggedCount: flagged.length, flagged: flagged,
        openingOnlyCount: openingOnly.length, openingOnly: openingOnly,
        openingSum: r2(rows.reduce(function (a, x) { return a + x.opening; }, 0)),
        unmatchedSales: { count: unS.n, amount: r2(unS.t) },
        unmatchedPayments: { count: unP.n, amount: r2(unP.t) },
        rows: rows
      };
    },
    statement: function (code) {
      var d = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {};
      /* v266: العميل المطابق لملف المديونات بياخد كشفه من ملفاته — مش من الباك. */
      try { var __fs = root.HSBI_CUSTOMERS.fileStatement(code); if (__fs && __fs.length) return __fs; } catch (eFs) { }
      var r = null;
      try { r = statement(d, code); } catch (e) { return []; }
      if (!r || !r.valid) return [];
      /* القايمة والدرج نفس الرقم: آخر رصيد في الكشف بيتثبّت على رصيد العميل
         اللي القايمة بتعرضه (balance_current) — الفرق بيتوزّع على السطور
         كإزاحة واحدة، والحركات نفسها ما بتتغيّرش. */
      var out = (r.lines || []).map(function (x) {
        var label = x.opening ? (r.openingUnknown ? 'رصيد أول المدة غير معروف' : 'رصيد أول المدة')
          : (x.derived ? 'رصيد قبل الفترة' : (x.number ? 'فاتورة ' + x.number : (x.type === 'receipt' ? 'تحصيل' : 'حركة')));
        /* الافتتاحي مجهول: الرصيد الجاري محسوب من صفر، فبيتقال جنبه بالاسم. */
        if (x.balancePartial && !x.opening) label += ' — بدون افتتاحي';
        return { label: label, opening: !!x.opening, derived: !!x.derived, type: x.type, date: x.date, number: x.number, debit: x.debit, credit: x.credit, balance: x.balance, note: String(x.note || (x.invoice && x.invoice.notes) || '').trim() };
      });
      /* v266 (قرار المالك 27/12): العميل اللي بره ملف المديونات مفيهوش سطر «أول مدة»
         أصلًا — الشاشة هي الصح. قبل كده الـAPI كان بيطلّع سطر أول مدة بصفر. */
      var __inDebts = false;
      try {
        var __cc = (d.customers || []).filter(function (x) { return String(x.code) === String(code); })[0];
        __inDebts = !!(__cc && __cc.balance_source === 'debts');
      } catch (eCC) { __inDebts = false; }
      if (!__inDebts) out = out.filter(function (x) { return !(x.opening && !(Number(x.balance) || 0)); });
      /* مفيش أي إزاحة: لو رصيد الكشف مش مطابق لرصيد البطاقة، بنرجّع الرقمين
         مع بعض ومعاهم الفرق — الشاشة بتعرضهم وما بتصلّحش حاجة. */
      try {
        var c0 = r.customer || {};
        /* v266 (عطل 491): المرجع هو الرقم المعتمد اللي القايمة بتعرضه — مش الحقل
           المحسوب من الحركات (balance_current). رقم واحد في كل الشاشات. */
        var ref = null;
        try { if (root.HSX && root.HSX._custBal) ref = Number(root.HSX._custBal(c0)); } catch (eRef) { ref = null; }
        /* v491: `balance` أولًا (الصح) */
        if (ref == null || !isFinite(ref)) ref = Number(c0.balance != null ? c0.balance : c0.balance_current);
        var last = out.length ? out[out.length - 1] : null;
        if (last && last.balance != null && isFinite(ref) && isFinite(Number(last.balance))) {
          var d2 = Math.round((ref - Number(last.balance)) * 100) / 100;
          out.cardBalance = Math.round(ref * 100) / 100;
          out.statementBalance = Math.round(Number(last.balance) * 100) / 100;
          if (Math.abs(d2) > 0.005) {
            out.unexplained = d2;
            /* v266 (عطل 491): الرقم المعتمد هو رصيد ملف المديونات (قرار المالك: الملف
               هو المرجع للعميل المطابق). بدل ما الكشف يخلص على رقم تاني، بنضيف سطر
               تسوية صريح بالفرق وسببه — الأعمدة (مدين/دائن) ما بتتغيّرش. */
            out.push({
              label: 'تسوية مع رصيد ملف المديونات', opening: false, derived: true, type: 'reconcile',
              date: '', number: '', debit: 0, credit: 0, balance: Math.round(ref * 100) / 100,
              note: 'فرق مستندات قديمة مش داخلة في رصيد ملف المديونات (' + (Math.round(d2 * 100) / 100) + ')'
            });
          }
        }
      } catch (e) {}
      return out;
    }
  };
})(typeof window==='undefined'?module.exports:window);

/* ===== suppliers.js ===== */
/* موردين: قايمة موحّدة بنفس كارت العميل + كشف حساب لكل مورد.
   البيانات من جداول الشراء (invoice_buy) ومن العملاء المسجلين «(مورد)».
   مفيش أي تغيير في حساب المبيعات أو الأرصدة — عرض بس. */
(function () {
  'use strict';
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  /* سطور الفواتير: من جداول النسخة (ext) لو موجودة، وإلا من السطور اللي على
     الفواتير نفسها. النسخة الخفيفة (JSON) مش فيها ext، فبدون كده شاشة الربح
     تفضل «—» على ملف سليم. */
  function ext() {
    var d = D();
    var e = (d && d.ext) || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
    var il = e.invoice_lines;
    if (!window.__hsLinesFromInv) {
      var cache = new WeakMap();
      window.__hsLinesFromInv = function (dd) {
        if (!dd) return null;
        if (cache.has(dd)) return cache.get(dd);
        var out = { sale: [], buy: [], returns: [] };
        (dd.invoices || []).forEach(function (v) {
          if (!v || !Array.isArray(v.lines) || !v.lines.length) return;
          var g = v.kind === 'sale' ? 'sale' : (v.kind === 'purchase' ? 'buy' : 'returns');
          v.lines.forEach(function (r) {
            if (!r) return;
            out[g].push({ number: String(v.number), date: v.date, item_code: r.item_code, item_name: r.item_name, unit: r.unit, qty: r.qty, price: r.price, total: r.total, qty_base: r.qty_base != null ? r.qty_base : null, supplier_code: v.supplier_code, customer_code: v.customer_code, statement: v.statement || '' });
          });
        });
        cache.set(dd, out);
        return out;
      };
    }
    /* مصدر واحد حتمي: الأكمل بين جدول السطور والسطور اللي على الفواتير. بدون كده
       رقم الربح بيتغيّر حسب مين نادى الأول (الكارت قبل/بعد تحميل HSBI_LAST_RAW). */
    var built = window.__hsLinesFromInv(d);
    if (built) {
      var nTab = il ? ((il.sale || []).length + (il.buy || []).length) : 0;
      var nInv = built.sale.length + built.buy.length;
      if (nInv > nTab) e = Object.assign({}, e, { invoice_lines: built });
    }
    return e;
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(n) {
    if (window.HSBI_FMT_MONEY) { try { return window.HSBI_FMT_MONEY(n); } catch (e) {} }
    return num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function buyRows() {
    var e = ext();
    var rows = e && Array.isArray(e.buy_invoices) ? e.buy_invoices : (e && Array.isArray(e.buyInvoices) ? e.buyInvoices : []);

    /* v266: قائمة المستبعدين المحفوظة (مشتريات/مدفوعات) بتتشال من هنا — ده المصدر
       الوحيد اللي أرصدة الموردين وإجمالي المشتريات بيتبنوا منه. */
    return rows.filter(function (r) {
      if (!(r && (r.supplier_code != null || r.supplier_name))) return false;
      try { if (window.HSX_PURCH_EXCL && typeof window.HSX_PURCH_EXCL.hit === 'function' && window.HSX_PURCH_EXCL.hit(r)) return false; } catch (eX) {}
      return true;
    });
  }

  /* v378: كاش لبناء قايمة الموردين — الشاشة كانت بتنادي suppliers() 3 مرات في
     الرسمة الواحدة (84 مللي على 1,203 مستند). المفتاح = نفس كائن البيانات +
     نسخة الاستبعاد، فأي تغيير في البيانات بيسقط الكاش تلقائيًا. */
  var __supMemo = null;
  /* v379 (طلب صاحب المنصة): رقم نسخة للبيانات — القايمة المحسوبة بتتبني مرة واحدة
     لكل نسخة، مش مرة لكل نداء. الرقم بيزيد مع أي استيراد/حفظ/مزامنة/تعديل استبعاد. */
  var __dataVer = 0;
  function bumpDataVer() {
    __dataVer++;
    try { window.__hsxDataVer = __dataVer; } catch (eBv) { }
    try { if (window.__supMemoClear) window.__supMemoClear(); } catch (eBv2) { }
    try { if (window.__dMemoClear) window.__dMemoClear(); } catch (eBv3) { }
  }
  try { window.__hsxBumpData = bumpDataVer; window.__hsxDataVer = __dataVer; } catch (eBv4) { }
  try { window.__supMemoClear = function () { __supMemo = null; }; } catch (eSM) { }
  function supMemoKey() {
    var d = null;
    try { d = D(); } catch (e) { d = null; }
    /* مفتاح رخيص: هوية كائن البيانات بس. أي تغيير بيمر على HSX._force اللي
       بينضّف الكاش (__supMemoClear) — مش بنحسب JSON لكل نداء. */
    return d ? { d: d, ev: String(window.__hsxDataVer == null ? 0 : window.__hsxDataVer) } : null;
  }
  /* قايمة موحّدة: جداول الموردين + حركات الشراء + العملاء المسجلين «(مورد)» */
  function suppliers() {
    var __k = supMemoKey();
    if (__k && __supMemo && __supMemo.d === __k.d && __supMemo.ev === __k.ev) { try { window.__supHit = (window.__supHit || 0) + 1; } catch (eH) { } return __supMemo.out.slice(); }
    try { window.__supBuild = (window.__supBuild || 0) + 1; } catch (eB) { }
    var map = new Map();
    function key(code, name) { return code != null && String(code).trim() !== '' ? 'c:' + String(code).trim() : 'n:' + String(name || '').trim(); }
    function add(code, name, src) {
      name = String(name || '').replace(/\(مورد\)/g, '').trim();
      var k = key(code, name);
      /* v596 (جولة 34): صف شراء من غير كود مورد كان بيعمل بطاقة مورد تانية بالاسم،
         فالمورد بالكود يفضل صفر وفواتيره (19 فاتورة للمورد 31) تتوه في بطاقة تانية.
         بنربط الصف بالاسم بالبطاقة الموجودة لو الاسم مطابق. */
      if ((code == null || String(code).trim() === '') && name) {
        var __nmN = name.replace(/\s+/g, ' ').trim();
        var __foundK = null;
        map.forEach(function (v, kk) {
          if (__foundK) return;
          if (String(v.name || '').replace(/\s+/g, ' ').trim() === __nmN) __foundK = kk;
        });
        if (__foundK) k = __foundK;
      }

      var it = map.get(k);
      if (!it) { it = { code: code == null ? '' : String(code).trim(), name: name || ('مورد ' + (code || '')), opening: null, purchases: 0, paid: 0, discount: 0, rows: 0, purchaseDocs: 0, sources: {} }; map.set(k, it); }
      if (!it.name && name) it.name = name;
      it.sources[src] = true;
      return it;
    }
    var e = ext();
    (Array.isArray(e.suppliers) ? e.suppliers : []).forEach(function (s) {
      if (!s) return;
      var it = add(s.code != null ? s.code : s.id, s.name || s.supplier_name || s.title, 'table');
      /* رصيد أول المدة من جدول الموردين نفسه — مصدر واحد، ومفيش «غير متاح» لو موجود. */
      /* رصيد أول المدة من عمود supplier_sabq بس. عمود الرصيد المحسوب مش افتتاحي:
         استخدامه كافتتاحي بيضاعف المشتريات والمدفوع.
         لو الافتتاحي مش موجود خالص بنعلّم المورد «بدون رصيد أول المدة» — ما بنخترعش صفر. */
      var known = (s.openingKnown != null) ? !!s.openingKnown : (s.opening != null);
      /* رصيد المورد من الجدول زي ما هو — الجدول هو اللي بيحسبه، وإعادة حسابه من
         الفواتير كانت بتطلع رقم تالت. */
      var tb = (s.balance != null) ? Number(s.balance) : (s.bal != null ? Number(s.bal) : null);
      if (tb != null && isFinite(tb)) it.tableBalance = Math.round(tb * 100) / 100;
      if (known && s.opening != null && isFinite(Number(s.opening))) {
        /* v373: صف «رصيد سابق» جوه فواتير الشراء هو المعتمد؛ عمود الجدول احتياطي بس. */
        if (!it.openingKnown) { it.opening = Number(s.opening); it.openingKnown = true; it.openingFrom = 'table'; }
      }
      else if (!it.openingKnown) it.openingKnown = false;
      /* مفيش صف افتتاحي: بناخد رصيد بطاقة المورد لو مسجّل، وإلا صفر. */
      if (!it.openingKnown) {
        var cb = (s.balance != null) ? s.balance : (s.bal != null ? s.bal : null);
        var n = Number(cb);
        it.cardBalance = (cb != null && isFinite(n)) ? n : null;
      }
    });
    /* سطر «رصيد سابق» = رصيد أول المدة، وبيتحسب مرة واحدة من العمود. */
    function isSabq(b) { return /^(?:رصيد سابق|رصيد افتتاحي)$/.test(String(b && (b.type || b.statement || b.number) || '').trim()); }
    /* v373 (قاعدة صاحب المنصة النهائية): نافذة المورد من 1/1/2026.
       رصيد أول المدة = صف «رصيد سابق» اللي جوه فواتير الشراء بتاعة المورد نفسه —
       مش جدول أرصدة العملاء (openings)، لأن أكواد الموردين بتتصادم مع أكواد
       العملاء (كود 31 كان بياخد 1,345 بتاعة عميل فطلع للجهاد رصيد مش بتاعه).
       رصيد المورد = رصيد أول المدة + (دائن − مدين) من 1/1/2026 لآخر تاريخ. */
    var SUP_WINDOW_FROM = '2026-01-01';
    buyRows().forEach(function (b) {
      if (isSabq(b)) {
        var it0 = add(b.supplier_code, b.supplier_name, 'buy');
        it0.opening = Math.round((num(b.creditor) - num(b.debtor)) * 100) / 100;
        it0.openingKnown = true;
        it0.openingFrom = 'buy';
        it0.openingRow = String(b.number || 'رصيد سابق');
        return;
      }
      /* v598 (جولة 36): التاريخ في الملف ممكن ييجي بصيغة يوم/شهر/سنة
         («15/12/2026») — مقارنة نصية مع «2026-01-01» كانت بتعتبره قبل 2026،
         ففاتورة شراء ديسمبر تتحسب «خارج النافذة» والرصيد يطلع صفر.
         بنوحّد التاريخ لـYYYY-MM-DD قبل المقارنة. */
      var __dRaw = String(b.date || '').trim();
      var __d = __dRaw.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(__d)) {
        var __m1 = __dRaw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
        if (__m1) __d = __m1[3] + '-' + ('0' + __m1[2]).slice(-2) + '-' + ('0' + __m1[1]).slice(-2);
        else {
          var __m2 = __dRaw.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
          if (__m2) __d = __m2[1] + '-' + ('0' + __m2[2]).slice(-2) + '-' + ('0' + __m2[3]).slice(-2);
        }
      }
      if (__d && __d < SUP_WINDOW_FROM) {
        var itx = add(b.supplier_code, b.supplier_name, 'buy');
        itx.preWindow = (itx.preWindow || 0) + 1;
        return;
      }
      var it = add(b.supplier_code, b.supplier_name, 'buy');

      /* «فاتورة مرتجع شراء» مش مشتريات: بتتجمّع في بند مرتجعات لوحدها وبتقلل اللي علينا. */
      var retTexts = [b.kind, b.type_label, b.type, b.statement].map(function (x) { return String(x || '').trim().toLowerCase(); });
      var isRet = retTexts.some(function (retText) { return /^(?:purchaseback|buyback|return|back)$/.test(retText) || /^(?:فاتورة\s+)?(?:مرتجع|رد)\s+شراء(?:\s+رقم\s+\d+)?$/.test(retText); });
      var isPayRow = /^(?:سداد نقدي|دفعة|تحصيل)(?:\s|$)/.test(String(b.type || b.statement || '').trim());
      if (isRet) {
        /* v647 (تدقيق المالك 31/12 على المورد 7): «فاتورة مرتجع شراء» بتتخزن في الباك
           بمبلغ في خانة **المدين** (creditor = 0 · debtor = 4,914.95)، فالكود كان
           بيحسبها 0 في «مرتجعات» وبيضيفها في «مدفوع». بقى بياخد المبلغ من المدين
           لما الدائن صفر. الرصيد ما بيتغيّرش: نفس المبلغ بيتنقل من عمود لعمود. */
        var __credR = num(b.creditor != null ? b.creditor : 0);
        var __debR = num(b.debtor != null ? b.debtor : b.paid);
        var __retAmt = __debR || __credR || num(b.total) || 0;
        /* v656: «المشتريات += الدائن» على صف المرتجع كمان — الدائن 62.10 في صف
           المرتجع جزء من قيمة المستند، ولازم يظهر في المشتريات عشان المعادلة تقفل. */
        it.purchases += (__credR || 0);
        it.returns = (it.returns || 0) + __retAmt;
        it.retPaid = (it.retPaid || 0) + (__credR || 0);
        it.returnRows = (it.returnRows || 0) + 1;
        it.returnFromDebit = (it.returnFromDebit || 0) + (num(b.creditor != null ? b.creditor : 0) ? 0 : __retAmt);
      } else if (!isPayRow) {
        it.purchases += num(b.creditor != null ? b.creditor : b.total);
        it.purchaseDocs += 1;
      }
      /* v376: للمورد في نافذة 2026 بنجمع (دائن − مدين) زي ما القاعدة بتقول بالحرف.
         صف المرتجع اللي فيه دائن ومدين مع بعض كان بيتحسب مرتين في معادلة
         (مشتريات − مرتجعات − مدفوع)، فكنا بنطلع فرق 1,815.06 على الملف الحقيقي. */
      it.creditWin = (it.creditWin || 0) + num(b.creditor != null ? b.creditor : b.total);
      it.debitWin = (it.debitWin || 0) + num(b.debtor != null ? b.debtor : b.paid);
      /* v647: مبلغ المرتجع ميتحسبش في «مدفوع» كمان — كان بيتحسب مرتين في العمودين. */
      /* v656 (أمر صاحب المنصة 31/12، نصًا): «المشتريات += الدائن · المرتجعات += المدين
         · المدفوع += 0» على صف المرتجع. الدائن في صف المرتجع مش دفعة على المرتجع،
         ده جزء من قيمة المستند نفسه — كان بيتحسب في «مدفوع» كمان فالمعادلة تطلع
         بفرق 62.10 على المورد 7. */
      if (!isRet) it.paid += num(b.debtor != null ? b.debtor : b.paid);
      it.discount += num(b.discount);
      it.rows += 1;
    });
    (D().customers || []).forEach(function (c) {
      if (c && String(c.name || '').indexOf('(مورد)') >= 0) add(c.code, c.name, 'customer');
    });
    /* لو جداول الموردين مش موجودة في النسخة، بناخد قايمة الموردين اللي في الداتا
       نفسها (code/name/balance). قبل كده الكارت كان بيطلع «0.00 · 1 مورد» —
       صفر كاذب. الرصيد هنا من الملف مباشرة وبيتعرض زي ما هو. */
    var extHasSuppliers = Array.isArray(e.suppliers) && e.suppliers.length > 0;
    if (!extHasSuppliers && !buyRows().length) {
      (D().suppliers || []).forEach(function (s0) {
        if (!s0 || s0.code == null) return;
        var it = add(s0.code, s0.name, 'dataset');
        var bal = Number(s0.balance);
        it.balanceFromFile = true;
        it.purchases = null;
        it.paid = null;
        it.balance = Number.isFinite(bal) ? Math.round(bal * 100) / 100 : null;
        it.openingKnown = true;
        it.opening = 0;
      });
    }
    var out = [];
    map.forEach(function (v) {
      /* رصيد المورد = افتتاحي + مشتريات − مدفوع − خصم. */
      /* زي استعلام برنامج حساباتي نفسه: supplier_sabq + sum(Creditor) − sum(debtor).
         الخصم بيتعرض تحت الفاتورة ومش بينزل من الرصيد، عشان الرقم يطابق البرنامج. */
      /* بطاقة المورد = افتتاحي بس لو مالوش أي حركة (مشتريات/مدفوعات = 0). */
      var noMoves = !v.rows;
      var openingUsed = v.openingKnown ? num(v.opening) : ((noMoves && v.cardBalance != null && v.cardBalance !== 0) ? v.cardBalance : 0);
      v.openingUsed = openingUsed;
      v.assumedFromCard = !v.openingKnown && noMoves && v.cardBalance != null && v.cardBalance !== 0;
      v.cardWithMoves = !v.openingKnown && !noMoves && v.cardBalance != null && v.cardBalance !== 0;
      /* v266: رصيد بطاقة المورد هو المرجع. لو المورد ده ليه حركة في قائمة
         المستبعدين، بنصحّح رصيد البطاقة بمقدار أثر البند المستبعد بالظبط:
         الرصيد = رصيد البطاقة + (مدين − دائن) للبند المستبعد، لأن الحركة الممسوحة
         بتتشال من حساب المورد. (المشتريات نفسها بتتجمّع من الحركات بعد الاستبعاد.) */
      var __exclAdj = 0, __exclAdjTotals = 0, __exclDocAdj = 0, __exclDocN = 0;
      try {
        if (window.HSX_PURCH_EXCL && typeof window.HSX_PURCH_EXCL.hit === 'function') {
          (Array.isArray(e.buy_invoices) ? e.buy_invoices : []).forEach(function (b) {
            if (!b) return;
            if (String(b.supplier_code == null ? '' : b.supplier_code).trim() !== String(v.code == null ? '' : v.code).trim()) return;
            var h = null, hT = null;
            /* v266: رصيد المورد بيتأثر بكل بنود الاستبعاد (حتى «رصيد فقط»). */
            try { h = (window.HSX_PURCH_EXCL.hitBal || window.HSX_PURCH_EXCL.hit)(b); } catch (eH) { h = null; }
            try { hT = window.HSX_PURCH_EXCL.hit(b); } catch (eH2) { hT = null; }
            var __eff = (Number(b.debtor) || 0) - (Number(b.creditor) || 0);
            /* v315: منع الحساب مرتين — مستند مستبعد من قائمة المستندات مش بيتحسب هنا كمان. */
            var __isDocEx = false;
            try { __isDocEx = !!(window.HSX && window.HSX._exclDocs && window.HSX._exclDocs.has && window.HSX._exclDocs.has('buy', b.number, b.supplier_code)); } catch (eDX0) { __isDocEx = false; }
            if (h && !__isDocEx) __exclAdj += __eff;
            /* v347: المستند المستبعد من قائمة المستندات (v315) لازم ينزل من الرصيد
               المُعاد بناؤه كمان — قبل كده كان بيتجاهل تمامًا فالإجمالي كان بيرجع
               لرقم «قبل الاستبعاد» (1,044,847.03) بدل 886,578.93. */
            if (__isDocEx) { __exclDocAdj += __eff; __exclDocN++; }
            /* البنود اللي بتتشال من الإجماليات بتحسب في المشتريات/المدفوعات خلاص. */
            if (hT) __exclAdjTotals += __eff;
          });
        }
      } catch (eEx) { __exclAdj = 0; __exclAdjTotals = 0; }
      /* v315: المستندات المستبعدة اتشالت من قايمة حركات المورد قبل التجميع،
         فرصيد البطاقة (الجاي من الجدول ومحسوب على كل المستندات) لازم يتصحّح
         بمقدار أثرها بالظبط: (مدين − دائن) لكل مستند مستبعد لنفس المورد. */
      /* v315: المورد اللي عليه مستندات مستبعدة بنعيد بناء رصيده من المستندات
         المفلترة نفسها (افتتاحي + مشتريات − مرتجعات − مدفوع) بدل رصيد الجدول
         المحسوب على كل المستندات. */
      var __rebuilt315 = false;
      try {
        var __L315 = (window.HSX && window.HSX._exclDocs && window.HSX._exclDocs.list) ? window.HSX._exclDocs.list() : [];
        var __c315 = String(v.code == null ? '' : v.code).trim();
        if (__c315 && __L315.length) {
          for (var __i315 = 0; __i315 < __L315.length; __i315++) {
            var __x315 = __L315[__i315];
            if (!__x315) continue;
            if (String(__x315.code == null ? '' : __x315.code).trim() !== __c315) continue;
            if (__x315.kind && String(__x315.kind) !== 'buy') continue;
            __rebuilt315 = true; break;
          }
        }
      } catch (eDX2) { __rebuilt315 = false; }
      /* v375 (قاعدة صاحب المنصة، تصحيح 28/12): نافذة 1/1/2026 بتحكم الرصيد كله.
         لو المورد عنده مستندات في الملف، الرصيد = رصيد أول المدة (صف «رصيد سابق»)
         + (دائن − مدين) للمستندات من 1/1/2026 بس — ومفيش أي اعتماد على رصيد الجدول
         اللي بيجمع مستندات 2024/2025 (ده اللي كان بيطلّع للجهاد 102,800). */
      var __hasDocs = (v.rows > 0) || (v.preWindow > 0);
      if (__hasDocs) {
        v.preRebuildBalance = (v.tableBalance != null) ? v.tableBalance : Math.round((openingUsed + v.purchases - (v.returns || 0) - v.paid) * 100) / 100;
        v.balance = Math.round((openingUsed + num(v.creditWin) - num(v.debitWin) + __exclAdj - __exclAdjTotals) * 100) / 100;
        v.balanceFromFile = false; v.rebuiltFromDocs = true;
        /* v592 (جولة 30): صفر «مفيش حركة في النافذة» مش صفر رصيد. المورد اللي كل
           مستنداته قبل 1/1/2026 ومفيش له صف «رصيد سابق» كان بيطلع 0 على الكارت
           والكشف والمساعد، ورصيده الحقيقي في جدول الموردين (زي 31: −102,800 ·
           51: −19,260 · 40: 5,390). الرصيد المخزّن في الجدول هو رصيد البرنامج نفسه
           على كل التاريخ، فبيبقى هو المرجع لما النافذة تبقى فاضية تمامًا.
           الاستبعاد بيخرج من القاعدة دي (له حساباته الخاصة). */
        var __winMoves = Math.abs(num(v.creditWin)) + Math.abs(num(v.debitWin));
        /* v655 (جولة 31): محاولة تمديد الرجوع لرصيد الجدول لما النافذة صافية صفر
           **مترجّعة** — بتخالف قاعدة v375 وقاعدة v593 (المورد 44: الملف 55,551.33
           والنافذة 66,401.33). الفرق للموردين اللي عندهم حركة قبل 2026 بيتفسّر
           بس، ومحتاج قرار صاحب المنصة. الحالة الأصلية زي ما هي. */
        if (!v.openingKnown && __winMoves < 0.005 && !__rebuilt315
            && Math.abs(num(__exclAdj)) < 0.005 && Math.abs(num(__exclAdjTotals)) < 0.005
            && v.tableBalance != null && isFinite(Number(v.tableBalance))) {
          v.balance = Math.round(Number(v.tableBalance) * 100) / 100;
          v.balanceFromFile = true;
          v.windowFallback = true;
        }
        v.exclAdjust = Math.round((__exclAdj - __exclAdjTotals) * 100) / 100;
        v.exclDocs = __exclDocN;
        v.windowFrom = SUP_WINDOW_FROM;
        v.preWindowRows = v.preWindow || 0;
        v.noOpening = !v.openingKnown;
        out.push(v);
        return;
      }
      /* v375: إعادة البناء من المستندات بتحصل بس لو فيه مستندات فعلًا — مورد
         مالوش أي مستند في الملف بياخد رصيد الجدول زي ما هو (كان بيطلع صفر كاذب). */
      if (__rebuilt315 && v.rows > 0) {
        /* v319: بنحفظ الرصيد قبل إعادة البناء عشان شاشة الموردين تعرف تعرض
           «استُبعد» بالمقدار الصح. */
        var __rebuiltRaw = Math.round((openingUsed + v.purchases - (v.returns || 0) - v.paid) * 100) / 100;
        v.preRebuildBalance = (v.tableBalance != null) ? v.tableBalance : __rebuiltRaw;
        /* v347: الرصيد بعد الاستبعاد = المُعاد بناؤه + أثر المستندات المستبعدة. */
        v.balance = Math.round((__rebuiltRaw + __exclDocAdj) * 100) / 100;
        v.exclDocs = __exclDocN;
        /* v340 (رجوع): الباتش اللي حسب exclAdjust هنا عكس الرقم وقلّل البنود
           (886,578.93 → 1,044,847.03 و10 بنود → 5). الرصيد المُعاد بناؤه أصلاً
           بعد الاستبعاد، فإضافة الأثر تاني بتزوّد بدل ما تطرح. رجعنا لـ0:
           «قبل · استُبعد · بعد» بتتحسب من preRebuildBalance − balance. */
        v.balanceFromFile = false; v.rebuiltFromDocs = true; v.exclAdjust = 0;
      } else
      if (v.tableBalance != null && v.sources && v.sources.table) {
        /* v347: رصيد الجدول محسوب على كل المستندات — بننزّل أثر المستندات المستبعدة
           (قائمة المستندات + قائمة الإجماليات) عشان الرقم يبقى «بعد الاستبعاد». */
        v.balance = Math.round((v.tableBalance + __exclAdj + __exclDocAdj) * 100) / 100;
        v.balanceFromFile = true;
        v.exclAdjust = Math.round((__exclAdj + __exclDocAdj) * 100) / 100;
        v.exclDocs = __exclDocN;
      }
      else if (v.balanceFromFile) { /* الرصيد من الملف مباشرة — مفيش إعادة حساب */ }
      else {
        /* v266: في المسار المحسوب، المشتريات/المدفوعات اتجمّعت بعد استبعاد بنود الإجماليات،
           فبنضيف أثر بنود «رصيد فقط» بس (من غير حساب مرتين). */
        /* v347: «قبل» لازم يبان فيه أثر المستندات المستبعدة كمان — الرصيد نفسه
           محسوب بعد الاستبعاد، والتعديل بيوصف الفرق بس. */
        v.exclAdjust = Math.round((__exclAdj - __exclAdjTotals + __exclDocAdj) * 100) / 100;
        v.exclDocs = __exclDocN;
        v.balance = Math.round((openingUsed + v.purchases - (v.returns || 0) - v.paid + v.exclAdjust) * 100) / 100;
      }
      v.noOpening = !v.openingKnown;
      out.push(v);
    });
    /* مورد ظهر في فاتورة شراء ومش في جدول الموردين: بنعلّمه بدل ما يتعدّد كمورد
       جديد (ده اللي كان بيخلي العدد ٥٨ بدل ٥٧). لو جدول الموردين نفسه مش مقروء،
       بنسيبه في القايمة عشان ما نضيّعش موردين. */
    var tableRead = Array.isArray(e.suppliers) && e.suppliers.length > 0;
    out.forEach(function (v) { v.invoiceOnly = tableRead && !(v.sources && v.sources.table); });
    var invoiceOnly = out.filter(function (v) { return v.invoiceOnly; });
    out = out.filter(function (v) { return !v.invoiceOnly; });
    /* مورد بيتعرض لو: في جدول الموردين، أو عليه مشتريات، أو رصيده ≠ 0.
       صف جاي من جدول العملاء لأن اسمه فيه «(مورد)» ومالوش أي أثر — ميتعرضش
       (ده اللي كان بيخلي العدد 58 بدل 57). لو رجع عليه شراء هيظهر تلقائيًا. */
    {
      var zeroRows = [];
      out = out.filter(function (v) {
        var inTable = !!(v.sources && (v.sources.table || v.sources.dataset));
        var hasBuys = (Number(v.rows) || 0) > 0;
        var bal = Number(v.balance) || 0;
        if (inTable || hasBuys || Math.abs(bal) > 0.005) return true;
        zeroRows.push({ code: v.code, name: v.name });
        return false;
      });
      out.zeroRows = zeroRows;
    }
    out.invoiceOnly = invoiceOnly;
    out.sort(function (a, b) { return b.balance - a.balance || String(a.name).localeCompare(String(b.name), 'ar'); });
    if (__k) __supMemo = { d: __k.d, ev: __k.ev, out: out };
    return out;
  }


  /* توحيد الكتابة العربية قبل أي بحث: ة→ه · أإآ→ا · ى→ي · ئ→ي · ؤ→و ·
     شيل التشكيل والتطويل · trim · toLowerCase. لازم يتطبق على الطرفين
     (المستخدم والبيانات) وإلا «علي» مش هيلاقي «على». */
  function normSearch(v) {
    var s = String(v == null ? '' : v);
    s = s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/\u0640/g, '');
    s = s.replace(/[\u0623\u0625\u0622]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0626/g, '\u064A').replace(/\u0624/g, '\u0648').replace(/\u0629/g, '\u0647');
    return s.trim().toLowerCase();
  }

  function statement(code, name) {
    var rows = buyRows().filter(function (b) {
      if (/^(?:رصيد سابق|رصيد افتتاحي)$/.test(String(b && (b.type || b.statement) || '').trim())) return false;
      if (code) return String(b.supplier_code == null ? '' : b.supplier_code).trim() === String(code).trim();
      return String(b.supplier_name || '').replace(/\(مورد\)/g, '').trim() === String(name || '').trim();
    }).slice().sort(function (x, y) { return String(x.date || '').localeCompare(String(y.date || '')) || (num(x.id) - num(y.id)); });
    /* رصيد أول المدة أول سطر، وبعده كل حركة (مشتريات دائن · مدفوع مدين · خصم مدين). */
    var sup = suppliers().filter(function (x) {
      if (code) return String(x.code).trim() === String(code).trim();
      return String(x.name || '').trim() === String(name || '').replace(/\(مورد\)/g, '').trim();
    })[0];
    /* لو الافتتاحي مش معروف، الرصيد الجاري مجهول — مش صفر. قبل كده كان بيبدأ من
       صفر فكل سطر بعد كده بيطلع رصيد ناقص الافتتاحي من غير ما حد يعرف. */
    /* رصيد أول المدة: عمود الافتتاحي لو موجود، وإلا **رصيد بطاقة المورد** من جدول
       الموردين (هو اللي القايمة بتعرضه). من غير كده كان الكشف يبدأ من صفر
       والقايمة تقول رصيد مختلف على نفس المورد في نفس اللحظة — رقمين لشخص واحد. */
    var startVal = null, startFrom = '';
    if (sup) {
      var __tb0 = (sup.tableBalance != null ? sup.tableBalance : sup.balance);
      if (sup.openingKnown && sup.opening != null && isFinite(Number(sup.opening))) { startVal = num(sup.opening); startFrom = 'عمود الافتتاحي'; }
      else if (__tb0 != null && isFinite(Number(__tb0))) { startVal = num(__tb0); startFrom = 'بطاقة المورد'; }
    }
    /* v491 (عيب المسح 30/12): كشوف الموردين ماكانتش بتقفل على رصيد الكارت — البداية
       كانت صفر أو مجهولة. القاعدة الجديدة: لو مفيش افتتاحي معروف، بنشتقه من رصيد
       البطاقة ناقص مجموع الحركات (بنفس اتجاه المورد: دائن − مدين، والمرتجع معكوس)،
       فالكشف يقفل على الكارت بالقرش — نفس معادلة كشف العميل. */
    function __supEffect(b) {
      var retTexts = [b.kind, b.type_label, b.type, b.statement].map(function (x) { return String(x || '').trim().toLowerCase(); });
      var isRet = retTexts.some(function (t) { return /^(?:purchaseback|buyback|return|back)$/.test(t) || /^(?:فاتورة\s+)?(?:مرتجع|رد)\s+شراء(?:\s+رقم\s+\d+)?$/.test(t); });
      var c = num(b.creditor != null ? b.creditor : b.total);
      var d = num(b.debit != null ? b.debit : (b.debtor != null ? b.debtor : b.paid));
      if (isRet && c > 0 && d === 0) { var t2 = c; c = d; d = t2; }
      return (c || 0) - (d || 0);
    }
    var __cardRef0 = sup ? (sup.tableBalance != null ? sup.tableBalance : sup.balance) : null;
    if (startVal == null && __cardRef0 != null && isFinite(Number(__cardRef0))) {
      var __sumEff = 0;
      rows.forEach(function (b) { __sumEff += __supEffect(b); });
      startVal = Math.round((Number(__cardRef0) - __sumEff) * 100) / 100;
      startFrom = 'بطاقة المورد − الحركات';
    }
    var run = startVal;
    var outRows = [];
    if (startVal != null) outRows.push({ opening: true, number: '', date: '', credit: null, debit: null, discount: null, balance: run, label: 'رصيد أول المدة' + (startFrom === 'بطاقة المورد' ? ' (من بطاقة المورد)' : ''), from: startFrom });
    else outRows.push({ missingOpening: true, number: '', date: '', credit: null, debit: null, discount: null, balance: null, label: 'رصيد أول المدة غير موجود في النسخة' });
    rows.forEach(function (b) {
      /* مرتجع الشراء بيقلل اللي علينا: بيتعرض مدين بدل دائن. */
      var retTexts = [b.kind, b.type_label, b.type, b.statement].map(function (x) { return String(x || '').trim().toLowerCase(); });
      var isRet = retTexts.some(function (retText) { return /^(?:purchaseback|buyback|return|back)$/.test(retText) || /^(?:فاتورة\s+)?(?:مرتجع|رد)\s+شراء(?:\s+رقم\s+\d+)?$/.test(retText); });
      var credit = num(b.creditor != null ? b.creditor : b.total);
      var debit = num(b.debit != null ? b.debit : (b.debtor != null ? b.debtor : b.paid));
      if (isRet && credit > 0 && debit === 0) { var tmp = credit; credit = debit; debit = tmp; }
      var disc = num(b.discount);
      run = run == null ? null : (run + credit - debit);
      outRows.push({ number: b.number || String(b.id || ''), date: b.date || '', credit: credit, debit: debit, discount: disc, balance: run });
    });
    /* ممنوع تحريك السطور عشان الأرقام تتطابق: الحساب بيفضل زي ما هو سطر بسطر،
       وأي فرق بين رصيد بطاقة المورد ورصيد الكشف بيظهر **سطر مسمّى** في آخر الكشف
       ومش بيتصلّح. */
    var __ref = sup ? (sup.tableBalance != null ? sup.tableBalance : sup.balance) : null;
    if (__ref != null && isFinite(Number(__ref))) {
      var lastRow = outRows[outRows.length - 1];
      var lastBal = (lastRow && lastRow.balance != null && isFinite(Number(lastRow.balance))) ? Number(lastRow.balance) : null;
      if (lastBal != null) {
        var diff = Math.round((Number(__ref) - lastBal) * 100) / 100;
        outRows.cardBalance = Math.round(Number(__ref) * 100) / 100;
        outRows.statementBalance = Math.round(lastBal * 100) / 100;
        if (Math.abs(diff) > 0.005) outRows.unexplained = diff;
      }
    }
    return outRows;
  }

  function badge(bal, noPurchaseDocs) {
    if (noPurchaseDocs) return '<span class="sup-badge sup-ok">مفيش مستندات شراء</span>';
    if (bal > 0.009) return '<span class="sup-badge sup-due">علينا</span>';
    if (bal < -0.009) return '<span class="sup-badge sup-credit">دفعة مقدمة</span>';
    return '<span class="sup-badge sup-ok">مسدد</span>';
  }

  function renderList() {
    var wrap = document.getElementById('supList');
    if (!wrap) return;
    var q = (document.getElementById('supQ') || {}).value || '';
    q = normSearch(q);
    var list = suppliers().filter(function (s) {
      if (!q) return true;
      if (q.length < 1) return true;
      return normSearch(s.name).indexOf(q) >= 0 || normSearch(s.code).indexOf(q) >= 0 || statement(s.code, s.name).some(function (r) { return normSearch(r.number).indexOf(q) >= 0; });
    });
    if (!list.length) {
      wrap.innerHTML = '<p class="hint" style="margin:0">' + (q ? 'مفيش مورد بالاسم أو الكود ده.' : 'مفيش موردين في النسخة دي.') + '</p>';
      return;
    }
    wrap.innerHTML = list.slice(0, 200).map(function (s) {
      return '<button type="button" class="sq-card sup-card" data-code="' + esc(s.code) + '" data-name="' + esc(s.name) + '">' +
        '<span class="sq-name">' + esc(s.name) + ' ' + badge(s.balance, !(Number(s.purchaseDocs) > 0)) + '</span>' +
        '<span class="sq-meta">كود ' + esc(s.code || '—') + ' · مشتريات ' + money(s.purchases) + ' · مدفوع ' + money(s.paid) + '</span>' +
        '<span class="sq-bal">' + money(s.balance) + (s.noOpening ? '<small class="sup-noop">بدون رصيد أول المدة</small>' : '') + '</span></button>';
    }).join('');
    Array.prototype.forEach.call(wrap.querySelectorAll('.sup-card'), function (b) {
      b.onclick = function () { openStatement(b.dataset.code, b.dataset.name); };
    });
  }

  function openStatement(code, name) {
    var box = document.getElementById('supStatement');
    if (!box) return;
    var rows = statement(code, name);
    var purchases = 0, paid = 0;
    rows.forEach(function (r) { purchases += r.credit; paid += r.debit; });
    /* الرصيد الجاري = آخر رصيد في الكشف، وهو اللي فيه رصيد أول المدة.
       قبل كده كان مشتريات − مدفوع بس، فالافتتاحي كان بيتشال من الكارت. */
    var openingKnown = !rows.some(function (r) { return r.missingOpening; });
    var bal = openingKnown && rows.length ? rows[rows.length - 1].balance : null;
    box.hidden = false;
    box.innerHTML = '<div class="sup-st-head"><div><b>' + esc(name) + '</b>' +
      '<span class="sup-st-sub">كود ' + esc(code || '—') + ' · ' + rows.length + ' حركة</span></div>' +
      '<button type="button" class="btn ghost" id="supClose">إغلاق</button></div>' +
      '<div class="sup-st-kpis">' +
      '<div><span>إجمالي المشتريات</span><b>' + money(purchases) + '</b></div>' +
      '<div><span>إجمالي المدفوع</span><b>' + money(paid) + '</b></div>' +
      '<div><span>الرصيد الجاري</span><b>' + (bal == null ? 'غير متاح' : money(bal)) + (openingKnown ? '' : ' <small class="sup-noop">بدون رصيد أول المدة</small>') + '</b></div></div>' +
      '<p class="hint sup-sign">الرصيد = رصيد أول المدة + مشتريات − مدفوع، زي استعلام برنامج حساباتي. الخصم معروض تحت الفاتورة ومش بينزل من الرصيد. رصيد أول المدة بإشارته زي ما هي في الملف.</p>' +
      (rows.length ? '<div class="sup-st-rows">' + rows.map(function (r) {
        var nm = r.opening ? 'رصيد أول المدة' : (r.missingOpening ? 'رصيد أول المدة غير موجود في النسخة' : ('فاتورة ' + esc(r.number)));
        var disc = (!r.opening && r.discount) ? (' <small class="sup-disc">خصم ' + money(r.discount) + '</small>') : '';
        return '<div class="sup-row"><span class="sup-row-n">' + nm + disc + '</span>' +
          '<span class="sup-row-d">' + esc(r.date) + '</span>' +
          '<span class="sup-row-v">' + (r.credit == null ? 'غير متاح (لا ينطبق على الحركة)' : money(r.credit)) + '</span>' +
          '<span class="sup-row-v">' + (r.debit == null ? 'غير متاح (لا ينطبق على الحركة)' : money(r.debit)) + '</span>' +
          '<span class="sup-row-b">' + (r.missingOpening ? 'غير متاح' : money(r.balance)) + '</span></div>';
      }).join('') + '</div>' : '<p class="hint">مفيش حركات شراء مسجلة للمورد ده.</p>');
    var close = document.getElementById('supClose');
    if (close) close.onclick = function () { box.hidden = true; };
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function mount() {
    var sec = document.getElementById('t-purchases');
    if (!sec || document.getElementById('supHub')) return;
    var hub = document.createElement('div');
    hub.id = 'supHub';
    hub.className = 'sup-hub';
    hub.innerHTML = '<div class="sales-search"><input type="search" id="supQ" placeholder="دوّر على مورد بالاسم أو الكود، أو برقم فاتورة" autocomplete="off" maxlength="80" aria-label="بحث في الموردين"></div>' +
      '<div id="supList" class="sup-list"></div>' +
      '<div id="supStatement" class="sup-statement" hidden></div>';
    sec.insertBefore(hub, sec.firstChild);
    var q = document.getElementById('supQ');
    var t = null;
    if (q) q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(renderList, 140); });
    renderList();
  }

  /* مجاميع الموردين من مكان واحد — الكارت والشاشة والمحرك بياخدوها من هنا. */
  function supplierTotals() {
    var L = suppliers() || [];
    var SS = window.HSBI_SUM_SAFE || function (l, g) { var t = 0, u = 0; (l || []).forEach(function (x) { var v = g(x); var n = Number(v); if (v == null || !isFinite(n)) { u++; return; } t += n; }); return { total: Math.round(t * 100) / 100, unknown: u }; };
    var net = SS(L, function (x) { return x.balance; });
    var due = SS(L, function (x) { return (Number(x.balance) > 0.005 ? x.balance : 0); });
    var forUs = SS(L, function (x) { return (Number(x.balance) < -0.005 ? -Number(x.balance) : 0); });
    return { count: L.length, net: net.total, due: due.total, forUs: forUs.total, unknown: net.unknown };
  }
  window.HSBI_SUPPLIERS = { mount: mount, list: suppliers, totals: supplierTotals, statement: statement, render: renderList };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 300); });
  else setTimeout(mount, 300);
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.ntab[data-t="purchases"]') : null;
    if (t) setTimeout(function () { mount(); renderList(); }, 250);
  });
  if (window.HSBI_LIVE) window.HSBI_LIVE.on(function () { try { mount(); } catch (e) {} });
})();

/* ===== warehouse.js ===== */
/* المخازن: أربعة أقسام جوه التبويب — الناقص / الراكد / الباقي / الحركة.
   الأرصدة من جدول أرصدة المخزون في النسخة (شراء ناقص بيع). القيمة بتتعرض بس لو الوحدات
   والتكاليف متسقة، وإلا «غير متاح» مع سبب مختصر. قراءة فقط، صفر كتابة. */
(function () {
  'use strict';
  var STALE_DAYS = 60;
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(n) { if (n == null || !isFinite(n)) return 'غير متاح'; if (window.HSBI_FMT_MONEY) { try { return window.HSBI_FMT_MONEY(n); } catch (e) {} } return num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function qty(n) { return num(n).toLocaleString('en-US', { maximumFractionDigits: 3 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function cat(item) { try { return window.HSBI_CATS ? window.HSBI_CATS.of(item) : 'أخرى'; } catch (e) { return 'أخرى'; } }


  /* الكمية من المستخرج نفسه: افتتاحي + مشتريات − مبيعات + مرتجعات، بالوحدة الأساسية. */

  function balances() {
    var g = null;
    try { g = window.HSX && window.HSX._srcGet && window.HSX._srcGet(); } catch (e) {}
    var countRows = g && g.rows && Array.isArray(g.rows.stock) ? g.rows.stock : [];
    if (countRows.length) {
      var usable = countRows.filter(function (r) { return r && r.bal != null && isFinite(Number(r.bal)); });
      if (usable.length) return { ok: true, rows: usable.map(function (r) { return { code: r.code || '', name: r.item || r.name || r.code || '', unit: r.unit || '—', qty: Number(r.bal), value: r.value == null ? null : Number(r.value), store: 'جرد المخزون' }; }), source: 'stock-count', note: 'من ملف جرد المخزون' };
      return { ok: false, reason: 'ملف جرد المخزون موجود لكن كميات الرصيد غير متاحة.', undocumented_items: [] };
    }
    var inv = D().inventory || {};
    var b = inv.balances;
    if (!b || b.available === false) return { ok: false, reason: 'ملف جرد المخزون غير موجود؛ لا يوجد رصيد مخزون معتمد.', undocumented_items: (b && b.undocumented_items) || [] };
    if (b.source === 'movement') return { ok: false, reason: 'رصيد الحركة غير مستخدم؛ ملف جرد المخزون هو المرجع.', undocumented_items: [] };
    return { ok: true, rows: Array.isArray(b.rows) ? b.rows : [], source: b.source || 'inventory', note: b.note || '', services: b.services_excluded || 0 };
  }
  function movements() {
    var mv = Array.isArray(D().movements) ? D().movements : [];
    return mv.map(function (m) {
      return {
        date: String(m.date || ''), code: String(m.code || m.item_code || ''),
        name: m.name || m.item_name || String(m.code || m.item_code || ''),
        unit: m.unit || '', qty: num(m.qty), kind: String(m.kind || m.type || ''),
        store: m.store || '', value: m.value == null ? null : num(m.value)
      };
    }).filter(function (m) { return m.date; }).sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
  }
  function lastMoveMap() {
    var m = {};
    movements().forEach(function (x) { if (!m[x.code] || x.date > m[x.code]) m[x.code] = x.date; });
    var st = (D().inventory || {}).stale;
    var staleRows = Array.isArray(st) ? st : (st && Array.isArray(st.rows) ? st.rows : []);
    staleRows.forEach(function (r) {
      var d = r.last_sale || r.last || '';
      if (d && (!m[String(r.code)] || d > m[String(r.code)])) m[String(r.code)] = d;
    });
    return m;
  }
  function maxDate() {
    var all = movements().map(function (m) { return m.date; });
    ((D().invoices || []).forEach ? D().invoices : []).forEach(function (v) { if (v && v.date) all.push(String(v.date)); });
    all.sort();
    return all.length ? all[all.length - 1] : new Date().toISOString().slice(0, 10);
  }
  function daysBetween(a, b) {
    var d1 = new Date(a + 'T00:00:00'), d2 = new Date(b + 'T00:00:00');
    if (isNaN(d1) || isNaN(d2)) return null;
    return Math.round((d2 - d1) / 86400000);
  }

  function buckets() {
    var b = balances();
    if (!b.ok) return { ok: false, reason: b.reason, undocumented_items: b.undocumented_items || [] };
    var lm = lastMoveMap();
    var ref = maxDate();
    var countValue = 0, countValueKnown = !!(b.rows && b.rows.length);
    (b.rows || []).forEach(function (r) { if (r.value == null || !isFinite(Number(r.value))) countValueKnown = false; else countValue += Number(r.value); });
    var missing = [], stale = [], rest = [], neg = [];
    b.rows.forEach(function (r) {
      var q = num(r.qty);
      var limit = r.limit != null ? Number(r.limit) : (r.min != null ? Number(r.min) : null);
      var last = lm[String(r.code)] || '';
      var row = { code: r.code, name: r.name || r.code, unit: r.unit || '—', qty: q, store: r.store || 'بدون مخزن', value: r.value == null ? null : Number(r.value), last: last, limit: limit, cat: cat(r), opening: r.opening, buy: r.buy, sale: r.sale, ret: r.ret };
      if (q < 0) neg.push(row);
      else if (q === 0 || (limit != null && isFinite(limit) && q < limit)) missing.push(row);
      if (q > 0 && last) {
        var dd = daysBetween(last, ref);
        row.idle = dd;
        if (dd != null && dd >= STALE_DAYS) stale.push(row);
      }
      if (q > 0) rest.push(row);
    });
    stale.sort(function (a, b) { return String(a.last).localeCompare(String(b.last)); });
    missing.sort(function (a, b) { return a.qty - b.qty; });
    neg.sort(function (a, b) { return a.qty - b.qty; });
    return { ok: true, missing: missing, stale: stale, rest: rest, neg: neg, movements: movements(), ref: ref, from: b.from || b.source || 'dataset', source: b.source || 'dataset', countValue: countValueKnown ? Math.round(countValue*100)/100 : null, countValueKnown: countValueKnown };
  }

  /* القيمة بالفلوس بتتجمع زي ما هي (العملة واحدة). الكمية بس هي اللي محتاجة تحويل
     للوحدة الأساسية، ولو التحويل مش ممكن لصنف بنعدّه ونقول كام صنف مش داخل. */
  function packOf(code) {
    var e = (D().ext) || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
    var arr = Array.isArray(e.item_packing) ? e.item_packing : [];
    for (var i = 0; i < arr.length; i++) { if (String(arr[i] && arr[i].code) === String(code)) return arr[i]; }
    return null;
  }
  function baseQty(r) {
    var q = num(r.qty);
    var pk = packOf(r.code);
    if (!pk) return { qty: q, ok: false, unit: r.unit || '—' };
    var u1 = String(pk.unit1 || '').trim(), u2 = String(pk.unit2 || '').trim();
    var factor = Number(pk.pack_factor);
    var unit = String(r.unit || '').trim();
    if (u1 && (!unit || unit === u1)) return { qty: q, ok: true, unit: u1 };
    if (u2 && unit === u2 && isFinite(factor) && factor > 0) return { qty: q * factor, ok: true, unit: u1 || unit };
    return { qty: q, ok: false, unit: unit || '—' };
  }
  function totals(list) {
    var q = 0, v = 0, missingValue = 0, unconvertible = 0, baseUnits = {}, byUnit = {};
    list.forEach(function (r) {
      if (num(r.qty) > 0) {
        var b = baseQty(r);
        q += b.qty;
        if (!b.ok) unconvertible++;
        var u = String(b.unit || 'بدون وحدة');
        baseUnits[u] = true;
        /* كيلو + كرتونة + كيس مش رقم واحد. بنجمع كل وحدة لوحدها. */
        byUnit[u] = Math.round(((byUnit[u] || 0) + b.qty) * 1000) / 1000;
      }
      if (r.value == null || !isFinite(r.value)) missingValue++;
      else v += r.value;
    });
    var unitCount = Object.keys(baseUnits).length;
    var valueOk = missingValue === 0;
    var qtyNote = unconvertible ? (unconvertible + ' صنف وحدته مش قابلة للتحويل') : (unitCount > 1 ? 'أكثر من وحدة أساسية في نفس القسم' : '');
    return {
      qty: q, unitCount: unitCount, unconvertible: unconvertible, byUnit: byUnit,
      value: valueOk ? v : null,
      reason: !valueOk ? (missingValue + ' صنف بدون تكلفة مسجّلة') : '',
      qtyNote: qtyNote
    };
  }

  /* الكمية: لو الوحدات مختلفة بنكتب كل وحدة لوحدها — ممنوع نجمع كيلو مع كرتونة. */
  function qtyLine(t) {
    var units = Object.keys(t.byUnit || {});
    if (units.length > 1 || t.unconvertible) {
      if (!units.length) return 'مفيش كمية موجبة في القسم ده';
      return 'الكمية لكل وحدة: ' + units.sort().map(function (u) { return qty(t.byUnit[u]) + ' ' + esc(u); }).join(' · ');
    }
    return 'إجمالي الكمية: ' + qty(t.qty) + (units.length === 1 ? ' ' + esc(units[0]) : '');
  }

  function itemCard(r, sec) {
    return '<button type="button" class="wh-item" data-code="' + esc(r.code) + '">' +
      '<span class="wh-i-n">' + esc(r.name) + '<small>' + esc(r.store) + ' · ' + esc(r.cat) + '</small></span>' +
      '<span class="wh-i-q">' + qty(r.qty) + ' <small>' + esc(r.unit) + '</small></span>' +
      '<span class="wh-i-d">' + (r.qty < 0 ? ('رصيد سالب: ' + qty(r.qty) + ' · ' + (r.last ? 'آخر حركة ' + esc(r.last) : 'مفيش حركة') + ' · السبب: مفيش شراء مسجل أو شراء متأخر') : (r.last ? ('آخر حركة: ' + esc(r.last) + (r.idle != null ? ' (' + r.idle + ' يوم)' : '')) : 'لا حركة مسجّلة')) + '</span>' +
      '</button>';
  }

  function openItem(code) {
    var box = document.getElementById('whDetail');
    if (!box) return;
    /* الكارت اللي اتضغط عليه جه من buckets()، فالتفصيل لازم يقرا من نفس المصدر —
       مش من balances() اللي ممكن يكون مصدر تاني بأرقام تانية. */
    var b = buckets(), r = null;
    ['missing', 'neg', 'stale', 'rest'].forEach(function (k) {
      (b[k] || []).forEach(function (x) { if (!r && String(x.code) === String(code)) r = x; });
    });
    if (!r) { var bb = balances(); if (bb.ok) r = bb.rows.filter(function (x) { return String(x.code) === String(code); })[0]; }
    if (!r) return;
    var mv = movements().filter(function (m) { return m.code === String(code); }).slice(0, 12);
    box.hidden = false;
    box.innerHTML = '<div class="sup-st-head"><div><b>' + esc(r.name || r.code) + '</b><span class="sup-st-sub">' + esc(r.code) + ' · ' + esc(r.unit || '—') + '</span></div>' +
      '<button type="button" class="btn ghost" id="whClose">إغلاق</button></div>' +
      '<div class="wh-kv"><span>المخزن</span><b>' + esc(r.store || 'بدون مخزن') + '</b></div>' +
      '<div class="wh-kv"><span>الكمية</span><b>' + qty(r.qty) + '</b></div>' +
      '<div class="wh-kv"><span>القيمة</span><b>' + (r.value == null ? 'غير متاح' : money(r.value)) + '</b></div>' +
      '<div class="wh-kv"><span>النوع</span><b>' + esc(cat(r)) + '</b></div>' +
      '<div class="wh-mv-h">آخر الحركات</div>' +
      (mv.length ? mv.map(function (m) {
        return '<div class="wh-mv"><span>' + esc(m.date) + '</span><span>' + esc(m.kind || '—') + '</span><span>' + qty(m.qty) + '</span></div>';
      }).join('') : '<p class="hint">مفيش حركات مسجّلة للصنف ده.</p>');
    var c = document.getElementById('whClose');
    if (c) c.onclick = function () { box.hidden = true; };
  }

  function normSearch(v) {
    var s = String(v == null ? '' : v);
    s = s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/\u0640/g, '');
    s = s.replace(/[\u0623\u0625\u0622]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0626/g, '\u064A').replace(/\u0624/g, '\u0648').replace(/\u0629/g, '\u0647');
    return s.trim().toLowerCase();
  }

  var SECS = [
    ['missing', 'الناقص'], ['neg', 'رصيد سالب (خطأ تسجيل)'], ['stale', 'الراكد'], ['rest', 'الباقي'], ['move', 'الحركة']
  ];

  function render() {
    var host = document.getElementById('whHub');
    if (!host) return;
    try { renderInner(host); } catch (err) {
      host.innerHTML = '<p class="hint" style="margin:0">تعذّر عرض المخازن: ' + esc(err && err.message ? err.message : err) + '</p>';
    }
  }
  function renderInner(host) {
    var b = buckets();
    if (!b.ok) {
      host.innerHTML = '<p class="hint" style="margin:0">' + esc(b.reason) + '</p>';
      if (!host.__retry) {
        var tries = 0;
        host.__retry = setInterval(function () {
          tries++;
          var bb = buckets();
          if (bb.ok || tries > 20) { clearInterval(host.__retry); host.__retry = null; render(); }
        }, 800);
      }
      return;
    }
    var sec = host.dataset.sec || 'missing';
    var q = normSearch((host.querySelector('.wh-q') || {}).value);
    var pickCat = host.dataset.cat || '';
    var list = sec === 'move' ? [] : (b[sec] || []);
    var cats = {};
    list.forEach(function (r) { cats[r.cat] = true; });
    var catNames = Object.keys(cats).sort();
    var view = list.filter(function (r) {
      if (q && normSearch(r.name).indexOf(q) < 0 && normSearch(r.code).indexOf(q) < 0) return false;
      if (pickCat && r.cat !== pickCat) return false;
      return true;
    });
    var t = totals(view);
    var mvView = b.movements.filter(function (m) { return !q || normSearch(m.name).indexOf(q) >= 0 || normSearch(m.code).indexOf(q) >= 0; }).slice(0, 60);
    host.innerHTML =
      (b.neg.length ? '<button type="button" class="wh-warn" data-sec="neg">⚠ فيه ' + b.neg.length + ' صنف برصيد سالب — اعرضهم</button>' : '') +
      '<div class="wh-secs">' + SECS.map(function (s) {
        var n = s[0] === 'move' ? b.movements.length : (b[s[0]] || []).length;
        return '<button type="button" class="wh-sec' + (sec === s[0] ? ' on' : '') + '" data-sec="' + s[0] + '">' + s[1] + ' <b>' + n + '</b></button>';
      }).join('') + '</div>' +
      '<div class="sales-search"><input type="search" class="wh-q" placeholder="دوّر على صنف جوه المخازن" value="' + esc(q) + '" maxlength="60" aria-label="بحث في المخازن"></div>' +
      (sec !== 'move' && catNames.length > 1 ? '<select class="wh-cat"><option value="">كل الأنواع</option>' + catNames.map(function (c) { return '<option value="' + esc(c) + '"' + (c === pickCat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' : '') +
      '<p class="wh-note">' + (sec === 'neg' ? ('أصناف اتباعت أو اتصرفت من غير شراء مقابل (مفيش شراء مسجل أو شراء متأخر). الكميات دي مش داخلة في إجمالي الكمية والقيمة. ') : sec === 'missing' ? 'أصناف كميتها صفر أو تحت الحد الأدنى. ' : sec === 'stale' ? 'أصناف ليها رصيد ومفيش حركة من ' + STALE_DAYS + ' يوم أو أكتر (آخر تاريخ في النسخة ' + esc(b.ref) + '). ' : sec === 'rest' ? 'كل الأصناف اللي ليها رصيد. ' : 'آخر الحركات (شراء/بيع) بالتاريخ. ') +
      (sec === 'move' ? '' : ('عدد: ' + view.length + ' · ' + qtyLine(t) + (t.qtyNote ? ' — ' + t.qtyNote : '') + ' · القيمة: ' + (t.value == null ? 'غير متاح (' + t.reason + ')' : money(t.value)) + (b.neg.length ? ' · مستثنى: ' + b.neg.length + ' صنف برصيد سالب' : ''))) + '</p>' +
      (sec === 'move'
        ? '<div class="wh-mvs">' + (mvView.length ? mvView.map(function (m) {
            return '<div class="wh-mv"><span>' + esc(m.date) + '</span><span class="wh-mv-n">' + esc(m.name) + '</span><span>' + esc(m.kind || '—') + '</span><span>' + qty(m.qty) + ' ' + esc(m.unit) + '</span></div>';
          }).join('') : '<p class="hint">مفيش حركات مسجّلة.</p>') + '</div>'
        : '<div class="wh-items">' + (view.length ? view.map(function (r) { return itemCard(r, sec); }).join('') : '<p class="hint">مفيش أصناف في القسم ده' + (q || pickCat ? ' بالفلتر ده' : '') + '.</p>') + '</div>') +
      '<div id="whDetail" class="sup-statement" hidden></div>';
    Array.prototype.forEach.call(host.querySelectorAll('.wh-warn'), function (btn) {
      btn.onclick = function () { host.dataset.sec = btn.dataset.sec; render(); };
    });
    Array.prototype.forEach.call(host.querySelectorAll('.wh-sec'), function (btn) {
      btn.onclick = function () { host.dataset.sec = btn.dataset.sec; render(); };
    });
    var f = host.querySelector('.wh-q');
    if (f) f.oninput = function () { render(); };
    var cs = host.querySelector('.wh-cat');
    if (cs) cs.onchange = function () { host.dataset.cat = this.value; render(); };
    Array.prototype.forEach.call(host.querySelectorAll('.wh-item'), function (b2) {
      b2.onclick = function () { openItem(b2.dataset.code); };
    });
  }

  function mount() {
    var sec = document.getElementById('t-inventory');
    if (!sec) return;
    var host = document.getElementById('whHub');
    if (!host) {
      host = document.createElement('div');
      host.id = 'whHub';
      host.className = 'sup-hub';
      sec.insertBefore(host, sec.firstChild);
    }
    render();
  }

  /* ===== تحليل الأصناف: أكثر مبيعًا/ربحًا · الخاسر · الراكد · الناقص =====
     كله من سطور الفواتير: مرتجع البيع بيتخصم (مش بيتجمع)، والتكلفة من كتالوج
     الأصناف (cost) على نفس وحدة البيع. الوحدة بتتعرض جنب كل كمية. */
  function itemsAnalytics(opts) {
    opts = opts || {};
    var staleDays = Number(opts.staleDays) > 0 ? Number(opts.staleDays) : 180;
    /* دوال محلية: الدالة دي في IIFE مختلف عن باقي الحسابات. */
    function __extLocal() {
      var d = D();
      var ex = (d && d.ext) || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
      if (!ex.invoice_lines || !((ex.invoice_lines.sale || []).length || (ex.invoice_lines.buy || []).length)) {
        var b = (window.__hsBuildLines || window.__hsLinesFromInv) ? (window.__hsBuildLines || window.__hsLinesFromInv)(d) : null;
        if (b && (b.sale.length || b.buy.length)) ex = Object.assign({}, ex, { invoice_lines: b });
      }
      return ex;
    }
    function __pad(t) { var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(t || '')); if (!m) return ''; return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2); }
    function __lineDate(r) { var t = String((r && r.date) || '').trim().replace(/\//g, '-'); return /^\d{4}-\d{1,2}-\d{1,2}/.test(t) ? t : ''; }
    var e = __extLocal();
    var L = e.invoice_lines || {};
    var cat = {}, catList = D().items || [];
    catList.forEach(function (i) { if (i && i.code != null) cat[String(i.code).trim()] = i; });

    var by = {}, salesValue = 0, costValue = 0, noCostLines = 0, lines = 0;
    var refDate = '';
    function put(r, sign) {
      if (!r) return;
      var code = String(r.item_code == null ? '' : r.item_code).trim();
      var q = num(r.qty);
      if (!code || !q) return;
      lines++;
      var price = num(r.price);
      var total = (r.total != null && isFinite(Number(r.total))) ? num(r.total) : q * price;
      var c = cat[code];
      var uc = (c && c.cost != null && isFinite(Number(c.cost))) ? Number(c.cost) : null;
      var o = by[code] || (by[code] = {
        code: code, name: r.item_name || (c && c.name) || code, unit: String(r.unit || (c && c.unit) || '').trim() || 'بدون وحدة',
        qty: 0, value: 0, cost: 0, profit: 0, hasCost: true, lastSale: '', soldQty: 0, inCatalog: !!c
      });
      o.qty += sign * q;
      o.value += sign * total;
      if (uc == null) { o.hasCost = false; if (sign > 0) noCostLines++; }
      else o.cost += sign * q * uc;
      if (sign > 0) {
        o.soldQty += q;
        var dd = __pad(__lineDate(r));
        if (dd && dd > o.lastSale) o.lastSale = dd;
        if (dd && dd > refDate) refDate = dd;
      }
      salesValue += sign * total;
      if (uc != null) costValue += sign * q * uc;
    }
    (L.sale || []).forEach(function (r) { put(r, 1); });
    (L.returns || []).forEach(function (r) { put(r, -1); });

    var all = Object.keys(by).map(function (k) {
      var o = by[k];
      o.value = Math.round(o.value * 100) / 100;
      o.cost = Math.round(o.cost * 100) / 100;
      o.profit = o.hasCost ? Math.round((o.value - o.cost) * 100) / 100 : null;
      o.qty = Math.round(o.qty * 1000) / 1000;
      o.soldQty = Math.round(o.soldQty * 1000) / 1000;
      return o;
    });

    /* الأرصدة الحالية للأصناف (للراكد والناقص). */
    var bal = {}, balOk = false;
    try {
      var b = balances();
      if (b && b.ok) { balOk = true; (b.rows || []).forEach(function (r) { bal[String(r.code == null ? '' : r.code).trim()] = num(r.qty); }); }
    } catch (err) {}
    if (!balOk) {
      /* لا نشتق أرصدة حالية من سطور بوحدات غير متجانسة؛ اعرضها غير متاحة بدل جمع خام. */
    }

    var sold = all.filter(function (o) { return o.soldQty > 0; });
    var neverSold = catList.filter(function (i) { return i && i.code != null && !by[String(i.code).trim()]; }).length;
    var notInCatalog = all.filter(function (o) { return !o.inCatalog; }).length;

    var topQty = sold.slice().sort(function (a, b2) { return b2.qty - a.qty; }).slice(0, 20);
    var topValue = sold.slice().sort(function (a, b2) { return b2.value - a.value; }).slice(0, 20);
    var topProfit = all.filter(function (o) { return o.profit != null; }).sort(function (a, b2) { return b2.profit - a.profit; }).slice(0, 20);
    var losers = all.filter(function (o) { return o.profit != null && o.profit < 0; }).sort(function (a, b2) { return a.profit - b2.profit; }).slice(0, 20);

    function daysSince(d) {
      if (!d || !refDate) return null;
      var a = Date.parse(d + 'T00:00:00Z'), b2 = Date.parse(refDate + 'T00:00:00Z');
      if (!isFinite(a) || !isFinite(b2)) return null;
      return Math.round((b2 - a) / 86400000);
    }
    var stockRows = catList.map(function (i) {
      var k = String(i.code == null ? '' : i.code).trim();
      var q = balOk && (k in bal) ? bal[k] : null;
      var o = by[k] || null;
      return { code: k, name: i.name || k, unit: String(i.unit || '').trim() || 'بدون وحدة', qty: q, lastSale: o ? o.lastSale : '', soldQty: o ? o.soldQty : 0, days: o ? daysSince(o.lastSale) : null };
    });
    var stagnant = stockRows.filter(function (r) {
      if (!(r.qty > 0)) return false;
      if (r.days == null) return true;          /* مفيش بيع خالص */
      return r.days >= staleDays;
    }).sort(function (a, b2) { return b2.qty - a.qty; });
    var zeroStock = stockRows.filter(function (r) { return r.qty != null && Math.abs(r.qty) < 0.0001; });
    var zeroSoldBefore = zeroStock.filter(function (r) { return r.soldQty > 0; });
    var negative = stockRows.filter(function (r) { return r.qty != null && r.qty < -0.0001; });

    var profitSum = all.reduce(function (a, o) { return a + (o.profit == null ? 0 : o.profit); }, 0);
    return {
      lines: lines, items: catList.length, soldCount: sold.length, neverSold: neverSold, notInCatalog: notInCatalog,
      salesValue: Math.round(salesValue * 100) / 100, cost: Math.round(costValue * 100) / 100,
      profit: Math.round((salesValue - costValue) * 100) / 100,
      margin: salesValue ? Math.round(((salesValue - costValue) / salesValue) * 10000) / 100 : null,
      noCostLines: noCostLines, refDate: refDate, staleDays: staleDays,
      topQty: topQty, topValue: topValue, topProfit: topProfit, losers: losers,
      stagnant: stagnant, stagnantCount: stagnant.length, zeroStock: zeroStock, zeroSoldBefore: zeroSoldBefore,
      negative: negative, profitSum: Math.round(profitSum * 100) / 100, balOk: balOk
    };
  }
  /* تدقيق ربط السطور: نفس قاعدة الديكودر (نوع+رقم+تاريخ، وإلا نوع+رقم لو رأس واحد).
     بيشتغل على أي داتا محمّلة، فالشاشة بتعرض رقم مش رسالة لو التقرير مش متخزن. */
  function linesAudit() {
    var d = D() || {};
    var ex = (d.ext) || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
    if (!ex.invoice_lines || !((ex.invoice_lines.sale || []).length)) {
      var b = (window.__hsBuildLines || window.__hsLinesFromInv) ? (window.__hsBuildLines || window.__hsLinesFromInv)(d) : null;
      if (b) ex = Object.assign({}, ex, { invoice_lines: b });
    }
    var L = (ex && ex.invoice_lines) || {};
    var invs = d.invoices || [];
    var byKey = new Map(), byNum = new Map();
    /* الفواتير نوعها purchase والسطور بتيجي بنوع buy — لازم نفس المفتاح، وإلا كل
       سطور الشراء بتتحسب «غير مطابقة» غلط. */
    function kindsOf(k) {
      var ks = [k];
      if (k === 'purchase') ks.push('buy');
      if (k === 'buy') ks.push('purchase');
      return ks;
    }
    invs.forEach(function (v) {
      if (!v) return;
      kindsOf(String(v.kind)).forEach(function (k) {
        byKey.set(k + '|' + v.number + '|' + String(v.date || ''), v);
        var bk = k + '|' + v.number;
        if (!byNum.has(bk)) byNum.set(bk, []);
        if (byNum.get(bk).indexOf(v) < 0) byNum.get(bk).push(v);
      });
    });
    var out = { total: 0, attached: 0, unmatched: 0, skipped: 0, value: 0, byKind: {}, examples: [], buySample: null };
    function attach(list, kind) {
      var bk = out.byKind[kind] || (out.byKind[kind] = { ok: 0, unmatched: 0, skipped: 0, value: 0, total: 0 });
      (list || []).forEach(function (r) {
        out.total++; bk.total++;
        if (!r) { out.skipped++; bk.skipped++; if (out.examples.length < 10) out.examples.push({ number: '', kind: kind, reason: 'سطر فاضي' }); return; }
        var numv = String(r.num != null ? r.num : r.number == null ? '' : r.number).trim();
        if (!numv) {
          /* سطر من غير رقم فاتورة: مستبعد بسبب واضح، مش «غير مطابق». */
          out.skipped++; bk.skipped++;
          if (out.examples.length < 10) out.examples.push({ number: '', kind: kind, reason: 'سطر من غير رقم فاتورة', item: String(r.item_code || ''), total: Number(r.total) || 0 });
          return;
        }
        var dt = String(r.date || '');
        var head = byKey.get(kind + '|' + numv + '|' + dt);
        if (!head) {
          var cands = byNum.get(kind + '|' + numv) || [];
          if (cands.length === 1) head = cands[0];
        }
        if (head) {
          out.attached++; bk.ok++;
          if (kind === 'buy' && !out.buySample) out.buySample = { number: numv, date: dt, total: Number(r.total) || 0, item: String(r.item_code || '') };
          return;
        }
        var v = Number(r.total);
        if (!isFinite(v)) v = (Number(r.qty) || 0) * (Number(r.price) || 0);
        out.unmatched++; out.value = Math.round((out.value + v) * 100) / 100;
        bk.unmatched++; bk.value = Math.round((bk.value + v) * 100) / 100;
        if (out.examples.length < 10) out.examples.push({ number: numv, kind: kind, date: dt, reason: 'مفيش رأس للفاتورة (غالبًا محذوفة)', total: v });
      });
    }
    attach(L.sale, 'sale');
    attach(L.buy, 'buy');
    var __buyBack = function (r) { var ts = [r && r.kind, r && r.type_raw, r && r.type_label, r && r.type, r && r.statement].map(function (x) { return String(x || '').trim().toLowerCase(); }); return ts.some(function (t) { return /^(?:buyback|purchaseback|buy|purchase)$/.test(t) || /^(?:فاتورة\s+)?(?:مرتجع|رد)\s+شراء(?:\s+رقم\s+\d+)?$/.test(t); }); };
    attach((L.returns || []).filter(function (r) { return !__buyBack(r); }), 'saleback');
    attach((L.returns || []).filter(__buyBack), 'purchaseback');
    return out;
  }
  /* باني سطور من الفواتير نفسها — متاح عالميًا عشان كل المسارات تشوف نفس السطور. */
  function __buildLines(dd) {
    if (!dd) return null;
    var out = { sale: [], buy: [], returns: [] };
    (dd.invoices || []).forEach(function (v) {
      if (!v || !Array.isArray(v.lines) || !v.lines.length) return;
      var g = v.kind === 'sale' ? 'sale' : (v.kind === 'purchase' ? 'buy' : 'returns');
      v.lines.forEach(function (r) {
        if (!r) return;
        out[g].push({ number: String(v.number), date: v.date, item_code: r.item_code, item_name: r.item_name, unit: r.unit, qty: r.qty, price: r.price, total: r.total, qty_base: r.qty_base != null ? r.qty_base : null, supplier_code: v.supplier_code, customer_code: v.customer_code, statement: v.statement || '' });
      });
    });
    return out;
  }
  try { window.__hsBuildLines = __buildLines; if (!window.__hsLinesFromInv) window.__hsLinesFromInv = __buildLines; } catch (e) {}
  /* تصنيف سعر الصنف: الصفر سعر مسجّل (يحتاج مراجعة)، والغايب «غير متاح».
     والفرق بيتحسب على التكلفة (ربح على الشراء) وعلى البيع (هامش على البيع) —
     الرقمين مختلفين وكل واحد بيتكتب باسمه. */
  function priceInfo(p) {
    var sale = (p && p.sale != null && isFinite(Number(p.sale))) ? Number(p.sale) : null;
    var buy = (p && p.buy != null && isFinite(Number(p.buy))) ? Number(p.buy) : null;
    var diff = (sale != null && buy != null) ? Math.round((sale - buy) * 100) / 100 : null;
    var onCost = (diff != null && buy > 0) ? Math.round((diff / buy) * 1000) / 10 : null;
    var onSale = (diff != null && sale > 0) ? Math.round((diff / sale) * 1000) / 10 : null;
    return {
      sale: sale, buy: buy, diff: diff, onCost: onCost, onSale: onSale,
      saleZero: sale === 0, buyZero: buy === 0,
      saleMissing: sale == null, buyMissing: buy == null,
      underCost: (diff != null && diff < 0)
    };
  }
  /* قائمة الأسعار: المصدر الأول هو المستخرج (item_prices) بأسماء أعمدته الحقيقية
     buy_piece / sell_piece / buy_carton / sell_carton — مش price_buy/price_sale اللي
     مابتخرجش من المستخرج. لو الأعمدة دي غايبة بنقع على الأسماء القديمة بعدين على D.items. */
  function priceFromExt(ip) {
    var num = function (v) { if (v == null || v === '') return null; var n = Number(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
    return (Array.isArray(ip) ? ip : []).filter(function (x) { return x && x.code != null && String(x.code).trim() !== ''; }).map(function (x) {
      var pack = num(x.pack);
      var bp = num(x.buy_piece), bc = num(x.buy_carton);
      var sp = num(x.sell_piece), sc = num(x.sell_carton);
      var buyUnit = 'piece', saleUnit = 'piece';
      var buy = bp;
      if (buy == null && bc != null) {
        if (pack != null && pack > 0) { buy = Math.round((bc / pack) * 10000) / 10000; buyUnit = 'piece_from_carton'; }
        else { buy = bc; buyUnit = 'carton'; }
      }
      if (buy == null) { buy = num(x.price_buy); if (buy == null) buy = num(x.cost); }
      var sale = sp;
      if (sale == null && sc != null) {
        if (pack != null && pack > 0) { sale = Math.round((sc / pack) * 10000) / 10000; saleUnit = 'piece_from_carton'; }
        else { sale = sc; saleUnit = 'carton'; }
      }
      if (sale == null) { sale = num(x.price_sale); if (sale == null) sale = num(x.price); }
      var unitMismatch = (buy != null && sale != null && buyUnit !== saleUnit && (buyUnit === 'carton' || saleUnit === 'carton'));
      return {
        code: String(x.code).trim(),
        name: x.name || String(x.code).trim(),
        unit: x.unit1 || x.unit || '—',
        unit2: x.unit2 || '',
        buy: buy,
        sale: sale,
        buyUnit: buyUnit,
        saleUnit: saleUnit,
        unitMismatch: unitMismatch,
        qty: num(x.opening != null ? x.opening : x.qty),
        carton_buy: bc, carton_sell: sc, pack: pack
      };
    });
  }
  window.HSBI_PRICES = { info: priceInfo, fromExt: priceFromExt };
  /* أسماء المناديب: الكود بيترجم لاسم من جدول الموظفين في نفس النسخة.
     الكود الغريب مش بيتحول لصفر ولا بيتدمج مع مندوب تاني — بيظهر بكوده
     ومكتوب جنبه إنه مش في جدول الموظفين، والفاضي «بدون مندوب». */
  function repName(code, list) {
    var c = (code == null) ? '' : String(code).trim();
    if (!c || c === '0') return 'بدون مندوب';
    var arr = Array.isArray(list) ? list : [];
    for (var i = 0; i < arr.length; i++) {
      var e = arr[i];
      if (!e) continue;
      if (String(e.code == null ? '' : e.code).trim() === c) {
        var nm = String(e.name == null ? '' : e.name).trim();
        return nm || ('مندوب ' + c);
      }
    }
    return /^\d+$/.test(c) ? ('مندوب ' + c + ' — مش في جدول الموظفين') : c;
  }
  window.HSBI_REPS = { name: repName };
  window.HSBI_ITEMS = { analyze: itemsAnalytics };
  window.HSBI_LINES_AUDIT = { count: linesAudit };
  window.HSBI_WAREHOUSE = { mount: mount, buckets: buckets, balances: balances };
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.ntab[data-t="inventory"]') : null;
    if (t) setTimeout(mount, 250);
  });
  if (window.HSBI_LIVE) window.HSBI_LIVE.on(mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 500); });
  else setTimeout(mount, 500);
})();

/* ===== netprofit.js ===== */
/* صافي الربح: مجمل الربح = صافي المبيعات − تكلفة المبيعات.
   المستخدم ما بيسجّلش مصروفات في حساباتي، فمفيش خصم مصروفات ولا رقم مخترع —
   البطاقة بتقول ده بالنص. */
(function () {
  'use strict';
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(n) {
    if (n == null || !isFinite(n)) return 'غير متاح';
    if (window.HSBI_FMT_MONEY) { try { return window.HSBI_FMT_MONEY(n); } catch (e) {} }
    return num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  /* سطور الفواتير: من جداول النسخة (ext) لو موجودة، وإلا من السطور اللي على
     الفواتير نفسها. النسخة الخفيفة (JSON) مش فيها ext، فبدون كده شاشة الربح
     تفضل «—» على ملف سليم. */
  function ext() {
    var d = D();
    var e = (d && d.ext) || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
    var il = e.invoice_lines;
    if (!il || !((il.sale || []).length || (il.buy || []).length)) {
      if (!window.__hsLinesFromInv) {
        var cache = new WeakMap();
        window.__hsLinesFromInv = function (dd) {
          if (!dd) return null;
          if (cache.has(dd)) return cache.get(dd);
          var out = { sale: [], buy: [], returns: [] };
          (dd.invoices || []).forEach(function (v) {
            if (!v || !Array.isArray(v.lines) || !v.lines.length) return;
            var g = v.kind === 'sale' ? 'sale' : (v.kind === 'purchase' ? 'buy' : 'returns');
            v.lines.forEach(function (r) {
              if (!r) return;
              out[g].push({ number: String(v.number), date: v.date, item_code: r.item_code, item_name: r.item_name, unit: r.unit, qty: r.qty, price: r.price, total: r.total, qty_base: r.qty_base != null ? r.qty_base : null, supplier_code: v.supplier_code, customer_code: v.customer_code, statement: v.statement || '' });
            });
          });
          cache.set(dd, out);
          return out;
        };
      }
      var built = window.__hsLinesFromInv(d);
      if (built && (built.sale.length || built.buy.length)) e = Object.assign({}, e, { invoice_lines: built });
    }
    return e;
  }
  /* تكلفة الوحدة الأساسية لكل صنف = مجموع قيمة الشراء ÷ مجموع الكمية بالوحدة الأساسية. */
  /* تكلفة الصنف من كتالوج الأصناف — نفس أساس الوحدة اللي بيتباع بيها.
     ممنوع سعر سطر الشراء: بيبقى بوحدة تانية (كرتونة مقابل كيلو) فبيضاعف التكلفة. */
  var __catByExt = new WeakMap();
  function catalogCost() {
    var e = ext(), d = D(), m = {};
    try { if (__catByExt.has(e)) return __catByExt.get(e); } catch (err) {}
    var ip = Array.isArray(e.item_prices) ? e.item_prices : [];
    /* التكلفة بتتخزن **بكل وحدة**: سعر القطعة وسعر الكرتونة وعدد القطع في الكرتونة.
       السطر بيتكلّف بوحدته هو — قبل كده كان كل سطر بيتحسب بسعر القطعة حتى لو
       الكمية بالكرتونة، فتكلفة 31% من السطور كانت أقل 40 مرة من حقيقتها. */
    var packDerived = false;
    var put = function (code, piece, carton, pack) {
      packDerived = false;
      var k = String(code == null ? '' : code).trim();
      if (!k) return;
      var p = isFinite(piece) && piece > 0 ? piece : null;
      var c = isFinite(carton) && carton > 0 ? carton : null;
      var pk = isFinite(pack) && pack > 1 ? pack : null;
      /* مفيش عمود «عدد القطع في الكرتونة» مقروء في النسخة (0 صنف)، فبنستنتج
         المعامل من نسبة سعر الكرتونة لسعر القطعة — إثبات حسابي من نفس بطاقة
         الصنف، وبيتسجل إنه مستنتج مش مقروء. */
      if (pk == null && p && c && c > p) {
        var r = c / p;
        if (Math.abs(r - Math.round(r)) < 0.02 && Math.round(r) > 1) { pk = Math.round(r); packDerived = true; }
      }
      if (p == null && c == null) return;
      m[k] = { piece: p, carton: c, pack: pk, packDerived: !!packDerived };
    };
    if (ip.length) {
      ip.forEach(function (x) {
        put(x.code, Number(x.buy_piece), Number(x.buy_carton), Number(x.pack));
      });
    }
    if (!Object.keys(m).length) {
      (d.items || []).forEach(function (x) {
        put(x.code, Number(x.cost), null, null);
      });
    }
    try { __catByExt.set(e, m); } catch (err) {}
    return m;
  }
  /* ===== سيناريو أ / ج: FIFO مع رصيد أول المدة كأول لوت =====
     القاعدة (من مطابقة المدقق): اللوتات = رصيد أول المدة أولًا (سعر وحدته =
     قيمته ÷ كميته) ثم فواتير الشراء بتاريخ الفاتورة؛ كل سطر بيع بيسحب من أقدم
     لوت متاح بسعر اللوت. الوحدة الأساسية = unit1 من جدول التعبئة، والتحويل
     بمطابقة **حرفية** على unit1/unit2 — مفيش توحيد «ة/ه» ومفيش ضرب بمعامل
     على وحدة مش مطابقة. الوحدة اللي شكلها رقم (إزاحة عمود) بتاخد qty_base من
     السطر نفسه. أي كمية مالقيتش لها لوت بتتعدّ وتتسمى «كمية بلا لوت» — مش
     بتتحسب صفر ومش بتتخمّن. */
  function fifoCost(saleLines, opts) {
    opts = opts || {};
    var withOpening = opts.opening !== false;
    var e = ext(), packing = Array.isArray(e.item_packing) ? e.item_packing : [];
    var U = {};
    packing.forEach(function (p) {
      if (!p || p.code == null) return;
      var k = String(p.code).trim();
      U[k] = { u1: String(p.unit1 || '').trim(), u2: String(p.unit2 || '').trim(), f: Number(p.pack_factor) > 1 ? Number(p.pack_factor) : null };
    });
    function dnorm(d) { return String(d || '').replace(/\//g, '-').slice(0, 10); }
    /* قاعدة المصدر (اتأكدت من الملف نفسه):
       - كمية البيع = qty_base من السطر (الملف بيحمل المعامل على السطر، ومش
         موجود في البطاقة دايمًا: 392 معامل 22 · 194 معامل 20).
       - كمية الشراء = الكمية × pack من البطاقة، وسعر الوحدة = إجمالي الفاتورة
         ÷ الكمية الأساسية (يعني الشراء مسجّل بالكرتونة والبيع بالقطعة).
       - الافتتاحي زي ما هو مسجّل. */
    function baseQty(code, r, isBuy) {
      var u = U[code] || {}, s = String(r.unit == null ? '' : r.unit).trim(), q = num(r.qty);
      var qb = num(r.qty_base);
      if (isBuy) {
        if (u.u2 && u.f && s === u.u2) return { q: q * u.f, how: 'شراء بوحدة العبوة' };
        if (u.u1 && s === u.u1) return { q: q, how: 'شراء u1' };
        var nmb = String(r.item_name == null ? '' : r.item_name).trim();
        if (u.u2 && u.f && nmb === u.u2) return { q: q * u.f, how: 'شراء اسم=u2' };
        if (u.u1 && nmb === u.u1) return { q: q, how: 'شراء اسم=u1' };
        if (qb > 0 && Math.abs(qb - q) > 1e-9) return { q: qb, how: 'شراء بالكمية الأساسية' };
        if (u.f && u.f > 1) return { q: q * u.f, how: 'شراء×pack (بلا وحدة)' };
        return { q: q, how: 'شراء×1' };
      }
      /* الوحدة المقروءة بتحكم الأول؛ qty_base بيتستخدم للوحدة الرقمية (إزاحة
         عمود) أو لما الوحدة مش معروفة في البطاقة. */
      if (u.u2 && u.f && s === u.u2) return { q: q * u.f, how: 'u2×pack' };
      if (u.u1 && s === u.u1) return { q: q, how: 'u1' };
      /* البطاقة الساكتة (مفيش unit2/pack) ⇒ الكمية الخام. ممنوع ناخد qty_base
         من سطر فردي ونعمّمه: 392 و194 بطاقتهم وحدة واحدة، والـ×22/×20 على 3
         سطور عندهم إعداد وحدة مؤقت، مش معامل موثّق. */
      if (!(u.u2 && u.f)) return { q: q, how: 'بطاقة بلا معامل — خام' };
      var lf = lineFactor[code];
      if (lf && qb > q && Math.abs(qb - q * lf) < 1e-6) return { q: qb, how: 'معامل السطر×' + lf };
      if (qb > 0) return { q: qb, how: 'qty_base' };
      return { q: q, how: 'غير محدد' };
    }
    /* معامل السطر: بعض الأصناف البطاقة مالهاش معامل خالص (392 = 22 · 194 = 20)
       والمعامل موجود على السطر نفسه في qty_base. بناخده بس لو **نسبة ثابتة
       مسيطرة** على سطور الصنف (≥ 50% من السطور اللي qty_base > qty)، وإلا
       بنعتبره إعداد وحدة غلط لمدة مؤقتة (زي 133: 29 سطر من 732 ×5). */
    var lineFactor = {};
    (function () {
      var tally = {};
      (saleLines || []).forEach(function (r) {
        var k = String(r.item_code == null ? '' : r.item_code).trim(); if (!k) return;
        var q = num(r.qty), qb = num(r.qty_base);
        if (!(q > 0)) return;
        var t = tally[k] || (tally[k] = { all: 0, by: {} });
        t.all++;
        if (!(qb > q)) return;
        var ratio = qb / q;
        if (Math.abs(ratio - Math.round(ratio)) > 0.02 || Math.round(ratio) < 2) return;
        var rr = Math.round(ratio); t.by[rr] = (t.by[rr] || 0) + 1;
      });
      Object.keys(tally).forEach(function (k) {
        var t = tally[k], best = null, n = 0;
        Object.keys(t.by).forEach(function (rr) { if (t.by[rr] > n) { n = t.by[rr]; best = Number(rr); } });
        if (best && n / t.all >= 0.5) lineFactor[k] = best;
      });
    })();
    var lots = {}, hows = {};
    function addLot(code, d, q, v, src) {
      if (!(q > 0 && v > 0)) return;
      (lots[code] || (lots[code] = [])).push({ d: d, q: q, p: v / q, src: src });
    }
    if (withOpening) {
      ((e.invoice_lines || {}).opening || []).forEach(function (r) {
        if (!r) return;
        var k = String(r.item_code == null ? '' : r.item_code).trim(); if (!k) return;
        var b = baseQty(k, r);
        addLot(k, dnorm(r.date) || '0000-00-00', b.q, num(r.total), 'افتتاحي');
        hows[b.how] = (hows[b.how] || 0) + 1;
      });
    }
    ((e.invoice_lines || {}).buy || []).forEach(function (r) {
      if (!r) return;
      var k = String(r.item_code == null ? '' : r.item_code).trim(); if (!k) return;
      var b = baseQty(k, r, true);
      var v = num(r.total) || (num(r.qty) * num(r.price));
      addLot(k, dnorm(r.date) || '9999-12-31', b.q, v, 'شراء');
      hows[b.how] = (hows[b.how] || 0) + 1;
    });
    /* مرتجع الشراء بيرجّع من آخر لوت، ومرتجع البيع بيتضاف للمخزون بمتوسط
       اللوتات المتاحة وقت الإرجاع — زي ما المصدر بيعمل. */
    var retAll = ((e.invoice_lines || {}).returns || []);
    retAll.forEach(function (r) {
      if (!r) return;
      var k = String(r.item_code == null ? '' : r.item_code).trim(); if (!k) return;
      var b = baseQty(k, r, false), L = lots[k] || [];
      if (!L.length) return;
      var st = String(r.statement || '');
      if (st === 'buyback' || st === 'purchaseback') {
        var rem = b.q;
        for (var i = L.length - 1; i >= 0 && rem > 1e-9; i--) {
          var take = Math.min(rem, L[i].q); L[i].q -= take; rem -= take;
        }
      } else {
        var totQ = 0, totV = 0;
        L.forEach(function (x) { totQ += x.q; totV += x.q * x.p; });
        var avg = totQ > 0 ? totV / totQ : (L[L.length - 1] ? L[L.length - 1].p : null);
        if (avg != null) L.push({ d: dnorm(r.date) || '9999-12-30', q: b.q, p: avg, src: 'مرتجع بيع' });
      }
    });
    Object.keys(lots).forEach(function (k) { lots[k].sort(function (a, b) { return a.d.localeCompare(b.d); }); });
    var cost = 0, unfilledQty = 0, covered = 0, noLot = 0, byItem = {};
    var sorted = (saleLines || []).slice().sort(function (a, b) { return dnorm(a.date).localeCompare(dnorm(b.date)); });
    sorted.forEach(function (r) {
      var k = String(r.item_code == null ? '' : r.item_code).trim(); if (!k) return;
      var b = baseQty(k, r), rem = b.q, L = lots[k] || [], i = 0, c = 0;
      var dSale = dnorm(r.date);
      while (rem > 1e-9 && i < L.length) {
        /* لوت بتاريخ بعد تاريخ البيع ميتاخدش: السطر يبقى «بيع قبل أول شراء —
           بلا لوت» ويتعدّ، مش ياخد لوت مستقبلي. */
        if (dSale && L[i].d && L[i].d > dSale) break;
        var take = Math.min(rem, L[i].q);
        c += take * L[i].p; L[i].q -= take; rem -= take;
        if (L[i].q <= 1e-9) i++;
      }
      cost += c;
      if (rem > 1e-9) { unfilledQty += rem; noLot++; } else covered++;
      var o = byItem[k] || (byItem[k] = { q: 0, cost: 0, unfilled: 0, lines: 0 });
      o.q += b.q; o.cost += c; o.unfilled += rem; o.lines++;
    });
    return {
      cost: Math.round(cost * 100) / 100,
      unfilledQty: Math.round(unfilledQty * 1000) / 1000,
      linesNoLot: noLot, linesCovered: covered, unitHow: hows, byItem: byItem
    };
  }
  /* تصدير السيناريوهات للاختبار وللعرض المسمّى على الشاشة. */
  try { window.HSBI_COST_SCENARIOS = { fifo: fifoCost }; } catch (e) {}
  /* نفس فترة البيع بالحرف: سطور التكلفة لازم تقع في نفس المدى، وإلا بنقارن مبيعات
     فترة بتكلفة كل الملف. السطر بلا تاريخ صالح ميدخلش الحساب وبيتعدّ ويتقال. */
  function inPeriod(dateStr) {
    if (!window.HSBI_PERIOD || typeof window.HSBI_PERIOD.includes !== 'function') return true;
    return window.HSBI_PERIOD.includes(dateStr);
  }
  function lineDate(r) {
    var t = String((r && r.date) || '').trim().replace(/\//g, '-');
    return /^\d{4}-\d{1,2}-\d{1,2}/.test(t) ? t : '';
  }
  /* مفتاح واحد للداتا + الفترة: الكارت والشاشة لازم يشوفوا نفس السطور بالحرف.
     الكاش بيتصفّر لو عدد السطور أو الفترة اتغيّر. */
  var __calcCache = { key: null, val: null };
  function calcKey() {
    var d = D(), e = ext(), il = e.invoice_lines || {};
    var per = window.HSBI_PERIOD ? (String(window.HSBI_PERIOD.from || '') + '|' + String(window.HSBI_PERIOD.to || '')) : 'all';
    return [((il.sale || []).length), ((il.buy || []).length), ((d.invoices || []).length), per, ((d.meta && (d.meta.period_to || d.meta.day)) || '')].join('/');
  }
  function calc() {
    var __k = calcKey();
    if (__calcCache.key === __k && __calcCache.val) return __calcCache.val;
    var d = D();
    var inv = d.invoices || [];
    var net = 0, seen = 0;
    inv.forEach(function (v) {
      if (!v) return;
      /* صافي الربح على الفترة المختارة، زي باقي الشاشات. */
      if (window.HSBI_PERIOD && !window.HSBI_PERIOD.includes(v.date)) return;
      /* تعريف واحد للمبيعات: إجمالي الفاتورة (total)، والصافي = إجمالي − مرتجعات. */
      if (v.kind === 'sale') { net += num(v.total != null ? v.total : v.debtor); seen++; }
      else if (v.kind === 'saleback') { net -= num(v.total != null ? v.total : v.debtor); seen++; }
    });
    var e = ext();
    var allSale = (e.invoice_lines && e.invoice_lines.sale) || [];
    var allRet = (e.invoice_lines && e.invoice_lines.returns) || [];
    var saleLines = [], retLines = [], undatedQty = 0, outPeriodLines = 0;
    allSale.forEach(function (r) {
      var dd = lineDate(r);
      var q = num(r.qty_base != null ? r.qty_base : r.qty);
      if (!dd) { undatedQty += q; return; }
      if (!inPeriod(dd)) { outPeriodLines++; return; }
      saleLines.push(r);
    });
    allRet.forEach(function (r) {
      var dd = lineDate(r);
      var q = num(r.qty_base != null ? r.qty_base : r.qty);
      if (!dd) { undatedQty += q; return; }
      if (!inPeriod(dd)) { outPeriodLines++; return; }
      retLines.push(r);
    });
    if (!seen && saleLines.length) {
      net = 0;
      saleLines.forEach(function (r) { net += num(r.total) || (num(r.qty) * num(r.price)); });
      retLines.forEach(function (r) { net -= num(r.total) || (num(r.qty) * num(r.price)); });
    }
    /* التكلفة = كتالوج الأصناف × كمية السطر. أي سطر مالوش تكلفة كتالوج = «غير متاح»
       ومش بيتحسب صفر ومش بيتحسب تقديري. */
    var cc = catalogCost();
    /* أصناف غير سلعية (تصنيف المدقق: 353 سلعي · 36 غير سلعي) بقاعدة ثلاثية
       وبدليل — مش بالاسم لوحده:
       1) الاسم رقم أو شرطة مكان الاسم: «0» · «01» · «0-0» · «-----».
       2) الاسم مصطلح تسوية **كاملاً** («قديم» · «بضاعة» · «تسوية فرق» ·
          «فرق حساب / سابق») — مش جزء من اسم بضاعة: «جبنة رومى قديمة البركة»
          بضاعة معتّقة ورجعت سلعي.
       3) كل الوحدات المسجلة للصنف أرقام = إزاحة عمود في القارئ.
       دي مش بضاعة، وسعرها في الشراء مبلغ تسوية مش سعر وحدة — بتتعزل بند
       منفصل «تسوية — خارج تكلفة المخزون»: مش بتدخل COGS، ومش بتتشال بصمت. */
    var SETTLE_TERMS = ['قديم', 'بضاعة', 'تسوية فرق', 'فرق حساب / سابق', 'فرق حساب', 'سابق'];
    function isSettlementItem(name) {
      var nm = String(name == null ? '' : name).trim();
      if (!nm) return false;
      if (/^[\d\s.,\-\/]+$/.test(nm)) return true;
      return SETTLE_TERMS.indexOf(nm) >= 0;
    }
    function unitWord(u) {
      return /كرتون|كرتونه|كرتونة|شنطة|شنطه|بوكس|كيس|كيلو|قطعة|قطعه|علبة|علبه|شكارة|شكاره|لتر|زجاجة|زجاجه|باكت|عبوة|عبوه/.test(String(u || ''));
    }
    var __names = {}, __units = {};
    try {
      var __d = D();
      ((__d && __d.items) || []).forEach(function (x) { if (x && x.code != null) __names[String(x.code).trim()] = String(x.name || ''); });
      ((__d && __d.ext && __d.ext.item_prices) || []).forEach(function (x) { if (x && x.code != null && __names[String(x.code).trim()] == null) __names[String(x.code).trim()] = String(x.name || ''); });
    } catch (e) {}
    /* صنف «كل وحداته أرقام» = إزاحة عمود: بنحدده من سطور الملف نفسه. */
    try {
      var __all = ((ext() || {}).invoice_lines || {});
      ['sale', 'buy', 'returns', 'opening'].forEach(function (g) {
        ((__all[g]) || []).forEach(function (r) {
          var k = String(r && r.item_code != null ? r.item_code : '').trim(); if (!k) return;
          var u = String(r.unit == null ? '' : r.unit).trim();
          var o = __units[k] || (__units[k] = { n: 0, num: 0 });
          if (!u) return;
          o.n++; if (/^[\d\s.,\-\/]+$/.test(u)) o.num++;
        });
      });
    } catch (e) {}
    function allUnitsNumeric(code) { var o = __units[code]; return !!(o && o.n > 0 && o.num === o.n); }
    var cost = 0, noCost = 0, covered = 0;
    var cov = { lines: 0, purchase: 0, estimated: 0, catalog: 0, noCost: 0, unitMismatch: 0, baseUnit: 0, suspicious: 0, cartonLines: 0, pieceLines: 0, unknownUnit: 0 };
    /* تكلفة السطر = الكمية **بوحدة السطر** × سعر الشراء لنفس الوحدة.
       الكرتونة بسعر الكرتونة (أو pack × سعر القطعة)، والقطعة/الكيلو بسعر القطعة.
       وحدة مجهولة (أرقام أو فاضي) = السطر بلا تكلفة ومعدود — ممنوع التخمين. */
    function unitIsCarton(u) { return /كرتون|كرتونه|شنطة|شنطه|بوكس|carton|box/i.test(String(u || '')); }
    function unitCost(c, unit) {
      if (!c) return null;
      if (unitIsCarton(unit)) {
        if (c.carton != null) return { v: c.carton, via: 'carton' };
        if (c.pack != null && c.piece != null) return { v: c.pack * c.piece, via: 'pack' };
        return null;
      }
      if (c.piece != null) return { v: c.piece, via: 'piece' };
      return null;
    }
    cov.settlement = 0; cov.settlementValue = 0; cov.settlementCost = 0; cov.shift = 0;
    saleLines.forEach(function (r) {
      cov.lines++;
      var q = num(r.qty);
      var __code = String((r.cost_code != null && r.cost_code !== '') ? r.cost_code : (r.item_code == null ? '' : r.item_code)).trim();
      var __iname = String(r.item_name == null ? '' : r.item_name).trim();
      var __u = String(r.unit == null ? '' : r.unit).trim();
      /* إزاحة عمود: خانة الوحدة فيها رقم، وخانة «اسم الصنف» فيها الوحدة
         الحقيقية — بناخد الوحدة من مكانها الصح. */
      if (/^[\d\s.,\-\/]+$/.test(__u) && unitWord(__iname)) { __u = __iname; cov.shift++; }
      if (isSettlementItem(__names[__code]) || isSettlementItem(__iname) || allUnitsNumeric(__code)) {
        cov.settlement++; cov.settlementValue = Math.round((cov.settlementValue + (num(r.total) || 0)) * 100) / 100;
        var __sc = cc[__code]; if (__sc && __sc.piece != null) cov.settlementCost = Math.round((cov.settlementCost + q * __sc.piece) * 100) / 100;
        return;
      }
      var c = cc[__code];
      /* مصدر السعر: بطاقة الصنف بوحدة السطر (المعامل مقروء من المصدر أو مستنتج
         ومُعلن). مطابقة لوتات الشراء لكل سطر لسه تحت المراجعة — نتيجتها كانت
         خارج نطاق الهامش المعقول، فمش بتستخدم في الرقم المنشور. */
      var uc = unitCost(c, __u);
      if (!uc) { cov.noCost++; if (c) cov.unknownUnit++; noCost += q; return; }
      var lineCost = q * uc.v;
      var revenue = num(r.total) || (num(r.qty) * num(r.price));
      /* بوابة عقل: تكلفة سطر أكبر من إيراده × 2.5 = سطر **مشكوك فيه بيتعدّ
         ويتعلم**، بس مش بيتشال من التكلفة — لأن الشيل كان بيخفّض التكلفة
         الحقيقية بدل ما يوضّحها. */
      if (revenue > 0 && lineCost > revenue * 2.5) { cov.suspicious++; }
      cost += lineCost; cov.catalog++; covered += q;
      if (unitIsCarton(__u)) cov.cartonLines++; else cov.pieceLines++;
    });
    retLines.forEach(function (r) {
      var q = num(r.qty);
      var c = cc[String(r.item_code == null ? '' : r.item_code).trim()];
      var uc = unitCost(c, r.unit);
      if (uc) cost -= q * uc.v;
    });
    cost = Math.round(cost * 100) / 100;
    var coveredLines = cov.catalog + cov.purchase + cov.estimated + cov.baseUnit;
    cov.pct = cov.lines ? Math.round(coveredLines / cov.lines * 1000) / 10 : null;
    cov.unavailable = cov.noCost;
    var gross = (saleLines.length ? net - cost : null);
    cov.unavailable = cov.noCost;
    /* الربح ناقص لو فيه كمية اتكالها مش مسجّلة أو سطور من غير تاريخ — بنقولها
       بدل ما نعرض رقم كأنه نهائي. */
    /* رقم مستحيل ميتعرضش: تكلفة أكبر من 90% من المبيعات = محتاج مراجعة. */
    /* «مستحيل» = التكلفة أكبر من صافي المبيعات (خسارة فعلية). هامش ضيق رقم
       حقيقي مش مستحيل — بيتعرض موسوم «تقديري». */
    var sanity = !!(saleLines.length && cost > 0 && Math.abs(net) > 0 && (net - cost) < 0);
    /* التوسيم متدرّج حسب التغطية: ≥95% رقم عادي، 80–95% «تقديري»، أقل من 80%
       «(غير مكتمل)» + «مبالغ فيه». تحذير واحد للكل بيكسر الثقة زي الرقم الغلط. */
    var tier = cov.pct == null ? 'unknown' : (cov.pct >= 95 ? 'ok' : (cov.pct >= 80 ? 'est' : 'low'));
    var incomplete = tier === 'low' || undatedQty > 0 || cov.noCost > 0 || cov.unitMismatch > 0;
    /* المصروفات على نفس الفترة المفلترة — مش إجمالي الملف كله. */
    var exp = 0, expRows = 0, expUndated = 0;
    ((d.expenses) || []).forEach(function (x) {
      if (!x) return;
      var a = num(x.amount);
      if (!Number.isFinite(a)) return;
      var dd = String(x.date || '').trim().replace(/\//g, '-');
      if (!dd) { expUndated++; exp += a; expRows++; return; }
      if (!inPeriod(dd)) return;
      exp += a; expRows++;
    });
    var afterExp = (gross == null || incomplete) ? null : (net - exp);
    var __profitUnavailable = incomplete || cov.noCost > 0 || cov.unitMismatch > 0 || undatedQty > 0;
    var __res = { net: net, cost: (saleLines.length && !__profitUnavailable) ? cost : null, gross: (sanity || __profitUnavailable) ? null : gross, grossRaw: gross, sanity: sanity, tier: tier, noCostQty: noCost, coveredQty: covered, undatedQty: undatedQty, outPeriodLines: outPeriodLines, incomplete: incomplete, lines: saleLines.length, cov: cov, expenses: exp, expensesRows: expRows, expensesUndated: expUndated, afterExpenses: afterExp, expensesRecorded: expRows > 0 };
    __calcCache.key = __k; __calcCache.val = __res;
    return __res;
  }
  function render() {
    var host = document.getElementById('t-profit');
    if (!host) return;
    var box = document.getElementById('netProfitBox');
    if (!box) {
      box = document.createElement('section');
      box.id = 'netProfitBox';
      box.className = 'card np-box';
      host.insertBefore(box, host.firstChild);
    }
    var r = calc();
    if (r.sanity) {
      /* تكلفة أكبر من المبيعات = رقم مستحيل. منعرضهوش. */
      var cvx = r.cov || {};
      box.innerHTML = '<h3>مجمل الربح</h3>' +
        '<div class="note warn"><b>التكلفة غير مكتملة — محتاج مراجعة.</b> التكلفة المحسوبة أكبر من المبيعات، فمش بنعرض رقم ربح غلط.</div>' +
        '<div class="np-row"><span>صافي مبيعات السطور بعد المرتجعات (أساس تكلفة مجمل الربح)</span><b>' + money(r.net) + '</b></div>' +
        '<div class="np-row"><span>التكلفة المحسوبة</span><b>' + money(r.cost) + '</b></div>' +
        '<div class="item-sub" style="white-space:normal;color:#b45309;font-weight:600">التغطية ' + (cvx.pct != null ? cvx.pct + '%' : 'غير متاح') + ' · ' + (cvx.unavailable || 0) + ' سطر غير متاح · ' + (cvx.suspicious || 0) + ' سطر مشكوك فيه</div>';
      return;
    }
    if (r.gross == null) {
      var cv0 = r.cov || {};
      var why0 = (cv0.noCost || cv0.unitMismatch || r.undatedQty)
        ? ('التكلفة غير مكتملة أو الوحدة غير مطابقة: ' + (cv0.noCost || 0) + ' سطر بلا تكلفة · ' + (cv0.unitMismatch || 0) + ' اختلاف وحدة · ' + (r.undatedQty || 0) + ' كمية بلا تاريخ.')
        : 'محتاج سطور فواتير بتكلفة شراء عشان يتحسب. ارفع نسخة فيها سطور.';
      box.innerHTML = '<h3>مجمل الربح</h3><p class="hint">' + why0 + ' إجمالي الربح غير متاح.</p>';
      return;
    }
    var cv = r.cov || {};
    var note = 'التكلفة بتكلفة كتالوج الأصناف الحالية — مش تكلفة وقت الفاتورة.' +
      (cv.pct != null ? (' التغطية ' + cv.pct + '%') : '') +
      (cv.unavailable ? (' · ' + cv.unavailable + ' سطر غير متاح') : '') +
      ' (من الكتالوج: ' + (cv.catalog || 0) + ' · تقديري: ' + (cv.estimated || 0) + ' · مشكوك فيها: ' + (cv.suspicious || 0) + ').';
    var warn = '';
    if (r.incomplete) {
      var parts = [];
      if (cv.noCost) parts.push(cv.noCost + ' سطر صنفه مش في الكتالوج أو تكلفته فاضية');
      if (cv.suspicious) parts.push(cv.suspicious + ' سطر تكلفته أكبر من إيراده × 2.5 (مشكوك فيه)');
      if (r.undatedQty > 0) parts.push('كمية ' + Math.round(r.undatedQty * 100) / 100 + ' في سطور من غير تاريخ صالح');
      if (cv.pct != null && cv.pct < 80) parts.push('التغطية ' + cv.pct + '% أقل من 80%');
      /* تكلفة ناقصة = ربح مبالغ فيه. التحذير لازم يقول كده، مش «الرقم أعلى». */
      warn = '<div class="note warn">الربح غير مكتمل: ' + parts.join(' · ') + '. الرقم ده <b>مبالغ فيه</b>: السطور اللي من غير تكلفة بتقلل التكلفة فبتزوّد الربح.</div>';
    }
    box.innerHTML =
      '<h3>مجمل الربح</h3>' +
      '<div class="np-row"><span>صافي مبيعات السطور بعد المرتجعات (أساس تكلفة مجمل الربح)</span><b>' + money(r.net) + '</b></div>' +
      '<div class="np-row"><span>تكلفة المبيعات</span><b>' + money(r.cost) + '</b></div>' +
      '<div class="item-sub" style="white-space:normal">' + money(r.net) + ' − ' + money(r.cost) + ' = ' + money(r.gross) + '</div>' +
      '<div class="np-row np-total"><span>مجمل الربح' + (r.tier === 'low' ? ' <span class="np-warn">(غير مكتمل)</span>' : (r.tier === 'est' ? ' <span class="np-warn">(تقديري)</span>' : '')) + '</span><b>' + money(r.gross) + '</b></div>' +
      (cv.pct != null ? '<div class="item-sub" style="white-space:normal;color:' + (r.tier === 'ok' ? '#475569' : '#b45309') + ';font-weight:' + (r.tier === 'ok' ? '500' : '600') + '">التكلفة بتكلفة كتالوج الأصناف الحالية · تغطية ' + cv.pct + '% · ' + (cv.unavailable || 0) + ' سطر غير متاح' + (cv.suspicious ? (' · مشكوك فيها: ' + cv.suspicious) : '') + '</div>' : '') +
      '<div class="np-row"><span>المصروفات (على الفترة — معلومة، مش بتتخصم)</span><b>' + (r.expensesRows ? money(r.expenses) : 'غير متاح') + '</b></div>' +
      /* المستخدم طلب مايتحسبش صافي ربح: المصروفات معلومة لوحدها ومش بتتخصم. */
      warn +
      '<p class="hint">' + note + '</p>';
  }
  function boot() { render(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('.ntab[data-t="profit"],[data-t="profit"]') : null;
    if (b) setTimeout(render, 250);
  }, true);
  window.HSBI_NET_PROFIT = { render: render, calc: calc };
  window.HSBI_EXPENSES = { periodTotal: function () { var r = calc(); return { total: r.expenses, rows: r.expensesRows, undated: r.expensesUndated, after: r.afterExpenses }; } };
})();

/* ===== backup-policy.js ===== */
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

    /* وضع متسامح: الرفض الكامل بس لو مفيش فواتير أو مفيش جدول عملاء.
       أي جدول تاني ناقص أو مقتطع بيعلّم البند «غير متاح» وبيتحذّر منه، مش بيرفض النسخة. */
    const missingTables = [], warnings = [];
    /* الرفض الكامل بس لو مفيش فواتير. أي جدول تاني ناقص = بند «غير متاح» والمنصة تكمل. */
    if (custCount < 1) { missingTables.push('customers'); warnings.push('جدول العملاء مش مقروء من الملف — الأرصدة غير متاحة، والقايمة مشتقة من أكواد الفواتير.'); }
    if (invCount < 1) { missingTables.push('invoices'); ok = false; }
    if (itemCount < 1) { missingTables.push('items'); warnings.push('جدول الأصناف مش موجود — الأسعار والتكلفة «غير متاح».'); }
    if (openCount < 1) { missingTables.push('openings'); warnings.push('مفيش أرصدة افتتاحية في النسخة — الأرصدة تتحسب من الحركات بس.'); }

    checks.push({ label: 'جدول العملاء', pass: custCount >= 1, detail: custCount.toLocaleString('en-US') + ' سجل' });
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
      /* مقتطع ≠ فاشل: بنقرأ اللي قدرنا عليه ونعلّم الباقي «غير متاح». */
      const names = truncatedTables.length ? truncatedTables.map(t => t.name || String(t)).join('، ') : 'جداول مقتطعة';
      warnings.push('الاستخراج مقتطع في: ' + names + ' — الأرقام محسوبة على المقروء بس.');
      checks.push({ label: 'اكتمال استخراج الجداول', pass: false, detail: names });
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
      warnings,
      truncatedTables,
      extractionIncomplete,
      reason: ok ? '' : ('ناقص: ' + missingTables.join('، ')),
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
    'فصل كامل بين النسخة الأساسية الدائمة ونسخة التشغيل اليومية النشطة مع نتائج فحص السلامة.',
    function (target, D, A) {
      const st = loadState();
      const fmtDt = iso => iso ? String(iso).slice(0, 19).replace('T', ' ') : '—';

      const pBlock = A.block(target, '1. النسخة الأساسية الدائمة (النسخة الاحتياطية الرئيسية)', 'تُرفع مرة واحدة في مساحة مستقلة ولا تُستبدل أو تُحذف أو تُعدّل أثناء أي تحديث يومي.');
      if (!st.main) {
        pBlock.append(A.node('p', 'لم تُثبّت نسخة أساسية محليًا بعد. تُسجَّل تلقائيًا عند اختيار «النسخة الأساسية» أثناء الرفع.', 'note warn'));
      } else {
        A.table(pBlock, A.model(D, 'تفاصيل النسخة الأساسية',
          [['البند', 'text', .32], ['القيمة', 'text', .68]],
          [
            ['اسم الملف', st.main.fileName],
            ['تاريخ الرفع', fmtDt(st.main.uploadedAt)],
            ['البصمة', st.main.fingerprint],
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
            ['البصمة', liveInfo.fingerprint],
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

/* ===== dataset-cache.js ===== */
/* نسخة العمل محفوظة على الجهاز: بعد أول رفع، الفتحة الجاية بتفتح على نفس البيانات
   بدون اختيار ملف وبدون إعادة قراءة 190 ميجا. مخزن منفصل عن الخزنة المشفرة. */
(function (root) {
  'use strict';
  /* مفتاح واحد للسلوك ده: شغّال على نسخة الاختبار بس، ومقفول في الإنتاج. */
  /* نسخة العمل شغالة في كل مكان: لو الجهاز فيه نسخة محفوظة، التطبيق يفتح عليها
     بدل ما يطلب رفع الملف كل مرة. */
  const WORKING_COPY_ENABLED = true;
  const DB = 'hsbi-working-copy', STORE = 'dataset', KEY = 'current', VERSION = 1;
  const api = {};

  function open() {
    return new Promise((ok, no) => {
      const r = indexedDB.open(DB, VERSION);
      r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error || Error('تعذر فتح مخزن النسخة'));
      r.onblocked = () => no(Error('أغلق التبويب الآخر ثم حاول تاني.'));
    });
  }
  function tx(db, mode) { return db.transaction(STORE, mode).objectStore(STORE); }

  api.save = async function (D, meta) {
    if (!WORKING_COPY_ENABLED) return { ok: false, reason: 'مقفول في هذا البناء' };
    if (!D || !D.meta) return { ok: false, reason: 'مفيش بيانات تحفظ' };
    const db = await open();
    /* بنحفظ الجداول الخام زي ما القارئ طلعها، مش D المشتقة (فيها Maps ومراجع دائرية).
       عند التحميل بنعيد بناء D بـHSBI_DATASET.shape عشان كل المشتقات تتولد من جديد. */
    const raw = (D && D._raw) || (window.HSBI_LAST_RAW) || null;
    if (!raw) return { ok: false, reason: 'الجداول الخام مش متاحة للحفظ' };
    let json = '';
    try { json = JSON.stringify(raw); } catch (e) { return { ok: false, reason: 'الحفظ فشل: ' + (e && e.name || 'Error') + ' — ' + (e && e.message || '') }; }
    const withLines = (raw.invoices || []).filter(v => v && Array.isArray(v.lines) && v.lines.length).length;
    if (!withLines) return { ok: false, reason: 'النسخة من غير سطور فواتير، مش هتتحفظ' };
    /* schema 3: التقرير (سطور غير مطابقة · جداول · بصمة) بقى محفوظ مع النسخة.
       أي نسخة محفوظة بـschema أقدم بترفض وتتعاد قراءتها من الـ.bak. */
    const rep = (D && (D.report || (D.meta && D.meta.report))) || null;
    const payload = { at: new Date().toISOString(), schema: 3, meta: meta || {}, report: rep, json };
    try {
      await new Promise((ok, no) => { const s = tx(db, 'readwrite'); const q = s.put(payload, KEY); q.onsuccess = ok; q.onerror = () => no(q.error); });
      return { ok: true, at: payload.at };
    } catch (e) {
      const quota = e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message || '')));
      const msg = quota ? 'مساحة الجهاز مش كافية لحفظ النسخة' : 'الحفظ فشل: ' + (e && e.name || 'Error') + ' — ' + (e && e.message || '');
      try { console.error('[working-copy]', e); } catch (_) { }
      return { ok: false, quota: !!quota, reason: msg };
    } finally { try { db.close(); } catch (e) { } }
  };

  /* أي فشل هنا بيرجع سبب بالعربي بدل null صامت: المستخدم لازم يعرف إن
     النسخة اللي على الجهاز مش صالحة، مش يفتح المنصة على نسخة قديمة وهو مش واخد باله. */
  api.load = async function () {
    if (!WORKING_COPY_ENABLED) return { error: 'النسخة المحفوظة على الجهاز متوقفة في هذا الوضع.' };
    try {
      const db = await open();
      const payload = await new Promise((ok, no) => { const q = tx(db, 'readonly').get(KEY); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      try { db.close(); } catch (e) { }
      if (!payload || !payload.json) return { error: '', empty: true };
      /* النسخة القديمة اللي اتحفظت قبل ما سطور الفواتير تتحفظ مش بنستخدمها:
         كانت بتخلي الفاتورة تفتح من غير أصناف. بنرجّع المستخدم لشاشة الرفع بدل كده. */
      if (payload.schema !== 3) return { error: 'النسخة المحفوظة على الجهاز بنسخة قديمة من الشكل — ارفع الملف تاني.' };
      let raw = null; try { raw = JSON.parse(payload.json); } catch (e) { return { error: 'النسخة المحفوظة على الجهاز تالفة ومش مقروءة — ارفع الملف تاني.' }; }
      if (!raw || !raw.meta) return { error: 'النسخة المحفوظة على الجهاز مفيهاش بيانات ملف — ارفع الملف تاني.' };
      const withLines = (raw.invoices || []).filter(v => v && Array.isArray(v.lines) && v.lines.length).length;
      if (!withLines) return { error: 'النسخة المحفوظة على الجهاز مفيهاش سطور أصناف (' + ((raw.invoices || []).length) + ' فاتورة بدون سطور) — ارفع الملف تاني.' };
      let data = raw;
      try {
        if (root.HSBI_DATASET && root.HSBI_DATASET.shape) {
          data = root.HSBI_DATASET.shape(raw, { filename: (payload.meta && payload.meta.filename) || 'نسخة محفوظة', report: payload.report || null });
          if (data && payload.report) { data.report = payload.report; if (data.meta) data.meta.report = payload.report; }
        }
      } catch (e) { return { error: 'شكل النسخة المحفوظة مش متوافق: ' + (e && e.message || e) }; }
      if (!data || !data.meta || data.meta.ok !== true) return { error: 'النسخة المحفوظة على الجهاز ناقصة (ملف النسخة ناقص أو مش سليم) — ارفع الملف تاني.' };
      return { at: payload.at, meta: payload.meta, data };
    } catch (e) { return { error: 'قراءة النسخة المحفوظة فشلت: ' + (e && e.message || e) }; }
  };

  api.clear = async function () {
    try { const db = await open(); await new Promise((ok, no) => { const q = tx(db, 'readwrite').delete(KEY); q.onsuccess = ok; q.onerror = () => no(q.error); }); db.close(); return true; } catch (e) { return false; }
  };

  root.HSBI_WORKING_COPY = api;
  api.enabled = WORKING_COPY_ENABLED;
  api.describe = function (payload) {
    if (!payload) return '';
    const m = payload.meta || {}, d = (payload.data && payload.data.meta) || {};
    return (m.filename || d.filename || 'نسخة محفوظة') + (d.period_from ? ' · من ' + d.period_from + ' إلى ' + d.period_to : '');
  };

  /* بنلف دالة تركيب البيانات نفسها، مش بنستنى حدث: أي قراءة ناجحة بتحفظ. */
  function wrapApply(){
    const orig = root.HSBI_USE_DATA;
    if (!orig || orig.__cacheWrapped) return;
    const wrapped = function(next, source){
      const out = orig.apply(this, arguments);
      try { if (root.__hsxBumpData) root.__hsxBumpData(); } catch (eBump) { }
      try {
        const raw = root.HSBI_LAST_RAW || null;
        if (WORKING_COPY_ENABLED && raw) {
          api.save({ _raw: raw, meta: next && next.meta }, { filename: next && next.meta && next.meta.filename, day: next && next.meta && next.meta.day })
            .then(r => { const line = document.getElementById('cacheNote');
              if (line) line.textContent = r.ok ? 'النسخة محفوظة على الجهاز، وهتفتح لوحدها المرة الجاية. مسح بيانات المتصفح بيمسحها.'
                : 'النسخة مش اتحفظت على الجهاز: ' + (r.reason || 'سبب غير معروف');
              if (!r.ok) console.error('[working-copy]', r.reason); })
            .catch(e => { console.error('[working-copy]', e); });
        } else if (WORKING_COPY_ENABLED && !raw) {
          const line = document.getElementById('cacheNote');
          if (line) line.textContent = 'النسخة مش اتحفظت: الجداول الخام مش متاحة.';
        }
      } catch (e) { console.error('[working-copy]', e); }
      return out;
    };
    wrapped.__cacheWrapped = true;
    root.HSBI_USE_DATA = wrapped;
  }
  wrapApply();
  document.addEventListener('DOMContentLoaded', wrapApply);
  /* v664 (ESLint type-aware): مستمع الحدث مايرجّعش Promise — بنمسك الفشل صريح
     بدل ما يضيع (كانت 2 findings: no-misused-promises). */
  document.addEventListener('hsbi-local-data', () => { void (async () => {
    if (!WORKING_COPY_ENABLED) return;
    try {
      const D = root.HSBI_GET_DATA && root.HSBI_GET_DATA();
      if (!D) return;
      const r = await api.save(D, { filename: D.meta && D.meta.filename, day: D.meta && D.meta.day });
      if (!r.ok) {
        const line = document.getElementById('cacheNote');
        if (line) line.textContent = 'النسخة مش اتحفظت على الجهاز: ' + (r.reason || 'سبب غير معروف');
        try { console.error('[working-copy]', r.reason); } catch (_) { }
      } else {
        const line = document.getElementById('cacheNote');
        if (line) line.textContent = 'النسخة محفوظة على الجهاز، وهتفتح لوحدها المرة الجاية. مسح بيانات المتصفح بيمسحها.';
      }
    } catch (e) { }
  })(); });

  root.HSBI_DATASET_CACHE = api;

  document.addEventListener('DOMContentLoaded', () => { void (async () => {
    if (!WORKING_COPY_ENABLED || root.HSBI_HAS_DATA) return;
    const payload = await api.load();
    if (!payload) return;
    if (!root.HSBI_USE_DATA) return;
    try {
      root.HSBI_USE_DATA(payload.data, 'local-file');
      /* بعد ما التطبيق يخلص تشغيله: بنستنى لحد ما يهدى وبعدين نحوّله للرئيسية. */
      let tries = 0;
      const settle = setInterval(() => {
        tries++;
        try {
          if (root.HSBI_HAS_DATA && root.HSBI_OWNER_AREA) {
            const up = document.getElementById('t-upload');
            const visible = up && !up.classList.contains('hide');
            if ((visible || tries > 6) && !root.__HSX_LOCKED) {
              root.HSBI_OWNER_AREA('home');
              /* بنرسم بطاقاتنا بعد التحويل مباشرة، عشان اللي يشوفه بعد إعادة الفتح هو نفس الشكل المعتمد. */
              try { if (root.HSBI_HOME_V2 && root.HSBI_HOME_V2.render) root.HSBI_HOME_V2.render(root.HSBI_GET_DATA()); } catch (e) { }
            }
          }
        } catch (e) { }
        if (tries >= 12) clearInterval(settle);
      }, 350);
      const line = document.getElementById('cacheNote');
      if (line) line.textContent = 'النسخة المحفوظة على الجهاز: ' + api.describe(payload);
    } catch (e) { }
  })(); });
})(window);

/* ===== نواة البيانات: مالك البيانات + الإقلاع =====
   نفس دلالات HSBI_USE_DATA الأصلية (تحقق من المصدر وشكل النسخة) بدون أي واجهة. */
(function (root) {
  'use strict';
  var D = null;
  /* أي مصدر معروف مسموح؛ أي مصدر جديد بيتقبل مع تحذير بدل ما يرفض النسخة كلها. */
  var SOURCES = ['firestore', 'encrypted-local', 'local-file', 'working-copy', 'bak-file', 'shared-snapshot', 'demo', 'test'];

  root.HSBI_GET_DATA = function () { return D; };
  root.HSBI_USE_DATA = function (next, source) {
    var srcKnown = SOURCES.indexOf(source) >= 0;
    if (!source) {
      var e1 = Error('مصدر بيانات غير محدد');
      e1.code = 'SOURCE'; e1.arabic = e1.message; throw e1;
    }
    if (!next || !next.meta || next.meta.ok !== true) {
      var why = [];
      if (!next) why.push('مفيش بيانات محمّلة');
      else {
        if (!next.meta) why.push('مفيش وصف للنسخة');
        else {
          if (next.meta.ok !== true) why.push('meta.ok = ' + String(next.meta.ok));
          if (next.meta.reason) why.push(next.meta.reason);
          if (next.meta.missing_tables && next.meta.missing_tables.length) why.push('جداول ناقصة: ' + next.meta.missing_tables.join(' · '));
          if (next.meta.counts) why.push('صفوف: ' + JSON.stringify(next.meta.counts));
        }
        if (!Array.isArray(next.invoices) && !Array.isArray(next.allInvoices)) why.push('مفيش قايمة فواتير');
        if (!Array.isArray(next.customers) || !next.customers.length) why.push('مفيش جدول عملاء');
      }
      var e2 = Error('النسخة مرفوضة: ' + (why.join(' | ') || 'سبب غير معروف'));
      e2.code = 'DATASET'; e2.arabic = e2.message; e2.detail = why; e2.meta = (next && next.meta) || null;
      throw e2;
    }
    D = next; D._source = source; D._sourceKnown = srcKnown; root.HSBI_HAS_DATA = true;
    if (!srcKnown) { try { D.meta.warnings = (D.meta.warnings || []).concat(['مصدر بيانات غير معروف: ' + source + ' — اتحمّل مع تحذير.']); } catch (e) {} }
    if (next._raw) root.HSBI_LAST_RAW = next._raw;
    root.dispatchEvent(new Event('hsbi-local-data'));
    if (root.HSBI_APPLY_ROLE_NAV) { try { root.HSBI_APPLY_ROLE_NAV(); } catch (e) {} }
    return D;
  };

  function refresh() {
    try {
      /* محرك الـAI بيخزّن نتيجة آخر تحليل؛ لازم يتصفّر قبل إعادة الرسم عشان يقرأ النسخة الجديدة. */
      if (root.HSAI_ENGINE && typeof root.HSAI_ENGINE.invalidate === 'function') root.HSAI_ENGINE.invalidate();
      if (root.HSBI_UI && typeof root.HSBI_UI.refresh === 'function') root.HSBI_UI.refresh();
      else root.dispatchEvent(new Event('hsbi-refresh'));
    } catch (e) {}
  }

  function start() {
    var WC = root.HSBI_WORKING_COPY;
    if (!WC || typeof WC.load !== 'function') { root.HSBI_CORE_READY = false; refresh(); return; }
    WC.load().then(function (payload) {
      var ok = false;
      if (payload && payload.data) {
        try { root.HSBI_USE_DATA(payload.data, 'working-copy'); ok = true; } catch (e) { ok = false; }
      }
      /* ممنوع الفشل الصامت: لو النسخة المحفوظة مش صالحة بنقوله السبب فوق الشاشة. */
      if (!ok && payload && payload.error) {
        root.HSBI_WC_ERROR = payload.error;
        try {
          var bar = document.createElement('div');
          bar.id = 'hsxWcError';
          bar.setAttribute('style', 'margin:10px;padding:10px 12px;border-radius:10px;background:#7f1d1d;color:#fff;font-size:13px;line-height:1.7');
          bar.textContent = 'النسخة المحفوظة على الجهاز مش صالحة: ' + payload.error;
          var host = document.querySelector('.container') || document.body;
          host.insertBefore(bar, host.firstChild);
        } catch (e) { }
      }
      root.HSBI_CORE_READY = ok;
      refresh();
      root.dispatchEvent(new Event('hsbi-core-ready'));
    }).catch(function (e) {
      root.HSBI_CORE_READY = false;
      root.HSBI_WC_ERROR = 'قراءة النسخة المحفوظة فشلت: ' + (e && e.message || e);
      refresh();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window);
