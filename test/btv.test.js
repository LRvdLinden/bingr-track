"use strict";
// BingrTV in BingrTrack: lijst (functie `bingrtv`), index uit het Bingr-profiel, schrijven (Mijn lijst, gezien) en de gegevenslaag, alles zonder Trakt.
const test = require("node:test");
const assert = require("node:assert");
const L = require("../web/logic.js");
const B = require("../web/bingr.js");
const D = require("../web/data.js");

const S1 = "aaaaaaaa-0000-4000-8000-000000000001";   // serie met 2 seizoenen
const E11 = "bbbbbbbb-0000-4000-8000-000000000011", E12 = "bbbbbbbb-0000-4000-8000-000000000012", E21 = "bbbbbbbb-0000-4000-8000-000000000021";
const LOOSE = "cccccccc-0000-4000-8000-0000000000c1";   // losse video = serie met één aflevering
const HIDDEN = "dddddddd-0000-4000-8000-0000000000d1";   // video in een niet-zichtbare serie: alleen Live TV
const link = n => "https://bingrtv.bingr.online/play.php?f=" + n + "&e=1&s=x";
const item = (id, title, extra = {}) => ({id, title, description: "Over " + title, cover: link(title + "-c"), poster: null, video: link(title + "-v"), videoHd: null, sort: 10, live: true, inSeries: true, seriesId: null, season: 1, episode: 1, ...extra});
const RAW = {ok: true, ttl: 21600,
  series: [{id: S1, title: "Kerstreeks", description: "Een reeks", cover: link("s-c"), poster: link("s-p"), sort: 5}],
  items: [item(E21, "Deel 3", {seriesId: S1, season: 2, episode: 1, sort: 30}), item(E12, "Deel 2", {seriesId: S1, season: 1, episode: 2, sort: 20}), item(E11, "Deel 1", {seriesId: S1, season: 1, episode: 1, sort: 10}),
    item(LOOSE, "Losse film", {poster: link("l-p"), sort: 50}), item(HIDDEN, "Alleen live", {inSeries: false})]};

test("btvCatalog: seizoenen en afleveringen gesorteerd, losse video = serie met één aflevering, inSeries:false telt niet", () => {
  const c = L.btvCatalog(RAW);
  assert.deepEqual(c.series.map(s => s.id), [S1, LOOSE]);
  const s = c.bySeries.get(S1);
  assert.deepEqual(s.seasons.map(x => [x.number, x.episodes.map(e => e.episode)]), [[1, [1, 2]], [2, [1]]]);
  assert.equal(s.poster, link("s-p")); assert.equal(s.cover, link("s-c"));
  assert.equal(s.episodes[0].title, "Deel 1"); assert.equal(s.episodes[0].cover, link("Deel 1-c"));
  const loose = c.bySeries.get(LOOSE);
  assert.equal(loose.episodes.length, 1); assert.equal(loose.episodes[0].id, LOOSE); assert.equal(loose.poster, link("l-p")); assert.equal(loose.cover, link("Losse film-c"));
  assert.equal(c.byVideo.get(E12).series.id, S1); assert.equal(c.byVideo.get(E12).episode.episode, 2);
  assert.ok(!c.byVideo.has(HIDDEN));
  assert.equal(c.ttl, 21600);
  const show = L.btvShow(s);
  assert.deepEqual([show.kind, show.btv, show.title, show.ids, show.poster], ["show", S1, "Kerstreeks", {}, link("s-p")]);
});

test("btvCatalog: oud antwoord zonder `series` (elke video een losse serie), onbruikbaar antwoord geeft null", () => {
  const c = L.btvCatalog({ok: true, items: [{id: LOOSE, title: "Oud", cover: link("o"), video: link("v"), sort: 1}]});
  assert.deepEqual(c.series.map(s => s.id), [LOOSE]);
  assert.equal(L.btvCatalog(null), null); assert.equal(L.btvCatalog({ok: false}), null); assert.equal(L.btvCatalog({ok: true}), null);
  assert.equal(L.btvCatalog({ok: true, series: [], items: []}).series.length, 0);
});

