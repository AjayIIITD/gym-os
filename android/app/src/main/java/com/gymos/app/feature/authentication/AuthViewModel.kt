package com.gymos.app.feature.authentication

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.gymos.app.core.common.FormatUtils
import com.gymos.app.data.repository.AuthRepository
import com.gymos.app.data.repository.GymUserSession
import com.gymos.app.data.repository.SignUpOutcome
import io.github.jan.supabase.auth.status.SessionStatus
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface AuthGateState {
    data object Initializing : AuthGateState
    data object Unauthenticated : AuthGateState
    data class NeedsOnboarding(val userId: String, val email: String?) : AuthGateState
    data class Authenticated(val session: GymUserSession) : AuthGateState
}

data class AuthFormState(
    val loading: Boolean = false,
    val error: String? = null,
    val infoMessage: String? = null
)

class AuthViewModel(
    private val authRepository: AuthRepository = AuthRepository()
) : ViewModel() {

    private val _gateState = MutableStateFlow<AuthGateState>(AuthGateState.Initializing)
    val gateState: StateFlow<AuthGateState> = _gateState.asStateFlow()

    private val _formState = MutableStateFlow(AuthFormState())
    val formState: StateFlow<AuthFormState> = _formState.asStateFlow()

    init {
        viewModelScope.launch {
            authRepository.sessionStatus.collect { status ->
                when (status) {
                    is SessionStatus.Initializing -> {
                        _gateState.value = AuthGateState.Initializing
                    }
                    is SessionStatus.Authenticated -> {
                        loadGymSession()
                    }
                    is SessionStatus.NotAuthenticated,
                    is SessionStatus.RefreshFailure -> {
                        _gateState.value = AuthGateState.Unauthenticated
                    }
                }
            }
        }
    }

    fun clearMessages() {
        _formState.update { it.copy(error = null, infoMessage = null) }
    }

    fun loadGymSession() {
        viewModelScope.launch {
            try {
                val session = authRepository.getCurrentGymSession()
                if (session == null) {
                    _gateState.value = AuthGateState.Unauthenticated
                } else if (session.profile == null || session.gym == null) {
                    _gateState.value = AuthGateState.NeedsOnboarding(session.userId, session.email)
                } else {
                    _gateState.value = AuthGateState.Authenticated(session)
                }
            } catch (t: Throwable) {
                _formState.update {
                    it.copy(error = FormatUtils.toFriendlyError(t, "Failed to load gym profile."))
                }
            }
        }
    }

    fun signIn(email: String, password: String) {
        if (email.isBlank() || password.isEmpty()) {
            _formState.update { it.copy(error = "Please enter both email and password.") }
            return
        }
        viewModelScope.launch {
            _formState.update { AuthFormState(loading = true) }
            try {
                authRepository.signIn(email, password)
                loadGymSession()
                _formState.update { AuthFormState(loading = false) }
            } catch (t: Throwable) {
                _formState.update {
                    AuthFormState(loading = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun signUp(
        fullName: String,
        gymName: String,
        phone: String,
        email: String,
        password: String
    ) {
        if (fullName.trim().length < 2) {
            _formState.update { it.copy(error = "Owner name must be at least 2 characters.") }
            return
        }
        if (gymName.trim().length < 2) {
            _formState.update { it.copy(error = "Gym name must be at least 2 characters.") }
            return
        }
        if (password.length < 6) {
            _formState.update { it.copy(error = "Password must be at least 6 characters.") }
            return
        }
        viewModelScope.launch {
            _formState.update { AuthFormState(loading = true) }
            try {
                when (val outcome = authRepository.signUp(fullName, gymName, phone, email, password)) {
                    is SignUpOutcome.SignedInWithGym -> {
                        loadGymSession()
                        _formState.update { AuthFormState(loading = false) }
                    }
                    is SignUpOutcome.NeedsEmailConfirmation -> {
                        _formState.update {
                            AuthFormState(
                                loading = false,
                                infoMessage = "Confirmation link sent to ${outcome.email}. Verify your email and sign in."
                            )
                        }
                    }
                }
            } catch (t: Throwable) {
                _formState.update {
                    AuthFormState(loading = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun completeOnboarding(fullName: String, gymName: String, phone: String, currency: String) {
        if (fullName.trim().length < 2 || gymName.trim().length < 2) {
            _formState.update { it.copy(error = "Owner name and gym name must be at least 2 characters.") }
            return
        }
        viewModelScope.launch {
            _formState.update { AuthFormState(loading = true) }
            try {
                authRepository.completeOnboarding(fullName, gymName, phone, currency)
                loadGymSession()
                _formState.update { AuthFormState(loading = false) }
            } catch (t: Throwable) {
                _formState.update {
                    AuthFormState(loading = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun sendPasswordReset(email: String) {
        if (email.isBlank()) {
            _formState.update { it.copy(error = "Please enter your email address.") }
            return
        }
        viewModelScope.launch {
            _formState.update { AuthFormState(loading = true) }
            try {
                authRepository.sendPasswordReset(email)
                _formState.update {
                    AuthFormState(
                        loading = false,
                        infoMessage = "If an account exists for $email, a password reset link has been sent."
                    )
                }
            } catch (t: Throwable) {
                _formState.update {
                    AuthFormState(loading = false, error = FormatUtils.toFriendlyError(t))
                }
            }
        }
    }

    fun signOut() {
        viewModelScope.launch {
            runCatching { authRepository.signOut() }
            _gateState.value = AuthGateState.Unauthenticated
            _formState.value = AuthFormState()
        }
    }
}
