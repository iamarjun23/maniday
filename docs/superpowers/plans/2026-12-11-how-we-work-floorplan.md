# How We Work Floor Plan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the box house in the home page's "How we work" section with a 3BHK plan that draws itself, rises into a
furnished dollhouse cutaway as the process cards scroll, tours the rooms after the last card, and opens a full-screen
"Look around" walk mode.

**Architecture:** One JSON plan (`src/data/floorplan.json`) is the single source of truth for walls, floors, furniture
and the tour path. A Blender script reads it, bakes the lighting into the shell and floor textures, and exports
`floorplan.glb` plus a still image. In the browser, a new scene module loads the GLB and is driven by `build-story.js`
through the same `setBuild / place / fit / render / canvas` contract the box house used, plus `setTour(t)`. Pure logic
(stage mapping, collision) lives in its own module so `node --test` can check it.

**Tech Stack:** Astro 7, Three.js 0.160 (GLTFLoader + MeshoptDecoder), Blender 5.3 headless (Cycles bake, glTF
export), gltf-transform (meshopt, WebP), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-11-how-we-work-floorplan-design.md`

## Global Constraints

- The plan is the 3BHK from the reference image, at about 11 × 11 m. Its walls and furniture are taken as-is from the spike's `WALLS` and `ITEMS` (see Task 1).
- Wall height 2.6 m. No ceilings, roof, exterior or street. The cutaway sits on plain paper.
- Total download for the section is a **target of 5 MB** (model, textures, still). It is not a hard cap: furniture that pushes past it gets simpler.
- The model loads only when the section is about one screen away (`rootMargin: '100% 0px'`).
- Visitors with reduced motion, save-data or low memory (the existing `capable` check in `index.astro`) get the still image, not the scene.
- The step counter and rail follow the six cards. During the tour they stay on "Handover".
- New visible strings go in `content/site-content.json` under `pages.home.story` (`lookLabel`, `closeLabel`, `walkHelp`), with labels in `src/admin/fields.ts`.
- The hero keeps its own scene. Only `makeStoryScene` stops using `makeHouse`. Do not delete `makeHouse`.
- Coordinates: plan metres, x to the right, z toward the front door (front wall at z = 11).
  - Three.js: `(x − 5.5, y, z − 5.5)`.
  - Blender: `X = x − 5.5`, `Y = −(z − 5.5)`, `Z = y`.

## Review Focus

1. **Scrolling fast, or jumping past the section with a link.** Every visual must be a pure function of `s` and `t`, so going from 6 back to 0 leaves no furniture hanging in mid-air. *(Task 3, Step 4)*
2. **The model fails to load (offline, 404, a decode error).** The still image stays, "Look around" never appears, and the console logs one warning and nothing else. *(Task 4, Step 6)*
3. **Closing the overlay with Esc, the ✕ or the browser back gesture.** Scroll goes back to the same place, the body scrolls again, and focus returns to "Look around". *(Task 5, Step 4)*
4. **Rotating the phone or resizing while the overlay is open.** The canvas refits with no stretching, and the walker stays where they were. *(Task 5, Step 4)*
5. **Dark theme.** The paper, background and plan ink follow the theme, and the plan stays readable in both themes. *(Task 3, Step 4)*

---

### Task 1: Plan data and pure logic

**Files:**
- Create: `src/data/floorplan.json`
- Create: `src/scripts/floorplan-logic.js`
- Test: `tests/floorplan.test.mjs`

**Interfaces:**
- Produces, in `floorplan.json`:
  - `{ size:[11,11], wallHeight:2.6, walls:[[x1,z1,x2,z2,t]], floors:[{id, rect:[x0,z0,x1,z1], finish:'wood'|'tile'}], items:[{id, room, rect:[x0,z0,x1,z1], h, asset, solid}], tour:[{pos:[x,y,z], look:[x,y,z]}] }`
  - `asset` is either `'polyhaven:<file stem in public/models/furniture>'` or a built-in kind: `bed`, `wardrobe`, `counter`, `fridge`, `chair`, `tv`, `tub`, `vanity`, `toilet`, `rug`, `nightstand`, `plant`.
- Produces, in `floorplan-logic.js`:
  - `phases(s: number) => {paper, draw, stamp, rise, furnish}`. Each value is linear and clamped to 0..1:
    - `paper = s/0.6`
    - `draw = s − 1`
    - `stamp = (s − 2.2)/0.5`
    - `rise = s − 4`
    - `furnish = s − 5`
  - `solidBoxes(plan, r = 0.25) => {x0,z0,x1,z1}[]`: the walls (padded by t/2 + r) and the items with `solid: true` (padded by r).
  - `blocked(x: number, z: number, boxes) => boolean`, in plan coordinates.
  - `slide(x, z, dx, dz, boxes) => {x, z}`: tries the x move, then the z move, and keeps whichever is not blocked.

- [ ] **Step 1: Write `src/data/floorplan.json`.** Copy `WALLS`, the two floors and every `ITEMS` entry from the spike (`C:\Users\arjun\AppData\Local\Temp\claude\s\670062900465\scratchpad\floorplan-preview.html`), giving each one an id and a kind.
  - Floors: `main` [0,0,11,11] wood, `bath` [0,7.5,4,11] tile.
  - Use ids such as `bed2`, `bed3`, `bed_master`, `sofa`, `dining`.
  - Mark beds, wardrobes, counters, the fridge, the sofa, the dining table, the tub and the TV unit as `solid: true`.
  - Tour: the spike's `tourPos` and `tourLook` pairs, in plan coordinates.

- [ ] **Step 2: Write the failing tests** in `tests/floorplan.test.mjs`:

```js
import { phases, solidBoxes, blocked, slide } from '../src/scripts/floorplan-logic.js';
const plan = JSON.parse(readFileSync('src/data/floorplan.json', 'utf8'));
const B = solidBoxes(plan);
test('phases follow the cards', () => {
  assert.deepEqual(phases(0), { paper: 0, draw: 0, stamp: 0, rise: 0, furnish: 0 });
  assert.equal(phases(2).draw, 1); assert.equal(phases(1.5).draw, .5);
  assert.equal(phases(3).stamp, 1); assert.equal(phases(3).rise, 0);
  assert.equal(phases(5).rise, 1); assert.equal(phases(5).furnish, 0);
  assert.deepEqual(phases(6), { paper: 1, draw: 1, stamp: 1, rise: 1, furnish: 1 });
  assert.deepEqual(phases(99), phases(6)); assert.deepEqual(phases(-1), phases(0));
});
test('walls block, rooms and door gaps do not', () => {
  assert.ok(blocked(5.5, 1.5, B));        // wall between back bedrooms
  assert.ok(!blocked(5, 5.5, B));         // living room floor
  assert.ok(!blocked(4.25, 3.5, B));      // bedroom 2 door
  assert.ok(!blocked(4.75, 11, B));       // front entry
});
test('slide stops at a wall and keeps the free axis', () => {
  const p = slide(2, 3.0, .3, 1, B);
  assert.equal(p.x, 2.3); assert.ok(p.z < 3.5);
});
test('every tour stop inside the house is walkable, every item inside the plot', () => {
  for (const { pos } of plan.tour) if (pos[1] < 3) assert.ok(!blocked(pos[0], pos[2], B), String(pos));
  for (const i of plan.items) { const [a, b, c, d] = i.rect; assert.ok(a >= 0 && b >= 0 && c <= 11 && d <= 11 && a < c && b < d, i.id); }
  assert.equal(new Set(plan.items.map(i => i.id)).size, plan.items.length);
});
```

- [ ] **Step 3: Run `npm test`.** Expected: FAIL, because `floorplan-logic.js` cannot be found.
- [ ] **Step 4: Implement the four functions** in `src/scripts/floorplan-logic.js`. Write it as plain ES with no imports, so both the browser and Node can load it.
- [ ] **Step 5: Run `npm test`.** Expected: every test passes. If a tour stop is blocked by a solid item, move the stop, not the item.
- [ ] **Step 6: Commit** with the message `Add the floor plan data and its stage and collision logic`.

---

### Task 2: Blender model, still image and web asset

**Files:**
- Create: `models/floorplan.py`
- Modify: `scripts/optimize-3d-assets.mjs` (add a `floorplan` branch)
- Modify: `docs/SETUP.md:154` (one line on running it)
- Test: `tests/floorplan-glb.test.mjs`

**Interfaces:**
- Consumes: `src/data/floorplan.json` (Task 1).
- Produces:
  - `public/models/floorplan.glb`, with these node names:
    - `wall_<i>` for each wall
    - `floor_<id>` for each floor
    - `item_<id>` for each item, with its origin at the bottom-centre of its rect
  - The shell and floor materials are unlit (`KHR_materials_unlit`), with the lighting baked into their base colour. The furniture uses PBR.
  - `public/models/floorplan-still.webp`: 1600 × 1000, the furnished dollhouse seen from the tour's first camera position.

- [ ] **Step 1: Write the failing test** `tests/floorplan-glb.test.mjs`. It loads the GLB with `NodeIO` from `@gltf-transform/core`, `ALL_EXTENSIONS` from `@gltf-transform/extensions`, and the `meshopt.decoder` dependency from `meshoptimizer`.
  - Assert a node exists for every `wall_<i>`, `floor_<id>` and `item_<id>` that the JSON implies.
  - Assert that `floorplan.glb` plus `floorplan-still.webp` together come to less than `5 * 1024 * 1024` bytes. Fail with a message that says it is the target from the spec.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL, because the file is missing.
- [ ] **Step 3: Write `models/floorplan.py`.**
  - Run it as `blender -b -P models/floorplan.py -- models/floorplan.glb models/renders/floorplan-still.png`.
  - Reuse `house.py`'s texture and material helpers the way `apartments.py` does: `exec` the part before the `# ---- the house` marker.
  - Build the walls as boxes, from the JSON.
  - Build the floors with wood (`fine_grained_wood`) and tile (`concrete_tiles`) textures.
  - For furniture, append the `polyhaven:` GLBs. Build the other kinds as simple bevelled shapes, with warm wood, white linen and grey duvet colours to match the reference.
  - Sun: warm (≈ 3500 K), low, coming in from the +x side, plus a sky light.
  - Bake: hide the furniture first, so that floors baked before the furniture arrives carry no furniture shadows. Then do a Cycles `COMBINED` bake of the walls and floors into a 2048 px atlas (UV via Smart UV Project), and set those materials to emission or unlit for export.
  - Render the still with the furniture visible.
  - Export: GLB, with no cameras or lights.
