// Builds an editing form from a document's own shape and edits that object in place.
//   { en, kn }        -> English and Kannada boxes side by side, with a length counter
//   { src, alt, ... } -> photo picker (resized to WebP in the browser before upload) and alt text
//   arrays            -> repeatable items with add, remove and move up/down
//   objects           -> a titled group of the fields inside
import { h, toast } from './ui';
import { HIDDEN, MULTI, REQUIRED, TEMPLATES, blank, isLong, isPhoto, isText, label, limitFor, selectOptions, type Options } from './fields';
import { prepareImage } from './image';
import type { Store } from './store';

export interface FormContext { store: Store; team: Options; groups: Options; onChange: () => void }

// photos committed with the site (src/assets/images) are shown by their bundled URL
const localImages = import.meta.glob<string>('../../assets/images/**/*.{jpg,jpeg,png,webp}', { eager: true, query: '?url', import: 'default' });
const previewUrl = (src: string) => (/^(https?:|blob:)/.test(src) ? src : localImages[`../../assets/images/${src}`] ?? '');

export function buildForm(doc: Record<string, any>, ctx: FormContext): HTMLElement {
  const root = h('div', { class: 'form-root' });
  for (const key of Object.keys(doc)) if (!HIDDEN.has(key)) root.append(field(doc, key, '', ctx));
  return root;
}

function field(obj: any, key: string | number, parentKey: string, ctx: FormContext): HTMLElement {
  const value = obj[key];
  const name = typeof key === 'number' ? parentKey : key;
  const title = typeof key === 'number' ? '' : label(key);

  if (isText(value)) return textField(value, title, name, parentKey, ctx);
  if (isPhoto(value)) return photoField(value, title, ctx);
  if (Array.isArray(value)) {
    if (MULTI[name]) return multiField(obj, name, ctx);
    return listField(value, name, title, ctx);
  }
  if (value && typeof value === 'object') {
    const box = h('fieldset', { class: 'group' }, title && h('legend', {}, title));
    for (const k of Object.keys(value)) if (!HIDDEN.has(k)) box.append(field(value, k, name, ctx));
    return box;
  }
  if (typeof value === 'boolean') {
    const input = h('input', { type: 'checkbox', checked: value }) as HTMLInputElement;
    input.addEventListener('change', () => { obj[key] = input.checked; ctx.onChange(); });
    return h('label', { class: 'check' }, input, title);
  }
  if (typeof value === 'number') {
    const input = h('input', { type: 'number', value: String(value), step: 'any' }) as HTMLInputElement;
    input.addEventListener('input', () => { obj[key] = Number(input.value) || 0; ctx.onChange(); });
    return h('label', { class: 'field' }, h('span', {}, title), input);
  }
  // plain string
  const opts = selectOptions(name, ctx);
  if (opts) {
    const sel = h('select', {}, ...opts.map(o => h('option', { value: o.value, selected: o.value === value }, o.label))) as HTMLSelectElement;
    if (value && !opts.some(o => o.value === value)) sel.prepend(h('option', { value, selected: true }, `${value} (not in list)`));
    sel.addEventListener('change', () => { obj[key] = sel.value; ctx.onChange(); });
    return h('label', { class: 'field' }, h('span', {}, title), sel);
  }
  const readOnly = name === 'value' && value !== '';   // form option values are referenced by links (?service=…)
  const input = h(isLong(name) ? 'textarea' : 'input', { value: value ?? '', readOnly }) as HTMLInputElement;
  if (input instanceof HTMLTextAreaElement) input.value = value ?? '';
  input.addEventListener('input', () => { obj[key] = input.value; ctx.onChange(); });
  const hint = /href$/i.test(name) ? h('small', {}, 'A page like /contact or /contact?service=walls, a #section, or a full https:// link.') : null;
  return h('label', { class: 'field' }, h('span', {}, title), input, hint);
}

function textField(text: { en: string; kn?: string }, title: string, name: string, parentKey: string, ctx: FormContext) {
  const max = limitFor(name, parentKey);
  const long = isLong(name) || isLong(parentKey);
  const box = h('div', { class: 'bi' + (REQUIRED.has(name) ? ' required' : '') }, title && h('span', { class: 'bi-title' }, title));
  for (const lang of ['en', 'kn'] as const) {
    const input = h(long ? 'textarea' : 'input', { lang, 'aria-label': `${title || name} (${label(lang)})` }) as HTMLInputElement;
    input.value = text[lang] ?? '';
    const count = h('small', { class: 'count' });
    const update = () => {
      const n = input.value.length;
      count.textContent = max ? `${n} / ${max}` : '';
      count.classList.toggle('over', !!max && n > max);
    };
    input.addEventListener('input', () => { text[lang] = input.value; update(); ctx.onChange(); });
    update();
    box.append(h('label', { class: `lang-${lang}` }, h('span', {}, label(lang)), input, count));
  }
  if (name !== 'en') box.append(h('p', { class: 'tip' }, 'Put *asterisks* around words to show them in gold italics.'));
  return box;
}

