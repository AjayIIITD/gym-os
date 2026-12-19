package com.gymos.app.navigation

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.CurrencyRupee
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material.icons.outlined.Group
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.gymos.app.data.repository.GymUserSession
import com.gymos.app.feature.attendance.AttendanceScreen
import com.gymos.app.feature.authentication.AuthGateState
import com.gymos.app.feature.authentication.AuthViewModel
import com.gymos.app.feature.authentication.ForgotPasswordScreen
import com.gymos.app.feature.authentication.LoginScreen
import com.gymos.app.feature.authentication.OnboardingScreen
import com.gymos.app.feature.authentication.RegisterScreen
import com.gymos.app.feature.dashboard.DashboardScreen
import com.gymos.app.feature.dashboard.GymDataViewModel
import com.gymos.app.feature.members.MemberDetailScreen
import com.gymos.app.feature.members.MembersScreen
import com.gymos.app.feature.more.MoreScreen
import com.gymos.app.feature.payments.PaymentsScreen
import com.gymos.app.ui.components.LoadingView
import com.gymos.app.ui.theme.GymColors

private enum class MainTab(
    val route: String,
    val label: String,
    val icon: ImageVector
) {
    HOME("home", "Home", Icons.Outlined.Dashboard),
    MEMBERS("members", "Members", Icons.Outlined.Group),
    PAYMENTS("payments", "Payments", Icons.Outlined.CurrencyRupee),
    ATTENDANCE("attendance", "Attendance", Icons.Outlined.CalendarToday),
    MORE("more", "More", Icons.Outlined.MoreHoriz)
}

