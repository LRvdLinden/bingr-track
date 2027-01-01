"use strict";
// Schrijfpaden naar Bingr: gelijktijdige schrijvers, rev/base_rev/409, patch_state met terugval, tijdelijke fouten, twee tabbladen, servertijd, verlies melden.
const test = require("node:test");
const assert = require("node:assert");
const B = require("../web/bingr.js");
const L = require("../web/logic.js");
const SID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const ok = data => ({status: 200, data});
const F = (n, kind = "movie") => ({kind, title: "T" + n, year: 2020, ids: {tmdb: n, trakt: n + 1000}});
const key = n => SID + "|tmdb-movie-" + n;

/** Neppe Bingr-server. mode: "rev" (rev + base_rev + patch_state), "legacy" (geen rev, patch_state onbekend), "norevpatch" (patch onbekend maar wel rev). */
function server({mode = "rev", doc = {myList: []}, onGet} = {}) {
  const st = {doc, rev: 1, puts: 0, patches: 0, conflicts: 0, gets: 0, log: []};
  const key0 = e => typeof e === "string" ? e : e?.id;
  st.handle = async (url, body) => {
    const a = body?.action;
    if (a === "get_state") {
      st.gets++; await onGet?.(st);
      return ok({sections: {"profile.p1": {data: JSON.parse(JSON.stringify(st.doc)), ...(mode !== "legacy" ? {rev: st.rev} : {})}, catalogmeta: {data: {}}}});
    }
    if (a === "put_state") {
      if (mode !== "legacy" && body.base_rev != null && body.base_rev !== st.rev) { st.conflicts++; return {status: 409, data: {error: "conflict", rev: st.rev, data: st.doc}}; }
      st.puts++; st.doc = JSON.parse(JSON.stringify(body.data)); st.rev++; return ok({ok: true, rev: st.rev});
    }
    if (a === "patch_state") {
      if (mode !== "rev") return {status: 400, data: {error: "unknown_action"}};
      st.patches++;
      const field = body.list || "myList";
      for (const o of body.ops) {
        const list = (st.doc[field] = Array.isArray(st.doc[field]) ? st.doc[field] : []);
        const i = list.findIndex(e => key0(e) === o.id);
        if (o.op === "set" && i < 0) list.push(o.value);
        if (o.op === "remove" && i >= 0) { list.splice(i, 1); st.doc.removed = st.doc.removed || {}; (st.doc.removed[field] = st.doc.removed[field] || {})[o.id] = new Date().toISOString(); }
      }
      st.rev++; return ok({ok: true, rev: st.rev});
    }
    if (a === "get_sources") return ok({mainSourceID: SID});
    return {status: 404, data: {}};
  };
  return st;
}
function client(srv, shared, over = {}) {
  const mem = shared?.mem || new Map();
  const store = {get: k => mem.has(k) ? mem.get(k) : null, set: (k, v) => mem.set(k, v), del: k => mem.delete(k)};
  if (!shared) mem.set("track.bingr.session", JSON.stringify({access_token: "a", refresh_token: "r", user: {id: "u1"}}));
  const calls = [];
  const http = async (url, body, headers, method) => { calls.push(body?.action); return (over.http || srv.handle)(url, body, headers, method); };
  const b = B.create({url: "https://x.supabase.co", key: "k", http, store, BC: null, locks: null, storageTarget: null, timers: {setTimeout: () => 0, clearTimeout() {}}, ...over.opts});
  return {b, mem, calls};
}
const ids = srv => srv.doc.myList.map(e => e.id).sort();

test("put_state met verouderde base_rev geeft 409; de client leest opnieuw en behoudt beide wijzigingen", async () => {
  const st = server({mode: "rev"});
  st.handle = ((orig) => async (url, body) => body?.action === "patch_state" ? {status: 404, data: {error: "unknown_action"}} : orig(url, body))(st.handle);
  let once = true;
  const orig = st.handle;
  st.handle = async (url, body) => {
    if (body?.action === "put_state" && once) { once = false; st.doc.myList.push({id: key(77), at: "2026-01-01T00:00:00.000Z"}); st.rev++; }   // een ander apparaat schrijft net vóór ons
    return orig(url, body);
  };
  const c = client(st);
  assert.equal(await c.b.setMyList("p1", F(5), true), true);
  assert.equal(st.conflicts, 1);
  assert.deepEqual(ids(st), [key(5), key(77)].sort());
  assert.equal(c.b.pendingMyList("p1").length, 0);
});

