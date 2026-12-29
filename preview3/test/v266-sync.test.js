/* v266 — مزامنة قائمة المستبعدين على مستند واحد + سجل فروق المصادر الداخلي.
   مفيش Firebase في بيئة الاختبار، فالاختبار بيتحقق من الحراسة والشكل والقرارات
   (بلا أسماء · قراءة للمعتمد · كتابة للمالك/المدير) ومن إن الفشل ما بيكسرش الحفظ المحلي. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function env(over) {
  const sb = makeSandbox();
  const D = loadData(sb, rawData(over || {}));
  return { sb, D };
}

const CFG = {
  at: '2026-12-27T10:00:00.000Z',
  purchases: [{ number: '1264', code: '52', date: '2025-10-28', amount: 30748.1, reason: 'فاتورة ممسوحة', name: 'اسم مورد ممنوع' }],
  payments: [{ number: 'سداد نقدي', code: '51', date: '2025-11-25', amount: 19260, customer_name: 'اسم عميل ممنوع' }]
};

test('الشكل اللي بيتبعت للسحابة: أكواد وأرقام وتواريخ ومبالغ وأسباب بس — بلا أسماء', () => {
  const { sb } = env();
  const body = sb.HSX_PURCH_EXCL.sanitize(CFG);
  const txt = JSON.stringify(body);
  assert.ok(txt.indexOf('اسم مورد ممنوع') === -1, 'اسم المورد اتبعت للسحابة');
  assert.ok(txt.indexOf('اسم عميل ممنوع') === -1, 'اسم العميل اتبعت للسحابة');
  assert.equal(body.purchases[0].code, '52');
  assert.equal(body.purchases[0].number, '1264');
  assert.equal(body.purchases[0].amount, 30748.1);
  assert.equal(body.purchases[0].reason, 'فاتورة ممسوحة');
  assert.equal(body.payments[0].date, '2025-11-25');
});

test('من غير تسجيل دخول: القراءة والكتابة بترجع سبب واضح ومش بترمي استثناء', async () => {
  const { sb } = env();
  const push = await sb.HSX_PURCH_EXCL.push(CFG);
  const pull = await sb.HSX_PURCH_EXCL.pull();
  assert.equal(push.ok, false);
  assert.equal(push.reason, 'no-auth');
  assert.equal(pull.ok, false);
  assert.equal(pull.reason, 'no-auth');
});

test('الحفظ المحلي بيفضل شغال حتى لو المزامنة مش متاحة', () => {
  const { sb } = env();
  sb.HSX_PURCH_EXCL.save({ purchases: [{ number: '1300', code: '52', date: '2026-12-01', amount: 1500.5 }], payments: [] });
  const cfg = sb.HSX_PURCH_EXCL.load();
  assert.equal(cfg.purchases.length, 1);
  assert.equal(cfg.purchases[0].number, '1300');
});

test('سجل فروق المصادر بيتسجل بعد الرفع بالعدد والمبلغ والسبب', async () => {
  const { sb } = env();
  const rows = [['', 'التاريخ', '', '', '', '', '', '', '', 'المبلغ', '', '', '', '', 'اسم العميل'],
    ['', '2026/04/07', '', '', '', '', '', '', '', 2600, '', '', '', '', 'عميل أ'],
    ['', '2026/04/08', '', '', '', '', '', '', '', 1400, '', '', '', '', 'عميل ب']];
  await sb.HSX._srcApplyRows('pay', { name: 'دفعات.xlsx' }, rows);
  const log = sb.HSX._srcDiffLog();
  assert.equal(log.length, 1);
  assert.equal(log[0].id, 'pay');
  assert.equal(log[0].fileRows, 2);
  assert.equal(log[0].fileAmount, 4000);
  assert.ok(typeof log[0].diffRows === 'number');
  assert.ok(log[0].reason.length > 0);
});
