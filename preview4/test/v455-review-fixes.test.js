/* v455 — إصلاحات المراجع (R1 · R2 · R3 · R4).
   R1: الحزمة المرفوعة بتتبني من **الأصل** مش من المصفوفات بعد الاستبعاد.
   R2: ملخص الـmanifest ما يتعرضش لو استبعادات الجهاز مختلفة عن استبعادات الرافع.
   R3: رقم صيغة الحساب واحد (CALC_VERSION = SUM_FORMULA_V) والتقريب دالة واحدة.
   R4: أي رقم جاي من الباك بيبان جنبه «من الباك». */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const FILES = ['calc.js', 'core.js', 'bak-engine.js', 'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hs-tools.js', 'hsx-provider.js', 'hsx7.js', 'hs-units.js', 'hsai-v169-fixes.js'];

const BUY = [
  { number: '420', supplier_code: '40', date: '2026-01-14', creditor: 6325, debtor: 0, total: 6325, statement: 'فاتورة شراء رقم 420' },
  { number: '454', supplier_code: '40', date: '2026-01-23', creditor: 9225, debtor: 0, total: 9225, statement: 'فاتورة شراء رقم 454' },
  { number: '817', supplier_code: '40', date: '2026-06-01', creditor: 20250, debtor: 0, total: 20250, statement: 'فاتورة شراء رقم 817' }
];

function envWithExclusions() {
  const sb = makeSandbox({ files: FILES });
  const raw = rawData({
    suppliers: [{ code: '40', name: 'مورد أول' }],
    ext: Object.assign({}, rawData().ext, {
      suppliers: [{ code: '40', name: 'مورد أول', opening: 0, openingKnown: true }],
      buy_invoices: BUY
    })
  });
  loadData(sb, raw);
  /* استبعاد مستند شراء واحد — الجهاز بقى «عليه استبعادات». */
  sb.HSX_PURCH_EXCL.save({
    at: '2026-01-02T00:00:00.000Z', seed: false, seedVer: 4,
    purchases: [{ number: '454', code: '40', date: '2026-01-23', amount: 9225, reason: 'اختبار' }],
    sales: []
  });
  sb.__HSX_CACHE = null;
  try { sb.HSX._force(); } catch (e) { }
  return sb;
}

test('R1: الحزمة المرفوعة فيها كل مستندات الشراء الأصلية مش بعد الاستبعاد', () => {
  const sb = envWithExclusions();
  const packed = sb.HSX._packBak();
  assert.ok(packed && packed.ext, 'الحزمة اتبنت');
  assert.equal(packed.ext.buy_invoices.length, BUY.length,
    'الاستبعاد خاص بالجهاز — المرفوع لازم يكون الأصل (3 مستندات)');
  const nums = packed.ext.buy_invoices.map((x) => String(x.number)).sort();
  assert.deepEqual(nums, ['420', '454', '817']);
});

test('R1: الحزمة المرفوعة فيها كل العملاء الأصليين رغم استبعاد عميل', () => {
  const sb = envWithExclusions();
  const before = (sb.HSBI_GET_DATA().customers || []).length;
  sb.HSX._custExcl.set(['1']);
  sb.__HSX_CACHE = null;
  try { sb.HSX._force(); } catch (e) { }
  const afterExcl = (sb.HSBI_GET_DATA().customers || []).length;
  assert.ok(afterExcl < before, 'الاستبعاد بيقلل صفوف الشاشة');
  const packed = sb.HSX._packBak();
  assert.equal(packed.customers.length, before, 'المرفوع فيه العملاء الأصليين كلهم');
});

test('R1: مفيش مسح للمفاتيح الأصلية (__exclOrig/__deadOrig) في المرفوع', () => {
  const sb = envWithExclusions();
  const d = sb.HSBI_GET_DATA();
  assert.ok(d.__exclOrig && Array.isArray(d.__exclOrig.buy), 'الأصل محفوظ في الذاكرة');
  const packed = sb.HSX._packBak();
  /* الحزمة بتتبني من الأصل — مش بتاخد المفاتيح الداخلية ولا بتمسح الأصل من الذاكرة. */
  assert.equal(packed.__exclOrig, undefined);
  assert.equal(packed.__deadOrig, undefined);
  assert.ok(d.__exclOrig && Array.isArray(d.__exclOrig.buy), 'الأصل لسه في الذاكرة بعد بناء الحزمة');
});

