package com.gymos.app

import com.gymos.app.core.common.EffectiveMembershipState
import com.gymos.app.core.common.FormatUtils
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FormatUtilsTest {
    @Test
    fun `past due membership is never treated as active`() {
        val yesterday = FormatUtils.addDaysToIsoDate(FormatUtils.todayIsoDate(), -1)
        val eval = FormatUtils.getEffectiveMembershipState("active", yesterday)
        assertEquals(EffectiveMembershipState.EXPIRED, eval.state)
        assertTrue(eval.daysRemaining < 0)
    }

    @Test
    fun `membership ending in 3 days is flagged expiring soon`() {
        val inThreeDays = FormatUtils.addDaysToIsoDate(FormatUtils.todayIsoDate(), 3)
        val eval = FormatUtils.getEffectiveMembershipState("active", inThreeDays)
        assertEquals(EffectiveMembershipState.EXPIRING_SOON, eval.state)
        assertEquals(3, eval.daysRemaining)
    }

    @Test
    fun `membership ending in 20 days is active`() {
        val inTwentyDays = FormatUtils.addDaysToIsoDate(FormatUtils.todayIsoDate(), 20)
        val eval = FormatUtils.getEffectiveMembershipState("active", inTwentyDays)
        assertEquals(EffectiveMembershipState.ACTIVE, eval.state)
        assertEquals(20, eval.daysRemaining)
    }

    @Test
    fun `cancelled membership stays cancelled`() {
        val future = FormatUtils.addDaysToIsoDate(FormatUtils.todayIsoDate(), 20)
        val eval = FormatUtils.getEffectiveMembershipState("cancelled", future)
        assertEquals(EffectiveMembershipState.CANCELLED, eval.state)
    }
}
