"""App Store-afbeeldingen van BingrTrack: getrouwe nabouw (GEEN simulatoropnames), in de stijl van de Bingr-screenshots.
De webapp (web/) draait lokaal met een nagebootste backend en voorbeeldgegevens (zoals test/web_smoke.py) in headless Chromium
op het native schermformaat; een nagebootste schil (statusbalk, tabbalk, profielknop) komt eroverheen. Daarna komt het scherm in
dezelfde mockup, kop, rode streep en sfeerlicht als de Bingr-pakketten (zwarte achtergrond, Inter Display 900).
Covers: de rechtenvrije demo-covers van Bingr (LRvdLinden/bingr-website, assets/img/covers/{nl,en}: verzonnen titels, geen posters
van derden); de titels in de voorbeeldgegevens worden bij het renderen aangepast aan de cover (kopie van web/, de app zelf blijft
ongewijzigd). Gebruik: COVERS=<map met nl/ en en/> python3 AppStore/generator/render.py [uitvoermap]
Alleen Playwright, Pillow en Chromium nodig; geen netwerk."""
import os, sys, json, io, shutil, tempfile, functools, http.server, threading, base64
from PIL import Image
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
WEB = os.path.join(ROOT, "web")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "AppStore", "screenshots")
COVERS = os.environ.get("COVERS", "/home/claude/bingr-website/assets/img/covers")

# apparaat: (canvas px, schermgrootte in css-px, schaal van de opname); iPhone 6.1 gebruikt dezelfde opname als 6.3
DEVICES = {
    "iphone-6.3": ((1206, 2622), "iphone"),
    "iphone-6.1": ((1179, 2556), "iphone"),
    "ipad-13": ((2064, 2752), "ipad"),
}
CAP = {"iphone": ((402, 874), 3), "ipad": ((1032, 1376), 2)}
LANGS = {"nl-NL": ("nl", "nl-NL"), "en-US": ("en", "en-US")}
SCREENS = ["onboarding", "vandaag", "agenda", "ontdekken", "lijsten", "beoordelingen"]
FILES = {"onboarding": "01_welkom", "vandaag": "02_vandaag", "agenda": "03_agenda", "ontdekken": "04_ontdekken", "lijsten": "05_lijsten", "beoordelingen": "06_beoordelingen"}
COPY = {
    "onboarding": {"nl": ["Welkom bij\nBingrTrack", "Jouw companion bij Bingr"], "en": ["Welcome to\nBingrTrack", "Your companion to Bingr"]},
    "vandaag": {"nl": ["Alles wat je volgt,\nvandaag", "Verder kijken en wat nieuw is"], "en": ["Everything you\nfollow, today", "Continue watching and what’s new"]},
    "agenda": {"nl": ["Zie wat er deze\nweek uitkomt", "Een weekstrip met afleveringen"], "en": ["See what airs\nthis week", "A week strip with episodes"]},
    "ontdekken": {"nl": ["Ontdek nieuwe\nseries en films", "Trending, uitgaven en verwacht"], "en": ["Discover new\nshows and films", "Trending, releases and anticipated"]},
    "lijsten": {"nl": ["Je kijklijst en\neigen lijsten", "Geschiedenis, bibliotheek en gedeeld"], "en": ["Your watchlist\nand own lists", "History, library and shared"]},
    "beoordelingen": {"nl": ["Beoordelingen\nop één plek", "Per titel, seizoen en aflevering"], "en": ["Ratings in\none place", "Per title, season and episode"]},
}
GLOW = {"onboarding": "noordlicht", "vandaag": "wolfsuur", "agenda": "kustlijn", "ontdekken": "glas", "lijsten": "haven", "beoordelingen": "noordlicht"}

