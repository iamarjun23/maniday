# Hero: a new villa, built on film, then the door opens — real-looking, with sound

## Why

Both earlier hero attempts (the live WebGL house and the apartments render, then the Blender → Z-Image photo chain in
`models/photo_pass.py` / `build_chain.py` / `film_build.py`) **look like CG**. The owner wants a fresh build that a
visitor reads as real footage: a villa going up on its plot, the camera walking to the front door, the door opening, and
"Welcome to Manidhay" — with sound.

What gave the old chain away (agreed with the owner): slideshow-style mask wipes instead of motion; grey Blender boxes
for neighbours; a finished house that didn't match its own build stages; no ending; silence.

## Goals

- One ~16 s film: construction timelapse of a villa → finished villa at golden hour → camera walks up the path → the
  door opens into warm light → welcome text.
- Looks filmed: real motion between stages (a video model, not wipes), real street around it, one consistent house.
- Construction order recognisable to someone who has built in Karnataka (RCC frame + brick infill).
- Sound: site ambience during the build, quiet, door latch/creak, warm music under the welcome.

## Non-goals

- Reusing the old house (`models/house.py`), the old stage photos, or the old chain scripts. Everything is new.
  The old scripts and renders are left alone; deleting them is a separate cleanup.
- Live 3D in the hero. People on camera (rendered workers look fake fastest).
- Paid/cloud generation. Everything runs on the local ComfyUI.

## Anti-goals (fails even if it technically works)

- Anything that reads as a 3D model or a slideshow.
- The house changing design between stages, or the finished villa not matching the build.
- Text baked into the video (AI garbles lettering; must be editable and translatable).
- Sound blasting on page load; a hero that is blank on slow phones; videos > ~5 MB each.

## Constraints

- GPU: RTX 5070, 12 GB VRAM. D: has ~450 GB free.
- ComfyUI 0.48 at `D:\ComfyUI\app`, API on `http://127.0.0.1:8188`. Installed: Z-Image Turbo + Z-Image Fun ControlNet
  Union, RealVisXL, SDXL ControlNet Union. No video or audio models yet. ComfyUI natively supports Wan 2.2 (incl.
  first-last-frame and Fun Control), LTX-2.3/2.5 (video + joint audio, first-last-frame), Stable Audio and ACE-Step 1.5.
- Browsers block autoplay with sound: the film autoplays **muted**; sound needs a tap.
- Hero text lives in `content/site-content.json` and is edited in `/admin` via `src/admin/fields.ts`; it is bilingual
  (English/Kannada) through `src/lib/i18n.ts`.

## Approaches considered

| | How | Trade-off |
|---|---|---|
| A. Keyframe chain | AI stills per stage from one AI photo, video model between them | Most photoreal, but the AI decides the construction, so the order/structure can be wrong |
| B. One LTX-2.5 multishot clip | One prompt → whole film + audio | Fastest, least control; the house drifts between shots; may not fit 12 GB |
| **C. Blender skeleton + AI paint (chosen)** | A new Blender villa supplies depth/outline guides per stage and the camera path; AI paints every frame real; a video model animates between stages | Most work up front, but the same house in every stage and the correct build order |

The owner chose **C, built completely new** (new villa, new scripts).

## The film (~16 s, 24 fps, 16:9 master)

Fixed camera across the road (≈ 1.7 m eye height — a person standing there, not a drone) for the build; then the camera
leaves the tripod and walks.

