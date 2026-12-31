/* HSXAGENT — هيكل وكيل Gemini جوه المتصفح (tool registry + تحقق + تنفيذ محلي)
   الفكرة: الموديل ما بيشوفش بيانات العملاء. بيرجّع أمر JSON (اسم أداة + باراميترات)،
   والتنفيذ بيحصل هنا على الداتا المحلية، والرد النهائي بيتبني من الأرقام المحسوبة.

   يعتمد على:
   - vendor/zod.umd.js (موجود أصلًا في preview2) للتحقق → صفر تبعيات جديدة.
   - fetch مباشر لـ Gemini (CORS مسموح من النطاق بتاعنا — مُختبر).
*/
(function (root) {
  'use strict';

  var Z = root.Zod || null;

  /* ===== ١) تعريف الأدوات: JSON Schema للموديل + Zod للتحقق عندنا ===== */
  var DEFS = [
    {
      name: 'get_customer_balance',
      description: 'رصيد عميل واحد بالاسم أو الكود. استخدمها لما السؤال عن عميل محدد.',
      params: {
        type: 'object',
        properties: {
          customer: { type: 'string', description: 'اسم العميل كما قاله المستخدم أو كوده' }
        },
        required: ['customer']
      },
      schema: { customer: { type: 'string', min: 1, max: 80 } }
    },
    {
      name: 'get_customer_statement',
      description: 'كشف حساب عميل (فواتير ومدفوعات) خلال فترة.',
      params: {
        type: 'object',
        properties: {
          customer: { type: 'string' },
          from: { type: 'string', description: 'تاريخ البداية YYYY-MM-DD (اختياري)' },
          to: { type: 'string', description: 'تاريخ النهاية YYYY-MM-DD (اختياري)' }
        },
        required: ['customer']
      },
      schema: { customer: { type: 'string', min: 1 }, from: { type: 'date', optional: true }, to: { type: 'date', optional: true } }
    },
    {
      name: 'list_customers',
      description: 'قائمة عملاء بشرط على الرصيد. استخدمها للأسئلة اللي فيها رقم أو مقارنة (أكتر من، أقل من).',
      params: {
        type: 'object',
        properties: {
          balance_op: { type: 'string', enum: ['gt', 'gte', 'lt', 'lte', 'eq'] },
          balance_value: { type: 'number' },
          limit: { type: 'number', description: 'أقصى عدد نتائج (افتراضي 20)' }
        },
        required: ['balance_op', 'balance_value']
      },
      schema: { balance_op: { type: 'enum', values: ['gt', 'gte', 'lt', 'lte', 'eq'] }, balance_value: { type: 'number' }, limit: { type: 'number', optional: true, min: 1, max: 100 } }
    },
    {
      name: 'list_late_customers',
      description: 'عملاء متأخرين في الدفع (آخر دفعة أقدم من عدد أيام).',
      params: { type: 'object', properties: { days: { type: 'number' } }, required: ['days'] },
      schema: { days: { type: 'number', min: 1, max: 3650 } }
    },
    {
      name: 'search_invoices',
      description: 'بحث في الفواتير برقم الفاتورة أو اسم العميل أو الصنف.',
      params: {
        type: 'object',
        properties: { q: { type: 'string' }, kind: { type: 'string', enum: ['sale', 'buy', 'any'] } },
        required: ['q']
      },
      schema: { q: { type: 'string', min: 1 }, kind: { type: 'enum', values: ['sale', 'buy', 'any'], optional: true } }
    },
    {
      name: 'ask_clarification',
      description: 'لما الأمر ناقص أو غامض: اسأل سؤال واحد محدد. استخدمها بدل التخمين.',
      params: { type: 'object', properties: { question: { type: 'string' } }, required: ['question'] },
      schema: { question: { type: 'string', min: 3, max: 200 } }
    }
  ];

  /* ===== ٢) تحقق بدون Zod لو مش موجود (fallback بسيط) ===== */
  function validate(spec, args) {
    var errs = [];
    if (!args || typeof args !== 'object') return ['الباراميترات مش كائن'];
    var keys = Object.keys(spec);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], rule = spec[k], v = args[k];
      if (v === undefined || v === null) { if (!rule.optional) errs.push('ناقص: ' + k); continue; }
      if (rule.type === 'string') {
        if (typeof v !== 'string') { errs.push(k + ' لازم نص'); continue; }
        if (rule.min != null && v.trim().length < rule.min) errs.push(k + ' قصير');
        if (rule.max != null && v.length > rule.max) errs.push(k + ' طويل');
      } else if (rule.type === 'number') {
        if (typeof v !== 'number' || !isFinite(v)) { errs.push(k + ' لازم رقم'); continue; }
        if (rule.min != null && v < rule.min) errs.push(k + ' أقل من الحد');
        if (rule.max != null && v > rule.max) errs.push(k + ' أكبر من الحد');
      } else if (rule.type === 'enum') {
        if (rule.values.indexOf(v) < 0) errs.push(k + ' قيمة مش مسموحة');
      } else if (rule.type === 'date') {
        if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) errs.push(k + ' تاريخ مش صحيح');
      }
    }
    return errs;
  }

  /* ===== ٣) بناء الطلب ===== */
  function declarations() {
    return DEFS.filter(function (d) { return d.name !== 'ask_clarification'; })
      .concat(DEFS.filter(function (d) { return d.name === 'ask_clarification'; }))
      .map(function (d) { return { name: d.name, description: d.description, parameters: d.params }; });
  }

  function buildRequest(question, opt) {
    opt = opt || {};
    return {
      model: opt.model || 'gemini-3.1-flash-lite',
      body: {
        systemInstruction: opt.system ? { parts: [{ text: String(opt.system) }] } : undefined,
        contents: [{ role: 'user', parts: [{ text: String(question || '') }] }],
        tools: [{ functionDeclarations: declarations() }],
        generationConfig: { temperature: 0 },
        /* v284 (عيب مقيس على اللايف 28/12): الـpayload القديم كان بيبعت
           generationConfig.tool_choice.allowed_tools — وده **مش موجود في Gemini API**،
           فجوجل بترد 400 INVALID_ARGUMENT: Unknown name "tool_choice".
           الشكل الصح: toolConfig.functionCallingConfig. */
        toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: declarations().map(function (d) { return d.name; }) } }
      }
    };
  }

  /* ===== ٤) قراءة الرد ===== */
  function readResponse(json) {
    var cand = (json && json.candidates && json.candidates[0]) || null;
    if (!cand) {
      var why = (json && json.promptFeedback && json.promptFeedback.blockReason) || 'مفيش رد';
      return { type: 'blocked', reason: why };
    }
    var parts = (cand.content && cand.content.parts) || [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.functionCall && p.functionCall.name) {
        return { type: 'call', name: p.functionCall.name, args: p.functionCall.args || {} };
      }
    }
    var text = parts.map(function (p) { return p.text || ''; }).join('').trim();
    return { type: 'text', text: text };
  }

  /* ===== ٥) تنفيذ آمن ===== */
  function findDef(name) {
    for (var i = 0; i < DEFS.length; i++) if (DEFS[i].name === name) return DEFS[i];
    return null;
  }

  function execute(call, handlers) {
    var def = findDef(call.name);
    if (!def) return { ok: false, error: 'أداة غير معروفة: ' + call.name };
    var errs = validate(def.schema, call.args);
    if (errs.length) return { ok: false, error: 'باراميترات غلط', details: errs };
    var fn = handlers && handlers[def.name];
    if (typeof fn !== 'function') return { ok: false, error: 'مفيش تنفيذ لـ' + def.name };
    try { return { ok: true, result: fn(call.args) }; }
    catch (e) { return { ok: false, error: 'فشل التنفيذ: ' + (e && e.message) }; }
  }

  /* ===== ٦) دورة واحدة كاملة (transport قابل للاستبدال للاختبار) ===== */
  function turn(question, handlers, transport, opt) {
    var req = buildRequest(question, opt);
    var p;
    try { p = Promise.resolve(transport(req)); }
    catch (e) { return Promise.reject(e); }
    return p.then(function (res) {
      if (res && res.status === 429) return { status: 'rate_limited' };
      if (res && res.status >= 400) {
        /* v284: لازم نوصل سبب جوجل للمستخدم بدل ما نبلعه ونرجع للمحلي بسكوت. */
        var __e = (res && res.error) || {};
        var __d = String(__e.status || '') + (__e.message ? (' — ' + String(__e.message).slice(0, 140)) : '');
        return { status: 'http_error', code: res.status, detail: __d };
      }
      var read = readResponse(res);
      if (read.type === 'blocked') return { status: 'blocked', reason: read.reason };
      if (read.type === 'text') return { status: 'no_tool_call', text: read.text };
      if (opt.map && root.HSXTOK && root.HSXTOK.resolveArgs) {
        read = { type: 'call', name: read.name, args: root.HSXTOK.resolveArgs(read.args, opt.map) };
      }
      /* توكن مش في الخريطة (الموديل اخترعه) = مرفوض، مش يتحوّل لاسم */
      var tokLeft = JSON.stringify(read.args || {}).match(/⟦[^⟧]*⟧/);
      if (tokLeft) return { status: 'bad_call', call: read, error: 'توكن غير معروف: ' + tokLeft[0] };
      var run = execute(read, handlers);
      if (!run.ok) return { status: 'bad_call', call: read, error: run.error, details: run.details };
      return { status: 'ok', call: read, result: run.result };
    });
  }

  /* ===== ٧) دورة مع احتياطي محلي: 429/فشل شبكة → المحلي بهدوء، مش رسالة خطأ ===== */
  function turnWithFallback(question, handlers, transport, localFallback, opt) {
    opt = opt || {};
    var retries = opt.retries == null ? 1 : opt.retries;
    function attempt(n) {
      return turn(question, handlers, transport, opt).then(function (r) {
        if (r.status === 'ok') return r;
        if (r.status === 'rate_limited' || r.status === 'http_error' || r.status === 'blocked') {
          return { status: 'fallback', reason: r.status, code: r.code, detail: r.detail || '', result: localFallback ? localFallback(question) : null };
        }
        if (r.status === 'no_tool_call' && n < retries) return attempt(n + 1);
        if (r.status === 'no_tool_call') return { status: 'fallback', reason: 'no_tool_call', result: localFallback ? localFallback(question) : null };
        return r;
      }, function () {
        return { status: 'fallback', reason: 'network', result: localFallback ? localFallback(question) : null };
      });
    }
    return attempt(0);
  }

  root.HSXAGENT = {
    defs: DEFS, declarations: declarations, buildRequest: buildRequest,
    readResponse: readResponse, validate: validate, execute: execute, turn: turn, turnWithFallback: turnWithFallback
  };
})(typeof window !== 'undefined' ? window : this);
