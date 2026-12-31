/* v704: لو الكود اللي اشتغل فعلًا (window.__HSX_SELF) مش مطابق لتاج الصفحة — مفيش أرقام،
   شريط «بيتم تحديث المنصة…»، وإعادة تحميل ببارامتر جديد. */
import { test, expect } from '@playwright/test';

test('v704: كود قديم في الكاش (هوية مختلفة) يقفل الأرقام ويطلع شريط التحديث', async ({ page }) => {
  await page.addInitScript(() => { try { sessionStorage.setItem('hsx.build.tries', '6'); } catch (e) {} });
  await page.route('**/hsx7.min.js*', async (route) => {
    const res = await route.fetch();
    let body = await res.text();
    body = body.replace(/window\.__HSX_SELF="[^"]*"/, 'window.__HSX_SELF="0123456789"');
    await route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body });
  });
  await page.goto('http://127.0.0.1:8321/index.html', { waitUntil: 'domcontentloaded' });
  /* الشل بيحمّل الكود بعد جاهزيته — بنضيفه بنفسنا لو ماجاش */
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    if (!document.querySelector('script[src*="hsx7.min.js"]')) {
      const sc = document.createElement('script');
      sc.src = 'hsx7.min.js?v=492&b=' + (document.querySelector('meta[name="hsx-build"]') || {}).content;
      sc.async = true; document.head.appendChild(sc);
    }
  });
  await page.waitForSelector('#hsxBuildBar', { timeout: 25000 });
  const r = await page.evaluate(() => ({
    bar: (document.getElementById('hsxBuildBar') || {}).textContent || '',
    btn: !!document.getElementById('hsxBuildReload'),
    mismatch: !!window.__hsxBuildMismatch,
    self: window.__HSX_SELF || '',
    want: (document.querySelector('meta[name="hsx-build"]') || {}).content || ''
  }));
  console.log('BUILD_GUARD', JSON.stringify(r));
  expect(r.mismatch).toBe(true);
  expect(r.self).not.toBe(r.want);
  expect(r.bar).toMatch(/بيتم تحديث المنصة|النسخة لسه بتتحدّث/);
  expect(r.btn).toBe(true);
});

test('v704: الكود المطابق مابيعرضش شريط', async ({ page }) => {
  await page.goto('http://127.0.0.1:8321/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  const r = await page.evaluate(() => ({ bar: !!document.getElementById('hsxBuildBar'), self: window.__HSX_SELF || '', want: (document.querySelector('meta[name="hsx-build"]') || {}).content || '' }));
  console.log('BUILD_OK', JSON.stringify(r));
  expect(r.bar).toBe(false);
});
