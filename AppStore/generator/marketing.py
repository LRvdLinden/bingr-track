"""Marketing-afbeeldingen (header en zoekresultaten) van BingrTrack, alleen en-US, met echte TMDB-covers.
Hergebruikt de nabouw-schermen van render.py (zelfde mockups, zelfde schil) en zet ze in een breed beeld: coverwand als
achtergrond, wordmark Bingr | Track, tagline en vier toestellen (iPad en drie iPhones).
Gebruik: REAL=<map met movies/ en tv/ van tools/fetch_tmdb_covers.py (bingr-website)> python3 AppStore/generator/marketing.py [uitvoermap]
Geen API-sleutel nodig (de covers komen uit de openbare functie splash-covers)."""
import os, sys, functools, http.server, threading, tempfile, shutil
from PIL import Image

if not os.environ.get("REAL"): sys.exit("Zet REAL=<map met movies/ en tv/ met echte covers>")
sys.argv = sys.argv[:1] + sys.argv[1:2]
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import render as R
from playwright.sync_api import sync_playwright

# De lijst met populairste titels wisselt wekelijks: wat niet meer in de lijst staat, wordt vervangen door een titel die er nu wel in staat.
R.REAL_MAP["Noordlicht"] = ("noordlicht", "100 Days of Deception", "tv", 293607)
R.REAL_MAP["Oostenwind"] = ("diepzee", "Carl Hiaasen's Bad Monkey", "tv", 130853)
R.TITLES = {k: (v[0], v[1], v[1]) for k, v in R.REAL_MAP.items()}
R.REAL_PATH = {v[0]: os.path.join(R.REAL, v[2], "%d.jpg" % v[3]) for v in R.REAL_MAP.values()}

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(R.ROOT, "AppStore", "marketing", "en-US")
SIZES = {"header_5244x2950": (5244, 2950), "header_3840x1646": (3840, 1646),
         "search_5244x2950": (5244, 2950), "search_3840x2560": (3840, 2560), "search_1920x1280": (1920, 1280)}
TAGLINE = "Everything you watch, in one place."
DW = 2000  # ontwerpbreedte in css-px

PAGE = """<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}html,body{background:#000;overflow:hidden}
body{color:#fff;font-family:Inter,-apple-system,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased}
#c{position:absolute;left:0;top:0;width:%(dw)dpx;height:%(ch)dpx;transform:scale(%(z)f);transform-origin:0 0;overflow:hidden;background:#050505}
.wall{position:absolute;left:-12%%;top:-14%%;width:124%%;height:130%%;transform:rotate(-7deg);display:grid;grid-template-columns:repeat(9,1fr);gap:26px;opacity:.55}
.wall img{width:100%%;aspect-ratio:2/3;object-fit:cover;border-radius:16px;display:block}
.shade{position:absolute;inset:0;background:radial-gradient(ellipse 70%% 60%% at 50%% 52%%,rgba(0,0,0,.35),rgba(0,0,0,.86) 100%%),linear-gradient(rgba(0,0,0,.55),rgba(0,0,0,.05) 40%%,rgba(0,0,0,.5))}
.glow{position:absolute;left:20%%;right:20%%;top:35%%;bottom:-10%%;background:radial-gradient(ellipse at 50%% 60%%,rgba(229,9,20,.30),rgba(229,9,20,0) 65%%)}
.mark{position:absolute;left:0;right:0;text-align:center}.mark img{width:%(mw)dpx;display:inline-block}
.tag{position:absolute;left:0;right:0;text-align:center;font-family:'Inter Display',Inter,sans-serif;font-weight:700;letter-spacing:-.015em;color:#f2f2f2;font-size:%(tf)dpx}
</style></head><body><div id="c">%(body)s</div></body></html>"""


def build(tmp, cw, ch, shots, wall):
    """Eén beeld in ontwerpruimte DW x ch."""
    wide = ch < DW * .5
    mw = 520 if wide else 760
    mh = mw * 104 / 595.1
    top = ch * (.06 if wide else .055)
    tf = 46 if wide else 66
    tag_y = top + mh + (22 if wide else 34)
    dev_top = tag_y + tf * 1.5 + (30 if wide else 56)
    avail = ch - dev_top - ch * .05
    p = min(avail / 2.106, 1800 / 4.937)
    gap = .11 * p
    ipad_w = 1.607 * p
    total = ipad_w + 3 * p + 3 * gap
    x = (DW - total) / 2
    wall_html = "".join('<img src="file://%s">' % w for w in wall)
    devs = []
    ih = R.device_html("ipad", x, 0, ipad_w, "file://" + shots["ipad"])
    ipad_h = 1376 * (ipad_w * (1 - 2 * .032)) / 1032 + ipad_w * .064
    phone_h = 2.106 * p
    base = dev_top + max(phone_h, ipad_h) + (0)
    devs.append(R.device_html("ipad", x, base - ipad_h, ipad_w, "file://" + shots["ipad"]))
    cx = x + ipad_w + gap
    for k in ("vandaag", "agenda", "ontdekken"):
        devs.append(R.device_html("iphone", cx, base - phone_h, p, "file://" + shots[k])); cx += p + gap
    body = ('<div class="wall">%s</div><div class="shade"></div><div class="glow"></div>'
            '<div class="mark" style="top:%dpx"><img src="file://%s"></div>'
            '<div class="tag" style="top:%dpx">%s</div>%s') % (
        wall_html, top, os.path.join(HERE, "wordmark-track.svg"), tag_y, TAGLINE, "".join(devs))
    return PAGE % dict(dw=DW, ch=ch, z=cw / DW, mw=mw, tf=tf, body=body)


def main():
    tmp = tempfile.mkdtemp(prefix="trackmkt-")
    R.prep = {"en": R.prepare(tmp, "en")}
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(R.Quiet, directory=R.prep["en"]))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = "http://127.0.0.1:%d/" % srv.server_address[1]
    os.makedirs(OUT, exist_ok=True)
    cov = os.path.join(R.prep["en"], "__cover")
    wall = []
    keys = sorted({v[0] for v in R.TITLES.values()})
    for i in range(27): wall.append(os.path.join(cov, keys[(i * 4) % len(keys) if i % 2 else i % len(keys)] + ".jpg"))
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None,
                              args=["--no-sandbox", "--allow-file-access-from-files"])
        shots = {}
        for k in ("vandaag", "agenda", "ontdekken"):
            rp = os.path.join(tmp, "raw_%s.png" % k); open(rp, "wb").write(R.capture(b, base, k, "en", "en-US", "iphone")); shots[k] = rp
        rp = os.path.join(tmp, "raw_ipad.png"); open(rp, "wb").write(R.capture(b, base, "lijsten", "en", "en-US", "ipad")); shots["ipad"] = rp
        for name, (w, h) in SIZES.items():
            ch = DW * h / w
            html = build(tmp, w, ch, shots, wall)
            hp = os.path.join(tmp, name + ".html"); open(hp, "w", encoding="utf-8").write(html)
            pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
            pg.goto("file://" + hp); pg.wait_for_load_state("networkidle"); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(500)
            path = os.path.join(OUT, name + ".png"); pg.screenshot(path=path); pg.close()
            im = Image.open(path).convert("RGB"); assert im.size == (w, h); im.save(path, "PNG", optimize=True)
            print("ok", name, os.path.getsize(path) // 1024, "KB", flush=True)
        b.close()
    shutil.rmtree(tmp, ignore_errors=True)

if __name__ == "__main__":
    main()
