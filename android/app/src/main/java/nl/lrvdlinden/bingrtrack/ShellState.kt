package nl.lrvdlinden.bingrtrack

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import org.json.JSONObject

/** Een Bingr-profiel zoals de webapp het meldt (de webapp is de bron: Track kent geen eigen lokale profielen). */
data class ShellProfile(
    val id: String,
    val name: String,
    val emoji: String,
    val color: Int,
    val photo: ImageBitmap?,
    val kids: Boolean,
    val locked: Boolean,
)

enum class TraktStatus {
    LOADING, UNLINKED, LINKED, RELINK, BINGR, UNAVAILABLE;

    companion object {
        fun parse(raw: String?): TraktStatus = entries.firstOrNull { it.name.equals(raw, ignoreCase = true) } ?: UNAVAILABLE
    }
}

/** Tabs van de onderbalk. `instellingen` is native; de rest toont de webapp via `location.hash`. */
object Tabs {
    const val TODAY = "vandaag"
    const val CALENDAR = "agenda"
    const val DISCOVER = "ontdekken"
    const val LISTS = "lijsten"
    const val SETTINGS = "instellingen"
    val web = listOf(TODAY, CALENDAR, DISCOVER, LISTS)
}

/**
 * Wat de webapp meldt (zelfde berichten als op iOS: `{type:'tab'|'state'|'profileMenu'}`) plus de gekozen tab.
 * Alleen op de hoofdthread aanpassen.
 */
object ShellState {
    var selected by mutableStateOf(Tabs.TODAY)
    var lastWebTab by mutableStateOf(Tabs.TODAY)
    var menuOpen by mutableStateOf(false)
    /** Eenmalig: de accountpagina in Instellingen openen (vanuit het profielmenu). */
    var accountOpen by mutableStateOf(false)

    /** Pas na het eerste bericht van de webapp bekend; tot dan staat de onderbalk er gewoon. */
    var hasState by mutableStateOf(false)
    var signedIn by mutableStateOf(false)
    var account by mutableStateOf("")
    var profile by mutableStateOf<ShellProfile?>(null)
    var profiles by mutableStateOf<List<ShellProfile>>(emptyList())
    var traktStatus by mutableStateOf(TraktStatus.UNAVAILABLE)
    var traktCanLink by mutableStateOf(false)
    var lastSync by mutableStateOf(0L)
    var pending by mutableStateOf(0)
    var syncError by mutableStateOf("")

    /** Zonder profiel (inloggen, "Wie kijkt er?", pincode) staat de schil uit en toont de webapp alles zelf. */
    val showShell: Boolean get() = !hasState || profile != null

    /** Rustig moment voor de beoordelingsvraag: ingelogd met een gekozen profiel. */
    val isCalm: Boolean get() = hasState && profile != null

    fun selectWebTab(id: String) {
        if (id !in Tabs.web) return
        lastWebTab = id
        selected = id
    }

    fun handleMessage(raw: String) {
        val body = JSONObject(raw)
        when (body.optString("type")) {
            "tab" -> selectWebTab(body.optString("id"))
            "state" -> applyState(body)
        }
    }

    fun applyState(body: JSONObject) {
        signedIn = body.optBoolean("signedIn", false)
        account = text(body.optString("account", ""), 120)
        profile = parseProfile(body.optJSONObject("profile"))
        val list = ArrayList<ShellProfile>()
        val array = body.optJSONArray("profiles")
        if (array != null) {
            for (i in 0 until minOf(array.length(), 20)) parseProfile(array.optJSONObject(i))?.let { list.add(it) }
        }
        profiles = list
        val trakt = body.optJSONObject("trakt")
        traktStatus = TraktStatus.parse(trakt?.optString("status"))
        traktCanLink = trakt?.optBoolean("canLink", false) ?: false
        val sync = body.optJSONObject("sync")
        lastSync = sync?.optLong("lastSync", 0L)?.coerceAtLeast(0L) ?: 0L
        pending = (sync?.optInt("pending", 0) ?: 0).coerceIn(0, 10_000)
        syncError = text(sync?.optString("error", "") ?: "", 160)
        hasState = true
    }

    private fun text(value: String, limit: Int): String = value.trim().take(limit)

    private fun parseProfile(item: JSONObject?): ShellProfile? {
        if (item == null) return null
        val id = item.optString("id", "")
        if (id.isEmpty() || id.length > 64) return null
        val name = text(item.optString("name", ""), 60)
        if (name.isEmpty()) return null
        return ShellProfile(
            id = id,
            name = name,
            emoji = text(item.optString("emoji", ""), 8),
            color = ((item.optInt("color", 0) % 10) + 10) % 10,
            photo = decodePhoto(item.optString("photo", "")),
            kids = item.optBoolean("kids", false),
            locked = item.optBoolean("locked", false),
        )
    }

    private const val JPEG_PREFIX = "data:image/jpeg;base64,"

    private fun decodePhoto(raw: String): ImageBitmap? {
        if (!raw.startsWith(JPEG_PREFIX) || raw.length > 2_000_000) return null
        return runCatching {
            val bytes = Base64.decode(raw.substring(JPEG_PREFIX.length), Base64.DEFAULT)
            if (bytes.size < 3 || bytes[0] != 0xFF.toByte() || bytes[1] != 0xD8.toByte() || bytes[2] != 0xFF.toByte()) return null
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
        }.getOrNull()
    }
}
