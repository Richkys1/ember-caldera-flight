# Ember Caldera

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Richkys1/ember-caldera-flight/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Richkys1/ember-caldera-flight/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

A dawn seaplane sortie over a drowned volcano. You lift off a buoyed lane on
the caldera lake, thread eight golden rings around the island cone and the
crater rim, ride the steam thermals when the climb looks steep, and bring
her home to a water landing judged on how gently the floats kiss the lake.

It is a complete little flight game in plain static files: no build step, no
network, no assets. Every pixel is drawn from an analytic heightfield and
every sound is synthesised with WebAudio — the puttering radial, wind over
the floats, a chime for a clean ring, a splash for the lane.

## Flying her

- **Shift / Ctrl** — throttle up and down (the wheel does fine throttle)
- **↓ / S** pull the nose up, **↑ / W** push it down
- **← → / A D** bank — bank is what turns her; **Q / E** rudder tidies up
- **Mouse drag** steers toward the pointer
- **F** flaps (lower stall, use them for the last ring and the lane)
- **C** chase / cockpit camera, **P** pause, **H** help card, **M** mute, **R** restart

Throttle makes speed, speed makes lift, and pulling hard while slow stalls
the wing — the buffet and the dropping nose tell you before the lake does.
Fuel burns, so the circuit is a decision, not just a tour: a feather
touchdown with fuel in reserve outscores a fast lap that ends in the reeds.

## The caldera

One heightfield shapes the whole basin: the flat lake, a pine-covered island
cone off-centre so the water reads as a crescent, a broken crater rim with a
low saddle in the south-east, two shore villages with their lamps still lit,
and steam vents on the island flank that shove you upward for free. The same
function flies the collision check, so what you see is what you can hit.

## Layout

- `game/index.html` — the page; opens in desktop Chrome from any static server
- `game/src/world.js` — the caldera heightfield, villages, pines, steam vents, landing lane
- `game/src/flight.js` — throttle, lift, stall, thermals, water and ground handling
- `game/src/missions.js` — the eight-ring sortie and its scoring
- `game/src/render.js` — the hand-rolled 3D projector, dawn sky, seaplane, cockpit
- `game/src/hud.js` — altitude/speed/heading gauges, compass tape, horizon, minimap, screens
- `game/src/input.js` — keyboard, mouse steering and wheel throttle
- `game/src/audio.js` — synthesised engine, wind and chimes
- `main.ts` — hands `game/` and `screenshots/` in and writes the dossier
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

## Run it

Serve `game/` with any static file server and open `index.html`, or hand the
entry in locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. Built for the make.fun best flight game bounty.
