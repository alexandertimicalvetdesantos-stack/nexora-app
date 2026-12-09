import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Languages,
  Loader2,
  Copy,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  PhoneCall,
  Video,
  MessageCircle,
  GraduationCap,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  MapPin,
  Wand2,
  Radar,
  ExternalLink,
  Search,
  Calendar,
  Upload,
} from 'lucide-react';
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, isSafeUrl, OperationType } from '../../lib/firebase';
import { callNexoraGimini, fetchSportsNews, transcribeAudioWithGemini, type SportsNewsArticle } from '../../lib/api';
import { useNexora } from '../../context/NexoraContext';
import { Avatar } from '../Avatar';
import type { ConversationDoc, MessageDoc, PostDoc } from '../../types';

function getMs(ts: unknown): number {
  return (ts as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
}

/* ===================== UNIVERSAL LANGUAGE BRIDGE ===================== */
export function UniversalLanguageBridgeScreen() {
  const { showToast } = useNexora();
  const [targetLang, setTargetLang] = useState('Nepali');
  const [sourceText, setSourceText] = useState('');
  const [translated, setTranslated] = useState('');
  const [busy, setBusy] = useState(false);

  const handleTranslate = async () => {
    if (!sourceText.trim() || busy) return;
    setBusy(true);
    try {
      const res = await callNexoraGimini({ mode: 'translate', prompt: sourceText.trim(), language: targetLang });
      setTranslated(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Translation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg">Universal Language Bridge</h2>
            <p className="text-xs text-zinc-500">Live Gemini translation across global &amp; regional languages.</p>
          </div>
          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            {['Nepali', 'English', 'Hindi', 'Spanish', 'French', 'Japanese', 'Korean', 'Arabic', 'German', 'Portuguese', 'Chinese'].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </div>
        <textarea
          rows={4}
          value={sourceText}
          onChange={(e) => setSourceText(e.target.value)}
          placeholder="Type or paste any message to translate..."
          className="w-full px-4 py-3 rounded-2xl bg-zinc-100 dark:bg-zinc-900 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        <button
          type="button"
          onClick={handleTranslate}
          disabled={busy || !sourceText.trim()}
          className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center gap-2 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Languages className="w-4 h-4" />}
          Translate to {targetLang}
        </button>

        {translated && (
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span className="font-semibold">{targetLang} translation</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(translated);
                  showToast('Copied translation!', 'success');
                }}
                className="text-purple-600 dark:text-purple-400 font-semibold flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
            </div>
            <p className="text-sm whitespace-pre-wrap text-zinc-900 dark:text-white leading-relaxed">{translated}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ===================== AI MESSAGE TWIN (STRICT EXPLICIT AUTHORIZATION) ===================== */
export function AIMessageTwinScreen({ onOpenConversation }: { onOpenConversation: (cid: string) => void }) {
  const { user, myProfile, profilesMap, getFriendUids, openDirectConversation, showToast } = useNexora();
  const myUid = user?.uid || '';
  const friends = getFriendUids(myUid).map((id) => profilesMap[id]).filter(Boolean);
  const [friendUid, setFriendUid] = useState(friends[0]?.uid || '');
  const [incomingMsg, setIncomingMsg] = useState('');
  const [tone, setTone] = useState<'warm' | 'short' | 'playful' | 'polite'>('warm');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);

  const generateDraft = async () => {
    if (!incomingMsg.trim() || busy) return;
    setBusy(true);
    try {
      const res = await callNexoraGimini({
        mode: 'write',
        prompt: `Draft a single natural, ${tone} reply that ${myProfile?.displayName || 'the user'} can review and edit before sending to a friend who wrote: "${incomingMsg.trim()}". Return only the suggested reply text.`,
      });
      setDraft(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to draft reply.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const approveAndSend = async () => {
    const target = friendUid || friends[0]?.uid;
    if (!myUid || !target || !draft.trim() || sending) return;
    setSending(true);
    try {
      const cid = await openDirectConversation(target);
      await addDoc(collection(db, 'conversations', cid, 'messages'), {
        senderUid: myUid,
        kind: 'text',
        text: draft.trim().slice(0, 2000),
        status: 'sent',
        isEdited: false,
        isDeleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'conversations', cid), {
        lastMessageText: draft.trim().slice(0, 300),
        lastMessageSenderUid: myUid,
        updatedAt: serverTimestamp(),
      });
      showToast('Authorized message sent!', 'success');
      onOpenConversation(cid);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'messages');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-2xl bg-purple-500/10 border border-purple-500/30 p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
        <p className="text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed">
          <span className="font-bold">Consent Guard:</span> AI Message Twin never impersonates you or sends any message automatically. Every draft requires your explicit review and click to send.
        </p>
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg">Draft a Reply with AI Twin</h2>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
            {(['warm', 'short', 'playful', 'polite'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTone(t)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize ${
                  tone === t ? 'bg-white dark:bg-zinc-800 shadow-xs' : 'text-zinc-500'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <textarea
          rows={3}
          value={incomingMsg}
          onChange={(e) => setIncomingMsg(e.target.value)}
          placeholder="Paste the message your friend sent you..."
          className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        <button
          type="button"
          onClick={generateDraft}
          disabled={busy || !incomingMsg.trim()}
          className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center gap-2 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          Generate Draft Suggestion
        </button>

        {draft && (
          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
            <label className="block text-xs font-semibold text-zinc-500">Review &amp; edit before authorizing send:</label>
            <textarea
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm resize-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {friends.length > 0 ? (
                <select
                  value={friendUid || friends[0]?.uid || ''}
                  onChange={(e) => setFriendUid(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
                >
                  {friends.map((f) => (
                    <option key={f.uid} value={f.uid}>Send to {f.displayName}</option>
                  ))}
                </select>
              ) : (
                <span className="text-xs text-zinc-500">Add a friend to send directly.</span>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(draft);
                    showToast('Draft copied.', 'info');
                  }}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold"
                >
                  Copy
                </button>
                {friends.length > 0 && (
                  <button
                    type="button"
                    onClick={approveAndSend}
                    disabled={sending}
                    className="px-4 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" /> {sending ? 'Sending...' : 'Approve & Send'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ===================== VOICE-TO-TEXT & GEMINI AUDIO TRANSCRIPTION ===================== */
export function VoiceToTextScreen() {
  const { showToast } = useNexora();
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [recordingGemini, setRecordingGemini] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [lang, setLang] = useState('en-US');
  const recRef = useRef<{ stop: () => void } | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition
      : undefined;

  const toggleListen = () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    if (!SpeechRecognitionCtor) {
      showToast('Live browser dictation is unavailable here—use Gemini Audio Transcribe below!', 'info');
      return;
    }
    const rec = new SpeechRecognitionCtor() as {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
      }
      setTranscript(text);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  };

  const transcribeBlob = async (blob: Blob) => {
    if (blob.size > 7 * 1024 * 1024) {
      showToast('Audio file must be under 7 MB.', 'error');
      return;
    }
    setTranscribing(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const parts = String(reader.result || '').split(',');
          if (parts.length !== 2) reject(new Error('Invalid audio encoding.'));
          else resolve(parts[1]);
        };
        reader.onerror = () => reject(new Error('Could not read audio file.'));
        reader.readAsDataURL(blob);
      });
      const mimeType = (blob.type || 'audio/webm').split(';')[0];
      const res = await transcribeAudioWithGemini({
        data: base64,
        mimeType,
        language: lang,
      });
      setTranscript((prev) => (prev ? `${prev}\n${res.text}` : res.text));
      showToast('Transcribed with Gemini Audio!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Transcription failed.', 'error');
    } finally {
      setTranscribing(false);
    }
  };

  const toggleGeminiMic = async () => {
    if (recordingGemini) {
      mediaRecRef.current?.stop();
      setRecordingGemini(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Microphone recording is not supported in this browser.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        if (blob.size > 0) void transcribeBlob(blob);
      };
      mediaRecRef.current = mr;
      mr.start();
      setRecordingGemini(true);
    } catch {
      showToast('Microphone access was denied.', 'error');
    }
  };

  useEffect(() => () => {
    recRef.current?.stop();
    if (mediaRecRef.current?.state === 'recording') mediaRecRef.current.stop();
  }, []);

  return (
    <div className="max-w-2xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-purple-600 dark:text-purple-400">Live Dictation + Gemini Voice Transcription</p>
            <h2 className="font-display font-bold text-lg">AI Voice Transcription</h2>
          </div>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            <option value="en-US">English (US)</option>
            <option value="ne-NP">Nepali (NP)</option>
            <option value="hi-IN">Hindi (IN)</option>
            <option value="es-ES">Spanish (ES)</option>
            <option value="fr-FR">French (FR)</option>
          </select>
        </div>

        <textarea
          rows={6}
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder="Record with Gemini Voice Transcribe, upload an audio file, or tap Live Dictation..."
          className="w-full px-4 py-3 rounded-2xl bg-zinc-100 dark:bg-zinc-900 text-sm resize-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleGeminiMic}
              disabled={transcribing}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-display font-semibold inline-flex items-center gap-2 disabled:opacity-50 ${
                recordingGemini ? 'bg-red-600 text-white' : 'nexora-gradient text-white'
              }`}
            >
              {transcribing ? <Loader2 className="w-4 h-4 animate-spin" /> : recordingGemini ? <MicOff className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
              {transcribing ? 'Transcribing...' : recordingGemini ? 'Stop & Transcribe' : 'Gemini Mic Record'}
            </button>

            <label className="min-h-[42px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-purple-500" />
              Audio File
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void transcribeBlob(f);
                }}
              />
            </label>

            {SpeechRecognitionCtor && (
              <button
                type="button"
                onClick={toggleListen}
                className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border ${
                  listening ? 'border-red-500 text-red-600' : 'border-zinc-200 dark:border-zinc-700'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {listening ? 'Stop Live' : 'Live Speech'}
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!transcript.trim()}
            onClick={() => {
              navigator.clipboard.writeText(transcript);
              showToast('Transcript copied!', 'success');
            }}
            className="min-h-[42px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Copy className="w-3.5 h-3.5" /> Copy
          </button>
        </div>
      </div>
    </div>
  );
}

/* ===================== AI GROUP SUMMARIES & MEMORY MESSENGER ===================== */
export function ConversationAiToolsScreen({ mode }: { mode: 'summary' | 'memory' }) {
  const { user, profilesMap, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [convs, setConvs] = useState<ConversationDoc[]>([]);
  const [selectedCid, setSelectedCid] = useState('');
  const [messages, setMessages] = useState<MessageDoc[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'conversations'), where('members', 'array-contains', myUid), limit(40)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConversationDoc, 'id'>) }));
        setConvs(list);
        if (!selectedCid && list[0]) setSelectedCid(list[0].id);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );
    return unsub;
  }, [myUid, selectedCid]);

  useEffect(() => {
    if (!selectedCid) {
      setMessages([]);
      return;
    }
    getDocs(query(collection(db, 'conversations', selectedCid, 'messages'), limit(80)))
      .then((snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MessageDoc, 'id'>) }))
          .filter((m) => !m.isDeleted)
          .sort((a, b) => getMs(a.createdAt) - getMs(b.createdAt));
        setMessages(list);
      })
      .catch((err) => handleFirestoreError(err, OperationType.LIST, `conversations/${selectedCid}/messages`));
  }, [selectedCid]);

  const convLabel = (c: ConversationDoc) => {
    if (c.isGroup) return c.title || 'Group Chat';
    const other = c.members.find((m) => m !== myUid);
    return (other && profilesMap[other]?.displayName) || 'Direct Chat';
  };

  const handleSummarize = async () => {
    if (messages.length === 0 || busy) return;
    setBusy(true);
    try {
      const transcript = messages
        .slice(-30)
        .map((m) => `${profilesMap[m.senderUid]?.displayName || 'Member'}: ${m.text}`)
        .join('\n');
      const res = await callNexoraGimini({
        mode: 'chat',
        prompt: `Summarize the key points, decisions, and action items from this conversation in concise bullet points:\n\n${transcript}`,
      });
      setSummary(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not summarize chat.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const filteredMsgs = messages.filter((m) => !searchQ.trim() || m.text.toLowerCase().includes(searchQ.trim().toLowerCase()));

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <h2 className="font-display font-bold text-lg">
          {mode === 'summary' ? 'AI Conversation Summary' : 'Memory Messenger Search'}
        </h2>
        {convs.length === 0 ? (
          <p className="text-xs text-zinc-500">No conversations yet. Start chatting with a mutual friend first.</p>
        ) : (
          <div className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={selectedCid}
              onChange={(e) => {
                setSelectedCid(e.target.value);
                setSummary('');
              }}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm font-medium"
            >
              {convs.map((c) => (
                <option key={c.id} value={c.id}>
                  {convLabel(c)} ({c.isGroup ? 'Group' : 'Direct'})
                </option>
              ))}
            </select>
            {mode === 'summary' && (
              <button
                type="button"
                onClick={handleSummarize}
                disabled={busy || messages.length === 0}
                className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center gap-2 disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Summarize ({messages.length})
              </button>
            )}
          </div>
        )}

        {mode === 'memory' && convs.length > 0 && (
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search keywords inside this conversation..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm"
            />
          </div>
        )}
      </div>

      {mode === 'summary' && summary && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5">
          <p className="text-sm whitespace-pre-wrap leading-relaxed">{summary}</p>
        </div>
      )}

      {mode === 'memory' && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
          {filteredMsgs.length === 0 ? (
            <p className="p-8 text-center text-xs text-zinc-500">No messages matched.</p>
          ) : (
            filteredMsgs.slice(-30).reverse().map((m) => (
              <div key={m.id} className="p-4">
                <p className="text-[11px] text-zinc-500">
                  <span className="font-semibold text-zinc-900 dark:text-white">
                    {profilesMap[m.senderUid]?.displayName || 'Member'}
                  </span>
                  {' · '}
                  {getMs(m.createdAt) ? new Date(getMs(m.createdAt)).toLocaleString() : ''}
                </p>
                <p className="text-sm mt-1 whitespace-pre-wrap">{m.text}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/* ===================== AUDIO, VIDEO & SCREEN SHARE LAUNCHER ===================== */
export function AudioVideoCallHubScreen({ onStartChat }: { onStartChat: (uid: string) => void }) {
  const { user, profilesMap, getFriendUids, onlineUids } = useNexora();
  const friends = getFriendUids(user?.uid || '').map((id) => profilesMap[id]).filter(Boolean);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5">
        <h2 className="font-display font-bold text-lg">Live WebRTC Calls &amp; Screen Share</h2>
        <p className="text-xs text-zinc-500 mt-0.5">
          Select a mutual friend to open their chat and start an encrypted WebRTC audio call, video call, or consent-based screen share.
        </p>
      </div>
      {friends.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">Add mutual friends first to place audio or video calls.</p>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
          {friends.map((f) => (
            <div key={f.uid} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={f.photoURL} name={f.displayName} size="md" showStatus isOnline={onlineUids.has(f.uid)} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{f.displayName}</p>
                  <p className="text-xs text-zinc-500">{onlineUids.has(f.uid) ? 'Online now' : 'Offline'}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onStartChat(f.uid)}
                  className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-purple-500/15 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-purple-500" />
                  <Video className="w-3.5 h-3.5 text-pink-500" />
                  Open Call Chat
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== FRIENDSHIP GALAXY (PROTOTYPE SVG ORBIT) ===================== */
export function FriendshipGalaxyScreen({
  onOpenProfile,
  onStartChat,
}: {
  onOpenProfile: (uid: string) => void;
  onStartChat: (uid: string) => void;
}) {
  const { user, myProfile, profilesMap, getFriendUids, onlineUids } = useNexora();
  const friends = getFriendUids(user?.uid || '').map((id) => profilesMap[id]).filter(Boolean);
  const [selectedUid, setSelectedUid] = useState<string | null>(friends[0]?.uid || null);
  const selected = selectedUid ? profilesMap[selectedUid] : null;

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-[#0B0D14] text-white border border-purple-500/30 p-5 sm:p-6 overflow-hidden">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-[11px] font-semibold text-orange-400">Prototype · Live Mutual Graph</p>
            <h2 className="font-display font-extrabold text-xl">Your Friendship Galaxy</h2>
          </div>
          <span className="font-mono text-xs text-zinc-400 tabular-nums">{friends.length} mutual stars</span>
        </div>

        <div className="relative w-full aspect-[16/10] min-h-[260px] flex items-center justify-center">
          <svg viewBox="0 0 600 360" className="w-full h-full">
            <defs>
              <radialGradient id="galBg" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.28" />
                <stop offset="60%" stopColor="#EC4899" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#0B0D14" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="600" height="360" fill="url(#galBg)" />
            <circle cx="300" cy="180" r="78" fill="none" stroke="rgba(255,255,255,0.12)" strokeDasharray="4 4" />
            <circle cx="300" cy="180" r="138" fill="none" stroke="rgba(255,255,255,0.08)" strokeDasharray="4 6" />

            {friends.slice(0, 14).map((f, i) => {
              const ring = i < 6 ? 78 : 138;
              const totalInRing = i < 6 ? Math.min(friends.length, 6) : Math.min(friends.length - 6, 8);
              const idxInRing = i < 6 ? i : i - 6;
              const angle = (idxInRing / Math.max(totalInRing, 1)) * Math.PI * 2 - Math.PI / 2;
              const x = 300 + Math.cos(angle) * ring;
              const y = 180 + Math.sin(angle) * ring;
              const online = onlineUids.has(f.uid);
              const isSel = selectedUid === f.uid;
              return (
                <g key={f.uid} onClick={() => setSelectedUid(f.uid)} className="cursor-pointer">
                  <line x1="300" y1="180" x2={x} y2={y} stroke={online ? '#EC4899' : '#6D28D9'} strokeOpacity={isSel ? 0.85 : 0.35} strokeWidth={isSel ? 2 : 1} />
                  <circle cx={x} cy={y} r={isSel ? 17 : 13} fill={online ? '#EC4899' : '#7C3AED'} stroke="#fff" strokeWidth={isSel ? 2.5 : 1} />
                  <text x={x} y={y + 4} textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">
                    {(f.displayName || 'F').slice(0, 2).toUpperCase()}
                  </text>
                  <text x={x} y={y + 27} textAnchor="middle" fill="#D4D4D8" fontSize="9">
                    {f.displayName.slice(0, 12)}
                  </text>
                </g>
              );
            })}

            {/* Center node: You */}
            <circle cx="300" cy="180" r="24" fill="#F97316" stroke="#fff" strokeWidth="2.5" />
            <text x="300" y="184" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="800">
              {(myProfile?.displayName || 'YOU').slice(0, 3).toUpperCase()}
            </text>
          </svg>
        </div>

        {friends.length === 0 && (
          <p className="text-center text-xs text-zinc-400">Accept mutual friend requests to populate your galaxy.</p>
        )}
      </div>

      {selected && (
        <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar src={selected.photoURL} name={selected.displayName} size="md" showStatus isOnline={onlineUids.has(selected.uid)} />
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{selected.displayName}</p>
              <p className="text-xs text-zinc-500 truncate">@{selected.username}{selected.location ? ` · ${selected.location}` : ''}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenProfile(selected.uid)}
              className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold"
            >
              Profile
            </button>
            <button
              type="button"
              onClick={() => onStartChat(selected.uid)}
              className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <MessageCircle className="w-3.5 h-3.5" /> Chat
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ===================== FRIEND ANNIVERSARIES ===================== */
export function FriendAnniversariesScreen({ onStartChat }: { onStartChat: (uid: string) => void }) {
  const { user, friendships, profilesMap } = useNexora();
  const myUid = user?.uid || '';

  const list = useMemo(() => {
    return friendships
      .filter((f) => f.members.includes(myUid))
      .map((f) => {
        const otherUid = f.members.find((id) => id !== myUid) || '';
        const ms = getMs(f.createdAt) || Date.now();
        const days = Math.max(0, Math.floor((Date.now() - ms) / 86400000));
        return { id: f.id, other: profilesMap[otherUid], ms, days };
      })
      .filter((x) => Boolean(x.other))
      .sort((a, b) => b.days - a.days);
  }, [friendships, myUid, profilesMap]);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex items-center gap-3">
        <Calendar className="w-5 h-5 text-pink-500" />
        <div>
          <h2 className="font-display font-bold text-lg">Friend Anniversaries</h2>
          <p className="text-xs text-zinc-500">Calculated directly from your real accepted friendship timestamps.</p>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">No friend anniversaries recorded yet.</p>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
          {list.map((item) => (
            <div key={item.id} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={item.other.photoURL} name={item.other.displayName} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{item.other.displayName}</p>
                  <p className="text-xs text-zinc-500">
                    Friends since {new Date(item.ms).toLocaleDateString()} · <span className="font-mono font-semibold text-pink-500">{item.days} days</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onStartChat(item.other.uid)}
                className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
              >
                Say Hi
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== DREAM-TO-REEL STUDIO (PROTOTYPE) ===================== */
export function DreamToReelScreen() {
  const { showToast } = useNexora();
  const [idea, setIdea] = useState('');
  const [duration, setDuration] = useState('30s');
  const [storyboard, setStoryboard] = useState('');
  const [busy, setBusy] = useState(false);

  const generate = async () => {
    if (!idea.trim() || busy) return;
    setBusy(true);
    try {
      const res = await callNexoraGimini({
        mode: 'chat',
        prompt: `Create a crisp ${duration} vertical Reel blueprint for this idea: "${idea.trim()}". Include:
1. Hook (first 2 seconds)
2. Shot-by-shot storyboard with timestamps & chapter titles
3. Thumbnail text & visual concept
4. Suggested music vibe
5. Caption + 6 hashtags.`,
      });
      setStoryboard(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Storyboard generation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
        <div>
          <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">Prototype · AI Storyboard &amp; Thumbnail Planner</p>
          <h2 className="font-display font-bold text-lg">Dream-to-Reel Studio</h2>
          <p className="text-xs text-zinc-500">Turns a text concept into a complete shooting script, chapter markers, and thumbnail concept.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            placeholder="e.g. Rainy evening street football highlights in Nepal"
            className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm"
          />
          <select
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            <option value="15s">15s Reel</option>
            <option value="30s">30s Reel</option>
            <option value="60s">60s Reel</option>
          </select>
          <button
            type="button"
            onClick={generate}
            disabled={busy || !idea.trim()}
            className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            Build Blueprint
          </button>
        </div>
      </div>

      {storyboard && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(storyboard);
                showToast('Storyboard copied!', 'success');
              }}
              className="text-xs font-semibold text-purple-600 dark:text-purple-400 inline-flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Blueprint
            </button>
          </div>
          <p className="text-sm whitespace-pre-wrap leading-relaxed">{storyboard}</p>
        </div>
      )}
    </div>
  );
}

/* ===================== TRUST SHIELD AI ===================== */
export function TrustShieldAiScreen() {
  const { showToast } = useNexora();
  const [sample, setSample] = useState('');
  const [verdict, setVerdict] = useState('');
  const [busy, setBusy] = useState(false);

  const scan = async () => {
    if (!sample.trim() || busy) return;
    setBusy(true);
    try {
      const res = await callNexoraGimini({ mode: 'moderate', prompt: sample.trim() });
      setVerdict(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Scan failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <ShieldAlert className="w-6 h-6 text-purple-600 dark:text-purple-400 shrink-0" />
          <div>
            <h2 className="font-display font-bold text-lg">Trust Shield AI</h2>
            <p className="text-xs text-zinc-500">Analyze comments, messages, or suspicious copy for spam, phishing, or harassment.</p>
          </div>
        </div>
        <textarea
          rows={4}
          value={sample}
          onChange={(e) => setSample(e.target.value)}
          placeholder="Paste text, comment, or message to analyze..."
          className="w-full px-4 py-3 rounded-2xl bg-zinc-100 dark:bg-zinc-900 text-sm resize-none"
        />
        <button
          type="button"
          onClick={scan}
          disabled={busy || !sample.trim()}
          className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center gap-2 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
          Run Safety Check
        </button>
        {verdict && (
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
            <p className="text-sm whitespace-pre-wrap leading-relaxed">{verdict}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ===================== NEXORA FUTURE ACADEMY ===================== */
export function FutureAcademyScreen() {
  const { showToast } = useNexora();
  const [topic, setTopic] = useState('');
  const [level, setLevel] = useState('Beginner');
  const [lesson, setLesson] = useState('');
  const [busy, setBusy] = useState(false);

  const buildLesson = async () => {
    if (!topic.trim() || busy) return;
    setBusy(true);
    try {
      const res = await callNexoraGimini({
        mode: 'chat',
        prompt: `Create a crisp, engaging ${level}-level micro-lesson on "${topic.trim()}". Include:
- 3 core concepts in plain language
- 1 real-world example
- 3 quick self-check questions with answers at the end.`,
      });
      setLesson(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create lesson.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <GraduationCap className="w-6 h-6 text-purple-600 dark:text-purple-400" />
          <div>
            <h2 className="font-display font-bold text-lg">NEXORA Future Academy</h2>
            <p className="text-xs text-zinc-500">Interactive micro-lessons and quizzes generated live by Google Gemini.</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. TypeScript generics, Football 4-3-3 tactics, Cybersecurity basics"
            className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm"
          />
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            <option>Beginner</option>
            <option>Intermediate</option>
            <option>Advanced</option>
          </select>
          <button
            type="button"
            onClick={buildLesson}
            disabled={busy || !topic.trim()}
            className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Start Lesson
          </button>
        </div>
      </div>

      {lesson && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6">
          <p className="text-sm whitespace-pre-wrap leading-relaxed">{lesson}</p>
        </div>
      )}
    </div>
  );
}

/* ===================== NEXORA LIFE ASSISTANT ===================== */
export function LifeAssistantScreen() {
  const { user, showToast } = useNexora();
  const key = `nexora_tasks_${user?.uid || 'guest'}`;
  const [tasks, setTasks] = useState<Array<{ id: string; text: string; done: boolean }>>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || '[]');
    } catch {
      return [];
    }
  });
  const [newTask, setNewTask] = useState('');
  const [advice, setAdvice] = useState('');
  const [busy, setBusy] = useState(false);

  const save = (next: typeof tasks) => {
    setTasks(next);
    localStorage.setItem(key, JSON.stringify(next));
  };

  const addTask = () => {
    if (!newTask.trim()) return;
    save([{ id: `${Date.now()}`, text: newTask.trim(), done: false }, ...tasks]);
    setNewTask('');
  };

  const prioritize = async () => {
    const open = tasks.filter((t) => !t.done).map((t) => t.text);
    if (open.length === 0 || busy) return;
    setBusy(true);
    try {
      const res = await callNexoraGimini({
        mode: 'chat',
        prompt: `Organize these tasks into a calm, realistic focus plan for today (top 1 priority, quick wins, and pacing tip):\n- ${open.join('\n- ')}`,
      });
      setAdvice(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate focus plan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-lg">Daily Focus Planner</h2>
            <p className="text-xs text-zinc-500">Keep track of priorities and ask Gemini to sequence your day.</p>
          </div>
          <button
            type="button"
            onClick={prioritize}
            disabled={busy || tasks.filter((t) => !t.done).length === 0}
            className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            AI Plan
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addTask();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            placeholder="Add a task for today..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm"
          />
          <button
            type="submit"
            disabled={!newTask.trim()}
            className="px-4 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-40"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {tasks.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">No tasks yet.</p>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => save(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))}
                  className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                >
                  {t.done ? (
                    <CheckCircle2 className="w-4 h-4 text-purple-500 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-zinc-400 shrink-0" />
                  )}
                  <span className={`text-sm truncate ${t.done ? 'line-through text-zinc-400' : ''}`}>{t.text}</span>
                </button>
                <button
                  type="button"
                  onClick={() => save(tasks.filter((x) => x.id !== t.id))}
                  aria-label="Delete task"
                  className="p-1.5 text-zinc-400 hover:text-red-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {advice && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5">
          <p className="text-sm whitespace-pre-wrap leading-relaxed">{advice}</p>
        </div>
      )}
    </div>
  );
}

/* ===================== GLOBAL CONNECTION MAP (PROTOTYPE — PROFILE LOCATIONS) ===================== */
export function GlobalConnectionMapScreen({ onOpenProfile }: { onOpenProfile: (uid: string) => void }) {
  const { profilesList } = useNexora();

  const clusters = useMemo(() => {
    const map = new Map<string, typeof profilesList>();
    for (const p of profilesList) {
      const loc = (p.location || '').trim();
      if (!loc) continue;
      const arr = map.get(loc) || [];
      arr.push(p);
      map.set(loc, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [profilesList]);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5">
        <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">Prototype · Voluntary Profile Locations</p>
        <h2 className="font-display font-bold text-lg">Global Connection Map</h2>
        <p className="text-xs text-zinc-500">
          {clusters.length} cities represented by real NEXORA member profiles (zero GPS tracking).
        </p>
      </div>

      {clusters.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">No members have added a city to their profile yet. Add your location in Profile to appear here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {clusters.map(([city, members]) => (
            <div key={city} className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-sm flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-pink-500" /> {city}
                </span>
                <span className="font-mono text-xs text-zinc-400 tabular-nums">{members.length}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {members.slice(0, 8).map((m) => (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => onOpenProfile(m.uid)}
                    className="flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-purple-500/15 text-xs font-medium"
                  >
                    <Avatar src={m.photoURL} name={m.displayName} size="xs" />
                    <span className="truncate max-w-[110px]">{m.displayName}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== WORLD INTELLIGENCE RADAR ===================== */
export function WorldIntelligenceRadarScreen() {
  const [hashtags, setHashtags] = useState<Array<[string, number]>>([]);
  const [headlines, setHeadlines] = useState<SportsNewsArticle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'posts'), where('isDraft', '==', false), where('privacy', '==', 'public'), limit(80)),
      (snap) => {
        const counts = new Map<string, number>();
        for (const d of snap.docs) {
          const p = d.data() as PostDoc;
          for (const tag of p.hashtags || []) {
            const k = tag.toLowerCase();
            counts.set(k, (counts.get(k) || 0) + 1);
          }
        }
        setHashtags(Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
    );

    fetchSportsNews('football')
      .then((res) => setHeadlines((res.articles || []).slice(0, 6)))
      .catch(() => setHeadlines([]))
      .finally(() => setLoading(false));

    return unsub;
  }, []);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex items-center gap-3">
        <Radar className="w-5 h-5 text-purple-500" />
        <div>
          <h2 className="font-display font-bold text-lg">World Intelligence Radar</h2>
          <p className="text-xs text-zinc-500">Real active NEXORA hashtags combined with verified global sports headlines.</p>
        </div>
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-2.5">
        <h3 className="text-xs font-display font-bold text-zinc-500 uppercase tracking-wider">Trending on NEXORA</h3>
        {hashtags.length === 0 ? (
          <p className="text-xs text-zinc-500">No public hashtags posted yet.</p>
        ) : (
          <div className="flex flex-wrap gap-3 text-sm">
            {hashtags.map(([tag, count]) => (
              <span key={tag} className="font-semibold text-purple-600 dark:text-purple-400">
                {tag} <span className="font-mono text-xs text-zinc-400">({count})</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <h3 className="text-xs font-display font-bold text-zinc-500 uppercase tracking-wider">Verified Global Sports Headlines</h3>
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin text-purple-500" />
        ) : headlines.length === 0 ? (
          <p className="text-xs text-zinc-500">No headlines available right now.</p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {headlines.map((h, i) => (
              <a
                key={i}
                href={isSafeUrl(h.link) ? h.link : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 flex items-start justify-between gap-3 group"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold group-hover:text-purple-600 dark:group-hover:text-purple-400">{h.headline}</p>
                  <p className="text-xs text-zinc-500 mt-0.5 line-clamp-1">{h.description}</p>
                </div>
                <ExternalLink className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
