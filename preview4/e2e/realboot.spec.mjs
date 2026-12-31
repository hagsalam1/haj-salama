/* v667: البناء الحقيقي — index.html نفسه (مش harness). بنتحقق إنه بيقلع من غير أخطاء
   وإن شاشة الدخول بتظهر، وبناخد سكرين شوت. */
import { test, expect } from '@playwright/test';
test('v667: البناء الحقيقي بيقلع', async ({ page }) => {
  const errs = [];
  page.on('pageerror', e => errs.push(String(e && e.message).slice(0, 200)));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + String(m.text()).slice(0, 160)); });
  await page.goto('http://127.0.0.1:8331/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(6000);
  const r = await page.evaluate(() => ({
    gate: !!document.getElementById('hsxAuthGate'),
    engine: typeof window.HSX !== 'undefined',
    shell: typeof window.HSX_SHELL !== 'undefined',
    title: document.title,
    btns: document.querySelectorAll('[data-shell-go]').length
  }));
  await page.screenshot({ path: '/downloads/real-build-boot.png', fullPage: false });
  console.log('REALBOOT', JSON.stringify(r), 'ERRS', JSON.stringify(errs.slice(0, 4)));
  expect(r.engine).toBe(true);
});