# demo-titel van de app (NL) -> cover; (titel op de cover NL, titel op de cover EN)
TITLES = {
    "De Wachters": ("wolfsuur", "Wolfsuur", "Wolfshade"), "Noordlicht": ("noordlicht", "Noordlicht", "Northlight"), "Zoutmeer": ("kustlijn", "kustlijn", "Coastline"),
    "Het Veerhuis": ("erfenis", "De Erfenis", "Hollow Manor"), "Late Gasten": ("stillestad", "Stille Stad", "Quiet Quarter"), "Glasbloem": ("glas", "Glazen Rijk", "Glass Kingdom"),
    "Stille Haven": ("haven", "De Laatste Haven", "The Last Harbor"), "De Kapitein": ("ekster", "Codenaam Ekster", "Codename Magpie"), "Zeven Dagen": ("archief", "Het Archief", "Archive Nine"),
    "Oostenwind": ("diepzee", "Diepzee", "Deepwater Drift"), "De Vuurtoren": ("vuurlinie", "Vuurlinie", "Fire Line"), "Wintertuin": ("piraten", "Ruimtepiraten", "Space Pirates"),
    "Nachtrit": ("nachtrit", "Nachtrit", "Last Fare"), "Rode Dageraad": ("polder", "Polder Noir", "Polder Noir"), "Pier 9": ("stationzero", "Station Zero", "Station Zero"),
}
EN_TEXT = {"Aan de rand": "On the Edge", "Eb": "Ebb", "Terug": "Return", "De gast": "The Guest", "De sluis": "The Lock", "Laagwater": "Low Tide", "Het signaal": "The Signal",
           "De overtocht": "The Crossing", "Middernacht": "Midnight", "IJsgang": "Ice Drift", "Scherven": "Shards", "Rugwind": "Tailwind", "Vloed": "Flood", "Open deur": "Open Door",
           "Slot": "Closing", "Het eiland": "The Island", "Spiegel": "Mirror", "Weekendseries": "Weekend shows", "Beste Nederlandse series": "Best Dutch shows",
           "Films voor een regenachtige zondag": "Films for a rainy Sunday", "Samen kijken": "Watching together", "seriefan": "showfan", "filmavond": "movienight"}

# Echte TMDB-covers (build 17, op verzoek van Léon): REAL=<map met movies/<id>.jpg en tv/<id>.jpg van tools/fetch_tmdb_covers.py (bingr-website)>.
# Dan krijgt elke demo-titel een echte poster en de echte titel erbij (alleen en-US wordt zo gerenderd).
REAL = os.environ.get("REAL")
REAL_MAP = {  # demo-titel: (covernaam, echte titel, soort, TMDB-id)
    "De Wachters": ("wolfsuur", "Blade Runner 2099", "tv", 171802), "Noordlicht": ("noordlicht", "The Devil's Hour", "tv", 157061),
    "Zoutmeer": ("kustlijn", "Trinity", "tv", 294607), "Het Veerhuis": ("erfenis", "Pride and Prejudice", "tv", 288672),
    "Late Gasten": ("stillestad", "Dexter: Resurrection", "tv", 259909), "Glasbloem": ("glas", "The Body", "tv", 291507),
    "Stille Haven": ("haven", "Fool Night", "tv", 326247), "Oostenwind": ("diepzee", "12 12 12", "tv", 254630),
    "De Vuurtoren": ("vuurlinie", "Percy Jackson and the Olympians", "tv", 103540), "Wintertuin": ("piraten", "The Rings of Power", "tv", 84773),
    "De Kapitein": ("ekster", "Dune: Part Three", "movies", 1170608), "Zeven Dagen": ("archief", "The Odyssey", "movies", 1368337),
    "Nachtrit": ("nachtrit", "Spider-Man: Brand New Day", "movies", 969681), "Rode Dageraad": ("polder", "Avengers: Doomsday", "movies", 1003596),
    "Pier 9": ("stationzero", "Hunger Games: Sunrise", "movies", 1300968),
}
if REAL:
    TITLES = {k: (v[0], v[1], v[1]) for k, v in REAL_MAP.items()}
    REAL_PATH = {v[0]: os.path.join(REAL, v[2], "%d.jpg" % v[3]) for v in REAL_MAP.values()}

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def prepare(tmp, lang):
    """Kopie van web/ met demo-titels die bij de covers passen, plus de covers (en 16:9-uitsneden) onder __cover/."""
    d = os.path.join(tmp, "web-" + lang)
    shutil.copytree(WEB, d)
    js = open(os.path.join(d, "data.js"), encoding="utf-8").read()
    for old, (key, nl, en) in TITLES.items(): js = js.replace('"%s"' % old, '"%s"' % (nl if lang == "nl" else en))
    if lang == "en":
        for old, new in EN_TEXT.items(): js = js.replace('"%s"' % old, '"%s"' % new)
    open(os.path.join(d, "data.js"), "w", encoding="utf-8").write(js)
    os.makedirs(os.path.join(d, "__cover"))
    for key in {v[0] for v in TITLES.values()}:
        im = Image.open(REAL_PATH[key] if REAL else os.path.join(COVERS, lang, key + ".webp")).convert("RGB")
        im.save(os.path.join(d, "__cover", key + ".jpg"), quality=92)
        w, h = im.size; ch = int(w * 9 / 16); y0 = int((h - ch) * .45)
        im.crop((0, y0, w, y0 + ch)).resize((780, int(780 * 9 / 16))).save(os.path.join(d, "__cover", key + "_b.jpg"), quality=90)
    return d

