// Tunables. Decision time and prize can also be set in the lobby.
const CONFIG = {
  playerCount: 10,           // always 10: you + 9 bots
  prize: 100,                // arena prize in $ (default)
  decisionTime: 15,          // seconds each player has to pick red/black
  maxRounds: 30,             // safety limit: remaining players split the prize
  revealDelay: 1400,         // ms cards stay revealed before outcome
  betweenRounds: 900         // ms pause before next round
};
