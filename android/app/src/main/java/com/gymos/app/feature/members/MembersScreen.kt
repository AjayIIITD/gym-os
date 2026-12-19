package com.gymos.app.feature.members

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Group
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.gymos.app.core.common.EffectiveMembershipState
import com.gymos.app.core.common.FormatUtils
import com.gymos.app.data.models.AssignOrRenewMembershipParams
import com.gymos.app.data.models.MembershipPlan
import com.gymos.app.data.repository.MemberWithMembership
import com.gymos.app.feature.dashboard.GymAppUiState
import com.gymos.app.ui.components.BadgeTone
import com.gymos.app.ui.components.EmptyStateCard
import com.gymos.app.ui.components.ErrorBanner
import com.gymos.app.ui.components.GymCard
import com.gymos.app.ui.components.LoadingView
import com.gymos.app.ui.components.StatusBadge
import com.gymos.app.ui.theme.GymColors

private enum class MemberFilter(val label: String) {
    ALL("All"),
    ACTIVE("Active"),
    EXPIRING("Expiring ≤7d"),
    EXPIRED("Expired"),
    INACTIVE("Inactive")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MembersScreen(
    uiState: GymAppUiState,
    gymId: String,
    currency: String,
    onRefresh: () -> Unit,
    onOpenMember: (String) -> Unit,
    onAddMember: (
        fullName: String,
        phone: String,
        email: String?,
        age: Int?,
        gender: String?,
        emergencyContact: String?,
        joinDate: String,
        notes: String?,
        initialPlan: AssignOrRenewMembershipParams?,
        onDone: () -> Unit
    ) -> Unit
) {
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf(MemberFilter.ALL) }
    var showAddDialog by remember { mutableStateOf(false) }

    val filtered = remember(uiState.members, search, filter) {
        val q = search.trim().lowercase()
        uiState.members.filter { item ->
            val m = item.member
            val matchesQuery = q.isEmpty() ||
                m.fullName.lowercase().contains(q) ||
                m.phone.lowercase().contains(q)
            if (!matchesQuery) return@filter false

            when (filter) {
                MemberFilter.ALL -> true
                MemberFilter.INACTIVE -> m.status == "inactive"
                MemberFilter.ACTIVE -> m.status == "active" &&
                    (item.effectiveState == EffectiveMembershipState.ACTIVE ||
                        item.effectiveState == EffectiveMembershipState.EXPIRING_SOON)
                MemberFilter.EXPIRING -> item.effectiveState == EffectiveMembershipState.EXPIRING_SOON
                MemberFilter.EXPIRED -> item.effectiveState == EffectiveMembershipState.EXPIRED
            }
        }
    }

    Scaffold(
        containerColor = GymColors.Background,
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showAddDialog = true },
                containerColor = GymColors.Slate900,
                contentColor = Color.White
            ) {
                Icon(Icons.Outlined.Add, contentDescription = "Add Member")
            }
        }
    ) { innerPadding ->
        if (uiState.loading && uiState.members.isEmpty()) {
            Box(Modifier.padding(innerPadding)) {
                LoadingView("Loading members...")
            }
            return@Scaffold
        }

        PullToRefreshBox(
            isRefreshing = uiState.refreshing,
            onRefresh = onRefresh,
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (!uiState.error.isNullOrBlank()) {
                    item { ErrorBanner(message = uiState.error, onRetry = onRefresh) }
                }

                item {
                    OutlinedTextField(
                        value = search,
                        onValueChange = { search = it },
                        placeholder = { Text("Search by name or phone...") },
                        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp)
                    )
                }

                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        MemberFilter.entries.forEach { f ->
                            FilterChip(
                                selected = filter == f,
                                onClick = { filter = f },
                                label = { Text(f.label) }
                            )
                        }
                    }
                }

                if (filtered.isEmpty()) {
                    item {
                        EmptyStateCard(
                            icon = Icons.Outlined.Group,
                            title = if (uiState.members.isEmpty()) "No members yet" else "No matching members",
                            description = if (uiState.members.isEmpty())
                                "Tap + to register your first gym member."
                            else "Try adjusting your search or status filter."
                        )
                    }
                } else {
                    items(filtered, key = { it.member.id }) { item ->
                        MemberListRow(
                            item = item,
                            currency = currency,
                            onClick = { onOpenMember(item.member.id) }
                        )
                    }
                }

                item { Spacer(Modifier.height(64.dp)) }
            }
        }
    }

    if (showAddDialog) {
        AddMemberDialog(
            plans = uiState.plans.filter { it.isActive },
            currency = currency,
            mutating = uiState.mutating,
            onDismiss = { showAddDialog = false },
            onSave = { name, phone, email, age, gender, emergency, joinDate, notes, plan ->
                onAddMember(name, phone, email, age, gender, emergency, joinDate, notes, plan) {
                    showAddDialog = false
                }
            }
        )
    }
}

