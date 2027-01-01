"use strict";
/*
 * Pure hulpfuncties van BingrTrack (geen DOM, geen netwerk): datums, weekindeling, groeperen, voortgang,
 * pincontrole en het normaliseren van Trakt-rijen. Draait in de browser (window.TrackLogic) en in Node (tests).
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
  // Antwoord van Trakt: {trakt:{rating,votes,distribution}, tmdb:{rating,votes,link}, imdb:{rating,votes,link}, metascore:{rating,link},
  //   rotten_tomatoes:{rating (critici %), state, user_rating (publiek %), user_state, link}, mal:{rating,votes,link}}.
  // Zonder extended=all of bij een seizoen/aflevering kan alleen {rating, votes, distribution} bovenaan staan; dat lezen we ook.
  const num = v => (v === null || v === undefined || v === "" || typeof v === "boolean") ? null : (Number.isFinite(Number(v)) ? Number(v) : null);
  const pos = v => { const n = num(v); return n !== null && n > 0 ? n : null; };
  /** Leest een beoordelingsantwoord tot {score, votes, distribution[10], external[{id, value, scale, votes, state?}]}.
   *  Waarden die null of 0 zijn verdwijnen; zonder bruikbare gegevens komt er null uit. Links worden bewust niet overgenomen. */
  function parseRatings(raw) {
    if (!raw || typeof raw !== "object") return null;
    const base = raw.trakt && typeof raw.trakt === "object" ? raw.trakt : raw;
    const votes = num(base.votes) || 0;
    const score = pos(base.rating) ? Math.round(pos(base.rating) * 10) / 10 : null;
    let distribution = null;
    if (base.distribution && typeof base.distribution === "object") {
      const d = Array.from({length: 10}, (_, i) => Math.max(0, num(base.distribution[String(i + 1)]) || 0));
      if (d.some(x => x > 0)) distribution = d;
    }
    const src = id => { const v = raw[id]; return v && typeof v === "object" ? v : (num(v) !== null ? {rating: v} : null); };
    const external = [];
    const add = (id, value, scale, extra = {}) => { if (pos(value)) external.push({id, value: Number(value), scale, votes: pos(extra.votes) || 0, ...(extra.state ? {state: String(extra.state)} : {})}); };
    for (const id of ["tmdb", "imdb"]) { const v = src(id); if (v) add(id, v.rating, 10, v); }
    const meta = src("metascore"); if (meta) add("metascore", meta.rating, 100);
    const rt = src("rotten_tomatoes"); if (rt) { add("rottentomatoes", rt.rating, 100, {state: rt.state}); add("rottentomatoes_audience", rt.user_rating, 100, {state: rt.user_state}); }
    const mal = src("mal"); if (mal) add("mal", mal.rating, 10, mal);
    if (score === null && !distribution && !external.length) return null;
    return {score, votes, distribution, external};
  }

  // ---- Bingr-gegevens (alleen lezen): gezien en bibliotheek uit de Bingr-accountsecties profile.<id> en catalogmeta ----
  // Sleutels volgens docs/ACCOUNT.md (build 154): films w:m:tmdb:<id> / w:m:imdb:<tt> / w:m:t:<norm>|<jaar>, series w:s:<show>,
  // afleveringen w:e:<show>|<seizoen>-<aflevering>. Per item wint de nieuwste gebeurtenis over alle sleutels (toevoeging of verwijdering).
  const normTitle = s => String(s || "").replace(/\s*\(\d{4}\)\s*$/, "").normalize("NFKD").replace(/\p{Mn}/gu, "").toLowerCase()
    .replace(/&/g, "and").replace(/\+/g, "plus").replace(/[^\p{L}\p{N}]/gu, "");
  const stamp = v => { if (typeof v === "number") return v < 1e12 ? v * 1000 : v; const d = Date.parse(v); return Number.isFinite(d) ? d : 0; };
  const forms = item => {
    const out = [];
    if (Number(item?.ids?.tmdb) > 0) out.push("tmdb:" + Number(item.ids.tmdb));
    if (/^tt\d+$/.test(item?.ids?.imdb || "")) out.push("imdb:" + item.ids.imdb);
    const n = normTitle(item?.title), y = Number(item?.year) || 0;
    if (n) for (const yy of y ? [y, y - 1, y + 1] : [0]) out.push("t:" + n + "|" + yy);
    return out;
  };
  // ---- Mijn lijst schrijven (build 15): een Trakt-titel heeft geen server, dus komt hij als TMDB-titel in Mijn lijst ----
  // Sleutel `<server-id>|tmdb-movie-<id>` / `<server-id>|tmdb-tv-<id>` (docs/ACCOUNT.md; de Bingr-apps tonen en zoeken zo'n titel zonder server
  // op elke andere server). De server-id in de sleutel doet er voor het tonen niet toe; Track gebruikt een bestaande server van het account.
  const FALLBACK_SID = "00000000-0000-4000-8000-000000000b1e";
  /** Id van een titel in Mijn lijst (`tmdb-movie-603` / `tmdb-tv-1396`), of null zonder TMDB-id. */
  function externalId(item) {
    const n = Number(item?.ids?.tmdb);
    return Number.isSafeInteger(n) && n > 0 ? "tmdb-" + (item.kind === "movie" ? "movie" : "tv") + "-" + n : null;
  }
  const itemPart = key => { const s = String(key), i = s.indexOf("|"); return i < 0 ? "" : s.slice(i + 1); };
  /** Server-id uit een bestaande sleutel van Mijn lijst (liefst een UUID), zodat de nieuwe sleutel bij een echte server hoort. */
  function listServerID(doc) {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    for (const e of Array.isArray(doc?.myList) ? doc.myList : []) {
      const id = typeof e === "string" ? e : e?.id;
      if (typeof id !== "string" || e?.removed) continue;
      const sid = id.slice(0, Math.max(0, id.indexOf("|")));
      if (uuid.test(sid)) return sid;
    }
    return null;
  }
  /** Sleutels in `myList` (aan) die bij deze titel horen: de TMDB-vorm (elke server-id) en server-sleutels waarvan de catalogmeta dezelfde titel is
   *  (TMDB-id, anders titel + jaar zoals `bingrIndex`). Een nieuwere verwijdering in `removed.myList` telt mee. */
  function myListMatches(doc, catalog, item) {
    const list = Array.isArray(doc?.myList) ? doc.myList : [];
    const gone = doc?.removed?.myList && typeof doc.removed.myList === "object" ? doc.removed.myList : {};
    const items = catalog?.items && typeof catalog.items === "object" ? catalog.items : {};
    const remap = catalog?.remap && typeof catalog.remap === "object" ? catalog.remap : {};
    const wanted = new Set(forms(item)), ext = externalId(item), k0 = item?.kind === "movie" ? "movie" : "series";
    const out = [];
    for (const e of list) {
      const id = typeof e === "string" ? e : e?.id;
      if (typeof id !== "string" || e?.removed) continue;
      if (gone[id] != null && stamp(gone[id]) >= stamp(e?.at ?? 0)) continue;
      if (ext && itemPart(id) === ext) { out.push(id); continue; }
      const i = id.indexOf("|"), low = i < 0 ? id.toLowerCase() : id.slice(0, i).toLowerCase() + id.slice(i);
      const key = remap[low.toLowerCase()]?.to || low, m = items[key] || items[String(key).toLowerCase()];
      if (!m || m.k !== k0) continue;
      const n = normTitle(m.t);
      if ((Number(m.tmdb) > 0 && wanted.has("tmdb:" + Number(m.tmdb))) || (n && wanted.has("t:" + n + "|" + (Number(m.y) || 0)))) out.push(id);
    }
    return out;
  }
  /** Zet een titel aan of uit in `myList` van een profielsectie. `matched` = uitkomst van myListMatches. Geeft {doc, changed}; de rest van het
   *  document blijft onaangeroerd. Aan terwijl hij er al staat (onder welke server-id ook) = niets doen. Uit haalt elke gevonden sleutel weg en
   *  zet de verwijdering in `removed.myList` (nieuwste tijd wint). */
  function myListEdit(doc, {id, sid, on, at, matched}) {
    const base = doc && typeof doc === "object" ? doc : {};
    const list = Array.isArray(base.myList) ? base.myList : [];
    const removed = base.removed && typeof base.removed === "object" ? base.removed : {};
    const gone = removed.myList && typeof removed.myList === "object" ? {...removed.myList} : {};
    const stampISO = new Date(at).toISOString();
    const keyOf = e => typeof e === "string" ? e : e?.id;
    const extra = new Set(matched || []);
    const mine = e => typeof keyOf(e) === "string" && (itemPart(keyOf(e)) === id || extra.has(keyOf(e)));
    const present = list.filter(e => mine(e) && !e?.removed);
    if (on) {
      if (present.length) return {doc: base, changed: false};
      const key = String(sid || FALLBACK_SID) + "|" + id;
      const rest = list.filter(e => !(mine(e) && e?.removed));
      for (const k of Object.keys(gone)) if (itemPart(k) === id) delete gone[k];
      return {doc: {...base, myList: [...rest, {id: key, at: stampISO}], removed: {...removed, myList: gone}, updatedAt: stampISO}, changed: true};
    }
    if (!present.length) return {doc: base, changed: false};
    for (const e of present) gone[keyOf(e)] = stampISO;
    return {doc: {...base, myList: list.filter(e => !mine(e)), removed: {...removed, myList: gone}, updatedAt: stampISO}, changed: true};
  }


  // ---- BingrTV (build 229): eigen content van Bingr, zonder Trakt-id. Opslag in het gewone Bingr-profiel (docs: contract 229) ----
  // myList / watched: id `bingrtv|bingrtv:<uuid>`; progress: sleutel `bingrtv:<video-uuid>` met playlistID "bingrtv". Hoofdletters in een uuid tellen niet.
  const BTV_SID = "bingrtv";
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const lc = v => typeof v === "string" ? v.trim().toLowerCase() : "";
  const isUuid = v => UUID_RE.test(String(v || ""));
  /** Sleutel in myList/watched voor een serie- of video-uuid. */
  const btvKey = uuid => BTV_SID + "|bingrtv:" + lc(uuid);
  /** Sleutel in progress voor een video-uuid. */
  const btvProgressKey = uuid => "bingrtv:" + lc(uuid);
  /** Uuid uit `bingrtv|bingrtv:<uuid>` (prefixed) of uit `bingrtv:<uuid>`; anders null. */
  function btvIdOf(key, prefixed = true) {
    const m = (prefixed ? /^bingrtv\|bingrtv:([^|]+)$/i : /^bingrtv:([^|]+)$/i).exec(String(key));
    return m && isUuid(m[1]) ? m[1].toLowerCase() : null;
  }
  const clamp01 = n => Math.max(0, Math.min(1, n));
  /** Maakt van het antwoord van `bingrtv` (list, v2) een catalogus: series met seizoenen en afleveringen, opzoeken per serie en per video.
   *  Een antwoord zonder `series` (oude server) telt elke video als losse serie. Zonder bruikbaar antwoord: null. */
  function btvCatalog(raw) {
    if (!raw || typeof raw !== "object" || raw.ok === false || !Array.isArray(raw.items)) return null;
    const text = v => typeof v === "string" ? v.trim() : "";
    const url = v => typeof v === "string" && /^https:\/\//i.test(v) ? v : "";
    const posInt = (v, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : d; };
    const v2 = Array.isArray(raw.series);
    const items = raw.items.filter(i => i && isUuid(i.id) && text(i.title)).map((i, order) => ({id: lc(i.id), title: text(i.title), description: text(i.description), cover: url(i.cover), poster: url(i.poster),
      sort: Number(i.sort) || 0, order, seriesId: isUuid(i.seriesId) ? lc(i.seriesId) : null, season: posInt(i.season, 1), episode: posInt(i.episode, 1), inSeries: v2 ? i.inSeries === true : i.inSeries !== false}));
    const cmp = (a, b) => a.season - b.season || a.episode - b.episode || a.sort - b.sort || a.order - b.order;
    const ep = i => ({id: i.id, title: i.title, description: i.description, cover: i.cover || i.poster, season: i.season, episode: i.episode, sort: i.sort});
    const make = (head, eps, order) => {
      const episodes = eps.sort(cmp).map(ep), seasons = [];
      for (const e of episodes) { let s = seasons.find(x => x.number === e.season); if (!s) { s = {number: e.season, episodes: []}; seasons.push(s); } s.episodes.push(e); }
      return {id: head.id, title: head.title, description: head.description, cover: head.cover || head.poster, poster: head.poster || head.cover, sort: Number(head.sort) || 0, order, episodes, seasons};
    };
    const list = [];
    if (v2) for (const s of raw.series) {
      if (!s || !isUuid(s.id) || !text(s.title)) continue;
      const id = lc(s.id), eps = items.filter(i => i.inSeries && i.seriesId === id);
      if (eps.length) list.push(make({id, title: text(s.title), description: text(s.description), cover: url(s.cover), poster: url(s.poster), sort: s.sort}, eps, list.length));
    }
    for (const i of items) if (i.inSeries && !i.seriesId) list.push(make(i, [{...i, season: 1, episode: 1}], list.length));   // losse video = serie met één aflevering
    list.sort((a, b) => a.sort - b.sort || a.order - b.order);
    const bySeries = new Map(list.map(s => [s.id, s])), byVideo = new Map();
    for (const s of list) for (const e of s.episodes) byVideo.set(e.id, {series: s, episode: e});
    const ttl = Number(raw.ttl);
    return {series: list, bySeries, byVideo, ttl: Number.isFinite(ttl) && ttl > 0 ? ttl : 21600};
  }
  /** Een BingrTV-serie als Track-item (een serie zonder Trakt-id). */
  const btvShow = s => ({kind: "show", btv: s.id, title: s.title, year: 0, ids: {}, network: "BingrTV", country: "", runtime: 0, overview: s.description || "", rating: 0, genres: [], status: "", tagline: "",
    firstAired: "", poster: s.poster || s.cover || "", cover: s.cover || s.poster || ""});
  /** Wijzigt `myList` of `watched` van een profielsectie voor een BingrTV-uuid. Geeft {doc, changed}. Alleen aan/uit van die sleutel; de rest blijft.
   *  Aan: sleutel erbij (een oude verwijdering vervalt). Uit: sleutel weg en in `removed.<veld>` met de tijd. Bij `watched` aan valt ook `progress[bingrtv:<uuid>]` weg. */
  function btvEdit(doc, field, uuid, on, at) {
    const base = doc && typeof doc === "object" ? doc : {}, id = lc(uuid);
    const iso = new Date(at).toISOString(), keyOf = e => typeof e === "string" ? e : e?.id;
    const obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};
    const list = Array.isArray(base[field]) ? base[field] : [];
    const removed = obj(base.removed), gone = {...obj(removed[field])};
    const mine = e => typeof keyOf(e) === "string" && btvIdOf(keyOf(e)) === id;
    const present = list.filter(e => mine(e) && !e?.removed);
    let next = {...base}, changed = false;
    if (on) {
      if (!present.length) {
        for (const k of Object.keys(gone)) if (btvIdOf(k) === id) delete gone[k];
        next = {...next, [field]: [...list.filter(e => !mine(e)), {id: btvKey(id), at: iso}], removed: {...removed, [field]: gone}}; changed = true;
      }
      if (field === "watched") {
        const prog = obj(base.progress), key = Object.keys(prog).find(k => btvIdOf(k, false) === id);
        if (key) {
          const rest = {...prog}; delete rest[key];
          next = {...next, progress: rest, removed: {...obj(next.removed), progress: {...obj(obj(next.removed).progress), [key]: iso}}}; changed = true;
        }
      }
    } else if (present.length) {
      for (const e of present) gone[keyOf(e)] = iso;
      next = {...next, [field]: list.filter(e => !mine(e)), removed: {...removed, [field]: gone}}; changed = true;
    }
    if (!changed) return {doc: base, changed: false};
    next.updatedAt = iso;
    return {doc: next, changed: true};
  }

  /** Maakt van de Bingr-secties een zoekindex. Zonder bruikbare gegevens: null. Schrijft nooit iets terug. */
  function bingrIndex(profile, catalog) {
    if (!profile || typeof profile !== "object") return null;
    const events = (list, removedMap) => {
      const map = new Map();
      const put = (id, at, on) => { id = String(id); const old = map.get(id); const t = stamp(at); if (!old || t > old.at || (t === old.at && !on)) map.set(id, {at: t, on}); };
      for (const e of Array.isArray(list) ? list : []) { if (typeof e === "string") put(e, 0, true); else if (e && e.id != null) put(e.id, e.at ?? e.date, !e.removed); }
      if (removedMap && typeof removedMap === "object") for (const [id, at] of Object.entries(removedMap)) put(id, at, false);
      return map;
    };
    const rem = profile.removed || {};
    const watched = events(profile.watched, rem.watched);
    const newest = keys => { let best = null; for (const k of keys) { const e = watched.get(k); if (e && (!best || e.at > best.at || (e.at === best.at && !e.on))) best = e; } return best ? best.on : false; };
    const items = catalog?.items && typeof catalog.items === "object" ? catalog.items : {};
    const remap = catalog?.remap && typeof catalog.remap === "object" ? catalog.remap : {};
    const canon = id => { const i = String(id).indexOf("|"); const k = i < 0 ? String(id).toLowerCase() : String(id).slice(0, i).toLowerCase() + String(id).slice(i); return remap[k.toLowerCase()]?.to || k; };
    const meta = id => { const k = canon(id); return items[k] || items[String(k).toLowerCase()] || null; };
    const library = new Set(), listed = new Set(), entries = new Map();   // entries: Mijn lijst als eenvoudige items (TMDB-id, titel waar de catalogus die kent)
    for (const field of ["myList", "favorites"]) {
      // per titel alle schrijfwijzen (andere server-id) samen: de nieuwste gebeurtenis wint
      const byItem = new Map();
      for (const [id, e] of events(profile[field], rem[field])) {
        const part = id.slice(id.indexOf("|") + 1), group = /^tmdb-(movie|tv)-\d+$/.test(part) ? part : id, old = byItem.get(group);
        if (!old || e.at > old.at || (e.at === old.at && !e.on)) byItem.set(group, {...e, id, part});
      }
      for (const e of byItem.values()) {
        if (!e.on) continue;
        const ext = /^tmdb-(movie|tv)-(\d+)$/.exec(e.part);   // TMDB-titel zonder server (ook die van Track zelf)
        if (ext) { const k = (ext[1] === "movie" ? "movie" : "show") + ":tmdb:" + Number(ext[2]); library.add(k); if (field === "myList") { listed.add(k); if (!entries.has(k)) entries.set(k, {kind: ext[1] === "movie" ? "movie" : "show", tmdb: Number(ext[2]), title: "", year: 0, at: e.at}); } continue; }
        const m = meta(e.id); if (!m || (m.k !== "movie" && m.k !== "series")) continue;
        const kind = m.k === "movie" ? "movie" : "show";
        const add = k => { library.add(k); if (field === "myList") listed.add(k); };
        if (field === "myList" && Number(m.tmdb) > 0) { const ek = kind + ":tmdb:" + Number(m.tmdb); const old = entries.get(ek); if (!old || !old.title) entries.set(ek, {kind, tmdb: Number(m.tmdb), title: String(m.t || ""), year: Number(m.y) || 0, at: e.at}); }
        if (Number(m.tmdb) > 0) add(kind + ":tmdb:" + Number(m.tmdb));
        const n = normTitle(m.t); if (n) add(kind + ":t:" + n + "|" + (Number(m.y) || 0));
      }
    }
    const kindOf = item => item.kind === "movie" ? "movie" : "show";
    // BingrTV: Mijn lijst, gezien en voortgang (zie btvIdOf); per uuid wint de nieuwste gebeurtenis
    const newestBy = map => { const out = new Map(); for (const [id, e] of map) { const u = btvIdOf(id); if (!u) continue; const old = out.get(u); if (!old || e.at > old.at || (e.at === old.at && !e.on)) out.set(u, e); } return out; };
    const btvListed = newestBy(events(profile.myList, rem.myList)), btvSeen = newestBy(watched);
    const progRaw = profile.progress && typeof profile.progress === "object" && !Array.isArray(profile.progress) ? profile.progress : {};
    const progGone = rem.progress && typeof rem.progress === "object" ? rem.progress : {};
    const btvProg = new Map();
    for (const [key, v] of Object.entries(progRaw)) {
      const video = btvIdOf(key, false);
      if (!video || !v || typeof v !== "object" || (v.playlistID != null && v.playlistID !== BTV_SID)) continue;
      const at = stamp(v.updatedAt ?? v.at ?? 0);
      if (progGone[key] != null && stamp(progGone[key]) >= at) continue;
      const position = Math.max(0, Number(v.position) || 0), duration = Math.max(0, Number(v.duration) || 0);
      const fraction = clamp01(Number.isFinite(Number(v.fraction)) && v.fraction !== null && v.fraction !== "" ? Number(v.fraction) : duration > 0 ? position / duration : 0);
      const old = btvProg.get(video);
      if (!old || at > old.updatedAt) btvProg.set(video, {video, show: isUuid(v.show) ? lc(v.show) : null, season: Math.floor(Number(v.season)) || 0, episode: Math.floor(Number(v.episode)) || 0, position, duration, fraction, updatedAt: at, title: String(v.title || "")});
    }
    const btvOn = e => Boolean(e?.on);
    return {
      size: watched.size + library.size + [...btvListed.values()].filter(btvOn).length + btvProg.size,
      /** Wijzigt als Mijn lijst, gezien of voortgang van BingrTV verandert (ook bij gelijk aantal). */
      sig: [...btvListed].map(([u, e]) => u + (e.on ? "+" : "-") + e.at).join(",") + "|" + [...btvSeen].map(([u, e]) => u + (e.on ? "+" : "-") + e.at).join(",") + "|" + [...btvProg.values()].map(p => p.video + p.updatedAt).join(","),
      /** Series in Mijn lijst (uuid van de serie, of van de video bij een losse video), nieuwste eerst. */
      btvList: () => [...btvListed].filter(([, e]) => e.on).map(([id, e]) => ({id, at: e.at})).sort((a, b) => b.at - a.at),
      btvInList: id => btvOn(btvListed.get(lc(id))),
      btvWatched: video => btvOn(btvSeen.get(lc(video))),
      /** Gezien-gebeurtenissen (video-uuid en tijd), nieuwste eerst. */
      btvWatchedAll: () => [...btvSeen].filter(([, e]) => e.on).map(([video, e]) => ({video, at: e.at})).sort((a, b) => b.at - a.at),
      /** Voortgang van afleveringen die niet (meer) als gezien staan, nieuwste eerst. */
      btvProgress: () => [...btvProg.values()].filter(p => { const w = btvSeen.get(p.video); return !(w?.on && w.at >= p.updatedAt); }).sort((a, b) => b.updatedAt - a.updatedAt),

      /** Wat in Bingr als gezien staat (films en afleveringen), nieuwste eerst; `form` is de schrijfwijze van de titel (tmdb:<id>, imdb:<tt>, t:<titel>|<jaar>). */
      watchLog: () => {
        const movies = [], episodes = [];
        for (const [id, e] of watched) {
          if (!e.on) continue;
          let m = /^w:e:(.+)\|(\d+)-(\d+)$/.exec(id);
          if (m) { episodes.push({form: m[1], season: Number(m[2]), number: Number(m[3]), at: e.at}); continue; }
          m = /^w:m:(.+)$/.exec(id);
          if (m) movies.push({form: m[1], at: e.at});
        }
        const byAt = (a, b) => b.at - a.at;
        return {movies: movies.sort(byAt), episodes: episodes.sort(byAt)};
      },
      movieWatched: item => newest(forms(item).map(f => "w:m:" + f)),
      showWatched: item => newest(forms(item).map(f => "w:s:" + f)),
      episodeWatched: (item, s, e) => newest(forms(item).map(f => "w:e:" + f + "|" + s + "-" + e)),
      inLibrary: item => forms(item).some(f => library.has(kindOf(item) + ":" + f)),
      inMyList: item => forms(item).some(f => listed.has(kindOf(item) + ":" + f)),
      /** Mijn lijst als items met TMDB-id (nieuwste eerst); titels zonder TMDB-id staan er niet in. */
      myListEntries: () => [...entries.values()].sort((a, b) => b.at - a.at)
    };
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
  const unique = (items, key = x => x.btv ? "btv:" + x.btv : x.kind + ":" + (x.ids?.trakt || x.ids?.demo || x.title)) => { const seen = new Set(); return (items || []).filter(x => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }); };

  // taal in de browser: Nederlands zodra het ergens in de talenlijst staat, anders de eerste ondersteunde taal, anders Engels
  function pickLang(codes, resolve) {
    const found = (codes || []).map(resolve).filter(Boolean);
    return found.includes("nl") ? "nl" : (found[0] || "en");
  }

  // ---- Gelijktijdigheid: tabbladen, servertijd, Retry-After (gedeeld door bingr.js en trakt-core.js) ----
  const rnd = () => Math.random().toString(36).slice(2, 10);
  /** Eén schrijver tegelijk over tabbladen: `navigator.locks` als die er is, anders een korte "lease" in synchrone opslag (localStorage-achtig:
   *  get/set/del). `run(naam, fn, {wait})` wacht maximaal `wait` ms op de sleutel en geeft {ran, value}; ran=false = een ander tabblad werkt al. */
  function createTabLock({locks, storage, now, sleep, ttl, id} = {}) {
    const clockNow = now || (() => Date.now());
    const nap = sleep || (ms => new Promise(r => setTimeout(r, ms)));
    const me = id || rnd(), lease = ttl || 60000;
    const key = name => "track.lock." + name;
    const parse = raw => { try { const v = JSON.parse(raw); return v && typeof v === "object" ? v : null; } catch { return null; } };
    function tryLease(name) {
      const v = parse(storage.get(key(name)));
      if (v && v.id !== me && v.until > clockNow()) return false;
      storage.set(key(name), JSON.stringify({id: me, until: clockNow() + lease}));
      return parse(storage.get(key(name)))?.id === me;   // controle na het schrijven: verloren race = een ander tabblad heeft hem
    }
    async function run(name, fn, {wait = 0} = {}) {
      if (locks && typeof locks.request === "function") {
        if (!wait) return locks.request(name, {ifAvailable: true}, async granted => granted ? {ran: true, value: await fn()} : {ran: false});
        const ctl = typeof AbortController === "function" ? new AbortController() : null;
        const timer = ctl ? setTimeout(() => ctl.abort(), wait) : null;
        try { return await locks.request(name, ctl ? {signal: ctl.signal} : {}, async () => { if (timer) clearTimeout(timer); return {ran: true, value: await fn()}; }); }
        catch (e) { if (e?.name === "AbortError") return {ran: false}; throw e; }
        finally { if (timer) clearTimeout(timer); }
      }
      if (!storage) return {ran: true, value: await fn()};   // niets om mee te delen: alleen dit tabblad
      const end = clockNow() + wait;
      while (!tryLease(name)) { if (clockNow() >= end) return {ran: false}; await nap(100); }
      try { return {ran: true, value: await fn()}; }
      finally { const v = parse(storage.get(key(name))); if (v?.id === me) storage.del(key(name)); }
    }
    return {run, id: me};
  }
  /** Berichten tussen tabbladen: BroadcastChannel, anders `storage`-events. Een tabblad hoort zijn eigen berichten niet. */
  function createTabChannel(name, onMessage, {BC, storage, target} = {}) {
    const me = rnd();
    if (BC) {
      const ch = new BC(name); if (typeof ch.unref === "function") ch.unref();
      ch.onmessage = e => { if (e?.data?.from !== me) onMessage(e.data.msg); };
      return {post: msg => { try { ch.postMessage({from: me, msg}); } catch { /* kanaal dicht */ } }, close: () => { try { ch.close(); } catch { /* al dicht */ } }};
    }
    const key = "track.bc." + name;
    const handler = e => { if (e?.key !== key || !e.newValue) return; try { const v = JSON.parse(e.newValue); if (v.from !== me) onMessage(v.msg); } catch { /* geen bericht */ } };
    if (target?.addEventListener) target.addEventListener("storage", handler);
    let n = 0;
    return {post: msg => { try { storage?.set(key, JSON.stringify({from: me, n: ++n, msg})); } catch { /* opslag vol */ } }, close: () => target?.removeEventListener?.("storage", handler)};
  }
  /** Servertijd: uit de `Date`-kopregel of een veld in het antwoord (serverTime, ms of ISO). `now()` = lokale tijd gecorrigeerd met de laatst bekende afwijking
   *  en nooit terug in de tijd; `skewed()` = de klok wijkt meer dan `limit` ms af (standaard 5 minuten). Zonder servertijd blijft het de lokale klok. */
  function createClock({now, limit} = {}) {
    const local = now || (() => Date.now());
    let offset = null, last = 0;
    const toMs = v => { if (v == null || v === "") return 0; const n = Number(v); if (Number.isFinite(n) && n > 0) return n < 1e12 ? n * 1000 : n; const d = Date.parse(v); return Number.isFinite(d) ? d : 0; };
    const header = (h, k) => { if (!h) return null; if (typeof h.get === "function") return h.get(k); const key = Object.keys(h).find(x => x.toLowerCase() === k); return key ? h[key] : null; };
    function observe(headers, data) {
      const ms = toMs(data?.serverTime ?? data?.server_time) || toMs(header(headers, "date"));
      if (ms < 1.5778e12 || ms > 4.1e12) return false;   // geen echte tijd (voor 2020 of na 2099): negeren
      offset = ms - local(); return true;
    }
    const api = {
      observe, known: () => offset !== null, offset: () => offset ?? 0,
      skewed: () => offset !== null && Math.abs(offset) > (limit || 5 * 60000),
      now() { const t = Math.max(local() + (offset ?? 0), last + 1); last = t; return t; },
      /** De tijd van een gebruikersactie voor een conflictbeslissing: met de afwijking van toen, en nooit meer dan een minuut in de toekomst van de server. */
      stamp(at, adjusted) { let t = Number(at) || api.now(); if (!adjusted && offset !== null) t += offset; return Math.min(t, local() + (offset ?? 0) + 60000); }
    };
    return api;
  }
  /** Retry-After (seconden of HTTP-datum) in ms, 0 als afwezig of onzin; maximaal een uur. */
  function retryAfterMs(value, now) {
    if (value == null || value === "") return 0;
    const n = Number(value);
    const ms = Number.isFinite(n) ? n * 1000 : Date.parse(value) - (now || Date.now());
    return Number.isFinite(ms) && ms > 0 ? Math.min(ms, 3600000) : 0;
  }
  const api = {createTabLock, createTabChannel, createClock, retryAfterMs, ymd, parseYmd, addDays, startOfWeek, weekDays, groupByDay, gradIndex, pct, minutesLeft, epLabel, media, fromRow, fromCalendar, parseRatings, bingrIndex, normTitle, externalId, listServerID, myListMatches, myListEdit, FALLBACK_SID,
    BTV_SID, btvKey, btvProgressKey, btvIdOf, btvCatalog, btvShow, btvEdit, isUuid,
    verifyPin, duration,
    dayOffset, monthGrid, streak, runtimeText, episodeBadge, byMedia, interleave, unique, pickLang};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TrackLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
