"use strict";
const test = require("node:test");
const assert = require("node:assert");
const {createEngine} = require("../web/trakt-core.js");

function setup(handler, opts = {}) {
  const files = new Map(); const calls = []; const sleeps = []; let t = opts.start || 1_000_000_000_000;
  const deps = {
    now: () => t,
    timers: {setTimeout: () => 0, clearTimeout() {}},
    sleep: async ms => { sleeps.push(ms); t += ms; },
    getClient: () => ({id: "cid", secret: "sec"}),
    store: {read: async k => files.get(k) ?? null, write: async (k, v) => { files.set(k, v); }, clear: async k => { files.delete(k); }},
    http: async (url, body, headers, method) => { calls.push({url, body, headers, method}); return handler({url, body, headers, method, calls}); },
  };
  const engine = createEngine(deps);
  return {engine, files, calls, sleeps, advance: ms => { t += ms; }, now: () => t};
}
const ok = data => ({status: 200, data});
const fresh = (s, left = 20 * 3600) => ({access_token: "A1", refresh_token: "R1", expires_in: left, created_at: Math.floor(s.now() / 1000)});

test("token met genoeg looptijd wordt niet ververst", async () => {
  const s = setup(() => ok({}));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  assert.equal(await s.engine.token(), "A1");
  assert.equal(s.calls.filter(c => c.url.endsWith("/oauth/token")).length, 0);
});

test("minder dan een uur: één verversing, ook bij gelijktijdige aanroepen, en nieuwe sessie bewaard", async () => {
  const s = setup(({url}) => url.endsWith("/oauth/token") ? ok({access_token: "A2", refresh_token: "R2", expires_in: 86400, created_at: Math.floor(1_000_000_000_000 / 1000)}) : ok([]));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s, 1800), "cid");
  s.calls.length = 0;
  const [a, b, c] = await Promise.all([s.engine.token(), s.engine.token(), s.engine.token()]);
  assert.deepEqual([a, b, c], ["A2", "A2", "A2"]);
  assert.equal(s.calls.filter(x => x.url.endsWith("/oauth/token")).length, 1);
  assert.equal(JSON.parse(s.files.get("session")).refresh_token, "R2");
});

test("mislukte verversing (netwerk) wist de sessie niet", async () => {
  const s = setup(({url}) => { if (url.endsWith("/oauth/token")) throw new Error("offline"); return ok([]); });
  await s.engine.load("u1"); await s.engine.setSession(fresh(s, 1800), "cid");
  await s.engine.token();
  assert.equal(s.engine.linked(), true);
  assert.ok(s.files.get("session"));
});

test("geweigerd refresh-token: sessie blijft, needsRelink gaat aan, wachtrij blijft", async () => {
  const s = setup(({url}) => url.endsWith("/oauth/token") ? {status: 400, data: {error: "invalid_grant"}} : {status: 401, data: null});
  await s.engine.load("u1"); await s.engine.setSession(fresh(s, 1800), "cid");
  s.engine.markWatched("movies", {tmdb: 603});
  await s.engine.flush();
  assert.equal(s.engine.needsRelink, true);
  assert.equal(s.engine.linked(), true);
  assert.equal(s.engine.queue.length, 1);
  assert.ok(s.files.get("session"));
});

test("401 op een verzoek: één verversing en één nieuwe poging", async () => {
  let n = 0;
  const s = setup(({url, headers}) => {
    if (url.endsWith("/oauth/token")) return ok({access_token: "A2", refresh_token: "R2", expires_in: 86400, created_at: Math.floor(1_000_000_000_000 / 1000)});
    n++; return headers.Authorization === "Bearer A2" ? ok({ok: 1}) : {status: 401, data: null};
  });
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  const r = await s.engine.api("/sync/last_activities");
  assert.equal(r.status, 200); assert.equal(n, 2);
});

