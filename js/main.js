let game = null;

// Animal picker in the lobby (remembered in this browser)
let chosenAnimal = 'fox';
try { chosenAnimal = localStorage.getItem('arena.animal') || 'fox'; } catch {}
function renderAnimalPicker() {
  $('#animal-pick').innerHTML = ANIMALS.map((a) =>
    `<button type="button" class="ani${a.id === chosenAnimal ? ' on' : ''}" data-id="${a.id}" aria-label="${a.id}" title="${a.id}">${a.emoji}</button>`).join('');
}
renderAnimalPicker();
$('#animal-pick').addEventListener('click', (e) => {
  const b = e.target.closest('.ani');
  if (!b) return;
  chosenAnimal = b.dataset.id;
  try { localStorage.setItem('arena.animal', chosenAnimal); } catch {}
  renderAnimalPicker();
});

function startGame() {
  const clamp = (v, lo, hi, d) => Math.min(hi, Math.max(lo, parseInt(v, 10) || d));
  game?.stop();
  game = new Game({
    name: ($('#in-name').value || 'Me').trim(),
    time: clamp($('#in-time').value, 3, 120, CONFIG.decisionTime),
    prize: clamp($('#in-prize').value, 1, 1000000, CONFIG.prize),
    species: chosenAnimal
  });
  game.start();
}

$('#in-time').value = CONFIG.decisionTime;
$('#in-prize').value = CONFIG.prize;
$('#btn-start').addEventListener('click', startGame);
UI.buildWorld();
$('#btn-back').addEventListener('click', () => { game?.stop(); UI.showScreen('lobby'); });
$('#btn-again').addEventListener('click', () => { game?.stop(); UI.showScreen('lobby'); });
document.querySelectorAll('#hand .card').forEach((c) =>
  c.addEventListener('click', () => game?.submit(game.human, c.dataset.choice)));
// keyboard: R = red, B = black
document.addEventListener('keydown', (e) => {
  if (!game) return;
  if (e.key === 'r' || e.key === 'ArrowLeft') game.submit(game.human, 'red');
  if (e.key === 'b' || e.key === 'ArrowRight') game.submit(game.human, 'black');
});

// Installable app (Add to Home Screen). Skipped when opened as a local file.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