test("409 blijft: na 3 leesrondes blijft de wijziging in de wachtrij (tijdelijk, niet weggegooid)", async () => {
  const st = server({mode: "rev"});
  const orig = st.handle;
  st.handle = async (url, body) => {
    if (body?.action === "patch_state") return {status: 404, data: {error: "unknown_action"}};
    if (body?.action === "put_state") return {status: 409, data: {error: "conflict", rev: 9, data: {}}};
    return orig(url, body);
  };
  const c = client(st);
  assert.equal(await c.b.setMyList("p1", F(5), true), false);
  assert.equal(st.gets >= 3, true); assert.equal(st.gets, 3);
  assert.equal(c.b.pendingMyList("p1").length, 1);
  assert.equal(c.b.takeLost(), 0);
});

test("patch_state: een lijstwijziging per id gaat server-side samengevoegd, geen put_state van de hele sectie", async () => {
  const st = server({mode: "rev", doc: {myList: [{id: key(1), at: "x"}], pin: "9"}});
  const c = client(st);
  assert.equal(await c.b.setMyList("p1", F(2), true), true);
  assert.equal(st.patches, 1); assert.equal(st.puts, 0);
  assert.deepEqual(ids(st), [key(1), key(2)]);
  assert.equal(await c.b.setMyList("p1", F(2), false), true);
  assert.deepEqual(ids(st), [key(1)]);
  assert.ok(st.doc.removed.myList[key(2)]);
  assert.equal(st.doc.pin, "9");
});

test("patch_state: twee schrijvers die verschillende titels toevoegen, verliezen niets", async () => {
  const st = server({mode: "rev"});
  const a = client(st), b = client(st, {mem: new Map([["track.bingr.session", a.mem.get("track.bingr.session")]])});
  const [ra, rb] = await Promise.all([a.b.setMyList("p1", F(1), true), b.b.setMyList("p1", F(2), true)]);
  assert.deepEqual([ra, rb], [true, true]);
  assert.deepEqual(ids(st), [key(1), key(2)]);
});

test("BingrTV via patch_state: serie in Mijn lijst en aflevering gezien", async () => {
  const uuid = "11111111-1111-4111-8111-111111111111";
  const st = server({mode: "rev"});
  const c = client(st);
  assert.equal(await c.b.setBtvList("p1", uuid, true), true);
  assert.equal(st.patches, 1);
  assert.equal(st.doc.myList.length, 1);
});

test("oude server (geen rev, patch_state onbekend): terugval op het oude gedrag, put_state zonder base_rev", async () => {
  const st = server({mode: "legacy", doc: {myList: [{id: key(1), at: "x"}], extra: {a: 1}}});
  const puts = [];
  const orig = st.handle;
  st.handle = async (url, body) => { if (body?.action === "put_state") puts.push(body); return orig(url, body); };
  const c = client(st);
  assert.equal(await c.b.setMyList("p1", F(2), true), true);
  assert.equal(puts.length, 1); assert.equal("base_rev" in puts[0], false);
  assert.deepEqual(ids(st), [key(1), key(2)]); assert.deepEqual(st.doc.extra, {a: 1});
  // patch_state wordt niet telkens opnieuw geprobeerd
  const before = c.calls.filter(x => x === "patch_state").length;
  await c.b.setMyList("p1", F(3), true);
  assert.equal(c.calls.filter(x => x === "patch_state").length, before);
});

test("server met rev maar zonder patch_state (404): put_state met base_rev", async () => {
  const st = server({mode: "norevpatch"});
  const puts = [];
  const orig = st.handle;
  st.handle = async (url, body) => { if (body?.action === "patch_state") return {status: 404, data: {error: "unknown_action"}}; if (body?.action === "put_state") puts.push(body); return orig(url, body); };
  const c = client(st);
  assert.equal(await c.b.setMyList("p1", F(4), true), true);
  assert.equal(puts[0].base_rev, 1);
});

test("saveTraktTokens: base_rev en opnieuw toepassen bij 409, rest van connections blijft", async () => {
  let rev = 1, doc = {trakt: {username: "x"}, other: 1}, conflicts = 0, raced = true;
  const http = async (url, body) => {
    if (body.action === "get_state") return ok({sections: {connections: {data: JSON.parse(JSON.stringify(doc)), rev}}});
    if (body.action === "put_state") {
      if (raced) { raced = false; doc = {...doc, other: 2}; rev++; }
      if (body.base_rev !== rev) { conflicts++; return {status: 409, data: {error: "conflict", rev, data: doc}}; }
      doc = body.data; rev++; return ok({ok: true});
    }
    return {status: 404, data: {}};
  };
  const c = client(null, null, {http});
  const r = await c.b.saveTraktTokens({access_token: "A", refresh_token: "R", expiresAt: Date.now() + 3600e3});
  assert.equal(r, null); assert.equal(conflicts, 1);
  assert.equal(doc.trakt.accessToken, "A"); assert.equal(doc.trakt.username, "x"); assert.equal(doc.other, 2);
});

