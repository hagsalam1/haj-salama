/* v820: تصليب الملفات اللي بتوصل للمتصفح.
   1) CSV بتاع جدول الوحدات كان بيصدّر اسم/كود الصنف زي ما هو — اسم بيبدأ بـ «=»
      بيتنفّذ كمعادلة أول ما الملف يتفتح في Excel (CSV injection).
   2) لوجو الطباعة كان بيتحط في src= من غير تهريب.
   3) مؤقت الأرقام كل 1.5 ثانية اتشال، ومراقب الـbody بقى بعدد نداءات محدود. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const UNITS = fs.readFileSync(path.join(ROOT, 'hs-units.js'), 'utf8');
const HSX7 = fs.readFileSync(path.join(ROOT, 'hsx7.js'), 'utf8');

function loadUnits(items) {
  const sandbox = {
    HSBI_GET_DATA: function () { return { items: items || [], meta: {} }; },
    __hsxExt: function () { return { item_prices: items || [] }; }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(UNITS, sandbox, { filename: 'hs-units.js' });
  return sandbox.HSX_UNITS;
}

test('v820: خلية CSV بتبدأ بـ = أو + أو - أو @ مابتتحولش لمعادلة', () => {
  const U = loadUnits([
    { code: '=1+1', name: '=cmd|calc', unit1: 'كرتونه', unit2: 'شوال', pack: 12, sell_piece: 10, sell_carton: 120, buy_piece: 8, buy_carton: 96 },
    { code: '2', name: '@SUM(A1)', unit1: 'كرتونه', unit2: '', pack: null, sell_piece: 5, sell_carton: null, buy_piece: 4, buy_carton: null },
    { code: '3', name: '+HYPERLINK(1)', unit1: 'كرتونه', unit2: '', pack: null, sell_piece: 5, sell_carton: null, buy_piece: 4, buy_carton: null },
    { code: '4', name: 'صنف عادي', unit1: 'كرتونه', unit2: '', pack: null, sell_piece: 5, sell_carton: null, buy_piece: 4, buy_carton: null }
  ]);
  const csv = U.csv();
  const lines = csv.split('\r\n').slice(1);
  assert.equal(lines.length, 4);
  for (const line of lines) {
    // كل خلية: إما مابدأتش بعلامة خطر، أو قبلها علامة اقتباس واحدة
    for (const cell of line.split(',')) {
      const c = cell.replace(/^"|"$/g, '');
      if (/^[=+@]/.test(c)) assert.fail('خلية CSV خرجت معادلة: ' + c);
    }
  }
  assert.ok(csv.indexOf("'=cmd|calc") !== -1, 'الاسم اللي بيبدأ بـ = لازم يتصدّر بعلامة اقتباس');
  assert.ok(csv.indexOf("'@SUM(A1)") !== -1);
  assert.ok(csv.indexOf("'+HYPERLINK(1)") !== -1);
  assert.ok(csv.indexOf('صنف عادي') !== -1);
});

test('v820: لوجو الطباعة متهرّب في src=', () => {
  assert.ok(UNITS.indexOf("'<div class=\"br\"><img src=\"' + esc(logo) + '\"") !== -1);
  assert.equal(UNITS.indexOf("'<div class=\"br\"><img src=\"' + logo + '\""), -1);
});

test('v820: مؤقت الأرقام كل 1.5 ثانية اتشال من hsx7', () => {
  assert.equal(HSX7.indexOf('setInterval(function () { try { hsxSyncFigures(); } catch (e3) { } }, 1500)'), -1);
  assert.ok(HSX7.indexOf("setTimeout(function () { try { hsxSyncFigures(); } catch (e4) { } }, 300)") !== -1);
});

test('v820: مراقب الـbody بقى محدود النداءات وبيقف لوحده', () => {
  assert.equal(HSX7.indexOf("new MutationObserver(function () { if (!document.getElementById('hsxDataBadge')) renderBadge()"), -1);
  assert.ok(HSX7.indexOf('__bdMo.disconnect()') !== -1);
});

test('v820: مفيش try/catch حوالين وعد من غير .catch على مسار الإقلاع', () => {
  assert.equal(HSX7.indexOf('try { snapSilentSync(); } catch (e) { }'), -1);
  assert.equal(HSX7.indexOf('try { snapSilentSync(); } catch (e3) { }'), -1);
  assert.ok(HSX7.indexOf("hsxFail('snapSilentSync'") !== -1);
  assert.ok(HSX7.indexOf("hsxFail('snapBoot'") !== -1);
});
