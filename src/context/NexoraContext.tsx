import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
  writeBatch,
  increment,
  arrayUnion,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  friendshipDocId,
  directConversationId,
  formatFirestoreError,
  handleFirestoreError,
  isSafeUrl,
  subscribeFirestoreErrors,
  registerWebPushNotifications,
  subscribeForegroundFcmMessages,
  OperationType,
} from '../lib/firebase';
import { dispatchRichNotificationPush, fetchSecurityDeviceInfo, fetchWebRtcIceServers, inviteCallPeer } from '../lib/api';
import {
  getClientDeviceSummary,
  getOrCreateLocalDeviceId,
  safeParseVaultJson,
  type DeviceSessionPayload,
  type ScheduledMessagePayload,
  type ScheduledPostPayload,
  type TwoFactorVaultConfig,
} from '../lib/security';
import {
  bindCallAudioUnlock,
  playCategoryNotificationSound,
  startIncomingRingtone,
  startOutgoingRingback,
  stopCallAudio,
  triggerVibration,
} from '../lib/soundEffects';
import {
  buildNotificationActionUrl,
  formatNotificationForPrivacy,
  getCategoryMeta,
  isWithinDndHours,
  mapKindToCategory,
  NotificationDeduplicator,
  parseSmartNotificationPrefs,
  showBrowserRichNotification,
  syncNotificationPrefsToServiceWorker,
} from '../lib/notifications';
import type { RichBannerItem } from '../components/RichNotificationBanner';
import {
  ADMIN_EMAIL,
  type Profile,
  type UserPrivate,
  type FriendRequestDoc,
  type FriendshipDoc,
  type BlockDoc,
  type NotificationCategoryId,
  type NotificationDoc,
  type BookmarkDoc,
  type NoteDoc,
  type ConversationDoc,
  type MusicTrack,
  type FriendshipStatus,
} from '../types';

export interface ActiveCallState {
  callId: string;
  peerUid: string;
  peerName: string;
  peerPhoto?: string;
  mode: 'audio' | 'video';
  direction: 'incoming' | 'outgoing';
  phase: 'calling' | 'ringing' | 'connecting' | 'connected' | 'reconnecting' | 'ended';
  durationSeconds: number;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  isScreenSharing: boolean;
  facingMode: 'user' | 'environment';
  minimized: boolean;
  statusNote?: string;
  expiresAtMs?: number;
}

interface NexoraContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  myProfile: Profile | null;
  profileStatus: 'loading' | 'ready' | 'missing' | 'error';
  profileError: string | null;
  firestorePermissionError: string | null;
  ensureMyProfile: () => Promise<Profile | null>;
  saveMyProfilePatch: (patch: Partial<Profile>) => Promise<Profile>;
  retryFirestore: () => Promise<Profile | null>;
  myPrivate: UserPrivate | null;
  profilesMap: Record<string, Profile>;
  profilesList: Profile[];
  ensureProfilesLoaded: (uids: string[]) => Promise<void>;
  friendships: FriendshipDoc[];
  friendRequests: FriendRequestDoc[];
  blocks: BlockDoc[];
  notifications: NotificationDoc[];
  unreadNotifications: number;
  conversations: ConversationDoc[];
  unreadMessagesCount: number;
  setActiveOpenConversationId: (convId: string | null) => void;
  enableWebPush: () => Promise<{ enabled: boolean; reason?: string }>;
  bookmarks: BookmarkDoc[];
  notes: NoteDoc[];
  onlineUids: Set<string>;
  lastSeenMap: Record<string, number>;
  wsConnected: boolean;
  typingByConv: Record<string, string[]>;
  darkMode: boolean;
  toggleDarkMode: () => void;
  sessionStartMs: number;
  activeNotifBanner: RichBannerItem | null;
  dismissNotifBanner: () => void;
  markNotificationRead: (notificationId?: string) => Promise<void>;
  triggerTestNotification: (category?: NotificationCategoryId) => void;
  updateNotificationPreferences: (patch: Record<string, unknown>) => Promise<void>;
  toast: { id: number; text: string; tone?: 'info' | 'success' | 'error' } | null;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
  // Auth
  emailVerified: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    username: string;
  }) => Promise<{ verificationSent: boolean }>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<boolean>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  checkUsernameAvailable: (username: string) => Promise<{
    available: boolean;
    normalized: string;
    reason?: string;
    unchecked?: boolean;
  }>;
  setPendingSignupProfile: (data: { displayName?: string; username?: string } | null) => void;
  updatePrivateAccount: (isPrivate: boolean) => Promise<void>;
  logout: () => Promise<void>;
  // Presence & Typing
  sendTyping: (conversationId: string, targetUids: string[], isTyping: boolean) => void;
  updatePresenceVisibility: (hide: boolean) => Promise<void>;
  // Friendship helpers (ZERO follow/following)
  getFriendshipStatus: (targetUid: string) => FriendshipStatus;
  getFriendUids: (uid: string) => string[];
  getMutualFriendUids: (targetUid: string) => string[];
  sendFriendRequest: (targetUid: string) => Promise<void>;
  cancelFriendRequest: (targetUid: string) => Promise<void>;
  acceptFriendRequest: (fromUid: string) => Promise<void>;
  rejectFriendRequest: (fromUid: string) => Promise<void>;
  removeFriend: (targetUid: string) => Promise<void>;
  blockUser: (targetUid: string, kind?: 'block' | 'restrict') => Promise<void>;
  unblockUser: (targetUid: string) => Promise<void>;
  createNotification: (
    recipientUid: string,
    kind: string,
    title: string,
    body?: string,
    targetId?: string,
    opts?: { actionUrl?: string; dedupeKey?: string }
  ) => Promise<void>;
  openDirectConversation: (targetUid: string) => Promise<string>;
  // Global Music Preview Player
  playingTrack: MusicTrack | null;
  isTrackPlaying: boolean;
  playTrackPreview: (track: MusicTrack) => void;
  stopTrackPreview: () => void;
  // WebRTC Calls
  activeCall: ActiveCallState | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  startCall: (peerUid: string, mode: 'audio' | 'video') => Promise<void>;
  acceptCall: () => Promise<void>;
  declineCall: () => Promise<void>;
  endCall: (reason?: 'ended' | 'missed' | 'declined' | 'rejected') => Promise<void>;
  toggleCallMute: () => void;
  toggleCallCamera: () => void;
  toggleCallSpeaker: () => void;
  switchCallCamera: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  upgradeCallToVideo: () => Promise<void>;
  setCallMinimized: (min: boolean) => void;
  // Two-Factor Security Gate
  twoFactorConfig: TwoFactorVaultConfig | null;
  twoFactorVerifiedThisSession: boolean;
  setTwoFactorVerifiedThisSession: (verified: boolean) => void;
}

const NexoraContext = createContext<NexoraContextValue | null>(null);

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

function sanitizeUsername(raw: string, uid: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 26);
  if (cleaned.length >= 3) return cleaned;
  return `user_${uid.slice(0, 8).toLowerCase()}`;
}

