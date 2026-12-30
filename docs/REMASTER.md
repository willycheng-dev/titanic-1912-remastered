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

The staircase shot, film frames 466 to 577, is path traced in Blender Cycles from the ship's own mesh and camera. Scanned oak, separate bronze, ormolu and iron, daylight through the dome and moulded panels are new. The figures and stairs keep their original shapes. The live 3D view uses the updated WebGL renderer.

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

There are three clocks for video and one for the free camera. All start at zero. A chapter index in one clock has no meaning on another. Preserve old location URLs with the mapping in `src/picture.json`.

| Cut | Picture | Frames | Length | Licence and audio |
| --- | --- | --- | --- | --- |
| Tour | 2560 × 1440 at 60 Hz | 12,229 | 203.8167 s | Original score and effects |
| Vertical trailer | 1440 × 2560 at 60 Hz | 4,800 | 80 s | Original score and effects |
| Feature | 1920 × 816 or 960 × 408 at 24 Hz | 4,032 | 168 s | Original score |
| Live view | WebGL 2 | 44 locations | 256 s | Shared locations have separate film times |

### Stage and photograph

The source edit is in `studio/cinema/plan.py`. The 29 day and interior cameras in `film.py` lead into 26 night cameras in `sink.py`. The trailer uses separate camera paths for its 13 day and 21 night shots. No frame comes from the old 1080p releases. A shot contains exposures numbered from 0 through count minus one.

- `rooms.py` selects an available Cycles GPU and falls back to the CPU. Every source exposure runs through Cycles at its delivery size. The three dispatch files under `studio/cinema/dispatches` set the sample budgets. Path-tracing uses OIDN and a fixed seed with a physical shutter. Low sample counts can soften very fine features in movement.
- `sink.py` evaluates both faces of the collision in the same ship-local coordinates. `pressure.py` deforms shell vertices and tears selected edges as the stern loses volume. The keel deforms upon contact with the ground.
- `flow.py`, `aerosol.py` and `volume.cpp` advect spray, spray jets, soot, steam and sediment. World-space density grids are integrated against the float Cycles depth pass before AgX, with self-shadowing. `section.py` models weir flow over the compartment walls. Fluid paths, material response and fracture are directed approximations. This is a historical interpretation, with enlarged seams, a raised break, compressed descent times and additional underwater lighting.
- `show/plating.mjs`, `show/pressure.glsl` and `show/ice-contact.glsl` handle real-time contact. The WebGL keel links the two pieces during the descent. The pre-rendered cameras follow them separately. In both cases the break is 28 m aft of midships between the third and fourth funnels.

On Linux use Python 3.13 with Blender's `bpy==5.3.1`, `OpenEXR==3.5.5`, NumPy, Pillow, a C++17 compiler with OpenMP, Node 22+, and FFmpeg with libx264. Initial scene construction and the font installer require a network connection. Use an empty folder outside this repository. The following example traces one frame from each orientation.

```sh
npm ci
export WORK="$HOME/titanic-production"
mkdir -p "$WORK/scene"
node studio/cinema/ship.mjs "$WORK/scene"
node studio/cinema/night.mjs "$WORK/scene"
python studio/cinema/surfaces.py "$WORK/scene" .
python studio/cinema/shoot.py "$WORK/scene" tour s01 104 104 1 1440 6 "$WORK/sample"
CINEMA_VERSION=promo python studio/cinema/sink.py "$WORK/scene" 17 36 36 1 1440 4 "$WORK/sample-portrait"
python studio/cinema/plan.py show
```

`render.yml` is a manual build template. To render in a repository with Actions enabled, copy it from `studio/cinema` to `.github/workflows` on a branch called `render`. Put the appropriate rooms, sun or loss JSON into `studio/cinema/dispatch.json`, build and push that branch for each batch. Change the release tag in both files for a different production. `batch.py` schedules only missing pieces, uploads silent 10-bit intermediates and checks contiguous coverage. Retain all three releases until the films have been verified.

### Develop, conform and check

Use the GitHub CLI with read access to the source releases. The Ubuntu installer `studio/cinema/tools.sh` sets up FFmpeg, the Noto Serif TC and Cinzel title faces and the Python finishing dependencies. Export `FONTS` to a writable folder before running it. Keep this work area outside the checkout.

```sh
export FONTS="$WORK/fonts"
bash studio/cinema/tools.sh
d="$WORK/data"
python studio/cinema/develop.py status "$d"
python studio/cinema/develop.py print "$d"
python studio/cinema/conform.py prepare "$d"
for v in tour promo; do
  python studio/cinema/develop.py review "$d" "$v"
  python studio/cinema/delivery.py master "$v" "$d/printed" "$WORK/public"
  python studio/cinema/conform.py web "$d" --version "$v" --dest dist/films
done
```

