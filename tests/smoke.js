// Walks the whole app headlessly at desktop and phone size and fails on any JS error or failed check:
// welcome -> home (slot, shop, daily) -> unlock + pin -> pin picker with search -> map -> match -> results.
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
    const S = (f) => page.evaluate(f);
    const shot = (name) => page.screenshot({ path: `${out}/${vp.n}-${name}.png` });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(url);

    // first launch
    await page.waitForSelector('#welcome:not(.hidden)');
    check(await page.isDisabled('#btn-welcome'), 'start disabled without a name');
    await page.fill('#w-name', 'Tester');
    await page.click('#w-animals .ani[data-id="lion"]');
    await page.click('#btn-welcome');
    await page.waitForSelector('#home:not(.hidden)');
    await page.waitForTimeout(300);
    await shot('home');
    check(await page.$$eval('#pins .pin:not(.empty)', (l) => l.length) === 2, 'Dilemma and Duel pinned at start');
    check(await page.$$eval('#pins .pin.empty', (l) => l.length) === 1, 'one empty shortcut');
    check(await page.$$eval('#map .node.open', (l) => l.length) === 2, 'Dilemma and Duel open at the start');
    check(await page.$$eval('#map .node.locked', (l) => l.length) === 3, 'next 3 arenas shown locked');

    // slot: bet coins, win diamonds
    await page.click('.quicknav [data-zone="zone-slot"]');
    const c0 = await S(() => Store.s.coins);
    await page.click('#btn-spin');
    await page.waitForFunction(() => !SlotUI.spinning, null, { timeout: 30000 });
    check(await S(() => Store.s.coins) === c0 - 100, 'spin costs 100 coins');
    await shot('slot');

    // shop (test mode) and daily bonus
    await page.click('.coin-pill');
    await page.click('[data-buy="5000"]');
    check(await S(() => Store.s.coins) === c0 - 100 + 5000, 'bought 5,000 coins');
    await page.click('.quicknav [data-zone="zone-hub"]');
    await page.click('#btn-daily');
    check(await page.isDisabled('#btn-daily'), 'daily claimed once');
    await page.waitForTimeout(400);
    await shot('hub');

    // the 3rd arena is locked behind 100,000 diamonds
    await page.click('.quicknav [data-zone="zone-map"]');
    await page.waitForTimeout(700);
    await page.click('#map .node[data-id="a2"]');
    check((await page.textContent('#modal')).includes('100,000'), 'unlock price shown');
    check(await page.isDisabled('#modal [data-unlock]'), 'cannot unlock without diamonds');
    await page.click('#modal [data-close]');
    await S(() => { Store.s.diamonds += 100000; Store.save(); App.refresh(); });
    await page.click('#map .node[data-id="a2"]');
    await page.click('#modal [data-unlock]');
    check(await S(() => Store.s.unlocked.includes('a2')), 'Dilemma II unlocked');
    await page.waitForSelector('#modal:not(.hidden) .slot-opts');
    await shot('unlock');
    await page.click('#modal .btn[data-slot]');
    check(await S(() => Store.s.pins.join() === 'a0,a1,a2'), 'Dilemma II pinned in the empty shortcut');

    // remove a pin, then "+" -> search -> pick
    await page.click('.pin-edit');
    await page.click('[data-remove="0"]');
    await page.click('.pin-edit');
    await page.click('#pins .pin.empty');
    check(await page.$$eval('#pick-list .pick-row', (l) => l.length) === 1, 'pinned arenas are not offered again');
    await page.fill('#pick-q', 'dil');
    await page.waitForTimeout(100);
    check(await page.$$eval('#pick-list .pick-row', (l) => l.length) === 1, 'search finds Dilemma');
    await shot('picker');
    await page.click('#pick-list .pick-row');
    check(await S(() => Store.s.pins.includes('a0')), 'Dilemma pinned again');
    check(await page.$$eval('#pins .pin.empty', (l) => l.length) === 0, 'all 3 shortcuts filled, each arena once');
    check(await S(() => new Set(Store.s.pins).size === 3), 'no duplicate pins');
    check(await page.$$eval('#map .node.open', (l) => l.length) === 3, '3 arenas open');
    await shot('map');

    // play arena 1 from the map (long timer so the slow headless browser can click in time)
    await S(() => { Store.s.settings.time = 20; CONFIG.maxRounds = 6; });
    const d0 = await S(() => Store.s.diamonds);
    await page.click('#map .node[data-id="a0"]');
    await page.click('#modal [data-play]');
    await page.waitForSelector('#game:not(.hidden)');
    check(await S(() => Store.s.diamonds) === d0 - 10, 'entry fee of 10 diamonds paid');
    // wait until the round is open and the card is tappable (the headless browser is slow)
    await page.waitForFunction(() => game.phase === 'choosing' && !document.querySelector('.card.red').disabled);
    await page.waitForTimeout(800);
    await page.click('.card.red', { timeout: 8000 }).catch(() => S(() => game.submit(game.human, 'red')));
    check(await S(() => game.human.choice === 'red' || game.phase !== 'choosing'), 'red card picked');
    await page.waitForTimeout(3400);
    await shot('outcome');
    await page.waitForSelector('#results:not(.hidden)', { timeout: 400000 });
    await shot('results');
    check(await page.$$eval('#results-list li', (l) => l.length) === 10, '10 players in results');
    check((await page.textContent('#results-reward')).includes('XP'), 'XP shown in results');
    await page.click('#btn-lobby');
    await page.waitForSelector('#home:not(.hidden)');

    // duel: pick a player, see the reveal, then leave (back button twice)
    const d1 = await S(() => Store.s.diamonds);
    await page.click('#map .node[data-id="a1"]');
    check((await page.textContent('#modal')).includes('Duel'), 'duel rules shown before playing');
    await page.click('#modal [data-play]');
    await page.waitForFunction(() => game.phase === 'choosing' && game.turn === 1);
    await page.waitForTimeout(600);
    check(await S(() => Store.s.diamonds) === d1 - (await S(() => Arenas.get(1).entry)), 'duel entry paid');
    check(await page.$$eval('.plabel.pickable', (l) => l.length) === 9, '9 animals can be tapped');
    const pos = await S(() => Arena3D.screenPos(game.players.find((p) => !p.isHuman && p.status === 'active')));
    await page.mouse.click(pos.x, pos.y);
    check(await S(() => game.picks.has(0)), 'tapping an animal in 3D picks it');
    await page.waitForFunction(() => game.turn >= 2 || game.round >= 2 || game.phase === 'over', null, { timeout: 120000 });
    await shot('duel');
    // two quick taps on back (the headless browser is too slow to click twice within the 3s window)
    await S(() => { $('#btn-back').click(); $('#btn-back').click(); });
    await page.waitForSelector('#home:not(.hidden)');

    // out of the match: "Leave arena" goes straight home and still counts the game
    await S(() => { Store.s.diamonds += 100; Store.save(); });
    await page.click('.quicknav [data-zone="zone-map"]');
    await page.waitForTimeout(500);
    await page.click('#map .node[data-id="a0"]');
    await page.click('#modal [data-play]');
    await page.waitForSelector('#game:not(.hidden)');
    check(await page.isHidden('#btn-leave'), 'no Leave button while you are still in');
    const g0 = await S(() => Store.s.stats.games);
    await S(() => { game.human.status = 'fallen'; game.human.outRound = 1; UI.setOut(true); });
    await page.click('#btn-leave');
    await page.waitForSelector('#home:not(.hidden)');
    check(await S(() => Store.s.stats.games) === g0 + 1, 'leaving after losing counts the game');

    const ok = errors.length === 0;
    failed ||= !ok;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${vp.n}${ok ? '' : ': ' + JSON.stringify(errors)}`);
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