test("kijkactie komt in de wachtrij met watched_at en gaat weg na succes", async () => {
  const s = setup(() => ok({added: {movies: 1}}));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  s.engine.markWatched("movies", {tmdb: 603, imdb: "tt0133093"}, true, new Date("2026-11-27T10:00:00Z"));
  await s.engine.flush();
  const post = s.calls.find(c => c.url.endsWith("/sync/history"));
  assert.equal(post.body.movies[0].watched_at, "2026-11-27T10:00:00.000Z");
  assert.deepEqual(post.body.movies[0].ids, {tmdb: 603, imdb: "tt0133093"});
  assert.equal(s.engine.queue.length, 0);
  assert.equal(s.files.has("queue"), false);
});

test("netwerkfout: item blijft bewaard met uitstel; nieuwe engine leest wachtrij uit de kluis", async () => {
  const s = setup(({url}) => { if (url.includes("/sync/")) throw new Error("offline"); return ok({}); });
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  s.engine.markWatched("movies", {tmdb: 1});
  await s.engine.flush();
  assert.equal(s.engine.queue.length, 1);
  assert.equal(s.engine.queue[0].tries, 1);
  const again = createEngine({now: () => s.now(), timers: {setTimeout: () => 0, clearTimeout() {}}, getClient: () => null,
    store: {read: async k => s.files.get(k) ?? null, write: async () => {}, clear: async () => {}}, http: async () => ok({})});
  await again.load("u1");
  assert.equal(again.queue.length, 1);
});

test("watchlist aan en weer uit voor het versturen: laatste actie wint", async () => {
  const s = setup(() => ok({}));
  await s.engine.load("u1");   // niet gekoppeld: alles blijft in de wachtrij
  await s.engine.setSession(fresh(s), "cid");
  s.engine.setWatchlist("movies", {tmdb: 5}, true);
  s.engine.setWatchlist("movies", {tmdb: 5}, false);
  await s.engine.flush();
  const paths = s.calls.map(c => c.url.replace("https://api.trakt.tv", ""));
  assert.ok(!paths.includes("/sync/watchlist"));
});

test("400 laat het item vallen (lukt nooit), 429 wacht, wachtrij loopt niet vast", async () => {
  let mode = 400;
  const s = setup(() => ({status: mode, data: null, headers: {"retry-after": "30"}}));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  s.engine.setRating("movies", {tmdb: 9}, 8);
  await s.engine.flush();
  assert.equal(s.engine.queue.length, 0);
  mode = 429;
  s.engine.setRating("movies", {tmdb: 9}, 7);
  await s.engine.flush();
  assert.equal(s.engine.queue.length, 1);
  assert.ok(s.engine.queue[0].nextAt > s.now());
});

test("ophalen: gezien, beoordeeld en watchlist worden herkend op tmdb/imdb/trakt-id", async () => {
  const s = setup(({url}) => {
    if (url.endsWith("/sync/last_activities")) return ok({movies: {watched_at: "x"}, episodes: {}, shows: {}, seasons: {}, lists: {}, watchlist: {}});
    if (url.endsWith("/sync/watched/movies")) return ok([{movie: {ids: {trakt: 1, tmdb: 603, imdb: "tt0133093"}}}]);
    if (url.endsWith("/sync/watched/shows")) return ok([{show: {ids: {trakt: 2, tmdb: 1396}}, seasons: [{number: 1, episodes: [{number: 1}]}]}]);
    if (url.endsWith("/sync/ratings")) return ok([{rating: 9, movie: {ids: {tmdb: 603}}}]);
    if (url.endsWith("/sync/watchlist")) return ok([{show: {ids: {tmdb: 1399}}}]);
    return ok([]);
  });
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  const r = await s.engine.pull(true);
  assert.equal(r.changed, true);
  assert.equal(s.engine.isWatched("movies", {imdb: "tt0133093"}), true);
  assert.equal(s.engine.isWatched("movies", {tmdb: 999}), false);
  assert.equal(s.engine.isEpisodeWatched({tmdb: 1396}, 1, 1), true);
  assert.equal(s.engine.isEpisodeWatched({tmdb: 1396}, 1, 2), false);
  assert.equal(s.engine.ratingOf("movies", {tmdb: 603}), 9);
  assert.equal(s.engine.isListed("shows", {tmdb: 1399}), true);
});

