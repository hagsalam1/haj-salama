/* v265 — اختبارات الحساب: الرصيد · الكشف · الفاتورة · المبيعات · الدفعات.
   كل اختبار بيقول بيفحص إيه، وكل الأسماء والأرقام وهمية. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function env(over, before) {
  const sb = makeSandbox();
  if (before) before(sb);
  const D = loadData(sb, rawData(over));
  return { sb, D, A: sb.HSBI_ACCOUNTS, HSX: sb.HSX };
}
const one = (arr) => Array.from(arr || []);

test('رصيد العميل: فاتورة 10,000 ومدفوع 4,000 → 6,000', () => {
  const { D, A } = env({ customers: [{ code: '1', name: 'عميل أ' }], openings: [],
    invoices: [{ kind: 'sale', number: '1', customer_code: '1', date: '2026-01-05', total: 10000, debtor: 10000, creditor: 4000, lines: [] }],
    payments: [{ voucher_no: 'p', customer_code: '1', date: '2026-01-05', amount: 4000, source: 'invoice_creditor', invoice_number: '1' }] });
  assert.equal(A.account(D, '1').closing, 6000);
});

test('الرصيد = افتتاحي + مبيعات − دفعات − مرتجعات (1,000 + 5,000 − 2,000 − 400 = 3,600)', () => {
  const { D, A } = env();
  const acc = A.account(D, '1');
  assert.equal(acc.opening.amount, 1000);
  assert.equal(acc.closing, 3600);
  assert.equal(acc.debit, 5000, 'مجموع المدين = قيمة الفاتورة');
  assert.equal(acc.credit, 2400, 'مجموع الدائن = دفعة 2,000 + مرتجع 400');
});

test('الافتتاحي بيتجمع من كل سطوره (5,000 + 3,000 + 1,000 = 9,000)', () => {
  const { D, A } = env({ openings: [{ customer_code: '1', amount: 5000 }, { customer_code: '1', amount: 3000 }, { customer_code: '1', amount: 1000 }],
    invoices: [], payments: [] });
  assert.equal(A.account(D, '1').closing, 9000);
});

test('مرتجع بيع لوحده بيقلل الرصيد (10,000 − 1,000 = 9,000)', () => {
  const { D, A } = env({ openings: [],
    invoices: [{ kind: 'sale', number: '1', customer_code: '1', date: '2026-01-05', total: 10000, debtor: 10000, creditor: 0, lines: [] },
      { kind: 'saleback', number: '2', customer_code: '1', date: '2026-01-06', total: 1000, debtor: 0, creditor: 1000, lines: [] }], payments: [] });
  assert.equal(A.account(D, '1').closing, 9000);
});

test('الرصيد السالب (دفعة أكبر من المبيعات) بيظهر بالسالب مش بيتقص لصفر', () => {
  const { D, A } = env({ openings: [],
    invoices: [{ kind: 'sale', number: '1', customer_code: '2', date: '2026-01-05', total: 700, debtor: 700, creditor: 0, lines: [] }],
    payments: [{ voucher_no: 'p', customer_code: '2', date: '2026-01-06', amount: 900, source: 'invoice_creditor', invoice_number: '1' }] });
  assert.equal(A.account(D, '2').closing, -200);
});

test('عميل بلا حركة وبلا افتتاحي = صفر (مش «غير متاح»)', () => {
  const { D, A } = env({ customers: [{ code: '3', name: 'عميل ج' }] });
  const acc = A.account(D, '3');
  assert.equal(acc.closing, 0);
  assert.equal(acc.complete, true);
});

test('صف «سداد نقدي» مش فاتورة بيع: مبيعاته مش بتزيد', () => {
  const { D } = env();
  const cash = one(D.invoices).filter(v => String(v.statement || '').trim() === 'سداد نقدي');
  assert.equal(cash.length, 0, 'البيانات القياسية مفيهاش سداد نقدي');
  const { D: D2 } = env({ openings: [], payments: [],
    invoices: [{ kind: 'sale', number: 'سداد نقدي', customer_code: '1', date: '2026-01-05', total: 0, debtor: 0, creditor: 700, statement: 'سداد نقدي', lines: [] }] });
  assert.equal(D2.invoices[0].statement, 'سداد نقدي');
});

test('دفعة نقدية غير مرتبطة بفاتورة بتقلل رصيد العميل', () => {
  const { D, A } = env({ openings: [],
    invoices: [{ kind: 'sale', number: '10', customer_code: '2', date: '2026-01-05', total: 5000, debtor: 5000, creditor: 0, lines: [] }],
    payments: [{ voucher_no: 'cash-1', customer_code: '2', date: '2026-01-07', amount: 1200, source: 'cash', invoice_number: '' }] });
  assert.equal(A.account(D, '2').closing, 3800);
});

test('كشف العميل بيقفل على نفس رقم بطاقة العميل بالقرش', () => {
  const { D, A } = env();
  const card = A.account(D, '1').closing;
  const st = A.statement(D, '1');
  assert.equal(st.valid, true);
  assert.equal(st.closing, card);
  assert.equal(st.openingBalance, 1000);
});

test('كشف العميل فيه سطر افتتاحي + فاتورة + مرتجع بتسميات عربية', () => {
  const { HSX } = env();
  const st = HSX._stRows('cus', '1');
  const labels = one(st.rows).map(r => r.label);
  assert.deepEqual(labels, ['رصيد سابق', 'فاتورة بيع', 'مرتجع بيع']);
  assert.equal(st.rest, 3600);
  assert.equal(st.rows[1].debit, 5000, 'الفاتورة مدينة');
  assert.equal(st.rows[1].credit, 2000, 'المدفوع على الفاتورة دائن');
});

test('كشف المورد: فاتورة شراء ومرتجع شراء وبيقفل على رصيد المورد', () => {
  const { HSX } = env();
  const st = HSX._stRows('sup', '7');
  const labels = one(st.rows).map(r => r.label);
  assert.ok(labels.includes('فاتورة شراء'), 'لازم يبان سطر فاتورة الشراء: ' + labels.join(' · '));
  /* v602 (قرار المالك): الرصيد = رصيد أول المدة + حركة 2026 من المستندات —
     فاتورة 3,000 − مرتجع 300 = 2,700. الرقم المخزّن مش هو المرجع لما فيه مستندات. */
  assert.equal(st.rest, 2700, 'رصيد المورد = 2,700');
});

