package com.nexora.social.data

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout

class NexoraRepository(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance(),
) {
    fun observeAuthUser(): Flow<FirebaseUser?> = callbackFlow {
        val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
            trySend(firebaseAuth.currentUser)
        }
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }

    suspend fun signInEmail(email: String, password: String): FirebaseUser {
        val result = auth.signInWithEmailAndPassword(email.trim(), password).await()
        val user = result.user ?: error("Authentication succeeded without a user record.")
        ensureProfileExists(user)
        return user
    }

    suspend fun signUpEmail(
        email: String,
        password: String,
        displayName: String,
        username: String,
    ): FirebaseUser {
        val cleanUser = sanitizeUsername(username, email.substringBefore("@"))
        val available = checkUsernameAvailable(cleanUser)
        if (!available) error("@$cleanUser is already taken. Choose another username.")

        val result = auth.createUserWithEmailAndPassword(email.trim(), password).await()
        val user = result.user ?: error("Account created without a user record.")
        createInitialProfile(user, displayName.trim(), cleanUser)
        runCatching { user.sendEmailVerification().await() }
        return user
    }

    suspend fun sendPasswordReset(email: String) {
        auth.sendPasswordResetEmail(email.trim()).await()
    }

    fun signOut() {
        auth.signOut()
    }

    suspend fun checkUsernameAvailable(username: String): Boolean {
        val clean = username.lowercase().replace(Regex("[^a-z0-9_.]"), "").take(26)
        if (clean.length < 3) return false
        val reservation = db.collection("usernames").document(clean).get().await()
        return !reservation.exists()
    }

    suspend fun ensureProfileExists(user: FirebaseUser): NexoraProfile = withTimeout(8_000L) {
        val profileRef = db.collection("profiles").document(user.uid)
        val snap = profileRef.get().await()
        if (snap.exists()) {
            val existing = snap.toObject(NexoraProfile::class.java)
            if (existing != null && existing.uid.isNotBlank()) return@withTimeout existing
        }
        val fallbackName = user.displayName?.takeIf { it.isNotBlank() }
            ?: user.email?.substringBefore("@")
            ?: "NEXORA Member"
        val cleanUser = sanitizeUsername(
            user.email?.substringBefore("@") ?: user.uid,
            user.uid.take(6),
        )
        createInitialProfile(user, fallbackName, cleanUser)
    }

    private suspend fun createInitialProfile(
        user: FirebaseUser,
        displayName: String,
        username: String,
    ): NexoraProfile {
        val cleanName = displayName.trim().ifBlank { "NEXORA Member" }.take(80)
        val profileMap = hashMapOf(
            "uid" to user.uid,
            "username" to username,
            "displayName" to cleanName,
            "bio" to "",
            "location" to "",
            "website" to "",
            "photoURL" to (user.photoURL?.toString() ?: "").take(500),
            "coverURL" to "",
            "isPrivate" to false,
            "isVerified" to false,
            "theme" to "purple",
            "visibility" to "public",
            "friendsListPrivacy" to "public",
            "activityVisibility" to "friends",
            "friendsCount" to 0,
            "hideActivityStatus" to false,
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp(),
        )
        db.collection("profiles").document(user.uid).set(profileMap).await()
        runCatching {
            db.collection("usernames").document(username).set(
                hashMapOf("uid" to user.uid, "createdAt" to FieldValue.serverTimestamp())
            ).await()
        }
        runCatching {
            val userPrivateRef = db.collection("users").document(user.uid)
            if (!userPrivateRef.get().await().exists()) {
                userPrivateRef.set(
                    hashMapOf(
                        "uid" to user.uid,
                        "email" to (user.email ?: "").take(254),
                        "language" to "en",
                        "quietMode" to false,
                        "focusMode" to false,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp(),
                    )
                ).await()
            }
        }
        return NexoraProfile(uid = user.uid, username = username, displayName = cleanName)
    }

    suspend fun updateProfileFields(
        uid: String,
        displayName: String,
        bio: String,
        location: String,
        website: String,
        workplace: String,
        education: String,
    ) {
        val cleanName = displayName.trim().take(80)
        if (cleanName.isBlank()) error("Display name cannot be empty.")
        db.collection("profiles").document(uid).update(
            mapOf(
                "displayName" to cleanName,
                "bio" to bio.trim().take(300),
                "location" to location.trim().take(100),
                "website" to website.trim().take(200),
                "workplace" to workplace.trim().take(140),
                "education" to education.trim().take(140),
                "updatedAt" to FieldValue.serverTimestamp(),
            )
        ).await()
    }

    fun observeProfile(uid: String, onError: (Throwable) -> Unit): Flow<NexoraProfile?> = callbackFlow {
        val reg: ListenerRegistration = db.collection("profiles").document(uid)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    onError(error)
                    return@addSnapshotListener
                }
                trySend(snapshot?.toObject(NexoraProfile::class.java))
            }
        awaitClose { reg.remove() }
    }

    fun observePublicPosts(onError: (Throwable) -> Unit): Flow<List<NexoraPost>> = callbackFlow {
        val reg = db.collection("posts")
            .whereEqualTo("isDraft", false)
            .whereIn("privacy", listOf("public", "friends"))
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(40)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    onError(error)
                    return@addSnapshotListener
                }
                val list = snap?.documents?.mapNotNull { doc ->
                    doc.toObject(NexoraPost::class.java)?.copy(id = doc.id)
                }.orEmpty()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    suspend fun publishTextPost(uid: String, caption: String, location: String = "") {
        val clean = caption.trim().take(2200)
        if (clean.isBlank()) error("Write something before posting.")
        db.collection("posts").add(
            hashMapOf(
                "authorUid" to uid,
                "kind" to "text",
                "caption" to clean,
                "mediaUrls" to emptyList<String>(),
                "location" to location.trim().take(120),
                "hashtags" to emptyList<String>(),
                "mentions" to emptyList<String>(),
                "privacy" to "public",
                "isDraft" to false,
                "likesCount" to 0,
                "commentsCount" to 0,
                "repostsCount" to 0,
                "savesCount" to 0,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp(),
            )
        ).await()
    }

    fun observeConversations(uid: String, onError: (Throwable) -> Unit): Flow<List<NexoraConversation>> = callbackFlow {
        val reg = db.collection("conversations")
            .whereArrayContains("members", uid)
            .orderBy("updatedAt", Query.Direction.DESCENDING)
            .limit(40)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    onError(error)
                    return@addSnapshotListener
                }
                val list = snap?.documents?.mapNotNull { doc ->
                    doc.toObject(NexoraConversation::class.java)?.copy(id = doc.id)
                }.orEmpty()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    fun observeMessages(convId: String, onError: (Throwable) -> Unit): Flow<List<NexoraMessage>> = callbackFlow {
        val reg = db.collection("conversations").document(convId).collection("messages")
            .orderBy("createdAt", Query.Direction.ASCENDING)
            .limit(80)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    onError(error)
                    return@addSnapshotListener
                }
                val list = snap?.documents?.mapNotNull { doc ->
                    doc.toObject(NexoraMessage::class.java)?.copy(id = doc.id)
                }.orEmpty()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    suspend fun sendTextMessage(convId: String, senderUid: String, text: String) {
        val clean = text.trim().take(2000)
        if (clean.isBlank()) return
        val convRef = db.collection("conversations").document(convId)
        convRef.collection("messages").add(
            hashMapOf(
                "senderUid" to senderUid,
                "kind" to "text",
                "text" to clean,
                "status" to "sent",
                "isEdited" to false,
                "isDeleted" to false,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp(),
            )
        ).await()
        convRef.update(
            mapOf(
                "lastMessageText" to clean.take(300),
                "lastMessageSenderUid" to senderUid,
                "updatedAt" to FieldValue.serverTimestamp(),
            )
        ).await()
    }

    private fun sanitizeUsername(raw: String, fallbackSuffix: String): String {
        val cleaned = raw.lowercase().replace(Regex("[^a-z0-9_.]"), "").take(20)
        return if (cleaned.length >= 3) cleaned else "nexora_${fallbackSuffix.lowercase().take(8)}"
    }
}
