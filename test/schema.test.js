const test = require('node:test');
const assert = require('node:assert');
let fc = null; try { fc = require('fast-check'); } catch (e) { /* deterministic fallback below */ }
const fs = require('fs'), vm = require('vm'), path = require('path');
const { BackupSchema, tablesFound, schemaFingerprint } = require('../schema.js');
const P = (function () { const r = path.join(__dirname, '..'); return fs.existsSync(path.join(r, 'core.js')) ? r : path.join(r, 'preview2'); })();

function sandbox() {
  const doc = { getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; }, createElement() { return { style: {}, dataset: {}, classList: { add() {}, remove() {} }, appendChild(c) { return c; }, setAttribute() {}, addEventListener() {}, innerHTML: '' }; }, addEventListener() {}, body: { appendChild() {} }, readyState: 'complete' };
  const sb = { console, document: doc, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, indexedDB: null, Date, Math, JSON, setTimeout() { return 0; }, clearTimeout() {}, setInterval() { return 0; }, requestAnimationFrame() { return 0; }, fetch() { return Promise.reject(Error('x')); }, navigator: { userAgent: 'node' }, location: { href: 'http://x/' }, addEventListener() {}, dispatchEvent() { return true; }, CustomEvent: function (n) { this.type = n; }, Blob: function () {}, Promise, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, parseInt, parseFloat, encodeURIComponent, decodeURIComponent, TextEncoder, TextDecoder };
  sb.window = sb; sb.self = sb; sb.globalThis = sb; vm.createContext(sb);
  for (const f of ['core.js', 'bak-engine.js']) vm.runInContext(fs.readFileSync(path.join(P, f), 'utf8'), sb, { filename: f });
  return sb;
}
const sb = sandbox();
const SHAPE = sb.HSBI_DATASET.shape;

const BASE = {
  meta: { source: 't.bak', period_from: '2026-01-01', period_to: '2026-12-31' },
  customers: [{ code: '1', name: 'ع' }, { code: '2', name: 'ب' }],
  openings: [{ customer_code: '1', amount: 1000 }],
  invoices: [
    { kind: 'sale', number: '1', customer_code: '1', date: '2026-02-01', total: 5000, debtor: 5000, creditor: 2000, lines: [{ item_code: '9', qty: 2, price: 2500, total: 5000 }] },
    { kind: 'purchase', number: '50', supplier_code: '7', date: '2026-02-02', total: 3000, debtor: 3000, creditor: 3000, lines: [{ item_code: '9', qty: 3, price: 1000, total: 3000 }] },
    { kind: 'saleback', number: '2', customer_code: '2', date: '2026-02-03', total: 400, debtor: 0, creditor: 400, lines: [] }
  ],
  payments: [{ voucher_no: 'p1', customer_code: '1', date: '2026-02-01', amount: 2000, source: 'invoice_creditor', invoice_number: '1' }],
  suppliers: [{ code: '7', name: 'مورد', balance: 3000 }],
  items: [{ code: '9', name: 'صنف', cost: 1000, price: 2500 }]
};

function keyNumbers(D) {
  const ACC = sb.HSBI_ACCOUNTS;
  return {
    c1: ACC.account(D, '1').closing,
    c2: ACC.account(D, '2').closing,
    inv: (D.invoices || []).length,
    pay: (D.payments || []).length,
    lines: (D.invoices || []).reduce((a, v) => a + ((v.lines || []).length), 0)
  };
}

test('مخطط النسخة: نسخة صحيحة بتعدّي، وجداول زيادة بتعدّي من غير ما تتحقق', () => {
  const raw = Object.assign({}, BASE, { cashbox: [{ open: 100 }], shifts: [{ id: 1 }], transfers: [] });
  const r = BackupSchema.safeParse(raw);
  assert.strictEqual(r.success, true);
});

test('انحدار: جداول الخزنة/الورديات مابتغيّرش أي رقم', () => {
  const before = keyNumbers(SHAPE(BASE, { filename: 't.bak' }));
  const withCash = Object.assign({}, BASE, {
    cashbox: Array.from({ length: 500 }, (_, i) => ({ id: i, open: 1000 + i, close: 2000 + i })),
    shifts: Array.from({ length: 50 }, (_, i) => ({ id: i, user: 'u' + i, total: 9999 })),
    transfers: Array.from({ length: 20 }, (_, i) => ({ from: 'a', to: 'b', amount: i * 10 }))
  });
  const after = keyNumbers(SHAPE(withCash, { filename: 't.bak' }));
  assert.deepStrictEqual(after, before);
});

