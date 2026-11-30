const BOT_NAMES = ['Bluffy', 'Sir Wobble', 'Captain Nope', 'Lady Luck', 'Mr. Beans',
  'Chonk', 'Zippy', 'Grandma Ace', 'Turbo Tim', 'Noodle', 'Dr. Risk', 'Pickles'];
const COLORS = ['#ff3b5c', '#2f7bff', '#2ee06b', '#ffcc00', '#b34dff', '#ff7a1a',
  '#00d1c1', '#ff4fc3', '#9be22d', '#5b5bff', '#ff9ecf', '#00b7ff'];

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
  // For now bots pick at random: CONFIG.botRedChance (50%) red, otherwise black.
  constructor(redChance = CONFIG.botRedChance) { this.redChance = redChance; this.t = null; }
  requestDecision(ctx, submit) {
    const ms = (0.8 + Math.random() * ctx.timeLimit * 0.75) * 1000;
    this.t = setTimeout(() => submit(Math.random() < this.redChance ? 'red' : 'black'), ms);
  }
  cancel() { clearTimeout(this.t); }
}

class HumanController {
  requestDecision() { /* UI enables the hand; clicks call game.submit */ }
  cancel() {}
}
