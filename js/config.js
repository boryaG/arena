// Tunables. Decision time can also be changed in Settings.
const CONFIG = {
  playerCount: 10,           // always 10: you + 9 bots
  decisionTime: 5,           // default seconds to pick red/black
  maxRounds: 30,             // safety limit: remaining players split the prize
  revealDelay: 1400,         // ms cards stay revealed before outcome
  betweenRounds: 900,        // ms pause before next round
  botRedChance: 0.5,         // bots pick red at random this often (0.5 = coin flip)

  // Economy: coins -> (slot) -> diamonds -> (arenas) -> more diamonds + XP -> levels -> new arenas
  start: { coins: 1000, diamonds: 30 },
  chest: { amount: 500, everyMs: 2 * 60 * 60 * 1000, maxRefills: 5 },   // +500 coins every 2h, holds up to 2,500
  daily: [ { coins: 300 }, { coins: 500 }, { coins: 700 }, { coins: 900 }, { coins: 1200 }, { coins: 1500 },
    { coins: 2500, diamonds: 20 } ],                                      // 7-day streak
  bets: [100, 200, 500, 1000],                                           // slot bets in coins
  coinPacks: [1000, 5000, 20000],                                        // shop (test mode: free)
  pins: 3,                                                               // pinned arena shortcuts
  unlockFirst: 100000,                                                   // diamonds to unlock the 3rd arena
  unlockGrowth: 1.5,                                                     // each next arena costs this much more
  xpNeeded: (level) => 100 + (level - 1) * 40,                           // XP from `level` to the next
  xpForMatch: ({ rounds, won, arenaIndex }) => Math.round((25 + rounds * 10 + (won ? 60 : 0)) * (1 + arenaIndex * 0.1))
};

const fmtNum = (n) => (Number.isInteger(n) ? n : Math.floor(n)).toLocaleString('en-US');
const coinsTxt = (n) => '🪙 ' + fmtNum(n);
const gemsTxt = (n) => '💎 ' + fmtNum(n);
