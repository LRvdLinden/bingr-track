"use strict";
/* BingrTrack: de app zelf (tabs, schermen, profielwissel, Trakt koppelen). Schil-contract: zie docs/SHELL.md. */
(() => {
  const C = window.TRACK_CONFIG || {};
  const L = window.TrackLogic;
  const I = window.TrackI18n;
  const t = I.t;
  const NS = "http://www.w3.org/2000/svg";

  // ---------- opslag (localStorage, met geheugen als terugval) ----------
  const mem = new Map();
  // Twee vlaggen bewaart de iOS-schil native (de webweergave is daar niet-persistent): de welkomstvlag en het laatst gekozen profiel (zie docs/SHELL.md, "Native voorkeuren").
  const NATIVE_PREFS = ["track.onboarded", "track.bingr.profile"];
  const toNative = (k, v) => { if (NATIVE_PREFS.includes(k) && hasBridge()) native("setPref", {key: k, value: v == null ? "" : String(v)}).catch(() => {}); };
  const store = {
    get(k) { try { const v = localStorage.getItem(k); return v ?? (mem.has(k) ? mem.get(k) : null); } catch { return mem.has(k) ? mem.get(k) : null; } },
    set(k, v) { try { localStorage.setItem(k, v); mem.delete(k); } catch { mem.set(k, v); } toNative(k, v); },
    del(k) { try { localStorage.removeItem(k); } catch { /* geen opslag */ } mem.delete(k); toNative(k, null); },
    /** Zet een waarde die de schil al native bewaart in de eigen opslag, zonder die terug te sturen. */
    seed(k, v) { try { localStorage.setItem(k, v); mem.delete(k); } catch { mem.set(k, v); } }
  };

  // ---------- brug naar de native schil (netwerk, Trakt-kluis, pincontrole, Face ID) ----------
  // De iOS- en Android-schil bieden `native(action, data)` aan (iOS: messageHandlers.track, Android: window.TrackNative) en antwoorden
  // via window.reply(id, {value}|{error}). Zonder brug (gewone browser) doet de web alles zelf met fetch, WebCrypto en localStorage.
  const hasBridge = () => Boolean(window.webkit?.messageHandlers?.track || window.TrackNative);
  let sequence = 0; const waitingCalls = new Map();
  window.reply = (id, result) => {
    const job = waitingCalls.get(id); if (!job) return;
    waitingCalls.delete(id); clearTimeout(job.timer);
    if (result?.error) job.reject(new Error(result.error)); else job.resolve(result?.value);
  };
  function native(action, data = {}) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { waitingCalls.delete(id); reject(new Error("timeout")); }, 35000);
      waitingCalls.set(id, {resolve, reject, timer});
      const msg = {id, action, ...data};
      if (window.webkit?.messageHandlers?.track) window.webkit.messageHandlers.track.postMessage(msg);
      else if (window.TrackNative) window.TrackNative.send(JSON.stringify(msg));
      else window.reply(id, {error: "geen brug"});
    });
  }

  // ---------- schil (iOS / Android) ----------
  const query = new URLSearchParams(location.search);
  const shell = ["ios", "android"].includes(query.get("shell")) ? query.get("shell") : "";
  const nativeMenu = query.get("nativemenu") === "1";
  if (shell) document.documentElement.dataset.shell = shell;
  /** Meldt iets aan de schil. Geeft true als er een schil-kanaal was. */
  function toShell(type, payload = {}) {
    try {
      if (shell === "ios" && window.webkit?.messageHandlers?.bingr) { window.webkit.messageHandlers.bingr.postMessage({type, ...payload}); return true; }
      if (shell === "android" && window.BingrAndroid) {
        if (typeof window.BingrAndroid.postMessage === "function") { window.BingrAndroid.postMessage(JSON.stringify({type, ...payload})); return true; }
        const fn = {tab: "onTab", profileMenu: "onProfileMenu", open: "onOpen", oauth: "onOAuth", state: "onState"}[type];
        if (typeof window.BingrAndroid[fn] === "function") { window.BingrAndroid[fn](type === "state" ? JSON.stringify({type, ...payload}) : payload.id ?? payload.url ?? ""); return true; }
      }
    } catch { /* schil reageert niet */ }
    return false;
  }

  /** Wordmark "BINGR | Track" (zie track.css .wm en wordmark-track.svg); maat via font-size van de ouder. */
  const wordmark = () => h("span", {class: "wm", "aria-hidden": "true"}, h("span", {class: "wm-logo"}, "BINGR"), h("span", {class: "wm-tag"}, "Track"));

  // ---------- taal en opmaak ----------
  let langPref = store.get("track.lang") || "auto";
  // taal: in de schil de taal van het apparaat (?lang=xx van de schil, anders navigator.language); in de browser de keuze in Instellingen, anders Nederlands als dat in de talenlijst van de browser staat, anders de eerste ondersteunde browsertaal, anders Engels
  const autoLang = () => I.resolve(query.get("lang")) || L.pickLang([...(navigator.languages || []), navigator.language], I.resolve);
  function applyLang() {
    const l = shell ? autoLang() : (I.LANGS.includes(langPref) ? langPref : autoLang());
    I.setLang(l);
    const de = document.documentElement; de.lang = l === "zh-Hans" ? "zh-Hans" : l; de.dir = I.dir();
  }
  const locale = () => ({"zh-Hans": "zh-Hans-CN", ar: "ar", en: "en-GB", nl: "nl-NL"})[I.lang] || I.lang;
  const fmt = (d, o) => new Intl.DateTimeFormat(locale(), o).format(d);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const dayShort = d => fmt(d, {weekday: "short"}).replace(".", "").toUpperCase();
  const dayLong = d => fmt(d, {weekday: "long", day: "numeric", month: "long"});
  const timeOf = iso => fmt(new Date(iso), {hour: "2-digit", minute: "2-digit"});
  const epLetter = () => ({nl: "A", de: "F"})[I.lang] || "E";
  const epText = (s, n) => L.epLabel(s, n, epLetter()).replace(" · ", " • ");
  const units = () => ({d: t("unitD"), h: t("unitH"), m: t("unitM")});

  // ---------- kleine DOM-hulp (alleen textContent: geen innerHTML met gegevens) ----------
  function h(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(kid));
    return n;
  }
  const ICONS = {
    home: '<path d="M5 11l7-6 7 6v8a1 1 0 0 1-1 1h-3v-6H9v6H6a1 1 0 0 1-1-1z"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    chev: '<path d="M6 9l6 6 6-6"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', check: '<path d="M5 12l4 4L19 6"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    filter: '<path d="M4 5h16l-6 8v6l-4-2v-4z"/>', tv: '<rect x="3" y="8" width="18" height="12" rx="2.5"/><path d="M8 3.5L12 8l4-4.5"/>',
    reel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="7.3" r="1.4"/><circle cx="12" cy="16.7" r="1.4"/><circle cx="7.3" cy="12" r="1.4"/><circle cx="16.7" cy="12" r="1.4"/>',
    media: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M8 3h8"/><circle cx="12" cy="13" r="2.6"/>',
    flame: '<path d="M12 3c.6 3.2 4.5 5 4.5 9.6a4.5 4.5 0 0 1-9 0c0-1.7.7-3 1.8-4 .1 1.2.7 2 1.5 2.3C10.2 8.6 11 6 12 3z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', library: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 4v16M13 9h3M13 13h3"/>',
    more: '<circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/>', up: '<path d="M6 15l6-6 6 6"/>', arrowr: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'
  };
  function icon(name, size = 24, sw = 2, fill = "none") {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size); s.setAttribute("height", size);
    s.setAttribute("fill", fill); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", sw);
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true");
    s.innerHTML = ICONS[name];
    return s;
  }
  /** Opent een externe URL via de schil (brug of bericht); geeft false als de browser het zelf moet doen. */
  function openURL(url) {
    if (hasBridge()) { native("open", {url}).catch(() => window.open(url, "_blank", "noopener")); return true; }
    return toShell("open", {url});
  }
  function ext(url, props, ...kids) {
    return h("a", {href: url, target: "_blank", rel: "noopener noreferrer", ...props, onclick: e => { if (openURL(url)) e.preventDefault(); }}, ...kids);
  }
  let toastTimer;
  function toast(msg) { const n = document.getElementById("toast"); n.textContent = msg; clearTimeout(toastTimer); toastTimer = setTimeout(() => { n.textContent = ""; }, 4500); }

  // ---------- netwerk ----------
  async function http(url, body, headers = {}, method) {
    if (hasBridge()) {
      const r = await native("request", {url, body: body ?? null, headers: /trakt\.tv/.test(url) && !headers["User-Agent"] ? {...headers, "User-Agent": "BingrTrack/" + (C.version || "1")} : headers, method: method || (body == null ? "GET" : "POST")});
      return {status: r?.status ?? 0, data: r?.data ?? null, headers: r?.headers || {}};
    }
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 25000);
    try {
      const r = await fetch(url, {method: method || (body == null ? "GET" : "POST"), credentials: "omit", referrerPolicy: "no-referrer", signal: ctl.signal,
        headers: {...(body != null ? {"Content-Type": "application/json"} : {}), ...headers}, body: body == null ? undefined : JSON.stringify(body)});
      let data = null; try { data = await r.json(); } catch { /* geen JSON */ }
      const hd = {}; r.headers.forEach((v, k) => { hd[k] = v; });
      return {status: r.status, data, headers: hd};
    } finally { clearTimeout(to); }
  }

  // ---------- toestand ----------
  const S = {tab: "vandaag", profile: null, profiles: null, scope: "local", traktCfg: null, viaBingr: false, rev: 0, weekStart: L.startOfWeek(new Date()),
    selDay: L.ymd(new Date()), listSeg: "watchlist", listOpen: null, discSeg: "trending", discQuery: ""};
  const TABS = ["vandaag", "agenda", "ontdekken", "lijsten", "instellingen"];
  const NAV = [["vandaag", "today", "home"], ["agenda", "agenda", "calendar"], ["ontdekken", "discover", "compass"], ["lijsten", "lists", "list"], ["instellingen", "settings", "gear"]];
  const makeBingr = () => TrackBingr.create({url: C.supabaseUrl, key: C.supabaseKey, http, store, onSession: sess => { if (faceID.enabled && hasBridge()) native("updateFaceID", {token: sess.refresh_token}).catch(() => {}); }});
  const faceID = {enabled: false, available: false};
  let bingr = makeBingr();
  /** Andere tabbladen schrijven in dezelfde wachtrij: bij een wijziging daar de openstaande acties opnieuw tonen en afwerken. */
  const wireBingr = () => bingr.onQueueChange(() => { void syncMyList(); reportLost(); });
  // Track heeft een eigen Trakt-app: alleen het openbare client-ID staat in config.js; het geheim staat op de server (device-auth, stap trakt_oauth)
  const clientID = () => C.traktClientId || "";
  const sk = k => "track.v2." + S.scope + "." + k;
  // kluis van de schil: sleutel is gebruiker.profiel (sessie) of gebruiker.qprofiel (wachtrij)
  const vaultScope = k => { const [u, ...rest] = S.scope.split("."); return (u || "local") + "." + (k === "queue" ? "q" : "") + (rest.join("-") || "guest"); };
  /** Bewaart openbare beoordelingen op dit apparaat (max. 24 uur, hooguit 120 items); werkt ook zonder opslag. */
  function ratingsKV() {
    const KEY = "track.rt";
    const read = () => { try { const v = JSON.parse(store.get(KEY) || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
    return {
      get: k => { const e = read()[k]; return e && typeof e.at === "number" ? e : null; },
      set: (k, v) => {
        const all = read(); all[k] = v;
        const keys = Object.keys(all).filter(x => Date.now() - all[x].at > 24 * 3600000);
        for (const x of keys) delete all[x];
        const rest = Object.entries(all).sort((a, b) => b[1].at - a[1].at);
        try { store.set(KEY, JSON.stringify(Object.fromEntries(rest.slice(0, 120)))); } catch { /* vol of geblokkeerd */ }
      }
    };
  }
  const engine = TraktCore.createEngine({
    getClient: () => ({id: clientID(), secret: ""}),
    http,
    tabLock: L.createTabLock({locks: typeof navigator !== "undefined" ? navigator.locks : undefined, storage: store}),   // één tabblad tegelijk verstuurt naar Trakt
    channel: (name, onMsg) => L.createTabChannel(name, onMsg, {BC: window.BroadcastChannel, storage: store, target: window}),
    ownSessionsOnly: true,   // eigen Trakt-login per profiel: het tokenpaar wordt niet meer met Bingr gedeeld (een oud, overgenomen paar wordt weggegooid)
    store: {
      read: k => hasBridge() ? native("readTraktSession", {scope: vaultScope(k)}) : store.get(sk(k)),
      write: (k, v) => hasBridge() ? native("saveTraktSession", {scope: vaultScope(k), data: v}) : store.set(sk(k), v),
      clear: k => hasBridge() ? native("clearTraktSession", {scope: vaultScope(k)}) : store.del(sk(k))
    }
  });
  const data = TrackData.create({engine, clientID, kv: ratingsKV(), bingr: () => S.bingrIdx, mylist: {ready: () => Boolean(bingr.session && S.profile && !S.profile.local && S.profile.id), set: (item, on, key) => { void writeMyList(item, on, key); }},
    // BingrTV: niet in kinderprofielen en niet zonder Bingr-profiel; lijst via de openbare functie `bingrtv`, wijzigingen naar het Bingr-profiel
    btv: {enabled: () => Boolean(bingr.session && S.profile && !S.profile.local && !S.profile.kids), catalog: () => bingr.btvCatalog(), setList: (item, on) => { void writeBtv("btvlist", item.btv, on); }, setSeen: (en, on) => { void writeBtv("btvwatched", en.video, on); }},
    demo: () => window.TRACK_TEST_DEMO === true});   // voorbeeldgegevens bestaan alleen in tests

  // korte geheugencache: tabwissels voelen direct aan, wijzigingen maken hem leeg
  const memo = new Map();
  function cached(key, ttl, fn) {
    const hit = memo.get(S.scope + key);
    if (hit && Date.now() - hit.at < ttl) return hit.p;
    const p = fn(); memo.set(S.scope + key, {at: Date.now(), p});
    p.catch(() => memo.delete(S.scope + key));
    return p;
  }
  const invalidate = () => { memo.clear(); data.clearProgress(); };

  // ---------- posters ----------
  const posterCache = new Map();
  let running = 0; const waiting = [];
  function pool(fn) {
    return new Promise(res => { waiting.push(() => fn().then(res, () => res(null)).finally(() => { running--; next(); })); next(); });
    function next() { while (running < 4 && waiting.length) { running++; waiting.shift()(); } }
  }
  const tmdbArt = (path, w) => typeof path !== "string" ? null : path.startsWith("https://image.tmdb.org/") ? path : /^\/[\w.-]+$/.test(path) ? "https://image.tmdb.org/t/p/" + w + path : null;
  function posterFor(item) {
    const key = item.kind + ":" + (item.ids.tmdb || item.title + item.year);
    if (!posterCache.has(key)) posterCache.set(key, pool(() => bingr.titleMeta(item)).then(m => m ? {poster: tmdbArt(m.poster, "w342"), backdrop: tmdbArt(m.backdrop, "w780"), meta: m} : null));
    return posterCache.get(key);
  }
  const io = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); e.target._load?.(); }
  }, {rootMargin: "300px"}) : null;
  /** Poster: verloop met titel; de afbeelding komt er via Bingr overheen zodra hij er is. */
  function poster(item, cls = "", wide = false) {
    const art = h("div", {class: "art g" + (item.g ?? L.gradIndex(item.title)) + " " + cls}, h("span", {class: "t"}, item.title));
    if (!item.demo && (bingr.ok() || item.btv)) {
      const paint = src => {
        if (!src || !art.isConnected) return;
        const img = h("img", {alt: "", decoding: "async", referrerpolicy: "no-referrer"});
        img.addEventListener("load", () => art.classList.add("has-img"));
        img.src = src; art.prepend(img);
      };
      // BingrTV levert zijn eigen afbeeldingen mee (poster of cover); de rest komt via title-meta
      art._load = item.btv ? () => paint(wide ? item.cover || item.poster : item.poster || item.cover) : () => posterFor(item).then(p => paint(wide ? p?.backdrop || p?.poster : p?.poster));
      io ? io.observe(art) : art._load();
    }
    return art;
  }

  // ---------- Trakt-status ----------
  const syncAgo = ts => {
    if (!ts) return t("never");
    const m = Math.round((Date.now() - ts) / 60000);
    return m < 1 ? t("justNow") : m < 60 ? new Intl.RelativeTimeFormat(locale(), {numeric: "auto"}).format(-m, "minute") : fmt(new Date(ts), {hour: "2-digit", minute: "2-digit"});
  };
  /** Wijzigingen die niet gesynchroniseerd konden worden (wachtrij vol, te oud of geweigerd) melden we één keer, in plaats van ze stil weg te gooien. */
  function reportLost() { const n = bingr.takeLost() + engine.takeLost(); if (n > 0) toast(t("syncLost", n)); }
  wireBingr();
  engine.on(status => {
    if (status.lost) reportLost();
    if (status.changed?.length) { invalidate(); if (!document.querySelector(".sheet-back,.picker")) renderTab(); }
    const v = document.querySelector("[data-sync-value]"); if (v) v.textContent = syncValue();
    const tv = document.querySelector("[data-trakt-value]"); if (tv) tv.textContent = traktValue();
    reportState();
  });
  function syncValue() {
    const s = engine.status();
    if (!s.linked) return "–";
    return s.pending ? t("pending", s.pending) : syncAgo(s.lastSync);
  }
  /** Foutcode van de motor (relink, dropped, notFound, paused, unreachable) in de gekozen taal. */
  const errorText = key => key ? t("err_" + key) : "";
  const traktValue = () => engine.status().needsRelink ? t("relink").split(".")[0] : engine.linked() ? t("linked") : t("notLinked");

  // ---------- lagen: sheets ----------
  const layer = document.getElementById("layer");
  function openSheet(label, build) {
    const prev = document.activeElement;
    const back = h("div", {class: "sheet-back"});
    const box = h("div", {class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": label});
    const close = () => { back.remove(); document.removeEventListener("keydown", onKey); prev?.focus?.(); box.dispatchEvent(new Event("sheetclose")); };
    const onKey = e => {
      if (e.key === "Escape") { close(); return; }
      if (e.key !== "Tab") return;
      const f = [...box.querySelectorAll("button,a[href],input,select")].filter(x => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    back.addEventListener("click", e => { if (e.target === back) close(); });
    document.addEventListener("keydown", onKey);
    back.append(box); layer.append(back);
    build(box, close);
    (box.querySelector("input,button") || box).focus?.();
    return {box, close};
  }
  const sheetHead = (title, close) => h("div", {class: "sheet-head"}, h("h2", null, title), h("button", {type: "button", class: "tool-btn", "aria-label": t("close"), onclick: close}, icon("close", 18, 2.4)));

  // ---------- profielen ----------
  const localProfile = () => ({id: "local", name: t("guest"), local: true});
  const initialOf = p => (p?.name || "?").trim().charAt(0).toUpperCase() || "?";
  const avatarIcons = {"person.fill": "👤", "person.crop.circle.fill": "👤", "tv.fill": "📺", globe: "🌐", soccerball: "⚽", "crown.fill": "👑", "flame.fill": "🔥", "gamecontroller.fill": "🎮", "film.fill": "🎬", "star.fill": "⭐", "heart.fill": "♥", "music.note": "♪", "bolt.fill": "⚡", "pawprint.fill": "🐾", "cat.fill": "🐱", "dog.fill": "🐶"};
  function profileAvatar(p) {
    const a = typeof p.avatar === "object" && p.avatar ? p.avatar : {symbol: p.avatar};
    const pal = Number.isInteger(a.colorIndex) ? ((a.colorIndex % 10) + 10) % 10 : 0;
    const node = h("span", {class: "pav pav" + pal, "aria-hidden": "true"}, a.emoji || avatarIcons[a.symbol] || (p.local ? initialOf(p) : p.kids ? "🙂" : initialOf(p)));
    const m = /^(?:kid|child)[_:-]?0*(\d{1,2})(?:\.png)?$/i.exec(String(a.symbol || a.image || a.id || "").split("/").pop());
    const n = Number(m?.[1]);
    const photo = photoCache.get(p.id);
    if (photo) node.replaceChildren(h("img", {alt: "", src: photo}));
    else if (n >= 1 && n <= 16) { const img = h("img", {alt: ""}); img.addEventListener("load", () => node.replaceChildren(img)); img.src = "avatars/kid" + String(n).padStart(2, "0") + ".png"; }
    return node;
  }
  const photoCache = new Map();
  async function loadPhoto(p) {
    const user = bingr.userID, path = p.photo?.path;
    if (!user || typeof path !== "string" || path.toLowerCase() !== (user + "/" + p.id + ".jpg").toLowerCase() || photoCache.has(p.id)) return;
    photoCache.set(p.id, null);
    const url = C.supabaseUrl.replace(/\/$/, "") + "/storage/v1/object/authenticated/avatars/" + path.split("/").map(encodeURIComponent).join("/");
    const headers = {apikey: C.supabaseKey, Authorization: "Bearer " + bingr.session?.access_token};
    try {
      if (hasBridge()) {   // de schil geeft het plaatje terug als {jpeg: base64}
        const r = await http(url, null, headers);
        if (r.data?.jpeg && /^\/9j\/[a-z0-9+/=]+$/i.test(r.data.jpeg)) photoCache.set(p.id, "data:image/jpeg;base64," + r.data.jpeg);
      } else {
        const r = await fetch(url, {headers, credentials: "omit", referrerPolicy: "no-referrer"});
        if (r.ok) {
          const blob = await r.blob();
          const data = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.readAsDataURL(blob); });
          if (/^data:image\/jpeg;base64,/.test(data)) photoCache.set(p.id, data);
        }
      }
    } catch { /* zonder foto verder */ }
  }
  async function loadProfiles() {
    if (!bingr.session) { S.profiles = null; reportState(); return; }
    try { S.profiles = await bingr.profiles(); S.profilesError = false; void Promise.all(S.profiles.map(loadPhoto)).then(reportState); }
    catch (e) { S.profilesError = true; if (e.message === "expired") { S.profiles = null; toast(t("sessionExpired")); } }
    reportState();
  }
  const unlockedKey = id => "track.pin." + (bingr.userID || "") + "." + id;
  const isUnlocked = id => { try { return sessionStorage.getItem(unlockedKey(id)) === "1"; } catch { return false; } };
  const setUnlocked = id => { try { sessionStorage.setItem(unlockedKey(id), "1"); } catch { /* sessie-opslag niet beschikbaar */ } };

  async function activateProfile(p) {
    engine.stop(); S.switching = true; reportState();
    S.profile = p || localProfile();
    S.scope = p && bingr.userID ? bingr.userID + "." + p.id : "local";
    S.traktCfg = null; S.viaBingr = false; S.bingrIdx = null;
    invalidate();
    await engine.load(S.scope);
    store.set("track.bingr.profile", p ? p.id : "");
    if (p && !p.local) { S.gated = false; delete document.documentElement.dataset.gate; layer.querySelectorAll(".gate").forEach(n => n.remove()); }
    if (engine.linked()) { engine.start(); }
    void loadBingr(p).then(() => syncMyList());
    S.switching = false;
    renderChrome(); if (S.routed) renderTab(); else if (!S.gated) route(true); reportState();
  }
  /** Haalt (alleen lezen) de gezien-stand en bibliotheek van het Bingr-profiel op. Zonder Bingr of bij een fout: Track werkt gewoon zonder verrijking. */
  async function loadBingr(p, quiet) {
    if (!p || p.local || !bingr.session) { if (S.bingrIdx) { S.bingrIdx = null; invalidate(); } return false; }
    try {
      const [lib] = await Promise.all([bingr.libraryState(p.id), p.kids ? null : bingr.btvCatalog().catch(() => null)]);   // BingrTV-lijst ook meteen ophalen (gecached)
      if (S.profile?.id !== p.id) return false;
      const idx = lib ? L.bingrIndex(lib.profile, lib.catalog) : null;
      const changed = (idx?.size || 0) !== (S.bingrIdx?.size || 0) || (idx?.sig || "") !== (S.bingrIdx?.sig || "");
      S.bingrIdx = idx; S.bingrAt = Date.now();
      if (changed) { invalidate(); if (!S.switching && S.routed && !S.gated) renderTab(); }
      return Boolean(lib);
    } catch { return false; /* geen Bingr-verrijking */ }
  }
  /** Kijklijst naar Mijn lijst van Bingr: schrijft de titel als TMDB-titel (docs/ACCOUNT.md) en werkt de index bij. Faalt het, dan blijft Trakt gelden,
   *  komt er een korte melding en probeert Track het straks opnieuw (wachtrij in bingr.js). */
  async function writeMyList(item, on, key) {
    const p = S.profile, id = L.externalId(item);
    if (!p || !id) return;
    let done = false;
    try { done = await bingr.setMyList(p.id, item, on); } catch { done = false; }
    reportLost();
    if (!done) { toast(t("mylistRetry")); return; }
    await settleMyList(p, [{id, on}]);
  }
  /** Na een geslaagde schrijfactie: Bingr-index opnieuw lezen en de tijdelijke weergave (listOverride) loslaten voor titels zonder open wijziging. */
  async function settleMyList(p, ops) {
    const fresh = await loadBingr(p, true);
    if (!fresh || S.profile?.id !== p.id) return;
    const open = new Set(bingr.pendingMyList(p.id).map(o => o.id));
    data.releaseBtv(bingr.pendingBtv(p.id));
    for (const o of ops) { const m = /^tmdb-(movie|tv)-(\d+)$/.exec(o.id); if (m && !open.has(o.id)) data.setListOverride((m[1] === "movie" ? "movie" : "show") + ":tmdb:" + m[2], null); }
    invalidate(); if (S.routed && !S.gated) renderTab();
  }
  /** BingrTV: serie in Mijn lijst (`btvlist`, serie-uuid) of aflevering gezien (`btvwatched`, video-uuid) naar het Bingr-profiel schrijven. Faalt het,
   *  dan blijft het in de wachtrij (bingr.js), staat de wijziging al in beeld (override) en komt er een korte melding. */
  async function writeBtv(kind, uuid, on) {
    const p = S.profile; if (!p || p.local || !uuid) return;
    let done = false;
    try { done = kind === "btvlist" ? await bingr.setBtvList(p.id, uuid, on) : await bingr.setBtvWatched(p.id, uuid, on); } catch { done = false; }
    reportLost();
    if (!done) { toast(t(kind === "btvlist" ? "mylistRetry" : "btvSeenRetry")); return; }
    await settleMyList(p, []);
  }
  /** Openstaande wijzigingen van Mijn lijst tonen en opnieuw proberen (bij profielkeuze, online en bij terugkeer). */
  async function syncMyList() {
    const p = S.profile; if (!p || p.local || !bingr.session) return;
    const ops = bingr.pendingMyList(p.id);
    for (const o of bingr.pendingBtv(p.id)) o.t === "btvlist" ? data.setListOverride("btv:" + o.id, o.on) : data.setSeenOverride(o.id, o.on);
    for (const o of ops) { const m = /^tmdb-(movie|tv)-(\d+)$/.exec(o.id); if (m) data.setListOverride((m[1] === "movie" ? "movie" : "show") + ":tmdb:" + m[2], o.on); }
    if (!ops.length) return;
    try { await bingr.flushMyList(); } catch { return; }
    reportLost();
    await settleMyList(p, ops);
  }
  /** Profiel kiezen; vraagt de pincode als het profiel er een heeft. */
  async function chooseProfile(p, pickerClose) {
    let lock = {pinHash: null, pin: null};
    if (!isUnlocked(p.id)) { try { lock = await bingr.profileLock(p.id); } catch { /* geen slot bekend: doorgaan */ } }
    if (lock.pinHash || lock.pin) { askPin(p, lock, async () => { setUnlocked(p.id); pickerClose?.(); await activateProfile(p); }); return; }
    pickerClose?.();
    await activateProfile(p);
  }
  function askPin(p, lock, onOK) {
    const length = Math.min(8, Math.max(4, lock.pin ? lock.pin.length : 4));
    const view = h("div", {class: "picker", role: "dialog", "aria-modal": "true", "aria-label": t("enterPin")});
    let entry = "", checking = false, failures = 0, until = 0, tick;
    const boxes = h("div", {class: "pin-boxes", role: "img"}), msg = h("p", {class: "pin-msg", role: "status"});
    const wrap = h("div", {class: "pin"});
    // Geen zoom of verspringen tijdens het typen: viewport tijdelijk vast (maximum-scale=1), geen pinch/dubbeltik-zoom, pagina niet scrollbaar
    const vp = document.querySelector('meta[name="viewport"]'), vpOld = vp?.getAttribute("content");
    const noZoom = e => { if (e.cancelable) e.preventDefault(); };
    const noPinch = e => { if (e.touches && e.touches.length > 1 && e.cancelable) e.preventDefault(); };
    let closed = false;
    const close = () => {
      if (closed) return; closed = true; clearInterval(tick);
      if (vp && vpOld != null) vp.setAttribute("content", vpOld);
      document.documentElement.classList.remove("pin-open");
      for (const ev of ["gesturestart", "gesturechange"]) document.removeEventListener(ev, noZoom);
      view.removeEventListener("touchmove", noPinch); view.remove();
    };
    if (vp && vpOld != null) vp.setAttribute("content", vpOld.replace(/,?\s*(maximum-scale|user-scalable)=[^,]*/g, "") + ",maximum-scale=1,user-scalable=no");
    document.documentElement.classList.add("pin-open");
    for (const ev of ["gesturestart", "gesturechange"]) document.addEventListener(ev, noZoom);
    view.addEventListener("touchmove", noPinch, {passive: false});
    const draw = () => {
      boxes.replaceChildren(...Array.from({length}, (_, i) => h("i", {class: i === entry.length ? "active" : ""}, i < entry.length ? "•" : "")));
      boxes.setAttribute("aria-label", t("enterPin") + ": " + entry.length + "/" + length);
    };
    async function press(k) {
      if (checking) return;
      if (k === "⌫") { entry = entry.slice(0, -1); draw(); return; }
      if (Date.now() < until) { msg.textContent = t("tooMany"); return; }
      if (entry.length >= length) return;
      entry += k; draw();
      if (entry.length < length) return;
      checking = true;
      const ok = lock.pinHash ? await (hasBridge() ? native("verifyPIN", {pin: entry, hash: lock.pinHash}) : L.verifyPin(entry, lock.pinHash)).catch(() => false) : entry === lock.pin;
      checking = false; entry = "";
      if (ok) { close(); await onOK(); return; }
      failures++; if (failures >= 5) until = Date.now() + Math.min(3600, 30 * 2 ** (failures - 5)) * 1000;
      msg.textContent = failures >= 5 ? t("tooMany") : t("wrongPin");
      wrap.classList.remove("shake"); void wrap.offsetWidth; wrap.classList.add("shake");
      draw();
    }
    const keys = h("div", {class: "pin-keys"});
    for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"]) {
      keys.append(k ? h("button", {type: "button", "aria-label": k === "⌫" ? t("deleteDigit") : k, onclick: () => press(k)}, k) : h("span"));
    }
    wrap.append(profileAvatar(p), h("h2", null, p.name), h("p", {class: "facts"}, t("enterPin")), boxes, msg, keys, h("button", {type: "button", class: "chip", onclick: close}, t("cancel")));
    view.append(wrap); layer.append(view); draw();
    view.addEventListener("keydown", e => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === "Backspace") press("⌫"); else if (e.key === "Escape") close(); });
    view.tabIndex = -1; view.focus({preventScroll: true});
  }
  async function openPicker() {
    if (!bingr.session) { showLoginGate(); return; }
    const cancellable = Boolean(S.profile) && !S.gated;   // zonder gekozen profiel is er geen weg terug naar de app
    const view = h("div", {class: "picker", role: "dialog", "aria-modal": "true", "aria-label": t("profileTitle")});
    const close = () => view.remove();
    const grid = h("div", {class: "pgrid"}, h("p", {class: "facts"}, t("loadingProfiles")));
    view.append(h("h2", null, t("profileTitle")), grid, cancellable ? h("button", {type: "button", class: "chip", onclick: close}, t("cancel")) : h("button", {type: "button", class: "chip", onclick: () => { close(); void doLogout(); }}, t("logOut")));
    layer.append(view); view.tabIndex = -1; view.focus();
    view.addEventListener("keydown", e => { if (e.key === "Escape" && cancellable) close(); });
    await loadProfiles();
    if (!S.profiles) { grid.replaceChildren(h("p", {class: "facts"}, S.profilesError ? t("profilesFailed") : t("noProfiles"))); return; }
    if (!S.profiles.length) { grid.replaceChildren(h("p", {class: "facts"}, t("noProfiles"))); return; }
    grid.replaceChildren(...S.profiles.map(p => h("button", {type: "button", class: "pcell", onclick: () => chooseProfile(p, close)}, profileAvatar(p), h("span", null, p.name))));
    grid.querySelector("button")?.focus();
  }
  function profileButton(side = false) {
    return h("button", {type: "button", class: "profile-btn" + (side ? " side-prof" : ""), "aria-label": t("profileMenu"), "aria-haspopup": "menu", onclick: e => openProfileMenu(e.currentTarget)},
      h("span", {class: "avatar"}, initialOf(S.profile)), side ? h("span", {class: "pname"}, (S.profile || localProfile()).name) : null, icon("chev", 11, 3.2));
  }
  function openProfileMenu(anchor) {
    toShell("profileMenu");
    if (nativeMenu && shell) return;
    const back = h("div", {class: "menu-back"});
    const close = () => { back.remove(); document.removeEventListener("keydown", onKey); anchor.focus(); };
    const onKey = e => { if (e.key === "Escape") close(); };
    const item = (label, run, cls = "") => h("button", {type: "button", role: "menuitem", class: "m-item " + cls, onclick: () => { close(); run(); }}, label);
    const link = (label, url) => h("a", {role: "menuitem", class: "m-item", href: url, target: "_blank", rel: "noopener noreferrer", onclick: e => { if (openURL(url)) e.preventDefault(); close(); }}, label);
    const menu = h("div", {class: "menu", role: "menu", "aria-label": t("profileMenu")});
    menu.append(h("div", {class: "m-cur"}, profileAvatar(S.profile), h("div", null, h("b", null, S.profile.name), h("span", null, bingr.session ? "Bingr" : t("notConnected")))));
    const others = (S.profiles || []).filter(p => p.id !== S.profile.id);
    if (others.length) {
      menu.append(h("div", {class: "m-sec"}, t("otherProfiles")));
      for (const p of others) menu.append(h("button", {type: "button", role: "menuitem", class: "m-item", onclick: () => { close(); chooseProfile(p); }}, profileAvatar(p), p.name));
    }
    menu.append(h("hr"));
    if (bingr.session) menu.append(item(t("switchProfile"), openPicker), link(t("manageProfiles"), "https://bingr.online/web/"));
    menu.append(item(t("settings"), () => { location.hash = "#instellingen"; }), link(t("accountMenu"), "https://bingr.online/account/"), link(t("support"), "https://support.bingr.online/"), h("hr"));
    menu.append(item(t("logOut"), doLogout, "danger"));
    back.append(menu); layer.append(back);
    const r = anchor.getBoundingClientRect();
    const below = r.bottom + 8 + menu.offsetHeight <= innerHeight;
    menu.style.top = Math.max(8, Math.round(below ? r.bottom + 8 : r.top - menu.offsetHeight - 8)) + "px";
    menu.style.left = Math.max(12, Math.min(innerWidth - menu.offsetWidth - 12, below ? r.right - menu.offsetWidth : r.left)) + "px";
    back.addEventListener("click", e => { if (e.target === back) close(); });
    document.addEventListener("keydown", onKey);
    menu.querySelector("button,a")?.focus();
  }
  /** Wist alles wat lokaal bij de sessie hoort: Trakt-tokens en wachtrij (ook in de kluis van de schil), caches, profielkeuze en pincodes. */
  async function wipeLocal(uid, profiles) {
    engine.stop();
    try { await engine.unlink(); } catch { /* niets te wissen */ }
    if (hasBridge()) {
      const ids = ["guest", ...(profiles || []).map(p => String(p.id))];
      await Promise.all(ids.flatMap(id => ["", "q"].map(q => native("clearTraktSession", {scope: (uid || "local") + "." + q + id}).catch(() => {}))));
      if (faceID.enabled) { await native("disableFaceID").catch(() => {}); faceID.enabled = false; }
    }
    try { Object.keys(localStorage).filter(k => /^track\.(v2|bingr|oauth|pin)\b/.test(k)).forEach(k => localStorage.removeItem(k)); } catch { /* geen opslag */ }
    try { Object.keys(sessionStorage).filter(k => k.startsWith("track.pin.")).forEach(k => sessionStorage.removeItem(k)); } catch { /* geen sessie-opslag */ }
    mem.clear(); invalidate(); posterCache.clear(); photoCache.clear();
    Object.assign(S, {profile: null, profiles: null, scope: "local", traktCfg: null, viaBingr: false, listOpen: null, routed: false, discQuery: ""});
    await engine.load("");
  }
  async function doLogout() {
    const uid = bingr.userID, profiles = S.profiles;
    await bingr.logout();
    await wipeLocal(uid, profiles);
    showLoginGate();
  }
  let lastCheck = 0;
  /** Controleert de Bingr-sessie echt bij Supabase (profielen ophalen, zo nodig met token-verversing). */
  async function validateSession() {
    if (!bingr.session) return "none";
    try { S.profiles = await bingr.profiles(); S.profilesError = false; lastCheck = Date.now(); void Promise.all(S.profiles.map(loadPhoto)).then(reportState); return "ok"; }
    catch (e) {
      if (e.message === "expired" || e.status === 401 || e.status === 403) { const uid = bingr.userID, profiles = S.profiles; await bingr.logout().catch(() => {}); await wipeLocal(uid, profiles); return "expired"; }
      return "offline";
    }
  }
  async function revalidate() {
    if (S.gated || !bingr.session || Date.now() - lastCheck < 60000) return;
    const r = await validateSession();
    if (r === "expired") { document.getElementById("main").replaceChildren(); showLoginGate({error: t("sessionExpired")}); }
  }

  // ---------- toestand voor de schil ----------
  const shellProfile = p => {
    const a = typeof p.avatar === "object" && p.avatar ? p.avatar : {symbol: p.avatar};
    const m = /^(?:kid|child)[_:-]?0*(\d{1,2})(?:\.png)?$/i.exec(String(a.symbol || a.image || a.id || "").split("/").pop());
    const n = Number(m?.[1]);
    const o = {id: String(p.id), name: p.name, emoji: a.emoji || avatarIcons[a.symbol] || "", color: Number.isInteger(a.colorIndex) ? a.colorIndex : 0, kids: Boolean(p.kids), locked: false};
    if (n >= 1 && n <= 16) o.image = "avatars/kid" + String(n).padStart(2, "0") + ".png";
    if (photoCache.get(p.id)) o.photo = photoCache.get(p.id);
    return o;
  };
  function traktState() {
    if (S.switching) return "loading";
    const st = engine.status();
    if (st.linked) return st.needsRelink ? "relink" : "bingr";
    return "unlinked";   // koppelen kan alleen in Bingr
  }
  let stateTimer;
  /** Meldt de toestand aan de schil (alleen in schil-modus): profiel, profielen, Trakt, synchronisatie. */
  function reportState() {
    if (!shell) return;
    clearTimeout(stateTimer);
    stateTimer = setTimeout(() => {
      const gated = S.gated || Boolean(layer.querySelector(".picker,.gate,.onb")), st = engine.status();
      const msg = {signedIn: Boolean(bingr.session), account: bingr.session?.user?.email || "", profile: !gated && S.profile ? shellProfile(S.profile) : null,
        profiles: (S.profiles || []).slice(0, 20).map(shellProfile), trakt: {status: traktState(), username: "", canLink: false},
        sync: {lastSync: st.lastSync || 0, pending: st.pending || 0, error: errorText(st.lastError)}};
      if (faceID.available) msg.faceID = {enabled: faceID.enabled};
      toShell("state", msg);
    }, 40);
  }
  new MutationObserver(reportState).observe(layer, {childList: true});
  /** Opdrachten van de schil: window.shellCommand({cmd, ...}). */
  window.shellCommand = async c => {
    try {
      switch (c?.cmd) {
        case "state": reportState(); break;
        case "switchProfile": { const p = (S.profiles || []).find(x => x.id === c.id); if (p) await chooseProfile(p); break; }
        case "chooseProfile": if (!S.gated) await openPicker(); break;
        case "logout": await doLogout(); break;
        case "traktLink": openTrakt(); break;   // opent het Trakt-scherm (koppelen met een eigen code)
        case "sync": if (engine.linked()) { await engine.flush(); await engine.pull(true); invalidate(); renderTab(); } reportState(); break;
        case "faceID":
          if (!faceID.available) break;
          if (c.enable === false) { await native("disableFaceID"); faceID.enabled = false; }
          else if (bingr.session) faceID.enabled = Boolean(await native("enableFaceID", {token: bingr.session.refresh_token}));
          reportState(); break;
        default: break;
      }
    } catch { toast(t("loadFailed")); }
  };

  // ---------- Bingr-account ----------
  /** Inlogformulier; `done` wordt aangeroepen na een geslaagde login (profielen zijn dan geladen). */
  function loginForm(done) {
    const email = h("input", {type: "email", autocomplete: "username", required: true, inputmode: "email"});
    const pass = h("input", {type: "password", autocomplete: "current-password", required: true});
    const err = h("p", {class: "err", role: "alert"});
    const submit = h("button", {type: "submit", class: "btn"}, t("logIn"));
    const form = h("form", {class: "stack", novalidate: true}, h("label", null, t("email"), email), h("label", null, t("password"), pass), err, submit);
    form.addEventListener("submit", async e => {
      e.preventDefault(); err.textContent = ""; if (!email.value || !pass.value) return;
      submit.disabled = true;
      try { await bingr.login(email.value, pass.value); pass.value = ""; await loadProfiles(); await done(); }
      catch (x) { err.textContent = x.message === "bad_login" ? t("badLogin") : t("loadFailed"); } finally { submit.disabled = false; }
    });
    return form;
  }
  async function afterLogin() {
    if (!S.profiles) { showLoginGate({error: t("profilesFailed")}); return; }
    if (!S.profiles.length) { showLoginGate({error: t("noProfiles"), logout: true}); return; }
    const saved = store.get("track.bingr.profile"); const p = S.profiles.find(x => x.id === saved) || S.profiles[0];
    if (S.profiles.length > 1) await openPicker(); else await chooseProfile(p);
  }
  function openAccount() {
    openSheet(t("account"), (box, close) => {
      if (bingr.session) {
        box.append(sheetHead(t("account"), close), h("p", null, t("connected") + " · " + (S.profile?.local ? "" : S.profile.name)),
          h("button", {type: "button", class: "btn ghost", onclick: async () => { close(); await doLogout(); }}, t("logOut")));
        return;
      }
      box.append(sheetHead(t("login"), close), h("p", null, t("loginHelp")), loginForm(async () => { close(); await afterLogin(); }));
    });
  }
  /** Zonder geldige Bingr-sessie toont Track alleen dit inlogscherm (ook in de schil): geen app-schermen, geen gegevens. */
  function showLoginGate(o = {}) {
    S.gated = true; document.documentElement.dataset.gate = "1";
    document.getElementById("main").replaceChildren();
    document.getElementById("side")?.replaceChildren(); document.getElementById("tabbar")?.replaceChildren();
    layer.replaceChildren();
    const view = h("div", {class: "gate", role: "dialog", "aria-modal": "true", "aria-label": t("login")});
    const box = h("div", {class: "gate-box"}, h("div", {class: "gate-wm", role: "img", "aria-label": "BingrTrack"}, wordmark()), h("h2", null, t("onbLoginTitle")), h("p", {class: "facts"}, t("onbLoginText")),
      o.error ? h("p", {class: "err", role: "alert"}, o.error) : null);
    if (o.retry) box.append(h("button", {type: "button", class: "btn ghost", onclick: () => location.reload()}, t("retry")));
    box.append(loginForm(async () => { view.remove(); await afterLogin(); }), h("p", {class: "gate-note"}, t("onbLoginNote")));
    view.append(box); layer.append(view);
    box.querySelector("input")?.focus();
    reportState();
  }

  // ---------- Trakt (alleen via Bingr) ----------
  // Track koppelt Trakt niet zelf: de koppeling staat in het Bingr-account (Mijn Bingr, Trakt; hoofdprofiel, Lifetime).
  const BINGR_ACCOUNT_URL = "https://bingr.online/account/";
  const traktReady = () => data.mode() === "live" || data.mode() === "demo";
  /** Acties die Trakt nodig hebben (gezien, kijklijst, beoordelen, lijsten): zonder koppeling dezelfde melding in plaats van een koppelscherm. */
  function needTrakt(item) {
    if (item?.demo || item?.btv || traktReady()) return false;   // BingrTV heeft geen Trakt nodig
    openTrakt(); return true;
  }
  /** Kijklijst werkt met Trakt, met Mijn lijst van Bingr, of met allebei: alleen als geen van beide kan, de uitleg over koppelen. */
  function needList(item) {
    if (item?.demo || item?.btv || traktReady() || data.canMyList(item)) return false;
    openTrakt(); return true;
  }
  const listTargets = item => ({trakt: traktReady() && !item.demo && !item.btv, my: data.canMyList(item)});
  /** Teksten bij Kijklijst: noemt Mijn lijst zodra die meedoet. */
  const addLabel = item => { const g = listTargets(item); return g.trakt && g.my ? t("addBoth") : g.my ? t("addMyListOnly") : t("addWatchlist"); };
  const removeLabel = item => { const g = listTargets(item); return g.trakt && g.my ? t("removeBoth") : g.my ? t("removeMyListOnly") : t("removeWatchlist"); };
  const inLabel = item => { const tr = data.onTraktList(item), my = data.inMyList(item); return tr && my ? t("inBoth") : my && !tr ? t("inMyListOnly") : t("inWatchlist"); };
  function openTrakt() {
    openSheet(t("trakt"), (box, close) => {
      box.append(sheetHead(t("trakt"), close));
      const area = h("div", {class: "stack"});
      box.append(area);
      let stopped = false;
      box.addEventListener("sheetclose", () => { stopped = true; });
      const canLink = () => Boolean(clientID() && bingr.session && S.profile && !S.profile.local && !S.profile.kids);
      const linkButton = () => h("button", {type: "button", class: "btn", onclick: () => { void link(); }}, t("traktLink"));
      function draw(message) {
        const st = engine.status();
        const kids = [];
        if (engine.linked() && !st.needsRelink) {
          kids.push(h("p", null, t("traktViaBingrText")),
            h("button", {type: "button", class: "btn ghost", onclick: async () => { await engine.unlink(); invalidate(); close(); if (S.routed && !S.gated) renderTab(); reportState(); }}, t("traktUnlink")));
        } else if (engine.linked()) {
          kids.push(h("div", {class: "note"}, h("strong", null, t("traktRelinkTitle")), h("span", {class: "small", role: "alert"}, t("err_relink"))));
          if (canLink()) kids.push(linkButton());
        } else {
          kids.push(h("div", {class: "note"}, h("strong", null, t("traktNotLinked")), h("span", {class: "small"}, t("traktNotLinkedText"))));
          if (canLink()) kids.push(linkButton());
        }
        if (message) kids.unshift(h("p", {class: "small", role: "alert"}, message));
        if (!bingr.session) kids.push(h("button", {type: "button", class: "btn ghost", onclick: () => { close(); openAccount(); }}, t("login")));
        area.replaceChildren(...kids);
      }
      /** Apparaatcode: de gebruiker keurt hem goed op trakt.tv/activate, daarna haalt Track het eigen tokenpaar op. */
      async function link() {
        area.replaceChildren(h("p", {class: "small", role: "status"}, t("loading")));
        let dl;
        try { dl = await engine.startDeviceLink(); } catch (e) { if (!stopped) draw(e?.status === 403 ? t("traktNotLinkedText") : t("traktLinkFail") + (e?.message ? " (" + e.message + " · w3)" : " (w3)")); return; }
        if (stopped) return;
        area.replaceChildren(h("p", null, t("traktLinkStep")), h("p", {class: "usercode"}, dl.userCode), ext(dl.verificationURL, {class: "btn"}, t("traktOpenActivate")),
          h("p", {class: "small", role: "status"}, t("traktWaiting")));
        let wait = dl.interval;
        while (!stopped && Date.now() < dl.expiresAt) {
          await new Promise(r => setTimeout(r, wait));
          if (stopped) return;
          const r = await engine.pollDeviceLink(dl.deviceCode);
          if (r === "linked") {
            S.viaBingr = false; invalidate(); engine.start(); toast(t("traktLinkDone")); close();
            if (S.routed && !S.gated) renderTab();
            reportState();
            return;
          }
          if (r === "failed") break;
          if (r === "slow") wait += 5000;
        }
        if (!stopped) draw(t("traktLinkFail"));
      }
      draw();
    });
  }

  // ---------- details van een titel ----------
  const bingrURL = item => item.btv ? "https://bingr.online/titel/?btv=" + encodeURIComponent(item.btv) : "https://bingr.online/titel/?" + new URLSearchParams({type: item.kind === "movie" ? "movie" : "tv", q: item.title, ...(item.year ? {y: item.year} : {}), ...(Number(item.ids?.tmdb) > 0 ? {id: item.ids.tmdb} : {})});
  const demoNote = () => { if (!S.demoToasted) { S.demoToasted = true; toast(t("demoAction")); } };
  function openDetail(item) {
    if (item.btv) { openBtvDetail(item); return; }
    openSheet(item.title, (box, close) => {
      const body = h("div", {class: "stack"});
      const hero = h("div", {class: "dhero g" + (item.g ?? L.gradIndex(item.title))}, h("h2", null, item.title));
      box.append(sheetHead(item.kind === "movie" ? t("movie") : t("show"), close), hero, body);
      body.append(h("div", {class: "skel", style: undefined}, h("span", {class: "sr"}, t("loading"))));
      body.firstChild.style.height = "90px";
      const wasBack = () => box.isConnected;
      (async () => {
        const [d, p] = await Promise.all([data.detail(item).catch(() => item), item.demo || !bingr.ok() ? null : posterFor(item)]);
        if (!wasBack()) return;
        if (p?.backdrop || p?.poster) { const img = h("img", {alt: "", referrerpolicy: "no-referrer"}); img.src = p.backdrop || p.poster; hero.prepend(img); }
        const meta = p?.meta;
        const overview = meta?.overview?.nl && I.lang === "nl" ? meta.overview.nl : d.overview || meta?.overview?.en;
        const facts = [d.kind === "movie" ? t("movie") : t("show"), d.year || null, d.runtime ? d.runtime + " " + t("minutes") : null, d.rating ? "★ " + d.rating.toFixed(1) : null].filter(Boolean).join(" · ");
        body.replaceChildren(h("p", {class: "facts"}, facts));
        if (d.progress && d.progress.aired) body.append(h("div", null, h("div", {class: "bar"}, progressFill(d.progress.pct)), h("p", {class: "small"}, t("epsSeen", d.progress.completed, d.progress.aired))));
        if (d.next) {
          const en = {show: d, season: d.next.season, number: d.next.number, title: d.next.title};
          const btn = checkButton(en, () => {});
          body.append(h("div", {class: "next"}, h("div", null, h("span", null, t("nextEpisode")), h("b", null, epText(d.next.season, d.next.number) + (d.next.title ? " · " + d.next.title : ""))), btn));
        }
        body.append(h("p", null, overview || t("overviewMissing")));
        const tags = [...(data.inBingr(d) ? [h("span", {class: "bingr-tag"}, t("inBingr"))] : []), ...(d.genres || []).slice(0, 6).map(g => h("span", null, g.replaceAll("-", " ")))];
        if (tags.length) body.append(h("div", {class: "tags"}, tags));
        const actions = h("div", {class: "actions"});
        const wl = h("button", {type: "button", class: "btn ghost sm", "aria-pressed": String(data.inWatchlist(d))});
        const wlLabel = () => { wl.textContent = data.inWatchlist(d) ? "✓ " + inLabel(d) : "+ " + addLabel(d); wl.setAttribute("aria-pressed", String(data.inWatchlist(d))); };
        wl.onclick = () => { if (needList(d)) return; if (d.demo || data.mode() === "demo") demoNote(); data.toggleWatchlist(d); invalidate(); wlLabel(); };
        wlLabel(); actions.append(wl);
        if (d.kind === "movie") {
          const seen = h("button", {type: "button", class: "btn ghost sm"});
          const sl = () => { seen.textContent = data.movieSeen(d) ? "✓ " + (data.movieSeenSource(d) === "bingr" ? t("seenInBingr") : t("seen")) : t("markSeen"); };
          seen.onclick = () => { if (data.movieSeenSource(d) === "bingr") { toast(t("seenInBingrNote")); return; } if (needTrakt(d)) return; if (d.demo || data.mode() === "demo") demoNote(); data.toggleMovieSeen(d); invalidate(); sl(); };
          sl(); actions.append(seen);
        }
        actions.append(ext(bingrURL(d), {class: "btn sm"}, t("openInBingr")));
        body.append(actions);
        const rate = h("div", {class: "stars", role: "group", "aria-label": t("ratingOf")});
        const drawRate = () => { const v = Math.round(data.ratingOf(d) / 2); rate.replaceChildren(...[1, 2, 3, 4, 5].map(n => h("button", {type: "button", "aria-pressed": String(n <= v), "aria-label": n + " / 5", onclick: () => { if (needTrakt(d)) return; if (d.demo || data.mode() === "demo") demoNote(); data.setRating(d, n === v ? 0 : n * 2); invalidate(); drawRate(); }}, icon("star", 26, 1.6, n <= v ? "currentColor" : "none")))); };
        drawRate(); body.append(h("div", null, h("p", {class: "small"}, t("ratingOf")), rate));
        const rts = ratingsSection(d); if (rts) body.append(rts);
        if (data.mode() !== "public") {
          const sel = h("select", {"aria-label": t("addToList")}, h("option", {value: ""}, t("addToList")));
          data.lists().then(ls => { if (!wasBack()) return; for (const l of ls) sel.append(h("option", {value: l.id}, l.name)); sel._lists = ls; }).catch(() => {});
          sel.onchange = () => { const l = (sel._lists || []).find(x => String(x.id) === sel.value); if (l) { if (needTrakt(d)) { sel.value = ""; return; } if (d.demo) demoNote(); data.addToList(l, d); toast(t("addedToList")); } sel.value = ""; };
          body.append(sel);
        }
      })();
    });
  }
  /** Detailpagina van een BingrTV-serie: seizoenen en afleveringen met een gezien-markering per aflevering (schrijft naar het Bingr-profiel), zonder Trakt. */
  function openBtvDetail(item) {
    openSheet(item.title, (box, close) => {
      const body = h("div", {class: "stack"});
      const hero = h("div", {class: "dhero g" + L.gradIndex(item.title)}, h("h2", null, item.title));
      const heroSrc = item.cover || item.poster;
      if (heroSrc) { const img = h("img", {alt: "", referrerpolicy: "no-referrer", decoding: "async"}); img.src = heroSrc; hero.prepend(img); }
      box.append(sheetHead(t("show"), close), hero, body);
      body.append(h("div", {class: "skel"}, h("span", {class: "sr"}, t("loading")))); body.firstChild.style.height = "90px";
      let season = null;
      const refresh = async () => { const d = await data.detail(item).catch(() => item); if (box.isConnected) draw(d); };
      function episodeRow(ep, d) {
        const en = {show: item, season: ep.season, number: ep.episode, title: ep.title, video: ep.id};
        const art = h("div", {class: "art g" + L.gradIndex(ep.title), "data-video": ep.id});
        if (ep.cover) { const img = h("img", {alt: "", referrerpolicy: "no-referrer", decoding: "async", loading: "lazy"}); img.addEventListener("load", () => art.classList.add("has-img")); img.src = ep.cover; art.prepend(img); }
        const frac = data.btvEpProgress(ep.id);
        const bar = frac > 0 ? h("div", {class: "bar"}, progressFill(frac * 100)) : null;
        const check = checkButton(en, () => { void refresh(); });
        return h("div", {class: "row btv-ep"}, art, h("div", {class: "row-main"}, h("div", {class: "row-title"}, ep.title), h("div", {class: "row-sub"}, epText(ep.season, ep.episode) + (ep.description ? " - " + ep.description : "")), bar), check);
      }
      function draw(d) {
        const sr = d.series;
        if (!sr) { body.replaceChildren(h("div", {class: "note"}, h("span", null, t("loadFailed")), h("button", {type: "button", class: "btn sm", onclick: () => { void refresh(); }}, t("retry")))); return; }
        const seasons = sr.seasons;
        if (season == null || !seasons.some(x => x.number === season)) season = (seasons.find(x => x.episodes.some(e => e.id === d.next?.video)) || seasons[0])?.number ?? null;
        body.replaceChildren(h("p", {class: "facts"}, [t("show"), "BingrTV", t("btvEpisodesN", sr.episodes.length)].join(" · ")));
        if (d.progress?.aired) body.append(h("div", null, h("div", {class: "bar"}, progressFill(d.progress.pct)), h("p", {class: "small"}, t("epsSeen", d.progress.completed, d.progress.aired))));
        if (d.next) {
          const en = {show: item, season: d.next.season, number: d.next.number, title: d.next.title, video: d.next.video};
          body.append(h("div", {class: "next"}, h("div", null, h("span", null, t("nextEpisode")), h("b", null, epText(d.next.season, d.next.number) + (d.next.title ? " · " + d.next.title : ""))), checkButton(en, () => { void refresh(); })));
        }
        body.append(h("p", null, sr.description || t("overviewMissing")), h("div", {class: "tags"}, h("span", {class: "bingr-tag"}, "BingrTV")));
        const actions = h("div", {class: "actions"});
        if (data.canMyList(item)) {
          const wl = h("button", {type: "button", class: "btn ghost sm"});
          const label = () => { const on = data.inWatchlist(item); wl.textContent = on ? "✓ " + inLabel(item) : "+ " + addLabel(item); wl.setAttribute("aria-pressed", String(on)); };
          wl.onclick = () => { data.toggleWatchlist(item); invalidate(); label(); };
          label(); actions.append(wl);
        }
        actions.append(ext(bingrURL(item), {class: "btn sm"}, t("openInBingr")));
        body.append(actions);
        const sec = h("section", {class: "stack btv-eps", "aria-label": t("rtEpisodes")}, h("h3", null, t("rtEpisodes")));
        if (seasons.length > 1) sec.append(h("div", {class: "rt-nav", role: "group", "aria-label": t("rtEpisodes")}, seasons.map(x => h("button", {type: "button", class: "rt-chip", "aria-pressed": String(x.number === season),
          onclick: () => { season = x.number; draw(d); }}, t("seasonN", x.number)))));
        const eps = seasons.find(x => x.number === season)?.episodes || [];
        sec.append(eps.length ? h("div", {class: "rows"}, eps.map(e => episodeRow(e, d))) : h("p", {class: "small"}, t("btvNoEpisodes")));
        body.append(sec);
      }
      void refresh();
    });
  }
  const progressFill = pct => { const i = h("i"); i.style.width = Math.max(0, Math.min(100, pct)) + "%"; return i; };

  // ---------- beoordelingen (serie, seizoen, aflevering, film) ----------
  const numFmt = n => { try { return new Intl.NumberFormat(I.lang === "zh-Hans" ? "zh" : I.lang).format(n); } catch { return String(n); } };
  const EXT_NAMES = {tmdb: "TMDB", imdb: "IMDb", metascore: "Metascore", rottentomatoes: "Rotten Tomatoes", rottentomatoes_audience: "Rotten Tomatoes", mal: "MyAnimeList"};
  function ratingView(r) {
    const out = h("div", {class: "stack"});
    if (!r) { out.append(h("p", {class: "small"}, t("rtNone"))); return out; }
    if (r.score) out.append(h("div", {class: "rt-score"}, h("strong", null, r.score.toFixed(1)), h("span", null, t("rtOutOf")), r.votes ? h("span", null, "· " + t("rtVotes", r.votes).replace(String(r.votes), numFmt(r.votes))) : null));
    if (r.distribution) {
      const max = Math.max(...r.distribution), list = h("div", {class: "rt-dist", role: "list", "aria-label": t("rtDist")});
      for (let n = 10; n >= 1; n--) {
        const v = r.distribution[n - 1], bar = h("div", {class: "bar", "aria-hidden": "true"}, progressFill(max ? v / max * 100 : 0));
        list.append(h("div", {class: "rt-row", role: "listitem", "aria-label": n + ": " + numFmt(v)}, h("span", {"aria-hidden": "true"}, String(n)), bar, h("span", {"aria-hidden": "true"}, numFmt(v))));
      }
      out.append(list);
    }
    if (r.external.length) {
      out.append(h("p", {class: "small"}, t("rtOthers")), h("div", {class: "rt-ext"}, r.external.map(e =>
        h("div", {"data-source": e.id, ...(e.state ? {"data-state": e.state} : {})}, h("small", null, EXT_NAMES[e.id] || e.id),
          h("b", null, e.scale === 100 ? Math.round(e.value) + (e.id.startsWith("rottentomatoes") ? "%" : "") : e.value.toFixed(1)),
          e.id === "rottentomatoes" ? h("small", null, t("rtCritics")) : e.id === "rottentomatoes_audience" ? h("small", null, t("rtAudience")) :
            e.votes ? h("small", null, t("rtVotes", e.votes).replace(String(e.votes), numFmt(e.votes))) : null))));
    }
    return out;
  }
  /** Beoordelingenblok in de stijl van Trakt: score, stemmen, verdeling en andere bronnen; series ook per seizoen en aflevering. */
  function ratingsSection(d) {
    if (d.demo || data.mode() === "demo" || !(d.ids?.trakt || d.ids?.slug)) return null;
    const sec = h("section", {class: "rt", "aria-label": t("rtTitle")}, h("h3", null, t("rtTitle")));
    const nav = h("div", {class: "rt-nav", role: "group", "aria-label": t("rtTitle")}), eps = h("div", {class: "rt-eps"}), view = h("div", {"aria-live": "polite"});
    eps.hidden = true; nav.hidden = true;
    sec.append(nav, eps, view);
    const st = {season: null, episode: null, seasons: [], epList: [], token: 0};
    function lists() {
      nav.replaceChildren(...[[null, t("rtShow")], ...st.seasons.map(x => [x.number, t("rtSeason", x.number)])].map(([n, label]) =>
        h("button", {type: "button", class: "rt-chip", "aria-pressed": String(st.season === n), onclick: () => { st.season = n; st.episode = null; void load(); draw(); }}, label)));
      eps.hidden = st.season == null || !st.epList.length;
      eps.replaceChildren(...st.epList.map(e => h("button", {type: "button", class: "rt-ep", "aria-pressed": String(st.episode === e.number),
        onclick: () => { st.episode = st.episode === e.number ? null : e.number; draw(); }},
        h("b", null, String(e.number)), h("span", null, e.title || t("rtEpisodes")), e.rating ? h("em", null, e.rating.toFixed(1)) : null)));
    }
    async function draw() {
      lists();
      const mine = ++st.token;
      view.replaceChildren(h("div", {class: "skel"}, h("span", {class: "sr"}, t("loading")))); view.firstChild.style.height = "70px";
      try {
        const r = await data.ratingsFor(d, st.season ?? undefined, st.episode ?? undefined);
        if (mine === st.token) view.replaceChildren(ratingView(r));
      } catch { if (mine === st.token) view.replaceChildren(h("p", {class: "small"}, t("rtError"))); }
    }
    async function load() {
      st.epList = [];
      if (st.season == null) return;
      const n = st.season;
      try { const list = await data.episodesOf(d, n); if (st.season === n) { st.epList = list; lists(); } } catch { /* zonder afleveringenlijst verder */ }
    }
    if (d.kind === "show") data.seasonsOf(d).then(list => { st.seasons = list; nav.hidden = list.length === 0; lists(); }).catch(() => {});
    draw();
    return sec;
  }

  function checkButton(en, after) {
    const b = h("button", {type: "button", class: "check", "aria-pressed": String(data.isSeen(en)), "aria-label": t("markSeen") + ": " + en.show.title + (en.movie ? "" : " " + epText(en.season, en.number))}, icon("check", 18, 3));
    const mark = () => { const only = data.seenSource(en) === "bingr"; b.classList.toggle("bingr", only); if (only) b.title = t("seenInBingr"); else b.removeAttribute("title"); };
    mark();
    b.onclick = ev => {
      ev.stopPropagation();
      if (data.seenSource(en) === "bingr") { toast(t("seenInBingrNote")); return; }   // Track schrijft nooit naar Bingr
      if (en.at && Date.parse(en.at) > Date.now()) { toast(t("notAired")); return; }
      if (needTrakt(en.show)) return;
      if (en.show.demo || data.mode() === "demo") demoNote();
      const on = data.toggleSeen(en); invalidate();
      b.setAttribute("aria-pressed", String(on)); mark(); after(on);
    };
    return b;
  }

  // ---------- voorkeuren, indeling en gedeelde onderdelen ----------
  const pref = {
    get(k, d) { try { const v = store.get("track.pref." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { store.set("track.pref." + k, JSON.stringify(v)); }
  };
  S.media = ["all", "show", "movie"].includes(pref.get("media", "all")) ? pref.get("media", "all") : "all";
  Object.assign(S, {sub: "", calSeg: "all", agendaMode: pref.get("agendaMode", "week") === "month" ? "month" : "week", monthAnchor: new Date(), focusSearch: false});
  const hiddenSecs = () => new Set(pref.get("hidden", []));
  const isCollapsed = id => pref.get("collapsed", []).includes(id);
  const wideMQ = window.matchMedia("(min-width:900px)");
  const sideLayout = () => wideMQ.matches && !shell;
  const applyLayout = () => { document.documentElement.dataset.layout = sideLayout() ? "side" : "stack"; };
  applyLayout();
  const mediaOf = e => (e.movie ? "movie" : e.show?.kind || e.kind);
  const mediaOK = e => S.media === "all" || mediaOf(e) === S.media;
  const rt = m => L.runtimeText(m, {h: t("runtimeUnitH"), m: t("runtimeUnitM")});
  const relLabel = off => off === 0 ? t("relToday") : off === 1 ? t("relTomorrow") : off === 2 ? t("relDayAfter") : off > 2 ? t("relDays", off) : off === -1 ? t("relYesterday") : t("relAgo", -off);
  const kindLabel = item => item.kind === "movie" ? t("movie") : t("show");
  const empty = text => h("div", {class: "empty"}, text);
  const BADGES = {newFinale: ["newFinale", "red"], finale: ["finale", "red"], premiere: ["premiere", "green"], new: ["newBadge", "blue"]};
  const badgePill = kind => BADGES[kind] ? h("span", {class: "pill dot " + BADGES[kind][1]}, h("i"), t(BADGES[kind][0])) : null;

  // ---------- gedeelde onderdelen voor schermen ----------
  const MEDIA = [["all", "media", "media"], ["show", "series", "tv"], ["movie", "films", "reel"]];
  function mediaSwitch() {
    return h("div", {class: "seg", role: "group", "aria-label": t("mediaSwitch")}, MEDIA.map(([id, key, ic]) =>
      h("button", {type: "button", class: "seg-b", "aria-pressed": String(S.media === id), "aria-label": t(key), onclick: () => { if (S.media === id) return; S.media = id; pref.set("media", id); renderTab(); }},
        icon(ic, 20, 1.9), h("span", null, t(key)))));
  }
  /** Bovenbalk: Media | Series | Films links, filterknop en profielknop rechts (de schil tekent de profielknop zelf). */
  function topBar({title, filter = false, seg = true} = {}) {
    const right = h("div", {class: "top-r"}, filter ? h("button", {type: "button", class: "tool-btn round", "aria-label": t("filter"), onclick: openFilter}, icon("filter", 18, 2)) : null, sideLayout() ? null : profileButton());
    return h("header", {class: "top"}, seg ? mediaSwitch() : h("h1", null, title), right);
  }
  const switchRow = (label, on, fn) => {
    const b = h("button", {type: "button", role: "switch", class: "switch-row", "aria-checked": String(on)}, h("span", null, label), h("i", {class: "sw"}));
    b.onclick = () => { on = !on; b.setAttribute("aria-checked", String(on)); fn(on); };
    return b;
  };
  function openFilter() {
    let changed = false;
    const {box} = openSheet(t("filterTitle"), (box, close) => {
      box.append(sheetHead(t("filterTitle"), close));
      if (S.tab === "vandaag") {
        const hidden = hiddenSecs();
        box.append(h("p", {class: "small"}, t("sections")), ...[["verder", "continueTitle"], ["beginnen", "startWatching"], ["reeks", "showStreak"], ["kalender", "calendar"], ["aanbevolen", "recommended"]].map(([id, key]) =>
          switchRow(t(key), !hidden.has(id), on => { const set = hiddenSecs(); on ? set.delete(id) : set.add(id); pref.set("hidden", [...set]); changed = true; })));
      }
      box.append(switchRow(t("hideSeen"), pref.get("hideSeen", false), on => { pref.set("hideSeen", on); changed = true; }));
    });
    box.addEventListener("sheetclose", () => { if (changed) renderTab(); });
  }

  const skelCards = (kind, n = 5) => h("div", {class: "hrow " + kind}, Array.from({length: n}, () => h("div", {class: "card " + kind + " sk"}, h("div", {class: "skel art"}), h("div", {class: "skel line"}), h("div", {class: "skel line s"}))));
  const skel = (hgt, n = 1) => Array.from({length: n}, () => { const s = h("div", {class: "skel"}); s.style.height = hgt + "px"; return s; });
  function errorBox(e, retry) {
    const text = e?.relink ? t("err_relink") : e?.reason === "refresh" ? t("err_refresh") : t("loadFailed");
    const code = [e?.status, e?.reason, e?.detail].filter(Boolean).join(" · ");   // korte foutcode om zulke gevallen te herkennen
    return h("div", {class: "note"}, h("span", null, text), code ? h("small", {class: "err-code"}, " (" + code + ")") : null, h("button", {type: "button", class: "btn sm", onclick: retry}, t("retry")));
  }
  function demoBanner() {
    if (data.mode() === "live") return null;
    const demo = data.mode() === "demo";   // voorbeeldgegevens bestaan alleen in tests
    return h("div", {class: "note demo"}, h("strong", null, t(demo ? "demoTitle" : "unlinkedTitle")), h("span", null, t(demo ? "demoText" : "unlinkedText")), h("button", {type: "button", class: "btn sm", onclick: openTrakt}, t("traktLink")));
  }


  /** Inklapbare sectie met kop (titel + pijltje), optionele tools en een inklap-chevron. */
  function shelf({id, title, subtitle, tools, href, kind}) {
    const collapsed = isCollapsed(id);
    const body = h("div", {class: "sec-body"});
    const wrap = h("section", {class: "shelf" + (collapsed ? " collapsed" : ""), id: "sec-" + id, "data-kind": kind || ""});
    const toggle = h("button", {type: "button", class: "sec-toggle", "aria-expanded": String(!collapsed), "aria-label": (collapsed ? t("expand") : t("collapse")) + ": " + title}, icon("up", 18, 2.4));
    toggle.onclick = () => {
      const c = wrap.classList.toggle("collapsed"); const set = new Set(pref.get("collapsed", [])); c ? set.add(id) : set.delete(id); pref.set("collapsed", [...set]);
      toggle.setAttribute("aria-expanded", String(!c)); toggle.setAttribute("aria-label", (c ? t("expand") : t("collapse")) + ": " + title);
    };
    const link = href ? h("a", {class: "sec-link", href}, h("h2", null, title), icon("right", 17, 2.6))
      : h("button", {type: "button", class: "sec-link", "aria-label": t("seeAll") + ": " + title, onclick: () => wrap.classList.toggle("expanded")}, h("h2", null, title), icon("right", 17, 2.6));
    const sub = subtitle ? h("small", {class: "sec-sub"}, subtitle) : null;
    wrap.append(h("div", {class: "sec-head"}, h("div", {class: "sec-ttl"}, h("div", {class: "sec-line"}, link, tools || null), sub), toggle), body);
    return {el: wrap, setBody: (...nodes) => body.replaceChildren(...nodes.flat().filter(Boolean)), setSub: txt => { if (sub) sub.textContent = txt; }};
  }
  /** Horizontale rij kaarten; op desktop met pijlen aan de zijkant. */
  function hrow(cards, kind) {
    const row = h("div", {class: "hrow " + kind}, cards);
    const arrow = dir => h("button", {type: "button", class: "rarr " + (dir < 0 ? "l" : "r"), tabindex: "-1", "aria-label": dir < 0 ? t("scrollLeft") : t("scrollRight"),
      onclick: () => row.scrollBy({left: dir * row.clientWidth * 0.85, behavior: "smooth"})}, icon(dir < 0 ? "left" : "right", 20, 2.6));
    return h("div", {class: "rowwrap"}, arrow(-1), row, arrow(1));
  }
  /** Vaste rij BingrTV (alle zichtbare series uit de openbare lijst). Verschijnt alleen als de lijst opgehaald kan worden en er minstens een serie is;
   *  niet in kinderprofielen of zonder Bingr-profiel (data.btvOn) en niet bij Films; bij een fout stil weggelaten. `place(el)` zet de sectie in de pagina. */
  function btvShelf(rev, place) {
    if (S.media === "movie" || !data.btvOn()) return;
    cached("btvall", 60000, () => data.btvAll()).then(items => {
      if (rev !== S.rev || !items?.length) return;
      const sec = shelf({id: "btv", title: t("btvRow"), subtitle: t("btvRowSub"), kind: "post"});
      sec.setBody(hrow(items.slice(0, 40).map(i => card({item: i, sub: t("btvEpisodesN", i.eps), end: bookmarkBtn(i)})), "post"));
      place(sec.el);
    }).catch(() => { /* BingrTV niet beschikbaar: rij blijft weg */ });
  }
  /** Laadt een sectie: eerst skeleton, dan de kaarten (of een foutmelding). */
  function load(sec, kind, promise, rev, render) {
    sec.setBody(skelCards(kind));
    promise.then(v => { if (rev === S.rev) sec.setBody(render(v)); }).catch(e => { if (rev === S.rev) sec.setBody(errorBox(e, renderTab)); });
  }

  // ---------- menu bij een kaart (⋮) ----------
  function popMenu(anchor, items) {
    const back = h("div", {class: "menu-back"});
    const close = () => { back.remove(); document.removeEventListener("keydown", onKey); anchor.focus?.(); };
    const onKey = e => { if (e.key === "Escape") close(); };
    const menu = h("div", {class: "menu", role: "menu"});
    for (const [label, run, url] of items) {
      menu.append(url ? h("a", {role: "menuitem", class: "m-item", href: url, target: "_blank", rel: "noopener noreferrer", onclick: e => { if (openURL(url)) e.preventDefault(); close(); }}, label)
        : h("button", {type: "button", role: "menuitem", class: "m-item", onclick: () => { close(); run(); }}, label));
    }
    back.append(menu); layer.append(back);
    const r = anchor.getBoundingClientRect();
    const top = r.bottom + 6 + menu.offsetHeight > innerHeight ? Math.max(8, r.top - menu.offsetHeight - 6) : r.bottom + 6;
    menu.style.top = Math.round(top) + "px";
    menu.style.left = Math.max(12, Math.min(innerWidth - menu.offsetWidth - 12, r.right - menu.offsetWidth)) + "px";
    back.addEventListener("click", e => { if (e.target === back) close(); });
    document.addEventListener("keydown", onKey);
    menu.querySelector("button,a")?.focus();
  }
  function cardMenu(item, en) {
    const inWl = data.inWatchlist(item);
    const out = [[t("details"), () => openDetail(item)],
      [inWl ? removeLabel(item) : addLabel(item), () => { if (needList(item)) return; if (item.demo || data.mode() === "demo") demoNote(); data.toggleWatchlist(item); invalidate(); toast(inWl ? removeLabel(item) : inLabel(item)); renderTab(); }]];
    const seen = en ? data.isSeen(en) : item.kind === "movie" ? data.movieSeen(item) : null;
    if (seen != null) out.push([seen ? t("markUnseen") : t("markSeen"), () => {
      if ((en ? data.seenSource(en) : data.movieSeenSource(item)) === "bingr") { toast(t("seenInBingrNote")); return; }
      if (en?.at && Date.parse(en.at) > Date.now() && !seen) { toast(t("notAired")); return; }
      if (needTrakt(item)) return;
      if (item.demo || data.mode() === "demo") demoNote();
      en ? data.toggleSeen(en) : data.toggleMovieSeen(item); invalidate(); renderTab();
    }]);
    out.push([t("openInBingr"), null, bingrURL(item)]);
    return out;
  }
  const kebab = (item, en) => h("button", {type: "button", class: "kebab", "aria-label": t("more") + ": " + item.title, "aria-haspopup": "menu",
    onclick: e => { e.stopPropagation(); popMenu(e.currentTarget, cardMenu(item, en)); }}, icon("more", 18, 0, "currentColor"));

  /** Kaart: `wide` = liggende still (backdrop), anders staande poster. */
  function card(o) {
    const item = o.item, art = poster(item, "", o.wide);
    if (o.progress > 0) art.append(h("div", {class: "art-bar"}, progressFill(o.progress)));
    if (o.badge) art.append(h("div", {class: "bdg-abs"}, o.badge));
    if (item.btv) art.append(h("span", {class: "bingr-lbl"}, "BingrTV"));
    else if (data.inBingr(item)) art.append(h("span", {class: "bingr-lbl"}, t("inBingr")));
    if (o.pills) art.append(o.pills);
    const open = () => openDetail(item);
    return h("div", {class: "card " + (o.wide ? "land" : "post"), "data-title": item.title},
      h("button", {type: "button", class: "card-art", "aria-label": item.title, onclick: open}, art), kebab(item, o.en),
      h("div", {class: "card-foot"}, h("button", {type: "button", class: "card-txt", onclick: open}, h("b", null, o.title || item.title), o.sub ? h("span", null, o.sub) : null), o.end || null));
  }
  function bookmarkBtn(item) {
    const b = h("button", {type: "button", class: "check mark", "aria-pressed": String(data.inWatchlist(item)), "aria-label": addLabel(item) + ": " + item.title});
    const draw = on => b.replaceChildren(icon(on ? "check" : "plus", 20, 2.6));
    draw(data.inWatchlist(item));
    b.onclick = ev => {
      ev.stopPropagation(); if (needList(item)) return; if (item.demo || data.mode() === "demo") demoNote();
      const on = data.toggleWatchlist(item); invalidate(); b.setAttribute("aria-pressed", String(on)); draw(on); toast(on ? inLabel(item) : removeLabel(item));
    };
    return b;
  }
  function rowCard(item, {title, sub, time, end, endClass = "", extra, onopen}) {
    const row = h("div", {class: "row"}, poster(item),
      h("button", {type: "button", class: "row-main", onclick: onopen || (() => openDetail(item))}, h("div", {class: "row-title"}, title || item.title), sub ? h("div", {class: "row-sub"}, sub) : null, time ? h("div", {class: "row-time"}, time) : null, extra));
    if (end) row.append(end.nodeType ? end : h("div", {class: "row-end " + endClass}, end));
    return row;
  }
  const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const today = () => L.ymd(new Date());
  /** Agenda-items (afleveringen en films) voor lokale dagen; iets ruimer ophalen vanwege tijdzones. */
  async function dayEntries(from, days) {
    const rows = await cached("cal" + L.ymd(from) + days, 60000, () => data.calendarAll(L.addDays(from, -1), days + 2));
    const lo = L.ymd(from), hi = L.ymd(L.addDays(from, days - 1));
    return rows.filter(e => { const k = L.ymd(new Date(e.at)); return k >= lo && k <= hi; });
  }
  const visibleEntries = rows => rows.filter(e => mediaOK(e) && !(pref.get("hideSeen", false) && data.isSeen(e)));
  const subLine = en => en.movie ? [kindLabel(en.show), en.runtime ? rt(en.runtime) : ""].filter(Boolean).join(" • ") : epText(en.season, en.number) + (en.title ? " - " + en.title : "");

  // ---------- scherm: Vandaag (startpagina) ----------
  function continueCard(c) {
    const item = c.show, movie = Boolean(c.movie);
    const left = movie ? h("span", {class: "pill"}, t("minLeft", c.leftMin)) : c.btv ? h("span", {class: "pill"}, c.minutes ? t("minLeft", c.minutes) : t("epsOf", c.completed, c.aired))
      : c.leftEps ? h("span", {class: "pill"}, t("leftOver", c.leftEps, rt(c.leftMin))) : h("span");
    const pills = h("div", {class: "pills"}, c.runtime ? h("span", {class: "pill"}, rt(c.runtime)) : h("span"), left);
    const en = movie ? {show: item, movie: true, season: 0, number: 0} : {show: item, season: c.season, number: c.number, title: c.title, ...(c.btv ? {video: c.video} : {})};
    let el; const end = checkButton(en, on => el.classList.toggle("done", on));
    el = card({item, en, wide: true, pills, badge: badgePill(c.badge), progress: c.playback ? c.pct : 0, sub: movie ? [kindLabel(item), item.year || ""].filter(Boolean).join(" • ") : epText(c.season, c.number) + (c.title ? " - " + c.title : ""), end});
    if (data.isSeen(en)) el.classList.add("done");
    return el;
  }
  function startCard(c) {
    const item = c.show, movie = Boolean(c.movie);
    const en = movie ? {show: item, movie: true, season: 0, number: 0} : c.btv ? {show: item, season: c.season, number: c.number, title: c.title, video: c.video} : {show: item, season: 1, number: 1};
    let el; const end = checkButton(en, on => el.classList.toggle("done", on));
    el = card({item, en, badge: badgePill(c.badge), sub: movie ? (item.runtime ? rt(item.runtime) : String(item.year || "")) : c.btv ? epText(c.season, c.number) : epText(1, 1), end});
    if (data.isSeen(en)) el.classList.add("done");
    return el;
  }
  function calendarCard(en) {
    const off = L.dayOffset(en.at), item = en.show;
    const bd = en.movie ? (off === 0 ? "new" : null) : en.number === 1 ? "premiere" : off === 0 ? "new" : null;
    const pills = h("div", {class: "pills left"}, h("span", {class: "pill"}, relLabel(off)), badgePill(bd));
    const end = checkButton(en, () => {});
    return card({item, en, wide: true, pills, end, sub: !en.movie && en.number === 1 ? t("seasonN", en.season) : subLine(en)});
  }
  function streakCard(rows) {
    const s = L.streak(rows.map(r => r.watchedAt));
    return h("a", {class: "streak" + (s.count ? " hot" : ""), href: "#lijsten/statistieken", "aria-label": t("streakDays", s.count) + ". " + t("streakOpen")}, icon("flame", 30, 1.7), h("b", null, t("streakDays", s.count)),
      h("div", {class: "bars", "aria-hidden": "true"}, s.week.map(d => h("i", {class: (d.watched ? "on " : "") + (d.today ? "today" : "")}))), icon("arrowr", 18, 2.2));
  }
  function pageToday(root, rev) {
    const media = S.media, hidden = hiddenSecs();
    root.append(topBar({filter: true}));
    const body = h("div", {class: "stack"});
    root.append(body);
    if (data.mode() !== "live") body.append(demoBanner());
    if (!hidden.has("verder")) {
      const sec = shelf({id: "verder", title: t("continueTitle"), kind: "land"}); body.append(sec.el);
      load(sec, "land", Promise.all([cached("cont", 60000, () => data.continueList()), cached("contm", 60000, () => data.continueMovies())]), rev, ([a, b]) => {
        const items = [...(media === "movie" ? [] : a), ...(media === "show" ? [] : b)].sort((x, y) => Date.parse(y.lastAt || 0) - Date.parse(x.lastAt || 0));
        return items.length ? hrow(items.map(continueCard), "land") : empty(t("nothingContinueShort"));
      });
    }
    if (!hidden.has("beginnen")) {
      const sec = shelf({id: "beginnen", title: t("startWatching"), kind: "post"}); body.append(sec.el);
      load(sec, "post", cached("start", 60000, () => data.startList()), rev, rows => {
        const items = rows.filter(c => media === "all" || mediaOf(c) === media);
        return items.length ? hrow(items.map(startCard), "post") : empty(t("nothingStart"));
      });
    }
    if (!hidden.has("reeks")) {
      const holder = h("div", {class: "streak-holder"}, h("div", {class: "skel streak-sk"})); body.append(holder);
      cached("streak", 120000, () => data.history(200)).then(rows => { if (rev === S.rev) holder.replaceChildren(streakCard(rows)); }).catch(() => { if (rev === S.rev) holder.remove(); });
    }
    if (!hidden.has("kalender")) {
      const segLabel = () => ({all: t("all"), show: t("series"), movie: t("films")}[media === "all" ? S.calSeg : media]);
      let sec, entries = [];
      const draw = () => {
        const seg = media === "all" ? S.calSeg : media;
        const items = visibleEntries(entries).filter(e => seg === "all" || mediaOf(e) === seg).filter(e => L.dayOffset(e.at) >= 0).slice(0, 40);
        sec.setSub(segLabel());
        sec.setBody(items.length ? hrow(items.map(calendarCard), "land") : empty(t("nothingCalendar")));
      };
      const tools = media === "all" ? h("div", {class: "seg mini", role: "group", "aria-label": t("calendar")}, [["all", "all", "media"], ["show", "series", "tv"], ["movie", "films", "reel"]].map(([id, key, ic]) =>
        h("button", {type: "button", class: "seg-b", "aria-pressed": String(S.calSeg === id), "aria-label": t(key), onclick: e => {
          S.calSeg = id; e.currentTarget.parentNode.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget))); draw();
        }}, icon(ic, 17, 1.9)))) : null;
      sec = shelf({id: "kalender", title: t("calendar"), href: "#agenda", kind: "land", subtitle: segLabel(), tools}); body.append(sec.el);
      sec.setBody(skelCards("land"));
      dayEntries(startOfToday(), 14).then(r => { if (rev !== S.rev) return; entries = r; draw(); }).catch(e => { if (rev === S.rev) sec.setBody(errorBox(e, renderTab)); });
    }
    if (!hidden.has("aanbevolen")) {
      const sec = shelf({id: "aanbevolen", title: t("recommended"), kind: "post"}); body.append(sec.el);
      load(sec, "post", cached("rec" + media, 300000, () => data.recommended(media)), rev, items => items.length ? hrow(items.map(i =>
        card({item: i, sub: [i.year || "", kindLabel(i)].filter(Boolean).join(" • "), end: bookmarkBtn(i)})), "post") : empty(t("nothingRecommended")));
    }
    btvShelf(rev, el => { if (body.isConnected) body.append(el); });
    scrollToSub();
  }

  // ---------- scherm: Agenda ----------
  function pageAgenda(root, rev) {
    root.append(topBar({filter: true}));
    const bar = h("div", {class: "cal-bar"}), mid = h("div", {class: "cal-mid"}), list = h("div", {class: "stack"}, ...skel(110, 2));
    root.append(bar, mid, list);
    let entries = [];
    const monthMode = () => S.agendaMode === "month";
    const range = () => monthMode() ? (() => { const g = L.monthGrid(S.monthAnchor); return [g[0], 42]; })() : [S.weekStart, 7];
    function shift(n) {
      if (monthMode()) { S.monthAnchor = new Date(S.monthAnchor.getFullYear(), S.monthAnchor.getMonth() + n, 1); const k = L.ymd(new Date()); S.selDay = k.slice(0, 7) === L.ymd(S.monthAnchor).slice(0, 7) ? k : L.ymd(S.monthAnchor); }
      else { S.weekStart = L.addDays(S.weekStart, 7 * n); const inWeek = L.weekDays(S.weekStart).map(L.ymd); S.selDay = inWeek.includes(today()) ? today() : inWeek[0]; }
      reload();
    }
    function toToday() { S.weekStart = L.startOfWeek(new Date()); S.monthAnchor = new Date(new Date().getFullYear(), new Date().getMonth(), 1); S.selDay = today(); reload(); }
    function setMode(m) { S.agendaMode = m; pref.set("agendaMode", m); const d = L.parseYmd(S.selDay); S.weekStart = L.startOfWeek(d); S.monthAnchor = new Date(d.getFullYear(), d.getMonth(), 1); reload(); }
    function drawBar() {
      const [start] = range();
      const label = monthMode() ? cap(fmt(S.monthAnchor, {month: "long", year: "numeric"})) : fmt(start, {day: "numeric", month: "short"}) + " – " + fmt(L.addDays(start, 6), {day: "numeric", month: "short", year: "numeric"});
      bar.replaceChildren(h("h1", {class: "cal-title"}, label),
        h("div", {class: "cal-tools"},
          h("button", {type: "button", class: "chip", onclick: toToday}, t("thisWeek")),
          h("button", {type: "button", class: "tool-btn", "aria-label": t("prevWeek"), onclick: () => shift(-1)}, icon("left", 18, 2.6)),
          h("button", {type: "button", class: "tool-btn", "aria-label": t("nextWeek"), onclick: () => shift(1)}, icon("right", 18, 2.6)),
          h("div", {class: "seg mini txt", role: "group", "aria-label": t("agenda")}, [["week", "week"], ["month", "month"]].map(([id, key]) =>
            h("button", {type: "button", class: "seg-b", "aria-pressed": String(S.agendaMode === id), onclick: () => { if (S.agendaMode !== id) setMode(id); }}, h("span", null, t(key)))))));
    }
    function dayRows(items) {
      return h("div", {class: "rows"}, items.map(en => rowCard(en.show, {sub: subLine(en), time: en.allDay ? kindLabel(en.show) : timeOf(en.at) + (en.show.network ? " • " + en.show.network : en.show.country ? " • " + en.show.country.toUpperCase() : ""), end: checkButton(en, () => {})})));
    }
    function dayHead(k) {
      const d = L.parseYmd(k), off = L.dayOffset(d);
      return h("div", {class: "dayhead", "data-day": k}, h("span", null, cap(dayLong(d))), Math.abs(off) <= 2 ? h("span", {class: "pill rel"}, relLabel(off)) : null);
    }
    function draw() {
      const rows = visibleEntries(entries), groups = L.groupByDay(rows);
      mid.replaceChildren(); list.replaceChildren();
      if (monthMode()) {
        const grid = L.monthGrid(S.monthAnchor), month = S.monthAnchor.getMonth();
        const head = L.weekDays(S.weekStart).map(d => h("div", {class: "mh"}, dayShort(d)));
        const cells = grid.map(d => {
          const k = L.ymd(d), items = groups.get(k) || [];
          return h("button", {type: "button", class: "mc" + (d.getMonth() !== month ? " out" : "") + (k === today() ? " now" : "") + (items.length ? " has" : ""), "aria-pressed": String(k === S.selDay), "aria-label": dayLong(d) + (items.length ? ", " + items.length : ""),
            onclick: () => { S.selDay = k; draw(); }},
            h("b", null, d.getDate()),
            h("span", {class: "dots", "aria-hidden": "true"}, items.slice(0, 4).map(e => h("i", {class: e.movie ? "film" : ""}))),
            items.slice(0, 3).map(e => h("span", {class: "ev " + (e.movie ? "film" : ""), "aria-hidden": "true"}, e.show.title)),
            items.length > 3 ? h("span", {class: "ev more", "aria-hidden": "true"}, "+" + (items.length - 3)) : null);
        });
        mid.append(h("div", {class: "mgrid", role: "group", "aria-label": cap(fmt(S.monthAnchor, {month: "long", year: "numeric"}))}, head, cells));
        const sel = groups.get(S.selDay) || [];
        list.append(dayHead(S.selDay), sel.length ? dayRows(sel) : empty(t("noEpisodes")));
      } else {
        mid.append(h("div", {class: "strip", role: "group", "aria-label": t("agenda")}, L.weekDays(S.weekStart).map(d => {
          const k = L.ymd(d);
          return h("button", {type: "button", class: "day" + (groups.has(k) ? " has" : "") + (k === today() ? " now" : ""), "aria-pressed": String(k === S.selDay), "aria-label": dayLong(d),
            onclick: () => { S.selDay = k; draw(); list.querySelector('[data-day="' + k + '"]')?.scrollIntoView({behavior: "smooth", block: "start"}); }}, h("small", null, dayShort(d)), h("b", null, d.getDate()));
        })));
        const days = L.weekDays(S.weekStart).map(L.ymd).filter(k => groups.has(k) || k === S.selDay);
        if (!rows.length) list.append(empty(t("weekEmpty")));
        for (const k of days) { const items = groups.get(k) || []; list.append(dayHead(k), items.length ? dayRows(items) : empty(t("noEpisodes"))); }
      }
      list.append(demoBanner());
    }
    function reload() {
      drawBar(); mid.replaceChildren(); list.replaceChildren(...skel(110, 2));
      const [start, n] = range();
      dayEntries(start, n).then(r => { if (rev !== S.rev) return; entries = r; draw(); }).catch(e => { if (rev === S.rev) list.replaceChildren(errorBox(e, reload)); });
    }
    reload();
  }

  // ---------- scherm: Ontdekken ----------
  const DISC = [["trending", "trending", "trending"], ["uitgaven", "releases", "releases"], ["verwacht", "anticipated", "anticipated"], ["populair", "popular", "popular"]];
  const discSub = i => [i.year || "", kindLabel(i)].filter(Boolean).join(" • ");
  function pageDiscover(root, rev) {
    root.append(topBar());
    const input = h("input", {type: "search", placeholder: t("searchPh"), "aria-label": t("search"), value: S.discQuery, autocomplete: "off", enterkeyhint: "search"});
    const hint = h("kbd", {class: "kbd", "aria-hidden": "true"}, /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘K" : "Ctrl K");
    const search = h("form", {class: "search", role: "search", onsubmit: e => e.preventDefault()}, icon("search", 18, 2.2), input, hint);
    const out = h("div", {class: "stack"});
    root.append(search, out);
    let timer, seq = 0;
    input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { S.discQuery = input.value.trim(); draw(); }, 350); });
    function sections() {
      out.replaceChildren();
      for (const [id, seg, key] of DISC) {
        const sec = shelf({id, title: t(key), kind: "post"}); out.append(sec.el);
        load(sec, "post", cached("sec" + seg + S.media, 300000, () => data.section(seg, S.media)), rev, items => items.length ? hrow(items.slice(0, 40).map(i => card({item: i, sub: discSub(i), end: bookmarkBtn(i)})), "post") : empty(t("noRowItems")));
      }
      out.append(demoBanner());
      btvShelf(rev, el => { if (out.isConnected && !S.discQuery && !out.querySelector("#sec-btv")) out.querySelector(".note") ? out.querySelector(".note").before(el) : out.append(el); });
      scrollToSub();
    }
    function results() {
      const my = ++seq, q = S.discQuery;
      out.replaceChildren(h("div", {class: "sec-head plain"}, h("h2", null, t("results"))), skelCards("post", 8));
      cached("disc" + q, 300000, () => data.discover("trending", q)).then(items => {
        if (rev !== S.rev || my !== seq) return;
        const list = items.filter(i => S.media === "all" || i.kind === S.media);
        out.replaceChildren(h("div", {class: "sec-head plain"}, h("h2", null, t("results"))),
          list.length ? h("div", {class: "grid"}, list.map(i => card({item: i, sub: discSub(i), end: bookmarkBtn(i)}))) : empty(t("noResults")), demoBanner());
      }).catch(e => { if (rev === S.rev && my === seq) out.replaceChildren(errorBox(e, results)); });
    }
    function draw() { S.discQuery ? results() : sections(); }
    draw();
    if (S.focusSearch || S.sub === "zoeken") { S.focusSearch = false; input.focus(); }
  }

  // ---------- scherm: Lijsten ----------
  const LIST_VIEWS = [["kijklijst", "watchlist"], ["slimme-lijsten", "smartLists"], ["mijn-lijsten", "myLists"], ["vind-ik-leuk", "likedLists"], ["gedeeld", "sharedLists"],
    ["geschiedenis", "history"], ["bibliotheek", "library"], ["beoordelingen", "ratings"], ["statistieken", "stats"]];
  function pageLists(root, rev) {
    const view = LIST_VIEWS.some(v => v[0] === S.sub) ? S.sub : "kijklijst";
    root.append(topBar());
    const chips = h("div", {class: "chips", role: "group", "aria-label": t("lists")}, LIST_VIEWS.map(([id, key]) => h("a", {class: "chip", href: "#lijsten/" + id, "aria-current": id === view ? "page" : null}, t(key))));
    const out = h("div", {class: "stack"});
    root.append(chips, out);
    chips.querySelector("[aria-current]")?.scrollIntoView({inline: "center", block: "nearest"});
    const live = () => rev === S.rev;
    const fail = e => { if (live()) out.replaceChildren(errorBox(e, run)); };
    const dateText = iso => fmt(new Date(iso), {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
    const grid = items => h("div", {class: "grid"}, items.map(i => card({item: i, sub: discSub(i), end: bookmarkBtn(i)})));
    const mf = items => L.byMedia(items, S.media, x => x.kind);
    function openedList(list, items) {
      out.replaceChildren(h("div", {class: "sec-head plain"}, h("button", {type: "button", class: "chip", onclick: () => { S.listOpen = null; run(); }}, "‹ " + t("back")), h("h2", null, list.name)),
        mf(items).length ? grid(mf(items)) : empty(t("emptySmart")));
    }
    async function viewWatchlist() {
      const wl = mf(await cached("wl", 30000, () => data.watchlist())); if (!live()) return;
      out.replaceChildren();
      if (!wl.length) out.append(empty(t("emptyWatchlist")));
      else out.append(h("div", {class: "rows"}, wl.map(item => {
        const extra = h("div", {class: "prog"}), bar = h("div", {class: "bar"}, progressFill(0)), txt = h("div", {class: "row-sub"});
        if (item.kind === "show") {
          txt.textContent = t("notStarted"); extra.append(bar, txt); bar.hidden = true;
          data.showProgress(item).then(p => { if (p && p.aired > 0 && extra.isConnected) { bar.hidden = false; bar.replaceChildren(progressFill(p.pct)); txt.textContent = p.completed > 0 ? t("epsOf", p.completed, p.aired) : t("notStarted"); } }).catch(() => {});
        }
        return rowCard(item, {sub: [kindLabel(item), item.year || ""].filter(Boolean).join(" • "), extra: item.kind === "show" ? extra : null, end: icon("right", 16, 2.4)});
      })));
      out.append(demoBanner());
    }
    async function viewSmart() {
      if (S.listOpen?.smart) { const list = S.listOpen; openedList({name: t(list.nameKey)}, list.items); return; }
      const lists = await cached("smart", 30000, () => data.smartLists()); if (!live()) return;
      const meta = {almost: ["smartAlmost", "smartAlmostText"], fresh: ["smartFresh", "smartFreshText"], movies: ["smartMovies", "smartMoviesText"], top: ["smartTop", "smartTopText"]};
      out.replaceChildren(h("div", {class: "rows"}, lists.map(l => {
        const [nameKey, textKey] = meta[l.id], items = mf(l.items);
        return h("button", {type: "button", class: "row stackrow", onclick: () => { S.listOpen = {smart: true, nameKey, items: l.items}; run(); }},
          h("div", {class: "minis"}, items.slice(0, 3).map(i => poster(i, "mini")), items.length ? null : h("span", {class: "mini-empty"})),
          h("div", {class: "row-main"}, h("div", {class: "row-title"}, t(nameKey)), h("div", {class: "row-sub"}, t(textKey)), h("div", {class: "row-time"}, t("items", items.length))), icon("right", 16, 2.4));
      })), demoBanner());
    }
    async function viewMine() {
      if (S.listOpen && !S.listOpen.smart && S.listOpen.mine) { const open = S.listOpen; const items = await data.listItems(open); if (live()) openedList(open, items); return; }
      const ls = await cached("lists", 30000, () => data.lists()); if (!live()) return;
      const name = h("input", {type: "text", placeholder: t("listName"), "aria-label": t("listName"), maxlength: "100"});
      const form = h("form", {class: "inline-form", onsubmit: async e => { e.preventDefault(); const n = name.value.trim(); if (!n) return; if (needTrakt()) return; if (data.mode() === "demo") demoNote(); try { await data.createList(n); invalidate(); run(); } catch { toast(t("loadFailed")); } }},
        name, h("button", {type: "submit", class: "btn sm"}, t("create")));
      out.replaceChildren(data.mode() === "public" ? empty(t("unlinkedText")) : form,
        ls.length ? h("div", {class: "rows"}, ls.map(l => h("button", {type: "button", class: "row", onclick: () => { S.listOpen = {...l, mine: true}; run(); }}, h("div", {class: "row-main"}, h("div", {class: "row-title"}, l.name), h("div", {class: "row-sub"}, t("items", l.count))), icon("right", 16, 2.4)))) : empty(t("emptyLists")), demoBanner());
    }
    const remoteView = (fetcher, emptyKey) => async () => {
      if (S.listOpen?.remote) { const open = S.listOpen; const items = await data.listItems(open); if (live()) openedList(open, items); return; }
      const ls = await fetcher(); if (!live()) return;
      out.replaceChildren(ls.length ? h("div", {class: "rows"}, ls.map(l => h("button", {type: "button", class: "row", onclick: () => { S.listOpen = l; run(); }},
        h("div", {class: "row-main"}, h("div", {class: "row-title"}, l.name), h("div", {class: "row-sub"}, [l.by ? t("by", l.by) : "", t("items", l.count)].filter(Boolean).join(" • "))), icon("right", 16, 2.4)))) : empty(t(emptyKey)), demoBanner());
    };
    async function viewHistory() {
      const rows = (await cached("hist", 30000, () => data.history())).filter(r => S.media === "all" || r.item.kind === S.media); if (!live()) return;
      if (!rows.length) { out.replaceChildren(empty(t("emptyHistory")), demoBanner()); return; }
      const groups = new Map();
      for (const r of rows) { const k = L.ymd(new Date(r.watchedAt)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
      out.replaceChildren(...[...groups].flatMap(([k, items]) => [h("div", {class: "dayhead"}, h("span", null, cap(dayLong(L.parseYmd(k)))), Math.abs(L.dayOffset(L.parseYmd(k))) <= 1 ? h("span", {class: "pill rel"}, relLabel(L.dayOffset(L.parseYmd(k)))) : null),
        h("div", {class: "rows"}, items.map(r => rowCard(r.item, {sub: r.season ? epText(r.season, r.number) + (r.title ? " - " + r.title : "") : kindLabel(r.item), time: timeOf(r.watchedAt)})))]), demoBanner());
    }
    async function viewLibrary() {
      const items = mf(await cached("lib", 60000, () => data.library())); if (!live()) return;
      out.replaceChildren(items.length ? grid(items) : empty(t("emptyLibrary")), demoBanner());
    }
    async function viewRatings() {
      const rows = (await cached("rat", 30000, () => data.ratings())).filter(r => S.media === "all" || r.item.kind === S.media); if (!live()) return;
      out.replaceChildren(rows.length ? h("div", {class: "rows"}, rows.map(r => rowCard(r.item, {sub: [kindLabel(r.item), r.item.year || ""].filter(Boolean).join(" • "), end: "★ " + r.rating, endClass: "star"}))) : empty(t("emptyRatings")), demoBanner());
    }
    async function viewStats() {
      const [s, hist] = await Promise.all([cached("stats", 60000, () => data.stats()), cached("streak", 120000, () => data.history(200)).catch(() => [])]); if (!live()) return;
      if (!s) { out.replaceChildren(empty(t("unlinkedText")), demoBanner()); return; }
      const minutes = (s.movies?.minutes || 0) + (s.episodes?.minutes || 0);
      const num = n => new Intl.NumberFormat(locale()).format(n || 0);
      const tile = (v, l, cls = "") => h("div", {class: "stat " + cls}, h("b", null, v), h("span", null, l));
      out.replaceChildren(streakCard(hist), h("div", {class: "stats"}, tile(L.duration(minutes, units()), t("statsHours"), "wide"), tile(num(s.movies?.watched), t("statsMovies")), tile(num(s.shows?.watched), t("statsShows")),
        tile(num(s.episodes?.watched), t("statsEpisodes")), tile(num(s.ratings?.total), t("statsRatings")), tile(num(s.network?.friends), t("statsFriends"))), demoBanner());
    }
    const views = {kijklijst: viewWatchlist, "slimme-lijsten": viewSmart, "mijn-lijsten": viewMine, "vind-ik-leuk": remoteView(() => cached("liked", 60000, () => data.likedLists()), "emptyLiked"),
      gedeeld: remoteView(() => cached("shared", 60000, () => data.sharedLists()), "emptyShared"), geschiedenis: viewHistory, bibliotheek: viewLibrary, beoordelingen: viewRatings, statistieken: viewStats};
    function run() { out.replaceChildren(...skel(110, 3)); views[view]().catch(fail); }
    if (S.listView !== view) { S.listOpen = null; S.listView = view; }
    run();
  }

  function openLanguage() {
    openSheet(t("language"), (box, close) => {
      box.append(sheetHead(t("language"), close));
      const pick = v => { langPref = v; store.set("track.lang", v); applyLang(); close(); renderChrome(); if (S.routed) renderTab(); reportState(); };
      box.append(...["auto", ...I.LANGS].map(v => h("button", {type: "button", class: "set-row lang-opt", lang: v === "auto" ? null : v, "aria-pressed": String(langPref === v || (v === "auto" && !I.LANGS.includes(langPref))), onclick: () => pick(v)},
        h("span", null, v === "auto" ? t("auto") : I.NATIVE[v]), h("span", null, (langPref === v || (v === "auto" && !I.LANGS.includes(langPref))) ? "✓" : ""))));
    });
  }
  // ---------- scherm: Instellingen ----------
  function pageSettings(root) {
    root.append(topBar({title: t("settings"), seg: false}));
    const bingrRow = h("button", {type: "button", class: "set-row", onclick: openAccount}, h("span", null, t("account")), h("span", null, bingr.session ? t("connected") : t("notConnected")));
    const traktRow = h("button", {type: "button", class: "set-row", onclick: openTrakt}, h("span", null, t("trakt")), h("span", {"data-trakt-value": ""}, traktValue()));
    const onbRow = h("button", {type: "button", class: "set-row", onclick: replayOnboarding}, h("span", null, t("onbReplay")), h("span", null, "›"));
    const syncRow = h("button", {type: "button", class: "set-row", onclick: async () => {
      if (!engine.linked()) { openTrakt(); return; }
      try { await engine.flush(); await engine.pull(true); invalidate(); toast(errorText(engine.status().lastError) || t("syncDone")); renderTab(); } catch { toast(t("syncFailed")); }
    }}, h("span", null, t("sync")), h("span", {"data-sync-value": ""}, syncValue()));
    const langName = () => langPref === "auto" || !I.LANGS.includes(langPref) ? t("auto") : I.NATIVE[langPref];
    const langRow = shell ? null : h("button", {type: "button", class: "set-row", onclick: openLanguage}, h("span", null, t("language")), h("span", null, langName()));
    root.append(h("div", {class: "group"}, bingrRow, traktRow, syncRow, ...(langRow ? [langRow] : []), onbRow));
    root.append(h("div", {class: "set-label"}, t("discoverSection")));
    root.append(ext("https://apps.apple.com/nl/app/bingr/id6821401598", {class: "moreapps"}, h("div", {class: "logo"}, "LR", h("i")),
      h("div", {class: "txt"}, h("b", null, t("moreApps")), h("span", null, t("moreAppsSub"))), h("div", {class: "go"}, t("view"))));
    root.append(h("div", {class: "group"},
      ...(shell === "android" ? [] : [ext("https://apps.apple.com/nl/app/id6839515804?action=write-review", {class: "set-row", "data-rate": ""}, h("span", null, t("rateApp")), h("span", null, "›"))]),
      ext("https://bingr.online/privacy.html", {class: "set-row"}, h("span", null, t("privacy")), h("span", null, "›")),
      ext("https://bingr.online/changelog/", {class: "set-row"}, h("span", null, t("whatsNew")), h("span", null, "›")),
      ext("https://support.bingr.online/", {class: "set-row"}, h("span", null, t("support")), h("span", null, "›"))));
    root.append(h("div", {class: "app-info"}, h("div", null, t("version") + ": " + (C.version || "1.0.1") + " (" + (C.build || "1") + ")"), h("div", null, "© " + new Date().getFullYear() + " BingrTrack")));
    root.append(demoBanner());
  }

  // ---------- chrome: zijbalk (desktop), onderbalk (mobiel), routing ----------
  const SIDE_GROUPS = [
    ["vandaag", "home", "home", [["verder", "continueTitle"], ["kalender", "calendar"], ["aanbevolen", "recommended"]]],
    ["ontdekken", "discover", "compass", [["trending", "trending"], ["uitgaven", "releases"], ["verwacht", "anticipated"], ["populair", "popular"]]],
    ["lijsten", "lists", "list", [["kijklijst", "watchlist"], ["slimme-lijsten", "smartLists"], ["mijn-lijsten", "myLists"], ["vind-ik-leuk", "likedLists"], ["gedeeld", "sharedLists"]]]
  ];
  function renderChrome() {
    applyLayout();
    const side = document.getElementById("side"), bar = document.getElementById("tabbar");
    if (shell) {   // in de schil tekent de schil zelf de tabbalk en het profiel: de web heeft dan nergens een eigen balk
      side?.remove(); bar?.remove(); document.querySelector(".tabfade")?.remove();
      return;
    }
    if (S.gated) { side.replaceChildren(); bar.replaceChildren(); return; }   // vóór de inlog bestaat er geen app-navigatie
    side.setAttribute("aria-label", t("nav")); bar.setAttribute("aria-label", t("nav"));
    bar.replaceChildren(...NAV.map(([id, key, ic]) => h("a", {href: "#" + id, "data-tab": id}, icon(ic, 24, 2), h("span", null, t(key)))));
    if (!sideLayout()) { side.replaceChildren(); markNav(); return; }
    const sub = (tab, id, key) => h("a", {class: "s-sub", href: "#" + tab + "/" + id, "data-nav": tab + "/" + id}, t(key));
    const kbd = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘K" : "Ctrl K";
    side.replaceChildren(
      h("a", {class: "brand", href: "#vandaag", "aria-label": "BingrTrack"}, wordmark()),
      h("a", {class: "s-head s-search", href: "#ontdekken/zoeken", "data-nav": "ontdekken/zoeken"}, icon("search", 20, 2), h("span", null, t("search")), h("kbd", {class: "kbd"}, kbd)),
      ...SIDE_GROUPS.map(([tab, key, ic, subs]) => h("div", {class: "s-group"}, h("a", {class: "s-head", href: "#" + tab, "data-tab": tab, "data-nav": tab}, icon(ic, 20, 2), h("span", null, t(key))), subs.map(([id, k]) => sub(tab, id, k)))),
      h("div", {class: "s-spacer"}),
      h("div", {class: "s-foot"},
        h("a", {class: "s-head", href: "#agenda", "data-tab": "agenda", "data-nav": "agenda"}, icon("calendar", 20, 2), h("span", null, t("agenda"))),
        h("a", {class: "s-head", href: "#lijsten/geschiedenis", "data-nav": "lijsten/geschiedenis"}, icon("clock", 20, 2), h("span", null, t("history"))),
        h("a", {class: "s-head", href: "#lijsten/bibliotheek", "data-nav": "lijsten/bibliotheek"}, icon("library", 20, 2), h("span", null, t("library"))),
        h("a", {class: "s-head", href: "#instellingen", "data-tab": "instellingen", "data-nav": "instellingen"}, icon("gear", 20, 2), h("span", null, t("settings"))),
        profileButton(true)));
    markNav();
  }
  function markNav() {
    const cur = S.tab + (S.sub ? "/" + S.sub : "");
    const bottom = ["lijsten/geschiedenis", "lijsten/bibliotheek"];
    document.querySelectorAll("[data-tab]").forEach(a => {
      const own = a.getAttribute("data-nav");
      const on = a.closest("#tabbar") ? a.getAttribute("data-tab") === S.tab : own === S.tab ? !bottom.includes(cur) && !(cur === "ontdekken/zoeken") : own === cur;
      on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    });
    document.querySelectorAll("#side [data-nav]").forEach(a => { if (!a.hasAttribute("data-tab")) a.getAttribute("data-nav") === cur ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
  }
  const PAGES = {vandaag: pageToday, agenda: pageAgenda, ontdekken: pageDiscover, lijsten: pageLists, instellingen: pageSettings};
  const TITLES = {vandaag: "home", agenda: "agenda", ontdekken: "discover", lijsten: "lists", instellingen: "settings"};
  function renderTab() {
    if (S.gated) return;
    const rev = ++S.rev, main = document.getElementById("main");
    const root = h("div", {class: "page page-" + S.tab});
    const y = window.scrollY;
    main.replaceChildren(root);
    PAGES[S.tab](root, rev);
    document.title = t(TITLES[S.tab]) + " · BingrTrack";
    markNav();
    if (y && !S.sub) window.scrollTo(0, y);
  }
  /** Scrolt naar de sectie van de subroute (bv. #vandaag/kalender, #ontdekken/populair). */
  function scrollToSub() {
    if (!S.sub) return;
    const el = document.getElementById("sec-" + S.sub);
    if (el) requestAnimationFrame(() => el.scrollIntoView({block: "start", behavior: "smooth"}));
  }
  function route(force) {
    const [id, sub = ""] = (location.hash || "#vandaag").slice(1).split("?")[0].split("/");
    const tab = TABS.includes(id) ? id : "vandaag";
    if (!force && tab === S.tab && S.routed && sub === S.sub) return;
    const changed = tab !== S.tab || !S.routed, onlySub = !changed && S.routed;
    S.tab = tab; S.sub = sub; S.routed = true;
    if (onlySub && tab === "vandaag") { markNav(); scrollToSub(); return; }
    if (onlySub && tab === "ontdekken") { markNav(); if (sub === "zoeken") document.querySelector(".search input")?.focus(); else scrollToSub(); return; }
    renderTab(); if (!sub) window.scrollTo(0, 0);
    if (changed) toShell("tab", {id: tab});
  }
  window.addEventListener("hashchange", () => route());
  window.addEventListener("online", () => { invalidate(); if (engine.linked()) void engine.tick(); void syncMyList(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { if (S.profile && !S.gated && Date.now() - (S.bingrAt || 0) > 10 * 60000) void loadBingr(S.profile); void revalidate(); if (engine.linked() && !S.gated) void engine.tick(); } });
  wideMQ.addEventListener?.("change", () => { renderChrome(); if (S.routed) renderTab(); });
  // zoeken: ⌘K / Ctrl+K en "/" (buiten invoervelden)
  function goSearch() {
    if (S.tab === "ontdekken") { const i = document.querySelector(".search input"); if (i) { i.focus(); i.select?.(); return; } }
    S.focusSearch = true; location.hash = "#ontdekken/zoeken";
  }
  document.addEventListener("keydown", e => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "") || e.target?.isContentEditable;
    if (document.querySelector(".sheet-back,.picker")) return;
    if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey)) { e.preventDefault(); goSearch(); }
  });
  // API voor de schil (zie docs/SHELL.md)
  window.BingrTrack = {
    setTab(id) { if (TABS.includes(id)) location.hash = "#" + id; },
    setInsets(o = {}) { const r = document.documentElement.style; if (o.top != null) r.setProperty("--safe-top", o.top + "px"); if (o.bottom != null) r.setProperty("--safe-bottom", o.bottom + "px"); if (o.tabbar != null) r.setProperty("--shell-tabbar-h", o.tabbar + "px"); },
    get tab() { return S.tab; }
  };

  // ---------- starten ----------
  // ---------- onboarding (eerste start; opnieuw te openen via Instellingen) ----------
  /** Covers van de 3 populairste series (Trakt trending + titelafbeelding via Bingr/TMDB), 12 uur gecached; offline of bij een fout: leeg (verloopkaarten). */
  async function onbCovers() {
    const kv = ratingsKV(), hit = kv.get("onb:top3");
    if (hit && Date.now() - hit.at < 12 * 3600000 && Array.isArray(hit.v)) return hit.v;
    const limit = ms => new Promise((_, no) => setTimeout(() => no(new Error("time-out")), ms));
    try {
      const shows = await Promise.race([data.topShows(3), limit(5000)]);
      const out = await Promise.race([Promise.all(shows.map(async it => { const m = await pool(() => bingr.titleMeta(it)); return {title: it.title, poster: tmdbArt(m?.poster, "w342")}; })), limit(6000)]);
      if (out.some(x => x.poster)) kv.set("onb:top3", {at: Date.now(), v: out});
      return out;
    } catch { return hit?.v || []; }   // netwerkfout: eventueel de oude cache, anders neutrale kaarten
  }
  const onboarding = TrackOnboarding.create({h, t: (...a) => t(...a), ext, store, mount: layer, covers: onbCovers,
    traktJoinURL: "https://trakt.tv/auth/join", bingrURL: "https://bingr.online/account/"});
  async function replayOnboarding() { S.gated = true; reportState(); try { await onboarding.run({replay: true}); } finally { S.gated = false; reportState(); } }

  async function boot() {
    applyLang();
    if (hasBridge()) {   // de schil kent de Bingr-configuratie, het Trakt-client-ID en Face ID
      try {
        const c = await native("config");
        if (/^https:\/\/[a-z0-9.-]+$/i.test(c?.url || "") && c.key) { C.supabaseUrl = c.url; C.supabaseKey = c.key; }
        if (c?.trakt) C.traktClientId = String(c.trakt);
        faceID.available = Boolean(c?.faceID); faceID.enabled = Boolean(c?.faceIDEnabled);
        for (const k of NATIVE_PREFS) { const v = c?.prefs?.[k]; if (typeof v === "string" && v) store.seed(k, v); }   // iOS: de webweergave bewaart niets tussen starts
        bingr.close?.(); bingr = makeBingr(); wireBingr();
      } catch { /* zonder schil-configuratie: standaardwaarden */ }
    }
    S.gated = true; document.documentElement.dataset.gate = "1";
    renderChrome();
    // Wie al eens is ingelogd (bewaarde sessie, of Face ID aan) kent de app al: nooit de welkomstpagina's, ook niet als de vlag verloren ging.
    if (!onboarding.seen() && (bingr.session || faceID.enabled)) onboarding.markSeen();
    if (!onboarding.seen()) await onboarding.run();   // eerste start: splash, vier welkomstpagina's, dan inloggen
    else await onboarding.runSplash();                  // elke volgende start: alleen het splashscreen
    { const [id, sub = ""] = (location.hash || "").slice(1).split("?")[0].split("/"); S.tab = TABS.includes(id) ? id : "vandaag"; S.sub = sub; }
    if (!bingr.session && faceID.enabled && hasBridge()) { try { const tok = await native("readFaceID"); if (tok) await bingr.restore(tok); } catch { /* geen Face ID */ } }
    // Pas na een geldige Bingr-sessie worden profielen, Trakt of afbeeldingen geladen.
    const check = await validateSession();
    if (check === "none") { showLoginGate(); return; }
    if (check === "expired") { showLoginGate({error: t("sessionExpired")}); return; }
    if (check === "offline") { showLoginGate({error: t("loadFailed"), retry: true}); return; }
    let start = null;
    const saved = store.get("track.bingr.profile");
    const p = S.profiles.find(x => x.id === saved);
    if (p && isUnlocked(p.id)) start = p;
    else if (p) { try { const lock = await bingr.profileLock(p.id); if (!lock.pinHash && !lock.pin) start = p; } catch { start = p; } }
    if (!S.profiles.length) { showLoginGate({error: t("noProfiles")}); return; }
    if (start) await activateProfile(start); else if (S.profiles.length === 1) await chooseProfile(S.profiles[0]); else await openPicker();
    reportState();
  }
  boot();
})();