export function NexoraProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const pendingProfileRef = useRef<{ displayName?: string; username?: string } | null>(null);
  const provisioningUidRef = useRef<string | null>(null);
  const provisioningPromiseRef = useRef<{ uid: string; promise: Promise<Profile | null> } | null>(null);
  const [, setAuthTick] = useState(0);
  const [ownProfile, setOwnProfile] = useState<Profile | null>(null);
  const [profileStatus, setProfileStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [firestorePermissionError, setFirestorePermissionError] = useState<string | null>(null);
  const [firestoreEpoch, setFirestoreEpoch] = useState(0);
  const [myPrivate, setMyPrivate] = useState<UserPrivate | null>(null);
  const [profilesList, setProfilesList] = useState<Profile[]>([]);
  const [peerProfiles, setPeerProfiles] = useState<Record<string, Profile>>({});
  const fetchedPeerUidsRef = useRef<Set<string>>(new Set());
  const [friendships, setFriendships] = useState<FriendshipDoc[]>([]);
  const [sentRequests, setSentRequests] = useState<FriendRequestDoc[]>([]);
  const [receivedRequests, setReceivedRequests] = useState<FriendRequestDoc[]>([]);
  const [blocks, setBlocks] = useState<BlockDoc[]>([]);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [conversations, setConversations] = useState<ConversationDoc[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkDoc[]>([]);
  const [notes, setNotes] = useState<NoteDoc[]>([]);
  const activeOpenConvIdRef = useRef<string | null>(null);
  const ackedDeliveryKeysRef = useRef<Set<string>>(new Set());
  const mutedConvIdsRef = useRef<Set<string>>(new Set());

  const [onlineUids, setOnlineUids] = useState<Set<string>>(new Set());
  const [lastSeenMap, setLastSeenMap] = useState<Record<string, number>>({});
  const [wsConnected, setWsConnected] = useState(false);
  const [typingByConv, setTypingByConv] = useState<Record<string, string[]>>({});
  const [toast, setToast] = useState<{ id: number; text: string; tone?: 'info' | 'success' | 'error' } | null>(null);
  const [activeNotifBanner, setActiveNotifBanner] = useState<RichBannerItem | null>(null);
  const sessionStartMsRef = useRef<number>(Date.now());
  const sessionStartMs = sessionStartMsRef.current;
  const notifDeduperRef = useRef(new NotificationDeduplicator());
  const myPrivateRef = useRef<UserPrivate | null>(null);
  myPrivateRef.current = myPrivate;
  const inFlightProfilesRef = useRef<Map<string, Promise<Profile | null>>>(new Map());

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('nexora_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  // Global music preview audio
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingTrack, setPlayingTrack] = useState<MusicTrack | null>(null);
  const [isTrackPlaying, setIsTrackPlaying] = useState(false);

  // WebSocket & WebRTC refs
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>(DEFAULT_ICE_SERVERS);
  const ringTimeoutRef = useRef<number | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const activeCallRef = useRef<ActiveCallState | null>(null);
  activeCallRef.current = activeCall;
  const [twoFactorConfig, setTwoFactorConfig] = useState<TwoFactorVaultConfig | null>(null);
  const [twoFactorVerifiedThisSession, setTwoFactorVerifiedThisSession] = useState(false);
  const dispatchedScheduleIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('nexora_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Apply accessibility font size, reduced motion & high contrast from private settings
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('reduced-motion', Boolean(myPrivate?.reducedMotion));
    root.classList.toggle('high-contrast', Boolean(myPrivate?.highContrast));
    if (myPrivate?.fontSize === 'sm') root.style.fontSize = '14px';
    else if (myPrivate?.fontSize === 'lg') root.style.fontSize = '18px';
    else root.style.fontSize = '16px';
  }, [myPrivate?.reducedMotion, myPrivate?.highContrast, myPrivate?.fontSize]);

  const notifSoundPrefsRef = useRef({
    enabled: true,
    quiet: false,
    tone: 'chime' as NonNullable<UserPrivate['notificationTone']>,
    volume: 0.85,
  });
  notifSoundPrefsRef.current = {
    enabled: myPrivate?.notificationSound !== false,
    quiet: Boolean(myPrivate?.quietMode),
    tone: myPrivate?.notificationTone || 'chime',
    volume: typeof myPrivate?.soundVolume === 'number' ? myPrivate.soundVolume : 0.85,
  };

  useEffect(() => {
    bindCallAudioUnlock();
  }, []);

  // Sync user notification privacy & DND schedule to Service Worker cache for background FCM
  useEffect(() => {
    const prefs = parseSmartNotificationPrefs(myPrivate);
    void syncNotificationPrefsToServiceWorker(prefs);
  }, [myPrivate]);

  const dismissNotifBanner = useCallback(() => {
    setActiveNotifBanner(null);
  }, []);

  const markNotificationRead = useCallback(async (notificationId?: string) => {
    if (!notificationId) return;
    try {
      await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
    } catch {
      // non-fatal
    }
  }, []);

  const dispatchSmartAlert = useCallback(
    (opts: {
      notificationId?: string;
      dedupeKey?: string;
      category?: NotificationCategoryId;
      kind?: string;
      actorUid?: string;
      actorName?: string;
      actorPhoto?: string;
      title: string;
      body?: string;
      targetId?: string;
      actionUrl?: string;
      skipActiveConvCheck?: boolean;
      forcePreview?: boolean;
    }) => {
      const cat = mapKindToCategory(opts.kind, opts.category);
      if (
        !opts.skipActiveConvCheck &&
        cat === 'messages' &&
        opts.targetId &&
        opts.targetId === activeOpenConvIdRef.current
      ) {
        return;
      }
      if (!opts.skipActiveConvCheck && cat === 'messages' && opts.targetId && mutedConvIdsRef.current.has(opts.targetId)) {
        return;
      }
      if (!opts.forcePreview && opts.dedupeKey) {
        if (notifDeduperRef.current.markAndCheck(opts.dedupeKey, 20_000)) {
          return;
        }
      }

      const prefs = parseSmartNotificationPrefs(myPrivateRef.current);
      const catCfg = prefs.categories[cat];
      if (!opts.forcePreview && !catCfg.enabled) {
        return;
      }

      const dndActive = isWithinDndHours(prefs.dndEnabled, prefs.dndStartHour, prefs.dndEndHour);
      const shouldSilenceSound = !opts.forcePreview && (!prefs.masterEnabled || prefs.quietMode || dndActive || catCfg.silent);

      if (!shouldSilenceSound) {
        playCategoryNotificationSound(
          cat,
          catCfg.sound,
          prefs.soundVolume,
          myPrivateRef.current?.customRingtoneUrl
        );
      }

      const catMeta = getCategoryMeta(cat);
      if ((opts.forcePreview || !shouldSilenceSound) && prefs.vibrationEnabled && catCfg.vibrate) {
        triggerVibration(catMeta.vibrationPattern);
      }

      const formatted = formatNotificationForPrivacy({
        title: opts.title,
        body: opts.body,
        actorName: opts.actorName,
        categoryLabel: catMeta.label,
        privacy: opts.forcePreview ? 'full' : prefs.lockScreenPrivacy,
        richPreviews: opts.forcePreview ? true : prefs.richPreviews,
      });

      const actionUrl =
        opts.actionUrl ||
        buildNotificationActionUrl({
          kind: opts.kind,
          targetId: opts.targetId,
          actorUid: opts.actorUid,
          category: cat,
        });

      const resolvedPhoto =
        prefs.lockScreenPrivacy === 'hidden' && !opts.forcePreview ? undefined : opts.actorPhoto;

      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        showBrowserRichNotification({
          title: formatted.title,
          body: formatted.body,
          icon: resolvedPhoto,
          tag: opts.dedupeKey || `nexora-${cat}-${opts.targetId || opts.actorUid || 'alert'}`,
          vibrate: shouldSilenceSound ? undefined : catMeta.vibrationPattern,
          silent: shouldSilenceSound,
          actionUrl,
          onNavigate: (url) => {
            window.dispatchEvent(new CustomEvent('nexora:navigate', { detail: { actionUrl: url } }));
          },
        });
      }

      setActiveNotifBanner({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        notificationId: opts.notificationId,
        category: cat,
        kind: opts.kind || cat,
        actorUid: opts.actorUid || '',
        actorName: opts.actorName || 'NEXORA',
        actorPhoto: resolvedPhoto,
        title: formatted.title,
        body: formatted.body,
        targetId: opts.targetId,
        actionUrl,
        createdAtMs: Date.now(),
      });
    },
    []
  );

  // Subscribe to global non-crashing Firestore error bus
  useEffect(() => {
    return subscribeFirestoreErrors((info) => {
      if (info.isPermissionDenied) {
        setFirestorePermissionError(info.error);
      }
    });
  }, []);

  const readCachedProfile = useCallback((targetUid: string): Profile | null => {
    try {
      const raw = localStorage.getItem(`nexora_profile_cache_${targetUid}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Profile;
      return parsed && parsed.uid === targetUid ? parsed : null;
    } catch {
      return null;
    }
  }, []);

  const writeCachedProfile = useCallback((p: Profile) => {
    try {
      localStorage.setItem(
        `nexora_profile_cache_${p.uid}`,
        JSON.stringify({
          uid: p.uid,
          username: p.username,
          displayName: p.displayName,
          bio: p.bio || '',
          education: p.education || '',
          workplace: p.workplace || '',
          hometown: p.hometown || '',
          interests: Array.isArray(p.interests) ? p.interests : [],
          location: p.location || '',
          website: p.website || '',
          socialLinks: p.socialLinks || {},
          photoURL: p.photoURL || '',
          coverURL: p.coverURL || '',
          isPrivate: Boolean(p.isPrivate),
          isVerified: Boolean(p.isVerified),
          theme: p.theme || 'purple',
          visibility: p.visibility || (p.isPrivate ? 'friends' : 'public'),
          friendsListPrivacy: p.friendsListPrivacy || 'public',
          activityVisibility: p.activityVisibility || 'friends',
          messagePrivacy: p.messagePrivacy || 'everyone',
          pinnedPostId: p.pinnedPostId || '',
          featuredPostIds: Array.isArray(p.featuredPostIds) ? p.featuredPostIds : [],
          highlights: Array.isArray(p.highlights) ? p.highlights : [],
          profileFrame: p.profileFrame || 'none',
          profileTrack: p.profileTrack || null,
          friendsCount: typeof p.friendsCount === 'number' ? p.friendsCount : 0,
          hideActivityStatus: Boolean(p.hideActivityStatus),
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const id = window.setTimeout(
        () => reject(new Error(`${label} timed out because the client is offline or Firestore is unreachable.`)),
        ms
      );
      promise.then(
        (val) => {
          window.clearTimeout(id);
          resolve(val);
        },
        (err) => {
          window.clearTimeout(id);
          reject(err);
        }
      );
    });

  const provisionUserRecord = useCallback(
    async (fbUser: User): Promise<Profile | null> => {
      if (provisioningPromiseRef.current?.uid === fbUser.uid) {
        return provisioningPromiseRef.current.promise;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setProfileError('You are currently offline. Reconnect to the internet and tap Retry.');
        setProfileStatus((prev) => (prev === 'ready' ? 'ready' : 'error'));
        return null;
      }

      const run = async (): Promise<Profile | null> => {
        provisioningUidRef.current = fbUser.uid;
        try {
          const pending = pendingProfileRef.current;
          const profileRef = doc(db, 'profiles', fbUser.uid);
          const profileSnap = await withTimeout(getDoc(profileRef), 8000, 'Profile fetch');
          let resultProfile: Profile | null = null;

          if (profileSnap.exists()) {
            const rawExisting = profileSnap.data() as Partial<Profile> & Record<string, unknown>;
            const repairPatch: Record<string, unknown> = {};
            const fallbackName =
              rawExisting.displayName ||
              fbUser.displayName?.trim() ||
              fbUser.email?.split('@')[0] ||
              (fbUser.phoneNumber ? `Member ${fbUser.phoneNumber.slice(-4)}` : 'NEXORA Member');
            const fallbackHandle = sanitizeUsername(
              rawExisting.username || fbUser.email?.split('@')[0] || fbUser.uid,
              fbUser.uid
            );
            if (!rawExisting.uid) repairPatch.uid = fbUser.uid;
            if (!rawExisting.username) repairPatch.username = fallbackHandle;
            if (!rawExisting.displayName) repairPatch.displayName = String(fallbackName).slice(0, 80);
            if (typeof rawExisting.isPrivate !== 'boolean') repairPatch.isPrivate = false;
            if (typeof rawExisting.isVerified !== 'boolean') repairPatch.isVerified = false;
            if (!rawExisting.theme) repairPatch.theme = 'purple';
            if (typeof rawExisting.friendsCount !== 'number') repairPatch.friendsCount = 0;
            if (typeof rawExisting.hideActivityStatus !== 'boolean') repairPatch.hideActivityStatus = false;
            if (!rawExisting.createdAt) repairPatch.createdAt = serverTimestamp();

            if (Object.keys(repairPatch).length > 0) {
              repairPatch.updatedAt = serverTimestamp();
              await withTimeout(updateDoc(profileRef, repairPatch), 8000, 'Profile repair').catch((repairErr) => {
                const parsedRepair = formatFirestoreError(repairErr);
                if (parsedRepair.isPermissionDenied) {
                  throw repairErr;
                }
              });
            }

            resultProfile = {
              uid: fbUser.uid,
              username: String(rawExisting.username || fallbackHandle),
              displayName: String(rawExisting.displayName || fallbackName).slice(0, 80),
              bio: String(rawExisting.bio || ''),
              education: rawExisting.education ? String(rawExisting.education) : '',
              workplace: rawExisting.workplace ? String(rawExisting.workplace) : '',
              hometown: rawExisting.hometown ? String(rawExisting.hometown) : '',
              interests: Array.isArray(rawExisting.interests) ? rawExisting.interests : [],
              location: String(rawExisting.location || ''),
              website: String(rawExisting.website || ''),
              socialLinks: (rawExisting.socialLinks as Profile['socialLinks']) || undefined,
              photoURL: String(rawExisting.photoURL || ''),
              coverURL: String(rawExisting.coverURL || ''),
              isPrivate: Boolean(rawExisting.isPrivate),
              isVerified: Boolean(rawExisting.isVerified),
              theme: (rawExisting.theme as Profile['theme']) || 'purple',
              visibility: rawExisting.visibility,
              friendsListPrivacy: rawExisting.friendsListPrivacy,
              activityVisibility: rawExisting.activityVisibility,
              messagePrivacy: rawExisting.messagePrivacy === 'friends' ? 'friends' : 'everyone',
              pinnedPostId: rawExisting.pinnedPostId ? String(rawExisting.pinnedPostId) : '',
              featuredPostIds: Array.isArray(rawExisting.featuredPostIds) ? rawExisting.featuredPostIds : [],
              highlights: Array.isArray(rawExisting.highlights) ? rawExisting.highlights : [],
              profileFrame: (rawExisting.profileFrame as Profile['profileFrame']) || 'none',
              profileTrack: (rawExisting.profileTrack as Profile['profileTrack']) || null,
              friendsCount: typeof rawExisting.friendsCount === 'number' ? rawExisting.friendsCount : 0,
              hideActivityStatus: Boolean(rawExisting.hideActivityStatus),
              createdAt: rawExisting.createdAt,
              updatedAt: rawExisting.updatedAt,
            };
            setOwnProfile(resultProfile);
            writeCachedProfile(resultProfile);
            setProfileStatus('ready');
            setProfileError(null);
            setFirestorePermissionError(null);
          } else {
            const rawName =
              pending?.displayName?.trim() ||
              fbUser.displayName?.trim() ||
              fbUser.email?.split('@')[0] ||
              (fbUser.phoneNumber ? `Member ${fbUser.phoneNumber.slice(-4)}` : 'NEXORA Member');
            const fallbackBase =
              (fbUser.email?.split('@')[0] ||
                (fbUser.phoneNumber ? `u${fbUser.phoneNumber.slice(-6)}` : rawName)) +
              '_' +
              fbUser.uid.slice(0, 4);
            let username = pending?.username
              ? sanitizeUsername(pending.username, fbUser.uid)
              : sanitizeUsername(fallbackBase, fbUser.uid);

            // Best-effort uniqueness check without slowing down on failure
            try {
              const dupSnap = await getDocs(
                query(collection(db, 'profiles'), where('username', '==', username), limit(1))
              );
              if (!dupSnap.empty && dupSnap.docs[0].id !== fbUser.uid) {
                username = sanitizeUsername(
                  `${username.slice(0, 20)}_${fbUser.uid.slice(0, 4)}`,
                  fbUser.uid
                );
              }
            } catch {
              // Non-fatal
            }

            const newProfileBase: Profile = {
              uid: fbUser.uid,
              username,
              displayName: rawName.slice(0, 80),
              bio: '',
              location: '',
              website: '',
              photoURL: fbUser.photoURL || '',
              coverURL: '',
              isPrivate: false,
              isVerified: false,
              theme: 'purple',
              visibility: 'public',
              friendsListPrivacy: 'public',
              activityVisibility: 'friends',
              messagePrivacy: 'everyone',
              friendsCount: 0,
              hideActivityStatus: false,
            };

            await withTimeout(
              setDoc(profileRef, {
                ...newProfileBase,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }),
              8000,
              'Profile creation'
            );

            resultProfile = newProfileBase;
            setOwnProfile(newProfileBase);
            writeCachedProfile(newProfileBase);
            setProfileStatus('ready');
            setProfileError(null);
            setFirestorePermissionError(null);

            // Best-effort public username lookup reservation
            setDoc(doc(db, 'usernames', username), {
              uid: fbUser.uid,
              createdAt: serverTimestamp(),
            }).catch(() => {});

            if (pending?.displayName && !fbUser.displayName) {
              updateProfile(fbUser, { displayName: rawName.slice(0, 80) }).catch(() => {});
            }
          }
          pendingProfileRef.current = null;

          // Provision private user record in parallel/non-blocking fashion
          const userRef = doc(db, 'users', fbUser.uid);
          getDoc(userRef)
            .then((userSnap) => {
              if (!userSnap.exists()) {
                return setDoc(userRef, {
                  uid: fbUser.uid,
                  email: (fbUser.email || '').slice(0, 254),
                  language: 'en',
                  quietMode: false,
                  focusMode: false,
                  reducedMotion: false,
                  fontSize: 'md',
                  friendRequestPermission: 'everyone',
                  messagePrivacy: 'everyone',
                  notificationSound: true,
                  hiddenPostIds: [],
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              return undefined;
            })
            .catch((err) => handleFirestoreError(err, OperationType.WRITE, `users/${fbUser.uid}`));

          return resultProfile;
        } catch (err) {
          const parsed = formatFirestoreError(err);
          setProfileError(parsed.message);
          setProfileStatus((prev) => (prev === 'ready' ? 'ready' : 'error'));
          if (parsed.isPermissionDenied) {
            setFirestorePermissionError(parsed.message);
          }
          handleFirestoreError(err, OperationType.WRITE, `profiles/${fbUser.uid}`);
          return null;
        } finally {
          provisioningUidRef.current = null;
          if (provisioningPromiseRef.current?.uid === fbUser.uid) {
            provisioningPromiseRef.current = null;
          }
        }
      };

      const promise = run();
      provisioningPromiseRef.current = { uid: fbUser.uid, promise };
      return promise;
    },
    [writeCachedProfile]
  );

  const ensureMyProfile = useCallback(async (): Promise<Profile | null> => {
    const cur = auth.currentUser;
    if (!cur) return null;
    setProfileError(null);
    if (!ownProfile) setProfileStatus('loading');
    return provisionUserRecord(cur);
  }, [ownProfile, provisionUserRecord]);

  const saveMyProfilePatch = useCallback(
    async (patch: Partial<Profile>): Promise<Profile> => {
      const cur = auth.currentUser;
      if (!cur) throw new Error('You must be signed in to update your profile.');
      const profileRef = doc(db, 'profiles', cur.uid);
      const cleanPatch: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(patch)) {
        if (v !== undefined) cleanPatch[k] = v;
      }

      const fallbackName =
        (typeof cleanPatch.displayName === 'string' && cleanPatch.displayName.trim()) ||
        ownProfile?.displayName ||
        cur.displayName?.trim() ||
        cur.email?.split('@')[0] ||
        (cur.phoneNumber ? `Member ${cur.phoneNumber.slice(-4)}` : 'NEXORA Member');
      const fallbackUsername = sanitizeUsername(
        (typeof cleanPatch.username === 'string' && cleanPatch.username) ||
          ownProfile?.username ||
          cur.email?.split('@')[0] ||
          cur.uid,
        cur.uid
      );

      try {
        await withTimeout(
          updateDoc(profileRef, {
            ...cleanPatch,
            updatedAt: serverTimestamp(),
          }),
          8000,
          'Profile save'
        );
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
        if (code === 'not-found' || String(err).toLowerCase().includes('no document to update')) {
          const baseDoc: Profile = {
            uid: cur.uid,
            username: fallbackUsername,
            displayName: String(fallbackName).slice(0, 80),
            bio: ownProfile?.bio || '',
            location: ownProfile?.location || '',
            website: ownProfile?.website || '',
            photoURL: ownProfile?.photoURL || cur.photoURL || '',
            coverURL: ownProfile?.coverURL || '',
            isPrivate: ownProfile?.isPrivate ?? false,
            isVerified: ownProfile?.isVerified ?? false,
            theme: ownProfile?.theme || 'purple',
            visibility: ownProfile?.visibility || 'public',
            friendsListPrivacy: ownProfile?.friendsListPrivacy || 'public',
            activityVisibility: ownProfile?.activityVisibility || 'friends',
            messagePrivacy: ownProfile?.messagePrivacy || 'everyone',
            friendsCount: ownProfile?.friendsCount ?? 0,
            hideActivityStatus: ownProfile?.hideActivityStatus ?? false,
            ...patch,
          };
          await withTimeout(
            setDoc(profileRef, {
              ...baseDoc,
              uid: cur.uid,
              isVerified: Boolean(ownProfile?.isVerified ?? false),
              friendsCount: typeof ownProfile?.friendsCount === 'number' ? ownProfile.friendsCount : 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
            8000,
            'Profile creation'
          );
        } else {
          throw err;
        }
      }

      if (typeof cleanPatch.photoURL === 'string' || typeof cleanPatch.displayName === 'string') {
        const authPatch: { displayName?: string; photoURL?: string } = {};
        if (typeof cleanPatch.displayName === 'string' && cleanPatch.displayName.trim()) {
          authPatch.displayName = cleanPatch.displayName.trim().slice(0, 80);
        }
        if (typeof cleanPatch.photoURL === 'string') {
          const rawPhoto = cleanPatch.photoURL.trim();
          if (rawPhoto === '') {
            authPatch.photoURL = '';
          } else if (rawPhoto.startsWith('/')) {
            authPatch.photoURL = `${window.location.origin}${rawPhoto}`;
          } else if (isSafeUrl(rawPhoto) && rawPhoto.length <= 1800) {
            authPatch.photoURL = rawPhoto;
          }
        }
        if (Object.keys(authPatch).length > 0) {
          updateProfile(cur, authPatch).catch(() => {});
        }
      }

      const nextProfile: Profile = {
        uid: cur.uid,
        username: fallbackUsername,
        displayName: String(fallbackName).slice(0, 80),
        bio: ownProfile?.bio || '',
        education: ownProfile?.education || '',
        workplace: ownProfile?.workplace || '',
        hometown: ownProfile?.hometown || '',
        interests: ownProfile?.interests || [],
        location: ownProfile?.location || '',
        website: ownProfile?.website || '',
        socialLinks: ownProfile?.socialLinks,
        photoURL: ownProfile?.photoURL || cur.photoURL || '',
        coverURL: ownProfile?.coverURL || '',
        isPrivate: ownProfile?.isPrivate ?? false,
        isVerified: ownProfile?.isVerified ?? false,
        theme: ownProfile?.theme || 'purple',
        visibility: ownProfile?.visibility || 'public',
        friendsListPrivacy: ownProfile?.friendsListPrivacy || 'public',
        activityVisibility: ownProfile?.activityVisibility || 'friends',
        messagePrivacy: ownProfile?.messagePrivacy || 'everyone',
        pinnedPostId: ownProfile?.pinnedPostId || '',
        featuredPostIds: ownProfile?.featuredPostIds || [],
        highlights: ownProfile?.highlights || [],
        profileFrame: ownProfile?.profileFrame || 'none',
        profileTrack: ownProfile?.profileTrack ?? null,
        friendsCount: ownProfile?.friendsCount ?? 0,
        hideActivityStatus: ownProfile?.hideActivityStatus ?? false,
        ...patch,
      };
      setOwnProfile(nextProfile);
      writeCachedProfile(nextProfile);
      setProfileStatus('ready');
      setProfileError(null);
      setFirestorePermissionError(null);
      return nextProfile;
    },
    [ownProfile, writeCachedProfile]
  );

  const retryFirestore = useCallback(async (): Promise<Profile | null> => {
    setFirestorePermissionError(null);
    setProfileError(null);
    setFirestoreEpoch((e) => e + 1);
    if (auth.currentUser) {
      return provisionUserRecord(auth.currentUser);
    }
    return null;
  }, [provisionUserRecord]);

  // Firebase Auth listener — non-blocking for instant startup
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setEmailVerified(Boolean(fbUser?.emailVerified));
      // Unblock UI immediately instead of stalling on slow/failing Firestore roundtrips
      setAuthReady(true);

      if (fbUser) {
        const cached = readCachedProfile(fbUser.uid);
        if (cached) {
          setOwnProfile(cached);
          setProfileStatus('ready');
        } else {
          setOwnProfile(null);
          setProfileStatus('loading');
        }
        setProfileError(null);
        void provisionUserRecord(fbUser);
      } else {
        setOwnProfile(null);
        setProfileStatus('loading');
        setProfileError(null);
        setFirestorePermissionError(null);
        setMyPrivate(null);
        setProfilesList([]);
        setPeerProfiles({});
        fetchedPeerUidsRef.current.clear();
        setFriendships([]);
        setSentRequests([]);
        setReceivedRequests([]);
        setBlocks([]);
        setNotifications([]);
        setConversations([]);
        setBookmarks([]);
        setNotes([]);
        setTwoFactorConfig(null);
        setTwoFactorVerifiedThisSession(false);
      }
    });
    return unsub;
  }, [provisionUserRecord, readCachedProfile]);

  // Automatically retry profile sync when the device comes back online
  useEffect(() => {
    const handleOnline = () => {
      if (auth.currentUser && (profileStatus !== 'ready' || profileError)) {
        setProfileError(null);
        void provisionUserRecord(auth.currentUser);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [profileError, profileStatus, provisionUserRecord]);

  const uid = user?.uid || null;
  const isAdmin = Boolean(user && emailVerified && user.email === ADMIN_EMAIL);

  // Live Firestore subscriptions (gated on authReady && uid, lean limits for speed)
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubs: Array<() => void> = [];

    // Dedicated own-profile listener (1 doc — fast, never depends on collection list limit!)
    unsubs.push(
      onSnapshot(
        doc(db, 'profiles', uid),
        (snap) => {
          setFirestorePermissionError(null);
          if (snap.exists()) {
            const p = snap.data() as Profile;
            setOwnProfile(p);
            writeCachedProfile(p);
            setProfileStatus('ready');
            setProfileError(null);
          } else {
            setProfileStatus((prev) => (prev === 'error' ? 'error' : 'missing'));
          }
        },
        (err) => {
          const parsed = formatFirestoreError(err);
          setProfileError(parsed.message);
          setProfileStatus((prev) => (prev === 'ready' ? 'ready' : 'error'));
          handleFirestoreError(err, OperationType.GET, `profiles/${uid}`);
        }
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            setMyPrivate(snap.data() as UserPrivate);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'profiles'), limit(80)),
        (snap) => {
          setProfilesList(snap.docs.map((d) => d.data() as Profile));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'profiles')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'friendships'), limit(150)),
        (snap) => {
          setFriendships(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendshipDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'friendRequests'), where('fromUid', '==', uid), limit(50)),
        (snap) => {
          setSentRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'friendRequests'), where('toUid', '==', uid), limit(50)),
        (snap) => {
          setReceivedRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'blocks'), where('blockerUid', '==', uid), limit(50)),
        (snap) => {
          setBlocks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BlockDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'blocks')
      )
    );

    let notifInitialized = false;
    const seenNotifIds = new Set<string>();
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(40)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationDoc, 'id'>) }));
          items.sort((a, b) => {
            const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
            const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
            return bm - am;
          });
          if (notifInitialized) {
            const freshUnread = items.filter((n) => !n.isRead && !seenNotifIds.has(n.id));
            if (freshUnread.length > 0) {
              const latest = freshUnread[0];
              const actor = profilesMapRef.current[latest.actorUid];
              dispatchSmartAlert({
                notificationId: latest.id,
                dedupeKey: latest.dedupeKey || `notif:${latest.id}`,
                category: latest.category,
                kind: latest.kind,
                actorUid: latest.actorUid,
                actorName: actor?.displayName || latest.actorName || 'NEXORA Member',
                actorPhoto: actor?.photoURL || latest.actorPhoto,
                title: latest.title,
                body: latest.body,
                targetId: latest.targetId,
                actionUrl: latest.actionUrl,
              });
            }
          }
          for (const n of items) seenNotifIds.add(n.id);
          notifInitialized = true;
          setNotifications(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'bookmarks'), where('uid', '==', uid), limit(60)),
        (snap) => {
          setBookmarks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookmarkDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'bookmarks')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notes'), where('privacy', 'in', ['public', 'friends']), limit(40)),
        (snap) => {
          const now = Date.now();
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<NoteDoc, 'id'>) }))
            .filter((n) => n.expiresAtMs > now);
          setNotes(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notes')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'conversations'), where('members', 'array-contains', uid), limit(80)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConversationDoc, 'id'>) }));
          list.sort((a, b) => {
            const am = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
            const bm = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
            return bm - am;
          });
          setConversations(list);

          const nextMuted = new Set<string>();
          for (const conv of list) {
            if (Array.isArray(conv.mutedByUids) && conv.mutedByUids.includes(uid)) {
              nextMuted.add(conv.id);
            }
          }
          mutedConvIdsRef.current = nextMuted;

          // Real background Delivered Receipt acknowledgment when user is online & receives messages in unopened threads
          for (const conv of list) {
            if (conv.id === activeOpenConvIdRef.current) continue;
            const updatedMs = (conv.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
            const hasIncomingUnread =
              Boolean(conv.lastMessageSenderUid && conv.lastMessageSenderUid !== uid) &&
              ((conv.unreadByUid?.[uid] || 0) > 0 || updatedMs > (conv.lastReadMsByUid?.[uid] || 0));
            const ackKey = `${conv.id}__${updatedMs}`;
            if (!hasIncomingUnread || !updatedMs || ackedDeliveryKeysRef.current.has(ackKey)) continue;
            ackedDeliveryKeysRef.current.add(ackKey);
            getDocs(
              query(collection(db, 'conversations', conv.id, 'messages'), where('status', '==', 'sent'), limit(15))
            )
              .then((mSnap) => {
                mSnap.docs.forEach((mDoc) => {
                  const data = mDoc.data() as { senderUid?: string; deliveredToUids?: string[] };
                  if (data.senderUid && data.senderUid !== uid) {
                    updateDoc(mDoc.ref, {
                      status: 'delivered',
                      deliveredToUids: arrayUnion(uid),
                      deliveredAtMs: Date.now(),
                      updatedAt: serverTimestamp(),
                    }).catch(() => {});
                  }
                });
              })
              .catch(() => {});
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
      )
    );

    return () => {
      for (const u of unsubs) u();
    };
  }, [authReady, uid, firestoreEpoch, writeCachedProfile]);

  // Register current login device, listen for remote sign-out & 2FA config, and run scheduled queue dispatcher
  useEffect(() => {
    if (!authReady || !uid) return;
    const localDeviceId = getOrCreateLocalDeviceId();
    const deviceDocId = `dev_${localDeviceId}`;
    let deviceSignedInThisBoot = true;

    const registerDevice = async () => {
      const localSummary = getClientDeviceSummary();
      let serverSummary: {
        browser: string;
        os: string;
        deviceType: 'Mobile' | 'Tablet' | 'Desktop';
        label: string;
        networkMask: string;
      } | null = null;
      try {
        serverSummary = await fetchSecurityDeviceInfo();
      } catch {
        // Fallback cleanly to browser summary
      }
      const deviceDocRef = doc(db, 'userVault', uid, 'items', deviceDocId);
      const existingSnap = await getDoc(deviceDocRef).catch(() => null);
      const existingData = existingSnap?.exists()
        ? safeParseVaultJson<DeviceSessionPayload | null>(
            (existingSnap.data() as { payloadJson?: string }).payloadJson,
            null
          )
        : null;

      if (existingData?.revoked) {
        // User signed in fresh after a remote sign-out — restore active flag
        deviceSignedInThisBoot = true;
      }

      const payload: DeviceSessionPayload = {
        deviceId: localDeviceId,
        label: serverSummary?.label || localSummary.label,
        browser: serverSummary?.browser || localSummary.browser,
        os: serverSummary?.os || localSummary.os,
        deviceType: serverSummary?.deviceType || localSummary.deviceType,
        networkMask: serverSummary?.networkMask || 'Active Session',
        isPwa: localSummary.isPwa,
        lastActiveMs: Date.now(),
        revoked: false,
      };
      await setDoc(deviceDocRef, {
        uid,
        kind: 'security_device',
        title: payload.label.slice(0, 160),
        payloadJson: JSON.stringify(payload),
        createdAt: existingSnap?.exists() ? (existingSnap.data()?.createdAt || serverTimestamp()) : serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    };

    void registerDevice();

    const unsubDevice = onSnapshot(
      doc(db, 'userVault', uid, 'items', deviceDocId),
      (snap) => {
        if (!deviceSignedInThisBoot || !snap.exists()) return;
        const parsed = safeParseVaultJson<DeviceSessionPayload | null>(
          (snap.data() as { payloadJson?: string })?.payloadJson,
          null
        );
        if (parsed?.revoked) {
          deviceSignedInThisBoot = false;
          showToast('This device session was signed out remotely.', 'info');
          void signOut(auth);
        }
      },
      () => {}
    );

    const unsub2fa = onSnapshot(
      doc(db, 'userVault', uid, 'items', 'two_factor_config'),
      (snap) => {
        if (!snap.exists()) {
          setTwoFactorConfig(null);
          return;
        }
        const cfg = safeParseVaultJson<TwoFactorVaultConfig | null>(
          (snap.data() as { payloadJson?: string })?.payloadJson,
          null
        );
        setTwoFactorConfig(cfg);
        if (cfg?.enabled && Array.isArray(cfg.trustedDeviceIds) && cfg.trustedDeviceIds.includes(localDeviceId)) {
          setTwoFactorVerifiedThisSession(true);
        }
      },
      () => {}
    );

    const processDueSchedules = async () => {
      try {
        const snap = await getDocs(query(collection(db, 'userVault', uid, 'items'), limit(80)));
        const now = Date.now();
        for (const itemDoc of snap.docs) {
          const row = itemDoc.data() as { kind?: string; payloadJson?: string; title?: string };
          if (row.kind !== 'scheduled_post' && row.kind !== 'scheduled_message') continue;
          if (dispatchedScheduleIdsRef.current.has(itemDoc.id)) continue;

          if (row.kind === 'scheduled_post') {
            const p = safeParseVaultJson<ScheduledPostPayload | null>(row.payloadJson, null);
            if (!p || p.status !== 'scheduled' || p.scheduledAtMs > now) continue;
            dispatchedScheduleIdsRef.current.add(itemDoc.id);
            try {
              await addDoc(collection(db, 'posts'), {
                authorUid: uid,
                kind: p.mediaUrls?.length ? p.kind : 'text',
                caption: (p.caption || '').slice(0, 2200),
                mediaUrls: Array.isArray(p.mediaUrls) ? p.mediaUrls : [],
                filter: p.filter || 'none',
                location: (p.location || '').slice(0, 120),
                hashtags: Array.isArray(p.hashtags) ? p.hashtags.slice(0, 15) : [],
                mentions: Array.isArray(p.mentions) ? p.mentions.slice(0, 15) : [],
                musicTrack: p.musicTrack || null,
                privacy: p.privacy || 'public',
                isDraft: false,
                likesCount: 0,
                commentsCount: 0,
                repostsCount: 0,
                savesCount: 0,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              await updateDoc(itemDoc.ref, {
                payloadJson: JSON.stringify({ ...p, status: 'published' }),
                updatedAt: serverTimestamp(),
              });
              showToast('Scheduled post published!', 'success');
            } catch (err) {
              dispatchedScheduleIdsRef.current.delete(itemDoc.id);
              await updateDoc(itemDoc.ref, {
                payloadJson: JSON.stringify({
                  ...p,
                  status: 'failed',
                  errorText: err instanceof Error ? err.message : 'Publish failed',
                }),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          } else if (row.kind === 'scheduled_message') {
            const m = safeParseVaultJson<ScheduledMessagePayload | null>(row.payloadJson, null);
            if (!m || m.status !== 'scheduled' || m.scheduledAtMs > now || !m.conversationId) continue;
            dispatchedScheduleIdsRef.current.add(itemDoc.id);
            try {
              const convRef = doc(db, 'conversations', m.conversationId);
              const convSnap = await getDoc(convRef);
              const convMembers: string[] = Array.isArray(convSnap.data()?.members)
                ? (convSnap.data()!.members as string[])
                : [];
              await addDoc(collection(db, 'conversations', m.conversationId, 'messages'), {
                senderUid: uid,
                text: (m.text || '').slice(0, 2000),
                kind: 'text',
                status: 'sent',
                deliveredToUids: [],
                readByUids: [uid],
                isEdited: false,
                isDeleted: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              const unreadPatch: Record<string, unknown> = {};
              for (const memberId of convMembers) {
                if (memberId !== uid) unreadPatch[`unreadByUid.${memberId}`] = increment(1);
              }
              await updateDoc(convRef, {
                lastMessageText: (m.text || '').slice(0, 140),
                lastMessageSenderUid: uid,
                ...unreadPatch,
                updatedAt: serverTimestamp(),
              });
              await updateDoc(itemDoc.ref, {
                payloadJson: JSON.stringify({ ...m, status: 'sent' }),
                updatedAt: serverTimestamp(),
              });
              showToast('Scheduled message delivered!', 'success');
            } catch (err) {
              dispatchedScheduleIdsRef.current.delete(itemDoc.id);
              await updateDoc(itemDoc.ref, {
                payloadJson: JSON.stringify({
                  ...m,
                  status: 'failed',
                  errorText: err instanceof Error ? err.message : 'Send failed',
                }),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          }
        }
      } catch {
        // silent background poll error
      }
    };

    const bootTimer = window.setTimeout(() => void processDueSchedules(), 2500);
    const intervalId = window.setInterval(() => void processDueSchedules(), 25_000);

    return () => {
      unsubDevice();
      unsub2fa();
      window.clearTimeout(bootTimer);
      window.clearInterval(intervalId);
    };
  }, [authReady, showToast, uid]);

  // Foreground FCM push listener
  useEffect(() => {
    if (!authReady || !uid) return;
    let dispose: (() => void) | undefined;
    subscribeForegroundFcmMessages((payload) => {
      dispatchSmartAlert({
        dedupeKey:
          payload.dedupeKey ||
          (payload.conversationId ? `msg:${payload.conversationId}:${payload.body || ''}` : undefined),
        category: payload.category as NotificationCategoryId | undefined,
        kind: payload.kind || (payload.conversationId ? 'message' : 'general'),
        actorUid: payload.actorUid,
        actorName: payload.actorName || payload.title || 'NEXORA',
        actorPhoto: payload.actorPhoto,
        title: payload.title || 'NEXORA',
        body: payload.body || '',
        targetId: payload.targetId || payload.conversationId,
        actionUrl: payload.actionUrl,
      });
    }).then((unsub) => {
      dispose = unsub;
    });
    return () => {
      dispose?.();
    };
  }, [authReady, dispatchSmartAlert, uid]);

  const setActiveOpenConversationId = useCallback((convId: string | null) => {
    activeOpenConvIdRef.current = convId;
  }, []);

  const enableWebPush = useCallback(async (): Promise<{ enabled: boolean; reason?: string }> => {
    if (!uid) return { enabled: false, reason: 'Sign in required.' };
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission().catch(() => 'denied');
    }
    const res = await registerWebPushNotifications();
    if (res.enabled && res.token) {
      await updateDoc(doc(db, 'users', uid), {
        fcmTokens: arrayUnion(res.token),
        webPushEnabled: true,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      showToast('Push notifications enabled!', 'success');
    } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      showToast(
        res.reason ? `Browser alerts granted (${res.reason})` : 'Browser notifications enabled!',
        'info'
      );
    } else if (res.reason) {
      showToast(res.reason, 'info');
    }
    return { enabled: res.enabled, reason: res.reason };
  }, [showToast, uid]);

  const updateNotificationPreferences = useCallback(
    async (patch: Record<string, unknown>) => {
      if (!uid) return;
      try {
        if (myPrivateRef.current) {
          await updateDoc(doc(db, 'users', uid), { ...patch, updatedAt: serverTimestamp() });
        } else {
          await setDoc(
            doc(db, 'users', uid),
            {
              uid,
              email: (auth.currentUser?.email || '').slice(0, 254),
              language: 'en',
              quietMode: false,
              focusMode: false,
              ...patch,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
      } catch (err) {
        showToast(formatFirestoreError(err).message, 'error');
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [showToast, uid]
  );

  const profilesMap = useMemo(() => {
    const map: Record<string, Profile> = { ...peerProfiles };
    for (const p of profilesList) map[p.uid] = p;
    if (ownProfile) map[ownProfile.uid] = ownProfile;
    return map;
  }, [peerProfiles, profilesList, ownProfile]);

  const profilesMapRef = useRef(profilesMap);
  profilesMapRef.current = profilesMap;

  const ensureProfilesLoaded = useCallback(
    async (uids: string[]) => {
      const missing = Array.from(new Set(uids)).filter(
        (id) => Boolean(id) && !profilesMapRef.current[id] && !fetchedPeerUidsRef.current.has(id)
      );
      if (missing.length === 0) return;

      const cachedHits: Record<string, Profile> = {};
      const networkNeeded: string[] = [];
      for (const id of missing) {
        const cached = readCachedProfile(id);
        if (cached) {
          cachedHits[id] = cached;
          fetchedPeerUidsRef.current.add(id);
        } else {
          networkNeeded.push(id);
        }
      }
      if (Object.keys(cachedHits).length > 0) {
        setPeerProfiles((prev) => ({ ...prev, ...cachedHits }));
      }
      if (networkNeeded.length === 0) return;

      const loaded: Record<string, Profile> = {};
      await Promise.all(
        networkNeeded.slice(0, 30).map(async (targetUid) => {
          fetchedPeerUidsRef.current.add(targetUid);
          let inflight = inFlightProfilesRef.current.get(targetUid);
          if (!inflight) {
            inflight = getDoc(doc(db, 'profiles', targetUid))
              .then((snap) => (snap.exists() ? (snap.data() as Profile) : null))
              .catch(() => null)
              .finally(() => {
                inFlightProfilesRef.current.delete(targetUid);
              });
            inFlightProfilesRef.current.set(targetUid, inflight);
          }
          const profile = await inflight;
          if (profile) {
            loaded[targetUid] = profile;
            writeCachedProfile(profile);
          }
        })
      );
      if (Object.keys(loaded).length > 0) {
        setPeerProfiles((prev) => ({ ...prev, ...loaded }));
      }
    },
    [readCachedProfile, writeCachedProfile]
  );

  useEffect(() => {
    if (!uid) return;
    const candidateUids = new Set<string>();
    for (const c of conversations) {
      for (const m of c.members || []) {
        if (m !== uid) candidateUids.add(m);
      }
    }
    for (const f of friendships) {
      if (f.uid1 !== uid) candidateUids.add(f.uid1);
      if (f.uid2 !== uid) candidateUids.add(f.uid2);
    }
    for (const r of sentRequests) candidateUids.add(r.toUid);
    for (const r of receivedRequests) candidateUids.add(r.fromUid);
    for (const n of notifications) {
      if (n.actorUid && n.actorUid !== uid) candidateUids.add(n.actorUid);
    }
    if (candidateUids.size > 0) {
      void ensureProfilesLoaded(Array.from(candidateUids));
    }
  }, [uid, conversations, friendships, sentRequests, receivedRequests, notifications, ensureProfilesLoaded]);

  const myProfile = uid ? ownProfile || profilesMap[uid] || null : null;

  const triggerTestNotification = useCallback(
    (category: NotificationCategoryId = 'messages') => {
      const catMeta = getCategoryMeta(category);
      dispatchSmartAlert({
        category,
        kind: category,
        actorUid: uid || 'preview',
        actorName: myProfile?.displayName || 'NEXORA Smart Alerts',
        actorPhoto: myProfile?.photoURL,
        title: `${catMeta.label} Preview`,
        body: `This is a live preview of your ${catMeta.label.toLowerCase()} sound, banner layout, and tap-to-open behavior.`,
        actionUrl: '/?view=notification_settings',
        skipActiveConvCheck: true,
        forcePreview: true,
      });
    },
    [dispatchSmartAlert, myProfile?.displayName, myProfile?.photoURL, uid]
  );

  const friendRequests = useMemo(() => {
    const map = new Map<string, FriendRequestDoc>();
    for (const r of sentRequests) map.set(r.id, r);
    for (const r of receivedRequests) map.set(r.id, r);
    return Array.from(map.values());
  }, [sentRequests, receivedRequests]);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const unreadMessagesCount = useMemo(() => {
    if (!uid) return 0;
    let total = 0;
    for (const conv of conversations) {
      const hidden = Array.isArray(conv.hiddenForUids) && conv.hiddenForUids.includes(uid);
      const archived = Array.isArray(conv.archivedByUids) && conv.archivedByUids.includes(uid);
      const muted = Array.isArray(conv.mutedByUids) && conv.mutedByUids.includes(uid);
      if (hidden || archived || muted) continue;
      const count = conv.unreadByUid?.[uid];
      if (typeof count === 'number' && count > 0) {
        total += count;
      } else if (conv.lastMessageSenderUid && conv.lastMessageSenderUid !== uid) {
        const updatedMs = (conv.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        const lastReadMs = conv.lastReadMsByUid?.[uid] || 0;
        if (updatedMs > lastReadMs && conv.lastMessageText) {
          total += 1;
        }
      }
    }
    return total;
  }, [conversations, uid]);

  // WebRTC cleanup helper
  const cleanupCallMedia = useCallback(() => {
    stopCallAudio();
    if (ringTimeoutRef.current) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    pendingIceRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
  }, []);

  // Load dynamic ICE / TURN servers once signed in
  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    fetchWebRtcIceServers()
      .then((res) => {
        if (active && Array.isArray(res.iceServers) && res.iceServers.length > 0) {
          iceServersRef.current = res.iceServers;
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authReady, user]);

  // Call duration timer ONLY increments when actual WebRTC connection is established
  useEffect(() => {
    if (!activeCall || activeCall.phase !== 'connected') return;
    const t = window.setInterval(() => {
      setActiveCall((prev) => (prev && prev.phase === 'connected' ? { ...prev, durationSeconds: prev.durationSeconds + 1 } : prev));
    }, 1000);
    return () => window.clearInterval(t);
  }, [activeCall?.phase]);

  // Synchronized Call Ringtones & Outgoing Ringback Playback
  useEffect(() => {
    if (!activeCall) {
      stopCallAudio();
      return;
    }
    if (activeCall.direction === 'incoming' && activeCall.phase === 'ringing') {
      startIncomingRingtone(activeCall.mode, {
        enabled: myPrivate?.callRingtoneEnabled !== false,
        quietMode: Boolean(myPrivate?.quietMode),
        volume: typeof myPrivate?.soundVolume === 'number' ? myPrivate.soundVolume : 0.85,
        voiceRingtone: myPrivate?.ringtoneVoice || 'aurora',
        videoRingtone: myPrivate?.ringtoneVideo || 'cinema',
        customRingtoneUrl: myPrivate?.customRingtoneUrl,
      });
    } else if (
      activeCall.direction === 'outgoing' &&
      (activeCall.phase === 'calling' || activeCall.phase === 'ringing')
    ) {
      startOutgoingRingback({
        enabled: myPrivate?.outgoingToneEnabled !== false,
        quietMode: Boolean(myPrivate?.quietMode),
        volume: typeof myPrivate?.soundVolume === 'number' ? myPrivate.soundVolume : 0.75,
        outgoingTone: myPrivate?.outgoingTone || 'us_ringback',
      });
    } else {
      stopCallAudio();
    }
    return () => {
      stopCallAudio();
    };
  }, [
    activeCall?.callId,
    activeCall?.phase,
    activeCall?.direction,
    activeCall?.mode,
    myPrivate?.callRingtoneEnabled,
    myPrivate?.outgoingToneEnabled,
    myPrivate?.quietMode,
    myPrivate?.soundVolume,
    myPrivate?.ringtoneVoice,
    myPrivate?.ringtoneVideo,
    myPrivate?.outgoingTone,
    myPrivate?.customRingtoneUrl,
  ]);

  // Resilient Firestore call status watcher (handles dropped WS packets & calling -> ringing acks)
  useEffect(() => {
    const callId = activeCall?.callId;
    if (!callId) return;
    const unsub = onSnapshot(
      doc(db, 'calls', callId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as { status?: string };
        const current = activeCallRef.current;
        if (!current || current.callId !== callId) return;
        if (data.status === 'ringing' && current.direction === 'outgoing' && current.phase === 'calling') {
          setActiveCall((prev) =>
            prev && prev.callId === callId && prev.phase === 'calling'
              ? { ...prev, phase: 'ringing', statusNote: undefined }
              : prev
          );
          return;
        }
        if (
          data.status === 'ended' ||
          data.status === 'declined' ||
          data.status === 'rejected' ||
          data.status === 'missed'
        ) {
          cleanupCallMedia();
          setActiveCall(null);
        }
      },
      () => {}
    );
    return unsub;
  }, [activeCall?.callId, cleanupCallMedia]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const createPeerConnection = useCallback(
    (callId: string, peerUid: string) => {
      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const remote = new MediaStream();
      remoteStreamRef.current = remote;
      setRemoteStream(remote);

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => {
          remote.addTrack(track);
        });
        setRemoteStream(new MediaStream(remote.getTracks()));
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'call:ice',
            callId,
            toUid: peerUid,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      const handleState = () => {
        const state = pc.connectionState || pc.iceConnectionState;
        if (state === 'connected' || pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          setActiveCall((prev) => (prev && prev.callId === callId ? { ...prev, phase: 'connected', statusNote: undefined } : prev));
          updateDoc(doc(db, 'calls', callId), {
            status: 'connected',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        } else if (state === 'disconnected') {
          setActiveCall((prev) => (prev && prev.callId === callId ? { ...prev, phase: 'reconnecting', statusNote: 'Reconnecting media...' } : prev));
        } else if (state === 'failed' || state === 'closed') {
          setActiveCall((prev) => (prev && prev.callId === callId ? { ...prev, phase: 'ended', statusNote: 'Connection closed' } : prev));
        }
      };

      pc.onconnectionstatechange = handleState;
      pc.oniceconnectionstatechange = handleState;
      pcRef.current = pc;
      return pc;
    },
    [sendWs]
  );

  // Real WebSocket connection for Presence, Typing, & WebRTC Call Signaling
  useEffect(() => {
    if (!authReady || !user) return;
    let disposed = false;

    const connect = async () => {
      if (disposed) return;
      try {
        const token = await user.getIdToken();
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        wsRef.current = ws;

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'auth',
              token,
              hideActivity: Boolean(myProfile?.hideActivityStatus),
            })
          );
        };

        ws.onmessage = async (event) => {
          try {
            const msg = JSON.parse(event.data as string) as Record<string, unknown>;
            const type = String(msg.type || '');

            if (type === 'auth:ok' || type === 'presence:update') {
              setWsConnected(true);
              if (Array.isArray(msg.onlineUids)) {
                setOnlineUids(new Set(msg.onlineUids as string[]));
              }
              if (msg.lastSeen && typeof msg.lastSeen === 'object') {
                setLastSeenMap(msg.lastSeen as Record<string, number>);
              }
              return;
            }

            if (type === 'typing') {
              const convId = String(msg.conversationId || '');
              const fromUid = String(msg.fromUid || '');
              const isTyping = Boolean(msg.isTyping);
              if (!convId || !fromUid) return;
              setTypingByConv((prev) => {
                const list = new Set(prev[convId] || []);
                if (isTyping) list.add(fromUid);
                else list.delete(fromUid);
                return { ...prev, [convId]: Array.from(list) };
              });
              return;
            }

            if (type === 'message:notify') {
              const convId = String(msg.conversationId || '');
              const senderName = String(msg.senderName || 'New message');
              const previewText = String(msg.previewText || 'Sent you a message');
              const fromUid = String(msg.fromUid || '');
              const senderPhoto = String(msg.senderPhoto || profilesMapRef.current[fromUid]?.photoURL || '');
              const dedupeKey = String(msg.dedupeKey || (convId ? `msg:${convId}:${previewText}` : ''));
              dispatchSmartAlert({
                dedupeKey: dedupeKey || undefined,
                category: 'messages',
                kind: 'message',
                actorUid: fromUid,
                actorName: senderName,
                actorPhoto: senderPhoto || undefined,
                title: senderName,
                body: previewText,
                targetId: convId,
                actionUrl: String(msg.actionUrl || `/?view=message&convId=${encodeURIComponent(convId)}`),
              });
              return;
            }

            if (type === 'app:notify') {
              const cat = mapKindToCategory(
                String(msg.kind || ''),
                msg.category as NotificationCategoryId | undefined
              );
              const actorUid = String(msg.actorUid || '');
              const actorName = String(msg.actorName || profilesMapRef.current[actorUid]?.displayName || 'NEXORA Member');
              const actorPhoto = String(msg.actorPhoto || profilesMapRef.current[actorUid]?.photoURL || '');
              const notificationId = String(msg.notificationId || '');
              dispatchSmartAlert({
                notificationId: notificationId || undefined,
                dedupeKey: String(msg.dedupeKey || (notificationId ? `notif:${notificationId}` : '')),
                category: cat,
                kind: String(msg.kind || cat),
                actorUid,
                actorName,
                actorPhoto: actorPhoto || undefined,
                title: String(msg.title || 'NEXORA'),
                body: String(msg.body || ''),
                targetId: String(msg.targetId || ''),
                actionUrl: String(msg.actionUrl || '/?view=notifications'),
              });
              return;
            }

            if (type === 'call:ring') {
              const callId = String(msg.callId || '');
              const fromUid = String(msg.fromUid || '');
              const expiresAtMs = Number(msg.expiresAtMs || 0);
              if (expiresAtMs > 0 && expiresAtMs <= Date.now()) {
                return;
              }
              if (activeCallRef.current) {
                if (activeCallRef.current.callId !== callId) {
                  sendWs({ type: 'call:decline', callId, toUid: fromUid });
                }
                return;
              }
              const peer = profilesMapRef.current[fromUid];
              setActiveCall({
                callId,
                peerUid: fromUid,
                peerName: String(msg.callerName || peer?.displayName || 'NEXORA User'),
                peerPhoto: String(msg.callerPhoto || peer?.photoURL || ''),
                mode: msg.mode === 'video' ? 'video' : 'audio',
                direction: 'incoming',
                phase: 'ringing',
                durationSeconds: 0,
                isMuted: false,
                isCameraOff: msg.mode !== 'video',
                isSpeakerOn: true,
                isScreenSharing: false,
                facingMode: 'user',
                minimized: false,
                expiresAtMs: expiresAtMs || undefined,
              });
              // Acknowledge delivery so caller transitions from "Calling..." -> "Ringing..."
              sendWs({ type: 'call:ringing-ack', callId, toUid: fromUid });
              if (callId) {
                updateDoc(doc(db, 'calls', callId), {
                  status: 'ringing',
                  ringingAtMs: Date.now(),
                  updatedAt: serverTimestamp(),
                }).catch(() => {});
              }
              return;
            }

            if (type === 'call:queued') {
              const callId = String(msg.callId || '');
              const current = activeCallRef.current;
              if (current?.callId === callId && current.phase === 'calling') {
                setActiveCall((prev) =>
                  prev && prev.callId === callId
                    ? { ...prev, statusNote: 'Waiting for peer connection...' }
                    : prev
                );
              }
              return;
            }

            if (type === 'call:ringing-ack') {
              const callId = String(msg.callId || '');
              const current = activeCallRef.current;
              if (current?.callId === callId && current.direction === 'outgoing' && current.phase === 'calling') {
                setActiveCall((prev) =>
                  prev && prev.callId === callId ? { ...prev, phase: 'ringing', statusNote: undefined } : prev
                );
              }
              return;
            }

            if (type === 'call:unavailable') {
              // Preserve calling invitation gracefully until timeout
              return;
            }

            if (type === 'call:accept') {
              const current = activeCallRef.current;
              if (!current || current.callId !== String(msg.callId || '')) return;
              if (ringTimeoutRef.current) {
                window.clearTimeout(ringTimeoutRef.current);
                ringTimeoutRef.current = null;
              }
              setActiveCall((prev) => (prev ? { ...prev, phase: 'connecting' } : null));
              const pc = pcRef.current;
              if (pc) {
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                sendWs({ type: 'call:offer', callId: current.callId, toUid: current.peerUid, sdp: offer });
              }
              return;
            }

            if (type === 'call:offer') {
              const current = activeCallRef.current;
              const callId = String(msg.callId || '');
              const fromUid = String(msg.fromUid || '');
              if (!current || current.callId !== callId) return;
              const pc = pcRef.current || createPeerConnection(callId, fromUid);
              await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
              for (const cand of pendingIceRef.current) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
              pendingIceRef.current = [];
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendWs({ type: 'call:answer', callId, toUid: fromUid, sdp: answer });
              return;
            }

            if (type === 'call:answer') {
              const pc = pcRef.current;
              if (pc && msg.sdp) {
                await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
                for (const cand of pendingIceRef.current) {
                  await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                }
                pendingIceRef.current = [];
              }
              return;
            }

            if (type === 'call:ice') {
              const cand = msg.candidate as RTCIceCandidateInit | undefined;
              if (!cand) return;
              const pc = pcRef.current;
              if (pc && pc.remoteDescription) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              } else {
                pendingIceRef.current.push(cand);
              }
              return;
            }

            if (type === 'call:upgrade-video') {
              setActiveCall((prev) => (prev ? { ...prev, mode: 'video', statusNote: 'Switched to video call' } : null));
              return;
            }

            if (type === 'call:decline' || type === 'call:reject' || type === 'call:end') {
              const callId = String(msg.callId || '');
              if (activeCallRef.current?.callId === callId) {
                cleanupCallMedia();
                setActiveCall(null);
                showToast(
                  type === 'call:decline' || type === 'call:reject' ? 'Call declined.' : 'Call ended.',
                  'info'
                );
              }
            }
          } catch {
            // ignore bad message
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (!disposed) {
            reconnectTimerRef.current = window.setTimeout(connect, 3000);
          }
        };
      } catch {
        if (!disposed) {
          reconnectTimerRef.current = window.setTimeout(connect, 4000);
        }
      }
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [authReady, user, cleanupCallMedia, createPeerConnection, sendWs, showToast]);

  // Firestore active incoming call listener (recovers calls received while offline / reconnecting)
  useEffect(() => {
    if (!authReady || !user) return;
    const callsQuery = query(
      collection(db, 'calls'),
      where('participants', 'array-contains', user.uid),
      limit(20)
    );
    const unsub = onSnapshot(
      callsQuery,
      (snap) => {
        const now = Date.now();
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added' && change.type !== 'modified') return;
          const d = change.doc.data() as {
            callerUid?: string;
            calleeUid?: string;
            mode?: 'audio' | 'video';
            status?: string;
            expiresAtMs?: number;
            callerName?: string;
            callerPhoto?: string;
          };
          if (d.calleeUid !== user.uid) return;
          if (d.status !== 'calling' && d.status !== 'ringing') return;
          if (typeof d.expiresAtMs === 'number' && d.expiresAtMs <= now) return;
          if (activeCallRef.current) return;

          const callerUid = d.callerUid || '';
          const peer = profilesMapRef.current[callerUid];
          setActiveCall({
            callId: change.doc.id,
            peerUid: callerUid,
            peerName: d.callerName || peer?.displayName || 'NEXORA User',
            peerPhoto: d.callerPhoto || peer?.photoURL || '',
            mode: d.mode === 'video' ? 'video' : 'audio',
            direction: 'incoming',
            phase: 'ringing',
            durationSeconds: 0,
            isMuted: false,
            isCameraOff: d.mode !== 'video',
            isSpeakerOn: true,
            isScreenSharing: false,
            facingMode: 'user',
            minimized: false,
            expiresAtMs: d.expiresAtMs,
          });
          sendWs({ type: 'call:ringing-ack', callId: change.doc.id, toUid: callerUid });
          if (d.status === 'calling') {
            updateDoc(doc(db, 'calls', change.doc.id), {
              status: 'ringing',
              ringingAtMs: Date.now(),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        });
      },
      () => {}
    );
    return unsub;
  }, [authReady, user, sendWs]);

  // Global music preview controller
  const stopTrackPreview = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsTrackPlaying(false);
    setPlayingTrack(null);
  }, []);

  const playTrackPreview = useCallback(
    (track: MusicTrack) => {
      if (!track.previewUrl) {
        showToast('Preview unavailable for this track in your region.', 'info');
        return;
      }
      if (!audioRef.current) {
        audioRef.current = new Audio();
        audioRef.current.onended = () => setIsTrackPlaying(false);
        audioRef.current.onerror = () => {
          setIsTrackPlaying(false);
          showToast('Unable to play audio preview.', 'error');
        };
      }
      if (playingTrack?.trackId === track.trackId && isTrackPlaying) {
        audioRef.current.pause();
        setIsTrackPlaying(false);
        return;
      }
      audioRef.current.src = track.previewUrl;
      audioRef.current.play().then(() => {
        setPlayingTrack(track);
        setIsTrackPlaying(true);
        if (user) {
          const favId = `${user.uid}__recent_${track.trackId}`.slice(0, 150);
          setDoc(doc(db, 'musicFavorites', favId), {
            uid: user.uid,
            trackId: track.trackId,
            title: track.title.slice(0, 160),
            artist: track.artist.slice(0, 160),
            artworkUrl: (track.artworkUrl || '').slice(0, 500),
            previewUrl: (track.previewUrl || '').slice(0, 500),
            region: (track.region || 'global').slice(0, 40),
            kind: 'recent',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }).catch(() => {
        showToast('Playback blocked by browser. Tap play again.', 'info');
      });
    },
    [isTrackPlaying, playingTrack?.trackId, showToast, user]
  );

  // WebRTC call actions
  const startCall = useCallback(
    async (peerUid: string, mode: 'audio' | 'video') => {
      if (!user || !uid || peerUid === uid) return;
      if (activeCallRef.current) {
        showToast('You are already in a call.', 'info');
        return;
      }
      if (blocks.some((b) => b.blockedUid === peerUid && b.kind === 'block')) {
        showToast('Unblock this user before calling.', 'info');
        return;
      }
      await ensureProfilesLoaded([peerUid]);
      const peer = profilesMapRef.current[peerUid];
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: mode === 'video' ? { facingMode: 'user' } : false,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);

        const expiresAtMs = Date.now() + 45_000;
        const callerDisplayName = (myProfile?.displayName || user.displayName || 'NEXORA Member').slice(0, 80);
        const callerAvatarUrl = (myProfile?.photoURL || user.photoURL || '').slice(0, 1500);

        const callRef = await addDoc(collection(db, 'calls'), {
          callerUid: uid,
          calleeUid: peerUid,
          participants: [uid, peerUid],
          mode,
          status: 'calling',
          durationSeconds: 0,
          expiresAtMs,
          callerName: callerDisplayName,
          callerPhoto: callerAvatarUrl,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const pc = createPeerConnection(callRef.id, peerUid);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        setActiveCall({
          callId: callRef.id,
          peerUid,
          peerName: peer?.displayName || 'NEXORA Friend',
          peerPhoto: peer?.photoURL,
          mode,
          direction: 'outgoing',
          phase: 'calling',
          durationSeconds: 0,
          isMuted: false,
          isCameraOff: mode !== 'video',
          isSpeakerOn: true,
          isScreenSharing: false,
          facingMode: 'user',
          minimized: false,
          expiresAtMs,
        });

        sendWs({
          type: 'call:ring',
          callId: callRef.id,
          toUid: peerUid,
          mode,
          callerName: callerDisplayName,
          callerPhoto: callerAvatarUrl,
          expiresAtMs,
        });

        // Also register invitation via REST for offline reconnect delivery & high-priority FCM wakeup
        inviteCallPeer({
          callId: callRef.id,
          calleeUid: peerUid,
          mode,
          callerName: callerDisplayName,
          callerPhoto: callerAvatarUrl,
          expiresAtMs,
        }).then((invRes) => {
          const cur = activeCallRef.current;
          if (!cur || cur.callId !== callRef.id) return;
          if (!invRes.calleeOnline && cur.phase === 'calling') {
            setActiveCall((prev) =>
              prev && prev.callId === callRef.id && prev.phase === 'calling'
                ? {
                    ...prev,
                    statusNote: invRes.fcmSentCount > 0 ? 'Push sent · Waiting for answer...' : 'Peer offline · Waiting to connect...',
                  }
                : prev
            );
          }
        }).catch(() => {});

        if (ringTimeoutRef.current) window.clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = window.setTimeout(() => {
          const curCall = activeCallRef.current;
          if (
            !curCall ||
            curCall.callId !== callRef.id ||
            (curCall.phase !== 'calling' && curCall.phase !== 'ringing')
          ) {
            return;
          }
          sendWs({ type: 'call:end', callId: callRef.id, toUid: peerUid });
          updateDoc(doc(db, 'calls', callRef.id), {
            status: 'missed',
            durationSeconds: 0,
            endedAtMs: Date.now(),
            mode,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
          addDoc(collection(db, 'notifications'), {
            recipientUid: peerUid,
            actorUid: uid,
            kind: 'missed_call',
            title: `Missed ${mode} call`,
            body: `You missed a ${mode} call from ${callerDisplayName}.`,
            targetId: callRef.id.slice(0, 128),
            isRead: false,
            createdAt: serverTimestamp(),
          }).catch(() => {});
          cleanupCallMedia();
          setActiveCall(null);
          showToast('No answer (missed call logged).', 'info');
        }, 45000);
      } catch (err) {
        cleanupCallMedia();
        showToast(
          err instanceof Error ? `Camera/Microphone error: ${err.message}` : 'Unable to start call.',
          'error'
        );
      }
    },
    [blocks, cleanupCallMedia, createPeerConnection, ensureProfilesLoaded, myProfile, sendWs, showToast, uid, user]
  );

  const acceptCall = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current || !uid) return;
    stopCallAudio();
    if (ringTimeoutRef.current) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: current.mode === 'video' ? { facingMode: 'user' } : false,
      });
      localStreamRef.current = stream;
      setLocalStream(stream);
      const pc = createPeerConnection(current.callId, current.peerUid);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      setActiveCall((prev) => (prev ? { ...prev, phase: 'connecting' } : null));
      sendWs({ type: 'call:accept', callId: current.callId, toUid: current.peerUid });
      updateDoc(doc(db, 'calls', current.callId), {
        answeredAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to access microphone/camera.', 'error');
      const cur = activeCallRef.current;
      if (cur) {
        sendWs({ type: 'call:decline', callId: cur.callId, toUid: cur.peerUid });
        updateDoc(doc(db, 'calls', cur.callId), {
          status: 'rejected',
          endedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        cleanupCallMedia();
        setActiveCall(null);
      }
    }
  }, [cleanupCallMedia, createPeerConnection, sendWs, showToast, uid]);

  const endCall = useCallback(
    async (reason: 'ended' | 'missed' | 'declined' | 'rejected' = 'ended') => {
      const current = activeCallRef.current;
      if (!current) return;
      stopCallAudio();
      if (ringTimeoutRef.current) {
        window.clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = null;
      }
      sendWs({
        type: reason === 'declined' || reason === 'rejected' ? 'call:decline' : 'call:end',
        callId: current.callId,
        toUid: current.peerUid,
      });
      const finalStatus =
        current.phase === 'connected'
          ? 'ended'
          : reason === 'rejected'
          ? 'rejected'
          : reason === 'declined'
          ? 'declined'
          : 'missed';
      updateDoc(doc(db, 'calls', current.callId), {
        status: finalStatus,
        durationSeconds: current.durationSeconds,
        endedAtMs: Date.now(),
        mode: current.mode,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      if (
        finalStatus === 'missed' &&
        current.direction === 'outgoing' &&
        uid &&
        current.peerUid &&
        current.peerUid !== uid
      ) {
        addDoc(collection(db, 'notifications'), {
          recipientUid: current.peerUid,
          actorUid: uid,
          kind: 'missed_call',
          title: `Missed ${current.mode} call`,
          body: `You missed a ${current.mode} call from ${myProfile?.displayName || 'a NEXORA member'}.`,
          targetId: current.callId.slice(0, 128),
          isRead: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
      cleanupCallMedia();
      setActiveCall(null);
    },
    [cleanupCallMedia, myProfile?.displayName, sendWs, uid]
  );

  const declineCall = useCallback(async () => {
    await endCall('rejected');
  }, [endCall]);

  const toggleCallMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    setActiveCall((prev) => {
      if (!prev) return null;
      const next = !prev.isMuted;
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
      return { ...prev, isMuted: next };
    });
  }, []);

  const toggleCallCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    setActiveCall((prev) => {
      if (!prev) return null;
      const next = !prev.isCameraOff;
      stream.getVideoTracks().forEach((t) => {
        t.enabled = !next;
      });
      return { ...prev, isCameraOff: next };
    });
  }, []);

  const toggleCallSpeaker = useCallback(() => {
    setActiveCall((prev) => (prev ? { ...prev, isSpeakerOn: !prev.isSpeakerOn } : null));
  }, []);

  const switchCallCamera = useCallback(async () => {
    const current = activeCallRef.current;
    const pc = pcRef.current;
    if (!current || !pc || current.mode !== 'video') return;
    const nextFacing = current.facingMode === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: nextFacing } });
      const newTrack = newStream.getVideoTracks()[0];
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && newTrack) await sender.replaceTrack(newTrack);
      localStreamRef.current?.getVideoTracks().forEach((t) => t.stop());
      const audioTracks = localStreamRef.current?.getAudioTracks() || [];
      const merged = new MediaStream([...audioTracks, newTrack]);
      localStreamRef.current = merged;
      setLocalStream(merged);
      setActiveCall((prev) => (prev ? { ...prev, facingMode: nextFacing } : null));
    } catch {
      showToast('No secondary camera available on this device.', 'info');
    }
  }, [showToast]);

  const toggleScreenShare = useCallback(async () => {
    const current = activeCallRef.current;
    const pc = pcRef.current;
    if (!current || !pc) return;
    if (current.isScreenSharing) {
      const camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: current.facingMode } }).catch(() => null);
      const camTrack = camStream?.getVideoTracks()[0];
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && camTrack) await sender.replaceTrack(camTrack);
      const audioTracks = localStreamRef.current?.getAudioTracks() || [];
      localStreamRef.current = new MediaStream(camTrack ? [...audioTracks, camTrack] : audioTracks);
      setLocalStream(localStreamRef.current);
      setActiveCall((prev) => (prev ? { ...prev, isScreenSharing: false } : null));
      return;
    }
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = screenStream.getVideoTracks()[0];
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) await sender.replaceTrack(screenTrack);
      else pc.addTrack(screenTrack, screenStream);
      screenTrack.onended = () => {
        setActiveCall((prev) => (prev ? { ...prev, isScreenSharing: false } : null));
      };
      setActiveCall((prev) => (prev ? { ...prev, mode: 'video', isScreenSharing: true, isCameraOff: false } : null));
    } catch {
      showToast('Screen sharing was cancelled or is unsupported.', 'info');
    }
  }, [showToast]);

  const upgradeCallToVideo = useCallback(async () => {
    const current = activeCallRef.current;
    const pc = pcRef.current;
    if (!current || !pc || current.mode === 'video') return;
    try {
      const vidStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      const vidTrack = vidStream.getVideoTracks()[0];
      const audioTracks = localStreamRef.current?.getAudioTracks() || [];
      const merged = new MediaStream([...audioTracks, vidTrack]);
      localStreamRef.current = merged;
      setLocalStream(merged);
      pc.addTrack(vidTrack, merged);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendWs({ type: 'call:upgrade-video', callId: current.callId, toUid: current.peerUid });
      sendWs({ type: 'call:offer', callId: current.callId, toUid: current.peerUid, sdp: offer });
      setActiveCall((prev) => (prev ? { ...prev, mode: 'video', isCameraOff: false } : null));
    } catch {
      showToast('Could not enable camera for video call.', 'error');
    }
  }, [sendWs, showToast]);

  const setCallMinimized = useCallback((minimized: boolean) => {
    setActiveCall((prev) => (prev ? { ...prev, minimized } : null));
  }, []);

  // Auth helpers
  const setPendingSignupProfile = useCallback(
    (data: { displayName?: string; username?: string } | null) => {
      pendingProfileRef.current = data;
    },
    []
  );

  const checkUsernameAvailable = useCallback(
    async (
      raw: string
    ): Promise<{ available: boolean; normalized: string; reason?: string; unchecked?: boolean }> => {
      const normalized = raw.trim().toLowerCase();
      if (normalized.length < 3) {
        return { available: false, normalized, reason: 'Use at least 3 characters' };
      }
      if (normalized.length > 26) {
        return { available: false, normalized, reason: 'Maximum 26 characters' };
      }
      if (!/^[a-z0-9_.]+$/.test(normalized)) {
        return { available: false, normalized, reason: 'Only letters, numbers, _ and .' };
      }
      if (normalized.startsWith('.') || normalized.endsWith('.') || normalized.includes('..')) {
        return { available: false, normalized, reason: 'Cannot start/end with "." or use ".."' };
      }

      // 1. Check public usernames lookup doc (works both signed out & signed in)
      try {
        const resSnap = await getDoc(doc(db, 'usernames', normalized));
        if (resSnap.exists()) {
          const ownerUid = (resSnap.data() as { uid?: string })?.uid;
          if (!auth.currentUser || ownerUid !== auth.currentUser.uid) {
            return { available: false, normalized, reason: 'Username is already taken' };
          }
          return { available: true, normalized };
        }
      } catch {
        // Fallback below if usernames collection rule isn't deployed yet
      }

      // 2. If signed in, also verify against profiles collection
      if (auth.currentUser) {
        try {
          const snap = await getDocs(
            query(collection(db, 'profiles'), where('username', '==', normalized), limit(1))
          );
          if (!snap.empty && snap.docs[0].id !== auth.currentUser.uid) {
            return { available: false, normalized, reason: 'Username is already taken' };
          }
          return { available: true, normalized };
        } catch {
          return {
            available: true,
            normalized,
            unchecked: true,
            reason: 'Format valid — uniqueness checked on save',
          };
        }
      }

      return {
        available: true,
        normalized,
        unchecked: true,
        reason: 'Format valid — verified on sign-up',
      };
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      displayName: string;
      username: string;
    }): Promise<{ verificationSent: boolean }> => {
      const displayName = params.displayName.trim();
      if (displayName.length < 2) {
        throw new Error('Please enter your full name (at least 2 characters).');
      }
      const check = await checkUsernameAvailable(params.username);
      if (!check.available) {
        throw new Error(check.reason || 'Please choose a valid, available username.');
      }

      pendingProfileRef.current = { displayName, username: check.normalized };
      try {
        const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
        await updateProfile(cred.user, { displayName: displayName.slice(0, 80) });
        let verificationSent = false;
        try {
          await sendEmailVerification(cred.user);
          verificationSent = true;
        } catch (vErr) {
          console.warn('Could not send verification email automatically:', vErr);
        }
        return { verificationSent };
      } catch (err) {
        pendingProfileRef.current = null;
        throw err;
      }
    },
    [checkUsernameAvailable]
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    const clean = email.trim();
    if (!clean) throw new Error('Please enter your email address.');
    await sendPasswordResetEmail(auth, clean);
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    const cur = auth.currentUser;
    if (!cur) throw new Error('Sign in required.');
    await reload(cur);
    if (auth.currentUser?.emailVerified) {
      await auth.currentUser.getIdToken(true).catch(() => {});
      setEmailVerified(true);
      setUser(auth.currentUser);
      setAuthTick((t) => t + 1);
      showToast('Your email is already verified!', 'success');
      return;
    }
    try {
      await sendEmailVerification(cur, {
        url: window.location.origin,
        handleCodeInApp: false,
      });
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
      if (
        code === 'auth/unauthorized-continue-uri' ||
        code === 'auth/invalid-continue-uri' ||
        code === 'auth/missing-continue-uri'
      ) {
        await sendEmailVerification(cur);
      } else {
        throw err;
      }
    }
    showToast(
      `Verification email sent to ${cur.email || 'your inbox'}. Check Inbox & Spam.`,
      'success'
    );
  }, [showToast]);

  const refreshAuthUser = useCallback(async (): Promise<boolean> => {
    const cur = auth.currentUser;
    if (!cur) return false;
    await reload(cur);
    const verified = Boolean(auth.currentUser?.emailVerified);
    if (verified) {
      await auth.currentUser?.getIdToken(true).catch(() => {});
    }
    setEmailVerified(verified);
    setUser(auth.currentUser);
    setAuthTick((t) => t + 1);
    return verified;
  }, []);

  // Automatically re-check verification status when returning to NEXORA after clicking email link
  useEffect(() => {
    if (!user?.email || emailVerified) return;
    let lastCheckedAt = 0;
    const maybeRefresh = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastCheckedAt < 3000) return;
      lastCheckedAt = now;
      void refreshAuthUser().then((verified) => {
        if (verified) {
          showToast('Email verified successfully!', 'success');
        }
      }).catch(() => {});
    };
    window.addEventListener('focus', maybeRefresh);
    document.addEventListener('visibilitychange', maybeRefresh);
    return () => {
      window.removeEventListener('focus', maybeRefresh);
      document.removeEventListener('visibilitychange', maybeRefresh);
    };
  }, [emailVerified, refreshAuthUser, showToast, user?.email]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const cur = auth.currentUser;
      if (!cur || !cur.email) {
        throw new Error('Password change is only available for email & password accounts.');
      }
      if (newPassword.length < 8) {
        throw new Error('New password must be at least 8 characters long.');
      }
      const cred = EmailAuthProvider.credential(cur.email, currentPassword);
      await reauthenticateWithCredential(cur, cred);
      await updatePassword(cur, newPassword);
      showToast('Password updated successfully.', 'success');
    },
    [showToast]
  );

  const updatePrivateAccount = useCallback(
    async (isPrivate: boolean) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'profiles', uid), {
          isPrivate,
          visibility: isPrivate ? 'friends' : 'public',
          updatedAt: serverTimestamp(),
        });
        showToast(
          isPrivate ? 'Account set to Private.' : 'Account set to Public.',
          'success'
        );
      } catch (err) {
        showToast(formatFirestoreError(err).message, 'error');
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`);
      }
    },
    [showToast, uid]
  );

  const logout = useCallback(async () => {
    stopTrackPreview();
    if (activeCallRef.current) await endCall('ended');
    pendingProfileRef.current = null;
    await signOut(auth);
  }, [endCall, stopTrackPreview]);

  const sendTyping = useCallback(
    (conversationId: string, targetUids: string[], isTyping: boolean) => {
      sendWs({ type: 'typing', conversationId, targetUids, isTyping });
    },
    [sendWs]
  );

  const updatePresenceVisibility = useCallback(
    async (hide: boolean) => {
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'profiles', uid), {
          hideActivityStatus: hide,
          updatedAt: serverTimestamp(),
        });
        sendWs({ type: 'presence:visibility', hideActivity: hide });
        showToast(hide ? 'Activity status hidden.' : 'Activity status visible.', 'success');
      } catch (err) {
        showToast(formatFirestoreError(err).message, 'error');
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`);
      }
    },
    [sendWs, showToast, uid]
  );

  // Notification helper (writes to Firestore first, then sends real-time WS + optional FCM push)
  const createNotification = useCallback(
    async (
      recipientUid: string,
      kind: string,
      title: string,
      body = '',
      targetId = '',
      opts?: { actionUrl?: string; dedupeKey?: string }
    ) => {
      if (!uid || !recipientUid || recipientUid === uid) return;
      const category = mapKindToCategory(kind);
      const actorName = (ownProfile?.displayName || auth.currentUser?.displayName || 'NEXORA Member').slice(0, 80);
      const actorPhoto = (ownProfile?.photoURL || '').slice(0, 1500);
      const actionUrl = (
        opts?.actionUrl || buildNotificationActionUrl({ kind, targetId, actorUid: uid, category })
      ).slice(0, 300);
      const dedupeKey = (opts?.dedupeKey || `${category}:${uid}:${targetId || recipientUid}:${Math.floor(Date.now() / 5000)}`).slice(0, 160);

      try {
        const ref = await addDoc(collection(db, 'notifications'), {
          recipientUid,
          actorUid: uid,
          actorName,
          ...(actorPhoto ? { actorPhoto } : {}),
          kind: kind.slice(0, 40),
          category,
          title: title.slice(0, 120),
          body: body.slice(0, 500),
          targetId: targetId.slice(0, 128),
          dedupeKey,
          actionUrl,
          isRead: false,
          createdAt: serverTimestamp(),
        });

        // Relay instant WebSocket / FCM notification only after confirmed Firestore persistence
        void dispatchRichNotificationPush({
          recipientUid,
          category,
          kind: kind.slice(0, 40),
          title: title.slice(0, 120),
          body: body.slice(0, 500),
          actorName,
          actorPhoto,
          targetId: targetId.slice(0, 128),
          dedupeKey: `notif:${ref.id}`,
          actionUrl,
          notificationId: ref.id,
        }).catch(() => {});
      } catch {
        // non-blocking notification write
      }
    },
    [ownProfile?.displayName, ownProfile?.photoURL, uid]
  );

  // Friendship graph helpers (STRICTLY Facebook-style mutual friends — NO followers)
  const getFriendUids = useCallback(
    (targetUid: string): string[] => {
      const out: string[] = [];
      for (const f of friendships) {
        if (f.uid1 === targetUid) out.push(f.uid2);
        else if (f.uid2 === targetUid) out.push(f.uid1);
      }
      return out;
    },
    [friendships]
  );

  const getMutualFriendUids = useCallback(
    (targetUid: string): string[] => {
      if (!uid || targetUid === uid) return [];
      const mine = new Set(getFriendUids(uid));
      return getFriendUids(targetUid).filter((id) => mine.has(id));
    },
    [getFriendUids, uid]
  );

  const getFriendshipStatus = useCallback(
    (targetUid: string): FriendshipStatus => {
      if (!uid || targetUid === uid) return 'NONE';
      if (blocks.some((b) => b.blockedUid === targetUid && b.kind === 'block')) return 'BLOCKED';
      const [fid] = friendshipDocId(uid, targetUid);
      if (friendships.some((f) => f.id === fid)) return 'FRIENDS';
      if (friendRequests.some((r) => r.fromUid === uid && r.toUid === targetUid && r.status === 'pending')) {
        return 'REQUEST_SENT';
      }
      if (friendRequests.some((r) => r.fromUid === targetUid && r.toUid === uid && r.status === 'pending')) {
        return 'REQUEST_RECEIVED';
      }
      return 'NONE';
    },
    [blocks, friendRequests, friendships, uid]
  );

  const sendFriendRequest = useCallback(
    async (targetUid: string) => {
      if (!uid) return;
      if (targetUid === uid) {
        showToast('You cannot send a friend request to yourself.', 'info');
        return;
      }
      const current = getFriendshipStatus(targetUid);
      if (current === 'BLOCKED') {
        showToast('Unblock this user first to connect.', 'info');
        return;
      }
      if (current === 'FRIENDS') {
        showToast('You are already friends.', 'info');
        return;
      }
      if (current === 'REQUEST_SENT') {
        showToast('Friend request already sent.', 'info');
        return;
      }
      if (current === 'REQUEST_RECEIVED') {
        showToast('This member already sent you a friend request — tap Accept Request.', 'info');
        return;
      }

      const reqId = `${uid}__${targetUid}`;
      const reverseReqId = `${targetUid}__${uid}`;
      const [fid] = friendshipDocId(uid, targetUid);
      try {
        const [fSnap, outSnap, inSnap] = await Promise.all([
          getDoc(doc(db, 'friendships', fid)),
          getDoc(doc(db, 'friendRequests', reqId)),
          getDoc(doc(db, 'friendRequests', reverseReqId)),
        ]);

        if (fSnap.exists()) {
          showToast('You are already friends.', 'info');
          return;
        }
        if (inSnap.exists() && inSnap.data()?.status === 'pending') {
          showToast('This member already sent you a friend request — tap Accept Request.', 'info');
          return;
        }
        if (outSnap.exists() && outSnap.data()?.status === 'pending') {
          showToast('Friend request already sent.', 'info');
          return;
        }

        if (outSnap.exists()) {
          await updateDoc(doc(db, 'friendRequests', reqId), {
            status: 'pending',
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'friendRequests', reqId), {
            fromUid: uid,
            toUid: targetUid,
            status: 'pending',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await createNotification(
          targetUid,
          'friend_request',
          `${myProfile?.displayName || 'Someone'} sent you a friend request`,
          'Open Friends to accept or reject.',
          uid
        );
        showToast('Friend request sent.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `friendRequests/${reqId}`);
      }
    },
    [createNotification, getFriendshipStatus, myProfile?.displayName, showToast, uid]
  );

  const cancelFriendRequest = useCallback(
    async (targetUid: string) => {
      if (!uid || targetUid === uid) return;
      const reqId = `${uid}__${targetUid}`;
      try {
        await updateDoc(doc(db, 'friendRequests', reqId), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        showToast('Friend request cancelled.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `friendRequests/${reqId}`);
      }
    },
    [showToast, uid]
  );

  const acceptFriendRequest = useCallback(
    async (fromUid: string) => {
      if (!uid || fromUid === uid) return;
      const reqId = `${fromUid}__${uid}`;
      const [fid, uid1, uid2] = friendshipDocId(uid, fromUid);
      try {
        const [reqSnap, fSnap] = await Promise.all([
          getDoc(doc(db, 'friendRequests', reqId)),
          getDoc(doc(db, 'friendships', fid)),
        ]);
        if (!reqSnap.exists() || reqSnap.data()?.status !== 'pending') {
          showToast('This friend request is no longer pending.', 'info');
          return;
        }

        const batch = writeBatch(db);
        batch.update(doc(db, 'friendRequests', reqId), {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
        if (!fSnap.exists()) {
          batch.set(doc(db, 'friendships', fid), {
            uid1,
            uid2,
            members: [uid1, uid2],
            createdAt: serverTimestamp(),
          });
          batch.update(doc(db, 'profiles', uid), {
            friendsCount: increment(1),
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'profiles', fromUid), {
            friendsCount: increment(1),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        await createNotification(
          fromUid,
          'friend_accepted',
          `${myProfile?.displayName || 'Someone'} accepted your friend request`,
          'You are now friends on NEXORA.',
          uid
        );
        showToast('You are now friends!', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `friendships/${fid}`);
      }
    },
    [createNotification, myProfile?.displayName, showToast, uid]
  );

  const rejectFriendRequest = useCallback(
    async (fromUid: string) => {
      if (!uid || fromUid === uid) return;
      const reqId = `${fromUid}__${uid}`;
      try {
        await updateDoc(doc(db, 'friendRequests', reqId), {
          status: 'rejected',
          updatedAt: serverTimestamp(),
        });
        showToast('Friend request rejected.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `friendRequests/${reqId}`);
      }
    },
    [showToast, uid]
  );

  const removeFriend = useCallback(
    async (targetUid: string) => {
      if (!uid || targetUid === uid) return;
      const [fid] = friendshipDocId(uid, targetUid);
      try {
        const [fSnap, mySnap, targetSnap] = await Promise.all([
          getDoc(doc(db, 'friendships', fid)),
          getDoc(doc(db, 'profiles', uid)),
          getDoc(doc(db, 'profiles', targetUid)),
        ]);
        if (!fSnap.exists()) {
          showToast('Friendship already removed.', 'info');
          return;
        }
        const batch = writeBatch(db);
        batch.delete(doc(db, 'friendships', fid));
        if ((mySnap.data()?.friendsCount || 0) > 0) {
          batch.update(doc(db, 'profiles', uid), {
            friendsCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
        }
        if ((targetSnap.data()?.friendsCount || 0) > 0) {
          batch.update(doc(db, 'profiles', targetUid), {
            friendsCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        showToast('Unfriended successfully.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `friendships/${fid}`);
      }
    },
    [showToast, uid]
  );

  const blockUser = useCallback(
    async (targetUid: string, kind: 'block' | 'restrict' = 'block') => {
      if (!uid || targetUid === uid) return;
      const blockId = `${uid}__${targetUid}`;
      try {
        if (kind === 'block' && getFriendshipStatus(targetUid) === 'FRIENDS') {
          await removeFriend(targetUid);
        }
        await setDoc(doc(db, 'blocks', blockId), {
          blockerUid: uid,
          blockedUid: targetUid,
          kind,
          createdAt: serverTimestamp(),
        });
        showToast(kind === 'block' ? 'User blocked.' : 'User restricted.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `blocks/${blockId}`);
      }
    },
    [getFriendshipStatus, removeFriend, showToast, uid]
  );

  const unblockUser = useCallback(
    async (targetUid: string) => {
      if (!uid) return;
      const blockId = `${uid}__${targetUid}`;
      try {
        await deleteDoc(doc(db, 'blocks', blockId));
        showToast('User unblocked.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `blocks/${blockId}`);
      }
    },
    [showToast, uid]
  );

  const openDirectConversation = useCallback(
    async (targetUid: string): Promise<string> => {
      if (!uid) throw new Error('Sign in required.');
      if (targetUid === uid) throw new Error('You cannot start a direct chat with yourself.');
      if (blocks.some((b) => b.blockedUid === targetUid && b.kind === 'block')) {
        throw new Error('You blocked this user. Unblock them to send messages.');
      }
      try {
        const revBlock = await getDoc(doc(db, 'blocks', `${targetUid}__${uid}`));
        if (revBlock.exists() && revBlock.data()?.kind === 'block') {
          throw new Error('You cannot message this user.');
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('cannot message')) throw err;
      }

      const convId = directConversationId(uid, targetUid);
      const ref = doc(db, 'conversations', convId);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await ensureProfilesLoaded([targetUid]);
        let targetProfile = profilesMapRef.current[targetUid];
        if (!targetProfile) {
          const pSnap = await getDoc(doc(db, 'profiles', targetUid)).catch(() => null);
          if (pSnap?.exists()) targetProfile = pSnap.data() as Profile;
        }
        if (targetProfile?.messagePrivacy === 'friends' && getFriendshipStatus(targetUid) !== 'FRIENDS') {
          throw new Error(`${targetProfile.displayName} only accepts new messages from accepted friends.`);
        }
        await setDoc(ref, {
          isGroup: false,
          title: '',
          members: [uid, targetUid].sort(),
          createdBy: uid,
          lastMessageText: '',
          lastMessageSenderUid: '',
          theme: myPrivate?.defaultChatTheme || 'classic_minimal',
          accentColor: myPrivate?.defaultAccentColor || 'purple',
          disappearingSeconds: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return convId;
    },
    [blocks, ensureProfilesLoaded, getFriendshipStatus, myPrivate?.defaultAccentColor, myPrivate?.defaultChatTheme, uid]
  );

  const toggleDarkMode = useCallback(() => setDarkMode((d) => !d), []);

  const value: NexoraContextValue = useMemo(
    () => ({
      user,
      authReady,
      isAdmin,
      myProfile,
      profileStatus,
      profileError,
      firestorePermissionError,
      ensureMyProfile,
      saveMyProfilePatch,
      retryFirestore,
      myPrivate,
      profilesMap,
      profilesList,
      ensureProfilesLoaded,
      friendships,
      friendRequests,
      blocks,
      notifications,
      unreadNotifications,
      conversations,
      unreadMessagesCount,
      setActiveOpenConversationId,
      enableWebPush,
      bookmarks,
      notes,
      onlineUids,
      lastSeenMap,
      wsConnected,
      typingByConv,
      darkMode,
      toggleDarkMode,
      sessionStartMs,
      activeNotifBanner,
      dismissNotifBanner,
      markNotificationRead,
      triggerTestNotification,
      updateNotificationPreferences,
      toast,
      showToast,
      emailVerified,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshAuthUser,
      changePassword,
      checkUsernameAvailable,
      setPendingSignupProfile,
      updatePrivateAccount,
      logout,
      sendTyping,
      updatePresenceVisibility,
      getFriendshipStatus,
      getFriendUids,
      getMutualFriendUids,
      sendFriendRequest,
      cancelFriendRequest,
      acceptFriendRequest,
      rejectFriendRequest,
      removeFriend,
      blockUser,
      unblockUser,
      createNotification,
      openDirectConversation,
      playingTrack,
      isTrackPlaying,
      playTrackPreview,
      stopTrackPreview,
      activeCall,
      localStream,
      remoteStream,
      startCall,
      acceptCall,
      declineCall,
      endCall,
      toggleCallMute,
      toggleCallCamera,
      toggleCallSpeaker,
      switchCallCamera,
      toggleScreenShare,
      upgradeCallToVideo,
      setCallMinimized,
      twoFactorConfig,
      twoFactorVerifiedThisSession,
      setTwoFactorVerifiedThisSession,
    }),
    [
      acceptCall,
      acceptFriendRequest,
      activeCall,
      activeNotifBanner,
      authReady,
      blockUser,
      blocks,
      bookmarks,
      cancelFriendRequest,
      changePassword,
      checkUsernameAvailable,
      conversations,
      createNotification,
      darkMode,
      declineCall,
      dismissNotifBanner,
      emailVerified,
      enableWebPush,
      endCall,
      ensureMyProfile,
      ensureProfilesLoaded,
      firestorePermissionError,
      friendRequests,
      friendships,
      getFriendUids,
      getFriendshipStatus,
      getMutualFriendUids,
      isAdmin,
      isTrackPlaying,
      lastSeenMap,
      localStream,
      logout,
      markNotificationRead,
      myPrivate,
      myProfile,
      notes,
      notifications,
      onlineUids,
      openDirectConversation,
      playTrackPreview,
      playingTrack,
      profileError,
      profileStatus,
      profilesList,
      profilesMap,
      refreshAuthUser,
      rejectFriendRequest,
      remoteStream,
      removeFriend,
      resendVerificationEmail,
      retryFirestore,
      saveMyProfilePatch,
      sendFriendRequest,
      sendPasswordReset,
      sendTyping,
      sessionStartMs,
      setActiveOpenConversationId,
      setCallMinimized,
      setPendingSignupProfile,
      showToast,
      signInWithEmail,
      signInWithGoogle,
      signUpWithEmail,
      startCall,
      stopTrackPreview,
      switchCallCamera,
      toast,
      toggleCallCamera,
      toggleCallMute,
      toggleCallSpeaker,
      toggleDarkMode,
      toggleScreenShare,
      triggerTestNotification,
      twoFactorConfig,
      twoFactorVerifiedThisSession,
      unblockUser,
      unreadMessagesCount,
      unreadNotifications,
      updateNotificationPreferences,
      updatePresenceVisibility,
      updatePrivateAccount,
      upgradeCallToVideo,
      user,
      wsConnected,
    ]
  );

  return <NexoraContext.Provider value={value}>{children}</NexoraContext.Provider>;
}

export function useNexora() {
  const ctx = useContext(NexoraContext);
  if (!ctx) throw new Error('useNexora must be used inside NexoraProvider');
  return ctx;
}
