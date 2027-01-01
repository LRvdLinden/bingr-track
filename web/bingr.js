"use strict";
/*
 * Bingr-account voor Track: inloggen (Supabase), profielen ophalen, Trakt-configuratie van Bingr en titelafbeeldingen.
 * Alleen de bestaande Bingr-routes (login, device-auth, title-meta); de sessie staat in de opslag van de browser of schil.
 */
(function (root) {
  function create({url, key, http, store, onSession, locks, timers, BC, now, sleep, storageTarget}) {
    const L0 = root.TrackLogic || require("./logic.js");
    const clock = L0.createClock({now});
    const tmr = timers || {setTimeout: (f, ms) => { const h = setTimeout(f, ms); if (h && h.unref) h.unref(); return h; }, clearTimeout: h => clearTimeout(h)};
    const lock = L0.createTabLock({locks: locks === undefined ? (typeof navigator !== "undefined" ? navigator.locks : undefined) : locks, storage: store, now, sleep});
    const base = (url || "").replace(/\/$/, "");
    const ok = () => /^https:\/\/[a-z0-9.-]+$/i.test(base) && Boolean(key);
    let session = null;
    let refreshing = null;
    try { const raw = store.get("track.bingr.session"); const v = raw && JSON.parse(raw); if (v?.access_token && v?.refresh_token) session = v; } catch { /* leeg */ }
    const save = () => { try { if (session && onSession) onSession(session);  session ? store.set("track.bingr.session", JSON.stringify({access_token: session.access_token, refresh_token: session.refresh_token, user: {id: session.user?.id, email: session.user?.email}})) : store.del("track.bingr.session"); } catch { /* geen opslag */ } };

    function fail(r, fallback) {
      const code = r.data?.error_code ?? r.data?.code ?? r.data?.error;
      const err = new Error(({invalid_credentials: "bad_login", email_not_confirmed: "bad_login", not_signed_in: "expired"})[code] || fallback || "failed");
      err.status = r.status; err.data = r.data; err.retryAfter = L0.retryAfterMs(r.headers?.["retry-after"] ?? r.headers?.get?.("retry-after"), now ? now() : undefined); return err;
    }
    async function call(path, body, auth = false) {
      if (!ok()) throw new Error("not_configured");
      const run = () => http(base + path, body ?? null, {apikey: key, ...(auth ? {Authorization: "Bearer " + session.access_token} : {})}, body == null ? "GET" : "POST");
      let r = await run();
      clock.observe(r.headers, r.data);
      if (r.status === 401 && auth && session?.refresh_token) {
        if (!refreshing) refreshing = http(base + "/auth/v1/token?grant_type=refresh_token", {refresh_token: session.refresh_token}, {apikey: key}, "POST")
          .then(x => { if (x.status === 200 && x.data?.access_token) { session = {...x.data, user: x.data.user || session.user}; save(); return true; } return [400, 401].includes(x.status) ? "expired" : false; })
          .catch(() => false).finally(() => { refreshing = null; });
        const res = await refreshing;
        if (res === "expired") { session = null; save(); const e = new Error("expired"); e.status = 401; throw e; }
        if (res === true) { r = await run(); clock.observe(r.headers, r.data); }
      }
      if (r.status >= 200 && r.status < 300) return r.data;
      throw fail(r);
    }
    async function login(email, password) {
      if (!ok()) throw new Error("not_configured");
      const body = {email: String(email).trim(), password};
      let r = await http(base + "/functions/v1/login", body, {apikey: key}, "POST");
      if (r.status === 404) r = await http(base + "/auth/v1/token?grant_type=password", body, {apikey: key}, "POST");
      if (r.status < 200 || r.status >= 300 || !r.data?.access_token || !r.data?.refresh_token) throw fail(r, "bad_login");
      session = r.data; save();
      return session;
    }
    /** Sessie herstellen met een bewaard refresh-token (Face ID in de iOS-schil). */
    async function restore(refreshToken) {
      if (!ok() || !refreshToken) return false;
      const r = await http(base + "/auth/v1/token?grant_type=refresh_token", {refresh_token: refreshToken}, {apikey: key}, "POST").catch(() => null);
      if (!r || r.status !== 200 || !r.data?.access_token) return false;
      session = r.data; save(); return true;
    }
    async function logout() {
      try { if (session) await call("/auth/v1/logout?scope=local", {}, true); } catch { /* lokaal uitloggen lukt altijd */ }
      session = null; save();
    }
    const device = (action, data = {}) => call("/functions/v1/device-auth", {action, ...data}, true);
    async function profiles() {
      const r = await device("get_profiles");
      return (r.profiles || []).filter(p => !p.deleted && !p.deletedAt && p.id && p.name)
        .sort((a, b) => Number(b.isMain || false) - Number(a.isMain || false) || (a.order || 0) - (b.order || 0));
    }
    async function profileLock(id) {
      const section = "profile." + id;
      const r = await device("get_state", {sections: [section]});
      const data = r.sections?.[section]?.data || {};
      return {pinHash: data.pinHash || null, pin: typeof data.pin === "string" ? data.pin : null};
    }
    /** Trakt-gegevens van Bingr: client-ID/secret (voor koppelen met een code) en een bestaande koppeling van het hoofdprofiel. */
    async function traktConfig(isMain) {
      const [config, linked] = await Promise.allSettled([device("config"), isMain ? device("get_state", {sections: ["connections"]}) : Promise.resolve(null)]);
      const c = config.value || {};
      const t = linked.value?.sections?.connections?.data?.trakt;
      return {id: typeof c.traktClientID === "string" ? c.traktClientID.trim() : "", secret: typeof c.traktClientSecret === "string" ? c.traktClientSecret.trim() : "",
        existing: t && typeof t.accessToken === "string" && t.accessToken ? {accessToken: t.accessToken, expiresAt: t.expiresAt, username: t.username} : null};
    }
    /** Eigen Trakt-login van Track: de server (device-auth, stap trakt_oauth) doet de apparaatcode, de controle en het verversen met het geheim
     *  van de Trakt-app van Track. Antwoord: {status, data, headers} zoals van Trakt; status 0 = geen verbinding of geen sessie, 403 = geen Lifetime. */
    async function traktAuth(step, extra, clientId) {
      try {
        const r = await device("trakt_oauth", {step, client_id: clientId, ...(extra || {})});
        return {status: Number(r?.status) || 0, data: r?.data ?? null, err: typeof r?.err === "string" ? r.err : "", headers: r?.retryAfter ? {"retry-after": String(r.retryAfter)} : {}};
      } catch (e) { return {status: Number(e?.status) >= 400 ? Number(e.status) : 0, data: null, err: "call_" + (e?.message || "fout"), headers: {}}; }   // 401/403/503 van de server blijven zichtbaar (start503)
    }
    const toMs = v => { const n = Number(v); if (Number.isFinite(n) && n > 0) return n < 1e12 ? n * 1000 : n; const d = Date.parse(v); return Number.isFinite(d) ? d : 0; };
    /** Het Trakt-tokenpaar uit het Bingr-account (`connections.trakt`). Null = in Bingr niet gekoppeld; een fout (netwerk, sessie) gooit. */
    async function traktTokens() {
      const r = await device("get_state", {sections: ["connections"]});
      const t = r?.sections?.connections?.data?.trakt;
      if (!t || typeof t.accessToken !== "string" || !t.accessToken) return null;
      return {access_token: t.accessToken, refresh_token: typeof t.refreshToken === "string" ? t.refreshToken : "", expiresAt: toMs(t.expiresAt)};
    }
    /** Zet een ververst tokenpaar terug in `connections.trakt` (rest van het document blijft, nooit `trakt: null`).
     *  De server houdt het token met de laatste expiresAt; heeft hij een nieuwer paar bewaard (`kept`), dan komt dat terug. */
    async function saveTraktTokens(tok) {
      if (!tok?.access_token || !tok.refresh_token || !(tok.expiresAt > 0)) return null;
      let kept = null;
      await mutate("connections", {edit: doc => {
        const base = doc && typeof doc === "object" ? doc : {};
        const next = {...base, trakt: {...(base.trakt && typeof base.trakt === "object" ? base.trakt : {}), accessToken: tok.access_token, refreshToken: tok.refresh_token,
          expiresAt: new Date(tok.expiresAt).toISOString()}, updatedAt: new Date(clock.now()).toISOString()};
        return {doc: next, changed: true};
      }, onPut: res => { kept = res?.kept && res.data?.trakt; }});
      return kept && typeof kept.accessToken === "string" && kept.accessToken ? {access_token: kept.accessToken, refresh_token: kept.refreshToken || "", expiresAt: toMs(kept.expiresAt)} : null;
    }
    /** Titelmetadata (poster, achtergrond, omschrijving) via Bingr; zonder account werkt dit ook (alleen de publieke sleutel). */
    async function titleMeta(item) {
      if (!ok()) return null;
      const q = new URLSearchParams({type: item.kind === "movie" ? "movie" : "tv", q: item.title});
      if (item.year) q.set("y", String(item.year));
      const tmdb = Number(item.ids?.tmdb);
      if (Number.isSafeInteger(tmdb) && tmdb > 0) q.set("id", String(tmdb));
      try { const r = await http(base + "/functions/v1/title-meta?" + q, null, {apikey: key}, "GET"); return r.status === 200 ? r.data : null; } catch { return null; }
    }
    /** Bingr-bibliotheek en gezien-stand (alleen lezen): de secties van één profiel en `catalogmeta`. Faalt de server, dan null. */
    async function libraryState(profileID) {
      if (!session || !profileID) return null;
      const name = "profile." + profileID;
      try {
        const r = await device("get_state", {sections: [name, "catalogmeta"]});
        const p = r?.sections?.[name]?.data;
        return p && typeof p === "object" ? {profile: p, catalog: r.sections?.catalogmeta?.data || null} : null;
      } catch { return null; }
    }
    // ---- Schrijven naar Bingr zonder gelijktijdige wijzigingen te overschrijven ----
    // Contract met device-auth (zie docs/SYNC.md): `get_state` geeft per sectie een `rev`; `put_state` neemt `base_rev` en antwoordt bij een afwijking met
    // 409 {error:"conflict", rev, data}; `patch_state` {section, ops:[{op:"set"|"remove", field, id, value?, at}]} voegt server-side samen.
    // Kent de server dit nog niet (geen `rev`, patch_state onbekend), dan blijft het oude gedrag: lezen, wijzigen, de hele sectie terugzetten.
    const MAX_TRIES = 3;
    let patchOk = null;   // null = nog niet geprobeerd, true/false = de server kent patch_state wel/niet
    const unknownAction = e => e?.status === 404 || e?.status === 405 || (e?.status === 400 && /unknown|unsupported|not_found|invalid_action/i.test(String(e?.data?.error_code ?? e?.data?.code ?? e?.data?.error ?? e?.message ?? "")));
    /** Ops voor `patch_state` uit het verschil tussen twee versies van een profielsectie: lijsten (myList, watched) per id, `progress` per sleutel. */
    function diffOps(before, after, at) {
      const out = [], keyOf = e => typeof e === "string" ? e : e?.id;
      const b = before && typeof before === "object" ? before : {}, a = after && typeof after === "object" ? after : {};
      for (const field of ["myList", "watched"]) {
        const was = new Map((Array.isArray(b[field]) ? b[field] : []).map(e => [keyOf(e), e])), is = new Map((Array.isArray(a[field]) ? a[field] : []).map(e => [keyOf(e), e]));
        for (const [id, value] of is) if (typeof id === "string" && !was.has(id)) out.push({op: "set", field, id, value, at});
        for (const id of was.keys()) if (typeof id === "string" && !is.has(id)) out.push({op: "remove", field, id, at});
      }
      const pb = b.progress && typeof b.progress === "object" ? b.progress : {}, pa = a.progress && typeof a.progress === "object" ? a.progress : {};
      for (const id of Object.keys(pb)) if (!(id in pa)) out.push({op: "remove", field: "progress", id, at});
      return out;
    }
    /** Lees → wijzig → schrijf met bescherming tegen gelijktijdige schrijvers. `edit(doc, antwoord)` geeft {doc, changed}; `ops` (optioneel) maakt de patch_state-ops.
     *  Geeft true als er geschreven is. Een 409 na MAX_TRIES leesrondes gooit (status 409, tijdelijk: later opnieuw). */
    async function mutate(section, {extra = [], edit, ops, onPut}) {
      for (let attempt = 1; ; attempt++) {
        const r = await device("get_state", {sections: [section, ...extra]});
        const sec = r?.sections?.[section], doc = sec?.data, rev = sec && sec.rev != null ? sec.rev : null;
        const res = await edit(doc, r);
        if (!res.changed) return false;
        if (ops && patchOk !== false) {
          const list = ops(doc, res.doc);
          if (!list.length) return false;
          // De server past per aanroep één lijst aan (`list`, ops zonder `field`); `progress` is geen lijst: dan gaat alles via de oude route.
          const groups = new Map();
          let onlyLists = true;
          for (const o of list) {
            if (o.field !== "myList" && o.field !== "watched") { onlyLists = false; break; }
            if (!groups.has(o.field)) groups.set(o.field, []);
            const op = {op: o.op, id: o.id};
            if (o.op === "set" && o.value !== undefined) op.value = o.value;
            groups.get(o.field).push(op);
          }
          if (onlyLists) {
            try {
              let allOk = true;
              for (const [field, gops] of groups) {
                const pr = await device("patch_state", {section, list: field, ops: gops});
                if (!(pr?.ok === true || pr?.rev != null)) { allOk = false; break; }   // zonder ok/rev weten we niet zeker dat de server het kent: dan de oude route
              }
              if (allOk) { patchOk = true; return true; }
              patchOk = false;
            }
            catch (e) { if (unknownAction(e)) patchOk = false; else if (!(e?.status === 400)) throw e; /* 400 = ops geweigerd: één keer de oude route */ }
          }
        }
        try { const put = await device("put_state", {section, data: res.doc, ...(rev != null ? {base_rev: rev} : {})}); onPut?.(put); return true; }
        catch (e) { if (e?.status === 409 && attempt < MAX_TRIES) continue; throw e; }   // conflict: opnieuw lezen en opnieuw toepassen
      }
    }
    // ---- Mijn lijst schrijven: een Trakt-titel komt als TMDB-titel (`<server-id>|tmdb-movie-<id>`) in `myList` van het profiel ----
    // Mislukt het (offline, sessie, conflict), dan blijft de wijziging in een wachtrij in de opslag staan; een nieuwere actie op dezelfde titel vervangt de oudere.
    // De wachtrij is gedeeld tussen tabbladen (zelfde opslag): één flush tegelijk (lock), wijzigingen worden via een kanaal doorgegeven.
    const QUEUE = "track.bingr.mylistq", LOST = "track.bingr.lost", MAX_QUEUE = 200;
    const queue = () => { try { const v = JSON.parse(store.get(QUEUE) || "[]"); return Array.isArray(v) ? v.filter(o => o && typeof o.uid === "string" && typeof o.pid === "string" && typeof o.id === "string" && o.m && typeof o.m === "object") : []; } catch { return []; } };
    // Wijzigingen die niet gesynchroniseerd konden worden (wachtrij vol, door de server geweigerd) tellen we; de app toont ze één keer (takeLost).
    const addLost = n => { if (!(n > 0)) return; try { const v = JSON.parse(store.get(LOST) || "{}"); store.set(LOST, JSON.stringify({n: (Number(v.n) || 0) + n})); } catch { /* opslag geblokkeerd */ } };
    const takeLost = () => { try { const n = Number(JSON.parse(store.get(LOST) || "{}").n) || 0; if (n) store.del(LOST); return n; } catch { return 0; } };
    const listeners = new Set();
    const channel = L0.createTabChannel("track.bingr.q", msg => { for (const f of listeners) { try { f(msg); } catch { /* luisteraar faalt */ } } }, {BC: BC === undefined ? (typeof BroadcastChannel !== "undefined" ? BroadcastChannel : undefined) : BC, storage: store, target: storageTarget === undefined ? (typeof window !== "undefined" ? window : undefined) : storageTarget});
    const saveQueue = (q, note = "queue") => {
      if (q.length > MAX_QUEUE) { addLost(q.length - MAX_QUEUE); q = q.slice(-MAX_QUEUE); }
      try { store.set(QUEUE, JSON.stringify(q)); } catch { addLost(1); /* opslag vol of geblokkeerd */ }
      channel.post(note);
    };
    /** Roept `fn` aan als een ander tabblad de wachtrij wijzigt of afwerkt. Geeft een functie om te stoppen. */
    const onQueueChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
    let flushing = null, failures = 0, hardUntil = 0, retryTimer = null;
    const clockMs = () => now ? now() : Date.now();
    const uid = () => session?.user?.id || "";
    const mineOps = () => queue().filter(o => o.uid === uid());
    // Soort wijziging: zonder `t` = Mijn lijst met een TMDB-titel; "btvlist" / "btvwatched" = BingrTV (serie in Mijn lijst, aflevering gezien). Zelfde id, andere soort = andere wijziging.
    const kindOf = o => o.t || "tmdb";
    const sameItem = (a, b) => a.uid === b.uid && a.pid === b.pid && a.id === b.id && kindOf(a) === kindOf(b);
    const same = (a, b) => sameItem(a, b) && a.at === b.at;
    /** Tijdstip van een actie voor de conflictbeslissing: servertijd waar bekend (zie createClock), nooit ver in de toekomst. */
    const stampOf = op => clock.stamp(op.at, op.adj);
    async function mainServerID() {
      try { const r = await device("get_sources"); const id = r?.mainSourceID || r?.sources?.find?.(x => x?.id && !x.deleted)?.id; return typeof id === "string" && id ? id : null; } catch { return null; }
    }
    async function applyBtv(op) {
      const L = root.TrackLogic || require("./logic.js");
      const name = "profile." + op.pid, uuid = L.btvIdOf("bingrtv|" + op.id);
      if (!uuid) return;
      const at = stampOf(op);
      await mutate(name, {edit: doc => L.btvEdit(doc, kindOf(op) === "btvlist" ? "myList" : "watched", uuid, op.on, at), ops: (a, b) => diffOps(a, b, new Date(at).toISOString())});
    }
    async function applyMyList(op) {
      if (kindOf(op) !== "tmdb") return applyBtv(op);
      const L = root.TrackLogic || require("./logic.js");
      const name = "profile." + op.pid, at = stampOf(op);
      await mutate(name, {extra: ["catalogmeta"], edit: async (doc, r) => {
        const base = doc && typeof doc === "object" ? doc : {};
        const matched = L.myListMatches(base, r?.sections?.catalogmeta?.data, op.m);
        const sid = op.on ? L.listServerID(base) || await mainServerID() : null;
        return L.myListEdit(base, {id: op.id, sid, on: op.on, at, matched});
      }, ops: (a, b) => diffOps(a, b, new Date(at).toISOString())});
    }
    // Tijdelijk = later opnieuw (geen verbinding, 408, 409 na te veel rondes, 425, 429, 5xx); een andere 4xx lukt nooit (tenzij het de sessie is).
    const temporary = e => { const s = Number(e?.status) || 0; return s === 0 || s >= 500 || [408, 409, 425, 429].includes(s); };
    const isSession = e => e?.status === 401 || e?.message === "expired";
    function scheduleRetry(ms) {
      if (retryTimer) tmr.clearTimeout(retryTimer);
      retryTimer = tmr.setTimeout(() => { retryTimer = null; void flushMyList().catch(() => 0); }, ms);
    }
    /** Werkt de wachtrij van dit account af (in volgorde). Geeft het aantal wijzigingen dat nog openstaat; een tijdelijke fout stopt de ronde en
     *  plant een nieuwe met uitstel (Retry-After van de server, anders 5 s, 10 s, 20 s … tot 15 min). Een expliciete aanroep (online, terug in de app, nieuwe
     *  wijziging) probeert het direct, behalve zolang de server met Retry-After om wachten vroeg. */
    function flushMyList() {
      if (!session) return Promise.resolve(0);
      if (flushing) return flushing;
      if (clockMs() < hardUntil && mineOps().length) return Promise.resolve(mineOps().length);
      flushing = (async () => {
        const got = await lock.run("track.bingr.flush." + uid(), async () => {
          for (let q = mineOps(); q.length; q = mineOps()) {
            const op = q[0];
            try { await applyMyList(op); failures = 0; hardUntil = 0; }
            catch (e) {
              if (isSession(e)) break;
              if (temporary(e)) {
                failures++;
                const wait = e?.retryAfter > 0 ? e.retryAfter : Math.min(5000 * 2 ** (failures - 1), 15 * 60000);
                hardUntil = e?.retryAfter > 0 ? clockMs() + wait : 0; scheduleRetry(wait);
                break;
              }
              addLost(1);   // de server weigert dit definitief: niet stil weggooien, de gebruiker krijgt een melding
            }
            saveQueue(queue().filter(o => !same(o, op)), "flushed");
          }
        }, {wait: 20000});
        return mineOps().length;
      })().finally(() => { flushing = null; });
      return flushing;
    }
    /** Zet een titel (Trakt-item met kind, title, year, ids.tmdb) in Mijn lijst aan of uit voor een profiel. true = bij Bingr verwerkt, false = in de wachtrij. */
    async function setMyList(profileID, item, on) {
      const L = root.TrackLogic || require("./logic.js");
      const id = L.externalId(item);
      if (!session || !profileID || !id) return false;
      const m = {kind: item.kind === "movie" ? "movie" : "show", title: String(item.title || ""), year: Number(item.year) || 0,
        ids: {tmdb: Number(item.ids?.tmdb) || 0, ...(/^tt\d+$/.test(item.ids?.imdb || "") ? {imdb: item.ids.imdb} : {})}};
      const q = queue().filter(o => !(o.uid === uid() && o.pid === profileID && o.id === id));
      q.push({uid: uid(), pid: profileID, id, on: Boolean(on), at: clock.now(), adj: clock.known(), m}); saveQueue(q);
      if (flushing) await flushing.catch(() => 0);   // lopende ronde eerst; daarna een eigen ronde voor deze wijziging
      return (await flushMyList()) === 0;
    }
    async function setBtv(t, profileID, uuid, on) {
      const L = root.TrackLogic || require("./logic.js");
      const u = String(uuid || "").toLowerCase();
      if (!session || !profileID || !L.isUuid(u)) return false;
      const o = {uid: uid(), pid: profileID, id: "bingrtv:" + u, t, on: Boolean(on), at: clock.now(), adj: clock.known(), m: {}};
      const q = queue().filter(x => !sameItem(x, o)); q.push(o); saveQueue(q);
      if (flushing) await flushing.catch(() => 0);
      return (await flushMyList()) === 0;
    }
    /** Zet een BingrTV-serie (serie-uuid, of video-uuid bij een losse video) in Mijn lijst aan of uit. true = verwerkt, false = in de wachtrij. */
    const setBtvList = (profileID, seriesID, on) => setBtv("btvlist", profileID, seriesID, on);
    /** Markeert een BingrTV-aflevering (video-uuid) als gezien of niet gezien; gezien haalt de voortgang weg. */
    const setBtvWatched = (profileID, videoID, on) => setBtv("btvwatched", profileID, videoID, on);
    const pendingMyList = profileID => mineOps().filter(o => o.pid === profileID);
    /** Openstaande BingrTV-wijzigingen: [{id (uuid), t: "btvlist"|"btvwatched", on}]. */
    const pendingBtv = profileID => mineOps().filter(o => o.pid === profileID && kindOf(o) !== "tmdb").map(o => ({id: o.id.slice(8), t: o.t, on: o.on}));
    // ---- BingrTV-lijst (openbare functie `bingrtv`, alleen de publishable key): kort gecached, links verlopen na `ttl` ----
    let btvCache = null, btvBusy = null;
    /** De BingrTV-catalogus (series, seizoenen, afleveringen) of null. Een mislukte verversing geeft de laatste lijst terug zolang die er is. */
    function btvCatalog(force = false) {
      if (!ok()) return Promise.resolve(null);
      if (!force && btvCache && Date.now() < btvCache.until) return Promise.resolve(btvCache.cat);
      if (btvBusy) return btvBusy;
      btvBusy = (async () => {
        const L = root.TrackLogic || require("./logic.js");
        try {
          const r = await http(base + "/functions/v1/bingrtv", {action: "list", v: 2}, {apikey: key}, "POST");
          const cat = r.status === 200 ? L.btvCatalog(r.data) : null;
          if (cat) { btvCache = {cat, until: Date.now() + Math.min(cat.ttl * 500, 20 * 60000)}; return cat; }
        } catch { /* offline of functie onbereikbaar */ }
        if (btvCache) btvCache.until = Date.now() + 60000;   // over een minuut opnieuw proberen; zolang toont Track de laatste lijst
        return btvCache ? btvCache.cat : null;
      })().finally(() => { btvBusy = null; });
      return btvBusy;
    }
    return {ok, traktAuth, login, restore, libraryState, setMyList, setBtvList, setBtvWatched, btvCatalog, flushMyList, onQueueChange, close: () => { listeners.clear(); channel.close(); if (retryTimer) tmr.clearTimeout(retryTimer); }, takeLost, clockSkew: () => clock.skewed() ? clock.offset() : 0, pendingMyList, pendingBtv, logout, profiles, profileLock, traktConfig, traktTokens, saveTraktTokens, titleMeta, device, get session() { return session; }, get userID() { return session?.user?.id || null; }};
  }
  const api = {create};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TrackBingr = api;
})(typeof window !== "undefined" ? window : globalThis);
