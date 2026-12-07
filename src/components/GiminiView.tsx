import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUp,
  Check,
  Code2,
  Copy,
  Edit3,
  Eraser,
  ExternalLink,
  Globe,
  ImagePlus,
  Languages,
  Loader2,
  MessageSquare,
  PanelLeft,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
  Trash2,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useNexora } from '../context/NexoraContext';
import {
  type AiCitation,
  type AiImagePayload,
  type AiStage,
  type AiStatusResponse,
  type UserUsageSnapshot,
  ApiClientError,
  fetchAiStatus,
  streamNexoraAI,
} from '../lib/api';
import { FOUNDER_INFO } from '../types';
import { AiMarkdown, isSafeExternalUrl } from './ai/AiMarkdown';
import { AiStatusPanel } from './ai/AiStatusPanel';

type AiMode = 'chat' | 'caption' | 'hashtags' | 'write' | 'translate' | 'moderate' | 'alt_text' | 'subtitles';
type WebSearchMode = 'auto' | 'on' | 'off';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: number;
  imagePreviewUrl?: string; // ephemeral in-memory preview (omitted from Firestore 48KB payload)
  hasImage?: boolean;
  provider?: string;
  model?: string;
  taskKind?: string;
  ttftMs?: number;
  latencyMs?: number;
  citations?: AiCitation[];
  webSearchUsed?: boolean;
  webSearchVerified?: boolean;
  webSearchNote?: string;
  cached?: boolean;
  aborted?: boolean;
  error?: {
    message: string;
    code?: string;
    status?: number;
    retryable?: boolean;
  };
}

interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
  synced?: boolean;
}

const MAX_UPLOAD_MB = 6;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

