"""The hosted hotel sites and their anonymous stats.

  <domain>/<city>/<slug> the published site, e.g. arvistay.com/riga/hotel-kristofs (@anvil.server.route, so it sits at the
                         root of the domain): a small HTML page (title, link previews, Google's Hotel structured data) that
                         loads the shared renderer (theme asset ns-site.js + ns-site.css) and draws `live`. A wrong or old
                         city (the owner moved the hotel's city) gets a 301 to the right one.
  <app>/_/api/s/<slug>   the old address: a 301 to the new one, so printed QR cards and old links keep working.
  <app>/_/api/hit        a 1x1 picture the page asks for: counts a view (e=view) or a guest-profile pick (e=p&p=<id>).
                         No cookies, no IP addresses, no personal data: just a number per site per day.
"""
import base64
import html
import json
import re
from urllib.parse import quote

import anvil
import anvil.server
from anvil.tables import app_tables

from . import common as C

try:
    from .site_version import SITE_V
except Exception:
    SITE_V = "dev"

PLATFORM = "ArviStay"
PIXEL = base64.b64decode("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7")
BG = {"riga": "#f3ecdf", "mucha": "#f6eee5", "horta": "#142019", "klimt": "#12110f", "peacock": "#eef3f0", "lily": "#fbfaf7"}


def _origins():
    try:
        app = anvil.server.get_app_origin()
    except Exception:
        app = ""
    try:
        api = anvil.server.get_api_origin()
    except Exception:
        api = app + "/_/api"
    return app, api


def abs_media(ref, app, api):
    ref = str(ref or "")
    if ref.startswith("m:"):
        return api + "/m/" + ref[2:]
    if ref.startswith("a:"):
        return app + "/_/theme/" + ref[2:]
    return ref


def json_for_script(value):
    """JSON that is safe inside <script>: no "</script>", no "<!--"."""
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026") \
        .replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


# English names of the hotel features (NS.FEATURES in site/10-catalog.js) and booking sites (NS.CHANNELS), for the text
# search engines read. Keep in step with the catalogue; an id missing here is shown as typed.
FEATURE_NAMES = {
    "breakfast": "Breakfast included", "restaurant": "Restaurant in the house", "bar": "Bar", "wifi": "Free Wi-Fi",
    "fireplace": "Lobby fireplace", "library": "Guest library", "bikes": "Bikes to rent", "lift": "Lift",
    "luggage": "Luggage storage", "airport": "Airport transfer", "parking": "Parking nearby", "family": "Cots for little ones",
    "pets": "Pets welcome", "accessible": "Step-free access", "late": "Late check-in", "desk": "Work desk",
    "kettle": "Tea & coffee in rooms", "quiet": "Quiet rooms", "ac": "Air conditioning", "spa": "Sauna or spa", "gym": "Gym",
    "reception": "24-hour reception", "tours": "Tours & tickets desk"}
CHANNEL_NAMES = {"booking": "Booking.com", "hotels": "Hotels.com", "expedia": "Expedia", "airbnb": "Airbnb", "direct": "Book direct",
                 "phone": "Call us", "email": "Email us", "whatsapp": "WhatsApp", "other": "Book online"}
PRIVATE_KEYS = ("todo", "todo_done", "scan", "sources")  # the owner's notes: the editor needs them, visitors don't
SAFE_LINK = re.compile(r"^(https?://|mailto:|tel:)", re.I)


def public_data(data):
    """What the hosted page embeds: the published site without the owner's own notes (to-do list, scan log, sources)."""
    out = {k: v for k, v in (data or {}).items() if k not in PRIVATE_KEYS}
    words = out.get("i18n")
    if isinstance(words, dict) and "check" in words:  # the editor's "English changed, check this translation" marks
        out["i18n"] = {k: v for k, v in words.items() if k != "check"}
    return out


def _s(value, limit=4000):
    """Owner text for the crawler-readable HTML: a plain string, **bold** marks dropped, capped."""
    return re.sub(r"\*\*(.+?)\*\*", r"\1", str(value))[:limit].strip() if isinstance(value, (str, int, float)) and not isinstance(value, bool) else ""


def _dict(value) -> dict:
    return value if isinstance(value, dict) else {}


def _list(value):
    return [x for x in value if isinstance(x, dict)] if isinstance(value, list) else []


