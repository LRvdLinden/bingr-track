// Cookiemelding (AVG/ePrivacy). Noodzakelijke opslag (inloggen, taal, deze keuze) staat altijd aan.
// Track laadt geen externe lettertypen of scripts; de keuze wordt 12 maanden onthouden. Opmaak: consent.css (CSP: geen inline stijlen).
(function () {
  var KEY = "bingr_consent", MAX = 365 * 24 * 3600;
  function read() {
    try { var v = localStorage.getItem(KEY); if (v) return JSON.parse(v); } catch (e) {}
    var m = document.cookie.match(/(?:^|; )bingr_consent=([^;]+)/);
    if (m) { try { return JSON.parse(decodeURIComponent(m[1])); } catch (e) {} }
    return null;
  }
  function save(choice) {
    var v = { choice: choice, at: new Date().toISOString(), v: 1 };
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {}
    document.cookie = KEY + "=" + encodeURIComponent(JSON.stringify(v)) + "; Max-Age=" + MAX + "; Path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    return v;
  }
  // taal zoals assets/js/site.js: ?lang= gaat voor, dan de bewaarde keuze, dan de browsertaal
  var nl = (function () { try { return new URLSearchParams(location.search).get("lang") || localStorage.getItem("bingr.lang"); } catch (e) { return null; } })();
  nl = (nl || navigator.language || "nl").toLowerCase().indexOf("nl") === 0;
  var T = nl
    ? { t: "Cookies en privacy", p: "BingrTrack gebruikt alleen opslag die nodig is: om je ingelogd te houden en je taal en deze keuze te onthouden. Geen advertenties, geen tracking.", a: "Accepteren", r: "Alleen noodzakelijk", m: "Meer in de privacyverklaring" }
    : { t: "Cookies and privacy", p: "BingrTrack only uses storage that's needed: to keep you signed in and remember your language and this choice. No ads, no tracking.", a: "Accept", r: "Necessary only", m: "More in the privacy policy" };
  var base = (document.currentScript && document.currentScript.dataset.base) || "";
  function banner() {
    if (document.getElementById("bingr-consent")) return;
    // niet-modaal venster: naam via de kop, focus erheen bij tonen en terug naar waar die was bij sluiten
    var prev = document.activeElement;
    var d = document.createElement("div"); d.id = "bingr-consent"; d.setAttribute("role", "dialog");
    d.setAttribute("aria-labelledby", "bingr-consent-t"); d.setAttribute("aria-describedby", "bingr-consent-p"); d.tabIndex = -1;
    d.innerHTML = '<div class="t" id="bingr-consent-t">' + T.t + '</div><p id="bingr-consent-p">' + T.p + ' <a href="' + base + 'privacy.html#cookies">' + T.m + '</a></p><div class="b"><button type="button" class="y">' + T.a + '</button><button type="button" class="n">' + T.r + "</button></div>";
    function close(choice) {
      save(choice);
      var hadFocus = d.contains(document.activeElement);
      d.remove(); showBubble(true);
      if (hadFocus) {
        var back = prev && prev !== document.body && document.contains(prev) ? prev : document.getElementById("bingr-cookie-btn");
        if (back && back.focus) try { back.focus({ preventScroll: true }); } catch (e) { back.focus(); }
      }
    }
    d.querySelector(".y").onclick = function () { close("all"); };
    d.querySelector(".n").onclick = function () { close("necessary"); };
    (document.body || document.documentElement).appendChild(d);
    try { d.focus({ preventScroll: true }); } catch (e) { d.focus(); }
  }
  // cookie-bolletje links onderin (zodra er een keuze is): tik = melding opnieuw
  function bubble() {
    if (document.getElementById("bingr-cookie-btn")) return;
    var b = document.createElement("button"); b.id = "bingr-cookie-btn"; b.type = "button";
    b.title = nl ? "Cookie-instellingen" : "Cookie settings"; b.setAttribute("aria-label", b.title);
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.3A9 9 0 1 1 11.7 3a3 3 0 0 0 3.8 3.8 3 3 0 0 0 3.7 3.7 3 3 0 0 0 1.8 1.8z"/><circle cx="8.5" cy="10.5" r="1" fill="currentColor"/><circle cx="12" cy="15.5" r="1" fill="currentColor"/><circle cx="16" cy="14" r="1" fill="currentColor"/><circle cx="8" cy="15" r=".6" fill="currentColor"/></svg>';
    b.onclick = function () { window.BingrConsent.open(); };
    (document.body || document.documentElement).appendChild(b);
  }
  function showBubble(on) { var b = document.getElementById("bingr-cookie-btn"); if (on) bubble(); else if (b) b.remove(); }
  window.BingrConsent = { open: function () { var x = document.getElementById("bingr-consent"); if (x) x.remove(); showBubble(false); banner(); }, get: read };
  var c = read();
  function start() { if (c) bubble(); else banner(); }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
