import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { getDownloadURL, getStorage, ref as storageRef, uploadBytes } from 'firebase/storage';
import { getMessaging, getToken, isSupported as isMessagingSupported, onMessage } from 'firebase/messaging';
import firebaseConfig from '../../firebase-applet-config.json';

type ExtendedFirebaseConfig = typeof firebaseConfig & {
  firestoreDatabaseId?: string;
};

const cfg = firebaseConfig as ExtendedFirebaseConfig;
export const FIREBASE_PROJECT_ID = cfg.projectId;
const app = initializeApp(cfg);
export const storage = getStorage(app);

// Initialize Firestore with persistent IndexedDB local cache + auto-detect long polling
// (prevents "client is offline" errors when WebChannel is blocked by iframes/proxies/mobile networks)
function createFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        experimentalAutoDetectLongPolling: true,
      },
      cfg.firestoreDatabaseId
    );
  } catch {
    return cfg.firestoreDatabaseId
      ? getFirestore(app, cfg.firestoreDatabaseId)
      : getFirestore(app);
  }
}

export const db = createFirestore();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

async function testConnection() {
  if (typeof window === 'undefined') return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('the client is offline')) {
      console.error('Firestore startup check: client is offline. Verify Firebase configuration and network connectivity.');
    }
  }
}
void testConnection();

// Keep returning users securely signed in across reloads until logout or expiry
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore persistence errors in restricted private/iframe storage modes
});

export function getAuthErrorCode(err: unknown): string {
  return err && typeof err === 'object' && 'code' in err
    ? String((err as { code?: unknown }).code || '')
    : '';
}

