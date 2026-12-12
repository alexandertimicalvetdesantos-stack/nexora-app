export interface TwoFactorVaultConfig {
  enabled: boolean;
  secret: string;
  otpAuthUri: string;
  recoveryHashes: string[];
  trustedDeviceIds: string[];
  enabledAtMs?: number;
  lastVerifiedAtMs?: number;
}

export interface DeviceSessionPayload {
  deviceId: string;
  label: string;
  browser: string;
  os: string;
  deviceType: 'Mobile' | 'Tablet' | 'Desktop';
  networkMask: string;
  isPwa: boolean;
  lastActiveMs: number;
  revoked?: boolean;
}

export interface ScheduledPostPayload {
  kind: 'text' | 'photo' | 'video';
  caption: string;
  mediaUrls: string[];
  filter: string;
  location: string;
  hashtags: string[];
  mentions: string[];
  privacy: 'public' | 'friends' | 'private';
  musicTrack?: Record<string, unknown> | null;
  scheduledAtMs: number;
  status: 'scheduled' | 'published' | 'failed';
  errorText?: string;
}

export interface ScheduledMessagePayload {
  conversationId: string;
  conversationTitle?: string;
  text: string;
  kind: 'text';
  scheduledAtMs: number;
  status: 'scheduled' | 'sent' | 'failed';
  errorText?: string;
}

export interface ChatFolderPayload {
  name: string;
  color: 'purple' | 'pink' | 'orange' | 'blue' | 'emerald';
  conversationIds: string[];
  createdAtMs: number;
}

export interface SavedCollectionPayload {
  name: string;
  color: 'purple' | 'pink' | 'orange' | 'blue' | 'emerald';
  createdAtMs: number;
}

export interface LifeMilestonePayload {
  title: string;
  description: string;
  dateIso: string;
  category: 'career' | 'education' | 'travel' | 'creative' | 'social' | 'milestone';
  createdAtMs: number;
}

export interface FeedPreferencesPayload {
  defaultFeed: 'all' | 'friends';
  sortMode: 'newest' | 'engaging' | 'friends_first';
  allowedKinds: Array<'text' | 'photo' | 'video'>;
  boostedHashtags: string[];
  mutedKeywords: string[];
}

export const DEFAULT_FEED_PREFERENCES: FeedPreferencesPayload = {
  defaultFeed: 'all',
  sortMode: 'newest',
  allowedKinds: ['text', 'photo', 'video'],
  boostedHashtags: [],
  mutedKeywords: [],
};

export interface AccountBackupSnapshot {
  schemaVersion: 1;
  app: 'NEXORA';
  exportedAtMs: number;
  uid: string;
  profileSettings: {
    displayName?: string;
    bio?: string;
    location?: string;
    website?: string;
    theme?: string;
    layoutStyle?: string;
    visibility?: string;
    friendsListPrivacy?: string;
    activityVisibility?: string;
    messagePrivacy?: string;
    hideActivityStatus?: boolean;
  };
  privatePreferences: {
    language?: string;
    quietMode?: boolean;
    focusMode?: boolean;
    reducedMotion?: boolean;
    highContrast?: boolean;
    fontSize?: string;
    friendRequestPermission?: string;
    messagePrivacy?: string;
    defaultChatTheme?: string;
    defaultAccentColor?: string;
  };
  feedPrefs?: FeedPreferencesPayload;
  chatFolders: Array<{ id: string; data: ChatFolderPayload }>;
  savedCollections: Array<{ id: string; data: SavedCollectionPayload }>;
  lifeMilestones: Array<{ id: string; data: LifeMilestonePayload }>;
}

const DEVICE_ID_STORAGE_KEY = 'nexora_device_id';

export function getOrCreateLocalDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `session_${Date.now().toString(36)}`;
  }
}

export function getClientDeviceSummary(): {
  browser: string;
  os: string;
  deviceType: 'Mobile' | 'Tablet' | 'Desktop';
  label: string;
  isPwa: boolean;
} {
  if (typeof navigator === 'undefined') {
    return { browser: 'Browser', os: 'Unknown OS', deviceType: 'Desktop', label: 'Web Browser', isPwa: false };
  }
  const ua = navigator.userAgent || '';
  let os = 'Unknown OS';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  const deviceType: 'Mobile' | 'Tablet' | 'Desktop' = /iPad|Tablet/i.test(ua)
    ? 'Tablet'
    : /Mobile|Android|iPhone/i.test(ua)
      ? 'Mobile'
      : 'Desktop';

  const isPwa =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone));

  return {
    browser,
    os,
    deviceType,
    label: `${browser} on ${os}`,
    isPwa,
  };
}

