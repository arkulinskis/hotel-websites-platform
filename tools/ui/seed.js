/* For screenshots of member pages (tools/ui_test.py --shots): sign up a fresh account, make one hotel site through the
   same server call the wizard uses, publish it, and leave two guest messages in the inbox (a question and a date
   request). Resolves to window.SEED = {id, slug, path, edit}. */
(async function () {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(fn, what, ms) {
    const end = Date.now() + (ms || 30000);
    while (Date.now() < end) { try { const v = fn(); if (v) return v; } catch (e) {} await sleep(150); }
    throw new Error('timed out waiting for: ' + what);
  }
  const $ = (s) => document.querySelector(s), $$ = (s) => Array.from(document.querySelectorAll(s));
  function type(input, value) {
    input.focus(); input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function post(body) {
    return fetch('_/api/ask', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) });
  }
  try {
    window.NS_NO_MAP = true;
    if (location.hash !== '#auth/signup') window.UI_READY = false;
    location.hash = '#auth/signup';
    await until(() => window.UI_READY && $$('.au-card input').length >= 3, 'sign-up');
    const inputs = $$('.au-card input[type=text], .au-card input[type=email], .au-card input[type=password]');
    type(inputs[0], 'Daina Tester'); type(inputs[1], 'shots' + Date.now() + '@example.com'); type(inputs[2], 'Hb-' + Math.random().toString(36).slice(2) + '-Kq7');
    const tick = $('.au-card input[type=checkbox]'); if (tick && !tick.checked) tick.click();
    $$('.anvil-role-btn-block button').find((b) => /Create account/.test(b.textContent)).click();
    await until(() => location.hash === '#sites' && window.UI_READY, 'signed up', 60000);
    const places = [['House of the Blackheads', 'sight', 56.9474, 24.1067], ['Rigensis', 'cafe', 56.9490, 24.1060], ['Cuba Cafe', 'bar', 56.9480, 24.1050],
      ['Lido', 'restaurant', 56.9485, 24.1040], ['National Opera', 'culture', 56.9510, 24.1130], ['Bastejkalns', 'park', 56.9520, 24.1100]]
      .map((p, i) => ({ id: 'p' + i, name: p[0], cat: p[1], lat: p[2], lng: p[3] }));
    const made = JSON.parse(await window.nsTestCall('create_site', JSON.stringify([{
      hotel: { name: 'Hotel Lācis', tagline: 'A quiet house in the old town', city: 'Riga', country: 'Latvia', area: 'Old Riga', lat: 56.9496, lng: 24.1052,
        address: 'Teātra iela 6, Rīga', features: ['wifi', 'breakfast', 'fireplace'], checkin: '14:00', checkout: '12:00', email: 'hello@example.com' },
      theme: { palette: 'riga', fonts: 'belle' }, personas: { enabled: ['foodie', 'family', 'romantic', 'business'], featured: 'romantic' }, places: places,
      rooms: [{ id: 'r1', name: 'Double Room', text: 'Quiet, facing the courtyard.', guests: '2', price: '€95', photos: [], tags: ['double', 'quiet'] },
        { id: 'r2', name: 'Donaudampfschifffahrtsgesellschaftskapitänszimmer', text: 'A very long room name, to check wrapping.', guests: '3', price: '€140', photos: [], tags: ['family'] }],
      booking: { channels: [{ kind: 'booking', url: 'https://www.booking.com/' }], request: { on: true } },
      faq: [{ q: 'Is there a lift?', a: 'Yes, to every floor.' }] }])));
    if (!made || !made.id) throw new Error('create_site failed: ' + JSON.stringify(made));
    const slug = 'hotel-lacis-' + Date.now().toString(36);
    const pub = JSON.parse(await window.nsTestCall('publish_site', JSON.stringify([made.id, slug])));
    if (!pub || !pub.ok) throw new Error('publish_site failed: ' + JSON.stringify(pub));
    await post({ s: slug, name: 'Marta Ozola', email: 'marta@example.com', lang: 'lv', t: 9000,
      message: 'Hello! Do you have a cot for a one-year-old, and is breakfast served before 7:00?' });
    await post({ s: slug, kind: 'dates', name: 'Jean Tremblay', email: 'jean@example.com', message: 'We arrive by train.', lang: 'fr', t: 9000,
      details: { arrive: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), nights: 3, adults: 2, children: 1, room: 'Double Room', phone: '+1 514 555 0100' } });
    window.SEED = { id: made.id, slug: slug, path: new URL(pub.site.url).pathname, edit: '#edit/' + encodeURIComponent(made.id) };
    return window.SEED;
  } catch (e) {
    return { error: String(e && e.message || e) };
  }
})();
