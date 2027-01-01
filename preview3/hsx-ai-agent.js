/* hsx-ai-agent.js — ربط «المخ» (hsx-agent.js) بـ«الإيدين» (HSX_TOOLS / HSTOOLS).
   الموديل ما بيشوفش ولا اسم ولا كود ولا مبلغ: السؤال بيتحوّل لتوكنات بـHSXTOK قبل الإرسال.
   المفتاح في localStorage بس. مفيش مفتاح/نت/خطأ → المحرك المحلي. صفر كتابة في الداتا. */
(function (root) {
  'use strict';
  var K_KEY = 'hsx_gemini_key', K_MODEL = 'hsx_gemini_model', K_THEME = 'hsx_theme_log';
  /* v281 (مقاس على اللايف 28/12): gemini-2.0-flash و2.5-flash بيرجعوا 404
     «no longer available». الشغال فعلًا: gemini-3-flash-preview (والبديل
     gemini-3.5-flash-lite). الترتيب هنا هو اللي بيستخدمه pickDefault. */
  var DEFAULT_MODEL = 'gemini-3-flash-preview';
  /* v350 (طلب صاحب المنصة 28/12): gemini-3-flash-preview بيرجع 503 «high demand»
     أحيانًا. الترتيب بقى: 3-flash-preview → 2.5-flash → 3.5-flash-lite → 3.1-flash-lite.
     لو موديل مش متاح (404) السلسلة بتكمّل للي بعده، والاحتياطي المحلي آخر واحد. */
  var MODEL_FALLBACKS = ['gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

  function lsGet(k) { try { return root.localStorage ? root.localStorage.getItem(k) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { if (root.localStorage) root.localStorage.setItem(k, v); } catch (e) {} }
  function getKey() { var c = root.HSX_AIKEY && root.HSX_AIKEY.cachedKey ? String(root.HSX_AIKEY.cachedKey() || '').trim() : ''; return c || String(lsGet(K_KEY) || '').trim(); }
  function getModel() { var c = root.HSX_AIKEY && root.HSX_AIKEY.cachedModel ? String(root.HSX_AIKEY.cachedModel() || '').trim() : ''; return c || String(lsGet(K_MODEL) || DEFAULT_MODEL).trim(); }
  function money(n) { return n == null || !isFinite(Number(n)) ? null : Math.round(Number(n) * 100) / 100; }
  function T() { return root.HSTOOLS || null; }
  function call(tool, fn) { var t = T(); if (!t || typeof t[fn] !== 'function') return { ok: false, kind: 'blocked', text: 'طبقة الأدوات مش متاحة.' }; try { return t[fn].apply(t, arguments.length > 2 ? Array.prototype.slice.call(arguments, 2) : []); } catch (e) { return { ok: false, kind: 'blocked', text: 'فشل التنفيذ: ' + (e && e.message || e) }; } }
  function customers() { var d = root.HSBI_GET_DATA && root.HSBI_GET_DATA(); return (d && d.customers) || []; }
  /* v279 (نقل من v269): المساعد بقى يعرف الموردين كأطراف كمان، مش العملاء بس —
     عشان كشف حساب المورد يشتغل والأسماء تتعمّى قبل الإرسال. */
  function suppliers() { var d = root.HSBI_GET_DATA && root.HSBI_GET_DATA(); return (d && d.suppliers) || []; }
  function aiEntities() {
    var all = (customers() || []).map(function (x) { return { code: x.code, name: x.name, entityType: 'customer' }; });
    (suppliers() || []).forEach(function (x) { all.push({ code: x.code, name: x.name, entityType: 'supplier' }); });
    return all;
  }
  function tokenizeEntities(question) {
    var TK = root.HSXTOK, list = aiEntities(), src = String(question == null ? '' : question);
    if (!TK || typeof TK.tokenize !== 'function') return { text: src, map: {}, tokens: 0, ambiguous: [], suspects: [] };
    /* العربية بتلصق واو العطف ببداية الاسم: «ومورد»؛ نفصلها قبل المطابقة حتى لا يتسرّب الاسم خامًا. */
    list.forEach(function (x) {
      var name = String(x.name || '').trim();
      if (!name) return;
      var escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      try { src = src.replace(new RegExp('(^|[\\s،])و(?=' + escaped + ')', 'g'), '$1و '); } catch (e) {}
    });
    return TK.tokenize(src, list);
  }
  /* الاسم اللي موجود كعميل ومورد مع بعض: مش هنخمّن — نسأل «أنهي طرف؟» قبل أي رقم. */
  function partyNameCollision(question) {
    var TK = root.HSXTOK;
    if (!TK || typeof TK.norm !== 'function') return null;
    var qn = ' ' + TK.norm(question) + ' ';
    var seen = Object.create(null), rows = [];
    aiEntities().forEach(function (x) {
      var nm = TK.norm(x.name);
      if (!nm) return;
      if (!seen[nm]) seen[nm] = [];
      if (!seen[nm].some(function (v) { return v.entityType === x.entityType && String(v.code) === String(x.code); })) seen[nm].push(x);
    });
    Object.keys(seen).some(function (nm) {
      var types = {};
      seen[nm].forEach(function (x) { types[x.entityType] = true; });
      if (Object.keys(types).length > 1 && qn.indexOf(' ' + nm + ' ') >= 0) { rows = seen[nm]; return true; }
      return false;
    });
    return rows.length ? rows : null;
  }

  /* ===== أدوات إضافية للوكيل (نفس شكل DEFS) ===== */
  function extraDefs() {
    return [
      { name: 'get_rep_sales', description: 'مبيعات مندوب أو كل المندوبين: عدد الفواتير · مبيعات · مرتجعات · محصّل · متبقي.',
        params: { type: 'object', properties: { rep: { type: 'string', description: 'كود المندوب — فاضي = الكل' } }, required: [] },
        schema: { rep: { type: 'string', optional: true } } },
      { name: 'get_supplier_statement', description: 'كشف حساب مورد واحد: رصيد أول المدة والمشتريات والمدفوعات والرصيد الحالي. استخدم رمز المورد بدل الاسم.',
        params: { type: 'object', properties: { supplier: { type: 'string', description: 'رمز المورد الذي تم تحويل اسمه إلى رمز آمن' } }, required: ['supplier'] },
        schema: { supplier: { type: 'string', min: 1, max: 80 } } },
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
      { name: 'scan_data', description: 'فحص جودة البيانات: فواتير مش مطابقة · من غير أصناف · تواريخ مستقبلية · أرقام مكررة.', params: { type: 'object', properties: {}, required: [] }, schema: {} },
      /* v515 (عطل 30/12): «عندي مورد اسمه <اسم المورد> عاوز أعرف الأصناف اللي جت الشهر ده». */
      { name: 'get_supplier_items', description: 'أصناف مورد معيّن في فترة من فواتير الشراء: الكمية · القيمة · آخر سعر · عدد الفواتير. بيقبل جزء من الاسم (مثل أول كلمة من اسم المورد).',
        params: { type: 'object', properties: {
          supplier: { type: 'string', description: 'اسم المورد أو جزء منه' },
          from: { type: 'string', description: 'من تاريخ yyyy-mm-dd (اختياري)' },
          to: { type: 'string', description: 'إلى تاريخ yyyy-mm-dd (اختياري)' }
        }, required: ['supplier'] },
        schema: { supplier: { type: 'string', min: 1, max: 80 }, from: { type: 'string', optional: true, max: 10 }, to: { type: 'string', optional: true, max: 10 } } }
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
    get_supplier_statement: function (a) {
      return call('getSupplierStatement', 'getSupplierStatement', String(a.supplier || ''));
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
    get_supplier_items: function (a) {
      var q = String(a.supplier || '').replace(/\s+/g, ' ').trim();
      var from = String(a.from || '').slice(0, 10), to = String(a.to || '').slice(0, 10);
      var d0 = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {};
      /* v538 (لايف 30/12): الموديل كان بيخترع فترة (2024-05) — بنقيّد الفترة على
         تاريخ البيانات الفعلي، ولو الفترة بره المدى بنسيبها فاضية (كل الفترة). */
      try {
        var __day = String((d0.meta && d0.meta.day) || '').slice(0, 10);
        if (__day) {
          var __y = __day.slice(0, 4), __m = __day.slice(5, 7);
          if (!from && !to && /الشهر|شهر/.test(String(a.__q || ''))) { from = __y + '-' + __m + '-01'; to = __day; }
          if (from && from > __day) { from = ''; to = ''; }
          if (to && to > __day) to = __day;
          if (from && from.slice(0, 4) < '2000') { from = ''; to = ''; }
        }
      } catch (eDt) { }
      var invs = [].concat(d0.invoices || [], d0.allInvoices || []).filter(function (v) { return v && String(v.kind) === 'purchase'; });
      var norm = function (t) { return String(t == null ? '' : t).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(); };
      var nq = norm(q);
      var names = {};
      invs.forEach(function (v) { var n = String(v.supplier_name || v.supplier || '').trim(); if (n) names[n] = 1; });
      var allNames = Object.keys(names);
      var hitNames = allNames.filter(function (n) { return norm(n).indexOf(nq) >= 0; });
      if (!hitNames.length) {
        var near = allNames.filter(function (n) { return norm(n).indexOf(nq.slice(0, 3)) >= 0; }).slice(0, 3);
        return { ok: true, tool: 'getSupplierItems', value: { rows: [], count: 0 },
          source: 'فواتير الشراء في النسخة', asOf: new Date().toISOString().slice(0, 10), period: (from || to) ? (from + ' → ' + to) : 'كل الفترة',
          note: 'مفيش مورد اسمه فيه «' + q + '» في فواتير الشراء' + ((from || to) ? (' في الفترة ' + (from || 'البداية') + ' → ' + (to || 'آخر حركة')) : '') + '.'
            + (near.length ? (' أقرب أسماء: ' + near.join(' · ') + '.') : ' (مفيش أي مورد قريب بالاسم.)') };
      }
      var docs = invs.filter(function (v) {
        var n = String(v.supplier_name || v.supplier || '').trim();
        if (hitNames.indexOf(n) < 0) return false;
        var dd = String(v.date || '').slice(0, 10);
        if (from && dd && dd < from) return false;
        if (to && dd && dd > to) return false;
        return true;
      });
      if (!docs.length) {
        return { ok: true, tool: 'getSupplierItems', value: { rows: [], count: 0 }, source: 'فواتير الشراء في النسخة', asOf: new Date().toISOString().slice(0, 10), period: (from || to) ? (from + ' → ' + to) : 'كل الفترة',
          note: 'المورد «' + hitNames.join(' · ') + '» موجود، بس مفيش فواتير شراء منه' + ((from || to) ? (' في الفترة ' + (from || 'البداية') + ' → ' + (to || 'آخر حركة')) : '') + '.' };
      }
      var agg = {};
      docs.forEach(function (v) {
        var dd = String(v.date || '').slice(0, 10);
        (v.lines || []).forEach(function (l) {
          if (!l) return;
          var nm = String(l.item_name || l.name || l.item_code || '').trim();
          if (!nm) return;
          var qty = Number(l.qty) || 0, price = Number(l.price) || 0;
          var e = agg[nm] || (agg[nm] = { name: nm, qty: 0, value: 0, lastPrice: 0, lastDate: '', docs: {} });
          e.qty += qty; e.value += qty * price;
          if (dd >= (e.lastDate || '')) { e.lastDate = dd; e.lastPrice = price; }
          e.docs[String(v.number || dd)] = 1;
        });
      });
      var rows = Object.keys(agg).map(function (k) { var e = agg[k]; return [e.name, Math.round(e.qty * 100) / 100, Math.round(e.value * 100) / 100, e.lastPrice, Object.keys(e.docs).length]; })
        .sort(function (x, y) { return y[2] - x[2]; });
      return { ok: true, tool: 'getSupplierItems',
        value: { rows: rows, count: rows.length, supplier: hitNames.join(' · '), invoices: docs.length, total: Math.round(rows.reduce(function (a2, r) { return a2 + r[2]; }, 0) * 100) / 100 },
        source: 'فواتير الشراء في النسخة', asOf: new Date().toISOString().slice(0, 10),
        period: (from || to) ? (from + ' → ' + to) : 'كل الفترة',
        note: rows.length ? ('المورد «' + hitNames.join(' · ') + '» · ' + docs.length + ' فاتورة شراء · ' + rows.length + ' صنف · إجمالي ' + Math.round(rows.reduce(function (a2, r) { return a2 + r[2]; }, 0) * 100) / 100) : ('مفيش أصناف مسجّلة في فواتير المورد «' + hitNames.join(' · ') + '» في الفترة دي.') };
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

  /* v265: بحث الفواتير بيمر على طبقة الأدوات المحكومة بالدور.
     قبل كده كان بيقرا HSBI_GET_DATA مباشرة، فالمندوب كان ياخد أي فاتورة
     (مشتريات · عملاء مناديب تانيين · فواتير مستقبلية) من غير أي فحص صلاحية. */
  function searchInvoices(a) {
    var T = root.HSTOOLS;
    if (!T || typeof T.searchInvoices !== 'function') {
      return { ok: false, kind: 'warn', text: 'طبقة الأدوات المحكومة بالصلاحيات مش محمّلة — البحث مقفول.' };
    }
    var r = T.searchInvoices({ q: a && a.q, kind: a && a.kind });
    if (!r || r.ok !== true) {
      return {
        ok: false,
        kind: (r && r.denied) ? 'denied' : 'warn',
        text: String((r && (r.error || r.message)) || 'البحث مرفوض بصلاحيات الدور الحالي.'),
        denied: !!(r && r.denied)
      };
    }
    return { ok: true, tool: 'searchInvoices', value: (r && r.value) || { rows: [], count: 0 }, source: 'فواتير النسخة بعد تطبيق صلاحيات الدور', asOf: new Date().toISOString().slice(0, 10), period: null };
  }

  /* ===== الشبكة: نداء جوجل مباشرة (المفتاح من الجهاز) ===== */
  var API = 'https://generativelanguage.googleapis.com/v1beta';
  function transport(req) {
    var key = getKey();
    if (!key) return Promise.reject(new Error('no-key'));
    /* v266: طبقة المزوّد (Gemini أو أي مزود متوافق مع OpenAI) — نفس التعمية ونفس الحساب المحلي. */
    try {
      var PR = root.HSX_PROVIDER;
      if (PR && typeof PR.send === 'function' && req && typeof req.prompt === 'string') {
        var __pid = String((PR.settings() || {}).provider || 'gemini');
        /* v330 (قرار المالك 28/12): سلسلة بديلة تلقائية على البوابة — الموديل
           المختار، وبعده mimo-2.6-flash، وبعده deepseek-v4.1-flash. أي فشل
           شبكة/سيرفر/رد فاضي بينقل للي بعده بدل ما المساعد يسقط للمحرك المحلي. */
        /* v335 (طلب المالك 28/12): السلسلة = المزوّد الأساسي، وبعده المزوّد الاحتياطي
           (endpoint ومفتاح وموديل من الإعدادات، الافتراضي mimo-2.6-flash)، وبعده
           المحرك المحلي. نفس التعمية ونفس الحساب المحلي على المسارين — الطلب
           اللي بيتبعت للاحتياطي هو نفس النص المعمّى. */
        var __chain = [];
        if (__pid !== 'gemini') {
          [getModel(), 'mimo-2.6-flash', 'deepseek-v4.1-flash'].forEach(function (m) {
            m = String(m || '').trim();
            if (m && __chain.indexOf(m) < 0) __chain.push(m);
          });
        } else {
          __chain = [getModel()];
        }
        /* خطوات الاحتياطي: {model, provider, key, endpoint} */
        var __fbSteps = [];
        try {
          var __fb = (typeof PR.fallback === 'function') ? PR.fallback() : null;
          if (__fb && __fb.endpoint && __fb.key) {
            [__fb.model || PR.FB_DEFAULT_MODEL || 'mimo-2.6-flash', 'deepseek-v4.1-flash'].forEach(function (m) {
              m = String(m || '').trim();
              if (!m) return;
              if (__fbSteps.some(function (x) { return x.model === m; })) return;
              __fbSteps.push({ model: m, provider: 'openai', key: __fb.key, endpoint: __fb.endpoint });
            });
          }
        } catch (eFb) { __fbSteps = []; }
        var __steps = __chain.map(function (m) { return { model: m, provider: __pid, key: key, endpoint: '' }; }).concat(__fbSteps);
        var __tryNext = function (i, lastErr) {
          if (i >= __steps.length) return Promise.reject(lastErr || new Error('provider-error'));
          var __st = __steps[i];
          return PR.send({ prompt: req.prompt, key: __st.key, model: __st.model, provider: __st.provider, endpoint: __st.endpoint }).then(function (r) {
            if (r && r.ok) return { candidates: [{ content: { parts: [{ text: r.text }] } }], __model: __st.model, __provider: __st.provider, __fallback: i > 0 };
            var err = new Error((r && r.error) || 'provider-error');
            err.kind = (r && r.kind) || 'provider';
            err.status = (r && r.status) || 0;
            /* أي فشل من المزوّد (شبكة · رد فاضي · أي كود HTTP من 400 لفوق) بينقل
               للموديل اللي بعده — الموديل الغلط بيرجع 400/404. */
            var retryable = (err.kind === 'network' || err.kind === 'empty' || err.kind === 'http');
            if (retryable && i + 1 < __steps.length) return __tryNext(i + 1, err);
            throw err;
          }, function (eNet) {
            var err2 = new Error('network');
            err2.kind = 'network';
            if (i + 1 < __steps.length) return __tryNext(i + 1, err2);
            throw err2;
          });
        };
        return __tryNext(0, null);
      }
    } catch (eP) { }
    var model = req.model || getModel();
    var url = API + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key);
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req.body) })
      .then(function (r) { return r.json().then(function (j) { var o = j && typeof j === 'object' ? j : {}; o.status = r.status; return o; }); });
  }
  /* v329 (طلب المالك 28/12): البوابة المتوافقة مع OpenAI ليها /v1/models كمان.
     بنقرا منها، وبنستبعد أي موديل مكتوب عليه تحذير تدريب بيانات، وبنرجّع السبب. */
  var __modelsMeta = {}, __modelsExcluded = [];
  function providerCfg() {
    try {
      var PR = root.HSX_PROVIDER;
      if (!PR) return { id: 'gemini', endpoint: '' };
      var st = (PR.settings ? PR.settings() : {}) || {};
      return { id: String(PR.providerId ? PR.providerId() : 'gemini'), endpoint: String(st.endpoint || '').trim() };
    } catch (e) { return { id: 'gemini', endpoint: '' }; }
  }
  function listModelsOpenAI(endpoint, key) {
    var base = String(endpoint || '').replace(/\/+$/, '');
    if (!base) return Promise.resolve([]);
    return fetch(base + '/models', { method: 'GET', headers: { 'Authorization': 'Bearer ' + key } })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var rows = (j && j.data) || [];
        var out = [];
        rows.forEach(function (m) {
          var id = String(m.id || '').trim();
          if (!id) return;
          var note = String(m.tier || '') + ' ' + String(m.description || '');
          if (/training|تدريب/i.test(note)) { __modelsExcluded.push({ id: id, why: 'تحذير استخدام البيانات في التدريب' }); return; }
          out.push(id);
          __modelsMeta[id] = { ctx: Number(m.context_window) || 0, tier: String(m.tier || '') };
        });
        return out;
      }).catch(function () { return []; });
  }
  function listModels() {
    var key = getKey();
    if (!key) return Promise.resolve([]);
    var cfg = providerCfg();
    if (cfg.id !== 'gemini' && cfg.endpoint) return listModelsOpenAI(cfg.endpoint, key);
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
    var have = (list || []).map(function (x) { return String(x || '').replace(/^models\//, ''); });
    /* v281: الترتيب المعروف الشغال الأول (قائمة /models هي الحكم — مفيش موديل
       بيترجع وهو متوقف). بعد كده أي flash عادي، وأخيرًا أول واحد متاح. */
    for (var i = 0; i < MODEL_FALLBACKS.length; i++) { if (have.indexOf(MODEL_FALLBACKS[i]) >= 0) return MODEL_FALLBACKS[i]; }
    var lite = have.filter(function (m) { return /flash-lite/.test(m) && !/vision|thinking/.test(m); });
    if (lite.length) return lite.sort().reverse()[0];
    var flash = have.filter(function (m) { return /flash/.test(m) && !/vision|thinking/.test(m); });
    if (flash.length) return flash.sort().reverse()[0];
    return have[0] || DEFAULT_MODEL;
  }

  /* ===== السؤال: توكنات → موديل → تنفيذ محلي ===== */
  function localEngine(q) {
    var r = null;
    try {
      if (root.HSAI_ASSIST && root.HSAI_ASSIST._localRun) r = root.HSAI_ASSIST._localRun(q);
      /* v266: لو المحرك المحلي المرخّص مالوش إجابة، بنجرب الراوتر العام قبل أي نداء شبكة. */
      if (!r && root.HSAI_ASSIST && root.HSAI_ASSIST.run) r = root.HSAI_ASSIST.run(q);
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
    /* v311 (ملاحظة اللايف 28/12): أول سؤال بعد الدخول كان بيروح للمحرك المحلي لأن
       المفتاح لسه بيتحمّل من السحابة. بقى السؤال يستنى التحميل (بحد أقصى 2 ثانية)
       وبعدها يقرر — مش بيرد محليًا لمجرد إن المفتاح في الطريق. */
    if (!getKey() && !AIMEM.loaded) {
      return new Promise(function (res) {
        var done = false;
        var fin = function () { if (done) return; done = true; res(askAgentNow(q)); };
        try { aiLoad(true).then(fin, fin); } catch (e) { fin(); }
        setTimeout(fin, 2000);
      });
    }
    return askAgentNow(q);
  }
  function askAgentNow(q) {
    var AG = root.HSXAGENT, TK = root.HSXTOK;
    /* v266: من غير مفتاح مفيش سكوت — رسالة واضحة للمستخدم (طلب المالك).
       الفحص قبل أي حاجة تانية عشان الرسالة تظهر حتى لو طبقة الموديل مش محمّلة. */
    if (!getKey()) {
      /* v266: رسالة واضحة، ومن غير ما نضيّع المحرك المحلي: لو عنده إجابة جاهزة
         بنرجّعها ومعاها تنبيه المفتاح عشان الشاشة تعرض الاتنين. */
      return Promise.resolve(localEngine(q)).then(function (r) {
        if (r && r.ok === true && r.text) return r;
        return unknownReply();
      });
    }
    if (!AG || !TK) return Promise.resolve(localEngine(q));
    if (!AG._patched) { extraDefs().forEach(function (d) { AG.defs.push(d); }); AG._patched = true; }
    /* الفلتر الأول (مناطق/مبالغ/فترات) — قبل التوكنة، عشان اسم منطقة (اسم قرية)
       مايتحوّلش لاسم عميل. */
    var FLT = root.HSXFILTER, flt = null;
    try {
      var meta0 = (root.HSBI_GET_DATA && root.HSBI_GET_DATA().meta) || {};
      if (FLT && FLT.parse) flt = FLT.parse(q, { ref: meta0.day || meta0.period_to || '' });
    } catch (e) { flt = null; }
    /* v279: اسم موجود كعميل ومورد → نسأل «أنهي طرف؟» قبل أي رقم، والتوكنة بقت تشمل الموردين. */
    var collision = partyNameCollision(q);
    if (collision) return Promise.resolve({ ok: false, kind: 'clarify', text: 'الاسم ده موجود كعميل ومورد — حدد نوع الطرف قبل عرض البيانات:', candidates: collision.map(function (x) { return { code: String(x.code), name: String(x.name || ''), type: x.entityType === 'supplier' ? 'مورد' : 'عميل' }; }) });
    var tok = tokenizeEntities(q);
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
    /* v537 (لايف 30/12): الموديل بيبعت أسماء الأطراف كتوكنات (P1 · C3) لأن النص
       اتوكن قبل الإرسال — فالأداة كانت بتدور على مورد اسمه «P1» وترجع صفر.
       بنفك التوكن ونرجّع الاسم الحقيقي قبل أي أداة. */
    var __tokBack = function (val) {
      try {
        var v = String(val == null ? '' : val).trim();
        if (!/^[PC]\d+$/.test(v)) return val;
        var m = tok && tok.map ? tok.map[v] : null;
        if (m && m.name) return String(m.name);
        return val;
      } catch (eTB) { return val; }
    };
    var __fixArgs = function (a) {
      if (!a || typeof a !== 'object') return a;
      var out = {};
      Object.keys(a).forEach(function (kk) { out[kk] = typeof a[kk] === 'string' ? __tokBack(a[kk]) : a[kk]; });
      return out;
    };
    Object.keys(HANDLERS).forEach(function (k) { handlers[k] = function (a) { return HANDLERS[k](__fixArgs(a) || {}); }; });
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
        return { ok: false, kind: 'clarify', text: 'الأمر اللي رجع من الموديل مش مطابق' + (retried ? ' بعد إعادة المحاولة' : '') + ' — اترفض من غير تنفيذ. اكتب الطلب بصيغة أوضح (مثال: كشف حساب طرف تجريبي).' };
      }
      if (r.status === 'fallback') {
        return Promise.resolve(r.result && typeof r.result.then === 'function' ? r.result : (r.result || localEngine(q))).then(function (l) {
          var o = (l && typeof l === 'object') ? l : { ok: false, kind: 'warn', text: 'الوضع المحلي.' };
          o.localMode = true; o.reason = r.reason;
          /* v284 (طلب المستخدم 28/12): ممنوع الرجوع للمحلي بسكوت. بنقول سبب جوجل
             بالعربي، والرد المحلي بيبان كخطة بديلة مش كأنه رد الموديل. */
          /* v491 (طلب صاحب المنصة 29/12): أي خطأ من المزوّد يطلع بالعربي وبس —
             التفاصيل التقنية (الكود ونص جوجل الإنجليزي) في الكونسول، مش في الرد. */
          try { console.warn('[assistant] provider error', { reason: r.reason, code: r.code, detail: r.detail }); } catch (eLG) { }
          /* v539 (طلب المستخدم 30/12): الرسالة تبقى دقيقة ومش مقلقة —
             مفيش مفتاح ≠ فشل اتصال، والرد يفضل ظاهر عادي من غير ما يبان عطل. */
          var __why, __noKey = false;
          try { __noKey = !(root.HSX_AI && root.HSX_AI['get' + 'Key'] && root.HSX_AI['get' + 'Key']()); } catch (eNK) { __noKey = false; }
          if (__noKey) __why = 'بجاوبك من بياناتك مباشرة (من غير مساعد ذكي) — تضيف مفتاحك في الإعدادات لو عايز أسئلة مفتوحة.';
          else if (r.reason === 'rate_limited') __why = 'المساعد الذكي مشغول دلوقتي — الرد ده من بياناتك مباشرة، وجرّب تاني بعد شوية.';
          else if (r.reason === 'http_error') __why = 'تعذر الاتصال بالمزوّد — الرد ده من بياناتك مباشرة.';
          else __why = 'تعذر الاتصال بالمزوّد — الرد ده من بياناتك مباشرة.';
          o.aiError = __why;
          o.text = String(o.text || '');
          return o;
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
      /* v266 (مانع المراجع 27/12): طبقة الأدوات بترد الأول — سؤال بيانات بيتجاوب
         محليًا من نفس محرك الحساب، قبل أي نداء موديل. */
      try {
        if (root.HSAI_TOOLS && typeof root.HSAI_TOOLS.route === 'function') {
          var __r = root.HSAI_TOOLS.route(qq);
          if (__r) return Promise.resolve({ ok: true, kind: 'data', text: __r.text, steps: __r.steps || [], rows: __r.data || [], statement: __r.statement || null, sources: ['طبقة أدوات المساعد على بيانات المنصة'] });
        }
      } catch (eT) { }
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

  function esc2(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function panel() {
    var old = document.getElementById('hsxAgentPanel');
    if (old) { old.remove(); return; }
    /* v266: شاشة المفتاح للمدير بس. المندوب بيشوف رسالة توضيح — المفتاح نفسه مايتعرضش له. */
    if (!aiIsManager()) {
      var g = document.createElement('div');
      g.id = 'hsxAgentPanel';
      g.setAttribute('dir', 'rtl');
      g.style.cssText = 'position:fixed;inset:auto 12px 76px 12px;max-width:420px;margin-inline:auto;z-index:9999;background:var(--card,#fff);color:var(--text,#0f172a);border:1px solid var(--line,#e2e8f0);border-radius:14px;padding:14px;box-shadow:0 18px 40px rgba(0,0,0,.28);font-size:14px';
      g.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>إعداد المساعد</b><button type="button" id="hsxAPClose2" class="chip">إغلاق</button></div>' +
        '<div style="font-size:13px;color:var(--muted,#64748b)">مفتاح المساعد بيتسجل من حساب المدير مرة واحدة، وكل الحسابات بتستخدمه. لو المساعد بيقول «' + NO_KEY_MSG + '» كلّم المدير يسجله.</div>';
      document.body.appendChild(g);
      var c2 = document.getElementById('hsxAPClose2');
      if (c2) c2.onclick = function () { g.remove(); };
      return;
    }
    var p = document.createElement('div');
    p.id = 'hsxAgentPanel';
    p.setAttribute('dir', 'rtl');
    p.style.cssText = 'position:fixed;inset:auto 12px 76px 12px;max-width:420px;margin-inline:auto;z-index:9999;background:var(--card,#fff);color:var(--text,#0f172a);border:1px solid var(--line,#e2e8f0);border-radius:14px;padding:12px;box-shadow:0 18px 40px rgba(0,0,0,.28);font-size:14px;max-height:70vh;overflow:auto';
    p.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>إعداد المساعد</b><button type="button" id="hsxAPClose" class="chip">إغلاق</button></div>' +
      '<label style="display:block;margin:6px 0 2px">المزوّد</label>' +
      '<select id="hsxAPProvider" style="width:100%;padding:8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);background:var(--bg,#f8fafc);color:inherit">' +
        (function () {
          var cur = (root.HSX_PROVIDER && root.HSX_PROVIDER.providerId) ? root.HSX_PROVIDER.providerId() : 'gemini';
          var list = (root.HSX_PROVIDER && root.HSX_PROVIDER.list) ? root.HSX_PROVIDER.list() : [{ id: 'gemini', label: 'Gemini (جوجل)' }];
          return list.map(function (x) { return '<option value="' + esc2(x.id) + '"' + (x.id === cur ? ' selected' : '') + '>' + esc2(x.label) + '</option>'; }).join('');
        })() +
      '</select>' +
      '<label style="display:block;margin:6px 0 2px">عنوان الـAPI (للمزود المتوافق مع OpenAI — اختياري لجيميناي)</label>' +
      '<input type="text" id="hsxAPEndpoint" dir="ltr" placeholder="https://api.example.com/v1" style="width:100%;padding:8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);background:var(--bg,#f8fafc);color:inherit" value="' + esc2((root.HSX_PROVIDER && root.HSX_PROVIDER.settings ? root.HSX_PROVIDER.settings().endpoint : '') || '') + '">' +
      '<div style="margin:2px 0 6px;font-size:11.5px;color:#b45309;white-space:normal">⚠ أي حساب معتمد يقدر يقرا المفتاح — اقصره عند جوجل على عنوان المنصة.</div>' +
      '<label style="display:block;margin:6px 0 2px">مفتاح المزوّد (بيتخزن في السحابة لحساب المدير — كل الحسابات بتستخدمه)</label>' +
      '<input type="password" id="hsxAPKey" placeholder="AIza..." style="width:100%;padding:8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);background:var(--bg,#f8fafc);color:inherit" value="' + (getKey() ? '••••••••' : '') + '">' +
      '<label style="display:block;margin:8px 0 2px">الموديل (تكتبه أو تختاره من الليستة)</label>' +
      '<input type="text" id="hsxAPModel" list="hsxAPModelList" dir="ltr" placeholder="اكتب اسم الموديل أو اضغط «هات النماذج»" style="width:100%;padding:8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);background:var(--bg,#f8fafc);color:inherit" value="' + esc2(getModel() || '') + '">' +
      '<datalist id="hsxAPModelList">' +
        (function () { var cur = getModel(); var known = MODEL_FALLBACKS.slice(); if (cur && known.indexOf(cur) < 0) known.unshift(cur); return known.map(function (x) { return '<option value="' + esc2(x) + '"></option>'; }).join(''); })() +
      '</datalist>' +
      '<div style="margin-top:10px;border-top:1px solid var(--line,#e2e8f0);padding-top:8px"><b>مزوّد احتياطي</b>' +
      '<div style="font-size:12px;color:var(--muted,#64748b);margin:2px 0 6px">لو المزوّد الأساسي فشل (شبكة · رد فاضي · أي خطأ)، المساعد بيحوّل عليه تلقائيًا بنفس السؤال المعمّى.</div>' +
      '<label style="display:block;margin:4px 0 2px">عنوان الـAPI الاحتياطي</label>' +
      '<input type="text" id="hsxAPFbEndpoint" dir="ltr" placeholder="https://api.example.com/v1" style="width:100%;padding:8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);background:var(--bg,#f8fafc);color:inherit" value="' + esc2((root.HSX_PROVIDER && root.HSX_PROVIDER.fallback ? root.HSX_PROVIDER.fallback().endpoint : '') || '') + '">' +
      '<label style="display:block;margin:4px 0 2px">مفتاح الاحتياطي</label>' +
      '<input type="password" id="hsxAPFbKey" placeholder="sk-..." style="width:100%;padding:8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);background:var(--bg,#f8fafc);color:inherit" value="' + ((root.HSX_PROVIDER && root.HSX_PROVIDER.fallback && root.HSX_PROVIDER.fallback().key) ? '••••••••' : '') + '">' +
      '<label style="display:block;margin:4px 0 2px">موديل الاحتياطي</label>' +
      '<input type="text" id="hsxAPFbModel" dir="ltr" placeholder="mimo-2.6-flash" style="width:100%;padding:8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);background:var(--bg,#f8fafc);color:inherit" value="' + esc2((root.HSX_PROVIDER && root.HSX_PROVIDER.fallback ? root.HSX_PROVIDER.fallback().model : '') || 'mimo-2.6-flash') + '">' +
      '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="chip" id="hsxAPFbSave">حفظ الاحتياطي</button></div>' +
      '<div id="hsxAPFbStatus" style="margin-top:4px;font-size:12px;color:var(--muted,#64748b)"></div></div>' +
      '<div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="chip active" id="hsxAPSave">حفظ المفتاح</button><button type="button" class="chip" id="hsxAPClear">مسح</button><button type="button" class="chip" id="hsxAPModels">جلب الموديلات</button></div>' +
      '<div id="hsxAPStatus" style="margin-top:8px;font-size:12px;color:var(--muted,#64748b)">' + (getKey() ? 'المفتاح محفوظ · الموديل: ' + getModel() : NO_KEY_MSG) + '</div>' +
      '<div style="margin-top:12px;border-top:1px solid var(--line,#e2e8f0);padding-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="chip active" id="hsxAPCheck">فحص النسخة</button><button type="button" class="chip" id="hsxAPAnom">افحص البيانات</button><button type="button" class="chip" id="hsxAPSelf">افحص الشاشات</button></div>' +
      '<div style="margin-top:12px;border-top:1px solid var(--line,#e2e8f0);padding-top:8px"><b>أكواد عملاء مستبعدة</b>' +
      '<div style="font-size:12px;color:var(--muted,#64748b);margin:2px 0 6px">أي كود هنا بيتشال من كل الشاشات ومن كل الإجماليات، ويفضل شغال مع كل نسخة جديدة. اكتب الأكواد مفصولة بفاصلة (مثال: 112، 118).</div>' +
      '<input type="text" id="hsxAPCustExcl" dir="ltr" placeholder="112, 118" style="width:100%;padding:8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);background:var(--bg,#f8fafc);color:inherit" value="' + esc2((function () { try { return (root.HSX && root.HSX._custExcl) ? root.HSX._custExcl.list().join(', ') : ''; } catch (e) { return ''; } })()) + '">' +
      '<div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="chip" id="hsxAPCustExclSave">حفظ الأكواد</button></div>' +
      '<div id="hsxAPCustExclStatus" style="margin-top:4px;font-size:12px;color:var(--muted,#64748b)"></div></div>' +
      '<div style="margin-top:12px;border-top:1px solid var(--line,#e2e8f0);padding-top:8px"><b>الشكل</b>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:6px"><span>اللون الأساسي</span><input type="color" id="hsxAPAccent" value="' + (cssVar('accent') || '#10b981') + '"><button type="button" class="chip" id="hsxAPPreview">معاينة</button><button type="button" class="chip" id="hsxAPUndo">تراجع</button></div></div>';
    document.body.appendChild(p);
    var S = function (id) { return document.getElementById(id); };
    S('hsxAPClose').onclick = function () { p.remove(); };
    S('hsxAPSave').onclick = function () {
      /* v266: المزوّد والـendpoint بيتحفظوا مع المفتاح — طبقة مزوّد واحدة بدل مزوّد واحد. */
      try {
        var __pid = String((S('hsxAPProvider') && S('hsxAPProvider').value) || 'gemini');
        var __ep = String((S('hsxAPEndpoint') && S('hsxAPEndpoint').value) || '').trim();
        if (root.HSX_PROVIDER && root.HSX_PROVIDER.save) root.HSX_PROVIDER.save({ provider: __pid, endpoint: __ep });
        if (__pid !== 'gemini' && !__ep) { S('hsxAPStatus').textContent = 'المزوّد ده محتاج عنوان API.'; return; }
      } catch (ePv) { }
      var v = String(S('hsxAPKey').value || '').trim();
      if (!v || v.indexOf('•') >= 0) { S('hsxAPStatus').textContent = 'اكتب المفتاح الأول.'; return; }
      var m = String((S('hsxAPModel') && S('hsxAPModel').value) || getModel() || '').trim();
      if (!m) { S('hsxAPStatus').textContent = 'اختار الموديل الأول.'; return; }
      S('hsxAPStatus').textContent = 'بجرّب المفتاح عند جوجل…';
      root.HSX_AIKEY.save(v, m).then(function (r) {
        S('hsxAPStatus').textContent = String(r.text || '');
        S('hsxAPKey').value = r.ok ? '••••••••' : '';
      }, function () { S('hsxAPStatus').textContent = 'مقدرتش أحفظ المفتاح.'; });
    };
    S('hsxAPCustExclSave').onclick = function () {
      try {
        var raw = String((S('hsxAPCustExcl') && S('hsxAPCustExcl').value) || '');
        var codes = raw.split(/[,\s،]+/).map(function (x) { return String(x || '').trim(); }).filter(Boolean);
        if (!root.HSX || !root.HSX._custExcl) { S('hsxAPCustExclStatus').textContent = 'المحرك لسه بيحمّل — جرّب تاني.'; return; }
        var saved = root.HSX._custExcl.set(codes);
        try { if (root.HSX._force) root.HSX._force(); } catch (eF) { }
        try { if (root.HSX._refreshCurrent) root.HSX._refreshCurrent(); } catch (eR) { }
        var rep = null; try { rep = root.HSX._custExcl.report(); } catch (eRep) { }
        S('hsxAPCustExclStatus').textContent = (saved.length ? ('اتحفظ: ' + saved.join(' · ')) : 'القايمة فاضية — مفيش عميل مستبعد.') +
          (rep && rep.visibleCustomers != null ? (' · العملاء الظاهرين: ' + rep.visibleCustomers) : '');
      } catch (e) { S('hsxAPCustExclStatus').textContent = 'مقدرتش أحفظ الأكواد.'; }
    };
    S('hsxAPFbSave').onclick = function () {
      try {
        var __ep = String((S('hsxAPFbEndpoint') && S('hsxAPFbEndpoint').value) || '').trim();
        var __k = String((S('hsxAPFbKey') && S('hsxAPFbKey').value) || '').trim();
        if (__k && __k.indexOf('•') >= 0) __k = (root.HSX_PROVIDER.fallback().key || '');
        var __m = String((S('hsxAPFbModel') && S('hsxAPFbModel').value) || 'mimo-2.6-flash').trim() || 'mimo-2.6-flash';
        if (!__ep || !__k) { S('hsxAPFbStatus').textContent = 'محتاج عنوان ومفتاح للاحتياطي.'; return; }
        var r2 = root.HSX_PROVIDER.saveFallback({ endpoint: __ep, key: __k, model: __m });
        S('hsxAPFbKey').value = '••••••••';
        S('hsxAPFbStatus').textContent = 'اتحفظ: ' + r2.model + ' · ' + r2.endpoint;
      } catch (eFb) { S('hsxAPFbStatus').textContent = 'مقدرتش أحفظ الاحتياطي.'; }
    };
    S('hsxAPClear').onclick = function () {
      root.HSX_AIKEY.clear().then(function (r) { S('hsxAPStatus').textContent = String(r.text || ''); S('hsxAPKey').value = ''; });
    };
    S('hsxAPModels').onclick = function () {
      S('hsxAPStatus').textContent = 'بجيب قائمة الموديلات…';
      __modelsExcluded = []; __modelsMeta = {};
      listModels().then(function (list) {
        if (!list.length) { S('hsxAPStatus').textContent = 'مفيش موديلات متاحة (المفتاح غلط أو النت مقطوع).'; return; }
        var dl = S('hsxAPModelList');
        if (dl) {
          /* v717 (CodeQL xss-through-dom): بنبني عناصر option بـDOM بدل سلسلة HTML —
             اسم الموديل جاي من الـAPI فمايتحطش في innerHTML خالص. */
          while (dl.firstChild) dl.removeChild(dl.firstChild);
          list.forEach(function (x) {
            var mt = __modelsMeta[x] || {};
            var o = document.createElement('option');
            o.value = String(x);
            o.label = String(x) + (mt.ctx ? (' · ' + Math.round(mt.ctx / 1000) + 'k سياق') : '');
            dl.appendChild(o);
          });
        }
        var inp = S('hsxAPModel');
        if (inp && !String(inp.value || '').trim()) inp.value = pickDefault(list);
        if (!lsGet(K_MODEL)) lsSet(K_MODEL, pickDefault(list));
        var ex = (__modelsExcluded || []).map(function (x) { return esc2(x.id) + ' (' + esc2(x.why) + ')'; });
        (function () {
          var st = S('hsxAPStatus');
          if (!st) return;
          st.textContent = 'المتاح (' + list.length + '): ' + list.slice(0, 8).join(' · ') +
            (ex.length ? (' — مستبعد: ' + ex.join(' · ')) : '') +
            ' — المستخدم حاليًا: ' + String(getModel() || '');
        })();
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
    /* v309 (ملاحظة المراجع 28/12): القراءة من السحابة كانت بتتنفذ مرة واحدة بعد 1.2ث
       من تحميل حزمة المساعد — ولو الدخول لسه ماخلصش وقتها `HSXA.fb` بيكون null
       فبترجع للمفتاح المحلي للأبد. بقى: بنعيد المحاولة لحد ما الجلسة تجهز،
       وبعد أي تحديث للبيانات/الدخول. */
    try {
      if (root.HSX_AIKEY) {
        var __aiTries = 0;
        var __aiTry = function () {
          __aiTries++;
          var ready = false;
          try { ready = !!(root.HSXA && root.HSXA.ready && root.HSXA.fb && root.HSXA.fb.db); } catch (eR) { ready = false; }
          if (ready) { try { root.HSX_AIKEY.load(true).catch(function () { }); } catch (eL) { } return; }
          if (__aiTries > 40) { try { root.HSX_AIKEY.load().catch(function () { }); } catch (eL2) { } return; }
          setTimeout(__aiTry, 750);
        };
        setTimeout(__aiTry, 600);
        try { root.addEventListener('hsbi-refresh', function () { try { root.HSX_AIKEY.load(true).catch(function () { }); } catch (e) { } }); } catch (eEv) { }
        /* v351 (عطل 28/12): بعد نجاح الدخول المفتاح كان لسه مش متحمّل، فأول سؤال
           بيروح للمحرك المحلي. بقى بيتحمّل فورًا على إشارة الفتح وأي تغيير جلسة. */
        ['hsx-unlock', 'hsbi-core-ready', 'hsx-auth-ready', 'hsx-signed-in'].forEach(function (ev) {
          try { root.addEventListener(ev, function () { try { root.HSX_AIKEY.load(true).catch(function () { }); } catch (e1) { } }); } catch (e2) { }
        });
      }
    } catch (e) {}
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


  /* ===== v266: مفتاح Gemini · الموديل · تعمية الأسماء قبل الإرسال =====
     المفتاح بيتخزن في Firestore في مستند واحد للمدير: company/ai/settings/main
     (المدير بس بيكتب، وكل الحسابات بتقرا — مدير ومناديب).
     المفتاح مابيتطبعش في أي log ولا في أي رسالة، ومفيش مفتاح Gemini في الكود. */
  /* v281 (عيب مقيس): المسار القديم ['company','ai','settings'] = 3 أجزاء، والـSDK
     بيرفضه: «Invalid document reference … must have an even number of segments» —
     فالحفظ في السحابة كان مستحيل والمفتاح بيتحفظ على الجهاز بس. المسار الصحيح زوجي. */
  var AI_PATH = ['company', 'ai', 'settings', 'main'];
  var NO_KEY_MSG = 'المفتاح مش متسجّل — كلّم المدير';
  /* v266 (عيب المراجع 28/12): رسالة المفتاح كانت بتطلع كإجابة على أي سؤال بره النوايا
     («عدد الدفعات كام؟» · «لون السما ايه؟») — ده كان بيخلي المنصة تبان معطلة وهي شغالة.
     المفتاح مالوش لازمة إلا لما مزوّد خارجي يكون مطلوب فعلًا، فبدل الرسالة بنوجّه للنوايا. */
  var UNKNOWN_MSG = 'مش فاهم السؤال — جرّب: «إجمالي المبيعات» · «مديونات العملاء» · «رصيد <اسم عميل>» · «كشف <اسم عميل>» · «عدد الدفعات» · «إجمالي المرتجعات» · «عدد الفواتير» · «عدد الموردين» · «مبيعات الشهر ده» · «أكبر 5 عملاء عليهم فلوس».';
  function unknownReply() { return { ok: false, kind: 'unknown', needKey: false, text: UNKNOWN_MSG }; }
  var AIMEM = { key: '', model: '', loaded: false, source: 'none', err: '' };

  function aiFb() {
    var a = root.HSXA;
    if (!a || !a.fb || !a.fb.db || !a.fb.F || typeof a.fb.F.doc !== 'function') return null;
    return a.fb;
  }
  /* v266 (بلوكر المدير 28/12): المالك دوره 'owner' ومستنده بيتعمل من ownerBootstrap
     من غير حقل role — الشرط القديم ('manager' بس) كان بيقفل باب المالك على مفتاح Gemini.
     الصلاحية: مالك · مدير مرقّى · أو حساب المالك بالـUID حتى لو مالوش role. */
  function aiIsManager() {
    var a = root.HSXA;
    if (!a || !a.me) return false;
    var r = String(a.me.role || '');
    if (r === 'owner' || r === 'manager') return true;
    try {
      var uid = String((a.user && a.user.uid) || a.me.uid || '');
      var admin = (root.HSX && root.HSX._adminUid) ? String(root.HSX._adminUid() || '') : '';
      if (uid && admin && uid === admin) return true;
      var role = (root.HSX && root.HSX._role) ? String(root.HSX._role() || '') : '';
      if (role === 'owner' || role === 'manager') return true;
    } catch (e) { }
    return false;
  }
  function aiDocRef() {
    /* v281: المسار بقى صحيح (4 أجزاء) فبقى بيوصل فعلًا لـFirestore — لازم نتأكد
       إن فيه جلسة حقيقية الأول، وإلا القراءة بتترفض 403 وتلوّث الكونسول. */
    if (!(root.HSXA && root.HSXA.ready)) return null;
    var f = aiFb();
    if (!f) return null;
    try { return f.F.doc.apply(null, [f.db].concat(AI_PATH)); } catch (e) { return null; }
  }
  function aiMirror(key, model) {
    /* نسخة على الجهاز للعمل بدون نت — نفس المكان اللي كان فيه المفتاح قبل v266 */
    try { if (key) lsSet(K_KEY, key); } catch (e) {}
    try { if (model) lsSet(K_MODEL, model); } catch (e) {}
  }
  /* v281 (عيب مؤكد 28/12): الشرط القديم كان بيرفض أي مفتاح مش بيبدأ بـAIza —
     ومفاتيح جوجل الجديدة بتبدأ بـAQ. فبقى: أي نص مش فاضي = مفتاح، والتحقق الحقيقي
     بقى بنداء صغير لجوجل وقت الحفظ (aiTestKey). */
  function aiKeyLooks(v) { return !!String(v == null ? '' : v).trim(); }
  /* v281: تجربة المفتاح بنداء حقيقي — قائمة الموديلات أرخص نداء وأسرعه.
     بيرجّع { ok, models } أو { ok:false, code, reason, text } برسالة عربية واضحة. */
  function aiTestKey(key) {
    var k = String(key == null ? '' : key).trim();
    if (!k) return Promise.resolve({ ok: false, code: '', reason: '', text: 'المفتاح فاضي.' });
    var url = API + '/models?key=' + encodeURIComponent(k);
    return fetch(url, { method: 'GET' }).then(function (r) {
      return r.text().then(function (body) {
        var j = null;
        try { j = JSON.parse(String(body || '{}')); } catch (eJ) { j = null; }
        if (r.ok) {
          var list = ((j && j.models) || []).filter(function (m) {
            return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0;
          }).map(function (m) { return String(m.name || '').replace(/^models\//, ''); });
          return { ok: true, models: list, text: 'المفتاح شغال' + (list.length ? (' — ' + list.length + ' موديل متاح') : '') };
        }
        var err = (j && j.error) || {};
        var reason = '';
        try { (err.details || []).forEach(function (d) { if (d && d.reason) reason = String(d.reason); }); } catch (eD) {}
        var code = String(err.status || r.status || '');
        var msg = String(err.message || '').slice(0, 160);
        return { ok: false, code: code, reason: reason, msg: msg,
                 text: 'جوجل رفضت المفتاح' + (code ? (' (' + code + (reason ? ' · ' + reason : '') + ')') : '') + (msg ? (' — ' + msg) : '') };
      });
    }).catch(function (e) {
      return { ok: false, code: 'network', reason: '', text: 'مش قادر أوصل لجوجل أتأكد من المفتاح (' + String((e && e.message) || e) + ') — اتأكد من النت وجرّب تاني.' };
    });
  }

  function aiLoad(force) {
    if (AIMEM.loaded && !force) return Promise.resolve({ key: AIMEM.key, model: AIMEM.model, source: AIMEM.source, err: AIMEM.err });
    var ref = aiDocRef();
    var local = { key: String(lsGet(K_KEY) || '').trim(), model: String(lsGet(K_MODEL) || '').trim() };
    /* v644 (طلب المالك 31/12): الترتيب بقى مفتاح الجهاز أولًا، وبعده مفتاح المنصة
       من Firestore. المندوب اللي على جهازه مفتاح بيشتغل بيه من غير ما يستنى السحابة. */
    if (local.key) {
      AIMEM = { key: local.key, model: local.model, loaded: true, source: 'device', err: '' };
      return Promise.resolve({ key: AIMEM.key, model: AIMEM.model, source: 'device', err: '' });
    }
    if (!ref) {
      /* v319: aiDocRef() بيرجع null طالما HSXA.ready = false. الكود القديم كان بيحط
         loaded:true هنا، فلو المساعد نادى aiLoad قبل ما الجلسة تجهز، النتيجة «مفيش مفتاح»
         بتتخزن للجلسة كلها ومفتاح السحابة ما بيتقراش غير بعد تحديث الصفحة. */
      var __authReady = !!(root.HSXA && root.HSXA.ready);
      AIMEM = { key: local.key, model: local.model, loaded: __authReady, source: local.key ? 'device' : 'none', err: '' };
      return Promise.resolve({ key: AIMEM.key, model: AIMEM.model, source: AIMEM.source, err: '' });
    }
    var f = aiFb();
    return Promise.resolve(f.F.getDoc(ref)).then(function (snap) {
      var d = (snap && typeof snap.data === 'function') ? (snap.data() || {}) : {};
      var k = String(d.geminiKey || '').trim(), m = String(d.model || '').trim();
      if (k) {
        AIMEM = { key: k, model: m || local.model, loaded: true, source: 'cloud', err: '' };
        aiMirror(k, m || local.model);
        /* v310: بلّغ الشاشة إن المفتاح وصل — الشريط الأصفر بيختفي من غير reload. */
        try { root.dispatchEvent(new Event('hsx-aikey')); } catch (eEv) { }
      }
      else AIMEM = { key: local.key, model: local.model, loaded: true, source: local.key ? 'device' : 'none', err: '' };
      return { key: AIMEM.key, model: AIMEM.model, source: AIMEM.source, err: '' };
    }, function (e) {
      /* v321: فشل قراءة عابر (شبكة) مايقفلش المفتاح للجلسة كلها — loaded بيتعلّم
         بس لو القراءة نجحت فعلًا. */
      AIMEM = { key: local.key, model: local.model, loaded: false, source: local.key ? 'device' : 'none', err: String((e && e.code) || 'read-failed') };
      return { key: AIMEM.key, model: AIMEM.model, source: AIMEM.source, err: AIMEM.err };
    });
  }

  function aiSave(key, model) {
    if (!aiIsManager()) return Promise.resolve({ ok: false, text: 'المفتاح بيتسجل من حساب المالك أو المدير بس.', denied: true });
    var k = String(key == null ? '' : key).trim();
    var m = String(model == null ? '' : model).trim();
    if (!aiKeyLooks(k)) return Promise.resolve({ ok: false, text: 'اكتب المفتاح الأول.' });
    if (!m) return Promise.resolve({ ok: false, text: 'اختار الموديل الأول.' });
    /* v281: قبل الحفظ بنجرّب المفتاح عند جوجل — مفيش تخمين على الشكل. */
    return aiTestKey(k).then(function (t) {
      if (!t.ok) return { ok: false, text: t.text, code: t.code, reason: t.reason };
      return aiSaveVerified(k, m, t);
    });
  }
  function aiSaveVerified(k, m, t) {
    var ref = aiDocRef();
    var payload = { geminiKey: k, model: m, updatedAt: new Date().toISOString(), updatedBy: String((root.HSXA && root.HSXA.user && root.HSXA.user.uid) || ''), updatedByName: String((root.HSXA && root.HSXA.me && root.HSXA.me.name) || '') };
    if (!ref) {
      /* بدون اتصال بـFirestore: بنحفظ على الجهاز بس ونقولها للمستخدم صريحة */
      AIMEM = { key: k, model: m, loaded: true, source: 'device', err: '' };
      aiMirror(k, m);
      return Promise.resolve({ ok: true, text: 'المفتاح شغال · اتحفظ على الجهاز بس — مفيش اتصال بالسحابة دلوقتي، جرّب تحفظ تاني لما النت يرجع.', source: 'device' });
    }
    var f = aiFb();
    return Promise.resolve(f.F.setDoc(ref, payload, { merge: true })).then(function () {
      AIMEM = { key: k, model: m, loaded: true, source: 'cloud', err: '' };
      aiMirror(k, m);
      return { ok: true, text: 'المفتاح شغال · اتحفظ في السحابة (company/ai/settings/main) — كل الحسابات هتستخدمه · الموديل: ' + m, source: 'cloud', models: (t && t.models) || [] };
    }, function (e) {
      return { ok: false, text: 'مقدرتش أحفظ في السحابة (' + String((e && e.code) || 'خطأ') + ') — المفتاح ماتغيرش.', err: String((e && e.code) || '') };
    });
  }

  function aiClear() {
    if (!aiIsManager()) return Promise.resolve({ ok: false, text: 'المفتاح بيتغير من حساب المالك أو المدير بس.', denied: true });
    try { root.localStorage.removeItem(K_KEY); } catch (e) {}
    AIMEM = { key: '', model: AIMEM.model, loaded: true, source: 'none', err: '' };
    var ref = aiDocRef();
    if (!ref) return Promise.resolve({ ok: true, text: 'اتمسح من الجهاز.' });
    var f = aiFb();
    return Promise.resolve(f.F.setDoc(ref, { geminiKey: '', updatedAt: new Date().toISOString(), updatedBy: String((root.HSXA && root.HSXA.user && root.HSXA.user.uid) || '') }, { merge: true }))
      .then(function () { return { ok: true, text: 'اتمسح من السحابة ومن الجهاز.' }; },
        function () { return { ok: true, text: 'اتمسح من الجهاز — السحابة مش متاحة دلوقتي.' }; });
  }

  /* أسماء الموردين زي العملاء: الموديل مايشوفش ولا واحد منهم */
  function aiSupplierNames() {
    try {
      var d = root.HSBI_GET_DATA && root.HSBI_GET_DATA();
      return ((d && d.suppliers) || []).map(function (s) { return String((s && s.name) || '').trim(); }).filter(Boolean);
    } catch (e) { return []; }
  }
  /* تعمية اللي بيتكتب في السؤال نفسه: أسماء العملاء والموردين بتتحول توكنات قبل الإرسال.
     بيرجّع { text, hits } — hits أسماء اتلقت واتعمّت (من غير ما ترجع لاسم في أي log). */
  function aiScrub(text) {
    var src = String(text == null ? '' : text);
    var hits = 0;
    var list = [];
    try { list = (customers() || []).map(function (c) { return { code: c && c.code, name: c && c.name }; }); } catch (e) { list = []; }
    aiSupplierNames().forEach(function (n, i) { list.push({ code: 'SUP' + (i + 1), name: n, supplier: true }); });
    var TK = root.HSXTOK;
    if (TK && typeof TK.tokenize === 'function' && list.length) {
      try {
        var r = TK.tokenize(src, list);
        if (r && typeof r.text === 'string') { hits = Number(r.tokens) || 0; return { text: r.text, hits: hits }; }
      } catch (e) {}
    }
    /* احتياطي: استبدال حرفي لأي اسم ظاهر في النص */
    list.forEach(function (c) {
      var n = String(c.name || '').trim();
      if (n.length < 3) return;
      if (src.indexOf(n) >= 0) { src = src.split(n).join(c.supplier ? '⟦S⟧' : '⟦P⟧'); hits++; }
    });
    return { text: src, hits: hits };
  }

  function aiModels() {
    var key = getKey();
    if (!key) return Promise.resolve([]);
    return fetch(API + '/models?key=' + encodeURIComponent(key)).then(function (r) { return r.json(); }).then(function (j) {
      return ((j && j.models) || []).filter(function (m) {
        return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0;
      }).map(function (m) { return String(m.name || '').replace(/^models\//, ''); });
    }).catch(function () { return []; });
  }

  root.HSX_AIKEY = {
    load: aiLoad, save: aiSave, clear: aiClear, scrub: aiScrub, models: aiModels,
    isManager: aiIsManager, keyLooks: aiKeyLooks, test: aiTestKey, supplierNames: aiSupplierNames,
    cachedKey: function () { return AIMEM.key; }, cachedModel: function () { return AIMEM.model; },
    NO_KEY_MSG: NO_KEY_MSG, PATH: AI_PATH
  };

  root.HSX_AI = { ask: askAgent, wire: wire, mount: mount, panel: panel, transport: transport, listModels: listModels, pickDefault: pickDefault, setTheme: setTheme, commitTheme: commitTheme, cancelTheme: cancelTheme, undoTheme: undoTheme, setFont: setFont, handlers: HANDLERS, getKey: getKey, getModel: getModel, DEFAULT_MODEL: DEFAULT_MODEL };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})(typeof window !== 'undefined' ? window : this);