test("tijdelijke fouten 408, 429 (met Retry-After) en 5xx: nooit weggegooid, later opnieuw", async () => {
  for (const status of [408, 429, 500, 503, 0]) {
    const st = server({mode: "rev"});
    let fail = true;
    const orig = st.handle;
    const timers = []; let t = 1e12;
    const http = async (url, body) => fail ? {status, data: {}, headers: status === 429 ? {"retry-after": "30"} : {}} : orig(url, body);
    const c = client(st, null, {http, opts: {now: () => t, timers: {setTimeout: (f, ms) => { timers.push(ms); return 1; }, clearTimeout() {}}}});
    assert.equal(await c.b.setMyList("p1", F(8), true), false, "status " + status);
    assert.equal(c.b.pendingMyList("p1").length, 1, "status " + status);
    assert.equal(c.b.takeLost(), 0);
    assert.ok(timers.length >= 1);
    if (status === 429) {
      assert.equal(timers.at(-1), 30000);   // Retry-After gerespecteerd
      assert.equal(await c.b.flushMyList(), 1);   // nog niet: de server vroeg om te wachten
      assert.equal(c.calls.length, 1 + 0 * t);
    }
    fail = false; t += 60000;
    assert.equal(await c.b.flushMyList(), 0);
    assert.deepEqual(ids(st), [key(8)]);
  }
});

test("definitieve 4xx (bijv. 422): wordt geteld als niet gesynchroniseerd in plaats van stil weggegooid", async () => {
  const st = server({mode: "rev"});
  const c = client(st, null, {http: async () => ({status: 422, data: {error: "invalid"}})});
  assert.equal(await c.b.setMyList("p1", F(1), true), true);   // wachtrij leeg: niets meer te doen
  assert.equal(c.b.takeLost(), 1);
  assert.equal(c.b.takeLost(), 0);
});

test("wachtrij boven 200: de oudste vallen weg maar worden geteld (melding 'n wijzigingen')", async () => {
  const st = server({mode: "rev"});
  const c = client(st, null, {http: async () => ({status: 503, data: {}})});
  for (let i = 1; i <= 205; i++) await c.b.setMyList("p1", F(i), true);
  assert.equal(c.b.pendingMyList("p1").length, 200);
  assert.equal(c.b.takeLost(), 5);
});

test("twee tabbladen met één wachtrij: één flush tegelijk (lease in de opslag), elke wijziging één keer toegepast", async () => {
  const st = server({mode: "legacy"});
  const mem = new Map();
  const a = client(st, {mem}); mem.set("track.bingr.session", JSON.stringify({access_token: "a", refresh_token: "r", user: {id: "u1"}}));
  const b = client(st, {mem});
  const seen = new Set(); let concurrent = 0, max = 0;
  const orig = st.handle;
  const wrap = async (url, body) => { concurrent++; max = Math.max(max, concurrent); await new Promise(r => setTimeout(r, 2)); try { return await orig(url, body); } finally { concurrent--; } };
  const a2 = client(st, {mem}, {http: wrap}), b2 = client(st, {mem}, {http: wrap});
  // beide tabbladen zetten in dezelfde opslag-wachtrij en starten tegelijk een flush
  await Promise.all([a2.b.setMyList("p1", F(1), true), b2.b.setMyList("p1", F(2), true), a2.b.setMyList("p1", F(3), true)]);
  assert.equal(max, 1, "nooit twee schrijvers tegelijk");
  assert.deepEqual(ids(st), [key(1), key(2), key(3)]);
  assert.equal(a2.b.pendingMyList("p1").length, 0);
  void a; void b; void seen;
});

test("twee tabbladen met navigator.locks-achtige lock: flush serieel", async () => {
  const st = server({mode: "legacy"});
  let chain = Promise.resolve(), concurrent = 0, max = 0;
  const locks = {request: (name, opts, cb) => { const run = chain.then(() => cb(opts?.ifAvailable ? {name} : {name})); chain = run.catch(() => 0); return run; }};
  const mem = new Map([["track.bingr.session", JSON.stringify({access_token: "a", refresh_token: "r", user: {id: "u1"}})]]);
  const orig = st.handle;
  const wrap = async (url, body) => { concurrent++; max = Math.max(max, concurrent); await new Promise(r => setTimeout(r, 2)); try { return await orig(url, body); } finally { concurrent--; } };
  const a = client(st, {mem}, {http: wrap, opts: {locks}}), b = client(st, {mem}, {http: wrap, opts: {locks}});
  await Promise.all([a.b.setMyList("p1", F(1), true), b.b.setMyList("p1", F(2), true)]);
  assert.equal(max, 1);
  assert.deepEqual(ids(st), [key(1), key(2)]);
});

