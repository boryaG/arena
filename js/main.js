/*
 * App flow: Welcome (first launch only) -> Home (slot · chest/daily · arena map · pins) -> match -> results.
 */
let game = null;

const App = {
  arena: null,          // arena of the current/last match
  editPins: false,

  // ---------- counters everywhere ----------
  refresh() {
    const s = Store.s, now = Date.now();
    const a = animalById(s.animal);
    const set = (sel, fn) => document.querySelectorAll(sel).forEach(fn);
    set('.js-coins', (el) => (el.textContent = coinsTxt(s.coins)));
    set('.js-gems', (el) => (el.textContent = gemsTxt(s.diamonds)));
    set('.js-name', (el) => (el.textContent = s.name));
    set('.js-emoji', (el) => (el.textContent = a.emoji));
    set('.js-level', (el) => (el.textContent = s.level));
    set('.js-xpfill', (el) => (el.style.width = Math.min(100, (s.xp / CONFIG.xpNeeded(s.level)) * 100) + '%'));

    // coin chest
    const inChest = Store.chestAmount(now), cap = Store.chestCap();
    $('#chest-sub').textContent = inChest >= cap
      ? `${coinsTxt(inChest)} · full!`
      : `${coinsTxt(inChest)} of ${fmtNum(cap)} · +${fmtNum(CONFIG.chest.amount)} in ${fmtTime(Store.chestNextMs(now))}`;
    $('#chest-fill').style.width = (inChest / cap) * 100 + '%';
    $('#btn-chest').disabled = inChest === 0;

    // daily bonus
    const canDaily = Store.canClaimDaily(now);
    const streak = canDaily ? Store.nextStreak(now) : s.daily.streak;
    const rw = CONFIG.daily[streak - 1] || CONFIG.daily[0];
    $('#daily-sub').textContent = canDaily
      ? `Day ${streak}: ${coinsTxt(rw.coins)}${rw.diamonds ? ' + ' + gemsTxt(rw.diamonds) : ''}`
      : `Come back tomorrow · ${fmtTime(msToMidnight(now))}`;
    $('#daily-dots').innerHTML = CONFIG.daily.map((_, i) =>
      `<i class="${i < (canDaily ? streak - 1 : streak) ? 'done' : ''}${canDaily && i === streak - 1 ? ' today' : ''}"></i>`).join('');
    $('#btn-daily').disabled = !canDaily;

    if (!$('#home').classList.contains('hidden')) { this.renderMap(); this.renderPins(); }
    SlotUI.refresh();
  },

  go(screen) {
    UI.showScreen(screen);
    this.refresh();
  },

  goHome(zone = 'zone-hub') {
    this.go('home');
    this.scrollTo(zone, false);
  },

  scrollTo(id, smooth = true) {
    const box = $('#home-scroll'), el = document.getElementById(id);
    if (box && el) box.scrollTo({ top: el.offsetTop - 8, behavior: smooth ? 'smooth' : 'auto' });
  },

  // ---------- arena map: endless, newest at the top, the next 3 locked arenas teased above ----------
  renderMap() {
    const n = Store.s.unlocked.length, top = n + 3;
    const list = Array.from({ length: top }, (_, k) => Arenas.get(top - 1 - k));
    const key = n + '|' + Store.s.diamonds + '|' + Store.s.pins.join();
    if (key === this._mapKey) return;
    this._mapKey = key;
    const ROW = 132;
    const xs = list.map((ar) => 50 + Math.sin(ar.index * 1.25) * 26);   // winding path
    const path = `<svg class="map-path" viewBox="0 0 100 ${list.length * ROW}" preserveAspectRatio="none">
      <polyline points="${list.map((_, k) => `${xs[k]},${k * ROW + 48}`).join(' ')}" vector-effect="non-scaling-stroke"/></svg>`;
    const nextId = Store.nextLocked().id;
    const nodes = list.map((ar, k) => {
      const open = Store.isUnlocked(ar), next = ar.id === nextId;
      const pinned = Store.s.pins.includes(ar.id);
      const pct = Math.min(100, (Store.s.diamonds / ar.unlockCost) * 100);
      return `<button class="node ${open ? 'open' : 'locked'}${next ? ' next' : ''}" data-id="${ar.id}" style="left:${xs[k]}%;top:${k * ROW}px">
        <span class="node-ico">${open ? ar.icon : '🔒'}${pinned ? '<i class="pin-mark">📌</i>' : ''}</span>
        <span class="node-name">${ar.icon} ${escapeHtml(ar.name)}</span>
        <span class="node-place">${escapeHtml(ar.place)}</span>
        <span class="node-sub">${open ? `${gemsTxt(ar.entry)} → ${gemsTxt(ar.prize)}` : `Unlock: ${gemsTxt(ar.unlockCost)}`}</span>
        ${next ? `<span class="node-meter"><i style="width:${pct}%"></i></span>` : ''}
      </button>`;
    }).join('');
    $('#map').style.height = list.length * ROW + 'px';
    $('#map').innerHTML = path + nodes;
  },

  unlockFlow(ar) {
    const next = Store.nextLocked();
    if (ar.id !== next.id) return this.toast(`🔒 Unlock ${next.name} first`);
    const have = Store.s.diamonds, can = have >= ar.unlockCost;
    this.modal(`<div class="m-head"><span class="m-ico">${ar.icon}</span><div><h3>Unlock ${escapeHtml(ar.name)}</h3><p>${escapeHtml(ar.place)} · 10 players</p></div></div>
      ${modeInfo(ar)}
      <div class="m-stats"><div><small>Entry</small><b>${gemsTxt(ar.entry)}</b></div><div><small>Winner takes</small><b>${gemsTxt(ar.prize)}</b></div></div>
      <div class="m-stats"><div><small>Unlock price</small><b>${gemsTxt(ar.unlockCost)}</b></div><div><small>You have</small><b>${gemsTxt(have)}</b></div></div>
      <span class="node-meter big"><i style="width:${Math.min(100, (have / ar.unlockCost) * 100)}%"></i></span>
      <button class="btn" data-unlock ${can ? '' : 'disabled'}>${can ? `Unlock · ${gemsTxt(ar.unlockCost)}` : `Need ${gemsTxt(ar.unlockCost - have)} more`}</button>
      ${can ? '' : '<button class="btn-ghost" data-goslot>Win diamonds in the slot</button>'}
      <button class="btn-ghost" data-close>Close</button>`, (e) => {
      if (e.target.closest('[data-goslot]')) { this.closeModal(); this.scrollTo('zone-slot'); return; }
      if (!e.target.closest('[data-unlock]')) return;
      if (!Store.unlockArena(ar)) return;
      this.toast(`🔓 ${ar.name} unlocked!`);
      this.refresh();
      this.pinFlow(ar, `${ar.name} unlocked! Pin it?`);
    });
  },

  // ---------- pinned shortcuts ----------
  renderPins() {
    const canAdd = Store.s.unlocked.some((id) => !Store.s.pins.includes(id));
    const html = Store.s.pins.map((id, i) => {
      const ar = id && Arenas.byId(id);
      if (!ar) return canAdd ? `<button class="pin empty" data-slot="${i}" aria-label="Add pinned arena">+</button>`
        : `<button class="pin empty none" disabled title="Every unlocked arena is already pinned">+</button>`;
      return `<div class="pin-wrap"><button class="pin" data-slot="${i}" data-id="${ar.id}" title="${escapeHtml(ar.name)}">
          <span class="pin-ico">${ar.icon}</span><span class="pin-sub">${gemsTxt(ar.entry)}</span></button>
          ${this.editPins ? `<button class="pin-x" data-remove="${i}" aria-label="Remove ${escapeHtml(ar.name)}">×</button>` : ''}
          <span class="pin-name">${escapeHtml(ar.name)}</span></div>`;
    }).join('') + `<button class="pin-edit${this.editPins ? ' on' : ''}" aria-label="Edit pinned arenas">${this.editPins ? 'Done' : '✎ Edit'}</button>`;
    if (html !== this._pinHtml) { $('#pins').innerHTML = html; this._pinHtml = html; }
  },

  // ---------- modal ----------
  modal(html, onClick) {
    const m = $('#modal');
    m.querySelector('.modal-box').innerHTML = html;
    m.classList.remove('hidden');
    m.onclick = (e) => {
      if (e.target === m || e.target.closest('[data-close]')) return this.closeModal();
      onClick && onClick(e);
    };
  },
  closeModal() { $('#modal').classList.add('hidden'); },

  confirmArena(ar) {
    const can = Store.s.diamonds >= ar.entry;
    const pinned = Store.s.pins.includes(ar.id);
    this.modal(`<div class="m-head"><span class="m-ico">${ar.icon}</span><div><h3>${escapeHtml(ar.name)}</h3>
        <p>${escapeHtml(ar.place)} · 10 players</p></div></div>
      ${modeInfo(ar)}
      <div class="m-stats"><div><small>Entry</small><b>${gemsTxt(ar.entry)}</b></div><div><small>Winner takes</small><b>${gemsTxt(ar.prize)}</b></div></div>
      <button class="btn" data-play ${can ? '' : 'disabled'}>${can ? `Play · ${gemsTxt(ar.entry)}` : `Need ${gemsTxt(ar.entry)}`}</button>
      ${can ? '' : '<button class="btn-ghost" data-goslot>Win diamonds in the slot</button>'}
      ${pinned ? '' : '<button class="btn-ghost" data-pin>📌 Pin to shortcuts</button>'}
      <button class="btn-ghost" data-close>Close</button>`, (e) => {
      if (e.target.closest('[data-play]')) { this.closeModal(); this.play(ar.id); }
      else if (e.target.closest('[data-goslot]')) { this.closeModal(); this.scrollTo('zone-slot'); }
      else if (e.target.closest('[data-pin]')) this.pinFlow(ar);
    });
  },

  // pin an arena: empty slot if there is one, otherwise choose which pin to replace
  pinFlow(ar, title = 'Pin to shortcuts') {
    const empty = Store.emptyPin();
    const slots = Store.s.pins.map((id, i) => {
      const p = id && Arenas.byId(id);
      return `<button class="slot-opt" data-slot="${i}">${p ? `<span>${p.icon}</span><b>${escapeHtml(p.name)}</b><small>Replace</small>`
        : '<span>+</span><b>Empty</b><small>Use this slot</small>'}</button>`;
    }).join('');
    this.modal(`<div class="m-head"><span class="m-ico">${ar.icon}</span><div><h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(ar.name)} · ${escapeHtml(ar.place)}</p></div></div>
      ${empty >= 0 ? `<button class="btn" data-slot="${empty}">Add to empty shortcut</button><p class="hint">or replace one:</p>`
        : '<p class="hint">All 3 shortcuts are used. Pick one to replace:</p>'}
      <div class="slot-opts">${slots}</div>
      <button class="btn-ghost" data-close>Not now</button>`, (e) => {
      const b = e.target.closest('[data-slot]');
      if (!b) return;
      Store.setPin(+b.dataset.slot, ar.id);
      this.closeModal(); this.toast(`📌 ${ar.name} pinned`); this.refresh();
    });
  },

  // "+" on an empty shortcut: searchable list of unlocked arenas
  pickerFlow(slot) {
    this.modal(`<div class="m-head"><span class="m-ico">📌</span><div><h3>Add a shortcut</h3><p>Your unlocked arenas</p></div></div>
      <input id="pick-q" class="search" type="search" placeholder="Search arenas by name" autocomplete="off" />
      <div id="pick-list" class="pick-list"></div>
      <button class="btn-ghost" data-close>Cancel</button>`, (e) => {
      const b = e.target.closest('[data-pick]');
      if (!b) return;
      Store.setPin(slot, b.dataset.pick);
      this.closeModal(); this.refresh();
    });
    const draw = () => {
      // each arena can be pinned only once, so pinned ones aren't offered
      const free = Arenas.search(Store.s.unlocked, '').filter((ar) => !Store.s.pins.includes(ar.id));
      const list = Arenas.search(Store.s.unlocked, $('#pick-q').value).filter((ar) => !Store.s.pins.includes(ar.id));
      $('#pick-list').innerHTML = list.length ? list.map((ar) =>
        `<button class="pick-row" data-pick="${ar.id}"><span class="pr-ico">${ar.icon}</span>
          <span class="pr-txt"><b>${escapeHtml(ar.name)}</b><small>${escapeHtml(ar.place)} · ${gemsTxt(ar.entry)} → ${gemsTxt(ar.prize)}</small></span></button>`).join('')
        : `<p class="hint">${free.length ? 'No arena matches that name.' : 'All your arenas are already pinned. Unlock a new arena on the map to add one.'}</p>`;
    };
    $('#pick-q').addEventListener('input', draw);
    draw();
    setTimeout(() => $('#pick-q')?.focus(), 50);
  },

  shopFlow() {
    this.modal(`<div class="m-head"><span class="m-ico">🛒</span><div><h3>Buy coins</h3><p>Coins pay for slot spins</p></div></div>
      <div class="packs">${CONFIG.coinPacks.map((n) => `<button class="pack" data-buy="${n}"><span>🪙</span><b>${fmtNum(n)}</b></button>`).join('')}</div>
      <label>Any amount <input id="buy-n" type="number" min="1" max="10000000" value="2500" /></label>
      <button class="btn" data-buy-custom>Buy</button>
      <p class="hint test-note">Test mode: purchases are free. Real payments get connected before release.</p>
      <button class="btn-ghost" data-close>Close</button>`, (e) => {
      let n = 0;
      const b = e.target.closest('[data-buy]');
      if (b) n = +b.dataset.buy;
      else if (e.target.closest('[data-buy-custom]')) n = Math.min(10000000, Math.max(0, parseInt($('#buy-n').value, 10) || 0));
      if (!n) return;
      Store.buyCoins(n); this.closeModal(); this.toast(`+${coinsTxt(n)}`); this.refresh();
    });
  },

  toast(text) {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = text;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  },

  // ---------- first launch ----------
  showWelcome() {
    let pickA = Store.s.animal;
    const draw = () => renderAnimalPicker($('#w-animals'), pickA, (id) => { pickA = id; draw(); });
    draw();
    const name = $('#w-name'), btn = $('#btn-welcome');
    name.addEventListener('input', () => (btn.disabled = !name.value.trim()));
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter' && name.value.trim()) btn.click(); });
    btn.addEventListener('click', () => { Store.setProfile(name.value.trim(), pickA); this.goHome(); });
    this.go('welcome');
  },

  // ---------- settings ----------
  openSettings() {
    let pickA = Store.s.animal;
    const draw = () => renderAnimalPicker($('#s-animals'), pickA, (id) => { pickA = id; draw(); });
    draw();
    $('#s-name').value = Store.s.name;
    $('#s-time').value = Store.s.settings.time;
    $('#btn-save').onclick = () => {
      const nm = $('#s-name').value.trim();
      if (nm) Store.s.name = nm;
      Store.s.animal = pickA;
      Store.s.settings.time = Math.min(60, Math.max(3, parseInt($('#s-time').value, 10) || CONFIG.decisionTime));
      Store.save();
      this.goHome();
    };
    const reset = $('#btn-reset');
    reset.textContent = 'Reset progress';
    reset.onclick = () => {
      if (reset.dataset.armed) { Store.reset(); location.reload(); return; }
      reset.dataset.armed = '1';
      reset.textContent = 'Tap again to erase coins, diamonds and levels';
      setTimeout(() => { delete reset.dataset.armed; reset.textContent = 'Reset progress'; }, 4000);
    };
    this.go('settings');
  },

  // ---------- arena match ----------
  play(arenaId) {
    const ar = Arenas.byId(arenaId);
    if (!ar || !Store.isUnlocked(ar)) return this.goHome('zone-map');
    if (!Store.spendGems(ar.entry)) return this.confirmArena(ar);
    this.arena = ar;
    game?.stop();
    Arena3D.setTheme(ar.theme);
    const Mode = ar.mode === 'duel' ? DuelGame : Game;
    game = new Mode({ name: Store.s.name, species: Store.s.animal, time: Store.s.settings.time, arena: ar });
    game.start();
  },

  // you're out: leave right away, keeping the XP for the rounds you survived
  leaveAfterLoss() {
    if (!game || game.human.status !== 'fallen' || game.phase === 'over') return;
    const h = game.human, st = Store.s.stats;
    st.games++; st.falls++;
    const rounds = Math.max(0, (h.outRound || 1) - 1) + (h.duelWins || 0) * 2;
    const xp = CONFIG.xpForMatch({ rounds, won: false, arenaIndex: game.arena.index });
    Store.addXp(xp);
    Store.save();
    game.stop();
    UI.setOut(false);
    this.goHome('zone-map');
    this.toast(`+${xp} XP`);
  },

  leaveMatch() {
    const btn = $('#btn-back');
    if (game && game.human.status === 'fallen' && game.phase !== 'over') return this.leaveAfterLoss();
    if (game && game.phase !== 'over' && !btn.dataset.armed) {
      btn.dataset.armed = '1';
      UI.setStatus('Tap back again to leave. You lose the entry fee.');
      setTimeout(() => delete btn.dataset.armed, 3000);
      return;
    }
    delete btn.dataset.armed;
    game?.stop();
    UI.setOut(false);
    this.goHome('zone-map');
  }
};

