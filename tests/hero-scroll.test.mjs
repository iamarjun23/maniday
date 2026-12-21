// The scroll film picks its frame from the scroll position alone, and every step points at a frame that exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { frameAt } from '../src/features/home/hero-scroll.js';

const seq = JSON.parse(readFileSync('src/features/home/hero-scroll.json', 'utf8'));

test('the top of the runway shows the first frame, the bottom the last', () => {
  assert.equal(frameAt(0, seq.steps), seq.steps[0]);
  assert.equal(frameAt(1, seq.steps), seq.steps.at(-1));
});

test('scrolling past either end, or a bad value, stays on a real frame', () => {
  assert.equal(frameAt(-.4, seq.steps), seq.steps[0]);
  assert.equal(frameAt(2, seq.steps), seq.steps.at(-1));
  assert.equal(frameAt(NaN, seq.steps), seq.steps[0]);
});

test('frames never run backwards as the visitor scrolls down', () => {
  let last = -1;
  for (let p = 0; p <= 1; p += .001) { const f = frameAt(p, seq.steps); assert.ok(f >= last); last = f; }
});

test('every frame the steps name exists in every set', () => {
  for (const set of ['wide', 'tall'])
    for (let i = 0; i < seq.images; i++) assert.ok(existsSync(`public/hero/seq/${set}/${String(i).padStart(3, '0')}.webp`), `${set} ${i}`);
});
