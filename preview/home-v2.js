/* طبقة تصميم فوق المنصة القديمة: نفس الشاشات ونفس الترتيب، بس ألوان ومعنى وخط أوضح وحركة خفيفة.
   مفيش أي بلوك جديد ومفيش نقل لأي حاجة. */
(function () {
  'use strict';
  const S = (p, w) => '<svg viewBox="0 0 24 24" width="' + (w || 20) + '" height="' + (w || 20) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  const ICON = {
    profit: S('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', 20),
    sales: S('<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.5 12h12L22 7H6"/>', 20),
    buy: S('<path d="M12 3 3 7.5v9L12 21l9-4.5v-9L12 3z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>', 20),
    people: S('<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M17.5 20a6.5 6.5 0 0 0-2-4.6"/>', 20),
    cash: S('<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14h2"/>', 20),
    stock: S('<path d="M4 9h16v11H4z"/><path d="M3 9l2-5h14l2 5"/><path d="M9 20v-6h6v6"/>', 20),
    age: S('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>', 20),
    file: S('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>', 20)
  };
  const FAM = {
    green: { cls: 'hv-f-green', icon: ICON.profit },
    blue: { cls: 'hv-f-blue', icon: ICON.sales },
    orange: { cls: 'hv-f-orange', icon: ICON.buy },
    purple: { cls: 'hv-f-purple', icon: ICON.people },
    teal: { cls: 'hv-f-teal', icon: ICON.cash },
    amber: { cls: 'hv-f-amber', icon: ICON.stock },
    red: { cls: 'hv-f-red', icon: ICON.age },
    slate: { cls: 'hv-f-slate', icon: ICON.file }
  };
  const pick = label => {
    const t = String(label || '');
    if (/ربح|أرباح|هامش/.test(t)) return 'green';
    if (/مبيع|البيع|إيراد|فواتير/.test(t)) return 'blue';
    if (/مشتر|مورد|شراء|حد الأدنى/.test(t)) return 'orange';
    if (/عميل|عملاء|أرصدة/.test(t)) return 'purple';
    if (/تحصيل|خزينة|مدفوع/.test(t)) return 'teal';
    if (/مخزون/.test(t)) return 'amber';
    if (/أعمار|ديون|متأخر/.test(t)) return 'red';
    return 'slate';
  };

  function paintKpis() {
    const cards = document.querySelectorAll('#t-home .dash-kpis .kpi');
    cards.forEach(function (card, i) {
      const lab = card.querySelector('.lab');
      const key = pick(lab ? lab.textContent : '');
      const fam = FAM[key];
      Object.keys(FAM).forEach(function (k) { card.classList.remove(FAM[k].cls); });
      card.classList.add('hv-kpi', fam.cls);
      card.dataset.hv = key;
      let ic = card.querySelector('.hv-ic');
      if (!ic) {
        ic = document.createElement('span'); ic.className = 'hv-ic';
        card.insertBefore(ic, card.firstChild);
      }
      ic.innerHTML = fam.icon;
      card.style.animationDelay = (i * 35) + 'ms';
    });
  }

  function paintCharts() {
    if (!window.Chart || !Chart.getChart) return;
    const cv = document.getElementById('salesChart');
    if (cv) {
      const ch = Chart.getChart(cv);
      if (ch && ch.data && ch.data.datasets) {
        const d = ch.data.datasets[0];
        if (d) {
          d.borderColor = '#1f7ef0';
          d.backgroundColor = 'rgba(31,126,240,.14)';
          d.pointBackgroundColor = '#1f7ef0';
          d.pointRadius = 2.5;
          d.borderWidth = 2.6;
          d.fill = true;
          d.tension = .32;
          try { ch.update('none'); } catch (e) { }
        }
      }
    }
    const cv2 = document.getElementById('itemsChart');
    if (cv2) {
      const ch2 = Chart.getChart(cv2);
      if (ch2 && ch2.data && ch2.data.datasets) {
        const cols = ['#1f7ef0', '#12a15c', '#f59300', '#7d4bf0', '#12b0b0', '#e0a020', '#41586f'];
        const ds = ch2.data.datasets[0];
        if (ds) {
          ds.backgroundColor = (ch2.data.labels || []).map((_, i) => cols[i % cols.length]);
          ds.borderRadius = 6;
          try { ch2.update('none'); } catch (e) { }
        }
      }
    }
  }

  function apply() {
    try { paintKpis(); } catch (e) { }
    try { paintCharts(); } catch (e) { }
  }

  window.HSBI_HOME_V2 = { render: function () { apply(); } };
  ['hsbi:data', 'DOMContentLoaded'].forEach(function (ev) {
    document.addEventListener(ev, function () { setTimeout(apply, 400); setTimeout(apply, 1400); setTimeout(apply, 3000); });
  });
  document.addEventListener('click', function (e) {
    const t = e.target && e.target.closest && e.target.closest('[data-t="home"]');
    if (t) { setTimeout(apply, 500); setTimeout(apply, 1800); }
  }, true);
  apply();
})();
