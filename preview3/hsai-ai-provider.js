/* HAJ SALAMA AI — Optional Generative AI Provider Layer
   - NEVER calculates numbers (all math comes from HSAI_ACCOUNTING & HSAI_ANALYTICS).
   - NEVER stores secret API keys in frontend source code.
   - Works 100% locally for free; optional remote proxy can be plugged in later.
   - If unavailable or quota is exceeded, falls back seamlessly to local deterministic engine. */
(function (root) {
  'use strict';

  function status() {
    var hasProxy = !!(root.HSAI_REMOTE_ENDPOINT && typeof root.HSAI_REMOTE_ENDPOINT === 'string');
    return {
      mode: hasProxy ? 'hybrid' : 'local-free',
      label: hasProxy ? 'هجين (محلي + ذكاء توليدي اختياري)' : 'محلي مجاني بالكامل (بدون حصة أو اشتراك)',
      online: typeof navigator !== 'undefined' ? !!navigator.onLine : true
    };
  }

  async function explain(prompt, structuredContext) {
    /* Optional user-configured backend endpoint (never a raw API key in frontend). */
    if (root.HSAI_REMOTE_ENDPOINT && typeof fetch === 'function' && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        var r = await fetch(root.HSAI_REMOTE_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: prompt, context: structuredContext })
        });
        if (r.ok) {
          var j = await r.json();
          if (j && j.text) return { ok: true, source: 'generative', text: String(j.text) };
        }
      } catch (e) {
        /* Graceful fallback to local deterministic explanation */
      }
    }
    return { ok: false, source: 'local-fallback', text: '' };
  }

  root.HSAI_PROVIDER = Object.freeze({ status: status, explain: explain });
})(typeof window !== 'undefined' ? window : globalThis);
