"""App Store-afbeeldingen van BingrTrack: getrouwe nabouw (GEEN simulatoropnames).
De webapp (web/) draait lokaal met een nagebootste backend en voorbeeldgegevens (zoals test/web_smoke.py) in headless Chromium
op het native schermformaat. Een nagebootste schil (statusbalk, tabbalk, profielknop) komt eroverheen; daarna komt het scherm
in een iPhone/iPad-mockup op Bingr-rood met een korte kop. Gebruik: python3 AppStore/generator/render.py [uitvoermap]
Alleen Playwright, Pillow en Chromium nodig; geen netwerk. Titels en kaarten zijn verzonnen (gradienten), geen posters van derden."""
import os, sys, json, io, struct, zlib, functools, http.server, threading, colorsys
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
WEB = os.path.join(ROOT, "web")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "AppStore", "screenshots")
RED = (229, 9, 20)
FONT_B = "/usr/share/fonts/opentype/inter/Inter-Bold.otf"
FONT_M = "/usr/share/fonts/opentype/inter/Inter-Medium.otf"

# (map, canvas px, scherm in css-px, schaal)
DEVICES = {
    "iphone-6.3": ((1206, 2622), (402, 874), 3),
    "iphone-6.1": ((1179, 2556), (393, 852), 3),
    "ipad-13": ((2064, 2752), (1032, 1376), 2),
}
LANGS = {"nl-NL": ("nl", "nl-NL"), "en-US": ("en", "en-US")}
SCREENS = ["onboarding", "vandaag", "agenda", "ontdekken", "lijsten", "beoordelingen"]
HEAD = {
    "nl-NL": {"onboarding": "Welkom bij BingrTrack", "vandaag": "Alles wat je volgt, vandaag", "agenda": "Zie wat er deze week uitkomt",
              "ontdekken": "Ontdek nieuwe series en films", "lijsten": "Je kijklijst en eigen lijsten", "beoordelingen": "Beoordelingen op één plek"},
    "en-US": {"onboarding": "Welcome to BingrTrack", "vandaag": "Everything you follow, today", "agenda": "See what airs this week",
              "ontdekken": "Discover new shows and films", "lists": "", "lijsten": "Your watchlist and own lists", "beoordelingen": "Ratings in one place"},
}
FILES = {"onboarding": "01_welkom", "vandaag": "02_vandaag", "agenda": "03_agenda", "ontdekken": "04_ontdekken", "lijsten": "05_lijsten", "beoordelingen": "06_beoordelingen"}

def art(seed, w=300, h=450):
    """Zelfgetekende gradientkaart als nagebootste poster/still (kleur per titel)."""
    hue = (sum(map(ord, seed)) * 37 % 360) / 360
    c1 = tuple(int(x * 255) for x in colorsys.hsv_to_rgb(hue, .62, .55)); c2 = tuple(int(x * 255) for x in colorsys.hsv_to_rgb((hue + .12) % 1, .7, .18))
    im = Image.new("RGB", (w, h)); px = im.load()
    for y in range(h):
        for x in range(w):
            t = (x / w * .4 + y / h * .6)
            px[x, y] = tuple(int(c1[i] * (1 - t) + c2[i] * t) for i in range(3))
    b = io.BytesIO(); im.save(b, "PNG"); return b.getvalue()

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

UID = "11111111-2222-3333-4444-555555555555"
HDR = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
CFG = "window.TRACK_CONFIG={traktClientId:'%s',supabaseUrl:'https://x.supabase.co',supabaseKey:'sb_publishable_x',siteUrl:'https://track.bingr.online/',version:'1.0.0',build:'13'};"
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

def native_args(lang, active, onboarding):
    import importlib.util
    return None

