// Home page scroll story: as the visitor scrolls, the process cards stack and lift off (desktop) or highlight in turn
// (phones), the step counter and rail update, and, when the 3D scene has loaded, the floor plan is drawn, built and
// furnished step by step. After the last card the scene tours the home room by room, and "Look around" opens the walk.
// Runs without the 3D scene too, so devices that skip it still get the cards (and the still image).
import { scrub } from '../../shared/scripts/site';

const clamp01 = t => Math.min(1, Math.max(0, t));
const easeIO = t => { t = clamp01(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// share of the scroll each step gets on desktop (site, design, approvals, finance, construction, handover); tune freely
const WEIGHTS = [1, 1, .8, .6, 1.8, 1];
const TOUR = 1.5;      // the tour after the last card, in the same units (desktop; phones scroll .story-tour)
const GLIDE = .12;     // how fast the scene catches up with the scroll each frame: wheel notches read as one move

export function initBuildStory() {
  const grid = document.getElementById('storyGrid');
  if (!grid) return { attachScene() {} };
  const steps = [...grid.querySelectorAll('.story-step')], rail = [...grid.querySelectorAll('.story-rail li')];
  const num = document.getElementById('storyNum'), label = document.getElementById('storyLabel'), stage = grid.querySelector('.story-stage');
  const frame = grid.querySelector('.story-frame'), look = grid.querySelector('.story-look'), tourSpace = grid.querySelector('.story-tour');
  const weights = steps.map((_, i) => WEIGHTS[i] ?? 1);
  const cards = weights.reduce((a, b) => a + b, 0);
  let scene = null, active = -1, lastP = 0;
  const want = { s: 0, t: 0 }, shown = { s: 0, t: 0 };
  let raf = 0;

  function glide() {
    raf = 0;
    if (!scene) return;
    let moving = false;
    for (const k of ['s', 't']) {
      const d = want[k] - shown[k];
      if (Math.abs(d) > 1e-4) { shown[k] += d * GLIDE; moving = true; } else shown[k] = want[k];
    }
    scene.setBuild(shown.s); scene.setTour?.(shown.t); scene.place(); scene.render();
    if (moving) raf = requestAnimationFrame(glide);
  }
  const drive = () => { if (!raf) raf = requestAnimationFrame(glide); };

  function onStory(p) {
    lastP = p;
    let best = 0, t = 0, tour = 0;   // active step, how far through it (0..1), and the tour after the cards
    if (innerWidth > 900) {
      let x = p * (cards + TOUR);
      while (best < weights.length - 1 && x > weights[best]) x -= weights[best++];
      t = clamp01(x / weights[best]);
      if (best === weights.length - 1) tour = clamp01((x - weights[best]) / TOUR);
      // desktop: the step's card stays on top of the deck while its part of the home is built, then lifts off
      const pos = Math.min(best + easeIO((t - .8) / .2), steps.length - 1);
      steps.forEach((st, i) => { st.style.setProperty('--k', (i - pos).toFixed(3)); st.style.zIndex = String(steps.length - i); });
    } else {
      // phones: the active step is the one crossing the reading line below the pinned stage
      const stageBottom = stage.getBoundingClientRect().bottom;
      const line = stageBottom + (innerHeight - stageBottom) * .35;
      steps.forEach((st, i) => {
        const r = st.getBoundingClientRect();
        if (line < r.top) return;
        best = i; t = clamp01((line - r.top) / Math.max(1, r.height));
      });
      // then the tour, while the space after the cards scrolls up under the pinned stage
      // (measured against the screen's bottom edge: scrub stops calling once the section's bottom reaches it; it ends
      // 85% of the way, so "Look around" is up while the stage is still pinned)
      if (tourSpace) { const r = tourSpace.getBoundingClientRect(); tour = clamp01((innerHeight - r.top) / Math.max(1, r.height * .85)); }
      if (tour > 0) { best = steps.length - 1; t = 1; }
    }
    // the scene has six build stages; map however many steps there are onto them
    const s = reduce ? 6 : (best ? best + t : .6 + .4 * t) * (6 / steps.length);
    want.s = s; want.t = reduce ? 0 : tour;
    if (scene) drive();
    grid.classList.toggle('touring', tour > 0);
    if (look) look.hidden = !scene || tour < .97;
    rail.forEach((li, i) => li.style.setProperty('--f', clamp01(s - i).toFixed(3)));
    if (best !== active) {
      active = best;
      steps.forEach((st, i) => st.classList.toggle('on', i === active));
      rail.forEach((li, i) => li.classList.toggle('on', i === active));
      num.textContent = String(active + 1).padStart(2, '0');
      label.textContent = steps[active].dataset.title;
    }
  }
  addEventListener('resize', () => onStory(lastP));
  scrub(grid, onStory, 'pin');

  look?.addEventListener('click', async () => {
    if (!scene) return;
    const { openWalk } = await import('./floorplan/floorplan-walk.js');
    const c = scene.canvas.dataset;
    await openWalk(scene, { from: scene.camera, close: c.close || 'Close', help: c.help || '' });
    look.focus();
  });

  return {
    /** Hands over the 3D scene (or a promise of it) once it has loaded; null keeps the still image. */
    attachScene(pending) {
      Promise.resolve(pending).then(s => {
        if (!s) return;
        scene = s;
        Object.assign(shown, want);           // start where the scroll already is, no glide from zero
        frame?.classList.add('has-scene');
        new ResizeObserver(() => { s.fit(); s.render(); }).observe(s.canvas);
        onStory(lastP);
      });
    },
  };
}
