import {
  APP_ICON_URL,
  type LockScreenPrivacyMode,
  type NotificationCategoryId,
  type NotificationCategorySetting,
  type SmartNotificationPrefs,
  type UserPrivate,
} from '../types';

export interface NotificationCategoryMeta {
  id: NotificationCategoryId;
  label: string;
  description: string;
  channelId: string;
  importance: 'Urgent' | 'High' | 'Default' | 'Low';
  defaultSound: string;
  vibrationPattern: number[];
}

export const NOTIFICATION_CATEGORIES: NotificationCategoryMeta[] = [
  {
    id: 'messages',
    label: 'New Messages',
    description: '1:1 private messages, group chats, voice notes, and attachments',
    channelId: 'nexora_messages',
    importance: 'High',
    defaultSound: 'chime',
    vibrationPattern: [90, 45, 90],
  },
  {
    id: 'voice_calls',
    label: 'Incoming Voice Calls',
    description: 'Real-time voice call invitations and missed call alerts',
    channelId: 'nexora_voice_calls',
    importance: 'Urgent',
    defaultSound: 'aurora',
    vibrationPattern: [240, 120, 240, 120, 240],
  },
  {
    id: 'video_calls',
    label: 'Incoming Video Calls',
    description: 'Real-time video call invitations and missed video alerts',
    channelId: 'nexora_video_calls',
    importance: 'Urgent',
    defaultSound: 'cinema',
    vibrationPattern: [260, 100, 260, 100, 260],
  },
  {
    id: 'friend_requests',
    label: 'Friend Requests',
    description: 'When someone sends you a new friend request',
    channelId: 'nexora_friend_requests',
    importance: 'High',
    defaultSound: 'friend_bell',
    vibrationPattern: [110, 60, 110],
  },
  {
    id: 'friend_accepted',
    label: 'Accepted Friend Requests',
    description: 'When someone accepts your friend request',
    channelId: 'nexora_friend_accepted',
    importance: 'Default',
    defaultSound: 'pulse',
    vibrationPattern: [90, 40, 130],
  },
  {
    id: 'comments',
    label: 'Comments',
    description: 'New comments and replies on your posts or reels',
    channelId: 'nexora_comments',
    importance: 'Default',
    defaultSound: 'comment_tap',
    vibrationPattern: [70],
  },
  {
    id: 'likes',
    label: 'Likes & Reactions',
    description: 'Likes and reactions on your posts, reels, and notes',
    channelId: 'nexora_likes',
    importance: 'Low',
    defaultSound: 'heart_pop',
    vibrationPattern: [45],
  },
  {
    id: 'mentions',
    label: 'Mentions',
    description: 'When someone tags or @mentions you in a post or comment',
    channelId: 'nexora_mentions',
    importance: 'High',
    defaultSound: 'mention_ping',
    vibrationPattern: [100, 50, 100],
  },
  {
    id: 'story_replies',
    label: 'Story Replies',
    description: 'Replies and reactions to your 24-hour Stories',
    channelId: 'nexora_story_replies',
    importance: 'Default',
    defaultSound: 'story_spark',
    vibrationPattern: [80, 40, 80],
  },
  {
    id: 'general',
    label: 'Other Important Notifications',
    description: 'Communities, events, security notices, and account alerts',
    channelId: 'nexora_general',
    importance: 'Default',
    defaultSound: 'system_chime',
    vibrationPattern: [80],
  },
];

export const DEFAULT_CATEGORY_PREFS: Record<NotificationCategoryId, NotificationCategorySetting> =
  NOTIFICATION_CATEGORIES.reduce(
    (acc, cat) => {
      acc[cat.id] = {
        enabled: true,
        sound: cat.defaultSound,
        vibrate: true,
        silent: false,
      };
      return acc;
    },
    {} as Record<NotificationCategoryId, NotificationCategorySetting>
  );

export const DEFAULT_SMART_NOTIFICATION_PREFS: SmartNotificationPrefs = {
  masterEnabled: true,
  vibrationEnabled: true,
  richPreviews: true,
  lockScreenPrivacy: 'full',
  dndEnabled: false,
  dndStartHour: 22,
  dndEndHour: 7,
  soundVolume: 0.85,
  quietMode: false,
  categories: DEFAULT_CATEGORY_PREFS,
};

export function getCategoryMeta(id: NotificationCategoryId): NotificationCategoryMeta {
  return NOTIFICATION_CATEGORIES.find((c) => c.id === id) || NOTIFICATION_CATEGORIES[9];
}