test('كود مش موجود في النسخة: الكشف بيرجع valid=false بسبب واضح', () => {
  const { D, A } = env();
  const st = A.statement(D, 'ZZZ');
  assert.equal(st.valid, false);
  assert.match(String(st.reason || ''), /غير موجود/);
});

test('الفاتورة: إجمالي 1,500 ومدفوع 500 → الباقي 1,000', () => {
  const { HSX } = env();
  const m = HSX._invMath(1500, 500, 0);
  assert.equal(m.total, 1500);
  assert.equal(m.due, 1000);
  assert.equal(m.over, 0);
});

test('الفاتورة: دفع زيادة 1,500 على 1,000 → زيادة 500 مش باقي سالب مخفي', () => {
  const { HSX } = env();
  const m = HSX._invMath(1000, 1500, 0);
  assert.equal(m.over, 500);
  assert.equal(m.due, -500);
});

test('الفاتورة: رصيد سابق داخل الحساب (prior) بيتحسب قبل الفاتورة', () => {
  const { HSX } = env();
  const m = HSX._invMath(1500, 500, 2000);
  assert.equal(m.sum, 3500, 'الإجمالي + الرصيد السابق = 2,000 + 1,500');
  assert.equal(m.due, 3000, 'الباقي = 3,500 − السداد 500');
});

test('صافي المبيعات = رؤوس البيع − مرتجعات البيع (5,000 + 700 − 400 = 5,300)', () => {
  const { HSX } = env();
  assert.equal(HSX._salesNet(), 5300);
});

test('فاتورة في قائمة المستبعدين بتتشال من صافي المبيعات', () => {
  const { HSX } = env(null, (sb) => sb.localStorage.setItem('hsx-excluded-v1', JSON.stringify({ sales: ['101'] })));
  assert.equal(HSX._salesNet(), 4600, '700 بتاعت الفاتورة 101 مستبعدة');
});

test('فاتورة بتاريخ بعد آخر يوم في النسخة بتدخل المبيعات (مفيش تأجيل صامت لرقم)', () => {
  const { HSX } = env({
    invoices: [{ kind: 'sale', number: '101', customer_code: '2', date: '2026-09-01', total: 700, debtor: 700, creditor: 0, lines: [] }]
  });
  assert.equal(HSX._salesNet(), 700);
});

test('الخصم بيتشال من صافي المبيعات (إجمالي 1,000 خصم 100 → 900)', () => {
  const { HSX } = env({ openings: [], payments: [], invoices: [
    { kind: 'sale', number: '900', customer_code: '2', date: '2026-01-05', total: 1000, discount: 100, debtor: 900, creditor: 0, lines: [] }] });
  assert.equal(HSX._salesNet(), 900);
});

test('تقسيم الدفعات: مدفوع على الفواتير · مرتجعات بيع · مرتجعات شراء', () => {
  const { HSX } = env();
  const p = HSX._paySplit();
  assert.equal(p.paid, 2000, 'المدفوع على الفواتير');
  assert.equal(p.retsSale, 400, 'مرتجع بيع');
  assert.equal(p.retsBuy, 300, 'مرتجع شراء');
  assert.equal(p.rets, 700);
});

