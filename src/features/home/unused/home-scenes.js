// The home page's 3D build-story scene (Three.js), loaded only after the page is up and only on devices that can afford it
// (see src/pages/[...locale]/index.astro): a procedural house that build-story.js builds step by step as the visitor
// scrolls. (The hero is a film now: src/features/home/unused/hero-film.js.) Textures are the trimmed WebP copies made by
// scripts/optimize-3d-assets.mjs.
import * as THREE from 'three';
import { pixelRatio } from '../../../shared/scripts/device.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const TEX = '/models/textures';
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
  renderer.setPixelRatio(pixelRatio());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 300);

  const M = (color, roughness = .88, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, envMapIntensity: .35, ...extra });
  // photo-scanned CC0 maps from Poly Haven (3d-studio/tex); tile = metres per texture repeat, see b().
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

export function makeStoryScene(canvas) { return makeHouse(canvas, 'story'); }
