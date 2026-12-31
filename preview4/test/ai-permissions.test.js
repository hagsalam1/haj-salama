const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

/* v686: الجذر = المنصة القديمة؛ الجديدة في preview4/ لو موجودة. */
const __ROOT0 = path.join(__dirname, '..');
const P = fs.existsSync(path.join(__ROOT0, 'preview4', 'index.html')) ? path.join(__ROOT0, 'preview4') : __ROOT0;

function make(role, repId) {
  const sb = {
    console, Date, Math, JSON, Promise, Object, Array, String, Number, Boolean,
    Set, Map, RegExp, Error, isFinite, parseInt, parseFloat,
    HSBI_SESSION_ROLE_RAW: () => role,
    HSBI_SESSION_ANY: () => ({ profile: { rep: repId || '' } }),
    HSBI_GET_DATA: () => ({
      meta: { ok: true, day: '2026-12-26' },
      customers: [
        { code: 'C1', name: 'عميل المندوب', rep: 'REP-1' },
        { code: 'C2', name: 'عميل آخر', rep: 'REP-2' }
      ],
      invoices: [
        { kind: 'sale', number: 'S-1', customer_code: 'C1', customer_name: 'عميل المندوب', date: '2026-12-20', total: 100, debtor: 100, rep: 'REP-1' },
        { kind: 'sale', number: 'S-2', customer_code: 'C2', customer_name: 'عميل آخر', date: '2026-12-20', total: 200, debtor: 200, rep: 'REP-2' },
        { kind: 'purchase', number: 'P-1', supplier_code: 'SUP-1', supplier_name: 'مورد', date: '2026-12-20', total: 300, creditor: 300 }
      ],
      allInvoices: null,
      futureInvoices: [
        { kind: 'sale', number: 'F-1', customer_code: 'C1', customer_name: 'عميل المندوب', date: '2026-12-27', total: 50, debtor: 50 },
        { kind: 'sale', number: 'F-2', customer_code: 'C2', customer_name: 'عميل آخر', date: '2026-12-27', total: 60, debtor: 60 }
      ]
    })
  };
  sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb);
  for (const f of ['hsai-permissions-guard.js', 'hs-tools.js']) {
    vm.runInContext(fs.readFileSync(path.join(P, f), 'utf8'), sb, { filename: f });
  }
  return sb;
}

test('بحث الفواتير شغال لكل حساب: المندوب بيشوف مبيعات كل العملاء والمشتريات', () => {
  /* v265 (قرار المالك): «عادي المندوب يشوف كل حاجة» — البحث مابيفلترش بالدور. */
  const sb = make('rep', 'REP-1');
  const found = sb.HSTOOLS.searchInvoices({ q: 'عميل', kind: 'sale' });
  assert.equal(found.ok, true);
  /* كل الفواتير ظاهرة للمندوب (قرار المالك) — بما فيها المستقبلية. */
  assert.deepEqual(Array.from(found.value.rows, x => x[0]).sort(), ['F-1', 'F-2', 'S-1', 'S-2']);
  const purchases = sb.HSTOOLS.searchInvoices({ q: 'P-1', kind: 'buy' });
  assert.equal(purchases.ok, true);
  assert.equal(purchases.value.count, 1);
});

test('بحث الفواتير بيرفض الاستعلام الفاضي وبيرفض نوع مستند غلط', () => {
  const sb = make('owner');
  assert.equal(sb.HSTOOLS.searchInvoices({ q: '', kind: 'sale' }).ok, false);
  assert.equal(sb.HSTOOLS.searchInvoices({ q: 'S-1', kind: 'weird' }).ok, false);
});

test('بحث الفواتير مابيكررش نفس الفاتورة وبيقف عند 50 صف', () => {
  const sb = make('owner');
  const r = sb.HSTOOLS.searchInvoices({ q: 'S', kind: 'sale' });
  assert.equal(r.ok, true);
  const numbers = Array.from(r.value.rows, x => x[0]);
  assert.equal(new Set(numbers).size, numbers.length, 'مفيش تكرار');
  assert.ok(numbers.length <= 50, 'سقف 50 صف');
});

