# Hero Villa Film Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the home hero with a ~16 s real-looking film: a new modern villa built stage by stage, a walk to its
door, the door opening onto a real Blender interior, "Welcome to Manidhay" as HTML, with sound.

**Architecture:** A new Blender scene (`models/villa/`) gives each stage's guides (depth, edges, masks) and the camera
path. Local ComfyUI paints them photoreal (Z-Image), animates between stages (first-last-frame video), and drives
the walk/door clip from the Blender guide video. Stable Audio + ACE-Step make the sound. ffmpeg cuts and encodes.
The Astro hero swaps its WebGL canvas for a `<video>` with timed HTML text.

**Tech Stack:** Blender 5.3 (bpy, Cycles), ComfyUI 0.48 HTTP API (`http://127.0.0.1:8188`), Python from
`D:\ComfyUI\venv\Scripts\python.exe` (numpy, PIL), ffmpeg, Astro 7, vanilla JS, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-11-hero-villa-film-design.md`

## Global Constraints

- Everything new. No imports from `models/house.py`, `film*.py`, `photo_pass.py`, `build_chain.py`. Old files stay on disk untouched.
- Local only. No paid or cloud generation. GPU is an RTX 5070 with 12 GB. When memory runs short, render at 720p/480p and upscale. Never fall back to mask wipes.
- Film: 24 fps, ~16 s, one 16:9 master. Portrait is a 4:5 centre crop, so the house's mask must sit inside the centre 45% of the width.
- No text baked into any video. No people.
- Videos are MP4 H.264 + AAC, ≤ 5 MB each, in `public/video/`. Renders go to `models/renders/villa/` (gitignored).
- The film autoplays **muted**. Sound only plays after a tap. It plays once and holds on the last frame, pauses when off-screen, and has a replay button.
- Headline and CTA are visible from the first paint. `prefers-reduced-motion` gets the final still and the text, with no video.
- New hero text is bilingual (`{ "en": …, "kn": … }`). The Kannada is marked for the owner's review.
- Downloading any new model weights or 3D assets: ask the owner first (name, source, size).
- Owner checkpoints ★ in a task: stop, show the output, and wait for "yes" before the next task.

## Review Focus

1. **Autoplay blocked** (iOS Low Power Mode, data saver): the poster shows, the headline and CTA are visible, the welcome text shows over the poster, and there is no blank box. Test in Task 10.
2. **Video 404 or slow network:** the `error` and `stalled` events keep the poster and show the final text. There is no spinner forever. Test in Task 10.
3. **Replay or seeking backwards:** the welcome text hides again and re-appears at its cue. `cueState` must be a pure function of time, not of what happened before. Test in Task 10.
4. **Kannada at 360 px width:** the welcome title and line wrap inside the doorway area without overflowing the viewport. Browser check in Task 10.
5. **Tapping sound, then replay or scroll away and back:** the muted state persists, and sound never starts without a gesture. Test in Task 10.

---

### Task 1: Timeline, the single source of timing

**Files:**
- Create: `models/villa/timeline.py`
- Test: `models/villa/test_timeline.py`
- Modify: `.gitignore` (add `models/renders/villa/`)

**Interfaces:**
- Produces:
  - `FPS = 24`
  - `STAGES: list[str] = ['plot','footings','plinth','gf_frame','gf_walls','ff_frame','plaster','finished']`
  - `SHOTS: list[dict]`, each `{'name': str, 'start': float, 'end': float, 'plate': 'morning'|'noon'|'overcast'|'golden'}`, using the spec's table: plot 0–1.0, footings 1.0–2.0, plinth 2.0–3.0, gf_frame 3.0–4.2, gf_walls 4.2–5.2, ff_frame 5.2–6.6, plaster 6.6–7.6, finished 7.6–9.0, walk 9.0–13.0, door 13.0–15.0, hold 15.0–16.0
  - `CUES = {'door_open': 13.0, 'welcome': 15.0, 'end': 16.0}`
  - `frames(start: float, end: float) -> int`
  - `pairs() -> list[tuple[str, str, int]]`: consecutive stage pairs with each clip's frame count
  - `crop_box(w: int, h: int, aspect: float) -> tuple[int, int, int, int]`: centred (x, y, cw, ch)
  - `write_web_cues(path: str) -> None`: writes `{"cues": CUES, "fps": FPS}` JSON

- [ ] **Step 1: Write the failing tests** in `models/villa/test_timeline.py` (plain asserts, runnable as a script):
  - `test_shots_contiguous`: each shot's `start` equals the previous shot's `end`, the first starts at 0, and the last ends at 16.0
  - `test_pairs`: `len(pairs()) == 7`, `pairs()[0][:2] == ('plot','footings')`, and the frame counts sum to `frames(1.0, 9.0) == 192`
  - `test_crop_box`: `crop_box(1920,1080,4/5) == (528, 0, 864, 1080)`
  - `test_cues`: `CUES['welcome'] > CUES['door_open']`, and both fall inside the door/hold shots
- [ ] **Step 2: Run** `D:\ComfyUI\venv\Scripts\python.exe models/villa/test_timeline.py`. Expected: ImportError.
- [ ] **Step 3: Implement** `timeline.py` with the interfaces above. `frames` rounds `(end-start)*FPS`.
- [ ] **Step 4: Run the test.** Expected: prints `ok`, exit 0.
- [ ] **Step 5: Commit** `feat(villa): film timeline` (timeline.py, test, .gitignore).

### Task 2: ComfyUI client + model spike ★

**Files:**
- Create: `models/villa/comfy.py`, `models/villa/spike.py`, `models/villa/workflows/` (API-format JSON exported from ComfyUI's own templates)
- Test: `models/villa/test_comfy.py`

**Interfaces:**
- Produces (`comfy.py`):
  - `API = 'http://127.0.0.1:8188'`
  - `upload(path: str) -> str` (server file name)
  - `load_workflow(name: str, **inputs) -> dict`: loads `workflows/{name}.json` and replaces `"$key"` string placeholders anywhere in the graph with `inputs[key]`. Raises `KeyError` for a placeholder that was given no input.
  - `run(graph: dict, timeout: float = 3600) -> list[bytes]`: queues the graph, polls `/history`, returns every output file's bytes (images, video, audio), and raises `RuntimeError` with the status text on error.
  - `VIDEO_FLF: str` and `VIDEO_CONTROL: str`: workflow names chosen by the spike
- Workflows: `photo.json` (Z-Image + Fun ControlNet, 2-pass, like the old photo pass), `flf_wan.json` and `flf_ltx.json` (first-last-frame), `control_wan.json` (Wan 2.2 Fun Control with depth video), `sfx.json` (Stable Audio), `music.json` (ACE-Step 1.5)

- [ ] **Step 1: Write the failing tests** in `test_comfy.py`:
  - `test_placeholders`: `load_workflow` on a temp workflow containing `"$prompt"` and `"$seed"` returns a graph with both values substituted, nested values included
  - `test_missing_placeholder`: a workflow with `"$x"` and no input → `KeyError`
- [ ] **Step 2: Run it.** Expected: fail.
- [ ] **Step 3: Implement** `comfy.py` with stdlib `urllib` and `json` only.
- [ ] **Step 4: Run the tests.** Expected: pass.
- [ ] **Step 5: Ask the owner before downloading.** List the files and sizes from the ComfyUI docs templates: Wan 2.2 14B FLF2V (fp8 or GGUF), Wan 2.2 Fun Control, LTX-2.3 distilled fp8 + Gemma encoder, Stable Audio Open, ACE-Step 1.5. Install only what they approve, into `D:\ComfyUI\app\models\…`.
- [ ] **Step 6: Export the templates** from the ComfyUI UI as API JSON into `workflows/`, replacing the inputs with `$` placeholders.
- [ ] **Step 7: Spike.** `spike.py` runs each FLF workflow on two test stills at 720p for 48 frames, then prints wall time and peak VRAM (`nvidia-smi --query-gpu=memory.used` sampled every second).
- [ ] **Step 8 ★:** Show the owner both clips with their times. Set `VIDEO_FLF` and `VIDEO_CONTROL` to the winners. If neither fits 12 GB at 720p, use 480p plus upscaling.
- [ ] **Step 9: Commit** `feat(villa): ComfyUI client, workflows, model spike`.

### Task 3: Blender villa exterior + construction stages ★

**Files:**
- Create: `models/villa/villa.py` (run: `blender -b -P models/villa/villa.py -- --out models/renders/villa [--stage NAME] [--clay]`)
- Create: `models/villa/sheet.py` (contact sheet: `sheet(paths: list[str], out: str, cols: int = 2) -> None`)
- Test: `models/villa/test_villa_outputs.py`

**Interfaces:**
- Consumes: `timeline.STAGES`
- Produces, per stage in `models/renders/villa/stages/`: `{stage}_depth.png` (16-bit, near = white), `{stage}_edge.png`, `{stage}_house_mask.png` (house and site parts = white), `{stage}_clay.png` (Cycles clay at 1920×1080). Also `street_depth.png` and `street_edge.png` with the house hidden.

Build in one file with one function per part: plot/ground, footings, plinth, columns, beams, slabs, brick courses, props, scaffolding, plaster, finishes, street (neighbour blocks of varied heights, trees, poles and wires), and camera. The villa follows the spec's "The villa" section: G+1 flat-roofed modern boxes, a cantilevered sunshade, a stone-clad wing, black-frame glazing, a teak pivot door, a slatted gate, and a coconut palm. The street camera stands 1.7 m high across the road, uses a 35 mm lens, and is 16:9.

- [ ] **Step 1: Write the failing test.** `test_villa_outputs.py`: for every stage, all four files exist at 1920×1080. For every stage, the white bounding box of the house mask lies inside `crop_box(1920,1080,4/5)` from Task 1.
- [ ] **Step 2: Run it.** Expected: fail (no renders).
- [ ] **Step 3: Implement `villa.py`** and render all stages.
- [ ] **Step 4: Run the test.** Expected: pass.
- [ ] **Step 5 ★:** `sheet.py` makes `clay_sheet.jpg` from the clay renders. The owner checks the villa's design and the build order.
- [ ] **Step 6: Commit** `feat(villa): Blender villa and construction stages`.

### Task 4: Real Blender interior + walk/door camera path ★

**Files:**
- Create: `models/villa/interior.py` (imported by `villa.py`; `build_interior(scene) -> None`)
- Modify: `models/villa/villa.py` (add `--walk`: animate the camera along the path and swing the door from `CUES['door_open']`)
- Test: extend `models/villa/test_villa_outputs.py`

**Interfaces:**
- Consumes: `timeline.SHOTS` (walk and door), `timeline.CUES`
- Produces, in `models/renders/villa/walk/`, frames `0000…0143` (9.0–15.0 s): `depth_####.png`, `edge_####.png`, `interior_####.png` (full Cycles beauty, interior lights on), and `doorway_####.png` (mask of the open-door gap)

