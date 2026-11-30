/*
 * Lucky Slot: 3x3 grid, 5 lines (3 rows + 2 diagonals).
 * 3 of a kind on a line pays `pay` coins; 3 spin symbols give free spins.
 * Every coin symbol anywhere also pays SLOT.scatter coins.
 */
const SLOT = {
  scatter: 5,
  symbols: [
    { id: 'spade', weight: 22, pay: 60 },
    { id: 'heart', weight: 22, pay: 60 },
    { id: 'coin',  weight: 18, pay: 100 },
    { id: 'star',  weight: 14, pay: 150 },
    { id: 'gem',   weight: 10, pay: 300 },
    { id: 'crown', weight: 7,  pay: 600 },
    { id: 'spin',  weight: 5,  spins: 5 },
    { id: 'chest', weight: 2,  pay: 2500 }
  ],
  lines: [
    [[0, 0], [0, 1], [0, 2]], [[1, 0], [1, 1], [1, 2]], [[2, 0], [2, 1], [2, 2]],
    [[0, 0], [1, 1], [2, 2]], [[2, 0], [1, 1], [0, 2]]
  ]
};

const SlotLogic = {
  symbol(id) { return SLOT.symbols.find((s) => s.id === id); },
  pick(rnd) {
    const total = SLOT.symbols.reduce((a, s) => a + s.weight, 0);
    let r = rnd() * total;
    for (const s of SLOT.symbols) { r -= s.weight; if (r < 0) return s.id; }
    return SLOT.symbols[0].id;
  },
  // grid[row][col]
  roll(rnd = Math.random) { return [0, 1, 2].map(() => [0, 1, 2].map(() => this.pick(rnd))); },
  evaluate(grid) {
    let coins = 0, spins = 0;
    const wins = [];
    SLOT.lines.forEach((line, i) => {
      const ids = line.map(([r, c]) => grid[r][c]);
      if (ids[0] === ids[1] && ids[1] === ids[2]) {
        const sym = this.symbol(ids[0]);
        if (sym.spins) spins += sym.spins; else coins += sym.pay;
        wins.push({ line: i, cells: line, sym: ids[0] });
      }
    });
    const scatterCells = [];
    grid.forEach((row, r) => row.forEach((id, c) => {
      if (id === 'coin') { coins += SLOT.scatter; scatterCells.push([r, c]); }
    }));
    return { coins, spins, wins, scatterCells };
  }
};

// Symbol artwork (inline SVG, 100x100)
const SLOT_ART = {
  spade: '<text x="50" y="72" text-anchor="middle" font-size="76" fill="#1d1f26">♠</text>',
  heart: '<text x="50" y="74" text-anchor="middle" font-size="76" fill="#e11d48">♥</text>',
  coin: '<circle cx="50" cy="50" r="36" fill="#d99a06"/><circle cx="50" cy="47" r="36" fill="#ffc928"/><circle cx="50" cy="47" r="27" fill="none" stroke="#e0a106" stroke-width="5"/><text x="50" y="62" text-anchor="middle" font-size="40" font-weight="900" fill="#b97800">$</text>',
  star: '<polygon points="50,10 61,38 91,39 67,58 76,88 50,70 24,88 33,58 9,39 39,38" fill="#ffb800" stroke="#d98a00" stroke-width="4" stroke-linejoin="round"/><polygon points="50,22 57,40 50,52 43,40" fill="#fff3b0" opacity=".7"/>',
  gem: '<polygon points="28,30 72,30 88,46 50,90 12,46" fill="#22c3ee"/><polygon points="28,30 72,30 62,46 38,46" fill="#a5f3fc"/><polygon points="12,46 38,46 50,90" fill="#0e9bc4"/><polygon points="88,46 62,46 50,90" fill="#38d6f7"/>',
  crown: '<polygon points="14,74 10,30 32,52 50,22 68,52 90,30 86,74" fill="#ffc400" stroke="#d48f00" stroke-width="4" stroke-linejoin="round"/><rect x="14" y="72" width="72" height="12" rx="4" fill="#e6a600"/><circle cx="50" cy="62" r="6" fill="#e11d48"/><circle cx="30" cy="64" r="4.5" fill="#22c3ee"/><circle cx="70" cy="64" r="4.5" fill="#22c3ee"/>',
  spin: '<circle cx="50" cy="50" r="38" fill="#22c55e"/><path d="M50 26a24 24 0 1 1-22 14" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><polygon points="16,34 34,26 34,46" fill="#fff"/>',
  chest: '<rect x="14" y="40" width="72" height="42" rx="6" fill="#9a5a24"/><path d="M14 46 Q14 20 50 20 Q86 20 86 46 Z" fill="#b8702e"/><rect x="14" y="42" width="72" height="8" fill="#ffc400"/><rect x="43" y="40" width="14" height="20" rx="3" fill="#ffc400"/><circle cx="50" cy="52" r="3" fill="#6b3d14"/>'
};
const slotSvg = (id) => `<svg viewBox="0 0 100 100" aria-label="${id}">${SLOT_ART[id]}</svg>`;

