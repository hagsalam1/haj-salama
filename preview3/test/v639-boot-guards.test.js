/* v639 (طلب المراجع 31/12): حراسة الإقلاع — إعادة تحميل واحدة لكل جلسة،
   وزرار «حاول تاني» جوّه شريط الأوفلاين، وموديول الطباعة متكاش أوفلاين.
   التيستات دي بتنفّذ السلوك مش بتطابق نص الملف. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function readF(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }

/* يستخرج جسم دالة متوازنة الأقواس من نص */
function extractFn(src, name) {
  const start = src.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'الدالة ' + name + ' موجودة');
  let i = src.indexOf('{', start), depth = 0;
  for (let k = i; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') { depth--; if (depth === 0) return src.slice(start, k + 1); }
  }
  throw new Error('جسم الدالة مش متوازن: ' + name);
}

test('v639: بوابة إعادة التحميل — reload مرة واحدة بس في الجلسة', () => {
  const html = readF('index.html');
  const body = extractFn(html, '__hsxReloadOnce');
  const store = new Map();
  let reloads = 0;
  const warns = [];
  const sessionStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  const location = { reload: () => { reloads++; } };
  const console = { warn: (m) => warns.push(String(m)) };
  const fn = new Function('sessionStorage', 'location', 'console', body + '\nreturn __hsxReloadOnce;')(sessionStorage, location, console);

  assert.equal(fn('controllerchange'), true, 'أول نداء بيعمل reload');
  assert.equal(reloads, 1);
  assert.equal(fn('sw-activated:v500'), false, 'تاني نداء مابيعملش reload');
  assert.equal(fn('controllerchange'), false, 'تالت نداء كمان مابيعملش reload');
  assert.equal(reloads, 1, 'عدد الـreloads فضل 1 — مفيش حلقة');
  assert.equal(warns.length, 2, 'كل نداء متخطّى بيتسجّل');
});

