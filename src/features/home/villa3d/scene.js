// The home hero in real 3D: the villa (exported from the studio's Blender model, one mesh per material and build stage)
// is built on its plot as the visitor scrolls, then the camera walks to the carved doors and they open on the hall.
// Everything is a pure function of the scroll position: show(p) draws the frame for p = 0..1.
// Units are metres, y is up, the street is towards +z. The neighbours are photographs cut out and set at their distance.
import * as THREE from 'three';
import groups from './villa.json';
import { DOORS_AT } from './stages.js';

const BASE = '/villa3d/', MATERIALS = '/materials/';
const PLINTH = .9, FRONT = -3.5, SPRING = 3.3, DOOR_X = 2.5, LEAF = .8;      // porch height, front wall, door top, door centre, leaf width

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (p, a, b) => clamp((p - a) / (b - a));
const ease = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// When each build stage (villa.json "a"/"b") runs, in scroll progress. Stage 7 is split by part below.
const WINDOW = [[-1, -.5], [.05, .1], [.1, .17], [.17, .25], [.26, .335], [.335, .43], [.43, .52], [.52, .61]];
const FINISH = { gf: [.525, .565], ff: [.52, .555], fin: [.52, .55], win: [.55, .575], louvre: [.565, .6], rail: [.575, .595], step: [.53, .56], cw: [-1, -.5], site: [.59, .61] };

// Order inside a stage: columns, then the props and shutter boards, then the slab they carry.
const SPECIAL = { 'gf/concrete/3/0.9': [.17, .2], 'prop/pole/3/0.9': [.195, .21], 'site/ply/3/3.9': [.205, .215], 'gf/concrete/3/4.2': [.212, .235], 'gf/rebar/3/4.45': [.23, .245],
  'ff/concrete/5/4.45': [.335, .365], 'ff/brick/5/4.45': [.35, .415], 'ff/concrete/5/7.6': [.395, .42], 'ff/rebar/5/7.85': [.415, .43], 'fin/brick/5/4.2': [.36, .43] };

/** World-size texture coordinates from the dominant direction of each face, so nothing stretches. */
function worldUV(pos, nor, size) {
  const n = pos.length / 3, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], ax = Math.abs(nor[i * 4]), ay = Math.abs(nor[i * 4 + 1]), az = Math.abs(nor[i * 4 + 2]);
    uv[i * 2] = (ax > ay && ax > az ? z : x) / size[0];
    uv[i * 2 + 1] = (ay > ax && ay > az ? z : y) / size[1];
  }
  return uv;
}

