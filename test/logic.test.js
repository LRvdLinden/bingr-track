"use strict";
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("node:crypto");
const fs = require("node:fs"), path = require("node:path");
const L = require("../web/logic.js");
const D = require("../web/data.js");

test("weekindeling begint op maandag", () => {
  const start = L.startOfWeek(new Date(2026, 10, 29));   // zondag 29 november 2026
  assert.equal(L.ymd(start), "2026-11-23");
  assert.deepEqual(L.weekDays(L.startOfWeek(new Date(2026, 10, 30))).map(L.ymd).slice(0, 2), ["2026-11-30", "2026-12-01"]);
});

test("groupByDay groepeert op lokale dag en sorteert op tijd", () => {
  const a = new Date(2026, 11, 1, 21, 0).toISOString(), b = new Date(2026, 11, 1, 2, 0).toISOString(), c = new Date(2026, 11, 2, 9, 0).toISOString();
  const g = L.groupByDay([{at: a, n: "a"}, {at: c, n: "c"}, {at: b, n: "b"}]);
  assert.deepEqual([...g.keys()], ["2026-12-01", "2026-12-02"]);
  assert.deepEqual(g.get("2026-12-01").map(x => x.n), ["b", "a"]);
});

test("voortgang, resterende minuten en afleveringslabel", () => {
  assert.equal(L.pct(13, 20), 65); assert.equal(L.pct(0, 0), 0); assert.equal(L.pct(30, 20), 100);
  assert.equal(L.minutesLeft(55, 62), 21); assert.equal(L.minutesLeft(0, 50), 0);
  assert.equal(L.epLabel(2, 5), "S2 · A5"); assert.equal(L.epLabel(2, 5, "E"), "S2 · E5");
});

test("kalenderrij van Trakt wordt een agenda-item", () => {
  const e = L.fromCalendar({first_aired: "2026-12-01T01:00:00.000Z", episode: {season: 1, number: 4, title: "De sluis", ids: {trakt: 9}}, show: {title: "Noordlicht", year: 2025, ids: {trakt: 1, tmdb: 2}, network: "NPO", runtime: 50}});
  assert.equal(e.show.title, "Noordlicht"); assert.equal(e.number, 4); assert.equal(e.runtime, 50); assert.equal(e.show.kind, "show");
  assert.equal(L.fromCalendar({show: {title: "x"}}), null);
});

test("Bingr-pincode (pbkdf2-sha256)", async () => {
  const salt = crypto.randomBytes(16), iter = 10000;
  const hash = {alg: "pbkdf2-sha256", iter, salt: salt.toString("base64"), hash: crypto.pbkdf2Sync("2468", salt, iter, 32, "sha256").toString("base64")};
  assert.equal(await L.verifyPin("2468", hash), true);
  assert.equal(await L.verifyPin("1234", hash), false);
  assert.equal(await L.verifyPin("12", hash), false);
  assert.equal(await L.verifyPin("2468", {...hash, alg: "md5"}), false);
});

test("duur", () => {
  const u = {d: "d", h: "u", m: "min"};
  assert.equal(L.duration(50, u), "50 min"); assert.equal(L.duration(200, u), "3 u 20 min"); assert.equal(L.duration(1500, u), "1 d 1 u");
});

test("voorbeeldagenda: vandaag vier afleveringen, elke week gevuld", () => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const rows = D.demoCalendar(today, 1);
  assert.equal(rows.length, 4);
  assert.ok(D.demoCalendar(L.addDays(L.startOfWeek(today), 14), 7).length >= 8);
});

