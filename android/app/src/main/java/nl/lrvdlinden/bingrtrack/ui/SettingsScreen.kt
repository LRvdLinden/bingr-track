package nl.lrvdlinden.bingrtrack.ui

import android.text.format.DateUtils
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale
import nl.lrvdlinden.bingrtrack.BuildConfig
import nl.lrvdlinden.bingrtrack.R
import nl.lrvdlinden.bingrtrack.ShellState
import nl.lrvdlinden.bingrtrack.TraktStatus

/** Schil-opdrachten naar de webapp en acties buiten de app (zie WebHost.command en TrackEnv). */
class SettingsActions(
    val command: (String) -> Unit,
    val openUrl: (String) -> Unit,
    val onSignOut: () -> Unit,
)

const val BINGR_URL = "https://bingr.online"
const val SUPPORT_URL = "https://support.bingr.online/"

/**
 * Het native tabblad Instellingen: Bingr-account, Trakt, Synchronisatie, Meer apps van de ontwikkelaar, Support en Versie.
 * De gegevens komen uit de webapp (ShellState); koppelen, ontkoppelen en synchroniseren lopen via opdrachten naar de webapp.
 * De profielknop komt als overlay van de aanroeper rechtsboven.
 */
@Composable
fun SettingsScreen(bottomInset: Dp, actions: SettingsActions) {
    if (ShellState.accountOpen) {
        AccountScreen(bottomInset, actions)
        return
    }
    var confirmUnlink by remember { mutableStateOf(false) }
    Column(
        Modifier.fillMaxSize().background(TrackColors.Background).statusBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = bottomInset + 24.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp)
    ) {
        Header(stringResource(R.string.tab_settings))
        SettingsCard {
            Row1(
                stringResource(R.string.row_account),
                stringResource(if (ShellState.signedIn) R.string.status_connected else R.string.status_signed_out)
            ) { ShellState.accountOpen = true }
            SettingsDivider()
            Row1(stringResource(R.string.row_trakt), traktValue(), valueColor = if (traktActionable()) TrackColors.Accent else TrackColors.CardValue) {
                when (ShellState.traktStatus) {
                    TraktStatus.LINKED -> confirmUnlink = true
                    TraktStatus.RELINK -> actions.command("traktLink")
                    TraktStatus.UNLINKED -> if (ShellState.traktCanLink) actions.command("traktLink")
                    else -> Unit
                }
            }
            SettingsDivider()
            Row1(stringResource(R.string.row_sync), syncText(), enabled = ShellState.signedIn) { actions.command("sync") }
        }
        Text(
            stringResource(R.string.section_discover).uppercase(Locale.getDefault()),
            color = TrackColors.CardValue, fontSize = 13.sp, letterSpacing = 0.8.sp,
            modifier = Modifier.padding(horizontal = 8.dp)
        )
        MoreAppsCard(onOpen = { actions.openUrl(DEV_APPS_URL) })
        SettingsCard {
            Row1(stringResource(R.string.row_support), "›") { actions.openUrl(SUPPORT_URL) }
            SettingsDivider()
            Row1(stringResource(R.string.row_version), "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
        }
    }

    if (confirmUnlink) {
        AlertDialog(
            onDismissRequest = { confirmUnlink = false },
            containerColor = TrackColors.Menu,
            title = { Text(stringResource(R.string.unlink_title), color = Color.White, fontSize = 18.sp) },
            confirmButton = {
                TextButton(onClick = { confirmUnlink = false; actions.command("traktUnlink") }) {
                    Text(stringResource(R.string.unlink), color = TrackColors.Accent)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmUnlink = false }) { Text(stringResource(R.string.cancel), color = TrackColors.Secondary) }
            }
        )
    }
}

