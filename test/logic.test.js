"use strict";
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("node:crypto");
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

test("PKCE: challenge is de S256 van de verifier", async () => {
  const p = await L.pkce();
  assert.equal(p.challenge, crypto.createHash("sha256").update(p.verifier).digest("base64url"));
  assert.ok(p.verifier.length >= 43 && p.state.length >= 16);
  const url = new URL(L.authorizeURL("cid", "https://track.bingr.online/", p));
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("redirect_uri"), "https://track.bingr.online/");
});

test("OAuth-terugkeer: browser en schil", () => {
  assert.deepEqual(L.parseOAuthReturn("https://track.bingr.online/?code=abc&state=xyz", "https://track.bingr.online/"), {code: "abc", state: "xyz", error: null});
  assert.deepEqual(L.parseOAuthReturn("bingrtrack://oauth/trakt?code=abc&state=xyz", "bingrtrack://oauth/trakt"), {code: "abc", state: "xyz", error: null});
  assert.equal(L.parseOAuthReturn("https://evil.example/?code=abc&state=xyz", "https://track.bingr.online/"), null);
  assert.equal(L.parseOAuthReturn("https://track.bingr.online/?foo=1", "https://track.bingr.online/"), null);
  assert.equal(L.parseOAuthReturn("https://track.bingr.online/?error=access_denied&state=s", "https://track.bingr.online/").error, "access_denied");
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
  const fs = require("node:fs"), path = require("node:path");
  const x = Object.fromEntries(fs.readFileSync(path.join(__dirname, "../TrackVersion.xcconfig"), "utf8").split("\n").map(l => l.match(/^\s*(\w+)\s*=\s*(\S+)/)).filter(Boolean).map(m => [m[1], m[2]]));
  const cfg = fs.readFileSync(path.join(__dirname, "../web/config.js"), "utf8");
  assert.ok(cfg.includes('version: "' + x.TRACK_VERSION + '"'), "version in web/config.js");
  assert.ok(cfg.includes('build: "' + x.TRACK_BUILD + '"'), "build in web/config.js: ophogen samen met TrackVersion.xcconfig");
});
