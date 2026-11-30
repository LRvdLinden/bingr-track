package nl.lrvdlinden.bingrtrack

import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import nl.lrvdlinden.bingrtrack.ui.TrackApp
import nl.lrvdlinden.bingrtrack.ui.TrackEnv
import nl.lrvdlinden.bingrtrack.ui.TrackTheme

/** Native schil van Bingr Track: Compose-onderbalk, profielmenu en Instellingen rond de WebView met de webapp. */
class MainActivity : ComponentActivity() {
    private lateinit var host: WebHost
    private var resumed by mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )
        super.onCreate(savedInstanceState)
        ReviewGate.noteFirstUse(this)

        host = WebHost(this)
        WebHost.oauthUrl(intent)?.let { host.oauth(it) }
        host.load()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    ShellState.menuOpen -> ShellState.menuOpen = false
                    ShellState.selected == Tabs.SETTINGS && ShellState.accountOpen -> ShellState.accountOpen = false
                    ShellState.selected == Tabs.SETTINGS -> ShellState.selected = ShellState.lastWebTab
                    host.view.canGoBack() -> host.view.goBack()
                    else -> finish()
                }
            }
        })

        val env = TrackEnv(
            openUrl = { url -> TrackBridge.openInCustomTab(this, Uri.parse(url)) },
            askReview = { ReviewGate.tryAsk(this) }
        )
        setContent { TrackTheme { TrackApp(host, resumed, env) } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        WebHost.oauthUrl(intent)?.let { host.oauth(it) }
    }

    override fun onResume() {
        super.onResume()
        resumed = true
    }

    override fun onPause() {
        resumed = false
        super.onPause()
    }

    override fun onDestroy() {
        host.destroy()
        super.onDestroy()
    }
}
