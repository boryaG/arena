// Unit tests: save, coin chest, daily bonus, XP/levels, pins, endless arenas and slot payouts.
// Run: node tests/economy.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const mem = {};
const ctx = { localStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) }, Math, Date, JSON };
vm.createContext(ctx);
const src = ['config.js', 'arenas.js', 'store.js', 'slot.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n');
vm.runInContext(src + '\nObject.assign(this, { CONFIG, Store, SlotLogic, SLOT, Arenas });', ctx);
const { Store, SlotLogic, CONFIG, Arenas } = ctx;

let fails = 0;
const check = (name, cond) => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); };

const H = 3600_000, T0 = new Date(2026, 0, 10, 12, 0, 0).getTime();
Store.load(T0);
check('new player: 1,000 coins, 30 diamonds, level 1', Store.s.coins === 1000 && Store.s.diamonds === 30 && Store.s.level === 1);
check('new player has no name yet', Store.isNew());
check('default decision time is 5s', Store.s.settings.time === 5);
check('Dilemma pinned by default', Store.s.pins.join() === 'a0,,');
Store.setProfile('Bo', 'lion');
Store.load(T0);
check('profile is saved', Store.s.name === 'Bo' && Store.s.animal === 'lion');

// coin chest
check('chest is empty at start', Store.chestAmount(T0) === 0);
check('chest has 500 after 2 hours', Store.chestAmount(T0 + 2 * H) === 500);
check('chest caps at 2,500 (5 refills)', Store.chestAmount(T0 + 48 * H) === 2500);
check('next refill in 1h after 3h', Store.chestNextMs(T0 + 3 * H) === H);
const c0 = Store.s.coins;
check('collect after 5h gives 1,000', Store.collectChest(T0 + 5 * H) === 1000 && Store.s.coins === c0 + 1000);
check('partial progress kept after collecting', Store.chestNextMs(T0 + 5 * H) === H);

// daily bonus
const day = (n) => T0 + n * 24 * H;
check('daily can be claimed', Store.canClaimDaily(day(0)));
let r = Store.claimDaily(day(0));
check('day 1 gives 300 coins', r.streak === 1 && r.coins === 300);
check('only once per day', Store.claimDaily(day(0)) === null);
r = Store.claimDaily(day(1));
check('next day continues the streak', r.streak === 2 && r.coins === 500);
r = Store.claimDaily(day(3));
check('missing a day resets the streak', r.streak === 1);
for (let i = 4; i <= 9; i++) r = Store.claimDaily(day(i));
check('day 7 gives 2,500 coins + 20 diamonds', r.streak === 7 && r.coins === 2500 && r.diamonds === 20);

// XP and levels
const lv = Store.addXp(CONFIG.xpNeeded(1) + CONFIG.xpNeeded(2) + 5);
check('enough XP gives 2 levels', lv.join() === '2,3' && Store.s.level === 3 && Store.s.xp === 5);

// the map: exactly two games
check('map has 2 games: Dilemma and Duel', Arenas.all().map((a) => a.name).join() === 'Dilemma,Duel');
check('Dilemma: 10 in, 80 out, open from the start', Arenas.get(0).mode === 'dilemma' && Arenas.get(0).entry === 10 && Arenas.get(0).prize === 80 && Store.isUnlocked(Arenas.get(0)));
const duel = Arenas.byId('a1');
check('Duel costs 100,000 diamonds to unlock', duel.mode === 'duel' && duel.unlockCost === 100000);
check('levels do not unlock Duel', !Store.isUnlocked(duel));
Store.s.diamonds = 99999;
check('cannot unlock with 99,999 diamonds', Store.unlockArena(duel) === false && !Store.isUnlocked(duel) && Store.s.diamonds === 99999);
Store.s.diamonds = 100500;
check('unlock with 100,000 diamonds', Store.unlockArena(duel) === true && Store.isUnlocked(duel) && Store.s.diamonds === 500);
check('unlock only once', Store.unlockArena(duel) === false && Store.s.diamonds === 500);
check('search unlocked arenas', Arenas.search(Store.s.unlocked, 'du').length === 1 && Arenas.search(['a0'], 'duel').length === 0);
check('unknown arena ids are ignored', Arenas.byId('a7') === null);

// pins
Store.setPin(1, 'a1');
check('pin into empty slot', Store.s.pins.join() === 'a0,a1,');
Store.setPin(0, 'a1');
check('pinning again moves it (no duplicates)', Store.s.pins.join() === 'a1,,');
Store.removePin(0);
check('remove pin', Store.emptyPin() === 0);

// slot: pays diamonds, scaled by bet
const g = (rows) => rows.map((x) => x.split(' '));
let o = SlotLogic.payout(g(['crown crown crown', 'heart spade star', 'coin heart spade']), 100);
check('crowns on a line pay 200 diamonds at bet 100', o.gems === 200);
o = SlotLogic.payout(g(['crown crown crown', 'heart spade star', 'coin heart spade']), 500);
check('same win pays 1,000 at bet 500', o.gems === 1000);
o = SlotLogic.payout(g(['gem heart spade', 'star gem heart', 'spade star coin']), 100);
check('scattered diamonds pay 1 each', o.gems === 2 && o.wins.length === 0);
o = SlotLogic.payout(g(['spin heart star', 'star spin heart', 'heart star spin']), 100);
check('3 spin symbols give free spins', o.spins > 0 && o.gems === 0);

let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let total = 0, hits = 0; const N = 200_000;
for (let i = 0; i < N; i++) { const x = SlotLogic.payout(SlotLogic.roll(R), 100).gems; total += x; if (x) hits++; }
check(`a 100-coin spin pays 4-8 diamonds on average (got ${(total / N).toFixed(2)})`, total / N > 4 && total / N < 8);
check(`most spins pay something (got ${Math.round(hits / N * 100)}%)`, hits / N > .5);

console.log(fails ? `${fails} FAILED` : 'All economy tests passed');
process.exit(fails ? 1 : 0);
