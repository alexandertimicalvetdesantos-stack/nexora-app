package com.nexora.social.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color

val NexoraPurple = Color(0xFF7C3AED)
val NexoraPink = Color(0xFFEC4899)
val NexoraOrange = Color(0xFFF97316)
val NexoraWhite = Color(0xFFFFFFFF)
val NexoraDarkBg = Color(0xFF0B0D14)
val NexoraDarkSurface = Color(0xFF131622)
val NexoraLightBg = Color(0xFFF8FAFC)

val NexoraBrandBrush = Brush.linearGradient(
    colors = listOf(NexoraPurple, NexoraPink, NexoraOrange)
)

private val DarkColors = darkColorScheme(
    primary = NexoraPurple,
    secondary = NexoraPink,
    tertiary = NexoraOrange,
    background = NexoraDarkBg,
    surface = NexoraDarkSurface,
    onPrimary = NexoraWhite,
    onSecondary = NexoraWhite,
    onBackground = NexoraWhite,
    onSurface = NexoraWhite,
)

private val LightColors = lightColorScheme(
    primary = NexoraPurple,
    secondary = NexoraPink,
    tertiary = NexoraOrange,
    background = NexoraLightBg,
    surface = NexoraWhite,
    onPrimary = NexoraWhite,
    onSecondary = NexoraWhite,
    onBackground = Color(0xFF09090B),
    onSurface = Color(0xFF09090B),
)

@Composable
fun NexoraTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content,
    )
}
