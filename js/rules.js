/*
 * GAME RULES
 *   ♥ Red   = grab the money
 *   ♠ Black = stay (no pick counts as black)
 *
 *   exactly 1 red             -> that player wins the whole prize, game over
 *   2+ red, not everyone      -> all reds fall off the arena
 *   everyone left picked red  -> nobody falls, everyone stays
 *   no red                    -> everyone stays
 *   only 2 players left       -> tie, they split the prize (1 left -> wins it all)
 *
 * resolveRound(players, ctx) gets the active players (.choice = 'red' | 'black' | null)
 * and returns { stay, lose, winners, reason }. Each player is in exactly one list.
 * A non-empty `winners` ends the game; the prize is split equally between them.
 */
const Rules = {
  resolveRound(players, ctx) {
    const reds = players.filter((p) => p.choice === 'red');
    const others = players.filter((p) => p.choice !== 'red');
    let out;

    if (reds.length === 1) {
      out = { stay: others, lose: [], winners: reds, reason: 'solo' };
    } else if (reds.length >= 2 && reds.length === players.length) {
      out = { stay: players, lose: [], winners: [], reason: 'allRed' };
    } else if (reds.length >= 2) {
      out = { stay: others, lose: reds, winners: [], reason: 'crowd' };
    } else {
      out = { stay: players, lose: [], winners: [], reason: 'noRed' };
    }

    // Last 2 standing tie and split; a lone survivor takes everything.
    if (!out.winners.length && out.stay.length <= 2 && out.stay.length > 0) {
      out.winners = out.stay;
      out.stay = [];
      out.reason = out.winners.length === 2 ? 'tie' : 'lastStanding';
    }
    // Safety limit so a game can't run forever.
    if (!out.winners.length && ctx.round >= CONFIG.maxRounds) {
      out.winners = out.stay;
      out.stay = [];
      out.reason = 'timeLimit';
    }
    return out;
  },

  share(prize, winners) {
    return winners.length ? Math.round((prize / winners.length) * 100) / 100 : 0;
  }
};

