/* invoice-notes.js — ملاحظات الفواتير من النسخة (قراءة فقط).
   المصدر: invoice_sale.nots و invoice_buy.nots. مفيش أي كتابة ولا تعديل:
   الشاشة بتعرض اللي موجود في النسخة، ولو مفيش ملاحظة ما بتخترعش حاجة. */
(function (root) {
  'use strict';

  var DATE_RE = /^\d{4}[-\/]\d{1,2}[-\/]\d{1,2}$/;
  var TIME_RE = /^\d{1,2}:\d{2}(:\d{2})?$/;
  var NUM_RE = /^-?\d+([.,]\d+)?$/;
  var TYPE_WORDS = ['sale', 'buy', 'saleback', 'return', 'بيع', 'شراء', 'مرتجع', 'سداد', 'فاتورة', 'مبيعات', 'مشتريات'];

  function clean(x) {
    return String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
  }

  function looksLikeNote(t) {
    if (!t || t.length < 3) return false;
    if (DATE_RE.test(t) || TIME_RE.test(t) || NUM_RE.test(t)) return false;
    var low = t.toLowerCase();
    if (TYPE_WORDS.indexOf(low) >= 0) return false;
    return true;
  }

  /* الملاحظة: أول نص حقيقي في سلوتات رأس الفاتورة (nots بينها)،
     وأيضًا statement لفاتورة الشراء. لو مفيش، مفيش. */
  function noteOf(v) {
    if (!v) return '';
    var cands = [];
    if (Array.isArray(v.slots)) cands = cands.concat(v.slots);
    if (v.statement) cands.push(v.statement);
    if (v.note) cands.push(v.note);
    var best = '';
    for (var i = 0; i < cands.length; i++) {
      var t = clean(cands[i]);
      if (!looksLikeNote(t)) continue;
      /* التاريخ والوقت واسم المستخدم مش ملاحظات؛ نختار أطول نص عربي/مختلط */
      if (t.length > best.length) best = t;
    }
    return best;
  }

  function hasNote(v) { return !!noteOf(v); }

  function countWithNotes() {
    var D = {};
    try { D = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {}; } catch (e) { D = {}; }
    var list = D.invoices || [];
    var n = 0;
    for (var i = 0; i < list.length; i++) if (hasNote(list[i])) n++;
    return { count: n, total: list.length };
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }

  /* بلوك الملاحظة جوه تفاصيل الفاتورة */
  function mount(box, v) {
    if (!box || !v) return;
    var old = box.querySelector('.inv-note');
    if (old) old.remove();
    var note = noteOf(v);
    var wrap = document.createElement('div');
    wrap.className = 'inv-note' + (note ? '' : ' inv-note-empty');
    wrap.innerHTML = note
      ? '<div class="inv-note-h">ملاحظة الفاتورة <span class="badge">من النسخة</span></div>' +
        '<p class="inv-note-t">' + esc(note) + '</p>'
      : '<div class="inv-note-h">ملاحظة الفاتورة</div>' +
        '<p class="hint" style="margin:0">مفيش ملاحظة مسجّلة على الفاتورة دي في النسخة.</p>';
    var body = box.querySelector('.invoice-sheet-body') || box;
    body.appendChild(wrap);
  }

  /* علامة صغيرة في صف القائمة + عدّاد فوق */
  function marker(v) {
    return hasNote(v) ? '<span class="iv-note-dot" title="الفاتورة عليها ملاحظة">📝</span>' : '';
  }

  function decorate() {
    var meta = document.getElementById('invMeta');
    if (meta) {
      var c = countWithNotes();
      meta.textContent = c.total.toLocaleString('en-US') + ' فاتورة ومرتجع · عليها ملاحظة: ' + c.count.toLocaleString('en-US');
    }
    var list = document.getElementById('invList');
    if (!list) return;
    var D = {};
    try { D = (root.HSBI_GET_DATA && root.HSBI_GET_DATA()) || {}; } catch (e) { D = {}; }
    var byNum = {};
    (D.invoices || []).forEach(function (v) { if (hasNote(v)) byNum[String(v.number)] = noteOf(v); });
    var rows = list.querySelectorAll('.iv[data-number]');
    for (var i = 0; i < rows.length; i++) {
      var num = rows[i].getAttribute('data-number');
      if (!byNum[num]) continue;
      rows[i].classList.add('iv-has-note');
      if (!rows[i].querySelector('.iv-note-dot')) {
        var head = rows[i].querySelector('.ivh span') || rows[i];
        var s = document.createElement('span');
        s.className = 'iv-note-dot';
        s.title = 'ملاحظة: ' + byNum[num];
        s.textContent = '📝';
        head.appendChild(s);
      }
    }
  }

  root.HSBI_INV_NOTES = {
    noteOf: noteOf,
    hasNote: hasNote,
    count: countWithNotes,
    mount: mount,
    decorate: decorate,
    marker: marker
  };
})(typeof window !== 'undefined' ? window : globalThis);
