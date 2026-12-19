package com.gymos.app.feature.dashboard

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.gymos.app.core.common.FormatUtils
import com.gymos.app.data.models.AssignOrRenewMembershipParams
import com.gymos.app.data.models.Attendance
import com.gymos.app.data.models.GymMember
import com.gymos.app.data.models.GymRegistrationQr
import com.gymos.app.data.models.MemberQrPass
import com.gymos.app.data.models.Membership
import com.gymos.app.data.models.MembershipPlan
import com.gymos.app.data.models.Payment
import com.gymos.app.data.models.RecordPaymentParams
import com.gymos.app.data.models.RegistrationRequest
import com.gymos.app.data.models.ScanQrAttendanceResult
import com.gymos.app.data.repository.DashboardSummary
import com.gymos.app.data.repository.GymRepository
import com.gymos.app.data.repository.MemberBalance
import com.gymos.app.data.repository.MemberDetail
import com.gymos.app.data.repository.MemberWithMembership
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class GymAppUiState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val mutating: Boolean = false,
    val error: String? = null,
    val actionMessage: String? = null,
    val dashboard: DashboardSummary? = null,
    val members: List<MemberWithMembership> = emptyList(),
    val plans: List<MembershipPlan> = emptyList(),
    val memberships: List<Pair<Membership, GymMember?>> = emptyList(),
    val payments: List<Pair<Payment, GymMember?>> = emptyList(),
    val memberBalances: List<MemberBalance> = emptyList(),
    val monthlyCollections: Double = 0.0,
    val totalCollections: Double = 0.0,
    val outstandingTotal: Double = 0.0,
    val attendance: List<Pair<Attendance, GymMember?>> = emptyList(),
    val selectedMemberDetail: MemberDetail? = null,
    val detailLoading: Boolean = false,
    val registrationQr: GymRegistrationQr? = null,
    val registrationRequests: List<RegistrationRequest> = emptyList(),
    val selectedMemberQrPass: MemberQrPass? = null,
    val scanResult: ScanQrAttendanceResult? = null,
    val scanning: Boolean = false
)

