# How we work: a house plan that becomes a walkable 3D home

## Why

The home page's "How we work" section (`BuildStory.astro`, "Bhoomi puja to griha pravesha") shows a procedural box
house building itself as the process cards scroll. The owner wants it to show something closer to what a customer
actually gets from Manidhay: **a drawing of a house plan that turns into a furnished 3D home you can walk through.**

The look is the owner's reference image: a dollhouse cutaway. The walls are open at the top and seen from above at an
angle. Inside are warm wooden floors, real furniture and sunlight through the windows. It should look like a polished
architectural visualisation, not a blueprint and not a photo of a real building.

## Goals

- Scroll through the section and see four stages:
  1. **Drawing.** The plan draws itself as dark lines on paper, with a faint grid.
  2. **Walls.** The walls rise out of the lines into rooms.
  3. **Furnished.** The floors and furniture appear, room by room.
  4. **Tour.** The camera glides from the bird's-eye view down to the front door, then through the hall, living room,
     kitchen, a bedroom and the master bedroom.
- At the end of the tour, a **"Look around"** button hands control to the visitor:
  - drag to turn
  - WASD or arrow keys to walk
  - tap the floor to walk there
  - walls block movement
  - "Back to the tour" returns to scroll mode
- The tour and the look-around use one model, so nothing jumps or changes between them.
- The process cards keep scrolling beside it, as they do today.

## Non-goals

- Uploading your own plan, or AI conversion like floor-plan.ai.
- Several plans, a plan picker, room labels, dimensions or prices.
- Ceilings, a roof, an exterior or street context. It stays a cutaway on plain paper.
- VR, multiplayer, sound.

## Anti-goals (fails even if it works)

- It looks like a grey toy or a CAD wireframe. It has to approach the warmth of the reference image.
- People get stuck or lost in look-around mode. They must always have a visible way back to the tour.
- It hurts the page:
  - The model loads before the visitor nears the section.
  - It runs at much under 30 fps on a mid-range phone.
  - The page stops scrolling normally when someone isn't in look-around mode.

## The plan (the house)

The plan is the reference image's layout: a 3BHK of about 11 × 11 m with these rooms:

- 2 bedrooms along the back
- an open kitchen, dining and living area in the middle, with sunlight through the right-hand windows
- a bathroom at front-left
- the front entry and hallway at front-centre
- the master bedroom at front-right

The exact wall lines, door gaps and furniture positions are the ones in the spike (`WALLS` and `ITEMS` in the preview).
The builder moves them over into the Blender script as-is.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Model it in Blender with the lighting baked in, then show it live in Three.js | Closest to the reference. The tour and look-around share one model. Most up-front work, about 3–5 MB download. |
| B | Build it all in code, like today's box house | Fastest and smallest, but the lighting is calculated live and looks flat and toy-like. |
| C | A pre-rendered video for the tour, then the live model for look-around | The prettiest tour, but there's a visible switch to the live model, and two assets to keep in sync. |

The owner picked A.

## How it gets built (decided)

- **Model:** a new `models/floorplan.py` Blender script, following `house.py` / `apartments.py`. It reuses their texture
  helpers and Poly Haven materials, and runs headless (`blender -b -P`). It exports `public/models/floorplan.glb`.
- **Furniture:** the Poly Haven GLBs already in `public/models/furniture/` (sofa, dining set, coffee/side tables,
  lamp, plant). Missing pieces (beds, wardrobes, kitchen, bath fixtures, TV unit) come from Poly Haven CC0 where they
  exist, and are modelled simply in the script where they don't.
- **Lighting:** a warm low sun plus sky light, baked in Blender (Cycles) into lightmaps on the shell and floors. Each
  piece of furniture keeps live materials plus a baked contact shadow. In the browser, a cheap environment light plus the
  lightmaps give the reference image's soft, warm look without live shadows.
- **The plan-drawing stage:** the drawing comes from the same wall data, so it always matches the model.
- **Web:** the current `makeStoryScene` box house in `src/scripts/home-scenes.js` is replaced. `build-story.js` keeps
  driving the scroll and the card deck.
  - The model loads lazily, when the section is about one screen away.
  - Visitors with reduced motion, and devices that can't run it, get a still render of the furnished dollhouse.
- **Look-around:** the controls are the ones in the spike (drag, keys, tap-to-walk, wall collision, back button), plus
  collision with large furniture.
- **Text:** captions and button labels go in `content/site-content.json` under `home.story`, so they are translatable
  and editable in `/admin` like the rest.

## Stages against the process cards (decided by the owner)

The six cards keep their order. The 3D follows them:

| Card | The 3D shows |
|---|---|
| Site | Empty paper and grid |
| Design | The plan draws itself |
| Approvals, Finance | The plan holds, and an "approved" stamp lands on it |
| Construction | The walls rise |
| Handover | Floors and furniture appear |
| *After the last card* | About 1.5 screens of extra scroll for the walk-through tour; "Look around" appears at its end |

The step counter and rail follow the cards, as they do today. During the tour they stay on "Handover".

## Look-around (decided by the owner)

"Look around" opens the model **full-screen**, as an overlay above the page. A clear ✕ (and Esc) closes it and
returns the visitor to the same scroll position. Page scrolling is locked only while the overlay is open. Touch:
drag to turn, tap the floor to walk there. Keys work on desktop.

## Builder's calls (made during review)

- The spike's stage captions are dropped. The existing "01 / step title" label and rail stay, and the only new
  strings are the button label, the close label and the overlay's short help line.
- The 5 MB budget is a target for everything the section loads (model, lightmaps, furniture, still render), not a
  hard cap. Furniture that pushes past it gets modelled more simply.
- The hero keeps its own scene. Only `makeStoryScene` is detached from the shared `makeHouse` code. Removing the
  shared code is a separate cleanup.

## Left to the builder

- The lightmap resolution, the texture budget, and whether to compress the GLB with Draco or Meshopt (as long as it
  stays within the size goal).
- The exact camera path and its easing, as long as the order of the tour stays the same.
- What counts as a device that can't run it (reuse whatever check the hero uses).
- The tests: at least a build check, and a check that the GLB loads and has the expected named parts.

## Preview

A throwaway spike, made with boxes instead of the Blender model, shows the flow:
`C:\Users\arjun\AppData\Local\Temp\claude\s\670062900465\scratchpad\floorplan-preview.html` (served by the
`floorplan-preview` launch config on port 4331). It is not built on. The real build starts from this document.
