/* v706: مصدر واحد للأرقام — figAll() بيرجّع t للمرتجع، والطبقة hsxSyncFigures()
   بتكتب نفس القيمة في الشاشة. */
import { test, expect } from '@playwright/test';

test('v706: fig returns/ net / repReturns من مصدر واحد', async ({ page }) => {
  await page.goto('http://127.0.0.1:8321/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    try {
      window.HSXA = window.HSXA || {};
      window.HSXA.user = { uid: window.HSXA.user && window.HSXA.user.uid || 'e2e' };
      window.HSXA.me = { status: 'approved' }; window.HSXA.ready = true; window.HSXA.guest = false;
    } catch (e) {}
    const g = document.getElementById('hsxAuthGate'); if (g) g.remove();
  });
  await page.waitForFunction(() => !!(window.HSX && window.HSX.fig), null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const D = {
      meta: { ok: true, day: '2026-12-30' }, customers: [], items: [], openings: [], suppliers: [], payments: [],
      ext: { employees: [{ code: 5, name: 'محمد سلامة' }] },
      invoices: [
        { number: '1', kind: 'sale', date: '2026-12-29', total: 1000, discount: 100, paid: 400, delegate_code: '5' },
        { number: '2', kind: 'sale', date: '2026-12-29', total: 2000, discount: 0, paid: 0, delegate_code: '5' },
        /* مرتجع: الإجمالي 12,501.13 والمسجل 12,500.00 — لازم يتحسب t */
        { number: '74', kind: 'saleback', date: '2026-12-29', total: 12501.13, discount: 0, creditor: 12500, delegate_code: '5' }
      ]
    };
    window.HSBI_USE_DATA(D, 'local-file');
    const f = window.HSX.fig.all();
    const synced = window.HSX._figSync ? window.HSX._figSync() : -1;
    return { sales: f.sales, returns: f.returns, net: f.net, field: window.HSX.fig.returnsField(), rep: window.HSX.fig.repReturns(), synced, log: (window.__figSyncLog || []).slice(0, 3) };
  });
  console.log('FIG', JSON.stringify(r));
  expect(r.field).toBe('cr');
  expect(r.sales).toBe(2900);           /* 900 + 2000 */
  expect(r.returns).toBe(12500);        /* cr المُرحَّل (قرار المالك 31/12) */
  expect(r.net).toBe(2900 - 12500);
  expect(r.rep['محمد سلامة']).toBe(12500);
  expect(r.synced).toBeGreaterThanOrEqual(0);
});
