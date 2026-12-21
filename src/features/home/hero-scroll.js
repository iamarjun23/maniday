// The home hero as a scroll film (public/hero/seq, from 3d-studio/villa via the 4K preview): the hero panel stays pinned
// while the visitor scrolls through its runway, and the scroll position picks the frame drawn on a canvas: the house is
// built from bare earth, the camera walks up to the carved doors, they open, and the welcome shows on the last frames.
// Frame sets: 'tall' for portrait screens, else 'wide' (1600 px). Frames load as the visitor scrolls near them, so a
// visitor who never scrolls downloads a few frames, not the whole film.

/** The image for scroll progress p (0..1) through the runway. Pure, so any scroll position always shows the same frame. */
export function frameAt(p, steps) {
  const q = Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : 0;
  return steps[Math.round(q * (steps.length - 1))];
}

export const WELCOME_AT = .97;   // the last few percent of the runway: doors open, welcome on

export function startHeroScroll(root, runway, seq, base = '/hero/seq/') {
  const cv = root.querySelector('canvas');
  const ctx = cv.getContext('2d');
  const set = matchMedia('(orientation: portrait)').matches ? 'tall' : 'wide';
  let want = 0, shown = -1, ticking = false;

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

  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const r = runway.getBoundingClientRect();
      const p = -r.top / Math.max(1, r.height - innerHeight);
      want = frameAt(p, seq.steps);
      preload();
      const end = p >= WELCOME_AT;
      root.dataset.welcome = String(end); root.dataset.ended = String(end);
      // the page snaps to whole sections; while the film is on screen that would jump past its frames
      document.documentElement.style.scrollSnapType = r.bottom > innerHeight * .5 ? 'none' : '';
      draw();
    });
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { shown = -1; onScroll(); });
  onScroll();
}
