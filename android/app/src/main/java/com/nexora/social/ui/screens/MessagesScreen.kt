package com.nexora.social.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nexora.social.data.NexoraConversation
import com.nexora.social.data.NexoraMessage
import com.nexora.social.data.NexoraRepository
import com.nexora.social.ui.theme.NexoraPurple
import kotlinx.coroutines.launch

@Composable
fun MessagesScreen(
    uid: String,
    repo: NexoraRepository,
) {
    val scope = rememberCoroutineScope()
    var conversations by remember { mutableStateOf<List<NexoraConversation>>(emptyList()) }
    var selectedConv by remember { mutableStateOf<NexoraConversation?>(null) }
    var messages by remember { mutableStateOf<List<NexoraMessage>>(emptyList()) }
    var draft by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(uid) {
        repo.observeConversations(uid) { err ->
            errorMsg = err.localizedMessage
        }.collect { list ->
            conversations = list
            errorMsg = null
        }
    }

    LaunchedEffect(selectedConv?.id) {
        val convId = selectedConv?.id ?: return@LaunchedEffect
        repo.observeMessages(convId) { err ->
            errorMsg = err.localizedMessage
        }.collect { msgs ->
            messages = msgs
        }
    }

    if (selectedConv != null) {
        Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                TextButton(onClick = { selectedConv = null }) { Text("Back") }
                Text(
                    selectedConv!!.title.ifBlank { "Direct Chat" },
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
            }
            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(messages, key = { it.id }) { m ->
                    val mine = m.senderUid == uid
                    Box(
                        modifier = Modifier.fillMaxWidth(),
                        contentAlignment = if (mine) Alignment.CenterEnd else Alignment.CenterStart,
                    ) {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = if (mine) NexoraPurple else MaterialTheme.colorScheme.surfaceVariant,
                        ) {
                            Text(
                                text = if (m.isDeleted) "Message deleted" else m.text,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                color = if (mine) androidx.compose.ui.graphics.Color.White else MaterialTheme.colorScheme.onSurface,
                            )
                        }
                    }
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                OutlinedTextField(
                    value = draft,
                    onValueChange = { draft = it },
                    placeholder = { Text("Message…") },
                    modifier = Modifier.weight(1f),
                    singleLine = true,
                )
                Button(
                    onClick = {
                        val convId = selectedConv?.id ?: return@Button
                        val text = draft
                        scope.launch {
                            runCatching { repo.sendTextMessage(convId, uid, text) }
                                .onSuccess { draft = "" }
                                .onFailure { errorMsg = it.localizedMessage }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NexoraPurple),
                ) {
                    Text("Send")
                }
            }
        }
    } else {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item {
                Text("Messages", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            }
            if (errorMsg != null) {
                item { Text(errorMsg!!, color = MaterialTheme.colorScheme.error) }
            }
            if (conversations.isEmpty()) {
                item {
                    Text("No active conversations yet.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            } else {
                items(conversations, key = { it.id }) { c ->
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        tonalElevation = 1.dp,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { selectedConv = c },
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Text(c.title.ifBlank { "Friend Chat" }, fontWeight = FontWeight.SemiBold)
                            Text(
                                c.lastMessageText.ifBlank { "Start chatting" },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        }
    }
}
