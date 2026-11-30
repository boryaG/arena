# Red or Black Arena

A small 3D card party game in plain HTML/CSS/JS (Three.js vendored in `js/vendor/`), with no build step.

**Play:** https://claude.ai/artifact/5NnKBzxSc7Kw3CenwMiBr5 (private claude.ai page, updated by Claude after each change), or https://boryag.github.io/arena/ once GitHub Pages is turned on in Settings → Pages. On your phone, use "Add to Home Screen" (Safari: Share menu; Chrome: ⋮ menu) to install it like an app.
Locally: open `index.html` in a browser. Test: `node tests/smoke.js`.

## How the app works
- **First launch:** enter your name and pick your animal. Change them later in Settings (gear icon in the lobby).
- **Lobby:** coins, spins, settings, arenas and the Lucky Slot.
- **Arenas:** Meadow Cliff costs 🪙100 to enter and the winner takes 🪙800. Desert Mesa is locked for now.
- **Lucky Slot:** a 3×3 slot with 5 lines (3 rows and 2 diagonals). Spins refill, one every 5 minutes up to 20.
- Decision time is **5 seconds** by default and can be changed in Settings.

## Rules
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
