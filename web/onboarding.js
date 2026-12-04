"use strict";
/*
 * Onboarding van BingrTrack: splash (1,5 s), vier welkomstpagina's (swipe of Volgende, Overslaan), daarna inloggen met Bingr.
 * Alleen bij de eerste start (vlag in localStorage, ook na uitloggen niet opnieuw) en opnieuw te openen via Instellingen.
 * Geen afbeeldingen in de repo: de covers van de populairste series komen tijdens het draaien (Trakt trending + titelafbeeldingen via
 * Bingr/TMDB), met een neutrale verloopkaart als terugval (offline, geen client-ID, fout), zodat een scherm nooit leeg of kapot is.
 * Pure hulpfuncties zijn los te testen; de DOM-opbouw krijgt h/t/ext van de app (zelfde stijl en taal als de rest).
 */
(function (root) {
  const FLAG = "track.onboarded";
  const SPLASH_MS = 1500;
  const PAGES = 4;
  /** "Ga naar *Mijn Bingr* en dan *Trakt*" -> [{text, bold}] */
  const parseBold = s => String(s).split("*").map((text, i) => ({text, bold: i % 2 === 1})).filter(x => x.text);

  function create(deps) {
    const {h, t, ext, store, mount} = deps;
    const seen = () => { try { return store.get(FLAG) === "1"; } catch { return false; } };
    const markSeen = () => { try { store.set(FLAG, "1"); } catch { /* zonder opslag: dan nog eens */ } };

    const splashMs = () => typeof window !== "undefined" && Number.isFinite(window.TRACK_SPLASH_MS) ? window.TRACK_SPLASH_MS : SPLASH_MS;
    const makeSplash = () => h("div", {class: "onb-splash"},
      h("img", {src: "icon-192.png", alt: "", width: "132", height: "132"}),
      h("div", {class: "onb-name", role: "img", "aria-label": "BingrTrack"}, h("span", {class: "wm", "aria-hidden": "true"}, h("span", {class: "wm-logo"}, "BINGR"), h("span", {class: "wm-tag"}, "Track"))),
      h("p", null, t("onbSplashTag")),
      h("div", {class: "onb-dots", "aria-hidden": "true"}, Array.from({length: 3}, (_, k) => h("span", {class: k === 0 ? "on" : ""}))));

    /** Alleen het splashscreen (elke start), zonder welkomstpagina's; een tik slaat het over. */
    function runSplash() {
      return new Promise(resolve => {
        const root = h("div", {class: "onb", role: "dialog", "aria-modal": "true", "aria-label": "BingrTrack"});
        const splash = makeSplash(); root.append(splash);
        let timer = null;
        const end = () => { clearTimeout(timer); root.remove(); resolve(); };
        (mount || document.body).append(root);
        splash.addEventListener("click", end); timer = setTimeout(end, splashMs());
      });
    }

    /** Toont de onboarding; geeft een Promise die klaar is als de gebruiker hem afsluit. */
    function run(opts = {}) {
      const replay = Boolean(opts.replay);
      return new Promise(resolve => {
        const rtl = document.documentElement.dir === "rtl";
        const covers = [null, null, null];   // {title, poster} zodra bekend
        const fills = [];                    // bijwerkers van de coverkaarten
        const root = h("div", {class: "onb", role: "dialog", "aria-modal": "true", "aria-label": "BingrTrack"});
        let idx = 0, timer = null, done = false, startX = null;

        const cover = (i, cls) => {
          const el = h("div", {class: "onb-cover g" + (i * 3 + 1) + " " + (cls || "")});
          const apply = () => {
            const c = covers[i]; el.querySelector("img")?.remove();
            if (!c?.poster) return;
            const img = h("img", {alt: c.title || "", referrerpolicy: "no-referrer", loading: "lazy"});
            img.onerror = () => img.remove();   // kapotte afbeelding: de verloopkaart blijft staan
            img.src = c.poster; el.append(img);
          };
          fills.push(apply); apply(); return el;
        };
        const title = i => covers[i]?.title || "";
        const dots = n => h("div", {class: "onb-dots", role: "img", "aria-label": t("onbPage", n + 1, PAGES)}, Array.from({length: PAGES}, (_, k) => h("span", {class: k === n ? "on" : ""})));
        const skip = () => h("button", {type: "button", class: "onb-skip", onclick: finish}, t("onbSkip"));
        const next = () => h("button", {type: "button", class: "onb-btn primary", onclick: () => go(idx + 1)}, t("onbNext"));
        const head = (titleKey, textKey) => h("div", {class: "onb-copy"}, h("h2", null, t(titleKey)), h("p", null, t(textKey)));
        const shell = (n, cls, ...kids) => h("section", {class: "onb-page " + cls, "aria-roledescription": "slide"},
          h("div", {class: "onb-top"}, n < PAGES - 1 ? skip() : null), ...kids);

        // 1: wat is BingrTrack
        const p1 = () => shell(0, "p1",
          h("div", {class: "onb-stage"}, h("div", {class: "onb-fan"}, cover(0, "l"), cover(1, "r"), cover(2, "c"))),
          head("onb1Title", "onb1Text"), h("div", {class: "onb-foot"}, dots(0), next()));
        // 2: alles op één plek (covers van dezelfde titels; voorbeeld, geen echte voortgang)
        const sample = h("span", {class: "onb-pill"}, t("onbExample"));
        const p2 = () => shell(1, "p2",
          h("div", {class: "onb-stage col"},
            h("div", {class: "onb-sec"}, h("div", {class: "onb-h"}, t("onbContinue"), sample.cloneNode(true)),
              h("div", {class: "onb-row"}, [0, 1].map(i => h("div", {class: "onb-card"}, cover(i, "m"), h("span", {class: "onb-cap", "data-cap": i}, title(i)))))),
            h("div", {class: "onb-sec"}, h("div", {class: "onb-h"}, t("onbNewWeek"), sample.cloneNode(true)),
              h("div", {class: "onb-line"}, cover(2, "s"), h("div", null, h("b", {"data-cap": 2}, title(2)), h("small", null, t("onbExample"))))),
            h("div", {class: "onb-sec"}, h("div", {class: "onb-h"}, t("onbRatingsH")),
              h("div", {class: "onb-chips"}, ["Trakt", "IMDb", "TMDB", "Metascore", "Rotten Tomatoes"].map(n => h("span", null, n))))),
          head("onb2Title", "onb2Text"), h("div", {class: "onb-foot"}, dots(1), next()));
        // 3: Trakt (het logomark van bingr.online)
        const p3 = () => shell(2, "p3",
          h("div", {class: "onb-stage"}, h("div", {class: "onb-pair"},
            h("img", {class: "onb-tile", src: "trakt-logomark.svg", alt: "Trakt", width: "96", height: "96"}),
            h("svg", {width: "40", height: "14", viewBox: "0 0 40 14", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "aria-hidden": "true"}, h("path", {d: "M2 7h34M30 2l6 5-6 5"})),
            h("img", {class: "onb-tile", src: "icon-192.png", alt: "BingrTrack", width: "96", height: "96"}))),
          head("onb3Title", "onb3Text"),
          h("div", {class: "onb-foot"}, dots(2),
            ext(deps.traktJoinURL, {class: "onb-btn primary"}, t("onbTraktCreate")),
            h("button", {type: "button", class: "onb-btn", onclick: () => go(3)}, t("onbTraktHave")),
            h("p", {class: "onb-note"}, t("onb3Note"))));
        // 4: koppelen in Bingr
        const step = (n, key) => h("div", {class: "onb-step"}, h("i", null, String(n)), h("div", null, parseBold(t(key)).map(x => x.bold ? h("b", null, x.text) : x.text)));
        const open = ext(deps.bingrURL, {class: "onb-btn primary"}, t("openBingr"));
        open.addEventListener("click", () => setTimeout(finish, 0));
        const p4 = () => shell(3, "p4",
          head("onb4Title", "onb4Text"),
          h("div", {class: "onb-steps"}, step(1, "onb4s1"), step(2, "onb4s2"), step(3, "onb4s3"), h("p", {class: "onb-note l"}, t("onb4Note"))),
          h("div", {class: "onb-foot"}, dots(3), open, h("button", {type: "button", class: "onb-btn", onclick: finish}, t("onbLater"))));

        const pages = h("div", {class: "onb-pages"}, p1(), p2(), p3(), p4());
        const view = h("div", {class: "onb-view"}, pages);
        const splash = makeSplash();
        function paint() {
          pages.style.transform = "translateX(" + (rtl ? 1 : -1) * idx * 100 + "%)";
          [...pages.children].forEach((p, i) => { p.inert = i !== idx; p.setAttribute("aria-hidden", String(i !== idx)); });
        }
        function go(n) {
          idx = Math.max(0, Math.min(PAGES - 1, n)); paint();
          const btn = pages.children[idx].querySelector(".onb-btn.primary"); if (btn) btn.focus({preventScroll: true});
        }
        function showPages() {
          clearTimeout(timer); splash.remove(); root.append(view); paint();
          const btn = pages.children[0].querySelector(".onb-btn.primary"); if (btn) btn.focus({preventScroll: true});
        }
        function finish() {
          if (done) return; done = true; clearTimeout(timer);
          document.removeEventListener("keydown", key, true); root.remove(); markSeen(); resolve();
        }
        function key(e) {
          if (e.key === "ArrowRight") { go(idx + (rtl ? -1 : 1)); e.preventDefault(); }
          else if (e.key === "ArrowLeft") { go(idx + (rtl ? 1 : -1)); e.preventDefault(); }
          else if (e.key === "Escape" && replay) finish();
        }
        view.addEventListener("pointerdown", e => { startX = e.clientX; });
        view.addEventListener("pointerup", e => {
          if (startX == null) return; const dx = e.clientX - startX; startX = null;
          if (Math.abs(dx) > 48) go(idx + ((dx < 0) !== rtl ? 1 : -1));
        });
        view.addEventListener("pointercancel", () => { startX = null; });
        document.addEventListener("keydown", key, true);

        (mount || document.body).append(root);
        if (opts.splash === false || replay) showPages();
        else { root.append(splash); splash.addEventListener("click", showPages); timer = setTimeout(showPages, splashMs()); }
        // covers tijdens het draaien ophalen; een fout of time-out laat de verloopkaarten staan
        Promise.resolve().then(() => deps.covers ? deps.covers() : []).then(list => {
          (list || []).slice(0, 3).forEach((c, i) => { covers[i] = c; });
          fills.forEach(f => f());
          pages.querySelectorAll("[data-cap]").forEach(el => { el.textContent = covers[Number(el.dataset.cap)]?.title || ""; });
        }).catch(() => {});
      });
    }
    return {run, runSplash, seen, markSeen, FLAG};
  }
  const api = {create, parseBold, FLAG, SPLASH_MS, PAGES};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TrackOnboarding = api;
})(typeof window !== "undefined" ? window : globalThis);
