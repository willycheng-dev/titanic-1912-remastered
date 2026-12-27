# Inside Titanic 1912

[English](../README.md) · [繁體中文](../README.zh-Hant.md) · [Credits](../RIGHTS.md)

## Two cameras on one timeline

The [168-second film](../tests/feature.json) contains 30 chapters and 40 camera moves. The first 15 shots take the viewer from the bow to dusk. At 58.22 seconds the film cuts to the iceberg. The next 25 shots take the ship down to the sea floor.

[The player](../src/app.js) maps the current chapter to the corresponding moment in the [44-view exploration timeline](../tests/timeline.json). The editor keeps the 256-second exploration clock so old camera links and all rooms remain available. For the finale, subtract 88 seconds from a camera time to find the film time. For example, the iceberg at 146.22 in the 3D world appears at 58.22 in the film. [The scene controller](../src/camera.js) recreates the sea, smoke, lighting, breakup and descent at the requested moment. Exterior links can include yaw, pitch and a distance multiplier.

| Link | Destination |
| --- | --- |
| `#hd/8.38` | High definition at the bow |
| `#film/33.6` | Standard definition in the dining saloon |
| `#view/8.4/0,-0.145,1.29` | An exterior angle with a wider view of the bow wave |
| `#view/39.5` | Walkable staircase |
| `#view/183.32` | Orbit the break in the hull |
| `#score/109.1` | Music near the reprise |
| `#climax` | Iceberg at 58.22 seconds, five seconds before impact |
| `#smooth` | Preload the film before starting |

Link fragments work under a URL prefix. The host receives a request for the page, and the browser interprets the fragment.

## Light on the water

The film was rendered on the CPU from 3D geometry. The exterior renderer uses Embree and FFTW. Four wave fields span 439, 151, 31 and 3.5 metres. Horizontal displacement shapes the crests. At a low angle, the nearest crest can hide reflected light from the next wave. Rays hitting the water see the sky and hull. Cloud transmission varies across the frame. Short-lived spray is sampled across the shutter interval. The warm lamps, the ice and the sky make different contributions to the wet paint.

The room renderer traces glass, metal, polished timber and diffuse surfaces, with local shadows and beams through the windows. The original 1920 × 816 renders are encoded for the web in two sizes. The shots are entirely 3D. The chapter thumbnails are navigation aids.

The real-time renderer in [show](../show/) uses Three.js r187 and WebGL 2. The files below are good places to start reading.

| Files | What to look for |
| --- | --- |
| [spectral.js](../show/spectral.js), [sea.frag](../show/sea.frag), [crests.glsl](../show/crests.glsl) | Waves, normals, breakup of reflected light and foam |
| [overcast.js](../show/overcast.js), [light.glsl](../show/light.glsl), [grade.js](../show/grade.js) | Cloud lighting, highlights and display mapping |
| [firn.mjs](../show/firn.mjs), [ice.frag](../show/ice.frag) | Ice lighting and the waterline |
| [steamfield.frag](../show/steamfield.frag), [blowback.mjs](../show/blowback.mjs) | Steam near the break and water droplets |
| [settlement.js](../show/settlement.js), [descent.mjs](../show/descent.mjs) | The dive and its interaction with the floor of the Atlantic |
| [negative.mjs](../show/negative.mjs) | Sizing and graphics memory budgets |
| [io.js](../show/io.js), [squeeze.js](../show/squeeze.js), [models.json](../src/models.json) | On-demand mesh packs and decompression |
| [translations](../src/copy/), [edition.json](../src/edition.json), [music.txt](../src/music.txt) | Programme, music display and recording notices |

For responsive exploration, the live path uses separate wave samples and reflection buffers. The picture can differ from the film, especially on a small screen, at a different viewing angle, or with reduced precision. Device speed varies. The [sky notes](../dist/review/night-sky.txt) describe the astronomical reference. Cloud cover and atmospheric scattering can obscure those stars.

## Streaming and export

Keep the tracked [dist](../dist/) folder. It supplies assets for the build, including the two film manifests. Each covers the entire voyage and uses 4,032 pictures and 7,875 AAC packets. Individual frame durations may vary slightly at shot boundaries. Use the media clock for synchronisation.

