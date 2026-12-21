// About page, the people reel (src/features/about/PeopleReel.astro).
// Position = slow drift + arrow nudges + scroll progress through the pinned section, in "people" units.
// Each card and each name sits at its distance from that position, wrapped so the row loops forever.
export function initPeopleReel() {
  const root = document.querySelector('.pr');
  if (!root) return;
  const pin = root.querySelector('.pr-pin');
  const cards = [...root.querySelectorAll('.pr-card')];
  const nameBox = root.querySelector('.pr-name');
  const names = [...nameBox.children];
  const live = root.querySelector('.pr-live');
  const bar = root.querySelector('.pr-bar i');
  const N = cards.length;
  if (!N) return;

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SPEED = calm ? 0 : 1 / 5;            // people per second: one every 5 seconds
  const wrap = x => ((x % N) + N + N / 2) % N - N / 2; // nearest copy, in -N/2..N/2
  let drift = 0, nudge = 0, nudgeTo = 0, cur = -1, last = 0, running = false;

  function render() {
    const total = pin.offsetHeight - innerHeight;
    const p = total > 0 ? Math.min(1, Math.max(0, -pin.getBoundingClientRect().top / total)) : 0;
    const pos = drift + nudge + p * (N - 1);
    const step = cards[0].offsetWidth + 28, nw = nameBox.offsetWidth;
    cards.forEach((c, i) => {
      const off = wrap(i - pos), a = Math.abs(off), d = Math.min(1, a);
      const s = c.style;
      s.setProperty('--x', off * step + 'px');
      s.setProperty('--k', 1 - .22 * d);
      s.setProperty('--o', a > 3.2 ? 0 : 1 - .6 * d);
      s.setProperty('--g', d);
      if (!calm) { s.setProperty('--dx', off * -14 + 'px'); s.setProperty('--ry', Math.max(-1, Math.min(1, off)) * -28 + 'deg'); }
      s.zIndex = 10 - Math.round(a);
    });
    names.forEach((n, i) => {
      const off = wrap(i - pos), a = Math.abs(off);
      n.style.transform = `translateX(${off * nw}px)`;
      n.style.opacity = Math.max(0, 1 - a * 1.3);
      if (!calm) n.style.filter = `blur(${Math.min(4, a * 5)}px)`;
    });
    const now = ((Math.round(pos) % N) + N) % N;
    if (now !== cur) {
      cur = now;
      cards.forEach((c, i) => c.classList.toggle('cur', i === cur));
      bar.style.width = (cur + 1) / N * 100 + '%';
      live.textContent = cards[cur].querySelector('.cap').textContent.trim();
    }
  }

  function tick(t) {
    const dt = last ? Math.min(.1, (t - last) / 1000) : 0;
    last = t;
    drift += dt * SPEED;
    nudge += (nudgeTo - nudge) * (calm ? 1 : .08);
    render();
    if (running) requestAnimationFrame(tick);
  }

  // only animate while the section is on screen
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) {
      root.classList.add('in');
      if (!running) { running = true; last = 0; requestAnimationFrame(tick); }
    } else running = false;
  }).observe(pin);

  const go = dir => { nudgeTo = Math.round(nudgeTo + drift) - drift + dir; if (!running) { nudge = nudgeTo; render(); } };
  root.querySelector('.prev').addEventListener('click', () => go(-1));
  root.querySelector('.next').addEventListener('click', () => go(1));
  addEventListener('resize', render);
  render();
}
