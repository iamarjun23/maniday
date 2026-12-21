# Manidhay website: setup and running it

The site is a static Astro build served by Firebase Hosting. Content lives in Firestore and is edited at `/admin`.
Pressing **Publish** in the admin rebuilds and redeploys the site through GitHub Actions (1–3 minutes).

```
Editor ── /admin (Firebase Auth) ── saves to Firestore / Storage
                │ Publish
                ▼
        publishSite function ── GitHub repository_dispatch
                                       ▼
        .github/workflows/publish-site.yml: build from Firestore → firebase deploy → commit content snapshot
Visitor ── Firebase Hosting (static) ── contact form ── submitEnquiry function ── Firestore + email
```

## 1. Working on the code

```powershell
npm ci
npm run dev            # http://localhost:4321  (content from content/site-content.json)
```

- `http://localhost:4321/admin?demo` opens the editor against an in-memory copy of the content: nothing is saved.
- `npm test` runs the unit tests; `cd functions; npm test` runs the enquiry tests; `npm run check` type-checks.
- `npm run build` writes the site to `dist/`. Without `CONTENT_SOURCE=firestore` it uses `content/site-content.json`.

| Where | What |
|---|---|
| `src/pages/[...locale]/` | The six pages. English at `/`, Kannada at `/kn` when switched on |
| `src/features/` | One folder per part of the site: `home`, `about`, `services`, `projects`, `academy`, `contact`, and `admin` (the site editor) |
| `src/shared/components/` | Header, footer and sections shared by the pages |
| `src/shared/styles/` | The stylesheets; the import order in `global.css` is the cascade |
| `src/shared/scripts/` | Browser code for every page (`site.ts`) and device checks (`device.js`) |
| `src/shared/lib/` | Content loading, Kannada/English helpers, image handling, icons |
| `content/site-content.json` | The content as of the last publish (or the seed before the first one) |
| `functions/` | `submitEnquiry` and `publishSite` |
| `scripts/` | Seed/export Firestore, grant admin, optimise 3D assets, report publish status |
| `3d-studio/house.py` | Blender script for the 3D house; raw textures in `3d-studio/tex/` (not committed) |

## 2. Firebase project (once, in the client's Google account)

