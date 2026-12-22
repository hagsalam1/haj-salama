/* صافي الربح: مجمل الربح = صافي المبيعات − تكلفة المبيعات.
   المستخدم ما بيسجّلش مصروفات في حساباتي، فمفيش خصم مصروفات ولا رقم مخترع —
   البطاقة بتقول ده بالنص. */
(function () {
  'use strict';
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function money(n) {
    if (n == null || !isFinite(n)) return 'غير متاح';
    if (window.HSBI_FMT_MONEY) { try { return window.HSBI_FMT_MONEY(n); } catch (e) {} }
    return num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function ext() {
    var d = D();
    if (d && d.ext) return d.ext;
    if (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) return window.HSBI_LAST_RAW.ext;
    return {};
  }
  /* تكلفة الوحدة الأساسية لكل صنف = مجموع قيمة الشراء ÷ مجموع الكمية بالوحدة الأساسية. */
  function costMap() {
    var e = ext(), m = {};
    var lines = (e.invoice_lines && e.invoice_lines.buy) || [];
    lines.forEach(function (r) {
      var k = String(r.item_code);
      var q = num(r.qty_base != null ? r.qty_base : r.qty);
      var v = (r.total != null && isFinite(Number(r.total))) ? num(r.total) : q * num(r.price);
      var o = m[k] || (m[k] = { q: 0, v: 0 });
      if (q > 0 && v > 0) { o.q += q; o.v += v; }
    });
    var out = {};
    Object.keys(m).forEach(function (k) { if (m[k].q > 0) out[k] = m[k].v / m[k].q; });
    return out;
  }
  /* نفس فترة البيع بالحرف: سطور التكلفة لازم تقع في نفس المدى، وإلا بنقارن مبيعات
     فترة بتكلفة كل الملف. السطر بلا تاريخ صالح ميدخلش الحساب وبيتعدّ ويتقال. */
  function inPeriod(dateStr) {
    if (!window.HSBI_PERIOD || typeof window.HSBI_PERIOD.includes !== 'function') return true;
    return window.HSBI_PERIOD.includes(dateStr);
  }
  function lineDate(r) {
    var t = String((r && r.date) || '').trim().replace(/\//g, '-');
    return /^\d{4}-\d{1,2}-\d{1,2}/.test(t) ? t : '';
  }
  function calc() {
    var d = D();
    var inv = d.invoices || [];
    var net = 0, seen = 0;
    inv.forEach(function (v) {
      if (!v) return;
      /* صافي الربح على الفترة المختارة، زي باقي الشاشات. */
      if (window.HSBI_PERIOD && !window.HSBI_PERIOD.includes(v.date)) return;
      if (v.kind === 'sale') { net += num(v.debtor != null ? v.debtor : v.total); seen++; }
      else if (v.kind === 'saleback') { net -= num(v.debtor != null ? v.debtor : v.total); seen++; }
    });
    var e = ext();
    var allSale = (e.invoice_lines && e.invoice_lines.sale) || [];
    var allRet = (e.invoice_lines && e.invoice_lines.returns) || [];
    var saleLines = [], retLines = [], undatedQty = 0, outPeriodLines = 0;
    allSale.forEach(function (r) {
      var dd = lineDate(r);
      var q = num(r.qty_base != null ? r.qty_base : r.qty);
      if (!dd) { undatedQty += q; return; }
      if (!inPeriod(dd)) { outPeriodLines++; return; }
      saleLines.push(r);
    });
    allRet.forEach(function (r) {
      var dd = lineDate(r);
      var q = num(r.qty_base != null ? r.qty_base : r.qty);
      if (!dd) { undatedQty += q; return; }
      if (!inPeriod(dd)) { outPeriodLines++; return; }
      retLines.push(r);
    });
    if (!seen && saleLines.length) {
      net = 0;
      saleLines.forEach(function (r) { net += num(r.total) || (num(r.qty) * num(r.price)); });
      retLines.forEach(function (r) { net -= num(r.total) || (num(r.qty) * num(r.price)); });
    }
    var cm = costMap();
    var cost = 0, noCost = 0, covered = 0;
    saleLines.forEach(function (r) {
      var q = num(r.qty_base != null ? r.qty_base : r.qty);
      var c = cm[String(r.item_code)];
      if (c == null) { noCost += q; return; }
      cost += q * c; covered += q;
    });
    retLines.forEach(function (r) {
      var q = num(r.qty_base != null ? r.qty_base : r.qty);
      var c = cm[String(r.item_code)];
      if (c != null) cost -= q * c;
    });
    var gross = (saleLines.length ? net - cost : null);
    /* الربح ناقص لو فيه كمية اتكالها مش مسجّلة أو سطور من غير تاريخ — بنقولها
       بدل ما نعرض رقم كأنه نهائي. */
    var incomplete = noCost > 0 || undatedQty > 0;
    return { net: net, cost: saleLines.length ? cost : null, gross: gross, noCostQty: noCost, coveredQty: covered, undatedQty: undatedQty, outPeriodLines: outPeriodLines, incomplete: incomplete, lines: saleLines.length, expensesRecorded: false };
  }
  function render() {
    var host = document.getElementById('t-profit');
    if (!host) return;
    var box = document.getElementById('netProfitBox');
    if (!box) {
      box = document.createElement('section');
      box.id = 'netProfitBox';
      box.className = 'card np-box';
      host.insertBefore(box, host.firstChild);
    }
    var r = calc();
    if (r.gross == null) {
      box.innerHTML = '<h3>صافي الربح</h3><p class="hint">محتاج سطور فواتير بتكلفة شراء عشان يتحسب. ارفع نسخة فيها سطور.</p>';
      return;
    }
    var note = 'المصروفات مش مسجّلة في حساباتي، فالصافي = مجمل الربح بدون أي خصم مصروفات.';
    if (r.noCostQty > 0) note += ' أصناف من غير تكلفة شراء: كمية ' + Math.round(r.noCostQty * 100) / 100 + ' (مش داخلة في التكلفة).';
    var warn = '';
    if (r.incomplete) {
      var parts = [];
      if (r.noCostQty > 0) parts.push('كمية ' + Math.round(r.noCostQty * 100) / 100 + ' من أصناف من غير تكلفة شراء مسجّلة');
      if (r.undatedQty > 0) parts.push('كمية ' + Math.round(r.undatedQty * 100) / 100 + ' في سطور من غير تاريخ صالح');
      warn = '<div class="note warn">الربح ده ناقص: ' + parts.join(' و') + '. الرقم الحقيقي أعلى من اللي فوق.</div>';
    }
    box.innerHTML =
      '<h3>صافي الربح</h3>' +
      '<div class="np-row"><span>صافي المبيعات</span><b>' + money(r.net) + '</b></div>' +
      '<div class="np-row"><span>تكلفة المبيعات</span><b>' + money(r.cost) + '</b></div>' +
      '<div class="np-row np-total"><span>مجمل الربح = صافي الربح' + (r.incomplete ? ' <span class="np-warn">ناقص</span>' : '') + '</span><b>' + money(r.gross) + '</b></div>' +
      warn +
      '<p class="hint">' + note + '</p>';
  }
  function boot() { render(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('.ntab[data-t="profit"],[data-t="profit"]') : null;
    if (b) setTimeout(render, 250);
  }, true);
  window.HSBI_NET_PROFIT = { render: render, calc: calc };
})();
