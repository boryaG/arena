const BOT_NAMES = ['Bluffy', 'Sir Wobble', 'Captain Nope', 'Lady Luck', 'Mr. Beans',
  'Chonk', 'Zippy', 'Grandma Ace', 'Turbo Tim', 'Noodle', 'Dr. Risk', 'Pickles'];
// The 11 animals. `color` is used for dots in the results list.
const ANIMALS = [
  { id: 'wolf', emoji: '🐺', color: '#8d97a8' }, { id: 'fox', emoji: '🦊', color: '#ff7a1a' },
  { id: 'giraffe', emoji: '🦒', color: '#f6c343' }, { id: 'elephant', emoji: '🐘', color: '#9aaabd' },
  { id: 'lion', emoji: '🦁', color: '#eaa93c' }, { id: 'rabbit', emoji: '🐰', color: '#f4efe9' },
  { id: 'cat', emoji: '🐱', color: '#9aa3b8' }, { id: 'dog', emoji: '🐶', color: '#c08a55' },
  { id: 'bird', emoji: '🐦', color: '#3aa0ff' }, { id: 'crocodile', emoji: '🐊', color: '#4fb34f' },
  { id: 'kangaroo', emoji: '🦘', color: '#c98b4e' }
];
const animalById = (id) => ANIMALS.find((a) => a.id === id) || ANIMALS[1];

class Player {
  constructor({ id, name, species, isHuman, controller }) {
    Object.assign(this, { id, name, species, isHuman, controller, color: animalById(species).color });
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