The output of `status` counts frames available remotely and finished locally. Each `print` verifies SHA-256 digests and input ranges and develops the shots that have completed. `grade.cpp` limits temporal denoising to motion-aligned neighbouring samples. Every output keeps its own exposure. The grade includes highlight diffusion, restrained grain, local contrast and lens falloff. Check the head, midpoint, tail and every exception under `printed/proof`. The silent cut, timestamp and recipe checks make both `print` and `prepare` resumable.

`conform.py` prepares independent H.264 streams at 720p, 1080p and 1440p, plus a higher-rate 1080p mobile encode. Only the first three go into the public stream. Each camera begins on an IDR, with additional random access points every 120 frames of global film time. FFmpeg preserves decode preroll and AAC priming so the first presentation timestamp is zero. The two playlists per cut share their picture files. One includes score and effects, the other only effects. The public masters use 48 kHz stereo AAC and have the MP4 index before picture data.

For exact segment boundaries, FFmpeg may put one AAC packet (21.33 ms) in its own last fragment. Keep those bytes with the preceding audio segment so the HLS player can signal end of stream. Verify that the portrait cut reaches 80 s and replay works with both score and effects. The release tests require the same number of audio and picture segments.

### Feature and posters

`feature.py` selects distinct exposures from the horizontal images without titles. Frame 1,397 of the 24 fps feature opens the night. The first 1,397 daytime images remain as originally published. The closing 2,635 pictures come from this production, slowed to 0.8× during the initial flooding and then at normal speed. The deck begins parting at 128 s. Preserve the public score bitstream with `scripts/reshoot.py` and compare both film manifests before replacing the streams. A new version of `reshoot.py` must retain the AVC decoder configuration in the existing introductory shots.

```sh
python studio/cinema/feature.py chapters .
python studio/cinema/plan.py cues src/tour.json
python studio/cinema/feature.py splice "$d/printed" "$WORK/feature"
python studio/cinema/cover.py "$WORK/scene" wide dusk 1440 40 "$WORK/covers/wide.png"
python studio/cinema/cover.py "$WORK/scene" tall twilight 2560 40 "$WORK/covers/tall.png"
python studio/cinema/artwork.py "$d/printed" dist --covers "$WORK/covers"
```

Review the staged feature, replace `dist/stream`, `dist/film.json` and `dist/finale.json` together, then run `npm run build`. The artwork step generates independent home-page photographs, social preview, two player posters, 44 chapter stills and 26 separate night angles for the long tour.

### Local audio and privacy

Select a file in the score panel. The choice is remembered in IndexedDB in the same browser profile on the same origin as the site, subject to browser storage settings. A fresh tab restores the latest choice. All three cuts schedule the local recording against their own video clocks through a shared Web Audio decode cache. The feature can fall back to an audio element for very long files or when decoding is unavailable. For both 60 Hz cuts the browser streams only the effects bus while the local recording plays. On WebKit profiles that cannot persist a file object, the saved value is the original compressed byte array and MIME type. A shared URL contains a cut and time, never a file. Use the score panel to forget the recording.

`src/music-map.json` and `sound.py` share the edit decisions for a 256 s recording. At 60 fps each picture lasts 800 samples. The feature and the tour align the hull fracture with the same source cue at about 216.78 s. The portrait edit opens at 138.27 s of the recording, reaches the fracture at 197.90 s of the recording, then crossfades over 1.70 s to the final phrase as the stern disappears. All three reach the end of the recording on the seabed. For other lengths the player aligns endings where possible. Nothing transposes or stretches the source for the offline render. Only the repository's original score is used by the public delivery commands. Do not commit a viewer's recording or a private mix.

## Publishing

Every push to `main` runs the checks. If they pass, `.github/workflows/check.yml` commits `dist/` to the `gh-pages` branch, which GitHub Pages serves. Run `npm run build` and commit `dist/` with your change, or the check stops before publishing.

## What was checked, and what was not

- `npm run test:all` covers media, geometry, links and the player in a simulated browser.
- `npm run test:browser` covers looks, the mixed film, the viewer's own music, postcards, the tour, the instruments, the prologue route and a phone layout in Chromium.
- Chromium used software rendering. Additional playback checks use Firefox and WebKit on Linux with emulated touch. These checks do not establish performance on a physical phone, Apple's native HLS decoder or a discrete GPU.
- The cpp-3d-styles workflow asks for an independent review of a finished film. That review has not been done for the prologue.
- The films were checked for frame count, flicker, jumps and sound level, and by looking at samples from every shot. Nobody has listened to the mix or watched on a large screen yet.
- The live 3D view uses the updated WebGL renderer. Only the films, stills and covers are path traced.
- Notes were checked through web search against the sources they name. The full inquiry reports were not reachable while writing. Claims that could not be supported were left out.
