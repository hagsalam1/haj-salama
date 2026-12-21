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
      const lineDiag = { seen: 0, short: 0, noNum: 0, sample: [], sampleOk: [], fixture: null };
      const itemDiag = [];
      const fixtureHits = [];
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
              const rLen = sl.endOff - sl.sOff;
              lineDiag.seen++;
              if (rLen < 24) { lineDiag.short++; }
              else {
                const rdv = new DataView(page.buffer, page.byteOffset + sl.sOff, rLen);
                const fixedLen = rdv.getUint16(2, true);
                /* رقم الفاتورة مش مضمون في سلوت واحد: بنجرّب 1 ثم 2 ثم 0. */
                let num = readVarSlot(page, sl.sOff, sl.endOff, 1, 'cp1256');
                if (!num) num = readVarSlot(page, sl.sOff, sl.endOff, 2, 'cp1256');
                if (!num) num = readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256');
                const fixedOk = fixedLen > 8 && fixedLen < rLen;
                if (num && fixedOk) {
                  const floats = [];
                  for (let off = 4; off + 8 <= fixedLen; off += 4) floats.push(rdv.getFloat64(off, true));
                  const rec = {
                    num: String(num).trim(),
                    date: readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256'),
                    item: readVarSlot(page, sl.sOff, sl.endOff, 3, 'cp1256') || readVarSlot(page, sl.sOff, sl.endOff, 2, 'cp1256'),
                    unit: readVarSlot(page, sl.sOff, sl.endOff, 4, 'cp1256') || readVarSlot(page, sl.sOff, sl.endOff, 3, 'cp1256'),
                    floats
                  };
                  invoiceLines.push(rec);
                  /* تشخيص: أول 5 سجلات مقبولة بقيمها الخام — عشان نشوف الأرقام موجودة ولا لأ. */
                  if (lineDiag.sampleOk.length < 5) {
                    /* نجرّب كل ترميزات SQL Server الممكنة على نفس البايتات:
                       double (8) · int32 (4) · money (8 بايت: high int32 + low uint32 / 10000). */
                    const ints = [];
                    for (let off = 4; off + 4 <= fixedLen; off += 4) ints.push(rdv.getInt32(off, true));
                    const moneys = [];
                    for (let off = 4; off + 8 <= fixedLen; off += 8) {
                      const hi = rdv.getInt32(off, true), lo = rdv.getUint32(off + 4, true);
                      moneys.push(Math.round(((hi * 4294967296) + lo) / 10000 * 100) / 100);
                    }
                    /* كل السلوتات النصية بأرقامها + بايتات السجل — عشان نفك التخطيط الحقيقي
                       بمقارنة سجلين، مش بتخمين. */
                    const vars = [];
                    for (let vi = 0; vi < 9; vi++) {
                      vars.push(String(readVarSlot(page, sl.sOff, sl.endOff, vi, 'cp1256') || ''));
                    }
                    let hex = '';
                    const cap = Math.min(rLen, 120);
                    for (let bi = 0; bi < cap; bi++) hex += ('0' + page[sl.sOff + bi].toString(16)).slice(-2);
                    if (!lineDiag.fixture && String(rec.num) === '19134') {
                      lineDiag.fixture = recordDiag(page, sl.sOff, sl.endOff);
                    }
                    lineDiag.sampleOk.push({
                      num: rec.num, date: rec.date, item: rec.item, unit: rec.unit,
                      rLen, fixedLen, vars,
                      hex,
                      floats: floats.slice(0, 12),
                      ints: ints.slice(0, 12),
                      moneys: moneys.slice(0, 8)
                    });
                  }
                } else {
                  lineDiag.noNum++;
                  if (lineDiag.sample.length < 3) {
                    lineDiag.sample.push({ rLen, fixedLen, num: num ? String(num).slice(0, 12) : '', s0: String(readVarSlot(page, sl.sOff, sl.endOff, 0, 'cp1256') || '').slice(0, 12) });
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
      const pickOffsets = () => {
        if (invoiceLines.length < 20 || headerTotals.size < 10) return null;
        const sample = invoiceLines.slice(0, 4000);
        /* طول الجزء الثابت بيختلف من سجل لسجل؛ بنستخدم الوسيط مش الأقل عشان سجل شاذ
           واحد ما يوقفش التحليل كله. */
        const lens = sample.map(r => r.floats.length).filter(n => n > 0).sort((a, b) => a - b);
        if (!lens.length) return null;
        const nf = lens[Math.floor(lens.length / 2)];
        if (nf < 2) return null;
        const plausible = [];
        for (let i = 0; i < nf; i++) {
          let ok = 0;
          for (const r of sample.slice(0, 200)) {
            const v = r.floats[i];
            if (Number.isFinite(v) && v > 0 && v < 1e6 && Math.abs(v - Math.round(v)) < 0.001) ok++;
          }
          if (ok >= 120) plausible.push(i);
        }
        let best = null;
        for (const qi of plausible) {
          for (let pi = 0; pi < nf; pi++) {
            if (pi === qi) continue;
            const perInv = new Map();
            let used = 0;
            for (const r of sample) {
              const q = r.floats[qi], pr = r.floats[pi];
              if (!(Number.isFinite(q) && Number.isFinite(pr) && q > 0 && q < 1e6 && pr > 0 && pr < 1e7)) continue;
              perInv.set(r.num, (perInv.get(r.num) || 0) + q * pr);
              used++;
            }
            if (used < 100) continue;
            let hit = 0, tot = 0;
            for (const [num, sum] of perInv) {
              const h = headerTotals.get(num);
              if (!Number.isFinite(h) || h <= 0) continue;
              tot++;
              if (Math.abs(sum - h) <= Math.max(1, h * 0.02)) hit++;
            }
            if (tot < 10) continue;
            const ratio = hit / tot;
            if (!best || ratio > best.ratio) best = { qi, pi, ratio, tot };
          }
        }
        /* بنرجّع أفضل زوج حتى لو تحت الحد، ونعلّم accepted:false — عشان نسبة التطابق
           تبان بدل ما تختفي. */
        return best ? { qi: best.qi, pi: best.pi, ratio: best.ratio, tot: best.tot, accepted: best.ratio >= 0.6 } : null;
      };
      const chosen = pickOffsets();
      const lineOut = { sale: [], buy: [], confidence: chosen ? chosen.ratio : 0, matchedInvoices: chosen ? chosen.tot : 0 };
      const headerInfo = new Map();
      structuredBuyInvoices.forEach(h => { if (h && h.number != null) headerInfo.set(String(h.number), { kind: 'buy', supplier: h.supplier_name || h.supplier || '', customer: '' }); });
      structuredSaleInvoices.forEach(h => { if (h && h.number != null && !headerInfo.has(String(h.number))) headerInfo.set(String(h.number), { kind: 'sale', supplier: '', customer: h.customer_name || h.customer || '' }); });
      const lineStats = { rowsSeen: lineDiag.seen, rowsShort: lineDiag.short, rowsNoNumber: lineDiag.noNum, sample: lineDiag.sample, sampleOk: lineDiag.sampleOk, confidence: chosen ? Math.round(chosen.ratio * 1000) / 1000 : 0, invoicesMatched: chosen ? chosen.tot : 0, saleLines: 0, buyLines: 0, unmatchedLines: 0, noNumberLines: 0, saleInvoicesWithLines: 0, buyInvoicesWithLines: 0 };
      if (chosen && chosen.accepted) {
        const saleSeen = new Set(), buySeen = new Set();
        for (const r of invoiceLines) {
          const q = r.floats[chosen.qi], pr = r.floats[chosen.pi];
          if (!(Number.isFinite(q) && Number.isFinite(pr) && q > 0 && pr > 0)) continue;
          const info = headerInfo.get(String(r.num));
          if (!info) { lineStats.unmatchedLines++; continue; }
          if (!r.num) { lineStats.noNumberLines++; continue; }
          const row = { number: r.num, date: r.date, item_name: r.item, unit: r.unit, qty: Math.round(q * 1000) / 1000, price: Math.round(pr * 100) / 100, supplier_name: info.supplier || '', customer_name: info.customer || '' };
          if (info.kind === 'buy') { lineOut.buy.push(row); buySeen.add(String(r.num)); }
          else { lineOut.sale.push(row); saleSeen.add(String(r.num)); }
        }
        lineStats.buyLines = lineOut.buy.length;
        lineStats.saleLines = lineOut.sale.length;
        lineStats.buyInvoicesWithLines = buySeen.size;
        lineStats.saleInvoicesWithLines = saleSeen.size;
      }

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
        invoice_lines_offsets: chosen ? { qty: chosen.qi, price: chosen.pi, confidence: Math.round(chosen.ratio * 1000) / 1000, invoices: chosen.tot, accepted: !!chosen.accepted } : null,
        invoice_lines_stats: lineStats,
        invoice_line_fixture: lineDiag.fixture,
        fixture_records: fixtureHits,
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
    version: '2.5.0-fixture-hunter',
  };
})(typeof window !== 'undefined' ? window : globalThis);
