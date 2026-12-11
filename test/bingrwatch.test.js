"use strict";
// Verder kijken en Geschiedenis uit het Bingr-profiel: werkt ook zonder Trakt-koppeling.
const test = require("node:test");
const assert = require("node:assert");
const D = require("../web/data.js");
const L = require("../web/logic.js");

const ok = data => ({status: 200, data, headers: {}});
const day = n => "2026-12-" + String(n).padStart(2, "0") + "T10:00:00Z";
const profile = {watched: [
  {id: "w:e:tmdb:101|1-1", at: day(1)}, {id: "w:e:tmdb:101|1-2", at: day(2)},      // Serie A: 2 gezien, volgende is 1-3
  {id: "w:e:t:onbekend|2020|1-1", at: day(3)},                                      // titelvorm: niet te vinden, valt weg
  {id: "w:m:tmdb:603", at: day(4)}, {id: "w:s:tmdb:101", at: day(2)}
]};
const handler = linked => path => {
  if (path.startsWith("/search/tmdb/101?type=show")) return ok([{type: "show", show: {title: "Serie A", year: 2020, ids: {trakt: 11, tmdb: 101}}}]);
  if (path.startsWith("/search/tmdb/603?type=movie")) return ok([{type: "movie", movie: {title: "Film B", year: 1999, ids: {trakt: 22, tmdb: 603}}}]);
  if (path.startsWith("/shows/11/seasons?")) return ok([{number: 1, episode_count: 4}]);
  if (path.startsWith("/shows/11/seasons/1")) return ok([1, 2, 3, 4].map(n => ({season: 1, number: n, title: "Afl " + n, first_aired: n < 4 ? "2026-01-0" + n + "T00:00:00Z" : "2099-01-01T00:00:00Z"})));
  if (linked && path.startsWith("/sync/history")) return ok([]);
  if (linked && path.startsWith("/sync/watched/shows")) return ok([]);
  if (linked && path.startsWith("/sync/playback")) return ok([]);
  if (linked && path.startsWith("/users/hidden")) return ok([]);
  return {status: 404, data: null, headers: {}};
};
const make = linked => {
  const calls = [];
  const engine = {linked: () => linked, api: async (p, o) => { calls.push(p); return handler(linked)(p, o); }, isWatched: () => false, isEpisodeWatched: () => false};
  return {data: D.create({engine, clientID: () => "cid", bingr: () => L.bingrIndex(profile, {items: {}})}), calls};
};

test("bingrIndex.watchLog: films en afleveringen met schrijfwijze, nieuwste eerst; verwijderd telt niet", () => {
  const idx = L.bingrIndex({watched: [{id: "w:e:tmdb:5|2-3", at: day(5)}, {id: "w:m:imdb:tt1", at: day(6)}, {id: "w:m:tmdb:7", at: day(1)}], removed: {watched: {"w:m:tmdb:7": day(2)}}}, null);
  const log = idx.watchLog();
  assert.deepEqual(log.episodes.map(e => [e.form, e.season, e.number]), [["tmdb:5", 2, 3]]);
  assert.deepEqual(log.movies.map(m => m.form), ["imdb:tt1"]);
});

for (const linked of [false, true]) {
  test("Verder kijken uit Bingr (" + (linked ? "met" : "zonder") + " Trakt): volgende uitgezonden aflevering, toekomstige niet", async () => {
    const {data} = make(linked);
    const list = await data.continueList();
    assert.equal(list.length, 1);
    assert.equal(list[0].show.title, "Serie A");
    assert.equal(list[0].number, 3);
    assert.equal(list[0].completed, 2);
    assert.equal(list[0].aired, 4);
  });
  test("Geschiedenis uit Bingr (" + (linked ? "met" : "zonder") + " Trakt): film en afleveringen, nieuwste eerst, onvindbare titel valt weg", async () => {
    const {data} = make(linked);
    const rows = await data.history();
    assert.deepEqual(rows.map(r => [r.item.title, r.season, r.number]), [["Film B", 0, 0], ["Serie A", 1, 2], ["Serie A", 1, 1]]);
  });
}

test("Geschiedenis: wat Trakt al heeft komt niet dubbel", async () => {
  const calls = [];
  const engine = {linked: () => true, isWatched: () => false, isEpisodeWatched: () => false, api: async p => {
    if (p.startsWith("/sync/history")) return ok([{watched_at: day(2), episode: {season: 1, number: 2, title: "Afl 2"}, show: {title: "Serie A", year: 2020, ids: {trakt: 11, tmdb: 101}}}]);
    return handler(true)(p);
  }};
  const data = D.create({engine, clientID: () => "cid", bingr: () => L.bingrIndex(profile, {items: {}})});
  const rows = await data.history();
  assert.equal(rows.filter(r => r.item.title === "Serie A" && r.number === 2).length, 1);
  assert.equal(rows.length, 3);
});

test("Verder kijken: een serie die Trakt al toont komt niet dubbel; zonder Bingr-gegevens verandert er niets", async () => {
  const engine = {linked: () => true, isWatched: () => false, isEpisodeWatched: () => false, api: async p => {
    if (p.startsWith("/sync/watched/shows")) return ok([{last_watched_at: day(2), show: {title: "Serie A", year: 2020, ids: {trakt: 11, tmdb: 101}}}]);
    if (p.startsWith("/shows/11/progress/watched")) return ok({aired: 4, completed: 2, next_episode: {season: 1, number: 3, title: "Afl 3", ids: {}}});
    return handler(true)(p);
  }};
  const withB = D.create({engine, clientID: () => "cid", bingr: () => L.bingrIndex(profile, {items: {}})});
  assert.equal((await withB.continueList()).length, 1);
  const without = D.create({engine, clientID: () => "cid"});
  assert.equal((await without.continueList()).length, 1);
});