The interior has a double-height foyer, a floating stair, a pendant light, cove strips, a stone feature wall, and part of the living room. It imports `public/models/furniture/*.glb` and `public/models/plants/*.glb` and uses PBR wood, stone, plaster and brass. Extra Poly Haven assets need the owner's OK. The camera walks gate → path → threshold, with a small handheld sway (noise on rotation ≤ 0.4°), and stops at the threshold. The door is a pivot hinge and opens 0 → 85° over `CUES['door_open']`…`+1.5 s`, eased. Use a shallow depth of field once the camera is at the door.

- [ ] **Step 1: Write the failing tests:** 144 frames of each pass exist. `doorway_0000` is empty (the door is shut) and `doorway_0143` covers more than 5% of the frame.
- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Implement** and render (Cycles, OptiX, denoise, ~15 s/frame budget).
- [ ] **Step 4: Run the tests.** Expected: pass.
- [ ] **Step 5 ★:** Show the owner the interior still from the last frame, plus a quick MP4 of the clay walk.
- [ ] **Step 6: Commit** `feat(villa): Blender interior and walk/door camera`.

### Task 5: Photos: street plates, finished villa, stage stills ★★

**Files:**
- Create: `models/villa/photos.py` (run: `python models/villa/photos.py plates|finished|stages [--seed N]`)
- Create: `models/villa/prompts.py` (`LOOK: str`, `PLATES: dict[str,str]`, `STAGE: dict[str,str]`)
- Test: `models/villa/test_photos.py`

