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

// Arena geometry, in % of the arena box.
const SEAT = { rx: 40, ry: 37, cy: 50 };
const CENTER = { x: 50, y: 46 };
const CARD_T = 0.5;   // how far a played card sits from its pedestal toward the pile

// Small deterministic random for scenery.
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function dudeHtml(p) {
  return `<div class="dude" style="--c:${p.color}">
      <div class="horn l"></div><div class="horn r"></div>
      <div class="arm l"></div><div class="arm r"></div>
      <div class="body"><div class="belly"></div><div class="eyes"><i></i><i></i></div><div class="mouth"></div></div>
      ${p.isHuman ? '<div class="scarf"></div>' : ''}
      <div class="feet"><i></i><i></i></div>
    </div>`;
}

const UI = {
  clearLog() { $('#log').innerHTML = ''; },

  showScreen(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('hidden', s.id !== id));
  },

  // ---------- scenery ----------
  buildWorld() {
    const r = rng(7);
    let g = `<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" xmlns="${SVG}">
      <defs>
        <radialGradient id="gr" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#86ad55"/><stop offset="1" stop-color="#3f6a2c"/></radialGradient>
        <radialGradient id="dirt"><stop offset="0" stop-color="#b48a5c" stop-opacity=".9"/><stop offset="1" stop-color="#b48a5c" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="1600" height="1000" fill="url(#gr)"/>`;
    for (let i = 0; i < 14; i++) {
      const x = r() * 1600, y = r() * 1000;
      g += `<ellipse cx="${x}" cy="${y}" rx="${120 + r() * 220}" ry="${60 + r() * 110}" fill="url(#dirt)" opacity=".7"/>`;
    }
    for (let i = 0; i < 120; i++) {
      const x = r() * 1600, y = r() * 1000, s = 6 + r() * 14;
      g += `<path d="M${x} ${y}q${s * .3} ${-s} ${s * .6} 0q${s * .2} ${-s * 1.2} ${s * .5} 0" fill="none" stroke="${r() < .5 ? '#35602a' : '#9cc265'}" stroke-width="2.5" stroke-linecap="round"/>`;
    }
    // rocks around the edges, away from the arena centre
    for (let i = 0; i < 22; i++) {
      let x = r() * 1600, y = r() * 1000;
      if (Math.abs(x - 800) < 520 && Math.abs(y - 520) < 330) x = x < 800 ? x - 560 : x + 560;
      const w = 50 + r() * 120, h = w * (.45 + r() * .25);
      g += `<g transform="translate(${x} ${y}) rotate(${r() * 30 - 15})">
        <ellipse cx="0" cy="${h * .55}" rx="${w * .55}" ry="${h * .25}" fill="#000" opacity=".18"/>
        <path d="M${-w / 2} ${h * .3} L${-w * .35} ${-h * .3} L${w * .1} ${-h * .5} L${w * .5} ${-h * .1} L${w * .45} ${h * .4} Z" fill="#7c7d72"/>
        <path d="M${-w * .35} ${-h * .3} L${w * .1} ${-h * .5} L${w * .5} ${-h * .1} L${w * .05} ${-h * .05} Z" fill="#b3b3a6"/>
      </g>`;
    }
    $('#world').innerHTML = g + '</svg>';
  },

  buildPile() {
    const r = rng(3);
    const coins = [];
    for (let i = 0; i < 34; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      const x = 100 + Math.cos(a) * d * 70, y = 100 + Math.sin(a) * d * 20;
      const h = Math.round(2 + (1 - d) * 9 + r() * 3);
      coins.push({ x, y, h });
    }
    coins.sort((a, b) => a.y - b.y);
    let s = `<defs><linearGradient id="cg" x1="0" x2="1"><stop offset="0" stop-color="#ffe680"/><stop offset=".5" stop-color="#ffc928"/><stop offset="1" stop-color="#e39b0b"/></linearGradient></defs>`;
    for (const c of coins) {
      for (let k = 0; k < c.h; k++) {
        const y = c.y - k * 4.2;
        s += `<ellipse cx="${c.x}" cy="${y + 2}" rx="10" ry="4.6" fill="#b8740a"/><ellipse cx="${c.x}" cy="${y}" rx="10" ry="4.6" fill="url(#cg)"/>`;
      }
      const top = c.y - (c.h - 1) * 4.2;
      s += `<ellipse cx="${c.x - 2}" cy="${top - 1}" rx="5" ry="1.6" fill="#fff6c4" opacity=".8"/>`;
    }
    $('#pile').innerHTML = s;
    $('#basin').classList.remove('empty');
  },

  // ---------- players ----------
  buildPlayers(players) {
    const seats = $('#seats'), box = $('#players');
    seats.innerHTML = box.innerHTML = '';
    const n = players.length;
    const humanIdx = Math.max(0, players.findIndex((p) => p.isHuman));
    players.forEach((p, i) => {
      const a = Math.PI / 2 + ((i - humanIdx) * 2 * Math.PI) / n;
      const x = 50 + SEAT.rx * Math.cos(a), y = SEAT.cy + SEAT.ry * Math.sin(a);
      Object.assign(p, { angle: a, x, y });
      const z = 10 + Math.round(y) * 2;

      const seat = document.createElement('div');
      seat.className = 'seat';
      Object.assign(seat.style, { left: x + '%', top: y + '%', zIndex: z });
      seats.appendChild(seat);

      const cx = x + (CENTER.x - x) * CARD_T, cy = y + (CENTER.y - y) * CARD_T;
      const card = document.createElement('div');
      card.className = 'floor-card';
      Object.assign(card.style, { left: cx + '%', top: cy + '%', zIndex: 10 + Math.round(cy) * 2 });
      card.innerHTML = '<div class="fc-inner"><div class="fc-back"></div><div class="fc-face"></div></div>';
      seats.appendChild(card);
      p.cardEl = card;

      const el = document.createElement('div');
      el.className = 'player' + (p.isHuman ? ' me' : '');
      Object.assign(el.style, { left: x + '%', top: y + '%', zIndex: z + 1 });
      el.innerHTML = `
        <div class="mover">
          <div class="bubble"></div>
          <div class="name">${escapeHtml(p.isHuman ? p.name : p.name)}</div>
          ${dudeHtml(p)}
        </div>
        ${p.isHuman ? '<div class="me-tag">Me</div>' : ''}`;
      p.el = el;
      box.appendChild(el);
    });
  },

  setRound(r) { $('#hud-round').textContent = `Round ${r}`; },
  setStatus(t) { $('#hud-status').textContent = t; },
  setAlive(active, total) { $('#hud-alive').textContent = `👥 ${active}/${total}`; },
  setPrize(n) { $('#hud-prize').textContent = `🪙 ${money(n)}`; },

  setMe(p, wallet) {
    $('#me-avatar').innerHTML = dudeHtml(p);
    $('#me-name').textContent = p.name;
    this.setWallet(wallet);
  },
  setWallet(w) {
    $('#me-coins').textContent = money(w.coins);
    $('#me-wins').textContent = w.wins;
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
      p.el.classList.add('thinking');
      p.cardEl.className = 'floor-card';
      if (!p.isHuman && Math.random() < 0.35) this.say(p, pick(LINES.think), 1200);
    }
  },

  markReady(p) {
    p.el.classList.remove('thinking');
    p.el.classList.add('ready');
    p.cardEl.classList.add('placed');
  },

  reveal(active) {
    for (const p of active) {
      p.el.classList.remove('thinking');
      const c = p.choice || 'none';
      p.cardEl.querySelector('.fc-face').textContent = c === 'red' ? '♥' : c === 'black' ? '♠' : '?';
      p.cardEl.classList.add('placed', 'revealed', c);
    }
  },

  async playOutcome({ stay, lose, winners, reason }, share) {
    const stayLines = reason === 'allRed' ? LINES.allRed : LINES.stay;
    if (lose.length || reason === 'allRed') stay.forEach((p) => Math.random() < 0.6 && this.say(p, pick(stayLines), 1800));

    lose.forEach((p, i) => setTimeout(() => {
      this.setDir(p);
      this.say(p, pick(LINES.fall), 0);
      p.el.classList.add('falling');
      p.cardEl.classList.add('gone');
      if (Math.sin(p.angle) < 0) p.el.style.zIndex = 0;   // back row falls behind the arena
      setTimeout(() => this.shake(), 900);
    }, 300 + i * 260));

    winners.forEach((p) => {
      p.el.classList.add('winner');
      p.el.style.zIndex = 300;
      this.say(p, `${pick(winners.length === 2 ? LINES.tie : LINES.win)} +${money(share)}`, 0);
    });
    if (winners.length) this.coinsTo(winners);

    const wait = lose.length ? 300 + lose.length * 260 + 2400 : winners.length ? 2600 : 1200;
    await sleep(wait);
    lose.forEach((p) => p.el.remove());
  },

  // coins fly from the pile to each winner
  coinsTo(winners) {
    const arena = $('#arena');
    const W = arena.clientWidth, H = arena.clientHeight;
    $('#basin').classList.add('empty');
    winners.forEach((p) => {
      for (let i = 0; i < 16; i++) {
        const c = document.createElement('span');
        c.className = 'fly-coin';
        const sx = CENTER.x + (Math.random() * 10 - 5), sy = CENTER.y - 4;
        Object.assign(c.style, { left: sx + '%', top: sy + '%', animationDelay: i * 60 + 'ms' });
        c.style.setProperty('--tx', ((p.x - sx) / 100) * W + 'px');
        c.style.setProperty('--ty', ((p.y - 8 - sy) / 100) * H + 'px');
        arena.appendChild(c);
        setTimeout(() => c.remove(), 2200);
      }
    });
  },

  setDir(p) {
    const cx = Math.cos(p.angle), sy = Math.sin(p.angle);
    const dir = Math.abs(cx) < 0.15 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(cx);
    p.el.style.setProperty('--dx', `${cx * 160 + dir * 30 + (Math.random() * 40 - 20)}px`);
    p.el.style.setProperty('--dy', `${sy * 90}px`);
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
