/* v377 — نقل مخزن الصفوف القديم (hsx-src-v1) لقاعدة crm-v2. */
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
    get length() { return Object.keys(m).length; }
  };
}
function env() {
  const sb = { console, Date, Math, JSON, Promise, Object, Array, String, Number, Boolean, isFinite, isNaN, setTimeout, clearTimeout, URLSearchParams };
  sb.globalThis = sb;
  sb.localStorage = fakeLocal();
  sb.indexedDB = null;
  sb.navigator = { storage: { persist: () => Promise.resolve(true) } };
  vm.createContext(sb);
  for (const f of ['store.js', 'migrate.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
  return sb;
}

test('count بيعد صفوف الشكل بتاعنا', () => {
  const sb = env();
  assert.equal(sb.HSX_MIGRATE.count([1, 2, 3]), 3);
  assert.equal(sb.HSX_MIGRATE.count({ rows: { a: [1, 2], b: [3] } }), 3);
  assert.equal(sb.HSX_MIGRATE.count(null), 0);
  assert.equal(sb.HSX_MIGRATE.count('{"a":[1,2]}'), 2);
});

test('strict بيرفض الأنواع اللي مش بتتحفظ في JSON', () => {
  const sb = env();
  /* الـMap لازم يتعمل جوه نفس السياق، وإلا instanceof بيختلف بين العالمين. */
  const withMap = vm.runInContext('({ m: new Map() })', sb);
  assert.throws(() => sb.HSX_MIGRATE.strict(withMap), /JSON/);
  assert.equal(sb.HSX_MIGRATE.strict({ a: [1, 'ب'] }), '{"a":[1,"ب"]}');
});

test('saveSrc بيكتب ويعلّم العلامة، وloadSrc بيقرا من crm-v2', async () => {
  const sb = env();
  const rows = { customers: [{ code: '1' }, { code: '2' }], invoices: [{ number: '9' }] };
  assert.equal(await sb.HSX_MIGRATE.saveSrc('rows', rows), true);
  assert.equal(await sb.HSX_STORE.get('src:ok'), true);
  const back = await sb.HSX_MIGRATE.loadSrc();
  assert.equal(sb.HSX_MIGRATE.count(back.rows), 3);
  assert.equal(sb.HSX_MIGRATE.state().from, 'crm-v2');
  assert.equal(sb.HSX_MIGRATE.state().ok, true);
});

test('من غير أي بيانات: loadSrc بيرجع null ومفيش كسر', async () => {
  const sb = env();
  const back = await sb.HSX_MIGRATE.loadSrc();
  assert.equal(back, null);
  assert.equal(sb.HSX_MIGRATE.state().from, 'none');
  assert.equal(sb.HSX_MIGRATE.state().ok, false);
});

test('flag(db) بيحوّل القراءة لـcrm-v2، والكتابة بتحصل في الاتنين', async () => {
  const sb = env();
  sb.location = { search: '?ff=db' };
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'flags.js'), 'utf8'), sb, { filename: 'flags.js' });
  assert.equal(sb.HSX_FLAGS.flag('db'), true);
  assert.equal(sb.HSX_FLAGS.flag('unified'), false);
  const oldWrites = [];
  const ok = await sb.HSX_MIGRATE.writeSrc('rows', { customers: [{ code: '7' }] }, (k, v) => { oldWrites.push(k); return true; });
  assert.equal(ok, true);
  assert.deepEqual(oldWrites, ['rows'], 'الكتابة القديمة لازم تفضل شغالة');
  const fromNew = await sb.HSX_MIGRATE.getSrc(() => ({ customers: [] }));
  assert.equal(sb.HSX_MIGRATE.count(fromNew.rows), 1);
});
