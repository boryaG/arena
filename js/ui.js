const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const LINES = {
  fall:  ['AAAAH!', 'Nooooo!', 'Mommy!', 'Not like this!', 'I regret nothing!', 'Wheee… wait', 'Tell my cat…', 'Yeeeet!', 'Oops.'],
  leave: ['Bye!', "I'm out!", 'Smart move 😎', 'Later!', 'Cash out!', 'Nope nope'],
  stay:  ['Phew!', 'Still here!', 'Easy.', '😅', 'Lucky!'],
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

  async playOutcome({ stay, leave, lose }) {
    stay.forEach((p) => this.say(p, pick(LINES.stay), 1800));

    leave.forEach((p, i) => setTimeout(() => {
      this.setDir(p, 1);
      this.say(p, pick(LINES.leave), 0);
      p.el.classList.add('leaving');
    }, i * 180));

    lose.forEach((p, i) => setTimeout(() => {
      this.setDir(p, 1);
      this.say(p, pick(LINES.fall), 0);
      p.el.classList.add('falling');
      // back-row players fall behind the platform
      if (Math.sin(p.angle) < 0) p.el.style.zIndex = 0;
      setTimeout(() => this.shake(), 900);
    }, 300 + i * 260));

    const n = Math.max(leave.length * 180, 300 + lose.length * 260);
    await sleep(n + 2600);
    [...leave, ...lose].forEach((p) => p.el.remove());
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

  showResults(players) {
    const order = { active: 0, left: 1, fallen: 2 };
    const sorted = [...players].sort((a, b) =>
      order[a.status] - order[b.status] || (b.outRound ?? 99) - (a.outRound ?? 99));
    $('#results-list').innerHTML = sorted.map((p) => {
      const what = p.status === 'active' ? '🏆 Survived the arena'
        : p.status === 'left' ? `🚪 Left in round ${p.outRound}`
        : `💀 Fell in round ${p.outRound}`;
      return `<li class="${p.isHuman ? 'me' : ''}"><span class="dot" style="background:${p.color}"></span>
        <b>${escapeHtml(p.name)}</b><span>${what}</span></li>`;
    }).join('');
    this.showScreen('results');
  }
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
