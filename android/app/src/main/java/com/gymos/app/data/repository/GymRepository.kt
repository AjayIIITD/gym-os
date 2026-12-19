package com.gymos.app.data.repository

import com.gymos.app.core.common.EffectiveMembershipState
import com.gymos.app.core.common.FormatUtils
import com.gymos.app.core.network.SupabaseClientProvider
import com.gymos.app.data.models.AssignOrRenewMembershipParams
import com.gymos.app.data.models.Attendance
import com.gymos.app.data.models.AttendanceInsert
import com.gymos.app.data.models.GymMember
import com.gymos.app.data.models.GymMemberInsert
import com.gymos.app.data.models.GymRegistrationQr
import com.gymos.app.data.models.MemberQrPass
import com.gymos.app.data.models.Membership
import com.gymos.app.data.models.MembershipPlan
import com.gymos.app.data.models.Payment
import com.gymos.app.data.models.RecordPaymentParams
import com.gymos.app.data.models.RegistrationRequest
import com.gymos.app.data.models.ScanQrAttendanceResult
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import io.github.jan.supabase.postgrest.postgrest
import io.github.jan.supabase.postgrest.query.Order
import io.github.jan.supabase.realtime.PostgresAction
import io.github.jan.supabase.realtime.channel
import io.github.jan.supabase.realtime.postgresChangeFlow
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlin.math.max

data class MemberWithMembership(
    val member: GymMember,
    val latestMembership: Membership?,
    val effectiveState: EffectiveMembershipState,
    val daysRemaining: Int?
)

data class MemberDetail(
    val member: GymMember,
    val memberships: List<Membership>,
    val payments: List<Payment>,
    val attendance: List<Attendance>,
    val totalBilled: Double,
    val totalPaid: Double,
    val outstandingBalance: Double
)

data class MemberBalance(
    val member: GymMember,
    val totalBilled: Double,
    val totalPaid: Double,
    val outstandingBalance: Double
)

data class MembershipAlert(
    val membership: Membership,
    val member: GymMember,
    val daysRemaining: Int
)

data class DashboardSummary(
    val totalMembers: Int,
    val activeMemberships: Int,
    val expiredMemberships: Int,
    val expiringSoonCount: Int,
    val monthlyCollections: Double,
    val totalCollections: Double,
    val pendingPaymentsAmount: Double,
    val pendingPaymentsCount: Int,
    val todayAttendanceCount: Int,
    val expiringSoonAlerts: List<MembershipAlert>,
    val expiredAlerts: List<MembershipAlert>,
    val pendingBalances: List<MemberBalance>,
    val recentPayments: List<Pair<Payment, GymMember?>>,
    val todayAttendance: List<Pair<Attendance, GymMember?>>
)

class GymRepository {
    private val client = SupabaseClientProvider.client

    suspend fun fetchMembersWithLatestMembership(): List<MemberWithMembership> {
        val members = client.postgrest["gym_members"]
            .select { order("created_at", Order.DESCENDING) }
            .decodeList<GymMember>()

        val memberships = client.postgrest["memberships"]
            .select { order("end_date", Order.DESCENDING) }
            .decodeList<Membership>()

        val latestByMember = mutableMapOf<String, Membership>()
        for (ms in memberships) {
            if (!latestByMember.containsKey(ms.memberId)) {
                latestByMember[ms.memberId] = ms
            }
        }

        return members.map { member ->
            val latest = latestByMember[member.id]
            if (latest == null) {
                MemberWithMembership(
                    member = member,
                    latestMembership = null,
                    effectiveState = EffectiveMembershipState.NONE,
                    daysRemaining = null
                )
            } else {
                val eval = FormatUtils.getEffectiveMembershipState(latest.status, latest.endDate)
                MemberWithMembership(
                    member = member,
                    latestMembership = latest,
                    effectiveState = eval.state,
                    daysRemaining = eval.daysRemaining
                )
            }
        }
    }

    suspend fun createMember(
        gymId: String,
        fullName: String,
        phone: String,
        email: String?,
        age: Int?,
        gender: String?,
        emergencyContact: String?,
        joinDate: String,
        notes: String?,
        initialPlan: AssignOrRenewMembershipParams?
    ): GymMember {
        val inserted = client.postgrest["gym_members"]
            .insert(
                GymMemberInsert(
                    gymId = gymId,
                    fullName = fullName.trim(),
                    phone = phone.trim(),
                    email = email?.trim()?.ifBlank { null },
                    age = age,
                    gender = gender?.ifBlank { null },
                    emergencyContact = emergencyContact?.trim()?.ifBlank { null },
                    joinDate = joinDate,
                    status = "active",
                    notes = notes?.trim()?.ifBlank { null }
                )
            ) { select() }
            .decodeSingle<GymMember>()

        if (initialPlan != null) {
            client.postgrest.rpc(
                function = "assign_or_renew_membership",
                parameters = Json.encodeToJsonElement(
                    AssignOrRenewMembershipParams.serializer(),
                    initialPlan.copy(memberId = inserted.id)
                ).jsonObject
            )
        }
        return inserted
    }