| s | Shot | What happens |
|---|---|---|
| 0–1.0 | Plot | Red earth, lime layout lines, pegs and string, morning light |
| 1.0–2.0 | Footings | Pits dug, PCC, rusty column starters |
| 2.0–3.0 | Plinth | Plinth beam, backfill; sand/aggregate heaps, cement bags under blue tarp |
| 3.0–4.2 | GF frame | Columns rise (rebar → formwork → concrete), props and shuttering, slab cast |
| 4.2–5.2 | GF walls | Brick infill course by course |
| 5.2–6.6 | FF frame + walls | Same upstairs, scaffolding up |
| 6.6–7.6 | Plaster | Grey plaster, wet patches |
| 7.6–9.0 | Finished | Scaffolding gone, cladding, paint, garden; light turns golden |
| 9.0–13.0 | Walk-up | Handheld walk from the gate up the path to the door |
| 13.0–15.0 | Door opens | Latch, the double teak doors swing in, warm light spills out, the foyer and living room resolve behind it |
| 15.0–16.0 | Hold | Last frame holds; "Welcome to Manidhay" fades in (HTML) |

Between "days" the sun jumps like a real timelapse; small exposure flicker and grain.

## The villa (owner: "keep the villa modern")

The owner's references (2026-12-11):
- **House: their photo 1**, a modern tropical villa. G+1, crisp white flat-roofed boxes, and a tall white fin wall on
  the left that rises above the roof. Next to it, tall vertical teak louvres running up both floors. Upstairs: a
  recessed balcony with glass railing and a sandstone back wall, and on the right a cantilevered white box frame around
  a deep terrace. A continuous white slab band between the floors, large black-frame glass, a raised porch reached by
  wide stone-and-teak steps, a low grey-stone-clad front wall, planters, and palms on both sides.
- **Entrance: from their photo 2.** A tall arched opening in a plain white wall, with **double teak doors** and an
  arched glass fanlight above. Clean and modern: no tiles, no ornament.
*(My call: one small Indian welcome touch, a rangoli and a brass diya at the threshold.)*

## Behind the door (owner: "both")

The door opens onto **a real interior seen through warm light**. Golden light spills out and slightly blooms the
doorway. As the camera reaches the threshold, a modern double-height foyer resolves behind it: a floating staircase,
a warm pendant light, a stone or wood feature wall, a plant, and part of the living room. **The interior is a real Blender model** (the owner asked for this): a full room built in `villa.py`, not a sketch for the
AI to guess from.
- **Furniture:** real scanned/PBR assets. Start from the Poly Haven pieces already in `public/models/furniture/` (sofa,
  lounge chair, coffee table, side table, dining set, ceiling lamp, potted plant) and add more Poly Haven / CC0 assets
  where the foyer needs them.
- **Materials:** real PBR materials (wood, stone, plaster, brass).
- **Lighting:** real lights (pendant, cove strips, warm lamps) plus evening light through the windows.
- **Rendering:** Cycles, path-traced.

For the door shot, the interior seen through the doorway **is the Cycles render along the camera path**. AI only adds a
light touch (low-denoise refine, grain, bloom) so it matches the AI-painted exterior. It is never repainted, so the
room stays exact frame to frame. *(My call: the camera stops at the threshold and does not walk inside, and the
interior stays warm and softly lit with shallow depth of field.)*

## Pipeline (all new files)

1. **`models/villa/villa.py` (Blender, headless):** the villa, its construction stages (footings, plinth, columns,
   beams, slabs, brick courses, props, scaffolding, plaster, finishes) keyed per stage, the street camera, the walk-up
   camera path, and the door hinge animation. Outputs per stage: depth, line/edge map, object mask; for the walk-up and
   door: a depth + edge **video** along the camera path. Plus a plain clay render per stage for checking.
2. **Background plate:** the street around the plot (neighbouring houses, trees, wires, road) is painted **once** as a
   photo and composited behind every stage through the plot mask, so it never changes.
3. **Finished villa photo first** (Z-Image + Fun ControlNet on the finished depth/edges, 2-pass up to ~2304 px).
   Iterate until the owner says "this is our house". This photo sets materials, light and palette for everything else.
4. **Stage photos** (same pipeline per stage, same seed family/prompts, background composited), then **reviewed as a
   contact sheet** before any video.
5. **Motion between stages:** first-last-frame video (Wan 2.2 FLF2V or LTX-2.3 distilled FLF, whichever runs well on
   12 GB — decided by a spike), one short clip per stage pair, prompts describing the timelapse change.