test('R2: بصمة الاستبعادات بتتغير لما استبعاد المستندات يتغير', () => {
  const sb = makeSandbox({ files: FILES });
  loadData(sb, rawData());
  const a = sb.HSX._localExcl().sig;
  sb.HSX._exclDocs.save([{ kind: 'buy', code: '40', number: '420' }]);
  const b = sb.HSX._localExcl().sig;
  assert.notEqual(a, b, 'استبعاد مستند لازم يغيّر بصمة الاستبعادات');
  assert.equal(sb.HSX._localExcl().any, true);
});

test('R2: ملخص الـmanifest بيترفض لو استبعادات الجهاز مختلفة', () => {
  const sb = makeSandbox({ files: FILES });
  loadData(sb, rawData());
  const man = {
    calcVersion: 3,
    summary: {
      totals: { sales: 999, paidInvoices: 1 }, custTotals: { net: 5, count: 2 },
      first: { salesTotal: 999, receiptsTotal: 1, custClosing: 5 },
      exclSig: 'استبعادات-مختلفة'
    }
  };
  assert.equal(sb.HSX._applyManifest(man), false, 'الملخص مرفوض');
  assert.equal(sb.HSX._firstTotals(), null, 'مفيش أرقام أول شاشة من ملخص مش بتاعنا');
});

test('R2: ملخص الـmanifest بيتقبل لو البصمة هي هي', () => {
  const sb = makeSandbox({ files: FILES });
  loadData(sb, rawData());
  const sig = sb.HSX._localExcl().sig;
  const man = {
    calcVersion: 3,
    summary: {
      totals: { sales: 5000, paidInvoices: 2000 }, custTotals: { net: 3000, count: 2 },
      first: { salesTotal: 5000, receiptsTotal: 2000, custClosing: 3000 },
      exclSig: sig
    }
  };
  assert.equal(sb.HSX._applyManifest(man), true, 'نفس البصمة → مقبول');
  const ft = sb.HSX._firstTotals();
  assert.ok(ft && ft.fromManifest, 'أرقام أول شاشة جاهزة');
  assert.equal(ft.salesTotal, 5000);
  assert.equal(ft.receiptsTotal, 2000);
  assert.equal(ft.custTotals.closing, 3000);
});

test('R2: تغيير الاستبعاد بعد قبول الملخص بيسقطه', () => {
  const sb = makeSandbox({ files: FILES });
  loadData(sb, rawData());
  const sig = sb.HSX._localExcl().sig;
  sb.HSX._applyManifest({
    calcVersion: 3,
    summary: { totals: { sales: 1 }, custTotals: { net: 1 }, first: { salesTotal: 1, receiptsTotal: 1, custClosing: 1 }, exclSig: sig }
  });
  assert.ok(sb.HSX._firstTotals());
  sb.HSX._exclDocs.save([{ kind: 'buy', code: '40', number: '817' }]);
  assert.equal(sb.HSX._firstTotals(), null, 'بعد تغيير الاستبعاد الأرقام مش أرقامنا');
});

test('R3: رقم صيغة الحساب واحد في calc.js وفي المحرك', () => {
  const sb = makeSandbox({ files: FILES });
  assert.equal(sb.HSX_FORMULA_V, sb.HSX_CALC.CALC_VERSION, 'CALC_VERSION = HSX_FORMULA_V');
  assert.equal(sb.HSX_FORMULA_V, 3);
  assert.equal(typeof sb.HSX_ROUND2, 'function');
  assert.equal(sb.HSX_ROUND2(1.234), 1.23);
  assert.equal(sb.HSX_ROUND2(1.235), 1.24);
  assert.equal(sb.HSX_ROUND2('٥.٥٥٥'), 0, 'مش رقم إنجليزي → صفر زي باقي الكود');
});

