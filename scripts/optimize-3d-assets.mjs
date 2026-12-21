// Builds the web copies of the 3D assets into public/models from the raw sources in 3d-studio/.
//   3d-studio/floorplan.glb -> public/models/floorplan.glb, with its lightmaps and still as WebP
// Run after re-exporting the model from 3d-studio/floorplan.py:  npm run assets:3d
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SRC = '3d-studio', OUT = 'public/models';

mkdirSync(OUT, { recursive: true });
const kb = f => (statSync(f).size / 1024).toFixed(0) + ' KB';
const cli = (...args) => execFileSync(process.execPath, ['node_modules/@gltf-transform/cli/bin/cli.js', ...args], { stdio: 'inherit' });

// floorplan.glb (3d-studio/floorplan.py) for the "How we work" story: WebP textures and meshopt geometry (the story scene
// and tests/floorplan-glb.test.mjs decode meshopt), plus its three baked lightmaps and its still as WebP.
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
}
