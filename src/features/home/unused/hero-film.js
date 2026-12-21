// The home hero film (3d-studio/villa -> public/video/hero-villa*.mp4): autoplays muted, plays once and holds on the open
// doors; the welcome text is cued by the video's own clock (src/features/home/unused/hero-film.json), pauses off-screen, unmutes only
// on a tap. If the video can't play (blocked autoplay, a 404, a stall), the poster stays and the welcome shows.

/** What the hero shows at time t (seconds). Pure: replaying or seeking always gives the right state. */
export function cueState(t, cues) {
  const ok = Number.isFinite(t);
  return { doorOpen: ok && t >= cues.door_open, welcome: ok && t >= cues.welcome, ended: ok && t >= cues.end };
}

export function startHeroFilm(root, cues) {
  const video = root.querySelector('video');
  const sound = root.querySelector('[data-sound]');
  const replay = root.querySelector('[data-replay]');
  const set = s => { root.dataset.welcome = s.welcome; root.dataset.ended = s.ended; };
  const fallback = () => { root.dataset.fallback = 'true'; set({ welcome: true, ended: true }); };
  if (!video) { set({ welcome: true, ended: true }); return; }

  video.addEventListener('timeupdate', () => set(cueState(video.currentTime, cues)));
  video.addEventListener('ended', () => set(cueState(cues.end, cues)));
  video.addEventListener('error', fallback, true);           // capture: <source> errors don't bubble
  video.addEventListener('stalled', () => { if (video.currentTime === 0) fallback(); });
  video.addEventListener('playing', () => { delete root.dataset.fallback; });   // a stall at the start that recovers is not a failure
  // every source may already have failed before this ran (a 404 on a fast connection): play() would then wait forever
  if (video.networkState === 3 /* NETWORK_NO_SOURCE */) { fallback(); return; }
  const play = () => video.play().catch(fallback);

  // play only while the hero is on screen
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { if (!video.ended && root.dataset.fallback !== 'true') play(); } else video.pause();
  }, { threshold: .25 }).observe(root);

  sound?.addEventListener('click', () => {
    video.muted = !video.muted;
    sound.setAttribute('aria-pressed', String(!video.muted));
    if (!video.muted && video.paused && !video.ended) play();
  });
  replay?.addEventListener('click', () => {
    delete root.dataset.fallback;
    video.currentTime = 0; set(cueState(0, cues)); play();
  });
}