test("ontkoppelen wist sessie en wachtrij", async () => {
  const s = setup(() => ok({}));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  await s.engine.unlink();
  assert.equal(s.engine.linked(), false);
  assert.equal(s.files.size, 0);
});

test("OAuth (verversen) gaat naar auth.trakt.tv, de rest naar api.trakt.tv; nooit intrekken", async () => {
  const s = setup(({url}) => url.includes("/oauth/token") ? ok({access_token: "A2", refresh_token: "R2", expires_in: 86400, created_at: Math.floor(1_000_000_000_000 / 1000)}) : ok([]));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s, 1800), "cid");
  await s.engine.api("/sync/last_activities");
  assert.ok(s.calls.some(c => c.url === "https://auth.trakt.tv/oauth/token"));
  assert.ok(s.calls.some(c => c.url === "https://api.trakt.tv/sync/last_activities"));
  assert.ok(!s.calls.some(c => c.url.includes("api.trakt.tv/oauth")));
  await s.engine.unlink();
  assert.ok(!s.calls.some(c => c.url.includes("/oauth/revoke")), "het token is ook van Bingr: nooit intrekken");
  assert.equal(s.engine.linked(), false);
});

function sharedEngine(handler, state) {
  const files = new Map(); const calls = []; let t = 1_000_000_000_000;
  const deps = {now: () => t, timers: {setTimeout: () => 0, clearTimeout() {}}, sleep: async ms => { t += ms; }, getClient: () => ({id: "cid", secret: "sec"}),
    store: {read: async k => files.get(k) ?? null, write: async (k, v) => { files.set(k, v); }, clear: async k => { files.delete(k); }},
    http: async (url, body, headers, method) => { calls.push({url, body, headers, method}); return handler({url, body, headers, method, calls}); },
    loadSharedTokens: async () => { if (state.fail) throw new Error("offline"); return state.tokens; },
    saveSharedTokens: async tok => { if (state.saveFail) throw new Error("offline"); state.saved.push(tok); state.tokens = tok; return null; }};
  return {engine: createEngine(deps), calls, files, now: () => t, advance: ms => { t += ms; }};
}
const pair = (access, refresh, at) => ({access_token: access, refresh_token: refresh, expiresAt: at});

test("Bingr-token: wordt uit het account overgenomen (geen eigen koppelflow)", async () => {
  const state = {tokens: pair("BA", "BR", 1_000_000_000_000 + 20 * 3600_000), saved: []};
  const s = sharedEngine(() => ok([]), state);
  await s.engine.load("u1");
  assert.equal(s.engine.linked(), false);
  await s.engine.syncShared();
  assert.equal(s.engine.linked(), true);
  assert.equal(await s.engine.token(), "BA");
  assert.equal(s.calls.filter(c => c.url.includes("/oauth/")).length, 0);
});

test("Bingr-token: na verversen direct het nieuwe paar terug in het Bingr-account", async () => {
  const state = {tokens: pair("BA", "BR", 1_000_000_000_000 + 1800_000), saved: []};
  const s = sharedEngine(({url, body}) => url.endsWith("/oauth/token") ? ok({access_token: "A2", refresh_token: "R2", expires_in: 86400, created_at: 1_000_000_000}) : ok([]), state);
  await s.engine.load("u1"); await s.engine.syncShared();
  assert.equal(await s.engine.token(), "A2");
  const used = s.calls.find(c => c.url.endsWith("/oauth/token")).body;
  assert.equal(used.refresh_token, "BR"); assert.equal(used.client_id, "cid");
  assert.equal(state.saved.length, 1);
  assert.equal(state.saved[0].access_token, "A2"); assert.equal(state.saved[0].refresh_token, "R2");
});

test("Bingr-token: heeft het account al een nieuwer paar, dan niet verversen maar overnemen", async () => {
  const state = {tokens: pair("BA", "BR", 1_000_000_000_000 + 1800_000), saved: []};
  const s = sharedEngine(() => ok([]), state);
  await s.engine.load("u1"); await s.engine.syncShared();
  state.tokens = pair("NA", "NR", 1_000_000_000_000 + 24 * 3600_000);   // Bingr verversde net
  assert.equal(await s.engine.token(), "NA");
  assert.equal(s.calls.filter(c => c.url.endsWith("/oauth/token")).length, 0);
});

