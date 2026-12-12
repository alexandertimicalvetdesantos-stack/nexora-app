import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import multer from 'multer';
import { WebSocketServer, WebSocket } from 'ws';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { createServer as createViteServer } from 'vite';

// Load standard .env and optional .env.local without overriding real host/cloud environment secrets
dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: false });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local'), override: false });
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  aiEngine,
  ORDERED_PROVIDERS,
  type AiProviderId,
  type AiKnowledgeEntry,
  type NormalizedAiError,
} from './server/aiEngine.ts';
import {
  buildOtpAuthUri,
  generateBackupRecoveryCodes,
  generateTotpSecret,
  summarizeUserAgent,
  verifyBackupRecoveryCode,
  verifyTotpCode,
} from './server/security2fa.ts';
import { registerGlobalRoutes } from './server/globalRoutes.ts';

const PORT = 3000;
const ADMIN_EMAIL = 'alexandertimicalvetdesantos@gmail.com';
const PROJECT_ID = firebaseConfig.projectId;
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

interface AuthedUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

interface AuthedRequest extends Request {
  user?: AuthedUser;
}

async function verifyFirebaseToken(token: string): Promise<AuthedUser> {
  const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
    issuer: `https://securetoken.google.com/${PROJECT_ID}`,
    audience: PROJECT_ID,
  });
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Invalid token subject');
  }
  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
  };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({
      ok: false,
      error: 'Authentication required. Please sign in to continue.',
      code: 'UNAUTHENTICATED',
      status: 401,
      retryable: true,
    });
    return;
  }
  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({
      ok: false,
      error: 'Authentication token is missing. Please refresh your session.',
      code: 'UNAUTHENTICATED',
      status: 401,
      retryable: true,
    });
    return;
  }
  try {
    req.user = await verifyFirebaseToken(token);
    next();
  } catch {
    res.status(401).json({
      ok: false,
      error: 'Your authentication session expired or is invalid. Refreshing session or signing in again is required.',
      code: 'TOKEN_EXPIRED',
      status: 401,
      retryable: true,
    });
  }
}

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'audio/webm': '.webm',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/mp4': '.m4a',
  'audio/m4a': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/flac': '.flac',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/vnd.ms-powerpoint': '.ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'application/zip': '.zip',
  'application/x-zip-compressed': '.zip',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME_EXT[file.mimetype];
      if (!ext) {
        cb(new Error('Unsupported file type.'), '');
        return;
      }
      const id = crypto.randomUUID().replace(/-/g, '');
      cb(null, `${Date.now()}_${id}${ext}`);
    },
  }),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB max
    files: 10,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_EXT[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Allowed: images, videos, audio, voice notes, PDF, Office docs, TXT, CSV, ZIP.'));
    }
  },
});

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const email = req.user?.email?.toLowerCase() || '';
  if (email !== ADMIN_EMAIL || req.user?.emailVerified !== true) {
    res.status(403).json({
      ok: false,
      error: 'Administrator privileges are required for this action.',
      code: 'FORBIDDEN',
    });
    return;
  }
  next();
}

// Real server-side presence tracking (zero fake status)
const userSockets = new Map<string, Set<WebSocket>>();
const hiddenPresenceUids = new Set<string>();
const lastSeenMap = new Map<string, number>();

function getPublicOnlineUids(): string[] {
  const result: string[] = [];
  for (const [uid, sockets] of userSockets.entries()) {
    if (sockets.size > 0 && !hiddenPresenceUids.has(uid)) {
      result.push(uid);
    }
  }
  return result;
}

function getPublicLastSeen(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [uid, ts] of lastSeenMap.entries()) {
    if (!hiddenPresenceUids.has(uid)) {
      out[uid] = ts;
    }
  }
  return out;
}

function broadcastPresence() {
  const payload = JSON.stringify({
    type: 'presence:update',
    onlineUids: getPublicOnlineUids(),
    lastSeen: getPublicLastSeen(),
  });
  for (const sockets of userSockets.values()) {
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }
}

function sendToUser(uid: string, data: Record<string, unknown>) {
  const sockets = userSockets.get(uid);
  if (!sockets || sockets.size === 0) return false;
  const serialized = JSON.stringify(data);
  let sent = false;
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
      sent = true;
    }
  }
  return sent;
}

interface PendingCallInvite {
  callId: string;
  callerUid: string;
  calleeUid: string;
  mode: 'audio' | 'video';
  callerName: string;
  callerPhoto: string;
  expiresAtMs: number;
  ackedRinging: boolean;
}

const pendingCallInvites = new Map<string, PendingCallInvite>();
const recentPushDedupeMap = new Map<string, number>();

function isDuplicateServerPush(key: string, ttlMs = 15_000): boolean {
  if (!key) return false;
  const now = Date.now();
  if (recentPushDedupeMap.size > 500) {
    for (const [k, exp] of recentPushDedupeMap.entries()) {
      if (exp <= now) recentPushDedupeMap.delete(k);
    }
  }
  const existingExp = recentPushDedupeMap.get(key);
  if (existingExp && existingExp > now) return true;
  recentPushDedupeMap.set(key, now + ttlMs);
  return false;
}

const VALID_NOTIF_CHANNELS: Record<string, string> = {
  messages: 'nexora_messages',
  voice_calls: 'nexora_voice_calls',
  video_calls: 'nexora_video_calls',
  friend_requests: 'nexora_friend_requests',
  friend_accepted: 'nexora_friend_accepted',
  comments: 'nexora_comments',
  likes: 'nexora_likes',
  mentions: 'nexora_mentions',
  story_replies: 'nexora_story_replies',
  general: 'nexora_general',
};

function pruneExpiredCallInvites(now = Date.now()) {
  for (const [id, inv] of pendingCallInvites.entries()) {
    if (inv.expiresAtMs <= now) {
      pendingCallInvites.delete(id);
    }
  }
}

