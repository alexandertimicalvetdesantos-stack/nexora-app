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
} from 'lucide-react';
import {
  collection,
  addDoc,
  doc,
  updateDoc,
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
  notifyMessageRecipients,
} from '../lib/api';
import { useNexora } from '../context/NexoraContext';
import { Avatar } from './Avatar';
import type { CallLogDoc, ConversationDoc, MessageDoc, PostDoc } from '../types';

const CHAT_THEMES: Record<string, { label: string; bubble: string; swatch: string }> = {
  purple: {
    label: 'NEXORA Purple',
    bubble: 'bg-purple-600 text-white',
    swatch: 'bg-purple-600',
  },
  pink: {
    label: 'Vibrant Pink',
    bubble: 'bg-pink-500 text-white',
    swatch: 'bg-pink-500',
  },
  orange: {
    label: 'Solar Orange',
    bubble: 'bg-orange-500 text-white',
    swatch: 'bg-orange-500',
  },
  slate: {
    label: 'Monochrome Slate',
    bubble: 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950',
    swatch: 'bg-zinc-800',
  },
  aurora: {
    label: 'Aurora Gradient',
    bubble: 'bg-gradient-to-br from-purple-600 via-pink-500 to-orange-500 text-white',
    swatch: 'bg-gradient-to-br from-purple-600 to-orange-500',
  },
  ocean: {
    label: 'Oceanic Blue',
    bubble: 'bg-gradient-to-br from-indigo-600 to-cyan-500 text-white',
    swatch: 'bg-gradient-to-br from-indigo-600 to-cyan-500',
  },
};

