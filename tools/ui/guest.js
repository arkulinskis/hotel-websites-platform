/* Guest-site test (tools/ui_test.py --only guest.js): the published Hotel Kristofs page, as a visitor.
   Picking a guest profile redraws the page without an error (hero line, menu pill, filtered places); the photo viewer
   takes the keyboard and gives it back; the 3D map only starts near the neighbourhood section; owner-typed links are
   made safe; what crawlers read without JavaScript is on the page. Resolves to {ok, log}. */
(async function () {
  const log = [], bad = [], errors = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(fn, what, ms) {
    const end = Date.now() + (ms || 15000);
    while (Date.now() < end) { try { const v = fn(); if (v) return v; } catch (e) {} await sleep(150); }
    throw new Error('timed out waiting for: ' + what);
  }
  const $ = (s, d) => (d || document).querySelector(s), $$ = (s, d) => Array.from((d || document).querySelectorAll(s));
  function check(cond, what) { log.push((cond ? 'ok   ' : 'BAD  ') + what); if (!cond) bad.push(what); }
  window.addEventListener('error', (e) => errors.push(String(e.message || e)));
  try {
    const NS = window.NSSite;
    // 1. links the owner typed
    const U = NS.safeUrl;
    check(U('java\tscript:alert(1)') === '' && U(' javascript:alert(1)') === '' && U('data:text/html,x') === '' && U('JAVASCRIPT:x', true) === '', 'script links are refused');
    check(U('https://booking.com/x') === 'https://booking.com/x' && U('www.hotel.lv/rooms') === 'https://www.hotel.lv/rooms', 'web links pass; www. gets https://');
    check(U('info@hotel.lv') === 'mailto:info@hotel.lv' && U('+371 2925 8707') === 'tel:+37129258707' && U('mailto:a@b.lv', true) === '', 'emails and phones become links, never frames');
    check(!$$('a[href]').some((a) => /^\s*javascript:/i.test(a.getAttribute('href'))), 'no script link on the page');
    check(NS.aWalk(4) === 'a 4 min walk' && NS.aWalk(8) === 'an 8 min walk' && NS.aWalk(60) === NS.fmtWalk(60), 'walking times read as English inside a sentence ("is a 4 min walk from")');

    // 2. crawlers
    const ns = $('noscript');
    check(!!ns && /<h2>Rooms<\/h2>/.test(ns.textContent || ns.innerHTML) && /Questions/.test(ns.textContent || ns.innerHTML), 'rooms and questions are readable without JavaScript');
    check($$('script[type="application/ld+json"]').some((s) => /"FAQPage"/.test(s.textContent)), 'FAQ data for search engines');
    check(!!$('link[rel=preload][as=image]'), 'the first hero photo is preloaded');

    // 3. the map waits
    check(!$('.ns-map'), 'the 3D map has not started at the top of the page');

    // 4. pick a guest profile
    const card = await until(() => $('.ns-per[data-persona]:not(.all)'), 'profile cards');
    const id = card.getAttribute('data-persona');
    card.focus(); card.click();
    await sleep(500);
    check(!errors.length, 'picking a profile raises no error' + (errors.length ? ': ' + errors.join(' / ') : ''));
    check(!!$('.ns-hero-for'), 'the hero says who the page is now for');
    check(!!$('.ns-nav .ns-pill'), 'the menu shows the chosen profile');
    check(($('.ns-per.on') || {}).getAttribute && $('.ns-per.on').getAttribute('data-persona') === id && $('.ns-per.on').getAttribute('aria-pressed') === 'true', 'the chosen card is marked pressed');
    check(document.activeElement && document.activeElement.getAttribute('data-persona') === id, 'the keyboard stays on the chosen card after the redraw');
    check(!$$('.ns-sec').some((s) => s.classList.contains('reveal') && !s.classList.contains('in') && s.getBoundingClientRect().top < innerHeight && s.getBoundingClientRect().bottom > 0), 'redrawn sections stay visible');
    $('.ns-nav .ns-pill').click();
    await sleep(400);
    check(!$('.ns-hero-for') && !$('.ns-nav .ns-pill') && !errors.length, '"Show everything" clears the profile');

    // 5. the photo viewer and the keyboard
    const pic = await until(() => $('.ns-gal img[data-lb]'), 'gallery photo');
    pic.scrollIntoView({ block: 'center' });
    await sleep(300);
    pic.focus();
    pic.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    const box = await until(() => $('.ns-modal .ns-modal-box'), 'photo viewer');
    check($('.ns-modal').contains(document.activeElement), 'the keyboard moves into the photo viewer');
    check(!!box.getAttribute('aria-label') && ($('.ns-lb img', box).alt || '').length > 0, 'the viewer and its photo have names');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(200);
    check(!$('.ns-modal') && document.activeElement === pic, 'Escape closes it and focus returns to the photo');

    // 6. the map starts near its section
    $('#ns-neighborhood').scrollIntoView({ block: 'start' });
    await until(() => $('.ns-map'), 'the map starts when its section is near', 10000);
    check(true, 'the map starts when its section is near');
    const show = $('.ns-s-stay [data-show-place]');
    check(!show || !!NS.site.state.map, '"Show on map" has a map to show');

    // 7. forms: the bot trap is not a field a form filler would fill
    check(!$('input[name=website]') && !!$('input[name=ns_hp]'), 'the hidden bot trap has a meaningless name');
    check(!errors.length, 'no script errors' + (errors.length ? ': ' + errors.join(' / ') : ''));
    log.push(bad.length ? 'PROBLEMS: ' + bad.join(' | ') : 'PASSED');
    return { ok: !bad.length, log: log };
  } catch (e) {
    log.push(String(e && e.message || e));
    return { ok: false, log: log };
  }
})();
