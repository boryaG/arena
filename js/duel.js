/*
 * Duel match: every turn each standing player picks another player; everyone picked is knocked out.
 * The last 1-2 standing win the round (+1 star). First to DuelRules.WINS stars takes the prize.
 * Same public shape as Game (start, stop, submit, phase, human) so App can run either.
 */
class DuelGame {
  constructor({ name, time, arena, species }) {
    this.timeLimit = time;
    this.arena = arena;
    this.prize = arena.prize;
    this.round = 0;
    this.turn = 0;
    this.phase = 'idle';
    this.alive = true;
    this.picks = new Map();
    const human = new Player({ id: 0, name, species, isHuman: true, controller: new HumanController() });
    this.human = human;
    this.players = [human];
    const others = ANIMALS.filter((a) => a.id !== species).sort(() => Math.random() - .5);
    const names = [...BOT_NAMES].sort(() => Math.random() - .5);
    for (let i = 1; i < CONFIG.playerCount; i++) {
      this.players.push(new Player({ id: i, name: names[(i - 1) % names.length], species: others[(i - 1) % others.length].id,
        isHuman: false, controller: new BotController() }));
    }
    this.players.forEach((p) => (p.duelWins = 0));
  }

  standing() { return this.players.filter((p) => p.status === 'active'); }

  start() {
    UI.showScreen('game');
    UI.setPrize(this.prize);
    UI.buildPile();
    UI.setMe(this.human, Store.s);
    UI.clearLog();
    Duel.setMode(true, this);
    this.newRound();
  }

  stop() {
    this.alive = false;
    clearInterval(this.timerId);
    clearTimeout(this.earlyId);
    this.botTimers?.forEach(clearTimeout);
    Arena3D.clearTargets();
    Duel.setMode(false);
  }

  // everyone back on their pedestals
  newRound() {
    if (!this.alive) return;
    this.round++;
    this.turn = 0;
    this.players.forEach((p) => { p.status = 'active'; p.outRound = null; });
    UI.setOut(false);
    UI.buildPlayers(this.players);
    this.players.forEach((p) => Duel.setStars(p));
    UI.log(`<b>Round ${this.round}</b> starts. ${Duel.scoreLine(this.players)}`);
    this.nextTurn();
  }

  nextTurn() {
    if (!this.alive) return;
    this.turn++;
    this.phase = 'choosing';
    this.picks = new Map();
    const alive = this.standing();
    $('#hud-round').textContent = `Round ${this.round} · Turn ${this.turn}`;
    UI.setAlive(alive.length, this.players.length);
    alive.forEach((p) => { p.el.classList.remove('ready'); Arena3D.setThinking(p, true); });
    Arena3D.clearTargets();
    const humanIn = this.human.status === 'active';
    UI.setStatus(humanIn ? '🎯 Tap an animal to knock it out' : 'You were knocked out. Back next round, or tap Leave arena');
    Duel.renderTargets(this);

    // bots pick a random standing player
    this.botTimers = alive.filter((p) => !p.isHuman).map((p) => setTimeout(() => {
      const options = this.standing().filter((x) => x.id !== p.id);
      this.submit(p, options[Math.floor(Math.random() * options.length)].id);
    }, (0.6 + Math.random() * this.timeLimit * 0.7) * 1000));

    const endAt = performance.now() + this.timeLimit * 1000;
    UI.setTimer(this.timeLimit);
    this.timerId = setInterval(() => {
      const left = Math.max(0, (endAt - performance.now()) / 1000);
      UI.setTimer(left);
      if (left <= 0) this.lockIn();
    }, 100);
  }

  submit(p, targetId) {
    targetId = Number(targetId);
    if (this.phase !== 'choosing' || p.status !== 'active' || this.picks.has(p.id)) return;
    const target = this.players.find((x) => x.id === targetId);
    if (!target || target === p || target.status !== 'active') return;
    this.picks.set(p.id, targetId);
    p.el.classList.add('ready');
    Arena3D.setThinking(p, false);
    Arena3D.hop(p);
    if (p.isHuman) {
      UI.setStatus(`🎯 You picked ${target.name}. Waiting for others…`);
      UI.say(target, '😱', 1200);
      Duel.renderTargets(this);
    }
    if (this.standing().every((x) => this.picks.has(x.id))) {
      clearTimeout(this.earlyId);
      this.earlyId = setTimeout(() => this.lockIn(), 500);
    }
  }

