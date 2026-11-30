package nl.lrvdlinden.bingrtrack

import android.app.Activity
import android.content.Context
import com.google.android.play.core.review.ReviewManagerFactory

/** Wanneer de beoordelingsvraag mag: eerste keer 4 uur na eerste gebruik, daarna hooguit één keer per week. */
object ReviewPolicy {
    const val FIRST_DELAY_MS = 4L * 60 * 60 * 1000
    const val INTERVAL_MS = 7L * 24 * 60 * 60 * 1000

    fun due(now: Long, firstUse: Long, lastPrompt: Long): Boolean {
        if (firstUse <= 0L || now - firstUse < FIRST_DELAY_MS) return false
        return lastPrompt <= 0L || now - lastPrompt >= INTERVAL_MS
    }
}

/** Bewaart eerste gebruik en laatste vraag en start de Play In-App Review. De aanroeper zorgt voor een rustig moment. */
object ReviewGate {
    private const val PREFS = "review"
    private const val FIRST_USE = "first_use"
    private const val LAST_PROMPT = "last_prompt"

    fun noteFirstUse(context: Context, now: Long = System.currentTimeMillis()) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (prefs.getLong(FIRST_USE, 0L) <= 0L) prefs.edit().putLong(FIRST_USE, now).apply()
    }

    fun tryAsk(activity: Activity, now: Long = System.currentTimeMillis()) {
        val prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (!ReviewPolicy.due(now, prefs.getLong(FIRST_USE, 0L), prefs.getLong(LAST_PROMPT, 0L))) return
        // Play bepaalt zelf of het venster verschijnt; de wachttijd gaat in zodra we het vragen
        prefs.edit().putLong(LAST_PROMPT, now).apply()
        val manager = ReviewManagerFactory.create(activity)
        manager.requestReviewFlow().addOnCompleteListener { task ->
            if (task.isSuccessful && !activity.isFinishing && !activity.isDestroyed) {
                manager.launchReviewFlow(activity, task.result)
            }
        }
    }
}