export function computeSecurityScore(params: {
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  hasPrivacyConfigured: boolean;
  hideActivityOrRestrictedMessages: boolean;
  hasRecentBackup: boolean;
}): {
  score: number;
  level: 'Strong' | 'Good' | 'Needs Attention';
  checks: Array<{ id: string; label: string; passed: boolean; points: number }>;
} {
  const checks = [
    { id: 'email', label: 'Email address verified', passed: params.emailVerified, points: 25 },
    { id: '2fa', label: 'Two-Factor Authentication (2FA) enabled', passed: params.twoFactorEnabled, points: 30 },
    { id: 'privacy', label: 'Profile & friends privacy reviewed', passed: params.hasPrivacyConfigured, points: 15 },
    { id: 'dm', label: 'Messaging or activity privacy hardened', passed: params.hideActivityOrRestrictedMessages, points: 15 },
    { id: 'backup', label: 'Account recovery snapshot saved', passed: params.hasRecentBackup, points: 15 },
  ];
  const score = checks.reduce((acc, c) => acc + (c.passed ? c.points : 0), 0);
  const level = score >= 80 ? 'Strong' : score >= 50 ? 'Good' : 'Needs Attention';
  return { score, level, checks };
}

export function validateBackupSnapshot(raw: unknown): AccountBackupSnapshot {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid backup file: expected a JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'NEXORA' || obj.schemaVersion !== 1) {
    throw new Error('Unsupported backup format or schema version.');
  }
  if (!obj.profileSettings || typeof obj.profileSettings !== 'object') {
    throw new Error('Backup file is missing profileSettings.');
  }
  if (!obj.privatePreferences || typeof obj.privatePreferences !== 'object') {
    throw new Error('Backup file is missing privatePreferences.');
  }
  return {
    schemaVersion: 1,
    app: 'NEXORA',
    exportedAtMs: Number(obj.exportedAtMs || Date.now()),
    uid: String(obj.uid || ''),
    profileSettings: obj.profileSettings as AccountBackupSnapshot['profileSettings'],
    privatePreferences: obj.privatePreferences as AccountBackupSnapshot['privatePreferences'],
    feedPrefs: obj.feedPrefs ? (obj.feedPrefs as FeedPreferencesPayload) : undefined,
    chatFolders: Array.isArray(obj.chatFolders)
      ? (obj.chatFolders as AccountBackupSnapshot['chatFolders']).slice(0, 20)
      : [],
    savedCollections: Array.isArray(obj.savedCollections)
      ? (obj.savedCollections as AccountBackupSnapshot['savedCollections']).slice(0, 30)
      : [],
    lifeMilestones: Array.isArray(obj.lifeMilestones)
      ? (obj.lifeMilestones as AccountBackupSnapshot['lifeMilestones']).slice(0, 50)
      : [],
  };
}

export function safeParseVaultJson<T>(payloadJson: string | undefined, fallback: T): T {
  if (!payloadJson) return fallback;
  try {
    return JSON.parse(payloadJson) as T;
  } catch {
    return fallback;
  }
}

export interface SpeechRecognitionController {
  stop: () => void;
}

export const VOICE_TO_TEXT_LANGUAGES = [
  { code: 'en-US', label: 'English (US)' },
  { code: 'ne-NP', label: 'Nepali (नेपाली)' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी)' },
  { code: 'es-ES', label: 'Spanish (Español)' },
  { code: 'fr-FR', label: 'French (Français)' },
  { code: 'ar-SA', label: 'Arabic (العربية)' },
  { code: 'ja-JP', label: 'Japanese (日本語)' },
  { code: 'ko-KR', label: 'Korean (한국어)' },
  { code: 'zh-CN', label: 'Chinese (中文)' },
  { code: 'de-DE', label: 'German (Deutsch)' },
];

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startBrowserVoiceDictation(params: {
  lang?: string;
  onResult: (transcript: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): SpeechRecognitionController {
  const w = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      continuous: boolean;
      maxAlternatives: number;
      onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
      onerror: ((ev: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      continuous: boolean;
      maxAlternatives: number;
      onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
      onerror: ((ev: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
  };

  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    params.onError('Live voice dictation is not supported in this browser. Try Chrome or Edge on Android/Desktop.');
    params.onEnd();
    return { stop: () => {} };
  }

  const recognition = new Ctor();
  recognition.lang = params.lang || 'en-US';
  recognition.interimResults = true;
  recognition.continuous = true;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    let finalText = '';
    let interimText = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const item = event.results[i];
      const text = item?.[0]?.transcript || '';
      if (item?.isFinal) finalText += text;
      else interimText += text;
    }
    if (finalText.trim()) {
      params.onResult(finalText.trim(), true);
    } else if (interimText.trim()) {
      params.onResult(interimText.trim(), false);
    }
  };

  recognition.onerror = (event) => {
    const code = event?.error || 'unknown';
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      params.onError('Microphone permission was denied for voice-to-text.');
    } else if (code === 'no-speech') {
      params.onError('No speech detected. Speak clearly and try again.');
    } else if (code !== 'aborted') {
      params.onError(`Voice dictation error (${code}).`);
    }
  };

  recognition.onend = () => {
    params.onEnd();
  };

  try {
    recognition.start();
  } catch (err) {
    params.onError(err instanceof Error ? err.message : 'Unable to start voice dictation.');
    params.onEnd();
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // ignore stop errors
      }
    },
  };
}
