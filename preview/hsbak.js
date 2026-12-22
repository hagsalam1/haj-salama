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
        try { row = decodeRow(pg, st, ml, table.columns, table.varColumns, table._cal); } catch (e) { row = null; }
        if (row) rows.push(row); else table._bad = (table._bad || 0) + 1;
      }
    }
    return { pages: pages, truncated: truncated };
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
      mdfOffset: mdf, totalPages: Math.floor(data.length / PAGE), tables: tables,
      tableNames: Array.from(tables.keys()).sort(),
      has: function (n) { return tables.has(n); },
      table: function (n) { return tables.get(n) || null; },
      columns: function (n) { var t = tables.get(n); return t ? t.columns.map(function (c) { return c.name; }) : null; },
      readRows: function (name, ropts) { return readTable(data, tables.get(name), ropts); }
    };
  }

  var api = { open: openFile, openBytes: openBytes, types: T, version: '3.3.0-row-layout-dropped-cols', _test: { layoutCandidates: layoutCandidates, pickLayout: pickLayout, decodeRow: decodeRow, scoreLayout: scoreLayout, calibrate: calibrate } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HSBAK = api;
})(typeof window !== 'undefined' ? window : globalThis);
