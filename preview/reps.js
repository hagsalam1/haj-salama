/* مناديب: كارت لكل مندوب + صفحته. الأسماء بتيجي من reps-local.js (عمود delegate_cod
   في سطور الفواتير + جدول الموظفين في نسخة الباك). مفيش اختراع أسماء ولا أرقام:
   لو النسخة ما اتحلّتش، بنقول للمستخدم كده صريح. قراءة فقط، صفر كتابة. */
(function () {
  'use strict';
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(n) { if (window.HSBI_FMT_MONEY) { try { return window.HSBI_FMT_MONEY(n); } catch (e) {} } return num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  /* خريطة: رقم الفاتورة → اسم المندوب */
  var _map = null, _tried = false;
  function normalize(v) {
    if (!v) return null;
    if (v.map && typeof v.map === 'object') return v.map;
    if (typeof v === 'object' && !Array.isArray(v)) return v;
    return null;
  }
  function repMap() {
    var R = window.HSBI_REPS;
    if (!R) return _map;
    if (_map) return _map;
    try {
      if (typeof R.cached === 'function') {
        var c = R.cached();
        if (c && typeof c.then === 'function') {
          if (!_tried) {
            _tried = true;
            c.then(function (v) { _map = normalize(v); if (_map) { try { mount(); } catch (e) {} } }).catch(function () {});
          }
          return null;
        }
        var n = normalize(c);
        if (n) { _map = n; return _map; }
      }
      if (typeof R.get === 'function') {
        var g = R.get();
        var gn = normalize(g);
        if (gn) { _map = gn; return _map; }
      }
      if (R.map) { _map = normalize(R.map); return _map; }
      if (R.current) { _map = normalize(R.current); return _map; }
    } catch (e) {}
    return _map;
  }

  function aggregate() {
    var d = D(), map = repMap();
    /* صافي البيع: البيع ناقص المرتجع، مش البيع بس. */
    var invoices = (d.invoices || []).filter(function (v) { return v && (v.kind === 'sale' || v.kind === 'saleback'); });
    var reps = new Map();
    function bucket(name) {
      var k = String(name || 'بلا مندوب');
      if (!reps.has(k)) reps.set(k, { name: k, sales: 0, invoices: 0, customers: {}, collected: 0 });
      return reps.get(k);
    }
    invoices.forEach(function (v) {
      var name = map ? (map[String(v.number)] || map[String(v.number).replace(/\D/g, '')] || '') : '';
      if (!name && v.delegate_name) name = v.delegate_name;
      if (!name && v.rep_name) name = v.rep_name;
      var r = bucket(name || 'بلا مندوب');
      r.sales += (v.kind === 'saleback' ? -1 : 1) * num(v.total);
      r.invoices += 1;
      if (v.customer_code != null) r.customers[String(v.customer_code)] = true;
    });
    (d.payments || []).forEach(function (p) {
      var name = map ? (map[String(p.invoice_number || '')] || '') : '';
      if (!name && p.delegate_name) name = p.delegate_name;
      if (!name) return;
      bucket(name).collected += num(p.amount);
    });
    var out = [];
    reps.forEach(function (r) {
      out.push({ name: r.name, sales: r.sales, invoices: r.invoices, customers: Object.keys(r.customers).length, collected: r.collected });
    });
    out.sort(function (a, b) { return b.sales - a.sales; });
    return { rows: out, hasMap: !!map };
  }

  function card(r) {
    return '<button type="button" class="sq-card rep-card" data-rep="' + esc(r.name) + '">' +
      '<span class="sq-name">' + esc(r.name) + '</span>' +
      '<span class="sq-meta">' + r.invoices + ' فاتورة · ' + r.customers + ' عميل · تحصيل ' + money(r.collected) + '</span>' +
      '<span class="sq-bal">' + money(r.sales) + '</span></button>';
  }

  function openRep(name) {
    var box = document.getElementById('repDetail');
    if (!box) return;
    var d = D(), map = repMap() || {};
    var rows = (d.invoices || []).filter(function (v) {
      if (!v || v.kind !== 'sale') return false;
      var n = map[String(v.number)] || v.delegate_name || v.rep_name || 'غير محدد';
      return String(n) === String(name);
    }).sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
    var total = rows.reduce(function (s, v) { return s + num(v.total); }, 0);
    box.hidden = false;
    box.innerHTML = '<div class="sup-st-head"><div><b>' + esc(name) + '</b><span class="sup-st-sub">' + rows.length + ' فاتورة · إجمالي ' + money(total) + '</span></div>' +
      '<button type="button" class="btn ghost" id="repClose">إغلاق</button></div>' +
      '<div class="sup-st-rows">' + (rows.length ? rows.map(function (v) {
        return '<div class="sup-row"><span class="sup-row-n">فاتورة ' + esc(v.number) + '</span><span class="sup-row-d">' + esc(v.date || '') + '</span>' +
          '<span class="sup-row-v">' + esc(v.customer_name || v.customer_code || '') + '</span><span class="sup-row-v"></span><span class="sup-row-b">' + money(v.total) + '</span></div>';
      }).join('') : '<p class="hint">مفيش فواتير للمندوب ده.</p>') + '</div>';
    var c = document.getElementById('repClose');
    if (c) c.onclick = function () { box.hidden = true; };
  }

  function mount() {
    var sec = document.getElementById('t-sales');
    if (!sec) return;
    var host = document.getElementById('repsHub');
    if (!host) {
      host = document.createElement('div');
      host.id = 'repsHub';
      host.className = 'sup-hub';
      var anchor = document.getElementById('salesKpis');
      if (anchor && anchor.parentElement === sec) anchor.parentElement.insertBefore(host, anchor.nextSibling);
      else sec.insertBefore(host, sec.firstChild);
    }
    var agg = aggregate();
    if (!agg.hasMap) {
      host.innerHTML = '<div class="card" style="margin:0"><b style="font-size:15px">المناديب</b>' +
        '<p class="hint" style="margin:8px 0 0">أسماء المناديب بتتقرأ من نسخة الباك (عمود المندوب في سطور الفواتير وجدول الموظفين). ارفع النسخة وهتظهر كروت المناديب بأرقامهم هنا.</p></div>';
      return;
    }
    host.innerHTML = '<div class="reps-head"><b>المناديب</b><span class="hint">' + agg.rows.length + ' مندوب</span></div>' +
      '<div class="reps-list">' + agg.rows.map(card).join('') + '</div>' +
      '<div id="repDetail" class="sup-statement" hidden></div>';
    Array.prototype.forEach.call(host.querySelectorAll('.rep-card'), function (b) {
      b.onclick = function () { openRep(b.dataset.rep); };
    });
  }

  window.HSBI_REPS_UI = { mount: mount, aggregate: aggregate, open: openRep };
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.ntab[data-t="sales"]') : null;
    if (t) setTimeout(mount, 250);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 500); });
  else setTimeout(mount, 500);
  if (window.HSBI_LIVE) window.HSBI_LIVE.on(function () { try { mount(); } catch (e) {} });
})();
