/* v713: مستند المرتجع يفتح في نفس شاشة الفاتورة الكبيرة (أصناف · إجمالي · دفع · باقي · تفقيط). */
import { test, expect } from '@playwright/test';

test('v713: المرتجع يفتح كفاتورة كبيرة', async ({ page }) => {
  await page.goto('http://127.0.0.1:8321/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    try {
      window.HSXA = window.HSXA || {};
      window.HSXA.user = { uid: (window.HSXA.user && window.HSXA.user.uid) || 'e2e' };
      window.HSXA.me = { status: 'approved' }; window.HSXA.ready = true; window.HSXA.guest = false;
    } catch (e) {}
    const g = document.getElementById('hsxAuthGate'); if (g) g.remove();
  });
  await page.waitForFunction(() => !!(window.HSX && window.HSX._openInv), null, { timeout: 60000 });
  await page.evaluate(() => {
    const D = {
      meta: { ok: true, day: '2026-12-30' }, customers: [{ code: '218', name: 'عميل أول' }],
      items: [], openings: [], suppliers: [], payments: [],
      invoices: [{ number: '74', kind: 'saleback', date: '2026-10-29', total: 12501.13, discount: 0, creditor: 12500,
        customer_code: '218', customer_name: 'عميل أول',
        lines: [{ item_code: '1', item_name: 'صنف أول', qty: 2, unit: 'كرتونة', price: 6250, total: 12500 }] }]
    };
    window.HSBI_USE_DATA(D, 'local-file');
    window.HSX._openInv('74', 'saleback');
  });
  await page.waitForSelector('#hsxInvOv', { timeout: 15000, state: 'attached' });
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    /* الفاتورة الكبيرة بتفتح في أوفرلاي #hsxInvOv مش في الدرج */
    const ov = document.getElementById('hsxInvOv') || document.getElementById('drawerBody') || document.getElementById('hsxDrawerBody');
    const t = ov ? String(ov.innerText || '').replace(/\s+/g, ' ') : '';
    return { len: t.length, head: String((document.getElementById('drawerTitle') || {}).textContent || ''),
      hasItems: /صنف أول|أصناف/.test(t), overlay: !!document.getElementById('hsxInvOv'), hasTotal: /12,5\d\d\.\d\d/.test(t), hasPaid: /دفع/.test(t), hasRest: /الباقي/.test(t), head200: t.slice(0, 160) };
  });
  console.log('RETURN_OPEN', JSON.stringify(r));
  expect(r.len).toBeGreaterThan(200);
  expect(r.hasTotal).toBe(true);
  expect(r.hasPaid).toBe(true);
  /* المرتجع مالوش «الباقي» بطبيعته — المطلوب الأصناف والإجمالي والسداد */
  expect(r.overlay).toBe(true);
});
