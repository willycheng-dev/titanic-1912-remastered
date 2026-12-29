# Titanic 1912 Remastered

**[Play it online](https://willycheng-dev.github.io/titanic-1912-remastered/en.html)** · [繁體中文](https://willycheng-dev.github.io/titanic-1912-remastered/)

A reworked edition of [willycheng-dev/titanic-1912](https://github.com/willycheng-dev/titanic-1912), started from commit `9e3db0f`. The score is unchanged. Every picture in the film is new.

<img width="100%" alt="The ship at dusk, the Grand Staircase, the dining saloon, the iceberg, the breaking hull and the wreck" src="./art/remastered.jpg">

## What is new

| | |
| --- | --- |
| **A new film** | All 44 scenes were lit and path traced again in Blender Cycles, with new materials, cameras, sea, ice and wreck. |
| **The complete tour** | 3:40, 1920 × 1080 at 60 frames a second, every frame rendered. Watch it on the home page or [download the master](https://github.com/willycheng-dev/titanic-1912-remastered/releases/download/films-1/titanic-tour-1080p60.mp4). |
| **A vertical trailer** | 1:21, 1080 × 1920 at 60 frames a second. [Share page](https://willycheng-dev.github.io/titanic-1912-remastered/trailer.html) · [master](https://github.com/willycheng-dev/titanic-1912-remastered/releases/download/films-1/titanic-promo-vertical-1080p60.mp4) |
| **A mixed version** | Choose Mix and the film changes look with its chapters: drawn on a blueprint, then filmed, engraved, silent. |
| **Your own music** | Choose a recording you own and the film plays to it, in step. It stays in your browser and is never uploaded. |
| **Five looks** | Print any live view as film, blueprint, copper engraving, silent film or autochrome. Lines come from the depth of the real geometry, not from a filter over the picture. |
| **Guide** | A ship profile shows where you stand. 17 places have a short note with its source. |
| **Lenses** | Choose 18, 28, 50 or 85 mm on a 36 × 20.25 mm gate, or keep the film's own framing. |
| **Guided tour** | Visits every noted place at reading speed. With reduced motion the camera stays still. |
| **Postcards** | Renders the view again at up to 3,840 pixels and saves it with a caption. |
| **Prologue** | 12 seconds in C++, traced from the ship's own mesh. Its last frame is the film's first. |
| **Bridge instruments** | A telegraph that answers, a lookout bell and a Morse key that decodes your keying. Modelled in Blender, with synthesised sound. |
| **Code and tests** | `app.js` is split into focused modules. Tests run in parallel, two that were broken now pass, and `npm run test:browser` checks real pixels. |

Links keep the look and lens: [the bow as a blueprint at 50 mm](https://willycheng-dev.github.io/titanic-1912-remastered/en.html#view/8.4//blueprint-50).

The next three links open the original edition.

[Play the sinking](https://titanic-bell-1912.ywcheng.chatgpt.site/en#climax) · [Look around the Grand Staircase](https://titanic-bell-1912.ywcheng.chatgpt.site/en#view/39.5) · [See the wreck](https://titanic-bell-1912.ywcheng.chatgpt.site/en#view/247)

The links open the hosted edition. This repository includes the original score *Across the Soundings* and its own player build.

[繁體中文](README.zh-Hant.md) · [Inside the renderer](docs/MAKING.md) · [Credits and rights](RIGHTS.md)

**Follow the bow wave, step into the Grand Staircase, then descend 3,800 metres into the Atlantic.** Pause the film anywhere to look around the 3D scene. Return to the same moment and the orchestra picks up where you left it.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./art/first-light.jpg">
  <img width="100%" alt="Titanic seen from the waterline, the Grand Staircase, first-class interiors, the ice and the sinking" src="./art/crossing.webp">
</picture>

**02:48** · 30 chapters · 40 moving shots · 44 live viewpoints · Three.js r187 and WebGL 2 · English and Traditional Chinese

## Watch locally

Download and extract the repository ZIP, or clone the project. From the folder with `package.json`, run the following command with [Node.js](https://nodejs.org/) 22.14 or newer.

```sh
npm start
```

Open [English](http://127.0.0.1:4173/en.html) or [繁體中文](http://127.0.0.1:4173/) in your browser. The finished site includes its film, music and models. Running it needs no API keys, package installation or external asset servers. Press Ctrl+C to stop the server.

If you have Python 3, you can also use `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist`. Use the HTTP address so your browser can fetch media and 3D assets.

## Six views to try

The links work while your server runs. On another host, keep the fragment that starts with `#`. Press play if prompted.

| Time | Local link | What to look for |
| --- | --- | --- |
| 00:08 | [Bow wave](http://127.0.0.1:4173/en.html#hd/8.38) | Follow the foam along the hull up to the name on the bow. |
| 00:19 | [Grand Staircase](http://127.0.0.1:4173/en.html#view/39.5) | Look up through the ironwork at the dome, walk to the landing and return to the film. |
| 00:37 | [Crystal](http://127.0.0.1:4173/en.html#hd/37.1) | Watch the window lattice bend through the glass. |
| 00:58 | [Jump to the iceberg](http://127.0.0.1:4173/en.html#climax) | Start five seconds before impact. Look down the starboard side as ice scrapes the hull. |
| 01:49 | [Orchestral reprise](http://127.0.0.1:4173/en.html#score/109.1) | Listen for the horn theme, then choose **Watch from here** to see the stern rise. |
| 02:31 | [Seabed](http://127.0.0.1:4173/en.html#hd/151) | Follow the depth gauge to the first contact with the ocean floor. |

**Play film** Select HD for 1920 × 816. The lighter stream is 960 × 408. On slow connections, choose **Preload entire film**. Press Space to pause or resume, use ← and → to move five seconds or pick a chapter. Movie playback works without a WebGL context.

**Explore** Drag to look, pinch or scroll to zoom. Indoors, use WASD or the arrows to move and Q or E for eye height. On a touchscreen, hold the compass to go forward and slide down to reverse. The link button remembers the time, mode and exterior viewing angle. Choose **Back to film** to continue.

The table follows the film clock. Explore links retain a separate clock for all 44 views, so a location can appear at a different time in a link.

## How it works

- The film uses 4,032 frames path traced from 3D geometry. A separate WebGL 2 renderer lets you explore the same spaces with a free camera. It loads the current model packs on demand.
- Waves move at different speeds according to wavelength. Peaks interrupt the line of light across the ocean. At night, the flare lights the low clouds and the surface below it. Underwater, the hull blocks the light and sediment rolls away from the point of impact.
- [Across the Soundings](dist/score.m4a) moves from a horn call through a waltz, piano and solo strings to a full orchestral reprise. The [recording credits](src/music.txt) cover the instruments used here.

This is an independent historical interpretation. The empty rooms, illuminated depths and connected descent serve the story. During the breakup the hull is lifted about 15 metres so that the break can be seen. The model breaks at its midpoint and separates on the seabed. The historical breakup and the distribution of the wreck differ from this staging.

## Develop

```sh
npm ci
npm run build
npm test
npm run test:all
npm run test:browser   # needs Playwright and Chromium
```

The repository includes the player, real-time 3D engine, shaders, tests, packed geometry and finished media. The sources of the path-traced films are in [`studio/cinema`](docs/REMASTER.md#render-the-films). The original offline renderer and raw modelling files are maintained separately. See the [technical guide](docs/MAKING.md) for MP4 export, score replacement, validation and static hosting. Check [rights and attribution](RIGHTS.md) before redistribution.