- [ ] **Step 4: Add a `floorplan` branch to `optimize-3d-assets.mjs`.**
  - Textures: `resize` to 2048 for the atlas and 1024 for the rest, then `webp` at quality 82.
  - Geometry: `meshopt`, not Draco. There is no door-cut constraint here, and meshopt is what the test decodes.
  - Write the still with `sharp` to `public/models/floorplan-still.webp` at quality 80.
- [ ] **Step 5: Run Blender, then `npm run assets:3d`, then `npm test`.** Expected: PASS. Write down the sizes it prints in the commit body.
- [ ] **Step 6: Commit** `models/floorplan.py`, the script change, the SETUP line, the test and the two `public/models` files, with the message `Model the 3BHK floor plan in Blender with baked light`.

---

### Task 3: The scene module

**Files:**
- Create: `src/scripts/floorplan-scene.js`
- Modify: `src/scripts/home-scenes.js:1413-1414` (`makeStoryScene` calls the new module)

**Interfaces:**
- Consumes: `phases` (Task 1), `floorplan.glb` and its node names (Task 2), `floorplan.json`.
- Produces: `makeFloorplanScene(canvas: HTMLCanvasElement) => Promise<Scene | null>`. The Promise resolves to `null` if WebGL is missing or the GLB fails to load, in which case it logs one `console.warn`. Scene is:
  - `setBuild(s: number)`: 0..6
  - `setTour(t: number)`: 0..1; 0 is the dollhouse view
  - `place()`, `fit()`, `render()`
  - `canvas`
  - `renderer`, `scene`, `plan`: these are for the walk overlay
