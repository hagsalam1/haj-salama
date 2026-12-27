/* HSXTOK — تحويل الأسماء والأكواد في سؤال المستخدم لتوكنات قبل ما السؤال يطلع من المتصفح
   الهدف: الموديل ما يشوفش ولا اسم عميل ولا كود. يشوف ⟦P1⟧ / ⟦N1⟧، والتفكيك بيحصل هنا.

   HSXTOK.tokenize(question, customers) →
     { text, map: { '⟦P1⟧': {code, name} }, tokens: n, ambiguous: [ {window, candidates} ] }
   HSXTOK.resolveArgs(args, map) → نفس الباراميترات بس التوكنات بقت أكواد/أسماء حقيقية
*/
(function (root) {
  'use strict';

  var DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function norm(v) {
    var s = String(v == null ? '' : v).replace(DIACRITICS, '');
    s = s.replace(/[٠-٩]/g, function (d) { return String(AR.indexOf(d)); });
    s = s.replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
         .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '');
    return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  function tokens(s) {
    var out = [], re = /\S+/g, m;
    var src = String(s == null ? '' : s);
    while ((m = re.exec(src))) out.push({ raw: m[0], start: m.index, end: m.index + m[0].length, n: norm(m[0]) });
    return out;
  }
  var AMOUNT_CTX = /(اكتر|أكتر|اكثر|أكثر|اقل|أقل|جنيه|جنية|الف|ألف|%|في الميه|ريال|دولار|من|حد|بين)/;
  var CODE_CTX = /(كود|رقم|حساب|عميل|كود العميل|رقم العميل)/;

  function score(a, b) {
    if (root.HSXNAME && root.HSXNAME.score) return root.HSXNAME.score(a, b);
    if (root.fuzzball) return root.fuzzball.ratio(norm(a), norm(b)) / 100;
    return norm(a) === norm(b) ? 1 : 0;
  }

  /* إعداد مسبق: بنحسب طول الاسم المطبَّع مرة واحدة ونخزّنه مع مصفوفة العملاء */
  var PREP = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function prepare(customers) {
    if (PREP && PREP.has(customers)) return PREP.get(customers);
    var out = customers.map(function (c) {
      var n = norm(c.name), k = n.replace(/\s+/g, '');
      return { c: c, nl: n.length, kl: k.length, t: n.split(' ').filter(Boolean) };
    });
    if (PREP) PREP.set(customers, out);
    return out;
  }

  function tokenize(question, customers, opt) {
    opt = opt || {};
    /* سقف التشابه لو الطولين مختلفين: min/max — لو أقل من العتبة مش ممكن يوصلها */
    var CUT = (opt.min == null ? 0.88 : opt.min) - 0.03;
    var prep = prepare(customers);
    function tooFar(wl, wkl, p) {
      var a = Math.min(wl, p.nl) / Math.max(wl, p.nl), b = Math.min(wkl, p.kl) / Math.max(wkl, p.kl);
      return a < CUT && b < CUT;
    }
    var MIN = opt.min == null ? 0.88 : opt.min;
    var src = String(question == null ? '' : question);
    var toks = tokens(src);
    var normTok = toks.map(function (t) { return t.n; });
    var used = new Array(toks.length).fill(false);
    var map = {}, n = 0, ambiguous = [];

    /* ١) أكواد مذكورة صراحة: «كود 811» / «رقم ٨١١» */
    var codes = {};
    customers.forEach(function (c) { codes[String(c.code)] = c; });
    for (var i = 0; i < normTok.length; i++) {
      var t = normTok[i];
      if (!/^\d{1,6}$/.test(t)) continue;
      var prev = i > 0 ? normTok[i - 1] : '';
      var isCodeCtx = CODE_CTX.test(prev);
      var isAmountCtx = AMOUNT_CTX.test(prev) || (i > 1 && AMOUNT_CTX.test(normTok[i - 2]));
      if (!codes[t]) continue;
      if (isAmountCtx && !isCodeCtx) continue;          // رقم مبلغ مش كود
      var CUST_CTX = /(رصيد|كشف|حساب|فاتوره|فاتورة|عميل|عملاء|مديونيه|مديونية)/;
      var hasCust = CUST_CTX.test(prev) || CUST_CTX.test(normTok.slice(0, i).join(' '));
      if (!isCodeCtx && !(opt.bareCodes !== false && hasCust)) continue;  // رقم عريان ما يتحولش كود إلا لو السؤال عن عميل
      used[i] = true;
      n++;
      var tk = '⟦N' + n + '⟧';
      map[tk] = { code: codes[t].code, name: codes[t].name };
      toks[i].raw = tk;
    }

    /* ٢) أسماء العملاء: أطول تطابق من الكلمات المتتالية */
    var cands = customers.map(function (c) { return { c: c, t: norm(c.name).split(' ').filter(Boolean) }; })
      .sort(function (a, b) { return b.t.length - a.t.length; });

    for (var k = 0; k < cands.length; k++) {
      var ct = cands[k].t;
      for (var s = 0; s + ct.length <= normTok.length; s++) {
        var free = true;
        for (var q = 0; q < ct.length; q++) if (used[s + q] || !normTok[s + q]) { free = false; break; }
        if (!free) continue;
        var window = normTok.slice(s, s + ct.length).join(' ');
        if (window !== ct.join(' ')) continue;
        // لازم حدود الكلمة: نتأكد إن التطابق مش جزء من اسم أطول اتاخد قبل كده
        for (var q2 = 0; q2 < ct.length; q2++) used[s + q2] = true;
        n++;
        var tk2 = '⟦P' + n + '⟧';
        map[tk2] = { code: cands[k].c.code, name: cands[k].c.name };
        toks[s].raw = tk2;
        for (var q3 = 1; q3 < ct.length; q3++) toks[s + q3].raw = '';
      }
    }

    /* ٣) أسماء مكتوبة بغلطة: نافذة 1-4 كلمات بدرجة عالية ومطابقة فريدة */
    for (var w = 4; w >= 1; w--) {
      for (var s2 = 0; s2 + w <= normTok.length; s2++) {
        var allFree = true;
        for (var q4 = 0; q4 < w; q4++) if (used[s2 + q4] || !normTok[s2 + q4] || /^\d+$/.test(normTok[s2 + q4])) { allFree = false; break; }
        if (!allFree) continue;
        var win = normTok.slice(s2, s2 + w).join(' ');
        if (win.length < 5) continue;
        var wl = win.length, wkl = win.replace(/\s+/g, '').length;
        var best = null, second = 0, tied = [];
        for (var k2 = 0; k2 < customers.length; k2++) {
          if (tooFar(wl, wkl, prep[k2])) continue;
          var sc = score(win, customers[k2].name);
          if (sc > (best ? best.sc : 0)) { second = best ? best.sc : second; best = { c: customers[k2], sc: sc }; tied = [customers[k2]]; }
          else if (sc === (best ? best.sc : 0)) tied.push(customers[k2]);
          else if (sc > second) second = sc;
        }
        if (!best || best.sc < MIN) continue;
        if (best.sc - second < 0.06 || tied.length > 1) {
          ambiguous.push({ window: src.slice(toks[s2].start, toks[s2 + w - 1].end), candidates: tied.slice(0, 3) });
          for (var q5 = 0; q5 < w; q5++) used[s2 + q5] = true;
          continue;
        }
        n++;
        var tk3 = '⟦P' + n + '⟧';
        map[tk3] = { code: best.c.code, name: best.c.name };
        toks[s2].raw = tk3;
        for (var q6 = 1; q6 < w; q6++) { toks[s2 + q6].raw = ''; used[s2 + q6] = true; }
      }
    }

    var text = toks.map(function (t) { return t.raw; }).filter(function (x) { return x !== ''; }).join(' ');

    /* ٤) حراسة أخيرة: أي كلمة شبه اسم (0.78-0.88) ومش متحولة توكن = suspect → اسأل بدل ما تطلع */
    var suspects = [];
    for (var s3 = 0; s3 < normTok.length; s3++) {
      if (used[s3] || !normTok[s3] || /^\d+$/.test(normTok[s3]) || normTok[s3].length < 4) continue;
      var w2 = normTok[s3];
      var b = 0, bn = '';
      var wl2 = w2.length, wkl2 = w2.replace(/\s+/g, '').length;
      for (var k3 = 0; k3 < customers.length; k3++) {
        if (tooFar(wl2, wkl2, prep[k3])) continue;
        var sc2 = score(w2, customers[k3].name);
        if (sc2 > b) { b = sc2; bn = customers[k3].name; }
      }
      if (b >= 0.78 && b < MIN) suspects.push({ word: toks[s3].raw, nearest: bn, score: +b.toFixed(2) });
    }

    return { text: text, map: map, tokens: n, ambiguous: ambiguous, suspects: suspects };
  }

  function resolveArgs(args, map) {
    if (!args || typeof args !== 'object') return args;
    var out = Array.isArray(args) ? [] : {};
    Object.keys(args).forEach(function (k) {
      var v = args[k];
      if (typeof v === 'string' && map[v]) {
        out[k] = map[v].code;
        out[k + '_name'] = map[v].name;
      } else if (v && typeof v === 'object') {
        out[k] = resolveArgs(v, map);
      } else out[k] = v;
    });
    return out;
  }

  root.HSXTOK = { tokenize: tokenize, resolveArgs: resolveArgs, norm: norm, prepare: prepare };
})(typeof window !== 'undefined' ? window : this);