COVER_JS = """
(() => { const MAP = %s;
  const apply = () => document.querySelectorAll('.art:not([data-cv]), .onb-cover:not([data-cv])').forEach(el => {
    const t = el.querySelector(':scope > .t'); const k = t && MAP[t.textContent.trim()]; if (!k) return;
    el.dataset.cv = '1'; el.style.backgroundImage = "url('/__cover/" + k + ".jpg')"; el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; t.style.visibility = 'hidden'; });
  new MutationObserver(apply).observe(document, {childList: true, subtree: true}); document.addEventListener('DOMContentLoaded', apply); setInterval(apply, 150); })();
"""

UID = "11111111-2222-3333-4444-555555555555"
HDR = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
CFG = "window.TRACK_CONFIG={traktClientId:'%s',supabaseUrl:'https://x.supabase.co',supabaseKey:'sb_publishable_x',siteUrl:'https://track.bingr.online/',version:'1.0.0',build:'17'};"
SEED = ("localStorage.setItem('track.onboarded','1'); localStorage.setItem('track.bingr.session', JSON.stringify({access_token:'a',refresh_token:'r',user:{id:'%s',email:'demo@example.invalid'}})); localStorage.setItem('track.bingr.profile','p1');" % UID)
LIVE_TOKEN = "localStorage.setItem('track.v2.%s.p1.session', JSON.stringify({access_token:'AT',refresh_token:'RT',expiresAt:Date.now()+86400000,clientID:'testclient'}));" % UID

def supa(route):
    r = route.request
    if r.method == "OPTIONS": return route.fulfill(status=204, headers=HDR)
    body = json.loads(r.post_data or "{}") if r.post_data else {}
    out = {}
    if r.url.endswith("/functions/v1/device-auth"):
        act = body.get("action")
        if act == "get_profiles": out = {"profiles": [{"id": "p1", "name": "Demo", "isMain": True}]}
        elif act == "get_state": out = {"sections": {}}
    route.fulfill(status=200, headers=HDR, content_type="application/json", body=json.dumps(out))

# nagebouwde Trakt-antwoorden (fictieve titels) voor het beoordelingenscherm
def show(n, i, y=2024): return {"title": n, "year": y, "ids": {"trakt": i, "tmdb": i + 100}, "network": "", "runtime": 50}
RATINGS = json.load(open(os.path.join(ROOT, "test", "ratings_nocturne.json")))
API = {
    "/sync/last_activities": {}, "/sync/watched/movies": [], "/sync/ratings": [], "/sync/watched/shows": [], "/sync/playback/episodes": [],
    "/sync/watchlist": [], "/sync/history": [], "/users/hidden/dropped": [], "/users/hidden/progress_watched": [],
    "/shows/5/ratings": RATINGS, "/shows/5/seasons": [{"number": 1, "rating": 8.2, "votes": 500, "episode_count": 8}, {"number": 2, "rating": 8.6, "votes": 300, "episode_count": 8}],
    "/users/me/stats": {}, "/users/me/lists": [], "/shows/trending": [{"watchers": 9, "show": show("Noordlicht", 5)}, {"watchers": 8, "show": show("Zoutmeer", 6)}, {"watchers": 7, "show": show("De Wachters", 7)}],
}

