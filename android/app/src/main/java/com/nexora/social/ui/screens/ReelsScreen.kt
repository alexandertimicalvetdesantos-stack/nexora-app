package com.nexora.social.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nexora.social.data.NexoraPost
import com.nexora.social.data.NexoraRepository
import com.nexora.social.ui.theme.NexoraOrange

@Composable
fun ReelsScreen(
    uid: String,
    repo: NexoraRepository,
) {
    var reels by remember { mutableStateOf<List<NexoraPost>>(emptyList()) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var retryTick by remember { mutableStateOf(0) }

    LaunchedEffect(uid, retryTick) {
        repo.observePublicPosts { err ->
            errorMsg = err.localizedMessage ?: "Unable to load Reels."
        }.collect { items ->
            reels = items.filter { it.kind == "reel" }
            errorMsg = null
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Text("NEXORA Reels", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        }
        if (errorMsg != null) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(errorMsg!!, color = MaterialTheme.colorScheme.error)
                    OutlinedButton(onClick = { retryTick++ }) { Text("Retry") }
                }
            }
        }
        if (reels.isEmpty()) {
            item {
                Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                    Text("No vertical Reels published yet.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        } else {
            items(reels, key = { it.id }) { reel ->
                Surface(shape = RoundedCornerShape(20.dp), tonalElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("@${reel.authorUid.take(8)}", color = NexoraOrange, fontWeight = FontWeight.Bold)
                        Text(reel.caption.ifBlank { "Video Reel" })
                        Text("${reel.likesCount} likes · ${reel.commentsCount} comments", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }
    }
}
