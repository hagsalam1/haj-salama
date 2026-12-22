/* المخازن: أربعة أقسام جوه التبويب — الناقص / الراكد / الباقي / الحركة.
   الأرصدة من جدول أرصدة المخزون في النسخة (شراء ناقص بيع). القيمة بتتعرض بس لو الوحدات
   والتكاليف متسقة، وإلا «غير متاح» مع سبب مختصر. قراءة فقط، صفر كتابة. */
(function () {
  'use strict';
  var STALE_DAYS = 60;
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(n) { if (n == null || !isFinite(n)) return 'غير متاح'; if (window.HSBI_FMT_MONEY) { try { return window.HSBI_FMT_MONEY(n); } catch (e) {} } return num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function qty(n) { return num(n).toLocaleString('en-US', { maximumFractionDigits: 3 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function cat(item) { try { return window.HSBI_CATS ? window.HSBI_CATS.of(item) : 'أخرى'; } catch (e) { return 'أخرى'; } }


  /* الكمية من المستخرج نفسه: افتتاحي + مشتريات − مبيعات + مرتجعات، بالوحدة الأساسية. */
  function extQty() {
    var e = (D().ext) || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
    var ip = Array.isArray(e.item_prices) ? e.item_prices : [];
    if (!ip.length) return null;
    var m = {};
    ip.forEach(function (x) {
      var k = String(x.code);
      m[k] = { code: k, name: x.name, unit: x.unit1 || '—', opening: num(x.opening), qty: num(x.opening), min: (x.min == null ? null : Number(x.min)), pack: x.pack, unit1: x.unit1, unit2: x.unit2, buy: 0, sale: 0, ret: 0 };
    });
    var L = e.invoice_lines || {};
    (L.buy || []).forEach(function (r) { var o = m[String(r.item_code)]; if (o) { var q = num(r.qty_base != null ? r.qty_base : r.qty); o.buy += q; o.qty += q; } });
    (L.sale || []).forEach(function (r) { var o = m[String(r.item_code)]; if (o) { var q = num(r.qty_base != null ? r.qty_base : r.qty); o.sale += q; o.qty -= q; } });
    (L.returns || []).forEach(function (r) { var o = m[String(r.item_code)]; if (o) { var q = num(r.qty_base != null ? r.qty_base : r.qty); o.ret += q; o.qty += q; } });
    return m;
  }

  function balances() {
    var inv = D().inventory || {};
    var b = inv.balances;
    if (!b || b.available === false) return { ok: false, reason: (b && b.reason) || 'أرصدة المخزون غير موجودة في النسخة.' };
    return { ok: true, rows: Array.isArray(b.rows) ? b.rows : [], source: b.source || 'inventory', note: b.note || '', services: b.services_excluded || 0 };
  }
  function movements() {
    var mv = Array.isArray(D().movements) ? D().movements : [];
    return mv.map(function (m) {
      return {
        date: String(m.date || ''), code: String(m.code || m.item_code || ''),
        name: m.name || m.item_name || String(m.code || m.item_code || ''),
        unit: m.unit || '', qty: num(m.qty), kind: String(m.kind || m.type || ''),
        store: m.store || '', value: m.value == null ? null : num(m.value)
      };
    }).filter(function (m) { return m.date; }).sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
  }
  function lastMoveMap() {
    var m = {};
    movements().forEach(function (x) { if (!m[x.code] || x.date > m[x.code]) m[x.code] = x.date; });
    var st = (D().inventory || {}).stale;
    var staleRows = Array.isArray(st) ? st : (st && Array.isArray(st.rows) ? st.rows : []);
    staleRows.forEach(function (r) {
      var d = r.last_sale || r.last || '';
      if (d && (!m[String(r.code)] || d > m[String(r.code)])) m[String(r.code)] = d;
    });
    return m;
  }
  function maxDate() {
    var all = movements().map(function (m) { return m.date; });
    ((D().invoices || []).forEach ? D().invoices : []).forEach(function (v) { if (v && v.date) all.push(String(v.date)); });
    all.sort();
    return all.length ? all[all.length - 1] : new Date().toISOString().slice(0, 10);
  }
  function daysBetween(a, b) {
    var d1 = new Date(a + 'T00:00:00'), d2 = new Date(b + 'T00:00:00');
    if (isNaN(d1) || isNaN(d2)) return null;
    return Math.round((d2 - d1) / 86400000);
  }

  function buckets() {
    var b = balances();
    var eq = extQty();
    if (eq) {
      var rows = Object.keys(eq).map(function (k) {
        var o = eq[k];
        return { code: o.code, name: o.name, unit: o.unit, qty: Math.round(o.qty * 1000) / 1000, store: 'المخزن الرئيسي', value: null, limit: o.min, opening: o.opening, buy: o.buy, sale: o.sale, ret: o.ret };
      });
      b = { ok: true, rows: rows, from: 'ext' };
    }
    if (!b.ok) return { ok: false, reason: b.reason };
    var lm = lastMoveMap();
    var ref = maxDate();
    var missing = [], stale = [], rest = [], neg = [];
    b.rows.forEach(function (r) {
      var q = num(r.qty);
      var limit = r.limit != null ? Number(r.limit) : (r.min != null ? Number(r.min) : null);
      var last = lm[String(r.code)] || '';
      var row = { code: r.code, name: r.name || r.code, unit: r.unit || '—', qty: q, store: r.store || 'بدون مخزن', value: r.value == null ? null : Number(r.value), last: last, limit: limit, cat: cat(r), opening: r.opening, buy: r.buy, sale: r.sale, ret: r.ret };
      if (q < 0) neg.push(row);
      else if (q === 0 || (limit != null && isFinite(limit) && q < limit)) missing.push(row);
      if (q > 0 && last) {
        var dd = daysBetween(last, ref);
        row.idle = dd;
        if (dd != null && dd >= STALE_DAYS) stale.push(row);
      }
      if (q > 0) rest.push(row);
    });
    stale.sort(function (a, b) { return String(a.last).localeCompare(String(b.last)); });
    missing.sort(function (a, b) { return a.qty - b.qty; });
    neg.sort(function (a, b) { return a.qty - b.qty; });
    return { ok: true, missing: missing, stale: stale, rest: rest, neg: neg, movements: movements(), ref: ref, from: b.from || 'dataset' };
  }

  /* القيمة بالفلوس بتتجمع زي ما هي (العملة واحدة). الكمية بس هي اللي محتاجة تحويل
     للوحدة الأساسية، ولو التحويل مش ممكن لصنف بنعدّه ونقول كام صنف مش داخل. */
  function packOf(code) {
    var e = (D().ext) || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
    var arr = Array.isArray(e.item_packing) ? e.item_packing : [];
    for (var i = 0; i < arr.length; i++) { if (String(arr[i] && arr[i].code) === String(code)) return arr[i]; }
    return null;
  }
  function baseQty(r) {
    var q = num(r.qty);
    var pk = packOf(r.code);
    if (!pk) return { qty: q, ok: false, unit: r.unit || '—' };
    var u1 = String(pk.unit1 || '').trim(), u2 = String(pk.unit2 || '').trim();
    var factor = Number(pk.pack_factor);
    var unit = String(r.unit || '').trim();
    if (u1 && (!unit || unit === u1)) return { qty: q, ok: true, unit: u1 };
    if (u2 && unit === u2 && isFinite(factor) && factor > 0) return { qty: q * factor, ok: true, unit: u1 || unit };
    return { qty: q, ok: false, unit: unit || '—' };
  }
  function totals(list) {
    var q = 0, v = 0, missingValue = 0, unconvertible = 0, baseUnits = {}, byUnit = {};
    list.forEach(function (r) {
      if (num(r.qty) > 0) {
        var b = baseQty(r);
        q += b.qty;
        if (!b.ok) unconvertible++;
        var u = String(b.unit || 'بدون وحدة');
        baseUnits[u] = true;
        /* كيلو + كرتونة + كيس مش رقم واحد. بنجمع كل وحدة لوحدها. */
        byUnit[u] = Math.round(((byUnit[u] || 0) + b.qty) * 1000) / 1000;
      }
      if (r.value == null || !isFinite(r.value)) missingValue++;
      else v += r.value;
    });
    var unitCount = Object.keys(baseUnits).length;
    var valueOk = missingValue === 0;
    var qtyNote = unconvertible ? (unconvertible + ' صنف وحدته مش قابلة للتحويل') : (unitCount > 1 ? 'أكثر من وحدة أساسية في نفس القسم' : '');
    return {
      qty: q, unitCount: unitCount, unconvertible: unconvertible, byUnit: byUnit,
      value: valueOk ? v : null,
      reason: !valueOk ? (missingValue + ' صنف بدون تكلفة مسجّلة') : '',
      qtyNote: qtyNote
    };
  }

  /* الكمية: لو الوحدات مختلفة بنكتب كل وحدة لوحدها — ممنوع نجمع كيلو مع كرتونة. */
  function qtyLine(t) {
    var units = Object.keys(t.byUnit || {});
    if (units.length > 1 || t.unconvertible) {
      if (!units.length) return 'مفيش كمية موجبة في القسم ده';
      return 'الكمية لكل وحدة: ' + units.sort().map(function (u) { return qty(t.byUnit[u]) + ' ' + esc(u); }).join(' · ');
    }
    return 'إجمالي الكمية: ' + qty(t.qty) + (units.length === 1 ? ' ' + esc(units[0]) : '');
  }

  function itemCard(r, sec) {
    return '<button type="button" class="wh-item" data-code="' + esc(r.code) + '">' +
      '<span class="wh-i-n">' + esc(r.name) + '<small>' + esc(r.store) + ' · ' + esc(r.cat) + '</small></span>' +
      '<span class="wh-i-q">' + qty(r.qty) + ' <small>' + esc(r.unit) + '</small></span>' +
      '<span class="wh-i-d">' + (r.qty < 0 ? ('رصيد سالب: ' + qty(r.qty) + ' · ' + (r.last ? 'آخر حركة ' + esc(r.last) : 'مفيش حركة') + ' · السبب: مفيش شراء مسجل أو شراء متأخر') : (r.last ? ('آخر حركة: ' + esc(r.last) + (r.idle != null ? ' (' + r.idle + ' يوم)' : '')) : 'لا حركة مسجّلة')) + '</span>' +
      '</button>';
  }

  function openItem(code) {
    var box = document.getElementById('whDetail');
    if (!box) return;
    /* الكارت اللي اتضغط عليه جه من buckets()، فالتفصيل لازم يقرا من نفس المصدر —
       مش من balances() اللي ممكن يكون مصدر تاني بأرقام تانية. */
    var b = buckets(), r = null;
    ['missing', 'neg', 'stale', 'rest'].forEach(function (k) {
      (b[k] || []).forEach(function (x) { if (!r && String(x.code) === String(code)) r = x; });
    });
    if (!r) { var bb = balances(); if (bb.ok) r = bb.rows.filter(function (x) { return String(x.code) === String(code); })[0]; }
    if (!r) return;
    var mv = movements().filter(function (m) { return m.code === String(code); }).slice(0, 12);
    box.hidden = false;
    box.innerHTML = '<div class="sup-st-head"><div><b>' + esc(r.name || r.code) + '</b><span class="sup-st-sub">' + esc(r.code) + ' · ' + esc(r.unit || '—') + '</span></div>' +
      '<button type="button" class="btn ghost" id="whClose">إغلاق</button></div>' +
      '<div class="wh-kv"><span>المخزن</span><b>' + esc(r.store || 'بدون مخزن') + '</b></div>' +
      '<div class="wh-kv"><span>الكمية</span><b>' + qty(r.qty) + '</b></div>' +
      '<div class="wh-kv"><span>القيمة</span><b>' + (r.value == null ? 'غير متاح' : money(r.value)) + '</b></div>' +
      '<div class="wh-kv"><span>النوع</span><b>' + esc(cat(r)) + '</b></div>' +
      '<div class="wh-mv-h">آخر الحركات</div>' +
      (mv.length ? mv.map(function (m) {
        return '<div class="wh-mv"><span>' + esc(m.date) + '</span><span>' + esc(m.kind || '—') + '</span><span>' + qty(m.qty) + '</span></div>';
      }).join('') : '<p class="hint">مفيش حركات مسجّلة للصنف ده.</p>');
    var c = document.getElementById('whClose');
    if (c) c.onclick = function () { box.hidden = true; };
  }

  var SECS = [
    ['missing', 'الناقص'], ['neg', 'رصيد سالب (خطأ تسجيل)'], ['stale', 'الراكد'], ['rest', 'الباقي'], ['move', 'الحركة']
  ];

  function render() {
    var host = document.getElementById('whHub');
    if (!host) return;
    try { renderInner(host); } catch (err) {
      host.innerHTML = '<p class="hint" style="margin:0">تعذّر عرض المخازن: ' + esc(err && err.message ? err.message : err) + '</p>';
    }
  }
  function renderInner(host) {
    var b = buckets();
    if (!b.ok) {
      host.innerHTML = '<p class="hint" style="margin:0">' + esc(b.reason) + '</p>';
      if (!host.__retry) {
        var tries = 0;
        host.__retry = setInterval(function () {
          tries++;
          var bb = buckets();
          if (bb.ok || tries > 20) { clearInterval(host.__retry); host.__retry = null; render(); }
        }, 800);
      }
      return;
    }
    var sec = host.dataset.sec || 'missing';
    var q = ((host.querySelector('.wh-q') || {}).value || '').trim();
    var pickCat = host.dataset.cat || '';
    var list = sec === 'move' ? [] : (b[sec] || []);
    var cats = {};
    list.forEach(function (r) { cats[r.cat] = true; });
    var catNames = Object.keys(cats).sort();
    var view = list.filter(function (r) {
      if (q && String(r.name).indexOf(q) < 0 && String(r.code).indexOf(q) < 0) return false;
      if (pickCat && r.cat !== pickCat) return false;
      return true;
    });
    var t = totals(view);
    var mvView = b.movements.filter(function (m) { return !q || String(m.name).indexOf(q) >= 0 || m.code.indexOf(q) >= 0; }).slice(0, 60);
    host.innerHTML =
      (b.neg.length ? '<button type="button" class="wh-warn" data-sec="neg">⚠ فيه ' + b.neg.length + ' صنف برصيد سالب — اعرضهم</button>' : '') +
      '<div class="wh-secs">' + SECS.map(function (s) {
        var n = s[0] === 'move' ? b.movements.length : (b[s[0]] || []).length;
        return '<button type="button" class="wh-sec' + (sec === s[0] ? ' on' : '') + '" data-sec="' + s[0] + '">' + s[1] + ' <b>' + n + '</b></button>';
      }).join('') + '</div>' +
      '<div class="sales-search"><input type="search" class="wh-q" placeholder="دوّر على صنف جوه المخازن" value="' + esc(q) + '" maxlength="60" aria-label="بحث في المخازن"></div>' +
      (sec !== 'move' && catNames.length > 1 ? '<select class="wh-cat"><option value="">كل الأنواع</option>' + catNames.map(function (c) { return '<option value="' + esc(c) + '"' + (c === pickCat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' : '') +
      '<p class="wh-note">' + (sec === 'neg' ? ('أصناف اتباعت أو اتصرفت من غير شراء مقابل (مفيش شراء مسجل أو شراء متأخر). الكميات دي مش داخلة في إجمالي الكمية والقيمة. ') : sec === 'missing' ? 'أصناف كميتها صفر أو تحت الحد الأدنى. ' : sec === 'stale' ? 'أصناف ليها رصيد ومفيش حركة من ' + STALE_DAYS + ' يوم أو أكتر (آخر تاريخ في النسخة ' + esc(b.ref) + '). ' : sec === 'rest' ? 'كل الأصناف اللي ليها رصيد. ' : 'آخر الحركات (شراء/بيع) بالتاريخ. ') +
      (sec === 'move' ? '' : ('عدد: ' + view.length + ' · ' + qtyLine(t) + (t.qtyNote ? ' — ' + t.qtyNote : '') + ' · القيمة: ' + (t.value == null ? 'غير متاح (' + t.reason + ')' : money(t.value)) + (b.neg.length ? ' · مستثنى: ' + b.neg.length + ' صنف برصيد سالب' : ''))) + '</p>' +
      (sec === 'move'
        ? '<div class="wh-mvs">' + (mvView.length ? mvView.map(function (m) {
            return '<div class="wh-mv"><span>' + esc(m.date) + '</span><span class="wh-mv-n">' + esc(m.name) + '</span><span>' + esc(m.kind || '—') + '</span><span>' + qty(m.qty) + ' ' + esc(m.unit) + '</span></div>';
          }).join('') : '<p class="hint">مفيش حركات مسجّلة.</p>') + '</div>'
        : '<div class="wh-items">' + (view.length ? view.map(function (r) { return itemCard(r, sec); }).join('') : '<p class="hint">مفيش أصناف في القسم ده' + (q || pickCat ? ' بالفلتر ده' : '') + '.</p>') + '</div>') +
      '<div id="whDetail" class="sup-statement" hidden></div>';
    Array.prototype.forEach.call(host.querySelectorAll('.wh-warn'), function (btn) {
      btn.onclick = function () { host.dataset.sec = btn.dataset.sec; render(); };
    });
    Array.prototype.forEach.call(host.querySelectorAll('.wh-sec'), function (btn) {
      btn.onclick = function () { host.dataset.sec = btn.dataset.sec; render(); };
    });
    var f = host.querySelector('.wh-q');
    if (f) f.oninput = function () { render(); };
    var cs = host.querySelector('.wh-cat');
    if (cs) cs.onchange = function () { host.dataset.cat = this.value; render(); };
    Array.prototype.forEach.call(host.querySelectorAll('.wh-item'), function (b2) {
      b2.onclick = function () { openItem(b2.dataset.code); };
    });
  }

  function mount() {
    var sec = document.getElementById('t-inventory');
    if (!sec) return;
    var host = document.getElementById('whHub');
    if (!host) {
      host = document.createElement('div');
      host.id = 'whHub';
      host.className = 'sup-hub';
      sec.insertBefore(host, sec.firstChild);
    }
    render();
  }

  window.HSBI_WAREHOUSE = { mount: mount, buckets: buckets, balances: balances };
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.ntab[data-t="inventory"]') : null;
    if (t) setTimeout(mount, 250);
  });
  if (window.HSBI_LIVE) window.HSBI_LIVE.on(mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 500); });
  else setTimeout(mount, 500);
})();
