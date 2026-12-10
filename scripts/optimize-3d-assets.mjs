// Builds the web copies of the 3D assets into public/models from the raw sources in models/.
//   models/house.glb  -> public/models/house.glb   (embedded textures resized to 1024 px and re-encoded as WebP)
//   models/tex/*.jpg  -> public/models/textures/*.webp (only the maps the scenes load; diffuse 1024 px, others 512 px)
// Geometry is left alone: it is already Draco-compressed, and the hero script cuts the door out of the
// ground-floor mesh by vertex position, which re-quantising would break.
// Run after re-exporting the model from models/house.py:  npm run assets:3d
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SRC = 'models', OUT = 'public/models', TEX_OUT = join(OUT, 'textures');
// the materials index.html's scenes load at runtime: story house (plaster, woods, stone) and hero street (grass, asphalt)
const RUNTIME_TEXTURES = ['white_plaster_rough_01', 'fine_grained_wood', 'dark_wood', 'stacked_stone_wall', 'aerial_grass_rock', 'clean_asphalt'];
const MAPS = { diffuse: 1024, nor_gl: 512, rough: 512 };

mkdirSync(TEX_OUT, { recursive: true });
const kb = f => (statSync(f).size / 1024).toFixed(0) + ' KB';
const cli = (...args) => execFileSync(process.execPath, ['node_modules/@gltf-transform/cli/bin/cli.js', ...args], { stdio: 'inherit' });

// floorplan.glb (models/floorplan.py) for the "How we work" story: WebP textures and meshopt geometry (the story scene
// and tests/floorplan-glb.test.mjs decode meshopt), plus its three baked lightmaps and its still as WebP.
// `npm run assets:3d -- floorplan` does only this and leaves the other models alone.
{
  const src = join(SRC, 'floorplan.glb');
  if (!existsSync(src)) console.warn('missing', src);
  else {
    const tmp = join(OUT, 'floorplan.tmp.glb'), tmp2 = join(OUT, 'floorplan.tmp2.glb'), to = join(OUT, 'floorplan.glb');
    cli('resize', src, tmp, '--width', '1024', '--height', '1024');
    cli('webp', tmp, tmp2, '--quality', '82');
    cli('meshopt', tmp2, to);
    for (const f of [tmp, tmp2]) rmSync(f);
    for (const l of ['floorplan-light', 'floorplan-light-furnished', 'floorplan-light-furniture']) await sharp(join(SRC, l + '.png')).webp({ quality: 90 }).toFile(join(OUT, l + '.webp'));
    await sharp(join(SRC, 'renders', 'floorplan-still.png')).webp({ quality: 80 }).toFile(join(OUT, 'floorplan-still.webp'));
    for (const f of ['floorplan.glb', 'floorplan-light.webp', 'floorplan-light-furnished.webp', 'floorplan-light-furniture.webp', 'floorplan-still.webp']) console.log(f, kb(join(OUT, f)));
  }
  if (process.argv[2] === 'floorplan') process.exit(0);
}

const tmp = join(OUT, 'house.tmp.glb'), tmp2 = join(OUT, 'house.tmp2.glb');
cli('resize', join(SRC, 'house.glb'), tmp, '--width', '1024', '--height', '1024');
cli('webp', tmp, tmp2, '--quality', '82');
// Draco again: it decodes back to float positions in the same space, so the door cut still lines up
cli('draco', tmp2, join(OUT, 'house.glb'));
for (const f of [tmp, tmp2]) rmSync(f);
console.log('house.glb', kb(join(SRC, 'house.glb')), '->', kb(join(OUT, 'house.glb')));

for (const name of RUNTIME_TEXTURES) for (const [map, size] of Object.entries(MAPS)) {
  const from = join(SRC, 'tex', `${name}_${map}.jpg`), to = join(TEX_OUT, `${name}_${map}.webp`);
  if (!existsSync(from)) { console.warn('missing', from); continue; }
  // normal and roughness maps are data, not colour: keep them lossless-ish so lighting doesn't band
  await sharp(from).resize(size, size, { fit: 'inside' }).webp({ quality: map === 'diffuse' ? 80 : 90 }).toFile(to);
  console.log(to, kb(from), '->', kb(to));
}
