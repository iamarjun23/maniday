// The floor plan model the story scene loads: every part the scene drives is there, and the section stays near budget.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const plan = JSON.parse(readFileSync('src/features/home/floorplan/floorplan.json', 'utf8'));
const FILES = ['public/models/floorplan.glb', 'public/models/floorplan-light.webp', 'public/models/floorplan-light-furnished.webp',
  'public/models/floorplan-light-furniture.webp', 'public/models/floorplan-still.webp'];

test('the model has a node for every wall, floor and item in the plan', async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(FILES[0]);
  const names = new Set(doc.getRoot().listNodes().map(n => n.getName()));
  const want = [...plan.walls.map((_, i) => `wall_${i}`), ...plan.floors.map(f => `floor_${f.id}`), ...plan.items.map(i => `item_${i.id}`)];
  for (const n of want) assert.ok(names.has(n), `missing node ${n}`);
});

test('model, lightmaps and still stay within the 5 MB target from the spec', () => {
  const total = FILES.reduce((s, f) => s + statSync(f).size, 0);
  assert.ok(total < 5 * 1024 * 1024, `${(total / 1048576).toFixed(2)} MB is over the spec's 5 MB target`);
});
