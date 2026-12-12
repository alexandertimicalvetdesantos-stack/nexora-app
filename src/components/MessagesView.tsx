import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Send,
  Phone,
  Video,
  Paperclip,
  Mic,
  Square,
  Users,
  Check,
  CheckCheck,
  Clock,
  Reply,
  Copy,
  Trash2,
  Pencil,
  Languages,
  Image as ImageIcon,
  Download,
  X,
  ArrowLeft,
  MessageSquare,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Smile,
  Palette,
  Pin,
  PinOff,
  Forward,
  Bell,
  BellOff,
  Archive,
  ArchiveRestore,
  MoreHorizontal,
  ChevronUp,
  ChevronDown,
  Eraser,
  SlidersHorizontal,
  Shield,
  UserPlus,
  UserMinus,
  LogOut,
  Camera,
  FileText,
  AlertCircle,
  RotateCcw,
  MapPin,
  Navigation,
  ExternalLink,
  Sparkles,
  LocateFixed,
  Folder,
  FolderPlus,
  CalendarClock,
  AudioLines,
  MicOff,
  Loader2,
} from 'lucide-react';
import {
  collection,
  addDoc,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
  arrayUnion,
  arrayRemove,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  formatFirestoreError,
  formatLastSeen,
  formatRelativeTime,
  handleFirestoreError,
  isSafeUrl,
  uploadChatMediaFile,
  OperationType,
} from '../lib/firebase';
import {
  uploadMediaFiles,
  uploadMediaFilesWithProgress,
  callNexoraChatGpt,
  transcribeAudioWithOpenAi,
  notifyMessageRecipients,
} from '../lib/api';
import {
  VOICE_TO_TEXT_LANGUAGES,
  isSpeechRecognitionSupported,
  safeParseVaultJson,
  startBrowserVoiceDictation,
  type ChatFolderPayload,
  type ScheduledMessagePayload,
  type SpeechRecognitionController,
} from '../lib/security';
import {
  CHAT_THEME_LIST,
  ACCENT_COLOR_LIST,
  getResolvedChatTheme,
  getResolvedAccentColor,
  type ChatThemeId,
  type AccentColorId,
} from '../lib/chatThemes';
import { useNexora } from '../context/NexoraContext';
import { Avatar } from './Avatar';
import type { CallLogDoc, ConversationDoc, LocationPayload, MessageDoc, PostDoc } from '../types';

const CHAT_WALLPAPERS: Array<{ id: string; label: string; bgClass: string; previewClass: string }> = [
  {
    id: 'default',
    label: 'Theme Default',
    bgClass: '',
    previewClass: 'bg-gradient-to-br from-purple-500/20 via-pink-500/15 to-orange-500/20 border border-dashed border-purple-400/50',
  },
  {
    id: 'aurora',
    label: 'Aurora Mist',
    bgClass: 'bg-gradient-to-br from-purple-100/80 via-pink-50/70 to-orange-50/80 dark:from-[#1B102E] dark:via-[#141126] dark:to-[#1F121D]',
    previewClass: 'bg-gradient-to-br from-purple-400/50 via-pink-300/40 to-orange-300/50',
  },
  {
    id: 'sunset',
    label: 'Sunset Glow',
    bgClass: 'bg-gradient-to-b from-orange-50/90 via-rose-50/70 to-purple-50/80 dark:from-[#211216] dark:via-[#19111B] dark:to-[#130E1F]',
    previewClass: 'bg-gradient-to-br from-orange-400/50 to-pink-500/50',
  },
  {
    id: 'midnight',
    label: 'Deep Cosmos',
    bgClass: 'bg-gradient-to-b from-slate-100 to-indigo-100/70 dark:from-[#090B14] dark:via-[#11152B] dark:to-[#0C1021]',
    previewClass: 'bg-gradient-to-br from-slate-800 to-indigo-900',
  },
  {
    id: 'emerald',
    label: 'Northern Light',
    bgClass: 'bg-gradient-to-br from-teal-50/90 to-cyan-50/80 dark:from-[#0C191A] dark:to-[#0E1320]',
    previewClass: 'bg-gradient-to-br from-teal-400/50 to-cyan-500/50',
  },
];

const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍', '🔥', '🎉'];

const TRANSLATE_LANGUAGES = [
  'English',
  'Nepali',
  'Hindi',
  'Spanish',
  'French',
  'Arabic',
  'Chinese',
  'Japanese',
  'Korean',
  'German',
  'Portuguese',
];

const FOLDER_DOT_CLASSES: Record<ChatFolderPayload['color'], string> = {
  purple: 'bg-purple-500',
  pink: 'bg-pink-500',
  orange: 'bg-orange-500',
  blue: 'bg-blue-500',
  emerald: 'bg-emerald-500',
};

type CallFilter = 'all' | 'missed' | 'incoming' | 'outgoing' | 'audio' | 'video';