**Interfaces:**
- Consumes: `comfy.load_workflow('photo', …)`, `comfy.run`, Task 3's outputs, `timeline.SHOTS[...]['plate']`
- Produces: `models/renders/villa/photo/plate_{morning,noon,overcast,golden}.png`, `photo/{stage}.png` (all 1920×1080), and `photo_sheet.jpg`
- `composite(house: Image, plate: Image, mask: Image, feather: int = 6) -> Image`

The plates come from `street_depth` / `street_edge`. `finished` is generated first from its stage guides. Every other stage is generated with the same seed family and its prompt, then composited over the plate for its shot, so the street never changes within one light.

- [ ] **Step 1: Write the failing test** `test_composite`: with a white house, a black plate and a half mask, the left side is white and the right side black; the feathered seam is a gradient within ±6 px; the output size equals the input size.
- [ ] **Step 2: Run it.** Expected: fail.
- [ ] **Step 3: Implement** `composite` with PIL `GaussianBlur` on the mask, then write `photos.py`.
- [ ] **Step 4: Run the test.** Expected: pass.
- [ ] **Step 5 ★:** Run `plates` then `finished`, and show the owner the finished villa. Iterate the seed and prompt until they say "this is our house".
- [ ] **Step 6 ★:** Run `stages` and show `photo_sheet.jpg`. The owner approves the whole set.
- [ ] **Step 7: Commit** `feat(villa): photoreal plates and stage stills` (code only; renders are gitignored).

