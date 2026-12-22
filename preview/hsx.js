/* hsx.js — شاشات إضافية فوق تصميم المنصة (بدون أي تعديل في ملفاته)
   1) الموردين زي العملاء  2) فتح عميل/مورد  3) أسعار البيع/الشراء من الفواتير  4) فتح الفاتورة
   قراءة فقط · أي رقم ناقص = «غير متاح» */
(function (root) {
  'use strict';
  var NA = 'غير متاح';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function D() { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || null; }
  function ext() { var d = D(); return (d && d.ext) || {}; }
  function num(v) { if (v === null || v === undefined || v === '') return null; var n = Number(v); return isFinite(n) ? n : null; }
  function money(v) { var n = num(v); if (n === null) return NA; return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
  function normCode(v) { return String(v == null ? '' : v).trim(); }
  function normDate(d) { return String(d || '').replace(/\//g, '-').slice(0, 10); }
  function invoices() { var d = D(); return (d && (d.allInvoices || d.invoices)) || []; }
  function buyHeaders() { return Array.isArray(ext().buy_invoices) ? ext().buy_invoices : []; }
  function buyLines() { var e = ext(); var L = e.invoice_lines; if (L && Array.isArray(L.buy)) return L.buy; if (Array.isArray(L)) return L; return []; }

  /* ---------- إطار العرض ---------- */
  function ensureView(id, title, sub) {
    var v = $(id);
    if (!v) {
      v = document.createElement('section');
      v.id = id; v.className = 'view';
      var c = document.querySelector('.container');
      if (c) c.appendChild(v);
    }
    return v;
  }
  function activate(id) {
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (v) {
      var on = v.id === id;
      v.classList.toggle('active', on);
      /* بعض مسارات المنصة بتشيل active بعد الرسم؛ بنثبّت العرض inline كمان. */
      v.style.display = on ? 'block' : '';
    });
    var t = $('pageTitle') || document.querySelector('.topbar h1');
    var s = $('pageSub') || document.querySelector('.topbar p');
    if (t && arguments[1]) t.textContent = arguments[1];
    if (s && arguments[2]) s.textContent = arguments[2];
  }
  function openDrawer(title, sub, html) {
    var dr = $('drawer'), bd = $('drawerBackdrop');
    if (!dr) return;
    if ($('drawerTitle')) $('drawerTitle').textContent = title || 'التفاصيل';
    if ($('drawerSub')) $('drawerSub').textContent = sub || '';
    if ($('drawerBody')) $('drawerBody').innerHTML = html || '';
    dr.hidden = false; if (bd) bd.hidden = false;
    dr.scrollTop = 0;
  }
  function closeDrawer() {
    var dr = $('drawer'), bd = $('drawerBackdrop');
    if (dr) dr.hidden = true; if (bd) bd.hidden = true;
  }

  /* ---------- 1) شاشة الموردين (نسخة شاشة العملاء) ---------- */
  var supQ = '';
  function supplierRows() {
    var list = [];
    try { list = (root.HSBI_SUPPLIERS && root.HSBI_SUPPLIERS.list && root.HSBI_SUPPLIERS.list()) || []; } catch (e) { list = []; }
    return list;
  }
  function renderSuppliers() {
    var v = ensureView('view-suppliers');
    var rows = supplierRows();
    var q = supQ.trim();
    var shown = rows.filter(function (s) { return !q || String(s.name).indexOf(q) >= 0 || String(s.code).indexOf(q) >= 0; });
    var due = rows.reduce(function (a, s) { var b = num(s.balance); return a + (b === null ? 0 : b); }, 0);
    var unknown = rows.filter(function (s) { return num(s.balance) === null; }).length;
    var noOpen = rows.filter(function (s) { return s.noOpening; }).length;
    v.innerHTML =
      '<div class="hero-stat"><div class="hero-label">إجمالي مستحق للموردين</div>' +
      '<div class="hero-value">' + money(due) + (unknown ? ' · جزئي' : '') + '</div>' +
      ((function(){
        var fromCard = rows.filter(function (x) { return x.assumedFromCard; }).length;
        var zero = rows.filter(function (x) { return x.noOpening && !x.assumedFromCard; }).length;
        var withMoves = rows.filter(function (x) { return x.cardWithMoves; }).length;
        var bits = [];
        if (fromCard) bits.push(fromCard + ' مورد افتتاحيه مفترض من بطاقته');
        if (zero) bits.push(zero + ' مورد افتتاحيه مفترض صفر');
        if (withMoves) bits.push(withMoves + ' مورد عنده حركة ورصيد بطاقة ≠ 0 (اتحسب بالحركات)');
        if (unknown) bits.push(unknown + ' مورد رصيده غير متاح');
        return bits.length ? '<div class="hero-sub"><span>' + bits.join(' · ') + '</span></div>' : '';
      })()) +
      '<div class="hero-row">' +
        '<div class="hero-sub"><span>موردين</span><b>' + rows.length + '</b></div>' +
        '<div class="hero-sub"><span>عليهم رصيد</span><b>' + rows.filter(function (s) { return num(s.balance) > 0; }).length + '</b></div>' +
        '<div class="hero-sub"><span>بدون رصيد أول المدة</span><b>' + noOpen + '</b></div>' +
      '</div></div>' +
      '<div class="search"><input type="search" id="hsxSupQ" value="' + esc(supQ) + '" placeholder="ابحث باسم المورد أو الكود..." autocomplete="off"><\/div>' +
      (shown.length ? '<div class="list">' + shown.map(function (s) {
        var b = num(s.balance);
        var tag = s.noOpening ? '<span class="tag tag-warn">بدون أول المدة</span>' : (b > 0 ? '<span class="tag tag-bad">عليه</span>' : (b < 0 ? '<span class="tag tag-ok">ليه</span>' : '<span class="tag tag-mute">مسدد</span>'));
        return '<button type="button" class="item-row" data-hsx-sup="' + esc(s.code) + '">' +
          '<div class="item-main"><div class="item-title">' + esc(s.name) + ' ' + tag + '</div>' +
          '<div class="item-sub">كود ' + esc(s.code) + ' · مشتريات ' + money(s.purchases) + ' · مدفوع ' + money(s.paid) + '</div></div>' +
          '<div class="item-val ' + (b > 0 ? 'c-bad' : (b < 0 ? 'c-ok' : '')) + '">' + money(b) + '<small>الرصيد</small></div>' +
        '</button>';
      }).join('') + '</div>' : '<div class="empty">' + (rows.length ? 'لا يوجد مورد مطابق للبحث.' : 'لا توجد بيانات موردين في النسخة النشطة.') + '</div>');

    var qi = $('hsxSupQ');
    if (qi) qi.oninput = function () { supQ = qi.value; renderSuppliers(); var n = $('hsxSupQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
    Array.prototype.forEach.call(v.querySelectorAll('[data-hsx-sup]'), function (b) {
      b.onclick = function () { openParty('supplier', b.dataset.hsxSup); };
    });
  }

  /* ---------- 2) فتح عميل / مورد ---------- */
  function customerRow(code) {
    var d = D() || {};
    return (d.customers || []).filter(function (c) { return normCode(c.code) === normCode(code); })[0] || null;
  }
  function supplierRow(code) {
    return supplierRows().filter(function (s) { return normCode(s.code) === normCode(code); })[0] || null;
  }
  function openParty(kind, code) {
    var d = D() || {};
    var isSup = kind === 'supplier';
    var party = isSup ? supplierRow(code) : customerRow(code);
    if (!party) { openDrawer('غير موجود', '', '<div class="empty">لا توجد بيانات لهذا السجل في النسخة النشطة.</div>'); return; }

    /* الرصيد الجاري: من HSBI_ACCOUNTS للعميل، ومن قائمة الموردين للمورد. */
    var closing = null, opening = null;
    if (isSup) {
      /* غياب رصيد أول المدة = صفر، والرصيد غير متاح بس لو مش مقروء. */
      opening = party.openingKnown ? num(party.opening) : 0;
      closing = num(party.balance);
    } else {
      try {
        var acc = root.HSBI_ACCOUNTS && root.HSBI_ACCOUNTS.account && root.HSBI_ACCOUNTS.account(d, normCode(code));
        if (acc) { opening = acc.opening && acc.opening.available ? num(acc.opening.amount) : null; closing = num(acc.closing); }
      } catch (e) { closing = null; }
    }

    /* الحركات: فواتير البيع للعميل، فواتير الشراء للمورد — مرتبة بالتاريخ. */
    var moves = [];
    if (isSup) {
      buyHeaders().filter(function (b) { return normCode(b.supplier_code) === normCode(code); }).forEach(function (b) {
        var credit = num(b.creditor), debit = num(b.debtor);
        moves.push({ date: normDate(b.date), number: b.number, who: b.supplier_name || party.name, kind: 'buy',
          amount: credit, paid: debit, remaining: (credit !== null && debit !== null) ? credit - debit : null });
      });
    } else {
      invoices().filter(function (v) { return normCode(v.customer_code) === normCode(code) && (v.kind === 'sale' || v.kind === 'saleback' || !v.kind); }).forEach(function (v) {
        var total = num(v.total), paid = num(v.creditor);
        moves.push({ date: normDate(v.date), number: v.number, who: v.rep || v.rep_name || '', kind: v.kind || 'sale',
          amount: total, paid: paid, remaining: (total !== null && paid !== null) ? total - paid : null });
      });
    }
    moves.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)) || (num(a.number) || 0) - (num(b.number) || 0); });

    /* رصيد قبل اليوم لكل حركة: من الرصيد الجاري رجوعًا — بدون اختراع. */
    var runBefore = [];
    if (closing !== null) {
      var run = closing;
      for (var i = moves.length - 1; i >= 0; i--) {
        var m = moves[i];
        /* بنرجع بالرصيد للخلف: رصيد «قبل اليوم» = الجاري − صافي الحركة */
        if (m.amount !== null && m.paid !== null) run = run - (m.amount - m.paid);
        else run = null;
        runBefore[i] = run;
      }
    }

    var last = moves.length ? moves[moves.length - 1] : null;
    var label = isSup ? 'مورد' : 'عميل';
    var invCount = moves.length;
    var pays = moves.filter(function (m) { return num(m.paid) > 0; }).length;

    var cards = moves.slice().reverse().map(function (m, idx) {
      var i2 = moves.length - 1 - idx;
      var before = runBefore[i2];
      var ok = (m.amount !== null && m.paid !== null && before !== null);
      return '<div class="card" style="margin-bottom:10px">' +
        '<div class="item-title" style="justify-content:space-between"><span>' + esc(m.date || NA) + '</span>' +
        '<span class="item-sub">' + (before === null ? 'رصيده قبل اليوم: ' + NA : 'رصيده قبل اليوم: ' + money(before)) + '</span></div>' +
        '<div class="item-title" style="justify-content:space-between;margin-top:6px"><span>' + (isSup ? 'فاتورة توريد' : 'فاتورة') + ' رقم ' + esc(m.number || NA) + '</span>' +
        '<span class="item-sub">' + esc(m.who || '') + '</span></div>' +
        '<div class="hero-row" style="margin-top:10px;padding-top:0;border-top:0">' +
          '<div class="hero-sub"><span>' + (isSup ? 'أخذ بـ' : 'قيمة الفاتورة') + '</span><b>' + money(m.amount) + '</b></div>' +
          '<div class="hero-sub"><span>' + (isSup ? 'دفع منها' : 'دفع منها') + '</span><b class="c-ok">' + money(m.paid) + '</b></div>' +
          '<div class="hero-sub"><span>باقي منها</span><b class="c-bad">' + money(m.remaining) + '</b></div>' +
        '</div>' +
        '<div class="item-sub" style="margin-top:10px;white-space:normal">' +
          (ok
            ? ('مشتريات اليوم: ' + money(m.amount) + ' − مدفوعات اليوم: ' + money(m.paid) + ' + رصيده قبل اليوم: ' + money(before) + ' = رصيده آخر اليوم: ' + money(before + m.amount - m.paid))
            : 'معادلة اليوم: ' + NA + ' (بيانات ناقصة في الفاتورة)') +
        '</div>' +
        '<button type="button" class="btn ghost" style="margin-top:10px;width:100%" data-hsx-inv="' + esc(m.number) + '" data-hsx-kind="' + esc(m.kind) + '">فتح الفاتورة</button>' +
      '</div>';
    }).join('');

    openDrawer(party.name + ' (' + label + ')',
      'كود ' + code + (last ? ' · آخر فاتورة ' + (last.date || NA) + ' بقيمة ' + money(last.amount) : ' · مفيش فواتير'),
      '<div class="hero-stat" style="margin-bottom:12px"><div class="hero-label">المطلوب سداده دلوقتي</div>' +
        '<div class="hero-value" style="color:' + (closing !== null && closing > 0 ? 'var(--bad)' : 'var(--ok)') + '">' + money(closing) + '</div>' +
        '<div class="hero-sub"><span>أول المدة: ' + money(opening) + (isSup ? (party.assumedFromCard ? ' (مفترض من بطاقة المورد)' : (party.noOpening ? ' (مفيش سجل — افترضنا صفر)' : '')) : '') + '</span></div></div>' +
      '<div class="chips" style="margin-bottom:10px">' +
        '<button type="button" class="chip active" data-hsx-tab="inv">الفواتير (' + invCount + ')</button>' +
        '<button type="button" class="chip" data-hsx-tab="pay">الدفعات (' + pays + ')</button>' +
      '</div>' +
      '<div id="hsxPartyBody">' + (cards || '<div class="empty">لا توجد حركات مسجلة.</div>') + '</div>');

    var body = $('hsxPartyBody');
    var allCards = cards;
    var payCards = moves.slice().reverse().filter(function (m) { return num(m.paid) > 0; }).map(function (m) {
      return '<div class="card" style="margin-bottom:10px"><div class="item-title" style="justify-content:space-between"><span>' + esc(m.date || NA) + '</span><span class="c-ok">' + money(m.paid) + '</span></div>' +
        '<div class="item-sub">دفعة على فاتورة رقم ' + esc(m.number || NA) + (m.who ? ' · ' + esc(m.who) : '') + '</div></div>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-hsx-tab]'), function (b) {
      b.onclick = function () {
        Array.prototype.forEach.call(document.querySelectorAll('[data-hsx-tab]'), function (x) { x.classList.toggle('active', x === b); });
        if (body) body.innerHTML = b.dataset.hsxTab === 'inv' ? (allCards || '<div class="empty">لا توجد فواتير.</div>') : (payCards || '<div class="empty">لا توجد دفعات مسجلة.</div>');
        wireInv();
      };
    });
    function wireInv() {
      Array.prototype.forEach.call(document.querySelectorAll('[data-hsx-inv]'), function (b) {
        b.onclick = function () { openInvoice(b.dataset.hsxInv, b.dataset.hsxKind); };
      });
    }
    wireInv();
  }

  /* ---------- 4) فتح فاتورة (عرض فقط) ---------- */
  function openInvoice(number, kind) {
    var list = invoices().filter(function (v) { return String(v.number) === String(number); });
    if (!list.length) {
      var bh = buyHeaders().filter(function (b) { return String(b.number) === String(number); })[0];
      if (!bh) { openDrawer('فاتورة ' + number, '', '<div class="empty">الفاتورة غير موجودة في النسخة النشطة.</div>'); return; }
      openDrawer('فاتورة توريد ' + number, (normDate(bh.date) || NA) + ' · ' + (bh.supplier_name || NA),
        '<div class="ledger-box"><div class="ledger-row"><span>إجمالي الفاتورة</span><b>' + money(bh.creditor) + '</b></div>' +
        '<div class="ledger-row"><span>المدفوع</span><b class="c-ok">' + money(bh.debtor) + '</b></div>' +
        '<div class="ledger-row"><span>الباقي</span><b class="c-bad">' + money(bh.remaining) + '</b></div></div>' +
        '<div class="item-sub" style="margin-top:10px">سطور الفاتورة غير متاحة في هذه النسخة — الرقم المعروض من رأس الفاتورة فقط.</div>');
      return;
    }
    var v = list[0];
    var lines = v.lines || [];
    openDrawer('فاتورة رقم ' + number, (normDate(v.date) || NA) + (v.customer_name ? ' · ' + v.customer_name : ''),
      '<div class="ledger-box"><div class="ledger-row"><span>إجمالي الفاتورة</span><b>' + money(v.total) + '</b></div>' +
      '<div class="ledger-row"><span>المدفوع</span><b class="c-ok">' + money(v.creditor) + '</b></div>' +
      '<div class="ledger-row"><span>المتبقي</span><b class="c-bad">' + money(num(v.total) !== null && num(v.creditor) !== null ? num(v.total) - num(v.creditor) : null) + '</b></div></div>' +
      (lines.length ? '<div class="list" style="margin-top:12px">' + lines.map(function (l) {
        return '<div class="item-row"><div class="item-main"><div class="item-title">' + esc(l.item_name || l.item_code) + '</div>' +
          '<div class="item-sub">' + money(l.qty) + ' × ' + money(l.price) + (l.unit ? ' · ' + esc(l.unit) : '') + '</div></div>' +
          '<div class="item-val">' + money(num(l.qty) !== null && num(l.price) !== null ? num(l.qty) * num(l.price) : null) + '</div></div>';
      }).join('') + '</div>' : '<div class="empty">لا توجد سطور محفوظة لهذه الفاتورة.</div>'));
  }

  /* ---------- 3) قوائم الأسعار من الفواتير ---------- */
  var priceMode = 'sale', priceQ = '';
  function salePrices() {
    var map = {};
    invoices().forEach(function (v) {
      if (!v || (v.kind && v.kind !== 'sale')) return;
      (v.lines || []).forEach(function (l) {
        var code = normCode(l.item_code), unit = String(l.unit || '').trim() || NA;
        if (!String(l.unit || '').trim()) unit = NA;
        var price = num(l.price);
        /* السعر الصفر أو السالب مش سعر: مبيتوزّعش ومش بيكسب. */
        if (!code || price === null || price <= 0) return;
        var k = code + '|' + unit;
        var it = map[k] || (map[k] = { code: code, name: l.item_name || code, unit: unit, prices: {}, count: 0, last: null, lastNumber: null, lastPrice: null });
        var pk = String(Math.round(price * 100) / 100);
        it.prices[pk] = (it.prices[pk] || 0) + 1;
        it.count++;
        var d = normDate(v.date);
        if (!it.last || d > it.last) { it.last = d; it.lastNumber = v.number; it.lastPrice = price; }
      });
    });
    return Object.keys(map).map(function (k) {
      var it = map[k];
      var best = null, bestN = -1, distinct = 0, tie = false;
      Object.keys(it.prices).forEach(function (p) {
        distinct++;
        var n = it.prices[p], val = num(p);
        if (n > bestN) { bestN = n; best = val; tie = false; }
        else if (n === bestN && val !== best) { tie = true; }
      });
      /* تعادل: بنعرض سعر آخر فاتورة بدل اختيار صامت، وبنقول إن فيه تعادل. */
      if (tie && it.lastPrice != null) best = it.lastPrice;
      return { code: it.code, name: it.name, unit: it.unit, price: best, hits: bestN, distinct: distinct, tie: tie, count: it.count, last: it.last, number: it.lastNumber };
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
  }
  function buyPrices() {
    var map = {};
    var heads = {};
    buyHeaders().forEach(function (b) { heads[String(b.number)] = b; });
    buyLines().forEach(function (l) {
      var code = normCode(l.item_code || l.code), price = num(l.price);
      if (!code || price === null) return;
      var unit = String(l.unit || l.unit_code || '').trim() || NA;
      if (!String(l.unit || l.unit_code || '').trim()) unit = NA;
      var d = normDate(l.date), num2 = String(l.number || '');
      var k = code + '|' + unit;
      var it = map[k];
      if (!it) { map[k] = { code: code, name: l.item_name || l.name || code, unit: unit, price: price, date: d, number: num2 }; return; }
      if (d > it.date) { it.price = price; it.date = d; it.number = num2; }
    });
    return Object.keys(map).map(function (k) {
      var it = map[k];
      var h = heads[it.number] || {};
      return { code: it.code, name: it.name, unit: it.unit, price: it.price, date: it.date, number: it.number, supplier: h.supplier_name || NA };
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
  }
  function renderPrices() {
    var v = ensureView('view-prices-x');
    var rows = priceMode === 'sale' ? salePrices() : buyPrices();
    var q = priceQ.trim();
    var shown = rows.filter(function (r) { return !q || String(r.name).indexOf(q) >= 0 || String(r.code).indexOf(q) >= 0; });
    v.innerHTML =
      '<div class="segmented">' +
        '<button type="button" class="seg-btn' + (priceMode === 'sale' ? ' active' : '') + '" data-hsx-pm="sale">أسعار البيع (من الفواتير)</button>' +
        '<button type="button" class="seg-btn' + (priceMode === 'buy' ? ' active' : '') + '" data-hsx-pm="buy">أسعار الشراء (آخر فاتورة)</button>' +
      '</div>' +
      '<div class="search"><input type="search" id="hsxPriceQ" value="' + esc(priceQ) + '" placeholder="ابحث باسم الصنف أو الكود..." autocomplete="off"><\/div>' +
      (shown.length ? '<div class="list">' + shown.map(function (r) {
        var sub = priceMode === 'sale'
          ? ('كود ' + esc(r.code) + ' · الوحدة: ' + esc(r.unit) + ' · اتكرر ' + r.hits + ' مرة من ' + r.count + ' · أسعار مختلفة: ' + r.distinct + (r.tie ? ' · تعادل — المعروض سعر آخر فاتورة' : ''))
          : ('كود ' + esc(r.code) + ' · الوحدة: ' + esc(r.unit) + ' · آخر فاتورة ' + esc(r.date || NA) + ' رقم ' + esc(r.number || NA) + ' · ' + esc(r.supplier || NA));
        return '<button type="button" class="item-row" data-hsx-price="' + esc(r.number || '') + '">' +
          '<div class="item-main"><div class="item-title">' + esc(r.name) + '</div><div class="item-sub" style="white-space:normal">' + sub + '</div></div>' +
          '<div class="item-val">' + money(r.price) + '<small>' + (priceMode === 'sale' ? 'سعر البيع' : 'سعر الشراء') + '</small></div>' +
        '</button>';
      }).join('') + '</div>' : '<div class="empty">' + (rows.length ? 'لا يوجد صنف مطابق للبحث.' : (priceMode === 'sale' ? 'لا توجد بنود فواتير بيع في النسخة النشطة.' : 'سطور فواتير الشراء غير متاحة في هذه النسخة.')) + '</div>');

    var qi = $('hsxPriceQ');
    if (qi) qi.oninput = function () { priceQ = qi.value; renderPrices(); var n = $('hsxPriceQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
    Array.prototype.forEach.call(v.querySelectorAll('[data-hsx-pm]'), function (b) { b.onclick = function () { priceMode = b.dataset.hsxPm; renderPrices(); }; });
    Array.prototype.forEach.call(v.querySelectorAll('[data-hsx-price]'), function (b) {
      b.onclick = function () { if (b.dataset.hsxPrice) openInvoice(b.dataset.hsxPrice); };
    });
  }


  /* ---------- التشخيص ---------- */
  function renderDiag() {
    var v = ensureView('view-diag-x');
    var d = D() || {}, meta = d.meta || {};
    var tot = null;
    try { tot = (root.HSBI_ACCOUNTS && root.HSBI_ACCOUNTS.totals) ? root.HSBI_ACCOUNTS.totals(d) : null; } catch (e) {}
    var sups = supplierRows();
    var supCard = sups.filter(function (x) { return x.assumedFromCard; }).length;
    var supMoves = sups.filter(function (x) { return x.cardWithMoves; }).length;
    var supNoOpen = sups.filter(function (x) { return x.noOpening && !x.assumedFromCard; }).length;
    var ext = d.ext || {};
    var rows = [
      ['مصدر النسخة', meta.source || NA],
      ['الفترة', (meta.period_from && meta.period_to) ? (meta.period_from + ' ← ' + meta.period_to) : (meta.period_to || NA)],
      ['العملاء', (d.customers || []).length],
      ['الفواتير', invoices().length],
      ['أصناف', (d.items || []).length],
      ['الموردين', sups.length],
      ['أول المدة', meta.filename || NA]
    ];
    var cust = [
      ['عملاء رصيدهم معروف', tot ? tot.known : NA],
      ['عملاء رصيدهم غير متاح (حركة ناقصة)', tot ? tot.unknown : NA],
      ['افتتاحي مفترض صفر (مفيش سجل ومفيش رصيد بطاقة)', tot ? tot.assumedZero : NA],
      ['افتتاحي مفترض من بطاقة العميل (مالوش أي حركة)', tot ? tot.assumedCard : NA],
      ['عندهم حركة ورصيد بطاقة ≠ 0 → اتحسبوا بالحركات', tot ? (tot.cardWithMoves || 0) : NA]
    ];
    var supRows = [
      ['موردين افتتاحي مفترض صفر', supNoOpen],
      ['موردين افتتاحي مفترض من بطاقتهم', supCard],
      ['موردين عندهم حركة ورصيد بطاقة ≠ 0 → اتحسبوا بالحركات', supMoves]
    ];
    function box(title, arr) {
      return '<div class="card" style="margin-bottom:10px"><div class="sec-head"><h2>' + esc(title) + '</h2></div>' +
        '<div class="ledger-box">' + arr.map(function (r) {
          return '<div class="ledger-row"><span>' + esc(r[0]) + '</span><b>' + (r[1] === null || r[1] === undefined ? NA : esc(r[1])) + '</b></div>';
        }).join('') + '</div></div>';
    }
    v.innerHTML =
      '<div class="note note-warn" style="margin-bottom:10px">كل الأرقام محسوبة على الجهاز من النسخة النشطة. مفيش أي حاجة بتتبعت لأي مكان.</div>' +
      box('النسخة', rows) + box('أرصدة العملاء', cust) + box('الموردين', supRows);
    activate('view-diag-x', 'التشخيص', 'حالة النسخة وأرصدة العملاء والموردين');
  }
  function showDiag() { current = 'diag'; renderDiag(); reapply(); }

  /* ---------- الربط مع تنقل المنصة ---------- */
  var current = null;
  function reapply() {
    if (!current) return;
    var id = current === 'suppliers' ? 'view-suppliers' : (current === 'prices' ? 'view-prices-x' : 'view-diag-x');
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (v) {
      var on = v.id === id;
      v.classList.toggle('active', on);
      v.style.display = on ? 'block' : '';
    });
  }
  function showSuppliers() { current = 'suppliers'; activate('view-suppliers', 'الموردين', 'كل الموردين وأرصدتهم وكشوفهم'); renderSuppliers(); reapply(); }
  function showPrices() { current = 'prices'; activate('view-prices-x', 'قائمة الأسعار', 'أسعار من فواتير البيع والشراء'); renderPrices(); reapply(); }

  function hook() {
    var ui = root.HSBI_UI;
    if (!ui || ui.__hsxHooked) return !!ui;
    ui.__hsxHooked = true;
    var go = ui.go;
    ui.go = function (key) {
      if (key === 'suppliers') { showSuppliers(); return; }
      if (key === 'prices') { showPrices(); return; }
      if (key === 'diag') { showDiag(); return; }
      current = null;
      return go.apply(this, arguments);
    };
    var refresh = ui.refresh;
    if (typeof refresh === 'function') {
      ui.refresh = function () {
        var out = refresh.apply(this, arguments);
        if (current) setTimeout(reapply, 0);
        return out;
      };
    }
    document.addEventListener('hsbi-local-data', function () { if (current) setTimeout(reapply, 0); });
    document.addEventListener('hsbi-refresh', function () { if (current) setTimeout(reapply, 0); });
    return true;
  }

  function addMoreEntry() {
    var g = $('moreGrid');
    if (!g || g.querySelector('[data-hsx-more]')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'more-btn'; b.dataset.hsxMore = '1';
    b.textContent = 'الموردين';
    b.onclick = function () { var sh = $('moreSheet'), bd = $('moreBackdrop'); if (sh) sh.hidden = true; if (bd) bd.hidden = true; showSuppliers(); };
    g.appendChild(b);
    var b2 = document.createElement('button');
    b2.type = 'button'; b2.className = 'more-btn'; b2.textContent = 'التشخيص';
    b2.onclick = function () { var sh = $('moreSheet'), bd = $('moreBackdrop'); if (sh) sh.hidden = true; if (bd) bd.hidden = true; showDiag(); };
    g.appendChild(b2);
  }

  function init() {
    var tries = 0;
    (function loop() {
      var ok = hook();
      addMoreEntry();
      if (!ok && tries++ < 40) setTimeout(loop, 200);
    })();
    var dc = $('drawerClose'); if (dc) dc.addEventListener('click', closeDrawer);
    var bd = $('drawerBackdrop'); if (bd) bd.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  root.HSX = { suppliers: showSuppliers, prices: showPrices, diag: showDiag, openParty: openParty, openInvoice: openInvoice };
})(window);
