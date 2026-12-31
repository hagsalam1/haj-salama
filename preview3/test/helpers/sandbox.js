/* v265 — بيئة اختبار مشتركة: بتحمّل ملفات المنصة جوه sandbox من غير متصفح.
   كل اختبار بيعمل بيئته لوحده عشان مفيش حالة بتتسرّب بين الاختبارات. */
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');

function elStub() {
  return {
    style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    children: [], appendChild(c) { return c; }, insertBefore(c) { return c; }, removeChild() {},
    setAttribute() {}, getAttribute() { return null; }, addEventListener() {}, removeEventListener() {},
    querySelector() { return null; }, querySelectorAll() { return []; }, focus() {}, click() {}, remove() {},
    innerHTML: '', textContent: '', value: '', hidden: false, parentNode: null, files: null
  };
}

/* تحميل مكتبة من vendor بنفس طريقة الصفحة (سكربت بيتحط في head). */
function loadVendorScript(sb, src) {
  const rel = String(src).replace(/^\.?\//, '');
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) return false;
  vm.runInContext(fs.readFileSync(file, 'utf8'), sb, { filename: rel });
  return true;
}

function makeSandbox(opts) {
  opts = opts || {};
  const store = {};
  const sb = {
    console, Date, Math, JSON, Promise, Object, Array, String, Number, Boolean,
    Set, Map, RegExp, Error, isFinite, isNaN, parseInt, parseFloat,
    encodeURIComponent, decodeURIComponent, TextEncoder, TextDecoder,
    atob: (b) => Buffer.from(b, 'base64').toString('binary'),
    btoa: (b) => Buffer.from(b, 'binary').toString('base64'),
    Blob: function (parts) { this.parts = parts || []; this.size = (this.parts[0] && this.parts[0].length) || 0; },
    File: function (parts, name) { this.name = name || ''; this.parts = parts || []; },
    URL: { createObjectURL() { return 'blob:x'; }, revokeObjectURL() {} },
    /* مؤقتات حقيقية بس من غير ما تمسك العملية: المنصة بتعمل setTimeout(60000) عند الفتح،
       من غير unref الاختبارات كانت بتستنى دقيقة كاملة بعد ما تخلص. */
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t; },
    clearTimeout, setInterval: (fn, ms) => { const t = setInterval(fn, ms); if (t.unref) t.unref(); return t; }, clearInterval, queueMicrotask,
    requestAnimationFrame(fn) { return setTimeout(fn, 0); },
    fetch() { return Promise.reject(new Error('offline')); },
    localStorage: {
      getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem(k, v) { store[k] = String(v); },
      removeItem(k) { delete store[k]; }
    },
    indexedDB: null,
    navigator: { userAgent: 'node', onLine: true, storage: null },
    location: { href: 'http://localhost/', hostname: 'localhost', search: '', hash: '' },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    CustomEvent: function (n) { this.type = n; },
    Event: function (n) { this.type = n; }
  };
  const head = {
    appendChild(el) {
      if (el && typeof el.src === 'string' && el.src) {
        try { loadVendorScript(sb, el.src); } catch (e) { /* مكتبة مش موجودة */ }
        if (typeof el.onload === 'function') setTimeout(() => { try { el.onload(); } catch (e) {} }, 0);
      }
      return el;
    }
  };
  sb.document = {
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement() { return elStub(); },
    addEventListener() {},
    body: elStub(), documentElement: elStub(), head,
    readyState: 'complete', visibilityState: 'visible', title: ''
  };
  sb.window = sb; sb.self = sb; sb.globalThis = sb;
  vm.createContext(sb);
  const files = opts.files || ['core.js', 'bak-engine.js', 'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hs-tools.js', 'hsx-provider.js', 'hsx7.js', 'hsx-print.js', 'hsx-diag.js', 'hs-units.js', 'hsai-v169-fixes.js'];
  for (const f of files) {
    const file = path.join(ROOT, f);
    vm.runInContext(fs.readFileSync(file, 'utf8'), sb, { filename: f });
  }
  try { if (sb.HSX_PRINT && sb.HSX_PRINT.init && sb.HSX_PRINT_BAG) sb.HSX_PRINT.init(sb.HSX_PRINT_BAG()); } catch (ePR) { }
  try { if (sb.HSX_DIAG && sb.HSX_DIAG.init && sb.HSX_DIAG_BAG) sb.HSX_DIAG.init(sb.HSX_DIAG_BAG()); } catch (eDG) { }
  return sb;
}

/* بيانات اختبار: كل الأسماء والأرقام وهمية ومقصودة للحساب بس. */
function rawData(over) {
  const base = {
    meta: { source: 'test.bak', period_from: '2026-01-01', period_to: '2026-06-30' },
    customers: [{ code: '1', name: 'عميل أ' }, { code: '2', name: 'عميل ب' }],
    openings: [{ customer_code: '1', amount: 1000 }],
    invoices: [
      { kind: 'sale', number: '100', customer_code: '1', date: '2026-02-01', total: 5000, discount: 0, debtor: 5000, creditor: 2000, lines: [{ item_code: '9', qty: 2, price: 2500, total: 5000, unit: 'كرتونه' }] },
      { kind: 'saleback', number: '200', customer_code: '1', date: '2026-02-05', total: 400, discount: 0, debtor: 0, creditor: 400, lines: [] },
      { kind: 'sale', number: '101', customer_code: '2', date: '2026-02-06', total: 700, discount: 0, debtor: 700, creditor: 0, lines: [] },
      { kind: 'purchase', number: '500', supplier_code: '7', date: '2026-01-20', total: 3000, discount: 0, debtor: 3000, creditor: 0, lines: [{ item_code: '9', qty: 10, price: 300, total: 3000, unit: 'كرتونه' }] },
      { kind: 'purchaseback', number: '501', supplier_code: '7', date: '2026-01-25', total: 300, discount: 0, debtor: 0, creditor: 300, lines: [] }
    ],
    payments: [{ voucher_no: 'p1', customer_code: '1', date: '2026-02-01', amount: 2000, source: 'invoice_creditor', invoice_number: '100' }],
    suppliers: [{ code: '7', name: 'مورد أ', balance: 3000 }],
    items: [{ code: '9', name: 'صنف أ', cost: 300, price: 2500 }],
    ext: {
      item_prices: [{ code: '9', name: 'صنف أ', unit1: 'قطعه', unit2: 'كرتونه', pack: 40, buy_piece: 75, sell_piece: 100, sell_carton: 4000, buy_carton: 3000 }],
      invoice_lines: {
        sale: [{ item_code: '9', qty: 2, unit: 'كرتونه', price: 2500, total: 5000, date: '2026-02-01', number: '100', customer_code: '1' }],
        buy: [{ item_code: '9', qty: 10, unit: 'كرتونه', price: 300, total: 3000, date: '2026-01-20', number: '500' }],
        returns: [], opening: []
      },
      employees: [{ id: 'E1', name: 'مندوب أ' }]
    }
  };
  if (!over) return base;
  return Object.assign({}, base, over);
}

/* يبني نسخة جاهزة جوه البيئة ويحمّلها كأنها ملف محلي. */
function loadData(sb, raw) {
  const D = sb.HSBI_DATASET.shape(raw, { filename: (raw.meta && raw.meta.source) || 'test.bak' });
  sb.HSBI_USE_DATA(D, 'local-file');
  return D;
}

module.exports = { ROOT, makeSandbox, rawData, loadData, elStub };