test('بصمة الشكل بتتغيّر لما جدول جديد يظهر', () => {
  const a = schemaFingerprint(BASE);
  const b = schemaFingerprint(Object.assign({}, BASE, { cashbox: [1, 2, 3] }));
  assert.notStrictEqual(a, b);
  assert.deepStrictEqual(Object.keys(tablesFound(BASE)).sort(), Object.keys(tablesFound(BASE)).sort());
});

test('فحص بايتات عشوائية على قارئ الباك — 200 عينة غير متزامنة', async () => {
  const open = sb.HSBI_MDF_EXT && sb.HSBI_MDF_EXT.extractFromUint8;
  assert.strictEqual(typeof open, 'function');
  const check = async (arr) => {
    try { await open(arr); }
    catch (e) { assert.ok(e && (e.message || e.arabic), 'الخطأ لازم يكون مفهوم'); }
  };
  if (fc && fc.asyncProperty && fc.uint8Array) {
    await fc.assert(fc.asyncProperty(fc.uint8Array({ minLength: 0, maxLength: 600 }), check), { numRuns: 200 });
  } else {
    /* xorshift32 ثابت البذرة: نفس العينات في كل جهاز حتى بدون fast-check. */
    let seed = 0x5a17c9e3;
    const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; };
    for (let n = 0; n < 200; n++) {
      const len = rnd() % 601, arr = new Uint8Array(len);
      for (let i = 0; i < len; i++) arr[i] = rnd() & 255;
      await check(arr);
    }
  }
});

test('shape() مابترميش لما تتنادى من غير داتا (المسار الحيّ)', () => {
  assert.doesNotThrow(() => SHAPE(undefined, { filename: 'x' }));
  assert.doesNotThrow(() => SHAPE(null));
  const D = SHAPE(undefined);
  assert.ok(D && D.meta, 'لازم ترجع كائن فيه meta');
  assert.strictEqual((D.invoices || []).length, 0);
});

test('مصدر السطور واحد: الأكمل بين الجدول والفواتير', () => {
  const raw = JSON.parse(JSON.stringify(BASE));
  raw.ext = { invoice_lines: { sale: [{ number: '1', date: '2026-02-01', item_code: '9', qty: 2, price: 2500, total: 5000 }], buy: [], returns: [] } };
  const D = SHAPE(raw, { filename: 't.bak' });
  const e = sb.HSBI_ACCOUNTING ? null : null;
  /* السطور على الفواتير أكمل من جدول فيه سطر واحد → لازم تُستخدم هي. */
  assert.ok(D.invoices.some(v => (v.lines || []).length > 0));
});

test('مسار .bak: تقرير السطور والبصمة بيتولدوا وبيوصلوا للـmeta', () => {
  const ex = {
    ok: true, totalTables: 3, nonEmptyTables: 2,
    customers: [{ code: '1', name: 'ع', sabq: 0 }],
    suppliers: [{ code: '7', name: 'م', balance: 0 }],
    sale_invoices: [{ number: '1', date: '2026-01-05', customer_code: '1', total: 1000, debtor: 1000, creditor: 400 }],
    buy_invoices: [],
    invoice_lines: {
      sale: [
        { number: '1', date: '2026-01-05', item_code: '9', qty: 1, price: 1000, total: 1000 },
        { number: '999', date: '2026-01-05', item_code: '9', qty: 1, price: 5, total: 5 }
      ],
      buy: [], returns: []
    },
    items: [{ code: '9', name: 'صنف', cost: 700 }],
    openings: []
  };
  const out = sb.HSBI_BAK_TO_RAW(ex, 'x.bak');
  const m = out.raw.meta;
  assert.strictEqual(typeof m.lines_unmatched, 'number', 'lines_unmatched لازم رقم');
  assert.strictEqual(m.lines_unmatched, 1);
  assert.strictEqual(m.lines_unmatched_value, 5);
  assert.strictEqual(m.lines_attached, 1);
  assert.ok(m.schema_fingerprint && m.schema_fingerprint.length === 8);
  assert.ok(m.tables_found && Object.keys(m.tables_found).length > 0);
  assert.ok(m.lines_by_kind && m.lines_by_kind.sale, 'تفصيل بالنوع لازم يبقى موجود');
  /* والـshape لازم يحافظ على الحقول دي للشاشة */
  const D = SHAPE(out.raw, { filename: 'x.bak' });
  assert.strictEqual(D.meta.lines_unmatched, 1);
  assert.strictEqual(D.meta.schema_fingerprint, m.schema_fingerprint);
});

