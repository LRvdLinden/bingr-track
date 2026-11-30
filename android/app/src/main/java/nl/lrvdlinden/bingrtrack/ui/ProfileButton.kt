package nl.lrvdlinden.bingrtrack.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.SupportAgent
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import nl.lrvdlinden.bingrtrack.R
import nl.lrvdlinden.bingrtrack.ShellProfile
import nl.lrvdlinden.bingrtrack.ShellState

class ProfileActions(
    val onProfile: (String) -> Unit,
    val onSwitch: () -> Unit,
    val onManage: () -> Unit,
    val onSettings: () -> Unit,
    val onAccount: () -> Unit,
    val onSupport: () -> Unit,
    val onSignOut: () -> Unit,
)

/** Kleurenpaletten van de profielavatars, gelijk aan `.avatar-0` … `.avatar-9` in web/track.css (en de iOS-app). */
private val palette = listOf(
    0xFFE50914 to 0xFF7A0008, 0xFF2563EB to 0xFF1E1B4B, 0xFF10B981 to 0xFF064E3B, 0xFFA855F7 to 0xFF3B0764,
    0xFFF59E0B to 0xFF9A3412, 0xFFEC4899 to 0xFF831843, 0xFF0891B2 to 0xFF164E63, 0xFF4F46E5 to 0xFF312E81,
    0xFF84CC16 to 0xFF365314, 0xFF64748B to 0xFF1E293B,
)

/** Ronde profielavatar: foto, emoji of beginletter op een verloop. Zonder profiel een neutrale cirkel. */
@Composable
fun ProfileAvatar(profile: ShellProfile?, size: Dp) {
    if (profile == null) {
        Box(Modifier.size(size).clip(CircleShape).background(Color(0xFF2A2A2E)), contentAlignment = Alignment.Center) {
            Icon(Icons.Default.Person, null, tint = Color(0xFF8D8D94), modifier = Modifier.size(size * 0.55f))
        }
        return
    }
    val (from, to) = palette[profile.color.coerceIn(0, palette.lastIndex)]
    Box(
        Modifier.size(size).clip(CircleShape).background(Brush.linearGradient(listOf(Color(from), Color(to)))),
        contentAlignment = Alignment.Center
    ) {
        val photo = profile.photo
        if (photo != null) {
            Image(photo, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        } else {
            val label = profile.emoji.ifEmpty { profile.name.take(1).uppercase() }
            Text(label, color = Color.White, fontSize = (size.value * 0.46f).sp, fontWeight = FontWeight.Bold)
        }
    }
}

/** Vette chevron zoals in de Bingr-app (naar boven als het menu open is). */
@Composable
private fun Chevron(open: Boolean) {
    Canvas(Modifier.size(11.dp).rotate(if (open) 180f else 0f)) {
        val k = size.width / 24f
        val width = 3.2f * k
        drawLine(Color.White, Offset(6f * k, 9f * k), Offset(12f * k, 15f * k), strokeWidth = width, cap = StrokeCap.Round)
        drawLine(Color.White, Offset(12f * k, 15f * k), Offset(18f * k, 9f * k), strokeWidth = width, cap = StrokeCap.Round)
    }
}

/**
 * Profielknop rechtsboven, gelijk aan de Bingr Android-app: avatar van 30 dp en een vette chevron zonder capsule;
 * tik opent een dropdown met de andere profielen, Profiel wisselen, Profielen beheren, Instellingen, Account,
 * Support en Uitloggen.
 */
@Composable
fun ProfileButton(actions: ProfileActions, modifier: Modifier = Modifier) {
    val open = ShellState.menuOpen
    val description = stringResource(R.string.profile_menu)
    Box(modifier) {
        Row(
            Modifier.height(34.dp)
                .clip(CircleShape)
                .clickable { ShellState.menuOpen = !open }
                .padding(horizontal = 2.dp)
                .semantics { contentDescription = description },
            verticalAlignment = Alignment.CenterVertically
        ) {
            ProfileAvatar(ShellState.profile, 30.dp)
            Spacer(Modifier.width(5.dp))
            Chevron(open)
        }
        ProfileMenu(actions)
    }
}

@Composable
private fun ProfileMenu(actions: ProfileActions) {
    val close = { ShellState.menuOpen = false }
    DropdownMenu(
        expanded = ShellState.menuOpen,
        onDismissRequest = close,
        modifier = Modifier.background(TrackColors.Menu).widthIn(min = 240.dp)
    ) {
        val others = ShellState.profiles.filter { it.id != ShellState.profile?.id }
        others.forEach { p ->
            Item(p.name, leading = { ProfileAvatar(p, 30.dp) }) { close(); actions.onProfile(p.id) }
        }
        if (others.isNotEmpty()) MenuDivider()
        Item(stringResource(R.string.menu_switch_profile), icon = Icons.Default.People) { close(); actions.onSwitch() }
        if (ShellState.canManage) {
            Item(stringResource(R.string.menu_manage_profiles), icon = Icons.Default.Edit) { close(); actions.onManage() }
        }
        Item(stringResource(R.string.menu_settings), icon = Icons.Default.Settings) { close(); actions.onSettings() }
        Item(stringResource(R.string.menu_account), icon = Icons.Default.AccountCircle) { close(); actions.onAccount() }
        Item(stringResource(R.string.menu_support), icon = Icons.Default.SupportAgent) { close(); actions.onSupport() }
        if (ShellState.signedIn) {
            MenuDivider()
            Item(stringResource(R.string.menu_sign_out), icon = Icons.AutoMirrored.Filled.Logout) { close(); actions.onSignOut() }
        }
    }
}

@Composable
private fun Item(
    title: String,
    icon: ImageVector? = null,
    leading: (@Composable () -> Unit)? = null,
    onClick: () -> Unit,
) {
    DropdownMenuItem(
        text = { Text(title, color = Color.White, fontSize = 15.sp, maxLines = 1) },
        leadingIcon = {
            if (leading != null) leading()
            else if (icon != null) Icon(icon, null, tint = TrackColors.Secondary, modifier = Modifier.size(20.dp))
        },
        onClick = onClick
    )
}

@Composable
private fun MenuDivider() {
    Box(Modifier.fillMaxWidth().padding(vertical = 4.dp).height(0.5.dp).background(Color.White.copy(alpha = 0.14f)))
}
