export type MainTab = 'home' | 'reels' | 'message' | 'explore' | 'profile';

export type SecondaryView =
  | null
  | 'universe'
  | 'global_explore'
  | 'explore'
  | 'notifications'
  | 'chatgpt'
  | 'music'
  | 'communities'
  | 'events'
  | 'creator_studio'
  | 'entertainment'
  | 'settings'
  | 'admin'
  | 'view_profile';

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
  hiddenPostIds?: string[];
  fcmTokens?: string[];
  webPushEnabled?: boolean;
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
  wallpaper?: string;
  disappearingSeconds?: number;
  pinnedMessageId?: string;
  pinnedMessageText?: string;
  pinnedByUid?: string;
  mutedByUids?: string[];
  archivedByUids?: string[];
  unreadByUid?: Record<string, number>;
  lastReadMsByUid?: Record<string, number>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MessageDoc {
  id: string;
  senderUid: string;
  text: string;
  kind: 'text' | 'image' | 'video' | 'voice' | 'file' | 'post_share';
  mediaUrl?: string;
  fileName?: string;
  durationSeconds?: number;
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
  status: 'ringing' | 'connected' | 'ended' | 'missed' | 'declined';
  durationSeconds: number;
  hiddenForUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationDoc {
  id: string;
  recipientUid: string;
  actorUid: string;
  kind: string;
  title: string;
  body?: string;
  targetId?: string;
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

export interface ReportDoc {
  id: string;
  reporterUid: string;
  targetType: 'post' | 'user' | 'comment' | 'reel' | 'community';
  targetId: string;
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
