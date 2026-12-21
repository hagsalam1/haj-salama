/* المخازن: كارت لكل مخزن، وبالضغط أصنافه. الأرصدة من جدول أرصدة المخزون في النسخة
   (شراء ناقص بيع). قيمة المخزون بتتعرض بس لو كل الوحدات والتكاليف متسقة، وإلا «غير متاح»
   مع سبب مختصر — ممنوع رقم مضلل. قراءة فقط، صفر كتابة. */
(function () {
  'use strict';
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(n) { if (n == null || !isFinite(n)) return 'غير متاح'; if (window.HSBI_FMT_MONEY) { try { return window.HSBI_FMT_MONEY(n); } catch (e) {} } return num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function qty(n) { return num(n).toLocaleString('en-US', { maximumFractionDigits: 3 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function rows() {
    var inv = D().inventory || {};
    var b = inv.balances;
    if (!b || b.available === false) return { ok: false, reason: (b && b.reason) || 'أرصدة المخزون غير موجودة في النسخة.' };
    var list = Array.isArray(b.rows) ? b.rows : [];
    return { ok: true, rows: list, stale: (inv.stale && inv.stale.rows) || [] };
  }
  function lastMove(code) {
    var s = rows();
    if (!s.ok) return '';
    var hit = (s.stale || []).filter(function (r) { return String(r.code) === String(code); })[0];
    if (hit) return hit.last_sale || hit.last || '';
    var mv = (D().movements || []).filter(function (m) { return String(m.code || m.item_code) === String(code); });
    if (mv.length) return mv.map(function (m) { return m.date; }).sort().pop();
    return '';
  }
  function lastBuyPrice(code) {
    var e = (D().ext) || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
    var buys = Array.isArray(e.buy_invoices) ? e.buy_invoices : [];
    var best = null;
    buys.forEach(function (b) {
      (b.lines || []).forEach(function (l) {
        if (String(l.item_code) !== String(code)) return;
        if (!best || String(b.date) > best.date) best = { date: b.date, price: num(l.price) };
      });
    });
    return best ? best.price : null;
  }

  function stores() {
    var s = rows();
    if (!s.ok) return { ok: false, reason: s.reason, list: [] };
    var map = new Map();
    s.rows.forEach(function (r) {
      var name = String(r.store || 'بدون مخزن');
      if (!map.has(name)) map.set(name, { name: name, items: 0, qty: 0, value: 0, valueOk: true, units: {} });
      var g = map.get(name);
      g.items += 1; g.qty += num(r.qty);
      g.units[String(r.unit || '—')] = true;
      if (r.value == null || !isFinite(Number(r.value))) g.valueOk = false;
      else g.value += Number(r.value);
    });
    var list = [];
    map.forEach(function (g) {
      var unitCount = Object.keys(g.units).length;
      list.push({ name: g.name, items: g.items, qty: g.qty, value: (g.valueOk && unitCount <= 1) ? g.value : null, reason: g.valueOk ? (unitCount > 1 ? 'أكثر من وحدة في نفس المخزن' : '') : 'مفيش تكلفة مسجّلة لكل الأصناف' });
    });
    list.sort(function (a, b) { return b.items - a.items; });
    return { ok: true, list: list, rows: s.rows };
  }

  function itemsOf(storeName) {
    var s = rows();
    if (!s.ok) return [];
    return s.rows.filter(function (r) { return String(r.store || 'بدون مخزن') === String(storeName); });
  }

  function openStore(name) {
    var box = document.getElementById('whDetail');
    if (!box) return;
    var items = itemsOf(name);
    box.hidden = false;
    box.innerHTML = '<div class="sup-st-head"><div><b>' + esc(name) + '</b><span class="sup-st-sub">' + items.length + ' صنف</span></div>' +
      '<button type="button" class="btn ghost" id="whClose">إغلاق</button></div>' +
      '<div class="wh-rows">' + (items.length ? items.map(function (r) {
        var bp = lastBuyPrice(r.code);
        return '<div class="wh-row"><span class="wh-n">' + esc(r.name || r.code) + '</span>' +
          '<span class="wh-u">' + esc(r.unit || '—') + '</span>' +
          '<span class="wh-q">' + qty(r.qty) + '</span>' +
          '<span class="wh-d">' + esc(lastMove(r.code) || 'لا حركة مسجّلة') + '</span>' +
          '<span class="wh-p">' + (bp == null ? 'غير متاح' : money(bp)) + '</span></div>';
      }).join('') : '<p class="hint">مفيش أصناف في المخزن ده.</p>') + '</div>';
    var c = document.getElementById('whClose');
    if (c) c.onclick = function () { box.hidden = true; };
  }

  function render() {
    var host = document.getElementById('whHub');
    if (!host) return;
    var st = stores();
    if (!st.ok) {
      host.innerHTML = '<p class="hint" style="margin:0">' + esc(st.reason) + '</p>';
      return;
    }
    var q = ((host.querySelector('.wh-q-filter') || {}).value || '').trim();
    var cards = st.list;
    host.innerHTML = '<p class="wh-note">الأرصدة دي من جدول أرصدة المخزون في النسخة: شراء ناقص بيع.</p>' +
      '<div class="sales-search"><input type="search" class="wh-q-filter" placeholder="دوّر على صنف جوه المخازن" value="' + esc(q) + '" maxlength="60" aria-label="بحث في المخازن"></div>' +
      (q ? '<div class="wh-rows" id="whSearch">' + st.rows.filter(function (r) { return String(r.name || '').indexOf(q) >= 0 || String(r.code || '').indexOf(q) >= 0; }).slice(0, 60).map(function (r) {
        return '<div class="wh-row"><span class="wh-n">' + esc(r.name || r.code) + '</span><span class="wh-u">' + esc(r.unit || '—') + '</span><span class="wh-q">' + qty(r.qty) + '</span><span class="wh-d">' + esc(r.store || 'بدون مخزن') + '</span><span class="wh-p">' + (r.value == null ? 'غير متاح' : money(r.value)) + '</span></div>';
      }).join('') + '</div>' : '') +
      '<div class="wh-list">' + cards.map(function (g) {
        return '<button type="button" class="sq-card wh-card" data-store="' + esc(g.name) + '">' +
          '<span class="sq-name">' + esc(g.name) + '</span>' +
          '<span class="sq-meta">' + g.items + ' صنف · إجمالي الكمية ' + qty(g.qty) + '</span>' +
          '<span class="sq-bal">' + (g.value == null ? 'غير متاح' : money(g.value)) + '</span></button>';
      }).join('') + '</div>' +
      '<div id="whDetail" class="sup-statement" hidden></div>';
    var f = host.querySelector('.wh-q-filter');
    if (f) f.oninput = function () { render(); };
    Array.prototype.forEach.call(host.querySelectorAll('.wh-card'), function (b) {
      b.onclick = function () { openStore(b.dataset.store); };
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

  window.HSBI_WAREHOUSE = { mount: mount, stores: stores, items: itemsOf };
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.ntab[data-t="inventory"]') : null;
    if (t) setTimeout(mount, 250);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 500); });
  else setTimeout(mount, 500);
})();
