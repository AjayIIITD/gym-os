package com.gymos.app.feature.members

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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.gymos.app.core.common.EffectiveMembershipState
import com.gymos.app.core.common.FormatUtils
import com.gymos.app.data.models.AssignOrRenewMembershipParams
import com.gymos.app.data.models.GymMember
import com.gymos.app.feature.dashboard.GymAppUiState
import com.gymos.app.feature.memberships.AssignMembershipDialog
import com.gymos.app.ui.components.BadgeTone
import com.gymos.app.ui.components.ErrorBanner
import com.gymos.app.ui.components.GymCard
import com.gymos.app.ui.components.LoadingView
import com.gymos.app.ui.components.QrCodeImage
import com.gymos.app.ui.components.StatusBadge
import com.gymos.app.ui.theme.GymColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MemberDetailScreen(
    memberId: String,
    uiState: GymAppUiState,
    currency: String,
    onLoadDetail: (String) -> Unit,
    onBack: () -> Unit,
    onUpdateMember: (
        memberId: String,
        fullName: String,
        phone: String,
        email: String?,
        age: Int?,
        gender: String?,
        emergencyContact: String?,
        joinDate: String,
        notes: String?,
        onDone: () -> Unit
    ) -> Unit,
    onToggleStatus: (String, String) -> Unit,
    onAssignOrRenew: (AssignOrRenewMembershipParams, () -> Unit) -> Unit,
    onRegenerateQrPass: (String) -> Unit,
    onRevokeQrPass: (String) -> Unit
) {
    LaunchedEffect(memberId) {
        onLoadDetail(memberId)
    }

    var showEdit by remember { mutableStateOf(false) }
    var showRenew by remember { mutableStateOf(false) }

    val detail = uiState.selectedMemberDetail?.takeIf { it.member.id == memberId }

    Scaffold(
        containerColor = GymColors.Background,
        topBar = {
            TopAppBar(
                title = { Text(detail?.member?.fullName ?: "Member Profile") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    if (detail != null) {
                        IconButton(onClick = { showEdit = true }) {
                            Icon(Icons.Outlined.Edit, contentDescription = "Edit")
                        }
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = GymColors.Surface)
            )
        }
    ) { innerPadding ->
        if (uiState.detailLoading && detail == null) {
            LoadingView("Loading member profile...")
            return@Scaffold
        }

        if (detail == null) {
            Column(modifier = Modifier.padding(innerPadding).padding(16.dp)) {
                ErrorBanner(message = uiState.error ?: "Member not found.")
            }
            return@Scaffold
        }

        val member = detail.member
        val latestMs = detail.memberships.firstOrNull()
        val latestEval = latestMs?.let { FormatUtils.getEffectiveMembershipState(it.status, it.endDate) }
        val suggestedStart = if (latestMs != null && latestEval?.state != EffectiveMembershipState.EXPIRED) {
            FormatUtils.addDaysToIsoDate(latestMs.endDate, 1)
        } else {
            FormatUtils.todayIsoDate()
        }

        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (!uiState.error.isNullOrBlank()) {
                item { ErrorBanner(message = uiState.error) }
            }

            // Header & Actions
            item {
                GymCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(member.fullName, style = MaterialTheme.typography.titleLarge)
                            Text(
                                "Joined ${FormatUtils.formatDate(member.joinDate)} · ${member.phone}",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                        StatusBadge(
                            text = if (member.status == "active") "Active" else "Deactivated",
                            tone = if (member.status == "active") BadgeTone.SUCCESS else BadgeTone.NEUTRAL
                        )
                    }
                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { showRenew = true },
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = GymColors.Slate900),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Outlined.Refresh, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text(if (latestMs != null) "Renew Plan" else "Assign Plan")
                        }
                        OutlinedButton(
                            onClick = { onToggleStatus(member.id, member.status) },
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Text(if (member.status == "active") "Deactivate" else "Reactivate")
                        }
                    }
                }
            }

            // Financial Summary
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    GymCard(modifier = Modifier.weight(1f)) {
                        Text("Billed", style = MaterialTheme.typography.bodySmall)
                        Text(
                            FormatUtils.formatCurrency(detail.totalBilled, currency),
                            fontWeight = FontWeight.SemiBold,
                            color = GymColors.Slate900
                        )
                    }
                    GymCard(modifier = Modifier.weight(1f)) {
                        Text("Paid", style = MaterialTheme.typography.bodySmall)
                        Text(
                            FormatUtils.formatCurrency(detail.totalPaid, currency),
                            fontWeight = FontWeight.SemiBold,
                            color = GymColors.EmeraldText
                        )
                    }
                    GymCard(modifier = Modifier.weight(1f)) {
                        Text("Due", style = MaterialTheme.typography.bodySmall)
                        Text(
                            FormatUtils.formatCurrency(detail.outstandingBalance, currency),
                            fontWeight = FontWeight.SemiBold,
                            color = if (detail.outstandingBalance > 0) GymColors.AmberText else GymColors.Slate900
                        )
                    }
                }
            }

            // Digital Member QR Pass
            uiState.selectedMemberQrPass?.let { pass ->
                item {
                    GymCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Digital QR Pass", style = MaterialTheme.typography.titleMedium)
                            StatusBadge(
                                text = if (pass.isActive) "Active" else "Revoked",
                                tone = if (pass.isActive) BadgeTone.SUCCESS else BadgeTone.DANGER
                            )
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            if (pass.isActive) {
                                QrCodeImage(content = pass.token, size = 120.dp)
                            }
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    "Scan at reception for quick check-in.",
                                    style = MaterialTheme.typography.bodySmall
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedButton(
                                        onClick = { onRegenerateQrPass(member.id) },
                                        shape = RoundedCornerShape(8.dp)
                                    ) {
                                        Text(if (pass.isActive) "Regenerate" else "Re-activate")
                                    }
                                    if (pass.isActive) {
                                        TextButton(onClick = { onRevokeQrPass(member.id) }) {
                                            Text("Revoke", color = GymColors.RedText)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Membership History
            item {
                GymCard {
                    Text(
                        "Membership History (${detail.memberships.size})",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Spacer(Modifier.height(10.dp))
                    if (detail.memberships.isEmpty()) {
                        Text("No memberships assigned yet.", style = MaterialTheme.typography.bodySmall)
                    } else {
                        detail.memberships.forEachIndexed { idx, ms ->
                            if (idx > 0) HorizontalDivider(color = GymColors.Border, modifier = Modifier.padding(vertical = 8.dp))
                            val eval = FormatUtils.getEffectiveMembershipState(ms.status, ms.endDate)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(ms.planName, fontWeight = FontWeight.Medium, color = GymColors.Slate900)
                                    Text(
                                        "${FormatUtils.formatDate(ms.startDate)} → ${FormatUtils.formatDate(ms.endDate)} · ${FormatUtils.formatCurrency(ms.price, currency)}",
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                when (eval.state) {
                                    EffectiveMembershipState.ACTIVE -> StatusBadge("Active", BadgeTone.SUCCESS)
                                    EffectiveMembershipState.EXPIRING_SOON -> StatusBadge("${eval.daysRemaining}d left", BadgeTone.WARNING)
                                    EffectiveMembershipState.EXPIRED -> StatusBadge("Expired", BadgeTone.DANGER)
                                    else -> StatusBadge("Cancelled", BadgeTone.NEUTRAL)
                                }
                            }
                        }
                    }
                }
            }

            // Payment History
            item {
                GymCard {
                    Text(
                        "Payment History (${detail.payments.size})",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Spacer(Modifier.height(10.dp))
                    if (detail.payments.isEmpty()) {
                        Text("No payments recorded yet.", style = MaterialTheme.typography.bodySmall)
                    } else {
                        detail.payments.forEachIndexed { idx, p ->
                            if (idx > 0) HorizontalDivider(color = GymColors.Border, modifier = Modifier.padding(vertical = 8.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text(
                                        FormatUtils.formatCurrency(p.amount, currency),
                                        fontWeight = FontWeight.Medium,
                                        color = GymColors.Slate900
                                    )
                                    Text(
                                        "${FormatUtils.formatDate(p.paymentDate)} · ${p.paymentMethod.replace('_', ' ').uppercase()}",
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                StatusBadge(
                                    text = p.status,
                                    tone = when (p.status) {
                                        "paid" -> BadgeTone.SUCCESS
                                        "partial" -> BadgeTone.WARNING
                                        "voided" -> BadgeTone.DANGER
                                        else -> BadgeTone.NEUTRAL
                                    }
                                )
                            }
                        }
                    }
                }
            }

            // Attendance History
            item {
                GymCard {
                    Text(
                        "Recent Attendance (${detail.attendance.size})",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Spacer(Modifier.height(10.dp))
                    if (detail.attendance.isEmpty()) {
                        Text("No attendance check-ins recorded yet.", style = MaterialTheme.typography.bodySmall)
                    } else {
                        detail.attendance.take(20).forEachIndexed { idx, att ->
                            if (idx > 0) HorizontalDivider(color = GymColors.Border, modifier = Modifier.padding(vertical = 6.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(FormatUtils.formatDate(att.attendanceDate), color = GymColors.Slate900)
                                Text(FormatUtils.formatTime(att.checkInAt), style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showRenew && detail != null) {
        val latest = detail.memberships.firstOrNull()
        val eval = latest?.let { FormatUtils.getEffectiveMembershipState(it.status, it.endDate) }
        val start = if (latest != null && eval?.state != EffectiveMembershipState.EXPIRED) {
            FormatUtils.addDaysToIsoDate(latest.endDate, 1)
        } else {
            FormatUtils.todayIsoDate()
        }
        AssignMembershipDialog(
            member = detail.member,
            plans = uiState.plans,
            currency = currency,
            defaultStartDate = start,
            mutating = uiState.mutating,
            onDismiss = { showRenew = false },
            onConfirm = { params ->
                onAssignOrRenew(params) { showRenew = false }
            }
        )
    }

    if (showEdit && detail != null) {
        EditMemberDialog(
            member = detail.member,
            mutating = uiState.mutating,
            onDismiss = { showEdit = false },
            onSave = { name, phone, email, age, emergency, joinDate ->
                onUpdateMember(
                    detail.member.id,
                    name,
                    phone,
                    email,
                    age,
                    detail.member.gender,
                    emergency,
                    joinDate,
                    detail.member.notes
                ) {
                    showEdit = false
                }
            }
        )
    }
}

@Composable
private fun EditMemberDialog(
    member: GymMember,
    mutating: Boolean,
    onDismiss: () -> Unit,
    onSave: (String, String, String?, Int?, String?, String) -> Unit
) {
    var fullName by remember { mutableStateOf(member.fullName) }
    var phone by remember { mutableStateOf(member.phone) }
    var email by remember { mutableStateOf(member.email.orEmpty()) }
    var ageText by remember { mutableStateOf(member.age?.toString().orEmpty()) }
    var emergency by remember { mutableStateOf(member.emergencyContact.orEmpty()) }
    var joinDate by remember { mutableStateOf(member.joinDate) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Edit Member") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = fullName,
                    onValueChange = { fullName = it },
                    label = { Text("Full Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = phone,
                    onValueChange = { phone = it },
                    label = { Text("Phone") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = ageText,
                    onValueChange = { ageText = it },
                    label = { Text("Age") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = emergency,
                    onValueChange = { emergency = it },
                    label = { Text("Emergency Contact") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    onSave(
                        fullName,
                        phone,
                        email,
                        ageText.trim().toIntOrNull(),
                        emergency,
                        joinDate
                    )
                },
                enabled = !mutating,
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(containerColor = GymColors.Slate900)
            ) {
                Text(if (mutating) "Saving..." else "Save")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = GymColors.Slate700)
            }
        }
    )
}
