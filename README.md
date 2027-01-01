# BingrTrack

Companion voor iPhone, iPad en Android-telefoons en -tablets. Track leest bestaande Bingr-profielen, voortgang, Mijn lijst en kijkgeschiedenis. De app gebruikt uitsluitend de bestaande inlog- en leesroutes. Titels openen via de bestaande Bingr-web/app-link. Titels in Mijn lijst waarvoor de sync alleen een ID aanbiedt, worden waar mogelijk gekoppeld aan de ontvangen kijkgegevens.

Voor de kalender, kijkgeschiedenis en watchlist van Trakt koppelt Track Trakt zelf met een eigen login (Instellingen → Trakt, met een apparaatcode op trakt.tv/activate); het tokenpaar wordt niet meer met Bingr gedeeld (vanaf 1.0.2 build 19), zodat Bingr en Track elkaars refresh-token niet kunnen ongeldig maken. Een oud, uit Bingr overgenomen paar wordt bij de eerste start weggegooid: eenmalig opnieuw koppelen. Op iPhone en iPad kun je in Profiel Face ID inschakelen om je Bingr-sessie bij een volgende start te herstellen. Android vraagt na een koude start opnieuw om je Bingr-login. Een Trakt-koppeling uit Bingr wordt op het hoofdprofiel gelezen zolang het token geldig is. Een aparte Trakt-koppeling bewaart haar toegangstoken per Bingr-account en profiel in de iOS-sleutelhanger of Android Keystore-opslag. Track leest de kijkgegevens en schrijft expliciete wijzigingen aan duimpjes, Mijn lijst en handmatige collecties naar het geselecteerde Bingr-profiel. Track schrijft Mijn lijst en BingrTV-keuzes per id via `patch_state` en overige secties met `base_rev` (opnieuw lezen bij 409); kent de server dit nog niet, dan valt Track terug op het oude protocol (hele sectie terugzetten, zonder bescherming tegen gelijktijdige writes van andere apparaten). Zie `docs/SYNC.md`.

## Bouwen

De publieke Bingr-configuratie staat ingesteld. GitHub Actions-variabelen `BINGR_SUPABASE_URL` en `BINGR_SUPABASE_PUBLISHABLE_KEY` kunnen die waarden overschrijven. Stel `TRACK_TRAKT_CLIENT_ID` in voor Trakt. De bestaande Bingr-app en Supabase-configuratie krijgen hiervoor geen wijzigingen.

- Apple: installeer XcodeGen, voer `xcodegen generate` uit en open `BingrTrack.xcodeproj`. Vul voor een lokale build `Config.local.xcconfig` met dezelfde waarden als de buildvariabelen of gebruik de geconfigureerde ZIP uit Actions. Kies je Apple Developer Team voor installatie op een echt toestel.
- Android: bouw vanuit `android/` met Gradle 8.13, JDK 17 en Android SDK 35, via `gradle assembleRelease` (unittests: `gradle testDebugUnitTest`). De app is native Kotlin met Jetpack Compose en Material 3 (minSdk 26, `nl.lrvdlinden.bingrtrack`): onderbalk, profielmenu en het tabblad Instellingen zijn native, de rest is de webapp in een WebView (`https://track.bingr.online/?shell=android`). Versie en build komen uit `TrackVersion.xcconfig`. De workflow *Android* (`android.yml`) bouwt, tekent met de vaste Track-sleutel en levert de APK alleen versleuteld aan (zie Pakketten).

De workflow is handmatig opnieuw te starten na het instellen van de variabelen.

## Gelijke builds

Apple en Android gebruiken hetzelfde versiebestand (`TrackVersion.xcconfig`). Apple bundelt `web/`; de Android-app laadt dezelfde webapp van https://track.bingr.online in de WebView.

Wanneer er geen eigen Trakt-client-ID is opgegeven, gebruikt Track na het inloggen de Trakt-configuratie die Bingr voor het account beschikbaar stelt. Koppel met een tijdelijke apparaatcode. Track schrijft geen Trakt-tokens naar Bingr. Verhoog bij elke oplevering TRACK_BUILD in TrackVersion.xcconfig met één. Houd TRACK_VERSION op 1.0.2 tot een expliciete versie-upgrade.

De builds gebruiken één PNG-render van de oorspronkelijke SwiftUI-component `BingrLogo`. De Xcode-zip en APK bevatten die asset. Voor een lokale checkout kun je de asset ophalen uit de GitHub Actions-build, of op macOS genereren met `swiftc -parse-as-library tools/RenderBingrWordmark.swift -o /tmp/render-bingr-wordmark && /tmp/render-bingr-wordmark web/bingr-wordmark.png`.


