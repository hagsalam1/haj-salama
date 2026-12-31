/* v643 (بلاغ المالك 31/12): أربع تسميات/أعمدة كانت بتوهم بأرقام غلط —
   الشغل هنا عرض وتسمية بس، مفيش أي رقم محسوب اتغيّر. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const APP = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

function extractFn(src, name) {
  const start = src.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'الدالة ' + name + ' موجودة');
  let i = src.indexOf('{', start), depth = 0;
  for (let k = i; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') { depth--; if (depth === 0) return src.slice(start, k + 1); }
  }
  throw new Error('جسم غير متوازن: ' + name);
}
const money = (v) => (v == null || !isFinite(Number(v)) ? 'غير متاح' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
function load(name) {
  const body = extractFn(APP, name);
  return new Function('money', body + '\nreturn ' + name + ';')(money);
}

test('v643: سطر المورد بيقفل على الرصيد (أول المدة + مشتريات − مرتجعات − مدفوع)', () => {
  const line = load('supplierReconLine');
  const sup = { openingUsed: 5000, purchases: 20000, returns: 1500, paid: 12000, exclAdjust: 0, balance: 11500 };
  const out = line(sup);
  assert.ok(/الحساب مقفول/.test(out), 'الحساب مقفول: ' + out);
  assert.ok(!/فرق/.test(out));
});

test('v643: لو فيه فرق بيظهر صريح مش مستخبي', () => {
  const line = load('supplierReconLine');
  const sup = { openingUsed: 0, purchases: 20000, returns: 0, paid: 12000, exclAdjust: 0, balance: 9000 };
  const out = line(sup);
  assert.ok(/فرق في الحساب/.test(out), 'الفرق ظاهر: ' + out);
  assert.ok(/1,000\.00/.test(out), 'قيمة الفرق صحيحة');
});

test('v643: مورد بدون أول مدة — الحساب مش مقفول ومش بيدّعي رقم', () => {
  const line = load('supplierReconLine');
  assert.ok(/الحساب مش مقفول/.test(line({ noOpening: true, purchases: 100, paid: 100, balance: 0 })));
});

test('v643: المديونيات — عليهم ولهم والصافي', () => {
  const parts = load('debtsParts');
  const p = parts({ known: 422, positive: 3202928.30, net: 3196771.30 });
  assert.equal(p.on, 3202928.30);
  assert.equal(p.net, 3196771.30);
  assert.equal(p.forThem, 6157, 'لهم = الفرق بين عليهم والصافي');
  assert.equal(parts({ known: 0 }), null, 'من غير بيانات مفيش أرقام');
});

test('v643: قيمة المخزون — موجب وسالب وصافي', () => {
  const parts = load('inventoryValueParts');
  const p = parts({ positiveValue: 138299082, negativeValue: -324249.75, negativeItems: 12 });
  assert.equal(p.pos, 138299082);
  assert.equal(p.neg, -324249.75);
  assert.equal(p.net, 137974832.25, 'الصافي = موجب + سالب');
  assert.equal(p.negItems, 12);
  assert.equal(parts(null), null);
});

test('v643: التسميات اتغيرت في الشاشات', () => {
  assert.ok(/تحصيل داخل الفواتير/.test(APP), 'التحصيل اتسمّى باسمه');
  assert.ok(/سداد نقدي/.test(APP), 'السداد النقدي ظاهر كرقم منفصل');
  assert.ok(/supplierReconLine\(x\)/.test(APP), 'سطر المورد بيستخدم دالة التحقق');
  assert.ok(/debtsParts\(s\.custTotals\)/.test(APP), 'المديونيات بتعرض عليهم/لهم');
  assert.ok(/inventoryValueParts\(/.test(APP), 'المخزون بيعرض موجب/سالب/صافي');
  assert.ok(!/صافي المديونيات' \+ srcB\('debts'\) \+ '<\/span><b>' \+ \(\(s\.custTotals && s\.custTotals\.known > 0\) \? \(money\(s\.custTotals\.closing\)/.test(APP), 'مبقاش بيعرض closing تحت اسم صافي');
});
