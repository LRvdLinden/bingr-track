"use strict";
/* Teksten van Bingr Track in Nederlands en Engels. t("sleutel", ...args): een tekst of een functie met argumenten. */
(function (root) {
  const nl = {
    today: "Vandaag", agenda: "Agenda", discover: "Ontdekken", lists: "Lijsten", settings: "Instellingen",
    nav: "Hoofdnavigatie", profileMenu: "Profielmenu", guest: "Gast",
    continueWatching: "VERDER KIJKEN", alsoContinue: "Ook verder kijken", continueInBingr: "Verder in Bingr", todayOut: "Vandaag uit",
    nothingToday: "Vandaag komt er niets nieuws uit van je series.", nothingContinue: "Je hebt geen series om verder te kijken. Begin met een serie en hij verschijnt hier.",
    minLeft: n => n + " min over", epsSeen: (a, b) => a + " van " + b + " afleveringen gezien", season: "Seizoen", episode: "Aflevering",
    demoTitle: "Voorbeeldgegevens", demoText: "Je ziet voorbeeldgegevens. Koppel Trakt om je eigen series, agenda en lijsten te zien.", linkTrakt: "Trakt koppelen",
    prevWeek: "Vorige week", nextWeek: "Volgende week", thisWeek: "Vandaag", noEpisodes: "Geen afleveringen op deze dag.", weekEmpty: "Deze week komen er geen afleveringen uit.",
    markSeen: "Markeer als gezien", markUnseen: "Markeer als niet gezien", seen: "Gezien",
    search: "Zoeken", searchPh: "Zoek series en films", trending: "Trending", popular: "Populair", movies: "Films", anticipated: "Verwacht", results: "Zoekresultaten", noResults: "Niets gevonden.",
    watchlist: "Kijklijst", history: "Geschiedenis", ratings: "Beoordelingen", stats: "Statistieken", myLists: "Mijn lijsten",
    inProgress: "Bezig met kijken", emptyWatchlist: "Je kijklijst is leeg. Voeg titels toe via Ontdekken.", emptyHistory: "Nog niets bekeken.", emptyRatings: "Je hebt nog niets beoordeeld.",
    emptyLists: "Je hebt nog geen eigen lijsten.", newList: "Nieuwe lijst", listName: "Naam van de lijst", create: "Maken", items: n => n + (n === 1 ? " titel" : " titels"),
    watchedOn: "Gezien op", ratedOn: "Beoordeeld", back: "Terug",
    statsHours: "Kijktijd", statsMovies: "Films gezien", statsShows: "Series gezien", statsEpisodes: "Afleveringen gezien", statsRatings: "Beoordelingen", statsFriends: "Vrienden",
    unitD: "d", unitH: "u", unitM: "min",
    account: "Bingr-account", connected: "Verbonden", notConnected: "Niet verbonden", trakt: "Trakt", linked: "Gekoppeld", notLinked: "Niet gekoppeld",
    sync: "Synchronisatie", justNow: "Zojuist", never: "Nog niet", syncNow: "Nu synchroniseren", pending: n => n + (n === 1 ? " wijziging wacht" : " wijzigingen wachten"),
    language: "Taal", auto: "Automatisch", discoverSection: "ONTDEKKEN",
    moreApps: "Meer apps van de ontwikkelaar", moreAppsSub: "Apps voor iPhone, iPad, Apple TV en Homey", view: "Bekijk",
    support: "Support", version: "Versie",
    login: "Inloggen bij Bingr", email: "E-mailadres", password: "Wachtwoord", logIn: "Inloggen", logOut: "Uitloggen", cancel: "Annuleren", close: "Sluiten",
    loginHelp: "Met je Bingr-account kun je wisselen tussen je Bingr-profielen. Je gegevens blijven bij Bingr en Trakt.",
    badLogin: "Controleer je Bingr-e-mailadres en wachtwoord.", sessionExpired: "Je Bingr-sessie is verlopen. Log opnieuw in.",
    traktSheetTitle: "Trakt", traktIntro: "Met Trakt zie je je eigen afleveringen, kijklijst, geschiedenis en beoordelingen. Wijzigingen in Track worden naar Trakt gestuurd.",
    traktLinkedText: "Je Trakt-account is gekoppeld aan dit profiel.", unlink: "Ontkoppelen", relink: "Koppel Trakt opnieuw om verder te synchroniseren.",
    traktUnavailable: "Trakt koppelen is in deze versie nog niet ingesteld.", traktAdmin: "Beheerder: maak een app op trakt.tv/oauth/applications met de redirect-URI’s https://track.bingr.online/ en bingrtrack://oauth/trakt, en zet het Client ID in de GitHub-variabele TRACK_TRAKT_CLIENT_ID. Zonder dat blijft Track bruikbaar met voorbeeldgegevens. Is je Bingr-account gekoppeld aan Trakt, log dan in met Bingr om via een koppelcode te koppelen.",
    deviceCode: "Voer deze code in op Trakt en geef toestemming.", openTrakt: "Open Trakt", codeExpired: "De koppelcode is verlopen. Probeer het opnieuw.", oauthDenied: "Trakt-toegang is niet verleend.", oauthFailed: "Koppelen met Trakt is niet gelukt.",
    linkedToast: "Trakt gekoppeld.", unlinkedToast: "Trakt ontkoppeld.", demoAction: "Voorbeeldgegevens: koppel Trakt om dit te bewaren.", viaBingr: "Trakt via Bingr",
    profileTitle: "Wie kijkt er?", otherProfiles: "Andere profielen", switchProfile: "Profiel wisselen", manageProfiles: "Profielen beheren", accountMenu: "Account", enterPin: "Pincode invoeren", wrongPin: "Onjuiste pincode.",
    tooMany: "Te veel foute pogingen. Probeer het later opnieuw.", noProfiles: "Open Bingr om je eerste profiel in te stellen.", loadingProfiles: "Profielen laden…", profilesFailed: "Bingr-profielen konden niet worden geladen.",
    loginToSwitch: "Log in bij Bingr om je profielen te gebruiken.", deleteDigit: "Wis laatste cijfer",
    addWatchlist: "Aan kijklijst", inWatchlist: "In kijklijst", rate: "Beoordeel", rated: "Beoordeeld", addToList: "Aan lijst toevoegen", chooseList: "Kies een lijst", addedToList: "Toegevoegd aan de lijst.",
    openInBingr: "Open in Bingr", nextEpisode: "Volgende aflevering", nothingNext: "Geen nieuwe aflevering om te kijken.", overviewMissing: "Geen beschrijving beschikbaar.", loading: "Laden…",
    loadFailed: "Laden mislukt. Controleer je verbinding.", retry: "Opnieuw proberen", offline: "Je bent offline. Je ziet de laatst opgehaalde gegevens.",
    movie: "Film", show: "Serie", ratingOf: "Je beoordeling", clearRating: "Beoordeling wissen", minutes: "min", shellNotice: "",
    continueGuest: "Doorgaan zonder account", notAired: "Deze aflevering is nog niet uitgekomen.", syncFailed: "Synchroniseren is niet gelukt.", syncDone: "Gesynchroniseerd.", demoBadge: "Voorbeeld"
  };
  const en = {
    today: "Today", agenda: "Calendar", discover: "Discover", lists: "Lists", settings: "Settings",
    nav: "Main navigation", profileMenu: "Profile menu", guest: "Guest",
    continueWatching: "CONTINUE WATCHING", alsoContinue: "Also continue", continueInBingr: "Continue in Bingr", todayOut: "Out today",
    nothingToday: "Nothing new from your shows today.", nothingContinue: "You have no shows to continue. Start a show and it will appear here.",
    minLeft: n => n + " min left", epsSeen: (a, b) => a + " of " + b + " episodes watched", season: "Season", episode: "Episode",
    demoTitle: "Sample data", demoText: "You are seeing sample data. Link Trakt to see your own shows, calendar and lists.", linkTrakt: "Link Trakt",
    prevWeek: "Previous week", nextWeek: "Next week", thisWeek: "Today", noEpisodes: "No episodes on this day.", weekEmpty: "No episodes are out this week.",
    markSeen: "Mark as watched", markUnseen: "Mark as not watched", seen: "Watched",
    search: "Search", searchPh: "Search shows and movies", trending: "Trending", popular: "Popular", movies: "Movies", anticipated: "Anticipated", results: "Search results", noResults: "Nothing found.",
    watchlist: "Watchlist", history: "History", ratings: "Ratings", stats: "Statistics", myLists: "My lists",
    inProgress: "In progress", emptyWatchlist: "Your watchlist is empty. Add titles from Discover.", emptyHistory: "Nothing watched yet.", emptyRatings: "You have not rated anything yet.",
    emptyLists: "You have no lists of your own yet.", newList: "New list", listName: "List name", create: "Create", items: n => n + (n === 1 ? " title" : " titles"),
    watchedOn: "Watched on", ratedOn: "Rated", back: "Back",
    statsHours: "Watch time", statsMovies: "Movies watched", statsShows: "Shows watched", statsEpisodes: "Episodes watched", statsRatings: "Ratings", statsFriends: "Friends",
    unitD: "d", unitH: "h", unitM: "min",
    account: "Bingr account", connected: "Connected", notConnected: "Not connected", trakt: "Trakt", linked: "Linked", notLinked: "Not linked",
    sync: "Sync", justNow: "Just now", never: "Not yet", syncNow: "Sync now", pending: n => n + (n === 1 ? " change waiting" : " changes waiting"),
    language: "Language", auto: "Automatic", discoverSection: "DISCOVER",
    moreApps: "More apps from the developer", moreAppsSub: "Apps for iPhone, iPad, Apple TV and Homey", view: "View",
    support: "Support", version: "Version",
    login: "Log in to Bingr", email: "Email address", password: "Password", logIn: "Log in", logOut: "Log out", cancel: "Cancel", close: "Close",
    loginHelp: "With your Bingr account you can switch between your Bingr profiles. Your data stays with Bingr and Trakt.",
    badLogin: "Check your Bingr email address and password.", sessionExpired: "Your Bingr session has expired. Log in again.",
    traktSheetTitle: "Trakt", traktIntro: "With Trakt you see your own episodes, watchlist, history and ratings. Changes made in Track are sent to Trakt.",
    traktLinkedText: "Your Trakt account is linked to this profile.", unlink: "Unlink", relink: "Link Trakt again to keep syncing.",
    traktUnavailable: "Linking Trakt is not set up in this version yet.", traktAdmin: "Admin: create an app at trakt.tv/oauth/applications with the redirect URIs https://track.bingr.online/ and bingrtrack://oauth/trakt, and set the Client ID in the GitHub variable TRACK_TRAKT_CLIENT_ID. Without it Track stays usable with sample data. If your Bingr account is linked to Trakt, log in with Bingr to link with a code.",
    deviceCode: "Enter this code on Trakt and grant access.", openTrakt: "Open Trakt", codeExpired: "The code has expired. Try again.", oauthDenied: "Trakt access was not granted.", oauthFailed: "Linking with Trakt failed.",
    linkedToast: "Trakt linked.", unlinkedToast: "Trakt unlinked.", demoAction: "Sample data: link Trakt to save this.", viaBingr: "Trakt via Bingr",
    profileTitle: "Who is watching?", otherProfiles: "Other profiles", switchProfile: "Switch profile", manageProfiles: "Manage profiles", accountMenu: "Account", enterPin: "Enter PIN", wrongPin: "Wrong PIN.",
    tooMany: "Too many wrong attempts. Try again later.", noProfiles: "Open Bingr to set up your first profile.", loadingProfiles: "Loading profiles…", profilesFailed: "Bingr profiles could not be loaded.",
    loginToSwitch: "Log in to Bingr to use your profiles.", deleteDigit: "Delete last digit",
    addWatchlist: "Add to watchlist", inWatchlist: "In watchlist", rate: "Rate", rated: "Rated", addToList: "Add to list", chooseList: "Choose a list", addedToList: "Added to the list.",
    openInBingr: "Open in Bingr", nextEpisode: "Next episode", nothingNext: "No new episode to watch.", overviewMissing: "No description available.", loading: "Loading…",
    loadFailed: "Loading failed. Check your connection.", retry: "Try again", offline: "You are offline. You see the last loaded data.",
    movie: "Movie", show: "Show", ratingOf: "Your rating", clearRating: "Clear rating", minutes: "min", shellNotice: "",
    continueGuest: "Continue without an account", notAired: "This episode has not aired yet.", syncFailed: "Sync failed.", syncDone: "Synced.", demoBadge: "Sample"
  };
  const tables = {nl, en};
  let lang = "nl";
  const setLang = l => { lang = tables[l] ? l : "nl"; };
  const t = (key, ...args) => {
    const v = tables[lang][key] ?? nl[key] ?? key;
    return typeof v === "function" ? v(...args) : v;
  };
  const api = {t, setLang, get lang() { return lang; }, tables};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TrackI18n = api;
})(typeof window !== "undefined" ? window : globalThis);
