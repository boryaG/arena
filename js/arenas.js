/*
 * Endless arena map. Arena i (0, 1, 2, …) is generated from its number, so the list never ends.
 * Arenas 0 and 1 are open from level 1; after that arena i unlocks at level i.
 * Entry and prize are in diamonds and grow ~18% per arena.
 * mode 'classic' = red/black rules; mode 'duel' = pick a player to knock out (see DuelRules).
 */
const ARENA_BASE = [
  { name: 'Meadow Cliff',   icon: '🌿', theme: 'meadow' },
  { name: 'Duel Dome',      icon: '⚔️', theme: 'night', mode: 'duel' },
  { name: 'Desert Mesa',    icon: '🏜️', theme: 'desert' },
  { name: 'Frost Peak',     icon: '❄️', theme: 'frost' },
  { name: 'Volcano Rim',    icon: '🌋', theme: 'volcano' },
  { name: 'Candy Clouds',   icon: '🍭', theme: 'candy' },
  { name: 'Jungle Ruins',   icon: '🌴', theme: 'jungle' },
  { name: 'Moon Crater',    icon: '🌙', theme: 'night' },
  { name: 'Golden Canyon',  icon: '🏞️', theme: 'desert' },
  { name: 'Mushroom Grove', icon: '🍄', theme: 'jungle' },
  { name: 'Ice Castle',     icon: '🏰', theme: 'frost' },
  { name: 'Pirate Cove',    icon: '🏴‍☠️', theme: 'meadow' },
  { name: 'Lava Lake',      icon: '🔥', theme: 'volcano' },
  { name: 'Cherry Blossom', icon: '🌸', theme: 'candy' },
  { name: 'Thunder Ridge',  icon: '⚡', theme: 'night' },
  { name: 'Crystal Cave',   icon: '💎', theme: 'frost' },
  { name: 'Autumn Woods',   icon: '🍁', theme: 'desert' },
  { name: 'Coral Bay',      icon: '🐚', theme: 'jungle' },
  { name: 'Star Observatory', icon: '🔭', theme: 'night' },
  { name: 'Cloud Kingdom',  icon: '☁️', theme: 'candy' },
  { name: 'Royal Summit',   icon: '👑', theme: 'meadow' }
];

const Arenas = {
  ROMAN: ['', '', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'],

  // round to 2 significant digits so prices look tidy (10, 12, 14, 17, 20, …)
  nice(n) {
    if (n < 100) return Math.round(n);
    const p = Math.pow(10, Math.floor(Math.log10(n)) - 1);
    return Math.round(n / p) * p;
  },

  get(i) {
    const b = ARENA_BASE[i % ARENA_BASE.length];
    const lap = Math.floor(i / ARENA_BASE.length) + 1;
    const entry = this.nice(10 * Math.pow(1.18, i));
    return {
      id: 'a' + i, index: i,
      name: b.name + (this.ROMAN[lap] ?? ` ${lap}`),
      icon: b.icon, theme: b.theme,
      level: Math.max(1, i),
      mode: b.mode || 'classic',
      entry, prize: entry * 8
    };
  },

  byId(id) { const i = parseInt(String(id).slice(1), 10); return Number.isFinite(i) && i >= 0 ? this.get(i) : null; },

  // the arena a level-up to `level` unlocks
  newAt(level) { return this.get(level); },

  // unlocked arenas for a player level, newest first
  unlocked(level) { return Array.from({ length: level + 1 }, (_, i) => this.get(level - i)); },

  search(level, q) {
    const s = q.trim().toLowerCase();
    return this.unlocked(level).filter((a) => !s || a.name.toLowerCase().includes(s));
  }
};
