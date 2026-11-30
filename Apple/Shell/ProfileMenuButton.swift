import SwiftUI
import UIKit

/// Kleurenpaletten van de profielavatars, gelijk aan `.avatar-0` … `.avatar-9` in web/track.css.
private let avatarPalette: [(UInt32, UInt32)] = [
    (0xe50914, 0x7a0008), (0x2563eb, 0x1e1b4b), (0x10b981, 0x064e3b), (0xa855f7, 0x3b0764), (0xf59e0b, 0x9a3412),
    (0xec4899, 0x831843), (0x0891b2, 0x164e63), (0x4f46e5, 0x312e81), (0x84cc16, 0x365314), (0x64748b, 0x1e293b)
]

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

/// Ronde profielavatar: foto, gebundelde kinderavatar of emoji op een verloop. Zonder profiel een neutrale cirkel.
struct TrackAvatar: View {
    let profile: ShellProfile?
    let size: CGFloat

    var body: some View {
        ZStack {
            if let profile {
                let colors = avatarPalette[profile.colorIndex]
                Circle().fill(LinearGradient(colors: [Color(hex: colors.0), Color(hex: colors.1)],
                                             startPoint: .topLeading, endPoint: .bottomTrailing))
                if let photo = profile.photo, let image = UIImage(data: photo) {
                    Image(uiImage: image).resizable().scaledToFill().frame(width: size, height: size).clipShape(Circle())
                } else if let file = profile.image, let image = Self.bundled(file) {
                    Image(uiImage: image).resizable().scaledToFill().frame(width: size, height: size).clipShape(Circle())
                } else {
                    Text(profile.emoji.isEmpty ? String(profile.name.prefix(1)).uppercased() : profile.emoji)
                        .font(.system(size: size * 0.46, weight: .bold)).foregroundStyle(.white)
                }
            } else {
                Circle().fill(Color(hex: 0x2a2a2e))
                Image(systemName: "person.fill").font(.system(size: size * 0.46)).foregroundStyle(Color(hex: 0x8d8d94))
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .accessibilityHidden(true)
    }

    private static func bundled(_ path: String) -> UIImage? {
        let name = (path as NSString).lastPathComponent
        guard let url = Bundle.main.url(forResource: (name as NSString).deletingPathExtension, withExtension: "png",
                                        subdirectory: "web/avatars") else { return nil }
        return UIImage(contentsOfFile: url.path)
    }
}

/// Avatar als afbeelding voor in een systeemmenu: daar passen alleen `Image`s.
@MainActor
enum ProfileMenuImage {
    private static var cache: [String: Image] = [:]

    static func image(for profile: ShellProfile) -> Image {
        let key = "\(profile.id)|\(profile.colorIndex)|\(profile.emoji)|\(profile.photo?.count ?? 0)|\(profile.image ?? "")"
        if let hit = cache[key] { return hit }
        let renderer = ImageRenderer(content: TrackAvatar(profile: profile, size: 24))
        renderer.scale = 3
        guard let ui = renderer.uiImage else { return Image(systemName: "person.crop.circle") }
        let image = Image(uiImage: ui.withRenderingMode(.alwaysOriginal)).renderingMode(.original)
        cache[key] = image
        return image
    }
}

/// Profielwissel rechtsboven, opzet als `ProfileMenuButton` in Bingr: avatar van 30 pt met een vet chevron.down van 11 pt,
/// 34 pt hoog, geen capsule. Het menu toont de andere profielen, Profiel wisselen, Profielen beheren, Instellingen,
/// Account, Support en Uitloggen. Profielen en account komen uit de webapp (Bingr-account); de acties gaan daar naartoe.
struct ProfileMenuButton: View {
    @EnvironmentObject private var shell: ShellModel
    @Environment(\.openURL) private var openURL
    @State private var confirmSignOut = false

    private var others: [ShellProfile] { shell.state.profiles.filter { $0.id != shell.state.profile?.id } }

    var body: some View {
        Menu {
            if !others.isEmpty {
                Section {
                    ForEach(others) { profile in
                        Button { shell.command("switchProfile", ["id": profile.id]) } label: {
                            Label { Text(profile.name) } icon: { ProfileMenuImage.image(for: profile) }
                        }
                    }
                }
            }
            Section {
                Button { shell.command("chooseProfile") } label: {
                    Label("Profiel wisselen", systemImage: "person.2")
                }
                Button { openURL(URL(string: "https://bingr.online")!) } label: {
                    Label("Profielen beheren", systemImage: "pencil")
                }
                Button { shell.select(.instellingen) } label: {
                    Label("Instellingen", systemImage: "gearshape")
                }
                Button {
                    shell.select(.instellingen)
                    shell.openAccount = true
                } label: {
                    Label("Account", systemImage: "person.crop.circle")
                }
                Button { openURL(URL(string: "https://support.bingr.online")!) } label: {
                    Label("Support", systemImage: "questionmark.circle")
                }
            }
            if shell.state.signedIn {
                Section {
                    Button(role: .destructive) { confirmSignOut = true } label: {
                        Label("Uitloggen", systemImage: "rectangle.portrait.and.arrow.right")
                    }
                }
            }
        } label: {
            HStack(spacing: 5) {
                TrackAvatar(profile: shell.state.profile, size: 30)
                Image(systemName: "chevron.down").font(.system(size: 11, weight: .bold)).foregroundStyle(.white)
            }
            .frame(height: 34)
            .contentShape(Rectangle())
        }
        .menuStyle(.button)
        .buttonStyle(.plain)
        .menuIndicator(.hidden)
        .fixedSize()
        .accessibilityLabel(Text("Profielmenu"))
        .accessibilityValue(Text(shell.state.profile?.name ?? ""))
        .confirmationDialog("Uitloggen bij Bingr op dit toestel?", isPresented: $confirmSignOut, titleVisibility: .visible) {
            Button("Uitloggen", role: .destructive) { shell.command("logout") }
            Button("Annuleren", role: .cancel) {}
        }
    }
}
