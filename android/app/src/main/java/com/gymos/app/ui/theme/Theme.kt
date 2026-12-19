package com.gymos.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object GymColors {
    val Background = Color(0xFFF8FAFC)
    val Surface = Color(0xFFFFFFFF)
    val SurfaceSubtle = Color(0xFFF1F5F9)
    val Border = Color(0xFFE2E8F0)
    val Slate900 = Color(0xFF0F172A)
    val Slate700 = Color(0xFF334155)
    val Slate500 = Color(0xFF64748B)
    val Slate400 = Color(0xFF94A3B8)

    val EmeraldBg = Color(0xFFECFDF5)
    val EmeraldText = Color(0xFF047857)
    val EmeraldBorder = Color(0xFFA7F3D0)

    val AmberBg = Color(0xFFFFFBEB)
    val AmberText = Color(0xFFB45309)
    val AmberBorder = Color(0xFFFDE68A)

    val RedBg = Color(0xFFFEF2F2)
    val RedText = Color(0xFFB91C1C)
    val RedBorder = Color(0xFFFECACA)
}

private val LightColorScheme = lightColorScheme(
    primary = GymColors.Slate900,
    onPrimary = Color.White,
    secondary = GymColors.Slate700,
    onSecondary = Color.White,
    background = GymColors.Background,
    onBackground = GymColors.Slate900,
    surface = GymColors.Surface,
    onSurface = GymColors.Slate900,
    surfaceVariant = GymColors.SurfaceSubtle,
    onSurfaceVariant = GymColors.Slate500,
    outline = GymColors.Border,
    error = GymColors.RedText,
    onError = Color.White
)

private val GymTypography = Typography(
    headlineMedium = TextStyle(
        fontSize = 22.sp,
        fontWeight = FontWeight.SemiBold,
        color = GymColors.Slate900
    ),
    titleLarge = TextStyle(
        fontSize = 18.sp,
        fontWeight = FontWeight.SemiBold,
        color = GymColors.Slate900
    ),
    titleMedium = TextStyle(
        fontSize = 15.sp,
        fontWeight = FontWeight.SemiBold,
        color = GymColors.Slate900
    ),
    bodyMedium = TextStyle(
        fontSize = 14.sp,
        fontWeight = FontWeight.Normal,
        color = GymColors.Slate700
    ),
    bodySmall = TextStyle(
        fontSize = 12.sp,
        fontWeight = FontWeight.Normal,
        color = GymColors.Slate500
    ),
    labelMedium = TextStyle(
        fontSize = 12.sp,
        fontWeight = FontWeight.Medium,
        color = GymColors.Slate700
    )
)

@Composable
fun GymOsTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LightColorScheme,
        typography = GymTypography,
        content = content
    )
}