| Manifest | Picture | Seek intervals |
| --- | --- | --- |
| [film.json](../dist/film.json) | 960 × 408 | 102 |
| [finale.json](../dist/finale.json) | 1920 × 816 | 185 |

The four-byte `RMS8` prefix identifies a packed media file. The filename uses the first 24 hex characters of the SHA-256 digest of its payload. Each movie has a streaming header and keyframe-aligned fragments. For preloading, a second MP4 header and a list of byte offsets reuse the same compressed pictures and audio. [The loader](../src/reel.js) can give a different interval priority when a viewer jumps ahead. If HD repeatedly stalls under load, the player can resume at the same point on the lighter stream.

Run the following commands from the repository root. Export uses Python 3.10 or newer and creates a new file without transcoding. The depth gauge is drawn by the web player. It is absent from the exported picture.

```sh
python3 scripts/media.py --manifest finale.json --export Titanic-HD.mp4
python3 scripts/media.py --manifest film.json --export Titanic-SD.mp4
```

With FFmpeg and ffprobe installed, verify both layouts. These checks compare timestamps and packet bytes, match the embedded music to the separate master and decode every seek interval independently.

```sh
python3 scripts/media.py --manifest film.json --verify --seeks
python3 scripts/media.py --manifest finale.json --verify --seeks
```

## Test a build

Use Node.js 22.14 or newer. The local server accepts a `PORT` environment variable and binds to loopback.

```sh
npm ci
npm run build
npm test
npm run test:all
```

The full suite checks both languages, camera paths, scene timing, links, static responses, compressed assets, damage to downloads, seeking, preloading, interruptions and recovery. Geometry checks decode all 26 packs. Vertex counts include different detail levels of the same spaces. The player tests use jsdom with simulated media and graphics contexts. The [delivery test](../tests/throughput.mjs) drives the player with a virtual clock, the checked-in segment lengths, shared bandwidth, brief outages and corrupted responses. It cannot measure the hardware decoder or a particular device's connection.

Before a release, try these on a phone and desktop browser.

1. Start a cold session and seek from the bow to the seabed and back. Switch to HD during playback.
2. Preload a movie. Disconnect after playback starts, seek, then replay it in the same tab.
3. At `#view/39.5` turn and walk together. Test both orientations, change rooms and return to the film.
4. Scrub the music and choose **Watch from here**. Check that the standalone music stops when the film starts.
5. Share an exterior viewing angle. Try the same time in both languages. Check movie playback with WebGL unavailable.

## Rescore a separate copy

Use a stereo AAC-LC track you have permission to distribute at 48 kHz, exactly 168 seconds from time zero. Work outside the repository with a fresh directory. The tool writes both renditions, preserving encoded pictures, decoding order and seek times.

```sh
set -e
mkdir ../new-edition
cp -R dist ../new-edition/dist
mkdir ../new-edition/notes
cp src/edition.json src/music.txt ../new-edition/notes/
python3 scripts/rescore.py ../my-score.m4a --out ../new-edition/media
mv ../new-edition/dist/stream ../new-edition/old-stream
cp -R ../new-edition/media/. ../new-edition/dist/
```

Edit the copied listening notes in both languages and update the recording notices. The cue buttons use the times in [index.html](../src/index.html). Changes to those times require corresponding changes to the release test.

```sh
node scripts/build.mjs ../new-edition/dist ../new-edition/notes
node scripts/check.mjs --all --dir ../new-edition/dist
python3 scripts/media.py --dir ../new-edition/dist --manifest film.json --verify --seeks
python3 scripts/media.py --dir ../new-edition/dist --manifest finale.json --verify --seeks
```

## Static hosting

Serve only the contents of `dist/` at the chosen URL. Keep the file layout. Use HTTPS and support byte ranges. Return JavaScript for `.js`, `audio/mp4` for `.m4a`, `image/webp` for `.webp` and `application/octet-stream` for `.bin`. Cache hashed fragments under `mesh/` and `stream/` long-term. Revalidate HTML. Deploy immutable assets first or swap the full directory atomically. Return a real 404 for missing media. Keep all third-party notices with the site.
