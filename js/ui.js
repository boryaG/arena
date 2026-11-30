const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const SVG = 'http://www.w3.org/2000/svg';

const LINES = {
  fall:   ['AAAAH!', 'Nooooo!', 'Mommy!', 'Not like this!', 'I regret nothing!', 'Wheee… wait', 'Tell my cat…', 'Yeeeet!', 'Oops.'],
  win:    ['Mine! 💰', 'Ka-ching!', 'Easy money!', 'Bye, suckers!', 'Rich!!'],
  tie:    ['Half is fine!', 'Partners? 🤝', 'Fair split!'],
  stay:   ['Phew!', 'Still here!', 'Easy.', '😅', 'Lucky!'],
  allRed: ['Greedy much?', 'Everyone?!', 'Haha!', '😳'],
  think:  ['🤔', '…', 'hmm', '💭']
};


const UI = {
  clearLog() { $('#log').innerHTML = ''; },

  showScreen(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('hidden', s.id !== id));
    document.body.dataset.screen = id;
    Arena3D.setMode(id === 'game' ? 'game' : 'lobby');
  },

  // ---------- 3D world ----------
  buildWorld() { Arena3D.init($('#scene'), $('#labels')); },
  buildPile() { Arena3D.resetPile(); },

  // ---------- players ----------
  buildPlayers(players) {
    players.forEach((p) => {
      const el = document.createElement('div');
      el.className = 'plabel' + (p.isHuman ? ' me' : '');
      el.innerHTML = `<div class="pl-inner"><div class="bubble"></div><div class="name">${escapeHtml(p.name)}</div></div>`;
      p.el = el;
    });
    Arena3D.setPlayers(players);
    const human = players.find((p) => p.isHuman);
    if (human) {
      human.meEl = document.createElement('div');
      human.meEl.className = 'me-tag';
      human.meEl.innerHTML = '<span>Me</span>';
      $('#labels').appendChild(human.meEl);
    }
  },

  // "Leave arena" button for when you're out of the match
  setOut(on) { $('#btn-leave').classList.toggle('hidden', !on); },

  setRound(r) { $('#hud-round').textContent = `Round ${r}`; },
  setStatus(t) { $('#hud-status').textContent = t; },
  setAlive(active, total) { $('#hud-alive').textContent = `👥 ${active}/${total}`; },
  setPrize(n) { $('#hud-prize').textContent = gemsTxt(n); },

  setMe(p, wallet) {
    $('#me-avatar').textContent = animalById(p.species).emoji;
    $('#me-name').textContent = p.name;
    this.setWallet(wallet);
  },
  setWallet(s) {
    $('#me-coins').textContent = fmtNum(s.diamonds || 0);
    $('#me-wins').textContent = s.stats ? s.stats.wins : 0;
  },

  setTimer(left) {
    $('#timer-num').textContent = Math.ceil(left);
    $('#timer').classList.toggle('urgent', left <= 5);
  },

  setHand(enabled, chosen = null) {
    document.querySelectorAll('#hand .card').forEach((c) => {
      c.disabled = !enabled;
      c.classList.toggle('chosen', c.dataset.choice === chosen);
      c.classList.toggle('dim', !!chosen && c.dataset.choice !== chosen);
    });
    $('#hand').classList.toggle('out', !enabled && !chosen);
  },

  say(p, text, ms = 1600) {
    const b = p.el.querySelector('.bubble');
    b.textContent = text;
    b.classList.add('show');
    clearTimeout(b._t);
    if (ms) b._t = setTimeout(() => b.classList.remove('show'), ms);
  },

  startRound(active) {
    for (const p of active) {
      p.el.classList.remove('ready');
      Arena3D.hideCard(p);
      Arena3D.setThinking(p, true);
      if (!p.isHuman && Math.random() < 0.35) this.say(p, pick(LINES.think), 1200);
    }
  },

  markReady(p) {
    p.el.classList.add('ready');
    Arena3D.setThinking(p, false);
    Arena3D.placeCard(p);
    Arena3D.hop(p);
  },

  reveal(active) {
    for (const p of active) {
      Arena3D.setThinking(p, false);
      Arena3D.revealCard(p, p.choice || 'none');
    }
  },

  async playOutcome({ stay, lose, winners, reason }, share) {
    const stayLines = reason === 'allRed' ? LINES.allRed : LINES.stay;
    if (lose.length || reason === 'allRed') stay.forEach((p) => Math.random() < 0.6 && this.say(p, pick(stayLines), 1800));

    if (lose.some((p) => p.isHuman)) setTimeout(() => this.setOut(true), 1600);
    lose.forEach((p, i) => setTimeout(() => {
      this.say(p, pick(LINES.fall), 0);
      p.el.classList.add('falling');
      if (p.meEl) p.meEl.classList.add('gone');
      Arena3D.fall(p);
      setTimeout(() => Arena3D.shake(), 700);
    }, 300 + i * 260));

    winners.forEach((p) => {
      p.el.classList.add('winner');
      if (p.meEl) p.meEl.classList.add('gone');
      Arena3D.win(p);
      this.say(p, `${pick(winners.length === 2 ? LINES.tie : LINES.win)} +${gemsTxt(share)}`, 0);
    });
    if (winners.length) Arena3D.coinsTo(winners);

    const wait = lose.length ? 300 + lose.length * 260 + 2600 : winners.length ? 2800 : 1200;
    await sleep(wait);
    lose.forEach((p) => p.el.classList.add('hidden'));
  },

  log(html) {
    const l = $('#log');
    const d = document.createElement('div');
    d.innerHTML = html;
    l.prepend(d);
    while (l.children.length > 4) l.lastChild.remove();
  },

  showResults(players, prize, arena, reward = { xp: 0, levels: [] }) {
    const winners = players.filter((p) => p.status === 'won');
    const me = players.find((p) => p.isHuman);
    $('#results-title').textContent = me.status === 'won'
      ? (winners.length > 1 ? `You split the prize: ${gemsTxt(me.winnings)}!` : `You won ${gemsTxt(me.winnings)}!`)
      : winners.length > 1 ? `${winners.map((p) => p.name).join(' & ')} split ${gemsTxt(prize)}`
      : `${winners[0]?.name ?? 'Nobody'} won ${gemsTxt(prize)}`;
    const lvl = reward.levels.length ? `  ·  Level ${reward.levels[reward.levels.length - 1]}! New arena unlocked` : '';
    $('#results-reward').textContent = (me.status === 'won'
      ? `+${gemsTxt(me.winnings)}  ·  +${reward.xp} XP`
      : `+${reward.xp} XP  ·  entry was ${gemsTxt(arena.entry)}`) + lvl;
    const again = $('#btn-again');
    again.disabled = Store.s.diamonds < arena.entry;
    again.textContent = again.disabled ? `Need ${gemsTxt(arena.entry)} to play again` : `Play again (${gemsTxt(arena.entry)})`;
    const order = { won: 0, active: 1, fallen: 2 };
    const sorted = [...players].sort((a, b) =>
      order[a.status] - order[b.status] || (b.outRound ?? 99) - (a.outRound ?? 99));
    $('#results-list').innerHTML = sorted.map((p) => {
      const what = p.status === 'won' ? `🏆 Won ${gemsTxt(p.winnings)}`
        : p.duelWins != null ? `⭐ ${p.duelWins} round win${p.duelWins === 1 ? '' : 's'}`
        : p.status === 'active' ? '😐 Stayed, won nothing'
        : `💀 Fell in round ${p.outRound}`;
      return `<li class="${p.isHuman ? 'me' : ''} ${p.status}"><span class="dot" style="background:${p.color}"></span>
        <b>${escapeHtml(p.name)}</b><span>${what}</span></li>`;
    }).join('');
    this.showScreen('results');
  }
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
