# Schil-contract: web ↔ iOS/Android

De webapp (`web/`, live op https://track.bingr.online/) is de app. De iOS- en Android-apps zijn native schillen die hem laden en
alleen de tabbalk, het inloggen via de browser en een paar systeemacties erbij doen.

## Laden

`https://track.bingr.online/?shell=ios` resp. `?shell=android`. De parameter zet `html[data-shell]`; daarmee verbergt de web zijn eigen
onderbalk en zijbalk (ook op iPad ≥ 900 px) en laat onderaan ruimte vrij: CSS-variabele `--shell-tabbar-h` (standaard **110px** iOS,
**96px** Android). De schil tekent de tabbalk zelf (vijf tabs: Vandaag, Agenda, Ontdekken, Lijsten, Instellingen; geen Profiel).

Optionele parameter `&nativemenu=1`: de web toont zijn eigen profielmenu dan **niet**; de schil toont het (zie Profielwissel). Zonder
deze parameter tekent de web het menu zelf en meldt de klik alleen.

Instellen vanuit de schil, na het laden (JavaScript): `BingrTrack.setInsets({top, bottom, tabbar})` in CSS-pixels. `top` is de
bovenste veilige zone (status bar; web gebruikt `max(20px, top + 5px)` boven de kop), `bottom` de onderste, `tabbar` de hoogte van de
native tabbalk (zet `--shell-tabbar-h`). Op iOS werkt `env(safe-area-inset-*)` al vanzelf; op Android (edge-to-edge) geeft de schil de waarden door.

## Routes (tabs)

Hash-routes: `#vandaag`, `#agenda`, `#ontdekken`, `#lijsten`, `#instellingen`.

- Schil → web: zet `location.hash` (of roep `BingrTrack.setTab("agenda")` aan). De web rendert dan die tab.
- Web → schil: bij elke tabwissel (ook bij de eerste weergave en bij wisselen met de web-eigen navigatie) meldt de web de actieve tab:
  - iOS: `window.webkit.messageHandlers.bingr.postMessage({type:"tab", id:"agenda"})`
  - Android: `window.BingrAndroid.onTab("agenda")`
  Alleen als het kanaal bestaat; anders gebeurt er niets.

## Profielwissel

Rechtsboven in elke kop staat de knop `aria-label="Profielmenu"` (34 px hoog, 30 px avatarcirkel met initiaal + chevron).

- Klik meldt `{type:"profileMenu"}` (iOS) resp. `BingrAndroid.onProfileMenu()`.
- De web toont daarna zijn eigen menu (Andere profielen, Profiel wisselen, Profielen beheren, Instellingen, Account, Support,
  Uitloggen), tenzij `nativemenu=1` is gezet.
- De Bingr-sessie en het gekozen profiel staan in `localStorage` van de webview (blijft staan tussen starts). Bewaar de webview-opslag dus
  persistent (iOS: standaard `WKWebsiteDataStore`; Android: DOM-storage aan).

## Externe links

Links naar andere sites (Bingr, Support, lrvdlinden.app, trakt.tv/activate) hebben `target="_blank"`. Daarnaast meldt de web ze vóór het
openen: iOS `{type:"open", url}`, Android `BingrAndroid.onOpen(url)`. Opent de schil de URL (in de systeembrowser), dan blijft de webview
staan; reageert de schil niet, dan opent de link gewoon als nieuw venster. Beperk de webview tot `https://track.bingr.online`,
`https://api.trakt.tv`, `https://*.supabase.co` en `https://image.tmdb.org`.

## Trakt koppelen (OAuth met PKCE)

- Browser (zonder schil): redirect-URI `https://track.bingr.online/`; de web leidt zelf door naar trakt.tv en verwerkt `?code=&state=` bij terugkeer.
- Schil: redirect-URI `bingrtrack://oauth/trakt`. De web meldt `{type:"oauth", url, redirect}` (iOS) resp. `BingrAndroid.onOAuth(url)`.
  De schil opent `url` in een browsersessie (iOS: `ASWebAuthenticationSession` met callback-scheme `bingrtrack`; Android: Custom Tab),
  vangt de redirect `bingrtrack://oauth/trakt?code=…&state=…` op en roept in de webview aan:
  `window.bingrTrackOAuth("bingrtrack://oauth/trakt?code=…&state=…")` (geeft een Promise<boolean>). De web controleert `state`, wisselt de
  code met de PKCE-verifier in en toont Instellingen.
- Geen kanaal van de schil? Dan navigeert de web zelf naar trakt.tv (dan moet de schil de redirect-scheme anders afhandelen).
- Beide redirect-URI's moeten bij de Trakt-app staan. Het client-ID komt uit `config.js` (`TRACK_TRAKT_CLIENT_ID`, publiek).
  Zonder client-ID gebruikt de app voorbeeldgegevens en toont een koppelinstructie; met een Bingr-login koppelt hij via een apparaatcode.

## Wat de schil níét hoeft te doen

Geen eigen netwerk, geen eigen tokenopslag, geen configuratie: de web praat zelf met Supabase (Bingr) en api.trakt.tv.
