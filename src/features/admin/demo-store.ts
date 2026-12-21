// In-memory stand-in for Firebase, seeded from content/site-content.json. Development only (/admin?demo on npm run dev):
// lets the forms, lists and publish flow be clicked through without a Firebase project. Nothing is saved.
import seed from '../../../content/site-content.json';
import type { Store, Doc, Publish, Enquiry } from './store';

export function demoStore(): Store {
  const docs = new Map<string, Doc>();
  const s = structuredClone(seed) as any;
  docs.set('settings/site', s.settings.site);
  for (const [id, page] of Object.entries(s.pages)) docs.set(`pages/${id}`, page as Doc);
  for (const c of ['services', 'process', 'projects', 'courses', 'team']) for (const item of s[c]) docs.set(`${c}/${item.id}`, item);
  const enquiries: Enquiry[] = [
    { id: 'e1', name: 'Asha K', phone: '+91 98450 12345', email: 'asha@example.com', service: 'walls', message: 'Compound wall for a 40x60 plot in Mudigere', page: '/contact?service=walls', locale: 'en', status: 'new', notes: '', createdAt: new Date(Date.now() - 3600e3) },
    { id: 'e2', name: 'Ravi S', phone: '9845098450', email: '', service: 'complete', message: '', page: '/contact', locale: 'en', status: 'called', notes: 'Site visit Saturday', createdAt: new Date(Date.now() - 86400e3) },
  ];
  let publishes: Publish[] = [{ id: 'p0', status: 'live', by: 'demo@manidhay.com', createdAt: new Date(Date.now() - 2 * 86400e3), finishedAt: new Date(Date.now() - 2 * 86400e3 + 150e3) }];
  const watchers = new Set<(p: Publish[]) => void>();
  const emit = () => watchers.forEach(cb => cb([...publishes]));
  const wait = (ms = 150) => new Promise(r => setTimeout(r, ms));

  return {
    demo: true,
    onAuth(cb) { setTimeout(() => cb({ email: 'demo@manidhay.com' }, true), 50); },
    async signIn() {}, async resetPassword() {}, async signOut() { location.href = '/admin'; },
    async getDoc(path) { await wait(); const d = docs.get(path); return d ? structuredClone({ ...d, id: path.split('/')[1] }) : null; },
    async list(c) {
      await wait();
      return [...docs.entries()].filter(([p]) => p.startsWith(c + '/')).map(([p, d]) => structuredClone({ ...d, id: p.split('/')[1] }) as Doc)
        .sort((x, y) => (x.order ?? 0) - (y.order ?? 0));
    },
    async saveDoc(path, data) { await wait(); const { id, ...rest } = data; docs.set(path, { ...structuredClone(rest), updatedAt: new Date() }); },
    async deleteDoc(path) { await wait(); docs.delete(path); },
    async listEnquiries() { await wait(); return structuredClone(enquiries); },
    async updateEnquiry(id, change) { await wait(); Object.assign(enquiries.find(e => e.id === id)!, change); },
    watchPublishes(cb) { watchers.add(cb); cb([...publishes]); return () => watchers.delete(cb); },
    async publish() {
      if (publishes.some(p => p.status === 'queued' || p.status === 'building')) throw new Error('A publish is already running.');
      const p: Publish = { id: 'p' + Date.now(), status: 'queued', by: 'demo@manidhay.com', createdAt: new Date() };
      publishes = [p, ...publishes]; emit();
      setTimeout(() => { p.status = 'building'; emit(); }, 1500);
      setTimeout(() => { p.status = 'live'; p.finishedAt = new Date(); emit(); }, 5000);
    },
    async upload(blob) { await wait(400); return URL.createObjectURL(blob); },
  };
}