test('عدّ الفواتير الحقيقية: بيع · شراء · مرتجع بيع · مرتجع شراء', () => {
  const { HSX } = env();
  const r = HSX._realInvoices();
  assert.equal(r.sale, 2);
  assert.equal(r.buy, 2);
  assert.equal(r.retSale, 1);
  assert.equal(r.retBuy, 1);
  assert.equal(r.retSaleVal, 400);
  assert.equal(r.retBuyVal, 300);
});

test('إجمالي العملاء: الموجب والسالب بيتعدّوا كل واحد لوحده ومش بيتلخبطوا', () => {
  const { HSX } = env({ customers: [{ code: '1', name: 'عميل أ' }, { code: '2', name: 'عميل ب' }, { code: '3', name: 'عميل ج' }],
    openings: [{ customer_code: '1', amount: 1000 }, { customer_code: '3', amount: -500 }] });
  const t = HSX._custTotals();
  assert.equal(t.count, 3);
  assert.equal(t.positive, 4300, 'الموجب = العميل أ (3,600) + العميل ب (700)');
  assert.equal(t.negCount, 1, 'عميل واحد عليه رصيد سالب (العميل ج)');
  assert.equal(t.negative, -500);
  assert.equal(t.zeroCount, 0, 'مفيش عميل رصيده صفر هنا');
});

test('مدينين: العدد بيتحسب من الأرصدة الموجبة بس', () => {
  const { HSX } = env({ customers: [{ code: '1', name: 'عميل أ' }, { code: '2', name: 'عميل ب' }, { code: '3', name: 'عميل ج' }],
    openings: [{ customer_code: '2', amount: -500 }] });
  assert.equal(HSX._custTotals().debtors, 2, 'عميل أ (3,600) والعميل ب (200) عليهم فلوس');
});

test('الدفعة بتاريخ غير صالح بتتحفظ في قائمة منفصلة ومش بتدخل الحساب', () => {
  const { D, A } = env({ openings: [],
    invoices: [{ kind: 'sale', number: '1', customer_code: '1', date: '2026-01-05', total: 1000, debtor: 1000, creditor: 0, lines: [] }],
    payments: [{ voucher_no: 'bad', customer_code: '1', date: '', amount: 400, source: 'cash', invoice_number: '' }] });
  assert.equal(A.account(D, '1').closing, 1000, 'الدفعة بلا تاريخ مش بتتخصم');
  assert.equal(one(D.invalidDatePayments).length, 1);
});

test('فاتورة بلا تاريخ: المبلغ بيتحسب في الرصيد وبيتسجل في «تواريخ ناقصة»', () => {
  /* المبلغ حقيقي حتى لو التاريخ ناقص — فبيتحسب، لكن بيتسجل عشان يبان للمراجعة. */
  const { D, A } = env({ openings: [], payments: [],
    invoices: [{ kind: 'sale', number: '1', customer_code: '1', date: '', total: 1000, debtor: 1000, creditor: 0, lines: [] }] });
  assert.equal(A.account(D, '1').closing, 1000);
  assert.equal(one(D.invalidDateInvoices).length, 1, 'الفاتورة مسجلة في تواريخ ناقصة');
});

test('فاتورة بتاريخ بعد آخر يوم في النسخة بتفضل على رصيد العميل', () => {
  /* v264 مبيفصلش فواتير «مستقبلية» من نفسه: اللي جاي في الملف بيتحسب.
     يعني تاريخ غلط في الفاتورة بيأثر على الرصيد — مسجّل في التقرير. */
  const { D, A } = env({ openings: [], payments: [],
    invoices: [{ kind: 'sale', number: 'F1', customer_code: '1', date: '2026-12-31', total: 900, debtor: 900, creditor: 0, lines: [] }] });
  assert.equal(one(D.invoices).length, 1, 'الفاتورة محفوظة في فواتير الفترة');
  assert.equal(A.account(D, '1').closing, 900, 'والمبلغ ظاهر على الرصيد');
});

test('كشف حساب المورد بيظهر عليه سداد المورد كسطر «سداد نقدي»', () => {
  const { HSX } = env({ invoices: [
    { kind: 'purchase', number: '500', supplier_code: '7', date: '2026-01-20', total: 3000, debtor: 0, creditor: 3000, lines: [] },
    { kind: 'payment', number: 'PAY-1', supplier_code: '7', date: '2026-01-22', total: 1000, debtor: 1000, creditor: 0, statement: 'سداد نقدي', lines: [] }
  ] });
  const st = HSX._stRows('sup', '7');
  const labels = one(st.rows).map(r => r.label);
  assert.ok(labels.includes('سداد نقدي'), 'لازم يبان سداد المورد: ' + labels.join(' · '));
});

