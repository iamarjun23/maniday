// Languages, localised links and the few interface words that are not editable content.
import type { Text } from './types';

export const LOCALES = ['en', 'kn'] as const;
export type Locale = (typeof LOCALES)[number];

/** Paths for getStaticPaths in src/pages/[...locale]/: English at the root, Kannada under /kn when switched on. */
export function localePaths(kannadaEnabled: boolean) {
  const paths: { params: { locale: string | undefined }; props: { locale: Locale } }[] = [{ params: { locale: undefined }, props: { locale: 'en' } }];
  if (kannadaEnabled) paths.push({ params: { locale: 'kn' }, props: { locale: 'kn' } });
  return paths;
}

/** The text in the page's language; blank Kannada falls back to English. */
export function tr(text: Text | string | undefined | null, locale: Locale): string {
  if (text == null) return '';
  if (typeof text === 'string') return text;
  return (locale === 'kn' && text.kn?.trim()) ? text.kn : (text.en ?? '');
}

/** Internal links ("/services", "/contact?service=walls") get the /kn prefix on Kannada pages. */
export function href(path: string, locale: Locale): string {
  if (!path) return '';
  if (locale === 'en' || !path.startsWith('/') || path.startsWith('//')) return path;
  return path === '/' ? '/kn' : `/kn${path}`;
}

