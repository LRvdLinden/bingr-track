import SwiftUI
import StoreKit

/// Regels voor de beoordelingsvraag: de eerste keer 4 uur na het eerste gebruik op dit toestel, daarna hooguit een keer per week.
enum ReviewPolicy {
    static let firstDelay: TimeInterval = 4 * 3600
    static let repeatDelay: TimeInterval = 7 * 24 * 3600
    static let calmDelay: UInt64 = 6_000_000_000
    private static let firstUseKey = "bingrTrack.review.firstUse"
    private static let lastPromptKey = "bingrTrack.review.lastPrompt"

    /// Legt het eerste gebruik vast (eenmalig).
    static func recordFirstUse(defaults: UserDefaults = .standard, now: Date = Date()) {
        if defaults.object(forKey: firstUseKey) == nil { defaults.set(now, forKey: firstUseKey) }
    }

    static func isDue(defaults: UserDefaults = .standard, now: Date = Date()) -> Bool {
        guard let first = defaults.object(forKey: firstUseKey) as? Date, now.timeIntervalSince(first) >= firstDelay else { return false }
        if let last = defaults.object(forKey: lastPromptKey) as? Date { return now.timeIntervalSince(last) >= repeatDelay }
        return true
    }

    static func recordPrompt(defaults: UserDefaults = .standard, now: Date = Date()) {
        defaults.set(now, forKey: lastPromptKey)
    }
}

private struct ReviewPromptModifier: ViewModifier {
    @ObservedObject var shell: ShellModel
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.requestReview) private var requestReview

    /// Rustig moment: de app is actief, ingelogd met een gekozen profiel (dus niet bij inloggen, profielkeuze,
    /// pincode of Face ID-vergrendeling) en er is geen menu of bevestiging open.
    private var calm: Bool { scenePhase == .active && shell.isCalm }

    func body(content: Content) -> some View {
        content.task(id: calm) {
            guard calm, ReviewPolicy.isDue() else { return }
            // Pas een paar seconden na het openen, en alleen als het nog steeds rustig is.
            try? await Task.sleep(nanoseconds: ReviewPolicy.calmDelay)
            guard !Task.isCancelled, shell.isCalm, ReviewPolicy.isDue() else { return }
            ReviewPolicy.recordPrompt()
            requestReview()
        }
    }
}

extension View {
    func reviewPrompt(shell: ShellModel) -> some View { modifier(ReviewPromptModifier(shell: shell)) }
}
