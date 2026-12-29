# Handover

Notes for whoever continues this project, human or agent. Reply to the owner in Traditional Chinese.

## What the owner wants

1. The ship must **hit** the iceberg: visible contact, bent plates, open seams. The earlier films only slid past it.
2. The sinking must be tense: many angles, many close-ups, following the five stages below.
3. First a plain-quality preview for approval. Only after approval, the full-quality films.
4. Final deliverables: a vertical trailer (1080 × 1920) and a complete horizontal tour of every scene (1920 × 1080), both 60 fps, best quality, on GitHub Pages.

`My Heart Will Go On` is copyrighted. Do not add it. Visitors can load their own file in the player.

## Where things stand

| Item | State |
| --- | --- |
| Website, `main` → GitHub Pages | Live. `check.yml` tests, then publishes `dist`. |
| Tour and trailer | Withdrawn at the owner's request. The home page button hides itself until `dist/films/tour.mp4` or `promo.mp4` exists. |
| The site's own 168 s film (`dist/stream`) | Still the **old** collision and sinking, shots s29 to s43. It stays until the new shots replace it, or the site would have no film. |
| New sinking, `studio/cinema/sink.py` | 26 shots, 98 s. Preview: `studio/cinema/sinking-preview.mp4`, 960 × 540, 24 fps. Waiting for the owner's verdict. |
| Daytime and interior scenes, s00 to s28 | Full-quality 60 fps pieces remain on the releases `render-work` and `render-work-2`, tagged v1 to v3. The owner did not object to these scenes. Rendering them took most of a day, so reuse them. |

## The new sinking

One file decides everything that moves. `night.py` only lends the ship, sea and sky.

- `SHOTS`: name, mode, seconds, simulated time range, camera keys, options, caption.
- `front`, `wound`, `icy`, `crush`: where the ice bears, how far plating gives, how the ice flattens against it.
- `trim`, `heel`, `waterline`, `hinge`, `state`: the ship's attitude. Time 0 is just after the blow, 62 is 02:17, 93 is the end.
- `CUT = 28`: the hull parts between funnels three and four. The old simulation parted it between two and three.

| Stage | Shots |
| --- | --- |
| Collision, 23:40 | 01 to 08 |
| List and trim | 09, 11 |
| Water over the bulkheads | 10, 12, 13 |
| Rise and break, 02:17 | 14 to 18 |
| Stern falls, stands, sinks | 19 to 22 |
| Descent and seabed | 23 to 26 |

Known departures from the brief: seams gape far wider than the real 1.1 m² in total; the hull rides high so that the break is visible; the bow's keel does not bend on landing; the stern sheds plates but its shell does not crumple.

## Render

```sh
python studio/cinema/sink.py <work> 03 45 45 1 360 6 out   # one frame of shot 03
```

`<work>` is made by `ship.mjs`, `night.mjs` and `surfaces.py`, as in `studio/cinema/preview.yml`. Python 3.13 with `bpy==5.3.1` and `numpy`.

Workflow files live in `studio/cinema`. To run one, copy it to `.github/workflows` on the branch it names:

| File | Branch | Result |
| --- | --- | --- |
| `preview.yml` | `preview` | Frames of all shots on the `preview` release |
| `render.yml` | `render` | Full-quality pieces of `film.py`'s shots |
| `finish.yml` | `finish` | Graded, captioned, joined films |

Then `python studio/cinema/preview.py join <frames> dist/score.m4a preview.mp4` makes the preview, with captions and temporary sound. `FONTS` names a folder holding `tc.ttf`; `tools.sh` fetches it.

`studio/cinema/tools` holds checks used along the way: `try.sh` renders single frames into one sheet, `jump.py` finds jumps in a finished film, `flick.py` measures flicker, `fetch.py` downloads the pieces.

## Still to clean up

The owner asked for the old films to be deleted. They are gone from the site, but these remain on GitHub: the `films-1` release, and in `render-work` and `render-work-2` the old sinking (`s29` to `s43`, promo `c1` to `e2`) and the trial pieces (`t1`, `t2`, `t3`). The branches `render`, `render-wip`, `finish` and `site-wip` are finished with. The `preview` release holds only frames of the preview. Confirm with the owner before deleting.

The sound of every film was checked by level only. Nobody has listened to it.

## Next, once the preview is approved

1. Correct the shots the owner names. They are numbered on screen.
2. Teach `plan.py` and `finish.py` about `sink.py`'s shots. They only know `film.py`. Set `FPS = 60`; shake and motion are in seconds and carry over.
3. Render at 1080 lines, 16 samples or more, and add vertical camera keys for the trailer.
4. Join the new sinking to the existing s00 to s28 pieces. Recut the sound: `sound.py` for the films, `preview.py` for the new cues.
5. Rebuild the site's film with `scripts/reshoot.py`, its stills, cover and `src/tour.json`. The shot list in `src/cuts.js` and the live 3D view still follow the old simulation in `show/`.
6. Put `tour.mp4` and `promo.mp4`, under 95 MB each, with `tour.jpg`, `promo.jpg` and `share.jpg` in `dist/films`. Publish masters on a release named `films-1`, which the page links to.

## Traps

- A GitHub release holds 1,000 files. Uploads beyond that fail.
- The free plan runs 20 jobs at once. A full render blocks the site's checks.
- Do not pipe a render through `grep` without `pipefail`. It hides failures.
- Two coincident surfaces with transparent parts leave a dark seam in Cycles. Hence `S['whole']` and `S['torn']`.
- Water fog is added to every material. Mark clouds with `material['fogged'] = 1` first, or they turn solid.
- Run `npm run build` before committing. CI rejects a stale `dist`.
