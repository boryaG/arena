# Red or Black Arena

A browser card game in plain HTML/CSS/JS with no build step, published by GitHub Pages from `main` at https://boryag.github.io/arena/.
Anything pushed to `main` goes live in about a minute, so `main` must always be playable.

## Layout
- App flow (`js/main.js`, `App`): Welcome (first launch only: name and animal) → Home → match → results → Home.
- Home is one vertical scroller: Lucky Slot (top) · coin chest, daily bonus, buy coins (middle) · arena map (bottom). Three pinned arena shortcuts sit on the right side, with a quick nav (Slot / Home / Map) at the bottom.
- Economy: coins → slot (bet 100/200/500/1000 coins, wins 💎 diamonds) → arena entry in diamonds → diamond prizes + XP; new arenas are bought with diamonds (first one 💎100,000).
  - Coin chest: +500 every 2h, even offline, holding up to 2,500.
  - Daily bonus: 7-day streak.
  - Buying coins is **test mode, free** (`Store.buyCoins`). Connect a real payment provider before release.
- `js/arenas.js`: an endless map alternating **Dilemma** 🃏 (even arenas) and **Duel** ⚔️ (odd arenas). Each pair is a tier with a new place and 3D theme (Dilemma II + Duel II at Desert Mesa, …). Arenas 0 and 1 are open from the start. After that, arenas unlock **in order** by paying diamonds (`Store.unlockArena`, `Store.nextLocked`): `CONFIG.unlockFirst` (💎100,000) for the 3rd, then ×`CONFIG.unlockGrowth` (1.5) for each next one. Entry is about 10×1.18^i diamonds and the prize is 8× the entry. Levels and XP are tracked but don't unlock anything.
- Two games:
  - `dilemma` (`js/game.js`, `Rules`): two cards, red/black.
  - `duel` (`js/duel.js`, `DuelRules`): each turn everyone picks a player to knock out; you pick by tapping the animal in 3D (`Arena3D.playerAt`) or its name tag, with red rings marking who you can pick and a gold ring on your target. The last 1–2 standing win the round (⭐), a round where everyone is knocked out is replayed, and the first to 3 ⭐ takes the prize (ties split it). `DuelGame` has the same interface as `Game`.
- `js/store.js`: the save in localStorage (`arena.save.v2`): profile, coins, diamonds, level/xp, chest, daily, pins, free spins, settings and stats.
- `js/slot.js`: `SlotLogic` (pure: roll, payout at a bet) and `SlotUI`. A 100-coin spin pays about 5.7 diamonds on average.
- `js/config.js`: every economy number (start, chest, daily, bets, coin packs, unlock prices, XP curve, match XP).
- Pins: Dilemma and Duel start pinned. When you unlock an arena, the game offers to pin the new arena to an empty slot or replace one. ✎ Edit shows × to remove a pin. "+" opens a searchable list of unlocked arenas.
- `js/rules.js`: the owner's rules (`Rules.resolveRound`, `Rules.share`). Always 10 players; ♥ red = grab the money, ♠ black = stay, and no pick counts as black. Exactly 1 red wins the whole prize. 2+ reds fall, unless everyone left picked red. When only 2 are left they tie and split the prize. Default prize is $100 (lobby or `CONFIG.prize`).
- `js/game.js`: round loop. It talks to the DOM only through `UI`.
- `js/players.js`: `ANIMALS` (id, emoji, colour), `Player` (has `species`) and the controllers (`BotController`, `HumanController`). Online players later get a `NetworkController`.
- `js/scene3d.js`: the 3D world (`Arena3D`), built on Three.js r149, which is vendored at `js/vendor/three.min.js` (classic UMD build, no modules). It contains the cliff-top arena, pedestals, coin pile, the 11 fluffy shell-fur cartoon animals (`animal(kind)`: wolf, fox, giraffe, elephant, lion, rabbit, cat, dog, bird, crocodile, kangaroo; all share one rig: `rig`, `arms`, `feet`, `tail`, `top`), cards, and the fall, win and coin-flight animations. Floating name labels and bubbles are HTML positioned each frame from 3D.
- `js/ui.js` and `style.css`: HUD, screens, labels. `ui.js` drives the 3D scene only through `Arena3D`.
- `?quality=low` turns off shadows, lowers resolution and reduces fur layers, for weak devices and headless tests.
- `sw.js` and `manifest.webmanifest`: make it installable from the home screen. The service worker is network-first.

## Workflow
- After pushing, confirm the commit is on GitHub (`gh api repos/boryaG/arena/commits --jq '.[0].sha'`). An earlier push once looked successful but never landed.
- After any change, run `node tests/rules.test.js` and `node tests/economy.test.js` (all cases must pass) and `node tests/smoke.js`, which walks welcome → home (slot, shop, daily) → unlock and pin → picker search → map → match → results and which plays full games at desktop and phone size (in `?quality=low`, because the headless browser renders 3D on the CPU at a few frames per second) and must print PASS twice. Look at the screenshots in `tests/out/` for visual changes.
- Keep it dependency-free. Load scripts as classic `<script>` tags, not ES modules, so `index.html` also works from a local file.
- Small, safe changes can go straight to `main`. Larger experiments go on a branch until the owner approves.

## Publishing
- After pushing, also republish the claude.ai page (https://claude.ai/artifact/5NnKBzxSc7Kw3CenwMiBr5) with the Artifact tool, passing that URL. The page file is `index.html` reduced to its `<title>`, Google Fonts and stylesheet links and `<body>` contents, with `style.css`, every `js/*.js` (including `arenas.js`, `store.js` and `slot.js`) and `js/vendor/three.min.js` sent as `files`. Service workers don't run there, which is expected.
