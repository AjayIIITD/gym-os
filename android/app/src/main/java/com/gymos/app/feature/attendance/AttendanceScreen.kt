package com.gymos.app.feature.attendance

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
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.QrCodeScanner
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.gymos.app.core.common.EffectiveMembershipState
import com.gymos.app.core.common.FormatUtils
import com.gymos.app.feature.dashboard.GymAppUiState
import com.gymos.app.ui.components.BadgeTone
import com.gymos.app.ui.components.EmptyStateCard
import com.gymos.app.ui.components.ErrorBanner
import com.gymos.app.ui.components.GymCard
import com.gymos.app.ui.components.LoadingView
import com.gymos.app.ui.components.StatusBadge
import com.gymos.app.ui.theme.GymColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttendanceScreen(
    uiState: GymAppUiState,
    gymId: String,
    userId: String,
    onRefresh: () -> Unit,
    onMarkAttendance: (String, String, String) -> Unit,
    onDeleteAttendance: (String) -> Unit,
    onScanQrToken: (String) -> Unit,
    onClearScanResult: () -> Unit
) {
    var tab by remember { mutableStateOf("today") }
    var search by remember { mutableStateOf("") }
    var showScanner by remember { mutableStateOf(false) }
    val today = FormatUtils.todayIsoDate()

    if (uiState.loading && uiState.members.isEmpty()) {
        LoadingView("Loading attendance...")
        return
    }

    val activeMembers = remember(uiState.members, search) {
        val q = search.trim().lowercase()
        uiState.members.filter {
            it.member.status == "active" &&
                (q.isEmpty() || it.member.fullName.lowercase().contains(q) || it.member.phone.lowercase().contains(q))
        }
    }

    val todayCheckedInIds = remember(uiState.attendance, today) {
        uiState.attendance
            .filter { it.first.attendanceDate == today }
            .associateBy { it.first.memberId }
    }

    PullToRefreshBox(
        isRefreshing = uiState.refreshing,
        onRefresh = onRefresh,
        modifier = Modifier.fillMaxSize()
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
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = tab == "today",
                            onClick = { tab = "today" },
                            label = { Text("Today (${todayCheckedInIds.size})") }
                        )
                        FilterChip(
                            selected = tab == "history",
                            onClick = { tab = "history" },
                            label = { Text("History (${uiState.attendance.size})") }
                        )
                    }
                    Button(
                        onClick = {
                            onClearScanResult()
                            showScanner = true
                        },
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = GymColors.Slate900),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Icon(Icons.Outlined.QrCodeScanner, contentDescription = null)
                        Spacer(Modifier.width(4.dp))
                        Text("Scan QR", fontSize = 12.sp)
                    }
                }
            }

            if (tab == "today") {
                item {
                    OutlinedTextField(
                        value = search,
                        onValueChange = { search = it },
                        placeholder = { Text("Search member to check in...") },
                        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp)
                    )
                }

                if (activeMembers.isEmpty()) {
                    item {
                        EmptyStateCard(
                            icon = Icons.Outlined.CalendarToday,
                            title = "No active members",
                            description = "Add active members first to mark daily attendance."
                        )
                    }
                } else {
                    items(activeMembers, key = { it.member.id }) { item ->
                        val checkedIn = todayCheckedInIds[item.member.id]
                        GymCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        item.member.fullName,
                                        fontWeight = FontWeight.SemiBold,
                                        color = GymColors.Slate900
                                    )
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(item.member.phone, style = MaterialTheme.typography.bodySmall)
                                        if (item.effectiveState == EffectiveMembershipState.EXPIRED) {
                                            Spacer(Modifier.width(6.dp))
                                            StatusBadge("Expired", BadgeTone.DANGER)
                                        }
                                    }
                                }
                                if (checkedIn != null) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        StatusBadge(
                                            text = if (checkedIn.first.source == "qr") "Checked In · QR" else "Checked In",
                                            tone = BadgeTone.SUCCESS
                                        )
                                        IconButton(
                                            onClick = { onDeleteAttendance(checkedIn.first.id) },
                                            enabled = !uiState.mutating
                                        ) {
                                            Icon(
                                                Icons.Outlined.DeleteOutline,
                                                contentDescription = "Undo check-in",
                                                tint = GymColors.Slate400
                                            )
                                        }
                                    }
                                } else {
                                    Button(
                                        onClick = { onMarkAttendance(gymId, item.member.id, userId) },
                                        enabled = !uiState.mutating,
                                        shape = RoundedCornerShape(8.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = GymColors.Slate900),
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                    ) {
                                        Icon(Icons.Outlined.Check, contentDescription = null)
                                        Spacer(Modifier.width(4.dp))
                                        Text("Present", fontSize = 12.sp)
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                if (uiState.attendance.isEmpty()) {
                    item {
                        EmptyStateCard(
                            icon = Icons.Outlined.CalendarToday,
                            title = "No attendance history",
                            description = "Daily check-ins will appear here."
                        )
                    }
                } else {
                    items(uiState.attendance, key = { it.first.id }) { (att, member) ->
                        GymCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text(
                                        member?.fullName ?: "Member",
                                        fontWeight = FontWeight.Medium,
                                        color = GymColors.Slate900
                                    )
                                    Text(
                                        FormatUtils.formatDate(att.attendanceDate),
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    Text(
                                        FormatUtils.formatTime(att.checkInAt),
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                    Spacer(Modifier.height(2.dp))
                                    StatusBadge(
                                        text = if (att.source == "qr") "QR" else "Manual",
                                        tone = BadgeTone.NEUTRAL
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showScanner) {
        QrScannerDialog(
            scanning = uiState.scanning,
            scanResult = uiState.scanResult,
            onScanToken = onScanQrToken,
            onClearResult = onClearScanResult,
            onDismiss = {
                onClearScanResult()
                showScanner = false
            }
        )
    }
}
