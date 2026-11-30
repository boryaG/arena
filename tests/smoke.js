// Plays the whole app headlessly at desktop and phone size and fails on any JS error:
// first-launch welcome -> lobby -> slot spin -> arena match -> results -> lobby.
// Run: node tests/smoke.js   (screenshots go to tests/out/)
// Uses ?quality=low because the headless browser renders 3D on the CPU.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const url = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?quality=low';
const out = path.join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  let failed = false;
  for (const vp of [{ width: 1200, height: 800, n: 'desktop' }, { width: 390, height: 780, n: 'phone' }]) {
    const page = await browser.newPage({ viewport: vp });
    const errors = [];
    const check = (cond, msg) => { if (!cond) errors.push('CHECK FAILED: ' + msg); };
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(url);

    // first launch: welcome screen
    await page.waitForSelector('#welcome:not(.hidden)');
    check(await page.isDisabled('#btn-welcome'), 'start button disabled without a name');
    await page.fill('#w-name', 'Tester');
    await page.click('#w-animals .ani[data-id="lion"]');
    await page.screenshot({ path: `${out}/${vp.n}-welcome.png` });
    await page.click('#btn-welcome');
    await page.waitForSelector('#lobby:not(.hidden)');
    check(await page.textContent('.js-name') === 'Tester', 'name shown in lobby');
    check(await page.$$eval('.arena-card', (l) => l.length) === 2, 'two arenas');
    check(await page.$$eval('.arena-card.locked', (l) => l.length) === 1, 'second arena locked');
    await page.screenshot({ path: `${out}/${vp.n}-lobby.png` });

    // reload: no welcome screen the second time
    await page.reload();
    await page.waitForSelector('#lobby:not(.hidden)');
    check(await page.evaluate(() => Store.s.settings.time) === 5, 'default decision time is 5s');

    // slot: one spin uses a spin
    await page.click('#btn-slot');
    await page.waitForSelector('#slot:not(.hidden)');
    const before = await page.evaluate(() => Store.s.spins);
    await page.click('#btn-spin');
    await page.waitForFunction(() => !SlotUI.spinning, null, { timeout: 30000 });
    const after = await page.evaluate(() => Store.s.spins);
    check(after === before - 1 || after === before + 4, `spin used (${before} -> ${after})`);
    await page.screenshot({ path: `${out}/${vp.n}-slot.png` });
    await page.click('#slot .js-to-lobby');

    // arena match (6s timer so the slow headless browser can keep up)
    await page.evaluate(() => { Store.s.settings.time = 6; CONFIG.maxRounds = 8; });
    const coins0 = await page.evaluate(() => Store.s.coins);
    await page.click('.arena-card.open');
    await page.waitForSelector('#game:not(.hidden)');
    check(await page.evaluate(() => Store.s.coins) === coins0 - 100, 'entry fee paid');
    await page.waitForTimeout(400);
    await page.click('.card.red');
    await page.waitForTimeout(3400);
    await page.screenshot({ path: `${out}/${vp.n}-outcome.png` });
    await page.waitForSelector('#results:not(.hidden)', { timeout: 400000 });
    await page.screenshot({ path: `${out}/${vp.n}-results.png` });
    const rows = await page.$$eval('#results-list li', (l) => l.length);
    check(rows === 10, `10 players in results (${rows})`);
    await page.click('#btn-lobby');
    await page.waitForSelector('#lobby:not(.hidden)');

    const ok = errors.length === 0;
    failed ||= !ok;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${vp.n}${ok ? '' : ': ' + JSON.stringify(errors)}`);
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
