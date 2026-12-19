package com.gymos.app.core.common

import java.text.NumberFormat
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Currency
import java.util.Locale

enum class EffectiveMembershipState {
    ACTIVE,
    EXPIRING_SOON,
    EXPIRED,
    CANCELLED,
    NONE
}

data class MembershipEvaluation(
    val state: EffectiveMembershipState,
    val daysRemaining: Int
)

object FormatUtils {
    private val displayDateFormatter = DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH)
    private val displayTimeFormatter = DateTimeFormatter.ofPattern("hh:mm a", Locale.ENGLISH)

    fun todayIsoDate(): String = LocalDate.now().toString()

    fun currentMonthPrefix(): String = todayIsoDate().substring(0, 7)

    fun addDaysToIsoDate(isoDate: String, days: Long): String {
        val date = LocalDate.parse(isoDate.take(10))
        return date.plusDays(days).toString()
    }

    fun diffDaysFromToday(isoDate: String): Int {
        val today = LocalDate.now()
        val target = LocalDate.parse(isoDate.take(10))
        return ChronoUnit.DAYS.between(today, target).toInt()
    }

    /**
     * Enforces Business Rule #1: Expired memberships are never treated as active,
     * even if the stored status column has not yet been swept.
     */
    fun getEffectiveMembershipState(status: String, endDate: String): MembershipEvaluation {
        if (status == "cancelled") {
            return MembershipEvaluation(EffectiveMembershipState.CANCELLED, 0)
        }
        val daysRemaining = diffDaysFromToday(endDate)
        if (daysRemaining < 0 || status == "expired") {
            return MembershipEvaluation(EffectiveMembershipState.EXPIRED, daysRemaining)
        }
        if (daysRemaining <= 7) {
            return MembershipEvaluation(EffectiveMembershipState.EXPIRING_SOON, daysRemaining)
        }
        return MembershipEvaluation(EffectiveMembershipState.ACTIVE, daysRemaining)
    }

    fun formatDate(isoDate: String?): String {
        if (isoDate.isNullOrBlank()) return "—"
        return runCatching {
            LocalDate.parse(isoDate.take(10)).format(displayDateFormatter)
        }.getOrElse { isoDate }
    }

    fun formatTime(isoTimestamp: String?): String {
        if (isoTimestamp.isNullOrBlank()) return "—"
        return runCatching {
            OffsetDateTime.parse(isoTimestamp)
                .atZoneSameInstant(ZoneId.systemDefault())
                .format(displayTimeFormatter)
        }.getOrElse { isoTimestamp }
    }

    fun formatCurrency(amount: Double, currencyCode: String = "INR"): String {
        return runCatching {
            val locale = if (currencyCode == "INR") Locale("en", "IN") else Locale.US
            val formatter = NumberFormat.getCurrencyInstance(locale)
            formatter.currency = Currency.getInstance(currencyCode)
            formatter.maximumFractionDigits = if (amount % 1.0 == 0.0) 0 else 2
            formatter.format(amount)
        }.getOrElse {
            "$currencyCode ${"%.2f".format(amount)}"
        }
    }

    fun toFriendlyError(t: Throwable, fallback: String = "Something went wrong. Please try again."): String {
        val msg = t.message.orEmpty()
        return when {
            msg.contains("23505") && msg.contains("attendance", ignoreCase = true) ->
                "Attendance is already marked for this member today."
            msg.contains("23505") && msg.contains("phone", ignoreCase = true) ->
                "A member with this phone number already exists in your gym."
            msg.contains("23505") ->
                "This record already exists."
            msg.contains("Invalid login credentials", ignoreCase = true) ->
                "Invalid email or password."
            msg.contains("Email not confirmed", ignoreCase = true) ->
                "Please confirm your email address before signing in."
            msg.contains("Unable to resolve host", ignoreCase = true) ||
                msg.contains("Failed to connect", ignoreCase = true) ||
                msg.contains("timeout", ignoreCase = true) ->
                "Network error. Check your internet connection and retry."
            msg.isNotBlank() -> msg
            else -> fallback
        }
    }
}