    suspend fun updateMember(
        memberId: String,
        fullName: String,
        phone: String,
        email: String?,
        age: Int?,
        gender: String?,
        emergencyContact: String?,
        joinDate: String,
        notes: String?
    ) {
        client.postgrest["gym_members"].update({
            set("full_name", fullName.trim())
            set("phone", phone.trim())
            set("email", email?.trim()?.ifBlank { null })
            set("age", age)
            set("gender", gender?.ifBlank { null })
            set("emergency_contact", emergencyContact?.trim()?.ifBlank { null })
            set("join_date", joinDate)
            set("notes", notes?.trim()?.ifBlank { null })
        }) {
            filter { eq("id", memberId) }
        }
    }

    suspend fun setMemberStatus(memberId: String, status: String) {
        client.postgrest["gym_members"].update({
            set("status", status)
        }) {
            filter { eq("id", memberId) }
        }
    }

    suspend fun fetchMemberDetail(memberId: String): MemberDetail? {
        val member = client.postgrest["gym_members"]
            .select { filter { eq("id", memberId) } }
            .decodeSingleOrNull<GymMember>() ?: return null

        val memberships = client.postgrest["memberships"]
            .select {
                filter { eq("memberId".let { "member_id" }, memberId) }
                order("start_date", Order.DESCENDING)
            }
            .decodeList<Membership>()

        val payments = client.postgrest["payments"]
            .select {
                filter { eq("member_id", memberId) }
                order("payment_date", Order.DESCENDING)
                order("created_at", Order.DESCENDING)
            }
            .decodeList<Payment>()

        val attendance = client.postgrest["attendance"]
            .select {
                filter { eq("member_id", memberId) }
                order("attendance_date", Order.DESCENDING)
                limit(90)
            }
            .decodeList<Attendance>()

        val totalBilled = memberships
            .filter { it.status != "cancelled" }
            .sumOf { it.price }
        val totalPaid = payments
            .filter { it.status != "voided" }
            .sumOf { it.amount }
        val outstanding = max(0.0, totalBilled - totalPaid)

        return MemberDetail(
            member = member,
            memberships = memberships,
            payments = payments,
            attendance = attendance,
            totalBilled = totalBilled,
            totalPaid = totalPaid,
            outstandingBalance = outstanding
        )
    }

    suspend fun fetchMembershipPlans(activeOnly: Boolean = true): List<MembershipPlan> {
        return client.postgrest["membership_plans"]
            .select {
                if (activeOnly) filter { eq("is_active", true) }
                order("duration_days", Order.ASCENDING)
            }
            .decodeList<MembershipPlan>()
    }

    suspend fun fetchMemberships(): List<Pair<Membership, GymMember?>> {
        val members = client.postgrest["gym_members"]
            .select()
            .decodeList<GymMember>()
            .associateBy { it.id }

        val memberships = client.postgrest["memberships"]
            .select { order("end_date", Order.DESCENDING) }
            .decodeList<Membership>()

        return memberships.map { it to members[it.memberId] }
    }

    suspend fun assignOrRenewMembership(params: AssignOrRenewMembershipParams) {
        client.postgrest.rpc(
            function = "assign_or_renew_membership",
            parameters = Json.encodeToJsonElement(
                AssignOrRenewMembershipParams.serializer(),
                params
            ).jsonObject
        )
    }

    suspend fun fetchPaymentsAndBalances(): Triple<List<Pair<Payment, GymMember?>>, List<MemberBalance>, DoubleArray> {
        val members = client.postgrest["gym_members"]
            .select { order("full_name", Order.ASCENDING) }
            .decodeList<GymMember>()
        val memberMap = members.associateBy { it.id }

        val memberships = client.postgrest["memberships"]
            .select()
            .decodeList<Membership>()

        val payments = client.postgrest["payments"]
            .select {
                order("payment_date", Order.DESCENDING)
                order("created_at", Order.DESCENDING)
            }
            .decodeList<Payment>()

        val billedByMember = mutableMapOf<String, Double>()
        for (ms in memberships) {
            if (ms.status == "cancelled") continue
            billedByMember[ms.memberId] = (billedByMember[ms.memberId] ?: 0.0) + ms.price
        }

        val monthPrefix = FormatUtils.currentMonthPrefix()
        var monthly = 0.0
        var total = 0.0
        val paidByMember = mutableMapOf<String, Double>()

        for (p in payments) {
            if (p.status == "voided") continue
            total += p.amount
            if (p.paymentDate.startsWith(monthPrefix)) monthly += p.amount
            paidByMember[p.memberId] = (paidByMember[p.memberId] ?: 0.0) + p.amount
        }

        val balances = members.map { m ->
            val billed = billedByMember[m.id] ?: 0.0
            val paid = paidByMember[m.id] ?: 0.0
            MemberBalance(
                member = m,
                totalBilled = billed,
                totalPaid = paid,
                outstandingBalance = max(0.0, billed - paid)
            )
        }.sortedByDescending { it.outstandingBalance }

        val outstandingTotal = balances.sumOf { it.outstandingBalance }
        return Triple(
            payments.map { it to memberMap[it.memberId] },
            balances,
            doubleArrayOf(monthly, total, outstandingTotal)
        )
    }

