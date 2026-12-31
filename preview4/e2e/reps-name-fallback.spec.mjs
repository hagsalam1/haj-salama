/* v690: العدّ على كل صفوف البيع، والمندوب بالكود أولًا ثم اسم البائع.
   الصفوف اللي كودها فاضي واسم البائع مكتوب لازم تتحسب على صاحب الاسم
   (11 فاتورة في 29/12 = 52,585 كانت بتسقط). */
import { test, expect } from '@playwright/test';

test('v690: المندوب بالكود ثم بالاسم — والصفوف بلا كود بتتحسب', async ({ page }) => {
  await page.goto('/e2e/harness.html');
  await page.waitForFunction(() => !!(window.HSX && window.HSX._repFileAgg), null, { timeout: 60000 });
  const r = await page.evaluate(async () => {
    try {
      const uid = window.HSX._adminUid ? window.HSX._adminUid() : '';
      window.HSXA.user = { uid: uid }; window.HSXA.me = { status: 'approved' };
      window.HSXA.ready = true; window.HSXA.guest = false;
    } catch (e) {}
    const g = document.getElementById('hsxAuthGate'); if (g) g.remove();
    const D = {
      meta: { ok: true, day: '2026-12-30' },
      customers: [], items: [], openings: [], suppliers: [], payments: [],
      ext: { employees: [{ code: 1, name: 'الشيخ رمضان' }, { code: 5, name: 'محمد سلامة' }] },
      invoices: [
        { number: '1', kind: 'sale', date: '2026-12-29', total: 1000, paid: 1000, delegate_code: '5' },
        { number: '2', kind: 'sale', date: '2026-12-29', total: 2000, paid: 0, delegate_code: '' , delegate_name: 'محمد سلامة' },
        { number: '3', kind: 'sale', date: '2026-12-29', total: 3000, paid: 500, delegate_code: '' , delegate_name: 'الشيخ رمضان' },
        { number: '4', kind: 'sale', date: '2026-12-29', total: 4000, paid: 0, delegate_code: '' },
        { number: '5', kind: 'saleback', date: '2026-12-29', total: 700, paid: 700, delegate_code: '' }
      ]
    };
    window.HSBI_USE_DATA(D, 'local-file');
    const agg = window.HSX._repFileAgg();
    return {
      all: agg.all,
      list: (agg.list || []).map((o) => ({ name: o.name, n: o.invoices, s: o.sales, p: o.paid, r: o.returns }))
    };
  });
  console.log('REPS_NAME', JSON.stringify(r));
  const m = r.list.filter((o) => o.name === 'محمد سلامة')[0] || {};
  const s = r.list.filter((o) => o.name === 'الشيخ رمضان')[0] || {};
  const none = r.list.filter((o) => o.name === 'بدون مندوب')[0] || {};
  expect(r.all.invoices).toBe(4);          /* 4 صفوف بيع، المرتجع مستبعد */
  expect(m.n).toBe(2);                     /* واحد بالكود + واحد بالاسم */
  expect(m.s).toBe(3000);
  expect(s.n).toBe(1);
  expect(s.s).toBe(3000);
  expect(none.n).toBe(1);                  /* صف بلا كود وبلا اسم */
  expect(Math.round(r.all.returns)).toBe(700);
});
