// Home page 3D scenes (Three.js), loaded only after the page is up and only on devices that can afford it
// (see src/pages/[...locale]/index.astro). Moved here unchanged in behaviour from the old inline script in index.html.
//  - hero:  the Blender model (models/house.py -> public/models/house.glb) is built while a car drives home, the
//           camera closes in on the front door as it opens, the rooms light up, then it pulls back to the street
//  - story: a procedural house that build-story.js builds step by step as the visitor scrolls
// Textures are the trimmed WebP copies made by scripts/optimize-3d-assets.mjs.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Sky } from 'three/addons/objects/Sky.js';

const TEX = '/models/textures';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rootEl = document.documentElement, darkMQ = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => rootEl.dataset.theme ? rootEl.dataset.theme === 'dark' : darkMQ.matches;
const clamp01 = t => Math.min(1, Math.max(0, t));
const ease = t => 1 - Math.pow(1 - clamp01(t), 3);
const easeIO = t => { t = clamp01(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const unit = new THREE.BoxGeometry(1, 1, 1);
const edgeGeo = new THREE.EdgesGeometry(unit);
const TAN13 = Math.tan(THREE.MathUtils.degToRad(13));

function makeHouse(canvas, frame) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch { canvas.remove(); return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 300);

  const M = (color, roughness = .88, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, envMapIntensity: .35, ...extra });
  // photo-scanned CC0 maps from Poly Haven (models/tex); tile = metres per texture repeat, see b().
  // The scans are darker and muddier than this house's palette, so each diffuse is recoloured to the old flat colour:
  // greyed by sat, then scaled so its average lands on that colour. Grain stays, palette stays.
  const tl = new THREE.TextureLoader(), aniso = renderer.capabilities.getMaxAnisotropy();
  const wrap = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; };
  const S_ = (hex, sat, roughness, name, tile) => {
    const c = document.createElement('canvas'), img = new Image();
    img.onload = () => {
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const id = g.getImageData(0, 0, c.width, c.height), d = id.data, tgt = [hex >> 16, hex >> 8 & 255, hex & 255];   // sRGB, like the canvas
      let mean = 0;
      for (let i = 0; i < d.length; i += 4) mean += .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2];
      mean /= d.length / 4;
      for (let i = 0; i < d.length; i += 4) {
        const l = .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2];
        for (let k = 0; k < 3; k++) d[i + k] = (l + (d[i + k] - l) * sat) / mean * tgt[k];
      }
      g.putImageData(id, 0, 0);
      // map attached only now: three allocates the texture at its first size and won't grow it
      m.map = wrap(new THREE.CanvasTexture(c)); m.map.colorSpace = THREE.SRGBColorSpace;
      m.color.set(0xFFFFFF); m.needsUpdate = true; render();
    };
    img.src = `${TEX}/${name}_diffuse.webp`;
    const ld = k => wrap(tl.load(`${TEX}/${name}_${k}.webp`, () => render()));
    const m = M(hex, roughness, { normalMap: ld('nor_gl'), roughnessMap: ld('rough') });   // flat old colour until the scan is in
    m.userData.tile = tile; return m;
  };
  const plaster = S_(0xF3EEE8, .25, 1, 'white_plaster_rough_01', 2.5), inner = M(0xE9CBA4, .95),
        wood = S_(0xC98A4E, .8, .9, 'fine_grained_wood', 1.4), woodD = S_(0xA06C3A, .8, .9, 'dark_wood', 1.4),
        fabric = M(0xF1EAE0, 1), cushion = M(0xE0CDB6, 1), dark = M(0x3A3430, .45), leaf = M(0x5A6A48, .9, { flatShading: true }),
        trunk = M(0x6B4F38), stone = S_(0xEAE4DC, .3, .95, 'stacked_stone_wall', 2), art = M(0xF7F0E4, .9),
        glow = M(0xFFF3E0, 1, { emissive: 0xFFC27A, emissiveIntensity: 2.4 });

  const root = new THREE.Group(); scene.add(root);
  const G = {};
  const grp = name => { const g = new THREE.Group(); root.add(g); G[name] = g; return g; };
  const shells = [], lights = [];
  // box from corner (x0,y0,z0) to (x1,y1,z1); wire=true also draws it in the blueprint
  // textured boxes get their own copy of the unit box with UVs in metres, so the scans tile instead of stretching
  // (BoxGeometry faces, 4 verts each: +x -x +y -y +z -z)
  const uvBox = (sx, sy, sz, k) => {
    const g = unit.clone(), uv = g.attributes.uv, d = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
    for (let i = 0; i < uv.count; i++) { const [u, v] = d[i >> 2]; uv.setXY(i, uv.getX(i) * u / k, uv.getY(i) * v / k); }
    return g;
  };
  const b = (g, mat, x0, y0, z0, x1, y1, z1, wire) => {
    const m = new THREE.Mesh(mat.userData.tile ? uvBox(x1 - x0, y1 - y0, z1 - z0, mat.userData.tile) : unit, mat);
    m.scale.set(x1 - x0, y1 - y0, z1 - z0);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = m.receiveShadow = true;
    g.add(m); if (wire) shells.push(m); return m;
  };

  function room(sh, x0, x1, y0, y1, z0, z1, { left = true, right = 'wall', light = 18 } = {}) {
    const t = .32, f = z1 + .4;
    b(sh, plaster, x0 - t, y0 - .3, z0 - t, x1 + t, y0, f, 1);
    b(sh, wood, x0, y0, z0, x1, y0 + .04, z1);
    b(sh, plaster, x0 - t, y1, z0 - t, x1 + t, y1 + .36, f, 1);
    b(sh, plaster, x0 - t, y0, z0 - t, x1 + t, y1, z0, 1);
    b(sh, inner, x0, y0 + .04, z0, x1, y1, z0 + .03);
    if (left) { b(sh, plaster, x0 - t, y0, z0, x0, y1, f, 1); b(sh, inner, x0, y0 + .04, z0, x0 + .03, y1, z1); }
    if (right === 'wall') { b(sh, plaster, x1, y0, z0, x1 + t, y1, f, 1); b(sh, inner, x1 - .03, y0 + .04, z0, x1, y1, z1); }
    if (right === 'slats') for (let z = z0 + .1; z < f - .1; z += .34) b(sh, wood, x1 + .04, y0, z, x1 + .14, y1, z + .14);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    b(sh, glow, cx - .9, y1 - .03, cz - .25, cx + .9, y1, cz + .25);
    const L = new THREE.PointLight(0xFFAA55, light * 2.4, 14, 2);
    L.position.set(cx, y1 - .6, cz + .6); L.userData.base = L.intensity; sh.add(L); lights.push(L);
  }

  // site: two-tier plinth, steps, garden lights
  const site = grp('site');
  b(site, stone, -12, -1.1, -7, 12, -.55, 9);
  b(site, plaster, -10, -.55, -6, 10.5, 0, 5.6);
  b(site, plaster, -2.6, -.55, 5.6, 1.6, -.18, 6.2);
  b(site, plaster, -2.6, -.55, 6.2, 1.6, -.36, 6.8);
  for (const x of [-8.6, -5.6, 3.6, 6.6, 9.4]) { b(site, plaster, x - .09, 0, 5.15, x + .09, .55, 5.33); b(site, glow, x - .1, .55, 5.14, x + .1, .62, 5.34); }

  // left ground room: kitchen and dining
  room(grp('a0s'), -7.2, -1, 0, 3.2, -4, 2, { light: 22 });
  const a0 = grp('a0f');
  b(a0, M(0xE8DCCB), -7.1, 0, -3.97, -3.4, .9, -3.35);
  b(a0, wood, -7.1, .9, -3.97, -3.4, .96, -3.3);
  b(a0, M(0xE8DCCB), -7.1, 1.9, -3.97, -3.4, 2.6, -3.62);
  b(a0, dark, -5.1, 1.0, -3.95, -4.3, 1.55, -3.9);
  b(a0, wood, -4.8, .76, -1.4, -2.1, .82, -.3);
  for (const [x, z] of [[-4.7, -1.3], [-2.2, -1.3], [-4.7, -.4], [-2.2, -.4]]) b(a0, woodD, x - .04, 0, z - .04, x + .04, .76, z + .04);
  for (const x of [-4.3, -3.45, -2.6]) for (const s of [-1, 1]) {
    const z = -.85 + s * .95;
    b(a0, fabric, x - .22, .44, z - .22, x + .22, .5, z + .22);
    b(a0, fabric, x - .22, .5, z + s * .18, x + .22, 1.05, z + s * .22);
    b(a0, woodD, x - .03, 0, z - .03, x + .03, .44, z + .03);
  }
  for (const x of [-4, -2.9]) { const s = new THREE.Mesh(new THREE.SphereGeometry(.16, 20, 12), glow); s.position.set(x, 2.3, -.85); a0.add(s); b(a0, dark, x - .01, 2.45, -.86, x + .01, 3.2, -.84); }

  // left upper room: study, slatted side
  room(grp('a1s'), -6.6, -.4, 3.56, 6.6, -4, 2, { right: 'slats', light: 18 });
  const a1 = grp('a1f'), y = 3.6;
  b(a1, wood, -5.6, y + .74, -3.7, -3.0, y + .8, -2.7);
  for (const x of [-5.5, -3.1]) b(a1, woodD, x - .04, y, -3.65, x + .04, y + .74, -2.75);
  b(a1, dark, -4.7, y + .82, -3.55, -3.9, y + 1.32, -3.5);
  b(a1, fabric, -4.6, y + .45, -2.3, -4.0, y + .52, -1.7);
  b(a1, fabric, -4.6, y + .52, -1.75, -4.0, y + 1.2, -1.68);
  b(a1, woodD, -2.5, y + 1.0, -3.99, -1.0, y + 2.2, -3.95);
  b(a1, art, -2.4, y + 1.1, -3.95, -1.1, y + 2.1, -3.93);
  b(a1, wood, -6.55, y + 1.5, -3.95, -5.9, y + 1.56, -2.3);
  b(a1, M(0xE6D8C6), -6.5, y, -1.2, -5.8, y + .45, .2);

  // right room: bedroom with slatted screen
  const bS = grp('bs');
  room(bS, -.4, 6.6, 0, 3.0, -2.6, 3.8, { left: false, light: 24 });
  for (let x = -.3; x < 2.2; x += .34) b(bS, wood, x, 0, 4.0, x + .14, 3.0, 4.12);
  const bF = grp('bf');
  b(bF, woodD, 2.6, 0, -2.58, 5.6, 1.25, -2.4);
  b(bF, fabric, 2.7, 0, -2.4, 5.5, .5, -.2);
  b(bF, cushion, 2.7, .5, -1.5, 5.5, .6, -.2);
  b(bF, art, 2.95, .5, -2.3, 3.95, .7, -1.8); b(bF, art, 4.25, .5, -2.3, 5.25, .7, -1.8);
  for (const x of [2.0, 5.85]) {
    b(bF, wood, x - .3, 0, -2.5, x + .3, .55, -1.95);
    const l = new THREE.Mesh(new THREE.SphereGeometry(.17, 20, 12), glow); l.position.set(x, .78, -2.22); bF.add(l);
  }
  b(bF, M(0xE7DACA, 1), 2.4, .04, .2, 5.8, .06, 2.2);

  // roof terrace
  const ter = grp('ter'), ty = 3.36;
  b(ter, plaster, 2.2, ty, 4.0, 6.92, ty + .6, 4.2, 1);
  b(ter, plaster, 6.72, ty, -2.92, 6.92, ty + .6, 4.2, 1);
  for (const x of [3.4, 5.0]) {
    b(ter, wood, x - .35, ty, -.6, x + .35, ty + .28, 1.4);
    const back = b(ter, fabric, x - .33, ty + .28, -.9, x + .33, ty + .36, .1);
    back.rotation.x = -.55; back.position.y += .35; back.position.z -= .3;
    b(ter, fabric, x - .33, ty + .28, .1, x + .33, ty + .36, 1.4);
  }
  const tbl = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .06, 32), wood); tbl.position.set(1.0, ty + .74, 0); tbl.castShadow = true; ter.add(tbl);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .74, 12), woodD); leg.position.set(1.0, ty + .37, 0); leg.castShadow = true; ter.add(leg);
  for (const z of [-.8, .8]) b(ter, fabric, .75, ty + .42, z - .25, 1.25, ty + .48, z + .25);

  // trees: each its own group so it can grow from its base
  const trees = [];
  const tree = (x, yb, z, s) => {
    const t = new THREE.Group(); t.position.set(x, yb, z); root.add(t); trees.push(t);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(.08 * s, .12 * s, .9 * s, 8), trunk);
    tr.position.y = .45 * s; tr.castShadow = true; t.add(tr);
    [[1.25, 1.7, 1.2], [1.0, 1.5, 2.0], [.72, 1.3, 2.75], [.42, 1.0, 3.4]].forEach(([r, h, yy]) => {
      const c = new THREE.Mesh(new THREE.ConeGeometry(r * s, h * s, 9), leaf);
      c.position.y = yy * s; c.castShadow = c.receiveShadow = true; t.add(c);
    });
  };
  tree(-8.8, 0, 1.6, .95); tree(9.0, 0, -.8, 1.05); tree(3.2, -.55, 7.6, .6); tree(-9.2, 0, -4.4, .8);

  // blueprint: the outline of every wall and slab, drawn before anything is built
  const cDesign = new THREE.Color(0xA5631A), cApproved = new THREE.Color(0x6F8F5E);
  const cOn = inner.color.clone(), cOff = new THREE.Color(0xDAD3C9);
  const wireMat = new THREE.LineBasicMaterial({ color: cDesign.clone(), transparent: true, opacity: 0, depthWrite: false });
  const wire = grp('wire');
  shells.forEach(m => { const l = new THREE.LineSegments(edgeGeo, wireMat); l.position.copy(m.position); l.scale.copy(m.scale); l.rotation.copy(m.rotation); wire.add(l); });

  // light
  const hemi = new THREE.HemisphereLight(0xFFFFFF, 0xD8C6B0, .55); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xFFF0DC, 3.2);
  sun.position.set(-12, 22, 14); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: .12 }));
  catcher.rotation.x = -Math.PI / 2; catcher.position.y = -1.1; catcher.receiveShadow = true; scene.add(catcher);

  // build progress s: story step i owns s in [i, i+1], so the model only does that step's work
  // 0-1 site · 1-2 blueprint · 2-3 approved · 3-4 finance (approved plan holds) · 4-5 every floor, terrace, furniture · 5-6 lights on
  let S = 6;
  function setBuild(s) {
    S = s;
    const w = (a, c) => ease((s - a) / (c - a));
    const drop = (g, a, c) => { const k = w(a, c); g.position.y = (1 - k) * 3.5; g.visible = k > .001; };
    const k0 = w(0, .6); site.position.y = (1 - k0) * -1.6; site.visible = k0 > .001;
    trees.forEach((t, i) => { const k = w(.2 + i * .1, .7 + i * .1); t.scale.setScalar(Math.max(k, 1e-4)); t.visible = k > .001; });
    wireMat.opacity = .9 * w(1, 1.6) * (1 - w(4.4, 4.95));
    wire.visible = wireMat.opacity > .01;
    wireMat.color.copy(cDesign).lerp(cApproved, w(2.1, 2.7));
    drop(G.a0s, 4.0, 4.3); drop(G.bs, 4.1, 4.4); drop(G.a1s, 4.3, 4.6); drop(G.ter, 4.45, 4.75);
    drop(G.a0f, 4.6, 4.85); drop(G.bf, 4.65, 4.9); drop(G.a1f, 4.7, 4.95);
    const L = w(5.05, 5.7);
    inner.color.lerpColors(cOff, cOn, L);   // rooms read neutral until the lights come on
    lights.forEach(l => { l.intensity = l.userData.base * L; });
    glow.emissiveIntensity = .05 + 2.35 * L;
  }

  // camera: hero sits centre-left; the story orbits from the side to the front as the home is built
  const target = new THREE.Vector3(.4, 2.4, .5), dir = new THREE.Vector3();
  function place() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    // story on desktop: the card deck covers the right of the frame, so fit the home in what's left and slide it over
    const zone = frame === 'story' && innerWidth > 900 ? Math.min(w * .42, 500) : 0;
    const aspect = (w - zone) / h, k = frame === 'story' ? easeIO(S / 6) : 1;
    const th = 1.05 + (.4636 - 1.05) * k, el = .52 + (.322 - .52) * k;
    dir.set(Math.sin(th), el, Math.cos(th)).normalize();
    const dist = frame === 'hero'
      ? Math.max(w > 1080 ? 45 : 30, 11.5 / (TAN13 * aspect))
      : Math.max(36, 12.6 / (TAN13 * aspect)) * (1.1 - .1 * k);
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    if (frame === 'hero' && w > 1080) camera.setViewOffset(w, h, w * .015, -h * .085, w, h);
    else if (zone) camera.setViewOffset(w, h, zone / 2, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    place();
  }
  const render = () => renderer.render(scene, camera);

  // dark theme: a lit model at dusk
  function applyTheme() {
    const d = isDark();
    renderer.toneMappingExposure = d ? .7 : .92;
    hemi.intensity = d ? .3 : .55;
    sun.intensity = d ? 2.2 : 3.2;
    catcher.material.opacity = d ? .35 : .12;
    render();
  }
  addEventListener('themechange', applyTheme);
  darkMQ.addEventListener('change', applyTheme);

  fit(); applyTheme();
  return { root, setBuild, place, fit, render, canvas };
}