### Task 6: Motion between stages ★

**Files:**
- Create: `models/villa/motion.py` (run: `python models/villa/motion.py [a b]`)
- Test: `models/villa/test_motion.py`

**Interfaces:**
- Consumes: `timeline.pairs()`, `comfy.VIDEO_FLF`, `photo/{stage}.png`
- Produces: `models/renders/villa/clips/{a}-{b}.mp4`, each exactly the frame count from `pairs()`
- `clip_prompt(a: str, b: str) -> str`: a timelapse description of what changes between stages a and b, always ending in "static locked-off camera, construction timelapse, no people, no text"

- [ ] **Step 1: Write the failing test:** for every pair, `clip_prompt` mentions stage b's key element (a dict in the test, e.g. `gf_walls → 'brick'`) and ends with the fixed suffix.
- [ ] **Step 2: Run it.** Expected: fail.
- [ ] **Step 3: Implement.** If the workflow returns a different frame count, retime to the exact count with ffmpeg `-vf fps`/`setpts`.
- [ ] **Step 4: Run the test.** Expected: pass.
- [ ] **Step 5 ★:** Render `gf_frame gf_walls` only and show the owner. Once approved, render all 7.
- [ ] **Step 6: Commit** `feat(villa): stage-to-stage motion clips`.

### Task 7: Walk-up + door clip ★

**Files:**
- Create: `models/villa/door.py`
- Test: `models/villa/test_door.py`

**Interfaces:**
- Consumes: `comfy.VIDEO_CONTROL`, Task 4's walk passes, `photo/finished.png` (first frame), `photo/plate_golden.png`
- Produces: `models/renders/villa/clips/walk-door.mp4` (144 frames)
- `doorway_blend(ai: Image, interior: Image, doorway: Image, refine: Image | None) -> Image`: inside the doorway mask, the Cycles interior (or its light AI refine) replaces the AI frame