test("config.js: versie en build gelijk aan TrackVersion.xcconfig", () => {

  const x = Object.fromEntries(fs.readFileSync(path.join(__dirname, "../TrackVersion.xcconfig"), "utf8").split("\n").map(l => l.match(/^\s*(\w+)\s*=\s*(\S+)/)).filter(Boolean).map(m => [m[1], m[2]]));
  const cfg = fs.readFileSync(path.join(__dirname, "../web/config.js"), "utf8");
  assert.ok(cfg.includes('version: "' + x.TRACK_VERSION + '"'), "version in web/config.js");
  assert.ok(cfg.includes('build: "' + x.TRACK_BUILD + '"'), "build in web/config.js: ophogen samen met TrackVersion.xcconfig");
});

test("runtime in Trakt-stijl", () => {
  const u = {h: "u", m: "m"};
  assert.equal(L.runtimeText(46, u), "46 m"); assert.equal(L.runtimeText(110, u), "1 u, 50 m"); assert.equal(L.runtimeText(120, u), "2 u"); assert.equal(L.runtimeText(0, u), "0 m");
});

test("kijkreeks telt opeenvolgende dagen, ook als vandaag nog leeg is", () => {
  const now = new Date(2026, 10, 30, 12), day = n => new Date(2026, 10, 30 + n, 20);
  assert.equal(L.streak([day(0), day(-1), day(-2), day(-4)], now).count, 3);
  assert.equal(L.streak([day(-1), day(-2)], now).count, 2);
  assert.equal(L.streak([day(-3)], now).count, 0);
  const s = L.streak([day(0), day(-2)], now);
  assert.equal(s.week.length, 7); assert.equal(s.week[6].today, true); assert.deepEqual(s.week.map(d => d.watched), [false, false, false, false, true, false, true]);
});

test("relatieve dagen en maandraster", () => {
  const now = new Date(2026, 10, 30, 23, 30);
  assert.equal(L.dayOffset(new Date(2026, 11, 1, 0, 5), now), 1); assert.equal(L.dayOffset(new Date(2026, 11, 3, 9), now), 3); assert.equal(L.dayOffset(new Date(2026, 10, 29), now), -1);
  const g = L.monthGrid(new Date(2026, 11, 15));
  assert.equal(g.length, 42); assert.equal(L.ymd(g[0]), "2026-11-30"); assert.equal(g[0].getDay(), 1);
});

test("badges bij afleveringen", () => {
  const now = new Date("2026-11-30T12:00:00Z"), ago = d => new Date(now - d * 86400000).toISOString();
  assert.equal(L.episodeBadge({type: "season_finale", firstAired: ago(1), number: 8}, now), "newFinale");
  assert.equal(L.episodeBadge({type: "season_finale", firstAired: ago(40), number: 8}, now), "finale");
  assert.equal(L.episodeBadge({type: "mid_season_finale", firstAired: ago(40), number: 5}, now), null);
  assert.equal(L.episodeBadge({firstAired: ago(2), number: 3}, now), "new");
  assert.equal(L.episodeBadge({firstAired: ago(2), number: 1}, now), "premiere");
  assert.equal(L.episodeBadge({firstAired: ago(30), number: 4}, now), null);
});

test("mediafilter, afwisselen en ontdubbelen", () => {
  const items = [{kind: "show", title: "a"}, {kind: "movie", title: "b"}, {kind: "show", title: "c"}];
  assert.deepEqual(L.byMedia(items, "show").map(x => x.title), ["a", "c"]); assert.equal(L.byMedia(items, "all").length, 3); assert.deepEqual(L.byMedia(items, "movie").map(x => x.title), ["b"]);
  assert.deepEqual(L.interleave([1, 2, 3], ["a"]), [1, "a", 2, 3]);
  assert.equal(L.unique([{kind: "show", title: "a"}, {kind: "show", title: "a"}, {kind: "movie", title: "a"}]).length, 2);
});