@Composable
fun GymOsRoot(
    authViewModel: AuthViewModel = viewModel(),
    dataViewModel: GymDataViewModel = viewModel()
) {
    val gateState by authViewModel.gateState.collectAsState()
    val formState by authViewModel.formState.collectAsState()

    when (val gate = gateState) {
        is AuthGateState.Initializing -> {
            LoadingView("Restoring GYM OS session...")
        }
        is AuthGateState.Unauthenticated -> {
            LaunchedEffect(Unit) { dataViewModel.stopSync() }
            val authNav = rememberNavController()
            NavHost(navController = authNav, startDestination = "login") {
                composable("login") {
                    LoginScreen(
                        formState = formState,
                        onSignIn = { email, password -> authViewModel.signIn(email, password) },
                        onNavigateRegister = {
                            authViewModel.clearMessages()
                            authNav.navigate("register")
                        },
                        onNavigateForgotPassword = {
                            authViewModel.clearMessages()
                            authNav.navigate("forgot")
                        }
                    )
                }
                composable("register") {
                    RegisterScreen(
                        formState = formState,
                        onSignUp = { name, gymName, phone, email, pass ->
                            authViewModel.signUp(name, gymName, phone, email, pass)
                        },
                        onNavigateLogin = {
                            authViewModel.clearMessages()
                            authNav.popBackStack()
                        }
                    )
                }
                composable("forgot") {
                    ForgotPasswordScreen(
                        formState = formState,
                        onSendReset = { email -> authViewModel.sendPasswordReset(email) },
                        onNavigateLogin = {
                            authViewModel.clearMessages()
                            authNav.popBackStack()
                        }
                    )
                }
            }
        }
        is AuthGateState.NeedsOnboarding -> {
            OnboardingScreen(
                formState = formState,
                onComplete = { fullName, gymName, phone, currency ->
                    authViewModel.completeOnboarding(fullName, gymName, phone, currency)
                },
                onSignOut = { authViewModel.signOut() }
            )
        }
        is AuthGateState.Authenticated -> {
            AuthenticatedShell(
                session = gate.session,
                dataViewModel = dataViewModel,
                onSignOut = { authViewModel.signOut() }
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AuthenticatedShell(
    session: GymUserSession,
    dataViewModel: GymDataViewModel,
    onSignOut: () -> Unit
) {
    val gym = session.gym ?: return
    val profile = session.profile ?: return
    val uiState by dataViewModel.uiState.collectAsState()
    val navController = rememberNavController()
    val snackbarHostState = remember { SnackbarHostState() }

    DisposableEffect(gym.id) {
        dataViewModel.startSync()
        onDispose { dataViewModel.stopSync() }
    }

    LaunchedEffect(uiState.actionMessage) {
        val msg = uiState.actionMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            dataViewModel.clearBanner()
        }
    }

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route
    val showBottomBar = MainTab.entries.any { it.route == currentRoute }
    val activeTab = MainTab.entries.firstOrNull { it.route == currentRoute } ?: MainTab.HOME

    Scaffold(
        containerColor = GymColors.Background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            if (showBottomBar) {
                TopAppBar(
                    title = {
                        Text(
                            text = if (activeTab == MainTab.HOME) gym.name else activeTab.label,
                            fontWeight = FontWeight.SemiBold
                        )
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = GymColors.Surface,
                        titleContentColor = GymColors.Slate900
                    )
                )
            }
        },
        bottomBar = {
            if (showBottomBar) {
                NavigationBar(containerColor = GymColors.Surface) {
                    MainTab.entries.forEach { tab ->
                        NavigationBarItem(
                            selected = currentRoute == tab.route,
                            onClick = {
                                navController.navigate(tab.route) {
                                    popUpTo(MainTab.HOME.route) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = { Icon(tab.icon, contentDescription = tab.label) },
                            label = { Text(tab.label) }
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = MainTab.HOME.route,
            modifier = Modifier.padding(innerPadding)
        ) {
            composable(MainTab.HOME.route) {
                DashboardScreen(
                    uiState = uiState,
                    currency = gym.currency,
                    onRefresh = { dataViewModel.refreshAll() },
                    onOpenMember = { id -> navController.navigate("member/$id") },
                    onNavigateMembers = { navController.navigate(MainTab.MEMBERS.route) },
                    onNavigatePayments = { navController.navigate(MainTab.PAYMENTS.route) },
                    onNavigateAttendance = { navController.navigate(MainTab.ATTENDANCE.route) }
                )
            }
            composable(MainTab.MEMBERS.route) {
                MembersScreen(
                    uiState = uiState,
                    gymId = gym.id,
                    currency = gym.currency,
                    onRefresh = { dataViewModel.refreshAll() },
                    onOpenMember = { id -> navController.navigate("member/$id") },
                    onAddMember = { name, phone, email, age, gender, emergency, joinDate, notes, plan, onDone ->
                        dataViewModel.addMember(
                            gymId = gym.id,
                            fullName = name,
                            phone = phone,
                            email = email,
                            age = age,
                            gender = gender,
                            emergencyContact = emergency,
                            joinDate = joinDate,
                            notes = notes,
                            initialPlan = plan,
                            onDone = onDone
                        )
                    }
                )
            }
            composable(
                route = "member/{id}",
                arguments = listOf(navArgument("id") { type = NavType.StringType })
            ) { entry ->
                val memberId = entry.arguments?.getString("id") ?: return@composable
                MemberDetailScreen(
                    memberId = memberId,
                    uiState = uiState,
                    currency = gym.currency,
                    onLoadDetail = { dataViewModel.loadMemberDetail(it) },
                    onBack = { navController.popBackStack() },
                    onUpdateMember = { id, name, phone, email, age, gender, emergency, joinDate, notes, onDone ->
                        dataViewModel.updateMember(
                            memberId = id,
                            fullName = name,
                            phone = phone,
                            email = email,
                            age = age,
                            gender = gender,
                            emergencyContact = emergency,
                            joinDate = joinDate,
                            notes = notes,
                            onDone = onDone
                        )
                    },
                    onToggleStatus = { id, status -> dataViewModel.toggleMemberStatus(id, status) },
                    onAssignOrRenew = { params, onDone ->
                        dataViewModel.assignOrRenewMembership(params, refreshMemberId = memberId, onDone = onDone)
                    },
                    onRegenerateQrPass = { dataViewModel.regenerateMemberQrPass(it) },
                    onRevokeQrPass = { dataViewModel.revokeMemberQrPass(it) }
                )
            }
            composable(MainTab.PAYMENTS.route) {
                PaymentsScreen(
                    uiState = uiState,
                    currency = gym.currency,
                    onRefresh = { dataViewModel.refreshAll() },
                    onRecordPayment = { params, onDone ->
                        dataViewModel.recordPayment(params, onDone)
                    }
                )
            }
            composable(MainTab.ATTENDANCE.route) {
                AttendanceScreen(
                    uiState = uiState,
                    gymId = gym.id,
                    userId = session.userId,
                    onRefresh = { dataViewModel.refreshAll() },
                    onMarkAttendance = { gId, mId, uId ->
                        dataViewModel.markAttendance(gId, mId, uId)
                    },
                    onDeleteAttendance = { attId ->
                        dataViewModel.deleteAttendance(attId)
                    },
                    onScanQrToken = { token ->
                        dataViewModel.scanMemberQrAttendance(token)
                    },
                    onClearScanResult = {
                        dataViewModel.clearScanResult()
                    }
                )
            }
            composable(MainTab.MORE.route) {
                MoreScreen(
                    gym = gym,
                    profile = profile,
                    uiState = uiState,
                    onAssignOrRenew = { params, onDone ->
                        dataViewModel.assignOrRenewMembership(params, onDone = onDone)
                    },
                    onApproveRegistration = { dataViewModel.approveRegistrationRequest(it) },
                    onRejectRegistration = { dataViewModel.rejectRegistrationRequest(it) },
                    onToggleRegistrationQr = { dataViewModel.toggleGymRegistrationQr() },
                    onRegenerateRegistrationQr = { dataViewModel.regenerateGymRegistrationQr() },
                    onSignOut = onSignOut
                )
            }
        }
    }
}
