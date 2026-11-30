class Game {
  constructor({ name, bots, time }) {
    this.timeLimit = time;
    this.round = 0;
    this.phase = 'idle';      // idle | choosing | reveal | resolve | over
    this.alive = true;        // false once the game is abandoned
    const human = new Player({ id: 0, name, color: '#ffffff', isHuman: true, controller: new HumanController() });
    this.human = human;
    this.players = [human];
    for (let i = 0; i < bots; i++) {
      this.players.push(new Player({
        id: i + 1, name: BOT_NAMES[i % BOT_NAMES.length], color: COLORS[i % COLORS.length],
        isHuman: false, controller: new BotController(0.35 + Math.random() * 0.5)
      }));
    }
  }

  active() { return this.players.filter((p) => p.status === 'active'); }

  start() {
    UI.showScreen('game');
    UI.buildPlayers(this.players);
    UI.layout(this.players);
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
    if (Rules.isGameOver(active, this.round)) return this.end();

    this.round++;
    this.phase = 'choosing';
    active.forEach((p) => (p.choice = null));

    UI.setRound(this.round);
    UI.setAlive(active.length, this.players.length);
    UI.startRound(active);

    const humanIn = this.human.status === 'active';
    UI.setHand(humanIn);
    UI.setStatus(humanIn ? 'Pick a card!  ♥ Red = stay   ♠ Black = leave'
      : this.human.status === 'left' ? 'You left safely — spectating' : 'You fell! Spectating…');

    const ctx = { round: this.round, timeLimit: this.timeLimit, allPlayers: this.players };
    active.forEach((p) => p.controller.requestDecision(ctx, (c) => this.submit(p, c)));

    const endAt = performance.now() + this.timeLimit * 1000;
    UI.setTimer(this.timeLimit, this.timeLimit);
    this.timerId = setInterval(() => {
      const left = Math.max(0, (endAt - performance.now()) / 1000);
      UI.setTimer(left, this.timeLimit);
      if (left <= 0) this.lockIn();
    }, 100);
  }

  submit(p, choice) {
    if (this.phase !== 'choosing' || p.status !== 'active' || p.choice) return;
    p.choice = choice;
    UI.markReady(p);
    if (p.isHuman) {
      UI.setHand(false, choice);
      UI.setStatus(`Locked in ${choice === 'red' ? '♥ RED (stay)' : '♠ BLACK (leave)'} — waiting for others…`);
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
    const res = Rules.resolveRound(active, { round: this.round, timeLimit: this.timeLimit, allPlayers: this.players });
    res.leave.forEach((p) => { p.status = 'left'; p.outRound = this.round; });
    res.lose.forEach((p) => { p.status = 'fallen'; p.outRound = this.round; });

    const names = (arr) => arr.map((p) => escapeHtml(p.name)).join(', ');
    UI.log(`<b>R${this.round}</b> ` +
      (res.lose.length ? `💀 ${names(res.lose)} ` : '') +
      (res.leave.length ? `🚪 ${names(res.leave)} ` : '') +
      (res.stay.length ? `✋ ${res.stay.length} stayed` : ''));
    UI.setStatus(res.lose.length ? 'Uh oh…' : 'Everyone keeps their footing!');

    await UI.playOutcome(res);
    if (!this.alive) return;
    UI.layout(this.active());
    await sleep(CONFIG.betweenRounds);
    this.nextRound();
  }

  end() {
    this.phase = 'over';
    clearInterval(this.timerId);
    setTimeout(() => this.alive && UI.showResults(this.players), 700);
  }
}