NATIVE_JS = r"""(args) => {
  const {tabs, active, tabbar, profile, w} = args;
  const css = `
  .nat{position:fixed;z-index:99999;pointer-events:none;font-family:-apple-system,"SF Pro Text",Inter,system-ui,sans-serif;color:#fff}
  .nat.sb{top:0;left:0;right:0;height:54px;display:flex;justify-content:space-between;align-items:center;padding:6px 34px 0 40px;font-weight:600;font-size:17px}
  .nat.sb .r{display:flex;gap:6px;align-items:center}
  .nat.tb{left:50%;transform:translateX(-50%);bottom:22px;width:min(calc(100% - 32px),600px);height:70px;border-radius:35px;padding:6px;display:flex;
    background:rgba(58,58,64,.62);border:1px solid rgba(255,255,255,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 14px 34px rgba(0,0,0,.55);backdrop-filter:blur(26px)}
  .nat.tb div{flex:1;border-radius:29px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:10px;font-weight:600;color:#d8d8dc}
  .nat.tb div.on{background:rgba(255,255,255,.16);color:#ff2a35;font-weight:700}
  .nat.tb svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .nat.pf{top:calc(54px + 2px);right:20px;height:34px;display:flex;align-items:center;gap:5px}
  .nat.pf i{width:30px;height:30px;border-radius:15px;background:linear-gradient(135deg,#e50914,#7a0008);display:flex;align-items:center;justify-content:center}
  .nat.pf i svg{width:16px;height:16px;fill:#fff}
  .nat.pf s{width:10px;height:10px;border-right:2px solid #bbb;border-bottom:2px solid #bbb;transform:rotate(45deg) translate(-2px,-2px);display:block}
  .note.demo{display:none!important}
  `;
  const st = document.createElement("style"); st.textContent = css; document.head.append(st);
  const IC = {
    vandaag: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    agenda: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    ontdekken: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    lijsten: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    instellingen: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'};
  const mk = (cls, html) => { const d = document.createElement("div"); d.className = "nat " + cls; d.innerHTML = html; document.body.append(d); return d; };
  mk("sb", '<span>9:41</span><span class="r"><svg width="19" height="12" viewBox="0 0 19 12" fill="#fff"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="#fff" opacity=".5"/><rect x="2" y="2" width="20" height="9" rx="2.2" fill="#fff"/><rect x="25" y="4.5" width="1.6" height="4" rx=".8" fill="#fff" opacity=".5"/></svg></span>');
  if (profile) mk("pf", '<i><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4.2"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z"/></svg></i><s></s>');
  if (tabbar) mk("tb", tabs.map(([id, label]) => `<div class="${id === active ? "on" : ""}"><svg viewBox="0 0 24 24">${IC[id]}</svg><span>${label}</span></div>`).join(""));
}
"""


