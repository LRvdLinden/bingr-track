package nl.lrvdlinden.bingrtrack.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/** Donker thema met het rode Bingr-accent (zie de Android-mockup van Track). */
object TrackColors {
    val Background = Color(0xFF0D0B0C)
    val OnBackground = Color(0xFFF1E6E7)
    val Secondary = Color(0xFFCDB9BB)
    val Accent = Color(0xFFFF6A72)
    val AccentDeep = Color(0xFFC4232D)
    val AccentSoft = Color(0xFFFFB3B8)
    val NavContainer = Color(0xFF1E1517)
    val NavIndicator = Color(0xFF5A2A30)
    val NavSelected = Color(0xFFFFDADC)
    val Menu = Color(0xFF241A1C)
    val Card = Color(0xFF161617)
    val CardDivider = Color(0xFF232326)
    val CardValue = Color(0xFF8D8D94)
}

private val scheme = darkColorScheme(
    primary = TrackColors.Accent,
    onPrimary = Color(0xFF561D23),
    background = TrackColors.Background,
    onBackground = TrackColors.OnBackground,
    surface = TrackColors.Background,
    onSurface = TrackColors.OnBackground,
    surfaceContainer = TrackColors.NavContainer,
    secondaryContainer = TrackColors.NavIndicator,
    onSecondaryContainer = TrackColors.NavSelected,
)

@Composable
fun TrackTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = scheme, content = content)
}
