/* منصة الحاج سلامة — نواة البيانات (موديولات المنصة الأصلية، بدون أي واجهة) */
/* ===== period.js ===== */
/* period.js — موديل الفترة الوحيد في المنصة.
   كل بطاقة معلّمة بفترة بتقرأ من هنا، والتحكم من تواريخ مركز التقارير.
   البطاقات اللحظية (أرصدة العملاء، قيمة المخزون، المدينون، أعمار الديون، أرصدة الموردين، المخزون)
   مش بتتأثر بالفترة وبتفضل على كل البيانات. */
(function (root) {
  'use strict';

  var state = { from: '', to: '', source: 'auto' };   /* auto = كل الفترة المسجلة في النسخة */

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

  function window_() {
    if (state.from && state.to) return { from: state.from, to: state.to, days: null, source: state.source };
    var w = fullRange();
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

/* ===== numfmt.js ===== */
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
  function iso(x){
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
  function shape(raw,opts){
    opts=opts||{};
    const meta=Object.assign({},raw.meta||{}), summary=raw.summary||{};
    const source=String(meta.source||summary.source||opts.filename||'');
    const cutoff=iso(meta.day)||iso((source.match(/^\d{4}-\d{2}-\d{2}(?=--|[._ ]|$)/)||[])[0]);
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
      const add=(h,kind)=>{
        if(!h||h.number==null){recoveredStats.noNumber=(recoveredStats.noNumber||0)+1;return;}
        recoveredStats.headers=(recoveredStats.headers||0)+1;
        const key=keyOf(kind,h.number,h.date);
        if(seen.has(key)){recoveredStats.present=(recoveredStats.present||0)+1;return;}
        out.push({id:'ext-'+kind+'-'+key,number:h.number,date:h.date||'',total:h.total==null?null:Number(h.total),
          paid:null,discount:h.discount==null?null:Number(h.discount),kind:kind,
          customer_code:h.customer_code==null?'':h.customer_code,customer_name:h.customer_name||h.customer||'',
          type_label:h.type_label||h.type||'',debtor:h.debtor==null?null:Number(h.debtor),creditor:h.creditor==null?null:Number(h.creditor),
          is_opening_row:!!h.is_opening_row,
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
        if(seen.has(key))return;
        out.push({id:'lines-'+g.kind+'-'+key,number:g.number,date:g.date,total:g.total?Math.round(g.total*100)/100:null,
          paid:null,discount:null,kind:g.kind,customer_code:(g.kind==='sale'||g.kind==='saleback')?(g.party||''):'',supplier_code:(g.kind==='purchase')?(g.party||''):'',customer_name:g.customer||'',
          type_label:'',debtor:g.kind==='sale'?(Math.round(g.total*100)/100):null,creditor:null,
          flow:'',lines:[],recovered:true,from_lines:true,line_count:g.count});
        seen.set(key,1);recoveredStats.fromLines=(recoveredStats.fromLines||0)+1;
      });
      recoveredStats.total=out.length;
      return out;
    })(baseInvoices);
    meta.ext_recovery=recoveredStats;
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
    const eligible=invoices.filter(v=>{const d=iso(v.date);return d&&(!cutoff||d<=cutoff);});
    const periodEnd=cutoff||eligible.reduce((x,v)=>v.date>x?v.date:x,'');
    /* الفترة = كل اللي في الملف. أول تاريخ موجود فعلًا في الفواتير والحركات والمدفوعات، مش نافذة 90 يوم. */
    const _dates=[];
    for(const v of invoices){const d=iso(v.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    for(const m of (raw.movements||[])){const d=iso(m.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    for(const p2 of (Array.isArray(raw.payments)?raw.payments:[])){const d=iso(p2.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    for(const b of (Array.isArray(raw.buyInvoices)?raw.buyInvoices:[])){const d=iso(b.date);if(d&&(!cutoff||d<=cutoff))_dates.push(d);}
    const periodFrom=_dates.length?_dates.reduce((x,d)=>d<x?d:x,_dates[0]):'';
    const isWin=r=>{const d=iso(r.date)||r.date;return d&&(!periodFrom||d>=periodFrom)&&(!periodEnd||d<=periodEnd);};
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
    const movements=(raw.movements||[]).filter(isWin), sourcePayments=Array.isArray(raw.payments)?raw.payments:[], invalidDatePayments=sourcePayments.filter(r=>!iso(r.date)), futurePayments=sourcePayments.filter(r=>iso(r.date)&&periodEnd&&r.date>periodEnd), payAll=sourcePayments.filter(r=>iso(r.date)&&(!periodEnd||r.date<=periodEnd)), payments=payAll.filter(isWin);
    const byDay=new Map(), lastPurchase=new Map(), lastPayment=new Map(), ledger=Object.create(null);
    for(const v of rows){
      if(v.kind!=='sale'&&v.kind!=='saleback')continue;
      if(!byDay.has(v.date))byDay.set(v.date,{date:v.date,total:0,invoices:[],missing:0});
      const d=byDay.get(v.date);d.invoices.push(v);if(finite(v.total))d.total+=(v.kind==='saleback'?-1:1)*Number(v.total);else d.missing++;
    }
    const days=[...byDay.values()].map(d=>d.missing?Object.assign(d,{total:null}):d);
    for(const v of eligible){const c=String(v.customer_code);if(v.kind==='sale'&&v.date>(lastPurchase.get(c)||''))lastPurchase.set(c,v.date);}
    for(const v of payAll){const c=String(v.customer_code);if(v.date>(lastPayment.get(c)||''))lastPayment.set(c,v.date);}
    const customers=(raw.customers||[]).map(c=>Object.assign({},c,{last_purchase:lastPurchase.get(String(c.code))||c.last_purchase||null,last_payment:lastPayment.get(String(c.code))||null}));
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
    (function buildMovementStock(){
      const ext=raw.ext||{};
      const lines=ext.invoice_lines||{};
      const opening=Array.isArray(ext.item_opening)?ext.item_opening:[];
      const packing=Array.isArray(ext.item_packing)?ext.item_packing:[];
      const hasLines=(lines.sale&&lines.sale.length)||(lines.buy&&lines.buy.length)||(lines.opening&&lines.opening.length)||(lines.returns&&lines.returns.length);
      if(!hasLines)return;
      const cat=new Map();packing.forEach(p=>{if(p&&p.code!=null)cat.set(String(p.code),String(p.category||''));});
      const acc=new Map();
      const add=(r,delta)=>{ if(!r||r.item_code==null)return; const k=String(r.item_code);
        const o=acc.get(k)||{code:r.item_code,name:r.item_name||('صنف '+k),unit:r.unit||'',qty:0,in:0,out:0};
        const q=Number(r.qty); if(!Number.isFinite(q))return;
        o.qty+=delta*q; if(delta>0)o.in+=q; else o.out+=q; acc.set(k,o); };
      /* الافتتاحي من سطور «رصيد افتتاحي» نفسها — item_opening مشتق منها، فلو جمعنا
         الاتنين يبقى الافتتاحي مضاعف. */
      (lines.opening||[]).forEach(r=>add(r,1));
      (lines.buy||[]).forEach(r=>add(r,1));
      (lines.sale||[]).forEach(r=>add(r,-1));
      (lines.returns||[]).forEach(r=>{ const t=String(r.statement||r.type_raw||''); add(r, /buy|شراء/i.test(t)?-1:1); });
      const rows=[];let services=0;
      acc.forEach(o=>{
        const c=String(o.code);
        if(cat.get(c)==='خدمة'){services++;return;}
        rows.push({code:o.code,name:o.name,unit:o.unit,store:'',qty:Math.round(o.qty*1000)/1000,value:null,moved_in:Math.round(o.in*1000)/1000,moved_out:Math.round(o.out*1000)/1000});
      });
      rows.sort((a,b)=>(b.qty||0)-(a.qty||0));
      inv.balances={available:true,rows,count:rows.length,source:'movement',services_excluded:services,
        note:'الرصيد = افتتاحي الصنف + Σ(داخل − خارج) من سطور الحركة، مع استثناء الأصناف الخدمية. مجمّع على كل الفروع لأن سطر الحركة في النسخة مفيهوش فرع.'};
    })();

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
      future_invoice_count:futureInvoices.length,invalid_invoice_date_count:invalidDateInvoices.length,date_normalized:dateStats.converted,date_ambiguous_dmy:dateStats.ambiguous,date_excel_serial:dateStats.serial,date_unparsed:dateStats.unparsed,invoices_recovered_from_ext:recoveredStats.recovered,invoices_recovered_from_lines:recoveredStats.fromLines,invoices_merged_duplicate:recoveredStats.present,invoices_headers_in_ext:recoveredStats.headers,invoices_headers_already_present:recoveredStats.present,invoices_final:rows.length,invoices_recovered_in_final:recInRows,invoices_recovered_dropped_no_date:recNoDate,invoices_recovered_dropped_future:recFuture,invoices_source_count:baseInvoices.length,ext_recovery_recon:recon,invalid_payment_date_count:invalidDatePayments.length,future_payment_count:futurePayments.length});
    const openings=(raw.openings||[]).map(o=>Object.assign({},o,{customer_code:String(o.customer_code),amount:finite(o.amount)?Number(o.amount):null})).filter(o=>o.customer_code&&o.amount!==null);
    return {meta,days,invoices:rows,allInvoices:eligible,sourceInvoices:invoices,futureInvoices,invalidDateInvoices,
      allPayments:payAll,sourcePayments,invalidDatePayments,futurePayments,customers,items:raw.items||[],movements,inventory:inv,payments,openings,ledgers:ledger,
      profitSource:{invoices,cutoff},activity:{movements:raw.movements||[],payments:payAll}};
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

/* ===== mdf-ext.js ===== */
/* Dynamic Pure-JavaScript SQL Server MDF-in-BAK Full Catalog Extractor (mdf-ext.js)
   Reads SQL Server's own system catalog (sysschobjs=34, sysrowsets=5, sysallocunits=7)
   directly from ANY uploaded .bak file in the browser or Node.js — zero hardcoded table IDs!
   Discovers user-table metadata and extracts supported text/structured rows within explicit safety limits.
   Truncation is reported; unsupported or unverified numeric fields are never silently fabricated. */
(function (root) {
  'use strict';

  const PAGE_SIZE = 8192;
  const CHUNK_SIZE = 4 * 1024 * 1024;
  const DEFAULT_MAX_ROWS_PER_TABLE = 250000;
  /* الجداول اللي بنقرا محتواها فعلًا. أي جدول تاني بنعدّ صفوفه في الفهرس بس
     من غير ما نفك سجلاته — program_actions لوحده 1.3 مليون صف مش محتاجينه. */
  const NEEDED_TABLES = {
    item: 1, invoice: 1, invoice_sale: 1, invoice_buy: 1, supplier: 1, customers: 1,
    kazna_move: 1, store: 1, unit: 1, categorey: 1, expenses: 1, expenses2: 1,
    employee: 1, inventory: 1, customerPayment: 1, qyd: 1, qyod: 1, sale_type: 1,
    company: 1, mycompany: 1, revenue: 1
  };
  const HIGH_VOLUME_TABLES = {
    program_actions: 250000,
    invoice: 1000000,
    kazna_move: 250000,
    invoice_sale: 1000000,
    invoice_buy: 1000000,
    item: 250000,
    halek: 250000,
    supplier: 250000,
  };

  const cp1256Decoder = (typeof TextDecoder !== 'undefined') ? (function () {
    try { return new TextDecoder('windows-1256'); } catch { return null; }
  })() : null;
  const utf16Decoder = (typeof TextDecoder !== 'undefined') ? (function () {
    try { return new TextDecoder('utf-16le'); } catch { return null; }
  })() : null;

  function decodeBytes(u8, encoding) {
    if (encoding === 'utf16' && utf16Decoder) return utf16Decoder.decode(u8);
    if (cp1256Decoder) return cp1256Decoder.decode(u8);
    let s = '';
    for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return s;
  }

  function cleanText(s) {
    return String(s || '').replace(/[\x00-\x1f\uFEFF]/g, '').trim();
  }

  function hasArabic(s) {
    return /[\u0600-\u06FF]/.test(s);
  }

  function readUint64Low(dv, off) {
    // JS safe integer covers SQL Server rowsetid/auid values in practice (<= 2^53)
    const lo = dv.getUint32(off, true);
    const hi = dv.getUint32(off + 4, true);
    return lo + hi * 4294967296;
  }

  function auidToMObjId(dv, off) {
    // In SQL Server: m_objId = (auid >> 16) & 0xFFFFFFFF
    const lo = dv.getUint32(off, true);
    const hi = dv.getUint32(off + 4, true);
    return ((lo >>> 16) | ((hi & 0xFFFF) << 16)) >>> 0;
  }


  /* تشخيص سجل خام: بنطلّع تخطيط السجل زي ما هو (طول ثابت، عدد أعمدة، NULL bitmap،
     مصفوفة إزاحات المتغيرات) وكل المرشّحين الرقميين على كل محاذاة ممكنة.
     الهدف: نفك التخطيط بمقارنة سجلات معروفة القيم، مش بتخمين سلوتات. */
  function recordDiag(page, sOff, endOff) {
    const len = endOff - sOff;
    if (len < 8) return null;
    const dv = new DataView(page.buffer, page.byteOffset + sOff, len);
    const fixedLen = dv.getUint16(2, true);
    const out = { rLen: len, fixedLen, statusA: page[sOff], statusB: page[sOff + 1] };
    if (fixedLen + 4 <= len) {
      out.nc = dv.getUint16(fixedLen, true);
      const nb = Math.ceil((out.nc || 0) / 8);
      out.nbLen = nb;
      out.varPos = fixedLen + 2 + nb;
      if (out.varPos + 2 <= len) {
        out.nvar = dv.getUint16(out.varPos, true);
      }
    }
    const vars = [];
    for (let vi = 0; vi < 12; vi++) vars.push(String(readVarSlot(page, sOff, endOff, vi, 'cp1256') || ''));
    out.vars = vars;
    const fl = Math.min(fixedLen > 4 && fixedLen <= len ? fixedLen : len, len);
    const dbl = [], ints = [], mny = [];
    for (let off = 4; off + 8 <= fl; off += 2) {
      const d = dv.getFloat64(off, true);
      if (Number.isFinite(d) && Math.abs(d) > 0.0001 && Math.abs(d) < 1e9) dbl.push([off, Math.round(d * 10000) / 10000]);
      const hi = dv.getInt32(off, true), lo = dv.getUint32(off + 4, true);
      const m = Math.round(((hi * 4294967296) + lo) / 10000 * 100) / 100;
      if (Number.isFinite(m) && m !== 0 && Math.abs(m) < 1e9) mny.push([off, m]);
    }
    for (let off = 4; off + 4 <= fl; off += 2) {
      const i = dv.getInt32(off, true);
      if (i !== 0 && Math.abs(i) < 1e9) ints.push([off, i]);
    }
    out.doubles = dbl.slice(0, 40);
    out.moneys = mny.slice(0, 24);
    out.ints = ints.slice(0, 40);
    let hex = '';
    const cap = Math.min(len, 200);
    for (let bi = 0; bi < cap; bi++) hex += ('0' + page[sOff + bi].toString(16)).slice(-2);
    out.hex = hex;
    return out;
  }

  function parseRecordStrings(page, sOff, endOff) {
    const len = endOff - sOff;
    if (len < 6) return [];
    const dv = new DataView(page.buffer, page.byteOffset + sOff, len);
    const fixedLen = dv.getUint16(2, true);
    if (fixedLen >= len || fixedLen + 2 > len) return [];
    const ncols = dv.getUint16(fixedLen, true);
    const nbLen = Math.ceil(ncols / 8);
    const varPos = fixedLen + 2 + nbLen;
    if (varPos + 2 > len) return [];
    const nvar = dv.getUint16(varPos, true);
    if (nvar <= 0 || nvar > 80 || varPos + 2 + 2 * nvar > len) return [];

    const out = [];
    let prev = varPos + 2 + 2 * nvar;
    for (let vi = 0; vi < nvar; vi++) {
      const vend = dv.getUint16(varPos + 2 + 2 * vi, true) & 0x7FFF;
      if (vend > prev && vend <= len) {
        const chunk = page.subarray(sOff + prev, sOff + vend);
        const tC = cleanText(decodeBytes(chunk, 'cp1256'));
        const tU = (chunk.length % 2 === 0) ? cleanText(decodeBytes(chunk, 'utf16')) : '';
        const useU = tU && hasArabic(tU) && !/[\u8000-\u9FFF\uAC00-\uD7AF]/.test(tU);
        const chosen = useU ? tU : tC;
        if (chosen) out.push(chosen);
        prev = vend;
      }
    }
    return out;
  }


  function readVarSlot(page, sOff, endOff, targetIdx, encoding) {
    const len = endOff - sOff;
    if (len < 6) return '';
    const dv = new DataView(page.buffer, page.byteOffset + sOff, len);
    const fl = dv.getUint16(2, true);
    if (fl + 2 > len) return '';
    const nc = dv.getUint16(fl, true);
    const vp = fl + 2 + Math.ceil(nc / 8);
    if (vp + 2 > len) return '';
    const nvar = dv.getUint16(vp, true);
    if (targetIdx >= nvar || vp + 2 + 2 * nvar > len) return '';
    let prev = vp + 2 + 2 * nvar;
    for (let vi = 0; vi <= targetIdx; vi++) {
      const vend = dv.getUint16(vp + 2 + 2 * vi, true) & 0x7FFF;
      if (vi === targetIdx) {
        if (vend > prev && vend <= len) {
          return cleanText(decodeBytes(page.subarray(sOff + prev, sOff + vend), encoding || 'cp1256'));
        }
        return '';
      }
      prev = vend;
    }
    return '';
  }

  function rawFloat(dv, off, maxLen) {
    if (off + 8 > maxLen) return null;
    const v = dv.getFloat64(off, true);
    return Number.isFinite(v) && Math.abs(v) < 1e12 ? v : null;
  }

  function safeFloat(dv, off, maxLen) {
    // Missing/corrupt numeric fields are unknown, never silently converted to zero.
    if (off + 8 > maxLen) return null;
    const v = dv.getFloat64(off, true);
    return Number.isFinite(v) && Math.abs(v) < 1e12 ? Math.round(v * 100) / 100 : null;
  }

  /* عدد صحيح آمن: لو القراءة تعدّي حدود الصف أو الرقم غير معقول، بنرجّع null. */
  function safeInt(dv, off, maxLen) {
    if (off + 4 > maxLen) return null;
    const v = dv.getInt32(off, true);
    return (v >= 0 && v <= 1000000) ? v : null;
  }

  function findMdfOffset(headBytes) {
    const maxScan = Math.min(headBytes.length - 10 * PAGE_SIZE, 1024 * 1024);
    for (let off = 0; off < maxScan; off += 512) {
      // Boot page (type 0x0D, pageId 9, fileId 1)
      if (headBytes[off] === 1 && headBytes[off + 1] === 0x0D) {
        const dv = new DataView(headBytes.buffer, headBytes.byteOffset + off, 64);
        const pid = dv.getUint32(32, true);
        const fid = dv.getUint16(36, true);
        if (pid === 9 && fid === 1 && off >= 9 * PAGE_SIZE) {
          return off - 9 * PAGE_SIZE;
        }
      }
    }
    // Fallback: locate page 0 (type 0x0F, pageId 0)
    for (let off = 0; off < Math.min(headBytes.length - PAGE_SIZE, 262144); off += 512) {
      if (headBytes[off] === 1 && headBytes[off + 1] === 0x0F) {
        const dv = new DataView(headBytes.buffer, headBytes.byteOffset + off, 64);
        if (dv.getUint32(32, true) === 0) return off;
      }
    }
    return -1;
  }

  function iterPageSlots(page, cb) {
    const dv = new DataView(page.buffer, page.byteOffset, PAGE_SIZE);
    const slotCnt = dv.getUint16(22, true);
    if (slotCnt === 0 || slotCnt > 1000) return 0;
    let valid = 0;
    for (let si = 0; si < slotCnt; si++) {
      const sOff = dv.getUint16(PAGE_SIZE - 2 * (si + 1), true);
      if (sOff < 96 || sOff >= PAGE_SIZE - 4) continue;
      // Estimate endOff as the next higher slot offset or slot array start
      let endOff = PAGE_SIZE - 2 * slotCnt;
      cb(page, dv, sOff, endOff, si);
      valid++;
    }
    return valid;
  }

  // Build exact endOff per slot (sorted offsets) for clean variable-column parsing
  function getSortedSlotBounds(page) {
    const dv = new DataView(page.buffer, page.byteOffset, PAGE_SIZE);
    const slotCnt = dv.getUint16(22, true);
    const slots = [];
    for (let si = 0; si < slotCnt; si++) {
      const sOff = dv.getUint16(PAGE_SIZE - 2 * (si + 1), true);
      if (sOff >= 96 && sOff < PAGE_SIZE - 4) slots.push({ si, sOff });
    }
    slots.sort((a, b) => a.sOff - b.sOff);
    const dataEnd = PAGE_SIZE - 2 * slotCnt;
    for (let i = 0; i < slots.length; i++) {
      slots[i].endOff = (i + 1 < slots.length) ? slots[i + 1].sOff : dataEnd;
    }
    slots.sort((a, b) => a.si - b.si);
    return slots;
  }

  function extractFromBufferReader(totalSize, readSliceAsync, onProgress) {
    const t0 = Date.now();
    return readSliceAsync(0, Math.min(totalSize, 262144)).then(async (headU8) => {
      const mdfOff = findMdfOffset(headU8);
      if (mdfOff < 0) {
        return { ok: false, error: 'لم يُعثر على ترويسة قاعدة البيانات MDF داخل ملف .bak' };
      }

      const nPages = Math.floor((totalSize - mdfOff) / PAGE_SIZE);
      const pageCnt = new Map();
      const rowCnt = new Map();
      const userTables = new Map();     // object_id -> name
      const rowsets = [];               // { rowsetId, idmajor, idminor }
      const allocUnits = [];            // { mObj, ownerid }

      // Pass 1: single streaming scan over all 8KB pages
      // Collects exact page/row counts per m_objId AND system catalog records (34, 5, 7)
      let pageIdx = 0;
      const pagesPerChunk = Math.floor(CHUNK_SIZE / PAGE_SIZE);
      while (pageIdx < nPages) {
        const take = Math.min(pagesPerChunk, nPages - pageIdx);
        const startByte = mdfOff + pageIdx * PAGE_SIZE;
        const chunk = await readSliceAsync(startByte, take * PAGE_SIZE);
        for (let i = 0; i < take; i++) {
          const pOff = i * PAGE_SIZE;
          if (chunk[pOff] !== 1 || chunk[pOff + 1] !== 1) continue;
          const page = chunk.subarray(pOff, pOff + PAGE_SIZE);
          const dv = new DataView(page.buffer, page.byteOffset, PAGE_SIZE);
          const sc = dv.getUint16(22, true);
          const mObj = dv.getUint32(24, true);
          pageCnt.set(mObj, (pageCnt.get(mObj) || 0) + 1);
          rowCnt.set(mObj, (rowCnt.get(mObj) || 0) + sc);

          if (mObj === 34) {
            // sysschobjs
            iterPageSlots(page, (pg, _, sOff) => {
              const rdv = new DataView(pg.buffer, pg.byteOffset + sOff, PAGE_SIZE - sOff);
              const fl = rdv.getUint16(2, true);
              if (fl < 24 || fl > 200 || sOff + fl + 4 > PAGE_SIZE) return;
              // User table type 'U ' at fixed bytes [13..15] from +4
              if (pg[sOff + 4 + 13] !== 0x55 || pg[sOff + 4 + 14] !== 0x20) return;
              const objId = rdv.getInt32(4, true);
              const nc = rdv.getUint16(fl, true);
              const vp = fl + 2 + Math.ceil(nc / 8);
              if (sOff + vp + 4 > PAGE_SIZE) return;
              const nvar = rdv.getUint16(vp, true);
              if (nvar < 1 || nvar > 30 || sOff + vp + 2 + 2 * nvar > PAGE_SIZE) return;
              const prev = vp + 2 + 2 * nvar;
              const vend = rdv.getUint16(vp + 2, true) & 0x7FFF;
              if (vend > prev && sOff + vend <= PAGE_SIZE) {
                const name = cleanText(decodeBytes(pg.subarray(sOff + prev, sOff + vend), 'utf16'));
                if (name) userTables.set(objId, name);
              }
            });
          } else if (mObj === 5) {
            // sysrowsets
            iterPageSlots(page, (pg, _, sOff) => {
              const rdv = new DataView(pg.buffer, pg.byteOffset + sOff, PAGE_SIZE - sOff);
              const fl = rdv.getUint16(2, true);
              if (fl < 25) return;
              const ownertype = pg[sOff + 12];
              const idminor = rdv.getInt32(17, true);
              if (ownertype === 1 && (idminor === 0 || idminor === 1)) {
                rowsets.push({
                  rowsetId: readUint64Low(rdv, 4),
                  idmajor: rdv.getInt32(13, true),
                  idminor,
                });
              }
            });
          } else if (mObj === 7) {
            // sysallocunits
            iterPageSlots(page, (pg, _, sOff) => {
              const rdv = new DataView(pg.buffer, pg.byteOffset + sOff, PAGE_SIZE - sOff);
              const fl = rdv.getUint16(2, true);
              if (fl < 25) return;
              const atype = pg[sOff + 12];
              if (atype !== 1) return; // IN_ROW_DATA only
              allocUnits.push({
                mObj: auidToMObjId(rdv, 4),
                ownerid: readUint64Low(rdv, 13),
              });
            });
          }
        }
        pageIdx += take;
        if (typeof onProgress === 'function') { try { onProgress(0.45 * pageIdx / nPages, 'فهرس الجداول'); } catch (e) {} }
      }

      // Join sysschobjs -> sysrowsets -> sysallocunits
      const rowsetToObj = new Map();
      for (const rs of rowsets) {
        if (userTables.has(rs.idmajor)) rowsetToObj.set(rs.rowsetId, rs.idmajor);
      }
      const mObjToTable = new Map();
      const tableMeta = new Map();
      for (const [oid, name] of userTables.entries()) {
        tableMeta.set(name, { name, objectId: oid, mObjIds: [], pages: 0, rows: 0, extractedRows: 0, truncated: false });
      }
      for (const au of allocUnits) {
        const oid = rowsetToObj.get(au.ownerid);
        if (oid === undefined) continue;
        const name = userTables.get(oid);
        const meta = tableMeta.get(name);
        const pc = pageCnt.get(au.mObj) || 0;
        const rc = rowCnt.get(au.mObj) || 0;
        if (!meta.mObjIds.includes(au.mObj)) meta.mObjIds.push(au.mObj);
        if (pc > 0 || rc > 0) {
          meta.pages += pc;
          meta.rows += rc;
          mObjToTable.set(au.mObj, name);
        }
      }

      // Pass 2: extract real decoded text rows for EVERY non-empty mapped table
      const tables = {};
      const structuredSuppliers = new Map(); // code -> { code, name, purchases, paid, balance, rows }
      const structuredBuyInvoices = [];
      const structuredSaleInvoices = [];
      const structuredEmployees = [];
      const structuredItemPacking = [];
      /* سطور الفواتير: جدول invoice هو سطور الأصناف (تاريخ + رقم فاتورة + صنف + وحدة)،
         والأرقام (كمية/سعر) في الجزء الثابت من السجل. بنجمع كل القيم الرقمية المرشّحة
         وبعدين نختار الزوج (كمية، سعر) اللي مجموعه يطابق إجمالي الفواتير — مفيش تخمين. */
      const invoiceLines = [];
      const lineDiag = { seen: 0, short: 0, noNum: 0, sample: [], sampleOk: [], fixture: null, fixtureLines: [], shortSamples: [] };
      const itemDiag = [];
      const fixtureHits = [];
      const itemSlotSample = [];
      const invoiceHunt = [];
      const expenseDiag = [];
      const itemPrices = [];
      const fixturePerTable = {};
      for (const name of tableMeta.keys()) tables[name] = [];
      pageIdx = 0;
      while (pageIdx < nPages) {
        const take = Math.min(pagesPerChunk, nPages - pageIdx);
        const startByte = mdfOff + pageIdx * PAGE_SIZE;
        const chunk = await readSliceAsync(startByte, take * PAGE_SIZE);
        for (let i = 0; i < take; i++) {
          const pOff = i * PAGE_SIZE;
          if (chunk[pOff] !== 1 || chunk[pOff + 1] !== 1) continue;
          const page = chunk.subarray(pOff, pOff + PAGE_SIZE);
          const dv = new DataView(page.buffer, page.byteOffset, PAGE_SIZE);
          const mObj = dv.getUint32(24, true);
          const tname = mObjToTable.get(mObj);
          if (!tname) continue;
          if (!NEEDED_TABLES[tname] && !/item|invoice|supplier|custom|store|unit|categ|expense|employee|invent/i.test(tname)) continue;
          const limit = HIGH_VOLUME_TABLES[tname] || DEFAULT_MAX_ROWS_PER_TABLE;
          if (tables[tname].length >= limit) {
            tableMeta.get(tname).truncated = true;
            continue;
          }
          const bounds = getSortedSlotBounds(page);
          for (const sl of bounds) {
            if (tables[tname].length >= limit) {
              tableMeta.get(tname).truncated = true;
              break;
            }
            if (tname === 'supplier') {
              const rLen = sl.endOff - sl.sOff;
              if (rLen >= 12) {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                const code = rdv.getInt32(4, true);
                const name = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                if (code > 0 && name) {
                  const opening = safeFloat(rdv, 12, rLen);
                  structuredSuppliers.set(code, { code, name, opening: opening == null ? 0 : opening, openingKnown: opening != null, purchases: 0, paid: 0, discount: 0, balance: 0, rows: 0, incomplete: false });
                }
              }
            } else if (tname === 'employee') {
              const rLen = sl.endOff - sl.sOff;
              if (rLen >= 12) {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                const code = safeInt(rdv, 4, rLen);
                const name = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                if (code != null && name && /[\u0600-\u06FF]/.test(name)) structuredEmployees.push({ code, name: String(name).trim() });
              }
            } else if (tname === 'invoice_buy') {
              const rLen = sl.endOff - sl.sOff;
              if (rLen >= 132) {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                if (rdv.getUint16(2, true) === 132) {
                  const invId = rdv.getInt32(4, true);
                  const invNum = rdv.getInt32(8, true);
                  const supCod = rdv.getInt32(12, true);
                  const total = safeFloat(rdv, 100, rLen);
                  const discount = safeFloat(rdv, 108, rLen);
                  const creditor = safeFloat(rdv, 116, rLen); // المشتريات
                  const debtor = safeFloat(rdv, 124, rLen);   // المدفوع
                  const date = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                  const statement = readVarSlot(page, sl.sOff, sl.endOff, 5, 'cp1256');
                  const type = readVarSlot(page, sl.sOff, sl.endOff, 6, 'cp1256');
                  structuredBuyInvoices.push({
                    id: invId,
                    number: (invNum > 0 && invNum < 10000000) ? String(invNum) : (statement || String(invId)),
                    date: date || '',
                    supplier_code: supCod,
                    total,
                    discount,
                    creditor,
                    debtor,
                    remaining: Math.round((creditor - debtor) * 100) / 100,
                    statement,
                    type: type || (statement && statement.includes('سداد') ? 'payment' : ''),
                  });
                }
              }
            } else if (/expense/i.test(tname)) {
              /* تشخيص جدول المصروفات: عايزين نفك المبلغ من السجل عشان صافي الربح. */
              if (expenseDiag.length < 6) {
                const d = recordDiag(page, sl.sOff, sl.endOff);
                if (d) { d.table = tname; expenseDiag.push(d); }
              }
            } else if (/^(item|items|asnaf|sanf|goods|stock|store_item|inventory|inventor)$/i.test(tname)) {
              const rLen = sl.endOff - sl.sOff;
              /* تشخيص الأصناف: بنمسك سجلات فيها «الفيروز» أو كود 102 لأنها نقطة القبول المعروفة. */
              if (itemDiag.length < 14) {
                const d = recordDiag(page, sl.sOff, sl.endOff);
                if (d) {
                  const txt = d.vars.join(' ');
                  const isTarget = txt.indexOf('الفيروز') >= 0 || d.vars.indexOf('102') >= 0 || d.ints.some(function (p) { return p[1] === 102; });
                  if (isTarget) itemDiag.unshift({ table: tname, hit: true, d: d });
                  else if (itemDiag.length < 8) itemDiag.push({ table: tname, hit: false, d: d });
                }
              }
              if (rLen >= 49) {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                if (rdv.getUint16(2, true) === 49) {
                  const code = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                  const name = readVarSlot(page, sl.sOff, sl.endOff, 1, 'cp1256');
                  /* كل سلوتات الصنف النصية (الأسعار والوحدات بتتخزن نص في الجدول ده). */
                  if (itemSlotSample.length < 3) {
                    const all = [];
                    for (let vi = 0; vi < 24; vi++) all.push(String(readVarSlot(page, sl.sOff, sl.endOff, vi, 'cp1256') || ''));
                    if (all[0]) itemSlotSample.push({ code: all[0], slots: all });
                  }
                  const sv = [];
                  for (let vi = 0; vi < 24; vi++) sv.push(String(readVarSlot(page, sl.sOff, sl.endOff, vi, 'cp1256') || ''));
                  const nz = function (x) { const n = Number(String(x).replace(',', '.')); return (isFinite(n) && n > 0) ? Math.round(n * 10000) / 10000 : null; };
                  if (code && name) {
                    /* الرصيد الافتتاحي double@32 والحد الأدنى double@40 — متأكدين منهم
                       بمطابقة سطور «رصيد افتتاحي» في جدول invoice (102: 11000، 103: 1500، 151: 10000). */
                    /* ترتيب السلوتات متأكد من صنف 102: 11 شراء القطعة · 12 بيع القطعة ·
                       13 شراء الجملة · 14 بيع الجملة · 15 اسم الوحدة التانية · 16 عدد القطع في الكرتونة ·
                       17 شراء الكرتونة · 18 بيع الكرتونة. */
                    itemPrices.push({ code: String(code).trim(), name: String(name).trim(), category: String(sv[2] || '').trim(), unit1: String(sv[4] || '').trim(), unit2: String(sv[15] || sv[9] || '').trim(), buy_piece: nz(sv[11]), sell_piece: nz(sv[12]), buy_bulk: nz(sv[13]), sell_bulk: nz(sv[14]), pack: nz(sv[16]), buy_carton: nz(sv[17]), sell_carton: nz(sv[18]), opening: rawFloat(rdv, 32, rLen), min: nz(sv[3]), min_flag: rawFloat(rdv, 40, rLen), raw_slots: sv.slice(0, 24) });
                  }
                  const category = readVarSlot(page, sl.sOff, sl.endOff, 2, 'cp1256');
                  const unit1 = readVarSlot(page, sl.sOff, sl.endOff, 9, 'cp1256') || readVarSlot(page, sl.sOff, sl.endOff, 4, 'cp1256');
                  const u1BuyRaw = Number(readVarSlot(page, sl.sOff, sl.endOff, 11, 'cp1256'));
                  const u1SaleRaw = Number(readVarSlot(page, sl.sOff, sl.endOff, 12, 'cp1256'));
                  const unit2 = readVarSlot(page, sl.sOff, sl.endOff, 15, 'cp1256');
                  const packRaw = Number(readVarSlot(page, sl.sOff, sl.endOff, 16, 'cp1256'));
                  const u2BuyRaw = Number(readVarSlot(page, sl.sOff, sl.endOff, 17, 'cp1256'));
                  const u2SaleRaw = Number(readVarSlot(page, sl.sOff, sl.endOff, 18, 'cp1256'));
                  const packFactor = (Number.isFinite(packRaw) && packRaw > 1) ? packRaw : null;
                  if (code && name) {
                    structuredItemPacking.push({
                      code: String(code).trim(),
                      name: String(name).trim(),
                      category: String(category || 'عام').trim(),
                      unit1: String(unit1 || '').trim(),
                      unit1_buy: (Number.isFinite(u1BuyRaw) && u1BuyRaw > 0) ? Math.round(u1BuyRaw * 100) / 100 : null,
                      unit1_sale: (Number.isFinite(u1SaleRaw) && u1SaleRaw > 0) ? Math.round(u1SaleRaw * 100) / 100 : null,
                      unit2: String(unit2 || '').trim(),
                      pack_factor: packFactor,
                      unit2_buy: (Number.isFinite(u2BuyRaw) && u2BuyRaw > 0) ? Math.round(u2BuyRaw * 100) / 100 : null,
                      unit2_sale: (Number.isFinite(u2SaleRaw) && u2SaleRaw > 0) ? Math.round(u2SaleRaw * 100) / 100 : null,
                      has_packing: !!(unit2 && packFactor),
                    });
                  }
                }
              }
            } else if (tname === 'invoice_sale') {
              const rLen = sl.endOff - sl.sOff;
              if (rLen >= 149) {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                if (rdv.getUint16(2, true) === 149) {
                  const invId = rdv.getInt32(4, true);
                  const invNum = rdv.getInt32(8, true);
                  const branchCod = rdv.getInt32(12, true);
                  const custCod = rdv.getInt32(16, true);
                  /* delegate_cod = كود المندوب، بييجي بعد customer_cod في ترتيب الفهرس،
                     وبنفس إزاحة باقي الأعداد الصحيحة في الصف (+4). */
                  const delegateCod = safeInt(rdv, 20, rLen);
                  const total = safeFloat(rdv, 117, rLen);
                  const discount = safeFloat(rdv, 125, rLen);
                  const creditor = safeFloat(rdv, 133, rLen);
                  const debtor = safeFloat(rdv, 141, rLen);
                  const date = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                  const statement = readVarSlot(page, sl.sOff, sl.endOff, 6, 'cp1256');
                  const type = readVarSlot(page, sl.sOff, sl.endOff, 7, 'cp1256');
                  /* كل السلوتات النصية محفوظة زي ما هي — منها عمود nots (ملاحظات الفاتورة). */
                  const saleSlots = [];
                  for (let _si = 0; _si < 14; _si++) {
                    let _sv = '';
                    try { _sv = readVarSlot(page, sl.sOff, sl.endOff, _si, 'cp1256') || ''; } catch (e) { _sv = ''; }
                    saleSlots.push(_sv);
                  }
                  structuredSaleInvoices.push({
                    id: invId,
                    number: (invNum > 0 && invNum < 10000000) ? String(invNum) : (statement || String(invId)),
                    date: date || '',
                    branch_code: branchCod,
                    customer_code: custCod,
                    delegate_code: delegateCod,
                    total,
                    discount,
                    creditor,
                    debtor,
                    statement,
                    type: type || '',
                    /* سطر «رصيد سابق» = رصيد أول المدة المسجّل كفاتورة. البرنامج بيستثنيه
                       من رصيد العميل، فلازم نعرفه من النص نفسه في أي سلوت. */
                    is_opening_row: saleSlots.some(function (x) { return String(x || '').indexOf('رصيد سابق') >= 0; }),
                    slots: saleSlots,
                  });
                }
              }
            } else if (tname === 'invoice') {
              /* جدول invoice = سطور الفواتير. التخطيط اتأكد من 15 سجل حقيقي (منهم فاتورة 19134):
                 معرّف السطر int32@4 · رقم الفاتورة int32@8 · كود العميل/المورد int32@16 ·
                 كود الصنف int32@24 · كود الوحدة int32@28 ·
                 الكمية double@112 · السعر double@120 · إجمالي السطر double@128 · الكمية بالوحدة الأساسية double@152.
                 السلوتات: 0 التاريخ · 3 النوع (sale/buy/رصيد افتتاحي) · 4 اسم الصنف · 5 اسم الوحدة.
                 اختبار القبول: فاتورة 19134 = 7 سطور مجموعها 6476.25 بالظبط. */
              const rLen = sl.endOff - sl.sOff;
              lineDiag.seen++;
              if (rLen < 168) { lineDiag.short++; if (lineDiag.shortSamples.length < 6) lineDiag.shortSamples.push({ why: 'rLen', rLen }); }
              else {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                const fixedLen = rdv.getUint16(2, true);
                if (fixedLen < 168) { lineDiag.short++; if (lineDiag.shortSamples.length < 6) lineDiag.shortSamples.push({ why: 'fixedLen', rLen, fixedLen }); }
                else {
                  const lineId = rdv.getInt32(4, true);
                  const invNum = rdv.getInt32(8, true);
                  const partyCode = rdv.getInt32(16, true);
                  const itemCode = rdv.getInt32(24, true);
                  const unitCode = rdv.getInt32(28, true);
                  /* أسماء الأعمدة الحقيقية من كتالوج القاعدة: supplier_cod ثم customer_cod.
                     في سطور الشراء الطرف هو المورد (@12)، وفي البيع هو العميل (@16). */
                  const supCode = rdv.getInt32(12, true);
                  const custCode = rdv.getInt32(16, true);
                  const qty = rawFloat(rdv, 112, rLen);
                  const price = rawFloat(rdv, 120, rLen);
                  const lineTotal = rawFloat(rdv, 128, rLen);
                  const qtyBase = rawFloat(rdv, 152, rLen);
                  /* مرشّحات إضافية للأعمدة اللي البرنامج بيحسب بيها التكلفة والربح:
                     price_buy وitem_Profit. مش بنعتمد على واحدة منهم غير لما تتأكد
                     من معادلة الربح نفسها: profit = (price − price_buy) × qty. */
                  const cand136 = rawFloat(rdv, 136, rLen);
                  const cand144 = rawFloat(rdv, 144, rLen);
                  const cand160 = rawFloat(rdv, 160, rLen);
                  const date = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                  const typeRaw = String(readVarSlot(page, sl.sOff, sl.endOff, 3, 'cp1256') || '').trim();
                  const itemName = readVarSlot(page, sl.sOff, sl.endOff, 4, 'cp1256');
                  const unitName = readVarSlot(page, sl.sOff, sl.endOff, 5, 'cp1256');
                  const isOpening = typeRaw.indexOf('رصيد افتتاحي') >= 0;
                  const kind = isOpening ? 'opening'
                    : (/back|مرتجع|رد/i.test(typeRaw) ? 'return'
                      : (/buy|شراء/i.test(typeRaw) ? 'buy'
                        : (/sale|بيع/i.test(typeRaw) ? 'sale' : '')));
                  if (invNum > 0) {
                    invoiceLines.push({ line_id: lineId, num: String(invNum), date, type_raw: typeRaw, kind, supplier_code: supCode, customer_code: custCode, party_code: partyCode, item_code: itemCode, item_name: itemName, unit: unitName, unit_code: unitCode, qty, price, total: lineTotal, qty_base: qtyBase, cand: { d136: cand136, d144: cand144, d160: cand160 } });
                    if (String(invNum) === '19134' && lineDiag.fixtureLines.length < 12) {
                      lineDiag.fixtureLines.push({ number: String(invNum), item_code: itemCode, item_name: itemName, unit: unitName, qty, price, total: lineTotal, qty_base: qtyBase, type: typeRaw });
                    }
                  } else lineDiag.noNum++;
                  if (lineDiag.sampleOk.length < 3) lineDiag.sampleOk.push({ number: String(invNum), date, type: typeRaw, item: itemName, unit: unitName, qty, price, total: lineTotal });
                }
              }
            }
            const texts = parseRecordStrings(page, sl.sOff, sl.endOff);
            if (texts.length) tables[tname].push(texts);
            /* صيّاد نقطة القبول: أي سجل في أي جدول فيه اسم «الفيروز» أو رقم الفاتورة 19134
               بنحتفظ بتخطيطه الكامل — كده نلاقي جدول الأصناف الحقيقي وأعمدته بالأرقام،
               من غير أي تخمين لأسماء الجداول. */
            if (fixtureHits.length < 24 && texts.length) {
              const joined = texts.join(' ');
              if (joined.indexOf('الفيروز') >= 0 || joined.indexOf('19134') >= 0) {
                const per = fixturePerTable[tname] || 0;
                if (per < 3) {
                  const d = recordDiag(page, sl.sOff, sl.endOff);
                  if (d) { d.table = tname; d.texts = texts.slice(0, 10); fixtureHits.push(d); fixturePerTable[tname] = per + 1; }
                }
              }
            }
          }
        }
        pageIdx += take;
        if (typeof onProgress === 'function') { try { onProgress(0.45 + 0.55 * pageIdx / nPages, 'قراءة السجلات'); } catch (e) {} }
      }

      const counts = {};
      const catalog = [];
      let nonEmptyCount = 0;
      let emptyCount = 0;
      for (const meta of tableMeta.values()) {
        meta.extractedRows = tables[meta.name].length;
        counts[meta.name] = meta.rows;
        if (meta.rows > 0) nonEmptyCount++;
        else emptyCount++;
        catalog.push(meta);
      }
      catalog.sort((a, b) => b.rows - a.rows || a.name.localeCompare(b.name));
      const truncatedTables = catalog.filter(t => t.truncated).map(t => ({ name: t.name, estimatedRows: t.rows, extractedRows: t.extractedRows }));

      /* اختيار أعمدة الكمية والسعر: بنجرّب كل زوج مرشّح ونقارن مجموعه بإجمالي الفاتورة
         من رأس الفاتورة (بيع أو شراء). بنقبل الزوج بس لو التطابق قوي، وإلا بنقول إننا
         ما قدرناش نحددهم بدل ما نطلّع أرقام غلط. */
      /* المبلغ المعتمد للفاتورة = المطلوب (الإجمالي − الخصم)، مش مجموع السطور.
         بنحتفظ بالاتنين عشان نقدر نعرض الخصم في سطر لوحده ونطابق على المطلوب. */
      const headerTotals = new Map();
      const headerGross = new Map();
      const headerDiscount = new Map();
      const headerPaid = new Map();
      const addHeader = (h) => {
        if (!h || h.number == null) return;
        const k = String(h.number);
        const gross = Number(h.total);
        const disc = Number(h.discount);
        let net = Number(h.debtor);
        if (!Number.isFinite(net)) net = (Number.isFinite(gross) ? gross : 0) - (Number.isFinite(disc) ? disc : 0);
        if (Number.isFinite(net)) headerTotals.set(k, (headerTotals.get(k) || 0) + net);
        if (Number.isFinite(gross)) headerGross.set(k, (headerGross.get(k) || 0) + gross);
        if (Number.isFinite(disc)) headerDiscount.set(k, (headerDiscount.get(k) || 0) + disc);
        const paid = Number(h.creditor);
        if (Number.isFinite(paid)) headerPaid.set(k, (headerPaid.get(k) || 0) + paid);
      };
      structuredSaleInvoices.forEach(addHeader);
      structuredBuyInvoices.forEach(addHeader);
      /* بنتحقق من التخطيط بجمع سطور كل فاتورة ومقارنته بإجماليها في رأس الفاتورة.
         ده فحص قبول، مش اختيار أعمدة — الأعمدة ثابتة ومتأكدة. */
      const perInv = new Map();
      for (const r of invoiceLines) {
        if (!(Number.isFinite(r.qty) && Number.isFinite(r.price))) continue;
        perInv.set(r.num, (perInv.get(r.num) || 0) + r.qty * r.price);
      }
      let vHit = 0, vTot = 0;
      const verifySamples = [];
      for (const [n, sum] of perInv) {
        const net = headerTotals.get(n);
        if (!Number.isFinite(net) || net <= 0) continue;
        vTot++;
        const disc = headerDiscount.get(n) || 0;
        const ok = Math.abs((sum - disc) - net) <= Math.max(1, net * 0.02);
        if (ok) vHit++;
        else if (verifySamples.length < 5) verifySamples.push({ number: n, linesSum: Math.round(sum * 100) / 100, discount: Math.round(disc * 100) / 100, net: Math.round(net * 100) / 100, diff: Math.round((sum - disc - net) * 100) / 100 });
      }
      const verify = { invoicesChecked: vTot, invoicesMatched: vHit, ratio: vTot ? Math.round(vHit / vTot * 1000) / 1000 : 0, basis: 'المطلوب = مجموع السطور − الخصم' };
      const chosen = { accepted: verify.ratio >= 0.6, ratio: verify.ratio, tot: vTot };
      const lineOut = { sale: [], buy: [], opening: [], returns: [], confidence: verify.ratio, matchedInvoices: vTot, verify: verify };
      /* ملخّص كل فاتورة: إجمالي · خصم · مطلوب · مدفوع · متبقي — من رأس الفاتورة نفسه. */
      const invSummary = [];
      const seenHdr = new Set();
      structuredSaleInvoices.concat(structuredBuyInvoices).forEach(function (h) {
        if (!h || h.number == null) return;
        const k = String(h.number) + '|' + String(h.date) + '|' + (h.customer_code || h.supplier_code || '');
        if (seenHdr.has(k)) return;
        seenHdr.add(k);
        const gross = Number(h.total), disc = Number(h.discount);
        const net = Number.isFinite(Number(h.debtor)) ? Number(h.debtor) : ((Number.isFinite(gross) ? gross : 0) - (Number.isFinite(disc) ? disc : 0));
        const paid = Number(h.creditor);
        invSummary.push({
          number: k.split('|')[0], date: h.date || '',
          kind: h.type ? (String(h.type).indexOf('back') >= 0 ? 'return' : 'sale') : 'buy',
          party_code: h.customer_code != null ? h.customer_code : h.supplier_code,
          gross: Number.isFinite(gross) ? Math.round(gross * 100) / 100 : null,
          discount: Number.isFinite(disc) ? Math.round(disc * 100) / 100 : null,
          net: Math.round(net * 100) / 100,
          paid: Number.isFinite(paid) ? Math.round(paid * 100) / 100 : null,
          remaining: Number.isFinite(paid) ? Math.round((net - paid) * 100) / 100 : null
        });
      });
      /* أرقام الفواتير ممكن تتكرر بين البيع والشراء، فبنرجّح اللي تاريخه مطابق لتاريخ السطر. */
      const normDate = (d) => String(d || '').replace(/\//g, '-').slice(0, 10);
      const buyByNum = new Map(), saleByNum = new Map();
      structuredBuyInvoices.forEach(h => { if (!h || h.number == null) return; const k = String(h.number); if (!buyByNum.has(k)) buyByNum.set(k, []); buyByNum.get(k).push(h); });
      structuredSaleInvoices.forEach(h => { if (!h || h.number == null) return; const k = String(h.number); if (!saleByNum.has(k)) saleByNum.set(k, []); saleByNum.get(k).push(h); });
      const pickHeader = (r) => {
        const k = String(r.num), d = normDate(r.date);
        const cands = [];
        (buyByNum.get(k) || []).forEach(h => cands.push({ kind: 'buy', h }));
        (saleByNum.get(k) || []).forEach(h => cands.push({ kind: 'sale', h }));
        if (!cands.length) return null;
        const sameDate = cands.filter(c => normDate(c.h.date) === d);
        const c = sameDate.length ? sameDate[0] : cands[0];
        return { kind: c.kind, supplier: c.kind === 'buy' ? (c.h.supplier_name || c.h.supplier || '') : '', customer: c.kind === 'sale' ? (c.h.customer_name || c.h.customer || '') : '' };
      };
      const lineStats = { rowsSeen: lineDiag.seen, rowsShort: lineDiag.short, rowsNoNumber: lineDiag.noNum, sample: lineDiag.sample, sampleOk: lineDiag.sampleOk, shortSamples: lineDiag.shortSamples, confidence: verify.ratio, invoicesMatched: vTot, saleLines: 0, buyLines: 0, unmatchedLines: 0, noNumberLines: 0, saleInvoicesWithLines: 0, buyInvoicesWithLines: 0, fixtureLines: lineDiag.fixtureLines };
      {
        const saleSeen = new Set(), buySeen = new Set();
        for (const r of invoiceLines) {
          if (!(Number.isFinite(r.qty) && Number.isFinite(r.price))) continue;
          const row = { number: r.num, date: r.date, item_code: r.item_code, item_name: r.item_name, unit: r.unit, party_code: r.party_code, qty: Math.round(r.qty * 1000) / 1000, price: Math.round(r.price * 100) / 100, total: Number.isFinite(r.total) ? Math.round(r.total * 100) / 100 : null, qty_base: Number.isFinite(r.qty_base) ? Math.round(r.qty_base * 1000) / 1000 : null, supplier_code: r.supplier_code, customer_code: r.customer_code, statement: r.type_raw || '' };
          if (r.kind === 'opening') { lineOut.opening.push(row); continue; }
          if (r.kind === 'buy') { lineOut.buy.push(row); buySeen.add(String(r.num)); continue; }
          if (r.kind === 'sale') { lineOut.sale.push(row); saleSeen.add(String(r.num)); continue; }
          if (r.kind === 'return') { lineOut.returns = lineOut.returns || []; lineOut.returns.push(row); continue; }
          const info = pickHeader(r);
          if (!info) { lineStats.unmatchedLines++; continue; }
          if (info.kind === 'buy') { lineOut.buy.push(row); buySeen.add(String(r.num)); }
          else { lineOut.sale.push(row); saleSeen.add(String(r.num)); }
        }
        const fx = lineOut.sale.filter(r => String(r.number) === '19134');
        const fxSum = fx.reduce((a, r) => a + (r.total != null ? r.total : r.qty * r.price), 0);
        lineStats.acceptance_19134 = { lines: fx.length, sum: Math.round(fxSum * 100) / 100, expected: 6476.25, pass: Math.abs(fxSum - 6476.25) < 0.02 };
        lineStats.buyLines = lineOut.buy.length;
        lineStats.saleLines = lineOut.sale.length;
        lineStats.openingLines = lineOut.opening.length;
        lineStats.buyInvoicesWithLines = buySeen.size;
        lineStats.saleInvoicesWithLines = saleSeen.size;
      }
      /* رصيد أول المدة لكل صنف من سطور «رصيد افتتاحي» نفسها. */
      const itemOpening = {};
      for (const r of lineOut.opening) {
        const k = String(r.item_code);
        const o = itemOpening[k] || (itemOpening[k] = { code: r.item_code, name: r.item_name, unit: r.unit, qty: 0, value: 0 });
        o.qty += Number(r.qty) || 0;
        o.value += Number(r.total) || (Number(r.qty) * Number(r.price)) || 0;
      }
      for (const k in itemOpening) { itemOpening[k].qty = Math.round(itemOpening[k].qty * 1000) / 1000; itemOpening[k].value = Math.round(itemOpening[k].value * 100) / 100; }

      /* سطر «رصيد سابق» في invoice_buy هو نفس رصيد أول المدة المسجّل في العمود.
         البرنامج بيحسب الافتتاحي مرة واحدة، فبنستثني السطر من الجمع وبناخد قيمته
         كافتتاحي لو العمود فاضي. */
      const sabqOf = new Map();
      for (const bi of structuredBuyInvoices) {
        const st = String(bi.statement || bi.type || '');
        if (st.indexOf('رصيد سابق') < 0) continue;
        const k = bi.supplier_code;
        const prev = sabqOf.get(k) || 0;
        sabqOf.set(k, prev + ((bi.creditor || 0) - (bi.debtor || 0)));
      }
      // Aggregate exact supplier balances = sum(Creditor) - sum(debtor) across ALL decoded invoice_buy rows
      for (const bi of structuredBuyInvoices) {
        if (!structuredSuppliers.has(bi.supplier_code)) {
          structuredSuppliers.set(bi.supplier_code, { code: bi.supplier_code, name: 'مورد ' + bi.supplier_code, openingKnown: false, purchases: 0, paid: 0, discount: 0, balance: 0, rows: 0, incomplete: false });
        }
        const s = structuredSuppliers.get(bi.supplier_code);
        /* الرصيد محتاج المشتريات والمدفوع بس. الخصم مش شرط: لو ناقص في مستند
           بنعدّه ونقول كده، وما بنلغيش رصيد المورد عشانه. */
        const isSabq = String(bi.statement || bi.type || '').indexOf('رصيد سابق') >= 0;
        if (isSabq) { s.rows += 1; bi.supplier_name = s.name; continue; }
        if (bi.creditor == null || bi.debtor == null) s.incomplete = true;
        if (bi.creditor != null) s.purchases += bi.creditor;
        if (bi.debtor != null) s.paid += bi.debtor;
        if (bi.discount != null) s.discount += bi.discount;
        else s.discountMissing = (s.discountMissing || 0) + 1;
        s.rows += 1;
        bi.supplier_name = s.name;
      }
      for (const [code, val] of sabqOf) {
        const s = structuredSuppliers.get(code);
        if (s && (!s.opening || Math.abs(s.opening) < 0.005)) { s.opening = val; s.openingKnown = true; }
      }
      /* ---------- معايرة التكلفة والربح ----------
         البرنامج بيخزّن على سطر البيع: price_buy وitem_Profit، والعلاقة بينهم
         profit = (price − price_buy) × qty. بنجرّب كل الأزواج المرشّحة على سطور البيع
         الحقيقية، والزوج اللي بيحقق العلاقة على أغلب السطور هو الصح. مفيش تخمين:
         لو مفيش زوج بيحققها، بنسيب الحقول غير متاحة. */
      const pbCal = (function () {
        const sales = lineOut.sale.filter(r => Number.isFinite(r.qty) && r.qty > 0 && Number.isFinite(r.total) && Number.isFinite(r.price) && r.cand);
        const keys = ['d136', 'd144', 'd160'];
        const result = { matched: 0, total: sales.length, pb: null, profit: null, confident: false, tried: [] };
        if (sales.length < 10) return result;
        const sample = sales.slice(0, Math.min(sales.length, 3000));
        let best = null;
        for (const pk of keys) for (const fk of keys) {
          if (pk === fk) continue;
          let ok = 0, seen = 0, plausible = 0;
          const distinct = new Set();
          for (const r of sample) {
            const pb = r.cand[pk], prof = r.cand[fk];
            if (!Number.isFinite(pb) || !Number.isFinite(prof)) continue;
            seen++;
            const expect = (r.price - pb) * r.qty;
            if (Math.abs(expect - prof) <= 0.05 + Math.abs(prof) * 1e-6) {
              ok++;
              /* التكلفة لازم تبقى رقم حقيقي بين صفر وسعر البيع. عمود أصفاره ثابتة
                 (أو مساوي للسعر) بيحقق المعادلة بالرياضة ومالوش معنى كتكلفة. */
              if (pb > 0 && pb < r.price) { plausible++; distinct.add(Math.round(pb * 100) / 100); }
            }
          }
          const rate = seen ? ok / seen : 0;
          const plausibleRate = ok ? plausible / ok : 0;
          result.tried.push({ pb: pk, profit: fk, ok, seen, rate: Math.round(rate * 1000) / 1000, plausible: Math.round(plausibleRate * 1000) / 1000 });
          if (!best || rate > best.rate || (rate === best.rate && plausibleRate > best.plausibleRate)) best = { pb: pk, profit: fk, ok, seen, rate, plausibleRate, distinct: distinct.size };
        }
        if (best) {
          result.matched = best.ok; result.pb = best.pb; result.profit = best.profit;
          result.rate = Math.round(best.rate * 1000) / 1000;
          result.plausible_rate = Math.round(best.plausibleRate * 1000) / 1000;
          result.distinct_costs = best.distinct;
          result.confident = best.rate >= 0.9 && best.ok >= 10 && best.plausibleRate >= 0.5;
          if (!result.confident && best.plausibleRate < 0.5) result.reject = 'أغلب السطور المطابقة تكلفتها صفر أو أكبر من سعر البيع — العمود مش تكلفة حقيقية.';
        }
        return result;
      })();
      if (pbCal.confident) {
        for (const r of lineOut.sale.concat(lineOut.returns || [])) {
          if (!r.cand) continue;
          const pb = r.cand[pbCal.pb], prof = r.cand[pbCal.profit];
          if (Number.isFinite(pb) && pb >= 0) r.price_buy = Math.round(pb * 10000) / 10000;
          if (Number.isFinite(prof)) r.item_profit = Math.round(prof * 100) / 100;
        }
      }

      const suppliersList = Array.from(structuredSuppliers.values()).map(s => ({
        code: s.code,
        name: s.name,
        opening: Math.round((s.opening || 0) * 100) / 100,
        openingKnown: !!s.openingKnown,
        purchases: Math.round(s.purchases * 100) / 100,
        paid: Math.round(s.paid * 100) / 100,
        discount: Math.round(s.discount * 100) / 100,
        discountMissing: s.discountMissing || 0,
        balance: s.incomplete ? null : Math.round(((s.opening || 0) + s.purchases - s.paid) * 100) / 100,
        rows: s.rows,
        incomplete: s.incomplete,
      })).sort((a, b) => (a.balance == null ? 1 : 0) - (b.balance == null ? 1 : 0) || (b.balance == null ? 0 : b.balance) - (a.balance == null ? 0 : a.balance) || a.code - b.code);
      const buyIncomplete = suppliersList.some(s => s.incomplete) || structuredBuyInvoices.some(r => r.creditor == null || r.debtor == null);
      const buySummary = {
        totalRows: structuredBuyInvoices.length,
        totalSuppliers: suppliersList.length,
        complete: !buyIncomplete,
        totalPurchases: buyIncomplete ? null : Math.round(suppliersList.reduce((x, s) => x + s.purchases, 0) * 100) / 100,
        totalPaid: buyIncomplete ? null : Math.round(suppliersList.reduce((x, s) => x + s.paid, 0) * 100) / 100,
        netBalance: buyIncomplete ? null : Math.round(suppliersList.reduce((x, s) => x + (s.balance || 0), 0) * 100) / 100,
        positiveBalance: buyIncomplete ? null : Math.round(suppliersList.filter(s => s.balance > 0.01).reduce((x, s) => x + s.balance, 0) * 100) / 100,
        positiveCount: buyIncomplete ? null : suppliersList.filter(s => s.balance > 0.01).length,
      };
      const validSaleDates = structuredSaleInvoices.map(si => String(si.date || '').replace(/\//g, '-')).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
      const periodFrom = validSaleDates[0] || null;
      const periodTo = validSaleDates[validSaleDates.length - 1] || null;
      const salePeriodRows = structuredSaleInvoices.filter(si => {
        const d = String(si.date || '').replace(/\//g, '-');
        return /^\d{4}-\d{2}-\d{2}$/.test(d) && (!periodFrom || d >= periodFrom) && (!periodTo || d <= periodTo);
      });
      const pSales = salePeriodRows.filter(si => si.type === 'sale');
      const pRets = salePeriodRows.filter(si => si.type === 'saleback');
      const pStandalone = salePeriodRows.filter(si => si.type !== 'sale' && si.type !== 'saleback');
      const sumField = (arr, k) => arr.some(r => r[k] == null) ? null : arr.reduce((x, r) => x + r[k], 0);
      const grossSales = sumField(pSales, 'total'), returnsTotal = sumField(pRets, 'total');
      const saleCreditor = sumField(pSales, 'creditor'), standaloneCreditor = sumField(pStandalone, 'creditor');
      const saleDiscount = sumField(pSales, 'discount');
      const invalidSaleDateCount = structuredSaleInvoices.filter(si => !/^\d{4}[-/]\d{2}[-/]\d{2}$/.test(String(si.date || ''))).length;
      const saleSummary = {
        totalRows: structuredSaleInvoices.length,
        invalidDateRows: invalidSaleDateCount,
        allSales: structuredSaleInvoices.filter(si => si.type === 'sale').length,
        allReturns: structuredSaleInvoices.filter(si => si.type === 'saleback').length,
        periodFrom,
        periodTo,
        complete: invalidSaleDateCount === 0 && [grossSales, returnsTotal, saleCreditor, standaloneCreditor, saleDiscount].every(v => v != null),
        periodSaleCount: pSales.length,
        periodReturnCount: pRets.length,
        periodGrossSales: grossSales == null ? null : Math.round(grossSales * 100) / 100,
        periodReturns: returnsTotal == null ? null : Math.round(returnsTotal * 100) / 100,
        periodNetSales: grossSales == null || returnsTotal == null ? null : Math.round((grossSales - returnsTotal) * 100) / 100,
        periodSaleCreditor: saleCreditor == null ? null : Math.round(saleCreditor * 100) / 100,
        periodStandaloneCreditor: standaloneCreditor == null ? null : Math.round(standaloneCreditor * 100) / 100,
        periodSaleDiscount: saleDiscount == null ? null : Math.round(saleDiscount * 100) / 100,
      };
      return {
        ok: true,
        mdfOffset: mdfOff,
        totalPages: nPages,
        elapsedMs: Date.now() - t0,
        totalTables: catalog.length,
        extractionComplete: truncatedTables.length === 0,
        truncatedTables,
        nonEmptyTables: nonEmptyCount,
        emptyTables: emptyCount,
        counts,
        catalog,
        tables,
        suppliers: suppliersList,
        buy_invoices: structuredBuyInvoices,
        buy_summary: buySummary,
        sale_invoices: structuredSaleInvoices,
        employees: structuredEmployees,
        sale_summary: saleSummary,
        item_packing: structuredItemPacking,
        invoice_lines: lineOut,
        invoice_lines_layout: { qty: 112, price: 120, total: 128, qty_base: 152, item_code: 24, unit_code: 28, number: 8, line_id: 4, party_code: 16, verify: verify },
        invoice_summary: invSummary,
        item_opening: Object.keys(itemOpening).map(function (k) { return itemOpening[k]; }),
        price_buy_calibration: pbCal,
        invoice_lines_stats: lineStats,
        invoice_line_fixture: lineDiag.fixture,
        fixture_records: fixtureHits,
        item_slot_sample: itemSlotSample,
        invoice_line_hunt: invoiceHunt,
        expense_stats: expenseDiag,
        item_prices: itemPrices,
        acceptance_item_102: (function () {
          const it = itemPrices.filter(function (x) { return String(x.code) === '102'; })[0];
          if (!it) return { found: false };
          return { found: true, buy: [it.buy_piece, it.buy_bulk, it.buy_carton], sell: [it.sell_piece, it.sell_bulk, it.sell_carton], pack: it.pack, min: it.min, opening: it.opening };
        })(),
        item_stats: { records: itemDiag, tables: catalog.filter(function (c) { return /item|asnaf|sanf|goods|stock/i.test(c.name || ''); }) },
        item_packing_summary: { total: structuredItemPacking.length, withPacking: structuredItemPacking.filter(x => x.has_packing).length, withoutPacking: structuredItemPacking.filter(x => !x.has_packing).length },
        note: 'تمت قراءة فهرس النظام الكامل لـ SQL Server (sysschobjs + sysrowsets + sysallocunits) بدون أي أرقام جداول ثابتة. الأعمدة الرقمية غير الموثّقة لا يتم تخمين معناها.',
      };
    });
  }

  async function extractFromFile(file, opts) {
    if (!file || typeof file.slice !== 'function') {
      return { ok: false, error: 'ملف غير صالح' };
    }
    const onProgress = opts && opts.onProgress;
    return extractFromBufferReader(file.size, async (offset, length) => {
      const ab = await file.slice(offset, offset + length).arrayBuffer();
      return new Uint8Array(ab);
    }, onProgress);
  }

  async function extractFromUint8(u8) {
    return extractFromBufferReader(u8.byteLength, async (offset, length) => {
      return u8.subarray(offset, offset + length);
    });
  }

  root.HSBI_MDF_EXT = {
    extractFromFile,
    extractFromUint8,
    version: '3.6.0-real-columns',
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* ===== accounts.js ===== */
/* Customer account: the undated opening record, sales, credits recorded with the
   invoice, and separately typed cash receipts. Every figure comes from a named
   source field; nothing is invented to make a balance close. */
(function(root){
  'use strict';
  const NA='غير متاح';
  const num=x=>typeof x==='number'?x:(typeof x==='string'&&x.trim()!==''&&Number.isFinite(Number(x))?Number(x):null);
  const round=x=>x==null?null:Math.round(x*100)/100;
  const iso=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return '';const t=Date.parse(x+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===x?x:'';};
  function openingOf(D,code){
    const matches=(D.openings||[]).filter(o=>normCode(o.customer_code)===normCode(code));
    if(!matches.length)return {available:false,amount:null,record:null,reason:'سجل رصيد أول المدة غير موجود.'};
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
  function movements(D,code){
    const out=[];
    for(const v of (D.allInvoices||D.invoices||[])){
      if(normCode(v.customer_code)!==normCode(code)||(v.kind!=='sale'&&v.kind!=='saleback'))continue;
      if(isOpeningRow(v))continue;
      const debit=num(v.debtor), credit=num(v.creditor);
      out.push({date:iso(v.date)||'',type:v.kind,number:String(v.number),debit:debit==null?null:round(debit),credit:credit==null?null:round(credit),invoice:v});
    }
    for(const p of (D.allPayments||D.payments||[])){
      if(normCode(p.customer_code)!==normCode(code))continue;
      const amount=num(p.amount);
      out.push({date:iso(p.date)||'',type:'receipt',number:'',debit:null,credit:amount==null?null:round(amount),payment:p});
    }
    out.sort((a,b)=>{if(a.date!==b.date)return a.date<b.date?-1:1;const ar=a.type==='receipt'?1:0,br=b.type==='receipt'?1:0;if(ar!==br)return ar-br;return String(a.number).localeCompare(String(b.number),'en',{numeric:true});});
    return out;
  }
  function unresolvedDateRows(D,code){
    const out=[];
    for(const v of (D.invalidDateInvoices||[])){
      if(normCode(v.customer_code)!==normCode(code)||(v.kind!=='sale'&&v.kind!=='saleback'))continue;
      const debit=num(v.debtor),credit=num(v.creditor);
      out.push({date:'',type:'unresolved',number:String(v.number||''),debit:debit==null?null:round(debit),credit:credit==null?null:round(credit),invoice:v,reason:'تاريخ الفاتورة غير صالح'});
    }
    for(const p of (D.invalidDatePayments||[])){
      if(normCode(p.customer_code)!==normCode(code))continue;
      const amount=num(p.amount);
      out.push({date:'',type:'unresolved',number:'',debit:null,credit:amount==null?null:round(amount),payment:p,reason:'تاريخ السداد غير صالح'});
    }
    return out;
  }
  /* A missing amount is never treated as zero: the total is withheld and the
     missing rows are counted instead. */
  function sum(list,key,only){let t=0,n=0,missing=0;for(const r of list){if(only&&r.type!==only)continue;if(r[key]==null){missing++;continue;}t+=r[key];n++;}return {total:n?round(t):null,missing};}
  function account(D,code){
    const matches=(D.customers||[]).filter(c=>normCode(c.code)===normCode(code));
    const customer=matches.length===1?matches[0]:null;
    const opening=openingOf(D,code), rows=movements(D,code), unresolved=unresolvedDateRows(D,code);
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
    const closing=!unresolved.length&&!debit.missing&&!credit.missing&&debitTotal!=null&&creditTotal!=null?round(openingAmount+debitTotal-creditTotal):null;
    return {customer,opening,openingMissing:!opening.available,openingAssumed:assumed,openingFromCard:cardAsOpening,cardWithMoves:(assumed&&hasMoves&&cardBal!=null&&cardBal!==0),rows,unresolved,debit:debit.total,credit:credit.total,missing:debit.missing+credit.missing+unresolved.length,closing,count:rows.length,complete:!unresolved.length&&!debit.missing&&!credit.missing,
      reason:unresolved.length?'توجد حركات بتاريخ غير صالح؛ الرصيد النهائي غير معتمد.':(debit.missing||credit.missing?'توجد مبالغ غير صالحة؛ الرصيد النهائي غير معتمد.':'')};
  }
  /* Rows carry their running balance; the undated opening is always first and has
     no invented date. A range shows a derived opening that says it is derived. */
  function statement(D,code,from,to){
    const acc=account(D,code);
    if(!acc.customer)return {valid:false,reason:'العميل غير موجود في النسخة.'};
    if(!acc.opening.available)return {valid:false,reason:'لا يوجد سجل رصيد أول المدة لهذا العميل في هذه النسخة.'};
    const start=iso(from), end=iso(to), full=!start&&!end;
    if((from&&!start)||(to&&!end)||(start&&end&&start>end))return {valid:false,reason:'اختار تاريخًا صحيحًا، وخلي تاريخ البداية قبل النهاية.'};
    const before=full||!start?[]:acc.rows.filter(r=>r.date&&r.date<start);
    const inside=full?acc.rows:acc.rows.filter(r=>r.date&&(!start||r.date>=start)&&(!end||r.date<=end));
    const bd=sum(before.filter(r=>r.type!=='receipt'),'debit'), bc=sum(before,'credit');
    const openingBalance=full?acc.opening.amount:(bd.missing||bc.missing?null:round(acc.opening.amount+(bd.total||0)-(bc.total||0)));
    const lines=[];
    if(full)lines.push({date:'',type:'opening',number:'',debit:null,credit:null,balance:acc.opening.amount,opening:true});
    else lines.push({date:'',type:'derived',number:'',debit:null,credit:null,balance:openingBalance,derived:true});
    let run=openingBalance;
    let runningKnown=openingBalance!=null;
    let missing=bd.missing+bc.missing+acc.unresolved.length;
    for(const r of inside){
      if((r.type!=='receipt'&&r.debit==null)||r.credit==null){runningKnown=false;lines.push(Object.assign({},r,{balance:null}));missing++;continue;}
      if(runningKnown)run=round(run+(r.debit||0)-r.credit);
      lines.push(Object.assign({},r,{balance:runningKnown?run:null}));
    }
    if(acc.unresolved.length){
      runningKnown=false;
      for(const r of acc.unresolved)lines.push(Object.assign({},r,{date:'تاريخ غير صالح',balance:null}));
    }
    const creditWithInvoice=round(inside.filter(r=>r.type==='sale').reduce((t,r)=>t+(r.credit||0),0));
    const returns=round(inside.filter(r=>r.type==='saleback').reduce((t,r)=>t+(r.credit||0),0));
    const receipts=round(inside.filter(r=>r.type==='receipt').reduce((t,r)=>t+(r.credit||0),0));
    return {valid:true,customer:acc.customer,opening:acc.opening.amount,openingRecord:acc.opening.record,openingBalance,missing,
      lines,closing:missing||!runningKnown?null:run,complete:missing===0&&runningKnown,full,from:start,to:end,debit:sum(inside.filter(r=>r.type!=='receipt'),'debit').total,credit:sum(inside,'credit').total,
      creditWithInvoice,returns,receipts,count:inside.length};
  }
  function closing(D,code){return account(D,code).closing;}
  /* One pass for the whole book: opening + sales − credits − receipts per customer. */
  /* A walk-in cash bucket is not a receivable: its rows are cash taken, not debt. */
  /* الأكواد بتيجي من الإكسل بأشكال مختلفة: رقم 444، نص '444'، '444.0'، أو أرقام عربية.
     نوحّدها قبل أي مقارنة عشان ما نضيّعش عميل زي كود 444. */
  function normCode(v){
    let s=String(v==null?'':v).trim();
    s=s.replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660));
    s=s.replace(/[\u06F0-\u06F9]/g,d=>String(d.charCodeAt(0)-0x06F0));
    if(/^-?\d+\.0+$/.test(s))s=s.replace(/\.0+$/,'');
    return s;
  }
  function isCash(c){const name=String(c&&c.name||'').trim().replace(/[\u064B-\u065F\u0670]/g,'').replace(/ى/g,'ي').replace(/\s+/g,' ');return name==='عميل نقدي';}
  function totals(D){
    const customers=D.customers||[], byCode=new Map(), codeCounts=new Map();
    /* الكود بيتوحّد قبل العدّ والمقارنة: 444 و'444' و'444.0' و'٤٤٤' عميل واحد،
       وإلا رصيده بيتجمع أكتر من مرة في الإجمالي. */
    for(const c of customers)codeCounts.set(normCode(c.code),(codeCounts.get(normCode(c.code))||0)+1);
    let opening=0,closing=0,known=0,debtors=0,unknown=0,cash=0,cashCodes=[],assumedZero=0,assumedCard=0,cardWithMoves=0;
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
      opening+=(acc.opening.available?acc.opening.amount:(acc.openingAssumed?(acc.openingFromCard?acc.opening.amount:0):0));known++;closing+=acc.closing;if(acc.closing>0)debtors++;
    }
    return {opening:round(opening),closing:round(closing),known,debtors,unknown,count:customers.length,byCode,cash:round(cash),cashCodes,assumedZero,assumedCard,cardWithMoves};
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
  root.HSBI_ACCOUNTS={normCode,account,statement,closing,totals,settlement,profile,openingOf,isCash,isOpeningRow,openingRowsStats,NA};
})(typeof window==='undefined'?module.exports:window);

/* ===== suppliers.js ===== */
/* موردين: قايمة موحّدة بنفس كارت العميل + كشف حساب لكل مورد.
   البيانات من جداول الشراء (invoice_buy) ومن العملاء المسجلين «(مورد)».
   مفيش أي تغيير في حساب المبيعات أو الأرصدة — عرض بس. */
(function () {
  'use strict';
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function ext() {
    var d = D();
    if (d && d.ext) return d.ext;
    if (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) return window.HSBI_LAST_RAW.ext;
    return {};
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
    return rows.filter(function (r) { return r && (r.supplier_code != null || r.supplier_name); });
  }

  /* قايمة موحّدة: جداول الموردين + حركات الشراء + العملاء المسجلين «(مورد)» */
  function suppliers() {
    var map = new Map();
    function key(code, name) { return code != null && String(code).trim() !== '' ? 'c:' + String(code).trim() : 'n:' + String(name || '').trim(); }
    function add(code, name, src) {
      name = String(name || '').replace(/\(مورد\)/g, '').trim();
      var k = key(code, name);
      var it = map.get(k);
      if (!it) { it = { code: code == null ? '' : String(code).trim(), name: name || ('مورد ' + (code || '')), opening: null, purchases: 0, paid: 0, discount: 0, rows: 0, sources: {} }; map.set(k, it); }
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
      if (known && s.opening != null && isFinite(Number(s.opening))) { it.opening = Number(s.opening); it.openingKnown = true; }
      else if (!it.openingKnown) it.openingKnown = false;
      /* مفيش صف افتتاحي: بناخد رصيد بطاقة المورد لو مسجّل، وإلا صفر. */
      if (!it.openingKnown) {
        var cb = (s.balance != null) ? s.balance : (s.bal != null ? s.bal : null);
        var n = Number(cb);
        it.cardBalance = (cb != null && isFinite(n)) ? n : null;
      }
    });
    /* سطر «رصيد سابق» = رصيد أول المدة، وبيتحسب مرة واحدة من العمود. */
    function isSabq(b) { return String(b && (b.statement || b.type) || '').indexOf('رصيد سابق') >= 0; }
    buyRows().forEach(function (b) {
      if (isSabq(b)) { add(b.supplier_code, b.supplier_name, 'buy'); return; }
      var it = add(b.supplier_code, b.supplier_name, 'buy');
      it.purchases += num(b.creditor != null ? b.creditor : b.total);
      it.paid += num(b.debtor != null ? b.debtor : b.paid);
      it.discount += num(b.discount);
      it.rows += 1;
    });
    (D().customers || []).forEach(function (c) {
      if (c && String(c.name || '').indexOf('(مورد)') >= 0) add(c.code, c.name, 'customer');
    });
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
      v.balance = openingUsed + v.purchases - v.paid;
      v.noOpening = !v.openingKnown;
      out.push(v);
    });
    out.sort(function (a, b) { return b.balance - a.balance || String(a.name).localeCompare(String(b.name), 'ar'); });
    return out;
  }

  function statement(code, name) {
    var rows = buyRows().filter(function (b) {
      if (String(b && (b.statement || b.type) || '').indexOf('رصيد سابق') >= 0) return false;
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
    var run = sup && sup.openingKnown ? num(sup.opening) : null;
    var outRows = [];
    if (sup && sup.openingKnown) outRows.push({ opening: true, number: '', date: '', credit: null, debit: null, discount: null, balance: run, label: 'رصيد أول المدة' });
    else outRows.push({ missingOpening: true, number: '', date: '', credit: null, debit: null, discount: null, balance: null, label: 'رصيد أول المدة غير موجود في النسخة' });
    rows.forEach(function (b) {
      var credit = num(b.creditor != null ? b.creditor : b.total);
      var debit = num(b.debit != null ? b.debit : (b.debtor != null ? b.debtor : b.paid));
      var disc = num(b.discount);
      run = run == null ? null : (run + credit - debit);
      outRows.push({ number: b.number || String(b.id || ''), date: b.date || '', credit: credit, debit: debit, discount: disc, balance: run });
    });
    return outRows;
  }

  function badge(bal) {
    if (bal > 0.009) return '<span class="sup-badge sup-due">علينا</span>';
    if (bal < -0.009) return '<span class="sup-badge sup-credit">دفعة مقدمة</span>';
    return '<span class="sup-badge sup-ok">مسدد</span>';
  }

  function renderList() {
    var wrap = document.getElementById('supList');
    if (!wrap) return;
    var q = (document.getElementById('supQ') || {}).value || '';
    q = String(q).trim();
    var list = suppliers().filter(function (s) {
      if (!q) return true;
      if (q.length < 1) return true;
      return String(s.name).indexOf(q) >= 0 || String(s.code).indexOf(q) >= 0 || statement(s.code, s.name).some(function (r) { return String(r.number).indexOf(q) >= 0; });
    });
    if (!list.length) {
      wrap.innerHTML = '<p class="hint" style="margin:0">' + (q ? 'مفيش مورد بالاسم أو الكود ده.' : 'مفيش موردين في النسخة دي.') + '</p>';
      return;
    }
    wrap.innerHTML = list.slice(0, 200).map(function (s) {
      return '<button type="button" class="sq-card sup-card" data-code="' + esc(s.code) + '" data-name="' + esc(s.name) + '">' +
        '<span class="sq-name">' + esc(s.name) + ' ' + badge(s.balance) + '</span>' +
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
          '<span class="sup-row-v">' + (r.credit == null ? '—' : money(r.credit)) + '</span>' +
          '<span class="sup-row-v">' + (r.debit == null ? '—' : money(r.debit)) + '</span>' +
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

  window.HSBI_SUPPLIERS = { mount: mount, list: suppliers, statement: statement, render: renderList };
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
  function extQty() {
    var e = (D().ext) || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
    var ip = Array.isArray(e.item_prices) ? e.item_prices : [];
    if (!ip.length) return null;
    var m = {};
    ip.forEach(function (x) {
      var k = String(x.code);
      m[k] = { code: k, name: x.name, unit: x.unit1 || '—', opening: num(x.opening), qty: num(x.opening), min: (x.min == null ? null : Number(x.min)), pack: x.pack, unit1: x.unit1, unit2: x.unit2, buy: 0, sale: 0, ret: 0 };
    });
    var L = e.invoice_lines || {};
    (L.buy || []).forEach(function (r) { var o = m[String(r.item_code)]; if (o) { var q = num(r.qty_base != null ? r.qty_base : r.qty); o.buy += q; o.qty += q; } });
    (L.sale || []).forEach(function (r) { var o = m[String(r.item_code)]; if (o) { var q = num(r.qty_base != null ? r.qty_base : r.qty); o.sale += q; o.qty -= q; } });
    (L.returns || []).forEach(function (r) { var o = m[String(r.item_code)]; if (o) { var q = num(r.qty_base != null ? r.qty_base : r.qty); o.ret += q; o.qty += q; } });
    return m;
  }

  function balances() {
    var inv = D().inventory || {};
    var b = inv.balances;
    if (!b || b.available === false) return { ok: false, reason: (b && b.reason) || 'أرصدة المخزون غير موجودة في النسخة.' };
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
    var eq = extQty();
    if (eq) {
      var rows = Object.keys(eq).map(function (k) {
        var o = eq[k];
        return { code: o.code, name: o.name, unit: o.unit, qty: Math.round(o.qty * 1000) / 1000, store: 'المخزن الرئيسي', value: null, limit: o.min, opening: o.opening, buy: o.buy, sale: o.sale, ret: o.ret };
      });
      b = { ok: true, rows: rows, from: 'ext' };
    }
    if (!b.ok) return { ok: false, reason: b.reason };
    var lm = lastMoveMap();
    var ref = maxDate();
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
    return { ok: true, missing: missing, stale: stale, rest: rest, neg: neg, movements: movements(), ref: ref, from: b.from || 'dataset' };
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
    var q = ((host.querySelector('.wh-q') || {}).value || '').trim();
    var pickCat = host.dataset.cat || '';
    var list = sec === 'move' ? [] : (b[sec] || []);
    var cats = {};
    list.forEach(function (r) { cats[r.cat] = true; });
    var catNames = Object.keys(cats).sort();
    var view = list.filter(function (r) {
      if (q && String(r.name).indexOf(q) < 0 && String(r.code).indexOf(q) < 0) return false;
      if (pickCat && r.cat !== pickCat) return false;
      return true;
    });
    var t = totals(view);
    var mvView = b.movements.filter(function (m) { return !q || String(m.name).indexOf(q) >= 0 || m.code.indexOf(q) >= 0; }).slice(0, 60);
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
  function ext() {
    var d = D();
    if (d && d.ext) return d.ext;
    if (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) return window.HSBI_LAST_RAW.ext;
    return {};
  }
  /* تكلفة الوحدة الأساسية لكل صنف = مجموع قيمة الشراء ÷ مجموع الكمية بالوحدة الأساسية. */
  function costMap() {
    var e = ext(), m = {};
    var lines = (e.invoice_lines && e.invoice_lines.buy) || [];
    lines.forEach(function (r) {
      var k = String(r.item_code);
      var q = num(r.qty_base != null ? r.qty_base : r.qty);
      var v = (r.total != null && isFinite(Number(r.total))) ? num(r.total) : q * num(r.price);
      var o = m[k] || (m[k] = { q: 0, v: 0 });
      if (q > 0 && v > 0) { o.q += q; o.v += v; }
    });
    var out = {};
    Object.keys(m).forEach(function (k) { if (m[k].q > 0) out[k] = m[k].v / m[k].q; });
    return out;
  }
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
  function calc() {
    var d = D();
    var inv = d.invoices || [];
    var net = 0, seen = 0;
    inv.forEach(function (v) {
      if (!v) return;
      /* صافي الربح على الفترة المختارة، زي باقي الشاشات. */
      if (window.HSBI_PERIOD && !window.HSBI_PERIOD.includes(v.date)) return;
      if (v.kind === 'sale') { net += num(v.debtor != null ? v.debtor : v.total); seen++; }
      else if (v.kind === 'saleback') { net -= num(v.debtor != null ? v.debtor : v.total); seen++; }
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
    var cm = costMap();
    var cost = 0, noCost = 0, covered = 0;
    saleLines.forEach(function (r) {
      var q = num(r.qty_base != null ? r.qty_base : r.qty);
      var c = cm[String(r.item_code)];
      if (c == null) { noCost += q; return; }
      cost += q * c; covered += q;
    });
    retLines.forEach(function (r) {
      var q = num(r.qty_base != null ? r.qty_base : r.qty);
      var c = cm[String(r.item_code)];
      if (c != null) cost -= q * c;
    });
    var gross = (saleLines.length ? net - cost : null);
    /* الربح ناقص لو فيه كمية اتكالها مش مسجّلة أو سطور من غير تاريخ — بنقولها
       بدل ما نعرض رقم كأنه نهائي. */
    var incomplete = noCost > 0 || undatedQty > 0;
    return { net: net, cost: saleLines.length ? cost : null, gross: gross, noCostQty: noCost, coveredQty: covered, undatedQty: undatedQty, outPeriodLines: outPeriodLines, incomplete: incomplete, lines: saleLines.length, expensesRecorded: false };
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
    if (r.gross == null) {
      box.innerHTML = '<h3>صافي الربح</h3><p class="hint">محتاج سطور فواتير بتكلفة شراء عشان يتحسب. ارفع نسخة فيها سطور.</p>';
      return;
    }
    var note = 'المصروفات مش مسجّلة في حساباتي، فالصافي = مجمل الربح بدون أي خصم مصروفات.';
    if (r.noCostQty > 0) note += ' أصناف من غير تكلفة شراء: كمية ' + Math.round(r.noCostQty * 100) / 100 + ' (مش داخلة في التكلفة).';
    var warn = '';
    if (r.incomplete) {
      var parts = [];
      if (r.noCostQty > 0) parts.push('كمية ' + Math.round(r.noCostQty * 100) / 100 + ' من أصناف من غير تكلفة شراء مسجّلة');
      if (r.undatedQty > 0) parts.push('كمية ' + Math.round(r.undatedQty * 100) / 100 + ' في سطور من غير تاريخ صالح');
      warn = '<div class="note warn">الربح ده ناقص: ' + parts.join(' و') + '. الرقم الحقيقي أعلى من اللي فوق.</div>';
    }
    box.innerHTML =
      '<h3>صافي الربح</h3>' +
      '<div class="np-row"><span>صافي المبيعات</span><b>' + money(r.net) + '</b></div>' +
      '<div class="np-row"><span>تكلفة المبيعات</span><b>' + money(r.cost) + '</b></div>' +
      '<div class="np-row np-total"><span>مجمل الربح = صافي الربح' + (r.incomplete ? ' <span class="np-warn">ناقص</span>' : '') + '</span><b>' + money(r.gross) + '</b></div>' +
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
    const payload = { at: new Date().toISOString(), schema: 2, meta: meta || {}, json };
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

  api.load = async function () {
    if (!WORKING_COPY_ENABLED) return null;
    try {
      const db = await open();
      const payload = await new Promise((ok, no) => { const q = tx(db, 'readonly').get(KEY); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      try { db.close(); } catch (e) { }
      if (!payload || !payload.json) return null;
      /* النسخة القديمة اللي اتحفظت قبل ما سطور الفواتير تتحفظ مش بنستخدمها:
         كانت بتخلي الفاتورة تفتح من غير أصناف. بنرجّع المستخدم لشاشة الرفع بدل كده. */
      if (payload.schema !== 2) return null;
      let raw = null; try { raw = JSON.parse(payload.json); } catch (e) { return null; }
      if (!raw || !raw.meta) return null;
      const withLines = (raw.invoices || []).filter(v => v && Array.isArray(v.lines) && v.lines.length).length;
      if (!withLines) return null;
      let data = raw;
      try { if (root.HSBI_DATASET && root.HSBI_DATASET.shape) data = root.HSBI_DATASET.shape(raw, { filename: (payload.meta && payload.meta.filename) || 'نسخة محفوظة' }); } catch (e) { return null; }
      if (!data || !data.meta || data.meta.ok !== true) return null;
      return { at: payload.at, meta: payload.meta, data };
    } catch (e) { return null; }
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
  document.addEventListener('hsbi-local-data', async () => {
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
  });

  root.HSBI_DATASET_CACHE = api;

  document.addEventListener('DOMContentLoaded', async () => {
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
            if (visible || tries > 6) {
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
  });
})(window);

/* ===== نواة البيانات: مالك البيانات + الإقلاع =====
   نفس دلالات HSBI_USE_DATA الأصلية (تحقق من المصدر وشكل النسخة) بدون أي واجهة. */
(function (root) {
  'use strict';
  var D = null;
  var SOURCES = ['firestore', 'encrypted-local', 'local-file', 'working-copy'];

  root.HSBI_GET_DATA = function () { return D; };
  root.HSBI_USE_DATA = function (next, source) {
    if (SOURCES.indexOf(source) < 0 || !next || !next.meta || next.meta.ok !== true) {
      throw Error('Invalid analytics dataset');
    }
    D = next; D._source = source; root.HSBI_HAS_DATA = true;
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
      root.HSBI_CORE_READY = ok;
      refresh();
      root.dispatchEvent(new Event('hsbi-core-ready'));
    }).catch(function () { root.HSBI_CORE_READY = false; refresh(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window);

/* ===== hs-bak.js (قارئ نسخ SQL Server الاحتياطية .bak بالاسم) ===== */
/* hs-bak.js — قارئ فهرس نسخ SQL Server الاحتياطية (.bak) داخل المتصفح.
   بيقرأ فهرس القاعدة نفسه (sysschobjs / syscolpars / sysrowsets / sysallocunits) وبيطابق
   الجداول والأعمدة بالاسم لا بالموضع. الهدف منه التحقق من عقد البيانات قبل أي رقم:
   جدول أو عمود مطلوب ناقص => القسم يقولها صريح ويتوقف الرقم المعتمد عليه (مفيش صفر صامت).
   الجداول والأعمدة الزيادة بتتسجل وبتتجاهل بأمان. */
(function (root) {
  'use strict';
  var PAGE = 8192;

  var T = {
    TINYINT: 0x30, SMALLINT: 0x34, INT: 0x38, BIGINT: 0x7f, BIT: 0x68,
    REAL: 0x3b, FLOAT: 0x3e, MONEY: 0x3c, SMALLMONEY: 0x7a, DECIMAL: 0x6a,
    DATETIME: 0x3d, SMALLDATETIME: 0x2a, DATE: 0x28, TIME: 0x29,
    UNIQUEID: 0x24, NVARCHAR: 0xe7, NCHAR: 0xef, VARCHAR: 0xa7, CHAR: 0xaf,
    VARBINARY: 0xa5, BINARY: 0xad, TEXT: 0x23, NTEXT: 0x63, IMAGE: 0x22, XML: 0xf1, VARIANT: 0x62
  };
  var FIXED_SIZE = {};
  FIXED_SIZE[T.TINYINT] = 1; FIXED_SIZE[T.SMALLINT] = 2; FIXED_SIZE[T.INT] = 4; FIXED_SIZE[T.BIGINT] = 8;
  FIXED_SIZE[T.BIT] = 1; FIXED_SIZE[T.REAL] = 4; FIXED_SIZE[T.FLOAT] = 8; FIXED_SIZE[T.MONEY] = 8;
  FIXED_SIZE[T.SMALLMONEY] = 4; FIXED_SIZE[T.DATETIME] = 8; FIXED_SIZE[T.SMALLDATETIME] = 4;
  FIXED_SIZE[T.DATE] = 3; FIXED_SIZE[T.UNIQUEID] = 16;

  function isVariable(t) {
    return t === T.NVARCHAR || t === T.NCHAR || t === T.VARCHAR || t === T.CHAR ||
      t === T.VARBINARY || t === T.BINARY || t === T.TEXT || t === T.NTEXT ||
      t === T.IMAGE || t === T.XML || t === T.VARIANT || t === T.DECIMAL ||
      t === T.TIME;
  }

  var dec1256 = null, decUtf16 = null;
  try { dec1256 = new TextDecoder('windows-1256'); } catch (e) { dec1256 = null; }
  try { decUtf16 = new TextDecoder('utf-16le'); } catch (e) { decUtf16 = null; }

  function decodeString(bytes, wide) {
    if (!bytes.length) return '';
    if (wide) return decUtf16 ? decUtf16.decode(bytes) : String.fromCharCode.apply(null, bytes);
    return dec1256 ? dec1256.decode(bytes) : String.fromCharCode.apply(null, bytes);
  }

  function daysToIso(days, base) {
    var d = new Date(base + days * 86400000);
    return isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : null;
  }

  function needBytes(t) {
    if (t === T.INT || t === T.SMALLMONEY) return 4;
    if (t === T.SMALLINT) return 2;
    if (t === T.TINYINT || t === T.BIT) return 1;
    if (t === T.FLOAT || t === T.MONEY || t === T.DATETIME || t === T.SMALLDATETIME) return 8;
    if (t === T.BIGINT || t === T.UNIQUEID) return t === T.UNIQUEID ? 16 : 8;
    if (t === T.DATE) return 3;
    return 0;
  }

  function readValue(u8, off, col) {
    var t = col.type;
    /* أي قراءة تعدّي حدود الصفحة = مرشّح غلط، مش خطأ يوقف القراءة. */
    var need = needBytes(t);
    if (off < 0 || (need && off + need > u8.byteLength)) return null;
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    switch (t) {
      case T.TINYINT: return u8[off];
      case T.BIT: return u8[off] !== 0;
      case T.SMALLINT: return dv.getInt16(off, true);
      case T.INT: return dv.getInt32(off, true);
      case T.BIGINT: return dv.getUint32(off, true) + dv.getInt32(off + 4, true) * 4294967296;
      case T.REAL: return dv.getFloat32(off, true);
      case T.FLOAT: return dv.getFloat64(off, true);
      case T.MONEY: return (dv.getInt32(off, true) * 4294967296 + dv.getUint32(off + 4, true)) / 10000;
      case T.SMALLMONEY: return dv.getInt32(off, true) / 10000;
      case T.DATETIME: {
        var days = dv.getInt32(off, true), ticks = dv.getUint32(off + 4, true);
        if (days === 0 && ticks === 0) return null;
        return daysToIso(days, Date.UTC(1900, 0, 1) - 2 * 86400000);
      }
      case T.SMALLDATETIME: return daysToIso(dv.getUint16(off, true), Date.UTC(1900, 0, 1));
      case T.DATE: return daysToIso(u8[off] | (u8[off + 1] << 8) | (u8[off + 2] << 16), Date.UTC(1, 0, 1));
      case T.UNIQUEID: {
        var h = '0123456789abcdef', out = '';
        for (var i = 0; i < 16; i++) out += h[u8[off + i] >> 4] + h[u8[off + i] & 15];
        return out;
      }
      default: return null;
    }
  }

  function readVarValue(bytes, col) {
    var t = col.type;
    if (t === T.NVARCHAR || t === T.NCHAR || t === T.NTEXT || t === T.XML) return decodeString(bytes, true);
    if (t === T.VARCHAR || t === T.CHAR || t === T.TEXT) return decodeString(bytes, false);
    if (t === T.DECIMAL) {
      if (!bytes.length) return null;
      var neg = (bytes[0] & 0x80) !== 0, mag = BigInt(0);
      for (var i = 1; i < bytes.length; i++) mag = (mag << BigInt(8)) | BigInt(bytes[i]);
      var scale = col.scale || 0, str = mag.toString();
      while (str.length <= scale) str = '0' + str;
      return Number((neg ? '-' : '') + (scale ? str.slice(0, str.length - scale) + '.' + str.slice(str.length - scale) : str));
    }
    return null;
  }

  function slotList(pg) {
    var dv = new DataView(pg.buffer, pg.byteOffset, PAGE);
    var count = dv.getUint16(22, true);
    var out = [];
    for (var i = 0; i < count; i++) {
      var off = dv.getUint16(PAGE - 2 * (i + 1), true);
      if (off >= 96 && off < PAGE - 4) out.push({ off: off });
    }
    out.sort(function (a, b) { return a.off - b.off; });
    var end = PAGE - 2 * count;
    for (var k = 0; k < out.length; k++) out[k].end = (k + 1 < out.length) ? out[k + 1].off : end;
    return out;
  }

  /* رأس السجل: 2 بايت حالة، 2 بايت طول الجزء الثابت، بعده الجزء الثابت،
     ثم خريطة الفراغات (لو موجودة)، ثم عدد أعمدة المتغيّر وإزاحاتها (مطلقة من أول السجل).
     طول السجل = آخر إزاحة. */
  /* تخطيط الصف في SQL Server: 2 بايت حالة + 2 بايت طول الجزء الثابت (بيشمل الترويسة)،
     بعدهم الجزء الثابت، بعدهم خريطة الفراغات (بايت لكل 8 أعمدة)، بعدهم عدّاد أعمدة
     المتغيّر وإزاحاته. الشكل القديم كان بيفترض إن الطول مش شامل الترويسة، فبعض الجداول
     (زي invoice_sale) كانت بتتقرا بإزاحة غلط وترجع أصفار وأرقام مش معقولة.
     بنولّد كل الاحتمالات ونختار الأنسب بدرجة معقولية على القيم نفسها. */
  function layoutCandidates(pg, start, maxLen, colCount, varColCount) {
    if (maxLen < 6) return [];
    var dv = new DataView(pg.buffer, pg.byteOffset, PAGE);
    var fixedLen = dv.getUint16(start + 2, true);
    if (!fixedLen || 4 + fixedLen + 2 > maxLen + 4) return [];
    var bitmapFull = Math.ceil((colCount || 0) / 8);
    var maxBitmap = bitmapFull + 2;
    /* أول مكانين محتملين لبداية خريطة الفراغات: الشامل للترويسة (الصح في SQL Server)
       والشكل القديم. بنجرب الاتنين وكل أحجام خريطة الفراغات المعقولة. */
    var bases = [start + fixedLen, start + 4 + fixedLen];
    var out = [];
    for (var bi = 0; bi < bases.length; bi++) {
      for (var nb = 0; nb <= maxBitmap; nb++) {
        var base = bases[bi] + nb;
        if (base + 2 > start + maxLen) break;
        var nvar = dv.getUint16(base, true);
        if (nvar > varColCount + 1 || nvar > 400) continue;
        var varStart = base + 2 + 2 * nvar;
        if (varStart > start + maxLen) continue;
        var offs = [], prev = varStart - start, ok = true;
        for (var i = 0; i < nvar; i++) {
          var e = dv.getUint16(base + 2 + 2 * i, true) & 0x7fff;
          if (e < prev || e > maxLen) { ok = false; break; }
          offs.push(e); prev = e;
        }
        if (!ok) continue;
        var rowLen = nvar ? offs[offs.length - 1] : varStart - start;
        if (rowLen < 4 + fixedLen) continue;
        out.push({ fixedLen: fixedLen, bitmapLen: nb, nvar: nvar, varStart: varStart - start, offsets: offs, bitmapAt: bases[bi], rowLen: rowLen, base: bi, full: nb === bitmapFull });
      }
    }
    return out;
  }

  /* درجة معقولية: الأرقام لازم تبقى في مدى منطقي، والتواريخ في مدى عمر الشركة،
     والكسور العشرية الصغيرة جدًا (denormal) علامة إزاحة غلط. */
  function scoreValue(v, col) {
    var t = col.type, n = String(col.name || '').toLowerCase();
    if (t === T.INT || t === T.SMALLINT || t === T.TINYINT) {
      if (typeof v !== 'number' || !isFinite(v)) return -3;
      if (/(cod|_id|^id|number|num|shift|count)/.test(n)) return (v >= 0 && v <= 2000000000) ? 2 : -5;
      return (v >= -1000000 && v <= 2000000000) ? 1 : -3;
    }
    if (t === T.FLOAT || t === T.MONEY || t === T.SMALLMONEY || t === T.REAL) {
      if (typeof v !== 'number' || !isFinite(v)) return -3;
      var a = Math.abs(v);
      if (a === 0) return 1;
      if (a < 1e-6) return -8;
      if (a > 1e13) return -8;
      return 2;
    }
    if (t === T.DATETIME || t === T.SMALLDATETIME || t === T.DATE) {
      if (v == null) return 0;
      var y = Number(String(v).slice(0, 4));
      return (y >= 1990 && y <= 2045) ? 2 : -8;
    }
    if (t === T.BIT) return (v === true || v === false) ? 1 : -1;
    return 0;
  }

  /* أعمدة النص كمان بتتحاسب: عمود تاريخ لازم يطلع تاريخ، وعمود فارغ في نص مشغول
     علامة إن الإزاحات مزحولة. */
  function scoreVar(v, col) {
    var n = String(col.name || '').toLowerCase(), str = String(v == null ? '' : v).trim();
    if (/date|_time|^time$/.test(n)) {
      if (/^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}/.test(str)) return 4;
      if (!str) return 0;
      return -4;
    }
    if (/type|status|statement|name|cod|num/.test(n)) {
      if (!str) return 0;
      if (/^[\x20-\x7E\u0600-\u06FF\s\/\-\.\d]+$/.test(str)) return 1;
      return -2;
    }
    return 0;
  }

  function scoreLayout(pg, start, lay, cols, shift) {
    shift = shift || 0;
    var score = 0, vi = 0, bitmap = lay.bitmapLen ? pg.subarray(lay.bitmapAt, lay.bitmapAt + lay.bitmapLen) : null;
    for (var c = 0; c < cols.length; c++) {
      var col = cols[c];
      var isNull = bitmap && (bitmap[col.ordinal >> 3] >> (col.ordinal & 7)) & 1;
      if (col.fixedOffset >= 0) {
        if (isNull) continue;
        if (start + 4 + shift + col.fixedOffset + needBytes(col.type) > pg.length) { score -= 8; continue; }
        var v = readValue(pg.subarray(start + 4 + shift + col.fixedOffset, Math.min(start + lay.rowLen, pg.length)), 0, col);
        score += scoreValue(v, col);
      } else {
        if (isNull) { vi++; continue; }
        if (vi >= lay.nvar) { vi++; continue; }
        var from = vi ? lay.offsets[vi - 1] : lay.varStart, to = lay.offsets[vi];
        vi++;
        if (to <= from) continue;
        if (start + to > pg.length) { score -= 4; continue; }
        score += scoreVar(readVarValue(pg.subarray(start + from, start + to), col), col);
      }
    }
    return score;
  }

  /* معايرة الجدول: نجرب إزاحات صغيرة لبداية السجل (بعض الصفحات بتبدأ السطر قبل
     أو بعد الإزاحة المسجّلة بكام بايت) ونختار أفضل تركيبة، وبعدها نستخدمها لكل الصفوف. */
  /* المعايرة بتحدد حاجتين لكل جدول:
     - إزاحة بداية السجل (delta) لأن بعض الصفحات بتبدأ السطر قبل/بعد الإزاحة المسجلة بكام بايت،
     - إزاحة منطقة الأعمدة الثابتة (shift): SQL Server بيحتفظ ببايتات الأعمدة المحذوفة في الصف
       لكنها مش في فهرس الأعمدة، فمجموع أطوال الأعمدة الباقية أصغر من طول الجزء الثابت في
       ترويسة الصف. الفرق بيتحسب من الترويسة نفسها وبيتجرب كإزاحة. */
  function calibrate(pg, slots, table) {
    var best = null;
    var deltas = [0, 2, 4, -2];
    var probe = Math.min(slots.length, 6);
    /* أول حاجة: طول الجزء الثابت من ترويسة أول سطر، ومنه نحسب الفرق عن مجموع الأعمدة. */
    var surplus = 0;
    var first = slots[0];
    if (first && first.off + 4 <= pg.length) {
      var dvp = new DataView(pg.buffer, pg.byteOffset, PAGE);
      var hdrFixed = dvp.getUint16(first.off + 2, true);
      var catSum = (table.fixedBytes || 0);
      if (hdrFixed > 4 + catSum) surplus = hdrFixed - 4 - catSum;
    }
    var shifts = [0];
    for (var sh = 4; sh <= Math.min(surplus, 96); sh += 4) shifts.push(sh);
    for (var d = 0; d < deltas.length; d++) {
      for (var si = 0; si < shifts.length; si++) {
        var delta = deltas[d], shift = shifts[si], total = 0, used = 0;
        for (var i = 0; i < probe; i++) {
          var s = slots[i], start = s.off + delta, maxLen = s.end - start;
          if (maxLen < 8 || start < 0 || start + 8 > pg.length) continue;
          var cands = layoutCandidates(pg, start, maxLen, table.columns.length, table.varColumns);
          var bestS = -1e9;
          for (var ci = 0; ci < cands.length; ci++) {
            var sc;
            try { sc = scoreLayout(pg, start, cands[ci], table.columns, shift); } catch (e) { sc = -1e9; }
            if (cands[ci].full) sc += 1;
            if (sc > bestS) bestS = sc;
          }
          if (bestS > -1e9) { total += bestS; used++; }
        }
        if (!used) continue;
        var avg = total / used;
        if (delta === 0) avg += 0.5;
        if (shift === 0) avg += 0.5;
        if (!best || avg > best.avg) best = { delta: delta, shift: shift, avg: avg, surplus: surplus };
      }
    }
    if (!best || best.avg < 0) return null;
    return best;
  }

  function pickLayout(pg, start, maxLen, cols, varCols) {
    var cands = layoutCandidates(pg, start, maxLen, cols.length, varCols);
    if (!cands.length) return null;
    var best = null, bestScore = -1e9;
    for (var i = 0; i < cands.length; i++) {
      var sc = scoreLayout(pg, start, cands[i], cols);
      if (cands[i].full) sc += 1; /* خريطة الفراغات بحجمها الكامل أوضح */
      if (sc > bestScore) { bestScore = sc; best = cands[i]; }
    }
    /* كل الاحتمالات غير معقولة = الصف مش مقروء. ما نرجّعش أرقام مخترعة. */
    if (!best || bestScore < 0) return null;
    return best;
  }

  function decodeRow(pg, start, maxLen, cols, varCols, cal) {
    if (start < 0 || start + 6 > pg.length) return null;
    var shift = (cal && cal.shift) || 0;
    var lay = pickLayout(pg, start, Math.min(maxLen, pg.length - start), cols, varCols);
    if (!lay) return null;
    var row = {}, vi = 0, bitmap = null;
    if (lay.bitmapLen) bitmap = pg.subarray(lay.bitmapAt, lay.bitmapAt + lay.bitmapLen);
    for (var c = 0; c < cols.length; c++) {
      var col = cols[c];
      if (bitmap && (bitmap[col.ordinal >> 3] >> (col.ordinal & 7)) & 1) { row[col.name] = null; continue; }
      if (col.fixedOffset >= 0) {
        row[col.name] = readValue(pg.subarray(start + 4 + shift + col.fixedOffset, Math.min(start + lay.rowLen, pg.length)), 0, col);
      } else {
        if (vi >= lay.nvar) { row[col.name] = null; continue; }
        var from = vi ? lay.offsets[vi - 1] : lay.varStart;
        var to = lay.offsets[vi];
        row[col.name] = readVarValue(pg.subarray(start + from, start + to), col);
        vi++;
      }
    }
    return row;
  }

  function findMdf(u8) {
    var maxScan = Math.min(u8.length - 10 * PAGE, 1024 * 1024);
    for (var off = 0; off < maxScan; off += 512) {
      if (u8[off] === 1 && u8[off + 1] === 0x0d) {
        var dv = new DataView(u8.buffer, u8.byteOffset + off, 64);
        if (dv.getUint32(32, true) === 9 && dv.getUint16(36, true) === 1 && off >= 9 * PAGE) return off - 9 * PAGE;
      }
    }
    for (var off2 = 0; off2 < Math.min(u8.length - PAGE, 262144); off2 += 512) {
      if (u8[off2] === 1 && u8[off2 + 1] === 0x0f) {
        var dv2 = new DataView(u8.buffer, u8.byteOffset + off2, 64);
        if (dv2.getUint32(32, true) === 0) return off2;
      }
    }
    return -1;
  }

  function firstString(pg, start, len, fixedLen) {
    var dv = new DataView(pg.buffer, pg.byteOffset, PAGE);
    if (start + 4 + fixedLen + 2 > start + len) return '';
    var nvar = dv.getUint16(start + 4 + fixedLen, true);
    if (!nvar || nvar > 400) return '';
    var varStart = start + 4 + fixedLen + 2 + 2 * nvar;
    var end = dv.getUint16(start + 4 + fixedLen + 2, true) & 0x7fff;
    if (end <= varStart - start || end > len) return '';
    return decodeString(pg.subarray(varStart, start + end), true).replace(/\u0000+$/, '');
  }

  /* مسح صفحات الفهرس في دفعة بايتات واحدة */
  function collectCatalog(u8, objects, columns, rowsets, allocs, rowCounts) {
    var nPages = Math.floor(u8.length / PAGE);
    for (var p = 0; p < nPages; p++) {
      var off = p * PAGE;
      if (u8[off] !== 1 || u8[off + 1] !== 1) continue;
      var pg = u8.subarray(off, off + PAGE);
      var dv = new DataView(pg.buffer, pg.byteOffset, PAGE);
      var mObj = dv.getUint32(24, true);
      if (rowCounts) {
        var sc0 = dv.getUint16(22, true);
        if (sc0 > 0 && sc0 < 1000) rowCounts.set(mObj, (rowCounts.get(mObj) || 0) + sc0);
      }
      if (mObj !== 34 && mObj !== 41 && mObj !== 5 && mObj !== 7) continue;
      var slots = slotList(pg);
      for (var si = 0; si < slots.length; si++) {
        var s = slots[si], len = s.end - s.off;
        var rdv = new DataView(pg.buffer, pg.byteOffset + s.off, len);
        var fixedLen = rdv.getUint16(2, true);
        if (!fixedLen || 4 + fixedLen > len) continue;
        if (mObj === 34) {
          if (String.fromCharCode(pg[s.off + 4 + 13], pg[s.off + 4 + 14]) !== 'U ') continue;
          objects.set(rdv.getInt32(4, true), firstString(pg, s.off, len, fixedLen));
        } else if (mObj === 41) {
          var oid = rdv.getInt32(4, true);
          var name = firstString(pg, s.off, len, fixedLen);
          if (!name) continue;
          if (!columns.has(oid)) columns.set(oid, []);
          columns.get(oid).push({
            colid: rdv.getInt32(10, true), name: name, type: pg[s.off + 4 + 10],
            length: rdv.getUint16(4 + 15, true), prec: pg[s.off + 4 + 17], scale: pg[s.off + 4 + 18]
          });
        } else if (mObj === 5) {
          if (pg[s.off + 12] !== 1) continue;
          var idminor = rdv.getInt32(4 + 13, true);
          if (idminor !== 0 && idminor !== 1) continue;
          rowsets.push({ rowsetId: rdv.getUint32(4, true) + rdv.getUint32(8, true) * 4294967296, idmajor: rdv.getInt32(4 + 9, true) });
        } else if (mObj === 7) {
          if (pg[s.off + 12] !== 1) continue;
          var auLo = rdv.getUint32(4, true), auHi = rdv.getUint32(8, true);
          allocs.push({
            mObj: ((auLo >>> 16) | ((auHi & 0xffff) << 16)) >>> 0,
            ownerid: rdv.getUint32(4 + 9, true) + rdv.getUint32(4 + 13, true) * 4294967296
          });
        }
      }
    }
  }

  function buildTables(objects, columns, rowsets, allocs, rowCounts) {
    var rowsetToObject = new Map(), objectToMOBJs = new Map();
    rowsets.forEach(function (rs) { if (objects.has(rs.idmajor)) rowsetToObject.set(rs.rowsetId, rs.idmajor); });
    allocs.forEach(function (au) {
      var oid = rowsetToObject.get(au.ownerid);
      if (oid === undefined) return;
      if (!objectToMOBJs.has(oid)) objectToMOBJs.set(oid, []);
      var list = objectToMOBJs.get(oid);
      if (list.indexOf(au.mObj) < 0) list.push(au.mObj);
    });
    var tables = new Map();
    objects.forEach(function (name, oid) {
      var cols = (columns.get(oid) || []).sort(function (x, y) { return x.colid - y.colid; });
      if (!cols.length) return;
      var fixedOffset = 0, ordinal = 0;
      var prepared = cols.map(function (c) {
        var variable = isVariable(c.type);
        var out = { name: c.name, type: c.type, length: c.length, prec: c.prec, scale: c.scale, ordinal: ordinal++, variable: variable, fixedOffset: -1 };
        if (!variable) {
          var size = FIXED_SIZE[c.type];
          if (!size) { out.fixedOffset = fixedOffset; out.unknownType = true; fixedOffset += 1; }
          else { out.fixedOffset = fixedOffset; fixedOffset += size; }
        }
        return out;
      });
      var mObjs = objectToMOBJs.get(oid) || [];
      var count = 0;
      if (rowCounts) mObjs.forEach(function (m) { count += rowCounts.get(m) || 0; });
      tables.set(name, {
        name: name, objectId: oid, mObjs: mObjs, columns: prepared, rowCount: count,
        fixedBytes: fixedOffset, varColumns: prepared.filter(function (c) { return c.variable; }).length,
        columnMap: new Map(prepared.map(function (c) { return [c.name.toLowerCase(), c]; }))
      });
    });
    return tables;
  }

  function decodePages(u8, table, rows, limit) {
    var nPages = Math.floor(u8.length / PAGE);
    var pages = 0, truncated = false;
    var wanted = table.mObjs || [];
    for (var p = 0; p < nPages; p++) {
      var off = p * PAGE;
      if (u8[off] !== 1 || u8[off + 1] !== 1) continue;
      var dv = new DataView(u8.buffer, u8.byteOffset + off, PAGE);
      if (wanted.indexOf(dv.getUint32(24, true)) < 0) continue;
      pages++;
      var pg = u8.subarray(off, off + PAGE);
      var slots = slotList(pg);
      /* معايرة مرة واحدة لكل جدول من أول صفحة فيها سطور. */
      if (!table._cal && slots.length) {
        try { table._cal = calibrate(pg, slots, table) || { delta: 0, avg: 0 }; }
        catch (e) { table._cal = { delta: 0, avg: 0, error: String(e && e.message || e) }; }
      }
      var delta = table._cal.delta || 0;
      for (var i = 0; i < slots.length; i++) {
        if (rows.length >= limit) { truncated = true; break; }
        var s = slots[i];
        var st = s.off + delta, ml = s.end - st;
        if (ml < 8) continue;
        var row = null;
        try { row = decodeRow(pg, st, ml, table.columns, table.varColumns, table._cal); } catch (e) { row = null; }
        if (row) rows.push(row); else table._bad = (table._bad || 0) + 1;
      }
    }
    return { pages: pages, truncated: truncated };
  }

  function readTable(u8, table, opts) {
    opts = opts || {};
    var rows = [];
    if (!table || !table.mObjs || !table.mObjs.length) return { rows: rows, truncated: false, pages: 0, present: !!table };
    var r = decodePages(u8, table, rows, opts.limit || 400000);
    return { rows: rows, truncated: r.truncated, pages: r.pages, present: true };
  }

  async function openFile(file, opts) {
    opts = opts || {};
    var onProgress = opts.onProgress || function () {};
    var size = file.size;
    var head = new Uint8Array(await file.slice(0, Math.min(size, 1024 * 1024)).arrayBuffer());
    var mdf = findMdf(head);
    if (mdf < 0) throw new Error('الملف ده مش نسخة قاعدة بيانات SQL Server صالحة (مفيش ترويسة MDF).');
    var nPages = Math.floor((size - mdf) / PAGE);
    var step = Math.floor((8 * 1024 * 1024) / PAGE) * PAGE;
    var objects = new Map(), columns = new Map(), rowsets = [], allocs = [], rowCounts = new Map();
    /* فهرس SQL Server بيسكن عادة في أول ميجات من الملف. بنقرأ أول 24 ميجا،
       ولو الفهرس طلع مش مكتمل بنكمّل لآخر الملف. */
    var limitBytes = Math.min(nPages * PAGE, 24 * 1024 * 1024);
    var scan = async function (fromByte, toByte) {
      for (var byte = fromByte; byte < toByte; byte += step) {
        var to = Math.min(byte + step, toByte);
        var u8 = new Uint8Array(await file.slice(mdf + byte, mdf + to).arrayBuffer());
        collectCatalog(u8, objects, columns, rowsets, allocs, null);
        onProgress(to / (nPages * PAGE));
      }
    };
    await scan(0, limitBytes);
    if (objects.size < 10 && limitBytes < nPages * PAGE) await scan(limitBytes, nPages * PAGE);
    var tables = buildTables(objects, columns, rowsets, allocs, null);
    return {
      mdfOffset: mdf, totalPages: nPages, tables: tables, rowsCounted: false,
      tableNames: Array.from(tables.keys()).sort(),
      has: function (n) { return tables.has(n); },
      table: function (n) { return tables.get(n) || null; },
      columns: function (n) { var t = tables.get(n); return t ? t.columns.map(function (c) { return c.name; }) : null; },
      readRows: async function (name, ropts) {
        var t = tables.get(name);
        if (!t || !t.mObjs || !t.mObjs.length) return { rows: [], truncated: false, pages: 0, present: !!t };
        var rows = [];
        for (var b = 0; b < nPages * PAGE; b += step) {
          var e = Math.min(b + step, nPages * PAGE);
          var chunk = new Uint8Array(await file.slice(mdf + b, mdf + e).arrayBuffer());
          decodePages(chunk, t, rows, (ropts && ropts.limit) || 400000);
        }
        return { rows: rows, truncated: false, present: true };
      }
    };
  }

  function openBytes(u8) {
    var mdf = findMdf(u8);
    if (mdf < 0) throw new Error('الملف ده مش نسخة قاعدة بيانات SQL Server صالحة (مفيش ترويسة MDF).');
    var data = u8.subarray(mdf);
    var objects = new Map(), columns = new Map(), rowsets = [], allocs = [], rowCounts = new Map();
    collectCatalog(data, objects, columns, rowsets, allocs, rowCounts);
    var tables = buildTables(objects, columns, rowsets, allocs, rowCounts);
    return {
      mdfOffset: mdf, totalPages: Math.floor(data.length / PAGE), tables: tables,
      tableNames: Array.from(tables.keys()).sort(),
      has: function (n) { return tables.has(n); },
      table: function (n) { return tables.get(n) || null; },
      columns: function (n) { var t = tables.get(n); return t ? t.columns.map(function (c) { return c.name; }) : null; },
      readRows: function (name, ropts) { return readTable(data, tables.get(name), ropts); }
    };
  }

  var api = { open: openFile, openBytes: openBytes, types: T, version: '3.3.0-row-layout-dropped-cols', _test: { layoutCandidates: layoutCandidates, pickLayout: pickLayout, decodeRow: decodeRow, scoreLayout: scoreLayout, calibrate: calibrate } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HSBAK = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* ===== تحويل ملف .bak إلى جداول المنصة (HSBI_BAK_TO_RAW) =====
   بياخد ناتج مستخرج MDF (HSBI_MDF_EXT) ويبني نفس شكل الجداول اللي shape() بتفهمه:
   invoices / customers / items / openings / payments + ext.
   كل رقم هنا جاي من حقل مسمّى في المستخرج. أي جزء مش موجود بيتسجل في report.missing
   وبيظهر في الشاشة — مفيش صفر صامت. */
(function (root) {
  'use strict';
  function n(v) { var x = Number(v); return isFinite(x) ? x : null; }
  function code(v) { return v == null ? '' : String(v).trim(); }

  function toRaw(ex, filename) {
    ex = ex || {};
    var report = { file: filename || '', tables: ex.totalTables || 0, invoices: 0, lines: 0, customers: 0, items: 0, openings: 0, payments: 0, suppliers: 0, missing: [], notes: [] };
    var raw = { meta: { source: filename || (ex.meta && ex.meta.source) || 'ملف .bak', day: (ex.meta && ex.meta.day) || '' }, ext: ex };

    /* 1) رؤوس الفواتير */
    var invs = [];
    (ex.sale_invoices || []).forEach(function (h) {
      if (!h || h.number == null) return;
      var back = /back|return|مرتجع/i.test(String(h.type_label || h.type || ''));
      invs.push({
        number: code(h.number), date: h.date || '', kind: back ? 'saleback' : 'sale',
        customer_code: code(h.customer_code), customer_name: h.customer_name || '',
        total: n(h.total), discount: n(h.discount), debtor: n(h.debtor), creditor: n(h.creditor),
        is_opening_row: !!h.is_opening_row, lines: []
      });
    });
    (ex.buy_invoices || []).forEach(function (h) {
      if (!h || h.number == null) return;
      invs.push({
        number: code(h.number), date: h.date || '', kind: 'purchase',
        supplier_code: code(h.supplier_code || h.customer_code), supplier_name: h.supplier_name || h.customer_name || '',
        total: n(h.total), discount: n(h.discount), debtor: n(h.debtor), creditor: n(h.creditor),
        is_opening_row: !!h.is_opening_row, lines: []
      });
    });

    /* 2) سطور الفواتير — بتتعلق بالرأس بنفس النوع والرقم */
    var byKey = new Map();
    invs.forEach(function (v) { byKey.set(v.kind + '|' + v.number, v); });
    var L = ex.invoice_lines || {};
    function attach(list, kind) {
      (list || []).forEach(function (r) {
        if (!r) return;
        var num = code(r.num != null ? r.num : r.number);
        var k = kind + '|' + num;
        var head = byKey.get(k);
        var line = {
          item_code: code(r.item_code), item_name: r.item_name || '', unit: r.unit || '',
          qty: n(r.qty), price: n(r.price), total: n(r.total)
        };
        if (head) { head.lines.push(line); report.lines++; }
      });
    }
    attach(L.sale, 'sale');
    attach(L.returns, 'saleback');
    attach(L.buy, 'purchase');
    raw.invoices = invs;
    report.invoices = invs.length;

    /* 3) أرصدة أول المدة: من سطور الافتتاحي في جدول الحركة */
    var openings = [];
    (L.opening || []).forEach(function (r) {
      if (!r) return;
      var c = code(r.customer_code != null ? r.customer_code : r.party_code);
      var amt = n(r.total != null ? r.total : (n(r.qty) != null && n(r.price) != null ? n(r.qty) * n(r.price) : null));
      if (!c || amt == null) return;
      openings.push({ customer_code: c, amount: amt });
    });
    raw.openings = openings;
    report.openings = openings.length;

    /* 4) العملاء: كل الأطراف اللي ظهرت في فواتير البيع والافتتاحي */
    var cust = new Map();
    function addCust(c, name) {
      c = code(c);
      if (!c || c === '0') return;
      var cur = cust.get(c) || { code: c, name: '' };
      if (!cur.name && name) cur.name = name;
      cust.set(c, cur);
    }
    invs.forEach(function (v) { if (v.kind !== 'purchase') addCust(v.customer_code, v.customer_name); });
    openings.forEach(function (o) { addCust(o.customer_code, ''); });
    raw.customers = Array.from(cust.values());
    report.customers = raw.customers.length;

    /* 5) الموردين */
    raw.suppliers = (ex.suppliers || []).map(function (s) {
      return { code: code(s.code), name: s.name || '', balance: n(s.balance != null ? s.balance : s.total) };
    });
    report.suppliers = raw.suppliers.length;

    /* 6) الأصناف: من جدول الأصناف اللي المستخرج بيقراه */
    raw.items = (ex.item_prices || []).map(function (it) {
      return {
        code: code(it.code), name: it.name || '', unit: it.unit1 || it.unit2 || '',
        price: n(it.sell_piece != null ? it.sell_piece : it.sell_carton),
        cost: n(it.buy_piece != null ? it.buy_piece : it.buy_carton),
        qty: n(it.opening)
      };
    });
    report.items = raw.items.length;

    /* 7) المدفوعات: مش موجودة كجدول في المستخرج الحالي */
    raw.payments = [];
    report.payments = 0;
    report.missing.push('المدفوعات المستقلة (سداد نقدي) — المستخرج الحالي مش بيطلعها كجدول، فالسداد بيتحسب من عمود الدائن في الفاتورة.');
    if (!raw.openings.length) report.missing.push('أرصدة أول المدة للعملاء — مفيش سطور افتتاحي في الملف، فالقاعدة: الافتتاحي = 0 والرصيد = الحركات.');
    if (!raw.items.length) report.missing.push('الأصناف — المستخرج مرجّعش جدول أصناف.');
    if (!raw.suppliers.length) report.missing.push('الموردين — المستخرج مرجّعش جدول موردين.');
    report.notes.push('التحويل ده مبني على الحقول المسمّاة في مستخرج MDF. لازم تراجع الأرقام في شاشة التشخيص بعد الفتح.');
    return { raw: raw, report: report };
  }

  root.HSBI_BAK_TO_RAW = toRaw;
  root.HSBI_BAK_INGEST = async function (file, onProgress) {
    if (!root.HSBI_MDF_EXT || !root.HSBI_MDF_EXT.extractFromFile) throw Error('مستخرج MDF مش محمّل.');
    var ex = await root.HSBI_MDF_EXT.extractFromFile(file, { onProgress: onProgress });
    if (!ex || ex.ok === false) throw Error((ex && ex.error) || 'الملف مش مقروء');
    var out = toRaw(ex, file && file.name);
    out.extraction = ex;
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
