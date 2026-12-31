/* v388 — تخزين التركيب المطبَّع في crm-v2 (بصمة + نسخة كود). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');

function fakeLocal() {
  const m = {};
  return { getItem: k => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, key: i => Object.keys(m)[i], get length() { return Object.keys(m).length; } };
}
function env() {
  const sb = { console, Date, Math, JSON, Promise, Object, Array, String, Number, Boolean, isFinite, isNaN, setTimeout, clearTimeout, URLSearchParams };
  sb.globalThis = sb;
  sb.localStorage = fakeLocal();
  sb.indexedDB = null;
  sb.navigator = { storage: { persist: () => Promise.resolve(true) } };
  sb.HSX = { _version: 'v388' };
  vm.createContext(sb);
  for (const f of ['store.js', 'store-cache.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
  return sb;
}
const mkData = (n, day) => ({ meta: { filename: 'x.bak', day }, customers: [{ code: '1' }], invoices: Array.from({ length: n }, (_, i) => ({ number: String(i), date: day, total: 100 + i })), payments: [], suppliers: [], items: [], openings: [] });

test('نفس البيانات = نفس البصمة، وأي تغيير = بصمة مختلفة', () => {
  const sb = env();
  const a = sb.HSX_STORE_CACHE.fingerprint(mkData(10, '2026-12-26'));
  const b = sb.HSX_STORE_CACHE.fingerprint(mkData(10, '2026-12-26'));
  const c = sb.HSX_STORE_CACHE.fingerprint(mkData(11, '2026-12-26'));
  const d = sb.HSX_STORE_CACHE.fingerprint(mkData(10, '2026-12-27'));
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, d);
});

test('تخزين وقراءة التركيب المطبَّع بنفس البصمة والنسخة', async () => {
  const sb = env();
  const fp = sb.HSX_STORE_CACHE.fingerprint(mkData(5, '2026-12-26'));
  assert.equal(await sb.HSX_STORE_CACHE.save(fp, { invoices: [1, 2, 3] }), true);
  const back = await sb.HSX_STORE_CACHE.load(fp);
  assert.equal(JSON.stringify(back), JSON.stringify({ invoices: [1, 2, 3] }));
});

test('بصمة مختلفة أو نسخة كود مختلفة = مفيش قراءة', async () => {
  const sb = env();
  const fp = sb.HSX_STORE_CACHE.fingerprint(mkData(5, '2026-12-26'));
  await sb.HSX_STORE_CACHE.save(fp, { a: 1 });
  assert.equal(await sb.HSX_STORE_CACHE.load('مختلفة'), null);
  assert.equal(await sb.HSX_STORE_CACHE.load(fp, 'v999/0'), null);
  assert.ok(await sb.HSX_STORE_CACHE.load(fp));
});

test('clear بيمسح المخزون', async () => {
  const sb = env();
  const fp = sb.HSX_STORE_CACHE.fingerprint(mkData(3, '2026-12-26'));
  await sb.HSX_STORE_CACHE.save(fp, { a: 1 });
  await sb.HSX_STORE_CACHE.clear();
  assert.equal(await sb.HSX_STORE_CACHE.load(fp), null);
});
