# Synchroniseren met Bingr en Trakt: gelijktijdige schrijvers

Track schrijft naar twee plekken: het Bingr-profiel (`bingr.js`, via `device-auth`) en Trakt (`trakt-core.js`). Dit document beschrijft hoe gelijktijdige
wijzigingen (andere apparaten, meerdere tabbladen) veilig blijven. Tests: `test/bingr.test.js` en het einde van `test/trakt-core.test.js`.

## Contract met device-auth

- `get_state` geeft per sectie `rev` (teller of versie-token).
- `put_state` accepteert optioneel `base_rev`. Wijkt die af, dan antwoordt de server `409 {error:"conflict", rev, data}` en schrijft niets.
- `patch_state` `{section, ops:[{op:"set"|"remove", field, id, value?, at}]}` voegt server-side per id samen. `field` is `myList`, `watched` of `progress`
  (`value` = het lijstitem, `at` = ISO-tijd voor het tombstone in `removed.<field>`). **Aanname:** `field` hoort bij het contract; de server-kant moet dit veld kennen.
  Een geslaagd antwoord bevat `ok:true` of `rev`; zonder die velden behandelt de client het als onbekend en valt terug.
- Aanbevolen: de server geeft `serverTime` (ms of ISO) mee in elk antwoord en zet `Date`, `Retry-After` in `Access-Control-Expose-Headers`
  (zonder dat kan de browser die kopregels niet lezen).

## Schrijfpad (`mutate` in bingr.js)

1. `get_state` (sectie + `catalogmeta`), wijziging berekenen met de bestaande pure functies (`myListEdit`, `btvEdit`).
2. Lijstwijzigingen per id (Mijn lijst, BingrTV-keuzes): `patch_state` met ops uit het verschil tussen oude en nieuwe sectie.
3. Andere secties (`connections` voor Trakt-tokens) en terugval: `put_state` met `base_rev` als de server een `rev` gaf. Bij 409: opnieuw lezen en opnieuw
   toepassen, maximaal 3 rondes; daarna blijft de wijziging in de wachtrij (tijdelijke fout).
4. **Server kent het nog niet:** `patch_state` geeft 400/404/405 of `unknown_action` (of een antwoord zonder `ok`/`rev`): de client onthoudt dat voor deze sessie
   en schrijft met `put_state` zoals voorheen (zonder `base_rev` als er geen `rev` is). Geen `rev` in `get_state` = geen conflictbescherming, zoals vroeger.

## Wachtrij en tabbladen

- De wachtrij (`track.bingr.mylistq`) staat in gedeelde opslag. Eén flush tegelijk over tabbladen: `navigator.locks` (wacht maximaal 20 s), anders een korte
  lease in de opslag met controle na het schrijven (`createTabLock` in logic.js). Elke ronde leest de wachtrij opnieuw, dus wat een ander tabblad afwerkte, wordt niet herhaald.
- `BroadcastChannel` (anders `storage`-events) meldt wijzigingen; de app toont dan de openstaande acties opnieuw en probeert ze af te werken (`onQueueChange`).
- `trakt-core.js`: elke engine houdt een eigen in-memory wachtrij, maar voegt die bij elke bewaring en flush samen met de kluis (`reloadQueue`): wat elders is bijgekomen
  komt erbij, wat elders is afgehandeld valt weg, bij hetzelfde `key` wint de nieuwste. Verzenden gaat onder dezelfde lock (`deps.tabLock`, niet wachten).

## Tijdelijke fouten

408, 425, 429, 409 (na 3 rondes), 5xx en geen verbinding zijn tijdelijk: de wijziging blijft staan en wordt later opnieuw geprobeerd, met `Retry-After` als de server
die geeft (maximaal 1 uur; tot dan geen nieuwe pogingen), anders 5 s, 10 s, 20 s … tot 15 minuten. Een expliciete aanroep (online, terug in de app, nieuwe wijziging)
probeert direct, behalve binnen een `Retry-After`. 401 stopt de ronde zonder iets te verliezen. Alleen andere 4xx (de server weigert het definitief) vallen weg, maar tellen mee als verlies.

## Tijdstempels

`at` bepaalt conflicten (tombstones, `updatedAt`). `createClock` (logic.js) leest de servertijd uit het veld `serverTime` of de `Date`-kopregel van elk antwoord, houdt de afwijking
bij en geeft nooit een tijd terug die eerder is dan de vorige of meer dan een minuut in de toekomst van de server. Een actie zonder bekende afwijking krijgt die bij het afwerken alsnog.
Wijkt de klok meer dan 5 minuten af, dan meldt `clockSkew()` de afwijking (alleen vastgelegd, geen melding aan de gebruiker). Bij een server die noch `serverTime` noch een leesbare `Date` geeft, blijft het de lokale klok.

## Verlies melden

Wijzigingen die niet gesynchroniseerd kunnen worden, worden geteld en niet stil weggegooid: Bingr-wachtrij boven 200, definitief geweigerde acties; Trakt-wachtrij boven 500, ouder dan
14 dagen, boven 60 kB of door Trakt definitief geweigerd. De app toont eenmalig "n wijzigingen konden niet worden gesynchroniseerd" (`syncLost`, 11 talen; `bingr.takeLost()` en `engine.takeLost()`).

## Bekende grenzen

- Zonder server-ondersteuning (geen `rev`/`patch_state`) blijft een race tussen twee apparaten mogelijk, zoals in README beschreven.
- De lease-terugval zonder `navigator.locks` is geen echte mutex; twee tabbladen in exact hetzelfde moment kunnen beide winnen. Dubbel toepassen is veilig: de bewerkingen zijn idempotent.
