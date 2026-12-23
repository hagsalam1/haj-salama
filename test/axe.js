const puppeteer = require('puppeteer-core');
const fs = require('fs');
const BASE = process.env.BASE || 'https://hagsalam1.github.io/haj-salama/preview2/';
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await p.goto(BASE, { waitUntil: 'networkidle2', timeout: 60000 });
  const src = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  await p.evaluate(src);
  const r = await p.evaluate(async () => {
    const res = await window.axe.run(document, { runOnly: ['wcag2a','wcag2aa'] });
    return res.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
  });
  const serious = r.filter(v => v.impact === 'serious' || v.impact === 'critical');
  console.log(JSON.stringify({ total: r.length, serious: serious.length, violations: r }, null, 1));
  await b.close();
  process.exit(serious.length ? 1 : 0);
})().catch(e => { console.error('axe failed:', e.message); process.exit(2); });
