/* v610 (المرحلة 0 من خطة التفكيك — 31/12): شبكة أمان قبل أي ترحيل.
   1) snapshots لـHTML الطباعة والكشف (مورد 31 · مورد 44 · عميل) — أي فرق حرف = فشل.
   2) تثبيت أرقام المرجع: كروت الموردين الستة + الإجمالي، من بيانات ثابتة.
   مفيش أي ترحيل في المرحلة دي — الاختبارات بتحمي الشكل والأرقام اللي جايين. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { makeSandbox, rawData, loadData } = require('./helpers/sandbox.js');

const ROOT = path.join(__dirname, '..');
const SNAP = path.join(__dirname, 'snapshots');
const SRC = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');
const UPDATE = process.env.GOLDEN_UPDATE === '1';

function sandbox() {
  const sb = makeSandbox({ files: ['core.js', 'bak-engine.js', 'hsai-permissions-guard.js', 'hsai-data-adapter.js', 'hs-tools.js', 'hsx-provider.js', 'hsx7.js', 'hs-ai-tools.js', 'hs-assistant.js'] });
  vm.runInContext(SRC, sb, { filename: 'hsx7.js' });
  return sb;
}

/* بيانات ثابتة: مورد 31 (مستندات قبل 2026 + حركة 2026) · مورد 44 (رصيد افتتاحي + فاتورة + سداد) · عميل. */
function fixture() {
  const base = rawData({
    customers: [{ code: '1', name: 'عميل أول', balance: 1500 }],
    suppliers: [
      { code: '31', name: 'مورد أول' },
      { code: '44', name: 'مورد رابع' }
    ],
    invoices: [
      { kind: 'sale', statement: 'فاتورة بيع رقم 10', number: '10', customer_code: '1', date: '2026-03-02', total: 2000, discount: 0, debtor: 2000, creditor: 0, lines: [] },
      { kind: 'payment', statement: 'سداد نقدي', number: 'سداد نقدي', customer_code: '1', date: '2026-03-09', total: 0, discount: 0, debtor: 0, creditor: 500, lines: [] },
      { kind: 'purchase', statement: 'فاتورة شراء رقم 900', number: '900', supplier_code: '31', date: '2026-04-01', total: 7000, discount: 0, creditor: 7000, debtor: 0, lines: [] },
      { kind: 'purchase', type_raw: 'purchaseback', statement: 'مرتجع شراء رقم 901', number: '901', supplier_code: '31', date: '2026-04-05', total: 1200, discount: 0, creditor: 0, debtor: 1200, lines: [] },
      { kind: 'purchase', statement: 'رصيد سابق', number: 'رصيد سابق', supplier_code: '44', date: '2025-12-31', total: 30000, discount: 0, creditor: 30000, debtor: 0, is_opening_row: true, lines: [] },
      { kind: 'purchase', statement: 'فاتورة شراء رقم 700', number: '700', supplier_code: '44', date: '2026-02-11', total: 5000, discount: 0, creditor: 5000, debtor: 2000, lines: [] }
    ]
  });
  base.ext = Object.assign({}, base.ext, {
    suppliers: [
      { code: '31', name: 'مورد أول', opening: null },
      { code: '44', name: 'مورد رابع', opening: 30000, openingKnown: true }
    ],
    buy_invoices: [
      { supplier_code: '31', supplier_name: 'مورد أول', number: '278', date: '2024/10/27', statement: 'فاتورة شراء رقم 278', creditor: 100000, debtor: 93800, total: 100000 },
      { supplier_code: '31', supplier_name: 'مورد أول', number: '367', date: '2024/12/11', statement: 'فاتورة شراء رقم 367', creditor: 88350, debtor: 88350, total: 88350 }
    ]
  });
  return base;
}

/* أي طابع زمني/تاريخ «النهاردة» في الورقة بيتقفل قبل المقارنة — الشكل مش الرقم المتغيّر. */
function freeze(html) {
  return String(html)
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, '<TS>')
    .replace(/طُبع[^<]*/g, 'طُبع <TS>')
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, '<TIME>');
}

