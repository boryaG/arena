/*
 * Endless arena map. Two games alternate:
 *   even arenas (0, 2, 4, …) = Dilemma 🃏: the red/black card game (Rules)
 *   odd arenas  (1, 3, 5, …) = Duel ⚔️: tap an animal to knock it out (DuelRules)
 * Each pair is a tier with its own place and 3D look: Dilemma + Duel, then Dilemma II + Duel II, …
 * Arenas 0 and 1 are open from the start. Every next arena is unlocked in order by paying diamonds:
 * CONFIG.unlockFirst (100,000) for arena 2, then ×CONFIG.unlockGrowth for each one after.
 * Entry and prize are in diamonds and grow ~18% per arena.
 */
const ARENA_PLACES = [
  { place: 'Meadow Cliff', theme: 'meadow' },
  { place: 'Desert Mesa',  theme: 'desert' },
  { place: 'Frost Peak',   theme: 'frost' },
  { place: 'Volcano Rim',  theme: 'volcano' },
  { place: 'Candy Clouds', theme: 'candy' },
  { place: 'Jungle Ruins', theme: 'jungle' },
  { place: 'Moon Crater',  theme: 'night' }
];
const ARENA_MODES = [
  { mode: 'dilemma', name: 'Dilemma', icon: '🃏' },
  { mode: 'duel',    name: 'Duel',    icon: '⚔️' }
];

const Arenas = {
  FREE: 2,   // arenas open from the start

  roman(n) {
    const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let out = '';
    for (const [v, r] of map) while (n >= v) { out += r; n -= v; }
    return out;
  },

  // round to 2 significant digits so prices look tidy
  nice(n) {
    if (n < 100) return Math.round(n);
    const p = Math.pow(10, Math.floor(Math.log10(n)) - 1);
    return Math.round(n / p) * p;
  },

  get(i) {
    if (!(i >= 0)) return null;
    const m = ARENA_MODES[i % 2];
    const tier = Math.floor(i / 2) + 1;
    const loc = ARENA_PLACES[(tier - 1) % ARENA_PLACES.length];
    const entry = this.nice(10 * Math.pow(1.18, i));
    return {
      id: 'a' + i, index: i, tier,
      name: m.name + (tier > 1 ? ' ' + this.roman(tier) : ''),
      place: loc.place, theme: loc.theme,
      icon: m.icon, mode: m.mode,
      entry, prize: entry * 8,
      unlockCost: i < this.FREE ? 0 : this.nice(CONFIG.unlockFirst * Math.pow(CONFIG.unlockGrowth, i - this.FREE))
    };
  },

  byId(id) { return /^a\d+$/.test(String(id)) ? this.get(parseInt(String(id).slice(1), 10)) : null; },

  // search the arenas you have unlocked, by name or place (newest first)
  search(unlockedIds, q) {
    const s = q.trim().toLowerCase();
    return unlockedIds.map((id) => this.byId(id)).filter((a) => a && (!s || `${a.name} ${a.place}`.toLowerCase().includes(s)))
      .sort((a, b) => b.index - a.index);
  }
};
