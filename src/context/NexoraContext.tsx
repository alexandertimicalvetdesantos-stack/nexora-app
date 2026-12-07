import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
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
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  friendshipDocId,
  directConversationId,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  ADMIN_EMAIL,
  type Profile,
  type UserPrivate,
  type FriendRequestDoc,
  type FriendshipDoc,
  type BlockDoc,
  type NotificationDoc,
  type BookmarkDoc,
  type NoteDoc,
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
  phase: 'ringing' | 'connecting' | 'connected' | 'reconnecting' | 'ended';
  durationSeconds: number;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  isScreenSharing: boolean;
  facingMode: 'user' | 'environment';
  minimized: boolean;
  statusNote?: string;
}

interface NexoraContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  myProfile: Profile | null;
  myPrivate: UserPrivate | null;
  profilesMap: Record<string, Profile>;
  profilesList: Profile[];
  friendships: FriendshipDoc[];
  friendRequests: FriendRequestDoc[];
  blocks: BlockDoc[];
  notifications: NotificationDoc[];
  unreadNotifications: number;
  bookmarks: BookmarkDoc[];
  notes: NoteDoc[];
  onlineUids: Set<string>;
  lastSeenMap: Record<string, number>;
  wsConnected: boolean;
  typingByConv: Record<string, string[]>;
  darkMode: boolean;
  toggleDarkMode: () => void;
  sessionSeconds: number;
  toast: { id: number; text: string; tone?: 'info' | 'success' | 'error' } | null;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
  // Auth
  signInWithGoogle: () => Promise<void>;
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
  createNotification: (recipientUid: string, kind: string, title: string, body?: string, targetId?: string) => Promise<void>;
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
  endCall: (reason?: 'ended' | 'missed' | 'declined') => Promise<void>;
  toggleCallMute: () => void;
  toggleCallCamera: () => void;
  toggleCallSpeaker: () => void;
  switchCallCamera: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  upgradeCallToVideo: () => Promise<void>;
  setCallMinimized: (min: boolean) => void;
}

const NexoraContext = createContext<NexoraContextValue | null>(null);

