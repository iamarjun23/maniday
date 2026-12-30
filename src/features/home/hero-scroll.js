// The home hero as a scroll film (public/hero/seq, from 3d-studio/villa via the 4K preview): the hero panel stays pinned
// while the visitor scrolls through its runway, and the scroll position picks the frame drawn on a canvas: the house is
// built from bare earth stage by stage, the camera walks up to the carved doors, they open, and the welcome shows on the
// last frames.
// Frame sets: 'tall' for portrait screens, else 'wide' (1600 px). Frames load as the visitor scrolls near them, so a
// visitor who never scrolls downloads a few frames, not the whole film.

/** The image for scroll progress p (0..1) through the runway. Pure, so any scroll position always shows the same frame. */
export function frameAt(p, steps) {
  const q = Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : 0;
  return steps[Math.round(q * (steps.length - 1))];
}

/** Which build stage image i belongs to: the last one that has started. stages is [[id, first image], …]. */
export function stageAt(i, stages) {
  let s = 0;
  while (s + 1 < stages.length && i >= stages[s + 1][1]) s++;
  return s;
}

/** The playhead's next position: it closes most of the gap to the scroll position every 1/60 s, at any refresh rate. */
export function glide(pos, target, ms) {
  const next = pos + (target - pos) * (1 - Math.exp(-ms / 95));
  return Math.abs(target - next) < .0004 ? target : next;
}

export const PLAYING_AT = .012;  // the headline steps aside as soon as the film moves
export const WELCOME_AT = .955;  // the last few percent of the runway: doors open, welcome on

export function startHeroScroll(root, runway, seq, base = '/hero/seq/') {
  const cv = root.querySelector('canvas');
  const ctx = cv.getContext('2d');
  const set = matchMedia('(orientation: portrait)').matches ? 'tall' : 'wide';
  const names = [...root.querySelectorAll('.hero-stages li')];
  let want = 0, shown = -1, stage = -1, pos = 0, target = 0, last = 0, raf = 0;

  const imgs = new Array(seq.images);
  const load = i => {
    if (i < 0 || i >= imgs.length || imgs[i]) return;
    const im = imgs[i] = new Image(); im.decoding = 'async';
    if (i !== want) im.fetchPriority = 'low';              // the frame on screen first, the ones ahead behind it
    im.onload = () => { if (Math.abs(i - want) < 3) draw(); };
    im.src = `${base}${set}/${String(i).padStart(3, '0')}.webp`;
  };
  // a window of frames around the one on screen, mostly ahead: enough that normal scrolling never waits
  const preload = () => { for (let i = want - 8; i <= want + 30; i++) load(i); };

  function draw() {
    const w = Math.round(cv.clientWidth * devicePixelRatio), h = Math.round(cv.clientHeight * devicePixelRatio);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; ctx.imageSmoothingQuality = 'high'; shown = -1; }
    let i = want;                                          // nearest loaded frame, so a fast scroll never goes blank
    for (let d = 0; d < imgs.length; d++) {
      if (imgs[want - d]?.naturalWidth) { i = want - d; break; }
      if (imgs[want + d]?.naturalWidth) { i = want + d; break; }
    }
    const im = imgs[i]; if (!im?.naturalWidth || i === shown) return;
    const s = Math.max(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * s, dh = im.naturalHeight * s;
    ctx.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh); shown = i;
  }

  function show(p) {
    want = frameAt(p, seq.steps);
    preload();
    const now = stageAt(want, seq.stages);
    if (now !== stage) { stage = now; names.forEach((n, i) => { n.classList.toggle('on', i === now); n.classList.toggle('past', i < now); }); }
    const end = p >= WELCOME_AT;
    root.dataset.playing = String(p > PLAYING_AT);
    root.dataset.opening = String(want >= seq.opens);        // the doors part: the stage names have done their job
    root.dataset.welcome = String(end); root.dataset.ended = String(end);
    root.style.setProperty('--film', p.toFixed(4));
    draw();
  }

  // The film glides to the scroll position, so a mouse wheel's jumps read as one steady camera move.
  function tick(now) {
    pos = glide(pos, target, Math.min(50, now - last)); last = now;
    show(pos);
    raf = pos === target ? 0 : requestAnimationFrame(tick);
  }

  function onScroll() {
    const r = runway.getBoundingClientRect();
    target = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
    // the page snaps to whole sections; while the film is on screen that would jump past its frames
    document.documentElement.style.scrollSnapType = r.bottom > innerHeight * .5 ? 'none' : '';
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { shown = -1; onScroll(); });
  onScroll();
  pos = target; show(pos);                                 // a reload halfway down starts there, not at the bare plot
}
