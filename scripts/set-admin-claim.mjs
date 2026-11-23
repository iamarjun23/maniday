// Gives (or removes) admin rights. There is no public sign-up: create the person in
// Firebase console → Authentication → Add user, then:
//   npm run admin:grant -- someone@example.com
//   npm run admin:grant -- someone@example.com --remove
// They must sign out and back in for the change to apply.
import { admin } from './firebase-admin.mjs';

const email = process.argv[2];
if (!email || email.startsWith('--')) { console.error('Usage: npm run admin:grant -- someone@example.com [--remove]'); process.exit(1); }
const remove = process.argv.includes('--remove');
const { auth } = admin();
const user = await auth.getUserByEmail(email).catch(() => null);
if (!user) { console.error(`No user with email ${email}. Add them in Firebase console → Authentication first.`); process.exit(1); }
await auth.setCustomUserClaims(user.uid, { ...(user.customClaims ?? {}), admin: !remove });
console.log(`${email} is ${remove ? 'no longer' : 'now'} an admin.`);