function renderAnimalPicker(el, selected, onPick) {
  el.innerHTML = ANIMALS.map((a) =>
    `<button type="button" class="ani${a.id === selected ? ' on' : ''}" data-id="${a.id}" aria-label="${a.id}" title="${a.id}">${a.emoji}</button>`).join('');
  el.onclick = (e) => { const b = e.target.closest('.ani'); if (b) onPick(b.dataset.id); };
}

function modeInfo(ar) {
  return `<p class="mode-info">${ar.mode === 'duel'
    ? '⚔️ <b>Duel:</b> each turn, tap an animal to knock it out. Everyone picked falls. The last 1 or 2 standing win the round ⭐. First to ⭐⭐⭐ takes the prize.'
    : '🃏 <b>Dilemma:</b> two cards. ♥ Red grabs the prize, but only if you are the only red. 2+ reds fall off. ♠ Black stays.'}</p>`;
}

function msToMidnight(now) { const d = new Date(now); d.setHours(24, 0, 0, 0); return d - now; }

// ---------- boot ----------
Store.load();
UI.buildWorld();
SlotUI.init();

$('#btn-settings').addEventListener('click', () => App.openSettings());
document.querySelectorAll('.js-open-shop').forEach((b) => b.addEventListener('click', () => App.shopFlow()));
$('#btn-chest').addEventListener('click', () => {
  const got = Store.collectChest();
  if (got) App.toast(`+${coinsTxt(got)}`);
  App.refresh();
});
$('#btn-daily').addEventListener('click', () => {
  const r = Store.claimDaily();
  if (r) App.toast(`Day ${r.streak}: +${coinsTxt(r.coins)}${r.diamonds ? '  +' + gemsTxt(r.diamonds) : ''}`);
  App.refresh();
});
$('#map').addEventListener('click', (e) => {
  const n = e.target.closest('.node');
  if (!n) return;
  const ar = Arenas.byId(n.dataset.id);
  if (Store.isUnlocked(ar)) App.confirmArena(ar);
  else App.unlockFlow(ar);
});
$('#pins').addEventListener('click', (e) => {
  const x = e.target.closest('[data-remove]');
  if (x) { Store.removePin(+x.dataset.remove); App.refresh(); return; }
  if (e.target.closest('.pin-edit')) { App.editPins = !App.editPins; App.refresh(); return; }
  const p = e.target.closest('.pin');
  if (!p) return;
  if (p.classList.contains('empty')) App.pickerFlow(+p.dataset.slot);
  else App.confirmArena(Arenas.byId(p.dataset.id));
});
document.querySelectorAll('.quicknav [data-zone]').forEach((b) => b.addEventListener('click', () => App.scrollTo(b.dataset.zone)));
document.querySelectorAll('.js-to-lobby').forEach((b) => b.addEventListener('click', () => App.goHome()));
$('#btn-back').addEventListener('click', () => App.leaveMatch());
$('#btn-leave').addEventListener('click', () => App.leaveAfterLoss());
$('#btn-again').addEventListener('click', () => App.play(App.arena.id));
$('#btn-lobby').addEventListener('click', () => { game?.stop(); App.goHome('zone-map'); });
document.querySelectorAll('#hand .card').forEach((c) =>
  c.addEventListener('click', () => game?.submit(game.human, c.dataset.choice)));
// keyboard: R = red, B = black
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') App.closeModal();
  if (!game || $('#game').classList.contains('hidden')) return;
  if (e.key === 'r' || e.key === 'ArrowLeft') game.submit(game.human, 'red');
  if (e.key === 'b' || e.key === 'ArrowRight') game.submit(game.human, 'black');
});
setInterval(() => App.refresh(), 1000);

if (Store.isNew()) App.showWelcome(); else App.goHome();

// Installable app (Add to Home Screen). Skipped when opened as a local file.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
