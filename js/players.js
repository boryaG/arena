const BOT_NAMES = ['Bluffy', 'Sir Wobble', 'Captain Nope', 'Lady Luck', 'Mr. Beans',
  'Chonk', 'Zippy', 'Grandma Ace', 'Turbo Tim', 'Noodle', 'Dr. Risk', 'Pickles'];
const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b',
  '#20c997', '#f06595', '#94d82d', '#748ffc', '#e599f7', '#66d9e8'];

class Player {
  constructor({ id, name, color, isHuman, controller }) {
    Object.assign(this, { id, name, color, isHuman, controller });
    this.status = 'active';   // 'active' | 'won' | 'fallen'
    this.choice = null;       // 'red' | 'black' | null
    this.outRound = null;
    this.winnings = 0;
    this.el = null;           // set by UI
  }
}

/*
 * Controllers decide for a player. The game calls
 *   controller.requestDecision(ctx, submit)  at round start
 *   controller.cancel()                      when the round locks
 * A future NetworkController would call submit() when a remote player's
 * choice arrives over a socket. The engine doesn't change.
 */
class BotController {
  // greed ~1 means "goes for the money about once per N players"
  constructor(greed = 0.6 + Math.random() * 0.9) { this.greed = greed; this.t = null; }
  requestDecision(ctx, submit) {
    const ms = (0.8 + Math.random() * ctx.timeLimit * 0.75) * 1000;
    const pRed = Math.min(0.9, this.greed / ctx.activeCount);
    this.t = setTimeout(() => submit(Math.random() < pRed ? 'red' : 'black'), ms);
  }
  cancel() { clearTimeout(this.t); }
}

class HumanController {
  requestDecision() { /* UI enables the hand; clicks call game.submit */ }
  cancel() {}
}
