/* v266 — طبقة مزوّد الذكاء الاصطناعي (فكرة LiteLLM جوه المتصفح).
   مفيش سيرفر ومفيش تبعيات: كل مزوّد بيتوصف بشكل طلب ورد، والطبقة بتنقل **السؤال المعمّى** بس.
   القاعدة اللي ماتتكسرش: التعمية بتحصل قبل الطبقة دي، والأرقام بتتحسب على الجهاز. */
(function (root) {
  'use strict';
  var K_PROVIDER = 'hsbi_ai_provider', K_ENDPOINT = 'hsbi_ai_endpoint';
  /* v335 (طلب المالك): مزوّد احتياطي — endpoint ومفتاح وموديل لوحده، بيتستخدم لما
     المزوّد الأساسي يفشل (شبكة · رد فاضي · أي كود HTTP). */
  var K_FB_ENDPOINT = 'hsbi_ai_fb_endpoint', K_FB_KEY = 'hsbi_ai_fb_key', K_FB_MODEL = 'hsbi_ai_fb_model';
  var FB_DEFAULT_MODEL = 'mimo-2.6-flash';
  var DEFAULT_PROVIDER = 'gemini';
  function lsGet(k) { try { return root.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { if (v == null || v === '') root.localStorage.removeItem(k); else root.localStorage.setItem(k, String(v)); } catch (e) { } }
  function errText(status, j) {
    var msg = '';
    try { msg = (j && ((j.error && (j.error.message || j.error.status)) || j.message)) || ''; } catch (e) { msg = ''; }
    if (status === 401 || status === 403) return 'المفتاح مرفوض — راجع المفتاح في الإعدادات.' + (msg ? (' (' + String(msg).slice(0, 120) + ')') : '');
    if (status === 404) return 'الموديل أو العنوان غلط — راجع اسم الموديل والـendpoint.' + (msg ? (' (' + String(msg).slice(0, 120) + ')') : '');
    if (status === 429) return 'الحد المسموح خلص — استنى شوية أو ظبط حصة المفتاح.' + (msg ? (' (' + String(msg).slice(0, 120) + ')') : '');
    if (status >= 500) return 'خدمة المزوّد واقعة دلوقتي — جرّب تاني بعد شوية.';
    return 'المزوّد رفض الطلب (كود ' + status + ').' + (msg ? (' ' + String(msg).slice(0, 160)) : '');
  }
  var PROVIDERS = {
    gemini: {
      id: 'gemini', label: 'Gemini (جوجل)', needsKey: true, needsEndpoint: false, defaultModel: 'gemini-2.0-flash',
      url: function (o) { return 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(o.model || this.defaultModel) + ':generateContent?key=' + encodeURIComponent(o.key); },
      headers: function () { return { 'Content-Type': 'application/json' }; },
      body: function (prompt) { return { contents: [{ role: 'user', parts: [{ text: String(prompt || '') }] }], generationConfig: { temperature: 0.2 } }; },
      parse: function (j) { try { return (j.candidates[0].content.parts || []).map(function (p) { return String(p.text || ''); }).join(''); } catch (e) { return ''; } }
    },
    openai: {
      id: 'openai', label: 'أي مزود متوافق مع OpenAI', needsKey: true, needsEndpoint: true, defaultModel: 'gpt-4o-mini',
      url: function (o) { var ep = String(o.endpoint || '').replace(/\/+$/, ''); return ep + '/chat/completions'; },
      headers: function (o) { return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + o.key }; },
      body: function (prompt, o) { return { model: o.model || this.defaultModel, messages: [{ role: 'user', content: String(prompt || '') }], temperature: 0.2 }; },
      parse: function (j) { try { return String(j.choices[0].message.content || ''); } catch (e) { return ''; } }
    }
  };
  function list() { return Object.keys(PROVIDERS).map(function (k) { return { id: k, label: PROVIDERS[k].label, needsEndpoint: !!PROVIDERS[k].needsEndpoint, defaultModel: PROVIDERS[k].defaultModel }; }); }
  /* v491 (عيب الإعدادات): المزوّد والـendpoint والموديل كانوا في localStorage بس،
     والموديل في مستند مشترك — فأي جهاز تاني يقرا موديل مزوّد ويرسله لمزوّد تاني.
     بقوا كلهم في مستند واحد مشترك؛ ودي النسخة اللي جاية منه. */
  var REMOTE = null;
  function applyRemote(cfg) { REMOTE = (cfg && typeof cfg === 'object') ? cfg : null; }
  function remoteCfg() { return REMOTE || {}; }
  function providerId() {
    var p = String((REMOTE && REMOTE.provider) || lsGet(K_PROVIDER) || '').trim();
    return PROVIDERS[p] ? p : DEFAULT_PROVIDER;
  }
  function settings() {
    var r = remoteCfg();
    return {
      provider: providerId(),
      endpoint: String((r.endpoint != null ? r.endpoint : lsGet(K_ENDPOINT)) || ''),
      model: String((r.model != null ? r.model : '') || ''),
      hasKey: !!(r.key || lsGet(K_FB_KEY))
    };
  }
  /* جلب الموديلات من أي endpoint متوافق (GET /models) — للمزوّد المتوافق مع OpenAI. */
  function fetchModels(cfg) {
    cfg = cfg || {};
    var ep = String(cfg.endpoint || settings().endpoint || '').replace(/\/+$/, '');
    var key = String(cfg.key || remoteCfg().key || '');
    if (!ep) return Promise.resolve({ ok: false, error: 'اكتب عنوان الـendpoint الأول.' });
    if (typeof root.fetch !== 'function') return Promise.resolve({ ok: false, error: 'المتصفح مش بيدعم الاتصال.' });
    return root.fetch(ep + '/models', { method: 'GET', headers: key ? { 'Authorization': 'Bearer ' + key } : {} })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) return { ok: false, error: errText(r.status, j) };
        var arr = [];
        try { arr = (j.data || j.models || []).map(function (x) { return String(x.id || x.name || '').replace(/^models\//, ''); }).filter(Boolean); } catch (e) { arr = []; }
        return { ok: true, models: arr };
      }); }, function () { return { ok: false, error: 'مش قادر أوصل للـendpoint — راجع العنوان والشبكة.' }; });
  }
  function save(cfg) {
    cfg = cfg || {};
    if (cfg.provider != null) lsSet(K_PROVIDER, PROVIDERS[String(cfg.provider)] ? String(cfg.provider) : '');
    if (cfg.endpoint != null) lsSet(K_ENDPOINT, String(cfg.endpoint || '').trim());
    return settings();
  }
  function fallback() {
    return { endpoint: String(lsGet(K_FB_ENDPOINT) || '').trim(), key: String(lsGet(K_FB_KEY) || '').trim(), model: String(lsGet(K_FB_MODEL) || FB_DEFAULT_MODEL).trim() || FB_DEFAULT_MODEL };
  }
  function saveFallback(cfg) {
    cfg = cfg || {};
    if (cfg.endpoint != null) lsSet(K_FB_ENDPOINT, String(cfg.endpoint || '').trim());
    if (cfg.key != null) lsSet(K_FB_KEY, String(cfg.key || '').trim());
    if (cfg.model != null) lsSet(K_FB_MODEL, String(cfg.model || '').trim());
    return fallback();
  }
  function send(req) {
    req = req || {};
    var pid = PROVIDERS[String(req.provider || '')] ? String(req.provider) : providerId();
    var P = PROVIDERS[pid];
    var o = { key: String(req.key || '').trim(), model: String(req.model || P.defaultModel).trim(), endpoint: String(req.endpoint || lsGet(K_ENDPOINT) || '').trim() };
    if (!o.key) return Promise.resolve({ ok: false, kind: 'no_key', error: 'المفتاح مش متسجل — سجله من الإعدادات.' });
    if (P.needsEndpoint && !o.endpoint) return Promise.resolve({ ok: false, kind: 'no_endpoint', error: 'المزوّد ده محتاج endpoint — اكتب عنوان الـAPI في الإعدادات.' });
    var url, init;
    try { url = P.url(o); init = { method: 'POST', headers: P.headers(o), body: JSON.stringify(P.body(req.prompt, o)) }; }
    catch (e) { return Promise.resolve({ ok: false, kind: 'bad_config', error: 'إعدادات المزوّد غلط: ' + String(e && e.message || e) }); }
    var fetchFn = root.fetch;
    if (typeof fetchFn !== 'function') return Promise.resolve({ ok: false, kind: 'no_net', error: 'المتصفح مش بيدعم الاتصال — المساعد هيشتغل محليًا.' });
    return fetchFn(url, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) return { ok: false, kind: 'http', status: r.status, error: errText(r.status, j) };
        var text = '';
        try { text = P.parse(j); } catch (e) { text = ''; }
        if (!text) return { ok: false, kind: 'empty', status: r.status, error: 'المزوّد رجّع رد فاضي — جرّب تاني أو غيّر الموديل.' };
        return { ok: true, text: text, provider: pid, model: o.model };
      });
    }, function () { return { ok: false, kind: 'network', error: 'مفيش اتصال بالمزوّد — المساعد بيشتغل محليًا لحد ما الشبكة ترجع.' }; });
  }
  root.HSX_PROVIDER = { PROVIDERS: PROVIDERS, list: list, settings: settings, save: save, send: send, providerId: providerId, fallback: fallback, saveFallback: saveFallback, FB_DEFAULT_MODEL: FB_DEFAULT_MODEL, _errText: errText, applyRemote: applyRemote, fetchModels: fetchModels, remote: remoteCfg };
})(typeof window !== 'undefined' ? window : this);
