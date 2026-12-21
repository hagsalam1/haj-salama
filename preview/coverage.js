/* تغطية البيانات: كل جدول في الباك — صفوف الملف، اللي اتقرأ، حالة القراءة، والأعمدة المستخدمة.
   الهدف: أي اقتطاع أو جدول مش مقروء يبان، مش يفضل صامت. قراءة فقط. */
(function () {
  'use strict';
  function D() { try { return (window.HSBI_GET_DATA && window.HSBI_GET_DATA()) || {}; } catch (e) { return {}; } }
  function ext() { var d = D(); return d.ext || (window.HSBI_LAST_RAW && window.HSBI_LAST_RAW.ext) || {}; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function n(v) { return v == null ? 'غير متاح' : Number(v).toLocaleString('en-US'); }

  /* الجداول اللي بتستخدمها الشاشات فعليًا */
  var USED = {
    invoice: 'سطور الفواتير (كمية/سعر)', invoice_sale: 'رؤوس فواتير البيع', invoice_buy: 'رؤوس فواتير الشراء',
    item: 'الأصناف', supplier: 'الموردين', customer: 'العملاء', store: 'المخازن', categorey: 'التصنيفات',
    kzna: 'الخزنة', shek: 'الشيكات', expenses: 'المصروفات', employee: 'الموظفين', program_actions: 'سجل العمليات'
  };

  function rows() {
    var e = ext();
    var cat = Array.isArray(e.catalog) ? e.catalog : [];
    var counts = e.counts || {};
    var out = [];
    cat.forEach(function (t) {
      var name = String(t.name || '');
      var read = counts[name] != null ? counts[name] : t.extractedRows;
      var total = t.rows;
      var state;
      if (!total) state = 'فاضي';
      else if (t.truncated) state = 'جزئي (اقتطاع)';
      else if (read == null) state = 'مش مقروء';
      else if (read >= total) state = 'كامل';
      else state = 'جزئي';
      out.push({ name: name, total: total, read: read, state: state, used: USED[name] || '', columns: t.cols || t.columns || null });
    });
    out.sort(function (a, b) { return (b.total || 0) - (a.total || 0); });
    return out;
  }

  function summary() {
    var list = rows();
    var full = list.filter(function (r) { return r.state === 'كامل'; }).length;
    var partial = list.filter(function (r) { return r.state.indexOf('جزئي') === 0; }).length;
    var unread = list.filter(function (r) { return r.state === 'مش مقروء'; }).length;
    var empty = list.filter(function (r) { return r.state === 'فاضي'; }).length;
    var unused = list.filter(function (r) { return !r.used && (r.total || 0) > 0; }).map(function (r) { return r.name; });
    return { total: list.length, full: full, partial: partial, unread: unread, empty: empty, unused: unused, list: list };
  }

  function render() {
    var host = document.getElementById('covBox');
    if (!host) return;
    var s = summary();
    host.innerHTML =
      '<p class="cov-sum">جداول الباك: ' + s.total + ' · مقروء كامل: ' + s.full + ' · جزئي: ' + s.partial + ' · مش مقروء: ' + s.unread + ' · فاضي: ' + s.empty + '</p>' +
      (s.unused.length ? '<p class="cov-warn">جداول موجودة ومش مستخدمة في أي شاشة: ' + esc(s.unused.slice(0, 20).join(' · ')) + (s.unused.length > 20 ? ' +' + (s.unused.length - 20) : '') + '</p>' : '') +
      '<div class="cov-table"><div class="cov-head"><span>الجدول</span><span>صفوف الملف</span><span>اتقرأ</span><span>الحالة</span><span>مستخدم في</span></div>' +
      s.list.slice(0, 60).map(function (r) {
        return '<div class="cov-row"><span>' + esc(r.name) + '</span><span>' + n(r.total) + '</span><span>' + n(r.read) + '</span>' +
          '<span class="cov-st' + (r.state === 'كامل' ? ' ok' : (r.state.indexOf('جزئي') === 0 || r.state === 'مش مقروء' ? ' bad' : '')) + '">' + esc(r.state) + '</span>' +
          '<span>' + esc(r.used || '—') + '</span></div>';
      }).join('') + '</div>';
  }

  function mount() {
    var sec = document.getElementById('t-upload');
    if (!sec) return;
    var box = document.getElementById('covBox');
    if (!box) {
      var wrap = document.createElement('details');
      wrap.className = 'dn-more';
      wrap.id = 'covWrap';
      wrap.innerHTML = '<summary>تغطية البيانات (كل جداول الباك)</summary><div id="covBox" class="cov-body"></div>';
      sec.appendChild(wrap);
      box = document.getElementById('covBox');
    }
    render();
  }

  window.HSBI_COVERAGE = { summary: summary, rows: rows, mount: mount };
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.ntab[data-t="upload"]') : null;
    if (t) setTimeout(mount, 300);
  });
  if (window.HSBI_LIVE) window.HSBI_LIVE.on(function () { try { mount(); } catch (e) {} });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 900); });
  else setTimeout(mount, 900);
})();
