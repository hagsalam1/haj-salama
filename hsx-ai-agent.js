/* hsx-ai-agent.js — ربط «المخ» (hsx-agent.js) بـ«الإيدين» (HSX_TOOLS / HSTOOLS).
   الموديل ما بيشوفش ولا اسم ولا كود ولا مبلغ: السؤال بيتحوّل لتوكنات بـHSXTOK قبل الإرسال.
   المفتاح في localStorage بس. مفيش مفتاح/نت/خطأ → المحرك المحلي. صفر كتابة في الداتا. */
(function (root) {
  'use strict';
  var K_KEY = 'hsx_gemini_key', K_MODEL = 'hsx_gemini_model', K_THEME = 'hsx_theme_log';
  var DEFAULT_MODEL = 'gemini-3.1-flash-lite';

  function lsGet(k) { try { return root.localStorage ? root.localStorage.getItem(k) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { if (root.localStorage) root.localStorage.setItem(k, v); } catch (e) {} }
  function getKey() { return String(lsGet(K_KEY) || '').trim(); }
  function getModel() { return String(lsGet(K_MODEL) || DEFAULT_MODEL).trim(); }
  function money(n) { return n == null || !isFinite(Number(n)) ? null : Math.round(Number(n) * 100) / 100; }
  function T() { return root.HSTOOLS || null; }
  function call(tool, fn) { var t = T(); if (!t || typeof t[fn] !== 'function') return { ok: false, kind: 'blocked', text: 'طبقة الأدوات مش متاحة.' }; try { return t[fn].apply(t, arguments.length > 2 ? Array.prototype.slice.call(arguments, 2) : []); } catch (e) { return { ok: false, kind: 'blocked', text: 'فشل التنفيذ: ' + (e && e.message || e) }; } }
  function customers() { var d = root.HSBI_GET_DATA && root.HSBI_GET_DATA(); return (d && d.customers) || []; }

  /* ===== أدوات إضافية للوكيل (نفس شكل DEFS) ===== */
  function extraDefs() {
    return [
      { name: 'get_rep_sales', description: 'مبيعات مندوب أو كل المندوبين: عدد الفواتير · مبيعات · مرتجعات · محصّل · متبقي.',
        params: { type: 'object', properties: { rep: { type: 'string', description: 'كود المندوب — فاضي = الكل' } }, required: [] },
        schema: { rep: { type: 'string', optional: true } } },
      { name: 'open_screen', description: 'يفتح شاشة في المنصة (home · customers · suppliers · prices · reports).',
        params: { type: 'object', properties: { screen: { type: 'string', enum: ['home', 'customers', 'suppliers', 'prices', 'reports'] } }, required: ['screen'] },
        schema: { screen: { type: 'enum', values: ['home', 'customers', 'suppliers', 'prices', 'reports'] } } },
      { name: 'audit_data', description: 'فحص جودة البيانات: مندوب ناقص · سطور ناقصة · تواريخ غلط · فواتير بتاريخ مستقبلي.',
        params: { type: 'object', properties: {}, required: [] }, schema: {} },
      { name: 'set_theme', description: 'تغيير ألوان المنصة (معاينة أولًا ثم موافقة المستخدم).',
        params: { type: 'object', properties: { accent: { type: 'string' }, navy: { type: 'string' }, bg: { type: 'string' }, card: { type: 'string' } }, required: [] },
        schema: { accent: { type: 'string', optional: true, max: 20 }, navy: { type: 'string', optional: true, max: 20 }, bg: { type: 'string', optional: true, max: 20 }, card: { type: 'string', optional: true, max: 20 } } },
      { name: 'set_font', description: 'تغيير حجم الخط (scale من 0.85 إلى 1.3).',
        params: { type: 'object', properties: { scale: { type: 'number' } }, required: ['scale'] },
        schema: { scale: { type: 'number', min: 0.85, max: 1.3 } } },
      { name: 'undo_theme', description: 'يرجّع آخر تغيير في الشكل.', params: { type: 'object', properties: {}, required: [] }, schema: {} },
      { name: 'scan_data', description: 'فحص جودة البيانات: فواتير مش مطابقة · من غير أصناف · تواريخ مستقبلية · أرقام مكررة.', params: { type: 'object', properties: {}, required: [] }, schema: {} }
    ];
  }

  /* ===== الشكل: معاينة قبل التطبيق · تراجع · آخر ١٠ تغييرات ===== */
  var ALLOWED = { accent: 1, navy: 1, 'navy-2': 1, bg: 1, card: 1, 'card-2': 1, text: 1, muted: 1, line: 1, gold: 1 };
  function cssVar(name) { return String(root.getComputedStyle ? root.getComputedStyle(document.documentElement).getPropertyValue('--' + name) : '').trim(); }
  function themeLog() { try { return JSON.parse(lsGet(K_THEME) || '[]'); } catch (e) { return []; } }
  function themeSave(log) { lsSet(K_THEME, JSON.stringify(log.slice(-10))); }
  function applyTheme(vars) {
    Object.keys(vars).forEach(function (k) { document.documentElement.style.setProperty('--' + k, vars[k]); });
  }
  function restoreTheme(vars) {
    Object.keys(vars).forEach(function (k) {
      if (vars[k] == null) document.documentElement.style.removeProperty('--' + k);
      else document.documentElement.style.setProperty('--' + k, vars[k]);
    });
  }
  var pendingTheme = null;
  function setTheme(args) {
    args = args || {};
    var vars = {}, bad = [];
    Object.keys(args).forEach(function (k) {
      if (!ALLOWED[k]) { bad.push(k); return; }
      var v = String(args[k] || '').trim();
      if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$|^rgb|^hsl/.test(v)) { bad.push(k); return; }
      vars[k] = v;
    });
    if (!Object.keys(vars).length) return { ok: false, kind: 'warn', text: 'مفيش لون صالح للتغيير. الألوان المسموحة: ' + Object.keys(ALLOWED).join(' · ') };
    var before = {};
    Object.keys(vars).forEach(function (k) { before[k] = cssVar(k) || null; });
    pendingTheme = { vars: vars, before: before };
    applyTheme(vars);
    return { ok: true, kind: 'theme_preview', text: 'معاينة: تم تغيير ' + Object.keys(vars).map(function (k) { return k + ' → ' + vars[k]; }).join(' · ') + '. أطبّقه؟', pending: true, values: vars };
  }
  function commitTheme() {
    if (!pendingTheme) return { ok: false, kind: 'warn', text: 'مفيش معاينة مفتوحة.' };
    var log = themeLog();
    log.push({ at: new Date().toISOString(), before: pendingTheme.before, after: pendingTheme.vars });
    themeSave(log);
    var r = { ok: true, kind: 'theme_applied', text: 'تم تطبيق التغيير وحفظه على جهازك. للتراجع: زر «تراجع».' };
    pendingTheme = null;
    return r;
  }
  function cancelTheme() { if (pendingTheme) restoreTheme(pendingTheme.before); pendingTheme = null; return { ok: true, kind: 'theme_cancelled', text: 'تم إلغاء المعاينة ورجوع الشكل زي ما كان.' }; }
  function undoTheme() {
    var log = themeLog();
    if (!log.length) return { ok: false, kind: 'warn', text: 'مفيش تغيير محفوظ للتراجع عنه.' };
    var last = log.pop();
    restoreTheme(last.before);
    themeSave(log);
    return { ok: true, kind: 'theme_undone', text: 'تم التراجع عن آخر تغيير في الشكل.' };
  }
  function setFont(args) {
    args = args || {};
    var s = Number(args.scale);
    if (!isFinite(s) || s < 0.85 || s > 1.3) return { ok: false, kind: 'warn', text: 'المقياس لازم يكون بين 0.85 و 1.3.' };
    pendingTheme = { vars: { 'hsx-font-scale': String(s) }, before: { 'hsx-font-scale': cssVar('hsx-font-scale') || null } };
    document.documentElement.style.fontSize = Math.round(16 * s) + 'px';
    return { ok: true, kind: 'theme_preview', text: 'معاينة: حجم الخط ×' + s + '. أطبّقه؟', pending: true };
  }

  /* ===== الإيدين: تنفيذ الأدوات على الداتا المحلية (نفس منطق المنصة) ===== */
  var HANDLERS = {
    get_customer_balance: function (a) { return call('getCustomerBalance', 'getCustomerBalance', String(a.customer || '')); },
    get_customer_statement: function (a) {
      var r = call('getCustomerStatement', 'getCustomerStatement', String(a.customer || ''));
      if (r && r.ok === false && r.candidates) return clarifyFrom(r);
      return r;
    },
    list_customers: function (a) {
      var op = String(a.balance_op || 'gt'), v = Number(a.balance_value), lim = Math.max(1, Math.min(500, Number(a.limit) || 50));
      var r = call('getCustomers', 'getCustomers', { filter: 'positive', sort: 'balance_desc', limit: 500 });
      if (!r || r.ok === false) return r;
      var rows = ((r.value && r.value.rows) || []).filter(function (x) {
        var b = Number(x.balance) || 0;
        if (op === 'gt') return b > v;
        if (op === 'gte') return b >= v;
        if (op === 'lt') return b < v;
        if (op === 'lte') return b <= v;
        return Math.abs(b - v) < 0.01;
      });
      var total = rows.reduce(function (s, x) { return s + (Number(x.balance) || 0); }, 0);
      return { ok: true, tool: 'getCustomers', value: { rows: rows.slice(0, lim), count: rows.length, total: money(total), filterValue: v, filterOp: op, summary: { totalPositive: money(total), count: rows.length } }, source: (r.source || 'النسخة المحمّلة'), asOf: r.asOf, period: null, note: 'الشرط: الرصيد ' + op + ' ' + v + ' · النتائج: ' + rows.length + ' · الإجمالي: ' + money(total) };
    },
    list_late_customers: function (a) { return call('getLateCustomers', 'getLateCustomers', Number(a.days) || 60); },
    search_invoices: function (a) { return searchInvoices(a); },
    get_rep_sales: function (a) {
      var r = root.HSX_TOOLS && root.HSX_TOOLS.call ? root.HSX_TOOLS.call('repSales', { rep: a.rep || '' }) : null;
      if (!r || r.status !== 'ok') return { ok: false, kind: 'warn', text: (r && r.error) || 'تعذر حساب مبيعات المندوب.' };
      var x = r.result;
      return { ok: true, tool: 'repSales', value: { rows: [{ rep: r.rep, invoices: x.invoices, sales: x.sales, returns: x.returns, collected: x.collected, remaining: x.remaining }] }, source: 'النسخة المحمّلة', asOf: new Date().toISOString().slice(0, 10), period: null };
    },
    open_screen: function (a) {
      var r = root.HSX_TOOLS && root.HSX_TOOLS.call ? root.HSX_TOOLS.call('openScreen', { screen: a.screen }) : null;
      if (!r || r.status !== 'ok') return { ok: false, kind: 'warn', text: (r && r.error) || 'تعذر فتح الشاشة.' };
      return { ok: true, kind: 'help', text: 'تم فتح شاشة «' + a.screen + '».' };
    },
    audit_data: function () {
      var r = root.HSX_TOOLS && root.HSX_TOOLS.call ? root.HSX_TOOLS.call('auditData', {}) : null;
      if (!r || r.status !== 'ok') return { ok: false, kind: 'warn', text: (r && r.error) || 'تعذر الفحص.' };
      var rows = (r.issues || []).map(function (i) { return [i.code, i.message, i.count, i.amount || 0]; });
      return { ok: true, tool: 'auditData', value: { rows: rows, issues: r.issues, count: rows.length }, source: 'النسخة المحمّلة', asOf: new Date().toISOString().slice(0, 10), period: null, note: rows.length ? '' : 'مفيش ملاحظات.' };
    },
    set_theme: setTheme,
    set_font: setFont,
    undo_theme: undoTheme,
    scan_data: function () {
      var r = root.HSX && root.HSX._anomalyScan ? root.HSX._anomalyScan() : null;
      if (!r) return { ok: false, kind: 'warn', text: 'محرك الفحص مش متاح.' };
      var rows = Object.keys(r.byCode || {}).map(function (k) { return [k, r.byCode[k]]; });
      return { ok: true, tool: 'scanData', value: { rows: rows, count: r.total, summary: r.byCode }, source: 'النسخة المحمّلة', asOf: new Date().toISOString().slice(0, 10), period: null, note: (root.HSXANOMALY && root.HSXANOMALY.headline) ? root.HSXANOMALY.headline(r) : '' };
    },
    ask_clarification: function (a) { return { ok: false, kind: 'clarify', text: String(a.question || 'حدد المطلوب أكتر.'), question: String(a.question || '') }; }
  };

  function clarifyFrom(r) {
    return { ok: false, kind: 'clarify', text: r.reason || 'فيه أكتر من مطابق — حدد.', candidates: r.candidates || [] };
  }

  function searchInvoices(a) {
    var d = root.HSBI_GET_DATA && root.HSBI_GET_DATA();
    if (!d) return { ok: false, kind: 'warn', text: 'مفيش نسخة محمّلة.' };
    var q = String(a.q || '').trim(), kind = String(a.kind || 'any');
    if (!q) return { ok: false, kind: 'warn', text: 'اكتب رقم الفاتورة أو اسم العميل.' };
    var all = (d.invoices || []).concat(d.futureInvoices || []);
    var rows = all.filter(function (v) {
      var k = String(v.kind || 'sale');
      if (kind === 'sale' && k !== 'sale' && k !== 'saleback') return false;
      if (kind === 'buy' && k !== 'purchase') return false;
      return String(v.number || '').indexOf(q) >= 0 || String(v.customer_name || v.debtor_name || '').indexOf(q) >= 0;
    }).slice(0, 50).map(function (v) {
      return [String(v.number), String(v.date || '').slice(0, 10), String(v.customer_name || ''), money(Number(v.debtor) || 0), String(v.kind || 'sale')];
    });
    return { ok: true, tool: 'searchInvoices', value: { rows: rows, count: rows.length }, source: 'النسخة المحمّلة', asOf: new Date().toISOString().slice(0, 10), period: null };
  }

  /* ===== الشبكة: نداء جوجل مباشرة (المفتاح من الجهاز) ===== */
  var API = 'https://generativelanguage.googleapis.com/v1beta';
  function transport(req) {
    var key = getKey();
    if (!key) return Promise.reject(new Error('no-key'));
    var model = req.model || getModel();
    var url = API + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key);
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req.body) })
      .then(function (r) { return r.json().then(function (j) { var o = j && typeof j === 'object' ? j : {}; o.status = r.status; return o; }); });
  }
  function listModels() {
    var key = getKey();
    if (!key) return Promise.resolve([]);
    return fetch(API + '/models?key=' + encodeURIComponent(key))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var out = ((j && j.models) || []).filter(function (m) {
          return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0;
        }).map(function (m) { return String(m.name || '').replace(/^models\//, ''); });
        return out;
      }).catch(function () { return []; });
  }
  function pickDefault(list) {
    var lite = list.filter(function (m) { return /flash-lite/.test(m) && !/vision|thinking|exp|preview/.test(m); });
    if (lite.length) return lite.sort().reverse()[0];
    var flash = list.filter(function (m) { return /flash/.test(m) && !/vision|exp|preview/.test(m); });
    if (flash.length) return flash.sort().reverse()[0];
    return list[0] || DEFAULT_MODEL;
  }

  /* ===== السؤال: توكنات → موديل → تنفيذ محلي ===== */
  function localEngine(q) {
    var r = null;
    try {
      if (root.HSAI_ASSIST && root.HSAI_ASSIST._localRun) r = root.HSAI_ASSIST._localRun(q);
      else if (root.HSAI_ASSIST && root.HSAI_ASSIST.run) r = root.HSAI_ASSIST.run(q);
    } catch (e) { r = null; }
    return Promise.resolve(r).then(function (res) {
      var o = (res && typeof res === 'object') ? res : { ok: false, kind: 'warn', text: 'الوضع المحلي: مفيش إجابة جاهزة للسؤال ده.' };
      o.localMode = true;
      return o;
    }, function () {
      return { ok: false, kind: 'warn', text: 'الوضع المحلي: تعذر تنفيذ السؤال.', localMode: true };
    });
  }

  /* سؤال عام (مش بيانات): يروح للموديل مباشرة زي جيميناي — من غير أدوات ولا قوالب.
     الأسماء بتتحول توكن قبل الإرسال زي أي سؤال تاني. */
  var DATA_HINT = /(رصيد|ارصده|أرصدة|فاتور|كشف|حساب|مبيعات|مبيعات|عميل|عملاء|مورد|مندوب|مناديب|صنف|اصناف|أصناف|سعر|اسعار|أسعار|مديون|متأخر|تحصيل|داخل|تقرير|تقارير|خزنه|خزنة|دفع|سداد|باقي|متبقي|اكتر من|أكتر من|اقل من|أقل من)/;
  function isDataQuestion(text, tok) {
    if (tok && (tok.tokens > 0 || (tok.ambiguous && tok.ambiguous.length))) return true;
    return DATA_HINT.test(String(text || '').slice(0, 400));
  }
  function chatOnce(question) {
    var key = getKey();
    if (!key) return localEngine(question);
    var model = getModel();
    var body = { contents: [{ role: 'user', parts: [{ text: String(question || '') }] }], generationConfig: { temperature: 0.7, maxOutputTokens: 800 } };
    return fetch(API + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().then(function (j) {
        if (r.status >= 400 || !j) return localEngine(question);
        var AG = root.HSXAGENT;
        var read = AG && AG.readResponse ? AG.readResponse(j) : null;
        if (read && read.type === 'text' && read.text) return { ok: true, kind: 'ai_text', text: read.text, model: model };
        return localEngine(question);
      });
    }, function () { return localEngine(question); });
  }

  /* صياغة الرد: الموديل يكتب جملة، والحارس يرفض أي رقم مش موجود في النتيجة.
     الأسماء مش بتتبعت — الأرقام والحقول بس. لو الحارس رفض → القالب المحلي. */
  function factsOf(res) {
    var v = (res && res.value) || {}, f = { tool: String((res && res.tool) || '') };
    ['count', 'total', 'closing', 'balance', 'opening', 'filterValue'].forEach(function (k) { if (v[k] != null && isFinite(Number(v[k]))) f[k] = Number(v[k]); });
    if (Array.isArray(v.rows)) f.rows = v.rows.length;
    if (v.summary) {
      ['totalPositive', 'totalNegative', 'totalNet', 'zeroCount'].forEach(function (k) { if (v.summary[k] != null && isFinite(Number(v.summary[k]))) f[k] = Number(v.summary[k]); });
    }
    return f;
  }
  function phrase(res) {
    var SAY = root.HSXPROMPT && root.HSXPROMPT.SAY, G = root.HSXSAY;
    if (!SAY || !G || !res || res.ok !== true) return Promise.resolve(res);
    var key = getKey();
    if (!key) return Promise.resolve(res);
    var facts = factsOf(res);
    if (!Object.keys(facts).length) return Promise.resolve(res);
    var body = { contents: [{ role: 'user', parts: [{ text: String(SAY) + '\n' + JSON.stringify(facts) }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 200 } };
    return fetch(API + '/models/' + encodeURIComponent(getModel()) + ':generateContent?key=' + encodeURIComponent(key), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }).then(function (r) { return r.json(); }).then(function (j) {
      var AG = root.HSXAGENT, read = AG && AG.readResponse ? AG.readResponse(j) : null;
      if (!read || read.type !== 'text' || !read.text) return res;
      /* الحارس بيقرأ ctx.result/ctx.args — فبنمرر الحقائق كـresult وكمان أرقامها جاهزة */
      var allowedNums = [];
      Object.keys(facts).forEach(function (k) { if (typeof facts[k] === 'number') allowedNums.push(facts[k]); });
      var ctx = { result: facts, args: null, templateNumbers: allowedNums };
      var out = G.renderWithModel(read.text, ctx);
      if (out && out.source === 'model' && out.text) res.aiAnswer = out.text;
      return res;
    }, function () { return res; });
  }

  function askAgent(q) {
    var AG = root.HSXAGENT, TK = root.HSXTOK;
    if (!AG || !TK) return Promise.resolve(localEngine(q));
    if (!getKey()) return localEngine(q);
    if (!AG._patched) { extraDefs().forEach(function (d) { AG.defs.push(d); }); AG._patched = true; }
    /* الفلتر الأول (مناطق/مبالغ/فترات) — قبل التوكنة، عشان اسم منطقة زي «ميت رهينة»
       مايتحوّلش لاسم عميل. */
    var FLT = root.HSXFILTER, flt = null;
    try {
      var meta0 = (root.HSBI_GET_DATA && root.HSBI_GET_DATA().meta) || {};
      if (FLT && FLT.parse) flt = FLT.parse(q, { ref: meta0.day || meta0.period_to || '' });
    } catch (e) { flt = null; }
    var tok = TK.tokenize(q, customers());
    /* لو التوكنة خدت اسم منطقة كأنه عميل — نرجّعه منطقة */
    if (flt && flt.area && tok.map) {
      var areaN = String((FLT.norm ? FLT.norm(flt.area) : flt.area) || '');
      Object.keys(tok.map).forEach(function (k) {
        var nmn = String((FLT.norm ? FLT.norm(tok.map[k].name) : tok.map[k].name) || '');
        if (areaN && (nmn.indexOf(areaN) >= 0 || areaN.indexOf(nmn) >= 0)) {
          tok.text = String(tok.text).split(k).join('منطقة ' + flt.area);
          delete tok.map[k];
          tok.tokens = Math.max(0, (tok.tokens || 1) - 1);
        }
      });
    }
    /* منطقة اتلخبطت مع اسم عميل → مش سؤال توضيح، دي فلتر */
    if (flt && flt.area && tok.ambiguous && tok.ambiguous.length) {
      var an2 = String((FLT.norm ? FLT.norm(flt.area) : flt.area) || '');
      tok.ambiguous = tok.ambiguous.filter(function (a) {
        var w = String((FLT.norm ? FLT.norm(a.window) : a.window) || '');
        return !(an2 && (w.indexOf(an2) >= 0 || an2.indexOf(w) >= 0));
      });
    }
    if (tok.ambiguous && tok.ambiguous.length) {
      var cands = tok.ambiguous[0].candidates || [];
      return Promise.resolve({ ok: false, kind: 'clarify', text: 'الاسم «' + tok.ambiguous[0].window + '» ينطبق على أكتر من عميل — حدد:', candidates: cands.map(function (c) { return { code: String(c.code), name: String(c.name || '') }; }) });
    }
    var question = tok.text;
    /* فلتر محلي (مناطق/مبالغ/فترات): لو الثقة عالية ومفيش تعارض، بنحطه في نص الطلب.
       لو الثقة ضعيفة أو فيه تعارض — مابنستخدمهوش خالص (أسوأ من مفيش فلتر). */
    try {
      if (FLT && FLT.parse) {
        var f = flt;
        var usable = f && f.fields > 0 && f.fields >= 2 && !f.conflict && f.confidence !== 'low';
        if (usable) {
          var bits = [];
          if (f.area) bits.push('المنطقة: ' + f.area);
          if (f.amount) bits.push('المبلغ: ' + (f.amount.op || '') + ' ' + f.amount.value);
          if (f.period) bits.push('الفترة: ' + (f.period.label || f.period.from || ''));
          if (f.status) bits.push('الحالة: ' + f.status);
          if (bits.length) { question = question + ' · فلتر محلي: ' + bits.join(' · '); root.__hsxLastFilter = f; }
        } else { root.__hsxLastFilter = null; }
      }
    } catch (e) {}
    if (tok.suspects && tok.suspects.length) {
      var w = tok.suspects[0].word;
      var fr = null;
      try { fr = root.HSTOOLS && root.HSTOOLS._findCustomer ? root.HSTOOLS._findCustomer(w) : null; } catch (e) { fr = null; }
      if (fr && fr.ambiguous && fr.ambiguous.length) {
        return Promise.resolve({ ok: false, kind: 'clarify', text: 'الاسم «' + w + '» محتاج توضيح — حدد:', candidates: fr.ambiguous.slice(0, 3).map(function (c) { return { code: String(c.code), name: String(c.name || '') }; }) });
      }
      question = question.replace(w, '');
    }
    if (!tok.tokens && !(tok.ambiguous && tok.ambiguous.length)) {
      var words = String(question || '').trim().split(/\s+/).filter(Boolean);
      if (words.length && words.length <= 3) {
        var fr2 = null;
        try { fr2 = root.HSTOOLS && root.HSTOOLS._findCustomer ? root.HSTOOLS._findCustomer(question) : null; } catch (e) { fr2 = null; }
        if (fr2 && fr2.ambiguous && fr2.ambiguous.length) {
          return Promise.resolve({ ok: false, kind: 'clarify', text: 'الاسم «' + question.trim() + '» ينطبق على أكتر من عميل — حدد:', candidates: fr2.ambiguous.slice(0, 3).map(function (c) { return { code: String(c.code), name: String(c.name || '') }; }) });
        }
      }
    }
    if (!isDataQuestion(question, tok)) return chatOnce(question);
    var handlers = {};
    Object.keys(HANDLERS).forEach(function (k) { handlers[k] = function (a) { return HANDLERS[k](a || {}); }; });
    var opt = { model: getModel(), map: tok.map };
    function runOnce() { return AG.turnWithFallback(question, handlers, transport, function () { return localEngine(q); }, opt); }
    return runOnce().then(function (r) {
      if (r.status !== 'bad_call') return settle(r);
      /* أمر مش مطابق للـschema: رفض + إعادة محاولة واحدة بس */
      return runOnce().then(function (r2) { return settle(r2, true); });
    });

    function settle(r, retried) {
      if (r.status === 'ok') {
        var res = r.result;
        if (res && typeof res === 'object') { res.prompt = question; return phrase(res); }
        return localEngine(q);
      }
      if (r.status === 'bad_call') {
        return { ok: false, kind: 'clarify', text: 'الأمر اللي رجع من الموديل مش مطابق' + (retried ? ' بعد إعادة المحاولة' : '') + ' — اترفض من غير تنفيذ. اكتب الطلب بصيغة أوضح (مثال: كشف حساب محمد جعفر).' };
      }
      if (r.status === 'fallback') {
        return Promise.resolve(r.result && typeof r.result.then === 'function' ? r.result : (r.result || localEngine(q))).then(function (l) {
          var o = (l && typeof l === 'object') ? l : { ok: false, kind: 'warn', text: 'الوضع المحلي.' };
          o.localMode = true; o.reason = r.reason; return o;
        });
      }
      return localEngine(q);
    }
  }

  /* ===== وصل الأسلاك: HSAI_ASSIST.ask بيستخدم الوكيل، والمحلي هو الاحتياطي ===== */
  function wire() {
    var A = root.HSAI_ASSIST;
    if (!A || A._hsxWired) return false;
    var orig = A.ask;
    A.ask = function (q) {
      var qq = String(q == null ? '' : q).trim();
      if (!qq) return orig.call(A, q);
      return askAgent(qq).then(function (res) {
        if (res && res.ok === false && (res.kind === 'theme_preview' || res.kind === 'theme_applied' || res.kind === 'theme_cancelled' || res.kind === 'theme_undone')) { renderThemePrompt(res); return res; }
        return res;
      }).catch(function () { return localEngine(qq); });
    };
    A._hsxWired = true;
    A._localRun = orig;
    return true;
  }

  /* ===== شاشة الإعداد: المفتاح · الموديل · الشكل ===== */
  function renderThemePrompt(res) {
    var log = document.getElementById('hsaiHomeLog');
    if (!log) return;
    var d = document.createElement('div');
    d.className = 'hsai-turn';
    d.innerHTML = '<div class="hsai-msg hsai-warn">' + String(res.text || '') + '</div>' +
      (res.pending ? '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="chip active" data-hsx-theme="apply">أطبّقه</button><button type="button" class="chip" data-hsx-theme="cancel">إلغاء</button></div>' : '');
    log.appendChild(d);
    d.addEventListener('click', function (e) {
      var a = e.target && e.target.getAttribute && e.target.getAttribute('data-hsx-theme');
      if (!a) return;
      var r = a === 'apply' ? commitTheme() : cancelTheme();
      d.innerHTML = '<div class="hsai-msg ' + (r.ok ? 'hsai-good' : 'hsai-warn') + '">' + String(r.text || '') + '</div>';
    });
  }

  function panel() {
    var old = document.getElementById('hsxAgentPanel');
    if (old) { old.remove(); return; }
    var p = document.createElement('div');
    p.id = 'hsxAgentPanel';
    p.setAttribute('dir', 'rtl');
    p.style.cssText = 'position:fixed;inset:auto 12px 76px 12px;max-width:420px;margin-inline:auto;z-index:9999;background:var(--card,#fff);color:var(--text,#0f172a);border:1px solid var(--line,#e2e8f0);border-radius:14px;padding:12px;box-shadow:0 18px 40px rgba(0,0,0,.28);font-size:14px;max-height:70vh;overflow:auto';
    p.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>إعداد المساعد</b><button type="button" id="hsxAPClose" class="chip">إغلاق</button></div>' +
      '<label style="display:block;margin:6px 0 2px">مفتاح Gemini (يتخزن على جهازك فقط)</label>' +
      '<input type="password" id="hsxAPKey" placeholder="AIza..." style="width:100%;padding:8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);background:var(--bg,#f8fafc);color:inherit" value="' + (getKey() ? '••••••••' : '') + '">' +
      '<div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="chip active" id="hsxAPSave">حفظ المفتاح</button><button type="button" class="chip" id="hsxAPClear">مسح</button><button type="button" class="chip" id="hsxAPModels">جلب الموديلات</button></div>' +
      '<div id="hsxAPStatus" style="margin-top:8px;font-size:12px;color:var(--muted,#64748b)">' + (getKey() ? 'المفتاح محفوظ · الموديل: ' + getModel() : 'مفيش مفتاح — المساعد بيشتغل بالوضع المحلي') + '</div>' +
      '<div style="margin-top:12px;border-top:1px solid var(--line,#e2e8f0);padding-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="chip active" id="hsxAPCheck">فحص النسخة</button><button type="button" class="chip" id="hsxAPAnom">افحص البيانات</button><button type="button" class="chip" id="hsxAPSelf">افحص الشاشات</button></div>' +
      '<div style="margin-top:12px;border-top:1px solid var(--line,#e2e8f0);padding-top:8px"><b>الشكل</b>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:6px"><span>اللون الأساسي</span><input type="color" id="hsxAPAccent" value="' + (cssVar('accent') || '#10b981') + '"><button type="button" class="chip" id="hsxAPPreview">معاينة</button><button type="button" class="chip" id="hsxAPUndo">تراجع</button></div></div>';
    document.body.appendChild(p);
    var S = function (id) { return document.getElementById(id); };
    S('hsxAPClose').onclick = function () { p.remove(); };
    S('hsxAPSave').onclick = function () { var v = String(S('hsxAPKey').value || '').trim(); if (v && v.indexOf('•') < 0) { lsSet(K_KEY, v); S('hsxAPStatus').textContent = 'تم حفظ المفتاح على جهازك · الموديل: ' + getModel(); } else S('hsxAPStatus').textContent = 'اكتب المفتاح الأول.'; };
    S('hsxAPClear').onclick = function () { try { root.localStorage.removeItem(K_KEY); } catch (e) {} S('hsxAPStatus').textContent = 'تم مسح المفتاح — الوضع المحلي.'; };
    S('hsxAPModels').onclick = function () {
      S('hsxAPStatus').textContent = 'بجيب قائمة الموديلات…';
      listModels().then(function (list) {
        if (!list.length) { S('hsxAPStatus').textContent = 'مفيش موديلات متاحة (المفتاح غلط أو النت مقطوع) — الوضع المحلي.'; return; }
        var best = pickDefault(list);
        if (!lsGet(K_MODEL)) lsSet(K_MODEL, best);
        S('hsxAPStatus').innerHTML = 'المتاح: ' + list.slice(0, 6).join(' · ') + '<br>المستخدم حاليًا: <b>' + getModel() + '</b>';
      });
    };
    S('hsxAPPreview').onclick = function () { var r = setTheme({ accent: S('hsxAPAccent').value }); renderThemePrompt(r); };
    S('hsxAPSelf').onclick = function () { p.remove(); try { if (root.HSX && root.HSX.selfcheck) root.HSX.selfcheck(); } catch (e) {} };
    S('hsxAPAnom').onclick = function () { p.remove(); try { if (root.HSX && root.HSX.anomaly) root.HSX.anomaly(); } catch (e) {} };
    S('hsxAPCheck').onclick = function () { p.remove(); try { if (root.HSX && root.HSX.check) root.HSX.check(); } catch (e) {} };
    S('hsxAPUndo').onclick = function () { var r = undoTheme(); S('hsxAPStatus').textContent = String(r.text || ''); };
  }

  /* بعد أي رفع: افتح «فحص النسخة» تلقائيًا عشان الجداول الفاضية تبان فورًا */
  function watchUpload() {
    if (root.__hsxCheckWired) return;
    root.__hsxCheckWired = true;
    document.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || t.id !== 'hsxUpInput') return;
      setTimeout(function () { try { if (root.HSX && root.HSX.check) root.HSX.check(); } catch (err) {} }, 5000);
    }, true);
  }

  function mount() {
    wire();
    watchUpload();
    if (document.getElementById('hsxAgentBtn')) return;
    var b = document.createElement('button');
    b.id = 'hsxAgentBtn';
    b.type = 'button';
    b.title = 'إعداد المساعد';
    b.textContent = '⚙';
    b.style.cssText = 'position:fixed;inset-inline-start:12px;bottom:76px;z-index:9998;width:40px;height:40px;border-radius:50%;border:1px solid var(--line,#cbd5e1);background:var(--card,#fff);color:var(--text,#0f172a);font-size:18px;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.2)';
    b.onclick = panel;
    document.body.appendChild(b);
  }

  root.HSX_AI = { ask: askAgent, wire: wire, mount: mount, panel: panel, transport: transport, listModels: listModels, pickDefault: pickDefault, setTheme: setTheme, commitTheme: commitTheme, cancelTheme: cancelTheme, undoTheme: undoTheme, setFont: setFont, handlers: HANDLERS, getKey: getKey, getModel: getModel, DEFAULT_MODEL: DEFAULT_MODEL };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})(typeof window !== 'undefined' ? window : this);
