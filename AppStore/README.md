# BingrTrack: App Store Connect-pakket 1.0.0 (build 13)

Alles voor App Store Connect voor **BingrTrack** (`nl.lrvdlinden.bingrtrack`) op iPhone en iPad. Niets hiervan is gepubliceerd: uploaden doet Léon zelf.

## Inhoud
| Map / bestand | Wat |
|---|---|
| `app-info.md` | algemene info, categorie, content rights, leeftijdsclassificatie, privacylabel, toegankelijkheid |
| `metadata/` | teksten per taal (fastlane-deliver-indeling): `nl-NL/`, `en-US/`, copyright en categorie |
| `metadata/privacy/` | privacytekst NL/EN (samenvatting) |
| `metadata/review_information/` | `notes.txt` (Engels, voor App Review > Notes), `notes-nl.txt` (alleen ter referentie), contact en demo-account (alleen TODO's) |
| `screenshots/<taal>/` | `iphone-6.3` (1206x2622), `iphone-6.1` (1179x2556), `ipad-13` (2064x2752); 6 per apparaat en taal |
| `generator/` | bron van de afbeeldingen (`render.py`); opnieuw maken: `python3 AppStore/generator/render.py` |

Header- en zoekresultaatafbeeldingen en app-previews zijn niet gemaakt (niet gevraagd). Geen Mac-, Apple TV- of Watch-schermen: de app is er niet voor.

## Talen van de afbeeldingen
De app heeft 11 talen; de afbeeldingen zijn er in **nl-NL** en **en-US** (standaard van de skill bij meer dan twee talen). Metadata altijd NL en EN.

## Screenshots (volgorde)
1 Welkom (onboarding) · 2 Vandaag · 3 Agenda · 4 Ontdekken · 5 Lijsten · 6 Beoordelingen op een titelpagina

**Het zijn getrouwe nabouw, geen simulatoropnames.** De webapp (`web/`) draait lokaal in headless Chromium op het native schermformaat met een nagebootste backend en voorbeeldgegevens (zoals `test/web_smoke.py`); statusbalk, tabbalk en profielknop van de schil zijn eroverheen getekend, daarna volgt de mockup op Bingr-rood (#E50914). Alle titels en kaarten zijn verzonnen en zelfgetekend (gradienten): geen posters of afbeeldingen van Trakt/TMDB, geen echte titels, geen Trakt-logo. De scores in het beoordelingenscherm zijn voorbeeldwaarden uit de testgegevens. De demobanner van de testmodus is verborgen. Simulatoropnames kunnen later in dezelfde mappen komen.

## Uploadlijst
1. App Store Connect > nieuw app-record BingrTrack (`nl.lrvdlinden.bingrtrack`), versie **1.0.0**, build 13.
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
- Code: TMDB-bronvermelding in de app en `PrivacyInfo.xcprivacy` toevoegen in een volgende build.