function photoField(photo: { src: string; alt: { en: string; kn?: string }; width?: number; height?: number }, title: string, ctx: FormContext) {
  const img = h('img', { alt: '', src: previewUrl(photo.src) }) as HTMLImageElement;
  const status = h('small', {}, photo.src ? '' : 'No photo yet');
  const file = h('input', { type: 'file', accept: 'image/*' }) as HTMLInputElement;
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    status.textContent = 'Resizing and uploading…';
    try {
      const { blob, width, height } = await prepareImage(f);
      const url = await ctx.store.upload(blob, 'webp');
      Object.assign(photo, { src: url, width, height });
      img.src = previewUrl(url);
      status.textContent = `Uploaded (${width}×${height}, ${Math.round(blob.size / 1024)} KB)`;
      ctx.onChange();
    } catch (e) {
      status.textContent = '';
      toast(`Upload failed: ${(e as Error).message}`, 'error');
    }
    file.value = '';
  });
  const box = h('fieldset', { class: 'group photo' }, h('legend', {}, title || 'Photo'),
    h('div', { class: 'photo-row' }, img, h('div', {}, h('label', { class: 'btn small' }, 'Choose a new photo', file), status)));
  box.append(textField(photo.alt, label('alt'), 'alt', '', ctx));
  return box;
}

function multiField(obj: any, key: string, ctx: FormContext) {
  const chosen = new Set<string>(obj[key]);
  const box = h('fieldset', { class: 'group' }, h('legend', {}, label(key)));
  for (const o of MULTI[key]) {
    const input = h('input', { type: 'checkbox', checked: chosen.has(o.value) }) as HTMLInputElement;
    input.addEventListener('change', () => {
      input.checked ? chosen.add(o.value) : chosen.delete(o.value);
      obj[key] = MULTI[key].map(x => x.value).filter(v => chosen.has(v));
      ctx.onChange();
    });
    box.append(h('label', { class: 'check' }, input, o.label));
  }
  return box;
}

function listField(list: any[], name: string, title: string, ctx: FormContext) {
  const box = h('fieldset', { class: 'group list' }, h('legend', {}, `${title} (${list.length})`));
  const items = h('ol', { class: 'items' });
  const draw = () => {
    items.replaceChildren(...list.map((_, i) => {
      const tools = h('div', { class: 'item-tools' },
        h('button', { type: 'button', class: 'icon', title: 'Move up', disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
        h('button', { type: 'button', class: 'icon', title: 'Move down', disabled: i === list.length - 1, onclick: () => move(i, 1) }, '↓'),
        h('button', { type: 'button', class: 'icon danger', title: 'Remove', onclick: () => { if (confirm('Remove this item?')) { list.splice(i, 1); changed(); } } }, '×'));
      return h('li', {}, tools, field(list, i, name, ctx));
    }));
    box.querySelector('legend')!.textContent = `${title} (${list.length})`;
  };
  const changed = () => { draw(); ctx.onChange(); };
  const move = (i: number, d: number) => { [list[i], list[i + d]] = [list[i + d], list[i]]; changed(); };
  const add = h('button', { type: 'button', class: 'btn small', onclick: () => {
    list.push(list.length ? blank(structuredClone(list[0])) : (TEMPLATES[name]?.() ?? { en: '', kn: '' }));
    changed();
  } }, '+ Add');
  draw();
  box.append(items, add);
  return box;
}

/** Problems that block saving: required English text left blank. */
export function validate(doc: Record<string, any>): string[] {
  const errors: string[] = [];
  const walk = (v: any, path: string) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path} → ${i + 1}`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
      if (REQUIRED.has(k) && isText(x) && !x.en.trim()) errors.push(`${path ? path + ' → ' : ''}${label(k)} (English) is empty`);
      else if (!HIDDEN.has(k)) walk(x, path ? `${path} → ${label(k)}` : label(k));
    }
  };
  walk(doc, '');
  return errors;
}
