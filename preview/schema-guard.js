/* schema-guard.js — عقد البيانات بين نسخة حساباتي والمنصة.
   بيقرأ فهرس الباك أب بنفسه (hs-bak.js) ويتأكد إن كل جدول وكل عمود بيعتمد عليه رقم
   موجود بالاسم. أي حاجة ناقصة: القسم يقولها صريح ويتوقف الرقم المعتمد عليه — ممنوع
   صفر صامت. الجداول والأعمدة الزيادة بتتسجل في التقرير وبتتجاهل بأمان. */
(function (root) {
  'use strict';

  function norm(name) {
    return String(name == null ? '' : name).toLowerCase()
      .replace(/[\s_\-.]+/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  }

  /* كل مطلوب: قائمة أسماء بديلة، أول اسم موجود بيفوز. */
  var CONTRACT = [
    {
      key: 'customers', label: 'العملاء والأرصدة',
      tables: ['customers', 'customer', 'clients', 'client'],
      columns: {
        code: ['customers_cod', 'customer_cod', 'cust_cod', 'client_cod'],
        name: ['customers_name', 'customer_name', 'cust_name', 'client_name'],
        opening: ['customers_sabq', 'customer_sabq', 'opening_balance', 'sabq']
      },
      optional: { phone: ['customers_phone', 'customers_mobile', 'customer_phone'], delegate: ['customers_delegate', 'customer_delegate'] }
    },
    {
      key: 'sales', label: 'المبيعات',
      tables: ['invoice_sale', 'invoice_sales', 'sales_invoice', 'invoices_sale'],
      columns: {
        id: ['invoice_id', 'id'],
        number: ['invoice_number', 'invoice_no', 'number'],
        date: ['invoice_date', 'date'],
        customer: ['customer_cod', 'customers_cod', 'cust_cod'],
        total: ['invoice_total', 'total'],
        debit: ['creditor', 'debtor_amount', 'مدين'],
        credit: ['debtor', 'paid', 'دائن'],
        type: ['invoice_type', 'type']
      },
      optional: { delegate: ['delegate_cod', 'delegate', 'مندوب'], discount: ['invoice_discount', 'discount'], status: ['status', 'kind'] }
    },
    {
      key: 'lines', label: 'سطور الفواتير',
      tables: ['invoice', 'invoice_lines', 'invoice_details'],
      columns: {
        invoice: ['invoice_id', 'invoice_number', 'id'],
        item: ['item_cod', 'item_code'],
        qty: ['item_quantity', 'quantity', 'qty'],
        total: ['item_total', 'total'],
        price: ['item_price', 'price']
      },
      optional: { delegate: ['delegate_cod'], cost: ['price_buy', 'avg_buyprice'], profit: ['item_profit'] }
    },
    {
      key: 'items', label: 'الأصناف',
      tables: ['item', 'items'],
      columns: {
        code: ['item_cod', 'item_code', 'code'],
        name: ['item_name', 'name'],
        unit: ['item_unit', 'unit']
      },
      optional: { category: ['item_categorey', 'item_category'], cost: ['openingbalance', 'cost'], price: ['point', 'price'] }
    },
    {
      key: 'purchases', label: 'المشتريات والموردون',
      tables: ['invoice_buy', 'invoice_purchase', 'purchases', 'invoice_buys'],
      columns: {
        id: ['invoice_id', 'id'],
        number: ['invoice_number', 'invoice_no'],
        date: ['invoice_date', 'date'],
        supplier: ['supplier_cod', 'supplier_code'],
        debit: ['creditor', 'total'],
        credit: ['debtor', 'paid']
      },
      optional: { discount: ['invoice_discount'], type: ['invoice_type'], statement: ['statement'] }
    },
    {
      key: 'suppliers', label: 'دليل الموردين',
      tables: ['supplier', 'suppliers'],
      columns: { code: ['supplier_cod', 'supplier_code'], name: ['supplier_name', 'name'] },
      optional: { opening: ['supplier_sabq', 'sabq'], phone: ['supplier_phone', 'supplier_mobile'] }
    },
    {
      key: 'inventory', label: 'المخازن',
      tables: ['inventory', 'stock', 'items_inventory'],
      columns: { item: ['item_cod', 'item_code'], qty: ['item_inventory', 'quantity', 'qty'] },
      optional: { name: ['item_name'], store: ['branch_cod', 'store_cod'], price: ['item_price'] }
    }
  ];

  function findTable(tables, aliases) {
    var map = new Map();
    tables.forEach(function (t) { map.set(norm(t.name), t); });
    for (var i = 0; i < aliases.length; i++) {
      var hit = map.get(norm(aliases[i]));
      if (hit) return hit;
    }
    /* مطابقة مرنة: الاسم المطلوب جوّه اسم الجدول (اسم اتغيّر بزيادة)، مع تفضيل أقرب اسم.
       مش بنطابق العكس عشان «invoice» ما تاخدش مكان «invoice_sale». */
    for (var j = 0; j < aliases.length; j++) {
      var a = norm(aliases[j]);
      if (a.length < 4) continue;
      var best = null, bestLen = Infinity;
      tables.forEach(function (t) {
        var n = norm(t.name);
        if (n.length >= a.length && n.indexOf(a) >= 0 && n.length < bestLen) { best = t; bestLen = n.length; }
      });
      if (best) return best;
    }
    return null;
  }

  function findColumn(table, aliases) {
    var cols = table.columns;
    for (var i = 0; i < aliases.length; i++) {
      var a = norm(aliases[i]);
      for (var c = 0; c < cols.length; c++) if (norm(cols[c].name) === a) return cols[c];
    }
    for (var k = 0; k < aliases.length; k++) {
      var b = norm(aliases[k]);
      for (var c2 = 0; c2 < cols.length; c2++) {
        var n = norm(cols[c2].name);
        if (n.indexOf(b) >= 0 || b.indexOf(n) >= 0) return cols[c2];
      }
    }
    return null;
  }

  function evaluate(catalogTables) {
    var result = { ok: true, sections: {}, missingTables: [], missingColumns: [], notes: [] };
    CONTRACT.forEach(function (spec) {
      var section = { key: spec.key, label: spec.label, ok: true, table: null, columns: {}, missing: [] };
      var table = findTable(catalogTables, spec.tables);
      if (!table) {
        section.ok = false;
        section.missing.push('الجدول: ' + spec.tables[0]);
        result.missingTables.push({ section: spec.key, label: spec.label, table: spec.tables[0] });
      } else {
        section.table = table.name;
        Object.keys(spec.columns).forEach(function (role) {
          var col = findColumn(table, spec.columns[role]);
          if (!col) {
            section.ok = false;
            section.missing.push('العمود: ' + spec.columns[0] + ' (في ' + table.name + ')');
            result.missingColumns.push({ section: spec.key, label: spec.label, table: table.name, role: role, wanted: spec.columns[role] });
          } else section.columns[role] = col.name;
        });
        if (spec.optional) {
          section.optional = {};
          Object.keys(spec.optional).forEach(function (role) {
            var col = findColumn(table, spec.optional[role]);
            if (col) section.optional[role] = col.name;
          });
        }
      }
      if (!section.ok) result.ok = false;
      result.sections[spec.key] = section;
    });
    var used = {};
    Object.keys(result.sections).forEach(function (k) { if (result.sections[k].table) used[result.sections[k].table] = true; });
    result.extraTables = catalogTables.map(function (t) { return t.name; }).filter(function (n) { return !used[n]; });
    return result;
  }

  function describe(report) {
    if (!report) return [];
    var out = [];
    (report.missingTables || []).forEach(function (m) {
      out.push('«' + m.label + '» متوقف: جدول «' + m.table + '» مش موجود في النسخة دي.');
    });
    var bySection = {};
    (report.missingColumns || []).forEach(function (m) {
      (bySection[m.section] = bySection[m.section] || { label: m.label, items: [] }).items.push(m);
    });
    Object.keys(bySection).forEach(function (k) {
      var s = bySection[k];
      out.push('«' + s.label + '» متوقف: ' + s.items.map(function (m) { return 'العمود «' + m.wanted[0] + '» مش موجود في ' + m.table; }).join(' · '));
    });
    return out;
  }

  async function checkFile(file) {
    if (!root.HSBAK) throw new Error('قارئ الفهرس مش محمّل.');
    var db = await root.HSBAK.open(file);
    var catalog = db.tableNames.map(function (n) { return db.table(n); });
    var report = evaluate(catalog);
    report.tables = db.tableNames.length;
    report.tableNames = db.tableNames;
    report.mdfOffset = db.mdfOffset;
    report.messages = describe(report);
    return report;
  }

  root.HSBI_SCHEMA = {
    contract: CONTRACT,
    evaluate: evaluate,
    describe: describe,
    checkFile: checkFile,
    norm: norm,
    /* القسم متاح؟ */
    section: function (D, key) {
      if (!D || !D.schema) return { ok: true, unknown: true };
      return D.schema.sections[key] || { ok: true, unknown: true };
    },
    blocked: function (D, key) {
      var s = this.section(D, key);
      return !s.ok;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : globalThis).HSBI_SCHEMA;