- `makeStoryScene(canvas)` now returns `makeFloorplanScene(canvas)`. `build-story.js` must handle the Promise (Task 4).

- [ ] **Step 1: Load and set up.**
  - Load with `GLTFLoader` and `setMeshoptDecoder(MeshoptDecoder)` from `three/addons/libs/meshopt_decoder.module.js`.
  - Place the house at an offset of (−5.5, 0, −5.5).
  - Lighting for the PBR furniture only: environment `RoomEnvironment` at 0.04, plus one warm `DirectionalLight` with no shadows.
  - Add a contact shadow under each `item_<id>`: a plane at y = 0.005, its texture a soft rounded rect made once on a canvas, sized to the rect plus 0.15 m.
- [ ] **Step 2: Build the plan layer from the JSON.**
  - Each wall gets a thin dark ink box, 0.02 m high, and appears in order as `draw` grows.
  - A faint grid (`GridHelper`) fades with `1 − rise`.
  - An "approved" stamp: a plane with a canvas texture holding the text of card 3's `decorationLabel`, passed in through `canvas.dataset.stamp`. It scales in with `stamp` and fades out with `rise`.
  - The paper colour and ink colour come from CSS custom properties read off the canvas (`--paper`, `--ink`). Re-read them on `themechange` and on the `prefers-color-scheme` change, the same way `home-scenes.js` does.