@OptIn(FlowPreview::class)
class GymDataViewModel(
    private val repository: GymRepository = GymRepository()
) : ViewModel() {

    private val _uiState = MutableStateFlow(GymAppUiState())
    val uiState: StateFlow<GymAppUiState> = _uiState.asStateFlow()

    private var realtimeJob: Job? = null

    fun startSync() {
        refreshAll(isInitial = true)
        if (realtimeJob?.isActive == true) return
        realtimeJob = viewModelScope.launch {
            runCatching {
                repository.subscribeToGymChanges()
                    .debounce(600L)
                    .collect {
                        refreshAll(isInitial = false)
                    }
            }
        }
    }

    fun stopSync() {
        realtimeJob?.cancel()
        realtimeJob = null
    }

    fun clearBanner() {
        _uiState.update { it.copy(error = null, actionMessage = null) }
    }

    fun refreshAll(isInitial: Boolean = false) {
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    loading = isInitial && it.dashboard == null,
                    refreshing = !isInitial,
                    error = null
                )
            }
            try {
                val dashboard = repository.fetchDashboardSummary()
                val members = repository.fetchMembersWithLatestMembership()
                val plans = repository.fetchMembershipPlans(activeOnly = false)
                val memberships = repository.fetchMemberships()
                val (payments, balances, totals) = repository.fetchPaymentsAndBalances()
                val attendance = repository.fetchAttendance(200)
                val registrationQr = runCatching { repository.ensureGymRegistrationQr() }.getOrNull()
                val registrations = runCatching { repository.fetchRegistrationRequests() }.getOrDefault(emptyList())

                _uiState.update {
                    it.copy(
                        loading = false,
                        refreshing = false,
                        dashboard = dashboard,
                        members = members,
                        plans = plans,
                        memberships = memberships,
                        payments = payments,
                        memberBalances = balances,
                        monthlyCollections = totals[0],
                        totalCollections = totals[1],
                        outstandingTotal = totals[2],
                        attendance = attendance,
                        registrationQr = registrationQr,
                        registrationRequests = registrations
                    )
                }
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(
                        loading = false,
                        refreshing = false,
                        error = FormatUtils.toFriendlyError(t, "Failed to sync gym data.")
                    )
                }
            }
        }
    }

    fun loadMemberDetail(memberId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(detailLoading = true, error = null) }
            try {
                val detail = repository.fetchMemberDetail(memberId)
                val qrPass = runCatching { repository.fetchOrCreateMemberQrPass(memberId) }.getOrNull()
                _uiState.update {
                    it.copy(
                        detailLoading = false,
                        selectedMemberDetail = detail,
                        selectedMemberQrPass = qrPass
                    )
                }
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(
                        detailLoading = false,
                        error = FormatUtils.toFriendlyError(t, "Failed to load member profile.")
                    )
                }
            }
        }
    }

    fun addMember(
        gymId: String,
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
    ) {
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                repository.createMember(
                    gymId = gymId,
                    fullName = fullName,
                    phone = phone,
                    email = email,
                    age = age,
                    gender = gender,
                    emergencyContact = emergencyContact,
                    joinDate = joinDate,
                    notes = notes,
                    initialPlan = initialPlan
                )
                _uiState.update { it.copy(mutating = false, actionMessage = "Member added.") }
                refreshAll()
                onDone()
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun updateMember(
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
    ) {
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                repository.updateMember(
                    memberId = memberId,
                    fullName = fullName,
                    phone = phone,
                    email = email,
                    age = age,
                    gender = gender,
                    emergencyContact = emergencyContact,
                    joinDate = joinDate,
                    notes = notes
                )
                _uiState.update { it.copy(mutating = false, actionMessage = "Member updated.") }
                loadMemberDetail(memberId)
                refreshAll()
                onDone()
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun toggleMemberStatus(memberId: String, currentStatus: String) {
        if (_uiState.value.mutating) return
        val next = if (currentStatus == "active") "inactive" else "active"
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                repository.setMemberStatus(memberId, next)
                _uiState.update {
                    it.copy(
                        mutating = false,
                        actionMessage = if (next == "active") "Member reactivated." else "Member deactivated."
                    )
                }
                loadMemberDetail(memberId)
                refreshAll()
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun assignOrRenewMembership(
        params: AssignOrRenewMembershipParams,
        refreshMemberId: String? = null,
        onDone: () -> Unit
    ) {
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                repository.assignOrRenewMembership(params)
                _uiState.update { it.copy(mutating = false, actionMessage = "Membership saved.") }
                if (refreshMemberId != null) loadMemberDetail(refreshMemberId)
                refreshAll()
                onDone()
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun recordPayment(
        params: RecordPaymentParams,
        onDone: () -> Unit
    ) {
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                repository.recordPayment(params)
                _uiState.update { it.copy(mutating = false, actionMessage = "Payment recorded.") }
                refreshAll()
                onDone()
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun markAttendance(gymId: String, memberId: String, markedBy: String) {
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                repository.markAttendance(
                    gymId = gymId,
                    memberId = memberId,
                    markedBy = markedBy,
                    date = FormatUtils.todayIsoDate()
                )
                _uiState.update { it.copy(mutating = false, actionMessage = "Attendance marked.") }
                refreshAll()
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun deleteAttendance(attendanceId: String) {
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                repository.deleteAttendance(attendanceId)
                _uiState.update { it.copy(mutating = false, actionMessage = "Check-in removed.") }
                refreshAll()
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun toggleGymRegistrationQr() {
        val current = _uiState.value.registrationQr ?: return
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                val updated = repository.toggleGymRegistrationQr(current.id, !current.enabled)
                _uiState.update {
                    it.copy(
                        mutating = false,
                        registrationQr = updated,
                        actionMessage = if (updated.enabled) "Public QR enabled." else "Public QR disabled."
                    )
                }
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun regenerateGymRegistrationQr() {
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                val updated = repository.regenerateGymRegistrationQr()
                _uiState.update {
                    it.copy(
                        mutating = false,
                        registrationQr = updated,
                        actionMessage = "Registration QR regenerated."
                    )
                }
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun approveRegistrationRequest(requestId: String) {
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                repository.approveRegistrationRequest(requestId)
                _uiState.update {
                    it.copy(mutating = false, actionMessage = "Registration approved & member created.")
                }
                refreshAll()
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun rejectRegistrationRequest(requestId: String) {
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                repository.rejectRegistrationRequest(requestId, null)
                _uiState.update {
                    it.copy(mutating = false, actionMessage = "Registration rejected.")
                }
                refreshAll()
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun regenerateMemberQrPass(memberId: String) {
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                val updated = repository.regenerateMemberQrPass(memberId)
                _uiState.update {
                    it.copy(
                        mutating = false,
                        selectedMemberQrPass = updated,
                        actionMessage = "Member QR pass regenerated."
                    )
                }
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun revokeMemberQrPass(memberId: String) {
        if (_uiState.value.mutating) return
        viewModelScope.launch {
            _uiState.update { it.copy(mutating = true, error = null) }
            try {
                val updated = repository.revokeMemberQrPass(memberId)
                _uiState.update {
                    it.copy(
                        mutating = false,
                        selectedMemberQrPass = updated,
                        actionMessage = "Member QR pass revoked."
                    )
                }
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(mutating = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun scanMemberQrAttendance(token: String) {
        if (_uiState.value.scanning || token.isBlank()) return
        viewModelScope.launch {
            _uiState.update { it.copy(scanning = true, error = null) }
            try {
                val res = repository.scanMemberQrAttendance(token)
                _uiState.update { it.copy(scanning = false, scanResult = res) }
                if (res.status == "success") {
                    refreshAll()
                }
            } catch (t: Throwable) {
                _uiState.update {
                    it.copy(
                        scanning = false,
                        scanResult = ScanQrAttendanceResult(
                            status = "invalid",
                            message = FormatUtils.toFriendlyError(t, "Failed to verify QR pass.")
                        )
                    )
                }
            }
        }
    }

    fun clearScanResult() {
        _uiState.update { it.copy(scanResult = null) }
    }
}