def crawler_html(data, tr=None):
    """The hotel's own words as plain HTML, inside <noscript>: what search engines and AI assistants that don't run
    JavaScript read (the drawn page comes from ns-site.js). Everything is escaped; links only to http(s), mailto, tel."""
    tr = tr or (lambda text: text)
    e = html.escape

    def t(value, limit=4000):
        return e(_s(tr(value) if isinstance(value, str) else value, limit))

    def paras(value):
        return "".join("<p>%s</p>" % e(x.strip()) for x in _s(tr(value) if isinstance(value, str) else value).split("\n") if x.strip())

    h = _dict(data.get("hotel"))
    hero = _dict(data.get("hero"))
    out = ["<h1>%s</h1>" % t(h.get("name") or "Hotel", 200)]
    lead = hero.get("headline") or h.get("tagline")
    if lead:
        out.append("<p>%s</p>" % t(lead, 400))
    facts = [x for x in (" ".join(_s(h.get(k), 30) for k in ("kind",) if h.get(k)),
                         ("%s stars" % _s(h.get("stars"), 3)) if h.get("stars") else "", _s(h.get("address"), 300),
                         ("Check-in from %s" % _s(h.get("checkin"), 20)) if h.get("checkin") else "",
                         ("Check-out until %s" % _s(h.get("checkout"), 20)) if h.get("checkout") else "") if x]
    if facts:
        out.append("<p>%s</p>" % e(" · ".join(facts)))
    story = _dict(data.get("story"))
    if story.get("body"):
        out.append("<h2>%s</h2>%s" % (t(story.get("title") or "About us", 200), paras(story.get("body"))))
    marks = ["<li><b>%s</b> %s</li>" % (t(x.get("title"), 200), t(x.get("text"), 600)) for x in _list(data.get("highlights"))[:12] if x.get("title")]
    feats = [e(FEATURE_NAMES.get(f, f)) for f in (h.get("features") or []) if isinstance(f, str)][:24]
    if marks or feats:
        out.append("<h2>Why stay here</h2><ul>%s</ul>" % "".join(marks + ["<li>%s</li>" % f for f in feats]))
    rooms = [r for r in _list(data.get("rooms"))[:40] if r.get("name")]
    if rooms:
        out.append("<h2>Rooms</h2>%s" % paras(data.get("rooms_intro")))
        for r in rooms:
            bits = [x for x in (("%s m²" % _s(r.get("size"), 10)) if r.get("size") else "", _s(tr(r.get("beds")) if isinstance(r.get("beds"), str) else r.get("beds"), 80),
                                ("up to %s guests" % _s(r.get("guests"), 10)) if r.get("guests") else "",
                                ("from %s" % _s(r.get("price"), 30)) if r.get("price") else "") if x]
            out.append("<h3>%s</h3>%s%s" % (t(r.get("name"), 200), ("<p>%s</p>" % e(" · ".join(bits))) if bits else "", paras(r.get("text"))))
    dining = _dict(data.get("dining"))
    if dining.get("body") or dining.get("short"):
        out.append("<h2>%s</h2>%s" % (t(dining.get("title") or dining.get("name") or "Dining", 200), paras(dining.get("body") or dining.get("short"))))
    area = _dict(data.get("neighborhood"))
    places = [p for p in _list(data.get("places")) if p.get("name") and not p.get("hidden")]
    starred = [p for p in places if p.get("pinned")] or [p for p in places if isinstance(p.get("wiki"), dict)]
    if area.get("intro") or starred:
        out.append("<h2>%s</h2>%s" % (t(area.get("title") or "The neighbourhood", 200), paras(area.get("intro"))))
        if starred:
            out.append("<ul>%s</ul>" % "".join("<li>%s</li>" % t(p.get("name"), 120) for p in starred[:30]))
    booking = _dict(data.get("booking"))
    links = []
    for c in _list(booking.get("channels"))[:12]:
        url = _s(c.get("url"), 600)
        if SAFE_LINK.match(url):
            links.append('<li><a rel="nofollow noopener" href="%s">%s</a></li>' % (e(url), t(c.get("label") or CHANNEL_NAMES.get(c.get("kind"), "Book online"), 80)))
    if booking.get("intro") or links:
        pay = _dict(booking.get("payment"))
        out.append("<h2>Booking</h2>%s%s%s" % (paras(booking.get("intro")), ("<ul>%s</ul>" % "".join(links)) if links else "", paras(pay.get("when"))))
    faq = [q for q in _list(data.get("faq"))[:40] if q.get("q") and q.get("a")]
    if faq:
        out.append("<h2>Questions</h2>" + "".join("<h3>%s</h3>%s" % (t(q.get("q"), 300), paras(q.get("a"))) for q in faq))
    contact = [x for x in (_s(h.get("phone"), 40), _s(h.get("email"), 120)) if x]
    if contact:
        out.append("<h2>Contact</h2><p>%s</p>" % e(" · ".join(contact)))
    return "".join(out)


