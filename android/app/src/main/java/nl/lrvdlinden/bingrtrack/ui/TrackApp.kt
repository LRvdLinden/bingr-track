package nl.lrvdlinden.bingrtrack.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.FormatListBulleted
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.delay
import nl.lrvdlinden.bingrtrack.R
import nl.lrvdlinden.bingrtrack.ShellState
import nl.lrvdlinden.bingrtrack.Tabs
import nl.lrvdlinden.bingrtrack.WebHost

/** Hoe de schil acties uitvoert die buiten Compose liggen (Custom Tab, review). */
class TrackEnv(
    val openUrl: (String) -> Unit,
    val askReview: () -> Unit,
)

private class TabSpec(val id: String, val label: Int, val icon: ImageVector)

private val tabSpecs = listOf(
    TabSpec(Tabs.TODAY, R.string.tab_today, Icons.Filled.Home),
    TabSpec(Tabs.CALENDAR, R.string.tab_calendar, Icons.Filled.CalendarMonth),
    TabSpec(Tabs.DISCOVER, R.string.tab_discover, Icons.Filled.Explore),
    TabSpec(Tabs.LISTS, R.string.tab_lists, Icons.AutoMirrored.Filled.FormatListBulleted),
    TabSpec(Tabs.SETTINGS, R.string.tab_settings, Icons.Filled.Settings),
)

/**
 * De schil: de WebView met de webapp vult het scherm, bovenop liggen de profielknop en de native onderbalk
 * (Material 3 NavigationBar). Het tabblad Instellingen is native en dekt de WebView af.
 */
@Composable
fun TrackApp(host: WebHost, resumed: Boolean, env: TrackEnv) {
    val density = LocalDensity.current
    var barPx by remember { mutableIntStateOf(0) }
    val imeVisible = WindowInsets.ime.getBottom(density) > 0
    var confirmSignOut by remember { mutableStateOf(false) }
    val barDp = with(density) { barPx.toDp() }

    // Zonder profiel (inloggen, "Wie kijkt er?", pincode) staat de schil uit: de webapp toont dan alles zelf
    val shell = ShellState.showShell
    val barVisible = shell && !imeVisible

    // De webapp laat ruimte voor de onderbalk (--shell-tabbar-h); weg als de balk verborgen is
    LaunchedEffect(barPx, barVisible) { host.setMetrics(if (barVisible) barDp.value else 0f) }

    // Beoordelingsvraag alleen op een rustig moment: pagina geladen, app in beeld, profiel gekozen (dus niet bij
    // inloggen, profielkeuze of pincode), geen menu of dialoog open; dan nog 6 seconden wachten.
    val calm = host.loaded && !host.failed && resumed && ShellState.isCalm && !ShellState.menuOpen && !confirmSignOut
    LaunchedEffect(calm) {
        if (calm) {
            delay(6000)
            env.askReview()
        }
    }

    val profileActions = ProfileActions(
        onProfile = { id -> host.command("switchProfile", mapOf("id" to id)) },
        onSwitch = { host.command("chooseProfile") },
        onManage = { env.openUrl(BINGR_URL) },
        onSettings = { ShellState.selected = Tabs.SETTINGS },
        onAccount = { ShellState.accountOpen = true; ShellState.selected = Tabs.SETTINGS },
        onSupport = { env.openUrl(SUPPORT_URL) },
        onSignOut = { confirmSignOut = true },
    )
    val settingsActions = SettingsActions(
        command = { host.command(it) },
        openUrl = env.openUrl,
        onSignOut = { confirmSignOut = true },
        openTrakt = { ShellState.selectWebTab(Tabs.TODAY); host.showTab(Tabs.TODAY); host.command("traktLink") },
    )

    Box(Modifier.fillMaxSize().background(TrackColors.Background)) {
        Box(Modifier.fillMaxSize().statusBarsPadding().imePadding()) {
            AndroidView(factory = { host.view }, modifier = Modifier.fillMaxSize())
        }

        if (!host.loaded && !host.failed) LoadingScreen()
        if (host.failed) OfflineScreen(if (barVisible) barDp else 0.dp) { host.retry() }

        if (shell && ShellState.selected == Tabs.SETTINGS) {
            SettingsScreen(bottomInset = barDp, actions = settingsActions)
        }

        if (shell) {
            ProfileButton(
                profileActions,
                Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(top = 8.dp, end = 12.dp)
            )
        }

        if (barVisible) {
            Box(Modifier.align(Alignment.BottomCenter).onSizeChanged { barPx = it.height }) {
                TrackNavigationBar(ShellState.selected) { id ->
                    if (id == Tabs.SETTINGS) {
                        ShellState.selected = Tabs.SETTINGS
                    } else if (id != ShellState.selected) {
                        ShellState.selectWebTab(id)
                        host.showTab(id)
                    }
                }
            }
        }
    }

    if (confirmSignOut) {
        AlertDialog(
            onDismissRequest = { confirmSignOut = false },
            containerColor = TrackColors.Menu,
            title = { Text(stringResource(R.string.sign_out_title), color = Color.White, fontSize = 18.sp) },
            confirmButton = {
                TextButton(onClick = { confirmSignOut = false; host.command("logout") }) {
                    Text(stringResource(R.string.menu_sign_out), color = TrackColors.Accent)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmSignOut = false }) {
                    Text(stringResource(R.string.cancel), color = TrackColors.Secondary)
                }
            }
        )
    }
}

@Composable
private fun TrackNavigationBar(selected: String, onSelect: (String) -> Unit) {
    NavigationBar(containerColor = TrackColors.NavContainer, contentColor = TrackColors.OnBackground, tonalElevation = 0.dp) {
        tabSpecs.forEach { tab ->
            NavigationBarItem(
                selected = selected == tab.id,
                onClick = { onSelect(tab.id) },
                icon = { Icon(tab.icon, contentDescription = null) },
                label = { Text(stringResource(tab.label), fontSize = 12.sp, maxLines = 1) },
                alwaysShowLabel = true,
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = TrackColors.NavSelected,
                    selectedTextColor = TrackColors.OnBackground,
                    indicatorColor = TrackColors.NavIndicator,
                    unselectedIconColor = TrackColors.Secondary,
                    unselectedTextColor = TrackColors.Secondary,
                )
            )
        }
    }
}

/** Offline-terugval: een native scherm in plaats van een lege WebView. */
@Composable
private fun OfflineScreen(bottomInset: androidx.compose.ui.unit.Dp, onRetry: () -> Unit) {
    Column(
        Modifier.fillMaxSize().background(TrackColors.Background).statusBarsPadding()
            .padding(start = 32.dp, end = 32.dp, bottom = bottomInset),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(stringResource(R.string.offline_title), color = TrackColors.OnBackground, fontSize = 22.sp, fontWeight = FontWeight.Medium)
        Text(
            stringResource(R.string.offline_body), color = TrackColors.Secondary, fontSize = 14.sp,
            textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 24.dp)
        )
        Button(
            onClick = onRetry,
            colors = ButtonDefaults.buttonColors(containerColor = TrackColors.AccentSoft, contentColor = Color.White)
        ) { Text(stringResource(R.string.retry), fontWeight = FontWeight.Medium) }
    }
}