def capture(b, base, kind, lang, locale, css_size, scale):
    w, h = css_size
    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=scale, locale=locale, has_touch=True, is_mobile=False, bypass_csp=True)
    pg = ctx.new_page()
    live = kind in ("beoordelingen", "onboarding")
    def other(r):
        u = r.request.url
        if u.endswith("/config.js"): return r.fulfill(status=200, content_type="application/javascript", body=CFG % ("testclient" if live else ""))
        if "image.tmdb.org" in u: return r.fulfill(status=200, content_type="image/png", body=art(u.split("/")[-1], 300, 450 if "/w342/" in u else 169))
        if "/functions/v1/title-meta" in u:
            if r.request.method == "OPTIONS": return r.fulfill(status=204, headers=HDR)
            q = u.split("q=")[-1].split("&")[0]
            return r.fulfill(status=200, headers=HDR, content_type="application/json", body=json.dumps({"poster": "/" + q + "_p.jpg", "backdrop": "/" + q + "_b.jpg", "overview": {"nl": "Een voorbeeldtitel.", "en": "An example title."}}))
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
    if onb: pg.add_init_script("localStorage.removeItem('track.onboarded');")
    elif live: pg.add_init_script(SEED + LIVE_TOKEN)
    else: pg.add_init_script("window.TRACK_TEST_DEMO = true;" + SEED)
    pg.goto(f"{base}?shell=ios&lang={lang}" + ("" if onb else "#" + ("ontdekken" if live else kind)))
    tabs = None
    if onb:
        pg.wait_for_selector(".onb-page.p1 .onb-btn.primary", timeout=8000); pg.wait_for_timeout(900)
    else:
        pg.wait_for_selector(".page .top", timeout=8000); pg.wait_for_timeout(1500)
    if kind == "beoordelingen":
        pg.locator("#sec-trending .card-art").first.click(); pg.wait_for_selector(".sheet .rt-score, .sheet .rt .rt-row", timeout=6000); pg.wait_for_timeout(600)
        pg.evaluate("(()=>{const rt=document.querySelector('.sheet .rt');let e=rt;while(e&&e.scrollHeight<=e.clientHeight+2)e=e.parentElement;if(e)e.scrollTop=Math.max(0,rt.getBoundingClientRect().top-e.getBoundingClientRect().top+e.scrollTop-OFFSET)})()".replace("OFFSET", os.environ.get("RT_OFF", "95"))); pg.wait_for_timeout(500)
    if kind == "lijsten": pg.wait_for_timeout(500)
    tabnames = pg.evaluate("(l)=>{const T=window.TrackI18n?.tables?.[l];return T?[T.today,T.agenda,T.discover,T.lists,T.settings]:null}", lang)
    if not tabnames:
        tabnames = {"nl": ["Vandaag", "Agenda", "Ontdekken", "Lijsten", "Instellingen"], "en": ["Today", "Calendar", "Discover", "Lists", "Settings"]}[lang]
    ids = ["vandaag", "agenda", "ontdekken", "lijsten", "instellingen"]
    active = "ontdekken" if kind == "beoordelingen" else kind
    ipad = w > 700
    if not onb: pg.evaluate("(a)=>window.BingrTrack&&BingrTrack.setInsets&&BingrTrack.setInsets(a)", {"top": 34 if ipad else 59, "bottom": 20 if ipad else 34, "tabbar": 110})
    pg.evaluate(NATIVE_JS, {"tabs": list(zip(ids, tabnames)), "active": active, "tabbar": not onb, "profile": not onb and kind != "beoordelingen", "w": w})
    pg.wait_for_timeout(200)
    png = pg.screenshot(type="png")
    ctx.close()
    return Image.open(io.BytesIO(png)).convert("RGB")

def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, im.size[0] - 1, im.size[1] - 1), r, fill=255)
    out = im.convert("RGBA"); out.putalpha(m); return out

