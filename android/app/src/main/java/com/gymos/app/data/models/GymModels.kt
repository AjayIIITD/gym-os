package com.gymos.app.data.models

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Gym(
    val id: String,
    val name: String,
    val phone: String? = null,
    val email: String? = null,
    val address: String? = null,
    val currency: String = "INR",
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = ""
)

@Serializable
data class Profile(
    val id: String,
    @SerialName("gym_id") val gymId: String,
    @SerialName("full_name") val fullName: String,
    val role: String = "owner",
    val phone: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = ""
)

@Serializable
data class GymMember(
    val id: String,
    @SerialName("gym_id") val gymId: String,
    @SerialName("full_name") val fullName: String,
    val phone: String,
    val email: String? = null,
    val age: Int? = null,
    val gender: String? = null,
    @SerialName("emergency_contact") val emergencyContact: String? = null,
    @SerialName("join_date") val joinDate: String,
    val status: String = "active",
    val notes: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = ""
)

@Serializable
data class GymMemberInsert(
    @SerialName("gym_id") val gymId: String,
    @SerialName("full_name") val fullName: String,
    val phone: String,
    val email: String? = null,
    val age: Int? = null,
    val gender: String? = null,
    @SerialName("emergency_contact") val emergencyContact: String? = null,
    @SerialName("join_date") val joinDate: String,
    val status: String = "active",
    val notes: String? = null
)

@Serializable
data class MembershipPlan(
    val id: String,
    @SerialName("gym_id") val gymId: String,
    val name: String,
    @SerialName("duration_type") val durationType: String,
    @SerialName("duration_days") val durationDays: Int,
    val price: Double,
    @SerialName("is_active") val isActive: Boolean = true,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = ""
)

@Serializable
data class Membership(
    val id: String,
    @SerialName("gym_id") val gymId: String,
    @SerialName("member_id") val memberId: String,
    @SerialName("plan_id") val planId: String? = null,
    @SerialName("plan_name") val planName: String,
    @SerialName("duration_type") val durationType: String,
    val price: Double,
    @SerialName("start_date") val startDate: String,
    @SerialName("end_date") val endDate: String,
    val status: String = "active",
    @SerialName("created_by") val createdBy: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = ""
)

@Serializable
data class Payment(
    val id: String,
    @SerialName("gym_id") val gymId: String,
    @SerialName("member_id") val memberId: String,
    @SerialName("membership_id") val membershipId: String? = null,
    val amount: Double,
    @SerialName("payment_date") val paymentDate: String,
    @SerialName("payment_method") val paymentMethod: String,
    val status: String = "paid",
    val notes: String? = null,
    @SerialName("recorded_by") val recordedBy: String? = null,
    @SerialName("voided_at") val voidedAt: String? = null,
    @SerialName("voided_by") val voidedBy: String? = null,
    @SerialName("void_reason") val voidReason: String? = null,
    @SerialName("created_at") val createdAt: String = ""
)

@Serializable
data class Attendance(
    val id: String,
    @SerialName("gym_id") val gymId: String,
    @SerialName("member_id") val memberId: String,
    @SerialName("attendance_date") val attendanceDate: String,
    @SerialName("check_in_at") val checkInAt: String = "",
    @SerialName("marked_by") val markedBy: String? = null,
    val source: String = "manual",
    @SerialName("created_at") val createdAt: String = ""
)

@Serializable
data class GymRegistrationQr(
    val id: String,
    @SerialName("gym_id") val gymId: String,
    val token: String,
    val enabled: Boolean = true,
    @SerialName("welcome_message") val welcomeMessage: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = ""
)

@Serializable
data class RegistrationRequest(
    val id: String,
    @SerialName("gym_id") val gymId: String,
    @SerialName("customer_name") val customerName: String,
    val phone: String,
    val email: String? = null,
    @SerialName("date_of_birth") val dateOfBirth: String? = null,
    val gender: String? = null,
    @SerialName("emergency_contact") val emergencyContact: String? = null,
    @SerialName("membership_plan_id") val membershipPlanId: String? = null,
    @SerialName("plan_name_snapshot") val planNameSnapshot: String,
    @SerialName("plan_duration_days_snapshot") val planDurationDaysSnapshot: Int,
    @SerialName("plan_duration_type_snapshot") val planDurationTypeSnapshot: String = "custom",
    @SerialName("plan_price_snapshot") val planPriceSnapshot: Double,
    @SerialName("registration_status") val registrationStatus: String = "pending",
    @SerialName("payment_method_choice") val paymentMethodChoice: String = "pay_at_gym",
    @SerialName("payment_status") val paymentStatus: String = "pending",
    @SerialName("created_member_id") val createdMemberId: String? = null,
    @SerialName("rejection_reason") val rejectionReason: String? = null,
    @SerialName("created_at") val createdAt: String = ""
)

@Serializable
data class MemberQrPass(
    val id: String,
    @SerialName("gym_id") val gymId: String,
    @SerialName("member_id") val memberId: String,
    val token: String,
    @SerialName("is_active") val isActive: Boolean = true,
    @SerialName("revoked_at") val revokedAt: String? = null
)

@Serializable
data class ScanQrAttendanceResult(
    val status: String,
    @SerialName("member_id") val memberId: String? = null,
    @SerialName("member_name") val memberName: String? = null,
    @SerialName("plan_name") val planName: String? = null,
    @SerialName("expiry_date") val expiryDate: String? = null,
    @SerialName("check_in_at") val checkInAt: String? = null,
    val message: String
)

@Serializable
data class AttendanceInsert(
    @SerialName("gym_id") val gymId: String,
    @SerialName("member_id") val memberId: String,
    @SerialName("attendance_date") val attendanceDate: String,
    @SerialName("marked_by") val markedBy: String
)

// RPC Request Payloads matching supabase/migrations/0001_initial_schema.sql
@Serializable
data class RegisterGymOwnerParams(
    @SerialName("p_full_name") val fullName: String,
    @SerialName("p_gym_name") val gymName: String,
    @SerialName("p_gym_phone") val gymPhone: String? = null,
    @SerialName("p_gym_email") val gymEmail: String? = null,
    @SerialName("p_gym_address") val gymAddress: String? = null,
    @SerialName("p_currency") val currency: String = "INR"
)

@Serializable
data class AssignOrRenewMembershipParams(
    @SerialName("p_member_id") val memberId: String,
    @SerialName("p_plan_id") val planId: String? = null,
    @SerialName("p_plan_name") val planName: String,
    @SerialName("p_duration_type") val durationType: String,
    @SerialName("p_duration_days") val durationDays: Int,
    @SerialName("p_price") val price: Double,
    @SerialName("p_start_date") val startDate: String
)

@Serializable
data class RecordPaymentParams(
    @SerialName("p_member_id") val memberId: String,
    @SerialName("p_membership_id") val membershipId: String? = null,
    @SerialName("p_amount") val amount: Double,
    @SerialName("p_payment_date") val paymentDate: String,
    @SerialName("p_payment_method") val paymentMethod: String,
    @SerialName("p_notes") val notes: String? = null
)