    suspend fun recordPayment(params: RecordPaymentParams) {
        client.postgrest.rpc(
            function = "record_payment",
            parameters = Json.encodeToJsonElement(
                RecordPaymentParams.serializer(),
                params
            ).jsonObject
        )
    }

    suspend fun fetchAttendance(limit: Long = 200): List<Pair<Attendance, GymMember?>> {
        val members = client.postgrest["gym_members"]
            .select()
            .decodeList<GymMember>()
            .associateBy { it.id }

        val records = client.postgrest["attendance"]
            .select {
                order("attendance_date", Order.DESCENDING)
                order("check_in_at", Order.DESCENDING)
                limit(limit)
            }
            .decodeList<Attendance>()

        return records.map { it to members[it.memberId] }
    }

    suspend fun markAttendance(gymId: String, memberId: String, markedBy: String, date: String) {
        client.postgrest["attendance"].insert(
            AttendanceInsert(
                gymId = gymId,
                memberId = memberId,
                attendanceDate = date,
                markedBy = markedBy
            )
        )
    }

    suspend fun deleteAttendance(attendanceId: String) {
        client.postgrest["attendance"].delete {
            filter { eq("id", attendanceId) }
        }
    }

    suspend fun fetchDashboardSummary(): DashboardSummary {
        val today = FormatUtils.todayIsoDate()
        val members = client.postgrest["gym_members"]
            .select { order("created_at", Order.DESCENDING) }
            .decodeList<GymMember>()
        val memberMap = members.associateBy { it.id }

        val memberships = client.postgrest["memberships"]
            .select { order("end_date", Order.DESCENDING) }
            .decodeList<Membership>()

        val payments = client.postgrest["payments"]
            .select {
                order("payment_date", Order.DESCENDING)
                order("created_at", Order.DESCENDING)
            }
            .decodeList<Payment>()

        val attendance = client.postgrest["attendance"]
            .select {
                order("attendance_date", Order.DESCENDING)
                order("check_in_at", Order.DESCENDING)
                limit(100)
            }
            .decodeList<Attendance>()

        val latestByMember = mutableMapOf<String, Membership>()
        for (ms in memberships) {
            if (!latestByMember.containsKey(ms.memberId)) {
                latestByMember[ms.memberId] = ms
            }
        }

        var activeCount = 0
        var expiredCount = 0
        val expiringAlerts = mutableListOf<MembershipAlert>()
        val expiredAlerts = mutableListOf<MembershipAlert>()

        for ((memberId, ms) in latestByMember) {
            val member = memberMap[memberId] ?: continue
            if (member.status == "inactive") continue
            val eval = FormatUtils.getEffectiveMembershipState(ms.status, ms.endDate)
            when (eval.state) {
                EffectiveMembershipState.ACTIVE -> activeCount++
                EffectiveMembershipState.EXPIRING_SOON -> {
                    activeCount++
                    expiringAlerts += MembershipAlert(ms, member, eval.daysRemaining)
                }
                EffectiveMembershipState.EXPIRED -> {
                    expiredCount++
                    expiredAlerts += MembershipAlert(ms, member, eval.daysRemaining)
                }
                else -> {}
            }
        }

        val billedByMember = mutableMapOf<String, Double>()
        for (ms in memberships) {
            if (ms.status == "cancelled") continue
            billedByMember[ms.memberId] = (billedByMember[ms.memberId] ?: 0.0) + ms.price
        }

        val monthPrefix = FormatUtils.currentMonthPrefix()
        var monthly = 0.0
        var total = 0.0
        val paidByMember = mutableMapOf<String, Double>()
        for (p in payments) {
            if (p.status == "voided") continue
            total += p.amount
            if (p.paymentDate.startsWith(monthPrefix)) monthly += p.amount
            paidByMember[p.memberId] = (paidByMember[p.memberId] ?: 0.0) + p.amount
        }

        val pendingBalances = members.mapNotNull { m ->
            val billed = billedByMember[m.id] ?: 0.0
            val paid = paidByMember[m.id] ?: 0.0
            val out = max(0.0, billed - paid)
            if (out > 0.0) MemberBalance(m, billed, paid, out) else null
        }.sortedByDescending { it.outstandingBalance }

        val todayAtt = attendance.filter { it.attendanceDate == today }

        return DashboardSummary(
            totalMembers = members.size,
            activeMemberships = activeCount,
            expiredMemberships = expiredCount,
            expiringSoonCount = expiringAlerts.size,
            monthlyCollections = monthly,
            totalCollections = total,
            pendingPaymentsAmount = pendingBalances.sumOf { it.outstandingBalance },
            pendingPaymentsCount = pendingBalances.size,
            todayAttendanceCount = todayAtt.size,
            expiringSoonAlerts = expiringAlerts.sortedBy { it.daysRemaining },
            expiredAlerts = expiredAlerts.sortedByDescending { it.membership.endDate },
            pendingBalances = pendingBalances,
            recentPayments = payments.take(6).map { it to memberMap[it.memberId] },
            todayAttendance = todayAtt.take(8).map { it to memberMap[it.memberId] }
        )
    }

