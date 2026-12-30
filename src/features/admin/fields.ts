// How the admin shows each field. Forms are built from the documents themselves (src/features/admin/form.ts), so every field
// in Firestore is editable without listing it here; this file only adds friendlier labels, dropdowns, long-text boxes,
// length limits and templates for adding list items.
import { ICONS } from '../../shared/lib/icons';

export type Options = { value: string; label: string }[];

/** Fields managed elsewhere in the UI (order arrows, show/hide switch) or by the system. */
export const HIDDEN = new Set(['id', 'order', 'visible', 'updatedAt', 'updatedBy']);

const LABELS: Record<string, string> = {
  en: 'English', kn: 'ಕನ್ನಡ Kannada (optional)', href: 'Link', src: 'Image', alt: 'Alt text (describe the photo)',
  seo: 'Search and sharing', title: 'Title', shareTitle: 'Title when shared on WhatsApp / Facebook', shareDescription: 'Description when shared',
  phone: 'Phone (for the call link, e.g. +919986470846)', phoneDisplay: 'Phone as shown', whatsapp: 'WhatsApp number (blank hides it)',
  whatsappDisplay: 'WhatsApp as shown', mapQuery: 'Map search text (blank: no map link)', kannadaEnabled: 'Publish the Kannada pages (/kn)',
  quoteCta: '"Get a quote" button', nav: 'Main menu', tile: 'Home page tile', primaryButton: 'Main button', secondaryButton: 'Second button (blank hides it)',
  tone: 'Card colour', icon: 'Icon', decoration: 'Extra graphic', railLabel: 'Short label (progress bar)', shortSummary: 'One line (Services page)',
  summary: 'Summary', shortTitle: 'Short name (footer, home tile)', audience: 'Who it is for', photoCaption: 'Photo caption (optional)',
  ongoing: 'Under construction', home: 'On the home page', featured: 'Show on the home page', layout: 'Tile shape', homePriceNote: 'Price note (home page)',
  fee: 'Fee (blank hides the price)', price: 'Price (blank hides it)', audiences: 'Shown under these tabs', instructor: 'Instructor',
  academyRole: 'Role shown on the Academy page', showOnAcademy: 'Show as an Academy instructor', group: 'Group on the About page',
  tint: 'Portrait background',initials: 'Initials (shown while the photo loads)', learn: 'What you will learn', checklist: 'Checklist',
  ctaHref: 'Button link', primaryHref: 'Main button link', secondaryHref: 'Second button link', wholeProjectHref: '"Whole project" tile link',
  coursesValue: 'Courses line ({count} becomes the number of courses)', word: 'Big outlined word behind the heading',
  sceneDescription: 'Description of the scene (for screen readers)',
  lookLabel: '"Look around" button', closeLabel: 'Close button (walk mode)', walkHelp: 'Help line in the walk mode', modelCredit: 'Credit line for the 3D furniture models', missedCalls: 'Missed calls (left phone)',
  openTitle: 'Opening headline', openLine: 'Line under the opening headline',
  welcomeTitle: 'Welcome title (shown as the doors open)', welcomeLine: 'Line under the welcome', soundOn: 'Sound button: turn on', soundOff: 'Sound button: turn off', replay: 'Replay button',
  messages: 'Messages (right phone)', serviceOptions: 'Options in "I need help with"', value: 'Value (do not change for existing options)',
  enabled: 'Show it', announcement: 'Announcement bar (top of every page)', languages: 'Languages',
};

