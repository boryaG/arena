# Red or Black Arena

A browser card game in plain HTML/CSS/JS with no build step, published by GitHub Pages from `main` at https://boryag.github.io/arena/.
Anything pushed to `main` goes live in about a minute, so `main` must always be playable.

## Layout
- `js/rules.js`: the owner's rules (`Rules.resolveRound`, `Rules.share`). Always 10 players; ♥ red = grab the money, ♠ black = stay, and no pick counts as black. Exactly 1 red wins the whole prize. 2+ reds fall, unless everyone left picked red. When only 2 are left they tie and split the prize. Default prize is $100 (lobby or `CONFIG.prize`).
- `js/config.js`: tunables (decision time, delays, bot behaviour).
- `js/game.js`: round loop. It talks to the DOM only through `UI`.
- `js/players.js`: `Player` and the controllers (`BotController`, `HumanController`). Online players later get a `NetworkController`.
- `js/ui.js` and `style.css`: rendering and animations (the fall and winner animations are in `style.css`).
- `sw.js` and `manifest.webmanifest`: make it installable from the home screen. The service worker is network-first.

## Workflow
- After any change, run `node tests/rules.test.js` (all rules cases must pass) and `node tests/smoke.js`, which plays full games at desktop and phone size and must print PASS twice. Look at the screenshots in `tests/out/` for visual changes.
- Keep it dependency-free. Load scripts as classic `<script>` tags, not ES modules, so `index.html` also works from a local file.
- Small, safe changes can go straight to `main`. Larger experiments go on a branch until the owner approves.

## Publishing
- After pushing, also republish the claude.ai page (https://claude.ai/artifact/5NnKBzxSc7Kw3CenwMiBr5) with the Artifact tool, passing that URL. The page file is `index.html` reduced to its `<title>`, Google Fonts and stylesheet links and `<body>` contents, with `style.css` and `js/*` sent as `files`. Service workers don't run there, which is expected.
