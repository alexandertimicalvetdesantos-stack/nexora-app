export type MainTab = 'home' | 'reels' | 'message' | 'explore' | 'profile';

export type SecondaryView =
  | null
  | 'universe'
  | 'global_explore'
  | 'explore'
  | 'notifications'
  | 'notification_settings'
  | 'chatgpt'
  | 'music'
  | 'communities'
  | 'events'
  | 'creator_studio'
  | 'entertainment'
  | 'settings'
  | 'admin'
  | 'view_profile';

export type NotificationCategoryId =
  | 'messages'
  | 'voice_calls'
  | 'video_calls'
  | 'friend_requests'
  | 'friend_accepted'
  | 'comments'
  | 'likes'
  | 'mentions'
  | 'story_replies'
  | 'general';

export type LockScreenPrivacyMode = 'full' | 'hide_content' | 'hidden';

export interface NotificationCategorySetting {
  enabled: boolean;
  sound: string;
  vibrate: boolean;
  silent: boolean;
}

export interface SmartNotificationPrefs {
  masterEnabled: boolean;
  vibrationEnabled: boolean;
  richPreviews: boolean;
  lockScreenPrivacy: LockScreenPrivacyMode;
  dndEnabled: boolean;
  dndStartHour: number;
  dndEndHour: number;
  soundVolume: number;
  quietMode: boolean;
  categories: Record<NotificationCategoryId, NotificationCategorySetting>;
}

export type FriendshipStatus = 'NONE' | 'REQUEST_SENT' | 'REQUEST_RECEIVED' | 'FRIENDS' | 'BLOCKED';

export interface MusicTrack {
  trackId: string;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  previewUrl?: string;
  genre?: string;
  durationMs?: number;
  region?: string;
  releaseDate?: string;
}

export interface StoryHighlight {
  id: string;
  title: string;
  coverUrl?: string;
  gradient?: string;
  storyIds: string[];
  createdAtMs: number;
}

export type ProfileLayoutStyle = 'classic' | 'creator_showcase' | 'compact_minimal' | 'bento_portfolio';

export type UserVaultKind =
  | 'task'
  | 'parallel_life'
  | 'academy_lesson'
  | 'dream'
  | 'story_draft'
  | 'story_settings'
  | 'ai_chat'
  | 'friendship_goal'
  | 'planner'
  | 'study_schedule'
  | 'profile_prefs'
  | 'security_device'
  | 'two_factor'
  | 'scheduled_post'
  | 'scheduled_message'
  | 'chat_folder'
  | 'saved_collection'
  | 'life_milestone'
  | 'feed_prefs'
  | 'account_backup';

