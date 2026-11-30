import SwiftUI

private enum SettingsRoute: Hashable { case account }

/// Native tab Instellingen: Bingr-account, Trakt, Face ID, Synchronisatie, Meer apps van de ontwikkelaar, Support en Versie.
/// De gegevens komen uit de webapp (`ShellModel.state`); koppelen, ontkoppelen en Face ID lopen via opdrachten naar de webapp.
struct SettingsView: View {
    @EnvironmentObject private var shell: ShellModel
    @Environment(\.openURL) private var openURL
    @State private var path: [SettingsRoute] = []
    @State private var confirmUnlink = false

    private let surface = Color(hex: 0x161617)
    private let muted = Color(hex: 0x8d8d94)

    private var state: ShellState { shell.state }

    var body: some View {
        NavigationStack(path: $path) {
            VStack(spacing: 0) {
                header
                List {
                    Section {
                        NavigationLink(value: SettingsRoute.account) {
                            row("Bingr-account", value: state.signedIn ? "Verbonden" : "Niet ingelogd")
                        }
                        traktRow
                        faceIDRow
                        syncRow
                    }
                    .listRowBackground(surface)

                    Section {
                        MoreAppsCard()
                            .listRowInsets(EdgeInsets())
                            .listRowBackground(Color.clear)
                    } header: { Text("Ontdekken") }

                    Section {
                        Link(destination: URL(string: "https://support.bingr.online")!) {
                            HStack {
                                Text("Support").foregroundStyle(.white)
                                Spacer()
                                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(muted)
                            }
                        }
                        HStack {
                            Text("Versie").foregroundStyle(.white)
                            Spacer()
                            Text(verbatim: Self.versionText).foregroundStyle(muted)
                        }
                        .accessibilityElement(children: .combine)
                    }
                    .listRowBackground(surface)
                }
                .listStyle(.insetGrouped)
                .scrollContentBackground(.hidden)
            }
            .background(Color(hex: 0x090909).ignoresSafeArea())
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: SettingsRoute.self) { _ in
                AccountView().environmentObject(shell)
            }
        }
        .onChange(of: shell.openAccount) { open in
            guard open else { return }
            shell.openAccount = false
            if path.isEmpty { path = [.account] }
        }
        .confirmationDialog("Trakt ontkoppelen?", isPresented: $confirmUnlink, titleVisibility: .visible) {
            Button("Ontkoppelen", role: .destructive) { shell.command("traktUnlink") }
            Button("Annuleren", role: .cancel) {}
        }
    }

    private var header: some View {
        HStack {
            Text("Instellingen").font(.system(size: 34, weight: .heavy)).tracking(-1).foregroundStyle(.white)
                .accessibilityAddTraits(.isHeader)
            Spacer()
            ProfileMenuButton()
        }
        .padding(.horizontal, 20)
        .padding(.top, 6)
        .padding(.bottom, 4)
    }

    private func row(_ title: LocalizedStringKey, value: LocalizedStringKey) -> some View {
        HStack {
            Text(title).foregroundStyle(.white)
            Spacer()
            Text(value).foregroundStyle(muted)
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: Trakt

    private var traktRow: some View {
        Button {
            switch state.traktStatus {
            case .linked: confirmUnlink = true
            case .relink, .unlinked: if state.traktStatus == .relink || state.traktCanLink { shell.command("traktLink") }
            default: break
            }
        } label: {
            HStack {
                Text("Trakt").foregroundStyle(.white)
                Spacer()
                Text(traktValue).foregroundStyle(traktActionable ? Color(hex: 0xff6a72) : muted).multilineTextAlignment(.trailing)
            }
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityHint(Text(traktHint))
    }

    private var traktActionable: Bool {
        switch state.traktStatus {
        case .linked, .relink: return true
        case .unlinked: return state.traktCanLink
        default: return false
        }
    }

    private var traktValue: LocalizedStringKey {
        switch state.traktStatus {
        case .loading: return "Controleren…"
        case .unlinked: return state.traktCanLink ? "Koppelen" : "Niet beschikbaar"
        case .linked: return "Gekoppeld"
        case .relink: return "Opnieuw koppelen"
        case .bingr: return "Via Bingr gekoppeld"
        case .unavailable: return "Niet beschikbaar"
        }
    }

    private var traktHint: LocalizedStringKey {
        switch state.traktStatus {
        case .linked: return "Tik om Trakt te ontkoppelen"
        case .relink, .unlinked: return "Tik om Trakt te koppelen"
        default: return ""
        }
    }

    // MARK: Face ID

    private var faceIDRow: some View {
        let available = shell.faceIDAvailable
        let enabled = Binding<Bool>(
            get: { state.faceID ?? shell.faceIDStored },
            set: { shell.command("faceID", ["enable": $0]) })
        return Toggle(isOn: enabled) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Face ID").foregroundStyle(.white)
                if !available { Text("Niet beschikbaar op dit toestel").font(.footnote).foregroundStyle(muted) }
            }
        }
        .tint(Color(hex: 0xff454f))
        .disabled(!available || !state.signedIn)
    }

    // MARK: Synchronisatie

    private var syncRow: some View {
        Button { shell.command("sync") } label: {
            HStack {
                Text("Synchronisatie").foregroundStyle(.white)
                Spacer()
                syncValue.foregroundStyle(muted).multilineTextAlignment(.trailing)
            }
        }
        .buttonStyle(.plain)
        .disabled(!state.signedIn)
        .accessibilityElement(children: .combine)
        .accessibilityHint(Text("Tik om nu te synchroniseren"))
    }

    @ViewBuilder private var syncValue: some View {
        if state.pending > 0 {
            Text("\(state.pending) wachten")
        } else if !state.syncError.isEmpty {
            Text("Fout")
        } else if let date = state.lastSync {
            if abs(date.timeIntervalSinceNow) < 60 { Text("Zojuist") }
            else { Text(Self.relativeText(date)) }
        } else {
            Text("Nog niet")
        }
    }

    /// "5 minuten geleden" in de taal van het toestel (RelativeDateTimeFormatter volgt de apptaal).
    private static func relativeText(_ date: Date) -> String {
        let f = RelativeDateTimeFormatter()
        f.unitsStyle = .short
        return f.localizedString(for: date, relativeTo: Date())
    }

    static var versionText: String {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "?"
        let build = info?["CFBundleVersion"] as? String ?? "?"
        return "\(version) (\(build))"
    }
}

