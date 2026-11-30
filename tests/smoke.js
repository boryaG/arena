// Plays full games headlessly at desktop and phone size and fails on any JS error.
// Run: node tests/smoke.js   (screenshots go to tests/out/)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const url = 'file://' + path.resolve(__dirname, '..', 'index.html');
const out = path.join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  let failed = false;
  for (const vp of [{ width: 1200, height: 800, n: 'desktop' }, { width: 390, height: 780, n: 'phone' }]) {
    const page = await browser.newPage({ viewport: vp });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(url + '?quality=low');
    await page.fill('#in-time', '6');
    await page.evaluate(() => { CONFIG.maxRounds = 8; }); // keep test games short
    await page.click('#btn-start');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${vp.n}-choosing.png` });
    await page.click('.card.red');
    await page.waitForTimeout(3400);
    await page.screenshot({ path: `${out}/${vp.n}-outcome.png` });
    await page.waitForSelector('#results:not(.hidden)', { timeout: 400000 });
    await page.screenshot({ path: `${out}/${vp.n}-results.png` });
    const rows = await page.$$eval('#results-list li', (l) => l.length);
    const ok = rows === 10 && errors.length === 0;
    failed ||= !ok;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${vp.n}: ${rows} players in results, errors: ${JSON.stringify(errors)}`);
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
