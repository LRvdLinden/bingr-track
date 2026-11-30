import SwiftUI
import UIKit

/// Info-footer onderaan Instellingen: app-icoon, "Versie: x (build)" en "© huidig jaar BingrTrack".
struct AppInfoFooter: View {
    @ScaledMetric(relativeTo: .body) private var iconSize: CGFloat = 64

    private var info: [String: Any] { Bundle.main.infoDictionary ?? [:] }
    private var appName: String { info["CFBundleDisplayName"] as? String ?? info["CFBundleName"] as? String ?? "BingrTrack" }
    private var version: String { info["CFBundleShortVersionString"] as? String ?? "–" }
    private var build: String { info["CFBundleVersion"] as? String ?? "–" }
    /// String(...) voorkomt "2.026" door getalopmaak.
    private var year: String { String(Calendar.current.component(.year, from: .now)) }

    var body: some View {
        VStack(spacing: 10) {
            if let icon = UIImage(named: "AppIconDisplay") {
                Image(uiImage: icon)
                    .resizable().scaledToFit()
                    .frame(width: iconSize, height: iconSize)
                    .clipShape(RoundedRectangle(cornerRadius: iconSize * 0.2237, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: iconSize * 0.2237, style: .continuous)
                        .strokeBorder(.primary.opacity(0.08), lineWidth: 0.5))
                    .accessibilityHidden(true)
                    .padding(.bottom, 6)
            }
            // "Versie" komt uit de String Catalog (11 talen); de rest is verbatim.
            (Text("Versie") + Text(verbatim: ": \(version) (\(build))"))
            Text(verbatim: "© \(year) \(appName)")
        }
        .font(.subheadline)
        .foregroundStyle(Color(hex: 0x8d8d94))
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .padding(.vertical, 24)
        .accessibilityElement(children: .combine)
    }
}
