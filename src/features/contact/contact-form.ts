// Contact page: the call-back form and the click-to-load map.

/**
 * Pre-selects the service from ?service=…, checks the fields in the browser, then posts JSON to /api/enquiry
 * (a Firebase Hosting rewrite to the submitEnquiry function). The server checks everything again.
 * When a reCAPTCHA site key is configured, an App Check token is attached; the Firebase SDK is only
 * downloaded at that moment, so the page itself stays light.
 */
export function initContactForm() {
  const form = document.querySelector<HTMLFormElement>('#form');
  if (!form) return;
  const select = form.querySelector<HTMLSelectElement>('#f-svc')!;
  const want = new URLSearchParams(location.search).get('service');
  if (want && [...select.options].some(o => o.value === want)) select.value = want;

  const ok = form.querySelector<HTMLElement>('#ok')!, err = form.querySelector<HTMLElement>('#err')!;
  const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const label = button.innerHTML;

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    ok.hidden = err.hidden = true;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = button.dataset.sending || '…';
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const key = form.dataset.appCheckKey;
      if (key) headers['X-Firebase-AppCheck'] = await appCheckToken(key);
      const res = await fetch(form.action, {
        method: 'POST', headers,
        body: JSON.stringify({ ...data, page: location.pathname + location.search }),
      });
      if (!res.ok) throw new Error(`enquiry failed: ${res.status}`);
      form.reset();
      ok.hidden = false;
      button.innerHTML = label;
      button.removeAttribute('aria-busy');   // stays disabled: one enquiry per visit is enough
    } catch (error) {
      console.error(error);
      err.hidden = false;
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.innerHTML = label;
    }
  });
}

async function appCheckToken(siteKey: string): Promise<string> {
  const [{ initializeApp }, { initializeAppCheck, ReCaptchaV3Provider, getToken }] = await Promise.all([
    import('firebase/app'), import('firebase/app-check'),
  ]);
  const app = initializeApp({
    apiKey: import.meta.env.PUBLIC_FIREBASE_API_KEY,
    projectId: import.meta.env.PUBLIC_FIREBASE_PROJECT_ID,
    appId: import.meta.env.PUBLIC_FIREBASE_APP_ID,
  }, 'enquiry');
  const appCheck = initializeAppCheck(app, { provider: new ReCaptchaV3Provider(siteKey), isTokenAutoRefreshEnabled: false });
  return (await getToken(appCheck)).token;
}

/** Google Maps is a heavy third-party embed, so it loads only when the visitor asks for it. */
export function initMap() {
  const box = document.querySelector<HTMLElement>('.map[data-map-query]');
  box?.querySelector('button')?.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.title = box.dataset.mapTitle || 'Map';
    frame.src = `https://www.google.com/maps?q=${encodeURIComponent(box.dataset.mapQuery!)}&z=15&output=embed`;
    frame.referrerPolicy = 'no-referrer-when-downgrade';
    box.replaceChildren(frame);
  }, { once: true });
}