test("kanaal tussen tabbladen: een wijziging in de wachtrij komt bij het andere tabblad aan", async () => {
  const chans = [];
  class FakeBC { constructor(name) { this.name = name; chans.push(this); } postMessage(data) { for (const c of chans) if (c !== this && c.name === this.name) c.onmessage?.({data}); } close() {} }
  const st = server({mode: "legacy"});
  const mem = new Map([["track.bingr.session", JSON.stringify({access_token: "a", refresh_token: "r", user: {id: "u1"}})]]);
  const a = client(st, {mem}, {http: async () => ({status: 503, data: {}}), opts: {BC: FakeBC}}), b = client(st, {mem}, {opts: {BC: FakeBC}});
  const msgs = []; b.b.onQueueChange(m => msgs.push(m));
  await a.b.setMyList("p1", F(1), true);
  assert.ok(msgs.includes("queue"));
  assert.equal(b.b.pendingMyList("p1").length, 1);   // zelfde opslag: b ziet de wijziging
});

test("servertijd: `at` volgt de servertijd uit het antwoord; een klok die uren afwijkt wordt gemeld en gecorrigeerd", async () => {
  const st = server({mode: "legacy"});
  const T = 1_800_000_000_000;            // echte tijd
  const local = T - 3 * 3600e3;            // toestel loopt 3 uur achter
  const orig = st.handle;
  const puts = [];
  const http = async (url, body) => { const r = await orig(url, body); if (body?.action === "put_state") puts.push(body.data); return {...r, headers: {date: new Date(T).toUTCString()}}; };
  const c = client(st, null, {http, opts: {now: () => local}});
  await c.b.device("config").catch(() => 0);          // eerste antwoord levert de servertijd
  assert.equal(c.b.clockSkew() > 2.9 * 3600e3, true);
  assert.equal(await c.b.setMyList("p1", F(6), true), true);
  const stamp = Date.parse(puts[0].updatedAt);
  assert.ok(Math.abs(stamp - T) < 5000, "tijdstempel ligt bij de servertijd, niet bij de toestelklok");
});

test("klok: sanity-checks (serverTime-veld, onzinwaarden, nooit terug in de tijd, niet ver in de toekomst)", () => {
  let t = 1_800_000_000_000;
  const c = L.createClock({now: () => t});
  assert.equal(c.observe({}, {serverTime: 5}), false);               // onzin
  assert.equal(c.observe({date: "geen datum"}, {}), false);
  assert.equal(c.skewed(), false); assert.equal(c.known(), false);
  assert.equal(c.observe({}, {serverTime: t + 10 * 60000}), true);   // 10 minuten voor
  assert.equal(c.skewed(), true); assert.equal(c.offset(), 10 * 60000);
  const a = c.now(), b = c.now(); assert.ok(b > a);
  assert.ok(c.stamp(t + 3600e3, true) <= t + 10 * 60000 + 60000);     // een actie uit de toekomst wordt afgekapt
  c.observe({date: new Date(t).toUTCString()}, {});
  assert.equal(c.skewed(), false);
  assert.equal(L.retryAfterMs("30"), 30000); assert.equal(L.retryAfterMs("x"), 0); assert.equal(L.retryAfterMs("99999"), 3600000);
  assert.equal(L.retryAfterMs(new Date(t + 5000).toUTCString(), t), 5000);
});

test("tabblad-lock: lease in opslag, tweede tabblad wacht of slaat over; verlopen lease wordt overgenomen", async () => {
  const mem = new Map(); const storage = {get: k => mem.get(k) ?? null, set: (k, v) => mem.set(k, v), del: k => mem.delete(k)};
  let t = 1000; const sleep = async ms => { t += ms; };
  const A = L.createTabLock({storage, now: () => t, sleep, id: "a"}), Bk = L.createTabLock({storage, now: () => t, sleep, id: "b"});
  let inner;
  const r = await A.run("x", async () => { inner = await Bk.run("x", async () => 1, {wait: 0}); return 7; });
  assert.deepEqual(inner, {ran: false}); assert.deepEqual(r, {ran: true, value: 7});
  assert.deepEqual(await Bk.run("x", async () => 2), {ran: true, value: 2});   // vrijgegeven
  mem.set("track.lock.y", JSON.stringify({id: "a", until: t + 100}));            // tabblad a is gecrasht
  assert.deepEqual(await Bk.run("y", async () => 3, {wait: 1000}), {ran: true, value: 3});
});
