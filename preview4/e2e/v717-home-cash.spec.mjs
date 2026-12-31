/* v717: كارت «سداد نقدي» في الرئيسية — التسمية والقيمة في خليتين منفصلتين جوه
   #hsaiHomeNums، والقيمة بتيجي «غير متاح — الحساب لسه ماجاش». لازم تتحول لرقم figCash. */
import { test, expect } from '@playwright/test';

test('v717: قيمة كارت السداد في الرئيسية بتتحول لرقم figCash', async ({ page }) => {
  await page.goto('http://127.0.0.1:8321/index.html', { waitUntil: 'domcontentloaded' });
  /* البوابة الأولى: من غير تخطي الدخول المحرك مابيتركّبش */
  await page.evaluate(() => {
    try {
      window.HSXA = window.HSXA || {};
      window.HSXA.user = { uid: 'e2e-uid' }; window.HSXA.me = { status: 'approved' };
      window.HSXA.ready = true; window.HSXA.guest = false;
    } catch (e) {}
    const g = document.getElementById('hsxAuthGate'); if (g) g.remove();
  });
  await page.waitForFunction(() => !!(window.HSX && window.HSX.fig && window.HSX._cashVal), null, { timeout: 60000 });
  const r = await page.evaluate(async () => {
    const grid = document.createElement('div');
    grid.id = 'hsaiHomeNums'; grid.className = 'hsai-kpi-grid';
    const a = document.createElement('div'); a.textContent = 'سداد نقدي';
    const b = document.createElement('div');
    const bb = document.createElement('b'); bb.className = 'c-ok';
    bb.textContent = 'غير متاح — الحساب لسه ماجاش';
    b.appendChild(bb); grid.appendChild(a); grid.appendChild(b);
    document.body.appendChild(grid);
    window.HSX._custTotals = function () { return { cash: 5591015.02 }; };
    await new Promise((res) => setTimeout(res, 4000));
    return { value: String(bb.textContent || '').trim(), id: bb.id || '' };
  });
  console.log('V717_HOME_CASH', JSON.stringify(r));
  expect(r.value).toBe('5,591,015.02');
});
