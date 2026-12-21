/* قوائم الأسعار: من سطور الفواتير نفسها.
   السعر = متوسط مرجّح بالكمية (إجمالي قيمة الصنف ÷ إجمالي كميته) في الشهر المختار.
   التعديل اليدوي محلي على الجهاز بس (localStorage) وله أولوية، وما يتمسحش مع تحديث البيانات.
   مفيش أي كتابة على Firebase ولا أي تغيير في حساب المبيعات/المشتريات. */
(function () {
  'use strict';
  var OVR_KEY = 'hsbi:price-overrides:v1';
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(n) {
    if (n == null || !isFinite(n)) return 'غير متاح';
    var v = num(n);
    return Math.abs(v - Math.round(v)) < 0.005
      ? Math.round(v).toLocaleString('en-US')
      : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function monthOf(d) { return String(d || '').slice(0, 7); }

  function overrides() { try { return JSON.parse(localStorage.getItem(OVR_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function setOverride(kind, key, price) {
    var all = overrides();
    all[kind] = all[kind] || {};
    if (price == null || price === '') delete all[kind][key];
    else all[kind][key] = num(price);
    try { localStorage.setItem(OVR_KEY, JSON.stringify(all)); } catch (e) {}
  }

  function itemsMap() {
    var m = {};
    (D().items || []).forEach(function (it) {
      var c = String(it && it.code || '').trim();
      if (c) m[c] = it;
    });
    return m;
  }
  function packingMap() {
    var e = (D().ext) || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {};
    var m = {};
    (Array.isArray(e.item_packing) ? e.item_packing : []).forEach(function (x) {
      var c = String(x && x.code || '').trim();
      if (c) m[c] = x;
    });
    return m;
  }
  function unitOf(l, code, items) {
    var u = String(l.unit || '').trim();
    if (u) return u;
    var it = items[code];
    if (it) {
      u = String(it.unit || it.unit1 || '').trim();
      if (u) return u;
    }
    var pk = packingMap()[code];
    if (pk) {
      u = String(pk.unit1 || '').trim();
      if (u) return u;
    }
    return '—';
  }
  function salesLines(month) {
    var out = [];
    var items = itemsMap();
    (D().invoices || []).forEach(function (v) {
      if (month && monthOf(v.date) !== month) return;
      if (!v || v.kind !== 'sale') return;
      (v.lines || []).forEach(function (l) {
        var qty = num(l.qty), price = num(l.price);
        if (!qty || !price) return;
        var key = String(l.item_code != null ? l.item_code : l.item_name);
        out.push({ month: monthOf(v.date), date: v.date || '', key: key, name: l.item_name || (items[key] && items[key].name) || ('صنف ' + (l.item_code || '')), unit: unitOf(l, key, items), qty: qty, price: price, value: num(l.total) || num(l.line_total) || qty * price, customer: v.customer_name || '' });
      });
    });
    return out;
  }
  function extData() {
    var d = D();
    if (d && d.ext) return d.ext;
    if (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) return window.HSBI_LAST_RAW.ext;
    return {};
  }
  function buyLines(month) {
    var e = extData() || {};
    var rows = Array.isArray(e.buy_invoices) ? e.buy_invoices : [];
    var items = itemsMap();
    var out = [];
    rows.forEach(function (b) {
      if (month && monthOf(b.date) !== month) return;
      (b.lines || []).forEach(function (l) {
        var qty = num(l.qty), price = num(l.price);
        if (!qty || !price) return;
        var key = String(l.item_code != null ? l.item_code : l.item_name);
        out.push({ month: monthOf(b.date), date: b.date || '', key: key, name: l.item_name || (items[key] && items[key].name) || ('صنف ' + (l.item_code || '')), unit: unitOf(l, key, items), qty: qty, price: price, value: num(l.total) || num(l.line_total) || qty * price, customer: b.supplier_name || '' });
      });
    });
    return out;
  }

  function months(lines) {
    var m = {};
    lines.forEach(function (l) { if (l.month) m[l.month] = true; });
    return Object.keys(m).sort().reverse();
  }

  function build(lines, month) {
    var cur = {}, prev = {};
    var prevMonth = null;
    var ms = months(lines);
    var idx = ms.indexOf(month);
    if (idx >= 0 && idx + 1 < ms.length) prevMonth = ms[idx + 1];
    lines.forEach(function (l) {
      if (l.month === month) {
        var c = cur[l.key] || (cur[l.key] = { key: l.key, name: l.name, unit: l.unit, qty: 0, value: 0, min: Infinity, max: -Infinity, invoices: {}, lastDate: '' });
        c.qty += l.qty; c.value += l.value; c.min = Math.min(c.min, l.price); c.max = Math.max(c.max, l.price);
        c.invoices[l.date] = true; if (l.date > c.lastDate) c.lastDate = l.date;
      } else if (prevMonth && l.month === prevMonth) {
        var p = prev[l.key] || (prev[l.key] = { qty: 0, value: 0 });
        p.qty += l.qty; p.value += l.value;
      }
    });
    return Object.keys(cur).map(function (k) {
      var c = cur[k];
      var avg = c.qty ? c.value / c.qty : null;
      var p = prev[k];
      var pAvg = p && p.qty ? p.value / p.qty : null;
      var delta = (avg != null && pAvg != null) ? avg - pAvg : null;
      return { key: k, name: c.name, unit: c.unit, avg: avg, min: c.min === Infinity ? null : c.min, max: c.max === -Infinity ? null : c.max, invoices: Object.keys(c.invoices).length, lastDate: c.lastDate, prevAvg: pAvg, delta: delta, pct: (delta != null && pAvg) ? (delta / pAvg) * 100 : null };
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
  }

  function arrow(delta) {
    if (delta == null) return '<span class="pl-flat">—</span>';
    if (Math.abs(delta) < 0.005) return '<span class="pl-flat">—</span>';
    var up = delta > 0;
    return '<span class="' + (up ? 'pl-up' : 'pl-down') + '">' + (up ? '▲' : '▼') + ' ' + money(Math.abs(delta)) + '</span>';
  }

  function render(kind, hostId) {
    var host = document.getElementById(hostId);
    if (!host) return;
    var lines = kind === 'buy' ? buyLines() : salesLines();
    var ms = months(lines);
    if (!ms.length) {
      host.innerHTML = '<p class="hint" style="margin:0">' + (kind === 'buy' ? 'مفيش سطور فواتير شراء في النسخة دي.' : 'مفيش سطور فواتير مبيعات في النسخة دي.') + '</p>';
      return;
    }
    var sel = host.querySelector('.pl-month');
    var month = (sel && sel.value) || host.dataset.month || ms[0];
    if (ms.indexOf(month) < 0) month = ms[0];
    host.dataset.month = month;
    var rows = build(lines, month);
    var ovr = overrides()[kind] || {};
    var packs = packingMap();
    rows.forEach(function (r) {
      if (ovr[r.key] != null) r.manual = ovr[r.key];
      var pk = packs[r.key];
      if (pk) {
        if (pk.unit2_sale != null && isFinite(Number(pk.unit2_sale))) r.pack = Number(pk.unit2_sale);
        else if (pk.pack_factor && r.avg != null) r.pack = r.avg * Number(pk.pack_factor);
        if (r.unit === '—' && pk.unit1) r.unit = pk.unit1;
      }
    });
    var q = ((host.querySelector('.pl-q') || {}).value || '').trim();
    var onlyUp = host.dataset.up === '1';
    var upCount = rows.filter(function (r) { return r.delta != null && r.delta > 0.005; }).length;
    var view = rows.filter(function (r) {
      if (q && String(r.name).indexOf(q) < 0 && String(r.key).indexOf(q) < 0) return false;
      if (onlyUp && !(r.delta != null && r.delta > 0.005)) return false;
      return true;
    });
    host.innerHTML =
      '<div class="pl-bar">' +
      '<select class="pl-month">' + ms.map(function (m) { return '<option value="' + m + '"' + (m === month ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select>' +
      '<input type="search" class="pl-q" placeholder="فلتر بالصنف" value="' + esc(q) + '" maxlength="60">' +
      '<button type="button" class="btn ghost pl-up-btn' + (onlyUp ? ' on' : '') + '">أصناف زاد سعرها: ' + upCount + '</button>' +
      '<button type="button" class="btn primary pl-cust">طباعة للعميل</button>' +
      '<button type="button" class="btn ghost pl-print">نسخة داخلية</button>' +
      '<button type="button" class="btn ghost pl-pdf">PDF</button>' +
      '<button type="button" class="btn ghost pl-wa">واتساب</button>' +
      '</div>' +
      '<div class="pl-table" id="' + hostId + '-table">' +
      '<div class="pl-head"><span>الصنف</span><span>الوحدة</span><span>متوسط ' + (kind === 'buy' ? 'الشراء' : 'البيع') + '</span><span>التغير</span><span>فواتير</span><span>أقل</span><span>أعلى</span></div>' +
      (view.length ? view.map(function (r) {
        var shown = r.manual != null ? r.manual : r.avg;
        return '<div class="pl-row" data-key="' + esc(r.key) + '">' +
          '<span class="pl-name">' + esc(r.name) + (r.manual != null ? ' <b class="pl-badge">معدّل يدوي</b>' : '') + '</span>' +
          '<span class="pl-unit">' + esc(r.unit || '—') + '</span>' +
          '<span class="pl-avg">' + money(shown) + '</span>' +
          '<span class="pl-delta">' + (r.delta == null ? '<span class="pl-flat">مفيش مقارنة</span>' : arrow(r.delta) + (r.pct != null ? ' <small>' + r.pct.toFixed(1) + '%</small>' : '')) + '</span>' +
          '<span class="pl-cnt">' + r.invoices + '</span>' +
          '<span class="pl-min">' + money(r.min) + '</span>' +
          '<span class="pl-max">' + money(r.max) + '</span>' +
          '</div>';
      }).join('') : '<p class="hint">مفيش أصناف مطابقة.</p>') +
      '</div>' +
      '<p class="pl-note">المتوسط مرجّح بالكمية: إجمالي قيمة الصنف ÷ إجمالي كميته في الشهر المختار. التعديل اليدوي بيتخزن على الجهاز بس وله أولوية.</p>';

    host.querySelector('.pl-month').onchange = function () { host.dataset.month = this.value; render(kind, hostId); };
    host.querySelector('.pl-q').oninput = function () { render(kind, hostId); };
    host.querySelector('.pl-up-btn').onclick = function () { host.dataset.up = host.dataset.up === '1' ? '0' : '1'; render(kind, hostId); };
    host.querySelector('.pl-print').onclick = function () { printOnly(host.querySelector('.pl-table')); };
    host.querySelector('.pl-cust').onclick = function () { printCustomer(kind, view, month); };
    host.querySelector('.pl-pdf').onclick = function () { printOnly(host.querySelector('.pl-table')); };
    host.querySelector('.pl-wa').onclick = function () {
      var txt = 'قائمة أسعار ' + (kind === 'buy' ? 'المشتريات' : 'المبيعات') + ' — ' + month + '\n' + view.slice(0, 40).map(function (r) {
        return r.name + ': ' + money(r.manual != null ? r.manual : r.avg) + (r.unit ? ' / ' + r.unit : '');
      }).join('\n');
      window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
    };
    Array.prototype.forEach.call(host.querySelectorAll('.pl-row'), function (row) {
      row.ondblclick = function () {
        var cur = ovr[row.dataset.key];
        var v = window.prompt('سعر يدوي للصنف (فاضي = رجوع للمحسوب):', cur != null ? cur : '');
        if (v === null) return;
        setOverride(kind, row.dataset.key, v.trim() === '' ? null : v);
        render(kind, hostId);
      };
    });
  }

  /* كشف أسعار للعميل: معاينة على الشاشة بنفس ورقة A4، والطباعة تطبع الورقة دي بس.
     الأعمدة: الصنف | الوحدة | سعر الوحدة | سعر الكرتونة — مفيش أي رقم داخلي. */
  function printCustomer(kind, rows, month) {
    var logo = (document.querySelector('header.mast img') || {}).src || 'logo.jpg';
    var old = document.getElementById('custSheet');
    if (old) old.remove();
    var body = rows.map(function (r) {
      var unitPrice = r.manual != null ? r.manual : r.avg;
      var pack = (r.pack != null && isFinite(Number(r.pack))) ? money(r.pack) : 'غير متاح';
      return '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.unit || '—') + '</td><td class="num">' + money(unitPrice) + '</td><td class="num">' + pack + '</td></tr>';
    }).join('');
    var today = new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
    var box = document.createElement('div');
    box.id = 'custSheet';
    box.className = 'cust-sheet';
    box.innerHTML = '<div class="cust-bar"><b>معاينة كشف العميل</b>' +
      '<button type="button" class="btn primary" id="custPrint">طباعة / PDF</button>' +
      '<button type="button" class="btn ghost" id="custClose">إغلاق</button></div>' +
      '<div class="cust-page" id="custPage">' +
      '<div class="cust-hd"><img src="' + logo + '" alt=""><div><h1>الحاج سلامة للمجمدات</h1>' +
      '<div class="cust-sub">كشف أسعار البيع — ' + esc(month) + ' · تاريخ الإصدار: ' + today + '</div></div></div>' +
      '<table><thead><tr><th>الصنف</th><th>الوحدة</th><th>سعر الوحدة</th><th>سعر الكرتونة</th></tr></thead><tbody>' + body + '</tbody></table>' +
      '<div class="cust-ft">الأسعار سارية حتى إشعار آخر. للاستفسار: الحاج سلامة للمجمدات.</div>' +
      '</div>';
    document.body.appendChild(box);
    document.body.classList.add('cust-open');
    document.getElementById('custClose').onclick = function () { box.remove(); document.body.classList.remove('cust-open'); };
    document.getElementById('custPrint').onclick = function () { window.print(); };
  }

  function printOnly(el) {
    if (!el) return;
    var w = window.open('', '_blank');
    if (!w) return;
    w.document.write('<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>قائمة الأسعار</title><style>body{font-family:system-ui,sans-serif;padding:18px}.pl-head,.pl-row{display:grid;grid-template-columns:2fr .7fr 1fr 1fr .6fr .9fr .9fr;gap:6px;padding:6px 0;border-bottom:1px solid #e5e7eb;font-size:12px}.pl-head{font-weight:800}.pl-badge{font-size:10px;background:#f5e6bf;border-radius:6px;padding:1px 5px}</style></head><body><h3>قائمة الأسعار</h3>' + el.innerHTML + '</body></html>');
    w.document.close();
    w.focus();
    w.print();
  }

  function mount() {
    var sales = document.getElementById('t-sales');
    if (sales && document.getElementById('salesPriceList')) { render('sale', 'salesPriceListBody'); }
    if (sales && !document.getElementById('salesPriceList')) {
      var box = document.createElement('details');
      box.id = 'salesPriceList';
      box.className = 'pl-wrap';
      box.innerHTML = '<summary>قائمة أسعار المبيعات</summary><div class="pl-body" id="salesPriceListBody"></div>';
      sales.appendChild(box);
      render('sale', 'salesPriceListBody');
    }
    var buy = document.getElementById('t-purchases');
    if (buy && document.getElementById('buyPriceList')) { render('buy', 'buyPriceListBody'); }
    if (buy && !document.getElementById('buyPriceList')) {
      var b2 = document.createElement('details');
      b2.id = 'buyPriceList';
      b2.className = 'pl-wrap';
      b2.innerHTML = '<summary>قائمة أسعار المشتريات</summary><div class="pl-body" id="buyPriceListBody"></div>';
      buy.appendChild(b2);
      render('buy', 'buyPriceListBody');
    }
  }

  window.HSBI_PRICELIST = { mount: mount, salesLines: salesLines, buyLines: buyLines, build: build, overrides: overrides };
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.ntab[data-t="sales"],.ntab[data-t="purchases"]') : null;
    if (t) setTimeout(mount, 250);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 400); });
  else setTimeout(mount, 400);
})();
