// Admin SDK setup shared by the scripts. Credentials come from Application Default Credentials:
//   locally:  gcloud auth application-default login   (or GOOGLE_APPLICATION_CREDENTIALS=path/to/key.json)
//   in CI:    google-github-actions/auth
// FIREBASE_PROJECT_ID picks the project; FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 points at the emulator instead.
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

export function admin() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) {
    console.error('Set FIREBASE_PROJECT_ID (the Firebase project id, e.g. manidhay-site).');
    process.exit(1);
  }
  if (!getApps().length) initializeApp({ projectId });
  return { db: getFirestore(), auth: getAuth() };
}
