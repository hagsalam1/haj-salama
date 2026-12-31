/* v266 — اختبار انحدار دائم على الصفحة **المبنية** (min) في متصفح حقيقي.
   الهدف: أي ReferenceError أو خطأ كونسول يوقّع الاختبار فورًا.
   (خطأ «F is not defined» عدّى 236 اختبار وحدة ومحدش شافه.) */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = process.env.HSX_ROOT ? path.resolve(process.env.HSX_ROOT) : path.join(__dirname, '..');
const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
let puppeteer = null;
try { puppeteer = require('puppeteer-core'); } catch (e) { puppeteer = null; }

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml' };

function serve() {
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(String(q.url || '/').split('?')[0]);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('nf'); return; }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  });
  return new Promise(res => srv.listen(0, '127.0.0.1', () => res(srv)));
}

/* HSX_URL=https://…  يشغّل نفس الاختبار على صفحة منشورة حقيقية بدل النسخة المحلية. */
const LIVE_URL = process.env.HSX_URL || '';

test('الصفحة المبنية (min) بتفتح من غير أي خطأ كونسول أو ReferenceError', { skip: (!puppeteer || !CHROME) ? 'مفيش متصفح في البيئة' : false }, async () => {
  const srv = LIVE_URL ? null : await serve();
  const port = srv ? srv.address().port : 0;
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const errors = [];
  try {
    const page = await b.newPage();
    page.on('pageerror', e => errors.push('pageerror: ' + String(e && e.message || e)));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await page.goto(LIVE_URL || ('http://127.0.0.1:' + port + '/index.html'), { waitUntil: 'networkidle2', timeout: 60000 });
    /* v607: الزائر الجديد بيشوف شاشة الدخول الأول، والمحرك بيتحمّل بعد أول لمسة
       على الفورم — الاختبار بيعمل نفس اللي بيعمله المستخدم. */
    try { await page.waitForSelector('#shellAuthEmail', { timeout: 4000 }); await page.click('#shellAuthEmail'); } catch (e) { }
    await page.evaluate(() => { try { if (window.__hsxNeedEngine) window.__hsxNeedEngine(); } catch (e) { } });
    await page.waitForFunction('window.HSX && window.HSBI_DATASET', { timeout: 30000 });
    /* الشاشات الأساسية لازم تفتح من غير أخطاء */
    const ok = await page.evaluate(() => {
      var out = { has: !!(window.HSX && window.HSBI_DATASET), views: [] };
      ['customers', 'suppliers', 'debts', 'prices'].forEach(function (k) {
        try { if (window.HSX[k]) { window.HSX[k](); out.views.push(k + ':ok'); } } catch (e) { out.views.push(k + ':' + (e && e.message)); }
      });
      return out;
    });
    assert.equal(ok.has, true);
    ok.views.forEach(v => assert.ok(/ok$/.test(v), 'شاشة فشلت: ' + v));
    /* مسار التنزيل من السحابة — ده اللي كان بيرمي «F is not defined».
       بنشغّله بـFirebase وهمي جوه الصفحة المبنية نفسها. */
    const dl = await page.evaluate(async () => {
      var mk = (d) => ({ exists: () => true, data: () => d });
      var fakeF = {
        doc: function () { return { path: 'company/snapshot/chunks/meta' }; },
        getDoc: function () { return Promise.resolve(mk({ chunks: 1, bytes: 10, at: 1 })); },
        setDoc: function () { return Promise.resolve(); },
        deleteDoc: function () { return Promise.resolve(); },
        serverTimestamp: function () { return 'ts'; }
      };
      try {
        if (!window.HSXA) window.HSXA = {};
        window.HSXA.fb = { F: fakeF, db: { fake: true }, A: {}, app: {} };
        await window.HSX._snapDown({ force: true });
        return 'ok';
      } catch (e) { return String((e && e.message) || e); }
    });
    assert.ok(!/is not defined/.test(dl), 'مسار التنزيل بيرمي ReferenceError: ' + dl);
    /* أخطاء الشبكة الخارجية (CDN) مش من كودنا */
    const real = errors.filter(e => !/firebasejs|gstatic|Failed to load resource|net::ERR/i.test(e));
    assert.deepEqual(real, [], 'أخطاء كونسول في الصفحة المبنية');
  } finally {
    await b.close();
    if (srv) srv.close();
  }
});
