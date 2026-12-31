/* v668: «سداد نقدي» رقم أو «غير متاح» + السبب — مش «بيتحسب…» للأبد. */
import { test, expect } from '@playwright/test';

async function boot(page) {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._renderCustomers && window.HSX._cashVal), null, { timeout: 60000 });
  return await page.evaluate(async () => {
    try {
      const uid = window.HSX._adminUid ? window.HSX._adminUid() : '';
      window.HSXA.user = { uid: uid }; window.HSXA.me = { status: 'approved' };
      window.HSXA.ready = true; window.HSXA.guest = false;
    } catch (e) {}
    const g = document.getElementById('hsxAuthGate'); if (g) g.remove();
    const p = await (await fetch('/e2e/fixture.json')).json();
    const bak = window.HSX._hydrateBak(p.bak);
    const raw = { meta: bak.meta, customers: bak.customers, items: bak.items, invoices: bak.invoices,
      openings: bak.openings, ext: bak.ext, suppliers: bak.suppliers || [], employees: bak.employees || [], payments: [] };
    const D = window.HSBI_DATASET.shape(raw, { filename: bak.meta.source });
    window.HSBI_USE_DATA(D, 'local-file');
    ['sales', 'pay', 'debts', 'stock'].forEach(function (k) { window.HSX._srcSet(k, (p.rows && p.rows[k]) || [], []); });
    return { rows: (window.HSX._srcGet().rows.sales || []).length };
  });
}

test('v668: كارت «سداد نقدي» بيطلع رقم مش «بيتحسب…»', async ({ page }) => {
  const info = await boot(page);
  const r = await page.evaluate(async () => {
    window.HSX._renderCustomers();
    await new Promise(function (r2) { setTimeout(r2, 1600); });
    window.HSX._renderCustomers();
    await new Promise(function (r3) { setTimeout(r3, 5000); });
    const el = document.getElementById('hsxCashTag');
    return { tag: el ? el.textContent : '(مفيش كارت)', val: window.HSX._cashVal(), bodyLen: document.body.innerText.length };
  });
  console.log('CASH_TAG', JSON.stringify(r), 'VAL', JSON.stringify(info));
  expect(r.tag).not.toContain('بيتحسب');
  expect(/سداد نقدي: (\d|غير متاح)/.test(r.tag)).toBe(true);
});
