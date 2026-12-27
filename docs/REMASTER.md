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
| `studio/prologue`, `studio/instruments` | Sources for the prologue and the models |

## Rebuild the prologue

Needs a C++20 compiler, Python with Pillow, FFmpeg and a font such as Josefin Sans. `first.ppm` is the film's first frame at 1920 × 816.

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

## Publishing

Every push to `main` runs the checks. If they pass, `.github/workflows/check.yml` commits `dist/` to the `gh-pages` branch, which GitHub Pages serves. Run `npm run build` and commit `dist/` with your change, or the check stops before publishing.

## What was checked, and what was not

- `npm run test:all` covers media, geometry, links and the player in a simulated browser.
- `npm run test:browser` covers looks, the mixed film, the viewer's own music, postcards, the tour, the instruments, the prologue route and a phone layout in Chromium.
- Chromium used software rendering. Speed and picture on a real graphics card or phone have not been checked, nor have Safari and Firefox.
- The cpp-3d-styles workflow asks for an independent review of a finished film. That review has not been done for the prologue.
- Notes were checked through web search against the sources they name. The full inquiry reports were not reachable while writing. Claims that could not be supported were left out.