/** The same page in the other language, for the language switch and hreflang links. */
export function switchLocale(pathname: string, to: Locale): string {
  const bare = pathname.replace(/^\/kn(?=\/|$)/, '') || '/';
  return href(bare, to);
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/**
 * Editors mark the gold italic words with asterisks: "Your *plot.*" -> Your <em>plot.</em>
 * A line break in the text becomes <br>. Everything else is escaped, so editors cannot inject HTML.
 * words=true wraps each word for the rise-in heading animation (done here at build time, not in the browser).
 */
export function accent(text: string, { words = false } = {}): string {
  let wi = 0;
  const wrap = (s: string) => !words ? escapeHtml(s) : s.split(/(\s+)/).map(part => {
    if (!part) return '';
    if (/^\s+$/.test(part)) return ' ';
    return `<span class="w" style="--wi:${wi++}"><span>${escapeHtml(part)}</span></span>`;
  }).join('');
  return text.split('\n').map(line =>
    line.split(/(\*[^*]+\*)/).map(seg => seg.startsWith('*') && seg.endsWith('*') && seg.length > 2
      ? `<em>${wrap(seg.slice(1, -1))}</em>`
      : wrap(seg)).join('')
  ).join('<br>');
}

/** Text without the asterisk markers, for titles, alt text and structured data. */
export const plainText = (text: string) => text.replace(/\*/g, '').replace(/\n/g, ' ');

// Interface words that are part of the design rather than the content. Kannada drafts need a native speaker's review.
const UI = {
  en: {
    skip: 'Skip to content', home: 'Manidhay Business Services, home', mainNav: 'Main', mobileNav: 'Mobile', quickLinks: 'Quick links',
    menu: 'Menu', close: 'Close', callUs: 'Call us', call: 'Call', switchTheme: 'Switch theme', toLight: 'Switch to light theme',
    toDark: 'Switch to dark theme', backToTop: 'Back to top', language: 'ಕನ್ನಡ', languageLabel: 'ಕನ್ನಡದಲ್ಲಿ ಓದಿ (Read in Kannada)',
    stepOf: 'Step of', next: 'Next', scroll: 'Scroll', notFoundTitle: 'Page not found', notFoundText: "We couldn't find that page. It may have moved when the site was rebuilt.",
    notFoundHome: 'Go to the home page', modelSwitch: 'Show model', modelHouse: 'House', modelApartments: 'Apartments',
    prevPerson: 'Previous person', nextPerson: 'Next person',
    // home hero: used until the headline is saved in the admin, and the build stages named while the film scrolls
    filmTitle: 'From bare plot to front door', filmLine: 'Design, approvals, loans and construction across Karnataka, handled by one team.',
    filmPlot: 'Bare plot', filmFoundation: 'Foundation', filmFrame: 'Concrete frame', filmWalls: 'Brick walls',
    filmPlaster: 'Plaster', filmFinishing: 'Finishing', filmHome: 'Finished home', filmDoor: 'Front door',
    // title-block labels on the cards (services, projects, academy, contact)
    tbFor: "Who it's for", tbScope: 'Scope of work', tbSite: 'Site', tbWork: 'Work', tbStatus: 'Status', tbComplete: 'Complete',
    tbLevel: 'Level', tbTaughtBy: 'Taught by', tbFee: 'Fee', tbTeaches: 'Teaches', tbWrite: 'Write', tbMap: 'Map', tbLength: 'Length',
  },
  kn: {
    skip: 'ವಿಷಯಕ್ಕೆ ಹೋಗಿ', home: 'Manidhay Business Services, ಮುಖಪುಟ', mainNav: 'ಮುಖ್ಯ', mobileNav: 'ಮೊಬೈಲ್', quickLinks: 'ತ್ವರಿತ ಕೊಂಡಿಗಳು',
    menu: 'ಮೆನು', close: 'ಮುಚ್ಚಿ', callUs: 'ಕರೆ ಮಾಡಿ', call: 'ಕರೆ', switchTheme: 'ಥೀಮ್ ಬದಲಿಸಿ', toLight: 'ತಿಳಿ ಥೀಮ್‌ಗೆ ಬದಲಿಸಿ',
    toDark: 'ಗಾಢ ಥೀಮ್‌ಗೆ ಬದಲಿಸಿ', backToTop: 'ಮೇಲಕ್ಕೆ', language: 'English', languageLabel: 'Read in English',
    stepOf: 'ಹಂತ', next: 'ಮುಂದೆ', scroll: 'ಸ್ಕ್ರಾಲ್ ಮಾಡಿ', notFoundTitle: 'ಪುಟ ಸಿಗಲಿಲ್ಲ', notFoundText: 'ಆ ಪುಟ ಸಿಗಲಿಲ್ಲ.',
    notFoundHome: 'ಮುಖಪುಟಕ್ಕೆ ಹೋಗಿ', modelSwitch: 'ಮಾದರಿ ತೋರಿಸಿ', modelHouse: 'ಮನೆ', modelApartments: 'ಅಪಾರ್ಟ್‌ಮೆಂಟ್',
    prevPerson: 'ಹಿಂದಿನ ವ್ಯಕ್ತಿ', nextPerson: 'ಮುಂದಿನ ವ್ಯಕ್ತಿ',
    filmTitle: 'ಖಾಲಿ ನಿವೇಶನದಿಂದ ಮನೆ ಬಾಗಿಲವರೆಗೆ', filmLine: 'ವಿನ್ಯಾಸ, ಅನುಮೋದನೆ, ಸಾಲ ಮತ್ತು ನಿರ್ಮಾಣ. ಕರ್ನಾಟಕದಾದ್ಯಂತ, ಒಂದೇ ತಂಡದಿಂದ.',
    filmPlot: 'ಖಾಲಿ ನಿವೇಶನ', filmFoundation: 'ಅಡಿಪಾಯ', filmFrame: 'ಕಾಂಕ್ರೀಟ್ ಚೌಕಟ್ಟು', filmWalls: 'ಇಟ್ಟಿಗೆ ಗೋಡೆಗಳು',
    filmPlaster: 'ಪ್ಲಾಸ್ಟರ್', filmFinishing: 'ಅಂತಿಮ ಕೆಲಸ', filmHome: 'ಸಿದ್ಧವಾದ ಮನೆ', filmDoor: 'ಮುಂಬಾಗಿಲು',
    tbFor: 'ಯಾರಿಗಾಗಿ', tbScope: 'ಕೆಲಸದ ವ್ಯಾಪ್ತಿ', tbSite: 'ಸ್ಥಳ', tbWork: 'ಕೆಲಸ', tbStatus: 'ಸ್ಥಿತಿ', tbComplete: 'ಪೂರ್ಣಗೊಂಡಿದೆ',
    tbLevel: 'ಮಟ್ಟ', tbTaughtBy: 'ಕಲಿಸುವವರು', tbFee: 'ಶುಲ್ಕ', tbTeaches: 'ಕಲಿಸುವ ಕೋರ್ಸ್', tbWrite: 'ಬರೆಯಿರಿ', tbMap: 'ನಕ್ಷೆ', tbLength: 'ಅವಧಿ',
  },
} as const;

export type UiKey = keyof (typeof UI)['en'];
export const ui = (locale: Locale) => (key: UiKey): string => UI[locale][key] || UI.en[key];
