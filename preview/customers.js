/* العملاء: نفس مكوّن الموردين بالظبط (كارت + كشف)، بس للعملاء.
   الرصيد من HSBI_ACCOUNTS لو متاح، وإلا من الفواتير نفسها. عرض فقط، صفر كتابة. */
(function () {
  'use strict';
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(n) { if (n == null || !isFinite(n)) return 'غير متاح'; if (window.HSBI_FMT_MONEY) { try { return window.HSBI_FMT_MONEY(n); } catch (e) {} } return num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function invoicesOf(code) {
    return (D().invoices || []).filter(function (v) {
      return v && String(v.customer_code) === String(code) && (v.kind === 'sale' || v.kind === 'saleback');
    });
  }

  /* رصيد أول المدة للعميل: من بيانات الافتتاحيات لو موجودة، وإلا صفر معلن. */
  function openingOf(code) {
    var d = D();
    var arr = d.openings || d.customer_openings || (d.ext && d.ext.customer_openings) || [];
    var k = String(code);
    var v = null;
    (Array.isArray(arr) ? arr : []).forEach(function (o) {
      if (!o) return;
      var c = String(o.code != null ? o.code : (o.customer_code != null ? o.customer_code : o.id));
      if (c !== k) return;
      var a = (o.amount != null ? o.amount : (o.opening != null ? o.opening : o.value));
      if (a != null) v = num(a);
    });
    return v;
  }

  function list() {
    var d = D();
    var A = window.HSBI_ACCOUNTS;
    /* خريطة واحدة لكل الفواتير: كل عميل بيتحسب مرة واحدة بدل ما نلف على الفواتير لكل عميل. */
    var byCode = new Map();
    (d.invoices || []).forEach(function (v) {
      if (!v || v.customer_code == null) return;
      if (v.kind !== 'sale' && v.kind !== 'saleback') return;
      var k = String(v.customer_code);
      var t = byCode.get(k);
      if (!t) { t = { sales: 0, d: 0, cr: 0, last: '', count: 0 }; byCode.set(k, t); }
      var sign = v.kind === 'saleback' ? -1 : 1;
      t.sales += sign * num(v.total);
      t.d += num(v.debtor);
      t.cr += num(v.creditor);
      t.count += 1;
      if (v.date && v.date > t.last) t.last = v.date;
    });
    var out = [];
    (d.customers || []).forEach(function (c) {
      if (!c || c.code == null) return;
      var code = String(c.code);
      var t = byCode.get(code) || { sales: 0, d: 0, cr: 0, last: '', count: 0 };
      /* الرصيد من نفس مصدر كشف الحساب (HSBI_ACCOUNTS): لو مش متاح يبقى null
         وبيتعرض «غير متاح» — مش صفر مخترع. */
      var opening = openingOf(code);
      var closing = null;
      if (A && A.account) {
        try {
          var acc = A.account(d, code);
          closing = acc && acc.closing != null ? acc.closing : null;
          if (acc && acc.opening && acc.opening.available) opening = acc.opening.amount;
          else if (acc && acc.opening && !acc.opening.available) opening = null;
        } catch (e) { closing = null; }
      } else if (opening != null) {
        closing = opening + t.d - t.cr;
      }
      out.push({ code: code, name: String(c.name || ('عميل ' + code)), sales: t.sales, balance: closing, opening: opening, debit: t.d, credit: t.cr, last: t.last, count: t.count });
    });
    out.sort(function (a, b) {
      var x = a.balance == null ? -Infinity : num(a.balance), y = b.balance == null ? -Infinity : num(b.balance);
      return y - x || a.name.localeCompare(b.name, 'ar');
    });
    return out;
  }

  /* كشف الحساب: رصيد أول المدة سطر لوحده، وكل فاتورة بتفصيل (إجمالي · خصم · مطلوب · مدفوع). */
  function statement(code) {
    var invs = invoicesOf(code).slice().sort(function (x, y) { return String(x.date || '').localeCompare(String(y.date || '')) || (num(x.number) - num(y.number)); });
    var opening = openingOf(code);
    var run = opening == null ? 0 : opening;
    var rows = [];
    if (opening != null) rows.push({ opening: true, number: '', date: '', gross: null, discount: null, debit: null, credit: null, balance: run, label: 'رصيد أول المدة' });
    invs.forEach(function (v) {
      var gross = num(v.total);
      var disc = num(v.discount);
      var net = v.debtor != null ? num(v.debtor) : (gross - disc);
      var credit = num(v.creditor);
      run += net - credit;
      rows.push({ number: v.number, date: v.date, gross: gross, discount: disc, debit: net, credit: credit, balance: run, label: '' });
    });
    return rows;
  }

  function renderList() {
    var wrap = document.getElementById('custList');
    if (!wrap) return;
    var q = ((document.getElementById('custQ') || {}).value || '').trim();
    var all = list();
    var view = q ? all.filter(function (c) { return c.name.indexOf(q) >= 0 || c.code.indexOf(q) >= 0; }) : all;
    if (!view.length) { wrap.innerHTML = '<p class="hint">مفيش عملاء مطابقين.</p>'; return; }
    wrap.innerHTML = view.slice(0, 200).map(function (c) {
      return '<button type="button" class="sq-card sup-card" data-code="' + esc(c.code) + '">' +
        '<span class="sq-name">' + esc(c.name) + '</span>' +
        '<span class="sq-meta">كود ' + esc(c.code) + ' · مبيعات ' + money(c.sales) + ' · ' + c.count + ' فاتورة' + (c.last ? ' · آخر حركة ' + esc(c.last) : '') + '</span>' +
        '<span class="sq-bal">' + money(c.balance) + '</span></button>';
    }).join('') + (view.length > 200 ? '<p class="hint">معروض أول 200 من ' + view.length + ' — استخدم البحث.</p>' : '');
    Array.prototype.forEach.call(wrap.querySelectorAll('.sup-card'), function (b) {
      b.onclick = function () { openStatement(b.dataset.code); };
    });
  }

  function openStatement(code) {
    var box = document.getElementById('custStatement');
    if (!box) return;
    var c = list().filter(function (x) { return x.code === String(code); })[0] || { name: code, code: code };
    var rows = statement(code);
    box.hidden = false;
    box.innerHTML = '<div class="sup-st-head"><div><b>' + esc(c.name) + '</b><span class="sup-st-sub">كود ' + esc(code) + ' · ' + rows.length + ' حركة</span></div>' +
      '<button type="button" class="btn ghost" id="custClose">إغلاق</button></div>' +
      '<div class="sup-st-kpis">' +
      '<div><span>إجمالي المبيعات</span><b>' + money(c.sales) + '</b></div>' +
      '<div><span>عدد الفواتير</span><b>' + rows.filter(function (r) { return !r.opening; }).length + '</b></div>' +
      '<div><span>الرصيد الجاري</span><b>' + money(c.balance) + '</b></div></div>' +
      '<p class="hint sup-sign">الرصيد = رصيد أول المدة + مدين − دائن. رصيد أول المدة محسوب بإشارته زي ما هي في الملف (موجب = عليه).</p>' +
      (rows.length ? '<div class="sup-st-rows">' + rows.map(function (r) {
        var name = r.opening ? 'رصيد أول المدة' : ('فاتورة ' + esc(r.number));
        var disc = (!r.opening && r.discount) ? (' <small class="sup-disc">خصم ' + money(r.discount) + '</small>') : '';
        return '<div class="sup-row"><span class="sup-row-n">' + name + disc + '</span>' +
          '<span class="sup-row-d">' + esc(r.date || '') + '</span>' +
          '<span class="sup-row-v">' + (r.debit == null ? '—' : money(r.debit)) + '</span>' +
          '<span class="sup-row-v">' + (r.credit == null ? '—' : money(r.credit)) + '</span>' +
          '<span class="sup-row-b">' + money(r.balance) + '</span></div>';
      }).join('') + '</div>' : '<p class="hint">مفيش فواتير مسجلة للعميل ده في النسخة.</p>');
    var close = document.getElementById('custClose');
    if (close) close.onclick = function () { box.hidden = true; };
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function mount() {
    var targets = ['t-sales', 't-customers'];
    targets.forEach(function (id) {
      var sec = document.getElementById(id);
      if (!sec || sec.querySelector('.cust-hub')) return;
      var hub = document.createElement('div');
      hub.className = 'sup-hub cust-hub';
      hub.innerHTML = '<div class="sales-search"><input type="search" class="cust-q" placeholder="دوّر على عميل بالاسم أو الكود" autocomplete="off" maxlength="80" aria-label="بحث في العملاء"></div>' +
        '<div class="cust-list sup-list"></div>' +
        '<div class="cust-statement sup-statement" hidden></div>';
      if (id === 't-sales') {
        var wrap = document.createElement('details');
        wrap.className = 'dn-more';
        wrap.innerHTML = '<summary>العملاء</summary>';
        wrap.appendChild(hub);
        sec.appendChild(wrap);
      } else {
        sec.insertBefore(hub, sec.firstChild);
      }
    });
    wire();
    renderAll();
  }

  function wire() {
    Array.prototype.forEach.call(document.querySelectorAll('.cust-q'), function (q) {
      if (q.__wired) return;
      q.__wired = true;
      var t = null;
      q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(renderAll, 140); });
    });
  }

  function renderAll() {
    Array.prototype.forEach.call(document.querySelectorAll('.cust-hub'), function (hub) {
      var listEl = hub.querySelector('.cust-list');
      var stEl = hub.querySelector('.cust-statement');
      if (!listEl) return;
      var q = (hub.querySelector('.cust-q') || {}).value || '';
      var all = list();
      var view = q.trim() ? all.filter(function (c) { return c.name.indexOf(q.trim()) >= 0 || c.code.indexOf(q.trim()) >= 0; }) : all;
      listEl.innerHTML = view.length ? view.slice(0, 200).map(function (c) {
        return '<button type="button" class="sq-card sup-card" data-code="' + esc(c.code) + '">' +
          '<span class="sq-name">' + esc(c.name) + '</span>' +
          '<span class="sq-meta">كود ' + esc(c.code) + ' · مبيعات ' + money(c.sales) + ' · ' + c.count + ' فاتورة' + (c.last ? ' · آخر حركة ' + esc(c.last) : '') + '</span>' +
          '<span class="sq-bal">' + money(c.balance) + '</span></button>';
      }).join('') + (view.length > 200 ? '<p class="hint">معروض أول 200 من ' + view.length + ' — استخدم البحث.</p>' : '') : '<p class="hint">مفيش عملاء مطابقين.</p>';
      Array.prototype.forEach.call(listEl.querySelectorAll('.sup-card'), function (b) {
        b.onclick = function () {
          var code = b.dataset.code;
          var c = all.filter(function (x) { return x.code === code; })[0];
          var rows = statement(code);
          stEl.hidden = false;
          stEl.innerHTML = '<div class="sup-st-head"><div><b>' + esc(c ? c.name : code) + '</b><span class="sup-st-sub">كود ' + esc(code) + ' · ' + rows.length + ' حركة</span></div>' +
            '<button type="button" class="btn ghost cust-close">إغلاق</button></div>' +
            '<div class="sup-st-kpis"><div><span>إجمالي المبيعات</span><b>' + money(c ? c.sales : null) + '</b></div>' +
            '<div><span>عدد الفواتير</span><b>' + rows.filter(function (r) { return !r.opening; }).length + '</b></div>' +
            '<div><span>الرصيد الجاري</span><b>' + money(c ? c.balance : null) + '</b></div></div>' +
            (rows.length ? '<div class="sup-st-rows">' + rows.map(function (r) {
              return '<div class="sup-row"><span class="sup-row-n">فاتورة ' + esc(r.number) + '</span><span class="sup-row-d">' + esc(r.date || '') + '</span>' +
                '<span class="sup-row-v">' + money(r.debit) + '</span><span class="sup-row-v">' + money(r.credit) + '</span><span class="sup-row-b">' + money(r.balance) + '</span></div>';
            }).join('') + '</div>' : '<p class="hint">مفيش فواتير مسجلة للعميل ده.</p>');
          var cl = stEl.querySelector('.cust-close');
          if (cl) cl.onclick = function () { stEl.hidden = true; };
        };
      });
    });
  }

  window.HSBI_CUSTOMERS = { mount: mount, list: list, statement: statement, render: renderAll };
  if (window.HSBI_LIVE) window.HSBI_LIVE.on(function () { try { mount(); } catch (e) {} });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 600); });
  else setTimeout(mount, 600);
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.ntab[data-t="sales"],.ntab[data-t="customers"]') : null;
    if (t) setTimeout(mount, 250);
  });
})();
