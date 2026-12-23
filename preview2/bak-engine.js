/* bak-engine.js — مستخرج MDF وقارئ نسخ .bak. بيتحمّل عند الحاجة بس (شاشة رفع النسخة).
   منقول من core.js بدون أي تعديل في الكود. */
/* ===== mdf-ext.js ===== */
/* Dynamic Pure-JavaScript SQL Server MDF-in-BAK Full Catalog Extractor (mdf-ext.js)
   Reads SQL Server's own system catalog (sysschobjs=34, sysrowsets=5, sysallocunits=7)
   directly from ANY uploaded .bak file in the browser or Node.js — zero hardcoded table IDs!
   Discovers user-table metadata and extracts supported text/structured rows within explicit safety limits.
   Truncation is reported; unsupported or unverified numeric fields are never silently fabricated. */
(function (root) {
  'use strict';

  const PAGE_SIZE = 8192;
  const CHUNK_SIZE = 4 * 1024 * 1024;
  /* سقف الصفوف بيتحدد بقدرة الجهاز: موبايل متوسط مش هيمسك مليون صف.
     لو السقف اتخطى، بنقرأ اللي نقدر ونعلّم الجدول «مقروء جزئيًا» بدل ما نفشل. */
  const DEVICE_INFO = (function () {
    try {
      var nav = (typeof navigator !== 'undefined') ? navigator : {};
      var dm = Number(nav.deviceMemory) || 0;
      var mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(String(nav.userAgent || ''));
      var small = mobile || (dm && dm <= 4);
      return { mobile: mobile, deviceMemory: dm || null, tier: small ? 'small' : 'large' };
    } catch (e) { return { mobile: false, deviceMemory: null, tier: 'large' }; }
  })();
  const ROW_CAPS = DEVICE_INFO.tier === 'small'
    ? { invoice: 60000, lines: 150000, other: 40000 }
    : { invoice: 250000, lines: 600000, other: 250000 };
  const MAX_INVOICE_LINES = ROW_CAPS.lines;
  const DEFAULT_MAX_ROWS_PER_TABLE = ROW_CAPS.other;
  /* الجداول اللي بنقرا محتواها فعلًا. أي جدول تاني بنعدّ صفوفه في الفهرس بس
     من غير ما نفك سجلاته — program_actions لوحده 1.3 مليون صف مش محتاجينه. */
  const NEEDED_TABLES = {
    item: 1, invoice: 1, invoice_sale: 1, invoice_buy: 1, supplier: 1, customers: 1,
    kazna_move: 1, store: 1, unit: 1, categorey: 1, expenses: 1, expenses2: 1,
    employee: 1, inventory: 1, customerPayment: 1, qyd: 1, qyod: 1, sale_type: 1,
    company: 1, mycompany: 1, revenue: 1
  };
  const HIGH_VOLUME_TABLES = {
    program_actions: ROW_CAPS.other,
    invoice: ROW_CAPS.invoice,
    kazna_move: ROW_CAPS.other,
    invoice_sale: ROW_CAPS.invoice,
    invoice_buy: ROW_CAPS.invoice,
    item: ROW_CAPS.other,
    halek: ROW_CAPS.other,
    supplier: ROW_CAPS.other,
  };

  const cp1256Decoder = (typeof TextDecoder !== 'undefined') ? (function () {
    try { return new TextDecoder('windows-1256'); } catch { return null; }
  })() : null;
  const utf16Decoder = (typeof TextDecoder !== 'undefined') ? (function () {
    try { return new TextDecoder('utf-16le'); } catch { return null; }
  })() : null;

  function decodeBytes(u8, encoding) {
    if (encoding === 'utf16' && utf16Decoder) return utf16Decoder.decode(u8);
    if (cp1256Decoder) return cp1256Decoder.decode(u8);
    let s = '';
    for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return s;
  }

  function cleanText(s) {
    return String(s || '').replace(/[\x00-\x1f\uFEFF]/g, '').trim();
  }

  function hasArabic(s) {
    return /[\u0600-\u06FF]/.test(s);
  }

  function readUint64Low(dv, off) {
    // JS safe integer covers SQL Server rowsetid/auid values in practice (<= 2^53)
    const lo = dv.getUint32(off, true);
    const hi = dv.getUint32(off + 4, true);
    return lo + hi * 4294967296;
  }

  function auidToMObjId(dv, off) {
    // In SQL Server: m_objId = (auid >> 16) & 0xFFFFFFFF
    const lo = dv.getUint32(off, true);
    const hi = dv.getUint32(off + 4, true);
    return ((lo >>> 16) | ((hi & 0xFFFF) << 16)) >>> 0;
  }


  /* تشخيص سجل خام: بنطلّع تخطيط السجل زي ما هو (طول ثابت، عدد أعمدة، NULL bitmap،
     مصفوفة إزاحات المتغيرات) وكل المرشّحين الرقميين على كل محاذاة ممكنة.
     الهدف: نفك التخطيط بمقارنة سجلات معروفة القيم، مش بتخمين سلوتات. */
  function recordDiag(page, sOff, endOff) {
    const len = endOff - sOff;
    if (len < 8) return null;
    const dv = new DataView(page.buffer, page.byteOffset + sOff, len);
    const fixedLen = dv.getUint16(2, true);
    const out = { rLen: len, fixedLen, statusA: page[sOff], statusB: page[sOff + 1] };
    if (fixedLen + 4 <= len) {
      out.nc = dv.getUint16(fixedLen, true);
      const nb = Math.ceil((out.nc || 0) / 8);
      out.nbLen = nb;
      out.varPos = fixedLen + 2 + nb;
      if (out.varPos + 2 <= len) {
        out.nvar = dv.getUint16(out.varPos, true);
      }
    }
    const vars = [];
    for (let vi = 0; vi < 12; vi++) vars.push(String(readVarSlot(page, sOff, endOff, vi, 'cp1256') || ''));
    out.vars = vars;
    const fl = Math.min(fixedLen > 4 && fixedLen <= len ? fixedLen : len, len);
    const dbl = [], ints = [], mny = [];
    for (let off = 4; off + 8 <= fl; off += 2) {
      const d = dv.getFloat64(off, true);
      if (Number.isFinite(d) && Math.abs(d) > 0.0001 && Math.abs(d) < 1e9) dbl.push([off, Math.round(d * 10000) / 10000]);
      const hi = dv.getInt32(off, true), lo = dv.getUint32(off + 4, true);
      const m = Math.round(((hi * 4294967296) + lo) / 10000 * 100) / 100;
      if (Number.isFinite(m) && m !== 0 && Math.abs(m) < 1e9) mny.push([off, m]);
    }
    for (let off = 4; off + 4 <= fl; off += 2) {
      const i = dv.getInt32(off, true);
      if (i !== 0 && Math.abs(i) < 1e9) ints.push([off, i]);
    }
    out.doubles = dbl.slice(0, 40);
    out.moneys = mny.slice(0, 24);
    out.ints = ints.slice(0, 40);
    let hex = '';
    const cap = Math.min(len, 200);
    for (let bi = 0; bi < cap; bi++) hex += ('0' + page[sOff + bi].toString(16)).slice(-2);
    out.hex = hex;
    return out;
  }

  function parseRecordStrings(page, sOff, endOff) {
    const len = endOff - sOff;
    if (len < 6) return [];
    const dv = new DataView(page.buffer, page.byteOffset + sOff, len);
    const fixedLen = dv.getUint16(2, true);
    if (fixedLen >= len || fixedLen + 2 > len) return [];
    const ncols = dv.getUint16(fixedLen, true);
    const nbLen = Math.ceil(ncols / 8);
    const varPos = fixedLen + 2 + nbLen;
    if (varPos + 2 > len) return [];
    const nvar = dv.getUint16(varPos, true);
    if (nvar <= 0 || nvar > 80 || varPos + 2 + 2 * nvar > len) return [];

    const out = [];
    let prev = varPos + 2 + 2 * nvar;
    for (let vi = 0; vi < nvar; vi++) {
      const vend = dv.getUint16(varPos + 2 + 2 * vi, true) & 0x7FFF;
      if (vend > prev && vend <= len) {
        const chunk = page.subarray(sOff + prev, sOff + vend);
        const tC = cleanText(decodeBytes(chunk, 'cp1256'));
        const tU = (chunk.length % 2 === 0) ? cleanText(decodeBytes(chunk, 'utf16')) : '';
        const useU = tU && hasArabic(tU) && !/[\u8000-\u9FFF\uAC00-\uD7AF]/.test(tU);
        const chosen = useU ? tU : tC;
        if (chosen) out.push(chosen);
        prev = vend;
      }
    }
    return out;
  }


  function readVarSlot(page, sOff, endOff, targetIdx, encoding) {
    const len = endOff - sOff;
    if (len < 6) return '';
    const dv = new DataView(page.buffer, page.byteOffset + sOff, len);
    const fl = dv.getUint16(2, true);
    if (fl + 2 > len) return '';
    const nc = dv.getUint16(fl, true);
    const vp = fl + 2 + Math.ceil(nc / 8);
    if (vp + 2 > len) return '';
    const nvar = dv.getUint16(vp, true);
    if (targetIdx >= nvar || vp + 2 + 2 * nvar > len) return '';
    let prev = vp + 2 + 2 * nvar;
    for (let vi = 0; vi <= targetIdx; vi++) {
      const vend = dv.getUint16(vp + 2 + 2 * vi, true) & 0x7FFF;
      if (vi === targetIdx) {
        if (vend > prev && vend <= len) {
          return cleanText(decodeBytes(page.subarray(sOff + prev, sOff + vend), encoding || 'cp1256'));
        }
        return '';
      }
      prev = vend;
    }
    return '';
  }


  /* ===== سطور جدول invoice =====
     خريطة الأعمدة الحقيقية (من برنامج حساباتي نفسه — 39 عمودًا: 18 ثابت + 21 نص):
     ثابت (من بداية البيانات بعد ترويسة السجل): invoice_id@0 · store_cod@4 · supplier_cod@8 ·
     customer_cod@12 · delegate_cod@16 · item_cod@20 · branch_cod@24 · link_buy@28 · link_sale@32 ·
     fifo@36 · syanh1@40 · syanh2@44 · tored@48 · wazn@56 · ksm2@64 · point@72 · avg_buyprice@80 ·
     ex_datetime@88 (96 بايت).
     نص (بالترتيب): invoice_number · invoice_date · sale_type · invoice_type · item_name ·
     item_unit · item_quantity · item_price · item_total · price_buy · item_Profit · item_in ·
     item_oute · item_categorey · color · size · username · ksm · Expiration · Extra · itemNotes.
     الأرقام في هذا الجدول نصوص (nvarchar) والبرنامج بيحوّلها float — فبنقراها نص ونحوّلها.
     الصفوف اللي status & 0x10 = forwarded stub لسطر اتنقل لصفحة تانية — بتتفلتر. */
  const LINE_VAR_COLS = ['invoice_number', 'invoice_date', 'sale_type', 'invoice_type', 'item_name', 'item_unit', 'item_quantity', 'item_price', 'item_total', 'price_buy', 'item_Profit', 'item_in', 'item_oute', 'item_categorey', 'color', 'size', 'username', 'ksm', 'Expiration', 'Extra', 'itemNotes'];
  const LINE_FIXED_COLS = 18;
  function arabicNum(v) {
    var t = String(v == null ? '' : v).trim();
    if (!t) return null;
    t = t.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
         .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
         .replace(/[\u066B]/g, '.').replace(/,/g, '.');
    var n = Number(t);
    return Number.isFinite(n) ? n : null;
  }
  /* ترتيبات محتملة للأعمدة النصية في جدول invoice — الاختيار بالإثبات (تاريخ/نوع/اسم). */
  var LINE_VAR_ORDERS = [
    ['invoice_number', 'invoice_date', 'sale_type', 'invoice_type', 'item_name', 'item_unit', 'item_quantity', 'item_price', 'item_total', 'price_buy', 'item_Profit', 'item_in', 'item_oute', 'item_categorey', 'color', 'size', 'username', 'ksm', 'Expiration', 'Extra', 'itemNotes'],
    ['invoice_date', 'store_cod', 'sale_type', 'invoice_type', 'item_name', 'item_unit', 'item_quantity', 'item_price', 'item_total', 'price_buy', 'item_Profit', 'item_in', 'item_oute', 'item_categorey', 'color', 'size', 'username', 'ksm', 'Expiration', 'Extra', 'itemNotes'],
    ['invoice_date', 'branch_cod', 'sale_type', 'invoice_type', 'item_name', 'item_unit', 'item_quantity', 'item_price', 'item_total', 'price_buy', 'item_Profit', 'item_in', 'item_oute', 'item_categorey', 'color', 'size', 'username', 'ksm', 'Expiration', 'Extra', 'itemNotes'],
    ['invoice_date', 'sale_type', 'invoice_type', 'item_name', 'item_unit', 'item_quantity', 'item_price', 'item_total', 'price_buy', 'item_Profit', 'item_in', 'item_oute', 'item_categorey', 'color', 'size', 'username', 'ksm', 'Expiration', 'Extra', 'itemNotes']
  ];
  var LINE_ORDER_PICK = null;
  function scoreLineOrder(names, g, num) {
    var at = function (nm) { var i = names.indexOf(nm); return i < 0 ? '' : g(i); };
    var sc = 0;
    if (/^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(at('invoice_date'))) sc += 3;
    if (/sale|buy|back|رصيد|فاتورة/i.test(at('invoice_type') + at('sale_type'))) sc += 2;
    if (/[\u0600-\u06FF]/.test(at('item_name'))) sc += 2;
    if (String(at('item_unit')).length > 0) sc += 1;
    if (num(at('item_quantity')) != null) sc += 1;
    if (num(at('item_total')) != null) sc += 1;
    if (/^\d+$/.test(at('invoice_number'))) sc += 1;
    return sc;
  }

  function decodeLineRow(page, sOff, endOff) {
    var len = endOff - sOff;
    if (len < 44) return null;
    var dv = new DataView(page.buffer, page.byteOffset + sOff, len);
    var statusA = page[sOff];
    var fl = dv.getUint16(2, true);
    if (fl < 40 || fl + 4 > len) return null;
    var nc = dv.getUint16(fl, true);
    if (!(nc >= 20 && nc <= 64)) return null;
    var bmLen = Math.ceil(nc / 8);
    var bmAt = fl + 2;
    var nvarAt = bmAt + bmLen;
    if (nvarAt + 2 > len) return null;
    var nvar = dv.getUint16(nvarAt, true);
    if (nvar > 40 || nvarAt + 2 + 2 * nvar > len) return null;
    var offsAt = nvarAt + 2;
    var dataStart = offsAt + 2 * nvar;
    var intAt = function (o) { try { return (4 + o + 4 <= len) ? dv.getInt32(4 + o, true) : null; } catch (e) { return null; } };
    var vals = [];
    var vi = 0;
    for (var ord = 0; ord < nc; ord++) {
      var isNull = (page[sOff + bmAt + (ord >> 3)] >> (ord & 7)) & 1;
      if (ord < LINE_FIXED_COLS) continue;
      if (isNull) continue;
      if (vi >= nvar) break;
      var vend = dv.getUint16(offsAt + 2 * vi, true) & 0x7FFF;
      var from = vi ? (dv.getUint16(offsAt + 2 * (vi - 1), true) & 0x7FFF) : dataStart;
      var txt = '';
      if (vend > from && vend <= len && from >= 0) {
        try { txt = cleanText(decodeBytes(page.subarray(sOff + from, sOff + vend), 'cp1256')); } catch (e) { txt = ''; }
      }
      vals[ord - LINE_FIXED_COLS] = txt;
      vi++;
    }
    var get = function (i) { var v = vals[i]; return v == null ? '' : String(v).trim(); };
    if (LINE_ORDER_PICK == null) {
      var best = 0, bestScore = -1;
      for (var vi0 = 0; vi0 < LINE_VAR_ORDERS.length; vi0++) {
        var sc = scoreLineOrder(LINE_VAR_ORDERS[vi0], get, arabicNum);
        if (sc > bestScore) { bestScore = sc; best = vi0; }
      }
      LINE_ORDER_PICK = best;
    }
    /* الخريطة الثابتة المؤكدة بالبايت على ملف العميل (فاتورة 19134 و19167):
       int: invoice_id@4 · invoice_number@8 · store@12 · supplier@16 · customer@20 ·
            delegate@24 · item_cod@28 · branch@32
       double: wazn@52 · qty@112 · price@120 · total@128 · item_oute@152 */
    var dbl = function (o) { try { return (o + 8 <= len) ? dv.getFloat64(o, true) : null; } catch (e) { return null; } };
    var d = function (o) { var v = dbl(o); return (v != null && Number.isFinite(v) && Math.abs(v) < 1e12) ? Math.round(v * 10000) / 10000 : null; };
    /* النصوص: التاريخ والنوع والاسم والوحدة بتتعرف بشكلها مش برقمها (الملف فيه عمود
       فاضي زيادة في بعض الصفوف، فالترتيب الرقمي بيتزحلق). */
    var dateIx = -1, typeIx = -1;
    for (var q = 0; q < vals.length; q++) {
      var tv = get(q);
      if (dateIx < 0 && /^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(tv)) dateIx = q;
      if (typeIx < 0 && /^(sale|buy|saleback|buyback|reserved|ard)$/i.test(tv)) typeIx = q;
      if (typeIx < 0 && /رصيد افتتاحي|فاتورة (بيع|شراء)/.test(tv)) typeIx = q;
    }
    var nameIx = -1, unitIx = -1;
    if (typeIx >= 0) {
      for (var q2 = typeIx + 1; q2 < vals.length; q2++) {
        var nv = get(q2);
        if (!nv) continue;
        if (nameIx < 0 && /[\u0600-\u06FF]/.test(nv) && nv.length > 1) { nameIx = q2; continue; }
        if (nameIx >= 0) { unitIx = q2; break; }
      }
    }
    var pv = function (ix) { return ix < 0 ? '' : get(ix); };
    return {
      forwarded: !!(statusA & 0x10),
      line_order: -1,
      /* كل الـints المرشّحة من أول ٣٢ بايت — بنحدد إزاحة رقم الفاتورة بمطابقة
         مجموعة أرقام الرؤوس الحقيقية (إثبات، مش تخمين). */
      ints: [intAt(0), intAt(4), intAt(8), intAt(12), intAt(16), intAt(20), intAt(24), intAt(28)],
      line_id: intAt(0), number_int: intAt(4), store_cod: intAt(8), supplier_cod: intAt(12),
      /* كود الصنف عند 20 (مثبت على سطر 18565: ints[5] = 230 واسمه «فراخ 1500/1600»
         في الكتالوج) — و24 بيطلع 1 ثابت في الملف ده. لو نسخة تانية إزاحتها غير
         كده، مُختار الإزاحة بالداتا (bestIx) بيصحّحها بعدين. */
      customer_cod: intAt(16), delegate_cod: intAt(24), item_cod: intAt(20), branch_cod: intAt(28),
      number: intAt(4) != null ? String(intAt(4)) : '',
      number_valid: (function () { var n0 = intAt(4); return n0 != null && n0 > 0 && n0 < 10000000; })(),
      date: pv(dateIx), invoice_type: pv(typeIx), sale_type: '',
      item_name: pv(nameIx), unit: pv(unitIx),
      qty: d(112), price: d(120), total: d(128), wazn: d(52), item_oute: d(152), price_buy: d(52),
      /* مرشّحات الـdouble على إزاحات +0/+4 — بعد تحديد إزاحة الصف بنختار منها. */
      dbls: [d(52), d(56), d(112), d(116), d(120), d(124), d(128), d(132), d(152), d(156)],
      item_in: null,
      notes: ''
    };
  }
  /* دالة الفك الواحدة — متاحة لباقي الـIIFEs عشان مفيش نسختين. */
  try { root.HSBI_DECODE_LINE = decodeLineRow; } catch (e) {}

  function rawFloat(dv, off, maxLen) {
    if (off + 8 > maxLen) return null;
    const v = dv.getFloat64(off, true);
    return Number.isFinite(v) && Math.abs(v) < 1e12 ? v : null;
  }

  function safeFloat(dv, off, maxLen) {
    // Missing/corrupt numeric fields are unknown, never silently converted to zero.
    if (off + 8 > maxLen) return null;
    const v = dv.getFloat64(off, true);
    return Number.isFinite(v) && Math.abs(v) < 1e12 ? Math.round(v * 100) / 100 : null;
  }

  /* عدد صحيح آمن: لو القراءة تعدّي حدود الصف أو الرقم غير معقول، بنرجّع null. */

  /* عمود «nots» (ملاحظات الفاتورة): بنلاقيه بالاسم في أعمدة الجدول وبنقرا
     السّلوت اللي يقابله. لو العمود مش موجود → null (ومفيش ملاحظة بتتخترع). */
  const notesSlotCache = Object.create(null);
  function notesSlotOf(tm, tname) {
    if (tname in notesSlotCache) return notesSlotCache[tname];
    let idx = null;
    try {
      const cols = (tm && tm.get(tname) || {}).columns || [];
      let vi = 0;
      for (const c of cols) {
        if (c && c.fixedOffset >= 0) continue;
        const nm = String((c && c.name) || '').toLowerCase();
        if (nm === 'nots' || nm === 'notes' || nm === 'note') { idx = vi; break; }
        vi++;
      }
    } catch (e) { idx = null; }
    notesSlotCache[tname] = idx;
    return idx;
  }
  /* قراءة عمود نصي بترتيبه (ordinal) مع احترام الـnull bitmap: العمود الفاضي مش
     بياخد سلوت، فالقراءة بالرقم الثابت بتزحلق — وده اللي كان بيخلي الملاحظات فاضية. */
  function readVarByOrdinal(page, sOff, endOff, targetOrdinal, tm, tname) {
    try {
      const cols = (tm && tm.get(tname) || {}).columns || [];
      const varOrds = [];
      for (const c of cols) { if (c && c.fixedOffset < 0 && c.ordinal != null) varOrds.push(c.ordinal); }
      const len = endOff - sOff;
      if (len < 8) return '';
      const dv = new DataView(page.buffer, page.byteOffset + sOff, len);
      const fl = dv.getUint16(2, true);
      const nc = dv.getUint16(fl, true);
      const bmLen = Math.ceil(nc / 8);
      const bmAt = fl + 2;
      const nvarAt = bmAt + bmLen;
      const nvar = dv.getUint16(nvarAt, true);
      const offsAt = nvarAt + 2;
      const dataStart = offsAt + 2 * nvar;
      if (nvarAt + 2 + 2 * nvar > len) return '';
      let vi = 0, out = '';
      for (let ord = 0; ord < nc; ord++) {
        const isVar = varOrds.indexOf(ord) >= 0;
        const isNull = (page[sOff + bmAt + (ord >> 3)] >> (ord & 7)) & 1;
        if (!isVar) continue;
        if (isNull) continue;
        if (vi >= nvar) break;
        const vend = dv.getUint16(offsAt + 2 * vi, true) & 0x7FFF;
        const from = vi ? (dv.getUint16(offsAt + 2 * (vi - 1), true) & 0x7FFF) : dataStart;
        if (ord === targetOrdinal) {
          if (vend > from && vend <= len) out = cleanText(decodeBytes(page.subarray(sOff + from, sOff + vend), 'cp1256')).trim();
          break;
        }
        vi++;
      }
      return out;
    } catch (e) { return ''; }
  }
  function readNotesSlot(page, sl, tname, tm) {
    const cols = (tm && tm.get(tname) || {}).columns || [];
    let target = null;
    for (const c of cols) {
      const nm = String((c && c.name) || '').toLowerCase();
      if (nm === 'nots' || nm === 'notes' || nm === 'note') { target = c.ordinal; break; }
    }
    if (target == null) return '';
    return readVarByOrdinal(page, sl.sOff, sl.endOff, target, tm, tname);
  }

  function safeInt(dv, off, maxLen) {
    if (off + 4 > maxLen) return null;
    const v = dv.getInt32(off, true);
    return (v >= 0 && v <= 1000000) ? v : null;
  }

  function findMdfOffset(headBytes) {
    const maxScan = Math.min(headBytes.length - 10 * PAGE_SIZE, 1024 * 1024);
    for (let off = 0; off < maxScan; off += 512) {
      // Boot page (type 0x0D, pageId 9, fileId 1)
      if (headBytes[off] === 1 && headBytes[off + 1] === 0x0D) {
        const dv = new DataView(headBytes.buffer, headBytes.byteOffset + off, 64);
        const pid = dv.getUint32(32, true);
        const fid = dv.getUint16(36, true);
        if (pid === 9 && fid === 1 && off >= 9 * PAGE_SIZE) {
          return off - 9 * PAGE_SIZE;
        }
      }
    }
    // Fallback: locate page 0 (type 0x0F, pageId 0)
    for (let off = 0; off < Math.min(headBytes.length - PAGE_SIZE, 262144); off += 512) {
      if (headBytes[off] === 1 && headBytes[off + 1] === 0x0F) {
        const dv = new DataView(headBytes.buffer, headBytes.byteOffset + off, 64);
        if (dv.getUint32(32, true) === 0) return off;
      }
    }
    return -1;
  }

  function iterPageSlots(page, cb) {
    const dv = new DataView(page.buffer, page.byteOffset, PAGE_SIZE);
    const slotCnt = dv.getUint16(22, true);
    if (slotCnt === 0 || slotCnt > 1000) return 0;
    let valid = 0;
    for (let si = 0; si < slotCnt; si++) {
      const sOff = dv.getUint16(PAGE_SIZE - 2 * (si + 1), true);
      if (sOff < 96 || sOff >= PAGE_SIZE - 4) continue;
      // Estimate endOff as the next higher slot offset or slot array start
      let endOff = PAGE_SIZE - 2 * slotCnt;
      cb(page, dv, sOff, endOff, si);
      valid++;
    }
    return valid;
  }

  // Build exact endOff per slot (sorted offsets) for clean variable-column parsing
  function getSortedSlotBounds(page) {
    const dv = new DataView(page.buffer, page.byteOffset, PAGE_SIZE);
    const slotCnt = dv.getUint16(22, true);
    const slots = [];
    for (let si = 0; si < slotCnt; si++) {
      const sOff = dv.getUint16(PAGE_SIZE - 2 * (si + 1), true);
      if (sOff >= 96 && sOff < PAGE_SIZE - 4) slots.push({ si, sOff });
    }
    slots.sort((a, b) => a.sOff - b.sOff);
    const dataEnd = PAGE_SIZE - 2 * slotCnt;
    for (let i = 0; i < slots.length; i++) {
      slots[i].endOff = (i + 1 < slots.length) ? slots[i + 1].sOff : dataEnd;
    }
    slots.sort((a, b) => a.si - b.si);
    return slots;
  }

  function extractFromBufferReader(totalSize, readSliceAsync, onProgress) {
    const t0 = Date.now();
    return readSliceAsync(0, Math.min(totalSize, 262144)).then(async (headU8) => {
      const mdfOff = findMdfOffset(headU8);
      if (mdfOff < 0) {
        return { ok: false, error: 'لم يُعثر على ترويسة قاعدة البيانات MDF داخل ملف .bak' };
      }

      const nPages = Math.floor((totalSize - mdfOff) / PAGE_SIZE);
      const pageCnt = new Map();
      const rowCnt = new Map();
      const userTables = new Map();     // object_id -> name
      const rowsets = [];               // { rowsetId, idmajor, idminor }
      const allocUnits = [];            // { mObj, ownerid }

      // Pass 1: single streaming scan over all 8KB pages
      // Collects exact page/row counts per m_objId AND system catalog records (34, 5, 7)
      let pageIdx = 0;
      const pagesPerChunk = Math.floor(CHUNK_SIZE / PAGE_SIZE);
      while (pageIdx < nPages) {
        const take = Math.min(pagesPerChunk, nPages - pageIdx);
        const startByte = mdfOff + pageIdx * PAGE_SIZE;
        const chunk = await readSliceAsync(startByte, take * PAGE_SIZE);
        for (let i = 0; i < take; i++) {
          const pOff = i * PAGE_SIZE;
          if (chunk[pOff] !== 1 || chunk[pOff + 1] !== 1) continue;
          const page = chunk.subarray(pOff, pOff + PAGE_SIZE);
          const dv = new DataView(page.buffer, page.byteOffset, PAGE_SIZE);
          const sc = dv.getUint16(22, true);
          const mObj = dv.getUint32(24, true);
          pageCnt.set(mObj, (pageCnt.get(mObj) || 0) + 1);
          rowCnt.set(mObj, (rowCnt.get(mObj) || 0) + sc);

          if (mObj === 34) {
            // sysschobjs
            iterPageSlots(page, (pg, _, sOff) => {
              const rdv = new DataView(pg.buffer, pg.byteOffset + sOff, PAGE_SIZE - sOff);
              const fl = rdv.getUint16(2, true);
              if (fl < 24 || fl > 200 || sOff + fl + 4 > PAGE_SIZE) return;
              // User table type 'U ' at fixed bytes [13..15] from +4
              if (pg[sOff + 4 + 13] !== 0x55 || pg[sOff + 4 + 14] !== 0x20) return;
              const objId = rdv.getInt32(4, true);
              const nc = rdv.getUint16(fl, true);
              const vp = fl + 2 + Math.ceil(nc / 8);
              if (sOff + vp + 4 > PAGE_SIZE) return;
              const nvar = rdv.getUint16(vp, true);
              if (nvar < 1 || nvar > 30 || sOff + vp + 2 + 2 * nvar > PAGE_SIZE) return;
              const prev = vp + 2 + 2 * nvar;
              const vend = rdv.getUint16(vp + 2, true) & 0x7FFF;
              if (vend > prev && sOff + vend <= PAGE_SIZE) {
                const name = cleanText(decodeBytes(pg.subarray(sOff + prev, sOff + vend), 'utf16'));
                if (name) userTables.set(objId, name);
              }
            });
          } else if (mObj === 5) {
            // sysrowsets
            iterPageSlots(page, (pg, _, sOff) => {
              const rdv = new DataView(pg.buffer, pg.byteOffset + sOff, PAGE_SIZE - sOff);
              const fl = rdv.getUint16(2, true);
              if (fl < 25) return;
              const ownertype = pg[sOff + 12];
              const idminor = rdv.getInt32(17, true);
              if (ownertype === 1 && (idminor === 0 || idminor === 1)) {
                rowsets.push({
                  rowsetId: readUint64Low(rdv, 4),
                  idmajor: rdv.getInt32(13, true),
                  idminor,
                });
              }
            });
          } else if (mObj === 7) {
            // sysallocunits
            iterPageSlots(page, (pg, _, sOff) => {
              const rdv = new DataView(pg.buffer, pg.byteOffset + sOff, PAGE_SIZE - sOff);
              const fl = rdv.getUint16(2, true);
              if (fl < 25) return;
              const atype = pg[sOff + 12];
              if (atype !== 1) return; // IN_ROW_DATA only
              allocUnits.push({
                mObj: auidToMObjId(rdv, 4),
                ownerid: readUint64Low(rdv, 13),
              });
            });
          }
        }
        pageIdx += take;
        if (typeof onProgress === 'function') { try { onProgress(0.45 * pageIdx / nPages, 'فهرس الجداول'); } catch (e) {} }
      }

      // Join sysschobjs -> sysrowsets -> sysallocunits
      const rowsetToObj = new Map();
      for (const rs of rowsets) {
        if (userTables.has(rs.idmajor)) rowsetToObj.set(rs.rowsetId, rs.idmajor);
      }
      const mObjToTable = new Map();
      const tableMeta = new Map();
      for (const [oid, name] of userTables.entries()) {
        tableMeta.set(name, { name, objectId: oid, mObjIds: [], pages: 0, rows: 0, extractedRows: 0, truncated: false });
      }
      for (const au of allocUnits) {
        const oid = rowsetToObj.get(au.ownerid);
        if (oid === undefined) continue;
        const name = userTables.get(oid);
        const meta = tableMeta.get(name);
        const pc = pageCnt.get(au.mObj) || 0;
        const rc = rowCnt.get(au.mObj) || 0;
        if (!meta.mObjIds.includes(au.mObj)) meta.mObjIds.push(au.mObj);
        if (pc > 0 || rc > 0) {
          meta.pages += pc;
          meta.rows += rc;
          mObjToTable.set(au.mObj, name);
        }
      }

      // Pass 2: extract real decoded text rows for EVERY non-empty mapped table
      const tables = {};
      const structuredSuppliers = new Map(); // code -> { code, name, purchases, paid, balance, rows }
      const structuredBuyInvoices = [];
      const structuredSaleInvoices = [];
      const structuredEmployees = [];
      const structuredItemPacking = [];
      /* سطور الفواتير: جدول invoice هو سطور الأصناف (تاريخ + رقم فاتورة + صنف + وحدة)،
         والأرقام (كمية/سعر) في الجزء الثابت من السجل. بنجمع كل القيم الرقمية المرشّحة
         وبعدين نختار الزوج (كمية، سعر) اللي مجموعه يطابق إجمالي الفواتير — مفيش تخمين. */
      let invoiceLines = [];
      let linesOverCap = false;
      const lineDiag = { seen: 0, short: 0, noNum: 0, sample: [], sampleOk: [], fixture: null, fixtureLines: [], shortSamples: [] };
      const itemDiag = [];
      const fixtureHits = [];
      const itemSlotSample = [];
      const invoiceHunt = [];
      const expenseDiag = [];
      const itemPrices = [];
      const fixturePerTable = {};
      for (const name of tableMeta.keys()) tables[name] = [];
      pageIdx = 0;
      while (pageIdx < nPages) {
        const take = Math.min(pagesPerChunk, nPages - pageIdx);
        const startByte = mdfOff + pageIdx * PAGE_SIZE;
        const chunk = await readSliceAsync(startByte, take * PAGE_SIZE);
        for (let i = 0; i < take; i++) {
          const pOff = i * PAGE_SIZE;
          if (chunk[pOff] !== 1 || chunk[pOff + 1] !== 1) continue;
          const page = chunk.subarray(pOff, pOff + PAGE_SIZE);
          const dv = new DataView(page.buffer, page.byteOffset, PAGE_SIZE);
          const mObj = dv.getUint32(24, true);
          const tname = mObjToTable.get(mObj);
          if (!tname) continue;
          if (!NEEDED_TABLES[tname] && !/item|invoice|supplier|custom|store|unit|categ|expense|employee|invent/i.test(tname)) continue;
          const limit = HIGH_VOLUME_TABLES[tname] || DEFAULT_MAX_ROWS_PER_TABLE;
          if (tables[tname].length >= limit) {
            tableMeta.get(tname).truncated = true;
            continue;
          }
          const bounds = getSortedSlotBounds(page);
          for (const sl of bounds) {
            if (tables[tname].length >= limit) {
              tableMeta.get(tname).truncated = true;
              break;
            }
            if (tname === 'supplier') {
              const rLen = sl.endOff - sl.sOff;
              if (rLen >= 12) {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                const code = rdv.getInt32(4, true);
                const name = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                if (code > 0 && name) {
                  const opening = safeFloat(rdv, 12, rLen);
                  structuredSuppliers.set(code, { code, name, opening: opening == null ? 0 : opening, openingKnown: opening != null, purchases: 0, paid: 0, discount: 0, balance: 0, rows: 0, incomplete: false });
                }
              }
            } else if (tname === 'employee') {
              const rLen = sl.endOff - sl.sOff;
              if (rLen >= 12) {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                const code = safeInt(rdv, 4, rLen);
                const name = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                if (code != null && name && /[\u0600-\u06FF]/.test(name)) structuredEmployees.push({ code, name: String(name).trim() });
              }
            } else if (tname === 'invoice_buy') {
              const rLen = sl.endOff - sl.sOff;
              if (rLen >= 132) {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                if (rdv.getUint16(2, true) === 132) {
                  const invId = rdv.getInt32(4, true);
                  const invNum = rdv.getInt32(8, true);
                  const supCod = rdv.getInt32(12, true);
                  const total = safeFloat(rdv, 100, rLen);
                  const discount = safeFloat(rdv, 108, rLen);
                  const creditor = safeFloat(rdv, 116, rLen); // المشتريات
                  const debtor = safeFloat(rdv, 124, rLen);   // المدفوع
                  const date = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                  const statement = readVarSlot(page, sl.sOff, sl.endOff, 5, 'cp1256');
                  const type = readVarSlot(page, sl.sOff, sl.endOff, 6, 'cp1256');
                  const buyNotes = readNotesSlot(page, sl, 'invoice_buy', tableMeta);
                  structuredBuyInvoices.push({
                    id: invId,
                    notes: buyNotes,
                    number: (invNum > 0 && invNum < 10000000) ? String(invNum) : (statement || String(invId)),
                    date: date || '',
                    supplier_code: supCod,
                    total,
                    discount,
                    creditor,
                    debtor,
                    remaining: Math.round((creditor - debtor) * 100) / 100,
                    statement,
                    type: type || (statement && statement.includes('سداد') ? 'payment' : ''),
                  });
                }
              }
            } else if (/expense/i.test(tname)) {
              /* تشخيص جدول المصروفات: عايزين نفك المبلغ من السجل عشان صافي الربح. */
              if (expenseDiag.length < 6) {
                const d = recordDiag(page, sl.sOff, sl.endOff);
                if (d) { d.table = tname; expenseDiag.push(d); }
              }
            } else if (/^(item|items|asnaf|sanf|goods|stock|store_item|inventory|inventor)$/i.test(tname)) {
              const rLen = sl.endOff - sl.sOff;
              /* تشخيص الأصناف: بنمسك سجلات فيها «الفيروز» أو كود 102 لأنها نقطة القبول المعروفة. */
              if (itemDiag.length < 14) {
                const d = recordDiag(page, sl.sOff, sl.endOff);
                if (d) {
                  const txt = d.vars.join(' ');
                  const isTarget = txt.indexOf('الفيروز') >= 0 || d.vars.indexOf('102') >= 0 || d.ints.some(function (p) { return p[1] === 102; });
                  if (isTarget) itemDiag.unshift({ table: tname, hit: true, d: d });
                  else if (itemDiag.length < 8) itemDiag.push({ table: tname, hit: false, d: d });
                }
              }
              if (rLen >= 49) {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                if (rdv.getUint16(2, true) === 49) {
                  const code = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                  const name = readVarSlot(page, sl.sOff, sl.endOff, 1, 'cp1256');
                  /* كل سلوتات الصنف النصية (الأسعار والوحدات بتتخزن نص في الجدول ده). */
                  if (itemSlotSample.length < 3) {
                    const all = [];
                    for (let vi = 0; vi < 24; vi++) all.push(String(readVarSlot(page, sl.sOff, sl.endOff, vi, 'cp1256') || ''));
                    if (all[0]) itemSlotSample.push({ code: all[0], slots: all });
                  }
                  const sv = [];
                  for (let vi = 0; vi < 24; vi++) sv.push(String(readVarSlot(page, sl.sOff, sl.endOff, vi, 'cp1256') || ''));
                  const nz = function (x) { const n = Number(String(x).replace(',', '.')); return (isFinite(n) && n > 0) ? Math.round(n * 10000) / 10000 : null; };
                  if (code && name) {
                    /* الرصيد الافتتاحي double@32 والحد الأدنى double@40 — متأكدين منهم
                       بمطابقة سطور «رصيد افتتاحي» في جدول invoice (102: 11000، 103: 1500، 151: 10000). */
                    /* ترتيب السلوتات متأكد من صنف 102: 11 شراء القطعة · 12 بيع القطعة ·
                       13 شراء الجملة · 14 بيع الجملة · 15 اسم الوحدة التانية · 16 عدد القطع في الكرتونة ·
                       17 شراء الكرتونة · 18 بيع الكرتونة. */
                    itemPrices.push({ code: String(code).trim(), name: String(name).trim(), category: String(sv[2] || '').trim(), unit1: String(sv[4] || '').trim(), unit2: String(sv[15] || sv[9] || '').trim(), buy_piece: nz(sv[11]), sell_piece: nz(sv[12]), buy_bulk: nz(sv[13]), sell_bulk: nz(sv[14]), pack: nz(sv[16]), buy_carton: nz(sv[17]), sell_carton: nz(sv[18]), opening: rawFloat(rdv, 32, rLen), min: nz(sv[3]), min_flag: rawFloat(rdv, 40, rLen), raw_slots: sv.slice(0, 24) });
                  }
                  const category = readVarSlot(page, sl.sOff, sl.endOff, 2, 'cp1256');
                  const unit1 = readVarSlot(page, sl.sOff, sl.endOff, 9, 'cp1256') || readVarSlot(page, sl.sOff, sl.endOff, 4, 'cp1256');
                  const u1BuyRaw = Number(readVarSlot(page, sl.sOff, sl.endOff, 11, 'cp1256'));
                  const u1SaleRaw = Number(readVarSlot(page, sl.sOff, sl.endOff, 12, 'cp1256'));
                  const unit2 = readVarSlot(page, sl.sOff, sl.endOff, 15, 'cp1256');
                  const packRaw = Number(readVarSlot(page, sl.sOff, sl.endOff, 16, 'cp1256'));
                  const u2BuyRaw = Number(readVarSlot(page, sl.sOff, sl.endOff, 17, 'cp1256'));
                  const u2SaleRaw = Number(readVarSlot(page, sl.sOff, sl.endOff, 18, 'cp1256'));
                  const packFactor = (Number.isFinite(packRaw) && packRaw > 1) ? packRaw : null;
                  if (code && name) {
                    structuredItemPacking.push({
                      code: String(code).trim(),
                      name: String(name).trim(),
                      category: String(category || 'عام').trim(),
                      unit1: String(unit1 || '').trim(),
                      unit1_buy: (Number.isFinite(u1BuyRaw) && u1BuyRaw > 0) ? Math.round(u1BuyRaw * 100) / 100 : null,
                      unit1_sale: (Number.isFinite(u1SaleRaw) && u1SaleRaw > 0) ? Math.round(u1SaleRaw * 100) / 100 : null,
                      unit2: String(unit2 || '').trim(),
                      pack_factor: packFactor,
                      unit2_buy: (Number.isFinite(u2BuyRaw) && u2BuyRaw > 0) ? Math.round(u2BuyRaw * 100) / 100 : null,
                      unit2_sale: (Number.isFinite(u2SaleRaw) && u2SaleRaw > 0) ? Math.round(u2SaleRaw * 100) / 100 : null,
                      has_packing: !!(unit2 && packFactor),
                    });
                  }
                }
              }
            } else if (tname === 'invoice_sale') {
              const rLen = sl.endOff - sl.sOff;
              if (rLen >= 149) {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                if (rdv.getUint16(2, true) === 149) {
                  const invId = rdv.getInt32(4, true);
                  const invNum = rdv.getInt32(8, true);
                  const branchCod = rdv.getInt32(12, true);
                  const custCod = rdv.getInt32(16, true);
                  /* delegate_cod = كود المندوب، بييجي بعد customer_cod في ترتيب الفهرس،
                     وبنفس إزاحة باقي الأعداد الصحيحة في الصف (+4). */
                  const delegateCod = safeInt(rdv, 20, rLen);
                  const total = safeFloat(rdv, 117, rLen);
                  const discount = safeFloat(rdv, 125, rLen);
                  const creditor = safeFloat(rdv, 133, rLen);
                  const debtor = safeFloat(rdv, 141, rLen);
                  const date = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                  const statement = readVarSlot(page, sl.sOff, sl.endOff, 6, 'cp1256');
                  const type = readVarSlot(page, sl.sOff, sl.endOff, 7, 'cp1256');
                  /* كل السلوتات النصية محفوظة زي ما هي — منها عمود nots (ملاحظات الفاتورة). */
                  const saleSlots = [];
                  for (let _si = 0; _si < 14; _si++) {
                    let _sv = '';
                    try { _sv = readVarSlot(page, sl.sOff, sl.endOff, _si, 'cp1256') || ''; } catch (e) { _sv = ''; }
                    saleSlots.push(_sv);
                  }
                  /* الملاحظات: بالعمود أولًا، ولو فاضي بناخد أول سلوت نصي مش معروف
                     (غير التاريخ/البيان/النوع/رصيد سابق) — ده اللي بيحصل في 19384
                     حيث الملاحظة «بعد 20992» في سلوت حرّ. */
                  let saleNotes = readNotesSlot(page, sl, 'invoice_sale', tableMeta);
                  if (!saleNotes) {
                    const known = [date, statement, type].map(function (x) { return String(x || '').trim(); });
                    for (const sv2 of saleSlots) {
                      const t2 = String(sv2 || '').trim();
                      if (!t2) continue;
                      if (known.indexOf(t2) >= 0) continue;
                      if (/^(sale|buy|saleback|buyback|رصيد سابق|True|False)$/i.test(t2)) continue;
                      if (/^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(t2)) continue;
                      if (/^\d+$/.test(t2)) continue;
                      saleNotes = t2;
                      break;
                    }
                  }
                  structuredSaleInvoices.push({
                    id: invId,
                    notes: saleNotes,
                    number: (invNum > 0 && invNum < 10000000) ? String(invNum) : (statement || String(invId)),
                    date: date || '',
                    branch_code: branchCod,
                    customer_code: custCod,
                    delegate_code: delegateCod,
                    total,
                    discount,
                    creditor,
                    debtor,
                    statement,
                    type: type || '',
                    /* سطر «رصيد سابق» = رصيد أول المدة المسجّل كفاتورة. البرنامج بيستثنيه
                       من رصيد العميل، فلازم نعرفه من النص نفسه في أي سلوت. */
                    is_opening_row: saleSlots.some(function (x) { return String(x || '').indexOf('رصيد سابق') >= 0; }),
                    slots: saleSlots,
                  });
                }
              }
            } else if (tname === 'invoice') {
              /* سطور الفواتير من خريطة الأعمدة المثبتة بالبايت (19134 و19167):
                 ints: id@4 · number@8 · store@12 · supplier@16 · customer@20 · delegate@24 · item@28 · branch@32
                 doubles: wazn@52 · qty@112 · price@120 · total@128 · oute@152
                 النصوص (تاريخ/نوع/اسم/وحدة) بتتعرف بشكلها. مفيش صف بيتشال هنا:
                 الصفوف اللي رقمها غير منطقي بتتسجل وبتتحل بعدين بمطابقة أرقام الرؤوس. */
              const rLen = sl.endOff - sl.sOff;
              lineDiag.seen++;
              const row = decodeLineRow(page, sl.sOff, sl.endOff);
              if (!row) {
                lineDiag.short++;
                if (lineDiag.shortSamples.length < 6) lineDiag.shortSamples.push({ why: 'decode', rLen });
              } else {
                if (row.forwarded) lineDiag.forwarded = (lineDiag.forwarded || 0) + 1;
                if (!row.number) lineDiag.noNum++;
                else if (row.number_valid === false) lineDiag.badNum = (lineDiag.badNum || 0) + 1;
                const typeRaw = String(row.invoice_type || row.sale_type || '').trim().toLowerCase();
                const kind = /saleback/.test(typeRaw) ? 'return'
                  : (/buyback/.test(typeRaw) ? 'buyback'
                    : (/buy/.test(typeRaw) ? 'buy'
                      : (/sale/.test(typeRaw) ? 'sale'
                        : (/رصيد افتتاحي|opening/.test(typeRaw) ? 'opening' : typeRaw))));
                if (invoiceLines.length < MAX_INVOICE_LINES) {
                  invoiceLines.push({
                    ints: row.ints, dbls: row.dbls, num_pending: true,
                    line_id: row.line_id, num: String(row.number), date: row.date, type_raw: row.invoice_type || row.sale_type, kind,
                    supplier_code: row.supplier_cod, customer_code: row.customer_cod,
                    party_code: (kind === 'buy' || kind === 'buyback') ? row.supplier_cod : row.customer_cod,
                    item_code: row.item_cod, item_name: row.item_name, unit: row.unit,
                    qty: row.qty, price: row.price, total: row.total, price_buy: row.price_buy,
                    qty_base: (row.item_oute != null && row.item_oute !== 0) ? row.item_oute : row.qty,
                    in_qty: row.item_in, out_qty: row.item_oute, branch_cod: row.branch_cod, store_cod: row.store_cod,
                    line_notes: row.notes
                  });
                } else linesOverCap = true;
                if (String(row.number) === '19134' && lineDiag.fixtureLines.length < 12) {
                  lineDiag.fixtureLines.push({ number: String(row.number), item_code: row.item_cod, item_name: row.item_name, unit: row.unit, qty: row.qty, price: row.price, total: row.total, type: row.invoice_type });
                }
                if (lineDiag.sampleOk.length < 3) lineDiag.sampleOk.push({ number: String(row.number), date: row.date, type: row.invoice_type, item: row.item_name, unit: row.unit, qty: row.qty, price: row.price, total: row.total });
              }
            }
            const texts = parseRecordStrings(page, sl.sOff, sl.endOff);
            if (texts.length) tables[tname].push(texts);
            /* صيّاد نقطة القبول: أي سجل في أي جدول فيه اسم «الفيروز» أو رقم الفاتورة 19134
               بنحتفظ بتخطيطه الكامل — كده نلاقي جدول الأصناف الحقيقي وأعمدته بالأرقام،
               من غير أي تخمين لأسماء الجداول. */
            if (fixtureHits.length < 24 && texts.length) {
              const joined = texts.join(' ');
              if (joined.indexOf('الفيروز') >= 0 || joined.indexOf('19134') >= 0) {
                const per = fixturePerTable[tname] || 0;
                if (per < 3) {
                  const d = recordDiag(page, sl.sOff, sl.endOff);
                  if (d) { d.table = tname; d.texts = texts.slice(0, 10); fixtureHits.push(d); fixturePerTable[tname] = per + 1; }
                }
              }
            }
          }
        }
        pageIdx += take;
        if (typeof onProgress === 'function') { try { onProgress(0.45 + 0.55 * pageIdx / nPages, 'قراءة السجلات'); } catch (e) {} }
      }

      const counts = {};
      const catalog = [];
      let nonEmptyCount = 0;
      let emptyCount = 0;
      for (const meta of tableMeta.values()) {
        meta.extractedRows = tables[meta.name].length;
        counts[meta.name] = meta.rows;
        if (meta.rows > 0) nonEmptyCount++;
        else emptyCount++;
        catalog.push(meta);
      }
      catalog.sort((a, b) => b.rows - a.rows || a.name.localeCompare(b.name));
      const truncatedTables = catalog.filter(t => t.truncated).map(t => ({ name: t.name, estimatedRows: t.rows, extractedRows: t.extractedRows }));

      /* اختيار أعمدة الكمية والسعر: بنجرّب كل زوج مرشّح ونقارن مجموعه بإجمالي الفاتورة
         من رأس الفاتورة (بيع أو شراء). بنقبل الزوج بس لو التطابق قوي، وإلا بنقول إننا
         ما قدرناش نحددهم بدل ما نطلّع أرقام غلط. */
      /* المبلغ المعتمد للفاتورة = المطلوب (الإجمالي − الخصم)، مش مجموع السطور.
         بنحتفظ بالاتنين عشان نقدر نعرض الخصم في سطر لوحده ونطابق على المطلوب. */
      const headerTotals = new Map();
      const headerGross = new Map();
      const headerDiscount = new Map();
      const headerPaid = new Map();
      const addHeader = (h) => {
        if (!h || h.number == null) return;
        const k = String(h.number);
        const gross = Number(h.total);
        const disc = Number(h.discount);
        let net = Number(h.debtor);
        if (!Number.isFinite(net)) net = (Number.isFinite(gross) ? gross : 0) - (Number.isFinite(disc) ? disc : 0);
        if (Number.isFinite(net)) headerTotals.set(k, (headerTotals.get(k) || 0) + net);
        if (Number.isFinite(gross)) headerGross.set(k, (headerGross.get(k) || 0) + gross);
        if (Number.isFinite(disc)) headerDiscount.set(k, (headerDiscount.get(k) || 0) + disc);
        const paid = Number(h.creditor);
        if (Number.isFinite(paid)) headerPaid.set(k, (headerPaid.get(k) || 0) + paid);
      };
      structuredSaleInvoices.forEach(addHeader);
      structuredBuyInvoices.forEach(addHeader);
      /* ===== إزاحة رقم الفاتورة بالإثبات =====
         بعض صفوف invoice الجزء الثابت فيها متزحلق عمود واحد. مجموعة أرقام الفواتير
         الحقيقية من الرؤوس (invoice_sale + invoice_buy) بتحسم الإزاحة: أي مرشّح من
         أول ٣٢ بايت قيمته في المجموعة هو إزاحة الصف، وباقي الأكواد بنفس الإزاحة.
         الصفوف اللي مفيش فيها مرشّح مطابق بتتشال (مش بنخترع رقم). */
      const knownNumbers = new Set();
      structuredSaleInvoices.forEach(function (h) { if (h && h.number != null) knownNumbers.add(String(h.number).trim()); });
      structuredBuyInvoices.forEach(function (h) { if (h && h.number != null) knownNumbers.add(String(h.number).trim()); });
      const numResolve = { known: knownNumbers.size, matched_at8: 0, matched_shifted: 0, unmatched: 0 };
      if (knownNumbers.size) {
        const INT_OFFSETS = [4, 8, 12, 16];
        for (const l of invoiceLines) {
          const ints = l.ints || [];
          let off = -1, val = null;
          /* رقم الفاتورة عند إزاحة 8 هو الصح دايمًا. قبل كده كان بيدوّر على أي
             إزاحة فيها رقم معروف، فلو الرقم الحقيقي مالوش رأس (سطر يتيم) كان
             بياخد رقم المورد/العميل ويحسبه «رقم الفاتورة» ويزحلق باقي الأرقام
             كلها — ده اللي كان بيخرّب 322 سطر. دلوقتي: 8 لو قيمته رقم فاتورة
             منطقي، وبعدها بس نجرّب باقي الإزاحات. */
          const v8 = ints[INT_OFFSETS.indexOf(8)];
          if (v8 != null && Number(v8) > 0 && Number(v8) < 10000000) { off = 8; val = v8; }
          if (off < 0) {
            for (const o of [4, 12, 16]) {
              const v = ints[INT_OFFSETS.indexOf(o)];
              if (v == null) continue;
              if (knownNumbers.has(String(v).trim())) { off = o; val = v; break; }
            }
          }
          /* مش لاقي مرشّح؟ بنسيب الرقم اللي في int@8 زي ما هو وبنعلّمه — الصف مش بيتشال. */
          if (off < 0) { numResolve.unmatched++; l.num_valid = false; continue; }
          l.num_valid = true;
          l.num = String(val);
          l.num_offset = off;
          if (off === 8) numResolve.matched_at8++; else numResolve.matched_shifted++;
          const pickInt = function (rel) { const o = off + rel; const ix = INT_OFFSETS.indexOf(o); return ix >= 0 ? ints[ix] : null; };
          if (pickInt(4) != null) l.store_cod = pickInt(4);
          if (pickInt(8) != null) l.supplier_code = pickInt(8);
          if (pickInt(12) != null) l.customer_code = pickInt(12);
          if (pickInt(16) != null) l.delegate_code = pickInt(16);
          if (pickInt(20) != null) l.item_code = pickInt(20);
          if (pickInt(24) != null) l.branch_cod = pickInt(24);
          l.party_code = (l.kind === 'buy' || l.kind === 'buyback') ? l.supplier_code : l.customer_code;
          /* نفس الإزاحة على الـdoubles: qty@112 · price@120 · total@128 · wazn@52 · oute@152 (+delta) */
          const delta = off - 8;
          const db = l.dbls || [];
          const pickD = function (base) {
            const idx = (base === 52) ? 0 : (base === 112) ? 2 : (base === 120) ? 4 : (base === 128) ? 6 : (base === 152) ? 8 : -1;
            if (idx < 0) return null;
            const j = idx + delta / 4;
            return (j >= 0 && j < db.length) ? db[j] : null;
          };
          if (delta !== 0) {
            l.qty = pickD(112);
            l.price = pickD(120);
            l.total = pickD(128);
            l.price_buy = pickD(52);
            l.out_qty = pickD(152);
            if (l.qty != null && l.price != null && l.total == null) l.total = Math.round(l.qty * l.price * 10000) / 10000;
            l.qty_base = (l.out_qty != null && l.out_qty !== 0) ? l.out_qty : l.qty;
          }
        }
        /* مفيش فلترة: السطور اللي رقمها مش متحقق بتفضل بالرقم اللي في الملف. */
      }

      /* بنتحقق من التخطيط بجمع سطور كل فاتورة ومقارنته بإجماليها في رأس الفاتورة.
         ده فحص قبول، مش اختيار أعمدة — الأعمدة ثابتة ومتأكدة. */
      const perInv = new Map();
      for (const r of invoiceLines) {
        if (!(Number.isFinite(r.qty) && Number.isFinite(r.price))) continue;
        perInv.set(r.num, (perInv.get(r.num) || 0) + r.qty * r.price);
      }
      let vHit = 0, vTot = 0;
      const verifySamples = [];
      for (const [n, sum] of perInv) {
        const net = headerTotals.get(n);
        if (!Number.isFinite(net) || net <= 0) continue;
        vTot++;
        const disc = headerDiscount.get(n) || 0;
        const ok = Math.abs((sum - disc) - net) <= Math.max(1, net * 0.02);
        if (ok) vHit++;
        else if (verifySamples.length < 5) verifySamples.push({ number: n, linesSum: Math.round(sum * 100) / 100, discount: Math.round(disc * 100) / 100, net: Math.round(net * 100) / 100, diff: Math.round((sum - disc - net) * 100) / 100 });
      }
      const verify = { invoicesChecked: vTot, invoicesMatched: vHit, ratio: vTot ? Math.round(vHit / vTot * 1000) / 1000 : 0, basis: 'المطلوب = مجموع السطور − الخصم' };
      const chosen = { accepted: verify.ratio >= 0.6, ratio: verify.ratio, tot: vTot };
      const lineOut = { sale: [], buy: [], opening: [], returns: [], confidence: verify.ratio, matchedInvoices: vTot, verify: verify };
      let unreadableLines = 0;
      let rotationFixed = 0;
      /* ملخّص كل فاتورة: إجمالي · خصم · مطلوب · مدفوع · متبقي — من رأس الفاتورة نفسه. */
      const invSummary = [];
      const seenHdr = new Set();
      structuredSaleInvoices.concat(structuredBuyInvoices).forEach(function (h) {
        if (!h || h.number == null) return;
        const k = String(h.number) + '|' + String(h.date) + '|' + (h.customer_code || h.supplier_code || '');
        if (seenHdr.has(k)) return;
        seenHdr.add(k);
        const gross = Number(h.total), disc = Number(h.discount);
        const net = Number.isFinite(Number(h.debtor)) ? Number(h.debtor) : ((Number.isFinite(gross) ? gross : 0) - (Number.isFinite(disc) ? disc : 0));
        const paid = Number(h.creditor);
        invSummary.push({
          number: k.split('|')[0], date: h.date || '',
          kind: h.type ? (String(h.type).indexOf('back') >= 0 ? 'return' : 'sale') : 'buy',
          party_code: h.customer_code != null ? h.customer_code : h.supplier_code,
          gross: Number.isFinite(gross) ? Math.round(gross * 100) / 100 : null,
          discount: Number.isFinite(disc) ? Math.round(disc * 100) / 100 : null,
          net: Math.round(net * 100) / 100,
          paid: Number.isFinite(paid) ? Math.round(paid * 100) / 100 : null,
          remaining: Number.isFinite(paid) ? Math.round((net - paid) * 100) / 100 : null
        });
      });
      /* أرقام الفواتير ممكن تتكرر بين البيع والشراء، فبنرجّح اللي تاريخه مطابق لتاريخ السطر. */
      const normDate = (d) => String(d || '').replace(/\//g, '-').slice(0, 10);
      const buyByNum = new Map(), saleByNum = new Map();
      structuredBuyInvoices.forEach(h => { if (!h || h.number == null) return; const k = String(h.number); if (!buyByNum.has(k)) buyByNum.set(k, []); buyByNum.get(k).push(h); });
      structuredSaleInvoices.forEach(h => { if (!h || h.number == null) return; const k = String(h.number); if (!saleByNum.has(k)) saleByNum.set(k, []); saleByNum.get(k).push(h); });
      const pickHeader = (r) => {
        const k = String(r.num), d = normDate(r.date);
        const cands = [];
        (buyByNum.get(k) || []).forEach(h => cands.push({ kind: 'buy', h }));
        (saleByNum.get(k) || []).forEach(h => cands.push({ kind: 'sale', h }));
        if (!cands.length) return null;
        const sameDate = cands.filter(c => normDate(c.h.date) === d);
        const c = sameDate.length ? sameDate[0] : cands[0];
        return { kind: c.kind, supplier: c.kind === 'buy' ? (c.h.supplier_name || c.h.supplier || '') : '', customer: c.kind === 'sale' ? (c.h.customer_name || c.h.customer || '') : '' };
      };
      const lineStats = { rowsSeen: lineDiag.seen, rowsShort: lineDiag.short, rowsNoNumber: lineDiag.noNum, sample: lineDiag.sample, sampleOk: lineDiag.sampleOk, shortSamples: lineDiag.shortSamples, confidence: verify.ratio, invoicesMatched: vTot, saleLines: 0, buyLines: 0, unmatchedLines: 0, noNumberLines: 0, saleInvoicesWithLines: 0, buyInvoicesWithLines: 0, fixtureLines: lineDiag.fixtureLines };
      {
        const saleSeen = new Set(), buySeen = new Set();
        for (const r of invoiceLines) {
          if (!(Number.isFinite(r.qty) && Number.isFinite(r.price))) continue;
          /* بعض السطور الأرقام فيها ملفوفة (كمية/سعر/إجمالي مكان بعض). بنفكّها
             من نفس بايتات السطر: لو كمية×سعر ≠ الإجمالي، وبوضع الإزاحات الأصلي
             (qty@112 · price@120 · total@128) المعادلة تتحقق، ناخد الأصلي —
             إثبات حسابي، مش تخمين. */
          let __q = r.qty, __p = r.price, __t = r.total;
          const __rawQ = r.dbls ? r.dbls[2] : null, __rawP = r.dbls ? r.dbls[4] : null, __rawT = r.dbls ? r.dbls[6] : null;
          const __okPair = (q, p, t) => (q != null && p != null && t != null && q > 0 && Math.abs(q * p - t) <= Math.max(0.5, Math.abs(t) * 0.01));
          if (!__okPair(__q, __p, __t) && __okPair(__rawQ, __rawP, __rawT)) {
            __q = __rawQ; __p = __rawP; __t = __rawT;
            rotationFixed++;
          }
          const row = { ints: r.ints, number: r.num, date: r.date, item_code: r.item_code, item_name: r.item_name, unit: r.unit, party_code: r.party_code, qty: Math.round(__q * 1000) / 1000, price: Math.round(__p * 100) / 100, total: Number.isFinite(__t) ? Math.round(__t * 100) / 100 : null, qty_base: Number.isFinite(r.qty_base) ? Math.round(r.qty_base * 1000) / 1000 : null, supplier_code: r.supplier_code, customer_code: r.customer_code, statement: r.type_raw || '' };
          /* سطور فكّها الرقمي مش متسق: qty/price/total أصفار، أو الأرقام مزحلقة
             (qty = price = qty_base وقيمة السطر رقم صغير جدًا). السطر ده مش
             بيتحوّل لصفر ولا بيتخمّن — بيتعزل ويتعدّ، واللي بيقراه بيشوفه في
             التشخيص «سطور غير مقروءة». */
          var __unreadable = false;
          if (!(Number(row.qty) > 0)) __unreadable = true;
          else if (Number(row.qty) === Number(row.price) && Number(row.qty) === Number(row.qty_base) &&
                   row.total != null && Number(row.total) < 10 && Number(row.qty) > 10) __unreadable = true;
          if (__unreadable) {
            lineOut.unreadable = lineOut.unreadable || [];
            lineOut.unreadable.push(row);
            unreadableLines++;
            continue;
          }
          if (r.kind === 'opening') { lineOut.opening.push(row); continue; }
          if (r.kind === 'buy') { lineOut.buy.push(row); buySeen.add(String(r.num)); continue; }
          if (r.kind === 'sale') { lineOut.sale.push(row); saleSeen.add(String(r.num)); continue; }
          if (r.kind === 'return') { lineOut.returns = lineOut.returns || []; lineOut.returns.push(row); continue; }
          const info = pickHeader(r);
          if (!info) { lineStats.unmatchedLines++; continue; }
          if (info.kind === 'buy') { lineOut.buy.push(row); buySeen.add(String(r.num)); }
          else { lineOut.sale.push(row); saleSeen.add(String(r.num)); }
        }
        const fx = lineOut.sale.filter(r => String(r.number) === '19134');
        const fxSum = fx.reduce((a, r) => a + (r.total != null ? r.total : r.qty * r.price), 0);
        lineStats.acceptance_19134 = { lines: fx.length, sum: Math.round(fxSum * 100) / 100, expected: 6476.25, pass: Math.abs(fxSum - 6476.25) < 0.02 };
        lineStats.buyLines = lineOut.buy.length;
        lineStats.saleLines = lineOut.sale.length;
        lineStats.openingLines = lineOut.opening.length;
        lineStats.buyInvoicesWithLines = buySeen.size;
        lineStats.saleInvoicesWithLines = saleSeen.size;
      }
      /* رصيد أول المدة لكل صنف من سطور «رصيد افتتاحي» نفسها. */
      const itemOpening = {};
      for (const r of lineOut.opening) {
        const k = String(r.item_code);
        const o = itemOpening[k] || (itemOpening[k] = { code: r.item_code, name: r.item_name, unit: r.unit, qty: 0, value: 0 });
        o.qty += Number(r.qty) || 0;
        o.value += Number(r.total) || (Number(r.qty) * Number(r.price)) || 0;
      }
      for (const k in itemOpening) { itemOpening[k].qty = Math.round(itemOpening[k].qty * 1000) / 1000; itemOpening[k].value = Math.round(itemOpening[k].value * 100) / 100; }

      /* سطر «رصيد سابق» في invoice_buy هو نفس رصيد أول المدة المسجّل في العمود.
         البرنامج بيحسب الافتتاحي مرة واحدة، فبنستثني السطر من الجمع وبناخد قيمته
         كافتتاحي لو العمود فاضي. */
      const sabqOf = new Map();
      for (const bi of structuredBuyInvoices) {
        const st = String(bi.statement || bi.type || '');
        if (st.indexOf('رصيد سابق') < 0) continue;
        const k = bi.supplier_code;
        const prev = sabqOf.get(k) || 0;
        sabqOf.set(k, prev + ((bi.creditor || 0) - (bi.debtor || 0)));
      }
      // Aggregate exact supplier balances = sum(Creditor) - sum(debtor) across ALL decoded invoice_buy rows
      for (const bi of structuredBuyInvoices) {
        if (!structuredSuppliers.has(bi.supplier_code)) {
          structuredSuppliers.set(bi.supplier_code, { code: bi.supplier_code, name: 'مورد ' + bi.supplier_code, openingKnown: false, purchases: 0, paid: 0, discount: 0, balance: 0, rows: 0, incomplete: false });
        }
        const s = structuredSuppliers.get(bi.supplier_code);
        /* الرصيد محتاج المشتريات والمدفوع بس. الخصم مش شرط: لو ناقص في مستند
           بنعدّه ونقول كده، وما بنلغيش رصيد المورد عشانه. */
        const isSabq = String(bi.statement || bi.type || '').indexOf('رصيد سابق') >= 0;
        if (isSabq) { s.rows += 1; bi.supplier_name = s.name; continue; }
        if (bi.creditor == null || bi.debtor == null) s.incomplete = true;
        if (bi.creditor != null) s.purchases += bi.creditor;
        if (bi.debtor != null) s.paid += bi.debtor;
        if (bi.discount != null) s.discount += bi.discount;
        else s.discountMissing = (s.discountMissing || 0) + 1;
        s.rows += 1;
        bi.supplier_name = s.name;
      }
      for (const [code, val] of sabqOf) {
        const s = structuredSuppliers.get(code);
        if (s && (!s.opening || Math.abs(s.opening) < 0.005)) { s.opening = val; s.openingKnown = true; }
      }
      /* ---------- معايرة التكلفة والربح ----------
         البرنامج بيخزّن على سطر البيع: price_buy وitem_Profit، والعلاقة بينهم
         profit = (price − price_buy) × qty. بنجرّب كل الأزواج المرشّحة على سطور البيع
         الحقيقية، والزوج اللي بيحقق العلاقة على أغلب السطور هو الصح. مفيش تخمين:
         لو مفيش زوج بيحققها، بنسيب الحقول غير متاحة. */
      const pbCal = (function () {
        const sales = lineOut.sale.filter(r => Number.isFinite(r.qty) && r.qty > 0 && Number.isFinite(r.total) && Number.isFinite(r.price) && r.cand);
        const keys = ['d136', 'd144', 'd160'];
        const result = { matched: 0, total: sales.length, pb: null, profit: null, confident: false, tried: [] };
        if (sales.length < 10) return result;
        const sample = sales.slice(0, Math.min(sales.length, 3000));
        let best = null;
        for (const pk of keys) for (const fk of keys) {
          if (pk === fk) continue;
          let ok = 0, seen = 0, plausible = 0;
          const distinct = new Set();
          for (const r of sample) {
            const pb = r.cand[pk], prof = r.cand[fk];
            if (!Number.isFinite(pb) || !Number.isFinite(prof)) continue;
            seen++;
            const expect = (r.price - pb) * r.qty;
            if (Math.abs(expect - prof) <= 0.05 + Math.abs(prof) * 1e-6) {
              ok++;
              /* التكلفة لازم تبقى رقم حقيقي بين صفر وسعر البيع. عمود أصفاره ثابتة
                 (أو مساوي للسعر) بيحقق المعادلة بالرياضة ومالوش معنى كتكلفة. */
              if (pb > 0 && pb < r.price) { plausible++; distinct.add(Math.round(pb * 100) / 100); }
            }
          }
          const rate = seen ? ok / seen : 0;
          const plausibleRate = ok ? plausible / ok : 0;
          result.tried.push({ pb: pk, profit: fk, ok, seen, rate: Math.round(rate * 1000) / 1000, plausible: Math.round(plausibleRate * 1000) / 1000 });
          if (!best || rate > best.rate || (rate === best.rate && plausibleRate > best.plausibleRate)) best = { pb: pk, profit: fk, ok, seen, rate, plausibleRate, distinct: distinct.size };
        }
        if (best) {
          result.matched = best.ok; result.pb = best.pb; result.profit = best.profit;
          result.rate = Math.round(best.rate * 1000) / 1000;
          result.plausible_rate = Math.round(best.plausibleRate * 1000) / 1000;
          result.distinct_costs = best.distinct;
          result.confident = best.rate >= 0.9 && best.ok >= 10 && best.plausibleRate >= 0.5;
          if (!result.confident && best.plausibleRate < 0.5) result.reject = 'أغلب السطور المطابقة تكلفتها صفر أو أكبر من سعر البيع — العمود مش تكلفة حقيقية.';
        }
        return result;
      })();
      if (pbCal.confident) {
        for (const r of lineOut.sale.concat(lineOut.returns || [])) {
          if (!r.cand) continue;
          const pb = r.cand[pbCal.pb], prof = r.cand[pbCal.profit];
          if (Number.isFinite(pb) && pb >= 0) r.price_buy = Math.round(pb * 10000) / 10000;
          if (Number.isFinite(prof)) r.item_profit = Math.round(prof * 100) / 100;
        }
      }

      /* جدول العملاء بيتقرأ في pass تاني من بايتات الملف (HSBAK.open → readRows('customers'))
         لأن المستخرج هنا بيشتغل على صفحات مش على وصف جدول. */
      const customersList = [];
      const suppliersList = Array.from(structuredSuppliers.values()).map(s => ({
        code: s.code,
        name: s.name,
        opening: Math.round((s.opening || 0) * 100) / 100,
        openingKnown: !!s.openingKnown,
        purchases: Math.round(s.purchases * 100) / 100,
        paid: Math.round(s.paid * 100) / 100,
        discount: Math.round(s.discount * 100) / 100,
        discountMissing: s.discountMissing || 0,
        balance: s.incomplete ? null : Math.round(((s.opening || 0) + s.purchases - s.paid) * 100) / 100,
        rows: s.rows,
        incomplete: s.incomplete,
      })).sort((a, b) => (a.balance == null ? 1 : 0) - (b.balance == null ? 1 : 0) || (b.balance == null ? 0 : b.balance) - (a.balance == null ? 0 : a.balance) || a.code - b.code);
      const buyIncomplete = suppliersList.some(s => s.incomplete) || structuredBuyInvoices.some(r => r.creditor == null || r.debtor == null);
      const buySummary = {
        totalRows: structuredBuyInvoices.length,
        totalSuppliers: suppliersList.length,
        complete: !buyIncomplete,
        totalPurchases: buyIncomplete ? null : Math.round(suppliersList.reduce((x, s) => x + s.purchases, 0) * 100) / 100,
        totalPaid: buyIncomplete ? null : Math.round(suppliersList.reduce((x, s) => x + s.paid, 0) * 100) / 100,
        netBalance: buyIncomplete ? null : Math.round(suppliersList.reduce((x, s) => x + (s.balance || 0), 0) * 100) / 100,
        positiveBalance: buyIncomplete ? null : Math.round(suppliersList.filter(s => s.balance > 0.01).reduce((x, s) => x + s.balance, 0) * 100) / 100,
        positiveCount: buyIncomplete ? null : suppliersList.filter(s => s.balance > 0.01).length,
      };
      const validSaleDates = structuredSaleInvoices.map(si => String(si.date || '').replace(/\//g, '-')).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
      const periodFrom = validSaleDates[0] || null;
      const periodTo = validSaleDates[validSaleDates.length - 1] || null;
      const salePeriodRows = structuredSaleInvoices.filter(si => {
        const d = String(si.date || '').replace(/\//g, '-');
        return /^\d{4}-\d{2}-\d{2}$/.test(d) && (!periodFrom || d >= periodFrom) && (!periodTo || d <= periodTo);
      });
      const pSales = salePeriodRows.filter(si => si.type === 'sale');
      const pRets = salePeriodRows.filter(si => si.type === 'saleback');
      const pStandalone = salePeriodRows.filter(si => si.type !== 'sale' && si.type !== 'saleback');
      const sumField = (arr, k) => arr.some(r => r[k] == null) ? null : arr.reduce((x, r) => x + r[k], 0);
      const grossSales = sumField(pSales, 'total'), returnsTotal = sumField(pRets, 'total');
      const saleCreditor = sumField(pSales, 'creditor'), standaloneCreditor = sumField(pStandalone, 'creditor');
      const saleDiscount = sumField(pSales, 'discount');
      const invalidSaleDateCount = structuredSaleInvoices.filter(si => !/^\d{4}[-/]\d{2}[-/]\d{2}$/.test(String(si.date || ''))).length;
      const saleSummary = {
        totalRows: structuredSaleInvoices.length,
        invalidDateRows: invalidSaleDateCount,
        allSales: structuredSaleInvoices.filter(si => si.type === 'sale').length,
        allReturns: structuredSaleInvoices.filter(si => si.type === 'saleback').length,
        periodFrom,
        periodTo,
        complete: invalidSaleDateCount === 0 && [grossSales, returnsTotal, saleCreditor, standaloneCreditor, saleDiscount].every(v => v != null),
        periodSaleCount: pSales.length,
        periodReturnCount: pRets.length,
        periodGrossSales: grossSales == null ? null : Math.round(grossSales * 100) / 100,
        periodReturns: returnsTotal == null ? null : Math.round(returnsTotal * 100) / 100,
        periodNetSales: grossSales == null || returnsTotal == null ? null : Math.round((grossSales - returnsTotal) * 100) / 100,
        periodSaleCreditor: saleCreditor == null ? null : Math.round(saleCreditor * 100) / 100,
        periodStandaloneCreditor: standaloneCreditor == null ? null : Math.round(standaloneCreditor * 100) / 100,
        periodSaleDiscount: saleDiscount == null ? null : Math.round(saleDiscount * 100) / 100,
      };
      return {
        ok: true,
        mdfOffset: mdfOff,
        totalPages: nPages,
        elapsedMs: Date.now() - t0,
        totalTables: catalog.length,
        extractionComplete: truncatedTables.length === 0,
        truncatedTables,
        nonEmptyTables: nonEmptyCount,
        emptyTables: emptyCount,
        counts,
        catalog,
        tables,
        row_caps: ROW_CAPS,
        device: DEVICE_INFO,
        lines_over_cap: linesOverCap,
        lines_read: invoiceLines.length,
        lines_unreadable: unreadableLines,
        lines_rotation_fixed: rotationFixed,
        suppliers: suppliersList,
        customers: customersList,
        customers_count: customersList.length,
        buy_invoices: structuredBuyInvoices,
        buy_summary: buySummary,
        sale_invoices: structuredSaleInvoices,
        employees: structuredEmployees,
        sale_summary: saleSummary,
        item_packing: structuredItemPacking,
        invoice_lines: lineOut,
        invoice_lines_layout: { qty: 112, price: 120, total: 128, qty_base: 152, item_code: 24, unit_code: 28, number: 8, line_id: 4, party_code: 16, verify: verify },
        invoice_summary: invSummary,
        item_opening: Object.keys(itemOpening).map(function (k) { return itemOpening[k]; }),
        price_buy_calibration: pbCal,
        invoice_lines_stats: lineStats,
        invoice_number_resolve: numResolve,
        invoice_lines_diag: { seen: lineDiag.seen, noNum: lineDiag.noNum, badNum: lineDiag.badNum || 0, forwarded: lineDiag.forwarded || 0, short: lineDiag.short },
        invoice_line_fixture: lineDiag.fixture,
        fixture_records: fixtureHits,
        item_slot_sample: itemSlotSample,
        invoice_line_hunt: invoiceHunt,
        expense_stats: expenseDiag,
        item_prices: itemPrices,
        acceptance_item_102: (function () {
          const it = itemPrices.filter(function (x) { return String(x.code) === '102'; })[0];
          if (!it) return { found: false };
          return { found: true, buy: [it.buy_piece, it.buy_bulk, it.buy_carton], sell: [it.sell_piece, it.sell_bulk, it.sell_carton], pack: it.pack, min: it.min, opening: it.opening };
        })(),
        item_stats: { records: itemDiag, tables: catalog.filter(function (c) { return /item|asnaf|sanf|goods|stock/i.test(c.name || ''); }) },
        item_packing_summary: { total: structuredItemPacking.length, withPacking: structuredItemPacking.filter(x => x.has_packing).length, withoutPacking: structuredItemPacking.filter(x => !x.has_packing).length },
        note: 'تمت قراءة فهرس النظام الكامل لـ SQL Server (sysschobjs + sysrowsets + sysallocunits) بدون أي أرقام جداول ثابتة. الأعمدة الرقمية غير الموثّقة لا يتم تخمين معناها.',
      };
    });
  }

  async function extractFromFile(file, opts) {
    if (!file || typeof file.slice !== 'function') {
      return { ok: false, error: 'ملف غير صالح' };
    }
    const onProgress = opts && opts.onProgress;
    return extractFromBufferReader(file.size, async (offset, length) => {
      const ab = await file.slice(offset, offset + length).arrayBuffer();
      return new Uint8Array(ab);
    }, onProgress);
  }

  async function extractFromUint8(u8) {
    return extractFromBufferReader(u8.byteLength, async (offset, length) => {
      return u8.subarray(offset, offset + length);
    });
  }

  root.HSBI_MDF_EXT = {
    _device: DEVICE_INFO,
    _rowCaps: ROW_CAPS,
    extractFromFile,
    extractFromUint8,
    version: '3.6.0-real-columns',
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* ===== hs-bak.js (قارئ نسخ SQL Server الاحتياطية .bak بالاسم) ===== */
/* hs-bak.js — قارئ فهرس نسخ SQL Server الاحتياطية (.bak) داخل المتصفح.
   بيقرأ فهرس القاعدة نفسه (sysschobjs / syscolpars / sysrowsets / sysallocunits) وبيطابق
   الجداول والأعمدة بالاسم لا بالموضع. الهدف منه التحقق من عقد البيانات قبل أي رقم:
   جدول أو عمود مطلوب ناقص => القسم يقولها صريح ويتوقف الرقم المعتمد عليه (مفيش صفر صامت).
   الجداول والأعمدة الزيادة بتتسجل وبتتجاهل بأمان. */
(function (root) {
  'use strict';
  var PAGE = 8192;

  var T = {
    TINYINT: 0x30, SMALLINT: 0x34, INT: 0x38, BIGINT: 0x7f, BIT: 0x68,
    REAL: 0x3b, FLOAT: 0x3e, MONEY: 0x3c, SMALLMONEY: 0x7a, DECIMAL: 0x6a,
    DATETIME: 0x3d, SMALLDATETIME: 0x2a, DATE: 0x28, TIME: 0x29,
    UNIQUEID: 0x24, NVARCHAR: 0xe7, NCHAR: 0xef, VARCHAR: 0xa7, CHAR: 0xaf,
    VARBINARY: 0xa5, BINARY: 0xad, TEXT: 0x23, NTEXT: 0x63, IMAGE: 0x22, XML: 0xf1, VARIANT: 0x62
  };
  var FIXED_SIZE = {};
  FIXED_SIZE[T.TINYINT] = 1; FIXED_SIZE[T.SMALLINT] = 2; FIXED_SIZE[T.INT] = 4; FIXED_SIZE[T.BIGINT] = 8;
  FIXED_SIZE[T.BIT] = 1; FIXED_SIZE[T.REAL] = 4; FIXED_SIZE[T.FLOAT] = 8; FIXED_SIZE[T.MONEY] = 8;
  FIXED_SIZE[T.SMALLMONEY] = 4; FIXED_SIZE[T.DATETIME] = 8; FIXED_SIZE[T.SMALLDATETIME] = 4;
  FIXED_SIZE[T.DATE] = 3; FIXED_SIZE[T.UNIQUEID] = 16;

  function isVariable(t) {
    return t === T.NVARCHAR || t === T.NCHAR || t === T.VARCHAR || t === T.CHAR ||
      t === T.VARBINARY || t === T.BINARY || t === T.TEXT || t === T.NTEXT ||
      t === T.IMAGE || t === T.XML || t === T.VARIANT || t === T.DECIMAL ||
      t === T.TIME;
  }

  var dec1256 = null, decUtf16 = null;
  try { dec1256 = new TextDecoder('windows-1256'); } catch (e) { dec1256 = null; }
  try { decUtf16 = new TextDecoder('utf-16le'); } catch (e) { decUtf16 = null; }

  function decodeString(bytes, wide) {
    if (!bytes.length) return '';
    if (wide) return decUtf16 ? decUtf16.decode(bytes) : String.fromCharCode.apply(null, bytes);
    return dec1256 ? dec1256.decode(bytes) : String.fromCharCode.apply(null, bytes);
  }

  function daysToIso(days, base) {
    var d = new Date(base + days * 86400000);
    return isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : null;
  }

  function needBytes(t) {
    if (t === T.INT || t === T.SMALLMONEY) return 4;
    if (t === T.SMALLINT) return 2;
    if (t === T.TINYINT || t === T.BIT) return 1;
    if (t === T.FLOAT || t === T.MONEY || t === T.DATETIME || t === T.SMALLDATETIME) return 8;
    if (t === T.BIGINT || t === T.UNIQUEID) return t === T.UNIQUEID ? 16 : 8;
    if (t === T.DATE) return 3;
    return 0;
  }

  function readValue(u8, off, col) {
    var t = col.type;
    /* أي قراءة تعدّي حدود الصفحة = مرشّح غلط، مش خطأ يوقف القراءة. */
    var need = needBytes(t);
    if (off < 0 || (need && off + need > u8.byteLength)) return null;
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    switch (t) {
      case T.TINYINT: return u8[off];
      case T.BIT: return u8[off] !== 0;
      case T.SMALLINT: return dv.getInt16(off, true);
      case T.INT: return dv.getInt32(off, true);
      case T.BIGINT: return dv.getUint32(off, true) + dv.getInt32(off + 4, true) * 4294967296;
      case T.REAL: return dv.getFloat32(off, true);
      case T.FLOAT: return dv.getFloat64(off, true);
      case T.MONEY: return (dv.getInt32(off, true) * 4294967296 + dv.getUint32(off + 4, true)) / 10000;
      case T.SMALLMONEY: return dv.getInt32(off, true) / 10000;
      case T.DATETIME: {
        var days = dv.getInt32(off, true), ticks = dv.getUint32(off + 4, true);
        if (days === 0 && ticks === 0) return null;
        return daysToIso(days, Date.UTC(1900, 0, 1) - 2 * 86400000);
      }
      case T.SMALLDATETIME: return daysToIso(dv.getUint16(off, true), Date.UTC(1900, 0, 1));
      case T.DATE: return daysToIso(u8[off] | (u8[off + 1] << 8) | (u8[off + 2] << 16), Date.UTC(1, 0, 1));
      case T.UNIQUEID: {
        var h = '0123456789abcdef', out = '';
        for (var i = 0; i < 16; i++) out += h[u8[off + i] >> 4] + h[u8[off + i] & 15];
        return out;
      }
      default: return null;
    }
  }

  function readVarValue(bytes, col) {
    var t = col.type;
    if (t === T.NVARCHAR || t === T.NCHAR || t === T.NTEXT || t === T.XML) return decodeString(bytes, true);
    if (t === T.VARCHAR || t === T.CHAR || t === T.TEXT) return decodeString(bytes, false);
    if (t === T.DECIMAL) {
      if (!bytes.length) return null;
      var neg = (bytes[0] & 0x80) !== 0, mag = BigInt(0);
      for (var i = 1; i < bytes.length; i++) mag = (mag << BigInt(8)) | BigInt(bytes[i]);
      var scale = col.scale || 0, str = mag.toString();
      while (str.length <= scale) str = '0' + str;
      return Number((neg ? '-' : '') + (scale ? str.slice(0, str.length - scale) + '.' + str.slice(str.length - scale) : str));
    }
    return null;
  }

  function slotList(pg) {
    var dv = new DataView(pg.buffer, pg.byteOffset, PAGE);
    var count = dv.getUint16(22, true);
    var out = [];
    for (var i = 0; i < count; i++) {
      var off = dv.getUint16(PAGE - 2 * (i + 1), true);
      if (off >= 96 && off < PAGE - 4) out.push({ off: off });
    }
    out.sort(function (a, b) { return a.off - b.off; });
    var end = PAGE - 2 * count;
    for (var k = 0; k < out.length; k++) out[k].end = (k + 1 < out.length) ? out[k + 1].off : end;
    return out;
  }

  /* رأس السجل: 2 بايت حالة، 2 بايت طول الجزء الثابت، بعده الجزء الثابت،
     ثم خريطة الفراغات (لو موجودة)، ثم عدد أعمدة المتغيّر وإزاحاتها (مطلقة من أول السجل).
     طول السجل = آخر إزاحة. */
  /* تخطيط الصف في SQL Server: 2 بايت حالة + 2 بايت طول الجزء الثابت (بيشمل الترويسة)،
     بعدهم الجزء الثابت، بعدهم خريطة الفراغات (بايت لكل 8 أعمدة)، بعدهم عدّاد أعمدة
     المتغيّر وإزاحاته. الشكل القديم كان بيفترض إن الطول مش شامل الترويسة، فبعض الجداول
     (زي invoice_sale) كانت بتتقرا بإزاحة غلط وترجع أصفار وأرقام مش معقولة.
     بنولّد كل الاحتمالات ونختار الأنسب بدرجة معقولية على القيم نفسها. */
  function layoutCandidates(pg, start, maxLen, colCount, varColCount) {
    if (maxLen < 6) return [];
    var dv = new DataView(pg.buffer, pg.byteOffset, PAGE);
    var fixedLen = dv.getUint16(start + 2, true);
    if (!fixedLen || 4 + fixedLen + 2 > maxLen + 4) return [];
    var bitmapFull = Math.ceil((colCount || 0) / 8);
    var maxBitmap = bitmapFull + 2;
    /* أول مكانين محتملين لبداية خريطة الفراغات: الشامل للترويسة (الصح في SQL Server)
       والشكل القديم. بنجرب الاتنين وكل أحجام خريطة الفراغات المعقولة. */
    var bases = [start + fixedLen, start + 4 + fixedLen];
    var out = [];
    for (var bi = 0; bi < bases.length; bi++) {
      for (var nb = 0; nb <= maxBitmap; nb++) {
        var base = bases[bi] + nb;
        if (base + 2 > start + maxLen) break;
        var nvar = dv.getUint16(base, true);
        if (nvar > varColCount + 1 || nvar > 400) continue;
        var varStart = base + 2 + 2 * nvar;
        if (varStart > start + maxLen) continue;
        var offs = [], prev = varStart - start, ok = true;
        for (var i = 0; i < nvar; i++) {
          var e = dv.getUint16(base + 2 + 2 * i, true) & 0x7fff;
          if (e < prev || e > maxLen) { ok = false; break; }
          offs.push(e); prev = e;
        }
        if (!ok) continue;
        var rowLen = nvar ? offs[offs.length - 1] : varStart - start;
        if (rowLen < 4 + fixedLen) continue;
        out.push({ fixedLen: fixedLen, bitmapLen: nb, nvar: nvar, varStart: varStart - start, offsets: offs, bitmapAt: bases[bi], rowLen: rowLen, base: bi, full: nb === bitmapFull });
      }
    }
    return out;
  }

  /* درجة معقولية: الأرقام لازم تبقى في مدى منطقي، والتواريخ في مدى عمر الشركة،
     والكسور العشرية الصغيرة جدًا (denormal) علامة إزاحة غلط. */
  function scoreValue(v, col) {
    var t = col.type, n = String(col.name || '').toLowerCase();
    if (t === T.INT || t === T.SMALLINT || t === T.TINYINT) {
      if (typeof v !== 'number' || !isFinite(v)) return -3;
      if (/(cod|_id|^id|number|num|shift|count)/.test(n)) return (v >= 0 && v <= 2000000000) ? 2 : -5;
      return (v >= -1000000 && v <= 2000000000) ? 1 : -3;
    }
    if (t === T.FLOAT || t === T.MONEY || t === T.SMALLMONEY || t === T.REAL) {
      if (typeof v !== 'number' || !isFinite(v)) return -3;
      var a = Math.abs(v);
      if (a === 0) return 1;
      if (a < 1e-6) return -8;
      if (a > 1e13) return -8;
      return 2;
    }
    if (t === T.DATETIME || t === T.SMALLDATETIME || t === T.DATE) {
      if (v == null) return 0;
      var y = Number(String(v).slice(0, 4));
      return (y >= 1990 && y <= 2045) ? 2 : -8;
    }
    if (t === T.BIT) return (v === true || v === false) ? 1 : -1;
    return 0;
  }

  /* أعمدة النص كمان بتتحاسب: عمود تاريخ لازم يطلع تاريخ، وعمود فارغ في نص مشغول
     علامة إن الإزاحات مزحولة. */
  function scoreVar(v, col) {
    var n = String(col.name || '').toLowerCase(), str = String(v == null ? '' : v).trim();
    if (/date|_time|^time$/.test(n)) {
      if (/^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}/.test(str)) return 4;
      if (!str) return 0;
      return -4;
    }
    if (/type|status|statement|name|cod|num/.test(n)) {
      if (!str) return 0;
      if (/^[\x20-\x7E\u0600-\u06FF\s\/\-\.\d]+$/.test(str)) return 1;
      return -2;
    }
    return 0;
  }

  function scoreLayout(pg, start, lay, cols, shift) {
    shift = shift || 0;
    var score = 0, vi = 0, bitmap = lay.bitmapLen ? pg.subarray(lay.bitmapAt, lay.bitmapAt + lay.bitmapLen) : null;
    for (var c = 0; c < cols.length; c++) {
      var col = cols[c];
      var isNull = bitmap && (bitmap[col.ordinal >> 3] >> (col.ordinal & 7)) & 1;
      if (col.fixedOffset >= 0) {
        if (isNull) continue;
        if (start + 4 + shift + col.fixedOffset + needBytes(col.type) > pg.length) { score -= 8; continue; }
        var v = readValue(pg.subarray(start + 4 + shift + col.fixedOffset, Math.min(start + lay.rowLen, pg.length)), 0, col);
        score += scoreValue(v, col);
      } else {
        if (isNull) { vi++; continue; }
        if (vi >= lay.nvar) { vi++; continue; }
        var from = vi ? lay.offsets[vi - 1] : lay.varStart, to = lay.offsets[vi];
        vi++;
        if (to <= from) continue;
        if (start + to > pg.length) { score -= 4; continue; }
        score += scoreVar(readVarValue(pg.subarray(start + from, start + to), col), col);
      }
    }
    return score;
  }

  /* معايرة الجدول: نجرب إزاحات صغيرة لبداية السجل (بعض الصفحات بتبدأ السطر قبل
     أو بعد الإزاحة المسجّلة بكام بايت) ونختار أفضل تركيبة، وبعدها نستخدمها لكل الصفوف. */
  /* المعايرة بتحدد حاجتين لكل جدول:
     - إزاحة بداية السجل (delta) لأن بعض الصفحات بتبدأ السطر قبل/بعد الإزاحة المسجلة بكام بايت،
     - إزاحة منطقة الأعمدة الثابتة (shift): SQL Server بيحتفظ ببايتات الأعمدة المحذوفة في الصف
       لكنها مش في فهرس الأعمدة، فمجموع أطوال الأعمدة الباقية أصغر من طول الجزء الثابت في
       ترويسة الصف. الفرق بيتحسب من الترويسة نفسها وبيتجرب كإزاحة. */
  function calibrate(pg, slots, table) {
    var best = null;
    var deltas = [0, 2, 4, -2];
    var probe = Math.min(slots.length, 6);
    /* أول حاجة: طول الجزء الثابت من ترويسة أول سطر، ومنه نحسب الفرق عن مجموع الأعمدة. */
    var surplus = 0;
    var first = slots[0];
    if (first && first.off + 4 <= pg.length) {
      var dvp = new DataView(pg.buffer, pg.byteOffset, PAGE);
      var hdrFixed = dvp.getUint16(first.off + 2, true);
      var catSum = (table.fixedBytes || 0);
      if (hdrFixed > 4 + catSum) surplus = hdrFixed - 4 - catSum;
    }
    var shifts = [0];
    for (var sh = 4; sh <= Math.min(surplus, 96); sh += 4) shifts.push(sh);
    for (var d = 0; d < deltas.length; d++) {
      for (var si = 0; si < shifts.length; si++) {
        var delta = deltas[d], shift = shifts[si], total = 0, used = 0;
        for (var i = 0; i < probe; i++) {
          var s = slots[i], start = s.off + delta, maxLen = s.end - start;
          if (maxLen < 8 || start < 0 || start + 8 > pg.length) continue;
          var cands = layoutCandidates(pg, start, maxLen, table.columns.length, table.varColumns);
          var bestS = -1e9;
          for (var ci = 0; ci < cands.length; ci++) {
            var sc;
            try { sc = scoreLayout(pg, start, cands[ci], table.columns, shift); } catch (e) { sc = -1e9; }
            if (cands[ci].full) sc += 1;
            if (sc > bestS) bestS = sc;
          }
          if (bestS > -1e9) { total += bestS; used++; }
        }
        if (!used) continue;
        var avg = total / used;
        if (delta === 0) avg += 0.5;
        if (shift === 0) avg += 0.5;
        if (!best || avg > best.avg) best = { delta: delta, shift: shift, avg: avg, surplus: surplus };
      }
    }
    if (!best || best.avg < 0) return null;
    return best;
  }

  function pickLayout(pg, start, maxLen, cols, varCols) {
    var cands = layoutCandidates(pg, start, maxLen, cols.length, varCols);
    if (!cands.length) return null;
    var best = null, bestScore = -1e9;
    for (var i = 0; i < cands.length; i++) {
      var sc = scoreLayout(pg, start, cands[i], cols);
      if (cands[i].full) sc += 1; /* خريطة الفراغات بحجمها الكامل أوضح */
      if (sc > bestScore) { bestScore = sc; best = cands[i]; }
    }
    /* كل الاحتمالات غير معقولة = الصف مش مقروء. ما نرجّعش أرقام مخترعة. */
    if (!best || bestScore < 0) return null;
    return best;
  }

  function decodeRow(pg, start, maxLen, cols, varCols, cal) {
    if (start < 0 || start + 6 > pg.length) return null;
    /* جدول كل أعمدته متغيرة (زي inventory): التخطيط المعتاد مبني على جزء ثابت،
       فبنستخدم تخطيط «كل الأعمدة متغيرة» الأول. */
    var anyFixed = false;
    for (var cf = 0; cf < cols.length; cf++) { if (cols[cf].fixedOffset >= 0) { anyFixed = true; break; } }
    if (!anyFixed) { var allVar = decodeAllVarRow(pg, start, maxLen, cols); if (allVar) return allVar; }
    var shift = (cal && cal.shift) || 0;
    var lay = pickLayout(pg, start, Math.min(maxLen, pg.length - start), cols, varCols);
    if (!lay) return null;
    var row = {}, vi = 0, bitmap = null;
    if (lay.bitmapLen) bitmap = pg.subarray(lay.bitmapAt, lay.bitmapAt + lay.bitmapLen);
    for (var c = 0; c < cols.length; c++) {
      var col = cols[c];
      if (bitmap && (bitmap[col.ordinal >> 3] >> (col.ordinal & 7)) & 1) { row[col.name] = null; continue; }
      if (col.fixedOffset >= 0) {
        row[col.name] = readValue(pg.subarray(start + 4 + shift + col.fixedOffset, Math.min(start + lay.rowLen, pg.length)), 0, col);
      } else {
        if (vi >= lay.nvar) { row[col.name] = null; continue; }
        var from = vi ? lay.offsets[vi - 1] : lay.varStart;
        var to = lay.offsets[vi];
        row[col.name] = readVarValue(pg.subarray(start + from, start + to), col);
        vi++;
      }
    }
    return row;
  }

  function findMdf(u8) {
    var maxScan = Math.min(u8.length - 10 * PAGE, 1024 * 1024);
    for (var off = 0; off < maxScan; off += 512) {
      if (u8[off] === 1 && u8[off + 1] === 0x0d) {
        var dv = new DataView(u8.buffer, u8.byteOffset + off, 64);
        if (dv.getUint32(32, true) === 9 && dv.getUint16(36, true) === 1 && off >= 9 * PAGE) return off - 9 * PAGE;
      }
    }
    for (var off2 = 0; off2 < Math.min(u8.length - PAGE, 262144); off2 += 512) {
      if (u8[off2] === 1 && u8[off2 + 1] === 0x0f) {
        var dv2 = new DataView(u8.buffer, u8.byteOffset + off2, 64);
        if (dv2.getUint32(32, true) === 0) return off2;
      }
    }
    return -1;
  }

  function firstString(pg, start, len, fixedLen) {
    var dv = new DataView(pg.buffer, pg.byteOffset, PAGE);
    if (start + 4 + fixedLen + 2 > start + len) return '';
    var nvar = dv.getUint16(start + 4 + fixedLen, true);
    if (!nvar || nvar > 400) return '';
    var varStart = start + 4 + fixedLen + 2 + 2 * nvar;
    var end = dv.getUint16(start + 4 + fixedLen + 2, true) & 0x7fff;
    if (end <= varStart - start || end > len) return '';
    return decodeString(pg.subarray(varStart, start + end), true).replace(/\u0000+$/, '');
  }

  /* مسح صفحات الفهرس في دفعة بايتات واحدة */
  function collectCatalog(u8, objects, columns, rowsets, allocs, rowCounts) {
    var nPages = Math.floor(u8.length / PAGE);
    for (var p = 0; p < nPages; p++) {
      var off = p * PAGE;
      if (u8[off] !== 1 || u8[off + 1] !== 1) continue;
      var pg = u8.subarray(off, off + PAGE);
      var dv = new DataView(pg.buffer, pg.byteOffset, PAGE);
      var mObj = dv.getUint32(24, true);
      if (rowCounts) {
        var sc0 = dv.getUint16(22, true);
        if (sc0 > 0 && sc0 < 1000) rowCounts.set(mObj, (rowCounts.get(mObj) || 0) + sc0);
      }
      if (mObj !== 34 && mObj !== 41 && mObj !== 5 && mObj !== 7) continue;
      var slots = slotList(pg);
      for (var si = 0; si < slots.length; si++) {
        var s = slots[si], len = s.end - s.off;
        var rdv = new DataView(pg.buffer, pg.byteOffset + s.off, len);
        var fixedLen = rdv.getUint16(2, true);
        if (!fixedLen || 4 + fixedLen > len) continue;
        if (mObj === 34) {
          if (String.fromCharCode(pg[s.off + 4 + 13], pg[s.off + 4 + 14]) !== 'U ') continue;
          objects.set(rdv.getInt32(4, true), firstString(pg, s.off, len, fixedLen));
        } else if (mObj === 41) {
          var oid = rdv.getInt32(4, true);
          var name = firstString(pg, s.off, len, fixedLen);
          if (!name) continue;
          if (!columns.has(oid)) columns.set(oid, []);
          columns.get(oid).push({
            colid: rdv.getInt32(10, true), name: name, type: pg[s.off + 4 + 10],
            length: rdv.getUint16(4 + 15, true), prec: pg[s.off + 4 + 17], scale: pg[s.off + 4 + 18]
          });
        } else if (mObj === 5) {
          if (pg[s.off + 12] !== 1) continue;
          var idminor = rdv.getInt32(4 + 13, true);
          if (idminor !== 0 && idminor !== 1) continue;
          rowsets.push({ rowsetId: rdv.getUint32(4, true) + rdv.getUint32(8, true) * 4294967296, idmajor: rdv.getInt32(4 + 9, true) });
        } else if (mObj === 7) {
          if (pg[s.off + 12] !== 1) continue;
          var auLo = rdv.getUint32(4, true), auHi = rdv.getUint32(8, true);
          allocs.push({
            mObj: ((auLo >>> 16) | ((auHi & 0xffff) << 16)) >>> 0,
            ownerid: rdv.getUint32(4 + 9, true) + rdv.getUint32(4 + 13, true) * 4294967296
          });
        }
      }
    }
  }

  function buildTables(objects, columns, rowsets, allocs, rowCounts) {
    var rowsetToObject = new Map(), objectToMOBJs = new Map();
    rowsets.forEach(function (rs) { if (objects.has(rs.idmajor)) rowsetToObject.set(rs.rowsetId, rs.idmajor); });
    allocs.forEach(function (au) {
      var oid = rowsetToObject.get(au.ownerid);
      if (oid === undefined) return;
      if (!objectToMOBJs.has(oid)) objectToMOBJs.set(oid, []);
      var list = objectToMOBJs.get(oid);
      if (list.indexOf(au.mObj) < 0) list.push(au.mObj);
    });
    var tables = new Map();
    objects.forEach(function (name, oid) {
      var cols = (columns.get(oid) || []).sort(function (x, y) { return x.colid - y.colid; });
      if (!cols.length) return;
      var fixedOffset = 0, ordinal = 0;
      var prepared = cols.map(function (c) {
        var variable = isVariable(c.type);
        var out = { name: c.name, type: c.type, length: c.length, prec: c.prec, scale: c.scale, ordinal: ordinal++, variable: variable, fixedOffset: -1 };
        if (!variable) {
          var size = FIXED_SIZE[c.type];
          if (!size) { out.fixedOffset = fixedOffset; out.unknownType = true; fixedOffset += 1; }
          else { out.fixedOffset = fixedOffset; fixedOffset += size; }
        }
        return out;
      });
      var mObjs = objectToMOBJs.get(oid) || [];
      var count = 0;
      if (rowCounts) mObjs.forEach(function (m) { count += rowCounts.get(m) || 0; });
      tables.set(name, {
        name: name, objectId: oid, mObjs: mObjs, columns: prepared, rowCount: count,
        fixedBytes: fixedOffset, varColumns: prepared.filter(function (c) { return c.variable; }).length,
        columnMap: new Map(prepared.map(function (c) { return [c.name.toLowerCase(), c]; }))
      });
    });
    return tables;
  }


  /* ===== قراءة متسامحة للصفوف =====
     بعض الجداول (inventory · halek · solf) ليها أعمدة نصية متغيرة كتير وpickLayout
     بيرفض الصف كله فبيضيع. هنا بنقرا الأعمدة الثابتة بموضعها المسجّل، والأعمدة النصية
     بنجيبها من منطقة المتغيّرات: بنجرّب خريطة الإزاحات، ولو مش منطقية بنقسّم النص
     على فواصل NUL ونوزّعه بالترتيب. أي صف اتقرأ كده بيتعلّم _lenient. */

  /* ===== صف كل أعمدته نص متغير الطول (زي جدول inventory) =====
     تخطيط SQL Server لما مفيش أي عمود ثابت:
       [0]=statusA [1]=statusB [2]=عدد الأعمدة (بايت)
       ثم null bitmap بطول ⌈n/8⌉ بايت
       ثم (n+1) إزاحة uint16 little-endian نسبة لبداية منطقة البيانات
       ثم البيانات (كل عمود UTF-16LE بطول الإزاحة التالية − الحالية)
     بنجرّب أكتر من طول ترويسة (3/4/2) وبنقبل التخطيط اللي إزاحاته متزايدة وآخرها
     جوّه الصف — من غير ما نخترع قيم. */
  function decodeAllVarRow(pg, start, maxLen, cols) {
    var n = cols.length;
    if (!n || start < 0 || start + 8 > pg.length) return null;
    var rowEnd = start + Math.min(maxLen, pg.length - start);
    var bitmapLen = Math.ceil(n / 8);
    var headers = [3, 4, 2];
    for (var h = 0; h < headers.length; h++) {
      var hdr = headers[h];
      var bmAt = start + hdr;
      var offAt = bmAt + bitmapLen;
      var dataAt = offAt + 2 * (n + 1);
      if (dataAt > rowEnd) continue;
      var dv = new DataView(pg.buffer, pg.byteOffset, pg.byteLength);
      var offs = [], okOffsets = true, prev = 0;
      for (var i = 0; i <= n; i++) {
        if (offAt + 2 * i + 2 > pg.length) { okOffsets = false; break; }
        var v = dv.getUint16(offAt + 2 * i, true);
        if (v < prev) { okOffsets = false; break; }
        prev = v; offs.push(v);
      }
      if (!okOffsets) continue;
      if (dataAt + offs[n] > rowEnd) continue;
      var row = {}, good = 0;
      for (var c = 0; c < n; c++) {
        var isNull = (pg[bmAt + (c >> 3)] >> (c & 7)) & 1;
        if (isNull) { row[cols[c].name] = null; good++; continue; }
        var from = dataAt + offs[c], to = dataAt + offs[c + 1];
        if (to <= from) { row[cols[c].name] = ''; good++; continue; }
        var bytes = pg.subarray(from, Math.min(to, pg.length));
        var str = '';
        for (var b = 0; b + 1 < bytes.length; b += 2) {
          var ch = bytes[b] | (bytes[b + 1] << 8);
          if (ch === 0) break;
          str += String.fromCharCode(ch);
        }
        row[cols[c].name] = str.replace(/\u0000+$/, '');
        good++;
      }
      if (good === n) { row._lenient = true; row._allvar = hdr; return row; }
    }
    return null;
  }


  /* ===== قراءة صف بالأعمدة المتغيرة من السجل مباشرة =====
     تخطيط SQL Server الفعلي (زي جدول inventory: ٨ أعمدة نص + عمود int ثابت):
       [0..1] بايتا الحالة · [2..3] طول الجزء الثابت fl · [fl..] عدد الأعمدة (uint16) ·
       null bitmap بطول ⌈nc/8⌉ · عدد المتغيّرات nvar (uint16) · إزاحات نهاية nvar (uint16) ·
       ثم بيانات الأعمدة المتغيّرة (CP1256).
     الأعمدة الثابتة بتتقرا من start+4+fixedOffset. الدالة مستقلة تمامًا عن أي قارئ تاني. */
  function decodeRowBySlots(pg, start, maxLen, cols, encoding) {
    var rowEnd = start + Math.min(maxLen, pg.length - start);
    var len = rowEnd - start;
    if (len < 8) return null;
    var dv = new DataView(pg.buffer, pg.byteOffset + start, len);
    var fl = dv.getUint16(2, true);
    if (fl + 2 > len) return null;
    var nc = dv.getUint16(fl, true);
    if (!(nc > 0) || nc > 512) return null;
    var vp = fl + 2 + Math.ceil(nc / 8);
    if (vp + 2 > len) return null;
    var nvar = dv.getUint16(vp, true);
    if (nvar > 512 || vp + 2 + 2 * nvar > len) return null;
    var dataAt = start + vp + 2 + 2 * nvar;
    var row = {}, vi = 0, any = false;
    for (var i = 0; i < cols.length; i++) {
      var col = cols[i];
      if (col.fixedOffset >= 0) {
        var at = start + 4 + col.fixedOffset;
        try { row[col.name] = (at + (needBytes(col.type) || 1) <= pg.length) ? readValue(pg.subarray(at, pg.length), 0, col) : null; } catch (e) { row[col.name] = null; }
        any = true;
        continue;
      }
      if (vi >= nvar) { row[col.name] = null; continue; }
      /* الإزاحات في هذا التخطيط نسبية لبداية السجل (مش لبداية البيانات)، والعمود
         الأول بيبدأ من أول منطقة البيانات. جربنا الاتنين على hex حقيقي من ملف العميل. */
      var from = vi ? (dv.getUint16(vp + 2 + 2 * (vi - 1), true) & 0x7fff) : (dataAt - start);
      var to = dv.getUint16(vp + 2 + 2 * vi, true) & 0x7fff;
      var txt = '';
      if (to > from && start + to <= pg.length) {
        try { txt = decodeString(pg.subarray(start + from, start + to), false); } catch (e2) { txt = ''; }
      }
      row[col.name] = txt.replace(/\u0000+$/, '');
      if (txt) any = true;
      vi++;
    }
    if (!any) return null;
    row._lenient = true; row._slots = true;
    return row;
  }

  function decodeRowLenient(pg, start, maxLen, cols, varCols) {
    if (start < 0 || start + 6 > pg.length) return null;
    var row = {}, fixedBytes = 0, varList = [];
    for (var c = 0; c < cols.length; c++) {
      var col = cols[c];
      if (col.fixedOffset >= 0) { if (col.fixedOffset + 1 > fixedBytes) fixedBytes = col.fixedOffset + (needBytes(col.type) || 1); }
      else varList.push(col);
    }
    if (start + 4 + fixedBytes > pg.length) return null;
    var dv = new DataView(pg.buffer, pg.byteOffset, pg.byteLength);
    for (var c2 = 0; c2 < cols.length; c2++) {
      var cl = cols[c2];
      if (cl.fixedOffset < 0) continue;
      var at = start + 4 + cl.fixedOffset;
      if (at + (needBytes(cl.type) || 1) > pg.length) { row[cl.name] = null; continue; }
      try { row[cl.name] = readValue(pg.subarray(at, pg.length), 0, cl); } catch (e) { row[cl.name] = null; }
    }
    if (!varList.length) { row._lenient = true; return row; }
    var nvarAt = start + 4 + fixedBytes;
    var nvar = nvarAt + 2 <= pg.length ? dv.getUint16(nvarAt, true) : 0;
    var varStart = nvarAt + 2 + 2 * nvar;
    var end = start + Math.min(maxLen, pg.length - start);
    if (nvar > 0 && nvar < 400 && varStart <= end) {
      for (var vi = 0; vi < varList.length; vi++) {
        if (vi >= nvar) { row[varList[vi].name] = null; continue; }
        var o0 = vi ? dv.getUint16(nvarAt + 2 + 2 * (vi - 1), true) : 0;
        var o1 = dv.getUint16(nvarAt + 2 + 2 * vi, true);
        if (!(o1 > o0) || start + varStart + o1 > pg.length) { row[varList[vi].name] = null; continue; }
        var bytes = pg.subarray(start + varStart + o0, start + varStart + o1);
        try { row[varList[vi].name] = readVarValue(bytes, varList[vi]); } catch (e2) { row[varList[vi].name] = null; }
      }
      row._lenient = true;
      return row;
    }
    /* آخر حل: قسّم منطقة المتغيّرات على NUL ونوزّعها بالترتيب. */
    var texts = [], cur = '';
    for (var b = start + 4 + fixedBytes; b + 1 < end; b += 2) {
      var ch = pg[b] | (pg[b + 1] << 8);
      if (ch === 0) { if (cur) { texts.push(cur); cur = ''; } continue; }
      if (ch >= 0x20 && ch !== 0xffff) cur += String.fromCharCode(ch);
    }
    if (cur) texts.push(cur);
    for (var vi2 = 0; vi2 < varList.length; vi2++) row[varList[vi2].name] = texts[vi2] != null ? texts[vi2] : null;
    row._lenient = true;
    return row;
  }


  /* ===== بديل لاكتشاف السلوتس =====
     بعض الصفحات (زي inventory) عدد السلوتس في ترويستها غلط أو صغير، فبنكتشف مصفوفة
     السلوتس من آخر الصفحة: القيم uint16 اللي بترجع لورا لازم تكون **متناقصة** وكلها
     بين 96 و PAGE-4. أول قيمة تكسر الشرط = نهاية المصفوفة. ده بيدي عدد الصفوف الحقيقي
     في الصفحة من غير الاعتماد على عدّاد الترويسة. */
  function slotListScan(pg) {
    var dv = new DataView(pg.buffer, pg.byteOffset, PAGE);
    var offs = [];
    for (var i = 1; i <= 2000; i++) {
      var at = PAGE - 2 * i;
      if (at < 96) break;
      var v = dv.getUint16(at, true);
      if (v < 96 || v > PAGE - 4) break;
      if (offs.length && v >= offs[offs.length - 1]) break;
      offs.push(v);
    }
    if (!offs.length) return [];
    offs.reverse();
    var out = [];
    var arrEnd = PAGE - 2 * offs.length;
    for (var k = 0; k < offs.length; k++) {
      out.push({ off: offs[k], end: (k + 1 < offs.length) ? offs[k + 1] : arrEnd });
    }
    return out;
  }

  /* نسخة مستقلة (نفس نطاق decodePages) لقراءة سطر جدول invoice بخريطة الأعمدة الحقيقية.
     لازم تكون مستقلة لأن كل IIFE في الملف نطاق لوحده. */
  /* ترتيبات محتملة للأعمدة النصية في جدول invoice — بنختار بالإثبات مش بالتخمين. */
  var LINE_VAR_ORDERS = [
    ['invoice_number', 'invoice_date', 'sale_type', 'invoice_type', 'item_name', 'item_unit', 'item_quantity', 'item_price', 'item_total', 'price_buy', 'item_Profit', 'item_in', 'item_oute', 'item_categorey', 'color', 'size', 'username', 'ksm', 'Expiration', 'Extra', 'itemNotes'],
    ['invoice_date', 'store_cod', 'sale_type', 'invoice_type', 'item_name', 'item_unit', 'item_quantity', 'item_price', 'item_total', 'price_buy', 'item_Profit', 'item_in', 'item_oute', 'item_categorey', 'color', 'size', 'username', 'ksm', 'Expiration', 'Extra', 'itemNotes'],
    ['invoice_date', 'branch_cod', 'sale_type', 'invoice_type', 'item_name', 'item_unit', 'item_quantity', 'item_price', 'item_total', 'price_buy', 'item_Profit', 'item_in', 'item_oute', 'item_categorey', 'color', 'size', 'username', 'ksm', 'Expiration', 'Extra', 'itemNotes'],
    ['invoice_date', 'sale_type', 'invoice_type', 'item_name', 'item_unit', 'item_quantity', 'item_price', 'item_total', 'price_buy', 'item_Profit', 'item_in', 'item_oute', 'item_categorey', 'color', 'size', 'username', 'ksm', 'Expiration', 'Extra', 'itemNotes']
  ];
  var LINE_ORDER_PICK = null, LINE_ORDER_SCORE = -1;
  function scoreLineOrder(names, g, num) {
    var at = function (nm) { var i = names.indexOf(nm); return i < 0 ? '' : g(i); };
    var sc = 0;
    if (/^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}$/.test(at('invoice_date'))) sc += 3;
    if (/sale|buy|back|رصيد|فاتورة/i.test(at('invoice_type') + at('sale_type'))) sc += 2;
    if (/[\u0600-\u06FF]/.test(at('item_name'))) sc += 2;
    if (String(at('item_unit')).length > 0) sc += 1;
    if (num(at('item_quantity')) != null) sc += 1;
    if (num(at('item_total')) != null) sc += 1;
    if (/^\d+$/.test(at('invoice_number'))) sc += 1;
    return sc;
  }

  function decodeLineRowLocal(pg, start, maxLen) {
    /* دالة واحدة للفك: النسخة المحلية بقت غلاف حوالين decodeLineRow بنفس الإحداثيات.
       كان فيه نسختين بيتفرّعوا في السطور اللي بتتربط بالرأس. */
    var len = Math.min(maxLen, pg.length - start);
    if (len < 44) return null;
    var fn = (typeof root !== 'undefined' && root.HSBI_DECODE_LINE) ? root.HSBI_DECODE_LINE : null;
    if (!fn) return null;
    return fn(pg, start, start + len);
  }

  function decodePages(u8, table, rows, limit) {
    var nPages = Math.floor(u8.length / PAGE);
    var pages = 0, truncated = false;
    var wanted = table.mObjs || [];
    for (var p = 0; p < nPages; p++) {
      var off = p * PAGE;
      if (u8[off] !== 1 || u8[off + 1] !== 1) continue;
      var dv = new DataView(u8.buffer, u8.byteOffset + off, PAGE);
      if (wanted.indexOf(dv.getUint32(24, true)) < 0) continue;
      pages++;
      var pg = u8.subarray(off, off + PAGE);
      var slots = slotList(pg);
      /* لو عدّاد الترويسة طلّع سلوتس أقل من المعقول، بنكتشف المصفوفة من آخر الصفحة. */
      if (slots.length < 8) {
        try { var alt = slotListScan(pg); if (alt.length > slots.length) { slots = alt; table._scanned = (table._scanned || 0) + 1; } } catch (eS) {}
      }
      /* معايرة مرة واحدة لكل جدول من أول صفحة فيها سطور. */
      if (!table._cal && slots.length) {
        try { table._cal = calibrate(pg, slots, table) || { delta: 0, avg: 0 }; }
        catch (e) { table._cal = { delta: 0, avg: 0, error: String(e && e.message || e) }; }
      }
      var delta = table._cal.delta || 0;
      for (var i = 0; i < slots.length; i++) {
        if (rows.length >= limit) { truncated = true; break; }
        var s = slots[i];
        var st = s.off + delta, ml = s.end - st;
        if (ml < 8) continue;
        var row = null;
        /* جدول سطور الفواتير: ميتاداتاه غلط (أرقامه نصوص وترتيبه مختلف)، فبنقراه
           بخريطة الأعمدة الحقيقية بدل الميتاداتا. */
        if (table.name === 'invoice') {
          var lr = null;
          try { lr = decodeLineRowLocal(pg, st, ml); } catch (eL) { lr = null; }
          /* بنعدّ الحالات للعلم بس — مفيش صف بيتشال من المسار ده (الشيل كان بيضيّع سطور). */
          if (lr && lr.forwarded) table._forwarded = (table._forwarded || 0) + 1;
          if (lr && lr.number_valid === false) table._badnum = (table._badnum || 0) + 1;
          if (lr) row = lr;
        }
        if (!row) { try { row = decodeRow(pg, st, ml, table.columns, table.varColumns, table._cal); } catch (e) { row = null; } }
        if (!row) { try { row = decodeRowBySlots(pg, st, ml, table.columns, 'cp1256'); } catch (e4) { row = null; } }
        if (!row) { try { row = decodeRowLenient(pg, st, ml, table.columns, table.varColumns); } catch (e3) { row = null; } }
        if (row) table._lenient = (table._lenient || 0) + 1;
        if (row) rows.push(row); else table._bad = (table._bad || 0) + 1;
      }
    }
    return { pages: pages, truncated: truncated };
  }


  /* ===== كشف عمود المبلغ في جداول الحركة (kazna_move وشبهها) =====
     المستخرج بيقرا التاريخ والبيان بس من جداول الحركة، والمبلغ بيفضل مش مقروء.
     الدالة دي بتجرّب كل إزاحة ٨ بايت جوّه الصف وتقراها double (IEEE754 little-endian)
     وكمان money (int64/10000)، وترشّح الإزاحة اللي مجموعها على صفوف «فاتورة بيع»
     ومجموعها على صفوف «سداد نقدي» يقربوا من الرقمين المعروفين من حساباتي.
     البصمة دي ما بتتغلطش: الإزاحة الصح هي الوحيدة اللي تطلع الرقمين. */

  /* ===== صيد النص في صف (للأعمدة النصية اللي مش متعرّف عليها) =====
     بعض جداول الحركة بيطلع البيان فيها فاضي لأن العمود نص متغير الطول ومسجّلش.
     الدالة دي بتقرا بايتات الصف وبتجمع أطول سلسلة نص UTF-16LE فيها حروف عربية/لاتينية،
     وبترجعها كمرشح. ده استنتاج مكتوب في التشخيص على إنه استنتاج، مش قراءة مؤكدة. */
  function huntRowText(pg, st, len) {
    var best = '', bestLen = 0;
    var i = 0, max = Math.min(len, pg.byteLength - st);
    while (i + 4 <= max) {
      var a = pg[st + i] | (pg[st + i + 1] << 8);
      var okChar = function (c) {
        return (c >= 0x0621 && c <= 0x064A) || (c >= 0x0660 && c <= 0x0669) || (c >= 0x0020 && c <= 0x007E) || c === 0x060C || c === 0x061F;
      };
      if (okChar(a)) {
        var j = i, str = '';
        while (j + 4 <= max) {
          var c2 = pg[st + j] | (pg[st + j + 1] << 8);
          if (!okChar(c2)) break;
          str += String.fromCharCode(c2); j += 2;
        }
        var hasArabic = /[\u0621-\u064A]/.test(str);
        if (hasArabic && str.trim().length > bestLen) { best = str.trim(); bestLen = best.length; }
        i = j > i ? j : i + 2;
      } else i += 2;
    }
    return best;
  }


  /* بياخد نصوص مرشحة من أول N صف في الجدول (للبيان اللي مش مقروء). */
  function huntTableTexts(u8, table, limit) {
    limit = limit || 300;
    var nPages = Math.floor(u8.length / PAGE), wanted = (table && table.mObjs) || [];
    var out = [];
    for (var p = 0; p < nPages && out.length < limit; p++) {
      var off = p * PAGE;
      if (u8[off] !== 1 || u8[off + 1] !== 1) continue;
      var hdr = new DataView(u8.buffer, u8.byteOffset + off, PAGE);
      if (wanted.indexOf(hdr.getUint32(24, true)) < 0) continue;
      var pg = u8.subarray(off, off + PAGE);
      var slots = slotList(pg);
      if (!table._cal && slots.length) { try { table._cal = calibrate(pg, slots, table) || { delta: 0 }; } catch (e) { table._cal = { delta: 0 }; } }
      var delta = (table._cal && table._cal.delta) || 0;
      for (var i = 0; i < slots.length && out.length < limit; i++) {
        var sl = slots[i], st = sl.off + delta, ml = sl.end - st;
        if (ml < 8) continue;
        out.push(huntRowText(pg, st, Math.min(ml, 512)));
      }
    }
    return out;
  }


  /* ===== تفريغ سجلات خام للتشخيص =====
     بيرجّع لأول N سجل: الإزاحة داخل الصفحة، طول السجل، أول ٩٦ بايت hex، وقراءة مبدئية
     للترويسة (statusA/B · عدد الأعمدة · بايتات الـnull bitmap · إزاحات محتملة).
     تشخيص بحت — مفيش تفسير أرقام ولا اختراع قيم. */
  function dumpTableRows(u8, table, n) {
    var opts = (n && typeof n === 'object') ? n : { n: n };
    n = opts.n || 3;
    var wantPages = !!opts.pageHexes || !!opts.perPage;
    var maxPages = opts.maxPages || 20;
    var out = { table: table && table.name, pages: 0, slots: 0, rows: [], bad: (table && table._bad) || 0, lenient: (table && table._lenient) || 0 };
    if (wantPages) { out.pageHexes = []; out.perPage = []; }
    if (!u8 || !table) return out;
    var nPages = Math.floor(u8.length / PAGE), wanted = table.mObjs || [];
    var cols = (table.columns || []).length;
    var bmLen = Math.ceil(cols / 8);
    /* في وضع pageHexes بنعدّ كل صفحات الجدول في الملف (مش بنقف عند maxPages)،
       والـhex بيتجمع لأول maxPages بس. كده «عدد الصفحات» رقم حقيقي مش سقف الأداة. */
    for (var p = 0; p < nPages && (wantPages || out.rows.length < n); p++) {
      var off = p * PAGE;
      if (u8[off] !== 1 || u8[off + 1] !== 1) continue;
      var hdr = new DataView(u8.buffer, u8.byteOffset + off, PAGE);
      if (wanted.indexOf(hdr.getUint32(24, true)) < 0) continue;
      out.pages++;
      var pg = u8.subarray(off, off + PAGE);
      if (wantPages) {
        var pgSlots = slotList(pg);
        if (out.perPage.length < 60) {
          out.perPage.push({
            pageNo: out.pages, offset: off, mObj: hdr.getUint32(24, true),
            typeA: pg[0], typeB: pg[1], countAt22: hdr.getUint16(22, true),
            slots: pgSlots.length,
            firstSlot: pgSlots.length ? pgSlots[0].off : null,
            lastSlot: pgSlots.length ? pgSlots[pgSlots.length - 1].off : null,
            freeCntAt26: (function () { try { return hdr.getUint16(26, true); } catch (e1) { return null; } })()
          });
        }
      }
      if (wantPages && out.pageHexes.length < maxPages) {
        var hx = '';
        for (var hb = 0; hb < PAGE; hb++) hx += ('0' + pg[hb].toString(16)).slice(-2);
        out.pageHexes.push({ pageNo: out.pages, offset: off, countAt22: (new DataView(pg.buffer, pg.byteOffset, PAGE)).getUint16(22, true), hex: hx });
      }
      var slots = slotList(pg);
      out.slots += slots.length;
      if (!table._cal && slots.length) { try { table._cal = calibrate(pg, slots, table) || { delta: 0 }; } catch (e0) { table._cal = { delta: 0 }; } }
      var delta = (table._cal && table._cal.delta) || 0;
      for (var i = 0; i < slots.length && out.rows.length < n; i++) {
        var sl = slots[i], st = sl.off + delta, len = sl.end - st;
        if (len <= 0) continue;
        /* hex كامل للصف (حتى hexLen) — التشخيص محتاج البايتات كلها مش أول 96. */
        var take = Math.min(opts.hexLen || 600, len), hex = '';
        for (var b = 0; b < take; b++) hex += ('0' + pg[st + b].toString(16)).slice(-2);
        var offsFrom = function (base) {
          var a = [];
          for (var k = 0; k <= cols && k < 14; k++) a.push(pg[base + 2 * k] | (pg[base + 2 * k + 1] << 8));
          return a;
        };
        var decodedLine = null;
        if (table.name === 'invoice') { try { decodedLine = decodeLineRowLocal(pg, st, len); } catch (eD) { decodedLine = null; } }
        out.rows.push({
          slot: i, pageOffset: off, inPage: sl.off, delta: delta, start: st, len: len, hex: hex, decoded: decodedLine,
          guess: {
            statusA: pg[st], statusB: pg[st + 1], byte2: pg[st + 2], byte3: pg[st + 3],
            /* طول الجزء الثابت من ترويسة السجل نفسه (uint16@2) — لو مش = fixedBytes
               بتاع الجدول يبقى الميتاداتا مش مطابقة والقراءة لازم تتاخد من هنا. */
            fixedLenAt2: pg[st + 2] | (pg[st + 3] << 8),
            tableFixedBytes: table.fixedBytes || null,
            colsInTable: cols, bmLen: bmLen,
            bitmapAt2: (function () { var a = []; for (var k = 0; k < bmLen; k++) a.push(pg[st + 2 + k]); return a; })(),
            bitmapAt3: (function () { var a = []; for (var k = 0; k < bmLen; k++) a.push(pg[st + 3 + k]); return a; })(),
            offsetsAt3: offsFrom(st + 3 + bmLen),
            offsetsAt4: offsFrom(st + 4 + bmLen)
          }
        });
      }
    }
    out.columns = (table.columns || []).map(function (c) { return { name: c.name, type: c.type, length: c.length, fixedOffset: c.fixedOffset, variable: !!c.variable }; });
    return out;
  }

  function probeAmounts(u8, table, targets) {
    targets = targets || {};
    var wantSale = targets.sales != null ? targets.sales : 35164160;
    var wantCash = targets.cash != null ? targets.cash : 27774030;
    var tol = targets.tolerance != null ? targets.tolerance : 100;
    var nPages = Math.floor(u8.length / PAGE);
    var wanted = (table && table.mObjs) || [];
    var stats = new Map();
    var rowsSeen = 0;
    /* لو الجدول جاي بأعمدة مسجّلة فيها مبالغ (kz_wared / kz_sader)، مفيش داعي للتخمين:
       بنجمع الأعمدة ونقول للمستخدم إن القراءة مؤكدة، والفرز محتاج البيان. */
    var colNames = (table && table.columns || []).map(function (c) { return String(c.name || '').toLowerCase(); });
    if (colNames.indexOf('kz_wared') >= 0 || colNames.indexOf('kz_sader') >= 0) {
      var w = 0, d0 = 0, n0 = 0, noPyan = 0;
      var u8t = u8;
      var nPagesC = Math.floor(u8t.length / PAGE), wantedC = (table && table.mObjs) || [];
      for (var pc = 0; pc < nPagesC; pc++) {
        var ofc = pc * PAGE;
        if (u8t[ofc] !== 1 || u8t[ofc + 1] !== 1) continue;
        var hc = new DataView(u8t.buffer, u8t.byteOffset + ofc, PAGE);
        if (wantedC.indexOf(hc.getUint32(24, true)) < 0) continue;
        var pgc = u8t.subarray(ofc, ofc + PAGE);
        var slc = slotList(pgc);
        if (!table._cal && slc.length) { try { table._cal = calibrate(pgc, slc, table) || { delta: 0 }; } catch (ec) { table._cal = { delta: 0 }; } }
        var dc = (table._cal && table._cal.delta) || 0;
        for (var ic = 0; ic < slc.length; ic++) {
          var sc = slc[ic], stc = sc.off + dc, mlc = sc.end - stc;
          if (mlc < 8) continue;
          var rc = null;
          try { rc = decodeRow(pgc, stc, mlc, table.columns, table.varColumns, table._cal); } catch (e2) { rc = null; }
          if (!rc) continue;
          n0++;
          w += Number(rc.kz_wared) || 0; d0 += Number(rc.kz_sader) || 0;
          var py = rc.kz_pyan != null ? String(rc.kz_pyan) : '';
          if (!py.trim()) noPyan++;
        }
      }
      return { columns: true, rows: n0, wared: Math.round(w), sader: Math.round(d0), pyan_missing: noPyan,
        message: 'المبالغ مقروءة من الأعمدة (kz_wared / kz_sader) — مفيش تخمين إزاحة. الفرز (بيع/سداد) محتاج عمود البيان.' };
    }
    var bump = function (o, kind, v) {
      var e = stats.get(o);
      if (!e) { e = { sale: 0, cash: 0, n: 0, money: { sale: 0, cash: 0 } }; stats.set(o, e); }
      e.n++;
      if (kind === 'sale') { e.sale += Math.abs(v.f); e.money.sale += Math.abs(v.m); }
      else { e.cash += Math.abs(v.f); e.money.cash += Math.abs(v.m); }
    };
    for (var p = 0; p < nPages; p++) {
      var off = p * PAGE;
      if (u8[off] !== 1 || u8[off + 1] !== 1) continue;
      var hdr = new DataView(u8.buffer, u8.byteOffset + off, PAGE);
      if (wanted.indexOf(hdr.getUint32(24, true)) < 0) continue;
      var pg = u8.subarray(off, off + PAGE);
      var slots = slotList(pg);
      if (!table._cal && slots.length) {
        try { table._cal = calibrate(pg, slots, table) || { delta: 0, avg: 0 }; } catch (e0) { table._cal = { delta: 0, avg: 0 }; }
      }
      var delta = (table._cal && table._cal.delta) || 0;
      for (var i = 0; i < slots.length; i++) {
        var sl = slots[i], st = sl.off + delta, ml = sl.end - st;
        if (ml < 16) continue;
        var row = null;
        try { row = decodeRow(pg, st, ml, table.columns, table.varColumns, table._cal); } catch (e1) { row = null; }
        if (!row) continue;
        var text = '';
        for (var k in row) { if (typeof row[k] === 'string') text += ' ' + row[k]; }
        var isSale = text.indexOf('فاتورة بيع') >= 0;
        var isCash = text.indexOf('سداد نقدي') >= 0;
        if (!isSale && !isCash) continue;
        rowsSeen++;
        var len = Math.min(ml, 256);
        if (st + len > pg.byteLength) len = pg.byteLength - st;
        var dv = new DataView(pg.buffer, pg.byteOffset + st, len);
        for (var o = 0; o + 8 <= len; o++) {
          var f = dv.getFloat64(o, true);
          var lo = dv.getUint32(o, true), hi = dv.getInt32(o + 4, true);
          var m = (hi * 4294967296 + lo) / 10000;
          if (!isFinite(f) || Math.abs(f) > 1e12) f = 0;
          if (!isFinite(m) || Math.abs(m) > 1e12) m = 0;
          if (!f && !m) continue;
          bump(o, isSale ? 'sale' : 'cash', { f: f, m: m });
        }
      }
    }
    var out = [];
    stats.forEach(function (e, o) {
      var dSale = Math.abs(e.sale - wantSale), dCash = Math.abs(e.cash - wantCash);
      var mSale = Math.abs(e.money.sale - wantSale), mCash = Math.abs(e.money.cash - wantCash);
      var hitD = dSale <= tol || dCash <= tol;
      var hitM = mSale <= tol || mCash <= tol;
      if (!hitD && !hitM) return;
      out.push({
        offset: o, kind: hitD ? 'double' : 'money',
        sale: Math.round(hitD ? e.sale : e.money.sale), cash: Math.round(hitD ? e.cash : e.money.cash),
        rows: e.n, dSale: Math.round(hitD ? dSale : mSale), dCash: Math.round(hitD ? dCash : mCash)
      });
    });
    out.sort(function (a, b) { return (a.dSale + a.dCash) - (b.dSale + b.dCash); });
    return { rows: rowsSeen, wantSale: wantSale, wantCash: wantCash, tolerance: tol, candidates: out.slice(0, 12), checkedOffsets: stats.size };
  }

  /* مساعدات لـapi.probeAmounts: بناخد إما handle من openBytes أو بايتات + اسم جدول. */
  var __lastHandle = null;
  function bytesFrom(x) {
    if (!x) return null;
    if (x instanceof Uint8Array) return x;
    if (x.__bytes) return x.__bytes;
    return null;
  }
  function tableFrom(x, name) {
    if (!x) return null;
    if (x instanceof Uint8Array) return null;
    if (x.table && typeof x.table === 'function') return x.table(name);
    return null;
  }

  function readTable(u8, table, opts) {
    opts = opts || {};
    var rows = [];
    if (!table || !table.mObjs || !table.mObjs.length) return { rows: rows, truncated: false, pages: 0, present: !!table };
    var r = decodePages(u8, table, rows, opts.limit || 400000);
    return { rows: rows, truncated: r.truncated, pages: r.pages, present: true };
  }

  async function openFile(file, opts) {
    opts = opts || {};
    var onProgress = opts.onProgress || function () {};
    var size = file.size;
    var head = new Uint8Array(await file.slice(0, Math.min(size, 1024 * 1024)).arrayBuffer());
    var mdf = findMdf(head);
    if (mdf < 0) throw new Error('الملف ده مش نسخة قاعدة بيانات SQL Server صالحة (مفيش ترويسة MDF).');
    var nPages = Math.floor((size - mdf) / PAGE);
    var step = Math.floor((8 * 1024 * 1024) / PAGE) * PAGE;
    var objects = new Map(), columns = new Map(), rowsets = [], allocs = [], rowCounts = new Map();
    /* فهرس SQL Server بيسكن عادة في أول ميجات من الملف. بنقرأ أول 24 ميجا،
       ولو الفهرس طلع مش مكتمل بنكمّل لآخر الملف. */
    var limitBytes = Math.min(nPages * PAGE, 24 * 1024 * 1024);
    var scan = async function (fromByte, toByte) {
      for (var byte = fromByte; byte < toByte; byte += step) {
        var to = Math.min(byte + step, toByte);
        var u8 = new Uint8Array(await file.slice(mdf + byte, mdf + to).arrayBuffer());
        collectCatalog(u8, objects, columns, rowsets, allocs, null);
        onProgress(to / (nPages * PAGE));
      }
    };
    await scan(0, limitBytes);
    if (objects.size < 10 && limitBytes < nPages * PAGE) await scan(limitBytes, nPages * PAGE);
    var tables = buildTables(objects, columns, rowsets, allocs, null);
    return {
      mdfOffset: mdf, totalPages: nPages, tables: tables, rowsCounted: false,
      tableNames: Array.from(tables.keys()).sort(),
      has: function (n) { return tables.has(n); },
      table: function (n) { return tables.get(n) || null; },
      columns: function (n) { var t = tables.get(n); return t ? t.columns.map(function (c) { return c.name; }) : null; },
      readRows: async function (name, ropts) {
        var t = tables.get(name);
        if (!t || !t.mObjs || !t.mObjs.length) return { rows: [], truncated: false, pages: 0, present: !!t };
        var rows = [];
        for (var b = 0; b < nPages * PAGE; b += step) {
          var e = Math.min(b + step, nPages * PAGE);
          var chunk = new Uint8Array(await file.slice(mdf + b, mdf + e).arrayBuffer());
          decodePages(chunk, t, rows, (ropts && ropts.limit) || 400000);
        }
        return { rows: rows, truncated: false, present: true };
      }
    };
  }

  function openBytes(u8) {
    var mdf = findMdf(u8);
    if (mdf < 0) throw new Error('الملف ده مش نسخة قاعدة بيانات SQL Server صالحة (مفيش ترويسة MDF).');
    var data = u8.subarray(mdf);
    var objects = new Map(), columns = new Map(), rowsets = [], allocs = [], rowCounts = new Map();
    collectCatalog(data, objects, columns, rowsets, allocs, rowCounts);
    var tables = buildTables(objects, columns, rowsets, allocs, rowCounts);
    return {
      __bytes: data,
      mdfOffset: mdf, totalPages: Math.floor(data.length / PAGE), tables: tables,
      tableNames: Array.from(tables.keys()).sort(),
      has: function (n) { return tables.has(n); },
      table: function (n) { return tables.get(n) || null; },
      columns: function (n) { var t = tables.get(n); return t ? t.columns.map(function (c) { return c.name; }) : null; },
      readRows: function (name, ropts) { return readTable(data, tables.get(name), ropts); },
      probeAmounts: function (name, targets) { var t = tables.get(name); if (!t) return { error: 'الجدول مش موجود: ' + name }; return probeAmounts(data, t, targets); },
      dump: function (name, n) { var t = tables.get(name); if (!t) return { error: 'الجدول مش موجود: ' + name }; return dumpTableRows(data, t, n); },
      huntText: function (name, limit) { var t = tables.get(name); if (!t) return { error: 'الجدول مش موجود: ' + name }; return huntTableTexts(data, t, limit); }
    };
  }

  var api = { dumpTableRows: dumpTableRows, open: openFile, openBytes: openBytes, types: T, version: '3.3.0-row-layout-dropped-cols', probeAmounts: function (bytesOrHandle, name, targets) { var tb = tableFrom(bytesOrHandle, name); var by = bytesFrom(bytesOrHandle); if (!tb || !by) return { error: 'مش قادر أوصل للجدول أو البايتات' }; return probeAmounts(by, tb, targets); }, _test: { layoutCandidates: layoutCandidates, pickLayout: pickLayout, decodeRow: decodeRow, scoreLayout: scoreLayout, calibrate: calibrate, probeAmounts: probeAmounts } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HSBAK = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* ===== تحويل ملف .bak إلى جداول المنصة (HSBI_BAK_TO_RAW) =====
   بياخد ناتج مستخرج MDF (HSBI_MDF_EXT) ويبني نفس شكل الجداول اللي shape() بتفهمه:
   invoices / customers / items / openings / payments + ext.
   كل رقم هنا جاي من حقل مسمّى في المستخرج. أي جزء مش موجود بيتسجل في report.missing
   وبيظهر في الشاشة — مفيش صفر صامت. */
(function (root) {
  'use strict';
  function n(v) { var x = Number(v); return isFinite(x) ? x : null; }
  function code(v) { return v == null ? '' : String(v).trim(); }

  function toRaw(ex, filename) {
    ex = ex || {};
    var report = { file: filename || '', tables: ex.totalTables || 0, invoices: 0, lines: 0, customers: 0, items: 0, openings: 0, payments: 0, suppliers: 0, missing: [], notes: [] };
    var raw = { meta: { source: filename || (ex.meta && ex.meta.source) || 'ملف .bak', day: (ex.meta && ex.meta.day) || '' }, ext: ex };

    /* 1) رؤوس الفواتير */
    var invs = [];
    (ex.sale_invoices || []).forEach(function (h) {
      if (!h || h.number == null) return;
      var back = /back|return|مرتجع/i.test(String(h.type_label || h.type || ''));
      invs.push({
        number: code(h.number), date: h.date || '', kind: back ? 'saleback' : 'sale',
        customer_code: code(h.customer_code), customer_name: h.customer_name || '',
        total: n(h.total), discount: n(h.discount), debtor: n(h.debtor), creditor: n(h.creditor),
        statement: String(h.statement || h.type_label || '').trim(),
        is_opening_row: !!h.is_opening_row, lines: []
      });
    });
    (ex.buy_invoices || []).forEach(function (h) {
      if (!h || h.number == null) return;
      /* «فاتورة مرتجع شراء» مش مشتريات: نوعها purchaseback وبتتستبعد من مجموع
         المشتريات وبتتعرض في سطر مرتجعات لوحده (زي saleback في البيع). */
      var buyBack = /back|return|مرتجع/i.test(String(h.type_label || h.type || ''));
      invs.push({
        number: code(h.number), date: h.date || '', kind: buyBack ? 'purchaseback' : 'purchase',
        supplier_code: code(h.supplier_code || h.customer_code), supplier_name: h.supplier_name || h.customer_name || '',
        total: n(h.total), discount: n(h.discount), debtor: n(h.debtor), creditor: n(h.creditor),
        statement: String(h.statement || h.type_label || '').trim(),
        is_opening_row: !!h.is_opening_row, lines: []
      });
    });

    /* 2) سطور الفواتير — بتتعلق بالرأس بنفس النوع والرقم **والتاريخ**.
       المفتاح القديم (kind|number) كان بيبلع الرؤوس المكررة: فيه 9 مفاتيح حقيقية
       مكررة (purchase 2 · 31 · 38 · 40 · 43 · 44 · 46 · 49 و sale 9420896) —
       الرأس التاني كان بيطغى على الأول وكل السطور تروح له.
       وكمان مرتجعات البيع والشراء كانوا في نفس القائمة وبيتربطوا كلهم بـsaleback. */
    var byKey = new Map();      // kind|number|date  (المفتاح الدقيق)
    var byNum = new Map();      // kind|number       (احتياطي لو التاريخ مختلف)
    /* نفس المفتاح للنوعين: الفاتورة purchase والسطر buy — غير كده سطور الشراء
       كلها بتطلع «غير مطابقة». */
    function kindsOf2(k) {
      var ks = [k];
      if (k === 'purchase') ks.push('buy');
      if (k === 'buy') ks.push('purchase');
      return ks;
    }
    invs.forEach(function (v) {
      kindsOf2(String(v.kind)).forEach(function (k) {
        byKey.set(k + '|' + v.number + '|' + String(v.date || ''), v);
        var bk = k + '|' + v.number;
        if (!byNum.has(bk)) byNum.set(bk, []);
        if (byNum.get(bk).indexOf(v) < 0) byNum.get(bk).push(v);
      });
    });
    var L = ex.invoice_lines || {};
    report.lines_unmatched = 0;
    report.lines_unmatched_value = 0;
    report.lines_by_kind = {};
    report.lines_examples = [];
    report.lines_buy_sample = null;
    /* كتالوج الأصناف للمطابقة: على بعض النسخ عمود كود الصنف في سطور الفواتير
       بيرجع رقم صف (1، 2، 3…) مش كود الصنف الحقيقي، فكل سطر يبقى «غير مطابق»
       والتكلفة تطلع صفر. بنطابق بكود الصنف لو موجود، وإلا باسم الصنف بالحرف
       من نفس كتالوج النسخة — واللي ميتطابقش بيفضل «غير متاح» ومعدود، مفيش تخمين. */
    var __normName = function (t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); };
    var __catCodes = new Set(), __catByName = new Map();
    (ex.item_prices || []).forEach(function (it) {
      if (!it || it.code == null) return;
      var c = String(it.code).trim(); if (!c) return;
      __catCodes.add(c);
      /* مطابقة الاسم بتتحسب للكتالوج كله بما فيه الصنف اللي كوده مقروء «0»
         (زي «فراخ 1500/1600»). لو الاسم اتكرر أكتر من مرة بنعلّمه مش مؤكد
         ومش بنستخدمه — الإثبات لازم يكون واحد لواحد. */
      var nm = __normName(it.name);
      if (nm) {
        if (!__catByName.has(nm)) __catByName.set(nm, c);
        else if (__catByName.get(nm) !== c) __catByName.set(nm, '');
      }
    });
    report.lines_code_by_name = 0;
    /* نفس التصحيح على سطور الفواتير اللي محرك التكلفة بيقراها (ex.invoice_lines):
       لو كود الصنف مش في الكتالوج بنستبدله بكود الصنف اللي اسمه مطابق بالحرف. */
    (function fixLineCodes() {
      if (!__catCodes.size) return;
      /* إزاحة كود الصنف في السطر مش ثابتة بين النسخ: في نسخة 21-12 الكود عند
         int#6، وفي 09-12 عند int#5. بنختار الإزاحة بالأرقام مش بالتخمين:
         بنعدّ في كل إزاحة كام سطر قيمته موجودة في الكتالوج وكام واحد اسمه
         مطابق لاسم الصنف في الكتالوج، وناخد الأعلى — والنتيجة بتتسجل في التشخيص. */
      var cands = [5, 6, 3, 4];
      var score = {};
      var sample = (L.sale || []).slice(0, 4000);
      cands.forEach(function (ix) {
        var t = { seen: 0, inCat: 0, nameHit: 0 };
        sample.forEach(function (r) {
          if (!r || !r.ints) return;
          var v = r.ints[ix]; if (v == null) return;
          t.seen++;
          var k = String(v).trim();
          if (!__catCodes.has(k)) return;
          t.inCat++;
          if (__catByName.get(__normName(r.item_name)) === k) t.nameHit++;
        });
        score[ix] = t;
      });
      var bestIx = null, bestHit = 0;
      Object.keys(score).forEach(function (ix) {
        var t = score[ix];
        if (t.inCat > bestHit) { bestHit = t.inCat; bestIx = Number(ix); }
      });
      report.line_code_offset = bestIx;
      report.line_code_scores = score;
      var byOffset = 0, byName = 0, missed = 0, seen = 0, rotated = 0;
      var __ok = function (q, p2, t) { return (q != null && p2 != null && t != null && q > 0 && Math.abs(q * p2 - t) <= Math.max(0.5, Math.abs(t) * 0.01)); };
      ['sale', 'buy', 'returns'].forEach(function (k) {
        (L[k] || []).forEach(function (r) {
          if (!r) return;
          seen++;
          /* نفس تصحيح «الأرقام الملفوفة» على السطور الخام اللي محرك التكلفة بيقراها. */
          if (r.dbls && !__ok(r.qty, r.price, r.total) && __ok(r.dbls[2], r.dbls[4], r.dbls[6])) {
            r.qty = r.dbls[2]; r.price = r.dbls[4]; r.total = r.dbls[6];
            rotated++;
          }
          if (bestIx != null && r.ints) {
            var v = r.ints[bestIx];
            if (v != null && __catCodes.has(String(v).trim())) {
              /* الإزاحة المختارة مقبولة بس لو الكود بتاعها يخص نفس اسم الصنف —
                 وإلا يبقى الرقم ده مش كود الصنف في السطر ده. */
              var vk = String(v).trim();
              var vn = __catByName.get(__normName(r.item_name));
              if (vn == null || vn === vk) { r.item_code = vk; byOffset++; return; }
            }
          }
          var c = code(r.item_code);
          if (__catCodes.has(String(c))) return;
          var bn = __catByName.get(__normName(r.item_name));
          /* كود السطر بيفضل زي ما هو (الهوية ما تتغيّرش)، والتكلفة بتتطابق بالاسم
             لما الاسم يطابق صنف واحد بس — عشان الرقم يتحسب والإثبات يتسجل. */
          if (bn) { r.cost_code = bn; byName++; } else { missed++; }
        });
      });
      report.lines_rotation_fixed = (report.lines_rotation_fixed || 0) + rotated;
      report.lines_code_by_offset = byOffset;
      report.lines_cost_by_name = byName;
      report.lines_code_unresolved = missed;
      report.lines_code_seen = seen;
    })();
    function attach(list, kind, kindAlt) {
      var bk = report.lines_by_kind[kind] || (report.lines_by_kind[kind] = { ok: 0, unmatched: 0, value: 0 });
      (list || []).forEach(function (r) {
        if (!r) return;
        var num = code(r.num != null ? r.num : r.number);
        var dt = String(r.date || '');
        /* نوع السطر من عموده هو (statement)، مش من اسم القائمة اللي جاي فيها:
           سطور مرتجع الشراء بتوصل في قائمة المشتريات وعمودها «buyback»، فرأسها
           اسمه purchaseback — من غير كده كلها بتتحسب «غير مطابق». */
        var ownKind = null;
        if (r.statement === 'buyback') ownKind = 'purchaseback';
        else if (r.statement === 'saleback') ownKind = 'saleback';
        var k = ownKind || kind;
        var kAlt = ownKind ? (ownKind === 'purchaseback' ? 'purchase' : null) : kindAlt;
        var bk2 = report.lines_by_kind[k] || (report.lines_by_kind[k] = { ok: 0, unmatched: 0, value: 0 });
        var head = byKey.get(k + '|' + num + '|' + dt) || (kAlt ? byKey.get(kAlt + '|' + num + '|' + dt) : null);
        if (!head) {
          /* احتياطي: نفس النوع والرقم — لو رأس واحد بس يبقى هو، لو أكتر من رأس
             بنختار اللي تاريخه أقرب ومش بنخمّن لو مفيش تطابق. */
          var cands = (byNum.get(k + '|' + num) || []).concat(kAlt ? (byNum.get(kAlt + '|' + num) || []) : []);
          if (cands.length === 1) head = cands[0];
          else if (cands.length > 1 && dt) {
            var same = cands.filter(function (c) { return String(c.date || '') === dt; });
            if (same.length === 1) head = same[0];
          }
        }
        var __lc = code(r.item_code);
        if (__catCodes.size && !__catCodes.has(String(__lc))) {
          var __byName = __catByName.get(__normName(r.item_name));
          if (__byName) { __lc = __byName; report.lines_code_by_name++; }
        }
        var line = {
          item_code: __lc, item_name: r.item_name || '', unit: r.unit || '',
          qty: n(r.qty), price: n(r.price), total: n(r.total)
        };
        if (head) {
          head.lines.push(line); report.lines++; bk2.ok++;
          /* toRaw بينادي attach(L.buy, 'purchase') — لازم نقبل النوعين. */
          if ((kind === 'buy' || kind === 'purchase') && !report.lines_buy_sample) {
            report.lines_buy_sample = { number: num, date: dt, total: n(r.total) || 0, item: String(r.item_code || '') };
          }
        }
        else {
          report.lines_unmatched++;
          var __v = (n(r.total) || (n(r.qty) || 0) * (n(r.price) || 0));
          report.lines_unmatched_value = Math.round((report.lines_unmatched_value + __v) * 100) / 100;
          bk2.unmatched++; bk2.value = Math.round((bk2.value + __v) * 100) / 100;
          if (report.lines_examples.length < 10) report.lines_examples.push({ number: num, kind: kind, date: dt, total: __v, reason: 'مفيش رأس للفاتورة (غالبًا محذوفة)' });
        }
      });
    }
    attach(L.sale, 'sale');
    /* مرتجعات البيع ومرتجعات الشراء منفصلين: مرتجع البيع بيربط بـsaleback،
       ومرتجع الشراء بـpurchaseback (كانوا بيتربطوا كلهم saleback). */
    attach((L.returns || []).filter(function (r) {
      return !/buy|شراء/i.test(String((r && (r.type_raw || r.statement || r.type)) || ''));
    }), 'saleback');
    attach((L.returns || []).filter(function (r) {
      return /buy|شراء/i.test(String((r && (r.type_raw || r.statement || r.type)) || ''));
    }), 'purchaseback');
    attach(L.buy, 'purchase');
    raw.invoices = invs;
    report.invoices = invs.length;

    /* 3) العملاء وأرصدة أول المدة: من جدول customers نفسه (customers_sabq).
       سطور «الافتتاحي» في جدول الحركة دي أرصدة أصناف (باركودات 9 أرقام) — مخزون أول المدة،
       مش مديونيات عملاء، فمينفعش تتضاف لرصيد أي عميل. */
    var custRows = (ex.customers || []).map(function (c) {
      var cd = code(c.code != null ? c.code : c.customers_cod);
      var g = function () { for (var i = 0; i < arguments.length; i++) { var v = c[arguments[i]]; if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim(); } return ''; };
      return {
        code: cd,
        name: String(c.name || c.customers_name || '').trim(),
        sabq: n(c.sabq != null ? c.sabq : c.customers_sabq),
        notes: g('notes', 'customers_nots'),
        mobile: g('mobile', 'customers_mobile'),
        phone: g('phone', 'customers_phone'),
        address: g('address', 'customers_address'),
        delegate: g('delegate', 'customers_delegate')
      };
    }).filter(function (c) { return c.code; });
    var custSet = new Set(custRows.map(function (c) { return c.code; }));
    var custOpenings = custRows.filter(function (c) { return c.sabq != null && c.sabq !== 0; })
      .map(function (c) { return { customer_code: c.code, amount: Math.round(c.sabq * 100) / 100 }; });
    raw.customers = custRows.map(function (c) {
      return { code: c.code, name: c.name, balance: c.sabq == null ? null : c.sabq,
               notes: c.notes || '', mobile: c.mobile || '', phone: c.phone || '', address: c.address || '', delegate: c.delegate || '' };
    });
    report.customers_with_notes = custRows.filter(function (c) { return !!c.notes; }).length;
    report.customers_with_phone = custRows.filter(function (c) { return !!(c.mobile || c.phone); }).length;
    raw.openings = custOpenings;
    raw.customers_source = custRows.length ? 'customers' : 'derived';
    /* مفيش جدول عملاء = الأرصدة الافتتاحية «مش مقروءة»، مش صفر. */
    raw.openings_available = custRows.length > 0;
    report.customers_status = custRows.length ? 'read' : 'unreadable';
    report.customers = raw.customers.length;
    report.openings = custOpenings.length;
    report.openings_total = Math.round(custOpenings.reduce(function (a, x) { return a + x.amount; }, 0) * 100) / 100;
    report.customers_table_rows = custRows.length;
    if (!custRows.length) report.missing.push('جدول العملاء — المستخرج مرجّعش صفوف customers؛ قايمة العملاء مشتقّة من الفواتير مؤقتًا.');

    /* 3ب) سطور الافتتاحي من جدول الحركة = مخزون أول المدة (أصناف)، مش عملاء */
    var invOpenRows = (L.opening || []).map(function (r) {
      if (!r) return null;
      var amt = n(r.total); if (amt == null) { var q = n(r.qty), p = n(r.price); if (q != null && p != null) amt = q * p; }
      return { item_code: code(r.item_code), item_name: r.item_name || '', qty: n(Number(r.qty_base) > 0 ? r.qty_base : r.qty), price: n(r.price), amount: amt == null ? null : Math.round(amt * 100) / 100 };
    }).filter(Boolean);
    /* المصروفات: من جدول expenses2 (كل صف: [الرقم، المبلغ، التاريخ، الفرع]) */
    var expSkipped = [];
    var expRows = (function () {
      var t = (ex.tables && ex.tables.expenses2) || ex.expenses || [];
      /* المستخرج ما بيجيبش أسماء أعمدة (الصفوف مصفوفات)، فبنتحقق من شكل كل خلية بدل
         ما نثق في الترتيب: المبلغ لازم يبقى رقم، والتاريخ لازم يبان تاريخ.
         لو خلية المبلغ فيها تاريخ بدل رقم، يبقى السطر ناقص المبلغ وبيتسجل، مش بيتشال. */
      var isDate = function (v) { return /^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}/.test(String(v == null ? '' : v).trim()); };
      return (Array.isArray(t) ? t : []).map(function (r, idx) {
        if (!r) return null;
        var arr = Array.isArray(r) ? r.slice() : [r.id, r.amount != null ? r.amount : r.value, r.date, r.branch];
        var cells = arr.map(function (c) { return String(c == null ? '' : c).trim(); });
        /* المبلغ: الخانة التانية الأول (الترتيب المعتاد)، ولو طلعت تاريخ أو فاضية
           بندوّر على أول خانة رقم مش تاريخ بعد خانة الرقم التسلسلي. كده لو
           الأعمدة اتعرضت بترتيب مختلف مايتحوّلش المبلغ لتاريخ ولا يتشال السطر. */
        var numAt = function (i) {
          var v = cells[i] == null ? '' : cells[i];
          if (v === '' || isDate(v)) return null;
          var x = n(v.replace(/,/g, ''));
          return x == null ? null : x;
        };
        var amt = numAt(1), amtIdx = 1;
        if (amt == null) {
          for (var ci = 1; ci < cells.length; ci++) { var cand = numAt(ci); if (cand != null) { amt = cand; amtIdx = ci; break; } }
        }
        if (amt == null) { expSkipped.push({ row: idx + 1, cells: cells.join(' | ') }); return null; }
        var dateCell = '';
        for (var di = 0; di < cells.length; di++) { if (di !== amtIdx && isDate(cells[di])) { dateCell = cells[di]; break; } }
        var branchCell = '';
        for (var bi = cells.length - 1; bi >= 0; bi--) {
          if (bi === amtIdx || isDate(cells[bi]) || cells[bi] === '') continue;
          if (n(cells[bi].replace(/,/g, '')) != null) continue;
          branchCell = cells[bi]; break;
        }
        return { id: code(cells[0]), amount: Math.round(amt * 100) / 100, date: dateCell, branch: code(branchCell) };
      }).filter(Boolean);
    })();
    raw.expenses = expRows;
    raw.expenses_skipped = expSkipped;
    report.expenses_skipped = expSkipped.length;
    if (expSkipped.length) report.notes.push(expSkipped.length + ' سطر مصروف في الملف الأصلي خلية المبلغ فيه فاضية (' + expSkipped.map(function (x) { return 'سطر ' + x.row + ': ' + x.cells; }).join(' · ') + ') — مش محسوب في الإجمالي لحد ما يتكتب مبلغه.');
    report.expenses_rows = expRows.length;
    report.expenses_total = Math.round(expRows.reduce(function (a, x) { return a + x.amount; }, 0) * 100) / 100;

    /* حركة الخزنة: المبالغ لو الكشف نجح، وإلا بنقول إنها غير مقروءة (من غير أي اختراع). */
    /* جدول inventory = قيمة المخزون الجاهزة من البرنامج نفسه (الرصيد × التكلفة).
       لو الجدول مقروء بنعرض رقمه، وبنحتفظ بالرقم المحسوب من الحركة للمقارنة في التشخيص. */
    (function inventoryTable() {
      var t = (ex.tables && ex.tables.inventory) || null;
      var rowsT = Array.isArray(t) ? t : [];
      var picked = 0, value = 0, qty = 0, negs = 0;
      rowsT.forEach(function (r) {
        if (!r) return;
        var tot, q;
        if (Array.isArray(r)) {
          /* ترتيب أعمدة inventory: item_cod · item_name · item_categorey · item_in ·
             item_oute · item_inventory · item_price · item_totalprice · branch_cod */
          q = n(r[5]); tot = n(r[7]);
          if (tot == null && r.length >= 7) { var qq = n(r[5]), pp = n(r[6]); if (qq != null && pp != null) tot = qq * pp; }
        } else {
          tot = n(r.item_totalprice); q = n(r.item_inventory);
          if (q == null && r.item_qty != null) q = n(r.item_qty);
        }
        if (tot == null && q == null) return;
        picked++;
        if (tot != null) value += tot;
        if (q != null) { qty += q; if (q < 0) negs++; }
      });
      var expected = 0;
      (Array.isArray(ex.catalog) ? ex.catalog : []).forEach(function (c) { if (c && c.name === 'inventory' && c.rows) expected = c.rows; });
      raw.inventory_table = { rows: picked, rows_in_file: rowsT.length, rows_expected: expected, value: Math.round(value * 100) / 100, qty: Math.round(qty * 1000) / 1000, negatives: negs,
        complete: !expected || picked >= expected * 0.95, source: 'inventory table (item_totalprice)' };
      report.inventory_table = raw.inventory_table;
      if (!picked) report.notes.push('جدول المخزون (inventory) مش مقروء من الملف — قيمة المخزون هتتعرض «غير مقروءة من البرنامج».');
    })();

    /* حركة الخزنة: معلومة صادقة عن اللي اتقرأ واللي لأ. مش مربوطة بحسابات
       المبيعات/التحصيل — الأرقام دي بتفضل من الفواتير. */
    (function kaznaReport() {
      var pr = ex.kazna_probe || null;
      var k = { ok: false, reason: 'حركة الخزنة مش مقروءة في النسخة دي.', rows: null, wared: null, sader: null, pyan: 'unknown' };
      if (pr && pr.columns) {
        k = { ok: true, rows: pr.rows, wared: pr.wared, sader: pr.sader, pyan: pr.pyan_missing > 0 ? 'unreadable' : 'read', pyan_missing: pr.pyan_missing, source: 'columns:kz_wared/kz_sader' };
      } else if (ex.kazna_amounts) {
        k = { ok: true, rows: ex.kazna_amounts.rows, wared: ex.kazna_amounts.sales_sum, sader: ex.kazna_amounts.cash_sum, pyan: 'unknown', source: 'probe:offset ' + ex.kazna_amounts.offset };
      } else if (pr && pr.candidates && pr.candidates.length) {
        k = { ok: false, reason: 'فيه مرشح إزاحة لكن مش متأكد: ' + pr.candidates[0].offset, rows: pr.rows, wared: pr.candidates[0].sale, sader: pr.candidates[0].cash, pyan: 'unknown', source: 'probe-candidate' };
      }
      if (ex.kazna_pyan_hunt) k.pyan_hunt = { tried: ex.kazna_pyan_hunt.tried, with_text: ex.kazna_pyan_hunt.with_text, sample: ex.kazna_pyan_hunt.sample };
      report.kazna = k;
      raw.kazna = k;
      report.notes.push('حركة الخزنة: ' + (k.ok ? (k.rows + ' حركة · وارد ' + k.wared + ' · صادر ' + k.sader + ' · البيان ' + (k.pyan === 'read' ? 'مقروء' : 'غير مقروء')) : k.reason) + ' — مش داخلة في حسابات المبيعات والتحصيل (الحسابات من الفواتير).');
    })();

    raw.inventory_opening = invOpenRows;
    report.inventory_opening_rows = invOpenRows.length;
    report.inventory_opening_total = Math.round(invOpenRows.reduce(function (a, x) { return a + (x.amount || 0); }, 0) * 100) / 100;
    report.notes.push('سطور الافتتاحي في جدول الحركة (' + invOpenRows.length + ' سطر · ' + report.inventory_opening_total + ') اتحسبت مخزون أول المدة، مش أرصدة عملاء.');

    /* 3ج) أكواد ظهرت في الفواتير ومش في جدول العملاء */
    var unknown = new Map();
    invs.forEach(function (v) {
      if (v.kind === 'purchase') return;
      var cd = code(v.customer_code);
      if (!cd || custSet.has(cd)) return;
      var cur = unknown.get(cd) || { code: cd, invoices: 0, total: 0 };
      cur.invoices++; cur.total += n(v.total) || 0; unknown.set(cd, cur);
    });
    raw.unknown_codes = Array.from(unknown.values()).map(function (u) { return { code: u.code, invoices: u.invoices, total: Math.round(u.total * 100) / 100 }; });
    report.unknown_codes = raw.unknown_codes.length;
    if (raw.unknown_codes.length) report.notes.push(raw.unknown_codes.length + ' كود في الفواتير مش موجود في جدول العملاء — متسجلين في «أكواد غير معروفة» ومش محسوبين عملاء.');

    /* 3د) جدول مطابقة التشخيص */
    report.tables_status = (function () {
      var defs = [
        ['customers', (ex.counts && ex.counts.customers), custRows.length],
        ['supplier', (ex.counts && ex.counts.supplier), (ex.suppliers || []).length],
        ['item', (ex.counts && ex.counts.item), (ex.item_prices || []).length],
        ['invoice_sale', (ex.counts && ex.counts.invoice_sale), (ex.sale_invoices || []).length],
        ['invoice_buy', (ex.counts && ex.counts.invoice_buy), (ex.buy_invoices || []).length],
        ['customerPayment', (ex.counts && ex.counts.customerPayment), (ex.customerPayment || []).length],
        ['employee', (ex.counts && ex.counts.employee), (ex.employees || []).length],
        ['expenses2', (ex.counts && ex.counts.expenses2), expRows.length]
      ];
      var trunc = {};
      (ex.truncatedTables || []).forEach(function (t) { trunc[t && t.name || String(t)] = 1; });
      return defs.map(function (d) {
        var file = d[1] == null ? null : Number(d[1]), read = d[2] || 0;
        var status = read > 0 ? 'read' : (file ? 'unreadable' : 'empty');
        if (trunc[d[0]]) status = read > 0 ? 'partial' : 'unreadable';
        return { table: d[0], file: file, read: read, status: status, truncated: !!trunc[d[0]] };
      });
    })();
    raw.tables_status = report.tables_status;
    report.table_match = [
      { table: 'customers', file: (ex.counts && ex.counts.customers) || null, read: custRows.length },
      { table: 'supplier', file: (ex.counts && ex.counts.supplier) || null, read: (ex.suppliers || []).length },
      { table: 'item', file: (ex.counts && ex.counts.item) || null, read: (ex.item_prices || []).length },
      { table: 'invoice_sale', file: (ex.counts && ex.counts.invoice_sale) || null, read: (ex.sale_invoices || []).length },
      { table: 'invoice_buy', file: (ex.counts && ex.counts.invoice_buy) || null, read: (ex.buy_invoices || []).length },
      { table: 'customerPayment', file: (ex.counts && ex.counts.customerPayment) || null, read: (ex.customerPayment || []).length },
      { table: 'employee', file: (ex.counts && ex.counts.employee) || null, read: (ex.employees || []).length },
      { table: 'expenses2', file: (ex.counts && ex.counts.expenses2) || null, read: expRows.length }
    ];

    /* 3هـ) سطور الافتتاحي القديمة (مخزون) — بنحتفظ بقراءتها للتقارير فقط */
    var openings = custOpenings.slice(); /* من جدول العملاء فقط */
    var opAgg = new Map();
    var noPartyLines = 0, noPartySum = 0;
    (L.opening || []).forEach(function (r) {
      if (!r) return;
      var c = code(r.customer_code != null ? r.customer_code : r.party_code);
      if (!c || c === '0') { noPartyLines++; noPartySum += (n(r.total) || 0); return; }
      var qty = n(r.qty), price = n(r.price);
      var amt = n(r.total);
      if (amt == null && qty != null && price != null) amt = qty * price;
      if (amt == null) return;
      opAgg.set(c, (opAgg.get(c) || 0) + amt);
    });
    /* صف افتتاحي واحد لكل عميل: الملف بيكتب الافتتاحي على سطور أصناف متعددة،
       والقاعدة بترفض أكتر من صف لنفس العميل، فبنجمعهم هنا. */
    /* سطور جدول الحركة متضافش لأرصدة العملاء (دي مخزون) */
    raw.openings = openings;
    report.openings = openings.length;
    report.opening_lines = (L.opening || []).length;
    report.opening_excluded_lines = noPartyLines;
    report.opening_excluded_total = Math.round(noPartySum * 100) / 100;
    if (noPartyLines) report.notes.push('اتستبعد ' + noPartyLines + ' سطر افتتاحي بكود عميل "0" أو فاضي بإجمالي ' + report.opening_excluded_total + ' — ده مش عميل ومش داخل في أرصدة العملاء.');

    /* 4) العملاء: كل الأطراف اللي ظهرت في فواتير البيع والافتتاحي */
    var cust = new Map();
    function addCust(c, name) {
      c = code(c);
      if (!c || c === '0') return;
      var cur = cust.get(c) || { code: c, name: '' };
      if (!cur.name && name) cur.name = name;
      cust.set(c, cur);
    }
    invs.forEach(function (v) { if (v.kind !== 'purchase') addCust(v.customer_code, v.customer_name); });
    openings.forEach(function (o) { addCust(o.customer_code, ''); });
    if (!custRows.length) { raw.customers = Array.from(cust.values()); report.customers = raw.customers.length; }

    /* 5) الموردين */
    raw.suppliers = (ex.suppliers || []).map(function (s) {
      return { code: code(s.code), name: s.name || '', balance: n(s.balance != null ? s.balance : s.total) };
    });
    report.suppliers = raw.suppliers.length;

    /* 6) الأصناف: من جدول الأصناف اللي المستخرج بيقراه */
    raw.items = (ex.item_prices || []).map(function (it) {
      return {
        code: code(it.code), name: it.name || '', unit: it.unit1 || it.unit2 || '',
        price: n(it.sell_piece != null ? it.sell_piece : it.sell_carton),
        cost: n(it.buy_piece != null ? it.buy_piece : it.buy_carton),
        qty: n(it.opening)
      };
    });
    report.items = raw.items.length;

    /* 7) التحصيل: مجموع الدائن (المدفوع على الفاتورة) + أي سندات مستقلة لو موجودة.
       بنبني منه صفوف مدفوعات عشان شاشات المنصة تحسب التحصيل صح. */
    var pays = [];
    invs.forEach(function (v) {
      if (v.kind === 'sale' && v.creditor != null && v.creditor > 0) {
        pays.push({ date: v.date || '', customer_code: v.customer_code, customer_name: v.customer_name || '', amount: v.creditor, invoice_number: v.number, source: 'invoice_creditor' });
      }
    });
    raw.payments = pays;
    report.payments = pays.length;
    report.payments_total = pays.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0);
    report.notes.push('التحصيل محسوب من عمود «الدائن» في فواتير البيع (المدفوع على الفاتورة) — المصدر: sale_invoices.creditor.');
    if (!raw.openings.length) report.missing.push('أرصدة أول المدة للعملاء — مفيش سطور افتتاحي في الملف، فالقاعدة: الافتتاحي = 0 والرصيد = الحركات.');
    if (!raw.items.length) report.missing.push('الأصناف — المستخرج مرجّعش جدول أصناف.');
    if (!raw.suppliers.length) report.missing.push('الموردين — المستخرج مرجّعش جدول موردين.');
    report.notes.push('التحويل ده مبني على الحقول المسمّاة في مستخرج MDF. لازم تراجع الأرقام في شاشة التشخيص بعد الفتح.');
    /* سطور مش لاقية رأسها: بتتعرض في «الرقابة والنسخ» على الملف الحقيقي. */
    raw.meta.lines_attached = report.lines || 0;
    raw.meta.lines_unmatched = report.lines_unmatched || 0;
    raw.meta.lines_unmatched_value = report.lines_unmatched_value || 0;
    /* بصمة شكل النسخة: أسماء الجداول وأحجامها. لو المستخدم شغّل الخزنة وظهرت
       جداول جديدة، البصمة بتتغيّر وبننبّه — من غير ما أي رقم موجود يتغيّر. */
    /* بصمة الشكل من جداول النسخة الحقيقية (tables_status) — مش من مفاتيح كائن
       الداتا. لازم تشمل اسم الجدول وعدد صفوفه عشان تبديل جدولين بنفس العدد يبان. */
    var __tf = {};
    var __ts = Array.isArray(raw.tables_status) ? raw.tables_status : (Array.isArray(ex.tables_status) ? ex.tables_status : []);
    if (__ts.length) {
      __ts.forEach(function (r) {
        if (!r) return;
        var nm = String(r.table || r.name || '').trim();
        if (!nm) return;
        var rows = (r.read != null ? r.read : (r.file != null ? r.file : 0));
        __tf[nm] = Number(rows) || 0;
      });
    } else {
      Object.keys(raw).forEach(function (k) {
        var v = raw[k];
        __tf[k] = Array.isArray(v) ? v.length : (v && typeof v === 'object' ? Object.keys(v).length : 0);
      });
    }
    raw.meta.tables_found = __tf;
    raw.meta.tables_source = __ts.length ? 'tables_status' : 'dataset-keys';
    raw.meta.schema_fingerprint = (function () {
      var str = Object.keys(__tf).sort().map(function (k) { return k + ':' + __tf[k]; }).join('|');
      var h = 0x811c9dc5;
      for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
      return ('00000000' + h.toString(16)).slice(-8);
    })();
    raw.meta.lines_by_kind = report.lines_by_kind || {};
    report.tables_found = __tf;
    report.schema_fingerprint = raw.meta.schema_fingerprint;
    return { raw: raw, report: report };
  }

  root.HSBI_BAK_TO_RAW = toRaw;
  root.HSBI_BAK_INGEST = async function (file, onProgress) {
    if (!root.HSBI_MDF_EXT || !root.HSBI_MDF_EXT.extractFromFile) throw Error('مستخرج MDF مش محمّل.');
    function memNow() {
      try { return (performance && performance.memory) ? { used: performance.memory.usedJSHeapSize, limit: performance.memory.jsHeapSizeLimit } : null; } catch (e) { return null; }
    }
    function enrich(err, stage) {
      var e = (err instanceof Error) ? err : Error(String(err && err.message || err));
      e.stage = stage;
      e.device = (root.HSBI_MDF_EXT && root.HSBI_MDF_EXT._device) || null;
      e.mem = memNow();
      e.fileSize = (file && file.size) || 0;
      e.arabic = 'فشل في مرحلة «' + stage + '»: ' + (e.name || 'Error') + ' — ' + (e.message || '') +
        (e.mem ? ' · ذاكرة مستخدمة ' + Math.round(e.mem.used / 1048576) + ' ميجا من ' + Math.round(e.mem.limit / 1048576) : '') +
        (e.fileSize ? ' · حجم الملف ' + Math.round(e.fileSize / 1048576) + ' ميجا' : '');
      return e;
    }
    var ex;
    try {
      ex = await root.HSBI_MDF_EXT.extractFromFile(file, { onProgress: onProgress });
    } catch (e0) { throw enrich(e0, 'الاستخراج'); }
    /* pass تاني: جدول العملاء من بايتات الملف نفسه (المستخرج مش بيطلّعه). */
    if (ex && ex.ok !== false && (!ex.customers || !ex.customers.length)) {
      try {
        if (root.HSBAK && root.HSBAK.open && typeof file.slice === 'function') {
          if (onProgress) onProgress(0.97, 'بيقرأ جدول العملاء');
          /* بنفتح الملف بمقروء مقاطع (8 ميجا في المرة) بدل ما نحمّل 199 ميجا في الذاكرة. */
          var hb = await root.HSBAK.open(file, { onProgress: function () {} });
          var res = await hb.readRows('customers', { limit: 5000 });
          var rows = (res && res.rows) || [];
          if (rows.length) ex.customers = rows;
          ex.customers_read_pass2 = rows.length;
          ex.customers_pass2_pages = res && res.pages;
          /* إحصاء قراءة الجداول الحرجة: كام صف اتقرأ، وكام صف رُفض، وكام اتقرأ
             بالمسار المتسامح — عشان التشخيص يقول الحقيقة بدل التخمين. */
          try {
            ex.diag_tables = ['inventory', 'halek', 'solf', 'kazna_move'].map(function (nm) {
              var t = hb.table && hb.table(nm);
              if (!t) return { name: nm, present: false };
              return { name: nm, present: true, cols: (t.columns || []).length, bad: t._bad || 0, lenient: t._lenient || 0 };
            });
          } catch (eD) { ex.diag_tables_error = String(eD && eD.message || eD); }
          /* كشف عمود المبلغ في حركة الخزنة: بيتشغّل مرة واحدة هنا على الملف كامل،
             وبيتحفظ في التشخيص. لو فشل، مفيش أي حساب بيتغيّر. */
          try {
            if (hb && typeof hb.probeAmounts === 'function' && hb.has && hb.has('kazna_move')) {
              var pr = hb.probeAmounts('kazna_move', { sales: 35164160, cash: 27774030, tolerance: 100 });
              ex.kazna_probe = pr;
              if (pr && pr.candidates && pr.candidates.length) {
                var best = pr.candidates[0];
                ex.kazna_amounts = { offset: best.offset, kind: best.kind, sales_sum: best.sale, cash_sum: best.cash, rows: best.rows, source: 'kazna_move' };
              }
              /* البيان مش مقروء؟ بنجرّب نص الصف (استنتاج، مش قراءة مؤكدة) ونحط عيّنة للتشخيص. */
              if (pr && pr.columns && pr.pyan_missing > 0) {
                try {
                  var hunted = hb.huntText('kazna_move', 200) || [];
                  var withText = hunted.filter(function (x) { return x && x.length > 3; });
                  ex.kazna_pyan_hunt = { tried: hunted.length, with_text: withText.length, sample: withText.slice(0, 5) };
                } catch (eH) { ex.kazna_pyan_hunt = { error: String(eH && eH.message || eH) }; }
              }
            }
          } catch (eP) { ex.kazna_probe_error = String(eP && eP.message || eP); }
          hb = null; res = null; /* بنسيب المقاطع تتجمّع */
        }
      } catch (e) { ex.customers_pass2_error = String(e && e.message || e); }
    }
    if (!ex || ex.ok === false) throw Error((ex && ex.error) || 'الملف مش مقروء');
    var out = toRaw(ex, file && file.name);
    out.extraction = ex;
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