test('v639: بوابة إعادة التحميل — جلسة جديدة = reload جديد', () => {
  const html = readF('index.html');
  const body = extractFn(html, '__hsxReloadOnce');
  let reloads = 0;
  const mk = () => {
    const store = new Map();
    return new Function('sessionStorage', 'location', 'console', body + '\nreturn __hsxReloadOnce;')(
      { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
      { reload: () => { reloads++; } },
      { warn: () => { } }
    );
  };
  assert.equal(mk()('a'), true);
  assert.equal(mk()('b'), true, 'جلسة تانية ليها reload خاص بيها');
  assert.equal(reloads, 2);
});

test('v639: شريط الأوفلاين فيه زرار «حاول تاني» بيعمل محاولة شبكة حقيقية', async () => {
  const src = readF('hsx-shell.js');
  const body = extractFn(src, 'netBarShow');

  const made = [];
  function mkEl(tag) {
    const el = {
      tagName: tag, id: '', type: '', textContent: '', style: { cssText: '', display: '' },
      children: [], disabled: false, onclick: null,
      setAttribute(k, v) { this['attr_' + k] = v; },
      appendChild(c) { this.children.push(c); made.push(c); return c; },
      querySelector() { return null; },
    };
    return el;
  }
  const bar = mkEl('div');
  const doc = {
    createElement: mkEl,
    getElementById: (id) => (id === 'hsxNetBar' ? null : null),
    body: { style: {}, appendChild: (el) => { doc._appended = el; return el; } },
  };
  let fetchCalls = [];
  let fetchResult = { ok: true };
  const root = {
    _hidden: false,
    navigator: { onLine: false },
    location: { origin: 'http://x' },
    fetch: (url, opt) => { fetchCalls.push({ url, opt }); return Promise.resolve(fetchResult); },
    localStorage: { getItem: () => null },
    dispatchEvent: () => { },
    HSX: { _force: () => { root._forced = true; } },
  };
  const $ = (id) => (id === 'hsxNetBar' ? doc._appended || null : null);
  const netBarHide = () => { root._hidden = true; };
  const fn = new Function('root', '$', 'netBarHide', 'document', body + '\nreturn netBarShow;')(root, $, netBarHide, doc);

  fn();
  const el = doc._appended;
  assert.ok(el, 'الشريط اتعمل');
  const btn = el.children.find((c) => c.id === 'hsxNetRetry');
  assert.ok(btn, 'الزرار موجود جوّه الشريط');
  assert.equal(btn.textContent, 'حاول تاني', 'النص عربي قصير');
  assert.equal(typeof btn.onclick, 'function', 'الزرار ليه معالج');

  /* المتصفح بيقول أوفلاين والـSW بيرد من الكاش: المحاولة تفشل والشريط يفضل. */
  btn.onclick();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(root._hidden, false, 'المتصفح بيقول أوفلاين → الشريط فضل ظاهر حتى لو الكاش رد');
  assert.equal(fetchCalls.length, 1);

  root.navigator.onLine = true;   /* الشبكة رجعت */
  btn.disabled = false;
  btn.onclick();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(fetchCalls.length, 2, 'دوسة = محاولة شبكة واحدة');
  assert.ok(fetchCalls[1].url.indexOf('ping=') > 0, 'المحاولة على الشبكة فعلاً (كسر الكاش)');
  assert.equal(fetchCalls[1].opt.cache, 'no-store');
  assert.equal(root._hidden, true, 'نجحت → الشريط اختفى');
  assert.equal(root._forced, true, 'نجحت → البيانات اتحدّثت');

  /* محاولة فاشلة: الشريط يفضل ظاهر والنص يقول لسه مفيش اتصال */
  const el2root = doc._appended;
  const btn2 = el2root.children.find((c) => c.id === 'hsxNetRetry');
  fetchResult = { ok: false };
  root._hidden = false;
  btn2.disabled = false;
  btn2.onclick();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(btn2.textContent, 'لسه مفيش اتصال');
  assert.equal(root._hidden, false, 'فشلت → الشريط فضل ظاهر');
});

test('v639: موديول الطباعة متكاش مع الشل عشان الطباعة تشتغل أوفلاين', () => {
  const sw = readF('sw.js');
  const m = sw.match(/const SHELL_FILES = \[([\s\S]*?)\];/);
  assert.ok(m, 'قائمة ملفات الشل موجودة');
  assert.ok(/['"]hsx-print\.min\.js['"]/.test(m[1]), 'hsx-print.min.js داخل الكاش المقدم');
  assert.ok(fs.existsSync(path.join(ROOT, 'hsx-print.min.js')), 'الملف نفسه موجود في البناء');
});

test('v640: الشريط بيحجز مساحته — الهيدر الـsticky بيتزحزح تحته (بلاغ الموبايل)', () => {
  const src = readF('hsx-shell.js');
  const body = extractFn(src, 'netBarShow');
  const bodyHide = extractFn(src, 'netBarHide');

  const made = [];
  function mkEl(tag) {
    const el = {
      tagName: tag, id: '', type: '', textContent: '', style: { cssText: '', display: '', setProperty() { }, removeProperty() { } },
      children: [], disabled: false, onclick: null, offsetWidth: 40, offsetHeight: 20,
      setAttribute() { }, appendChild(c) { this.children.push(c); made.push(c); return c; },
      getBoundingClientRect() { return { height: 34 }; },
      querySelector() { return null; },
    };
    return el;
  }
  const vars = {}; const classes = new Set();
  const html = {
    style: { setProperty: (k, v) => { vars[k] = v; }, removeProperty: (k) => { delete vars[k]; } },
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
  };
  let injected = null;
  const doc = {
    documentElement: html,
    head: { appendChild: (el) => { injected = el; return el; } },
    createElement: mkEl,
    getElementById: (id) => (id === 'hsxOfflineCss' ? injected : null),
    body: { style: {}, appendChild: (el) => { doc._appended = el; return el; } },
  };
  const root = { _hidden: false, navigator: { onLine: false }, location: { origin: 'http://x' }, localStorage: { getItem: () => null }, document: doc, fetch: () => Promise.resolve({ ok: true }) };
  const $ = () => doc._appended || null;
  const netBarHide = new Function('root', '$', 'document', bodyHide + '\nreturn netBarHide;')(root, $, doc);
  const netBarShow = new Function('root', '$', 'netBarHide', 'document', body + '\nreturn netBarShow;')(root, $, netBarHide, doc);

  netBarShow();
  assert.equal(vars['--hsx-offline-h'], '34px', 'ارتفاع الشريط محجوز في متغير واحد');
  assert.ok(classes.has('hsx-offline'), 'كلاس على html');
  assert.ok(injected && injected.id === 'hsxOfflineCss', 'قاعدة CSS واحدة للتعويض');
  assert.ok(/\.topbar\{top:var\(--hsx-offline-h/.test(injected.textContent), 'الهيدر بيتزحزح بنفس القيمة');
  assert.ok(!/body\{padding-top/.test(injected.textContent), 'مفيش padding على body — الشريط في التدفق');
  assert.ok(/\.sidebar\{top:var\(--hsx-offline-h/.test(injected.textContent), 'الدرج الجانبي كمان');
  /* سطر واحد على الموبايل */
  assert.ok(/white-space:nowrap/.test(doc._appended.style.cssText), 'الشريط في سطر واحد');
  assert.ok(/position:sticky/.test(doc._appended.style.cssText), 'الشريط جزء من التدفق مش fixed');

  netBarHide();
  assert.equal(vars['--hsx-offline-h'], undefined, 'المساحة رجعت لما الشريط يختفي');
  assert.ok(!classes.has('hsx-offline'), 'الكلاس اتشال');
});

test('v641: مؤشر الأوفلاين جوّه الدرج — sticky جوه الدرج مش fixed على الصفحة', () => {
  const src = readF('hsx-shell.js');
  const body = extractFn(src, 'drawerOfflineSync');
  const made = [];
  const mk = (tag) => {
    const el = {
      tagName: tag, id: '', dir: '', textContent: '', children: [], parentNode: null,
      style: { cssText: '' }, setAttribute() { },
      appendChild(c) { this.children.push(c); c.parentNode = this; made.push(c); return c; },
      insertBefore(c, ref) { this.children.unshift(c); c.parentNode = this; made.push(c); return c; },
      removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; },
      querySelector(sel) { return this.children.find((c) => sel === '#' + c.id) || null; },
      get firstChild() { return this.children[0] || null; },
    };
    return el;
  };
  const drawer = mk('div'); drawer.id = 'drawer';
  const classes = new Set(['hsx-offline']);
  const doc = {
    documentElement: { classList: { contains: (c) => classes.has(c) } },
    createElement: mk,
    querySelector: (sel) => (sel === '.drawer' ? drawer : null),
  };
  const fn = new Function('root', 'document', body + '\nreturn drawerOfflineSync;')({ document: doc }, doc);

  fn();
  const strip = drawer.children[0];
  assert.ok(strip && strip.id === 'hsxDrawerOffline', 'المؤشر اتحقن جوّه الدرج');
  assert.ok(/position:sticky/.test(strip.style.cssText), 'sticky جوه الدرج');
  assert.ok(!/position:fixed/.test(strip.style.cssText), 'مش fixed على الصفحة');
  assert.equal(strip.textContent, 'آخر بيانات محفوظة — مفيش اتصال');

  fn();
  assert.equal(drawer.children.filter((c) => c.id === 'hsxDrawerOffline').length, 1, 'مش بيتكرر');

  classes.delete('hsx-offline');
  fn();
  assert.equal(drawer.children.filter((c) => c.id === 'hsxDrawerOffline').length, 0, 'بيتشال لما الشبكة ترجع');
});
