[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Iruwae/best-racing-game-20261202-2000-r3/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Iruwae/best-racing-game-20261202-2000-r3/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Lumen Night GP — Real 3D F1 Night Street Race

A real 3D Formula 1 street race under floodlights, built for the
[make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

- **Real 3D, hand-written engine** — perspective projection, painter's-algorithm
  sorting, planar wet-road reflections. No Three.js, no vendor libraries, no
  external assets, no network. Every line written for this game.
- **F1 cars** — open-wheel single-seaters with front/rear wings, halo and
  exposed slicks. Player car red #16, rivals blue #23, yellow #4, green #7.
- **Night street circuit** — floodlight poles with light cones and pools of
  light, glowing barriers, a lit city skyline, rain, spray and wet asphalt
  that mirrors the lights, barriers and cars.
- **Race** — 3 laps, 3 rubber-banded AI rivals, LAP / speed / time / POS HUD,
  minimap, sector label, DRS + ERS readouts, checkered finish, 3-2-1-GO
  auto-start. Keyboard (arrows / WASD) and touch controls.

## Play

Open `game/index.html` in a browser, or serve the repo root and visit
`game/index.html`. Screenshot states: `game/index.html?shot=play|start|hairpin|finish`.

## How it works

- `game/src/math3d.js` — vectors, matrices, lookAt + perspective camera.
- `game/src/track.js` — closed-loop Catmull-Rom street circuit with elevation,
  floodlights, glowing barriers and the skyline.
- `game/src/car.js` — the F1 model (boxes with night face-shading) and the
  box-to-faces emitter.
- `game/src/rivals.js` — AI pace, corner limits and rubber-banding.
- `game/src/render.js` — the software 3D renderer: sky, skyline, track,
  wet reflections, light cones, spray, rain, speed lines.
- `game/src/game.js` — arcade physics, chase camera, HUD and minimap.
- `game/src/shots.js` — deterministic frozen frames for the 4 screenshots.
- `main.ts` — entrypoint: copies `game/` + `screenshots/` into
  `MAKEFUN_OUTPUT_DIR` and writes `dossier.json` (never touches the output
  directory itself, only the entries inside it).
