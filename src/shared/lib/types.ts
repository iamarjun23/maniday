// Shapes of the editable content. The admin form definitions in src/features/admin/fields.ts describe the same fields.

/** A piece of text in each language. Kannada falls back to English when it is blank. */
export interface Text { en: string; kn?: string }
export interface Photo { src: string; alt: Text; width?: number; height?: number }
export interface Link { label: Text; href: string }

export interface Office { label: Text; address: Text; mapQuery: string }

export interface SiteSettings {
  brandName: string;
  legalName: string;
  phone: string;
  phoneDisplay: string;
  whatsapp: string;
  whatsappDisplay: string;
  email: string;
  offices: Office[];
  social: { facebook: string; instagram: string; youtube: string };
  nav: Link[];
  quoteCta: Link & { shortLabel: Text };
  footer: { blurb: Text; servicesTitle: Text; companyTitle: Text; contactTitle: Text; companyLinks: Link[]; copyright: Text };
  announcement: { enabled: boolean; text: Text; href: string };
  seo: {
    siteUrl: string; foundingDate: string; areaServed: string; businessDescription: string;
    streetAddress: string; locality: string; postalCode: string; region: string; country: string;
  };
  languages: { kannadaEnabled: boolean };
}

export interface Seo { title: Text; description: Text; shareTitle?: Text; shareDescription?: Text }

interface Item { id: string; order: number; visible: boolean }

export interface Service extends Item {
  number: string; icon: string; title: Text; shortTitle: Text; audience: Text; summary: Text; checklist: Text[];
  photo: Photo; photoCaption: Text; tone: 'a' | 'b' | 'c' | 'dark';
  primaryButton: Link; secondaryButton: Link;
  tile: { order: number; size: 'big' | 'normal' | 'small'; summary: Text; tags: Text[]; photo: Photo; href: string };
}

export interface ProcessStep extends Item {
  number: string; tag: Text; title: Text; railLabel: Text; icon: string; summary: Text; shortSummary: Text;
  checklist: Text[]; decoration: 'none' | 'stamp' | 'tranche' | 'keys'; decorationLabel: Text;
}

export interface Project extends Item {
  name: Text; place: Text; type: 'building' | 'wall'; ongoing: boolean; layout: 'normal' | 'wide' | 'big'; photo: Photo;
  home: { featured: boolean; order: number; layout: 'normal' | 'wide' | 'big' };
}

export interface Course extends Item {
  title: Text; summary: Text; description: Text; level: Text; audiences: string[]; duration: Text; format: Text;
  fee: Text; instructor: string; photo: Photo; learn: Text[];
}

export interface TeamMember extends Item {
  name: Text; initials: string; role: Text; academyRole: Text; bio: Text; group: string; tint: string;
  showOnAcademy: boolean; photo: Photo;
}

// Page documents are deeply nested and only read by their own page, so they stay loosely typed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PageDoc = { seo: Seo } & Record<string, any>;

export interface SiteContent {
  settings: { site: SiteSettings };
  pages: Record<'home' | 'services' | 'projects' | 'academy' | 'about' | 'contact', PageDoc>;
  services: Service[];
  process: ProcessStep[];
  projects: Project[];
  courses: Course[];
  team: TeamMember[];
}
