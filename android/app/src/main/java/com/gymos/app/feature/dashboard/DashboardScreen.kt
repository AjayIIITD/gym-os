package com.gymos.app.feature.dashboard

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.Cancel
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.CurrencyRupee
import androidx.compose.material.icons.outlined.Group
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.gymos.app.core.common.FormatUtils
import com.gymos.app.ui.components.BadgeTone
import com.gymos.app.ui.components.ErrorBanner
import com.gymos.app.ui.components.GymCard
import com.gymos.app.ui.components.LoadingView
import com.gymos.app.ui.components.StatCard
import com.gymos.app.ui.components.StatusBadge
import com.gymos.app.ui.theme.GymColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DashboardScreen(
    uiState: GymAppUiState,
    currency: String,
    onRefresh: () -> Unit,
    onOpenMember: (String) -> Unit,
    onNavigateMembers: () -> Unit,
    onNavigatePayments: () -> Unit,
    onNavigateAttendance: () -> Unit
) {
    if (uiState.loading && uiState.dashboard == null) {
        LoadingView("Loading live metrics...")
        return
    }

    val summary = uiState.dashboard

    PullToRefreshBox(
        isRefreshing = uiState.refreshing,
        onRefresh = onRefresh,
        modifier = Modifier.fillMaxSize()
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            if (!uiState.error.isNullOrBlank()) {
                item {
                    ErrorBanner(message = uiState.error, onRetry = onRefresh)
                }
            }

            if (summary == null) return@LazyColumn

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    StatCard(
                        label = "Total Members",
                        value = summary.totalMembers.toString(),
                        icon = Icons.Outlined.Group,
                        modifier = Modifier.weight(1f),
                        onClick = onNavigateMembers
                    )
                    StatCard(
                        label = "Active Plans",
                        value = summary.activeMemberships.toString(),
                        icon = Icons.Outlined.CheckCircle,
                        valueColor = GymColors.EmeraldText,
                        modifier = Modifier.weight(1f),
                        onClick = onNavigateMembers
                    )
                }
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    StatCard(
                        label = "Expiring ≤ 7d",
                        value = summary.expiringSoonCount.toString(),
                        icon = Icons.Outlined.Schedule,
                        valueColor = if (summary.expiringSoonCount > 0) GymColors.AmberText else GymColors.Slate900,
                        modifier = Modifier.weight(1f)
                    )
                    StatCard(
                        label = "Expired",
                        value = summary.expiredMemberships.toString(),
                        icon = Icons.Outlined.Cancel,
                        valueColor = if (summary.expiredMemberships > 0) GymColors.RedText else GymColors.Slate900,
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    StatCard(
                        label = "Month Collections",
                        value = FormatUtils.formatCurrency(summary.monthlyCollections, currency),
                        icon = Icons.Outlined.CurrencyRupee,
                        valueColor = GymColors.EmeraldText,
                        modifier = Modifier.weight(1f),
                        onClick = onNavigatePayments
                    )
                    StatCard(
                        label = "Pending Dues",
                        value = FormatUtils.formatCurrency(summary.pendingPaymentsAmount, currency),
                        subtitle = "${summary.pendingPaymentsCount} member(s)",
                        icon = Icons.Outlined.WarningAmber,
                        valueColor = if (summary.pendingPaymentsAmount > 0) GymColors.AmberText else GymColors.Slate900,
                        modifier = Modifier.weight(1f),
                        onClick = onNavigatePayments
                    )
                }
            }

            item {
                StatCard(
                    label = "Today's Attendance",
                    value = summary.todayAttendanceCount.toString(),
                    subtitle = FormatUtils.formatDate(FormatUtils.todayIsoDate()),
                    icon = Icons.Outlined.CalendarToday,
                    onClick = onNavigateAttendance
                )
            }

            // Expiring Within 7 Days Alerts
            item {
                GymCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Expiring Within 7 Days", style = MaterialTheme.typography.titleMedium)
                        StatusBadge(
                            text = summary.expiringSoonCount.toString(),
                            tone = if (summary.expiringSoonCount > 0) BadgeTone.WARNING else BadgeTone.NEUTRAL
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    if (summary.expiringSoonAlerts.isEmpty()) {
                        Text(
                            "No memberships expiring in the next 7 days.",
                            style = MaterialTheme.typography.bodySmall
                        )
                    } else {
                        summary.expiringSoonAlerts.take(5).forEachIndexed { index, alert ->
                            if (index > 0) HorizontalDivider(color = GymColors.Border, modifier = Modifier.padding(vertical = 8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        alert.member.fullName,
                                        fontWeight = FontWeight.Medium,
                                        color = GymColors.Slate900
                                    )
                                    Text(
                                        "${alert.membership.planName} · ${FormatUtils.formatDate(alert.membership.endDate)}",
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                Spacer(Modifier.width(8.dp))
                                StatusBadge(
                                    text = if (alert.daysRemaining == 0) "Today" else "${alert.daysRemaining}d left",
                                    tone = BadgeTone.WARNING
                                )
                            }
                        }
                    }
                }
            }

            // Expired Memberships Alerts
            item {
                GymCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Expired Memberships", style = MaterialTheme.typography.titleMedium)
                        StatusBadge(
                            text = summary.expiredMemberships.toString(),
                            tone = if (summary.expiredMemberships > 0) BadgeTone.DANGER else BadgeTone.NEUTRAL
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    if (summary.expiredAlerts.isEmpty()) {
                        Text(
                            "No expired active-member plans.",
                            style = MaterialTheme.typography.bodySmall
                        )
                    } else {
                        summary.expiredAlerts.take(5).forEachIndexed { index, alert ->
                            if (index > 0) HorizontalDivider(color = GymColors.Border, modifier = Modifier.padding(vertical = 8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        alert.member.fullName,
                                        fontWeight = FontWeight.Medium,
                                        color = GymColors.Slate900
                                    )
                                    Text(
                                        "${alert.membership.planName} · ended ${FormatUtils.formatDate(alert.membership.endDate)}",
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                StatusBadge(text = "Expired", tone = BadgeTone.DANGER)
                            }
                        }
                    }
                }
            }

            // Pending Payment Reminders
            item {
                GymCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Pending Payment Reminders", style = MaterialTheme.typography.titleMedium)
                        StatusBadge(
                            text = summary.pendingPaymentsCount.toString(),
                            tone = if (summary.pendingPaymentsCount > 0) BadgeTone.WARNING else BadgeTone.NEUTRAL
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    if (summary.pendingBalances.isEmpty()) {
                        Text("All member balances are settled.", style = MaterialTheme.typography.bodySmall)
                    } else {
                        summary.pendingBalances.take(5).forEachIndexed { index, bal ->
                            if (index > 0) HorizontalDivider(color = GymColors.Border, modifier = Modifier.padding(vertical = 8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        bal.member.fullName,
                                        fontWeight = FontWeight.Medium,
                                        color = GymColors.Slate900
                                    )
                                    Text(bal.member.phone, style = MaterialTheme.typography.bodySmall)
                                }
                                Text(
                                    text = FormatUtils.formatCurrency(bal.outstandingBalance, currency),
                                    color = GymColors.AmberText,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }
                }
            }

            // Recent Payments
            item {
                GymCard {
                    Text("Recent Payments", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(10.dp))
                    if (summary.recentPayments.isEmpty()) {
                        Text("No payments recorded yet.", style = MaterialTheme.typography.bodySmall)
                    } else {
                        summary.recentPayments.forEachIndexed { index, (payment, member) ->
                            if (index > 0) HorizontalDivider(color = GymColors.Border, modifier = Modifier.padding(vertical = 8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        member?.fullName ?: "Member",
                                        fontWeight = FontWeight.Medium,
                                        color = GymColors.Slate900
                                    )
                                    Text(
                                        "${FormatUtils.formatDate(payment.paymentDate)} · ${payment.paymentMethod.replace('_', ' ').uppercase()}",
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                Text(
                                    text = FormatUtils.formatCurrency(payment.amount, currency),
                                    fontWeight = FontWeight.SemiBold,
                                    color = GymColors.Slate900
                                )
                            }
                        }
                    }
                }
            }

            // Today's Check-Ins
            item {
                GymCard {
                    Text("Today's Check-Ins", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(10.dp))
                    if (summary.todayAttendance.isEmpty()) {
                        Text("No check-ins recorded today.", style = MaterialTheme.typography.bodySmall)
                    } else {
                        summary.todayAttendance.forEachIndexed { index, (att, member) ->
                            if (index > 0) HorizontalDivider(color = GymColors.Border, modifier = Modifier.padding(vertical = 8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    member?.fullName ?: "Member",
                                    fontWeight = FontWeight.Medium,
                                    color = GymColors.Slate900
                                )
                                Text(
                                    FormatUtils.formatTime(att.checkInAt),
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