const SlotUI = {
  spinning: false,
  grid: null,

  init() {
    this.grid = SlotLogic.roll();
    this.drawStatic();
    $('#btn-spin').addEventListener('click', () => this.spin());
    $('#paytable').innerHTML = SLOT.symbols.map((s) =>
      `<div class="pay-row"><span class="pay-sym">${slotSvg(s.id)}${slotSvg(s.id)}${slotSvg(s.id)}</span>
       <b>${s.spins ? `+${s.spins} spins` : `🪙 ${s.pay}`}</b></div>`).join('') +
      `<div class="pay-row"><span class="pay-sym">${slotSvg('coin')}</span><b>🪙 ${SLOT.scatter} each, anywhere</b></div>`;
  },

  cellsHtml(ids) { return ids.map((id) => `<div class="cell" data-sym="${id}">${slotSvg(id)}</div>`).join(''); },

  drawStatic() {
    document.querySelectorAll('#reels .reel').forEach((reel, c) => {
      reel.querySelector('.strip').innerHTML = this.cellsHtml([0, 1, 2].map((r) => this.grid[r][c]));
      reel.querySelector('.strip').style.transition = 'none';
      reel.querySelector('.strip').style.transform = 'translateY(0)';
    });
  },

  refresh() {
    const btn = $('#btn-spin');
    btn.disabled = this.spinning || Store.s.spins <= 0;
    btn.textContent = Store.s.spins > 0 ? 'SPIN' : 'No spins left';
    const ms = Store.nextSpinMs();
    $('#slot-refill').textContent = Store.s.spins >= Store.MAX_SPINS
      ? `Spins full (${Store.MAX_SPINS})`
      : `+1 free spin in ${fmtTime(ms)}`;
  },

  async spin() {
    if (this.spinning || !Store.useSpin()) return;
    this.spinning = true;
    App.refresh();
    $('#slot-win').classList.remove('big', 'show');
    $('#slot-win').textContent = 'Spinning…';
    document.querySelectorAll('#reels .cell').forEach((c) => c.classList.remove('win'));

    const result = SlotLogic.roll();
    const N = 18;
    const reels = [...document.querySelectorAll('#reels .reel')];
    reels.forEach((reel, c) => {
      const strip = reel.querySelector('.strip');
      const current = [0, 1, 2].map((r) => this.grid[r][c]);
      const filler = Array.from({ length: N - 6 }, () => SlotLogic.pick(Math.random));
      const finals = [0, 1, 2].map((r) => result[r][c]);
      // the strip scrolls from the bottom (current symbols) to the top (final symbols)
      strip.innerHTML = this.cellsHtml([...finals, ...filler, ...current]);
      strip.style.transition = 'none';
      strip.style.transform = `translateY(${-((N - 3) / N) * 100}%)`;
      void strip.offsetHeight;
      strip.style.transition = `transform ${1.1 + c * .45}s cubic-bezier(.15,.75,.25,1.04)`;
      strip.style.transform = 'translateY(0)';
    });
    await sleep(1100 + 2 * 450 + 150);
    this.grid = result;
    this.drawStatic();

    const out = SlotLogic.evaluate(result);
    const cellEl = (r, c) => reels[c].querySelectorAll('.cell')[r];
    out.wins.forEach((w) => w.cells.forEach(([r, c]) => cellEl(r, c).classList.add('win')));
    out.scatterCells.forEach(([r, c]) => cellEl(r, c).classList.add('win'));
    if (out.coins) Store.earn(out.coins);
    if (out.spins) Store.addSpins(out.spins);
    Store.s.stats.bestSpin = Math.max(Store.s.stats.bestSpin, out.coins);
    Store.save();

    const msg = $('#slot-win');
    const parts = [];
    if (out.coins) parts.push(`+🪙 ${out.coins}`);
    if (out.spins) parts.push(`+${out.spins} spins`);
    msg.textContent = parts.length ? (out.wins.length ? 'WIN! ' : '') + parts.join('  ') : 'No luck. Try again!';
    msg.classList.add('show');
    msg.classList.toggle('big', out.wins.length > 0);
    this.spinning = false;
    App.refresh();
  }
};

function fmtTime(ms) {
  const t = Math.ceil(ms / 1000), m = Math.floor(t / 60), s = t % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
