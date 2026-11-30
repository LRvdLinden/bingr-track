"use strict";
const test = require("node:test");
const assert = require("node:assert");
const D = require("../web/data.js");
const L = require("../web/logic.js");

function make(handler) {
  const calls = [];
  const engine = {linked: () => true, api: async (path, opts) => { calls.push(path); return handler(path, opts); }, isWatched: () => false, isEpisodeWatched: () => false};
  return {data: D.create({engine, clientID: () => "cid"}), calls};
}
const show = id => ({title: "S" + id, year: 2020, ids: {trakt: id}});
const ok = data => ({status: 200, data, headers: {}});

test("Verder kijken: gestopte en verborgen series worden overgeslagen (hidden/dropped en hidden/progress_watched)", async () => {
  const {data, calls} = make(path => {
    if (path.startsWith("/users/hidden/dropped")) return ok([{type: "show", show: show(1)}]);
    if (path.startsWith("/users/hidden/progress_watched")) return ok([{type: "show", show: show(2)}]);
    if (path.startsWith("/sync/watched/shows")) return ok([1, 2, 3].map(id => ({last_watched_at: "2026-11-0" + id + "T10:00:00Z", show: show(id)})));
    if (path.startsWith("/sync/playback")) return ok([]);
    const m = path.match(/^\/shows\/(\d+)\/progress\/watched/);
    if (m) return ok({aired: 10, completed: 4, next_episode: {season: 1, number: 5, title: "Vijf", ids: {}}});
    return {status: 404, data: null};
  });
  const list = await data.continueList();
  assert.deepEqual(list.map(x => x.show.ids.trakt), [3]);
  assert.ok(calls.some(p => p.startsWith("/shows/3/progress/watched")));
  assert.ok(!calls.some(p => p.startsWith("/shows/1/") || p.startsWith("/shows/2/")));
  assert.ok(calls.some(p => p.startsWith("/sync/watched/shows?extended=noseasons")));
});

test("Verborgen-lijst kan niet laden: Verder kijken werkt gewoon door", async () => {
  const {data} = make(path => {
    if (path.startsWith("/users/hidden")) return {status: 500, data: null};
    if (path.startsWith("/sync/watched/shows")) return ok([{last_watched_at: "2026-11-01T10:00:00Z", show: show(7)}]);
    if (path.startsWith("/sync/playback")) return ok([]);
    return ok({aired: 3, completed: 1, next_episode: {season: 1, number: 2, ids: {}}});
  });
  assert.equal((await data.continueList()).length, 1);
});

test("Agenda gebruikt /calendars/my/shows en /calendars/my/movies (in stukken van hooguit 33 dagen)", async () => {
  const {data, calls} = make(() => ok([]));
  await data.calendarAll(new Date(2026, 10, 30), 40);
  const cal = calls.filter(p => p.startsWith("/calendars/my/"));
  assert.equal(cal.length, 4);
  assert.ok(cal.some(p => p.startsWith("/calendars/my/shows/2026-11-30/33")));
  assert.ok(cal.some(p => p.startsWith("/calendars/my/movies/2027-01-02/7")));
  assert.ok(!calls.some(p => p.startsWith("/calendars/all")));
});

test("Beoordelingen: juiste routes, 12 uur cache, oude cache bij een fout (429), geen cache na 24 uur", async () => {
  let fail = false, n = 0;
  const kv = new Map();
  const engine = {linked: () => true, api: async path => { n++; if (fail) return {status: 429, data: null, headers: {"retry-after": "30"}}; return {status: 200, data: {rating: 8, votes: 10, distribution: {"8": 10}}, headers: {}}; }};
  const data = D.create({engine, clientID: () => "cid", kv: {get: k => kv.get(k) || null, set: (k, v) => kv.set(k, v)}});
  const item = {kind: "show", title: "X", ids: {trakt: 5}};
  const real = Date.now; let clock = real();
  Date.now = () => clock;
  try {
    assert.equal((await data.ratingsFor(item)).score, 8);
    assert.equal((await data.ratingsFor(item)).score, 8);
    assert.equal(n, 1);   // cache
    clock += 13 * 3600000; fail = true;
    assert.equal((await data.ratingsFor(item)).score, 8);   // verlopen maar nog geen 24 uur: oude waarde bij 429
    assert.equal(n, 2);
    clock += 12 * 3600000;
    await assert.rejects(() => data.ratingsFor(item));       // ouder dan 24 uur: niet meer gebruiken
    fail = false;
    await data.ratingsFor({...item, ids: {trakt: 5}}, 2, 3);
  } finally { Date.now = real; }
  assert.ok([...kv.keys()].includes("r:/shows/5/ratings?extended=all"));
  assert.ok([...kv.keys()].includes("r:/shows/5/seasons/2/episodes/3/ratings?extended=all"));
  const m = await data.ratingsFor({kind: "movie", ids: {trakt: 9}});
  assert.equal(m.score, 8);
  assert.ok([...kv.keys()].includes("r:/movies/9/ratings?extended=all"));
});

test("Bingr-gezien telt mee (alleen lezen): markering, bron en Verder kijken schuift op", async () => {
  const idx = L.bingrIndex({watched: [{id: "w:e:tmdb:101|1-5", at: "2026-11-02T10:00:00Z"}, {id: "w:m:tmdb:603", at: "2026-11-02T10:00:00Z"}]}, null);
  const seenTrakt = new Set(["1x4"]);
  const engine = {linked: () => true, isWatched: () => false, isEpisodeWatched: (ids, s, e) => seenTrakt.has(s + "x" + e),
    api: async path => {
      if (path.startsWith("/users/hidden")) return {status: 200, data: [], headers: {}};
      if (path.startsWith("/sync/watched/shows")) return {status: 200, data: [{last_watched_at: "2026-11-01T10:00:00Z", show: {title: "Live", year: 2024, ids: {trakt: 1, tmdb: 101}}}], headers: {}};
      if (path.startsWith("/sync/playback")) return {status: 200, data: [], headers: {}};
      if (path.startsWith("/shows/1/progress/watched")) return {status: 200, data: {aired: 10, completed: 4, next_episode: {season: 1, number: 5, title: "Vijf", ids: {}}}, headers: {}};
      if (path.startsWith("/shows/1/seasons/1")) return {status: 200, data: [5, 6, 7].map(n => ({season: 1, number: n, title: "A" + n, first_aired: "2026-01-0" + n + "T00:00:00Z"})), headers: {}};
      if (path.startsWith("/shows/1/seasons")) return {status: 200, data: [{number: 1}], headers: {}};
      return {status: 404, data: null, headers: {}};
    }};
  const withBingr = D.create({engine, clientID: () => "cid", bingr: () => idx});
  const show = {kind: "show", title: "Live", year: 2024, ids: {trakt: 1, tmdb: 101}};
  const ep = n => ({show, season: 1, number: n});
  assert.equal(withBingr.isSeen(ep(5)), true);
  assert.equal(withBingr.seenSource(ep(5)), "bingr");
  assert.equal(withBingr.seenSource(ep(4)), "trakt");
  assert.equal(withBingr.seenSource(ep(6)), null);
  assert.equal(withBingr.movieSeen({kind: "movie", title: "M", ids: {tmdb: 603}}), true);
  const list = await withBingr.continueList();
  assert.equal(list[0].number, 6);        // 5 is in Bingr gezien: verder met 6
  assert.equal(list[0].completed, 5);
  const without = D.create({engine, clientID: () => "cid"});
  assert.equal(without.isSeen(ep(5)), false);
  assert.equal((await without.continueList())[0].number, 5);   // zonder Bingr gewoon Trakt
});
