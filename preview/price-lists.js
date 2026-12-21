/* إدارة قوائم الأسعار — محلية بالكامل على الجهاز (localStorage)، لا تكتب في Firestore.
   1) قائمة أسعار البيع: تتحدث من فواتير البيع (آخر سعر بيع فعلي + آخر سعر شراء + المتوسط + الهامش)،
      وتعلّم «محتاج مراجعة» مع السعر المقترح = آخر سعر شراء × (1 + الهامش المعتاد)،
      وزرار «حدّث من الفواتير» يعرض قبل/بعد ولا يحفظ إلا بعد موافقة المستخدم.
      صنف بلا سعر شراء يظهر «غير مسعّر» (ممنوع 0.00) ولا يُحسب له هامش، مع تحذير عند اختلاف الوحدة.
   2) قائمة أسعار المشتريات: من فواتير الشراء (آخر سعر شراء + المتوسط).
   3) تعديل القائمة للمندوب: يختار الأصناف، يرتبها، يقسمها مجموعات (مجمدات/لحوم/أخرى)،
      ويضيف صنفًا غير موجود بالفواتير — يُحفظ على جهازه فقط ولا يكتب على أسعار الشركة.
   4) إشعار الشراء للمدير عند ارتفاع أسعار الشراء + زرار «قائمة للمندوبين».
   5) كل مطبوع يحمل اللوجو + اسم الشركة + الأرقام الثلاثة في الهيدر والفوتر. */
