// The admin screens: dashboard, editors for settings, pages and lists, enquiries inbox and publish history.
import { h, toast, fmtDate, slug } from './ui';
import { buildForm, validate } from './form';
import { blank, itemName, type Options } from './fields';
import type { Store, Doc, Publish, Enquiry } from './store';

export const PAGES: [string, string][] = [['home', 'Home'], ['services', 'Services'], ['projects', 'Projects'], ['academy', 'Academy'], ['about', 'About'], ['contact', 'Contact']];
export const LISTS: [string, string, string][] = [
  ['services', 'Services', 'The seven services: the Services page cards, the home page tiles and the footer.'],
  ['process', 'Process steps', 'Bhoomi puja to griha pravesha: the home page story and the Services page steps.'],
  ['projects', 'Projects', 'The portfolio. Tick "Show on the home page" to feature one there.'],
  ['courses', 'Courses', 'Academy short courses. A blank fee hides the price.'],
  ['team', 'Team', 'People on the About page, and the Academy instructors.'],
];

/** Set by an editor with unsaved changes, so navigation can ask first. */
export const dirty = { value: false };

const LAST_LIVE = (ps: Publish[]) => ps.find(p => p.status === 'live');
const STATUS: Record<Publish['status'], string> = { queued: 'Waiting to start…', building: 'Publishing… (usually 1–3 minutes)', live: 'Live', failed: 'Failed' };

async function selectContext(store: Store) {
  const [team, about] = await Promise.all([store.list('team'), store.getDoc('pages/about')]);
  const teamOpts: Options = team.map(m => ({ value: m.id!, label: m.name?.en ?? m.id }));
  const groups: Options = (about?.people?.groups ?? []).map((g: any) => ({ value: g.id, label: g.title?.en ?? g.id }));
  return { team: teamOpts, groups };
}

export function publishCard(store: Store) {
  const status = h('p', { class: 'pub-status' }, 'Loading…');
  const btn = h('button', { class: 'btn primary', type: 'button' }, 'Publish') as HTMLButtonElement;
  btn.addEventListener('click', async () => {
    if (dirty.value && !confirm('This page has unsaved changes, which will not be published. Publish anyway?')) return;
    btn.disabled = true;
    try { await store.publish(); toast('Publishing started. The site updates in 1–3 minutes.'); }
    catch (e) { toast((e as Error).message.replace(/^.*?: /, ''), 'error'); btn.disabled = false; }
  });
  const stop = store.watchPublishes(ps => {
    const latest = ps[0], live = LAST_LIVE(ps);
    const busy = latest && (latest.status === 'queued' || latest.status === 'building');
    btn.disabled = !!busy;
    status.replaceChildren(
      latest ? h('span', { class: `pill ${latest.status}` }, STATUS[latest.status]) : 'Never published',
      live ? ` Last live: ${fmtDate(live.finishedAt ?? live.createdAt)}` : '',
      latest?.status === 'failed' && latest.runUrl ? h('a', { href: latest.runUrl, target: '_blank', rel: 'noopener' }, ' See what went wrong') : '');
  });
  const card = h('section', { class: 'card publish' },
    h('h2', {}, 'Publish'), h('p', {}, 'Saving keeps your changes in the editor. Publish rebuilds the website with everything saved so far.'),
    status, btn);
  return { card, stop };
}

export async function dashboard(store: Store, main: HTMLElement) {
  const { card, stop } = publishCard(store);
  const enquiries = await store.listEnquiries();
  const fresh = enquiries.filter(e => e.status === 'new').length;
  main.replaceChildren(
    h('h1', {}, 'Dashboard'),
    h('div', { class: 'cards' },
      card,
      h('section', { class: 'card' }, h('h2', {}, 'Enquiries'), h('p', { class: 'big' }, String(fresh)), h('p', {}, fresh === 1 ? 'new call-back request' : 'new call-back requests'), h('a', { class: 'btn', href: '#/enquiries' }, 'Open the inbox')),
      h('section', { class: 'card' }, h('h2', {}, 'Edit'), h('ul', { class: 'links' },
        h('li', {}, h('a', { href: '#/settings' }, 'Phone, email, offices, menu and footer')),
        ...PAGES.map(([id, name]) => h('li', {}, h('a', { href: `#/page/${id}` }, `${name} page text`))),
        ...LISTS.map(([id, name]) => h('li', {}, h('a', { href: `#/list/${id}` }, name)))))),
  );
  return stop;
}

