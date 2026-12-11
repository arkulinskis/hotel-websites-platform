/* ns-editor.js: the site editor's field panels (window.NSEd), kept as one JavaScript engine.
   Every field is bound to a path in the site JSON (data-k="hotel.name"); the Python page (client_code/Pages/Edit) owns
   the frame around it: top bar, the tab rail, saving (save_site with a version number), the Publish panel, the
   dialogs (photo library, confirm) and the live preview (Components/SitePreview, also drawn here by NSEd.preview).

     NSEd.create(el, dataJson, siteJson, hooks) -> ed
       ed.draw(tab)          draw one tab's panel into el ('start', 'basics', 'look', 'texts', 'rooms', 'media', 'area',
                             'guests', 'booking', 'langs'; 'publish' is a Python Form)
       ed.dataJson()         the site JSON now (what save_site stores)
       ed.data()             the live JS object (for NSApp.exportSite)
       ed.get(path) / ed.set(path, value)   one field (the Publish panel's SEO fields)
       ed.setSite(siteJson)  status / url after publishing
       ed.setPersona(id)     the Guests tab opens that profile
       ed.setPreview(p)      the NSEd.preview object: every change is pushed to it
       ed.top()              JSON {name, personas: [{id, name}]} for the top bar
       ed.destroy()
     hooks (Python functions): changed(optsJson), tab(name), persona(id), library(kind, multi, refsJson) -> JSON
       list of refs or "upload", previewMsg(msgJson)
     NSEd.preview(el, onMessage) -> {push(data), post(msg), fit(device), destroy()}   the iframe preview (ns-site.js)
     NSEd.statsHtml(statsJson) + NSEd.statsBind(el)   the visits chart (SVG) of the Publish panel
   Server calls inside the engine go through UI.api / UI.apiQuiet (ns-app.js -> Python). */