/** Account: de Bingr-account waarmee Track de profielen leest, het actieve profiel en uitloggen. */
@Composable
private fun AccountScreen(bottomInset: Dp, actions: SettingsActions) {
    Column(
        Modifier.fillMaxSize().background(TrackColors.Background).statusBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = bottomInset + 24.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp)
    ) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 34.dp).padding(end = 72.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                Modifier.size(40.dp).clip(RoundedCornerShape(20.dp)).clickable { ShellState.accountOpen = false },
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, stringResource(R.string.back), tint = TrackColors.OnBackground)
            }
            Text(
                stringResource(R.string.menu_account), color = TrackColors.OnBackground,
                fontSize = 28.sp, fontWeight = FontWeight.Medium, modifier = Modifier.padding(start = 8.dp)
            )
        }
        SettingsCard {
            val shown = ShellState.account.ifEmpty {
                stringResource(if (ShellState.signedIn) R.string.status_connected else R.string.status_signed_out)
            }
            Row1(stringResource(R.string.row_account), shown)
            ShellState.profile?.let { profile ->
                SettingsDivider()
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 52.dp).padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    ProfileAvatar(profile, 30.dp)
                    Text(profile.name, color = Color.White, fontSize = 16.sp, modifier = Modifier.padding(start = 12.dp).weight(1f), maxLines = 1)
                    Text(stringResource(R.string.row_profile), color = TrackColors.CardValue, fontSize = 16.sp)
                }
            }
        }
        SettingsCard {
            Row1(stringResource(R.string.menu_switch_profile), "›") { actions.command("chooseProfile") }
            SettingsDivider()
            Row1(stringResource(R.string.account_manage), "›") { actions.openUrl(BINGR_URL) }
            if (ShellState.signedIn) {
                SettingsDivider()
                Row1(stringResource(R.string.menu_sign_out), "", labelColor = TrackColors.Accent) { actions.onSignOut() }
            }
        }
    }
}

@Composable
private fun Header(title: String) {
    // rechts blijft ruimte voor de profielknop
    Box(Modifier.fillMaxWidth().heightIn(min = 34.dp).padding(end = 72.dp), contentAlignment = Alignment.CenterStart) {
        Text(title, color = TrackColors.OnBackground, fontSize = 28.sp, fontWeight = FontWeight.Medium)
    }
}

@Composable
private fun traktValue(): String = stringResource(
    when (ShellState.traktStatus) {
        TraktStatus.LOADING -> R.string.trakt_checking
        TraktStatus.UNLINKED -> if (ShellState.traktCanLink) R.string.trakt_link else R.string.trakt_unavailable
        TraktStatus.LINKED -> R.string.trakt_linked
        TraktStatus.RELINK -> R.string.trakt_relink
        TraktStatus.BINGR -> R.string.trakt_via_bingr
        TraktStatus.UNAVAILABLE -> R.string.trakt_unavailable
    }
)

private fun traktActionable(): Boolean = when (ShellState.traktStatus) {
    TraktStatus.LINKED, TraktStatus.RELINK -> true
    TraktStatus.UNLINKED -> ShellState.traktCanLink
    else -> false
}

@Composable
private fun syncText(): String {
    val at = ShellState.lastSync
    val now = System.currentTimeMillis()
    return when {
        ShellState.pending > 0 -> stringResource(R.string.sync_pending, ShellState.pending)
        ShellState.syncError.isNotEmpty() -> stringResource(R.string.sync_error)
        at <= 0L -> stringResource(R.string.sync_never)
        now - at < DateUtils.MINUTE_IN_MILLIS -> stringResource(R.string.sync_just_now)
        else -> DateUtils.getRelativeTimeSpanString(at, now, DateUtils.MINUTE_IN_MILLIS).toString()
    }
}

@Composable
private fun SettingsCard(content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(TrackColors.Card)) { content() }
}

@Composable
private fun SettingsDivider() {
    Box(Modifier.fillMaxWidth().height(1.dp).background(TrackColors.CardDivider))
}

@Composable
private fun Row1(
    label: String,
    value: String,
    valueColor: Color = TrackColors.CardValue,
    labelColor: Color = Color.White,
    enabled: Boolean = true,
    onClick: (() -> Unit)? = null,
) {
    Row(
        Modifier.fillMaxWidth()
            .then(if (onClick != null && enabled) Modifier.clickable(onClick = onClick) else Modifier)
            .heightIn(min = 52.dp).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(label, color = labelColor, fontSize = 16.sp, modifier = Modifier.weight(1f, fill = false))
        if (value.isNotEmpty()) {
            Text(value, color = valueColor, fontSize = 16.sp, maxLines = 1, modifier = Modifier.padding(start = 12.dp))
        }
    }
}