/// Account: de Bingr-account waarmee Track de profielen leest, het actieve profiel en uitloggen.
struct AccountView: View {
    @EnvironmentObject private var shell: ShellModel
    @Environment(\.openURL) private var openURL
    @State private var confirmSignOut = false

    var body: some View {
        List {
            Section {
                HStack {
                    Text("Bingr-account")
                    Spacer()
                    Group {
                        if !shell.state.account.isEmpty { Text(verbatim: shell.state.account) }
                        else if shell.state.signedIn { Text("Verbonden") }
                        else { Text("Niet ingelogd") }
                    }
                    .foregroundStyle(Color(hex: 0x8d8d94))
                }
                .accessibilityElement(children: .combine)
                if let profile = shell.state.profile {
                    HStack(spacing: 12) {
                        TrackAvatar(profile: profile, size: 30)
                        Text(profile.name)
                        Spacer()
                        Text("Profiel").foregroundStyle(Color(hex: 0x8d8d94))
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            .listRowBackground(Color(hex: 0x161617))
            Section {
                Button { shell.command("chooseProfile") } label: { Label("Profiel wisselen", systemImage: "person.2") }
                Button { openURL(URL(string: "https://bingr.online")!) } label: {
                    Label("Account beheren op bingr.online", systemImage: "safari")
                }
                if shell.state.signedIn {
                    Button(role: .destructive) { confirmSignOut = true } label: {
                        Label("Uitloggen", systemImage: "rectangle.portrait.and.arrow.right")
                    }
                }
            }
            .listRowBackground(Color(hex: 0x161617))
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Color(hex: 0x090909).ignoresSafeArea())
        .navigationTitle(Text("Account"))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.visible, for: .navigationBar)
        .confirmationDialog("Uitloggen bij Bingr op dit toestel?", isPresented: $confirmSignOut, titleVisibility: .visible) {
            Button("Uitloggen", role: .destructive) { shell.command("logout") }
            Button("Annuleren", role: .cancel) {}
        }
    }
}