const CHAT_WALLPAPERS: Array<{ id: string; label: string; bgClass: string; previewClass: string }> = [
  {
    id: 'default',
    label: 'Clean Canvas',
    bgClass: 'bg-zinc-50/70 dark:bg-[#0E111B]',
    previewClass: 'bg-zinc-100 dark:bg-zinc-900',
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

    return () => unsubCalls();
  }, [myUid]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) || null,
    [conversations, selectedConvId]
  );

  useEffect(() => {
    setGroupNameDraft(activeConv?.title || '');
  }, [activeConv?.id, activeConv?.title]);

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
      payload.text ||
      (payload.kind === 'image'
        ? 'Photo'
        : payload.kind === 'video'
        ? 'Video'
        : payload.kind === 'voice'
        ? 'Voice message'
        : payload.fileName || `[${payload.kind}]`)
    ).slice(0, 300);

    try {
      await addDoc(collection(db, 'conversations', conv.id, 'messages'), {
        senderUid: myUid,
        kind: payload.kind,
        text: payload.text.slice(0, 2000),
        ...(payload.mediaUrl ? { mediaUrl: payload.mediaUrl.slice(0, 1450) } : {}),
        ...(payload.fileName ? { fileName: payload.fileName.slice(0, 160) } : {}),
        ...(typeof payload.durationSeconds === 'number'
          ? { durationSeconds: Math.min(3600, Math.max(0, Math.round(payload.durationSeconds))) }
          : {}),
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
        updatedAt: serverTimestamp(),
      });

      // Fire-and-forget server-side WebSocket & optional FCM notification dispatch
      const recipientUids = conv.members.filter((m) => m !== myUid);
      if (recipientUids.length > 0) {
        notifyMessageRecipients({
          conversationId: conv.id,
          recipientUids,
          senderName: myProfile?.displayName || user?.displayName || 'NEXORA Member',
          previewText: previewSummary.slice(0, 160),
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

  const activeConvsCount = useMemo(
    () => conversations.filter((c) => !(c.archivedByUids || []).includes(myUid)).length,
    [conversations, myUid]
  );
  const archivedConvsCount = useMemo(
    () => conversations.filter((c) => (c.archivedByUids || []).includes(myUid)).length,
    [conversations, myUid]
  );

  const filteredConvs = conversations.filter((c) => {
    const isArchived = Array.isArray(c.archivedByUids) && c.archivedByUids.includes(myUid);
    if (chatBucket === 'archived' ? !isArchived : isArchived) return false;
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    const d = getConvDisplay(c);
    return (
      d.name.toLowerCase().includes(q) ||
      (c.lastMessageText || '').toLowerCase().includes(q)
    );
  });

  const filteredCalls = useMemo(() => {
    return calls.filter((c) => {
      if (callFilter === 'missed') return c.status === 'missed' || c.status === 'declined';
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
  const bubbleClass = (CHAT_THEMES[activeConv?.theme || 'purple'] || CHAT_THEMES.purple).bubble;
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
        theme: 'purple',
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
              Chats ({conversations.length})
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
              const missed = call.status === 'missed' || call.status === 'declined';
              const durLabel = formatCallDuration(call.durationSeconds);
              const dateTimeLabel = formatExactDateTime(call.createdAt);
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
                          {durLabel ? ` · ${durLabel}` : ` · ${call.status}`}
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
          selectedConvId ? 'flex' : 'hidden lg:flex'
        }`}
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
                : 'Real-time messages, reactions, replies, forwarding, wallpapers, voice notes, and WebRTC calls.'}
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            {(() => {
              const info = getConvDisplay(activeConv);
              return (
                <div className="px-2.5 sm:px-4 py-2.5 sm:py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-1.5 sm:gap-2 bg-white dark:bg-[#131622] z-10 min-w-0">
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedConvId(null)}
                      className="lg:hidden p-1.5 sm:p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0 touch-manipulation cursor-pointer"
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
                        <p className="text-sm font-semibold truncate text-zinc-950 dark:text-white">{info.name}</p>
                        {activeIsMuted && <BellOff className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
                      </div>
                      <p className={`text-[11px] truncate ${typingUsers.length > 0 ? 'text-purple-600 dark:text-purple-400 font-semibold' : 'text-zinc-500'}`}>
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
                          className="min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-purple-600 dark:text-purple-400 touch-manipulation cursor-pointer"
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startCall(info.peerUid!, 'video')}
                          title="Video Call"
                          className="min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-pink-500 touch-manipulation cursor-pointer"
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
                        chatSearchOpen ? 'bg-purple-600/15 text-purple-600 dark:text-purple-400' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      <Search className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaGalleryOpen((o) => !o)}
                      title="Shared Media Gallery"
                      className={`min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl flex items-center justify-center touch-manipulation cursor-pointer ${
                        mediaGalleryOpen ? 'bg-purple-600/15 text-purple-600 dark:text-purple-400' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      <ImageIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      title="Theme, Wallpaper, Mute & Archive"
                      className="min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500 touch-manipulation cursor-pointer"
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
              /* Messages List with Wallpaper */
              <div className={`flex-1 overflow-y-auto p-4 space-y-3 relative ${activeWallpaperPreset?.bgClass || CHAT_WALLPAPERS[0].bgClass}`}>
                {customWallpaperUrl && (
                  <img
                    src={customWallpaperUrl}
                    alt="Chat wallpaper"
                    className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none select-none"
                  />
                )}
                <div className="relative z-[1] space-y-3">
                  {messages.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-14">No messages yet. Say hello!</p>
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
                            <span className="text-[10px] text-zinc-500 ml-1 mb-0.5">{sender?.displayName}</span>
                          )}
                          <div className={`flex items-end gap-1.5 max-w-[85%] ${mine ? 'flex-row-reverse' : 'flex-row'}`}>
                            <div
                              onClick={() => !m.isDeleted && !m._localState && setActionMsg(m)}
                              className={`rounded-2xl px-3.5 py-2.5 text-sm relative cursor-pointer ${
                                mine
                                  ? bubbleClass
                                  : 'bg-white dark:bg-[#191D2D] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100'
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
                                    <div onClick={(e) => e.stopPropagation()} className="space-y-1 mb-1">
                                      <audio src={m.mediaUrl} controls className="max-w-[230px] h-9" />
                                      {typeof m.durationSeconds === 'number' && m.durationSeconds > 0 && (
                                        <span className="text-[10px] opacity-75 block">
                                          Voice note · {formatCallDuration(m.durationSeconds)}
                                        </span>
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
                                  {m.text && m.kind !== 'file' && m.kind !== 'voice' && (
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
                          <div className="flex items-center gap-2 mt-1 px-1 text-[10px] text-zinc-400">
                            <span>{formatMessageTime(m.createdAt)}</span>
                            {isPinned && (
                              <span className="inline-flex items-center gap-0.5 text-purple-600 dark:text-purple-400 font-semibold">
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
            )}

            {/* Composer */}
            {!mediaGalleryOpen && (
              <div className="p-2.5 sm:p-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2 bg-white dark:bg-[#131622] min-w-0">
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
                  <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-2.5 space-y-2">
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
                  className="flex items-center gap-1.5 sm:gap-2 min-w-0 w-full"
                >
                  <label
                    title="Share photo, video, audio or document"
                    className={`min-h-[42px] min-w-[40px] sm:min-w-[42px] shrink-0 rounded-xl flex items-center justify-center text-zinc-500 touch-manipulation ${
                      activeChatRestriction ? 'opacity-40 pointer-events-none' : 'cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800'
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
                    className={`min-h-[42px] min-w-[40px] px-2 sm:px-2.5 shrink-0 rounded-xl flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 touch-manipulation cursor-pointer ${
                      recording ? 'bg-red-600 text-white' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500'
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
                        ? 'Add a caption (optional)...'
                        : recording
                        ? 'Recording voice message...'
                        : 'Message...'
                    }
                    className="flex-1 min-w-0 w-full px-3 sm:px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={Boolean(activeChatRestriction) || (pendingAttachment?.status === 'uploading')}
                    aria-label="Send message"
                    className="min-h-[42px] min-w-[42px] shrink-0 rounded-xl nexora-gradient text-white flex items-center justify-center hover:opacity-95 disabled:opacity-40 touch-manipulation cursor-pointer"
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
                      const res = await callNexoraChatGpt({ mode: 'translate', prompt: target.text, language: 'English' });
                      setTranslatedMap((prev) => ({ ...prev, [target.id]: res.text }));
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Translation failed.', 'error');
                    }
                  }}
                  className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 flex items-center gap-2"
                >
                  <Languages className="w-4 h-4 text-blue-500" /> {translatedMap[actionMsg.id] ? 'Original' : 'Translate'}
                </button>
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
              {conversations.map((c) => {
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

            {/* Chat Themes */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-500">Bubble Theme</p>
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(CHAT_THEMES).map(([key, t]) => {
                  const selected = (activeConv.theme || 'purple') === key;
                  return (
                    <button
                      key={key}
                      onClick={async () => {
                        try {
                          await updateDoc(doc(db, 'conversations', activeConv.id), {
                            theme: key,
                            updatedAt: serverTimestamp(),
                          });
                        } catch (err) {
                          showToast(formatFirestoreError(err).message, 'error');
                        }
                      }}
                      className={`p-2 rounded-xl border text-left flex items-center gap-2 text-xs ${
                        selected ? 'border-purple-600 bg-purple-600/10 font-semibold' : 'border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-md shrink-0 ${t.swatch}`} />
                      <span className="truncate">{t.label.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chat Wallpapers */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-zinc-500">Chat Wallpaper</p>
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

            {/* Mute, Archive & Clear Conversation Actions */}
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
    </div>
  );
}
