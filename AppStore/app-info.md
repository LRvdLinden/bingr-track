# BingrTrack: App-informatie voor App Store Connect (versie 1.0.0, build 17)

Afgeleid uit de code van build 17 (`project.yml`, `TrackVersion.xcconfig`, `Apple/`, `web/`, `docs/SHELL.md`). Velden die alleen Léon kan invullen staan als **TODO**.

## Algemene informatie (General Information)

| Veld | Waarde |
|---|---|
| Name | BingrTrack (één woord; nooit "Bingr Track") |
| Bundle ID | `nl.lrvdlinden.bingrtrack` |
| SKU | `nl.lrvdlinden.bingrtrack` (of de SKU in ASC) |
| Apple ID | TODO: Léon vult in na het aanmaken van het app-record |
| Team ID | EU3UY476T6 |
| Versie / build | 1.0.0 / 17 |
| Primary Language | Dutch (nl-NL) |
| App-talen | Engels, Nederlands, Duits, Frans, Spaans, Italiaans, Portugees, Turks, Pools, Arabisch, Chinees (vereenvoudigd): `CFBundleLocalizations` |
| Platforms | iPhone en iPad (`TARGETED_DEVICE_FAMILY 1,2`, iOS 17.0). Geen Mac (ook niet als iPad-app), geen Apple TV, geen Watch |
| Primary category | **Entertainment** (komt overeen met `LSApplicationCategoryType`) |
| Secondary category | geen |
| Copyright | © 2026 PixelForges |
| License Agreement | Apple Standard EULA |
| Support URL | https://support.bingr.online |
| Marketing URL | https://track.bingr.online |
| Privacy Policy URL | https://bingr.online/privacy.html |
| Encryptie | `ITSAppUsesNonExemptEncryption = false` (alleen standaard-HTTPS en Keychain) |

> **TODO (website):** `bingr.online/privacy.html` bestaat (bingr-website) maar noemt BingrTrack nog niet. Voeg daar een alinea voor BingrTrack toe (zie `metadata/privacy/`), of kies een eigen pagina voor het veld Privacy Policy URL.
> **TODO (marketing-URL):** `https://track.bingr.online` is niet vanuit deze omgeving gecontroleerd (alleen de verwijzing in de code, `siteUrl`).

### Content Rights
**Does your app contain, show, or access third-party content? → Yes.**
- Titelinformatie, beoordelingen en afbeeldingen komen van Trakt (api.trakt.tv) en TMDB (image.tmdb.org en via de Bingr-backend); scores van IMDb en Rotten Tomatoes via Trakt. BingrTrack speelt zelf geen video of audio af.
- TMDB vraagt bronvermelding: "This product uses the TMDB API but is not endorsed or certified by TMDB." Die staat in de beschrijving (NL en EN), maar **nog niet in de app zelf**. **TODO (code):** voeg de vermelding toe in Instellingen in een volgende build (TMDB-voorwaarden).
- Geen Trakt-logo's in de winkelafbeeldingen. De en-US-screenshots 02-06 (build 17) tonen echte TMDB-posters en titels (op verzoek van Léon, met de TMDB-bronvermelding in de beschrijving); let op het review-risico rond rechten op posters van derden. Screenshot 01 en de nl-NL-set gebruiken nog de rechtenvrije demo-covers van Bingr.

### Age Rating (vragenlijst)
De app toont titels en omschrijvingen van series en films van derden (Trakt/TMDB), maar bevat zelf geen mediacontent.
- Geweld, seks, grof taalgebruik, drugs, gokken, horror, medisch: **None**. Unrestricted Web Access: **No** (links gaan naar bingr.online, IMDb en TMDB; geen browser in de app). User-Generated Content/chat: **No**. Parental Controls: **No** (in BingrTrack zelf; kinderprofielen komen uit Bingr).
- **TODO (keuze Léon):** titelomschrijvingen kunnen volwassen thema's noemen; kies zo nodig 12+ of hoger in de leeftijdsvragenlijst. Niet door mij ingevuld.

## App Privacy (privacylabel)

**Tracking: No** (geen ATT, geen advertenties, geen analytics-SDK's, geen externe SDK's; de repo heeft `Apple/PrivacyInfo.xcprivacy`).

Gegevens die naar de Bingr-backend (Supabase, van PixelForges) gaan:

| Datatype (ASC) | Verzameld | Gekoppeld aan gebruiker | Tracking | Doel | Waar in de code |
|---|---|---|---|---|---|
| Contact Info > Email Address | Ja | Ja | Nee | App Functionality | inloggen (`web/bingr.js`, `/functions/v1/login`) |
| Identifiers > User ID | Ja | Ja | Nee | App Functionality | account-ID in de sessie |
| User Content > Other User Content | Ja | Ja | Nee | App Functionality | schrijft duimpjes, Mijn lijst en handmatige collecties naar het Bingr-profiel (`put_state`) |

Niet verzameld door de ontwikkelaar: naam (alleen profielnamen worden gelezen), locatie, contacten, aankopen, gezondheid, browse- of zoekgeschiedenis, diagnostiek, apparaat-ID's.
Derden: Trakt (rechtstreeks vanaf het toestel, met het token uit het Bingr-account; Trakt is eigen verantwoordelijke) en TMDB (afbeeldingen, ziet IP-adres). De ontwikkelaar ontvangt die gegevens niet.
Op het toestel: Bingr-sessie in lokale opslag van de webweergave; Trakt-token en (optioneel) Face ID-sessie in de Keychain.

> Controlepunt: `Apple/PrivacyInfo.xcprivacy` staat in de repo (UserDefaults, `CA92.1`, `NSPrivacyTracking = false`). Het manifest noemt "Other User Content" nog niet, terwijl het privacylabel dat wel doet: bij de volgende build nakijken.

Privacyteksten: `metadata/privacy/privacy-policy-nl.txt` en `-en.txt`. Geen Apple TV-app, dus geen Apple TV-privacyveld.

## App Accessibility (Accessibility Nutrition Labels)

Alleen geclaimd wat in de code is na te gaan:

| Functie | iPhone | iPad | Reden |
|---|---|---|---|
| Dark Interface | claim | claim | `.preferredColorScheme(.dark)` in `Apple/BingrTrack.swift`; de webapp is donker (`color-scheme: dark`) |
| VoiceOver | niet geclaimd | niet geclaimd | labels op een deel van de knoppen (aria-label en `accessibilityLabel`), maar niet alle schermen nagelopen |
| Voice Control | niet geclaimd | niet geclaimd | niet getest |
| Larger Text | niet geclaimd | niet geclaimd | webinhoud gebruikt vaste px-groottes |
| Differentiate Without Color Alone | niet geclaimd | niet geclaimd | niet nagelopen |
| Sufficient Contrast | niet geclaimd | niet geclaimd | niet gemeten |
| Reduced Motion | niet geclaimd | niet geclaimd | CSS schakelt animaties uit bij `prefers-reduced-motion`, maar niet getest op toestel |
| Captions / Audio Descriptions | n.v.t. | n.v.t. | de app speelt geen media af |

## Abonnementen en betalen
Geen in-app-aankopen, abonnementen of advertenties. Trakt koppelen is een Lifetime-functie van de aparte Bingr-app; BingrTrack toont geen prijs of koopknop.
