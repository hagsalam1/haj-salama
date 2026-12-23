/* hs-assistant.js — المدير الذكي (قراءة وتحليل وتقارير فقط)
   - طبقة الأدوات في hs-tools.js هي اللي بتحسب. الموديل (لو فيه مفتاح) بيختار
     الأداة وبارامتراتها بس؛ أي رقم في الرد لازم ييجي من نتيجة أداة.
   - مفيش مفاتيح في الكود: المفتاح بيتحفظ في localStorage على جهاز المالك بس،
     ومش بيتبعت لأي مكان غير نداء المزوّد، ومش بيظهر في أي رسالة أو تقرير.
   - من غير مفتاح (أو لو فشل): الراوتر المحلي بيشتغل بنفس الأدوات. */
(function (root) {
  'use strict';
  var KEY_STORE = 'hsai-key-v1';
  var KEY_META = 'hsai-key-meta-v1';

  function T() { return root.HSTOOLS || null; }
  var memKey = '', memMeta = null;
  function ls() { try { return root.localStorage || null; } catch (e) { return null; } }
  function getKey() {
    try { var v = ls() && ls().getItem(KEY_STORE); if (v) return String(v).trim(); } catch (e) { }
    return memKey;
  }
  function keyMeta() {
    try { var m = ls() && ls().getItem(KEY_META); if (m) return JSON.parse(m); } catch (e) { }
    return memMeta;
  }
  function saveKey(k) {
    k = String(k == null ? '' : k).trim();
    if (!k) return { ok: false, reason: 'اكتب المفتاح الأول' };
    var meta = { at: new Date().toISOString(), last4: k.slice(-4), len: k.length };
    memKey = k; memMeta = meta;
    try {
      if (!ls()) throw new Error('no-ls');
      ls().setItem(KEY_STORE, k);
      ls().setItem(KEY_META, JSON.stringify(meta));
      var back = ls().getItem(KEY_STORE);
      if (String(back || '').trim() !== k) throw new Error('write-mismatch');
      return { ok: true, persisted: true, mask: keyMask() };
    } catch (e) {
      return { ok: true, persisted: false, mask: keyMask(), reason: 'المتصفح مش سامح بالحفظ الدائم — المفتاح شغال دلوقتي وهيتنسى لما تقفل الصفحة. لو في وضع خاص (Incognito) افتح الصفحة في وضع عادي.' };
    }
  }
  function clearKey() {
    memKey = ''; memMeta = null;
    try { if (ls()) { ls().removeItem(KEY_STORE); ls().removeItem(KEY_META); } } catch (e) { }
    return !getKey();
  }
  function keyMask() { var m = keyMeta(); return m && m.last4 ? ('••••' + m.last4) : ''; }

  /* ---------- تحليل الفترة من الكلام ---------- */
  function periodFromText(q) {
    var t = String(q || '');
    var ref = (T() && T().getAuditHistory) ? (T().getAuditHistory().asOf || '') : '';
    var m = String(ref).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    var y = +m[1], mo = +m[2];
    function pad(n) { return ('0' + n).slice(-2); }
    if (/الشهر\s*(ده|الحالي|دا)/.test(t)) return { from: y + '-' + pad(mo) + '-01', to: ref };
    if (/الشهر\s*(اللي\s*فات|الماضي|السابق)/.test(t)) {
      var py = mo === 1 ? y - 1 : y, pm = mo === 1 ? 12 : mo - 1;
      var last = new Date(py, pm, 0).getDate();
      return { from: py + '-' + pad(pm) + '-01', to: py + '-' + pad(pm) + '-' + pad(last) };
    }
    if (/(آخر|اخر)\s*(3|ثلاث)/.test(t)) { var d = new Date(y, mo - 1, 1); d.setMonth(d.getMonth() - 2); return { from: d.toISOString().slice(0, 10), to: ref }; }
    if (/السنة|السنه|هذا العام/.test(t)) return { from: y + '-01-01', to: ref };
    if (/كل الفترة|كل الفتره|من الأول/.test(t)) return null;
    return null;
  }

  /* ---------- الراوتر المحلي ---------- */
  var INTENTS = [
    { id: 'supBalance', re: /رصيد\s*(?:مورد|المورد)\s*[:：]?\s*(.*)/, tool: 'getSupplierStatement' },
    { id: 'stockMove', re: /(?:حركة|حركه)\s*(?:صنف|الصنف)\s*[:：]?\s*(.*)/, tool: 'getStockMovement' },
    { id: 'inventory', re: /قيمة\s*(?:المخزون|مخزون)|تقييم\s*(?:المخزون|مخزون)/, tool: 'getInventoryValuation' },
    { id: 'supStatement', re: /كشف\s*(مورد|المورد)\s*[:：]?\s*(.+)/, tool: 'getSupplierStatement' },
    { id: 'statement', re: /(كشف|حساب)\s*(حساب)?\s*(العميل)?\s*[:：]?\s*(.+)/, tool: 'getCustomerStatement' },
    { id: 'balance', re: /(رصيد|حساب)\s*(العميل)?\s*[:：]?\s*(.+)/, tool: 'getCustomerBalance' },
    { id: 'reps', re: /(مبيعات|أداء|اداء)\s*(المندوب|المندوبين|المناديب)\s*[:：]?\s*(.*)/, tool: 'getRepresentativePerformance' },
    { id: 'late', re: /(المتأخرين|متأخرين|متاخرين)/, tool: 'getLateCustomers' },
    { id: 'debtors', re: /(أكبر|اكبر)\s*(المديونيات|مديونيات)|مديونيات/, tool: 'getTopDebtors' },
    { id: 'prices', re: /(?:قائمة|قايمة)\s*(?:الأسعار|الاسعار)\s*(.*)|سعر\s*صنف\s*(.*)|(?:أسعار|اسعار)\s*(.*)/, tool: 'getProductPrices' },
    { id: 'purchases', re: /مشتريات|المشتريات/, tool: 'getPurchaseReport' },
    { id: 'sales', re: /مبيعات|المبيعات/, tool: 'getSalesReport' },
    { id: 'stock', re: /(مخزون|المخزون|تقييم)/, tool: 'getInventoryValuation' },
    { id: 'audit', re: /(تدقيق|النسخة|النسخه|الملف)/, tool: 'getAuditHistory' }
  ];
  function stripFillers(s) {
    return String(s || '').replace(/\s+/g, ' ').replace(/^(من|في|فى|على|عن|بتاع|التابع لـ?)\s+/g, '').trim();
  }
  /* يرجّع {tool, args, note} أو {unknown:true} */
  function route(q) {
    var t = String(q || '').trim();
    if (!t) return { unknown: true };
    if (/^(مساعدة|مساعده|بتعرف تعمل ايه|الأوامر|الاوامر)$/.test(t)) return { help: true };
    var period = periodFromText(t);
    for (var i = 0; i < INTENTS.length; i++) {
      var it = INTENTS[i];
      var m = t.match(it.re);
      if (!m) continue;
      var who = '';
      for (var gi = m.length - 1; gi >= 1; gi--) { if (m[gi] != null && String(m[gi]).trim()) { who = m[gi]; break; } }
      who = stripFillers(String(who).replace(/(الشهر ده|الشهر اللي فات|السنة|كل الفترة|آخر 3 شهور)/g, '').trim());
      if (it.id === 'reps') {
        var name = stripFillers(String(m[3] || '').replace(/(الشهر ده|الشهر اللي فات|السنة|كل الفترة)/g, '').trim());
        return { tool: it.tool, args: [{ period: period }], filter: name || null, period: period };
      }
      if (it.id === 'late') {
        var dm = t.match(/(\d+)\s*يوم/);
        return { tool: it.tool, args: [dm ? Number(dm[1]) : 60], period: null };
      }
      if (it.id === 'debtors') {
        var nm = t.match(/(\d+)/);
        return { tool: it.tool, args: [nm ? Number(nm[1]) : 10], period: null };
      }
      if (it.tool === 'getProductPrices') return { tool: it.tool, args: [who || ''], period: period };
      if (it.tool === 'getCustomerStatement' || it.tool === 'getCustomerBalance' || it.tool === 'getSupplierStatement' || it.tool === 'getStockMovement') {
        if (!who) return { unknown: true, hint: 'اكتب الاسم أو الكود' };
        return { tool: it.tool, args: [who, { period: period }], period: period };
      }
      return { tool: it.tool, args: [it.tool === 'getSalesReport' || it.tool === 'getPurchaseReport' ? { period: period } : undefined], period: period };
    }
    return { unknown: true };
  }

  function run(q) {
    var r = route(q);
    if (r.help) return { ok: true, kind: 'help', text: 'أقدر أقولك: كشف حساب <اسم> · رصيد <اسم> · كشف مورد <اسم> · مبيعات [الفترة] · مشتريات · مبيعات المندوب <اسم> · المتأخرين [X يوم] · أكبر المديونيات · قائمة أسعار <صنف> · تدقيق النسخة. جرّب أي واحدة.' };
    if (r.unknown || !r.tool) return { ok: false, kind: 'unknown', text: 'مش فاهم الطلب. جرّب: «كشف حساب محمد وحيد» أو «مبيعات الشهر اللي فات».' };
    var t = T();
    if (!t || typeof t[r.tool] !== 'function') return { ok: false, kind: 'error', text: 'طبقة الأدوات مش محمّلة.' };
    var out;
    try { out = t[r.tool].apply(null, r.args || []); } catch (e) { return { ok: false, kind: 'error', text: 'الأداة رجّعت خطأ: ' + (e && e.message || e) }; }
    if (!out || out.ok !== true) return { ok: false, kind: 'toolFail', text: (out && out.reason) || 'الأداة مش راجعة نتيجة', candidates: out && out.candidates, tool: r.tool };
    return { ok: true, kind: 'result', tool: r.tool, data: out, period: out.period };
  }

  /* ---------- المزوّد (اختياري): Gemini — بيختار الأداة بس ---------- */
  function askProvider(q, ctx) {
    var k = getKey();
    if (!k) return Promise.resolve({ ok: false, reason: 'no-key' });
    var tools = ['getCustomerStatement', 'getCustomerBalance', 'getSupplierStatement', 'getSalesReport', 'getPurchaseReport', 'getTopDebtors', 'getLateCustomers', 'getRepresentativePerformance', 'getProductPrices', 'getStockMovement', 'getInventoryValuation', 'getAuditHistory'];
    var prompt = 'انت راوتر أدوات لمنصة حسابات. اختر أداة واحدة من القائمة وحدد بارامتراتها. أعد JSON فقط بالشكل {"tool":"...","args":[...]} أو {"tool":null} لو مش واضح. الأدوات: ' + tools.join(', ') + '. سؤال المستخدم: ' + q + (ctx ? (' | سياق سابق: ' + ctx) : '');
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + encodeURIComponent(k);
    return root.fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0, maxOutputTokens: 200 } })
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) {
        var txt = (((j.candidates || [])[0] || {}).content || {}).parts ? j.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('') : '';
        var m = String(txt).match(/\{[\s\S]*\}/);
        if (!m) return { ok: false, reason: 'no-json' };
        var pick = JSON.parse(m[0]);
        if (!pick || !pick.tool) return { ok: false, reason: 'no-tool' };
        if (tools.indexOf(pick.tool) === -1) return { ok: false, reason: 'bad-tool' };
        return { ok: true, tool: pick.tool, args: Array.isArray(pick.args) ? pick.args : [] };
      }).catch(function (e) { return { ok: false, reason: String(e && e.message || e) }; });
  }

  function ask(q, ctx) {
    var local = run(q);
    if (local.ok && local.kind !== 'unknown') return Promise.resolve(local);
    return askProvider(q, ctx).then(function (p) {
      if (!p.ok) return local && local.kind ? local : { ok: false, kind: 'unknown', text: 'مش فاهم الطلب (شغال بالفهم المحلي).' };
      var t = T();
      var out;
      try { out = t[p.tool].apply(null, p.args || []); } catch (e) { return { ok: false, kind: 'error', text: 'الأداة رجّعت خطأ' }; }
      if (!out || out.ok !== true) return { ok: false, kind: 'toolFail', text: (out && out.reason) || 'مفيش نتيجة', candidates: out && out.candidates };
      return { ok: true, kind: 'result', tool: p.tool, data: out, via: 'provider' };
    });
  }

  root.HSAI_ASSIST = { route: route, run: run, ask: ask, getKey: getKey, saveKey: saveKey, clearKey: clearKey, keyMask: keyMask, keyMeta: keyMeta, periodFromText: periodFromText };
})(typeof window === 'undefined' ? globalThis : window);
/* ---------- واجهة المحادثة (زر ثابت في كل شاشة) ---------- */
(function (root) {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function money(v) { return v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  var history = [], lastResult = null;

  function card(res) {
    if (!res.ok) {
      var cands = (res.candidates || []).map(function (c) { return '<button type="button" class="chip" data-hsai-pick="' + esc(c.code) + '">' + esc(c.name) + '</button>'; }).join('');
      return '<div class="hsai-msg hsai-bad">' + esc(res.text || 'مفيش نتيجة') + (cands ? '<div class="chips" style="margin-top:6px">' + cands + '</div>' : '') + '</div>';
    }
    if (res.kind === 'help') return '<div class="hsai-msg">' + esc(res.text) + '</div>';
    var d = res.data || {}, v = d.value;
    var head = '<div class="hsai-src">المصدر: ' + esc(d.source || '') + (d.period ? (' · الفترة ' + esc((d.period.from || 'البداية') + ' → ' + (d.period.to || 'النهاردة'))) : ' · كل الفترة') + '</div>';
    if (res.tool === 'getCustomerBalance' || res.tool === 'getInventoryValuation') {
      return '<div class="hsai-msg"><b>' + esc((v.customer && v.customer.name) || 'الرصيد') + '</b><div class="hsai-big">' + money(v.balance != null ? v.balance : v.value) + '</div>' + head + '</div>';
    }
    if (res.tool === 'getCustomerStatement' || res.tool === 'getSupplierStatement') {
      var rows = v.rows || v.movements || [];
      var who = (v.customer && v.customer.name) || (v.supplier && v.supplier.name) || '';
      var bal = v.balance != null ? v.balance : (v.closing != null ? v.closing : null);
      var body = rows.slice(-12).map(function (r) {
        var d = String(r.date || '').slice(0, 10);
        var dr = r.debit != null ? r.debit : r.debtor;
        var cr = r.credit != null ? r.credit : r.creditor;
        return '<div class="hsai-row"><span>' + esc(d) + ' · ' + esc(r.number || '') + '</span><b>' +
          (dr ? ('+' + money(dr)) : '') + (cr ? (' −' + money(cr)) : '') + '</b></div>';
      }).join('');
      return '<div class="hsai-msg"><b>' + esc(who) + '</b>' +
        '<div class="hsai-big">' + money(bal) + '</div>' +
        '<div class="hint">آخر ' + Math.min(rows.length, 12) + ' حركة من ' + rows.length + '</div>' +
        body + head + '</div>';
    }
    if (res.tool === 'getRepresentativePerformance' && v.matched != null) {
      var rr = (v.reps || []).slice(0, 15).map(function (r) {
        return '<div class="hsai-row"><span>' + esc(r.name) + '</span><b>' + money(r.sales) + '</b></div>';
      }).join('');
      return '<div class="hsai-msg">' + rr +
        '<div class="hsai-row"><span>الإجمالي</span><b>' + money(v.totalSales) + '</b></div>' +
        '<div class="hint">' + (v.matched ? '✓ مطابق لإجمالي المبيعات' : ('فرق: ' + money(v.diff))) + '</div>' + head + '</div>';
    }
    if (res.tool === 'getSalesReport' || res.tool === 'getPurchaseReport') {
      var rows = Object.keys(v).map(function (k) { return '<div class="hsai-row"><span>' + esc(k) + '</span><b>' + (typeof v[k] === 'number' ? money(v[k]) : esc(v[k])) + '</b></div>'; }).join('');
      return '<div class="hsai-msg">' + rows + head + '</div>';
    }
    var list = v.rows || v.top || v.customers || v.reps || v.items || [];
    if (Array.isArray(list)) {
      var body = list.slice(0, 15).map(function (r) {
        var name = r.name || r.customer && r.customer.name || r.code || '';
        var val = r.balance != null ? money(r.balance) : (r.sales != null ? money(r.sales) : (r.credit != null ? money(r.credit) : ''));
        return '<div class="hsai-row"><span>' + esc(name) + '</span><b>' + val + '</b></div>';
      }).join('');
      return '<div class="hsai-msg">' + (body || '<div class="hint">مفيش صفوف</div>') + head + '</div>';
    }
    return '<div class="hsai-msg"><pre style="white-space:pre-wrap;margin:0;font-size:11px">' + esc(JSON.stringify(v).slice(0, 800)) + '</pre>' + head + '</div>';
  }

  function push(html) {
    var box = $('hsaiLog');
    if (!box) return;
    var d = document.createElement('div');
    d.className = 'hsai-turn';
    d.innerHTML = html;
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
  }

  function send(q) {
    q = String(q || '').trim();
    if (!q) return;
    push('<div class="hsai-q">' + esc(q) + '</div>');
    var res = root.HSAI_ASSIST.run(q);
    lastResult = res; root.HSAI_ASSIST.last = res;
    if (!res.ok && (res.kind === 'unknown')) {
      push('<div class="hsai-msg">بفكر…</div>');
      root.HSAI_ASSIST.ask(q, lastResult ? lastResult.tool : '').then(function (r2) { lastResult = r2; push(card(r2)); });
      return;
    }
    lastResult = res;
    push(card(res));
  }

  function keyStateHtml() {
    var k = root.HSAI_ASSIST.getKey();
    if (!k) return '<div class="hsai-keyrow" id="hsaiKeyState"><span class="hsai-bad-dot">لسه مفيش مفتاح</span> — المساعد شغال بالفهم المحلي.</div>';
    var m = (root.HSAI_ASSIST.keyMeta && root.HSAI_ASSIST.keyMeta()) || {};
    var at = m.at ? String(m.at).slice(0, 10) : '';
    var persisted = true;
    try { persisted = !!(root.localStorage && String(root.localStorage.getItem('hsai-key-v1') || '').trim() === k); } catch (e) { persisted = false; }
    return '<div class="hsai-keyrow hsai-keyok" id="hsaiKeyState">✓ محفوظ ' + esc(root.HSAI_ASSIST.keyMask()) + (at ? (' · من ' + esc(at)) : '') +
      (persisted ? ' · هيفضل موجود بعد ما تقفل الصفحة' : ' · على الذاكرة بس (المتصفح مش سامح بالحفظ)') + '</div>';
  }
  function settings() {
    return '<div class="hsai-settings" id="hsaiSettings"><label>مفتاح الذكاء الاصطناعي (اختياري)</label>' +
      keyStateHtml() +
      '<input type="password" id="hsaiKey" placeholder="الصق المفتاح هنا (أي شكل مقبول)" autocomplete="off" spellcheck="false">' +
      '<div class="chips"><button type="button" class="chip" id="hsaiKeySave">احفظ المفتاح</button>' +
      '<button type="button" class="chip chip-quiet" id="hsaiKeyClear">امسح</button>' +
      '<a class="chip" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">مفتاح مجاني من Google AI Studio</a></div>' +
      '<div class="hint">المفتاح بيتحفظ على جهازك بس، ومش بيظهر تاني ولا بيتبعت لأي مكان غير المزوّد.</div></div>';
  }
  function refreshKeyBox() {
    var box = $('hsaiSettings');
    if (!box) return;
    var st = $('hsaiKeyState');
    if (st) { var d = document.createElement('div'); d.innerHTML = keyStateHtml(); box.replaceChild(d.firstChild, st); }
    else { box.insertAdjacentHTML('afterbegin', keyStateHtml()); }
    if (root.lucide && root.lucide.createIcons) { try { root.lucide.createIcons(); } catch (e) { } }
  }

  function mount() {
    if ($('hsaiBtn')) return;
    var b = document.createElement('button');
    b.id = 'hsaiBtn'; b.type = 'button'; b.className = 'hsai-btn'; b.setAttribute('aria-label', 'المدير الذكي');
    b.innerHTML = '<i data-lucide="sparkles" class="ico" aria-hidden="true"></i>';
    if (root.lucide && root.lucide.createIcons) { try { root.lucide.createIcons(); } catch (e) { } }
    var host = document.querySelector('.topbar-end');
    if (host) { b.className = 'icon-btn hsai-top'; b.title = 'المدير الذكي'; host.insertBefore(b, host.firstChild); }
    else document.body.appendChild(b);
    var p = document.createElement('div');
    p.id = 'hsaiPanel'; p.className = 'hsai-panel'; p.hidden = true;
    p.innerHTML = '<div class="hsai-head"><b>المدير الذكي — الحاج سلامة</b><button type="button" class="icon-btn" id="hsaiClose" aria-label="إغلاق">✕</button></div>' +
      '<div class="hsai-log" id="hsaiLog"></div>' +
      '<div class="hsai-in"><input type="text" id="hsaiQ" placeholder="اكتب: كشف حساب محمد وحيد · مبيعات الشهر اللي فات" autocomplete="off"><button type="button" class="chip" id="hsaiSend">إرسال</button></div>' +
      settings();
    document.body.appendChild(p);
    b.onclick = function () { p.hidden = !p.hidden; if (!p.hidden) { var i = $('hsaiQ'); if (i) i.focus(); } };
    var cl = $('hsaiClose'); if (cl) cl.onclick = function () { p.hidden = true; };
    var sb = $('hsaiSend');
    var qi = $('hsaiQ');
    function go() { var v = qi ? qi.value : ''; if (qi) qi.value = ''; send(v); }
    if (sb) sb.onclick = go;
    if (qi) qi.onkeydown = function (e) { if (e.key === 'Enter') go(); };
    var ks = $('hsaiKeySave'); if (ks) ks.onclick = function () {
      var el = $('hsaiKey'); var r = root.HSAI_ASSIST.saveKey(el ? el.value : '');
      if (el) el.value = '';
      refreshKeyBox();
      push('<div class="hsai-msg ' + (r.ok ? 'hsai-good' : 'hsai-bad') + '">' +
        (r.ok ? ('اتحفظ المفتاح ' + esc(r.mask || '') + (r.persisted ? ' — هيفضل على الجهاز.' : ' — ' + esc(r.reason || ''))) : ('مش اتحفظ: ' + esc(r.reason || ''))) + '</div>');
    };
    var kc = $('hsaiKeyClear'); if (kc) kc.onclick = function () {
      root.HSAI_ASSIST.clearKey(); refreshKeyBox();
      push('<div class="hsai-msg">اتمسح المفتاح — المساعد شغال بالفهم المحلي.</div>');
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  root.HSAI_ASSIST.mount = mount;
})(typeof window === 'undefined' ? globalThis : window);