- [ ] **Step 3: Implement `setBuild(s)` as a pure function of `phases(s)`, with no stored animation state.**
  - Walls: `scale.y = 0.01 + 0.99 * easeIO(rise)`, and visible only once `rise > 0`.
  - Floors: opacity `ease(rise)`.
  - Items: furniture drops in, staggered in JSON order across `furnish`, falling 3 m. Each item's contact shadow uses the same factor as its opacity.
- [ ] **Step 4: Implement the camera and check it in the browser.**
  - `setTour(t)` moves along a `CatmullRomCurve3` through the `tour` positions and looks.
  - While `t = 0`, `place()` uses the build camera: top-down for `s < 2`, easing to bird's-eye by `s = 5`.
  - The desktop card-deck offset from today's `place()` (a `setViewOffset` by `zone/2`) stays, but only while `t = 0`.
  - Check in the browser (`npm run dev` and the home page). Scroll to the end of the section, then call `setBuild(0)` from the console: nothing should be visible except the paper. Do it in both themes (Review Focus 1, 5).
- [ ] **Step 5: Commit** with the message `Add the floor plan scene`.

---

### Task 4: Wire it into the story section

**Files:**
- Modify: `src/scripts/build-story.js`
- Modify: `src/components/home/BuildStory.astro`
- Modify: `src/styles/14-animations-and-story.css:96-170`
- Modify: `src/pages/[...locale]/index.astro:49-70`
- Modify: `content/site-content.json` (`pages.home.story`), `src/admin/fields.ts:25`

**Interfaces:**
- Consumes: Scene (Task 3).
- Produces:
  - In `BuildStory.astro`:
    - `<img class="story-still" src="/models/floorplan-still.webp" alt="">` inside `.story-frame`
    - `<div class="story-tour" aria-hidden="true"></div>` after `ol.story-steps`
    - `<button class="story-look" hidden>` labelled `lookLabel`
  - `#build` carries `data-stamp`, `data-close`, `data-help`.
  - `.story-frame.has-scene` hides the still and shows the canvas.

- [ ] **Step 1: Add the strings and admin labels.** Add the three strings in English, plus Kannada if the block already has `kn`:
  - `lookLabel` "Look around"
  - `closeLabel` "Close"
  - `walkHelp` "Drag to look around · tap the floor to walk · arrow keys work too"

  Add the matching labels in `fields.ts`. `npm test` must stay green, and `content.test.mjs` already checks the file.
- [ ] **Step 2: Change the markup and CSS.**
  - Desktop: `.story-grid` grows from `500` to `650` units (`--vh`/`--svh`), which gives 1.5 screens for the tour. `.story-tour` is `display:none`.
  - At ≤ 900 px, `.story-tour` is a block `150svh` tall after the cards.
  - Canvas `opacity:0` until `.has-scene`.
  - `.story-look`: pinned bottom-left of the frame, styled with the site's `btn btn-or`.
