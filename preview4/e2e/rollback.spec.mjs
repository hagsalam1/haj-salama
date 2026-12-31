/* v684: زرار «رجوع للرفعة السابقة» بيظهر بس لما فيه رفعة سابقة محفوظة في الميتا. */
import { test, expect } from '@playwright/test';

test('v684: زرار الرجوع للرفعة السابقة', async ({ page }) => {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._rollbackBtn), null, { timeout: 60000 });
  const r = await page.evaluate(() => ({
    withPrev: window.HSX._rollbackBtn({ uploadId: 'cur1', keepPrev: { id: 'prev9', at: Date.now() } }),
    noPrev: window.HSX._rollbackBtn({ uploadId: 'cur1' }),
    emptyPrev: window.HSX._rollbackBtn({ uploadId: 'cur1', keepPrev: {} }),
    noMeta: window.HSX._rollbackBtn(null)
  }));
  console.log('ROLLBACK', JSON.stringify(r));
  expect(r.withPrev).toContain('hsxSnapRollback');
  expect(r.withPrev).toContain('رجوع للرفعة السابقة');
  expect(r.noPrev).toBe('');
  expect(r.emptyPrev).toBe('');
  expect(r.noMeta).toBe('');
});

test('v683: مهل التنزيل معلنة وقصيرة', async ({ page }) => {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._dlWatchdog), null, { timeout: 60000 });
  const w = await page.evaluate(() => window.HSX._dlWatchdog());
  console.log('DL_WATCHDOG', JSON.stringify(w));
  expect(w.slow).toBe(25000);
  expect(w.hard).toBe(60000);
});
