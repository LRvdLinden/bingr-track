"""Rooktest van de Track-webapp: 390 px en 1280 px, demo-gegevens, schil-modus en profielmenu. Gebruik: python3 test/web_smoke.py [map voor schermafbeeldingen]"""
import sys, os, functools, http.server, threading, json
from playwright.sync_api import sync_playwright

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web")
out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/track-shots"
os.makedirs(out, exist_ok=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=root))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_address[1]}/"
fails = []
def check(ok, msg):
    print(("ok   " if ok else "FOUT ") + msg)
    if not ok: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None, args=["--no-sandbox"])
    def page(w, h, url="", **kw):
        ctx = b.new_context(viewport={"width": w, "height": h}, locale="nl-NL", **kw)
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
        pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
        pg.goto(base + url); pg.wait_for_selector(".page .head"); pg.wait_for_timeout(500)
        return pg, errs
    # --- telefoon 390
    pg, errs = page(390, 844)
    pg.screenshot(path=f"{out}/m-vandaag.png")
    check(pg.locator(".hero-title").inner_text() == "De Wachters", "Vandaag toont Verder kijken (De Wachters)")
    check(pg.locator(".tabbar").is_visible() and not pg.locator(".side").is_visible(), "onderbalk zichtbaar, zijbalk verborgen < 900px")
    check(pg.locator(".tabbar a").count() == 5, "vijf tabs")
    btn = pg.locator(".profile-btn").bounding_box()
    check(btn["height"] == 34, f"profielknop 34px hoog ({btn['height']})")
    check(pg.locator(".profile-btn").get_attribute("aria-label") == "Profielmenu", "aria-label Profielmenu")
    av = pg.locator(".profile-btn .avatar").bounding_box()
    check(av["width"] == 30 and av["height"] == 30, "avatar 30px")
    check(pg.locator(".profile-btn").evaluate("e=>getComputedStyle(e).backgroundColor") == "rgba(0, 0, 0, 0)", "profielknop zonder capsule")
    check(pg.locator(".shelf-row .pcard").count() >= 3, "Vandaag uit heeft kaarten")
    pg.click(".profile-btn"); pg.wait_for_selector(".menu")
    pg.screenshot(path=f"{out}/m-menu.png")
    labels = [x.strip() for x in pg.locator(".menu .m-item").all_inner_texts()]
    for want in ["Instellingen", "Account", "Support", "Inloggen bij Bingr"]:
        check(want in labels, f"menu bevat {want}")
    pg.keyboard.press("Escape")
    for tab, name in [("agenda", "agenda"), ("ontdekken", "ontdekken"), ("lijsten", "lijsten"), ("instellingen", "instellingen")]:
        pg.click(f'.tabbar a[data-tab="{tab}"]'); pg.wait_for_timeout(700)
        pg.screenshot(path=f"{out}/m-{name}.png")
        check(pg.locator(f'.tabbar a[data-tab="{tab}"]').get_attribute("aria-current") == "page", f"tab {tab} actief")
    check("Meer apps van de ontwikkelaar" in pg.content() and pg.locator('a.moreapps').get_attribute("href") == "https://lrvdlinden.app", "Meer-apps-kaart naar lrvdlinden.app")
    check("Profiel" not in pg.locator(".tabbar").inner_text(), "geen tab Profiel")
    pg.click('.set-row:has-text("Trakt")'); pg.wait_for_selector(".sheet"); pg.screenshot(path=f"{out}/m-trakt.png")
    check("TRACK_TRAKT_CLIENT_ID" in pg.locator(".sheet").inner_text(), "Trakt-instructie zonder client-ID")
    pg.keyboard.press("Escape")
    # agenda: dag kiezen en afleveringen aanvinken
    pg.click('.tabbar a[data-tab="agenda"]'); pg.wait_for_timeout(500)
    check(pg.locator(".day").count() == 7, "weekstrip heeft 7 dagen")
    n = pg.locator(".row").count(); check(n >= 4, f"agenda toont afleveringen ({n})")
    pg.locator(".day").nth(1).click(); pg.wait_for_timeout(300); pg.screenshot(path=f"{out}/m-agenda-morgen.png")
    # titel openen
    pg.click('.tabbar a[data-tab="ontdekken"]'); pg.wait_for_timeout(500)
    pg.locator(".grid .pcard").first.click(); pg.wait_for_selector(".sheet .actions"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{out}/m-detail.png"); pg.keyboard.press("Escape")
    check(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "geen horizontale scroll op 390px")
    check(not errs, "geen scriptfouten: " + "; ".join(errs[:3]))
    # Engels
    pg.click('.tabbar a[data-tab="instellingen"]'); pg.click('.set-row:has-text("Taal")'); pg.click('.set-row:has-text("Taal")'); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{out}/m-instellingen-en.png")
    check(pg.locator(".tabbar").inner_text().split()[0] == "Today", "Engels: Today")
    # --- desktop 1280
    pg, errs = page(1280, 844)
    pg.screenshot(path=f"{out}/d-vandaag.png")
    check(pg.locator(".side").is_visible() and not pg.locator(".tabbar").is_visible(), "zijbalk zichtbaar, onderbalk verborgen >= 900px")
    sb = pg.locator(".side").bounding_box(); check(sb["width"] == 240, f"zijbalk 240px ({sb['width']})")
    check("Bingr" in pg.locator(".side .brand").inner_text() and "Track" in pg.locator(".side .brand").inner_text(), "logo Bingr Track")
    for tab in ["agenda", "ontdekken", "lijsten", "instellingen"]:
        pg.click(f'.side a[data-tab="{tab}"]'); pg.wait_for_timeout(600); pg.screenshot(path=f"{out}/d-{tab}.png")
    pg.click('.side a[data-tab="lijsten"]')
    for seg in ["Geschiedenis", "Beoordelingen", "Statistieken", "Mijn lijsten"]:
        pg.click(f'.chip:has-text("{seg}")'); pg.wait_for_timeout(500); pg.screenshot(path=f"{out}/d-lijsten-{seg.split()[0].lower()}.png")
    check(not errs, "geen scriptfouten (desktop): " + "; ".join(errs[:3]))
    # --- schil-modus (met nagebootste brug van de iOS- of Android-schil)
    STUB = """
      window.__msgs = [];
      const post = m => window.__msgs.push(typeof m === 'string' ? JSON.parse(m) : m);
      const answer = q => { let v = null;
        if (q.action === 'config') v = {url:'https://x.supabase.co', key:'sb_publishable_x', trakt:'', faceID:false, faceIDEnabled:false};
        else if (q.action === 'request') v = {status:200, data:{}};
        else if (q.action === 'readTraktSession') v = null; else v = true;
        setTimeout(() => window.reply(q.id, {value:v}), 0); };
      if (%s === 'ios') window.webkit = {messageHandlers:{bingr:{postMessage:post}, track:{postMessage:answer}}};
      else { window.BingrAndroid = {postMessage:post}; window.TrackNative = {send:m => answer(JSON.parse(m))}; }
    """
    for sh in ["ios", "android"]:
        ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="nl-NL")
        pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
        pg.add_init_script(STUB % json.dumps(sh))
        pg.goto(base + f"?shell={sh}#agenda"); pg.wait_for_selector(".picker"); pg.wait_for_timeout(500)
        msgs = pg.evaluate("window.__msgs"); states = [m for m in msgs if m.get("type") == "state"]
        check(states and states[-1]["profile"] is None and states[-1]["signedIn"] is False, f"shell={sh}: zonder sessie meldt de web geen profiel (login-scherm)")
        pg.screenshot(path=f"{out}/s-{sh}-login.png")
        pg.click(".picker .chip"); pg.wait_for_timeout(800)
        states = [m for m in pg.evaluate("window.__msgs") if m.get("type") == "state"]
        check(states[-1]["profile"] and states[-1]["profile"]["name"] == "Gast", f"shell={sh}: na 'Doorgaan zonder account' meldt de web het profiel")
        check(states[-1]["trakt"]["status"] in ("unavailable", "unlinked") and "sync" in states[-1], f"shell={sh}: state bevat trakt en sync")
        check(not pg.locator(".tabbar").is_visible() and not pg.locator(".side").is_visible(), f"shell={sh}: eigen navigatie verborgen")
        check(pg.locator(".profile-btn").evaluate("e=>getComputedStyle(e).visibility") == "hidden", f"shell={sh}: web-profielknop verborgen (schil tekent hem)")
        pad = pg.locator(".page").evaluate("e=>parseFloat(getComputedStyle(e).paddingBottom)")
        check(pad >= (110 if sh == "ios" else 96), f"shell={sh}: onderpadding {pad}")
        pg.evaluate("location.hash='#lijsten'"); pg.wait_for_timeout(600)
        check({"type": "tab", "id": "lijsten"} in pg.evaluate("window.__msgs"), f"shell={sh}: tab gemeld")
        n = len(pg.evaluate("window.__msgs")); pg.evaluate("window.shellCommand({cmd:'state'})"); pg.wait_for_timeout(300)
        check(len(pg.evaluate("window.__msgs")) > n, f"shell={sh}: shellCommand state antwoordt")
        pg.screenshot(path=f"{out}/s-{sh}.png"); check(not errs, f"shell={sh}: geen scriptfouten: " + "; ".join(errs[:3]))
    # --- Bingr-account: inloggen, profielkeuze, profielmenu en pincode (nagebootste Supabase)
    CFG2 = "window.TRACK_CONFIG={traktClientId:'',supabaseUrl:'https://x.supabase.co',supabaseKey:'sb_publishable_x',siteUrl:'https://track.bingr.online/',version:'1.0.0',build:'7'};"
    def supa(route):
        r = route.request; h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
        if r.method == "OPTIONS": return route.fulfill(status=204, headers=h)
        body = json.loads(r.post_data or "{}") if r.post_data else {}
        if r.url.endswith("/functions/v1/login"): out = {"access_token": "a", "refresh_token": "r", "user": {"id": "11111111-2222-3333-4444-555555555555", "email": "a@b.c"}}
        elif r.url.endswith("/functions/v1/device-auth"):
            act = body.get("action")
            if act == "get_profiles": out = {"profiles": [{"id": "p1", "name": "Léon", "isMain": True}, {"id": "p2", "name": "Emma", "kids": True, "avatar": "kid03"}]}
            elif act == "get_state": out = {"sections": {"profile.p2": {"data": {"pin": "1234"}}}}
            else: out = {}
        else: return route.fulfill(status=404, headers=h, content_type="application/json", body="{}")
        route.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps(out))
    ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="nl-NL"); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route("**/*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=CFG2) if r.request.url.endswith("/config.js") else supa(r) if "supabase.co" in r.request.url else r.continue_() if r.request.url.startswith(base) else r.abort())
    pg.goto(base); pg.wait_for_selector(".page .head"); pg.wait_for_timeout(400)
    pg.click(".profile-btn"); pg.click(".menu .m-item:has-text('Inloggen bij Bingr')"); pg.wait_for_selector(".sheet form")
    pg.fill("input[type=email]", "a@b.c"); pg.fill("input[type=password]", "geheim"); pg.click(".sheet button[type=submit]")
    pg.wait_for_selector(".picker .pcell"); pg.screenshot(path=f"{out}/m-profielkeuze.png")
    check(pg.locator(".picker .pcell").count() == 2 and "Wie kijkt er?" in pg.locator(".picker").inner_text(), "Bingr: profielkeuze 'Wie kijkt er?' met 2 profielen")
    pg.click(".picker .pcell:has-text('Léon')"); pg.wait_for_timeout(600)
    check(pg.locator(".profile-btn .avatar").inner_text() == "L", "Bingr: gekozen profiel Léon (initiaal L)")
    pg.click(".profile-btn"); pg.wait_for_selector(".menu")
    labels = [x.strip() for x in pg.locator(".menu .m-item").all_inner_texts()]
    pg.screenshot(path=f"{out}/m-menu-bingr.png")
    for want in ["Emma", "Profiel wisselen", "Profielen beheren", "Instellingen", "Account", "Support", "Uitloggen"]:
        check(any(l.endswith(want) for l in labels), f"Bingr-menu bevat {want}")
    pg.click(".menu .m-item:has-text('Emma')"); pg.wait_for_selector(".pin-keys")
    for k in "9999": pg.click(f".pin-keys button:text-is('{k}')")
    pg.wait_for_timeout(300); check("Onjuiste pincode" in pg.locator(".pin-msg").inner_text(), "Bingr: foute pincode wordt geweigerd")
    for k in "1234": pg.click(f".pin-keys button:text-is('{k}')")
    pg.wait_for_timeout(800); check(pg.locator(".profile-btn .avatar").inner_text() == "E", "Bingr: pincode 1234 geeft toegang tot Emma")
    pg.reload(); pg.wait_for_selector(".page .head"); pg.wait_for_timeout(600)
    check(pg.locator(".profile-btn .avatar").inner_text() == "E", "Bingr: sessie en profiel blijven na herladen")
    pg.click(".profile-btn"); pg.click(".menu .m-item:has-text('Uitloggen')"); pg.wait_for_timeout(600)
    check(pg.locator(".profile-btn .avatar").inner_text() == "G", "Bingr: uitloggen geeft weer Gast")
    check(not errs, "Bingr: geen scriptfouten: " + "; ".join(errs[:3]))
    # --- live-modus met nagebootste Trakt-API (geen netwerk nodig)
    CFG = "window.TRACK_CONFIG={traktClientId:'testclient',supabaseUrl:'https://x.supabase.co',supabaseKey:'sb_publishable_x',siteUrl:'https://track.bingr.online/',version:'1.0.0',build:'7'};"
    iso = lambda d: __import__("datetime").datetime.utcnow().replace(microsecond=0) - __import__("datetime").timedelta(minutes=30) + __import__("datetime").timedelta(days=d)
    show = lambda n, i: {"title": n, "year": 2024, "ids": {"trakt": i, "tmdb": i + 100}, "network": "HBO", "runtime": 50}
    API = {
        "/sync/last_activities": {}, "/sync/watched/movies": [], "/sync/ratings": [{"rating": 9, "rated_at": "2026-11-01T10:00:00Z", "type": "show", "show": show("Beoordeeld", 3)}],
        "/sync/watched/shows": [{"last_watched_at": "2026-11-29T10:00:00Z", "show": show("Livestream", 1)}],
        "/sync/playback/episodes": [{"progress": 40, "episode": {"season": 1, "number": 5, "runtime": 50}, "show": show("Livestream", 1)}],
        "/shows/1/progress/watched": {"aired": 10, "completed": 4, "next_episode": {"season": 1, "number": 5, "title": "Vijf", "ids": {}}},
        "/sync/watchlist": [{"type": "show", "show": show("Kijklijstserie", 2)}], "/sync/history": [{"watched_at": "2026-11-29T20:00:00Z", "episode": {"season": 1, "number": 4, "title": "Vier"}, "show": show("Livestream", 1)}],
        "/users/me/stats": {"movies": {"watched": 5, "minutes": 600}, "shows": {"watched": 3}, "episodes": {"watched": 40, "minutes": 2000}, "ratings": {"total": 9}, "network": {"friends": 0}},
        "/users/me/lists": [{"name": "Favorieten", "item_count": 1, "ids": {"trakt": 77}}], "/shows/trending": [{"watchers": 9, "show": show("Trendserie", 5)}],
    }
    posted = []
    def trakt(route):
        r = route.request; h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
        if r.method == "OPTIONS": return route.fulfill(status=204, headers=h)
        path = r.url.split("api.trakt.tv")[1].split("?")[0]
        if r.method == "POST": posted.append((path, r.post_data))
        if path.startswith("/oauth/token"): return route.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps({"access_token": "AT", "refresh_token": "RT", "expires_in": 7200, "created_at": int(__import__("time").time())}))
        if path.startswith("/calendars/my/shows"):
            return route.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps([{"first_aired": iso(0).isoformat() + "Z", "episode": {"season": 1, "number": 5, "title": "Vijf", "ids": {}}, "show": show("Livestream", 1)}]))
        body = API.get(path)
        if body is None and path.startswith("/shows/trending"): body = API["/shows/trending"]
        route.fulfill(status=200 if body is not None else 404, headers=h, content_type="application/json", body=json.dumps(body if body is not None else {}))
    def live_page(w, h, url="", seed=True):
        ctx = b.new_context(viewport={"width": w, "height": h}, locale="nl-NL")
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=CFG) if r.request.url.endswith("/config.js") else trakt(r) if "api.trakt.tv" in r.request.url else r.continue_() if r.request.url.startswith(base) else r.abort())
        if seed:
            pg.add_init_script("localStorage.setItem('track.v2.local.session', JSON.stringify({access_token:'AT',refresh_token:'RT',expiresAt:Date.now()+86400000,clientID:'testclient'}))")
        pg.goto(base + url); pg.wait_for_selector(".page .head"); pg.wait_for_timeout(900)
        return pg, errs
    pg, errs = live_page(390, 844)
    check(pg.locator(".hero-title").inner_text() == "Livestream", "live: Verder kijken uit Trakt")
    check("30 min over" in pg.locator(".hero-left").inner_text(), "live: minuten over uit afspeelvoortgang")
    check(pg.locator(".note:has-text('Voorbeeldgegevens')").count() == 0, "live: geen voorbeeldbanner")
    check(pg.locator(".shelf-row .pcard").count() == 1, "live: Vandaag uit uit de kalender")
    pg.click('.tabbar a[data-tab="agenda"]'); pg.wait_for_timeout(700)
    check(pg.locator(".row:has-text('Livestream')").count() >= 1, "live: agenda toont aflevering")
    pg.locator(".row .check").first.click(); pg.wait_for_timeout(2500)
    check(any(p == "/sync/history" and "Livestream" not in (d or "") and '"number":5' in (d or "") for p, d in posted), "live: gezien gaat via de wachtrij naar Trakt /sync/history")
    pg.click('.tabbar a[data-tab="ontdekken"]'); pg.wait_for_timeout(600)
    check(pg.locator(".grid .pcard").count() == 1 and "Trendserie" in pg.locator(".grid").inner_text(), "live: Ontdekken toont trending")
    pg.click('.tabbar a[data-tab="lijsten"]'); pg.wait_for_timeout(600)
    check("Kijklijstserie" in pg.locator(".page").inner_text(), "live: kijklijst")
    pg.screenshot(path=f"{out}/m-live-lijsten.png")
    for seg, want in [("Geschiedenis", "S1 · A4"), ("Beoordelingen", "★ 9"), ("Statistieken", "Kijktijd"), ("Mijn lijsten", "Favorieten")]:
        pg.click(f'.chip:has-text("{seg}")'); pg.wait_for_timeout(500)
        check(want in pg.locator(".page").inner_text(), f"live: {seg} toont {want}")
    pg.click('.tabbar a[data-tab="instellingen"]'); pg.wait_for_timeout(300)
    check("Gekoppeld" in pg.locator('[data-trakt-value]').inner_text(), "live: Trakt gekoppeld in Instellingen")
    check(not errs, "live: geen scriptfouten: " + "; ".join(errs[:3]))
    # OAuth-terugkeer in de schil
    pg, errs = live_page(390, 844, "?shell=ios#instellingen", seed=False)
    check("Niet gekoppeld" in pg.locator('[data-trakt-value]').inner_text(), "oauth: begint niet gekoppeld")
    pg.evaluate("localStorage.setItem('track.oauth', JSON.stringify({verifier:'V'.repeat(50),state:'S1',scope:'local',redirect:'bingrtrack://oauth/trakt',ts:Date.now()}))")
    pg.evaluate("window.bingrTrackOAuth('bingrtrack://oauth/trakt?code=CODE1&state=WRONG')"); pg.wait_for_timeout(300)
    check(not any(p.startswith("/oauth/token") for p, d in posted), "oauth: verkeerde state wordt geweigerd")
    pg.evaluate("localStorage.setItem('track.oauth', JSON.stringify({verifier:'V'.repeat(50),state:'S1',scope:'local',redirect:'bingrtrack://oauth/trakt',ts:Date.now()}))")
    pg.evaluate("window.bingrTrackOAuth('bingrtrack://oauth/trakt?code=CODE1&state=S1')"); pg.wait_for_timeout(1200)
    tok = [d for p, d in posted if p.startswith("/oauth/token")]
    check(tok and "CODE1" in tok[0] and "code_verifier" in tok[0] and "bingrtrack://oauth/trakt" in tok[0], "oauth: code met PKCE-verifier uitgewisseld")
    check("Gekoppeld" in pg.locator('[data-trakt-value]').inner_text(), "oauth: gekoppeld na terugkeer")
    check(not errs, "oauth: geen scriptfouten: " + "; ".join(errs[:3]))
    b.close()
print("\nGeslaagd" if not fails else f"\n{len(fails)} fout(en)")
sys.exit(1 if fails else 0)