test('R4: علامة «من الباك» بتظهر لما مفيش ملف وبتختفي لما الملف مرفوع', () => {
  const sb = makeSandbox({ files: FILES });
  loadData(sb, rawData());
  assert.match(sb.HSX._srcBadgeText('sales'), /من الباك/);
  assert.match(sb.HSX._srcBadge('sales'), /src-bak/);
  sb.HSX._srcSet('sales', [{ number: '100', date: '2026-02-01', total: 5000 }]);
  /* v671 (أمر المالك 31/12): لما الملف مرفوع، البادج بيقول مصدره صريح —
     «من ملف المبيعات — رفعة …» بدل ما يسكت، ومش «من الباك». */
  assert.equal(sb.HSX._srcBadgeText('sales'), '');
  assert.match(sb.HSX._srcBadge('sales'), /من ملف المبيعات/);
  assert.doesNotMatch(sb.HSX._srcBadge('sales'), /من الباك/);
});

test('R1: الحزمة المرفوعة فعليًا (zip) إصدارها 2 وفيها الأصل', async () => {
  const sb = envWithExclusions();
  const blob = await sb.HSX._pack();
  const u8 = blob.parts[0];
  assert.ok(u8 && u8.length, 'الحزمة اتبنت');
  /* فك الضغط بنفس المكتبة اللي الصفحة بتستخدمها (vendor/fflate) */
  const fflate = sb.fflate;
  assert.ok(fflate && fflate.unzipSync, 'fflate اتحمّلت في البيئة');
  const files = fflate.unzipSync(new Uint8Array(u8));
  const payload = JSON.parse(fflate.strFromU8(files['sources.json']));
  assert.equal(payload.v, 2, 'payload.v = 2');
  assert.equal(payload.bak.ext.buy_invoices.length, BUY.length, 'مستندات الشراء الأصلية كلها في المرفوع');
  assert.equal(payload.bak.__exclOrig, undefined, 'مفيش مفاتيح داخلية في المرفوع');
});

test('v457: الملخص بياخد أرقام مجمّعة بس — مفيش مصفوفات صفوف في الميتا', () => {
  /* جهاز من غير بيانات: `_totals()` بترجع ملخص الـmanifest زي أول فتح على جهاز جديد. */
  const sb = makeSandbox({ files: FILES });
  const sig = sb.HSX._localExcl().sig;
  const rows = Array.from({ length: 500 }, (_, i) => ({ number: String(i), total: 10 }));
  const man = {
    calcVersion: 3,
    summary: {
      totals: { sales: 5000, payments: 2000, salesRows: rows, link: { a: 1 } },
      custTotals: { closing: 3000, net: 3000, customers: rows },
      first: { salesTotal: 5000, receiptsTotal: 2000, custClosing: 3000 },
      exclSig: sig
    }
  };
  assert.equal(sb.HSX._applyManifest(man), true);
  const t = sb.HSX._totals() || {};
  assert.equal(t.sales, 5000);
  assert.equal(t.salesRows, undefined, 'salesRows ماتخزنتش');
  assert.equal(t.link, undefined, 'الكائنات ماتخزنتش');
  const c = sb.HSX._custTotals() || {};
  assert.equal(c.customers, undefined, 'مصفوفة العملاء ماتخزنتش');
  const size = JSON.stringify({ totals: t, custTotals: c }).length;
  assert.ok(size < 2000, 'الملخص المحفوظ صغير: ' + size);
});

test('v459: المرآة الصغيرة بس — مرآة قديمة كبيرة بتتمسح وما تتقراش', () => {
  const sb = makeSandbox({ files: FILES });
  const KEY = 'hsx.sum.mirror.v1';
  /* مرآة قديمة شايلة صفوف (زي اللي اتلقت على جهاز صاحب المنصة: 653,770 حرف) */
  const big = { fv: 3, version: '1:2', exclVersion: '', totals: { sales: 1, salesRows: Array.from({ length: 9000 }, (_, i) => ({ n: i, t: 'x'.repeat(20) })) } };
  const txt = JSON.stringify(big);
  assert.ok(txt.length > 5000, 'المرآة القديمة كبيرة: ' + txt.length);
  sb.localStorage.setItem(KEY, txt);
  assert.equal(sb.HSX._sumMirror(), null, 'مرآة أكبر من السقف ما تتقراش');
  assert.equal(sb.localStorage.getItem(KEY), null, 'واتمسحت من التخزين');
});
