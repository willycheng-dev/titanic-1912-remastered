# Handover

Notes for whoever continues this project, human or agent. The brief comes first, the technical notes follow.

## 任務

Owner 已看過預覽片 `studio/cinema/sinking-preview.mp4`，方向正確。現在製作正式版並部署新網頁。全程用繁體中文回覆。

### 交付

1. **橫式完整影片**：2560 × 1440、60 fps。所有場景的自動導覽：s00 至 s28 的白天、室內、黃昏，加上新版撞擊與沉沒 01 至 26。
2. **直式宣傳片**：1440 × 2560、60 fps，約 80 秒。從白天光影、室內裝潢，到夜晚撞上冰山、船身斷裂、沉船，直到海底。構圖和運鏡要為直式重新設計，不直接裁切橫式畫面。
3. **新網站**：更新並部署到 GitHub Pages。

### 畫質

- 全部以 Blender Cycles 預渲染。光影、材質、特效、運鏡都要是最頂尖的電影史詩水準。
- 每一格都以原生 2K、60 fps 實際算圖，不放大、不補格。
- `render-work` 和 `render-work-2` 的 s00 至 s28 只有 1080p。沿用場景、燈光和運鏡設定，畫面以 2K 重算。
- 有可用的顯示卡就用 GPU。`rooms.py` 的 `setup()` 目前寫死為 CPU。
- 先測幾格，決定取樣數並估算總時間，告訴 owner 後直接繼續。算圖要能中斷後續算。

### 撞擊與沉沒

- 主程式是 `studio/cinema/sink.py`。保留預覽片的鏡頭順序、撞擊方式，以及三、四號煙囪之間的斷裂位置。
- 冰山必須真的接觸船殼，看得到鋼板凹陷、鉚釘崩飛、接縫撐開和進水。
- 水花、噴流、煙霧、泥沙近看仍像顆粒或圓球，改用真實的流體或體積效果。
- 船艏觸底時，龍骨向上彎折。船尾內爆時，外殼壓扁、撕裂，不只是鋼板剝落。
- 提升特寫鏡頭的鋼材、冰、海水細節和動態模糊。
- 成片不出現鏡頭編號。字卡重新設計成正式版。

### 音樂

- 配樂用 owner 本機上、Codex 之前做好的〈My Heart Will Go On〉。先到之前的工作資料夾和專案裡找，找到後回報路徑和長度。找不到就停下來問，不用別的音樂代替，也不重做。
- 剪接配合音樂起伏：高潮對上船身斷裂與沉沒，結尾對上海底。音效不蓋過旋律。
- 本機的兩支成片直接混入這首歌。
- repo、Release 和網站上的影片用原創配樂 `dist/score.m4a`。網站的「自選配樂」要擴充到完整導覽和宣傳片，owner 在自己的瀏覽器選一次檔案，之後看網站就會同步播放這首歌。檔案不上傳，也不提交。

### 網站

- 用新影片恢復首頁的「完整導覽」、直式宣傳片和 `trailer.html`。縮圖能跳到對應場景。
- 正片 `dist/stream` 的 s29 至 s43 仍是舊版，換成新的，並更新縮圖、封面、`src/cuts.js` 和 `src/tour.json`。
- 「自由探索」的即時 3D 仍照 `show/` 裡舊的沉沒過程。讓撞擊和斷裂位置與新版一致，做不到的部分明確告知。
- 2K 影片分段串流，不為了塞進單一檔案犧牲畫質。高畫質母檔放 `films-1` release，首頁會連到它。

### 工作方式

- 先交三個 2K 單格：白天船首、撞擊特寫、船身斷裂。接著直接繼續，不等回覆。
- 每個鏡頭檢查開頭、中間、結尾，以及閃爍、跳格、黑格、穿模和格數。
- 完成後在瀏覽器實測線上網站：播放、跳轉、聲音、手機版面。
- 沒做到、沒測過或與史實不同的地方，直接告知。
- 未經同意，不刪除 `render-work` 和 `render-work-2`。
- 最後回報兩支影片的本機路徑、解析度、格率、長度、檔案大小、網站連結和測試結果。

## Where things stand

| Item | State |
| --- | --- |
| Website, `main` → GitHub Pages | Live. `check.yml` tests, then publishes `dist`. |
| Tour and trailer | Withdrawn at the owner's request. The home page button hides itself until `dist/films/tour.mp4` or `promo.mp4` exists. |
| The site's own 168 s film (`dist/stream`) | Still the **old** collision and sinking, shots s29 to s43. It stays until the new shots replace it, or the site would have no film. |
| New sinking, `studio/cinema/sink.py` | 26 shots, 98 s. Preview: `studio/cinema/sinking-preview.mp4`, 960 × 540, 24 fps. Approved by the owner. |
| Daytime and interior scenes, s00 to s28 | Full-quality 60 fps pieces remain on the releases `render-work` and `render-work-2`, tagged v1 to v3. They are 1080p: reuse their setups, but render the pictures again at 2K. |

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

In the preview: seams gape far wider than the real 1.1 m² in total; the hull rides high so that the break is visible; the bow's keel does not bend on landing; the stern sheds plates but its shell does not crumple.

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

The old films, the old sinking's pieces, the trial pieces and the finished branches were deleted on 29 December 2026 at the owner's request. `render-work` and `render-work-2` now hold only the daytime, interior and dusk scenes: keep them. The `preview` release (1.7 GB) holds only frames of the preview and is no longer needed. The branch `site-wip` equals `main`.

The sound of every film was checked by level only. Nobody has listened to it.

## Technical steps

1. Teach `plan.py` and `finish.py` about `sink.py`'s shots. They only know `film.py`. Set `FPS = 60`; shake and motion are in seconds and carry over.
2. `sink.py` fixes its aspect at 16:9. Add an option and vertical camera keys for the trailer.
3. Recut the sound: `sound.py` for the films, `preview.py` for the new cues.
4. Rebuild the site's film with `scripts/reshoot.py`.
5. `scripts/build.mjs` shows the tour and trailer when `dist/films/tour.mp4` and `promo.mp4` exist. Adapt it, `src/theatre.js` and `tests/release.mjs` for segmented 2K streams. Posters are `tour.jpg`, `promo.jpg` and `share.jpg`.

## Traps

- GitHub refuses single files over 100 MB in the repository.
- A GitHub release holds 1,000 files. Uploads beyond that fail.
- The free plan runs 20 jobs at once. A full render blocks the site's checks.
- Do not pipe a render through `grep` without `pipefail`. It hides failures.
- Two coincident surfaces with transparent parts leave a dark seam in Cycles. Hence `S['whole']` and `S['torn']`.
- Water fog is added to every material. Mark clouds with `material['fogged'] = 1` first, or they turn solid.
- Run `npm run build` before committing. CI rejects a stale `dist`.