/** Edits one document: settings/site, pages/{id} or {collection}/{id}. */
export async function editor(store: Store, main: HTMLElement, path: string, title: string, back?: string) {
  const [doc, ctxBase] = await Promise.all([store.getDoc(path), selectContext(store)]);
  if (!doc) { main.replaceChildren(h('h1', {}, 'Not found'), h('p', {}, `${path} does not exist.`)); return; }
  const save = h('button', { class: 'btn primary', type: 'button', disabled: true }, 'Save') as HTMLButtonElement;
  const note = h('span', { class: 'save-note' }, '');
  const onChange = () => { dirty.value = true; save.disabled = false; note.textContent = 'Unsaved changes'; };
  save.addEventListener('click', async () => {
    const errors = validate(doc);
    if (errors.length) { toast(errors.slice(0, 3).join('. '), 'error'); return; }
    save.disabled = true; note.textContent = 'Saving…';
    try {
      await store.saveDoc(path, doc);
      dirty.value = false;
      note.textContent = 'Saved. Press Publish when you are ready to put it live.';
    } catch (e) { save.disabled = false; note.textContent = ''; toast(`Not saved: ${(e as Error).message}`, 'error'); }
  });
  main.replaceChildren(
    back ? h('a', { class: 'back', href: back }, '← Back to the list') : '',
    h('h1', {}, title),
    buildForm(doc, { store, ...ctxBase, onChange }),
    h('div', { class: 'savebar' }, save, note),
  );
}

export async function listView(store: Store, main: HTMLElement, name: string) {
  const meta = LISTS.find(l => l[0] === name);
  if (!meta) return;
  const items = await store.list(name);
  const rows = h('ol', { class: 'rows' });
  const saveQuiet = (d: Doc) => store.saveDoc(`${name}/${d.id}`, d);
  const draw = () => rows.replaceChildren(...items.map((d, i) => {
    const show = h('input', { type: 'checkbox', checked: d.visible !== false, 'aria-label': 'Shown on the site' }) as HTMLInputElement;
    show.addEventListener('change', async () => { d.visible = show.checked; await saveQuiet(d); toast(show.checked ? 'Shown. Publish to update the site.' : 'Hidden. Publish to update the site.'); });
    const move = async (dir: number) => {
      const j = i + dir, other = items[j];
      [d.order, other.order] = [other.order, d.order];
      [items[i], items[j]] = [items[j], items[i]];
      draw();
      await Promise.all([saveQuiet(d), saveQuiet(other)]);
    };
    return h('li', { class: d.visible === false ? 'hidden-item' : '' },
      h('span', { class: 'row-name' }, itemName(d)),
      h('label', { class: 'check' }, show, 'Shown'),
      h('button', { type: 'button', class: 'icon', title: 'Move up', disabled: i === 0, onclick: () => move(-1) }, '↑'),
      h('button', { type: 'button', class: 'icon', title: 'Move down', disabled: i === items.length - 1, onclick: () => move(1) }, '↓'),
      h('a', { class: 'btn small', href: `#/list/${name}/${d.id}` }, 'Edit'),
      h('button', { type: 'button', class: 'icon danger', title: 'Delete', onclick: async () => {
        if (!confirm(`Delete "${itemName(d)}"? This cannot be undone here (an earlier publish can be restored by the developer).`)) return;
        await store.deleteDoc(`${name}/${d.id}`);
        items.splice(i, 1); draw(); toast('Deleted. Publish to update the site.');
      } }, '×'));
  }));
  const add = h('button', { type: 'button', class: 'btn' }, '+ Add') as HTMLButtonElement;
  add.addEventListener('click', async () => {
    const title = prompt('Name of the new item (you can change it later):')?.trim();
    if (!title) return;
    let id = slug(title) || 'item', n = 2;
    while (items.some(x => x.id === id)) id = `${slug(title)}-${n++}`;
    const fresh: Doc = items.length ? blank(structuredClone(items[0])) : {};
    if (fresh.title) fresh.title.en = title; else if (fresh.name) fresh.name.en = title;
    Object.assign(fresh, { order: Math.max(0, ...items.map(x => x.order ?? 0)) + 1, visible: false });
    await store.saveDoc(`${name}/${id}`, fresh);
    toast('Added as hidden. Fill it in, tick "Shown", then Publish.');
    location.hash = `#/list/${name}/${id}`;
  });
  draw();
  main.replaceChildren(h('h1', {}, meta[1]), h('p', { class: 'lede' }, meta[2]), rows, add);
}

