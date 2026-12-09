package com.nexora.social

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChatBubble
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.nexora.social.data.NexoraRepository
import com.nexora.social.ui.screens.AuthScreen
import com.nexora.social.ui.screens.HomeFeedScreen
import com.nexora.social.ui.screens.MessagesScreen
import com.nexora.social.ui.screens.ProfileScreen
import com.nexora.social.ui.screens.ReelsScreen
import com.nexora.social.ui.theme.NexoraPurple
import com.nexora.social.ui.theme.NexoraTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        val repo = NexoraRepository()
        setContent {
            NexoraTheme {
                NexoraRoot(repo)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NexoraRoot(repo: NexoraRepository) {
    val authUser by repo.observeAuthUser().collectAsState(initial = null)
    var tab by remember { mutableIntStateOf(0) }

    val user = authUser
    if (user == null) {
        AuthScreen(repo = repo, onAuthenticated = { tab = 0 })
        return
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        "NEXORA",
                        fontWeight = FontWeight.ExtraBold,
                        color = NexoraPurple,
                    )
                },
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = tab == 0,
                    onClick = { tab = 0 },
                    icon = { Icon(Icons.Default.Home, contentDescription = "Home") },
                    label = { Text("Home") },
                )
                NavigationBarItem(
                    selected = tab == 1,
                    onClick = { tab = 1 },
                    icon = { Icon(Icons.Default.Movie, contentDescription = "Reels") },
                    label = { Text("Reels") },
                )
                NavigationBarItem(
                    selected = tab == 2,
                    onClick = { tab = 2 },
                    icon = { Icon(Icons.Default.ChatBubble, contentDescription = "Messages") },
                    label = { Text("Chats") },
                )
                NavigationBarItem(
                    selected = tab == 3,
                    onClick = { tab = 3 },
                    icon = { Icon(Icons.Default.Person, contentDescription = "Profile") },
                    label = { Text("Profile") },
                )
            }
        },
    ) { innerPadding ->
        Box(modifier = Modifier.padding(innerPadding)) {
            when (tab) {
                0 -> HomeFeedScreen(uid = user.uid, repo = repo)
                1 -> ReelsScreen(uid = user.uid, repo = repo)
                2 -> MessagesScreen(uid = user.uid, repo = repo)
                else -> ProfileScreen(user = user, repo = repo)
            }
        }
    }
}
