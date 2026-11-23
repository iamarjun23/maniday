// Checks the content file every build and every rollback depends on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { PAGE_IDS, COLLECTION_IDS, stripMeta } from '../src/lib/content-store.mjs';

const content = JSON.parse(readFileSync('content/site-content.json', 'utf8'));

test('has settings, all six pages and every collection', () => {
  assert.ok(content.settings.site);
  for (const id of PAGE_IDS) assert.ok(content.pages[id]?.seo, `pages.${id}.seo`);
  for (const c of COLLECTION_IDS) assert.ok(Array.isArray(content[c]) && content[c].length, c);
});

test('ids are unique and every item has an order', () => {
  for (const c of COLLECTION_IDS) {
    const ids = content[c].map(i => i.id);
    assert.equal(new Set(ids).size, ids.length, `${c} ids`);
    for (const i of content[c]) assert.equal(typeof i.order, 'number', `${c}/${i.id} order`);
  }
});

test('every local photo exists and every course instructor is on the team', () => {
  const photos = [];
  JSON.stringify(content, (k, v) => { if (k === 'src' && typeof v === 'string') photos.push(v); return v; });
  for (const src of photos) if (!/^https?:/.test(src)) assert.ok(existsSync(`src/assets/images/${src}`), src);
  const team = new Set(content.team.map(m => m.id));
  for (const c of content.courses) assert.ok(team.has(c.instructor), `${c.id} instructor ${c.instructor}`);
});

test('no hotlinked images remain', () => {
  const raw = readFileSync('content/site-content.json', 'utf8');
  assert.doesNotMatch(raw, /wp-content|pexels\.com/);
});

test('stripMeta drops bookkeeping fields only', () => {
  const withMeta = structuredClone(content);
  withMeta.settings.site.updatedAt = 'x';
  withMeta.team[0].updatedBy = 'y';
  assert.deepEqual(stripMeta(withMeta), stripMeta(content));
  assert.equal(stripMeta(withMeta).team[0].name.en, content.team[0].name.en);
});
