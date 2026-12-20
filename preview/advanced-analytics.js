/* Advanced Analytics Module for Haj Salama Frozen Goods Platform
   Adds (strictly read-only, zero mutation, zero invented figures):
   1. rfm-pro: Customer RFM Segmentation (Recency, Frequency, Monetary) + CSV export
   2. abc-rop-pro: Item ABC Classification + Safety Stock & Reorder Point (interactive lead time) + CSV export
   3. forecast-pro: Next-month Sales Forecast as a RANGE (low / mid / high) using linear trend + residual SD
   4. line-audit-pro: Invoice line arithmetic audit (qty * price != line_total), header/line mismatch, negative balances, future dates + CSV export
   All numbers follow explicit source & period attribution; missing fields show «غير متاح» with the reason. */
(function (root) {
  'use strict';

  const DAY_MS = 86400000;

  function num(v) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() !== '') {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
    return NaN;
  }
  function n0(v) { const x = num(v); return Number.isFinite(x) ? x : 0; }
  function r2(v) { return Math.round(n0(v) * 100) / 100; }

  // Dot for thousands, comma for decimals (e.g. 1.235.569,00)
  function fmtEuro(v, dec = 2) {
    const x = num(v);
    if (!Number.isFinite(x)) return 'غير متاح';
    const neg = x < 0;
    const fixed = Math.abs(x).toFixed(dec);
    const parts = fixed.split('.');
    const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const out = dec > 0 ? intPart + ',' + parts[1] : intPart;
    return neg ? '-' + out : out;
  }

  function parseDateStr(d) {
    if (!d) return null;
    const m = String(d).trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (!m) return null;
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  function toMs(d) {
    const s = parseDateStr(d);
    return s ? Date.parse(s + 'T00:00:00Z') : NaN;
  }

  function detectRefDate(D) {
    const src = (D && D.meta && D.meta.source) ? String(D.meta.source) : '';
    const m = src.match(/(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
    let maxD = '0000-00-00';
    for (const inv of (D && D.invoices) || []) {
      const ds = parseDateStr(inv.date);
      if (ds && ds > maxD) maxD = ds;
    }
    return maxD !== '0000-00-00' ? maxD : new Date().toISOString().slice(0, 10);
  }

  function downloadCsv(filename, headers, rows) {
    const esc = (c) => {
      const s = String(c ?? '');
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const csv = '\uFEFF' + [headers.map(esc).join(',')].concat(rows.map(r => r.map(esc).join(','))).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function assignQuintile(arr, valFn, invert) {
    const map = new Map();
    if (!arr.length) return map;
    const sorted = arr.slice().sort((a, b) => invert ? (valFn(b) - valFn(a)) : (valFn(a) - valFn(b)));
    const len = sorted.length;
    for (let i = 0; i < len; i++) {
      const q = Math.min(5, Math.max(1, Math.floor((i / len) * 5) + 1));
      map.set(sorted[i].code, q);
    }
    return map;
  }

  function analyze(D, opts) {
    const options = opts || {};
    const leadTimeDays = Math.max(1, Math.min(180, Math.round(n0(options.leadTimeDays) || 7)));
    const serviceZ = n0(options.serviceZ) > 0 ? n0(options.serviceZ) : 1.65;
    const dormantDays = Math.max(1, Math.round(n0(options.dormantDays) || 90));

    const refDate = detectRefDate(D);
    const refMs = toMs(refDate);
    const invoices = (D && Array.isArray(D.invoices)) ? D.invoices : [];
    const customers = (D && Array.isArray(D.customers)) ? D.customers : [];
    const items = (D && Array.isArray(D.items)) ? D.items : [];

    // 1. Separate valid vs future invoices
    const validSales = [];
    const validReturns = [];
    const futureInvoices = [];
    let minDate = '9999-99-99';
    let maxValidDate = '0000-00-00';

    for (const inv of invoices) {
      const ds = parseDateStr(inv.date);
      const isRet = inv.kind === 'saleback' || inv.kind === 'return';
      if (ds && ds > refDate) {
        futureInvoices.push(inv);
        continue;
      }
      if (ds && !isRet) {
        if (ds < minDate) minDate = ds;
        if (ds > maxValidDate) maxValidDate = ds;
      }
      if (isRet) validReturns.push(inv);
      else validSales.push(inv);
    }
    const period = minDate === '9999-99-99' ? 'غير متاح' : (minDate + ' إلى ' + (maxValidDate !== '0000-00-00' ? maxValidDate : refDate));
    const totalDaysSpan = (minDate !== '9999-99-99' && !Number.isNaN(refMs))
      ? Math.max(1, Math.round((refMs - toMs(minDate)) / DAY_MS) + 1)
      : 1;

    // 2. Customer RFM
    const custMap = new Map();
    for (const c of customers) {
      const code = String(c.code ?? '');
      custMap.set(code, {
        code,
        name: String(c.name || code),
        balance: num(c.balance),
        salesCount: 0,
        salesTotal: 0,
        returnsTotal: 0,
        lastSaleDate: null,
      });
    }
    for (const inv of validSales) {
      const code = String(inv.customer_code ?? '');
      if (!custMap.has(code)) {
        custMap.set(code, {
          code, name: String(inv.customer_name || code), balance: NaN,
          salesCount: 0, salesTotal: 0, returnsTotal: 0, lastSaleDate: null,
        });
      }
      const c = custMap.get(code);
      c.salesCount += 1;
      c.salesTotal += n0(inv.total);
      const ds = parseDateStr(inv.date);
      if (ds && (!c.lastSaleDate || ds > c.lastSaleDate)) c.lastSaleDate = ds;
    }
    for (const ret of validReturns) {
      const code = String(ret.customer_code ?? '');
      if (custMap.has(code)) custMap.get(code).returnsTotal += n0(ret.total);
    }

    const rfmRows = [];
    for (const c of custMap.values()) {
      const recencyDays = (c.lastSaleDate && !Number.isNaN(refMs))
        ? Math.max(0, Math.round((refMs - toMs(c.lastSaleDate)) / DAY_MS))
        : null;
      rfmRows.push({
        code: c.code,
        name: c.name,
        balance: Number.isFinite(c.balance) ? r2(c.balance) : null,
        salesCount: c.salesCount,
        netSales: r2(c.salesTotal - c.returnsTotal),
        lastSaleDate: c.lastSaleDate,
        recencyDays,
        r: null, f: null, m: null, score: 0,
        segment: 'بلا مشتريات في النسخة',
      });
    }
    const activeRfm = rfmRows.filter(x => x.salesCount > 0 && x.recencyDays !== null);
    const rMap = assignQuintile(activeRfm, x => x.recencyDays, true);
    const fMap = assignQuintile(activeRfm, x => x.salesCount, false);
    const mMap = assignQuintile(activeRfm, x => x.netSales, false);
    const rfmCounts = { 'بطل (الأعلى قيمة)': 0, 'عميل منتظم': 0, 'قابل للنمو': 0, 'معرّض للفقدان': 0, 'خامل': 0, 'بلا مشتريات في النسخة': 0 };

    for (const x of rfmRows) {
      if (rMap.has(x.code)) {
        x.r = rMap.get(x.code);
        x.f = fMap.get(x.code);
        x.m = mMap.get(x.code);
        x.score = x.r + x.f + x.m;
        if (x.r >= 4 && x.f >= 4 && x.m >= 4) x.segment = 'بطل (الأعلى قيمة)';
        else if (x.r >= 3 && x.f >= 3) x.segment = 'عميل منتظم';
        else if (x.r <= 2 && x.m >= 3) x.segment = 'معرّض للفقدان';
        else if (x.r <= 2 && x.f <= 2) x.segment = 'خامل';
        else x.segment = 'قابل للنمو';
      }
      rfmCounts[x.segment] = (rfmCounts[x.segment] || 0) + 1;
    }
    rfmRows.sort((a, b) => b.score - a.score || b.netSales - a.netSales);

    // 3. Item ABC + Safety Stock + Reorder Point
    const itemSales = new Map();
    const itemDaily = new Map();
    for (const inv of validSales) {
      const ds = parseDateStr(inv.date);
      for (const ln of (inv.lines || [])) {
        const key = String(ln.item_code || ln.code || ln.item_name || '');
        if (!key) continue;
        const q = n0(ln.qty);
        const lv = num(ln.line_total ?? ln.total ?? ln.value);
        const rev = Number.isFinite(lv) ? lv : (q * n0(ln.price));
        if (!itemSales.has(key)) itemSales.set(key, { qty: 0, rev: 0, lastDate: null, name: ln.item_name || key });
        const st = itemSales.get(key);
        st.qty += q; st.rev += rev;
        if (ds && (!st.lastDate || ds > st.lastDate)) st.lastDate = ds;
        if (ds) {
          if (!itemDaily.has(key)) itemDaily.set(key, new Map());
          const dm = itemDaily.get(key);
          dm.set(ds, (dm.get(ds) || 0) + q);
        }
      }
    }

    const abcRows = items.map(it => {
      const code = String(it.code ?? '');
      const st = itemSales.get(code) || { qty: 0, rev: 0, lastDate: null };
      const lm = parseDateStr(it.last_movement) || st.lastDate;
      const idleDays = (lm && !Number.isNaN(refMs)) ? Math.max(0, Math.round((refMs - toMs(lm)) / DAY_MS)) : null;
      const qty = num(it.qty);
      const cost = num(it.cost);
      const stockVal = (Number.isFinite(qty) && Number.isFinite(cost)) ? r2(Math.max(0, qty) * Math.max(0, cost)) : null;
      return {
        code,
        name: String(it.name || code),
        unit: String(it.unit || ''),
        qty: Number.isFinite(qty) ? qty : null,
        cost: Number.isFinite(cost) ? cost : null,
        stockVal,
        soldQty: r2(st.qty),
        soldRevenue: r2(st.rev),
        lastMovement: lm,
        idleDays,
        abc: 'واقف',
        sharePct: 0,
        avgDaily: null,
        safetyStock: null,
        reorderPoint: null,
        needsReorder: false,
        ropReason: null,
      };
    });

    abcRows.sort((a, b) => b.soldRevenue - a.soldRevenue);
    const totalItemRev = abcRows.reduce((s, x) => s + x.soldRevenue, 0);
    let cumRev = 0;
    const abcCounts = { A: 0, B: 0, C: 0, 'واقف': 0 };
    const demandWindowDays = Math.min(totalDaysSpan, 365);

    for (const x of abcRows) {
      if (x.soldRevenue <= 0) {
        x.abc = 'واقف';
      } else {
        const prev = totalItemRev > 0 ? cumRev / totalItemRev : 0;
        cumRev += x.soldRevenue;
        x.sharePct = totalItemRev > 0 ? (x.soldRevenue / totalItemRev) * 100 : 0;
        x.abc = prev < 0.8 ? 'A' : prev < 0.95 ? 'B' : 'C';
      }
      abcCounts[x.abc]++;

      const dm = itemDaily.get(x.code);
      if (dm && dm.size >= 2) {
        const avgDaily = x.soldQty / demandWindowDays;
        const vals = Array.from(dm.values());
        const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
        const variance = vals.reduce((a, b) => a + (b - mean) * (b - mean), 0) / Math.max(1, vals.length - 1);
        const sdDaily = Math.sqrt(variance);
        const safetyStock = serviceZ * sdDaily * Math.sqrt(leadTimeDays);
        const reorderPoint = avgDaily * leadTimeDays + safetyStock;
        x.avgDaily = r2(avgDaily);
        x.safetyStock = r2(safetyStock);
        x.reorderPoint = r2(reorderPoint);
        x.needsReorder = x.qty !== null && x.qty <= reorderPoint;
      } else {
        x.ropReason = dm && dm.size === 1 ? 'يوم بيع واحد فقط (لا يكفي لحساب التباين)' : 'لا توجد حركات بيع مسجلة';
      }
    }

    // 4. Monthly Series & Forecast RANGE (low / mid / high)
    const monthMap = new Map();
    for (const inv of validSales) {
      const ds = parseDateStr(inv.date); if (!ds) continue;
      const m = ds.slice(0, 7);
      if (!monthMap.has(m)) monthMap.set(m, { month: m, sale: 0, ret: 0, net: 0, count: 0 });
      const o = monthMap.get(m);
      o.sale += n0(inv.total); o.count += 1; o.net = o.sale - o.ret;
    }
    for (const ret of validReturns) {
      const ds = parseDateStr(ret.date); if (!ds) continue;
      const m = ds.slice(0, 7);
      if (!monthMap.has(m)) monthMap.set(m, { month: m, sale: 0, ret: 0, net: 0, count: 0 });
      const o = monthMap.get(m);
      o.ret += n0(ret.total); o.net = o.sale - o.ret;
    }
    const monthlySeries = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));
    const refMonth = refDate.slice(0, 7);
    const refDay = Number(refDate.slice(8, 10));
    const completeMonths = monthlySeries.filter(x => x.month < refMonth || refDay >= 25);
    const fBase = completeMonths.length >= 3 ? completeMonths.slice(-12) : monthlySeries.slice(-12);

    let forecast = { available: false, reason: 'تحتاج 3 أشهر مبيعات على الأقل لحساب مدى التوقع.' };
    if (fBase.length >= 3) {
      const n = fBase.length;
      const meanX = (n - 1) / 2;
      const meanY = fBase.reduce((s, x) => s + x.net, 0) / n;
      let sxy = 0, sxx = 0;
      for (let i = 0; i < n; i++) {
        sxy += (i - meanX) * (fBase[i].net - meanY);
        sxx += (i - meanX) * (i - meanX);
      }
      const slope = sxx > 0 ? sxy / sxx : 0;
      const intercept = meanY - slope * meanX;
      const mid = Math.max(0, intercept + slope * n);
      let sqErr = 0;
      for (let i = 0; i < n; i++) {
        const err = fBase[i].net - (intercept + slope * i);
        sqErr += err * err;
      }
      const sd = Math.sqrt(sqErr / Math.max(1, n - 2));
      const low = Math.max(0, mid - 1.28 * sd);
      const high = Math.max(low, mid + 1.28 * sd);
      const lastM = fBase[n - 1].month;
      const [fy, fm] = lastM.split('-').map(Number);
      const nextMonth = fm === 12 ? (fy + 1) + '-01' : fy + '-' + String(fm + 1).padStart(2, '0');
      const trend = slope > meanY * 0.02 ? 'اتجاه صاعد' : slope < -meanY * 0.02 ? 'اتجاه هابط' : 'اتجاه مستقر';
      forecast = {
        available: true,
        nextMonth,
        low: r2(low),
        mid: r2(mid),
        high: r2(high),
        sd: r2(sd),
        slope: r2(slope),
        trend,
        monthsUsed: n,
        baseMonths: fBase,
        period: fBase[0].month + ' إلى ' + lastM,
        method: 'انحدار خطي على ' + n + ' شهر مكتمل ± 1.28 انحراف معياري (مدى ثقة تقريبي 80%)',
      };
    }

    // 5. Line-item & Header Audit
    const lineErrors = [];
    const headerMismatches = [];
    for (const inv of invoices) {
      const lines = Array.isArray(inv.lines) ? inv.lines : [];
      if (!lines.length) continue;
      let sumLines = 0;
      for (const ln of lines) {
        const q = num(ln.qty);
        const p = num(ln.price);
        const lt = num(ln.line_total ?? ln.total ?? ln.value);
        if (Number.isFinite(q) && Number.isFinite(p) && Number.isFinite(lt)) {
          const expected = q * p;
          if (Math.abs(expected - lt) > 0.01) {
            lineErrors.push({
              inv: String(inv.number ?? ''),
              date: parseDateStr(inv.date) || 'غير متاح',
              customer: String(inv.customer_name || inv.customer_code || ''),
              item: String(ln.item_name || ln.item_code || ''),
              qty: q,
              price: p,
              expected: r2(expected),
              actual: r2(lt),
              diff: r2(lt - expected),
            });
          }
          sumLines += lt;
        } else if (Number.isFinite(lt)) {
          sumLines += lt;
        } else if (Number.isFinite(q) && Number.isFinite(p)) {
          sumLines += q * p;
        }
      }
      const head = n0(inv.total);
      if (Math.abs(sumLines - head) > 0.5) {
        headerMismatches.push({
          inv: String(inv.number ?? ''),
          date: parseDateStr(inv.date) || 'غير متاح',
          customer: String(inv.customer_name || inv.customer_code || ''),
          headerTotal: r2(head),
          linesSum: r2(sumLines),
          diff: r2(head - sumLines),
        });
      }
    }

    const negativeBalances = customers
      .filter(c => num(c.balance) < -0.009)
      .map(c => ({ code: String(c.code ?? ''), name: String(c.name || ''), balance: r2(c.balance) }));

    return {
      refDate, period, leadTimeDays, serviceZ, dormantDays,
      rfmRows, rfmCounts,
      abcRows, abcCounts, totalItemRev: r2(totalItemRev),
      dormantCount: abcRows.filter(x => x.qty !== null && x.qty > 0 && (x.soldQty <= 0 || !itemSales.get(x.code) || !itemSales.get(x.code).lastDate || Math.round((refMs - toMs(itemSales.get(x.code).lastDate)) / DAY_MS) >= dormantDays)).length,
      reorderNeedCount: abcRows.filter(x => x.needsReorder).length,
      monthlySeries, forecast,
      lineErrors,
      distinctErrorInvoices: new Set(lineErrors.map(e => e.inv)).size,
      headerMismatches, negativeBalances,
      futureInvoices,
    };
  }

  // Expose engine for Node tests & external reuse
  root.HSBI_ADV = { analyze, fmtEuro };

  // =========================================================================
  // UI Screens integrated into HSBI_AREAS
  // =========================================================================
  if (!root.HSBI_AREAS || typeof root.HSBI_AREAS.add !== 'function') return;

    function makeTable(headers, rows) {
    const wrap = document.createElement('div');
    wrap.className = 'adv-tbl-wrap';
    const tbl = document.createElement('table');
    tbl.className = 'adv-tbl';
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    for (const h of headers) { const th = document.createElement('th'); th.textContent = String(h); htr.appendChild(th); }
    thead.appendChild(htr); tbl.appendChild(thead);
    const tbody = document.createElement('tbody');
    if (!rows || !rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = Math.max(1, headers.length);
      td.style.textAlign = 'center'; td.textContent = 'لا توجد صفوف مطابقة.';
      tr.appendChild(td); tbody.appendChild(tr);
    } else {
      for (const r of rows) {
        const tr = document.createElement('tr');
        for (const cell of r) { const td = document.createElement('td'); td.textContent = String(cell ?? ''); tr.appendChild(td); }
        tbody.appendChild(tr);
      }
    }
    tbl.appendChild(tbody); wrap.appendChild(tbl);
    return wrap;
  }

  function makeBadge(txt, cls) {
    const b = document.createElement('span');
    b.className = 'sh-badge ' + (cls || '');
    b.textContent = txt;
    return b;
  }

  // Screen 1: RFM
  root.HSBI_AREAS.add(
    'rfm-pro',
    'تحليل RFM للعملاء',
    'ترتيب العملاء حسب آخر شراء (R)، عدد مرات الشراء (F)، وقيمة الشراء (M). المصدر: فواتير البيع والعملاء. قراءة فقط.',
    function (target, D, A) {
      const res = analyze(D);
      const wrap = A.block(target, 'توزيع شرائح العملاء (RFM)', 'المرجع: ' + res.refDate + ' | الفترة: ' + res.period);
      const grid = A.node('div', '', 'sh-grid');
      Object.entries(res.rfmCounts).forEach(([label, cnt]) => {
        const card = A.node('div', '', 'sh-card');
        card.append(A.node('div', label, 'hint'));
        card.append(A.node('div', String(cnt), 'sh-big'));
        grid.append(card);
      });
      wrap.append(grid);

      const ctrl = A.node('div', '', 'row');
      ctrl.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin:10px 0;';
      const search = document.createElement('input');
      search.type = 'search'; search.placeholder = 'ابحث باسم العميل أو الكود أو الشريحة...';
      search.style.cssText = 'flex:1;min-width:200px;padding:7px 10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      const exp = document.createElement('button');
      exp.type = 'button'; exp.className = 'btn'; exp.textContent = 'تصدير CSV';
      exp.onclick = () => downloadCsv('تحليل-RFM-' + res.refDate + '.csv',
        ['الكود', 'العميل', 'الرصيد', 'آخر شراء', 'أيام منذ آخر شراء', 'عدد الفواتير', 'صافي الشراء', 'R', 'F', 'M', 'المجموع', 'الشريحة'],
        res.rfmRows.map(x => [x.code, x.name, x.balance ?? 'غير متاح', x.lastSaleDate ?? 'غير متاح', x.recencyDays ?? 'غير متاح', x.salesCount, x.netSales, x.r ?? '-', x.f ?? '-', x.m ?? '-', x.score, x.segment]));
      ctrl.append(search, exp);
      wrap.append(ctrl);

      const tblWrap = A.node('div', '', '');
      function draw() {
        tblWrap.innerHTML = '';
        const q = search.value.trim().toLowerCase();
        const rows = res.rfmRows
          .filter(x => !q || x.name.toLowerCase().includes(q) || x.code.toLowerCase().includes(q) || x.segment.toLowerCase().includes(q))
          .slice(0, 200)
          .map(x => [
            x.code, x.name, x.balance !== null ? fmtEuro(x.balance) : 'غير متاح',
            x.lastSaleDate || 'غير متاح',
            x.recencyDays !== null ? String(x.recencyDays) : 'غير متاح',
            String(x.salesCount), fmtEuro(x.netSales),
            x.r !== null ? (x.r + '/' + x.f + '/' + x.m) : 'غير متاح',
            x.segment
          ]);
        tblWrap.append(makeTable(
          ['الكود', 'العميل', 'الرصيد', 'آخر شراء', 'منذ (يوم)', 'الفواتير', 'صافي الشراء', 'R/F/M', 'الشريحة'],
          rows
        ));
      }
      search.addEventListener('input', draw);
      draw();
      wrap.append(tblWrap);
    }
  );

  // Screen 2: ABC & Reorder Point
  root.HSBI_AREAS.add(
    'abc-rop-pro',
    'ABC وإعادة الطلب',
    'تصنيف الأصناف (A/B/C/واقف) وحساب مخزون الأمان ونقطة إعادة الطلب لكل صنف بناءً على متوسط البيع اليومي الفعلي والانحراف المعياري.',
    function (target, D, A) {
      let leadDays = 7;
      let filterCat = 'all';
      const wrap = A.block(target, 'تحليل ABC ونقطة إعادة الطلب ومخزون الأمان', 'اضبط مدة التوريد لتحديث نقطة إعادة الطلب فورًا (قراءة فقط ولا يعدّل المخزون).');

      const ctrl = A.node('div', '', '');
      ctrl.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0;';
      const lbl = A.node('label', 'مدة التوريد (يوم): ', 'hint');
      const ltInput = document.createElement('input');
      ltInput.type = 'number'; ltInput.min = '1'; ltInput.max = '120'; ltInput.value = String(leadDays);
      ltInput.style.cssText = 'width:70px;padding:6px 8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      lbl.append(ltInput);

      const sel = document.createElement('select');
      sel.style.cssText = 'padding:6px 8px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      [['all', 'الكل'], ['A', 'فئة A'], ['B', 'فئة B'], ['C', 'فئة C'], ['واقف', 'واقف (0 بيع)'], ['reorder', 'يحتاج إعادة طلب']].forEach(([v, t]) => {
        const opt = document.createElement('option'); opt.value = v; opt.textContent = t; sel.append(opt);
      });
      const exp = document.createElement('button');
      exp.type = 'button'; exp.className = 'btn'; exp.textContent = 'تصدير CSV';
      ctrl.append(lbl, sel, exp);
      wrap.append(ctrl);

      const kpiBox = A.node('div', '', '');
      const tblBox = A.node('div', '', '');
      wrap.append(kpiBox, tblBox);

      function renderInner() {
        const res = analyze(D, { leadTimeDays: leadDays });
        exp.onclick = () => downloadCsv('تحليل-ABC-إعادة-الطلب-' + res.refDate + '.csv',
          ['الكود', 'الصنف', 'ABC', 'الرصيد', 'التكلفة', 'صافي الإيراد', 'حصة %', 'متوسط يومي', 'مخزون الأمان', 'نقطة إعادة الطلب', 'الحالة'],
          res.abcRows.map(x => [x.code, x.name, x.abc, x.qty ?? 'غير متاح', x.cost ?? 'غير متاح', x.soldRevenue, x.sharePct.toFixed(2), x.avgDaily ?? 'غير متاح', x.safetyStock ?? 'غير متاح', x.reorderPoint ?? 'غير متاح', x.needsReorder ? 'يحتاج طلب' : (x.ropReason || 'سليم')]));

        kpiBox.innerHTML = '';
        const g = A.node('div', '', 'sh-grid');
        [
          ['فئة A (~80%)', res.abcCounts.A],
          ['فئة B (~15%)', res.abcCounts.B],
          ['فئة C (~5%)', res.abcCounts.C],
          ['واقف (0 بيع)', res.abcCounts['واقف']],
          ['يحتاج إعادة طلب', res.reorderNeedCount],
          ['راكد (+90 يوم)', res.dormantCount],
        ].forEach(([t, v]) => {
          const c = A.node('div', '', 'sh-card');
          c.append(A.node('div', t, 'hint'));
          c.append(A.node('div', String(v), 'sh-big'));
          g.append(c);
        });
        kpiBox.append(g);

        tblBox.innerHTML = '';
        const rows = res.abcRows
          .filter(x => filterCat === 'all' ? true : (filterCat === 'reorder' ? x.needsReorder : x.abc === filterCat))
          .slice(0, 200)
          .map(x => [
            x.code, x.name, x.abc,
            x.qty !== null ? fmtEuro(x.qty) : 'غير متاح',
            fmtEuro(x.soldRevenue),
            x.safetyStock !== null ? fmtEuro(x.safetyStock, 1) : 'غير متاح',
            x.reorderPoint !== null ? fmtEuro(x.reorderPoint, 1) : 'غير متاح',
            x.needsReorder ? 'اطلب الآن' : (x.ropReason || 'سليم')
          ]);
        tblBox.append(makeTable(['الكود', 'الصنف', 'ABC', 'الرصيد', 'قيمة البيع', 'مخزون الأمان', 'نقطة إعادة الطلب', 'الحالة'], rows));
      }

      ltInput.addEventListener('change', () => { leadDays = Math.max(1, Math.min(120, Number(ltInput.value) || 7)); renderInner(); });
      sel.addEventListener('change', () => { filterCat = sel.value; renderInner(); });
      renderInner();
    }
  );

  // Screen 3: Forecast Range
  root.HSBI_AREAS.add(
    'forecast-pro',
    'توقّع المبيعات (مدى)',
    'توقّع مبيعات الشهر القادم كمدى (من كذا لكذا) باستخدام انحدار خطي ± هامش انحراف معياري، وليس رقمًا واحدًا مضمونًا.',
    function (target, D, A) {
      const res = analyze(D);
      const f = res.forecast;
      const wrap = A.block(target, 'مدى توقّع مبيعات الشهر القادم', f.available ? ('الفترة المستخدمة: ' + f.period + ' | المنهج: ' + f.method) : f.reason);
      if (f.available) {
        const g = A.node('div', '', 'sh-grid');
        [
          ['الشهر المتوقع', f.nextMonth],
          ['الحد الأدنى للمدى', fmtEuro(f.low)],
          ['القيمة الوسطى', fmtEuro(f.mid)],
          ['الحد الأعلى للمدى', fmtEuro(f.high)],
          ['الاتجاه العام', f.trend],
          ['الانحراف المعياري', fmtEuro(f.sd)],
        ].forEach(([t, v]) => {
          const c = A.node('div', '', 'sh-card');
          c.append(A.node('div', t, 'hint'));
          c.append(A.node('div', String(v), 'sh-big'));
          g.append(c);
        });
        wrap.append(g);
        wrap.append(A.node('p', 'تنبيه مهني: هذا مدى إحصائي تقريبي مبني فقط على المبيعات الشهرية المكتملة في النسخة، ولا يأخذ في الحسبان مواسم غير مسجلة أو تغيّر أسعار السوق.', 'hint'));
        wrap.append(makeTable(
          ['الشهر', 'إجمالي البيع', 'المرتجع', 'صافي البيع', 'عدد الفواتير'],
          f.baseMonths.map(x => [x.month, fmtEuro(x.sale), fmtEuro(x.ret), fmtEuro(x.net), String(x.count)])
        ));
      } else {
        wrap.append(A.node('p', 'غير متاح — ' + f.reason, 'hint'));
      }
    }
  );

  // Screen 4: Line-item & Header Arithmetic Audit
  root.HSBI_AREAS.add(
    'line-audit-pro',
    'فحص سطور الفواتير',
    'مراجعة حسابية لسطور الفواتير (كمية × سعر ≠ قيمة السطر)، ومقارنة رأس الفاتورة بمجموع سطورها، والأرصدة السالبة. لا تعدّل أي رقم تلقائيًا.',
    function (target, D, A) {
      const res = analyze(D);
      const wrap = A.block(target, 'ملخص الفحص الحسابي للسطور والرؤوس', 'المرجع: ' + res.refDate + ' | الفترة: ' + res.period);
      const g = A.node('div', '', 'sh-grid');
      [
        ['سطور كمية×سعر≠قيمة', res.lineErrors.length + ' سطر / ' + res.distinctErrorInvoices + ' فاتورة'],
        ['فواتير إجمالي≠سطور', res.headerMismatches.length],
        ['أرصدة عملاء سالبة', res.negativeBalances.length],
        ['فواتير بتاريخ مستقبلي', res.futureInvoices.length],
      ].forEach(([t, v]) => {
        const c = A.node('div', '', 'sh-card');
        c.append(A.node('div', t, 'hint'));
        c.append(A.node('div', String(v), 'sh-big'));
        g.append(c);
      });
      wrap.append(g);

      if (res.lineErrors.length) {
        const b1 = A.block(target, 'سطور بها فرق حسابي (كمية × سعر ≠ قيمة السطر)', 'يعرض حتى أول 200 سطر. اضغط تصدير CSV للحصول على القائمة الكاملة.');
        const exp = document.createElement('button');
        exp.type = 'button'; exp.className = 'btn'; exp.textContent = 'تصدير CSV كامل';
        exp.style.marginBottom = '8px';
        exp.onclick = () => downloadCsv('فروقات-سطور-الفواتير-' + res.refDate + '.csv',
          ['فاتورة', 'التاريخ', 'العميل', 'الصنف', 'كمية', 'سعر', 'المتوقع', 'الفعلي', 'الفرق'],
          res.lineErrors.map(e => [e.inv, e.date, e.customer, e.item, e.qty, e.price, e.expected, e.actual, e.diff]));
        b1.append(exp);
        b1.append(makeTable(
          ['فاتورة', 'التاريخ', 'الصنف', 'كمية', 'سعر', 'المتوقع', 'الفعلي', 'الفرق'],
          res.lineErrors.slice(0, 200).map(e => [e.inv, e.date, e.item, fmtEuro(e.qty), fmtEuro(e.price), fmtEuro(e.expected), fmtEuro(e.actual), fmtEuro(e.diff)])
        ));
      } else {
        wrap.append(makeBadge('✓ جميع السطور سليمة حسابيًا', ''));
      }

      if (res.headerMismatches.length) {
        const b2 = A.block(target, 'فواتير لا يطابق إجماليها مجموع سطورها', '');
        b2.append(makeTable(
          ['فاتورة', 'التاريخ', 'العميل', 'إجمالي الرأس', 'مجموع السطور', 'الفرق'],
          res.headerMismatches.slice(0, 200).map(h => [h.inv, h.date, h.customer, fmtEuro(h.headerTotal), fmtEuro(h.linesSum), fmtEuro(h.diff)])
        ));
      }
    }
  );
})(typeof window !== 'undefined' ? window : globalThis);
