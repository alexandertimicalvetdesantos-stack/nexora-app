import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Target,
  Plus,
  CheckCircle2,
  Circle,
  Trash2,
  Sparkles,
  Languages,
  Send,
  Loader2,
  Gamepad2,
  Music2,
  Play,
  Pause,
  Trophy,
  Eye,
  Heart,
  Globe2,
  ArrowUpRight,
  Zap,
  RefreshCw,
} from 'lucide-react';
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, formatRelativeTime, handleFirestoreError, isSafeUrl, OperationType } from '../../lib/firebase';
import { callNexoraChatGpt, searchMusicCatalogue, uploadMediaFiles } from '../../lib/api';
import { useNexora } from '../../context/NexoraContext';
import { Avatar } from '../Avatar';
import type { MusicTrack } from '../../types';

function getMs(ts: unknown): number {
  return (ts as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
}

/* ==================== 1. FRIENDSHIP GOALS (userVault 'friendship_goal') ==================== */
export function FriendshipGoalsWidget() {
  const { user, profilesMap, getFriendUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const friendUids = getFriendUids(myUid);

  const [goals, setGoals] = useState<Array<{ id: string; title: string; payloadJson: string; createdAt?: unknown }>>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [friendUid, setFriendUid] = useState('');

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'userVault', myUid, 'items'), where('kind', '==', 'friendship_goal'), limit(60)),
      (snap) => {
        setGoals(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as { title: string; payloadJson: string; createdAt?: unknown }) }))
            .sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt))
        );
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, `userVault/${myUid}/items`);
      }
    );
    return unsub;
  }, [myUid]);

  const parseMeta = (raw: string): { done: boolean; friendUid?: string } => {
    try {
      const p = JSON.parse(raw) as { done?: boolean; friendUid?: string };
      return { done: Boolean(p.done), friendUid: p.friendUid };
    } catch {
      return { done: false };
    }
  };

  const handleAdd = async () => {
    if (!myUid || !title.trim()) return;
    const clean = title.trim().slice(0, 160);
    setTitle('');
    try {
      await addDoc(collection(db, 'userVault', myUid, 'items'), {
        uid: myUid,
        kind: 'friendship_goal',
        title: clean,
        payloadJson: JSON.stringify({ done: false, ...(friendUid ? { friendUid } : {}) }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Friendship goal added!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save goal.', 'error');
    }
  };

  const toggleGoal = async (g: { id: string; payloadJson: string }) => {
    const meta = parseMeta(g.payloadJson);
    await updateDoc(doc(db, 'userVault', myUid, 'items', g.id), {
      payloadJson: JSON.stringify({ ...meta, done: !meta.done }),
      updatedAt: serverTimestamp(),
    });
  };

  const completed = goals.filter((g) => parseMeta(g.payloadJson).done).length;

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Target className="w-5 h-5 text-pink-500" /> Friendship Goals
            </h2>
            <p className="text-xs text-zinc-500">Create shared adventures, bucket-list items, and milestones with mutual friends.</p>
          </div>
          <span className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400">
            {completed}/{goals.length} completed
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAdd();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Sunrise trek to Nagarkot, weekend coffee catchup..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <select
            value={friendUid}
            onChange={(e) => setFriendUid(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            <option value="">Any Friend</option>
            {friendUids.map((fid) => (
              <option key={fid} value={fid}>
                {profilesMap[fid]?.displayName || fid}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!title.trim()}
            className="min-h-[42px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" /> Add Goal
          </button>
        </form>

        {loading ? (
          <div className="py-8 flex justify-center"><Loader2 className="w-4 h-4 animate-spin text-purple-500" /></div>
        ) : goals.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-8">No friendship goals yet. Add your first shared milestone above.</p>
        ) : (
          <div className="space-y-2">
            {goals.map((g) => {
              const meta = parseMeta(g.payloadJson);
              const tagged = meta.friendUid ? profilesMap[meta.friendUid] : null;
              return (
                <div key={g.id} className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900">
                  <button type="button" onClick={() => toggleGoal(g)} className="flex items-center gap-2.5 text-left flex-1 min-w-0">
                    {meta.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-zinc-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className={`text-sm font-medium truncate ${meta.done ? 'line-through text-zinc-400' : ''}`}>
                        {g.title}
                      </p>
                      {tagged && <p className="text-[11px] text-purple-600 dark:text-purple-400">With {tagged.displayName}</p>}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteDoc(doc(db, 'userVault', myUid, 'items', g.id))}
                    aria-label="Delete goal"
                    className="p-2 text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 2. MY DIGITAL WORLD PANEL ==================== */
export function MyDigitalWorldPanel({ onOpenFeature }: { onOpenFeature: (id: string) => void }) {
  const { user, myProfile, getFriendUids, onlineUids } = useNexora();
  const myUid = user?.uid || '';
  const friends = getFriendUids(myUid);

  const portals = [
    { id: 'social-passport', title: 'Social Passport', desc: 'Your verified QR identity card & community stamps', grad: 'from-purple-600 to-indigo-600' },
    { id: 'friendship-galaxy', title: 'Friendship Galaxy', desc: 'Interactive constellation of your mutual circle', grad: 'from-pink-600 to-rose-500' },
    { id: 'memory-galaxy', title: 'Memory Galaxy', desc: 'Orbit your posts, stories & locked Time Capsules', grad: 'from-fuchsia-600 to-purple-600' },
    { id: 'global-connection-map', title: 'Global Connection Map', desc: 'Where your friends and community live worldwide', grad: 'from-orange-500 to-pink-500' },
    { id: 'time-capsule', title: 'Time Capsules', desc: 'Seal messages for future reveal milestones', grad: 'from-amber-500 to-orange-600' },
    { id: 'friendship-goals', title: 'Friendship Goals', desc: 'Bucket-list goals synced to your private vault', grad: 'from-emerald-500 to-teal-600' },
  ];

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="rounded-3xl nexora-gradient text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Avatar src={myProfile?.photoURL} name={myProfile?.displayName} size="lg" frame={myProfile?.profileFrame} />
          <div>
            <p className="text-xs text-white/80 font-medium">NEXORA 4.0 Digital Identity</p>
            <h2 className="font-display font-extrabold text-xl">{myProfile?.displayName || 'Member'}&apos;s Digital World</h2>
            <p className="text-xs text-white/85 mt-0.5">
              {friends.length} mutual friends · {myProfile?.interests?.length || 0} interests · {onlineUids.size} members online
            </p>
          </div>
        </div>
        {myProfile?.profileTrack && (
          <div className="rounded-2xl bg-white/15 px-3.5 py-2 text-xs">
            <p className="text-[10px] uppercase text-white/75">Profile Anthem</p>
            <p className="font-semibold truncate max-w-[200px]">{myProfile.profileTrack.title}</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {portals.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onOpenFeature(p.id)}
            className="text-left rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 hover:border-purple-500/50 transition-all group"
          >
            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${p.grad} text-white flex items-center justify-center mb-3`}>
              <Globe2 className="w-5 h-5" />
            </div>
            <h3 className="font-display font-bold text-base flex items-center justify-between gap-2">
              {p.title}
              <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-purple-500" />
            </h3>
            <p className="text-xs text-zinc-500 mt-1">{p.desc}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ==================== 3. AI CONTENT RECOMMENDATIONS ==================== */
export function AiContentRecommendationsCard() {
  const { user, myProfile, getFriendUids, showToast } = useNexora();
  const [focus, setFocus] = useState('Community posts & reels');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);

  const generateIdeas = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const interests = (myProfile?.interests || []).join(', ') || 'Photography, Technology, Travel, Music';
      const city = myProfile?.location || 'Global';
      const friendsCount = getFriendUids(user?.uid || '').length;
      const prompt = `Suggest 4 personalized, inspiring NEXORA content ideas for ${myProfile?.displayName || 'this creator'}.
Profile interests: ${interests}
City: ${city}
Mutual friends: ${friendsCount}
Requested category: ${focus}

Format as 4 crisp numbered ideas with a catchy hook and why friends will love it.`;
      const res = await callNexoraChatGpt({ mode: 'chat', prompt });
      setOutput(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to fetch recommendations.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="font-display font-bold text-lg flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-purple-500" /> AI Content Recommendations
        </h2>
        <p className="text-xs text-zinc-500">
          Personalized post, reel, and community discussion ideas grounded in your real profile interests and location.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {['Community posts & reels', 'Weekend friend meetups', 'Educational micro-threads', 'Music & culture spotlights'].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFocus(cat)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
              focus === cat ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={generateIdeas}
        disabled={busy}
        className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center gap-2 disabled:opacity-50"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
        Get Personalized Ideas
      </button>

      {output && (
        <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-4 text-sm whitespace-pre-wrap leading-relaxed">
          {output}
        </div>
      )}
    </div>
  );
}

/* ==================== 4. AI LANGUAGE PRACTICE PARTNER ==================== */
export function AiLanguagePracticePanel() {
  const { showToast } = useNexora();
  const [targetLang, setTargetLang] = useState('Spanish');
  const [scenario, setScenario] = useState('Daily Coffee Chat');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Array<{ role: 'user' | 'tutor'; text: string }>>([]);

  const handleSend = async () => {
    const clean = input.trim();
    if (!clean || busy) return;
    setInput('');
    const nextTurns = [...turns, { role: 'user' as const, text: clean }];
    setTurns(nextTurns);
    setBusy(true);
    try {
      const historyPrompt = nextTurns
        .slice(-6)
        .map((t) => `${t.role === 'user' ? 'Learner' : 'Tutor'}: ${t.text}`)
        .join('\n');
      const prompt = `You are a friendly ${targetLang} language tutor practicing "${scenario}" with the user.
Conversation so far:
${historyPrompt}

Respond in 3 short parts:
1. Natural ${targetLang} reply (with English translation in parentheses)
2. Gentle grammar/vocabulary tip on their message (or praise if great)
3. One follow-up question in ${targetLang} to keep the chat going.`;
      const res = await callNexoraChatGpt({ mode: 'translate', language: targetLang, prompt });
      setTurns((prev) => [...prev, { role: 'tutor', text: res.text }]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Language coach error.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Languages className="w-5 h-5 text-pink-500" /> AI Language Practice
          </h2>
          <p className="text-xs text-zinc-500">Practice real conversations with instant corrections and translations from ChatGPT.</p>
        </div>
        <div className="flex gap-2">
          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            {['Spanish', 'Nepali', 'French', 'Japanese', 'Hindi', 'Korean', 'German', 'Arabic'].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          <select
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            {['Daily Coffee Chat', 'Travel & Directions', 'Creator Collaboration', 'Job Interview'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-4 min-h-[220px] max-h-[380px] overflow-y-auto space-y-3">
        {turns.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-12">
            Say hello in {targetLang} (or English) below to begin your {scenario} session!
          </p>
        ) : (
          turns.map((t, i) => (
            <div
              key={i}
              className={`rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed ${
                t.role === 'user'
                  ? 'ml-auto max-w-[85%] nexora-gradient text-white'
                  : 'mr-auto max-w-[92%] bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800'
              }`}
            >
              {t.text}
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Write a message in ${targetLang} or English...`}
          className="flex-1 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="min-h-[42px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Practice
        </button>
      </form>
    </div>
  );
}

/* ==================== 5. AI IMAGE DESCRIPTION & ACCESSIBILITY ASSISTANT ==================== */
export function AiAccessibilityHelperCard() {
  const { showToast } = useNexora();
  const [imgPreview, setImgPreview] = useState<string | null>(null);
  const [imgDesc, setImgDesc] = useState('');
  const [imgBusy, setImgBusy] = useState(false);

  const [rawText, setRawText] = useState('');
  const [plainText, setPlainText] = useState('');
  const [textBusy, setTextBusy] = useState(false);

  const handleImagePick = (file: File | null) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast('Please select an image under 4 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const parts = dataUrl.split(',');
      if (parts.length !== 2) return;
      const mimeMatch = parts[0].match(/data:([^;]+);base64/);
      const mimeType = mimeMatch?.[1] || 'image/jpeg';
      setImgPreview(dataUrl);
      setImgBusy(true);
      try {
        const res = await callNexoraChatGpt({
          mode: 'alt_text',
          prompt: 'Provide a clear, screen-reader-friendly description of this image (1 short alt-text sentence followed by 2 sentences of helpful visual context).',
          image: { mimeType, data: parts[1] },
        });
        setImgDesc(res.text);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to describe image.', 'error');
      } finally {
        setImgBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const simplifyText = async () => {
    if (!rawText.trim() || textBusy) return;
    setTextBusy(true);
    try {
      const res = await callNexoraChatGpt({
        mode: 'write',
        prompt: `Rewrite the following text into calm, clear, accessible plain language (short sentences, zero jargon):\n\n${rawText.trim()}`,
      });
      setPlainText(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not simplify text.', 'error');
    } finally {
      setTextBusy(false);
    }
  };

  return (
    <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Eye className="w-4 h-4 text-purple-500" />
        <h3 className="text-xs font-display font-bold">AI Image Description &amp; Accessibility Assistant</h3>
      </div>

      <div className="space-y-2">
        <label className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
          {imgBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-500" /> : <Sparkles className="w-3.5 h-3.5 text-pink-500" />}
          {imgBusy ? 'Describing Image...' : 'Upload Image for AI Screen-Reader Description'}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImagePick(e.target.files?.[0] || null)} />
        </label>
        {imgPreview && (
          <div className="flex flex-col sm:flex-row gap-3 items-start pt-1">
            <img src={imgPreview} alt="Uploaded preview" className="w-24 h-24 rounded-xl object-cover shrink-0" />
            <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">{imgDesc || 'Analyzing visual details...'}</p>
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800 space-y-2">
        <textarea
          rows={2}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Paste dense or complex text to convert into accessible plain English..."
          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-xs resize-none"
        />
        <button
          type="button"
          onClick={simplifyText}
          disabled={textBusy || !rawText.trim()}
          className="min-h-[36px] px-3.5 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50"
        >
          {textBusy ? 'Simplifying...' : 'Simplify to Plain Language'}
        </button>
        {plainText && <p className="text-xs text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap pt-1">{plainText}</p>}
      </div>
    </div>
  );
}

/* ==================== 6. MULTIPLAYER MINI GAMES ==================== */
interface GameRoomState {
  board: Array<'X' | 'O' | null>;
  turn: 'X' | 'O';
  playerX?: string;
  playerO?: string;
}

function checkWinner(b: Array<'X' | 'O' | null>): 'X' | 'O' | 'draw' | null {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];
  for (const [a, c, d] of lines) {
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  }
  return b.every(Boolean) ? 'draw' : null;
}

export function MultiplayerMiniGamesPanel() {
  const { user, profilesMap, showToast } = useNexora();
  const myUid = user?.uid || '';

  // Solo Reflex + AI Tic-Tac-Toe
  const [board, setBoard] = useState<Array<'X' | 'O' | null>>(Array(9).fill(null));
  const [soloWins, setSoloWins] = useState(0);
  const [reflexScore, setReflexScore] = useState(0);
  const [reflexTarget, setReflexTarget] = useState<number | null>(null);
  const reflexTimer = useRef<number | null>(null);

  // Live Multiplayer Tic-Tac-Toe Rooms in Firestore
  const [rooms, setRooms] = useState<Array<{ id: string; title: string; hostUid: string; memberUids: string[]; stateJson?: string; updatedAt?: unknown }>>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomTitle, setRoomTitle] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'universeRooms'), where('privacy', '==', 'public'), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as { kind: string; title: string; hostUid: string; memberUids: string[]; stateJson?: string; updatedAt?: unknown }) }))
          .filter((r) => r.kind === 'mini_game')
          .sort((a, b) => getMs(b.updatedAt) - getMs(a.updatedAt));
        setRooms(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'universeRooms')
    );
    return unsub;
  }, [myUid]);

  useEffect(() => () => {
    if (reflexTimer.current) window.clearTimeout(reflexTimer.current);
  }, []);

  const soloWinner = checkWinner(board);

  const playSoloMove = (idx: number) => {
    if (board[idx] || soloWinner) return;
    const next = board.slice();
    next[idx] = 'X';
    const w1 = checkWinner(next);
    if (!w1) {
      const empties = next.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
      if (empties.length > 0) {
        const pick = empties[Math.floor(Math.random() * empties.length)];
        next[pick] = 'O';
      }
    }
    const w2 = checkWinner(next);
    if (w2 === 'X') setSoloWins((w) => w + 1);
    setBoard(next);
  };

  const triggerReflex = () => {
    setReflexTarget(Math.floor(Math.random() * 6));
  };

  const activeRoom = rooms.find((r) => r.id === activeRoomId) || null;
  const parsedState: GameRoomState = useMemo(() => {
    if (!activeRoom?.stateJson) {
      return { board: Array(9).fill(null), turn: 'X', playerX: activeRoom?.hostUid };
    }
    try {
      return JSON.parse(activeRoom.stateJson) as GameRoomState;
    } catch {
      return { board: Array(9).fill(null), turn: 'X', playerX: activeRoom?.hostUid };
    }
  }, [activeRoom]);

  const handleCreateGameRoom = async () => {
    if (!myUid || !roomTitle.trim() || creating) return;
    setCreating(true);
    try {
      const initial: GameRoomState = { board: Array(9).fill(null), turn: 'X', playerX: myUid };
      const ref = await addDoc(collection(db, 'universeRooms'), {
        kind: 'mini_game',
        title: roomTitle.trim().slice(0, 120),
        topic: 'Tic-Tac-Toe Arena',
        hostUid: myUid,
        privacy: 'public',
        memberUids: [myUid],
        stateJson: JSON.stringify(initial),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRoomTitle('');
      setActiveRoomId(ref.id);
      showToast('Multiplayer game room created!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create game room.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleRoomMove = async (idx: number) => {
    if (!myUid || !activeRoom) return;
    const winner = checkWinner(parsedState.board);
    if (winner || parsedState.board[idx]) return;

    const mySymbol: 'X' | 'O' | null =
      parsedState.playerX === myUid
        ? 'X'
        : parsedState.playerO === myUid || !parsedState.playerO
        ? 'O'
        : null;

    if (!mySymbol || parsedState.turn !== mySymbol) {
      showToast(parsedState.turn !== mySymbol ? 'Wait for opponent move!' : 'Room already has 2 players.', 'info');
      return;
    }

    const nextBoard = parsedState.board.slice();
    nextBoard[idx] = mySymbol;
    const nextState: GameRoomState = {
      board: nextBoard,
      turn: mySymbol === 'X' ? 'O' : 'X',
      playerX: parsedState.playerX || activeRoom.hostUid,
      playerO: mySymbol === 'O' ? myUid : parsedState.playerO,
    };

    try {
      await updateDoc(doc(db, 'universeRooms', activeRoom.id), {
        memberUids: arrayUnion(myUid),
        stateJson: JSON.stringify(nextState),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Move failed.', 'error');
    }
  };

  const resetRoom = async () => {
    if (!activeRoom) return;
    const nextState: GameRoomState = {
      board: Array(9).fill(null),
      turn: 'X',
      playerX: parsedState.playerX || activeRoom.hostUid,
      playerO: parsedState.playerO,
    };
    await updateDoc(doc(db, 'universeRooms', activeRoom.id), {
      stateJson: JSON.stringify(nextState),
      updatedAt: serverTimestamp(),
    });
  };

  const roomWinner = checkWinner(parsedState.board);

  return (
    <div className="max-w-5xl mx-auto w-full grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Live Firestore Multiplayer Room */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div>
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-purple-500" /> Live Friend Duel (Tic-Tac-Toe)
          </h2>
          <p className="text-xs text-zinc-500">Real-time Firestore rooms — start a match and invite a friend to play X vs O.</p>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={roomTitle}
            onChange={(e) => setRoomTitle(e.target.value)}
            placeholder="Match name (e.g. Evening Rematch)"
            className="flex-1 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs"
          />
          <button
            type="button"
            onClick={handleCreateGameRoom}
            disabled={creating || !roomTitle.trim()}
            className="min-h-[38px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50"
          >
            Host Match
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {rooms.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setActiveRoomId(r.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 border ${
                activeRoom?.id === r.id
                  ? 'border-purple-600 bg-purple-600/10 text-purple-600 dark:text-purple-300'
                  : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              {r.title}
            </button>
          ))}
        </div>

        {activeRoom ? (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span>
                X: <b>{profilesMap[parsedState.playerX || '']?.displayName || 'Host'}</b> vs O:{' '}
                <b>{parsedState.playerO ? profilesMap[parsedState.playerO]?.displayName || 'Player O' : 'Open Seat'}</b>
              </span>
              <span className="font-bold text-purple-600 dark:text-purple-400">
                {roomWinner ? (roomWinner === 'draw' ? 'Draw!' : `${roomWinner} Wins!`) : `Turn: ${parsedState.turn}`}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 max-w-[240px] mx-auto">
              {parsedState.board.map((cell, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleRoomMove(i)}
                  className="h-16 rounded-2xl bg-zinc-100 dark:bg-zinc-900 text-xl font-display font-extrabold hover:bg-purple-500/15"
                >
                  <span className={cell === 'X' ? 'text-purple-600' : 'text-pink-500'}>{cell}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={resetRoom}
              className="w-full py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold"
            >
              Reset Board
            </button>
          </div>
        ) : (
          <p className="text-xs text-zinc-500 py-8 text-center">Host or select a match above to play live.</p>
        )}
      </div>

      {/* Solo Practice + Reflex Tap */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Zap className="w-5 h-5 text-orange-500" /> Solo Blitz &amp; Reflex Tap
            </h2>
            <p className="text-xs text-zinc-500">Quick solo mini-games (non-monetary skill points).</p>
          </div>
          <span className="font-mono text-xs font-bold text-orange-500">Wins: {soloWins}</span>
        </div>

        <div className="grid grid-cols-3 gap-2 max-w-[210px] mx-auto">
          {board.map((cell, i) => (
            <button
              key={i}
              type="button"
              onClick={() => playSoloMove(i)}
              className="h-14 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-lg font-display font-extrabold"
            >
              <span className={cell === 'X' ? 'text-purple-600' : 'text-orange-500'}>{cell}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-center gap-3 text-xs">
          {soloWinner && <span className="font-bold">{soloWinner === 'draw' ? 'Draw!' : `${soloWinner} Won!`}</span>}
          <button
            type="button"
            onClick={() => setBoard(Array(9).fill(null))}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 font-semibold"
          >
            New Solo Game
          </button>
        </div>

        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold">Spark Reflex Target</span>
            <span className="font-mono font-bold text-purple-600">Score: {reflexScore}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2, 3, 4, 5].map((idx) => {
              const hot = reflexTarget === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (hot) {
                      setReflexScore((s) => s + 10);
                      triggerReflex();
                    }
                  }}
                  className={`h-11 rounded-xl text-xs font-bold transition-all ${
                    hot ? 'nexora-gradient text-white scale-[1.03]' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400'
                  }`}
                >
                  {hot ? 'TAP!' : '·'}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              setReflexScore(0);
              triggerReflex();
            }}
            className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline"
          >
            {reflexTarget === null ? 'Start Reflex Challenge' : 'Restart Reflex Score'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== 7. MUSIC DISCOVERY CHALLENGES ==================== */
export function MusicDiscoveryChallengePanel() {
  const { showToast } = useNexora();
  const [genre, setGenre] = useState('pop');
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState<MusicTrack[]>([]);
  const [answer, setAnswer] = useState<MusicTrack | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadRound = async (g = genre) => {
    setLoading(true);
    setPickedId(null);
    setPlaying(false);
    audioRef.current?.pause();
    try {
      const res = await searchMusicCatalogue(g, 'global');
      const playable = (res.tracks || []).filter((t) => Boolean(t.previewUrl));
      if (playable.length < 4) {
        showToast('Not enough 30s previews in that genre—try another!', 'info');
        setLoading(false);
        return;
      }
      const shuffled = playable.slice().sort(() => Math.random() - 0.5).slice(0, 4);
      const target = shuffled[Math.floor(Math.random() * shuffled.length)];
      setOptions(shuffled);
      setAnswer(target);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load music challenge.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRound('pop');
    return () => audioRef.current?.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleAudio = () => {
    if (!answer?.previewUrl) return;
    if (!audioRef.current || audioRef.current.src !== answer.previewUrl) {
      audioRef.current?.pause();
      const a = new Audio(answer.previewUrl);
      a.onended = () => setPlaying(false);
      audioRef.current = a;
    }
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.play().catch(() => {});
      setPlaying(true);
    }
  };

  const submitPick = (t: MusicTrack) => {
    if (pickedId || !answer) return;
    setPickedId(t.trackId);
    setScore((s) => ({
      correct: s.correct + (t.trackId === answer.trackId ? 1 : 0),
      total: s.total + 1,
    }));
  };

  return (
    <div className="max-w-3xl mx-auto w-full rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Music2 className="w-5 h-5 text-pink-500" /> Music Discovery Challenge
          </h2>
          <p className="text-xs text-zinc-500">Listen to a mystery 30-second licensed preview and guess the right track.</p>
        </div>
        <span className="font-mono text-xs font-bold text-purple-600 dark:text-purple-400">
          Score: {score.correct}/{score.total}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {['pop', 'nepali', 'hindi', 'rock', 'lofi', 'jazz'].map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => {
              setGenre(g);
              loadRound(g);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize ${
              genre === g ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900'
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-purple-500" /></div>
      ) : answer ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleAudio}
                className="w-12 h-12 rounded-2xl nexora-gradient text-white flex items-center justify-center shrink-0"
                aria-label={playing ? 'Pause mystery preview' : 'Play mystery preview'}
              >
                {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
              </button>
              <div>
                <p className="text-sm font-bold">{pickedId ? answer.title : 'Mystery 30s Preview'}</p>
                <p className="text-xs text-zinc-500">{pickedId ? answer.artist : 'Tap Play and guess the artist & song below'}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => loadRound(genre)}
              className="min-h-[38px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Next Round
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {options.map((o) => {
              const isPicked = pickedId === o.trackId;
              const isCorrect = answer.trackId === o.trackId;
              let tone = 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900';
              if (pickedId) {
                if (isCorrect) tone = 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400';
                else if (isPicked) tone = 'border-red-500 bg-red-500/10 text-red-600';
              }
              return (
                <button
                  key={o.trackId}
                  type="button"
                  onClick={() => submitPick(o)}
                  className={`p-3 rounded-2xl border text-left transition-colors ${tone}`}
                >
                  <p className="text-sm font-semibold truncate">{o.title}</p>
                  <p className="text-xs text-zinc-500 truncate">{o.artist}</p>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ==================== 8. DIGITAL TALENT SHOW ==================== */
export function DigitalTalentShowPanel() {
  const { user, profilesMap, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [shows, setShows] = useState<Array<{ id: string; title: string; subtitle?: string; updatedAt?: unknown }>>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [entries, setEntries] = useState<Array<{ id: string; authorUid: string; text: string; kind?: string; branch?: string; mediaUrl?: string; createdAt?: unknown }>>([]);
  const [actText, setActText] = useState('');
  const [actFile, setActFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'universeRooms'), where('privacy', '==', 'public'), limit(60)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as { kind: string; title: string; subtitle?: string; updatedAt?: unknown }) }))
          .filter((r) => r.kind === 'talent_show')
          .sort((a, b) => getMs(b.updatedAt) - getMs(a.updatedAt));
        setShows(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'universeRooms')
    );
    return unsub;
  }, [myUid]);

  const activeShow = shows.find((s) => s.id === selectedId) || shows[0] || null;
  useEffect(() => {
    if (!selectedId && shows[0]?.id) setSelectedId(shows[0].id);
  }, [shows, selectedId]);

  useEffect(() => {
    if (!activeShow?.id) return;
    const unsub = onSnapshot(
      query(collection(db, 'universeRooms', activeShow.id, 'entries'), limit(120)),
      (snap) => {
        setEntries(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as { authorUid: string; text: string; kind?: string; branch?: string; mediaUrl?: string; createdAt?: unknown }) }))
            .sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `universeRooms/${activeShow.id}/entries`)
    );
    return unsub;
  }, [activeShow?.id]);

  const acts = entries.filter((e) => e.kind !== 'applause');
  const applauseMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) {
      if (e.kind === 'applause' && e.branch) m.set(e.branch, (m.get(e.branch) || 0) + 1);
    }
    return m;
  }, [entries]);

  const handleHostShow = async () => {
    if (!myUid || newTitle.trim().length < 2) return;
    const ref = await addDoc(collection(db, 'universeRooms'), {
      kind: 'talent_show',
      title: newTitle.trim().slice(0, 120),
      subtitle: 'Community showcase — singing, poetry, art, comedy & coding',
      topic: 'Talent Show',
      hostUid: myUid,
      privacy: 'public',
      memberUids: [myUid],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setNewTitle('');
    setSelectedId(ref.id);
    showToast('Digital Talent Show opened!', 'success');
  };

  const handlePostAct = async () => {
    if (!myUid || !activeShow || (!actText.trim() && !actFile) || busy) return;
    setBusy(true);
    try {
      let mediaUrl: string | undefined;
      if (actFile) {
        const up = await uploadMediaFiles([actFile]);
        mediaUrl = up?.[0]?.url;
      }
      await addDoc(collection(db, 'universeRooms', activeShow.id, 'entries'), {
        authorUid: myUid,
        text: (actText.trim() || 'Showcase act').slice(0, 1500),
        kind: 'act',
        ...(mediaUrl ? { mediaUrl } : {}),
        createdAt: serverTimestamp(),
      });
      setActText('');
      setActFile(null);
      showToast('Your talent act is live on stage!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit act.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const sendApplause = async (actId: string) => {
    if (!myUid || !activeShow) return;
    await addDoc(collection(db, 'universeRooms', activeShow.id, 'entries'), {
      authorUid: myUid,
      text: 'Applause',
      kind: 'applause',
      branch: actId.slice(0, 40),
      createdAt: serverTimestamp(),
    });
    showToast('Applause sent!', 'success');
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" /> Digital Talent Show
            </h2>
            <p className="text-xs text-zinc-500">Share music, spoken word, artwork, or tricks on stage and cheer for creators.</p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="New stage theme..."
              className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs"
            />
            <button
              type="button"
              onClick={handleHostShow}
              disabled={newTitle.trim().length < 2}
              className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50"
            >
              Open Stage
            </button>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {shows.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedId(s.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 border ${
                activeShow?.id === s.id ? 'border-purple-600 bg-purple-600/10 text-purple-600 dark:text-purple-300' : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              {s.title}
            </button>
          ))}
        </div>
      </div>

      {activeShow ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <h3 className="font-display font-bold text-base">{activeShow.title}</h3>
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-3.5 space-y-2.5">
            <textarea
              rows={2}
              value={actText}
              onChange={(e) => setActText(e.target.value)}
              placeholder="Introduce your act or share a performance clip..."
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-xs resize-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer">
                {actFile ? actFile.name.slice(0, 22) : 'Attach Photo / Video / Audio'}
                <input type="file" accept="image/*,video/*,audio/*" className="hidden" onChange={(e) => setActFile(e.target.files?.[0] || null)} />
              </label>
              <button
                type="button"
                onClick={handlePostAct}
                disabled={busy || (!actText.trim() && !actFile)}
                className="min-h-[38px] px-4 rounded-xl nexora-gradient text-white text-xs font-semibold disabled:opacity-50"
              >
                {busy ? 'Uploading...' : 'Perform on Stage'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {acts.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-6">No acts on this stage yet — be the first performer!</p>
            ) : (
              acts.map((a) => {
                const performer = profilesMap[a.authorUid];
                return (
                  <div key={a.id} className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Avatar src={performer?.photoURL} name={performer?.displayName} size="xs" />
                        <span className="text-xs font-semibold">{performer?.displayName || 'Performer'}</span>
                        <span className="text-[11px] text-zinc-400">{formatRelativeTime(a.createdAt)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => sendApplause(a.id)}
                        className="px-2.5 py-1 rounded-xl bg-pink-500/10 text-pink-600 dark:text-pink-400 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Heart className="w-3.5 h-3.5" />
                        <span className="font-mono tabular-nums">{applauseMap.get(a.id) || 0}</span>
                      </button>
                    </div>
                    {a.mediaUrl && isSafeUrl(a.mediaUrl) && (
                      /\.(mp4|webm|mov)$/i.test(a.mediaUrl) ? (
                        <video src={a.mediaUrl} controls className="w-full max-h-64 rounded-xl bg-black" />
                      ) : /\.(mp3|wav|ogg|m4a|webm)$/i.test(a.mediaUrl) && !a.mediaUrl.includes('image') ? (
                        <audio src={a.mediaUrl} controls className="w-full" />
                      ) : (
                        <img src={a.mediaUrl} alt="" className="w-full max-h-64 rounded-xl object-cover" />
                      )
                    )}
                    <p className="text-xs whitespace-pre-wrap">{a.text}</p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center text-xs text-zinc-500">
          Open the first Digital Talent Show stage above to start performing!
        </div>
      )}
    </div>
  );
}
