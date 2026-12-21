# Manidhay: migration plan to Astro + Firebase

**Status:** built on branch `migrate/astro-firebase` (24 Nov 2026). Not yet connected to a Firebase project or deployed; `docs/SETUP.md` lists the steps that need the client's accounts.
**Written:** 24 Nov 2026, after a read-through of every page, `css/styles.css`, `js/main.js`, `js/projects.js`, `admin/index.html`, the `live/` copy and the two older docs. The old files now live in `archive/static-site/`.

### What changed from this plan while building it

| Plan said | Built instead | Why |
|---|---|---|
| Admin forms written per page (§6) | One form builder that reads each document's shape (`src/features/admin/form.ts`); `src/features/admin/fields.ts` only adds labels, dropdowns and limits | Every field is editable with no per-page form code, including fields added later |
| `revisions` collection, last 20 per document (§6.2) | Each publish commits the live content to `content/site-content.json`; `npm run content:seed -- <file>` restores any of them | Full history for free in git, no extra code in the admin |
| Media library with "used by" (§6.1) | Photo picker on each field: resized to WebP in the browser, uploaded to Storage | Nobody needs the library yet |
| Rate-limit enquiries by IP (§9) | Honeypot, server validation, App Check when a reCAPTCHA key is set | Rate limiting needs stored state; traffic does not justify it |
| Email through the Trigger Email extension (§9) | `nodemailer` over SMTP from the function (Gmail app password or Resend) | One secret, no extension to install |
| Poster image for the 3D hero (§7.2) | The headline is real HTML and paints at once; the 3D loads after page load, only on capable devices | The text is the largest element, so no poster is needed for LCP |
| Wheel hijack replaced or dropped (§7.2) | Dropped; CSS `scroll-snap` still gives one section per screen | Natural scrolling for keyboards, trackpads and screen readers |
| Sports car from the three.js CDN | Removed; the model's own car drives home | Unknown licence and 2 MB more |
| (not in the plan) | Kannada: every text field has an optional Kannada version; `/kn` pages build when switched on in Site settings | Client asked for it |

**Goal.** A landing site that renders fast, where every part of every page can be edited by the client from an admin panel, running on Firebase as the client asked.

---

## 1. Decisions already made