export async function enquiriesView(store: Store, main: HTMLElement) {
  const list = await store.listEnquiries();
  const STATUSES = ['new', 'called', 'quoted', 'won', 'closed'];
  const rows = list.map(e => {
    const status = h('select', {}, ...STATUSES.map(s => h('option', { value: s, selected: s === e.status }, s))) as HTMLSelectElement;
    const notes = h('textarea', { rows: 2, maxlength: 2000, placeholder: 'Notes' }) as HTMLTextAreaElement;
    notes.value = e.notes ?? '';
    const save = h('button', { type: 'button', class: 'btn small' }, 'Save') as HTMLButtonElement;
    save.addEventListener('click', async () => {
      try { await store.updateEnquiry(e.id, { status: status.value, notes: notes.value }); e.status = status.value; e.notes = notes.value; toast('Saved'); }
      catch (err) { toast(`Not saved: ${(err as Error).message}`, 'error'); }
    });
    return h('tr', { class: `st-${e.status}` },
      h('td', {}, fmtDate(e.createdAt)),
      h('td', {}, h('b', {}, e.name), h('br'), h('a', { href: `tel:${e.phone.replace(/\s/g, '')}` }, e.phone), e.email ? h('br') : '', e.email ? h('a', { href: `mailto:${e.email}` }, e.email) : ''),
      h('td', {}, e.service, e.locale === 'kn' ? ' (ಕನ್ನಡ)' : ''),
      h('td', { class: 'msg' }, e.message),
      h('td', {}, status, notes, save));
  });
  const csv = h('button', { type: 'button', class: 'btn' }, 'Download CSV');
  csv.addEventListener('click', () => downloadCsv(list));
  main.replaceChildren(
    h('h1', {}, 'Enquiries'),
    h('p', { class: 'lede' }, 'Call-back requests from the contact form, newest first. Each one is also emailed to the office.'),
    list.length ? h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ...['Received', 'Who', 'Needs', 'Message', 'Status and notes'].map(t => h('th', {}, t)))), h('tbody', {}, ...rows)) : h('p', {}, 'No enquiries yet.'),
    list.length ? csv : '');
}

function downloadCsv(list: Enquiry[]) {
  const cols: (keyof Enquiry)[] = ['createdAt', 'name', 'phone', 'email', 'service', 'message', 'status', 'notes', 'page', 'locale'];
  const cell = (v: unknown) => {
    let s = v instanceof Date ? v.toISOString() : String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`;   // stop spreadsheet formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };
  const text = [cols.join(','), ...list.map(e => cols.map(c => cell(e[c])).join(','))].join('\r\n');
  const a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' })), download: `enquiries-${new Date().toISOString().slice(0, 10)}.csv` }) as HTMLAnchorElement;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function publishesView(store: Store, main: HTMLElement) {
  const { card, stop: stopCard } = publishCard(store);
  const table = h('tbody');
  const stopList = store.watchPublishes(ps => table.replaceChildren(...ps.map(p => h('tr', {},
    h('td', {}, fmtDate(p.createdAt)), h('td', {}, p.by ?? ''), h('td', {}, h('span', { class: `pill ${p.status}` }, STATUS[p.status])),
    h('td', {}, p.finishedAt ? fmtDate(p.finishedAt) : ''), h('td', {}, p.error ?? '', p.runUrl ? h('a', { href: p.runUrl, target: '_blank', rel: 'noopener' }, ' Build log') : '')))));
  main.replaceChildren(h('h1', {}, 'Publish history'), card,
    h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ...['Started', 'By', 'Result', 'Finished', ''].map(t => h('th', {}, t)))), table));
  return () => { stopCard(); stopList(); };
}