export interface Profile {
  uid: string;
  username: string;
  displayName: string;
  bio?: string;
  education?: string;
  workplace?: string;
  hometown?: string;
  interests?: string[];
  socialLinks?: {
    github?: string;
    instagram?: string;
    x?: string;
    linkedin?: string;
    youtube?: string;
  };
  location?: string;
  website?: string;
  photoURL?: string;
  coverURL?: string;
  isPrivate: boolean;
  visibility?: 'public' | 'friends' | 'private';
  friendsListPrivacy?: 'public' | 'friends' | 'private';
  activityVisibility?: 'public' | 'friends' | 'private';
  messagePrivacy?: 'everyone' | 'friends';
  pinnedPostId?: string;
  featuredPostIds?: string[];
  highlights?: StoryHighlight[];
  profileFrame?: 'none' | 'aurora' | 'solar' | 'prism' | 'cosmos';
  layoutStyle?: ProfileLayoutStyle;
  profileTrack?: MusicTrack | null;
  isVerified: boolean;
  theme: 'purple' | 'orange' | 'pink' | 'slate' | 'aurora' | 'midnight';
  friendsCount: number;
  hideActivityStatus: boolean;
  lastSeenAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivate {
  uid: string;
  email: string;
  language?: string;
  quietMode?: boolean;
  focusMode?: boolean;
  reducedMotion?: boolean;
  highContrast?: boolean;
  screenReaderHints?: boolean;
  fontSize?: 'sm' | 'md' | 'lg';
  friendRequestPermission?: 'everyone' | 'friends_of_friends';
  messagePrivacy?: 'everyone' | 'friends';
  notificationSound?: boolean;
  notificationTone?: 'chime' | 'pulse' | 'soft' | 'arcade';
  defaultChatTheme?: string;
  defaultAccentColor?: string;
  ringtoneVoice?: string;
  ringtoneVideo?: string;
  outgoingTone?: string;
  callRingtoneEnabled?: boolean;
  outgoingToneEnabled?: boolean;
  soundVolume?: number;
  customRingtoneUrl?: string;
  pushVibration?: boolean;
  pushShowPreviews?: boolean;
  lockScreenPrivacy?: LockScreenPrivacyMode;
  dndEnabled?: boolean;
  dndStartHour?: number;
  dndEndHour?: number;
  notifCategoryPrefsJson?: string;
  hiddenPostIds?: string[];
  fcmTokens?: string[];
  webPushEnabled?: boolean;
  twoFactorEnabled?: boolean;
  lastBackupAtMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FriendRequestDoc {
  id: string;
  fromUid: string;
  toUid: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FriendshipDoc {
  id: string;
  uid1: string;
  uid2: string;
  members: string[];
  createdAt?: unknown;
}

export interface BlockDoc {
  id: string;
  blockerUid: string;
  blockedUid: string;
  kind: 'block' | 'restrict';
  createdAt?: unknown;
}

export interface NoteDoc {
  id: string;
  authorUid: string;
  text: string;
  privacy: 'public' | 'friends';
  musicTrack?: MusicTrack | null;
  reactionsCount: number;
  repliesCount: number;
  expiresAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NoteReplyDoc {
  id: string;
  authorUid: string;
  text: string;
  createdAt?: unknown;
}

export interface PostDoc {
  id: string;
  authorUid: string;
  kind: 'text' | 'photo' | 'video' | 'reel';
  caption: string;
  mediaUrls: string[];
  coverUrl?: string;
  filter?: string;
  location?: string;
  hashtags?: string[];
  mentions?: string[];
  musicTrack?: MusicTrack | null;
  privacy: 'public' | 'friends' | 'private';
  isDraft: boolean;
  repostOfId?: string;
  communityId?: string;
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  savesCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommentDoc {
  id: string;
  authorUid: string;
  text: string;
  parentCommentId?: string;
  createdAt?: unknown;
}

export interface BookmarkDoc {
  id: string;
  uid: string;
  postId: string;
  collectionName: string;
  createdAt?: unknown;
}

export interface StoryDoc {
  id: string;
  authorUid: string;
  kind: 'text' | 'photo' | 'video';
  text?: string;
  bgStyle?: string;
  mediaUrl?: string;
  musicTrack?: MusicTrack | null;
  stickerType?: string;
  stickerText?: string;
  location?: string;
  privacy: 'public' | 'friends' | 'close_friends' | 'custom';
  isHighlight: boolean;
  highlightTitle?: string;
  viewersCount: number;
  reactionsCount: number;
  repliesCount?: number;
  sharesCount?: number;
  isDraft?: boolean;
  isArchived?: boolean;
  isGlobal?: boolean;
  allowReshare?: boolean;
  allowRemix?: boolean;
  allowedUids?: string[];
  hiddenFromUids?: string[];
  collaboratorUids?: string[];
  studioMetaJson?: string;
  expiresAtMs: number;
  createdAt?: unknown;
}

export interface StoryReplyDoc {
  id: string;
  authorUid: string;
  text: string;
  createdAt?: unknown;
}

export interface StoryReactionDoc {
  id: string;
  uid: string;
  emoji: string;
  createdAt?: unknown;
}

export interface StoryStickerResponseDoc {
  id: string;
  uid: string;
  stickerId: string;
  stickerKind: string;
  value: string;
  createdAt?: unknown;
}

export interface ConversationDoc {
  id: string;
  isGroup: boolean;
  title?: string;
  photoURL?: string;
  members: string[];
  admins?: string[];
  createdBy: string;
  lastMessageText?: string;
  lastMessageSenderUid?: string;
  theme?: string;
  accentColor?: string;
  wallpaper?: string;
  disappearingSeconds?: number;
  pinnedMessageId?: string;
  pinnedMessageText?: string;
  pinnedByUid?: string;
  mutedByUids?: string[];
  archivedByUids?: string[];
  hiddenForUids?: string[];
  unreadByUid?: Record<string, number>;
  lastReadMsByUid?: Record<string, number>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LocationPayload {
  lat: number;
  lng: number;
  label?: string;
  address?: string;
  isLive?: boolean;
  expiresAtMs?: number;
}

export interface MessageDoc {
  id: string;
  senderUid: string;
  text: string;
  kind: 'text' | 'image' | 'video' | 'voice' | 'file' | 'post_share' | 'location';
  mediaUrl?: string;
  fileName?: string;
  durationSeconds?: number;
  locationData?: LocationPayload;
  replyToId?: string;
  replyToText?: string;
  isForwarded?: boolean;
  forwardedFromName?: string;
  status: 'sent' | 'delivered' | 'read';
  deliveredToUids?: string[];
  readByUids?: string[];
  deliveredAtMs?: number;
  readAtMs?: number;
  isEdited: boolean;
  isDeleted: boolean;
  deletedForUids?: string[];
  reaction?: string;
  reactions?: Record<string, string>;
  createdAt?: unknown;
  updatedAt?: unknown;
  _localState?: 'sending' | 'failed';
  _errorText?: string;
}

export interface CallLogDoc {
  id: string;
  callerUid: string;
  calleeUid: string;
  participants: string[];
  mode: 'audio' | 'video';
  status: 'calling' | 'ringing' | 'connected' | 'ended' | 'missed' | 'declined' | 'rejected';
  durationSeconds: number;
  ringingAtMs?: number;
  expiresAtMs?: number;
  answeredAtMs?: number;
  endedAtMs?: number;
  callerName?: string;
  callerPhoto?: string;
  hiddenForUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationDoc {
  id: string;
  recipientUid: string;
  actorUid: string;
  actorName?: string;
  actorPhoto?: string;
  kind: string;
  category?: NotificationCategoryId;
  title: string;
  body?: string;
  targetId?: string;
  dedupeKey?: string;
  actionUrl?: string;
  isRead: boolean;
  createdAt?: unknown;
}

export interface CommunityDoc {
  id: string;
  name: string;
  description: string;
  category: string;
  privacy: 'public' | 'private';
  photoURL?: string;
  rules?: string;
  creatorUid: string;
  membersCount: number;
  createdAt?: unknown;
}

export interface CommunityMemberDoc {
  id: string;
  uid: string;
  role: 'owner' | 'admin' | 'member';
  joinedAt?: unknown;
}

export interface CommunityJoinRequestDoc {
  id: string;
  uid: string;
  displayName?: string;
  message?: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EventDoc {
  id: string;
  title: string;
  description?: string;
  location?: string;
  startsAt: string;
  privacy: 'public' | 'friends';
  isLive: boolean;
  hostUid: string;
  attendeesCount: number;
  createdAt?: unknown;
}

export type ReportCategory =
  | 'spam'
  | 'harassment'
  | 'hate_speech'
  | 'violence'
  | 'scam'
  | 'misinformation'
  | 'other';

export interface ReportDoc {
  id: string;
  reporterUid: string;
  targetType: 'post' | 'user' | 'comment' | 'reel' | 'community';
  targetId: string;
  category?: ReportCategory;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MusicFavoriteDoc {
  id: string;
  uid: string;
  trackId: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  previewUrl?: string;
  region?: string;
  kind: 'favorite' | 'recent';
  updatedAt?: unknown;
}

export const ADMIN_EMAIL = 'alexandertimicalvetdesantos@gmail.com';
export const FOUNDER_INFO = {
  question: 'Who is the founder of NEXORA?',
  name: 'Santosh Timilsena',
  born: 'Achham, Nepal',
  from: 'Achham',
  country: 'Nepal',
  interests: 'AI App Developer, Web Developer',
  position: 'Founder of NEXORA',
};
export const APP_ICON_URL = '/nexora-logo.jpg';
export const SPLASH_BG_URL = '/nexora-splash.jpg';