test("Bingr-token: invalid_grant, maar het account heeft een nieuwer paar: overnemen, niet opnieuw koppelen", async () => {
  const state = {tokens: pair("BA", "BR", 1_000_000_000_000 + 1800_000), saved: []};
  let loads = 0;
  const s = sharedEngine(({url}) => url.endsWith("/oauth/token") ? {status: 400, data: {error: "invalid_grant"}} : ok([]), state);
  await s.engine.load("u1"); await s.engine.syncShared();
  const orig = state.tokens;
  Object.defineProperty(state, "tokens", {get() { loads++; return loads >= 2 ? pair("NA", "NR", 1_000_000_000_000 + 24 * 3600_000) : orig; }, configurable: true});
  assert.equal(await s.engine.token(), "NA");
  assert.equal(s.engine.needsRelink, false);
});

test("Bingr-token: blijvend invalid_grant geeft 'Koppel Trakt opnieuw in Bingr' en de sessie blijft", async () => {
  const state = {tokens: pair("BA", "BR", 1_000_000_000_000 + 1800_000), saved: []};
  const s = sharedEngine(({url}) => url.endsWith("/oauth/token") ? {status: 400, data: {error: "invalid_grant"}} : ok([]), state);
  await s.engine.load("u1"); await s.engine.syncShared();
  await s.engine.token();
  assert.equal(s.engine.needsRelink, true);
  assert.equal(s.engine.status().errorKey, "relink");
  assert.equal(s.engine.linked(), true);
  assert.equal(state.saved.length, 0);
});

test("Bingr-token: terugzetten mislukt (offline), dan later opnieuw; Bingr-storing logt niemand uit", async () => {
  const state = {tokens: pair("BA", "BR", 1_000_000_000_000 + 1800_000), saved: [], saveFail: true};
  const s = sharedEngine(({url}) => url.endsWith("/oauth/token") ? ok({access_token: "A2", refresh_token: "R2", expires_in: 86400, created_at: 1_000_000_000}) : ok([]), state);
  await s.engine.load("u1"); await s.engine.syncShared();
  await s.engine.token();
  assert.equal(state.saved.length, 0);
  state.saveFail = false;
  await s.engine.tick();
  assert.equal(state.saved.length, 1);
  assert.equal(state.saved[0].refresh_token, "R2");
  state.fail = true;
  await s.engine.syncShared();
  assert.equal(s.engine.linked(), true);   // storing in Bingr: niets veranderen
});

test("Bingr-token: in Bingr losgekoppeld, dan stopt Track ook (lokaal, zonder in te trekken)", async () => {
  const state = {tokens: pair("BA", "BR", 1_000_000_000_000 + 20 * 3600_000), saved: []};
  const s = sharedEngine(() => ok([]), state);
  await s.engine.load("u1"); await s.engine.syncShared();
  assert.equal(s.engine.linked(), true);
  state.tokens = null;
  await s.engine.syncShared();
  assert.equal(s.engine.linked(), false);
  assert.ok(!s.calls.some(c => c.url.includes("/oauth/revoke")));
});

test("refresh-token is single-use: beide tokens worden vervangen, ook zonder nieuwe refresh-token", async () => {
  const s = setup(({url}) => url.endsWith("/oauth/token") ? ok({access_token: "A2", expires_in: 86400, created_at: Math.floor(1_000_000_000_000 / 1000)}) : ok([]));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s, 1800), "cid");
  await s.engine.token();
  const saved = JSON.parse(s.files.get("session"));
  assert.equal(saved.access_token, "A2");
  assert.equal(saved.refresh_token, "");   // de oude is verbruikt en wordt niet hergebruikt
});

