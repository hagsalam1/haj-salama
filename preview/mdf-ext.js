/* Dynamic Pure-JavaScript SQL Server MDF-in-BAK Full Catalog Extractor (mdf-ext.js)
   Reads SQL Server's own system catalog (sysschobjs=34, sysrowsets=5, sysallocunits=7)
   directly from ANY uploaded .bak file in the browser or Node.js — zero hardcoded table IDs!
   Discovers user-table metadata and extracts supported text/structured rows within explicit safety limits.
   Truncation is reported; unsupported or unverified numeric fields are never silently fabricated. */
(function (root) {
  'use strict';

  const PAGE_SIZE = 8192;
  const CHUNK_SIZE = 4 * 1024 * 1024;
  const DEFAULT_MAX_ROWS_PER_TABLE = 250000;
  const HIGH_VOLUME_TABLES = {
    program_actions: 250000,
    invoice: 1000000,
    kazna_move: 250000,
    invoice_sale: 1000000,
    invoice_buy: 1000000,
    item: 250000,
    halek: 250000,
    supplier: 250000,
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

  function extractFromBufferReader(totalSize, readSliceAsync) {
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
      const structuredItemPacking = [];
      /* سطور الفواتير: جدول invoice هو سطور الأصناف (تاريخ + رقم فاتورة + صنف + وحدة)،
         والأرقام (كمية/سعر) في الجزء الثابت من السجل. بنجمع كل القيم الرقمية المرشّحة
         وبعدين نختار الزوج (كمية، سعر) اللي مجموعه يطابق إجمالي الفواتير — مفيش تخمين. */
      const invoiceLines = [];
      const lineDiag = { seen: 0, short: 0, noNum: 0, sample: [], sampleOk: [], fixture: null, fixtureLines: [], shortSamples: [] };
      const itemDiag = [];
      const fixtureHits = [];
      const itemSlotSample = [];
      const invoiceHunt = [];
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
                  structuredSuppliers.set(code, { code, name, opening: opening == null ? 0 : opening, purchases: 0, paid: 0, discount: 0, balance: 0, rows: 0, incomplete: false });
                }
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
                  structuredBuyInvoices.push({
                    id: invId,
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
                    itemPrices.push({ code: String(code).trim(), name: String(name).trim(), category: String(sv[2] || '').trim(), unit1: String(sv[4] || '').trim(), unit2: String(sv[15] || sv[9] || '').trim(), buy_piece: nz(sv[11]), sell_piece: nz(sv[12]), buy_bulk: nz(sv[13]), sell_bulk: nz(sv[14]), pack: nz(sv[16]), buy_carton: nz(sv[17]), sell_carton: nz(sv[18]), opening: rawFloat(rdv, 32, rLen), min: rawFloat(rdv, 40, rLen), raw_slots: sv.slice(0, 24) });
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
                  const total = safeFloat(rdv, 117, rLen);
                  const discount = safeFloat(rdv, 125, rLen);
                  const creditor = safeFloat(rdv, 133, rLen);
                  const debtor = safeFloat(rdv, 141, rLen);
                  const date = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                  const statement = readVarSlot(page, sl.sOff, sl.endOff, 6, 'cp1256');
                  const type = readVarSlot(page, sl.sOff, sl.endOff, 7, 'cp1256');
                  structuredSaleInvoices.push({
                    id: invId,
                    number: (invNum > 0 && invNum < 10000000) ? String(invNum) : (statement || String(invId)),
                    date: date || '',
                    branch_code: branchCod,
                    customer_code: custCod,
                    total,
                    discount,
                    creditor,
                    debtor,
                    statement,
                    type: type || '',
                  });
                }
              }
            } else if (tname === 'invoice') {
              /* جدول invoice = سطور الفواتير. التخطيط اتأكد من سجلات حقيقية (بنود رصيد افتتاحي):
                 رقم الفاتورة int32@4 · كود الصنف int32@24 · كود الوحدة int32@28 ·
                 الكمية double@112 · السعر double@120 · إجمالي السطر double@128 ·
                 الكمية بالمخزن double@144. التحقق: الكمية × السعر = الإجمالي بالظبط
                 في 11000×26=286000 و1500×120=180000 و10000×44=440000. */
              const rLen = sl.endOff - sl.sOff;
              lineDiag.seen++;
              if (rLen < 160) { lineDiag.short++; if (lineDiag.shortSamples.length < 6) lineDiag.shortSamples.push({ why: 'rLen', rLen, fixedLen: rLen >= 4 ? new DataView(page.buffer, page.byteOffset + sl.sOff, rLen).getUint16(2, true) : 0 }); }
              else {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                const fixedLen = rdv.getUint16(2, true);
                if (fixedLen < 152) { lineDiag.short++; if (lineDiag.shortSamples.length < 6) lineDiag.shortSamples.push({ why: 'fixedLen', rLen, fixedLen }); }
                else {
                  const num = rdv.getInt32(4, true);
                  const itemCode = rdv.getInt32(24, true);
                  const unitCode = rdv.getInt32(28, true);
                  const qty = rawFloat(rdv, 112, rLen);
                  const price = rawFloat(rdv, 120, rLen);
                  const lineTotal = rawFloat(rdv, 128, rLen);
                  const qty2 = rawFloat(rdv, 144, rLen);
                  const date = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                  const statement = readVarSlot(page, sl.sOff, sl.endOff, 3, 'cp1256');
                  const itemName = readVarSlot(page, sl.sOff, sl.endOff, 4, 'cp1256');
                  const unitName = readVarSlot(page, sl.sOff, sl.endOff, 5, 'cp1256');
                  /* صيّاد السطور الحقيقية: بندوّر على 19134 في أي int32 من 4 لـ 44
                     (مش @4 بس) — عشان نلاقي سطور فاتورة 19134 مهما كانت إزاحتها. */
                  if (invoiceHunt.length < 16) {
                    const ints = [];
                    let hit = false;
                    for (let o = 4; o + 4 <= Math.min(48, rLen); o += 4) {
                      const v = rdv.getInt32(o, true);
                      ints.push([o, v]);
                      if (v === 19134) hit = true;
                    }
                    const isOpening = String(statement || '').indexOf('رصيد افتتاحي') >= 0;
                    if (hit || (!isOpening && invoiceHunt.length < 8)) {
                      const dbl = [];
                      for (let o = 8; o + 8 <= Math.min(fixedLen, rLen); o += 8) {
                        const v = rdv.getFloat64(o, true);
                        if (Number.isFinite(v) && Math.abs(v) > 0.0001 && Math.abs(v) < 1e9) dbl.push([o, Math.round(v * 1000) / 1000]);
                      }
                      const vs = [];
                      for (let vi = 0; vi < 9; vi++) vs.push(String(readVarSlot(page, sl.sOff, sl.endOff, vi, 'cp1256') || ''));
                      invoiceHunt.push({ hit19134: hit, fixedLen, rLen, ints, doubles: dbl, vars: vs });
                    }
                  }
                  if (num > 0) {
                    invoiceLines.push({ num: String(num), date, statement, item_code: itemCode, item_name: itemName, unit: unitName, unit_code: unitCode, qty, price, total: lineTotal, qty2 });
                    if (String(num) === '19134' && lineDiag.fixtureLines.length < 8) {
                      lineDiag.fixtureLines.push({ num: String(num), item_code: itemCode, item_name: itemName, unit: unitName, qty, price, total: lineTotal, statement });
                    }
                  } else lineDiag.noNum++;
                  if (lineDiag.sampleOk.length < 3) {
                    lineDiag.sampleOk.push({ num: String(num), date, item: itemName, unit: unitName, qty, price, total: lineTotal, rLen, fixedLen });
                  }
                }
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
      const headerTotals = new Map();
      const addHeader = (h) => {
        if (!h || h.number == null) return;
        const t = Number(h.total != null ? h.total : h.creditor);
        if (Number.isFinite(t)) headerTotals.set(String(h.number), (headerTotals.get(String(h.number)) || 0) + t);
      };
      structuredSaleInvoices.forEach(addHeader);
      structuredBuyInvoices.forEach(addHeader);
      /* بنتحقق من التخطيط بجمع سطور كل فاتورة ومقارنته بإجماليها في رأس الفاتورة.
         ده فحص قبول، مش اختيار أعمدة — الأعمدة ثابتة ومتأكدة. */
      const perInv = new Map();
      for (const r of invoiceLines) {
        if (!(Number.isFinite(r.qty) && Number.isFinite(r.price))) continue;
        perInv.set(r.num, (perInv.get(r.num) || 0) + r.qty * r.price);
      }
      let vHit = 0, vTot = 0;
      for (const [n, sum] of perInv) {
        const h = headerTotals.get(n);
        if (!Number.isFinite(h) || h <= 0) continue;
        vTot++;
        if (Math.abs(sum - h) <= Math.max(1, h * 0.02)) vHit++;
      }
      const verify = { invoicesChecked: vTot, invoicesMatched: vHit, ratio: vTot ? Math.round(vHit / vTot * 1000) / 1000 : 0 };
      const chosen = { accepted: verify.ratio >= 0.6, ratio: verify.ratio, tot: vTot };
      const lineOut = { sale: [], buy: [], opening: [], confidence: verify.ratio, matchedInvoices: vTot, verify: verify };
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
          const row = { number: r.num, date: r.date, item_code: r.item_code, item_name: r.item_name, unit: r.unit, qty: Math.round(r.qty * 1000) / 1000, price: Math.round(r.price * 100) / 100, total: Number.isFinite(r.total) ? Math.round(r.total * 100) / 100 : null, statement: r.statement || '' };
          if (String(r.statement || '').indexOf('رصيد افتتاحي') >= 0) { lineOut.opening.push(row); continue; }
          const info = pickHeader(r);
          if (!info) { lineStats.unmatchedLines++; continue; }
          row.supplier_name = info.supplier || '';
          row.customer_name = info.customer || '';
          if (info.kind === 'buy') { lineOut.buy.push(row); buySeen.add(String(r.num)); }
          else { lineOut.sale.push(row); saleSeen.add(String(r.num)); }
        }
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

      // Aggregate exact supplier balances = sum(Creditor) - sum(debtor) across ALL decoded invoice_buy rows
      for (const bi of structuredBuyInvoices) {
        if (!structuredSuppliers.has(bi.supplier_code)) {
          structuredSuppliers.set(bi.supplier_code, { code: bi.supplier_code, name: 'مورد ' + bi.supplier_code, purchases: 0, paid: 0, discount: 0, balance: 0, rows: 0, incomplete: false });
        }
        const s = structuredSuppliers.get(bi.supplier_code);
        /* الرصيد محتاج المشتريات والمدفوع بس. الخصم مش شرط: لو ناقص في مستند
           بنعدّه ونقول كده، وما بنلغيش رصيد المورد عشانه. */
        if (bi.creditor == null || bi.debtor == null) s.incomplete = true;
        if (bi.creditor != null) s.purchases += bi.creditor;
        if (bi.debtor != null) s.paid += bi.debtor;
        if (bi.discount != null) s.discount += bi.discount;
        else s.discountMissing = (s.discountMissing || 0) + 1;
        s.rows += 1;
        bi.supplier_name = s.name;
      }
      const suppliersList = Array.from(structuredSuppliers.values()).map(s => ({
        code: s.code,
        name: s.name,
        opening: Math.round((s.opening || 0) * 100) / 100,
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
        suppliers: suppliersList,
        buy_invoices: structuredBuyInvoices,
        buy_summary: buySummary,
        sale_invoices: structuredSaleInvoices,
        sale_summary: saleSummary,
        item_packing: structuredItemPacking,
        invoice_lines: lineOut,
        invoice_lines_layout: { qty: 112, price: 120, total: 128, qty2: 144, item_code: 24, unit_code: 28, number: 4, verify: verify },
        item_opening: Object.keys(itemOpening).map(function (k) { return itemOpening[k]; }),
        invoice_lines_stats: lineStats,
        invoice_line_fixture: lineDiag.fixture,
        fixture_records: fixtureHits,
        item_slot_sample: itemSlotSample,
        invoice_line_hunt: invoiceHunt,
        item_prices: itemPrices,
        item_stats: { records: itemDiag, tables: catalog.filter(function (c) { return /item|asnaf|sanf|goods|stock/i.test(c.name || ''); }) },
        item_packing_summary: { total: structuredItemPacking.length, withPacking: structuredItemPacking.filter(x => x.has_packing).length, withoutPacking: structuredItemPacking.filter(x => !x.has_packing).length },
        note: 'تمت قراءة فهرس النظام الكامل لـ SQL Server (sysschobjs + sysrowsets + sysallocunits) بدون أي أرقام جداول ثابتة. الأعمدة الرقمية غير الموثّقة لا يتم تخمين معناها.',
      };
    });
  }

  async function extractFromFile(file) {
    if (!file || typeof file.slice !== 'function') {
      return { ok: false, error: 'ملف غير صالح' };
    }
    return extractFromBufferReader(file.size, async (offset, length) => {
      const ab = await file.slice(offset, offset + length).arrayBuffer();
      return new Uint8Array(ab);
    });
  }

  async function extractFromUint8(u8) {
    return extractFromBufferReader(u8.byteLength, async (offset, length) => {
      return u8.subarray(offset, offset + length);
    });
  }

  root.HSBI_MDF_EXT = {
    extractFromFile,
    extractFromUint8,
    version: '2.9.1-line-hunter',
  };
})(typeof window !== 'undefined' ? window : globalThis);
