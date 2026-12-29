/* v491 — سطر المرتجع في كشف العميل (قرار المستخدم 29/12). المواصفة: specs/v491-returns-line.md */
const test = require('node:test');
const assert = require('node:assert');
/* core.js بيشتغل على window زي المتصفح — بنعمله ستَب قبل التحميل */
global.window = global.window || {};
const elStub = () => ({ style: {}, dataset: {}, classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } }, appendChild(){}, addEventListener(){}, setAttribute(){}, getAttribute(){ return null; }, querySelector(){ return null; }, querySelectorAll(){ return []; }, innerHTML: '', textContent: '', children: [] });
global.document = global.document || { readyState: 'complete', addEventListener(){}, removeEventListener(){}, querySelector(){ return null; }, querySelectorAll(){ return []; }, getElementById(){ return null; }, createElement(){ return elStub(); }, createDocumentFragment(){ return elStub(); }, body: elStub(), head: elStub() };
require('../core.js');
const core = global.window;

function env(opts) {
  const data = {
    customers: opts.customers, invoices: opts.invoices || [], openings: [], ext: {}
  };
  core.HSBI_GET_DATA = () => data;
  core.HSX = {
    _srcGet: () => ({ rows: { sales: opts.sales || [], pay: opts.pay || [] }, lines: {} }),
    _custBal: (c) => (c && c.balance != null ? Number(c.balance) : 0)
  };
  return data;
}

const C1 = { code: '1', name: 'عميل اول', balance_source: 'debts', balance: 1000 };
const C2 = { code: '2', name: 'عميل تاني', balance_source: 'files', balance: 0 };

test('v491: مستند المرتجع بيظهر سطر لوحده بدائن = إجماليه', () => {
  env({
    customers: [C1],
    sales: [{ customer: 'عميل اول', total: 5000, date: '2026-01-10', number: 'A1' }],
    pay: [{ customer: 'عميل اول', amount: 4000, date: '2026-02-10' }],
    invoices: [{ kind: 'saleback', customer_code: '1', customer_name: 'عميل اول', total: 300, date: '2026-03-01', number: 'R1' }]
  });
  const rows = core.HSBI_CUSTOMERS.fileStatement('1');
  const rets = rows.filter(r => r.type === 'return');
  assert.equal(rets.length, 1, 'لازم سطر مرتجع واحد');
  assert.equal(rets[0].credit, 300);
  assert.equal(rets[0].debit, 0);
  assert.equal(rets[0].label, 'مرتجع');
  assert.equal(rows.returnsTotal, 300);
});

test('v491: إضافة سطر المرتجع ما بتغيّرش آخر رصيد في الكشف', () => {
  env({
    customers: [C1],
    sales: [{ customer: 'عميل اول', total: 5000, date: '2026-01-10', number: 'A1' }],
    pay: [{ customer: 'عميل اول', amount: 4000, date: '2026-02-10' }],
    invoices: [{ kind: 'saleback', customer_code: '1', customer_name: 'عميل اول', total: 300, date: '2026-03-01', number: 'R1' }]
  });
  const rows = core.HSBI_CUSTOMERS.fileStatement('1');
  assert.equal(rows.statementBalance, 1000, 'آخر الكشف لازم يفضل رصيد الكارت');
  assert.equal(rows.cardBalance, 1000);
  assert.equal(rows.unexplained, 0);
});

test('v491: العميل برّه ملف المديونات مايتضافلوش سطر مرتجع مكرر', () => {
  env({
    customers: [C2],
    sales: [], pay: [],
    invoices: [{ kind: 'saleback', customer_code: '2', customer_name: 'عميل تاني', total: 200, date: '2026-03-02', number: 'R2' }]
  });
  const rows = core.HSBI_CUSTOMERS.fileStatement('2') || [];
  assert.equal(rows.filter(r => r.type === 'return').length, 0, 'مرتجع الباك ظاهر أصلًا في كشف الباك');
  assert.equal(rows.returnsTotal || 0, 0);
});

test('v491: الدفعة المربوطة بفاتورة بتفضل في سطرها حتى لو المبلغ مختلف', () => {
  /* حالة المستخدم: فاتورة 6,675 والدفعة 10,000 في نفس اليوم — الربط من عمود paid */
  env({
    customers: [{ code: '9', name: 'عميل تاسع', balance_source: 'debts', balance: -3325 }],
    sales: [{ customer: 'عميل تاسع', total: 6675, paid: 10000, date: '2026-12-26', number: '19552' }],
    pay: [{ customer: 'عميل تاسع', amount: 10000, date: '2026-12-26' }],
    invoices: []
  });
  const rows = core.HSBI_CUSTOMERS.fileStatement('9');
  const inv = rows.filter(r => r.type === 'invoice');
  assert.equal(inv.length, 1, 'سطر فاتورة واحد');
  assert.equal(inv[0].debit, 6675);
  assert.equal(inv[0].credit, 10000, 'الدفعة جوه سطر الفاتورة');
  assert.equal(rows.filter(r => r.type === 'payment').length, 0, 'مفيش سطر دفعة منفصل');
  assert.equal(rows.statementBalance, -3325, 'زيادة سداد زي ملف المبيعات');
});
