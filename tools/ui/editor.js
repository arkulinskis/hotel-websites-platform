/* Editor test (tools/ui_test.py --only editor.js): the editor never loses what the owner made.
   1. "Write it for me" asks before it replaces a text the owner wrote.
   2. Editing an English text carries its translation along and marks it "check" in the Languages tab.
   3. A room the owner closed stays closed when the panel is drawn again; a new room opens.
   4. "Scan again": an empty answer changes nothing; stars and tips follow a place to its new id; a starred place the
      new scan misses stays; plain places that are gone, go.
   5. A save that meets a newer version on the server asks which one to keep, and "Keep my version" saves it.
   Resolves to {ok, log}. */
(async function () {
  const log = [], bad = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(fn, what, ms) {
    const end = Date.now() + (ms || 20000);
    while (Date.now() < end) { try { const v = fn(); if (v) return v; } catch (e) {} await sleep(200); }
    throw new Error('timed out waiting for: ' + what);
  }
  const $ = (s, d) => (d || document).querySelector(s), $$ = (s, d) => Array.from((d || document).querySelectorAll(s));
  function type(input, value) {
    input.focus(); input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function check(cond, what) { log.push((cond ? 'ok   ' : 'BAD  ') + what); if (!cond) bad.push(what); }
  const dialogButton = (text) => $$('.anvil-modal button, .modal button, [role=dialog] button').find((b) => b.offsetParent !== null && b.textContent.trim() === text);
  async function go(hash, ready) {
    window.UI_READY = false; location.hash = hash;
    await until(() => window.UI_READY && (!ready || ready()), hash, 40000);
    await sleep(600);
  }
  const saved = () => until(() => /^Saved/.test((($('.anvil-role-ed-save-text') || {}).textContent || '').trim()), 'autosave', 25000);
  async function signUp(email, pw, name) {
    if (window.nsTestCall) {
      await window.nsTestCall('__logout__', '[]');
      window.UI_READY = false; location.hash = '#explore';
      await until(() => window.UI_READY && location.hash === '#explore', 'signed out', 20000);
    }
    location.hash = '#auth/signup';
    await until(() => window.UI_READY && $$('.au-card input').length >= 3, 'sign-up form');
    const inputs = $$('.au-card input[type=text], .au-card input[type=email], .au-card input[type=password]');
    type(inputs[0], name); type(inputs[1], email); type(inputs[2], pw);
    const tick = $('.au-card input[type=checkbox]'); if (tick && !tick.checked) tick.click();
    $$('.anvil-role-btn-block button').find((b) => /Create account/.test(b.textContent)).click();
    await until(() => location.hash === '#sites' && window.UI_READY, 'signed up', 30000);
  }
  try {
    await signUp('editor' + Date.now() + '@example.com', 'Eq-' + Math.random().toString(36).slice(2) + '-Zt8', 'Editor Tester');
    window.NS_NO_MAP = true;
    const STORY = 'My own story, written by hand on a winter evening.', TAG = 'A quiet house in the old town', LV = 'Klusa māja vecpilsētā';
    const places = [['House of the Blackheads', 'sight', 56.9474, 24.1067], ['Rigensis', 'cafe', 56.9490, 24.1060], ['Cuba Cafe', 'bar', 56.9480, 24.1050],
      ['Lido', 'restaurant', 56.9485, 24.1040], ['National Opera', 'culture', 56.9510, 24.1130], ['Bastejkalns', 'park', 56.9520, 24.1100]]
      .map((p, i) => ({ id: 'p' + i, name: p[0], cat: p[1], lat: p[2], lng: p[3] }));
    places[1].pinned = true; places[1].note = 'Best cinnamon buns';
    places[4].pinned = true;
    const made = JSON.parse(await window.nsTestCall('create_site', JSON.stringify([{
      hotel: { name: 'Hotel Lācis', tagline: TAG, city: 'Riga', country: 'Latvia', area: 'Old Riga', lat: 56.9496, lng: 24.1052,
        address: 'Teātra iela 6, Rīga', features: ['wifi', 'breakfast'], checkin: '14:00', checkout: '12:00' },
      theme: { palette: 'riga', fonts: 'belle' }, personas: { enabled: ['foodie', 'family', 'romantic', 'business'], featured: 'romantic' }, places: places,
      story: { body: STORY }, langs: ['lv'], i18n: { lv: {} },
      rooms: [{ id: 'r1', name: 'Double Room', text: 'Quiet, facing the courtyard.', guests: '2', photos: [], tags: ['double'] }] }])));
    if (!made || !made.id) throw new Error('create_site failed: ' + JSON.stringify(made));
    const edit = '#edit/' + encodeURIComponent(made.id);

    // 1. drafts ask first
    await go(edit + '/texts', () => $('[data-k="story.body"]'));
    const story = () => $('[data-k="story.body"]').value;
    check(story() === STORY, 'the story is the one the owner wrote');
    $('[data-draft="story"]').click();
    await until(() => dialogButton('Replace'), '"Write it for me" asks before replacing');
    dialogButton('Cancel').click();
    await sleep(700);
    check(story() === STORY, 'Cancel keeps the owner\'s story');
    $('[data-draft="story"]').click();
    (await until(() => dialogButton('Replace'), 'the question again')).click();
    await until(() => story() !== STORY && story().length > 40, 'Replace writes the draft');
    check(true, 'Replace writes the draft');

    // 2. translations follow the English
    await go(edit + '/langs', () => $('[data-tr="' + TAG + '"]'));
    type($('[data-tr="' + TAG + '"]'), LV);
    await go(edit + '/basics', () => $('[data-k="hotel.tagline"]'));
    type($('[data-k="hotel.tagline"]'), TAG + '.');
    await go(edit + '/langs', () => $('[data-tr]'));
    let f = $('[data-tr="' + TAG + '."]');
    check(!!f && f.value === LV, 'a corrected English line keeps its Latvian translation');
    check(!!$('.ed-tr-check'), 'the translation is marked to check');
    $('[data-trok]').click();
    await sleep(400);
    f = $('[data-tr="' + TAG + '."]');
    check(!$('.ed-tr-check') && !!f && f.value === LV, '"Still right" clears the mark and keeps the translation');
    await go(edit + '/basics', () => $('[data-k="hotel.tagline"]'));
    type($('[data-k="hotel.tagline"]'), '');
    type($('[data-k="hotel.tagline"]'), 'Quiet rooms in the old town');
    await go(edit + '/langs', () => $('[data-tr]'));
    f = $('[data-tr="Quiet rooms in the old town"]');
    check(!!f && f.value === LV && !!$('.ed-tr-check'), 'emptied and retyped: the translation is still there, marked to check');

    // 3. rooms stay as the owner left them
    await go(edit + '/rooms', () => $('details[data-open]'));
    const first = $('details[data-open]');
    check(first.open, 'the only room starts open');
    first.open = false;
    $('[data-add="rooms"]').click();
    await sleep(500);
    const ds = $$('details[data-open]');
    check(ds.length === 2 && !ds[0].open && ds[1].open, 'a closed room stays closed after a redraw; the new room opens');

    // 4. scan again
    await go(edit + '/area', () => $('[data-rescan]') && $$('.ed-place').length);
    const row = (name) => $$('.ed-place').find((r) => r.querySelector('.nm b').textContent === name);
    const n0 = $$('.ed-place').length;
    window.NS_TEST_SCAN = { places: [], credits: [], sources: [] };
    $('[data-rescan]').click();
    await sleep(900);
    check($$('.ed-place').length === n0 && n0 === 6, 'a scan that finds nothing leaves the places alone');
    window.NS_TEST_SCAN = { credits: [], sources: ['test'], places: [
      { id: 'x1', name: 'Rigensis', cat: 'cafe', lat: 56.94901, lng: 24.10601 }, { id: 'x2', name: 'New Bakery', cat: 'cafe', lat: 56.9492, lng: 24.1055 },
      { id: 'p0', name: 'House of the Blackheads', cat: 'sight', lat: 56.9474, lng: 24.1067 }, { id: 'x3', name: 'Dome Square', cat: 'sight', lat: 56.9493, lng: 24.1048 }] };
    $('[data-rescan]').click();
    await until(() => row('New Bakery'), 'the new scan arrives');
    const rig = row('Rigensis');
    check(!!rig && !!rig.querySelector('[data-flag$=".pinned"].on') && (rig.querySelector('input[data-k$=".note"]') || {}).value === 'Best cinnamon buns', 'the star and the tip follow a place to its new id');
    check(!!row('National Opera') && !!row('National Opera').querySelector('[data-flag$=".pinned"].on'), 'a starred place the new scan misses stays');
    check(!row('Lido') && !row('Cuba Cafe') && $$('.ed-place').length === 5, 'plain places that are gone, go');
    check(rig.querySelector('[data-flag$=".pinned"]').getAttribute('aria-pressed') === 'true', 'the star says it is pressed');
    window.NS_TEST_SCAN = null;

    // 5. a newer version on the server
    await saved();
    await go(edit + '/basics', () => $('[data-k="hotel.phone"]'));
    const theirs = JSON.parse(await window.nsTestCall('get_site', JSON.stringify([made.id])));
    const other = (theirs.site || theirs).data || theirs.data;
    other.hotel.phone = '+371 2000 0001';
    await window.nsTestCall('save_site', JSON.stringify([made.id, other, null]));   // "another tab" saves while this page is open
    type($('[data-k="hotel.phone"]'), '+371 2925 8707');
    (await until(() => dialogButton('Keep my version'), 'the editor asks which version to keep', 30000)).click();
    await saved();
    const after = JSON.parse(await window.nsTestCall('get_site', JSON.stringify([made.id])));
    const mine = (after.site || after).data || after.data;
    check(mine.hotel.phone === '+371 2925 8707' && !!(mine.places || []).find((p) => p.name === 'New Bakery'), '"Keep my version" saves the owner\'s work over the other one');

    log.push(bad.length ? 'PROBLEMS: ' + bad.join(' | ') : 'PASSED');
    return { ok: !bad.length, log: log };
  } catch (e) {
    log.push(String(e && e.message || e));
    log.push('AT ' + location.hash + ' :: ' + document.body.innerText.slice(0, 500).replace(/\s+/g, ' '));
    return { ok: false, log: log };
  }
})();