def faq_data(data, tr=None):
    """schema.org FAQPage for the site's questions (None without any), in the page's language."""
    tr = tr or (lambda text: text)
    items = [{"@type": "Question", "name": _s(tr(q.get("q")), 300), "acceptedAnswer": {"@type": "Answer", "text": _s(tr(q.get("a")), 3000)}}
             for q in _list(data.get("faq"))[:40] if isinstance(q.get("q"), str) and isinstance(q.get("a"), str) and q["q"].strip() and q["a"].strip()]
    return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": items} if items else None


def structured_data(data, url, image):
    """schema.org Hotel, so search engines can show the hotel's address, rating and photo."""
    h = data.get("hotel") or {}
    out = {"@context": "https://schema.org", "@type": "Hotel", "name": h.get("name"), "url": url}
    if h.get("address"):
        out["address"] = {"@type": "PostalAddress", "streetAddress": h.get("address"), "addressLocality": h.get("city"), "addressCountry": h.get("country")}
    if h.get("lat") is not None:
        out["geo"] = {"@type": "GeoCoordinates", "latitude": h.get("lat"), "longitude": h.get("lng")}
    if h.get("phone"):
        out["telephone"] = h.get("phone")
    if h.get("email"):
        out["email"] = h.get("email")
    rooms = [r for r in _list(data.get("rooms")) if r.get("name")]
    if rooms:
        out["containsPlace"] = [{"@type": "HotelRoom", "name": _s(r.get("name"), 200)} for r in rooms[:20]]
    social = [u for u in (_s((x or {}).get("url") if isinstance(x, dict) else x, 600) for x in ((data.get("contact") or {}).get("social") or [])[:10])
              if u.lower().startswith(("http://", "https://"))]
    if social:
        out["sameAs"] = social
    if h.get("stars"):
        out["starRating"] = {"@type": "Rating", "ratingValue": h.get("stars")}
    if image:
        out["image"] = image
    if h.get("checkin"):
        out["checkinTime"] = h.get("checkin")
    if h.get("checkout"):
        out["checkoutTime"] = h.get("checkout")
    feats = [f for f in (h.get("features") or []) if isinstance(f, str)]
    if feats:
        out["amenityFeature"] = [{"@type": "LocationFeatureSpecification", "name": FEATURE_NAMES.get(f, f), "value": True} for f in feats[:24]]
    return {k: v for k, v in out.items() if v}


LANGS = ("en", "lv", "ru", "de", "fr")
LOCALES = {"en": "en_GB", "lv": "lv_LV", "ru": "ru_RU", "de": "de_DE", "fr": "fr_FR"}


def locale(lang, data):
    """og:locale: Canadian hotels get fr_CA / en_CA (Quebec), everyone else the table above."""
    country = str((data.get("hotel") or {}).get("country") or "").strip().lower()
    if country in ("canada", "ca", "québec", "quebec") and lang in ("fr", "en"):
        return lang + "_CA"
    return LOCALES[lang]


def site_langs(data):
    """English plus the languages the owner switched on (data.langs), in a fixed order."""
    on = [x for x in (data.get("langs") or []) if isinstance(x, str)]
    return [c for c in LANGS if c == "en" or c in on]


