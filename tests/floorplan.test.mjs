// The floor plan's data and the logic the story scene and the walk mode share.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { phases, solidBoxes, blocked, slide, nearestFree } from '../src/features/home/floorplan/floorplan-logic.js';

const plan = JSON.parse(readFileSync('src/features/home/floorplan/floorplan.json', 'utf8'));
const B = solidBoxes(plan);

test('phases follow the cards', () => {
  assert.deepEqual(phases(0), { paper: 0, draw: 0, stamp: 0, rise: 0, furnish: 0 });
  assert.equal(phases(2).draw, 1); assert.equal(phases(1.5).draw, .5);
  assert.equal(phases(3).stamp, 1); assert.equal(phases(3).rise, 0);
  assert.equal(phases(5).rise, 1); assert.equal(phases(5).furnish, 0);
  assert.deepEqual(phases(6), { paper: 1, draw: 1, stamp: 1, rise: 1, furnish: 1 });
  assert.deepEqual(phases(99), phases(6)); assert.deepEqual(phases(-1), phases(0));
});

test('walls block, rooms and door gaps do not', () => {
  assert.ok(blocked(5.5, 1.5, B));        // wall between back bedrooms
  assert.ok(!blocked(5, 5.5, B));         // living room floor
  assert.ok(!blocked(4.25, 3.5, B));      // bedroom 2 door
  assert.ok(!blocked(4.75, 11, B));       // front entry
});

test('slide stops at a wall and keeps the free axis', () => {
  const p = slide(2, 3.0, .3, 1, B);
  assert.equal(p.x, 2.3); assert.ok(p.z < 3.5);
});

test('every tour stop inside the house is walkable, every item on the plot or its front garden', () => {
  for (const { pos } of plan.tour) if (pos[1] < 3) assert.ok(!blocked(pos[0], pos[2], B), String(pos));
  for (const i of plan.items) { const [a, b, c, d] = i.rect; assert.ok(a >= 0 && b >= 0 && c <= 11 && d <= (i.room === 'outside' ? 12 : 11) && a < c && b < d, i.id); }
  assert.equal(new Set(plan.items.map(i => i.id)).size, plan.items.length);
});

test('nearestFree moves a start point off a wall to the closest open floor', () => {
  assert.deepEqual(nearestFree(5, 5.5, B), { x: 5, z: 5.5 });   // already free: unchanged
  const p = nearestFree(5.5, 8.5, B);                            // on the master bedroom wall
  assert.ok(!blocked(p.x, p.z, B)); assert.ok(Math.hypot(p.x - 5.5, p.z - 8.5) < 1);
});