Steps: the control video drives the exterior walk from the depth and edge passes. The interior seen through the door is the Cycles `interior_####.png`, optionally refined frame by frame with `photo.json` at denoise ≤ 0.2. It is blended in through `doorway_####.png` and given warm bloom around the gap.

- [ ] **Step 1: Write the failing test** `test_doorway_blend`: pixels under a full mask equal the interior; pixels under an empty mask equal the AI frame; the output size is unchanged.
- [ ] **Step 2: Run it.** Expected: fail.
- [ ] **Step 3: Implement** and render.
- [ ] **Step 4: Run the test.** Expected: pass.
- [ ] **Step 5 ★:** Show the owner `walk-door.mp4`.
- [ ] **Step 6: Commit** `feat(villa): walk-up and door clip`.

### Task 8: Sound

**Files:**
- Create: `models/villa/sound.py`
- Test: `models/villa/test_sound.py`

**Interfaces:**
- Consumes: `comfy.load_workflow('sfx'|'music', …)`, `timeline.SHOTS`, `timeline.CUES`
- Produces: `models/renders/villa/audio/mix.wav` (48 kHz stereo, 16.0 s, peak ≤ −1 dBFS)
- `CUES_SFX: list[dict]`, each `{'at': float, 'dur': float, 'prompt': str, 'gain_db': float}`: birds and distant traffic from 0; a concrete mixer during gf_frame; trowel taps during gf_walls and ff_frame; a quiet room tone from 9.0; footsteps on stone during the walk; a door latch at `CUES['door_open']`; a slow pivot-door swing creak; warm interior hum
- Music: ACE-Step, 16 s, warm, soft strings with a bansuri/veena colour. It is low until `door_open`, then rises.
- `mix_filter(cues: list[dict]) -> str`: the ffmpeg `filter_complex` string using `adelay` per cue plus `amix`, then `alimiter`

- [ ] **Step 1: Write the failing tests:** `mix_filter` for 2 cues at 0.5 s and 13.0 s contains `adelay=500|500` and `adelay=13000|13000`, plus `amix=inputs=3` (2 cues + music). Every cue's `at + dur` is ≤ 16.0.
- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Implement**, generate the sounds, and mix.
- [ ] **Step 4: Run the tests.** Expected: pass. Also check `ffprobe` reports a duration of 16.0 ± 0.05.
- [ ] **Step 5: Commit** `feat(villa): sound design and mix`.

### Task 9: Cut + encode ★

**Files:**
- Create: `models/villa/cut.py`
- Test: `models/villa/test_cut.py`

**Interfaces:**
- Consumes: every clip from Tasks 6–7, `photo/plot.png` (head hold), `audio/mix.wav`, `timeline.crop_box`, `timeline.write_web_cues`
- Produces:
  - `public/video/hero-villa.mp4` (1920×1080) and `public/video/hero-villa-portrait.mp4` (864×1080 crop)
  - `public/video/hero-villa-poster.webp` and `hero-villa-poster-portrait.webp` (first frame)
  - `public/video/hero-villa-end.webp` and `hero-villa-end-portrait.webp` (last frame, for reduced motion)
  - `src/data/hero-film.json` (from `write_web_cues`)
- `bitrate_kbps(target_mb: float, seconds: float, audio_kbps: int) -> int`

Look: light grade toward golden hour, grain, a subtle vignette, and a small exposure flicker at each stage cut. No motion blur.

- [ ] **Step 1: Write the failing test** `bitrate_kbps(4.6, 16, 128) == 2227` (`floor(4.6*8192/16) - 128`).
- [ ] **Step 2: Run it.** Expected: fail.
- [ ] **Step 3: Implement**: ffmpeg concat, the grade, two-pass H.264 at `bitrate_kbps(4.6, …)`, and AAC at 128k.
- [ ] **Step 4: Run the test**, then check that both MP4s are ≤ 5 MB on disk and `ffprobe` shows 16.0 s with audio.
- [ ] **Step 5 ★:** The owner watches the full film with sound.
- [ ] **Step 6: Commit** `feat(villa): cut and encode hero film` (cut.py, test, `public/video/*`, `src/data/hero-film.json`).