const ICE_SERVERS: RTCIceServer[] = [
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
  const [authReady, setAuthReady] = useState(false);
  const [myPrivate, setMyPrivate] = useState<UserPrivate | null>(null);
  const [profilesList, setProfilesList] = useState<Profile[]>([]);
  const [friendships, setFriendships] = useState<FriendshipDoc[]>([]);
  const [sentRequests, setSentRequests] = useState<FriendRequestDoc[]>([]);
  const [receivedRequests, setReceivedRequests] = useState<FriendRequestDoc[]>([]);
  const [blocks, setBlocks] = useState<BlockDoc[]>([]);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkDoc[]>([]);
  const [notes, setNotes] = useState<NoteDoc[]>([]);

  const [onlineUids, setOnlineUids] = useState<Set<string>>(new Set());
  const [lastSeenMap, setLastSeenMap] = useState<Record<string, number>>({});
  const [wsConnected, setWsConnected] = useState(false);
  const [typingByConv, setTypingByConv] = useState<Record<string, string[]>>({});
  const [toast, setToast] = useState<{ id: number; text: string; tone?: 'info' | 'success' | 'error' } | null>(null);
  const [sessionSeconds, setSessionSeconds] = useState(0);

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
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const activeCallRef = useRef<ActiveCallState | null>(null);
  activeCallRef.current = activeCall;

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

  // Apply accessibility font size & reduced motion from private settings
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('reduced-motion', Boolean(myPrivate?.reducedMotion));
    if (myPrivate?.fontSize === 'sm') root.style.fontSize = '14px';
    else if (myPrivate?.fontSize === 'lg') root.style.fontSize = '18px';
    else root.style.fontSize = '16px';
  }, [myPrivate?.reducedMotion, myPrivate?.fontSize]);

  // Real session screen-time tracker (Digital Wellbeing)
  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setSessionSeconds((s) => s + 1);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [user]);

  // Firebase Auth listener + auto-provision profile & private record
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        try {
          const profileRef = doc(db, 'profiles', fbUser.uid);
          const profileSnap = await getDoc(profileRef);
          if (!profileSnap.exists()) {
            const baseName = fbUser.displayName || fbUser.email?.split('@')[0] || 'NEXORA Member';
            const username = sanitizeUsername(
              (fbUser.email?.split('@')[0] || baseName) + '_' + fbUser.uid.slice(0, 4),
              fbUser.uid
            );
            await setDoc(profileRef, {
              uid: fbUser.uid,
              username,
              displayName: baseName.slice(0, 80),
              bio: '',
              location: '',
              website: '',
              photoURL: (fbUser.photoURL || '').slice(0, 500),
              coverURL: '',
              isPrivate: false,
              isVerified: false,
              theme: 'purple',
              friendsCount: 0,
              hideActivityStatus: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const userRef = doc(db, 'users', fbUser.uid);
          const userSnap = await getDoc(userRef);
          if (!userSnap.exists()) {
            await setDoc(userRef, {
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
        } catch (err) {
          console.error('Error provisioning user record:', err);
        }
      } else {
        setMyPrivate(null);
        setProfilesList([]);
        setFriendships([]);
        setSentRequests([]);
        setReceivedRequests([]);
        setBlocks([]);
        setNotifications([]);
        setBookmarks([]);
        setNotes([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = user?.uid || null;
  const isAdmin = Boolean(user && user.emailVerified && user.email === ADMIN_EMAIL);

  // Live Firestore subscriptions (strictly gated on authReady && uid, bounded with limit)
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubs: Array<() => void> = [];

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
        query(collection(db, 'profiles'), limit(200)),
        (snap) => {
          setProfilesList(snap.docs.map((d) => d.data() as Profile));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'profiles')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'friendships'), limit(400)),
        (snap) => {
          setFriendships(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendshipDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'friendRequests'), where('fromUid', '==', uid), limit(150)),
        (snap) => {
          setSentRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'friendRequests'), where('toUid', '==', uid), limit(150)),
        (snap) => {
          setReceivedRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'blocks'), where('blockerUid', '==', uid), limit(150)),
        (snap) => {
          setBlocks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BlockDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'blocks')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(100)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationDoc, 'id'>) }));
          items.sort((a, b) => {
            const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
            const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
            return bm - am;
          });
          setNotifications(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'bookmarks'), where('uid', '==', uid), limit(200)),
        (snap) => {
          setBookmarks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookmarkDoc, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'bookmarks')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notes'), where('privacy', 'in', ['public', 'friends']), limit(100)),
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

    return () => {
      for (const u of unsubs) u();
    };
  }, [authReady, uid]);

  const profilesMap = useMemo(() => {
    const map: Record<string, Profile> = {};
    for (const p of profilesList) map[p.uid] = p;
    return map;
  }, [profilesList]);

  const profilesMapRef = useRef(profilesMap);
  profilesMapRef.current = profilesMap;

  const myProfile = uid ? profilesMap[uid] || null : null;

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

  // WebRTC cleanup helper
  const cleanupCallMedia = useCallback(() => {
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

  // Call duration timer ONLY increments when actual WebRTC connection is established
  useEffect(() => {
    if (!activeCall || activeCall.phase !== 'connected') return;
    const t = window.setInterval(() => {
      setActiveCall((prev) => (prev && prev.phase === 'connected' ? { ...prev, durationSeconds: prev.durationSeconds + 1 } : prev));
    }, 1000);
    return () => window.clearInterval(t);
  }, [activeCall?.phase]);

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
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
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

            if (type === 'call:ring') {
              if (activeCallRef.current) {
                sendWs({ type: 'call:decline', callId: String(msg.callId || ''), toUid: String(msg.fromUid || '') });
                return;
              }
              const fromUid = String(msg.fromUid || '');
              const peer = profilesMapRef.current[fromUid];
              setActiveCall({
                callId: String(msg.callId || ''),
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
              });
              return;
            }

            if (type === 'call:unavailable') {
              const callId = String(msg.callId || '');
              if (activeCallRef.current?.callId === callId) {
                updateDoc(doc(db, 'calls', callId), {
                  status: 'missed',
                  updatedAt: serverTimestamp(),
                }).catch(() => {});
                cleanupCallMedia();
                setActiveCall(null);
                showToast('Friend is currently offline (missed call logged).', 'info');
              }
              return;
            }

            if (type === 'call:accept') {
              const current = activeCallRef.current;
              if (!current || current.callId !== String(msg.callId || '')) return;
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

            if (type === 'call:decline' || type === 'call:end') {
              const callId = String(msg.callId || '');
              if (activeCallRef.current?.callId === callId) {
                cleanupCallMedia();
                setActiveCall(null);
                showToast(type === 'call:decline' ? 'Call declined.' : 'Call ended.', 'info');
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
      const peer = profilesMap[peerUid];
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: mode === 'video' ? { facingMode: 'user' } : false,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);

        const callRef = await addDoc(collection(db, 'calls'), {
          callerUid: uid,
          calleeUid: peerUid,
          participants: [uid, peerUid],
          mode,
          status: 'ringing',
          durationSeconds: 0,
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
          phase: 'ringing',
          durationSeconds: 0,
          isMuted: false,
          isCameraOff: mode !== 'video',
          isSpeakerOn: true,
          isScreenSharing: false,
          facingMode: 'user',
          minimized: false,
        });

        sendWs({
          type: 'call:ring',
          callId: callRef.id,
          toUid: peerUid,
          mode,
          callerName: myProfile?.displayName || user.displayName || 'NEXORA Member',
          callerPhoto: myProfile?.photoURL || user.photoURL || '',
        });
      } catch (err) {
        cleanupCallMedia();
        showToast(
          err instanceof Error ? `Camera/Microphone error: ${err.message}` : 'Unable to start call.',
          'error'
        );
      }
    },
    [cleanupCallMedia, createPeerConnection, myProfile, profilesMap, sendWs, showToast, uid, user]
  );

  const acceptCall = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current || !uid) return;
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
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to access microphone/camera.', 'error');
      await endCall('declined');
    }
  }, [createPeerConnection, sendWs, showToast, uid]);

  const endCall = useCallback(
    async (reason: 'ended' | 'missed' | 'declined' = 'ended') => {
      const current = activeCallRef.current;
      if (!current) return;
      sendWs({
        type: reason === 'declined' ? 'call:decline' : 'call:end',
        callId: current.callId,
        toUid: current.peerUid,
      });
      const finalStatus =
        current.phase === 'connected' ? 'ended' : reason === 'declined' ? 'declined' : 'missed';
      updateDoc(doc(db, 'calls', current.callId), {
        status: finalStatus,
        durationSeconds: current.durationSeconds,
        mode: current.mode,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      cleanupCallMedia();
      setActiveCall(null);
    },
    [cleanupCallMedia, sendWs]
  );

  const declineCall = useCallback(async () => {
    await endCall('declined');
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
  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const logout = useCallback(async () => {
    stopTrackPreview();
    if (activeCallRef.current) await endCall('ended');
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
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`);
      }
    },
    [sendWs, showToast, uid]
  );

  // Notification helper
  const createNotification = useCallback(
    async (recipientUid: string, kind: string, title: string, body = '', targetId = '') => {
      if (!uid || !recipientUid || recipientUid === uid) return;
      try {
        await addDoc(collection(db, 'notifications'), {
          recipientUid,
          actorUid: uid,
          kind: kind.slice(0, 40),
          title: title.slice(0, 120),
          body: body.slice(0, 240),
          targetId: targetId.slice(0, 128),
          isRead: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // non-blocking notification write
      }
    },
    [uid]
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
      if (!uid || targetUid === uid) return;
      const current = getFriendshipStatus(targetUid);
      if (current !== 'NONE') return;
      const reqId = `${uid}__${targetUid}`;
      const existingReq = friendRequests.find((r) => r.id === reqId);
      try {
        if (existingReq) {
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
    [createNotification, friendRequests, getFriendshipStatus, myProfile?.displayName, showToast, uid]
  );

  const cancelFriendRequest = useCallback(
    async (targetUid: string) => {
      if (!uid) return;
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
        const batch = writeBatch(db);
        batch.update(doc(db, 'friendRequests', reqId), {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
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
      if (!uid) return;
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
        const batch = writeBatch(db);
        batch.delete(doc(db, 'friendships', fid));
        if ((profilesMap[uid]?.friendsCount || 0) > 0) {
          batch.update(doc(db, 'profiles', uid), {
            friendsCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
        }
        if ((profilesMap[targetUid]?.friendsCount || 0) > 0) {
          batch.update(doc(db, 'profiles', targetUid), {
            friendsCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        showToast('Removed from friends.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `friendships/${fid}`);
      }
    },
    [profilesMap, showToast, uid]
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
      const convId = directConversationId(uid, targetUid);
      const ref = doc(db, 'conversations', convId);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          isGroup: false,
          title: '',
          members: [uid, targetUid].sort(),
          createdBy: uid,
          lastMessageText: '',
          lastMessageSenderUid: '',
          theme: 'purple',
          disappearingSeconds: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return convId;
    },
    [uid]
  );

  const toggleDarkMode = useCallback(() => setDarkMode((d) => !d), []);

  const value: NexoraContextValue = {
    user,
    authReady,
    isAdmin,
    myProfile,
    myPrivate,
    profilesMap,
    profilesList,
    friendships,
    friendRequests,
    blocks,
    notifications,
    unreadNotifications,
    bookmarks,
    notes,
    onlineUids,
    lastSeenMap,
    wsConnected,
    typingByConv,
    darkMode,
    toggleDarkMode,
    sessionSeconds,
    toast,
    showToast,
    signInWithGoogle,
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
  };

  return <NexoraContext.Provider value={value}>{children}</NexoraContext.Provider>;
}

export function useNexora() {
  const ctx = useContext(NexoraContext);
  if (!ctx) throw new Error('useNexora must be used inside NexoraProvider');
  return ctx;
}
