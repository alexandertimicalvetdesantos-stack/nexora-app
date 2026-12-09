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
} from 'firebase/firestore';
import { db, formatFirestoreError, formatLastSeen, formatRelativeTime, handleFirestoreError, isSafeUrl, OperationType } from '../lib/firebase';
import { uploadMediaFiles, callNexoraGimini } from '../lib/api';
import { useNexora } from '../context/NexoraContext';
import { Avatar } from './Avatar';
import type { CallLogDoc, ConversationDoc, MessageDoc, PostDoc } from '../types';

const CHAT_THEMES: Record<string, string> = {
  purple: 'bg-purple-600 text-white',
  pink: 'bg-pink-500 text-white',
  orange: 'bg-orange-500 text-white',
  slate: 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950',
};

const QUICK_REACTIONS = ['❤️', '😂', '🔥', '👍', '🎉'];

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
    profilesMap,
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
  const [conversations, setConversations] = useState<ConversationDoc[]>([]);
  const [calls, setCalls] = useState<CallLogDoc[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(initialConversationId || null);
  const [messages, setMessages] = useState<MessageDoc[]>([]);
  const [searchText, setSearchText] = useState('');
  const [msgText, setMsgText] = useState('');
  const [replyTo, setReplyTo] = useState<MessageDoc | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessageDoc | null>(null);
  const [translatedMap, setTranslatedMap] = useState<Record<string, string>>({});
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [mediaGalleryOpen, setMediaGalleryOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [groupMode, setGroupMode] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupPicked, setGroupPicked] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialConversationId) {
      setSelectedConvId(initialConversationId);
      setSideTab('chats');
    }
  }, [initialConversationId]);

  // Subscribe to conversations & call logs
  useEffect(() => {
    if (!myUid) return;
    const unsubConvs = onSnapshot(
      query(collection(db, 'conversations'), where('members', 'array-contains', myUid), limit(80)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConversationDoc, 'id'>) }));
        list.sort((a, b) => {
          const am = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          const bm = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          return bm - am;
        });
        setConversations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );

    const unsubCalls = onSnapshot(
      query(collection(db, 'calls'), where('participants', 'array-contains', myUid), limit(80)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CallLogDoc, 'id'>) }));
        list.sort((a, b) => {
          const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          return bm - am;
        });
        setCalls(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'calls')
    );

    return () => {
      unsubConvs();
      unsubCalls();
    };
  }, [myUid]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) || null,
    [conversations, selectedConvId]
  );

  // Subscribe to messages inside selected conversation
  useEffect(() => {
    if (!selectedConvId || !myUid) {
      setMessages([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'conversations', selectedConvId, 'messages'), limit(150)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MessageDoc, 'id'>) }));
        list.sort((a, b) => {
          const am = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          const bm = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
          return am - bm;
        });
        setMessages(list);
        // Mark incoming unread messages as read
        for (const m of list) {
          if (m.senderUid !== myUid && m.status !== 'read') {
            updateDoc(doc(db, 'conversations', selectedConvId, 'messages', m.id), {
              status: 'read',
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }
        window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${selectedConvId}/messages`)
    );
    return unsub;
  }, [myUid, selectedConvId]);

  const sendMessage = async (payload: {
    text: string;
    kind: MessageDoc['kind'];
    mediaUrl?: string;
    fileName?: string;
  }) => {
    if (!myUid || !selectedConvId || !activeConv) return;
    if (editingMsg) {
      try {
        await updateDoc(doc(db, 'conversations', selectedConvId, 'messages', editingMsg.id), {
          text: payload.text.trim().slice(0, 2000),
          isEdited: true,
          updatedAt: serverTimestamp(),
        });
        setEditingMsg(null);
        setMsgText('');
      } catch (err) {
        showToast(formatFirestoreError(err).message, 'error');
        handleFirestoreError(err, OperationType.UPDATE, `conversations/${selectedConvId}/messages/${editingMsg.id}`);
      }
      return;
    }

    const tempId = `tmp_${Date.now()}`;
    const optimistic: MessageDoc = {
      id: tempId,
      senderUid: myUid,
      text: payload.text,
      kind: payload.kind,
      mediaUrl: payload.mediaUrl,
      fileName: payload.fileName,
      replyToId: replyTo?.id,
      replyToText: replyTo?.text?.slice(0, 200),
      status: 'sent',
      isEdited: false,
      isDeleted: false,
      _localState: 'sending',
    };
    setMessages((prev) => [...prev, optimistic]);
    setMsgText('');
    setReplyTo(null);
    sendTyping(selectedConvId, activeConv.members, false);

    const anyPeerOnline = activeConv.members.some((m) => m !== myUid && onlineUids.has(m));

    try {
      await addDoc(collection(db, 'conversations', selectedConvId, 'messages'), {
        senderUid: myUid,
        kind: payload.kind,
        text: payload.text.slice(0, 2000),
        ...(payload.mediaUrl ? { mediaUrl: payload.mediaUrl.slice(0, 500) } : {}),
        ...(payload.fileName ? { fileName: payload.fileName.slice(0, 160) } : {}),
        ...(replyTo ? { replyToId: replyTo.id, replyToText: replyTo.text.slice(0, 200) } : {}),
        status: anyPeerOnline ? 'delivered' : 'sent',
        isEdited: false,
        isDeleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'conversations', selectedConvId), {
        lastMessageText: (payload.text || `[${payload.kind}]`).slice(0, 300),
        lastMessageSenderUid: myUid,
        updatedAt: serverTimestamp(),
      });
    } catch {
      setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, _localState: 'failed' } : m)));
      showToast('Message failed to send.', 'error');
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

  const handleFileAttach = async (files: FileList | null) => {
    if (!files?.length || !selectedConvId) return;
    try {
      const [uploaded] = await uploadMediaFiles([files[0]]);
      const kind: MessageDoc['kind'] = uploaded.mimeType.startsWith('image/')
        ? 'image'
        : uploaded.mimeType.startsWith('video/')
        ? 'video'
        : uploaded.mimeType.startsWith('audio/')
        ? 'voice'
        : 'file';
      await sendMessage({
        kind,
        text: kind === 'file' ? uploaded.originalName : '',
        mediaUrl: uploaded.url,
        fileName: uploaded.originalName,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'File upload failed.', 'error');
    }
  };

  const toggleVoiceRecord = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      audioChunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], `voice_${Date.now()}.webm`, { type: 'audio/webm' });
        try {
          const [uploaded] = await uploadMediaFiles([file]);
          await sendMessage({ kind: 'voice', text: 'Voice message', mediaUrl: uploaded.url, fileName: file.name });
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Voice upload failed.', 'error');
        }
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
    } catch {
      showToast('Microphone permission denied.', 'error');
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

  const getConvDisplay = (conv: ConversationDoc) => {
    if (conv.isGroup) {
      return {
        name: conv.title || 'Group Chat',
        photo: '',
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

  const friendProfiles = getFriendUids(myUid)
    .map((id) => profilesMap[id])
    .filter(Boolean);

  const filteredConvs = conversations.filter((c) => {
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    const d = getConvDisplay(c);
    return (
      d.name.toLowerCase().includes(q) ||
      (c.lastMessageText || '').toLowerCase().includes(q)
    );
  });

  const sharedMedia = messages.filter((m) => !m.isDeleted && m.mediaUrl && (m.kind === 'image' || m.kind === 'video'));
  const bubbleClass = CHAT_THEMES[activeConv?.theme || 'purple'] || CHAT_THEMES.purple;
  const typingUsers = (selectedConvId ? typingByConv[selectedConvId] || [] : []).filter((u) => u !== myUid);

  const handleCreateGroup = async () => {
    if (!myUid || groupPicked.length < 1) {
      showToast('Select at least one friend for the group.', 'info');
      return;
    }
    const members = Array.from(new Set([myUid, ...groupPicked]));
    try {
      const ref = await addDoc(collection(db, 'conversations'), {
        isGroup: true,
        title: groupTitle.trim().slice(0, 80) || 'NEXORA Group',
        members,
        createdBy: myUid,
        lastMessageText: 'Group created',
        lastMessageSenderUid: myUid,
        theme: 'purple',
        disappearingSeconds: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedConvId(ref.id);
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
    <div className="max-w-6xl mx-auto w-full h-[calc(100vh-145px)] lg:h-[calc(100vh-90px)] rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
      {/* Left Sidebar: Conversations & Call History */}
      <div
        className={`lg:col-span-4 border-r border-zinc-200 dark:border-zinc-800 flex flex-col min-h-0 ${
          selectedConvId ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="font-display font-bold text-xl">Messages</h1>
            <button
              onClick={() => setNewChatOpen(true)}
              className="px-3 py-1.5 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Users className="w-3.5 h-3.5" /> New
            </button>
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

          {sideTab === 'chats' && (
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
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
          {sideTab === 'chats' ? (
            filteredConvs.length === 0 ? (
              <div className="p-8 text-center text-zinc-500 text-xs">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="font-medium text-zinc-700 dark:text-zinc-300">No conversations yet</p>
                <p className="mt-1">Tap New to start a 1:1 or group chat with your friends.</p>
              </div>
            ) : (
              filteredConvs.map((c) => {
                const d = getConvDisplay(c);
                const selected = c.id === selectedConvId;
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
                        <p className="text-sm font-semibold truncate text-zinc-950 dark:text-white">{d.name}</p>
                        <span className="text-[10px] text-zinc-400 shrink-0">{formatRelativeTime(c.updatedAt)}</span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {c.lastMessageText || 'Start chatting...'}
                      </p>
                    </div>
                  </button>
                );
              })
            )
          ) : calls.length === 0 ? (
            <div className="p-8 text-center text-zinc-500 text-xs">
              <Phone className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="font-medium text-zinc-700 dark:text-zinc-300">No call history yet</p>
              <p className="mt-1">Audio and video calls placed on NEXORA are logged here.</p>
            </div>
          ) : (
            calls.map((call) => {
              const otherUid = call.callerUid === myUid ? call.calleeUid : call.callerUid;
              const p = profilesMap[otherUid];
              const outgoing = call.callerUid === myUid;
              const missed = call.status === 'missed' || call.status === 'declined';
              return (
                <div key={call.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={p?.photoURL} name={p?.displayName} size="sm" showStatus isOnline={onlineUids.has(otherUid)} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{p?.displayName || 'Member'}</p>
                      <p className={`text-[11px] flex items-center gap-1 ${missed ? 'text-red-500' : 'text-zinc-500'}`}>
                        {missed ? (
                          <PhoneMissed className="w-3 h-3" />
                        ) : outgoing ? (
                          <PhoneOutgoing className="w-3 h-3" />
                        ) : (
                          <PhoneIncoming className="w-3 h-3" />
                        )}
                        <span className="capitalize">
                          {call.mode} · {call.status}
                          {call.durationSeconds > 0 ? ` · ${call.durationSeconds}s` : ''}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => startCall(otherUid, 'audio')}
                      className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      aria-label="Call back audio"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => startCall(otherUid, 'video')}
                      className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      aria-label="Call back video"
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
        className={`lg:col-span-8 flex flex-col min-h-0 ${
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
                : 'Real-time messages, voice notes, images, files, and direct WebRTC audio & video calls.'}
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            {(() => {
              const info = getConvDisplay(activeConv);
              return (
                <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      onClick={() => setSelectedConvId(null)}
                      className="lg:hidden p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800"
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
                      <p className="text-sm font-semibold truncate text-zinc-950 dark:text-white">{info.name}</p>
                      <p className="text-[11px] text-zinc-500 truncate">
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
                  <div className="flex items-center gap-1 shrink-0">
                    {info.peerUid && (
                      <>
                        <button
                          onClick={() => startCall(info.peerUid!, 'audio')}
                          title="Audio Call"
                          className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-purple-600 dark:text-purple-400"
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => startCall(info.peerUid!, 'video')}
                          title="Video Call"
                          className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-pink-500"
                        >
                          <Video className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => setMediaGalleryOpen((o) => !o)}
                      title="Shared Media Gallery"
                      className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500"
                    >
                      <ImageIcon className="w-4 h-4" />
                    </button>
                    <button
                      onClick={async () => {
                        const keys = Object.keys(CHAT_THEMES);
                        const next = keys[(keys.indexOf(activeConv.theme || 'purple') + 1) % keys.length];
                        try {
                          await updateDoc(doc(db, 'conversations', activeConv.id), {
                            theme: next,
                            updatedAt: serverTimestamp(),
                          });
                        } catch (err) {
                          showToast(formatFirestoreError(err).message, 'error');
                        }
                      }}
                      title="Switch chat theme"
                      className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500"
                    >
                      <Palette className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })()}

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
              /* Messages List */
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-zinc-50/50 dark:bg-[#0E111B]">
                {messages.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-14">No messages yet. Say hello!</p>
                ) : (
                  messages.map((m) => {
                    const mine = m.senderUid === myUid;
                    const sender = profilesMap[m.senderUid];
                    return (
                      <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'} group`}>
                        {!mine && activeConv.isGroup && (
                          <span className="text-[10px] text-zinc-500 ml-1 mb-0.5">{sender?.displayName}</span>
                        )}
                        <div className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm relative ${mine ? bubbleClass : 'bg-white dark:bg-[#191D2D] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100'}`}>
                          {m.replyToText && (
                            <p className="text-[11px] opacity-75 pb-1 mb-1 border-b border-current/20 truncate">
                              Replying: {m.replyToText}
                            </p>
                          )}

                          {m.isDeleted ? (
                            <p className="italic opacity-60 text-xs">Message deleted</p>
                          ) : (
                            <>
                              {m.kind === 'image' && m.mediaUrl && isSafeUrl(m.mediaUrl) && (
                                <img
                                  src={m.mediaUrl}
                                  alt={m.fileName || 'Image'}
                                  onClick={() => setLightboxUrl(m.mediaUrl!)}
                                  className="rounded-xl max-h-64 object-cover cursor-zoom-in mb-1.5"
                                />
                              )}
                              {m.kind === 'video' && m.mediaUrl && isSafeUrl(m.mediaUrl) && (
                                <video src={m.mediaUrl} controls playsInline className="rounded-xl max-h-64 mb-1.5" />
                              )}
                              {m.kind === 'voice' && m.mediaUrl && isSafeUrl(m.mediaUrl) && (
                                <audio src={m.mediaUrl} controls className="max-w-[230px] h-9 mb-1" />
                              )}
                              {m.kind === 'file' && m.mediaUrl && isSafeUrl(m.mediaUrl) && (
                                <a
                                  href={m.mediaUrl}
                                  download={m.fileName}
                                  className="inline-flex items-center gap-1.5 underline text-xs font-medium"
                                >
                                  <Download className="w-3.5 h-3.5" /> {m.fileName || 'Download file'}
                                </a>
                              )}
                              {m.text && m.kind !== 'file' && (
                                <p className="whitespace-pre-wrap break-words leading-snug">
                                  {translatedMap[m.id] || m.text}
                                </p>
                              )}
                            </>
                          )}

                          {m.reaction && (
                            <span className="absolute -bottom-2.5 right-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-full px-1.5 py-0.5 shadow-sm">
                              {m.reaction}
                            </span>
                          )}
                        </div>

                        {/* Metadata & Hover Actions */}
                        <div className="flex items-center gap-2 mt-1 px-1 text-[10px] text-zinc-400">
                          <span>{formatRelativeTime(m.createdAt)}</span>
                          {m.isEdited && <span>· Edited</span>}
                          {mine && (
                            <span className="inline-flex items-center gap-0.5">
                              {m._localState === 'sending' ? (
                                <Clock className="w-3 h-3" />
                              ) : m._localState === 'failed' ? (
                                <span className="text-red-500">Failed</span>
                              ) : m.status === 'read' ? (
                                <CheckCheck className="w-3.5 h-3.5 text-pink-500" />
                              ) : m.status === 'delivered' ? (
                                <CheckCheck className="w-3.5 h-3.5" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                            </span>
                          )}

                          {!m.isDeleted && !m._localState && (
                            <span className="hidden group-hover:inline-flex items-center gap-1 ml-1">
                              <button onClick={() => setReplyTo(m)} title="Reply" className="hover:text-zinc-900 dark:hover:text-white">
                                <Reply className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => {
                                  navigator.clipboard?.writeText(m.text || '').catch(() => {});
                                  showToast('Copied.', 'info');
                                }}
                                title="Copy"
                                className="hover:text-zinc-900 dark:hover:text-white"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                onClick={async () => {
                                  const next = QUICK_REACTIONS[(QUICK_REACTIONS.indexOf(m.reaction || '') + 1) % QUICK_REACTIONS.length];
                                  try {
                                    await updateDoc(doc(db, 'conversations', activeConv.id, 'messages', m.id), {
                                      reaction: next,
                                      updatedAt: serverTimestamp(),
                                    });
                                  } catch (err) {
                                    showToast(formatFirestoreError(err).message, 'error');
                                  }
                                }}
                                title="React"
                                className="hover:text-zinc-900 dark:hover:text-white"
                              >
                                <Smile className="w-3 h-3" />
                              </button>
                              {m.text && (
                                <button
                                  onClick={async () => {
                                    if (translatedMap[m.id]) {
                                      setTranslatedMap((prev) => {
                                        const copy = { ...prev };
                                        delete copy[m.id];
                                        return copy;
                                      });
                                      return;
                                    }
                                    try {
                                      const res = await callNexoraGimini({ mode: 'translate', prompt: m.text, language: 'English' });
                                      setTranslatedMap((prev) => ({ ...prev, [m.id]: res.text }));
                                    } catch {
                                      showToast('Translation failed.', 'error');
                                    }
                                  }}
                                  title="Translate"
                                  className="hover:text-purple-500"
                                >
                                  <Languages className="w-3 h-3" />
                                </button>
                              )}
                              {mine && (
                                <>
                                  <button
                                    onClick={() => {
                                      setEditingMsg(m);
                                      setMsgText(m.text);
                                    }}
                                    title="Edit"
                                    className="hover:text-zinc-900 dark:hover:text-white"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={async () => {
                                      try {
                                        await updateDoc(doc(db, 'conversations', activeConv.id, 'messages', m.id), {
                                          text: '',
                                          isDeleted: true,
                                          updatedAt: serverTimestamp(),
                                        });
                                      } catch (err) {
                                        showToast(formatFirestoreError(err).message, 'error');
                                      }
                                    }}
                                    title="Delete"
                                    className="hover:text-red-500"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>
            )}

            {/* Composer */}
            {!mediaGalleryOpen && (
              <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                {(replyTo || editingMsg) && (
                  <div className="flex items-center justify-between text-xs px-3 py-1.5 rounded-xl bg-purple-600/10 text-purple-700 dark:text-purple-300">
                    <span className="truncate">
                      {editingMsg ? 'Editing message' : `Replying to: ${replyTo?.text || 'media'}`}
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

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!msgText.trim()) return;
                    sendMessage({ kind: 'text', text: msgText.trim() });
                  }}
                  className="flex items-center gap-2"
                >
                  <label className="cursor-pointer min-h-[42px] min-w-[42px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500">
                    <Paperclip className="w-4 h-4" />
                    <input type="file" className="hidden" onChange={(e) => handleFileAttach(e.target.files)} />
                  </label>
                  <button
                    type="button"
                    onClick={toggleVoiceRecord}
                    aria-label={recording ? 'Stop voice recording' : 'Record voice message'}
                    className={`min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center transition-colors ${
                      recording ? 'bg-red-600 text-white' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500'
                    }`}
                  >
                    {recording ? <Square className="w-4 h-4 fill-white" /> : <Mic className="w-4 h-4" />}
                  </button>
                  <input
                    type="text"
                    value={msgText}
                    onChange={(e) => handleTypingChange(e.target.value)}
                    placeholder={recording ? 'Recording voice message...' : 'Message...'}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <button
                    type="submit"
                    aria-label="Send message"
                    className="min-h-[42px] min-w-[42px] rounded-xl nexora-gradient text-white flex items-center justify-center hover:opacity-95"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </div>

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
                          const cid = await openDirectConversation(p.uid);
                          setSelectedConvId(cid);
                          setNewChatOpen(false);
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
