/* v485 — أوفلاين: precache للمكتبات · persist · مسح عند الخروج · فتح بدون نت. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('v485 الـSW بيخزّن مكتبات الطباعة/PDF/Excel للاستخدام أوفلاين', () => {
  const s = R('sw.js');
  assert.match(s, /const VENDOR_OFFLINE = \[/);
  ['exceljs.min.js', 'pdf-lib.min.js', 'jspdf.umd.min.js', 'html2canvas.min.js', 'fflate.min.js'].forEach(function (f) {
    assert.ok(s.indexOf(f) >= 0, 'مكتبة ' + f + ' في قائمة الأوفلاين');
  });
  assert.match(s, /\.concat\(VENDOR_OFFLINE\)/);
  assert.ok(/HARDEN_HEADERS/.test(s), 'الحماية لسه موجودة');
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
  const seg = h.slice(i, i + 400);
  assert.match(seg, /onLine !== false/);
  assert.match(seg, /hsx\.seen\.user/);
  const l = h.indexOf('function hsxLockDom()');
  assert.match(h.slice(l, l + 400), /if \(hsxOfflineOk\(\)\)/);
});

test('v485 العلم بيتحط عند أي دخول ناجح', () => {
  const h = R('hsx7.js');
  const i = h.indexOf('function hsxAuthUser(u)');
  assert.match(h.slice(i, i + 300), /setItem\('hsx\.seen\.user', '1'\)/);
});