## Trakt op de achtergrond

Track werkt Trakt bij zonder knoppenwand. `web/trakt-core.js` is de motor: de Trakt-sessie wordt pas ververst als het token minder dan een uur geldig is of na een 401 (steeds één verversing tegelijk, de nieuwe sessie wordt bewaard vóór gebruik); een mislukte verversing logt nooit uit (bij een geweigerd refresh-token vraagt Profiel alleen om opnieuw te koppelen). Wijzigingen (gezien, watchlist, beoordeling, lijsten) gaan eerst in een blijvende wachtrij met `watched_at`, in de kluis (sleutelhanger / Keystore, niet in WebView-opslag), en worden op de achtergrond verstuurd met uitstel bij netwerkfouten, 429 en 5xx. Het ophalen gebeurt bij start, hervatten, online komen en elke 15 minuten via `/sync/last_activities`. Titels worden alleen op tmdb-, imdb- of trakt-id gekoppeld, nooit op titel alleen. Duimpjes en Mijn lijst in Bingr worden automatisch naar Trakt gespiegeld; in Profiel staat één statusregel. Echte OS-achtergrondtaken zijn er niet: de motor draait zolang de app open is of kort daarna.

Tests: `node --test test/*.test.js` (draait ook in de workflow).

## Pakketten

De repo is openbaar, dus bouwresultaten staan nooit onversleuteld op GitHub. De workflow *Mobile builds* levert alleen `Bingr-Track-Xcode-versleuteld` en `Bingr-Track-Android-versleuteld` als artefact: AES-256 met een willekeurige sleutel, die met de publieke sleutel `tools/track-builds.pub.pem` is ingepakt (`tools/seal_package.sh`). Ontsleutelen kan alleen met de private sleutel (niet in de repo): `tools/open_package.sh <private.pem> <naam>.enc <uitvoer>`. De workflow *Xcode-project* (handmatig, met een eenmalige publieke sleutel) levert het door XcodeGen gemaakte project versleuteld als annotaties, zoals in Bingr.


## Webapp (track.bingr.online)

`web/` is de app zelf: vijf tabs (Vandaag, Agenda, Ontdekken, Lijsten, Instellingen), NL en EN, onderbalk onder 900 px en een zijbalk erboven. Indeling en bediening volgen het Trakt-model
(eigen Bingr-uitwerking, geen Trakt-code of -assets): bovenaan Media | Series | Films (filtert de hele pagina) en een filterknop; Vandaag heeft inklapbare secties met rijen
(Verder kijken, Beginnen met kijken, kijkreeks, Kalender, Aanbevolen); Agenda is een week- of maandkalender met afleveringen en films; Ontdekken heeft Trending, Uitgaven, Verwacht,
Populair en zoeken (⌘K of `/`); Lijsten heeft Kijklijst, Slimme lijsten, Mijn lijsten, Vind ik leuk, Gedeeld, Geschiedenis, Bibliotheek, Beoordelingen en Statistieken. Routes:
`#tab` of `#tab/subroute`. Op desktop (≥ 900 px, niet in de schil) staat links een vaste zijbalk met groepen en subitems; per kaart verschijnt bij hover een ⋮-menu.
De iOS- en Android-apps zijn schillen die `https://track.bingr.online/?shell=ios|android` laden: zie `docs/SHELL.md`.
Zonder Bingr-sessie toont Track alleen een inlogscherm (inlogpoort, zie docs/SHELL.md); voorbeeldgegevens bestaan alleen in de tests. Zonder Trakt-koppeling toont Track na het inloggen een koppelknop (apparaatcode).

Talen: 11 (en, nl, de, fr, es, it, pt, tr, pl, ar, zh-Hans). Bron: `tools/i18n/` (`web_a.py`, `web_b.py`, `native.py`); `python3 tools/i18n/gen_web.py` en `python3 tools/i18n/gen_native.py` maken `web/i18n.js`, de xcstrings en de Android-strings.

- Bestanden: `index.html` (algemene pagina over BingrTrack, `landing.css`/`landing.js`), `app.html` (de webapp, "Kijk online"), `wordmark-track.svg` (logo Bingr | Track), `track.css`, `app.js` (schermen), `data.js` (Trakt en voorbeeldgegevens), `logic.js` (zuivere hulpfuncties),
  `i18n.js`, `bingr.js` (Bingr-account en profielen), `trakt-core.js` (Trakt-motor), `config.js` (publieke configuratie).
