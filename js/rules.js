/*
 * GAME LOGIC — replace this with the real rules.
 *
 * resolveRound(players, ctx)
 *   players: active players this round. Each has:
 *            .id, .name, .isHuman, .choice ('red' | 'black' | null = no pick)
 *   ctx:     { round, timeLimit, allPlayers }
 *   return:  { stay: [], leave: [], lose: [] }
 *            Every player must be in exactly one bucket.
 *            stay  -> remains in the arena for the next round
 *            leave -> walks out safely (out of the game, not a loser)
 *            lose  -> falls off the arena (funny animation)
 *
 * isGameOver(activePlayers, round) -> true to end the game.
 */
const Rules = {
  resolveRound(players, ctx) {
    // ===== PLACEHOLDER LOGIC — TODO: replace =====
    const out = { stay: [], leave: [], lose: [] };
    for (const p of players) {
      if (p.choice === null) out.lose.push(p);              // didn't decide -> falls
      else if (p.choice === 'black') out.leave.push(p);     // black -> leaves
      else if (Math.random() < CONFIG.placeholderFallChance) out.lose.push(p); // red is risky
      else out.stay.push(p);
    }
    return out;
  },

  isGameOver(active, round) {
    return active.length === 0 || round >= CONFIG.maxRounds;
  }
};