export function formatAuthError(err: unknown): string {
  const code = getAuthErrorCode(err);
  const message = err instanceof Error ? err.message : String(err || '');

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in or resetting your password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your details or use Forgot Password.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with letters and numbers.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact NEXORA support for assistance.';
    case 'auth/operation-not-allowed':
      return `This sign-in method is not enabled yet in Firebase Console (${FIREBASE_PROJECT_ID} → Authentication → Sign-in method).`;
    case 'auth/unauthorized-domain':
      return `This domain is not authorized in Firebase Console (${FIREBASE_PROJECT_ID} → Authentication → Settings → Authorized domains).`;
    case 'auth/billing-not-enabled':
      return `Phone OTP SMS requires enabling Phone Auth & Blaze billing in Firebase Console (${FIREBASE_PROJECT_ID}).`;
    case 'auth/quota-exceeded':
      return 'SMS verification quota exceeded. Please try again later or use Google / Email sign-in.';
    case 'auth/invalid-phone-number':
      return 'Please enter a valid phone number in international format (e.g. +97798XXXXXXXX).';
    case 'auth/missing-phone-number':
      return 'Please enter your phone number first.';
    case 'auth/invalid-verification-code':
      return 'The 6-digit OTP code is incorrect. Please check and try again.';
    case 'auth/code-expired':
      return 'This OTP code has expired. Request a new verification code.';
    case 'auth/captcha-check-failed':
      return 'Security verification (reCAPTCHA) failed. Please refresh and try again.';
    case 'auth/requires-recent-login':
      return 'For security, please log out and log back in before changing your password.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Please allow pop-ups for NEXORA and retry.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in pop-up was closed before completing.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';
    default:
      if (message.includes('popup-closed-by-user')) {
        return 'Sign-in pop-up was closed before completing.';
      }
      return message || 'Authentication could not be completed. Please try again.';
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  code: string;
  isPermissionDenied: boolean;
  isOffline: boolean;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

type FirestoreErrorListener = (info: FirestoreErrorInfo) => void;
const firestoreErrorListeners = new Set<FirestoreErrorListener>();

export function subscribeFirestoreErrors(listener: FirestoreErrorListener): () => void {
  firestoreErrorListeners.add(listener);
  return () => {
    firestoreErrorListeners.delete(listener);
  };
}

export function formatFirestoreError(error: unknown): {
  code: string;
  message: string;
  isPermissionDenied: boolean;
  isOffline: boolean;
} {
  const rawCode = getAuthErrorCode(error).toLowerCase();
  const rawMsg = error instanceof Error ? error.message : String(error || '');
  const lower = rawMsg.toLowerCase();
  const isPermissionDenied =
    rawCode.includes('permission-denied') ||
    lower.includes('permission_denied') ||
    lower.includes('missing or insufficient permissions');
  const isOffline =
    rawCode.includes('unavailable') ||
    lower.includes('client is offline') ||
    lower.includes('failed to get document because the client is offline') ||
    lower.includes('network');

  if (isPermissionDenied) {
    return {
      code: 'permission-denied',
      message: `Firestore permission denied on project "${FIREBASE_PROJECT_ID}". Deploy the updated firestore.rules in Firebase Console.`,
      isPermissionDenied: true,
      isOffline: false,
    };
  }
  if (isOffline) {
    return {
      code: 'unavailable',
      message: `Cannot reach Cloud Firestore for project "${FIREBASE_PROJECT_ID}". Check your internet connection, or confirm the (default) Firestore database is created in Firebase Console.`,
      isPermissionDenied: false,
      isOffline: true,
    };
  }
  return {
    code: rawCode || 'unknown',
    message: rawMsg || 'Database request failed. Please try again.',
    isPermissionDenied: false,
    isOffline: false,
  };
}

/**
 * Non-crashing Firestore error reporter.
 * Never throws inside async onSnapshot callbacks (preventing uncaught exceptions and infinite loaders).
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  const parsed = formatFirestoreError(error);
  const errInfo: FirestoreErrorInfo = {
    error: parsed.message,
    code: parsed.code,
    isPermissionDenied: parsed.isPermissionDenied,
    isOffline: parsed.isOffline,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn(`Firestore [${operationType}] ${path || ''}: ${parsed.code}`, parsed.message);
  for (const listener of firestoreErrorListeners) {
    try {
      listener(errInfo);
    } catch {
      // ignore subscriber errors
    }
  }
}

/**
 * Client-side image compression for fast mobile uploads (avatars, covers, feed photos).
 * Falls back cleanly to the original File for GIFs, non-images, or unsupported browsers.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1440,
  quality = 0.82
): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < 120 * 1024) {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    );
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return file;
  }
}

export function friendshipDocId(uidA: string, uidB: string): [string, string, string] {
  const [uid1, uid2] = uidA < uidB ? [uidA, uidB] : [uidB, uidA];
  return [`${uid1}__${uid2}`, uid1, uid2];
}

export function directConversationId(uidA: string, uidB: string): string {
  const [uid1, uid2] = uidA < uidB ? [uidA, uidB] : [uidB, uidA];
  return `dm_${uid1}__${uid2}`;
}

export function formatRelativeTime(value: unknown): string {
  let ms = 0;
  if (typeof value === 'number') {
    ms = value;
  } else if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    ms = (value as { toMillis: () => number }).toMillis();
  } else if (value instanceof Date) {
    ms = value.getTime();
  }
  if (!ms) return 'just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return new Date(ms).toLocaleDateString();
}

export function formatLastSeen(ms?: number): string {
  if (!ms) return 'Offline';
  const diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 60) return `${diffMin} min ago active`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago active`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago active`;
}

export function normalizeMediaUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed === '/src/assets/images/nexora_app_icon_1796646371238.jpg') {
    return '/nexora-logo.jpg';
  }
  if (trimmed === '/src/assets/images/nexora_splash_backdrop_1796646372248.jpg') {
    return '/nexora-splash.jpg';
  }
  return trimmed;
}

export function isSafeUrl(url?: string): boolean {
  if (!url) return false;
  const normalized = normalizeMediaUrl(url);
  if (
    normalized.startsWith('/uploads/') ||
    normalized.startsWith('/nexora-logo.jpg') ||
    normalized.startsWith('/nexora-splash.jpg') ||
    normalized.startsWith('/assets/') ||
    normalized.startsWith('/src/assets/')
  ) {
    return true;
  }
  try {
    const parsed = new URL(normalized);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function uploadChatMediaFile(
  rawFile: File,
  conversationId: string,
  fallbackUploader: (
    files: File[],
    onProgress?: (pct: number) => void
  ) => Promise<Array<{ url: string; mimeType: string; size: number; originalName: string }>>,
  onProgress?: (pct: number) => void
): Promise<{
  url: string;
  mimeType: string;
  size: number;
  originalName: string;
  storageBackend: 'firebase_storage' | 'server_uploads';
}> {
  onProgress?.(5);
  const file = rawFile.type.startsWith('image/') ? await compressImageFile(rawFile, 1600, 0.84) : rawFile;
  onProgress?.(15);

  // Fast direct upload via authenticated NEXORA upload endpoint with real XHR progress;
  // falls back to Firebase Storage if server upload endpoint is unavailable.
  try {
    const uploaded = await fallbackUploader([file], (pct) => {
      onProgress?.(Math.min(99, Math.max(15, Math.round(15 + pct * 0.84))));
    });
    const first = uploaded[0];
    if (first?.url) {
      onProgress?.(100);
      return {
        ...first,
        storageBackend: 'server_uploads',
      };
    }
  } catch (serverErr) {
    const uid = auth.currentUser?.uid;
    if (uid && storage) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'media';
      const path = `chat_media/${conversationId}/${uid}/${Date.now()}_${safeName}`;
      try {
        const ref = storageRef(storage, path);
        const snap = await Promise.race([
          uploadBytes(ref, file, { contentType: file.type || 'application/octet-stream' }),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('Firebase Storage upload timed out')), 7000)
          ),
        ]);
        const url = await getDownloadURL(snap.ref);
        onProgress?.(100);
        return {
          url,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          originalName: rawFile.name.slice(0, 160),
          storageBackend: 'firebase_storage',
        };
      } catch {
        throw serverErr;
      }
    }
    throw serverErr;
  }

  throw new Error('Media upload failed.');
}

export async function registerWebPushNotifications(): Promise<{
  enabled: boolean;
  token?: string;
  reason?: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { enabled: false, reason: 'Browser does not support notifications.' };
  }
  const supported = await isMessagingSupported().catch(() => false);
  if (!supported) {
    return { enabled: false, reason: 'Firebase Cloud Messaging is unsupported in this browser.' };
  }
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
  if (!vapidKey) {
    return { enabled: false, reason: 'Web Push VAPID key is not configured yet.' };
  }
  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission().catch(() => 'denied' as NotificationPermission);
  if (permission !== 'granted') {
    return { enabled: false, reason: 'Notification permission was denied.' };
  }
  try {
    const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const messaging = getMessaging(app);
    const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: reg });
    if (!token) {
      return { enabled: false, reason: 'Could not retrieve FCM device token.' };
    }
    return { enabled: true, token };
  } catch (err) {
    return {
      enabled: false,
      reason: err instanceof Error ? err.message : 'Unable to register FCM token.',
    };
  }
}

export async function subscribeForegroundFcmMessages(
  onPayload: (payload: {
    title?: string;
    body?: string;
    conversationId?: string;
    category?: string;
    kind?: string;
    actorUid?: string;
    actorName?: string;
    actorPhoto?: string;
    targetId?: string;
    dedupeKey?: string;
    actionUrl?: string;
  }) => void
): Promise<() => void> {
  const supported = await isMessagingSupported().catch(() => false);
  if (!supported) return () => {};
  try {
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      onPayload({
        title: payload.notification?.title || payload.data?.title,
        body: payload.notification?.body || payload.data?.body,
        conversationId: payload.data?.conversationId,
        category: payload.data?.category,
        kind: payload.data?.type,
        actorUid: payload.data?.actorUid || payload.data?.senderUid,
        actorName: payload.data?.actorName || payload.data?.senderName,
        actorPhoto: payload.data?.actorPhoto || payload.data?.senderPhoto,
        targetId: payload.data?.targetId,
        dedupeKey: payload.data?.dedupeKey,
        actionUrl: payload.data?.actionUrl,
      });
    });
  } catch {
    return () => {};
  }
}
