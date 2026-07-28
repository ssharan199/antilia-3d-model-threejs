# Antilia — Interactive 3D

A browser-based 3D model of Antilia, built to visualise each beat of the Hindi script.
Everything is generated procedurally in Three.js — no downloaded models, no asset packs,
no manual modelling.

## Run it

```
python -m http.server 8765 --directory antilia-3d
```

Then open http://localhost:8765

(No build step and no internet needed — Three.js is vendored in `lib/`.)

## What's modelled

| Floors | Content |
|---|---|
| 1–6 | Parking podium — **168 cars**, instanced, on 4 rows per level |
| 7 | Car service floor — two-post lift with a raised car, bays, workbench, tool chests, tyre stacks, parts shelving |
| 8 | Private cinema — **50 seats** in 5 tiered rows, glowing screen |
| 9 | Grand ballroom — 3 chandeliers, dance floor, 6 round tables with chairs |
| 10 | Mandir — stepped shikhara, gold pillars, shrine, 12 diyas |
| 11 | Swimming pool — sunken basin cut through the slab, animated ripples, coping, steps, loungers |
| 12 | Snow room — frosted chamber, 900 falling snow particles, the red button |
| 13–14 | Hanging gardens — trees, hedges, pergola |
| 15–25 | Residences and sky lounge |
| Roof | **3 helipads** — one on the crown, two cantilevered, plus a helicopter with spinning rotors |

Around it: a procedural Mumbai with roads and 42 neighbouring towers that light up at night.

## Controls

Drag to rotate, scroll to zoom, right-drag to pan.

| Key | Action |
|---|---|
| `←` `→` or `Space` | Previous / next script scene |
| `1`–`9`, `0` | Jump straight to a scene |
| `F` | Toggle the glass facade |
| `N` | Day / night |
| `L` | Floor labels |
| `R` | Auto-rotate |
| `H` | Hide the whole UI (for clean screen recording) |

**Script Scenes** (left panel) fly the camera to each line of the script and slice the tower
open at that floor. **Layers** (right panel) toggle any part of the model independently.

## How the cutaway works

Interior scenes use a Three.js clipping plane rather than hiding geometry. `setCut(y)` moves a
horizontal plane that slices the tower at that height; the plane eases into place each frame, so
the building opens up smoothly. Two details matter:

- The cut sits **0.8 below the ceiling slab**, not exactly on it. Cutting exactly at
  `floorY(n)` puts the plane coplanar with the slab's top face and produces precision noise
  across the whole surface.
- Point lights above the cut are switched off each frame (`cutLights`), because clipping
  removes geometry but not the lights inside it.

The glass facade stays *on* during interior scenes — the plane slices it too, so you look down
into a glass-walled room instead of at a floating platform.

## The 9:16 reel

`antilia-reel.mp4` is a 1080x1920 render of the whole script with the voiceover, built by a
deterministic pipeline rather than screen recording:

```
node render.mjs                 # film.html -> frames/  (1174 jpegs, 30fps)
node render.mjs --probe 2,13,26 # single frames -> probe/  for checking framing
```

then muxed with ffmpeg (see `build-reel.sh`).

- `film.html` / `film.js` hold the 9:16 layout and the shot list. `main.js` builds the same
  scene but skips its UI and rAF loop when `window.__FILM__` is set, so the film owns the clock.
- `render.mjs` drives `window.FILM.renderFrame(i)` one frame at a time through Chrome, so output
  does not depend on how fast the machine runs.
- **Shot boundaries are the real speech pauses.** They came from
  `ffmpeg -af silencedetect=noise=-32dB:d=0.28` on the voiceover, which found 15 speech
  segments; every cut is placed on one of those boundaries so it lands between words.
- To retime a shot, edit `t0`/`t1` in the `SHOTS` array in `film.js` and re-render. Cameras are
  `[from, to]` pairs, so every shot has motion.

To record the interactive viewer instead, press `H` to hide the UI, then `←`/`→` to step scenes.

## Notes on the build

- Three.js **r160**. `Scene.environmentIntensity` doesn't exist until r163, so day/night scales
  the IBL per material via `envMapIntensity`.
- Lighting is a `RoomEnvironment` PMREM probe plus a sun, a hemisphere fill and a night moon
  light. Interiors get an ambient lift while a cutaway is active, since a sliced-open room has
  no daylight of its own.
- Room contents are constrained to the 5.4 clear height of their floor. Anything taller pokes
  through into the room above — this happened with the cinema screen, the mandir spire and a
  chandelier stem before being caught.
- The pool sits on a **raised deck**, not in a hole cut through the slab. Cutting the slab hung
  the tiled basin into the mandir's ceiling below, which read as a blue slab floating over the
  temple.
- Glass materials set `depthWrite: false`. Transparent materials still write depth by default in
  three.js, which made the frosted snow chamber depth-cull the snow falling inside it.
- The snow chamber is shorter than the section cut so it keeps a visible ceiling; sized to the
  full floor height its roof was sliced off by the cut.
- `window.ANTILIA` exposes `{ scene, camera, controls, layers, cutPlane, setCut, setNight, flyTo, SCENES }`
  for tweaking from the console.

## Files

```
antilia-3d/
  index.html        interactive viewer UI
  main.js           the model, scenes and interaction (shared by viewer and film)
  film.html         9:16 reel layout — brand, chip, captions, price card
  film.js           shot list, timeline and deterministic frame stepping
  render.mjs        Chrome frame-capture driver
  build-reel.sh     ffmpeg mux: frames + voiceover -> antilia-reel.mp4
  lib/              three.module.js, OrbitControls.js, RoomEnvironment.js
```
