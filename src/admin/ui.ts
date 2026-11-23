// Tiny DOM helpers for the admin (no framework: the admin is small and only editors load it).

type Attrs = Record<string, any>;
type Child = Node | string | number | null | undefined | false;
const PROPS = new Set(['value', 'checked', 'selected', 'disabled', 'readOnly']);   // set as live properties, not attributes

/** h('button', { class: 'btn', onclick }, 'Save') */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K | string, attrs: Attrs = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (PROPS.has(k)) (el as any)[k] = v;
    else if (v != null && v !== false) el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export function toast(message: string, kind: 'ok' | 'error' = 'ok') {
  const el = h('div', { class: `toast ${kind}`, role: kind === 'error' ? 'alert' : 'status' }, message);
  document.body.append(el);
  setTimeout(() => el.remove(), kind === 'error' ? 7000 : 3500);
}

export const fmtDate = (d?: Date) => d ? d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

export const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60);
