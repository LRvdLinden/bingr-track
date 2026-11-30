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
- `trakt`: `{status: 'loading'|'unlinked'|'linked'|'relink'|'bingr'|'unavailable', username, canLink}`.
- `sync`: `{lastSync (ms), pending, error}`; `faceID: {enabled}` alleen als de schil Face ID heeft.
- Verstuurd bij het opstarten, na elke wijziging (profiel, Trakt, synchronisatie, inlogscherm open/dicht) en als antwoord op `shellCommand({cmd:"state"})`.

## Opdrachten van de schil naar de web

`window.shellCommand({cmd, …})`: `state`, `switchProfile` (`id`; vraagt zo nodig de pincode), `chooseProfile` ("Wie kijkt er?"), `logout`,
`traktLink`, `traktUnlink`, `sync`, `faceID` (`enable`: false zet het uit).

**Inlogpoort.** Zonder geldige Bingr-sessie toont de web (ook in de schil) uitsluitend een inlogscherm: geen schermen, geen voorbeeldgegevens en geen
"Doorgaan zonder account". Er gaan dan geen verzoeken naar Trakt, TMDB of Bingr-titelgegevens. De sessie wordt bij het opstarten en bij het terugkeren naar de app
echt gecontroleerd bij Bingr (geldig, niet verlopen; verversen mislukt of 401 = terug naar het inlogscherm). Tijdens de poort meldt de web `profile: null` en
`signedIn: false`, zodat de schil zijn tabbalk en profielknop verbergt; na het inloggen volgt "Wie kijkt er?" en daarna de volledige app. Uitloggen (ook
`shellCommand({cmd:"logout"})`) wist lokaal alles (Trakt-sessies en -wachtrij, caches, profielkeuze, pincodes) en toont weer het inlogscherm.
De statische bestanden op track.bingr.online blijven publiek bereikbaar (geen serverkant-poort): de schermen en gegevens zitten achter de login.

## Taal

De web kent 11 talen: en, nl, de, fr, es, it, pt, tr, pl, ar (rechts-naar-links, `dir="rtl"`), zh-Hans. In de schil volgt de web de taal van het toestel:
de schil mag `?lang=xx` meegeven, anders gebruikt de web `navigator.language`; de taalrij in Instellingen verdwijnt dan. In de browser kiest de gebruiker
in Instellingen een taal of laat de keuze op automatisch (browsertaal; onbekend = Engels). Datums en getallen komen uit `Intl`. De native teksten staan in
`Apple/Localizable.xcstrings`, `Apple/InfoPlist.xcstrings` en `android/app/src/main/res/values*/strings.xml` (dezelfde 11 talen); alles wordt gegenereerd uit
`tools/i18n/` (zie daar) en een test bewaakt dat elke sleutel in elke taal bestaat.

## Brug voor netwerk, PKCE, pincode en kluis

Bestaat `native(action, data)` (iOS: `messageHandlers.track`, Android: `window.TrackNative.send(json)`, antwoord via `window.reply(id,{value|error})`),
dan gebruikt de web die voor: `config` (Bingr-URL, publishable key, Trakt-client-ID, Face ID), `request` (alle verzoeken naar Bingr, api.trakt.tv en auth.trakt.tv; antwoord met `status`, `data` en `headers`, ook `Retry-After` bij 429),
`pkce`, `verifyPIN`, `open`, `read/save/clearTraktSession` (Trakt-sessie en -wachtrij in de kluis; scope `gebruiker.profiel`, wachtrij `gebruiker.qprofiel`) en
`readFaceID`/`enableFaceID`/`updateFaceID`/`disableFaceID`. Zonder brug (gewone browser) doet de web alles zelf: fetch, WebCrypto en `localStorage`.

## Trakt koppelen (OAuth met PKCE)

- Browser: redirect-URI `https://track.bingr.online/`; de web leidt zelf door naar auth.trakt.tv en verwerkt `?code=&state=` bij terugkeer.
- Schil: redirect-URI `bingrtrack://oauth/trakt`. De web vraagt `pkce`, slaat verifier en state op en vraagt `open` met de autorisatie-URL.
  De schil opent die in een browsersessie (`ASWebAuthenticationSession` / Custom Tab; hosts `trakt.tv` en `auth.trakt.tv` zijn toegestaan, andere links buiten bingr.online, Trakt, IMDb en TMDB worden geweigerd) en geeft de terugkeer-URL door met
  `window.oauth(url)` (alias van `window.bingrTrackOAuth(url)`, geeft een Promise<boolean>). De web controleert `state`, wisselt de code in met de verifier en meldt de nieuwe state.
- Beide redirect-URI's moeten bij de Trakt-app staan. Het client-ID komt uit `config.js` (`TRACK_TRAKT_CLIENT_ID`, publiek) of uit de schil-`config`.
  Zonder client-ID toont de app (na het inloggen) een instructie; met een Bingr-login koppelt hij via een apparaatcode.

### Build 10: OAuth-host `auth.trakt.tv`

De autorisatie-URL is `https://auth.trakt.tv/oauth/authorize`; token, verversen, intrekken (`/oauth/revoke`) en apparaatcode (`/oauth/device/*`) lopen
via `https://auth.trakt.tv` (de rest blijft `https://api.trakt.tv`). Gevolgen voor de schillen:
- `request` moet host `auth.trakt.tv` toestaan (naast api.trakt.tv; alleen POST nodig), en `open` moet `auth.trakt.tv` accepteren
  (iOS: de controle op host `trakt.tv` + pad `/oauth/authorize` in `BingrTrack.swift`; Android: `TrackBridge.java`, lijst met toegestane hosts).
- De web stuurt na ontkoppelen een `POST /oauth/revoke`; mislukt dat, dan wordt toch ontkoppeld.
- `sync.error` in de `state`-melding is nu een vertaalde tekst in de taal van de app (geen vaste Nederlandse zin meer).
- Verwacht de schil een foutcode, dan staat die in de web in `engine.status().errorKey` (relink, dropped, notFound, paused, unreachable); de schil krijgt alleen de tekst.
