# ArviStay

A website builder for small hotels, in the Art Nouveau spirit. An owner types the hotel's address; ArviStay maps
the neighbourhood (OpenStreetMap + Wikipedia), drafts the texts, ranks 30 kinds of guest by how well the area suits them,
and builds a phone-first site with rooms, photos, videos, 360° tours, a 3D neighbourhood map and an hour-by-hour
"your stay" plan for each kind of guest. Booking stays on Booking.com, Hotels.com and the like: the site sells the stay
and explains how booking and payment work. Sites are hosted at their own link here, or downloaded and hosted anywhere.
Built on [Anvil](https://anvil.works). The first site is **Boutique Hotel Kristofs**, Teātra iela 6, Old Riga.

- **App repo:** github.com/arkulinskis/hotel-websites-platform (branch `master`). Anvil pulls `master`.
- **Live:** https://arvistay.com (custom domain)

## What it does

**For hotel guests (a published hotel site, `<app>/_/api/s/<slug>`):**
- Opening screen: a photo, a video (upload, YouTube, Vimeo, .mp4; muted loop with start/end) or a "film" of slow zooms over photos; full-screen or arched-window layout.
- **Who is coming?** Guests pick one of the hotel's guest profiles (out of 30). The page rearranges itself: opening line,
  "for you" perks first, recommended rooms badged and sorted first, the map filtered to what they care about, and the stay plan.
  The choice is in the address (`#for=foodie`) so it can be shared.
- **Your stay, hour by hour:** written automatically for the profile, 1 to 4 nights, any season: arrival (check-in, first walk,
  aperitif, dinner, evening), full days (breakfast, morning visit, lunch, afternoon, coffee, shopping, evening performance or
  dinner, nightcap) and departure (last walk, check-out, to the station). Uses real places with walking times, the owner's
  stars and tips, the hotel's restaurant and breakfast. "Walk this day on the map" flies the 3D camera along the route.
- **Neighbourhood:** MapLibre 3D map (OpenFreeMap tiles, buildings tinted to the palette, rings at 5/10/15 minutes on foot,
  gentle orbit), category filters, places by walking time, landmark cards with Wikipedia photos and text. Without WebGL: an
  illustrated map (directions true, distances in walking minutes).
- Rooms (photo carousel or a drawn room until photos exist, size, beds, guests, features, price, 360° photo, 3D tour, video,
  "check dates"), 360° viewer (WebGL, drag to look, full screen), photo walk ("walk from our door"), galleries (bento,
  masonry, film strip, arched frames) with a lightbox, videos, dining, scores and reviews, **how booking and payment work**
  (3 steps, booking buttons, payment methods, perk, house rules), FAQ, contact and directions, photo and data credits.
- **Languages:** English plus Latvian, Russian, German and French (2026-11-20, neutral Quebec-friendly French) when the owner
  switches them on. An EN · LV · RU · DE · FR button
  (in the menu on phones); the guest's browser language is picked first and remembered; `?lang=lv` links, `<html lang>`,
  hreflang links for search engines. Every built-in word, the 30 guest profiles and the whole hour-by-hour stay are
  translated automatically; the owner translates their own texts in the editor (untranslated ones show in English).
- **Ask us a question:** a form in the contact section (and a link under the FAQ), in the page's language. Questions go to
  the owner's inbox and email (spam guards: hidden field, typing time, 20 per site per hour). The owner can switch it off.
- **Ask us for your dates** (2026-11-20, off by default; Booking tab): a gilt box under the booking steps with the perk,
  arrival, nights, adults, children, room ("Ask us directly" on each room card picks it), name, email, phone and a note.
  An enquiry, not a booking: the OTA buttons stay first. Same endpoint and spam guards as the question form; past dates
  are refused. Works on hosted and exported sites.
- **Thank-you sheet** (`#thanks`, 2026-11-20): opened by the check-out QR card, in the guest's language: review buttons
  (the Google review link, then every score with a link), "Tell us privately" (the question form) side by side (no
  review gating), and the come-back perk + code with Copy and "Ask for your dates". Closing it strips `#thanks`.
- Six palettes (Riga Jugend, Mucha, Horta, Klimt, Peacock, Lily), four type pairs, three ornament levels. SEO title,
  description, link previews and schema.org Hotel data. Anonymous visit and profile-pick counts (no cookies).

**For hotel owners (members):**
- `#sites`: their sites with cover, status, link, visits; "Create a hotel site".
- `#new` wizard: hotel name + address search (Nominatim, Photon fallback) with a 3D map to confirm the pin → neighbourhood
  scan (Wikipedia landmarks; places from Overpass, or from the OpenFreeMap tiles when Overpass is busy) → guest profiles
  ranked by fit (best 8 preselected) → palette, type, kind, stars, times, contact, amenities → the site is created with
  drafted story, highlights, neighbourhood intro, FAQ, starter rooms and a to-do list.
- `#edit/<id>` editor: tabs Overview (readiness checklist, to-do), Hotel, Look (palette, fonts, ornaments, opening screen,
  sections on/off/order), Texts ("Write it for me" drafts), Rooms, Media (library, uploads, gallery, videos, 360° and tours,
  dining), Area (rescan with radius, search, star, hide, tips, add a place), Guests (30 profiles with fit scores, enable,
  "first", per-profile intro, tip, recommended rooms, categories to leave out, live story preview), Booking (channels,
  payment, perk, direct date requests, rules, scores, reviews, after the stay: Google review link + come-back perk and code,
  FAQ), Languages (switch on Latvian / Russian / German / French, preview the site in each,
  translate every text of their own with a progress bar and "only the ones still in English", clean up stale
  translations), Publish (address/slug check, publish/republish/unpublish, **a printable QR card for reception**, visit
  chart and profile picks, SEO, export, domain help, duplicate, delete). Live preview (desktop / tablet / phone, "Preview as" a
  profile, "Edit" buttons on each section), autosave with version check, photos shrunk in the browser.
- Export: a .zip (index.html + media/ + README) or one self-contained .html file (languages and the question form work there too).
- `#questions` inbox: every guest question to their sites (New / Answered / Archived / All, a site picker), with the guest's
  language and profile; **Reply by email** (a ready mail with the question quoted), **Add to FAQ** (the question and their
  answer go into the site's FAQ draft), mark answered, archive, delete. A count in the menu and on the site cards.
  Date requests get a gilt **Date request** badge and a dates line ("12-15 Mar 2027 · 3 nights · 2 adults, 1 child ·
  Twin Room"); **Reply with an offer** writes the offer email in the guest's language (English under it) with blanks
  for the price and a 48-hour hold.
- **QR card for reception** (Publish tab): table card that folds and stands, four small cards per sheet, or an A4 poster,
  in the site's palette and fonts, with a line in every language the site speaks and an optional Wi-Fi join code (the
  Wi-Fi name and password stay in that browser only). A second card, **Thank you** (for check-out): "Thank you for
  staying with us" in every site language, the come-back line and a QR code to `<site>#thanks`.

**For everyone:** landing page for hotel owners (with a small "what your guests see" demo), Explore (all published sites),
sign-up, feedback form, Privacy & Terms (`#legal`).

**For admins** (`#admin`; your admin email (App Secret `admin_emails`) becomes an admin on first sign-in):
- **Sites:** every site; edit, publish/unpublish, delete, **hand over** to an email (it waits until that person signs in
  with Continue with Google; a password sign-up does not claim it, hand it over again afterwards).
- The Hotel Kristofs showcase has no owner until handed over; admins can edit it from `#sites` ("Sites you manage").
- **Feedback inbox**, **Users**, **Demo data** (two fictional demo hotels with made-up visit stats; removing the demo keeps
  the showcase; "Restore the Hotel Kristofs showcase").

## Quality round (2026-12-11)

A block-by-block review; every item below is covered by a test (`tools/ui/guest.js`, `tools/ui/editor.js`, the server tests).

**The hotel site (what guests see)**
- Picking a guest profile works again everywhere (a name clash made it throw; the hero line, the menu pill and the map
  filter now follow the profile), sections no longer blink when they redraw, and the keyboard stays where it was.
- Links the owner types are made safe before they are drawn (`NS.safeUrl`: http(s), mailto, tel only; embeds http(s) only;
  `www.` gets `https://`, a bare email becomes `mailto:`). The server cleans the same way on save.
- The photo viewer and every pop-up take the keyboard, trap Tab, close on Escape and give focus back. Gallery photos open
  with Enter or Space. Focus rings everywhere. Small accent text passes contrast on every palette (`--at`, `--ad`).
- The 3D map (MapLibre, with integrity hashes) loads only when the neighbourhood section is near; its camera stops
  orbiting once touched and when off screen. The 360° viewer no longer traps page scrolling. Reduced-motion is respected.
- Search engines and AI crawlers get the whole page without JavaScript (`<noscript>`: story, rooms, dining, places,
  booking links, FAQ, contact), FAQ and room data (schema.org), a preloaded hero photo, and every published hotel site in
  `/sitemap.xml` (one entry per language).
- The owner's to-do list, scan log, sources and translation check marks never reach the public page or the download.

**The editor (what owners use)**
- Saving counts edits: "Saved" shows only when nothing is waiting; Publish, Download and Duplicate wait for the save and
  stop if it failed. A newer version on the server asks "Load the other version" or "Keep my version" (no silent reload).
  If the session expired or a save could not finish, the unsaved site is kept in the browser and offered back.
- "Write it for me" asks before replacing a text. Editing an English text carries its translations along and marks them
  "check" in the Languages tab ("Still right"). Rooms stay open or closed as the owner left them.
- "Scan again" never empties the list: an empty answer changes nothing, a much shorter one asks first, stars / tips /
  hidden flags follow a place by id or by name, starred or annotated places stay even when a scan misses them.
- Deleting a file from the library takes it off the site (no broken pictures). Videos over 60 MB are refused before
  the upload starts. Address-search outages say so (editor and wizard). A new address in the wizard starts a new scan.
- "Reply by email" marks a question answered only after the owner comes back and confirms the reply went out.
- A shared `#edit/...` link opens after sign-in. Publishing under a new address on a live site asks first.

**Accounts**
- A site handed over to an email is claimed only by a proven address (Continue with Google, or a confirmed email), so
  nobody can take a hotel's site by signing up with its address and a password first.

## Setting it up in Anvil (once)

1. In the Anvil editor: **Create app → Clone from GitHub**, and paste `https://github.com/arkulinskis/hotel-websites-platform`.
2. **Users** service: email + password and "Continue with Google", sign-up allowed (already set in `anvil.yaml`; check it).
3. Open the app in the editor. If it shows a **Schema Mismatch** alert, choose **"The schema of the source code is correct"** so Anvil creates the tables.
4. **Run** it and sign up with **your admin email** (App Secret `admin_emails`) straight away (that account becomes the admin).
5. **Publish** (Publish → public URL, or your own domain).
6. To give Hotel Kristofs to its owner: Admin → Sites → Hand over → their email.

<!-- libraries:start -->
## Libraries and outside services

What this project uses besides its own code. Generated by `APP_MAKER/tools/libraries.py`; to change it, edit `APP_MAKER/libraries/catalog.py` and re-run the script.

| Name | How it gets in | Used here for |
|---|---|---|
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) | Loaded from a CDN | the printable reception QR card for a hotel site, with an optional Wi-Fi join code (its own copy, theme/assets/ns-qr.js, loaded only when the card is made) |
| [MapLibre GL JS](https://maplibre.org) 4.7.1 | Loaded from a CDN | A smooth, vector-based map (drawn with WebGL) that can be styled to match a design. |
| [Nominatim](https://nominatim.org) | Outside web service | OpenStreetMap's address search: turns an address into a map position, and back. |
| [OpenFreeMap](https://openfreemap.org) | Outside web service | Free vector map tiles: the shapes of streets, buildings, parks and water. |
| [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) | Outside web service | Asks OpenStreetMap questions like "every café within 500 m of here". |
| [Photon](https://photon.komoot.io) | Outside web service | A fast address search built on OpenStreetMap, good for "search as you type". |
| [Wikimedia Commons API](https://commons.wikimedia.org) | Outside web service | Searches Wikipedia's free photo library. |
| [YouTube embeds](https://developers.google.com/youtube/player_parameters) | Outside web service | Plays a YouTube video inside the page (the privacy-friendlier youtube-nocookie address). |
| [Google Fonts](https://fonts.google.com) | Loaded from a CDN | Cormorant Garamond, Federo, Figtree, Jost, Karla, Lora, Marcellus, Mulish, Playfair Display |

**Built into the browser:** Canvas 2D, WebGL, localStorage, Clipboard, File downloads (Blob), Fullscreen, IntersectionObserver.

**Anvil platform:** Anvil, Anvil Data Tables, Anvil JS bridge (anvil.js), Anvil Secrets, Anvil Users, Anvil Email, Anvil Google service, Anvil HTTP, Anvil timezones (anvil.tz).

**Build and test tools (not shipped):** axe-core, Node.js, Headless Chrome (DevTools Protocol), PyYAML.

<!-- libraries:end -->

## Working on it

Native Anvil Forms (since November 2026, branch `forms`): this folder *is* the Anvil app. See
`.claude/skills/arvistay/SKILL.md` and `APP_MAP.md`. In short:

```
python tools/check.py                        # Anvil's validator, JS syntax, renderer build, asset hashes, server tests → ALL CHECKS PASSED
python -I tools/ui_test.py --only smoke.js   # every page in the open-source Anvil App Server (Docker), guest / member / admin
python -I tools/ui_test.py --only guest.js   # the published Kristofs page as a visitor (desktop + phone)
python -I tools/ui_test.py --only editor.js  # the editor keeps the owner's work (drafts, translations, rescans, save conflicts)
python -I tools/build_site.py                # after editing site/*: rebuild ns-site.js/.css + SITE_V
python tools/assets.py                       # after editing theme/assets/*: cache-busting ?v= hashes in anvil.yaml
git push origin master                       # deploy (Anvil pulls master)
```

## Project layout

```
client_code/    startup.py, router.py (addresses), state.py, auth.py, ns.py (bridge to the JavaScript engines), legal.py
  Layouts/Shell   header, account menu, footer, phone tab bar
  Pages/          Landing, Auth, Sites, New (the wizard), Edit (the editor frame), Explore, Profile, Admin
  Components/     EditorPanel (NSEd field panels), SitePreview (live preview), PublishPanel, HotelMap (wizard map)
  Items/          site cards, wizard rows (addresses, guest profiles, palettes, amenities), editor tabs, library tiles, admin rows
  Dialogs/        Library (photo picker), Published, Transfer (hand a site over)
site/           the hotel-site renderer sources: catalog, stay engine, sections, widgets (map, 360, film) -> theme/assets/ns-site.*
theme/assets/   ns-site.js/.css (renderer, also every hosted site), ns-app.js (uploads, export, scan), ns-editor.js (editor
                panels + preview), app.css, app-kit.js, icons.css, starter photos (k-* Kristofs, d-* demo hotels), icons
server_code/    Sites.py, Media.py, Hosting.py (/s/<slug>), Showcase.py, showcase_data.py (generated), DemoData.py, Admin.py, ...
tools/          check.py, build_site.py, assets.py, build_icons.py, make_icons.py, ui_test.py + ui/, testing/ (server tests)
```

The showcase seed generator (tools/make_seed.py + its scan cache) stayed in the old source folder
`hotel-websites-platform` (it needs the old dev server); server_code/showcase_data.py is its output.

## Credits

Starter photos of Riga, Jūrmala and Tallinn are from Wikimedia Commons (credited on each site); restaurant photos are
Dilettante's own. Map data © OpenStreetMap contributors; tiles by OpenFreeMap; landmark texts from Wikipedia (CC BY-SA).
