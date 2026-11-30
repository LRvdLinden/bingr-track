import SwiftUI
import StoreKit
import WebKit

/// Hangt de ene gedeelde WKWebView in het scherm van de tab die nu zichtbaar is.
/// Alle webtabs delen één webweergave; de tab bepaalt alleen de hash (#vandaag, #agenda, #ontdekken, #lijsten).
final class WebContainer: UIView {
    var web: WKWebView?

    override func didMoveToWindow() {
        super.didMoveToWindow()
        attach()
    }

    func attach() {
        guard let web, window != nil, web.superview !== self else { return }
        web.removeFromSuperview()
        web.frame = bounds
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addSubview(web)
    }
}

struct WebHost: UIViewRepresentable {
    let web: WKWebView

    func makeUIView(context: Context) -> WebContainer {
        let container = WebContainer()
        container.backgroundColor = .black
        container.web = web
        return container
    }

    func updateUIView(_ container: WebContainer, context: Context) {
        container.web = web
        container.attach()
    }
}

/// Op iOS 26 en nieuwer tekent het systeem de tabbalk als Liquid Glass; daarvoor krijgt hij een Material-achtergrond,
/// zodat de webinhoud er netjes onderdoor schuift.
private struct TabBarBackground: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) {
            content
        } else {
            content
                .toolbarBackground(.ultraThinMaterial, for: .tabBar)
                .toolbarBackground(.visible, for: .tabBar)
        }
    }
}

struct RootView: View {
    @EnvironmentObject private var shell: ShellModel
    let web: WKWebView

    var body: some View {
        TabView(selection: $shell.selected) {
            ForEach(ShellTab.allCases) { tab in
                content(for: tab)
                    .tabItem { Label(tab.title, systemImage: tab.symbol) }
                    .tag(tab)
            }
        }
        .tint(Color(hex: 0xE50914))
        .background(Color.black.ignoresSafeArea())
        .onChange(of: shell.selected) { tab in shell.userSelected(tab) }
        .reviewPrompt(shell: shell)
    }

    @ViewBuilder private func content(for tab: ShellTab) -> some View {
        Group {
            if tab == .instellingen {
                SettingsView()
            } else {
                ZStack(alignment: .topTrailing) {
                    WebHost(web: web).ignoresSafeArea(.container)
                    // De webapp verbergt in schilmodus zijn eigen profielknop; deze native knop komt ervoor in de plaats.
                    ProfileMenuButton()
                        .padding(.trailing, 20)
                        .padding(.top, 6)
                        .opacity(shell.showTabBar ? 1 : 0)
                        .allowsHitTesting(shell.showTabBar)
                }
            }
        }
        .toolbar(shell.showTabBar ? .visible : .hidden, for: .tabBar)
        .modifier(TabBarBackground())
    }
}
