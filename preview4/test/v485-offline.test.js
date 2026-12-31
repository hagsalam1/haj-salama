/* v485 — أوفلاين: precache للمكتبات · persist · مسح عند الخروج · فتح بدون نت. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/* v576 (جولة 14 — 31/12): المكتبات التقيلة (exceljs · pdf-lib · jspdf · html2canvas)
   كانت بتتنزّل مع أول فتحة (~2MB قبل ما الشاشة تظهر). بقت تتكاش عند أول استخدام بس. */
test('v576: المكتبات التقيلة مش بتتنزّل على أول فتحة — تتكاش عند أول استخدام', () => {
  const s = R('sw.js');
  assert.ok(s.indexOf('VENDOR_OFFLINE') < 0, 'لسه فيه precache للمكتبات التقيلة');
  assert.ok(!/exceljs\.min\.js|pdf-lib\.min\.js|jspdf\.umd\.min\.js|html2canvas\.min\.js/.test(s.split('const LIB_PATH')[0]),
    'مكتبة تقيلة لسه في قوائم التثبيت');
  assert.match(s, /const LIB_PATH = /);
  /* v577: الخفيفة (CSV · PDF · ضغط) بتتكاش في الخلفية عشان التصدير يشتغل أوفلاين من أول مرة. */
  assert.match(s, /const VENDOR_LIGHT = \[/);
  ['papaparse.min.js', 'jspdf.umd.min.js', 'fflate.min.js'].forEach(function (f) {
    assert.ok(s.indexOf(f) >= 0, 'مكتبة خفيفة مش في قائمة التخزين: ' + f);
  });
  assert.match(s, /\.concat\(VENDOR_LIGHT\)/);
  assert.match(s, /status: 503/, 'مفيش رد واضح للمكتبة غير المتخزنة أوفلاين');
  const h = R('hsx7.js');
  assert.match(h, /function hsxLibOfflineNotice\(src\)/);
  assert.ok(h.indexOf('التصدير ده محتاج نت مرة واحدة') >= 0, 'مفيش رسالة عربية للمستخدم');
  assert.match(h, /hsxLibOfflineNotice\(src\); \} catch \(eOF\)/);
  assert.match(s, /c\.put\(req, res\.clone\(\)\)/, 'الكاش عند أول استخدام مش موجود');
  assert.ok(/HARDEN_HEADERS/.test(s), 'الحماية لسه موجودة');
});

test('v576: مفتاح كاش واحد لكل ملف (مفيش نسخة بـ&b= جنب نسخة ?v=)', () => {
  const s = R('sw.js');
  assert.match(s, /const shellKey = \(u\) =>/, 'مفيش مفتاح موحّد');
  const i = s.indexOf('const __vm = V_RE.exec');
  const seg = s.slice(i, i + 700);
  assert.match(seg, /const key = shellKey\(url\)/, 'فرع ?v= لسه بيخزّن بالرابط الخام');
  assert.match(seg, /c\.put\(key, res\.clone\(\)\)/);
});

test('v576: صيغ الجمع العربية في أسماء الفترات', () => {
  const h = R('hsx7.js');
  assert.match(h, /var __perPhrase = function \(n, u\)/);
  assert.match(h, /if \(nn === 2\) return two;/);
  assert.ok(h.indexOf("'آخر ' + n2 + ' ' + __unitWord") < 0, 'لسه بيقول «آخر 3 أسبوع»');
});

test('v485 persist بعد أول تنزيل ناجح', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function dlDone()');
  const seg = h.slice(i, i + 700);
  assert.match(seg, /navigator\.storage\.persist\(\)/);
});

test('v485 الخروج بيمسح البيانات المحلية وعلم الجهاز', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function hsxSignOutNow()');
  const seg = h.slice(i, i + 1200);
  assert.match(seg, /srcDbDel\(SNAP_LOCAL_KEY\)/);
  assert.match(seg, /hsx.seen.user/);
  assert.match(seg, /removeItem/);
});

test('v485 الدخول أوفلاين لمستخدم سبق دخوله', () => {
  const h = R('hsx7.js');
  assert.match(h, /function hsxOfflineOk\(\)/);
  const i = h.indexOf('function hsxOfflineOk()');
  const seg = h.slice(i, i + 800);
  /* v712 (قرار المالك 31/12): المنصة ماتتقفلش على مستخدم شافها قبل كده وفيه نسخة محلية —
     سواء النت مقطوع أو واصل والسحابة مش بترد. */
  assert.match(seg, /onLine === false/);
  assert.match(seg, /hsx\.seen\.user/);
  assert.match(seg, /hsx\.snap\.sig\.v1/);
  const l = h.indexOf('function hsxLockDom()');
  assert.match(h.slice(l, l + 400), /if \(hsxOfflineOk\(\)\)/);
});

test('v485 العلم بيتحط عند أي دخول ناجح', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function hsxAuthUser(u)');
  assert.match(h.slice(i, i + 300), /setItem\('hsx\.seen\.user', '1'\)/);
});