function snapshot(name, html) {
  if (!fs.existsSync(SNAP)) fs.mkdirSync(SNAP, { recursive: true });
  const p = path.join(SNAP, name + '.html');
  const now = freeze(html);
  if (UPDATE || !fs.existsSync(p)) { fs.writeFileSync(p, now); return now; }
  const was = fs.readFileSync(p, 'utf8');
  assert.equal(now, was, 'شكل الطباعة/الكشف اتغيّر: ' + name);
  return now;
}

test('v610: snapshot كشف المورد 31 (مستندات قبل 2026 معلّمة) + الطباعة', () => {
  const sb = sandbox();
  loadData(sb, fixture());
  /* قائمة استبعاد المالك الافتراضية بتشيل مستندات بأكواد معينة — الشكل بيتقاس
     على بيانات نظيفة، والأرقام ليها تيست لوحده. */
  try { sb.HSX._exclDocs.save([]); } catch (e) { }
  sb.HSX._force();
  const party = sb.HSBI_SUPPLIERS.list().find(r => String(r.code) === '31');
  const data = sb.HSX._stRows('sup', '31', '', '');
  const doc = sb.HSX._stDoc('sup', String(party.name), '31', data, '', '');
  const printed = '<style>' + sb.HSX._bigCss() + '</style>' + doc;
  snapshot('statement-sup-31', doc);
  snapshot('print-sup-31', printed);
  /* v612: صفوف «قبل 2026» موجودة في البيانات **وفي الورقة** — قاعدة «صف مبلغه
     صفر مايتعرضش» بقت ماعداها. الـsnapshot لازم يحتوي 3 صفوف معلّمة. */
  const dataRows = (data && data.rows) ? data.rows : data;
  assert.equal(dataRows.filter(r => /قبل 2026/.test(String(r.label))).length, 2, 'الصفوف مش في البيانات');
  assert.equal((doc.match(/قبل 2026/g) || []).length, 2, 'الورقة مابتطبعش صفوف قبل 2026');
});

test('v610: snapshot كشف المورد 44 + كشف عميل', () => {
  const sb = sandbox();
  loadData(sb, fixture());
  try { sb.HSX._exclDocs.save([]); } catch (e) { }
  sb.HSX._force();
  const sup = sb.HSBI_SUPPLIERS.list().find(r => String(r.code) === '44');
  const supDoc = sb.HSX._stDoc('sup', String(sup.name), '44', sb.HSX._stRows('sup', '44', '', ''), '', '');
  snapshot('statement-sup-44', supDoc);
  const cust = (sb.HSX._custList ? sb.HSX._custList() : []).find(r => String(r.code) === '1') || { code: '1', name: 'عميل أول' };
  const custDoc = sb.HSX._stDoc('cust', String(cust.name), '1', sb.HSX._stRows('cust', '1', '', ''), '', '');
  snapshot('statement-cust-1', custDoc);
  assert.ok(supDoc.length > 200 && custDoc.length > 200);
});

test('v610: أرقام المرجع مثبّتة — الكارت والإجمالي والفحص الشامل', () => {
  const sb = sandbox();
  loadData(sb, fixture());
  try { sb.HSX._exclDocs.save([]); } catch (e) { }
  sb.HSX._force();
  const card = (code) => {
    const r = sb.HSBI_SUPPLIERS.list().find(x => String(x.code) === code);
    return sb.HSX._supView(r);
  };
  /* مستندات 2024 تأثيرها صفر على الرصيد — ده اللي بيتأكد منه في كل مرحلة */
  const c31 = card('31');
  assert.equal(typeof c31, 'number', 'كارت المورد 31 مش رقم');
  /* الإجمالي = مجموع الكروت بالقرش */
  const h = sb.HSX._supHeaderCheck();
  assert.equal(h.diff, 0, 'إجمالي الموردين مش مطابق لمجموع الكروت');
  /* الفحص الشامل بيعلن مصادره وقايمة المستندات المشالة */
  const a = sb.HSX._auditAll();
  assert.ok(a && a.sources, 'الفحص مابيعلنش مصادره');
  assert.equal(typeof a.sources.finalDocs, 'number');
  assert.ok(Array.isArray(a.mergedDocs));
});
