import SwiftUI

/// Huisstijl van de ontwikkelaar: accentblauw, inkt, vlak, lijn en gedempte tekst (de app is altijd donker).
enum LRBrand {
    /// De kaart linkt naar de App Store, nooit naar de eigen website van de ontwikkelaar (geen domein in de app).
    static let url = URL(string: "https://apps.apple.com/nl/app/bingr/id6821401598")!
    static let accent = Color(hex: 0x8A9DFF)
    static let onAccent = Color(hex: 0x0D1018)
    static let muted = Color(hex: 0x98A0B3)
    static let surface = Color(hex: 0x161B27)
    static let line = Color(hex: 0x262D3D)
    /// De logotegel is altijd donker, met de blauwe stip.
    static let logoTile = Color(red: 0x12 / 255, green: 0x17 / 255, blue: 0x26 / 255)
    static let logoDot = Color(red: 0x4C / 255, green: 0x6B / 255, blue: 0xFF / 255)
}

/// Het "LR"-logo van de ontwikkelaar, natief getekend (ontwerpraster 512 × 512).
struct LRLogo: View {
    var size: CGFloat = 60

    var body: some View {
        Canvas { ctx, canvas in
            let s = canvas.width / 512
            func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * s, y: y * s) }

            ctx.fill(Path(roundedRect: CGRect(origin: .zero, size: canvas), cornerRadius: 116 * s, style: .continuous),
                     with: .color(LRBrand.logoTile))

            var letters = Path()
            // L
            letters.move(to: p(132, 146)); letters.addLine(to: p(132, 370)); letters.addLine(to: p(232, 370))
            // R: stam en boog
            letters.move(to: p(292, 370)); letters.addLine(to: p(292, 146)); letters.addLine(to: p(340, 146))
            letters.addArc(center: p(340, 208), radius: 62 * s, startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: false)
            letters.addLine(to: p(292, 270))
            // R: poot
            letters.move(to: p(338, 270)); letters.addLine(to: p(390, 370))
            ctx.stroke(letters, with: .color(.white),
                       style: StrokeStyle(lineWidth: 46 * s, lineCap: .round, lineJoin: .round))

            let dot = Path(ellipseIn: CGRect(x: (404 - 34) * s, y: (126 - 34) * s, width: 68 * s, height: 68 * s))
            ctx.fill(dot, with: .color(LRBrand.logoDot))
            ctx.stroke(dot, with: .color(LRBrand.logoTile), lineWidth: 14 * s)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// Kaart "Meer apps van de ontwikkelaar" (zelfde als in Bingr): LR-logo, titel, ondertitel en de knop "Bekijk".
/// De hele kaart is één link naar de App Store (zie LRBrand.url).
struct MoreAppsCard: View {
    @ScaledMetric(relativeTo: .body) private var logoSize: CGFloat = 60

    var body: some View {
        Link(destination: LRBrand.url) { content }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text("Meer apps van de ontwikkelaar") + Text(". ") + Text("Apps voor iPhone, iPad, Apple TV en Homey"))
            .accessibilityAddTraits(.isLink)
    }

    private var content: some View {
        HStack(spacing: 14) {
            LRLogo(size: logoSize)
                .overlay(RoundedRectangle(cornerRadius: logoSize * 116 / 512, style: .continuous)
                    .strokeBorder(LRBrand.line, lineWidth: 1))
            VStack(alignment: .leading, spacing: 3) {
                Text("Meer apps van de ontwikkelaar")
                    .font(.headline)
                    .foregroundStyle(LRBrand.accent)
                    .fixedSize(horizontal: false, vertical: true)
                Text("Apps voor iPhone, iPad, Apple TV en Homey")
                    .font(.subheadline)
                    .foregroundStyle(LRBrand.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 8)
            Text("Bekijk")
                .font(.subheadline.weight(.bold))
                .foregroundStyle(LRBrand.onAccent)
                .lineLimit(1)
                .padding(.horizontal, 14).padding(.vertical, 6)
                .background(LRBrand.accent, in: Capsule())
        }
        .padding(16)
        .background(LRBrand.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(LRBrand.line, lineWidth: 1))
        .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
}
