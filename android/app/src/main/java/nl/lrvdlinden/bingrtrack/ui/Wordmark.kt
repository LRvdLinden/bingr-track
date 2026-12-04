package nl.lrvdlinden.bingrtrack.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Het Track-logo zoals het Beheer-logo van Bingr: wit vet "BINGR" met een rode streep eronder, een dunne
 * verticale scheidingsstreep en "Track" in grijs. Dezelfde vormgeving als op track.bingr.online.
 */
@Composable
fun TrackWordmark(modifier: Modifier = Modifier, textSize: TextUnit = 34.sp, ruler: Dp = 40.dp) {
    Row(
        modifier.semantics { contentDescription = "Bingr Track" },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Column(horizontalAlignment = Alignment.Start) {
            Text("BINGR", color = Color.White, fontSize = textSize, fontWeight = FontWeight.ExtraBold, letterSpacing = 0.5.sp, maxLines = 1)
            Box(Modifier.padding(top = 3.dp).width(ruler * 2.2f).height(3.dp).clip(RoundedCornerShape(2.dp)).background(TrackColors.Primary))
        }
        Box(Modifier.width(1.dp).height(ruler).background(Color.White.copy(alpha = 0.18f)))
        Text("Track", color = TrackColors.CardValue, fontSize = textSize * 0.62f, fontWeight = FontWeight.Medium, maxLines = 1)
    }
}

/** Wat de schil toont tot de webapp geladen is (en bij het opnieuw laden): alleen het logo op de donkere achtergrond. */
@Composable
fun LoadingScreen() {
    Box(Modifier.fillMaxSize().background(TrackColors.Background), contentAlignment = Alignment.Center) {
        TrackWordmark()
    }
}
