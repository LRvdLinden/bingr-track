# Schil-contract: web ↔ iOS/Android

De webapp (`web/`, live op https://track.bingr.online/) is de app. De iOS- en Android-apps zijn native schillen die hem laden (iOS: uit de
bundel, Android: de WebView laadt https://track.bingr.online/) en de tabbalk, het profielknopje en Instellingen native tekenen.
Dit document beschrijft wat de web doet en verwacht; de schil-kant staat in README.md (iOS-schil, Android-schil).

## Laden en indeling

`?shell=ios` resp. `?shell=android` zet `html[data-shell]`. In die modus:

- verbergt de web zijn eigen onderbalk en zijbalk (ook op iPad ≥ 900 px) en laat onderaan ruimte vrij: `--shell-tabbar-h` (standaard **110px** iOS,
  **96px** Android; de schil mag hem zetten);
- tekent de schil de profielknop (30 px avatar + chevron, 34 px hoog, `aria-label` "Profielmenu") over de kop heen. De web houdt die plek vrij
  (`--shell-profile-w`, standaard 64px) en toont zijn eigen knop dan onzichtbaar. Buiten de schil is de knop gewoon zichtbaar en opent de web
  het profielmenu (andere profielen, Profiel wisselen, Profielen beheren, Instellingen, Account, Support, Uitloggen);
- bovenste veilige zone: `max(20px, env(safe-area-inset-top) + 5px)` boven de kop. Zet de schil andere waarden, dan kan dat met
  `BingrTrack.setInsets({top, bottom, tabbar})` (CSS-pixels; `top`/`bottom` zetten `--safe-top`/`--safe-bottom`, `tabbar` zet `--shell-tabbar-h`).

## Routes (tabs)

Hash-routes: `#vandaag`, `#agenda`, `#ontdekken`, `#lijsten`, `#instellingen` (de schil tekent Instellingen zelf; de web heeft de pagina
alleen voor gebruik in de browser).

- Aanvulling (build 9): een route mag een subroute hebben (`#vandaag/kalender`, `#ontdekken/trending`, `#lijsten/gedeeld`, `#lijsten/geschiedenis`, ...). Een kale tab-route
  blijft werken en is het enige wat de schil hoeft te kennen; `{type:"tab", id}` meldt alleen de tab. In de schil bestaat er in de web **geen** eigen onder-, zij- of
  profielbalk: die elementen worden dan niet eens in de pagina gezet. Wel tekent de web bovenaan zijn eigen bediening (Media | Series | Films, filterknop), met rechts de
  hierboven genoemde plek voor de profielknop van de schil.
- Schil → web: `location.hash = "#agenda"` (of `BingrTrack.setTab("agenda")`).
- Web → schil, bij elke tabwissel en bij de eerste weergave: `{type:"tab", id}`.

## Berichten van de web naar de schil

- iOS: `window.webkit.messageHandlers.bingr.postMessage(object)`.
- Android: `window.BingrAndroid.postMessage(json)`; zonder die functie de losse varianten `onTab(id)`, `onProfileMenu()`, `onState(json)`, `onOpen(url)`.

Berichten: `{type:"tab", id}`, `{type:"profileMenu"}` (alleen buiten de schil-knop om, bv. toetsenbord), `{type:"open", url}` en
`{type:"state", signedIn, account, profile, profiles, trakt, faceID?, sync}`:

- `profile`: het actieve profiel of `null` zolang de web inlogt, "Wie kijkt er?" of de pincode toont (dan verbergt de schil tabbalk en knop).
  Elk profiel: `{id, name, emoji, color (0-9), image ('avatars/kidNN.png'), photo ('data:image/jpeg;base64,…'), kids, locked}`.
- `trakt`: `{status: 'loading'|'unlinked'|'relink'|'bingr', username, canLink}`. Vanaf build 19 (1.0.2) koppelt Track Trakt weer zelf, in de webapp met een eigen login (apparaatcode), los van Bingr. Build 12–18 deelde het tokenpaar met Bingr: `canLink` is altijd false en de status is `bingr` (gekoppeld via het Bingr-account), `relink` (opnieuw koppelen in Bingr) of `unlinked`.
- `sync`: `{lastSync (ms), pending, error}`; `faceID: {enabled}` alleen als de schil Face ID heeft.
- Verstuurd bij het opstarten, na elke wijziging (profiel, Trakt, synchronisatie, inlogscherm open/dicht) en als antwoord op `shellCommand({cmd:"state"})`.

## Opdrachten van de schil naar de web

`window.shellCommand({cmd, …})`: `state`, `switchProfile` (`id`; vraagt zo nodig de pincode), `chooseProfile` ("Wie kijkt er?"), `logout`,
`sync`, `faceID` (`enable`: false zet het uit).

**Inlogpoort.** Zonder geldige Bingr-sessie toont de web (ook in de schil) uitsluitend een inlogscherm: geen schermen, geen voorbeeldgegevens en geen
"Doorgaan zonder account". Er gaan dan geen verzoeken naar Trakt, TMDB of Bingr-titelgegevens. De sessie wordt bij het opstarten en bij het terugkeren naar de app
echt gecontroleerd bij Bingr (geldig, niet verlopen; verversen mislukt of 401 = terug naar het inlogscherm). Tijdens de poort meldt de web `profile: null` en
`signedIn: false`, zodat de schil zijn tabbalk en profielknop verbergt; na het inloggen volgt "Wie kijkt er?" en daarna de volledige app. Uitloggen (ook
`shellCommand({cmd:"logout"})`) wist lokaal alles (Trakt-sessies en -wachtrij, caches, profielkeuze, pincodes) en toont weer het inlogscherm.
De statische bestanden op track.bingr.online blijven publiek bereikbaar (geen serverkant-poort): de schermen en gegevens zitten achter de login.

## Build 17: robuuster Trakt-vernieuwen

- Mislukt het vernieuwen van de Trakt-sessie, dan toont Track (sinds build 19 zonder tokenpaar van Bingr over te nemen)
  "Je Trakt-sessie kon niet worden vernieuwd. Open Bingr en probeer het opnieuw." in plaats van "Laden mislukt. Controleer je verbinding."
  Onder de melding staat een korte foutcode (bijvoorbeeld `401 · refresh · 401-nosecret`) om de oorzaak te herkennen.
- Bij het openen van een profiel haalt Track de Trakt-sleutels van Bingr twee keer op en onthoudt de laatst bekende in het geheugen (gewist bij uitloggen).
- Releasenotitie: "Trakt-sessie wordt robuuster vernieuwd en de melding 'Laden mislukt' op Vandaag is duidelijker."

## Build 16: ingang, logo en voorkeuren

- `index.html` is de algemene pagina over BingrTrack (NL/EN, `landing.css`/`landing.js`); de webapp zelf is `app.html` ("Kijk online"). De schillen laden
  `app.html?shell=ios|android` (Android: `https://track.bingr.online/app.html?shell=android`). Een oude installatie die nog `/?shell=…` of een tab-route
  opent, wordt door `landing.js` doorgestuurd naar `app.html` (met zoekstring en hash).
- Logo: één component (`.wm` in `track.css`, `wordmark()` in `app.js`) zoals het Beheer-logo van bingr.online met "Track" erachter; als svg
  `wordmark-track.svg` (wit) en `wordmark-track-dark.svg` (donker) voor de schillen. Het app-icoon verandert niet.
- Welkomschermen alleen de eerste keer: de splash staat bij elke start, de welkomschermen alleen als `track.onboarded` ontbreekt. Wie al een Bingr-sessie
  heeft of Face ID aan heeft, telt als gewend. Omdat de iOS-webview zijn opslag niet bewaart, bewaart de schil `track.onboarded` en `track.bingr.profile`:
  `native("config")` geeft ze terug in `prefs`, en de web stuurt wijzigingen met `native("setPref", {key, value})` (lege waarde wist). Een netwerkfout bij
  het controleren van de sessie logt niet uit (toont "offline" met opnieuw proberen).
- Eén profiel opent direct; bij meer profielen volgt "Wie kijkt er?".
- Kijklijst zonder Trakt: Mijn lijst uit Bingr-gegevens (met titels via de catalogus); met Trakt wordt de Trakt-kijklijst ermee samengevoegd.

## Taal

De web kent 11 talen: en, nl, de, fr, es, it, pt, tr, pl, ar (rechts-naar-links, `dir="rtl"`), zh-Hans. In de schil volgt de web de taal van het toestel:
de schil mag `?lang=xx` meegeven, anders gebruikt de web `navigator.language`; de taalrij in Instellingen verdwijnt dan. In de browser kiest de gebruiker
in Instellingen een taal of laat de keuze op automatisch (browsertaal; onbekend = Engels). Datums en getallen komen uit `Intl`. De native teksten staan in
`Apple/Localizable.xcstrings`, `Apple/InfoPlist.xcstrings` en `android/app/src/main/res/values*/strings.xml` (dezelfde 11 talen); alles wordt gegenereerd uit
`tools/i18n/` (zie daar) en een test bewaakt dat elke sleutel in elke taal bestaat.

## Brug voor netwerk, pincode en kluis

Bestaat `native(action, data)` (iOS: `messageHandlers.track`, Android: `window.TrackNative.send(json)`, antwoord via `window.reply(id,{value|error})`),
dan gebruikt de web die voor: `config` (Bingr-URL, publishable key, Trakt-client-ID, Face ID), `request` (alle verzoeken naar Bingr, api.trakt.tv en auth.trakt.tv; antwoord met `status`, `data` en `headers`, ook `Retry-After` bij 429),
`verifyPIN`, `open`, `read/save/clearTraktSession` (Trakt-sessie en -wachtrij in de kluis; scope `gebruiker.profiel`, wachtrij `gebruiker.qprofiel`) en
`readFaceID`/`enableFaceID`/`updateFaceID`/`disableFaceID`. Zonder brug (gewone browser) doet de web alles zelf: fetch, WebCrypto en `localStorage`.

## Trakt (build 12): alleen via het Bingr-account

Track koppelt of ontkoppelt Trakt niet meer zelf. Koppelen en ontkoppelen gebeurt in Bingr (Mijn Bingr, Trakt; hoofdprofiel, Lifetime). Track leest het
tokenpaar uit `connections.trakt` (`get_state`) en doet automatisch mee. Het verversen (POST `https://auth.trakt.tv/oauth/token`) mag Track wel; het
nieuwe paar gaat meteen terug met `put_state` op `connections` (het hele document, `trakt` aangevuld, nooit `trakt: null`; de server houdt het token
met de laatste `expiresAt`). Niet gekoppeld: melding met knop naar https://bingr.online/account/. Vervallen voor de schillen: `pkce`, het openen van
een Trakt-autorisatie-URL via `open`, `window.oauth` / `BingrTrack.oauth`, de redirect `bingrtrack://oauth/trakt` (URL-scheme en intent-filter) en
de opdracht `traktUnlink`. Blijft nodig: `request` naar de Bingr-host (ook `put_state`) en naar api.trakt.tv en `auth.trakt.tv` (alleen POST /oauth/token).

### Build 10: OAuth-host `auth.trakt.tv`

(Historisch, build 10; vanaf build 12 alleen het verversen.) Token, verversen, intrekken en apparaatcode liepen
via `https://auth.trakt.tv` (de rest blijft `https://api.trakt.tv`). Gevolgen voor de schillen:
- `request` moet host `auth.trakt.tv` toestaan (naast api.trakt.tv; alleen POST nodig), en `open` moet `auth.trakt.tv` accepteren
  (iOS: de controle op host `trakt.tv` + pad `/oauth/authorize` in `BingrTrack.swift`; Android: `TrackBridge.java`, lijst met toegestane hosts).
- Vanaf build 12 trekt Track nooit meer een token in (het is ook van Bingr).
- `sync.error` in de `state`-melding is nu een vertaalde tekst in de taal van de app (geen vaste Nederlandse zin meer).
- Verwacht de schil een foutcode, dan staat die in de web in `engine.status().errorKey` (relink, dropped, notFound, paused, unreachable); de schil krijgt alleen de tekst.

Schillen (Apple en Android): Instellingen toont voor Trakt alleen de status uit `state.trakt.status`, zonder knop: "Via Bingr gekoppeld" (`bingr`), "Niet gekoppeld, koppel in Bingr" (`unlinked`/`relink`), "Gekoppeld" (`linked`), "Controleren…" (`loading`) of "Niet beschikbaar" (`unavailable`). `open` laat alleen bingr.online, IMDb, TMDB en van Trakt uitsluitend https://trakt.tv/auth/join door; `traktLink` wordt door de schillen niet meer gestuurd.

## Native voorkeuren (build 16, iOS)

De iOS-schil bewaart niets in de webweergave tussen starts (`WKWebsiteDataStore.nonPersistent()`), dus ook `localStorage` is bij elke start leeg.
Twee vlaggen onthoudt de schil daarom native (UserDefaults):

- `config` (native-actie) antwoordt vanaf build 16 ook met `prefs: {"track.onboarded": "1", "track.bingr.profile": "<profiel-id>"}` (alleen de sleutels die gezet zijn).
- Nieuwe native-actie `setPref` met `{key, value}`: alleen `track.onboarded` en `track.bingr.profile`; een lege waarde wist de sleutel.
- De web zet `prefs` bij het opstarten in zijn eigen opslag (`store`) en roept `setPref` aan zodra hij een van die twee sleutels schrijft of wist.
  Zo komen de welkomschermen alleen de eerste keer (ook na een herstart van de app) en onthoudt de app het laatst gekozen profiel.
- Android heeft duurzame WebView-opslag en gebruikt dit niet.