test("invalid_grant bij verversen: Opnieuw koppelen (errorKey relink), sessie blijft", async () => {
  const s = setup(({url}) => url.endsWith("/oauth/token") ? {status: 400, data: {error: "invalid_grant"}} : ok([]));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s, 1800), "cid");
  await s.engine.token();
  assert.equal(s.engine.needsRelink, true);
  assert.equal(s.engine.status().errorKey, "relink");
  assert.equal(s.engine.linked(), true);
  const t = setup(({url}) => url.endsWith("/oauth/token") ? {status: 400, data: {error: "invalid_request"}} : ok([]));
  await t.engine.load("u1"); await t.engine.setSession(fresh(t, 1800), "cid");
  await t.engine.token();
  assert.equal(t.engine.needsRelink, false);   // andere fout: niet meteen opnieuw koppelen
});

test("429: Retry-After wordt gerespecteerd, ook voor andere verzoeken", async () => {
  let n = 0;
  const s = setup(() => { n++; return {status: 429, data: null, headers: {"Retry-After": "40"}}; });
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  assert.equal((await s.engine.api("/sync/last_activities")).status, 429);
  assert.equal((await s.engine.api("/sync/watchlist")).status, 429);
  assert.equal(n, 1);   // tweede verzoek gaat niet eens de deur uit
  s.advance(41_000);
  await s.engine.api("/sync/watchlist");
  assert.equal(n, 2);
});

test("maximaal 1 schrijfverzoek per seconde", async () => {
  const s = setup(() => ok({}));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  await Promise.all([s.engine.api("/sync/history", {body: {movies: []}}), s.engine.api("/sync/ratings", {body: {movies: []}}), s.engine.api("/sync/watchlist", {body: {movies: []}})]);
  assert.equal(s.sleeps.length, 2);
  assert.ok(s.sleeps.every(ms => ms > 0 && ms <= 1000));
  s.sleeps.length = 0;
  await Promise.all([s.engine.api("/sync/last_activities"), s.engine.api("/sync/watchlist")]);
  assert.equal(s.sleeps.length, 0);   // GET's zijn niet beperkt
});

test("ophalen: afleveringen alleen bij verandering, anders extended=noseasons", async () => {
  let acts = {movies: {}, episodes: {watched_at: "1"}, shows: {}, seasons: {}, lists: {}, watchlist: {}};
  const s = setup(({url}) => {
    if (url.endsWith("/sync/last_activities")) return ok(acts);
    if (url.includes("/sync/watched/shows")) return ok([{show: {ids: {trakt: 2, tmdb: 1396}}, seasons: url.includes("noseasons") ? undefined : [{number: 1, episodes: [{number: 1}]}]}]);
    return ok([]);
  });
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  await s.engine.pull();
  assert.ok(s.calls.some(c => c.url.endsWith("/sync/watched/shows")));   // eerste keer volledig
  assert.equal(s.engine.isEpisodeWatched({tmdb: 1396}, 1, 1), true);
  s.calls.length = 0;
  acts = {...acts, shows: {hidden_at: "2"}};
  await s.engine.pull();
  assert.ok(s.calls.some(c => c.url.endsWith("/sync/watched/shows?extended=noseasons")));
  assert.ok(!s.calls.some(c => c.url.endsWith("/sync/watched/shows")));
  assert.equal(s.engine.isEpisodeWatched({tmdb: 1396}, 1, 1), true);   // afleveringen blijven bewaard
  assert.equal(s.engine.isWatched("shows", {tmdb: 1396}), true);
});

test("verlopen token + refresh zonder geheim (invalid_client): geen relink, duidelijke reden, sessie blijft", async () => {
  const s = setup(({url}) => url.endsWith("/oauth/token") ? {status: 401, data: {error: "invalid_client"}} : ok([]));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s, 1), "cid");
  s.advance(5000);
  const r = await s.engine.api("/sync/watched/shows");
  assert.equal(r.status, 401);
  assert.equal(r.relink, false);
  assert.equal(r.reason, "refresh");
  assert.equal(r.detail, "401");
  assert.equal(s.engine.needsRelink, false);
  assert.equal(s.engine.linked(), true);
});

test("verlopen token + netwerkfout bij verversen: reden refresh/network", async () => {
  const s = setup(({url}) => { if (url.endsWith("/oauth/token")) throw new Error("offline"); return ok([]); });
  await s.engine.load("u1"); await s.engine.setSession(fresh(s, 1), "cid");
  s.advance(5000);
  const r = await s.engine.api("/sync/watched/shows");
  assert.deepEqual([r.status, r.reason, r.detail], [401, "refresh", "network"]);
});

