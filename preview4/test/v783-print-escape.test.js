/* v783 — التهريب في أوراق الطباعة: أي اسم فيه & أو < أو > أو " أو ' لازم يطلع نص
   مش ماك-أب. الاختبار بيحمّل hsx-print.js بحقن api بسيط ويبني كشف حساب باسم فيه
   الرموز دي، وبيتأكد إن الناتج فيه &amp; و&lt; وإن الاسم الخام مش موجود. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'hsx-print.js'), 'utf8');

function loadPrint() {
  const win = {};
  const ctx = { window: win, console, Date, Math, Number, String, Array, Object, JSON };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  const P = win.HSX_PRINT;
  assert.ok(P && typeof P.init === 'function', 'HSX_PRINT موجود');
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  P.init({
    esc: esc,
    money: (n) => (Number(n) || 0).toFixed(2),
    num: (n) => (n == null || n === '' || isNaN(Number(n)) ? null : Number(n)),
    logoUrl: () => 'logo.png',
    companyName: () => 'الحاج سلامة',
    tfqWords: () => 'فقط',
    docKind: () => ({ isBuy: false, isRet: false, badge: 'فاتورة' }),
    supplierRow: () => null,
    customerRow: () => null,
    packFromName: () => null
  });
  return P;
}

test('v783: اسم عميل فيه & بيطلع نص مش ماك-أب', () => {
  const P = loadPrint();
  const res = P.statementPrintHtml({ rows: [], name: 'شركة أ&ب', code: '8', label: 'العميل', period: 'كل الفترة', closing: 0, isSup: false });
  const html = (res && res.html) || '';
  assert.ok(html.length > 200, 'الناتج مش فاضي');
  assert.ok(html.indexOf('&amp;') >= 0, 'الـ& اتهرّب');
  assert.equal(html.indexOf('أ&ب'), -1, 'الاسم الخام مش موجود');
});

test('v783: اسم عميل فيه <script> بيطلع نص مش ماك-أب', () => {
  const P = loadPrint();
  const res = P.statementPrintHtml({ rows: [], name: '<script>alert(1)</script>', code: '9', label: 'العميل', period: 'كل الفترة', closing: 0, isSup: false });
  const html = (res && res.html) || '';
  assert.ok(html.indexOf('&lt;script&gt;') >= 0, 'الوسم اتهرّب');
  assert.equal(html.indexOf('<script>'), -1, 'مفيش وسم خام');
});
