// The admin's only door to data. FirebaseStore talks to Auth, Firestore, Storage and Functions;
// demo-store.ts implements the same interface in memory for local development (npm run dev, then /admin?demo).
import type { FirebaseApp } from 'firebase/app';

export type Doc = Record<string, any> & { id?: string };
export interface Publish { id: string; status: 'queued' | 'building' | 'live' | 'failed'; by?: string; createdAt?: Date; finishedAt?: Date; runUrl?: string; error?: string }
export interface Enquiry { id: string; name: string; phone: string; email: string; service: string; message: string; page: string; locale: string; status: string; notes: string; createdAt?: Date }

export interface Store {
  readonly demo: boolean;
  onAuth(cb: (user: { email: string } | null, isAdmin: boolean) => void): void;
  signIn(email: string, password: string): Promise<void>;
  resetPassword(email: string): Promise<void>;
  signOut(): Promise<void>;
  getDoc(path: string): Promise<Doc | null>;
  list(collection: string): Promise<Doc[]>;
  saveDoc(path: string, data: Doc): Promise<void>;
  deleteDoc(path: string): Promise<void>;
  listEnquiries(): Promise<Enquiry[]>;
  updateEnquiry(id: string, change: { status: string; notes: string }): Promise<void>;
  watchPublishes(cb: (items: Publish[]) => void): () => void;
  publish(): Promise<void>;
  /** Uploads an already-resized image and returns its download URL. */
  upload(blob: Blob, ext: string): Promise<string>;
}

const toDate = (v: any): Date | undefined => (v && typeof v.toDate === 'function' ? v.toDate() : v instanceof Date ? v : undefined);

export async function firebaseStore(): Promise<Store> {
  const env = import.meta.env;
  const config = {
    apiKey: env.PUBLIC_FIREBASE_API_KEY,
    authDomain: env.PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: env.PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: env.PUBLIC_FIREBASE_STORAGE_BUCKET,
    appId: env.PUBLIC_FIREBASE_APP_ID,
  };
  if (!config.apiKey || !config.projectId) throw new Error('The admin is not configured: set the PUBLIC_FIREBASE_* values (docs/SETUP.md).');

  const [{ initializeApp }, auth, fs, st, fn] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore'), import('firebase/storage'), import('firebase/functions'),
  ]);
  const app: FirebaseApp = initializeApp(config);
  const a = auth.getAuth(app), db = fs.getFirestore(app), storage = st.getStorage(app);
  const functions = fn.getFunctions(app, 'asia-south1');
  const who = () => a.currentUser?.email ?? 'unknown';

  return {
    demo: false,
    onAuth(cb) {
      auth.onAuthStateChanged(a, async user => {
        if (!user) return cb(null, false);
        const token = await user.getIdTokenResult(true);
        cb({ email: user.email ?? '' }, token.claims.admin === true);
      });
    },
    async signIn(email, password) { await auth.signInWithEmailAndPassword(a, email, password); },
    async resetPassword(email) { await auth.sendPasswordResetEmail(a, email); },
    async signOut() { await auth.signOut(a); },
    async getDoc(path) {
      const snap = await fs.getDoc(fs.doc(db, path));
      return snap.exists() ? { ...snap.data(), id: snap.id } : null;
    },
    async list(collection) {
      const snap = await fs.getDocs(fs.collection(db, collection));
      return snap.docs.map(d => ({ ...d.data(), id: d.id }) as Doc).sort((x, y) => (x.order ?? 0) - (y.order ?? 0));
    },
    async saveDoc(path, data) {
      const { id, ...rest } = data;
      await fs.setDoc(fs.doc(db, path), { ...rest, updatedAt: fs.serverTimestamp(), updatedBy: who() });
    },
    async deleteDoc(path) { await fs.deleteDoc(fs.doc(db, path)); },
    async listEnquiries() {
      const snap = await fs.getDocs(fs.query(fs.collection(db, 'enquiries'), fs.orderBy('createdAt', 'desc'), fs.limit(500)));
      return snap.docs.map(d => ({ ...(d.data() as Enquiry), id: d.id, createdAt: toDate(d.get('createdAt')) }));
    },
    async updateEnquiry(id, change) {
      await fs.updateDoc(fs.doc(db, `enquiries/${id}`), { ...change, updatedAt: fs.serverTimestamp(), updatedBy: who() });
    },
    watchPublishes(cb) {
      const q = fs.query(fs.collection(db, 'publishes'), fs.orderBy('createdAt', 'desc'), fs.limit(20));
      return fs.onSnapshot(q, snap => cb(snap.docs.map(d => ({
        ...(d.data() as Publish), id: d.id, createdAt: toDate(d.get('createdAt')), finishedAt: toDate(d.get('finishedAt')),
      }))));
    },
    async publish() { await fn.httpsCallable(functions, 'publishSite')(); },
    async upload(blob, ext) {
      const now = new Date();
      const path = `uploads/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.${ext}`;
      const ref = st.ref(storage, path);
      await st.uploadBytes(ref, blob, { contentType: blob.type, cacheControl: 'public, max-age=31536000' });
      return st.getDownloadURL(ref);
    },
  };
}