test("mislukte verversing: valt terug op het nieuwere paar uit Bingr", async () => {
  let shared = null;
  const files = new Map(); let t = 1_000_000_000_000; const calls = [];
  const engine = createEngine({
    now: () => t, timers: {setTimeout: () => 0, clearTimeout() {}}, sleep: async () => {},
    getClient: () => ({id: "cid", secret: ""}),
    loadSharedTokens: async () => shared,
    store: {read: async k => files.get(k) ?? null, write: async (k, v) => { files.set(k, v); }, clear: async k => { files.delete(k); }},
    http: async (url, body, headers) => { calls.push({url, headers}); return url.endsWith("/oauth/token") ? {status: 401, data: {error: "invalid_client"}} : ok([]); },
  });
  await engine.load("u1");
  await engine.setSession({access_token: "OLD", refresh_token: "R", expires_in: 1, created_at: Math.floor(t / 1000)}, "cid");
  t += 5000;
  shared = {access_token: "NEW", refresh_token: "R2", expiresAt: t + 20 * 3600 * 1000};
  const r = await engine.api("/sync/watched/shows");
  assert.equal(r.status, 200);
  assert.equal(calls.at(-1).headers.Authorization, "Bearer NEW");
});

test("zonder sessie: reden 'unlinked'", async () => {
  const s = setup(() => ok([]));
  await s.engine.load("u1");
  const r = await s.engine.api("/sync/watched/shows");
  assert.equal(r.reason, "unlinked");
});

test("apparaatcode: code aanvragen, wachten, goedgekeurd geeft een eigen sessie", async () => {
  let polls = 0;
  const s = setup(({url, body}) => {
    if (url.endsWith("/oauth/device/code")) { assert.equal(body.client_id, "cid"); assert.equal(body.code_challenge_method, "S256"); assert.match(body.code_challenge, /^[A-Za-z0-9_-]{43}$/); assert.ok(url.startsWith("https://auth.trakt.tv/")); return ok({device_code: "D1", user_code: "ABCD1234", verification_url: "https://trakt.tv/activate", expires_in: 600, interval: 5}); }
    if (url.endsWith("/oauth/device/token")) {
      assert.equal(body.code, "D1"); assert.equal(body.client_id, "cid"); assert.match(body.code_verifier, /^[A-Za-z0-9_-]{60,}$/);
      return ++polls < 2 ? {status: 400, data: null} : ok({access_token: "OWN", refresh_token: "OR", expires_in: 7200, created_at: Math.floor(1_000_000_000_000 / 1000)});
    }
    return ok([]);
  });
  await s.engine.load("u1");
  const dl = await s.engine.startDeviceLink();
  assert.equal(dl.userCode, "ABCD1234"); assert.equal(dl.interval, 5000); assert.equal(dl.verificationURL, "https://trakt.tv/activate");
  assert.equal(await s.engine.pollDeviceLink(dl.deviceCode), "pending");
  assert.equal(s.engine.linked(), false);
  assert.equal(await s.engine.pollDeviceLink(dl.deviceCode), "linked");
  assert.equal(s.engine.linked(), true);
  assert.equal(JSON.parse(s.files.get("session")).own, true);
});

test("apparaatcode: verlopen, geweigerd of ongeldig = failed; 429 = slow; zonder geheim geen koppeling", async () => {
  for (const [status, want] of [[410, "failed"], [418, "failed"], [404, "failed"], [409, "failed"], [429, "slow"]]) {
    const s = setup(() => ({status, data: null, headers: {"retry-after": "1"}}));
    await s.engine.load("u1");
    assert.equal(await s.engine.pollDeviceLink("D"), want, String(status));
    assert.equal(s.engine.linked(), false);
  }
});

