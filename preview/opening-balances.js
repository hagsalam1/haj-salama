/* Opening Balances & Reconciliation Module (opening-balances.js)
   Adds strictly owner/manager-editable local opening balances (read-only for reps):
   1. Supplier opening balances (with real supplier names from mdf-ext / manual add)
   2. Item opening inventory (qty * cost = opening value, auto-calculated)
   3. Treasury & Bank opening balances
   4. Customer opening-only no-movement tag («رصيد أول المدة، مفيش حركة») + live Before/After table
   Never hardcodes target numbers or silently alters extracted accounting figures. */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'hsbi_opening_balances_v1';

  function num(v) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() !== '') {
      const n = Number(v.replace(/,/g, ''));
      if (Number.isFinite(n)) return n;
    }
    return 0;
  }
  function r2(v) { return Math.round(num(v) * 100) / 100; }
  function fmt(v) {
    return num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function isReadOnlyRole() {
    try {
      const role = typeof root.HSBI_SESSION_ROLE === 'function' ? root.HSBI_SESSION_ROLE() : (root.HSBI_ROLE || (root.HSBI_AUTH && root.HSBI_AUTH.role) || '');
      return String(role).toLowerCase() === 'rep';
    } catch {
      return false;
    }
  }

  function loadStore() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { suppliers: {}, items: {}, treasuries: [{ name: 'الخزنه الرئيسية', type: 'خزنة', amount: 0 }], updatedAt: null };
      const parsed = JSON.parse(raw);
      return {
        suppliers: parsed.suppliers && typeof parsed.suppliers === 'object' ? parsed.suppliers : {},
        items: parsed.items && typeof parsed.items === 'object' ? parsed.items : {},
        treasuries: Array.isArray(parsed.treasuries) ? parsed.treasuries : [{ name: 'الخزنه الرئيسية', type: 'خزنة', amount: 0 }],
        updatedAt: parsed.updatedAt || null,
      };
    } catch {
      return { suppliers: {}, items: {}, treasuries: [{ name: 'الخزنه الرئيسية', type: 'خزنة', amount: 0 }], updatedAt: null };
    }
  }

  function saveStore(st) {
    st.updatedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    try {
      if (root.localStorage) root.localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
    } catch {}
    return st;
  }

  function computeCustomerSummary(D) {
    const customers = (D && Array.isArray(D.customers)) ? D.customers : [];
    const openings = (D && Array.isArray(D.openings)) ? D.openings : [];
    const invoices = (D && Array.isArray(D.allInvoices || D.invoices)) ? (D.allInvoices || D.invoices) : [];
    const payments = (D && Array.isArray(D.allPayments || D.payments)) ? (D.allPayments || D.payments) : [];
    const sourceInvoices = (D && Array.isArray(D.sourceInvoices)) ? D.sourceInvoices : invoices;
    const sourcePayments = (D && Array.isArray(D.sourcePayments)) ? D.sourcePayments : payments;

    // Reference date from backup meta/source (never guesses)
    const srcName = (D && D.meta && D.meta.source) ? String(D.meta.source) : '';
    const dm = srcName.match(/(\d{4}-\d{2}-\d{2})/);
    const metaCutoff = D && D.meta && (D.meta.backup_cutoff || D.meta.day);
    const refDate = (typeof metaCutoff === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(metaCutoff)) ? metaCutoff : (dm ? dm[1] : '9999-99-99');

    const strictNum = v => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)) ? Number(v) : null;
    const openMap = new Map();
    let invalidAmountMovementCount = 0;
    for (const op of openings) {
      const k = String(op.customer_code ?? '');
      const amount = strictNum(op.amount);
      const credit = op.credit == null || op.credit === '' ? 0 : strictNum(op.credit);
      if (amount == null || credit == null) { invalidAmountMovementCount++; continue; }
      openMap.set(k, (openMap.get(k) || 0) + amount - credit);
    }

    const drMap = new Map(), crMap = new Map(), payMap = new Map(), txCnt = new Map();
    let futureExcludedCount = 0;
    let futureExcludedNet = 0;
    let invalidDateMovementCount = 0;

    // STRICT RULE: Never use inv.total in any balance calculation!
    // balance = opening + sum(sale.debtor) - sum(sale.creditor + saleback.creditor) - sum(standalone payments)
    for (const inv of sourceInvoices) {
      const k = String(inv.customer_code ?? '');
      if (!inv.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(inv.date).slice(0,10))) { invalidDateMovementCount++; continue; }
      if (refDate !== '9999-99-99' && String(inv.date).slice(0,10) > refDate) { futureExcludedCount++; continue; }
      txCnt.set(k, (txCnt.get(k) || 0) + 1);
      const creditor = strictNum(inv.creditor);
      const debtor = (inv.kind === 'saleback' || inv.kind === 'return') ? 0 : strictNum(inv.debtor);
      if (creditor == null || debtor == null) { invalidAmountMovementCount++; continue; }
      if (inv.kind === 'saleback' || inv.kind === 'return') {
        crMap.set(k, (crMap.get(k) || 0) + creditor);
      } else {
        drMap.set(k, (drMap.get(k) || 0) + debtor);
        crMap.set(k, (crMap.get(k) || 0) + creditor);
      }
    }
    for (const p of sourcePayments) {
      const k = String(p.customer_code ?? '');
      if (!p.date || !/^\d{4}-\d{2}-\d{2}$/.test(String(p.date).slice(0,10))) { invalidDateMovementCount++; continue; }
      if (refDate !== '9999-99-99' && String(p.date).slice(0,10) > refDate) { futureExcludedCount++; continue; }
      txCnt.set(k, (txCnt.get(k) || 0) + 1);
      const amount = strictNum(p.amount);
      if (amount == null) { invalidAmountMovementCount++; continue; }
      payMap.set(k, (payMap.get(k) || 0) + amount);
    }

    let recordedTotal = 0, recordedPosCount = 0;
    let formulaPosSum = 0, formulaPosCount = 0;
    let formulaNegSum = 0, formulaNegCount = 0;
    let formulaNetAll = 0;
    const openingOnlyNoMove = [];

    for (const c of customers) {
      const k = String(c.code ?? '');
      const rec = num(c.balance);
      const op = openMap.get(k) || 0;
      const dr = drMap.get(k) || 0;
      const cr = crMap.get(k) || 0;
      const py = payMap.get(k) || 0;
      const fBal = r2(op + dr - cr - py);

      recordedTotal += rec;
      if (rec > 0.009) recordedPosCount++;
      formulaNetAll += fBal;
      if (fBal > 0.009) { formulaPosSum += fBal; formulaPosCount++; }
      else if (fBal < -0.009) { formulaNegSum += fBal; formulaNegCount++; }

      if (Math.abs(op) > 0.009 && (txCnt.get(k) || 0) === 0) {
        openingOnlyNoMove.push({ code: k, name: String(c.name || k), opening: r2(op), label: 'رصيد أول المدة، مفيش حركة' });
      }
    }

    return {
      refDate,
      totalCustomers: customers.length,
      recordedTotal: r2(recordedTotal),
      recordedPosCount,
      formulaTotalWithCred: r2(formulaPosSum),
      formulaPosCountWithCred: formulaPosCount,
      formulaNegSum: r2(formulaNegSum),
      formulaNegCount,
      formulaNetAll: r2(formulaNetAll),
      futureExcludedCount,
      futureExcludedNet: r2(futureExcludedNet),
      invalidDateMovementCount,
      invalidAmountMovementCount,
      complete: invalidDateMovementCount === 0 && invalidAmountMovementCount === 0,
      openingOnlyNoMove,
    };
  }

  function makeTable(headers, rows) {
    const wrap = document.createElement('div');
    wrap.className = 'adv-tbl-wrap';
    const tbl = document.createElement('table');
    tbl.className = 'adv-tbl';
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    for (const h of headers) { const th = document.createElement('th'); th.textContent = h; htr.appendChild(th); }
    thead.appendChild(htr); tbl.appendChild(thead);
    const tbody = document.createElement('tbody');
    if (!rows.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = headers.length; td.style.textAlign = 'center'; td.textContent = 'لا توجد بيانات.';
      tr.appendChild(td); tbody.appendChild(tr);
    } else {
      for (const r of rows) {
        const tr = document.createElement('tr');
        for (const cell of r) {
          const td = document.createElement('td');
          if (cell instanceof Node) td.appendChild(cell);
          else td.textContent = String(cell ?? '');
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
    }
    tbl.appendChild(tbody); wrap.appendChild(tbl);
    return wrap;
  }

  root.HSBI_OPENING = { loadStore, saveStore, computeCustomerSummary };

  if (!root.HSBI_AREAS || typeof root.HSBI_AREAS.add !== 'function') return;

  root.HSBI_AREAS.add(
    'opening-balances',
    'الأرصدة الافتتاحية',
    'إدخال أرصدة أول المدة للموردين، ومخزون أول المدة للأصناف (الكمية × التكلفة)، والأرصدة الافتتاحية للخزنة والبنوك — مع جدول مقارنة قبل وبعد.',
    function (target, D, A) {
      const ro = isReadOnlyRole();
      const st = loadStore();
      const cs = computeCustomerSummary(D);
      const items = (D && Array.isArray(D.items)) ? D.items : [];
      const extSuppliers = (D && D.ext && D.ext.tables && Array.isArray(D.ext.tables.supplier)) ? D.ext.tables.supplier : [];

      if (ro) {
        const notice = A.block(target, 'وضع القراءة فقط', '');
        notice.append(A.node('p', 'حساب المندوب للقراءة فقط ولا يُسمح بإدخال أو تعديل الأرصدة الافتتاحية.', 'note warn'));
      }

      // Compute totals before / after
      const supTotal = r2(Object.values(st.suppliers).reduce((s, v) => s + num(v), 0));
      const itemsRecordedVal = r2(items.reduce((s, it) => s + Math.max(0, num(it.qty)) * Math.max(0, num(it.cost)), 0));
      const itemsOpeningVal = r2(Object.values(st.items).reduce((s, o) => s + (num(o.qty) * num(o.cost)), 0));
      const treasTotal = r2(st.treasuries.reduce((s, t) => s + num(t.amount), 0));

      // 1. Before/After Summary Table
      const sumBlock = A.block(target, 'جدول مقارنة الأرقام قبل وبعد التعديل', st.updatedAt ? ('آخر حفظ محلي: ' + st.updatedAt) : 'لم تُسجّل إدخالات افتتاحية بعد.');
      sumBlock.append(makeTable(
        ['المؤشر', 'قبل الإدخال (من الملف)', 'بعد الإدخال (المحفوظ)', 'الفرق'],
        [
          ['إجمالي أرصدة العملاء (المسجل بالملف)', fmt(cs.recordedTotal) + ' (' + cs.recordedPosCount + ' عميل موجب)', fmt(cs.recordedTotal) + ' (لا يُعدّل يدويًا)', '0.00'],
          ['أرصدة العملاء (أول المدة + فواتير − مرتجع − دائن − سداد)', fmt(cs.formulaTotalWithCred) + ' (' + cs.formulaPosCountWithCred + ' عميل موجب)', fmt(cs.formulaTotalWithCred), '0.00'],
          ['أرصدة أول المدة للموردين', '0.00 (غير متاح بالاستخراج الرقمي)', fmt(supTotal), fmt(supTotal)],
          ['مخزون أول المدة للأصناف (الكمية × التكلفة)', fmt(itemsRecordedVal) + ' (قيمة الرصيد الحالي بالملف)', fmt(itemsOpeningVal), fmt(itemsOpeningVal - itemsRecordedVal)],
          ['الرصيد الافتتاحي للخزنة والبنوك', '0.00 (غير متاح بالاستخراج الرقمي)', fmt(treasTotal), fmt(treasTotal)],
        ]
      ));

      if (cs.invalidDateMovementCount) {
        A.warn(sumBlock, 'يوجد ' + cs.invalidDateMovementCount + ' حركة بتاريخ غير صالح؛ إجماليات الأرصدة الافتتاحية والحركات المعروضة جزئية وتحتاج مراجعة قبل الاعتماد.');
      }
      if (cs.invalidAmountMovementCount) {
        A.warn(sumBlock, 'يوجد ' + cs.invalidAmountMovementCount + ' مبلغ افتتاحي أو حركة غير رقمي؛ لم يتم اعتباره صفرًا ويجب مراجعته قبل الاعتماد.');
      }

      // 2. Customers with opening balance and NO movements
      const noMoveBlock = A.block(target, 'عملاء برصيد أول المدة فقط بدون حركة (' + cs.openingOnlyNoMove.length + ')', 'يظهر بجانب كل عميل عبارة: رصيد أول المدة، مفيش حركة.');
      noMoveBlock.append(makeTable(
        ['الكود', 'العميل', 'الرصيد', 'الحالة'],
        cs.openingOnlyNoMove.map(x => [x.code, x.name, fmt(x.opening), x.label])
      ));

      // 3. Suppliers Opening Balance Input
      const supBlock = A.block(target, 'إدخال رصيد أول المدة للموردين', 'تُحفظ محليًا في المتصفح (خاصة بجهاز المالك/المدير) ولا تعدّل ملف الباك.');
      const supNames = extSuppliers.map(r => (Array.isArray(r) ? r.find(s => /[\u0600-\u06FFa-zA-Z]/.test(String(s || ''))) : null)).filter(Boolean);
      const uniqueSups = Array.from(new Set(supNames.concat(Object.keys(st.suppliers))));
      const supForm = A.node('div', '', '');
      supForm.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px;';
      const supNameIn = document.createElement('input'); supNameIn.placeholder = 'اسم المورد...'; supNameIn.disabled = ro;
      supNameIn.style.cssText = 'flex:1;min-width:160px;padding:7px 10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      const supAmtIn = document.createElement('input'); supAmtIn.type = 'number'; supAmtIn.step = '0.01'; supAmtIn.placeholder = 'رصيد أول المدة'; supAmtIn.disabled = ro;
      supAmtIn.style.cssText = 'width:150px;padding:7px 10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      const supBtn = document.createElement('button'); supBtn.type = 'button'; supBtn.className = 'btn'; supBtn.textContent = 'حفظ للمورد'; supBtn.disabled = ro;
      supBtn.onclick = () => {
        const name = supNameIn.value.trim();
        if (!name) return;
        st.suppliers[name] = r2(supAmtIn.value);
        saveStore(st);
        root.HSBI_AREAS.open('opening-balances');
      };
      supForm.append(supNameIn, supAmtIn, supBtn);
      supBlock.append(supForm);
      supBlock.append(makeTable(
        ['المورد', 'رصيد أول المدة'],
        uniqueSups.slice(0, 100).map(name => [name, fmt(st.suppliers[name] || 0)])
      ));

      // 4. Item Opening Inventory (Qty * Cost)
      const itBlock = A.block(target, 'إدخال مخزون أول المدة لكل صنف (الكمية × التكلفة)', 'القيمة تُحسب تلقائيًا من الكمية × التكلفة دون تخمين.');
      const itForm = A.node('div', '', '');
      itForm.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px;';
      const itSel = document.createElement('select'); itSel.disabled = ro;
      itSel.style.cssText = 'flex:1;min-width:180px;padding:7px 10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      for (const it of items) {
        const opt = document.createElement('option');
        opt.value = String(it.code);
        opt.textContent = it.code + ' - ' + it.name;
        itSel.appendChild(opt);
      }
      const itQty = document.createElement('input'); itQty.type = 'number'; itQty.step = '0.01'; itQty.placeholder = 'الكمية'; itQty.disabled = ro;
      itQty.style.cssText = 'width:110px;padding:7px 10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      const itCost = document.createElement('input'); itCost.type = 'number'; itCost.step = '0.01'; itCost.placeholder = 'التكلفة'; itCost.disabled = ro;
      itCost.style.cssText = 'width:110px;padding:7px 10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      const itBtn = document.createElement('button'); itBtn.type = 'button'; itBtn.className = 'btn'; itBtn.textContent = 'حفظ للصنف'; itBtn.disabled = ro;
      itBtn.onclick = () => {
        const code = itSel.value;
        if (!code) return;
        const found = items.find(x => String(x.code) === code);
        st.items[code] = { name: found ? found.name : code, qty: num(itQty.value), cost: num(itCost.value) };
        saveStore(st);
        root.HSBI_AREAS.open('opening-balances');
      };
      itForm.append(itSel, itQty, itCost, itBtn);
      itBlock.append(itForm);
      itBlock.append(makeTable(
        ['كود', 'الصنف', 'كمية أول المدة', 'التكلفة', 'القيمة (كمية×تكلفة)'],
        Object.entries(st.items).map(([code, o]) => [code, o.name || code, fmt(o.qty), fmt(o.cost), fmt(num(o.qty) * num(o.cost))])
      ));

      // 5. Treasury & Bank Opening Balances
      const trBlock = A.block(target, 'إدخال الرصيد الافتتاحي للخزنة والبنوك', 'أضف الخزنة أو الحساب البنكي ورصيده الافتتاحي.');
      const trForm = A.node('div', '', '');
      trForm.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px;';
      const trName = document.createElement('input'); trName.placeholder = 'اسم الخزنة / البنك...'; trName.disabled = ro;
      trName.style.cssText = 'flex:1;min-width:160px;padding:7px 10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      const trType = document.createElement('select'); trType.disabled = ro;
      trType.style.cssText = 'padding:7px 10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      ['خزنة', 'بنك'].forEach(t => { const o = document.createElement('option'); o.value = t; o.textContent = t; trType.appendChild(o); });
      const trAmt = document.createElement('input'); trAmt.type = 'number'; trAmt.step = '0.01'; trAmt.placeholder = 'الرصيد الافتتاحي'; trAmt.disabled = ro;
      trAmt.style.cssText = 'width:150px;padding:7px 10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);';
      const trBtn = document.createElement('button'); trBtn.type = 'button'; trBtn.className = 'btn'; trBtn.textContent = 'حفظ الحساب'; trBtn.disabled = ro;
      trBtn.onclick = () => {
        const name = trName.value.trim();
        if (!name) return;
        const idx = st.treasuries.findIndex(x => x.name === name);
        if (idx >= 0) st.treasuries[idx] = { name, type: trType.value, amount: r2(trAmt.value) };
        else st.treasuries.push({ name, type: trType.value, amount: r2(trAmt.value) });
        saveStore(st);
        root.HSBI_AREAS.open('opening-balances');
      };
      trForm.append(trName, trType, trAmt, trBtn);
      trBlock.append(trForm);
      trBlock.append(makeTable(
        ['الحساب', 'النوع', 'الرصيد الافتتاحي'],
        st.treasuries.map(t => [t.name, t.type, fmt(t.amount)])
      ));
    }
  );
})(typeof window !== 'undefined' ? window : globalThis);