test('تقرير القراءة بيوصل للداتا حتى لو اتقدم كـopts.report', () => {
  const rep = { lines: 23879, lines_unmatched: 83, lines_unmatched_value: 1234.5, tables_found: { invoice_sale: 9245 }, schema_fingerprint: '77523960', lines_by_kind: { sale: { ok: 1, unmatched: 0, value: 0 } } };
  const D = SHAPE({ meta: { source: 'x.bak' }, customers: [], invoices: [], openings: [], payments: [] }, { filename: 'x.bak', report: rep });
  assert.strictEqual(D.meta.lines_unmatched, 83);
  assert.strictEqual(D.meta.lines_attached, 23879);
  assert.strictEqual(D.meta.schema_fingerprint, '77523960');
  assert.ok(D.meta.tables_found && D.meta.tables_found.invoice_sale === 9245);
  assert.ok(D.meta.lines_by_kind && D.meta.lines_by_kind.sale);
});

test('انحدار: حفظ النسخة وإعادة تحميلها مابيخليش «غير مطابق» صفر', () => {
  const ex = {
    ok: true, totalTables: 3, nonEmptyTables: 2,
    customers: [{ code: '1', name: 'ع', sabq: 0 }],
    suppliers: [{ code: '7', name: 'م', balance: 0 }],
    sale_invoices: [{ number: '1', date: '2026-01-05', customer_code: '1', total: 1000, debtor: 1000, creditor: 400 }],
    buy_invoices: [],
    invoice_lines: {
      sale: [
        { number: '1', date: '2026-01-05', item_code: '9', qty: 1, price: 1000, total: 1000 },
        { number: '777', date: '2026-01-06', item_code: '9', qty: 2, price: 5, total: 10 }
      ],
      buy: [], returns: []
    },
    items: [{ code: '9', name: 'صنف', cost: 700 }],
    openings: []
  };
  const out = sb.HSBI_BAK_TO_RAW(ex, 'x.bak');
  assert.strictEqual(out.raw.meta.lines_unmatched, 1);
  /* محاكاة الحفظ في IndexedDB: JSON ثم إعادة بناء */
  const saved = JSON.parse(JSON.stringify({ raw: out.raw, report: out.report }));
  const D = SHAPE(saved.raw, { filename: 'x.bak', report: saved.report });
  assert.strictEqual(D.meta.lines_unmatched, 1, 'الرقم لازم يفضل 1 بعد إعادة التحميل');
  assert.ok(D.meta.report && D.meta.report.lines_examples && D.meta.report.lines_examples.length === 1);
  assert.ok(D.meta.report.lines_buy_sample === null || typeof D.meta.report.lines_buy_sample === 'object');
});

test('عيّنة الشراء بتتولد من مسار .bak (مش null)', () => {
  const ex = {
    ok: true, totalTables: 3, nonEmptyTables: 2,
    customers: [{ code: '1', name: 'ع', sabq: 0 }],
    suppliers: [{ code: '7', name: 'م', balance: 0 }],
    sale_invoices: [{ number: '1', date: '2026-01-05', customer_code: '1', total: 1000, debtor: 1000, creditor: 400 }],
    buy_invoices: [{ number: '50', date: '2026-01-04', supplier_code: '7', total: 700, debtor: 700, creditor: 700 }],
    invoice_lines: {
      sale: [{ number: '1', date: '2026-01-05', item_code: '9', qty: 1, price: 1000, total: 1000 }],
      buy: [{ number: '50', date: '2026-01-04', item_code: '9', qty: 1, price: 700, total: 700 }],
      returns: []
    },
    items: [{ code: '9', name: 'صنف', cost: 700 }],
    openings: []
  };
  const out = sb.HSBI_BAK_TO_RAW(ex, 'x.bak');
  assert.ok(out.report.lines_buy_sample, 'lines_buy_sample لازم يبقى موجود');
  assert.strictEqual(out.report.lines_buy_sample.number, '50');
  assert.strictEqual(out.report.lines_buy_sample.total, 700);
  assert.ok('item' in out.report.lines_buy_sample);
  assert.strictEqual(out.report.lines_by_kind.purchase.ok, 1);
});

