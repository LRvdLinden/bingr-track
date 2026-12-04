# BingrTrack: App Store Connect-pakket 1.0.0 (build 17)

Alles voor App Store Connect voor **BingrTrack** (`nl.lrvdlinden.bingrtrack`) op iPhone en iPad. Niets hiervan is gepubliceerd: uploaden doet Léon zelf.

## Inhoud
| Map / bestand | Wat |
|---|---|
| `app-info.md` | algemene info, categorie, content rights, leeftijdsclassificatie, privacylabel, toegankelijkheid |
| `metadata/` | teksten per taal (fastlane-deliver-indeling): `nl-NL/`, `en-US/`, copyright en categorie |
| `metadata/privacy/` | privacytekst NL/EN (samenvatting) |
| `metadata/review_information/` | `notes.txt` (Engels, voor App Review > Notes), `notes-nl.txt` (alleen ter referentie), contact en demo-account (alleen TODO's) |
| `screenshots/<taal>/` | `iphone-6.3` (1206x2622), `iphone-6.1` (1179x2556), `ipad-13` (2064x2752); 6 per apparaat en taal |
| `marketing/en-US/` | promobanners (echte TMDB-covers): `header_5244x2950`, `header_3840x1646`, `search_5244x2950`, `search_3840x2560`, `search_1920x1280` (PNG, sRGB, zonder alfa); gemaakt met `generator/marketing.py` |
| `generator/` | bron van de afbeeldingen (`render.py`); opnieuw maken: `COVERS=<map met nl/ en en/> python3 AppStore/generator/render.py` |

Header- en zoekresultaatafbeeldingen en app-previews zijn niet gemaakt (niet gevraagd). Geen Mac-, Apple TV- of Watch-schermen: de app is er niet voor.

## Talen van de afbeeldingen
De app heeft 11 talen; de afbeeldingen zijn er in **nl-NL** en **en-US** (standaard van de skill bij meer dan twee talen). Metadata altijd NL en EN.

## Screenshots (volgorde)
1 Welkom (onboarding) · 2 Vandaag · 3 Agenda · 4 Ontdekken · 5 Lijsten · 6 Beoordelingen op een titelpagina

**Het zijn getrouwe nabouw, geen simulatoropnames.** De webapp (`web/`) draait lokaal in headless Chromium op het native schermformaat met een nagebootste backend en voorbeeldgegevens (zoals `test/web_smoke.py`); statusbalk, tabbalk en profielknop van de schil zijn eroverheen getekend. Daarna volgt de opmaak van de Bingr-pakketten: zwarte achtergrond met sfeerlicht, kop in Inter Display 900 met rode streep en regel eronder, zelfde iPhone- en iPad-mockup, marges en volgorde. Stijl en maten komen uit `Bingr/AppStore/2026-11-30` (generator `page.html`), met BingrTrack-rood #E50914.

**Covers:** en-US screenshots 01-06 (build 17): echte TMDB-posters (`REAL=<map> ONLY_LANG=en-US python3 AppStore/generator/render.py`, posters via `tools/fetch_tmdb_covers.py` van bingr-website). Screenshot 01 en nl-NL: de rechtenvrije demo-covers van Bingr (`bingr-website/assets/img/covers/nl` voor nl-NL en `/en` voor en-US; verzonnen titels, geen echte posters of series). De titels in de voorbeeldgegevens zijn bij het renderen aangepast aan de cover (kopie van `web/`; de app zelf is niet gewijzigd), in NL resp. EN. Geen merknamen van derden op de voorbeeldkaarten, geen Trakt-logo. De scores in het beoordelingenscherm zijn voorbeeldwaarden uit de testgegevens; de demobanner van de testmodus is verborgen. Simulatoropnames kunnen later in dezelfde mappen komen.

**Beoordelingen (06):** het cijfer, de stemmen en de verdeling zijn voorbeeldgegevens; in de afbeelding staat daarom een label "Example" naast "Ratings" (generator: `render.py`).

**Let op (web):** in de scrollende detailsheet krimpt `.dhero` (hoogte 170px) op de telefoon door flex-shrink; voor de screenshot staat `flex:none`. Dat is niet in de app aangepast.

## Uploadlijst
1. App Store Connect > nieuw app-record BingrTrack (`nl.lrvdlinden.bingrtrack`), versie **1.0.0**, build 17.
2. Per taal (nl-NL, en-US): naam, ondertitel, promotietekst, beschrijving, trefwoorden, "Wat is er nieuw", URL's uit `metadata/<taal>/`.
3. Screenshots uit `screenshots/<taal>/` per apparaat (6,3" en 6,1" iPhone, 13" iPad).
4. App-informatie, leeftijd, privacylabel en toegankelijkheid volgens `app-info.md`.
5. App Review Information: notities uit `metadata/review_information/notes.txt`, contact en demo-account invullen (TODO's).
6. Pas indienen na Léons eigen test in TestFlight.

## Open TODO's
- Telefoon en e-mail voor App Review; demo-account (Bingr) in App Store Connect, nooit in deze repo.
- Apple ID van het app-record in `app-info.md`.
- Leeftijdsclassificatie kiezen (zie `app-info.md`).
- Privacy-URL: `bingr.online/privacy.html` noemt BingrTrack nog niet; marketing-URL `track.bingr.online` controleren.
- Code: TMDB-bronvermelding in de app toevoegen in een volgende build; `PrivacyInfo.xcprivacy` staat al in de repo ("Other User Content" nakijken).
