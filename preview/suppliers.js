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
      v.balance = num(v.opening) + v.purchases - v.paid;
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
