/* followups.js — تقارير المتابعة جوه تبويب «التقارير»: مين متأخر، مين وقف شراء،
   مين ما اشتراش، أكبر المديونيات، وكشف التحصيل اليومي/الأسبوعي.
   كل الأرقام من نفس بيانات الشاشات التانية (نفس دالة الرصيد) فالضغط على العميل
   بيفتح كشفه بنفس الأرقام. */
(function (root) {
  'use strict';
  function D() { return root.HSBI_GET_DATA ? root.HSBI_GET_DATA() : null; }
  function money(v) { return root.HSBI_FMT_MONEY ? root.HSBI_FMT_MONEY(v) : String(v); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function daysBetween(a, b) {
    if (!a || !b) return null;
    const x = Date.parse(a + 'T00:00:00Z'), y = Date.parse(b + 'T00:00:00Z');
    if (!isFinite(x) || !isFinite(y)) return null;
    return Math.round((y - x) / 86400000);
  }
  function balanceOf(code) {
    const A = root.HSBI_ACCOUNTS;
    try {
      const t = A && A.totals(D());
      if (t && t.byCode && t.byCode.has(String(code))) return t.byCode.get(String(code));
    } catch (e) { }
    return null;
  }
  function customers() {
    const d = D() || {};
    const A = root.HSBI_ACCOUNTS;
    return (d.customers || []).filter(c => !(A && A.isCash && A.isCash(c)));
  }
  function rowsFor(kind, sortKey, dir) {
    const d = D() || {};
    const end = (d.meta && d.meta.period_to) || '';
    const out = [];
    for (const c of customers()) {
      const bal = balanceOf(c.code);
      const lastPay = c.last_payment || '';
      const lastBuy = c.last_purchase || '';
      const dPay = lastPay ? daysBetween(lastPay, end) : null;
      const dBuy = lastBuy ? daysBetween(lastBuy, end) : null;
      const row = { code: c.code, name: c.name || ('عميل ' + c.code), balance: bal, lastPay, lastBuy, dPay, dBuy, phone: c.phone };
      if (kind === 'late') { if (bal == null || Number(bal) <= 0) continue; if (dPay != null && dPay <= 30) continue; }
      if (kind === 'stopped') { if (dBuy == null || dBuy <= 60) continue; }
      if (kind === 'never') { if (lastBuy) continue; if (bal == null || Number(bal) === 0) continue; }
      if (kind === 'top') { if (bal == null || Number(bal) <= 0) continue; }
      out.push(row);
    }
    const sign = dir === 'asc' ? 1 : -1;
    const key = sortKey || (kind === 'top' || kind === 'late' ? 'balance' : 'dBuy');
    out.sort((a, b) => {
      const av = a[key], bv = b[key];
      const an = typeof av === 'number' ? av : (av == null ? -1 : av);
      const bn = typeof bv === 'number' ? bv : (bv == null ? -1 : bv);
      if (typeof an === 'number' && typeof bn === 'number') return (an - bn) * sign;
      return String(an).localeCompare(String(bn), 'ar') * sign;
    });
    return { rows: kind === 'top' ? out.slice(0, 20) : out, total: out.reduce((s, r) => s + (r.balance == null ? 0 : Number(r.balance)), 0), all: out.length };
  }
  function card(title, sub, kind, sortKey, dir) {
    const r = rowsFor(kind, sortKey, dir);
    const box = document.createElement('div');
    box.className = 'card followup-card';
    const head = document.createElement('div');
    head.className = 'followup-head';
    head.innerHTML = '<div><h2 style="margin:0">' + esc(title) + ' <span class="badge na">' + r.all.toLocaleString('en-US') + '</span></h2>' +
      '<p class="hint" style="margin:4px 0 0">' + esc(sub) + ' · إجمالي المديونية: <b><bdi dir="ltr">' + money(r.total) + '</bdi></b></p></div>' +
      '<div class="followup-sort"><button type="button" class="btn ghost' + (sortKey === 'balance' ? ' on' : '') + '" data-sort="balance">الأكبر مبلغًا</button>' +
      '<button type="button" class="btn ghost' + (sortKey === 'dBuy' ? ' on' : '') + '" data-sort="dBuy">الأقدم حركة</button>' +
      '<button type="button" class="btn ghost' + (sortKey === 'name' ? ' on' : '') + '" data-sort="name">الاسم</button></div>';
    box.append(head);
    head.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => {
      const k = b.dataset.sort;
      const nd = (k === sortKey && dir === 'desc') ? 'asc' : 'desc';
      box.replaceWith(card(title, sub, kind, k, nd));
    });
    if (!r.rows.length) {
      const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'مفيش عملاء في القائمة دي في النسخة الحالية.';
      box.append(p); return box;
    }
    const wrap = document.createElement('div'); wrap.className = 'tblwrap';
    const table = document.createElement('table'); table.className = 'tbl';
    table.innerHTML = '<thead><tr><th>العميل</th><th>الرصيد</th><th>آخر دفعة</th><th>آخر شراء</th></tr></thead><tbody>' +
      r.rows.map(x => '<tr class="clickable" data-code="' + esc(x.code) + '">' +
        '<td>' + esc(x.name) + '<small class="hint" style="display:block">' + esc(x.code) + '</small></td>' +
        '<td class="num"><bdi dir="ltr">' + (x.balance == null ? 'غير متاح' : money(x.balance)) + '</bdi></td>' +
        '<td>' + (x.lastPay ? esc(x.lastPay) + (x.dPay != null ? ' <small class="hint">(' + x.dPay + ' يوم)</small>' : '') : '<span class="mut">مفيش</span>') + '</td>' +
        '<td>' + (x.lastBuy ? esc(x.lastBuy) + (x.dBuy != null ? ' <small class="hint">(' + x.dBuy + ' يوم)</small>' : '') : '<span class="mut">مفيش</span>') + '</td></tr>').join('') +
      '</tbody>';
    wrap.append(table); box.append(wrap);
    table.querySelectorAll('tr[data-code]').forEach(tr => tr.onclick = () => {
      if (root.openCustomer) root.openCustomer(tr.dataset.code);
    });
    return box;
  }
  function collectionsCard() {
    const d = D() || {};
    const pays = (d.payments || []).filter(p => p && p.date && isFinite(Number(p.amount)));
    const box = document.createElement('div'); box.className = 'card followup-card';
    if (!pays.length) {
      box.innerHTML = '<h2 style="margin:0">كشف التحصيل</h2><p class="hint">مفيش سداد مسجّل في النسخة دي.</p>';
      return box;
    }
    const byDay = new Map();
    for (const p of pays) byDay.set(p.date, (byDay.get(p.date) || 0) + Number(p.amount));
    const days = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    const byWeek = new Map();
    for (const [dt, amt] of byDay) {
      const t = Date.parse(dt + 'T00:00:00Z');
      if (!isFinite(t)) continue;
      const dow = new Date(t).getUTCDay();
      const wk = new Date(t - ((dow + 1) % 7) * 86400000).toISOString().slice(0, 10);
      byWeek.set(wk, (byWeek.get(wk) || 0) + amt);
    }
    const weeks = [...byWeek.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10);
    const total = pays.reduce((s, p) => s + Number(p.amount), 0);
    box.innerHTML = '<h2 style="margin:0">كشف التحصيل <span class="badge na">' + pays.length.toLocaleString('en-US') + ' سداد</span></h2>' +
      '<p class="hint" style="margin:4px 0 10px">إجمالي المحصّل في الفترة: <b><bdi dir="ltr">' + money(total) + '</bdi></b></p>' +
      '<div class="two">' +
      '<div><h3 style="font-size:14px;margin:0 0 6px">آخر 10 أسابيع</h3><div class="tblwrap"><table class="tbl"><thead><tr><th>أسبوع يبدأ</th><th>المحصّل</th></tr></thead><tbody>' +
      weeks.map(([w, a]) => '<tr><td>' + esc(w) + '</td><td class="num"><bdi dir="ltr">' + money(a) + '</bdi></td></tr>').join('') +
      '</tbody></table></div></div>' +
      '<div><h3 style="font-size:14px;margin:0 0 6px">آخر 10 أيام</h3><div class="tblwrap"><table class="tbl"><thead><tr><th>اليوم</th><th>المحصّل</th></tr></thead><tbody>' +
      days.slice(0, 10).map(([dt, a]) => '<tr><td>' + esc(dt) + '</td><td class="num"><bdi dir="ltr">' + money(a) + '</bdi></td></tr>').join('') +
      '</tbody></table></div></div></div>';
    return box;
  }
  function render(target) {
    if (!target) return;
    target.replaceChildren();
    if (!root.HSBI_HAS_DATA) return;
    const box = document.createElement('div');
    box.className = 'followups';
    box.append(
      card('متأخرون عن السداد', 'عليهم رصيد ومافيش دفعة في آخر 30 يوم', 'late', 'balance', 'desc'),
      card('وقفوا الشراء', 'آخر فاتورة ليهم من أكتر من 60 يوم', 'stopped', 'dBuy', 'desc'),
      card('ما اشتروش خالص', 'عليهم رصيد ومفيش لهم فاتورة مسجّلة', 'never', 'balance', 'desc'),
      card('أكبر 20 مديونية', 'أعلى 20 رصيد مستحق', 'top', 'balance', 'desc'),
      collectionsCard()
    );
    target.append(box);
  }
  root.HSBI_FOLLOWUPS = { render: render };
})(window);