(function () {
  'use strict';
  var esc = UI.esc, NS = window.NSSite;
  var TABS = [['start', 'Overview', 'grid'], ['basics', 'Hotel', 'home'], ['look', 'Look', 'sparkle'], ['texts', 'Texts', 'edit'], ['rooms', 'Rooms', 'bed'],
    ['media', 'Media', 'image'], ['area', 'Area', 'map'], ['guests', 'Guests', 'users'], ['booking', 'Booking', 'calendar'], ['langs', 'Languages', 'lang'], ['publish', 'Publish', 'globe']];
  UI.ICONS.bed = '<path d="M3 18v-7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v7M3 15h18M3 18v2M21 18v2"/><path d="M6 9V7h5v2M13 9V7h5v2"/>';
  var SECTION_TAB = { hero: 'look', personas: 'guests', story: 'texts', highlights: 'texts', rooms: 'rooms', walkthrough: 'media', gallery: 'media', stay: 'guests',
    neighborhood: 'area', film: 'media', dining: 'media', reviews: 'booking', booking: 'booking', faq: 'booking', contact: 'basics' };
  var TAB_SECTION = { look: 'hero', texts: 'story', rooms: 'rooms', media: 'gallery', area: 'neighborhood', guests: 'stay', booking: 'booking', basics: 'contact' };
  var HL_ICONS = ['home', 'cup', 'fork', 'glass', 'fire', 'book', 'bike', 'train', 'walk', 'wifi', 'star', 'heart', 'key', 'leaf', 'sun', 'moon', 'parking', 'paw', 'baby', 'sparkle', 'building', 'clock', 'info', 'shield', 'card', 'plane', 'calendar', 'route', 'euro', 'suitcase', 'x'];

  /* ------------------------------------------------------------------ paths in the site JSON */
  function get(obj, path) {
    var parts = String(path).split('.'), cur = obj;
    for (var i = 0; i < parts.length; i++) { if (cur == null) return undefined; cur = cur[parts[i]]; }
    return cur;
  }
  function set(obj, path, value) {
    var parts = String(path).split('.'), cur = obj;
    for (var i = 0; i < parts.length - 1; i++) {
      var k = parts[i];
      if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = /^\d+$/.test(parts[i + 1]) ? [] : {};
      cur = cur[k];
    }
    cur[parts[parts.length - 1]] = value;
  }
  function list(obj, path) { var v = get(obj, path); if (!Array.isArray(v)) { v = []; set(obj, path, v); } return v; }

  /* ------------------------------------------------------------------ field builders */
  function fld(label, path, o) {
    o = o || {};
    var v = get(D(), path); v = v == null ? '' : v;
    var attrs = ' data-k="' + esc(path) + '"' + (o.num ? ' data-num' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.max ? ' maxlength="' + o.max + '"' : '');
    var input = o.area ? '<textarea' + attrs + ' rows="' + (o.rows || 4) + '"' + (o.tall ? ' class="tall"' : '') + '>' + esc(v) + '</textarea>'
      : '<input type="' + (o.type || 'text') + '"' + attrs + ' value="' + esc(Array.isArray(v) ? v.join(', ') : v) + '"' + (o.csv ? ' data-csv' : '') + '>';
    return '<label class="ui-field"><span>' + esc(label) + (o.opt ? ' <em>(optional)</em>' : '') + '</span>' + input + (o.hint ? '<p class="ui-hint">' + o.hint + '</p>' : '') + '</label>';
  }
  function sel(label, path, opts, o) {
    var v = get(D(), path);
    return '<label class="ui-field"><span>' + esc(label) + '</span><select data-k="' + esc(path) + '"' + ((o && o.num) ? ' data-num' : '') + '>' + opts.map(function (x) {
      return '<option value="' + esc(x[0]) + '"' + (String(v == null ? '' : v) === String(x[0]) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></label>';
  }
  function chip(path, value, label) {
    var arr = get(D(), path) || [];
    return '<label class="ed-chip"><input type="checkbox" data-arr="' + esc(path) + '" value="' + esc(value) + '"' + (arr.indexOf(value) >= 0 ? ' checked' : '') + '>' + esc(label) + '</label>';
  }
  function tools(path, i, n) {
    return '<span class="ed-box-tools">' + (i > 0 ? '<button class="ed-icb" data-mv="' + path + '.' + i + '" data-dir="-1" title="Move up" aria-label="Move up">' + UI.icon('chevron', 'up') + '</button>' : '') +
      (i < n - 1 ? '<button class="ed-icb" data-mv="' + path + '.' + i + '" data-dir="1" title="Move down" aria-label="Move down">' + UI.icon('chevron') + '</button>' : '') +
      '<button class="ed-icb" data-del="' + path + '.' + i + '" title="Remove" aria-label="Remove">' + UI.icon('trash') + '</button></span>';
  }
  function pics(path, o) {
    o = o || {};
    var v = get(D(), path);
    if (o.single) {
      return '<div class="ui-field"><span>' + esc(o.label || 'Photo') + '</span>' + (v ? '<div class="ed-pic big" style="' + NSApp.coverStyle(v) + '"><button data-unpick="' + esc(path) + '" aria-label="Remove">' + UI.icon('x') + '</button></div>' : '') +
        '<div class="ui-row" style="margin-top:8px"><button class="ui-btn sm" data-pick1="' + esc(path) + '" data-kind="' + (o.kind || 'image') + '">' + UI.icon('image') + (v ? 'Change' : 'Choose') + '</button>' +
        '<button class="ui-btn sm ghost" data-upload1="' + esc(path) + '" data-kind="' + (o.kind || 'image') + '">' + UI.icon('plus') + 'Upload' + (o.kind === 'pano' ? ' 360° photo' : o.kind === 'video' ? ' video' : '') + '</button></div>' + (o.hint ? '<p class="ui-hint">' + o.hint + '</p>' : '') + '</div>';
    }
    var arr = Array.isArray(v) ? v : [];
    return '<div class="ui-field"><span>' + esc(o.label || 'Photos') + '</span><div class="ed-pics">' + arr.map(function (ref, i) {
      return '<div class="ed-pic" style="' + NSApp.coverStyle(ref) + '"><button data-unpick="' + esc(path) + '" data-i="' + i + '" aria-label="Remove">' + UI.icon('x') + '</button></div>';
    }).join('') + '<button class="ed-addpic" data-pick="' + esc(path) + '" title="Choose from your photos" aria-label="Choose from your photos">' + UI.icon('plus') + '</button></div>' +
      '<button class="ui-btn sm ghost" data-upload="' + esc(path) + '">' + UI.icon('camera') + 'Upload photos</button></div>';
  }

  /* The owner's texts the Languages tab offers for translation, by group (paths in the site JSON; * = every item).
     Translations live in data.i18n[lang][english text] (see site/15-i18n.js). */
  var TR_GROUPS = [
    ['The hotel', ['hotel.tagline', 'hotel.kind', 'hotel.area', 'hotel.checkin_note', 'hotel.breakfast', 'hotel.building', 'hotel.airport', 'hotel.parking']],
    ['Opening screen', ['hero.headline']],
    ['Section titles', ['sections.*.title']],
    ['Your story', ['story.eyebrow', 'story.title', 'story.body', 'story.caption', 'story.image_alt']],
    ['Why stay here', ['highlights.*.title', 'highlights.*.text']],
    ['Rooms', ['rooms_intro', 'rooms.*.name', 'rooms.*.beds', 'rooms.*.text', 'rooms.*.features.*']],
    ['Photos, videos and tours', ['gallery.title', 'gallery.items.*.caption', 'walkthrough.title', 'walkthrough.lead', 'walkthrough.items.*.title',
      'walkthrough.items.*.text', 'walkthrough.items.*.stops.*.caption', 'videos.*.title', 'videos.*.text']],
    ['Neighbourhood', ['neighborhood.title', 'neighborhood.intro', 'places.*.note']],
    ['Guests', ['personas.title', 'personas.lead', 'personas.overrides.*.intro', 'personas.overrides.*.tip']],
    ['Dining', ['dining.eyebrow', 'dining.title', 'dining.body', 'dining.short', 'dining.facts.*.text', 'dining.link_label']],
    ['Booking and payment', ['booking.intro', 'booking.step1', 'booking.step3', 'booking.payment.when', 'booking.payment.note', 'booking.perk',
      'booking.channels.*.label', 'booking.policies.*.title', 'booking.policies.*.text', 'booking.request.note', 'booking.after.return_perk']],
    ['Questions', ['faq.*.q', 'faq.*.a']],
    ['Getting here', ['contact.directions.*.title', 'contact.directions.*.text']],
    ['Search engines', ['seo.title', 'seo.description']]
  ];
  var EXTRA_LANGS = ['lv', 'ru', 'de', 'fr'];
  var LANG_HINTS = { fr: 'Hotels in Quebec must offer French' };
  function collectTexts(obj, path) {
    var parts = path.split('.'), out = [];
    (function walk(cur, i) {
      if (cur == null) return;
      if (i === parts.length) { if (typeof cur === 'string' && cur.trim()) out.push(cur); return; }
      if (parts[i] === '*') {
        if (Array.isArray(cur)) cur.forEach(function (x) { walk(x, i + 1); });
        else if (typeof cur === 'object') Object.keys(cur).forEach(function (k) { walk(cur[k], i + 1); });
        return;
      }
      walk(cur[parts[i]], i + 1);
    })(obj, 0);
    return out;
  }
  /* [{group, texts: [english…]}] without repeats, and the set of every text */
  function translatable(data) {
    var seen = {}, groups = [];
    TR_GROUPS.forEach(function (g) {
      var texts = [];
      g[1].forEach(function (path) { collectTexts(data, path).forEach(function (t) { if (!seen[t]) { seen[t] = 1; texts.push(t); } }); });
      if (texts.length) groups.push({ group: g[0], texts: texts });
    });
    return { groups: groups, all: seen };
  }

  var S = null;   // editor state, per visit
  function D() { return S.data; }

  var SECTION_TAB_ = SECTION_TAB;

  function create(el, dataJson, siteJson, hooks) {
    var st = S = { data: JSON.parse(dataJson), site: JSON.parse(siteJson), tab: 'start', media: null, persona: null, pn: null,
      pq: '', pcat: '', plimit: 80, preview: null, trlang: null, tronly: false, plang: 'en', opened: {}, trgap: {} };
    if (!st.data.sections || !st.data.sections.length) st.data.sections = NS.SECTIONS.map(function (s) { return { id: s.id, on: true }; });
    NS.SECTIONS.forEach(function (s) { if (!st.data.sections.some(function (x) { return x.id === s.id; })) st.data.sections.push({ id: s.id, on: false }); });
    var view = el;

    function changed(o) {
      o = o || {};
      if (st.preview) st.preview.push(st.data);
      try { hooks.changed(JSON.stringify(o)); } catch (e) { console.error(e); }
      if (o.panel) drawPanel();
    }
    function post(msg) { if (st.preview) st.preview.post(msg); }
    /* What names a control across a redraw (the panel is drawn again after a tick, a move, an added row…). */
    function focusKey(n) {
      if (!n || n === el || !el.contains(n) || !n.attributes) return '';
      var sel = n.tagName.toLowerCase();
      for (var i = 0; i < n.attributes.length; i++) {
        var a = n.attributes[i];
        if (/^data-/.test(a.name) || (a.name === 'value' && /^(radio|checkbox)$/.test(n.type || ''))) sel += '[' + a.name + '="' + String(a.value).replace(/["\\]/g, '\\$&') + '"]';
      }
      return sel === n.tagName.toLowerCase() ? '' : sel;
    }
    function drawPanel() {
      if (!PANELS[st.tab]) return;
      var scroller = el.closest('.ed-panel') || el, y = scroller.scrollTop, same = el.getAttribute('data-for') === st.tab;
      var key = same ? focusKey(document.activeElement) : '';
      Array.prototype.forEach.call(el.querySelectorAll('details[data-open]'), function (d) { st.opened[d.getAttribute('data-open')] = d.open; });
      el.innerHTML = PANELS[st.tab]();
      el.setAttribute('data-for', st.tab);
      scroller.scrollTop = same ? y : 0;
      if (key) { try { var again = el.querySelector(key); if (again) again.focus({ preventScroll: true }); } catch (e) { /* an odd attribute value: focus is simply not restored */ } }
      if (st.tab === 'media' && !st.media) loadMedia();
    }
    function loadMedia() {
      return UI.apiQuiet('list_media', st.site.id).then(function (r) { st.media = r.items; if (st.tab === 'media') drawPanel(); return st.media; });
    }

    var PANELS = {
      start: function () {
        var d = st.data, places = NS.places(d), rooms = d.rooms || [];
        var checks = [
          [!!(NS.get(d, 'hero.image') || NS.get(d, 'hero.video') || (NS.get(d, 'hero.film', []) || []).length), 'A photo, film or video for the opening screen', 'look'],
          [String(NS.get(d, 'story.body', '')).length > 80, 'Your story, in your own words', 'texts'],
          [rooms.some(function (r) { return (r.photos || []).length; }), 'Photos of your rooms', 'rooms'],
          [(NS.get(d, 'booking.channels', []) || []).some(function (c) { return c.url; }), 'At least one booking link', 'booking'],
          [places.length >= 20, 'The neighbourhood scanned (' + places.length + ' places)', 'area'],
          [NS.enabledPersonas(d).length >= 4, 'Guest profiles chosen (' + NS.enabledPersonas(d).length + ')', 'guests'],
          [st.site.status === 'published', 'Published at your own link', 'publish']];
        var done = checks.filter(function (c) { return c[0]; }).length;
        var todo = d.todo || [], tdone = d.todo_done || [];
        return '<h2>' + esc(NS.get(d, 'hotel.name', 'Your site')) + '</h2><p class="muted">' + (st.site.status === 'published' ? 'Live at <a href="' + esc(st.site.url) + '" target="_blank" rel="noopener">' + esc((st.site.url || '').replace(/^https?:\/\//, '')) + '</a>.' : 'A draft: only you can see it until you publish.') + '</p>' +
          '<div class="ed-stats"><div class="ed-stat"><b>' + places.length + '</b><span>places nearby</span></div><div class="ed-stat"><b>' + rooms.length + '</b><span>rooms</span></div><div class="ed-stat"><b>' + NS.enabledPersonas(d).length + '</b><span>guest profiles</span></div></div>' +
          '<h3>' + UI.icon('check') + 'Ready to impress (' + done + ' of ' + checks.length + ')</h3>' +
          checks.map(function (c) { return '<div class="ed-check ' + (c[0] ? 'ok' : 'no') + '">' + UI.icon(c[0] ? 'check' : 'info') + '<span>' + esc(c[1]) + '</span>' + (c[0] ? '' : '<button class="ui-btn sm" data-tab="' + c[2] + '">Do it</button>') + '</div>'; }).join('') +
          (todo.length ? '<div class="ed-todo"><b>' + UI.icon('bulb') + ' To check</b>' + todo.map(function (t) {
            return '<label><input type="checkbox" data-todo="' + esc(t) + '"' + (tdone.indexOf(t) >= 0 ? ' checked' : '') + '><span>' + esc(t) + '</span></label>'; }).join('') +
            (d.sources ? '<p class="small muted" style="margin:6px 0 0">' + esc(d.sources) + '</p>' : '') + '</div>' : '') +
          '<h3>' + UI.icon('sparkle') + 'Tips</h3><p class="small muted">Point at a section of the preview (on a phone: open <b>Preview</b> and tap it) and press <b>Edit</b> to jump to its settings. Use <b>Preview as</b> (top) to see the site through a guest\'s eyes.</p>';
      },

      basics: function () {
        return '<h2>The hotel</h2><p class="muted">The facts guests look for. Everything here appears on the site.</p>' +
          fld('Hotel name', 'hotel.name', { max: 90 }) +
          '<div class="ed-g2">' + sel('Kind', 'hotel.kind', ['Boutique hotel', 'Hotel', 'Guesthouse', 'Bed & breakfast', 'Aparthotel', 'Hostel', 'Inn', 'Villa'].map(function (k) { return [k, k]; })) +
          sel('Stars', 'hotel.stars', [[0, 'None'], [1, '1 star'], [2, '2 stars'], [3, '3 stars'], [4, '4 stars'], [5, '5 stars']], { num: true }) + '</div>' +
          fld('One line about the hotel', 'hotel.tagline', { max: 160 }) +
          '<h3>' + UI.icon('pin') + 'Where</h3>' + fld('Address', 'hotel.address') +
          '<div class="ed-g3">' + fld('Neighbourhood', 'hotel.area') + fld('City', 'hotel.city') + fld('Country', 'hotel.country') + '</div>' +
          '<div class="ed-g2">' + fld('Latitude', 'hotel.lat', { num: true }) + fld('Longitude', 'hotel.lng', { num: true }) + '</div>' +
          '<button class="ui-btn sm" data-relocate>' + UI.icon('search') + 'Find the address on the map</button>' +
          '<h3>' + UI.icon('mail') + 'Contact</h3><div class="ed-g2">' + fld('Phone', 'hotel.phone', { type: 'tel' }) + fld('Email', 'hotel.email', { type: 'email' }) + '</div>' +
          fld('WhatsApp number', 'hotel.whatsapp', { opt: true, ph: '+371 2000 0000' }) +
          '<label class="ed-chip ed-ask"><input type="checkbox" data-askon' + (NS.get(st.data, 'contact.ask_off', false) ? '' : ' checked') + '>Show an "Ask us a question" form on the site</label>' +
          '<p class="ui-hint">Guests\' questions land in your <a href="#questions">Questions</a> inbox, and we email you when one arrives. You answer by email.</p>' +
          '<h3>' + UI.icon('clock') + 'Times and practical things</h3><div class="ed-g2">' + fld('Check-in from', 'hotel.checkin', { type: 'time' }) + fld('Check-out until', 'hotel.checkout', { type: 'time' }) + '</div>' +
          fld('Arrival note', 'hotel.checkin_note', { area: true, rows: 2, opt: true }) + fld('Breakfast', 'hotel.breakfast', { area: true, rows: 2, opt: true }) +
          fld('The building', 'hotel.building', { area: true, rows: 2, opt: true, hint: 'One sentence about the house. Used in drafted texts.' }) +
          fld('From the airport', 'hotel.airport', { area: true, rows: 2, opt: true }) + fld('Parking', 'hotel.parking', { area: true, rows: 2, opt: true }) +
          '<h3>' + UI.icon('star') + 'What you offer</h3><div class="ed-chips">' + Object.keys(NS.FEATURES).map(function (k) { return chip('hotel.features', k, NS.FEATURES[k].label); }).join('') + '</div>' +
          '<h3>' + UI.icon('route') + 'Getting here</h3>' + listEditor('contact.directions', function (x, i, p) {
            return '<div class="ed-g2">' + sel('Icon', p + '.icon', ['plane', 'train', 'parking', 'route', 'ship', 'walk', 'bike'].map(function (k) { return [k, k]; })) + fld('Title', p + '.title') + '</div>' + fld('How', p + '.text', { area: true, rows: 2 });
          }, { title: 'From …', text: '', icon: 'route' }, 'Add a way to get here') +
          '<h3>' + UI.icon('globe') + 'Social links</h3>' + listEditor('contact.social', function (x, i, p) { return '<div class="ed-g2">' + fld('Name', p + '.label', { ph: 'Instagram' }) + fld('Link', p + '.url', { type: 'url' }) + '</div>'; }, { label: '', url: '' }, 'Add a link');
      },

      look: function () {
        var d = st.data, kind = NS.get(d, 'hero.kind', 'photo');
        return '<h2>Look</h2><p class="muted">Pick a palette and the opening screen. Every look is Art Nouveau, made for phones first.</p>' +
          '<h3>' + UI.icon('sparkle') + 'Palette</h3><div class="ed-pals">' + Object.keys(NS.PALETTES).map(function (k) {
            var p = NS.PALETTES[k], c = p.c;
            return '<label class="ed-pal"><input type="radio" name="pal" data-k="theme.palette" value="' + k + '"' + (NS.get(d, 'theme.palette', 'riga') === k ? ' checked' : '') + '>' +
              '<div class="pv">' + [c.bg, c.brand, c.accent, c.deep].map(function (x) { return '<i style="background:' + x + '"></i>'; }).join('') + '</div><span>' + esc(p.name) + '</span></label>'; }).join('') + '</div>' +
          '<div class="ed-g2">' + sel('Typography', 'theme.fonts', Object.keys(NS.FONTS).map(function (k) { return [k, NS.FONTS[k].name]; })) +
          sel('Ornaments', 'theme.ornament', [['rich', 'Rich'], ['light', 'Light'], ['none', 'None']]) + '</div>' +
          '<h3>' + UI.icon('home') + 'Opening screen</h3>' +
          '<div class="ed-g2">' + sel('Show', 'hero.kind', [['photo', 'A photo'], ['film', 'A film of my photos'], ['video', 'A video']]) + sel('Layout', 'hero.style', [['full', 'Full screen'], ['arch', 'Arched window']]) + '</div>' +
          fld('Headline', 'hero.headline', { area: true, rows: 2, max: 200 }) +
          pics('hero.image', { single: true, label: kind === 'photo' ? 'Photo' : 'Poster photo (shown while loading, and in link previews)' }) +
          (kind === 'film' ? pics('hero.film', { label: 'Film photos (slow zooms and crossfades)' }) : '') +
          (kind === 'video' ? fld('Video link', 'hero.video', { type: 'url', hint: 'A YouTube or Vimeo link, an .mp4 link, or upload a video below. It plays muted, on a loop.' }) +
            '<button class="ui-btn sm ghost" data-upload1="hero.video" data-kind="video">' + UI.icon('plus') + 'Upload a video</button>' +
            '<div class="ed-g2" style="margin-top:10px">' + fld('Start at (seconds)', 'hero.start', { num: true, opt: true }) + fld('End at (seconds)', 'hero.end', { num: true, opt: true }) + '</div>' : '') +
          '<h3>' + UI.icon('grid') + 'Sections</h3><p class="small muted">Switch sections on or off, rename them, change their order.</p>' +
          (d.sections || []).map(function (s, i, a) {
            var meta = NS.SECTIONS.filter(function (x) { return x.id === s.id; })[0] || { label: s.id, icon: 'grid' };
            return '<div class="ed-sec' + (s.on === false ? ' off' : '') + '"><input type="checkbox" data-k="sections.' + i + '.on" data-bool' + (s.on !== false ? ' checked' : '') + ' aria-label="Show ' + esc(meta.label) + '">' +
              UI.icon(meta.icon === 'map' ? 'map' : meta.icon) + '<b>' + esc(meta.label) + '</b>' +
              (i > 0 ? '<button class="ed-icb" data-mv="sections.' + i + '" data-dir="-1" title="Move up" aria-label="Move ' + esc(meta.label) + ' up">' + UI.icon('chevron', 'up') + '</button>' : '') +
              (i < a.length - 1 ? '<button class="ed-icb" data-mv="sections.' + i + '" data-dir="1" title="Move down" aria-label="Move ' + esc(meta.label) + ' down">' + UI.icon('chevron') + '</button>' : '') + '</div>';
          }).join('');
      },

      texts: function () {
        return '<h2>Texts</h2><p class="muted">We drafted these from your facts and the neighbourhood. Make them yours. **Bold**, *italic* and [links](https://…) work.</p>' +
          '<h3>' + UI.icon('book') + 'Your story</h3>' + fld('Small title', 'story.eyebrow') + fld('Title', 'story.title') +
          fld('Story', 'story.body', { area: true, tall: true }) + '<button class="ui-btn sm ghost" data-draft="story">' + UI.icon('sparkle') + 'Write it for me</button>' +
          '<div style="height:10px"></div>' + fld('Signed', 'story.sign', { opt: true }) + pics('story.image', { single: true, label: 'Photo (arched frame)' }) + fld('Photo caption', 'story.caption', { opt: true }) +
          '<h3>' + UI.icon('star') + 'Why stay here</h3>' + listEditor('highlights', function (x, i, p) {
            return '<div class="ed-g2">' + sel('Icon', p + '.icon', HL_ICONS.map(function (k) { return [k, k]; })) + fld('Title', p + '.title') + '</div>' + fld('Text', p + '.text', { opt: true });
          }, { icon: 'star', title: '', text: '' }, 'Add a reason') + '<button class="ui-btn sm ghost" data-draft="highlights">' + UI.icon('sparkle') + 'Suggest from my facts</button>' +
          '<h3>' + UI.icon('map') + 'Neighbourhood</h3>' + fld('Title', 'neighborhood.title', { ph: 'Everything is a short walk away' }) + fld('Introduction', 'neighborhood.intro', { area: true, rows: 4 }) +
          '<button class="ui-btn sm ghost" data-draft="neighborhood">' + UI.icon('sparkle') + 'Write it for me</button>' +
          '<h3>' + UI.icon('users') + 'Who is coming?</h3>' + fld('Title', 'personas.title', { ph: 'Who is coming?' }) + fld('Line under it', 'personas.lead', { area: true, rows: 2, opt: true }) +
          '<h3>' + UI.icon('bed') + 'Rooms</h3>' + fld('Introduction', 'rooms_intro', { area: true, rows: 2, opt: true });
      },

      rooms: function () {
        var rooms = list(st.data, 'rooms');
        return '<h2>Rooms</h2><p class="muted">Each room gets photos, a 360° photo or a 3D tour, a video and the details guests compare. Tags help us recommend the right room to each kind of guest.</p>' +
          rooms.map(function (r, i) {
            var p = 'rooms.' + i;
            if (!r.id) r.id = 'r' + Date.now().toString(36) + i;
            var open = st.opened[r.id] != null ? st.opened[r.id] : (i === 0 && rooms.length < 3);   // stays as the owner left it
            return '<details class="ed-box" data-open="' + esc(r.id) + '"' + (open ? ' open' : '') + '><summary>' + UI.icon('bed') + esc(r.name || 'New room') + tools('rooms', i, rooms.length) + '</summary>' +
              fld('Name', p + '.name') + '<div class="ed-g3">' + fld('Size (m²)', p + '.size') + fld('Beds', p + '.beds') + fld('Guests', p + '.guests') + '</div>' +
              fld('Price from (per night)', p + '.price', { opt: true, ph: '€89' }) + fld('Description', p + '.text', { area: true, rows: 3 }) +
              fld('Features (comma-separated)', p + '.features', { csv: true, ph: 'Rain shower, Desk, Balcony' }) +
              '<div class="ui-field"><span>Tags</span><div class="ed-chips">' + Object.keys(NS.ROOM_TAGS).map(function (k) { return chip(p + '.tags', k, NS.ROOM_TAGS[k]); }).join('') + '</div></div>' +
              pics(p + '.photos') + pics(p + '.pano', { single: true, kind: 'pano', label: '360° photo', hint: 'A 2:1 panorama from a 360° camera or your phone\'s panorama mode.' }) +
              fld('3D tour link', p + '.tour', { type: 'url', opt: true, hint: 'Matterport, Kuula or any embeddable tour.' }) +
              fld('Video link', p + '.video', { type: 'url', opt: true, hint: 'YouTube, Vimeo or an .mp4 link.' }) + '<button class="ui-btn sm ghost" data-upload1="' + p + '.video" data-kind="video">' + UI.icon('plus') + 'Upload a video</button>' +
              '</details>';
          }).join('') + '<button class="ui-btn" data-add="rooms">' + UI.icon('plus') + 'Add a room</button>';
      },

      media: function () {
        var d = st.data, items = st.media;
        var gal = list(d, 'gallery.items');
        return '<h2>Photos, videos and tours</h2><p class="muted">Upload once, use anywhere. Photos are resized in your browser before upload.</p>' +
          '<h3>' + UI.icon('image') + 'Your library</h3>' +
          (items == null ? '<div class="ui-skel" style="min-height:80px"></div>' : items.length ? '<div class="ed-lib" style="max-height:220px">' + items.map(function (m) {
            return '<button class="' + (m.kind === 'video' ? 'vid' : '') + '" style="' + (m.kind === 'video' ? '' : NSApp.coverStyle(m.ref)) + '" data-libdel="' + esc(m.key) + '" title="' + esc(m.name) + ' (click to delete)" aria-label="Delete ' + esc(m.name || 'this file') + '"></button>'; }).join('') + '</div>'
            : '<p class="small muted">Nothing uploaded yet.</p>') +
          '<div class="ui-row"><button class="ui-btn sm primary" data-libup="image">' + UI.icon('camera') + 'Upload photos</button><button class="ui-btn sm" data-libup="video">' + UI.icon('plus') + 'Upload a video</button></div>' +
          '<h3>' + UI.icon('grid') + 'Gallery</h3>' + sel('Layout', 'gallery.layout', [['bento', 'Bento (mixed sizes)'], ['masonry', 'Masonry'], ['filmstrip', 'Film strip'], ['arcade', 'Arcade (arched frames)']]) +
          fld('Title', 'gallery.title', { opt: true }) +
          gal.map(function (g, i) {
            return '<div class="ed-sec"><span class="ed-pic" style="width:56px;height:42px;' + NSApp.coverStyle(g.src) + '"></span><input type="text" data-k="gallery.items.' + i + '.caption" value="' + esc(g.caption || '') + '" placeholder="Caption" aria-label="Caption" style="flex:1">' +
              tools('gallery.items', i, gal.length).replace('ed-box-tools', 'ed-box-tools" style="margin:0') + '</div>';
          }).join('') + '<div class="ui-row" style="margin-top:8px"><button class="ui-btn sm" data-pick="gallery.items" data-obj>' + UI.icon('plus') + 'Add from library</button><button class="ui-btn sm ghost" data-upload="gallery.items" data-obj>' + UI.icon('camera') + 'Upload</button></div>' +
          '<h3>' + UI.icon('play') + 'Videos</h3>' + listEditor('videos', function (x, i, p) {
            return fld('Link (YouTube, Vimeo, .mp4) or upload', p + '.src', { type: 'url' }) + '<button class="ui-btn sm ghost" data-upload1="' + p + '.src" data-kind="video">' + UI.icon('plus') + 'Upload</button>' +
              fld('Title', p + '.title') + fld('Text', p + '.text', { opt: true }) + '<div class="ed-g2">' + fld('Start (s)', p + '.start', { num: true, opt: true }) + fld('Credit', p + '.credit', { opt: true }) + '</div>';
          }, { src: '', title: '' }, 'Add a video') +
          '<h3>' + UI.icon('compass') + '360° and tours</h3><p class="small muted">A 360° photo, an embedded 3D tour (Matterport, Kuula), or a photo walk.</p>' + listEditor('walkthrough.items', function (x, i, p) {
            var k = x.kind || 'pano';
            return '<div class="ed-g2">' + sel('Kind', p + '.kind', [['pano', '360° photo'], ['embed', '3D tour link'], ['photos', 'Photo walk']]) + fld('Title', p + '.title') + '</div>' +
              (k === 'pano' ? pics(p + '.src', { single: true, kind: 'pano', label: '360° photo' }) : k === 'embed' ? fld('Tour link', p + '.embed', { type: 'url' }) :
                listEditor(p + '.stops', function (y, j, q) { return pics(q + '.src', { single: true, label: 'Stop ' + (j + 1) }) + fld('Caption', q + '.caption'); }, { src: '', caption: '' }, 'Add a stop')) +
              fld('Note', p + '.text', { opt: true }) + fld('Credit', p + '.credit', { opt: true });
          }, { kind: 'pano', title: '360° view' }, 'Add a tour') +
          '<h3>' + UI.icon('glass') + 'Dining</h3>' + fld('Restaurant or bar name', 'dining.name', { opt: true }) + fld('Title', 'dining.title', { opt: true }) +
          fld('Text', 'dining.body', { area: true, rows: 4 }) + fld('One-line summary (used in stay stories)', 'dining.short', { opt: true }) + pics('dining.photos', { label: 'Photos (up to 3)' }) +
          '<div class="ed-g2">' + fld('Menu or page link', 'dining.link', { type: 'url', opt: true }) + fld('Button text', 'dining.link_label', { opt: true }) + '</div>' + fld('Reservation phone', 'dining.phone', { type: 'tel', opt: true });
      },

      area: function () {
        var d = st.data, all = NS.places(d), raw = list(d, 'places');
        var q = st.pq.toLowerCase();
        var rows = raw.map(function (p, i) { return { p: p, i: i, walk: (all.filter(function (x) { return x.id === p.id; })[0] || {}).walk }; })
          .filter(function (x) { return (!st.pcat || x.p.cat === st.pcat) && (!q || x.p.name.toLowerCase().indexOf(q) >= 0); })
          .sort(function (a, b) { return (b.p.pinned ? 1 : 0) - (a.p.pinned ? 1 : 0) || (a.walk || 99) - (b.walk || 99); });
        var scan = d.scan || {};
        return '<h2>Neighbourhood</h2><p class="muted">Everything near you, found automatically. Hide what you don\'t recommend, star your favourites and add a tip: tips and stars show up in every guest\'s stay story.</p>' +
          '<div class="ed-box"><b>' + raw.length + ' places</b> · ' + all.filter(function (p) { return p.walk <= 15; }).length + ' within 15 minutes' +
          (scan.at ? '<p class="small muted" style="margin:4px 0 0">Scanned ' + esc(UI.fmtDate(scan.at)) + (scan.sources && scan.sources.length ? ' from ' + esc(scan.sources.join(', ')) : '') + '</p>' : '') +
          '<div class="ui-row" style="margin-top:10px"><select data-radius style="width:auto" aria-label="How far to scan">' + [[800, 'Close (800 m)'], [1300, 'Normal (1.3 km)'], [2000, 'Wide (2 km)']].map(function (r) {
            return '<option value="' + r[0] + '"' + ((scan.radius || 1300) === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select>' +
          '<button class="ui-btn sm" data-rescan>' + UI.icon('refresh') + 'Scan again</button></div><p class="ui-hint">A new scan keeps your stars, tips and hidden places.</p></div>' +
          '<h3>' + UI.icon('plus') + 'Add a place</h3><form data-addplace class="ed-g2"><input type="text" name="name" placeholder="Name, e.g. Café Rigensis" aria-label="Name of the place" required>' +
          '<select name="cat" aria-label="Kind of place">' + NS.CAT_ORDER.map(function (c) { return '<option value="' + c + '">' + esc(NS.CATS[c].label) + '</option>'; }).join('') + '</select>' +
          '<input type="text" name="tip" placeholder="Your tip (optional)" aria-label="Your tip (optional)" style="grid-column:1/-1;margin-top:8px"><button class="ui-btn sm" type="submit" style="margin-top:8px">' + UI.icon('search') + 'Find and add</button></form>' +
          '<h3>' + UI.icon('pin') + 'Places</h3><div class="ed-g2"><input type="search" data-pq placeholder="Search" aria-label="Search the places" value="' + esc(st.pq) + '"><select data-pcat aria-label="Kind of place"><option value="">All kinds</option>' +
          NS.CAT_ORDER.map(function (c) { return '<option value="' + c + '"' + (st.pcat === c ? ' selected' : '') + '>' + esc(NS.CATS[c].label) + '</option>'; }).join('') + '</select></div>' +
          '<div data-plist>' + rows.slice(0, st.plimit).map(function (x) {
            var p = x.p, path = 'places.' + x.i;
            return '<div class="ed-place' + (p.hidden ? ' hid' : '') + '"><i class="dot" style="background:' + (NS.CATS[p.cat] || {}).color + '"></i><div class="nm"><b>' + esc(p.name) + '</b><small>' + esc((NS.CATS[p.cat] || {}).label || p.cat) + (x.walk ? ' · ' + x.walk + ' min' : '') + (p.wiki ? ' · Wikipedia' : '') + '</small>' +
              (p.pinned || p.note ? '<input type="text" data-k="' + path + '.note" value="' + esc(p.note || '') + '" placeholder="Your tip for guests" aria-label="Your tip for guests: ' + esc(p.name) + '">' : '') + '</div>' +
              '<button class="ed-icb' + (p.pinned ? ' on' : '') + '" data-flag="' + path + '.pinned" title="Star: recommend it" aria-label="Recommend ' + esc(p.name) + '" aria-pressed="' + !!p.pinned + '">' + UI.icon('star') + '</button>' +
              '<button class="ed-icb' + (p.hidden ? ' on' : '') + '" data-flag="' + path + '.hidden" title="Hide it" aria-label="Hide ' + esc(p.name) + '" aria-pressed="' + !!p.hidden + '">' + UI.icon('x') + '</button></div>';
          }).join('') + '</div>' + (rows.length > st.plimit ? '<button class="ui-btn sm block" data-more style="margin-top:10px">Show more (' + (rows.length - st.plimit) + ')</button>' : '');
      },

      guests: function () {
        var d = st.data, ranked = NS.rankPersonas(d), enabled = NS.get(d, 'personas.enabled', []) || [];
        var cur = st.persona && NS.persona(st.persona);
        var detail = '';
        if (cur) {
          var p = 'personas.overrides.' + cur.id, s = NS.story(d, cur.id, { nights: st.pn || cur.nights || 2 });
          detail = '<details class="ed-box" open><summary>' + NS.icon(cur.icon) + esc(cur.name) + '<span class="ed-box-tools"><button class="ed-icb" data-perclose title="Close" aria-label="Close">' + UI.icon('x') + '</button></span></summary>' +
            '<p class="small muted">' + esc(cur.line) + '</p>' +
            fld('Introduction (leave empty to write it automatically)', p + '.intro', { area: true, rows: 3, ph: s.intro }) +
            fld('Your tip for them', p + '.tip', { opt: true, ph: 'Ask for a table by the window at…' }) +
            '<div class="ui-field"><span>Recommend these rooms</span><div class="ed-chips">' + (d.rooms || []).map(function (r) { return chip(p + '.rooms', r.id, r.name || 'Room'); }).join('') + '</div></div>' +
            '<div class="ui-field"><span>Leave these out of their stay</span><div class="ed-chips">' + Object.keys(cur.w).map(function (c) { return chip(p + '.hide', c, NS.CATS[c].label); }).join('') + '</div></div>' +
            '<div class="ui-row"><span class="small muted">Their stay:</span><div class="ui-seg">' + [1, 2, 3].map(function (n) { return '<button data-pn="' + n + '" class="' + (s.nights === n ? 'on' : '') + '">' + n + ' night' + (n > 1 ? 's' : '') + '</button>'; }).join('') + '</div>' +
            '<button class="ui-btn sm" data-pershow="' + cur.id + '">' + UI.icon('globe') + 'See it on the site</button></div>' +
            '<div class="ed-story">' + s.days.map(function (day) {
              return '<h4>' + esc(day.title) + '</h4>' + day.slots.map(function (x) { return '<p><time>' + esc(x.time) + '</time>' + esc(x.title) + (x.walk ? ' <span class="muted">(' + x.walk + ' min)</span>' : '') + '</p>'; }).join('');
            }).join('') + '</div></details>';
        }
        return '<h2>Guests</h2><p class="muted">30 kinds of traveller. Visitors pick one, and your site rearranges itself for them, with a stay written hour by hour from the places around you. The score shows how well your area suits each one.</p>' +
          '<div class="ui-row" style="margin-bottom:12px"><button class="ui-btn sm" data-autoper="8">' + UI.icon('sparkle') + 'Pick the best 8</button><span class="small muted">' + enabled.length + ' shown on your site</span></div>' + detail +
          '<div class="ed-pers">' + ranked.map(function (x) {
            var on = enabled.indexOf(x.p.id) >= 0;
            return '<div class="ed-per' + (on ? ' on' : '') + '"><input type="checkbox" data-arr="personas.enabled" value="' + x.p.id + '"' + (on ? ' checked' : '') + ' aria-label="Show ' + esc(x.p.name) + '">' +
              '<span class="ic">' + NS.icon(x.p.icon) + '</span><div class="nm"><button data-per="' + x.p.id + '">' + esc(x.p.name) + '</button><div class="fit"><i style="--w:' + (x.fit.score * 10) + '%"></i>' + x.fit.score.toFixed(1) + '</div></div>' +
              '<label class="small" title="Show first"><input type="radio" name="feat" data-k="personas.featured" value="' + x.p.id + '"' + (NS.get(d, 'personas.featured', '') === x.p.id ? ' checked' : '') + '> First</label></div>';
          }).join('') + '</div>';
      },

      booking: function () {
        return '<h2>Booking and payment</h2><p class="muted">Guests book on the sites you already use. Explain how it works, when they pay and your house rules, so they book with confidence.</p>' +
          fld('Introduction', 'booking.intro', { area: true, rows: 2, opt: true }) +
          '<h3>' + UI.icon('calendar') + 'Where to book</h3>' + listEditor('booking.channels', function (x, i, p) {
            return '<div class="ed-g2">' + sel('Site', p + '.kind', Object.keys(NS.CHANNELS).map(function (k) { return [k, NS.CHANNELS[k].label]; })) + fld('Button text', p + '.label', { opt: true }) + '</div>' +
              fld('Link to your hotel there', p + '.url', { type: 'url', ph: 'https://www.booking.com/hotel/…' });
          }, { kind: 'booking', url: '' }, 'Add a booking site') +
          '<h3>' + UI.icon('card') + 'Payment</h3><div class="ed-chips">' + Object.keys(NS.PAYMENTS).map(function (k) { return chip('booking.payment.methods', k, NS.PAYMENTS[k]); }).join('') + '</div>' +
          fld('When do guests pay?', 'booking.payment.when', { area: true, rows: 2 }) + fld('Payment note', 'booking.payment.note', { opt: true }) +
          fld('Booking direct perk', 'booking.perk', { area: true, rows: 2, opt: true, ph: 'Book direct and get a welcome drink.' }) +
          '<h3>' + UI.icon('mail') + 'Direct date requests</h3>' +
          '<label class="ed-chip ed-ask"><input type="checkbox" data-k="booking.request.on"' + (NS.get(st.data, 'booking.request.on', false) ? ' checked' : '') + '>Show an "Ask us for your dates" form under the booking steps</label>' +
          '<p class="ui-hint">Guests send their dates, party and room (each room card gets "Ask us directly"). It is a request, not a booking: ' +
            'it lands in your <a href="#questions">Questions</a> inbox marked <b>Date request</b>, and Reply writes the offer email for you, in the guest\'s language, ' +
            'with blanks for your price. Your booking-site buttons stay first. Your perk above shows beside the form. Under EU rules, booking sites may not stop you offering a lower price on your own site.</p>' +
          fld('Line in the form', 'booking.request.note', { area: true, rows: 2, opt: true, ph: 'Tell us when you would like to come. We email you our best direct price, usually within a day.' }) +
          '<h3>' + UI.icon('shield') + 'House rules</h3>' + listEditor('booking.policies', function (x, i, p) {
            return '<div class="ed-g2">' + sel('Icon', p + '.icon', HL_ICONS.map(function (k) { return [k, k]; })) + fld('Title', p + '.title') + '</div>' + fld('Text', p + '.text', { area: true, rows: 2 });
          }, { icon: 'info', title: '', text: '' }, 'Add a rule') +
          '<h3>' + UI.icon('star') + 'Scores</h3>' + listEditor('ratings', function (x, i, p) {
            return '<div class="ed-g3">' + fld('Source', p + '.source') + fld('Score', p + '.score') + fld('Out of', p + '.out_of', { num: true }) + '</div><div class="ed-g2">' + fld('Reviews', p + '.count', { opt: true }) + fld('Link', p + '.url', { type: 'url', opt: true }) + '</div>';
          }, { source: 'Booking.com', score: '9.0', out_of: 10 }, 'Add a score') +
          '<h3>' + UI.icon('chat') + 'Reviews</h3>' + listEditor('reviews', function (x, i, p) {
            return fld('Quote', p + '.quote', { area: true, rows: 2 }) + '<div class="ed-g3">' + fld('Name', p + '.author') + fld('Where', p + '.source', { opt: true }) + fld('When', p + '.date', { opt: true }) + '</div>';
          }, { quote: '', author: '' }, 'Add a review') +
          '<h3>' + UI.icon('heart') + 'After the stay</h3><p class="small muted">The thank-you card (Publish tab, Make a QR card, Thank-you card) opens a sheet on the guest\'s phone, in their language: ' +
            'your review links, "Tell us privately" and your come-back code, side by side, so every guest gets the same choice.</p>' +
          fld('Google review link', 'booking.after.google_review', { type: 'url', opt: true, ph: 'https://g.page/r/…/review',
            hint: 'In your Google Business Profile, choose <b>Ask for reviews</b> (or <b>Get more reviews</b>) and copy the link. Every score above that has a link is shown too.' }) +
          '<div class="ed-g2">' + fld('Come-back perk', 'booking.after.return_perk', { opt: true, ph: '10% off your next stay when you book direct' }) +
          fld('Come-back code', 'booking.after.return_code', { opt: true, max: 24, ph: 'WELCOMEBACK' }) + '</div>' +
          '<button class="ui-btn sm" data-thanksshow>' + UI.icon('globe') + 'See the thank-you sheet</button>' +
          '<h3>' + UI.icon('info') + 'Questions</h3>' + listEditor('faq', function (x, i, p) { return fld('Question', p + '.q') + fld('Answer', p + '.a', { area: true, rows: 2 }); }, { q: '', a: '' }, 'Add a question') +
          '<button class="ui-btn sm ghost" data-draft="faq">' + UI.icon('sparkle') + 'Suggest questions from my facts</button>';
      }
    };

    PANELS.langs = function () {
      var d = st.data, on = (d.langs || []).filter(function (c) { return EXTRA_LANGS.indexOf(c) >= 0; });
      var html = '<h2>Languages</h2><p class="muted">Your site is written in English. Switch on more languages and guests get a language button ' +
        '(and their browser\'s language first). The site\'s own words, the guest profiles and the hour-by-hour stays are translated for you. ' +
        'Translate your own texts below; anything you leave empty shows in English.</p>' +
        '<div class="ed-chips">' + EXTRA_LANGS.map(function (c) { return chip('langs', c, NS.LANGS[c].name); }).join('') + '</div>' +
        EXTRA_LANGS.filter(function (c) { return LANG_HINTS[c]; }).map(function (c) { return '<p class="ui-hint">' + UI.icon('info') + esc(NS.LANGS[c].name) + ': ' + esc(LANG_HINTS[c]) + '.</p>'; }).join('');
      if (!on.length) return html + '<p class="small muted" style="margin-top:14px">Latvian, Russian, German and French are ready. More can be added on request.</p>';
      if (on.indexOf(st.trlang) < 0) st.trlang = on[0];
      var lang = st.trlang, words = (d.i18n && d.i18n[lang]) || {}, tr = translatable(d);
      var total = 0, done = 0;
      tr.groups.forEach(function (g) { g.texts.forEach(function (t) { total++; if (words[t] || NS.tIn(lang, t)) done++; }); });
      var stale = Object.keys(words).filter(function (k) { return !tr.all[k]; });
      var checks = (d.i18n && d.i18n.check && d.i18n.check[lang]) || {};   // translations whose English was edited (carryTr)
      var nchecks = Object.keys(checks).filter(function (k) { return tr.all[k] && words[k]; }).length;
      html += '<h3>' + UI.icon('globe') + 'Preview in</h3><div class="ui-seg" role="group" aria-label="Preview language">' + ['en'].concat(on).map(function (c) {
        return '<button type="button" data-plang="' + c + '" class="' + (st.plang === c ? 'on' : '') + '" aria-pressed="' + (st.plang === c) + '">' + esc(NS.LANGS[c].name) + '</button>'; }).join('') + '</div>' +
        '<h3>' + UI.icon('edit') + 'Your texts</h3>' +
        (on.length > 1 ? '<div class="ui-seg" role="group" aria-label="Language to translate into" style="margin-bottom:10px">' + on.map(function (c) {
          return '<button type="button" data-trlang="' + c + '" class="' + (c === lang ? 'on' : '') + '" aria-pressed="' + (c === lang) + '">' + esc(NS.LANGS[c].name) + '</button>'; }).join('') + '</div>' : '') +
        '<div class="ed-trbar"><div class="ed-trbar-t"><b>' + done + ' of ' + total + '</b> texts in ' + esc(NS.LANGS[lang].name) + '</div><div class="fit"><i style="--w:' + (total ? Math.round(done / total * 100) : 100) + '%"></i></div>' +
        '<label class="small"><input type="checkbox" data-tronly' + (st.tronly ? ' checked' : '') + '> Only the ones still in English</label></div>' +
        (stale.length ? '<div class="ed-check no">' + UI.icon('info') + '<span>' + stale.length + ' older translation' + (stale.length > 1 ? 's' : '') + ' no longer match' + (stale.length > 1 ? '' : 'es') + ' your English (you changed it).</span><button class="ui-btn sm" data-trclean>Remove</button></div>' : '') +
        (nchecks ? '<div class="ed-check no">' + UI.icon('info') + '<span>' + nchecks + ' translation' + (nchecks > 1 ? 's' : '') + ' to check: you changed the English after translating. They are marked below.</span></div>' : '') +
        tr.groups.map(function (g) {
          var rows = g.texts.filter(function (t) { return !st.tronly || !(words[t] || NS.tIn(lang, t)) || (checks[t] && words[t]); });
          if (!rows.length) return '';
          return '<h4 class="ed-trg">' + esc(g.group) + '</h4>' + rows.map(function (t) {
            var auto = NS.tIn(lang, t), long = t.length > 70 || /\n/.test(t);
            var attrs = ' data-tr="' + esc(t) + '" lang="' + lang + '" aria-label="' + esc(NS.LANGS[lang].name + ': ' + t.slice(0, 60)) + '" placeholder="' + esc(auto || 'Shows in English until you translate it') + '"';
            var recheck = checks[t] && words[t] ? '<p class="ed-tr-check">' + UI.icon('info') + '<span>You changed the English. Does this still say the same?</span><button type="button" class="ui-btn sm" data-trok="' + esc(t) + '">Still right</button></p>' : '';
            return '<div class="ed-tr"><p class="ed-tr-en">' + esc(t) + '</p>' + recheck + (long ? '<textarea rows="' + Math.min(10, Math.max(2, Math.ceil(t.length / 60))) + '"' + attrs + '>' + esc(words[t] || '') + '</textarea>'
              : '<input type="text"' + attrs + ' value="' + esc(words[t] || '') + '">') + '</div>';
          }).join('');
        }).join('') +
        (total ? '' : '<p class="small muted">Write some texts first (Texts, Rooms, Booking tabs).</p>');
      return html;
    };

    function listEditor(path, body, template, addLabel) {
      var arr = list(st.data, path);
      return arr.map(function (x, i) {
        return '<div class="ed-box"><div class="ui-row" style="margin-bottom:8px"><b class="small muted">' + (i + 1) + '</b>' + tools(path, i, arr.length) + '</div>' + body(x || {}, i, path + '.' + i) + '</div>';
      }).join('') + '<button class="ui-btn sm" data-add="' + esc(path) + '" data-tpl="' + esc(JSON.stringify(template)) + '">' + UI.icon('plus') + esc(addLabel) + '</button>';
    }

    /* ---------------------------------------------------------------- picking photos from the library (a Python dialog) */
    function library(kind, multi) {
      var refs = {};
      function add(ref) { if (ref && /^(m:|a:|https?:)/.test(ref)) refs[ref] = 1; }
      (function walk(v) { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { if (k !== 'places') walk(v[k]); }); else if (typeof v === 'string' && /^(m|a):/.test(v)) add(v); })(st.data);
      NS.places(st.data).forEach(function (p) { if (p.wiki && p.wiki.thumb && kind !== 'pano') add(p.wiki.thumb); });
      return (st.media ? Promise.resolve(st.media) : loadMedia()).then(function (items) {
        var mine = items.filter(function (m) { return kind === 'video' ? m.kind === 'video' : kind === 'pano' ? m.kind === 'pano' || m.kind === 'image' : m.kind !== 'video'; }).map(function (m) { return m.ref; });
        mine.forEach(function (r) { delete refs[r]; });
        var others = kind === 'video' ? [] : Object.keys(refs).filter(function (r) { return !/\.(mp4|webm)/.test(r) && (kind !== 'pano' || /pano/.test(r)); });
        var all = mine.concat(others).map(function (r) { return { ref: r, url: UI.mediaUrl(r), video: kind === 'video' }; });
        return Promise.resolve(hooks.library(kind, !!multi, JSON.stringify(all))).then(function (answer) {
          var chosen = JSON.parse(answer || '[]');
          if (chosen !== 'upload') return chosen;
          return NSApp.pick({ accept: kind === 'video' ? 'video/*' : 'image/*', multiple: multi }).then(function (files) {
            if (!files.length) return [];
            return NSApp.uploadMany(st.site.id, files, kind === 'video' ? 'video' : kind === 'pano' ? 'pano' : 'image').then(function (items) {
              st.media = (items || []).concat(st.media || []);
              return items.map(function (x) { return x.ref; });
            });
          });
        });
      });
    }
    /* Take a deleted file out of the site: list entries go (plain refs and {src} items), single fields are emptied. */
    function dropRef(node, ref) {
      var n = 0;
      if (Array.isArray(node)) {
        for (var i = node.length - 1; i >= 0; i--) {
          var x = node[i];
          if (x === ref || (x && typeof x === 'object' && !Array.isArray(x) && x.src === ref)) { node.splice(i, 1); n++; }
          else if (x && typeof x === 'object') n += dropRef(x, ref);
        }
      } else if (node && typeof node === 'object') {
        Object.keys(node).forEach(function (k) {
          if (node[k] === ref) { node[k] = ''; n++; }
          else if (node[k] && typeof node[k] === 'object') n += dropRef(node[k], ref);
        });
      }
      return n;
    }
    function putRefs(path, refs, single, asObj) {
      if (!refs.length) return;
      if (single) set(st.data, path, refs[0]);
      else { var arr = list(st.data, path); refs.forEach(function (r) { arr.push(asObj ? { src: r, caption: '' } : r); }); }
      changed({ panel: true });
    }

    /* ---------------------------------------------------------------- events */
    function onInput(e) {
      var t = e.target;
      if (t.matches('[data-tr]')) {
        var tl = st.trlang, key = t.getAttribute('data-tr'), val = t.value;
        if (!st.data.i18n || typeof st.data.i18n !== 'object') st.data.i18n = {};
        var bag = st.data.i18n[tl] = st.data.i18n[tl] || {};
        if (val.trim()) bag[key] = val; else delete bag[key];
        var ck = (st.data.i18n.check || {})[tl];
        if (ck && ck[key]) { delete ck[key]; var note = t.parentNode.querySelector('.ed-tr-check'); if (note) note.remove(); }   // the owner has looked at it
        changed();
        return;
      }
      if (t.matches('[data-pq]')) { st.pq = t.value; var sc = el.closest('.ed-panel') || el, y = sc.scrollTop; drawPanel(); var inp = el.querySelector('[data-pq]'); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); sc.scrollTop = y; return; }
      if (!t.matches('[data-k]') || t.type === 'radio' || t.type === 'checkbox' || t.tagName === 'SELECT') return;
      var v = t.value;
      if (t.hasAttribute('data-num')) v = v === '' ? null : +v;
      if (t.hasAttribute('data-csv')) v = v.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      var was = get(st.data, t.getAttribute('data-k'));
      set(st.data, t.getAttribute('data-k'), v);
      if (typeof v === 'string' && (typeof was === 'string' || was == null)) carryTr(t.getAttribute('data-k'), was || '', v);
      changed({ top: /hotel\.name/.test(t.getAttribute('data-k')) });
    }
    /* Translations are keyed by the English text. When the owner edits the English (a typo, a new price), its
       translations move to the new wording instead of being orphaned, and are marked "check" in the Languages tab
       (data.i18n.check[lang][english]) until the owner looks at them. An emptied field remembers its last wording,
       so select-all, delete, retype keeps the translations too. */
    function carryTr(path, was, now) {
      var all = st.data.i18n;
      if (!all || typeof all !== 'object' || was === now) return;
      if (!now.trim()) { if (was.trim()) st.trgap[path] = was; return; }
      if (!was.trim()) { was = st.trgap[path] || ''; if (!was) return; }
      delete st.trgap[path];
      var tr = null;
      EXTRA_LANGS.forEach(function (c) {
        var bag = all[c];
        if (!bag || typeof bag !== 'object' || !bag[was] || bag[now]) return;
        tr = tr || translatable(st.data);
        if (!tr.all[now]) return;                     // not a text the site translates
        bag[now] = bag[was];
        var check = all.check = (all.check && typeof all.check === 'object') ? all.check : {};
        var ck = check[c] = check[c] || {};
        ck[now] = 1;
        if (!tr.all[was]) { delete bag[was]; delete ck[was]; }   // the old wording is used nowhere else
      });
    }
    function onChange(e) {
      var t = e.target;
      if (t.matches('[data-pcat]')) { st.pcat = t.value; drawPanel(); return; }
      if (t.matches('[data-askon]')) { set(st.data, 'contact.ask_off', !t.checked); changed(); return; }
      if (t.matches('[data-tronly]')) { st.tronly = t.checked; drawPanel(); return; }
      if (t.matches('[data-todo]')) {
        var done = list(st.data, 'todo_done'), txt = t.getAttribute('data-todo'), k = done.indexOf(txt);
        if (t.checked && k < 0) done.push(txt); if (!t.checked && k >= 0) done.splice(k, 1);
        changed(); return;
      }
      if (t.matches('[data-arr]')) {
        var arr = list(st.data, t.getAttribute('data-arr')), i = arr.indexOf(t.value);
        if (t.checked && i < 0) arr.push(t.value); if (!t.checked && i >= 0) arr.splice(i, 1);
        if (t.getAttribute('data-arr') === 'langs' && st.plang !== 'en' && arr.indexOf(st.plang) < 0) { st.plang = 'en'; post({ type: 'ns-lang', lang: 'en' }); }
        changed({ top: true, panel: t.getAttribute('data-arr') === 'personas.enabled' || t.getAttribute('data-arr') === 'langs' }); return;
      }
      if (t.matches('[data-k]') && (t.type === 'radio' || t.type === 'checkbox' || t.tagName === 'SELECT')) {
        var path = t.getAttribute('data-k'), v = t.type === 'checkbox' ? t.checked : t.value;
        if (t.hasAttribute('data-num')) v = +v;
        set(st.data, path, v);
        changed({ panel: /^(hero\.kind|sections\.|walkthrough\.items\.\d+\.kind|personas\.featured)/.test(path), top: true });
      }
    }
    function onSubmit(e) {
      if (!e.target.matches('[data-addplace]')) return;
      e.preventDefault();
      var v = UI.formData(e.target), h = st.data.hotel || {};
      if (!v.name.trim()) return;
      // the address search not answering must not lose the place: it is added at the hotel, as when it isn't found
      UI.busy(e.target.querySelector('[type=submit]'), NSScan.geocode(v.name + ', ' + (h.city || '')).catch(function () { return []; })).then(function (rows) {
        var near = rows.filter(function (r) { return h.lat == null || NS.dist(h.lat, h.lng, r.lat, r.lng) < 6000; })[0];
        var place = { id: 'c' + Date.now().toString(36), name: v.name.trim(), cat: v.cat, lat: near ? near.lat : h.lat, lng: near ? near.lng : h.lng, pinned: true };
        if (v.tip) place.note = v.tip.trim();
        list(st.data, 'places').push(place);
        UI.toast(near ? 'Added ' + place.name + '.' : 'Added. We could not find it on the map, so it sits at the hotel; edit the place later.', near ? 'ok' : null);
        changed({ panel: true });
      });
    }
    function onClick(e) {
      var t = e.target, b;
      if ((b = t.closest('[data-tab]'))) { hooks.tab(b.getAttribute('data-tab')); return; }
      if ((b = t.closest('[data-plang]'))) { st.plang = b.getAttribute('data-plang'); post({ type: 'ns-lang', lang: st.plang }); drawPanel(); return; }
      if ((b = t.closest('[data-trlang]'))) { st.trlang = b.getAttribute('data-trlang'); drawPanel(); return; }
      if (t.closest('[data-trclean]')) {
        var tr0 = translatable(st.data), bag0 = (st.data.i18n || {})[st.trlang] || {}, ck0 = ((st.data.i18n || {}).check || {})[st.trlang] || {};
        Object.keys(bag0).forEach(function (k) { if (!tr0.all[k]) delete bag0[k]; });
        Object.keys(ck0).forEach(function (k) { if (!tr0.all[k]) delete ck0[k]; });
        changed({ panel: true }); return;
      }
      if ((b = t.closest('[data-trok]'))) {
        var ck1 = ((st.data.i18n || {}).check || {})[st.trlang] || {};
        delete ck1[b.getAttribute('data-trok')];
        changed({ panel: true }); return;
      }
      if ((b = t.closest('[data-add]'))) {
        var tpl = b.getAttribute('data-tpl') ? JSON.parse(b.getAttribute('data-tpl')) : { id: 'r' + Date.now().toString(36), name: 'New room', beds: '1 double bed', guests: '2', tags: [], features: [], photos: [] };
        if (b.getAttribute('data-add') === 'rooms') st.opened[tpl.id] = true;   // a new room opens, ready to fill in
        list(st.data, b.getAttribute('data-add')).push(tpl); changed({ panel: true }); return;
      }
      if ((b = t.closest('[data-del]'))) {
        var dp = b.getAttribute('data-del'), parent = dp.replace(/\.\d+$/, ''), idx = +dp.split('.').pop();
        e.preventDefault();
        UI.confirm({ title: 'Remove this?', ok: 'Remove', danger: true }).then(function (yes) { if (yes) { list(st.data, parent).splice(idx, 1); changed({ panel: true }); } });
        return;
      }
      if ((b = t.closest('[data-mv]'))) {
        e.preventDefault();
        var mp = b.getAttribute('data-mv'), par = mp.replace(/\.\d+$/, ''), i = +mp.split('.').pop(), j = i + (+b.getAttribute('data-dir')), arr = list(st.data, par);
        if (j >= 0 && j < arr.length) { var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp; changed({ panel: true }); }
        return;
      }
      if ((b = t.closest('[data-flag]'))) { var fp = b.getAttribute('data-flag'); set(st.data, fp, !get(st.data, fp)); changed({ panel: true }); return; }
      if ((b = t.closest('[data-unpick]'))) {
        var up = b.getAttribute('data-unpick');
        if (b.hasAttribute('data-i')) list(st.data, up).splice(+b.getAttribute('data-i'), 1); else set(st.data, up, '');
        changed({ panel: true }); return;
      }
      if ((b = t.closest('[data-pick]'))) { library('image', true).then(function (refs) { putRefs(b.getAttribute('data-pick'), refs, false, b.hasAttribute('data-obj')); }); return; }
      if ((b = t.closest('[data-pick1]'))) { library(b.getAttribute('data-kind') || 'image', false).then(function (refs) { putRefs(b.getAttribute('data-pick1'), refs, true); }); return; }
      if ((b = t.closest('[data-upload]'))) {
        NSApp.pick({ multiple: true }).then(function (files) { if (files.length) return NSApp.uploadMany(st.site.id, files, 'image').then(function (items) {
          st.media = items.concat(st.media || []); putRefs(b.getAttribute('data-upload'), items.map(function (x) { return x.ref; }), false, b.hasAttribute('data-obj')); }); });
        return;
      }
      if ((b = t.closest('[data-upload1]'))) {
        var kind = b.getAttribute('data-kind') || 'image';
        NSApp.pick({ accept: kind === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/*' }).then(function (files) {
          if (files.length) return NSApp.uploadMany(st.site.id, files, kind).then(function (items) { st.media = items.concat(st.media || []); putRefs(b.getAttribute('data-upload1'), items.map(function (x) { return x.ref; }), true); });
        });
        return;
      }
      if ((b = t.closest('[data-libup]'))) {
        var lk = b.getAttribute('data-libup');
        NSApp.pick({ multiple: lk === 'image', accept: lk === 'video' ? 'video/*' : 'image/*' }).then(function (files) { if (files.length) return NSApp.uploadMany(st.site.id, files, lk).then(function () { st.media = null; drawPanel(); }); });
        return;
      }
      if ((b = t.closest('[data-libdel]'))) {
        UI.confirm({ title: 'Delete this file?', text: 'It is taken off your site everywhere it is used.', ok: 'Delete', danger: true }).then(function (yes) {
          if (yes) UI.api('delete_media', b.getAttribute('data-libdel')).then(function () {
            st.media = null;
            var n = dropRef(st.data, 'm:' + b.getAttribute('data-libdel'));   // no broken pictures left on the site
            if (n) { UI.toast('Deleted, and taken out of ' + UI.plural(n, 'place') + ' on your site.', 'ok'); changed({ panel: true }); } else drawPanel();
          });
        });
        return;
      }
      if ((b = t.closest('[data-draft]'))) {
        var what = b.getAttribute('data-draft');
        var mine = what === 'story' ? String(get(st.data, 'story.body') || '').trim() : what === 'neighborhood' ? String(get(st.data, 'neighborhood.intro') || '').trim()
          : what === 'highlights' ? (st.data.highlights || []).some(function (x) { return x && (String(x.title || '').trim() || String(x.text || '').trim()); }) : '';
        var write = function () {
          if (what === 'story') { var s0 = get(st.data, 'story.body') || '', s1 = NS.draft.story(st.data); set(st.data, 'story.body', s1); carryTr('story.body', s0, s1); }
          if (what === 'neighborhood') { var n0 = get(st.data, 'neighborhood.intro') || '', n1 = NS.draft.neighborhood(st.data); set(st.data, 'neighborhood.intro', n1); carryTr('neighborhood.intro', n0, n1); }
          if (what === 'highlights') st.data.highlights = NS.draft.highlights(st.data);
          if (what === 'faq') { var have = (st.data.faq || []).map(function (f) { return f.q; }); list(st.data, 'faq'); NS.draft.faq(st.data).forEach(function (f) { if (have.indexOf(f.q) < 0) st.data.faq.push(f); }); }
          UI.toast(what === 'faq' ? 'Added what was missing. Change anything you like.' : 'Drafted. Change anything you like.', 'ok');
          changed({ panel: true });
        };
        // what the owner wrote is never replaced without asking (the FAQ button only adds)
        if (mine) UI.confirm({ title: what === 'highlights' ? 'Replace your reasons?' : 'Replace your text?', text: 'A new draft is written from your facts and takes the place of what is there now.', ok: 'Replace' }).then(function (yes) { if (yes) write(); });
        else write();
        return;
      }
      if ((b = t.closest('[data-autoper]'))) { set(st.data, 'personas.enabled', NS.rankPersonas(st.data).slice(0, 8).map(function (x) { return x.p.id; })); changed({ panel: true, top: true }); return; }
      if ((b = t.closest('[data-per]'))) { hooks.persona(b.getAttribute('data-per')); return; }
      if (t.closest('[data-perclose]')) { e.preventDefault(); hooks.persona(''); return; }
      if ((b = t.closest('[data-pn]'))) { st.pn = +b.getAttribute('data-pn'); drawPanel(); return; }
      if ((b = t.closest('[data-pershow]'))) { hooks.previewMsg(JSON.stringify({ type: 'show-persona', persona: b.getAttribute('data-pershow') })); return; }
      if (t.closest('[data-thanksshow]')) { hooks.previewMsg(JSON.stringify({ type: 'show-thanks' })); return; }
      if (t.closest('[data-more]')) { st.plimit += 120; drawPanel(); return; }
      if (t.closest('[data-relocate]')) { relocate(); return; }
      if ((b = t.closest('[data-rescan]'))) { rescan(b); }
    }
    el.addEventListener('input', onInput);
    el.addEventListener('change', onChange);
    el.addEventListener('submit', onSubmit);
    el.addEventListener('click', onClick);

    function relocate() {
      var h = st.data.hotel || {};
      UI.busy(el.querySelector('[data-relocate]'), NSScan.geocode(h.address || '')).then(function (rows) {
        if (!rows.length) { UI.toast('Address not found. Check the street and city.', 'error'); return; }
        var r = rows[0];
        h.lat = r.lat; h.lng = r.lng; st.data.hotel = h;
        changed({ panel: true });
        UI.confirm({ title: 'Moved to ' + r.label.split(',').slice(0, 3).join(','), text: 'Scan the neighbourhood again from the new position?', ok: 'Scan again' }).then(function (yes) {
          if (yes) { hooks.tab('area'); rescan(el.querySelector('[data-rescan]')); }
        });
      }, function () { UI.toast('The address search is not answering right now. Try again in a minute.', 'error'); });
    }
    function rescan(btn) {
      var h = st.data.hotel || {};
      if (h.lat == null) { UI.toast('Add the address first (Hotel tab).', 'error'); return; }
      var rsel = el.querySelector('[data-radius]'), radius = rsel ? +rsel.value : 1300;
      UI.toast('Scanning the neighbourhood… this can take up to a minute.');
      UI.busy(btn, (window.NS_TEST_SCAN ? Promise.resolve(window.NS_TEST_SCAN) : NSScan.scan(h.lat, h.lng, { radius: radius }))).then(function (r) {
        var before = (st.data.places || []).filter(function (p) { return !/^c/.test(p.id); });
        // The map services answer with nothing when they are busy: that must never empty the owner's list.
        if (!r.places.length) { UI.toast('The scan found nothing this time (the map services may be busy). Your places are unchanged.', 'error'); return; }
        var apply = function () {
          var res = mergeScan(st.data.places || [], r.places);
          st.data.places = res.places;
          var own = (st.data.credits || []).filter(function (c) { return !/OpenStreetMap|Wikipedia|Wikimedia/.test(c.text); });
          st.data.credits = r.credits.concat(own);
          st.data.scan = { at: r.scanned || new Date().toISOString(), radius: radius, sources: r.sources || [] };
          UI.toast(r.places.length + ' places found.' + (res.kept ? ' ' + res.kept + ' you starred or wrote a tip for stay as well.' : ''), 'ok');
          changed({ panel: true });
        };
        if (before.length >= 20 && r.places.length < before.length / 2) {
          UI.confirm({ title: 'Only ' + r.places.length + ' places this time', text: 'You have ' + before.length + ' now. A much shorter list usually means a map service was busy. Replace your list anyway? Places you starred, hid or wrote a tip for are kept either way.', ok: 'Replace' })
            .then(function (yes) { if (yes) apply(); else UI.toast('Your places are unchanged.'); });
        } else apply();
      }, function (err) { UI.toast('The scan failed: ' + err.message + ' Your places are unchanged.', 'error'); });
    }
    /* A new scan over the old list. The owner's work survives: stars, tips and hidden flags follow a place by its id,
       or (the two map sources number places differently) by name + kind within 150 m; a starred or annotated place the
       new scan misses stays; the owner's own places (ids starting with c) always stay. */
    function mergeScan(old, fresh) {
      var byId = {}, byName = {}, used = {};
      var nameKey = function (p) { return (p.cat || '') + '|' + String(p.name || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
      old.forEach(function (p) { byId[p.id] = p; (byName[nameKey(p)] = byName[nameKey(p)] || []).push(p); });
      var out = fresh.map(function (p) {
        var o = byId[p.id];
        if (!o) o = (byName[nameKey(p)] || []).filter(function (x) { return !used[x.id] && !/^c/.test(x.id) && NS.dist(x.lat, x.lng, p.lat, p.lng) < 150; })[0];
        if (o) { used[o.id] = 1; ['hidden', 'pinned', 'note'].forEach(function (k) { if (o[k]) p[k] = o[k]; }); }
        return p;
      });
      var kept = 0;
      old.forEach(function (p) {
        if (used[p.id]) return;
        if (/^c/.test(p.id)) out.push(p);
        else if (p.pinned || p.note) { out.push(p); kept++; }
      });
      return { places: out, kept: kept };
    }

    return {
      draw: function (tab) { st.tab = tab; drawPanel(); },
      dataJson: function () { return JSON.stringify(st.data); },
      data: function () { return st.data; },
      get: function (path) { var v = get(st.data, path); return v == null ? '' : v; },
      set: function (path, value) { set(st.data, path, value); changed({}); },
      setSite: function (json) { st.site = JSON.parse(json); },
      setPersona: function (id) { st.persona = id || null; st.pn = null; if (st.tab === 'guests') drawPanel(); },
      setPreview: function (p) { st.preview = p; },
      top: function () {
        return JSON.stringify({ name: NS.get(st.data, 'hotel.name', 'Untitled'), personas: NS.enabledPersonas(st.data).map(function (p) { return { id: p.id, name: p.name }; }) });
      },
      destroy: function () {
        el.removeEventListener('input', onInput); el.removeEventListener('change', onChange);
        el.removeEventListener('submit', onSubmit); el.removeEventListener('click', onClick);
        el.innerHTML = '';
      }
    };
  }

  /* ---------------------------------------------------------------- the live preview (an iframe drawn by ns-site.js) */
  function preview(el, onMessage) {
    var ready = false, timer = null, last = null, device = 'desktop';
    el.innerHTML = '<div class="ed-frame desktop" data-frame><iframe title="Live preview of your site" data-iframe></iframe></div>';
    var fr = el.querySelector('[data-frame]'), ifr = el.querySelector('[data-iframe]');
    function post(msg) { if (ready && ifr.contentWindow) ifr.contentWindow.postMessage(msg, '*'); }
    function listen(ev) {
      if (ev.source !== ifr.contentWindow) return;
      var m = ev.data || {};
      if (m.type === 'ns-ready') { ready = true; if (last) post({ type: 'ns-data', data: JSON.parse(JSON.stringify(last)) }); }
      if (m.type === 'ns-drawn') window.NS_PREVIEW_DRAWN = (window.NS_PREVIEW_DRAWN || 0) + 1;
      if (onMessage) { try { onMessage(JSON.stringify({ type: m.type, section: m.section || '' })); } catch (e) { console.error(e); } }
    }
    function fit() {
      fr.className = 'ed-frame ' + device;
      fr.style.transform = '';
      fr.style.height = '';
      if (device === 'desktop') return;
      var w = device === 'tablet' ? 820 : 390, avail = el.clientWidth - 40;
      if (avail > 0 && w > avail) { var k = avail / w; fr.style.transform = 'scale(' + k.toFixed(3) + ')'; fr.style.height = ((el.clientHeight - 32) / k) + 'px'; }
    }
    window.addEventListener('message', listen);
    window.addEventListener('resize', fit);
    ifr.srcdoc = NSApp.previewDoc();
    return {
      push: function (data, now) {
        last = data;
        clearTimeout(timer);
        var go = function () { post({ type: 'ns-data', data: JSON.parse(JSON.stringify(last)) }); };
        if (now) go(); else timer = setTimeout(go, 260);
      },
      post: post,
      fit: function (d) { if (d) device = d; fit(); },
      destroy: function () { window.removeEventListener('message', listen); window.removeEventListener('resize', fit); clearTimeout(timer); window.NS_PREVIEW_DRAWN = 0; }
    };
  }

  /* ---------------------------------------------------------------- the visits chart */
  function statsHtml(r) {
    var max = Math.max(1, Math.max.apply(null, r.days.map(function (x) { return x.views; })));
    var W = 600, H = 150, pad = 22, bw = (W - pad) / r.days.length;
    var bars = r.days.map(function (x, i) {
      var h = Math.round((H - 34) * x.views / max), y = H - 18 - h;
      return '<rect class="bar" x="' + (pad + i * bw + 1).toFixed(1) + '" y="' + y + '" width="' + Math.max(1, bw - 2).toFixed(1) + '" height="' + Math.max(0, h) + '" rx="3" data-tipd="' + esc(UI.fmtDate(x.day, { day: 'numeric', month: 'short' }) + ': ' + UI.plural(x.views, 'visit')) + '"/>';
    }).join('');
    var names = r.personas.map(function (x) { var p = NS.persona(x.id); return { name: p ? p.name : x.id, n: x.n }; });
    var pmax = Math.max(1, names.length ? names[0].n : 1);
    return '<div class="ed-stats"><div class="ed-stat"><b>' + r.total + '</b><span>visits, 30 days</span></div><div class="ed-stat"><b>' + r.all_time + '</b><span>visits, all time</span></div><div class="ed-stat"><b>' + (names[0] ? esc(names[0].name.split(' ')[0]) : '–') + '</b><span>top guest profile</span></div></div>' +
      '<p class="small"><b>Visits per day, last 30 days</b></p><div class="ed-chart"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Visits per day">' +
      '<line class="ax" x1="' + pad + '" x2="' + W + '" y1="' + (H - 18) + '" y2="' + (H - 18) + '"/><text x="0" y="12">' + max + '</text><text x="' + pad + '" y="' + (H - 4) + '">' + esc(UI.fmtDate(r.days[0].day, { day: 'numeric', month: 'short' })) + '</text>' +
      '<text x="' + W + '" y="' + (H - 4) + '" text-anchor="end">today</text>' + bars + '</svg><div class="ed-tip" hidden></div></div>' +
      '<table class="sr-only"><tr><th>Day</th><th>Visits</th></tr>' + r.days.map(function (x) { return '<tr><td>' + esc(x.day) + '</td><td>' + x.views + '</td></tr>'; }).join('') + '</table>' +
      (names.length ? '<p class="small" style="margin-top:14px"><b>What guests picked</b></p>' + names.map(function (x) {
        return '<div class="ed-hbar"><span>' + esc(x.name) + '</span><i style="width:' + Math.round(x.n / pmax * 100) + '%"></i><span>' + x.n + '</span></div>'; }).join('') : '');
  }

  /* ---------------------------------------------------------------- picking photos from the library */
  function statsBind(el) {
    el.addEventListener('mousemove', function (e) {
      var tip = el.querySelector('.ed-tip');
      if (!tip) return;
      var r = e.target.closest && e.target.closest('[data-tipd]');
      if (!r) { tip.hidden = true; return; }
      var box = tip.parentNode.getBoundingClientRect(), rb = r.getBoundingClientRect();
      tip.textContent = r.getAttribute('data-tipd'); tip.hidden = false;
      tip.style.left = (rb.left - box.left + rb.width / 2) + 'px'; tip.style.top = (rb.top - box.top) + 'px';
    });
  }

  window.NSEd = {
    TABS: TABS, SECTION_TAB: SECTION_TAB_, TAB_SECTION: TAB_SECTION, create: create, preview: preview,
    statsHtml: function (json) { return statsHtml(JSON.parse(json)); }, statsBind: statsBind
  };
})();
