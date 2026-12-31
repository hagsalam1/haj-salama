/* v699: (1) أساس المناديب = dr (total − discount) على البناء الحقيقي،
   (2) صف فاتورة في درج المندوب بيفتح الفاتورة بالضغط — على index.html مش harness. */
import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:8321';

test('v699: المناديب على أساس dr + صف الدرج بيفتح الفاتورة (البناء الحقيقي)', async ({ page }) => {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  /* البوابة الأولى: من غير تخطي الدخول الـseam الكامل مابيتركّبش على index.html */
  await page.evaluate(() => {
    try {
      window.HSXA = window.HSXA || {};
      window.HSXA.user = { uid: window.HSXA.user && window.HSXA.user.uid || 'e2e-uid' };
      window.HSXA.me = { status: 'approved' }; window.HSXA.ready = true; window.HSXA.guest = false;
    } catch (e) {}
    const g = document.getElementById('hsxAuthGate'); if (g) g.remove();
  });
  await page.waitForFunction(() => !!(window.HSX && window.HSX._repFileAgg && window.HSX._repDetail), null, { timeout: 60000 });
  await page.evaluate(() => {
    try {
      const uid = window.HSX._adminUid ? window.HSX._adminUid() : '';
      window.HSXA.user = { uid: uid }; window.HSXA.me = { status: 'approved' };
      window.HSXA.ready = true; window.HSXA.guest = false;
    } catch (e) {}
    const g = document.getElementById('hsxAuthGate'); if (g) g.remove();
    const D = {
      meta: { ok: true, day: '2026-12-30' },
      customers: [], items: [], openings: [], suppliers: [], payments: [],
      ext: { employees: [{ code: 5, name: 'محمد سلامة' }] },
      invoices: [
        /* إجمالي 1000 وخصم 100 → المدين 900 */
        { number: '9001', kind: 'sale', date: '2026-12-29', total: 1000, discount: 100, paid: 400, delegate_code: '5', delegate_name: 'محمد سلامة', notes: 'محمد سلامة' },
        /* إجمالي 2000 بدون خصم → المدين 2000 */
        { number: '9002', kind: 'sale', date: '2026-12-29', total: 2000, discount: 0, paid: 0, delegate_code: '5', delegate_name: 'محمد سلامة', notes: 'محمد سلامة' }
      ]
    };
    window.HSBI_USE_DATA(D, 'local-file');
  });
  const agg = await page.evaluate(() => {
    const a = window.HSX._repFileAgg();
    return { all: a.all, list: (a.list || []).map((o) => ({ name: o.name, s: o.sales, n: o.invoices })) };
  });
  console.log('REPS_DR', JSON.stringify(agg));
  expect(agg.all.sales).toBe(2900);                 /* 900 + 2000 = dr، مش 3000 (total) */
  const m = agg.list.filter((o) => o.name === 'محمد سلامة')[0] || {};
  expect(m.s).toBe(2900);

  /* درج المندوب: التفويض لازم يشتغل على أي صف [data-hsx-inv] جوه الدرج.
     بنحط صف بأنفسنا عشان الاختبار مايعتمدش على شكل تحليل المندوب. */
  await page.evaluate(() => { window.HSX._repDetail('محمد سلامة', '', ''); });
  await page.waitForFunction(() => !!document.getElementById('drawerBody'), null, { timeout: 15000 });
  const before = await page.evaluate(() => {
    const b = document.getElementById('drawerBody');
    b.innerHTML = '<table><tbody><tr data-hsx-inv="9001" data-hsx-kind="sale"><td>9001</td></tr></tbody></table>';
    return b.innerHTML.length;
  });
  /* ضغط حقيقي على العنصر من غير ما نستنى ظهور الدرج (الدرج ممكن يكون مخفي في الاختبار) */
  await page.evaluate(() => {
    const tr = document.querySelector('#drawerBody [data-hsx-inv="9001"]');
    if (!tr) throw new Error('صف الاختبار مش موجود');
    tr.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  await page.waitForFunction((n) => {
    const b = document.getElementById('drawerBody');
    return !!(b && b.innerHTML.length !== n && /9001/.test(b.textContent || ''));
  }, before, { timeout: 15000 });
  const after = await page.evaluate(() => {
    const b = document.getElementById('drawerBody');
    return { len: b ? b.innerHTML.length : 0, has: /9001/.test(b ? b.textContent : '') };
  });
  console.log('DRAWER_CLICK', JSON.stringify({ before, after }));
  expect(after.len).not.toBe(before);
  expect(after.has).toBe(true);
});
