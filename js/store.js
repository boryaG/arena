/*
 * Saved progress (this browser only). Everything goes through Store so it is saved in one place.
 */
const Store = {
  KEY: 'arena.save.v2',
  s: null,

  defaults(now = Date.now()) {
    return {
      name: '', animal: 'fox',
      coins: CONFIG.start.coins, diamonds: CONFIG.start.diamonds,
      level: 1, xp: 0,
      chestSince: now,                       // coin chest fills from this moment
      daily: { last: null, streak: 0 },      // last claimed day (YYYY-MM-DD) and streak 1-7
      pins: ['a0', 'a1', null],              // pinned arena ids (Dilemma, Duel)
      unlocked: ['a0', 'a1'],                // arenas you can play (both games open from the start)
      bet: CONFIG.bets[0], freeSpins: 0,
      settings: { time: CONFIG.decisionTime },
      stats: { games: 0, wins: 0, falls: 0, diamondsWon: 0, bestSpin: 0 }
    };
  },

  load(now = Date.now()) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(this.KEY)); } catch {}
    if (!saved) {   // keep name, animal and settings from the previous version's save
      try {
        const old = JSON.parse(localStorage.getItem('arena.save.v1'));
        if (old) saved = { name: old.name, animal: old.animal, settings: old.settings };
      } catch {}
    }
    const d = this.defaults(now);
    this.s = Object.assign(d, saved || {});
    this.s.settings = Object.assign(this.defaults().settings, (saved || {}).settings);
    this.s.stats = Object.assign(this.defaults().stats, (saved || {}).stats);
    this.s.daily = Object.assign(this.defaults().daily, (saved || {}).daily);
    while (this.s.pins.length < CONFIG.pins) this.s.pins.push(null);
    if (!Array.isArray(this.s.unlocked)) this.s.unlocked = [];
    for (const id of ['a0', 'a1']) if (!this.s.unlocked.includes(id)) this.s.unlocked.push(id);
    this.s.pins = this.s.pins.map((id) => (Arenas.byId(id) ? id : null));   // drop arenas that no longer exist
    return this.s;
  },

  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.s)); } catch {} },
  reset() { this.s = this.defaults(); this.save(); },

  isNew() { return !this.s.name; },
  setProfile(name, animal) { this.s.name = name; this.s.animal = animal; this.save(); },

  // ---------- currencies ----------
  spendCoins(n) { if (this.s.coins < n) return false; this.s.coins -= n; this.save(); return true; },
  addCoins(n) { this.s.coins += n; this.save(); },
  spendGems(n) { if (this.s.diamonds < n) return false; this.s.diamonds -= n; this.save(); return true; },
  addGems(n) { this.s.diamonds += n; this.save(); },
  buyCoins(n) { this.addCoins(n); },   // TEST MODE: free. Connect a real payment provider before release.

  // ---------- coin chest: +amount every 2h (even offline), holds up to 5 refills ----------
  chestCap() { return CONFIG.chest.amount * CONFIG.chest.maxRefills; },
  chestAmount(now = Date.now()) {
    const n = Math.floor((now - this.s.chestSince) / CONFIG.chest.everyMs);
    return Math.min(this.chestCap(), Math.max(0, n) * CONFIG.chest.amount);
  },
  chestNextMs(now = Date.now()) {
    if (this.chestAmount(now) >= this.chestCap()) return 0;
    return CONFIG.chest.everyMs - ((now - this.s.chestSince) % CONFIG.chest.everyMs);
  },
  collectChest(now = Date.now()) {
    const got = this.chestAmount(now);
    if (!got) return 0;
    if (got >= this.chestCap()) this.s.chestSince = now;                          // full: restart the clock
    else this.s.chestSince += (got / CONFIG.chest.amount) * CONFIG.chest.everyMs;  // keep partial progress
    this.s.coins += got;
    this.save();
    return got;
  },

  // ---------- daily bonus (7-day streak) ----------
  dayKey(t) { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; },
  canClaimDaily(now = Date.now()) { return this.s.daily.last !== this.dayKey(now); },
  nextStreak(now = Date.now()) {
    const yesterday = this.dayKey(now - 86400000);
    return this.s.daily.last === yesterday ? (this.s.daily.streak % 7) + 1 : 1;
  },
  claimDaily(now = Date.now()) {
    if (!this.canClaimDaily(now)) return null;
    const streak = this.nextStreak(now);
    const reward = CONFIG.daily[streak - 1];
    this.s.coins += reward.coins || 0;
    this.s.diamonds += reward.diamonds || 0;
    this.s.daily = { last: this.dayKey(now), streak };
    this.save();
    return { streak, ...reward };
  },

  // ---------- XP and levels ----------
  addXp(n) {
    const gained = [];
    this.s.xp += n;
    while (this.s.xp >= CONFIG.xpNeeded(this.s.level)) {
      this.s.xp -= CONFIG.xpNeeded(this.s.level);
      this.s.level++;
      gained.push(this.s.level);
    }
    this.save();
    return gained;
  },
  isUnlocked(arena) { return !!arena && this.s.unlocked.includes(arena.id); },
  // the next arena on the map you can buy (arenas unlock in order)
  nextLocked() { return Arenas.get(this.s.unlocked.length); },
  unlockArena(arena) {
    if (!arena || this.isUnlocked(arena) || arena.index !== this.s.unlocked.length) return false;
    if (!this.spendGems(arena.unlockCost)) return false;
    this.s.unlocked.push(arena.id);
    this.save();
    return true;
  },

  // ---------- pinned arena shortcuts ----------
  setPin(slot, id) {
    this.s.pins = this.s.pins.map((p) => (p === id ? null : p));   // no duplicates
    this.s.pins[slot] = id;
    this.save();
  },
  removePin(slot) { this.s.pins[slot] = null; this.save(); },
  emptyPin() { return this.s.pins.indexOf(null); }
};
