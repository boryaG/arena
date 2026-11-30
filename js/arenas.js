/*
 * The arena map: two games.
 *   a0  Dilemma 🃏  the red/black card game (Rules), open from the start
 *   a1  Duel ⚔️     pick a player to knock out (DuelRules), unlocked for CONFIG.duelUnlockCost diamonds
 */
const ARENA_LIST = [
  { id: 'a0', index: 0, mode: 'dilemma', name: 'Dilemma', icon: '🃏', place: 'Meadow Cliff', theme: 'meadow', entry: 10, prize: 80, unlockCost: 0 },
  { id: 'a1', index: 1, mode: 'duel',    name: 'Duel',    icon: '⚔️', place: 'Moon Crater',  theme: 'night',  entry: 12, prize: 96, unlockCost: null }
];

const Arenas = {
  all() { return ARENA_LIST.map((a) => this.get(a.index)); },
  get(i) {
    const a = ARENA_LIST[i];
    if (!a) return null;
    return { ...a, unlockCost: a.unlockCost ?? CONFIG.duelUnlockCost };
  },
  byId(id) { const a = ARENA_LIST.find((x) => x.id === id); return a ? this.get(a.index) : null; },
  // search unlocked arenas by name or place
  search(unlockedIds, q) {
    const s = q.trim().toLowerCase();
    return this.all().filter((a) => unlockedIds.includes(a.id) && (!s || `${a.name} ${a.place}`.toLowerCase().includes(s)));
  }
};
