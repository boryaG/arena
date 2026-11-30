// Tunables. Decision time can also be changed in Settings.
const CONFIG = {
  playerCount: 10,           // always 10: you + 9 bots
  decisionTime: 5,           // default seconds to pick red/black
  maxRounds: 30,             // safety limit: remaining players split the prize
  revealDelay: 1400,         // ms cards stay revealed before outcome
  betweenRounds: 900,        // ms pause before next round
  botRedChance: 0.5,         // bots pick red at random this often (0.5 = coin flip)

  start: { coins: 600, spins: 20 },

  // Arenas shown in the lobby. `locked` ones show a padlock.
  arenas: [
    { id: 'meadow', name: 'Meadow Cliff', icon: '🌿', entry: 100, prize: 800, locked: false },
    { id: 'desert', name: 'Desert Mesa', icon: '🏜️', entry: 300, prize: 2500, locked: true }
  ]
};
