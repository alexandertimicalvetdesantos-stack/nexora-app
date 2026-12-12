package com.nexora.social

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import com.google.firebase.FirebaseApp
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.PersistentCacheSettings

class NexoraApp : Application() {
    override fun onCreate() {
        super.onCreate()
        if (FirebaseApp.getApps(this).isEmpty()) {
            FirebaseApp.initializeApp(this)
        }
        runCatching {
            val settings = FirebaseFirestoreSettings.Builder()
                .setLocalCacheSettings(
                    PersistentCacheSettings.newBuilder()
                        .setSizeBytes(FirebaseFirestoreSettings.CACHE_SIZE_UNLIMITED)
                        .build()
                )
                .build()
            FirebaseFirestore.getInstance().firestoreSettings = settings
        }
        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(NotificationManager::class.java) ?: return

        val specs = listOf(
            Triple("nexora_messages", "New Messages", NotificationManager.IMPORTANCE_HIGH),
            Triple("nexora_voice_calls", "Incoming Voice Calls", NotificationManager.IMPORTANCE_HIGH),
            Triple("nexora_video_calls", "Incoming Video Calls", NotificationManager.IMPORTANCE_HIGH),
            Triple("nexora_friend_requests", "Friend Requests", NotificationManager.IMPORTANCE_HIGH),
            Triple("nexora_friend_accepted", "Accepted Friend Requests", NotificationManager.IMPORTANCE_DEFAULT),
            Triple("nexora_comments", "Comments", NotificationManager.IMPORTANCE_DEFAULT),
            Triple("nexora_likes", "Likes & Reactions", NotificationManager.IMPORTANCE_LOW),
            Triple("nexora_mentions", "Mentions", NotificationManager.IMPORTANCE_HIGH),
            Triple("nexora_story_replies", "Story Replies", NotificationManager.IMPORTANCE_DEFAULT),
            Triple("nexora_general", "Other Important Notifications", NotificationManager.IMPORTANCE_DEFAULT)
        )

        val channels = specs.map { (id, name, importance) ->
            NotificationChannel(id, name, importance).apply {
                enableVibration(importance >= NotificationManager.IMPORTANCE_DEFAULT)
                setShowBadge(true)
            }
        }
        manager.createNotificationChannels(channels)
    }
}