def page_html(data, slug, app, api, lang="en", city=""):
    h = data.get("hotel") or {}
    hero = data.get("hero") or {}
    seo = data.get("seo") or {}
    langs = site_langs(data)
    lang = lang if lang in langs else "en"
    words = ((data.get("i18n") or {}).get(lang) or {}) if lang != "en" else {}

    def tr(text):
        """The owner's translation of one of their texts (keyed by the English), else the English."""
        return (words.get(text) or text) if text else text

    name = h.get("name") or "Hotel"
    title = tr(seo.get("title")) or ("%s · %s" % (name, h.get("city") or h.get("area") or "Hotel"))
    desc = tr(seo.get("description") or hero.get("headline") or h.get("tagline")) or ("Stay at %s." % name)
    image = abs_media(hero.get("image") or ((data.get("gallery") or {}).get("items") or [{}])[0].get("src"), app, api)
    base = C.site_url(data, slug, city)
    url = base if lang == "en" else base + "?lang=" + lang
    alternates = ""
    if len(langs) > 1:
        alternates = "".join('<link rel="alternate" hreflang="%s" href="%s">\n' % (c, base if c == "en" else base + "?lang=" + c) for c in langs)
        alternates += '<link rel="alternate" hreflang="x-default" href="%s">\n' % base
    alternates += '<meta property="og:locale" content="%s">\n' % locale(lang, data)
    # the first picture the page draws, so the browser fetches it before the script has run
    film = [x for x in (hero.get("film") or []) if isinstance(x, str) and x] if hero.get("kind") == "film" else []
    first = abs_media(film[0] if film else hero.get("image"), app, api)
    if first and hero.get("kind") != "video":
        alternates += '<link rel="preload" as="image" href="%s" fetchpriority="high">\n' % html.escape(first)
    bg = BG.get((data.get("theme") or {}).get("palette") or "riga", "#f3ecdf")
    initial = (re.sub(r"^(hotel|boutique|the|villa|pension)\s+", "", name, flags=re.I).strip() or "H")[0].upper()
    icon = ("data:image/svg+xml," + "%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%231f5c55'/%3E"
            "%3Ctext x='32' y='44' font-family='Georgia' font-size='34' text-anchor='middle' fill='%23e2b55c'%3E" + quote(html.escape(initial)) + "%3C/text%3E%3C/svg%3E")
    opts = {"mode": "live", "slug": slug, "media": {"m": api + "/m/", "a": app + "/_/theme/"}, "stats": api + "/hit",
            "platform": {"name": PLATFORM, "url": app}, "ask": api + "/ask"}
    if lang != "en":
        opts["lang"] = lang
    esc = html.escape
    faq = faq_data(data, tr)
    return ("<!doctype html>\n<html lang=\"%s\">\n<head>\n<meta charset=\"utf-8\">\n"
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n"
            "<title>%s</title>\n<meta name=\"description\" content=\"%s\">\n<link rel=\"canonical\" href=\"%s\">\n%s"
            "<meta property=\"og:type\" content=\"website\">\n<meta property=\"og:site_name\" content=\"%s\">\n<meta property=\"og:title\" content=\"%s\">\n<meta property=\"og:description\" content=\"%s\">\n"
            "<meta property=\"og:url\" content=\"%s\">\n%s<meta name=\"twitter:card\" content=\"summary_large_image\">\n<meta name=\"theme-color\" content=\"%s\">\n"
            "<link rel=\"icon\" href=\"%s\">\n<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\">\n<link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n"
            "<link rel=\"stylesheet\" href=\"%s/_/theme/ns-site.css?v=%s\">\n<style>html,body{margin:0;background:%s}</style>\n"
            "<script type=\"application/ld+json\">%s</script>\n%s</head>\n<body>\n<div id=\"ns-root\"></div>\n"
            "<noscript>%s</noscript>\n"
            "<script src=\"%s/_/theme/ns-site.js?v=%s\"></script>\n<script>NSSite.boot(%s, %s);</script>\n</body>\n</html>\n") % (
        esc(lang), esc(title), esc(desc), esc(url), alternates, esc(name), esc(title), esc(desc), esc(url),
        ("<meta property=\"og:image\" content=\"%s\">\n" % esc(image)) if image else "", esc(bg), icon, app, SITE_V, bg,
        json_for_script(structured_data(data, url, image)),
        ("<script type=\"application/ld+json\">%s</script>\n" % json_for_script(faq)) if faq else "", crawler_html(data, tr),
        app, SITE_V, json_for_script(public_data(data)), json_for_script(opts))


def not_found(app):
    return anvil.server.HttpResponse(404, (
        "<!doctype html><meta charset='utf-8'><meta name='viewport' content='width=device-width, initial-scale=1'><title>Not published</title>"
        "<body style=\"margin:0;min-height:100vh;display:grid;place-items:center;background:#f3ecdf;color:#1c2a27;font:18px/1.5 Georgia,serif;text-align:center\">"
        "<div><h1 style='font-weight:500'>This hotel site isn't published</h1><p>It may have moved, or the owner is still working on it.</p>"
        "<p><a style='color:#1f5c55' href='%s'>Make your own with %s</a></p></div></body>") % (html.escape(app or "/"), PLATFORM),
        headers={"Content-Type": "text/html; charset=utf-8"})


ROUTE = getattr(anvil.server, "route", None)


def _live_site(slug):
    site = app_tables.sites.get(slug=str(slug or "").lower()[:60]) if slug else None
    if site is None or site["status"] != "published" or not site["live"]:
        return None
    return site


