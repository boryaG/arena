# Red or Black Arena

A small 3D card party game in plain HTML/CSS/JS (Three.js vendored in `js/vendor/`), with no build step.

**Play:** https://claude.ai/artifact/5NnKBzxSc7Kw3CenwMiBr5 (private claude.ai page, updated by Claude after each change), or https://boryag.github.io/arena/ once GitHub Pages is turned on in Settings → Pages. On your phone, use "Add to Home Screen" (Safari: Share menu; Chrome: ⋮ menu) to install it like an app.
Locally: open `index.html` in a browser. Test: `node tests/smoke.js`.

## How the app works
- **First launch:** enter your name and pick your animal. Change them later in Settings (gear icon).
- **Home** scrolls vertically:
  - **Lucky Slot** at the top: bet coins (100 to 1,000) and win 💎 diamonds.
  - **Coin chest:** +🪙500 every 2 hours, even offline, holding up to 🪙2,500.
  - **Daily bonus:** a 7-day streak.
  - **Buy coins:** any amount. This is test mode, so purchases are free for now.
  - **Arena map** at the bottom: endless. Dilemma and Duel are open, and new arenas unlock with diamonds (first one 💎100,000).
- **3 pinned arenas** sit on the side for one-tap play. New arenas can be pinned when they unlock, pins can be removed (✎ Edit), and "+" opens a searchable list.
- Arenas cost diamonds to enter and the winner takes 8× the entry. Every match gives XP.

## Endless map, two games
The map alternates **Dilemma 🃏** (two cards, red or black) and **Duel ⚔️** (tap an animal to knock it out). Both are open from the start.
After that, arenas unlock **in order** with diamonds: the 3rd (Dilemma II) costs **💎100,000** and each next one costs 1.5× more. Every pair has a new place, a new 3D look and bigger stakes.

## Duel ⚔️
10 players. Each turn everyone has the timer to **pick another player**, and everyone who gets picked is knocked off the arena.
Turns repeat until **1 or 2 are left standing**, and they win the round ⭐. If everyone gets knocked out, the round is replayed.
All players come back for the next round. **The first to ⭐⭐⭐ takes the prize** (players who reach 3 together split it).
Tap an animal in the arena (red rings show who you can pick; your target gets a gold ring) or its name tag.

## Dilemma 🃏
10 players: you and 9 bots, each a fluffy 3D animal. Pick yours in the lobby from wolf, fox, giraffe, elephant, lion, rabbit, cat, dog, bird, crocodile and kangaroo. Each round everyone has `CONFIG.decisionTime` seconds (15 by default) to pick a card:
- **♥ Red = grab the money.** If you're the *only* red, you win the whole prize (default **$100**) and the game ends.
- If **2 or more** pick red, they all **fall off the arena**, unless *everyone* picked red, in which case nobody falls.
- **♠ Black = stay.** Not picking counts as black.
- When only **2 players** are left, it's a tie and they **split the prize**.

The rules are in `js/rules.js` and tested by `node tests/rules.test.js`.

## Files
| file | what |
|---|---|
| `js/config.js` | timer, bot count, delays |
| `js/rules.js` | **game rules** |
| `js/players.js` | `Player`, `BotController` (bots pick red or black at random, `CONFIG.botRedChance`), `HumanController` |
| `js/game.js` | round loop: timer → choose → reveal → resolve → animate |
| `js/scene3d.js` | 3D arena, 11 fluffy cartoon animals, falls, coins (Three.js) |
| `js/ui.js` | HUD, labels, screens; drives the 3D scene |

## Multiplayer later
Every player has a controller with `requestDecision(ctx, submit)` and `cancel()`.
To add online players, write a `NetworkController` that calls `submit('red'|'black')` when a socket message arrives. The engine doesn't change.
For true online play, run `Game` on a server (it already has no DOM access except through `UI`) and broadcast state.

Keys: `R` / `←` = red, `B` / `→` = black.
