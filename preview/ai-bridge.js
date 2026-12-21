/* ai-bridge.js — مساعد ذكاء اصطناعي اختياري فوق المساعد المحلي.
   الطبقة 1: HSBI_ASK (محلي بالكامل، بدون شبكة) — شغال دايمًا.
   الطبقة 2: لو المستخدم حط مفتاح Gemini على جهازه، الأسئلة اللي المحلي مايعرفهاش تروح للموديل
   بملخص مجمّع فقط: مفيش أسماء عملاء ولا أرقام تليفونات ولا نسخة خام.
   المفتاح بيتخزن في localStorage على الجهاز بس، وعمره ما بيتحفظ في الريبو. */
(function (root) {
  'use strict';
  var KEY_NAME = 'hsbi-ai-key-v1';
  var ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

  var shared = { key: '', loaded: false, error: '' };
  var CAP = 20;   /* حد أسئلة لكل مستخدم في اليوم */

  function localKey() { try { return localStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; } }
  function setKey(k) { try { if (k) localStorage.setItem(KEY_NAME, k); else localStorage.removeItem(KEY_NAME); } catch (e) {} shared.key = k || ''; }
  function getKey() { return shared.key || localKey(); }
  function hasKey() { return !!getKey(); }

  /* المفتاح المشترك في Firebase: المالك بيكتبه، والمستخدمون المعتمدون بيقروه. */
  function session() { try { return (root.HSBI_SESSION_ANY && root.HSBI_SESSION_ANY()) || null; } catch (e) { return null; } }
  function loadSharedKey() {
    var s = session();
    if (!s || !s.fb || !s.fb.getDoc) return Promise.resolve('');
    return s.fb.getDoc(s.fb.doc(s.fb.db, 'settings', 'ai_key')).then(function (snap) {
      var d = snap && (snap.data ? snap.data() : snap.data);
      var k = d && d.key ? String(d.key) : '';
      if (k) shared.key = k;
      shared.loaded = true;
      return k;
    }).catch(function (e) { shared.error = String(e && e.message || e); return ''; });
  }
  function saveSharedKey(k) {
    var s = session();
    if (!s || !s.fb || !s.fb.setDoc) return Promise.reject(new Error('محتاج تسجيل دخول المالك'));
    return s.fb.setDoc(s.fb.doc(s.fb.db, 'settings', 'ai_key'), { key: k || '', updated_at: new Date().toISOString() }, { merge: true }).then(function () { shared.key = k || ''; return true; });
  }

  /* عدّاد يومي على الجهاز لكل مستخدم */
  function todayKey() { var d = new Date(); return 'hsbi-ai-count-' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function used() { try { return Number(localStorage.getItem(todayKey()) || 0) || 0; } catch (e) { return 0; } }
  function bump() { try { localStorage.setItem(todayKey(), String(used() + 1)); } catch (e) {} }
  function remaining() { return Math.max(0, CAP - used()); }

  function data() { try { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }

  /* ملخص مجمّع فقط — بدون أي معرّف عميل أو بيانات تواصل. */
  function summary() {
    var D = data(), W = (root.HSBI_PERIOD && root.HSBI_PERIOD.window()) || {};
    var inv = D.invoices || [], pay = D.payments || [];
    function sum(list, f) { var s = 0; for (var i = 0; i < list.length; i++) { var v = Number(f(list[i])); if (isFinite(v)) s += v; } return Math.round(s); }
    var sales = inv.filter(function (v) { return v.kind === 'sale'; });
    var rets = inv.filter(function (v) { return v.kind === 'saleback'; });
    var book = root.HSBI_ACCOUNTS ? root.HSBI_ACCOUNTS.totals(D) : null;
    var inWin = function (v) { return !root.HSBI_PERIOD || root.HSBI_PERIOD.includes(v.date); };
    return {
      period: { from: W.from || '', to: W.to || '' },
      invoices_all: inv.length,
      invoices_in_period: inv.filter(inWin).length,
      sales_total_period: sum(inv.filter(inWin), function (v) { return (v.kind === 'saleback' ? -1 : 1) * (Number(v.total) || 0); }),
      sales_invoices_period: sales.filter(inWin).length,
      returns_period: rets.filter(inWin).length,
      payments_rows: pay.length,
      customers_count: (D.customers || []).length,
      customers_with_balance: book ? book.known : null,
      customers_balance_unknown: book ? book.unknown : null,
      debtors_count: book ? book.debtors : null,
      items_count: (D.items || []).length,
      stock_value_estimate: D.inventory && D.inventory.estimated_value != null ? Math.round(D.inventory.estimated_value) : null,
      source_complete: !!(D.schema && D.schema.ok !== false)
    };
  }

  function prompt(question, s) {
    return 'أنت مساعد إداري لمنصة تحليلات لمحل مجمدات. عندك ملخص أرقام مجمّع فقط، وممنوع تطلب أو تخمّن أسماء عملاء أو أرقام تواصل.\n' +
      'قواعد: ارد بالعربي المصري، باختصار (٣–٦ سطور)، واذكر إن الرقم من النسخة المعروضة. لو السؤال محتاج بيانات مش في الملخص، قول إنها مش متاحة واسأل سؤال أوضح.\n' +
      'الملخص: ' + JSON.stringify(s) + '\nالسؤال: ' + question;
  }

  function ask(question) {
    var key = getKey();
    if (!key) return Promise.resolve(null);

    var g = root.HSBI_GUARD ? root.HSBI_GUARD.inspect(question) : { safe: true, text: question };
    if (!g.safe) return Promise.resolve({ blocked: true, text: g.text });
    var body = { contents: [{ parts: [{ text: prompt(g.text, summary()) }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 400 } };
    return fetch(ENDPOINT + '?key=' + encodeURIComponent(key), {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    }).then(function (r) {
      if (r.status === 429) { var e = new Error('quota'); e.quota = true; throw e; }
      if (!r.ok) { var e2 = new Error('HTTP ' + r.status); e2.status = r.status; throw e2; }
      return r.json();
    }).then(function (j) {
      bump();
      var t = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
      var txt = t && t[0] ? String(t[0].text || '').trim() : '';
      return txt ? { text: txt } : null;
    });
  }

  /* ---------- الواجهة ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function build() {
    if (document.getElementById('aiPanel')) return;
    var d = document.createElement('div');
    d.id = 'aiPanel';
    d.className = 'ai-panel hide';
    d.innerHTML =
      '<div class="ai-head"><b>المساعد</b><span class="ai-mode" id="aiMode"></span><button class="ai-x" type="button" id="aiClose" aria-label="إغلاق">×</button></div>' +
      '<div class="ai-log" id="aiLog"><div class="ai-msg ai-bot">اسألني عن الأرقام: صافي البيع في الفترة، أكبر مديونية، رصيد عميل بكوده، أو قرارات محتاجة متابعة.</div></div>' +
      '<form class="ai-form" id="aiForm"><input id="aiQ" type="search" placeholder="اكتب سؤالك…" autocomplete="off" maxlength="300"><button class="btn primary" type="submit">إرسال</button></form>' +
      '<details class="ai-set"><summary>إعدادات المفتاح (اختياري)</summary>' +
      '<p class="hint">من غير مفتاح المساعد بيجاوب من بياناتك محليًا (بدون شبكة). المفتاح المشترك بيتخزن في Firebase في نفس المشروع، المالك بس هو اللي يكتبه، وكل مستخدم معتمد يقدر يقراه عشان يستخدم المساعد.</p>' +
      '<p class="hint"><b>تنبيه:</b> المفتاح ظاهر للمستخدمين المعتمدين — أي حد داخل المنصة يقدر يشوفه. استخدم مفتاح مخصص للمنصة بحد صرف منخفض.</p>' +
      '<p class="hint" id="aiQuota"></p>' +
      '<div class="ai-keyrow"><input id="aiKey" type="password" placeholder="مفتاح Gemini API" autocomplete="off"><button class="btn ghost" type="button" id="aiSave">حفظ</button><button class="btn ghost" type="button" id="aiClear">مسح</button></div>' +
      '<p class="hint" id="aiKeyState"></p></details>';
    document.body.appendChild(d);
    var mode = d.querySelector('#aiMode');
    function paint() {
      mode.textContent = hasKey() ? 'مفتاح مفعّل' : 'محلي بدون مفتاح';
      mode.className = 'ai-mode' + (hasKey() ? ' on' : '');
      var q = d.querySelector('#aiQuota');
      if (q) q.textContent = 'استخدمت النهاردة: ' + used() + ' سؤال (مفتوح بدون حد).';
      var ks = d.querySelector('#aiKeyState');
      if (ks) ks.textContent = shared.loaded ? (shared.key ? 'المفتاح المشترك محمّل من المنصة.' : 'مفيش مفتاح مشترك محفوظ.') : (shared.error ? ('تعذر قراءة المفتاح المشترك: ' + shared.error) : '');
    }
    paint();
    loadSharedKey().then(function () { paint(); });
    d.querySelector('#aiClose').onclick = close;
    d.querySelector('#aiSave').onclick = function () {
      var v = d.querySelector('#aiKey').value.trim();
      if (!v) { setKey(''); paint(); log('ai-bot', 'تم مسح المفتاح المحلي.'); return; }
      saveSharedKey(v).then(function () { paint(); log('ai-bot', 'تم حفظ المفتاح المشترك للمنصة (المستخدمون المعتمدون هيقروا منه).'); })
        .catch(function () { setKey(v); paint(); log('ai-bot', 'مش قادر أكتب المفتاح المشترك (محتاج دخول المالك). حفظته على جهازك مؤقتًا.'); });
    };
    d.querySelector('#aiClear').onclick = function () { setKey(''); paint(); log('ai-bot', 'تم مسح المفتاح. المساعد رجع محلي بالكامل.'); };
    d.querySelector('#aiForm').onsubmit = function (ev) { ev.preventDefault(); var q = d.querySelector('#aiQ').value.trim(); if (!q) return; d.querySelector('#aiQ').value = ''; submit(q); };
    root.HSBI_AI._paint = paint;
  }

  function log(who, text) {
    var box = document.getElementById('aiLog');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'ai-msg ' + (who === 'ai-user' ? 'ai-user' : 'ai-bot');
    el.textContent = text;
    box.appendChild(el);
    box.scrollTop = box.scrollHeight;
  }

  function logAnswer(text, openKey) {
    var box = document.getElementById('aiLog');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'ai-msg ai-bot';
    el.textContent = text;
    if (openKey && root.HSBI_GO) {
      var b = document.createElement('button');
      b.className = 'btn ghost';
      b.type = 'button';
      b.style.marginTop = '8px';
      b.textContent = 'افتح الشاشة';
      b.onclick = function () { root.HSBI_GO(openKey); };
      el.appendChild(b);
    }
    box.appendChild(el);
    box.scrollTop = box.scrollHeight;
  }

  function submit(q) {
    log('ai-user', q);
    var D = data();
    var local = null;
    try { local = root.HSBI_ASK ? root.HSBI_ASK.answer(D, q) : null; } catch (e) { local = null; }
    var weak = !local || !local.body || local.blocked || /مش فاهم|مش متأكد|مفيش/.test(String(local.body).slice(0, 40));
    if (!weak) { logAnswer(String(local.body), local.open); return; }
    if (!hasKey()) {
      log('ai-bot', local && local.body ? String(local.body) + '\n(للأسئلة الأوسع: حط مفتاح Gemini من الإعدادات)' : 'مش قادر أجاوب ده من بياناتك المحلية. حط مفتاح Gemini من الإعدادات وأنا أجاوب.');
      return;
    }
    log('ai-bot', 'بفكر…');
    ask(q).then(function (res) {
      var box = document.getElementById('aiLog');
      if (box && box.lastChild) box.removeChild(box.lastChild);
      if (!res) { log('ai-bot', local && local.body ? String(local.body) : 'الموديل مرجّعش إجابة. جرّب سؤال تاني.'); return; }
      if (res.blocked) { log('ai-bot', res.text); return; }
      logAnswer(res.text);
    }).catch(function (e) {
      var box = document.getElementById('aiLog');
      if (box && box.lastChild) box.removeChild(box.lastChild);
      if (e && e.quota) { log('ai-bot', 'الحصة المجانية للموديل خلصت دلوقتي. المساعد المحلي شغال عادي من بياناتك، وجرّب تاني بعد شوية.'); return; }
      if (e && e.status === 401) { log('ai-bot', 'المفتاح مرفوض من جوجل. راجع المفتاح في الإعدادات.'); return; }
      log('ai-bot', 'تعذر الوصول للموديل (' + (e && e.message || 'خطأ') + '). الإجابة المحلية شغالة عادي.');
    });
  }

  function open() { build(); var p = document.getElementById('aiPanel'); if (p) { p.classList.remove('hide'); if (root.HSBI_AI._paint) root.HSBI_AI._paint(); var i = document.getElementById('aiQ'); if (i) i.focus(); } }
  function close() { var p = document.getElementById('aiPanel'); if (p) p.classList.add('hide'); }


  /* بلوك المساعد على الرئيسية */
  function homeAnswer(q) {
    var out = document.getElementById('aiHomeOut');
    if (!out) return;
    var D = data(), res = null;
    try { res = root.HSBI_ASK ? root.HSBI_ASK.answer(D, q) : null; } catch (e) { res = null; }
    var body = res && res.body ? String(res.body) : 'مش قادر أجاوب ده من بياناتك المحلية. جرّب صيغة تانية أو افتح المساعد الكامل.';
    var period = (root.HSBI_PERIOD && root.HSBI_PERIOD.label) ? root.HSBI_PERIOD.label() : '';
    out.innerHTML = '<div class="ai-home-a">' + esc(body) + '</div>' +
      (period ? '<div class="hint" style="margin:6px 0 0">الفترة: ' + esc(period) + '</div>' : '') +
      '<div class="toolbar" style="margin:8px 0 0"><button class="btn ghost" type="button" data-ai-open="1">المساعد الكامل</button>' +
      (res && res.open ? '<button class="btn ghost" type="button" data-ai-go="' + esc(res.open) + '">افتح الشاشة</button>' : '') + '</div>';
    var b = out.querySelector('[data-ai-open]'); if (b) b.onclick = open;
    var g = out.querySelector('[data-ai-go]'); if (g) g.onclick = function () { var t = g.getAttribute('data-ai-go'); if (root.HSBI_GO) root.HSBI_GO(t); };
  }

  document.addEventListener('DOMContentLoaded', function () {
    var f = document.getElementById('aiHomeForm');
    if (f) f.onsubmit = function (ev) { ev.preventDefault(); var i = document.getElementById('aiHomeQ'); var q = (i && i.value || '').trim(); if (!q) return; homeAnswer(q); };
    var chips = document.getElementById('aiChips');
    if (chips) chips.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('.ai-chip') : null;
      if (!b) return;
      var q = b.textContent.trim();
      var i = document.getElementById('aiHomeQ'); if (i) i.value = q;
      homeAnswer(q);
    });
  });

  root.HSBI_AI = { getKey: getKey, setKey: setKey, hasKey: hasKey, summary: summary, ask: ask, open: open, close: close, loadSharedKey: loadSharedKey, saveSharedKey: saveSharedKey, remaining: remaining, cap: CAP, _log: log, _submit: submit };

  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('aiBtn');
    if (btn) btn.onclick = function () { var p = document.getElementById('aiPanel'); if (p && !p.classList.contains('hide')) close(); else open(); };
  });
})(typeof window !== 'undefined' ? window : globalThis);
