// Cloud Functions (Mumbai region):
//   submitEnquiry  POST /api/enquiry (Firebase Hosting rewrite). Validates, stores in `enquiries`, emails the office.
//   publishSite    callable from the admin. Records a publish and asks GitHub Actions to rebuild and deploy the site.
// Configuration (see docs/SETUP.md):
//   secrets   SMTP_URL (e.g. smtps://resend:API_KEY@smtp.resend.com:465), GITHUB_TOKEN (fine-grained, this repo, Actions: write)
//   params    ENQUIRY_EMAIL_TO, MAIL_FROM, GITHUB_REPO (owner/name), SITE_URL, ENFORCE_APP_CHECK
import { onRequest, onCall, HttpsError } from 'firebase-functions/v2/https';
import { setGlobalOptions } from 'firebase-functions/v2';
import { defineSecret, defineString, defineBoolean } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAppCheck } from 'firebase-admin/app-check';
import nodemailer from 'nodemailer';
import { validateEnquiry, enquiryEmail } from './enquiry.js';

initializeApp();
setGlobalOptions({ region: 'asia-south1', maxInstances: 5 });
const db = getFirestore();

const SMTP_URL = defineSecret('SMTP_URL');
const GITHUB_TOKEN = defineSecret('GITHUB_TOKEN');
const ENQUIRY_EMAIL_TO = defineString('ENQUIRY_EMAIL_TO', { default: 'info@manidhay.com' });
const MAIL_FROM = defineString('MAIL_FROM', { default: 'Manidhay website <website@manidhay.com>' });
const GITHUB_REPO = defineString('GITHUB_REPO');
const SITE_URL = defineString('SITE_URL', { default: 'https://www.manidhay.com' });
const ENFORCE_APP_CHECK = defineBoolean('ENFORCE_APP_CHECK', { default: false });
const EMAILS_PER_HOUR = 30;   // far above real enquiry volume

export const submitEnquiry = onRequest({ secrets: [SMTP_URL], memory: '256MiB', timeoutSeconds: 30 }, async (req, res) => {
  if (req.method !== 'POST') { res.set('Allow', 'POST').status(405).send('Method not allowed'); return; }
  if (Number(req.get('content-length') || 0) > 10000 || JSON.stringify(req.body ?? '').length > 10000) { res.status(413).send('Too large'); return; }

  // App Check proves the request came from our own page. Off until a reCAPTCHA key is configured.
  const token = req.get('X-Firebase-AppCheck');
  if (token) {
    try { await getAppCheck().verifyToken(token); }
    catch { res.status(401).json({ ok: false }); return; }
  } else if (ENFORCE_APP_CHECK.value()) { res.status(401).json({ ok: false }); return; }

  const result = validateEnquiry(req.body);
  if (result.spam) { res.json({ ok: true }); return; }               // look successful, store nothing
  if (result.errors) { res.status(400).json({ ok: false, errors: result.errors }); return; }

  const e = result.enquiry;
  const ref = await db.collection('enquiries').add({ ...e, status: 'new', notes: '', createdAt: FieldValue.serverTimestamp() });

  // The enquiry is saved either way; a failed email is logged and retried by nobody, so the inbox in the admin is the record.
  const smtp = SMTP_URL.value();
  if (smtp) {
    try {
      // a bot flood must not bury the office inbox: past the hourly cap enquiries are only stored (admin inbox)
      const cap = db.doc(`limits/enquiry-email-${new Date().toISOString().slice(0, 13)}`);   // one doc per UTC hour
      const allowed = await db.runTransaction(async t => {
        const n = (await t.get(cap)).get('n') ?? 0;
        if (n >= EMAILS_PER_HOUR) return false;
        t.set(cap, { n: n + 1 }); return true;
      });
      if (!allowed) { logger.warn('enquiry email cap reached', { id: ref.id }); res.json({ ok: true }); return; }
      const { subject, text } = enquiryEmail(e, SITE_URL.value());
      await nodemailer.createTransport(smtp).sendMail({ from: MAIL_FROM.value(), to: ENQUIRY_EMAIL_TO.value(), replyTo: e.email || undefined, subject, text });
      await ref.update({ emailed: true });
    } catch (err) {
      logger.error('enquiry email failed', { id: ref.id, err: String(err) });
    }
  }
  res.json({ ok: true });
});

export const publishSite = onCall({ secrets: [GITHUB_TOKEN], memory: '256MiB' }, async request => {
  if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Only admins can publish.');

  const running = await db.collection('publishes').where('status', 'in', ['queued', 'building']).limit(1).get();
  if (!running.empty) {
    const started = running.docs[0].get('createdAt')?.toDate?.() ?? new Date(0);
    // a build that has been "running" for 20 minutes has died; let a new one start
    if (Date.now() - started.getTime() < 20 * 60 * 1000) throw new HttpsError('already-exists', 'A publish is already running.');
  }

  const ref = await db.collection('publishes').add({
    status: 'queued',
    by: request.auth.token.email ?? request.auth.uid,
    createdAt: FieldValue.serverTimestamp(),
  });

  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO.value()}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN.value()}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'manidhay-publish',
    },
    body: JSON.stringify({ event_type: 'publish-site', client_payload: { publishId: ref.id } }),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    await ref.update({ status: 'failed', error: `GitHub refused the build request (${res.status})`, finishedAt: FieldValue.serverTimestamp() });
    logger.error('repository_dispatch failed', { status: res.status, detail });
    throw new HttpsError('internal', 'Could not start the build. Try again in a minute.');
  }
  return { publishId: ref.id };
});
