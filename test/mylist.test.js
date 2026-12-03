"use strict";
// Kijklijst schrijft ook naar Mijn lijst van het Bingr-account (put_state op profile.<id>), met wachtrij als het niet lukt.
const test = require("node:test");
const assert = require("node:assert");
const B = require("../web/bingr.js");
const D = require("../web/data.js");
const SID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

function setup(handler) {
  const mem = new Map(), calls = [];
  const store = {get: k => mem.has(k) ? mem.get(k) : null, set: (k, v) => mem.set(k, v), del: k => mem.delete(k)};
  const http = async (url, body, headers, method) => { calls.push({url, body, method}); return handler(url, body); };
  mem.set("track.bingr.session", JSON.stringify({access_token: "a", refresh_token: "r", user: {id: "u1"}}));
  const b = B.create({url: "https://x.supabase.co", key: "k", http, store});
  return {b, calls, mem};
}
const ok = data => ({status: 200, data});
const F = (n, kind, title = "T" + n, year = 2020) => ({kind, title, year, ids: {tmdb: n, trakt: n + 1000}});

test("setMyList: leest profile.<id>, zet de TMDB-titel erbij en schrijft het hele document terug (rest blijft)", async () => {
  let doc = {pin: "9", myList: [{id: SID + "|12", at: "2026-11-01T10:00:00Z"}], extra: {a: 1}};
  const {b, calls} = setup((url, body) => {
    if (body.action === "get_state") return ok({sections: {"profile.p1": {data: doc}}});
    if (body.action === "put_state") { doc = body.data; return ok({ok: true}); }
    return {status: 404, data: {}};
  });
  assert.equal(await b.setMyList("p1", F(603, "movie"), true), true);
  assert.deepEqual(doc.myList.map(e => e.id), [SID + "|12", SID + "|tmdb-movie-603"]);
  assert.equal(doc.pin, "9"); assert.deepEqual(doc.extra, {a: 1});
  assert.equal(calls.filter(c => c.body?.action === "put_state").length, 1);
  assert.equal(await b.setMyList("p1", F(603, "movie"), false), true);
  assert.deepEqual(doc.myList.map(e => e.id), [SID + "|12"]);
  assert.ok(doc.removed.myList[SID + "|tmdb-movie-603"]);
  assert.equal(b.pendingMyList("p1").length, 0);
});

test("setMyList: zonder bestaande server komt het server-id uit get_sources, anders de vaste UUID", async () => {
  let doc = null, sources = {mainSourceID: SID, sources: []};
  const {b} = setup((url, body) => {
    if (body.action === "get_state") return ok({sections: {}});
    if (body.action === "get_sources") return ok(sources);
    if (body.action === "put_state") { doc = body.data; return ok({ok: true}); }
    return {status: 404, data: {}};
  });
  await b.setMyList("p1", F(1, "show"), true);
  assert.equal(doc.myList[0].id, SID + "|tmdb-tv-1");
  sources = {sources: []};
  await b.setMyList("p1", F(2, "show"), true);
  assert.equal(doc.myList.find(e => e.id.endsWith("tmdb-tv-2")).id.split("|")[0], "00000000-0000-4000-8000-000000000b1e");
});

test("setMyList: bij een fout blijft de wijziging in de wachtrij; een nieuwere actie vervangt de oudere; daarna lukt flush", async () => {
  let down = true, doc = {myList: []}, puts = 0;
  const {b, mem} = setup((url, body) => {
    if (down) return {status: 503, data: {}};
    if (body.action === "get_state") return ok({sections: {"profile.p1": {data: doc}}});
    if (body.action === "put_state") { puts++; doc = body.data; return ok({ok: true}); }
    return ok({});
  });
  assert.equal(await b.setMyList("p1", F(1, "movie"), true), false);
  assert.equal(await b.setMyList("p1", F(1, "movie"), false), false);   // vervangt de vorige
  assert.equal(await b.setMyList("p1", F(2, "movie"), true), false);
  assert.deepEqual(b.pendingMyList("p1").map(o => [o.id, o.on]), [["tmdb-movie-1", false], ["tmdb-movie-2", true]]);
  assert.ok(JSON.parse(mem.get("track.bingr.mylistq")).length === 2);
  down = false;
  assert.equal(await b.flushMyList(), 0);
  assert.equal(b.pendingMyList("p1").length, 0);
  assert.deepEqual(doc.myList.map(e => e.id.split("|")[1]), ["tmdb-movie-2"]);   // film 1 was aan→uit: niets te doen
  assert.equal(puts, 1);
});

