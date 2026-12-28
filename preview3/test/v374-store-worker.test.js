/* v374 — store.js · calc.js · data-worker.js: التخزين والحساب بره الـmain thread. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function fakeLocal() {
  const m = {};
  return {
    getItem: k => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: k => { delete m[k]; },
    key: i => Object.keys(m)[i],
    get length() { return Object.keys(m).length; },
    _map: m
  };
}

function env() {
  const sb = { console, Date, Math, JSON, Promise, Object, Array, String, Number, Boolean, isFinite, isNaN, setTimeout, clearTimeout };
  sb.globalThis = sb;
  sb.localStorage = fakeLocal();
  sb.indexedDB = null;
  sb.navigator = { storage: { persist: () => Promise.resolve(true) } };
  vm.createContext(sb);
  for (const f of ['store.js', 'calc.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
  return sb;
}

test('store: كتابة وقراءة ومسح (بدون IndexedDB بيرجع localStorage)', async () => {
  const sb = env();
  assert.equal(sb.HSX_STORE.hasIDB(), false);
  assert.equal(await sb.HSX_STORE.set('view', { a: 1, b: 'نص' }), true);
  assert.equal(JSON.stringify(await sb.HSX_STORE.get('view')), JSON.stringify({ a: 1, b: 'نص' }));
  assert.equal(await sb.HSX_STORE.get('مفيش'), null);
  assert.equal(await sb.HSX_STORE.del('view'), true);
  assert.equal(await sb.HSX_STORE.get('view'), null);
  assert.equal(await sb.HSX_STORE.set('x', 1), true);
  assert.equal(await sb.HSX_STORE.clear(), true);
  assert.equal(await sb.HSX_STORE.get('x'), null);
});

test('store: طلب التخزين الدائم بيندا من غير ما يرمي', async () => {
  const sb = env();
  assert.equal(await sb.HSX_STORE.persist(), true);
});

test('calc: buildView بيرجّع إصدار وملخص العملاء', () => {
  const sb = env();
  const view = sb.HSX_CALC.buildView({ customers: [{ code: '1', name: 'عميل أ', balance: 3600 }, { code: '2', name: 'عميل ب', balance: 700.005 }] });
  assert.equal(view.calcVersion, sb.HSX_CALC.CALC_VERSION);
  assert.equal(view.customers.length, 2);
  assert.equal(view.customers[0].id, '1');
  assert.equal(view.customers[1].balance, 700.01);
  assert.equal(view.totals.customers, 2);
  assert.equal(view.totals.balances, 4300.01);
});

test('calc: عرض بإصدار قديم مش طازج', () => {
  const sb = env();
  const v = sb.HSX_CALC.buildView({ customers: [] });
  assert.equal(sb.HSX_CALC.isFresh(v), true);
  v.calcVersion = 0;
  assert.equal(sb.HSX_CALC.isFresh(v), false);
  assert.equal(sb.HSX_CALC.isFresh(null), false);
});

test('worker: boot بيبعت الـview المحفوظ فورًا لو الإصدار مطابق', async () => {
  const sb = env();
  const sent = [];
  sb.self = sb;
  sb.postMessage = m => sent.push(m);
  sb.importScripts = () => { };
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data-worker.js'), 'utf8'), sb, { filename: 'data-worker.js' });
  await sb.HSX_STORE.set('view', sb.HSX_CALC.buildView({ customers: [{ code: '9', name: 'عميل', balance: 100 }] }));
  sb.onmessage({ data: { type: 'boot' } });
  await new Promise(r => setTimeout(r, 30));
  const viewMsg = sent.filter(m => m.type === 'view')[0];
  assert.ok(viewMsg, 'الـview المحفوظ مااتبعتش');
  assert.equal(viewMsg.view.customers[0].id, '9');
  const ready = sent.filter(m => m.type === 'ready')[0];
  assert.ok(ready, 'مفيش ready');
  assert.equal(ready.hasStore, true);
});

test('worker: rows ناقصة ما بتتحفظش · والكاملة بتتحفظ', async () => {
  const sb = env();
  const sent = [];
  sb.self = sb;
  sb.postMessage = m => sent.push(m);
  sb.importScripts = () => { };
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data-worker.js'), 'utf8'), sb, { filename: 'data-worker.js' });
  sb.onmessage({ data: { type: 'rows', rows: { customers: [] } } });
  await new Promise(r => setTimeout(r, 30));
  assert.equal(await sb.HSX_STORE.get('rows'), null, 'صفوف ناقصة اتحفظت');
  sb.onmessage({ data: { type: 'rows', rows: { customers: [{ code: '1' }], invoices: [] } } });
  await new Promise(r => setTimeout(r, 30));
  const rows = await sb.HSX_STORE.get('rows');
  assert.ok(rows && Array.isArray(rows.customers) && rows.customers.length === 1, 'الصفوف الكاملة مااتحفظتش');
  const meta = await sb.HSX_STORE.get('meta');
  assert.equal(meta.complete, true);
  assert.equal(meta.calcVersion, sb.HSX_CALC.CALC_VERSION);
});

test('worker: clear بيمسح كل حاجة (تسجيل الخروج)', async () => {
  const sb = env();
  const sent = [];
  sb.self = sb;
  sb.postMessage = m => sent.push(m);
  sb.importScripts = () => { };
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data-worker.js'), 'utf8'), sb, { filename: 'data-worker.js' });
  await sb.HSX_STORE.set('rows', { customers: [], invoices: [] });
  sb.onmessage({ data: { type: 'clear' } });
  await new Promise(r => setTimeout(r, 30));
  assert.equal(await sb.HSX_STORE.get('rows'), null);
  assert.ok(sent.some(m => m.type === 'cleared'));
});
