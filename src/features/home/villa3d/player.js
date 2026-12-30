// Ties the 3D villa to the scroll: the panel stays pinned over its runway and the scroll position decides the frame.
import { glide, stageAt } from '../hero-scroll.js';
import { STAGES, DOORS_AT, WELCOME_AT, PLAYING_AT } from './stages.js';

export async function startVilla(root, runway) {
  const { makeVilla } = await import('./scene.js');
  const villa = await makeVilla(root.querySelector('canvas'), { small: matchMedia('(max-width: 860px)').matches, onProgress: v => root.style.setProperty('--load', v) });
  const names = [...root.querySelectorAll('.hero-stages li')];
  let pos = 0, target = 0, last = 0, raf = 0, stage = -1;

  function show(p) {
    villa.show(p);
    const now = stageAt(p, STAGES);
    if (now !== stage) { stage = now; names.forEach((n, i) => { n.classList.toggle('on', i === now); n.classList.toggle('past', i < now); }); }
    root.dataset.playing = String(p > PLAYING_AT); root.dataset.opening = String(p >= DOORS_AT);
    root.dataset.welcome = root.dataset.ended = String(p >= WELCOME_AT);
    root.style.setProperty('--film', p.toFixed(4));
  }
  const tick = now => { pos = glide(pos, target, Math.min(50, now - last)); last = now; show(pos); raf = pos === target ? 0 : requestAnimationFrame(tick); };
  const measure = () => {
    const r = runway.getBoundingClientRect(); target = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
    document.documentElement.style.scrollSnapType = r.bottom > innerHeight * .5 ? 'none' : '';
    return r.bottom > 0;
  };
  const onScroll = () => { if (measure() && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  addEventListener('scroll', onScroll, { passive: true });
  new ResizeObserver(() => { villa.resize(); show(pos); }).observe(root);
  measure(); pos = target; show(pos); root.dataset.ready = 'true';
  root.dispatchEvent(new CustomEvent('villa-ready')); root.villa = { show, info: villa.info };
}