@Composable
private fun MemberListRow(
    item: MemberWithMembership,
    currency: String,
    onClick: () -> Unit
) {
    val m = item.member
    GymCard(onClick = onClick) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = m.fullName,
                    fontWeight = FontWeight.SemiBold,
                    color = GymColors.Slate900
                )
                Text(
                    text = m.phone,
                    style = MaterialTheme.typography.bodySmall
                )
            }
            Spacer(Modifier.width(8.dp))
            when {
                m.status == "inactive" -> StatusBadge("Inactive", BadgeTone.NEUTRAL)
                item.effectiveState == EffectiveMembershipState.ACTIVE ->
                    StatusBadge("Active", BadgeTone.SUCCESS)
                item.effectiveState == EffectiveMembershipState.EXPIRING_SOON ->
                    StatusBadge("${item.daysRemaining ?: 0}d left", BadgeTone.WARNING)
                item.effectiveState == EffectiveMembershipState.EXPIRED ->
                    StatusBadge("Expired", BadgeTone.DANGER)
                else -> StatusBadge("No Plan", BadgeTone.NEUTRAL)
            }
        }
        if (item.latestMembership != null) {
            Spacer(Modifier.height(8.dp))
            Text(
                text = "${item.latestMembership.planName} · ${FormatUtils.formatCurrency(item.latestMembership.price, currency)} · ends ${FormatUtils.formatDate(item.latestMembership.endDate)}",
                style = MaterialTheme.typography.bodySmall
            )
        }
    }
}

@Composable
private fun AddMemberDialog(
    plans: List<MembershipPlan>,
    currency: String,
    mutating: Boolean,
    onDismiss: () -> Unit,
    onSave: (
        fullName: String,
        phone: String,
        email: String?,
        age: Int?,
        gender: String?,
        emergencyContact: String?,
        joinDate: String,
        notes: String?,
        initialPlan: AssignOrRenewMembershipParams?
    ) -> Unit
) {
    var fullName by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var ageText by remember { mutableStateOf("") }
    var emergency by remember { mutableStateOf("") }
    var joinDate by remember { mutableStateOf(FormatUtils.todayIsoDate()) }

    var assignPlan by remember { mutableStateOf(plans.isNotEmpty()) }
    val firstPlan = plans.firstOrNull()
    var planName by remember { mutableStateOf(firstPlan?.name ?: "Monthly") }
    var durationDays by remember { mutableStateOf((firstPlan?.durationDays ?: 30).toString()) }
    var planPrice by remember { mutableStateOf((firstPlan?.price ?: 1500.0).toString()) }
    var error by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add Member") },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (!error.isNullOrBlank()) {
                    Text(error!!, color = GymColors.RedText, style = MaterialTheme.typography.bodySmall)
                }

                OutlinedTextField(
                    value = fullName,
                    onValueChange = { fullName = it },
                    label = { Text("Full Name *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = phone,
                    onValueChange = { phone = it },
                    label = { Text("Phone Number *") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email (optional)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = ageText,
                        onValueChange = { ageText = it },
                        label = { Text("Age (opt)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = joinDate,
                        onValueChange = { joinDate = it },
                        label = { Text("Join Date") },
                        singleLine = true,
                        modifier = Modifier.weight(1.4f)
                    )
                }
                OutlinedTextField(
                    value = emergency,
                    onValueChange = { emergency = it },
                    label = { Text("Emergency Contact (optional)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(
                        checked = assignPlan,
                        onCheckedChange = { assignPlan = it }
                    )
                    Text("Assign initial membership", style = MaterialTheme.typography.bodyMedium)
                }

                if (assignPlan) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = planName,
                            onValueChange = { planName = it },
                            label = { Text("Plan") },
                            singleLine = true,
                            modifier = Modifier.weight(1.2f)
                        )
                        OutlinedTextField(
                            value = durationDays,
                            onValueChange = { durationDays = it },
                            label = { Text("Days") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(0.8f)
                        )
                    }
                    OutlinedTextField(
                        value = planPrice,
                        onValueChange = { planPrice = it },
                        label = { Text("Price ($currency)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (fullName.trim().length < 2) {
                        error = "Full name must be at least 2 characters."
                        return@Button
                    }
                    if (phone.trim().length < 6) {
                        error = "Phone number must be at least 6 characters."
                        return@Button
                    }
                    val parsedAge = ageText.trim().takeIf { it.isNotEmpty() }?.toIntOrNull()
                    if (ageText.isNotBlank() && (parsedAge == null || parsedAge <= 0 || parsedAge >= 120)) {
                        error = "Enter a valid age (1–119)."
                        return@Button
                    }
                    val initial = if (assignPlan) {
                        val days = durationDays.toIntOrNull() ?: 0
                        val price = planPrice.toDoubleOrNull() ?: -1.0
                        if (days <= 0 || price < 0) {
                            error = "Enter valid plan days and price."
                            return@Button
                        }
                        AssignOrRenewMembershipParams(
                            memberId = "",
                            planId = firstPlan?.takeIf { it.name == planName }?.id,
                            planName = planName.trim(),
                            durationType = firstPlan?.takeIf { it.name == planName }?.durationType ?: "custom",
                            durationDays = days,
                            price = price,
                            startDate = joinDate.trim()
                        )
                    } else null

                    onSave(fullName, phone, email, parsedAge, null, emergency, joinDate, null, initial)
                },
                enabled = !mutating,
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(containerColor = GymColors.Slate900)
            ) {
                Text(if (mutating) "Saving..." else "Add Member")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = GymColors.Slate700)
            }
        }
    )
}
