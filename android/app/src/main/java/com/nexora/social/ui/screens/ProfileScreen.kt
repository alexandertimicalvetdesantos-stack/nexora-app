package com.nexora.social.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.google.firebase.auth.FirebaseUser
import com.nexora.social.data.NexoraProfile
import com.nexora.social.data.NexoraRepository
import com.nexora.social.ui.theme.NexoraBrandBrush
import com.nexora.social.ui.theme.NexoraPurple
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun ProfileScreen(
    user: FirebaseUser,
    repo: NexoraRepository,
) {
    val scope = rememberCoroutineScope()
    var profile by remember { mutableStateOf<NexoraProfile?>(null) }
    var loading by remember { mutableStateOf(true) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var retryTick by remember { mutableStateOf(0) }

    var editing by remember { mutableStateOf(false) }
    var editName by remember { mutableStateOf("") }
    var editBio by remember { mutableStateOf("") }
    var editLocation by remember { mutableStateOf("") }
    var editWebsite by remember { mutableStateOf("") }
    var editWorkplace by remember { mutableStateOf("") }
    var editEducation by remember { mutableStateOf("") }
    var saving by remember { mutableStateOf(false) }

    // Never allow infinite loading: 6s timeout safety net + automatic profile provisioning
    LaunchedEffect(user.uid, retryTick) {
        loading = true
        errorMsg = null
        launch {
            delay(6_000L)
            if (loading && profile == null && errorMsg == null) {
                errorMsg = "Profile sync timed out. Check internet connectivity or Firestore rules."
                loading = false
            }
        }
        runCatching { repo.ensureProfileExists(user) }
            .onFailure { err ->
                errorMsg = err.localizedMessage ?: "Could not sync cloud profile."
                loading = false
            }
        repo.observeProfile(user.uid) { err ->
            errorMsg = err.localizedMessage ?: "Firestore profile listener failed."
            loading = false
        }.collect { snap ->
            if (snap != null) {
                profile = snap
                loading = false
                errorMsg = null
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (loading && profile == null) {
            Box(modifier = Modifier.fillMaxWidth().padding(48.dp), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    CircularProgressIndicator(color = NexoraPurple)
                    Text("Syncing NEXORA profile…", style = MaterialTheme.typography.bodySmall)
                }
            }
        } else if (profile == null) {
            Surface(shape = RoundedCornerShape(20.dp), color = MaterialTheme.colorScheme.errorContainer) {
                Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Cloud profile not synced yet", fontWeight = FontWeight.Bold)
                    Text(
                        errorMsg ?: "Tap Retry to initialize your Firestore profile.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { retryTick++ }) { Text("Retry") }
                        OutlinedButton(onClick = { repo.signOut() }) { Text("Logout") }
                    }
                }
            }
        } else {
            val p = profile!!
            Surface(shape = RoundedCornerShape(24.dp), tonalElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
                Column {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(130.dp)
                            .background(NexoraBrandBrush),
                    ) {
                        if (p.coverURL.isNotBlank()) {
                            AsyncImage(
                                model = p.coverURL,
                                contentDescription = "Cover photo",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize(),
                            )
                        }
                    }

                    Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(64.dp)
                                    .clip(CircleShape)
                                    .background(NexoraPurple),
                                contentAlignment = Alignment.Center,
                            ) {
                                if (p.photoURL.isNotBlank()) {
                                    AsyncImage(
                                        model = p.photoURL,
                                        contentDescription = p.displayName,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier.fillMaxSize(),
                                    )
                                } else {
                                    Text(
                                        p.displayName.take(1).uppercase(),
                                        color = Color.White,
                                        fontWeight = FontWeight.Bold,
                                        style = MaterialTheme.typography.titleLarge,
                                    )
                                }
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(p.displayName, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                                Text("@${p.username}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text("${p.friendsCount} Friends", style = MaterialTheme.typography.labelMedium, color = NexoraPurple, fontWeight = FontWeight.SemiBold)
                            }
                        }

                        if (p.bio.isNotBlank()) Text(p.bio)
                        if (p.workplace.isNotBlank()) Text("Works at ${p.workplace}", style = MaterialTheme.typography.bodySmall)
                        if (p.education.isNotBlank()) Text("Studied at ${p.education}", style = MaterialTheme.typography.bodySmall)
                        if (p.location.isNotBlank()) Text("Location: ${p.location}", style = MaterialTheme.typography.bodySmall)

                        if (errorMsg != null) {
                            Text(errorMsg!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                        }

                        Spacer(Modifier.height(4.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = {
                                    editName = p.displayName
                                    editBio = p.bio
                                    editLocation = p.location
                                    editWebsite = p.website
                                    editWorkplace = p.workplace
                                    editEducation = p.education
                                    editing = !editing
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = NexoraPurple),
                            ) {
                                Text(if (editing) "Cancel" else "Edit Profile")
                            }
                            OutlinedButton(onClick = { repo.signOut() }) {
                                Text("Logout")
                            }
                        }
                    }
                }
            }

            if (editing) {
                Surface(shape = RoundedCornerShape(20.dp), tonalElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Edit Profile", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        OutlinedTextField(value = editName, onValueChange = { editName = it }, label = { Text("Display Name") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = editBio, onValueChange = { editBio = it }, label = { Text("Bio") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = editWorkplace, onValueChange = { editWorkplace = it }, label = { Text("Workplace") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = editEducation, onValueChange = { editEducation = it }, label = { Text("Education") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = editLocation, onValueChange = { editLocation = it }, label = { Text("Location") }, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(value = editWebsite, onValueChange = { editWebsite = it }, label = { Text("Website") }, modifier = Modifier.fillMaxWidth())
                        Button(
                            onClick = {
                                scope.launch {
                                    saving = true
                                    errorMsg = null
                                    runCatching {
                                        repo.updateProfileFields(
                                            uid = user.uid,
                                            displayName = editName,
                                            bio = editBio,
                                            location = editLocation,
                                            website = editWebsite,
                                            workplace = editWorkplace,
                                            education = editEducation,
                                        )
                                    }.onSuccess {
                                        editing = false
                                    }.onFailure { err ->
                                        errorMsg = err.localizedMessage ?: "Failed to save profile."
                                    }
                                    saving = false
                                }
                            },
                            enabled = !saving,
                            colors = ButtonDefaults.buttonColors(containerColor = NexoraPurple),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(if (saving) "Saving…" else "Save Changes")
                        }
                    }
                }
            }
        }
    }
}
