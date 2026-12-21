import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEnquiry, enquiryEmail } from '../enquiry.js';

const good = { name: 'Asha K', phone: '+91 98450 12345', email: 'Asha@Example.com', service: 'walls', message: 'Plot in Mudigere', locale: 'kn', page: '/kn/contact' };

test('accepts a normal enquiry and keeps only known fields', () => {
  const { enquiry } = validateEnquiry({ ...good, extra: 'x' });
  assert.deepEqual(enquiry, { name: 'Asha K', phone: '+91 98450 12345', email: 'asha@example.com', service: 'walls', message: 'Plot in Mudigere', locale: 'kn', page: '/kn/contact' });
});

test('email and message are optional; missing service means the whole project', () => {
  const { enquiry } = validateEnquiry({ name: 'Ravi', phone: '9845012345' });
  assert.equal(enquiry.service, 'complete');
  assert.equal(enquiry.email, '');
  assert.equal(enquiry.locale, 'en');
});

test('a filled honeypot is treated as spam', () => {
  assert.deepEqual(validateEnquiry({ ...good, website: 'http://spam' }), { spam: true });
});

test('rejects bad input field by field', () => {
  assert.deepEqual(validateEnquiry({ ...good, name: 'A' }).errors, ['name']);
  assert.deepEqual(validateEnquiry({ ...good, phone: '12345' }).errors, ['phone']);
  assert.deepEqual(validateEnquiry({ ...good, phone: '98450abc12' }).errors, ['phone']);
  assert.deepEqual(validateEnquiry({ ...good, email: 'not-an-email' }).errors, ['email']);
  assert.deepEqual(validateEnquiry({ ...good, service: 'hack' }).errors, ['service']);
  assert.deepEqual(validateEnquiry({ ...good, message: 'x'.repeat(2001) }).errors, ['message']);
  assert.deepEqual(validateEnquiry(null).errors, ['body']);
});

test('strips control characters and ignores non-string values', () => {
  const { enquiry } = validateEnquiry({ ...good, name: 'Asha\u0000 K', message: { $gt: '' } });
  assert.equal(enquiry.name, 'Asha K');
  assert.equal(enquiry.message, '');
});

test('email body has a WhatsApp link with the Indian country code added to 10-digit numbers', () => {
  const { subject, text } = enquiryEmail({ ...good, phone: '98450 12345' }, 'https://www.manidhay.com');
  assert.match(subject, /Asha K \(walls\)/);
  assert.match(text, /wa\.me\/919845012345/);
});

test('line breaks in single-line fields are flattened (no header injection via the subject)', () => {
  const { enquiry } = validateEnquiry({ ...good, name: 'Asha\r\nBcc: x@evil.com' });
  assert.equal(enquiry.name, 'Asha Bcc: x@evil.com');
});