| Decision | Choice | Why |
|---|---|---|
| Framework | **Astro**, static output, islands for the few interactive parts | Ships almost no JavaScript by default. Header, footer and every repeated block become components instead of six copy-pasted files. |
| Backend | **Firebase** (client's request) | Hosting, Firestore, Auth, Storage and Cloud Functions in one place. |
| CMS | **A custom admin panel on Firebase**, not Keystatic, Tina or Sanity | The client asked for Firebase, and a Git-based CMS would put content in the repo instead. |
| Rendering of content | **Static pages built from Firestore content**, rebuilt when the admin presses *Publish* | Fastest possible page loads. Visitors never wait on a database. |
| Design | **Keep the current design** (palette, type, motion, 3D hero, scroll story) | The client has seen it. This is a re-platform, not a redesign. |

Note on sources: the Astro-versus-others ratings in the earlier chat came from web research, and those sources were mostly vendor and agency blogs. The Firebase details in this document come from my own knowledge, not from a web search. Before building, check current Firebase pricing and quotas, and the current Astro and Firebase SDK versions.

---

## 2. What exists today

### 2.1 Inventory

| Path | What it is | Size |
|---|---|---|
| `index.html` | Home page: hero, six more sections, and an inline Three.js module | 74 KB |
| `about.html`, `services.html`, `projects.html`, `academy.html`, `contact.html` | The five inner pages | 8–36 KB each |
| `css/styles.css` | The only stylesheet, 18 numbered sections | 78 KB |
| `js/main.js` | Shared behaviour for all pages (see 2.4) | 15 KB |
| `js/projects.js` | A `window.PROJECTS` array of 11 projects. **Not loaded by any page** (the project cards on the pages are hand-written HTML). | 3 KB |
| `admin/index.html` | Current "Site Editor" | 20 KB |
| `3d-studio/house.glb` | The 3D house, car and street, exported from `3d-studio/house.py` | 4.7 MB |
| `3d-studio/tex/` | 33 Poly Haven texture files (11 materials × diffuse, normal, roughness) | 22 MB |
| `img/logo.png`, `img/team/*.jpg` | Logo and 8 team portraits | 32 KB + 416 KB |
| `live/` | A second copy of the whole site that adds `js/content.js` and `js/cms.js` and a bigger admin (33 KB). Started by `live/start.bat` on port 5186. | |
| `previews/`, `branch-review/` | About 25 design experiments and screenshots | |
| `docs/BRIEF.md`, `docs/DESIGN.md` | Older planning docs | |

### 2.2 Pages and their sections

Every page repeats the same **header** (pill nav, Call us, Get a quote, theme toggle, Menu), **mobile drawer** and **footer** (about blurb, Services links, Company links, Contact links, copyright). The **bottom dock** is generated by JavaScript.

**Home (`index.html`)**
1. Hero: full-screen 3D canvas. Headline "Your *plot.* … Your *keys.*", a "Where we start / Where we finish" caption, a middle line "Everything in between, one team.", three 3D pin labels (Design, Construction, Compound walls), a "Scroll to see how we build" link and a "Book a site visit" button.
2. Why one team: two phone mock-ups. Left shows six missed calls (Architect, Structural designer, Approvals agent, Loan consultant, Contractor, Interior designer). Right shows one Manidhay call with two messages. A "6 → 1" arrow and the phone number sit between them.
3. Scroll story, "Bhoomi puja to griha pravesha": a pinned second 3D canvas that builds the house as you scroll, with six cards (Site selection, Design, Approvals, Finance, Construction, Handover). Each card has a Sanskrit tag, a sentence and a checklist.
4. Services: a seven-tile photo grid (Construction, Engineering design, Architecture, Compound walls, Government approvals, Loans & finance, Education & training) plus a "hand us the whole project" tile.
5. Featured projects: six photos with tags (Building, Compound wall, Under construction).
6. Academy teaser (flagship course, duration, price, four ticks) and the "Let's build it together" call-back band.

**Services (`services.html`):** intro, seven stacked cards (title, audience line, sentence, button, photo, checklist), the six-step process, and a "Not sure where to start?" band.

**Projects (`projects.html`):** page hero, four filter buttons (All, Buildings, Compound walls, Under construction), a grid of 11 projects, and a closing band.

**Academy (`academy.html`):** hero, flagship programme, six course cards with audience filter tabs and a detail dialog each, the teaching team, "Class, site, portfolio" section and a closing band. It has the most content of any page and the most placeholders.

**About (`about.html`):** hero, "How it began" (story, pull quote, four timeline beats), the people (8 portraits in four groups), three promises, the Visvesvaraya quote and a closing band.

**Contact (`contact.html`):** hero, contact lines (phone, WhatsApp, email, head office, branch), a map, and the call-back form (name, phone, email, service dropdown, message).

### 2.3 Design system (`css/styles.css`)
Tokens (light and dark themes), base, typography, layout, motion, components, header, page hero, home hero, sections, forms, CTA band and footer, print styles, animation library and scroll story, bottom dock, one-section-per-screen snapping, about sub-sections, type system, and responsive rules. Fonts are Fraunces and Instrument Sans from Google Fonts. The colour theme is espresso and gold in light mode and deep black and gold in dark mode.

### 2.4 Behaviour in `js/main.js`
- Builds the SVG icon sprite (about 25 icons) at runtime.
- Theme toggle (system by default, remembers a choice).
- Reveal-on-scroll, stagger, word-by-word heading animation, count-up numbers, a scroll "scrub" engine.
- The bottom dock, built from the nav links.
- Wheel-hijack: one scroll gesture moves exactly one section.
- Mobile drawer, services table-of-contents spy, projects filter, contact form prefill from `?service=`.
- **The contact form does not send anything.** It only shows a thank-you message.

### 2.5 The 3D scenes (inline in `index.html`, about 450 lines)
- `makeHouse`: a procedural house built from boxes, used by the scroll story. Loads PBR textures from `3d-studio/tex`.
- `modelHero`: loads `house.glb` plus a car model, builds a street with passing cars, and animates a car driving home, a door opening and rooms lighting up. On wide screens it adds ambient occlusion and bloom post-processing.
- Three.js 0.160 and its add-ons are loaded from the jsDelivr CDN through an import map. `index.html` also still references a Ferrari model on the same CDN.

### 2.6 The current admin (`admin/index.html`)
It loads a page into an iframe, scans the HTML for every text node, link and image, and lets the editor change them in a side panel. **Saving** writes straight back into the HTML file on the editor's own computer, using the browser's folder-picker (Chrome or Edge only), by searching the file for the old text and replacing it.

Problems for a real client:
- Edits only ever reach the editor's own disk. There is no shared database, no login and nothing published.
- Matching on text breaks when two places have the same wording, or when the script rewrites a heading.
- It only works in Chromium browsers.
- The `live/` copy has a second admin that saves to the browser's `localStorage` (per browser, per address). That is a demo, not a store.

### 2.7 Problems found that the migration should fix

| # | Problem | Where |
|---|---|---|
| 1 | Header, drawer and footer are copy-pasted into all six pages. A change means six edits. | all pages |
| 2 | **Most photos are hotlinked from the old WordPress site** (`www.manidhay.com/wp-content/uploads/...`). They break the day that site is switched off. Services page photos are hotlinked from Pexels. | index, projects, services, academy, `projects.js`, `live/js/content.js` |
| 3 | The contact form sends nothing. | `main.js` |
| 4 | WhatsApp number is a placeholder (`+91 XXXXX XXXXX`). | contact.html |
| 5 | Academy course names, durations and fees are invented placeholders (`docs/BRIEF.md` §6), and `₹24,999` is printed on the home page. | academy.html, index.html |
| 6 | The footer "Services" column lists six services. The site has seven (Education & training is missing). | all footers |
| 7 | JSON-LD and canonical tags exist only on the home page. Inner pages have no structured data. | |
| 8 | `js/projects.js` is dead code that duplicates the 11 projects already hand-written in `projects.html`. | |
| 9 | `docs/BRIEF.md` and `docs/DESIGN.md` describe the older Hoysala-temple design and are partly out of date. | docs/ |
| 10 | `live/` is a stale fork of the site. Five files differ from the root copies. | live/ |
| 11 | The 22 MB texture folder is far heavier than a landing page should load. | 3d-studio/tex |
| 12 | Page copy is hidden until JavaScript runs (`.js` class, word-split headings, `data-r` reveals). This delays visible text and can cause layout shift. | main.js + CSS |
| 13 | Two WebGL contexts run on the home page (hero and story). | index.html |
| 14 | The wheel-hijack that snaps one section per gesture is hostile to keyboard users, trackpads and accessibility tools. | main.js |
| 15 | Google Fonts and an embedded Google Map are third-party requests on the critical path. | all pages |

---

## 3. Target architecture

```
                 ┌────────────────────────────┐
   Editor ─────► │  /admin  (Firebase Auth)   │
                 │  forms → Firestore + Storage│
                 └──────────────┬─────────────┘
                                │ "Publish"
                                ▼
                  Cloud Function (callable, admin-only)
                                │  repository_dispatch
                                ▼
                GitHub Actions: npm ci → astro build
                (build reads Firestore with the Admin SDK)
                                │  firebase deploy --only hosting
                                ▼
   Visitor ◄──── Firebase Hosting (global CDN, static files) ◄──┘
        │
        └─ contact form ─► Cloud Function ─► Firestore `enquiries` (+ email to the office)
```

### 3.1 Why static rebuild, and what it costs
- Visitors get plain HTML from the CDN. No database call, no server render, best possible speed and SEO.
- The trade-off: an edit goes live after a rebuild, typically **1–3 minutes** after the client presses Publish. For a business site this is normal. The admin shows a "Publishing… / Live at 14:32" status.
- Rejected alternatives:
  - **Fetch content in the browser from Firestore:** slower first paint, empty page for search engines, and every visitor costs database reads.
  - **Server-side rendering on Cloud Run:** adds a server, cold starts and cost for content that changes a few times a month.

### 3.2 Firebase products used

| Product | Used for |
|---|---|
| **Hosting** | Serves the built site. Handles the 301 redirects from the old WordPress URLs and the cache headers. |
| **Firestore** (region `asia-south1`, Mumbai) | All editable content, enquiries and the publish log. |
| **Authentication** | Admin login (email and password, optionally Google). Only listed admins get an `admin` custom claim. |
| **Storage** | Uploaded images (project photos, team portraits, course images). |
| **Cloud Functions** | `publishSite`, `submitEnquiry`, `setAdminClaim`, and optional image post-processing. |
| **App Check** (reCAPTCHA) | Protects the enquiry endpoint from bots. |

Billing note: Cloud Functions require the **Blaze (pay-as-you-go) plan**. A site this size normally stays within the free quotas, but the client needs a billing account attached. Confirm current limits when setting up.

### 3.3 Repository layout

```
manidhay/
├─ astro.config.mjs
├─ firebase.json                 hosting, redirects, headers, emulators
├─ firestore.rules, storage.rules
├─ functions/                    Cloud Functions (TypeScript)
├─ scripts/seed.mjs              one-off: pull today's HTML content into Firestore
├─ src/
│  ├─ layouts/Base.astro         <head>, header, drawer, dock, footer, SEO, JSON-LD
│  ├─ components/                see section 5
│  ├─ pages/                     index, services, projects, academy, about, contact,
│  │                             academy/[slug], 404, admin (client-only)
│  ├─ lib/content.ts             build-time Firestore reads + fallback to seed JSON
│  ├─ lib/firebase-client.ts     browser SDK, admin only
│  ├─ styles/                    split from styles.css (tokens, base, components, pages)
│  └─ islands/                   Hero3D, Story3D, Filter, ContactForm, ThemeToggle
├─ public/                       favicon, fonts, compressed 3D assets
├─ content.seed.json             committed snapshot, used if Firestore is unreachable
└─ .github/workflows/publish.yml
```

`content.seed.json` means a developer, or a build with no credentials, still gets a working site.

---

## 4. Content model (Firestore)

Principle: **the layout stays fixed, every piece of content is editable.** The client edits text, images, links, lists and can hide an optional section. The client cannot break the design. (A free-form page builder is deliberately out of scope.)

### 4.1 Collections

| Path | Holds | Count today |
|---|---|---|
| `settings/site` | Brand, contact, offices, socials, nav, footer text, default SEO, announcement bar | 1 |
| `pages/home`, `pages/services`, `pages/projects`, `pages/academy`, `pages/about`, `pages/contact` | Page SEO plus the editable text of each fixed section (see 4.2) | 6 |
| `services/{slug}` | The seven services | 7 |
| `process/{id}` | The six process steps (Bhoomi … Griha pravesha), used on Home and Services | 6 |
| `projects/{slug}` | Portfolio items | 11 |
| `courses/{slug}` | Academy courses (with a detail dialog or page each) | 6 + flagship |
| `team/{id}` | People, with group and sort order | 8 |
| `enquiries/{id}` | Submitted call-back requests | 0 |
| `media/{id}` | Uploaded image records (path, alt text, width, height, used-by) | ~40 |
| `publishes/{id}` | Publish history: who, when, status, build link | 0 |

Every repeatable document has `order` (number), `visible` (boolean) and `updatedAt`/`updatedBy`.

### 4.2 Fields, by area (this is the "everything editable" checklist)

**`settings/site`**
- `brand`: name, logo (image)
- `phone`, `whatsapp`, `email`
- `offices[]`: label (Head office / Branch), address, map query
- `social`: facebook, instagram, youtube
- `nav[]`: label, link (the five main links), `cta`: label, link ("Get a quote")
- `footer`: blurb text, column titles, copyright line
- `seo` defaults: site name, default share image, founding year, area served

**`pages/home`**
- `hero`: kicker, headline line 1 (with the italic word marked), headline line 2, "where we start" and "where we finish" captions, middle line, three pin labels, scroll-link text, button label and link
- `whyOneTeam`: eyebrow, heading, intro paragraph, "Without us" caption, the six missed-call names, "With Manidhay" caption, the two messages, centre line, phone button
- `story`: eyebrow, heading, intro; cards come from `process`
- `services`: eyebrow, heading, intro, link text, and the final "whole project" tile text. Tiles come from `services`.
- `projects`: eyebrow, heading, intro, link text, and a list of six chosen project slugs
- `academyTeaser`: eyebrow, heading, intro, four ticks, and which course is the flagship (price, duration and course count come from `courses`)
- `cta`: heading, text, two button labels and links

**`pages/services`:** hero eyebrow, heading, lead; the process heading and intro; closing band. The seven cards come from `services`.

**`pages/projects`:** hero heading and lead; the filter labels; closing band. Cards come from `projects`.

**`pages/academy`:** hero text; flagship (title, description, steps with durations, price, price note, buttons); the "Taught by" intro; the "Class, site, portfolio" three items; closing band. Cards come from `courses`; the teaching team is picked from `team`.

**`pages/about`:** hero; "How it began" heading, two paragraphs, pull quote, four timeline beats (year, title, text, icon); the people intro; the three promises; the Visvesvaraya quote and credit; closing band. People come from `team`.

**`pages/contact`:** hero text; form heading; the service dropdown options; thank-you message; map toggle.

**`services/{slug}`:** number, title, audience line, summary sentence, card photo and alt text, checklist items, button label, the `?service=` value, tile summary for the home grid (short list and short sentence)

**`process/{id}`:** number, tag (Bhoomi …), title, sentence, checklist items, "Next" label, icon

**`projects/{slug}`:** name, place, year, type (`building` or `wall`), status (`done` or `ongoing`), photo, alt text, short note, `featuredOnHome`

**`courses/{slug}`:** title, one-line summary, audience tags, duration, fee (a blank fee hides the price), photo, instructor (a `team` id), "what you will learn" list, flagship flag, whether to show on the home teaser

**`team/{id}`:** name, role, bio line, group (Running the show / Drawing it and paying for it / Inside the walls / On site), portrait, initials, tile colour, `showOnAcademy`

**`enquiries/{id}`:** name, phone, email, service, message, source page, `status` (New, Called, Quoted, Won, Closed), notes, createdAt. These are written by the Cloud Function only. Status and notes are editable by an admin.

### 4.3 Security rules (outline)

- **Public read** for nothing. The website is static, so visitors never read Firestore.
- **Admin read and write** on all content collections and `media`, only when `request.auth.token.admin == true`.
- **`enquiries`:** no direct client writes. The `submitEnquiry` function writes them. Admins can read and update `status` and `notes` only.
- **Storage:** admins can write to `uploads/**`, with a size cap (for example 8 MB) and an image-only content type check. Public read is fine for the image paths, because the build copies images into the site.
- Admin accounts are created by the owner, then marked with `setAdminClaim`. There is no public sign-up.

---

## 5. Component map (current markup → Astro)

| Today (copied per page) | Astro | Data from |
|---|---|---|
| `<header class="top">` + `.drawer` + JS-built `.dock` | `Header.astro`, `Drawer.astro`, `Dock.astro` | `settings.nav`, `settings.phone` |
| `<footer class="ftr">` | `Footer.astro` | `settings`, `services` (all seven this time) |
| `.page-hero` | `PageHero.astro` | page doc |
| `.head` (eyebrow + h2 + intro) | `SectionHead.astro` | props |
| `.cta-band` | `CtaBand.astro` | page doc |
| `.btn` variants | `Button.astro` | props |
| `.bt` bento tiles | `ServiceTile.astro` | `services` |
| `.pk-card` stacked cards | `ServiceCard.astro` | `services` |
| `.story-card` | `ProcessCard.astro` | `process` |
| `.proj` figure + `.filter` | `ProjectCard.astro` + `ProjectFilter` island | `projects` |
| `.ac-card` + `<dialog>` | `CourseCard.astro` + `CourseDialog` (or `/academy/[slug]` pages) | `courses` |
| `.mate` | `TeamCard.astro` | `team` |
| `.pa` phone pair | `PhonePair.astro` | `pages/home.whyOneTeam` |
| `.flag` academy teaser | `AcademyTeaser.astro` | `courses`, page doc |
| Hero canvas script | `Hero3D` island | `pages/home.hero` (text) + static GLB |
| Story canvas script | `Story3D` island | none |
| Contact form + map | `ContactForm` island + `MapEmbed.astro` (click to load) | `settings` |
| SVG sprite built in JS | `Icon.astro` (inline SVG at build time) | local icon set |

Routing: `/`, `/services`, `/projects`, `/academy`, `/about`, `/contact`, `/404`, plus `/admin/*` (noindex, client-rendered, behind login). Courses can optionally become `/academy/[slug]` pages so each course is searchable and shareable.

---

## 6. The admin panel

### 6.1 Screens

| Screen | What the editor does |
|---|---|
| **Login** | Email and password through Firebase Auth. |
| **Dashboard** | Unpublished-changes count, the **Publish** button, last publish status, new enquiries count. |
| **Site settings** | Phone, WhatsApp, email, offices, socials, nav, footer text, default SEO. |
| **Pages** | One screen per page, with a collapsible card per section. Each field is a text box, rich-text-lite box (bold and italic only), link picker (page dropdown or custom URL), or image picker. |
| **Services, Process, Projects, Courses, Team** | A sortable list. Add, edit, hide, reorder by drag, delete with confirmation. |
| **Media library** | Upload images, add alt text, see where each is used. |
| **Enquiries** | An inbox with status and notes. Export to CSV. |
| **Publish history** | Who published what and when, with the build result. |

### 6.2 Behaviour that matters
- **Forms, not click-on-the-page editing, for version 1.** The current admin's click-the-text approach is neat but fragile (see 2.6). Version 2 can add click-to-edit by tagging every field with a `data-field` attribute so a click opens the right form.
- **Images:** resized and converted to WebP in the browser before upload, so editors cannot upload a 12 MB phone photo. Alt text is required.
- **Italic accent words:** headlines use a small convention (for example `Your *plot.*`) so the editor controls the gold italic word without touching HTML.
- **Validation:** required fields, phone format, URL format, max lengths that match the design.
- **Preview:** version 1 shows a field-level "how it will look" hint. Version 2 adds a draft preview site (a Firebase Hosting preview channel built from current Firestore content) so the client can look before publishing.
- **Safety:** every save writes a snapshot into `revisions` (last 20 per document) so a wrong edit can be undone.
- **Tech:** the admin is a small client-rendered app inside the Astro project (`/admin`), using the Firebase web SDK. It is excluded from the sitemap and never loaded by public pages, so it adds nothing to visitor page weight.

### 6.3 Publish flow
1. Editor presses **Publish**. The admin calls the `publishSite` function.
2. The function checks the admin claim, writes a `publishes` document with status `building`, and sends a `repository_dispatch` to GitHub (token stored in Secret Manager).
3. The GitHub Action runs `astro build`. The build reads all content from Firestore, downloads uploaded images into the build so they are served from the same origin, and generates the pages.
4. The Action runs `firebase deploy --only hosting`, then updates the `publishes` document to `live` or `failed`.
5. The admin shows the result.
6. If Firestore is unreachable during a build, the build fails loudly instead of publishing stale or empty content.

---

## 7. Performance plan

### 7.1 Targets (to be measured, not assumed)
- Largest Contentful Paint under 2.0 s on a mid-range phone on 4G.
- Cumulative Layout Shift under 0.05.
- Interaction to Next Paint under 200 ms.
- First-load JavaScript on inner pages under 30 KB. Home page: under 60 KB before the 3D hero loads.
- Lighthouse Performance 90+ on every page (mobile).

### 7.2 What changes

| Area | Today | Plan |
|---|---|---|
| **3D hero** | The canvas is the hero. The 4.7 MB GLB, textures and Three.js load before the page feels alive. | A pre-rendered **poster image (WebP or AVIF)** of the scene is the LCP element, with the headline as real HTML on top. The 3D island loads after first paint (`client:idle` or on first interaction), and only on capable devices (skip on Save-Data, low memory or reduced motion). |
| **3D assets** | 4.7 MB GLB + 22 MB textures | Compress the GLB with meshopt or Draco. Convert textures to KTX2 or 1k WebP, and drop the maps the scene does not use. Target a total under 3 MB. |
| **Three.js** | CDN import map, whole library, post-processing on wide screens | Bundle it by Astro/Vite with tree-shaking, self-hosted. Keep the AO and bloom passes only if they survive a performance check on a mid-range phone. Remove the stray Ferrari reference. |
| **Two WebGL contexts** | Hero and story each create one | Create the story scene only when it is near the viewport. Dispose the hero scene when it scrolls off-screen. Look at sharing one renderer. |
| **Images** | Full-size hotlinked JPEGs | `astro:assets`: AVIF/WebP, responsive `srcset`, explicit width and height, `loading="lazy"` below the fold, `fetchpriority="high"` for the LCP image. All images are self-hosted. |
| **Fonts** | Google Fonts CSS (2 extra connections, render-blocking) | Self-host Fraunces and Instrument Sans (variable, Latin subset), `font-display: swap`, preload the one or two used above the fold. |
| **CSS** | One 78 KB file for every page | Split into shared + per-page styles. Astro inlines or links only what each page needs. |
| **JavaScript** | `main.js` runs on every page | Most of it moves to CSS: sticky header and dock position, theme toggle (a tiny inline script to avoid a flash), reveal animations with CSS scroll-driven animation and a small fallback. Islands are used only for the filter, form and 3D. |
| **Hidden-until-JS content** | `.js` class hides text until reveal | Content is visible in the HTML. Animations enhance it and never gate it. Word-by-word headings are split at build time, not in the browser. |
| **Wheel-hijack snapping** | JavaScript captures the wheel | Replace with CSS `scroll-snap` on the pinned sections only, or drop it. Keep keyboard and trackpad scrolling natural. |
| **Map** | Google Maps iframe loads on the contact page | A static image with a "Load map" button, or a plain "Open in Google Maps" link. |
| **Page transitions** | Soft cross-fade noted in `DESIGN.md` | Astro View Transitions, with `prefers-reduced-motion` respected. |
| **Hosting** | Local `http.server` | Firebase Hosting CDN, long-lived immutable cache for hashed assets, short cache for HTML, Brotli. |

---

## 8. SEO and migration of the old WordPress site

- Per-page `<title>`, description, canonical URL and Open Graph image, all editable in `pages/*.seo`.
- JSON-LD `LocalBusiness` on every page (today: home only). `Service`, `Course` and `Person` markup is optional later.
- `sitemap.xml` and `robots.txt` generated at build. `/admin` is excluded and `noindex`.
- **301 redirects in `firebase.json`** from the old WordPress URLs, so existing search ranking is kept. From `docs/BRIEF.md` §Site-wide: `/about/` → `/about`, `/services/` → `/services`, `/projects/*` → `/projects`, `/contact/` → `/contact`, `/blog/` and `/podcasts/` → a suitable page, and the old 404s (`/about-us/`, `/contact-us/`) → the right pages.
- Old blog post "How to hire a structural designer": keep it at its old URL if the client wants it. It was the site's only real article.
- **Self-host every image before the WordPress site goes offline.** This is the most time-sensitive item in the whole plan.

---

## 9. Contact form → Firebase

1. The form posts to the `submitEnquiry` Cloud Function (not straight to Firestore).
2. The function validates every field on the server, rejects bots (App Check, plus a hidden honeypot field), rate-limits by IP, and writes to `enquiries`.
3. It then emails the office (the Firebase "Trigger Email" extension, or a transactional email API) and optionally sends a WhatsApp click-to-chat link in the notification.
4. The page shows the thank-you message. The `?service=` prefill is kept.
5. The admin Enquiries inbox is where the team tracks each lead.

Collecting phone numbers means the privacy side needs a line: a short privacy notice under the form, and a decision on how long enquiries are kept.

---

## 10. Change list (current files → new)

| Current | Becomes | Notes |
|---|---|---|
| `index.html` | `src/pages/index.astro` + `Hero3D`, `Story3D` islands | Inline 450-line Three.js module moves into real files. |
| `about.html`, `services.html`, `projects.html`, `academy.html`, `contact.html` | matching `src/pages/*.astro` | Hand-written repeated markup replaced by components fed from Firestore. |
| Header, drawer and footer in each page | `Header`, `Drawer`, `Footer`, `Dock` components | One place to edit. Footer lists all seven services. |
| `css/styles.css` | `src/styles/*.css` | Kept visually identical, split by purpose. Tokens preserved. |
| `js/main.js` | Mostly CSS plus small islands | The wheel-hijack is removed or replaced (section 7). |
| `js/projects.js` | **Deleted** | Replaced by the `projects` collection. |
| `admin/index.html` | `src/pages/admin/*` | Rebuilt on Firebase. |
| `live/` (whole folder, `cms.js`, `content.js`, `start.bat`) | **Deleted** after content is seeded | Its `content.js` seed is a useful source for the migration script. |
| `3d-studio/house.glb`, `3d-studio/house.py` | `public/models/` (compressed) | Keep `house.py` in `tools/` so the model can be regenerated. |
| `3d-studio/tex/` (22 MB) | Trimmed and compressed | Only the maps the scenes use. |
| `img/logo.png`, `img/team/*` | `src/assets/` | Optimised by Astro. |
| `previews/`, `branch-review/` | Moved to `archive/` or deleted | About 25 design experiments. Not part of the site. |
| `docs/BRIEF.md`, `docs/DESIGN.md` | Updated or archived | Both describe the older design. |
| `.claude/launch.json` | Single `astro dev` entry | Five python server entries today. |
| (new) `firebase.json`, rules, `functions/`, `.github/workflows/publish.yml` | New | |

Git status today shows many uncommitted and renamed files. The migration should start from a clean commit on a new branch.

---

## 11. Phases

Estimates assume one developer working full time. They are rough.

| Phase | Work | Output | Est. |
|---|---|---|---|
| **0. Prepare** | Commit or stash the current state. Create the Firebase project (region `asia-south1`). Self-host all hotlinked images. Choose which of `root` or `live` content is the source of truth. | Clean repo, images safe | 0.5–1 d |
| **1. Scaffold** | Astro project, Firebase config, emulators, base layout, tokens, fonts, icons, header/drawer/dock/footer components | Empty shell matching the design | 1–2 d |
| **2. Port the pages** | Build every component from the table in section 5, with content from `content.seed.json` first | All six pages visually matching today's site | 3–4 d |
| **3. Firestore content** | Seed script extracts today's content from the HTML into Firestore. Build-time loader with fallback. Security rules. | Site builds from Firestore | 2 d |
| **4. Admin panel** | Auth, settings, page editors, list editors, media library, enquiries inbox, publish button and history | Client can edit everything | 5–7 d |
| **5. Contact form + email** | `submitEnquiry` function, App Check, email notification | Enquiries arrive | 1 d |
| **6. Performance** | 3D poster and lazy loading, asset compression, CSS/JS reductions, measure and tune | Targets in section 7.1 met | 2–3 d |
| **7. SEO, redirects, QA, launch** | Meta, JSON-LD, sitemap, redirects, accessibility pass, cross-browser, phone testing, DNS, handover and a short how-to for the client | Live on the real domain | 2 d |

Total about **3–4 weeks**. Phases 2 and 3 can overlap. Phase 6 can begin as soon as the home page is ported.

### Acceptance checks
- Every field in section 4.2 can be changed in the admin, and the change appears on the live site after Publish.
- Lighthouse mobile Performance is 90 or higher on every page.
- No request goes to `manidhay.com/wp-content` or to Pexels.
- The contact form creates an `enquiries` document and an email.
- Old WordPress URLs redirect with a 301.
- The site works with JavaScript disabled for everything except the 3D scenes and the form.
- Keyboard-only navigation and `prefers-reduced-motion` both work.

---

## 12. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| The old WordPress site is switched off before images are copied | Broken photos everywhere | Phase 0. Do it first. |
| Cloud Functions need the Blaze plan | Client must attach billing | Raise it now. Expected cost is low, but confirm current quotas. |
| The 3D hero is the heaviest thing on the page | Poor mobile LCP | Poster first, lazy 3D, compressed assets. Be ready to simplify the scene on low-end devices. |
| 1–3 minute publish delay surprises the client | Support calls | Show status in the admin, and explain it in the handover. |
| Client edits break the design (very long text, huge images) | Visual breakage | Field length limits, image resizing on upload, fixed layouts. |
| Admin account compromise | Defaced site | Strong passwords, optional two-factor, admins listed explicitly, revision history for rollback. |
| Placeholder content (fees, WhatsApp) goes live | Wrong information | Fields left blank hide their UI. A pre-launch checklist lists every placeholder. |
| Build reads Firestore and the read fails | Bad deploy | The build fails and does not deploy. The previous site stays up. |

---

## 13. Open questions for the client

1. Is the Firebase project and Google account owned by the client or by us? Who pays for Blaze?
2. Who gets admin logins? One person or several? Do they want two-factor login?
3. Real Academy courses, durations and fees. Can prices be shown? (Carried over from `docs/BRIEF.md`.)
4. WhatsApp number, Bangalore branch address and YouTube link.
5. May the team's names and photos stay on the site?
6. Is a 1–3 minute publish delay acceptable, or do they need edits to appear instantly?
7. Which email address receives enquiries, and should the office also get a WhatsApp notice?
8. Does the firm really do land conversion and completion certificates (the Approvals card)?
9. Keep the "Podcast" and "Blog" ideas, or drop them? Nothing in the current six pages links to them.
10. How long should enquiry data be kept, and does the client want a privacy notice under the form?
11. Domain and DNS: does `www.manidhay.com` move to Firebase Hosting on launch day?

---

## 14. What this plan deliberately leaves out

- A free-form page builder (reorder or add arbitrary sections). The fixed layout is what keeps the site fast and on-brand.
- Instant publish, user accounts for visitors, e-commerce, course payments and a blog engine. All can be added later.
- A redesign. Visual changes are limited to what the migration forces.
