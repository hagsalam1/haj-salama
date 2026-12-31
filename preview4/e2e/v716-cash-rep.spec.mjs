/* v716: (1) كارت «سداد نقدي» على البناء الحقيقي بيتحدّث لما figCash يبقى متاح — من غير
   ما نعيد رسم الشاشة (الكارت كان بيتولد من كاش وبيفضل «غير متاح»).
   (2) كروت المناديب: مرتجعات كل كارت = figReturns للمندوب، والصافي = مبيعات − مرتجعات. */
import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:8321';

async function boot(page) {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    try {
      window.HSXA = window.HSXA || {};
      window.HSXA.user = { uid: 'e2e-uid' }; window.HSXA.me = { status: 'approved' };
      window.HSXA.ready = true; window.HSXA.guest = false;
    } catch (e) {}
    const g = document.getElementById('hsxAuthGate'); if (g) g.remove();
  });
  await page.waitForFunction(() => !!(window.HSX && window.HSX._cashVal && window.HSX.fig), null, { timeout: 60000 });
  await page.evaluate(() => {
    const g = document.getElementById('hsxAuthGate'); if (g) g.remove();
    const D = {
      meta: { ok: true, day: '2026-12-30' },
      customers: [{ code: '101', name: 'عميل أول' }], items: [], openings: [], suppliers: [], payments: [],
      ext: { employees: [{ code: 5, name: 'محمد سلامة' }] },
      invoices: [
        { number: '9001', kind: 'sale', date: '2026-12-29', total: 1000, discount: 100, paid: 400, delegate_code: '5', delegate_name: 'محمد سلامة' },
        { number: '9002', kind: 'sale', date: '2026-12-29', total: 2000, discount: 0, paid: 0, delegate_code: '5', delegate_name: 'محمد سلامة' },
        { number: '9003', kind: 'saleback', date: '2026-12-29', total: 300, discount: 0, paid: 0, cr: 300, delegate_code: '5', delegate_name: 'محمد سلامة' }
      ]
    };
    window.HSBI_USE_DATA(D, 'local-file');
  });
}

test('v716: كارت السداد بيتحدّث لما figCash يبقى متاح من غير إعادة رسم', async ({ page }) => {
  await boot(page);
  /* الكارت بيتولد نص «غير متاح» وقت الرسم؛ figCash بيقرا _custTotals وقت الكتابة.
     بنحاكي الحالة اللي على اللايف: الرقم يوصل بعد ما الكارت اترسم. */
  const before = await page.evaluate(() => {
    const el = document.createElement('span');
    el.id = 'hsxCashTag';
    el.textContent = 'سداد نقدي: غير متاح — الحساب لسه ماجاش';
    document.body.appendChild(el);
    return String(el.textContent).trim();
  });
  const after = await page.evaluate(async () => {
    const real = window.HSX._custTotals;
    window.HSX._custTotals = function () { return { cash: 5591015.02 }; };
    await new Promise((r) => setTimeout(r, 3500));
    const el = document.getElementById('hsxCashTag');
    const txt = el ? String(el.textContent || '').trim() : '(مفيش كارت)';
    window.HSX._custTotals = real;
    return txt;
  });
  console.log('V716_CASH', JSON.stringify({ before, after }));
  expect(before).toContain('سداد نقدي');
  expect(before).not.toContain('بيتحسب');
  expect(after).toContain('5,591,015.02');
});

test('v716: مرتجعات كروت المناديب = figReturns للمندوب، والصافي = مبيعات − مرتجعات', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { try { window.HSX._go('reps'); } catch (e) {} });
  await page.waitForFunction(() => document.querySelectorAll('.hsx-rep-summary').length > 0, null, { timeout: 45000 });
  const r = await page.evaluate(() => {
    const cards = Array.prototype.slice.call(document.querySelectorAll('.hsx-rep-summary'));
    const map = window.HSX.fig.repReturns() || {};
    const pick = (c, label) => {
      const d = Array.prototype.slice.call(c.querySelectorAll('.hsx-kpis > div'))
        .filter((x) => { const s = x.querySelector('span'); return s && s.textContent.trim() === label; })[0];
      const b = d ? d.querySelector('b') : null;
      return b ? b.textContent.trim() : null;
    };
    return {
      map: map,
      rows: cards.map((c) => ({
        name: ((c.querySelector('.hsx-card-h span') || {}).textContent || '').trim(),
        sales: pick(c, 'إجمالي المبيعات'), returns: pick(c, 'مرتجعات'), net: pick(c, 'صافي المبيعات')
      }))
    };
  });
  console.log('V716_REPS', JSON.stringify(r));
  expect(r.rows.length).toBeGreaterThan(0);
  const n = (s) => Number(String(s || '').replace(/[^\d.\-]/g, ''));
  let checked = 0;
  for (const row of r.rows) {
    const want = r.map[row.name];
    if (want == null) continue;
    checked++;
    expect(Math.abs(n(row.returns) - Number(want))).toBeLessThan(0.02);
    expect(Math.abs(n(row.net) - (n(row.sales) - n(row.returns)))).toBeLessThan(0.05);
    if (Number(want) > 0) expect(n(row.returns)).toBeGreaterThan(0);
  }
  expect(checked).toBeGreaterThan(0);
});
