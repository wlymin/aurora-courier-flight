# Aurora Courier — Lantern Run over Mirelle Bay

![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261219-1200/wlymin/aurora-courier-flight/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261219-1200/wlymin/aurora-courier-flight/reward.svg)

An original flight game for the make.fun
["Make the best flight game"](https://make.fun/bounty/best-flight-game-20261219-1200)
bounty, built in an AI coding-agent session after the competition opened.
It plays fully offline in a desktop browser from its own static files —
no network requests and no image or audio assets: the terrain, aircraft,
town, sound and sky are all generated in code.

Dusk is falling on Mirelle Bay. You fly the evening lantern run in a
twin-engine courier plane: light all eight glowing lantern rings up the
valley — past the river fields, the harbour town, the lighthouse and the
storm cells — then bring the evening post down on the courier strip,
slow, gentle and heading north.

- Chase camera or cockpit camera (**C**), with a lit instrument panel:
  altitude, speed and heading gauges, throttle and airframe bars, a
  compass tape and a next-ring marker with distance.
- A recognisable valley world: patchwork fields and a winding river,
  pine slopes and snow-capped ridges, a harbour town with lit windows,
  wind turbines, a rotating lighthouse beam, birds, clouds and storm
  cells that shake the airframe.
- Complete flight loop: title screen, eight-ring course, storm
  turbulence, stall and terrain warnings, graded landing, score, and
  win / lose screens with a full debrief.
- Synthesized sound (twin engines, wind, ring chimes, fanfare) via
  WebAudio; **M** mutes.

## Play

Open `game/index.html` in desktop Chrome (or serve `game/` with any
static HTTP server). Every file it loads is under `game/`.

- **Mouse** or **arrow keys / A, D** — steer (bank and pitch)
- **W / S** — throttle up / down
- **Shift** — boost, **Space** — brake
- **C** — chase / cockpit camera, **R** — restart, **M** — sound
- **Enter** or the Start button — begin the run

Screenshot stages live at `?shot=play`, `?shot=landing`, `?shot=title`
and `?shot=win`.

## Layout

- `game/src/world.js` — Mirelle Bay: terrain heightfield and biomes,
  the river, the eight lantern rings, town, turbines, storms, clouds
- `game/src/plane.js` — the courier aircraft and its lit gauges
- `game/src/audio.js` — synthesized engines, wind and chimes
- `game/src/main.js` — flight model, 3D projection renderer, HUD,
  course logic, landing judgement and screens
- `game/src/style.css` — stage letterboxing and vignette
- `main.ts` — copies `game/` and `screenshots/` out and builds the dossier

MIT licensed; see LICENSE.
