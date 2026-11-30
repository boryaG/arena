const money = (n) => '$' + (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2));

// Your coin balance and wins, kept in this browser across games.
const Wallet = {
  key: 'arena.wallet',
  get() {
    try { return JSON.parse(localStorage.getItem(this.key)) || { coins: 0, wins: 0 }; }
    catch { return { coins: 0, wins: 0 }; }
  },
  add(coins) {
    const w = this.get();
    w.coins = Math.round((w.coins + coins) * 100) / 100;
    w.wins += 1;
    try { localStorage.setItem(this.key, JSON.stringify(w)); } catch {}
    return w;
  }
};

class Game {
  constructor({ name, time, prize, species }) {
    this.timeLimit = time;
    this.prize = prize;
    this.round = 0;
    this.phase = 'idle';      // idle | choosing | reveal | resolve | over
    this.alive = true;        // false once the game is abandoned
    const human = new Player({ id: 0, name, species, isHuman: true, controller: new HumanController() });
    this.human = human;
    this.players = [human];
    // bots get the other animals, in random order
    const others = ANIMALS.filter((a) => a.id !== species).sort(() => Math.random() - .5);
    const names = [...BOT_NAMES].sort(() => Math.random() - .5);
    for (let i = 1; i < CONFIG.playerCount; i++) {
      this.players.push(new Player({
        id: i, name: names[(i - 1) % names.length], species: others[(i - 1) % others.length].id,
        isHuman: false, controller: new BotController()
      }));
    }
  }

  active() { return this.players.filter((p) => p.status === 'active'); }

  start() {
    UI.showScreen('game');
    UI.setPrize(this.prize);
    UI.buildPile();
    UI.buildPlayers(this.players);
    UI.setMe(this.human, Wallet.get());
    UI.clearLog();
    this.nextRound();
  }

  stop() {
    this.alive = false;
    clearInterval(this.timerId);
    clearTimeout(this.earlyId);
    this.players.forEach((p) => p.controller.cancel());
  }

  nextRound() {
    if (!this.alive) return;
    const active = this.active();
    this.round++;
    this.phase = 'choosing';
    active.forEach((p) => (p.choice = null));

    UI.setRound(this.round);
    UI.setAlive(active.length, this.players.length);
    UI.startRound(active);

    const humanIn = this.human.status === 'active';
    UI.setHand(humanIn);
    UI.setStatus(humanIn ? `♥ Red = grab ${money(this.prize)} (only works alone!)   ♠ Black = stay`
      : 'You fell! Spectating…');

    const ctx = { round: this.round, timeLimit: this.timeLimit, activeCount: active.length, allPlayers: this.players };
    active.forEach((p) => p.controller.requestDecision(ctx, (c) => this.submit(p, c)));

    const endAt = performance.now() + this.timeLimit * 1000;
    UI.setTimer(this.timeLimit);
    this.timerId = setInterval(() => {
      const left = Math.max(0, (endAt - performance.now()) / 1000);
      UI.setTimer(left);
      if (left <= 0) this.lockIn();
    }, 100);
  }

  submit(p, choice) {
    if (this.phase !== 'choosing' || p.status !== 'active' || p.choice) return;
    p.choice = choice;
    UI.markReady(p);
    if (p.isHuman) {
      UI.setHand(false, choice);
      UI.setStatus(`Locked in ${choice === 'red' ? '♥ RED (grab the money)' : '♠ BLACK (stay)'}. Waiting for others…`);
    }
    if (this.active().every((x) => x.choice)) {
      clearTimeout(this.earlyId);
      this.earlyId = setTimeout(() => this.lockIn(), 600);
    }
  }

  async lockIn() {
    if (this.phase !== 'choosing') return;
    this.phase = 'reveal';
    clearInterval(this.timerId);
    clearTimeout(this.earlyId);
    const active = this.active();
    active.forEach((p) => p.controller.cancel());
    UI.setHand(false, this.human.choice);
    UI.setStatus('Revealing cards…');
    UI.reveal(active);
    await sleep(CONFIG.revealDelay);
    if (!this.alive) return;

    this.phase = 'resolve';
    const res = Rules.resolveRound(active, { round: this.round, prize: this.prize, allPlayers: this.players });
    const share = Rules.share(this.prize, res.winners);
    res.lose.forEach((p) => { p.status = 'fallen'; p.outRound = this.round; });
    res.winners.forEach((p) => { p.status = 'won'; p.outRound = this.round; p.winnings = share; });

    const names = (arr) => arr.map((p) => (p.isHuman ? 'You' : escapeHtml(p.name))).join(', ');
    const youWin = res.winners.length === 1 && res.winners[0].isHuman;
    const msg = {
      solo: youWin ? `💰 You grabbed it alone and win ${money(share)}!` : `💰 ${names(res.winners)} grabbed it alone and wins ${money(share)}!`,
      crowd: `${res.lose.length} players grabbed for the money. They all fall!`,
      allRed: 'Everyone grabbed at once. Nobody falls!',
      noRed: 'Nobody went for the money…',
      tie: `Only 2 left! ${names(res.winners)} split the prize: ${money(share)} each`,
      lastStanding: youWin ? `You're the last one standing and win ${money(share)}!` : `${names(res.winners)} is the last one standing and wins ${money(share)}!`,
      timeLimit: `Round limit reached. ${res.winners.length} players split it: ${money(share)} each`
    }[res.reason];
    UI.setStatus(msg);
    UI.log(`<b>R${this.round}</b> ` + msg);

    await UI.playOutcome(res, share);
    if (!this.alive) return;

    if (res.winners.length) return this.end();
    UI.setAlive(this.active().length, this.players.length);
    await sleep(CONFIG.betweenRounds);
    this.nextRound();
  }

  end() {
    this.phase = 'over';
    clearInterval(this.timerId);
    if (this.human.status === 'won') UI.setWallet(Wallet.add(this.human.winnings));
    setTimeout(() => this.alive && UI.showResults(this.players, this.prize), 1200);
  }
}
