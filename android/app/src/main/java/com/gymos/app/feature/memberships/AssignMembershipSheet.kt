package com.gymos.app.feature.memberships

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.gymos.app.core.common.FormatUtils
import com.gymos.app.data.models.AssignOrRenewMembershipParams
import com.gymos.app.data.models.GymMember
import com.gymos.app.data.models.MembershipPlan
import com.gymos.app.ui.theme.GymColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AssignMembershipDialog(
    member: GymMember,
    plans: List<MembershipPlan>,
    currency: String,
    defaultStartDate: String,
    mutating: Boolean,
    onDismiss: () -> Unit,
    onConfirm: (AssignOrRenewMembershipParams) -> Unit
) {
    val activePlans = remember(plans) { plans.filter { it.isActive } }
    var selectedPlan by remember { mutableStateOf(activePlans.firstOrNull()) }
    var planExpanded by remember { mutableStateOf(false) }

    var planName by remember { mutableStateOf(selectedPlan?.name ?: "Monthly") }
    var durationType by remember { mutableStateOf(selectedPlan?.durationType ?: "monthly") }
    var durationDaysText by remember { mutableStateOf((selectedPlan?.durationDays ?: 30).toString()) }
    var priceText by remember { mutableStateOf((selectedPlan?.price ?: 1500.0).toString()) }
    var startDate by remember { mutableStateOf(defaultStartDate) }
    var validationError by remember { mutableStateOf<String?>(null) }

    val parsedDays = durationDaysText.toIntOrNull() ?: 0
    val previewEndDate = runCatching {
        if (parsedDays > 0) FormatUtils.formatDate(FormatUtils.addDaysToIsoDate(startDate, (parsedDays - 1).toLong()))
        else "—"
    }.getOrElse { "—" }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Assign / Renew Membership") },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    "${member.fullName} · Previous history is preserved.",
                    style = MaterialTheme.typography.bodySmall
                )

                if (!validationError.isNullOrBlank()) {
                    Text(
                        validationError!!,
                        color = GymColors.RedText,
                        style = MaterialTheme.typography.bodySmall
                    )
                }

                ExposedDropdownMenuBox(
                    expanded = planExpanded,
                    onExpandedChange = { planExpanded = it }
                ) {
                    OutlinedTextField(
                        value = selectedPlan?.let {
                            "${it.name} (${it.durationDays}d · ${FormatUtils.formatCurrency(it.price, currency)})"
                        } ?: "Custom Plan",
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Template Plan") },
                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = planExpanded) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .menuAnchor(MenuAnchorType.PrimaryNotEditable)
                    )
                    ExposedDropdownMenu(
                        expanded = planExpanded,
                        onDismissRequest = { planExpanded = false }
                    ) {
                        activePlans.forEach { plan ->
                            DropdownMenuItem(
                                text = {
                                    Text("${plan.name} (${plan.durationDays}d · ${FormatUtils.formatCurrency(plan.price, currency)})")
                                },
                                onClick = {
                                    selectedPlan = plan
                                    planName = plan.name
                                    durationType = plan.durationType
                                    durationDaysText = plan.durationDays.toString()
                                    priceText = plan.price.toString()
                                    planExpanded = false
                                }
                            )
                        }
                        DropdownMenuItem(
                            text = { Text("Custom Duration") },
                            onClick = {
                                selectedPlan = null
                                planName = "Custom Plan"
                                durationType = "custom"
                                planExpanded = false
                            }
                        )
                    }
                }

                OutlinedTextField(
                    value = planName,
                    onValueChange = { planName = it },
                    label = { Text("Plan Label") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = durationDaysText,
                        onValueChange = { durationDaysText = it },
                        label = { Text("Days") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = priceText,
                        onValueChange = { priceText = it },
                        label = { Text("Price ($currency)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f)
                    )
                }

                OutlinedTextField(
                    value = startDate,
                    onValueChange = { startDate = it },
                    label = { Text("Start Date (YYYY-MM-DD)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Text(
                    "Calculated expiry: $previewEndDate",
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.Medium,
                    color = GymColors.Slate900
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val days = durationDaysText.toIntOrNull()
                    val price = priceText.toDoubleOrNull()
                    if (planName.isBlank()) {
                        validationError = "Plan label is required."
                        return@Button
                    }
                    if (days == null || days <= 0) {
                        validationError = "Duration days must be > 0."
                        return@Button
                    }
                    if (price == null || price < 0) {
                        validationError = "Enter a valid price."
                        return@Button
                    }
                    onConfirm(
                        AssignOrRenewMembershipParams(
                            memberId = member.id,
                            planId = selectedPlan?.id,
                            planName = planName.trim(),
                            durationType = durationType,
                            durationDays = days,
                            price = price,
                            startDate = startDate.trim()
                        )
                    )
                },
                enabled = !mutating,
                shape = RoundedCornerShape(10.dp),
                colors = ButtonDefaults.buttonColors(containerColor = GymColors.Slate900)
            ) {
                Text(if (mutating) "Saving..." else "Save Membership")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = GymColors.Slate700)
            }
        }
    )
}
