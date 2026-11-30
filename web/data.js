"use strict";
/*
 * Gegevenslaag van Bingr Track: haalt alles via de Trakt-motor (trakt-core.js) op en geeft eenvoudige items terug.
 * Zonder Trakt-koppeling (of zonder client-ID) gebruikt de app voorbeeldgegevens, zodat hij altijd bruikbaar blijft.
 */
(function (root) {
  const L = root.TrackLogic || require("./logic.js");

  // ---- voorbeeldgegevens (zelfde titels als de ontwerpen) ----
  const mk = (title, g, kind, year, extra = {}) => ({kind, title, year, g, ids: {demo: title}, network: "", runtime: kind === "movie" ? 112 : 50,
    overview: "Een voorbeeldtitel in Bingr Track. Koppel Trakt om je eigen titels te zien.", genres: ["drama"], rating: 7.8, demo: true, ...extra});
  const D = {
    wachters: mk("De Wachters", 4, "show", 2024, {runtime: 55}),
    noordlicht: mk("Noordlicht", 0, "show", 2025, {network: "NL"}),
    zoutmeer: mk("Zoutmeer", 1, "show", 2022),
    veerhuis: mk("Het Veerhuis", 2, "show", 2023),
    late: mk("Late Gasten", 3, "show", 2025),
    glasbloem: mk("Glasbloem", 5, "show", 2021),
    haven: mk("Stille Haven", 7, "show", 2020),
    kapitein: mk("De Kapitein", 6, "movie", 2024),
    zeven: mk("Zeven Dagen", 5, "movie", 2023),
    oostenwind: mk("Oostenwind", 6, "show", 2025)
  };
  const demoCatalog = Object.values(D);
  const at = (base, days, h, m) => { const d = L.addDays(base, days); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const e = (show, season, number, title, iso, runtime) => ({show, season, number, title, at: iso, epIds: {demo: show.title + season + number}, runtime: runtime || show.runtime});
  function demoCalendar(start, days) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const rel = o => L.addDays(today, o);
    const base = [
      [0, D.noordlicht, 1, 3, "Aan de rand", 2, 0], [0, D.zoutmeer, 3, 8, "Eb", 20, 30], [0, D.veerhuis, 2, 1, "Terug", 21, 0], [0, D.late, 1, 6, "De gast", 22, 15],
      [1, D.noordlicht, 1, 4, "De sluis", 2, 0], [1, D.zoutmeer, 3, 9, "Laagwater", 21, 0],
      [2, D.wachters, 2, 6, "Het signaal", 20, 30], [2, D.veerhuis, 2, 2, "De overtocht", 21, 30],
      [3, D.late, 1, 7, "Middernacht", 22, 0], [4, D.noordlicht, 1, 5, "IJsgang", 2, 0], [4, D.glasbloem, 2, 3, "Scherven", 20, 0],
      [5, D.oostenwind, 1, 2, "Rugwind", 19, 30], [6, D.zoutmeer, 3, 10, "Vloed", 21, 0],
      [-1, D.late, 1, 5, "Open deur", 22, 15], [-2, D.veerhuis, 1, 8, "Slot", 21, 30]
    ];
    const out = [];
    for (const [off, show, s, n, title, h, m] of base) {
      for (let w = -4; w <= 4; w++) {   // elke week hetzelfde ritme, zodat de agenda ook in andere weken gevuld is
        const day = L.addDays(rel(off), w * 7);
        const ent = e(show, s, n + w, title, at(day, 0, h, m));
        if (n + w < 1) continue;
        out.push(ent);
      }
    }
    const s0 = Date.parse(L.ymd(start) + "T00:00:00"), s1 = s0 + days * 86400000;
    return out.filter(x => { const t = Date.parse(x.at); return t >= s0 && t < s1; });
  }
  const demoState = {seen: new Set(), watchlist: new Set(["De Kapitein", "Glasbloem", "Oostenwind"]), ratings: new Map([["Zoutmeer", 9], ["Het Veerhuis", 8], ["De Kapitein", 7]]), lists: [{id: "demo1", name: "Weekendseries", items: ["Zoutmeer", "Het Veerhuis"]}]};
  const byTitle = t => demoCatalog.find(x => x.title === t);
  const demoContinue = () => [
    {show: D.wachters, season: 2, number: 5, title: "Het signaal", pct: 62, minutes: 28, completed: 13, aired: 20, runtime: 55, playback: true, lastAt: new Date().toISOString()},
    {show: D.glasbloem, season: 2, number: 2, title: "Spiegel", pct: 38, minutes: 0, completed: 8, aired: 18, runtime: 45, playback: false, lastAt: new Date(Date.now() - 86400000).toISOString()},
    {show: D.haven, season: 1, number: 4, title: "Het eiland", pct: 71, minutes: 0, completed: 5, aired: 7, runtime: 50, playback: false, lastAt: new Date(Date.now() - 3 * 86400000).toISOString()}
  ];

  function create(deps) {
    const engine = deps.engine;
    const clientID = () => deps.clientID();
    /** "live" = Trakt gekoppeld, "public" = alleen client-ID (openbare lijsten), "demo" = voorbeeldgegevens. */
    const mode = () => engine.linked() ? "live" : clientID() ? "public" : "demo";
    async function api(path, opts) {
      const r = await engine.api(path, opts);
      if (r.status >= 200 && r.status < 300) return r.data;
      const err = new Error("trakt " + r.status); err.status = r.status; err.relink = Boolean(r.relink); throw err;
    }
    const pub = path => api(path, {auth: false});
    const seenKey = en => en.show.title + en.season + "x" + en.number;

    // ---- gezien-status ----
    function isSeen(en) {
      if (en.show.demo) return demoState.seen.has(seenKey(en));
      return engine.isEpisodeWatched(en.show.ids, en.season, en.number);
    }
    function toggleSeen(en, on = !isSeen(en)) {
      if (en.show.demo || mode() === "demo") { on ? demoState.seen.add(seenKey(en)) : demoState.seen.delete(seenKey(en)); return on; }
      engine.markWatched("shows", en.show.ids, on, new Date(), {season: en.season, number: en.number});
      return on;
    }
    const mtype = item => item.kind === "movie" ? "movies" : "shows";
    function inWatchlist(item) { return item.demo ? demoState.watchlist.has(item.title) : engine.isListed(mtype(item), item.ids); }
    function toggleWatchlist(item, on = !inWatchlist(item)) {
      if (item.demo) { on ? demoState.watchlist.add(item.title) : demoState.watchlist.delete(item.title); return on; }
      engine.setWatchlist(mtype(item), item.ids, on); return on;
    }
    function ratingOf(item) { return item.demo ? demoState.ratings.get(item.title) || 0 : engine.ratingOf(mtype(item), item.ids); }
    function setRating(item, value) {
      if (item.demo) { value ? demoState.ratings.set(item.title, value) : demoState.ratings.delete(item.title); return; }
      engine.setRating(mtype(item), item.ids, value);
    }
    function movieSeen(item) { return item.demo ? demoState.seen.has(item.title) : engine.isWatched("movies", item.ids); }
    function toggleMovieSeen(item, on = !movieSeen(item)) {
      if (item.demo) { on ? demoState.seen.add(item.title) : demoState.seen.delete(item.title); return on; }
      engine.markWatched("movies", item.ids, on); return on;
    }

    // ---- Vandaag ----
    async function progressOf(show) {
      const p = await api("/shows/" + show.ids.trakt + "/progress/watched?hidden=false&specials=false");
      return p;
    }
    async function continueList() {
      if (mode() !== "live") return mode() === "demo" ? demoContinue() : [];
      const [watched, playback] = await Promise.all([api("/sync/watched/shows?extended=noseasons"), api("/sync/playback/episodes?limit=20").catch(() => [])]);
      const rows = (watched || []).filter(r => r.show?.ids?.trakt).sort((a, b) => Date.parse(b.last_watched_at) - Date.parse(a.last_watched_at)).slice(0, 8);
      const out = await Promise.all(rows.map(async row => {
        try {
          const p = await progressOf(row.show);
          if (!p?.next_episode) return null;
          const show = L.media(row.show, "show");
          const n = p.next_episode;
          const pb = (playback || []).find(x => x.show?.ids?.trakt === row.show.ids.trakt && x.episode?.season === n.season && x.episode?.number === n.number);
          const runtime = pb?.episode?.runtime || n.runtime || show.runtime || 0;
          return {show, season: n.season, number: n.number, title: n.title || "", epIds: n.ids || {}, completed: p.completed, aired: p.aired, runtime,
            pct: pb ? Math.round(pb.progress) : L.pct(p.completed, p.aired), playback: Boolean(pb), minutes: pb ? L.minutesLeft(runtime, pb.progress) : 0,
            lastAt: row.last_watched_at};
        } catch { return null; }
      }));
      return out.filter(Boolean);
    }
    async function calendar(start, days = 7) {
      if (mode() === "demo") return demoCalendar(start, days);
      if (mode() !== "live") return [];
      const rows = await api("/calendars/my/shows/" + L.ymd(start) + "/" + days + "?extended=full");
      return (rows || []).map(L.fromCalendar).filter(Boolean);
    }

    // ---- Ontdekken ----
    const unwrap = (rows, kind) => (rows || []).map(r => L.fromRow(r, kind)).filter(x => x && x.title);
    async function discover(seg, query) {
      if (mode() === "demo") {
        const list = query ? demoCatalog.filter(x => x.title.toLowerCase().includes(query.toLowerCase())) :
          seg === "movies" ? demoCatalog.filter(x => x.kind === "movie").concat(demoCatalog.filter(x => x.kind === "movie")) :
          seg === "anticipated" ? [...demoCatalog].reverse() : seg === "popular" ? [...demoCatalog].sort((a, b) => b.year - a.year) : demoCatalog;
        return [...new Set(list)];
      }
      if (query) return unwrap(await pub("/search/movie,show?extended=full&limit=24&query=" + encodeURIComponent(query)));
      const path = {trending: "/shows/trending", popular: "/shows/popular", movies: "/movies/trending", anticipated: "/shows/anticipated"}[seg] || "/shows/trending";
      return unwrap(await pub(path + "?extended=full&limit=30"), seg === "movies" ? "movie" : "show");
    }

    // ---- Lijsten ----
    async function watchlist() {
      if (mode() === "demo") return [...demoState.watchlist].map(byTitle).filter(Boolean);
      if (mode() !== "live") return [];
      return unwrap(await api("/sync/watchlist?extended=full"));
    }
    const progressCache = new Map();
    async function showProgress(item) {
      if (item.demo) { const c = demoContinue().find(x => x.show.title === item.title); return c ? {pct: c.pct, completed: c.completed, aired: c.aired} : null; }
      if (!item.ids?.trakt || mode() !== "live") return null;
      const k = item.ids.trakt;
      if (!progressCache.has(k)) progressCache.set(k, progressOf(item).then(p => ({pct: L.pct(p.completed, p.aired), completed: p.completed, aired: p.aired})).catch(() => { progressCache.delete(k); return null; }));
      return progressCache.get(k);
    }
    async function history() {
      if (mode() === "demo") {
        return [[D.wachters, 2, 4, "Onder druk", 0], [D.zoutmeer, 3, 7, "Eb", 1], [D.kapitein, 0, 0, "", 2], [D.veerhuis, 2, 3, "Afscheid", 3], [D.zoutmeer, 3, 6, "Dijk", 4]]
          .map(([show, season, number, title, d]) => ({item: show, season, number, title, watchedAt: new Date(Date.now() - d * 86400000 - 3600000).toISOString()}));
      }
      if (mode() !== "live") return [];
      const rows = await api("/sync/history?limit=40");
      return (rows || []).map(r => r.episode ? {item: L.media(r.show, "show"), season: r.episode.season, number: r.episode.number, title: r.episode.title || "", watchedAt: r.watched_at} :
        r.movie ? {item: L.media(r.movie, "movie"), season: 0, number: 0, title: "", watchedAt: r.watched_at} : null).filter(Boolean);
    }
    async function ratings() {
      if (mode() === "demo") return [...demoState.ratings].map(([title, rating]) => ({item: byTitle(title), rating, at: new Date().toISOString()})).filter(x => x.item);
      if (mode() !== "live") return [];
      const rows = await api("/sync/ratings");
      return (rows || []).map(r => ({item: L.fromRow(r), rating: r.rating, at: r.rated_at})).filter(x => x.item && x.item.title);
    }
    async function stats() {
      if (mode() === "demo") return {movies: {watched: 41, minutes: 4620}, shows: {watched: 18}, episodes: {watched: 612, minutes: 29400}, ratings: {total: 87}, network: {friends: 3}};
      if (mode() !== "live") return null;
      return api("/users/me/stats");
    }
    async function lists() {
      if (mode() === "demo") return demoState.lists.map(l => ({id: l.id, name: l.name, count: l.items.length, demo: true}));
      if (mode() !== "live") return [];
      return ((await api("/users/me/lists")) || []).map(l => ({id: l.ids?.trakt || l.ids?.slug, name: l.name, count: l.item_count || 0}));
    }
    async function listItems(id) {
      if (String(id).startsWith("demo")) return (demoState.lists.find(l => l.id === id)?.items || []).map(byTitle).filter(Boolean);
      return unwrap(await api("/users/me/lists/" + encodeURIComponent(id) + "/items/movie,show?extended=full"));
    }
    async function createList(name) {
      if (mode() === "demo") { const l = {id: "demo" + (demoState.lists.length + 1), name, items: []}; demoState.lists.push(l); return {id: l.id, name, count: 0, demo: true}; }
      const r = await api("/users/me/lists", {method: "POST", body: {name, privacy: "private"}});
      return {id: r.ids?.trakt || r.ids?.slug, name: r.name, count: 0};
    }
    function addToList(list, item) {
      if (item.demo || list.demo) { const l = demoState.lists.find(x => x.id === list.id); if (l && !l.items.includes(item.title)) l.items.push(item.title); return; }
      engine.addToList(list.id, mtype(item), item.ids);
    }

    // ---- details ----
    async function detail(item) {
      if (item.demo || mode() === "demo") {
        const base = {...item};
        if (item.kind === "show") { const c = demoContinue().find(x => x.show.title === item.title); if (c) base.next = {season: c.season, number: c.number, title: c.title, runtime: c.runtime}; base.progress = c ? {pct: c.pct, completed: c.completed, aired: c.aired} : null; }
        return base;
      }
      const base = (item.overview && item.genres?.length) ? item : L.media(await pub((item.kind === "movie" ? "/movies/" : "/shows/") + item.ids.trakt + "?extended=full"), item.kind);
      const out = {...item, ...base, kind: item.kind};
      if (item.kind === "show" && mode() === "live" && item.ids.trakt) {
        try {
          const p = await progressOf(item);
          out.progress = {pct: L.pct(p.completed, p.aired), completed: p.completed, aired: p.aired};
          if (p.next_episode) out.next = {season: p.next_episode.season, number: p.next_episode.number, title: p.next_episode.title || "", runtime: out.runtime};
        } catch { /* zonder voortgang verder */ }
      }
      return out;
    }

    return {mode, isSeen, toggleSeen, inWatchlist, toggleWatchlist, ratingOf, setRating, movieSeen, toggleMovieSeen, continueList, calendar, discover,
      watchlist, showProgress, history, ratings, stats, lists, listItems, createList, addToList, detail, clearProgress: () => progressCache.clear()};
  }
  const api = {create, demoCalendar, demoCatalog};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TrackData = api;
})(typeof window !== "undefined" ? window : globalThis);
