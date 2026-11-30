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
    val Primary = Color(0xFFE50914)
    /** Lichter Bingr-rood voor tekst op de donkere achtergrond. */
    val Accent = Color(0xFFFF2A35)
    val AccentDeep = Color(0xFFE50914)
    val AccentSoft = Color(0xFFE50914)
    val NavContainer = Color(0xFF1E1517)
    val NavIndicator = Color(0xFF5C0A10)
    val NavSelected = Color(0xFFFFFFFF)
    val Menu = Color(0xFF241A1C)
    val Card = Color(0xFF161617)
    val CardDivider = Color(0xFF232326)
    val CardValue = Color(0xFF8D8D94)
}

private val scheme = darkColorScheme(
    primary = TrackColors.Primary,
    onPrimary = Color(0xFFFFFFFF),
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