test("voorbeeldgegevens: verder kijken, kijklijst en agenda met films", async () => {
  const data = D.create({engine: {linked: () => false, isWatched: () => false}, clientID: () => "", demo: () => true});
  const cont = await data.continueList();
  assert.ok(cont.length >= 4 && cont.every(c => c.leftEps >= 1 && c.leftMin > 0 && c.runtime > 0));
  assert.ok(cont.some(c => c.badge === "newFinale"));
  const start = await data.startList();
  assert.ok(start.some(s => s.movie) && start.some(s => !s.movie && s.number === 1));
  assert.ok(!start.some(s => cont.some(c => c.show.title === s.show.title)), "begonnen series staan niet bij Beginnen met kijken");
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const cal = await data.calendarAll(today, 28);
  assert.ok(cal.some(e => e.movie) && cal.some(e => !e.movie));
  for (const seg of ["trending", "releases", "anticipated", "popular"]) assert.ok((await data.section(seg, "movie")).every(x => x.kind === "movie"));
  assert.ok((await data.section("trending", "all")).some(x => x.kind === "movie"));
  assert.equal((await data.smartLists()).length, 4);
  assert.ok((await data.likedLists()).length && (await data.sharedLists()).length && (await data.library()).length);
});

test("favicon en app-icoon: bestanden, afmetingen, manifest en link-tags", () => {

  const web = f => path.join(__dirname, "../web", f);
  const png = f => { const b = fs.readFileSync(web(f)); assert.equal(b.subarray(1, 4).toString(), "PNG", f); return {w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25]}; };
  for (const [f, n] of [["favicon-16.png", 16], ["favicon-32.png", 32], ["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512], ["icon-512-maskable.png", 512]]) {
    const p = png(f); assert.deepEqual([p.w, p.h], [n, n], f + " heeft de juiste afmeting");
  }
  assert.ok([0, 2, 3].includes(png("apple-touch-icon.png").colorType), "apple-touch-icon zonder alfakanaal");
  const ico = fs.readFileSync(web("favicon.ico"));
  assert.equal(ico.readUInt16LE(2), 1, "ico-type"); const count = ico.readUInt16LE(4);
  assert.deepEqual([...Array(count).keys()].map(i => ico[6 + 16 * i] || 256).sort((a, b) => a - b), [16, 32, 48], "favicon.ico bevat 16, 32 en 48");
  const m = JSON.parse(fs.readFileSync(web("manifest.webmanifest"), "utf8"));
  assert.equal(m.name, "BingrTrack"); assert.equal(m.short_name, "BingrTrack"); assert.equal(m.start_url, "/app.html"); assert.equal(m.display, "standalone");
  assert.equal(m.theme_color, "#090909"); assert.equal(m.background_color, "#090909");
  for (const i of m.icons) assert.ok(fs.existsSync(web(i.src)), i.src + " bestaat");
  assert.ok(m.icons.some(i => i.purpose === "maskable") && m.icons.some(i => i.sizes === "512x512" && i.purpose === "any"));
  const html = fs.readFileSync(web("app.html"), "utf8");
  for (const s of ['rel="icon" href="favicon.ico"', 'rel="apple-touch-icon" href="apple-touch-icon.png"', 'rel="manifest"', 'name="theme-color" content="#090909"']) assert.ok(html.includes(s), s);
  const src = fs.readFileSync(path.join(__dirname, "../Apple/Assets.xcassets/AppIcon.appiconset/icon.png"));
  assert.equal(src.readUInt32BE(16), 1024, "bron: het 1024px-app-icoon");
});

test("parseRatings: score, stemmen, verdeling en externe bronnen; null verdwijnt", () => {
  const r = L.parseRatings(require("./ratings_nocturne.json"));   // echte Trakt-respons (shows/nocturne/ratings?extended=all)
  assert.equal(r.score, 8.5); assert.equal(r.votes, 751);
  assert.equal(r.distribution.length, 10); assert.equal(r.distribution[9], 302);
  assert.deepEqual(r.external.map(e => e.id), ["tmdb", "imdb", "metascore", "rottentomatoes", "rottentomatoes_audience"]);   // mal (null) verborgen
  assert.equal(r.external.find(e => e.id === "metascore").scale, 100);
  assert.equal(r.external.find(e => e.id === "metascore").votes, 0);
  assert.equal(r.external.find(e => e.id === "imdb").votes, 5958);
  assert.equal(r.external.find(e => e.id === "rottentomatoes").state, "fresh");
  assert.equal(r.external.find(e => e.id === "rottentomatoes_audience").value, 60);
  const flat = L.parseRatings({rating: 7.26, votes: 9, distribution: {"7": 9}});   // seizoen/aflevering: alleen Trakt bovenaan
  assert.equal(flat.score, 7.3); assert.deepEqual(flat.external, []);
  assert.equal(L.parseRatings({trakt: {rating: 0, votes: 0, distribution: {}}, mal: {rating: null}}), null);
  assert.equal(L.parseRatings(null), null);
  assert.equal(L.parseRatings({trakt: {rating: 7, votes: 3}, mal: {rating: 8.5, votes: 4}}).external[0].id, "mal");
});

test("bingrIndex: gezien (films, series, afleveringen), nieuwste gebeurtenis wint, bibliotheek via catalogmeta", () => {
  const profile = {
    watched: [{id: "w:m:tmdb:603", at: "2026-11-01T10:00:00Z"}, {id: "w:m:t:amelie|2001", at: "2026-11-01T10:00:00Z"}, {id: "w:e:tmdb:7|2-3", at: 1_790_000_000},
      {id: "w:m:imdb:tt0111161", at: "2026-10-01T10:00:00Z"}],
    removed: {watched: {"w:m:imdb:tt0111161": "2026-11-05T10:00:00Z"}},
    myList: [{id: "SRV|a1", at: "2026-11-01T10:00:00Z"}, {id: "srv|a2", at: "2026-11-01T10:00:00Z", removed: true}],
    favorites: [{id: "srv|a3", at: "2026-11-01T10:00:00Z"}]
  };
  const catalog = {items: {"srv|a1": {t: "The Matrix", y: 1999, k: "movie", tmdb: 603}, "srv|a2": {t: "Weg", y: 2000, k: "movie", tmdb: 1}, "srv|a3": {t: "Serie Drie", y: 2020, k: "series"}, "srv|ch": {t: "NPO 1", k: "channel"}}};
  const b = L.bingrIndex(profile, catalog);
  assert.equal(b.movieWatched({title: "x", ids: {tmdb: 603}}), true);
  assert.equal(b.movieWatched({title: "Amélie", year: 2002, ids: {}}), true);   // titel, jaar ±1
  assert.equal(b.movieWatched({title: "Amélie", year: 2005, ids: {}}), false);
  assert.equal(b.movieWatched({title: "y", ids: {imdb: "tt0111161"}}), false);  // later verwijderd
  assert.equal(b.episodeWatched({title: "s", ids: {tmdb: 7}}, 2, 3), true);
  assert.equal(b.episodeWatched({title: "s", ids: {tmdb: 7}}, 2, 4), false);
  assert.equal(b.showWatched({title: "s", ids: {tmdb: 7}}), false);
  assert.equal(b.inLibrary({kind: "movie", title: "The Matrix", year: 1999, ids: {tmdb: 603}}), true);
  assert.equal(b.inLibrary({kind: "movie", title: "Weg", year: 2000, ids: {tmdb: 1}}), false);   // verwijderd uit Mijn lijst
  assert.equal(b.inLibrary({kind: "show", title: "Serie Drie", year: 2020, ids: {}}), true);   // alleen op titel (favoriet zonder tmdb)
  assert.equal(b.inLibrary({kind: "movie", title: "NPO 1", ids: {}}), false);
  assert.equal(L.bingrIndex(null, null), null);
});

test("Bingr-rood: exact #E50914 (licht #ff2a35 en #ff5a63), geen oude rood-tinten, AA-contrast", () => {
  const css = fs.readFileSync(path.join(__dirname, "../web/track.css"), "utf8");
  const v = n => new RegExp("--" + n + ":(#[0-9a-fA-F]{6})").exec(css)?.[1].toLowerCase();
  assert.equal(v("accent"), "#e50914");
  assert.equal(v("accent2"), "#ff2a35");
  assert.equal(v("accent3"), "#ff5a63");
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  assert.ok(ratio("#ffffff", "#e50914") >= 4.5, "witte tekst op Bingr-rood");
  for (const bg of ["#090909", "#161617", "#1a1a1c", "#2a0b0e"]) {
    assert.ok(ratio("#ff2a35", bg) >= 4.5, "accent2 op " + bg);
    assert.ok(ratio("#ff5a63", bg) >= 4.5, "accent3 op " + bg);
  }
  assert.ok(ratio("#e50914", "#090909") >= 3, "Bingr-rood als vlak/rand op donker (UI-element, 3:1)");
  for (const f of ["track.css", "app.js", "logic.js", "data.js", "app.html", "index.html", "landing.css", "manifest.webmanifest"]) {
    const txt = fs.readFileSync(path.join(__dirname, "../web", f), "utf8");
    assert.ok(!/ff454f|ff6a72|ff8a91|ff9aa0|c4232d|255, ?69, ?79|255, ?106, ?114/i.test(txt), "oud rood in " + f);
  }
});

test("Eigen Trakt-login in Track: alleen de apparaatcode, geen browser-OAuth, geen intrekken, en geen deling van het tokenpaar met Bingr", () => {
  for (const f of ["app.js", "trakt-core.js", "logic.js", "data.js", "bingr.js"]) {
    const txt = fs.readFileSync(path.join(__dirname, "../web", f), "utf8");
    assert.ok(!/oauth\/authorize|oauth\/revoke|code_verifier|pkce|bingrTrackOAuth|track\.oauth|startOAuth|completeOAuth/i.test(txt), "browser-OAuth of intrekken gevonden in " + f);
  }
  const app = fs.readFileSync(path.join(__dirname, "../web/app.js"), "utf8");
  assert.ok(!/loadSharedTokens|saveSharedTokens|syncShared\(/.test(app), "app.js deelt het Trakt-tokenpaar weer met Bingr");
  assert.ok(/ownSessionsOnly: true/.test(app), "oude, uit Bingr overgenomen sessies moeten worden weggegooid");
});

test("browsertaal: Nederlands wint zodra het in de lijst staat, anders de eerste ondersteunde taal, anders Engels", () => {
  const resolve = c => ({nl: "nl", "nl-NL": "nl", en: "en", "en-US": "en", de: "de"})[c] || null;
  assert.equal(L.pickLang(["en-US", "nl-NL"], resolve), "nl");
  assert.equal(L.pickLang(["en-US", "en"], resolve), "en");
  assert.equal(L.pickLang(["xx", "de"], resolve), "de");
  assert.equal(L.pickLang(["xx"], resolve), "en");
  assert.equal(L.pickLang([], resolve), "en");
});

test("Mijn lijst schrijven: TMDB-id's, server-id van het account, aan/uit zonder iets anders te wijzigen", () => {
  assert.equal(L.externalId({kind: "movie", ids: {tmdb: 603}}), "tmdb-movie-603");
  assert.equal(L.externalId({kind: "show", ids: {tmdb: "1396"}}), "tmdb-tv-1396");
  assert.equal(L.externalId({kind: "show", ids: {trakt: 5}}), null);
  const SID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301", at = Date.parse("2026-12-03T10:00:00Z");
  assert.equal(L.listServerID({myList: [{id: "x|1", at: 1}, {id: SID + "|9", at: 1}]}), SID);
  assert.equal(L.listServerID({myList: [{id: SID + "|9", removed: true}]}), null);
  const doc = {pin: "1234", prefs: {a: 1}, myList: [{id: SID + "|55", at: "2026-11-01T10:00:00Z"}], removed: {watched: {x: "y"}, myList: {"old|tmdb-tv-7": "2026-10-01T00:00:00Z"}}, onbekend: [1]};
  const on = L.myListEdit(doc, {id: "tmdb-tv-7", sid: SID, on: true, at});
  assert.equal(on.changed, true);
  assert.deepEqual(on.doc.myList.map(e => e.id), [SID + "|55", SID + "|tmdb-tv-7"]);
  assert.equal(on.doc.myList[1].at, "2026-12-03T10:00:00.000Z");
  assert.deepEqual(on.doc.removed.myList, {});                       // oude verwijdering van dezelfde titel is weg
  assert.deepEqual(on.doc.removed.watched, {x: "y"});                // rest van removed blijft
  assert.equal(on.doc.pin, "1234"); assert.deepEqual(on.doc.onbekend, [1]); assert.deepEqual(doc.myList.length, 1);   // niets anders gewijzigd, invoer ongemoeid
  assert.equal(L.myListEdit(on.doc, {id: "tmdb-tv-7", sid: SID, on: true, at}).changed, false);   // staat er al (ook onder een andere server-id)
  assert.equal(L.myListEdit({myList: [{id: "ANDER|tmdb-tv-7", at: 1}]}, {id: "tmdb-tv-7", sid: SID, on: true, at}).changed, false);
  const off = L.myListEdit({myList: [{id: "A|tmdb-tv-7", at: 1}, "b|tmdb-tv-7", {id: "A|tmdb-tv-70", at: 1}], removed: {}}, {id: "tmdb-tv-7", on: false, at});
  assert.deepEqual(off.doc.myList.map(e => e.id), ["A|tmdb-tv-70"]);   // alleen dit item, elke schrijfwijze
  assert.deepEqual(Object.keys(off.doc.removed.myList).sort(), ["A|tmdb-tv-7", "b|tmdb-tv-7"]);
  assert.equal(L.myListEdit({myList: []}, {id: "tmdb-tv-7", on: false, at}).changed, false);
  assert.equal(L.myListEdit(null, {id: "tmdb-movie-1", on: true, at}).doc.myList[0].id, L.FALLBACK_SID + "|tmdb-movie-1");   // zonder server: vaste UUID
});

test("bingrIndex: TMDB-titels in Mijn lijst (ook onder een andere server-id), alleen Mijn lijst telt voor inMyList", () => {
  const b = L.bingrIndex({
    myList: [{id: "A|tmdb-movie-5", at: "2026-11-01T10:00:00Z"}, {id: "A|tmdb-tv-6", at: "2026-11-01T10:00:00Z"}, {id: "b|tmdb-tv-6", at: "2026-11-02T10:00:00Z", removed: true}, {id: "srv|a1", at: "2026-11-01T10:00:00Z"}],
    favorites: [{id: "srv|a3", at: "2026-11-01T10:00:00Z"}]
  }, {items: {"srv|a1": {t: "Serie Een", y: 2020, k: "series", tmdb: 77}, "srv|a3": {t: "Fav", y: 2019, k: "movie", tmdb: 88}}});
  assert.equal(b.inMyList({kind: "movie", title: "Zomaar", ids: {tmdb: 5}}), true);
  assert.equal(b.inLibrary({kind: "movie", title: "Zomaar", ids: {tmdb: 5}}), true);
  assert.equal(b.inMyList({kind: "show", title: "Zes", ids: {tmdb: 6}}), false);          // later weggehaald onder een andere server-id
  assert.equal(b.inMyList({kind: "show", title: "Serie Een", year: 2020, ids: {tmdb: 77}}), true);   // server-titel via catalogmeta
  assert.equal(b.inMyList({kind: "movie", title: "Fav", year: 2019, ids: {tmdb: 88}}), false);       // favoriet is geen Mijn lijst
  assert.equal(b.inLibrary({kind: "movie", title: "Fav", year: 2019, ids: {tmdb: 88}}), true);
});