export function mapKindToCategory(
  kind?: string,
  explicitCategory?: NotificationCategoryId
): NotificationCategoryId {
  if (explicitCategory && explicitCategory in DEFAULT_CATEGORY_PREFS) {
    return explicitCategory;
  }
  const k = (kind || '').toLowerCase().trim();
  if (k === 'message' || k === 'chat' || k === 'dm') return 'messages';
  if (k === 'voice_call' || k === 'incoming_voice' || k === 'missed_voice_call') return 'voice_calls';
  if (k === 'video_call' || k === 'incoming_video' || k === 'missed_video_call') return 'video_calls';
  if (k === 'missed_call' || k === 'call') return 'voice_calls';
  if (k === 'friend_request') return 'friend_requests';
  if (k === 'friend_accepted' || k === 'friend_accept') return 'friend_accepted';
  if (k === 'comment' || k === 'reply') return 'comments';
  if (k === 'like' || k === 'reaction' || k === 'repost') return 'likes';
  if (k === 'mention' || k === 'tag') return 'mentions';
  if (k === 'story_reply' || k === 'story_reaction') return 'story_replies';
  return 'general';
}

export function parseSmartNotificationPrefs(myPrivate: UserPrivate | null | undefined): SmartNotificationPrefs {
  const categories: Record<NotificationCategoryId, NotificationCategorySetting> = {
    ...DEFAULT_CATEGORY_PREFS,
  };
  for (const cat of NOTIFICATION_CATEGORIES) {
    categories[cat.id] = { ...DEFAULT_CATEGORY_PREFS[cat.id] };
  }

  // Backward-compatible inheritance from top-level ringtone & message tone fields
  if (myPrivate?.notificationTone) {
    categories.messages.sound = myPrivate.notificationTone;
  }
  if (myPrivate?.ringtoneVoice) {
    categories.voice_calls.sound = myPrivate.ringtoneVoice;
  }
  if (myPrivate?.ringtoneVideo) {
    categories.video_calls.sound = myPrivate.ringtoneVideo;
  }

  if (myPrivate?.notifCategoryPrefsJson) {
    try {
      const parsed = JSON.parse(myPrivate.notifCategoryPrefsJson) as Record<
        string,
        Partial<NotificationCategorySetting>
      >;
      if (parsed && typeof parsed === 'object') {
        for (const cat of NOTIFICATION_CATEGORIES) {
          const entry = parsed[cat.id];
          if (entry && typeof entry === 'object') {
            categories[cat.id] = {
              enabled: typeof entry.enabled === 'boolean' ? entry.enabled : categories[cat.id].enabled,
              sound: typeof entry.sound === 'string' && entry.sound ? entry.sound : categories[cat.id].sound,
              vibrate: typeof entry.vibrate === 'boolean' ? entry.vibrate : categories[cat.id].vibrate,
              silent: typeof entry.silent === 'boolean' ? entry.silent : categories[cat.id].silent,
            };
          }
        }
      }
    } catch {
      // Ignore malformed stored JSON and fall back cleanly
    }
  }

  return {
    masterEnabled: myPrivate?.notificationSound !== false,
    vibrationEnabled: myPrivate?.pushVibration !== false,
    richPreviews: myPrivate?.pushShowPreviews !== false,
    lockScreenPrivacy: myPrivate?.lockScreenPrivacy || 'full',
    dndEnabled: myPrivate?.dndEnabled === true,
    dndStartHour:
      typeof myPrivate?.dndStartHour === 'number' && myPrivate.dndStartHour >= 0 && myPrivate.dndStartHour <= 23
        ? myPrivate.dndStartHour
        : 22,
    dndEndHour:
      typeof myPrivate?.dndEndHour === 'number' && myPrivate.dndEndHour >= 0 && myPrivate.dndEndHour <= 23
        ? myPrivate.dndEndHour
        : 7,
    soundVolume: typeof myPrivate?.soundVolume === 'number' ? myPrivate.soundVolume : 0.85,
    quietMode: myPrivate?.quietMode === true,
    categories,
  };
}

export function serializeCategoryPrefs(
  categories: Record<NotificationCategoryId, NotificationCategorySetting>
): string {
  return JSON.stringify(categories).slice(0, 5900);
}

export function isWithinDndHours(
  dndEnabled: boolean,
  startHour: number,
  endHour: number,
  now: Date = new Date()
): boolean {
  if (!dndEnabled) return false;
  const hour = now.getHours();
  if (startHour === endHour) return false;
  if (startHour < endHour) {
    return hour >= startHour && hour < endHour;
  }
  // Overnight quiet window (e.g. 22:00 -> 07:00)
  return hour >= startHour || hour < endHour;
}

