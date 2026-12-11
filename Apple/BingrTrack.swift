import SwiftUI
import WebKit
import CommonCrypto
import Security
import LocalAuthentication

@main
struct BingrTrackApp: App {
    @StateObject private var bridge = TrackBridge()
    @Environment(\.scenePhase) private var scenePhase

    init() { ReviewPolicy.recordFirstUse() }

    var body: some Scene {
        WindowGroup {
            // Native tabbalk (op iOS 26 en nieuwer als Liquid Glass) om de webapp; Instellingen is native.
            RootView(web: bridge.makeWebView())
                .environmentObject(bridge.shell)
                .preferredColorScheme(.dark)
                .onChange(of: scenePhase) { phase in
                    if phase == .active { bridge.shell.command("state") }
                }
        }
    }
}

final class TrackBridge: NSObject, ObservableObject, WKScriptMessageHandler, WKNavigationDelegate {
    weak var view: WKWebView?
    private var sharedWebView: WKWebView?
    private let vault = FaceIDVault()
    let shell = ShellModel()

    override init() {
        super.init()
        shell.sendCommand = { [weak self] command in self?.send(command: command) }
        shell.setHash = { [weak self] hash in self?.setHash(hash) }
    }

    /// De ene webweergave van de app (de webapp uit de bundel, met `?shell=ios`); wordt één keer gemaakt.
    func makeWebView() -> WKWebView {
        if let sharedWebView { return sharedWebView }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        // `track` is het bestaande verzoek/antwoord-kanaal, `bingr` het kanaal van de schil ({type:'tab'|'state'|'profileMenu'}).
        config.userContentController.add(self, name: "track")
        config.userContentController.add(self, name: "bingr")
        // Staat `?shell=ios` er niet in de URL (loadFileURL kan de query laten vallen), dan zet dit script hem erbij.
        let script = WKUserScript(source: """
            try { if (!/[?&]shell=ios/.test(location.search)) history.replaceState(null, '', location.pathname + '?shell=ios' + location.hash); } catch (e) {}
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        config.userContentController.addUserScript(script)
        let view = WKWebView(frame: .zero, configuration: config)
        view.isOpaque = false
        view.backgroundColor = .black
        view.scrollView.backgroundColor = .black
        // De webapp laat zelf ruimte voor de tabbalk en de safe area (viewport-fit=cover, --shell-tabbar-h).
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.navigationDelegate = self
        self.view = view
        sharedWebView = view
        if let file = Bundle.main.url(forResource: "app", withExtension: "html", subdirectory: "web") {
            var parts = URLComponents(url: file, resolvingAgainstBaseURL: false)
            parts?.queryItems = [URLQueryItem(name: "shell", value: "ios")]
            view.loadFileURL(parts?.url ?? file, allowingReadAccessTo: file.deletingLastPathComponent())
        }
        return view
    }

    /// Opdracht van de schil naar de webapp: `window.shellCommand({cmd, ...})` (bestaat de functie niet, dan gebeurt er niets).
    private func send(command: [String: Any]) {
        view?.callAsyncJavaScript("if (window.shellCommand) window.shellCommand(command)", arguments: ["command": command],
                                   in: nil, in: .page, completionHandler: nil)
    }

    private func setHash(_ hash: String) {
        guard ["#vandaag", "#agenda", "#ontdekken", "#lijsten"].contains(hash) else { return }
        view?.callAsyncJavaScript("if (location.hash !== hash) location.hash = hash", arguments: ["hash": hash],
                                   in: nil, in: .page, completionHandler: nil)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        shell.command("state")
    }

    private var config: [String: String] {
        ["url": setting("BingrURL"), "key": setting("BingrPublishableKey"), "trakt": setting("TraktClientID")]
    }

    private func setting(_ name: String) -> String {
        (Bundle.main.object(forInfoDictionaryKey: name) as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    func invoke(_ function: String, _ arguments: [Any]) {
        view?.callAsyncJavaScript("window." + function + "(...values)", arguments: ["values": arguments],
                                   in: nil, in: .page, completionHandler: nil)
    }

    /// Wat `open` in de browser mag openen: bingr.online, IMDb, TMDB en van Trakt alleen de aanmeld- en activeerpagina (https://trakt.tv/auth/join en /activate).
    private static func isOpenAllowed(_ url: URL) -> Bool {
        let host = url.host ?? ""
        if host == "trakt.tv" { return ["/auth/join", "/activate"].contains(url.path) }
        return ["bingr.online", "www.imdb.com", "www.themoviedb.org"].contains(host)
    }

    private func reply(_ id: Int, _ value: Any) {
        invoke("reply", [id, ["value": value]])
    }

    private func fail(_ id: Int) {
        invoke("reply", [id, ["error": "De aanvraag kon niet worden uitgevoerd."]])
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.isFileURL == true ? .allow : .cancel)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any] else { return }
        if body["type"] is String {
            // Bericht van de schil-kant van de webapp: tab, state of profileMenu (het profielmenu tekent de app zelf).
            shell.handle(body)
            return
        }
        guard let id = body["id"] as? Int, let action = body["action"] as? String else { return }
        switch action {
        case "config":
            var values: [String: Any] = config
            values["faceID"] = vault.available
            values["faceIDEnabled"] = vault.enabled
            values["prefs"] = Self.storedPrefs()
            reply(id, values)
        case "setPref":
            // De webweergave bewaart niets tussen starts (niet-persistente opslag); deze twee vlaggen wel, native.
            guard let key = body["key"] as? String, Self.persistedPrefs.contains(key) else { fail(id); return }
            let value = (body["value"] as? String).map { String($0.prefix(200)) } ?? ""
            if value.isEmpty { UserDefaults.standard.removeObject(forKey: Self.prefPrefix + key) }
            else { UserDefaults.standard.set(value, forKey: Self.prefPrefix + key) }
            reply(id, true)
        case "open":
            guard let raw = body["url"] as? String, let url = URL(string: raw), url.scheme == "https",
                  Self.isOpenAllowed(url) else { fail(id); return }
            UIApplication.shared.open(url)
            reply(id, true)
        case "verifyPIN":
            guard let pin = body["pin"] as? String, let hash = body["hash"] as? [String: Any] else { fail(id); return }
            DispatchQueue.global(qos: .userInitiated).async {
                let valid = Self.verify(pin, hash)
                DispatchQueue.main.async { self.reply(id, valid) }
            }
        case "enableFaceID":
            guard let token = body["token"] as? String else { fail(id); return }
            vault.authenticate { context in
                guard let context else { self.reply(id, false); return }
                self.reply(id, self.vault.enable(token, context: context))
            }
        case "readFaceID":
            vault.authenticate { context in
                let token = context.flatMap { self.vault.read(context: $0) }
                self.reply(id, token.map { $0 as Any } ?? NSNull())
            }
        case "updateFaceID":
            guard let token = body["token"] as? String else { fail(id); return }
            reply(id, vault.update(token))
        case "disableFaceID":
            reply(id, vault.disable())
        case "readTraktSession", "saveTraktSession", "clearTraktSession":
            guard let scope = body["scope"] as? String else { fail(id); return }
            reply(id, TraktSessionVault.handle(action: action, scope: scope, token: body["data"] as? String))
        case "request":
            send(body, id)
        default:
            fail(id)
        }
    }

    /// Wat de webapp native laat onthouden: de welkomstvlag (welkomschermen alleen de eerste keer) en het laatst gekozen profiel.
    private static let persistedPrefs: Set<String> = ["track.onboarded", "track.bingr.profile"]
    private static let prefPrefix = "track.pref."
    private static func storedPrefs() -> [String: String] {
        var out: [String: String] = [:]
        for key in persistedPrefs { if let v = UserDefaults.standard.string(forKey: prefPrefix + key) { out[key] = v } }
        return out
    }

    private static func verify(_ pin: String, _ hash: [String: Any]) -> Bool {
        guard pin.range(of: "^[0-9]{4,8}$", options: .regularExpression) != nil,
              hash["alg"] as? String == "pbkdf2-sha256", let rounds = hash["iter"] as? Int,
              (10_000...2_000_000).contains(rounds), let saltText = hash["salt"] as? String,
              let salt = Data(base64Encoded: saltText), salt.count == 16, let hashText = hash["hash"] as? String,
              let expected = Data(base64Encoded: hashText), expected.count == 32 else { return false }
        let saltBytes = [UInt8](salt)
        var output = [UInt8](repeating: 0, count: 32)
        let result = pin.withCString { password in
            CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), password, pin.utf8.count,
                                 saltBytes, saltBytes.count, CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
                                 UInt32(rounds), &output, 32)
        }
        return result == kCCSuccess && zip(expected, output).reduce(UInt8(0)) { $0 | ($1.0 ^ $1.1) } == 0
    }

    private func send(_ body: [String: Any], _ id: Int) {
        guard let raw = body["url"] as? String, let url = URL(string: raw), url.scheme == "https",
              let host = url.host, [URL(string: setting("BingrURL"))?.host, "api.trakt.tv", "auth.trakt.tv"].contains(host),
              let method = body["method"] as? String,
              (["GET", "POST"].contains(method) && (host != "auth.trakt.tv" || method == "POST"))
                || (method == "DELETE" && host == "api.trakt.tv" && url.path == "/checkin")
        else { fail(id); return }
        var request = URLRequest(url: url, timeoutInterval: 25)
        request.httpMethod = method
        for (name, value) in body["headers"] as? [String: String] ?? [:] { request.setValue(value, forHTTPHeaderField: name) }
        if let payload = body["body"], JSONSerialization.isValidJSONObject(payload) {
            request.httpBody = try? JSONSerialization.data(withJSONObject: payload)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let isAvatar = host == URL(string: setting("BingrURL"))?.host && method == "GET"
            && url.path.hasPrefix("/storage/v1/object/authenticated/avatars/") && url.pathExtension == "jpg"
        let session = URLSession(configuration: .ephemeral, delegate: NoRedirect(), delegateQueue: nil)
        session.dataTask(with: request) { data, response, _ in
            session.finishTasksAndInvalidate()
            let status = (response as? HTTPURLResponse)?.statusCode
            let json: Any?
            if isAvatar, status == 200, let data, data.count <= 1_048_576, data.starts(with: [0xff, 0xd8, 0xff]) {
                json = ["jpeg": data.base64EncodedString()]
            } else {
                json = data.flatMap { try? JSONSerialization.jsonObject(with: $0, options: .fragmentsAllowed) }
            }
            DispatchQueue.main.async {
                if let status {
                    // Alleen Retry-After gaat terug naar de web (rate limits van Trakt); verder geen antwoordheaders.
                    var headers: [String: String] = [:]
                    if let retry = (response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Retry-After") { headers["Retry-After"] = retry }
                    self.reply(id, ["status": status, "data": json ?? NSNull(), "headers": headers])
                }
                else { self.fail(id) }
            }
        }.resume()
    }
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil) }
}
