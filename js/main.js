/*
 * App flow: Welcome (first launch only) -> Lobby -> Arena match / Slot / Settings.
 */
let game = null;

const App = {
  arena: null,          // arena of the current/last match

  // fill every counter on screen from the save
  refresh() {
    Store.refill();
    const s = Store.s;
    const a = animalById(s.animal);
    document.querySelectorAll('.js-coins').forEach((el) => (el.textContent = money(s.coins)));
    document.querySelectorAll('.js-spins').forEach((el) => (el.textContent = `🎰 ${s.spins}`));
    document.querySelectorAll('.js-name').forEach((el) => (el.textContent = s.name));
    document.querySelectorAll('.js-emoji').forEach((el) => (el.textContent = a.emoji));
    document.querySelectorAll('.js-wins').forEach((el) => (el.textContent = s.stats.wins));
    const next = Store.nextSpinMs();
    document.querySelectorAll('.js-slot-sub').forEach((el) => (el.textContent =
      s.spins > 0 ? `${s.spins} spins ready` : `Next free spin in ${fmtTime(next)}`));
    if (!$('#lobby').classList.contains('hidden')) this.renderArenas();
    SlotUI.refresh();
  },

  renderArenas() {
    const html = CONFIG.arenas.map((ar) => {
      const poor = Store.s.coins < ar.entry;
      const state = ar.locked ? 'locked' : poor ? 'poor' : 'open';
      const action = ar.locked ? '<span class="lock">🔒 Locked</span>'
        : poor ? `<span class="need">Need ${money(ar.entry)}<br><small>Spin the slot!</small></span>`
        : '<span class="go">Play ›</span>';
      return `<button class="arena-card ${state}" data-id="${ar.id}" ${ar.locked ? 'disabled' : ''}>
        <span class="ar-ico">${ar.icon}</span>
        <span class="ar-txt"><b>${escapeHtml(ar.name)}</b>
          <span>Entry ${money(ar.entry)} · Win ${money(ar.prize)}</span></span>
        ${action}
      </button>`;
    }).join('');
    // only touch the DOM when something changed, so taps aren't lost mid-press
    if (html !== this._arenaHtml) { $('#arena-list').innerHTML = html; this._arenaHtml = html; }
  },

  go(screen) {
    UI.showScreen(screen);
    this.refresh();
  },

  // ---------- first launch ----------
  showWelcome() {
    let pickA = Store.s.animal;
    const draw = () => renderAnimalPicker($('#w-animals'), pickA, (id) => { pickA = id; draw(); });
    draw();
    const name = $('#w-name'), btn = $('#btn-welcome');
    name.addEventListener('input', () => (btn.disabled = !name.value.trim()));
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter' && name.value.trim()) btn.click(); });
    btn.addEventListener('click', () => {
      Store.setProfile(name.value.trim(), pickA);
      this.go('lobby');
    });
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
      this.go('lobby');
    };
    const reset = $('#btn-reset');
    reset.textContent = 'Reset progress';
    reset.onclick = () => {
      if (reset.dataset.armed) {
        Store.reset();
        location.reload();
      } else {
        reset.dataset.armed = '1';
        reset.textContent = 'Tap again to erase coins, spins and stats';
        setTimeout(() => { delete reset.dataset.armed; reset.textContent = 'Reset progress'; }, 4000);
      }
    };
    this.go('settings');
  },

  // ---------- arena ----------
  play(arenaId) {
    const ar = CONFIG.arenas.find((a) => a.id === arenaId);
    if (!ar || ar.locked || !Store.spend(ar.entry)) return this.go('lobby');
    this.arena = ar;
    game?.stop();
    game = new Game({ name: Store.s.name, species: Store.s.animal, time: Store.s.settings.time, arena: ar });
    game.start();
  },

  leaveMatch() {
    const btn = $('#btn-back');
    if (game && game.phase !== 'over' && !btn.dataset.armed) {
      btn.dataset.armed = '1';
      UI.setStatus('Tap back again to leave. You lose the entry fee.');
      setTimeout(() => delete btn.dataset.armed, 3000);
      return;
    }
    delete btn.dataset.armed;
    game?.stop();
    this.go('lobby');
  }
};

function renderAnimalPicker(el, selected, onPick) {
  el.innerHTML = ANIMALS.map((a) =>
    `<button type="button" class="ani${a.id === selected ? ' on' : ''}" data-id="${a.id}" aria-label="${a.id}" title="${a.id}">${a.emoji}</button>`).join('');
  el.onclick = (e) => { const b = e.target.closest('.ani'); if (b) onPick(b.dataset.id); };
}

// ---------- boot ----------
Store.load();
UI.buildWorld();
SlotUI.init();

$('#btn-settings').addEventListener('click', () => App.openSettings());
$('#btn-slot').addEventListener('click', () => App.go('slot'));
$('#arena-list').addEventListener('click', (e) => {
  const c = e.target.closest('.arena-card');
  if (c && c.classList.contains('open')) App.play(c.dataset.id);
  else if (c && c.classList.contains('poor')) App.go('slot');
});
document.querySelectorAll('.js-to-lobby').forEach((b) => b.addEventListener('click', () => App.go('lobby')));
$('#btn-back').addEventListener('click', () => App.leaveMatch());
$('#btn-again').addEventListener('click', () => App.play(App.arena.id));
$('#btn-lobby').addEventListener('click', () => { game?.stop(); App.go('lobby'); });
document.querySelectorAll('#hand .card').forEach((c) =>
  c.addEventListener('click', () => game?.submit(game.human, c.dataset.choice)));
// keyboard: R = red, B = black
document.addEventListener('keydown', (e) => {
  if (!game || $('#game').classList.contains('hidden')) return;
  if (e.key === 'r' || e.key === 'ArrowLeft') game.submit(game.human, 'red');
  if (e.key === 'b' || e.key === 'ArrowRight') game.submit(game.human, 'black');
});
setInterval(() => App.refresh(), 1000);

if (Store.isNew()) App.showWelcome(); else App.go('lobby');

// Installable app (Add to Home Screen). Skipped when opened as a local file.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
