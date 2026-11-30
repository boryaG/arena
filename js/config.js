// Tunables. Decision time can also be set in the lobby.
const CONFIG = {
  decisionTime: 15,          // seconds each player has to pick red/black
  botCount: 5,
  maxRounds: 10,             // survivors after this many rounds win
  revealDelay: 1400,         // ms cards stay revealed before outcome
  betweenRounds: 900,        // ms pause before next round
  botRedChance: 0.6,         // default bot tendency to stay
  placeholderFallChance: 0.3 // used only by the placeholder rules
};