test("ownSessionsOnly: een sessie zonder `own` (uit Bingr overgenomen) wordt bij het laden weggegooid, de wachtrij blijft", async () => {
  const files = new Map([["session", JSON.stringify({access_token: "OLD", refresh_token: "R", expiresAt: 9e15, clientID: "cid"})],
    ["queue", JSON.stringify([{path: "/sync/history", at: 1_000_000_000_000, key: "k"}])]]);
  const mk = own => createEngine({now: () => 1_000_000_000_000, timers: {setTimeout: () => 0, clearTimeout() {}}, sleep: async () => {}, getClient: () => ({id: "cid", secret: "sec"}),
    ownSessionsOnly: own, store: {read: async k => files.get(k) ?? null, write: async (k, v) => { files.set(k, v); }, clear: async k => { files.delete(k); }},
    http: async () => ({status: 200, data: []})});
  const e = mk(true); await e.load("u1");
  assert.equal(e.linked(), false);
  assert.equal(files.has("session"), false);
  assert.equal(e.status().pending, 1);
  files.set("session", JSON.stringify({access_token: "OWN", refresh_token: "R", expiresAt: 9e15, clientID: "cid", own: true}));
  const e2 = mk(true); await e2.load("u1");
  assert.equal(e2.linked(), true);
});

test("authCall (server met het geheim): code, controle en verversen gaan niet rechtstreeks naar Trakt", async () => {
  const calls = [];
  const files = new Map();
  let t = 1_000_000_000_000;
  const e = createEngine({now: () => t, timers: {setTimeout: () => 0, clearTimeout() {}}, sleep: async () => {}, getClient: () => ({id: "cid", secret: ""}),
    authCall: async (step, extra) => {
      calls.push([step, extra]);
      if (step === "code") return {status: 200, data: {device_code: "DC", user_code: "UC123456", verification_url: "https://trakt.tv/activate", expires_in: 600, interval: 5}};
      if (step === "poll") return {status: 200, data: {access_token: "A1", refresh_token: "R1", expires_in: 1800, created_at: Math.floor(t / 1000)}};
      return {status: 200, data: {access_token: "A2", refresh_token: "R2", expires_in: 86400, created_at: Math.floor(t / 1000)}};
    },
    store: {read: async k => files.get(k) ?? null, write: async (k, v) => { files.set(k, v); }, clear: async k => { files.delete(k); }},
    http: async url => { assert.ok(!/oauth/.test(url), "oauth rechtstreeks naar Trakt: " + url); return {status: 200, data: []}; }});
  await e.load("u1");
  const dl = await e.startDeviceLink();
  assert.equal(await e.pollDeviceLink(dl.deviceCode), "linked");
  assert.equal(await e.token(), "A2");   // minder dan een uur geldig: verversen via de server
  assert.deepEqual(calls.map(c => c[0]), ["code", "poll", "refresh"]);
  assert.deepEqual(calls[2][1], {refresh_token: "R1"});
  assert.equal(JSON.parse(files.get("session")).refresh_token, "R2");
});

test("authCall: 403 (geen Lifetime) bij het aanvragen van de code geeft een fout met status 403", async () => {
  const e = createEngine({now: () => 1e12, timers: {setTimeout: () => 0, clearTimeout() {}}, sleep: async () => {}, getClient: () => ({id: "cid", secret: ""}),
    authCall: async () => ({status: 403, data: null}), store: {read: async () => null, write: async () => {}, clear: async () => {}}, http: async () => ({status: 200, data: []})});
  await e.load("u1");
  await assert.rejects(e.startDeviceLink(), err => err.status === 403);
});

// ---- gelijktijdigheid: twee tabbladen, tijdelijke fouten, verlies melden ----
function twoTabs(handler) {
  const files = new Map(); const calls = []; let t = 1_000_000_000_000;
  const mk = (tabLock) => createEngine({now: () => t, timers: {setTimeout: () => 0, clearTimeout() {}}, sleep: async ms => { t += ms; }, getClient: () => ({id: "cid", secret: "sec"}),
    store: {read: async k => files.get(k) ?? null, write: async (k, v) => { files.set(k, v); }, clear: async k => { files.delete(k); }},
    http: async (url, body, headers, method) => { calls.push({url, body, method}); return handler({url, body, method, calls}); }, tabLock});
  return {files, calls, mk, advance: ms => { t += ms; }, now: () => t};
}
const freshSession = s => ({access_token: "A1", refresh_token: "R1", expires_in: 20 * 3600, created_at: Math.floor(s.now() / 1000)});