test("wachtrij van een ander account wordt niet naar dit account geschreven", async () => {
  const {b, mem, calls} = setup(() => ok({}));
  mem.set("track.bingr.mylistq", JSON.stringify([{uid: "ander", pid: "p9", id: "tmdb-movie-9", on: true, at: 1}]));
  assert.equal(await b.flushMyList(), 0);
  assert.equal(calls.length, 0);
  assert.equal(JSON.parse(mem.get("track.bingr.mylistq")).length, 1);
});

test("data: Kijklijst zet Trakt én Mijn lijst, zonder Trakt alleen Mijn lijst; weergave meteen, ook zonder TMDB-id niets bij Bingr", () => {
  const sets = [], trakt = [];
  const mk = (linked) => D.create({
    engine: {linked: () => linked, isListed: () => false, setWatchlist: (...a) => trakt.push(a)},
    clientID: () => linked ? "cid" : "", demo: () => false,
    mylist: {ready: () => true, set: (item, on, key) => sets.push([key, on])}
  });
  const film = {kind: "movie", title: "F", ids: {tmdb: 603, trakt: 1}}, zonder = {kind: "movie", title: "Z", ids: {trakt: 2}};
  let d = mk(true);
  assert.equal(d.inWatchlist(film), false);
  d.toggleWatchlist(film);
  assert.deepEqual(sets, [["movie:tmdb:603", true]]); assert.equal(trakt.length, 1);
  assert.equal(d.inWatchlist(film), true); assert.equal(d.inMyList(film), true);
  d.toggleWatchlist(zonder); assert.equal(sets.length, 1); assert.equal(trakt.length, 2);   // geen TMDB-id: alleen Trakt
  d.setListOverride("movie:tmdb:603", null); assert.equal(d.inMyList(film), false);
  d = mk(false); sets.length = 0; trakt.length = 0;
  assert.equal(d.canMyList(film), true);
  d.toggleWatchlist(film, true);
  assert.equal(trakt.length, 0); assert.deepEqual(sets, [["movie:tmdb:603", true]]);
  d.toggleWatchlist(film, false); assert.equal(d.inMyList(film), false);
});

test("uitzetten haalt ook een server-sleutel weg waarvan de catalogmeta dezelfde titel is (TMDB-id of titel + jaar)", async () => {
  let doc = {myList: [{id: SID + "|s9", at: "2026-11-01T10:00:00Z"}, {id: SID + "|s10", at: "2026-11-01T10:00:00Z"}, {id: "x|tmdb-tv-105", at: "2026-11-02T10:00:00Z"}, {id: SID + "|s11", at: "2026-11-01T10:00:00Z"}]};
  const meta = {items: {[SID + "|s9"]: {t: "Trendserie", y: 2024, k: "series", tmdb: 105}, [SID + "|s10"]: {t: "Trend Serie", y: 2025, k: "series"}, [SID + "|s11"]: {t: "Andere", y: 2020, k: "series", tmdb: 5}}};
  const {b} = setup((url, body) => {
    if (body.action === "get_state") return ok({sections: {"profile.p1": {data: doc}, catalogmeta: {data: meta}}});
    if (body.action === "put_state") { doc = body.data; return ok({ok: true}); }
    return {status: 404, data: {}};
  });
  assert.equal(await b.setMyList("p1", {kind: "show", title: "Trendserie", year: 2024, ids: {tmdb: 105}}, false), true);
  assert.deepEqual(doc.myList.map(e => e.id), [SID + "|s11"]);    // s9 (TMDB), s10 (titel ±1 jaar) en de TMDB-vorm zijn weg; een andere titel blijft
  assert.ok(doc.removed.myList[SID + "|s9"] && doc.removed.myList["x|tmdb-tv-105"] && doc.removed.myList[SID + "|s10"]);
  // aanzetten terwijl hij al via een server in Mijn lijst staat: niets schrijven
  doc = {myList: [{id: SID + "|s9", at: "2026-11-01T10:00:00Z"}]}; let puts = 0;
  const two = setup((url, body) => {
    if (body.action === "get_state") return ok({sections: {"profile.p1": {data: doc}, catalogmeta: {data: meta}}});
    if (body.action === "put_state") { puts++; return ok({ok: true}); }
    return {status: 404, data: {}};
  });
  assert.equal(await two.b.setMyList("p1", {kind: "show", title: "Trendserie", year: 2024, ids: {tmdb: 105}}, true), true);
  assert.equal(puts, 0);
});
