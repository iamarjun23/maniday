// Shared behaviour for every public page. Content is already visible in the HTML; this only adds motion,
// the theme toggle, the menu and the dock. Each block checks that its elements exist.
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- theme: follows the system until the visitor picks one; the choice is remembered
const root = document.documentElement, darkMQ = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : darkMQ.matches;
const labelThemeButtons = () => $$('.theme').forEach(b => b.setAttribute('aria-label', (isDark() ? b.dataset.labelLight : b.dataset.labelDark) || ''));
labelThemeButtons();
$$('.theme').forEach(b => b.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* private mode */ }
  labelThemeButtons();
  dispatchEvent(new CustomEvent('themechange', { detail: isDark() }));
}));
darkMQ.addEventListener('change', () => { if (!root.dataset.theme) dispatchEvent(new CustomEvent('themechange', { detail: isDark() })); });

// ---- reveal on scroll: children of [data-stagger] follow each other; other copy drifts up as it enters.
// Skips blocks that animate themselves (hero, scroll story, scrubbed and staggered blocks).
$$('[data-stagger]').forEach(box => [...box.children].forEach((c, i) => {
  if (!c.hasAttribute('data-r')) c.setAttribute('data-r', box.dataset.stagger || '');
  (c as HTMLElement).style.setProperty('--d', (i * 0.08).toFixed(2) + 's');
}));
if (!still) $$('main p, main .eyebrow, main li, main .btn, main .link, main h3, main h4, main dl, main figure, main form, main .ctas, .ftr .fg > div').forEach(el => {
  // top-of-page heroes are excluded so their text paints at once (it is what the visitor sees first)
  if (el.closest('[data-r], [data-stagger], .hero, .page-hero, .ac-hero, .pk-intro, .story-grid, .pr, .drawer, dialog') || el.parentElement?.closest('[data-r]')) return;
  const siblings = [...el.parentElement!.children];
  const before = siblings.slice(0, siblings.indexOf(el)).filter(s => s.hasAttribute('data-r')).length;
  el.setAttribute('data-r', '');
  el.style.setProperty('--d', Math.min(before * .08, .4).toFixed(2) + 's');
});
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px' });
$$('[data-r], .words').forEach(el => io.observe(el));

// ---- bottom dock: rises once the hero has scrolled away; warm light sweeps across it as you read (--p)
const dock = $('.dock');
const heroEl = $('.hero-panel, .page-hero .panel, .ac-hp, .pk-intro');
let dockOn = false;

// ---- scroll progress engine: scrub(el, fn, 'pin'|'pass') calls fn(0..1) as el moves through the viewport
type Scrub = { el: Element; fn: (p: number) => void; mode: 'pin' | 'pass'; p: number };
const scrubs: Scrub[] = [];
let queued = false;
function measure() {
  queued = false;
  const vh = innerHeight;
  for (const s of scrubs) {
    const r = s.el.getBoundingClientRect();
    let p = s.mode === 'pin' ? -r.top / Math.max(1, r.height - vh) : (vh * .85 - r.top) / (r.height + vh * .25);
    p = Math.min(1, Math.max(0, p));
    if (p !== s.p) { s.p = p; s.fn(p); }
  }
  if (dock) {
    dock.style.setProperty('--p', Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - vh)).toFixed(3));
    const show = heroEl ? heroEl.getBoundingClientRect().bottom < vh * .35 : scrollY > vh * .6;
    if (show !== dockOn) { dockOn = show; dock.classList.toggle('on', show); dock.inert = !show; }
  }
}
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(measure); } };
export function scrub(el: Element, fn: (p: number) => void, mode: 'pin' | 'pass' = 'pass') { scrubs.push({ el, fn, mode, p: -1 }); queue(); }
(window as unknown as { scrub: typeof scrub }).scrub = scrub;
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', queue);
queue();

// ---- mobile menu (opened from the header or the dock)
const drawer = $('#drawer'), menuBtn = $('#menuBtn'), menuClose = $('#menuClose'), dockMenu = $('.dock .dmenu');
if (drawer && menuBtn && menuClose) {
  let opener: HTMLElement = menuBtn;
  const setMenu = (open: boolean) => {
    drawer.classList.toggle('open', open);
    [menuBtn, dockMenu].forEach(b => b?.setAttribute('aria-expanded', String(open)));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) menuClose.focus(); else opener.focus({ preventScroll: true });
  };
  menuBtn.addEventListener('click', () => { opener = menuBtn; setMenu(true); });
  dockMenu?.addEventListener('click', () => { opener = dockMenu; setMenu(true); });
  menuClose.addEventListener('click', () => setMenu(false));
  drawer.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape' && drawer.classList.contains('open')) setMenu(false); });
}

// ---- cards (src/shared/styles/material-cards.css) tilt gently toward the pointer: mouse and trackpad only, not with reduced motion
if (matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelectorAll<HTMLElement>('.proj.mix, .ac-card.mix, .mate.mix').forEach(card => {
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      card.style.transform = `perspective(1000px) rotateY(${(x * 8).toFixed(2)}deg) rotateX(${(-y * 6).toFixed(2)}deg)`;
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });
}