// Official AI assistant is configured inside /server/aiEngine.ts (OpenAI ChatGPT + Verified NEXORA KB)

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  const server = http.createServer(app);

  // Fast gzip compression for non-streaming JSON responses > 1KB
  app.use((req: Request, res: Response, next: NextFunction) => {
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (!acceptEnc.includes('gzip') || req.path === '/api/ai/stream') {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.headersSent) return origJson(body);
      const serialized = JSON.stringify(body);
      if (!serialized || Buffer.byteLength(serialized) < 1024) {
        return origJson(body);
      }
      zlib.gzip(Buffer.from(serialized, 'utf8'), (err, compressed) => {
        if (err || res.headersSent) {
          if (!res.headersSent) origJson(body);
          return;
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.send(compressed);
      });
      return res;
    }) as Response['json'];
    next();
  });

  app.use(express.json({ limit: '10mb' }));

  // Serve uploaded media safely with strict path confinement
  app.get('/uploads/:filename', (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_.\-]+$/.test(rawName) || rawName.includes('..')) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, rawName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  // Health & real server status (used in Admin Dashboard)
  app.get('/api/health', (_req: Request, res: Response) => {
    let uploadedFiles = 0;
    let uploadBytes = 0;
    try {
      const files = fs.readdirSync(UPLOADS_DIR);
      uploadedFiles = files.length;
      for (const f of files) {
        const stat = fs.statSync(path.join(UPLOADS_DIR, f));
        uploadBytes += stat.size;
      }
    } catch {
      // ignore stat read error
    }
    res.json({
      ok: true,
      brand: 'NEXORA',
      onlineUsersCount: getPublicOnlineUids().length,
      uptimeSeconds: Math.floor(process.uptime()),
      uploadedFiles,
      uploadBytes,
      timestamp: Date.now(),
    });
  });

  // Current real-time presence snapshot
  app.get('/api/presence', requireAuth, (_req: AuthedRequest, res: Response) => {
    res.json({
      onlineUids: getPublicOnlineUids(),
      lastSeen: getPublicLastSeen(),
    });
  });

  // Dynamic WebRTC ICE servers (Google STUN + optional TURN relay via server environment)
  app.get('/api/webrtc/ice-servers', requireAuth, (_req: AuthedRequest, res: Response) => {
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ];
    const turnUrl = (process.env.TURN_URL || '').trim();
    const turnUser = (process.env.TURN_USERNAME || '').trim();
    const turnPass = (process.env.TURN_CREDENTIAL || '').trim();
    if (turnUrl) {
      iceServers.push({
        urls: turnUrl.split(',').map((s) => s.trim()).filter(Boolean),
        ...(turnUser ? { username: turnUser } : {}),
        ...(turnPass ? { credential: turnPass } : {}),
      });
    }
    res.json({ ok: true, iceServers, turnConfigured: Boolean(turnUrl) });
  });

  // Server-side message notification dispatch (WebSocket real-time alert + rich FCM channel payload)
  app.post('/api/messages/notify', requireAuth, async (req: AuthedRequest, res: Response) => {
    const senderUid = req.user!.uid;
    const conversationId = String(req.body?.conversationId || '').trim().slice(0, 160);
    const senderName = String(req.body?.senderName || 'NEXORA Member').trim().slice(0, 80);
    const senderPhoto = String(req.body?.senderPhoto || '').trim().slice(0, 1500);
    const previewText = String(req.body?.previewText || 'Sent you a message').trim().slice(0, 320);
    const dedupeKey = String(req.body?.dedupeKey || '').trim().slice(0, 160);
    const actionUrl =
      String(req.body?.actionUrl || `/?view=message&convId=${encodeURIComponent(conversationId)}`)
        .trim()
        .slice(0, 300);
    const rawRecipients = Array.isArray(req.body?.recipientUids) ? req.body.recipientUids : [];
    const recipientUids = rawRecipients
      .filter((x: unknown): x is string => typeof x === 'string' && x.length > 0 && x !== senderUid)
      .slice(0, 25);

    if (!conversationId || recipientUids.length === 0) {
      res.status(400).json({ ok: false, error: 'conversationId and recipientUids are required.' });
      return;
    }

    const realtimeDeliveredUids: string[] = [];
    for (const targetUid of recipientUids) {
      if (dedupeKey && isDuplicateServerPush(`msg:${dedupeKey}:${targetUid}`)) {
        continue;
      }
      const sent = sendToUser(targetUid, {
        type: 'message:notify',
        category: 'messages',
        conversationId,
        fromUid: senderUid,
        senderName,
        senderPhoto,
        previewText,
        dedupeKey,
        actionUrl,
        ts: Date.now(),
      });
      if (sent) realtimeDeliveredUids.push(targetUid);
    }

    // Optional FCM Legacy Server Key dispatch if configured on server (never faked)
    const fcmServerKey = process.env.FCM_SERVER_KEY;
    const rawTokens = Array.isArray(req.body?.fcmTokens)
      ? req.body.fcmTokens.filter((t: unknown): t is string => typeof t === 'string' && t.length > 20).slice(0, 40)
      : [];
    let fcmSentCount = 0;

    if (fcmServerKey && rawTokens.length > 0) {
      try {
        const tag = dedupeKey ? `nexora-msg-${dedupeKey}` : `nexora-conv-${conversationId}`;
        const fcmRes = await fetch('https://fcm.googleapis.com/fcm/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `key=${fcmServerKey}`,
          },
          body: JSON.stringify({
            registration_ids: rawTokens,
            priority: 'high',
            notification: {
              title: senderName,
              body: previewText,
              sound: 'default',
              tag,
              android_channel_id: 'nexora_messages',
              ...(senderPhoto ? { image: senderPhoto, icon: senderPhoto } : {}),
            },
            android: {
              priority: 'high',
              notification: {
                channel_id: 'nexora_messages',
                sound: 'default',
                tag,
                ...(senderPhoto ? { image: senderPhoto } : {}),
              },
            },
            data: {
              type: 'message',
              category: 'messages',
              conversationId,
              senderUid,
              senderName,
              senderPhoto,
              title: senderName,
              body: previewText,
              actionUrl,
              dedupeKey,
            },
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (fcmRes.ok) {
          const fcmJson = (await fcmRes.json()) as { success?: number };
          fcmSentCount = Number(fcmJson.success || 0);
        }
      } catch {
        // Non-fatal external push error
      }
    }

    res.json({
      ok: true,
      realtimeDeliveredUids,
      fcmConfigured: Boolean(fcmServerKey),
      fcmSentCount,
    });
  });

  // Generic rich real-time notification relay across all 10 categories (WebSocket + optional FCM channel)
  app.post('/api/notifications/push', requireAuth, async (req: AuthedRequest, res: Response) => {
    const actorUid = req.user!.uid;
    const recipientUid = String(req.body?.recipientUid || '').trim().slice(0, 128);
    const rawCat = String(req.body?.category || 'general').trim();
    const category = rawCat in VALID_NOTIF_CHANNELS ? rawCat : 'general';
    const channelId = VALID_NOTIF_CHANNELS[category];
    const kind = String(req.body?.kind || 'general').trim().slice(0, 40);
    const title = String(req.body?.title || 'NEXORA').trim().slice(0, 120);
    const body = String(req.body?.body || '').trim().slice(0, 500);
    const actorName = String(req.body?.actorName || 'NEXORA Member').trim().slice(0, 80);
    const actorPhoto = String(req.body?.actorPhoto || '').trim().slice(0, 1500);
    const targetId = String(req.body?.targetId || '').trim().slice(0, 128);
    const dedupeKey = String(req.body?.dedupeKey || '').trim().slice(0, 160);
    const actionUrl = String(req.body?.actionUrl || '/?view=notifications').trim().slice(0, 300);
    const notificationId = String(req.body?.notificationId || '').trim().slice(0, 128);

    if (!recipientUid || recipientUid === actorUid || !title) {
      res.status(400).json({ ok: false, error: 'Valid recipientUid and title are required.' });
      return;
    }

    if (dedupeKey && isDuplicateServerPush(`app:${dedupeKey}:${recipientUid}`)) {
      res.json({ ok: true, deduplicated: true, wsDelivered: false, fcmConfigured: Boolean(process.env.FCM_SERVER_KEY), fcmSentCount: 0 });
      return;
    }

    const wsDelivered = sendToUser(recipientUid, {
      type: 'app:notify',
      notificationId,
      category,
      kind,
      actorUid,
      actorName,
      actorPhoto,
      title,
      body,
      targetId,
      dedupeKey,
      actionUrl,
      ts: Date.now(),
    });

    const fcmServerKey = process.env.FCM_SERVER_KEY;
    const rawTokens = Array.isArray(req.body?.fcmTokens)
      ? req.body.fcmTokens.filter((t: unknown): t is string => typeof t === 'string' && t.length > 20).slice(0, 20)
      : [];
    let fcmSentCount = 0;

    if (fcmServerKey && rawTokens.length > 0) {
      try {
        const tag = dedupeKey ? `nexora-${dedupeKey}` : `nexora-${category}-${actorUid}`;
        const fcmRes = await fetch('https://fcm.googleapis.com/fcm/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `key=${fcmServerKey}`,
          },
          body: JSON.stringify({
            registration_ids: rawTokens,
            priority: category === 'voice_calls' || category === 'video_calls' || category === 'messages' ? 'high' : 'normal',
            notification: {
              title,
              body,
              sound: 'default',
              tag,
              android_channel_id: channelId,
              ...(actorPhoto ? { image: actorPhoto, icon: actorPhoto } : {}),
            },
            android: {
              priority: category === 'voice_calls' || category === 'video_calls' || category === 'messages' ? 'high' : 'normal',
              notification: {
                channel_id: channelId,
                sound: 'default',
                tag,
                ...(actorPhoto ? { image: actorPhoto } : {}),
              },
            },
            data: {
              type: kind,
              category,
              notificationId,
              actorUid,
              actorName,
              actorPhoto,
              title,
              body,
              targetId,
              dedupeKey,
              actionUrl,
            },
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (fcmRes.ok) {
          const fcmJson = (await fcmRes.json()) as { success?: number };
          fcmSentCount = Number(fcmJson.success || 0);
        }
      } catch {
        // Non-fatal external push error
      }
    }

    res.json({
      ok: true,
      wsDelivered,
      fcmConfigured: Boolean(fcmServerKey),
      fcmSentCount,
    });
  });

  // Server-side call invitation relay (queues invitation for offline wakeup + optional FCM high-priority push)
  app.post('/api/calls/invite', requireAuth, async (req: AuthedRequest, res: Response) => {
    const callerUid = req.user!.uid;
    const callId = String(req.body?.callId || '').trim().slice(0, 160);
    const calleeUid = String(req.body?.calleeUid || '').trim().slice(0, 128);
    const mode: 'audio' | 'video' = req.body?.mode === 'video' ? 'video' : 'audio';
    const callerName = String(req.body?.callerName || 'NEXORA Member').trim().slice(0, 80);
    const callerPhoto = String(req.body?.callerPhoto || '').trim().slice(0, 1500);
    const requestedExpiry = Number(req.body?.expiresAtMs || 0);
    const now = Date.now();
    const expiresAtMs =
      Number.isFinite(requestedExpiry) && requestedExpiry > now
        ? Math.min(requestedExpiry, now + 120_000)
        : now + 45_000;

    if (!callId || !calleeUid || calleeUid === callerUid) {
      res.status(400).json({ ok: false, error: 'Valid callId and calleeUid are required.' });
      return;
    }

    pruneExpiredCallInvites(now);
    const invite: PendingCallInvite = {
      callId,
      callerUid,
      calleeUid,
      mode,
      callerName,
      callerPhoto,
      expiresAtMs,
      ackedRinging: false,
    };
    pendingCallInvites.set(callId, invite);

    const wsDelivered = sendToUser(calleeUid, {
      type: 'call:ring',
      callId,
      fromUid: callerUid,
      toUid: calleeUid,
      mode,
      callerName,
      callerPhoto,
      expiresAtMs,
    });

    const fcmServerKey = process.env.FCM_SERVER_KEY;
    const rawTokens = Array.isArray(req.body?.fcmTokens)
      ? req.body.fcmTokens.filter((t: unknown): t is string => typeof t === 'string' && t.length > 20).slice(0, 20)
      : [];
    let fcmSentCount = 0;

    if (fcmServerKey && rawTokens.length > 0) {
      try {
        const channelId = mode === 'video' ? 'nexora_video_calls' : 'nexora_voice_calls';
        const fcmRes = await fetch('https://fcm.googleapis.com/fcm/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `key=${fcmServerKey}`,
          },
          body: JSON.stringify({
            registration_ids: rawTokens,
            priority: 'high',
            notification: {
              title: `Incoming ${mode} call`,
              body: `${callerName} is calling you on NEXORA`,
              sound: 'default',
              tag: `nexora-call-${callId}`,
              android_channel_id: channelId,
              ...(callerPhoto ? { image: callerPhoto, icon: callerPhoto } : {}),
            },
            android: {
              priority: 'high',
              notification: {
                channel_id: channelId,
                sound: 'default',
                tag: `nexora-call-${callId}`,
                ...(callerPhoto ? { image: callerPhoto } : {}),
              },
            },
            data: {
              type: 'incoming_call',
              category: mode === 'video' ? 'video_calls' : 'voice_calls',
              callId,
              callerUid,
              callerName,
              callerPhoto,
              mode,
              expiresAtMs: String(expiresAtMs),
              actionUrl: '/?view=message',
            },
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (fcmRes.ok) {
          const fcmJson = (await fcmRes.json()) as { success?: number };
          fcmSentCount = Number(fcmJson.success || 0);
        }
      } catch {
        // Non-fatal push error
      }
    }

    const calleeSockets = userSockets.get(calleeUid);
    const calleeOnline = Boolean(calleeSockets && calleeSockets.size > 0);
    res.json({
      ok: true,
      callId,
      calleeOnline,
      wsDelivered,
      fcmConfigured: Boolean(fcmServerKey),
      fcmSentCount,
      expiresAtMs,
    });
  });

  // Authenticated media upload endpoint
  app.post('/api/uploads', requireAuth, (req: AuthedRequest, res: Response) => {
    upload.array('files', 10)(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
        return;
      }
      const files = (req.files as Express.Multer.File[]) || [];
      if (files.length === 0) {
        res.status(400).json({ error: 'No files provided.' });
        return;
      }
      const items = files.map((f) => ({
        url: `/uploads/${f.filename}`,
        mimeType: f.mimetype,
        size: f.size,
        originalName: f.originalname.slice(0, 160),
      }));
      res.json({ files: items });
    });
  });

  // Centralized Music Library — authorized Apple iTunes Search API (30s licensed previews, zero fake tracks)
  const REGION_COUNTRY_MAP: Record<string, string> = {
    all: 'US',
    nepali: 'NP',
    hindi: 'IN',
    english: 'US',
    international: 'GB',
    trending: 'US',
    new: 'US',
  };

  app.get('/api/music/search', requireAuth, async (req: AuthedRequest, res: Response) => {
    const q = String(req.query.q || '').trim().slice(0, 80);
    const region = String(req.query.region || 'all').toLowerCase();
    const country = REGION_COUNTRY_MAP[region] || 'US';

    let term = q;
    if (!term) {
      if (region === 'nepali') term = 'Nepali songs';
      else if (region === 'hindi') term = 'Hindi Bollywood';
      else if (region === 'english') term = 'Pop hits';
      else if (region === 'international') term = 'World music';
      else if (region === 'new') term = 'new releases 2026';
      else term = 'top hits';
    }

    const url = new URL('https://itunes.apple.com/search');
    url.searchParams.set('term', term);
    url.searchParams.set('media', 'music');
    url.searchParams.set('entity', 'song');
    url.searchParams.set('limit', '20');
    url.searchParams.set('country', country);

    try {
      const upstream = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        res.status(502).json({ error: `Music catalogue returned status ${upstream.status}.`, tracks: [] });
        return;
      }
      const data = (await upstream.json()) as {
        results?: Array<{
          trackId?: number;
          trackName?: string;
          artistName?: string;
          collectionName?: string;
          artworkUrl100?: string;
          previewUrl?: string;
          primaryGenreName?: string;
          trackTimeMillis?: number;
          country?: string;
          releaseDate?: string;
        }>;
      };
      const tracks = (data.results || [])
        .filter((t) => t.trackId && t.trackName && t.artistName && t.previewUrl)
        .map((t) => ({
          trackId: String(t.trackId),
          title: String(t.trackName).slice(0, 160),
          artist: String(t.artistName).slice(0, 160),
          album: String(t.collectionName || '').slice(0, 160),
          artworkUrl: String(t.artworkUrl100 || '').replace('100x100bb', '300x300bb').slice(0, 500),
          previewUrl: String(t.previewUrl || '').slice(0, 500),
          genre: String(t.primaryGenreName || ''),
          durationMs: Number(t.trackTimeMillis || 30000),
          region: region === 'all' ? String(t.country || country) : region,
          releaseDate: String(t.releaseDate || ''),
        }));
      res.json({ tracks, source: 'Apple iTunes Preview Catalogue' });
    } catch (error) {
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Unable to reach music provider.',
        tracks: [],
      });
    }
  });

  // ==================== NEXORA AI — ASK CHATGPT (OFFICIAL OPENAI API ENGINE) ====================
  // Backed by /server/aiEngine.ts: Official OpenAI ChatGPT & Whisper APIs.
  // OPENAI_API_KEY stays strictly server-side in environment variables.
  const normalizeWebSearchMode = (val: unknown): 'auto' | 'on' | 'off' => {
    const s = String(val || 'auto').toLowerCase();
    if (s === 'on' || s === 'true') return 'on';
    if (s === 'off' || s === 'false') return 'off';
    return 'auto';
  };

  app.get('/api/ai/status', async (req: Request, res: Response) => {
    let uid: string | undefined;
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      try {
        const user = await verifyFirebaseToken(authHeader.slice(7).trim());
        uid = user.uid;
      } catch {
        // Optional auth on status endpoint; unauthenticated calls omit per-user usage
      }
    }
    await aiEngine.ensureFreshHealthProbe();
    res.status(200).json(aiEngine.getStatusSnapshot(uid));
  });

  app.post('/api/ai/test', requireAuth, async (req: AuthedRequest, res: Response) => {
    const requested = String(req.body?.provider || 'all').toLowerCase();
    const targets: AiProviderId[] =
      requested === 'all' || requested === 'auto'
        ? ORDERED_PROVIDERS
        : ORDERED_PROVIDERS.includes(requested as AiProviderId)
          ? [requested as AiProviderId]
          : ORDERED_PROVIDERS;

    // Independent per-provider live checks (never masked by fallback)
    const results = await Promise.all(targets.map((id) => aiEngine.checkProviderHealth(id)));
    res.status(200).json({
      ok: true,
      testedAt: Date.now(),
      results,
      snapshot: aiEngine.getStatusSnapshot(req.user?.uid),
    });
  });

  app.post('/api/ai/stream', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.user?.uid || 'anon';
    const prompt = String(req.body?.prompt || '').trim();
    const mode = String(req.body?.mode || 'chat').trim();
    const language = typeof req.body?.language === 'string' ? req.body.language.trim() : 'auto';
    const requestedProvider = typeof req.body?.provider === 'string' ? req.body.provider.trim() : 'auto';
    const webSearch = normalizeWebSearchMode(req.body?.webSearch);
    const history = Array.isArray(req.body?.history)
      ? (req.body.history as Array<{ role?: string; text?: string }>)
      : [];
    const image =
      req.body?.image && typeof req.body.image === 'object' && typeof req.body.image.data === 'string'
        ? {
            mimeType: String(req.body.image.mimeType || 'image/jpeg'),
            data: String(req.body.image.data),
          }
        : undefined;

    if (!prompt && !image) {
      res.status(400).json({
        ok: false,
        error: 'Please provide a question or attach an image.',
        code: 'INVALID_REQUEST',
        retryable: false,
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    try {
      const result = await aiEngine.streamResponse(
        {
          uid,
          mode,
          prompt,
          language,
          history,
          requestedProvider,
          webSearch,
          image,
          signal: controller.signal,
        },
        {
          onStatus: (stage, detail, meta) => {
            writeEvent({ type: 'status', stage, detail, from: meta?.from, to: meta?.to });
          },
          onMeta: (info) => {
            writeEvent({
              type: 'meta',
              provider: info.provider,
              model: info.model,
              taskKind: info.taskKind,
              webSearchUsed: info.webSearchUsed,
              cached: info.cached,
              failoverFrom: info.failoverFrom,
            });
          },
          onToken: (delta) => {
            writeEvent({ type: 'token', text: delta });
          },
          onCitations: (citations, verified, note) => {
            writeEvent({ type: 'citations', citations, verified, note });
          },
        }
      );

      writeEvent({
        type: 'done',
        provider: result.provider,
        model: result.model,
        taskKind: result.taskKind,
        ttftMs: result.ttftMs,
        latencyMs: result.latencyMs,
        citations: result.citations,
        webSearchUsed: result.webSearchUsed,
        webSearchVerified: result.webSearchVerified,
        webSearchNote: result.webSearchNote,
        cached: result.cached,
        failoverChain: result.failoverChain,
        estimatedCostUsd: result.estimatedCostUsd,
        userUsage: result.userUsage,
      });
      res.end();
    } catch (error) {
      if ((error as Error)?.name === 'AbortError' || controller.signal.aborted) {
        writeEvent({ type: 'aborted' });
        res.end();
        return;
      }
      const e = error as NormalizedAiError & Error & { failoverChain?: string[] };
      const status = typeof e.status === 'number' && e.status >= 400 && e.status <= 599 ? e.status : 500;
      writeEvent({
        type: 'error',
        error: e.message || 'Unable to complete the AI request. Please try again.',
        code: e.code || 'INTERNAL_ERROR',
        status,
        retryable: e.retryable ?? status >= 500,
        failoverChain: e.failoverChain || [],
      });
      res.end();
    }
  });

  const handleChatGptRequest = async (req: AuthedRequest, res: Response) => {
    const uid = req.user?.uid || 'anon';
    const prompt = String(req.body?.prompt || '').trim();
    const mode = String(req.body?.mode || 'chat').trim();
    const language = typeof req.body?.language === 'string' ? req.body.language.trim() : 'auto';
    const requestedProvider = typeof req.body?.provider === 'string' ? req.body.provider.trim() : 'openai';
    const webSearch = normalizeWebSearchMode(req.body?.webSearch);
    const history = Array.isArray(req.body?.history)
      ? (req.body.history as Array<{ role?: string; text?: string }>)
      : [];
    const image =
      req.body?.image && typeof req.body.image === 'object' && typeof req.body.image.data === 'string'
        ? {
            mimeType: String(req.body.image.mimeType || 'image/jpeg'),
            data: String(req.body.image.data),
          }
        : undefined;

    if (!prompt && !image) {
      res.status(400).json({
        ok: false,
        error: 'Please provide a question or attach an image.',
        code: 'INVALID_REQUEST',
        retryable: false,
      });
      return;
    }

    try {
      const result = await aiEngine.generateResponse({
        uid,
        mode,
        prompt,
        language,
        history,
        requestedProvider,
        webSearch,
        image,
      });
      res.status(200).json({
        ok: true,
        text: result.text,
        model: result.model,
        provider: result.provider,
        taskKind: result.taskKind,
        ttftMs: result.ttftMs,
        latencyMs: result.latencyMs,
        citations: result.citations,
        webSearchUsed: result.webSearchUsed,
        webSearchVerified: result.webSearchVerified,
        webSearchNote: result.webSearchNote,
        cached: result.cached,
        failoverChain: result.failoverChain,
        estimatedCostUsd: result.estimatedCostUsd,
        userUsage: result.userUsage,
      });
    } catch (error) {
      const e = error as NormalizedAiError & Error & { failoverChain?: string[] };
      const status = typeof e.status === 'number' && e.status >= 400 && e.status <= 599 ? e.status : 500;
      res.status(status).json({
        ok: false,
        error: e.message || 'Unable to complete the ChatGPT request. Please try again.',
        code: e.code || 'INTERNAL_ERROR',
        status,
        retryable: e.retryable ?? status >= 500,
        failoverChain: e.failoverChain || [],
      });
    }
  };

  app.post('/api/ai/chatgpt', requireAuth, handleChatGptRequest);

  app.post('/api/ai/transcribe', requireAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.user?.uid || 'anon';
    let audioBase64 = typeof req.body?.data === 'string' ? req.body.data : '';
    let mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/webm';
    const uploadUrl = typeof req.body?.uploadUrl === 'string' ? req.body.uploadUrl.trim() : '';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'auto';
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt : undefined;

    if (!audioBase64.trim() && uploadUrl) {
      if (!uploadUrl.startsWith('/uploads/')) {
        res.status(400).json({
          ok: false,
          error: 'Only local /uploads/ voice notes can be transcribed directly by URL.',
          code: 'INVALID_UPLOAD_URL',
          retryable: false,
        });
        return;
      }
      const rawName = uploadUrl.slice('/uploads/'.length).split('?')[0];
      if (!/^[a-zA-Z0-9_.\-]+$/.test(rawName) || rawName.includes('..')) {
        res.status(400).json({ ok: false, error: 'Invalid audio file name.', code: 'INVALID_AUDIO' });
        return;
      }
      const resolved = path.resolve(UPLOADS_DIR, rawName);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
        res.status(404).json({ ok: false, error: 'Voice note file not found on server.', code: 'AUDIO_NOT_FOUND' });
        return;
      }
      const stat = fs.statSync(resolved);
      if (stat.size > 8 * 1024 * 1024) {
        res.status(400).json({ ok: false, error: 'Audio file exceeds 8 MB transcription limit.', code: 'INVALID_AUDIO' });
        return;
      }
      const ext = path.extname(rawName).toLowerCase();
      const extToMime: Record<string, string> = {
        '.webm': 'audio/webm',
        '.mp3': 'audio/mpeg',
        '.m4a': 'audio/mp4',
        '.ogg': 'audio/ogg',
        '.wav': 'audio/wav',
        '.flac': 'audio/flac',
      };
      mimeType = extToMime[ext] || mimeType;
      audioBase64 = fs.readFileSync(resolved).toString('base64');
    }

    if (!audioBase64.trim()) {
      res.status(400).json({
        ok: false,
        error: 'Audio data or voice note file is required.',
        code: 'INVALID_REQUEST',
        retryable: false,
      });
      return;
    }

    try {
      const result = await aiEngine.transcribeAudio({
        uid,
        mimeType,
        base64Data: audioBase64,
        language,
        prompt,
      });
      res.status(200).json({ ok: true, ...result });
    } catch (error) {
      const e = error as NormalizedAiError & Error;
      const status = typeof e.status === 'number' && e.status >= 400 && e.status <= 599 ? e.status : 500;
      res.status(status).json({
        ok: false,
        error: e.message || 'Audio transcription failed.',
        code: e.code || 'TRANSCRIBE_ERROR',
        status,
        retryable: e.retryable ?? status >= 500,
      });
    }
  });

  // ==================== SECURITY CENTER: DEVICE INFO & RFC 6238 TOTP 2FA ====================
  const twoFaAttempts = new Map<string, { count: number; resetAt: number }>();

  app.get('/api/security/device-info', requireAuth, (req: AuthedRequest, res: Response) => {
    const ua = String(req.headers['user-agent'] || '');
    const summary = summarizeUserAgent(ua);
    const forwarded = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '');
    const rawIp = forwarded.split(',')[0].trim();
    const maskedNetwork = rawIp
      ? rawIp.includes('.')
        ? rawIp.split('.').slice(0, 2).join('.') + '.x.x'
        : rawIp.split(':').slice(0, 3).join(':') + '::'
      : 'Local Session';

    res.json({
      ok: true,
      browser: summary.browser,
      os: summary.os,
      deviceType: summary.deviceType,
      label: summary.label,
      networkMask: maskedNetwork,
      checkedAtMs: Date.now(),
    });
  });

  app.post('/api/security/2fa/generate', requireAuth, (req: AuthedRequest, res: Response) => {
    const accountName = String(
      req.body?.accountName || req.user?.email || `member-${req.user!.uid.slice(0, 8)}`
    )
      .trim()
      .slice(0, 120);
    const secret = generateTotpSecret(20);
    const otpAuthUri = buildOtpAuthUri({ secret, accountName, issuer: 'NEXORA' });
    const recoveryPairs = generateBackupRecoveryCodes(8);

    res.json({
      ok: true,
      secret,
      otpAuthUri,
      issuer: 'NEXORA',
      accountName,
      recoveryCodes: recoveryPairs.map((p) => p.code),
      recoveryHashes: recoveryPairs.map((p) => p.hash),
    });
  });

  app.post('/api/security/2fa/verify', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.user!.uid;
    const now = Date.now();
    const rate = twoFaAttempts.get(uid);
    if (rate && rate.resetAt > now && rate.count >= 12) {
      res.status(429).json({
        ok: false,
        verified: false,
        error: 'Too many verification attempts. Please wait a few minutes and try again.',
        code: 'TOO_MANY_ATTEMPTS',
      });
      return;
    }

    const secret = typeof req.body?.secret === 'string' ? req.body.secret.trim() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const recoveryHashes = Array.isArray(req.body?.recoveryHashes)
      ? req.body.recoveryHashes.filter((h: unknown): h is string => typeof h === 'string').slice(0, 20)
      : [];

    if (!code) {
      res.status(400).json({
        ok: false,
        verified: false,
        error: 'Enter a 6-digit authenticator code or an 8-character recovery code.',
        code: 'CODE_REQUIRED',
      });
      return;
    }

    let verified = false;
    let method: 'totp' | 'recovery' = 'totp';
    let matchedHashIndex = -1;

    if (secret && /^\d{6}$/.test(code.replace(/\s+/g, ''))) {
      try {
        verified = verifyTotpCode(secret, code, now, 1);
        method = 'totp';
      } catch {
        verified = false;
      }
    }

    if (!verified && recoveryHashes.length > 0) {
      matchedHashIndex = verifyBackupRecoveryCode(code, recoveryHashes);
      if (matchedHashIndex >= 0) {
        verified = true;
        method = 'recovery';
      }
    }

    if (!verified) {
      const nextCount = rate && rate.resetAt > now ? rate.count + 1 : 1;
      twoFaAttempts.set(uid, {
        count: nextCount,
        resetAt: rate && rate.resetAt > now ? rate.resetAt : now + 5 * 60_000,
      });
      res.status(400).json({
        ok: false,
        verified: false,
        error: 'Invalid verification or recovery code. Check your authenticator clock and try again.',
        code: 'INVALID_2FA_CODE',
      });
      return;
    }

    twoFaAttempts.delete(uid);
    res.json({
      ok: true,
      verified: true,
      method,
      matchedHashIndex,
    });
  });

  app.get('/api/ai/knowledge', requireAuth, (_req: AuthedRequest, res: Response) => {
    res.status(200).json({ ok: true, entries: aiEngine.getKnowledgeBase() });
  });

  app.put('/api/ai/knowledge', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const entries = req.body?.entries;
    if (!Array.isArray(entries)) {
      res.status(400).json({ ok: false, error: 'entries must be an array.', code: 'INVALID_REQUEST' });
      return;
    }
    const updated = aiEngine.updateKnowledgeBase(
      entries as AiKnowledgeEntry[],
      req.user?.email || ADMIN_EMAIL
    );
    res.status(200).json({ ok: true, entries: updated });
  });

  app.post('/api/ai/provider', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const provider = String(req.body?.provider || '').toLowerCase() as AiProviderId;
    if (!ORDERED_PROVIDERS.includes(provider)) {
      res.status(400).json({
        ok: false,
        error: `Unsupported provider. Expected one of: ${ORDERED_PROVIDERS.join(', ')}.`,
        code: 'INVALID_REQUEST',
      });
      return;
    }
    const info = aiEngine.switchProvider(provider);
    res.status(200).json({
      ok: true,
      ...info,
      snapshot: aiEngine.getStatusSnapshot(req.user?.uid),
    });
  });

  app.post('/api/ai/simulate', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const prompt = String(req.body?.prompt || 'Say hello in one sentence.').trim();
    const simulateFailures = req.body?.simulateFailures;
    const disableFallback = req.body?.disableFallback === true;
    try {
      const result = await aiEngine.generateResponse({
        uid: req.user?.uid || 'admin-sim',
        mode: 'chat',
        prompt,
        requestedProvider: typeof req.body?.provider === 'string' ? req.body.provider : 'auto',
        webSearch: 'off',
        simulateFailures: typeof simulateFailures === 'object' && simulateFailures !== null ? simulateFailures : undefined,
        disableFallback,
      });
      res.status(200).json({ ok: true, result });
    } catch (error) {
      const e = error as NormalizedAiError & Error & { failoverChain?: string[] };
      const status = typeof e.status === 'number' && e.status >= 400 && e.status <= 599 ? e.status : 500;
      res.status(status).json({
        ok: false,
        error: e.message,
        code: e.code || 'SIMULATION_ERROR',
        status,
        retryable: e.retryable ?? false,
        failoverChain: e.failoverChain || [],
      });
    }
  });

  // ==================== SPORTS UNIVERSE — REAL PUBLIC ESPN SPORTS API PROXY ====================
  // Zero fabricated scores: every match, standing, and headline comes live from ESPN public JSON endpoints.
  const SPORTS_FEED_MAP: Record<string, { espnPath: string; label: string; sport: string }> = {
    'eng.1': { espnPath: 'soccer/eng.1', label: 'English Premier League', sport: 'football' },
    'esp.1': { espnPath: 'soccer/esp.1', label: 'La Liga', sport: 'football' },
    'ita.1': { espnPath: 'soccer/ita.1', label: 'Serie A', sport: 'football' },
    'ger.1': { espnPath: 'soccer/ger.1', label: 'Bundesliga', sport: 'football' },
    'uefa.champions': { espnPath: 'soccer/uefa.champions', label: 'UEFA Champions League', sport: 'football' },
    nba: { espnPath: 'basketball/nba', label: 'NBA', sport: 'basketball' },
    wnba: { espnPath: 'basketball/wnba', label: 'WNBA', sport: 'basketball' },
    atp: { espnPath: 'tennis/atp', label: 'ATP Tour', sport: 'tennis' },
    wta: { espnPath: 'tennis/wta', label: 'WTA Tour', sport: 'tennis' },
    cricket: { espnPath: 'cricket/8676', label: 'International Cricket', sport: 'cricket' },
    ipl: { espnPath: 'cricket/8048', label: 'Indian Premier League', sport: 'cricket' },
    volleyball: { espnPath: 'volleyball/womens-college-volleyball', label: 'NCAA Volleyball', sport: 'volleyball' },
  };

  const DEFAULT_LEAGUE_BY_SPORT: Record<string, string> = {
    football: 'eng.1',
    basketball: 'nba',
    cricket: 'cricket',
    tennis: 'atp',
    volleyball: 'volleyball',
  };

  const sportsCache = new Map<string, { expiresAt: number; payload: unknown }>();
  const SPORTS_CACHE_TTL_MS = 30_000;

  interface EspnEvent {
    id?: string;
    name?: string;
    shortName?: string;
    date?: string;
    status?: {
      displayClock?: string;
      period?: number;
      type?: { state?: string; shortDetail?: string; detail?: string; completed?: boolean };
    };
    competitions?: Array<{
      venue?: { fullName?: string; address?: { city?: string } };
      competitors?: Array<{
        homeAway?: string;
        winner?: boolean;
        score?: string;
        records?: Array<{ summary?: string }>;
        team?: { displayName?: string; shortDisplayName?: string; abbreviation?: string; logo?: string };
        athlete?: { displayName?: string; shortName?: string };
      }>;
      details?: Array<{
        clock?: { displayValue?: string };
        type?: { text?: string };
        team?: { id?: string; displayName?: string; abbreviation?: string };
        athletesInvolved?: Array<{ displayName?: string }>;
        scoringPlay?: boolean;
      }>;
    }>;
  }

  async function fetchScoreboardData(leagueKey: string) {
    const feed = SPORTS_FEED_MAP[leagueKey] || SPORTS_FEED_MAP['eng.1'];
    const cacheKey = `sb:${leagueKey}`;
    const cached = sportsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.payload as {
        ok: boolean;
        sport: string;
        league: string;
        leagueName: string;
        source: string;
        fetchedAt: number;
        unavailable?: boolean;
        notice?: string;
        matches: Array<{
          id: string;
          name: string;
          shortName: string;
          date: string;
          status: 'pre' | 'in' | 'post';
          statusDetail: string;
          clock: string;
          venue: string;
          home: { name: string; abbr: string; logo: string; score: number | null; scoreText: string; winner: boolean; record: string };
          away: { name: string; abbr: string; logo: string; score: number | null; scoreText: string; winner: boolean; record: string };
          events: Array<{ clock: string; type: string; player: string; scoringPlay: boolean }>;
        }>;
      };
    }

    const url = `https://site.api.espn.com/apis/site/v2/sports/${feed.espnPath}/scoreboard`;
    const upstream = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'NEXORA-Sports/2040' },
      signal: AbortSignal.timeout(8000),
    });

    if (!upstream.ok) {
      return {
        ok: true,
        sport: feed.sport,
        league: leagueKey,
        leagueName: feed.label,
        source: 'ESPN Public Sports API',
        fetchedAt: Date.now(),
        unavailable: true,
        notice: `Live feed returned HTTP ${upstream.status}. Official data is currently unavailable for ${feed.label}.`,
        matches: [],
      };
    }

    const raw = (await upstream.json()) as {
      leagues?: Array<{ name?: string }>;
      events?: EspnEvent[];
    };

    const leagueName = raw.leagues?.[0]?.name || feed.label;
    const matches = (raw.events || []).slice(0, 30).map((ev) => {
      const comp = ev.competitions?.[0];
      const competitors = comp?.competitors || [];
      const homeRaw = competitors.find((c) => c.homeAway === 'home') || competitors[0];
      const awayRaw = competitors.find((c) => c.homeAway === 'away') || competitors[1];
      const stateRaw = ev.status?.type?.state || 'pre';
      const status: 'pre' | 'in' | 'post' =
        stateRaw === 'in' ? 'in' : stateRaw === 'post' || ev.status?.type?.completed ? 'post' : 'pre';

      const parseScore = (s?: string): number | null => {
        if (s === undefined || s === null || s === '') return null;
        const n = Number(s);
        return Number.isFinite(n) ? n : null;
      };

      const events = (comp?.details || []).slice(0, 15).map((d) => ({
        clock: String(d.clock?.displayValue || ''),
        type: String(d.type?.text || 'Event'),
        player: String(d.athletesInvolved?.[0]?.displayName || d.team?.abbreviation || ''),
        scoringPlay: Boolean(d.scoringPlay),
      }));

      return {
        id: String(ev.id || `${leagueKey}_${ev.date || Date.now()}`),
        name: String(ev.name || 'Match'),
        shortName: String(ev.shortName || ev.name || 'Match'),
        date: String(ev.date || ''),
        status,
        statusDetail: String(ev.status?.type?.shortDetail || ev.status?.type?.detail || status),
        clock: String(ev.status?.displayClock || ''),
        venue: [comp?.venue?.fullName, comp?.venue?.address?.city].filter(Boolean).join(', '),
        home: {
          name: String(homeRaw?.team?.displayName || homeRaw?.athlete?.displayName || 'Home'),
          abbr: String(homeRaw?.team?.abbreviation || homeRaw?.athlete?.shortName || 'HOM').slice(0, 8),
          logo: String(homeRaw?.team?.logo || ''),
          score: status === 'pre' ? null : parseScore(homeRaw?.score),
          scoreText: status === 'pre' ? '' : String(homeRaw?.score ?? ''),
          winner: Boolean(homeRaw?.winner),
          record: String(homeRaw?.records?.[0]?.summary || ''),
        },
        away: {
          name: String(awayRaw?.team?.displayName || awayRaw?.athlete?.displayName || 'Away'),
          abbr: String(awayRaw?.team?.abbreviation || awayRaw?.athlete?.shortName || 'AWY').slice(0, 8),
          logo: String(awayRaw?.team?.logo || ''),
          score: status === 'pre' ? null : parseScore(awayRaw?.score),
          scoreText: status === 'pre' ? '' : String(awayRaw?.score ?? ''),
          winner: Boolean(awayRaw?.winner),
          record: String(awayRaw?.records?.[0]?.summary || ''),
        },
        events,
      };
    });

    const payload = {
      ok: true,
      sport: feed.sport,
      league: leagueKey,
      leagueName,
      source: 'ESPN Public Sports API',
      fetchedAt: Date.now(),
      unavailable: false,
      notice: matches.length === 0 ? `No scheduled or active fixtures right now for ${leagueName}.` : undefined,
      matches,
    };
    sportsCache.set(cacheKey, { expiresAt: Date.now() + SPORTS_CACHE_TTL_MS, payload });
    return payload;
  }

  app.get('/api/sports/scoreboard', requireAuth, async (req: AuthedRequest, res: Response) => {
    const sport = String(req.query.sport || 'football').toLowerCase();
    const requestedLeague = String(req.query.league || '').toLowerCase();
    const leagueKey =
      requestedLeague && SPORTS_FEED_MAP[requestedLeague]
        ? requestedLeague
        : DEFAULT_LEAGUE_BY_SPORT[sport] || 'eng.1';
    try {
      const data = await fetchScoreboardData(leagueKey);
      res.json(data);
    } catch (error) {
      res.status(502).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to reach live sports provider.',
        code: 'SPORTS_FEED_UNAVAILABLE',
        status: 502,
        retryable: true,
      });
    }
  });

  app.get('/api/sports/news', requireAuth, async (req: AuthedRequest, res: Response) => {
    const sport = String(req.query.sport || 'football').toLowerCase();
    const leagueKey = DEFAULT_LEAGUE_BY_SPORT[sport] || 'eng.1';
    const feed = SPORTS_FEED_MAP[leagueKey] || SPORTS_FEED_MAP['eng.1'];
    const cacheKey = `news:${leagueKey}`;
    const cached = sportsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    try {
      const url = `https://site.api.espn.com/apis/site/v2/sports/${feed.espnPath}/news?limit=12`;
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'NEXORA-Sports/2040' },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        res.json({
          ok: true,
          sport: feed.sport,
          source: 'ESPN Public Sports API',
          fetchedAt: Date.now(),
          articles: [],
          notice: `News feed returned HTTP ${upstream.status}.`,
        });
        return;
      }
      const raw = (await upstream.json()) as {
        articles?: Array<{
          headline?: string;
          description?: string;
          published?: string;
          links?: { web?: { href?: string } };
          images?: Array<{ url?: string }>;
          byline?: string;
        }>;
      };
      const articles = (raw.articles || []).map((a) => ({
        headline: String(a.headline || ''),
        description: String(a.description || ''),
        published: String(a.published || ''),
        link: String(a.links?.web?.href || ''),
        image: String(a.images?.[0]?.url || ''),
        byline: String(a.byline || 'ESPN'),
      })).filter((a) => a.headline.length > 0);

      const payload = {
        ok: true,
        sport: feed.sport,
        leagueName: feed.label,
        source: 'ESPN Public Sports API',
        fetchedAt: Date.now(),
        articles,
      };
      sportsCache.set(cacheKey, { expiresAt: Date.now() + 60_000, payload });
      res.json(payload);
    } catch (error) {
      res.status(502).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to fetch sports news.',
        code: 'SPORTS_NEWS_UNAVAILABLE',
        status: 502,
        retryable: true,
      });
    }
  });

  app.get('/api/sports/standings', requireAuth, async (req: AuthedRequest, res: Response) => {
    const leagueKey = String(req.query.league || 'eng.1').toLowerCase();
    const feed = SPORTS_FEED_MAP[leagueKey] || SPORTS_FEED_MAP['eng.1'];
    const cacheKey = `standings:${leagueKey}`;
    const cached = sportsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    try {
      const url = `https://site.web.api.espn.com/apis/v2/sports/${feed.espnPath}/standings`;
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'NEXORA-Sports/2040' },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        res.json({
          ok: true,
          league: leagueKey,
          leagueName: feed.label,
          source: 'ESPN Public Sports API',
          fetchedAt: Date.now(),
          rows: [],
          notice: `Standings are currently unavailable for ${feed.label}.`,
        });
        return;
      }
      const raw = (await upstream.json()) as {
        children?: Array<{
          name?: string;
          standings?: {
            entries?: Array<{
              team?: { displayName?: string; abbreviation?: string; logos?: Array<{ href?: string }> };
              stats?: Array<{ name?: string; displayValue?: string; value?: number }>;
            }>;
          };
        }>;
      };
      const entries = raw.children?.[0]?.standings?.entries || [];
      const rows = entries.slice(0, 24).map((e, idx) => {
        const statMap = new Map((e.stats || []).map((s) => [s.name || '', s.displayValue || String(s.value ?? '')]));
        return {
          rank: Number(statMap.get('rank') || idx + 1),
          team: String(e.team?.displayName || 'Team'),
          abbr: String(e.team?.abbreviation || ''),
          logo: String(e.team?.logos?.[0]?.href || ''),
          played: statMap.get('gamesPlayed') || statMap.get('wins') || '-',
          wins: statMap.get('wins') || '-',
          draws: statMap.get('ties') || '-',
          losses: statMap.get('losses') || '-',
          diff: statMap.get('pointDifferential') || statMap.get('differential') || '-',
          points: statMap.get('points') || statMap.get('winPercent') || '-',
        };
      });
      const payload = {
        ok: true,
        league: leagueKey,
        leagueName: raw.children?.[0]?.name || feed.label,
        source: 'ESPN Public Sports API',
        fetchedAt: Date.now(),
        rows,
      };
      sportsCache.set(cacheKey, { expiresAt: Date.now() + 120_000, payload });
      res.json(payload);
    } catch (error) {
      res.status(502).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to fetch standings.',
        code: 'STANDINGS_UNAVAILABLE',
        status: 502,
        retryable: true,
      });
    }
  });

  // Server-verified non-monetary prediction point calculator (uses official completed ESPN result)
  app.post('/api/sports/verify-prediction', requireAuth, async (req: AuthedRequest, res: Response) => {
    const leagueKey = String(req.body?.league || 'eng.1').toLowerCase();
    const matchId = String(req.body?.matchId || '').trim();
    const predictedWinner = String(req.body?.predictedWinner || '');
    const predHome =
      typeof req.body?.predictedHomeScore === 'number' ? Math.round(req.body.predictedHomeScore) : null;
    const predAway =
      typeof req.body?.predictedAwayScore === 'number' ? Math.round(req.body.predictedAwayScore) : null;
    const predFirstGoal = String(req.body?.predictedFirstGoalTeam || 'none');

    if (!matchId || !['home', 'away', 'draw'].includes(predictedWinner)) {
      res.status(400).json({ ok: false, error: 'Valid matchId and predictedWinner are required.', code: 'BAD_REQUEST', status: 400 });
      return;
    }

    try {
      const sb = await fetchScoreboardData(leagueKey);
      const match = sb.matches.find((m) => m.id === matchId);
      if (!match) {
        res.status(404).json({
          ok: false,
          error: 'Match is not on the current official scoreboard yet. Check again after the match appears in official results.',
          code: 'MATCH_NOT_FOUND',
          status: 404,
        });
        return;
      }
      if (match.status !== 'post' || match.home.score === null || match.away.score === null) {
        res.status(409).json({
          ok: false,
          error: `Match has not finished yet (${match.statusDetail}). Points are only calculated after verified official results.`,
          code: 'MATCH_NOT_FINAL',
          status: 409,
        });
        return;
      }

      const actualHome = match.home.score;
      const actualAway = match.away.score;
      const actualWinner: 'home' | 'away' | 'draw' =
        actualHome > actualAway ? 'home' : actualAway > actualHome ? 'away' : 'draw';

      let points = 0;
      const parts: string[] = [];

      if (predictedWinner === actualWinner) {
        points += 10;
        parts.push(actualWinner === 'draw' ? 'Correct draw (+10)' : 'Correct winner (+10)');
      }
      if (predHome !== null && predAway !== null) {
        if (predHome === actualHome && predAway === actualAway) {
          points += 25;
          parts.push('Exact score (+25)');
        } else if (predHome - predAway === actualHome - actualAway) {
          points += 5;
          parts.push('Correct goal diff (+5)');
        }
      }
      if (predFirstGoal === 'home' || predFirstGoal === 'away') {
        const firstScoring = match.events.find((e) => e.scoringPlay);
        if (firstScoring) {
          const teamText = `${firstScoring.player}`.toLowerCase();
          if (
            (predFirstGoal === 'home' && teamText.includes(match.home.abbr.toLowerCase())) ||
            (predFirstGoal === 'away' && teamText.includes(match.away.abbr.toLowerCase()))
          ) {
            points += 5;
            parts.push('First goal team (+5)');
          }
        }
      }

      res.json({
        ok: true,
        verified: true,
        matchId,
        actualHomeScore: actualHome,
        actualAwayScore: actualAway,
        pointsAwarded: Math.max(0, points), // Never negative
        breakdown: parts.length > 0 ? parts.join(' · ') : 'No points earned (0 — no penalty)',
        verifiedAt: Date.now(),
      });
    } catch (error) {
      res.status(502).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Could not verify official result.',
        code: 'VERIFY_FAILED',
        status: 502,
      });
    }
  });

  // Register NEXORA 10 Global Features API routes (Weather, Air Quality, Sun, Countries, News, Alerts)
  registerGlobalRoutes(app);

  // Ensure unmatched /api/* routes ALWAYS return JSON (never HTML index.html)
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      ok: false,
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
      code: 'NOT_FOUND',
      status: 404,
      retryable: false,
    });
  });

  // Express JSON error handler for malformed JSON bodies or middleware errors on /api/*
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!req.originalUrl.startsWith('/api')) {
      next(err);
      return;
    }
    const e = err as { status?: number; type?: string; message?: string } | null;
    if (e?.type === 'entity.parse.failed' || e?.status === 400) {
      res.status(400).json({
        ok: false,
        error: 'Malformed JSON in request body.',
        code: 'INVALID_JSON',
        status: 400,
        retryable: false,
      });
      return;
    }
    res.status(e?.status && e.status >= 400 && e.status < 600 ? e.status : 500).json({
      ok: false,
      error: e?.message || 'Unexpected server error.',
      code: 'SERVER_ERROR',
      status: e?.status || 500,
      retryable: true,
    });
  });

  // WebSocket Server for Real-Time Presence, Typing, Live Rooms & WebRTC Call Signaling
  const wss = new WebSocketServer({ server, path: '/ws' });
  const liveRooms = new Map<string, Map<WebSocket, string>>();

  const broadcastRoomMembers = (roomId: string) => {
    const map = liveRooms.get(roomId);
    const memberUids = map ? Array.from(new Set(map.values())) : [];
    const packet = JSON.stringify({ type: 'room:members', roomId, memberUids, count: memberUids.length });
    if (!map) return;
    for (const sock of map.keys()) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(packet);
      }
    }
  };

  wss.on('connection', (ws: WebSocket) => {
    let authedUid: string | null = null;
    const joinedRooms = new Set<string>();

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        const type = String(msg.type || '');

        if (type === 'auth') {
          const token = String(msg.token || '');
          if (!token) {
            ws.send(JSON.stringify({ type: 'auth:error', error: 'Missing token' }));
            return;
          }
          try {
            const user = await verifyFirebaseToken(token);
            authedUid = user.uid;
            if (msg.hideActivity === true) {
              hiddenPresenceUids.add(authedUid);
            } else {
              hiddenPresenceUids.delete(authedUid);
            }
            if (!userSockets.has(authedUid)) {
              userSockets.set(authedUid, new Set());
            }
            userSockets.get(authedUid)!.add(ws);
            ws.send(
              JSON.stringify({
                type: 'auth:ok',
                uid: authedUid,
                onlineUids: getPublicOnlineUids(),
                lastSeen: getPublicLastSeen(),
              })
            );
            broadcastPresence();
            // Deliver any active pending call invitations if the user just came back online before expiry
            const now = Date.now();
            pruneExpiredCallInvites(now);
            for (const inv of pendingCallInvites.values()) {
              if (inv.calleeUid === authedUid && inv.expiresAtMs > now && ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: 'call:ring',
                    callId: inv.callId,
                    fromUid: inv.callerUid,
                    toUid: inv.calleeUid,
                    mode: inv.mode,
                    callerName: inv.callerName,
                    callerPhoto: inv.callerPhoto,
                    expiresAtMs: inv.expiresAtMs,
                  })
                );
              }
            }
          } catch {
            ws.send(JSON.stringify({ type: 'auth:error', error: 'Invalid token' }));
            ws.close(4001, 'Unauthorized');
          }
          return;
        }

        if (!authedUid) return;

        if (type === 'presence:visibility') {
          if (msg.hideActivity === true) {
            hiddenPresenceUids.add(authedUid);
          } else {
            hiddenPresenceUids.delete(authedUid);
          }
          broadcastPresence();
          return;
        }

        if (type === 'typing') {
          const targetUids = Array.isArray(msg.targetUids) ? msg.targetUids : [];
          for (const target of targetUids) {
            if (typeof target === 'string' && target !== authedUid) {
              sendToUser(target, {
                type: 'typing',
                conversationId: String(msg.conversationId || ''),
                fromUid: authedUid,
                isTyping: Boolean(msg.isTyping),
              });
            }
          }
          return;
        }

        if (type === 'message:receipt' || type === 'message:notify') {
          const targetUids = Array.isArray(msg.targetUids) ? msg.targetUids : [];
          for (const target of targetUids) {
            if (typeof target === 'string' && target !== authedUid) {
              sendToUser(target, {
                ...msg,
                fromUid: authedUid,
                ts: Date.now(),
              });
            }
          }
          return;
        }

        // Real-time Live Room presence & state synchronization
        if (type === 'room:join') {
          const roomId = String(msg.roomId || '').trim().slice(0, 120);
          if (!roomId || !/^[a-zA-Z0-9_:\-]+$/.test(roomId)) return;
          if (!liveRooms.has(roomId)) liveRooms.set(roomId, new Map());
          liveRooms.get(roomId)!.set(ws, authedUid);
          joinedRooms.add(roomId);
          broadcastRoomMembers(roomId);
          return;
        }

        if (type === 'room:leave') {
          const roomId = String(msg.roomId || '').trim().slice(0, 120);
          const map = liveRooms.get(roomId);
          if (map) {
            map.delete(ws);
            if (map.size === 0) liveRooms.delete(roomId);
          }
          joinedRooms.delete(roomId);
          broadcastRoomMembers(roomId);
          return;
        }

        if (type === 'room:sync') {
          const roomId = String(msg.roomId || '').trim().slice(0, 120);
          const map = liveRooms.get(roomId);
          if (!map || !joinedRooms.has(roomId)) return;
          const packet = JSON.stringify({
            type: 'room:sync',
            roomId,
            fromUid: authedUid,
            payload: msg.payload ?? {},
            ts: Date.now(),
          });
          for (const sock of map.keys()) {
            if (sock !== ws && sock.readyState === WebSocket.OPEN) {
              sock.send(packet);
            }
          }
          return;
        }

        // WebRTC Call Signaling relay (1:1 audio & video, supports offline queued invites & ringing ack)
        if (
          type === 'call:ring' ||
          type === 'call:ringing-ack' ||
          type === 'call:accept' ||
          type === 'call:decline' ||
          type === 'call:reject' ||
          type === 'call:offer' ||
          type === 'call:answer' ||
          type === 'call:ice' ||
          type === 'call:end' ||
          type === 'call:upgrade-video'
        ) {
          const toUid = String(msg.toUid || '');
          const callId = String(msg.callId || '');
          if (!toUid || toUid === authedUid) return;

          if (type === 'call:ring' && callId) {
            const now = Date.now();
            const exp = Number(msg.expiresAtMs || 0);
            pendingCallInvites.set(callId, {
              callId,
              callerUid: authedUid,
              calleeUid: toUid,
              mode: msg.mode === 'video' ? 'video' : 'audio',
              callerName: String(msg.callerName || 'NEXORA Member').slice(0, 80),
              callerPhoto: String(msg.callerPhoto || '').slice(0, 1500),
              expiresAtMs: Number.isFinite(exp) && exp > now ? Math.min(exp, now + 120_000) : now + 45_000,
              ackedRinging: false,
            });
          } else if (type === 'call:ringing-ack' && callId) {
            const inv = pendingCallInvites.get(callId);
            if (inv) inv.ackedRinging = true;
          } else if (
            (type === 'call:accept' || type === 'call:decline' || type === 'call:reject' || type === 'call:end') &&
            callId
          ) {
            pendingCallInvites.delete(callId);
          }

          const delivered = sendToUser(toUid, {
            ...msg,
            fromUid: authedUid,
          });
          if (type === 'call:ring' && !delivered) {
            ws.send(
              JSON.stringify({
                type: 'call:queued',
                callId,
                toUid,
                calleeOnline: false,
                expiresAtMs: Number(msg.expiresAtMs || Date.now() + 45_000),
              })
            );
          }
          return;
        }

        if (type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      for (const roomId of joinedRooms) {
        const map = liveRooms.get(roomId);
        if (map) {
          map.delete(ws);
          if (map.size === 0) liveRooms.delete(roomId);
          broadcastRoomMembers(roomId);
        }
      }
      joinedRooms.clear();

      if (!authedUid) return;
      const set = userSockets.get(authedUid);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          userSockets.delete(authedUid);
          lastSeenMap.set(authedUid, Date.now());
          broadcastPresence();
        }
      }
    });
  });

  // Mount Vite in dev or serve static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXORA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NEXORA server:', err);
  process.exit(1);
});
