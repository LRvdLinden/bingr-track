package nl.lrvdlinden.bingrtrack

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ReviewPolicyTest {
    private val hour = 60L * 60 * 1000
    private val day = 24 * hour

    @Test fun notBeforeFourHours() {
        assertFalse(ReviewPolicy.due(now = 3 * hour, firstUse = 1, lastPrompt = 0))
    }

    @Test fun firstTimeAfterFourHours() {
        assertTrue(ReviewPolicy.due(now = 5 * hour, firstUse = 1, lastPrompt = 0))
    }

    @Test fun atMostOncePerWeek() {
        val first = 1L
        val last = 10 * day
        assertFalse(ReviewPolicy.due(now = last + 6 * day, firstUse = first, lastPrompt = last))
        assertTrue(ReviewPolicy.due(now = last + 7 * day, firstUse = first, lastPrompt = last))
    }

    @Test fun unknownFirstUseNeverPrompts() {
        assertFalse(ReviewPolicy.due(now = 100 * day, firstUse = 0, lastPrompt = 0))
    }
}