async function prepareImageForGemini(file: File): Promise<{
  payload: AiImagePayload;
  previewUrl: string;
  name: string;
}> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Please choose a JPEG, PNG, WebP, or GIF image.');
  }
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024 * 2) {
    throw new Error(`Image is too large. Please select an image under ${MAX_UPLOAD_MB} MB.`);
  }

  const readAsDataUrl = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read the selected image.'));
      reader.readAsDataURL(blob);
    });

  // For GIF or already small files (<= 1.5MB), send directly without re-encoding
  if (file.type === 'image/gif' || file.size <= 1.5 * 1024 * 1024) {
    const dataUrl = await readAsDataUrl(file);
    const comma = dataUrl.indexOf(',');
    return {
      payload: { mimeType: file.type, data: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl },
      previewUrl: dataUrl,
      name: file.name,
    };
  }

  // Resize large photos cleanly to max 1600px JPEG for fast upload
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image.'));
      el.src = bitmapUrl;
    });
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing unavailable in this browser.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const comma = dataUrl.indexOf(',');
    return {
      payload: { mimeType: 'image/jpeg', data: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl },
      previewUrl: dataUrl,
      name: file.name,
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

const MODES: Array<{ id: AiMode; label: string; placeholder: string }> = [
  { id: 'chat', label: 'Chat', placeholder: 'Ask Google Gemini' },
  { id: 'translate', label: 'Translate', placeholder: 'Paste text to translate into the selected language…' },
  { id: 'write', label: 'Rewrite', placeholder: 'Paste text to polish for clarity and tone…' },
  { id: 'caption', label: 'Captions', placeholder: 'Describe your photo or reel for 3 caption options…' },
  { id: 'hashtags', label: 'Hashtags', placeholder: 'Describe your topic to generate relevant hashtags…' },
  { id: 'moderate', label: 'Safety Check', placeholder: 'Paste text to check for spam or policy risks…' },
  { id: 'alt_text', label: 'Alt Text', placeholder: 'Describe an image for screen-reader alt text…' },
  { id: 'subtitles', label: 'Subtitles', placeholder: 'Paste transcript to format into subtitle cues…' },
];

const LANGUAGES = [
  { id: 'auto', label: 'Auto-detect' },
  { id: 'Nepali', label: 'नेपाली (Nepali)' },
  { id: 'English', label: 'English' },
  { id: 'Hindi', label: 'हिन्दी (Hindi)' },
  { id: 'German', label: 'Deutsch (German)' },
  { id: 'French', label: 'Français (French)' },
  { id: 'Spanish', label: 'Español (Spanish)' },
  { id: 'Portuguese', label: 'Português' },
  { id: 'Italian', label: 'Italiano' },
  { id: 'Arabic', label: 'العربية (Arabic)' },
  { id: 'Chinese', label: '中文 (Chinese)' },
  { id: 'Japanese', label: '日本語 (Japanese)' },
  { id: 'Korean', label: '한국어 (Korean)' },
  { id: 'Bengali', label: 'বাংলা (Bengali)' },
  { id: 'Urdu', label: 'اردو (Urdu)' },
  { id: 'Russian', label: 'Русский (Russian)' },
];

const STAGE_LABELS: Record<AiStage, string> = {
  connecting: 'Connecting to Google Gemini…',
  thinking: 'Thinking…',
  switching_provider: 'Switching model…',
  generating: 'Generating…',
  completed: 'Completed',
};

const QUICK_PROMPTS = [
  {
    title: 'Multilingual (नेपाली)',
    prompt: 'नेपालको सबैभन्दा अग्लो हिमाल कुन हो र यसको उचाइ कति छ?',
    icon: Languages,
  },
  {
    title: 'Translate to German',
    prompt: 'Translate to German: Connect, create, share, and discover with NEXORA.',
    icon: Languages,
  },
  {
    title: 'Write Code',
    prompt: 'Write a clean TypeScript debounce function with generic types and a short example.',
    icon: Code2,
  },
  {
    title: 'Search Current Info',
    prompt: 'What are the latest headlines in European football today?',
    icon: Globe,
  },
];

// Official approved NEXORA Knowledge Base entry (instant answer without an external AI API call)
const OFFICIAL_FOUNDER_PATTERNS = [
  'who is the founder of nexora',
  'who founded nexora',
  'who is the creator of nexora',
  'who created nexora',
  'who built nexora',
  'who made nexora',
  'who owns nexora',
  'nexora founder',
  'nexora creator',
  'nexora को संस्थापक',
  'nexora कसले बनायो',
  'नेक्सोरा कसले बनायो',
];

const OFFICIAL_FOUNDER_TABLE = `| Field | Information |
| --- | --- |
| Name | ${FOUNDER_INFO.name} |
| From | ${FOUNDER_INFO.from} |
| Interesting | ${FOUNDER_INFO.interesting} |
| Position | ${FOUNDER_INFO.position} |
| Description | ${FOUNDER_INFO.description} |`;

function isOfficialFounderQuestion(prompt: string): boolean {
  const normalized = prompt
    .toLowerCase()
    .replace(/[?!.,'":;()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (normalized.length > 140) return false;
  return OFFICIAL_FOUNDER_PATTERNS.some((pat) => normalized.includes(pat));
}

function GeminiSparkIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="geminiSparkGrad" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="52%" stopColor="#9B72CB" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <path
        d="M14 2C14.7 9.2 18.8 13.3 26 14C18.8 14.7 14.7 18.8 14 26C13.3 18.8 9.2 14.7 2 14C9.2 13.3 13.3 9.2 14 2Z"
        fill="url(#geminiSparkGrad)"
      />
    </svg>
  );
}

const DRAFT_STORAGE_KEY = 'nexora_gemini_draft_v3';
const LOCAL_CHATS_PREFIX = 'nexora_ai_chats_v2_';
const MAX_PAYLOAD_BYTES = 44000;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function deriveChatTitle(prompt: string): string {
  const clean = prompt.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New chat';
  return clean.length > 52 ? `${clean.slice(0, 52)}…` : clean;
}

function serializeChatSafe(messages: ChatMessage[]): string {
  // Strip base64 imagePreviewUrl before saving to stay well under the 48KB Firestore doc cap
  let slice = messages.slice(-60).map(({ imagePreviewUrl: _omit, ...rest }) => rest);
  let json = JSON.stringify({ v: 2, messages: slice });
  while (json.length > MAX_PAYLOAD_BYTES && slice.length > 2) {
    slice = slice.slice(2);
    json = JSON.stringify({ v: 2, messages: slice });
  }
  if (json.length > MAX_PAYLOAD_BYTES) {
    slice = slice.slice(-2).map((m) => ({
      ...m,
      text: m.text.slice(0, 12000),
      citations: (m.citations || []).slice(0, 4),
    }));
    json = JSON.stringify({ v: 2, messages: slice });
  }
  return json;
}

export function GiminiView() {
  const { user, myProfile, isAdmin } = useNexora();
  const uid = user?.uid || 'guest';
  const canSyncFirestore = Boolean(user && user.emailVerified);
  const firstName = (myProfile?.displayName || user?.displayName || '').trim().split(/\s+/)[0] || '';

  // Conversations
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Composer & Controls
  const [mode, setMode] = useState<AiMode>('chat');
  const [language, setLanguage] = useState<string>('auto');
  const [webSearch, setWebSearch] = useState<WebSearchMode>('auto');
  const [input, setInput] = useState<string>(() => {
    try {
      return window.localStorage.getItem(DRAFT_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [attachedImage, setAttachedImage] = useState<{
    payload: AiImagePayload;
    previewUrl: string;
    name: string;
  } | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Streaming & live stage state
  const [isStreaming, setIsStreaming] = useState(false);
  const [liveStage, setLiveStage] = useState<AiStage | null>(null);
  const [liveStageDetail, setLiveStageDetail] = useState<string>('');
  const abortRef = useRef<AbortController | null>(null);

  // Editing an existing user message
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');

  // Copy feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Network connectivity
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Gemini API status panel
  const [statusData, setStatusData] = useState<AiStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [showStatusPanel, setShowStatusPanel] = useState(false);
  const [usage, setUsage] = useState<UserUsageSnapshot | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const syncedIdsRef = useRef<Set<string>>(new Set());

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeId) || null,
    [sessions, activeId]
  );

  // Persist unfinished input safely
  useEffect(() => {
    try {
      if (input) window.localStorage.setItem(DRAFT_STORAGE_KEY, input);
      else window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, [input]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  // Online / offline detection
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Load real Gemini API status snapshot (never fakes Connected)
  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const snap = await fetchAiStatus();
      setStatusData(snap);
      if (snap.userUsage) setUsage(snap.userUsage);
    } catch {
      // Keep UI responsive
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus, uid]);

  // Load local conversation cache immediately
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`${LOCAL_CHATS_PREFIX}${uid}`);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatSession[];
        if (Array.isArray(parsed)) {
          setSessions(parsed.sort((a, b) => b.updatedAt - a.updatedAt));
        }
      }
    } catch {
      // ignore corrupted cache
    }
  }, [uid]);

  // Mirror sessions to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(
        `${LOCAL_CHATS_PREFIX}${uid}`,
        JSON.stringify(sessions.slice(0, 30))
      );
    } catch {
      // ignore quota errors
    }
  }, [sessions, uid]);

  // Live Firestore persistence in owner-only userVault/{uid}/items (kind: 'ai_chat')
  useEffect(() => {
    if (!user?.uid) return;
    const colRef = collection(db, 'userVault', user.uid, 'items');
    const q = query(colRef, where('kind', '==', 'ai_chat'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const remote: ChatSession[] = [];
        const ids = new Set<string>();
        snap.forEach((docSnap) => {
          const data = docSnap.data() as {
            title?: string;
            payloadJson?: string;
            updatedAt?: { toMillis?: () => number };
          };
          ids.add(docSnap.id);
          let messages: ChatMessage[] = [];
          if (typeof data.payloadJson === 'string') {
            try {
              const parsed = JSON.parse(data.payloadJson) as { messages?: ChatMessage[] };
              if (Array.isArray(parsed.messages)) messages = parsed.messages;
            } catch {
              messages = [];
            }
          }
          remote.push({
            id: docSnap.id,
            title: typeof data.title === 'string' && data.title.trim() ? data.title : 'Chat',
            messages,
            updatedAt: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : Date.now(),
            synced: true,
          });
        });
        syncedIdsRef.current = ids;
        if (remote.length > 0) {
          setSessions((prev) => {
            const byId = new Map<string, ChatSession>();
            for (const r of remote) byId.set(r.id, r);
            for (const p of prev) {
              if (!byId.has(p.id) && p.messages.length > 0 && !p.synced) {
                byId.set(p.id, p);
              }
            }
            return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
          });
        }
      },
      () => {
        // Keep local cache if Firestore rules restrict unverified user
      }
    );
    return () => unsub();
  }, [user?.uid]);

  const persistSessionToFirestore = useCallback(
    async (session: ChatSession) => {
      if (!canSyncFirestore || !user?.uid) return;
      const safeTitle = (session.title || 'New chat').trim().slice(0, 155) || 'New chat';
      const payloadJson = serializeChatSafe(session.messages);
      const ref = doc(db, 'userVault', user.uid, 'items', session.id);
      try {
        if (syncedIdsRef.current.has(session.id)) {
          await updateDoc(ref, {
            title: safeTitle,
            payloadJson,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            uid: user.uid,
            kind: 'ai_chat',
            title: safeTitle,
            payloadJson,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          syncedIdsRef.current.add(session.id);
        }
      } catch {
        // Local cache preserves the conversation
      }
    },
    [canSyncFirestore, user?.uid]
  );

  // Auto-scroll to latest token
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [
    activeSession?.messages.length,
    activeSession?.messages[activeSession.messages.length - 1]?.text,
    isStreaming,
  ]);

  // Cancel active stream on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleStop = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setLiveStage(null);
    setLiveStageDetail('');
  };

  const handleNewChat = () => {
    if (isStreaming) handleStop();
    setActiveId(null);
    setEditingMsgId(null);
    setAttachedImage(null);
    setImageError(null);
    setSidebarOpen(false);
    textareaRef.current?.focus();
  };

  const handleClearChat = async () => {
    if (!activeSession) return;
    if (isStreaming) handleStop();
    const clearedId = activeSession.id;
    setSessions((prev) => prev.filter((s) => s.id !== clearedId));
    setActiveId(null);
    setEditingMsgId(null);
    setAttachedImage(null);
    setImageError(null);
    if (canSyncFirestore && user?.uid && syncedIdsRef.current.has(clearedId)) {
      try {
        await deleteDoc(doc(db, 'userVault', user.uid, 'items', clearedId));
        syncedIdsRef.current.delete(clearedId);
      } catch {
        // ignore delete errors
      }
    }
    textareaRef.current?.focus();
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError(null);
    try {
      const prepared = await prepareImageForGemini(file);
      setAttachedImage(prepared);
      textareaRef.current?.focus();
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to attach image.');
    }
  };

  const handleRenameCommit = async (sessionId: string) => {
    const clean = renameDraft.trim().slice(0, 155);
    setRenamingId(null);
    if (!clean) return;
    let updatedSession: ChatSession | null = null;
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId) return s;
        updatedSession = { ...s, title: clean, updatedAt: Date.now() };
        return updatedSession;
      })
    );
    if (updatedSession) {
      await persistSessionToFirestore(updatedSession);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (isStreaming && activeId === sessionId) handleStop();
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    if (activeId === sessionId) setActiveId(null);
    if (canSyncFirestore && user?.uid && syncedIdsRef.current.has(sessionId)) {
      try {
        await deleteDoc(doc(db, 'userVault', user.uid, 'items', sessionId));
        syncedIdsRef.current.delete(sessionId);
      } catch {
        // ignore delete errors
      }
    }
  };

  const executePrompt = useCallback(
    async (
      promptText: string,
      opts?: {
        sessionId?: string | null;
        baseMessages?: ChatMessage[];
        keepExistingUserMsg?: boolean;
        existingTitle?: string;
        image?: { payload: AiImagePayload; previewUrl: string; name: string } | null;
      }
    ) => {
      const cleanPrompt = promptText.trim();
      const imageArg = opts?.image ?? null;
      if (!cleanPrompt && !imageArg) return;

      if (isStreaming) {
        abortRef.current?.abort();
      }

      const displayPrompt = cleanPrompt || 'Describe this image clearly.';
      const targetSessionId = opts?.sessionId || activeId || makeId('chat');
      const existing = sessions.find((s) => s.id === targetSessionId);
      const priorMessages = opts?.baseMessages ?? existing?.messages ?? [];
      const sessionTitle =
        opts?.existingTitle || existing?.title || deriveChatTitle(displayPrompt);

      const userMsg: ChatMessage = {
        id: makeId('u'),
        role: 'user',
        text: displayPrompt,
        createdAt: Date.now(),
        hasImage: Boolean(imageArg),
        imagePreviewUrl: imageArg?.previewUrl,
      };

      // Instant approved NEXORA Founder Knowledge Base response — zero external AI API call required!
      if (mode === 'chat' && !imageArg && isOfficialFounderQuestion(cleanPrompt)) {
        const instantMsg: ChatMessage = {
          id: makeId('a'),
          role: 'model',
          text: OFFICIAL_FOUNDER_TABLE,
          createdAt: Date.now() + 1,
          provider: 'nexora_kb',
          model: 'official-knowledge-base',
          taskKind: 'founder_kb',
          ttftMs: 0,
          latencyMs: 0,
        };
        const finalMessages = opts?.keepExistingUserMsg
          ? [...priorMessages, instantMsg]
          : [...priorMessages, userMsg, instantMsg];

        setActiveId(targetSessionId);
        setSessions((prev) => {
          const updated: ChatSession = {
            id: targetSessionId,
            title: sessionTitle,
            messages: finalMessages,
            updatedAt: Date.now(),
            synced: existing?.synced,
          };
          return [updated, ...prev.filter((s) => s.id !== targetSessionId)];
        });
        void persistSessionToFirestore({
          id: targetSessionId,
          title: sessionTitle,
          messages: finalMessages,
          updatedAt: Date.now(),
        });
        return;
      }

      if (!isOnline) return;

      const assistantId = makeId('a');
      const placeholderAssistant: ChatMessage = {
        id: assistantId,
        role: 'model',
        text: '',
        createdAt: Date.now() + 1,
      };

      const nextMessages = opts?.keepExistingUserMsg
        ? [...priorMessages, placeholderAssistant]
        : [...priorMessages, userMsg, placeholderAssistant];

      const historyForApi = (opts?.keepExistingUserMsg ? priorMessages.slice(0, -1) : priorMessages)
        .filter((m) => !m.error && m.text.trim().length > 0)
        .slice(-14)
        .map((m) => ({ role: m.role, text: m.text }));

      setActiveId(targetSessionId);
      setSessions((prev) => {
        const updated: ChatSession = {
          id: targetSessionId,
          title: sessionTitle,
          messages: nextMessages,
          updatedAt: Date.now(),
          synced: existing?.synced,
        };
        return [updated, ...prev.filter((s) => s.id !== targetSessionId)];
      });

      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      setLiveStage('connecting');
      setLiveStageDetail('Connecting to Google Gemini…');

      const updateAssistant = (patch: Partial<ChatMessage>) => {
        setSessions((prev) =>
          prev.map((s) => {
            if (s.id !== targetSessionId) return s;
            return {
              ...s,
              updatedAt: Date.now(),
              messages: s.messages.map((m) => (m.id === assistantId ? { ...m, ...patch } : m)),
            };
          })
        );
      };

      let finalAssistantPatch: Partial<ChatMessage> = {};

      try {
        const res = await streamNexoraAI({
          mode,
          prompt: displayPrompt,
          language,
          provider: 'gemini',
          webSearch: imageArg ? 'off' : webSearch,
          image: imageArg?.payload,
          history: historyForApi,
          signal: controller.signal,
          onStatus: (stage, detail) => {
            setLiveStage(stage);
            setLiveStageDetail(detail || STAGE_LABELS[stage]);
          },
          onMeta: (meta) => {
            updateAssistant({
              provider: meta.provider,
              model: meta.model,
              taskKind: meta.taskKind,
              webSearchUsed: meta.webSearchUsed,
              cached: meta.cached,
            });
          },
          onCitations: (citations, verified, note) => {
            updateAssistant({
              citations,
              webSearchVerified: verified,
              webSearchNote: note,
            });
          },
          onToken: (_delta, fullText) => {
            setLiveStage('generating');
            updateAssistant({ text: fullText });
          },
        });

        finalAssistantPatch = {
          text: res.text || (res.aborted ? 'Generation stopped.' : ''),
          provider: res.provider,
          model: res.model,
          taskKind: res.taskKind,
          ttftMs: res.ttftMs,
          latencyMs: res.latencyMs,
          citations: res.citations,
          webSearchUsed: res.webSearchUsed,
          webSearchVerified: res.webSearchVerified,
          webSearchNote: res.webSearchNote,
          cached: res.cached,
          aborted: res.aborted,
        };
        updateAssistant(finalAssistantPatch);
        if (res.userUsage) setUsage(res.userUsage);
        setLiveStage('completed');
      } catch (err) {
        const apiErr = err instanceof ApiClientError ? err : null;
        const message =
          apiErr?.message ||
          (err instanceof Error
            ? err.message
            : 'Google Gemini is currently unavailable. Please retry shortly.');
        finalAssistantPatch = {
          text: '',
          error: {
            message,
            code: apiErr?.code,
            status: apiErr?.status,
            retryable: apiErr?.retryable ?? true,
          },
        };
        updateAssistant(finalAssistantPatch);
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
        window.setTimeout(() => {
          setLiveStage((curr) => (curr === 'completed' ? null : curr));
          setLiveStageDetail('');
        }, 1200);

        const finalMessages = nextMessages.map((m) =>
          m.id === assistantId ? { ...m, ...finalAssistantPatch } : m
        );
        void persistSessionToFirestore({
          id: targetSessionId,
          title: sessionTitle,
          messages: finalMessages,
          updatedAt: Date.now(),
        });
      }
    },
    [activeId, isOnline, isStreaming, language, mode, persistSessionToFirestore, sessions, webSearch]
  );

  const handleSend = () => {
    const text = input.trim();
    const imgToSend = attachedImage;
    if ((!text && !imgToSend) || isStreaming) return;
    if (!isOnline && !(mode === 'chat' && !imgToSend && isOfficialFounderQuestion(text))) return;
    setInput('');
    setAttachedImage(null);
    setImageError(null);
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    void executePrompt(text, { image: imgToSend });
  };

  const handleRegenerate = (assistantMsgIndex: number) => {
    if (!activeSession || isStreaming) return;
    const userMsg = activeSession.messages[assistantMsgIndex - 1];
    if (!userMsg || userMsg.role !== 'user') return;
    const base = activeSession.messages.slice(0, assistantMsgIndex);
    void executePrompt(userMsg.text, {
      sessionId: activeSession.id,
      baseMessages: base,
      keepExistingUserMsg: true,
      existingTitle: activeSession.title,
    });
  };

  const handleEditUserMessageCommit = (userMsgIndex: number) => {
    if (!activeSession || isStreaming) return;
    const trimmed = editingDraft.trim();
    if (!trimmed) return;
    setEditingMsgId(null);
    const base = activeSession.messages.slice(0, userMsgIndex);
    void executePrompt(trimmed, {
      sessionId: activeSession.id,
      baseMessages: base,
      keepExistingUserMsg: false,
      existingTitle: userMsgIndex === 0 ? deriveChatTitle(trimmed) : activeSession.title,
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [sessions, searchQuery]);

  const activeModeObj = MODES.find((m) => m.id === mode) || MODES[0];

  const geminiStatus = useMemo(
    () => statusData?.providers.find((p) => p.id === 'gemini') || null,
    [statusData]
  );

  const geminiDotColor = useMemo(() => {
    if (!geminiStatus) return 'bg-slate-400';
    if (!geminiStatus.configured) return 'bg-amber-400';
    if (geminiStatus.status === 'connected' || (geminiStatus.verified && !geminiStatus.coolingDown)) {
      return 'bg-emerald-500';
    }
    if (geminiStatus.status === 'unavailable' || geminiStatus.coolingDown) return 'bg-red-500';
    return 'bg-slate-400';
  }, [geminiStatus]);

  return (
    <div className="relative flex h-[calc(100vh-8.5rem)] min-h-[540px] max-h-[880px] w-full rounded-3xl overflow-hidden border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#131314] shadow-sm">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/45 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Gemini-style Conversations Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } fixed lg:static inset-y-0 left-0 z-40 w-68 shrink-0 flex flex-col border-r border-zinc-200/80 dark:border-zinc-800/90 bg-[#F0F4F9] dark:bg-[#1E1F20] transition-transform duration-200`}
      >
        <div className="p-3 flex items-center gap-2">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex-1 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full text-xs font-medium bg-[#DDE3EA] hover:bg-[#D0D7E0] dark:bg-[#282A2C] dark:hover:bg-[#333537] text-zinc-900 dark:text-zinc-100 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New chat
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-2 rounded-full hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Chat History */}
        <div className="px-3 pb-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats…"
              className="w-full pl-8 pr-7 py-1.5 rounded-full text-xs bg-white/80 dark:bg-[#131314] border border-zinc-200/80 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500/35"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="px-4 pt-1 pb-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
          Recent
        </div>

        {/* History List */}
        <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
          {filteredSessions.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-zinc-400">
              {searchQuery ? 'No matching chats.' : 'Your recent chats appear here.'}
            </div>
          ) : (
            filteredSessions.map((s) => {
              const isActive = s.id === activeId;
              const isRenaming = renamingId === s.id;
              return (
                <div
                  key={s.id}
                  className={`group flex items-center gap-2 px-3 py-2 rounded-full text-xs transition-colors ${
                    isActive
                      ? 'bg-[#D3E3FD] dark:bg-[#004A77]/70 text-[#041E49] dark:text-[#C2E7FF] font-medium'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  {isRenaming ? (
                    <input
                      type="text"
                      value={renameDraft}
                      autoFocus
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={() => void handleRenameCommit(s.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleRenameCommit(s.id);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      className="flex-1 min-w-0 px-2 py-0.5 rounded-full bg-white dark:bg-[#131314] border border-blue-400 text-xs text-zinc-900 dark:text-white focus:outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(s.id);
                        setSidebarOpen(false);
                      }}
                      className="flex-1 min-w-0 text-left truncate cursor-pointer"
                      title={s.title}
                    >
                      {s.title}
                    </button>
                  )}

                  {!isRenaming && (
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(s.id);
                          setRenameDraft(s.title);
                        }}
                        className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                        title="Rename chat"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSession(s.id)}
                        className="p-1 rounded-full hover:bg-red-500/15 text-red-500 cursor-pointer"
                        title="Delete chat"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-zinc-200/80 dark:border-zinc-800 space-y-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center justify-between px-1">
            <span>Engine</span>
            <span className="font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1">
              <GeminiSparkIcon className="w-3 h-3" /> Google Gemini
            </span>
          </div>
          <div className="flex items-center justify-between px-1">
            <span>History</span>
            <span className="font-medium text-zinc-700 dark:text-zinc-200">
              {canSyncFirestore ? 'Cloud + Local' : 'Local browser'}
            </span>
          </div>
          {usage && (
            <div className="flex items-center justify-between px-1">
              <span>Daily quota</span>
              <span className="font-mono text-zinc-700 dark:text-zinc-200">
                {usage.dailyUsed}/{usage.dailyLimit}
              </span>
            </div>
          )}
        </div>
      </aside>

      {/* Main Gemini Chat Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Gemini Top Bar */}
        <header className="px-3.5 sm:px-5 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              aria-label="Open chat history"
            >
              <PanelLeft className="w-4.5 h-4.5" />
            </button>
            <GeminiSparkIcon className="w-6 h-6 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-[15px] sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight truncate">
                  Google Gemini
                </h1>
                <span className="hidden sm:inline text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#F0F4F9] dark:bg-[#282A2C] text-zinc-600 dark:text-zinc-300">
                  Official API
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                Integrated assistant inside NEXORA
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeSession && activeSession.messages.length > 0 && (
              <button
                type="button"
                onClick={() => void handleClearChat()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium bg-[#F0F4F9] dark:bg-[#282A2C] hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-300 text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
                title="Clear current chat"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear chat</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowStatusPanel(true);
                void refreshStatus();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium bg-[#F0F4F9] dark:bg-[#282A2C] hover:bg-[#E2E7EE] dark:hover:bg-[#333537] text-zinc-800 dark:text-zinc-100 transition-colors cursor-pointer"
              title="View live Google Gemini API status and official NEXORA knowledge base"
            >
              <span className={`w-2 h-2 rounded-full ${geminiDotColor}`} />
              <Activity className="w-3.5 h-3.5 text-[#1A73E8] dark:text-[#8AB4F8]" />
              <span className="hidden sm:inline">API Status</span>
            </button>
          </div>
        </header>

        {/* Compact Controls Row: Mode, Language, Web Grounding */}
        <div className="px-3.5 sm:px-5 py-2 border-b border-zinc-100 dark:border-zinc-800/70 bg-zinc-50/50 dark:bg-[#131314] flex flex-wrap items-center gap-2 text-xs">
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as AiMode)}
            aria-label="Assistant mode"
            className="px-2.5 py-1 rounded-full bg-white dark:bg-[#1E1F20] border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            {MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Response language"
            className="px-2.5 py-1 rounded-full bg-white dark:bg-[#1E1F20] border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#1E1F20] overflow-hidden">
            {(['auto', 'on', 'off'] as WebSearchMode[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setWebSearch(opt)}
                className={`px-2.5 py-1 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  webSearch === opt
                    ? 'bg-[#1A73E8] text-white'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
                title={`Google Search grounding: ${opt}`}
              >
                {opt === 'on' && <Globe className="w-3 h-3" />}
                {opt === 'auto' ? 'Search: Auto' : opt === 'on' ? 'Search On' : 'Off'}
              </button>
            ))}
          </div>

          {usage && (
            <span className="ml-auto hidden sm:inline text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
              {usage.dailyUsed}/{usage.dailyLimit} today
            </span>
          )}
        </div>

        {/* Offline Banner */}
        {!isOnline && (
          <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              You are offline. Official NEXORA founder info is still available instantly; live Google Gemini replies require an internet connection.
            </span>
          </div>
        )}

        {/* Messages / Clean Gemini Welcome Screen */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          {!activeSession || activeSession.messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-8 sm:py-12 space-y-7">
              <div className="space-y-1.5">
                <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight bg-gradient-to-r from-[#4285F4] via-[#9B72CB] to-[#D96570] bg-clip-text text-transparent">
                  {firstName ? `Hello, ${firstName}` : 'Hello'}
                </h2>
                <p className="text-xl sm:text-2xl font-medium text-zinc-400 dark:text-zinc-500">
                  How can I help you today?
                </p>
              </div>

              {/* #1 Official First-Visit Suggested Question (instant KB, zero external API call) */}
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => void executePrompt(FOUNDER_INFO.question)}
                className="w-full text-left p-4 rounded-2xl bg-[#F0F4F9] dark:bg-[#1E1F20] hover:bg-[#E4ECF7] dark:hover:bg-[#282A2C] border border-[#D3E3FD] dark:border-[#3C4043] transition-colors cursor-pointer disabled:opacity-50"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#1A73E8] dark:text-[#8AB4F8]">
                      <Zap className="w-3 h-3" /> Suggested · Instant Official Info
                    </span>
                    <div className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {FOUNDER_INFO.question}
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-white dark:bg-[#131314] border border-zinc-200 dark:border-zinc-700 flex items-center justify-center shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]">
                    <ArrowUp className="w-4 h-4 rotate-45" />
                  </div>
                </div>
              </button>

              {/* Gemini-style Starter Prompt Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {QUICK_PROMPTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      disabled={!isOnline || isStreaming}
                      onClick={() => void executePrompt(item.prompt)}
                      className="text-left p-4 rounded-2xl bg-[#F0F4F9] dark:bg-[#1E1F20] hover:bg-[#E6ECF3] dark:hover:bg-[#282A2C] transition-colors flex flex-col justify-between gap-3 min-h-[96px] cursor-pointer disabled:opacity-50"
                    >
                      <p className="text-[13px] text-zinc-800 dark:text-zinc-200 leading-snug line-clamp-2">
                        {item.prompt}
                      </p>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          {item.title}
                        </span>
                        <span className="w-7 h-7 rounded-full bg-white dark:bg-[#131314] flex items-center justify-center text-zinc-700 dark:text-zinc-300">
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <p className="text-center text-[11px] text-zinc-400 dark:text-zinc-500">
                Powered by the official Google Gemini API (server-side key). API responses may be affected by upstream quota or availability.
              </p>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {activeSession.messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLast = idx === activeSession.messages.length - 1;
                const isEditing = editingMsgId === msg.id;

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[75%] group">
                        {isEditing ? (
                          <div className="rounded-2xl border border-[#1A73E8] bg-white dark:bg-[#1E1F20] p-3 space-y-2 shadow-sm min-w-[260px]">
                            <textarea
                              value={editingDraft}
                              onChange={(e) => setEditingDraft(e.target.value)}
                              rows={3}
                              className="w-full text-sm bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none resize-none"
                              autoFocus
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="px-3 py-1 rounded-full text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEditUserMessageCommit(idx)}
                                className="px-3.5 py-1 rounded-full text-xs font-medium bg-[#1A73E8] text-white hover:bg-[#1557B0] cursor-pointer"
                              >
                                Update
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="px-4 py-2.5 rounded-3xl rounded-tr-md bg-[#E8F0FE] dark:bg-[#282A2C] text-zinc-900 dark:text-zinc-100 text-sm leading-relaxed whitespace-pre-wrap break-words space-y-2">
                              {msg.imagePreviewUrl ? (
                                <img
                                  src={msg.imagePreviewUrl}
                                  alt="Uploaded question"
                                  className="max-h-52 w-auto rounded-2xl object-contain border border-black/10 dark:border-white/10"
                                />
                              ) : msg.hasImage ? (
                                <div className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-white/70 dark:bg-black/25 text-zinc-600 dark:text-zinc-300">
                                  <ImagePlus className="w-3 h-3" /> Image attached
                                </div>
                              ) : null}
                              <div>{msg.text}</div>
                            </div>
                            {!isStreaming && (
                              <div className="flex items-center justify-end gap-1 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMsgId(msg.id);
                                    setEditingDraft(msg.text);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" /> Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCopy(msg.id, msg.text)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                >
                                  {copiedId === msg.id ? (
                                    <Check className="w-3 h-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  {copiedId === msg.id ? 'Copied' : 'Copy'}
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                }

                // Assistant (Google Gemini / Official Knowledge Base) message
                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-[#F0F4F9] dark:bg-[#1E1F20]">
                      <GeminiSparkIcon
                        className={`w-4.5 h-4.5 ${isLast && isStreaming ? 'animate-spin' : ''}`}
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      {msg.error ? (
                        <div className="p-4 rounded-2xl border border-red-200 dark:border-red-900/70 bg-red-50/75 dark:bg-red-950/30 space-y-2.5">
                          <div className="flex items-start gap-2.5 text-red-800 dark:text-red-200">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <div className="space-y-1 text-xs sm:text-sm">
                              <div className="font-semibold">
                                Google Gemini unavailable
                                {msg.error.status ? ` (HTTP ${msg.error.status})` : ''}
                                {msg.error.code ? ` · ${msg.error.code}` : ''}
                              </div>
                              <p className="text-xs leading-relaxed opacity-90">{msg.error.message}</p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={!isOnline || isStreaming}
                              onClick={() => handleRegenerate(idx)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" /> Retry
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowStatusPanel(true);
                                void refreshStatus();
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium text-red-700 dark:text-red-200 hover:bg-red-100/70 dark:hover:bg-red-900/30 cursor-pointer"
                            >
                              Check API Status
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="pt-0.5">
                          {isLast && isStreaming && !msg.text ? (
                            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 py-1.5">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4285F4]" />
                              <span>{liveStageDetail || (liveStage ? STAGE_LABELS[liveStage] : 'Thinking…')}</span>
                            </div>
                          ) : (
                            <AiMarkdown content={msg.text} />
                          )}

                          {msg.aborted && (
                            <div className="mt-2 text-[11px] text-amber-600 dark:text-amber-400">
                              Response stopped.
                            </div>
                          )}

                          {/* Verified Google Search Citations */}
                          {msg.citations && msg.citations.length > 0 && (
                            <div className="mt-3 pt-2.5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
                              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                                <Globe className="w-3 h-3 text-[#4285F4]" />
                                Sources ({msg.citations.length})
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {msg.citations
                                  .filter((c) => isSafeExternalUrl(c.url))
                                  .map((c, ci) => (
                                    <a
                                      key={`${msg.id}-src-${ci}`}
                                      href={c.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] bg-[#F0F4F9] dark:bg-[#1E1F20] hover:bg-[#E2E9F3] dark:hover:bg-[#282A2C] text-zinc-700 dark:text-zinc-200 max-w-[260px]"
                                    >
                                      <span className="truncate">{c.title || c.domain}</span>
                                      <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-60" />
                                    </a>
                                  ))}
                              </div>
                            </div>
                          )}

                          {msg.webSearchNote && (
                            <div className="mt-2 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-1.5 rounded-xl">
                              {msg.webSearchNote}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Metadata & Actions */}
                      {!msg.error && msg.text && !(isLast && isStreaming) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-zinc-600 dark:text-zinc-300">
                              {msg.provider === 'nexora_kb'
                                ? 'Official NEXORA Knowledge Base'
                                : 'Google Gemini'}
                            </span>
                            {msg.provider === 'nexora_kb' ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium">
                                Instant · No API call
                              </span>
                            ) : (
                              <>
                                {msg.model && (
                                  <span className="font-mono text-[10px] opacity-75">
                                    {msg.model}
                                  </span>
                                )}
                                {msg.cached && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px]">
                                    Cached
                                  </span>
                                )}
                                {typeof msg.ttftMs === 'number' && msg.ttftMs > 0 && (
                                  <span className="font-mono text-[10px] opacity-75">
                                    {msg.ttftMs}ms
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.id, msg.text)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              {copiedId === msg.id ? 'Copied' : 'Copy'}
                            </button>
                            <button
                              type="button"
                              disabled={isStreaming}
                              onClick={() => handleRegenerate(idx)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-800 dark:hover:text-zinc-100 disabled:opacity-40 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" /> Regenerate
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Clean Gemini Pill Composer with Image Question Support */}
        <div className="px-3.5 sm:px-6 pb-3.5 pt-2 bg-white dark:bg-[#131314]">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => void handleImagePick(e)}
            className="hidden"
          />
          <div className="max-w-3xl mx-auto space-y-2">
            {imageError && (
              <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs">
                <span>{imageError}</span>
                <button type="button" onClick={() => setImageError(null)} className="cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {attachedImage && (
              <div className="inline-flex items-center gap-2 p-1.5 pr-2.5 rounded-2xl bg-[#F0F4F9] dark:bg-[#1E1F20] border border-zinc-200 dark:border-zinc-700">
                <img
                  src={attachedImage.previewUrl}
                  alt="Attachment preview"
                  className="w-11 h-11 rounded-xl object-cover"
                />
                <div className="text-xs max-w-[180px] truncate text-zinc-700 dark:text-zinc-200">
                  {attachedImage.name}
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  className="p-1 rounded-full hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-500 cursor-pointer"
                  aria-label="Remove attached image"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-end gap-2 rounded-3xl bg-[#F0F4F9] dark:bg-[#1E1F20] border border-transparent focus-within:border-zinc-300 dark:focus-within:border-zinc-600 px-3 py-2 transition-colors">
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => fileInputRef.current?.click()}
                className="w-9 h-9 rounded-full hover:bg-zinc-200/80 dark:hover:bg-zinc-700/80 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
                title="Ask a question about an image (JPEG, PNG, WebP, GIF)"
                aria-label="Upload image"
              >
                <ImagePlus className="w-4.5 h-4.5" />
              </button>
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                rows={1}
                maxLength={6000}
                placeholder={
                  attachedImage
                    ? 'Ask Google Gemini about this image…'
                    : isOnline
                      ? activeModeObj.placeholder
                      : 'Offline — ask "Who is the founder of NEXORA?" or reconnect…'
                }
                className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none resize-none max-h-40 py-1.5 leading-relaxed"
              />
              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="w-9 h-9 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center shrink-0 hover:opacity-90 cursor-pointer"
                  title="Stop generating"
                  aria-label="Stop generating"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!input.trim() && !attachedImage}
                  onClick={handleSend}
                  className="w-9 h-9 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white flex items-center justify-center shrink-0 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  title="Send message"
                  aria-label="Send message"
                >
                  <ArrowUp className="w-4.5 h-4.5" />
                </button>
              )}
            </div>
            <p className="text-center text-[10px] text-zinc-400 dark:text-zinc-500">
              Google Gemini inside NEXORA · Respects official API rate &amp; quota limits · Double-check important answers.
            </p>
          </div>
        </div>
      </div>

      {/* Real Google Gemini API Status & Official Knowledge Base Panel */}
      {showStatusPanel && (
        <AiStatusPanel
          status={statusData}
          loading={statusLoading}
          isAdmin={isAdmin}
          onRefresh={refreshStatus}
          onStatusUpdate={(next) => {
            setStatusData(next);
            if (next.userUsage) setUsage(next.userUsage);
          }}
          onClose={() => setShowStatusPanel(false)}
        />
      )}
    </div>
  );
}