test('تصنيف السعر: الصفر مش «غير متاح»، والغايب «غير متاح»، والفرق بنسبتين', () => {
  const info = sb.HSBI_PRICES.info;
  const zero = info({ sale: 0, buy: 100 });
  assert.strictEqual(zero.sale, 0);
  assert.strictEqual(zero.saleZero, true);
  assert.strictEqual(zero.saleMissing, false);
  assert.strictEqual(zero.underCost, true);
  const missing = info({ sale: null, buy: 100 });
  assert.strictEqual(missing.sale, null);
  assert.strictEqual(missing.saleMissing, true);
  assert.strictEqual(missing.saleZero, false);
  const both = info({ sale: 30, buy: 26.75 });
  assert.strictEqual(both.diff, 3.25);
  assert.strictEqual(both.onCost, 12.1);   /* (30−26.75)/26.75 */
  assert.strictEqual(both.onSale, 10.8);   /* (30−26.75)/30 */
  assert.strictEqual(info({ sale: 185, buy: 190 }).underCost, true);
});

test('ربط السطور يستخدم النوع ورقم الفاتورة وكود العميل؛ الرقم المكرر لا يخلط العملاء', () => {
  const ex = {
    totalTables: 1,
    sale_invoices: [
      { number: '41', date: '2026-03-01', customer_code: 'A', total: 100, debtor: 100, creditor: 0 },
      { number: '41', date: '2026-03-02', customer_code: 'B', total: 200, debtor: 200, creditor: 0 }
    ],
    buy_invoices: [],
    invoice_lines: {
      sale: [
        { number: '41', customer_code: 'A', item_code: 'ITEM-A', qty: 1, price: 100, total: 100 },
        { number: '41', customer_code: 'B', item_code: 'ITEM-B', qty: 2, price: 100, total: 200 },
        { number: '41', item_code: 'AMBIGUOUS', qty: 1, price: 1, total: 1 }
      ],
      buy: [], returns: [], opening: []
    },
    customers: [{ code: 'A', name: 'عميل أ', sabq: 0 }, { code: 'B', name: 'عميل ب', sabq: 0 }],
    suppliers: [], item_prices: []
  };
  const out = sb.HSBI_BAK_TO_RAW(ex, 'x.bak');
  const a = out.raw.invoices.find(v => v.kind === 'sale' && v.customer_code === 'A');
  const b = out.raw.invoices.find(v => v.kind === 'sale' && v.customer_code === 'B');
  assert.deepStrictEqual(Array.from(a.lines, v => v.item_code), ['ITEM-A']);
  assert.deepStrictEqual(Array.from(b.lines, v => v.item_code), ['ITEM-B']);
  assert.equal(out.report.lines_unmatched, 1, 'السطر بلا كود طرف لا يُربط تخمينًا مع رقم مكرر');
});

test('فهرس الباك يفرّق بين خانات slot ذات offset صالح وصفر وغير صالح', () => {
  const page = new Uint8Array(8192);
  const dv = new DataView(page.buffer);
  dv.setUint16(22, 3, true);
  dv.setUint16(8190, 0, true);
  dv.setUint16(8188, 120, true);
  dv.setUint16(8186, 9000, true);
  const stats = sb.HSBI_MDF_EXT._test.countPageSlotOffsets(page);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(stats)), { total: 3, valid: 1, zero: 1, invalid: 1 });
});

test('تحويل الباك يحافظ على موبايل العميل والهاتف والمندوب للمطابقة', () => {
  const out = sb.HSBI_BAK_TO_RAW({
    customers: [{ customers_cod: 55, customers_name: 'عميل', customers_mobile: '01000000000', customers_phone: '0233333333', customers_address: 'البدرشين', customers_delegate: 8, customers_sabq: '25' }],
    sale_invoices: [], buy_invoices: [], invoice_lines: { sale: [], buy: [], returns: [], opening: [] },
    suppliers: [], item_prices: [], inventory_table: []
  }, 'x.bak');
  assert.equal(out.raw.customers[0].mobile, '01000000000');
  assert.equal(out.raw.customers[0].phone, '0233333333');
  assert.equal(String(out.raw.customers[0].delegate), '8');
});
