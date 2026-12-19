package com.gymos.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.gymos.app.navigation.GymOsRoot
import com.gymos.app.ui.theme.GymOsTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            GymOsTheme {
                GymOsRoot()
            }
        }
    }
}
