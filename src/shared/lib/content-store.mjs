// One content shape, three places: content/site-content.json, Firestore, and what the pages receive.
// Firestore layout:
//   settings/site                    site-wide settings
//   pages/{home|services|...}        the fixed text of each page
//   services|process|projects|courses|team/{id}   repeatable items, sorted by `order`
// Shared by the Astro build (src/shared/lib/content.ts) and the Node scripts (seed, export, publish).

export const PAGE_IDS = ['home', 'services', 'projects', 'academy', 'about', 'contact'];
export const COLLECTION_IDS = ['services', 'process', 'projects', 'courses', 'team'];

// Firestore Timestamps (updatedAt and friends) become ISO strings so the content stays plain JSON.
function plain(value) {
  if (value && typeof value.toDate === 'function') return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  return value;
}

/** Reads the whole site from Firestore. `db` is a firebase-admin Firestore instance. */
export async function readContent(db) {
  const settings = await db.doc('settings/site').get();
  if (!settings.exists) throw new Error('Firestore has no settings/site document. Seed it first: npm run content:seed');
  const pages = {};
  for (const id of PAGE_IDS) {
    const snap = await db.doc(`pages/${id}`).get();
    if (!snap.exists) throw new Error(`Firestore has no pages/${id} document.`);
    pages[id] = plain(snap.data());
  }
  const content = { settings: { site: plain(settings.data()) }, pages };
  for (const name of COLLECTION_IDS) {
    const snap = await db.collection(name).get();
    content[name] = snap.docs.map(d => ({ ...plain(d.data()), id: d.id })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }
  return content;
}

/**
 * Writes a full content snapshot to Firestore, replacing what is there.
 * Items missing from the snapshot are deleted, so the same call restores an older publish.
 */
export async function writeContent(db, content, { by = 'script' } = {}) {
  const stamp = { updatedAt: new Date(), updatedBy: by };
  const writes = [];
  writes.push(['set', db.doc('settings/site'), { ...content.settings.site, ...stamp }]);
  for (const id of PAGE_IDS) writes.push(['set', db.doc(`pages/${id}`), { ...content.pages[id], ...stamp }]);
  for (const name of COLLECTION_IDS) {
    const keep = new Set(content[name].map(item => item.id));
    for (const item of content[name]) {
      const { id, ...data } = item;
      writes.push(['set', db.collection(name).doc(id), { ...data, ...stamp }]);
    }
    const existing = await db.collection(name).listDocuments();
    for (const ref of existing) if (!keep.has(ref.id)) writes.push(['delete', ref]);
  }
  // Firestore batches hold at most 500 writes
  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    for (const [op, ref, data] of writes.slice(i, i + 400)) op === 'set' ? batch.set(ref, data) : batch.delete(ref);
    await batch.commit();
  }
  return writes.length;
}

/** Drops bookkeeping fields so two snapshots can be compared or committed cleanly. */
export function stripMeta(content) {
  const drop = obj => { const { updatedAt, updatedBy, ...rest } = obj; return rest; };
  const out = { settings: { site: drop(content.settings.site) }, pages: {} };
  for (const id of PAGE_IDS) out.pages[id] = drop(content.pages[id]);
  for (const name of COLLECTION_IDS) out[name] = content[name].map(drop);
  return out;
}
