package com.gymos.app.data.repository

import com.gymos.app.core.network.SupabaseClientProvider
import com.gymos.app.data.models.Gym
import com.gymos.app.data.models.Profile
import com.gymos.app.data.models.RegisterGymOwnerParams
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.auth.providers.builtin.Email
import io.github.jan.supabase.auth.status.SessionStatus
import io.github.jan.supabase.postgrest.postgrest
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

data class GymUserSession(
    val userId: String,
    val email: String?,
    val profile: Profile?,
    val gym: Gym?
)

sealed interface SignUpOutcome {
    data object SignedInWithGym : SignUpOutcome
    data class NeedsEmailConfirmation(val email: String) : SignUpOutcome
}

class AuthRepository {
    private val client = SupabaseClientProvider.client

    val sessionStatus: StateFlow<SessionStatus>
        get() = client.auth.sessionStatus

    suspend fun getCurrentGymSession(): GymUserSession? {
        val user = client.auth.currentUserOrNull() ?: return null
        val profile = client.postgrest["profiles"]
            .select {
                filter { eq("id", user.id) }
            }
            .decodeSingleOrNull<Profile>()

        if (profile == null) {
            return GymUserSession(
                userId = user.id,
                email = user.email,
                profile = null,
                gym = null
            )
        }

        val gym = client.postgrest["gyms"]
            .select {
                filter { eq("id", profile.gymId) }
            }
            .decodeSingleOrNull<Gym>()

        return GymUserSession(
            userId = user.id,
            email = user.email,
            profile = profile,
            gym = gym
        )
    }

    suspend fun signIn(email: String, password: String): GymUserSession? {
        client.auth.signInWith(Email) {
            this.email = email.trim()
            this.password = password
        }
        return getCurrentGymSession()
    }

    suspend fun signUp(
        fullName: String,
        gymName: String,
        phone: String?,
        email: String,
        password: String
    ): SignUpOutcome {
        client.auth.signUpWith(Email) {
            this.email = email.trim()
            this.password = password
            data = buildJsonObject {
                put("full_name", fullName.trim())
                put("gym_name", gymName.trim())
                if (!phone.isNullOrBlank()) put("phone", phone.trim())
            }
        }

        val session = client.auth.currentSessionOrNull()
        return if (session != null) {
            client.postgrest.rpc(
                function = "register_gym_owner",
                parameters = Json.encodeToJsonElement(
                    RegisterGymOwnerParams.serializer(),
                    RegisterGymOwnerParams(
                        fullName = fullName.trim(),
                        gymName = gymName.trim(),
                        gymPhone = phone?.trim()?.ifBlank { null },
                        gymEmail = email.trim()
                    )
                ).jsonObject
            )
            SignUpOutcome.SignedInWithGym
        } else {
            SignUpOutcome.NeedsEmailConfirmation(email.trim())
        }
    }

    suspend fun completeOnboarding(
        fullName: String,
        gymName: String,
        phone: String?,
        currency: String
    ) {
        val user = client.auth.currentUserOrNull()
            ?: error("Authentication required.")
        client.postgrest.rpc(
            function = "register_gym_owner",
            parameters = Json.encodeToJsonElement(
                RegisterGymOwnerParams.serializer(),
                RegisterGymOwnerParams(
                    fullName = fullName.trim(),
                    gymName = gymName.trim(),
                    gymPhone = phone?.trim()?.ifBlank { null },
                    gymEmail = user.email,
                    currency = currency
                )
            ).jsonObject
        )
    }

    suspend fun sendPasswordReset(email: String) {
        client.auth.resetPasswordForEmail(email.trim())
    }

    suspend fun signOut() {
        client.auth.signOut()
    }
}
