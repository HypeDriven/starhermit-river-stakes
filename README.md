# River Stakes

**[▶ Play River Stakes on StarHermit](https://dashboard.starhermit.com/play/f824cd2f-0cd9-4508-a628-89827586e3c2)**

A riverside card salon with fixed-limit Texas Hold'em and optional no-limit Practice, played with play chips.
A StarHermit 1.71.0 engine script game with a starhermit:scene salon under a
starhermit:ui interface, over a deterministic rules engine. Played natively by the
StarHermit client and in browsers by the engine's web runtime.

## Run

```bash
starhermit .            # StarHermit 1.71.0
npm run package         # after every change: the web loader index.html + starhermit-files.json
```

## Test

```bash
npm test                # node unit tests + tests/native.mjs (tsc, starhermit check, play scripts)
npm run test:browser    # the packaged game in GPU Chrome at desktop, phone and landscape
npm run css             # tools/ui-style.css → assets/ui-style.json
```

## Modes

- **Learn** — six interactive lessons; each teaches one rule and makes you perform it.
- **Journey** — 40 authored stages up the river (every 5th is a mastery test), star ratings.
- **Daily** — one shared seed per UTC day, identical deals for everyone.
- **Practice** — choose fixed-limit or no-limit, difficulty, seats, and assists. In no-limit, use the raise slider and the −/+ buttons to set a whole-chip amount between the legal minimum and your stack. Practice is unranked.
- **Challenge** — constrained variants: move limits, speed targets, short stacks, no preflop folding.

## Controls

Pointer/touch on the action tray, or keys: `F` fold · `C`/`X` check/call · `B`/`R` bet/raise ·
`A` all-in · `Esc` pause · `U` undo · `H` hint · `S` skip ahead · `←`/`→` move between actions.
Gamepads are mapped too; keys and pads rebind in the runtime's Options.

## Architecture

```
js/rules/      pure deterministic engine: rng, cards, evaluator, engine, ai
js/session.js  AI seats, undo, replay envelopes (injectable clock)
js/content.js  themes, tutorial, 40-stage journey, challenges, daily generator, achievements
js/progress.js the save document, merge (js/merge.js), old-save and settings migration
native/        the engine client: main.ts (flow), screens.ts + hud.ts (UI), table3d.ts (salon),
               audio.ts, platform.ts, style.ts, quality.ts, i18n.ts
score-script.js  platform script: range-checks posted high scores
server.js      dev-only node server (static files, WebSocket relay; not packaged)
```

See `spec.md` for the full specification.