def capture(b, base, kind, lang, locale, dev):
    (w, h), scale = CAP[dev]
    titles = {v[1 if lang == "nl" else 2]: v[0] for v in TITLES.values()}
    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=scale, locale=locale, has_touch=True, is_mobile=False, bypass_csp=True)
    pg = ctx.new_page()
    live = kind in ("beoordelingen", "onboarding")
    trend = [("Noordlicht", "Northlight"), ("Wolfsuur", "Wolfshade"), ("kustlijn", "Coastline")]
    if REAL: trend = [(REAL_MAP[n][1], REAL_MAP[n][1]) for n in ("Noordlicht", "De Wachters", "Zoutmeer")]
    API["/shows/trending"] = [{"watchers": 9 - i, "show": show(t[0 if lang == "nl" else 1], 5 + i)} for i, t in enumerate(trend)]
    def other(r):
        u = r.request.url
        if u.endswith("/config.js"): return r.fulfill(status=200, content_type="application/javascript", body=CFG % ("testclient" if live else ""))
        if "image.tmdb.org" in u:
            name = u.split("/")[-1]
            return r.fulfill(status=200, content_type="image/jpeg", body=open(os.path.join(prep[lang], "__cover", name), "rb").read())
        if "/functions/v1/title-meta" in u:
            if r.request.method == "OPTIONS": return r.fulfill(status=204, headers=HDR)
            from urllib.parse import unquote_plus
            q = unquote_plus(u.split("q=")[-1].split("&")[0]); k = titles.get(q, "noordlicht")
            return r.fulfill(status=200, headers=HDR, content_type="application/json", body=json.dumps({"poster": "/%s.jpg" % k, "backdrop": "/%s_b.jpg" % k, "overview": {"nl": "Een voorbeeldtitel.", "en": "An example title."}}))
        if "supabase.co" in u: return supa(r)
        if "api.trakt.tv" in u or "auth.trakt.tv" in u:
            if r.request.method == "OPTIONS": return r.fulfill(status=204, headers=HDR)
            path = u.split("trakt.tv")[1].split("?")[0]
            body = API.get(path)
            if body is None and path.startswith("/shows/trending"): body = API["/shows/trending"]
            if body is None and path.startswith("/calendars/"): body = []
            if body is None and "/seasons/" in path and path.endswith("/ratings"): body = {"rating": 8.2, "votes": 500, "distribution": {"10": 5}}
            return r.fulfill(status=200 if body is not None else 404, headers=HDR, content_type="application/json", body=json.dumps(body if body is not None else {}))
        return r.continue_() if u.startswith(base) else r.abort()
    pg.route("**/*", other)
    onb = kind == "onboarding"
    pg.add_init_script(COVER_JS % json.dumps(titles))
    if onb: pg.add_init_script("localStorage.removeItem('track.onboarded');")
    elif live: pg.add_init_script(SEED + LIVE_TOKEN)
    else: pg.add_init_script("window.TRACK_TEST_DEMO = true;" + SEED)
    pg.goto(f"{base}?shell=ios&lang={lang}" + ("" if onb else "#" + ("ontdekken" if live else kind)))
    if onb:
        pg.wait_for_selector(".onb-page.p1 .onb-btn.primary", timeout=8000); pg.wait_for_timeout(1500)
    else:
        pg.wait_for_selector(".page .top", timeout=8000); pg.wait_for_timeout(1500)
    if kind == "beoordelingen":
        pg.add_style_tag(content=".dhero{flex:none!important}")   # hoogte 170px zoals bedoeld (anders krimpt de hero in de scrollende sheet)
        pg.locator("#sec-trending .card-art").first.click(); pg.wait_for_selector(".sheet .rt-score, .sheet .rt .rt-row", timeout=6000); pg.wait_for_timeout(600)
        pg.evaluate("(l)=>{const h=document.querySelector('.sheet .rt h3');if(h){const s=document.createElement('span');s.className='onb-pill';s.style.marginLeft='10px';s.textContent=l=='nl'?'Voorbeeld':'Example';h.append(s)}}", lang)   # de cijfers zijn voorbeeldgegevens: duidelijk als voorbeeld gemarkeerd (zoals de onboarding)
        pg.evaluate("(()=>{const rt=document.querySelector('.sheet .rt');let e=rt;while(e&&e.scrollHeight<=e.clientHeight+2)e=e.parentElement;if(e)e.scrollTop=Math.max(0,rt.getBoundingClientRect().top-e.getBoundingClientRect().top+e.scrollTop-%s)})()" % os.environ.get("RT_OFF", "100000")); pg.wait_for_timeout(500)
    tabnames = pg.evaluate("(l)=>{const T=window.TrackI18n?.tables?.[l];return T?[T.today,T.agenda,T.discover,T.lists,T.settings]:null}", lang) or \
        {"nl": ["Vandaag", "Agenda", "Ontdekken", "Lijsten", "Instellingen"], "en": ["Today", "Calendar", "Discover", "Lists", "Settings"]}[lang]
    ids = ["vandaag", "agenda", "ontdekken", "lijsten", "instellingen"]
    ipad = dev == "ipad"
    if not onb: pg.evaluate("(a)=>window.BingrTrack&&BingrTrack.setInsets&&BingrTrack.setInsets(a)", {"top": 34 if ipad else 59, "bottom": 20 if ipad else 34, "tabbar": 110})
    pg.evaluate(NATIVE_JS, {"tabs": list(zip(ids, tabnames)), "active": "ontdekken" if kind == "beoordelingen" else kind, "tabbar": not onb, "profile": not onb and kind != "beoordelingen", "w": w})
    pg.wait_for_timeout(250)
    png = pg.screenshot(type="png")
    ctx.close()
    return png