  async lockIn() {
    if (this.phase !== 'choosing') return;
    this.phase = 'reveal';
    clearInterval(this.timerId);
    clearTimeout(this.earlyId);
    this.botTimers.forEach(clearTimeout);
    const alive = this.standing();
    alive.forEach((p) => Arena3D.setThinking(p, false));
    Duel.renderTargets(this, true);

    // show who picked whom
    const pairs = [];
    for (const p of alive) {
      const t = this.picks.get(p.id);
      if (t != null) pairs.push({ from: p, to: this.players.find((x) => x.id === t), color: p.isHuman ? '#ffd43b' : p.color });
    }
    Arena3D.showTargets(pairs);
    UI.setStatus('Revealing picks…');
    await sleep(CONFIG.revealDelay + 300);
    if (!this.alive) return;

    this.phase = 'resolve';
    const res = DuelRules.resolveTurn(alive, this.picks);
    res.out.forEach((p) => { p.status = 'fallen'; p.outRound = this.round; });
    const names = (arr) => arr.map((p) => (p.isHuman ? 'You' : escapeHtml(p.name))).join(', ');
    Arena3D.clearTargets();

    if (res.outcome === 'void') {
      UI.setStatus('Everyone got knocked out! Round replays');
      UI.log(`<b>R${this.round}</b> everyone fell, replay`);
      await UI.playOutcome({ stay: [], lose: res.out, winners: [], reason: 'crowd' }, 0);
      if (!this.alive) return;
      this.round--;                       // same round number again
      await sleep(CONFIG.betweenRounds);
      return this.newRound();
    }

    UI.setStatus(res.out.length ? `${res.out.length} knocked out!` : 'Nobody got picked!');
    if (res.out.length) UI.log(`<b>R${this.round}·T${this.turn}</b> 💥 ${names(res.out)}`);
    await UI.playOutcome({ stay: res.standing, lose: res.out, winners: [], reason: 'crowd' }, 0);
    if (!this.alive) return;

    if (res.outcome === 'continue') { await sleep(CONFIG.betweenRounds); return this.nextTurn(); }

    // 1-2 standing: they win the round
    res.standing.forEach((p) => { p.duelWins++; Duel.setStars(p); UI.say(p, `⭐ ${p.duelWins}/${DuelRules.WINS}`, 2200); });
    UI.setStatus(`⭐ ${names(res.standing)} ${res.standing.length > 1 || res.standing[0].isHuman ? 'win' : 'wins'} round ${this.round}!`);
    UI.log(`<b>Round ${this.round}</b> ⭐ ${names(res.standing)}`);
    const champs = DuelRules.matchWinners(this.players);
    if (champs.length) return this.finish(champs);
    await sleep(2200);
    this.newRound();
  }

  async finish(champs) {
    const share = Math.floor(this.prize / champs.length);
    this.players.forEach((p) => {
      if (champs.includes(p)) { p.status = 'won'; p.winnings = share; p.outRound = this.round; }
      else if (p.status === 'active') { p.status = 'fallen'; p.outRound = this.round; }
    });
    const names = champs.map((p) => (p.isHuman ? 'You' : escapeHtml(p.name))).join(' & ');
    UI.setStatus(`🏆 ${names} ${champs.length > 1 ? 'split' : (champs[0].isHuman ? 'win' : 'wins')} ${gemsTxt(this.prize)}!`);
    // champions celebrate; everyone else still standing falls off
    const losers = this.standing();
    await UI.playOutcome({ stay: [], lose: losers, winners: champs.filter((p) => p.el), reason: 'solo' }, share);
    if (!this.alive) return;
    this.phase = 'over';
    clearInterval(this.timerId);
    UI.setOut(false);
    Duel.setMode(false);

    const st = Store.s.stats, h = this.human;
    st.games++;
    if (h.status === 'won') { Store.addGems(h.winnings); st.wins++; st.diamondsWon += h.winnings; }
    else st.falls++;
    const xp = CONFIG.xpForMatch({ rounds: h.duelWins * 2 + this.round, won: h.status === 'won', arenaIndex: this.arena.index });
    const levels = Store.addXp(xp);
    Store.save();
    UI.setWallet(Store.s);
    setTimeout(() => this.alive && UI.showResults(this.players, this.prize, this.arena, { xp, levels }), 1200);
  }
}

// Duel-only screen parts: target buttons, clickable name labels, stars
const Duel = {
  game: null,

  setMode(on, game = null) {
    this.game = on ? game : null;
    $('#hand').classList.toggle('hidden', on);
    document.body.classList.toggle('duel', on);
    if (!on) Arena3D.setRings([], null);
  },

  setStars(p) {
    if (!p.el) return;
    const n = p.el.querySelector('.name');
    n.textContent = p.name + (p.duelWins ? ' ' + '⭐'.repeat(p.duelWins) : '');
    if (p.isHuman && p.meEl) p.meEl.querySelector('span').textContent = 'Me' + (p.duelWins ? ' ' + '⭐'.repeat(p.duelWins) : '');
    p.el.dataset.pid = p.id;
  },

  scoreLine(players) {
    const top = players.filter((p) => p.duelWins).sort((a, b) => b.duelWins - a.duelWins).slice(0, 3);
    return top.length ? 'Leaders: ' + top.map((p) => `${escapeHtml(p.name)} ${'⭐'.repeat(p.duelWins)}`).join(', ') : '';
  },

  // who you can tap right now: red rings in 3D + tappable name tags; your pick gets a gold ring
  renderTargets(g, locked = false) {
    const me = g.human, mine = g.picks.get(me.id);
    const canPick = !locked && g.phase === 'choosing' && me.status === 'active' && mine == null;
    const pickable = canPick ? g.standing().filter((p) => p !== me) : [];
    const target = mine != null ? g.players.find((p) => p.id === mine) : null;
    Arena3D.setRings(pickable, locked ? null : target);
    g.players.forEach((p) => p.el && p.el.classList.toggle('pickable', pickable.includes(p)));
  }
};

// tap an animal in the 3D arena
$('#scene').addEventListener('click', (e) => {
  const g = Duel.game;
  if (!g || g.phase !== 'choosing' || g.human.status !== 'active') return;
  const options = g.standing().filter((p) => p !== g.human);
  const p = Arena3D.playerAt(e.clientX, e.clientY, options);
  if (p) g.submit(g.human, p.id);
});
$('#labels').addEventListener('click', (e) => {
  const l = e.target.closest('.plabel.pickable');
  if (l && Duel.game) Duel.game.submit(Duel.game.human, l.dataset.pid);
});
