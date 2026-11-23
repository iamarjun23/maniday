// Applies admin-panel edits (saved in this browser by admin/) to the page.
// Loads before main.js so anything rendered here gets the same reveal animations.
// Each section is only rebuilt if it differs from the seed in content.js, so untouched pages stay as designed.
(() => {
  const db = SITE.load(), seed = SITE.SEED();
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const plain = a => JSON.stringify(a.map(({ id, ...r }) => r));
  const edited = k => plain(db[k]) !== plain(seed[k]);
  const src = s => String(s || '').replace(/^\.\.\//, ''); // older admin copies stored team photos as ../img/...
  const emLast = (s, n = 1) => { const w = esc(s).trim().split(/\s+/), k = Math.max(0, w.length - n); return (k ? w.slice(0, k).join(' ') + ' ' : '') + '<em>' + w.slice(k).join(' ') + '</em>'; };
  const tick = '<svg class="i" aria-hidden="true"><use href="#i-ok"/></svg>';
  const rupee = n => '₹' + Number(n || 0).toLocaleString('en-IN');

  // ---- site settings: contact details, social links, home hero, search listing
  const s = db.settings, o = seed.settings, ch = k => s[k] != null && s[k] !== o[k];
  if (ch('phone')) $$('a[href^="tel:"]').forEach(a => {
    a.href = 'tel:' + s.phone.replace(/[^\d+]/g, '');
    if (a.textContent.trim() === o.phone) a.textContent = s.phone;
  });
  if (ch('email')) $$('a[href^="mailto:"]').forEach(a => {
    a.href = 'mailto:' + s.email;
    if (a.textContent.trim() === o.email) a.textContent = s.email;
  });
  ['facebook', 'instagram'].forEach(k => ch(k) && $$(`a[href="${o[k]}"]`).forEach(a => a.href = s[k]));
  if (s.whatsapp) $$('.lines a.ph').forEach(a => {
    a.href = 'https://wa.me/' + s.whatsapp.replace(/\D/g, ''); a.textContent = s.whatsapp;
    a.target = '_blank'; a.rel = 'noopener'; a.classList.remove('ph'); a.removeAttribute('title');
  });
  if (ch('office')) {
    $$('a[href*="google.com/maps/search"]').forEach(a => { a.textContent = s.office; a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.office); });
    $$('iframe[src*="google.com/maps"]').forEach(f => f.src = 'https://www.google.com/maps?q=' + encodeURIComponent(s.office) + '&z=15&output=embed');
    $$('.ftr p').forEach(p => p.textContent = p.textContent.replace('Basavanahalli, Chikmagalur 577101', s.office));
  }
  if (ch('branch')) {
    $$('.ftr p').forEach(p => p.textContent = p.textContent.replace('Branch in ' + o.branch, 'Branch in ' + s.branch));
    $$('.lines li').forEach(li => { if ($('small', li)?.textContent === 'Branch') $('p', li).textContent = s.branch; });
  }
  if ($('.hero-head')) {
    if (ch('heroLeft')) $('.hero-head .blk .big').innerHTML = emLast(s.heroLeft);
    if (ch('heroRight')) $('.hero-head .blk.right .big').innerHTML = emLast(s.heroRight);
    if (ch('heroRight') || ch('tagline')) $('.hero-head .sr').textContent = ` ${s.heroRight} ${s.tagline}`;
    if (ch('tagline')) $('.hero-head .journey p').innerHTML = emLast(s.tagline, 2);
    if (ch('seoTitle')) document.title = s.seoTitle;
    if (ch('seoDesc')) $('meta[name="description"]')?.setAttribute('content', s.seoDesc);
  }

  // ---- projects: home page shows the first few, the projects page shows all of them
  if (edited('projects')) $$('.gallery').forEach(g => {
    const sizes = [...g.children].map(f => f.className.replace('proj', '').trim()); // keep the designed big/wide rhythm
    const list = $('.filter') ? db.projects : db.projects.slice(0, sizes.length);
    g.innerHTML = list.map((p, i) => {
      const live = p.status === 'Under construction', wall = p.type === 'Compound wall';
      return `<figure class="proj ${sizes[i % sizes.length] || ''}" data-type="${wall ? 'wall' : 'building'}${live ? ' ongoing' : ''}">` +
        `<img src="${esc(src(p.img))}" alt="${esc(p.name + ', ' + p.place)}" loading="lazy" decoding="async">` +
        `<span class="tagc glass${live ? ' live' : ''}">${live ? 'Under construction' : esc(p.type)}</span>` +
        `<figcaption class="glass"><b>${esc(p.name)}</b><span>${esc(p.place)}</span></figcaption></figure>`;
    }).join('');
  });

  // ---- team (about page): two people per group, in admin order; extra people join the last group
  const groups = $$('.crew-group');
  if (edited('team') && groups.length) {
    const tones = ['--t2', '--t1', '--t4', '--t3'];
    const card = (t, i) => `<article class="mate" data-r><div class="portrait" style="background:var(${tones[i % 4]})" aria-hidden="true">` +
      esc(t.name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()) +
      (t.img ? `<img src="${esc(src(t.img))}" alt="" loading="lazy">` : '') +
      `</div><div class="body"><span class="role">${esc(t.role)}</span><h4>${esc(t.name)}</h4><p>${esc(t.bio)}</p></div></article>`;
    groups.forEach((g, i) => {
      const part = i < groups.length - 1 ? db.team.slice(i * 2, i * 2 + 2) : db.team.slice(i * 2);
      $('.crew', g).innerHTML = part.map((t, j) => card(t, i * 2 + j)).join('');
      g.hidden = !part.length;
    });
    const faces = $('.faces');
    if (faces) faces.innerHTML = db.team.filter(t => t.img).map(t => `<img class="av" src="${esc(src(t.img))}" alt="" width="48" height="48">`).join('');
    const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
    const intro = $$('main p').find(p => /^\w+ people now/.test(p.textContent));
    if (intro) intro.textContent = intro.textContent.replace(/^\w+ (people|person)/, `${words[db.team.length] ?? db.team.length} ${db.team.length === 1 ? 'person' : 'people'}`);
  }

  // ---- academy courses: cards in admin order; a course keeps its detail dialog if one exists for its title
  const grid = $('.ac-grid');
  if (edited('courses') && grid) {
    const FOR = { Beginners: 'students', Engineers: 'engineers', Homeowners: 'homeowners', 'All levels': 'students engineers homeowners' };
    const dialogs = Object.fromEntries($$('.ac-dlg').map(d => [$('h2', d).textContent.trim(), d]));
    const face = n => src(db.team.find(t => t.name === n)?.img);
    grid.innerHTML = db.courses.map((c, i) => {
      const d = dialogs[c.title], f = face(c.teacher), weeks = c.weeks ? `${esc(c.weeks)} week${c.weeks == 1 ? '' : 's'}` : '';
      if (d) { // keep the dialog's facts in step with the card
        $('.pic img', d).src = src(c.img);
        $('.price', d).textContent = rupee(c.price);
        const dd = $$('dd', d); if (dd[0]) dd[0].textContent = c.level; if (dd[1]) dd[1].textContent = weeks;
        const who = $('.who', d); if (who) { $('b', who).textContent = c.teacher; if (f) $('img', who).src = f; }
      }
      return `<article class="ac-card" data-for="${FOR[c.level] || FOR['All levels']}" data-r style="--d:${(i % 3 * 0.08).toFixed(2)}s">` +
        `<div class="pic"><img src="${esc(src(c.img))}" alt="" loading="lazy" width="1024" height="640"><span class="tagc glass">${esc(c.status && c.status !== 'Open' ? c.status : c.level)}</span>${weeks ? `<span class="wk glass">${weeks}</span>` : ''}</div>` +
        `<div class="body"><h3>${esc(c.title)}</h3><p>${esc(c.summary)}</p>` +
        (c.teacher ? `<div class="who">${f ? `<img src="${esc(f)}" alt="" width="30" height="30" loading="lazy">` : ''}<span>with <b>${esc(c.teacher)}</b></span></div>` : '') +
        `<div class="ft"><b>${rupee(c.price)}</b>` + (d
          ? `<button type="button" class="ac-open" data-open="${d.id}" aria-haspopup="dialog">View course<svg class="i" aria-hidden="true"><use href="#i-r"/></svg></button>`
          : `<a class="ac-open" href="contact.html?service=academy">Enquire<svg class="i" aria-hidden="true"><use href="#i-r"/></svg></a>`) +
        `</div></div></article>`;
    }).join('');
    const count = $('.ac-facts b'); if (count) count.textContent = db.courses.length;
  }

  // ---- services page: existing cards keep their icon, colour, buttons and photo; new services copy the plain last card
  const stack = $('.pk-stack');
  if (edited('services') && stack) {
    const all = $$('.pk-card', stack), tpl = all.at(-1).cloneNode(true);
    const titles = new Set(db.services.map(x => x.title));
    const byTitle = Object.fromEntries(all.map(c => [$('h2', c).textContent.trim(), c]));
    const spare = all.filter(c => !titles.has($('h2', c).textContent.trim())); // renamed or removed: reused for renamed ones
    const slug = t => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    stack.replaceChildren(...db.services.map((x, i) => {
      let c = byTitle[x.title] || spare.shift();
      if (!c) {
        c = tpl.cloneNode(true); c.id = slug(x.title);
        $('.ctas', c).innerHTML = `<a class="btn btn-or" href="contact.html">Enquire about ${esc(x.title.toLowerCase())}</a>`;
      }
      c.style.setProperty('--i', i);
      $('.pk-big', c).textContent = String(i + 1).padStart(2, '0');
      $('.pk-l small', c).textContent = x.audience || '';
      $('.pk-l h2', c).textContent = x.title;
      $('.pk-l p', c).textContent = x.desc || '';
      $('.pk-r ul', c).innerHTML = String(x.points || '').split('\n').map(p => p.trim()).filter(Boolean).map(p => `<li>${tick}${esc(p)}</li>`).join('');
      return c;
    }));
  }

  // ---- contact form: every request lands in the admin panel's Enquiries
  const form = $('#form');
  if (form) form.addEventListener('submit', () => { // only fires once the browser's own validation passes
    const f = new FormData(form), d = SITE.load();
    d.enquiries.unshift({
      id: SITE.uid(), name: f.get('name'), phone: f.get('phone'), email: f.get('email') || '',
      service: $('#f-svc').selectedOptions[0].text.replace(/\s*\(.*\)$/, ''),
      message: f.get('message') || '', date: SITE.day(0), status: 'New'
    });
    SITE.save(d);
  });
})();
