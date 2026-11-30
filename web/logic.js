"use strict";
/*
 * Pure hulpfuncties van Bingr Track (geen DOM, geen netwerk): datums, weekindeling, groeperen, voortgang,
 * PKCE, pincontrole en het normaliseren van Trakt-rijen. Draait in de browser (window.TrackLogic) en in Node (tests).
 */
(function (root) {
  const pad = n => String(n).padStart(2, "0");

  /** Lokale datum als JJJJ-MM-DD. */
  const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parseYmd = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; };
  /** Maandag van de week waarin `d` valt. */
  const startOfWeek = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const weekDays = start => Array.from({length: 7}, (_, i) => addDays(start, i));

  /** Groepeert agenda-items op lokale dag (sleutel JJJJ-MM-DD), op tijd gesorteerd. */
  function groupByDay(entries) {
    const map = new Map();
    for (const e of [...entries].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
      const key = ymd(new Date(e.at));
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(e);
    }
    return map;
  }

  /** Vaste verloopkleur per titel (index in de paletlijst), zodat een poster zonder afbeelding er altijd hetzelfde uitziet. */
  function gradIndex(title, count = 8) {
    let h = 0; for (const c of String(title || "")) h = (h * 31 + c.codePointAt(0)) >>> 0;
    return h % count;
  }
  const pct = (done, total) => total > 0 ? Math.max(0, Math.min(100, Math.round(done / total * 100))) : 0;
  /** Resterende minuten bij een afspeelvoortgang in procenten. */
  const minutesLeft = (runtime, progress) => runtime > 0 ? Math.max(1, Math.round(runtime * (1 - progress / 100))) : 0;
  const epLabel = (s, n, letter = "A") => "S" + s + " · " + letter + n;

  // ---- beoordelingen (GET /shows|movies/{id}[/seasons/{n}[/episodes/{e}]]/ratings?extended=all) ----
  const EXTERNAL = [["tmdb", ["tmdb"], 10], ["imdb", ["imdb"], 10], ["metascore", ["metascore", "metacritic"], 100],
    ["rottentomatoes", ["rotten_tomatoes", "rottentomatoes", "rt"], 100], ["mal", ["myanimelist", "mal"], 10]];
  const num = v => (v === null || v === undefined || v === "" || typeof v === "boolean") ? null : (Number.isFinite(Number(v)) ? Number(v) : null);
  /** Leest een beoordelingsantwoord van Trakt tot {score, votes, distribution[10], external[{id, value, scale, votes}]}.
   *  Waarden die null zijn of ontbreken verdwijnen; zonder bruikbare gegevens komt er null uit. */
  function parseRatings(raw) {
    if (!raw || typeof raw !== "object") return null;
    const votes = num(raw.votes) || 0;
    const score = num(raw.rating) > 0 ? Math.round(num(raw.rating) * 10) / 10 : null;
    let distribution = null;
    if (raw.distribution && typeof raw.distribution === "object") {
      const d = Array.from({length: 10}, (_, i) => Math.max(0, num(raw.distribution[String(i + 1)]) || 0));
      if (d.some(x => x > 0)) distribution = d;
    }
    const pool = [raw.ratings, raw.external_ratings, raw.external, raw].find(x => x && typeof x === "object" && !Array.isArray(x)) || {};
    const containers = [raw.ratings, raw.external_ratings, raw.external].filter(x => x && typeof x === "object" && !Array.isArray(x));
    const external = [];
    for (const [id, names, scale] of EXTERNAL) {
      let hit;
      for (const c of containers.length ? containers : [pool]) { const k = names.find(n => c[n] !== undefined && c[n] !== null); if (k) { hit = c[k]; break; } }
      if (hit === undefined) { const k = names.find(n => raw[n] !== undefined && raw[n] !== null); if (k) hit = raw[k]; }
      let value, v;
      if (hit && typeof hit === "object") {
        const key = ["rating", "score", "value", "critics", "tomatometer"].find(k2 => num(hit[k2]) !== null);
        value = key ? num(hit[key]) : null; v = num(hit.votes);
      } else value = num(hit);
      if (value !== null && value > 0) external.push({id, value, scale, votes: v && v > 0 ? v : 0});
    }
    if (score === null && !distribution && !external.length) return null;
    return {score, votes, distribution, external};
  }

  /** Maakt van een Trakt-show/film-object een eenvoudig item. */
  function media(raw, kind) {
    if (!raw) return null;
    return {kind: kind || (raw.seasons || raw.network || raw.aired_episodes != null ? "show" : "movie"), title: raw.title || "", year: raw.year || 0,
      ids: raw.ids || {}, network: raw.network || "", country: raw.country || "", runtime: raw.runtime || 0,
      overview: raw.overview || "", rating: raw.rating || 0, genres: raw.genres || [], status: raw.status || "", tagline: raw.tagline || "",
      firstAired: raw.first_aired || raw.released || ""};
  }
  /** Rij uit Trakt (met {show}, {movie}, of een kale show/film) naar een item. */
  function fromRow(row, hint) {
    if (!row) return null;
    if (row.show) return media(row.show, "show");
    if (row.movie) return media(row.movie, "movie");
    return media(row, hint);
  }
  /** Kalender-rij ({first_aired, episode, show}) naar een agenda-item. */
  function fromCalendar(row) {
    const show = media(row.show, "show");
    if (!show || !row.episode) return null;
    return {show, season: row.episode.season, number: row.episode.number, title: row.episode.title || "", at: row.first_aired,
      epIds: row.episode.ids || {}, runtime: row.episode.runtime || show.runtime || 0};
  }

  // ---- PKCE en OAuth ----
  const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const randomToken = (n = 32) => { const a = new Uint8Array(n); (root.crypto || require("node:crypto").webcrypto).getRandomValues(a); return b64url(a); };
  async function pkce() {
    const c = root.crypto || require("node:crypto").webcrypto;
    const verifier = randomToken(48), state = randomToken(16);
    const digest = new Uint8Array(await c.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    return {verifier, state, challenge: b64url(digest)};
  }
  function authorizeURL(clientID, redirect, p) {
    return "https://auth.trakt.tv/oauth/authorize?" + new URLSearchParams({response_type: "code", client_id: clientID, redirect_uri: redirect,
      code_challenge: p.challenge, code_challenge_method: "S256", state: p.state});
  }
  /** Leest code/state/error uit een terugkeer-URL. `redirect` is de verwachte redirect-URI (zonder query). */
  function parseOAuthReturn(raw, redirect) {
    let u; try { u = new URL(raw); } catch { return null; }
    const base = u.origin === "null" ? u.protocol + "//" + u.host + u.pathname : u.origin + u.pathname;
    const want = redirect.replace(/\/$/, "");
    if (base.replace(/\/$/, "") !== want) return null;
    const code = u.searchParams.get("code"), state = u.searchParams.get("state"), error = u.searchParams.get("error");
    if (!state || (!code && !error)) return null;
    return {code, state, error};
  }

  /** Bingr-pincode controleren (pbkdf2-sha256, zelfde als de Bingr-apps). */
  async function verifyPin(pin, hash) {
    const c = root.crypto || require("node:crypto").webcrypto;
    if (!/^[0-9]{4,8}$/.test(pin) || !hash || hash.alg !== "pbkdf2-sha256" || !(hash.iter >= 10000 && hash.iter <= 2000000)) return false;
    const fromB64 = s => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));
    let salt, expected;
    try { salt = fromB64(hash.salt); expected = fromB64(hash.hash); } catch { return false; }
    if (salt.length !== 16 || expected.length !== 32) return false;
    const key = await c.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
    const out = new Uint8Array(await c.subtle.deriveBits({name: "PBKDF2", hash: "SHA-256", salt, iterations: hash.iter}, key, 256));
    let diff = 0; for (let i = 0; i < 32; i++) diff |= out[i] ^ expected[i];
    return diff === 0;
  }

  /** Minuten naar "12 d 4 u" / "3 u 20 min". */
  function duration(minutes, units) {
    const m = Math.max(0, Math.round(minutes));
    const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), r = m % 60;
    if (d) return d + " " + units.d + (h ? " " + h + " " + units.h : "");
    if (h) return h + " " + units.h + (r ? " " + r + " " + units.m : "");
    return r + " " + units.m;
  }

  // ---- Trakt-achtige indeling: dagen, reeks, badges, mediafilter ----
  const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  /** Aantal kalenderdagen van `today` tot `date` (0 = vandaag, 1 = morgen, negatief = verleden). */
  const dayOffset = (date, today = new Date()) => Math.round((dayStart(new Date(date)) - dayStart(today)) / 86400000);
  /** Maandraster: altijd zes weken van maandag tot zondag, met de dagen van de maand eromheen. */
  function monthGrid(anchor) {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1), start = startOfWeek(first);
    return Array.from({length: 42}, (_, i) => addDays(start, i));
  }
  /**
   * Kijkreeks: opeenvolgende dagen met minstens één kijkmoment. Heeft vandaag er nog geen, dan telt de reeks door vanaf gisteren.
   * Geeft {count, week} met `week`: de laatste zeven dagen, eindigend vandaag, als {date, watched, today}.
   */
  function streak(dates, today = new Date()) {
    const days = new Set((dates || []).map(x => ymd(new Date(x))));
    let cursor = dayStart(today), count = 0;
    if (!days.has(ymd(cursor))) cursor = addDays(cursor, -1);
    while (days.has(ymd(cursor))) { count++; cursor = addDays(cursor, -1); }
    const week = weekDays(addDays(dayStart(today), -6)).map(d => ({date: ymd(d), watched: days.has(ymd(d)), today: ymd(d) === ymd(today)}));
    return {count, week};
  }
  /** Runtime als "46 m" of "1 u, 50 m" (Trakt-stijl). */
  function runtimeText(minutes, units) {
    const m = Math.max(0, Math.round(minutes || 0)), h = Math.floor(m / 60), r = m % 60;
    if (!h) return r + " " + units.m;
    return h + " " + units.h + (r ? ", " + r + " " + units.m : "");
  }
  /** Badge bij een aflevering: newFinale, finale, premiere of new (laatste zeven dagen); anders null. */
  function episodeBadge(ep, now = new Date()) {
    const type = String(ep?.type || ""), recent = ep?.firstAired ? (now - Date.parse(ep.firstAired)) < 7 * 86400000 && Date.parse(ep.firstAired) <= now.getTime() + 86400000 : false;
    const finale = /finale/.test(type) && !/mid/.test(type) || (ep?.seasonAired > 1 && ep.number === ep.seasonAired && ep.ended === true);
    const premiere = /premiere/.test(type) || ep?.number === 1;
    if (finale && recent) return "newFinale";
    if (finale) return "finale";
    if (premiere && recent) return "premiere";
    if (recent) return "new";
    return null;
  }
  /** Houdt alleen series (`show`) of films (`movie`) over; "all" laat alles door. Items hebben `kind` of `show.kind`. */
  const byMedia = (items, media, kindOf = x => x.kind || x.show?.kind) => media === "show" || media === "movie" ? (items || []).filter(x => kindOf(x) === media) : items || [];
  /** Wisselt twee lijsten af (a1, b1, a2, b2, …); wat overblijft komt achteraan. */
  function interleave(a, b) {
    const out = []; const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) { if (i < a.length) out.push(a[i]); if (i < b.length) out.push(b[i]); }
    return out;
  }
  const unique = (items, key = x => x.kind + ":" + (x.ids?.trakt || x.ids?.demo || x.title)) => { const seen = new Set(); return (items || []).filter(x => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }); };

  const api = {ymd, parseYmd, addDays, startOfWeek, weekDays, groupByDay, gradIndex, pct, minutesLeft, epLabel, media, fromRow, fromCalendar, parseRatings,
    pkce, authorizeURL, parseOAuthReturn, verifyPin, duration, randomToken,
    dayOffset, monthGrid, streak, runtimeText, episodeBadge, byMedia, interleave, unique};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TrackLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