    /**
     * Subscribes to Supabase Realtime Postgres changes so Web <-> Android
     * stay synchronized across members, memberships, payments, and attendance.
     */
    suspend fun subscribeToGymChanges(): Flow<Unit> {
        val channel = client.channel("gym-os-realtime")
        val membersFlow = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "gym_members"
        }.map { }
        val membershipsFlow = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "memberships"
        }.map { }
        val paymentsFlow = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "payments"
        }.map { }
        val attendanceFlow = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "attendance"
        }.map { }
        val registrationsFlow = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "registration_requests"
        }.map { }
        channel.subscribe()
        return merge(membersFlow, membershipsFlow, paymentsFlow, attendanceFlow, registrationsFlow)
    }

    suspend fun ensureGymRegistrationQr(): GymRegistrationQr {
        return client.postgrest.rpc("ensure_gym_registration_qr").decodeAs<GymRegistrationQr>()
    }

    suspend fun toggleGymRegistrationQr(id: String, enabled: Boolean): GymRegistrationQr {
        return client.postgrest["gym_registration_qr"].update({
            set("enabled", enabled)
        }) {
            filter { eq("id", id) }
            select()
        }.decodeSingle<GymRegistrationQr>()
    }

    suspend fun regenerateGymRegistrationQr(): GymRegistrationQr {
        return client.postgrest.rpc("regenerate_gym_registration_qr").decodeAs<GymRegistrationQr>()
    }

    suspend fun fetchRegistrationRequests(): List<RegistrationRequest> {
        return client.postgrest["registration_requests"]
            .select { order("created_at", Order.DESCENDING) }
            .decodeList<RegistrationRequest>()
    }

    suspend fun approveRegistrationRequest(requestId: String) {
        client.postgrest.rpc(
            function = "approve_registration_request",
            parameters = buildJsonObject { put("p_request_id", requestId) }
        )
    }

    suspend fun rejectRegistrationRequest(requestId: String, reason: String? = null) {
        client.postgrest.rpc(
            function = "reject_registration_request",
            parameters = buildJsonObject {
                put("p_request_id", requestId)
                if (!reason.isNullOrBlank()) put("p_reason", reason.trim())
            }
        )
    }

    suspend fun fetchOrCreateMemberQrPass(memberId: String): MemberQrPass {
        val existing = client.postgrest["member_qr_passes"]
            .select { filter { eq("member_id", memberId) } }
            .decodeSingleOrNull<MemberQrPass>()
        return existing ?: regenerateMemberQrPass(memberId)
    }

    suspend fun regenerateMemberQrPass(memberId: String): MemberQrPass {
        return client.postgrest.rpc(
            function = "regenerate_member_qr_pass",
            parameters = buildJsonObject { put("p_member_id", memberId) }
        ).decodeAs<MemberQrPass>()
    }

    suspend fun revokeMemberQrPass(memberId: String): MemberQrPass {
        return client.postgrest.rpc(
            function = "revoke_member_qr_pass",
            parameters = buildJsonObject { put("p_member_id", memberId) }
        ).decodeAs<MemberQrPass>()
    }

    suspend fun scanMemberQrAttendance(token: String): ScanQrAttendanceResult {
        return client.postgrest.rpc(
            function = "scan_member_qr_attendance",
            parameters = buildJsonObject { put("p_token", token.trim()) }
        ).decodeAs<ScanQrAttendanceResult>()
    }
}
