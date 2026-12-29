# How the remaster was made

Four open-source toolkits guided the work. None of them is needed to run or build the site.

| Toolkit | What it was used for |
| --- | --- |
| [NVlabs/nanolize](https://github.com/NVlabs/nanolize) | Working rules: flat modules, reuse before new code, the smallest complete design, one real check per change. Its token savings were not measured here. |
| [EL4CTEO/blender-skills](https://github.com/EL4CTEO/blender-skills) | Hard-surface method for the instruments, plus `qa_check`, `review_shots`, `export_asset` and `check_export`. |
| [MengTo/Skills](https://github.com/MengTo/Skills) | Lens gate, one camera owner and one list of stops for the tour, wayfinding panel, keyboard and reduced-motion rules. |
| [petergpt/cpp-3d-styles](https://github.com/petergpt/cpp-3d-styles) | Recipe 526 (engineering blueprint) and recipe 221 (engraving), adapted for the live shader and the C++ prologue. |

## Where things are

| Path | Job |
| --- | --- |
| `src/base.js`, `playback.js`, `timeline.js`, `score.js`, `chapters.js`, `share.js`, `input.js` | The player, formerly one file |
| `src/explore.js`, `src/notes.js` | Guide panel, tour, postcards, notes and sources |
| `show/looks.glsl`, `looks.js`, `night-looks.js` | One shader for both live renderers |
| `src/sketch.js`, `src/print.js`, `show/flat.glsl` | Looks for the film and home page, and the mix's cue list |
| `src/song.js` | The viewer's own music, held to the film's clock |
| `src/cabinet.js`, `src/instrument-sounds.js` | Bridge instruments, loaded only when opened |
| `studio/prologue`, `studio/instruments`, `studio/stair` | Sources for the prologue, the models and the path-traced staircase |
| `studio/cinema` | Everything behind the path-traced films |
| `src/theatre.js`, `src/trailer.html` | The screen for the tour and trailer, and the share page |
| `scripts/reshoot.py` | Replaces one shot of the film, or all of it |

## Rebuild the prologue

Needs a C++20 compiler, Python with Pillow, FFmpeg and a font such as Josefin Sans. `first.ppm` is the film's first frame at 1920 × 816, 8 bits a channel.

```sh
node studio/prologue/export.mjs work/ship.bin
python studio/prologue/labels.py work/labels.pgm face.ttf
g++ -std=c++20 -O3 -march=native -ffast-math studio/prologue/draw.cpp -o work/draw -pthread
mkdir work/frames
work/draw work/ship.bin work/labels.pgm work/first.ppm work/frames
work/draw --sound work/score.wav
ffmpeg -framerate 24 -i work/frames/%04d.ppm -i work/score.wav -c:v libx264 -crf 24 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart dist/prologue.mp4
```

## Rebuild the instruments

Needs the `bpy` Python module (made with 5.3.1), Pillow and a copy of blender-skills.

```sh
python studio/instruments/build.py path/to/blender-skills face.ttf work dist/instruments
npm run build
```

The script stops with an error if a model fails its geometry check or if the exported GLB differs from its source.

## Reshoot the Grand Staircase

The staircase shot, film frames 466 to 577, is path traced in Blender Cycles from the ship's own mesh and camera. Scanned oak, separate bronze, ormolu and iron, daylight through the dome and moulded panels are new. The figures and stairs keep their original shapes. The live 3D view still uses the original renderer.

Needs `bpy` 5.3.1, OpenCV and FFmpeg with libx264. On four processor cores a frame takes about four minutes.

```sh
node studio/stair/export.mjs work
python studio/stair/get.py work
python studio/stair/build.py work
mkdir work/final
python studio/stair/shoot.py work $(seq -s, 1 112) 1920 32 work/final/
python studio/stair/steady.py work/final work/steady
python scripts/reshoot.py work/steady/%04d.png --first 466 --count 112 --out media \
  --grade "curves=all='0/0.012 0.25/0.245 0.5/0.49 1/0.98',eq=saturation=0.74,colorbalance=rs=-0.02:bs=0.05:rm=-0.03:bm=0.035:bh=0.03"
```

`shoot.py` skips finished frames, so a stopped run can carry on. `reshoot.py` stops if a picture outside the shot changes, if the seek points move or if the new shot would need a different decoder header. Copy its output over `dist`, delete the fragments no index names, then run `npm run build`.

## Render the films

This came after the staircase and replaced it. All 44 scenes are path traced in Blender Cycles. The tour is 12,936 frames, the trailer 4,596, each rendered at 60 frames a second without interpolation. The site's 24-frame film is taken from the tour's pictures.

| `studio/cinema` | Job |
| --- | --- |
| `film.py` | Shot list and cameras |
| `ship.mjs`, `night.mjs`, `surfaces.py` | Unpack the ship, simulate the sinking, prepare surfaces and skies |
| `rooms.py`, `night.py`, `shoot.py` | Build, light and render a shot |
| `plan.py`, `order.json`, `render.yml` | Share the frames between GitHub runners. An interrupted run carries on. |
| `finish.py`, `finish.yml` | Average each frame with its neighbours along the motion, grade, caption and join |
| `sound.py` | Cut the score to the picture and add effects |
| `cover.py` | The home page's opening pictures |

A frame takes 60 to 150 seconds on a four-core runner. The workflow files run from `.github/workflows` on branches named `render` and `finish`. One GitHub release holds at most 1,000 files, so the pieces need two.

```sh
python studio/cinema/finish.py shot tour s07 pieces cut   # also writes site-s07.mkv, uncaptioned
python scripts/reshoot.py site.mkv --first 0 --count 4032 --out media
```

The hull is lifted about 15 metres during the breakup so that the break stands clear of the water. That is staging, not a claim about the event.

### The sinking is being remade

The published tour and trailer were withdrawn: in them the ship slides past the ice without touching it. `studio/cinema/sink.py` stages the collision and sinking again. See [`AGENTS.md`](../AGENTS.md).

## Publishing

Every push to `main` runs the checks. If they pass, `.github/workflows/check.yml` commits `dist/` to the `gh-pages` branch, which GitHub Pages serves. Run `npm run build` and commit `dist/` with your change, or the check stops before publishing.

## What was checked, and what was not

- `npm run test:all` covers media, geometry, links and the player in a simulated browser.
- `npm run test:browser` covers looks, the mixed film, the viewer's own music, postcards, the tour, the instruments, the prologue route and a phone layout in Chromium.
- Chromium used software rendering. Speed and picture on a real graphics card or phone have not been checked, nor have Safari and Firefox.
- The cpp-3d-styles workflow asks for an independent review of a finished film. That review has not been done for the prologue.
- The films were checked for frame count, flicker, jumps and sound level, and by looking at samples from every shot. Nobody has listened to the mix or watched on a large screen yet.
- The live 3D view still uses the original renderer. Only the films, stills and covers are path traced.
- Notes were checked through web search against the sources they name. The full inquiry reports were not reachable while writing. Claims that could not be supported were left out.