6. **Walk-up + door:** depth/edge-controlled video (Wan 2.2 Fun Control, or LTX IC-LoRA control) driven by the Blender
   camera-path guide video, first frame = finished villa photo, so the geometry and door swing stay exact.
7. **Sound:** ambience + SFX with Stable Audio (site noise, mixer, trowel taps, birds, door latch and creak), music bed
   with ACE-Step 1.5 (warm, Indian-instrument flavoured, rises at the door). Mixed and timed with ffmpeg.
   *(Builder may use LTX's joint audio for the door shot if it sounds better.)*
8. **Edit + encode (ffmpeg):** join clips, light grade, grain/vignette, encode: 16:9 1920×1080 and portrait 1080×1350
   (portrait from its own camera framing in Blender, not a crop), MP4/H.264 + AAC, ≤ ~5 MB each; posters as WebP.

Scripts talk to ComfyUI over its HTTP API with saved workflow JSON (same pattern as the old `photo_pass.py`).
Renders go to `models/renders/villa/` (gitignored); final videos/posters to `public/video/`.

## Web side

- `HomeHero.astro`: `<canvas id="house">` → `<video autoplay muted playsinline>` with poster and `<source media>` for
  16:9 vs portrait. Keeps the existing `aria-label` text.
- Sound button (🔊/🔇) on the hero; first tap unmutes. Sound never starts on its own.
- "Welcome to Manidhay" + a line under it: HTML over the open doorway, fading in when the video reaches the door-open
  time (driven by `video.currentTime`), editable in `content/site-content.json` + `/admin`, English and Kannada.
- Existing headline/CTA stay; their reveal timing is driven by the video instead of the WebGL timeline.
- `prefers-reduced-motion`: final still (door open) + text, no video.
- The hero WebGL code in `src/scripts/home-scenes.js` is removed once the film is in; the scroll story stays.

## Order of work (owner checks at each ★)

1. Spike: install the video models, confirm which FLF and control models run on 12 GB and how long a 2 s 720p clip takes.
2. Villa model + clay renders ★
3. Background plate + finished villa photo ★
4. Stage photo contact sheet ★
5. One stage-to-stage clip + the door clip as motion tests ★
6. All clips, sound, edit → full film ★
7. Portrait version, web wiring, reduced-motion, admin fields; browser check.

## Decisions from the builder check

- **The house/apartments switch is dropped.** The owner rejected both models, so the hero WebGL and the `.model-switch`
  (uncommitted work in `home-scenes.js`) are replaced by the film. `apartments.*` files stay on disk; deletion is a
  separate cleanup.
- **One AI master, two crops.** *(My call.)* Everything is generated once, at 16:9. The camera is composed so the house
  sits in the centre ~45% of the width, so a 4:5 centre crop (portrait) still shows the whole house. This avoids doing
  every AI pass twice and the two versions showing different houses. (This replaces "portrait from its own camera
  framing" above.)
- **The street plate is lit per time of day.** *(My call.)* Four plates (morning, noon, overcast, golden hour), each
  generated from the same Blender street geometry. Each stage uses the plate that matches its sun. The same depth keeps
  the layout identical across plates.
- **If the 12 GB spike struggles.** *(My call.)* Generate at 720p (or 480p) and upscale. Shorter clips are fine.
  Overnight or multi-day render queues are fine. Wipes are never the fallback.
- **The film plays once.** *(My call.)* It holds on the open door with the text, with a small replay button. If the
  visitor scrolls away, it pauses, and it resumes when they scroll back. The headline and CTA are visible from the
  first paint and don't wait for the film.
- **The welcome line.** *(My call.)* English is drafted by the builder. The Kannada goes in `site-content.json` marked
  for the owner's review before launch, and placeholders can ship to staging.

## Left to the builder

Exact dimensions and room layout of the villa, sample counts, prompts and seeds, model quantisations, clip lengths
within the timing table, the music's exact feel, encode settings.
