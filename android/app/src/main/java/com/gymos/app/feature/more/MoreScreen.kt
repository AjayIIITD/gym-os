package com.gymos.app.feature.more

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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.gymos.app.core.common.EffectiveMembershipState
import com.gymos.app.core.common.FormatUtils
import com.gymos.app.data.models.AssignOrRenewMembershipParams
import com.gymos.app.data.models.Gym
import com.gymos.app.data.models.GymMember
import com.gymos.app.data.models.Membership
import com.gymos.app.data.models.Profile
import com.gymos.app.feature.dashboard.GymAppUiState
import com.gymos.app.feature.memberships.AssignMembershipDialog
import com.gymos.app.ui.components.BadgeTone
import com.gymos.app.ui.components.GymCard
import com.gymos.app.ui.components.QrCodeImage
import com.gymos.app.ui.components.StatusBadge
import com.gymos.app.ui.theme.GymColors

@Composable
fun MoreScreen(
    gym: Gym,
    profile: Profile,
    uiState: GymAppUiState,
    onAssignOrRenew: (AssignOrRenewMembershipParams, () -> Unit) -> Unit,
    onApproveRegistration: (String) -> Unit,
    onRejectRegistration: (String) -> Unit,
    onToggleRegistrationQr: () -> Unit,
    onRegenerateRegistrationQr: () -> Unit,
    onSignOut: () -> Unit
) {
    var msFilter by remember { mutableStateOf("all") }
    var regFilter by remember { mutableStateOf("pending") }
    var renewTarget by remember { mutableStateOf<Pair<GymMember, Membership>?>(null) }
    val clipboard = LocalClipboardManager.current

    val filteredMemberships = remember(uiState.memberships, msFilter) {
        uiState.memberships.filter { (ms, _) ->
            val eval = FormatUtils.getEffectiveMembershipState(ms.status, ms.endDate)
            when (msFilter) {
                "active" -> eval.state == EffectiveMembershipState.ACTIVE ||
                    eval.state == EffectiveMembershipState.EXPIRING_SOON
                "expiring" -> eval.state == EffectiveMembershipState.EXPIRING_SOON
                "expired" -> eval.state == EffectiveMembershipState.EXPIRED
                else -> true
            }
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            GymCard {
                Text(gym.name, style = MaterialTheme.typography.titleLarge)
                Spacer(Modifier.height(4.dp))
                Text(
                    "${profile.fullName} · ${profile.role.uppercase()} · Currency: ${gym.currency}",
                    style = MaterialTheme.typography.bodySmall
                )
                Spacer(Modifier.height(12.dp))
                OutlinedButton(
                    onClick = onSignOut,
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = GymColors.RedText)
                ) {
                    Icon(Icons.AutoMirrored.Outlined.Logout, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Sign Out")
                }
            }
        }

        item {
            Text("Registration Requests", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(6.dp))
            val pendingCount = uiState.registrationRequests.count { it.registrationStatus == "pending" }
            val approvedCount = uiState.registrationRequests.count { it.registrationStatus == "approved" }
            val rejectedCount = uiState.registrationRequests.count { it.registrationStatus == "rejected" }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                    "pending" to "Pending ($pendingCount)",
                    "approved" to "Approved ($approvedCount)",
                    "rejected" to "Rejected ($rejectedCount)"
                ).forEach { (key, label) ->
                    FilterChip(
                        selected = regFilter == key,
                        onClick = { regFilter = key },
                        label = { Text(label) }
                    )
                }
            }
        }

        val filteredRegs = uiState.registrationRequests.filter { it.registrationStatus == regFilter }
        if (filteredRegs.isEmpty()) {
            item {
                GymCard {
                    Text(
                        "No $regFilter registration requests.",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        } else {
            items(filteredRegs, key = { "reg_${it.id}" }) { req ->
                GymCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(req.customerName, fontWeight = FontWeight.SemiBold, color = GymColors.Slate900)
                            Text(
                                "${req.phone} · ${req.planNameSnapshot} (${FormatUtils.formatCurrency(req.planPriceSnapshot, gym.currency)})",
                                style = MaterialTheme.typography.bodySmall
                            )
                            Text(
                                "Payment: ${req.paymentStatus}",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                        StatusBadge(
                            text = req.registrationStatus,
                            tone = when (req.registrationStatus) {
                                "approved" -> BadgeTone.SUCCESS
                                "rejected" -> BadgeTone.DANGER
                                else -> BadgeTone.WARNING
                            }
                        )
                    }
                    if (req.registrationStatus == "pending") {
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { onApproveRegistration(req.id) },
                                enabled = !uiState.mutating,
                                shape = RoundedCornerShape(8.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = GymColors.Slate900)
                            ) {
                                Text("Approve")
                            }
                            OutlinedButton(
                                onClick = { onRejectRegistration(req.id) },
                                enabled = !uiState.mutating,
                                shape = RoundedCornerShape(8.dp),
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = GymColors.RedText)
                            ) {
                                Text("Reject")
                            }
                        }
                    }
                }
            }
        }

        uiState.registrationQr?.let { qr ->
            item {
                val joinPath = "https://gym-os.ajay25054.workers.dev/join/${qr.token}"
                GymCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Gym Registration QR", style = MaterialTheme.typography.titleMedium)
                        StatusBadge(
                            text = if (qr.enabled) "Enabled" else "Disabled",
                            tone = if (qr.enabled) BadgeTone.SUCCESS else BadgeTone.NEUTRAL
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        QrCodeImage(content = joinPath, size = 120.dp)
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                "Token: ${qr.token.take(12)}...",
                                style = MaterialTheme.typography.bodySmall
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                OutlinedButton(
                                    onClick = { clipboard.setText(AnnotatedString(joinPath)) },
                                    shape = RoundedCornerShape(8.dp)
                                ) {
                                    Text("Copy Link")
                                }
                                OutlinedButton(
                                    onClick = onToggleRegistrationQr,
                                    enabled = !uiState.mutating,
                                    shape = RoundedCornerShape(8.dp)
                                ) {
                                    Text(if (qr.enabled) "Disable" else "Enable")
                                }
                            }
                            TextButton(
                                onClick = onRegenerateRegistrationQr,
                                enabled = !uiState.mutating
                            ) {
                                Text("Regenerate QR", color = GymColors.RedText)
                            }
                        }
                    }
                }
            }
        }

        item {
            Text("All Memberships", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                    "all" to "All",
                    "active" to "Active",
                    "expiring" to "Expiring ≤7d",
                    "expired" to "Expired"
                ).forEach { (key, label) ->
                    FilterChip(
                        selected = msFilter == key,
                        onClick = { msFilter = key },
                        label = { Text(label) }
                    )
                }
            }
        }

        items(filteredMemberships, key = { it.first.id }) { (ms, member) ->
            val eval = FormatUtils.getEffectiveMembershipState(ms.status, ms.endDate)
            GymCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            member?.fullName ?: "Member",
                            fontWeight = FontWeight.SemiBold,
                            color = GymColors.Slate900
                        )
                        Text(
                            "${ms.planName} · ${FormatUtils.formatDate(ms.startDate)} → ${FormatUtils.formatDate(ms.endDate)}",
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                    when (eval.state) {
                        EffectiveMembershipState.ACTIVE -> StatusBadge("${eval.daysRemaining}d left", BadgeTone.SUCCESS)
                        EffectiveMembershipState.EXPIRING_SOON -> StatusBadge("Expiring ${eval.daysRemaining}d", BadgeTone.WARNING)
                        EffectiveMembershipState.EXPIRED -> StatusBadge("Expired", BadgeTone.DANGER)
                        else -> StatusBadge("Cancelled", BadgeTone.NEUTRAL)
                    }
                }
                if (member != null) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.End
                    ) {
                        TextButton(onClick = { renewTarget = member to ms }) {
                            Icon(Icons.Outlined.Refresh, contentDescription = null)
                            Spacer(Modifier.width(4.dp))
                            Text("Renew", color = GymColors.Slate900)
                        }
                    }
                }
            }
        }
    }

    renewTarget?.let { (member, ms) ->
        val eval = FormatUtils.getEffectiveMembershipState(ms.status, ms.endDate)
        val start = if (eval.state == EffectiveMembershipState.EXPIRED) {
            FormatUtils.todayIsoDate()
        } else {
            FormatUtils.addDaysToIsoDate(ms.endDate, 1)
        }
        AssignMembershipDialog(
            member = member,
            plans = uiState.plans,
            currency = gym.currency,
            defaultStartDate = start,
            mutating = uiState.mutating,
            onDismiss = { renewTarget = null },
            onConfirm = { params ->
                onAssignOrRenew(params) { renewTarget = null }
            }
        )
    }
}
