const puppeteer = require('puppeteer-core');
const fs = require('fs');
const BASE = process.env.BASE || 'https://hagsalam1.github.io/haj-salama/preview2/';
const SCREENS = ['home','sales','purchases','prices','inventory','profit','reports'];
(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage','--window-size=390,844','--js-flags=--max-old-space-size=512']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
  page.on('pageerror', e => errors.push('pageerror: ' + String(e && e.message || e).slice(0, 200)));
  page.on('requestfailed', r => errors.push('reqfail: ' + r.url().slice(-40) + ' ' + (r.failure() && r.failure().errorText)));
  page.on('response', r => { if (r.status() >= 400) errors.push('http' + r.status() + ': ' + r.url().slice(-60)); });
  await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(r => setTimeout(r, 2500));
  const out = { errors: [], screens: [], buttons: [], axe: null, views: [] };
  out.views = await page.evaluate(() => Array.from(document.querySelectorAll('[id^="view-"]')).map(e => e.id));
  out.errors = errors.slice();
  const ALL = out.views.map(x => x.replace(/^view-/, ''));
  for (const v of ALL) {
    const res = await page.evaluate((view) => {
      try {
        if (window.HSBI_UI && HSBI_UI.go) HSBI_UI.go(view);
        const el = document.getElementById('view-' + view);
        const visible = el ? !el.hidden && el.offsetParent !== null : false;
        const text = el ? (el.innerText || '').trim() : '';
        const btn = el ? el.querySelectorAll('button').length : 0;
        return { view, visible, chars: text.length, buttons: btn };
      } catch (e) { return { view, error: String(e.message) }; }
    }, v);
    out.screens.push(res);
    await new Promise(r => setTimeout(r, 350));
  }
  // كل أزرار الرئيسية: اضغط وتأكد إن فيه استجابة (تغيير DOM أو فتح درج)
  const clicked = await page.evaluate(async () => {
    const log = [];
    if (window.HSBI_UI && HSBI_UI.go) HSBI_UI.go('home');
    await new Promise(r => setTimeout(r, 400));
    const btns = Array.from(document.querySelectorAll('#view-home button')).slice(0, 12);
    for (const b of btns) {
      const before = document.body.innerHTML.length;
      try { b.click(); } catch (e) {}
      await new Promise(r => setTimeout(r, 150));
      const after = document.body.innerHTML.length;
      log.push({ label: (b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 24), changed: before !== after });
    }
    return log;
  });
  out.buttons = clicked;
  // axe-core
  try {
    const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
    await page.evaluate(axeSrc);
    const axe = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] });
      return r.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help.slice(0, 80) }));
    });
    out.axe = axe;
  } catch (e) { out.axe = 'axe failed: ' + e.message; }
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
