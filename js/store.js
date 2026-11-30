/*
 * Saved progress (this browser only): name, animal, coins, spins, settings, stats.
 * Everything goes through Store so it is saved in one place.
 */
const Store = {
  KEY: 'arena.save.v1',
  MAX_SPINS: 20,
  REFILL_MS: 5 * 60 * 1000,   // one free spin every 5 minutes, up to MAX_SPINS
  s: null,

  defaults(now = Date.now()) {
    return {
      name: '', animal: 'fox',
      coins: CONFIG.start.coins, spins: CONFIG.start.spins, lastRefill: now,
      settings: { time: CONFIG.decisionTime },
      stats: { games: 0, wins: 0, falls: 0, coinsWon: 0, bestSpin: 0 }
    };
  },

  load(now = Date.now()) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(this.KEY)); } catch {}
    const d = this.defaults(now);
    this.s = Object.assign(d, saved || {});
    this.s.settings = Object.assign(d.settings, (saved || {}).settings);
    this.s.stats = Object.assign(this.defaults().stats, (saved || {}).stats);
    this.refill(now);
    return this.s;
  },

  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.s)); } catch {} },
  reset() { this.s = this.defaults(); this.save(); },

  isNew() { return !this.s.name; },
  setProfile(name, animal) { this.s.name = name; this.s.animal = animal; this.save(); },

  // spins refill over time
  refill(now = Date.now()) {
    const s = this.s;
    if (s.spins >= this.MAX_SPINS) { s.lastRefill = now; return; }
    const n = Math.floor((now - s.lastRefill) / this.REFILL_MS);
    if (n > 0) {
      s.spins = Math.min(this.MAX_SPINS, s.spins + n);
      s.lastRefill = s.spins >= this.MAX_SPINS ? now : s.lastRefill + n * this.REFILL_MS;
      this.save();
    }
  },
  nextSpinMs(now = Date.now()) {
    if (this.s.spins >= this.MAX_SPINS) return 0;
    return Math.max(0, this.REFILL_MS - (now - this.s.lastRefill));
  },
  useSpin() {
    if (this.s.spins <= 0) return false;
    if (this.s.spins >= this.MAX_SPINS) this.s.lastRefill = Date.now();   // refill clock starts now
    this.s.spins--; this.save(); return true;
  },
  addSpins(n) { this.s.spins += n; this.save(); },

  spend(n) {
    if (this.s.coins < n) return false;
    this.s.coins -= n; this.save(); return true;
  },
  earn(n) { this.s.coins = Math.round((this.s.coins + n) * 100) / 100; this.save(); }
};
