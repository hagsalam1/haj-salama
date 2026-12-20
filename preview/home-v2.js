/* الشكل الجديد للرئيسية: رأس واضح، ترحيب، أربع بطاقات مؤشرات، رسمان، وصول سريع،
   شريط تحديثات، وشريط تنقل سفلي. كل رقم من بيانات النسخة المحمّلة، ومفيش أي رقم ثابت. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const ICON = {
    home:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10.5V20h13v-9.5"/></svg>',
    reports:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    notes:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 8a6 6 0 1 1 12 0v5l2 3H4l2-3V8z"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>',
    ops:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h9l4 4v14H6z"/><path d="M9 9h7M9 13h7M9 17h4"/></svg>',
    more:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    sales:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.5 12h12L22 7H6"/></svg>',
    box:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3 3 7.5v9L12 21l9-4.5v-9L12 3z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/></svg>',
    receipt:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
    store:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 9h16v11H4z"/><path d="M3 9l2-5h14l2 5"/><path d="M9 20v-6h6v6"/></svg>',
    chart:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    tag:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 12 12 3h9v9l-9 9z"/><circle cx="16.5" cy="7.5" r="1.3"/></svg>',
    clock:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
    upload:'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/></svg>',
    user:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="3.4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
    cal:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    bell:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 8a6 6 0 1 1 12 0v5l2 3H4l2-3V8z"/></svg>'
  };
  const money = n => (n == null || !isFinite(n)) ? 'غير متاح' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = n => (n == null || !isFinite(n)) ? 'غير متاح' : Number(n).toLocaleString('en-US');
  const arDate = () => new Date().toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  function go(tab) {
    const b = document.querySelector('.classic-tabs [data-t="' + tab + '"]') || document.querySelector('#classicMore .srow[data-t="' + tab + '"]');
    if (b) { b.click(); return; }
    const t = document.getElementById('navToggle'); if (t) t.click();
  }

  function welcome() {
    const host = document.getElementById('t-home'); if (!host || $('#hvWelcome')) return;
    const strip = document.createElement('div'); strip.id = 'hvWelcome'; strip.className = 'hv-welcome';
    strip.innerHTML = '<div class="hv-who"><span class="hv-avatar">' + ICON.user + '</span><div><b>مرحباً بك</b><span id="hvRole">مدير النظام</span></div></div>' +
      '<div class="hv-date">' + ICON.cal + arDate() + '</div>';
    host.insertBefore(strip, host.firstChild);
  }

  const PERIODS = { all: 'كل الفترة', d30: 'آخر 30 يوم', d90: 'آخر 90 يوم', year: 'السنة الحالية' };
  let period = 'all';
  function bounds(D) {
    const end = (D.meta && D.meta.period_to) || (D.meta && D.meta.day) || '';
    if (period === 'all' || !end) return { from: '', to: end };
    const e = new Date(end + 'T00:00:00Z');
    if (period === 'year') return { from: end.slice(0, 4) + '-01-01', to: end };
    const days = period === 'd30' ? 30 : 90;
    return { from: new Date(e.getTime() - (days - 1) * 86400000).toISOString().slice(0, 10), to: end };
  }
  function inPeriod(D, v) {
    const b = bounds(D); const d = v && v.date;
    if (!d) return false;
    return (!b.from || d >= b.from) && (!b.to || d <= b.to);
  }
  function periodBar(D) {
    const host = document.getElementById('t-home'); if (!host || document.getElementById('hvPeriod')) return;
    const b = bounds(D);
    const bar = document.createElement('div'); bar.id = 'hvPeriod'; bar.className = 'hv-period';
    const label = document.createElement('span'); label.className = 'hv-period-label';
    label.textContent = 'الفترة: ' + PERIODS[period] + (b.from ? ' · من ' + b.from + ' إلى ' + b.to : (b.to ? ' · حتى ' + b.to : ''));
    const group = document.createElement('div'); group.className = 'hv-period-btns';
    for (const key of Object.keys(PERIODS)) {
      const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = PERIODS[key];
      if (key === period) btn.className = 'on';
      btn.addEventListener('click', () => { period = key; document.getElementById('hvPeriod').remove(); periodBar(D); kpis(D); });
      group.append(btn);
    }
    bar.append(label, group);
    const welcome = document.getElementById('hvWelcome');
    if (welcome && welcome.nextSibling) host.insertBefore(bar, welcome.nextSibling); else host.insertBefore(bar, host.firstChild);
  }

  /* بطاقات المؤشرات من عندنا: بنحسب الأرقام من البيانات وبنرسم العناصر بنفسنا،
     مش بنسابق لوحة المؤشرات القديمة على نفس العناصر. */
  function kpis(D) {
    const host = document.querySelector('#t-home .dash-kpis');
    if (!host) return;
    const rows = (D.invoices || []).filter(v => inPeriod(D, v));
    const sales = rows.reduce((n, v) => v.kind === 'sale' ? n + (Number(v.total) || 0) : v.kind === 'saleback' ? n - (Number(v.total) || 0) : n, 0);
    const buyers = new Set(rows.filter(v => v.kind === 'sale').map(v => String(v.customer_code)));
    const customers = buyers.size || (D.customers || []).length;
    const profit = (D.profitSource && isFinite(D.profitSource.totalProfit)) ? { v: D.profitSource.totalProfit, basis: 'على تكلفة الأصناف المسجّلة' }
      : (D.profit && isFinite(D.profit.net)) ? { v: D.profit.net, basis: 'على تكلفة الأصناف المسجّلة' }
      : { v: null, basis: 'محتاج تكلفة شراء مقروءة من الملف' };
    const cards = [
      { label: 'صافي الأرباح', value: money(profit.v), note: profit.basis },
      { label: 'إجمالي المبيعات', value: money(sales), note: PERIODS[period] },
      { label: 'إجمالي المشتريات', value: 'غير متاح', note: 'جهة الشراء لسه مش مقروءة من الموبايل' },
      { label: 'عدد العملاء', value: num(customers), note: period === 'all' ? 'كل الفترة' : 'عملاء اشتروا في الفترة' },
    ];
    host.classList.add('hv-kpis');
    const dec=document.getElementById('decisionPreview');
    if(dec && dec.parentNode===host.parentNode && (dec.compareDocumentPosition(host) & Node.DOCUMENT_POSITION_FOLLOWING)){
      host.parentNode.insertBefore(host, dec);
    }
    host.replaceChildren(...cards.map(c => {
      const el = document.createElement('div');
      el.className = 'hv-kpi';
      const lab = document.createElement('div'); lab.className = 'lab'; lab.textContent = c.label;
      const val = document.createElement('div'); val.className = 'val'; val.textContent = c.value;
      const sub = document.createElement('div'); sub.className = 'sub'; sub.textContent = c.note;
      el.append(lab, val, sub);
      return el;
    }));
  }

  function quick() {
    const host = document.getElementById('t-home'); if (!host || $('#hvQuick')) return;
    const box = document.createElement('section'); box.id = 'hvQuick'; box.className = 'hv-quick';
    box.innerHTML = '<div class="hv-quick-head"><h3>الوصول السريع</h3></div><div class="hv-tiles"></div>';
    const tiles = [
      ['المبيعات', 'sales', ICON.sales], ['المشتريات والموردين', 'invoices', ICON.box],
      ['كشف حساب عميل', 'customers', ICON.receipt], ['المخازن والأصناف', 'inventory', ICON.store],
      ['التقارير والتحليلات', 'reports', ICON.chart], ['الأسعار', 'prices', ICON.tag],
      ['الأعمار والمتابعة', 'ageing', ICON.clock], ['اقرأ نسخة', 'upload', ICON.upload],
    ];
    const grid = $('.hv-tiles', box);
    for (const [label, tab, icon, cls] of tiles) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hv-tile ' + cls;
      b.innerHTML = '<span class="hv-ic">' + icon + '</span><span class="hv-lb">' + label + '</span>';
      b.addEventListener('click', () => go(tab));
      grid.append(b);
    }
    const charts = document.querySelector('#t-home .charts');
    host.insertBefore(box, charts || null);
  }

  function updates(D) {
    const host = document.getElementById('t-home'); if (!host || $('#hvUpdates')) return;
    const at = (D.meta && (D.meta.generated || D.meta.day)) || '';
    const bar = document.createElement('div'); bar.id = 'hvUpdates'; bar.className = 'hv-updates';
    bar.innerHTML = ICON.bell + '<b>آخر التحديثات</b><span class="hv-up-text">' +
      (at ? 'تم التحديث في ' + String(at).replace('T', ' ').slice(0, 16) : 'لسه مفيش نسخة محمّلة') +
      ' · ' + num((D.invoices || []).length) + ' فاتورة في الملف</span>' +
      '<button type="button" class="hv-more">عرض التفاصيل</button>';
    const b = $('.hv-more', bar); if (b) b.addEventListener('click', () => go('reports'));
    host.append(bar);
  }

  function bottomNav() {
    if (document.getElementById('hvBottom')) return;
    const nav = document.createElement('nav'); nav.id = 'hvBottom'; nav.className = 'hv-bottom';
    const items = [['الرئيسية', 'home', ICON.home], ['التقارير', 'reports', ICON.reports], ['الإشعارات', 'notes', ICON.notes], ['العمليات', 'sales', ICON.ops], ['المزيد', 'more', ICON.more]];
    for (const [label, tab, icon] of items) {
      const b = document.createElement('button'); b.type = 'button';
      b.innerHTML = '<span>' + icon + '</span><i>' + label + '</i>';
      b.addEventListener('click', () => { if (tab === 'more') { const t = document.getElementById('navToggle'); if (t) t.click(); } else go(tab); });
      nav.append(b);
    }
    document.body.append(nav);
    document.body.classList.add('hv-has-bottom');
  }

  function render(D) {
    if (!D) return;
    welcome(); periodBar(D); kpis(D); quick(); updates(D); bottomNav();
    [600, 1600].forEach(t=>setTimeout(()=>{try{kpis(D);}catch(e){}}, t));
  }

  const api = { render };
  /* التطبيق بيرسم الرئيسية بعدنا، فبنعيد التركيب بعد كل فتح للرئيسية أو تحميل بيانات. */
  function repaint(D){
    try{ welcome(); periodBar(D); kpis(D); quick(); updates(D); bottomNav(); }catch(e){}
  }
  document.addEventListener('click', function(e){
    const t=e.target && e.target.closest && e.target.closest('[data-t="home"]');
    if(t && window.HSBI_GET_DATA){ setTimeout(()=>{try{repaint(window.HSBI_GET_DATA());}catch(err){}}, 350); }
  }, true);
  /* لوحة المؤشرات بترسم بعدنا، فبنعيد التسميات بعد لحظة عشان الأرقام تظهر فوق البطاقات. */

  window.HSBI_HOME_V2 = api;
  document.addEventListener('hsbi:data', e => render(e.detail));
  if (window.HSBI_HAS_DATA && window.HSBI_GET_DATA) { try { render(window.HSBI_GET_DATA()); } catch (err) { } }
  document.addEventListener('DOMContentLoaded', () => { if (window.HSBI_HAS_DATA && window.HSBI_GET_DATA) { try { render(window.HSBI_GET_DATA()); } catch (err) { } } });
})();
