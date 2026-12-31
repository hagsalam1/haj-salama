/* v710: التاج مختلف → شريط تحديث صغير، والمنصة تفضل شغالة (ممنوع الشاشة البيضا). */
import { test, expect } from '@playwright/test';

test('v710: كود قديم = شريط تحديث بس، والمنصة بتفضل ظاهرة', async ({ page }) => {
  await page.route('**/hsx7.min.js*', async (route) => {
    const res = await route.fetch();
    let body = await res.text();
    body = body.replace(/window\.__HSX_SELF="[^"]*"/, 'window.__HSX_SELF="0123456789"');
    await route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body });
  });
  await page.goto('http://127.0.0.1:8321/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    if (!document.querySelector('script[src*="hsx7.min.js"]')) {
      const sc = document.createElement('script');
      sc.src = 'hsx7.min.js?v=494&b=' + (document.querySelector('meta[name="hsx-build"]') || {}).content;
      sc.async = true; document.head.appendChild(sc);
    }
  });
  await page.waitForSelector('#hsxBuildBar', { timeout: 20000 });
  const r = await page.evaluate(() => {
    const bar = document.getElementById('hsxBuildBar');
    const first = document.body.firstElementChild;
    return {
      txt: bar ? bar.textContent : '',
      hasBtn: !!document.getElementById('hsxBuildReload'),
      css: !!document.getElementById('hsxGuardCss'),
      hidden: first ? getComputedStyle(first).visibility : '',
      mismatch: !!window.__hsxBuildMismatch
    };
  });
  console.log('GUARD', JSON.stringify(r));
  expect(r.mismatch).toBe(true);
  expect(r.txt).toMatch(/نسخة جديدة/);
  expect(r.hasBtn).toBe(true);
  expect(r.css).toBe(false);          /* مفيش إخفاء */
  expect(r.hidden).not.toBe('hidden');/* المنصة ظاهرة */
});

test('v710: الكود المطابق مابيعرضش شريط', async ({ page }) => {
  await page.goto('http://127.0.0.1:8321/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  const r = await page.evaluate(() => ({ bar: !!document.getElementById('hsxBuildBar') }));
  console.log('GUARD_OK', JSON.stringify(r));
  expect(r.bar).toBe(false);
});
