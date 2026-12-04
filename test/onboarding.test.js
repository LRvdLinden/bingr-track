"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const I = require("../web/i18n.js");
const O = require("../web/onboarding.js");

// Dezelfde talen als de Bingr-apps (iptv-ios-appletv, Shared/Resources/Translations.json: ar de es fr it nl pl pt tr zh-Hans, plus en als brontaal)
const BINGR_LANGS = ["ar", "de", "en", "es", "fr", "it", "nl", "pl", "pt", "tr", "zh-Hans"];

test("Track ondersteunt exact de talen van de Bingr-apps", () => {
  assert.deepEqual([...I.LANGS].sort(), BINGR_LANGS);
  assert.deepEqual(Object.keys(I.tables).sort(), BINGR_LANGS);
});

const KEYS = ["onbSplashTag", "onbSkip", "onbNext", "onbPage", "onb1Title", "onb1Text", "onbContinue", "onb2Title", "onb2Text", "onbNewWeek", "onbRatingsH", "onbExample",
  "onb3Title", "onb3Text", "onbTraktCreate", "onbTraktHave", "onb3Note", "onb4Title", "onb4Text", "onb4s1", "onb4s2", "onb4s3", "onb4Note", "onbLater",
  "onbLoginTitle", "onbLoginText", "onbLoginNote", "onbReplay", "openBingr"];

test("elke taal heeft elke onboarding-sleutel (niet leeg, niet de Engelse tekst achtergelaten waar vertaald moet zijn)", () => {
  for (const lang of BINGR_LANGS) for (const key of KEYS) {
    const v = I.tables[lang][key];
    assert.ok(v !== undefined && String(v).trim() !== "", lang + " mist " + key);
  }
  for (const lang of BINGR_LANGS.filter(l => l !== "en")) for (const key of ["onb1Title", "onb2Title", "onb3Title", "onb4Title", "onbNext", "onbSkip", "onbLoginTitle", "onbReplay"]) {
    assert.notEqual(I.tables[lang][key], I.tables.en[key], lang + " heeft " + key + " niet vertaald");
  }
});

test("de naam is overal BingrTrack, nergens 'Bingr Track'", () => {
  for (const lang of BINGR_LANGS) for (const [k, v] of Object.entries(I.tables[lang])) assert.ok(!/Bingr Track/.test(String(v)), lang + "." + k);
  for (const f of ["index.html", "app.html", "manifest.webmanifest", "app.js", "onboarding.js", "track.css"]) assert.ok(!/Bingr Track/.test(fs.readFileSync(path.join(__dirname, "../web", f), "utf8")), f);
});

test("onboarding-stappen met *vet* worden in alle talen goed opgesplitst", () => {
  for (const lang of BINGR_LANGS) for (const key of ["onb4s1", "onb4s2", "onb4s3"]) {
    const parts = O.parseBold(I.tables[lang][key]);
    assert.ok(parts.some(p => p.bold), lang + "." + key + " mist een vetgedrukt deel");
    assert.ok(!parts.some(p => p.text.includes("*")));
  }
  assert.deepEqual(O.parseBold("Ga naar *Mijn Bingr* en dan *Trakt*"), [{text: "Ga naar ", bold: false}, {text: "Mijn Bingr", bold: true}, {text: " en dan ", bold: false}, {text: "Trakt", bold: true}]);
});

test("onboarding: vlag alleen bij eerste start; splash duurt 1,5 seconde; vier pagina's", () => {
  const mem = new Map();
  const store = {get: k => mem.get(k) ?? null, set: (k, v) => mem.set(k, v)};
  const o = O.create({h: () => ({}), t: k => k, ext: () => ({}), store});
  assert.equal(o.seen(), false);
  o.markSeen();
  assert.equal(o.seen(), true);
  assert.equal(mem.get("track.onboarded"), "1");
  assert.equal(O.SPLASH_MS, 1500); assert.equal(O.PAGES, 4);
});

test("geen covers of afbeeldingen van derden in de build; alleen het eigen app-icoon", () => {
  const src = fs.readFileSync(path.join(__dirname, "../web/onboarding.js"), "utf8");
  assert.ok(!/https?:\/\/(?!trakt\.tv\/auth\/join)/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")), "alleen trakt.tv/auth/join is vast; covers komen tijdens het draaien");
  assert.ok(!/data:image|\.jpg|\.jpeg|base64/i.test(src));
});
