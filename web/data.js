"use strict";
/*
 * Gegevenslaag van BingrTrack: haalt alles via de Trakt-motor (trakt-core.js) op en geeft eenvoudige items terug.
 * Zonder Trakt-koppeling (of zonder client-ID) gebruikt de app voorbeeldgegevens, zodat hij altijd bruikbaar blijft.
 */
(function (root) {
  const L = root.TrackLogic || require("./logic.js");

  // ---- voorbeeldgegevens (zelfde titels als de ontwerpen) ----
  const mk = (title, g, kind, year, extra = {}) => ({kind, title, year, g, ids: {demo: title}, network: "", runtime: kind === "movie" ? 112 : 50,
    overview: "Een voorbeeldtitel in BingrTrack. Koppel Trakt om je eigen titels te zien.", genres: ["drama"], rating: 7.8, demo: true, ...extra});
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
    oostenwind: mk("Oostenwind", 6, "show", 2025, {firstAired: new Date(Date.now() - 6 * 86400000).toISOString()}),
    vuurtoren: mk("De Vuurtoren", 3, "show", 2026, {firstAired: new Date(Date.now() - 12 * 86400000).toISOString()}),
    wintertuin: mk("Wintertuin", 1, "show", 2024),
    nachtrit: mk("Nachtrit", 7, "movie", 2026, {runtime: 98}),
    dageraad: mk("Rode Dageraad", 4, "movie", 2025, {runtime: 135}),
    pier: mk("Pier 9", 0, "movie", 2026, {runtime: 104})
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
  const demoState = {seen: new Set(), watchlist: new Set(["De Kapitein", "Glasbloem", "Oostenwind", "Noordlicht", "Late Gasten", "Zeven Dagen", "De Vuurtoren", "Nachtrit"]), ratings: new Map([["Zoutmeer", 9], ["Het Veerhuis", 8], ["De Kapitein", 7]]), lists: [{id: "demo1", name: "Weekendseries", items: ["Zoutmeer", "Het Veerhuis", "Stille Haven"]}]};
  const demoLiked = [{id: "demoL1", name: "Beste Nederlandse series", count: 4, by: "seriefan", items: ["De Wachters", "Het Veerhuis", "Late Gasten", "Noordlicht"], remote: true},
    {id: "demoL2", name: "Films voor een regenachtige zondag", count: 3, by: "filmavond", items: ["De Kapitein", "Zeven Dagen", "Rode Dageraad"], remote: true}];
  const demoShared = [{id: "demoS1", name: "Samen kijken", count: 3, by: "Emma", items: ["Zoutmeer", "Glasbloem", "Pier 9"], remote: true}];
  const demoLibrary = ["De Kapitein", "Zeven Dagen", "Rode Dageraad", "Stille Haven", "Zoutmeer", "Glasbloem"];
  const byTitle = t => demoCatalog.find(x => x.title === t);
  const demoContinue = () => {
    const ago = d => new Date(Date.now() - d * 86400000).toISOString();
    const mkc = (show, season, number, title, o) => {
      const leftEps = o.aired - o.completed, runtime = o.runtime;
      return {show, season, number, title, pct: o.pct, minutes: o.minutes || 0, completed: o.completed, aired: o.aired, runtime, playback: Boolean(o.minutes),
        leftEps, leftMin: leftEps * runtime - (o.minutes ? Math.round(runtime * o.pct / 100) : 0), badge: o.badge || null, lastAt: ago(o.d)};
    };
    return [
      mkc(D.wachters, 2, 5, "Het signaal", {pct: 62, minutes: 28, completed: 13, aired: 20, runtime: 55, d: 0, badge: null}),
      mkc(D.haven, 1, 7, "Het eiland", {pct: 86, completed: 6, aired: 7, runtime: 50, d: 1, badge: "newFinale"}),
      mkc(D.glasbloem, 2, 2, "Spiegel", {pct: 38, completed: 8, aired: 18, runtime: 45, d: 2, badge: "new"}),
      mkc(D.zoutmeer, 3, 8, "Eb", {pct: 70, completed: 28, aired: 29, runtime: 52, d: 3, badge: null}),
      mkc(D.veerhuis, 2, 1, "Terug", {pct: 40, completed: 8, aired: 20, runtime: 44, d: 4, badge: "new"})
    ];
  };
  const demoMovieContinue = () => [{show: D.kapitein, movie: true, season: 0, number: 0, title: "", pct: 41, minutes: 66, runtime: 112, playback: true, leftEps: 1, leftMin: 66, badge: null, lastAt: new Date(Date.now() - 1.5 * 86400000).toISOString()}];

  function create(deps) {
    const engine = deps.engine;
    const bingr = () => deps.bingr?.() || null;   // Bingr-index (alleen lezen) of null
    const clientID = () => deps.clientID();
    /** "live" = Trakt gekoppeld, "public" = alleen client-ID (openbare lijsten), "demo" = voorbeeldgegevens (alleen in tests), "none" = niets gekoppeld. */
    const mode = () => engine.linked() ? "live" : clientID() ? "public" : deps.demo?.() ? "demo" : "none";
    async function api(path, opts) {
      const r = await engine.api(path, opts);
      if (r.status >= 200 && r.status < 300) return r.data;
      const err = new Error("trakt " + r.status); err.status = r.status; err.relink = Boolean(r.relink); err.reason = r.reason || ""; err.detail = r.detail || ""; throw err;
    }
    const pub = path => api(path, {auth: false});
    const seenKey = en => en.show.title + en.season + "x" + en.number;

    // ---- BingrTV: eigen series van Bingr (zonder Trakt-id en zonder Trakt-koppeling) ----
    // Items hebben `btv` = serie-uuid. Mijn lijst, gezien en voortgang staan in het Bingr-profiel (bingr()); `deps.btv` levert de lijst
    // (`catalog()`), of BingrTV aan staat (`enabled()`: niet voor kinderprofielen) en schrijft (`setList`, `setSeen`).
    const btvOn = () => Boolean(deps.btv?.enabled?.());
    const btvCat = async () => btvOn() ? await Promise.resolve(deps.btv.catalog()).catch(() => null) : null;
    const seenOverride = new Map();   // video-uuid → true/false: meteen tonen tot de Bingr-index het zelf weet
    const btvEpSeen = video => seenOverride.has(video) ? seenOverride.get(video) : Boolean(bingr()?.btvWatched?.(video));
    const btvProgOf = video => bingr()?.btvProgress?.().find(p => p.video === video) || null;
    /** Laat tijdelijke wijzigingen los die niet meer in de wachtrij staan (`open` = bingr.pendingBtv). */
    function releaseBtv(open = []) {
      for (const k of [...listOverride.keys()]) if (k.startsWith("btv:") && !open.some(o => o.t === "btvlist" && o.id === k.slice(4))) listOverride.delete(k);
      for (const v of [...seenOverride.keys()]) if (!open.some(o => o.t === "btvwatched" && o.id === v)) seenOverride.delete(v);
    }
    /** Voortgang (0…1) van een BingrTV-aflevering die je gedeeltelijk hebt gekeken, anders 0. */
    const btvEpProgress = video => { const p = btvEpSeen(video) ? null : btvProgOf(video); return p ? p.fraction : 0; };
    const setSeenOverride = (video, on) => { on == null ? seenOverride.delete(video) : seenOverride.set(video, Boolean(on)); };
    const isoOf = ms => new Date(ms || Date.now()).toISOString();
    /** Stand van een serie: aantal gezien, begonnen?, laatste kijkmoment, de aflevering die nu aan de beurt is (aflevering in uitvoering, anders de eerste niet-geziene). */
    function btvStatus(series) {
      const eps = series.episodes, seen = eps.filter(e => btvEpSeen(e.id));
      const prog = eps.map(e => ({e, p: btvProgOf(e.id)})).filter(x => x.p && !btvEpSeen(x.e.id));
      const watchedAt = new Map((bingr()?.btvWatchedAll?.() || []).map(w => [w.video, w.at]));
      const last = Math.max(0, ...prog.map(x => x.p.updatedAt), ...eps.map(e => btvEpSeen(e.id) ? watchedAt.get(e.id) || 0 : 0));
      const busy = prog.filter(x => x.p.fraction < 0.95).sort((a, b) => b.p.updatedAt - a.p.updatedAt)[0] || null;
      const next = busy ? busy.e : eps.find(e => !btvEpSeen(e.id)) || null;
      return {total: eps.length, completed: seen.length, started: seen.length > 0 || prog.length > 0, last, next, busy: busy ? busy.p : null, done: eps.length > 0 && seen.length === eps.length};
    }
    function btvRow(series, st = btvStatus(series)) {
      const ep = st.next, p = st.busy;
      const minutes = p && p.duration > 0 ? Math.max(1, Math.round((p.duration - p.position) / 60)) : 0, runtime = p && p.duration > 0 ? Math.round(p.duration / 60) : 0;
      return {show: L.btvShow(series), btv: true, video: ep.id, season: ep.season, number: ep.episode, title: ep.title, epIds: {}, completed: st.completed, aired: st.total, runtime,
        pct: p ? Math.round(p.fraction * 100) : L.pct(st.completed, st.total), playback: Boolean(p), minutes, leftEps: Math.max(1, st.total - st.completed), leftMin: minutes, badge: null, lastAt: isoOf(st.last)};
    }
    /** Verder kijken: BingrTV-series die je bent begonnen en nog niet uit hebt. */
    async function btvContinue() {
      const cat = await btvCat(); if (!cat || !bingr()) return [];
      return cat.series.map(s => ({s, st: btvStatus(s)})).filter(x => x.st.started && x.st.next).sort((a, b) => b.st.last - a.st.last).slice(0, 12).map(x => btvRow(x.s, x.st));
    }
    /** Series in Mijn lijst van het Bingr-profiel (nieuwste eerst), met een tijdelijke wijziging (listOverride) erover. */
    /** Alle zichtbare BingrTV-series (ook zonder Mijn lijst), voor de rij BingrTV in Ontdekken en Vandaag. Niet beschikbaar of een fout: lege lijst. */
    async function btvAll() {
      const cat = await btvCat(); if (!cat) return [];
      return cat.series.map(s => ({...L.btvShow(s), eps: s.episodes.length}));
    }
    async function btvListItems() {
      const cat = await btvCat(); if (!cat) return [];
      const rows = new Map((bingr()?.btvList?.() || []).map(r => [r.id, r.at]));
      for (const [k, on] of listOverride) if (k.startsWith("btv:")) { const id = k.slice(4); if (on) { if (!rows.has(id)) rows.set(id, Date.now()); } else rows.delete(id); }
      return [...rows].map(([id, at]) => { const sr = cat.bySeries.get(id); return sr ? {...L.btvShow(sr), myList: true, at} : null; }).filter(Boolean).sort((a, b) => b.at - a.at);
    }
    /** Geschiedenis van BingrTV: gezien-gebeurtenissen en afleveringen waarvan je een stuk keek (nieuwste eerst). */
    async function btvHistory() {
      const cat = await btvCat(); if (!cat || !bingr()) return [];
      const out = new Map();
      for (const p of bingr().btvProgress?.() || []) out.set(p.video, p.updatedAt);
      for (const w of bingr().btvWatchedAll?.() || []) out.set(w.video, Math.max(w.at, out.get(w.video) || 0));
      return [...out].map(([video, at]) => { const hit = cat.byVideo.get(video); return hit && at > 0 ? {item: L.btvShow(hit.series), season: hit.episode.season, number: hit.episode.episode, title: hit.episode.title, watchedAt: isoOf(at), video} : null; })
        .filter(Boolean).sort((a, b) => Date.parse(b.watchedAt) - Date.parse(a.watchedAt));
    }
    /** Bibliotheek: BingrTV-series in Mijn lijst of waarvan je iets gezien hebt. */
    async function btvLibrary() {
      const cat = await btvCat(); if (!cat || !bingr()) return [];
      const listed = new Set((await btvListItems()).map(i => i.btv));
      return cat.series.filter(s => listed.has(s.id) || btvStatus(s).started).map(L.btvShow);
    }

    // ---- gezien-status ----
    function isSeen(en) {
      if (en.show?.btv) return Boolean(en.video) && btvEpSeen(en.video);
      if (en.movie) return movieSeen(en.show);
      if (en.show.demo) return demoState.seen.has(seenKey(en));
      return engine.isEpisodeWatched(en.show.ids, en.season, en.number) || Boolean(bingr()?.episodeWatched(en.show, en.season, en.number));
    }
    /** Waar een gezien-markering vandaan komt: "trakt", "bingr", "both" of null. */
    function seenSource(en) {
      if (en.show?.btv) return isSeen(en) ? "btv" : null;   // BingrTV schrijft Track zelf naar Bingr (niet alleen lezen)
      if (en.show?.demo || mode() === "demo") return isSeen(en) ? "trakt" : null;
      const x = en.movie ? engine.isWatched("movies", en.show.ids) : engine.isEpisodeWatched(en.show.ids, en.season, en.number);
      const b = en.movie ? bingr()?.movieWatched(en.show) : bingr()?.episodeWatched(en.show, en.season, en.number);
      return x && b ? "both" : x ? "trakt" : b ? "bingr" : null;
    }
    const inBingr = item => !item.demo && (Boolean(item.btv) || Boolean(bingr()?.inLibrary(item)));
    function toggleSeen(en, on = !isSeen(en)) {
      if (en.show?.btv) { if (en.video) { seenOverride.set(en.video, Boolean(on)); deps.btv?.setSeen?.(en, Boolean(on)); } return on; }
      if (en.movie) return toggleMovieSeen(en.show, on);
      if (en.show.demo || mode() === "demo") { on ? demoState.seen.add(seenKey(en)) : demoState.seen.delete(seenKey(en)); return on; }
      engine.markWatched("shows", en.show.ids, on, new Date(), {season: en.season, number: en.number});
      return on;
    }
    const mtype = item => item.kind === "movie" ? "movies" : "shows";
    // Kijklijst = Trakt-watchlist en Mijn lijst van het Bingr-account (TMDB-titel zonder server). Een wijziging geldt voor beide; de Bingr-kant
    // wordt meteen getoond (`listOverride`) tot de Bingr-index het zelf weet.
    const listOverride = new Map();   // "movie:tmdb:603" → true/false
    const listKey = item => { if (item?.btv) return "btv:" + item.btv; const n = Number(item?.ids?.tmdb); return Number.isSafeInteger(n) && n > 0 ? (item.kind === "movie" ? "movie" : "show") + ":tmdb:" + n : null; };
    function inMyList(item) {
      if (item.demo) return false;
      const k = listKey(item);
      if (k && listOverride.has(k)) return listOverride.get(k);
      if (item.btv) return Boolean(bingr()?.btvInList?.(item.btv));
      return Boolean(bingr()?.inMyList?.(item));
    }
    const onTraktList = item => !item.demo && !item.btv && engine.isListed(mtype(item), item.ids);
    /** Kan Mijn lijst van Bingr voor deze titel bijgewerkt worden (Bingr-sessie, profiel, TMDB-id)? */
    const canMyList = item => !item.demo && Boolean(listKey(item)) && Boolean(deps.mylist?.ready()) && (!item.btv || btvOn());
    const setListOverride = (key, on) => { on == null ? listOverride.delete(key) : listOverride.set(key, Boolean(on)); };
    function inWatchlist(item) { return item.demo ? demoState.watchlist.has(item.title) : onTraktList(item) || inMyList(item); }
    function toggleWatchlist(item, on = !inWatchlist(item)) {
      if (item.demo) { on ? demoState.watchlist.add(item.title) : demoState.watchlist.delete(item.title); return on; }
      if (mode() === "live" && !item.btv) engine.setWatchlist(mtype(item), item.ids, on);
      if (item.btv) { if (canMyList(item)) { listOverride.set(listKey(item), on); deps.btv?.setList?.(item, on); } return on; }
      if (canMyList(item)) { const k = listKey(item); listOverride.set(k, on); deps.mylist.set(item, on, k); }
      return on;
    }
    function ratingOf(item) { if (item.btv) return 0; return item.demo ? demoState.ratings.get(item.title) || 0 : engine.ratingOf(mtype(item), item.ids); }
    function setRating(item, value) {
      if (item.btv) return;   // BingrTV heeft geen beoordelingen
      if (item.demo) { value ? demoState.ratings.set(item.title, value) : demoState.ratings.delete(item.title); return; }
      engine.setRating(mtype(item), item.ids, value);
    }
    function movieSeen(item) { return item.demo ? demoState.seen.has(item.title) : engine.isWatched("movies", item.ids) || Boolean(bingr()?.movieWatched(item)); }
    const movieSeenSource = item => seenSource({movie: true, show: item});
    function toggleMovieSeen(item, on = !movieSeen(item)) {
      if (item.demo) { on ? demoState.seen.add(item.title) : demoState.seen.delete(item.title); return on; }
      engine.markWatched("movies", item.ids, on); return on;
    }

    // ---- verborgen series (gestopt of verborgen bij "verder kijken") ----
    let hiddenCache = {at: 0, ids: new Set()};
    /** Trakt-id's van series die je hebt laten vallen (/users/hidden/dropped) of verborgen bij de voortgang (/users/hidden/progress_watched). */
    async function hiddenShows() {
      if (Date.now() - hiddenCache.at < 10 * 60000) return hiddenCache.ids;
      const ids = new Set();
      let ok = true;
      for (const section of ["dropped", "progress_watched"]) {
        for (let page = 1, pages = 1; page <= pages && page <= 10; page++) {
          const r = await engine.api("/users/hidden/" + section + "?type=show&limit=100&page=" + page).catch(() => ({status: 0}));
          if (r.status !== 200 || !Array.isArray(r.data)) { ok = false; break; }
          for (const row of r.data) if (row.show?.ids?.trakt) ids.add(row.show.ids.trakt);
          const count = Number(Object.entries(r.headers || {}).find(([k]) => k.toLowerCase() === "x-pagination-page-count")?.[1]);
          if (count > 1) pages = count;
        }
      }
      hiddenCache = {at: ok ? Date.now() : Date.now() - 9 * 60000, ids};   // bij een fout over een minuut opnieuw proberen
      return ids;
    }

    // ---- Vandaag ----
    async function progressOf(show) {
      const p = await api("/shows/" + show.ids.trakt + "/progress/watched?hidden=false&specials=false");
      return p;
    }
    /** Is de volgende aflevering volgens Trakt alleen in Bingr gezien, dan schuift hij op naar de eerste die nergens gezien is.
     *  Null als er niets (uitgezonden) meer te kijken is. Zonder Bingr-gegevens of bij een fout blijft de aflevering van Trakt. */
    async function advanceNext(show, next) {
      const b = bingr();
      if (!b || !b.episodeWatched(show, next.season, next.number)) return {n: next, skipped: 0};
      const seen = e => engine.isEpisodeWatched(show.ids, e.season, e.number);
      try {
        const seasons = (await seasonsOf(show)).map(x => x.number);
        let season = next.season, from = next.number, skipped = 0;
        for (let guard = 0; guard < 4 && seasons.includes(season); guard++, season++, from = 1) {
          const eps = (await episodesOf(show, season)).filter(e => e.number >= from).sort((a, c) => a.number - c.number);
          for (const e of eps) {
            if (b.episodeWatched(show, season, e.number) || seen({season, number: e.number})) { if (!seen({season, number: e.number})) skipped++; continue; }
            if (e.firstAired && Date.parse(e.firstAired) > Date.now()) return null;   // alles bijgewerkt; de rest is nog niet uit
            return {n: {season, number: e.number, title: e.title, runtime: e.runtime, first_aired: e.firstAired, ids: {}}, skipped};
          }
        }
        return null;
      } catch { return {n: next, skipped: 0}; }
    }
    // ---- Verder kijken en Geschiedenis uit het Bingr-profiel (werkt ook zonder Trakt-koppeling) ----
    /** Titel bij een schrijfwijze uit het Bingr-profiel (tmdb:<id> of imdb:<tt>) via Trakt (openbaar, 30 dagen gecached); andere vormen en fouten: null. */
    async function resolveForm(form, kind) {
      const m = /^(tmdb|imdb):(\d+|tt\d+)$/.exec(form); if (!m || !clientID()) return null;
      const key = "bf:" + kind + ":" + form, hit = deps.kv?.get(key);
      if (hit && Date.now() - hit.at < 30 * 86400000) return hit.v;
      try {
        const found = unwrap(await pub("/search/" + m[1] + "/" + m[2] + "?type=" + kind + "&extended=full"), kind)[0];
        if (found?.ids?.trakt) { deps.kv?.set(key, {at: Date.now(), v: found}); return found; }
      } catch { /* Trakt niet bereikbaar */ }
      return null;
    }
    const bingrWatchable = () => (mode() === "live" || mode() === "public") && Boolean(bingr()?.watchLog);
    /** Series die je in Bingr bent begonnen, met de eerste uitgezonden aflevering erna die nergens gezien is. `skip` = Trakt-id's die al in de lijst staan. */
    async function bingrContinue(skip = new Set()) {
      if (!bingrWatchable()) return [];
      const b = bingr(), groups = new Map();
      for (const e of b.watchLog().episodes) {
        const g = groups.get(e.form) || {form: e.form, last: 0, season: 0, number: 0, seen: new Set()};
        g.last = Math.max(g.last, e.at); g.seen.add(e.season + "-" + e.number);
        if (e.season > g.season || (e.season === g.season && e.number > g.number)) { g.season = e.season; g.number = e.number; }
        groups.set(e.form, g);
      }
      const top = [...groups.values()].filter(g => g.season > 0).sort((x, y) => y.last - x.last).slice(0, 12);
      const hidden = mode() === "live" ? await hiddenShows().catch(() => new Set()) : new Set(), done = new Set(skip);
      const rows = await Promise.all(top.map(async g => {
        try {
          const show = await resolveForm(g.form, "show"); if (!show || done.has(show.ids.trakt) || hidden.has(show.ids.trakt)) return null;
          const seasons = await seasonsOf(show); if (!seasons.length) return null;
          const seen = (s, n) => b.episodeWatched(show, s, n) || (mode() === "live" && engine.isEpisodeWatched(show.ids, s, n));
          let next = null;
          for (const sn of seasons.filter(x => x.number >= g.season).sort((x, y) => x.number - y.number).slice(0, 3)) {
            for (const e of (await episodesOf(show, sn.number)).sort((x, y) => x.number - y.number)) {
              if (sn.number === g.season && e.number <= g.number) continue;
              if (seen(sn.number, e.number)) continue;
              if (!e.firstAired || Date.parse(e.firstAired) > Date.now()) return null;   // wat nog uitkomt telt niet
              next = {...e, season: sn.number, seasonAired: sn.episodes}; break;
            }
            if (next) break;
          }
          if (!next) return null;
          done.add(show.ids.trakt);
          const aired = seasons.reduce((n, x) => n + x.episodes, 0), completed = Math.min(g.seen.size, aired), runtime = next.runtime || show.runtime || 0;
          const leftEps = Math.max(1, aired - completed);
          return {show, season: next.season, number: next.number, title: next.title, epIds: {}, completed, aired, runtime, pct: L.pct(completed, aired), playback: false, minutes: 0,
            leftEps, leftMin: leftEps * runtime, badge: L.episodeBadge({firstAired: next.firstAired, number: next.number, seasonAired: next.seasonAired, ended: /ended|canceled/.test(show.status || "")}), lastAt: isoOf(g.last)};
        } catch { return null; }
      }));
      return rows.filter(Boolean);
    }
    /** Gezien in Bingr (nieuwste eerst) als geschiedenisregels; films en afleveringen waarvan de titel te vinden is. */
    async function bingrHistory(limit) {
      if (!bingrWatchable()) return [];
      const log = bingr().watchLog();
      const events = [...log.episodes.map(e => ({...e, kind: "show"})), ...log.movies.map(e => ({...e, kind: "movie", season: 0, number: 0}))].sort((x, y) => y.at - x.at).slice(0, Math.min(limit, 60));
      const items = new Map();
      await Promise.all([...new Set(events.map(e => e.kind + "|" + e.form))].map(async k => { const i = k.indexOf("|"); items.set(k, await resolveForm(k.slice(i + 1), k.slice(0, i))); }));
      return events.map(e => { const item = items.get(e.kind + "|" + e.form); return item && e.at > 0 ? {item, season: e.season, number: e.number, title: "", watchedAt: isoOf(e.at)} : null; }).filter(Boolean);
    }
    /** Series die je aan het kijken bent, met de volgende aflevering, resterende afleveringen/tijd en een badge. */
    async function continueList() {
      const [a, b] = await Promise.all([traktContinue(), btvContinue().catch(() => [])]);
      const c = await bingrContinue(new Set(a.map(r => r.show?.ids?.trakt).filter(Boolean))).catch(() => []);
      return [...a, ...c, ...b].sort((x, y) => Date.parse(y.lastAt || 0) - Date.parse(x.lastAt || 0));
    }
    async function traktContinue() {
      if (mode() !== "live") return mode() === "demo" ? demoContinue() : [];
      const [watched, playback] = await Promise.all([api("/sync/watched/shows?extended=noseasons"), api("/sync/playback/episodes?limit=20").catch(() => [])]);
      const hidden = await hiddenShows();
      const rows = (watched || []).filter(r => r.show?.ids?.trakt && !hidden.has(r.show.ids.trakt)).sort((a, b) => Date.parse(b.last_watched_at) - Date.parse(a.last_watched_at)).slice(0, 12);
      const out = await Promise.all(rows.map(async row => {
        try {
          let p = await progressOf(row.show);
          if (!p?.next_episode) return null;
          const show = L.media(row.show, "show");
          const adv = await advanceNext(show, p.next_episode);   // Bingr-gezien telt mee: sla afleveringen over die alleen in Bingr gezien zijn
          if (!adv) return null;
          const n = adv.n; p = {...p, completed: (p.completed || 0) + adv.skipped};
          const pb = (playback || []).find(x => x.show?.ids?.trakt === row.show.ids.trakt && x.episode?.season === n.season && x.episode?.number === n.number);
          const runtime = pb?.episode?.runtime || n.runtime || show.runtime || 0;
          const leftEps = Math.max(1, (p.aired || 0) - (p.completed || 0));
          const season = (p.seasons || []).find(x => x.number === n.season);
          const badge = L.episodeBadge({type: n.episode_type, firstAired: n.first_aired, number: n.number, seasonAired: season?.aired, ended: /ended|canceled/.test(row.show.status || "")});
          return {show, season: n.season, number: n.number, title: n.title || "", epIds: n.ids || {}, completed: p.completed, aired: p.aired, runtime,
            pct: pb ? Math.round(pb.progress) : L.pct(p.completed, p.aired), playback: Boolean(pb), minutes: pb ? L.minutesLeft(runtime, pb.progress) : 0,
            leftEps, leftMin: Math.max(0, leftEps * runtime - (pb ? Math.round(runtime * pb.progress / 100) : 0)), badge, lastAt: row.last_watched_at};
        } catch { return null; }
      }));
      return out.filter(Boolean);
    }
    /** Films waarvan je het afspelen hebt onderbroken. */
    async function continueMovies() {
      if (mode() !== "live") return mode() === "demo" ? demoMovieContinue() : [];
      const rows = await api("/sync/playback/movies?limit=12").catch(() => []);
      return (rows || []).filter(r => r.movie?.ids?.trakt).map(r => {
        const movie = L.media(r.movie, "movie"), runtime = movie.runtime || 0, left = L.minutesLeft(runtime, r.progress || 0);
        return {show: movie, movie: true, season: 0, number: 0, title: "", runtime, pct: Math.round(r.progress || 0), playback: true, minutes: left, leftEps: 1, leftMin: left, badge: null, lastAt: r.paused_at};
      });
    }
    /** Series (nog niet begonnen) en films uit je kijklijst om mee te beginnen. */
    async function startList() {
      const [wl, cat] = await Promise.all([watchlist(), btvCat()]);
      const week = 30 * 86400000;
      const btvSeries = i => cat?.bySeries.get(i.btv);
      return wl.filter(i => i.btv ? Boolean(btvSeries(i)) && !btvStatus(btvSeries(i)).started : i.kind === "movie" ? !movieSeen(i) : !(i.demo ? demoContinue().some(c => c.show.title === i.title) : engine.isWatched("shows", i.ids)))
        .map(i => i.btv ? {show: i, movie: false, btv: true, video: btvSeries(i).episodes[0].id, season: btvSeries(i).episodes[0].season, number: btvSeries(i).episodes[0].episode, title: btvSeries(i).episodes[0].title, runtime: 0, badge: null} : ({show: i, movie: i.kind === "movie", season: 1, number: 1, title: "", runtime: i.runtime || 0,
          badge: i.firstAired && Date.now() - Date.parse(i.firstAired) < week && Date.parse(i.firstAired) <= Date.now() ? "new" : null}));
    }
    async function calendar(start, days = 7) {
      if (mode() === "demo") return demoCalendar(start, days);
      if (mode() !== "live") return [];
      const rows = await api("/calendars/my/shows/" + L.ymd(start) + "/" + days + "?extended=full");
      return (rows || []).map(L.fromCalendar).filter(Boolean);
    }
    const atNoon = iso => { const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d, 12).toISOString(); };
    function demoMovieCalendar(start, days) {
      const s0 = Date.parse(L.ymd(start) + "T00:00:00"), s1 = s0 + days * 86400000, today = new Date(); today.setHours(0, 0, 0, 0);
      return [[1, D.nachtrit], [3, D.kapitein], [9, D.zeven], [16, D.dageraad], [-3, D.pier], [24, D.nachtrit]]
        .map(([off, movie]) => ({show: movie, movie: true, season: 0, number: 0, title: "", at: atNoon(L.ymd(L.addDays(today, off))), allDay: true, runtime: movie.runtime}))
        .filter(x => { const t = Date.parse(x.at); return t >= s0 && t < s1; });
    }
    /** Agenda met afleveringen en films (de Trakt-kalender kent hooguit 33 dagen per verzoek). */
    async function calendarAll(start, days = 7) {
      if (mode() === "demo") return [...demoCalendar(start, days), ...demoMovieCalendar(start, days)].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      if (mode() !== "live") return [];
      const parts = [];
      for (let off = 0; off < days; off += 33) {
        const from = L.ymd(L.addDays(start, off)), n = Math.min(33, days - off);
        parts.push(api("/calendars/my/shows/" + from + "/" + n + "?extended=full").then(r => (r || []).map(L.fromCalendar).filter(Boolean)).catch(() => []));
        parts.push(api("/calendars/my/movies/" + from + "/" + n + "?extended=full").then(r => (r || []).filter(x => x.movie && x.released).map(x => {
          const movie = L.media(x.movie, "movie"); return {show: movie, movie: true, season: 0, number: 0, title: "", at: atNoon(x.released), allDay: true, runtime: movie.runtime};
        })).catch(() => []));
      }
      return (await Promise.all(parts)).flat().sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    }
    /** De populairste series van dit moment (Trakt trending, openbaar, geen account nodig) voor de onboarding. */
    async function topShows(n = 3) {
      if (!clientID()) return [];
      return (await cachedPublic("top:shows:" + n, async () => unwrap(await pub("/shows/trending?extended=full&limit=" + n), "show"))).slice(0, n);
    }
    /** Aanbevolen titels (live: persoonlijke aanbevelingen, anders trending). */
    async function recommended(media = "all") {
      if (mode() === "demo") return L.byMedia([D.vuurtoren, D.nachtrit, D.wintertuin, D.dageraad, D.pier, D.oostenwind, D.late], media);
      const want = kind => kind === "movie" ? media !== "show" : media !== "movie";
      const get = async kind => {
        if (!want(kind)) return [];
        const base = kind === "movie" ? "/movies" : "/shows";
        try { return unwrap(await (mode() === "live" ? api(base.replace("/", "/recommendations/") + "?limit=20&extended=full&ignore_collected=true") : pub(base + "/trending?extended=full&limit=20")), kind); } catch { return []; }
      };
      const [a, b] = await Promise.all([get("show"), get("movie")]);
      return L.unique(L.interleave(a, b));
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

    /** Eén sectie van Ontdekken (trending, releases, anticipated, popular) voor series, films of beide. */
    async function section(id, media = "all") {
      if (mode() === "demo") {
        const cat = demoCatalog, shows = cat.filter(x => x.kind === "show"), movies = cat.filter(x => x.kind === "movie");
        const order = {trending: x => x, releases: x => [...x].reverse(), anticipated: x => [...x].sort((a, b) => b.year - a.year), popular: x => [...x].sort((a, b) => a.year - b.year)}[id] || (x => x);
        return L.byMedia(media === "all" ? L.interleave(order(shows), order(movies)) : order(media === "show" ? shows : movies), media);
      }
      if (mode() === "live" || mode() === "public") {
        const want = kind => kind === "movie" ? media !== "show" : media !== "movie";
        const day = n => L.ymd(L.addDays(new Date(), n));
        const get = async kind => {
          if (!want(kind)) return [];
          const base = kind === "movie" ? "/movies/" : "/shows/";
          try {
            if (id === "releases") {
              if (kind === "movie") return unwrap(await pub("/calendars/all/dvd/" + day(-30) + "/30?extended=full"), "movie").reverse();
              return L.unique(unwrap(await pub("/calendars/all/shows/new/" + day(-7) + "/8?extended=full"), "show"));
            }
            return unwrap(await pub(base + id + "?extended=full&limit=30"), kind);
          } catch { return []; }
        };
        const [a, b] = await Promise.all([get("show"), get("movie")]);
        return media === "all" ? L.unique(L.interleave(a, b)) : media === "show" ? a : b;
      }
      return [];
    }

    // ---- Lijsten ----
    /** Mijn lijst van Bingr als items met TMDB-id. Een TMDB-id zonder titel wordt via Trakt (openbaar, 30 dagen gecached) opgezocht;
     *  lukt dat niet (geen Trakt, offline), dan blijft de titel uit de Bingr-catalogus staan, en zonder titel valt de regel weg. */
    async function myListItems(limit = 60) {
      const rows = bingr()?.myListEntries?.() || [];
      const out = await Promise.all(rows.slice(0, limit).map(async r => {
        const key = "ml:" + r.kind + ":" + r.tmdb, hit = deps.kv?.get(key);
        let item = hit && Date.now() - hit.at < 30 * 86400000 ? hit.v : null;
        if (!item && (clientID() || engine.linked())) {
          try {
            const found = unwrap(await pub("/search/tmdb/" + r.tmdb + "?type=" + r.kind + "&extended=full"), r.kind)[0];
            if (found) { item = {...found, ids: {...found.ids, tmdb: r.tmdb}}; deps.kv?.set(key, {at: Date.now(), v: item}); }
          } catch { /* Trakt niet bereikbaar */ }
        }
        if (!item && r.title) item = {kind: r.kind, title: r.title, year: r.year, ids: {tmdb: r.tmdb}, network: "", country: "", runtime: 0};
        return item ? {...item, myList: true, at: r.at} : null;
      }));
      return out.filter(Boolean);
    }
    /** Kijklijst = Trakt-watchlist (als Trakt gekoppeld is) en Mijn lijst van Bingr; een titel die op beide staat komt één keer. */
    async function watchlist() {
      if (mode() === "demo") return [...demoState.watchlist].map(byTitle).filter(Boolean);
      const base = mode() === "live" ? unwrap(await api("/sync/watchlist?extended=full")) : [];
      const [tmdbMine, btvMine] = await Promise.all([myListItems().catch(() => []), btvListItems().catch(() => [])]);
      const mine = btvMine.length ? [...tmdbMine, ...btvMine].sort((a, b) => (b.at || 0) - (a.at || 0)) : tmdbMine;
      const seen = new Set(base.filter(x => Number(x.ids?.tmdb) > 0).map(x => x.kind + ":" + Number(x.ids.tmdb)));
      return [...base, ...mine.filter(x => !seen.has(x.kind + ":" + Number(x.ids?.tmdb)))];
    }
    const progressCache = new Map();
    async function showProgress(item) {
      if (item.btv) { const sr = (await btvCat())?.bySeries.get(item.btv); if (!sr) return null; const st = btvStatus(sr); return {pct: L.pct(st.completed, st.total), completed: st.completed, aired: st.total}; }
      if (item.demo) { const c = demoContinue().find(x => x.show.title === item.title); return c ? {pct: c.pct, completed: c.completed, aired: c.aired} : null; }
      if (!item.ids?.trakt || mode() !== "live") return null;
      const k = item.ids.trakt;
      if (!progressCache.has(k)) progressCache.set(k, progressOf(item).then(p => ({pct: L.pct(p.completed, p.aired), completed: p.completed, aired: p.aired})).catch(() => { progressCache.delete(k); return null; }));
      return progressCache.get(k);
    }
    async function history(limit = 40) {
      const [a, b, c] = await Promise.all([traktHistory(limit), btvHistory().catch(() => []), bingrHistory(limit).catch(() => [])]);
      // een aflevering of film die in Bingr én Trakt staat (binnen 3 dagen) telt één keer
      const key = x => (x.item?.ids?.trakt || 0) + ":" + x.season + "-" + x.number;
      const known = new Map();
      for (const x of a) { const k = key(x); known.set(k, [...(known.get(k) || []), Date.parse(x.watchedAt)]); }
      const extra = c.filter(x => !(known.get(key(x)) || []).some(t => Math.abs(t - Date.parse(x.watchedAt)) < 3 * 86400000));
      return b.length || extra.length ? [...a, ...extra, ...b].sort((x, y) => Date.parse(y.watchedAt) - Date.parse(x.watchedAt)).slice(0, limit) : a;
    }
    async function traktHistory(limit) {
      if (mode() === "demo") {
        return [[D.wachters, 2, 4, "Onder druk", 0], [D.zoutmeer, 3, 7, "Eb", 1], [D.kapitein, 0, 0, "", 2], [D.veerhuis, 2, 3, "Afscheid", 4], [D.zoutmeer, 3, 6, "Dijk", 5], [D.late, 1, 4, "Gasten", 6]]
          .map(([show, season, number, title, d]) => ({item: show, season, number, title, watchedAt: new Date(Date.now() - d * 86400000 - 3600000).toISOString()}));
      }
      if (mode() !== "live") return [];
      const rows = await api("/sync/history?limit=" + limit);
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
    async function listItems(list) {
      const id = typeof list === "object" ? list.id : list;
      if (typeof list === "object" && list.remote && !String(id).startsWith("demo")) return unwrap(await pub("/lists/" + encodeURIComponent(id) + "/items/movie,show?extended=full"));
      if (String(id).startsWith("demo")) {
        const src = [...demoState.lists, ...demoLiked, ...demoShared].find(l => l.id === id);
        return (src?.items || []).map(byTitle).filter(Boolean);
      }
      return unwrap(await api("/users/me/lists/" + encodeURIComponent(id) + "/items/movie,show?extended=full"));
    }
    const remoteLists = rows => (rows || []).map(r => r.list || r).filter(l => l?.ids).map(l => ({id: l.ids.trakt || l.ids.slug, name: l.name, count: l.item_count || 0, by: l.user?.username || l.user?.name || "", remote: true}));
    /** Lijsten van anderen die je leuk vindt. */
    async function likedLists() {
      if (mode() === "demo") return demoLiked.map(l => ({...l, demo: true}));
      if (mode() !== "live") return [];
      return remoteLists(await api("/users/likes/lists?limit=40"));
    }
    /** Lijsten waaraan je meewerkt of die met je zijn gedeeld. */
    async function sharedLists() {
      if (mode() === "demo") return demoShared.map(l => ({...l, demo: true}));
      if (mode() !== "live") return [];
      try { return remoteLists(await api("/users/me/lists/collaborations")); } catch { return []; }
    }
    /** Bibliotheek: wat je in je verzameling hebt (films en series). */
    async function library() {
      if (mode() === "demo") return demoLibrary.map(byTitle).filter(Boolean);
      const mineBtv = await btvLibrary().catch(() => []);
      if (mode() !== "live") return mineBtv;
      const [m, sh] = await Promise.all([api("/sync/collection/movies?extended=full").catch(() => []), api("/sync/collection/shows?extended=full").catch(() => [])]);
      return L.unique([...unwrap(sh, "show"), ...unwrap(m, "movie"), ...mineBtv]);
    }
    /** Slimme lijsten: samengesteld uit je eigen gegevens (voortgang, kijklijst, beoordelingen). */
    async function smartLists() {
      const [cont, wl, rated, cat] = await Promise.all([continueList(), watchlist(), ratings(), btvCat()]);
      const started = new Set(cont.map(c => c.show.title));
      const fresh = i => i.btv ? Boolean(cat?.bySeries.get(i.btv)) && !btvStatus(cat.bySeries.get(i.btv)).started : !started.has(i.title) && !(i.demo ? false : engine.isWatched("shows", i.ids));
      return [
        {id: "almost", items: cont.filter(c => c.completed > 0 && c.pct >= 70 || c.leftEps <= 1).map(c => c.show)},
        {id: "fresh", items: wl.filter(i => i.kind === "show" && fresh(i))},
        {id: "movies", items: wl.filter(i => i.kind === "movie")},
        {id: "top", items: rated.filter(r => r.rating >= 8).sort((a, b) => b.rating - a.rating).map(r => r.item)}
      ];
    }
    async function createList(name) {
      if (mode() === "demo") { const l = {id: "demo" + (demoState.lists.length + 1), name, items: []}; demoState.lists.push(l); return {id: l.id, name, count: 0, demo: true}; }
      const r = await api("/users/me/lists", {method: "POST", body: {name, privacy: "private"}});
      return {id: r.ids?.trakt || r.ids?.slug, name: r.name, count: 0};
    }
    function addToList(list, item) {
      if (item.btv) return;   // BingrTV zit niet in Trakt
      if (item.demo || list.demo) { const l = demoState.lists.find(x => x.id === list.id); if (l && !l.items.includes(item.title)) l.items.push(item.title); return; }
      engine.addToList(list.id, mtype(item), item.ids);
    }

    // ---- details ----
    // ---- beoordelingen (Trakt-score, verdeling en externe scores) ----
    const RATING_FRESH = 12 * 3600 * 1000, RATING_MAX = 24 * 3600 * 1000;
    const mem = new Map(), inflight = new Map();
    /** Cache van openbare gegevens: 12 uur vers; tot 24 uur alleen als het opnieuw ophalen mislukt (bijv. 429 of geen netwerk). */
    async function cachedPublic(key, fetcher) {
      const t = Date.now();
      let hit = mem.get(key) || (deps.kv ? deps.kv.get(key) : null);
      if (hit && t - hit.at >= RATING_MAX) hit = null;
      if (hit && t - hit.at < RATING_FRESH) { mem.set(key, hit); return hit.v; }
      if (!inflight.has(key)) inflight.set(key, (async () => {
        const v = await fetcher();
        const fresh = {at: Date.now(), v}; mem.set(key, fresh); deps.kv?.set(key, fresh);
        return v;
      })().finally(() => inflight.delete(key)));
      try { return await inflight.get(key); } catch (e) { if (hit) return hit.v; throw e; }
    }
    const traktRef = item => item.ids?.trakt || item.ids?.slug;
    const ratingsBase = (item, season, episode) => (item.kind === "movie" ? "/movies/" : "/shows/") + traktRef(item) +
      (season != null ? "/seasons/" + season + (episode != null ? "/episodes/" + episode : "") : "");
    /** Beoordelingen van een serie, seizoen, aflevering of film; null als er niets (bruikbaars) is. Gooit bij een fout (ook 429). */
    async function ratingsFor(item, season, episode) {
      if (item.demo || mode() === "demo" || !traktRef(item) || !clientID()) return null;
      const path = ratingsBase(item, season, episode) + "/ratings?extended=all";
      return cachedPublic("r:" + path, async () => L.parseRatings(await pub(path)));
    }
    /** Seizoenen van een serie (zonder specials) met hun Trakt-score. */
    async function seasonsOf(item) {
      if (item.kind !== "show" || !traktRef(item) || !clientID()) return [];
      const path = ratingsBase(item) + "/seasons?extended=full";
      return cachedPublic("s:" + path, async () => (await pub(path) || []).filter(x => x.number > 0)
        .map(x => ({number: x.number, rating: x.rating || 0, votes: x.votes || 0, episodes: x.episode_count || x.aired_episodes || 0})));
    }
    /** Afleveringen van een seizoen met hun Trakt-score. */
    async function episodesOf(item, season) {
      if (item.kind !== "show" || !traktRef(item) || !clientID()) return [];
      const path = ratingsBase(item, season) + "?extended=full";
      return cachedPublic("e:" + path, async () => (await pub(path) || []).map(x => ({season: x.season ?? season, number: x.number, title: x.title || "",
        rating: x.rating || 0, votes: x.votes || 0, firstAired: x.first_aired || "", runtime: x.runtime || 0})));
    }

    async function detail(item) {
      if (item.btv) {
        const sr = (await btvCat())?.bySeries.get(item.btv);
        if (!sr) return item;
        const st = btvStatus(sr), out = {...item, ...L.btvShow(sr), series: sr, progress: st.total ? {pct: L.pct(st.completed, st.total), completed: st.completed, aired: st.total} : null};
        if (st.next) out.next = {season: st.next.season, number: st.next.episode, title: st.next.title, runtime: 0, video: st.next.id};
        return out;
      }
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

    return {btvOn, btvCat, btvAll, btvStatus, setSeenOverride, releaseBtv, btvEpProgress, mode, isSeen, toggleSeen, inWatchlist, toggleWatchlist, inMyList, onTraktList, canMyList, listKey, setListOverride, ratingOf, setRating, movieSeen, toggleMovieSeen, continueList, hiddenShows, topShows, seenSource, movieSeenSource, inBingr, calendar, discover,
      continueMovies, startList, calendarAll, recommended, section, likedLists, sharedLists, library, smartLists,
      watchlist, showProgress, history, ratings, stats, lists, listItems, createList, addToList, detail, ratingsFor, seasonsOf, episodesOf, clearProgress: () => progressCache.clear()};
  }
  const api = {create, demoCalendar, demoCatalog};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TrackData = api;
})(typeof window !== "undefined" ? window : globalThis);
