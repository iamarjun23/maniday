// Loads a content snapshot into Firestore, replacing what is there (items missing from the file are deleted).
//   npm run content:seed                                  first load, from content/site-content.json
//   npm run content:seed -- path/to/older-snapshot.json   roll back to an earlier publish
// Every publish commits the live content to content/site-content.json, so `git log` on that file is the history:
//   git show <commit>:content/site-content.json > old.json && npm run content:seed -- old.json
// Asks for confirmation unless --yes is passed.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { admin } from './firebase-admin.mjs';
import { writeContent, PAGE_IDS, COLLECTION_IDS } from '../src/shared/lib/content-store.mjs';

const file = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'content/site-content.json';
const content = JSON.parse(readFileSync(file, 'utf8'));

const missing = [!content.settings?.site && 'settings.site', ...PAGE_IDS.filter(p => !content.pages?.[p]).map(p => `pages.${p}`),
  ...COLLECTION_IDS.filter(c => !Array.isArray(content[c])).map(c => c)].filter(Boolean);
if (missing.length) { console.error(`${file} is missing: ${missing.join(', ')}`); process.exit(1); }
const dupes = COLLECTION_IDS.flatMap(c => content[c].map(i => i.id).filter((id, i, all) => !id || all.indexOf(id) !== i).map(id => `${c}/${id || '(no id)'}`));
if (dupes.length) { console.error(`Missing or repeated ids: ${dupes.join(', ')}`); process.exit(1); }

const { db } = admin();
const target = process.env.FIRESTORE_EMULATOR_HOST ? `the emulator at ${process.env.FIRESTORE_EMULATOR_HOST}` : `project ${process.env.FIREBASE_PROJECT_ID}`;
if (!process.argv.includes('--yes')) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`Replace all site content in ${target} with ${file}? Type "yes": `);
  rl.close();
  if (answer.trim() !== 'yes') { console.log('Nothing changed.'); process.exit(0); }
}
const n = await writeContent(db, content, { by: 'seed-firestore' });
console.log(`Wrote ${n} documents to ${target}. Press Publish in the admin to put them live.`);
