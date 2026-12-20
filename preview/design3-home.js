/* Design #3 Mobile-First Brand Shell Enhancer for Haj Salama Frozen Goods.
   Non-destructive: injects the hero banner, Quick Access grid, and fixed bottom nav bar
   wired directly to the REAL existing tabs and department drawer. Zero fake numbers. */
(function () {
  'use strict';

  function openTarget(tabName, extraId) {
    if (extraId) {
      const exBtn = document.querySelector('#moreAnalyticsNav [data-extra="' + extraId + '"]');
      if (exBtn) { exBtn.click(); return; }
    }
    if (tabName) {
      const realTab = document.querySelector('.classic-tabs [data-t="' + tabName + '"], #classicMore .srow[data-t="' + tabName + '"]');
      if (realTab) { realTab.click(); return; }
    }
    const tg = document.getElementById('navToggle');
    if (tg) tg.click();
  }

  function injectHeroAndQuickAccess() {
    const host = document.querySelector('#panel-overview, .overview-panel, main .wrap, main') || document.body;
    if (!host || document.getElementById('d3HeroBanner')) return;

    const hero = document.createElement('section');
    hero.id = 'd3HeroBanner';
    hero.className = 'd3-hero-banner';

    const content = document.createElement('div');
    content.className = 'd3-hero-content';
    const h = document.createElement('h1');
    h.className = 'd3-hero-title';
    h.textContent = 'منصة الحاج سلامة';
    const pill = document.createElement('span');
    pill.className = 'd3-hero-pill';
    pill.textContent = 'للمجمدات';
    const sub = document.createElement('p');
    sub.className = 'd3-hero-sub';
    sub.textContent = 'متابعة .. إدارة .. نجاح أكبر';
    content.append(h, pill, sub);

    const logoWrap = document.createElement('div');
    logoWrap.className = 'd3-hero-logo';
    const img = document.createElement('img');
    img.src = 'logo.jpg';
    img.alt = 'شعار منصة الحاج سلامة للمجمدات';
    img.onerror = function () { logoWrap.style.display = 'none'; };
    logoWrap.append(img);

    hero.append(content, logoWrap);

    const tiles = [
      { label: 'المبيعات والفواتير', ico: '🛒', cls: 'd3-blue', fn: () => openTarget('sales') },
      { label: 'المشتريات والموردون', ico: '📦', cls: 'd3-orange', fn: () => openTarget(null, 'purchases') },
      { label: 'قوائم الأسعار', ico: '🏷️', cls: 'd3-cyan', fn: () => openTarget(null, 'price-lists') },
      { label: 'كشف حساب العميل', ico: '📄', cls: 'd3-green', fn: () => openTarget('customers') },
      { label: 'المخازن والأصناف', ico: '🏬', cls: 'd3-navy', fn: () => openTarget('inventory') },
      { label: 'الخزنة والبنوك', ico: '🏦', cls: 'd3-green', fn: () => openTarget(null, 'cash') },
      { label: 'المراجعة والقرار', ico: '📊', cls: 'd3-purple', fn: () => openTarget(null, 'smart-hub') },
      { label: 'النسخ والإعدادات', ico: '⚙️', cls: 'd3-purple', fn: () => openTarget('upload') }
    ];

    const grid = document.createElement('nav');
    grid.id = 'd3QuickGrid';
    grid.className = 'd3-quick-grid';
    grid.setAttribute('aria-label', 'الوصول السريع');
    tiles.forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'd3-tile ' + t.cls;
      const bar = document.createElement('span');
      bar.className = 'd3-tile-bar';
      bar.textContent = t.ico;
      const txt = document.createElement('span');
      txt.textContent = t.label;
      b.append(bar, txt);
      b.onclick = t.fn;
      grid.append(b);
    });

    host.prepend(grid);
    host.prepend(hero);
  }

  function injectBottomNav() {
    if (document.getElementById('d3BottomNav')) return;
    const nav = document.createElement('nav');
    nav.id = 'd3BottomNav';
    nav.className = 'd3-bottom-nav';
    nav.setAttribute('aria-label', 'التنقل السفلي');

    const items = [
      { id: 'home', label: 'الرئيسية', ico: '🏠', fn: () => openTarget('overview') },
      { id: 'sales', label: 'المبيعات', ico: '📈', fn: () => openTarget('sales') },
      { id: 'prices', label: 'الأسعار', ico: '🏷️', fn: () => openTarget(null, 'price-lists') },
      { id: 'reports', label: 'التقارير', ico: '📊', fn: () => openTarget(null, 'smart-hub') },
      { id: 'more', label: 'المزيد', ico: '☰', fn: () => openTarget(null, null) }
    ];

    const buttons = [];
    items.forEach((it, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'd3-bnav-btn' + (idx === 0 ? ' on' : '');
      const ico = document.createElement('span');
      ico.className = 'ico';
      ico.textContent = it.ico;
      const lbl = document.createElement('span');
      lbl.textContent = it.label;
      b.append(ico, lbl);
      b.onclick = () => {
        buttons.forEach(x => x.classList.toggle('on', x === b));
        it.fn();
      };
      buttons.push(b);
      nav.append(b);
    });
    document.body.append(nav);
  }

  function init() {
    injectHeroAndQuickAccess();
    injectBottomNav();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
