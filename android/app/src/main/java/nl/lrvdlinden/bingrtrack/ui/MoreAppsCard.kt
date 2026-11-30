package nl.lrvdlinden.bingrtrack.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import nl.lrvdlinden.bingrtrack.R

/** Waar de kaart naartoe linkt: de App Store, nooit de eigen website van de ontwikkelaar (geen domein in de app). */
const val DEV_APPS_URL = "https://apps.apple.com/nl/app/bingr/id6821401598"

private val CardBg = Color(0xFF161B27)
private val CardBorder = Color(0xFF262D3D)
private val TileBg = Color(0xFF121726)
private val Periwinkle = Color(0xFF8A9DFF)
private val SubtitleColor = Color(0xFF98A0B3)
private val Dot = Color(0xFF4C6BFF)

/** De kaart "Meer apps van de ontwikkelaar" (zoals MoreAppsCard in de Apple-apps en de Bingr Android-app). */
@Composable
fun MoreAppsCard(onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val title = stringResource(R.string.more_apps_title)
    val subtitle = stringResource(R.string.more_apps_subtitle)
    val view = stringResource(R.string.more_apps_view)
    val shape = RoundedCornerShape(22.dp)
    Row(
        modifier.fillMaxWidth()
            .clip(shape)
            .background(CardBg)
            .border(BorderStroke(1.dp, CardBorder), shape)
            .clickable(onClick = onOpen)
            .clearAndSetSemantics {
                role = Role.Button
                contentDescription = "$title, $subtitle"
            }
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Box(
            Modifier.size(60.dp).clip(RoundedCornerShape(14.dp)).background(TileBg)
                .border(BorderStroke(1.dp, CardBorder), RoundedCornerShape(14.dp)),
            contentAlignment = Alignment.Center
        ) {
            Text("LR", color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
            Box(Modifier.align(Alignment.TopEnd).padding(top = 8.dp, end = 8.dp).size(9.dp).clip(CircleShape).background(Dot))
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(title, color = Periwinkle, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(subtitle, color = SubtitleColor, fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        Spacer(Modifier.width(0.dp))
        Text(
            view,
            color = Color(0xFF0D1018),
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            modifier = Modifier.clip(RoundedCornerShape(16.dp)).background(Periwinkle).padding(horizontal = 14.dp, vertical = 6.dp)
        )
    }
}