- Tests: `node --test test/*.test.js` en de rooktest `python3 test/web_smoke.py [map]` (Playwright; 390 en 1280 px, schil-modus,
  live-modus met nagebootste Trakt-API, schermafbeeldingen in de opgegeven map).
- Uitrollen: workflow *Web* (`.github/workflows/web.yml`) bij elke push naar `main` die `web/` raakt. Eerst tests, dan FTPS-upload naar de map van
  track.bingr.online en een controle van https://track.bingr.online/. Zonder FTP-secrets alleen een melding; de workflow blijft groen.
- GitHub-secrets: `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` (eigen FTP-account van track.bingr.online), optioneel `FTP_DIR` en `FTP_USERNAME_ALT`.
- GitHub-variabelen: `TRACK_TRAKT_CLIENT_ID` (publiek; de workflow schrijft hem in `web/config.js`), optioneel `BINGR_SUPABASE_URL` en `BINGR_SUPABASE_PUBLISHABLE_KEY`.
- Bij de hoster: subdomein track.bingr.online met SSL-certificaat, wijzend naar de map waar de FTP-login in uitkomt.
- Beveiliging: strikte CSP (geen inline script of stijl) in `index.html`, `app.html` en `.htaccess`; Bingr-sessie en Trakt-sessie staan in `localStorage` van de browser/webview
  (nooit in de repo of in logs). Trakt-wijzigingen gaan via de wachtrij van `trakt-core.js`.

## iOS-schil (native tabbalk)

De iPhone- en iPad-app is een SwiftUI-schil (`Apple/`) om de webapp uit `web/`. De webapp wordt uit de bundel geladen met `?shell=ios`; in die modus verbergt de web zijn eigen onderbalk, zijbalk en profielknop en laat hij onderaan ruimte (`--shell-tabbar-h`, circa 110 px) en rechtsboven ruimte voor de native profielknop (30 pt avatar + chevron, 34 pt hoog).

- Tabs: Vandaag, Agenda, Ontdekken, Lijsten (de webapp, via `location.hash` = `#vandaag`, `#agenda`, `#ontdekken`, `#lijsten`) en Instellingen (volledig native). Op iOS 26 en nieuwer tekent het systeem de tabbalk als Liquid Glass; daaronder (iOS 17 en 18) krijgt hij een Material-achtergrond.
- Web naar schil, via `window.webkit.messageHandlers.bingr.postMessage(...)`:
  - `{type:'tab', id}`: de web staat nu op een tab (de schil volgt).
  - `{type:'profileMenu'}`: wordt genegeerd, de schil tekent het profielmenu zelf.
  - `{type:'state', signedIn, account, profile, profiles, trakt, faceID, sync}`: wat de schil native toont. Meld hem bij het opstarten, bij elke wijziging en als antwoord op `shellCommand({cmd:'state'})`. Zonder `profile` (inloggen, "Wie kijkt er?", pincode) verbergt de schil de tabbalk en de profielknop.
    - `profile` en elk element van `profiles`: `{id, name, emoji, color (0-9), image ('avatars/kidNN.png'), photo ('data:image/jpeg;base64,…'), kids, locked}`.
    - `trakt`: `{status: 'loading'|'unlinked'|'linked'|'relink'|'bingr'|'unavailable', username, canLink}`.
    - `faceID`: `{enabled}`. `sync`: `{lastSync (ms sinds epoch), pending, error}`. `account`: een korte weergavenaam of e-mailadres van het Bingr-account.
- Schil naar web: `window.shellCommand({cmd, ...})` met `cmd` = `state`, `switchProfile` (`id`), `chooseProfile`, `logout`, `faceID` (`enable`) of `sync`. Bestaat de functie niet, dan gebeurt er niets.
- Trakt: koppelen gebeurt in de webapp (Instellingen → Trakt, eigen login); native Instellingen toont alleen de status. Zie docs/SHELL.md.
- Beoordelingsvraag (`requestReview`): de eerste keer 4 uur na het eerste gebruik op dit toestel, daarna hooguit een keer per week, een paar seconden na het openen en alleen met een gekozen profiel (niet bij inloggen, profielkeuze, pincode of vergrendeling).
- Teksten staan in `Apple/Localizable.xcstrings` (NL en EN).

## Android-schil (native onderbalk, Compose)

