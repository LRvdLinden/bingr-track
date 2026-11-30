import SwiftUI
import UIKit

/// De vijf tabs van de native schil. De eerste vier tonen de webapp (via `#<web>` in de WKWebView), Instellingen is native.
enum ShellTab: String, CaseIterable, Identifiable {
    case vandaag, agenda, ontdekken, lijsten, instellingen

    var id: String { rawValue }
    var webHash: String? { self == .instellingen ? nil : "#" + rawValue }
    var symbol: String {
        switch self {
        case .vandaag: return "house"
        case .agenda: return "calendar"
        case .ontdekken: return "safari"
        case .lijsten: return "list.bullet"
        case .instellingen: return "gearshape"
        }
    }
    var title: LocalizedStringKey {
        switch self {
        case .vandaag: return "Vandaag"
        case .agenda: return "Agenda"
        case .ontdekken: return "Ontdekken"
        case .lijsten: return "Lijsten"
        case .instellingen: return "Instellingen"
        }
    }
}

/// Een Bingr-profiel zoals de webapp het meldt (de webapp is de bron: Track kent geen eigen lokale profielen).
struct ShellProfile: Identifiable, Equatable {
    let id: String
    let name: String
    let emoji: String
    let colorIndex: Int
    /// Gebundelde kinderavatar, bv. `avatars/kid03.png`
    let image: String?
    /// JPEG-gegevens van een profielfoto
    let photo: Data?
    let kids: Bool
    let locked: Bool
}

enum ShellTraktStatus: String {
    case loading, unlinked, linked, relink, bingr, unavailable
}

/// Wat de webapp over zichzelf meldt via `{type:'state', ...}` (zie README, "iOS-schil").
struct ShellState: Equatable {
    var signedIn = false
    var account = ""
    var profile: ShellProfile?
    var profiles: [ShellProfile] = []
    var traktStatus: ShellTraktStatus = .unavailable
    var traktUser = ""
    var traktCanLink = false
    var faceID: Bool?
    var lastSync: Date?
    var pending = 0
    var syncError = ""
}

/// Toestand van de native schil: gekozen tab, de gemelde webstaat en de opdrachten naar de webapp.
final class ShellModel: ObservableObject {
    @Published var selected: ShellTab = .vandaag
    @Published private(set) var state = ShellState()
    /// Pas na het eerste bericht van de webapp bekend; tot dan staat de tabbalk er gewoon.
    @Published private(set) var hasState = false
    /// Eenmalig: de rij Account in Instellingen openen (vanuit het profielmenu)
    @Published var openAccount = false

    private let vault = FaceIDVault()
    /// Face ID op dit toestel (eenmalig bepaald)
    lazy var faceIDAvailable: Bool = vault.available
    /// Lokale voorkeur voor Face ID, zolang de webapp nog geen eigen waarde heeft gemeld
    var faceIDStored: Bool { vault.enabled }

    /// Wordt door de brug gezet: stuurt een opdracht naar `window.shellCommand`.
    var sendCommand: (([String: Any]) -> Void)?
    /// Wordt door de brug gezet: zet de hash in de webweergave.
    var setHash: ((String) -> Void)?

    /// Zonder profiel (inloggen, "Wie kijkt er?", pincode) staat de tabbalk uit.
    var showTabBar: Bool { !hasState || state.profile != nil }
    /// Rustig moment voor de beoordelingsvraag: ingelogd met een gekozen profiel.
    var isCalm: Bool { hasState && state.profile != nil }

    func select(_ tab: ShellTab) {
        selected = tab
    }

    /// Gebruiker kiest een tab in de balk
    func userSelected(_ tab: ShellTab) {
        if let hash = tab.webHash { setHash?(hash) }
    }

    func command(_ name: String, _ extra: [String: Any] = [:]) {
        var body = extra
        body["cmd"] = name
        sendCommand?(body)
    }

    // MARK: Berichten van de webapp

    func handle(_ body: [String: Any]) {
        switch body["type"] as? String {
        case "tab":
            if let id = body["id"] as? String, let tab = ShellTab(rawValue: id), tab != .instellingen, tab != selected {
                selected = tab
            }
        case "state":
            apply(body)
        default:
            break
        }
    }

    private func apply(_ body: [String: Any]) {
        var next = ShellState()
        next.signedIn = body["signedIn"] as? Bool ?? false
        next.account = Self.text(body["account"], 120)
        next.profile = Self.profile(body["profile"])
        next.profiles = (body["profiles"] as? [Any] ?? []).prefix(20).compactMap { Self.profile($0) }
        if let trakt = body["trakt"] as? [String: Any] {
            next.traktStatus = (trakt["status"] as? String).flatMap(ShellTraktStatus.init) ?? .unavailable
            next.traktUser = Self.text(trakt["username"], 80)
            next.traktCanLink = trakt["canLink"] as? Bool ?? false
        }
        next.faceID = (body["faceID"] as? [String: Any])?["enabled"] as? Bool
        if let sync = body["sync"] as? [String: Any] {
            if let millis = (sync["lastSync"] as? NSNumber)?.doubleValue, millis > 0 {
                next.lastSync = Date(timeIntervalSince1970: millis / 1000)
            }
            next.pending = max(0, min(10_000, (sync["pending"] as? NSNumber)?.intValue ?? 0))
            next.syncError = Self.text(sync["error"], 160)
        }
        hasState = true
        if next != state { state = next }
    }

    private static func text(_ value: Any?, _ limit: Int) -> String {
        guard let raw = value as? String else { return "" }
        return String(raw.trimmingCharacters(in: .whitespacesAndNewlines).prefix(limit))
    }

    private static func profile(_ value: Any?) -> ShellProfile? {
        guard let item = value as? [String: Any], let id = item["id"] as? String, id.count <= 64 else { return nil }
        let name = text(item["name"], 60)
        guard !name.isEmpty else { return nil }
        var image: String?
        if let raw = item["image"] as? String, raw.range(of: "^avatars/kid[0-9]{2}\\.png$", options: .regularExpression) != nil {
            image = raw
        }
        var photo: Data?
        if let raw = item["photo"] as? String, raw.hasPrefix("data:image/jpeg;base64,"), raw.count <= 2_000_000,
           let data = Data(base64Encoded: String(raw.dropFirst("data:image/jpeg;base64,".count))),
           data.starts(with: [0xff, 0xd8, 0xff]) {
            photo = data
        }
        let color = (item["color"] as? NSNumber)?.intValue ?? 0
        return ShellProfile(id: id, name: name, emoji: text(item["emoji"], 8), colorIndex: ((color % 10) + 10) % 10,
                            image: image, photo: photo, kids: item["kids"] as? Bool ?? false,
                            locked: item["locked"] as? Bool ?? false)
    }
}
