// Writes the current Firestore content to a JSON file in the same shape as content/site-content.json.
//   npm run content:export                    -> content/site-content.json (what the publish workflow commits)
//   npm run content:export -- backup.json     -> any other file
import { writeFileSync } from 'node:fs';
import { admin } from './firebase-admin.mjs';
import { readContent, stripMeta } from '../src/shared/lib/content-store.mjs';

const file = process.argv[2] ?? 'content/site-content.json';
const { db } = admin();
const content = stripMeta(await readContent(db));
writeFileSync(file, JSON.stringify(content, null, 2) + '\n');
console.log(`Saved Firestore content to ${file}`);