const PROFILE = {
  myList: [{id: "bingrtv|bingrtv:" + S1.toUpperCase(), at: "2026-12-01T10:00:00Z"}, {id: "bingrtv|bingrtv:" + LOOSE, at: "2026-12-05T10:00:00Z"}, {id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301|tmdb-tv-5", at: "2026-12-03T10:00:00Z"}],
  watched: [{id: "bingrtv|bingrtv:" + E11, at: "2026-12-02T10:00:00Z"}],
  progress: {
    ["bingrtv:" + E12]: {position: 600, duration: 1800, fraction: 1 / 3, updatedAt: "2026-12-06T10:00:00Z", title: "Kerstreeks S1 E2", playlistID: "bingrtv", show: S1, season: 1, episode: 2},
    ["bingrtv:" + LOOSE]: {position: 10, duration: 100, updatedAt: "2026-12-01T00:00:00Z", playlistID: "bingrtv"},
    "other:1": {position: 5, duration: 10, updatedAt: "2026-12-06T10:00:00Z"},
    ["bingrtv:" + E21]: {position: 5, duration: 10, updatedAt: "2026-12-06T10:00:00Z", playlistID: "iets-anders"}
  },
  removed: {progress: {["bingrtv:" + LOOSE]: "2026-12-02T00:00:00Z"}}
};

test("bingrIndex: BingrTV uit myList, watched en progress (hoofdletters in uuid tellen niet, andere playlist en verwijderde voortgang niet)", () => {
  const idx = L.bingrIndex(PROFILE, null);
  assert.deepEqual(idx.btvList().map(e => e.id), [LOOSE, S1]);   // nieuwste eerst
  assert.equal(idx.btvInList(S1), true); assert.equal(idx.btvInList(LOOSE.toUpperCase()), true); assert.equal(idx.btvInList(E11), false);
  assert.equal(idx.btvWatched(E11), true); assert.equal(idx.btvWatched(E12), false);
  assert.deepEqual(idx.btvWatchedAll().map(w => w.video), [E11]);
  const prog = idx.btvProgress();
  assert.deepEqual(prog.map(p => p.video), [E12]);
  assert.equal(prog[0].show, S1); assert.equal(prog[0].season, 1); assert.equal(prog[0].episode, 2); assert.ok(Math.abs(prog[0].fraction - 1 / 3) < 1e-9);
  // de TMDB-titel in dezelfde lijst blijft werken
  assert.equal(idx.myListEntries().length, 1);
  assert.ok(idx.size >= 5 && typeof idx.sig === "string");
});

test("bingrIndex: verwijderen uit Mijn lijst en gezien (removed.*), nieuwste wint; sig verandert bij andere voortgang", () => {
  const a = L.bingrIndex(PROFILE, null);
  const b = L.bingrIndex({...PROFILE, removed: {...PROFILE.removed, myList: {["bingrtv|bingrtv:" + S1]: "2026-12-09T00:00:00Z"}, watched: {["bingrtv|bingrtv:" + E11]: "2026-12-09T00:00:00Z"}}}, null);
  assert.equal(b.btvInList(S1), false); assert.equal(b.btvWatched(E11), false); assert.equal(b.btvInList(LOOSE), true);
  const c = L.bingrIndex({...PROFILE, progress: {...PROFILE.progress, ["bingrtv:" + E12]: {...PROFILE.progress["bingrtv:" + E12], updatedAt: "2026-12-07T10:00:00Z"}}}, null);
  assert.equal(a.size, c.size); assert.notEqual(a.sig, c.sig);
  // gezien na de voortgang laat de voortgang vallen
  const d = L.bingrIndex({...PROFILE, watched: [...PROFILE.watched, {id: "bingrtv|bingrtv:" + E12, at: "2026-12-08T00:00:00Z"}]}, null);
  assert.deepEqual(d.btvProgress(), []);
  assert.equal(L.bingrIndex({}, null).btvList().length, 0);
});

test("btvEdit: Mijn lijst aan en uit bewaart de rest, gezien haalt de voortgang weg en onthoudt dat in removed.progress", () => {
  const at = Date.parse("2026-12-09T09:00:00Z");
  let r = L.btvEdit({pin: "1", myList: [{id: "x|tmdb-tv-1", at: "2026-01-01T00:00:00Z"}]}, "myList", S1.toUpperCase(), true, at);
  assert.equal(r.changed, true);
  assert.deepEqual(r.doc.myList.map(e => e.id), ["x|tmdb-tv-1", "bingrtv|bingrtv:" + S1]);
  assert.equal(r.doc.pin, "1");
  assert.equal(L.btvEdit(r.doc, "myList", S1, true, at + 1).changed, false);   // staat er al
  r = L.btvEdit(r.doc, "myList", S1, false, at + 2);
  assert.deepEqual(r.doc.myList.map(e => e.id), ["x|tmdb-tv-1"]);
  assert.ok(r.doc.removed.myList["bingrtv|bingrtv:" + S1]);
  assert.equal(L.btvEdit(r.doc, "myList", S1, false, at + 3).changed, false);
  // opnieuw aan: de verwijdering vervalt en de index ziet hem weer
  r = L.btvEdit(r.doc, "myList", S1, true, at + 4);
  assert.equal(L.bingrIndex(r.doc, null).btvInList(S1), true);

  const w = L.btvEdit(PROFILE, "watched", E12, true, at);
  assert.equal(w.changed, true);
  assert.ok(w.doc.watched.some(e => e.id === "bingrtv|bingrtv:" + E12));
  assert.equal("bingrtv:" + E12 in w.doc.progress, false);
  assert.ok(w.doc.removed.progress["bingrtv:" + E12]);
  assert.ok("bingrtv:" + LOOSE in w.doc.progress);   // andere voortgang blijft
  const idx = L.bingrIndex(w.doc, null);
  assert.equal(idx.btvWatched(E12), true); assert.deepEqual(idx.btvProgress().map(p => p.video), []);
  const u = L.btvEdit(w.doc, "watched", E12, false, at + 5);
  assert.equal(L.bingrIndex(u.doc, null).btvWatched(E12), false);
  assert.ok(u.doc.removed.watched["bingrtv|bingrtv:" + E12]);
});

// ---- bingr.js: lijst ophalen en schrijven ----
function setup(handler) {
  const mem = new Map(), calls = [];
  const store = {get: k => mem.has(k) ? mem.get(k) : null, set: (k, v) => mem.set(k, v), del: k => mem.delete(k)};
  const http = async (url, body, headers, method) => { calls.push({url, body, headers, method}); return handler(url, body, headers); };
  mem.set("track.bingr.session", JSON.stringify({access_token: "a", refresh_token: "r", user: {id: "u1"}}));
  return {b: B.create({url: "https://x.supabase.co", key: "sb_publishable_k", http, store}), calls, mem};
}
const ok = data => ({status: 200, data});

test("btvCatalog (bingr.js): openbare functie met alleen de publishable key, list v2, daarna uit de cache; bij een fout de laatste lijst", async () => {
  let down = false;
  const {b, calls} = setup((url, body) => down ? {status: 503, data: {}} : ok(RAW));
  const c = await b.btvCatalog();
  assert.equal(c.series.length, 2);
  assert.equal(calls[0].url, "https://x.supabase.co/functions/v1/bingrtv");
  assert.deepEqual(calls[0].body, {action: "list", v: 2});
  assert.deepEqual(calls[0].headers, {apikey: "sb_publishable_k"});
  assert.equal(calls[0].method, "POST");
  await b.btvCatalog(); assert.equal(calls.length, 1);
  down = true;
  assert.equal((await b.btvCatalog(true)).series.length, 2);
  assert.equal(calls.length, 2);
});

test("btvCatalog (bingr.js): zonder lijst en bij een fout null", async () => {
  const {b} = setup(() => ({status: 500, data: {}}));
  assert.equal(await b.btvCatalog(), null);
});

test("setBtvList / setBtvWatched: lezen, wijzigen, terugzetten van profile.<id> (rest blijft); zelfde uuid als serie en video zijn twee wijzigingen", async () => {
  let doc = {pin: "9", progress: {["bingrtv:" + LOOSE]: {position: 1, duration: 9, updatedAt: "2026-12-01T00:00:00Z", playlistID: "bingrtv"}}};
  const {b, calls} = setup((url, body) => {
    if (body.action === "get_state") return ok({sections: {"profile.p1": {data: doc}}});
    if (body.action === "put_state") { doc = body.data; return ok({ok: true}); }
    return {status: 404, data: {}};
  });
  assert.equal(await b.setBtvList("p1", LOOSE, true), true);
  assert.deepEqual(doc.myList.map(e => e.id), ["bingrtv|bingrtv:" + LOOSE]);
  assert.equal(doc.pin, "9");
  assert.equal(await b.setBtvWatched("p1", LOOSE, true), true);
  assert.deepEqual(doc.watched.map(e => e.id), ["bingrtv|bingrtv:" + LOOSE]);
  assert.deepEqual(doc.progress, {});
  assert.equal(doc.myList.length, 1);
  assert.equal(await b.setBtvList("p1", LOOSE, false), true);
  assert.deepEqual(doc.myList, []); assert.equal(doc.watched.length, 1);
  assert.equal(b.pendingBtv("p1").length, 0);
  assert.equal(calls.filter(c => c.body?.action === "put_state").length, 3);
  assert.equal(calls.some(c => c.body?.action === "get_sources"), false);   // geen server nodig voor BingrTV
});

test("setBtvWatched: bij een fout in de wachtrij (met soort), een nieuwere actie vervangt de oudere, daarna lukt flush", async () => {
  let down = true, doc = {}, puts = 0;
  const {b, mem} = setup((url, body) => {
    if (down) return {status: 503, data: {}};
    if (body.action === "get_state") return ok({sections: {"profile.p1": {data: doc}}});
    if (body.action === "put_state") { puts++; doc = body.data; return ok({ok: true}); }
    return ok({});
  });
  assert.equal(await b.setBtvWatched("p1", E11, true), false);
  assert.equal(await b.setBtvList("p1", E11, true), false);
  assert.equal(await b.setBtvWatched("p1", E11, false), false);
  assert.deepEqual(b.pendingBtv("p1").map(o => [o.t, o.on]), [["btvlist", true], ["btvwatched", false]]);
  assert.ok(mem.get("track.bingr.mylistq"));
  down = false;
  assert.equal(await b.flushMyList(), 0);
  assert.equal(b.pendingBtv("p1").length, 0);
  assert.equal(L.bingrIndex(doc, null).btvInList(E11), true); assert.equal(L.bingrIndex(doc, null).btvWatched(E11), false);
  assert.equal(puts, 1);   // "niet gezien" van iets dat niet gezien is, schrijft niets
});

// ---- data.js: alles zonder Trakt-koppeling ----
function makeData(profile, over = {}) {
  const idx = {cur: L.bingrIndex(profile, null)};
  const cat = L.btvCatalog(RAW), writes = {list: [], seen: []};
  const engine = {linked: () => false, api: async () => { throw new Error("geen Trakt"); }, isWatched: () => false, isEpisodeWatched: () => false, isListed: () => false};
  const data = D.create({engine, clientID: () => "", bingr: () => idx.cur, kv: null,
    mylist: {ready: () => true, set: () => { throw new Error("TMDB-pad mag niet"); }},
    btv: {enabled: () => over.enabled !== false, catalog: over.catalog || (async () => cat), setList: (i, on) => writes.list.push([i.btv, on]), setSeen: (en, on) => writes.seen.push([en.video, on])}});
  return {data, idx, cat, writes};
}

test("data: zonder Trakt-koppeling staan BingrTV-series in Kijklijst, Verder kijken, Geschiedenis en Bibliotheek", async () => {
  const {data} = makeData(PROFILE);
  assert.equal(data.mode(), "none");
  const wl = await data.watchlist();
  assert.deepEqual(wl.map(i => i.btv), [LOOSE, S1]);
  assert.equal(wl.every(i => i.kind === "show"), true);
  const cont = await data.continueList();
  assert.equal(cont.length, 1);   // Kerstreeks: deel 2 in uitvoering; de losse film is niet begonnen (voortgang verwijderd)
  const c = cont[0];
  assert.deepEqual([c.show.btv, c.video, c.season, c.number, c.title, c.playback, c.pct, c.minutes, c.runtime, c.completed, c.aired], [S1, E12, 1, 2, "Deel 2", true, 33, 20, 30, 1, 3]);
  const hist = await data.history();
  assert.deepEqual(hist.map(r => r.video), [E12, E11]);   // nieuwste eerst
  assert.deepEqual([hist[1].season, hist[1].number, hist[1].item.btv], [1, 1, S1]);
  const lib = await data.library();
  assert.deepEqual(lib.map(i => i.btv).sort(), [LOOSE, S1].sort());
  const start = await data.startList();
  assert.deepEqual(start.map(r => [r.show.btv, r.video]), [[LOOSE, LOOSE]]);   // alleen wat je nog niet bent begonnen
});

test("data: volgende aflevering na een geziene (zonder voortgang) en een uitgekeken serie valt weg", async () => {
  const p = {watched: [{id: "bingrtv|bingrtv:" + E11, at: "2026-12-02T10:00:00Z"}], myList: []};
  const {data} = makeData(p);
  const c = (await data.continueList())[0];
  assert.deepEqual([c.video, c.playback, c.completed, c.leftEps], [E12, false, 1, 2]);
  const all = {watched: [E11, E12, E21].map(v => ({id: "bingrtv|bingrtv:" + v, at: "2026-12-02T10:00:00Z"}))};
  assert.deepEqual(await makeData(all).data.continueList(), []);
});

test("data: gezien per aflevering schrijft via btv.setSeen, toont meteen (override) en laat los zodra de wachtrij leeg is", async () => {
  const {data, writes} = makeData({});
  const en = {show: L.btvShow(L.btvCatalog(RAW).bySeries.get(S1)), season: 1, number: 1, title: "Deel 1", video: E11};
  assert.equal(data.isSeen(en), false);
  assert.equal(data.toggleSeen(en), true);
  assert.deepEqual(writes.seen, [[E11, true]]);
  assert.equal(data.isSeen(en), true); assert.equal(data.seenSource(en), "btv");
  data.releaseBtv([{id: E11, t: "btvwatched", on: true}]); assert.equal(data.isSeen(en), true);
  data.releaseBtv([]); assert.equal(data.isSeen(en), false);
});

test("data: Kijklijst-knop schrijft myList (geen TMDB-pad, geen Trakt), canMyList zonder TMDB-id, beoordelen en Trakt-lijsten doen niets", async () => {
  const {data, writes} = makeData({});
  const item = L.btvShow(L.btvCatalog(RAW).bySeries.get(S1));
  assert.equal(data.canMyList(item), true);
  assert.equal(data.inWatchlist(item), false);
  assert.equal(data.toggleWatchlist(item), true);
  assert.deepEqual(writes.list, [[S1, true]]);
  assert.equal(data.inWatchlist(item), true); assert.equal(data.inMyList(item), true); assert.equal(data.onTraktList(item), false);
  assert.equal(data.toggleWatchlist(item), false);
  assert.deepEqual(writes.list[1], [S1, false]);
  assert.equal(data.ratingOf(item), 0);
  assert.doesNotThrow(() => { data.setRating(item, 8); data.addToList({id: 1}, item); });
  assert.deepEqual((await data.watchlist()).map(i => i.btv), []);   // override "uit" telt mee
});

test("data: detail met seizoenen, voortgang en volgende aflevering; kinderprofiel (uit) toont niets", async () => {
  const {data} = makeData(PROFILE);
  const item = L.btvShow(L.btvCatalog(RAW).bySeries.get(S1));
  const d = await data.detail(item);
  assert.equal(d.series.seasons.length, 2);
  assert.deepEqual([d.progress.completed, d.progress.aired, d.next.video, d.next.number], [1, 3, E12, 2]);
  assert.equal(data.btvEpProgress(E12) > 0.3, true); assert.equal(data.btvEpProgress(E11), 0);
  const off = makeData(PROFILE, {enabled: false}).data;
  assert.deepEqual([await off.watchlist(), await off.continueList(), await off.history(), await off.library()], [[], [], [], []]);
  assert.equal(off.canMyList(item), false);
});

test("data: een BingrTV-sleutel waarvan de serie niet in de lijst staat wordt niet getoond (en gaat niet verloren in de index)", async () => {
  const gone = "eeeeeeee-0000-4000-8000-0000000000e1";
  const p = {...PROFILE, myList: [...PROFILE.myList, {id: "bingrtv|bingrtv:" + gone, at: "2026-12-07T10:00:00Z"}]};
  const {data, idx} = makeData(p);
  assert.deepEqual((await data.watchlist()).map(i => i.btv), [LOOSE, S1]);
  assert.equal(idx.cur.btvInList(gone), true);
});

test("data: btvAll toont alle zichtbare series ook zonder Mijn lijst (met aantal afleveringen); uit voor kinderprofiel en zonder lijst", async () => {
  const {data} = makeData({});   // lege profielsectie: niets in Mijn lijst
  const all = await data.btvAll();
  assert.deepEqual(all.map(i => [i.btv, i.title, i.eps, i.kind]), [[S1, "Kerstreeks", 3, "show"], [LOOSE, "Losse film", 1, "show"]]);   // niet HIDDEN (alleen Live TV)
  assert.equal(data.inWatchlist(all[0]), false); assert.equal(data.canMyList(all[0]), true);
  assert.deepEqual(await makeData({}, {enabled: false}).data.btvAll(), []);
  assert.deepEqual(await makeData({}, {catalog: async () => null}).data.btvAll(), []);
});