1. [console.firebase.google.com](https://console.firebase.google.com) → **Add project** (e.g. `manidhay-site`). Upgrade to **Blaze**.
2. **Firestore** → Create database → location **asia-south1 (Mumbai)**, production mode.
3. **Authentication** → Sign-in method → enable **Email/Password**.
4. **Storage** → Get started (same region).
5. Project settings → **Add app** → Web. Copy the config into `.env` (see `.env.example`) and into the GitHub variables in step 6.
6. Install the CLI and deploy rules and functions:

```powershell
npm install -g firebase-tools
firebase login
firebase use --add                      # pick the project, alias "default"
cd functions; npm ci; cd ..
copy functions\.env.example functions\.env   # then fill in the values
firebase functions:secrets:set SMTP_URL      # see section 4
firebase functions:secrets:set GITHUB_TOKEN  # see section 3
firebase deploy --only firestore,storage,functions
```

7. Load the content and make the first editor:

```powershell
gcloud auth application-default login
$env:FIREBASE_PROJECT_ID = "manidhay-site"
npm run content:seed                      # asks before writing
# Firebase console → Authentication → Add user (email + password), then:
npm run admin:grant -- owner@example.com
```

## 3. Publishing through GitHub Actions (once)

The publish workflow runs from the repository's **default branch**, so merge this branch first.

**a. Let GitHub deploy without a stored key** (Workload Identity Federation). In Cloud Shell, with your values:

```bash
PROJECT=manidhay-site; REPO=owner/name
PROJECT_NUMBER=$(gcloud projects describe $PROJECT --format='value(projectNumber)')
gcloud iam service-accounts create site-publisher --project $PROJECT
SA=site-publisher@$PROJECT.iam.gserviceaccount.com
for role in roles/firebasehosting.admin roles/datastore.user roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding $PROJECT --member serviceAccount:$SA --role $role
done
gcloud iam workload-identity-pools create github --project $PROJECT --location global
gcloud iam workload-identity-pools providers create-oidc github --project $PROJECT --location global \
  --workload-identity-pool github --issuer-uri https://token.actions.githubusercontent.com \
  --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository" \
  --attribute-condition "assertion.repository=='$REPO'"
gcloud iam service-accounts add-iam-policy-binding $SA --project $PROJECT --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$REPO"
echo "projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/providers/github"
```

**b. GitHub repository → Settings → Secrets and variables → Actions → Variables:**

| Variable | Value |
|---|---|
| `FIREBASE_PROJECT_ID` | `manidhay-site` |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | the line printed above |
| `GCP_SERVICE_ACCOUNT` | `site-publisher@manidhay-site.iam.gserviceaccount.com` |
| `PUBLIC_FIREBASE_API_KEY`, `PUBLIC_FIREBASE_AUTH_DOMAIN`, `PUBLIC_FIREBASE_STORAGE_BUCKET`, `PUBLIC_FIREBASE_APP_ID` | from the web app config |
| `PUBLIC_RECAPTCHA_SITE_KEY` | optional, section 5 |

**c. The token the Publish button uses:** GitHub → Settings → Developer settings → Fine-grained tokens → new token,
only this repository, permission **Contents: Read and write** (needed to send `repository_dispatch`). Store it with
`firebase functions:secrets:set GITHUB_TOKEN` and set `GITHUB_REPO=owner/name` in `functions/.env`. Tokens expire:
put the expiry date in the handover notes.

If the default branch is protected, allow the workflow (`github-actions[bot]`) to push, or the content snapshot step is
skipped (the publish itself still succeeds).

## 4. Enquiry emails

`submitEnquiry` saves every enquiry in Firestore (the **Enquiries** inbox in the admin) and emails it through SMTP.
Set one secret, `SMTP_URL`:

- **The office already uses Google Workspace / Gmail:** create an app password for the sending account
  (Google Account → Security → App passwords), then
  `smtps://website%40manidhay.com:APP_PASSWORD@smtp.gmail.com:465` (`%40` is the `@` in the address).
- **Otherwise, Resend:** add and verify `manidhay.com` at resend.com (two DNS records), create an API key, then
  `smtps://resend:re_YOUR_KEY@smtp.resend.com:465`. Check the free tier's current daily limit.

`ENQUIRY_EMAIL_TO` and `MAIL_FROM` in `functions/.env` set the recipient and sender. If `SMTP_URL` is empty, enquiries
are still stored; nothing is emailed.

## 5. Bot protection (optional, recommended before launch)

The form already has a hidden honeypot field and server-side checks. To add App Check:
create a reCAPTCHA v3 key for `www.manidhay.com`, register it in Firebase → App Check for the web app, set the
`PUBLIC_RECAPTCHA_SITE_KEY` variable and publish. Once enquiries arrive normally, set `ENFORCE_APP_CHECK=true` in
`functions/.env` and redeploy functions.

## 6. Kannada

Every text field in the admin has a Kannada box; a blank one shows the English text. When the translations are in:
**Site settings → Languages → Publish the Kannada pages**, then Publish. That adds `/kn/...` pages, a language switch in
the header and `hreflang` links. The few interface words in `src/shared/lib/i18n.ts` (Menu, Call us, Next…) were drafted in
Kannada by the developer and need a native speaker's check.

## 7. Going live on www.manidhay.com

1. Before switching DNS: every photo is already self-hosted, so the old WordPress site can go once DNS moves.
2. Firebase → Hosting → **Add custom domain** `www.manidhay.com`, and `manidhay.com` redirecting to it. Add the DNS
   records it shows at the registrar.
3. After DNS moves, check a few old URLs redirect: `/about/`, `/contact-us/`, `/projects/anything`, `/blog/`.
4. Submit `https://www.manidhay.com/sitemap-index.xml` in Google Search Console.

## 8. Day to day

- **Edit and publish:** `/admin` → change, **Save**, then **Publish**. Status shows on the dashboard.
- **New editor:** Authentication → Add user, then `npm run admin:grant -- their@email`. Remove with `--remove`.
- **Undo a bad publish:** every publish commits `content/site-content.json`. Restore an older one with
  `git show <commit>:content/site-content.json > old.json`, then `npm run content:seed -- old.json`, then Publish.
- **3D model:** run `3d-studio/house.py` in Blender to export `3d-studio/house.glb`, then `npm run assets:3d`.
- **Floor plan ("How we work"):** edit `src/features/home/floorplan/floorplan.json`, run `blender -b -P 3d-studio/floorplan.py -- 3d-studio/floorplan.glb 3d-studio/_tex`, then `npm run assets:3d -- floorplan`.

## 9. Before launch: placeholders to confirm with the client

- Academy course names, durations, fees, batch date and seat count (all invented). A blank fee hides the price.
- WhatsApp number (blank, so hidden), Bangalore branch address, YouTube link.
- Team names and photos: permission to publish them.
- Approvals service: does the firm do land conversion and completion certificates?
- How long enquiries are kept; the privacy line under the form.
