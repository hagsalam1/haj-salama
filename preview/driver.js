// The platform's entry point. No DOM, no UI.
//
//   const result = await parseBackup(file, { onProgress });
//   result.summary          // headline numbers + every customer's balance
//   result.stats            // timings and counts
//   result.documentCount
//   result.documents(from, to)   // [{ c, id, body }]
//   result.batches(500)          // generator over the same documents
//   await result.writeAll(writeFn, { batchSize, onProgress })   // resumable
//
// Errors carry .code (not_a_backup, incomplete_backup, unreadable_tables,
// missing_invoices, missing_table, out_of_memory, unsupported_version) and
// .message, an Arabic sentence to show as-is.
(function () {
  var CHUNK = 4 * 1024 * 1024;

  function fail(err) {
    var e = new Error(err.message);
    e.code = err.code;
    throw e;
  }

  function parseOrFail(text) {
    var v = JSON.parse(text);
    if (v && v.ok === false) fail(v.error);
    return v;
  }

  async function feed(file, mqda, length, fn) {
    for (var off = 0; off < length; off += CHUNK) {
      var end = Math.min(mqda + off + CHUNK, mqda + length);
      var buf = await file.slice(mqda + off, end).arrayBuffer();
      fn(off, new Uint8Array(buf));
    }
  }

  window.parseBackup = async function (file, opts) {
    opts = opts || {};
    var onProgress = opts.onProgress || function () {};
    window.setProgress(function (stage, done, total) {
      onProgress(stage, done, total);
    });
    window.setSource(file.name || "backup.bak", opts.now || "");
    if (opts.gcPercent && window.setGC) window.setGC(opts.gcPercent);

    var head = await file.slice(0, CHUNK).arrayBuffer();
    var headBytes = new Uint8Array(head);
    /* A backup starts with the four letters TAPE. Anything else is not a backup, whatever its size. */
    if (headBytes.length < 4 || headBytes[0] !== 0x54 || headBytes[1] !== 0x41 || headBytes[2] !== 0x50 || headBytes[3] !== 0x45) {
      fail({ code: "not_a_backup", message: "الملف ده مش نسخة احتياطية من حساباتي. اختار الملف اللي بيطلع من البرنامج باسم .bak." });
    }
    var probe = parseOrFail(window.probeHeader(file.size, headBytes));
    /* The header says how long the data should be. A shorter file was cut while it was being copied. */
    if (probe && typeof probe.length === "number" && probe.mqda + probe.length > file.size + 4096) {
      fail({ code: "incomplete_backup", message: "النسخة دي ناقصة: الملف أقصر من حجمه المكتوب في رأس النسخة، يعني اتقطع وهو بيتنقل. انقلها تاني من البرنامج وارفعها من جديد." });
    }

    await feed(file, probe.mqda, probe.length, function (off, u8) {
      window.feedPass1(off, u8);
    });
    var pass1 = parseOrFail(window.endPass1());

    /* اقرأ فهرس كل جداول قاعدة البيانات، لا قائمة محدودة من الأسماء المعروفة فقط.
       المحرك الحالي يخرج السجلات المنظمة للجداول التي لها mapping؛ والباقي يظهر
       صراحة في تقرير التغطية بدل إسقاطه بصمت أو الادعاء بأنه تم استخراجه. */
    var tables = opts.tables || pass1.tables.map(function (t) { return t.name; });
    var DOMAIN_HINTS = {
      customers:"العملاء والأرصدة", customerPayment:"تحصيلات العملاء", supplier:"الموردون", invoice_buy:"المشتريات",
      invoice:"تفاصيل الفواتير والأصناف", invoice_sale:"رؤوس فواتير البيع والمرتجعات", item:"الأصناف", inventory:"المخزون", store:"المخازن",
      employee:"الموظفون والمناديب", branch:"الفروع", expenses:"المصروفات", expenses2:"تفاصيل المصروفات",
      revenue:"الإيرادات", bank:"الحسابات البنكية", bank_move:"حركة البنك", kazna2:"الخزنة", kzna:"حركة الخزنة",
      kazna_move:"تحويلات الخزنة", shorka:"الشركاء", shorka_move:"حركة الشركاء", halek:"الهالك والتالف",
      arba7:"الأرباح", osol:"الأصول", ket:"القيود والحسابات", hsabat:"الحسابات", hsabtype:"أنواع الحسابات",
      qyod:"القيود", solf:"السلف", syanh:"الصيانة", syanh2:"تفاصيل الصيانة", offer:"العروض", offer2:"تفاصيل العروض",
      ksm:"الخصومات", unit:"الوحدات", categorey:"تصنيفات الأصناف", sale_type:"أنواع البيع", mycompany:"بيانات الشركة"
    };
    var tableCatalog = pass1.tables.map(function (t) {
      var mapped = ["customers", "item", "invoice", "invoice_sale"].indexOf(t.name) >= 0;
      return { name: t.name, header: Number(t.hdr) || 0,
        status: mapped ? "mapped" : (Number(t.hdr) ? "needs_mapping" : "catalog_only"),
        domain: DOMAIN_HINTS[t.name] || "جدول نظام/بيانات مساعدة",
        row_extraction: mapped ? "structured" : "not_extracted",
        adapter_ready: mapped };
    });
    var wanted = pass1.tables
      .filter(function (t) { return tables.indexOf(t.name) >= 0; })
      .map(function (t) { return t.hdr; })
      .join(",");
    window.beginPass2(wanted);
    await feed(file, probe.mqda, probe.length, function (off, u8) {
      window.feedPass2(off, u8);
    });
    var pass2 = parseOrFail(window.endPass2());

    var count = window.docCount();
    var summary = JSON.parse(window.summary());
    var mappedTables = tableCatalog.filter(function (t) { return t.status === "mapped"; }).length;
    var indexedTables = tableCatalog.filter(function (t) { return t.header > 0; }).length;
    var catalogInfo = { total: tableCatalog.length, indexed: indexedTables,
      mapped: mappedTables,
      needs_mapping: tableCatalog.filter(function (t) { return t.status === "needs_mapping"; }).length,
      catalog_only: tableCatalog.filter(function (t) { return t.status === "catalog_only"; }).length,
      tables: tableCatalog };
    summary.source_table_count = catalogInfo.total;
    summary.indexed_source_table_count = catalogInfo.indexed;
    summary.mapped_source_table_count = catalogInfo.mapped;
    summary.unmapped_source_table_count = catalogInfo.needs_mapping;
    summary.catalog_only_source_table_count = catalogInfo.catalog_only;
    summary.source_tables = tableCatalog;

    function rawDocuments(from, to) {
      return window.documents(from, to);
    }

    function documents(from, to) {
      var rows = JSON.parse(rawDocuments(from, to));
      return rows.map(function (row) {
        if (row && (row.c === "meta" || row.c === "summary") && row.body && typeof row.body === "object") {
          row.body = Object.assign({}, row.body, { source_tables: tableCatalog,
            source_table_count: catalogInfo.total, indexed_source_table_count: catalogInfo.indexed,
            mapped_source_table_count: catalogInfo.mapped, unmapped_source_table_count: catalogInfo.needs_mapping,
            catalog_only_source_table_count: catalogInfo.catalog_only });
        }
        return row;
      });
    }

    async function writeAll(writeFn, writeOpts) {
      writeOpts = writeOpts || {};
      var size = writeOpts.batchSize || 500;
      var start = writeOpts.startAt || 0;
      var stored = writeOpts.alreadyStored || 0;
      var report = writeOpts.onProgress || function () {};
      for (var i = start; i < count; i += size) {
        var to = Math.min(i + size, count);
        var docs = documents(i, to);
        try {
          await writeFn(docs, { from: i, to: to });
        } catch (error) {
          return {
            ok: false,
            stored: stored,
            failedFrom: i,
            failedTo: to,
            error: error,
            // retry the same range; every write is an idempotent set by (c, id),
            // so re-sending a batch that partly landed is safe
            resume: function () {
              return writeAll(writeFn, Object.assign({}, writeOpts, {
                startAt: i, alreadyStored: stored
              }));
            }
          };
        }
        stored += docs.length;
        report(stored, count);
      }
      return { ok: true, stored: stored, total: count };
    }

    return {
      stats: Object.assign({ index_pages: pass1.index_pages, indexed_ms: pass1.indexed_ms, documents: count }, pass2),
      tableCatalog: tableCatalog,
      summary: summary,
      documentCount: count,
      documents: documents,
      rawDocuments: rawDocuments,
      batches: function* (size) {
        var step = size || 500;
        for (var i = 0; i < count; i += step) {
          yield documents(i, Math.min(i + step, count));
        }
      },
      writeAll: writeAll
    };
  };
})();
