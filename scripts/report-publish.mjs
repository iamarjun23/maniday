// Used by .github/workflows/publish-site.yml to keep the admin's publish status current.
//   node scripts/report-publish.mjs building|live|failed
// PUBLISH_ID comes from the admin's Publish button; a run started by hand on GitHub creates its own record.
// The id is written to $GITHUB_ENV so later steps update the same record.
import { appendFileSync } from 'node:fs';
import { FieldValue } from 'firebase-admin/firestore';
import { admin } from './firebase-admin.mjs';

const status = process.argv[2];
if (!['building', 'live', 'failed'].includes(status)) { console.error('status must be building, live or failed'); process.exit(1); }

const { db } = admin();
const runUrl = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : '';
let id = process.env.PUBLISH_ID;
if (!id) {
  const ref = await db.collection('publishes').add({ status, by: `GitHub (${process.env.GITHUB_ACTOR ?? 'manual'})`, createdAt: FieldValue.serverTimestamp() });
  id = ref.id;
  if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `PUBLISH_ID=${id}\n`);
}
const update = { status, runUrl };
if (status === 'building') update.startedAt = FieldValue.serverTimestamp();
else update.finishedAt = FieldValue.serverTimestamp();
if (status === 'live') update.commit = process.env.GITHUB_SHA ?? '';
await db.doc(`publishes/${id}`).set(update, { merge: true });
console.log(`publishes/${id}: ${status}`);
