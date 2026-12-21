// "How we work": the 3BHK from src/features/home/floorplan/floorplan.json (model: 3d-studio/floorplan.py -> public/models/floorplan.glb).
// build-story.js drives it: setBuild(s) with s 0..6 (one unit per process card), then setTour(t) 0..1 after the last card.
// Every visual is a pure function of s and t, so jumping anywhere in the scroll leaves nothing half-dropped.
// Walls, floors and furniture are unlit, with the sunlight baked into lightmaps (UV set 1) by 3d-studio/floorplan.py.
// The background is transparent: the page colour is the paper.
import * as THREE from 'three';
import { pixelRatio } from '../../../shared/scripts/device.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import plan from './floorplan.json';
import { phases } from './floorplan-logic.js';

const LIGHT_K = 3.3;   // 3d-studio/floorplan.py divides the baked light by this before saving it
const clamp01 = t => Math.min(1, Math.max(0, t));
const ease = t => 1 - Math.pow(1 - clamp01(t), 3);
const easeIO = t => { t = clamp01(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const V = ([x, y, z]) => new THREE.Vector3(x - 5.5, y, z - 5.5);
const darkMQ = matchMedia('(prefers-color-scheme: dark)');

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Resolves to the scene, or to null when WebGL or the model is unavailable (the still image then stays). */
export async function makeFloorplanScene(canvas) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch (e) { console.warn('floor plan: no WebGL', e); return null; }
  let gltf, maps;
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), tl = new THREE.TextureLoader();
    [gltf, ...maps] = await Promise.all([loader.loadAsync('/models/floorplan.glb'),
      ...['', '-furnished', '-furniture'].map(k => tl.loadAsync(`/models/floorplan-light${k}.webp`))]);
  } catch (e) { console.warn('floor plan: model did not load', e); renderer.dispose(); return null; }

  renderer.setPixelRatio(pixelRatio());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .95;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), .04).texture;   // only the glass still uses live light
  const camera = new THREE.PerspectiveCamera(42, 1, .05, 200);

  // the model comes out of Blender already centred; things drawn here in plan metres go in onPlan, shifted to match
  const house = gltf.scene; scene.add(house);
  const onPlan = new THREE.Group(); onPlan.position.set(-5.5, 0, -5.5); scene.add(onPlan);
  for (const t of maps) { t.flipY = false; t.channel = 1; t.colorSpace = THREE.SRGBColorSpace; }
  const [lightEmpty, lightFurnished, lightFurniture] = maps;
  const node = name => house.getObjectByName(name);
  const walls = plan.walls.map((_, i) => node(`wall_${i}`));
  const floorMats = [];

  // Everything but the glass is unlit and lit by its bake (meshes with a second UV set). Walls and floors carry two
  // bakes, the rooms empty and furnished, and cross-fade between them as the furniture arrives (furnished.value).
  const furnished = { value: 0 };
  const baked = (m, lightMap, twoBakes) => {
    const mat = new THREE.MeshBasicMaterial({ map: m.material.map, color: m.material.color, alphaTest: m.material.alphaTest,
      side: m.material.side, lightMap, lightMapIntensity: LIGHT_K * Math.PI });
    if (twoBakes) mat.onBeforeCompile = sh => {
      sh.uniforms.lightMap2 = { value: lightFurnished }; sh.uniforms.lightMix = furnished;
      sh.fragmentShader = 'uniform sampler2D lightMap2;\nuniform float lightMix;\n' + sh.fragmentShader.replace(
        'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );',
        'vec4 lightMapTexel = mix( texture2D( lightMap, vLightMapUv ), texture2D( lightMap2, vLightMapUv ), lightMix );');
    };
    return mat;
  };
  for (const o of [...walls, ...plan.floors.map(f => node(`floor_${f.id}`))]) o.traverse(m => {
    if (!m.isMesh || !m.geometry.attributes.uv1) return;
    m.material = baked(m, lightEmpty, true);
    if (o.name.startsWith('floor_')) { m.material.transparent = true; floorMats.push(m.material); }
  });
  const items = plan.items.map(it => {
    const g = node(`item_${it.id}`);
    g.traverse(m => { if (m.isMesh && m.geometry.attributes.uv1) m.material = baked(m, lightFurniture, false); });
    return { g, y: g.position.y };
  });

  // a soft warm shadow under the house, so it sits on the page instead of floating above it
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, toneMapped: false, opacity: 0,
    map: canvasTexture(256, 256, (g, w, h) => {
      g.filter = 'blur(22px)'; g.fillStyle = 'rgba(70, 50, 30, .32)'; g.beginPath(); g.roundRect(44, 44, w - 88, h - 88, 24); g.fill();
    }),
  }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(5.5, -.05, 5.5); onPlan.add(ground);

  // the drawing: ink lines on the paper, a faint grid, and the approval stamp
  const inkMat = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false });
  const inkGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  const ink = plan.walls.map(([x1, z1, x2, z2, t]) => {
    const m = new THREE.Mesh(inkGeo, inkMat);
    m.position.set((x1 + x2) / 2, .002, (z1 + z2) / 2);
    m.scale.set(Math.abs(x2 - x1) + t, .01, Math.abs(z2 - z1) + t);
    onPlan.add(m); return m;
  });
  const grid = new THREE.GridHelper(16, 32); grid.material.transparent = true; grid.material.toneMapped = false; scene.add(grid);
  const stampText = (canvas.dataset.stamp || 'Approved').toUpperCase();
  const stamp = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    map: canvasTexture(512, 256, (g, w, h) => {
      g.strokeStyle = g.fillStyle = '#b0412e'; g.lineWidth = 14; g.beginPath(); g.roundRect(14, 14, w - 28, h - 28, 26); g.stroke();
      g.font = '700 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(stampText, w / 2, h / 2, w - 80);
    }),
  }));
  stamp.rotation.set(-Math.PI / 2, 0, .18); stamp.position.set(2.2, .02, 2.5); scene.add(stamp);

  function applyTheme() {
    const c = new THREE.Color(getComputedStyle(canvas).color);
    inkMat.color.copy(c); grid.material.color.copy(c);
    renderer.toneMappingExposure = darkMQ.matches && !document.documentElement.dataset.theme || document.documentElement.dataset.theme === 'dark' ? .85 : .95;
  }

  let S = 6, T = 0;
  function setBuild(s) {
    S = s;
    const p = phases(s), n = walls.length;
    ink.forEach((m, i) => { m.visible = p.draw * n > i; });
    inkMat.opacity = 1 - p.rise;
    grid.visible = p.rise < 1; grid.material.opacity = .14 * p.paper * (1 - p.rise);
    stamp.visible = p.stamp > 0 && p.rise < 1;
    stamp.scale.setScalar(1.5 - .5 * ease(p.stamp)); stamp.material.opacity = ease(p.stamp) * (1 - p.rise);
    const r = easeIO(p.rise);
    walls.forEach(w => { w.visible = p.rise > 0; w.scale.y = .01 + .99 * r; });
    ground.material.opacity = ease(p.rise);
    floorMats.forEach(m => { m.opacity = ease(p.rise); m.visible = p.rise > 0; });   // a see-through floor would still hide the grid
    const N = items.length;
    items.forEach(({ g, y }, k) => {
      const e = ease((p.furnish - .7 * k / N) / .3);
      g.visible = e > 0; g.position.y = y + (1 - e) * 3;
    });
    furnished.value = easeIO(p.furnish);
  }

  // camera: top-down over the drawing, easing to the bird's-eye view as the walls rise, then the tour after the cards
  const top = { pos: V([5.5, 19, 6.6]), look: V([5.5, 0, 5.5]) }, bird = { pos: V(plan.tour[0].pos), look: V(plan.tour[0].look) };
  // the tour gives every stop (a room) the same share of the scroll and eases into each one, so it pauses on every room
  const tourPos = new THREE.CatmullRomCurve3(plan.tour.map(s => V(s.pos)), false, 'centripetal');
  const tourLook = new THREE.CatmullRomCurve3(plan.tour.map(s => V(s.look)), false, 'centripetal');
  const stops = plan.tour.length - 1;
  const tourParam = t => { const x = clamp01(t) * stops, i = Math.min(stops - 1, Math.floor(x)); return (i + easeIO(x - i)) / stops; };
  const look = new THREE.Vector3(), off = new THREE.Vector3();
  function setTour(t) { T = clamp01(t); }
  function place() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    // desktop: the card deck covers the right of the frame, so the house shifts left until the tour starts
    const zone = innerWidth > 900 ? Math.min(w * .42, 500) * (1 - clamp01(T * 8)) : 0;
    const aspect = (w - zone) / h;
    if (T > 0) {
      const u = tourParam(T); tourPos.getPoint(u, camera.position); tourLook.getPoint(u, look);
    } else {
      const k = easeIO((S - 2) / 3);
      camera.position.lerpVectors(top.pos, bird.pos, k); look.lerpVectors(top.look, bird.look, k);
      off.subVectors(camera.position, look).multiplyScalar(Math.max(1, 1.25 / aspect)); camera.position.copy(look).add(off);   // narrow frames: back off to fit
    }
    camera.fov = 42 + 14 * easeIO((T - .08) / .12);   // wider once inside, so each room fits the frame
    camera.lookAt(look);
    if (zone) camera.setViewOffset(w, h, zone / 2, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; place();
  }
  const render = () => renderer.render(scene, camera);
  addEventListener('themechange', () => { applyTheme(); render(); });
  darkMQ.addEventListener('change', () => { applyTheme(); render(); });

  applyTheme(); setBuild(S); fit();
  return { setBuild, setTour, place, fit, render, canvas, renderer, scene, camera, plan };
}
