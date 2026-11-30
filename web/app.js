"use strict";
/* Bingr Track: de app zelf (tabs, schermen, profielwissel, Trakt koppelen). Schil-contract: zie docs/SHELL.md. */
(() => {
  const C = window.TRACK_CONFIG || {};
  const L = window.TrackLogic;
  const I = window.TrackI18n;
  const t = I.t;
  const NS = "http://www.w3.org/2000/svg";

  // ---------- opslag (localStorage, met geheugen als terugval) ----------
  const mem = new Map();
  const store = {
    get(k) { try { const v = localStorage.getItem(k); return v ?? (mem.has(k) ? mem.get(k) : null); } catch { return mem.has(k) ? mem.get(k) : null; } },
    set(k, v) { try { localStorage.setItem(k, v); mem.delete(k); } catch { mem.set(k, v); } },
    del(k) { try { localStorage.removeItem(k); } catch { /* geen opslag */ } mem.delete(k); }
  };

  // ---------- brug naar de native schil (netwerk, PKCE, pincontrole, Trakt-kluis, Face ID) ----------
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

  // ---------- taal en opmaak ----------
  let langPref = store.get("track.lang") || "auto";
  const autoLang = /^nl/i.test(navigator.language || "") ? "nl" : "en";
  function applyLang() { I.setLang(langPref === "auto" ? autoLang : langPref); document.documentElement.lang = I.lang; }
  const locale = () => I.lang === "nl" ? "nl-NL" : "en-GB";
  const fmt = (d, o) => new Intl.DateTimeFormat(locale(), o).format(d);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const dayShort = d => fmt(d, {weekday: "short"}).replace(".", "").toUpperCase();
  const dayLong = d => fmt(d, {weekday: "long", day: "numeric", month: "long"});
  const timeOf = iso => fmt(new Date(iso), {hour: "2-digit", minute: "2-digit"});
  const epLetter = () => I.lang === "nl" ? "A" : "E";
  const epText = (s, n) => L.epLabel(s, n, epLetter());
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
      const r = await native("request", {url, body: body ?? null, headers, method: method || (body == null ? "GET" : "POST")});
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
  const clientID = () => C.traktClientId || S.traktCfg?.id || "";
  const redirectURI = () => shell || hasBridge() ? "bingrtrack://oauth/trakt" : (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.origin + "/" : C.siteUrl);
  const sk = k => "track.v2." + S.scope + "." + k;
  // kluis van de schil: sleutel is gebruiker.profiel (sessie) of gebruiker.qprofiel (wachtrij)
  const vaultScope = k => { const [u, ...rest] = S.scope.split("."); return (u || "local") + "." + (k === "queue" ? "q" : "") + (rest.join("-") || "guest"); };
  const engine = TraktCore.createEngine({
    getClient: () => ({id: clientID(), secret: C.traktClientId ? "" : S.traktCfg?.secret || ""}),
    http, redirectURI: C.traktClientId ? redirectURI() : undefined,
    store: {
      read: k => hasBridge() ? native("readTraktSession", {scope: vaultScope(k)}) : store.get(sk(k)),
      write: (k, v) => hasBridge() ? native("saveTraktSession", {scope: vaultScope(k), data: v}) : store.set(sk(k), v),
      clear: k => hasBridge() ? native("clearTraktSession", {scope: vaultScope(k)}) : store.del(sk(k))
    }
  });
  const data = TrackData.create({engine, clientID});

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
  function poster(item, cls = "") {
    const art = h("div", {class: "art g" + (item.g ?? L.gradIndex(item.title)) + " " + cls}, h("span", {class: "t"}, item.title));
    if (!item.demo && bingr.ok()) {
      art._load = () => posterFor(item).then(p => {
        if (!p?.poster || !art.isConnected) return;
        const img = h("img", {alt: "", decoding: "async", referrerpolicy: "no-referrer"});
        img.addEventListener("load", () => art.classList.add("has-img"));
        img.src = p.poster; art.prepend(img);
      });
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
  engine.on(status => {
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
  const traktValue = () => engine.status().needsRelink ? t("relink").split(".")[0] : engine.linked() ? (S.viaBingr ? t("viaBingr") : t("linked")) : t("notLinked");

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
    S.traktCfg = null; S.viaBingr = false;
    invalidate();
    await engine.load(S.scope);
    store.set("track.bingr.profile", p ? p.id : "");
    if (p && bingr.session && !p.kids) {
      try {
        S.traktCfg = await bingr.traktConfig(p.isMain === true);
        const ex = S.traktCfg.existing;
        if (!engine.linked() && S.traktCfg.id && ex) {
          const left = (Date.parse(ex.expiresAt) || (typeof ex.expiresAt === "number" ? (ex.expiresAt < 1e12 ? ex.expiresAt * 1000 : ex.expiresAt) : 0)) - Date.now();
          if (left > 60000) { await engine.setSession({access_token: ex.accessToken, expires_in: Math.floor(left / 1000), created_at: Math.floor(Date.now() / 1000)}, S.traktCfg.id); S.viaBingr = true; }
        }
      } catch { /* Bingr-gegevens niet bereikbaar: verder zonder */ }
    }
    if (engine.linked()) { engine.start(); }
    S.switching = false;
    renderChrome(); if (S.routed) renderTab(); reportState();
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
      if (ok) { view.remove(); await onOK(); return; }
      failures++; if (failures >= 5) until = Date.now() + Math.min(3600, 30 * 2 ** (failures - 5)) * 1000;
      msg.textContent = failures >= 5 ? t("tooMany") : t("wrongPin");
      wrap.classList.remove("shake"); void wrap.offsetWidth; wrap.classList.add("shake");
      draw();
    }
    const keys = h("div", {class: "pin-keys"});
    for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"]) {
      keys.append(k ? h("button", {type: "button", "aria-label": k === "⌫" ? t("deleteDigit") : k, onclick: () => press(k)}, k) : h("span"));
    }
    wrap.append(profileAvatar(p), h("h2", null, p.name), h("p", {class: "facts"}, t("enterPin")), boxes, msg, keys, h("button", {type: "button", class: "chip", onclick: () => { clearInterval(tick); view.remove(); }}, t("cancel")));
    view.append(wrap); layer.append(view); draw();
    view.addEventListener("keydown", e => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === "Backspace") press("⌫"); else if (e.key === "Escape") view.remove(); });
    view.tabIndex = -1; view.focus();
  }
  async function openPicker() {
    if (!bingr.session) { openAccount(); return; }
    const view = h("div", {class: "picker", role: "dialog", "aria-modal": "true", "aria-label": t("profileTitle")});
    const close = () => view.remove();
    const grid = h("div", {class: "pgrid"}, h("p", {class: "facts"}, t("loadingProfiles")));
    view.append(h("h2", null, t("profileTitle")), grid, h("button", {type: "button", class: "chip", onclick: close}, t("cancel")));
    layer.append(view); view.tabIndex = -1; view.focus();
    view.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    await loadProfiles();
    if (!S.profiles) { grid.replaceChildren(h("p", {class: "facts"}, S.profilesError ? t("profilesFailed") : t("noProfiles"))); return; }
    if (!S.profiles.length) { grid.replaceChildren(h("p", {class: "facts"}, t("noProfiles"))); return; }
    grid.replaceChildren(...S.profiles.map(p => h("button", {type: "button", class: "pcell", onclick: () => chooseProfile(p, close)}, profileAvatar(p), h("span", null, p.name))));
    grid.querySelector("button")?.focus();
  }
  function profileButton() {
    return h("button", {type: "button", class: "profile-btn", "aria-label": t("profileMenu"), "aria-haspopup": "menu", onclick: e => openProfileMenu(e.currentTarget)},
      h("span", {class: "avatar"}, initialOf(S.profile)), icon("chev", 11, 3.2));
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
    menu.append(bingr.session ? item(t("logOut"), doLogout, "danger") : item(t("login"), openAccount));
    back.append(menu); layer.append(back);
    const r = anchor.getBoundingClientRect();
    menu.style.top = Math.round(r.bottom + 8) + "px";
    menu.style.left = Math.max(12, Math.min(innerWidth - menu.offsetWidth - 12, r.right - menu.offsetWidth)) + "px";
    back.addEventListener("click", e => { if (e.target === back) close(); });
    document.addEventListener("keydown", onKey);
    menu.querySelector("button,a")?.focus();
  }
  async function doLogout() {
    await bingr.logout(); S.profiles = null; store.del("track.bingr.profile"); photoCache.clear();
    if (hasBridge() && faceID.enabled) { await native("disableFaceID").catch(() => {}); faceID.enabled = false; }
    try { Object.keys(sessionStorage).filter(k => k.startsWith("track.pin.")).forEach(k => sessionStorage.removeItem(k)); } catch { /* geen sessie-opslag */ }
    await activateProfile(null);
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
  const canLinkTrakt = () => Boolean(C.traktClientId || (S.traktCfg?.id && S.traktCfg.secret));
  function traktState() {
    if (S.switching) return "loading";
    const st = engine.status();
    if (st.linked) return st.needsRelink ? "relink" : S.viaBingr ? "bingr" : "linked";
    return canLinkTrakt() ? "unlinked" : "unavailable";
  }
  let stateTimer;
  /** Meldt de toestand aan de schil (alleen in schil-modus): profiel, profielen, Trakt, synchronisatie. */
  function reportState() {
    if (!shell) return;
    clearTimeout(stateTimer);
    stateTimer = setTimeout(() => {
      const gated = Boolean(layer.querySelector(".picker")), st = engine.status();
      const msg = {signedIn: Boolean(bingr.session), account: bingr.session?.user?.email || "", profile: !gated && S.profile ? shellProfile(S.profile) : null,
        profiles: (S.profiles || []).slice(0, 20).map(shellProfile), trakt: {status: traktState(), username: "", canLink: canLinkTrakt()},
        sync: {lastSync: st.lastSync || 0, pending: st.pending || 0, error: st.lastError || ""}};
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
        case "chooseProfile": await openPicker(); break;
        case "logout": await doLogout(); break;
        case "traktLink": if (C.traktClientId) await startOAuth(); else openTrakt(); break;
        case "traktUnlink": await engine.unlink(); engine.stop(); S.viaBingr = false; invalidate(); renderTab(); reportState(); break;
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
    const saved = store.get("track.bingr.profile"); const p = S.profiles?.find(x => x.id === saved) || S.profiles?.[0];
    if (S.profiles?.length > 1) await openPicker(); else if (p) await chooseProfile(p); else await activateProfile(null);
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
  /** Schil zonder Bingr-sessie: eerst inloggen (of doorgaan zonder account). De schil verbergt dan zijn tabbalk. */
  function showLoginGate() {
    const view = h("div", {class: "picker", role: "dialog", "aria-modal": "true", "aria-label": t("login")});
    const wrap = h("div", {class: "pin", style: undefined}, h("h2", null, t("login")), h("p", {class: "facts"}, t("loginHelp")),
      loginForm(async () => { view.remove(); await afterLogin(); }),
      h("button", {type: "button", class: "chip", onclick: () => { view.remove(); reportState(); }}, t("continueGuest")));
    wrap.style.maxWidth = "340px"; wrap.style.textAlign = "left";
    view.append(wrap); layer.append(view);
  }

  // ---------- Trakt koppelen ----------
  async function startOAuth() {
    const p = hasBridge() ? await native("pkce") : await L.pkce(), redirect = redirectURI();
    store.set("track.oauth", JSON.stringify({verifier: p.verifier, state: p.state, scope: S.scope, redirect, ts: Date.now()}));
    const url = L.authorizeURL(C.traktClientId, redirect, p);
    if (hasBridge()) { await native("open", {url}); return; }
    if (!toShell("oauth", {url, redirect})) location.assign(url);
  }
  async function completeOAuth(raw) {
    const pending = (() => { try { return JSON.parse(store.get("track.oauth") || "null"); } catch { return null; } })();
    const r = pending && L.parseOAuthReturn(raw, pending.redirect);
    if (!r) return false;
    store.del("track.oauth");
    if (r.state !== pending.state || Date.now() - pending.ts > 15 * 60000 || pending.scope !== S.scope) { toast(t("oauthFailed")); return true; }
    if (!r.code) { toast(t("oauthDenied")); return true; }
    try {
      const res = await http("https://api.trakt.tv/oauth/token", {code: r.code, client_id: C.traktClientId, redirect_uri: pending.redirect, grant_type: "authorization_code", code_verifier: pending.verifier});
      if (res.status !== 200 || !res.data?.access_token) throw new Error("token");
      await engine.setSession(res.data, C.traktClientId); S.viaBingr = false;
      invalidate(); engine.start(); void engine.tick(); toast(t("linkedToast"));
    } catch { toast(t("oauthFailed")); }
    return true;
  }
  window.bingrTrackOAuth = async raw => { const done = await completeOAuth(String(raw)); if (done) { if (!shell) location.hash = "#instellingen"; renderTab(); reportState(); } return done; };
  window.oauth = window.bingrTrackOAuth;   // naam uit de brug van de schillen

  async function startDevice(box, close) {
    const cfg = S.traktCfg; if (!cfg?.id || !cfg.secret) return;
    const base = "https://api.trakt.tv/oauth/device/";
    const cur = S.scope;
    const c = await http(base + "code", {client_id: cfg.id});
    if (c.status !== 200 || !c.data?.device_code) throw new Error("code");
    const note = h("p", null, t("deviceCode")), code = h("div", {class: "code"}, c.data.user_code);
    box.replaceChildren(sheetHead(t("traktSheetTitle"), close), note, code, ext("https://trakt.tv/activate", {class: "btn"}, t("openTrakt")));
    const expires = Date.now() + Math.min(900, c.data.expires_in) * 1000; let wait = Math.max(1, Number(c.data.interval) || 5) * 1000;
    while (box.isConnected && S.scope === cur && Date.now() + wait < expires) {
      await new Promise(r => setTimeout(r, wait));
      if (!box.isConnected || S.scope !== cur) return;
      const res = await http(base + "token", {code: c.data.device_code, client_id: cfg.id, client_secret: cfg.secret}).catch(() => ({status: 0}));
      if (res.status === 200 && res.data?.access_token) {
        await engine.setSession(res.data, cfg.id); S.viaBingr = false; invalidate(); engine.start(); void engine.tick(); close(); toast(t("linkedToast")); renderTab(); return;
      }
      if (res.status === 429) wait += 5000; else if ([404, 409, 410, 418].includes(res.status)) { note.textContent = t("codeExpired"); return; }
    }
    if (box.isConnected) note.textContent = t("codeExpired");
  }
  function openTrakt() {
    openSheet(t("traktSheetTitle"), (box, close) => {
      box.append(sheetHead(t("traktSheetTitle"), close), h("p", null, t("traktIntro")));
      const err = h("p", {class: "err", role: "alert"});
      if (engine.linked()) {
        box.append(h("p", null, t("traktLinkedText") + (S.viaBingr ? " (" + t("viaBingr") + ")" : "")));
        if (engine.status().needsRelink) box.append(h("p", {class: "err"}, t("relink")));
        const canLink = Boolean(C.traktClientId || (S.traktCfg?.id && S.traktCfg.secret));
        if (engine.status().needsRelink && canLink) box.append(h("button", {type: "button", class: "btn", onclick: () => linkAction(box, close, err)}, t("linkTrakt")));
        box.append(h("button", {type: "button", class: "btn ghost", onclick: async () => { await engine.unlink(); engine.stop(); S.viaBingr = false; invalidate(); close(); toast(t("unlinkedToast")); renderTab(); }}, t("unlink")));
      } else if (C.traktClientId || (S.traktCfg?.id && S.traktCfg.secret)) {
        box.append(h("button", {type: "button", class: "btn", onclick: () => linkAction(box, close, err)}, t("linkTrakt")), err);
      } else {
        box.append(h("div", {class: "note"}, h("strong", null, t("traktUnavailable")), h("span", {class: "small"}, t("traktAdmin"))));
        if (!bingr.session) box.append(h("button", {type: "button", class: "btn ghost", onclick: () => { close(); openAccount(); }}, t("login")));
      }
    });
  }
  async function linkAction(box, close, err) {
    try { if (C.traktClientId) await startOAuth(); else await startDevice(box, close); } catch { err.textContent = t("oauthFailed"); }
  }

  // ---------- details van een titel ----------
  const bingrURL = item => "https://bingr.online/titel/?" + new URLSearchParams({type: item.kind === "movie" ? "movie" : "tv", q: item.title, ...(item.year ? {y: item.year} : {}), ...(Number(item.ids?.tmdb) > 0 ? {id: item.ids.tmdb} : {})});
  const demoNote = () => { if (!S.demoToasted) { S.demoToasted = true; toast(t("demoAction")); } };
  function openDetail(item) {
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
        if (d.genres?.length) body.append(h("div", {class: "tags"}, d.genres.slice(0, 6).map(g => h("span", null, g.replaceAll("-", " ")))));
        const actions = h("div", {class: "actions"});
        const wl = h("button", {type: "button", class: "btn ghost sm", "aria-pressed": String(data.inWatchlist(d))});
        const wlLabel = () => { wl.textContent = data.inWatchlist(d) ? "✓ " + t("inWatchlist") : "+ " + t("addWatchlist"); wl.setAttribute("aria-pressed", String(data.inWatchlist(d))); };
        wl.onclick = () => { if (d.demo || data.mode() === "demo") demoNote(); data.toggleWatchlist(d); invalidate(); wlLabel(); };
        wlLabel(); actions.append(wl);
        if (d.kind === "movie") {
          const seen = h("button", {type: "button", class: "btn ghost sm"});
          const sl = () => { seen.textContent = data.movieSeen(d) ? "✓ " + t("seen") : t("markSeen"); };
          seen.onclick = () => { if (d.demo || data.mode() === "demo") demoNote(); data.toggleMovieSeen(d); invalidate(); sl(); };
          sl(); actions.append(seen);
        }
        actions.append(ext(bingrURL(d), {class: "btn sm"}, t("openInBingr")));
        body.append(actions);
        const rate = h("div", {class: "stars", role: "group", "aria-label": t("ratingOf")});
        const drawRate = () => { const v = Math.round(data.ratingOf(d) / 2); rate.replaceChildren(...[1, 2, 3, 4, 5].map(n => h("button", {type: "button", "aria-pressed": String(n <= v), "aria-label": n + " / 5", onclick: () => { if (d.demo || data.mode() === "demo") demoNote(); data.setRating(d, n === v ? 0 : n * 2); invalidate(); drawRate(); }}, icon("star", 26, 1.6, n <= v ? "currentColor" : "none")))); };
        drawRate(); body.append(h("div", null, h("p", {class: "small"}, t("ratingOf")), rate));
        if (data.mode() !== "public") {
          const sel = h("select", {"aria-label": t("addToList")}, h("option", {value: ""}, t("addToList")));
          data.lists().then(ls => { if (!wasBack()) return; for (const l of ls) sel.append(h("option", {value: l.id}, l.name)); sel._lists = ls; }).catch(() => {});
          sel.onchange = () => { const l = (sel._lists || []).find(x => String(x.id) === sel.value); if (l) { if (d.demo) demoNote(); data.addToList(l, d); toast(t("addedToList")); } sel.value = ""; };
          body.append(sel);
        }
      })();
    });
  }
  const progressFill = pct => { const i = h("i"); i.style.width = Math.max(0, Math.min(100, pct)) + "%"; return i; };

  function checkButton(en, after) {
    const b = h("button", {type: "button", class: "check", "aria-pressed": String(data.isSeen(en)), "aria-label": t("markSeen") + ": " + en.show.title + " " + epText(en.season, en.number)}, icon("check", 18, 3));
    b.onclick = ev => {
      ev.stopPropagation();
      if (en.at && Date.parse(en.at) > Date.now()) { toast(t("notAired")); return; }
      if (en.show.demo || data.mode() === "demo") demoNote();
      const on = data.toggleSeen(en); invalidate();
      b.setAttribute("aria-pressed", String(on)); after(on);
    };
    return b;
  }

  // ---------- gedeelde onderdelen voor schermen ----------
  function head({title, eyebrow, tools}) {
    return h("header", {class: "head"}, eyebrow ? h("div", {class: "eyebrow"}, eyebrow) : null, h("h1", null, title), h("div", {class: "head-r"}, tools, profileButton()));
  }
  const skel = (hgt, n = 1) => Array.from({length: n}, () => { const s = h("div", {class: "skel"}); s.style.height = hgt + "px"; return s; });
  function errorBox(e, retry) {
    return h("div", {class: "note"}, h("span", null, e?.relink ? t("relink") : t("loadFailed")), h("button", {type: "button", class: "btn sm", onclick: retry}, t("retry")));
  }
  function demoBanner() {
    if (data.mode() !== "demo") return null;
    return h("div", {class: "note"}, h("strong", null, t("demoTitle")), h("span", null, t("demoText")), h("button", {type: "button", class: "btn sm", onclick: openTrakt}, t("linkTrakt")));
  }
  function pcard(item, {sub, pct, badge} = {}) {
    const art = poster(item);
    if (badge) art.append(h("span", {class: "badge"}, icon("check", 13, 3.4)));
    const c = h("button", {type: "button", class: "pcard", "aria-label": item.title + (sub ? ", " + sub : ""), onclick: () => openDetail(item)}, art);
    if (pct != null) c.append(h("div", {class: "bar"}, progressFill(pct)));
    if (sub) c.append(h("div", {class: "meta"}, sub));
    return c;
  }
  function rowCard(item, {title, sub, time, end, endClass = "", extra, onopen}) {
    const row = h("div", {class: "row"}, poster(item),
      h("button", {type: "button", class: "row-main", onclick: onopen || (() => openDetail(item))}, h("div", {class: "row-title"}, title || item.title), sub ? h("div", {class: "row-sub"}, sub) : null, time ? h("div", {class: "row-time"}, time) : null, extra));
    if (end) row.append(end.nodeType ? end : h("div", {class: "row-end " + endClass}, end));
    return row;
  }
  const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const today = () => L.ymd(new Date());
  async function dayEntries(from, days) {   // lokale dagen: iets ruimer ophalen vanwege tijdzones
    const rows = await cached("cal" + L.ymd(from) + days, 60000, () => data.calendar(L.addDays(from, -1), days + 2));
    const lo = L.ymd(from), hi = L.ymd(L.addDays(from, days - 1));
    return rows.filter(e => { const k = L.ymd(new Date(e.at)); return k >= lo && k <= hi; });
  }

  // ---------- scherm: Vandaag ----------
  function pageToday(root, rev) {
    const live = () => rev === S.rev;
    root.append(head({eyebrow: cap(fmt(new Date(), {weekday: "long", day: "numeric", month: "long"})), title: t("today")}));
    const body = h("div", {class: "stack"}, ...skel(220), ...skel(210));
    root.append(body);
    Promise.all([cached("cont", 60000, () => data.continueList()), dayEntries(startOfToday(), 1)]).then(([cont, todays]) => {
      if (!live()) return;
      body.replaceChildren();
      const bingrLink = en => bingrURL(en.show);
      if (cont.length) {
        const c = cont[0];
        const left = c.playback && c.minutes ? t("minLeft", c.minutes) : t("epsSeen", c.completed, c.aired);
        const open = () => openDetail(c.show);
        const link = bingrLink(c);
        body.append(h("section", {class: "hero"},
          h("div", {class: "cap cap-m"}, t("continueWatching")),
          h("div", {class: "hero-main"}, h("button", {type: "button", class: "hero-art", onclick: open, "aria-label": c.show.title}, poster(c.show)),
            h("div", {class: "hero-txt"}, h("div", {class: "cap cap-d", "aria-hidden": "true"}, t("continueWatching")),
              h("button", {type: "button", class: "hero-title", onclick: open}, c.show.title),
              h("div", {class: "hero-sub"}, t("season") + " " + c.season + " · " + t("episode") + " " + c.number, h("span", {class: "sub-d"}, " · " + left)),
              h("div", {class: "bar"}, progressFill(c.pct)), h("div", {class: "hero-left"}, left),
              ext(link, {class: "btn btn-d"}, t("continueInBingr")))),
          ext(link, {class: "btn btn-m"}, t("continueInBingr"))));
      } else body.append(h("div", {class: "empty"}, t("nothingContinue")));
      const sec = h("section", {class: "shelf"}, h("div", {class: "sec-head"}, h("h2", null, t("todayOut")), h("a", {href: "#agenda"}, t("agenda"))));
      if (todays.length) sec.append(h("div", {class: "shelf-row"}, todays.map(en => pcard(en.show, {sub: epText(en.season, en.number), badge: data.isSeen(en)}))));
      else sec.append(h("div", {class: "empty"}, t("nothingToday")));
      body.append(sec);
      if (cont.length > 1) body.append(h("section", {class: "shelf"}, h("div", {class: "sec-head"}, h("h2", null, t("alsoContinue"))),
        h("div", {class: "shelf-row"}, cont.slice(1).map(c => pcard(c.show, {sub: epText(c.season, c.number), pct: c.pct})))));
      body.append(demoBanner());
    }).catch(e => { if (live()) body.replaceChildren(errorBox(e, renderTab)); });
  }

  // ---------- scherm: Agenda ----------
  function pageAgenda(root, rev) {
    const live = () => rev === S.rev;
    const tools = [
      h("button", {type: "button", class: "tool-btn", "aria-label": t("prevWeek"), onclick: () => shiftWeek(-1)}, icon("left", 18, 2.6)),
      h("button", {type: "button", class: "tool-btn", "aria-label": t("nextWeek"), onclick: () => shiftWeek(1)}, icon("right", 18, 2.6))
    ];
    root.append(head({title: t("agenda"), tools}));
    const strip = h("div", {class: "strip", role: "group", "aria-label": t("agenda")});
    const list = h("div", {class: "stack"}, ...skel(110, 2));
    root.append(strip, list);
    let entries = [];
    function shiftWeek(n) { S.weekStart = L.addDays(S.weekStart, 7 * n); const inWeek = L.weekDays(S.weekStart).map(L.ymd); S.selDay = inWeek.includes(today()) ? today() : inWeek[0]; load(); }
    function drawStrip(groups) {
      strip.replaceChildren(...L.weekDays(S.weekStart).map(d => {
        const k = L.ymd(d);
        return h("button", {type: "button", class: "day" + (groups.has(k) ? " has" : "") + (k === today() ? " now" : ""), "aria-pressed": String(k === S.selDay), "aria-label": dayLong(d),
          onclick: () => { S.selDay = k; draw(); list.querySelector('[data-day="' + k + '"]')?.scrollIntoView({behavior: "smooth", block: "start"}); }}, h("small", null, dayShort(d)), h("b", null, d.getDate()));
      }));
    }
    function draw() {
      const groups = L.groupByDay(entries);
      drawStrip(groups);
      list.replaceChildren();
      const days = L.weekDays(S.weekStart).map(L.ymd).filter(k => groups.has(k) || k === S.selDay);
      if (!entries.length) list.append(h("div", {class: "empty"}, t("weekEmpty")));
      for (const k of days) {
        const d = L.parseYmd(k), items = groups.get(k) || [];
        list.append(h("div", {class: "dayhead", "data-day": k}, dayLong(d)));
        if (!items.length) { list.append(h("div", {class: "empty"}, t("noEpisodes"))); continue; }
        list.append(h("div", {class: "rows"}, items.map(en => rowCard(en.show, {sub: epText(en.season, en.number) + (en.title ? " · " + en.title : ""),
          time: timeOf(en.at) + (en.show.network ? " · " + en.show.network : en.show.country ? " · " + en.show.country.toUpperCase() : ""), end: checkButton(en, () => {})}))));
      }
      list.append(demoBanner());
    }
    function load() {
      drawStrip(new Map()); list.replaceChildren(...skel(110, 2));
      dayEntries(S.weekStart, 7).then(r => { if (!live()) return; entries = r; draw(); }).catch(e => { if (live()) list.replaceChildren(errorBox(e, load)); });
    }
    load();
  }

  // ---------- scherm: Ontdekken ----------
  function pageDiscover(root, rev) {
    const live = () => rev === S.rev;
    root.append(head({title: t("discover")}));
    const input = h("input", {type: "search", placeholder: t("searchPh"), "aria-label": t("search"), value: S.discQuery, autocomplete: "off", enterkeyhint: "search"});
    const search = h("form", {class: "search", role: "search", onsubmit: e => e.preventDefault()}, icon("search", 18, 2.2), input);
    const segs = [["trending", "trending"], ["popular", "popular"], ["movies", "movies"], ["anticipated", "anticipated"]];
    const chips = h("div", {class: "chips", role: "group"});
    const results = h("div", {class: "stack"});
    root.append(search, chips, results);
    const drawChips = () => chips.replaceChildren(...segs.map(([id, key]) => h("button", {type: "button", class: "chip", "aria-pressed": String(!S.discQuery && S.discSeg === id), onclick: () => { S.discSeg = id; S.discQuery = ""; input.value = ""; drawChips(); load(); }}, t(key))));
    let timer, seq = 0;
    input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { S.discQuery = input.value.trim(); drawChips(); load(); }, 350); });
    function load() {
      const my = ++seq; results.replaceChildren(h("div", {class: "grid"}, ...skel(0, 0)), ...skel(180, 2));
      const q = S.discQuery, seg = S.discSeg;
      cached("disc" + seg + q, 300000, () => data.discover(seg, q)).then(items => {
        if (!live() || my !== seq) return;
        results.replaceChildren();
        if (q) results.append(h("div", {class: "sec-head"}, h("h2", null, t("results"))));
        if (!items.length) results.append(h("div", {class: "empty"}, t("noResults")));
        else results.append(h("div", {class: "grid"}, items.map(i => pcard(i, {sub: i.year ? String(i.year) : ""}))));
        results.append(demoBanner());
      }).catch(e => { if (live() && my === seq) results.replaceChildren(errorBox(e, load)); });
    }
    drawChips(); load();
  }

  // ---------- scherm: Lijsten ----------
  function pageLists(root, rev) {
    const live = () => rev === S.rev;
    root.append(head({title: t("lists")}));
    const segs = [["watchlist", "watchlist"], ["history", "history"], ["ratings", "ratings"], ["stats", "stats"], ["lists", "myLists"]];
    const chips = h("div", {class: "chips", role: "group"}), out = h("div", {class: "stack"});
    root.append(chips, out);
    const drawChips = () => chips.replaceChildren(...segs.map(([id, key]) => h("button", {type: "button", class: "chip", "aria-pressed": String(S.listSeg === id), onclick: () => { S.listSeg = id; S.listOpen = null; drawChips(); load(); }}, t(key))));
    const fail = e => { if (live()) out.replaceChildren(errorBox(e, load)); };
    const dateText = iso => fmt(new Date(iso), {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
    async function viewWatchlist() {
      const [cont, wl] = await Promise.all([cached("cont", 60000, () => data.continueList()), cached("wl", 30000, () => data.watchlist())]);
      if (!live()) return;
      out.replaceChildren();
      if (cont.length) out.append(h("div", {class: "dayhead"}, t("inProgress")), h("div", {class: "rows"}, cont.map(c => rowCard(c.show, {sub: epText(c.season, c.number) + (c.title ? " · " + c.title : ""), extra: h("div", {class: "bar"}, progressFill(c.pct)), end: Math.round(c.pct) + "%"}))));
      out.append(h("div", {class: "dayhead"}, t("watchlist")));
      if (!wl.length) out.append(h("div", {class: "empty"}, t("emptyWatchlist")));
      else {
        const rows = wl.map(item => {
          const bar = h("div", {class: "bar"}, progressFill(0)); bar.hidden = true;
          if (item.kind === "show") data.showProgress(item).then(p => { if (p && p.pct > 0 && bar.isConnected) { bar.hidden = false; bar.replaceChildren(progressFill(p.pct)); } }).catch(() => {});
          return rowCard(item, {sub: (item.kind === "movie" ? t("movie") : t("show")) + (item.year ? " · " + item.year : ""), extra: bar, end: icon("right", 16, 2.4)});
        });
        out.append(h("div", {class: "rows"}, rows));
      }
      out.append(demoBanner());
    }
    async function viewHistory() {
      const rows = await cached("hist", 30000, () => data.history()); if (!live()) return;
      out.replaceChildren(rows.length ? h("div", {class: "rows"}, rows.map(r => rowCard(r.item, {sub: r.season ? epText(r.season, r.number) + (r.title ? " · " + r.title : "") : t("movie"), time: dateText(r.watchedAt)}))) : h("div", {class: "empty"}, t("emptyHistory")), demoBanner());
    }
    async function viewRatings() {
      const rows = await cached("rat", 30000, () => data.ratings()); if (!live()) return;
      out.replaceChildren(rows.length ? h("div", {class: "rows"}, rows.map(r => rowCard(r.item, {sub: (r.item.kind === "movie" ? t("movie") : t("show")) + (r.item.year ? " · " + r.item.year : ""), end: "★ " + r.rating, endClass: "star"}))) : h("div", {class: "empty"}, t("emptyRatings")), demoBanner());
    }
    async function viewStats() {
      const s = await cached("stats", 60000, () => data.stats()); if (!live()) return;
      if (!s) { out.replaceChildren(h("div", {class: "empty"}, t("demoText")), demoBanner()); return; }
      const minutes = (s.movies?.minutes || 0) + (s.episodes?.minutes || 0);
      const num = n => new Intl.NumberFormat(locale()).format(n || 0);
      const tile = (v, l, cls = "") => h("div", {class: "stat " + cls}, h("b", null, v), h("span", null, l));
      out.replaceChildren(h("div", {class: "stats"}, tile(L.duration(minutes, units()), t("statsHours"), "wide"), tile(num(s.movies?.watched), t("statsMovies")), tile(num(s.shows?.watched), t("statsShows")),
        tile(num(s.episodes?.watched), t("statsEpisodes")), tile(num(s.ratings?.total), t("statsRatings")), tile(num(s.network?.friends), t("statsFriends"))), demoBanner());
    }
    async function viewLists() {
      if (S.listOpen) {
        const open = S.listOpen, items = await data.listItems(open.id); if (!live()) return;
        out.replaceChildren(h("div", {class: "sec-head"}, h("button", {type: "button", class: "chip", onclick: () => { S.listOpen = null; load(); }}, "‹ " + t("back")), h("h2", null, open.name)),
          items.length ? h("div", {class: "grid"}, items.map(i => pcard(i, {sub: i.year ? String(i.year) : ""}))) : h("div", {class: "empty"}, t("emptyWatchlist")));
        return;
      }
      const ls = await cached("lists", 30000, () => data.lists()); if (!live()) return;
      const name = h("input", {type: "text", placeholder: t("listName"), "aria-label": t("listName"), maxlength: "100"});
      const form = h("form", {class: "inline-form", onsubmit: async e => { e.preventDefault(); const n = name.value.trim(); if (!n) return; if (data.mode() === "demo") demoNote(); try { await data.createList(n); invalidate(); load(); } catch { toast(t("loadFailed")); } }}, name, h("button", {type: "submit", class: "btn sm"}, t("create")));
      out.replaceChildren(data.mode() === "public" ? h("div", {class: "empty"}, t("demoText")) : form,
        ls.length ? h("div", {class: "rows"}, ls.map(l => h("button", {type: "button", class: "row", onclick: () => { S.listOpen = l; load(); }}, h("div", {class: "row-main"}, h("div", {class: "row-title"}, l.name), h("div", {class: "row-sub"}, t("items", l.count))), icon("right", 16, 2.4)))) : h("div", {class: "empty"}, t("emptyLists")), demoBanner());
    }
    function load() {
      out.replaceChildren(...skel(110, 3));
      ({watchlist: viewWatchlist, history: viewHistory, ratings: viewRatings, stats: viewStats, lists: viewLists}[S.listSeg] || viewWatchlist)().catch(fail);
    }
    drawChips(); load();
  }

  // ---------- scherm: Instellingen ----------
  function pageSettings(root) {
    root.append(head({title: t("settings")}));
    const bingrRow = h("button", {type: "button", class: "set-row", onclick: openAccount}, h("span", null, t("account")), h("span", null, bingr.session ? t("connected") : t("notConnected")));
    const traktRow = h("button", {type: "button", class: "set-row", onclick: openTrakt}, h("span", null, t("trakt")), h("span", {"data-trakt-value": ""}, traktValue()));
    const syncRow = h("button", {type: "button", class: "set-row", onclick: async () => {
      if (!engine.linked()) { openTrakt(); return; }
      try { await engine.flush(); await engine.pull(true); invalidate(); toast(engine.status().lastError || t("syncDone")); renderTab(); } catch { toast(t("syncFailed")); }
    }}, h("span", null, t("sync")), h("span", {"data-sync-value": ""}, syncValue()));
    const langRow = h("button", {type: "button", class: "set-row", onclick: () => {
      langPref = {auto: "nl", nl: "en", en: "auto"}[langPref] || "auto"; store.set("track.lang", langPref); applyLang(); renderChrome(); renderTab();
    }}, h("span", null, t("language")), h("span", null, langPref === "auto" ? t("auto") : langPref.toUpperCase()));
    root.append(h("div", {class: "group"}, bingrRow, traktRow, syncRow, langRow));
    root.append(h("div", {class: "set-label"}, t("discoverSection")));
    root.append(ext("https://lrvdlinden.app", {class: "moreapps"}, h("div", {class: "logo"}, "LR", h("i")),
      h("div", {class: "txt"}, h("b", null, t("moreApps")), h("span", null, t("moreAppsSub"))), h("div", {class: "go"}, t("view"))));
    root.append(h("div", {class: "group"}, ext("https://support.bingr.online/", {class: "set-row"}, h("span", null, t("support")), h("span", null, "›")),
      h("div", {class: "set-row"}, h("span", null, t("version")), h("span", null, (C.version || "1.0.0") + " (" + (C.build || "1") + ")"))));
    if (data.mode() === "demo") root.append(demoBanner());
  }

  // ---------- chrome: zijbalk, onderbalk, routing ----------
  function renderChrome() {
    const side = document.getElementById("side"), bar = document.getElementById("tabbar");
    side.replaceChildren(h("div", {class: "brand"}, h("span", null, "Bingr"), " Track"), ...NAV.map(([id, key]) => h("a", {href: "#" + id, "data-tab": id}, t(key))));
    side.setAttribute("aria-label", t("nav")); bar.setAttribute("aria-label", t("nav"));
    bar.replaceChildren(...NAV.map(([id, key, ic]) => h("a", {href: "#" + id, "data-tab": id}, icon(ic, 24, 2), h("span", null, t(key)))));
    markNav();
  }
  function markNav() { document.querySelectorAll("[data-tab]").forEach(a => a.getAttribute("data-tab") === S.tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")); }
  const PAGES = {vandaag: pageToday, agenda: pageAgenda, ontdekken: pageDiscover, lijsten: pageLists, instellingen: pageSettings};
  const TITLES = {vandaag: "today", agenda: "agenda", ontdekken: "discover", lijsten: "lists", instellingen: "settings"};
  function renderTab() {
    const rev = ++S.rev, main = document.getElementById("main");
    const root = h("div", {class: "page page-" + S.tab});
    main.replaceChildren(root);
    PAGES[S.tab](root, rev);
    document.title = t(TITLES[S.tab]) + " · Bingr Track";
    markNav();
  }
  function route(force) {
    const id = (location.hash || "#vandaag").slice(1).split("?")[0];
    const tab = TABS.includes(id) ? id : "vandaag";
    if (!force && tab === S.tab && S.routed) return;
    const changed = tab !== S.tab || !S.routed;
    S.tab = tab; S.routed = true;
    renderTab(); window.scrollTo(0, 0);
    if (changed) toShell("tab", {id: tab});
  }
  window.addEventListener("hashchange", () => route());
  window.addEventListener("online", () => { invalidate(); if (engine.linked()) void engine.tick(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && engine.linked()) void engine.tick(); });
  // API voor de schil (zie docs/SHELL.md)
  window.BingrTrack = {
    setTab(id) { if (TABS.includes(id)) location.hash = "#" + id; },
    setInsets(o = {}) { const r = document.documentElement.style; if (o.top != null) r.setProperty("--safe-top", o.top + "px"); if (o.bottom != null) r.setProperty("--safe-bottom", o.bottom + "px"); if (o.tabbar != null) r.setProperty("--shell-tabbar-h", o.tabbar + "px"); },
    oauth: window.bingrTrackOAuth,
    get tab() { return S.tab; }
  };

  // ---------- starten ----------
  async function boot() {
    applyLang();
    if (hasBridge()) {   // de schil kent de Bingr-configuratie, het Trakt-client-ID en Face ID
      try {
        const c = await native("config");
        if (/^https:\/\/[a-z0-9.-]+$/i.test(c?.url || "") && c.key) { C.supabaseUrl = c.url; C.supabaseKey = c.key; }
        if (c?.trakt) C.traktClientId = String(c.trakt);
        faceID.available = Boolean(c?.faceID); faceID.enabled = Boolean(c?.faceIDEnabled);
        bingr = makeBingr();
      } catch { /* zonder schil-configuratie: standaardwaarden */ }
    }
    renderChrome();
    S.tab = TABS.includes((location.hash || "").slice(1)) ? location.hash.slice(1) : "vandaag";
    if (!bingr.session && faceID.enabled && hasBridge()) { try { const tok = await native("readFaceID"); if (tok) await bingr.restore(tok); } catch { /* geen Face ID */ } }
    await loadProfiles();
    let start = null;
    if (S.profiles) {
      const saved = store.get("track.bingr.profile");
      const p = S.profiles.find(x => x.id === saved);
      if (p && isUnlocked(p.id)) start = p;
      else if (p) { try { const lock = await bingr.profileLock(p.id); if (!lock.pinHash && !lock.pin) start = p; } catch { start = p; } }
    }
    await activateProfile(start);
    const returned = location.search.includes("state=") ? await completeOAuth(location.href) : false;
    if (returned) history.replaceState(null, "", location.pathname + (shell ? "?shell=" + shell : "") + (shell ? "" : "#instellingen"));
    route(true);
    if (S.profiles && !start && store.get("track.bingr.profile")) void openPicker();
    else if (shell && !bingr.session) showLoginGate();
    reportState();
  }
  boot();
})();
