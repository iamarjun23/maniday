// Static site. Content comes from Firestore at build time (src/shared/lib/content.ts),
// so every Publish in the admin is a fresh build and deploy.
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://www.manidhay.com',
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'file' },          // about.html, served as /about by Firebase Hosting cleanUrls
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  image: {
    // images uploaded in the admin live in Cloud Storage; the build downloads and optimises them
    remotePatterns: [
      { protocol: 'https', hostname: 'firebasestorage.googleapis.com' },
      { protocol: 'https', hostname: 'storage.googleapis.com' },
    ],
  },
  integrations: [
    sitemap({ filter: page => !page.includes('/admin') && !page.includes('/404') && !page.includes('/preview-3d') }),
  ],
  vite: {
    build: { assetsInlineLimit: 0 },
  },
});
