// Admin entry: sign-in, the admin check, the sidebar and a small hash router (#/page/home, #/list/team/sagar …).
import { h, toast } from './ui';
import { firebaseStore, type Store } from './store';
import { PAGES, LISTS, dirty, dashboard, editor, listView, enquiriesView, publishesView } from './views';

const app = document.getElementById('app')!;

async function getStore(): Promise<Store> {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
    const { demoStore } = await import('./demo-store');
    return demoStore();
  }
  return firebaseStore();
}

function signInScreen(store: Store, message = '') {
  const email = h('input', { type: 'email', required: true, autocomplete: 'username' }) as HTMLInputElement;
  const password = h('input', { type: 'password', required: true, autocomplete: 'current-password' }) as HTMLInputElement;
  const error = h('p', { class: 'error', role: 'alert' }, message);
  const form = h('form', { class: 'signin card' },
    h('h1', {}, 'Manidhay site editor'),
    h('label', { class: 'field' }, h('span', {}, 'Email'), email),
    h('label', { class: 'field' }, h('span', {}, 'Password'), password),
    error,
    h('button', { class: 'btn primary', type: 'submit' }, 'Sign in'),
    h('button', { class: 'linkish', type: 'button', onclick: async () => {
      if (!email.value) { error.textContent = 'Type your email first, then press this again.'; return; }
      await store.resetPassword(email.value).catch(() => {});
      error.textContent = 'If that email has an account, a reset link is on its way.';
    } }, 'Forgot password?'));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    error.textContent = '';
    try { await store.signIn(email.value, password.value); }
    catch { error.textContent = 'That email and password did not match.'; }
  });
  app.replaceChildren(form);
  email.focus();
}

function shell(store: Store, email: string) {
  const main = h('main', { id: 'main', tabindex: '-1' });
  const nav = h('nav', { class: 'side', 'aria-label': 'Admin' },
    h('a', { href: '#/' }, 'Dashboard'),
    h('a', { href: '#/settings' }, 'Site settings'),
    h('p', { class: 'nav-h' }, 'Pages'), ...PAGES.map(([id, name]) => h('a', { href: `#/page/${id}` }, name)),
    h('p', { class: 'nav-h' }, 'Lists'), ...LISTS.map(([id, name]) => h('a', { href: `#/list/${id}` }, name)),
    h('p', { class: 'nav-h' }, 'Inbox'), h('a', { href: '#/enquiries' }, 'Enquiries'), h('a', { href: '#/publishes' }, 'Publish history'));
  app.replaceChildren(
    h('header', { class: 'bar' },
      h('b', {}, 'Manidhay site editor'), store.demo ? h('span', { class: 'pill queued' }, 'Demo: nothing is saved') : '',
      h('span', { class: 'who' }, email),
      h('a', { href: '/', target: '_blank', rel: 'noopener' }, 'View site'),
      h('button', { class: 'linkish', type: 'button', onclick: () => store.signOut() }, 'Sign out')),
    h('div', { class: 'layout' }, nav, main));

  let stop: (() => void) | void;
  let current = location.hash;
  const route = async () => {
    if (dirty.value && location.hash !== current && !confirm('You have unsaved changes. Leave without saving?')) {
      history.replaceState(null, '', current); return;
    }
    dirty.value = false; current = location.hash;
    stop?.(); stop = undefined;
    const [, kind, a, b] = location.hash.replace(/^#\/?/, '#/').split('/');
    nav.querySelectorAll('a').forEach(l => l.toggleAttribute('aria-current', l.getAttribute('href') === (location.hash || '#/')));
    main.replaceChildren(h('p', { class: 'loading' }, 'Loading…'));
    try {
      if (!kind) stop = await dashboard(store, main);
      else if (kind === 'settings') await editor(store, main, 'settings/site', 'Site settings');
      else if (kind === 'page' && a) await editor(store, main, `pages/${a}`, `${PAGES.find(p => p[0] === a)?.[1] ?? a} page`);
      else if (kind === 'list' && a && b) await editor(store, main, `${a}/${b}`, LISTS.find(l => l[0] === a)?.[1].replace(/s$/, '') ?? a, `#/list/${a}`);
      else if (kind === 'list' && a) await listView(store, main, a);
      else if (kind === 'enquiries') await enquiriesView(store, main);
      else if (kind === 'publishes') stop = publishesView(store, main);
      main.focus({ preventScroll: true });
    } catch (e) {
      main.replaceChildren(h('h1', {}, 'Something went wrong'), h('p', {}, (e as Error).message));
    }
  };
  addEventListener('hashchange', route);
  addEventListener('beforeunload', e => { if (dirty.value) e.preventDefault(); });
  route();
}

getStore().then(store => {
  store.onAuth((user, isAdmin) => {
    if (!user) return signInScreen(store);
    if (!isAdmin) {
      app.replaceChildren(h('div', { class: 'card signin' },
        h('h1', {}, 'Not an editor'),
        h('p', {}, `${user.email} can sign in, but is not an editor of this site yet. Ask the site owner to add you, then sign in again.`),
        h('button', { class: 'btn', type: 'button', onclick: () => store.signOut() }, 'Sign out')));
      return;
    }
    shell(store, user.email);
  });
}).catch(e => {
  app.replaceChildren(h('div', { class: 'card signin' }, h('h1', {}, 'Site editor unavailable'), h('p', {}, (e as Error).message)));
  toast((e as Error).message, 'error');
});
