// Unit tests for the save (spins refill, spending) and the slot payouts.
// Run: node tests/economy.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const mem = {};
const ctx = { localStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) }, Math, Date, JSON };
vm.createContext(ctx);
const src = ['config.js', 'store.js', 'slot.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n');
vm.runInContext(src + '\nthis.CONFIG = CONFIG; this.Store = Store; this.SlotLogic = SlotLogic; this.SLOT = SLOT;', ctx);
const { Store, SlotLogic, CONFIG } = ctx;

let fails = 0;
const check = (name, cond) => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); };

const T0 = 1_000_000_000_000, MIN = 60_000;
Store.load(T0);
check('new player starts with 600 coins and 20 spins', Store.s.coins === 600 && Store.s.spins === 20);
check('new player has no name yet', Store.isNew());
check('default decision time is 5s', Store.s.settings.time === 5);
Store.setProfile('Bo', 'lion');
Store.load(T0);
check('profile is saved', Store.s.name === 'Bo' && Store.s.animal === 'lion' && !Store.isNew());

check('cannot spend more than you have', Store.spend(10_000) === false && Store.s.coins === 600);
check('spending reduces coins', Store.spend(100) === true && Store.s.coins === 500);

Store.s.spins = 3; Store.s.lastRefill = T0;
Store.refill(T0 + 12 * MIN);
check('2 spins refill after 12 minutes', Store.s.spins === 5);
check('next spin due in 3 minutes', Store.nextSpinMs(T0 + 12 * MIN) === 3 * MIN);
Store.refill(T0 + 24 * 60 * MIN);
check('refill stops at 20', Store.s.spins === 20);

const g = (rows) => rows.map((r) => r.split(' '));
let r = SlotLogic.evaluate(g(['crown crown crown', 'heart spade star', 'gem heart spade']));
check('top row of crowns pays 600', r.coins === 600 && r.wins.length === 1);
r = SlotLogic.evaluate(g(['gem heart spade', 'heart gem star', 'spade star gem']));
check('diagonal of gems pays 300', r.coins === 300);
r = SlotLogic.evaluate(g(['spin heart star', 'star spin heart', 'heart star spin']));
check('3 spin symbols give 5 spins', r.spins === 5 && r.coins === 0);
r = SlotLogic.evaluate(g(['coin heart star', 'star gem heart', 'heart star coin']));
check('scattered coins pay 5 each', r.coins === 10 && r.wins.length === 0);
r = SlotLogic.evaluate(g(['coin coin coin', 'star gem heart', 'heart star spade']));
check('coin line pays 100 + 3 scatter', r.coins === 115);

// average payout over many spins, so the economy stays sane
let rnd = 7; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
let total = 0; const N = 200_000;
for (let i = 0; i < N; i++) total += SlotLogic.evaluate(SlotLogic.roll(R)).coins;
const avg = total / N;
check(`average spin pays 15-35 coins (got ${avg.toFixed(1)})`, avg > 15 && avg < 35);

console.log(fails ? `${fails} FAILED` : 'All economy tests passed');
process.exit(fails ? 1 : 0);
