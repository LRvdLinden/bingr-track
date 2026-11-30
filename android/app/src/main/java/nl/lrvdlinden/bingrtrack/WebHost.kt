package nl.lrvdlinden.bingrtrack

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONObject

/**
 * De WebView met de Track-webapp (https://track.bingr.online/?shell=android) en alles wat daarbij hoort:
 * veilige instellingen, alleen die ene herkomst, de bruggen window.BingrAndroid (schil) en window.TrackNative
 * (netwerk, PKCE, Trakt-kluis) en het doorgeven van Trakt-redirects.
 */
class WebHost(private val activity: ComponentActivity) {
    companion object {
        const val TRUSTED_HOST = "track.bingr.online"
        private const val OAUTH_SCHEME = "bingrtrack"

        fun isTrusted(uri: Uri?): Boolean =
            uri != null && uri.scheme == "https" && uri.host == TRUSTED_HOST && uri.port == -1

        /** Alleen bingrtrack://oauth/trakt?... komt door als Trakt-redirect. */
        fun oauthUrl(intent: Intent?): String? {
            val data = intent?.data ?: return null
            return if (intent.action == Intent.ACTION_VIEW && data.scheme == OAUTH_SCHEME && data.host == "oauth" && data.path == "/trakt")
                data.toString() else null
        }
    }

    private val main = Handler(Looper.getMainLooper())

    /** Alleen waar tijdens het laden van de huidige pagina de vertrouwde herkomst stond; de bruggen controleren dit. */
    @Volatile var trusted = false
        private set

    var loaded by mutableStateOf(false)
        private set
    var failed by mutableStateOf(false)
        private set

    private var pendingOAuth: String? = null
    private var tabbarDp = 0f

    private val trackBridge: TrackBridge
    val view: WebView = WebView(activity)

    init {
        trackBridge = TrackBridge(activity, view) { trusted }
        configure()
        view.addJavascriptInterface(ShellBridge(), "BingrAndroid")
        view.addJavascriptInterface(trackBridge, "TrackNative")
        view.webViewClient = Client()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configure() {
        view.setBackgroundColor(Color.parseColor("#0D0B0C"))
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            setGeolocationEnabled(false)
            textZoom = 100
            mediaPlaybackRequiresUserGesture = true
            userAgentString = userAgentString + " BingrTrackAndroid/" + BuildConfig.VERSION_NAME + "." + BuildConfig.VERSION_CODE
        }
        WebView.setWebContentsDebuggingEnabled(false)
    }

    fun load() {
        failed = false
        loaded = false
        view.loadUrl(BuildConfig.WEB_URL)
    }

    fun retry() {
        failed = false
        loaded = false
        if (view.url.isNullOrEmpty() || !isTrusted(Uri.parse(view.url))) view.loadUrl(BuildConfig.WEB_URL) else view.reload()
    }

    fun post(block: () -> Unit) { main.post(block) }

    private fun evaluate(script: String) {
        if (!activity.isDestroyed) view.evaluateJavascript(script, null)
    }

    /** Tabwissel in de webapp: location.hash = #id (de webapp meldt daarna zelf onTab). */
    fun showTab(id: String) {
        if (id !in Tabs.web || !trusted) return
        evaluate("if(location.hash!=='#$id')location.hash='#$id'")
    }

    /** Een opdracht aan de webapp: window.shellCommand({cmd, ...}) (zelfde opdrachten als op iOS). */
    fun command(cmd: String, extra: Map<String, String> = emptyMap()) {
        if (!trusted) return
        val body = JSONObject()
        extra.forEach { (key, value) -> body.put(key, value) }
        body.put("cmd", cmd)
        evaluate("window.shellCommand&&window.shellCommand(${body})")
    }

    fun oauth(url: String) {
        if (loaded && trusted) deliverOAuth(url) else pendingOAuth = url
    }

    private fun deliverOAuth(url: String) {
        evaluate("window.oauth&&window.oauth(${JSONObject.quote(url)})")
    }

    /** CSS-variabelen voor de webapp: ruimte voor onderbalk en profielknop (CSS-pixels = dp). */
    fun setMetrics(tabbarDp: Float) {
        this.tabbarDp = tabbarDp
        injectMetrics()
    }

    private fun injectMetrics() {
        if (!loaded) return
        val bar = Math.round(tabbarDp)
        evaluate(
            "(function(s){s.setProperty('--shell-tabbar-h','${bar}px');" +
                "s.setProperty('--shell-profile-w','64px');s.setProperty('--shell-profile-h','34px');" +
                "s.setProperty('--shell-profile-top','8px');})(document.documentElement.style)"
        )
    }

    fun destroy() {
        trackBridge.shutdown()
        view.removeJavascriptInterface("BingrAndroid")
        view.removeJavascriptInterface("TrackNative")
        view.destroy()
    }

    private fun openExternal(uri: Uri) {
        if (uri.scheme != "https") return
        TrackBridge.openInCustomTab(activity, uri)
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (isTrusted(request.url)) return false
            // Alles buiten Track opent in een Custom Tab; niets anders laadt in deze WebView (ook geen subframes)
            if (request.isForMainFrame && request.hasGesture()) openExternal(request.url)
            return true
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
            trusted = isTrusted(Uri.parse(url ?: ""))
        }

        override fun onPageFinished(view: WebView, url: String?) {
            trusted = isTrusted(Uri.parse(url ?: ""))
            if (failed || !trusted) return
            loaded = true
            injectMetrics()
            pendingOAuth?.let { pendingOAuth = null; deliverOAuth(it) }
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) { failed = true; trusted = false }
        }

        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
            if (request.isForMainFrame && errorResponse.statusCode >= 500) { failed = true; trusted = false }
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            // De WebView is onbruikbaar: de activity opnieuw opbouwen met een verse WebView
            main.post { activity.recreate() }
            return true
        }
    }

    /**
     * window.BingrAndroid: wat de webapp aan de native schil meldt, alleen vanaf de vertrouwde pagina.
     * `postMessage(json)` neemt dezelfde berichten als iOS (`{type:'tab', id}`, `{type:'state', ...}`,
     * `{type:'profileMenu'}`); `onTab`, `onProfileMenu` en `onState` zijn de losse varianten.
     */
    private inner class ShellBridge {
        @JavascriptInterface fun postMessage(json: String?) {
            if (!trusted || json == null || json.length > 2_500_000) return
            post {
                runCatching {
                    if (JSONObject(json).optString("type") == "profileMenu") ShellState.menuOpen = true
                    else ShellState.handleMessage(json)
                }
            }
        }

        @JavascriptInterface fun onTab(id: String?) {
            if (!trusted || id == null) return
            post { ShellState.selectWebTab(id) }
        }

        @JavascriptInterface fun onProfileMenu() {
            if (!trusted) return
            post { ShellState.menuOpen = true }
        }

        @JavascriptInterface fun onState(json: String?) {
            if (!trusted || json == null || json.length > 2_500_000) return
            post { runCatching { ShellState.applyState(JSONObject(json)) } }
        }
    }
}
