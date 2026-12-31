/* v688: قياس تكلفة رسم قايمة العملاء — 24 كارت (وضع الكتابة) مقابل 80 (وضع السكون). */
import { test, expect } from '@playwright/test';

test('v688: تكلفة رسم العملاء 24 مقابل 80', async ({ page }) => {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._custBench), null, { timeout: 60000 });
  const r = await page.evaluate(async () => {
    try {
      const uid = window.HSX._adminUid ? window.HSX._adminUid() : '';
      window.HSXA.user = { uid: uid }; window.HSXA.me = { status: 'approved' };
      window.HSXA.ready = true; window.HSXA.guest = false;
    } catch (e) {}
    const g = document.getElementById('hsxAuthGate'); if (g) g.remove();
    const p = await (await fetch('/e2e/fixture.json')).json();
    const bak = window.HSX._hydrateBak(p.bak);
    const raw = { meta: bak.meta, customers: bak.customers, items: bak.items, invoices: bak.invoices, openings: bak.openings, ext: bak.ext, suppliers: bak.suppliers || [], employees: bak.employees || [], payments: [] };
    const D = window.HSBI_DATASET.shape(raw, { filename: bak.meta.source });
    window.HSBI_USE_DATA(D, 'local-file');
    ['sales', 'pay', 'debts', 'stock'].forEach((k) => window.HSX._srcSet(k, (p.rows && p.rows[k]) || [], []));
    window.HSX._renderCustomers();
    await new Promise((z) => setTimeout(z, 1500));
    const runs = (n) => { const out = []; for (let i = 0; i < 5; i++) out.push(window.HSX._custBench(n)); return out; };
    const a = runs(24), b = runs(80);
    const med = (xs) => xs.map((x) => x.ms).sort((p1, p2) => p1 - p2)[Math.floor(xs.length / 2)];
    return { n24: med(a), n80: med(b), sample24: a[0], sample80: b[0] };
  });
  console.log('CUST_BENCH', JSON.stringify(r));
  expect(r.n80).toBeGreaterThan(0);
  expect(r.n24).toBeLessThanOrEqual(r.n80);
});
