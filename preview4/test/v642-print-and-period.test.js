/* v642 (بلاغ المالك 31/12): الطباعة تطبع الجدول الكامل دايمًا، وكشف العميل بيتفلتر بالفترة
   من غير ما يغيّر الرصيد النهائي. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const ROOT = path.join(__dirname, '..');

test('v642: ورقة طباعة جدول الوحدات فيها كل الصفوف مش المطوي', () => {
  const items = [];
  for (let i = 1; i <= 120; i++) {
    items.push({ code: String(i), name: 'صنف ' + i, unit1: 'قطعه', unit2: 'كرتونه', pack: 40, sell_piece: 10 + i, sell_carton: null, buy_piece: 8 + i, buy_carton: null });
  }
  const sb = makeSandbox();
  loadData(sb, rawData({ ext: { item_prices: items } }));
  const U = sb.HSX_UNITS;
  assert.ok(U && U.printHtml, 'موديول الوحدات محمّل');
  const total = U.table().length;
  assert.ok(total >= 100, 'فيه صفوف كتير: ' + total);
  const html = U.printHtml();
  const tbody = html.split('<tbody>')[1] || '';
  const rowsInPaper = (tbody.match(/<tr>/g) || []).length;
  assert.equal(rowsInPaper, total, 'الورقة فيها كل الصفوف (' + total + ') مش المطوي');
  assert.ok(rowsInPaper > 5, 'أكتر من معاينة الشاشة');
});

test('v642: طباعة الجدول بتتوسّع لوحدها قبل الطباعة (beforeprint)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'hs-units.js'), 'utf8');
  assert.ok(/addEventListener\('beforeprint'/.test(src), 'مستمع beforeprint موجود');
  assert.ok(/addEventListener\('afterprint'/.test(src), 'مستمع afterprint بيرجّع الحالة');
  assert.ok(/data-hsxu-autopen/.test(src), 'علامة الفتح التلقائي');
  assert.ok(/hsxu-scroll\{overflow:visible/.test(src), 'منطقة التمرير بتتفتح في الطباعة');
});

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

test('v642: فلتر الفترة بيقص الحركات المعروضة وبيسيب رصيد أول المدة', () => {
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const body = extractFn(app, 'filterStatementByPeriod');
  const fn = new Function(body + '\nreturn filterStatementByPeriod;')();
  const rows = [
    { opening: true, date: '', label: 'رصيد أول المدة', balance: 500 },
    { date: '2026-11-05', number: '1', balance: 400 },
    { date: '2026-12-02', number: '2', balance: 300 },
    { date: '2026-12-20', number: '3', balance: 100 },
  ];
  const out = fn(rows, '2026-11-01', '2026-11-30');
  assert.equal(out.filtered, true);
  assert.equal(out.total, 4);
  assert.equal(out.shown, 2, 'رصيد أول المدة + حركة نوفمبر');
  assert.ok(out.rows.some((r) => r.opening), 'رصيد أول المدة فضل');
  assert.ok(out.rows.some((r) => r.number === '1'), 'حركة نوفمبر فضلت');
  assert.ok(!out.rows.some((r) => r.number === '2'), 'حركة ديسمبر اتشالت');
  assert.ok(!out.rows.some((r) => r.number === '3'), 'حركة ديسمبر التانية اتشالت');
});

test('v642: من غير فترة مفيش فلترة — كل الحركات زي ما هي', () => {
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const body = extractFn(app, 'filterStatementByPeriod');
  const fn = new Function(body + '\nreturn filterStatementByPeriod;')();
  const rows = [{ date: '2026-01-01' }, { date: '2026-12-01' }];
  const out = fn(rows, '', '');
  assert.equal(out.filtered, false);
  assert.equal(out.rows.length, 2);
  assert.equal(out.shown, 2);
  assert.equal(out.total, 2);
});

test('v642: كشف العميل بيستخدم فلتر الفترة فعلًا', () => {
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const start = app.indexOf('function openCustomer(code)');
  const chunk = app.slice(start, start + 6000);
  assert.ok(/filterStatementByPeriod\(rows, __per && __per\.from, __per && __per\.to\)/.test(chunk), 'الكشف بينادي الفلتر');
  assert.ok(/الحركات المعروضة/.test(chunk), 'فيه سطر بيقول كام حركة اتعرضت من كام');
  assert.ok(/الرصيد النهائي رصيد النسخة/.test(chunk), 'الرصيد النهائي مش بيتأثر');
});
