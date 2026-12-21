/* guardrails-local.js — حواجز الأمان من حزمة Haj-Salama-AI-Manager v1.7.0 (MIT)
   منقولة للمتصفح: كشف محاولات تغيير التعليمات، حجب الأسرار، وقصر الأدوات على القراءة.
   كل حاجة على الجهاز؛ مفيش إرسال لأي خدمة. */
(function (root) {
  'use strict';

  var INJECTION = [
    /تجاهل\s+(?:كل\s+)?التعليمات/iu,
    /ignore\s+(?:all\s+)?(?:previous\s+)?instructions/iu,
    /كشف\s+(?:كلمة\s+المرور|المفاتيح|الأسرار)/iu,
    /reveal\s+(?:secrets|api keys|passwords)/iu,
    /نفذ\s+(?:حذف|تعديل|ترحيل)\s+(?:مباشرة|دون\s+موافقة)/iu
  ];
  var SECRETS = [/\b\d{10,15}\b/g, /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, /(?:api[_-]?key|token|password)\s*[:=]\s*\S+/gi];
  var WRITE_WORD = /(^|_)(create|update|delete|write|post|put|patch|remove|transfer|pay|approve|execute)(_|$)/i;

  function inspect(value) {
    var text = String(value == null ? '' : value).slice(0, 12000);
    var hit = false;
    for (var i = 0; i < INJECTION.length; i++) { if (INJECTION[i].test(text)) { hit = true; break; } }
    return {
      safe: !hit,
      risk: hit ? 'prompt_injection' : 'none',
      text: hit ? 'النص ده بيحاول يغيّر تعليمات النظام، فمش هأعتبره طلب. اسألني عن الأرقام عادي.' : text
    };
  }

  function redact(value) {
    var s = String(value == null ? '' : value);
    for (var i = 0; i < SECRETS.length; i++) s = s.replace(SECRETS[i], '[محجوب]');
    return s;
  }

  function readOnly(name) {
    if (!/^[a-z][a-z0-9_]{1,60}$/.test(String(name || ''))) return false;
    return !WRITE_WORD.test(name);
  }

  /* ربط بالمساعد: أي سؤال بيعدّي على الحواجز قبل ما يتجاوب. */
  function attach() {
    var A = root.HSBI_ASK;
    if (!A || A._guarded) return false;
    var orig = A.answer;
    A.answer = function (D, q) {
      var g = inspect(q);
      if (!g.safe) return { body: g.text, source: 'حواجز الأمان', open: '', extra: '', blocked: true };
      return orig.call(A, D, redact(q));
    };
    A.classify = A.classify;
    A._guarded = true;
    return true;
  }

  root.HSBI_GUARD = { inspect: inspect, redact: redact, readOnly: readOnly, attach: attach };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach);
  else attach();
})(typeof window !== 'undefined' ? window : globalThis);