De Android-app (`android/`, Kotlin, Jetpack Compose, Material 3) is een schil om dezelfde webapp als op iOS. De WebView laadt `https://track.bingr.online/?shell=android` en staat alleen die herkomst toe (andere links openen in een Custom Tab; geen bestandstoegang). In die modus verbergt de web zijn eigen onderbalk, zijbalk en profielknop en laat hij ruimte via CSS-variabelen die de app zet (CSS-pixels = dp): `--shell-tabbar-h` (onderbalk, 0 als de schil uit staat of het toetsenbord open is), `--shell-profile-w` (64px), `--shell-profile-h` (34px) en `--shell-profile-top` (8px) voor de native profielknop rechtsboven. Een offline-scherm met Opnieuw proberen is native.

- Tabs: Vandaag, Agenda, Ontdekken, Lijsten (de webapp, via `location.hash` = `#vandaag`, `#agenda`, `#ontdekken`, `#lijsten`) en Instellingen (volledig native; `#instellingen` bestaat niet in de web). Profielknop: avatar van 30 dp met vette chevron, dropdown zoals in de Bingr Android-app (andere profielen, Profiel wisselen, Profielen beheren, Instellingen, Account, Support, Uitloggen).
- Web naar schil, via `window.BingrAndroid` (alleen vanaf de vertrouwde herkomst): `postMessage(json)` met dezelfde berichten als op iOS (`{type:'tab', id}`, `{type:'state', ...}` met precies dezelfde velden als in het iOS-contract hierboven, `{type:'profileMenu'}`), of de losse varianten `onTab(id)`, `onProfileMenu()` en `onState(json)`. Zonder `profile` in de state (inloggen, "Wie kijkt er?", pincode) verbergt de schil de onderbalk en de profielknop. `photo` (JPEG) en `emoji` worden getoond, `image` (kinderavatars) niet; Face ID bestaat niet op Android en wordt genegeerd.
- Schil naar web: `window.shellCommand({cmd, ...})` met dezelfde opdrachten als op iOS: `state`, `switchProfile` (`id`), `chooseProfile`, `logout` of `sync`.
- Trakt: koppelen gebeurt in de webapp (Instellingen → Trakt, eigen login); native Instellingen toont alleen de status. `window.TrackNative` (netwerk naar Bingr en Trakt, pincontrole, Trakt-kluis in de Android Keystore) blijft beschikbaar, alleen voor de vertrouwde herkomst.
- Beoordelingsvraag (Play In-App Review): de eerste keer 4 uur na het eerste gebruik op dit toestel, daarna hooguit een keer per week, 6 seconden na een rustig moment (pagina geladen, app in beeld, profiel gekozen, geen menu of dialoog open; niet bij inloggen, profielkeuze of pincode).
- Teksten staan in `android/app/src/main/res/values/strings.xml` (EN) en `values-nl/strings.xml` (NL).

## BingrTV (build 229)

Verder kijken en Geschiedenis komen ook uit het Bingr-profiel (`bingrIndex(...).watchLog()`: `w:e:`/`w:m:`-sleutels met `tmdb:`- of `imdb:`-vorm; de titel via de openbare Trakt-zoekopdracht, 30 dagen gecached; titelvormen zonder id vallen weg), dus ook zonder Trakt-koppeling; met Trakt komt wat daar al staat niet dubbel. Track koppelt zelf aan Trakt (apparaatcode via `device-auth` `trakt_oauth`, het secret staat alleen op de server). Tests: `test/bingrwatch.test.js`.

BingrTV-series (eigen content van Bingr) staan in Track zonder Trakt-id of Trakt-koppeling. Ze komen uit het gewone Bingr-profiel (`myList` met `bingrtv|bingrtv:<uuid>`, `watched` met dezelfde sleutel en `progress["bingrtv:<video>"]`) en uit de openbare functie `bingrtv` (`{"action":"list","v":2}`, alleen de publishable key; `bingr.js` `btvCatalog`, kort gecached). Track toont ze in Kijklijst, Verder kijken, Geschiedenis, Bibliotheek en een detailpagina met seizoenen en afleveringen. "+ Kijklijst" en de gezien-markering per aflevering schrijven naar het profiel via dezelfde wachtrij als Mijn lijst (`setBtvList`, `setBtvWatched`). Niet voor kinderprofielen; een sleutel waarvan de serie niet in de lijst staat wordt niet getoond maar blijft staan. Tests: `test/btv.test.js`.
