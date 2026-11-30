/*
 * Endless arena map with two games that alternate:
 *   even arenas (0, 2, 4, …) = Dilemma: the red/black card game (Rules)
 *   odd arenas  (1, 3, 5, …) = Duel: pick a player to knock out (DuelRules)
 * Each pair is a tier with its own location and 3D look: Dilemma + Duel, then Dilemma II + Duel II, …
 * Arena i unlocks at player level i + 1 (Dilemma at the start, Duel at level 2, …).
 * Entry and prize are in diamonds and grow ~18% per arena.
 */
const ARENA_PLACES = [
  { place: 'Meadow Cliff',   theme: 'meadow' },
  { place: 'Desert Mesa',    theme: 'desert' },
  { place: 'Frost Peak',     theme: 'frost' },
  { place: 'Volcano Rim',    theme: 'volcano' },
  { place: 'Candy Clouds',   theme: 'candy' },
  { place: 'Jungle Ruins',   theme: 'jungle' },
  { place: 'Moon Crater',    theme: 'night' }
];
const ARENA_MODES = [
  { mode: 'dilemma', name: 'Dilemma', icon: '🃏' },
  { mode: 'duel',    name: 'Duel',    icon: '⚔️' }
];

const Arenas = {
  roman(n) {
    const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let out = '';
    for (const [v, r] of map) while (n >= v) { out += r; n -= v; }
    return out;
  },

  // round to 2 significant digits so prices look tidy (10, 12, 14, 17, 20, …)
  nice(n) {
    if (n < 100) return Math.round(n);
    const p = Math.pow(10, Math.floor(Math.log10(n)) - 1);
    return Math.round(n / p) * p;
  },

  get(i) {
    const m = ARENA_MODES[i % 2];
    const tier = Math.floor(i / 2) + 1;
    const loc = ARENA_PLACES[(tier - 1) % ARENA_PLACES.length];
    const entry = this.nice(10 * Math.pow(1.18, i));
    return {
      id: 'a' + i, index: i, tier,
      name: m.name + (tier > 1 ? ' ' + this.roman(tier) : ''),
      place: loc.place, theme: loc.theme,
      icon: m.icon, mode: m.mode,
      level: i + 1,
      entry, prize: entry * 8
    };
  },

  byId(id) { const i = parseInt(String(id).slice(1), 10); return Number.isFinite(i) && i >= 0 ? this.get(i) : null; },

  // the arena a level-up to `level` unlocks
  newAt(level) { return this.get(level - 1); },

  // unlocked arenas for a player level, newest first
  unlocked(level) { return Array.from({ length: level }, (_, i) => this.get(level - 1 - i)); },

  // search by arena name or location
  search(level, q) {
    const s = q.trim().toLowerCase();
    return this.unlocked(level).filter((a) => !s || `${a.name} ${a.place}`.toLowerCase().includes(s));
  }
};