(function (root) {
  'use strict';
  if (!root.HSBI_AREAS) return;

  const COMPANY_KEY = 'hsbi_company_price_lists_v2';
  const REP_KEY = 'hsbi_rep_custom_list_v1';
  const PHONES = ['01023920209', '01016856549', '01065561150'];
  const PHONES_LINE = PHONES.join(' · ');
  const DEFAULT_MARGIN_PCT = 15; // قابل للتعديل من المستخدم

  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const fmtMoney = (v) => {
    if (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) || Number(v) <= 0) return 'غير مسعّر';
    return window.HSBI_FMT_MONEY ? window.HSBI_FMT_MONEY(v) : String(Number(v));
  };
  const fmtSigned = (v) => {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    return window.HSBI_FMT_MONEY ? window.HSBI_FMT_MONEY(v) : String(Number(v));
  };
  const fmtPct = (v) => {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    return Number(v).toFixed(1) + '%';
  };
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const nowStamp = () => new Date().toLocaleString('ar-EG', { hour12: true });
  const isRep = () => typeof root.repRestricted === 'function' ? !!root.repRestricted() : false;

  function el(tag, text, cls) {
    const n = document.createElement(tag);
    if (text !== null && text !== undefined) n.textContent = String(text);
    if (cls) n.className = cls;
    return n;
  }

  function btn(text, onClick, cls) {
    const b = el('button', text, 'btn ' + (cls || 'ghost'));
    b.type = 'button';
    b.onclick = onClick;
    return b;
  }

  function makeTable(headers, rows, numericCols) {
    const wrap = el('div', null, 'pl-table-wrap');
    const t = el('table', null, 'pl-table');
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    headers.forEach((h, i) => {
      hr.append(el('th', h, numericCols && numericCols.includes(i) ? 'num' : ''));
    });
    thead.append(hr);
    const tbody = document.createElement('tbody');
    rows.forEach((r) => {
      const tr = document.createElement('tr');
      r.forEach((cell, i) => {
        const td = el('td', null, numericCols && numericCols.includes(i) ? 'num' : '');
        if (cell && typeof cell === 'object' && cell.nodeType) td.append(cell);
        else td.textContent = cell === null || cell === undefined ? '' : String(cell);
        tr.append(td);
      });
      tbody.append(tr);
    });
    t.append(thead, tbody);
    wrap.append(t);
    return wrap;
  }

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) {}
    return fallback;
  }

  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function loadCompany() {
    return loadJSON(COMPANY_KEY, {
      version: 1,
      usualMarginPct: DEFAULT_MARGIN_PCT,
      updatedAt: todayISO(),
      sales: {},       // code -> { code, name, unit, lastSale, avgSale, minSale, maxSale, unitMismatch, lastDate }
      purchases: {},   // code -> { code, name, unit, lastBuy, avgBuy, prevBuy, lastDate, supplier }
      priceAlerts: [], // [{ code, name, oldBuy, newBuy, date }]
      history: []      // audit log
    });
  }

  function loadRepList() {
    return loadJSON(REP_KEY, {
      updatedAt: todayISO(),
      items: [] // [{ code, name, unit, group, price, custom: true/false, notes }]
    });
  }

  /**
   * Compute live candidates directly from real dataset D (sale invoices + item recorded cost/purchase rows).
   * Pure function — never mutates company state.
   */
  function computeFromInvoices(D, prevPurchases) {
    const itemsByCode = new Map();
    for (const it of (D && D.items) || []) {
      const c = String(it.code || '').trim();
      if (c) itemsByCode.set(c, it);
    }

    const salesAgg = new Map();
    for (const inv of (D && D.invoices) || []) {
      if (inv.kind !== 'sale' || !inv.date) continue;
      for (const l of inv.lines || []) {
        const code = String(l.item_code || '').trim();
        const price = Number(l.price);
        if (!code || !Number.isFinite(price) || price <= 0) continue;
        let a = salesAgg.get(code);
        if (!a) {
          const it = itemsByCode.get(code) || {};
          a = {
            code,
            name: String(l.item_name || it.name || code).trim(),
            unit: String(l.unit || it.unit || 'وحدة').trim(),
            lastSale: price,
            lastDate: inv.date,
            sum: 0,
            count: 0,
            minSale: price,
            maxSale: price,
            units: new Set()
          };
          salesAgg.set(code, a);
        }
        a.sum += price;
        a.count += 1;
        a.minSale = Math.min(a.minSale, price);
        a.maxSale = Math.max(a.maxSale, price);
        if (l.unit) a.units.add(String(l.unit).trim());
        if (inv.date >= a.lastDate) {
          a.lastDate = inv.date;
          a.lastSale = price;
        }
      }
    }

    // Build sales map
    const sales = {};
    for (const [code, a] of salesAgg.entries()) {
      // Flag unit mismatch if multiple distinct units OR >2x price jump between min and max
      const unitMismatch = (a.units.size > 1) || (a.minSale > 0 && a.maxSale >= a.minSale * 2);
      sales[code] = {
        code,
        name: a.name,
        unit: a.unit,
        lastSale: round2(a.lastSale),
        avgSale: round2(a.sum / a.count),
        minSale: round2(a.minSale),
        maxSale: round2(a.maxSale),
        unitMismatch,
        lastDate: a.lastDate
      };
    }

    // Also include master items that had no sales yet
    for (const [code, it] of itemsByCode.entries()) {
      if (!sales[code]) {
        sales[code] = {
          code,
          name: String(it.name || code).trim(),
          unit: String(it.unit || 'وحدة').trim(),
          lastSale: null,
          avgSale: null,
          minSale: null,
          maxSale: null,
          unitMismatch: false,
          lastDate: ''
        };
      }
    }

    // Build purchase map from actual buy-line records if present, otherwise item recorded purchase cost (never 0 or fake)
    const purchases = {};
    const buyAgg = new Map();
    const buySources = (D && Array.isArray(D.buy_lines) ? D.buy_lines : []);
    for (const bl of buySources) {
      const code = String(bl.item_code || '').trim();
      const price = Number(bl.price);
      if (!code || !Number.isFinite(price) || price <= 0) continue;
      let a = buyAgg.get(code);
      if (!a) {
        const it = itemsByCode.get(code) || {};
        a = { code, name: String(bl.item_name || it.name || code).trim(), unit: String(bl.unit || it.unit || 'وحدة').trim(), lastBuy: price, lastDate: bl.date || '', sum: 0, count: 0, supplier: bl.supplier_name || '' };
        buyAgg.set(code, a);
      }
      /* المتوسط مرجّح بالكمية: سطر بكمية كبيرة بيأثر أكتر من سطر بكمية صغيرة. */
      var _q = Number(bl.qty != null ? bl.qty : (bl.qty_base != null ? bl.qty_base : 0));
      if (!isFinite(_q) || _q <= 0) _q = 1;
      a.wsum = (a.wsum || 0) + price * _q;
      a.wqty = (a.wqty || 0) + _q;
      a.sum += price;
      a.count += 1;
      if ((bl.date || '') >= a.lastDate) {
        a.lastDate = bl.date || '';
        a.lastBuy = price;
        if (bl.supplier_name) a.supplier = bl.supplier_name;
      }
    }

    const alerts = [];
    for (const [code, it] of itemsByCode.entries()) {
      const prev = prevPurchases && prevPurchases[code] ? prevPurchases[code] : null;
      const ba = buyAgg.get(code);
      const packRow = (D && D.ext && Array.isArray(D.ext.item_packing)) ? D.ext.item_packing.find(x => String(x.code) === code) : null;
      const recCost = (packRow && packRow.unit1_buy > 0)
        ? round2(packRow.unit1_buy)
        : ((it.cost !== null && it.cost !== undefined && it.cost !== '' && Number(it.cost) > 0) ? round2(it.cost) : null);
      const lastBuy = ba ? round2(ba.lastBuy) : recCost;
      const avgBuy = ba ? (ba.wqty > 0 ? round2(ba.wsum / ba.wqty) : round2(ba.sum / ba.count)) : recCost;
      purchases[code] = {
        code,
        name: String(it.name || code).trim(),
        unit: String((packRow && packRow.unit1) || it.unit || 'وحدة').trim() + (packRow && packRow.has_packing ? ' (' + packRow.unit2 + '×' + packRow.pack_factor + ')' : ''),
        lastBuy,
        avgBuy,
        prevBuy: prev && prev.lastBuy > 0 ? prev.lastBuy : null,
        lastDate: (ba && ba.lastDate) || todayISO(),
        supplier: (ba && ba.supplier) || String(it.supplier || '').trim()
      };
      if (prev && prev.lastBuy > 0 && lastBuy !== null && lastBuy > prev.lastBuy + 0.01) {
        alerts.push({
          code,
          name: purchases[code].name,
          oldBuy: prev.lastBuy,
          newBuy: lastBuy,
          date: purchases[code].lastDate
        });
      }
    }

    return { sales, purchases, alerts };
  }

  function evaluateRow(saleRow, buyRow, usualMarginPct) {
    const lastSale = saleRow && saleRow.lastSale > 0 ? saleRow.lastSale : null;
    const avgSale = saleRow && saleRow.avgSale > 0 ? saleRow.avgSale : null;
    const lastBuy = buyRow && buyRow.lastBuy > 0 ? buyRow.lastBuy : null;
    const avgBuy = buyRow && buyRow.avgBuy > 0 ? buyRow.avgBuy : null;
    const unitMismatch = !!(saleRow && saleRow.unitMismatch);

    // Strictly skip margin calculation if no purchase price OR unit mismatch
    let margin = null;
    let marginPct = null;
    let needsReview = false;
    let suggested = null;
    let warning = '';

    if (lastBuy === null) {
      warning = 'غير مسعّر (بلا سعر شراء)';
    } else if (unitMismatch) {
      warning = 'تحذير: اختلاف وحدة محتمل — لم يُحسب هامش';
    } else {
      suggested = round2(lastBuy * (1 + usualMarginPct / 100));
      if (lastSale !== null) {
        margin = round2(lastSale - lastBuy);
        marginPct = (margin / lastSale) * 100;
        if (suggested > lastSale + 0.01) {
          needsReview = true;
          warning = 'محتاج مراجعة';
        }
      } else {
        needsReview = true;
        warning = 'بلا سعر بيع — مقترح من الشراء';
      }
    }

    return { lastSale, avgSale, lastBuy, avgBuy, unitMismatch, margin, marginPct, needsReview, suggested, warning };
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>\"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '\"':'&quot;', "'":'&#39;' }[ch]));
  }

  function openBrandedPrint(title, subtitle, groupsOrRows, isGrouped) {
    const w = window.open('', '_blank', 'width=920,height=720');
    if (!w) {
      alert('المتصفح منع فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة ثم حاول مرة أخرى.');
      return;
    }
    const logoUrl = new URL('logo.jpg', document.baseURI).href;
    const doc = w.document;
    doc.open();
    doc.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + escapeHTML(title) + '</title><style>');
    doc.write('@page{size:A4 portrait;margin:12mm 10mm 16mm 10mm;}');
    doc.write('body{font-family:Tahoma,Arial,sans-serif;color:#0f172a;margin:0;padding:0;direction:rtl;}');
    doc.write('.hdr{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #0b2545;padding-bottom:8px;margin-bottom:10px;}');
    doc.write('.brand{display:flex;align-items:center;gap:10px;}');
    doc.write('.brand img{width:54px;height:54px;border-radius:50%;object-fit:cover;border:2px solid #0b2545;}');
    doc.write('.brand h1{margin:0;font-size:18px;color:#0b2545;}');
    doc.write('.brand p{margin:2px 0 0;font-size:12px;color:#0d6efd;font-weight:bold;}');
    doc.write('.phones{font-size:12px;color:#0b2545;font-weight:bold;text-align:left;direction:ltr;line-height:1.5;}');
    doc.write('.grp{background:#e0f2fe;color:#0b2545;padding:5px 8px;font-weight:bold;font-size:12px;margin:10px 0 4px;border-right:4px solid #0d6efd;}');
    doc.write('table{width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:6px;}');
    doc.write('th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:right;}');
    doc.write('th{background:#0b2545;color:#fff;}');
    doc.write('tbody tr:nth-child(even){background:#f8fafc;}');
    doc.write('.num{text-align:left;direction:ltr;font-variant-numeric:tabular-nums;}');
    doc.write('.ftr{margin-top:14px;border-top:2px solid #0b2545;padding-top:6px;display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#0b2545;font-weight:bold;}');
    doc.write('.no-print{margin-top:14px;display:flex;gap:8px;}');
    doc.write('@media print{.no-print{display:none !important;}}');
    doc.write('</style></head><body>');
    doc.write('<div class="hdr"><div class="brand"><img src="' + escapeHTML(logoUrl) + '" onerror="this.style.display=\'none\'"><div><h1>منصة الحاج سلامة للمجمدات</h1><p>' + escapeHTML(title) + (subtitle ? ' — ' + escapeHTML(subtitle) : '') + '</p></div></div>');
    doc.write('<div class="phones">' + PHONES.map(escapeHTML).join('<br>') + '</div></div>');

    const renderTbl = (rows) => {
      doc.write('<table><thead><tr><th>#</th><th>الكود</th><th>الصنف</th><th>الوحدة</th><th>السعر</th><th>ملاحظات</th></tr></thead><tbody>');
      rows.forEach((r, i) => {
        const pTxt = r.price !== null && r.price !== undefined && Number(r.price) > 0 ? fmtMoney(r.price) : 'غير مسعّر';
        doc.write('<tr><td>' + (i + 1) + '</td><td>' + escapeHTML(r.code) + '</td><td>' + escapeHTML(r.name) + '</td><td>' + escapeHTML(r.unit) + '</td><td class="num">' + escapeHTML(pTxt) + '</td><td>' + escapeHTML(r.notes) + '</td></tr>');
      });
      doc.write('</tbody></table>');
    };

    if (isGrouped) {
      for (const [grp, rows] of Object.entries(groupsOrRows)) {
        doc.write('<div class="grp">' + escapeHTML(grp) + ' (' + rows.length + ')</div>');
        renderTbl(rows);
      }
    } else {
      renderTbl(groupsOrRows);
    }

    doc.write('<div class="ftr"><span>منصة الحاج سلامة للمجمدات — ' + todayISO() + '</span><span style="direction:ltr;">' + PHONES_LINE + '</span></div>');
    doc.write('<div class="no-print"><button onclick="window.print()" style="padding:10px 20px;background:#0b2545;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:14px;">طباعة / حفظ PDF</button><button onclick="window.close()" style="padding:10px 20px;background:#e2e8f0;color:#0f172a;border:none;border-radius:8px;cursor:pointer;font-size:14px;">إغلاق</button></div>');
    doc.write('</body></html>');
    doc.close();
  }

  root.HSBI_PRICE_LISTS = {
    PHONES,
    computeFromInvoices,
    evaluateRow,
    fmtMoney,
    loadCompany,
    loadRepList,
    version: '2.0.0-local-only'
  };

  root.HSBI_AREAS.add('price-lists', 'إدارة قوائم الأسعار', 'قوائم أسعار بيع وشراء محلية على الجهاز (مش في Firestore) تتحدث من الفواتير بعد الموافقة، وتخصيص محلي للمندوب، وإشعار شراء للمدير.', function (target, D, A) {
    let st = loadCompany();
    let repSt = loadRepList();
    const repMode = isRep();

    // Seed once if empty (without touching Firestore)
    if (!Object.keys(st.sales).length && !Object.keys(st.purchases).length) {
      const init = computeFromInvoices(D, {});
      st.sales = init.sales;
      st.purchases = init.purchases;
      st.updatedAt = todayISO();
      saveJSON(COMPANY_KEY, st);
    }

    let activeTab = 'sales';
    let searchQ = '';
    let filterMode = 'all';

    const shell = el('div', null, 'pl-shell');
    const tabBar = el('div', null, 'pl-tabs');
    const body = el('div', null, 'pl-body');
    shell.append(tabBar, body);
    target.append(shell);

    function renderTabs() {
      tabBar.replaceChildren();
      const defs = [
        { id: 'sales', label: 'قائمة أسعار البيع' },
        { id: 'purchases', label: 'قائمة أسعار المشتريات' },
        { id: 'rep', label: 'تعديل القائمة (للمندوب)' },
        ...(repMode ? [] : [{ id: 'alerts', label: 'إشعار الشراء (' + (st.priceAlerts.length || 0) + ')' }])
      ];
      defs.forEach((d) => {
        const b = btn(d.label, () => { activeTab = d.id; render(); }, activeTab === d.id ? 'primary' : 'ghost');
        b.classList.add('pl-tab-btn');
        tabBar.append(b);
      });
    }

    function renderSalesTab() {
      const card = A.block(body, 'قائمة أسعار البيع (محلية على الجهاز)',
        'تتحدث من فواتير البيع الفعلية. سعر الصنف = آخر سعر بيع فعلي. صنف بلا سعر شراء يظهر «غير مسعّر» (ممنوع 0.00) ولا يُحسب له هامش.');

      // Margin control + update button
      const ctrl = el('div', null, 'pl-toolbar');
      const sIn = el('input'); sIn.type = 'search'; sIn.placeholder = 'ابحث بالاسم أو الكود...'; sIn.value = searchQ;
      const mIn = el('input'); mIn.type = 'number'; mIn.min = '0'; mIn.max = '200'; mIn.step = '0.5'; mIn.value = String(st.usualMarginPct);
      mIn.title = 'الهامش المعتاد %';
      mIn.setAttribute('aria-label', 'الهامش المعتاد %');
      const fSel = el('select');
      [['all', 'الكل'], ['review', 'محتاج مراجعة فقط'], ['unpriced', 'غير مسعّر (بلا شراء)'], ['mismatch', 'تحذير اختلاف وحدة']].forEach(([v, l]) => {
        const o = el('option', l); o.value = v; if (filterMode === v) o.selected = true; fSel.append(o);
      });
      ctrl.append(sIn, mIn, fSel);
      card.append(el('p', 'الهامش المعتاد (قابل للتعديل): ' + st.usualMarginPct + '% · آخر تحديث: ' + st.updatedAt, 'hint'));
      card.append(ctrl);

      const previewZone = el('div');
      const ops = el('div', null, 'pl-actions');
      ops.append(
        btn('حدّث من الفواتير', () => {
          previewZone.replaceChildren();
          const live = computeFromInvoices(D, st.purchases);
          const diffs = [];
          for (const [code, s] of Object.entries(live.sales)) {
            const oldS = st.sales[code];
            const oldP = oldS ? oldS.lastSale : null;
            const newP = s.lastSale;
            if (oldP !== newP) {
              diffs.push({ code, name: s.name, oldP, newP });
            }
          }
          for (const [code, b] of Object.entries(live.purchases)) {
            const oldB = st.purchases[code];
            const oldP = oldB ? oldB.lastBuy : null;
            if (oldP !== b.lastBuy) {
              diffs.push({ code, name: b.name + ' (شراء)', oldP, newP: b.lastBuy });
            }
          }
          const box = el('div', null, 'pl-modal-box');
          box.append(el('h4', 'معاينة التغييرات قبل الحفظ (' + diffs.length + ' تغيير)'));
          if (live.alerts.length) {
            box.append(el('p', 'شراء جديد — ' + live.alerts.length + ' صنف سعره زاد!', 'note warn'));
          }
          if (!diffs.length) {
            box.append(el('p', 'كل الأسعار مطابقة لآخر الفواتير بالفعل — لا توجد تغييرات لحفظها.', 'note ok'));
            previewZone.append(box);
            return;
          }
          box.append(makeTable(
            ['الكود', 'الصنف', 'قبل', 'بعد'],
            diffs.slice(0, 100).map(d => [d.code, d.name, fmtMoney(d.oldP), fmtMoney(d.newP)]),
            [2, 3]
          ));
          const pOps = el('div', null, 'pl-actions');
          pOps.append(
            btn('موافقة وحفظ التحديث', () => {
              st.sales = live.sales;
              st.purchases = live.purchases;
              if (live.alerts.length) st.priceAlerts = live.alerts.concat(st.priceAlerts).slice(0, 200);
              st.version += 1;
              st.updatedAt = todayISO();
              st.history.unshift({ ts: nowStamp(), action: 'تحديث من الفواتير', count: diffs.length });
              saveJSON(COMPANY_KEY, st);
              previewZone.replaceChildren();
              render();
            }, 'primary'),
            btn('إلغاء (بدون حفظ)', () => previewZone.replaceChildren(), 'ghost')
          );
          box.append(pOps);
          previewZone.append(box);
        }, 'primary'),
        btn('تطبيق الهامش', () => {
          const mv = Number(mIn.value);
          if (!Number.isFinite(mv) || mv < 0 || mv > 200) { alert('أدخل نسبة هامش صالحة.'); return; }
          st.usualMarginPct = mv;
          saveJSON(COMPANY_KEY, st);
          renderSalesBody();
        }, 'ghost'),
        btn('قائمة للمندوبين (طباعة / PDF)', () => {
          const rows = Object.values(st.sales)
            .filter(s => s.lastSale > 0)
            .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'))
            .map(s => ({ code: s.code, name: s.name, unit: s.unit, price: s.lastSale, notes: '' }));
          openBrandedPrint('قائمة أسعار البيع للمندوبين', 'إصدار v' + st.version + ' · ' + todayISO(), rows, false);
        }, 'ghost')
      );
      card.append(ops, previewZone);

      const listZone = el('div');
      card.append(listZone);

      function renderSalesBody() {
        listZone.replaceChildren();
        const q = sIn.value.trim().toLowerCase();
        const fm = fSel.value;
        const all = Object.values(st.sales).map(s => {
          const b = st.purchases[s.code] || null;
          const ev = evaluateRow(s, b, st.usualMarginPct);
          return { s, b, ev };
        }).filter(({ s, ev }) => {
          if (q && !(String(s.name).toLowerCase().includes(q) || String(s.code).toLowerCase().includes(q))) return false;
          if (fm === 'review') return ev.needsReview;
          if (fm === 'unpriced') return ev.lastBuy === null;
          if (fm === 'mismatch') return ev.unitMismatch;
          return true;
        }).sort((a, b) => (b.ev.needsReview - a.ev.needsReview) || String(a.s.name).localeCompare(String(b.s.name), 'ar'));

        const reviewCount = all.filter(x => x.ev.needsReview).length;
        const unpricedCount = all.filter(x => x.ev.lastBuy === null).length;
        const mismatchCount = all.filter(x => x.ev.unitMismatch).length;
        listZone.append(el('p', 'الأصناف: ' + all.length + ' · محتاج مراجعة: ' + reviewCount + ' · غير مسعّر (بلا شراء): ' + unpricedCount + ' · تحذير وحدة: ' + mismatchCount, 'hint'));

        if (!all.length) {
          listZone.append(el('p', 'لا توجد أصناف مطابقة للبحث أو الفلتر.', 'note warn'));
          return;
        }
        if (all.length > 250) listZone.append(el('p', 'بيعرض أول 250 صنف من ' + all.length + ' — استخدم البحث أو الفلتر تشوف الباقي.', 'note'));
        listZone.append(makeTable(
          ['الكود', 'الصنف', 'آخر بيع', 'متوسط البيع', 'آخر شراء', 'الهامش', 'المقترح', 'الحالة'],
          all.slice(0, 250).map(({ s, ev }) => [
            s.code,
            s.name,
            fmtMoney(ev.lastSale),
            fmtMoney(ev.avgSale),
            fmtMoney(ev.lastBuy),
            ev.margin !== null ? (fmtSigned(ev.margin) + ' (' + fmtPct(ev.marginPct) + ')') : '—',
            ev.suggested !== null ? fmtMoney(ev.suggested) : '—',
            el('span', ev.warning || 'مظبوط', ev.needsReview ? 'pl-bad' : (ev.lastBuy === null || ev.unitMismatch ? 'pl-warn' : ''))
          ]),
          [2, 3, 4, 5, 6]
        ));
      }

      sIn.oninput = renderSalesBody;
      fSel.onchange = renderSalesBody;
      renderSalesBody();
    }

    function renderPurchasesTab() {
      const card = A.block(body, 'قائمة أسعار المشتريات (محلية على الجهاز)',
        'آخر سعر شراء والمتوسط لكل صنف. أي صنف بلا سعر شراء يظهر «غير مسعّر» (ممنوع 0.00).');
      const sIn = el('input'); sIn.type = 'search'; sIn.placeholder = 'ابحث بالاسم أو الكود أو المورد...';
      const dyn = el('div');
      card.append(sIn, dyn);

      function draw() {
        dyn.replaceChildren();
        const q = sIn.value.trim().toLowerCase();
        const rows = Object.values(st.purchases)
          .filter(p => !q || String(p.name).toLowerCase().includes(q) || String(p.code).toLowerCase().includes(q) || String(p.supplier || '').toLowerCase().includes(q))
          .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
        if (rows.length > 250) dyn.append(el('p', 'بيعرض أول 250 صنف من ' + rows.length + ' — استخدم البحث تشوف الباقي.', 'note'));
        dyn.append(makeTable(
          ['الكود', 'الصنف', 'الوحدة', 'آخر سعر شراء', 'المتوسط', 'السابق', 'المورد'],
          rows.slice(0, 250).map(p => [p.code, p.name, p.unit, fmtMoney(p.lastBuy), fmtMoney(p.avgBuy), fmtMoney(p.prevBuy), p.supplier || '—']),
          [3, 4, 5]
        ));
      }
      sIn.oninput = draw;
      draw();
    }

    function renderRepCustomTab() {
      const card = A.block(body, 'تعديل القائمة — خاص بالمندوب على جهازه فقط',
        'اختر الأصناف، رتّبها، قسّمها مجموعات (مجمدات / لحوم / أخرى)، وأضف صنفًا غير موجود في الفواتير بسعر تكتبه. لا يُعدّل أي شيء هنا على أسعار الشركة.');

      const addBox = el('div', null, 'pl-form-grid');
      const pickSel = el('select');
      const blank = el('option', '-- اختر صنفًا من الفواتير (أو اكتب جديد) --'); blank.value = ''; pickSel.append(blank);
      Object.values(st.sales).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar')).forEach(s => {
        const o = el('option', s.name + ' (' + s.code + ') — ' + fmtMoney(s.lastSale));
        o.value = s.code;
        pickSel.append(o);
      });
      const cIn = el('input'); cIn.placeholder = 'كود الصنف (أو NEW)';
      const nIn = el('input'); nIn.placeholder = 'اسم الصنف';
      const uIn = el('input'); uIn.placeholder = 'الوحدة'; uIn.value = 'كيلو';
      const gSel = el('select');
      ['مجمدات', 'لحوم', 'أسماك', 'أخرى'].forEach(g => { const o = el('option', g); o.value = g; gSel.append(o); });
      const pIn = el('input'); pIn.type = 'number'; pIn.step = '0.01'; pIn.min = '0'; pIn.placeholder = 'السعر الذي تكتبه';
      pickSel.onchange = () => {
        const s = st.sales[pickSel.value];
        if (!s) return;
        cIn.value = s.code;
        nIn.value = s.name;
        uIn.value = s.unit;
        if (s.lastSale > 0) pIn.value = String(s.lastSale);
      };
      addBox.append(pickSel, cIn, nIn, uIn, gSel, pIn);
      card.append(addBox);

      const ops = el('div', null, 'pl-actions');
      ops.append(
        btn('+ إضافة لقائمتي المحلية', () => {
          const code = cIn.value.trim() || ('LOCAL-' + (repSt.items.length + 1));
          const name = nIn.value.trim();
          const unit = uIn.value.trim() || 'وحدة';
          const group = gSel.value;
          const price = pIn.value.trim() === '' ? null : round2(Number(pIn.value));
          if (!name) { alert('اكتب اسم الصنف أولًا.'); return; }
          if (price !== null && (!Number.isFinite(price) || price <= 0)) { alert('أدخل سعرًا أكبر من صفر.'); return; }
          repSt.items.push({ code, name, unit, group, price, custom: !st.sales[code], notes: '' });
          repSt.updatedAt = todayISO();
          saveJSON(REP_KEY, repSt);
          renderRepCustomBody();
        }, 'primary'),
        btn('طباعة / PDF لقائمتي', () => {
          if (!repSt.items.length) { alert('أضف أصنافًا لقائمتك أولًا.'); return; }
          const grouped = {};
          repSt.items.forEach(it => {
            if (!grouped[it.group]) grouped[it.group] = [];
            grouped[it.group].push(it);
          });
          openBrandedPrint('قائمة أسعار المندوب', todayISO(), grouped, true);
        }, 'ghost'),
        btn('مسح قائمتي المحلية', () => {
          if (!confirm('مسح قائمتك المحلية على هذا الجهاز فقط؟ (أسعار الشركة لن تتأثر)')) return;
          repSt.items = [];
          saveJSON(REP_KEY, repSt);
          renderRepCustomBody();
        }, 'danger')
      );
      card.append(ops);

      const repListZone = el('div');
      card.append(repListZone);

      function renderRepCustomBody() {
        repListZone.replaceChildren();
        if (!repSt.items.length) {
          repListZone.append(el('p', 'قائمتك المحلية فارغة — اختر أصنافًا من الأعلى أو أضف صنفًا جديدًا.', 'hint'));
          return;
        }
        const rows = repSt.items.map((it, idx) => {
          const actions = el('div', null, 'pl-row-ops');
          actions.append(
            btn('↑', () => {
              if (idx === 0) return;
              [repSt.items[idx - 1], repSt.items[idx]] = [repSt.items[idx], repSt.items[idx - 1]];
              saveJSON(REP_KEY, repSt);
              renderRepCustomBody();
            }, 'ghost sm'),
            btn('↓', () => {
              if (idx >= repSt.items.length - 1) return;
              [repSt.items[idx + 1], repSt.items[idx]] = [repSt.items[idx], repSt.items[idx + 1]];
              saveJSON(REP_KEY, repSt);
              renderRepCustomBody();
            }, 'ghost sm'),
            btn('حذف', () => {
              repSt.items.splice(idx, 1);
              saveJSON(REP_KEY, repSt);
              renderRepCustomBody();
            }, 'danger sm')
          );
          return [it.group, it.code, it.name + (it.custom ? ' (محلي)' : ''), it.unit, fmtMoney(it.price), actions];
        });
        repListZone.append(makeTable(['المجموعة', 'الكود', 'الصنف', 'الوحدة', 'السعر', 'ترتيب / حذف'], rows, [4]));
      }
      renderRepCustomBody();
    }

    function renderAlertsTab() {
      if (repMode) { A.warn(body, 'إشعارات الشراء للمدير فقط.'); return; }
      const card = A.block(body, 'شراء جديد — ' + st.priceAlerts.length + ' صنف سعره زاد',
        'تظهر هنا تلقائيًا أي أصناف ارتفع سعر شرائها بعد التحديث من الفواتير الجديدة.');
      const ops = el('div', null, 'pl-actions');
      ops.append(
        btn('قائمة للمندوبين (PDF / طباعة)', () => {
          const rows = Object.values(st.sales)
            .filter(s => s.lastSale > 0)
            .map(s => {
              const b = st.purchases[s.code] || null;
              const ev = evaluateRow(s, b, st.usualMarginPct);
              return { code: s.code, name: s.name, unit: s.unit, price: ev.needsReview && ev.suggested ? ev.suggested : s.lastSale, notes: ev.needsReview ? 'سعر محدث' : '' };
            });
          openBrandedPrint('قائمة للمندوبين — محدثة بعد الشراء', todayISO(), rows, false);
        }, 'primary')
      );
      card.append(ops);
      if (!st.priceAlerts.length) {
        card.append(el('p', 'لا توجد زيادات شراء جديدة مسجلة حاليًا.', 'note ok'));
        return;
      }
      card.append(makeTable(
        ['الكود', 'الصنف', 'السعر القديم', 'السعر الجديد', 'الزيادة', 'التاريخ'],
        st.priceAlerts.map(a => [a.code, a.name, fmtMoney(a.oldBuy), fmtMoney(a.newBuy), '+' + fmtSigned(a.newBuy - a.oldBuy), a.date || '']),
        [2, 3, 4]
      ));
    }

    function render() {
      renderTabs();
      body.replaceChildren();
      if (activeTab === 'sales') renderSalesTab();
      else if (activeTab === 'purchases') renderPurchasesTab();
      else if (activeTab === 'rep') renderRepCustomTab();
      else renderAlertsTab();
    }

    render();
  });
})(window);
