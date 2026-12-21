/* تشخيص النسخة: أربع تحققات على النسخة المحمّلة على الجهاز نفسه.
   كل حاجة بتتحسب من البيانات المعروضة؛ مفيش أي إرسال لأي مكان. */
(function (root) {
  'use strict';
  function D() { try { return (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || null; } catch (e) { return null; } }
  function n(v) { var x = Number(v); return isFinite(x) ? x : 0; }
  function money(v) { return Math.round(n(v) * 100) / 100; }
  function fmt(v) { var x = money(v); return x.toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function allInvoices(d) { return (d && (d.allInvoices || d.invoices)) || []; }

  /* ٠) مطابقة الأرقام: نفس دالة الشاشات، عشان أي رقم في التقرير يبقى قابل للمقارنة
     مع شاشة المبيعات. لو الاتنين اختلفوا بنقولها صريح. */
  function checkIntegrity(d) {
    var m = d.meta || {}, from = m.period_from, to = m.period_to;
    var list = allInvoices(d), gross = 0, back = 0, nSale = 0, nBack = 0, bad = 0;
    for (var i = 0; i < list.length; i++) {
      var v = list[i], t = Number(v.total);
      if (!isFinite(t)) { bad++; continue; }
      if (v.kind === 'sale') { gross += t; nSale++; }
      else if (v.kind === 'saleback') { back += t; nBack++; }
    }
    var net = gross - back;
    var ref = null;
    try { ref = root.HSBI_COMPARE && root.HSBI_COMPARE.summarize ? root.HSBI_COMPARE.summarize(d, from, to) : null; } catch (e) { ref = null; }
    var refNet = ref && ref.sales != null ? Number(ref.sales) : null;
    var same = refNet == null ? null : Math.abs(refNet - net) < 0.02;
    var verdict = same === null ? 'مقارنة الشاشة غير متاحة للفترة دي.' : (same ? 'مطابق لصافي البيع اللي الشاشة بتحسبه.' : 'مختلف عن الشاشة — ما تعتمدش الأرقام دي.');
    return [
      '٠) مطابقة الأرقام (' + (from || '—') + ' إلى ' + (to || '—') + '): ' + verdict,
      '   إجمالي البيع ' + fmt(gross) + ' · مرتجعات ' + fmt(back) + ' · صافي ' + fmt(net) + ' · ' + nSale + ' بيع و' + nBack + ' مرتجع' + (bad ? (' · ' + bad + ' سطر مبلغه غير صالح') : ''),
      refNet == null ? '' : ('   صافي البيع من دالة الشاشة: ' + fmt(refNet)),
      '   المصدر: نفس البيانات اللي الشاشات بتعرضها، مش قارئ فهرس القاعدة.'
    ].filter(Boolean).join('\n');
  }

  /* سطور «رصيد سابق» المستثناة من رصيد العميل: عدد وقيمة وتحذير ظاهر.
     الاستثناء بنيوي (رأس بمبلغ بلا سطور أصناف) + نص مطابق، ولو الرقم كبير بيظهر تنبيه. */
  function checkOpeningRows(d) {
    var A = root.HSBI_ACCOUNTS;
    var st = A && A.openingRowsStats ? A.openingRowsStats(d) : { count: 0, value: 0, rows: [] };
    var gross = 0;
    var list = allInvoices(d);
    for (var i = 0; i < list.length; i++) { var t = Number(list[i].total); if (isFinite(t)) gross += t; }
    var pct = gross > 0 ? Math.abs(st.value) / gross * 100 : 0;
    var big = st.count > 50 || pct > 1;
    var head = st.count
      ? ('مستثناة من رصيد العميل: ' + st.count + ' سطر · صافي ' + fmt(st.value) + (pct ? (' (' + (Math.round(pct * 10) / 10) + '% من إجمالي المبالغ)') : '') + '. الافتتاحي متاخد من العمود مرة واحدة.')
      : ((d.openings || []).length ? 'مفيش سطر «رصيد سابق» اتعرّف عليه، والافتتاحي متاخد من عمود ' + (d.openings || []).length + ' عميل.' : 'مفيش سطور رصيد سابق ولا أرصدة افتتاحية في النسخة.');
    var lines = ['٠ب) رصيد سابق: ' + head];
    if (st.count && st.rows.length) {
      lines.push('   أمثلة: ' + st.rows.map(function (r) { return 'فاتورة ' + (r.number || '—') + (r.date ? (' · ' + r.date) : '') + (r.customer ? (' · ' + r.customer) : ''); }).join(' · '));
    }
    if (big) lines.push('   تنبيه: الرقم كبير — راجع إن دي سطور افتتاحية فعلًا (رأس بمبلغ ومفيش أصناف) قبل ما تعتمد أرصدة العملاء.');
    return lines.join('\n');
  }

  /* ١) إشارة سطور المرتجع: البرنامج بيخزّن المرتجع بالموجب ولا بالسالب؟ */
  function checkReturns(d) {
    var sale = { n: 0, debtor: 0, creditor: 0 }, back = { n: 0, debtor: 0, creditor: 0 };
    for (var i = 0; i < allInvoices(d).length; i++) {
      var v = allInvoices(d)[i];
      var t = v.kind === 'saleback' ? back : (v.kind === 'sale' ? sale : null);
      if (!t) continue;
      t.n++; t.debtor += n(v.debtor); t.creditor += n(v.creditor);
    }
    var verdict;
    if (!back.n) verdict = 'مفيش سطور مرتجع في النسخة.';
    else if (back.debtor > 0) verdict = 'المرتجع مخزّن بالموجب (debit موجب) — لازم يتعامل بالسالب في الحساب.';
    else if (back.creditor > 0) verdict = 'المرتجع مخزّن كدائن (credit موجب) — سالب على حساب العميل، وبيتخصم صح.';
    else verdict = 'سطور المرتجع ملهاش مبالغ مسجلة.';
    return [
      '١) إشارة المرتجع: ' + verdict,
      '   بيع: ' + sale.n + ' فاتورة · مدين ' + fmt(sale.debtor) + ' · دائن ' + fmt(sale.creditor),
      '   مرتجع: ' + back.n + ' فاتورة · مدين ' + fmt(back.debtor) + ' · دائن ' + fmt(back.creditor)
    ].join('\n');
  }

  /* ٢) الخصم: هل debtor قبل الخصم ولا بعده؟ */
  function checkDiscount(d) {
    var withDisc = 0, before = 0, after = 0, neither = 0, sample = '';
    var list = allInvoices(d);
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      var disc = n(v.discount);
      if (!(disc > 0.005)) continue;
      var total = Number(v.total), deb = Number(v.debtor);
      if (!isFinite(total) || !isFinite(deb)) continue;
      withDisc++;
      if (Math.abs(deb - total) <= 0.02) before++;
      else if (Math.abs(deb - (total - disc)) <= 0.02) after++;
      else { neither++; if (!sample) sample = 'فاتورة ' + (v.number || '') + ': إجمالي ' + fmt(total) + ' · خصم ' + fmt(disc) + ' · مدين ' + fmt(deb); }
    }
    if (!withDisc) return '٢) الخصم: مفيش فواتير فيها خصم في النسخة، فالفرق مش مؤثر.';
    var verdict = before > after ? 'debtor = الإجمالي قبل الخصم.' : (after > before ? 'debtor = الإجمالي بعد الخصم.' : 'مفيش ترجيح.');
    return ['٢) الخصم: ' + verdict + ' (' + withDisc + ' فاتورة فيها خصم · قبل ' + before + ' · بعد ' + after + (neither ? (' · مش مطابق ' + neither) : '') + ')',
      sample ? ('   مثال: ' + sample) : ''].filter(Boolean).join('\n');
  }

  /* ٣) الخزنة: kazna_move ولا kazna2؟ */
  function checkTreasury(d) {
    var t = d && d.treasury;
    if (!t || !t.blocks) return '٣) الخزنة: جدول الخزنة مش مقروء من النسخة دي (مفيش حركة نقدية).';
    var a = t.blocks.cash, b = t.blocks.cash2;
    var line = function (label, x) {
      if (!x || !x.ok) return label + ': غير موجود أو غير مقروء' + (x && x.unreadable ? (' (' + x.unreadable + ' سطر تاريخه غير صالح)') : '') + '.';
      return label + ': ' + (x.rows || 0) + ' حركة · من ' + (x.first || '—') + ' إلى ' + (x.last || '—') + (x.unreadable ? (' · ' + x.unreadable + ' سطر غير مقروء') : '');
    };
    var verdict;
    if (a && a.ok && b && b.ok) {
      var la = String(a.last || ''), lb = String(b.last || '');
      verdict = la === lb ? 'الاتنين بنفس آخر تاريخ — محتاج مراجعة يدوية.' : ('الأحدث: ' + (la > lb ? 'kazna_move' : 'kazna2') + '. نستخدم الأحدث بس وممنوع جمعهم.');
    } else if (a && a.ok) verdict = 'الشغّال: kazna_move (kazna2 مش موجود).';
    else if (b && b.ok) verdict = 'الشغّال: kazna2 (kazna_move مش موجود).';
    else verdict = 'مفيش جدول خزنة فيه حركة.';
    return ['٣) الخزنة: ' + verdict, '   ' + line('kazna_move', a), '   ' + line('kazna2', b)].join('\n');
  }

  /* ٥) التكلفة والربح: هل السطور جايبة price_buy المسجّل؟ وهل معادلة الربح متحققة؟ */
  function checkCostProfit(d) {
    var ext = (d && d.ext) || {};
    var cal = ext.price_buy_calibration || null;
    var withCost = 0, total = 0, profit = 0, unknown = 0, placeholder = 0;
    var list = allInvoices(d);
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (!v || (v.kind !== 'sale' && v.kind !== 'saleback') || !Array.isArray(v.lines)) continue;
      for (var j = 0; j < v.lines.length; j++) {
        var l = v.lines[j];
        total++;
        var pb = Number(l.price_buy);
        if (!isFinite(pb) || pb <= 0) { unknown++; continue; }
        /* البرنامج بيكتب 590 على سطور كتير كقيمة بديلة — مش تكلفة، فمش بتدخل الربح. */
        if (pb === 590) { placeholder++; continue; }
        withCost++;
        var amt = Number(l.line_total != null ? l.line_total : (Number(l.qty) || 0) * (Number(l.price) || 0));
        if (isFinite(amt)) profit += (v.kind === 'saleback' ? -1 : 1) * (amt - pb * (Number(l.qty) || 0));
      }
    }
    var pct = total ? Math.round(withCost / total * 1000) / 10 : 0;
    var calTxt = cal
      ? (cal.confident ? ('معادلة الربح متحققة على ' + cal.matched + ' من ' + cal.total + ' سطر (' + Math.round((cal.rate || 0) * 100) + '%) — التكلفة مقروءة من السطر.')
        : ('معادلة الربح مش متحققة (' + (cal.total || 0) + ' سطر متاح) — التكلفة مش مؤكدة.' + (cal.reject ? (' السبب: ' + cal.reject) : '') + (cal.plausible_rate != null ? (' · تكلفة منطقية في ' + Math.round(cal.plausible_rate * 100) + '% من السطور') : '')))
      : 'مفيش معايرة تكلفة في النسخة دي.';
    return [
      '٥) التكلفة والربح: ' + calTxt,
      '   سطور بيع بتكلفة مسجّلة: ' + withCost + ' من ' + total + ' (' + pct + '%)' + (unknown ? (' · ' + unknown + ' سطر تكلفته غير متاحة') : '') + (placeholder ? (' · ' + placeholder + ' سطر بتكلفة 590 (قيمة بديلة في البرنامج، مستثناة من الربح)') : ''),
      withCost ? ('   مجمل الربح من التكلفة المسجّلة: ' + fmt(profit) + ' (قبل خصم الفاتورة، والمرتجعات بالسالب)') : ''
    ].filter(Boolean).join('\n');
  }

  /* ٤) المخزون السالب */
  function checkStock(d) {
    var b = d && d.inventory && d.inventory.balances;
    if (!b || !Array.isArray(b.rows)) return '٤) المخزون: أرصدة المخزون مش موجودة في النسخة.';
    var neg = [], sum = 0;
    for (var i = 0; i < b.rows.length; i++) {
      var r = b.rows[i], q = Number(r.qty);
      if (isFinite(q) && q < 0) { neg.push(r); sum += q; }
    }
    neg.sort(function (x, y) { return Number(x.qty) - Number(y.qty); });
    var top = neg.slice(0, 5).map(function (r) { return (r.name || r.code) + ' ' + fmt(r.qty); }).join(' · ');
    var src = b.source === 'movement'
      ? 'المصدر: سطور الحركة (افتتاحي + داخل − خارج) مع استثناء «خدمة»'
      : 'المصدر: جدول inventory — البرنامج نفسه مش بيقراه، فالأرقام للمراجعة بس';
    return ['٤) المخزون السالب: ' + neg.length + ' صنف · إجمالي ' + fmt(sum) + ' وحدة (' + src + ').',
      top ? ('   أولهم: ' + top) : ''].filter(Boolean).join('\n');
  }

  function report() {
    var d = D();
    if (!d || !allInvoices(d).length) return 'مفيش نسخة محمّلة على الجهاز. ارفع النسخة الأول من تبويب «رفع النسخة» وبعدها شغّل التشخيص.';
    var head = 'تشخيص النسخة' + (d.meta && d.meta.source ? (' — ' + d.meta.source) : '') + '\n' +
      'الفترة: ' + ((d.meta && d.meta.period_from) || '—') + ' إلى ' + ((d.meta && d.meta.period_to) || '—') + ' · ' + allInvoices(d).length + ' فاتورة';
    var body = [checkIntegrity(d), checkOpeningRows(d), checkReturns(d), checkDiscount(d), checkTreasury(d), checkStock(d), checkCostProfit(d)];
    return head + '\n\n' + body.join('\n\n');
  }

  function mount() {
    var out = document.getElementById('diagOut');
    if (!out) return;
    var run = document.getElementById('diagRun'), cp = document.getElementById('diagCopy');
    if (run && !run.onclick) run.onclick = mount;
    if (cp && !cp.onclick) cp.onclick = copy;
    out.textContent = report();
    out.dataset.ready = '1';
  }

  function copy() {
    var out = document.getElementById('diagOut');
    var note = document.getElementById('diagNote');
    if (!out) return;
    var txt = out.textContent || '';
    function done() { if (note) { note.textContent = 'اتنسخ. ابعته زي ما هو.'; setTimeout(function () { note.textContent = ''; }, 2500); } }
    function fallback() {
      try {
        var r = document.createRange(); r.selectNodeContents(out);
        var sel = root.getSelection(); sel.removeAllRanges(); sel.addRange(r);
        document.execCommand('copy');
        done();
      } catch (e) { if (note) note.textContent = 'مش قادر أنسخ تلقائيًا — حدّد النص وانسخه بنفسك.'; }
    }
    if (root.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, fallback);
    } else fallback();
  }

  root.HSBI_DIAG = { report: report, mount: mount, copy: copy };
})(typeof window !== 'undefined' ? window : globalThis);