export function formatNotificationForPrivacy(opts: {
  title: string;
  body?: string;
  actorName?: string;
  categoryLabel?: string;
  privacy: LockScreenPrivacyMode;
  richPreviews: boolean;
}): { title: string; body: string } {
  if (opts.privacy === 'hidden') {
    return {
      title: 'NEXORA Notification',
      body: 'Open NEXORA to view this notification',
    };
  }
  if (opts.privacy === 'hide_content' || !opts.richPreviews) {
    return {
      title: opts.actorName ? `${opts.actorName}` : opts.title,
      body: opts.categoryLabel ? `New ${opts.categoryLabel.toLowerCase()} — tap to view` : 'Tap to view notification',
    };
  }
  return {
    title: opts.title,
    body: opts.body || '',
  };
}

export class NotificationDeduplicator {
  private seen = new Map<string, number>();

  markAndCheck(key: string, ttlMs = 20_000): boolean {
    if (!key) return false;
    const now = Date.now();
    this.prune(now);
    const expiresAt = this.seen.get(key);
    if (expiresAt && expiresAt > now) {
      return true; // duplicate
    }
    this.seen.set(key, now + ttlMs);
    return false;
  }

  has(key: string): boolean {
    const now = Date.now();
    const expiresAt = this.seen.get(key);
    return Boolean(expiresAt && expiresAt > now);
  }

  private prune(now: number): void {
    if (this.seen.size < 250) return;
    for (const [k, exp] of this.seen.entries()) {
      if (exp <= now) this.seen.delete(k);
    }
  }
}

export async function syncNotificationPrefsToServiceWorker(prefs: SmartNotificationPrefs): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await caches.open('nexora-prefs-v1');
    await cache.put(
      '/_nexora_notif_prefs.json',
      new Response(
        JSON.stringify({
          masterEnabled: prefs.masterEnabled,
          vibrationEnabled: prefs.vibrationEnabled,
          richPreviews: prefs.richPreviews,
          lockScreenPrivacy: prefs.lockScreenPrivacy,
          dndEnabled: prefs.dndEnabled,
          dndStartHour: prefs.dndStartHour,
          dndEndHour: prefs.dndEndHour,
          quietMode: prefs.quietMode,
          categories: prefs.categories,
          updatedAt: Date.now(),
        }),
        { headers: { 'Content-Type': 'application/json' } }
      )
    );
  } catch {
    // CacheStorage optional
  }
}

export function buildNotificationActionUrl(opts: {
  kind?: string;
  targetId?: string;
  actorUid?: string;
  category?: NotificationCategoryId;
}): string {
  const cat = mapKindToCategory(opts.kind, opts.category);
  if (cat === 'messages' && opts.targetId) {
    return `/?view=message&convId=${encodeURIComponent(opts.targetId)}`;
  }
  if ((cat === 'friend_requests' || cat === 'friend_accepted') && opts.actorUid) {
    return `/?view=profile&uid=${encodeURIComponent(opts.actorUid)}`;
  }
  if (cat === 'voice_calls' || cat === 'video_calls') {
    return `/?view=message${opts.targetId ? `&convId=${encodeURIComponent(opts.targetId)}` : ''}`;
  }
  if ((cat === 'comments' || cat === 'likes' || cat === 'mentions') && opts.targetId) {
    return `/?view=notifications&postId=${encodeURIComponent(opts.targetId)}`;
  }
  if (cat === 'story_replies' && opts.actorUid) {
    return `/?view=home&storyUid=${encodeURIComponent(opts.actorUid)}`;
  }
  return '/?view=notifications';
}

export function showBrowserRichNotification(opts: {
  title: string;
  body?: string;
  icon?: string;
  tag: string;
  vibrate?: number[];
  silent?: boolean;
  actionUrl?: string;
  onNavigate?: (url: string) => void;
}): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    const n = new Notification(opts.title, {
      body: opts.body || '',
      icon: opts.icon || APP_ICON_URL,
      badge: APP_ICON_URL,
      tag: opts.tag,
      silent: opts.silent,
      data: { actionUrl: opts.actionUrl || '/?view=notifications' },
    });
    n.onclick = () => {
      window.focus();
      const targetUrl = opts.actionUrl || '/?view=notifications';
      opts.onNavigate?.(targetUrl);
      n.close();
    };
    window.setTimeout(() => n.close(), 9000);
  } catch {
    // Some mobile browsers require ServiceWorkerRegistration.showNotification() when in background
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) =>
          reg.showNotification(opts.title, {
            body: opts.body || '',
            icon: opts.icon || APP_ICON_URL,
            badge: APP_ICON_URL,
            tag: opts.tag,
            silent: opts.silent,
            data: { actionUrl: opts.actionUrl || '/?view=notifications' },
          })
        )
        .catch(() => {});
    }
  }
}
