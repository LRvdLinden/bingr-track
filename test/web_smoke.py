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
site = f"http://127.0.0.1:{srv.server_address[1]}/"
base = site + "app.html"   # de app (de landingspagina staat op site)
fails = []
def make_png(w, h):
    """Kleine verloop-PNG (zonder bibliotheken) als nagebootste poster of still."""
    import zlib, struct
    raw = b"".join(b"\x00" + b"".join(bytes((40 + 150 * x // w, 70 + 100 * y // h, 160 - 90 * x // w)) for x in range(w)) for y in range(h))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
POSTER, STILL = make_png(40, 60), make_png(64, 36)
def check(ok, msg):
    print(("ok   " if ok else "FOUT ") + msg)
    if not ok: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None, args=["--no-sandbox"])
    log_hits = lambda: [u for u in log if any(x in u for x in ("trakt.tv", "tmdb.org", "title-meta"))]
    UID = "11111111-2222-3333-4444-555555555555"
    # BingrTV (build 229): een serie met twee seizoenen en een losse video, via de openbare functie `bingrtv`
    BS1, BE1, BE2, BE3, BL1 = "aaaaaaaa-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000011", "bbbbbbbb-0000-4000-8000-000000000012", "bbbbbbbb-0000-4000-8000-000000000021", "cccccccc-0000-4000-8000-0000000000c1"
    btv_link = lambda n: "https://bingrtv.bingr.online/play.php?f=" + n + "&e=1&s=x"
    btv_item = lambda i, title, **kw: {"id": i, "title": title, "description": "Over " + title, "cover": btv_link(title), "poster": None, "video": btv_link(title + "v"), "videoHd": None, "sort": 10, "live": True, "inSeries": True, "seriesId": None, "season": 1, "episode": 1, **kw}
    BTV_LIST = {"ok": True, "ttl": 21600, "series": [{"id": BS1, "title": "Kerstreeks", "description": "Een reeks over kerst", "cover": btv_link("sc"), "poster": btv_link("sp"), "sort": 5}],
        "items": [btv_item(BE1, "Deel 1", seriesId=BS1), btv_item(BE2, "Deel 2", seriesId=BS1, episode=2), btv_item(BE3, "Deel 3", seriesId=BS1, season=2), btv_item(BL1, "Losse film", sort=50)]}
    AUTH = {"mode": "ok"}
    DEV = {"polls": 0}             # aantal controles van de apparaatcode
    BTRAKT = {"mode": "none"}   # Trakt-koppeling in het Bingr-account: linked | expired | none
    ONE_PROFILE = {"on": False}   # true: het Bingr-account heeft maar één profiel
    PUTS = []                      # put_state-aanroepen naar Bingr (sectie, data)
    P1 = {"doc": None, "fail": False}   # profile.p1 op de nepserver: wat put_state schrijft komt bij get_state terug; fail = 503 op put_state
    log = []   # alle verzoeken naar Supabase, Trakt, TMDB en title-meta (voor de poortcontrole)
    SEED = "window.TRACK_SPLASH_MS=0; localStorage.setItem('track.onboarded','1'); localStorage.setItem('track.bingr.session', JSON.stringify({access_token:'a',refresh_token:'r',user:{id:'%s',email:'a@b.c'}})); localStorage.setItem('track.bingr.profile','p1');" % UID
    ONB = "window.TRACK_SPLASH_MS=0; localStorage.setItem('track.onboarded','1');"   # onboarding al gezien (eerste-start-test hieronder zet dit niet)
    DEMO = "window.TRACK_TEST_DEMO = true;" + ONB
    CFG2 = "window.TRACK_CONFIG={traktClientId:'',supabaseUrl:'https://x.supabase.co',supabaseKey:'sb_publishable_x',siteUrl:'https://track.bingr.online/',version:'1.0.0',build:'7'};"
    def supa(route):
        r = route.request; h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
        if r.method == "OPTIONS": return route.fulfill(status=204, headers=h)
        log.append(r.url)
        body = json.loads(r.post_data or "{}") if r.post_data else {}
        if AUTH["mode"] == "expired" and r.url.endswith("/functions/v1/device-auth"): return route.fulfill(status=401, headers=h, content_type="application/json", body="{}")
        if AUTH["mode"] == "expired" and "/auth/v1/token" in r.url: return route.fulfill(status=400, headers=h, content_type="application/json", body="{}")
        if r.url.endswith("/functions/v1/login"): out = {"access_token": "a", "refresh_token": "r", "user": {"id": "11111111-2222-3333-4444-555555555555", "email": "a@b.c"}}
        elif r.url.endswith("/functions/v1/device-auth"):
            act = body.get("action")
            if act == "get_profiles": out = {"profiles": [{"id": "p1", "name": "Léon", "isMain": True}] + ([] if ONE_PROFILE["on"] else [{"id": "p2", "name": "Emma", "kids": True, "avatar": "kid03"}])}
            elif act == "get_state" and "connections" in (body.get("sections") or []):
                exp = "2020-01-01T00:00:00Z" if BTRAKT["mode"] == "expired" else "2099-01-01T00:00:00Z"
                out = {"sections": {"connections": {"data": {"trakt": {"accessToken": "BA", "refreshToken": "BR", "expiresAt": exp, "username": "x"}, "opensubtitles": {"token": "os"}, "updatedAt": "2026-11-01T10:00:00Z"}}}} if BTRAKT["mode"] != "none" else {"sections": {}}
            elif act == "trakt_oauth":
                st = body.get("step")
                if st == "code": out = {"status": 200, "data": {"device_code": "DEVICECODE1", "user_code": "ABCD1234", "verification_url": "https://trakt.tv/activate", "expires_in": 600, "interval": 1}}
                elif st == "poll":
                    DEV["polls"] += 1
                    out = {"status": 400, "data": None} if DEV["polls"] < 2 else {"status": 200, "data": {"access_token": "OWN", "refresh_token": "OWNREFRESH", "expires_in": 7200, "created_at": int(__import__("time").time())}}
                else: out = {"status": 200, "data": {"access_token": "OWN2", "refresh_token": "OWNREFRESH2", "expires_in": 7200, "created_at": int(__import__("time").time())}}
            elif act == "put_state" and P1["fail"] and body.get("section") == "profile.p1": return route.fulfill(status=503, headers=h, content_type="application/json", body="{}")
            elif act == "put_state":
                PUTS.append((body.get("section"), body.get("data")))
                if body.get("section") == "profile.p1": P1["doc"] = body.get("data")
                out = {"ok": True, "updatedAt": "2026-11-30T10:00:00Z"}
            elif act == "get_state" and "profile.p1" in (body.get("sections") or []): out = {"sections": {
                "profile.p1": {"data": P1["doc"] or {"myList": [{"id": "srv|s9", "at": "2026-11-01T10:00:00Z"}], "watched": [{"id": "w:e:tmdb:101|1-3", "at": "2026-11-02T10:00:00Z"}]}},
                "catalogmeta": {"data": {"items": {"srv|s9": {"t": "Trendserie", "y": 2024, "k": "series", "tmdb": 105}}}}}}
            elif act == "get_state": out = {"sections": {"profile.p2": {"data": {"pin": "1234"}}}}
            else: out = {}
        elif r.url.endswith("/functions/v1/bingrtv"): out = BTV_LIST
        else: return route.fulfill(status=404, headers=h, content_type="application/json", body="{}")
        route.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps(out))
    def route_all(pg, extra=None):
        def go(r):
            u = r.request.url
            if u.endswith("/config.js"): return r.fulfill(status=200, content_type="application/javascript", body=CFG2)
            if any(x in u for x in ("trakt.tv", "tmdb.org", "title-meta")): log.append(u)
            if extra and extra(r): return None
            if "supabase.co" in u: return supa(r)
            return r.continue_() if u.startswith(site) else r.abort()
        pg.route("**/*", go)
    def page(w, h, url="", seed=True, **kw):
        ctx = b.new_context(viewport={"width": w, "height": h}, **{"locale": "nl-NL", **kw})
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
        route_all(pg)
        pg.add_init_script(DEMO + (SEED if seed else ""))
        pg.goto(base + url); pg.wait_for_selector(".page .top" if seed else ".gate"); pg.wait_for_timeout(700)
        return pg, errs
    # --- telefoon 390
    pg, errs = page(390, 844)
    pg.screenshot(path=f"{out}/m-vandaag.png")
    check(pg.locator("#sec-verder .card-txt b").first.inner_text() == "De Wachters", "Vandaag toont Verder kijken (De Wachters)")
    check(pg.locator(".tabbar").is_visible() and not pg.locator(".side").is_visible(), "onderbalk zichtbaar, zijbalk verborgen < 900px")
    check(pg.locator(".tabbar a").count() == 5, "vijf tabs")
    btn = pg.locator(".profile-btn").bounding_box()
    check(btn["height"] == 34, f"profielknop 34px hoog ({btn['height']})")
    check(pg.locator(".profile-btn").get_attribute("aria-label") == "Profielmenu", "aria-label Profielmenu")
    av = pg.locator(".profile-btn .avatar").bounding_box()
    check(av["width"] == 30 and av["height"] == 30, "avatar 30px")
    check(pg.locator(".profile-btn").evaluate("e=>getComputedStyle(e).backgroundColor") == "rgba(0, 0, 0, 0)", "profielknop zonder capsule")
    check(pg.locator("#sec-beginnen .card").count() >= 3, "Beginnen met kijken heeft kaarten")
    pg.click(".profile-btn"); pg.wait_for_selector(".menu")
    pg.screenshot(path=f"{out}/m-menu.png")
    labels = [x.strip() for x in pg.locator(".menu .m-item").all_inner_texts()]
    for want in ["Instellingen", "Account", "Support", "Uitloggen"]:
        check(want in labels, f"menu bevat {want}")
    pg.keyboard.press("Escape")
    for tab, name in [("agenda", "agenda"), ("ontdekken", "ontdekken"), ("lijsten", "lijsten"), ("instellingen", "instellingen")]:
        pg.click(f'.tabbar a[data-tab="{tab}"]'); pg.wait_for_timeout(700)
        pg.screenshot(path=f"{out}/m-{name}.png")
        check(pg.locator(f'.tabbar a[data-tab="{tab}"]').get_attribute("aria-current") == "page", f"tab {tab} actief")
    check("Meer apps van de ontwikkelaar" in pg.content() and pg.locator('a.moreapps').get_attribute("href").startswith("https://apps.apple.com/") and "lrvdlinden.app" not in pg.content(), "Meer-apps-kaart naar de App Store, geen lrvdlinden.app in de pagina")
    check(pg.locator(".app-info").inner_text().count("©") == 1 and "BingrTrack" in pg.locator(".app-info").inner_text(), "info-footer met versie en copyright")
    check("Profiel" not in pg.locator(".tabbar").inner_text(), "geen tab Profiel")
    pg.click('.set-row:has-text("Trakt")'); pg.wait_for_selector(".sheet"); pg.screenshot(path=f"{out}/m-trakt.png")
    sheet = pg.locator(".sheet").inner_text()
    check("nog niet gekoppeld" in sheet and "met een code" in sheet and "Lifetime" in sheet and "Mijn Bingr" not in sheet, "Trakt-scherm: eigen koppeling met een code (zonder Bingr-account geen knop), niet meer via Bingr")
    check(pg.locator('.sheet a[href="https://bingr.online/account/"]').count() == 0, "Trakt-scherm: geen verwijzing meer naar Bingr om te koppelen")
    pg.keyboard.press("Escape")
    # agenda: dag kiezen en afleveringen aanvinken
    pg.click('.tabbar a[data-tab="agenda"]'); pg.wait_for_timeout(500)
    check(pg.locator(".day").count() == 7, "weekstrip heeft 7 dagen")
    n = pg.locator(".row").count(); check(n >= 4, f"agenda toont afleveringen ({n})")
    pg.locator(".day").nth(1).click(); pg.wait_for_timeout(300); pg.screenshot(path=f"{out}/m-agenda-morgen.png")
    # titel openen
    pg.click('.tabbar a[data-tab="ontdekken"]'); pg.wait_for_timeout(500)
    pg.locator("#sec-trending .card-art").first.click(); pg.wait_for_selector(".sheet .actions"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{out}/m-detail.png"); pg.keyboard.press("Escape")
    check(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "geen horizontale scroll op 390px")
    check(not errs, "geen scriptfouten: " + "; ".join(errs[:3]))
    # Engels
    pg.click('.tabbar a[data-tab="instellingen"]'); pg.click('.set-row:has-text("Taal")'); pg.wait_for_selector(".sheet .lang-opt"); check(pg.locator(".sheet .lang-opt").count() == 12, "taalkeuze: automatisch plus 11 talen"); pg.click('.lang-opt:has-text("English")'); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{out}/m-instellingen-en.png")
    check(pg.locator(".tabbar").inner_text().split()[0] == "Today", "Engels: Today")
    # --- desktop 1280
    pg, errs = page(1280, 844)
    pg.screenshot(path=f"{out}/d-vandaag.png")
    check(pg.locator(".side").is_visible() and not pg.locator(".tabbar").is_visible(), "zijbalk zichtbaar, onderbalk verborgen >= 900px")
    sb = pg.locator(".side").bounding_box(); check(sb["width"] == 232, f"zijbalk 232px ({sb['width']})")
    check(pg.locator(".side .brand").inner_text().replace("\n", "") == "BINGRTrack", "wordmerk BINGR | Track")
    for tab in ["agenda", "ontdekken", "lijsten", "instellingen"]:
        pg.click(f'.side a[data-tab="{tab}"]'); pg.wait_for_timeout(600); pg.screenshot(path=f"{out}/d-{tab}.png")
    pg.click('.side a[data-tab="lijsten"]')
    for seg in ["Geschiedenis", "Beoordelingen", "Statistieken", "Mijn lijsten"]:
        pg.click(f'.chip:has-text("{seg}")'); pg.wait_for_timeout(700); pg.screenshot(path=f"{out}/d-lijsten-{seg.split()[0].lower()}.png")
    check(not errs, "geen scriptfouten (desktop): " + "; ".join(errs[:3]))
    # --- Trakt-indeling: Vandaag, Agenda, Ontdekken, Lijsten (demo-gegevens)
    pg, errs = page(1440, 900)
    side = pg.locator(".side").inner_text()
    for want in ["Zoeken", "Startpagina", "Verder kijken", "Kalender", "Aanbevolen", "Ontdekken", "Trending", "Uitgaven", "Verwacht", "Populair", "Lijsten", "Kijklijst", "Slimme lijsten", "Mijn lijsten", "Vind ik leuk", "Gedeeld", "Geschiedenis", "Bibliotheek", "Instellingen"]:
        check(want in side, f"zijbalk bevat {want}")
    check(pg.locator(".side .s-search .kbd").count() == 1 and pg.locator(".side .profile-btn .avatar").count() == 1 and pg.locator(".side .pname").inner_text() == "Léon", "zijbalk: zoeken met sneltoets en profiel met avatar en naam")
    check(pg.locator(".profile-btn").count() == 1 and pg.locator(".profile-btn").get_attribute("aria-label") == "Profielmenu", "desktop: één profielknop (Profielmenu)")
    check([x.strip() for x in pg.locator(".top .seg-b").all_inner_texts()] == ["Media", "Series", "Films"], "kop: Media / Series / Films")
    check(pg.locator("#sec-verder h2").inner_text() == "Verder kijken" and pg.locator("#sec-beginnen h2").inner_text() == "Beginnen met kijken" and pg.locator("#sec-kalender h2").inner_text() == "Kalender" and pg.locator("#sec-aanbevolen h2").inner_text() == "Aanbevolen", "vier secties met kop")
    n_land = pg.locator("#sec-verder .card").count(); vis = pg.evaluate("[...document.querySelectorAll('#sec-beginnen .card')].filter(c=>c.getBoundingClientRect().right<=innerWidth).length")
    check(vis >= 7, f"desktop: veel kaarten naast elkaar ({vis} posters zichtbaar)")
    first = pg.locator("#sec-verder .card").first
    check("55 m" in first.locator(".pills").inner_text() and "over" in first.locator(".pills").inner_text(), "Verder kijken: pillen met duur en 'over'")
    check(pg.locator("#sec-verder .bdg-abs", has_text="Nieuwe finale").count() >= 1, "Verder kijken: badge Nieuwe finale")
    check("S2 • A5 - Het signaal" in first.inner_text(), "Verder kijken: S2 • A5 - titel")
    check(pg.locator("#sec-beginnen .card", has_text="S1 • A1").count() >= 1 and pg.locator("#sec-beginnen .bdg-abs", has_text="Nieuw").count() >= 1, "Beginnen: S1 • A1 en badge Nieuw")
    check(pg.locator(".streak").inner_text().strip() == "3-daagse reeks" and pg.locator(".streak .bars i").count() == 7, "streak-kaart: 3-daagse reeks met 7 streepjes")
    rel = [x.strip() for x in pg.locator("#sec-kalender .pills .pill:not(.dot)").all_inner_texts()]
    check("Vandaag" in rel and "Morgen" in rel and "Overmorgen" in rel and "Over 3 dagen" in rel, f"Kalender: dagbadges {sorted(set(rel))[:5]}")
    check(pg.locator("#sec-kalender .pill.dot", has_text="Première").count() >= 1 and pg.locator("#sec-kalender .pill.dot", has_text="Nieuw").count() >= 1, "Kalender: badges Nieuw en Première")
    check(pg.locator("#sec-kalender .seg.mini button").count() == 3 and pg.locator("#sec-kalender .sec-sub").inner_text() == "Alles", "Kalender: eigen segment, ondertitel Alles")
    # vinkje werkt (optimistisch)
    chk = first.locator(".check"); chk.click(); pg.wait_for_timeout(200)
    check(chk.get_attribute("aria-pressed") == "true" and "done" in (first.get_attribute("class") or ""), "vinkje markeert als gezien (optimistisch)")
    chk.click(); check(chk.get_attribute("aria-pressed") == "false", "vinkje is terug te zetten")
    # kalendersegment
    n_all = pg.locator("#sec-kalender .card").count()
    pg.locator("#sec-kalender .seg.mini button").nth(2).click(); pg.wait_for_timeout(200)
    check(pg.locator("#sec-kalender .sec-sub").inner_text() == "Films" and 0 < pg.locator("#sec-kalender .card").count() < n_all and pg.locator("#sec-kalender .card-txt span", has_text="Film").count() == pg.locator("#sec-kalender .card").count(), "Kalender: segment Films filtert")
    pg.locator("#sec-kalender .seg.mini button").nth(0).click()
    # inklappen
    pg.click("#sec-verder .sec-toggle"); check(not pg.locator("#sec-verder .sec-body").is_visible() and pg.locator("#sec-verder .sec-toggle").get_attribute("aria-expanded") == "false", "sectie klapt in")
    pg.click("#sec-verder .sec-toggle"); check(pg.locator("#sec-verder .sec-body").is_visible(), "sectie klapt weer uit")
    # hover-menu
    pg.locator("#sec-beginnen .card").first.hover(); check(pg.locator("#sec-beginnen .card").first.locator(".kebab").is_visible(), "desktop: ⋮ verschijnt bij hover")
    pg.locator("#sec-beginnen .card").first.locator(".kebab").click(); pg.wait_for_selector(".menu")
    check(all(x in pg.locator(".menu").inner_text() for x in ["Details", "kijklijst", "gezien", "Open in Bingr"]), "hover-menu heeft acties"); pg.keyboard.press("Escape")
    # Media-schakelaar
    pg.click('.top .seg-b:has-text("Films")'); pg.wait_for_timeout(500)
    check(pg.locator("#sec-verder .card").count() == 1 and pg.locator("#sec-beginnen .card").count() >= 2 and pg.locator("#sec-beginnen .card-txt span", has_text="S1").count() == 0, "Films: alleen films op de startpagina")
    check(pg.locator("#sec-kalender .seg.mini").count() == 0, "Films: kalendersegment verborgen (de schakelaar bepaalt)")
    pg.click('.top .seg-b:has-text("Series")'); pg.wait_for_timeout(500)
    check(pg.locator("#sec-beginnen .card-txt span", has_text="S1").count() >= 3 and pg.locator("#sec-verder .card", has_text="Film").count() == 0, "Series: alleen series")
    pg.screenshot(path=f"{out}/d-vandaag-series.png")
    pg.click('.top .seg-b:has-text("Media")'); pg.wait_for_timeout(300)
    # filter: sectie verbergen
    pg.click('.top .tool-btn[aria-label="Filter"]'); pg.wait_for_selector(".sheet")
    pg.click('.switch-row:has-text("Aanbevolen")'); pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
    check(pg.locator("#sec-aanbevolen").count() == 0, "filter: Aanbevolen verborgen")
    pg.click('.top .tool-btn[aria-label="Filter"]'); pg.click('.switch-row:has-text("Aanbevolen")'); pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
    check(pg.locator("#sec-aanbevolen").count() == 1, "filter: Aanbevolen terug")
    # zijbalk-subitems en sneltoetsen
    pg.click('.side a:text-is("Kalender")'); pg.wait_for_timeout(700)
    check(pg.evaluate("location.hash") == "#vandaag/kalender" and pg.locator('.side .s-sub[aria-current=page]').inner_text() == "Kalender", "zijbalk: Kalender-subitem actief")
    pg.keyboard.press("Control+k"); pg.wait_for_timeout(500)
    check(pg.evaluate("location.hash") == "#ontdekken/zoeken" and pg.evaluate("document.activeElement.type") == "search", "Ctrl+K opent Zoeken met focus")
    pg.keyboard.type("Zout"); pg.wait_for_timeout(900)
    check("Zoutmeer" in pg.locator(".page").inner_text() and pg.locator(".page .grid .card").count() >= 1 and pg.locator("#sec-trending").count() == 0, "zoeken toont resultaten voor Zout")
    pg.screenshot(path=f"{out}/d-zoeken.png")
    pg.fill(".search input", ""); pg.keyboard.press("Escape"); pg.click('.side a:text-is("Populair")'); pg.wait_for_timeout(900)
    check([x.strip() for x in pg.locator(".page .shelf h2").all_inner_texts()] == ["Trending", "Uitgaven", "Verwacht", "Populair", "BingrTV"], "Ontdekken: Trending, Uitgaven, Verwacht, Populair en de vaste rij BingrTV")
    pg.click(".page .shelf >> nth=0 >> .sec-link"); pg.wait_for_timeout(300)
    check(pg.evaluate("getComputedStyle(document.querySelector('#sec-trending .hrow')).display") == "grid", "kop met pijltje toont alles als raster")
    pg.goto(base + "#ontdekken"); pg.wait_for_timeout(500); pg.keyboard.press("/"); check(pg.evaluate("document.activeElement.type") == "search", "'/' focust het zoekveld")
    # Agenda: week en maand
    pg.click('.side a[data-tab="agenda"]'); pg.wait_for_timeout(700)
    check(pg.locator(".strip .day").count() == 7 and pg.locator(".row").count() >= 4, "Agenda: week met afleveringen")
    pg.click('.cal-tools .seg-b:has-text("Maand")'); pg.wait_for_timeout(700)
    check(pg.locator(".mgrid .mc").count() == 42 and pg.locator(".mgrid .mc.has").count() >= 10, "Agenda: maandraster met dagen met afleveringen/films")
    check(pg.locator(".mgrid .ev.film").count() >= 1 and pg.locator(".mgrid .ev:not(.film)").count() >= 1, "Agenda: films en series in het raster")
    pg.screenshot(path=f"{out}/d-agenda-maand.png")
    pg.locator(".mgrid .mc.has").nth(3).click(); pg.wait_for_timeout(300); check(pg.locator(".page .rows .row").count() >= 1, "Agenda: dag kiezen toont zijn items")
    pg.click('.cal-tools [aria-label="Volgende week"]'); pg.wait_for_timeout(600); check(pg.locator(".mgrid .mc").count() == 42, "Agenda: volgende maand")
    pg.click('.cal-tools .seg-b:has-text("Week")'); pg.wait_for_timeout(500); check(pg.locator(".strip .day").count() == 7, "Agenda: terug naar week")
    # Lijsten
    pg.click('.side a[data-nav="lijsten/kijklijst"]'); pg.wait_for_timeout(800)
    check("8 van 18 afleveringen" in pg.locator(".page").inner_text() and pg.locator(".row .bar").count() >= 1 and "Nog niet begonnen" in pg.locator(".page").inner_text(), "Kijklijst: voortgangsbalk met 'x van y afleveringen'")
    check(pg.locator(".chips .chip").count() == 9, "Lijsten: negen onderdelen")
    pg.click('.side a[data-nav="lijsten/slimme-lijsten"]'); pg.wait_for_timeout(800)
    check(pg.locator(".stackrow").count() == 4 and "Bijna klaar" in pg.locator(".page").inner_text(), "Slimme lijsten: vier lijsten")
    pg.locator(".stackrow").first.click(); pg.wait_for_timeout(500); check(pg.locator(".page .grid .card").count() >= 1, "Slimme lijst opent als raster")
    pg.click('.side a[data-nav="lijsten/mijn-lijsten"]'); pg.wait_for_timeout(700); check("Weekendseries" in pg.locator(".page").inner_text(), "Mijn lijsten")
    pg.click('.side a[data-nav="lijsten/vind-ik-leuk"]'); pg.wait_for_timeout(700); check("Beste Nederlandse series" in pg.locator(".page").inner_text(), "Vind ik leuk")
    pg.locator(".page .row").first.click(); pg.wait_for_timeout(500); check(pg.locator(".page .grid .card").count() >= 3, "Vind ik leuk: lijst openen")
    pg.click('.side a[data-nav="lijsten/gedeeld"]'); pg.wait_for_timeout(700); check("Samen kijken" in pg.locator(".page").inner_text(), "Gedeeld")
    pg.click('.side a[data-nav="lijsten/bibliotheek"]'); pg.wait_for_timeout(700); check(pg.locator(".page .grid .card").count() >= 4, "Bibliotheek: verzameling")
    pg.click('.side a[data-nav="lijsten/geschiedenis"]'); pg.wait_for_timeout(700); check(pg.locator(".page .dayhead").count() >= 3, "Geschiedenis: per dag gegroepeerd")
    pg.click('.side a[data-nav="lijsten/statistieken"]') if pg.locator('.side a[data-nav="lijsten/statistieken"]').count() else pg.goto(base + "#lijsten/statistieken"); pg.wait_for_timeout(700)
    check("Kijktijd" in pg.locator(".page").inner_text() and pg.locator(".streak").count() == 1, "Statistieken met reeks")
    check(not errs, "Trakt-indeling desktop: geen scriptfouten: " + "; ".join(errs[:3]))
    # tablet 820 en telefoon: onderbalk, geen overflow
    pg, errs = page(820, 1100)
    check(pg.locator(".tabbar").is_visible() and not pg.locator(".side").is_visible() and pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "820 px: onderbalk, geen zijbalk, geen horizontale scroll")
    pg.screenshot(path=f"{out}/t-vandaag.png")
    for hsh in ["agenda", "ontdekken", "lijsten/slimme-lijsten", "lijsten/statistieken", "instellingen"]:
        pg.goto(base + "#" + hsh); pg.wait_for_timeout(700); pg.screenshot(path=f"{out}/t-{hsh.replace('/', '_')}.png")
        check(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"820 px: {hsh} zonder horizontale scroll")
    check(not errs, "tablet: geen scriptfouten")
    pg, errs = page(390, 844)
    for hsh in ["vandaag", "agenda", "ontdekken", "lijsten/geschiedenis", "lijsten/bibliotheek", "lijsten/statistieken"]:
        pg.goto(base + "#" + hsh); pg.wait_for_timeout(700)
        check(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"390 px: {hsh} zonder horizontale scroll")
    pg.goto(base + "#agenda"); pg.wait_for_timeout(500); pg.click('.cal-tools .seg-b:has-text("Maand")'); pg.wait_for_timeout(600); pg.screenshot(path=f"{out}/m-agenda-maand.png")
    check(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "390 px: maandraster zonder horizontale scroll")
    pg.goto(base + "#vandaag"); pg.wait_for_timeout(500); pg.click('.top .seg-b[aria-label="Films"]'); pg.wait_for_timeout(400); pg.screenshot(path=f"{out}/m-vandaag-films.png")
    pg.goto(base + "#lijsten/slimme-lijsten"); pg.wait_for_timeout(600); pg.screenshot(path=f"{out}/m-lijsten-slim.png")
    check(not errs, "telefoon: geen scriptfouten")
    # --- schil-modus (met nagebootste brug van de iOS- of Android-schil)
    STUB = """
      window.__msgs = []; window.__reqs = [];
      const post = m => window.__msgs.push(typeof m === 'string' ? JSON.parse(m) : m);
      const answer = q => { let v = null;
        if (q.action === 'config') v = {url:'https://x.supabase.co', key:'sb_publishable_x', trakt:'', faceID:false, faceIDEnabled:false};
        else if (q.action === 'request') { window.__reqs.push(q.url); const act = q.body && q.body.action;
          v = act === 'get_profiles' ? {status:200, data:{profiles:[{id:'p1', name:'L\u00e9on', isMain:true}, {id:'p2', name:'Emma', kids:true}]}} : act === 'get_state' ? {status:200, data:{sections:{}}} : {status:200, data:{}}; }
        else if (q.action === 'readTraktSession') v = null; else v = true;
        setTimeout(() => window.reply(q.id, {value:v}), 0); };
      if (%s === 'ios') window.webkit = {messageHandlers:{bingr:{postMessage:post}, track:{postMessage:answer}}};
      else { window.BingrAndroid = {postMessage:post}; window.TrackNative = {send:m => answer(JSON.parse(m))}; }
    """
    def shell_page(sh, seed, url):
        ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="nl-NL")
        pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        def hit(r):
            log.append(r.request.url); return r.continue_() if r.request.url.startswith(site) else r.abort()
        pg.route("**/*", hit)
        pg.add_init_script(STUB % json.dumps(sh)); pg.add_init_script(DEMO + (SEED if seed else ""))
        pg.goto(base + url)
        return pg, errs
    log.clear()
    for sh in ["ios", "android"]:
        # zonder sessie: alleen het inlogscherm, de schil verbergt zijn tabbalk (profile = null)
        pg, errs = shell_page(sh, False, f"?shell={sh}#agenda"); pg.wait_for_selector(".gate"); pg.wait_for_timeout(500)
        states = [m for m in pg.evaluate("window.__msgs") if m.get("type") == "state"]
        check(states and states[-1]["profile"] is None and states[-1]["signedIn"] is False, f"shell={sh}: zonder sessie meldt de web geen profiel (alleen inlogscherm)")
        check(pg.locator(".page, .top, .card, .row, .profile-btn, #tabbar:not(:empty), #side:not(:empty), .tabfade:visible, nav:visible").count() == 0 and pg.locator(".gate form").count() == 1, f"shell={sh}: zonder sessie alleen het inlogscherm in de DOM")
        check("Doorgaan zonder" not in pg.content() and pg.locator(".gate button[type=submit]").count() == 1, f"shell={sh}: geen 'Doorgaan zonder account'")
        check(pg.evaluate("window.__reqs.length") == 0 and not log_hits(), f"shell={sh}: zonder sessie geen verzoeken (Bingr, Trakt, TMDB)")
        pg.screenshot(path=f"{out}/s-{sh}-login.png")
        # met sessie: de volledige app
        pg, errs = shell_page(sh, True, f"?shell={sh}#agenda"); pg.wait_for_selector(".page .top"); pg.wait_for_timeout(700)
        states = [m for m in pg.evaluate("window.__msgs") if m.get("type") == "state"]
        check(states[-1]["profile"] and states[-1]["profile"]["name"] == "Léon" and states[-1]["signedIn"] is True, f"shell={sh}: met sessie meldt de web het profiel")
        check(states[-1]["trakt"]["status"] in ("unavailable", "unlinked") and "sync" in states[-1], f"shell={sh}: state bevat trakt en sync")
        check(pg.locator("#tabbar, #side, .tabfade, .tabbar, .side").count() == 0, f"shell={sh}: geen eigen onderbalk of zijbalk in de pagina")
        check(pg.locator("nav:visible").count() == 0, f"shell={sh}: nergens een zichtbare web-navigatie")
        check(pg.locator(".top").is_visible() and pg.locator(".top .seg").is_visible(), f"shell={sh}: wel de bovenbalk Media/Series/Films")
        check(pg.locator(".profile-btn").evaluate("e=>getComputedStyle(e).visibility") == "hidden", f"shell={sh}: web-profielknop verborgen (schil tekent hem)")
        check(pg.locator(".set-row:has-text('Taal')").count() == 0, f"shell={sh}: geen taalrij (taal van het toestel)")
        pad = pg.locator(".page").evaluate("e=>parseFloat(getComputedStyle(e).paddingBottom)")
        check(pad >= (110 if sh == "ios" else 96), f"shell={sh}: onderpadding {pad}")
        pg.evaluate("location.hash='#lijsten'"); pg.wait_for_timeout(600)
        check({"type": "tab", "id": "lijsten"} in pg.evaluate("window.__msgs"), f"shell={sh}: tab gemeld")
        n = len(pg.evaluate("window.__msgs")); pg.evaluate("window.shellCommand({cmd:'state'})"); pg.wait_for_timeout(300)
        check(len(pg.evaluate("window.__msgs")) > n, f"shell={sh}: shellCommand state antwoordt")
        pg.screenshot(path=f"{out}/s-{sh}.png")
        for hsh in ["#vandaag", "#agenda", "#ontdekken", "#lijsten", "#lijsten/geschiedenis"]:
            pg.evaluate(f"location.hash='{hsh}'"); pg.wait_for_timeout(400)
            check(pg.locator("#tabbar, #side, .tabbar, .side, nav:visible, .profile-btn:visible").count() == 0, f"shell={sh}: {hsh} zonder eigen balk, zijbalk of profielknop")
        pg.set_viewport_size({"width": 1100, "height": 800}); pg.wait_for_timeout(400)
        check(pg.locator("#tabbar, #side, .side").count() == 0 and pg.evaluate("document.documentElement.dataset.layout") == "stack", f"shell={sh}: ook op iPad-breedte geen zijbalk")
        # uitloggen via de schil: alles lokaal weg, weer het inlogscherm, profile = null
        pg.set_viewport_size({"width": 390, "height": 844})
        pg.evaluate("window.shellCommand({cmd:'logout'})"); pg.wait_for_selector(".gate"); pg.wait_for_timeout(400)
        states = [m for m in pg.evaluate("window.__msgs") if m.get("type") == "state"]
        check(states[-1]["profile"] is None and states[-1]["signedIn"] is False and pg.locator(".page, .top").count() == 0, f"shell={sh}: uitloggen via de schil toont weer alleen het inlogscherm")
        check(pg.evaluate("Object.keys(localStorage).filter(k => /^track\\.(bingr|v2)/.test(k)).length") == 0, f"shell={sh}: uitloggen wist de lokale gegevens")
        check(not errs, f"shell={sh}: geen scriptfouten: " + "; ".join(errs[:3]))
    # --- Bingr-account: inlogpoort, inloggen, profielkeuze, profielmenu en pincode (nagebootste Supabase)
    pg, errs = page(390, 844, seed=False)
    check(pg.locator(".gate").is_visible() and pg.locator(".page, .top, .card, .row, .profile-btn, #tabbar:not(:empty), #side:not(:empty), .tabfade:visible, nav:visible").count() == 0, "poort: zonder sessie alleen het inlogscherm (geen app-DOM, ook niet met voorbeeldgegevens in de code)")
    check("Doorgaan zonder" not in pg.content() and "Gast" not in pg.locator("body").inner_text(), "poort: geen 'Doorgaan zonder account', geen gast")
    check(not log_hits(), "poort: geen verzoeken naar Trakt, TMDB of title-meta vóór het inloggen")
    check(not any("device-auth" in u for u in log), "poort: geen profielen geladen vóór het inloggen")
    pg.screenshot(path=f"{out}/m-poort.png")
    pg.fill("input[type=email]", "a@b.c"); pg.fill("input[type=password]", "geheim"); pg.click(".gate button[type=submit]")
    pg.wait_for_selector(".picker .pcell"); pg.screenshot(path=f"{out}/m-profielkeuze.png")
    check(pg.locator(".picker .pcell").count() == 2 and "Wie kijkt er?" in pg.locator(".picker").inner_text(), "Bingr: profielkeuze 'Wie kijkt er?' met 2 profielen")
    check(pg.locator(".picker .chip, .picker .m-item").filter(has_text="Uitloggen").count() >= 1 and pg.locator(".page, .top").count() == 0, "Bingr: profielkeuze is niet te omzeilen (alleen uitloggen), nog geen app")
    pg.click(".picker .pcell:has-text('Léon')"); pg.wait_for_selector(".page .top"); pg.wait_for_timeout(600)
    check(pg.locator(".profile-btn .avatar").inner_text() == "L", "Bingr: gekozen profiel Léon (initiaal L)")
    pg.click(".profile-btn"); pg.wait_for_selector(".menu")
    labels = [x.strip() for x in pg.locator(".menu .m-item").all_inner_texts()]
    pg.screenshot(path=f"{out}/m-menu-bingr.png")
    for want in ["Emma", "Profiel wisselen", "Profielen beheren", "Instellingen", "Account", "Support", "Uitloggen"]:
        check(any(l.endswith(want) for l in labels), f"Bingr-menu bevat {want}")
    vp0 = pg.evaluate("document.querySelector('meta[name=viewport]').content")
    pg.click(".menu .m-item:has-text('Emma')"); pg.wait_for_selector(".pin-keys")
    check("maximum-scale=1" in pg.evaluate("document.querySelector('meta[name=viewport]').content") and pg.evaluate("document.documentElement.classList.contains('pin-open')"), "pincode: viewport tijdelijk vast (maximum-scale=1) en pagina niet scrollbaar")
    check(pg.evaluate("getComputedStyle(document.querySelector('.pin-keys button')).touchAction") == "manipulation" and pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.pin-msg')).fontSize)") >= 16, "pincode: touch-action manipulation (geen dubbeltik-zoom) en tekst minimaal 16px")
    for k in "9999": pg.click(f".pin-keys button:text-is('{k}')")
    pg.wait_for_timeout(300); check("Onjuiste pincode" in pg.locator(".pin-msg").inner_text(), "Bingr: foute pincode wordt geweigerd")
    for k in "1234": pg.click(f".pin-keys button:text-is('{k}')")
    pg.wait_for_timeout(800); check(pg.locator(".profile-btn .avatar").inner_text() == "E", "Bingr: pincode 1234 geeft toegang tot Emma")
    check(pg.evaluate("document.querySelector('meta[name=viewport]').content") == vp0 and not pg.evaluate("document.documentElement.classList.contains('pin-open')") and pg.evaluate("scrollY") == 0, "pincode: na invoeren staat de viewport weer als voorheen en is er niet gescrold")
    pg.reload(); pg.wait_for_selector(".page .top"); pg.wait_for_timeout(600)
    check(pg.locator(".profile-btn .avatar").inner_text() == "E", "Bingr: sessie en profiel blijven na herladen")
    pg.evaluate("localStorage.setItem('track.v2.x.cache', '1'); localStorage.setItem('track.pin.x', '1')")
    pg.click(".profile-btn"); pg.click(".menu .m-item:has-text('Uitloggen')"); pg.wait_for_selector(".gate"); pg.wait_for_timeout(400)
    check(pg.locator(".page, .top, .card, .profile-btn, #tabbar:not(:empty), #side:not(:empty), .tabfade:visible").count() == 0, "Bingr: uitloggen toont weer alleen het inlogscherm")
    check(pg.evaluate("Object.keys(localStorage).filter(k => /^track\\.(bingr|v2|oauth|pin)/.test(k)).length") == 0, "Bingr: uitloggen wist sessie, caches en pincodes lokaal")
    pg.reload(); pg.wait_for_selector(".gate"); check(pg.locator(".page, .top").count() == 0, "Bingr: na herladen zonder sessie nog steeds alleen het inlogscherm")
    check(not errs, "Bingr: geen scriptfouten: " + "; ".join(errs[:3]))
    # verlopen of ongeldige sessie: terug naar de poort (verversen mislukt)
    AUTH["mode"] = "expired"
    ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="nl-NL"); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); route_all(pg); pg.add_init_script(DEMO + SEED)
    log.clear(); pg.goto(base); pg.wait_for_selector(".gate"); pg.wait_for_timeout(500)
    check(pg.locator(".page, .top, .card").count() == 0 and "verlopen" in pg.locator(".gate").inner_text(), "poort: verlopen sessie (ververs mislukt) toont het inlogscherm met melding")
    check(pg.evaluate("localStorage.getItem('track.bingr.session')") is None and not log_hits(), "poort: verlopen sessie wordt gewist, geen Trakt- of TMDB-verkeer")
    AUTH["mode"] = "ok"
    check(not errs, "poort: geen scriptfouten: " + "; ".join(errs[:3]))
    # --- talen: browsertaal, keuze in Instellingen, Arabisch (rechts-naar-links), schil volgt het toestel
    pg, errs = page(1440, 900, locale="de-DE")
    check(pg.evaluate("document.documentElement.lang") == "de" and pg.evaluate("document.documentElement.dir") == "ltr" and "Start" in pg.locator(".side").inner_text(), "taal: browsertaal de-DE geeft Duits")
    pg, errs = page(1440, 900, locale="zh-CN")
    check(pg.evaluate("document.documentElement.lang") == "zh-Hans" and "首页" in pg.locator(".side").inner_text(), "taal: zh-CN geeft Vereenvoudigd Chinees")
    pg, errs = page(1440, 900, locale="ja-JP")
    check(pg.evaluate("document.documentElement.lang") == "en" and "Home" in pg.locator(".side").inner_text(), "taal: onbekende taal valt terug op Engels")
    pg, errs = page(1440, 900, locale="ar-EG")
    check(pg.evaluate("document.documentElement.dir") == "rtl" and pg.evaluate("document.documentElement.lang") == "ar", "Arabisch: dir=rtl en lang=ar")
    sb = pg.locator(".side").bounding_box()
    check(sb["x"] > 1440 / 2 and abs(sb["x"] + sb["width"] - 1440) < 2, "Arabisch: zijbalk staat rechts (gespiegeld)")
    check(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Arabisch: geen horizontale scroll (1440)")
    pg.screenshot(path=f"{out}/d-arabisch.png")
    for hsh in ["agenda", "lijsten", "instellingen"]:
        pg.goto(base + "#" + hsh); pg.wait_for_timeout(600); pg.screenshot(path=f"{out}/d-arabisch-{hsh}.png")
    check(not errs, "Arabisch: geen scriptfouten: " + "; ".join(errs[:3]))
    pg, errs = page(390, 844, locale="ar-SA")
    pg.screenshot(path=f"{out}/m-arabisch.png")
    check(pg.evaluate("document.documentElement.scrollWidth <= innerWidth") and pg.locator(".tabbar").is_visible(), "Arabisch: telefoon zonder horizontale scroll")
    pg.goto(base + "#instellingen"); pg.wait_for_timeout(500); pg.click(".set-row:has-text('اللغة')"); pg.wait_for_selector(".lang-opt"); pg.click(".lang-opt:has-text('Français')"); pg.wait_for_timeout(300)
    check(pg.evaluate("document.documentElement.dir") == "ltr" and pg.evaluate("document.documentElement.lang") == "fr" and "Aujourd" in pg.locator(".tabbar").inner_text(), "taalkeuze: Français zet ltr terug en vertaalt de tabbalk")
    pg.reload(); pg.wait_for_selector(".page .top"); check(pg.evaluate("document.documentElement.lang") == "fr", "taalkeuze blijft na herladen")
    ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="nl-NL"); pg = ctx.new_page()
    route_all(pg); pg.add_init_script(DEMO + SEED); pg.goto(base + "?shell=ios&lang=es#vandaag"); pg.wait_for_selector(".page .top"); pg.wait_for_timeout(500)
    check(pg.evaluate("document.documentElement.lang") == "es" and "Inicio" in pg.title(), "schil: ?lang=es (taal van het toestel) geeft Spaans")
    # --- live-modus met nagebootste Trakt-API (geen netwerk nodig)
    CFG = "window.TRACK_CONFIG={traktClientId:'testclient',supabaseUrl:'https://x.supabase.co',supabaseKey:'sb_publishable_x',siteUrl:'https://track.bingr.online/',version:'1.0.0',build:'7'};"
    iso = lambda d: __import__("datetime").datetime.utcnow().replace(microsecond=0) - __import__("datetime").timedelta(minutes=30) + __import__("datetime").timedelta(days=d)
    show = lambda n, i: {"title": n, "year": 2024, "ids": {"trakt": i, "tmdb": i + 100}, "network": "HBO", "runtime": 50}
    API = {
        "/sync/last_activities": {}, "/sync/watched/movies": [], "/sync/ratings": [{"rating": 9, "rated_at": "2026-11-01T10:00:00Z", "type": "show", "show": show("Beoordeeld", 3)}],
        "/sync/watched/shows": [{"last_watched_at": "2026-11-29T10:00:00Z", "show": show("Livestream", 1)}],
        "/sync/playback/episodes": [{"progress": 40, "episode": {"season": 1, "number": 5, "runtime": 50}, "show": show("Livestream", 1)}],
        "/shows/1/progress/watched": {"aired": 10, "completed": 4, "next_episode": {"season": 1, "number": 5, "title": "Vijf", "ids": {}}},
        "/shows/5/ratings": json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ratings_nocturne.json"))),
        "/shows/5/seasons": [{"number": 0, "rating": 5}, {"number": 1, "rating": 8.2, "votes": 100, "episode_count": 2}],
        "/shows/5/seasons/1": [{"season": 1, "number": 1, "title": "Eerste", "rating": 8.0, "votes": 10}, {"season": 1, "number": 2, "title": "Tweede", "rating": 8.9, "votes": 12}],
        "/shows/5/seasons/1/ratings": {"rating": 8.2, "votes": 500, "distribution": {"10": 5, "9": 3}},
        "/shows/5/seasons/1/episodes/2/ratings": {"rating": 8.9, "votes": 77, "distribution": {"10": 9}},
        "/users/hidden/dropped": [], "/users/hidden/progress_watched": [],
        "/sync/watchlist": [{"type": "show", "show": show("Kijklijstserie", 2)}], "/sync/history": [{"watched_at": "2026-11-29T20:00:00Z", "episode": {"season": 1, "number": 4, "title": "Vier"}, "show": show("Livestream", 1)}],
        "/users/me/stats": {"movies": {"watched": 5, "minutes": 600}, "shows": {"watched": 3}, "episodes": {"watched": 40, "minutes": 2000}, "ratings": {"total": 9}, "network": {"friends": 0}},
        "/users/me/lists": [{"name": "Favorieten", "item_count": 1, "ids": {"trakt": 77}}], "/shows/trending": [{"watchers": 9, "show": show("Trendserie", 5)}],
    }
    posted = []
    def trakt(route):
        r = route.request; h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
        if r.method == "OPTIONS": return route.fulfill(status=204, headers=h)
        path = r.url.split("trakt.tv")[1].split("?")[0]; auth_host = "auth.trakt.tv" in r.url
        if r.method == "POST": posted.append((path, r.post_data))
        if path.startswith("/oauth/device/code"):
            return route.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps({"device_code": "DEVICECODE1", "user_code": "ABCD1234", "verification_url": "https://trakt.tv/activate", "expires_in": 600, "interval": 1}))
        if path.startswith("/oauth/device/token"):
            DEV["polls"] += 1
            if DEV["polls"] < 2: return route.fulfill(status=400, headers=h, content_type="application/json", body="{}")
            return route.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps({"access_token": "OWN", "refresh_token": "OWNREFRESH", "expires_in": 7200, "created_at": int(__import__("time").time())}))
        if path.startswith("/oauth/token"):
            if not auth_host: return route.fulfill(status=404, headers=h, content_type="application/json", body="{}")   # OAuth hoort op auth.trakt.tv
            return route.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps({"access_token": "AT", "refresh_token": "RT", "expires_in": 7200, "created_at": int(__import__("time").time())}))
        if path.startswith("/calendars/my/shows"):
            return route.fulfill(status=200, headers=h, content_type="application/json", body=json.dumps([{"first_aired": iso(0).isoformat() + "Z", "episode": {"season": 1, "number": 5, "title": "Vijf", "ids": {}}, "show": show("Livestream", 1)}]))
        body = API.get(path)
        if body is None and path.startswith("/shows/trending"): body = API["/shows/trending"]
        route.fulfill(status=200 if body is not None else 404, headers=h, content_type="application/json", body=json.dumps(body if body is not None else {}))
    def live_page(w, h, url="", seed=True, onb=False, locale="nl-NL", down=False, noflag=False, noprofile=False, splash=None, raw=False):
        ctx = b.new_context(viewport={"width": w, "height": h}, locale=locale)
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        def other(r):
            u = r.request.url
            if "image.tmdb.org" in u: return r.fulfill(status=200, content_type="image/png", body=STILL if "/w780/" in u else POSTER)
            if "bingrtv.bingr.online" in u: return r.fulfill(status=200, content_type="image/png", body=STILL if "sc" in u or "Deel" in u else POSTER)
            if "/functions/v1/title-meta" in u:
                hd = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
                if r.request.method == "OPTIONS": return r.fulfill(status=204, headers=hd)
                return r.fulfill(status=200, headers=hd, content_type="application/json", body=json.dumps({"poster": "/p1.jpg", "backdrop": "/b1.jpg", "overview": {"nl": "Omschrijving."}}))
            if "supabase.co" in u: return supa(r)
            return r.continue_() if u.startswith(site) else r.abort()
        pg.route("**/*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=CFG) if r.request.url.endswith("/config.js") else (r.abort() if down else trakt(r)) if ("api.trakt.tv" in r.request.url or "auth.trakt.tv" in r.request.url) else other(r))
        pg.add_init_script(SEED)
        if onb: pg.add_init_script("if (!sessionStorage.getItem('t.once')) { sessionStorage.setItem('t.once','1'); delete window.TRACK_SPLASH_MS; localStorage.removeItem('track.onboarded'); localStorage.removeItem('track.bingr.session'); }")   # eerste start; bij herladen blijft de vlag
        if seed:
            pg.add_init_script("localStorage.setItem('track.v2." + UID + ".p1.session', JSON.stringify({access_token:'AT',refresh_token:'RT',expiresAt:Date.now()+86400000,clientID:'testclient',own:true}))")
        if noflag: pg.add_init_script("localStorage.removeItem('track.onboarded');")
        if noprofile: pg.add_init_script("localStorage.removeItem('track.bingr.profile');")
        if splash is not None: pg.add_init_script("window.TRACK_SPLASH_MS=%d;" % splash)
        pg.goto(base + url)
        if onb or raw: return pg, errs
        pg.wait_for_selector(".page .top"); pg.wait_for_timeout(1100)
        return pg, errs
    BTRAKT["mode"] = "linked"
    pg, errs = live_page(390, 844)
    check(pg.locator("#sec-verder .card-txt b").first.inner_text() == "Livestream", "live: Verder kijken uit Trakt")
    check("S1 • A5 - Vijf" in pg.locator("#sec-verder .card-txt").first.inner_text(), "live: aflevering en titel onder de kaart")
    check("6 over • 4 u, 40 m" in pg.locator("#sec-verder .pills").first.inner_text() and "50 m" in pg.locator("#sec-verder .pills").first.inner_text(), "live: pillen met duur en resterende afleveringen/tijd")
    check(pg.locator(".note:has-text('Voorbeeldgegevens')").count() == 0, "live: geen voorbeeldbanner")
    pg.wait_for_timeout(600)
    check(pg.evaluate("document.querySelector('#sec-verder .card.land .art img')?.src || ''").endswith("/w780/b1.jpg"), "live: liggende kaart toont de still (backdrop) van TMDB")
    check(pg.evaluate("document.querySelector('#sec-beginnen .card.post .art img')?.src || ''").endswith("/w342/p1.jpg"), "live: staande kaart toont de poster van TMDB")
    pg.screenshot(path=f"{out}/m-live-vandaag.png")
    check(pg.locator("#sec-kalender .card").count() == 1 and "Vandaag" in pg.locator("#sec-kalender .pills").inner_text(), "live: Kalender uit Trakt met dagbadge")
    pg.click('.tabbar a[data-tab="agenda"]'); pg.wait_for_timeout(700)
    check(pg.locator(".row:has-text('Livestream')").count() >= 1, "live: agenda toont aflevering")
    pg.locator(".row .check").first.click(); pg.wait_for_timeout(2500)
    check(any(p == "/sync/history" and "Livestream" not in (d or "") and '"number":5' in (d or "") for p, d in posted), "live: gezien gaat via de wachtrij naar Trakt /sync/history")
    pg.click('.tabbar a[data-tab="ontdekken"]'); pg.wait_for_timeout(600)
    check("Trendserie" in pg.locator("#sec-trending").inner_text(), "live: Ontdekken toont trending")
    pg.locator("#sec-trending .card-art").first.click(); pg.wait_for_selector(".sheet .rt"); pg.wait_for_timeout(700)
    check(pg.locator(".sheet .bingr-tag").count() == 1, "bingr: label In Bingr bij titel uit de Bingr-bibliotheek")
    rt = pg.locator(".sheet .rt")
    check("8.5" in rt.inner_text() and "751" in rt.inner_text(), "ratings: Trakt-score en stemmen")
    check(rt.locator(".rt-row").count() == 10, "ratings: verdeling met 10 balken")
    txt = rt.inner_text()
    check("TMDB" in txt and "7.6" in txt and "IMDb" in txt and "Metascore" in txt and "70" in txt and "84%" in txt and "60%" in txt and "MyAnimeList" not in txt, "ratings: externe bronnen, lege (null) verborgen")
    check(rt.locator(".rt-chip").count() == 2, "ratings: serie plus seizoen 1 (specials weg)")
    rt.locator(".rt-chip").nth(1).click(); pg.wait_for_selector(".sheet .rt-ep"); pg.wait_for_timeout(400)
    check("8.2" in pg.locator(".sheet .rt").inner_text() and pg.locator(".sheet .rt-ep").count() == 2, "ratings: seizoen met afleveringen")
    pg.locator(".sheet .rt-ep").nth(1).click(); pg.wait_for_timeout(500)
    check("8.9" in pg.locator(".sheet .rt-score").inner_text(), "ratings: aflevering toont eigen score")
    pg.screenshot(path=f"{out}/m-live-ratings.png")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    pg.click('.tabbar a[data-tab="lijsten"]'); pg.wait_for_timeout(600)
    check("Kijklijstserie" in pg.locator(".page").inner_text(), "live: kijklijst")
    pg.screenshot(path=f"{out}/m-live-lijsten.png")
    for seg, want in [("Geschiedenis", "S1 • A4"), ("Beoordelingen", "★ 9"), ("Statistieken", "Kijktijd"), ("Mijn lijsten", "Favorieten")]:
        pg.click(f'.chip:has-text("{seg}")'); pg.wait_for_timeout(500)
        check(want in pg.locator(".page").inner_text(), f"live: {seg} toont {want}")
    pg.click('.tabbar a[data-tab="instellingen"]'); pg.wait_for_timeout(300)
    check("Gekoppeld" in pg.locator('[data-trakt-value]').inner_text(), "live: Trakt gekoppeld (eigen login) in Instellingen")
    check(not errs, "live: geen scriptfouten: " + "; ".join(errs[:3]))
    # Kijklijst met Trakt gekoppeld: Trakt én Mijn lijst van Bingr tegelijk, met teksten die beide noemen
    P1["doc"] = None; PUTS.clear(); posted.clear()
    pg, errs = live_page(1280, 800, "#ontdekken")
    pg.wait_for_selector("#sec-trending .card"); pg.locator("#sec-trending .card").first.hover()
    pg.locator("#sec-trending .kebab").first.click(); pg.wait_for_selector(".menu .m-item")
    items = [x.strip() for x in pg.locator(".menu .m-item").all_inner_texts()]
    check("Van kijklijst en Mijn lijst halen" in items, "mijn lijst: menu noemt kijklijst en Mijn lijst (titel staat al in Mijn lijst)")
    pg.locator('.menu .m-item:has-text("Van kijklijst en Mijn lijst halen")').click(); pg.wait_for_timeout(2800)
    check(any(p == "/sync/watchlist/remove" for p, d in posted), "mijn lijst: Trakt-watchlist wordt ook bijgewerkt")
    p1 = [d for sec, d in PUTS if sec == "profile.p1"]
    check(len(p1) == 1 and not p1[0]["myList"], "mijn lijst: en Mijn lijst van Bingr, in dezelfde actie")
    pg.locator("#sec-trending .card").first.hover(); pg.locator("#sec-trending .kebab").first.click(); pg.wait_for_selector(".menu .m-item")
    check("Aan kijklijst en Mijn lijst" in [x.strip() for x in pg.locator(".menu .m-item").all_inner_texts()], "mijn lijst: daarna staat er Aan kijklijst en Mijn lijst")
    pg.keyboard.press("Escape")
    check(not errs, "mijn lijst: geen scriptfouten (met Trakt): " + "; ".join(errs[:3]))
    P1["doc"] = None
    # Trakt is niet meer gedeeld met Bingr: een (verlopen) tokenpaar in het Bingr-account wordt NIET overgenomen, niet ververst en nooit teruggeschreven
    posted.clear(); PUTS.clear(); BTRAKT["mode"] = "expired"
    pg, errs = live_page(390, 844, "?shell=ios#instellingen", seed=False)
    pg.wait_for_timeout(4500)
    check(not any(p.startswith("/oauth/token") for p, d in posted), "eigen login: tokenpaar uit het Bingr-account wordt niet gebruikt of ververst")
    check(not [1 for sec, d in PUTS if sec == "connections"], "eigen login: Track schrijft niets terug in connections van Bingr")
    check("Niet gekoppeld" in pg.locator('[data-trakt-value]').inner_text(), "eigen login: zonder eigen koppeling staat Track op niet gekoppeld")
    # koppelen met een apparaatcode (alleen als Bingr de Trakt-sleutels van het account geeft)
    pg, errs = live_page(390, 844, "?shell=ios#instellingen", seed=False)
    pg.wait_for_timeout(1500)
    pg.click('.set-row:has-text("Trakt")'); pg.wait_for_selector(".sheet"); pg.wait_for_timeout(500)
    pg.click('.sheet button:has-text("Koppel Trakt")'); pg.wait_for_selector(".sheet .usercode")
    check(pg.locator(".sheet .usercode").inner_text() == "ABCD1234" and pg.locator('.sheet a[href="https://trakt.tv/activate"]').count() == 1, "eigen login: code en link naar trakt.tv/activate getoond")
    pg.locator('[data-trakt-value]:text-is("Gekoppeld")').wait_for(timeout=15000)
    check(DEV["polls"] >= 2 and not [1 for sec, d in PUTS if sec == "connections"], "eigen login: gekoppeld met een eigen code, niets naar Bingr geschreven")
    check(pg.locator('[data-rate]').count() == 1 and pg.locator('[data-rate]').get_attribute("href") == "https://apps.apple.com/nl/app/id6839515804?action=write-review", "instellingen: knop Beoordeel BingrTrack naar de App Store (iOS-schil)")
    check(not errs, "bingr: geen scriptfouten: " + "; ".join(errs[:3]))
    BTRAKT["mode"] = "none"; PUTS.clear()
    pg, errs = live_page(390, 844, "?shell=ios#ontdekken", seed=False)
    pg.wait_for_selector("#sec-trending .card-art"); pg.locator("#sec-trending .card-art").first.click(); pg.wait_for_selector(".sheet .actions")
    pg.wait_for_selector(".sheet .rt"); check("8.5" in pg.locator(".sheet .rt").inner_text(), "bingr: beoordelingen werken zonder Trakt-koppeling")
    # Kijklijst zonder Trakt werkt via Mijn lijst van Bingr: de titel staat er al (server-sleutel via catalogmeta), uitzetten haalt hem weg, aanzetten schrijft de TMDB-titel
    wl = pg.locator(".sheet .actions button[aria-pressed]").first
    check(wl.inner_text().strip() == "✓ In Mijn lijst" and wl.get_attribute("aria-pressed") == "true", "mijn lijst: titel uit Mijn lijst toont ✓ In Mijn lijst (zonder Trakt)")
    PUTS.clear(); wl.click(); pg.wait_for_timeout(900)
    check(pg.locator(".sheet").count() == 1 and pg.locator('.sheet a[href="https://bingr.online/account/"]').count() == 0, "mijn lijst: zonder Trakt geen koppelmelding bij Kijklijst")
    p1 = [d for sec, d in PUTS if sec == "profile.p1"]
    check(len(p1) == 1 and not p1[0]["myList"] and "srv|s9" in p1[0]["removed"]["myList"] and p1[0]["watched"], "mijn lijst: uitzetten haalt de server-sleutel weg (rest van het profiel blijft)")
    check(wl.inner_text().strip() == "+ Aan Mijn lijst" and wl.get_attribute("aria-pressed") == "false", "mijn lijst: knop wordt + Aan Mijn lijst")
    PUTS.clear(); wl.click(); pg.wait_for_timeout(900)
    p1 = [d for sec, d in PUTS if sec == "profile.p1"]
    check(len(p1) == 1 and [e["id"].split("|")[1] for e in p1[0]["myList"]] == ["tmdb-tv-105"] and p1[0]["myList"][0]["id"].split("|")[0], "mijn lijst: aanzetten schrijft <server>|tmdb-tv-105")
    check(wl.inner_text().strip() == "✓ In Mijn lijst", "mijn lijst: knop toont meteen ✓ In Mijn lijst")
    P1["fail"] = True; PUTS.clear(); wl.click(); pg.wait_for_timeout(900)
    check("Mijn lijst in Bingr is nog niet bijgewerkt" in pg.locator("#toast").inner_text(), "mijn lijst: bij een Bingr-fout een korte melding")
    check(wl.inner_text().strip() == "+ Aan Mijn lijst", "mijn lijst: weergave blijft de gekozen stand tonen tijdens het wachten")
    P1["fail"] = False; pg.evaluate("window.dispatchEvent(new Event('online'))"); pg.wait_for_timeout(1500)
    p1 = [d for sec, d in PUTS if sec == "profile.p1"]
    check(len(p1) == 1 and not p1[0]["myList"] and any(k.endswith("|tmdb-tv-105") for k in p1[0]["removed"]["myList"]), "mijn lijst: wachtrij wordt opnieuw geprobeerd zodra het weer kan")
    pg.keyboard.press("Escape"); pg.keyboard.press("Escape")
    pg.goto(pg.url.split("#")[0] + "#instellingen"); pg.wait_for_timeout(600)
    check("Niet gekoppeld" in pg.locator('[data-trakt-value]').inner_text(), "bingr: zonder koppeling in Bingr staat Track op niet gekoppeld")
    check(not [1 for sec, d in PUTS if sec == "connections" and d and d.get("trakt") is None], "bingr: Track schrijft nooit trakt:null naar Bingr")
    check(not errs, "bingr: geen scriptfouten (niet gekoppeld): " + "; ".join(errs[:3]))
    # ---- onboarding: eerste start, overslaan, taal, offline-terugval ----
    BTRAKT["mode"] = "none"
    pg, errs = live_page(390, 844, "", seed=False, onb=True)
    pg.wait_for_selector(".onb-splash"); pg.screenshot(path=f"{out}/m-onb-splash.png")
    check("BINGR" in pg.locator(".onb-splash").inner_text() and "Track" in pg.locator(".onb-splash").inner_text(), "onboarding: splash toont BINGR | Track")
    pg.wait_for_selector(".onb-page.p1 .onb-btn.primary", timeout=4000)
    check(pg.locator(".onb-splash").count() == 0, "onboarding: splash verdwijnt na 1,5 seconde")
    pg.wait_for_timeout(1500)
    check(pg.locator(".onb-page.p1 .onb-cover").count() == 3, "onboarding: Welkom 1 heeft drie coverkaarten")
    check(pg.locator(".onb-page.p1 .onb-cover img").count() >= 1, "onboarding: echte cover van de populairste serie geladen tijdens het draaien")
    check("De metgezel van Bingr" in pg.locator(".onb-page.p1").inner_text(), "onboarding: Nederlands volgt het apparaat")
    pg.screenshot(path=f"{out}/m-onb-1.png")
    pg.click(".onb-page.p1 .onb-btn.primary"); pg.wait_for_timeout(500)
    check(pg.locator(".onb-page.p2").is_visible() and "Voorbeeld" in pg.locator(".onb-page.p2").inner_text() and "Trendserie" in pg.locator(".onb-page.p2").inner_text(), "onboarding: Welkom 2 toont dezelfde titels, gemarkeerd als voorbeeld")
    pg.screenshot(path=f"{out}/m-onb-2.png")
    pg.click(".onb-page.p2 .onb-btn.primary"); pg.wait_for_timeout(500)
    join = pg.locator(".onb-page.p3 a.onb-btn.primary")
    check(join.get_attribute("href") == "https://trakt.tv/auth/join", "onboarding: Welkom 3 opent trakt.tv/auth/join")
    pg.screenshot(path=f"{out}/m-onb-3.png")
    tiles = pg.locator(".onb-page.p3 img.onb-tile")
    check(tiles.count() == 2 and tiles.first.get_attribute("src") == "trakt-logomark.svg" and tiles.first.evaluate("e => e.complete && e.naturalWidth > 0"), "onboarding: Welkom 3 toont het Trakt-logomark naast het Track-icoon")
    bx = [tiles.nth(i).bounding_box() for i in (0, 1)]
    check(abs(bx[0]["width"] - bx[1]["width"]) < 1 and abs(bx[0]["height"] - bx[1]["height"]) < 1, "onboarding: beide tegels even groot")
    pg.click(".onb-page.p3 button.onb-btn"); pg.wait_for_timeout(500)
    check(pg.locator(".onb-page.p4 a.onb-btn.primary").get_attribute("href") == "https://bingr.online/account/" and pg.locator(".onb-page.p4 .onb-step").count() == 3, "onboarding: Welkom 4 met drie stappen en Open Bingr")
    pg.screenshot(path=f"{out}/m-onb-4.png")
    pg.click(".onb-page.p4 button.onb-btn"); pg.wait_for_selector(".gate")
    check(pg.locator(".onb").count() == 0 and "Inloggen met Bingr" in pg.locator(".gate").inner_text(), "onboarding: Later gaat naar Inloggen met Bingr")
    pg.screenshot(path=f"{out}/m-onb-login.png")
    check(pg.evaluate("localStorage.getItem('track.onboarded')") == "1", "onboarding: vlag gezet na afronden")
    pg.reload(); pg.wait_for_selector(".gate, .page .top"); pg.wait_for_timeout(500)
    check(pg.locator(".onb").count() == 0, "onboarding: niet opnieuw bij de volgende start")
    check(not errs, "onboarding: geen scriptfouten: " + "; ".join(errs[:3]))
    # overslaan en opnieuw bekijken via Instellingen
    pg, errs = live_page(390, 844, "", seed=False, onb=True)
    pg.wait_for_selector(".onb-page.p1 .onb-skip", timeout=4000); pg.click(".onb-page.p1 .onb-skip"); pg.wait_for_selector(".gate")
    check(pg.evaluate("localStorage.getItem('track.onboarded')") == "1" and pg.locator(".onb").count() == 0, "onboarding: Overslaan sluit af en onthoudt dat")
    BTRAKT["mode"] = "linked"
    pg, errs = live_page(390, 844, "#instellingen")
    pg.click('.set-row:has-text("Introductie opnieuw bekijken")'); pg.wait_for_selector(".onb-page.p1")
    check(pg.locator(".onb-splash").count() == 0, "onboarding: opnieuw bekijken slaat de splash over")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    check(pg.locator(".onb").count() == 0 and pg.locator(".page .top").count() == 1, "onboarding: opnieuw bekijken sluit terug naar Instellingen")
    # taal volgt het apparaat
    BTRAKT["mode"] = "none"
    for loc, want in [("de-DE", "Der Begleiter von Bingr"), ("ar-EG", "رفيق Bingr"), ("zh-CN", "Bingr 的伙伴")]:
        pg, errs = live_page(390, 844, "", seed=False, onb=True, locale=loc)
        pg.wait_for_selector(".onb-page.p1", timeout=4000)
        check(want in pg.locator(".onb-page.p1").inner_text(), f"onboarding: taal {loc}")
        if loc == "ar-EG":
            check(pg.evaluate("document.documentElement.dir") == "rtl", "onboarding: Arabisch loopt van rechts naar links")
            pg.click(".onb-page.p1 .onb-btn.primary"); pg.wait_for_timeout(500)
            check(pg.locator(".onb-page.p2").is_visible(), "onboarding: Volgende werkt ook rechts-naar-links")
    # offline: neutrale verloopkaarten, geen kapotte afbeeldingen, flow blijft werken
    pg, errs = live_page(390, 844, "", seed=False, onb=True, down=True)
    pg.wait_for_selector(".onb-page.p1", timeout=4000); pg.wait_for_timeout(1500)
    check(pg.locator(".onb-page.p1 .onb-cover").count() == 3 and pg.locator(".onb-page.p1 .onb-cover img").count() == 0, "onboarding offline: drie neutrale verloopkaarten zonder afbeeldingen")
    pg.screenshot(path=f"{out}/m-onb-offline.png")
    pg.click(".onb-page.p1 .onb-btn.primary"); pg.wait_for_timeout(500)
    check(pg.locator(".onb-page.p2").is_visible() and "Trendserie" not in pg.locator(".onb-page.p2").inner_text(), "onboarding offline: Welkom 2 werkt zonder titels")
    pg.click(".onb-page.p2 .onb-skip"); pg.wait_for_selector(".gate")
    check(not errs, "onboarding offline: geen scriptfouten: " + "; ".join(errs[:3]))

    # ---- build 16: splash bij elke start, welkomstpagina's eenmalig, één profiel direct, native voorkeuren, Kijklijst zonder Trakt, landingspagina ----
    BTRAKT["mode"] = "none"
    pg, errs = live_page(390, 844, "", seed=True, noflag=True)
    check(pg.locator(".onb").count() == 0 and pg.evaluate("localStorage.getItem('track.onboarded')") == "1", "build 16: al ingelogd zonder welkomstvlag (iOS na herstart) -> geen welkomstpagina's, vlag wordt gezet")
    check(not errs, "build 16: geen scriptfouten (ingelogd zonder vlag): " + "; ".join(errs[:3]))
    pg, errs = live_page(390, 844, "", seed=True, raw=True, splash=900)
    pg.wait_for_selector(".onb-splash")
    check(pg.locator(".onb-page").count() == 0 and pg.locator(".onb-splash .wm-logo").inner_text() == "BINGR" and pg.locator(".onb-splash .wm-tag").inner_text() == "Track", "build 16: elke start eerst het splashscreen met BINGR | Track, zonder welkomstpagina's")
    pg.wait_for_selector(".page .top")
    check(pg.locator(".onb").count() == 0, "build 16: het splashscreen verdwijnt daarna vanzelf")
    ONE_PROFILE["on"] = True
    pg, errs = live_page(390, 844, "", seed=True, noprofile=True)
    check(pg.locator(".picker").count() == 0 and pg.locator(".page .top").count() == 1, "build 16: één profiel -> direct geopend, geen profielkeuze")
    ONE_PROFILE["on"] = False
    pg, errs = live_page(390, 844, "", seed=True, noprofile=True, raw=True)
    pg.wait_for_selector(".picker .pcell")
    check(pg.locator(".picker .pcell").count() == 2, "build 16: twee profielen -> wel de profielkeuze")
    # Kijklijst zonder Trakt-koppeling toont Mijn lijst van het Bingr-profiel
    P1["doc"] = None   # terug naar het beginprofiel van de nepserver (Mijn lijst: srv|s9 = Trendserie)
    pg, errs = live_page(390, 844, "#lijsten/kijklijst")
    pg.wait_for_timeout(1500)
    check("Trendserie" in pg.locator("#main").inner_text(), "build 16: zonder Trakt toont de Kijklijst Mijn lijst van Bingr")
    check(not errs, "build 16: geen scriptfouten (Kijklijst zonder Trakt): " + "; ".join(errs[:3]))
    # build 229: BingrTV zonder Trakt-koppeling: Kijklijst, Verder kijken, Geschiedenis, Bibliotheek, detail met seizoenen, gezien per aflevering, Kijklijst-knop
    P1["doc"] = {"extra": {"a": 1}, "myList": [{"id": "bingrtv|bingrtv:" + BS1.upper(), "at": "2026-12-01T10:00:00Z"}],
        "watched": [{"id": "bingrtv|bingrtv:" + BE1, "at": "2026-12-02T10:00:00Z"}],
        "progress": {"bingrtv:" + BE2: {"position": 600, "duration": 1800, "fraction": 0.33, "updatedAt": "2026-12-06T10:00:00Z", "title": "Kerstreeks S1 E2", "playlistID": "bingrtv", "show": BS1, "season": 1, "episode": 2}}}
    log.clear(); PUTS.clear()
    pg, errs = live_page(390, 844, "#vandaag"); pg.wait_for_timeout(1500)
    verder = pg.locator("#sec-verder").inner_text()
    check("Kerstreeks" in verder and "S1 • A2" in verder and "20 min over" in verder, "btv: Vandaag, Verder kijken toont Kerstreeks S1 • A2 met 20 min over (zonder Trakt) [" + verder.replace("\n", " | ")[:90] + "]")
    check(pg.locator("#sec-verder .card .bingr-lbl").first.inner_text() == "BingrTV", "btv: kaart heeft het label BingrTV")
    check(pg.locator("#sec-verder .card img").count() >= 1, "btv: kaart toont de cover van BingrTV")
    pg.screenshot(path=f"{out}/m-btv-vandaag.png")
    pg.goto(base + "#lijsten/kijklijst"); pg.wait_for_timeout(1200)
    check("Kerstreeks" in pg.locator("#main").inner_text(), "btv: Kijklijst toont de serie uit Mijn lijst (sleutel met hoofdletters)")
    pg.goto(base + "#lijsten/geschiedenis"); pg.wait_for_timeout(1200)
    hist = pg.locator("#main").inner_text()
    check("Kerstreeks" in hist and "Deel 2" in hist and "Deel 1" in hist, "btv: Geschiedenis toont afleveringen uit watched en progress")
    pg.goto(base + "#lijsten/bibliotheek"); pg.wait_for_timeout(1200)
    check("Kerstreeks" in pg.locator("#main").inner_text(), "btv: Bibliotheek toont de serie")
    check(not [u for u in log if "trakt.tv" in u or "title-meta" in u or "tmdb.org" in u], "btv: geen verzoeken naar Trakt, TMDB of title-meta")
    pg.goto(base + "#lijsten/kijklijst"); pg.wait_for_timeout(1000)
    pg.locator(".rows .row-main", has_text="Kerstreeks").first.click(); pg.wait_for_selector(".sheet .btv-ep"); pg.wait_for_timeout(400)
    pg.screenshot(path=f"{out}/m-btv-detail.png")
    sheet = pg.locator(".sheet").inner_text()
    check("Kerstreeks" in sheet and "BingrTV" in sheet and "Een reeks over kerst" in sheet and "Afleveringen: 3" in sheet, "btv: detail met titel, beschrijving en aantal afleveringen")
    check(pg.locator(".sheet .rt-chip").count() == 2 and pg.locator(".sheet .btv-ep").count() == 2, "btv: twee seizoenen, seizoen 1 toont twee afleveringen")
    check(pg.locator(".sheet .btv-ep .check").nth(0).get_attribute("aria-pressed") == "true" and pg.locator(".sheet .btv-ep .check").nth(1).get_attribute("aria-pressed") == "false", "btv: aflevering 1 staat op gezien, aflevering 2 niet")
    check(pg.locator(".sheet .next b").inner_text().startswith("S1 • A2"), "btv: volgende aflevering is S1 • A2")
    pg.locator(".sheet .btv-ep .check").nth(1).click(); pg.wait_for_timeout(1200)
    p1 = [d for sec, d in PUTS if sec == "profile.p1"]
    check(len(p1) == 1 and any(e["id"] == "bingrtv|bingrtv:" + BE2 for e in p1[0]["watched"]) and "bingrtv:" + BE2 not in p1[0].get("progress", {}) and p1[0]["extra"] == {"a": 1}, "btv: gezien schrijft watched, haalt de voortgang weg en laat de rest staan")
    check(pg.locator(".sheet .btv-ep .check").nth(1).get_attribute("aria-pressed") == "true", "btv: aflevering 2 toont meteen gezien")
    pg.locator(".sheet .rt-chip").nth(1).click(); pg.wait_for_timeout(300)
    check(pg.locator(".sheet .btv-ep").count() == 1 and "Deel 3" in pg.locator(".sheet .btv-ep").inner_text(), "btv: seizoen 2 toont aflevering Deel 3")
    wl = pg.locator('.sheet .actions button').first
    check(wl.inner_text().strip() == "✓ In Mijn lijst", "btv: knop toont ✓ In Mijn lijst")
    PUTS.clear(); wl.click(); pg.wait_for_timeout(1200)
    p1 = [d for sec, d in PUTS if sec == "profile.p1"]
    check(len(p1) == 1 and not p1[0]["myList"] and "bingrtv|bingrtv:" + BS1.upper() in p1[0]["removed"]["myList"], "btv: uitzetten haalt de serie uit myList en zet hem in removed.myList")
    check(wl.inner_text().strip() == "+ Aan Mijn lijst", "btv: knop wordt + Aan Mijn lijst")
    PUTS.clear(); wl.click(); pg.wait_for_timeout(1200)
    p1 = [d for sec, d in PUTS if sec == "profile.p1"]
    check(len(p1) == 1 and [e["id"] for e in p1[0]["myList"]] == ["bingrtv|bingrtv:" + BS1], "btv: aanzetten schrijft bingrtv|bingrtv:<uuid> in myList (zonder Trakt-id)")
    check(pg.locator(".sheet a[href*='titel/?btv=']").count() == 1, "btv: Open in Bingr gaat naar bingr.online/titel/?btv=<uuid>")
    check(not errs, "btv: geen scriptfouten: " + "; ".join(errs[:3]))
    # build 230: vaste rij BingrTV in Vandaag (onderaan) en Ontdekken, ook als er niets in Mijn lijst staat
    P1["doc"] = {"myList": [], "watched": [], "progress": {}}
    pg, errs = live_page(390, 844, "#vandaag"); pg.wait_for_timeout(1500)
    check(pg.locator("#sec-btv").count() == 1 and "BingrTV" in pg.locator("#sec-btv h2").inner_text(), "btv: Vandaag toont de rij BingrTV zonder dat de serie in Mijn lijst staat")
    check(pg.evaluate("[...document.querySelectorAll('.shelf')].pop().id") == "sec-btv", "btv: de rij BingrTV staat onderaan Vandaag")
    names = pg.locator("#sec-btv .card").all_inner_texts()
    check(any("Kerstreeks" in n for n in names) and any("Losse film" in n for n in names) and not any("Alleen live" in n for n in names), "btv: rij toont alle zichtbare series, niet de video die alleen Live TV is [" + " | ".join(n.replace("\n", " ") for n in names)[:80] + "]")
    check(pg.locator("#sec-btv .card img").count() >= 1 and pg.locator("#sec-btv .card .check.mark").count() == len(names), "btv: tegels hebben poster en de + Kijklijst-knop")
    pg.locator("#sec-btv .card-art", has_text="").first.click(); pg.wait_for_selector(".sheet .btv-ep")
    check("Kerstreeks" in pg.locator(".sheet").inner_text() or "Losse film" in pg.locator(".sheet").inner_text(), "btv: een tegel opent de BingrTV-detailpagina")
    pg, errs = live_page(390, 844, "#ontdekken"); pg.wait_for_timeout(1500)
    check(pg.locator("#sec-btv").count() == 1 and pg.evaluate("[...document.querySelectorAll('#main .shelf')].pop().id") == "sec-btv", "btv: Ontdekken toont de rij BingrTV [" + pg.evaluate("location.hash + ' ' + [...document.querySelectorAll('.shelf')].map(x => x.id).join()") + "]")
    pg.screenshot(path=f"{out}/m-btv-ontdekken.png")
    check(not errs, "btv: geen scriptfouten in de rij BingrTV: " + "; ".join(errs[:3]))
    # terug naar het beginprofiel van de nepserver
    P1["doc"] = None
    # native voorkeuren (iOS-schil: niet-persistente opslag)
    def bridge_page(prefs):
        ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="nl-NL"); bp = ctx.new_page(); berrs = []
        bp.on("pageerror", lambda e: berrs.append(str(e)))
        bp.route("**/*", lambda r: r.continue_() if r.request.url.startswith(site) else r.abort())
        bp.add_init_script("window.TRACK_SPLASH_MS=0; window.__calls=[]; window.TrackNative={send:function(j){var m=JSON.parse(j);window.__calls.push(m);var v=null;if(m.action==='config')v={prefs:%s};else if(m.action==='setPref')v=true;else{setTimeout(function(){window.reply(m.id,{error:'geen'})},0);return}setTimeout(function(){window.reply(m.id,{value:v})},0)}};" % json.dumps(prefs))
        bp.goto(base + "?shell=ios"); return bp, berrs
    bp, berrs = bridge_page({"track.onboarded": "1"})
    bp.wait_for_selector(".gate")
    check(bp.locator(".onb-page").count() == 0, "build 16: de schil meldt de welkomstvlag -> geen welkomstpagina's (ook met lege webopslag)")
    check(not berrs, "build 16: geen scriptfouten met schil-voorkeuren: " + "; ".join(berrs[:3]))
    bp, berrs = bridge_page({})
    bp.wait_for_selector(".onb-page.p1 .onb-skip"); bp.click(".onb-page.p1 .onb-skip"); bp.wait_for_selector(".gate")
    calls = bp.evaluate("window.__calls")
    check(any(c.get("action") == "setPref" and c.get("key") == "track.onboarded" and c.get("value") == "1" for c in calls), "build 16: de welkomstvlag wordt naar de schil geschreven (setPref)")
    bp, berrs = bridge_page({"track.onboarded": "1", "track.bingr.profile": "p9"})
    bp.wait_for_selector(".gate")
    check(bp.evaluate("localStorage.getItem('track.bingr.profile')") == "p9", "build 16: het laatst gekozen profiel komt uit de schil-voorkeuren")
    # landingspagina
    ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="nl-NL"); lp = ctx.new_page(); lerrs = []
    lp.on("pageerror", lambda e: lerrs.append(str(e)))
    lp.route("**/*", lambda r: r.continue_() if r.request.url.startswith(site) else r.abort())
    lp.goto(site); lp.wait_for_selector("h1")
    check("BingrTrack" in lp.title() and lp.locator("h1").inner_text().startswith("Alles wat je kijkt"), "landing: titel en kop in het Nederlands")
    check(lp.locator('a[href="app.html"]:visible').count() >= 2 and "Kijk online" in lp.locator(".top .btn").inner_text(), "landing: 'Kijk online' leidt naar de app")
    check(lp.evaluate("document.documentElement.scrollWidth") <= 390, "landing: geen horizontaal scrollen op 390 px")
    lp.screenshot(path=f"{out}/m-landing.png", full_page=True)
    lp.click('.lang button[data-set="en"]')
    check(lp.evaluate("document.documentElement.lang") == "en" and "Open online" in lp.locator(".top .btn").inner_text() and lp.locator("h1").inner_text().startswith("Everything you watch"), "landing: taalknop zet alles op Engels")
    lp.set_viewport_size({"width": 1280, "height": 900}); lp.screenshot(path=f"{out}/d-landing.png", full_page=True)
    lp.goto(site + "?shell=android#vandaag"); lp.wait_for_url("**/app.html**")
    check("shell=android" in lp.url and lp.url.endswith("#vandaag"), "landing: ?shell=android (oude installs) gaat door naar app.html")
    check(not lerrs, "landing: geen scriptfouten: " + "; ".join(lerrs[:3]))
    b.close()
print("\nGeslaagd" if not fails else f"\n{len(fails)} fout(en)")
sys.exit(1 if fails else 0)
