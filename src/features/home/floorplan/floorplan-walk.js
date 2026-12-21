// "Look around": the floor plan scene full-screen, walked at eye height. Opens from the button at the end of the tour.
// Drag to turn, WASD / arrow keys to walk, tap the floor to walk there; walls and big furniture stop you.
// A <dialog> gives focus trapping and Esc; the back gesture closes it too, and the page comes back where it was.
import * as THREE from 'three';
import { pixelRatio } from '../../../shared/scripts/device.js';
import { solidBoxes, slide, nearestFree } from './floorplan-logic.js';

const EYE = 1.6, SPEED = 2.2, TURN = .004, PITCH = 1.2, TAP = 6;
const CSS = `
.fp-walk{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:var(--bg,#F7F1E6)}
.fp-walk::backdrop{background:#0006}
.fp-walk canvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab}
.fp-walk canvas:active{cursor:grabbing}
.fp-walk button{position:absolute;top:16px;right:16px;width:48px;height:48px;border-radius:50%;border:0;background:var(--ink,#2B1F14);color:var(--bg,#F7F1E6);font:22px/1 system-ui,sans-serif;cursor:pointer}
.fp-walk p{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);margin:0;padding:10px 16px;border-radius:999px;background:#fffe;color:#2B1F14;font:14px/1.3 system-ui,sans-serif;text-align:center;max-width:calc(100% - 32px);pointer-events:none;animation:fp-walk-fade .6s 4s forwards}
@keyframes fp-walk-fade{to{opacity:0}}
@media (prefers-reduced-motion:reduce){.fp-walk p{animation:none}}`;

/**
 * Opens the walk over the story scene. `from` is the camera the visitor was looking through: the walk starts on the
 * floor below it, facing the same way. Resolves when the overlay closes.
 */
export function openWalk(sc, { from, close = 'Close', help = '' }) {
  if (!document.getElementById('fp-walk-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'fp-walk-css', textContent: CSS }));
  const dlg = document.createElement('dialog');
  dlg.className = 'fp-walk';
  const canvas = document.createElement('canvas'), x = document.createElement('button'), tip = document.createElement('p');
  x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', close); tip.textContent = help;
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', help);
  dlg.append(canvas, x, tip); document.body.append(dlg);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(pixelRatio());
  renderer.outputColorSpace = sc.renderer.outputColorSpace;
  renderer.toneMapping = sc.renderer.toneMapping; renderer.toneMappingExposure = sc.renderer.toneMappingExposure;
  renderer.setClearColor(new THREE.Color(getComputedStyle(document.body).backgroundColor), 1);
  const cam = new THREE.PerspectiveCamera(62, 1, .05, 200);

  // plan metres <-> scene: the scene is the plan shifted by 5.5 m on x and z
  const boxes = solidBoxes(sc.plan);
  const dir = from.getWorldDirection(new THREE.Vector3());
  let yaw = Math.atan2(-dir.x, -dir.z), pitch = 0;
  const start = nearestFree(from.position.x + 5.5, from.position.z + 5.5, boxes);
  let px = start.x, pz = start.z, dest = null;

  const keys = new Set(), down = { id: null, x: 0, y: 0, moved: 0 };
  const onKey = e => {
    const k = e.key.toLowerCase();
    if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) return;
    e.preventDefault(); if (e.type === 'keydown') keys.add(k); else keys.delete(k);
  };
  canvas.addEventListener('pointerdown', e => { Object.assign(down, { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (down.id !== e.pointerId) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    down.moved += Math.abs(dx) + Math.abs(dy); down.x = e.clientX; down.y = e.clientY;
    yaw -= dx * TURN; pitch = Math.max(-PITCH, Math.min(PITCH, pitch - dy * TURN)); dest = null;
  });
  canvas.addEventListener('pointerup', e => {
    if (down.id === e.pointerId && down.moved < TAP) {
      const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
      if (hit) dest = { x: hit.x + 5.5, z: hit.z + 5.5 };
    }
    down.id = null;
  });

  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(fit); ro.observe(canvas);

  let last = performance.now(), raf = 0;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const has = k => keys.has(k) ? 1 : 0;
    const f = has('w') + has('arrowup') - has('s') - has('arrowdown'), s = has('d') + has('arrowright') - has('a') - has('arrowleft');
    let mx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) * SPEED * dt, mz = (-Math.cos(yaw) * f - Math.sin(yaw) * s) * SPEED * dt;
    if (f || s) dest = null;
    else if (dest) {
      const dx = dest.x - px, dz = dest.z - pz, d = Math.hypot(dx, dz);
      if (d < .08) dest = null; else { const k = Math.min(d, SPEED * dt) / d; mx = dx * k; mz = dz * k; }
    }
    if (mx || mz) {
      const p = slide(px, pz, mx, mz, boxes);
      if (dest && Math.hypot(p.x - px, p.z - pz) < 1e-4) dest = null;   // walked into something: stop there
      px = Math.max(-3, Math.min(14, p.x)); pz = Math.max(-3, Math.min(14, p.z));
    }
    cam.position.set(px - 5.5, EYE, pz - 5.5); cam.rotation.set(pitch, yaw, 0, 'YXZ');
    renderer.render(sc.scene, cam);
    raf = requestAnimationFrame(frame);
  }

  return new Promise(resolve => {
    const y = scrollY, root = document.documentElement, overflow = root.style.overflow;
    const onPop = () => { if (dlg.open) dlg.close(); };
    dlg.addEventListener('close', () => {
      cancelAnimationFrame(raf); ro.disconnect();
      removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); removeEventListener('popstate', onPop);
      renderer.dispose(); dlg.remove(); root.style.overflow = overflow;
      if (history.state?.fpWalk) history.back();     // closed with the ✕ or Esc: drop the entry we pushed
      // after the history step and its scroll restoration, so the caller's focus() is the last word
      setTimeout(() => { scrollTo(0, y); resolve(); }, 50);
    }, { once: true });
    x.addEventListener('click', () => dlg.close());
    addEventListener('keydown', onKey); addEventListener('keyup', onKey); addEventListener('popstate', onPop);
    history.pushState({ fpWalk: 1 }, '');
    root.style.overflow = 'hidden';
    dlg.showModal(); x.focus(); fit();
    raf = requestAnimationFrame(frame);
  });
}