- [ ] **Step 3: Change `build-story.js`.**
  - Desktop: add `TOUR = 1.5` to `total`. Any progress past the last card's weight becomes `tour = (x − sum(weights)) / TOUR`.
  - Phones: tour progress is how far `.story-tour` has moved through the viewport.
  - Call `scene.setTour(tour)`. Keep `active` and the rail on the last card while `tour > 0`.
  - Show `.story-look` once `tour ≥ 0.97`. Set it to `hidden` again if the visitor scrolls back up.
  - `attachScene` accepts a Promise and, after it resolves, adds `has-scene` only when the scene is not null.
- [ ] **Step 4: Change `index.astro`.** The story scene no longer starts with the hero.
  - An `IntersectionObserver` on `#storyGrid` with `rootMargin: '100% 0px'` imports `home-scenes.js` the first time it fires and calls `story.attachScene(scenes.makeStoryScene(canvas))`.
  - The `capable` check stays as it is. When it fails, nothing loads and the still image stays.
- [ ] **Step 5: Check it in the browser.**
  - Scroll through all six cards: paper, then the plan drawing, the stamp, the walls and the furniture.
  - Keep scrolling: the tour plays and "Look around" appears.
  - The network panel shows no `floorplan.glb` request until the section is near.
- [ ] **Step 6: Failure check (Review Focus 2).** Block `floorplan.glb` in the network panel and reload. Expected: the still image is visible, there is no "Look around" button, and there is exactly one console warning.
- [ ] **Step 7: Commit** with the message `Drive the floor plan from the story cards and tour it after the last card`.

---

### Task 5: Full-screen "Look around"

**Files:**
- Create: `src/scripts/floorplan-walk.js`
- Modify: `src/scripts/build-story.js` (the button opens the overlay)
- Modify: `src/styles/14-animations-and-story.css` (overlay styles)

**Interfaces:**
- Consumes: Scene (`renderer`, `scene`, `plan`), `solidBoxes` and `slide` (Task 1).
- Produces: `openWalk(scene, {from: THREE.PerspectiveCamera, close: string, help: string}) => Promise<void>`. The Promise resolves when the overlay closes.

- [ ] **Step 1: Build the overlay.**
  - A `<dialog>` opened with `showModal()`, which gives native focus trapping and Esc handling. It holds a full-screen canvas, a ✕ button labelled `close`, and the `help` line, which fades out after 4 s.
  - It uses its own `WebGLRenderer` over the same `scene`. The page canvas stops rendering while the overlay is open.
- [ ] **Step 2: Add the controls.** Use the spike's mapping:
  - drag to turn, with pitch clamped to ±1.2
  - WASD or the arrow keys to move at 2.2 m/s
  - a tap (under 6 px of movement) on the floor walks there
  - eye height 1.6 m
  - collision through `slide` with `solidBoxes(plan)`
  - start position and look direction taken from `from`
  - key listeners are attached only while the dialog is open
- [ ] **Step 3: Handle closing.**
  - On close (✕, Esc, or `popstate`, after a `history.pushState` on open), dispose the renderer, put back the saved `scrollY`, and focus the "Look around" button.
  - On resize or orientation change, refit the overlay canvas.
- [ ] **Step 4: Check it in the browser at desktop size and with the `mobile` preset (Review Focus 3, 4).**
  - Open it, walk into each room and press against a wall: the walker doesn't pass through.
  - Rotate or resize while it's open: no stretching, and the position is kept.
  - Close it with ✕, then with Esc, then with the back gesture. Each time, the page is at the same scroll position and scrolls normally.
- [ ] **Step 5: Commit** with the message `Add the full-screen look-around walk`.

---

### Task 6: Finish

- [ ] **Step 1:** Run `npm test` and `npm run build`. Expected: both green.
- [ ] **Step 2:** Do a final browser pass in light and dark themes, on desktop and the mobile preset, with reduced motion on (the still image only). Take screenshots of each stage for the PR.
- [ ] **Step 3:** Remove the `floorplan-preview` entry from `.claude/launch.json`. The spike is throwaway.
- [ ] **Step 4:** Commit with the message `Finish the floor plan story`.