# ---------- samenstelling in de stijl van Bingr (zelfde maten als Bingr/AppStore/generator/page.html) ----------
PAGE = """<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}html,body{background:#000;overflow:hidden}
body{color:#fff;font-family:Inter,-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
#canvas{position:relative;overflow:hidden;background:#000}.amb{position:absolute;pointer-events:none}
.head{position:absolute;left:0;right:0;text-align:center}
.head h1{font-family:'Inter Display','SF Pro Display',Inter,sans-serif;font-weight:900;letter-spacing:-.024em;word-spacing:.08em;line-height:1.0;white-space:pre;display:inline-block}
.head .bar{display:block;margin:0 auto;border-radius:99px;background:#E50914}.head p{font-weight:500;color:#c4c4c4;letter-spacing:-.005em}
</style></head><body><div id="canvas">%s</div><script>
document.body.style.zoom=%f;
document.querySelectorAll('.head h1').forEach(h=>{const max=+h.dataset.max;let fs=parseFloat(h.style.fontSize);while(h.getBoundingClientRect().width/%f>max&&fs>10){fs-=1;h.style.fontSize=fs+'px'}});
</script></body></html>"""

def head(copy, top, fs, bar_w, bar_h, gap, sub, maxw):
    return f'<div class="head" style="top:{top}px"><h1 style="font-size:{fs}px" data-max="{maxw}">{copy[0]}</h1><i class="bar" style="width:{bar_w}px;height:{bar_h}px;margin-top:{gap}px;margin-bottom:{gap * .9}px"></i><p style="font-size:{sub}px">{copy[1]}</p></div>'

def device_html(kind, x, y, dw, img):
    if kind == "iphone":
        pad, ring = dw * .023, dw * .006; sw = dw - 2 * (pad + ring); sh = 874 * sw / 402
        return (f'<div style="position:absolute;left:{x}px;top:{y}px;width:{dw}px;height:{sh + 2 * (pad + ring)}px;border-radius:{dw * .155}px;padding:{ring}px;background:linear-gradient(145deg,#5a5a60,#1c1c1f 30%,#3a3a3f 60%,#141416);box-shadow:0 {dw * .05}px {dw * .12}px #000c">'
                f'<div style="width:100%;height:100%;border-radius:{dw * .149}px;background:#050505;padding:{pad}px"><div style="position:relative;width:{sw}px;height:{sh}px;border-radius:{dw * .128}px;overflow:hidden;background:#000">'
                f'<img src="{img}" style="position:absolute;left:0;top:0;width:{sw}px;height:{sh}px"><div style="position:absolute;top:{11 * sw / 402}px;left:50%;width:{124 * sw / 402}px;height:{36 * sw / 402}px;margin-left:{-62 * sw / 402}px;border-radius:{20 * sw / 402}px;background:#000"></div></div></div></div>')
    pad, ring = dw * .028, dw * .004; sw = dw - 2 * (pad + ring); sh = 1376 * sw / 1032
    return (f'<div style="position:absolute;left:{x}px;top:{y}px;width:{dw}px;height:{sh + 2 * (pad + ring)}px;border-radius:{dw * .06}px;padding:{ring}px;background:linear-gradient(145deg,#606066,#1d1d20 30%,#3c3c41 60%,#141416);box-shadow:0 40px 120px #000d">'
            f'<div style="width:100%;height:100%;border-radius:{dw * .056}px;background:#050505;padding:{pad}px"><div style="position:relative;width:{sw}px;height:{sh}px;border-radius:{dw * .03}px;overflow:hidden;background:#000">'
            f'<img src="{img}" style="position:absolute;left:0;top:0;width:{sw}px;height:{sh}px"></div></div></div>')