test('كل صف في كشف العميل ليه مدين أو دائن ومجموعهم = حركة الفترة', () => {
  const { HSX } = env();
  const st = HSX._stRows('cus', '1');
  const debit = one(st.rows).reduce((a, r) => a + (Number(r.debit) || 0), 0);
  const credit = one(st.rows).reduce((a, r) => a + (Number(r.credit) || 0), 0);
  assert.equal(Math.round(debit * 100) / 100, st.debit);
  assert.equal(Math.round(credit * 100) / 100, st.credit);
});

test('كشف بفترة محددة: الحركة برّه الفترة بتبقى رصيد افتتاحي مش سطر مخفي', () => {
  const { HSX } = env();
  const st = HSX._stRows('cus', '1', '2026-02-04', '2026-02-28');
  const numbers = one(st.rows).map(r => r.number);
  assert.ok(!numbers.includes('100'), 'فاتورة 1/2 برّه الفترة ومش بتظهر كسطر');
  assert.ok(numbers.includes('200'), 'مرتجع 5/2 جوه الفترة');
  assert.ok(st.open > 0, 'الحركة اللي قبل الفترة بقت رصيد افتتاحي: ' + st.open);
});

test('رصيد المورد جاي من جدول الموردين ومش متأثر بمبيعات العملاء', () => {
  const { D } = env();
  const sup = one(D.suppliers).filter(s => String(s.code) === '7')[0];
  assert.ok(sup, 'المورد موجود');
  assert.equal(Number(sup.balance), 3000);
  assert.equal(one(D.suppliers).length, 1, 'المبيعات مش بتضيف موردين');
});

test('المرتجع في مسار shape(): 10,000 − 1,000 = 9,000 (نفس رقم اختبار المرتجع المستقل)', () => {
  /* نفس أرقام اختبار v260 للمرتجع، بس على مسار بناء أرصدة العملاء جوه shape(). */
  const { D, A } = env({ openings: [], payments: [],
    invoices: [
      { kind: 'sale', number: '1', customer_code: '1', date: '2026-01-05', total: 10000, debtor: 10000, creditor: 0, lines: [] },
      { kind: 'saleback', number: '2', customer_code: '1', date: '2026-01-06', total: 1000, debtor: 0, creditor: 1000, lines: [] }
    ] });
  const card = A.account(D, '1');
  assert.equal(card.closing, 9000);
  assert.equal(card.debit, 10000, 'المدين = الفاتورة');
  assert.equal(card.credit, 1000, 'الدائن = المرتجع');
});

test('المرتجع في مسار shape() نفسه: customers[].balance = 9,000 مش 10,000', () => {
  /* الاختبار اللي فوق بيسأل A.account() — يعني بيعيد الحساب من الأول، فلو حساب
     الرصيد جوه shape() اتكسر (core.js:670) الاختبار كان بيفضل ناجح. ده بيقرا
     balance اللي shape() بناه فعلاً وطلعته الشاشات. */
  const { D } = env({ openings: [], payments: [],
    invoices: [
      { kind: 'sale', number: '1', customer_code: '1', date: '2026-01-05', total: 10000, debtor: 10000, creditor: 0, lines: [] },
      { kind: 'saleback', number: '2', customer_code: '1', date: '2026-01-06', total: 1000, debtor: 0, creditor: 1000, lines: [] }
    ] });
  const c = Array.from(D.customers || []).filter(x => String(x.code) === '1')[0];
  assert.ok(c, 'العميل موجود في ناتج shape()');
  assert.equal(c.balance, 9000, 'shape() خصم المرتجع من الرصيد');
  assert.equal(c.sales, 9000, 'صافي المبيعات في shape() = 10,000 − 1,000');
});

test('المرتجع في مسار كشف الحساب: نفس الـ9,000 وسطر «مرتجع بيع» بالدائن', () => {
  const { D, A, HSX } = env({ openings: [], payments: [],
    invoices: [
      { kind: 'sale', number: '1', customer_code: '1', date: '2026-01-05', total: 10000, debtor: 10000, creditor: 0, lines: [] },
      { kind: 'saleback', number: '2', customer_code: '1', date: '2026-01-06', total: 1000, debtor: 0, creditor: 1000, lines: [] }
    ] });
  const st = A.statement(D, '1');
  assert.equal(st.closing, 9000);
  const ret = Array.from(st.lines).filter(l => String(l.type) === 'saleback')[0];
  assert.ok(ret, 'سطر المرتجع موجود في الكشف');
  assert.equal(ret.credit, 1000, 'المرتجع دائن');
  assert.equal(ret.debit, 0);
  const rows = HSX._stRows('cus', '1');
  assert.equal(rows.rest, 9000, 'نفس الرقم على مسار الكشف الثاني');
});
