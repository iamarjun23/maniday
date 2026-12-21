// Builds the web copies of the 3D assets into public/models from the raw sources in 3d-studio/.
//   3d-studio/floorplan.glb -> public/models/floorplan.glb, with its lightmaps and still as WebP
// Run after re-exporting the model from 3d-studio/floorplan.py:  npm run assets:3d
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync, existsSync, rmSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SRC = '3d-studio', OUT = 'public/models';

mkdirSync(OUT, { recursive: true });
const kb = f => (statSync(f).size / 1024).toFixed(0) + ' KB';
const cli = (...args) => execFileSync(process.execPath, ['node_modules/@gltf-transform/cli/bin/cli.js', ...args], { stdio: 'inherit' });

// floorplan.glb (3d-studio/floorplan.py) for the "How we work" story: WebP textures and meshopt geometry (the story scene
// and tests/floorplan-glb.test.mjs decode meshopt), plus its three baked lightmaps and its still as WebP.
// `npm run assets:3d -- floorplan` does only this and leaves the other models alone.
{
  const src = join(SRC, 'floorplan.glb');
  if (!existsSync(src)) console.warn('missing', src);
  else {
    const tmp = join(OUT, 'floorplan.tmp.glb'), tmp2 = join(OUT, 'floorplan.tmp2.glb'), to = join(OUT, 'floorplan.glb');
    cli('resize', src, tmp, '--width', '1024', '--height', '1024');
    cli('webp', tmp, tmp2, '--quality', '82');
    // the story scene draws every surface with its colour and its baked light only (src/features/home/floorplan/floorplan-scene.js):
    // normal, roughness, occlusion and glow maps are never sampled, so they don't ship
    const { NodeIO } = await import('@gltf-transform/core'), { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
    const { prune, textureCompress } = await import('@gltf-transform/functions');
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(tmp2);
    // furniture is small on screen: 512 px is plenty. The floor, wall and tile textures tile across whole rooms and stay 1024.
    await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80, resize: [512, 512], pattern: /^(?!(oak_planks|plaster_warm|concrete_tiles)$)/ }));
    for (const m of doc.getRoot().listMaterials()) m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null);
    // baked parts (they carry TEXCOORD_1) are drawn unlit, so their normals and tangents are dead weight; glass keeps its own
    for (const m of doc.getRoot().listMeshes()) for (const pr of m.listPrimitives())
      if (pr.getAttribute('TEXCOORD_1')) for (const a of ['NORMAL', 'TANGENT']) pr.setAttribute(a, null);
    await doc.transform(prune({ keepAttributes: true })); await io.write(tmp2, doc);   // keep TEXCOORD_1: the lightmaps are attached in the browser
    cli('meshopt', tmp2, to);
    for (const f of [tmp, tmp2]) rmSync(f);
    for (const l of ['floorplan-light', 'floorplan-light-furnished', 'floorplan-light-furniture']) await sharp(join(SRC, l + '.png')).webp({ quality: 85 }).toFile(join(OUT, l + '.webp'));
    await sharp(join(SRC, 'renders', 'floorplan-still.png')).webp({ quality: 80 }).toFile(join(OUT, 'floorplan-still.webp'));
    for (const f of ['floorplan.glb', 'floorplan-light.webp', 'floorplan-light-furnished.webp', 'floorplan-light-furniture.webp', 'floorplan-still.webp']) console.log(f, kb(join(OUT, f)));
  }
  if (process.argv[2] === 'floorplan') process.exit(0);
}

// apartments.glb (3d-studio/apartments.py); a model not exported yet is skipped
for (const name of ['apartments']) {
  const src = join(SRC, `${name}.glb`);
  if (!existsSync(src)) { console.warn('missing', src); continue; }
  const tmp = join(OUT, `${name}.tmp.glb`), tmp2 = join(OUT, `${name}.tmp2.glb`);
  cli('resize', src, tmp, '--width', '1024', '--height', '1024');
  cli('webp', tmp, tmp2, '--quality', '82');
  // Draco again: it decodes back to float positions in the same space, so the door cut still lines up
  cli('draco', tmp2, join(OUT, `${name}.glb`));
  for (const f of [tmp, tmp2]) rmSync(f);
  console.log(`${name}.glb`, kb(src), '->', kb(join(OUT, `${name}.glb`)));
}

// Daylight for the hero (Poly Haven CC0, 3d-studio/env): the 1k HDR lights the scene and makes reflections.
const ENV_OUT = join(OUT, 'env');
mkdirSync(ENV_OUT, { recursive: true });
for (const name of ['suburban_garden']) {
  const hdr = join(SRC, 'env', `${name}_1k.hdr`);
  if (existsSync(hdr)) { copyFileSync(hdr, join(ENV_OUT, `${name}_1k.hdr`)); console.log(join(ENV_OUT, `${name}_1k.hdr`), kb(hdr)); }
}

// Scanned plants (Poly Haven CC0, 3d-studio/plants/<name>/<name>_1k.gltf) -> one .glb each, WebP textures, Draco geometry
const PLANT_OUT = join(OUT, 'plants');
mkdirSync(PLANT_OUT, { recursive: true });
for (const name of ['shrub_04']) {
  const src = join(SRC, 'plants', name, `${name}_1k.gltf`), tmp = join(PLANT_OUT, `${name}.tmp.glb`), to = join(PLANT_OUT, `${name}.glb`);
  if (!existsSync(src)) { console.warn('missing', src); continue; }
  cli('webp', src, tmp, '--quality', '82');
  cli('draco', tmp, to);
  rmSync(tmp);
  console.log(to, kb(to));
}

// Scanned furniture for the living and dining room the hero ends in (Poly Haven CC0, 3d-studio/furniture/<name>/<name>_1k.gltf)
const FURN_OUT = join(OUT, 'furniture');
mkdirSync(FURN_OUT, { recursive: true });
for (const name of ['sofa_02', 'mid_century_lounge_chair', 'modern_coffee_table_01', 'side_table_01', 'dining_table', 'dining_chair_02', 'modern_ceiling_lamp_01', 'potted_plant_02']) {
  const src = join(SRC, 'furniture', name, `${name}_1k.gltf`), tmp = join(FURN_OUT, `${name}.tmp.glb`), to = join(FURN_OUT, `${name}.glb`);
  if (!existsSync(src)) { console.warn('missing', src); continue; }
  cli('webp', src, tmp, '--quality', '82');
  cli('draco', tmp, to);
  rmSync(tmp);
  console.log(to, kb(to));
}
