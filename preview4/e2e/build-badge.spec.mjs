/* v682: بصمة البناء لازم تبان في الفوتر على البناء الحقيقي. */
import { test, expect } from '@playwright/test';

test('v682: الفوتر بيعرض بصمة البناء', async ({ page }) => {
  await page.goto('http://127.0.0.1:8321/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const el = document.getElementById('buildBadge');
    return !!(el && /·/.test(el.textContent || ''));
  }, null, { timeout: 45000 });
  const r = await page.evaluate(() => {
    const el = document.getElementById('buildBadge');
    const src = (document.querySelector('script[src*="b="]') || {}).src || '';
    return { badge: el ? el.textContent : '', src: src };
  });
  await page.screenshot({ path: '/downloads/build-badge.png' });
  console.log('BUILD_BADGE', JSON.stringify(r));
  expect(r.badge).toMatch(/v\d+ · [0-9a-zA-Z]{6,20}/);
  expect(r.src).toContain(r.badge.split(' · ')[1]);
});
