package com.nexora.social.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.nexora.social.data.NexoraPost
import com.nexora.social.data.NexoraRepository
import com.nexora.social.ui.theme.NexoraPink
import com.nexora.social.ui.theme.NexoraPurple
import kotlinx.coroutines.launch

@Composable
fun HomeFeedScreen(
    uid: String,
    repo: NexoraRepository,
) {
    val scope = rememberCoroutineScope()
    var posts by remember { mutableStateOf<List<NexoraPost>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var retryTick by remember { mutableStateOf(0) }
    var composerText by remember { mutableStateOf("") }
    var posting by remember { mutableStateOf(false) }

    LaunchedEffect(uid, retryTick) {
        loading = true
        errorMsg = null
        repo.observePublicPosts { err ->
            errorMsg = err.localizedMessage ?: "Failed to load feed."
            loading = false
        }.collect { items ->
            posts = items
            loading = false
            errorMsg = null
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Surface(shape = RoundedCornerShape(20.dp), tonalElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Create Post", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    OutlinedTextField(
                        value = composerText,
                        onValueChange = { composerText = it },
                        placeholder = { Text("Share something with friends on NEXORA…") },
                        modifier = Modifier.fillMaxWidth(),
                        maxLines = 4,
                    )
                    Button(
                        onClick = {
                            scope.launch {
                                posting = true
                                runCatching { repo.publishTextPost(uid, composerText) }
                                    .onSuccess { composerText = "" }
                                    .onFailure { errorMsg = it.localizedMessage }
                                posting = false
                            }
                        },
                        enabled = !posting && composerText.isNotBlank(),
                        colors = ButtonDefaults.buttonColors(containerColor = NexoraPurple),
                        modifier = Modifier.align(Alignment.End),
                    ) {
                        Text(if (posting) "Publishing…" else "Post")
                    }
                }
            }
        }

        if (errorMsg != null) {
            item {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.errorContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(errorMsg!!, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
                        OutlinedButton(onClick = { retryTick++ }) {
                            Text("Retry")
                        }
                    }
                }
            }
        }

        if (loading && posts.isEmpty()) {
            item {
                Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = NexoraPurple)
                }
            }
        } else if (posts.isEmpty()) {
            item {
                Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                    Text("No posts yet. Publish the first update above!", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        } else {
            items(posts, key = { it.id }) { post ->
                Surface(shape = RoundedCornerShape(20.dp), tonalElevation = 1.dp, modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "@${post.authorUid.take(8)} · ${post.privacy}",
                            style = MaterialTheme.typography.labelMedium,
                            color = NexoraPurple,
                            fontWeight = FontWeight.SemiBold,
                        )
                        if (post.caption.isNotBlank()) {
                            Text(post.caption, style = MaterialTheme.typography.bodyMedium)
                        }
                        if (post.mediaUrls.isNotEmpty() && post.kind == "photo") {
                            Spacer(Modifier.height(4.dp))
                            AsyncImage(
                                model = post.mediaUrls.first(),
                                contentDescription = "Post media",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(220.dp)
                                    .clip(RoundedCornerShape(14.dp)),
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                            Text("${post.likesCount} Likes", style = MaterialTheme.typography.labelSmall, color = NexoraPink)
                            Text("${post.commentsCount} Comments", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
    }
}
