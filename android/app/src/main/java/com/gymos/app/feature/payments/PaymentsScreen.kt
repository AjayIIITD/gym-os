package com.gymos.app.feature.payments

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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CurrencyRupee
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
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
import androidx.compose.ui.unit.sp
import com.gymos.app.core.common.FormatUtils
import com.gymos.app.data.models.RecordPaymentParams
import com.gymos.app.data.repository.MemberBalance
import com.gymos.app.feature.dashboard.GymAppUiState
import com.gymos.app.ui.components.BadgeTone
import com.gymos.app.ui.components.EmptyStateCard
import com.gymos.app.ui.components.ErrorBanner
import com.gymos.app.ui.components.GymCard
import com.gymos.app.ui.components.LoadingView
import com.gymos.app.ui.components.StatCard
import com.gymos.app.ui.components.StatusBadge
import com.gymos.app.ui.theme.GymColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PaymentsScreen(
    uiState: GymAppUiState,
    currency: String,
    onRefresh: () -> Unit,
    onRecordPayment: (RecordPaymentParams, () -> Unit) -> Unit
) {
    var search by remember { mutableStateOf("") }
    var showRecordDialog by remember { mutableStateOf(false) }
    var preselectedBalance by remember { mutableStateOf<MemberBalance?>(null) }

    val pendingBalances = remember(uiState.memberBalances) {
        uiState.memberBalances.filter { it.outstandingBalance > 0 }
    }

    val filteredPayments = remember(uiState.payments, search) {
        val q = search.trim().lowercase()
        if (q.isEmpty()) uiState.payments
        else uiState.payments.filter { (p, m) ->
            (m?.fullName?.lowercase()?.contains(q) == true) ||
                (m?.phone?.lowercase()?.contains(q) == true) ||
                p.paymentMethod.lowercase().contains(q)
        }
    }

    Scaffold(
        containerColor = GymColors.Background,
        floatingActionButton = {
            if (uiState.memberBalances.isNotEmpty()) {
                FloatingActionButton(
                    onClick = {
                        preselectedBalance = null
                        showRecordDialog = true
                    },
                    containerColor = GymColors.Slate900,
                    contentColor = Color.White
                ) {
                    Icon(Icons.Outlined.Add, contentDescription = "Record Payment")
                }
            }
        }
    ) { innerPadding ->
        if (uiState.loading && uiState.payments.isEmpty()) {
            Box(Modifier.padding(innerPadding)) {
                LoadingView("Loading payments...")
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
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StatCard(
                            label = "This Month",
                            value = FormatUtils.formatCurrency(uiState.monthlyCollections, currency),
                            icon = Icons.Outlined.CurrencyRupee,
                            modifier = Modifier.weight(1f)
                        )
                        StatCard(
                            label = "Outstanding",
                            value = FormatUtils.formatCurrency(uiState.outstandingTotal, currency),
                            icon = Icons.Outlined.CurrencyRupee,
                            valueColor = if (uiState.outstandingTotal > 0) GymColors.AmberText else GymColors.Slate900,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                if (pendingBalances.isNotEmpty()) {
                    item {
                        GymCard {
                            Text(
                                "Pending Balances (${pendingBalances.size})",
                                style = MaterialTheme.typography.titleMedium
                            )
                            Spacer(Modifier.height(8.dp))
                            pendingBalances.take(4).forEach { bal ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 6.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(bal.member.fullName, fontWeight = FontWeight.Medium, color = GymColors.Slate900)
                                        Text(
                                            "Due: ${FormatUtils.formatCurrency(bal.outstandingBalance, currency)}",
                                            color = GymColors.AmberText,
                                            style = MaterialTheme.typography.bodySmall
                                        )
                                    }
                                    Button(
                                        onClick = {
                                            preselectedBalance = bal
                                            showRecordDialog = true
                                        },
                                        shape = RoundedCornerShape(8.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = GymColors.Slate900),
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                    ) {
                                        Text("Collect", fontSize = 12.sp)
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    OutlinedTextField(
                        value = search,
                        onValueChange = { search = it },
                        placeholder = { Text("Search payments by member or method...") },
                        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp)
                    )
                }

                if (filteredPayments.isEmpty()) {
                    item {
                        EmptyStateCard(
                            icon = Icons.Outlined.CurrencyRupee,
                            title = "No payments recorded",
                            description = "Tap + to record cash, UPI, or bank transfer payments."
                        )
                    }
                } else {
                    items(filteredPayments, key = { it.first.id }) { (payment, member) ->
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
                                        "${FormatUtils.formatDate(payment.paymentDate)} · ${payment.paymentMethod.replace('_', ' ').uppercase()}",
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    Text(
                                        FormatUtils.formatCurrency(payment.amount, currency),
                                        fontWeight = FontWeight.SemiBold,
                                        color = GymColors.Slate900
                                    )
                                    Spacer(Modifier.height(4.dp))
                                    StatusBadge(
                                        text = payment.status,
                                        tone = when (payment.status) {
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

                item { Spacer(Modifier.height(64.dp)) }
            }
        }
    }

    if (showRecordDialog) {
        RecordPaymentDialog(
            balances = uiState.memberBalances,
            memberships = uiState.memberships.map { it.first },
            preselected = preselectedBalance,
            currency = currency,
            mutating = uiState.mutating,
            onDismiss = { showRecordDialog = false },
            onConfirm = { params ->
                onRecordPayment(params) { showRecordDialog = false }
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RecordPaymentDialog(
    balances: List<MemberBalance>,
    memberships: List<com.gymos.app.data.models.Membership>,
    preselected: MemberBalance?,
    currency: String,
    mutating: Boolean,
    onDismiss: () -> Unit,
    onConfirm: (RecordPaymentParams) -> Unit
) {
    var selectedBalance by remember { mutableStateOf(preselected ?: balances.firstOrNull()) }
    var memberExpanded by remember { mutableStateOf(false) }

    val memberMemberships = remember(selectedBalance, memberships) {
        memberships.filter { it.memberId == selectedBalance?.member?.id && it.status != "cancelled" }
    }
    var selectedMembership by remember(selectedBalance) { mutableStateOf(memberMemberships.firstOrNull()) }
    var method by remember { mutableStateOf("upi") }
    var methodExpanded by remember { mutableStateOf(false) }
    var amountText by remember {
        mutableStateOf(
            preselected?.outstandingBalance?.takeIf { it > 0 }?.toString() ?: ""
        )
    }
    var paymentDate by remember { mutableStateOf(FormatUtils.todayIsoDate()) }
    var notes by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Record Payment") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Partial payments are supported; balances update automatically.",
                    style = MaterialTheme.typography.bodySmall
                )
                if (!error.isNullOrBlank()) {
                    Text(error!!, color = GymColors.RedText, style = MaterialTheme.typography.bodySmall)
                }

                ExposedDropdownMenuBox(
                    expanded = memberExpanded,
                    onExpandedChange = { memberExpanded = it }
                ) {
                    OutlinedTextField(
                        value = selectedBalance?.let {
                            "${it.member.fullName} (Due: ${FormatUtils.formatCurrency(it.outstandingBalance, currency)})"
                        } ?: "Select member",
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Member") },
                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = memberExpanded) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .menuAnchor(MenuAnchorType.PrimaryNotEditable)
                    )
                    ExposedDropdownMenu(
                        expanded = memberExpanded,
                        onDismissRequest = { memberExpanded = false }
                    ) {
                        balances.forEach { b ->
                            DropdownMenuItem(
                                text = {
                                    Text("${b.member.fullName} · Due ${FormatUtils.formatCurrency(b.outstandingBalance, currency)}")
                                },
                                onClick = {
                                    selectedBalance = b
                                    memberExpanded = false
                                }
                            )
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = amountText,
                        onValueChange = { amountText = it },
                        label = { Text("Amount ($currency)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f)
                    )

                    ExposedDropdownMenuBox(
                        expanded = methodExpanded,
                        onExpandedChange = { methodExpanded = it },
                        modifier = Modifier.weight(1f)
                    ) {
                        OutlinedTextField(
                            value = method.replace('_', ' ').uppercase(),
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Method") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = methodExpanded) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .menuAnchor(MenuAnchorType.PrimaryNotEditable)
                        )
                        ExposedDropdownMenu(
                            expanded = methodExpanded,
                            onDismissRequest = { methodExpanded = false }
                        ) {
                            listOf("upi", "cash", "bank_transfer", "other").forEach { m ->
                                DropdownMenuItem(
                                    text = { Text(m.replace('_', ' ').uppercase()) },
                                    onClick = {
                                        method = m
                                        methodExpanded = false
                                    }
                                )
                            }
                        }
                    }
                }

                OutlinedTextField(
                    value = paymentDate,
                    onValueChange = { paymentDate = it },
                    label = { Text("Payment Date (YYYY-MM-DD)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = { Text("Notes (optional)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val member = selectedBalance?.member
                    val amt = amountText.toDoubleOrNull()
                    if (member == null) {
                        error = "Please select a member."
                        return@Button
                    }
                    if (amt == null || amt <= 0) {
                        error = "Payment amount must be greater than 0."
                        return@Button
                    }
                    onConfirm(
                        RecordPaymentParams(
                            memberId = member.id,
                            membershipId = selectedMembership?.id,
                            amount = amt,
                            paymentDate = paymentDate.trim(),
                            paymentMethod = method,
                            notes = notes.trim().ifBlank { null }
                        )
                    )
                },
                enabled = !mutating,
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(containerColor = GymColors.Slate900)
            ) {
                Text(if (mutating) "Recording..." else "Save Payment")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = GymColors.Slate700)
            }
        }
    )
}
