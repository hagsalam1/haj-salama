/* v491 — لفة مراجعة: نص الفشل، مهلة الدقيقتين، تراكم المستمع، الـARIA،
   skipWaiting، حماية setview، وربط الليبلات في شاشة الدخول. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('v491: نص الفشل «التنزيل فشل» مش «مافشلش»', () => {
  const app = R('app.js'), hsx = R('hsx7.js');
  assert.match(app, /التنزيل فشل — /);
  assert.match(hsx, /التنزيل فشل — /);
  assert.ok(!/مافشلش/.test(app), 'app.js لسه فيه النص المقلوب');
  assert.ok(!/مافشلش/.test(hsx), 'hsx7.js لسه فيه النص المقلوب');
});

test('v491: مهلة الدقيقتين مابترجّعش الزرار ومابتلغيش التنزيل', () => {
  const app = R('app.js');
  const t0 = app.indexOf('timer = setTimeout(function () {');
  const i = app.indexOf('}, 120000);', t0);
  assert.ok(t0 > 0 && i > t0);
  const seg = app.slice(t0, i);
  assert.ok(!/b\.disabled = false/.test(seg), 'المهلة بترجّع زرار الإصلاح شغال والتنزيل لسه ماشي');
  assert.ok(!/cleanup\(\)/.test(seg), 'المهلة بتنهي العملية');
  assert.match(seg, /لسه شغال/);
  const hsx = R('hsx7.js');
  const j = hsx.indexOf('}, 120000);');
  const seg2 = hsx.slice(Math.max(0, j - 700), j);
  assert.ok(!/done = true/.test(seg2), 'مهلة hsx7 بتقفل العملية');
});

test('v491: مستمع التقدّم بيتسجّل مرة واحدة بره onclick', () => {
  const app = R('app.js');
  assert.equal((app.match(/addEventListener\('hsx-boot-progress'/g) || []).length, 2, 'لازم اتنين بس: المستمع العام + مستمع سطر الإقلاع');
  assert.ok(app.indexOf("addEventListener('hsx-boot-progress', onProg)") < 0, 'لسه بيضيف مستمع جوه onclick');
  assert.ok(app.indexOf("removeEventListener('hsx-boot-progress'") < 0, 'لسه بيشيل مستمع مربوط بالضغطة');
  assert.match(app, /__repairProgSink = onProg;/);
  assert.match(app, /__repairProgSink = null;/);
});

test('v491: الشريط معلن لقارئ الشاشة (progressbar + aria-live)', () => {
  const hsx = R('hsx7.js');
  const i = hsx.indexOf('function hsxDlEnsure()');
  const seg = hsx.slice(i, i + 1600);
  assert.match(seg, /setAttribute\('role', 'progressbar'\)/);
  assert.match(seg, /aria-valuemin/);
  assert.match(seg, /aria-valuemax/);
  assert.match(seg, /aria-valuenow/);
  assert.match(seg, /aria-live', 'polite'/);
  assert.match(hsx, /aria-valuetext/);
});

test('v703: skipWaiting بقى مطلوب جوه install — النسخة الجديدة تاخد مكان القديمة فورًا', () => {
  const sw = R('sw.js');
  const i = sw.indexOf("self.addEventListener('install'");
  const j = sw.indexOf("self.addEventListener('message'");
  assert.ok(i > 0 && j > i);
  /* v703 (قرار المالك 31/12): skipWaiting بقى مطلوب في install — النسخة الجديدة تاخد
     المكان فورًا. لو الأصول لسه بتوصل، حارس النسخة في index.html بيمنع الأرقام ويعيد التحميل. */
  assert.ok(sw.slice(i, j).indexOf('self.skipWaiting()') > 0, 'مفيش skipWaiting في install');
  assert.match(sw, /event\.data\.type === 'SKIP_WAITING'[\s\S]{0,80}self\.skipWaiting\(\)/);
  /* الصفحة بتطلب التبديل بعد التثبيت + reload واحد */
  assert.match(R('index.html'), /nw\.postMessage\(\{ type: 'SKIP_WAITING' \}\)/);
});

test('v491: setview بيقارن بالبصمة المتوقعة expectSig مش بالبصمة اللي جوه الـview', async () => {
  const sb = { console, Date, Math, JSON, Promise, Object, Array, String, Number, Boolean, isFinite, isNaN, setTimeout, clearTimeout };
  sb.globalThis = sb;
  const m = {};
  sb.localStorage = { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, key: i => Object.keys(m)[i], get length() { return Object.keys(m).length; } };
  sb.indexedDB = null; sb.navigator = { storage: { persist: () => Promise.resolve(true) } };
  vm.createContext(sb);
  for (const f of ['store.js', 'calc.js']) vm.runInContext(R(f), sb, { filename: f });
  const sent = []; sb.self = sb; sb.postMessage = x => sent.push(x); sb.importScripts = () => { };
  vm.runInContext(R('data-worker.js'), sb, { filename: 'data-worker.js' });
  const view = sb.HSX_CALC.buildView({ customers: [{ code: '1', name: 'عميل', balance: 10 }] }, { dataSig: 'SIG-A' });
  sb.onmessage({ data: { type: 'setview', view: view } });
  await new Promise(r => setTimeout(r, 30));
  assert.ok(sent.some(x => x.type === 'viewskip'), 'قبل view من غير بصمة متوقعة');
  sb.onmessage({ data: { type: 'setview', view: view, expectSig: 'SIG-B' } });
  await new Promise(r => setTimeout(r, 30));
  assert.equal(await sb.HSX_STORE.get('view'), null, 'قبل view ببصمة غلط');
  sb.onmessage({ data: { type: 'setview', view: view, expectSig: 'SIG-A' } });
  await new Promise(r => setTimeout(r, 30));
  const saved = await sb.HSX_STORE.get('view');
  assert.ok(saved && saved.dataSig === 'SIG-A', 'البصمة الصح مااتقبلتش');
});

test('v491: ليبلات شاشة الدخول مربوطة بالحقول والتليفون autocomplete=tel', () => {
  const hsx = R('hsx7.js');
  assert.match(hsx, /<label for="hsxAuthEmail"/);
  assert.match(hsx, /<label for="hsxAuthPw"/);
  assert.match(hsx, /<label for="hsxAuthName"/);
  assert.match(hsx, /<label for="hsxAuthPhone"/);
  assert.match(hsx, /id="hsxAuthPhone"[^>]*autocomplete="tel"/);
  assert.match(hsx, /id="hsxAuthName"[^>]*autocomplete="name"/);
  assert.ok(!/id="hsxAuthPhone"[^>]*autocomplete="username"/.test(hsx), 'التليفون شايل username');
  const sh = R('hsx-shell.js');
  assert.match(sh, /<label for="shellAuthEmail"/);
  assert.match(sh, /<label for="shellAuthPw"/);
});
