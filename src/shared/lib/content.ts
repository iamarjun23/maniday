// Build-time content loader. Pages call getContent(); nothing here ships to the browser.
//   CONTENT_SOURCE=firestore  read Firestore with the Admin SDK (the publish workflow sets this). Any failure stops
//                             the build, so a bad read can never deploy an empty or half-filled site.
//   anything else            read content/site-content.json (local development, or a build without credentials).
import seed from '../../../content/site-content.json';
import type { SiteContent } from './types';

let cached: Promise<SiteContent> | undefined;

async function fromFirestore(): Promise<SiteContent> {
  const { initializeApp, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const { readContent } = await import('./content-store.mjs');   // plain JS, shared with the Node scripts
  if (!getApps().length) initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
  return readContent(getFirestore()) as Promise<SiteContent>;
}

export function getContent(): Promise<SiteContent> {
  cached ??= process.env.CONTENT_SOURCE === 'firestore'
    ? fromFirestore()
    : Promise.resolve(structuredClone(seed) as SiteContent);
  return cached;
}

/** Visible items of a collection, in their saved order. */
export const shown = <T extends { visible: boolean; order: number }>(items: T[]): T[] =>
  items.filter(i => i.visible !== false).sort((a, b) => a.order - b.order);
