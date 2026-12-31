/* v671: بادج المصدر — «من ملف المبيعات — رفعة 30/12» لما فيه صفوف أو رفعة، و«من الباك» غير كده. */
import { test, expect } from '@playwright/test';
test('v671: بادج المصدر', async ({ page }) => {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._srcBadge), null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const before = window.HSX._srcBadge('sales');
    window.HSX._setSnapMeta({ source: '2026-12-30--06_55.bak', day: '2026-12-30', files: { sales: { rows: 7281 } } });
    const withManifest = window.HSX._srcBadge('sales');
    window.HSX._srcSet('sales', [{ seller: 'محمد سلامة', total: 100, paid: 100, date: '2026-12-01' }], []);
    const withRows = window.HSX._srcBadge('sales');
    window.HSX._setSnapMeta(null);
    const stockNo = window.HSX._srcBadge('stock');
    return { before, withManifest, withRows, stockNo };
  });
  console.log('BADGE', JSON.stringify(r));
  expect(r.before).toContain('من الباك');
  expect(r.withManifest).toContain('رفعة 30/12');
  expect(r.withRows).toContain('رفعة 30/12');
  expect(r.stockNo).toContain('من الباك');
});
