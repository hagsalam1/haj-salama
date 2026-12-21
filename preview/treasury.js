/* treasury.js — قسم «الخزنة والبنوك»: النقدية والبنوك والشيكات والمصروفات.
   كل رقم هنا مقروء من جداول الباك أب بالاسم (kzna / kazna_move / bank / bank_move /
   shek / expenses / expenses2 / solf) عن طريق قارئ الفهرس hs-bak.js.
   القواعد: جدول مش موجود أو عمود ناقص = القسم يقولها صريح ويتوقف الرقم المعتمد عليه،
   وممنوع صفر صامت. جدول موجود وفاضي = «مفيش حركة مسجلة»، وده مش خطأ. */
(function (root) {
  'use strict';

  var PAGE = 8192;
  var LAST = null;          /* آخر ملخص محسوب، عشان الشاشة تفتح بسرعة */
  var OPEN = {};            /* اللي المستخدم فاتحه (شهر/نوع مصروف) */

  function money(v) {
    if (root.HSBI_FMT_MONEY) return root.HSBI_FMT_MONEY(v);
    var n = Number(v);
    return isFinite(n) ? String(Math.round(n * 100) / 100) : '—';
  }
  function count(v) { return Number(v || 0).toLocaleString('en-US'); }
  function num(v) {
    var n = parseFloat(String(v == null ? '' : v).replace(/,/g, ''));
    return isFinite(n) ? n : 0;
  }
  function monthOf(v) {
    var s = String(v == null ? '' : v).trim();
    var m = s.match(/^(\d{4})[\/\-](\d{1,2})/);
    if (m) return m[1] + '-' + (m[2].length < 2 ? '0' + m[2] : m[2]);
    return '';
  }
  var MONTH_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function monthLabel(m) {
    var p = String(m || '').split('-');
    if (p.length !== 2) return m || '—';
    var i = parseInt(p[1], 10) - 1;
    return (MONTH_AR[i] || p[1]) + ' ' + p[0];
  }

  /* أسماء الأعمدة بنفس فكرة schema-guard: مطابقة بالاسم مع بدائل شائعة. */
  function pick(row, names) {
    if (!row) return undefined;
    for (var i = 0; i < names.length; i++) {
      var k = Object.keys(row).find(function (c) { return c.toLowerCase() === String(names[i]).toLowerCase(); });
      if (k !== undefined) return row[k];
    }
    return undefined;
  }

  function empty(reason) { return { ok: false, reason: reason, rows: [] }; }

  function readTable(db, aliases) {
    var names = db.tableNames || [];
    var map = new Map(names.map(function (n) { return [String(n).toLowerCase(), n]; }));
    for (var i = 0; i < aliases.length; i++) {
      var hit = map.get(String(aliases[i]).toLowerCase());
      if (hit) return { name: hit, rows: db.readRows(hit).rows };
    }
    return null;
  }

  function build(db) {
    var out = { ok: true, blocks: {}, notes: [] };

    /* ---------- الخزنة: الحركة ---------- */
    var mv = readTable(db, ['kazna_move', 'kzna_move', 'kazna_moves', 'cash_move']);
    if (!mv) {
      out.blocks.cash = empty('جدول حركة الخزنة (kazna_move) مش موجود في النسخة دي، فمفيش أرقام نقدية معروضة.');
    } else {
      var rows = mv.rows || [];
      var tin = 0, tout = 0, months = new Map(), perCode = new Map(), dates = [];
      var detail = [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var w = num(pick(r, ['kz_wared', 'wared', 'cash_in', 'in']));
        var s = num(pick(r, ['kz_sader', 'sader', 'cash_out', 'out']));
        var d = String(pick(r, ['kz_date', 'date']) || '');
        var code = String(pick(r, ['kz_cod', 'kazna_cod', 'vault_cod']) == null ? '' : pick(r, ['kz_cod', 'kazna_cod', 'vault_cod']));
        tin += w; tout += s;
        var m = monthOf(d);
        if (m) {
          var mm = months.get(m) || { m: m, in: 0, out: 0, n: 0 };
          mm.in += w; mm.out += s; mm.n++; months.set(m, mm);
          dates.push(d);
        }
        var cc = perCode.get(code) || { code: code, in: 0, out: 0, n: 0 };
        cc.in += w; cc.out += s; cc.n++; perCode.set(code, cc);
        detail.push([d, w, s]);
      }
      dates.sort();
      out.blocks.cash = {
        ok: true, table: mv.name, rows: rows.length,
        in: tin, out: tout, net: tin - tout,
        first: dates[0] || '', last: dates[dates.length - 1] || '',
        months: Array.from(months.values()).sort(function (a, b) { return a.m < b.m ? 1 : -1; }),
        codes: Array.from(perCode.values()).sort(function (a, b) { return (b.in + b.out) - (a.in + a.out); }),
        detail: detail
      };
      if (!rows.length) out.notes.push('جدول حركة الخزنة موجود في النسخة بس مفيهوش أي حركة مسجلة.');
    }

    /* ---------- الخزنة التانية (kazna2) ---------- */
    /* البرنامج بيقرا من كذا جدول خزنة في شاشات مختلفة. بنقرا الاتنين وبنقول
       أنهي واحد فيهم أحدث حركة، وممنوع نجمعهم. */
    var mv2 = readTable(db, ['kazna2', 'kzna2', 'cash_move2']);
    if (!mv2) {
      out.blocks.cash2 = empty('جدول kazna2 مش موجود في النسخة دي.');
    } else {
      var rows2 = mv2.rows || [], d2 = [], t2 = 0, bad2 = 0;
      var isoDate = function (x) { var t = String(x || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) && Number.isFinite(Date.parse(t + 'T00:00:00Z')) ? t : ''; };
      for (var j = 0; j < rows2.length; j++) {
        var r2 = rows2[j];
        var dd = isoDate(pick(r2, ['kz_date', 'date']));
        if (dd) d2.push(dd); else bad2++;
        t2 += num(pick(r2, ['kz_wared', 'wared', 'cash_in', 'in'])) - num(pick(r2, ['kz_sader', 'sader', 'cash_out', 'out']));
      }
      d2.sort();
      /* سطور التاريخ فيها غير مقروء = السجل اتقرا غلط، فما نعتمدش عليه. */
      out.blocks.cash2 = { ok: bad2 < rows2.length && rows2.length > 0, table: mv2.name, rows: rows2.length, unreadable: bad2, first: d2[0] || '', last: d2[d2.length - 1] || '', net: t2 };
    }

    /* ---------- أسماء الخزن ---------- */
    var vz = readTable(db, ['kzna', 'kazna', 'vaults', 'cash_box']);
    if (!vz) out.blocks.vaults = empty('جدول أسماء الخزن (kzna) مش موجود في النسخة دي.');
    else out.blocks.vaults = {
      ok: true, table: vz.name, rows: (vz.rows || []).length,
      items: (vz.rows || []).map(function (r) {
        return {
          code: pick(r, ['kz_cod', 'kazna_cod', 'id_kazna']),
          name: String(pick(r, ['kz_name', 'kazna_name', 'name']) || 'خزنة بدون اسم'),
          balance: num(pick(r, ['kz_rsed', 'balance', 'raseed']))
        };
      })
    };

    /* ---------- البنوك ---------- */
    var bk = readTable(db, ['bank', 'banks']);
    var bm = readTable(db, ['bank_move', 'bank_moves', 'bank_transactions']);
    var bkRows = bk ? (bk.rows || []) : null;
    var bmRows = bm ? (bm.rows || []) : null;
    out.blocks.banks = {
      ok: !!(bk || bm),
      accounts: bkRows ? bkRows.length : 0,
      moves: bmRows ? bmRows.length : 0,
      hasAccountsTable: !!bk, hasMovesTable: !!bm,
      items: (bkRows || []).map(function (r) {
        return {
          code: pick(r, ['bank_cod', 'code']),
          name: String(pick(r, ['bank_name', 'name']) || 'حساب بدون اسم'),
          balance: num(pick(r, ['rsed', 'balance']))
        };
      }),
      movesIn: (bmRows || []).reduce(function (a, r) { return a + num(pick(r, ['kz_wared', 'wared'])); }, 0),
      movesOut: (bmRows || []).reduce(function (a, r) { return a + num(pick(r, ['kz_sader', 'sader'])); }, 0),
      reason: (!bk && !bm) ? 'جداول البنوك (bank / bank_move) مش موجودة في النسخة دي.' : ''
    };

    /* ---------- الشيكات ---------- */
    var sh = readTable(db, ['shek', 'cheques', 'cheque', 'shik', 'shek2']);
    if (!sh) out.blocks.cheques = empty('جدول الشيكات (shek) مش موجود في النسخة دي، فمفيش أرقام شيكات معروضة.');
    else {
      var items = (sh.rows || []).map(function (r) {
        return {
          number: String(pick(r, ['num', 'shek_num', 'number']) || ''),
          kind: String(pick(r, ['dat1', 'kind', 'type']) || ''),
          amount: num(pick(r, ['mplg', 'amount', 'value'])),
          bank: pick(r, ['bank_cod', 'bank']),
          note: pick(r, ['nots', 'notes'])
        };
      });
      out.blocks.cheques = {
        ok: true, table: sh.name, rows: items.length,
        total: items.reduce(function (a, x) { return a + x.amount; }, 0), items: items
      };
    }

    /* ---------- المصروفات ---------- */
    var ex = readTable(db, ['expenses2', 'expenses_move', 'expenses']);
    var exTypes = readTable(db, ['expenses', 'expenses_types', 'expenses_list']);
    if (!ex) out.blocks.expenses = empty('جدول حركة المصروفات (expenses2) مش موجود في النسخة دي.');
    else {
      var typeNames = new Map();
      if (exTypes && exTypes.name !== ex.name) {
        (exTypes.rows || []).forEach(function (r) {
          var c = pick(r, ['expenses_cod', 'code', 'id']);
          var n = pick(r, ['expenses_name', 'name']);
          if (c != null && n) typeNames.set(String(c), String(n));
        });
      }
      var byType = new Map(), byMonth = new Map(), total = 0, list = [];
      (ex.rows || []).forEach(function (r) {
        var a = num(pick(r, ['expenses2_amount', 'amount', 'value']));
        var t = String(pick(r, ['expenses2_type', 'type', 'kind']) == null ? '' : pick(r, ['expenses2_type', 'type', 'kind']));
        var d = String(pick(r, ['expenses2_date', 'date']) || '');
        total += a;
        var tt = byType.get(t) || { code: t, name: typeNames.get(t) || ('نوع ' + (t || 'غير محدد')), amount: 0, n: 0 };
        tt.amount += a; tt.n++; byType.set(t, tt);
        var m = monthOf(d);
        if (m) byMonth.set(m, (byMonth.get(m) || 0) + a);
        list.push({ date: d, type: t, amount: a, details: String(pick(r, ['expenses2_details', 'details']) || '') });
      });
      out.blocks.expenses = {
        ok: true, table: ex.name, rows: (ex.rows || []).length, total: total,
        byType: Array.from(byType.values()).sort(function (a, b) { return b.amount - a.amount; }),
        byMonth: Array.from(byMonth.entries()).sort(function (a, b) { return a[0] < b[0] ? 1 : -1; }).map(function (e) { return { m: e[0], amount: e[1] }; }),
        typesKnown: typeNames.size > 0, items: list
      };
      if (!typeNames.size) out.notes.push('أسماء بنود المصروفات مش مقروءة في النسخة دي، فالبنود معروضة بأرقامها.');
    }

    /* ---------- التحويل بين الخزن ---------- */
    var tw = readTable(db, ['kz_tahweel', 'kazna_transfer', 'vault_transfer']);
    if (!tw) out.blocks.transfers = empty('جدول التحويل بين الخزن (kz_tahweel) مش موجود في النسخة دي.');
    else {
      var titems = (tw.rows || []).map(function (r) {
        return {
          amount: num(pick(r, ['mplg', 'amount', 'value'])),
          from: String(pick(r, ['men', 'from', 'from_vault']) || ''),
          to: String(pick(r, ['ela', 'to', 'to_vault']) || ''),
          date: String(pick(r, ['date', 'kz_date']) || ''),
          note: String(pick(r, ['byan', 'note']) || '')
        };
      });
      out.blocks.transfers = {
        ok: true, table: tw.name, rows: titems.length,
        total: titems.reduce(function (a, x) { return a + x.amount; }, 0), items: titems
      };
    }

    /* ---------- السلف ---------- */
    var sf = readTable(db, ['solf', 'salaf', 'advances']);
    if (!sf) out.blocks.solf = empty('جدول السلف (solf) مش موجود في النسخة دي.');
    else {
      /* المبلغ مقروء؟ أي قيمة كسرية غريبة (أقل من قرش وأكبر من صفر) أو رقم ضخم
         معناها إن العمود مش متفكوك صح، فبنقولها صريح بدل ما نعرض أرقام غلط. */
      var amtOk = (sf.rows || []).length > 0 && (sf.rows || []).every(function (r) {
        var n = Number(pick(r, ['mplg', 'amount']));
        if (!isFinite(n)) return false;
        if (Math.abs(n) >= 1e12) return false;
        if (n > 0 && n < 0.01) return false;
        return true;
      });
      out.blocks.solf = {
        ok: amtOk, table: sf.name, rows: (sf.rows || []).length,
        reason: amtOk ? '' : 'عمود المبلغ في جدول السلف (solf) مش مقروء بشكل موثوق في النسخة دي، فمفيش أرقام سلف معروضة. عدد الحركات المسجلة: ' + count((sf.rows || []).length) + '.'
      };
    }
    return out;
  }

  async function load(file) {
    if (!root.HSBAK) throw new Error('قارئ الفهرس مش محمّل.');
    var db = await root.HSBAK.open(file);
    LAST = build(db);
    LAST.fileName = file && file.name ? file.name : '';
    return LAST;
  }

  /* ---------- العرض ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  /* سطر تفاصيل: بنحط الأرقام جوه bdi عشان السالب يظهر في مكانه الصح في RTL. */
  function metaLine(parts) {
    var d = el('div', 'logmeta');
    parts.forEach(function (p) {
      if (p && typeof p === 'object' && p.num) {
        var bd = el('bdi'); bd.dir = 'ltr'; bd.textContent = p.num;
        d.append(bd);
      } else d.append(document.createTextNode(String(p)));
    });
    return d;
  }
  function card(title, sub) {
    var c = el('div', 'card');
    if (title) c.append(el('h2', '', title));
    if (sub) c.append(el('p', 'hint', sub));
    return c;
  }
  /* بنستخدم نفس كارت الأرقام الموجود في المنصة (.kpi) عشان التصميم يفضل واحد. */
  function stat(label, value, cls) {
    var b = el('div', 'kpi');
    b.append(el('div', 'lab', label));
    var v = el('div', 'val' + (cls === 'neg' ? ' debt' : cls === 'pos' ? ' ok' : ''));
    var bd = el('bdi'); bd.dir = 'ltr'; bd.textContent = value;
    v.append(bd);
    b.append(v);
    return b;
  }
  function statsWrap() { return el('div', 'grid dash-kpis'); }
  function note(text, cls) { return el('p', 'note ' + (cls || 'warn'), text); }

  function render(target) {
    if (!target) return;
    target.replaceChildren();
    var T = LAST;
    if (!T) {
      var c0 = card('الخزنة والبنوك');
      c0.append(note('اقرأ نسخة .bak الأول، وبعدها القسم ده بيعرض النقدية والبنوك والشيكات والمصروفات من نفس النسخة.'));
      target.append(c0);
      return;
    }

    /* النقدية */
    var cash = T.blocks.cash || {};
    var c1 = card('النقدية (حركة الخزنة)', cash.ok
      ? 'المصدر: جدول ' + cash.table + ' · ' + count(cash.rows) + ' حركة · من ' + (cash.first || '—') + ' إلى ' + (cash.last || '—')
      : '');
    if (!cash.ok) { c1.append(note(cash.reason || 'الخزنة مش متاحة.')); target.append(c1); }
    else {
      var grid = statsWrap();
      grid.append(
        stat('إجمالي الوارد', money(cash.in), 'pos'),
        stat('إجمالي الصادر', money(cash.out), 'neg'),
        stat('الصافي', money(cash.net), cash.net < 0 ? 'neg' : 'pos'),
        stat('عدد الحركات', count(cash.rows))
      );
      c1.append(grid);
      c1.append(note('الصافي هنا مش رصيد درج: الجدول بيسجل الحركة يوم بيوم، والرصيد الافتتاحي مش مسجل في النسخة (جدول الخزن فيه الأسماء بس).'));
      if (cash.months && cash.months.length) {
        var head = el('div', 'logtop');
        head.append(el('strong', '', 'الحركة بالشهر'), el('span', 'hint', 'دوس على الشهر تشوف حركاته'));
        c1.append(head);
        var list = el('div', 'loglist');
        var monthRow = function (m) {
          var row = el('button', 'logrow logbtn');
          row.type = 'button';
          var top = el('div', 'logtop');
          top.append(el('span', 'logname', monthLabel(m.m)));
          var badge = el('span', 'logcount', count(m.n) + ' حركة');
          top.append(badge);
          var meta = metaLine(['وارد ', {num: money(m.in)}, ' · صادر ', {num: money(m.out)}, ' · الصافي ', {num: money(m.in - m.out)}]);
          row.append(top, meta);
          var box = el('div', 'logdetail hide');
          row.addEventListener('click', function () {
            if (!box.childElementCount) {
              var tbl = el('table', 'tbl');
              var th = el('thead'), tr = el('tr');
              ['التاريخ', 'وارد', 'صادر'].forEach(function (h) { tr.append(el('th', '', h)); });
              th.append(tr); tbl.append(th);
              var tb = el('tbody');
              var mine = (cash.detail || []).filter(function (d) { return monthOf(d[0]) === m.m; });
              mine.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; });
              mine.slice(0, 300).forEach(function (d) {
                var r = el('tr');
                r.append(el('td', '', d[0]), el('td', 'num', d[1] ? money(d[1]) : '—'), el('td', 'num', d[2] ? money(d[2]) : '—'));
                tb.append(r);
              });
              tbl.append(tb);
              box.append(tbl);
              if (mine.length > 300) box.append(el('p', 'hint', 'معروض أحدث 300 حركة من أصل ' + count(mine.length) + ' في الشهر ده.'));
            }
            box.classList.toggle('hide');
          });
          row.append(box);
          return row;
        };
        var shown = cash.months.slice(0, 6), restMonths = cash.months.slice(6);
        shown.forEach(function (m) { list.append(monthRow(m)); });
        if (restMonths.length) {
          var moreBtn = el('button', 'btn ghost', 'اعرض باقي الشهور (' + count(restMonths.length) + ')');
          moreBtn.type = 'button';
          moreBtn.addEventListener('click', function () {
            restMonths.forEach(function (m) { list.append(monthRow(m)); });
            moreBtn.remove();
          });
          list.append(moreBtn);
        }
        c1.append(list);
      }
      target.append(c1);
    }

    /* الخزن */
    var vz = T.blocks.vaults || {};
    var c2 = card('الخزن المسجلة');
    if (!vz.ok) c2.append(note(vz.reason || 'أسماء الخزن مش متاحة.'));
    else if (!vz.items || !vz.items.length) c2.append(note('جدول الخزن موجود بس مفيهوش خزن مسجلة.', 'ok'));
    else {
      var gl = el('div', 'loglist');
      vz.items.forEach(function (v) {
        var r = el('div', 'logrow');
        var top = el('div', 'logtop');
        top.append(el('span', 'logname', v.name), el('span', 'logcount', 'كود ' + (v.code == null ? '—' : v.code)));
        var meta = el('div', 'logmeta');
        meta.textContent = 'الرصيد المسجل في النسخة: ' + money(v.balance);
        r.append(top, meta);
        gl.append(r);
      });
      c2.append(gl);
      var anyBal = vz.items.some(function (v) { return v.balance != null && Number(v.balance) !== 0; });
      if (!anyBal) c2.append(note('الرصيد المسجل لكل خزنة صفر في النسخة دي، فأرصدة الخزن مش معروضة كأرقام.'));
      target.append(c2);
    }

    /* التحويل بين الخزن */
    var tw2 = T.blocks.transfers || {};
    var ct = card('التحويل بين الخزن');
    if (!tw2.ok) ct.append(note(tw2.reason || 'جدول التحويل بين الخزن مش متاح.'));
    else if (!tw2.rows) ct.append(note('مفيش تحويلات بين الخزن مسجلة في النسخة.', 'ok'));
    else {
      var gt = statsWrap();
      gt.append(stat('عدد التحويلات', count(tw2.rows)), stat('إجمالي المحوّل', money(tw2.total)));
      ct.append(gt);
      var tl2 = el('div', 'loglist');
      tw2.items.forEach(function (x) {
        var r = el('div', 'logrow'), top = el('div', 'logtop');
        top.append(el('span', 'logname', (x.from || '—') + ' ← ' + (x.to || '—')), el('span', 'logcount', money(x.amount)));
        r.append(top);
        r.append(metaLine([x.date || '—', x.note ? ' · ' + x.note : '']));
        tl2.append(r);
      });
      ct.append(tl2);
      ct.append(note('التحويل بين الخزن بيحرك فلوس من خزنة لخزنة، فمش وارد جديد للشركة ولا صادر: بيظهر هنا للتفسير بس.', 'ok'));
    }
    target.append(ct);

    /* البنوك */
    var bk = T.blocks.banks || {};
    var c3 = card('البنوك');
    if (!bk.ok) c3.append(note(bk.reason || 'جداول البنوك مش متاحة.'));
    else {
      var g2 = statsWrap();
      g2.append(stat('حسابات بنك', count(bk.accounts)), stat('حركات بنك', count(bk.moves)));
      c3.append(g2);
      if (!bk.accounts) c3.append(note('مفيش حسابات بنك مسجلة في النسخة دي' + (bk.moves ? ' (فيه ' + count(bk.moves) + ' حركة بنك من غير حساب مسجل).' : '.'), 'ok'));
      else {
        var bl = el('div', 'loglist');
        bk.items.forEach(function (b) {
          var r = el('div', 'logrow'), top = el('div', 'logtop');
          top.append(el('span', 'logname', b.name), el('span', 'logcount', money(b.balance)));
          r.append(top); bl.append(r);
        });
        c3.append(bl);
      }
      target.append(c3);
    }

    /* الشيكات */
    var ch = T.blocks.cheques || {};
    var c4 = card('الشيكات');
    if (!ch.ok) c4.append(note(ch.reason || 'الشيكات مش متاحة.'));
    else if (!ch.rows) c4.append(note('جدول الشيكات موجود بس مفيهوش شيكات مسجلة.', 'ok'));
    else {
      var g3 = statsWrap();
      g3.append(stat('عدد الشيكات', count(ch.rows)), stat('إجمالي قيمتها', money(ch.total)));
      c4.append(g3);
      var cl = el('div', 'loglist');
      ch.items.forEach(function (x) {
        var r = el('div', 'logrow'), top = el('div', 'logtop');
        top.append(el('span', 'logname', (x.kind || 'شيك') + (x.number ? ' · رقم ' + x.number : '')), el('span', 'logcount', money(x.amount)));
        r.append(top);
        if (x.note) r.append(el('div', 'logmeta', String(x.note)));
        cl.append(r);
      });
      c4.append(cl);
      target.append(c4);
    }

    /* المصروفات */
    var ex = T.blocks.expenses || {};
    var c5 = card('المصروفات', ex.ok ? 'المصدر: جدول ' + ex.table + ' · ' + count(ex.rows) + ' حركة' : '');
    if (!ex.ok) c5.append(note(ex.reason || 'المصروفات مش متاحة.'));
    else if (!ex.rows) c5.append(note('جدول المصروفات موجود بس مفيهوش حركات مسجلة.', 'ok'));
    else {
      /* المصروفات بتتحسب على نفس فترة المبيعات، مش على كل الفترات. */
      var _meta = {};
      try { _meta = (window.HSBI_GET_DATA && window.HSBI_GET_DATA().meta) || {}; } catch (e) { _meta = {}; }
      var _from = _meta.period_from || '', _to = _meta.period_to || '';
      var _inWin = function (dt) { if (!_from || !_to) return true; if (!dt) return false; return String(dt) >= _from && String(dt) <= _to; };
      var _items = (ex.items || []).filter(function (x) { return _inWin(x.date); });
      var _total = _items.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0);
      var _byType = [];
      var _map = new Map();
      _items.forEach(function (x) {
        var k = String(x.type == null ? '' : x.type);
        if (!_map.has(k)) _map.set(k, { code: k, name: k, amount: 0, n: 0 });
        var b = _map.get(k); b.amount += Number(x.amount) || 0; b.n += 1;
      });
      _map.forEach(function (v) { _byType.push(v); });
      _byType.sort(function (a, b) { return b.amount - a.amount; });
      var g4 = statsWrap();
      g4.append(stat('إجمالي المصروفات', money(_total)), stat('عدد الحركات', count(_items)));
      c5.append(g4);
      if (_from && _to) c5.append(note('المصروفات محسوبة على نفس الفترة (' + _from + ' إلى ' + _to + ') — ' + _items.length + ' من ' + (ex.items || []).length + ' حركة.'));
      var tl = el('div', 'loglist');
      _byType.forEach(function (t) {
        var row = el('button', 'logrow logbtn');
        row.type = 'button';
        var top = el('div', 'logtop');
        top.append(el('span', 'logname', t.name), el('span', 'logcount', money(t.amount)));
        var meta = metaLine([count(t.n) + ' حركة · ', (_total ? Math.round(t.amount / _total * 1000) / 10 : 0) + '% من المصروفات']);
        row.append(top, meta);
        var box = el('div', 'logdetail hide');
        row.addEventListener('click', function () {
          if (!box.childElementCount) {
            var tbl = el('table', 'tbl'), th = el('thead'), tr = el('tr');
            ['التاريخ', 'المبلغ'].forEach(function (h) { tr.append(el('th', '', h)); });
            th.append(tr); tbl.append(th);
            var tb = el('tbody');
            ex.items.filter(function (x) { return String(x.type) === String(t.code); })
              .sort(function (a, b) { return a.date < b.date ? 1 : -1; })
              .forEach(function (x) {
                var r = el('tr');
                r.append(el('td', '', x.date || '—'), el('td', 'num', money(x.amount)));
                tb.append(r);
              });
            tbl.append(tb); box.append(tbl);
          }
          box.classList.toggle('hide');
        });
        row.append(box);
        tl.append(row);
      });
      c5.append(tl);
      target.append(c5);
    }

    /* السلف */
    var sf = T.blocks.solf || {};
    var c6 = card('السلف والمرتبات');
    if (!sf.ok) c6.append(note(sf.reason || 'جدول السلف مش متاح.'));
    else if (!sf.rows) c6.append(note('جدول السلف موجود بس مفيهوش حركات.', 'ok'));
    else c6.append(el('p', 'hint', 'عدد حركات السلف المسجلة: ' + count(sf.rows) + '.'));
    target.append(c6);

    if (T.notes && T.notes.length) {
      var cn = card('ملاحظات القراءة');
      T.notes.forEach(function (n) { cn.append(note(n, 'ok')); });
      target.append(cn);
    }
  }

  root.HSBI_TREASURY = {
    load: load,
    build: build,
    render: render,
    get last() { return LAST; },
    set last(v) { LAST = v; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
