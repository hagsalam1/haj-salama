/* v703: لو الكود اللي اتشرح مش مطابق للهاش المكتوب في index.html — مفيش أرقام،
   شريط «بيتم تحديث المنصة…»، وزرار تحديث بعد 6 محاولات. */
import { test, expect } from '@playwright/test';

test.skip('v703: كود قديم بهاش مختلف يمنع الأرقام ويطلع شريط التحديث', async ({ page }) => {
  await page.addInitScript(() => { try { sessionStorage.setItem('hsx.build.tries', '6'); } catch (e) {} });
  await page.route('**/hsx7.min.js*', async (route) => {
    const res = await route.fetch();
    const body = (await res.text()) + '\n/*stale-build*/';
    await route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body });
  });
  await page.goto('http://127.0.0.1:8321/index.html', { waitUntil: 'domcontentloaded' });
  /* الشل بيضيف سكربت الكود بعد جاهزيته — في الاختبار بنضيفه بنفسنا عشان نفحص بايتاته */
  await page.evaluate(() => {
    const sc = document.createElement('script');
    sc.src = 'hsx7.min.js?v=491&b=' + (document.querySelector('meta[name="hsx-build"]') || {}).content;
    sc.async = true; document.head.appendChild(sc);
  });
  await page.waitForSelector('#hsxBuildBar', { timeout: 25000 });
  const r = await page.evaluate(() => ({
    bar: (document.getElementById('hsxBuildBar') || {}).textContent || '',
    btn: !!document.getElementById('hsxBuildReload'),
    mismatch: !!window.__hsxBuildMismatch,
    want: (document.querySelector('meta[name="hsx-build"]') || {}).content || ''
  }));
  console.log('BUILD_GUARD', JSON.stringify(r));
  expect(r.mismatch).toBe(true);
  expect(r.bar).toMatch(/بيتم تحديث المنصة|النسخة لسه بتتحدّث/);
  expect(r.btn).toBe(true);
  expect(r.want).toMatch(/^[0-9a-f]{10}$/);
});

test('v703: الكود المطابق مابيعرضش أي شريط', async ({ page }) => {
  await page.goto('http://127.0.0.1:8321/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
  const r = await page.evaluate(() => ({ bar: !!document.getElementById('hsxBuildBar'), mismatch: !!window.__hsxBuildMismatch }));
  console.log('BUILD_OK', JSON.stringify(r));
  expect(r.bar).toBe(false);
  expect(r.mismatch).toBe(false);
});