test("twee tabbladen: wijzigingen uit beide wachtrijen blijven bewaard (samenvoegen in de kluis)", async () => {
  const s = twoTabs(() => ({status: 503, data: null}));
  const a = s.mk(), b = s.mk();
  await a.load("u1"); await a.setSession(freshSession(s), "cid"); await b.load("u1");
  a.markWatched("movies", {tmdb: 1}); await new Promise(r => setImmediate(r));
  b.markWatched("movies", {tmdb: 2}); await new Promise(r => setImmediate(r));
  a.markWatched("movies", {tmdb: 3});
  await a.reloadQueue(); await b.reloadQueue();
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  const stored = JSON.parse(s.files.get("queue"));
  assert.equal(stored.length, 3);
});

test("twee tabbladen: wat het ene tabblad verstuurd heeft, stuurt het andere niet nog eens", async () => {
  const s = twoTabs(({url}) => ({status: 200, data: {added: {movies: 1}}}));
  const a = s.mk(), b = s.mk();
  await a.load("u1"); await a.setSession(freshSession(s), "cid");
  a.markWatched("movies", {tmdb: 1}); await new Promise(r => setImmediate(r));
  await b.load("u1"); b.setSession && await b.setSession(freshSession(s), "cid");
  assert.equal(b.queue.length, 1);
  await a.flush();
  s.calls.length = 0;
  await b.flush();   // b leest de kluis opnieuw: leeg
  assert.equal(s.calls.filter(c => c.url.includes("/sync/history")).length, 0);
  assert.equal(b.queue.length, 0);
});

test("tabblad-lock: een tweede tabblad dat tegelijk flusht slaat over", async () => {
  const s = twoTabs(async () => ({status: 200, data: {}}));
  const locks = new Set();
  const tabLock = {run: async (name, fn) => { if (locks.has(name)) return {ran: false}; locks.add(name); try { return {ran: true, value: await fn()}; } finally { locks.delete(name); } }};
  const a = s.mk(tabLock), b = s.mk(tabLock);
  await a.load("u1"); await a.setSession(freshSession(s), "cid"); await b.load("u1"); await b.setSession(freshSession(s), "cid");
  a.markWatched("movies", {tmdb: 1}); await new Promise(r => setImmediate(r));
  await b.reloadQueue();
  await Promise.all([a.flush(), b.flush()]);
  assert.equal(s.calls.filter(c => c.url.includes("/sync/history")).length, 1);
});

test("408 is tijdelijk: blijft in de wachtrij met uitstel, niet weggegooid", async () => {
  const s = setup(({url}) => url.includes("/sync/") ? {status: 408, data: null} : ok([]));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  s.engine.markWatched("movies", {tmdb: 603});
  await s.engine.flush();
  assert.equal(s.engine.queue.length, 1);
  assert.equal(s.engine.status().lost, 0);
});

test("wachtrij vol of te groot: verlies wordt geteld (takeLost) in plaats van stil weggegooid", async () => {
  const s = setup(() => ({status: 503, data: null}));
  await s.engine.load("u1"); await s.engine.setSession(fresh(s), "cid");
  for (let i = 1; i <= 505; i++) s.engine.markWatched("movies", {tmdb: i});
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  const lost = s.engine.takeLost();
  assert.ok(lost >= 5);                                  // boven 500 of boven 60 kB valt de oudste weg, maar telt mee
  assert.equal(s.engine.queue.length + lost, 505);
  assert.equal(s.engine.takeLost(), 0);
});

test("te oude wachtrij-items (14 dagen) bij het laden worden geteld", async () => {
  const s = setup(() => ok([]));
  s.files.set("queue", JSON.stringify([{id: "x", path: "/sync/history", body: {}, key: "k", at: s.now() - 15 * 24 * 3600e3}, {id: "y", path: "/sync/history", body: {}, key: "k2", at: s.now()}]));
  await s.engine.load("u1");
  assert.equal(s.engine.queue.length, 1);
  assert.equal(s.engine.takeLost(), 1);
});