def _lang(kw):
    lang = kw.get("lang")
    if not lang:
        try:
            lang = (anvil.server.request.query_params or {}).get("lang")
        except Exception:
            lang = None
    return str(lang or "en").lower()[:2]


def _moved(site, lang):
    url = C.site_url(site["live"], site["slug"], site["city"])
    if lang and lang != "en" and lang in site_langs(site["live"]):
        url += "?lang=" + lang
    return anvil.server.HttpResponse(301, "", headers={"Location": url, "Cache-Control": "public, max-age=300"})


def hosted_page(city, slug, **kw):
    """arvistay.com/<city>/<slug>: the published hotel site."""
    app, api = _origins()
    site = _live_site(slug)
    if site is None:
        return not_found(app)
    lang = _lang(kw)
    if str(city or "").lower() != C.city_part(site["live"], site["city"]):
        return _moved(site, lang)
    return anvil.server.HttpResponse(200, page_html(site["live"], site["slug"], app, api, lang, site["city"]),
                                     headers={"Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60"})


if ROUTE is not None:
    ROUTE("/:city/:slug")(hosted_page)


@anvil.server.http_endpoint("/s/:slug")
def hosted(slug, **kw):
    """The old address (<app>/_/api/s/<slug>): sends visitors and search engines on to <domain>/<city>/<slug>."""
    app, api = _origins()
    site = _live_site(slug)
    if site is None:
        return not_found(app)
    return _moved(site, _lang(kw))


def count(site, event, persona=None):
    today = C.now().date()
    row = app_tables.site_stats.get(site=site, day=today)
    if row is None:
        row = app_tables.site_stats.add_row(site=site, day=today, views=0, personas={}, is_demo=bool(site["is_demo"]))
    if event == "view":
        row["views"] = int(row["views"] or 0) + 1
        site["views"] = int(site["views"] or 0) + 1
    elif event == "p" and persona and re.match(r"^[a-z]{2,20}$", persona):
        p = dict(row["personas"] or {})
        if len(p) < 40 or persona in p:
            p[persona] = int(p.get(persona, 0)) + 1
            row["personas"] = p


@anvil.server.http_endpoint("/hit")
def hit(s=None, e=None, p=None, **kw):
    site = app_tables.sites.get(slug=str(s)[:60]) if s else None
    if site is not None and site["status"] == "published" and e in ("view", "p"):
        try:
            count(site, e, p)
        except Exception as err:
            print("hit failed: %r" % err)
    return anvil.server.HttpResponse(200, anvil.BlobMedia("image/gif", PIXEL, name="p.gif"),
                                     headers={"Cache-Control": "no-store", "Content-Type": "image/gif", "Access-Control-Allow-Origin": "*"})


# ----------------------------------------------------------------------------------------------- the sitemap
def sitemap_rows():
    """One <url> per published hotel site and language (the invented demo hotels are left out), newest first."""
    rows = []
    for s in app_tables.sites.search(status="published"):
        live = s["live"]
        if not live or s["is_demo"]:
            continue
        base = C.site_url(live, s["slug"], s["city"])
        if not base:
            continue
        day = s["published_at"]
        lastmod = ("<lastmod>%s</lastmod>" % day.date().isoformat()) if day is not None else ""
        for c in site_langs(live):
            rows.append("<url><loc>%s</loc>%s<priority>0.7</priority></url>" % (html.escape(base if c == "en" else base + "?lang=" + c), lastmod))
        if len(rows) >= 5000:
            break
    return rows


def _with_hotels(base):
    """seo_routes.py is the shared SEO kit (same file in every app, rewritten by APP_MAKER/seo): instead of editing it,
    its sitemap builder is wrapped here so /sitemap.xml also lists the hotel sites."""
    def sitemap_xml(o):
        xml = base(o)
        try:
            rows = sitemap_rows()
        except Exception as err:
            print("sitemap: hotel sites left out: %r" % err)
            rows = []
        return xml.replace("</urlset>", "\n".join(rows) + "\n</urlset>", 1) if rows else xml
    return sitemap_xml


try:
    from . import seo_routes
    if not getattr(seo_routes, "SITEMAP_WITH_HOTELS", False):
        seo_routes.sitemap_xml = _with_hotels(seo_routes.sitemap_xml)
        setattr(seo_routes, "SITEMAP_WITH_HOTELS", True)
except Exception as err:
    print("sitemap: the SEO kit isn't loaded: %r" % err)
