"use strict";
/* Landingspagina van BingrTrack: taalkeuze NL/EN (zelfde sleutel als bingr.online) en doorsturen voor de schillen en oude links naar de app (app.html). */
(function () {
  const KEY = "bingr.lang";
  const ROUTES = /^#(vandaag|agenda|ontdekken|lijsten|instellingen)(\/|\?|$)/;
  // De schillen (oude installs laadden de hoofdpagina met ?shell=) en bladwijzers naar een tab gaan rechtstreeks naar de app.
  if (/[?&]shell=(ios|android)\b/.test(location.search) || ROUTES.test(location.hash)) { location.replace("app.html" + location.search + location.hash); return; }
  const get = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const put = v => { try { localStorage.setItem(KEY, v); } catch { /* geen opslag */ } };
  const pick = () => { const s = get(); if (s === "nl" || s === "en") return s; return /^nl\b/i.test((navigator.languages && navigator.languages[0]) || navigator.language || "") ? "nl" : "en"; };
  const TEXT = {
    nl: {title: "BingrTrack | De metgezel van Bingr voor series en films", desc: "BingrTrack houdt bij wat je kijkt, laat zien wat er nieuw uitkomt en bewaart je lijsten. Log in met je Bingr-account en kijk online, met of zonder Trakt."},
    en: {title: "BingrTrack | Bingr’s companion for shows and movies", desc: "BingrTrack keeps track of what you watch, shows what’s new and keeps your lists. Sign in with your Bingr account and open it online, with or without Trakt."}
  };
  function apply(lang) {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-l]").forEach(el => { el.hidden = el.dataset.l !== lang; });
    document.querySelectorAll(".lang button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.set === lang)));
    document.title = TEXT[lang].title;
    const d = document.querySelector('meta[name="description"]'); if (d) d.content = TEXT[lang].desc;
  }
  document.querySelectorAll(".lang button").forEach(b => b.addEventListener("click", () => { put(b.dataset.set); apply(b.dataset.set); }));
  apply(pick());
})();