test('بحث الفواتير بيرجع صفوف فيها الرقم والتاريخ والعميل والمبلغ والنوع', () => {
  const sb = make('owner');
  const r = sb.HSTOOLS.searchInvoices({ q: 'S-1', kind: 'sale' });
  const row = Array.from(r.value.rows)[0];
  assert.equal(row.length, 5);
  assert.equal(row[0], 'S-1');
  assert.equal(row[4], 'sale');
});

test('النسخة النشطة بتتحمّل من حزمة مبنية من المصادر — مفيش ملف قديم مستقل', () => {
  /* v265: v264 بيخدم حزمة واحدة (app-bundle.js) مبنية من المصادر، مش سكربتات
     منفصلة. الاختبار بيقفل الباب على حزم قديمة: لازم الصفحة تنادي الحزمة،
     ولازم الحزمة نفسها تحتوي كود v265 (حارس الاستيراد) — يعني اتبنت بعد التعديل. */
  const html = fs.readFileSync(path.join(P, 'index.html'), 'utf8');
  /* v277: الاختبار بقى بيقرا رقم الإصدار من الصفحة نفسها بدل ما يثبّت رقم —
     كل رفعة كانت بتكسره من غير أي عيب حقيقي. المهم إن الحزمتين بنفس رقم
     إصدار الصفحة وإن الرقم مش قديم. */
  const __v = (html.match(/\?v=(\d+)/) || [])[1];
  assert.ok(__v && Number(__v) >= 266, 'رقم إصدار الأصول لازم يكون ≥ 266، لقيت: ' + __v);
  assert.match(html, new RegExp('app-bundle\\.js\\?v=' + __v), 'الصفحة لازم تنادي حزمة v' + __v);
  assert.match(html, new RegExp('hsx7\\.min\\.js\\?v=' + __v), 'hsx7 بيتحمّل بعد أول رسم كملف مستقل');
  assert.doesNotMatch(html, /src="hsx7\.js/, 'الصفحة مابتجيبش ملف المصدر الخام');
  /* حارس الاستيراد بيعيش في hsx7 — لازم يكون في الكود اللي بيتخدم فعلًا */
  const served = fs.readFileSync(path.join(P, 'app-bundle.js'), 'utf8') + fs.readFileSync(path.join(P, 'hsx7.min.js'), 'utf8');
  assert.match(served, /ناقص أعمدة أساسية/, 'الحارس لازم يكون في الكود اللي بيتخدم');
  assert.match(served, /النسخة السابقة لم تتغير/, 'رسالة الحارس لازم تكون في الكود اللي بيتخدم');
  const src = fs.readFileSync(path.join(P, 'hsx7.js'), 'utf8');
  assert.match(src, /function srcBlockingMissingCols/, 'المصدر فيه الحارس');
});

test('بحث الفواتير يربط اسم المندوب بكوده من جدول الموظفين', () => {
  const sb = make('rep', 'مندوب 1');
  sb.HSBI_GET_DATA = () => ({
    meta: { ok: true },
    customers: [],
    employees: [{ id: 'REP-1', name: 'مندوب 1' }],
    invoices: [{ kind: 'sale', number: 'S-ALIAS', customer_code: 'C9', customer_name: 'عميل 9', delegate_code: 'REP-1', total: 90, debtor: 90 }],
    futureInvoices: [],
    payments: []
  });
  const r = sb.HSTOOLS.searchInvoices({ q: 'S-ALIAS', kind: 'sale' });
  assert.equal(r.ok, true);
  assert.equal(r.value.count, 1);
  assert.equal(r.value.rows[0][0], 'S-ALIAS');
});
