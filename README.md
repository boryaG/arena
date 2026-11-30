# Red or Black Arena

A small card-based party game in plain HTML/CSS/JS, with no build step.

**Play:** https://claude.ai/artifact/5NnKBzxSc7Kw3CenwMiBr5 (private claude.ai page, updated by Claude after each change), or https://boryag.github.io/arena/ once GitHub Pages is turned on in Settings → Pages. On your phone, use "Add to Home Screen" (Safari: Share menu; Chrome: ⋮ menu) to install it like an app.
Locally: open `index.html` in a browser. Test: `node tests/smoke.js`.

- Each player holds 2 cards: **♥ Red = stay**, **♠ Black = leave**.
- Each round, players have `CONFIG.decisionTime` seconds (default 15, also settable in the lobby). Players who don't pick count as `null`.
- Cards are revealed, then `Rules.resolveRound` decides who **stays**, **leaves** or **loses**. Losers fall off the arena with a cartoon fall.

## Where to put your logic
`js/rules.js` → `Rules.resolveRound(players, ctx)` returns `{ stay, leave, lose }`.
The current code is a placeholder: black leaves, no pick falls, and red falls with a 30% chance.
`Rules.isGameOver` controls when the game ends.

## Files
| file | what |
|---|---|
| `js/config.js` | timer, bot count, delays |
| `js/rules.js` | **game logic (yours)** |
| `js/players.js` | `Player`, `BotController`, `HumanController` |
| `js/game.js` | round loop: timer → choose → reveal → resolve → animate |
| `js/ui.js` | DOM, layout, fall/leave animations |

## Multiplayer later
Every player has a controller with `requestDecision(ctx, submit)` and `cancel()`.
To add online players, write a `NetworkController` that calls `submit('red'|'black')` when a socket message arrives. The engine doesn't change.
For true online play, run `Game` on a server (it already has no DOM access except through `UI`) and broadcast state.

Keys: `R` / `←` = red, `B` / `→` = black.
