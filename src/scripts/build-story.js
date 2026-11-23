// Home page scroll story: as the visitor scrolls, the process cards stack and lift off (desktop) or highlight in turn
// (phones), the step counter and rail update, and, when the 3D scene has loaded, the house is built step by step.
// Runs without the 3D scene too, so devices that skip it still get the cards.
import { scrub } from './site';

const clamp01 = t => Math.min(1, Math.max(0, t));
const easeIO = t => { t = clamp01(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// share of the scroll each step gets on desktop (site, design, approvals, finance, construction, handover); tune freely
const WEIGHTS = [1, 1, .8, .6, 1.8, 1];

export function initBuildStory() {
  const grid = document.getElementById('storyGrid');
  if (!grid) return { attachScene() {} };
  const steps = [...grid.querySelectorAll('.story-step')], rail = [...grid.querySelectorAll('.story-rail li')];
  const num = document.getElementById('storyNum'), label = document.getElementById('storyLabel'), stage = grid.querySelector('.story-stage');
  const weights = steps.map((_, i) => WEIGHTS[i] ?? 1);
  const total = weights.reduce((a, b) => a + b, 0);
  let scene = null, active = -1, lastP = 0;

  function onStory(p) {
    lastP = p;
    let best = 0, t = 0;   // active step and how far through it (0..1)
    if (innerWidth > 900) {
      let x = p * total;
      while (best < weights.length - 1 && x > weights[best]) x -= weights[best++];
      t = clamp01(x / weights[best]);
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
        // the pin releases before the last step clears the line, so it finishes at the end of the scroll instead
        const end = i === steps.length - 1 ? innerHeight - line : 0;
        best = i; t = clamp01((line - r.top) / Math.max(1, r.height - end));
      });
    }
    // the scene has six build stages; map however many steps there are onto them
    const s = reduce ? 6 : (best ? best + t : .6 + .4 * t) * (6 / steps.length);
    if (scene) { scene.setBuild(s); scene.place(); scene.render(); }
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

  return {
    /** Hands over the 3D house once home-scenes.js has loaded. */
    attachScene(s) {
      scene = s;
      if (!s) return;
      new ResizeObserver(() => { s.fit(); s.render(); }).observe(s.canvas);
      onStory(lastP);
    },
  };
}