### Task 10: Web hero

**Files:**
- Create: `src/scripts/hero-film.js`
- Modify: `src/components/home/HomeHero.astro` (canvas, pins and switch → video, sound/replay buttons, welcome block)
- Modify: `src/styles/09-home-hero.css`
- Modify: `content/site-content.json` (`pages.home.hero`: add `welcomeTitle`, `welcomeLine`, `soundOn`, `soundOff`, `replay`; remove `pinLabels`; rewrite `sceneDescription` for the film)
- Modify: `src/lib/types.ts` (hero type), `src/admin/fields.ts` (labels for the new keys; remove `pinLabels`)
- Modify: `src/pages/[...locale]/index.astro:62-66` (stop calling `startHero`, keep `makeStoryScene`)
- Modify: `src/scripts/home-scenes.js` (delete `modelHero`, `proceduralHero`, `startHero` and the hero-only helpers; keep `makeHouse` and `makeStoryScene`)
- Test: `tests/hero-film.test.mjs`, and extend `tests/content.test.mjs`

**Interfaces:**
- Consumes: `src/data/hero-film.json` `{cues: {door_open, welcome, end}, fps}`
- Produces (`hero-film.js`):
  - `cueState(t: number, cues: object) -> {doorOpen: boolean, welcome: boolean, ended: boolean}`: a pure function of `t`
  - `startHeroFilm(root: HTMLElement) -> void`: wires the `timeupdate`, `ended`, `error`, `stalled`, IntersectionObserver (pause/resume), sound toggle (`video.muted`, `aria-pressed`) and replay (`currentTime = 0; play()`) handlers, and sets `data-welcome`, `data-ended` and `data-fallback` on `root`

Copy (en): `welcomeTitle` "Welcome to *Manidhay*", `welcomeLine` "Your home, built by one team.", `soundOn` "Sound on", `soundOff` "Sound off", `replay` "Watch again". For each Kannada value, add `"kn"` and add `"_review": "kn"` beside it.

- [ ] **Step 1: Write the failing tests** in `tests/hero-film.test.mjs`:
  - `cueState(0, cues)` → all false; `cueState(13.1, cues).doorOpen` → true and `.welcome` false; `cueState(15.0, cues).welcome` → true; `cueState(16, cues).ended` → true
  - Replay: `cueState(2, cues).welcome === false` after a call at 15.5 (purity)
- [ ] **Step 2: Extend `tests/content.test.mjs`:** the home hero has `welcomeTitle.en`, `welcomeLine.en`, `soundOn.en`, `soundOff.en` and `replay.en`. Every `public/video/hero-villa*` file referenced by `HomeHero.astro` exists.
- [ ] **Step 3: Run** `npm test`. Expected: the new tests fail.
- [ ] **Step 4: Implement:**
  - The `<video muted playsinline autoplay preload="metadata" poster>` has two `<source media="(orientation: portrait)">` and default sources.
  - The welcome block is HTML over the doorway, hidden until `data-welcome`.
  - `prefers-reduced-motion`: no `<video>`; render a `<picture>` of the end still and show the welcome text.
  - On `error`/`stalled` (Review Focus 1–2), and when `play()` rejects: set `data-fallback`, keep the poster, and show the welcome text.
  - The sound button never unmutes without a click. The muted state survives replay and scrolling (Review Focus 5).
- [ ] **Step 5: Run** `npm test` and `npm run check`. Expected: pass, with 0 errors.
- [ ] **Step 6: Browser check** (preview server, then `/` and `/kn/`). Confirm: the film plays muted; the text appears at 15 s; replay hides and re-shows it; sound toggles; scrolling away pauses it; reduced motion shows the still; blocking `hero-villa.mp4` in network requests shows the poster and the text; the Kannada fits at 360 px width (Review Focus 4). No console errors. Take a screenshot as proof.
- [ ] **Step 7: Commit** `feat(home): villa film hero with sound and welcome`.
