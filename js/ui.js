const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const LINES = {
  fall:  ['AAAAH!', 'Nooooo!', 'Mommy!', 'Not like this!', 'I regret nothing!', 'Wheee… wait', 'Tell my cat…', 'Yeeeet!', 'Oops.'],
  win:   ['Mine! 💰', 'Ka-ching!', 'Easy money!', 'Bye, suckers!', 'Rich!!'],
  tie:   ['Half is fine!', 'Partners? 🤝', 'Fair split!'],
  stay:  ['Phew!', 'Still here!', 'Easy.', '😅', 'Lucky!'],
  allRed: ['Greedy much?', 'Everyone?!', 'Haha!', '😳'],
  think: ['🤔', '…', 'hmm', '💭']
};
const RING = 2 * Math.PI * 45;

const UI = {
  clearLog() { $('#log').innerHTML = ''; },

  showScreen(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('hidden', s.id !== id));
  },

  buildPlayers(players) {
    const box = $('#players');
    box.innerHTML = '';
    for (const p of players) {
      const el = document.createElement('div');
      el.className = 'player' + (p.isHuman ? ' me' : '');
      el.innerHTML = `
        <div class="mover">
          <div class="bubble"></div>
          <div class="mini-card"><div class="mc-inner"><div class="mc-back"></div><div class="mc-face"></div></div></div>
          <div class="dude" style="--c:${p.color}">
            <div class="arm l"></div><div class="arm r"></div>
            <div class="body"><div class="eyes"><i></i><i></i></div><div class="mouth"></div></div>
            <div class="legs"><i></i><i></i></div>
          </div>
          <div class="name">${p.isHuman ? '⭐ ' : ''}${escapeHtml(p.name)}</div>
        </div>
        <div class="shadow"></div>`;
      p.el = el;
      box.appendChild(el);
    }
  },

  // place players on an ellipse around the arena edge; human at the front
  layout(players) {
    const n = players.length;
    const humanIdx = Math.max(0, players.findIndex((p) => p.isHuman));
    players.forEach((p, i) => {
      const a = Math.PI / 2 + ((i - humanIdx) * 2 * Math.PI) / n;
      p.angle = a;
      const x = 50 + 40 * Math.cos(a), y = 50 + 34 * Math.sin(a);
      p.el.style.left = x + '%';
      p.el.style.top = y + '%';
      p.el.style.zIndex = 10 + Math.round(y);
    });
  },

  setRound(r) { $('#hud-round').textContent = `Round ${r}`; },
  setStatus(t) { $('#hud-status').textContent = t; },
  setAlive(active, total) { $('#hud-alive').textContent = `In arena: ${active}/${total}`; },
  setPrize(n) { $('#hud-prize').textContent = `Prize ${money(n)}`; },

  setTimer(left, total) {
    $('#timer-num').textContent = Math.ceil(left);
    const ring = $('#timer-ring');
    ring.style.strokeDasharray = RING;
    ring.style.strokeDashoffset = RING * (1 - left / total);
    $('#timer').classList.toggle('urgent', left <= 5);
  },

  setHand(enabled, chosen = null) {
    document.querySelectorAll('#hand .card').forEach((c) => {
      c.disabled = !enabled;
      c.classList.toggle('chosen', c.dataset.choice === chosen);
      c.classList.toggle('dim', !!chosen && c.dataset.choice !== chosen);
    });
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
      p.el.classList.remove('ready', 'revealed', 'red', 'black', 'none');
      p.el.classList.add('thinking');
      if (!p.isHuman && Math.random() < 0.4) this.say(p, pick(LINES.think), 1200);
    }
  },

  markReady(p) {
    p.el.classList.remove('thinking');
    p.el.classList.add('ready');
  },

  reveal(active) {
    for (const p of active) {
      p.el.classList.remove('thinking');
      const face = p.el.querySelector('.mc-face');
      const c = p.choice || 'none';
      face.textContent = c === 'red' ? '♥' : c === 'black' ? '♠' : '?';
      p.el.classList.add('revealed', c);
    }
  },

  async playOutcome({ stay, lose, winners, reason }, share) {
    const stayLines = reason === 'allRed' ? LINES.allRed : LINES.stay;
    if (lose.length || reason === 'allRed') stay.forEach((p) => Math.random() < 0.6 && this.say(p, pick(stayLines), 1800));

    lose.forEach((p, i) => setTimeout(() => {
      this.setDir(p, 1);
      this.say(p, pick(LINES.fall), 0);
      p.el.classList.add('falling');
      // back-row players fall behind the platform
      if (Math.sin(p.angle) < 0) p.el.style.zIndex = 0;
      setTimeout(() => this.shake(), 900);
    }, 300 + i * 260));

    winners.forEach((p) => {
      p.el.classList.add('winner');
      p.el.style.zIndex = 200;
      this.say(p, `${pick(winners.length === 2 ? LINES.tie : LINES.win)} +${money(share)}`, 0);
    });
    if (winners.length) this.coins();

    const wait = lose.length ? 300 + lose.length * 260 + 2400 : winners.length ? 2400 : 1200;
    await sleep(wait);
    lose.forEach((p) => p.el.remove());
  },

  coins() {
    const a = $('#arena');
    for (let i = 0; i < 26; i++) {
      const c = document.createElement('span');
      c.className = 'coin';
      c.textContent = Math.random() < 0.5 ? '💰' : '🪙';
      c.style.left = Math.random() * 100 + '%';
      c.style.animationDelay = Math.random() * 1.2 + 's';
      c.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
      a.appendChild(c);
      setTimeout(() => c.remove(), 4000);
    }
  },

  setDir(p, k) {
    const cx = Math.cos(p.angle), sy = Math.sin(p.angle);
    const dir = Math.abs(cx) < 0.15 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(cx);
    p.el.style.setProperty('--dx', `${(cx * 160 + dir * 30 + (Math.random() * 40 - 20)) * k}px`);
    p.el.style.setProperty('--dy', `${sy * 90 * k}px`);
    p.el.style.setProperty('--dir', dir);
    p.el.style.setProperty('--spin', `${360 + Math.floor(Math.random() * 3) * 180}deg`);
  },

  shake() {
    const a = $('#arena');
    a.classList.remove('shake'); void a.offsetWidth; a.classList.add('shake');
  },

  log(html) {
    const l = $('#log');
    const d = document.createElement('div');
    d.innerHTML = html;
    l.prepend(d);
    while (l.children.length > 4) l.lastChild.remove();
  },

  showResults(players, prize) {
    const winners = players.filter((p) => p.status === 'won');
    const me = players.find((p) => p.isHuman);
    $('#results-title').textContent = me.status === 'won'
      ? (winners.length > 1 ? `You split the prize: ${money(me.winnings)}!` : `You won ${money(me.winnings)}!`)
      : winners.length > 1 ? `${winners.map((p) => p.name).join(' & ')} split ${money(prize)}`
      : `${winners[0]?.name ?? 'Nobody'} won ${money(prize)}`;
    const order = { won: 0, active: 1, fallen: 2 };
    const sorted = [...players].sort((a, b) =>
      order[a.status] - order[b.status] || (b.outRound ?? 99) - (a.outRound ?? 99));
    $('#results-list').innerHTML = sorted.map((p) => {
      const what = p.status === 'won' ? `🏆 Won ${money(p.winnings)}`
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