// ---------- hero: the Blender model (models/house.py -> models/house.glb) is built while a car drives home, the camera
// closes in on the front door as it opens, the rooms light up, then it pulls back to the street scene and the headline
const easeBack = t => { t = clamp01(t); const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
// Cut the triangles that sit inside an axis-aligned box out of a mesh (the front door is baked into the ground-floor mesh).
function cut(mesh, [x0, y0, z0, x1, y1, z1]) {
  const g = mesh.geometry, p = g.attributes.position, idx = g.index.array, keep = [];
  const inside = i => { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); return x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1; };
  for (let i = 0; i < idx.length; i += 3) if (!(inside(idx[i]) && inside(idx[i + 1]) && inside(idx[i + 2]))) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  g.setIndex(keep);
}

function modelHero(canvas, gltf, carGltf, panel) {
  const hash = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
  const big = innerWidth > 900;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const pr = Math.min(Math.max(devicePixelRatio, big ? 1.5 : 1), 2);
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .6;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, .5, 400);
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const uTime = { value: 0 };

  let composer = null;
  if (big) {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    const ao = new GTAOPass(scene, camera, 1, 1);
    ao.updateGtaoMaterial({ radius: .7, distanceExponent: 1.5, thickness: 2, scale: 1.25, samples: 16 });
    composer.addPass(ao);
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), .35, .55, 1));   // only HDR highlights (lamps, lit windows) glow
    composer.addPass(new OutputPass());
  }

  const sway = (m, body, canopy) => {
    m.onBeforeCompile = s => {
      s.uniforms.uTime = uTime;
      s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + body);
      if (canopy) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
  };
  function tint(geo, spread, cell) {
    const p = geo.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = Math.floor(p.getX(i) * cell), y = Math.floor(p.getY(i) * cell), z = Math.floor(p.getZ(i) * cell);
      const k = 1 - spread + hash(x, y, z) * spread * 2, yel = hash(z, x, y) * .14;
      col.set([k * (1 + yel), k, k * (1 - yel * 1.6)], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  function leafTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    for (let i = 0; i < 320; i++) {
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * 205, r = 10 + Math.random() * 16;
      const hue = 78 + Math.random() * 28, sat = 22 + Math.random() * 22, lit = 13 + Math.random() * 22;
      g.save(); g.translate(256 + Math.cos(a) * d, 256 + Math.sin(a) * d); g.rotate(Math.random() * 6.28);
      g.fillStyle = `hsl(${hue} ${sat}% ${lit}%)`; g.beginPath(); g.ellipse(0, 0, r, r * .45, 0, 0, 6.28); g.fill();
      g.fillStyle = `hsl(${hue} ${sat + 8}% ${lit + 9}% / .55)`; g.beginPath(); g.ellipse(0, -r * .12, r * .9, r * .26, 0, Math.PI, 6.28); g.fill();
      g.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
    return t;
  }
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xC9DCE2, roughness: .03, metalness: 0, transparent: true, opacity: .18, envMapIntensity: 1.6, depthWrite: false });
  const foliage = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: .5, side: THREE.DoubleSide, roughness: .8, vertexColors: true });
  sway(foliage, 'transformed += vec3(sin(uTime * 2.1 + position.x * 2.3 + position.z * 1.7), 0., cos(uTime * 1.7 + position.y * 2.)) * .025;', true);

  const root = gltf.scene; scene.add(root);
  let lamp, carPaint, doorMat, metalMat;
  const mats = new Set();
  root.traverse(o => {
    if (!o.isMesh) return;
    const name = o.material.name;
    if (name === 'glass') { o.material = glass; o.renderOrder = 2; return; }
    if (name === 'foliage') { o.material = foliage; tint(o.geometry, .22, 2.2); }
    if (name === 'palm' || name === 'palm_dry') {
      tint(o.geometry, .18, 3);
      if (!o.material.userData.sway) {
        o.material.userData.sway = 1; o.material.vertexColors = true;
        sway(o.material, 'float hh = max(0., position.y - 4.); transformed.xz += vec2(sin(uTime * 1.2 + modelMatrix[3].x), cos(uTime * .9 + modelMatrix[3].z)) * .018 * hh * hh;', true);
      }
    }
    o.castShadow = o.receiveShadow = true;
    if (name === 'lamp') { lamp = o.material; o.castShadow = false; }
    if (name === 'carpaint' && !o.material.isMeshPhysicalMaterial) {
      o.material = carPaint ??= new THREE.MeshPhysicalMaterial({ name, color: 0x5A0407, metalness: .25, roughness: .42, clearcoat: .8, clearcoatRoughness: .08 });
      o.material.userData.envBoost = 1;
    }
    if (name === 'carglass') o.material.userData.envBoost = 3;
    if (name === 'alloy') o.material.userData.envBoost = 2;
    // front door leaf and its pull handle are baked into the ground floor; cut them out (three.js coords, see models/house.py)
    const inGround = o.parent?.name === 'ground';      // GLTFLoader strips the dots, so match parent + material
    if (inGround && name === 'wood_dark') { doorMat = o.material; cut(o, [2.06, .44, 3.43, 3.14, 2.89, 3.53]); }
    if (inGround && name === 'metal') { metalMat = o.material; cut(o, [2.9, 1.18, 3.5, 2.98, 2.12, 3.62]); }
    for (const k of ['map', 'normalMap', 'roughnessMap']) if (o.material[k]) o.material[k].anisotropy = aniso;
    mats.add(o.material);
  });
  mats.add(foliage);

  // ---- the new hinged door: pivot on the left jamb, swings into the house
  const door = new THREE.Group(); door.position.set(2.07, 0, 3.48);
  (root.getObjectByName('ground') || root).add(door);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.43, .08), doorMat); leaf.position.set(.53, .45 + 1.215, 0);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(.04, .9, .08), metalMat); handle.position.set(.87, .45 + 1.2, .08);
  leaf.castShadow = handle.castShadow = true;
  door.add(leaf, handle);
  const spill = new THREE.PointLight(0xFFB068, 0, 9, 2); spill.position.set(2.6, 1.7, 2.6); scene.add(spill);
  const porch = new THREE.PointLight(0xFFC488, 0, 6, 2); porch.position.set(2.6, 1.4, 4.6); scene.add(porch);

  // ---- lawn
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.3, .5, .1, .3, .5, .1, 0, 1, .32], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    const m = new THREE.MeshStandardMaterial({ roughness: .92, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      s.uniforms.uTime = uTime;
      s.vertexShader = 'uniform float uTime;\nvarying float vH;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float h = position.y; vH = h; vec3 ip = instanceMatrix[3].xyz;
        float gust = sin(uTime * .7 + ip.x * .12) * .5 + .5;
        transformed.x += sin(uTime * 2.2 + ip.x * .5 + ip.z * .3) * (.6 + gust) * h * h;
        transformed.z += cos(uTime * 1.6 + ip.z * .4) * .4 * h * h;`);
      s.fragmentShader = 'varying float vH;\n' + s.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb *= mix(.4, 1., smoothstep(0., .9, vH));\ndiffuseColor.rgb += vec3(.018, .02, .004) * smoothstep(.7, 1., vH);');
    };
    const vn = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), u = x - xi, v = z - zi, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      return (hash(xi, zi, 0) * (1 - su) + hash(xi + 1, zi, 0) * su) * (1 - sv) + (hash(xi, zi + 1, 0) * (1 - su) + hash(xi + 1, zi + 1, 0) * su) * sv; };
    const out = [[-6.75, 6.75, -5.25, 6.35], [.15, 7.75, 6.1, 9.9], [4.25, 7.75, 5.2, 6.4]];
    for (let k = 0; k < 5; k++) out.push([-1.05 - k * 1.1, -.35 - k * 1.1, 6.35 - k * .35, 7.05 - k * .35]);
    const count = big ? 280000 : 60000, wid = big ? .011 : .018, grass = new THREE.InstancedMesh(g, m, count);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(1, 0, 0);
    let n = 0;
    while (n < count) {
      const x = (Math.random() - .5) * 25.3, z = (Math.random() - .5) * 19.3;
      if (out.some(([a, b, cc, d]) => x > a && x < b && z > cc && z < d)) continue;
      const clump = vn(x * .9, z * .9), patch = vn(x * .25 + 40, z * .25), dry = Math.max(0, vn(x * .4 + 9, z * .4 + 3) - .62) * 2.6;
      // real lawns read as soft patches, not per-blade noise: little per-blade jitter, a few dead blades, no mowing stripes
      const hgt = (.05 + Math.random() * .08) * (.65 + clump * .8) * (1 - dry * .3);
      q.setFromAxisAngle(up, Math.random() * 6.28).multiply(q2.setFromAxisAngle(ax, (Math.random() - .5) * .9));
      M.compose(p.set(x, 0, z), q, s.set(wid * (.7 + Math.random() * .6), hgt, hgt));
      grass.setMatrixAt(n, M);
      if (Math.random() < .05 + dry * .2) c.setHSL(.1 + Math.random() * .04, .22 + Math.random() * .1, .2 + Math.random() * .08);
      else c.setHSL(.215 + patch * .04 - dry * .05 + Math.random() * .015, .3 + patch * .1 - dry * .06, .11 + patch * .05 + dry * .06 + Math.random() * .02);
      grass.setColorAt(n, c);
      n++;
    }
    grass.receiveShadow = true; grass.frustumCulled = false;
    (root.getObjectByName('site') || root).add(grass);
  }

  // ---- warm room lights at the markers exported from Blender
  const lights = [], seen = [];
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.name.startsWith('L_in')) return;
    const p = o.getWorldPosition(new THREE.Vector3());
    if (seen.some(q => q.distanceTo(p) < 1.6)) return;
    seen.push(p);
    const L = new THREE.PointLight(0xFFB068, 16, 7, 2); L.position.copy(p); L.userData.base = 16;
    scene.add(L); lights.push(L);
  });
  // rooms switch on one after another, starting at the entrance (as if someone just walked in)
  const entry = new THREE.Vector3(2.6, 1.8, 3.5);
  lights.forEach(l => { l.userData.delay = l.position.distanceTo(entry) * .13; });

  // ---- dusk
  const sun = new THREE.DirectionalLight(0xFF9A5C, 1.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(big ? 4096 : 2048, big ? 4096 : 2048);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 120 });
  sun.shadow.radius = 5; sun.shadow.blurSamples = 16; sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xDDE8FF, 0xB8A584, .12));
  // ---- the street around the plot: ground that fades into the night, a road with pavements, lamps, palms and passing cars.
  // Background and fog share one colour so the ground melts into it.
  // ponytail: on phones (no composer) fog is mixed after tone mapping, so the far edge can show a faint seam; tune there if it shows.
  scene.background = new THREE.Color('#2B231C');
  scene.fog = new THREE.Fog(scene.background, 75, 230);
  const env = new THREE.Group(); env.name = 'env'; root.add(env);
  const canvasTex = (w, h, draw, rx, ry) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = aniso;
    return t;
  };
  const speckle = (g, w, h, base, n, cols) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  };
  const flat = (w, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; env.add(m); return m; };
  // photo-scanned CC0 maps from Poly Haven (models/tex); repeat = tiles across the plane
  const scanTex = (name, rx, ry, color) => {
    const t = new THREE.TextureLoader().load(`${TEX}/${name}.webp`);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = aniso;
    return t;
  };
  // dry grass and earth: aerial scan, one tile 20 m, darkened to sit in the dusk
  flat(600, 600, new THREE.MeshStandardMaterial({ color: '#6E6E60', normalScale: new THREE.Vector2(.6, .6), map: scanTex('aerial_grass_rock_diffuse', 30, 30, true),
    normalMap: scanTex('aerial_grass_rock_nor_gl', 30, 30), roughnessMap: scanTex('aerial_grass_rock_rough', 30, 30) }), 0, -.03, 0);
  // road along the front of the plot; the texture is 20 m of road: pavements, kerbs, edge lines and a dashed centre line,
  // painted over a scanned asphalt (6 x 3 tiles of ~3.3 m) once it loads; speckle until then
  const asphalt = new Image();
  const roadDraw = (g, w, h) => {
    const u = h / 10, k = h / 256;   // k: line widths were drawn for a 256 px tall canvas
    if (asphalt.complete && asphalt.naturalWidth) for (let x = 0; x < w; x += w / 6) for (let y = 0; y < h; y += h / 3) g.drawImage(asphalt, x, y, w / 6, h / 3);
    else speckle(g, w, h, '#2A2927', 5000, ['#323130', '#232221', '#3A3836']);
    g.fillStyle = '#6E6961'; g.fillRect(0, 0, w, 1.3 * u); g.fillRect(0, 8.7 * u, w, 1.3 * u);
    g.fillStyle = '#8C867C'; g.fillRect(0, 1.3 * u - 3 * k, w, 3 * k); g.fillRect(0, 8.7 * u, w, 3 * k);
    g.fillStyle = 'rgba(230,224,212,.75)'; g.fillRect(0, 1.75 * u, w, 2 * k); g.fillRect(0, 8.25 * u - 2 * k, w, 2 * k);
    g.fillStyle = 'rgba(240,236,226,.85)'; for (let x = 0; x < w; x += w / 4) g.fillRect(x, 5 * u - 2 * k, w / 4 * .6, 4 * k);
  };
  const roadTex = canvasTex(2048, 1024, roadDraw, 30, 1);
  asphalt.onload = () => { roadDraw(roadTex.image.getContext('2d'), 2048, 1024); roadTex.needsUpdate = true; };
  asphalt.src = `${TEX}/clean_asphalt_diffuse.webp`;
  flat(600, 10, new THREE.MeshStandardMaterial({ map: roadTex,
    normalMap: scanTex('clean_asphalt_nor_gl', 180, 3), roughnessMap: scanTex('clean_asphalt_rough', 180, 3) }), 0, .01, 15.6);
  flat(7.6, 1.1, new THREE.MeshStandardMaterial({ color: '#77716A', roughness: .95 }), 3.95, .015, 10.1);   // driveway apron to the gate
  // street lamps on the plot-side pavement, kept clear of the house
  const poleM = new THREE.MeshStandardMaterial({ color: '#2F2D2A', roughness: .6, metalness: .4 });
  const headM = new THREE.MeshStandardMaterial({ color: '#FFE3B0', emissive: '#FFC27A', emissiveIntensity: 4 });
  for (const x of [-38, -19, 19, 38]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, 5.2, 10), poleM); pole.position.set(x, 2.6, 11); pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.08, .08, 1.6), poleM); arm.position.set(x, 5.15, 11.75);
    const head = new THREE.Mesh(new THREE.BoxGeometry(.3, .1, .55), headM); head.position.set(x, 5.08, 12.45);
    const L = new THREE.PointLight(0xFFC27A, 60, 16, 2); L.position.set(x, 4.8, 12.5);
    env.add(pole, arm, head, L);
  }
  // palms copied from the model, planted around the neighbourhood (outside the plot and off the road)
  const palms = root.children.filter(o => /^palm_/.test(o.name));
  [[-20, -4, 1.1], [-25, 7, .9], [21, -6, 1], [27, 5, 1.15], [-14, -15, .95], [10, -17, 1.05], [31, -15, .9], [-33, -12, 1], [-28, 23, 1], [24, 24, .95]]
    .forEach(([x, z, s], i) => { if (!palms.length) return; const p = palms[i % palms.length].clone(); p.name = 'env_palm'; p.position.set(x, 0, z); p.scale.setScalar(s); p.rotation.y = i * 1.7; env.add(p); });
  // ---- cars: the detailed model (front faces -z, like the house's own car) with its own paint per car
  const carSrc = root.getObjectByName('car');
  const carGlass = new THREE.MeshPhysicalMaterial({ color: 0x0E1114, metalness: .3, roughness: .04, transparent: true, opacity: .62 });
  carGlass.userData.envBoost = 3; mats.add(carGlass);
  const makeCar = color => {
    const c = carGltf.scene.clone(true);
    const paint = new THREE.MeshPhysicalMaterial({ color, metalness: .55, roughness: .32, clearcoat: 1, clearcoatRoughness: .04 });
    paint.userData.envBoost = 2.2; mats.add(paint);
    c.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      if (o.name === 'body' || o.material.name === 'Body_Color') o.material = paint;
      else if (o.name === 'glass') o.material = carGlass;
      else mats.add(o.material);
    });
    return c;
  };
  // the parked car: only its body is swapped; drive() below brings it home
  if (carGltf && carSrc) { carSrc.children.forEach(ch => { ch.visible = false; }); carSrc.add(makeCar(0x5A0407)); }

  // ---- the red car drives home during the build: along the near lane, a left turn in through the gate, then nose-in
  // on the driveway, stopping just before the front door opens. Path: straight -> quarter circle -> straight (three.js x/z).
  const D = { t0: .3, t1: 4.4, x0: -30, lane: 13.4, r: 3.5, cx: 2.5, cz: 9.9, park: 7.55 };   // cx + r = 6 = the parking spot's x
  const LA = D.cx - D.x0, LB = Math.PI / 2 * D.r, LT = LA + LB + (D.cz - D.park);
  const own = { wheels: [], steer: [], beam: new THREE.PointLight(0xFFF1D6, 0, 10, 2) };
  if (carSrc) {
    own.beam.position.set(0, .7, -3.2); carSrc.add(own.beam);
    own.wheels = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].map(n => carSrc.getObjectByName(n)).filter(Boolean);
    // front wheels sit in a pivot so they can steer about the vertical axis while spinning about their own
    own.steer = own.wheels.slice(0, 2).map(w => { const g = new THREE.Group(); g.position.copy(w.position); w.parent.add(g); g.add(w); w.position.set(0, 0, 0); return g; });
  }
  function drive(t) {
    if (!carSrc) return;
    const k = clamp01((t - D.t0) / (D.t1 - D.t0)), s = LT * (1 - (1 - k) * (1 - k));   // eases out: ~20 m/s on the road, stops gently
    let x, z, ry, steer = 0;
    if (s < LA) { x = D.x0 + s; z = D.lane; ry = -Math.PI / 2; }                                        // heading +x
    else if (s < LA + LB) { const f = (s - LA) / D.r; x = D.cx + D.r * Math.sin(f); z = D.cz + D.r * Math.cos(f); ry = -Math.PI / 2 + f; steer = .55 * Math.sin(f * 2); }
    else { x = D.cx + D.r; z = D.cz - (s - LA - LB); ry = 0; }                                         // heading -z, into the drive
    carSrc.position.set(x, 0, z); carSrc.rotation.y = ry;
    for (const w of own.wheels) w.rotation.x = -Math.PI / 2 - s / .358;
    for (const g of own.steer) g.rotation.y = steer;
    own.beam.intensity = 10 * (1 - ease((t - D.t1) / 1.2));                                            // headlights fade once parked
  }
  // two cars passing on the road, keeping left as in India; real wheel nodes spin as they roll
  const traffic = [];
  if (carSrc) [[13.4, 1, 0, 0xD9D4CA], [17.8, -1, 230, 0x1C2836]].forEach(([z, dir, off, col]) => {
    const c = carGltf ? makeCar(col) : carSrc.clone();
    c.name = 'env_car'; c.position.set(0, 0, z); c.rotation.y = -dir * Math.PI / 2;
    const beam = new THREE.PointLight(0xFFF1D6, 10, 10, 2); beam.position.set(0, .7, -3.2); c.add(beam);   // headlight pool ahead
    const wheels = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].map(n => c.getObjectByName(n)).filter(Boolean);
    env.add(c); traffic.push({ c, dir, off, wheels });
  });
  {
    const pmrem = new THREE.PMREMGenerator(renderer), sky = new Sky(), skyScene = new THREE.Scene();
    sky.scale.setScalar(300); skyScene.add(sky);
    const dirSun = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 14), THREE.MathUtils.degToRad(-55));
    const u = sky.material.uniforms;
    u.turbidity.value = 9; u.rayleigh.value = 2.6; u.mieCoefficient.value = .005; u.mieDirectionalG.value = .8; u.sunPosition.value.copy(dirSun);
    scene.environment = pmrem.fromScene(skyScene).texture;
    sun.position.copy(dirSun).multiplyScalar(45);
    mats.forEach(m => { m.envMapIntensity = .5 * (m.userData.envBoost || 1); });
  }

  // ---- build order, then the door opens and the camera eases in toward it
  const get = n => root.getObjectByName(n);
  const parts = [['site', 0, 'rise'], ['ground', .75, 'drop'], ['upper', 1.15, 'drop'], ['roof', 1.5, 'drop'], ['int_ground', 1.95, 'grow'], ['int_upper', 2.15, 'grow']]
    .map(([n, at, how]) => ({ o: get(n), at, how })).filter(p => p.o);
  root.children.filter(o => /^(palm|tree)_/.test(o.name)).forEach((o, i) => parts.push({ o, at: .45 + i * .14, how: 'tree' }));
  parts.forEach(p => { p.y = p.o.position.y; });
  const lampBase = lamp ? lamp.emissiveIntensity : 1;
  // timeline (seconds): build while the camera slowly closes in on the door -> door opens in close-up
  // -> rooms light up from the entrance -> camera pulls back to the hero framing and the text comes in
  const DOOR = 4.6, T1 = DOOR + 1.3, T2 = DOOR + 3.2, T3 = T2 + 2.6;
  const W = { ang: 1.05, el: .66, d: 1.3, a: 0 }, C = { ang: .2, el: .17, d: .27, a: 1 }, F = { ang: .52, el: .38, d: 1, a: 0 };
  const cs = { ...W };
  const mix = (A, B, s) => { for (const k in A) cs[k] = A[k] + (B[k] - A[k]) * s; };
  // a light that catches: two quick flickers, then settles to full
  const flick = k => k <= 0 ? 0 : k < .28 ? (Math.sin(k * 70) > .2 ? .7 : .08) : ease((k - .28) / .35);
  function tick(t) {
    uTime.value = t;
    drive(t);
    for (const { c, dir, off, wheels } of traffic) {
      c.position.x = dir * (((t * 11 + off) % 460 + 460) % 460 - 230);
      for (const w of wheels) w.rotation.x = -Math.PI / 2 - t * 11 / .358;     // rolling at 11 m/s on .358 m wheels; forward is -z
    }
    for (const p of parts) {
      const k = (t - p.at) / (p.how === 'tree' || p.how === 'grow' ? .8 : .85);
      if (p.how === 'rise') p.o.position.y = p.y - (1 - ease(k)) * 2;
      if (p.how === 'drop') p.o.position.y = p.y + (1 - ease(k)) * 5;
      if (p.how === 'grow') p.o.scale.y = Math.max(1e-3, easeBack(k));
      if (p.how === 'tree') p.o.scale.setScalar(Math.max(1e-3, easeBack(k)));
      p.o.visible = k > 0;
    }
    const d = easeIO((t - DOOR) / 1.8);
    door.rotation.y = d * 1.4;
    spill.intensity = 40 * d;
    porch.intensity = 14 * flick(t - DOOR + .5);                 // porch light catches just before the door moves
    const on = DOOR + .9;
    lights.forEach(l => { l.intensity = l.userData.base * 1.8 * flick(t - on - l.userData.delay); });
    if (lamp) lamp.emissiveIntensity = lampBase * (.08 + .92 * flick(t - on - .9)) * 1.4;
    if (t < T1) mix(W, C, easeIO(t / T1)); else if (t < T2) mix(C, C, 0); else mix(C, F, easeIO((t - T2) / (T3 - T2)));
    place();
  }

  const target = new THREE.Vector3(.4, 2.4, 0), doorAt = new THREE.Vector3(2.6, 1.8, 3.5), aim = new THREE.Vector3(), dir = new THREE.Vector3();
  // framing: k scales the distance, oy nudges the house down the screen so the headline line clears the roof
  const f = { k: 1.12, oy: -.08 };
  let dist = 30, w = 1, h = 1, oy = f.oy;
  function fit() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
    const aspect = w / h, tan = Math.tan(THREE.MathUtils.degToRad(13));
    camera.aspect = aspect;
    dist = Math.max(50, (aspect < 1 ? 12.5 : 19) / (tan * aspect)) * f.k;   // phones: the plot just fills the width
    oy = aspect < 1 ? .04 : f.oy;
    scene.fog.near = dist * 1.35; scene.fog.far = dist * 4.2;      // phones sit further back; keep the house out of the fog
    place();
  }
  function place() {
    aim.lerpVectors(target, doorAt, cs.a);
    dir.set(Math.sin(cs.ang), cs.el, Math.cos(cs.ang)).normalize();
    // the close-up uses its own distance so the door fills the same share of the screen at every size
    const d = THREE.MathUtils.lerp(dist * cs.d, 50 * cs.d, cs.a);
    camera.position.copy(aim).addScaledVector(dir, d);
    camera.lookAt(aim);
    camera.setViewOffset(w, h, 0, h * oy * (1 - cs.a), w, h);
    camera.updateProjectionMatrix();
  }
  fit();
  return { root, canvas, camera, fit, tick, render: () => composer ? composer.render() : renderer.render(scene, camera) };
}


// the old procedural house, used when the model file can't load (for example the page opened straight from disk)
function proceduralHero(canvas, panel) {
  const h = makeHouse(canvas, 'hero');
  if (!h) return null;
  h.setBuild(.6);
  return { ...h, tick: t => {
    if (t < 4.2) h.setBuild(.6 + 5.4 * easeIO((t - .2) / 3.6));
  } };
}

function runHero(h, panel) {
  const t0 = performance.now();
  let sw = 0, running = false;
  addEventListener('pointermove', e => { sw = (e.clientX / innerWidth - .5) * .16; }, { passive: true });
  // callouts pinned to points on the model (model space): a marker on the point, an elbow line out by data-o (px),
  // then the label in clear space; re-projected every frame because the house sways
  const NS = 'http://www.w3.org/2000/svg', svg = panel.querySelector('.leaders');
  const mk = (tag, cls) => { const e = document.createElementNS(NS, tag); if (cls) e.setAttribute('class', cls); svg.appendChild(e); return e; };
  const pins = h.camera ? [...panel.querySelectorAll('.pin')].map(pin => {
    const [ox, oy] = pin.dataset.o.split(',').map(Number);
    return { pin, ox, oy, p: new THREE.Vector3(...pin.dataset.p.split(',').map(Number)), line: mk('path'), ring: mk('rect', 'ring'), dot: mk('rect', 'dot') };
  }) : [];
  panel.classList.toggle('pinned', pins.length > 0);
  const v = new THREE.Vector3();
  function placePins() {
    if (!pins.length) return;
    h.root.updateMatrixWorld();
    const w = h.canvas.clientWidth, hh = h.canvas.clientHeight;
    for (const { pin, ox, oy, p, line, ring, dot } of pins) {
      h.root.localToWorld(v.copy(p)).project(h.camera);
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * hh, ex = x + ox, ey = y + oy, hx = ex + Math.sign(ox) * 22;
      line.setAttribute('d', `M${x} ${y}L${ex} ${ey}L${hx} ${ey}`);
      for (const [r, s] of [[ring, 10], [dot, 7]]) { r.setAttribute('x', x - s / 2); r.setAttribute('y', y - s / 2); r.setAttribute('width', s); r.setAttribute('height', s); }
      pin.style.transform = ox < 0 ? `translate(calc(${hx}px - 100%), calc(${ey}px - 50%))` : `translate(${hx}px, calc(${ey}px - 50%))`;
    }
  }
  const loop = now => {
    const t = reduce ? 99 : (now - t0) / 1000;
    h.tick(t);
    if (!reduce) h.root.rotation.y += ((sw + Math.sin(t * .2) * .04) - h.root.rotation.y) * .035;
    h.render();
    placePins();
    if (running && !reduce) requestAnimationFrame(loop);
  };
  new ResizeObserver(() => { h.fit(); h.render(); placePins(); }).observe(h.canvas);
  new IntersectionObserver(([e]) => {
    const was = running; running = e.isIntersecting;
    if (running && !was && !reduce) requestAnimationFrame(loop);
  }).observe(h.canvas);
  loop(performance.now());
  h.canvas.classList.add('ready');
}

/** Starts the hero scene: loads the house model, falls back to the procedural house if it cannot load. */
export function startHero() {
  const canvas = document.getElementById('house'), panel = canvas?.closest('.hero-panel');
  if (!canvas || !panel) return;
  const draco = new DRACOLoader().setDecoderPath('/draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  // The model's own car drives home and passes on the street (the earlier third-party sports car is gone: unknown licence, +2 MB).
  loader.loadAsync('/models/house.glb')
    .then(g => modelHero(canvas, g, null, panel), err => { console.warn('hero model:', err); return proceduralHero(canvas, panel); })
    .then(h => h && runHero(h, panel))
    .catch(err => console.error(err));
}

/** The procedural house for the scroll story; build progress is driven by build-story.js. */
export function makeStoryScene(canvas) { return makeHouse(canvas, 'story'); }
