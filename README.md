# Manidhay Business Services website

A static marketing site for a construction and academy business in Karnataka. Pages are built with Astro, content is edited in a browser admin at `/admin`, and the result is served by Firebase Hosting. Pressing **Publish** in the admin rebuilds and redeploys the site through GitHub Actions in 1 to 3 minutes.

## Tech

| Layer | Tech |
|---|---|
| Site generator | Astro 7 (static output to `dist/`), TypeScript, plain CSS |
| 3D and motion | three.js 0.160 (home hero, floor-plan "How we work" story), scroll-scrubbed hero film frames |
| Fonts | Fontsource: Young Serif, Onest, Noto Sans/Serif Kannada (self-hosted) |
| Content | Firestore (live) with `content/site-content.json` as the snapshot used for local builds |
| Editor | `src/features/admin/`, a small Firebase Auth + Firestore + Storage app served at `/admin` |
| Backend | Firebase Cloud Functions (`functions/`, Node, region `asia-south1`): `submitEnquiry`, `publishSite` |
| Hosting and CI | Firebase Hosting, GitHub Actions (`.github/workflows/publish-site.yml`) |
| Tests | Node's built-in test runner (`tests/`, `functions/test/`) |

## Run it

```powershell
npm ci
npm run dev        # http://localhost:4321
npm test           # unit tests
npm run check      # astro type check
npm run build      # writes dist/
npm run preview    # serve dist/
```

`http://localhost:4321/admin?demo` opens the editor on an in-memory copy of the content, so nothing is saved. Without `CONTENT_SOURCE=firestore`, builds read `content/site-content.json`.

## How it is built

```
Editor ── /admin (Firebase Auth) ── saves to Firestore / Storage
                │ Publish
                ▼
        publishSite function ── GitHub repository_dispatch
                                       ▼
        publish-site.yml: npm ci → astro build (content from Firestore)
                          → firebase deploy --only hosting
                          → export Firestore to content/site-content.json and commit it
Visitor ── Firebase Hosting (static HTML) ── /api/enquiry ── submitEnquiry function ── Firestore + email
```

1. **Content.** Every page and list (projects, services, team, academy courses) is a document in Firestore. `src/shared/lib/content.ts` loads it at build time, from Firestore in CI or from `content/site-content.json` locally. Each item can be hidden; Kannada text sits beside English and is shown at `/kn` when switched on.
2. **Pages.** `src/pages/[...locale]/` holds the six pages (home, about, services, projects, academy, contact). The `[...locale]` segment produces English at `/` and Kannada at `/kn/...`. `src/layouts/BaseLayout.astro` adds the header, footer, SEO tags and the sitemap entry.
3. **Features.** `src/features/` has one folder per part of the site (`home`, `about`, `services`, `projects`, `academy`, `contact`, `admin`) with its components, browser code and data together. Anything used across pages is in `src/shared/`.
4. **Styles.** `src/shared/styles/global.css` imports every stylesheet; its import order is the cascade, so keep it. Colour tokens live in `tokens.css`: espresso and gold in light mode, deep black and gold in dark mode.
5. **Browser code.** `src/shared/scripts/site.ts` runs on every page. In `src/features/home/`, `hero-scroll.js` scrubs the hero frames with scroll, `build-story.js` runs the "How we work" story and `floorplan/` holds its three.js scene. `src/features/contact/contact-form.ts` posts enquiries. `src/features/home/unused/` holds the earlier house scene and hero film; no page loads them.
6. **3D assets.** The scenes load optimised files from `public/models/` (meshopt/Draco geometry, WebP textures) and `public/draco/`. Hero frames are in `public/hero/`. `npm run assets:3d` rebuilds the web copies from the raw sources (see below).
7. **Enquiries.** The contact form posts to `/api/enquiry`, which Hosting rewrites to the `submitEnquiry` function. It validates the input, stores it in Firestore and emails the team. `functions/.env.example` lists the mail settings.
8. **Publish.** `publishSite` checks the caller is an admin, then triggers the GitHub workflow. The workflow builds from Firestore, deploys to Hosting, and commits a fresh `content/site-content.json`. `scripts/report-publish.mjs` writes the build status back so the admin shows progress.
9. **Access rules.** `firestore.rules` and `storage.rules` allow public reads of content and admin-only writes. Admin rights are a custom claim set with `npm run admin:grant`.

## Folders

The repo holds three separate things. Only the first is built and deployed.

**1. The website** (everything at the top level except the two folders below)

| Path | What it is |
|---|---|
| `src/pages`, `src/layouts` | Routes and the page shell |
| `src/features` | One folder per part of the site, including the editor (`admin`) |
| `src/shared` | Shared components, styles, browser code, content and i18n helpers |
| `public/` | Files copied to the site as they are: optimised 3D (`public/models`), hero frames (`public/hero`), images, favicon |
| `content/site-content.json` | Content snapshot from the last publish |
| `functions/` | Cloud Functions (contact form, publish) and their tests |
| `scripts/` | Firestore seed and export, admin grant, 3D optimiser, publish reporter |
| `tests/` | Content, i18n and floor-plan tests |
| `docs/` | Setup guide and migration notes |
| `firebase.json`, `*.rules` | Hosting config, security headers, Firestore and Storage access rules |

**2. `3d-studio/`: the 3D and film workshop** (local only, not in git)

Blender and Python sources for the house, apartments and floor-plan models, the villa film pipeline (photo passes, cuts, sound, doors), raw textures, HDRs, furniture and plant scans, and renders. Nothing here is served. After re-exporting a model, `npm run assets:3d` writes the web copies into `public/models/`; the scripts write hero frames into `public/hero/`.

**3. `archive/`: old things, kept for reference** (local only, not in git)

The old static site (`static-site/`), old briefs (`docs/`), design previews (`previews/`) and an older house model (`old-house-model/`). Nothing here is built or used.

## Setting it up from scratch

Firebase project, GitHub secrets, mail, admin users, Kannada and launch steps are in [docs/SETUP.md](docs/SETUP.md). Why the site moved from WordPress to Astro and Firebase is in [docs/MIGRATION-ASTRO-FIREBASE.md](docs/MIGRATION-ASTRO-FIREBASE.md).
