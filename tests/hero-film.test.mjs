// The hero film's text cues are a pure function of the video's time, so replay and seeking always show the right text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cueState } from '../src/features/home/unused/hero-film.js';

const { cues } = JSON.parse(readFileSync('src/features/home/unused/hero-film.json', 'utf8'));

test('nothing is cued at the start', () => {
  assert.deepEqual(cueState(0, cues), { doorOpen: false, welcome: false, ended: false });
});

test('the doors open before the welcome shows', () => {
  assert.equal(cueState(cues.door_open + .1, cues).doorOpen, true);
  assert.equal(cueState(cues.door_open + .1, cues).welcome, false);
  assert.equal(cueState(cues.welcome, cues).welcome, true);
});

test('the end is cued at the last second', () => {
  assert.equal(cueState(cues.end, cues).ended, true);
  assert.equal(cueState(cues.end - .5, cues).ended, false);
});

test('replay: seeking back hides the welcome again (no memory of earlier calls)', () => {
  cueState(cues.welcome + .5, cues);
  assert.equal(cueState(2, cues).welcome, false);
});

test('bad times (NaN before metadata loads) cue nothing', () => {
  assert.deepEqual(cueState(NaN, cues), { doorOpen: false, welcome: false, ended: false });
});