/** "ctaHref" -> "Cta href" unless LABELS has a better name. */
export function label(key: string): string {
  return LABELS[key] ?? key.replace(/([a-z])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`).replace(/^./, c => c.toUpperCase()).replace(/\bcta\b/gi, 'button');
}

const LONG = new Set(['intro', 'lead', 'text', 'description', 'summary', 'bio', 'blurb', 'paragraphs', 'quote', 'pullQuote', 'shortSummary',
  'centreText', 'messages', 'note', 'privacyNote', 'businessDescription', 'wholeProjectText', 'thanks', 'error', 'address']);
export const isLong = (key: string) => LONG.has(key);

// Lengths the layout was designed for; past this the counter turns red (saving is still allowed).
const LIMITS: Record<string, number> = {
  heading: 90, title: 70, name: 60, headlineStart: 24, headlineEnd: 24, journey: 50, kicker: 50, eyebrow: 40, chapter: 40,
  intro: 320, lead: 320, summary: 260, shortSummary: 90, description: 160, label: 32, shortTitle: 28, railLabel: 12,
  audience: 60, bio: 140, text: 260, word: 12, tag: 20, initials: 3,
};
export const limitFor = (key: string, parentKey: string) => LIMITS[key] ?? (key === 'en' || key === 'kn' ? LIMITS[parentKey] : undefined);

/** Fields that must not be left blank (English). */
export const REQUIRED = new Set(['title', 'name', 'heading', 'shortTitle']);

export function selectOptions(key: string, ctx: { team: Options; groups: Options }): Options | undefined {
  const o = (...v: string[]) => v.map(x => ({ value: x, label: x }));
  switch (key) {
    case 'tone': return [{ value: 'a', label: 'Light' }, { value: 'b', label: 'Warm' }, { value: 'c', label: 'Clay' }, { value: 'dark', label: 'Dark' }];
    case 'size': return [{ value: 'big', label: 'Big' }, { value: 'normal', label: 'Normal' }, { value: 'small', label: 'Small (no list)' }];
    case 'layout': return [{ value: 'normal', label: 'Normal' }, { value: 'wide', label: 'Wide' }, { value: 'big', label: 'Big' }];
    case 'type': return [{ value: 'building', label: 'Building' }, { value: 'wall', label: 'Compound wall' }];
    case 'decoration': return [{ value: 'none', label: 'None' }, { value: 'stamp', label: '"Approved" stamp' }, { value: 'tranche', label: 'Payment bars' }, { value: 'keys', label: 'Keys' }];
    case 'icon': return Object.keys(ICONS).map(k => ({ value: k, label: k }));
    case 'tint': return o('t1', 't2', 't3', 't4');
    case 'instructor': return ctx.team;
    case 'group': return ctx.groups;
  }
}

export const MULTI: Record<string, Options> = {
  audiences: [{ value: 'students', label: 'Students & graduates' }, { value: 'engineers', label: 'Practising engineers' }, { value: 'homeowners', label: 'Homeowners' }],
};

const T = () => ({ en: '', kn: '' });
/** Shapes for new list items when the list is empty (otherwise the first item is copied and blanked). */
export const TEMPLATES: Record<string, () => unknown> = {
  checklist: T, ticks: T, learn: T, tags: T, paragraphs: T, messages: T,
  steps: () => ({ title: T(), detail: T(), weeks: T() }),
  facts: () => ({ value: T(), label: T() }),
  items: () => ({ title: T(), text: T() }),
  beats: () => ({ year: T(), title: T(), text: T(), icon: 'pin' }),
  offices: () => ({ label: T(), address: T(), mapQuery: '' }),
  nav: () => ({ label: T(), href: '/' }),
  companyLinks: () => ({ label: T(), href: '/' }),
};

/** Copies a value with its text emptied, for "Add item". */
export function blank<V>(v: V): V {
  if (typeof v === 'string') return '' as V;
  if (Array.isArray(v)) return [] as V;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'icon' || k === 'tone' || k === 'type' || k === 'layout' || k === 'size' || k === 'decoration' ? x : blank(x)])) as V;
  return v;
}

export const isText = (v: unknown): v is { en: string; kn?: string } =>
  !!v && typeof v === 'object' && !Array.isArray(v) && 'en' in v && Object.keys(v).every(k => k === 'en' || k === 'kn');
export const isPhoto = (v: unknown): v is { src: string; alt: { en: string; kn?: string }; width?: number; height?: number } =>
  !!v && typeof v === 'object' && 'src' in v && 'alt' in v;

/** The name shown for an item in a list: its title or name in English. */
export const itemName = (d: Record<string, any>) => d.title?.en || d.name?.en || d.label?.en || d.id || '(untitled)';
