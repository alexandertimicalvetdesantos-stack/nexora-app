package com.nexora.social.data

import com.google.firebase.Timestamp

data class NexoraProfile(
    val uid: String = "",
    val username: String = "",
    val displayName: String = "",
    val bio: String = "",
    val education: String = "",
    val workplace: String = "",
    val hometown: String = "",
    val location: String = "",
    val website: String = "",
    val interests: List<String> = emptyList(),
    val photoURL: String = "",
    val coverURL: String = "",
    val isPrivate: Boolean = false,
    val isVerified: Boolean = false,
    val theme: String = "purple",
    val visibility: String = "public",
    val friendsListPrivacy: String = "public",
    val activityVisibility: String = "friends",
    val friendsCount: Int = 0,
    val hideActivityStatus: Boolean = false,
    val createdAt: Timestamp? = null,
    val updatedAt: Timestamp? = null,
)

data class NexoraPost(
    val id: String = "",
    val authorUid: String = "",
    val kind: String = "text",
    val caption: String = "",
    val mediaUrls: List<String> = emptyList(),
    val location: String = "",
    val privacy: String = "public",
    val isDraft: Boolean = false,
    val likesCount: Int = 0,
    val commentsCount: Int = 0,
    val repostsCount: Int = 0,
    val savesCount: Int = 0,
    val createdAt: Timestamp? = null,
)

data class NexoraFriendRequest(
    val id: String = "",
    val fromUid: String = "",
    val toUid: String = "",
    val status: String = "pending",
)

data class NexoraConversation(
    val id: String = "",
    val isGroup: Boolean = false,
    val title: String = "",
    val members: List<String> = emptyList(),
    val lastMessageText: String = "",
    val lastMessageSenderUid: String = "",
    val updatedAt: Timestamp? = null,
)

data class NexoraMessage(
    val id: String = "",
    val senderUid: String = "",
    val kind: String = "text",
    val text: String = "",
    val status: String = "sent",
    val isDeleted: Boolean = false,
    val createdAt: Timestamp? = null,
)