/** Adds the building edge to a material: only what has been laid, plastered or painted so far is drawn. */
function buildable(mat, u, kind) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform vec2 uRange; uniform float uIn, uOut;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
      float edgeD;`)
      .replace('#include <clipping_planes_fragment>', `
      vec2 fq = vec2(vW.x + vW.z, vW.y);
      ${kind === 'brick' ? `float course = floor(vW.y / .08); float bx = floor(fq.x / .24 + mod(course, 2.) * .5);
        edgeD = mix(uRange.x - .1, uRange.y + .7, uIn) - (course * .08 + h2(vec2(bx, 3.)) * .32 + vn(vec2(fq.x * .5, 7.)) * .3);`
      : kind === 'coat' ? `edgeD = vW.y - mix(uRange.y + .1, uRange.x - 1., uIn) - (vn(fq * 1.3) + vn(fq * 4.) * .35 + vn(fq * 14.) * .08) * .8 * step(.0001, 1. - uIn);`
      : 'edgeD = mix(uRange.x - .05, uRange.y + .05, uIn) - vW.y;'}
      if (uIn < .9999 && edgeD < 0.) discard;
      if (uOut > .0001 && vW.y > mix(uRange.y + .05, uRange.x - .05, uOut)) discard;`);
    if (kind === 'coat') s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (uIn < .9999) diffuseColor.rgb *= mix(.62, 1., smoothstep(0., .55, edgeD));');
  };
  mat.customProgramCacheKey = () => 'build-' + kind;
  return mat;
}

export async function makeVilla(canvas, { small = false, onProgress = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.04;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, .05, 400);
  scene.fog = new THREE.Fog('#c9b7a2', 60, 190);

  // ---- files, with real progress
  let done = 0; const total = 20, tick = v => (onProgress(Math.min(1, ++done / total)), v);
  const loader = new THREE.TextureLoader(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = async (url, { srgb = true, mirror = false } = {}) => {
    const t = await loader.loadAsync(url); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; t.anisotropy = aniso; return tick(t);
  };
  const names = { brick: 'brick', brickN: 'brick-n', cement: 'cement', cementN: 'cement-n', earth: 'earth', asphalt: 'asphalt', lawn: 'lawn', paver: 'paver', frontwall: 'frontwall', sandstone: 'sandstone', door: 'door', doorN: 'door-n', room: 'room', tree: 'tree', left: 'left', right: 'right', behind: 'behind' };
  const T = Object.fromEntries(await Promise.all([
    ...Object.entries(names).map(async ([k, f]) => [k, await tex(`${BASE}${f}.webp`, { srgb: !f.endsWith('-n'), mirror: ['frontwall', 'sandstone'].includes(f) })]),
    ...['teak', 'concrete'].map(async k => [k, await tex(`${MATERIALS}${k}.webp`)]),
  ]));
  const bin = tick(await (await fetch(BASE + 'villa.bin')).arrayBuffer());

  // ---- late-afternoon light: low warm sun from the left, a cool sky, and a sky to reflect
  const sun = new THREE.DirectionalLight('#ffcf9c', 3.6); sun.position.set(-15, 13, 17); sun.target.position.set(0, 3, -4); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 12, bottom: -9, near: 1, far: 55 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 3;
  scene.add(sun, sun.target, new THREE.HemisphereLight('#c3cede', '#8a6a52', 1.35));
  const dome = (stops, k = 1, glow = true) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    stops.forEach(([o, v]) => g.addColorStop(o, v)); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    if (glow) { const s = x.createRadialGradient(390, 96, 4, 390, 96, 120); s.addColorStop(0, 'rgba(255,214,150,.95)'); s.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle = s; x.fillRect(0, 0, 512, 256); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.SphereGeometry(180, 40, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, toneMapped: false, color: new THREE.Color(k, k, k) }));
  };
  { const env = new THREE.Scene(); env.add(dome([[0, '#5f6d7c'], [.3, '#8591a0'], [.42, '#b3b0ad'], [.5, '#dcc3a6'], [.52, '#6b5140'], [1, '#3a2a20']], 1.5)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .02, .1, 400).texture; pm.dispose(); }
  scene.add(dome([[0, '#4f5b69'], [.3, '#6a7480'], [.39, '#878d93'], [.45, '#aba7a3'], [.495, '#c9b8a6'], [.52, '#8d6d55'], [1, '#3a2a20']], 1, false));

  // ---- materials
  const std = o => new THREE.MeshStandardMaterial({ roughness: .85, envMapIntensity: .55, ...o });
  const LOOK = {   // material, texture size in metres, building edge
    brick: [{ map: T.brick, normalMap: T.brickN }, [1.92, 1.92], 'brick'],
    plaster_wet: [{ map: T.cement, normalMap: T.cementN, roughness: .78, color: '#cfc9c0' }, [4.2, 4.2], 'coat'],
    plaster: [{ normalMap: T.cementN, normalScale: new THREE.Vector2(.14, .14), color: '#e6ddcf', roughness: .72, envMapIntensity: .8 }, [2.4, 2.4], 'coat'],
    concrete: [{ map: T.cement, normalMap: T.cementN, color: '#b9b4ac' }, [2.6, 2.6], 'up'],
    sandstone: [{ map: T.sandstone, color: '#d8cdbf' }, [1.9, 1.5], 'coat'],
    stone: [{ map: T.frontwall, color: '#c3cad2', roughness: .8 }, [4.1, .95], 'up'],
    teak: [{ map: T.teak, color: '#ffb67c', roughness: .5, envMapIntensity: .8 }, [.7, .7], 'up'],
    wood_raw: [{ color: '#b98f5c', roughness: .8 }, [.5, .9], 'up'], ply: [{ color: '#b48a58' }, [1, 1], 'up'],
    rebar: [{ color: '#6b3a24', roughness: .7, metalness: .4 }, [1, 1], 'up'], pole: [{ color: '#6f7378', roughness: .5, metalness: .6 }, [1, 1], 'up'],
    frame: [{ color: '#15161a', roughness: .4, metalness: .3 }, [1, 1], 'up'], lime: [{ color: '#f2efe8' }, [1, 1], 'up'],
    rail: [{ color: '#cfe0e2', roughness: .05, metalness: 0, transparent: true, opacity: .2, envMapIntensity: 1.8 }, [1, 1], 'up'],
  };
  const parts = groups.map(g => {
    const [opt, size, kind] = LOOK[g.m]; const pos = new Float32Array(bin, g.p, g.n * 3), nor = new Int8Array(bin, g.q, g.n * 4), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    geo.setAttribute('uv', new THREE.BufferAttribute(worldUV(pos, nor, g.g === 'step' && g.m === 'stone' ? [2.6, 2.6] : size), 2));
    const u = { uRange: { value: new THREE.Vector2(...g.y) }, uIn: { value: 0 }, uOut: { value: 0 } };
    const o = g.g === 'step' && g.m === 'stone' ? { map: T.cement, normalMap: T.cementN, color: '#8d8a88', roughness: .7 } : opt;
    const mesh = new THREE.Mesh(geo, buildable(std(o), u, kind));
    mesh.customDepthMaterial = buildable(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), u, kind === 'coat' ? 'coat' : kind);
    mesh.customDepthMaterial.customProgramCacheKey = () => 'depth-' + kind;
    mesh.castShadow = g.m !== 'rail'; mesh.receiveShadow = g.m !== 'rail'; scene.add(mesh);
    const start = SPECIAL[`${g.g}/${g.m}/${g.a}/${g.y[0]}`] ?? (g.a === 7 || (g.a === 6 && g.m === 'plaster') ? (FINISH[g.g] ?? WINDOW[7]) : g.g === 'scaf' ? [.35, .42] : WINDOW[g.a]);
    const covered = g.b === 8 ? 2 : ['brick', 'plaster_wet', 'concrete'].includes(g.m) && g.g !== 'site' ? (g.m === 'brick' ? .521 : .575) : null;   // hidden once its new coat is finished
    return { g, mesh, u, start, covered, end: covered ?? (g.g === 'scaf' ? .515 : WINDOW[g.b][0]) };
  });

  // ---- ground: road, painted kerb, brick footpath, the plot
  const slab = (m, w, d, x, y, z, rep) => { const t = m.map.clone(); t.repeat.set(w / rep, d / rep); t.needsUpdate = true; m = m.clone(); m.map = t; const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.receiveShadow = true; scene.add(o); return o; };
  slab(std({ map: T.asphalt, color: '#a39a94', roughness: .92 }), 120, 24, 0, -.16, 13.2, 5);
  slab(std({ map: T.paver }), 120, 1.6, 0, -.01, .8, 1.9);
  slab(std({ map: T.earth }), 120, 60, 0, -.05, -30, 5);
  const plot = slab(std({ map: T.earth }), 12.2, 18.3, 0, .004, -9.15, 3.4);
  const garden = slab(std({ map: T.lawn, transparent: true }), 12.2, 2.4, 0, .02, -1.5, 1.7);
  { const n = 80, k = new THREE.InstancedMesh(new THREE.BoxGeometry(.74, .2, .22), std({ color: '#ffffff', roughness: .9 }), n), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { k.setMatrixAt(i, m.makeTranslation((i - n / 2) * .75, -.07, 1.7)); k.setColorAt(i, new THREE.Color(i % 2 ? '#e9e2d6' : '#1d1c1c')); } k.receiveShadow = true; scene.add(k); }
  { const l = new THREE.Mesh(new THREE.PlaneGeometry(90, .12), new THREE.MeshStandardMaterial({ color: '#b9aea0', roughness: .9 })); l.rotation.x = -Math.PI / 2; l.position.set(0, -.15, 7.6); scene.add(l); }
  // the plot's own side and back walls: rough cement, there from the start
  for (const [x, z, sx, sz, hy] of [[-6.2, -9.2, .16, 18, 1.55], [6.2, -9.2, .16, 18, 1.55], [0, -18.3, 12.5, .16, 1.7]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, hy, sz), std({ map: T.concrete, color: '#cdbfae' })); m.position.set(x, hy / 2 - .02, z); m.castShadow = m.receiveShadow = true; scene.add(m); }
  const dirt = new THREE.Group(); for (const [x, z, r, h] of [[-4.9, -1, .95, .62], [-3.4, -1.3, .7, .45], [4.9, -1.1, .85, .55]]) { const g = new THREE.SphereGeometry(r, 26, 12, 0, 7, 0, 1.57); const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const k = 1 + .09 * Math.sin(a.getX(i) * 9 + z) + .07 * Math.sin(a.getZ(i) * 13); a.setXYZ(i, a.getX(i) * k, a.getY(i) * h / r * k, a.getZ(i) * k); } g.computeVertexNormals(); const m = new THREE.Mesh(g, std({ map: T.earth })); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; dirt.add(m); } scene.add(dirt);

  // ---- neighbours: photographs at their real distance from the first camera position (the photo's horizon is at y = 585)
  const F = 1422, card = (t, px, w, d, lift = 0, h = 900, py = 0) => {
    const k = d / F, m = new THREE.Mesh(new THREE.PlaneGeometry(w * k, h * k), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .35, toneMapped: false, fog: false }));
    m.position.set((px + w / 2 - 800) * k, 1.7 + (585 - py - h / 2) * k + lift, 18.5 - d); scene.add(m); return m;
  };
  card(T.behind, 540, 600, 40, -1.2); card(T.left, 0, 490, 22.6); card(T.right, 1100, 500, 22.6);
  for (const [x, y, z, h] of [[-8.4, 10.6, -21.5, 9.8], [-6.3, 8.2, -25, 9]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(h * .78, h), new THREE.MeshBasicMaterial({ map: T.tree, transparent: true, alphaTest: .35, toneMapped: false, fog: false })); m.position.set(x, y, z); scene.add(m); }
  // a belt of trees behind the houses closes the horizon
  for (const [x, z, h] of [[-12, -21, 9], [-8.6, -26, 8], [-5.4, -30, 10.5], [-1, -34, 9.5], [3.4, -31, 11], [7.4, -27, 8.5], [10.6, -22, 8], [15, -30, 12], [-17, -30, 12], [-14, -34, 13], [19, -36, 13], [-22, -38, 14], [12, -38, 13], [25, -40, 14], [-28, -42, 15]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(h * .78, h), new THREE.MeshBasicMaterial({ map: T.tree, transparent: true, alphaTest: .35, toneMapped: false, fog: false, color: z < -33 ? '#a3a7a6' : '#d2d2cc' })); m.position.set(x, h / 2 - .9, z); scene.add(m);
  }

  // ---- windows, doorway, doors
  const glass = std({ color: '#0b0e12', roughness: .06, metalness: .2, envMapIntensity: 1.5 }), panes = new THREE.Group();
  for (const [x0, x1, y0, y1, z] of [[-1.75, .75, .9, 4, -3.42], [3.55, 4.45, .9, 4, -3.42], [-2.2, .2, 4.45, 7.35, -4.6], [1.2, 4, 4.45, 7.35, -5.4]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), glass); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); panes.add(m); } scene.add(panes);
  const entry = new THREE.Group(), teak = std({ map: T.teak, color: '#e8935c', roughness: .45, envMapIntensity: .8 }), brass = std({ color: '#c9973f', metalness: 1, roughness: .28, envMapIntensity: 1.6 });
  const ring = (ro, ri, d, m) => { const s = new THREE.Shape(); s.absarc(0, 0, ro, 0, Math.PI); s.absarc(0, 0, ri, Math.PI, 0, true); return new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 40 }), m); };
  const at = (o, x, y, z) => (o.position.set(x, y, z), o.castShadow = o.receiveShadow = true, entry.add(o), o), bar = (w, h, d, m = teak) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  at(ring(.9, .76, .16, teak), DOOR_X, SPRING, FRONT + .1); at(ring(.27, .22, .05, teak), DOOR_X, SPRING, FRONT + .1);
  at(bar(.14, 2.42, .16), DOOR_X - .83, PLINTH + 1.2, FRONT + .18); at(bar(.14, 2.42, .16), DOOR_X + .83, PLINTH + 1.2, FRONT + .18); at(bar(1.66, .1, .14), DOOR_X, SPRING, FRONT + .18);
  for (let i = 1; i < 8; i++) { const a = Math.PI * i / 8, b = bar(.52, .026, .04); at(b, DOOR_X + Math.cos(a) * .51, SPRING + Math.sin(a) * .51, FRONT + .13); b.rotation.z = a; }
  { const g = new THREE.Mesh(new THREE.CircleGeometry(.8, 40, 0, Math.PI), std({ color: '#14110f', roughness: .07, emissive: '#ffb464', emissiveIntensity: .05, envMapIntensity: 1.2 })); g.position.set(DOOR_X, SPRING, FRONT + .1); entry.add(g); }
  const leaves = [-1, 1].map(side => {
    const g = new THREE.Group(); g.position.set(DOOR_X + side * LEAF * .97, PLINTH, FRONT + .08);
    const box = new THREE.BoxGeometry(LEAF * .965, 2.39, .06); if (side > 0) { const uv = box.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
    const face = std({ map: T.door, color: '#c2bba6', normalMap: T.doorN, normalScale: new THREE.Vector2(side > 0 ? -1.1 : 1.1, 1.1), roughness: .46, envMapIntensity: .8 }), m = new THREE.Mesh(box, [teak, teak, teak, teak, face, face]);
    m.position.set(-side * LEAF * .4825, 1.2, 0); m.castShadow = m.receiveShadow = true; g.add(m);
    for (const f of [1, -1]) { const hx = -side * LEAF * .895, h = new THREE.Mesh(new THREE.CapsuleGeometry(.017, .24, 6, 14), brass); h.position.set(hx, 1.06, f * .085); g.add(h);
      for (const y of [.95, 1.17]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(.011, .016, .05, 12), brass); k.rotation.x = Math.PI / 2; k.position.set(hx, y, f * .055); g.add(k); } }
    entry.add(g); return { g, side };
  });
  const lampBox = at(bar(.09, .3, .1, std({ color: '#3c3a38', roughness: .4 })), 1.32, 3.05, FRONT + .2); lampBox.castShadow = false;
  const mat = at(bar(.95, .02, .5, std({ color: '#7d6a52', roughness: 1 })), DOOR_X, PLINTH + .012, FRONT + .62);
  scene.add(entry);
  // the hall is the studio's photograph, set just behind the doors' swing; its light spills over the porch as they open
  const hall = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 3.61), new THREE.MeshBasicMaterial({ map: T.room, toneMapped: false, fog: false })); hall.position.set(DOOR_X, PLINTH + 1.78, FRONT - 1.02); scene.add(hall);
  const sill = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.2), std({ map: T.cement, color: '#d9c5a6', roughness: .35 })); sill.rotation.x = -Math.PI / 2; sill.position.set(DOOR_X, PLINTH + .006, FRONT - .45); scene.add(sill);
  const glow = new THREE.PointLight('#ffc27a', 0, 9, 1.6); glow.position.set(DOOR_X, 2.6, FRONT - .55); const lamp = new THREE.PointLight('#ffb765', 0, 4, 1.8); lamp.position.set(1.32, 3, FRONT + .5); scene.add(glow, lamp);

  // ---- planting: palms with real feather leaves, and low shrubs behind the front wall
  const frond = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const t = i / 46, px = 14 + t * 484, len = 118 * Math.sin(Math.PI * (.12 + .86 * t)) ** .7; for (const s of [-1, 1]) { const l = 26 + Math.random() * 20; x.strokeStyle = `hsl(${78 + Math.random() * 18},${42 + Math.random() * 16}%,${l}%)`; x.lineWidth = 6.5 - 3 * t; x.beginPath(); x.moveTo(px, 128); x.quadraticCurveTo(px + 20, 128 + s * len * .55, px + 44, 128 + s * len); x.stroke(); } }
    x.strokeStyle = '#8d9a48'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 128); x.lineTo(500, 128); x.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; })();
  const leafMat = std({ map: frond, alphaTest: .4, side: THREE.DoubleSide, roughness: .6 }), green = new THREE.Group(); scene.add(green);
  const leafGeo = (L, W, up, droop) => { const g = new THREE.PlaneGeometry(L, W, 9, 2); g.translate(L / 2, 0, 0); g.rotateX(-Math.PI / 2); const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const t = a.getX(i) / L, z = a.getZ(i); a.setX(i, a.getX(i) * (1 - .16 * t * t)); a.setY(i, L * (up * t - droop * t * t) - Math.abs(z) * .45); } g.computeVertexNormals(); return g; };
  const plant = (x, z, y0, n, L, W, up, droop, stem = 0) => { const g = new THREE.Group(); g.position.set(x, y0, z); if (stem) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.045, .075, stem, 9), std({ color: '#8f8452' })); s.position.y = stem / 2; s.castShadow = true; g.add(s); }
    for (let i = 0; i < n; i++) { const k = .8 + .35 * ((i * 7) % 5) / 5, m = new THREE.Mesh(leafGeo(L * k, W, up * (.75 + .5 * ((i * 3) % 4) / 4), droop), leafMat); m.position.y = stem; m.rotation.y = i / n * 6.283 + x; m.castShadow = true; g.add(m); } g.userData.d = (x + 6) * .002; green.add(g); };
  plant(-2.9, -1.2, 0, 13, 1.75, .62, 1.05, .95, 1.15); plant(-5.35, -1.5, 0, 12, 1.6, .6, 1.1, 1, 1.0); plant(5.45, -1.1, 0, 11, 1.3, .5, 1.1, 1, .8);
  for (let i = 0; i < 9; i++) plant(-5.7 + i * .62, -.75 - (i % 3) * .22, .1, 9, .75 + (i % 3) * .14, .26, 1.5, .85); for (const x of [1.2, 1.75, 2.9, 3.5]) plant(x, -2.65, 4.5, 8, .55, .18, 1.5, .95);

  // ---- camera: a slow arc round the plot while the house goes up, then a straight walk to the doors
  const Z = THREE.MathUtils, path = (keys, p) => { let i = 0; while (i < keys.length - 2 && p > keys[i + 1][0]) i++; const [a, ...u] = keys[i], [b, ...v] = keys[i + 1], t = ease(span(p, a, b)); return u.map((x, k) => lerp(x, v[k], t)); };
  // p, camera x y z, look x y z, lens shift, vertical field of view
  const WIDE = [[0, 0, 1.75, 18.3, 0, 1.75, 0, .27, 35], [.2, -2.6, 1.9, 16.8, -.2, 1.9, -3, .29, 35], [.42, 2.4, 2.5, 16.2, .1, 2.6, -3, .3, 36], [.6, .6, 1.75, 15.6, .2, 1.75, -3, .33, 37], [.66, .9, 1.7, 14.2, .7, 1.75, -3, .33, 37], [.76, 2.4, 1.85, 4.6, 2.35, 2.3, -3.5, .1, 40], [.84, 2.5, 2.5, -.45, 2.5, 2.28, -3.5, 0, 42], [1, 2.5, 2.44, -1.55, 2.5, 2.3, -4.5, 0, 42]];
  const TALL = [[0, 0, 1.75, 20, 0, 1.75, 0, .1, 50], [.2, -2.2, 1.9, 19, -.2, 2, -3, .12, 50], [.42, 2.2, 2.5, 18.5, .1, 2.7, -3, .12, 50], [.6, .4, 1.75, 18, .2, 2, -3, .14, 50], [.66, .8, 1.7, 16.5, .7, 2, -3, .14, 50], [.76, 2.4, 1.85, 6.4, 2.4, 2.2, -3.5, .06, 48], [.84, 2.5, 2.45, 1.05, 2.5, 2.25, -3.5, 0, 48], [1, 2.5, 2.42, -.55, 2.5, 2.35, -4.5, 0, 48]];
  let w = 0, h = 0;
  function resize() { const r = canvas.getBoundingClientRect(); w = r.width; h = r.height; renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.6 : 2)); renderer.setSize(w, h, false); camera.aspect = w / h; }

  function show(p) {
    for (const k of parts) {
      const t = span(p, ...k.start); k.u.uIn.value = k.g.m === 'brick' || k.start[0] < 0 ? t : ease(t);
      k.u.uOut.value = k.covered ? 0 : ease(span(p, k.end - .03, k.end));
      k.mesh.visible = t > 0 && p < k.end;
    }
    const fin = span(p, .55, .6), open = ease(span(p, DOORS_AT, .955)), dusk = ease(span(p, .6, .85));
    panes.visible = p > .555; panes.children.forEach((m, i) => { m.scale.y = Math.max(.001, ease(span(fin, i * .1, .6 + i * .1))); });
    entry.visible = p > .565; hall.visible = sill.visible = p > .8;
    leaves.forEach(({ g, side }) => { g.rotation.y = -side * open * 1.6; g.visible = p > .575; });
    glow.intensity = 2.6 * open; lamp.intensity = 2.6 * dusk * (1 - .4 * open); hall.material.color.setScalar(.35 + .65 * open);
    garden.material.opacity = ease(span(p, .585, .615)); garden.visible = p > .585; plot.visible = p < .62; dirt.scale.setScalar(Math.max(.001, ease(span(p, .055, .1)) * (1 - ease(span(p, .5, .56))))); dirt.visible = p > .055 && p < .56;
    green.children.forEach((g, i) => g.scale.setScalar(Math.max(.001, ease(span(p, .59 + i * .0014, .625 + i * .0014)))));
    const tall = camera.aspect < .9, [x, y, z, lx, ly, lz, shift, fov] = path(tall ? TALL : WIDE, p);
    camera.fov = tall ? fov : 2 * Z.radToDeg(Math.atan(Math.tan(Z.degToRad(fov / 2)) * Math.max(1, 1.62 / camera.aspect) ** .8)); camera.position.set(x, y, z); camera.lookAt(lx, ly, lz); camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9] += shift; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera);
  }
  resize();
  return { show, resize, info: () => renderer.info.render };
}