def compose(screen, size, headline, ipad):
    W, H = size
    bg = Image.new("RGB", size, RED); px = ImageDraw.Draw(bg)
    # zachte verloop: iets donkerder naar onderen
    for y in range(H):
        f = y / H * .28
        px.line([(0, y), (W, y)], fill=tuple(int(c * (1 - f)) for c in RED))
    # kop
    fs = int(W * (0.066 if ipad else 0.078))
    font = ImageFont.truetype(FONT_B, fs)
    maxw = int(W * .84); words = headline.split(); lines = []; cur = ""
    for wd in words:
        t = (cur + " " + wd).strip()
        if px.textlength(t, font=font) <= maxw: cur = t
        else: lines.append(cur); cur = wd
    lines.append(cur)
    top = int(H * .045); lh = int(fs * 1.16); y = top
    for ln in lines:
        px.text(((W - px.textlength(ln, font=font)) / 2, y), ln, font=font, fill="white"); y += lh
    # apparaat
    dev_top = y + int(H * .03); dev_h = H - dev_top - int(H * .035)
    bz_f = 0.030 if not ipad else 0.026
    sw0, sh0 = screen.size
    # schermhoogte = dev_h - 2*bz, bz = bz_f*dev_w ; breedte volgt uit de verhouding
    ratio = sw0 / sh0
    dev_w = int((dev_h) * ratio / (1 + 2 * bz_f * ratio) * 1.0 + 0)  # benadering, daarna exact
    bz = int(dev_w * bz_f); sh = dev_h - 2 * bz; sw = int(sh * ratio); dev_w = sw + 2 * bz
    if dev_w > W * .9:
        dev_w = int(W * .9); bz = int(dev_w * bz_f); sw = dev_w - 2 * bz; sh = int(sw / ratio); dev_h = sh + 2 * bz
    x0 = (W - dev_w) // 2; y0 = dev_top
    rad = int(dev_w * (0.115 if not ipad else 0.045)); srad = rad - bz
    body = Image.new("RGBA", (dev_w, dev_h), (0, 0, 0, 0)); d = ImageDraw.Draw(body)
    d.rounded_rectangle((0, 0, dev_w - 1, dev_h - 1), rad, fill=(28, 28, 30, 255), outline=(70, 70, 74, 255), width=max(2, bz // 8))
    d.rounded_rectangle((bz // 3, bz // 3, dev_w - 1 - bz // 3, dev_h - 1 - bz // 3), rad - bz // 3, outline=(8, 8, 9, 255), width=max(2, bz // 4))
    # schaduw
    sh_l = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(sh_l).rounded_rectangle((x0, y0 + 24, x0 + dev_w, y0 + dev_h + 24), rad, fill=(0, 0, 0, 90))
    from PIL import ImageFilter
    base = bg.convert("RGBA"); base.alpha_composite(sh_l.filter(ImageFilter.GaussianBlur(28)))
    base.alpha_composite(body, (x0, y0))
    scr = rounded(screen.resize((sw, sh), Image.LANCZOS), srad); base.alpha_composite(scr, (x0 + bz, y0 + bz))
    if not ipad:  # Dynamic Island
        iw, ih = int(sw * .30), int(sw * .088); ImageDraw.Draw(base).rounded_rectangle((x0 + bz + (sw - iw) // 2, y0 + bz + int(sw * .03), x0 + bz + (sw + iw) // 2, y0 + bz + int(sw * .03) + ih), ih // 2, fill=(0, 0, 0, 255))
    else:  # kleine cameradot
        r = int(sw * .004); cx = x0 + dev_w // 2; cy = y0 + bz // 2
        ImageDraw.Draw(base).ellipse((cx - r * 2, cy - r * 2, cx + r * 2, cy + r * 2), fill=(10, 10, 12, 255))
    # zijknoppen
    ImageDraw.Draw(base).rounded_rectangle((x0 + dev_w - 1, y0 + int(dev_h * .22), x0 + dev_w + max(4, bz // 5), y0 + int(dev_h * .32)), 3, fill=(60, 60, 64, 255))
    return base.convert("RGB")

def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=WEB))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}/"
    only_dev = os.environ.get("ONLY_DEV"); only_lang = os.environ.get("ONLY_LANG")
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None, args=["--no-sandbox"])
        for loc, (lang, locale) in LANGS.items():
            if only_lang and loc != only_lang: continue
            for dev, (size, css, scale) in DEVICES.items():
                if only_dev and dev != only_dev: continue
                d = os.path.join(OUT, loc, dev); os.makedirs(d, exist_ok=True)
                for kind in SCREENS:
                    scr = capture(b, base, kind, lang, locale, css, scale)
                    img = compose(scr, size, HEAD[loc][kind], dev.startswith("ipad"))
                    assert img.size == size and img.mode == "RGB"
                    img.save(os.path.join(d, f"{FILES[kind]}_{size[0]}x{size[1]}.png"), "PNG", optimize=True)
                    print("ok", loc, dev, kind, flush=True)
        b.close()

if __name__ == "__main__":
    main()