def compose(tmp, raw_path, size, kind, shot, lang, lc):
    W, H = size; BASE = 1179 if kind == "iphone" else 2064; Z = W / BASE; BH = H / Z
    copy = COPY[shot][lang]; glow_img = "file://" + os.path.join(tmp, "web-" + lang, "__cover", GLOW[shot] + ".jpg")
    img = "file://" + raw_path
    if kind == "iphone":
        dw = 870; dx = (BASE - dw) / 2; dh = 874 * (dw * (1 - 2 * .029)) / 402 + dw * .058; dy = BH - dh - 66
        html = (f'<div class="amb" style="left:{dx - 330}px;top:{dy - 60}px;width:{dw + 660}px;height:{dh * .95}px;background:url(\'{glow_img}\') center/cover;filter:blur(170px) saturate(1.5);opacity:.75"></div>'
                f'<div class="amb" style="left:0;right:0;top:0;height:{dy + 200}px;background:linear-gradient(#000 35%,#0000)"></div>'
                + head(copy, dy * .2 + 36, 112, 116, 14, 38, 44, 1040) + device_html("iphone", dx, dy, dw, img))
    else:
        dw = 1520; dx = (BASE - dw) / 2; dh = 1376 * (dw * (1 - 2 * .032)) / 1032 + dw * .064; dy = BH - dh - 70
        html = (f'<div class="amb" style="left:{dx - 100}px;top:{dy + 120}px;width:{dw + 200}px;height:{dh * .75}px;background:url(\'{glow_img}\') center/cover;filter:blur(200px) saturate(1.5);opacity:.5"></div>'
                + head(copy, dy * .2 + 30, 128, 140, 16, 42, 52, 1840) + device_html("ipad", dx, dy, dw, img))
    html = html.replace("<div class=\"head\"", "<div class=\"head\"", 1)
    page = PAGE % (html, Z, Z)
    page = page.replace('<div id="canvas">', f'<div id="canvas" style="width:{BASE}px;height:{BH}px">')
    p = os.path.join(tmp, f"c_{kind}_{shot}_{lang}.html"); open(p, "w", encoding="utf-8").write(page)
    return p

def main():
    only_dev = os.environ.get("ONLY_DEV"); only_lang = os.environ.get("ONLY_LANG"); only_shot = os.environ.get("ONLY_SHOT")
    tmp = tempfile.mkdtemp(prefix="trackshots-")
    global prep
    prep = {l: prepare(tmp, l) for l in ("nl", "en")}
    srvs = {}
    for l, d in prep.items():
        s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=d)); threading.Thread(target=s.serve_forever, daemon=True).start(); srvs[l] = f"http://127.0.0.1:{s.server_address[1]}/"
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None, args=["--no-sandbox", "--allow-file-access-from-files"])
        raws = {}
        for loc, (lang, locale) in LANGS.items():
            if only_lang and loc != only_lang: continue
            for kind in ("iphone", "ipad"):
                for shot in SCREENS:
                    if only_shot and shot != only_shot: continue
                    rp = os.path.join(tmp, f"raw_{kind}_{shot}_{lang}.png")
                    open(rp, "wb").write(capture(b, srvs[lang], shot, lang, locale, kind)); raws[(kind, shot, lang)] = rp
            for dev, (size, kind) in DEVICES.items():
                if only_dev and dev != only_dev: continue
                d = os.path.join(OUT, loc, dev); os.makedirs(d, exist_ok=True)
                for shot in SCREENS:
                    if only_shot and shot != only_shot: continue
                    cp = compose(tmp, raws[(kind, shot, lang)], size, kind, shot, lang, loc)
                    pg = b.new_page(viewport={"width": size[0], "height": size[1]}, device_scale_factor=1)
                    pg.goto("file://" + cp); pg.wait_for_load_state("networkidle"); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(300)
                    path = os.path.join(d, f"{FILES[shot]}_{size[0]}x{size[1]}.png"); pg.screenshot(path=path); pg.close()
                    im = Image.open(path).convert("RGB"); assert im.size == size; im.save(path, "PNG", optimize=True)
                    print("ok", loc, dev, shot, flush=True)
        b.close()
    shutil.rmtree(tmp, ignore_errors=True)

if __name__ == "__main__":
    main()
