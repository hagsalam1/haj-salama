/* v266 (قرار المالك 27/12): المورد 40 «شركة البركة» فترته تبدأ 31/01/2026.
   بنود ما قبل الفترة بتتشال من رصيده هو بس (balanceOnly) من غير ما تلمس
   إجمالي المشتريات ولا إجمالي المدفوعات، ولا أي مورد تاني. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

function env(over) {
  const sb = makeSandbox();
  loadData(sb, rawData(over || {}));
  return sb;
}

test('القائمة المبدئية فيها بنود 2026 بتاعة المورد 40 بس', () => {
  const sb = env();
  const seed = sb.HSX_PURCH_EXCL.seed;
  const list = (seed.purchases || []).concat(seed.payments || []).filter(x => String(x.code) === '40');
  /* v373: بنود 2025 اتشالت — نافذة الموردين بتبدأ 1/1/2026. */
  assert.equal(list.length, 2, 'عدد بنود المورد 40');
  assert.equal(list.filter(x => x.number).map(x => String(x.number)).sort().join(','), '1480');
  list.forEach(x => {
    assert.equal(x.balanceOnly, true, 'لازم رصيد فقط: ' + JSON.stringify(x));
    assert.match(String(x.reason || ''), /31\/01\/2026/, 'السبب مش مكتوب');
  });
  assert.equal(list.filter(x => !x.number)[0].amount, 4000);
});

test('بند «رصيد فقط» بيتطابق في رصيد المورد ومش في الإجماليات', () => {
  const sb = env();
  const doc = { supplier_code: '40', number: '1480', date: '2026-01-06', creditor: 6750, debtor: 0 };
  assert.equal(sb.HSX_PURCH_EXCL.hit(doc), null, 'البند أثّر على الإجماليات');
  assert.ok(sb.HSX_PURCH_EXCL.hitBal(doc), 'البند مش بيتطابق في رصيد المورد');
});

test('نفس رقم المستند لمورد تاني ما بيتأثرش', () => {
  const sb = env();
  assert.equal(sb.HSX_PURCH_EXCL.hitBal({ supplier_code: '99', number: '1480', date: '2026-01-06', creditor: 6750, debtor: 0 }), null);
});

test('رصيد المورد 40 = 8,480.00 وإجمالي المشتريات ما بيتغيّرش', () => {
  const sb = env({
    suppliers: [{ code: '40', name: 'مورد أ', balance: 13870, purchases: 14805, paid: 0 }],
    invoices: [
      { kind: 'purchase', number: '420', supplier_code: '40', date: '2025-01-14', total: 6325, debtor: 0, creditor: 6325, statement: 'فاتورة شراء رقم 420', lines: [] },
      { kind: 'purchase', number: '2602', supplier_code: '40', date: '2025-12-16', total: 8480, debtor: 0, creditor: 8480, statement: 'فاتورة شراء رقم 2602', lines: [] }
    ],
    ext: Object.assign({}, rawData().ext, {
      suppliers: [{ code: '40', name: 'مورد أ', opening: 0, openingKnown: true, purchases: 14805, paid: 0, balance: 13870 }],
      buy_invoices: [
        { number: '420', supplier_code: '40', date: '2025/01/14', creditor: 6325, debtor: 0, total: 6325, statement: 'فاتورة شراء رقم 420' },
        { number: '2602', supplier_code: '40', date: '2026/12/16', creditor: 8480, debtor: 0, total: 8480, statement: 'فاتورة شراء رقم 2602' }
      ]
    })
  });
  sb.HSX._force();
  const card = (sb.HSBI_SUPPLIERS.list() || []).filter(x => String(x.code) === '40')[0];
  /* v316 (قرار المالك 28/12: «استبعد الفواتير دي، ولما أنزل الباك يبقى عارف إنه
     يستبعدها»): المستند 420 بيتشال من المستندات نفسها قبل التجميع، والرصيد بيتعاد
     بناؤه منها → 0 افتتاحي + 8,480 مشتريات − 0 مدفوع = 8,480، وإجمالي المشتريات
     بينزل بقيمة المستند المستبعد (6,325) — وده هو المطلوب، مش عيب. */
  assert.equal(card.balance, 8480, 'رصيد الكارت غلط');
  assert.equal(card.rebuiltFromDocs, true, 'الرصيد لازم يتبني من المستندات المفلترة');
  assert.equal(card.exclAdjust, 0, 'مفيش تعديل على رصيد الجدول بعد إعادة البناء');
  const t = sb.HSX._totals() || {};
  assert.equal(Math.round(Number(t.purchases) || 0), 8480, 'إجمالي المشتريات لازم ينزل بقيمة المستند المستبعد');
});

test('الموردين التانيين ما بيتأثروش ببنود المورد 40', () => {
  const sb = env();
  const before = (sb.HSBI_SUPPLIERS.list() || []).map(x => ({ code: String(x.code), bal: x.balance })).filter(x => x.code !== '40');
  sb.HSX._force();
  const after = (sb.HSBI_SUPPLIERS.list() || []).map(x => ({ code: String(x.code), bal: x.balance })).filter(x => x.code !== '40');
  assert.deepEqual(after, before, 'مورد تاني اتأثر');
});
