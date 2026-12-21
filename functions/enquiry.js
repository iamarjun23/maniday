// Server-side checks for the call-back form. Pure functions, so they are tested without Firebase (test/enquiry.test.js).

export const SERVICES = ['complete', 'design', 'architecture', 'approvals', 'loans', 'construction', 'walls', 'academy'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const line = v => clean(v).replace(/\s+/g, ' ');   // single-line fields feed the email subject: no CR/LF
const clean = v => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim() : '');

/**
 * Returns { spam: true } for bot submissions (honeypot filled), { errors } for bad input,
 * or { enquiry } with only the fields we store, trimmed and length-checked.
 */
export function validateEnquiry(body) {
  if (!body || typeof body !== 'object') return { errors: ['body'] };
  if (clean(body.website)) return { spam: true };   // hidden field: people never fill it in

  const name = line(body.name), phone = line(body.phone), email = line(body.email).toLowerCase();
  const service = line(body.service) || 'complete', message = clean(body.message);
  const digits = phone.replace(/\D/g, '');
  const errors = [];
  if (name.length < 2 || name.length > 80) errors.push('name');
  if (digits.length < 8 || digits.length > 15 || !/^[0-9+\s\-()]+$/.test(phone)) errors.push('phone');
  if (email && (email.length > 120 || !EMAIL.test(email))) errors.push('email');
  if (!SERVICES.includes(service)) errors.push('service');
  if (message.length > 2000) errors.push('message');
  if (errors.length) return { errors };

  return {
    enquiry: {
      name, phone, email, service, message,
      locale: body.locale === 'kn' ? 'kn' : 'en',
      page: line(body.page).slice(0, 200),
    },
  };
}

/** Plain-text email to the office. */
export function enquiryEmail(e, siteUrl) {
  const lines = [
    `Name: ${e.name}`,
    `Phone: ${e.phone}`,
    e.email && `Email: ${e.email}`,
    `Needs help with: ${e.service}`,
    e.message && `\nMessage:\n${e.message}`,
    `\nSent from ${siteUrl}${e.page || ''}`,
    `WhatsApp: https://wa.me/${e.phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`,
    `All enquiries: ${siteUrl}/admin`,
  ].filter(Boolean);
  return { subject: `Call back: ${e.name} (${e.service})`, text: lines.join('\n') };
}