interface PendingAttachment {
  id: string;
  file: File;
  kind: 'image' | 'video' | 'voice' | 'file';
  previewUrl: string;
  fileName: string;
  fileSize: number;
  durationSeconds?: number;
  status: 'uploading' | 'uploaded' | 'failed';
  progress: number;
  uploadedUrl?: string;
  error?: string;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatCallDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m ${secs}s`;
  }
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

function formatExactDateTime(value: unknown): string {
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
  if (!ms) return '';
  return new Date(ms).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatMessageTime(value: unknown): string {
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
  if (!ms) return 'Now';
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

interface MessagesViewProps {
  initialConversationId?: string | null;
  pendingSharePost?: PostDoc | null;
  onClearPendingShare?: () => void;
  onOpenProfile: (uid: string) => void;
}

export function MessagesView({
  initialConversationId,
  pendingSharePost,
  onClearPendingShare,
  onOpenProfile,
}: MessagesViewProps) {
  const {
    user,
    myProfile,
    myPrivate,
    profilesMap,
    ensureProfilesLoaded,
    blocks,
    getFriendshipStatus,
    conversations,
    setActiveOpenConversationId,
    enableWebPush,
    onlineUids,
    lastSeenMap,
    typingByConv,
    sendTyping,
    getFriendUids,
    openDirectConversation,
    startCall,
    showToast,
  } = useNexora();

  const myUid = user?.uid || '';
  const [sideTab, setSideTab] = useState<'chats' | 'calls'>('chats');
  const [chatBucket, setChatBucket] = useState<'active' | 'archived'>('active');
  const [calls, setCalls] = useState<CallLogDoc[]>([]);
  const [callFilter, setCallFilter] = useState<CallFilter>('all');
  const [confirmClearCalls, setConfirmClearCalls] = useState(false);
  const [clearingCalls, setClearingCalls] = useState(false);

  const [selectedConvId, setSelectedConvId] = useState<string | null>(initialConversationId || null);
  const [messages, setMessages] = useState<MessageDoc[]>([]);
  const [searchText, setSearchText] = useState('');
  const [msgText, setMsgText] = useState('');
  const [replyTo, setReplyTo] = useState<MessageDoc | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessageDoc | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<MessageDoc | null>(null);
  const [actionMsg, setActionMsg] = useState<MessageDoc | null>(null);
  const [translatedMap, setTranslatedMap] = useState<Record<string, string>>({});
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [mediaGalleryOpen, setMediaGalleryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [chatSearchIndex, setChatSearchIndex] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<PendingAttachment | null>(null);
  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);
  const [confirmDeleteConv, setConfirmDeleteConv] = useState(false);
  const [deletingConv, setDeletingConv] = useState(false);
  const [savingThemePrefs, setSavingThemePrefs] = useState(false);
  const [previewThemeId, setPreviewThemeId] = useState<ChatThemeId>('classic_minimal');
  const [previewAccentId, setPreviewAccentId] = useState<AccentColorId>('purple');
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [locLat, setLocLat] = useState('');
  const [locLng, setLocLng] = useState('');
  const [locLabel, setLocLabel] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [locLiveMode, setLocLiveMode] = useState(false);
  const [locLiveDuration, setLocLiveDuration] = useState<number>(60);
  const [capturingGps, setCapturingGps] = useState(false);
  const [clearedConvAt, setClearedConvAt] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem('nexora_cleared_chats');
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [groupMode, setGroupMode] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupPicked, setGroupPicked] = useState<string[]>([]);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [groupMemberSearch, setGroupMemberSearch] = useState('');
  const [groupAddOpen, setGroupAddOpen] = useState(false);
  const [savingGroupInfo, setSavingGroupInfo] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordDurationRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // #6 Chat Folders & Multi-language Translation
  const [chatFolders, setChatFolders] = useState<Array<{ id: string; data: ChatFolderPayload }>>([]);
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [foldersModalOpen, setFoldersModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState<ChatFolderPayload['color']>('purple');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [savingFolder, setSavingFolder] = useState(false);
  const [translateLang, setTranslateLang] = useState('English');

  // #5 Scheduled Messages
  const [scheduledMsgs, setScheduledMsgs] = useState<Array<{ id: string; data: ScheduledMessagePayload }>>([]);
  const [schedBannerExpanded, setSchedBannerExpanded] = useState(false);
  const [scheduleMsgOpen, setScheduleMsgOpen] = useState(false);
  const [scheduleMsgText, setScheduleMsgText] = useState('');
  const [scheduleMsgAt, setScheduleMsgAt] = useState(() => {
    const dt = new Date(Date.now() + 30 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  });
  const [savingScheduleMsg, setSavingScheduleMsg] = useState(false);

  // #7 Voice-to-Text Dictation & Whisper Voice Message Transcription
  const [dictatingMsg, setDictatingMsg] = useState(false);
  const [dictateLangMsg, setDictateLangMsg] = useState('en-US');
  const [interimMsgSpeech, setInterimMsgSpeech] = useState('');
  const msgDictationRef = useRef<SpeechRecognitionController | null>(null);
  const [transcriptMap, setTranscriptMap] = useState<Record<string, string>>({});
  const [transcribingId, setTranscribingId] = useState<string | null>(null);
  const [transcriptNoticeMap, setTranscriptNoticeMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialConversationId) {
      setSelectedConvId(initialConversationId);
      setSideTab('chats');
    }
  }, [initialConversationId]);

  useEffect(() => {
    setActiveOpenConversationId(selectedConvId);
    return () => setActiveOpenConversationId(null);
  }, [selectedConvId, setActiveOpenConversationId]);

  useEffect(() => {
    setChatSearchOpen(false);
    setChatSearchQuery('');
    setSettingsOpen(false);
    setConfirmClearChat(false);
    setConfirmDeleteConv(false);
    setLocationModalOpen(false);
    setGroupAddOpen(false);
    setGroupMemberSearch('');
    setMediaGalleryOpen(false);
    setActionMsg(null);
    setReplyTo(null);
    setEditingMsg(null);
    setPendingAttachment((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  }, [selectedConvId]);

  // Ensure peer profiles (names & avatars/logos) are always hydrated for chats, messages, and call history
  useEffect(() => {
    const uids = new Set<string>();
    for (const c of conversations) {
      for (const m of c.members || []) uids.add(m);
    }
    for (const call of calls) {
      if (call.callerUid) uids.add(call.callerUid);
      if (call.calleeUid) uids.add(call.calleeUid);
    }
    for (const m of messages) {
      if (m.senderUid) uids.add(m.senderUid);
    }
    const list = Array.from(uids).filter((id) => id && !profilesMap[id]);
    if (list.length > 0) {
      void ensureProfilesLoaded(list);
    }
  }, [calls, conversations, ensureProfilesLoaded, messages, profilesMap]);

  // Recording timer
  useEffect(() => {
    if (!recording) {
      setRecordSeconds(0);
      return;
    }
    recordDurationRef.current = 0;
    const t = window.setInterval(() => {
      recordDurationRef.current += 1;
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [recording]);

  // Subscribe to call logs
  useEffect(() => {
    if (!myUid) return;
    const unsubCalls = onSnapshot(
      query(collection(db, 'calls'), where('participants', 'array-contains', myUid), limit(80)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CallLogDoc, 'id'>) }))
          .filter((c) => !Array.isArray(c.hiddenForUids) || !c.hiddenForUids.includes(myUid));
        list.sort((a, b) => {
          const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          return bm - am;
        });
        setCalls(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'calls')
    );

    const unsubVault = onSnapshot(
      query(collection(db, 'userVault', myUid, 'items'), limit(80)),
      (snap) => {
        const nextFolders: Array<{ id: string; data: ChatFolderPayload }> = [];
        const nextSched: Array<{ id: string; data: ScheduledMessagePayload }> = [];
        for (const itemDoc of snap.docs) {
          const row = itemDoc.data() as { kind?: string; payloadJson?: string };
          if (row.kind === 'chat_folder') {
            const parsed = safeParseVaultJson<ChatFolderPayload | null>(row.payloadJson, null);
            if (parsed && parsed.name) {
              nextFolders.push({
                id: itemDoc.id,
                data: {
                  name: parsed.name,
                  color: parsed.color || 'purple',
                  conversationIds: Array.isArray(parsed.conversationIds) ? parsed.conversationIds : [],
                  createdAtMs: parsed.createdAtMs || 0,
                },
              });
            }
          } else if (row.kind === 'scheduled_message') {
            const parsed = safeParseVaultJson<ScheduledMessagePayload | null>(row.payloadJson, null);
            if (parsed && parsed.conversationId) {
              nextSched.push({ id: itemDoc.id, data: parsed });
            }
          }
        }
        nextFolders.sort((a, b) => a.data.createdAtMs - b.data.createdAtMs);
        nextSched.sort((a, b) => a.data.scheduledAtMs - b.data.scheduledAtMs);
        setChatFolders(nextFolders);
        setScheduledMsgs(nextSched);
      },
      () => {}
    );

    return () => {
      unsubCalls();
      unsubVault();
    };
  }, [myUid]);

  useEffect(() => {
    return () => {
      msgDictationRef.current?.stop();
      msgDictationRef.current = null;
    };
  }, []);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) || null,
    [conversations, selectedConvId]
  );

  useEffect(() => {
    setGroupNameDraft(activeConv?.title || '');
    setPreviewThemeId(getResolvedChatTheme(activeConv?.theme || myPrivate?.defaultChatTheme).id);
    setPreviewAccentId(getResolvedAccentColor(activeConv?.accentColor || myPrivate?.defaultAccentColor).id);
  }, [activeConv?.id, activeConv?.title, activeConv?.theme, activeConv?.accentColor, myPrivate?.defaultChatTheme, myPrivate?.defaultAccentColor]);

  // Clear unread counter whenever user opens/views active conversation
  useEffect(() => {
    if (!myUid || !activeConv) return;
    const unreadVal = activeConv.unreadByUid?.[myUid] || 0;
    const updatedMs = (activeConv.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
    const lastReadMs = activeConv.lastReadMsByUid?.[myUid] || 0;
    if (unreadVal > 0 || (Boolean(activeConv.lastMessageSenderUid) && activeConv.lastMessageSenderUid !== myUid && updatedMs > lastReadMs)) {
      const nextUnreadMap = { ...(activeConv.unreadByUid || {}), [myUid]: 0 };
      const nextReadMap = { ...(activeConv.lastReadMsByUid || {}), [myUid]: Date.now() };
      updateDoc(doc(db, 'conversations', activeConv.id), {
        unreadByUid: nextUnreadMap,
        lastReadMsByUid: nextReadMap,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, [activeConv, myUid]);

  const isMemberOfSelectedConv = Boolean(activeConv && myUid && activeConv.members.includes(myUid));

  // Subscribe to messages inside selected conversation + mark Seen receipts
  useEffect(() => {
    if (!selectedConvId || !myUid || !isMemberOfSelectedConv) {
      setMessages([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'conversations', selectedConvId, 'messages'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MessageDoc, 'id'>) }))
          .filter((m) => !Array.isArray(m.deletedForUids) || !m.deletedForUids.includes(myUid));
        list.sort((a, b) => {
          const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          return am - bm;
        });
        setMessages(list);

        const nowMs = Date.now();
        for (const m of list) {
          const alreadyReadByMe = Array.isArray(m.readByUids) && m.readByUids.includes(myUid);
          if (m.senderUid !== myUid && (m.status !== 'read' || !alreadyReadByMe)) {
            updateDoc(doc(db, 'conversations', selectedConvId, 'messages', m.id), {
              status: 'read',
              deliveredToUids: arrayUnion(myUid),
              readByUids: arrayUnion(myUid),
              readAtMs: nowMs,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }
        window.setTimeout(() => {
          if (!chatSearchOpen) {
            bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
          }
        }, 60);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${selectedConvId}/messages`)
    );
    return unsub;
  }, [myUid, selectedConvId, isMemberOfSelectedConv, chatSearchOpen]);

  const getConversationRestriction = (conv: ConversationDoc | null): string | null => {
    if (!conv || conv.isGroup || !myUid) return null;
    const peerUid = conv.members.find((m) => m !== myUid);
    if (!peerUid) return null;
    if (blocks.some((b) => b.blockedUid === peerUid && b.kind === 'block')) {
      return 'You blocked this user. Unblock them to send messages.';
    }
    const peerProfile = profilesMap[peerUid];
    if (peerProfile?.messagePrivacy === 'friends' && getFriendshipStatus(peerUid) !== 'FRIENDS') {
      return `${peerProfile.displayName} only accepts messages from accepted friends.`;
    }
    return null;
  };

  const activeChatRestriction = useMemo(
    () => getConversationRestriction(activeConv),
    [activeConv, blocks, profilesMap, getFriendshipStatus, myUid] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const sendMessage = async (payload: {
    text: string;
    kind: MessageDoc['kind'];
    mediaUrl?: string;
    fileName?: string;
    durationSeconds?: number;
    locationData?: LocationPayload;
    targetConv?: ConversationDoc;
    isForwarded?: boolean;
    forwardedFromName?: string;
    retryTempId?: string;
    replyToIdOverride?: string;
    replyToTextOverride?: string;
  }) => {
    const conv = payload.targetConv || activeConv;
    if (!myUid || !conv) return;

    const restriction = getConversationRestriction(conv);
    if (restriction) {
      showToast(restriction, 'error');
      return;
    }

    if (editingMsg && !payload.targetConv && !payload.retryTempId) {
      const nextText = payload.text.trim().slice(0, 2000);
      try {
        await updateDoc(doc(db, 'conversations', conv.id, 'messages', editingMsg.id), {
          text: nextText,
          isEdited: true,
          updatedAt: serverTimestamp(),
        });
        const latestMsg = messages[messages.length - 1];
        if (latestMsg?.id === editingMsg.id) {
          await updateDoc(doc(db, 'conversations', conv.id), {
            lastMessageText: nextText.slice(0, 300),
            lastMessageSenderUid: myUid,
            updatedAt: serverTimestamp(),
          });
        }
        setEditingMsg(null);
        setMsgText('');
      } catch (err) {
        showToast(formatFirestoreError(err).message, 'error');
        handleFirestoreError(err, OperationType.UPDATE, `conversations/${conv.id}/messages/${editingMsg.id}`);
      }
      return;
    }

    const sanitizedLocation: LocationPayload | undefined =
      payload.kind === 'location' && payload.locationData
        ? {
            lat: Number(payload.locationData.lat),
            lng: Number(payload.locationData.lng),
            ...(payload.locationData.label?.trim() ? { label: payload.locationData.label.trim().slice(0, 160) } : {}),
            ...(payload.locationData.address?.trim() ? { address: payload.locationData.address.trim().slice(0, 200) } : {}),
            ...(typeof payload.locationData.isLive === 'boolean' ? { isLive: payload.locationData.isLive } : {}),
            ...(typeof payload.locationData.expiresAtMs === 'number' && payload.locationData.expiresAtMs > 0
              ? { expiresAtMs: Math.round(payload.locationData.expiresAtMs) }
              : {}),
          }
        : undefined;

    const isCurrentThread = conv.id === selectedConvId;
    const activeReplyId = payload.replyToIdOverride ?? (isCurrentThread ? replyTo?.id : undefined);
    const activeReplyText =
      payload.replyToTextOverride ??
      (replyTo && isCurrentThread ? (replyTo.text || `[${replyTo.kind}]`).slice(0, 200) : undefined);

    const tempId = payload.retryTempId || `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (isCurrentThread) {
      if (payload.retryTempId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, _localState: 'sending', _errorText: undefined } : m))
        );
      } else {
        const optimistic: MessageDoc = {
          id: tempId,
          senderUid: myUid,
          text: payload.text,
          kind: payload.kind,
          mediaUrl: payload.mediaUrl,
          fileName: payload.fileName,
          durationSeconds: payload.durationSeconds,
          locationData: sanitizedLocation,
          replyToId: activeReplyId,
          replyToText: activeReplyText,
          isForwarded: payload.isForwarded,
          forwardedFromName: payload.forwardedFromName,
          status: 'sent',
          isEdited: false,
          isDeleted: false,
          _localState: 'sending',
        };
        setMessages((prev) => [...prev, optimistic]);
        setMsgText('');
        setReplyTo(null);
        sendTyping(conv.id, conv.members, false);
      }
    }

    const onlinePeers = conv.members.filter((m) => m !== myUid && onlineUids.has(m));
    const anyPeerOnline = onlinePeers.length > 0;
    const previewSummary = (
      payload.kind === 'location'
        ? `${sanitizedLocation?.isLive ? 'Live Location' : 'Location'}: ${sanitizedLocation?.label || payload.text || 'Shared pin'}`
        : payload.text ||
          (payload.kind === 'image'
            ? 'Photo'
            : payload.kind === 'video'
            ? 'Video'
            : payload.kind === 'voice'
            ? 'Voice message'
            : payload.fileName || `[${payload.kind}]`)
    ).slice(0, 300);

    try {
      const msgRef = await addDoc(collection(db, 'conversations', conv.id, 'messages'), {
        senderUid: myUid,
        kind: payload.kind,
        text: payload.text.slice(0, 2000),
        ...(payload.mediaUrl ? { mediaUrl: payload.mediaUrl.slice(0, 1450) } : {}),
        ...(payload.fileName ? { fileName: payload.fileName.slice(0, 160) } : {}),
        ...(typeof payload.durationSeconds === 'number'
          ? { durationSeconds: Math.min(3600, Math.max(0, Math.round(payload.durationSeconds))) }
          : {}),
        ...(sanitizedLocation ? { locationData: sanitizedLocation } : {}),
        ...(activeReplyId ? { replyToId: activeReplyId, replyToText: (activeReplyText || '').slice(0, 200) } : {}),
        ...(payload.isForwarded
          ? { isForwarded: true, forwardedFromName: (payload.forwardedFromName || 'Friend').slice(0, 80) }
          : {}),
        status: anyPeerOnline ? 'delivered' : 'sent',
        deliveredToUids: anyPeerOnline ? onlinePeers : [],
        readByUids: [],
        ...(anyPeerOnline ? { deliveredAtMs: Date.now() } : {}),
        isEdited: false,
        isDeleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (payload.retryTempId && isCurrentThread) {
        setMessages((prev) => prev.filter((m) => m.id !== payload.retryTempId));
      }

      const nextUnread: Record<string, number> = { ...(conv.unreadByUid || {}) };
      nextUnread[myUid] = 0;
      for (const memberUid of conv.members) {
        if (memberUid !== myUid) {
          nextUnread[memberUid] = Number(nextUnread[memberUid] || 0) + 1;
        }
      }

      await updateDoc(doc(db, 'conversations', conv.id), {
        lastMessageText: previewSummary,
        lastMessageSenderUid: myUid,
        unreadByUid: nextUnread,
        hiddenForUids: [],
        updatedAt: serverTimestamp(),
      });

      // Fire-and-forget server-side WebSocket & optional FCM notification dispatch
      const recipientUids = conv.members.filter((m) => m !== myUid);
      if (recipientUids.length > 0) {
        notifyMessageRecipients({
          conversationId: conv.id,
          recipientUids,
          senderName: myProfile?.displayName || user?.displayName || 'NEXORA Member',
          senderPhoto: myProfile?.photoURL || user?.photoURL || '',
          previewText: previewSummary.slice(0, 160),
          dedupeKey: `msg:${conv.id}:${msgRef.id}`,
          actionUrl: `/?view=message&convId=${encodeURIComponent(conv.id)}`,
        }).catch(() => {});
      }
    } catch (err) {
      const parsed = formatFirestoreError(err);
      const errMsg = parsed.message || (err instanceof Error ? err.message : 'Unable to send message.');
      if (isCurrentThread) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, _localState: 'failed', _errorText: errMsg } : m))
        );
      }
      showToast(errMsg, 'error');
      handleFirestoreError(err, OperationType.CREATE, `conversations/${conv.id}/messages`);
    }
  };

  // Send pending shared post into selected chat
  useEffect(() => {
    if (pendingSharePost && selectedConvId && activeConv) {
      sendMessage({
        kind: 'post_share',
        text: `Shared a post: "${pendingSharePost.caption.slice(0, 160) || 'Media post'}"`,
        mediaUrl: pendingSharePost.mediaUrls?.[0] || '',
      });
      onClearPendingShare?.();
    }
  }, [pendingSharePost, selectedConvId, activeConv?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const startAttachmentUpload = async (att: PendingAttachment, convId: string) => {
    setPendingAttachment(att);
    setUploadingMedia(true);
    try {
      const uploaded = await uploadChatMediaFile(
        att.file,
        convId,
        uploadMediaFilesWithProgress,
        (pct) => {
          setPendingAttachment((prev) =>
            prev && prev.id === att.id ? { ...prev, progress: pct, status: 'uploading', error: undefined } : prev
          );
        }
      );
      setPendingAttachment((prev) =>
        prev && prev.id === att.id
          ? { ...prev, status: 'uploaded', progress: 100, uploadedUrl: uploaded.url, error: undefined }
          : prev
      );
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'File upload failed.';
      setPendingAttachment((prev) =>
        prev && prev.id === att.id ? { ...prev, status: 'failed', error: errMsg } : prev
      );
      showToast(errMsg, 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleFileAttach = async (files: FileList | null) => {
    if (!files?.length || !selectedConvId) return;
    const file = files[0];
    const kind: PendingAttachment['kind'] = file.type.startsWith('image/')
      ? 'image'
      : file.type.startsWith('video/')
      ? 'video'
      : file.type.startsWith('audio/')
      ? 'voice'
      : 'file';

    setPendingAttachment((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });

    const att: PendingAttachment = {
      id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      file,
      kind,
      previewUrl: URL.createObjectURL(file),
      fileName: file.name,
      fileSize: file.size,
      status: 'uploading',
      progress: 0,
    };
    await startAttachmentUpload(att, selectedConvId);
  };

  const retryPendingAttachmentUpload = async () => {
    if (!pendingAttachment || !selectedConvId) return;
    await startAttachmentUpload(
      { ...pendingAttachment, status: 'uploading', progress: 0, error: undefined },
      selectedConvId
    );
  };

  const clearPendingAttachment = () => {
    setPendingAttachment((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  const handleWallpaperUpload = async (files: FileList | null) => {
    if (!files?.length || !activeConv) return;
    setUploadingMedia(true);
    try {
      const uploaded = await uploadChatMediaFile(files[0], activeConv.id, uploadMediaFilesWithProgress);
      await updateDoc(doc(db, 'conversations', activeConv.id), {
        wallpaper: uploaded.url.slice(0, 1450),
        updatedAt: serverTimestamp(),
      });
      showToast('Chat wallpaper updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Wallpaper upload failed.', 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const toggleVoiceRecord = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!selectedConvId) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      audioChunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const duration = Math.max(1, recordDurationRef.current);
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], `voice_${Date.now()}.webm`, { type: 'audio/webm' });
        setPendingAttachment((prev) => {
          if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
          return null;
        });
        const att: PendingAttachment = {
          id: `voice_${Date.now()}`,
          file,
          kind: 'voice',
          previewUrl: URL.createObjectURL(file),
          fileName: file.name,
          fileSize: file.size,
          durationSeconds: duration,
          status: 'uploading',
          progress: 0,
        };
        await startAttachmentUpload(att, selectedConvId);
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
    } catch {
      showToast('Microphone permission denied.', 'error');
    }
  };

  const handleClearConversation = async () => {
    if (!activeConv || !myUid || clearingChat) return;
    setClearingChat(true);
    try {
      const toHide = messages.filter((m) => !m._localState);
      for (let i = 0; i < toHide.length; i += 400) {
        const batch = writeBatch(db);
        const chunk = toHide.slice(i, i + 400);
        for (const m of chunk) {
          batch.update(doc(db, 'conversations', activeConv.id, 'messages', m.id), {
            deletedForUids: arrayUnion(myUid),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      const nowMs = Date.now();
      await updateDoc(doc(db, 'conversations', activeConv.id), {
        unreadByUid: { ...(activeConv.unreadByUid || {}), [myUid]: 0 },
        lastReadMsByUid: { ...(activeConv.lastReadMsByUid || {}), [myUid]: nowMs },
        updatedAt: serverTimestamp(),
      });
      setMessages([]);
      setReplyTo(null);
      setEditingMsg(null);
      setClearedConvAt((prev) => {
        const next = { ...prev, [activeConv.id]: nowMs };
        try {
          localStorage.setItem('nexora_cleared_chats', JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      setConfirmClearChat(false);
      setSettingsOpen(false);
      showToast('Conversation cleared for you.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setClearingChat(false);
    }
  };

  const handleHideConversationForMe = async () => {
    if (!activeConv || !myUid || deletingConv) return;
    setDeletingConv(true);
    try {
      await updateDoc(doc(db, 'conversations', activeConv.id), {
        hiddenForUids: arrayUnion(myUid),
        updatedAt: serverTimestamp(),
      });
      setConfirmDeleteConv(false);
      setSettingsOpen(false);
      setSelectedConvId(null);
      showToast('Conversation removed from your inbox.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setDeletingConv(false);
    }
  };

  const handleDeleteConversationPermanently = async () => {
    if (!activeConv || !myUid || deletingConv) return;
    setDeletingConv(true);
    try {
      const deletable = messages.filter((m) => !m._localState);
      for (let i = 0; i < deletable.length; i += 400) {
        const batch = writeBatch(db);
        for (const m of deletable.slice(i, i + 400)) {
          batch.delete(doc(db, 'conversations', activeConv.id, 'messages', m.id));
        }
        await batch.commit();
      }
      await deleteDoc(doc(db, 'conversations', activeConv.id));
      setMessages([]);
      setConfirmDeleteConv(false);
      setSettingsOpen(false);
      setSelectedConvId(null);
      showToast('Conversation deleted permanently.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setDeletingConv(false);
    }
  };

  const handleCaptureGpsLocation = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by this browser.', 'error');
      return;
    }
    setCapturingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocLat(pos.coords.latitude.toFixed(6));
        setLocLng(pos.coords.longitude.toFixed(6));
        if (!locLabel.trim()) setLocLabel('Current GPS Location');
        setCapturingGps(false);
      },
      () => {
        showToast('Location permission denied. You can also enter coordinates manually.', 'error');
        setCapturingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSendLocationMessage = async () => {
    if (!activeConv || !myUid) return;
    const latNum = Number(locLat.trim());
    const lngNum = Number(locLng.trim());
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      showToast('Enter a valid latitude between -90 and 90.', 'error');
      return;
    }
    if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
      showToast('Enter a valid longitude between -180 and 180.', 'error');
      return;
    }
    const cleanLabel = locLabel.trim().slice(0, 160) || (locLiveMode ? 'Live Location' : 'Pinned Location');
    const cleanAddress = locAddress.trim().slice(0, 200);
    const nowMs = Date.now();
    const expiresAtMs = locLiveMode ? Math.round(nowMs + locLiveDuration * 60 * 1000) : undefined;

    if (locLiveMode) {
      const targetMembers = activeConv.members.filter((m) => m !== myUid).slice(0, 200);
      await setDoc(doc(db, 'locationShares', myUid), {
        uid: myUid,
        lat: latNum,
        lng: lngNum,
        accuracy: 15,
        label: cleanLabel.slice(0, 100),
        active: true,
        audience: 'selected',
        sharedWithUids: targetMembers,
        durationMinutes: locLiveDuration,
        startedAtMs: nowMs,
        expiresAtMs,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    setLocationModalOpen(false);
    await sendMessage({
      kind: 'location',
      text: cleanAddress ? `${cleanLabel} — ${cleanAddress}` : cleanLabel,
      locationData: {
        lat: latNum,
        lng: lngNum,
        label: cleanLabel,
        ...(cleanAddress ? { address: cleanAddress } : {}),
        isLive: locLiveMode,
        ...(expiresAtMs ? { expiresAtMs } : {}),
      },
    });
    setLocLabel('');
    setLocAddress('');
    setLocLiveMode(false);
  };

  const handleTypingChange = (val: string) => {
    setMsgText(val);
    if (!selectedConvId || !activeConv) return;
    sendTyping(selectedConvId, activeConv.members, val.length > 0);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      sendTyping(selectedConvId, activeConv.members, false);
    }, 2000);
  };

  const toggleReaction = async (m: MessageDoc, emoji: string) => {
    if (!activeConv || !myUid) return;
    const nextMap: Record<string, string> = { ...(m.reactions || {}) };
    if (nextMap[myUid] === emoji) {
      delete nextMap[myUid];
    } else {
      nextMap[myUid] = emoji;
    }
    const emojis = Object.values(nextMap);
    const primaryEmoji = emojis[0] || '';
    try {
      await updateDoc(doc(db, 'conversations', activeConv.id, 'messages', m.id), {
        reactions: nextMap,
        reaction: primaryEmoji,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const handlePinMessage = async (m: MessageDoc) => {
    if (!activeConv || !myUid) return;
    const isPinned = activeConv.pinnedMessageId === m.id;
    try {
      await updateDoc(doc(db, 'conversations', activeConv.id), {
        pinnedMessageId: isPinned ? '' : m.id,
        pinnedMessageText: isPinned ? '' : (m.text || `[${m.kind}]`).slice(0, 240),
        pinnedByUid: isPinned ? '' : myUid,
        updatedAt: serverTimestamp(),
      });
      showToast(isPinned ? 'Message unpinned.' : 'Message pinned.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const handleDeleteForMe = async (m: MessageDoc) => {
    if (!activeConv || !myUid) return;
    try {
      await updateDoc(doc(db, 'conversations', activeConv.id, 'messages', m.id), {
        deletedForUids: arrayUnion(myUid),
        updatedAt: serverTimestamp(),
      });
      showToast('Deleted for you.', 'info');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const handleUnsendForEveryone = async (m: MessageDoc) => {
    if (!activeConv || !myUid || m.senderUid !== myUid) return;
    try {
      await updateDoc(doc(db, 'conversations', activeConv.id, 'messages', m.id), {
        text: '',
        mediaUrl: '',
        fileName: '',
        isDeleted: true,
        updatedAt: serverTimestamp(),
      });
      const latestMsg = messages[messages.length - 1];
      if (latestMsg?.id === m.id) {
        await updateDoc(doc(db, 'conversations', activeConv.id), {
          lastMessageText: 'Message unsent',
          lastMessageSenderUid: myUid,
          updatedAt: serverTimestamp(),
        });
      }
      showToast('Message unsent for everyone.', 'info');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const toggleMuteConversation = async (conv: ConversationDoc) => {
    if (!myUid) return;
    const muted = Array.isArray(conv.mutedByUids) && conv.mutedByUids.includes(myUid);
    try {
      await updateDoc(doc(db, 'conversations', conv.id), {
        mutedByUids: muted ? arrayRemove(myUid) : arrayUnion(myUid),
        updatedAt: serverTimestamp(),
      });
      showToast(muted ? 'Notifications unmuted.' : 'Conversation muted.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const toggleArchiveConversation = async (conv: ConversationDoc) => {
    if (!myUid) return;
    const archived = Array.isArray(conv.archivedByUids) && conv.archivedByUids.includes(myUid);
    try {
      await updateDoc(doc(db, 'conversations', conv.id), {
        archivedByUids: archived ? arrayRemove(myUid) : arrayUnion(myUid),
        updatedAt: serverTimestamp(),
      });
      if (!archived && selectedConvId === conv.id) {
        setSelectedConvId(null);
      }
      showToast(archived ? 'Moved to Active chats.' : 'Conversation archived.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const handleClearCallHistory = async () => {
    if (!myUid || calls.length === 0) return;
    setClearingCalls(true);
    try {
      const batch = writeBatch(db);
      for (const c of calls.slice(0, 100)) {
        batch.update(doc(db, 'calls', c.id), {
          hiddenForUids: arrayUnion(myUid),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setConfirmClearCalls(false);
      showToast('Your call history has been cleared.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setClearingCalls(false);
    }
  };

  const jumpToMessage = (messageId: string) => {
    const el = msgRefs.current[messageId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(messageId);
      window.setTimeout(() => setHighlightedMsgId((prev) => (prev === messageId ? null : prev)), 1800);
    } else {
      showToast('Original message is outside the loaded window.', 'info');
    }
  };

  const getConvDisplay = (conv: ConversationDoc) => {
    if (conv.isGroup) {
      return {
        name: conv.title || 'Group Chat',
        photo: conv.photoURL || '',
        peerUid: null as string | null,
        isOnline: conv.members.some((m) => m !== myUid && onlineUids.has(m)),
      };
    }
    const peerUid = conv.members.find((m) => m !== myUid) || myUid;
    const p = profilesMap[peerUid];
    return {
      name: p?.displayName || 'NEXORA Member',
      photo: p?.photoURL || '',
      peerUid,
      isOnline: onlineUids.has(peerUid),
    };
  };

  const getConvUnreadCount = (conv: ConversationDoc): number => {
    if (!myUid) return 0;
    const count = conv.unreadByUid?.[myUid];
    if (typeof count === 'number' && count > 0) return count;
    if (conv.lastMessageSenderUid && conv.lastMessageSenderUid !== myUid && conv.lastMessageText) {
      const updatedMs = (conv.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
      const lastReadMs = conv.lastReadMsByUid?.[myUid] || 0;
      if (updatedMs > lastReadMs) return 1;
    }
    return 0;
  };

  const visibleConversations = useMemo(
    () => conversations.filter((c) => !Array.isArray(c.hiddenForUids) || !c.hiddenForUids.includes(myUid)),
    [conversations, myUid]
  );

  const activeConvsCount = useMemo(
    () => visibleConversations.filter((c) => !(c.archivedByUids || []).includes(myUid)).length,
    [visibleConversations, myUid]
  );
  const archivedConvsCount = useMemo(
    () => visibleConversations.filter((c) => (c.archivedByUids || []).includes(myUid)).length,
    [visibleConversations, myUid]
  );

  const activeFolder = useMemo(
    () => chatFolders.find((f) => f.id === activeFolderId) || null,
    [activeFolderId, chatFolders]
  );

  const filteredConvs = visibleConversations.filter((c) => {
    const isArchived = Array.isArray(c.archivedByUids) && c.archivedByUids.includes(myUid);
    if (chatBucket === 'archived' ? !isArchived : isArchived) return false;
    if (activeFolder && !activeFolder.data.conversationIds.includes(c.id)) return false;
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    const d = getConvDisplay(c);
    return (
      d.name.toLowerCase().includes(q) ||
      (c.lastMessageText || '').toLowerCase().includes(q)
    );
  });

  const activeConvScheduledMsgs = useMemo(
    () =>
      selectedConvId
        ? scheduledMsgs.filter((s) => s.data.conversationId === selectedConvId && s.data.status !== 'sent')
        : [],
    [scheduledMsgs, selectedConvId]
  );

  const filteredCalls = useMemo(() => {
    return calls.filter((c) => {
      if (callFilter === 'missed') return c.status === 'missed' || c.status === 'declined' || c.status === 'rejected';
      if (callFilter === 'incoming') return c.calleeUid === myUid;
      if (callFilter === 'outgoing') return c.callerUid === myUid;
      if (callFilter === 'audio') return c.mode === 'audio';
      if (callFilter === 'video') return c.mode === 'video';
      return true;
    });
  }, [calls, callFilter, myUid]);

  const chatSearchMatches = useMemo(() => {
    const q = chatSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages.filter(
      (m) => !m.isDeleted && (m.text?.toLowerCase().includes(q) || m.fileName?.toLowerCase().includes(q))
    );
  }, [chatSearchQuery, messages]);

  useEffect(() => {
    if (chatSearchMatches.length > 0) {
      const idx = Math.min(chatSearchIndex, chatSearchMatches.length - 1);
      jumpToMessage(chatSearchMatches[idx].id);
    }
  }, [chatSearchIndex, chatSearchMatches.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const friendProfiles = getFriendUids(myUid)
    .map((id) => profilesMap[id])
    .filter(Boolean);

  const sharedMedia = messages.filter((m) => !m.isDeleted && m.mediaUrl && (m.kind === 'image' || m.kind === 'video'));
  const resolvedTheme = useMemo(
    () => getResolvedChatTheme(activeConv?.theme || myPrivate?.defaultChatTheme),
    [activeConv?.theme, myPrivate?.defaultChatTheme]
  );
  const resolvedAccent = useMemo(
    () => getResolvedAccentColor(activeConv?.accentColor || myPrivate?.defaultAccentColor),
    [activeConv?.accentColor, myPrivate?.defaultAccentColor]
  );
  const activeWallpaperPreset = CHAT_WALLPAPERS.find((w) => w.id === (activeConv?.wallpaper || 'default'));
  const customWallpaperUrl = !activeWallpaperPreset && isSafeUrl(activeConv?.wallpaper) ? activeConv?.wallpaper : null;
  const typingUsers = (selectedConvId ? typingByConv[selectedConvId] || [] : []).filter((u) => u !== myUid);

  const activeIsMuted = Boolean(activeConv && (activeConv.mutedByUids || []).includes(myUid));
  const activeIsArchived = Boolean(activeConv && (activeConv.archivedByUids || []).includes(myUid));

  const handleCreateGroup = async () => {
    if (!myUid || groupPicked.length < 1) {
      showToast('Select at least one friend for the group.', 'info');
      return;
    }
    const members = Array.from(new Set([myUid, ...groupPicked]));
    if (members.length < 2) {
      showToast('Select at least one other person for the group.', 'info');
      return;
    }
    try {
      const ref = await addDoc(collection(db, 'conversations'), {
        isGroup: true,
        title: groupTitle.trim().slice(0, 80) || 'NEXORA Group',
        members,
        admins: [myUid],
        createdBy: myUid,
        lastMessageText: 'Group created',
        lastMessageSenderUid: myUid,
        theme: myPrivate?.defaultChatTheme || 'classic_minimal',
        accentColor: myPrivate?.defaultAccentColor || 'purple',
        wallpaper: 'default',
        disappearingSeconds: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedConvId(ref.id);
      setChatBucket('active');
      setNewChatOpen(false);
      setGroupMode(false);
      setGroupTitle('');
      setGroupPicked([]);
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
      handleFirestoreError(err, OperationType.CREATE, 'conversations');
    }
  };

  const handleCreateChatFolder = async () => {
    const clean = newFolderName.trim().slice(0, 40);
    if (!clean || !myUid) return;
    setSavingFolder(true);
    try {
      const payload: ChatFolderPayload = {
        name: clean,
        color: newFolderColor,
        conversationIds: selectedConvId ? [selectedConvId] : [],
        createdAtMs: Date.now(),
      };
      await addDoc(collection(db, 'userVault', myUid, 'items'), {
        uid: myUid,
        kind: 'chat_folder',
        title: clean,
        payloadJson: JSON.stringify(payload),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewFolderName('');
      showToast(`Folder "${clean}" created.`, 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setSavingFolder(false);
    }
  };

  const handleRenameChatFolder = async (folder: { id: string; data: ChatFolderPayload }) => {
    const clean = editingFolderName.trim().slice(0, 40);
    if (!clean || !myUid) return;
    setSavingFolder(true);
    try {
      await updateDoc(doc(db, 'userVault', myUid, 'items', folder.id), {
        title: clean,
        payloadJson: JSON.stringify({ ...folder.data, name: clean }),
        updatedAt: serverTimestamp(),
      });
      setEditingFolderId(null);
      setEditingFolderName('');
      showToast('Folder renamed.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setSavingFolder(false);
    }
  };

  const handleDeleteChatFolder = async (folderId: string) => {
    if (!myUid) return;
    setSavingFolder(true);
    try {
      await deleteDoc(doc(db, 'userVault', myUid, 'items', folderId));
      if (activeFolderId === folderId) setActiveFolderId('all');
      showToast('Folder deleted.', 'info');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setSavingFolder(false);
    }
  };

  const handleToggleConvInFolder = async (folder: { id: string; data: ChatFolderPayload }, convId: string) => {
    if (!myUid) return;
    const exists = folder.data.conversationIds.includes(convId);
    const nextIds = exists
      ? folder.data.conversationIds.filter((id) => id !== convId)
      : Array.from(new Set([...folder.data.conversationIds, convId]));
    try {
      await updateDoc(doc(db, 'userVault', myUid, 'items', folder.id), {
        payloadJson: JSON.stringify({ ...folder.data, conversationIds: nextIds }),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const handleSaveScheduledMessage = async () => {
    if (!myUid || !activeConv) return;
    const cleanText = scheduleMsgText.trim().slice(0, 2000);
    if (!cleanText) {
      showToast('Enter a message to schedule.', 'info');
      return;
    }
    const scheduledMs = new Date(scheduleMsgAt).getTime();
    if (!Number.isFinite(scheduledMs) || scheduledMs <= Date.now() + 30_000) {
      showToast('Pick a future time at least 1 minute from now.', 'info');
      return;
    }
    setSavingScheduleMsg(true);
    try {
      const display = getConvDisplay(activeConv);
      const payload: ScheduledMessagePayload = {
        conversationId: activeConv.id,
        conversationTitle: display.name,
        text: cleanText,
        kind: 'text',
        scheduledAtMs: scheduledMs,
        status: 'scheduled',
      };
      await addDoc(collection(db, 'userVault', myUid, 'items'), {
        uid: myUid,
        kind: 'scheduled_message',
        title: `To ${display.name}`.slice(0, 100),
        payloadJson: JSON.stringify(payload),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setScheduleMsgOpen(false);
      setScheduleMsgText('');
      setMsgText('');
      showToast(`Message scheduled for ${new Date(scheduledMs).toLocaleString()}.`, 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    } finally {
      setSavingScheduleMsg(false);
    }
  };

  const handleSendScheduledNow = async (item: { id: string; data: ScheduledMessagePayload }) => {
    if (!myUid || !activeConv) return;
    try {
      await sendMessage({ kind: 'text', text: item.data.text, targetConv: activeConv });
      await updateDoc(doc(db, 'userVault', myUid, 'items', item.id), {
        payloadJson: JSON.stringify({ ...item.data, status: 'sent' }),
        updatedAt: serverTimestamp(),
      });
      showToast('Scheduled message sent now.', 'success');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const handleCancelScheduledMsg = async (itemId: string) => {
    if (!myUid) return;
    try {
      await deleteDoc(doc(db, 'userVault', myUid, 'items', itemId));
      showToast('Scheduled message cancelled.', 'info');
    } catch (err) {
      showToast(formatFirestoreError(err).message, 'error');
    }
  };

  const toggleMsgDictation = () => {
    if (dictatingMsg) {
      msgDictationRef.current?.stop();
      msgDictationRef.current = null;
      setDictatingMsg(false);
      setInterimMsgSpeech('');
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      showToast('Browser voice dictation requires Chrome, Edge, or Safari speech support.', 'info');
      return;
    }
    setDictatingMsg(true);
    setInterimMsgSpeech('');
    msgDictationRef.current = startBrowserVoiceDictation({
      lang: dictateLangMsg,
      onResult: (transcript, isFinal) => {
        if (isFinal) {
          setInterimMsgSpeech('');
          setMsgText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${transcript}`.slice(0, 2000));
        } else {
          setInterimMsgSpeech(transcript);
        }
      },
      onError: (err) => {
        showToast(err, 'info');
        setDictatingMsg(false);
        setInterimMsgSpeech('');
      },
      onEnd: () => {
        setDictatingMsg(false);
        setInterimMsgSpeech('');
        msgDictationRef.current = null;
      },
    });
  };

  const handleTranscribeVoiceMessage = async (m: MessageDoc) => {
    if (!m.mediaUrl) return;
    if (transcriptMap[m.id]) {
      setTranscriptMap((prev) => {
        const next = { ...prev };
        delete next[m.id];
        return next;
      });
      return;
    }
    setTranscribingId(m.id);
    setTranscriptNoticeMap((prev) => {
      const next = { ...prev };
      delete next[m.id];
      return next;
    });
    try {
      let res: { text: string };
      if (m.mediaUrl.startsWith('/uploads/')) {
        res = await transcribeAudioWithOpenAi({ uploadUrl: m.mediaUrl });
      } else {
        const resp = await fetch(m.mediaUrl);
        const blob = await resp.blob();
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const out = String(reader.result || '');
            const idx = out.indexOf(',');
            resolve(idx >= 0 ? out.slice(idx + 1) : out);
          };
          reader.onerror = () => reject(new Error('Could not read audio clip.'));
          reader.readAsDataURL(blob);
        });
        res = await transcribeAudioWithOpenAi({
          data: base64,
          mimeType: blob.type || 'audio/webm',
        });
      }
      setTranscriptMap((prev) => ({ ...prev, [m.id]: res.text }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transcription unavailable.';
      const friendly = msg.toLowerCase().includes('api_key') || msg.toLowerCase().includes('configured')
        ? 'Voice clip transcription needs OPENAI_API_KEY configured on the server. Live mic dictation works locally.'
        : msg;
      setTranscriptNoticeMap((prev) => ({ ...prev, [m.id]: friendly }));
    } finally {
      setTranscribingId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto w-full h-[calc(100dvh-134px)] min-h-[380px] lg:h-[calc(100vh-90px)] rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
      {/* Left Sidebar: Conversations & Call History */}
      <div
        className={`lg:col-span-4 border-r border-zinc-200 dark:border-zinc-800 flex flex-col min-h-0 min-w-0 ${
          selectedConvId ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display font-bold text-xl">Messages</h1>
            <div className="flex items-center gap-1.5">
              <button
                onClick={async () => {
                  const res = await enableWebPush();
                  if (res.enabled) {
                    showToast('Push notifications enabled on this device.', 'success');
                  } else {
                    showToast(res.reason || 'Push notifications unavailable.', 'info');
                  }
                }}
                title={myPrivate?.webPushEnabled ? 'Push notifications enabled' : 'Enable push notifications'}
                className={`p-2 rounded-xl border text-xs ${
                  myPrivate?.webPushEnabled
                    ? 'border-purple-500/40 bg-purple-600/10 text-purple-600 dark:text-purple-300'
                    : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setNewChatOpen(true)}
                className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Users className="w-3.5 h-3.5" /> New
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
            <button
              onClick={() => setSideTab('chats')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${
                sideTab === 'chats' ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm' : 'text-zinc-500'
              }`}
            >
              Chats ({visibleConversations.length})
            </button>
            <button
              onClick={() => setSideTab('calls')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${
                sideTab === 'calls' ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm' : 'text-zinc-500'
              }`}
            >
              Calls ({calls.length})
            </button>
          </div>

          {sideTab === 'chats' ? (
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search chats..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setChatBucket('active')}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                    chatBucket === 'active'
                      ? 'bg-purple-600/15 text-purple-700 dark:text-purple-300'
                      : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  Active ({activeConvsCount})
                </button>
                <button
                  onClick={() => setChatBucket('archived')}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                    chatBucket === 'archived'
                      ? 'bg-purple-600/15 text-purple-700 dark:text-purple-300'
                      : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  Archived ({archivedConvsCount})
                </button>
              </div>
              {/* Chat Folders Strip (#6) */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                <button
                  type="button"
                  onClick={() => setActiveFolderId('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 transition-colors ${
                    activeFolderId === 'all'
                      ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950'
                      : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  All
                </button>
                {chatFolders.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActiveFolderId(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                      activeFolderId === f.id
                        ? 'bg-purple-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${FOLDER_DOT_CLASSES[f.data.color] || 'bg-purple-500'}`} />
                    <span className="truncate max-w-[90px]">{f.data.name}</span>
                    <span className="opacity-70 text-[10px]">{f.data.conversationIds.length}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setFoldersModalOpen(true)}
                  title="Manage chat folders"
                  className="px-2 py-1 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 text-[11px] font-semibold text-zinc-500 hover:text-purple-600 shrink-0 inline-flex items-center gap-1"
                >
                  <FolderPlus className="w-3 h-3" /> Folders
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1">
                {(['all', 'missed', 'incoming', 'outgoing', 'audio', 'video'] as CallFilter[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => setCallFilter(f)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                      callFilter === f
                        ? 'bg-purple-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              {calls.length > 0 && (
                confirmClearCalls ? (
                  <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-red-700 dark:text-red-300 font-medium">Clear your call history?</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        disabled={clearingCalls}
                        onClick={handleClearCallHistory}
                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold disabled:opacity-50"
                      >
                        {clearingCalls ? 'Clearing…' : 'Confirm'}
                      </button>
                      <button
                        onClick={() => setConfirmClearCalls(false)}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmClearCalls(true)}
                    className="w-full py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 hover:text-red-600 hover:border-red-300 inline-flex items-center justify-center gap-1.5"
                  >
                    <Eraser className="w-3.5 h-3.5" /> Clear Call History
                  </button>
                )
              )}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
          {sideTab === 'chats' ? (
            filteredConvs.length === 0 ? (
              <div className="p-8 text-center text-zinc-500 text-xs">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="font-medium text-zinc-700 dark:text-zinc-300">
                  {chatBucket === 'archived' ? 'No archived chats' : 'No conversations yet'}
                </p>
                <p className="mt-1">
                  {chatBucket === 'archived'
                    ? 'Archived conversations stay hidden here until unarchived.'
                    : 'Tap New to start a 1:1 or group chat with your friends.'}
                </p>
              </div>
            ) : (
              filteredConvs.map((c) => {
                const d = getConvDisplay(c);
                const selected = c.id === selectedConvId;
                const isMuted = Array.isArray(c.mutedByUids) && c.mutedByUids.includes(myUid);
                const unread = getConvUnreadCount(c);
                const isTyping = (typingByConv[c.id] || []).some((u) => u !== myUid);
                return (
                  <button
                    key={c.id}
                    onClick={() => setSelectedConvId(c.id)}
                    className={`w-full p-3.5 text-left flex items-center gap-3 transition-colors ${
                      selected
                        ? 'bg-purple-600/10 dark:bg-purple-500/15'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/60'
                    }`}
                  >
                    <Avatar src={d.photo} name={d.name} size="md" showStatus isOnline={d.isOnline} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <p className={`text-sm truncate text-zinc-950 dark:text-white ${unread > 0 ? 'font-bold' : 'font-semibold'}`}>
                            {d.name}
                          </p>
                          {isMuted && <BellOff className="w-3 h-3 text-zinc-400 shrink-0" />}
                        </span>
                        <span className="text-[10px] text-zinc-400 shrink-0">{formatRelativeTime(c.updatedAt)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        {(() => {
                          const updatedMs =
                            (c.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
                          const clearedMs = clearedConvAt[c.id] || 0;
                          const preview =
                            clearedMs && updatedMs <= clearedMs
                              ? 'Conversation cleared'
                              : c.lastMessageText || 'Start chatting...';
                          return (
                            <p className={`text-xs truncate ${isTyping ? 'text-purple-600 dark:text-purple-400 font-medium' : unread > 0 ? 'text-zinc-900 dark:text-zinc-100 font-medium' : 'text-zinc-500 dark:text-zinc-400'}`}>
                              {isTyping ? 'Typing...' : preview}
                            </p>
                          );
                        })()}
                        {unread > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1.5 rounded-md nexora-gradient text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )
          ) : filteredCalls.length === 0 ? (
            <div className="p-8 text-center text-zinc-500 text-xs">
              <Phone className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="font-medium text-zinc-700 dark:text-zinc-300">No calls in this filter</p>
              <p className="mt-1">Audio and video calls placed on NEXORA are logged with date, time &amp; duration.</p>
            </div>
          ) : (
            filteredCalls.map((call) => {
              const otherUid = call.callerUid === myUid ? call.calleeUid : call.callerUid;
              const p = profilesMap[otherUid];
              const outgoing = call.callerUid === myUid;
              const missed = call.status === 'missed' || call.status === 'declined' || call.status === 'rejected';
              const durLabel = formatCallDuration(call.durationSeconds);
              const dateTimeLabel = formatExactDateTime(call.createdAt);
              const statusLabel =
                call.status === 'rejected'
                  ? 'Rejected'
                  : call.status === 'declined'
                  ? 'Declined'
                  : call.status === 'missed'
                  ? 'Missed'
                  : call.status === 'calling'
                  ? 'Calling'
                  : call.status === 'ringing'
                  ? 'Ringing'
                  : call.status;
              return (
                <div key={call.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={p?.photoURL}
                      name={p?.displayName}
                      size="sm"
                      showStatus
                      isOnline={onlineUids.has(otherUid)}
                      onClick={() => onOpenProfile(otherUid)}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{p?.displayName || 'Member'}</p>
                      <p className={`text-[11px] flex items-center gap-1 ${missed ? 'text-red-500 font-medium' : 'text-zinc-500'}`}>
                        {missed ? (
                          <PhoneMissed className="w-3 h-3 shrink-0" />
                        ) : outgoing ? (
                          <PhoneOutgoing className="w-3 h-3 shrink-0" />
                        ) : (
                          <PhoneIncoming className="w-3 h-3 shrink-0" />
                        )}
                        <span className="truncate">
                          {outgoing ? 'Outgoing' : 'Incoming'} {call.mode === 'video' ? 'Video' : 'Audio'}
                          {durLabel ? ` · ${durLabel}` : ` · ${statusLabel}`}
                        </span>
                      </p>
                      {dateTimeLabel && (
                        <p className="text-[10px] text-zinc-400 mt-0.5">{dateTimeLabel}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => startCall(otherUid, 'audio')}
                      className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-purple-600 dark:text-purple-400"
                      aria-label="Call back audio"
                      title="Audio call back"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => startCall(otherUid, 'video')}
                      className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-pink-500"
                      aria-label="Call back video"
                      title="Video call back"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right Pane: Active Chat Thread */}
      <div
        className={`lg:col-span-8 flex flex-col min-h-0 min-w-0 relative ${
          activeConv ? `${resolvedTheme.shellClass} ${resolvedTheme.fontClass}` : ''
        } ${selectedConvId ? 'flex' : 'hidden lg:flex'}`}
      >
        {!activeConv ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-zinc-500">
            <MessageSquare className="w-12 h-12 mb-3 opacity-30" />
            <h2 className="font-display font-bold text-lg text-zinc-900 dark:text-white">
              Select a conversation
            </h2>
            <p className="text-sm max-w-xs mt-1">
              {pendingSharePost
                ? 'Choose a conversation to share the post into.'
                : 'Real-time messages, 15 visual chat themes, 10 accent colors, location pins, voice notes, and WebRTC calls.'}
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            {(() => {
              const info = getConvDisplay(activeConv);
              const headerBtnTone = resolvedTheme.isDark
                ? 'text-white/80 hover:bg-white/10'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10';
              return (
                <div className={`px-2.5 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-1.5 sm:gap-2 z-10 min-w-0 ${resolvedTheme.headerClass}`}>
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedConvId(null)}
                      className={`lg:hidden p-1.5 sm:p-2 rounded-xl shrink-0 touch-manipulation cursor-pointer ${headerBtnTone}`}
                      aria-label="Back to chats"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <Avatar
                      src={info.photo}
                      name={info.name}
                      size="md"
                      showStatus
                      isOnline={info.isOnline}
                      onClick={() => info.peerUid && onOpenProfile(info.peerUid)}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className={`text-sm font-semibold truncate ${resolvedTheme.headerTextClass}`}>{info.name}</p>
                        {activeIsMuted && <BellOff className={`w-3.5 h-3.5 shrink-0 ${resolvedTheme.headerSubClass}`} />}
                      </div>
                      <p className={`text-[11px] truncate ${typingUsers.length > 0 ? `${resolvedAccent.accentTextClass} font-semibold` : resolvedTheme.headerSubClass}`}>
                        {typingUsers.length > 0
                          ? 'Typing...'
                          : activeConv.isGroup
                          ? `${activeConv.members.length} members`
                          : info.isOnline
                          ? 'Active now'
                          : formatLastSeen(info.peerUid ? lastSeenMap[info.peerUid] : undefined)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                    {info.peerUid && (
                      <>
                        <button
                          type="button"
                          onClick={() => startCall(info.peerUid!, 'audio')}
                          title="Audio Call"
                          className={`min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl flex items-center justify-center touch-manipulation cursor-pointer ${headerBtnTone}`}
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startCall(info.peerUid!, 'video')}
                          title="Video Call"
                          className={`min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl flex items-center justify-center touch-manipulation cursor-pointer ${headerBtnTone}`}
                        >
                          <Video className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setChatSearchOpen((o) => !o);
                        setChatSearchQuery('');
                        setChatSearchIndex(0);
                      }}
                      title="Search in conversation"
                      className={`min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl flex items-center justify-center touch-manipulation cursor-pointer ${
                        chatSearchOpen ? resolvedAccent.softTintClass : headerBtnTone
                      }`}
                    >
                      <Search className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaGalleryOpen((o) => !o)}
                      title="Shared Media Gallery"
                      className={`min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl flex items-center justify-center touch-manipulation cursor-pointer ${
                        mediaGalleryOpen ? resolvedAccent.softTintClass : headerBtnTone
                      }`}
                    >
                      <ImageIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      title="15 Themes, 10 Accent Colors, Wallpaper & Controls"
                      className={`min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl flex items-center justify-center touch-manipulation cursor-pointer ${headerBtnTone}`}
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* In-Chat Message Search Bar */}
            {chatSearchOpen && (
              <div className="px-3 sm:px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 flex items-center gap-2 z-10 min-w-0">
                <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <input
                  type="text"
                  value={chatSearchQuery}
                  onChange={(e) => {
                    setChatSearchQuery(e.target.value);
                    setChatSearchIndex(0);
                  }}
                  placeholder="Search messages in this chat..."
                  autoFocus
                  className="flex-1 min-w-0 bg-transparent text-xs focus:outline-none"
                />
                {chatSearchQuery.trim() && (
                  <span className="text-[11px] font-mono text-zinc-500 shrink-0">
                    {chatSearchMatches.length === 0
                      ? '0 matches'
                      : `${chatSearchIndex + 1} / ${chatSearchMatches.length}`}
                  </span>
                )}
                {chatSearchMatches.length > 1 && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={() =>
                        setChatSearchIndex((i) => (i - 1 + chatSearchMatches.length) % chatSearchMatches.length)
                      }
                      className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800"
                      aria-label="Previous match"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setChatSearchIndex((i) => (i + 1) % chatSearchMatches.length)}
                      className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800"
                      aria-label="Next match"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <button
                  onClick={() => {
                    setChatSearchOpen(false);
                    setChatSearchQuery('');
                  }}
                  className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Pinned Message Banner */}
            {activeConv.pinnedMessageId && activeConv.pinnedMessageText && !mediaGalleryOpen && (
              <div className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-purple-600/5 dark:bg-purple-500/10 flex items-center justify-between gap-2 z-10">
                <button
                  onClick={() => jumpToMessage(activeConv.pinnedMessageId!)}
                  className="flex items-center gap-2 min-w-0 text-left flex-1"
                >
                  <Pin className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                      Pinned Message
                    </p>
                    <p className="text-xs text-zinc-800 dark:text-zinc-200 truncate">{activeConv.pinnedMessageText}</p>
                  </div>
                </button>
                <button
                  onClick={async () => {
                    try {
                      await updateDoc(doc(db, 'conversations', activeConv.id), {
                        pinnedMessageId: '',
                        pinnedMessageText: '',
                        pinnedByUid: '',
                        updatedAt: serverTimestamp(),
                      });
                    } catch (err) {
                      showToast(formatFirestoreError(err).message, 'error');
                    }
                  }}
                  title="Unpin message"
                  className="p-1 rounded-lg hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-500 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Pending Scheduled Messages Banner (#5) */}
            {activeConvScheduledMsgs.length > 0 && !mediaGalleryOpen && (
              <div className="px-3.5 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-indigo-500/5 dark:bg-indigo-500/10 z-10">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSchedBannerExpanded((v) => !v)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>{activeConvScheduledMsgs.length} scheduled message{activeConvScheduledMsgs.length > 1 ? 's' : ''}</span>
                    {schedBannerExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleMsgText(msgText);
                      setScheduleMsgOpen(true);
                    }}
                    className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                  >
                    + New
                  </button>
                </div>
                {schedBannerExpanded && (
                  <div className="mt-2 space-y-1.5 max-h-36 overflow-y-auto">
                    {activeConvScheduledMsgs.map((item) => (
                      <div
                        key={item.id}
                        className="p-2 rounded-xl bg-white/80 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{item.data.text}</p>
                          <p className="text-[10px] text-zinc-500">
                            {new Date(item.data.scheduledAtMs).toLocaleString()}
                            {item.data.status === 'failed' && ` · ${item.data.errorText || 'Retry needed'}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleSendScheduledNow(item)}
                            className="px-2 py-1 rounded-lg nexora-gradient text-white text-[10px] font-semibold"
                          >
                            Send
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCancelScheduledMsg(item.id)}
                            className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-[10px] font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Shared Media Gallery Drawer */}
            {mediaGalleryOpen ? (
              <div className="flex-1 overflow-y-auto p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold">Shared Media ({sharedMedia.length})</h3>
                  <button onClick={() => setMediaGalleryOpen(false)} className="text-xs text-purple-600 font-semibold">
                    Back to Chat
                  </button>
                </div>
                {sharedMedia.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-12">No images or videos shared in this chat yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {sharedMedia.map((m) => (
                      <div key={m.id} className="aspect-square rounded-xl overflow-hidden bg-black">
                        {m.kind === 'video' ? (
                          <video src={m.mediaUrl} controls className="w-full h-full object-cover" />
                        ) : (
                          <img
                            src={m.mediaUrl}
                            alt="Shared"
                            onClick={() => setLightboxUrl(m.mediaUrl || null)}
                            className="w-full h-full object-cover cursor-zoom-in"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* Messages List with Theme Canvas + Decorative Pattern + Optional Wallpaper */
              <div
                className={`flex-1 overflow-y-auto relative ${
                  activeWallpaperPreset && activeWallpaperPreset.id !== 'default'
                    ? activeWallpaperPreset.bgClass
                    : resolvedTheme.canvasClass
                }`}
              >
                <div className="relative min-h-full p-3 sm:p-4">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0"
                    style={resolvedTheme.patternStyle}
                  />
                  {customWallpaperUrl && (
                    <img
                      src={customWallpaperUrl}
                      alt="Chat wallpaper"
                      className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none select-none"
                    />
                  )}
                  <div className={`relative z-[1] ${resolvedTheme.listClass}`}>
                  {messages.length === 0 ? (
                    <div className="text-center py-14 space-y-1.5">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold ${resolvedTheme.badgeClass}`}>
                        <Sparkles className="w-3 h-3" /> {resolvedTheme.name} · {resolvedAccent.name}
                      </span>
                      <p className={`text-xs ${resolvedTheme.metaTextClass}`}>No messages yet. Say hello!</p>
                    </div>
                  ) : (
                    messages.map((m) => {
                      const mine = m.senderUid === myUid;
                      const sender = profilesMap[m.senderUid];
                      const reactionEntries = Object.entries(
                        m.reactions && Object.keys(m.reactions).length > 0
                          ? m.reactions
                          : m.reaction
                          ? { legacy: m.reaction }
                          : {}
                      );
                      const groupedReactions: Record<string, { count: number; byMe: boolean }> = {};
                      for (const [rUid, emoji] of reactionEntries) {
                        if (!emoji) continue;
                        if (!groupedReactions[emoji]) groupedReactions[emoji] = { count: 0, byMe: false };
                        groupedReactions[emoji].count += 1;
                        if (rUid === myUid) groupedReactions[emoji].byMe = true;
                      }
                      const isPinned = activeConv.pinnedMessageId === m.id;
                      const isSearchMatch =
                        chatSearchQuery.trim().length > 0 &&
                        !m.isDeleted &&
                        (m.text?.toLowerCase().includes(chatSearchQuery.trim().toLowerCase()) ||
                          m.fileName?.toLowerCase().includes(chatSearchQuery.trim().toLowerCase()));
                      const isHighlighted = highlightedMsgId === m.id;

                      return (
                        <div
                          key={m.id}
                          ref={(el) => {
                            msgRefs.current[m.id] = el;
                          }}
                          className={`flex flex-col ${mine ? 'items-end' : 'items-start'} group rounded-2xl transition-colors ${
                            isHighlighted ? 'ring-2 ring-purple-500/70 bg-purple-500/10 p-1' : isSearchMatch ? 'bg-amber-400/10 p-1' : ''
                          }`}
                        >
                          {!mine && activeConv.isGroup && (
                            <span className={`text-[10px] ml-1 mb-0.5 ${resolvedTheme.metaTextClass}`}>{sender?.displayName}</span>
                          )}
                          <div className={`flex items-end gap-1.5 max-w-[85%] ${mine ? 'flex-row-reverse' : 'flex-row'}`}>
                            <div
                              onClick={() => !m.isDeleted && !m._localState && setActionMsg(m)}
                              style={mine ? resolvedAccent.outgoingGradientStyle : undefined}
                              className={`px-3.5 py-2.5 text-sm relative cursor-pointer ${
                                mine
                                  ? `${resolvedTheme.outgoingBubbleBaseClass} ${resolvedAccent.outgoingTextClass}`
                                  : resolvedTheme.incomingBubbleClass
                              }`}
                            >
                              {m.isForwarded && !m.isDeleted && (
                                <p className="text-[10px] opacity-75 italic flex items-center gap-1 mb-1">
                                  <Forward className="w-3 h-3" /> Forwarded{m.forwardedFromName ? ` from ${m.forwardedFromName}` : ''}
                                </p>
                              )}

                              {m.replyToText && !m.isDeleted && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (m.replyToId) jumpToMessage(m.replyToId);
                                  }}
                                  className="block text-left w-full text-[11px] opacity-80 pb-1 mb-1 border-b border-current/20 truncate"
                                >
                                  Replying: {m.replyToText}
                                </button>
                              )}

                              {m.isDeleted ? (
                                <p className="italic opacity-65 text-xs">Message unsent</p>
                              ) : (
                                <>
                                  {m.kind === 'image' && m.mediaUrl && isSafeUrl(m.mediaUrl) && (
                                    <img
                                      src={m.mediaUrl}
                                      alt={m.fileName || 'Image'}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setLightboxUrl(m.mediaUrl!);
                                      }}
                                      className="rounded-xl max-h-64 object-cover cursor-zoom-in mb-1.5"
                                    />
                                  )}
                                  {m.kind === 'video' && m.mediaUrl && isSafeUrl(m.mediaUrl) && (
                                    <video
                                      src={m.mediaUrl}
                                      controls
                                      playsInline
                                      onClick={(e) => e.stopPropagation()}
                                      className="rounded-xl max-h-64 mb-1.5"
                                    />
                                  )}
                                  {m.kind === 'voice' && m.mediaUrl && isSafeUrl(m.mediaUrl) && (
                                    <div onClick={(e) => e.stopPropagation()} className="space-y-1.5 mb-1">
                                      <audio src={m.mediaUrl} controls className="max-w-[230px] h-9" />
                                      <div className="flex items-center justify-between gap-2">
                                        {typeof m.durationSeconds === 'number' && m.durationSeconds > 0 && (
                                          <span className="text-[10px] opacity-75">
                                            Voice note · {formatCallDuration(m.durationSeconds)}
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          disabled={transcribingId === m.id}
                                          onClick={() => void handleTranscribeVoiceMessage(m)}
                                          className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-black/15 hover:bg-black/25 inline-flex items-center gap-1 disabled:opacity-50"
                                        >
                                          {transcribingId === m.id ? (
                                            <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                          ) : (
                                            <AudioLines className="w-2.5 h-2.5" />
                                          )}
                                          {transcriptMap[m.id] ? 'Hide text' : 'Transcribe'}
                                        </button>
                                      </div>
                                      {transcriptMap[m.id] && (
                                        <p className="text-xs rounded-lg bg-black/15 px-2.5 py-1.5 leading-snug">
                                          {transcriptMap[m.id]}
                                        </p>
                                      )}
                                      {transcriptNoticeMap[m.id] && (
                                        <p className="text-[11px] rounded-lg bg-amber-500/20 px-2.5 py-1 leading-snug">
                                          {transcriptNoticeMap[m.id]}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                  {m.kind === 'file' && m.mediaUrl && isSafeUrl(m.mediaUrl) && (
                                    <a
                                      href={m.mediaUrl}
                                      download={m.fileName}
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1.5 underline text-xs font-medium"
                                    >
                                      <Download className="w-3.5 h-3.5" /> {m.fileName || 'Download file'}
                                    </a>
                                  )}
                                  {m.kind === 'location' && m.locationData && (
                                    <div
                                      onClick={(e) => e.stopPropagation()}
                                      className="rounded-xl bg-black/15 dark:bg-black/25 p-2.5 space-y-2 min-w-[210px] max-w-[260px]"
                                    >
                                      <div className="flex items-start gap-2">
                                        <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0 mt-0.5">
                                          <MapPin className="w-4 h-4" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <p className="text-xs font-bold leading-snug truncate">
                                            {m.locationData.label || 'Shared Location'}
                                          </p>
                                          {m.locationData.address && (
                                            <p className="text-[11px] opacity-85 truncate">{m.locationData.address}</p>
                                          )}
                                          <p className="text-[10px] font-mono opacity-80 mt-0.5">
                                            {Number(m.locationData.lat).toFixed(5)}°, {Number(m.locationData.lng).toFixed(5)}°
                                          </p>
                                        </div>
                                      </div>
                                      {m.locationData.isLive && (
                                        <div className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/25 inline-flex items-center gap-1">
                                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                                          {m.locationData.expiresAtMs && m.locationData.expiresAtMs > Date.now()
                                            ? `Live · ${Math.max(1, Math.ceil((m.locationData.expiresAtMs - Date.now()) / 60000))}m left`
                                            : 'Live location session ended'}
                                        </div>
                                      )}
                                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                                        <a
                                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${m.locationData.lat},${m.locationData.lng}`)}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="py-1.5 px-2 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-semibold flex items-center justify-center gap-1"
                                        >
                                          <ExternalLink className="w-3 h-3" /> View Map
                                        </a>
                                        <a
                                          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${m.locationData.lat},${m.locationData.lng}`)}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="py-1.5 px-2 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-semibold flex items-center justify-center gap-1"
                                        >
                                          <Navigation className="w-3 h-3" /> Directions
                                        </a>
                                      </div>
                                    </div>
                                  )}
                                  {m.text && m.kind !== 'file' && m.kind !== 'voice' && m.kind !== 'location' && (
                                    <p className="whitespace-pre-wrap break-words leading-snug">
                                      {translatedMap[m.id] || m.text}
                                    </p>
                                  )}
                                </>
                              )}

                              {Object.keys(groupedReactions).length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1.5">
                                  {Object.entries(groupedReactions).map(([emoji, info]) => (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleReaction(m, emoji);
                                      }}
                                      className={`text-[11px] rounded-lg px-1.5 py-0.5 border inline-flex items-center gap-0.5 shadow-sm ${
                                        info.byMe
                                          ? 'bg-purple-600 text-white border-purple-500'
                                          : 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border-zinc-200 dark:border-zinc-700'
                                      }`}
                                    >
                                      <span>{emoji}</span>
                                      {info.count > 1 && <span className="font-mono text-[10px]">{info.count}</span>}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            {!m.isDeleted && !m._localState && (
                              <button
                                type="button"
                                onClick={() => setActionMsg(m)}
                                aria-label="Message actions"
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/5 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity shrink-0"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          {/* Metadata & Receipts */}
                          <div className={`flex items-center gap-2 mt-1 px-1 text-[10px] ${resolvedTheme.metaTextClass}`}>
                            <span>{formatMessageTime(m.createdAt)}</span>
                            {isPinned && (
                              <span className={`inline-flex items-center gap-0.5 font-semibold ${resolvedAccent.accentTextClass}`}>
                                <Pin className="w-2.5 h-2.5" /> Pinned
                              </span>
                            )}
                            {m.isEdited && !m.isDeleted && <span>· Edited</span>}
                            {mine && (
                              <span
                                className="inline-flex items-center gap-0.5"
                                title={
                                  m.status === 'read' && m.readAtMs
                                    ? `Seen ${formatMessageTime(m.readAtMs)}`
                                    : m.status === 'delivered' && m.deliveredAtMs
                                    ? `Delivered ${formatMessageTime(m.deliveredAtMs)}`
                                    : m.status
                                }
                              >
                                {m._localState === 'sending' ? (
                                  <Clock className="w-3 h-3" />
                                ) : m._localState === 'failed' ? (
                                  <span className="inline-flex items-center gap-1.5 text-red-500 font-medium">
                                    <AlertCircle className="w-3 h-3" />
                                    <span className="max-w-[180px] truncate">{m._errorText || 'Failed to send'}</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void sendMessage({
                                          kind: m.kind,
                                          text: m.text,
                                          mediaUrl: m.mediaUrl,
                                          fileName: m.fileName,
                                          durationSeconds: m.durationSeconds,
                                          locationData: m.locationData,
                                          isForwarded: m.isForwarded,
                                          forwardedFromName: m.forwardedFromName,
                                          retryTempId: m.id,
                                          replyToIdOverride: m.replyToId,
                                          replyToTextOverride: m.replyToText,
                                        })
                                      }
                                      className="underline font-bold hover:text-red-400"
                                    >
                                      Retry
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setMessages((prev) => prev.filter((x) => x.id !== m.id))}
                                      aria-label="Dismiss failed message"
                                      className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                                    >
                                      ×
                                    </button>
                                  </span>
                                ) : m.status === 'read' ? (
                                  <>
                                    <CheckCheck className="w-3.5 h-3.5 text-pink-500" />
                                    <span className="text-pink-500 font-medium">Seen</span>
                                  </>
                                ) : m.status === 'delivered' ? (
                                  <>
                                    <CheckCheck className="w-3.5 h-3.5 text-zinc-400" />
                                    <span>Delivered</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Sent</span>
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}

                  {typingUsers.length > 0 && (
                    <div className="flex items-center gap-2 text-xs text-purple-600 dark:text-purple-400 px-2 py-1">
                      <span className="inline-flex gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-bounce" />
                        <span className="w-1.5 h-1.5 rounded-full bg-pink-500 animate-bounce [animation-delay:120ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-bounce [animation-delay:240ms]" />
                      </span>
                      <span className="font-medium">
                        {typingUsers.map((id) => profilesMap[id]?.displayName || 'Friend').join(', ')} typing...
                      </span>
                    </div>
                  )}
                  <div ref={bottomRef} />
                </div>
                </div>
              </div>
            )}

            {/* Composer */}
            {!mediaGalleryOpen && (
              <div className={`p-2 sm:p-3 space-y-2 min-w-0 ${resolvedTheme.composerWrapClass}`}>
                {activeChatRestriction && (
                  <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{activeChatRestriction}</span>
                  </div>
                )}

                {(replyTo || editingMsg) && (
                  <div className="flex items-center justify-between text-xs px-3 py-1.5 rounded-xl bg-purple-600/10 text-purple-700 dark:text-purple-300">
                    <span className="truncate">
                      {editingMsg
                        ? `Editing: ${editingMsg.text}`
                        : `Replying to ${profilesMap[replyTo!.senderUid]?.displayName || 'member'}: ${replyTo?.text || `[${replyTo?.kind}]`}`}
                    </span>
                    <button
                      onClick={() => {
                        setReplyTo(null);
                        setEditingMsg(null);
                        setMsgText('');
                      }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {pendingAttachment && (
                  <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-2.5 space-y-2 text-zinc-900 dark:text-white">
                    <div className="flex items-center gap-3">
                      {pendingAttachment.kind === 'image' ? (
                        <img
                          src={pendingAttachment.previewUrl}
                          alt={pendingAttachment.fileName}
                          className="w-12 h-12 rounded-xl object-cover shrink-0"
                        />
                      ) : pendingAttachment.kind === 'video' ? (
                        <video
                          src={pendingAttachment.previewUrl}
                          className="w-16 h-12 rounded-xl object-cover shrink-0 bg-black"
                        />
                      ) : pendingAttachment.kind === 'voice' ? (
                        <div className="px-2.5 py-1.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-300 shrink-0 flex items-center gap-2">
                          <Mic className="w-4 h-4" />
                          <audio src={pendingAttachment.previewUrl} controls className="h-7 max-w-[180px]" />
                        </div>
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold truncate">{pendingAttachment.fileName}</p>
                        <p className="text-[11px] text-zinc-500">
                          {formatFileSize(pendingAttachment.fileSize)}
                          {pendingAttachment.durationSeconds ? ` · ${formatCallDuration(pendingAttachment.durationSeconds)}` : ''}
                          {pendingAttachment.status === 'uploading' && ` · Uploading ${pendingAttachment.progress}%`}
                          {pendingAttachment.status === 'uploaded' && ' · Ready to send'}
                        </p>
                        {pendingAttachment.status === 'failed' && (
                          <p className="text-[11px] text-red-500 mt-0.5 truncate">
                            {pendingAttachment.error || 'Upload failed'}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {pendingAttachment.status === 'failed' && (
                          <button
                            type="button"
                            onClick={() => void retryPendingAttachmentUpload()}
                            className="px-2.5 py-1.5 rounded-xl bg-red-600 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" /> Retry
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={clearPendingAttachment}
                          aria-label="Remove attachment"
                          className="p-1.5 rounded-xl hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {pendingAttachment.status === 'uploading' && (
                      <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full nexora-gradient transition-all duration-150"
                          style={{ width: `${Math.max(4, pendingAttachment.progress)}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Compact Dictation (#7) & Schedule (#5) Utility Bar — keeps 360px Send button spacious */}
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      disabled={Boolean(activeChatRestriction)}
                      onClick={toggleMsgDictation}
                      className={`px-2 py-1 rounded-lg font-semibold inline-flex items-center gap-1 shrink-0 transition-colors disabled:opacity-40 ${
                        dictatingMsg
                          ? 'bg-red-600 text-white animate-pulse'
                          : resolvedTheme.isDark
                          ? 'bg-white/10 text-white/85 hover:bg-white/15'
                          : 'bg-black/5 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      {dictatingMsg ? <MicOff className="w-3 h-3" /> : <AudioLines className="w-3 h-3 text-purple-500" />}
                      <span>{dictatingMsg ? 'Stop' : 'Dictate'}</span>
                    </button>
                    <select
                      value={dictateLangMsg}
                      onChange={(e) => setDictateLangMsg(e.target.value)}
                      aria-label="Voice-to-text language"
                      className={`px-1.5 py-1 rounded-lg text-[10px] font-medium max-w-[115px] ${
                        resolvedTheme.isDark
                          ? 'bg-white/10 text-white/85'
                          : 'bg-black/5 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      {VOICE_TO_TEXT_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code} className="text-zinc-900 bg-white">
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(activeChatRestriction)}
                    onClick={() => {
                      setScheduleMsgText(msgText);
                      setScheduleMsgOpen(true);
                    }}
                    className={`px-2 py-1 rounded-lg font-semibold inline-flex items-center gap-1 shrink-0 disabled:opacity-40 ${
                      resolvedTheme.isDark
                        ? 'bg-white/10 text-white/85 hover:bg-white/15'
                        : 'bg-black/5 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    <CalendarClock className="w-3 h-3 text-pink-500" />
                    <span>Schedule</span>
                  </button>
                </div>

                {dictatingMsg && interimMsgSpeech && (
                  <p className="text-[11px] px-2.5 py-1 rounded-lg bg-purple-600/15 text-purple-600 dark:text-purple-300 truncate">
                    Listening: {interimMsgSpeech}
                  </p>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (activeChatRestriction) {
                      showToast(activeChatRestriction, 'error');
                      return;
                    }
                    if (pendingAttachment) {
                      if (pendingAttachment.status === 'uploading') {
                        showToast('Please wait for the upload to finish.', 'info');
                        return;
                      }
                      if (pendingAttachment.status === 'failed' || !pendingAttachment.uploadedUrl) {
                        showToast(pendingAttachment.error || 'Upload failed. Tap Retry first.', 'error');
                        return;
                      }
                      const att = pendingAttachment;
                      const caption =
                        msgText.trim() ||
                        (att.kind === 'voice'
                          ? 'Voice message'
                          : att.kind === 'file'
                          ? att.fileName
                          : '');
                      clearPendingAttachment();
                      void sendMessage({
                        kind: att.kind,
                        text: caption,
                        mediaUrl: att.uploadedUrl,
                        fileName: att.fileName,
                        durationSeconds: att.durationSeconds,
                      });
                      return;
                    }
                    if (!msgText.trim()) return;
                    void sendMessage({ kind: 'text', text: msgText.trim() });
                  }}
                  className="flex items-center gap-1 sm:gap-2 min-w-0 w-full"
                >
                  <label
                    title="Share photo, video, audio or document"
                    className={`min-h-[40px] min-w-[34px] sm:min-w-[40px] shrink-0 rounded-xl flex items-center justify-center touch-manipulation ${
                      resolvedTheme.isDark ? 'text-white/75' : 'text-zinc-500'
                    } ${
                      activeChatRestriction
                        ? 'opacity-40 pointer-events-none'
                        : resolvedTheme.isDark
                        ? 'cursor-pointer hover:bg-white/10'
                        : 'cursor-pointer hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    <Paperclip className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/*,video/*,audio/*,.pdf,.txt,.doc,.docx,.csv,.xls,.xlsx,.ppt,.pptx,.zip,.m4a,.aac,.wav"
                      disabled={Boolean(activeChatRestriction)}
                      className="hidden"
                      onChange={(e) => {
                        void handleFileAttach(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={Boolean(activeChatRestriction)}
                    onClick={toggleVoiceRecord}
                    aria-label={recording ? 'Stop voice recording' : 'Record voice message'}
                    className={`min-h-[40px] min-w-[34px] sm:min-w-[40px] px-1.5 sm:px-2.5 shrink-0 rounded-xl flex items-center justify-center gap-1 transition-colors disabled:opacity-40 touch-manipulation cursor-pointer ${
                      recording
                        ? 'bg-red-600 text-white'
                        : resolvedTheme.isDark
                        ? 'hover:bg-white/10 text-white/75'
                        : 'hover:bg-black/5 dark:hover:bg-white/10 text-zinc-500'
                    }`}
                  >
                    {recording ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-white" />
                        <span className="text-[11px] font-mono tabular-nums">
                          {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')}
                        </span>
                      </>
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(activeChatRestriction)}
                    onClick={() => setLocationModalOpen(true)}
                    title="Share static or live location"
                    aria-label="Share location"
                    className={`min-h-[40px] min-w-[34px] sm:min-w-[40px] shrink-0 rounded-xl flex items-center justify-center transition-colors disabled:opacity-40 touch-manipulation cursor-pointer ${
                      resolvedTheme.isDark
                        ? 'hover:bg-white/10 text-white/75'
                        : 'hover:bg-black/5 dark:hover:bg-white/10 text-zinc-500'
                    }`}
                  >
                    <MapPin className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    value={msgText}
                    disabled={Boolean(activeChatRestriction)}
                    onChange={(e) => handleTypingChange(e.target.value)}
                    placeholder={
                      activeChatRestriction
                        ? 'Messaging unavailable'
                        : uploadingMedia
                        ? 'Uploading media...'
                        : pendingAttachment
                        ? 'Add caption...'
                        : recording
                        ? 'Recording...'
                        : 'Message...'
                    }
                    className={`flex-1 min-w-0 w-full px-3 sm:px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-60 ${resolvedTheme.inputClass}`}
                  />
                  <button
                    type="submit"
                    disabled={Boolean(activeChatRestriction) || (pendingAttachment?.status === 'uploading')}
                    aria-label="Send message"
                    style={resolvedAccent.outgoingGradientStyle}
                    className={`min-h-[40px] min-w-[42px] shrink-0 ${resolvedTheme.sendButtonShapeClass} ${resolvedAccent.outgoingTextClass} flex items-center justify-center hover:opacity-95 disabled:opacity-40 touch-manipulation cursor-pointer shadow-sm`}
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </div>

      {/* Touch & Desktop Message Action Modal */}
      {actionMsg && activeConv && (
        <div
          onClick={() => setActionMsg(null)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <p className="text-xs font-semibold text-zinc-500 truncate">
                {actionMsg.text || `[${actionMsg.kind}]`}
              </p>
              <button onClick={() => setActionMsg(null)} className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Emoji Reactions Row */}
            <div className="flex items-center justify-between gap-1 bg-zinc-100 dark:bg-zinc-900 rounded-2xl p-2">
              {QUICK_REACTIONS.map((emoji) => {
                const active = actionMsg.reactions?.[myUid] === emoji;
                return (
                  <button
                    key={emoji}
                    onClick={() => {
                      toggleReaction(actionMsg, emoji);
                      setActionMsg(null);
                    }}
                    className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center transition-transform hover:scale-110 ${
                      active ? 'bg-purple-600/20 ring-1 ring-purple-500' : 'hover:bg-white dark:hover:bg-zinc-800'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-xs font-semibold">
              <button
                onClick={() => {
                  setReplyTo(actionMsg);
                  setActionMsg(null);
                }}
                className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-2"
              >
                <Reply className="w-4 h-4 text-purple-600" /> Reply
              </button>
              <button
                onClick={() => {
                  setForwardingMsg(actionMsg);
                  setActionMsg(null);
                }}
                className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-2"
              >
                <Forward className="w-4 h-4 text-pink-500" /> Forward
              </button>
              <button
                onClick={() => {
                  const copyVal = actionMsg.text || actionMsg.mediaUrl || '';
                  navigator.clipboard?.writeText(copyVal).catch(() => {});
                  showToast('Copied to clipboard.', 'success');
                  setActionMsg(null);
                }}
                className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-2"
              >
                <Copy className="w-4 h-4 text-zinc-500" /> Copy
              </button>
              <button
                onClick={() => {
                  handlePinMessage(actionMsg);
                  setActionMsg(null);
                }}
                className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-2"
              >
                {activeConv.pinnedMessageId === actionMsg.id ? (
                  <>
                    <PinOff className="w-4 h-4 text-orange-500" /> Unpin
                  </>
                ) : (
                  <>
                    <Pin className="w-4 h-4 text-orange-500" /> Pin
                  </>
                )}
              </button>
              {actionMsg.text && (
                <div className="col-span-2 p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-between gap-2">
                  <select
                    value={translateLang}
                    onChange={(e) => setTranslateLang(e.target.value)}
                    aria-label="Translation target language"
                    className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
                  >
                    {TRANSLATE_LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>{lang}</option>
                    ))}
                  </select>
                  <button
                    onClick={async () => {
                      const target = actionMsg;
                      setActionMsg(null);
                      if (translatedMap[target.id]) {
                        setTranslatedMap((prev) => {
                          const copy = { ...prev };
                          delete copy[target.id];
                          return copy;
                        });
                        return;
                      }
                      try {
                        const res = await callNexoraChatGpt({
                          mode: 'translate',
                          prompt: target.text,
                          language: translateLang,
                        });
                        setTranslatedMap((prev) => ({ ...prev, [target.id]: res.text }));
                      } catch (err) {
                        const msg = err instanceof Error ? err.message : 'Translation failed.';
                        const isKeyMissing = msg.toLowerCase().includes('api_key') || msg.toLowerCase().includes('configured');
                        showToast(
                          isKeyMissing
                            ? 'AI translation is unavailable until OPENAI_API_KEY is configured on the server.'
                            : msg,
                          isKeyMissing ? 'info' : 'error'
                        );
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg nexora-gradient text-white flex items-center gap-1.5 text-xs font-semibold"
                  >
                    <Languages className="w-3.5 h-3.5" /> {translatedMap[actionMsg.id] ? 'Show Original' : `Translate (${translateLang})`}
                  </button>
                </div>
              )}
              {actionMsg.senderUid === myUid && actionMsg.kind === 'text' && (
                <button
                  onClick={() => {
                    setEditingMsg(actionMsg);
                    setMsgText(actionMsg.text);
                    setActionMsg(null);
                  }}
                  className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-2"
                >
                  <Pencil className="w-4 h-4 text-indigo-500" /> Edit
                </button>
              )}
              <button
                onClick={() => {
                  handleDeleteForMe(actionMsg);
                  setActionMsg(null);
                }}
                className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-2 text-zinc-700 dark:text-zinc-300"
              >
                <Trash2 className="w-4 h-4 text-zinc-500" /> Delete for me
              </button>
              {actionMsg.senderUid === myUid && (
                <button
                  onClick={() => {
                    handleUnsendForEveryone(actionMsg);
                    setActionMsg(null);
                  }}
                  className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 flex items-center gap-2 text-red-600 dark:text-red-400"
                >
                  <Trash2 className="w-4 h-4" /> Unsend
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Forward Message Modal */}
      {forwardingMsg && (
        <div
          onClick={() => setForwardingMsg(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <Forward className="w-4 h-4 text-pink-500" /> Forward Message
              </h3>
              <button onClick={() => setForwardingMsg(null)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-500 bg-zinc-100 dark:bg-zinc-900 p-2.5 rounded-xl truncate">
              {forwardingMsg.text || forwardingMsg.fileName || `[${forwardingMsg.kind}]`}
            </p>
            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {visibleConversations.map((c) => {
                const d = getConvDisplay(c);
                return (
                  <button
                    key={c.id}
                    onClick={async () => {
                      const senderName = profilesMap[forwardingMsg.senderUid]?.displayName || 'Friend';
                      await sendMessage({
                        kind: forwardingMsg.kind,
                        text: forwardingMsg.text,
                        mediaUrl: forwardingMsg.mediaUrl,
                        fileName: forwardingMsg.fileName,
                        durationSeconds: forwardingMsg.durationSeconds,
                        locationData: forwardingMsg.locationData,
                        targetConv: c,
                        isForwarded: true,
                        forwardedFromName: senderName,
                      });
                      setForwardingMsg(null);
                      showToast(`Forwarded to ${d.name}.`, 'success');
                    }}
                    className="w-full p-2.5 rounded-xl flex items-center justify-between hover:bg-zinc-100 dark:hover:bg-zinc-900 text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={d.photo} name={d.name} size="sm" showStatus isOnline={d.isOnline} />
                      <span className="text-sm font-semibold truncate">{d.name}</span>
                    </div>
                    <span className="text-xs font-semibold text-purple-600 dark:text-purple-400">Send</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Share Static or Live Location Modal */}
      {locationModalOpen && activeConv && (
        <div
          onClick={() => setLocationModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <MapPin className="w-4 h-4 text-purple-600" />
                Share Location in Chat
              </h3>
              <button
                type="button"
                onClick={() => setLocationModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={capturingGps}
              onClick={handleCaptureGpsLocation}
              className="w-full py-2.5 px-3 rounded-xl nexora-gradient text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <LocateFixed className={`w-4 h-4 ${capturingGps ? 'animate-spin' : ''}`} />
              {capturingGps ? 'Detecting GPS coordinates...' : 'Use Current GPS Location'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-zinc-500 block mb-1">Latitude</label>
                <input
                  type="text"
                  value={locLat}
                  onChange={(e) => setLocLat(e.target.value)}
                  placeholder="27.7172"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-zinc-500 block mb-1">Longitude</label>
                <input
                  type="text"
                  value={locLng}
                  onChange={(e) => setLocLng(e.target.value)}
                  placeholder="85.3240"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <input
                type="text"
                value={locLabel}
                onChange={(e) => setLocLabel(e.target.value)}
                maxLength={120}
                placeholder="Place label (e.g. Meet at Main Gate)"
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
              />
              <input
                type="text"
                value={locAddress}
                onChange={(e) => setLocAddress(e.target.value)}
                maxLength={160}
                placeholder="Optional street / city address"
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
              />
            </div>

            <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2">
              <label className="flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer">
                <span>Share Temporary Live Location</span>
                <input
                  type="checkbox"
                  checked={locLiveMode}
                  onChange={(e) => setLocLiveMode(e.target.checked)}
                  className="accent-purple-600"
                />
              </label>
              {locLiveMode && (
                <div className="flex items-center gap-1.5">
                  {[
                    { m: 15, label: '15 min' },
                    { m: 60, label: '1 hour' },
                    { m: 240, label: '4 hours' },
                  ].map((d) => (
                    <button
                      key={d.m}
                      type="button"
                      onClick={() => setLocLiveDuration(d.m)}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold border ${
                        locLiveDuration === d.m
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleSendLocationMessage()}
              className="w-full py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" /> Send Location Pin
            </button>
          </div>
        </div>
      )}

      {/* Chat Theme, Wallpaper, Mute & Archive Settings Modal */}
      {settingsOpen && activeConv && (
        <div
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <Palette className="w-4 h-4 text-purple-600" />
                {activeConv.isGroup ? 'Group & Chat Settings' : 'Chat Customization & Controls'}
              </h3>
              <button onClick={() => setSettingsOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeConv.isGroup && (() => {
              const adminUids = Array.from(
                new Set([activeConv.createdBy, ...(Array.isArray(activeConv.admins) ? activeConv.admins : [])])
              );
              const isGroupAdmin = adminUids.includes(myUid);
              const isGroupOwner = activeConv.createdBy === myUid;
              const qm = groupMemberSearch.trim().toLowerCase();
              const sortedMembers = [...activeConv.members].sort((a, b) => {
                if (a === activeConv.createdBy) return -1;
                if (b === activeConv.createdBy) return 1;
                const aAdmin = adminUids.includes(a);
                const bAdmin = adminUids.includes(b);
                if (aAdmin !== bAdmin) return aAdmin ? -1 : 1;
                return (profilesMap[a]?.displayName || '').localeCompare(profilesMap[b]?.displayName || '');
              });
              const filteredMembers = sortedMembers.filter((uid) => {
                if (!qm) return true;
                const p = profilesMap[uid];
                return (
                  (p?.displayName || '').toLowerCase().includes(qm) ||
                  (p?.username || '').toLowerCase().includes(qm)
                );
              });
              const inviteCandidates = friendProfiles.filter((fp) => !activeConv.members.includes(fp.uid));

              const handleGroupPhotoUpload = async (files: FileList | null) => {
                if (!files?.[0] || !isGroupAdmin) return;
                setSavingGroupInfo(true);
                try {
                  const [uploaded] = await uploadMediaFiles([files[0]]);
                  if (uploaded?.url) {
                    await updateDoc(doc(db, 'conversations', activeConv.id), {
                      photoURL: uploaded.url,
                      updatedAt: serverTimestamp(),
                    });
                    showToast('Group photo updated.', 'success');
                  }
                } catch (err) {
                  showToast(formatFirestoreError(err).message, 'error');
                } finally {
                  setSavingGroupInfo(false);
                }
              };

              const handleRenameGroup = async () => {
                const nextTitle = groupNameDraft.trim().slice(0, 80);
                if (!nextTitle || !isGroupAdmin) return;
                setSavingGroupInfo(true);
                try {
                  await updateDoc(doc(db, 'conversations', activeConv.id), {
                    title: nextTitle,
                    updatedAt: serverTimestamp(),
                  });
                  showToast('Group name updated.', 'success');
                } catch (err) {
                  showToast(formatFirestoreError(err).message, 'error');
                } finally {
                  setSavingGroupInfo(false);
                }
              };

              const handleAddGroupMember = async (targetUid: string) => {
                if (!isGroupAdmin) return;
                if (activeConv.members.length >= 25) {
                  showToast('Group chat member limit (25) reached.', 'info');
                  return;
                }
                const nextMembers = Array.from(new Set([...activeConv.members, targetUid]));
                try {
                  await updateDoc(doc(db, 'conversations', activeConv.id), {
                    members: nextMembers,
                    updatedAt: serverTimestamp(),
                  });
                  showToast('Member added to group chat.', 'success');
                } catch (err) {
                  showToast(formatFirestoreError(err).message, 'error');
                }
              };

              const handleRemoveGroupMember = async (targetUid: string) => {
                if (!isGroupAdmin || targetUid === activeConv.createdBy) return;
                const nextMembers = activeConv.members.filter((m) => m !== targetUid);
                const nextAdmins = adminUids.filter((a) => a !== targetUid);
                try {
                  await updateDoc(doc(db, 'conversations', activeConv.id), {
                    members: nextMembers,
                    admins: nextAdmins,
                    updatedAt: serverTimestamp(),
                  });
                  showToast('Member removed from group.', 'info');
                } catch (err) {
                  showToast(formatFirestoreError(err).message, 'error');
                }
              };

              const handleToggleGroupAdmin = async (targetUid: string) => {
                if (!isGroupAdmin || targetUid === activeConv.createdBy) return;
                const currentlyAdmin = adminUids.includes(targetUid);
                const nextAdmins = currentlyAdmin
                  ? adminUids.filter((a) => a !== targetUid)
                  : Array.from(new Set([...adminUids, targetUid]));
                try {
                  await updateDoc(doc(db, 'conversations', activeConv.id), {
                    admins: nextAdmins,
                    updatedAt: serverTimestamp(),
                  });
                  showToast(currentlyAdmin ? 'Admin role removed.' : 'Member promoted to admin.', 'success');
                } catch (err) {
                  showToast(formatFirestoreError(err).message, 'error');
                }
              };

              const handleLeaveGroupChat = async () => {
                if (isGroupOwner) {
                  showToast('Group owner cannot leave without deleting the group.', 'info');
                  return;
                }
                const nextMembers = activeConv.members.filter((m) => m !== myUid);
                const nextAdmins = adminUids.filter((a) => a !== myUid);
                try {
                  await updateDoc(doc(db, 'conversations', activeConv.id), {
                    members: nextMembers,
                    admins: nextAdmins,
                    updatedAt: serverTimestamp(),
                  });
                  setSettingsOpen(false);
                  setSelectedConvId(null);
                  showToast('You left the group chat.', 'info');
                } catch (err) {
                  showToast(formatFirestoreError(err).message, 'error');
                }
              };

              return (
                <div className="space-y-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center gap-3">
                    <div className="relative shrink-0">
                      <Avatar src={activeConv.photoURL} name={activeConv.title || 'Group'} size="lg" />
                      {isGroupAdmin && (
                        <label
                          title="Change group photo"
                          className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full nexora-gradient text-white flex items-center justify-center cursor-pointer shadow"
                        >
                          <Camera className="w-3 h-3" />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={savingGroupInfo}
                            onChange={(e) => {
                              handleGroupPhotoUpload(e.target.files);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      {isGroupAdmin ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={groupNameDraft}
                            onChange={(e) => setGroupNameDraft(e.target.value)}
                            maxLength={80}
                            placeholder="Group chat name"
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500/40"
                          />
                          <button
                            onClick={handleRenameGroup}
                            disabled={savingGroupInfo || !groupNameDraft.trim()}
                            className="px-2.5 py-1.5 rounded-xl nexora-gradient text-white text-[11px] font-semibold disabled:opacity-50"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm font-bold truncate">{activeConv.title || 'Group Chat'}</p>
                      )}
                      <p className="text-[11px] text-zinc-500">
                        {activeConv.members.length} members · {adminUids.length} admin{adminUids.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>

                  {/* Members Management */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-zinc-500">Group Members</p>
                      {isGroupAdmin && (
                        <button
                          onClick={() => setGroupAddOpen((v) => !v)}
                          className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 inline-flex items-center gap-1 hover:underline"
                        >
                          <UserPlus className="w-3.5 h-3.5" /> {groupAddOpen ? 'Hide Add' : 'Add Member'}
                        </button>
                      )}
                    </div>

                    {isGroupAdmin && groupAddOpen && (
                      <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 space-y-1.5 max-h-36 overflow-y-auto">
                        {inviteCandidates.length === 0 ? (
                          <p className="text-[11px] text-zinc-500 text-center py-2">All your friends are already in this group.</p>
                        ) : (
                          inviteCandidates.map((fp) => (
                            <div key={fp.uid} className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <Avatar src={fp.photoURL} name={fp.displayName} size="sm" />
                                <span className="truncate font-medium">{fp.displayName}</span>
                              </div>
                              <button
                                onClick={() => handleAddGroupMember(fp.uid)}
                                className="px-2 py-1 rounded-lg bg-purple-600 text-white text-[10px] font-semibold shrink-0"
                              >
                                Add
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={groupMemberSearch}
                        onChange={(e) => setGroupMemberSearch(e.target.value)}
                        placeholder="Search members..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs focus:outline-none"
                      />
                    </div>

                    <div className="max-h-44 overflow-y-auto space-y-1.5">
                      {filteredMembers.map((uid) => {
                        const mp = profilesMap[uid];
                        const isOwnerMember = uid === activeConv.createdBy;
                        const isAdminMember = adminUids.includes(uid);
                        return (
                          <div
                            key={uid}
                            className="flex items-center justify-between gap-2 p-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900"
                          >
                            <button
                              onClick={() => {
                                setSettingsOpen(false);
                                onOpenProfile(uid);
                              }}
                              className="flex items-center gap-2 min-w-0 text-left flex-1"
                            >
                              <Avatar src={mp?.photoURL} name={mp?.displayName || 'Member'} size="sm" showStatus isOnline={onlineUids.has(uid)} />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">
                                  {mp?.displayName || 'NEXORA Member'} {uid === myUid ? '(You)' : ''}
                                </p>
                                <p className="text-[10px] text-zinc-500">
                                  {isOwnerMember ? 'Owner' : isAdminMember ? 'Admin' : 'Member'}
                                </p>
                              </div>
                            </button>
                            {isGroupAdmin && !isOwnerMember && uid !== myUid && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => handleToggleGroupAdmin(uid)}
                                  title={isAdminMember ? 'Remove Admin' : 'Make Admin'}
                                  className="px-2 py-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 text-[10px] font-semibold inline-flex items-center gap-1"
                                >
                                  <Shield className="w-3 h-3 text-purple-600" />
                                  {isAdminMember ? 'Demote' : 'Admin'}
                                </button>
                                <button
                                  onClick={() => handleRemoveGroupMember(uid)}
                                  title="Remove member"
                                  className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400"
                                >
                                  <UserMinus className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {!isGroupOwner && (
                      <button
                        onClick={handleLeaveGroupChat}
                        className="w-full py-2 rounded-xl bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/60 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" /> Leave Group Chat
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Live Theme & Accent Studio (15 Themes + 10 Accents) */}
            {(() => {
              const pTheme = getResolvedChatTheme(previewThemeId);
              const pAccent = getResolvedAccentColor(previewAccentId);
              const applyPreviewToChat = async () => {
                setSavingThemePrefs(true);
                try {
                  await updateDoc(doc(db, 'conversations', activeConv.id), {
                    theme: previewThemeId,
                    accentColor: previewAccentId,
                    updatedAt: serverTimestamp(),
                  });
                  showToast(`${pTheme.name} (${pAccent.name}) applied to this chat.`, 'success');
                } catch (err) {
                  showToast(formatFirestoreError(err).message, 'error');
                } finally {
                  setSavingThemePrefs(false);
                }
              };
              const saveAsMyDefault = async () => {
                if (!myUid) return;
                setSavingThemePrefs(true);
                try {
                  await setDoc(
                    doc(db, 'users', myUid),
                    {
                      defaultChatTheme: previewThemeId,
                      defaultAccentColor: previewAccentId,
                      updatedAt: serverTimestamp(),
                    },
                    { merge: true }
                  );
                  showToast(`Saved ${pTheme.name} + ${pAccent.name} as your default.`, 'success');
                } catch (err) {
                  showToast(formatFirestoreError(err).message, 'error');
                } finally {
                  setSavingThemePrefs(false);
                }
              };
              const resetChatTheme = async () => {
                setSavingThemePrefs(true);
                setPreviewThemeId('classic_minimal');
                setPreviewAccentId('purple');
                try {
                  await updateDoc(doc(db, 'conversations', activeConv.id), {
                    theme: 'classic_minimal',
                    accentColor: 'purple',
                    wallpaper: 'default',
                    updatedAt: serverTimestamp(),
                  });
                  showToast('Conversation reset to Classic Minimal & Purple.', 'info');
                } catch (err) {
                  showToast(formatFirestoreError(err).message, 'error');
                } finally {
                  setSavingThemePrefs(false);
                }
              };

              return (
                <div className="space-y-4">
                  {/* Live Interactive Preview Box */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-zinc-500">Live Preview</p>
                      <span className="text-[11px] font-semibold text-purple-600 dark:text-purple-400">
                        {pTheme.name} · {pAccent.name}
                      </span>
                    </div>
                    <div className={`rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 ${pTheme.shellClass} ${pTheme.fontClass}`}>
                      <div className={`px-3 py-2 flex items-center justify-between ${pTheme.headerClass}`}>
                        <span className={`text-xs font-semibold ${pTheme.headerTextClass}`}>{pTheme.name}</span>
                        <span className={`text-[10px] ${pTheme.headerSubClass}`}>Active now</span>
                      </div>
                      <div className={`p-3 relative space-y-2 ${pTheme.canvasClass}`}>
                        <div className="pointer-events-none absolute inset-0" style={pTheme.patternStyle} />
                        <div className="relative z-[1] space-y-1.5">
                          <div className={`max-w-[78%] px-3 py-1.5 text-xs ${pTheme.incomingBubbleClass}`}>
                            Hey! Check out this theme preview.
                          </div>
                          <div className="flex justify-end">
                            <div
                              style={pAccent.outgoingGradientStyle}
                              className={`max-w-[78%] px-3 py-1.5 text-xs ${pTheme.outgoingBubbleBaseClass} ${pAccent.outgoingTextClass}`}
                            >
                              Looks crisp &amp; custom!
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className={`px-2.5 py-1.5 flex items-center gap-1.5 ${pTheme.composerWrapClass}`}>
                        <div className={`flex-1 px-2.5 py-1 text-[10px] opacity-75 ${pTheme.inputClass}`}>Message...</div>
                        <div
                          style={pAccent.outgoingGradientStyle}
                          className={`px-2.5 py-1 text-[10px] font-semibold ${pTheme.sendButtonShapeClass} ${pAccent.outgoingTextClass}`}
                        >
                          Send
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        disabled={savingThemePrefs}
                        onClick={() => void applyPreviewToChat()}
                        className="py-2 px-2 rounded-xl nexora-gradient text-white text-[11px] font-semibold disabled:opacity-50"
                      >
                        Apply Theme
                      </button>
                      <button
                        type="button"
                        disabled={savingThemePrefs}
                        onClick={() => void saveAsMyDefault()}
                        className="py-2 px-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-[11px] font-semibold disabled:opacity-50"
                      >
                        Save Default
                      </button>
                      <button
                        type="button"
                        disabled={savingThemePrefs}
                        onClick={() => void resetChatTheme()}
                        className="py-2 px-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
                      >
                        Reset
                      </button>
                    </div>
                  </div>

                  {/* 15 Distinct Chat Themes */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-zinc-500">15 Message Themes (Tap to Preview)</p>
                    <div className="grid grid-cols-3 gap-2">
                      {CHAT_THEME_LIST.map((t) => {
                        const isPreviewing = previewThemeId === t.id;
                        const isSaved = resolvedTheme.id === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setPreviewThemeId(t.id)}
                            title={t.subtitle}
                            className={`p-2 rounded-xl border text-left space-y-1 transition-all ${
                              isPreviewing
                                ? 'border-purple-600 ring-2 ring-purple-500/40 bg-purple-600/10'
                                : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                            }`}
                          >
                            <div
                              className="h-7 rounded-lg border border-black/10 dark:border-white/10 flex items-end justify-between p-1"
                              style={{ background: t.previewGradient }}
                            >
                              {isSaved && (
                                <span className="text-[8px] font-bold px-1 py-0.2 rounded bg-black/55 text-white">
                                  Active
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-semibold truncate">{t.name}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 10 Separate Accent Colors */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-zinc-500">10 Accent Colors (Independent from Theme)</p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {ACCENT_COLOR_LIST.map((ac) => {
                        const selected = previewAccentId === ac.id;
                        return (
                          <button
                            key={ac.id}
                            type="button"
                            onClick={() => setPreviewAccentId(ac.id)}
                            className={`p-1.5 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                              selected
                                ? 'border-purple-600 ring-2 ring-purple-500/40 bg-purple-600/10'
                                : 'border-zinc-200 dark:border-zinc-800'
                            }`}
                          >
                            <span
                              className="w-6 h-6 rounded-full shadow-xs"
                              style={ac.swatchStyle}
                            />
                            <span className="text-[10px] font-medium truncate max-w-full">{ac.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Chat Wallpapers */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-zinc-500">Background Wallpaper Overlay</p>
                <label className="text-xs font-semibold text-purple-600 dark:text-purple-400 cursor-pointer hover:underline">
                  Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handleWallpaperUpload(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {CHAT_WALLPAPERS.map((w) => {
                  const selected = (activeConv.wallpaper || 'default') === w.id;
                  return (
                    <button
                      key={w.id}
                      onClick={async () => {
                        try {
                          await updateDoc(doc(db, 'conversations', activeConv.id), {
                            wallpaper: w.id,
                            updatedAt: serverTimestamp(),
                          });
                        } catch (err) {
                          showToast(formatFirestoreError(err).message, 'error');
                        }
                      }}
                      className={`p-2 rounded-xl border text-left space-y-1 text-[11px] ${
                        selected ? 'border-purple-600 ring-1 ring-purple-500 font-semibold' : 'border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <div className={`h-8 rounded-lg ${w.previewClass}`} />
                      <p className="truncate">{w.label}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Assign Conversation to Folders (#6) */}
            {chatFolders.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-zinc-500">Chat Folders</p>
                  <button
                    type="button"
                    onClick={() => setFoldersModalOpen(true)}
                    className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                  >
                    Manage
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {chatFolders.map((f) => {
                    const included = f.data.conversationIds.includes(activeConv.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => void handleToggleConvInFolder(f, activeConv.id)}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center gap-1.5 ${
                          included
                            ? 'bg-purple-600/15 border-purple-500 text-purple-700 dark:text-purple-300'
                            : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${FOLDER_DOT_CLASSES[f.data.color] || 'bg-purple-500'}`} />
                        {f.data.name}
                        {included && <Check className="w-3 h-3" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Mute, Archive, Clear & Delete Conversation Actions */}
            <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => toggleMuteConversation(activeConv)}
                  className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-xs font-semibold flex items-center justify-center gap-2"
                >
                  {activeIsMuted ? (
                    <>
                      <Bell className="w-4 h-4 text-purple-600" /> Unmute
                    </>
                  ) : (
                    <>
                      <BellOff className="w-4 h-4 text-zinc-500" /> Mute Chat
                    </>
                  )}
                </button>
                <button
                  onClick={() => {
                    toggleArchiveConversation(activeConv);
                    setSettingsOpen(false);
                  }}
                  className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-xs font-semibold flex items-center justify-center gap-2"
                >
                  {activeIsArchived ? (
                    <>
                      <ArchiveRestore className="w-4 h-4 text-purple-600" /> Unarchive
                    </>
                  ) : (
                    <>
                      <Archive className="w-4 h-4 text-orange-500" /> Archive
                    </>
                  )}
                </button>
              </div>

              {confirmClearChat ? (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-center justify-between gap-2 text-xs">
                  <span className="text-red-700 dark:text-red-300 font-medium">Clear chat history for you?</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={clearingChat}
                      onClick={handleClearConversation}
                      className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold disabled:opacity-50"
                    >
                      {clearingChat ? 'Clearing…' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearChat(false)}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearChat(true)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-red-300 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-red-600 flex items-center justify-center gap-2"
                >
                  <Eraser className="w-4 h-4" /> Clear Conversation
                </button>
              )}

              {confirmDeleteConv ? (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 space-y-2 text-xs">
                  <p className="text-red-700 dark:text-red-300 font-semibold">
                    Delete this conversation?
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={deletingConv}
                      onClick={() => void handleHideConversationForMe()}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 font-semibold disabled:opacity-50"
                    >
                      {deletingConv ? 'Removing…' : 'Remove for Me'}
                    </button>
                    {activeConv.createdBy === myUid && (
                      <button
                        type="button"
                        disabled={deletingConv}
                        onClick={() => void handleDeleteConversationPermanently()}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-semibold disabled:opacity-50"
                      >
                        Delete Everyone
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteConv(false)}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteConv(true)}
                  className="w-full p-2.5 rounded-xl bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/60 text-xs font-semibold text-red-600 dark:text-red-400 flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" /> Delete Conversation
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Chat / Group Modal */}
      {newChatOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-bold text-lg">{groupMode ? 'Create Group Chat' : 'New Message'}</h3>
              <button onClick={() => setNewChatOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 mb-3">
              <button
                onClick={() => setGroupMode(false)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${!groupMode ? 'bg-white dark:bg-zinc-800 shadow-sm' : 'text-zinc-500'}`}
              >
                Direct Chat
              </button>
              <button
                onClick={() => setGroupMode(true)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${groupMode ? 'bg-white dark:bg-zinc-800 shadow-sm' : 'text-zinc-500'}`}
              >
                Group Chat
              </button>
            </div>
            {groupMode && (
              <input
                type="text"
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Group name..."
                className="w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm mb-3 focus:outline-none"
              />
            )}
            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {friendProfiles.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">Add friends first to start messaging.</p>
              ) : (
                friendProfiles.map((p) => {
                  const picked = groupPicked.includes(p.uid);
                  return (
                    <button
                      key={p.uid}
                      onClick={async () => {
                        if (groupMode) {
                          setGroupPicked((prev) => (picked ? prev.filter((x) => x !== p.uid) : [...prev, p.uid]));
                        } else {
                          try {
                            const cid = await openDirectConversation(p.uid);
                            setSelectedConvId(cid);
                            setChatBucket('active');
                            setNewChatOpen(false);
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'Unable to start conversation.', 'error');
                          }
                        }
                      }}
                      className={`w-full p-2.5 rounded-xl flex items-center justify-between text-left ${
                        picked ? 'bg-purple-600/15' : 'hover:bg-zinc-100 dark:hover:bg-zinc-900'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Avatar src={p.photoURL} name={p.displayName} size="sm" showStatus isOnline={onlineUids.has(p.uid)} />
                        <div>
                          <p className="text-sm font-semibold">{p.displayName}</p>
                          <p className="text-xs text-zinc-500">@{p.username}</p>
                        </div>
                      </div>
                      {groupMode && picked && <Check className="w-4 h-4 text-purple-600" />}
                    </button>
                  );
                })
              )}
            </div>
            {groupMode && (
              <button
                onClick={handleCreateGroup}
                className="mt-4 w-full py-2.5 rounded-xl nexora-gradient text-white text-xs font-semibold"
              >
                Create Group ({groupPicked.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox + Save */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
        >
          <div className="absolute top-4 right-4 flex items-center gap-2">
            <a
              href={lightboxUrl}
              download
              onClick={(e) => e.stopPropagation()}
              className="min-h-[42px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" /> Save Image
            </a>
            <button
              onClick={() => setLightboxUrl(null)}
              className="min-h-[42px] min-w-[42px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <img
            src={lightboxUrl}
            alt="Full screen"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[90vh] object-contain rounded-xl"
          />
        </div>
      )}

      {/* Manage Chat Folders Modal (#6) */}
      {foldersModalOpen && (
        <div
          onClick={() => setFoldersModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <Folder className="w-4 h-4 text-purple-600" /> Manage Chat Folders
              </h3>
              <button onClick={() => setFoldersModalOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <p className="text-xs font-semibold text-zinc-500">Create Folder</p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  maxLength={40}
                  placeholder="Personal, Work, Family..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none"
                />
                <button
                  type="button"
                  disabled={savingFolder || !newFolderName.trim()}
                  onClick={() => void handleCreateChatFolder()}
                  className="px-3 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50 shrink-0"
                >
                  Create
                </button>
              </div>
              <div className="flex items-center gap-2 pt-1">
                {(['purple', 'pink', 'orange', 'blue', 'emerald'] as const).map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setNewFolderColor(col)}
                    className={`w-6 h-6 rounded-full ${FOLDER_DOT_CLASSES[col]} ${
                      newFolderColor === col ? 'ring-2 ring-offset-2 ring-zinc-900 dark:ring-white' : 'opacity-70'
                    }`}
                    aria-label={`Select ${col} color`}
                  />
                ))}
              </div>
            </div>

            {chatFolders.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-6">No custom folders yet. Create one above to organize chats.</p>
            ) : (
              <div className="space-y-3">
                {chatFolders.map((folder) => (
                  <div
                    key={folder.id}
                    className="p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      {editingFolderId === folder.id ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <input
                            type="text"
                            value={editingFolderName}
                            onChange={(e) => setEditingFolderName(e.target.value)}
                            maxLength={40}
                            className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs"
                          />
                          <button
                            type="button"
                            disabled={savingFolder}
                            onClick={() => void handleRenameChatFolder(folder)}
                            className="px-2.5 py-1 rounded-lg nexora-gradient text-white text-[11px] font-semibold"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${FOLDER_DOT_CLASSES[folder.data.color] || 'bg-purple-500'}`} />
                          <span className="text-sm font-semibold truncate">{folder.data.name}</span>
                          <span className="text-[11px] text-zinc-500">({folder.data.conversationIds.length})</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFolderId(folder.id);
                            setEditingFolderName(folder.data.name);
                          }}
                          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
                          title="Rename folder"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={savingFolder}
                          onClick={() => void handleDeleteChatFolder(folder.id)}
                          className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-500"
                          title="Delete folder"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {visibleConversations.slice(0, 25).map((conv) => {
                        const d = getConvDisplay(conv);
                        const checked = folder.data.conversationIds.includes(conv.id);
                        return (
                          <label
                            key={conv.id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-900 text-xs cursor-pointer"
                          >
                            <span className="truncate">{d.name}</span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => void handleToggleConvInFolder(folder, conv.id)}
                              className="accent-purple-600"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Schedule Message Modal (#5) */}
      {scheduleMsgOpen && activeConv && (
        <div
          onClick={() => setScheduleMsgOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-purple-600" /> Schedule Message
              </h3>
              <button onClick={() => setScheduleMsgOpen(false)} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-500">
              Deliver automatically to <span className="font-semibold text-zinc-800 dark:text-zinc-200">{getConvDisplay(activeConv).name}</span>
            </p>
            <textarea
              value={scheduleMsgText}
              onChange={(e) => setScheduleMsgText(e.target.value.slice(0, 2000))}
              rows={3}
              placeholder="Write your scheduled message..."
              className="w-full p-3 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
            />
            <div>
              <label className="text-xs font-semibold text-zinc-500 block mb-1">Send Date &amp; Time</label>
              <input
                type="datetime-local"
                value={scheduleMsgAt}
                onChange={(e) => setScheduleMsgAt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setScheduleMsgOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingScheduleMsg || !scheduleMsgText.trim()}
                onClick={() => void handleSaveScheduledMessage()}
                className="px-4 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingScheduleMsg ? 'Scheduling...' : 'Schedule Message'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
