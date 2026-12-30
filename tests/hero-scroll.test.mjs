// The scroll film picks its frame from the scroll position alone, and every step points at a frame that exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { frameAt, stageAt, glide } from '../src/features/home/hero-scroll.js';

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

test('the steps use every image, in order', () => {
  assert.deepEqual([...new Set(seq.steps)], Array.from({ length: seq.images }, (_, i) => i));
});

test('build stages start at the first image, run in order and each has a name', () => {
  const words = readFileSync('src/shared/lib/i18n.ts', 'utf8');
  assert.equal(seq.stages[0][1], 0);
  seq.stages.forEach(([id, from], i) => {
    if (i) assert.ok(from > seq.stages[i - 1][1], id);
    assert.equal(stageAt(from, seq.stages), i);
    assert.equal(words.split(`film${id[0].toUpperCase()}${id.slice(1)}:`).length - 1, 2, `${id} in English and Kannada`);
  });
  assert.equal(stageAt(seq.images - 1, seq.stages), seq.stages.length - 1);
});

test('the playhead reaches the scroll position without overshooting, at any refresh rate', () => {
  for (const ms of [4, 8, 16, 33, 50]) {
    let p = 0, n = 0;
    while (p !== 1) { const q = glide(p, 1, ms); assert.ok(q > p && q <= 1); p = q; assert.ok(++n < 400); }
    assert.ok(n * ms < 1200, `${ms} ms: ${n * ms}`);
  }
});

test('no CSS rule sets both translate and transform: the production minifier drops translate', () => {
  const files = readdirSync('src', { recursive: true }).filter(f => f.endsWith('.css'));
  for (const f of files)
    for (const [rule] of readFileSync(`src/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\{[^{}]*\}/g))
      assert.ok(!(/[{;]\s*translate\s*:/.test(rule) && /[{;]\s*transform\s*:/.test(rule)), `${f}: ${rule.slice(0, 90)}`);
});

test('the 3D hero: stages run in order, are named, and the model file matches its index', async () => {
  const { STAGES, DOORS_AT, WELCOME_AT } = await import('../src/features/home/villa3d/stages.js');
  const words = readFileSync('src/shared/lib/i18n.ts', 'utf8');
  STAGES.forEach(([id, from], i) => {
    assert.ok(i === 0 ? from === 0 : from > STAGES[i - 1][1], id);
    assert.ok(words.includes(`film${id[0].toUpperCase()}${id.slice(1)}:`), id);
  });
  assert.ok(STAGES.at(-1)[1] < DOORS_AT && DOORS_AT < WELCOME_AT);
  const groups = JSON.parse(readFileSync('src/features/home/villa3d/villa.json', 'utf8')), size = readFileSync('public/villa3d/villa.bin').length;
  assert.equal(Math.max(...groups.map(g => g.q + g.n * 4)), size);
});
