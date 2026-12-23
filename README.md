# kart-racer-game-1222

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/a5044673838-gif/kart-racer-game-1222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/a5044673838-gif/kart-racer-game-1222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Lantern Bay Kart GP** is an original top-down kart racer that runs
entirely from static files in a desktop browser: no build step, no
network requests, no external assets. Every track, kart, lantern and
sound is drawn or synthesised by the game's own code.

You start 5th on an eight-kart grid and race three laps against seven
named rivals (Pico, Suki, Otto, Bramble, Wren, Miso and Jago), each in
their own colours, each picking a racing line, braking for bends,
drifting the hairpins and firing items back at you.

## Tracks

- **Lantern Bay Sunset** — a bay-side loop at dusk: sandy shore, a
  pond in the infield, palm trees, a grandstand on the start straight
  and one tight hairpin. The dirt apron inside the hairpin is a
  shortcut if you dare; grass is slow.
- **Pine Hollow Night** — a forest night race under the lanterns:
  kinked straights, snowy pines, tyre stacks on the outside of every
  bend and a frozen pond in the middle.

Both tracks have red-white kerbs (grippy), a chequered start/finish
line under a banner arch, painted grid slots, glowing item-box rows,
a live minimap and sample-by-sample progress tracking, so cutting
across the infield never fakes a lap.

## How to play

- **Drive:** Arrow keys or WASD (steer, accelerate, brake, reverse).
  Holding the mouse and sliding left/right also steers.
- **Drift:** hold Shift while steering at speed. Sparks turn blue,
  then orange, then violet the longer you hold the slide; release
  Shift to cash the charge in as a boost.
- **Items:** drive through a glowing `?` box, then press Space (or E,
  or click) to use what you rolled:
  - *Turbo Pepper* — a fiery straight-line boost.
  - *Oil Slick* — drops behind you; anyone who touches it spins once.
  - *Seeker Star* — homes in on the kart ahead of you.
  - *Bubble Shield* — blocks one hit, then pops.
  Leaders mostly draw defence; the back of the pack draws comebacks,
  so a race can turn on the last corner. A hit spins you exactly
  once — no stun-lock.
- **P** pause, **M** mute, **R** restart, **T** title, **H** help.

The HUD shows LAP 1/3, your live position, the full eight-kart
standings, your item slot, a minimap with every kart on it, and a
speedometer that flares when you boost. Cross the line first after
three laps for the podium and confetti; the final standings list
every finisher's time.

Sound is all WebAudio synthesis: an engine that follows your speed,
countdown beeps, pickup chimes, boost whoosh, spin thuds and a finish
fanfare. Nothing is loaded from disk or network.

## Run it

Play locally (Node 22 or later, standard library only):

```sh
node serve.ts
# open http://localhost:8080
```

Hand the game in the way the grader does — copy `game/` and
`screenshots/` to an output directory and write `dossier.json`:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

Any static file server pointed at `game/` works too; `game/index.html`
is the whole entry point.

## Screenshots

`screenshots/` holds four real renders of the game, taken from its
deterministic screenshot scenes (`shots.json` lists them):

1. `1-grid.jpg` (`?shot=grid&seed=7`) — the eight-kart grid under the
   finish arch, item boxes ahead, LAP 1/3 on the HUD.
2. `2-race.jpg` (`?shot=race&seed=7`) — Pine Hollow Night, mid-drift
   with orange sparks on lap 2.
3. `3-items.jpg` (`?shot=items&seed=7`) — a Seeker Star away, a rival
   spun out, an oil slick on the road.
4. `4-finish.jpg` (`?shot=finish&seed=7`) — chequered flag, podium
   and final standings.

## Layout

- `main.ts` — hand-in program: copies `game/` and `screenshots/` to
  `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json` with
  `buildDossier` from `vendor/makefun-game.ts` (the kit library,
  unchanged).
- `serve.ts` — tiny static server for local play on port 8080.
- `game/index.html`, `game/style.css` — page shell and canvas.
- `game/src/track.js` — the two circuits: spline centreline, surface
  tests, pre-rendered track painting.
- `game/src/karts.js` — racer roster, kart physics, drift/boost/spin,
  rival AI, standings.
- `game/src/items.js` — item boxes, the four pickups, homing stars,
  oil slicks, shield blocks.
- `game/src/render.js` — camera, karts, HUD, minimap, title, help,
  countdown and podium screens.
- `game/src/audio.js` — synthesised engine and effects.
- `game/src/main.js` — game loop, input, particles, screenshot scenes.
- `screenshots/` — the four renders above; `shots.json` maps each to
  its `?shot=` scene.

## License

MIT — see `LICENSE`.
